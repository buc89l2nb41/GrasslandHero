// 나무, 덤불, 숲 바닥(고사리·버섯·그루터기·통나무)
// 줄기에서 가지, 잔가지로 자라게 한 뒤 가지 끝에 잎 뭉치를 답니다. 종류마다 모양이 다른 두 그루를 번갈아 씁니다. 잎은 leaves.js에서 만듭니다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, COMMON, SOFT_NORMAL, SEE_THROUGH, LITE, shed as forgetCopy, cull } from './shared.js';
import { DETAIL } from './textures.js';
import { TREES, HOUSES, POIS, rng, TAU, sin, cos, sqrt, hypot, lerp, smooth, max, min, floor, height, pathD, riverD, waterY, edge, town, addSolid } from './world.js';
import { leafAtlas, canopy, nested, attributes, tierAt, GROW } from './leaves.js';
import { makeFalling } from './fall.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 잎 그림 ----------
function canvasTexture(S, fill, draw) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = 'round'; draw(g, S);
  const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) d.data[i] = d.data[i + 1] = d.data[i + 2] = fill;
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const gray = v => `rgb(${v | 0},${v | 0},${v | 0})`;
// 깃털처럼 갈라진 가지: 소나무와 고사리
const featherTexture = (seed, fern) => canvasTexture(512, 150, (g, S) => {
  const R = rng(seed);
  const needles = (x, y, a, len, w) => { const n = len / 2.6; for (let i = 0; i < n; i++) { const k = i / n, px = x + cos(a) * len * k, py = y + sin(a) * len * k, l = w * (1 - k * 0.6) * (0.7 + 0.5 * R()); for (const s of [-1, 1]) { const b = a + s * (0.6 + 0.35 * R()); g.strokeStyle = gray(95 + 75 * R() + 70 * k); g.lineWidth = 2.1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + cos(b) * l, py + sin(b) * l); g.stroke(); } } g.strokeStyle = gray(70); g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * len, y + sin(a) * len); g.stroke(); };
  const up = -TAU / 4;
  if (fern) { for (let i = 0; i < 26; i++) { const k = i / 26, y = S - 14 - k * (S - 40), l = 150 * sin(0.35 + k * 2.6) * (1 - k * 0.35) + 10; for (const s of [-1, 1]) { const a = up + s * (1.25 - k * 0.35), v = 130 + 70 * R() + 40 * k; for (let j = 0; j < l / 11; j++) { const q = j * 11 / l, w = 12 * (1 - q * 0.8); g.fillStyle = gray(v * (0.82 + 0.25 * q)); g.beginPath(); g.ellipse(S / 2 + cos(a) * l * q, y + sin(a) * l * q, 8, w, a, 0, TAU); g.fill(); } } } g.strokeStyle = gray(105); g.lineWidth = 5; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 24); g.stroke(); return; }
  // 잔가지 사이로 틈이 보이게 성기게 놓고, 잔가지마다 다시 작은 가지를 냅니다
  for (let i = 0; i < 10; i++) { const k = i / 10, y = S - 30 - k * (S - 80); for (const s of [-1, 1]) { const l = 225 * (1 - k * 0.80) * (0.72 + 0.42 * R()), a = up + s * (1.0 - k * 0.3 + 0.16 * (R() - 0.5)), yy = y + (R() - 0.5) * 16; needles(S / 2, yy, a, l, 17); for (const q of [0.35, 0.62]) needles(S / 2 + cos(a) * l * q, yy + sin(a) * l * q, a - s * 0.62, l * 0.34, 13); } }
  needles(S / 2, S - 4, up, S - 22, 20);
});

