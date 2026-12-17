// 용사의 몸: 뽑은 3D 모델(public/hero/hero.glb)을 불러와 게임의 동작에 맞춥니다.
// 동작은 보이지 않는 관절(J)이 하고, 모델의 뼈가 그 각도를 따라갑니다. 검, 방패, 망토는 J에 붙습니다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { textured, shrinkAll } from './shared.js';
import { PI, sin, clamp, smooth, min, max } from './world.js';

const TALL = 1.74; // 모델의 키가 1이라 이만큼 키웁니다 (m)
const Q = () => new THREE.Quaternion(), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
let file = null, tint = null;
// 옷 염색: 남색 천만 골라 원래의 주름과 명암은 남기고 색을 바꿉니다. uDye.w가 0이면 원래 색
const uDye = { value: new THREE.Vector4(0, 0, 0, 0) }, uDyeMean = { value: 0.03 }, uCloth = { value: null };
// 남색 천이 있는 자리를 한 장으로 그려 둡니다. 어두운 주름은 색이 흐려 알 수 없으니 둘레의 아는 자리에서 번져 채웁니다
function clothMask(px, S) {
  const n = S * S, v = new Float32Array(n).fill(-1), out = new Uint8Array(n); for (let i = 0; i < n; i++) { const r = (px[i * 4] / 255) ** 2, g = (px[i * 4 + 1] / 255) ** 2, b = (px[i * 4 + 2] / 255) ** 2, t = max(r, g); if (b > 0.008 && (b - t) / b > 0.22) v[i] = 1; else if (r > 0.012 && r > b * 1.25 || t > 0.09) v[i] = 0; }
  let todo = []; for (let i = 0; i < n; i++) if (v[i] < 0) todo.push(i);
  for (let pass = 0; pass < 40 && todo.length; pass++) { const left = [], set = []; for (const i of todo) { const x = i % S, y = i / S | 0; let a = 0, k = 0; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y2 = y + dy; if (X < 0 || Y2 < 0 || X >= S || Y2 >= S) continue; const q = v[Y2 * S + X]; if (q >= 0) { a += q; k++; } } if (k) set.push(i, a / k); else left.push(i); } for (let j = 0; j < set.length; j += 2) v[set[j]] = set[j + 1]; todo = left; }
  for (let i = 0; i < n; i++) out[i] = v[i] > 0 ? Math.round(v[i] * 255) : 0; const t = new THREE.DataTexture(out, S, S, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export const dyeTunic = hex => { if (hex === null) uDye.value.w = 0; else { const c = new THREE.Color(hex); uDye.value.set(c.r, c.g, c.b, 1); } };
export async function loadHeroBody(renderer) { // 압축한 텍스처(KTX2)와 메시(meshopt)를 풉니다. 해독기는 public/basis
  const base = import.meta.env.BASE_URL, ktx = new KTX2Loader().setTranscoderPath(base + 'basis/').detectSupport(renderer);
  file = await new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'hero/hero.glb'); ktx.dispose(); shrinkAll(file.scene); tint = readTint(renderer);
}

// 색 그림을 작게 그려 읽습니다. 머리카락이 어디인지 색으로 알아내는 데 씁니다
function readTint(renderer) {
  let map; file.scene.traverse(o => { if (o.isMesh) map = o.material.map; }); const S = 512, rt = new THREE.WebGLRenderTarget(S, S), px = new Uint8Array(S * S * 4), old = renderer.getRenderTarget();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { m: { value: map }, lod: { value: Math.log2(map.image.width / 1024) } }, vertexShader: 'varying vec2 k;void main(){k=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D m;uniform float lod;varying vec2 k;void main(){gl_FragColor=vec4(sqrt(textureLod(m,k,lod).rgb),1.);}', depthTest: false }));
  q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); renderer.setRenderTarget(old); rt.dispose(); q.geometry.dispose(); q.material.dispose();
  { let sum = 0, n = 0; for (let i = 0; i < px.length; i += 4) { const [r, g, b] = [0, 1, 2].map(c => (px[i + c] / 255) ** 2); if ((b - max(r, g)) / max(b, 0.004) > 0.35 && b > 0.01) { sum += r * 0.3 + g * 0.5 + b * 0.2; n++; } } if (n > 200) uDyeMean.value = sum / n; uCloth.value = clothMask(px, S); }
  const uv = new THREE.Vector2(); return (u, v) => { uv.set(u, v); map.updateMatrix(); uv.applyMatrix3(map.matrix); const i = (min(S - 1, max(0, Math.floor(uv.y * S))) * S + min(S - 1, max(0, Math.floor(uv.x * S)))) * 4; return [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]; };
}

