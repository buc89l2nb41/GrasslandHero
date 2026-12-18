// 마을: 집, 예배당, 물레방아, 돌다리, 우물, 장터
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './shared.js';
import { BUILD as SHOPS, face } from './houses.js';
import { HOMES } from './homes.js';
import { makeCamps } from './camp.js';
import { makeTower } from './tower.js';
import { stoneBridge, basin, ring, weeds, DRESSED } from './masonry.js';
import { HOUSES, STOREY, BRIDGE, DOCK, PLAZA, POI, bridgeY, height, waterY, pathD, riverD, rng, addSolid, addWall, PI, TAU, sin, cos, hypot, atan2, smooth } from './village-math.js';

const V3 = THREE.Vector3;
// 이 자리의 땅 높이, 수면 높이, 강의 영향(1 물가 ~ 0). 0.25m 칸으로 기억해 둡니다. 강에서 멀거나 땅이 높으면 약해집니다
const sites = new Map();
function site(x, z) {
  const i = Math.round(x * 4), j = Math.round(z * 4), key = i * 8192 + j; let s = sites.get(key); if (s) return s;
  const X = i / 4, Z = j / 4, w = waterY(X, Z), g = height(X, Z); s = { g, w, k: g < w + 0.15 ? 1 : smooth(18, 13.2, riverD(X, Z)) * smooth(3.4, 1.4, g - w) }; sites.set(key, s); return s;
}
// 색으로 재질을 짐작합니다: 갈색·청록 덧문 = 나무, 회색 = 돌, 어두운 파랑·검정 = 쇠와 유리, 나머지 원색 = 천
const guesses = new Map();
function guess(color) {
  if (guesses.has(color)) return guesses.get(color);
  const c = new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace), h = c.h * 360;
  const m = c.s < 0.22 ? (c.l < 0.3 ? 6 : 3) : c.l < 0.35 && h > 190 && h < 260 ? 6 : (h > 14 && h < 46 && c.l < 0.68) || (h > 120 && h < 190) ? 1 : 5;
  guesses.set(color, m); return m;
}
// 쓰지 않는 점을 빼고, 면마다 점을 나눠 쓰게 둡니다
// 점이 면마다 따로 있는 조각(공 모양 등)은 자리와 방향이 같은 점을 하나로 합칩니다. 뒤에 붙는 값은 모두 자리로 정해지므로 모양은 그대로이고 점만 줄어듭니다
// 같은 공 모양(같은 잘게 나눈 정도)은 합치는 방법이 같으므로 한 번 구해 두고 다시 씁니다
const welds = new Map();
function weld(P, N) {
  const n = P.count, idx = new Array(n), from = [], seen = new Map(), r = v => Math.round(v * 1e5);
  for (let i = 0; i < n; i++) { const k = `${r(P.getX(i))},${r(P.getY(i))},${r(P.getZ(i))},${r(N.getX(i))},${r(N.getY(i))},${r(N.getZ(i))}`; let j = seen.get(k); if (j === undefined) { j = from.length; seen.set(k, j); from.push(i); } idx[i] = j; }
  return { idx, from };
}
function tidy(geo) {
  const g = geo.clone(), P = geo.attributes.position, N = geo.attributes.normal, I = geo.index; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  let idx, from;
  if (!I) { // 기억해 둔 방법은 합칠 점들의 자리·방향이 정말 같은지 확인하고 씁니다(깎은 돌처럼 면마다 방향이 다른 조각이 있습니다)
    const key = geo.type === 'IcosahedronGeometry' ? `${geo.parameters.detail}:${P.count}` : null, w = key && welds.get(key), A = P.array, B = N.array;
    let ok = !!w; if (ok) for (let i = 0; i < P.count && ok; i++) { const j = w.from[w.idx[i]]; for (let c = 0; c < 3; c++) if (Math.abs(A[i * 3 + c] - A[j * 3 + c]) > 1e-4 || Math.abs(B[i * 3 + c] - B[j * 3 + c]) > 1e-4) { ok = false; break; } }
    ({ idx, from } = ok ? w : weld(P, N)); if (key && !w) welds.set(key, { idx, from });
  }
  else { const to = new Int32Array(P.count).fill(-1); from = []; idx = new Array(I.count); for (let i = 0; i < I.count; i++) { const q = I.getX(i); if (to[q] < 0) { to[q] = from.length; from.push(q); } idx[i] = to[q]; } }
  for (const [k, A] of [['position', P], ['normal', N]]) { const a = new Float32Array(from.length * 3); from.forEach((q, i) => { a[i * 3] = A.getX(q); a[i * 3 + 1] = A.getY(q); a[i * 3 + 2] = A.getZ(q); }); g.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  g.setIndex(idx); return g;
}
// 눈에 띄지 않을 만큼만 짧은 수로 바꿉니다. 자리(position)는 길 찾기와 시야 검사에 쓰므로 남깁니다
function slim(g) {
  const free = function () { this.array = new this.array.constructor(0); }, A = g.attributes;
  const pack = (k, make) => { const a = A[k], n = a.count, o = make(n); for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) o.set(i * 4 + c, a.array[i * a.itemSize + c]); g.setAttribute(k, o.attr); };
  const half = n => { const u = new Uint16Array(n * 4), attr = new THREE.BufferAttribute(u, 4); attr.isFloat16BufferAttribute = true; return { set: (i, v) => { u[i] = THREE.DataUtils.toHalfFloat(v); }, attr }; }; // Float16BufferAttribute는 배열을 베껴 가므로 직접 표시합니다
  pack('normal', n => { const u = new Int8Array(n * 4); return { set: (i, v) => { u[i] = Math.round(Math.max(-1, Math.min(1, v)) * 127); }, attr: new THREE.BufferAttribute(u, 4, true) }; });
  pack('aSize', half); pack('aDamp', half);
  { const m = A.aMat.array; pack('aLoc', n => { const h = half(n); for (let i = 0; i < n; i++) h.set(i * 4 + 3, m[i]); return h; }); g.deleteAttribute('aMat'); } // 재질 번호는 aLoc의 넷째 칸에 넣습니다
  pack('color', n => { const h = half(n); for (let i = 0; i < n; i++) h.set(i * 4 + 3, 1); return h; });
  g.computeBoundingSphere(); g.computeBoundingBox(); for (const k in g.attributes) if (k !== 'position') g.attributes[k].onUpload(free); return g;
}
// 멀리서 볼 거친 조각: 조각을 축마다 몇 칸으로 나눠, 같은 칸에서 같은 쪽을 보는 점을 하나로 모읍니다.
// 면이 보는 쪽(여섯 방향)을 따로 모으므로 상자 모서리는 살고, 둥근 돌과 잘게 나눈 벽만 성글어집니다. 아주 작은 조각은 뺍니다(null)
const DROP = 0.08, CELL = 0.3, LOD_FAR = 40;
function coarse(g, b) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, I = g.index.array;
  const lo = [b.min.x, b.min.y, b.min.z], ext = [b.max.x - lo[0], b.max.y - lo[1], b.max.z - lo[2]]; if (Math.max(...ext) < DROP) return null; if (n <= 24) return g;
  const D = ext.map(e => Math.min(8, Math.max(2, Math.ceil(e / CELL)))), slot = new Int32Array(D[0] * D[1] * D[2] * 6).fill(-1), to = new Int32Array(n), sum = [];
  for (let i = 0; i < n; i++) {
    let key = 0; for (let a = 0; a < 3; a++) key = key * D[a] + (ext[a] > 0 ? Math.min(D[a] - 1, Math.floor((P[i * 3 + a] - lo[a]) / ext[a] * D[a])) : 0);
    const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), face = ax >= ay && ax >= az ? (x > 0 ? 0 : 1) : ay >= az ? (y > 0 ? 2 : 3) : (z > 0 ? 4 : 5); key = key * 6 + face;
    let j = slot[key]; if (j < 0) { j = slot[key] = sum.length; sum.push([0, 0, 0, 0, 0, 0, 0]); } const s = sum[j]; for (let a = 0; a < 3; a++) { s[a] += P[i * 3 + a]; s[a + 3] += N[i * 3 + a]; } s[6]++; to[i] = j;
  }
  if (sum.length > n * 0.8) return g;
  const idx = [], seen = new Set(); for (let i = 0; i < I.length; i += 3) { const a = to[I[i]], c = to[I[i + 1]], d = to[I[i + 2]]; if (a === c || c === d || a === d) continue; const k = [a, c, d].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); idx.push(a, c, d); }
  if (!idx.length) return null;
  const pos = new Float32Array(sum.length * 3), nor = new Float32Array(sum.length * 3); sum.forEach((s, j) => { const l = Math.hypot(s[3], s[4], s[5]) || 1; for (let a = 0; a < 3; a++) { pos[j * 3 + a] = s[a] / s[6]; nor[j * 3 + a] = s[a + 3] / l; } });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
