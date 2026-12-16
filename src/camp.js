// 야영지: 짚으로 엮은 움막, 짚을 얹은 바람막이, 앉는 통나무, 모닥불과 장작
// 나무는 원기둥이 아니라 휜 줄기로 만들고(굵기 차이, 잘린 가지 밑동, 벗겨진 껍질), 장작은 서로 기대고 포개져 실제로 설 수 있게 놓습니다.
import * as THREE from 'three';
import { CAMPS, TAU, PI, sin, cos, hypot, lerp, smooth, min, max, height, addSolid } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ONE = new THREE.Matrix4();
// 재질 번호 (shared.js의 crafted): 15 껍질, 16 짚, 17 타는 나무, 18 톱으로 자른 면, 19 재와 숯
const BARK = 15, STRAW = 16, BURN = 17, CUT = 18, ASH = 19;

// 만든 점들을 마을 재질이 읽는 모양으로 넣습니다. loc 결 방향 좌표, info (값1, 값2, 값3, 씨앗)
function push(k, { pos, nor, loc, info, tone }, idx, color, mat, matrix = ONE) {
  const n = pos.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), L = new Float32Array(n * 3), S = new Float32Array(n * 4), C = new Float32Array(n * 3), D = new Float32Array(n * 4), M = new Float32Array(n).fill(mat), c = new THREE.Color(color);
  for (let i = 0, q = 0; i < n; i++, q++) { for (let a = 0; a < 3; a++) { P[i * 3 + a] = pos[q * 3 + a]; N[i * 3 + a] = nor[q * 3 + a]; L[i * 3 + a] = loc[q * 3 + a]; } for (let a = 0; a < 4; a++) S[i * 4 + a] = info[q * 4 + a]; const t = tone ? tone[q] : 1; C[i * 3] = c.r * t; C[i * 3 + 1] = c.g * t; C[i * 3 + 2] = c.b * t; D[i * 4] = D[i * 4 + 1] = 9; if (mat === 1) D[i * 4 + 3] = -1; }
  const g = new THREE.BufferGeometry(); for (const [name, a, s] of [['position', P, 3], ['normal', N, 3], ['aLoc', L, 3], ['aSize', S, 4], ['aMat', M, 1], ['color', C, 3], ['aDamp', D, 4]]) g.setAttribute(name, new THREE.BufferAttribute(a, s));
  g.setIndex([...idx]); g.applyMatrix4(matrix); g.applyMatrix4(k.base); k.list.push(g);
}
const normals = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.attributes.normal.array; };

// 기운 땅에 맞춰 놓습니다: reach만큼 떨어진 네 곳의 높이로 기울기를 잽니다
function settle(k, x, z, rot, reach) {
  const a = height(x - reach, z), b = height(x + reach, z), c = height(x, z - reach), d = height(x, z + reach), up = V((a - b) / (2 * reach), 1, (c - d) / (2 * reach)).normalize();
  k.at(0, 0, 0, rot); k.base.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up))).setPosition(x, (a + b + c + d + 2 * height(x, z)) / 6, z);
}
// 움막은 똑바로 서고, 둘레에서 가장 낮은 땅까지 내려앉습니다
const lowest = (x, z, r) => { let y = height(x, z); for (let i = 0; i < 12; i++) y = min(y, height(x + sin(i / 12 * TAU) * r, z + cos(i / 12 * TAU) * r)); return y; };