export function makeHeroBody() {
  const root = new THREE.Group(), J = { root }, model = file.scene, B = {};
  // 모델은 +x를 봅니다. 게임의 앞(+z)으로 돌립니다.
  model.rotation.y = -PI / 2; model.scale.setScalar(TALL); root.add(model); root.updateMatrixWorld(true);
  model.traverse(o => {
    if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o;
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; skinMaterial(o.material); }
  });
  const M = {
    trim: textured(std(0xc9a050, 0.42, 0.8), 'iron', { tone: 0.7 }), leather: textured(std(0x6b4228, 0.72), 'leather', { k: 1.3 }),
    steel: textured(std(0xaeb6bf, 0.38, 0.9), 'iron', { size: 0.4, tone: 0.85 }), paint: textured(std(0x2f5f94, 0.72), 'wood', { size: 0.9, k: 0.5, tone: 0.5, wear: 0.25 }), oak: textured(std(0x6e4d33, 0.8), 'wood', { size: 0.5, k: 1.3 }),
  };
  const at = n => B[n].getWorldPosition(V3()), mid = (a, b) => at(a).add(at(b)).multiplyScalar(0.5);
  // 보이지 않는 관절. 자리는 모델의 뼈에서 가져옵니다.
  const spots = { hips: at('Hips'), spine: at('Spine'), chest: at('Spine2'), neck: at('Neck'), head: at('Head') };
  for (const [s, S] of [['R', 'Right'], ['L', 'Left']]) Object.assign(spots, { ['arm' + s]: at(S + 'Arm'), ['fore' + s]: at(S + 'ForeArm'), ['hand' + s]: at(S + 'Hand'), ['thigh' + s]: at(S + 'UpLeg'), ['shin' + s]: at(S + 'Leg'), ['foot' + s]: at(S + 'Foot') });
  const TREE = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armR: 'chest', foreR: 'armR', handR: 'foreR', armL: 'chest', foreL: 'armL', handL: 'foreL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', thighL: 'hips', shinL: 'thighL', footL: 'shinL' };
  for (const [n, p] of Object.entries(TREE)) { const g = new THREE.Group(); g.position.copy(spots[n]); if (p !== 'root') g.position.sub(spots[p]); J[p].add(g); J[n] = g; }
  const hipY = J.hips.position.y, hipX = J.hips.position.x;

  // 뼈마다: 기본 방향, 부모, 팔을 벌린 자세에서 내린 자세로 돌리는 값
  const order = []; B.Hips.parent.updateWorldMatrix(true, false); const base = B.Hips.parent.getWorldQuaternion(Q());
  B.Hips.traverse(o => { if (o.isBone) order.push({ o, n: o.name.replace(/^mixamorig:?/, ''), rest: o.getWorldQuaternion(Q()), now: Q(), up: null }); });
  for (const b of order) b.up = order.find(q => q.o === b.o.parent) ?? null;
  const by = Object.fromEntries(order.map(b => [b.n, b])), turn = (axis, a) => Q().setFromAxisAngle(axis, a);
  const down = s => turn(Z, s * -PI / 2); // 왼팔(s=1)은 +x에서, 오른팔(-1)은 -x에서 아래로
  const twist = (s, a) => turn(Y, -s * a).multiply(down(s)); // 손바닥이 몸을 보고 엄지가 앞으로 오게
  const ALIGN = { RightArm: twist(-1, 0.25), RightForeArm: twist(-1, 0.95), RightHand: twist(-1, PI / 2), LeftArm: twist(1, 0.25), LeftForeArm: twist(1, 0.95), LeftHand: twist(1, PI / 2) };
  // 팔을 내린 자세에서 뼈가 실제로 향하는 쪽 → 곧은 아래쪽으로 돌리는 값. 모델의 두 팔이 조금 다르게 생겨서, 손을 정한 자리에 보낼 때 씁니다
  const STRAIGHT = {}; for (const [s, S] of [['R', 'Right'], ['L', 'Left']]) for (const [j, a, b] of [['arm', 'Arm', 'ForeArm'], ['fore', 'ForeArm', 'Hand']]) STRAIGHT[j + s] = Q().setFromUnitVectors(at(S + b).sub(at(S + a)).normalize().applyQuaternion(ALIGN[S + a]), V3(0, -1, 0));
  const ARM = { R: at('RightHand').distanceTo(at('RightForeArm')), L: at('LeftHand').distanceTo(at('LeftForeArm')) };
  const FOLLOW = { Hips: 'hips', Spine: 'spineHalf', Spine1: 'spine', Spine2: 'chest', Neck: 'neckHalf', Head: 'neck', RightShoulder: 'liftR', LeftShoulder: 'liftL', RightArm: 'armR', RightForeArm: 'foreR', RightHand: 'handR', LeftArm: 'armL', LeftForeArm: 'foreL', LeftHand: 'foreL', RightUpLeg: 'thighR', RightLeg: 'shinR', RightFoot: 'footR', LeftUpLeg: 'thighL', LeftLeg: 'shinL', LeftFoot: 'footL' };
  // 손가락: 손바닥 쪽으로 말기
  const CURL = [0, 1.15, 1.45, 0.85], THUMB = [0, 0.30, 0.55, 0.55];
  const D = {}; for (const k of [...new Set(Object.values(FOLLOW))]) D[k] = Q();
  const I = Q(), t = Q(), inv = Q(), v = V3(), w = V3(), m = new THREE.Matrix4();
  const palm = { R: mid('RightHandMiddle1', 'RightHand').lerp(at('RightHandMiddle1'), 0.62).add(V3(0, 0, 0.040)), L: mid('LeftHandMiddle1', 'LeftHand') };
  const palmIn = { R: B.RightHand.worldToLocal(palm.R.clone()), L: B.LeftHand.worldToLocal(palm.L.clone()) };
  // 다리: 엉덩이, 무릎, 발목, 발끝의 처음 자리 (두 발을 각각 땅에 맞추는 데 씁니다)
  const LEG = {}; for (const [s, S] of [['R', 'Right'], ['L', 'Left']]) { const H = at(S + 'UpLeg'), K = at(S + 'Leg'), A = at(S + 'Foot'), T = at(S + 'ToeBase'); LEG[s] = { H, A, T, t0: K.clone().sub(H), s0: A.clone().sub(K), f0: T.clone().sub(A), L1: H.distanceTo(K), L2: K.distanceTo(A), off: 0, nx: 0, nz: 0, h: V3(), a: V3(), want: V3() }; }
  const u = V3(), pole = V3(), k0 = V3(), k1 = V3(), e1 = V3(); let sink = 0; const pelvis = spots.hips.clone();
  function bend(g, s) { // 엉덩이와 발목 자리를 받아 무릎을 굽힙니다. 무릎이 향하는 쪽은 원래 동작을 따릅니다
    const th = D['thigh' + s], sh = D['shin' + s]; u.copy(g.want).sub(g.h); const d = clamp(u.length(), Math.abs(g.L1 - g.L2) + 0.02, g.L1 + g.L2 - 0.0008); u.normalize();
    const a = (g.L1 * g.L1 - g.L2 * g.L2 + d * d) / (2 * d), h = Math.sqrt(max(0, g.L1 * g.L1 - a * a)); pole.copy(Z).applyQuaternion(th); pole.addScaledVector(u, -pole.dot(u)).normalize();
    k1.copy(u).multiplyScalar(a).addScaledVector(pole, h); k0.copy(g.t0).applyQuaternion(th).normalize(); e1.copy(u).multiplyScalar(d).sub(k1).normalize(); th.premultiply(t.setFromUnitVectors(k0, u.copy(k1).normalize()));
    k0.copy(g.s0).applyQuaternion(sh).normalize(); sh.premultiply(t.setFromUnitVectors(k0, e1));
  }
  // plant 1이면 두 발을 땅에 붙이고 0이면 동작 그대로. land(x, z): 몸 기준 자리의 땅 높이. sway: 엉덩이를 옆으로 옮긴 만큼
  // 디딘 발 붙이기(칼질과 그 뒤): 발을 땅의 한 자리에 붙여 두고, 몸이 나가거나 돌아 자세가 바라는 자리와 멀어지면 한 발씩 들어 옮깁니다.
  // 몸이 나가는 쪽에 있는 발이 먼저 나갑니다. lock: { w 0~1, x, z 몸의 자리, yaw, dur 한 걸음 초, ax, az 몸이 앞으로 더 갈 거리 }
  function pin(lock, dt) {
    const s0 = Math.sin(lock.yaw), c0 = Math.cos(lock.yaw), toLocal = (x, z, o) => { const dx = x - lock.x, dz = z - lock.z; o.x = dx * c0 - dz * s0; o.z = dx * s0 + dz * c0; return o; };
    const P = {}; for (const s of ['R', 'L']) { const g = LEG[s], k = g.pin ??= { on: false, u: -1, x: 0, z: 0, sx: 0, sz: 0 }; if (!k.on) { k.on = true; k.u = -1; k.x = lock.x + g.want.x * c0 + g.want.z * s0; k.z = lock.z - g.want.x * s0 + g.want.z * c0; } P[s] = toLocal(k.x, k.z, {}); }
    let moving = null; for (const s of ['R', 'L']) if (LEG[s].pin.u >= 0 && LEG[s].pin.u < 0.6) moving = s;
    if (!moving) { let best = null, score = 0.09; for (const s of ['R', 'L']) { const g = LEG[s], k = g.pin; if (k.u >= 0) continue; const ex = g.want.x - P[s].x, ez = g.want.z - P[s].z, e = Math.hypot(ex, ez) + 0.6 * max(0, ez); if (e > score) { score = e; best = s; } } if (best) { const k = LEG[best].pin; k.u = 0; k.sx = k.x; k.sz = k.z; } }
    for (const s of ['R', 'L']) {
      const g = LEG[s], k = g.pin, wx = lock.x + g.want.x * c0 + g.want.z * s0 + (k.u >= 0 ? lock.ax : 0), wz = lock.z - g.want.x * s0 + g.want.z * c0 + (k.u >= 0 ? lock.az : 0); let lift = 0; // 옮기는 발은 몸이 더 나갈 만큼(ax, az) 앞에 딛습니다
      if (k.u >= 0) { k.u = min(1, k.u + dt / lock.dur); const e = smooth(0, 1, k.u); k.x = k.sx + (wx - k.sx) * e; k.z = k.sz + (wz - k.sz) * e; lift = sin(k.u * PI) * 0.07; if (k.u >= 1) k.u = -1; }
      else { const p = toLocal(k.x, k.z, {}), ex = p.x - g.want.x, ez = p.z - g.want.z, d = Math.hypot(ex, ez); if (d > 0.5) { k.x = wx + (k.x - wx) * 0.5 / d; k.z = wz + (k.z - wz) * 0.5 / d; } } // 너무 벌어지면 끌려옵니다
      const p = toLocal(k.x, k.z, {}); g.want.x += (p.x - g.want.x) * lock.w; g.want.z += (p.z - g.want.z) * lock.w; g.want.y += lift * lock.w;
    }
  }
  function release() { for (const s of ['R', 'L']) if (LEG[s].pin) LEG[s].pin.on = false; }
  function stand(hip, plant, land, kneel, sway, step, dt, sit = false, lock = null) {
    if (!lock) release();
    const go = step?.w ?? 0; plant *= 1 - go; if (step) D.hips.setFromAxisAngle(Y, step.yaw * go).multiply(t.setFromAxisAngle(Z, step.roll * go));
    let low = 9, base = 9; const fast = 1 - Math.exp(-(16 + 64 * go) * dt);
    for (const s of ['R', 'L']) {
      const g = LEG[s], ft = D['foot' + s]; g.a.copy(g.t0).applyQuaternion(D['thigh' + s]).add(u.copy(g.s0).applyQuaternion(D['shin' + s])).add(g.H); g.a.y += hip;
      let o = 0, nx = 0, nz = 0; if (land) { const q0 = step && step[s], x = q0 ? g.a.x + (g.A.x * (1 - 0.42 * step.k) + step.dir.x * q0[0] - g.a.x) * go : g.a.x, z = (q0 ? g.a.z + (g.H.z + step.dir.z * q0[0] - g.a.z) * go : g.a.z) + 0.05, f = (a, b) => { const y = land(a, b); return y < -0.38 || y > 0.42 ? null : y; }; o = f(x, z) ?? 0; const q = 0.09; nx = clamp(((f(x + q, z) ?? o) - (f(x - q, z) ?? o)) / (2 * q), -0.6, 0.6); nz = clamp(((f(x, z + q) ?? o) - (f(x, z - q) ?? o)) / (2 * q), -0.6, 0.6); }
      g.off += (o - g.off) * fast; g.nx += (nx - g.nx) * fast; g.nz += (nz - g.nz) * fast;
      if (plant > 0.001) { u.copy(Z).applyQuaternion(ft); ft.slerp(t.setFromAxisAngle(Y, Math.atan2(u.x, u.z)), plant * 0.92); } // 디딘 발은 바닥에 납작하게
      const sp = step && step[s], air = sp ? smooth(0.02, 0.16, sp[1]) * go : 0; if (sp) ft.slerp(t.setFromAxisAngle(X, sp[2] * step.dir.z), go);
      if (land) ft.premultiply(t.setFromUnitVectors(Y, u.set(-g.nx * (1 - air), 1, -g.nz * (1 - air)).normalize())); // 비탈을 따라 발목이 기웁니다
      u.copy(g.f0).applyQuaternion(ft); low = min(low, g.a.y - g.A.y, g.a.y + u.y - g.T.y); base = min(base, g.off);
      g.want.copy(g.a); g.want.y += (g.A.y - g.a.y) * plant; if (sp) g.want.lerp(u.set(g.A.x * (1 - 0.42 * step.k) + step.dir.x * sp[0], g.A.y + sp[1], g.H.z + step.dir.z * sp[0]), go); g.want.y += g.off;
    }
    if (lock) pin(lock, dt);
    const aim = kneel ? -low : sit ? 0 : base + max(0, -low) * (1 - plant) * (1 - go); sink += (aim - sink) * (1 - Math.exp(-18 * dt)); let y = hip + sink;
    if (!kneel) { let lim = y; for (const s of ['R', 'L']) { const g = LEG[s], x = g.want.x - g.H.x - sway, z = g.want.z - g.H.z, L = (g.L1 + g.L2) * 0.997; lim = min(lim, g.want.y + Math.sqrt(max(0.01, L * L - x * x - z * z)) - g.H.y); } y += (max(lim, y - 0.3) - y) * max(plant, 0.35, go * 0.9);
      for (const s of ['R', 'L']) { const g = LEG[s]; g.h.copy(g.H).sub(pelvis).applyQuaternion(D.hips).add(pelvis); g.h.x += sway; g.h.y += y; bend(g, s); } }
    return y;
  }

  // ---------- 흔들리는 것: 묶은 머리와 허리 주머니 ----------
  // 모델에는 이 부분의 뼈가 없어서, 자리로 골라내 작은 뼈를 달아 줍니다
  const chains = (() => {
    let mesh; model.traverse(o => { if (o.isSkinnedMesh) mesh = o; }); const old = mesh.skeleton, bones = [...old.bones], inverses = [...old.boneInverses], G = mesh.geometry, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, UV = G.attributes.uv; let hairs = 0;
    const make = (parent, pts) => { const F = B[parent], l = pts.map(p => F.worldToLocal(V3(...p))), ids = [], list = []; let up = F, inv0 = old.boneInverses[old.bones.indexOf(F)], acc = new THREE.Matrix4();
      for (let i = 0; i < l.length - 1; i++) { const b = new THREE.Bone(); b.position.copy(l[i]); if (i) b.position.sub(l[i - 1]); up.add(b); b.updateMatrix(); acc = acc.clone().multiply(b.matrix); inverses.push(acc.clone().invert().multiply(inv0)); ids.push(bones.push(b) - 1); list.push(b); up = b; }
      return { F, parent, l, ids, bones: list, p: l.slice(1).map(() => V3()), v: l.slice(1).map(() => V3()), fresh: true }; };
    const tail = make('Head', [[-0.045, 1.465, -0.150], [-0.050, 1.405, -0.190], [-0.060, 1.330, -0.205], [-0.074, 1.250, -0.208]]), bangs = make('Head', [[0, 1.665, 0.060], [0, 1.575, 0.130]]), sideR = make('Head', [[-0.095, 1.655, 0.005], [-0.128, 1.520, 0.005]]), sideL = make('Head', [[0.095, 1.655, 0.005], [0.128, 1.520, 0.005]]), nape = make('Head', [[0, 1.620, -0.115], [0, 1.480, -0.140]]), pouch = make('Hips', [[0.160, 0.925, 0.060], [0.185, 0.780, 0.065]]);
    const head = old.bones.indexOf(B.Head), put = (i, list) => { let left = 255; const n = list.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, a]) => [k, Math.round(a * 255)]); for (const e of n) left -= e[1]; n[0][1] += left; while (n.length < 4) n.push([0, 0]); SI.setXYZW(i, ...n.map(e => e[0])); SW.setXYZW(i, ...n.map(e => e[1] / 255)); };
    mesh.updateMatrixWorld(true);
    // 머리카락인 정도. 같은 자리의 점(그림 이음매)은 한 값을 쓰고, 이웃끼리 고르게 펴서 틈이 벌어지지 않게 합니다
    const PP = G.attributes.position, N = PP.count, seat = new Map(), id = new Int32Array(N), raw = []; for (let i = 0; i < N; i++) { const k = PP.getX(i) + ',' + PP.getY(i) + ',' + PP.getZ(i); let s = seat.get(k); if (s === undefined) { seat.set(k, s = raw.length); raw.push(1); } id[i] = s; const [r, g, bl] = tint(UV.getX(i), UV.getY(i)); raw[s] = min(raw[s], smooth(0.54, 0.46, g / max(r, 0.01)) * smooth(0.18, 0.28, r) * smooth(0.10, 0.18, r - bl)); }
    let soft = Float32Array.from(raw); for (let pass = 0; pass < 4; pass++) { const sum = soft.slice(), num = new Float32Array(soft.length).fill(1), ix = G.index; for (let i = 0; i < ix.count; i += 3) { const a = id[ix.getX(i)], b = id[ix.getX(i + 1)], c = id[ix.getX(i + 2)], t = soft[a] + soft[b] + soft[c]; for (const q of [a, b, c]) { sum[q] += t - soft[q]; num[q] += 2; } } for (let q = 0; q < sum.length; q++) soft[q] = sum[q] / num[q]; }
    for (let i = 0; i < G.attributes.position.count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      if (v.y > 1.22 && v.y < 1.5 && v.z < -0.135) { const a = smooth(-0.135, -0.172, v.z) * smooth(1.492, 1.44, v.y), b = clamp((1.465 - v.y) / 0.215 * 3 - 0.5, 0, 2), n = min(1, Math.floor(b)), e = b - n; if (a > 0.01) put(i, [[head, 1 - a], [tail.ids[n], a * (1 - e)], [tail.ids[n + 1], a * e]]); }
      else if (v.y > 1.44 && Math.abs(v.x) < 0.2) { // 앞머리, 옆머리, 뒷머리: 정수리는 그대로 두고 끝으로 갈수록 많이
        const ear = Math.abs(v.x) > 0.07 ? max(smooth(1.545, 1.60, v.y), smooth(-0.085, -0.115, v.z), smooth(0.05, 0.07, v.z), smooth(0.09, 0.07, Math.abs(v.x))) : 1, face = v.z > 0.04 ? max(smooth(1.555, 1.60, v.y), smooth(0.085, 0.11, Math.abs(v.x))) : 1, hair = ear * face * soft[id[i]]; if (hair < 0.01) continue; hairs++;
        const a = hair * smooth(1.705, 1.565, v.y) * 0.9, f = smooth(0.015, 0.085, v.z), bk = smooth(-0.035, -0.105, v.z), sd = (1 - f - bk) * smooth(0.03, 0.09, Math.abs(v.x)); if (a > 0.01) put(i, [[head, 1 - a * (f + bk + sd)], [bangs.ids[0], a * f], [nape.ids[0], a * bk], [(v.x < 0 ? sideR : sideL).ids[0], a * sd]]);
      }
      else if (v.y > 0.755 && v.y < 0.95 && v.z > -0.02 && v.z < 0.155 && v.x > 0.08) { const a = smooth(0, 0.018, v.x - 0.168 + 0.55 * v.z) * smooth(0.762, 0.785, v.y) * smooth(0.945, 0.90, v.y) * smooth(-0.015, 0.005, v.z); if (a > 0.01) { const own = [0, 1, 2, 3].map(c => [SI.getComponent(i, c), SW.getComponent(i, c)]).sort((p, q) => q[1] - p[1]).slice(0, 3), sum = own.reduce((p, q) => p + q[1], 0) || 1; put(i, [...own.map(([k, x]) => [k, x / sum * (1 - a)]), [pouch.ids[0], a]]); } }
    }
    SI.needsUpdate = SW.needsUpdate = true; mesh.bind(new THREE.Skeleton(bones, inverses), mesh.bindMatrix);
    Object.assign(tail, { hairs, turn: 'neck', K: [120, 80, 62], c: 2.4, air: 0.30, G: 10, swish: 5, wind: 1.5, cap: [0.95, 0.95, 1.0], free: d => { if (d.z > 0) d.z *= 0.12; } }); // 앞(목덜미)으로는 파고들지 않게
    const lock = (c, o) => Object.assign(c, { turn: 'neck', K: [230], c: 5, air: 0.35, G: 8, swish: 9, wind: 2.2, cap: [0.30] }, o);
    lock(bangs, { free: d => { if (d.z < 0) d.z *= 0.45; } }); lock(sideR, { free: d => { if (d.x > 0) d.x *= 0.4; } }); lock(sideL, { free: d => { if (d.x < 0) d.x *= 0.4; } }); lock(nape, { swish: 5, free: d => { if (d.z > 0) d.z *= 0.3; } });
    Object.assign(pouch, { turn: 'hips', K: [150], c: 6, air: 0.3, G: 7, swish: 4, wind: 0, cap: [0.34], free: d => { if (d.x < 0) d.x *= 0.15; } });
    return [tail, pouch, bangs, sideR, sideL, nape];
  })();
  const rq = Q(), fq = Q(), fi = Q(), R0 = V3(), R1 = V3(), d0 = V3(), prev = V3(), q1 = Q();
  // root의 자리가 정해진 다음에 부릅니다. 뼈가 움직인 만큼 늦게 따라오고, 멈추면 흔들리다 가라앉습니다
  const av = V3(), push = V3();
  function dangle(dt, float, time = 0, run = 0, phase = 0) { // run: 달리는 정도, phase: 걸음 위상
    if (dt <= 0) return; root.getWorldQuaternion(rq); const n = max(1, Math.ceil(min(dt, 0.05) / 0.0085)), h = min(dt, 0.05) / n;
    for (const c of chains) {
      fq.copy(rq).multiply(D[c.turn]); fi.copy(fq).invert(); const W = c.F.matrixWorld, rest = c.rest ??= c.l.map(() => V3()), from = c.from ??= c.l.map(() => V3());
      c.l.forEach((l, i) => { from[i].copy(rest[i]); rest[i].copy(l).applyMatrix4(W); });
      if (c.fresh || from[0].distanceTo(rest[0]) > 0.9) { c.fresh = false; c.p.forEach((p, i) => { p.copy(rest[i + 1]); c.v[i].set(0, 0, 0); from[i + 1].copy(rest[i + 1]); }); from[0].copy(rest[0]); }
      u.copy(Y).applyQuaternion(fq).sub(Y).multiplyScalar(c.G * (float ? 0.25 : 1)); // 몸이 기운 만큼만 아래로 처집니다
      // 머리는 몸을 따라가되 공기에 조금 밀립니다(air). 달리면 걸음에 맞춰 좌우로 찰랑이고, 서 있으면 바람에 살랑입니다
      const gust = 0.5 + 0.5 * sin(time * 0.9) * sin(time * 0.37 + 1); push.set(c.swish * run * sin(phase - 0.4) + c.wind * gust * sin(time * 2.3), 0, -c.wind * 0.6 * gust * (1 + sin(time * 3.1 + 1))).applyQuaternion(fq); u.add(push);
      for (let s = 1; s <= n; s++) {
        prev.lerpVectors(from[0], rest[0], s / n);
        c.p.forEach((p, i) => {
          R1.lerpVectors(from[i + 1], rest[i + 1], s / n); const vel = c.v[i]; d0.copy(R1).sub(p).multiplyScalar(c.K[i]).add(u); av.copy(rest[i + 1]).sub(from[i + 1]).divideScalar(min(dt, 0.05)); vel.addScaledVector(d0, h).lerp(av, 1 - Math.exp(-(float ? 8 : c.c) * h)).multiplyScalar(Math.exp(-c.air * h));
          k0.copy(p); p.addScaledVector(vel, h);
          d0.copy(p).sub(R1).applyQuaternion(fi); c.free(d0); p.copy(d0.applyQuaternion(fq)).add(R1);
          // 길이를 지키고 너무 꺾이지 않게
          R0.lerpVectors(from[i], rest[i], s / n); k1.copy(R1).sub(R0); const L = k1.length(); k1.normalize(); d0.copy(p).sub(prev).normalize(); const a = k1.angleTo(d0); if (a > c.cap[i]) d0.lerpVectors(k1, d0, c.cap[i] / a).normalize(); p.copy(prev).addScaledVector(d0, L);
          vel.lerp(k1.copy(p).sub(k0).divideScalar(h), 0.6); prev.copy(p);
        });
      }
      // 뼈 돌리기
      m.copy(W).invert(); R0.copy(c.l[0]); q1.identity();
      c.bones.forEach((b, i) => { R1.copy(c.p[i]).applyMatrix4(m); d0.copy(R1).sub(R0).normalize().applyQuaternion(t.copy(q1).invert()); k1.copy(c.l[i + 1]).sub(c.l[i]).normalize(); b.quaternion.setFromUnitVectors(k1, d0); q1.multiply(b.quaternion); R0.copy(R1); });
      c.bones[0].updateMatrixWorld(true);
    }
  }

  // grip: 1 주먹, 0 편 손. ground: null이면(구르기, 헤엄) 발을 건드리지 않습니다
  function follow(hip, grip, ground, dt) {
    const q = k => J[k].quaternion;
    D.hips.copy(I); D.spine.copy(q('spine')); D.chest.copy(D.spine).multiply(q('chest'));
    D.neckHalf.copy(D.chest).multiply(t.copy(I).slerp(q('neck'), 0.45)); D.neck.copy(D.chest).multiply(q('neck'));
    for (const [s, k] of [['R', -1], ['L', 1]]) {
      D['arm' + s].copy(D.chest).multiply(q('arm' + s)); D['fore' + s].copy(D['arm' + s]).multiply(q('fore' + s));
      // 팔을 들면 어깨도 같이 올라갑니다
      v.set(0, -1, 0).applyQuaternion(q('arm' + s)); D['lift' + s].copy(D.chest).multiply(t.setFromAxisAngle(Z, k * 0.42 * smooth(-0.35, 1, v.y))).multiply(t.setFromAxisAngle(Y, -k * 0.22 * clamp(v.z)));
      D['thigh' + s].copy(q('thigh' + s)); D['shin' + s].copy(D['thigh' + s]).multiply(q('shin' + s)); D['foot' + s].copy(D['shin' + s]).multiply(q('foot' + s));
    }
    const sway = ground?.sway ?? 0; if (ground) hip = stand(hip, ground.plant, ground.land, ground.kneel, sway, ground.step, dt, ground.sit, ground.lock); else { release(); sink *= Math.exp(-18 * dt); }
    D.spineHalf.copy(D.hips).slerp(D.spine, 0.5);
    D.handR.copy(D.foreR).multiply(t.copy(I).slerp(q('handR'), 0.6)); // 손목은 덜 꺾고 나머지는 쥔 검이 기웁니다
    for (const b of order) {
      const k = FOLLOW[b.n], parent = b.up ? b.up.now : base;
      if (k) { b.now.copy(D[k]); if (ALIGN[b.n]) b.now.multiply(ALIGN[b.n]); b.now.multiply(b.rest); }
      else { // 손가락과 발끝은 부모를 그대로 따라가고, 손가락은 맙니다
        b.now.copy(parent).multiply(inv.copy(b.up.rest).invert()).multiply(b.rest);
        const f = /^(Right|Left)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(b.n);
        if (f) { // 기본 자세의 바깥 축에서 만 만큼을 뼈에 옮깁니다
          const s = f[1] === 'Right' ? 1 : -1, th = f[2] === 'Thumb', a = (th ? THUMB : CURL)[+f[3]] * grip;
          if (th) w.set(0.8, s * 0.6, 0).normalize(); else w.copy(Y).multiplyScalar(s);
          t.copy(b.rest).invert(); w.applyQuaternion(t); b.now.multiply(t.setFromAxisAngle(w, a));
        }
      }
      b.o.quaternion.copy(inv.copy(parent).invert().multiply(b.now));
    }
    J.hips.position.y = hipY + hip; J.hips.position.x = hipX + sway; model.position.y = hip; model.position.x = sway; model.updateMatrix();
    const local = n => { m.identity(); for (let o = B[n]; o && o !== root; o = o.parent) { if (o !== model) o.updateMatrix(); m.premultiply(o.matrix); } return v.setFromMatrixPosition(m); };
    // 검을 쥔 손, 방패를 멘 팔, 망토가 걸린 가슴의 자리를 실제 뼈에 맞춥니다
    const snap = (j, p) => { const g = J[j].parent; m.identity(); for (let o = g; o && o !== root; o = o.parent) { o.updateMatrix(); m.premultiply(o.matrix); } J[j].position.copy(p).applyMatrix4(m.invert()); };
    const bone = (n, off) => { local(n); return off ? w.copy(off).applyMatrix4(m) : w.copy(v); };
    snap('chest', bone('Spine2')); snap('armR', bone('RightArm')); snap('foreR', bone('RightForeArm')); snap('handR', bone('RightHand', palmIn.R)); snap('armL', bone('LeftArm')); snap('foreL', bone('LeftForeArm'));
  }
  return { root, J, M, follow, dangle, model, bones: B, legs: LEG, chains, straight: STRAIGHT, reach: ARM };
}

