// 마을 사람: 뽑은 몸 셋(public/folk: 건장한 남자, 여자, 노인)을 나눠 쓰고, 옷·머리 색과 하는 일로 열한 명이 됩니다.
// 동작 원리: 일마다 연장의 자리를 먼저 정하고, 두 손이 그 연장을 쥐러 갑니다. 그래서 손과 연장이 떨어지지 않습니다.
// 좌표는 그 사람 기준입니다: x 왼쪽(+), y 위, z 앞
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { textured as T, shrinkAll } from './shared.js';
import { HOUSES, PLAZA, PI, TAU, sin, cos, abs, min, max, clamp, lerp, smooth, hypot, floorY, height, addSolid } from './world.js';
import { footfall } from './escort.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const std = (color, roughness = 0.8, metalness = 0, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const files = {}, TALL = { man: 1.80, woman: 1.64, elder: 1.70 };

export async function loadFolk(renderer) {
  const base = import.meta.env.BASE_URL, ktx = new KTX2Loader().setTranscoderPath(base + 'basis/').detectSupport(renderer), L = new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(Object.keys(TALL).map(async k => { files[k] = { scene: (await L.loadAsync(`${base}folk/${k}.glb`)).scene }; })); ktx.dispose();
  for (const f of Object.values(files)) { shrinkAll(f.scene); measure(renderer, f); }
}
// 옷감의 평균 밝기를 잽니다. 물들일 때 원래의 주름과 그늘은 남기고 색만 바꾸는 데 씁니다
function measure(renderer, f) {
  let map; f.scene.traverse(o => { if (o.isMesh) map = o.material.map; }); const S = 256, rt = new THREE.WebGLRenderTarget(S, S), px = new Uint8Array(S * S * 4), old = renderer.getRenderTarget();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { m: { value: map }, lod: { value: Math.log2(map.image.width / 512) } }, vertexShader: 'varying vec2 k;void main(){k=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D m;uniform float lod;varying vec2 k;void main(){gl_FragColor=vec4(sqrt(textureLod(m,k,lod).rgb),1.);}', depthTest: false }));
  q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); renderer.setRenderTarget(old); rt.dispose(); q.geometry.dispose(); q.material.dispose();
  const sum = [0, 0], n = [0, 0]; for (let i = 0; i < px.length; i += 4) { const [r, g, b] = [0, 1, 2].map(c => (px[i + c] / 255) ** 2), m = max(r, g, b, 0.01), l = r * 0.3 + g * 0.5 + b * 0.2, a = (min(r, b) - g) / m, t = (min(g, b) - r) / m; if (a > 0.25) { sum[0] += l; n[0]++; } if (t > 0.25) { sum[1] += l; n[1]++; } }
  f.mean = [0, 1].map(i => (n[i] > 50 ? sum[i] / n[i] : 0.12)); f.part = n.map(v => v / S / S);
}

// ---------- 몸 ----------
// 축 d(뼈가 향하는 쪽)와 p(옆으로 향하는 쪽)로 방향을 정합니다
const fm = new THREE.Matrix4(), fx = V(), fz = V(), fy = V();
const frame = (d, p, out) => { fy.copy(d).normalize(); fz.copy(p).addScaledVector(fy, -p.dot(fy)).normalize(); fx.crossVectors(fy, fz); return out.setFromRotationMatrix(fm.makeBasis(fx, fy, fz)); };
const CURL = [0, 1.05, 1.35, 0.8], THUMB = [0, 0.55, 0.6, 0.6];