// 자연스러운 줄기. pts를 지나는 곡선을 따라 굵기가 고르지 않습니다. a(u, 각도)와 b(u)는 재질에 넘기는 값, cut은 잘린 끝 [앞, 뒤]
function stem(k, pts, r0, r1, { N = 12, S = 10, color = 0x6f5a45, mat = BARK, a = () => 0, b = () => 0, cut = [true, true], rough = 1, slant = 0.12, matrix = ONE } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts), len = curve.getLength(), fr = curve.computeFrenetFrames(S), q = k.R() * 9, seed = k.R(), pos = [], loc = [], info = [], idx = [], c = V(0, 0, 0), ends = [[], []], lean = [k.R() * TAU, k.R() * TAU];
  for (let i = 0; i <= S; i++) {
    const u = i / S; curve.getPointAt(u, c); const R = lerp(r0, r1, u) * (1 + 0.07 * rough * sin(u * 7 + q) + 0.05 * rough * sin(u * 17 + q * 2));
    for (let j = 0; j <= N; j++) {
      const e = (j % N) / N * TAU, r = R * (1 + rough * (0.07 * sin(e * 2 + u * 3 + q) + 0.045 * sin(e * 3 - u * 8 + q * 3) + 0.03 * sin(e * 5 + u * 13 + q))), s = (i === 0 ? 1 : i === S ? -1 : 0) * slant * r * cos(e - lean[i ? 1 : 0]);
      const x = fr.normals[i].x * cos(e) + fr.binormals[i].x * sin(e), y = fr.normals[i].y * cos(e) + fr.binormals[i].y * sin(e), z = fr.normals[i].z * cos(e) + fr.binormals[i].z * sin(e), T = fr.tangents[i];
      const p = [c.x + x * r + T.x * s, c.y + y * r + T.y * s, c.z + z * r + T.z * s]; pos.push(...p); loc.push(u * len, j / N * TAU * (r0 + r1) / 2, 0); info.push(len / 2, a(u, e, y), b(u), seed);
      if (j < N && (i === 0 || i === S)) ends[i ? 1 : 0].push([p, cos(e) * r, sin(e) * r]);
      if (i < S && j < N) { const o = i * (N + 1) + j, w = o + N + 1; idx.push(o, o + 1, w, o + 1, w + 1, w); }
    }
  }
  const nor = normals(pos, idx); for (let i = 0; i <= S; i++) { const o = i * (N + 1) * 3, w = o + N * 3, v = V(nor[o] + nor[w], nor[o + 1] + nor[w + 1], nor[o + 2] + nor[w + 2]).normalize(); nor.set([v.x, v.y, v.z], o); nor.set([v.x, v.y, v.z], w); }
  push(k, { pos, nor, loc, info }, idx, color, mat, matrix);
  [0, 1].forEach(e => { // 잘린 면: 줄기 끝의 울퉁불퉁한 테두리에 그대로 맞춥니다
    if (!cut[e]) return; const ring = ends[e], R = e ? r1 : r0, T = fr.tangents[e ? S : 0].clone().multiplyScalar(e ? 1 : -1); curve.getPointAt(e, c);
    const P = [c.x, c.y, c.z], nn = [T.x, T.y, T.z], L = [0, 0, 0], burnt = mat === BURN ? a(e, 0, 0) : 0, I = [R, burnt, 0, seed], ix = []; for (const [p, x, y] of ring) { P.push(...p); nn.push(T.x, T.y, T.z); L.push(x, y, 0); I.push(R, burnt, 0, seed); }
    for (let j = 0; j < N; j++) { const m = 1 + j, w = 1 + (j + 1) % N; e ? ix.push(0, m, w) : ix.push(0, w, m); } push(k, { pos: P, nor: nn, loc: L, info: I }, ix, 0xb08d62, CUT, matrix);
  });
  return curve;
}

// 도끼로 쪼갠 장작: 한쪽은 껍질, 두 쪽은 쪼갠 결. x축을 따라 눕고 바닥에 닿는 높이가 0
function billet(k, len, r, matrix) {
  const open = 1.25 + k.R() * 0.6, n = 5, sec = [[0, 0]]; for (let i = 0; i <= n; i++) { const e = open * (1 - i / n), q = r * (0.94 + 0.12 * k.R()); sec.push([sin(e) * q, cos(e) * q]); } // 쪼갠 면 하나가 바닥에 닿게
  const S = 4, m = sec.length, seed = k.R(), tw = (k.R() - 0.5) * 0.25, at = (i, j) => { const u = i / S - 0.5, [y, z] = sec[j], w = tw * u, g = 1 + 0.05 * sin(u * 9 + j + seed * 9); return [u * len, (y * cos(w) - z * sin(w)) * g, (y * sin(w) + z * cos(w)) * g]; };
  for (const [from, to, mat, col] of [[1, m - 1, BARK, 0x6b5844], [0, 1, 1, 0xc39a68], [m - 1, m, 1, 0xb98d5b]]) { // 껍질, 쪼갠 면 둘
    const pos = [], loc = [], info = [], idx = [], w = to - from + 1; for (let i = 0; i <= S; i++) for (let j = from; j <= to; j++) { pos.push(...at(i, j % m)); loc.push(i / S * len - len / 2, (j - from) / (to - from) * r * (mat === BARK ? open : 1) - (mat === BARK ? 0 : r / 2), 0); info.push(len / 2, mat === BARK ? 0.1 : r / 2, 50, seed); }
    for (let i = 0; i < S; i++) for (let j = 0; j < w - 1; j++) { const o = i * w + j; idx.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); } push(k, { pos, nor: normals(pos, idx), loc, info }, idx, col, mat, matrix);
  }
  for (const i of [0, S]) { const pos = [], loc = [], info = [], nor = [], idx = []; for (let j = 0; j < m; j++) { pos.push(...at(i, j)); nor.push(i ? 1 : -1, 0, 0); loc.push(sec[j][0], sec[j][1], 0); info.push(r, 0, 0, seed); } for (let j = 1; j < m - 1; j++) i ? idx.push(0, j, j + 1) : idx.push(0, j + 1, j); push(k, { pos, nor, loc, info }, idx, 0xc7a06e, CUT, matrix); }
}