// 다른 재질과 같은 햇빛과 테두리 빛을 받고, 물에 젖으면 짙고 반들거립니다
function skinMaterial(mat) {
  const basic = THREE.Material.prototype.onBeforeCompile; mat.envMapIntensity = 1; if (mat.map) mat.map.anisotropy = 8; if (mat.normalMap) mat.normalMap.anisotropy = 4;
  mat.customProgramCacheKey = () => 'herobody';
  mat.onBeforeCompile = function (s, r) {
    basic.call(mat, s, r); Object.assign(s.uniforms, { uDye, uDyeMean, uCloth });
    s.vertexShader = 'varying vec3 vWq;\n' + s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvWq=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = 'uniform vec2 uWet;uniform vec4 uDye;uniform float uDyeMean;uniform sampler2D uCloth;varying vec3 vWq;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 c=diffuseColor.rgb; float l=dot(c,vec3(.3,.5,.2)), own=smoothstep(.10,.30,(c.b-max(c.r,c.g))/max(c.b,.004)), dark=smoothstep(uDyeMean*2.2,uDyeMean*1.1,l); float k=smoothstep(.35,.65,texture2D(uCloth,vMapUv).r)*max(own,dark)*uDye.w; diffuseColor.rgb=mix(c,uDye.rgb*clamp(l/uDyeMean,.22,2.4),k); }').replace('#include <color_fragment>', '#include <color_fragment>\nfloat wetK=uWet.y*smoothstep(.07,-.05,vWq.y-uWet.x); diffuseColor.rgb*=1.-.45*wetK;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.22,wetK*.8);');
  };
}