// 마을을 어떻게 지을지: high 가까운 집은 원래대로·먼 집은 거친 조각, simple 거친 조각만(메모리를 덜 씀)
const MODE = { high: true, low: true, lods: [] };
class Kit {
  // wide: 마을 곳곳에 흩어진 것을 한 덩어리로 묶은 것. 거리로 바꿀 수 없으니 high에서는 원래 조각만 씁니다
  constructor(seed, wide = false) { this.list = []; this.low = []; this.R = rng(seed); this.base = new THREE.Matrix4(); this.hi = MODE.high; this.lo = MODE.low && !(MODE.high && wide); }
  at(x, y, z, rot = 0) { this.base.makeRotationY(rot).setPosition(x, y, z); return this; }
  // m: 재질 번호 (shared.js의 crafted). 비우면 색을 보고 정합니다.
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, vary = 0.1, m) { return this.put(geo, color, new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(1, 1, 1)), vary, m); }
  // warp: 집 전체를 조금 기울이고 처지게 하는 함수, tint: 자리마다 때와 그을음을 입히는 함수 (집 안 좌표)
  put(geo, color, matrix, vary = 0.1, m = this.m ?? guess(color)) {
    const g = tidy(geo); g.computeBoundingBox();
    // 조각 자신의 좌표를 긴 쪽이 x가 되게 적어 둡니다. 조각마다 무늬가 겹치지 않게 조금씩 밉니다. 거친 조각도 같은 값을 써서 멀리서 봐도 무늬와 색이 같습니다
    const b = g.boundingBox, s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], o = [0, 1, 2].sort((i, j) => s[j] - s[i]), q = this.R(), mid = b.getCenter(new V3()).toArray(), box = geo.type === 'BoxGeometry';
    // exact: 돌다리처럼 돌 사이로 아래가 비치는 곳은 거칠게 만들면 틈이 벌어지므로 원래 조각을 씁니다
    const c = new THREE.Color(color).multiplyScalar(1 + (this.R() - 0.5) * 2 * vary), lo = this.lo ? (this.exact ? g : coarse(g, b)) : null;
    const finish = g => {
      const p = g.attributes.position.array, l = new Float32Array(p.length), z = new Float32Array(p.length / 3 * 4);
      for (let i = 0, j = 0; i < p.length; i += 3, j += 4) { for (let a = 0; a < 3; a++) { l[i + a] = p[i + o[a]] - mid[o[a]]; z[j + a] = box || a === 0 ? s[o[a]] / 2 : 50; } z[j + 3] = q; } // 둥근 조각은 양 끝만 닳습니다
      g.setAttribute('aLoc', new THREE.BufferAttribute(l, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(z, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(p.length / 3).fill(m), 1));
      g.applyMatrix4(matrix); const P = g.attributes.position, n = P.count, a = new Float32Array(n * 3), v = new V3();
      for (let i = 0; i < n; i++) { let t = 1; if (this.warp || this.tint) { v.fromBufferAttribute(P, i); if (this.tint) t = this.tint(v); if (this.warp) { this.warp(v); P.setXYZ(i, v.x, v.y, v.z); } } a[i * 3] = c.r * t; a[i * 3 + 1] = c.g * t; a[i * 3 + 2] = c.b * t; }
      g.applyMatrix4(this.base);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      { // 강의 물기: 물 위 높이, 땅 위 높이, 강의 영향, 물보라. soak는 늘 젖은 물건, fresh는 새로 갈아 끼운 나무
        const D = new Float32Array(n * 4), s = this.splash, f = this.fresh ? 0.25 : 1;
        for (let i = 0; i < n; i++) { if (this.soak) { D.set([9, 9, this.fresh ? 0.2 : 0, this.fresh ? -1 : this.soak], i * 4); continue; } const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = site(x, z); D.set([y - q.w, y - q.g, q.k * f, this.fresh ? -1 : s ? smooth(s.r, s.r * 0.35, hypot(x - s.x, y - s.y, z - s.z)) * s.k : 0], i * 4); }
        g.setAttribute('aDamp', new THREE.BufferAttribute(D, 4));
      }
      return g;
    };
    const full = this.hi || lo === g ? finish(g) : null, rough = lo === g ? full : lo && finish(lo); if (this.hi) this.list.push(full); if (rough) this.low.push(rough);
    this.last = [...new Set([this.hi ? full : null, rough].filter(Boolean))]; return this;
  }
  // 방금 넣은 조각을 옮깁니다(원래 조각과 거친 조각 둘 다)
  shift(o) { for (const g of this.last ?? []) g.translate(o.x, o.y, o.z); return this; }
  // 이미 다 만든 조각(야영지의 짚·통나무)은 그대로 넣습니다
  keep(g) { if (this.hi) this.list.push(g); if (this.lo) this.low.push(g); return this; }
  box(w, h, d, color, x, y, z, rx, ry, rz, vary, m) { const q = l => this.warp ? Math.min(12, Math.max(1, Math.ceil(l / 0.6))) : 1; return this.add(new THREE.BoxGeometry(w, h, d, q(w), q(h), q(d)), color, x, y, z, rx, ry, rz, vary, m); }
  cyl(r0, r1, h, color, x, y, z, n = 10, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(r0, r1, h, n), color, x, y, z, rx, ry, rz); }
  ball(r, color, x, y, z) {
    const leafy = color === 0x5a7038, g = new THREE.IcosahedronGeometry(r, leafy ? 2 : r < 0.07 ? 1 : 2), p = g.attributes.position, n = g.attributes.normal, v = new V3(), q = this.R() * 9;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); if (leafy) { const s = r * (1.12 + 0.20 * sin(v.x * 8 + q) * sin(v.y * 9 + q) + 0.16 * sin(v.z * 13 + q * 2)); p.setXYZ(i, v.x * s, v.y * s, v.z * s); } } // 잎 뭉치는 울퉁불퉁하게
    return this.add(g, color, x, y, z, 0, 0, 0, 0.1, leafy ? 9 : 0);
  }
  // 원래 조각과 거친 조각을 둘 다 만들었으면 묶어서 돌려주고, 거리에 따라 하나만 보이게 합니다(MODE.lods)
  // 거친 쪽은 충돌·시야 검사에서 빼도록 표시합니다(twin)
  mesh(mat) {
    const make = list => { if (!list.length) return null; const m = new THREE.Mesh(slim(mergeGeometries(list)), mat); m.castShadow = m.receiveShadow = true; return m; };
    const hi = this.hi ? make(this.list) : null, lo = this.lo ? make(this.low) : null; this.list = []; this.low = [];
    if (!hi || !lo) return hi || lo || new THREE.Group();
    const g = new THREE.Group(); hi.userData.lod = true; lo.userData.twin = true; lo.raycast = () => {}; lo.visible = false; g.add(hi, lo); MODE.lods.push({ hi, lo }); return g;
  }
}
const C = { wall: 0xf0e2c4, timber: 0x6a4630, stone: 0xa39c8d, dark: 0x4a3324, glass: 0x34506b, door: 0x7d4a2a, gold: 0xe0aa3e, iron: 0x3b3d42 };