// 개울에서 주워 온 돌: 여러 방향으로 깎인 덩어리
function rock(k, s, x, y, z, col) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = V(0, 0, 0), cuts = Array.from({ length: 9 }, () => [V(k.R() - 0.5, k.R() - 0.5, k.R() - 0.5).normalize(), 0.62 + 0.3 * k.R()]), q = k.R() * 9, sx = 0.85 + 0.45 * k.R(), sy = 0.6 + 0.3 * k.R();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.9); } v.multiplyScalar(1 + 0.04 * sin(v.x * 7 + q) * sin(v.y * 6 + v.z * 8 + q)); p.setXYZ(i, v.x * s * sx, v.y * s * sy, v.z * s); }
  g.computeVertexNormals(); const a = new Map(), N = g.attributes.normal, key = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; // 깎인 면은 살리고 잔 삼각형은 지우게 반쯤만 부드럽게
  for (let i = 0; i < p.count; i++) { const e = a.get(key(i)) ?? V(0, 0, 0); e.add(V(N.getX(i), N.getY(i), N.getZ(i))); a.set(key(i), e); } for (let i = 0; i < p.count; i++) { const e = a.get(key(i)).clone().normalize().multiplyScalar(0.75).add(v.set(N.getX(i), N.getY(i), N.getZ(i)).multiplyScalar(0.25)).normalize(); N.setXYZ(i, e.x, e.y, e.z); }
  k.add(g, col, x, y, z, k.R() * 0.5, k.R() * TAU, k.R() * 0.5, 0.16, 3);
}