class Body {
  constructor(kind, look) {
    const f = files[kind]; this.root = new THREE.Group(); const model = this.model = clone(f.scene); model.rotation.y = -PI / 2; model.scale.setScalar(TALL[kind]); this.root.add(model); this.root.updateMatrixWorld(true);
    const B = this.bones = {}; model.traverse(o => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; if (o.isSkinnedMesh) this.mesh = o; });
    const at = n => B[n].getWorldPosition(V());
    this.inv = B.Hips.parent.matrixWorld.clone().invert(); this.base = B.Hips.parent.getWorldQuaternion(Q());
    const list = this.list = []; B.Hips.traverse(o => { if (o.isBone) { const n = o.name.replace(/^mixamorig:?/, ''); list.push({ o, n, rest: o.getWorldQuaternion(Q()), p: o.getWorldPosition(V()), now: Q(), R: Q(), P: V(), up: null, fg: /^(Right|Left)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(n) }); } });
    for (const b of list) b.up = list.find(q => q.o === b.o.parent) ?? null; this.by = Object.fromEntries(list.map(b => [b.n, b]));
    // 팔다리의 길이와 처음 방향. 벌린 팔은 팔꿈치가 뒤를, 무릎은 앞을 봅니다
    const limb = (a, b, c, pole) => { const A = at(a), J = at(b), E = at(c), d1 = J.clone().sub(A), d2 = E.clone().sub(J); return { L1: d1.length(), L2: d2.length(), q1: frame(d1, pole, Q()).invert(), q2: frame(d2, pole, Q()).invert(), end: E }; };
    this.arm = {}; this.leg = {};
    for (const [s, S] of [['R', 'Right'], ['L', 'Left']]) {
      const A = this.arm[s] = limb(S + 'Arm', S + 'ForeArm', S + 'Hand', V(0, 0, -1)), H = at(S + 'Hand'), M = at(S + 'HandMiddle1').sub(H); A.f = M.clone(); A.qh = frame(M, Z, Q()).invert(); A.palm = M.clone().multiplyScalar(0.86).add(V(0, -0.034, 0)); this.leg[s] = limb(S + 'UpLeg', S + 'Leg', S + 'Foot', Z);
    }
    this.tint(f, look); this.hand = { R: {}, L: {} }; this.miss = { R: 0, L: 0 };
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.computeBoundingSphere(); this.mesh.boundingSphere.radius *= 1.1;
  }
  // 옷 색 바꾸기: 보라색으로 뽑은 옷과 청록색으로 뽑은 앞치마만 골라 물들이고, 머리카락은 머리뼈를 따라가는 점으로 고릅니다
  tint(f, look) {
    const mesh = this.mesh, G = mesh.geometry; if (!G.attributes.aHair) {
      const SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, n = SI.count, a = new Float32Array(n), v = V(), head = mesh.skeleton.bones.indexOf(this.bones.Head), hands = new Set(mesh.skeleton.bones.map((b, i) => (/(Right|Left)(Hand|ForeArm)/.test(b.name) ? i : -1))), top = this.bones.Head.getWorldPosition(V()); let hi = 0, eye = V(); for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); hi = max(hi, v.y); }
      const tall = hi - top.y; for (let i = 0; i < n; i++) { let w = 0, hw = 0; for (let c = 0; c < 4; c++) { const j = SI.getComponent(i, c), k = SW.getComponent(i, c); if (j === head) w += k; else if (hands.has(j)) hw += k; } mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const u = (v.y - top.y) / tall, front = smooth(0.02, 0.05, v.z - top.z), eyes = front * smooth(0.36, 0.40, u) * smooth(0.60, 0.56, u) * smooth(0.085, 0.07, abs(v.x - top.x)); a[i] = hw > 0.01 ? -hw : smooth(0.3, 0.7, w) * (1 - eyes); } // 음수는 손과 아래팔입니다. // 눈동자는 물들이지 않습니다
      G.setAttribute('aHair', new THREE.BufferAttribute(a, 1));
    }
    const mat = mesh.material = mesh.material.clone(), c = h => new THREE.Color(h), basic = THREE.Material.prototype.onBeforeCompile; mat.envMapIntensity = 1; if (mat.map) mat.map.anisotropy = 8; if (mat.normalMap) mat.normalMap.anisotropy = 4;
    const u = this.uniforms = { uCloth: { value: c(look.cloth) }, uApron: { value: c(look.apron ?? look.cloth) }, uHair: { value: c(look.hair ?? 0xffffff) }, uMean: { value: new THREE.Vector3(f.mean[0], f.mean[1], look.hair === undefined ? 0 : look.pale ? 2 : 1) }, uSkin: { value: new THREE.Vector3(...(look.skin ?? [1, 1, 1])) } };
    mat.customProgramCacheKey = () => 'folk';
    mat.onBeforeCompile = function (s, r) {
      basic.call(mat, s, r); Object.assign(s.uniforms, u); s.vertexShader = 'attribute float aHair;varying float vHair;\n' + s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHair=aHair;');
      s.fragmentShader = 'uniform vec3 uCloth,uApron,uHair,uMean,uSkin;varying float vHair;float skinK;\n' + s.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        { vec3 c=diffuseColor.rgb; float m=max(max(c.r,c.g),max(c.b,.004)),l=dot(c,vec3(.3,.5,.2)),warm=(c.r-c.b)/m;
          float a=smoothstep(.10,.24,(min(c.r,c.b)-c.g)/m),t=smoothstep(.10,.24,(min(c.g,c.b)-c.r)/m)*(1.-a);
          float skin=smoothstep(.06,.14,c.r)*smoothstep(.40,.56,warm)*(1.-a)*(1.-t);
          float hand=clamp(-vHair,0.,1.),hair=uMean.z<.5?0.:max(vHair,0.)*(1.-a)*(1.-t)*(uMean.z>1.5?smoothstep(.42,.26,warm):smoothstep(.24,.12,c.r));
          vec3 o=c; float palm=hand*(1.-a)*(1.-t)*smoothstep(.32,.48,warm); skin=max(skin,palm); { float k=clamp(.30/max(l,.01),1.,3.2); vec3 lit=c*k; lit=mix(vec3(dot(lit,vec3(.3,.5,.2))),lit,mix(1.,.72,smoothstep(1.,2.2,k))); o=mix(o,lit,palm*.8); } // 손바닥에 배어 있는 그늘을 걷어 냅니다
          o=mix(o,o*uSkin,skin);
          o=mix(o,vec3(dot(o,vec3(.3,.5,.2))),skin*.34);
          o=mix(o,uHair*clamp(l/(uMean.z>1.5?.50:.030),.25,uMean.z>1.5?1.5:2.6),hair);
          o=mix(o,uCloth*clamp(l/uMean.x,.2,2.2),a); o=mix(o,uApron*clamp(l/uMean.y,.2,1.9),t);
          skinK=skin*(1.-hair); diffuseColor.rgb=o; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.72)*skinK*.20;'); // 살은 빛이 스며들어 그늘에서도 덜 어둡습니다
    };
  }
  // 두 마디(위팔·아래팔, 허벅지·정강이)로 끝점을 보냅니다
  reach(A, from, to, pole, b1, b2) {
    const T = this._tm ??= { u: V(), k: V(), e: V(), q: Q() }; T.u.copy(to).sub(from); const far = T.u.length(), d = clamp(far, abs(A.L1 - A.L2) + 0.02, (A.L1 + A.L2) * 0.998); T.u.normalize(); const a = (A.L1 ** 2 - A.L2 ** 2 + d * d) / (2 * d), h = Math.sqrt(max(0, A.L1 ** 2 - a * a));
    T.k.copy(pole).addScaledVector(T.u, -pole.dot(T.u)).normalize().multiplyScalar(h).addScaledVector(T.u, a); T.e.copy(T.u).multiplyScalar(d).sub(T.k);
    frame(T.k, pole, b1.R).multiply(A.q1); frame(T.e, pole, b2.R).multiply(A.q2); b2.P.copy(from).add(T.k); return max(0, far - d);
  }
  // S: { hip:[x,y,z], lean, twist, side, look:[좌우, 위아래], feet:{R:[x,y,z],L:..}, hands:{R,L} }
  // 손: { at 쥐는 자리, t 엄지 쪽 축, f 손가락 뿌리가 향하는 쪽(비우면 팔을 따라감), grip, pole } 또는 { hang } 내린 손
  pose(S) {
    const { by } = this, e = this._e ??= new THREE.Euler(0, 0, 0, 'YXZ'), q = this._q ??= Q(), v = this._v ??= V(), w = this._w ??= V(), p = this._p ??= V(); const rot = (b, x, y, z) => b.R.setFromEuler(e.set(x, y, z));
    for (const b of this.list) {
      const u = b.up, n = b.n;
      if (b.done) { b.done = false; }
      else {
        if (!u) b.P.copy(b.p).add(v.set(...S.hip)); else b.P.copy(b.p).sub(u.p).applyQuaternion(u.R).add(u.P);
        if (n === 'Hips') rot(b, S.lean * 0.12, S.twist * 0.15, 0);
        else if (n === 'Spine') rot(b, S.lean * 0.4, S.twist * 0.4, S.side * 0.4); else if (n === 'Spine1') rot(b, S.lean * 0.7, S.twist * 0.7, S.side * 0.7); else if (n === 'Spine2') rot(b, S.lean, S.twist, S.side);
        else if (n === 'Neck') rot(b, lerp(S.lean, S.look[1], 0.45), lerp(S.twist, S.look[0], 0.45), S.side * 0.6); else if (n === 'Head') rot(b, S.look[1], S.look[0], S.tilt ?? 0);
        else if (b.fg) { // 손가락: 손바닥 쪽으로 맙니다
          const s = b.fg[1] === 'Right' ? 1 : -1, th = b.fg[2] === 'Thumb', g = S.hands[s > 0 ? 'R' : 'L'].grip ?? 0.2; if (th) w.set(0.8, -s * 0.6, 0).normalize(); else w.copy(Z).multiplyScalar(s); b.R.copy(u.R).multiply(q.setFromAxisAngle(w, (th ? THUMB : CURL)[+b.fg[3]] * g));
        } else if (u) b.R.copy(u.R); else b.R.identity();
        const a = /^(Right|Left)(Arm|UpLeg)$/.exec(n);
        if (a) {
          const s = a[1] === 'Right' ? 'R' : 'L', sg = s === 'R' ? -1 : 1, two = by[a[1] + (a[2] === 'Arm' ? 'ForeArm' : 'Leg')], end = by[a[1] + (a[2] === 'Arm' ? 'Hand' : 'Foot')]; two.done = end.done = true;
          if (a[2] === 'Arm') {
            const H = S.hands[s], A = this.arm[s], pole = this._pl ??= V(); if (H.pole) pole.set(...H.pole); else pole.set(sg * 0.55, -0.55, -0.6); const t = this._t1 ??= V(), f = this._f1 ??= V(); t.copy(H.t); if (H.f) f.copy(H.f); else f.copy(H.at).sub(b.P);
            for (let k = 0; k < (H.f ? 1 : 3); k++) { frame(f, t, end.R).multiply(A.qh); p.copy(H.at).sub(w.copy(A.palm).applyQuaternion(end.R)); this.miss[s] = this.reach(A, b.P, p, pole, b, two); if (!H.f) f.copy(p).sub(two.P); }
            end.P.copy(two.P).add(w.copy(A.end).sub(two.p).applyQuaternion(two.R));
            // 손목이 비틀린 만큼을 아래팔에 나눠 줍니다
            q.copy(two.R).invert().premultiply(end.R); w.copy(end.P).sub(two.P).normalize(); const d = q.x * w.x + q.y * w.y + q.z * w.z, tw = this._tw ??= Q(); tw.set(w.x * d, w.y * d, w.z * d, q.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); two.R.premultiply((this._q3 ??= Q()).identity().slerp(tw, 0.5));
          } else {
            const A = this.leg[s], o = S.feet[s]; p.copy(A.end).add(v.set(...o)); this.reach(A, b.P, p, w.set(sg * 0.12, 0, 1), b, two); end.P.copy(p); end.R.setFromAxisAngle(Y, sg * (S.toe ?? 0.12)); if (S.pitch) end.R.multiply(q.setFromAxisAngle(X, S.pitch[s]));
          }
        }
      }
      b.now.copy(b.R).multiply(b.rest);
    }
    for (const b of this.list) { b.o.quaternion.copy(b.up ? b.up.now : this.base).invert().multiply(b.now); if (!b.up) b.o.position.copy(b.P).applyMatrix4(this.inv); }
  }
}