function bridge(k) {
  k.at(BRIDGE.x, 0, BRIDGE.z);
  const L = BRIDGE.half + 0.5, W = BRIDGE.width + 0.3, sh = new THREE.Shape(), y = z => bridgeY(z + BRIDGE.z);
  sh.moveTo(-L, -2.2);
  for (let i = 0; i <= 24; i++) { const u = -L + i / 24 * 2 * L; sh.lineTo(u, y(u) - 0.1); }
  sh.lineTo(L, -2.2); 
  const arch = (c, r, hgt) => { for (let i = 0; i <= 14; i++) { const a = i / 14 * PI; sh.lineTo(c + cos(a) * r, -0.55 + sin(a) * hgt); } };
  for (const c of [6.3, 0, -6.3]) { sh.lineTo(c + 2.6, -2.2); arch(c, 2.6, c ? 1.5 : 1.85); sh.lineTo(c - 2.6, -2.2); }
  k.add(new THREE.ExtrudeGeometry(sh, { depth: W * 2, bevelEnabled: false }).translate(0, 0, -W), 0x9b917f, 0, 0, 0, 0, -PI / 2, 0, 0.02, DRESSED);
  k.exact = true; stoneBridge(k, { L, W, deck: y, face }); k.exact = false; for (const s of [-1, 1]) for (const z of [-L, L]) lantern(k, s * W, y(z) + 1.02, z);
}
const LAMPS = []; // 주위를 비추는 불빛 자리. power 밝기, fire 모닥불
function lantern(k, x, y, z) {
  const at = new V3(x, y + 0.17, z).applyMatrix4(k.base); LAMPS.push({ x: at.x, y: at.y, z: at.z, power: 3 });
  k.box(0.2, 0.05, 0.2, C.iron, x, y + 0.03, z); k.box(0.15, 0.24, 0.15, 0xffd98a, x, y + 0.17, z, 0, 0, 0, 0, 7);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.025, 0.26, 0.025, C.iron, x + a * 0.085, y + 0.17, z + b * 0.085);
  k.add(new THREE.ConeGeometry(0.17, 0.15, 4), C.iron, x, y + 0.37, z, 0, PI / 4);
}
const barrel = (k, x, z, y = height(x, z)) => {
  // 배가 부른 널판을 하나씩 세우고 쇠테 네 줄과 뚜껑 널을 얹습니다
  const N = 13, H = 0.88, belly = t => 0.272 + 0.078 * sin(t * PI), turn = k.R() * 6;
  for (let i = 0; i < N; i++) {
    const g = new THREE.BoxGeometry(1, 1, 0.045, 1, 5, 1), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) + 0.5, r = belly(t); p.setXYZ(j, p.getX(j) * 2 * r * Math.tan(PI / N) * 0.965, t * H, r + p.getZ(j)); }
    g.computeVertexNormals(); k.add(g, 0x8f6138, x, y + k.R() * 0.012, z, 0, turn + i / N * TAU, 0, 0.22, 1);
  }
  k.cyl(0.25, 0.25, 0.8, 0x4a3324, x, y + 0.42, z, 13);
  for (let i = 0; i < 5; i++) { const u = (i - 2) * 0.096; k.box(0.092, 0.03, 2 * Math.sqrt(0.245 ** 2 - u * u * 0.9), 0xa07246, x + cos(turn) * u, y + 0.825, z - sin(turn) * u, 0, turn, 0, 0.2, 1); }
  for (const t of [0.07, 0.25, 0.75, 0.93]) { const r = belly(t) + 0.038; k.add(new THREE.CylinderGeometry(r - (t > 0.5 ? 0.004 : 0), r - (t > 0.5 ? 0 : 0.004), 0.05, 26, 1, true), 0x45464a, x, y + t * H, z, 0, turn, 0, 0.1, 6); for (const a of [0.1, 0.2]) k.box(0.018, 0.018, 0.018, 0x6a6a6c, x + sin(turn + a) * (r + 0.003), y + t * H, z + cos(turn + a) * (r + 0.003), 0, turn + a, 0, 0.1, 6); }
};
// 상자: 판자를 댄 면마다 틀과 대각선 버팀목, 모서리 쇠
const crate = (k, x, z, s = 0.6, rot = 0, y = height(x, z)) => {
  const h = s / 2, n = Math.max(3, Math.round(s / 0.14)), w = s / n, base = k.base.clone();
  k.base.multiply(new THREE.Matrix4().makeRotationY(rot).setPosition(x, y + h, z)); k.box(s - 0.07, s - 0.07, s - 0.07, 0x4a3324, 0, 0, 0);
  for (let f = 0; f < 4; f++) {
    const a = f * PI / 2, sx = sin(a), sz = cos(a), on = (u, v, d, ww, hh, dd, col, tilt = 0) => k.box(ww, hh, dd, col, sx * d + sz * u, v, sz * d - sx * u, 0, a, tilt, 0.2, 1);
    for (let i = 0; i < n; i++) on(0, (i + 0.5) * w - h, h - 0.026 + k.R() * 0.006, s - 0.02, w * 0.95, 0.03, 0xa9794a);
    for (const e of [-1, 1]) { on(0, e * (h - 0.04), h + 0.008, s + 0.03, 0.08, 0.035, 0x7d5432); on(e * (h - 0.035), 0, h + 0.006, 0.075, s - 0.15, 0.032, 0x7d5432); }
    on(0, 0, h + 0.003, (s - 0.14) * 1.36, 0.07, 0.026, 0x86603b, f % 2 ? 0.785 : -0.785);
    for (const u of [-1, 1]) for (const v of [-1, 1]) on(u * (h - 0.035), v * (h - 0.04), h + 0.028, 0.02, 0.02, 0.012, 0x55565a);
  }
  for (let i = 0; i < n; i++) k.box(s + 0.01, 0.03, w * 0.95, 0xb08350, 0, h - 0.008 + k.R() * 0.005, (i + 0.5) * w - h, 0, 0, 0, 0.18, 1);
  for (const e of [-1, 1]) k.box(0.07, 0.03, s + 0.02, 0x7d5432, e * (h - 0.06), h + 0.018, 0, 0, 0, 0, 0.1, 1);
  k.base.copy(base);
};
// 물속에 선 기둥: 물이 오르내리는 높이(y = 0)에서 삭아 가늘어집니다
const eaten = y => 0.30 * Math.exp(-(((y - 0.14) / 0.26) ** 2)) + 0.07 * smooth(0.1, -0.3, y);
const stilt = (k, w, top, bottom, col, x, z) => {
  const h = top - bottom, g = new THREE.BoxGeometry(w, h, w, 3, 26, 3), p = g.attributes.position, s = k.R() * 9, c = (top + bottom) / 2;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), y = p.getY(i) + c, b = p.getZ(i), e = eaten(y), q = 1 - e * (1 + 0.45 * sin(a * 31 + b * 23 + s)) - 0.5 * e * Math.abs(sin(y * 17 + a * 40 + s)) * 0.4; p.setX(i, a * q); p.setZ(i, b * q); }
  g.computeVertexNormals(); return k.add(g, col, x, c, z, 0, 0, 0, 0.1, 1);
};
// 손으로 깎은 통나무: 굵기가 고르지 않고 조금 휘어 있습니다. x축을 따라 눕습니다
const pole = (k, len, r0, r1, col, x, y, z, rx, ry, rz, n = 8, water) => { // water: 물속에 세운 기둥이면 참 (y = 0이 수면)
  const g = new THREE.CylinderGeometry(r1, r0, len, n, water ? 18 : 5).rotateZ(-PI / 2), p = g.attributes.position, a = k.R() * 6, b = (k.R() - 0.5) * 0.05 * len;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / len, q = (water ? 1 - eaten(y + p.getX(i)) : 1) + 0.10 * sin(u * 13 + a) + 0.07 * sin(Math.round(atan2(p.getY(i), p.getZ(i)) * 9) + a); p.setXYZ(i, p.getX(i), p.getY(i) * q + b * (0.25 - u * u) * 2, p.getZ(i) * q + b * (0.25 - u * u)); }
  g.computeVertexNormals(); return k.add(g, col, x, y, z, rx, ry, rz, 0.16, 1);
};
function props(k) {
  k.at(0, 0, 0); const R = k.R; weeds(k);
  // 분수: 팔각 수조, 가운데 기둥과 윗그릇, 꼭대기의 태양
  const wx = 0, wz = PLAZA.z, wy = height(wx, wz); k.at(wx, wy, wz);
  basin(k, face); for (let i = 0; i < 8; i++) { const e = i / 8 * TAU; k.add(new THREE.SphereGeometry(0.2, 16, 12), 0xc6bca8, sin(e) * 2.42, 1.08, cos(e) * 2.42, 0, i, 0, 0.06, DRESSED); }
  const turn = (pts, n = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  k.add(turn([[0.62, 0], [0.55, 0.5], [0.3, 0.8], [0.24, 1.5], [0.36, 1.7], [1.05, 1.95], [1.12, 2.12], [0.98, 2.1], [0.3, 1.92], [0, 1.92]]), 0xc6bca8, 0, 0.1, 0, 0, 0, 0, 0.05, DRESSED);
  k.add(turn([[0.24, 0], [0.16, 0.3], [0.13, 0.75], [0.22, 0.9], [0, 0.95]], 12), 0xc6bca8, 0, 2.05, 0, 0, 0, 0, 0.05, DRESSED);
  k.add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 20), C.gold, 0, 3.3, 0, PI / 2, 0, 0, 0.05, 6); for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; k.add(new THREE.ConeGeometry(0.07, 0.24, 4), C.gold, sin(q) * 0.43, 3.3 + cos(q) * 0.43, 0, 0, 0, -q, 0.05, 6); }
  addSolid(wx, wz, 2.75);
  // 장터 천막 넷: 모두 분수를 바라봅니다
  const cloth = [[0xa8402f, 0xe8dcc0], [0x3c6a86, 0xe8dcc0], [0x6c7a3a, 0xe8dcc0], [0xb9862f, 0xe8dcc0], [0x7a4a78, 0xe8dcc0]];
  [[6.2, -30.6], [-9.8, -34.2], [7.9, -41.6], [11, -38.9]].forEach(([x, z], n) => {
    const [a, b] = cloth[n], rot = atan2(-x, PLAZA.z - z); k.at(x, height(x, z), z, rot);
    k.box(2.7, 0.1, 1.05, 0x8d6240, 0, 0.92, 0.05); for (let i = 0; i < 8; i++) k.box(0.32, 0.82, 0.05, 0x79512f, (i - 3.5) * 0.335, 0.46, 0.52, 0, 0, 0, 0.2); k.box(2.5, 0.06, 0.5, 0x8d6240, 0, 1.3, -0.45);
    for (const p of [-1.35, 1.35]) { k.box(0.11, 2.65, 0.11, C.timber, p, 1.3, -0.7); k.box(0.11, 2.25, 0.11, C.timber, p, 1.1, 0.8); k.box(0.08, 0.08, 1.7, C.timber, p, 2.4, 0.05, 0.25, 0, 0); }
    for (let i = 0; i < 9; i++) { k.box(0.335, 0.04, 2.05, i % 2 ? a : b, (i - 4) * 0.333, 2.5 + 0.03 * (i % 2), 0.12, 0.25, 0, 0, 0.04, 5); k.box(0.335, 0.28 + 0.06 * (i % 2), 0.03, i % 2 ? a : b, (i - 4) * 0.333, 2.1, 1.12, 0.08, 0, 0, 0.04, 5); }
    for (let t = 0; t < 4; t++) { // 나무 상자에 담긴 과일, 채소, 빵
      const col = [0xb5402f, 0xd9962f, 0x7f9440, 0xc69a5a, 0x8a3f5c][(t + n) % 5], cx = (t - 1.5) * 0.64; k.box(0.58, 0.16, 0.46, 0x9a7146, cx, 1.04, 0.16, 0.18, 0, 0, 0.15);
      for (let i = 0; i < 11; i++) k.ball(0.075 + R() * 0.02, col, cx + (i % 4 - 1.5) * 0.13, 1.16 + R() * 0.04, 0.02 + Math.floor(i / 4) * 0.13);
    }
    for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 8), [0x8a5f42, 0x5b7077, 0xa98a5c][i % 3], (i - 2) * 0.45, 1.46, -0.45, 0, 0, 0, 0.15, 3);
    barrel(k, 1.85, -0.3, 0); crate(k, -1.9, -0.2, 0.62, 0.3, 0); crate(k, -1.85, -0.25, 0.42, 0.8, 0.62); addSolid(x, z, 1.5);
  });
  // 큰 나무를 두른 돌 화단
  for (const [x, z] of [[9.2, -32.9], [-9.4, -42.6]]) { k.at(x, height(x, z), z); ring(k, 1.3, 0.44, 0.72); k.cyl(1.2, 1.25, 0.3, 0x5c4a35, 0, 0.1, 0, 16); for (let i = 0; i < 26; i++) { const q = R() * TAU, r = 0.65 + R() * 0.45; k.ball(0.11, 0x5a7038, sin(q) * r, 0.3 + R() * 0.08, cos(q) * r); if (i % 2) k.ball(0.06, [0xece4d4, 0xe0b040, 0xb66a92][i % 3], sin(q) * r, 0.44 + R() * 0.06, cos(q) * r); } addSolid(x, z, 1.5); }
  // 짐수레
  for (const [x, z, r] of [[-13.6, -36.2, 0.5], [21.8, -32.4, 2.6]]) { k.at(x, height(x, z), z, r); k.box(1.5, 0.1, 2.3, 0x8d6240, 0, 0.75, 0); for (const s of [-1, 1]) { k.box(0.07, 0.4, 2.3, 0x7d5534, s * 0.75, 0.98, 0); k.add(new THREE.TorusGeometry(0.5, 0.06, 6, 18), 0x5d4030, s * 0.9, 0.55, 0.1, 0, PI / 2, 0, 0.1, 1); for (let i = 0; i < 4; i++) k.box(0.05, 0.98, 0.06, 0x6b4c36, s * 0.9, 0.55, 0.1, i * PI / 4, 0, 0); k.box(0.07, 0.07, 1.7, 0x6b4c36, s * 0.5, 0.62, 1.9, 0.16, 0, 0); } for (let i = 0; i < 8; i++) k.add(new THREE.IcosahedronGeometry(0.3, 1), 0xb7a27c, (i % 3 - 1) * 0.45, 1.0 + (i > 5 ? 0.35 : 0), -0.75 + Math.floor(i / 3) * 0.5, 0, i, 0.3, 0.15, 5); addSolid(x, z, 1.2); }
  k.at(0, 0, 0);
  barrel(k, -21.4, -12.6); crate(k, -12.6, -14.2, 0.65, 0.4);
  // 가로등
  for (const [x, z] of [[-4.2, -26.8], [4.2, -26.8], [-12.6, -40.6], [13.6, -34.2], [21.5, -38.6], [-21.5, -35.6], [3.4, -50.5], [2.9, 8], [-3.2, -18.4]]) {
    const y = height(x, z); k.box(0.34, 0.3, 0.34, C.stone, x, y + 0.1, z); k.box(0.13, 2.8, 0.13, C.timber, x, y + 1.4, z); k.box(0.7, 0.09, 0.09, C.timber, x + 0.25, y + 2.65, z); k.box(0.07, 0.4, 0.07, C.timber, x + 0.17, y + 2.45, z, 0, 0, -0.8); lantern(k, x + 0.5, y + 2.12, z); addSolid(x, z, 0.15);
  }
  // 울타리: 초원 길가와 집 둘레
  const fence = (x0, z0, x1, z1) => {
    const n = Math.round(hypot(x1 - x0, z1 - z0) / 1.7), a = atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = height(x, z);
      const ph = 1.3 + R() * 0.12, lean = (R() - 0.5) * 0.09; pole(k, ph, 0.095, 0.078, 0x8d7355, x, y + 0.42, z, 0, -a, PI / 2 + lean, 9);
      k.add(new THREE.ConeGeometry(0.082, 0.07, 9), 0xb79a70, x - sin(lean) * ph / 2 * cos(a), y + 0.42 + ph / 2 + 0.03, z - sin(lean) * ph / 2 * sin(a), 0, 0, 0, 0.1, 1);
      for (const q of [0.42, 0.82]) for (let j = 0; j < 3; j++) k.add(new THREE.TorusGeometry(0.1, 0.012, 4, 12), 0xc2a76c, x, y + q - 0.03 + j * 0.024, z, PI / 2 + 0.25, -a, 0, 0.12, 5); // 묶은 밧줄
      if (i === n) break;
      const u = x0 + (x1 - x0) * (i + 1) / n, v = z0 + (z1 - z0) * (i + 1) / n, yy = height(u, v), l = hypot(u - x, v - z);
      for (const q of [0.42, 0.82]) pole(k, l + 0.3, 0.052, 0.042, 0x9c8160, (x + u) / 2 - sin(a) * 0.09, (y + yy) / 2 + q, (z + v) / 2 + cos(a) * 0.09, 0, -a, atan2(yy - y, l) + (R() - 0.5) * 0.04, 7);
    }
    addWall(x0, z0, x1, z1, 0.15, true);
  };
  fence(6.2, 18, 3.8, 7.5); fence(-2.2, 19, -3.2, 9.6); fence(14.5, 33, 20, 41);
  // 건초 더미
  for (const [x, z, r] of [[21.4, -24.6, 0.3], [-30.4, -27.2, 0.8], [-9.5, 26, 0.5], [-11.8, 24.6, 1.4], [16.5, 26, 0.9]]) { const y = height(x, z) + 0.7, c = cos(r), s = sin(r);
    k.cyl(0.75, 0.75, 1.15, 0xc9a352, x, y, z, 22, PI / 2, r);
    for (let i = 0; i < 150; i++) { const a = R() * TAU, q = (R() - 0.5) * 1.05, u = cos(a) * 0.755, l = 0.3 + R() * 0.35; k.box(0.022, l, 0.018, [0xe6c877, 0xb98f43, 0xd9b65f][i % 3], x + u * c + q * s, y + sin(a) * 0.755, z - u * s + q * c, (R() - 0.5) * 0.5, r, a + (R() - 0.5) * 0.35, 0.15); }
    for (let i = 0; i < 70; i++) { const a = R() * TAU, u = Math.sqrt(R()) * 0.7; for (const e of [-1, 1]) k.box(0.018, 0.2 + R() * 0.2, 0.03, [0xe6c877, 0xa9803a][i % 2], x + cos(a) * u * c + e * 0.58 * s, y + sin(a) * u, z - cos(a) * u * s + e * 0.58 * c, 0, r, a, 0.15); } for (const q of [0.3, 0.55, 0.77]) k.add(new THREE.TorusGeometry(q, 0.025, 4, 20), 0xb58f3c, x + sin(r) * 0.57, height(x, z) + 0.7, z + cos(r) * 0.57, 0, r); addSolid(x, z, 0.85); }
  // 이정표
  { const x = 2.9, z = 6.4, y = height(x, z); k.box(0.14, 2.1, 0.14, C.timber, x, y + 0.9, z); k.box(1.1, 0.28, 0.07, 0xa9794a, x - 0.25, y + 1.65, z + 0.09, 0, 0.1, 0.03); k.box(0.95, 0.26, 0.07, 0xa9794a, x + 0.25, y + 1.28, z + 0.09, 0, -0.15, -0.04); addSolid(x, z, 0.15); }
}