// ---------- 짚 ----------
// 지붕 면 S(u 옆, v 위에서 아래) → { p 자리, n 바깥, d 흘러내리는 방향 }. 짚단을 아래부터 층층이 얹어 윗단이 아랫단을 덮습니다
const HAY = 0xc4a562;
function thatch(k, S, { rows, nu, bundles, wide, long, span = () => [0, 1], blades = 130 }) {
  const R = k.R, off = (s, u, q) => 0.025 + 0.085 * s + 0.045 * Math.abs(sin(u * bundles * PI + q)) * (0.4 + 0.6 * s);
  for (let i = rows - 1; i >= 0; i--) {
    const [u0, u1] = span(i), v0 = max(0, i / rows - 0.03), v1 = (i + 1) / rows + 0.035, q = R() * 9, pos = [], loc = [], info = [], tone = [], idx = [], M = 4, seed = R(), hang = j => 0.03 * sin(j * 1.9 + q) + 0.025 * sin(j * 0.7 + q * 2);
    for (let a = 0; a <= M; a++) for (let j = 0; j <= nu; j++) { const s = a / M, u = lerp(u0, u1, j / nu), v = lerp(v0, v1 + hang(j) * s, s), o = S(u, v); o.p.addScaledVector(o.n, off(s, u, q)); pos.push(o.p.x, o.p.y, o.p.z); loc.push(v * long, u * wide, 0); info.push(1, 1, 1, seed); tone.push((i ? 0.42 + 0.58 * smooth(0, 0.6, s) : 1) * (0.86 + 0.24 * Math.abs(sin(u * bundles * PI + q)))); }
    for (let a = 0; a < M; a++) for (let j = 0; j < nu; j++) { const o = a * (nu + 1) + j, w = o + nu + 1; idx.push(o, w, o + 1, o + 1, w, w + 1); }
    push(k, { pos, nor: normals(pos, idx), loc, info, tone }, idx, HAY, STRAW);
    // 단 끝에서 삐져나온 짚 올
    const b = { pos: [], nor: [], loc: [], info: [], tone: [] }, ix = [];
    for (let j = 0; j < blades * (u1 - u0); j++) {
      const u = lerp(u0, u1, R()), s = 0.45 + 0.55 * R(), o = S(u, lerp(v0, v1, s)), side = V(0, 0, 0).crossVectors(o.n, o.d), l = 0.14 + 0.24 * R(), w = 0.006 + 0.007 * R(); o.p.addScaledVector(o.n, off(s, u, q) + 0.006);
      const tip = o.p.clone().addScaledVector(o.d, l).addScaledVector(side, (R() - 0.5) * 0.16).addScaledVector(o.n, 0.01 + R() * R() * 0.09); blade(b, ix, o.p, tip, side, o.n, w, 0.7 + 0.6 * R());
    }
    push(k, b, ix, 0xd2b878, STRAW);
  }
}
function blade(b, ix, p, tip, side, n, w, t) { const c = b.pos.length / 3; b.pos.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, tip.x, tip.y, tip.z); for (let i = 0; i < 3; i++) { b.nor.push(n.x, n.y, n.z); b.loc.push(0.2 * i, t * 3, 0); b.info.push(1, 1, 1, t); b.tone.push(t * (i === 2 ? 1.1 : 0.8)); } ix.push(c, c + 2, c + 1, c, c + 1, c + 2); }
// 안쪽에서 보이는 어두운 짚 면
function lining(k, S, nu, [u0, u1], long, wide) {
  const pos = [], loc = [], info = [], tone = [], idx = [], M = 6; for (let a = 0; a <= M; a++) for (let j = 0; j <= nu; j++) { const v = a / M, u = lerp(u0, u1, j / nu), o = S(u, v); pos.push(o.p.x, o.p.y, o.p.z); loc.push(v * long, u * wide, 0); info.push(1, 1, 1, 0.3); tone.push(0.30 + 0.12 * v); }
  for (let a = 0; a < M; a++) for (let j = 0; j < nu; j++) { const o = a * (nu + 1) + j, w = o + nu + 1; idx.push(o, o + 1, w, o + 1, w + 1, w); } push(k, { pos, nor: normals(pos, idx), loc, info, tone }, idx, HAY, STRAW);
}
const rope = (k, pts, r = 0.013) => k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 5), 0xa98c58, 0, 0, 0, 0, 0, 0, 0.1, 5);
// 바닥에 깐 짚: 납작하게 눌린 잠자리
function bedding(k, x, z, rx, rz) {
  const b = { pos: [], nor: [], loc: [], info: [], tone: [] }, ix = [], up = V(0, 1, 0);
  for (let i = 0; i < 420; i++) { const e = k.R() * TAU, r = Math.sqrt(k.R()), a = k.R() * TAU, l = 0.2 + 0.3 * k.R(), p = V(x + sin(e) * r * rx, 0.03 + 0.07 * (1 - r * r) + 0.03 * k.R(), z + cos(e) * r * rz), d = V(sin(a), 0, cos(a)); blade(b, ix, p, p.clone().addScaledVector(d, l).setY(p.y + (k.R() - 0.5) * 0.05), V(d.z, 0, -d.x), up, 0.012, 0.28 + 0.34 * k.R()); }
  push(k, b, ix, 0xc79a4c, STRAW);
}