// ---------- 연장 ----------
const M = {}; const mats = () => Object.assign(M, { wood: T(std(0x9a7650, 0.8), 'wood', { size: 0.4, k: 1 }), dark: T(std(0x6e4d33, 0.8), 'wood', { size: 0.4, k: 1.1 }), pale: T(std(0xc2a274, 0.82), 'wood', { size: 0.5, k: 0.8 }), iron: T(std(0x5c6067, 0.5, 0.75), 'iron', { size: 0.3 }), steel: T(std(0xa9b0b8, 0.4, 0.85), 'iron', { size: 0.4, tone: 0.85 }), straw: T(std(0xc9a75e, 0.95, 0, { side: THREE.DoubleSide }), 'cloth', { size: 0.10, k: 1.4 }), crust: std(0xb9772f, 0.75), hot: std(0x5a1c08, 0.7, 0, { emissive: 0xff4408, emissiveIntensity: 0.9 }), warm: std(0x3a1a12, 0.7, 0.2, { emissive: 0x8a1c04, emissiveIntensity: 0.5 }), apple: std(0xb5402f, 0.45) });
const part = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const rod = (r, l, r1 = r) => new THREE.CylinderGeometry(r1, r, l, 10), box = (a, b, c) => new THREE.BoxGeometry(a, b, c), ring = (r, t) => new THREE.TorusGeometry(r, t, 6, 20);
// 긴 연장은 +y가 자루의 위쪽입니다
const TOOLS = {
  hammer(g) { part(g, rod(0.017, 0.46, 0.015), M.wood, 0, 0.12, 0); part(g, box(0.062, 0.066, 0.15), M.iron, 0, 0.32, 0.005); part(g, box(0.05, 0.03, 0.05), M.iron, 0, 0.345, -0.075); }, // 머리는 z 쪽으로 내리칩니다
  tongs(g) { for (const s of [-1, 1]) { part(g, rod(0.008, 0.44), M.iron, s * 0.013, 0.0, 0, 0, 0, s * 0.05); part(g, rod(0.009, 0.14), M.iron, -s * 0.010, 0.28, 0, 0, 0, s * -0.06); } part(g, rod(0.014, 0.03), M.iron, 0, 0.21, 0, PI / 2); part(g, box(0.030, 0.17, 0.016), M.hot, 0, 0.485, 0); part(g, box(0.029, 0.10, 0.0155), M.warm, 0, 0.355, 0); },
  peel(g) { part(g, rod(0.018, 1.75, 0.016), M.pale, 0, 0, 0); const s = new THREE.Shape(); s.moveTo(-0.03, 0); s.quadraticCurveTo(-0.13, 0.05, -0.13, 0.14); s.lineTo(-0.12, 0.36); s.quadraticCurveTo(0, 0.42, 0.12, 0.36); s.lineTo(0.13, 0.14); s.quadraticCurveTo(0.13, 0.05, 0.03, 0); part(g, new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 }), M.pale, 0, 0.84, -0.007); const b = part(g, new THREE.SphereGeometry(1, 16, 12).scale(0.095, 0.13, 0.06), M.crust, 0, 1.06, 0.055); for (const y of [-0.045, 0, 0.045]) part(b, box(0.09, 0.012, 0.012), M.pale, 0, y, 0.054 - abs(y) * 0.12, 0, 0, 0.3); return b; },
  needle(g) { part(g, box(0.022, 0.20, 0.008), M.pale, 0, 0.05, 0); part(g, rod(0.016, 0.09), M.straw, 0, 0.03, 0); },
  cane(g) { part(g, rod(0.014, 0.88, 0.019), M.dark, 0, -0.42, 0); part(g, new THREE.SphereGeometry(0.030, 12, 10), M.dark, 0, 0.03, 0); },
  stick(g) { part(g, rod(0.020, 1.24, 0.017), M.pale, 0, -0.055, 0); part(g, rod(0.0215, 0.36), T(std(0x8c3a30, 0.7), 'wood', { size: 0.4 }), 0, -0.50, 0); }, // 아래쪽은 물감이 배어 있습니다
  saw(g) { const s = new THREE.Shape(); s.moveTo(-0.055, 0); s.lineTo(-0.032, 0.60); const n = 30; for (let i = n; i >= 0; i--) { s.lineTo(0.045 + (i % 2 ? 0.010 : 0), i / n * 0.60); } s.closePath(); part(g, new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false }), M.steel, 0, 0.07, -0.0015); part(g, new THREE.TorusGeometry(0.048, 0.016, 8, 18), M.dark, 0.0, 0.035, 0).scale.set(0.9, 1.15, 1); part(g, box(0.10, 0.05, 0.022), M.dark, -0.005, 0.085, 0); },
  mallet(g) { part(g, rod(0.016, 0.32, 0.015), M.wood, 0, 0.06, 0); part(g, rod(0.055, 0.13, 0.062), M.dark, 0, 0.245, 0); },
  chisel(g) { part(g, rod(0.011, 0.24, 0.013), M.iron, 0, 0.0, 0); part(g, box(0.03, 0.05, 0.010), M.steel, 0, -0.135, 0); },
  broom(g) { part(g, rod(0.016, 1.35, 0.015), M.wood, 0, 0.12, 0); const R = i => abs(sin(i * 12.9898) * 43758.5453) % 1; for (let i = 0; i < 70; i++) { const a = R(i) * TAU, q = R(i + 90) ** 0.6, l = 0.36 + 0.07 * R(i + 180), o = part(g, rod(0.0045, l, 0.003).translate(0, -l / 2, 0), M.straw, cos(a) * 0.018, -0.50, sin(a) * 0.018, sin(a) * -0.20 * q, 0, cos(a) * 0.30 * q); o.castShadow = i % 3 === 0; } for (const y of [-0.53, -0.57]) part(g, ring(0.034, 0.007), M.dark, 0, y, 0, PI / 2); },
  hoe(g) { part(g, rod(0.017, 1.45, 0.016), M.wood, 0, 0.12, 0); part(g, rod(0.011, 0.10), M.iron, 0, -0.62, 0.03, 0.9); part(g, box(0.15, 0.012, 0.13), M.iron, 0, -0.655, 0.10, 0.25); },
  hook(g) { part(g, rod(0.021, 2.1, 0.018), M.wood, 0, 0.13, 0); part(g, rod(0.004, 0.14, 0.014).translate(0, 0, 0), M.iron, 0, 1.24, 0, PI, 0, 0); part(g, new THREE.TorusGeometry(0.05, 0.010, 6, 14, PI * 1.1), M.iron, 0, 1.17, 0.05, 0, PI / 2, PI * 1.5); for (const y of [0.98, 1.02]) part(g, ring(0.021, 0.006), M.straw, 0, y, 0, PI / 2); },
  apple(g) { part(g, new THREE.SphereGeometry(0.042, 14, 12).scale(1, 0.92, 1), M.apple); part(g, rod(0.003, 0.025), M.dark, 0, 0.045, 0); },
  basket(g) { const n = 8; for (let i = 0; i < n; i++) part(g, ring(0.105 + 0.045 * sin(i / (n - 1) * 1.5), 0.013), M.straw, 0, -0.30 + i * 0.021, 0, PI / 2).scale.set(1.2, 1, 1); part(g, new THREE.CircleGeometry(0.11, 18).rotateX(-PI / 2).scale(1.2, 1, 1), M.dark, 0, -0.295, 0); part(g, new THREE.TorusGeometry(0.155, 0.011, 6, 24, PI), M.straw, 0, -0.16, 0).scale.y = 1.05; for (const [x, z, c] of [[-0.05, 0.02, 0x6d7c45], [0.04, -0.03, 0x7a6a86], [0.07, 0.04, 0x84804a]]) part(g, new THREE.ConeGeometry(0.045, 0.16, 7), std(c, 0.9), x, -0.13, z, 0.2, 0, x * 3); },
  hat(g) { const pts = [[0, 0.125], [0.07, 0.120], [0.115, 0.085], [0.128, 0.012], [0.16, -0.004], [0.255, -0.022], [0.262, -0.028]].map(p => new THREE.Vector2(...p)); part(g, new THREE.LatheGeometry(pts, 30), M.straw); part(g, ring(0.130, 0.010), std(0x7a4030, 0.9), 0, 0.018, 0, PI / 2); },
};
const tool = (name, parent) => { const g = new THREE.Group(); g.extra = TOOLS[name](g); parent.add(g); return g; };
// 연장을 놓습니다: 자리와 자루가 향하는 쪽(+y), 날이 향하는 쪽(+z)
const place = (g, at, dir, side = Z) => { g.position.copy(at); frame(dir, side, g.quaternion); };
const on = (g, y, out = V()) => out.set(0, y, 0).applyQuaternion(g.quaternion).add(g.position); // 자루 위의 한 점