// ---------- 재질 ----------
// tilt: 그림의 초록과 파랑에 잎마다 기운 방향이 담긴 경우, lod: 거리에 따라 서서히 줄이는 방법 (leaves.js)
function foliage(map, glow = 0.7, through = true, tilt = false, lod = null) {
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, alphaToCoverage: true });
  mat.customProgramCacheKey = () => 'foliage' + glow + through + tilt + JSON.stringify(lod);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = (lod?.base ? 'attribute vec3 aPivot;attribute vec2 aLod;\n' : '') + 'varying vec3 vWp;varying float vBack;\n' + COMMON + s.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      ${lod ? GROW(lod) : ''}
      vec3 ip=instanceMatrix[3].xyz; float g=gustAt(ip.xz+position.xz);
      float sw=sin(uTime*1.7+ip.x+position.y*.8+position.x*1.3)*.035+sin(uTime*3.9+position.z*3.+position.x*4.)*.018;
      transformed.xz+=vec2(.8,.45)*(g*.16+sw)*position.y*.26;
      transformed+=normal*sin(uTime*5.+position.x*9.+position.z*7.)*.012*(.4+g);
      vWp=(instanceMatrix*vec4(transformed,1.)).xyz;
      vec3 ve=normalize(vWp-cameraPosition); vBack=pow(clamp(dot(ve,uSun),0.,1.),3.);`);
    s.fragmentShader = 'varying vec3 vWp;varying float vBack;\n' + COMMON + (tilt ? s.fragmentShader.replace('#include <map_fragment>', `vec4 sampledDiffuseColor=texture2D(map,vMapUv); vec2 lean=(sampledDiffuseColor.gb*2.-1.)*(gl_FrontFacing?1.:-1.);
        sampledDiffuseColor.gb=sampledDiffuseColor.rr; diffuseColor*=sampledDiffuseColor; LEAF_CUT`).replace('#include <normal_fragment_maps>', `{ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 a0=dFdx(vMapUv),a1=dFdy(vMapUv); float sd=a0.x*a1.y-a1.x*a0.y<0.?-1.:1.;
        vec3 T=(q0*a1.y-q1*a0.y)*sd,B=(q1*a0.x-q0*a1.x)*sd; normal=normalize(normal+(T*lean.x/max(length(T),1e-9)+B*lean.y/max(length(B),1e-9))*.85); }`) : s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nLEAF_CUT'))
      .replace('#include <normal_fragment_begin>', SOFT_NORMAL)
      // 멀어질수록 잎이 야위지 않게 투명도를 보태 줍니다
      .replace('LEAF_CUT', `
        { vec2 px=fwidth(vMapUv)*${tilt ? '1024.' : '512.'}; diffuseColor.a*=1.+.24*max(0.,log2(max(px.x,px.y)));
        // 옆에서 본 잎 판은 길쭉한 가시처럼 보이므로 지웁니다
        vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); diffuseColor.a*=smoothstep(.10,.32,abs(dot(fn,normalize(vViewPosition)))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${through ? SEE_THROUGH : ''}
        float lum=clamp(vColor.r*.6+sampledDiffuseColor.r*.5,0.,1.3);
        diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.74,.90,1.0),diffuseColor.rgb*vec3(1.20,1.08,.76),smoothstep(.45,.98,lum));
        diffuseColor.rgb*=.90+.26*texture2D(uNoise,vWp.xz*.09+vWp.y*.07).g;`)
      // 햇빛이 실제로 닿은 잎만 빛을 통과시켜 노란 연두로 빛납니다
      .replace('#include <opaque_fragment>', `{ float turned=clamp(.35-.65*dot(normal,normalize((viewMatrix*vec4(uSun,0.)).xyz)),0.,1.);
        outgoingLight+=diffuseColor.rgb*vec3(1.25,1.12,.38)*sunDirect*.32*(vBack*1.5+turned*.55)*(.35+.65*vColor.r)*${glow.toFixed(2)}; }\n#include <opaque_fragment>`);
  };
  return mat;
}
// 껍질: uv.x 둘레(0~1), uv.y 길이(m). uv.y < -50이면 잘린 면이라 나이테를 그립니다
function bark() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'bark';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vWp;varying vec3 vWn;varying vec2 vB;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vB=uv; vWp=(instanceMatrix*vec4(transformed,1.)).xyz; vWn=normalize(mat3(instanceMatrix)*normal);`);
    s.fragmentShader = 'varying vec3 vWp;varying vec3 vWn;varying vec2 vB;\n' + COMMON + DETAIL + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      ${SEE_THROUGH}
      vec3 col=diffuseColor.rgb;
      vec4 n3=texture2D(uNoise,vWp.xz*.35+vWp.y*.3),bk=tx(vec2(vB.y,vB.x),TX_bark,SZ_bark),mo=tx(vWp.xz+vWp.y*.7,TX_moss,SZ_moss); vec2 bM=vec2(vB.y,vB.x*1.6),bS=slope(bk)*vec2(1.,.8);
      if(vB.y<-50.){ bS=vec2(0.); float r=vB.x*46.+n3.b*5.; col=srgb(vec3(.74,.60,.42))*(.78+.22*sin(r))*(1.-.35*smoothstep(.86,1.,vB.x)); col*=.82+.36*n3.b; }
      else{
        col*=.22+1.75*bk.x; col=mix(col,col*vec3(1.12,1.02,.90),bk.w); // 깊은 골은 어둡고 도드라진 판은 밝습니다
        float moss=smoothstep(.50,.72,n3.g*.6+n3.r*.4+vWn.y*.28+max(0.,.34-vB.y*.16)-.06+(bk.w-.5)*.16);
        col=mix(col,srgb(vec3(.42,.48,.22))*2.1*mo.x,moss*.85); bS=mix(bS,slope(mo),moss*.6);
      }
      diffuseColor.rgb=col;`).replace('#include <normal_fragment_maps>', 'normal=bend(normal,-vViewPosition,bM,bS);');
  };
  return mat;
}