// 움막: 장대를 원뿔로 세워 꼭대기에서 엮고 짚단을 둘렀습니다. 앞(+z)이 문
function hut(k) {
  const R = 1.5, H = 2.35, DOOR = 1.22, r = v => 0.07 + (R - 0.07) * v ** 0.92, tilt = V(0.06, 0, -0.04);
  const S = shift => (u, v) => { const a = u * TAU, q = r(v) + shift, f = H / hypot(R, H), g = R / hypot(R, H); return { p: V(sin(a) * q + tilt.x * (1 - v), H * (1 - v), cos(a) * q + tilt.z * (1 - v)), n: V(sin(a) * f, g, cos(a) * f), d: V(sin(a) * g, -f, cos(a) * g) }; };
  const rows = 8, half = v => Math.asin(min(0.95, 0.46 / r(v))) / TAU, span = i => { const v = (i + 1) / rows; return H * (1 - v) < DOOR - 0.22 ? [half(v), 1 - half(v)] : [0, 1]; };
  thatch(k, S(0), { rows, nu: 84, bundles: 26, wide: 7, long: 2.8, span, blades: 210 });
  for (let i = rows - 1; i >= 0; i--) { const s = span(i), q = S(-0.05); lining(k, (u, v) => q(u, lerp(i / rows, (i + 1) / rows, v)), 30, s, 0.35, 7); }
  for (let i = 0; i < 9; i++) { // 뼈대 장대: 꼭대기에서 엇갈려 위로 튀어나옵니다
    const a = (i + 0.5) / 9 * TAU + (k.R() - 0.5) * 0.15; if (Math.min(a, TAU - a) < 0.3) continue; const f = V(sin(a) * (R - 0.1), -0.2, cos(a) * (R - 0.1)), t = V(-sin(a) * 0.05 + tilt.x, H - 0.02, -cos(a) * 0.05 + tilt.z), o = t.clone().add(t.clone().sub(f).multiplyScalar(0.10 + 0.09 * k.R())); stem(k, [f, f.clone().lerp(t, 0.5).add(V((k.R() - 0.5) * 0.06, 0, (k.R() - 0.5) * 0.06)), t, o], 0.042, 0.022, { N: 7, S: 8, a: () => 0.35 + 0.3 * k.R() });
  }
  const top = { pos: [], nor: [], loc: [], info: [], tone: [] }, ix = []; for (let i = 0; i < 150; i++) { const a = k.R() * TAU, n = V(sin(a), 0.3, cos(a)), p = V(tilt.x + sin(a) * 0.10, H - 0.10, tilt.z + cos(a) * 0.10); blade(top, ix, p, p.clone().add(V(sin(a) * (0.05 + 0.10 * k.R()), 0.14 + 0.16 * k.R(), cos(a) * (0.05 + 0.10 * k.R()))), V(cos(a), 0, -sin(a)), n, 0.012, 0.7 + 0.5 * k.R()); } push(k, top, ix, 0xd2b878, STRAW);
  for (const [y, n] of [[H - 0.05, 3]]) for (let j = 0; j < n; j++) k.add(new THREE.TorusGeometry(0.125, 0.014, 5, 16), 0xa98c58, tilt.x, y + j * 0.026, tilt.z, PI / 2 + 0.08, 0, 0, 0.1, 5);
  for (const v of [0.345, 0.72]) { const q = S(0.155), h = v > 0.55 ? half(v) + 0.012 : 0, l = []; for (let i = 0; i <= 40; i++) { const u = lerp(h, 1 - h, i / 40), o = q(u, v + 0.008 * sin(i * 1.3)); l.push(o.p.addScaledVector(o.n, 0.012 * sin(i * 2.1))); } rope(k, l); }
  // 문틀: 기둥 둘과 윗가로대. 짚이 쓸려 내려오지 않게 받칩니다
  const q = S(0.07), jamb = s => [1.02, 0.75, 0.46].map(v => q(s * half(min(1, v)) * 1.0, v).p); for (const s of [-1, 1]) stem(k, jamb(s), 0.05, 0.038, { N: 8, S: 8, a: () => 0.3 });
  const A = q(-half(0.5), 0.49).p, B = q(half(0.5), 0.49).p, o = B.clone().sub(A).normalize().multiplyScalar(0.16); stem(k, [A.sub(o), A.clone().lerp(B, 0.5).add(V(0, 0.03, 0.05)), B.add(o)], 0.042, 0.036, { N: 8, S: 6, a: () => 0.3 });
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const p = q(s * half(0.5), 0.49).p; k.add(new THREE.TorusGeometry(0.06, 0.011, 5, 12), 0xa98c58, p.x, p.y - 0.02 + j * 0.022, p.z, PI / 2, 0, s * 0.5, 0.1, 5); }
  bedding(k, 0, -0.25, 0.85, 0.75);
}