// ---------- 일 ----------
// 일마다: t 일한 시간, k 일하는 세기(인사할 때는 0으로 잦아듦), S 자세, o 사람. g는 집 바닥 높이 - 발밑 높이
const ease = (a, b, t) => smooth(a, b, t), HANG = (b, s) => { const sg = s === 'R' ? -1 : 1, P = b.by[(sg < 0 ? 'Right' : 'Left') + 'Arm'].P; return { at: V(P.x + sg * 0.10, P.y - (b.arm[s].L1 + b.arm[s].L2) * 0.965 - b.arm[s].f.length() * 0.8, P.z + 0.05), t: Z, f: V(0, -1, 0.05), grip: 0.28, pole: [sg * 0.3, 0, -1] }; };
const JOBS = {
  smith: { init: o => { o.a = tool('hammer', o.root); o.b = tool('tongs', o.root); }, stance: [[-0.04, 0, -0.10], [0.03, 0, 0.12]], work: (t, k, S, o, g) => {
    const u = t / 1.15 % 1, rest = 1 - k, up = u < 0.46 ? ease(0, 0.46, u) : u < 0.60 ? 1 - ((u - 0.46) / 0.14) ** 2 : u < 0.72 ? 0.13 * sin((u - 0.60) / 0.12 * PI) : 0, q = lerp(up, 0.12, rest), y = g + 0.93;
    const H = V(-0.135, y + 0.11, 0.43).lerp(V(-0.30, y + 0.50, 0.16), q), d = V(0.135, -0.085, 0.265).normalize().lerp(V(0.16, 0.93, -0.30).normalize(), q).normalize(); place(o.a, H, d, V(0.12, -1, 0.2).lerp(V(0, 0.3, 1), q));
    place(o.b, V(0.255, y + 0.105, 0.36), V(-0.255, -0.12, 0.36).normalize()); if (k > 0.6 && o.was < 0.60 && u >= 0.60) o.hit?.('spark', 0.0, y + 0.02, 0.70); o.was = u;
    S.lean = 0.24 - 0.10 * q; S.twist = -0.16 * q + 0.08; S.hip = [0, -0.02 - 0.015 * (1 - q), 0]; S.hands = { R: { at: on(o.a, 0), t: d, grip: 1, pole: [-1, -0.5, -0.5] }, L: { at: on(o.b, -0.02), t: on(o.b, 0.1).sub(on(o.b, 0)).normalize(), grip: 1 } }; S.see = V(0, y, 0.72); } },
  bake: { init: o => { o.a = tool('peel', o.root); }, stance: [[-0.02, 0, -0.09], [0.02, 0, 0.09]], work: (t, k, S, o, g) => { // 빵을 넣었다 빼며 구워진 정도를 봅니다
    const u = t / 7.5 % 1, inn = k * (ease(0.06, 0.20, u) - ease(0.46, 0.60, u)), lift = ease(0.60, 0.70, u) - ease(0.92, 1, u), z = lerp(0, 0.36, inn), d = V(0.10, lerp(0.10, 0.02, inn) + 0.05 * lift, 1).normalize(), H = V(-0.25, g + 0.99 + 0.05 * lift, -0.20 + z); place(o.a, H.addScaledVector(d, 0.62), d, V(0, 1, 0));
    S.lean = 0.04 + 0.22 * inn; S.twist = -0.26 - 0.14 * inn; S.hip = [0, -0.01, 0.03 * inn]; S.hands = { R: { at: on(o.a, -0.60), t: d, grip: 1, pole: [-0.5, -0.45, -1] }, L: { at: on(o.a, -0.33), t: d, grip: 1 } }; S.see = on(o.a, 1.06); } },
  mend: { init: o => { o.a = tool('needle', o.root); const h = tool('hat', o.bones.Head); o.hat = h; }, stance: [[-0.03, 0, -0.03], [0.03, 0, 0.06]], work: (t, k, S, o, g) => { // 왼손으로 그물을 잡고 오른손 바늘로 코를 깁습니다
    const a = t * 2.6, r = k, row = sin(t * 0.23) * 0.05, C = V(0.02 + row, g + 0.84 + 0.05 * sin(t * 0.17), 0.46); const N = C.clone().add(V(-0.07 + r * 0.055 * cos(a), r * 0.060 * sin(a), -0.03 - r * 0.05 * max(0, sin(a * 0.5)))), d = V(0.55, 0.35 + 0.3 * r * sin(a), 0.8).normalize(); place(o.a, N, d);
    S.lean = 0.12; S.twist = 0.02; S.hip = [0.01 * sin(t * 0.5), -0.01, 0]; S.hands = { R: { at: on(o.a, -0.02), t: d, grip: 0.85 }, L: { at: C.clone().add(V(0.09, 0.02, 0.0)), t: V(-0.2, 1, 0.1), grip: 0.75 } }; S.see = C; } },
  cane: { init: o => { o.a = tool('cane', o.root); }, free: true, stance: [[-0.02, 0, 0.0], [0.03, 0, 0.05]], work: (t, k, S, o) => {
    const w = 0.018 * sin(t * 0.55); place(o.a, V(-0.30 + w * 0.6, 0.85, 0.20), V(0.02 - w * 0.5, 1, -0.05).normalize()); S.lean = 0.10 + 0.012 * sin(t * 1.5); S.twist = 0.03 * sin(t * 0.31); S.side = -w * 1.4; S.hip = [w, -0.015, 0.01]; S.hands = { R: { at: on(o.a, 0.045), t: V(0.35, 0.10, 0.9), f: V(0.15, -0.45, 1), grip: 0.75 }, L: null }; } },
  stir: { init: o => { o.a = tool('stick', o.root); }, stance: [[-0.02, 0, -0.06], [0.02, 0, 0.06]], work: (t, k, S, o, g) => {
    const a = t * 1.7, B = V(0.20 * cos(a), g + 0.22, 0.88 + 0.17 * sin(a)), H = V(0.07 * cos(a), g + 1.24 + 0.015 * sin(a * 2), 0.30 + 0.07 * sin(a)), d = H.clone().sub(B).normalize(); place(o.a, B.clone().addScaledVector(d, 0.64), d);
    S.lean = 0.15 + 0.06 * sin(a); S.twist = 0.10 * cos(a); S.hip = [0.02 * cos(a), -0.01, 0.015 * sin(a)]; S.hands = { R: { at: on(o.a, 0.46), t: d, grip: 1 }, L: { at: on(o.a, 0.29), t: d, grip: 1 } }; S.see = V(0, g + 0.7, 0.88); const r = Math.floor(a / TAU); if (o.was != null && r !== o.was && k > 0.6) o.hit?.('stir', 0, g + 0.3, 0.88); o.was = r; }, slow: true }, // 한 바퀴마다 출렁
  saw: { init: o => { o.a = tool('saw', o.root); }, stance: [[-0.05, 0, -0.16], [0.03, 0, 0.14]], work: (t, k, S, o, g) => {
    const u = t % 9, go = k * (1 - ease(6.4, 6.9, u) + ease(8.6, 9, u)), m = sin(t * 5.2) * go, d = V(0, -0.16, 1).normalize(), H = V(-0.10, g + 1.135 + 0.16 * 0.16 * -m, 0.30 + 0.145 * m); place(o.a, H, d, V(-1, 0, 0)); // 톱니는 아래를 봅니다
    S.lean = 0.42 + 0.05 * m; S.twist = -0.14 + 0.10 * m; S.hip = [0, -0.035, 0.02 * m - 0.03]; S.hands = { R: { at: on(o.a, 0.0), t: V(0, 1, 0.16), grip: 0.95, pole: [-0.5, 0.2, -1] }, L: { at: V(0.18, g + 1.085, 0.57), t: V(-1, 0, 0.35), f: V(0.1, -0.12, 1), grip: 0.22, pole: [1, -0.2, -0.5] } }; S.see = V(-0.08, g + 1.0, 0.75); const st = Math.floor(t * 5.2 / PI + 0.5); if (o.was != null && st !== o.was && go > 0.6) o.hit?.('saw', -0.08, g + 1.05, 0.6); o.was = st; } }, // 밀거나 당기기 시작할 때마다 한 번
  carve: { init: o => { o.a = tool('mallet', o.root); o.b = tool('chisel', o.root); }, stance: [[-0.03, 0, -0.08], [0.03, 0, 0.08]], work: (t, k, S, o, g) => {
    const c = t % 4.2, i = Math.floor(t / 4.2), tap = c < 2.6, u = c / 0.52 % 1, up = tap ? (u < 0.5 ? ease(0, 0.5, u) : u < 0.68 ? 1 - ((u - 0.5) / 0.18) ** 2 : 0) : ease(2.6, 3.1, c) * 0.35, q = k * up, n = j => sin(j * 2.4), mv = ease(2.7, 3.7, c), X = lerp(n(i), n(i + 1), mv) * 0.09, YY = g + 0.94 + lerp(n(i + 5), n(i + 6), mv) * 0.05, tip = V(X, YY, 0.54), d = V(0.10, 0.38, -0.9).normalize(); // 정은 몸 쪽으로 기울어 있습니다
    place(o.b, tip.clone().addScaledVector(d, 0.16 + 0.006 * q), d); const E = on(o.b, 0.12), s = V(-0.9, 0.62, -0.10).normalize().lerp(V(-0.55, 0.45, -0.95).normalize(), q).normalize(); place(o.a, E.clone().addScaledVector(d, 0.055 + 0.17 * q).addScaledVector(s, 0.245), s.clone().negate(), d);
    S.lean = 0.16; S.twist = -0.10 * q; S.hip = [0, -0.02, 0]; S.hands = { R: { at: on(o.a, -0.01), t: s.clone().negate(), grip: 1, pole: [-1, -0.6, -0.3] }, L: { at: on(o.b, 0.0), t: d, grip: 1, pole: [1, -0.6, -0.4] } }; S.see = tip; if (k > 0.6 && tap && o.was < 0.68 && u >= 0.68) o.hit?.('chip', tip.x, tip.y, tip.z - 0.02); o.was = u; } },
  sweep: { init: o => { o.a = tool('broom', o.root); }, stance: [[-0.04, 0, -0.08], [0.04, 0, 0.08]], work: (t, k, S, o) => { // 한쪽으로 쓸고, 들어서 되돌아옵니다
    const u = t / 1.7 % 1, s = u < 0.55 ? ease(0, 0.55, u) : 1 - ease(0.60, 1, u), up = u < 0.58 ? 0 : 0.07 * sin((u - 0.58) / 0.42 * PI), x = k * lerp(0.36, -0.22, s), B = V(0.06 + x, 0.02 + k * up, 0.74 - 0.06 * cos(x * 4)), H = V(-0.08 - x * 0.12, 1.16, 0.20), d = H.clone().sub(B).normalize(); place(o.a, B.addScaledVector(d, 0.90), d);
    S.lean = 0.17; S.twist = -0.14 + x * 0.28; S.hip = [x * 0.06, -0.015, 0]; S.hands = { R: { at: on(o.a, 0.36), t: d, grip: 1, pole: [-0.7, -0.7, -0.4] }, L: { at: on(o.a, 0.11), t: d, grip: 1 } }; S.see = V(x * 0.6, 0.1, 0.9); if (k > 0.6 && o.was < 0.3 && u >= 0.3) o.hit?.('dust', x - 0.1, 0.05, 0.78); o.was = u; } },
  hoe: { init: o => { o.a = tool('hoe', o.root); }, stance: [[-0.03, 0, -0.06], [0.03, 0, 0.08]], work: (t, k, S, o, g) => { // 들어서 앞에 찍고 몸 쪽으로 당깁니다
    const c = t % 8.5, go = k * (c < 6.6 ? 1 : 0), u = c / 2.2 % 1, up = go * (u < 0.35 ? ease(0, 0.35, u) : u < 0.5 ? 1 - ease(0.35, 0.5, u) : 0), pull = go * (u < 0.5 ? 0 : ease(0.5, 0.9, u)) + go * (u < 0.3 ? 1 - ease(0, 0.3, u) : 0) * (c > 2.2 ? 1 : 0); o.sm = lerp(o.sm ?? 0, pull, 0.25); o.um = lerp(o.um ?? 0, up, 0.35);
    const B = V(0, g + 0.06 + 0.30 * o.um, 0.90 - 0.20 * o.sm + 0.02 * o.um), H = V(-0.10, g + 1.12 + 0.10 * o.um, 0.14 - 0.05 * o.sm), d = H.clone().sub(B).normalize(); place(o.a, B.addScaledVector(d, 0.655), d, V(0, 0, 1)); S.lean = 0.24 - 0.10 * o.um + 0.03 * o.sm; S.twist = -0.24; S.hip = [0, -0.02, -0.02 * o.sm]; S.hands = { R: { at: on(o.a, 0.40), t: d, grip: 1 }, L: { at: on(o.a, 0.235), t: d, grip: 1 } }; S.see = V(0, 0.1, 0.9); if (go > 0.6 && o.was < 0.5 && u >= 0.5) o.hit?.('hoe', 0, g + 0.06, 0.88); o.was = u; } }, // 날이 땅에 닿을 때
  shop: { init: o => { o.a = tool('apple', o.root); o.b = tool('basket', o.root); }, stance: [[-0.02, 0, 0.0], [0.02, 0, 0.04]], work: (t, k, S, o, g) => { // 과일을 집어 이리저리 돌려 보고 내려놓습니다
    const u = t / 8 % 1, i = Math.floor(t / 8), up = ease(0.12, 0.26, u) - ease(0.78, 0.94, u), n = j => -0.10 + 0.10 * sin(j * 2.2), x = lerp(n(i), n(i + 1), ease(0.95, 1, u)), A = V(x, g + 1.235, 0.56).lerp(V(-0.10, g + 1.24, 0.30), up); A.y += 0.05 * sin(up * PI); o.a.position.copy(A); o.a.rotation.set(0.3 * sin(t * 1.3) * up, t * 0.9 * 0, 0.4 * sin(t * 0.9) * up); const r = up * 0.8 * sin(t * 1.1);
    S.lean = 0.16 * (1 - up) + 0.04; S.twist = 0.10 * (1 - up); S.hip = [0.012, -0.008, 0]; S.hands = { R: { at: A, t: V(-0.2 + 0.4 * r, lerp(0.15, 0.75, up), 1), f: V(0.35, lerp(-0.45, 0.35, up), 0.8), grip: 0.62 }, L: { at: V(0.24, g * 0 + 1.02, 0.25), t: V(0.1, 1, 0.1), f: V(-0.45, 0.1, 0.9), grip: 0.7, pole: [0.8, -1, -0.3] } };
    S.after = () => { const a = o.by.LeftForeArm.P, b = o.by.LeftHand.P; o.b.position.copy(a).lerp(b, 0.72); o.b.position.y -= 0.0; o.b.rotation.set(0.03 * sin(t * 1.9), Math.atan2(b.x - a.x, b.z - a.z), 0); }; S.see = A; } },
  watch: { init: o => { o.a = tool('hook', o.root); }, free: true, stance: [[-0.02, 0, 0.03], [0.04, 0, 0.0]], work: (t, k, S, o) => {
    const w = 0.02 * sin(t * 0.43), g = o.gw ?? 0, c = cos((o.ph ?? 0) * TAU), up = max(0, -sin((o.ph ?? 0) * TAU)); place(o.a, V(-0.36, 0.95 + 0.08 * g * up, 0.16 - 0.17 * g * c), V(0.015 + w * 0.3, 1, -0.02 - 0.16 * g * c).normalize(), V(1, 0, 0.2)); // 걸을 때는 장대를 짚으며 갑니다
    S.lean = 0.03 + 0.012 * sin(t * 1.4); S.twist = 0.05 * sin(t * 0.27); S.side = -w; S.hip = [w, -0.01, 0]; S.hands = { R: { at: on(o.a, 0.20), t: V(0.02, 1, 0), grip: 1 }, L: null }; } },
};