// ---------- 모양 ----------
function limb(pts, r0, r1, N, S, flare = 0, u0 = 0) {
  const curve = new THREE.CatmullRomCurve3(pts), L = curve.getLength(), g = new THREE.TubeGeometry(curve, S, 1, N, false), p = g.attributes.position, uv = g.attributes.uv, c = V(0, 0, 0), v = V(0, 0, 0), col = [];
  for (let i = 0; i <= S; i++) {
    const t = i / S; curve.getPointAt(t, c); const root = flare * Math.exp(-t * L * 1.9);
    for (let j = 0; j <= N; j++) {
      const k = i * (N + 1) + j, a = j / N * TAU, r = lerp(r0, r1, t ** 0.85) * (1 + root * (0.55 + 0.75 * max(0, sin(a * 2.5 + u0)) ** 2 * (j === N ? 0 : 1)) + (flare ? 0.07 * sin(a * 3 + t * 5) : 0));
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); uv.setXY(k, j / N, t * L + u0); const ao = lerp(0.55, 1, smooth(0, 0.5, t * L + (flare ? 0 : 1))); col.push(ao, ao, ao);
    }
  }
  for (let i = 0; i <= S; i++) { const a = i * (N + 1); p.setXYZ(a + N, p.getX(a), p.getY(a), p.getZ(a)); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// 줄기 → 큰 가지 → 잔가지
function grow(K, seed) {
  const R = rng(seed), wood = [], clumps = [], rnd = () => R() - 0.5;
  const shoot = (p, d, len, r, level) => {
    const n = level ? 3 : 5, pts = [p.clone()], q = p.clone(), dir = d.clone();
    for (let i = 0; i < n; i++) { dir.x += rnd() * K.bend; dir.z += rnd() * K.bend; dir.y += (level ? K.lift : 0.06) / n; dir.normalize(); q.addScaledVector(dir, len / n); pts.push(q.clone()); }
    wood.push(limb(pts, r, r * (level ? 0.35 : 0.42), [10, 6, 4][level], [8, 4, 3][level], level ? 0 : 0.9, level ? R() * 5 : 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    if (level === 2) { clumps.push([q.x, q.y, q.z, K.clump * (0.8 + 0.45 * R())]); return; }
    const kids = level ? K.twigs : K.arms, from = level ? 0.4 : K.from;
    for (let i = 0; i < kids; i++) {
      const t = lerp(from, 0.98, (i + R() * 0.5) / kids), at = curve.getPointAt(t), ax = curve.getTangentAt(t), a = i * 2.4 + R() * 0.7, out = V(cos(a), 0, sin(a)); out.addScaledVector(ax, -out.dot(ax)).normalize();
      const s = level ? 0.55 : K.spread(t), way = ax.clone().multiplyScalar(level ? 0.65 : K.up).addScaledVector(out, 1).normalize(); if (at.y < 3) { way.y = max(way.y, 0.22); way.normalize(); } // 아래쪽 가지가 처지지 않게
      shoot(at, way, len * s * (0.8 + 0.4 * R()), r * lerp(0.62, 0.34, t) * (level ? 0.8 : 1), level + 1);
    }
    if (!level) clumps.push([q.x, q.y + 0.2, q.z, K.clump * 1.1]); else clumps.push([q.x, q.y, q.z, K.clump]);
  };
  shoot(V(0, -0.35, 0), V(rnd() * 0.12, 1, rnd() * 0.12).normalize(), K.tall, K.r, 0);
  return { wood: mergeGeometries(wood), clumps: K.r > 0.2 ? clumps.filter(c => c[1] - c[3] * 0.7 > 1.75) : clumps }; // 머리 높이 아래로는 잎을 달지 않습니다
}
// 잎 뭉치를 솎아 가지와 하늘이 사이로 보이게 합니다. 몇은 비우고 몇은 작게
function thin(clumps, seed, gone, small) { const R = rng(seed * 13 + 5); return clumps.map(c => { const q = R(), k = 0.58 + 0.2 * R(); return q < gone ? null : q < gone + small ? [c[0], c[1], c[2], c[3] * k] : c; }).filter(Boolean); }
function raw(pos, nor, uv, col, idx) {
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g;
}
// 휘어진 잎 판: 소나무 가지와 고사리. list의 원소는 {y, a, len, w, rise, droop, ao}
// base를 주면 멀어질수록 순번(rank)이 뒤인 가지부터 가늘어져 사라지고 남은 가지는 넓어집니다
function fronds(list, S = 3, base = 0) {
  const pos = [], nor = [], uv = [], col = [], idx = [], pivot = [], lod = [], cards = [];
  for (const f of list) {
    const dx = cos(f.a), dz = sin(f.a), b = pos.length / 3;
    for (let q = 0; q <= S; q++) { const t = q / S, r = f.len * t, y = f.y + f.rise * t - f.droop * t * t; for (const s of [-1, 0, 1]) { pos.push(dx * r - dz * f.w * s, y - s * s * f.w * 0.22, dz * r + dx * f.w * s); const ny = 0.8, k = hypot(ny, 0.7 * (0.3 + t)); nor.push(dx * 0.7 * (0.3 + t) / k - dz * s * 0.25, ny / k, dz * 0.7 * (0.3 + t) / k + dx * s * 0.25); uv.push(s * 0.5 + 0.5, 1 - t); const ao = lerp(0.36, 1, t ** 0.8) * f.ao; col.push(ao, ao, ao); pivot.push(dx * r, y, dz * r); lod.push(f.rank ?? 0, 1.6); } }
    const own = []; for (let q = 0; q < S; q++) for (let s = 0; s < 2; s++) { const e = b + q * 3 + s; own.push(e, e + 1, e + 3, e + 1, e + 4, e + 3); } idx.push(...own); cards.push({ rank: f.rank, shut: true, full: own, coarse: own });
  }
  if (base) return nested(attributes({ position: [pos, 3], normal: [nor, 3], uv: [uv, 2], color: [col, 3], aPivot: [pivot, 3], aLod: [lod, 2] }), cards, base);
  return raw(pos, nor, uv, col, idx);
}
function pine(seed, base) {
  const R = rng(seed), H = 6.2, T = 24, l = [];
  for (let i = 0; i < T; i++) { const k = (i / (T - 1)) ** 0.9, len = lerp(2.05, 0.46, k ** 0.9) * (0.85 + 0.25 * R()), n = Math.round(lerp(11, 7, k)); for (let j = 0; j < n; j++) { const q = len * (0.75 + 0.45 * R()), st = k ** 4; l.push({ y: lerp(0.95, H, k) + (R() - 0.5) * 0.22, a: (j + (i % 2) * 0.5 + (R() - 0.5) * 0.6) / n * TAU, len: q, w: q * 0.40, rise: q * lerp(0.22, 1.5, st), droop: q * lerp(0.62, 0.1, st), ao: lerp(0.72, 1.08, k), rank: 0.85 * ((l.length * 0.618034) % 1) }); } }
  return fronds(l, 3, base);
}
const pineWood = seed => { const R = rng(seed), l = [limb([V(0, -0.35, 0), V(0.04, 2, 0.02), V(-0.02, 4.4, 0), V(0, 6.3, 0)], 0.22, 0.02, 9, 8, 0.8)]; for (let i = 0; i < 9; i++) { const a = R() * TAU, y = 0.9 + R() * 0.9, q = 0.4 + R() * 0.5; l.push(limb([V(0, y, 0), V(cos(a) * q * 0.5, y + 0.02, sin(a) * q * 0.5), V(cos(a) * q, y - 0.08, sin(a) * q)], 0.035, 0.012, 4, 2)); } return mergeGeometries(l); }; // 아래쪽 마른 가지

const KINDS = [
  { tall: 3.3, r: 0.34, arms: 7, twigs: 4, from: 0.42, up: 0.5, lift: 0.45, bend: 0.42, clump: 0.86, spread: t => lerp(0.95, 0.6, t), bark: [0.50, 0.42, 0.34], twig: 0.50, leaf: 0.115, thin: [0.24, 0.42] }, // 넓게 퍼진 참나무
  { tall: 4.7, r: 0.26, arms: 9, twigs: 3, from: 0.38, up: 0.95, lift: 0.55, bend: 0.34, clump: 0.78, spread: t => lerp(0.52, 0.36, t), bark: [0.56, 0.50, 0.43], twig: 0.46, leaf: 0.10, thin: [0.24, 0.42] }, // 키 큰 느릅나무
  { tall: 6.2, r: 0.17, arms: 15, twigs: 2, from: 0.16, up: 2.6, lift: 0.5, bend: 0.16, clump: 0.46, spread: t => lerp(0.26, 0.13, t), bark: [0.62, 0.59, 0.52], twig: 0.38, leaf: 0.085, thin: [0.12, 0.35] }, // 포플러
];
function bush(seed) { const R = rng(seed), l = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.14 + 0.5 * sqrt(i / 9); l.push([cos(a) * r, 0.34 + 0.34 * (1 - i / 9) + R() * 0.1, sin(a) * r, 0.34 + 0.12 * R()]); } return l; }

export function makeTrees() {
  const group = new THREE.Group(), o = new THREE.Object3D(), sets = [], shed = [], wood = bark(), atlas = [0, 1, 2, 3].map(k => leafAtlas(k, 41 + k)), feather = featherTexture(9, false);
  const LODS = [0, 1, 2, 3, 4].map(k => (k === 3 ? { rate: 1.5, base: 0.16, end: 94 } : k === 4 ? { rate: 0.75, base: 0.42 } : { rate: 1, base: 0.15 })).map(l => (LITE ? { ...l, rate: l.rate * 1.5 } : l)), mats = LODS.map((l, k) => (k === 4 ? foliage(feather, 0.45, true, false, l) : foliage(atlas[k], 0.7, true, true, l)));
  // 그림자는 거리 단계와 상관없이 늘 같은 판이 만듭니다. 화면에는 그리지 않습니다
  const ghost = map => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false, ...(map ? { map, alphaTest: 0.45 } : {}) }), ghosts = [ghost(), ghost(), ghost(), ghost(atlas[3]), ghost(feather)];
  const mesh = (g, m, n, shadow) => { const q = new THREE.InstancedMesh(forgetCopy(g), m, n); q.castShadow = shadow; q.receiveShadow = true; q.frustumCulled = false; q.count = 0; q.setColorAt(0, new THREE.Color()); group.add(q); return q; };
  for (let type = 0; type < 5; type++) for (let v = 0; v < 2; v++) {
    const list = TREES.filter(t => t.type === type).filter((_, i) => i % 2 === v), n = list.length; if (!n) continue;
    const K = KINDS[type], seed = type * 31 + v * 7 + 3, tree = K && grow(K, seed), cl = tree ? thin(tree.clumps, seed, ...K.thin) : type === 3 ? bush(seed) : null;
    for (const t of list) {
      o.position.set(t.x, t.y, t.z); o.rotation.set((t.tint - 0.5) * 0.06, t.rot, 0); o.scale.set(t.s, t.s * (0.92 + 0.2 * ((t.rot * 7) % 1)), t.s); o.updateMatrix(); t.mat = o.matrix.clone();
      const c = new THREE.Color(), q = t.tint; if (type === 4) c.setHSL(0.205 + q * 0.06, 0.30, 0.42 + 0.08 * q); else c.setHSL(0.165 + q * 0.095, 0.40 + 0.08 * q, 0.49 + (1 - q) * 0.07); t.col = c;
      if (K) shed.push({ t, clumps: cl, size: K.leaf });
      t.wood = type === 4 ? new THREE.Color(0.48, 0.37, 0.29) : K ? new THREE.Color(...K.bark).multiplyScalar(0.85 + 0.3 * q) : null;
    }
    const lod = LODS[type], w = type === 4 ? pineWood(seed) : tree?.wood;
    const leaf = type === 4 ? pine(seed, lod.base) : canopy(cl, seed, { len: K?.twig ?? 0.30, dense: type === 3 ? 4 : 2.0, one: K?.leaf ?? 0.06, base: lod.base, shut: type === 3 ? 0.4 : 0.13 });
    sets.push({ list, rate: lod.rate, far: type === 3 ? 100 : 1e9, tiers: leaf.tiers.map(g => mesh(g, mats[type], n, false)), shade: mesh(leaf.shade, ghosts[type], n, true), wood: w && [mesh(w, wood, n, true), mesh(w, wood, n, false)] });
  }
  forestFloor(sets, mesh, wood, o);
  // 카메라가 몇 걸음 움직일 때마다 가까운 나무와 먼 나무를 다시 나눕니다.
  // group.near: 설정의 '먼 나무'. 1보다 크면 그만큼 더 가까이에서 단순한 모양으로 바꿉니다. 바꾸면 relod()로 다시 나눕니다
  let ox = 1e9, oz = 1e9; group.near = 1; group.relod = () => { ox = oz = 1e9; };
  group.lod = cam => {
    if (hypot(cam.x - ox, cam.z - oz) < 4) return; ox = cam.x; oz = cam.z;
    for (const s of sets) {
      const all = [s.only, ...(s.tiers ?? []), s.shade, ...(s.wood ?? [])].filter(Boolean), put = (m, t, c) => { const i = m.count++; m.setMatrixAt(i, t.mat); m.setColorAt(i, c); };
      for (const m of all) m.count = 0;
      for (const t of s.list) {
        const d = hypot(t.x - ox, t.z - oz); if (d > s.far) continue; if (s.only) { put(s.only, t, t.col); continue; }
        put(s.tiers[tierAt(d * s.rate * group.near)], t, t.col); if (d * group.near < 62) put(s.shade, t, t.col); if (s.wood) put(s.wood[d * group.near < 62 ? 0 : 1], t, t.wood);
      }
      for (const m of all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; cull(m); }
    }
  };
  group.fall = makeFalling(group, shed, [0, 1, 2].map(k => foliage(atlas[k], 0.7, true, true))); // 떨어지는 잎
  return group;
}