// 바람막이: 갈라진 기둥 둘에 장대를 걸치고 뒤로 비스듬히 짚을 얹었습니다. 앞(+z)이 트였습니다
function leanTo(k) {
  const W = 2.8, T = [1.80, 0.98], B = [0.0, -1.40], d = V(0, B[0] - T[0], B[1] - T[1]), long = d.length(); d.normalize(); const n = V(0, -d.z, d.y);
  const S = shift => (u, v) => ({ p: V((0.5 - u) * W, T[0], T[1]).addScaledVector(d, v * long).addScaledVector(n, shift - 0.07 * sin(v * PI) * (0.6 + 0.4 * sin(u * 5 + 1))), n: n.clone(), d: d.clone() });
  for (const s of [-1, 1]) { const x = s * 1.18, z = 0.74; stem(k, [V(x + s * 0.05, -0.3, z), V(x + 0.02, 0.8, z + 0.02), V(x, 1.5, z)], 0.07, 0.055, { N: 9, S: 8, a: u => 0.2 + 0.2 * u }); for (const e of [-1, 1]) stem(k, [V(x, 1.40, z), V(x, 1.54, z + e * 0.07), V(x, 1.72, z + e * 0.10)], 0.042, 0.028, { N: 7, S: 4, a: () => 0.2 }); }
  stem(k, [V(-1.62, 1.585, 0.74), V(-0.5, 1.60, 0.76), V(0.5, 1.565, 0.73), V(1.58, 1.60, 0.75)], 0.056, 0.044, { N: 9, S: 12, a: () => 0.35 });
  for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 + (k.R() - 0.5) * 0.05, q = S(-0.04), a = q(u, -0.05).p, b = q(u, 0.5).p, c = q(u + (k.R() - 0.5) * 0.04, 1.05).p; stem(k, [a, b, c], 0.032, 0.042, { N: 7, S: 6, a: () => 0.4 }); }
  thatch(k, S(0), { rows: 8, nu: 44, bundles: 15, wide: W, long, blades: 190 }); lining(k, S(-0.005), 16, [0, 1], long, W);
  const b = { pos: [], nor: [], loc: [], info: [], tone: [] }, ix = []; for (const s of [0, 1]) for (let i = 0; i < 260; i++) { const o = S(0.1 * k.R())(s, k.R()), e = V(s ? -1 : 1, 0, 0); o.p.addScaledVector(e, -0.05); blade(b, ix, o.p, o.p.clone().addScaledVector(d, 0.14 + 0.16 * k.R()).addScaledVector(e, 0.04 + 0.12 * k.R()), n, e, 0.011, 0.6 + 0.6 * k.R()); }
  for (let i = 0; i < 260; i++) { const o = S(0.1 * k.R())(k.R(), 0.0); blade(b, ix, o.p.addScaledVector(d, 0.04), o.p.clone().addScaledVector(d, -0.12 - 0.12 * k.R()).add(V((k.R() - 0.5) * 0.1, 0.02, 0)), V(1, 0, 0), n, 0.011, 0.6 + 0.6 * k.R()); } push(k, b, ix, 0xd2b878, STRAW);
  for (const v of [0.22, 0.66]) { const q = S(0.135); stem(k, [-0.03, 0.33, 0.68, 1.03].map(u => q(u, v + (k.R() - 0.5) * 0.02).p), 0.026, 0.02, { N: 7, S: 10, a: () => 0.4 }); } // 바람에 날리지 않게 누른 장대
  for (let i = 0; i < 6; i++) rock(k, 0.13 + 0.07 * k.R(), (i - 2.5) * 0.5 + (k.R() - 0.5) * 0.15, 0.03, -1.52 + (k.R() - 0.5) * 0.08, 0x8b877c);
  bedding(k, 0, -0.1, 1.05, 0.6);
}