// MapSmith가 정해 준 명소 자리: 언덕 위 탑, 동굴, 물가 나루터, 야영지 셋
function landmarks(k, smoke) {
  const R = k.R;
  for (let i = 0; i < 1648; i++) R(); // 망루는 tower.js로 옮겼습니다. 아래 동굴과 나루터의 생김새가 달라지지 않게 난수만 그만큼 넘깁니다
  { // 동굴 입구
    const p = POI.cave1, y = height(p.x, p.z), z0 = 2.5; k.at(p.x, y, p.z, PI);
    for (let i = 0; i < 15; i++) { const a = i / 14 * PI, r = 2.5, s = 1.2 + R() * 0.7; k.add(new THREE.IcosahedronGeometry(s * 0.85, 1), 0x8d8b82, cos(a) * r, 0.2 + sin(a) * r * 1.15, -z0 + (R() - 0.5) * 0.6, R() * 3, R() * 3, 0, 0.14); }
    for (let i = 0; i < 16; i++) { const a = R() * PI, r = 3.3 + R() * 1.8; k.add(new THREE.IcosahedronGeometry(1 + R() * 0.9, 1), 0x7f7f78, cos(a) * r, -0.2 + sin(a) * r * 0.95, -z0 - 1.5 - R() * 1.4, R() * 3, R() * 3, 0, 0.14); }
    k.cyl(2.4, 2.4, 0.3, 0x0d0f14, 0, 1.1, -z0 - 0.35, 20, PI / 2, 0, 0); k.box(4.6, 1.6, 0.3, 0x0d0f14, 0, 0.4, -z0 - 0.35, 0, 0, 0, 0);
    for (const s of [-1, 1]) { k.cyl(0.05, 0.07, 1.7, C.timber, s * 2.9, 0.8, -z0 + 1.3, 6); k.cyl(0.085, 0.06, 0.2, 0x2a2320, s * 2.9, 1.7, -z0 + 1.3, 9); const at = new V3(s * 2.9, 2, -z0 + 1.3).applyMatrix4(k.base); LAMPS.push({ x: at.x, y: at.y, z: at.z, power: 6, fire: 0.5 }); }
    for (const s of [-1, 1]) addSolid(p.x + s * 2.9, p.z + 2.5, 1.2); addSolid(p.x, p.z + 4.4, 2);
  }
  { // 호숫가 나루터: 물 쪽으로 놓인 나무다리와 조각배
    const len = DOCK.z1 - DOCK.z0, top = DOCK.y - waterY(DOCK.x, DOCK.z0 + 2), N = 9, w = DOCK.half * 2 / N; k.at(DOCK.x, DOCK.y - top, DOCK.z1, PI); // 여기서 z는 물 쪽으로 간 거리
    for (let i = 0; i < N; i++) { // 길이 방향으로 깐 널판: 이음매와 끝이 들쭉날쭉하고 색이 제각각
      let z = -0.15 - R() * 0.25; const end = len + (R() - 0.4) * 0.3; while (z < end - 0.1) { let l = Math.min(end - z, 2.4 + R() * 2.2); if (end - z - l < 1.2) l = end - z; k.box(w - 0.02 - R() * 0.012, 0.075, l - 0.015, [0x9b8263, 0x84694c, 0xa58e70, 0x75604a][Math.floor(R() * 4)], (i + 0.5) * w - DOCK.half, top - 0.038 - R() * 0.014, z + l / 2, (R() - 0.5) * 0.004, 0, (R() - 0.5) * 0.02, 0.16, 1); z += l; }
    }
    for (let i = 0; i < 8; i++) { const z = 0.4 + i * (len - 0.7) / 7; k.box(DOCK.half * 2 + 0.5, 0.17, 0.2, 0x6b5640, 0, top - 0.16, z, 0, 0, 0, 0.15, 1); for (const s of [-1, 1]) { const up = i === 7 || i === 3 ? 0.75 : 0.12 + R() * 0.12; pole(k, 3 + up, 0.13, 0.11, 0x75614a, s * (DOCK.half + 0.16), top + up - (3 + up) / 2, z, 0, 0, PI / 2 + (R() - 0.5) * 0.05, 10, true); if (up > 0.5) for (let j = 0; j < 4; j++) k.add(new THREE.TorusGeometry(0.135, 0.016, 5, 14), 0xc2a76c, s * (DOCK.half + 0.16), top + up - 0.3 + j * 0.03, z, PI / 2 + 0.1, 0, 0, 0.1, 5); } }
    { // 통나무 받침에 얹은 나무 등롱
      const x = -0.85, z = len - 1.5, y = top; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; pole(k, 0.46, 0.06, 0.05, 0x6d553c, x + sin(a) * 0.2, y + 0.21, z + cos(a) * 0.2, 0, -a + PI / 2, PI / 2 + 0.22, 8); } k.add(new THREE.CylinderGeometry(0.36, 0.34, 0.1, 18), 0x927654, x, y + 0.46, z, 0, 0, 0, 0.1, 1);
      k.box(0.36, 0.06, 0.36, 0x6f6a5e, x, y + 0.54, z, 0, 0.3, 0, 0.1, 1); k.box(0.2, 0.3, 0.2, 0xffd98a, x, y + 0.72, z, 0, 0.3, 0, 0, 7); for (let i = 0; i < 4; i++) { const a = 0.3 + PI / 4 + i * PI / 2; k.box(0.045, 0.34, 0.045, 0x5e5546, x + sin(a) * 0.19, y + 0.73, z + cos(a) * 0.19, 0, 0.3, 0, 0.1, 1); k.box(0.25, 0.028, 0.02, 0x5e5546, x + sin(a + PI / 4) * 0.135, y + 0.72, z + cos(a + PI / 4) * 0.135, 0, a + PI / 4, 0.785, 0.1, 1); k.box(0.25, 0.028, 0.02, 0x5e5546, x + sin(a + PI / 4) * 0.135, y + 0.72, z + cos(a + PI / 4) * 0.135, 0, a + PI / 4, -0.785, 0.1, 1); }
      k.add(new THREE.ConeGeometry(0.36, 0.26, 4), 0x57524a, x, y + 1.03, z, 0, 0.3 + PI / 4, 0, 0.05, 3); k.box(0.46, 0.045, 0.46, 0x57524a, x, y + 0.91, z, 0, 0.3, 0, 0.05, 3); k.box(0.1, 0.1, 0.1, 0x57524a, x, y + 1.18, z, 0, 0.3, 0, 0.05, 3); const at = new V3(x, y + 0.75, z).applyMatrix4(k.base); LAMPS.push({ x: at.x, y: at.y, z: at.z, power: 3 }); addSolid(at.x, at.z, 0.3);
    }
    barrel(k, 0.85, 1.1, top); crate(k, 0.85, 2.1, 0.6, 0.3, top); for (const q of [1.1, 2.1]) addSolid(DOCK.x - 0.85, DOCK.z1 - q, 0.3);
    for (const q of [-1.4, -0.7, 0, 0.7, 1.4]) addSolid(DOCK.x - 2.6 - q * 0.12, DOCK.z1 - len + 4.4 - q, 0.5);
    // 조각배: 길게 휜 널을 겹쳐 붙인 배
    const bx = 2.6, bz = len - 4.4, hull = t => 0.66 * Math.sqrt(Math.max(0.004, 1 - Math.abs(t) ** 2.6)); for (const s of [-1, 1]) for (let r = 0; r < 4; r++) { const g = new THREE.BoxGeometry(4, 0.155, 0.035, 16, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) / 2; p.setXYZ(i, s * (hull(t) * [0.60, 0.82, 0.95, 1.02][r] + p.getZ(i) + (p.getY(i) > 0 ? 0.03 : 0)), -0.12 + r * 0.14 + p.getY(i) + t * t * (0.10 + r * 0.035), t * 2); } if (s > 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; } g.computeVertexNormals(); k.add(g, [0x7d5f42, 0x8c6f50, 0x73573d, 0xa4855f][r], bx, 0, bz, 0, 0.12, 0, 0.1, 1); }
    for (let i = 0; i < 7; i++) { // 바닥 널: 배 모양을 따라 끝이 좁아집니다
      const g = new THREE.BoxGeometry(3.86, 0.03, 0.17, 16, 1, 1), p = g.attributes.position, c = (i - 3) * 0.175; for (let j = 0; j < p.count; j++) { const t = p.getX(j) / 2, z = c + p.getZ(j), m = hull(t) * 0.86; p.setZ(j, Math.max(-m, Math.min(m, z)) - c); p.setY(j, p.getY(j) + t * t * 0.14); } k.add(g.rotateY(PI / 2), 0x80654a, bx + c * 0, 0.05, bz, 0, 0.12, 0, 0.2, 1); const d = new THREE.Matrix4().extractRotation(k.base), o = new V3(cos(0.12) * -c, 0, sin(0.12) * c).applyMatrix4(d); k.shift(o); }
    // 뱃머리와 꼬리 기둥
    for (const s of [-1, 1]) pole(k, 0.95, 0.065, 0.05, 0x6b5038, bx + sin(0.12) * s * 2, 0.24, bz + cos(0.12) * s * 2, 0, PI / 2 + 0.12, -s * 0.25 + PI / 2, 8);
    // 가로 의자 널 둘과 배 안에 눕혀 둔 노 한 쌍. 따로 정한 무작위 값을 써서 뒤에 짓는 야영지 모양이 바뀌지 않게 합니다
    { const keep = k.R; k.R = rng(2771); for (const q of [-0.9, 0.5]) k.box(1.2, 0.05, 0.28, 0x9c7d58, bx + q * 0.12, 0.2, bz + q, 0, 0.12, 0, 0.15, 1); for (const s of [-1, 1]) { pole(k, 2.5, 0.028, 0.024, 0xa98d66, bx + s * 0.22, 0.29, bz - 0.1, 0, PI / 2 + 0.12 + s * 0.05, 0, 7); k.box(0.15, 0.03, 0.5, 0xa98d66, bx + s * 0.3, 0.29, bz + 1.3, 0, 0.1, 0, 0.1, 1); } k.R = keep; }
  }
  makeCamps(k, LAMPS, smoke);
}