// 누가, 어디에서, 무슨 일을. home은 집 안 좌표 [옆, 앞, 보는 쪽], spot은 마을 좌표 [x, z, 보는 쪽]. 선명한 파랑은 용사만 씁니다
const CAST = [
  { name: '대장장이', kind: 'man', job: 'smith', house: 'smithy', home: [-0.75, 0.05, 0], up: 0.08, cloth: 0x6b4a36, apron: 0x4d3324, hair: 0x2c211b, skin: [0.96, 0.88, 0.84], size: 1.03 },
  { name: '빵집 주인', kind: 'woman', job: 'bake', house: 'bakery', home: [3.15, 2.34, PI], cloth: 0xab7048, apron: 0xeadfca, hair: 0x6a4428, size: 1.0 },
  { name: '어부', kind: 'elder', job: 'mend', house: 'fisher', home: [3.62, -0.1, PI / 2], cloth: 0x9c7c50, hair: 0xa89c8a, pale: true, skin: [0.93, 0.87, 0.83], size: 1.0 },
  { name: '촌장', kind: 'elder', job: 'cane', house: 'elder', home: [1.9, 4.1, 0.15], cloth: 0x6b4140, size: 0.97 },
  { name: '염색집 주인', kind: 'woman', job: 'stir', house: 'dyer', home: [1.35, 4.63, PI], cloth: 0x80525c, apron: 0xbf9c5c, hair: 0x2a1c18, skin: [0.90, 0.83, 0.79], size: 1.03 },
  { name: '목수', kind: 'man', job: 'saw', house: 'carpenter', home: [1.72, 1.96, PI], cloth: 0x77654c, apron: 0xb3946a, hair: 0x8a6236, size: 0.98 },
  { name: '석공', kind: 'man', job: 'carve', house: 'mason', home: [2.95, 3.46, PI - 0.25], cloth: 0x857c70, apron: 0xcabfa8, hair: 0x7d766e, size: 1.0 },
  { name: '여관 주인', kind: 'man', job: 'sweep', house: 'inn', home: [-0.6, 6.9, -0.4], cloth: 0x8e3a30, apron: 0xe4d8be, hair: 0x4a2e1e, skin: [1, 0.95, 0.93], size: 0.96 },
  { name: '할머니', kind: 'woman', job: 'hoe', house: 'granny', home: [-2.25, 4.45, PI], cloth: 0x7a6a68, apron: 0xcdbc9c, hair: 0xb9b4ac, size: 0.93 },
  { name: '약초사', kind: 'woman', job: 'shop', stall: [7.9, -41.6], cloth: 0x827a58, apron: 0xdacda8, hair: 0x7a3f22, size: 0.98 },
  { name: '다리지기', kind: 'elder', job: 'watch', spot: [102.7, 55.9, 1.97], roam: true, cloth: 0x6c675b, hair: 0x6f665c, pale: true, size: 1.04 },
];