// 쓰러진 나무를 톱으로 잘라 온 앉을 통나무. 앉는 자리는 껍질이 닳아 속살이 보입니다
// SEATS: 앉는 자리(x, z), 통나무 축의 높이 y와 굵기 r, 앉기 전에 서는 자리(fx, fz), 불을 보는 방향 yaw. end는 돌아서 들어올 때 트인 쪽
export const SEATS = [];
function seat(k, p, a, dist, len, r, end) {
  const x = p.x + sin(a) * dist, z = p.z + cos(a) * dist, e = a + PI / 2, c = sin(e), s = cos(e), l = len / 2, y0 = height(x - c * l, z - s * l), y1 = height(x + c * l, z + s * l), bow = (k.R() < 0.5 ? -1 : 1) * 0.07;
  k.at(x, (y0 + y1) / 2, z, e - PI / 2); // 여기서 x가 통나무 방향
  const t = (y1 - y0) / len, at = (u, h = 0, w = 0) => V((u - 0.5) * len, r * 0.84 + (u - 0.5) * len * t + 0.02 * sin(u * 5) + h, bow * (1 - (2 * u - 1) ** 2) + w);
  const R1 = r * 0.82; stem(k, [0, 0.25, 0.5, 0.75, 1].map(u => at(u)), r * 1.06, R1, { N: 20, S: 22, a: (u, _, up) => 0.95 * smooth(0.35, 0.9, up) * smooth(0.12, 0.3, u) * smooth(0.9, 0.7, u) + 0.12, slant: 0.22, color: 0x78634c });
  // 잘라 낸 가지 밑동: 자라던 쪽으로 비스듬히
  for (const [u, side, up, q, w] of [[0.24, 1, 0.55, 0.20, 0.062], [0.63, -1, 0.25, 0.13, 0.05], [0.84, 1, 0.75, 0.30, 0.036]]) { const b = r * lerp(1.06, 0.82, u), d = V(0.55, up, side).normalize(), f = at(u).addScaledVector(V(0, up, side).normalize(), b * 0.45); stem(k, [f, f.clone().addScaledVector(d, b * 0.6 + q * 0.4), f.clone().addScaledVector(d, b * 0.6 + q).add(V(0, 0.03, 0))], w * 1.5, w * 0.85, { N: 9, S: 5, cut: [false, true], slant: 0.5, a: () => 0.15 }); }
  for (const [u, w] of [[0.2, 1], [0.2, -1], [0.8, 1], [0.8, -1]]) rock(k, 0.065 + 0.03 * k.R(), (u - 0.5) * len + (k.R() - 0.5) * 0.1, (u - 0.5) * len * t + 0.02, bow * 0.6 + w * r * 1.08, 0x8b877c); // 구르지 않게 괸 돌
  { const u = 0.45, d = (u - 0.5) * len, w = bow * (1 - (2 * u - 1) ** 2) - 0.02, X = x + c * d + sin(a) * w, Z = z + s * d + cos(a) * w;
    SEATS.push({ x: X, z: Z, y: (y0 + y1) / 2 + r * 0.84 + d * t + 0.02 * sin(u * 5), r: lerp(r * 1.06, R1, u), a, yaw: a + PI, fx: X - sin(a) * 0.62, fz: Z - cos(a) * 0.62, cx: x, cz: z, c, s, len, end, fire: { x: p.x, y: height(p.x, p.z), z: p.z } }); }
  for (const q of [-0.36, 0, 0.36]) addSolid(x + c * q * len, z + s * q * len, r + 0.08);
}