// ---------- 숲 바닥 ----------
function forestFloor(sets, mesh, wood, o) {
  const R = rng(515), big = TREES.filter(t => t.type !== 3 && t.type !== 2), white = new THREE.Color(1, 1, 1), ferns = [], shrooms = [], stumps = [], logs = [];
  const free = (x, z, pad = 2) => edge(x, z) > 12 && town(x, z) < 0.01 && pathD(x, z) > pad && riverD(x, z) > 13 && height(x, z) > waterY(x, z) + 0.5 && !HOUSES.some(h => hypot(h.x - x, h.z - z) < h.r + 1) && !POIS.some(p => p.type !== 'village' && hypot(p.x - x, p.z - z) < p.r);
  const put = (l, x, z, s, col, tilt = 0) => { const y = height(x, z), sx = (height(x + 0.5, z) - height(x - 0.5, z)), sz = (height(x, z + 0.5) - height(x, z - 0.5)); if (hypot(sx, sz) > 0.7) return null; o.position.set(x, y, z); o.rotation.set(sz * tilt, R() * TAU, -sx * tilt, 'YXZ'); o.scale.setScalar(s); o.updateMatrix(); const t = { x, z, mat: o.matrix.clone(), col, wood: col, yaw: o.rotation.y }; l.push(t); return t; };
  for (const t of big) {
    for (let i = 0; i < 3; i++) if (R() < 0.55) { const a = R() * TAU, r = 0.8 + R() * 2.6, x = t.x + sin(a) * r, z = t.z + cos(a) * r; if (free(x, z)) put(ferns, x, z, 0.65 + R() * 0.6, new THREE.Color().setHSL(0.165 + R() * 0.05, 0.50, 0.47 + R() * 0.08)); }
    if (R() < 0.35) { const a = R() * TAU; for (let i = 0; i < 4; i++) { const r = 0.5 + R() * 0.5, b = a + (R() - 0.5) * 1.2, x = t.x + sin(b) * r * t.s, z = t.z + cos(b) * r * t.s; if (free(x, z)) put(shrooms, x, z, 0.5 + R() * 0.7, white); } }
    if (R() < 0.10) { const a = R() * TAU, x = t.x + sin(a) * 3.4, z = t.z + cos(a) * 3.4; if (free(x, z, 2.6) && put(stumps, x, z, 0.8 + R() * 0.5, new THREE.Color(0.50, 0.42, 0.34), 0.5)) addSolid(x, z, 0.42); }
    if (R() < 0.07) { const a = R() * TAU, x = t.x + sin(a) * 3.8, z = t.z + cos(a) * 3.8, l = free(x, z, 4.2) && put(logs, x, z, 0.85 + R() * 0.4, new THREE.Color(0.47, 0.40, 0.33), 0.8); if (l) for (const q of [-1.1, -0.4, 0.4, 1.1]) addSolid(x + cos(l.yaw) * q, z - sin(l.yaw) * q, 0.36); }
  }
  const add = (list, g, m, reach, shadow) => list.length && sets.push({ list, far: reach, only: mesh(g, m, list.length, shadow) });
  const F = rng(8), fr = []; for (let i = 0; i < 11; i++) fr.push({ y: 0.02, a: i * 2.4 + F(), len: 0.55 + 0.3 * F(), w: 0.15, rise: 0.5 + 0.25 * F(), droop: 0.42 + 0.2 * F(), ao: 0.85 + 0.2 * F() });
  add(ferns, fronds(fr, 4), foliage(featherTexture(22, true), 0.6, false, false, { end: 50 }), 55, false);
  // 잘린 면이 있는 통나무와 그루터기
  const cap = (c, axis, r) => { const pos = [c.x, c.y, c.z], uv = [0, -99], nor = [axis.x, axis.y, axis.z], col = [1, 1, 1], idx = [], N = 14, u = V(axis.y, axis.z, axis.x).cross(axis).normalize(), w = axis.clone().cross(u); for (let i = 0; i <= N; i++) { const a = i / N * TAU; pos.push(c.x + (u.x * cos(a) + w.x * sin(a)) * r, c.y + (u.y * cos(a) + w.y * sin(a)) * r, c.z + (u.z * cos(a) + w.z * sin(a)) * r); uv.push(1, -99); nor.push(axis.x, axis.y, axis.z); col.push(1, 1, 1); if (i) idx.push(0, i, i + 1); } return raw(pos, nor, uv, col, idx); };
  add(stumps, mergeGeometries([limb([V(0, -0.3, 0), V(0.01, 0, 0), V(0, 0.26, 0), V(0, 0.5, 0)], 0.36, 0.31, 14, 5, 0.9), cap(V(0, 0.5, 0), V(0, 1, 0), 0.315)]), wood, 75, true);
  add(logs, mergeGeometries([limb([V(-1.5, 0.22, 0), V(-0.5, 0.25, 0.04), V(0.5, 0.24, -0.03), V(1.5, 0.21, 0)], 0.29, 0.23, 14, 6, 0, 3), cap(V(-1.5, 0.22, 0), V(-1, 0, 0), 0.29), cap(V(1.5, 0.21, 0), V(1, 0, 0), 0.23), limb([V(0.5, 0.35, 0.08), V(0.62, 0.62, 0.2), V(0.6, 0.8, 0.34)], 0.07, 0.04, 6, 3, 0, 2)]), wood, 75, true);
  // 버섯: 갈색 갓과 흰 대
  const paint = (pts, a, b) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 10), c = []; for (let i = 0; i < g.attributes.position.count; i++) { const k = smooth(a[3], b[3], g.attributes.position.getY(i)); c.push(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  const one = (x, z, s) => [paint([[0.02, 0], [0.028, 0.03], [0.018, 0.09], [0.018, 0.12]], [0.55, 0.48, 0.38, 0], [0.86, 0.80, 0.68, 0.08]), paint([[0, 0.105], [0.055, 0.1], [0.075, 0.108], [0.066, 0.14], [0.035, 0.168], [0, 0.175]], [0.72, 0.60, 0.44, 0.1], [0.42, 0.22, 0.12, 0.135])].map(g => g.scale(s, s, s).translate(x, 0, z));
  const sm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); add(shrooms, mergeGeometries([...one(0, 0, 1.3), ...one(0.13, 0.04, 0.85), ...one(-0.05, 0.12, 0.65)]), sm, 30, false);
}