// detail: 'high' 가까운 집은 원래대로·먼 집은 거친 조각, 'simple' 거친 조각만
export function makeVillage(detail = 'high') {
  MODE.high = detail !== 'simple'; MODE.low = true; MODE.lods = [];
  const group = new THREE.Group(), smoke = [], k = new Kit(404, true), mat = crafted();
  const BUILD = { ...SHOPS, ...HOMES }, vats = [];
  for (const h of HOUSES) { const q = new Kit(SHOPS[h.kind] ? 900 + h.kind.length * 31 : 1200 + HOUSES.indexOf(h) * 37); if (h.kind === 'mill') { const z = h.z + h.d / 2 + 3.1; q.splash = { x: h.x + 1.2, y: waterY(h.x + 1.2, z) + 1.2, z, r: 4.6, k: 0.9 }; q.aged = true; } BUILD[h.kind](q, h, { smoke, lamps: LAMPS, vats, barrel, lantern, solid: (x, z, r) => addSolid(h.x + x * h.c + z * h.s, h.z - x * h.s + z * h.c, r) }); const m = q.mesh(mat); m.name = h.kind; group.add(m); }
  bridge(k); props(k);
  group.add(k.mesh(mat));
  const far = new Kit(77, true); landmarks(far, smoke); group.add(far.mesh(mat));
  // 망루: 둥근 벽에 맞게 휜 돌은 거칠게 만들면 윗면과 아랫면이 안으로 당겨져 줄 사이가 벌어지므로, 돌다리처럼 원래 조각을 씁니다(건물 단순하게와 먼 거리에서)
  const tk = new Kit(88); tk.exact = true; const flag = makeTower(tk, POI.tower1); group.add(tk.mesh(mat), flag.mesh);
  // 물레방아
  const w = new Kit(5); w.soak = 0.85; const mill = HOUSES.find(h => h.kind === 'mill');
  for (const s of [-0.55, 0.55]) { for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU; w.box(0.12, 0.22, 0.86, 0x7b5535, s, cos(a) * 2.05, sin(a) * 2.05, a, 0, 0, 0.15); } for (let i = 0; i < 4; i++) w.box(0.1, 4.0, 0.13, 0x6a4630, s, 0, 0, i / 4 * PI); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; w.fresh = i === 3 || i === 4 || i === 11; w.box(1.15, 0.6, 0.06, w.fresh ? 0xb48d5c : 0x93693f, 0, cos(a) * 2.1, sin(a) * 2.1, a, 0, 0, 0.15); }
  w.fresh = false; w.cyl(0.16, 0.16, 1.9, C.iron, 0, 0, 0, 10, 0, 0, PI / 2);
  const wheel = w.mesh(mat), wz = mill.z + mill.d / 2 + 3.1, wy = waterY(mill.x + 1.2, wz); wheel.position.set(mill.x + 1.2, wy + 1.45, wz); group.add(wheel);
  const ax = new Kit(6).at(0, wy, 0); for (const q of [0.2, 2.2]) { ax.box(0.3, 0.3, 3.8, C.timber, mill.x + q, 1.45, wz - 1.6); stilt(ax, 0.32, 1.62, -1.8, C.timber, mill.x + q, wz); }
  group.add(ax.mesh(mat));
  // 거리에 따라 원래 조각과 거친 조각 중 하나만 보입니다. far: 덩어리 겉면에서 이만큼 넘게 떨어지면 거친 조각
  const lods = MODE.lods, c = new V3(), lod = (p, far = LOD_FAR) => { for (const L of lods) { const S = L.hi.geometry.boundingSphere, near = c.copy(S.center).applyMatrix4(L.hi.matrixWorld).distanceTo(p) - S.radius < far; if (L.hi.visible !== near) { L.hi.visible = near; L.lo.visible = !near; } } };
  group.userData = { wheel, flag: flag.update, flagMesh: flag.mesh, smoke, lamps: LAMPS, vats, fountain: new V3(0, height(0, PLAZA.z) + 3, PLAZA.z), lod, lods };
  return group;
}