// 모닥불: 재 위에 굵은 장작 둘, 그 위에 엇갈려 둘, 거기에 기대어 꼭대기에서 만나는 가지들
function fire(k, p) {
  settle(k, p.x, p.z, 0.4, 0.8); const R = k.R;
  { // 재와 숯 바닥: 가운데가 조금 솟았습니다
    const pos = [0, 0.045, 0], loc = [0, 0, 0], info = [0.6, 1, 0, 0.4], idx = [], N = 28, K = 5; for (let i = 1; i <= K; i++) for (let j = 0; j < N; j++) { const e = j / N * TAU, r = i / K * 0.84, x = sin(e) * r, z = cos(e) * r; pos.push(x, 0.045 * (1 - (i / K) ** 2) + (i === K ? -0.03 : 0.006 * sin(e * 4 + i * 2)), z); loc.push(x, z, 0); info.push(0.6, smooth(0.46, 0.1, r), 0, 0.4); }
    for (let j = 0; j < N; j++) { idx.push(0, 1 + j, 1 + (j + 1) % N); for (let i = 1; i < K; i++) { const a = 1 + (i - 1) * N + j, b = 1 + (i - 1) * N + (j + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); } } push(k, { pos, nor: normals(pos, idx), loc, info }, idx, 0x77716a, ASH);
  }
  k.tint = v => 0.30 + 0.70 * smooth(0.60, 0.86, hypot(v.x, v.z) + v.y * 0.25); // 불 쪽은 그을음
  let e = 0; while (e < TAU - 0.2) { const s = 0.115 + 0.075 * R(), r = 0.76 + 0.05 * R(); rock(k, s, sin(e + 0.15) * r, s * 0.35, cos(e + 0.15) * r, [0x8b877c, 0x7d7a72, 0x9a9283][Math.floor(R() * 3)]); e += s * 2.0 / r + 0.04 + 0.05 * R(); } k.tint = null;
  const heat = v => smooth(0.40, 0.08, hypot(v.x, v.z)), log = (a, b, r0, r1, o = {}) => { const m = a.clone().lerp(b, 0.5).add(V((R() - 0.5) * 0.03, (R() - 0.5) * 0.015, (R() - 0.5) * 0.03)), at = u => a.clone().lerp(b, u); stem(k, [a, m, b], r0, r1, { N: 10, S: 12, mat: BURN, color: 0x6f5a45, a: u => smooth(0.48, 0.16, hypot(at(u).x, at(u).z)), b: u => heat(at(u)), ...o }); };
  const r = 0.062; log(V(-0.50, 0.105, -0.15), V(0.44, 0.115, -0.11), r, r * 0.9); log(V(0.49, 0.105, 0.16), V(-0.43, 0.11, 0.12), r * 1.05, r * 0.85); // 아래 둘
  log(V(-0.16, 0.222, 0.44), V(-0.10, 0.222, -0.42), r * 0.9, r * 0.75); log(V(0.17, 0.224, -0.45), V(0.12, 0.222, 0.41), r * 0.92, r * 0.78); // 그 위에 엇갈려 둘
  for (let i = 0; i < 6; i++) { const a = (i + 0.3 * R()) / 6 * TAU + 0.3, f = 0.43 + 0.05 * R(), t = a + PI + 0.5; log(V(sin(a) * f, 0.03, cos(a) * f), V(sin(t) * 0.07, 0.56 + 0.07 * R(), cos(t) * 0.07), 0.033 + 0.008 * R(), 0.02, { N: 8 }); } // 서로 기대어 선 가지
  // 여분 장작더미: 나란히 눕혀 아래가 넓게
  const a = 1.65, d = 2.5, x = p.x + sin(a) * d, z = p.z + cos(a) * d; settle(k, x, z, a + 0.25, 0.35);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) billet(k, 0.52 + 0.08 * R(), 0.115 + 0.015 * R(), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((R() - 0.5) * 0.08, (i % 2 ? PI : 0) + (R() - 0.5) * 0.16, 0)).setPosition((R() - 0.5) * 0.07, 0.005 + row * 0.112, (i - (3 - row) / 2) * 0.15 + (i % 2 ? 0.05 : -0.05)));
  addSolid(x, z, 0.42);
}

export function makeCamps(k, lamps, smoke) {
  for (const p of CAMPS) {
    p.huts.forEach((h, i) => { k.at(h.x, lerp(height(h.x, h.z), lowest(h.x, h.z, 1.4), 0.8), h.z, h.rot); (i ? leanTo : hut)(k); addSolid(h.x, h.z, i ? 1.25 : 1.5); });
    seat(k, p, 4.15, 2.15, 1.75, 0.20, -1); seat(k, p, 5.35, 2.05, 1.35, 0.165, 1); fire(k, p);
    const y = height(p.x, p.z); lamps.push({ x: p.x, y: y + 0.8, z: p.z, power: 7, fire: 1, base: y + 0.13 }); addSolid(p.x, p.z, 0.85); smoke.push(Object.assign(V(p.x, y + 1.35, p.z), { thin: true }));
  }
  k.at(0, 0, 0);
}