const TURN = { sweep: 1.2, hoe: 0.5, cane: 3, watch: 3, shop: 1.1, mend: 0.5 }; export const turnOf = o => TURN[o.job] ?? 0; // 이야기할 때 몸을 돌리는 만큼. 불이나 톱질거리 앞에 있으면 고개만 돌립니다
const wrap = a => Math.atan2(sin(a), cos(a)), away = (v, to, k) => v + (to - v) * k;
export function makeFolk(scene) {
  mats(); const list = CAST.map((c, i) => {
    const b = new Body(c.kind, c), o = Object.assign(b, c, { clk: i * 3.7, w: 0, hail: 0, c: 0, gy: 0, gp: 0, was: 1, glance: 0 }), J = JOBS[c.job]; let g = 0;
    if (c.house) { const h = HOUSES.find(q => q.kind === c.house), [u, v, f] = c.home; o.x = h.x + u * h.c + v * h.s; o.z = h.z - u * h.s + v * h.c; o.yaw = h.rot + f; o.y = floorY(o.x, o.z) + (c.up ?? 0); if (c.up) o.y = h.y + c.up; g = h.y - o.y; }
    else if (c.stall) { const [x, z] = c.stall, r = Math.atan2(-x, PLAZA.z - z), u = -0.35, v = 0.98; o.x = x + u * cos(r) + v * sin(r); o.z = z - u * sin(r) + v * cos(r); o.yaw = r + PI; o.y = floorY(o.x, o.z); g = height(x, z) - o.y; }
    else { [o.x, o.z, o.yaw] = c.spot; o.y = floorY(o.x, o.z); }
    const s = o.s = c.size; o.g = g / s; b.root.position.set(o.x, o.y, o.z); b.root.rotation.y = o.yaw; b.root.scale.setScalar(s); J.init(o);
    if (o.hat) { const H = b.by.Head, q = H.rest.clone().invert(); o.hat.scale.setScalar(1 / b.bones.Head.getWorldScale(V()).x * s); let top = 0; const v = V(); b.root.updateMatrixWorld(true); o.hat.quaternion.copy(q).multiply(Q().setFromAxisAngle(X, -0.16)); o.hat.position.copy(V(0, 0.205, 0.0)).applyQuaternion(q).multiplyScalar(1 / b.bones.Head.getWorldScale(v).x * s); }
    // 발마다 땅 높이에 맞춥니다
    const cs = cos(o.yaw), sn = sin(o.yaw); o.feet = {}; ['R', 'L'].forEach((k, j) => { const p = b.leg[k].end, d = J.stance[j], x = (p.x + d[0]) * s, z = (p.z + d[2] + 0.05) * s; o.feet[k] = [d[0], c.up ? 0 : clamp((floorY(o.x + x * cs + z * sn, o.z - x * sn + z * cs) - o.y) / s, -0.12, 0.12), d[2]]; });
    scene.add(b.root); if (!c.roam) addSolid(o.x, o.z, 0.30); // 돌아다니는 사람은 main.js에서 따로 밀어 냅니다
    return o;
  });
  const S = { pitch: null }; let last = null, n = 0; const tmp = V();
  function step(o, dt, time, hero, cheer) {
    const J = JOBS[o.job], dx = hero.x - o.x, dz = hero.z - o.z, d = hypot(dx, dz), talk = !!o.talk; if (d < 4.6 && !o.met) { o.met = true; o.hail = o.hailed = J.free ? 4.2 : 3.2; } if (d > 10) o.met = false; o.hail = max(0, o.hail - dt); // 다가오면 손을 멈추고 인사한 뒤 다시 일합니다
    const e = r => 1 - Math.exp(-r * dt), greet = talk || (o.hail > 0 && d < 7) ? 1 : 0; o.w = away(o.w, greet || cheer ? 1 : 0, e(4.5)); o.c = away(o.c, cheer ? 1 : 0, e(6)); o.clk += dt * (J.slow ? 1 - o.w * 0.85 : 1);
    Object.assign(S, { hip: [0, 0, 0], lean: 0, twist: 0, side: 0, tilt: 0, feet: o.feet, pitch: null, see: null, after: null, look: [0, 0] }); J.work(o.clk, J.slow ? 1 : 1 - o.w, S, o, o.g);
    S.lean += 0.010 * sin(time * 1.7 + o.clk * 0.01); S.lean *= 1 - (J.free ? 0.45 : 0.12) * o.w;
    // 시선: 하던 일, 다가온 용사, 일하다가도 이따금 힐끗
    const eye = 1.5, lim = TURN[o.job] ?? 0, was = o.turn ?? 0; o.turn = away(was, talk || o.attend ? clamp(wrap(Math.atan2(dx, dz) - o.yaw), -lim, lim) : 0, e(3.2)); const spin = min(1, abs(o.turn - was) / max(dt, 0.001) * 0.9), a = wrap(Math.atan2(dx, dz) - o.yaw - o.turn); if (abs(o.turn - was) > 1e-5) o.root.rotation.y = o.yaw + o.turn; if (spin > 0.02) S.feet = { R: [o.feet.R[0], o.feet.R[1] + 0.07 * spin * max(0, sin(time * 11)), o.feet.R[2]], L: [o.feet.L[0], o.feet.L[1] + 0.07 * spin * max(0, -sin(time * 11)), o.feet.L[2]] }; if (o.roam) { // 발마다 지금 땅 높이를 재고, 걷는 만큼 걸음을 섞습니다
      const g = o.gw, yw = o.yaw + o.turn, cs = cos(yw), sn = sin(yw); S.pitch = { R: 0, L: 0 }; const F = {}; for (const [k, off] of [['R', 0], ['L', 0.5]]) { const b = (S.feet ?? o.feet)[k], p = o.leg[k].end, [fz, fy, fp] = footfall((o.ph + off) % 1, o.v / o.s, o.beat ?? 1, o.run), dz = b[2] * (1 - g) + fz * g, x = (p.x + b[0] * (1 - g * 0.5)) * o.s, z = (p.z + dz + 0.05) * o.s; F[k] = [b[0] * (1 - g * 0.5), clamp((floorY(o.x + x * cs + z * sn, o.z - x * sn + z * cs) - o.y) / o.s, -0.3, 0.3) + (b[1] - o.feet[k][1]) * (1 - g) + fy * g, dz]; S.pitch[k] = fp * g; }
      S.feet = F; const c2 = cos(o.ph * TAU * 2), c1 = sin(o.ph * TAU); S.hip[1] -= g * (0.035 + 0.02 * o.run + 0.014 * c2) + max(0, -min(F.R[1], F.L[1])) * 0.8; S.hip[0] += g * 0.018 * -c1; S.lean += g * (0.05 + 0.10 * o.run); S.twist += g * 0.07 * cos(o.ph * TAU); }
    let gy = 0, gp = 0.05; if (S.see) { const h = S.see; gy = Math.atan2(h.x, max(0.2, h.z)) * 0.8; gp = clamp(Math.atan2(eye - h.y, h.z + 0.02) * 0.78, -0.2, 0.75); } else { const q = sin(time * 0.37 + o.yaw * 5) + sin(time * 0.23); gy = 0.55 * (smooth(0.7, 1.2, q) - smooth(-0.7, -1.2, q)); }
    o.glance = away(o.glance, d < 7 && sin(time * 0.6 + o.yaw * 3) > 0.72 ? 1 : 0, e(5)); const see = max(o.w * (d < 14 ? 1 : 0.3), o.glance * 0.9, S.see ? 0 : d < 7 ? 0.85 : 0), side = abs(a) > 2.4 && !talk ? 0.35 : 1; gy = lerp(gy, clamp(a, -1.25, 1.25), see * side); gp = lerp(gp, clamp(Math.atan2(1.5 - 1.45, d), -0.2, 0.3), see * side);
    o.gy = away(o.gy, gy, e(6)); o.gp = away(o.gp, gp, e(6)); S.look[0] = o.gy; const nod = o.hailed ? (o.hailed - o.hail) : 9; S.look[1] = o.gp + 0.30 * o.w * (nod < 1.5 && nod > 0.55 ? sin((nod - 0.55) / 0.95 * PI) : 0); S.twist += clamp(o.gy * 0.30, -0.35, 0.35) * max(o.w, o.glance * 0.4) * (J.free ? 1 : talk ? 0.35 : 0.15); // 고개 끄덕임
    // 이야기할 때: 쪽이 넘어갈 때마다 끄덕이고, 말하는 동안 고개와 몸이 조금씩 움직입니다
    o.sp = away(o.sp ?? 0, talk && o.speak ? 1 : 0, e(5)); o.nodT = (o.nodT ?? 9) + dt; S.look[1] += 0.16 * o.w * (talk && o.nodT < 0.6 ? sin(o.nodT / 0.6 * PI) : 0) + 0.05 * o.sp * sin(time * 7.3) * (0.6 + 0.4 * sin(time * 2.9)); S.look[0] += 0.05 * o.sp * sin(time * 2.1); S.tilt += 0.06 * o.sp * sin(time * 1.6); S.lean += 0.02 * o.sp * sin(time * 3.1);
    // 빈손은 내려 두고, 인사할 때는 들어 흔듭니다. 이겼을 때는 모두 왼손을 듭니다
    const L = o.by.LeftArm.P; if (J.free && o.sp > 0.002) { const H = S.hands.L ??= HANG(o, 'L'), k = ease(0, 1, o.sp), q = sin(time * 2.7), r = sin(time * 4.3 + 1); H.at.lerp(tmp.set(L.x + 0.13 + 0.05 * q, L.y - 0.33 + 0.05 * r, L.z + 0.33), k); H.t = H.t.clone().normalize().lerp(V(1, 0.45 + 0.2 * q, -0.1), k); H.f = (H.f ?? V(0, 0, 1)).clone().normalize().lerp(V(-0.12, 0.28 + 0.12 * r, 1), k); H.grip = lerp(H.grip ?? 0.3, 0.16, k); H.pole = [0.6, -1, -0.5]; } // 빈손은 앞에 펴고 이야기합니다
    const wave = max(J.free ? o.w * smooth(4.2, 3.7, o.hail) * smooth(0.3, 1.0, o.hail) : 0, o.c); if (!S.hands.L) S.hands.L = HANG(o, 'L'); if (o.gw > 0.01) { const c = cos(o.ph * TAU); S.hands.L.at.z += o.gw * 0.20 * c; S.hands.L.at.y += o.gw * (0.03 + 0.10 * o.run); }
    if (wave > 0.002) { const H = S.hands.L, q = sin(time * 8.5), up = tmp.set(L.x + 0.20 + 0.05 * q, L.y + 0.30 + 0.16 * o.c, L.z + 0.22), g = ease(0, 1, wave); H.at.lerp(up, g); H.t = H.t.clone().normalize().lerp(V(-1, 0.1 + 0.25 * q, 0.15), g); H.f = (H.f ?? V(0, 0, 1)).clone().normalize().lerp(V(0.10 + 0.28 * q, 1, 0.05), g); H.grip = lerp(H.grip ?? 0.3, 0.05, g); H.pole = [0.9, -0.8, -0.1]; }
    if (o.c > 0.01) S.hip[1] -= 0.03 * o.c * abs(sin(time * 6));
    o.pose(S); S.after?.();
  }
  return { looks: list, on: null, step, update(time, hero, cheer, eye = hero) {
    const dt = last === null ? 0.016 : clamp(time - last, 0, 0.1); last = time; n++;
    list.forEach((o, i) => {
      const d = hypot(eye.x - o.x, eye.z - o.z), see = d < 135; if (o.root.visible !== see) o.root.visible = see; if (!see) { o.owe = 0; return; }
      o.owe = (o.owe ?? 0) + dt; const skip = d < 26 ? 1 : d < 55 ? 2 : 4; if ((n + i) % skip) return; // 멀면 드문드문 움직입니다
      o.hit = d < 22 && this.on ? (k, x, y, z) => { tmp.set(x, y, z).applyMatrix4(o.root.matrixWorld); this.on(k, tmp.x, tmp.y, tmp.z, o); } : null;
      step(o, o.owe, time, hero, cheer); o.owe = 0;
    });
  } };
}
