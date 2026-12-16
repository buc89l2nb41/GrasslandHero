// 손으로 설계한 집 세 채: 대장간, 여관, 빵집. 강가 마을의 규칙을 같이 씁니다.
//  - 강돌로 쌓은 아래쪽과 홍수를 피해 높인 기단
//  - 배를 뒤집은 듯 휜 지붕과, 용마루 끝에 솟은 뱃머리
//  - 벽은 비워 두고, 물건은 그 집 주인이 쓰는 것만 둡니다
// 앞은 +z, 왼쪽은 -x (집 안 기준). face: 0 앞, PI/2 오른쪽(+x), PI 뒤, -PI/2 왼쪽
import * as THREE from 'three';
import { PI, TAU, sin, cos, hypot, min, max, abs, lerp, smooth, rng } from './world.js';
import { block, split, DRESSED, RIVEN, PALE } from './masonry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), I = new THREE.Matrix4(), R90 = PI / 2;
const RIVER_STONE = [0x97938a, 0xa3937b, 0xb9ad97, 0x8a7662, 0x9c9a90, 0x827f78], OAK = [0x6b4d35, 0x5c4230, 0x7a5a3e], LIME = 0xe9dfc9;
const pick = (k, l) => l[Math.floor(k.R() * l.length)];

// ---------- 손으로 만든 조각들 ----------
// 모서리가 둥근 돌 다섯 가지. PEBBLES는 뒷벽과 작은 조각에 쓰는 가벼운 것
const [STONES, PEBBLES] = [2, 1].map(detail => Array.from({ length: 5 }, (_, n) => {
  const R = rng(611 + n * 17), g = new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv'), p = g.attributes.position, q = g.attributes.normal, a = R() * 9, b = R() * 9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = v => Math.sign(v) * abs(v) ** 0.62, r = 0.80 + 0.09 * sin(x * 3.1 + a) * sin(y * 2.7 + b) + 0.06 * sin(z * 4 + x * 2 + a);
    p.setXYZ(i, f(x) * r, f(y) * r, f(z) * r); const n2 = V(x * 1.1, y * 1.1, z * 1.1).addScaledVector(V(f(x) * abs(f(x)), f(y) * abs(f(y)), f(z) * abs(f(z))), 0.5).normalize(); q.setXYZ(i, n2.x, n2.y, n2.z);
  }
  return g;
}));
const lump = (k, col, x, y, z, sx, sy, sz, ry = 0, m = 0, vary = 0.12, rz = 0) => k.add((k.lite || max(sx, sy, sz) < 0.12 ? PEBBLES : STONES)[Math.floor(k.R() * 5)].clone().scale(sx, sy, sz), col, x, y, z, 0, ry, rz, vary, m);

// 두 점을 잇는 손으로 깎은 들보: 굵기가 고르지 않고 조금 휩니다. out은 넓은 면이 보는 쪽
function beam(k, A, B, w, d, col, bow = 0, out = V(0, 0, 1)) {
  const X = B.clone().sub(A), len = X.length(); X.divideScalar(len); const Y = out.clone().cross(X); if (Y.lengthSq() < 1e-4) Y.set(1, 0, 0).cross(X); Y.normalize(); const Z = X.clone().cross(Y), s = k.R() * 9;
  const g = new THREE.BoxGeometry(len, w, d, max(2, Math.ceil(len / 0.35)), 1, 1), p = g.attributes.position, end = k.R() * 0.06;
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) / len + 0.5, q = 1 + 0.10 * sin(t * len * 2.3 + s) + 0.05 * sin(t * len * 5.1 + s * 2) - end * t; p.setY(i, p.getY(i) * q + bow * sin(t * PI) + 0.014 * sin(t * len * 1.7 + s)); p.setZ(i, p.getZ(i) * (2 - q)); }
  return k.put(g, col, new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(A.clone().lerp(B, 0.5)), 0.14, 1);
}
// 벽 한 면을 기준으로 놓는 도구. a 옆으로, y 위로, e 벽에서 나온 거리
function face(k, f, dist, ox = 0, oz = 0) {
  const c = cos(f), s = sin(f), n = V(s, 0, c), p = (a, y, e = 0) => V(ox + c * a + s * (dist + e), y, oz - s * a + c * (dist + e));
  return {
    k, f, n, p, side: V(c, 0, -s),
    box: (w, h, d, a, y, e, col, rz = 0, vary, m) => { const q = p(a, y, e); return k.box(w, h, d, col, q.x, q.y, q.z, 0, f, rz, vary, m); },
    add: (g, a, y, e, col, rx = 0, rz = 0, vary, m) => { const q = p(a, y, e); return k.add(g, col, q.x, q.y, q.z, rx, f, rz, vary, m); },
    beam: (a0, y0, a1, y1, e, w, d, col, bow = 0) => beam(k, p(a0, y0, e), p(a1, y1, e), w, d, col, bow, n),
  };
}
// 구멍(문과 창)을 비운 벽. 두께가 있어서 창이 안으로 들어가 보입니다
function wall(F, a0, a1, y0, y1, holes, thick, col, m) {
  const xs = [...new Set([a0, a1, ...holes.flatMap(h => [h.a - h.w / 2, h.a + h.w / 2]).filter(x => x > a0 && x < a1)])].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const x = (xs[i] + xs[i - 1]) / 2, w = xs[i] - xs[i - 1], cut = holes.filter(h => abs(h.a - x) < h.w / 2).map(h => [h.y - h.h / 2, h.y + h.h / 2]).sort((a, b) => a[0] - b[0]); let y = y0;
    for (const [b, t] of [...cut, [y1, y1]]) { const top = min(b, y1); if (top - y > 0.01) F.box(w + 0.002, top - y, thick, x, (top + y) / 2, -thick / 2, col, 0, 0, m); y = max(y, t); }
  }
  for (const h of holes) if (h.arch) { // 둥근 문틀 위쪽을 메웁니다
    const r = h.w / 2, s = new THREE.Shape([new THREE.Vector2(-r - 0.01, h.arch + 0.01), ...Array.from({ length: 15 }, (_, i) => { const a = PI - i / 14 * PI; return new THREE.Vector2(cos(a) * r, sin(a) * h.arch); }), new THREE.Vector2(r + 0.01, h.arch + 0.01)]);
    F.add(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }), h.a, h.y + h.h / 2 - h.arch, -thick, col, 0, 0, 0, m);
  }
}
// 강돌 쌓기: 아래는 크고 위로 갈수록 작은 돌. 줄이 곧지 않고 문과 창은 비껴 갑니다
function rubble(F, a0, a1, y0, y1, holes = [], size = 0.36, depth = 0.10) {
  const k = F.k, R = k.R; let y = y0 - 0.05; wall({ ...F, box: (w, h, d, a, y, e, ...q) => F.box(w, h, d, a, y, e + 0.035, ...q), add: (g, a, y, e, ...q) => F.add(g, a, y, e + 0.035, ...q) }, a0, a1, y0, y1 - 0.06, holes, 0.07, 0x9b8f7c, 10); // 돌 사이를 메운 줄눈
  while (y < y1 - 0.08) {
    const rh = min(size * (0.78 + 0.5 * R()) * lerp(1.15, 0.8, (y - y0) / (y1 - y0)), y1 - y + 0.05); let runs = [[a0 - 0.03, a1 + 0.03]]; // 문과 창이 있는 줄은 그 앞에서 돌을 끊습니다
    for (const h of holes) if (y + rh * 0.8 > h.y - h.h / 2 && y + rh * 0.2 < h.y + h.h / 2) runs = runs.flatMap(([p, q]) => [[p, min(q, h.a - h.w / 2 - 0.06)], [max(p, h.a + h.w / 2 + 0.06), q]]).filter(([p, q]) => q - p > 0.1);
    for (const [s0, s1] of runs) { let a = s0; while (a < s1 - 0.05) {
      let w = rh * (0.95 + 1.15 * R()); if (a + w > s1 - 0.14) w = s1 - a; const c = a + w / 2, yy = y + rh / 2 + sin(c * 1.3 + y * 2) * 0.035 + (R() - 0.5) * 0.03; a += w;
      const q = F.p(c, yy, 0.0), d = depth * (0.75 + 0.6 * R()); k.add((k.lite || F.f === PI ? PEBBLES : STONES)[Math.floor(R() * 5)].clone().scale(w * 0.65, rh * 0.66, d * 1.5), pick(k, RIVER_STONE), q.x, q.y, q.z, 0, F.f + (R() - 0.5) * 0.08, (R() - 0.5) * 0.12, 0.16, 3);
    } }
    y += rh * 0.97;
  }
}
// 창: 깊이 들어간 유리, 손으로 깎은 틀. shut: 열린 덧문 [옆(-1, 1), 벌어진 각도]
function win(F, { a, y, w, h }, { lit = false, shut = [], T = OAK[0], cols = Math.round(w / 0.24), stone = false } = {}) {
  const k = F.k, R = k.R;
  F.box(w + 0.04, h + 0.04, 0.03, a, y, -0.17, 0x2b3742, 0, 0, lit ? 11 : 8);
  for (let i = 1; i < cols; i++) F.box(0.022, h, 0.03, a + (i / cols - 0.5) * w + (R() - 0.5) * 0.012, y, -0.14, 0x2d2a26, (R() - 0.5) * 0.014); for (let i = 1, n = Math.round(h / 0.28); i < n; i++) F.box(w, 0.022, 0.03, a, y + (i / n - 0.5) * h, -0.14, 0x2d2a26, (R() - 0.5) * 0.014);
  for (const s of [-1, 1]) F.beam(a + s * (w / 2 + 0.035), y - h / 2 - 0.05, a + s * (w / 2 + 0.035), y + h / 2 + 0.05, -0.02, 0.10, 0.22, T);
  if (stone) lump(k, 0xa9a08e, ...F.p(a, y + h / 2 + 0.13, 0).toArray(), w * 0.78, 0.16, 0.19, F.f, 3); else F.beam(a - w / 2 - 0.2, y + h / 2 + 0.09 + (R() - 0.5) * 0.03, a + w / 2 + 0.17, y + h / 2 + 0.09, 0.0, 0.17, 0.26, T, 0.02);
  F.beam(a - w / 2 - 0.12, y - h / 2 - 0.06, a + w / 2 + 0.14, y - h / 2 - 0.06 + (R() - 0.5) * 0.02, 0.05, 0.09, 0.34, T);
  for (const [s, A] of shut) { // 널 세 장을 이은 덧문
    const ry = F.f - s * A, sw = w / 2 + 0.03, col = 0x58706a; for (let i = 0; i < 3; i++) { const d = (i + 0.5) * sw / 3 + 0.02, l = h + 0.05 + (R() - 0.5) * 0.05, q = F.p(a + s * (w / 2 + 0.09 + d * cos(A)), y + (R() - 0.5) * 0.02, 0.10 + d * sin(A)); k.box(sw / 3 * 0.95, l, 0.035, col, q.x, q.y, q.z, 0, ry, (R() - 0.5) * 0.015, 0.16, 1); }
    for (const b of [-0.3, 0.3]) { const d = sw / 2 + 0.02, q = F.p(a + s * (w / 2 + 0.09 + d * cos(A)), y + b * h, 0.10 + d * sin(A) + 0.03); k.box(sw * 0.92, 0.075, 0.03, 0x46382b, q.x, q.y, q.z, 0, ry, (R() - 0.5) * 0.05, 0.1, 1); }
  }
}
// 널문: 폭이 다른 널, 쇠 경첩, 닳은 손잡이
function door(F, { a, y, w, h, arch = 0 }, { col = 0x6d4a31, T = OAK[0], hinge = -1, split = false, bare = false } = {}) {
  const k = F.k, R = k.R, top = y + h / 2, n = Math.round(w / 0.2), ws = Array.from({ length: n }, () => 0.8 + 0.5 * R()), sum = ws.reduce((x, v) => x + v, 0); let x = a - w / 2;
  for (const v of ws) { const pw = v / sum * w, c = x + pw / 2, u = (c - a) / (w / 2), cut = arch ? arch * (1 - Math.sqrt(max(0, 1 - u * u))) : 0; x += pw; F.box(pw * 0.965, h - cut, 0.07, c, y - cut / 2, -0.13 - R() * 0.012, col, 0, 0.18, 1); }
  for (const q of split ? [-0.36, -0.1, 0.1, 0.36] : [-0.32, 0.22]) { F.box(w * 0.72, 0.055, 0.02, a + hinge * w * 0.13, y + q * h, -0.085, 0x34353a, (R() - 0.5) * 0.03, 0.1, 6); F.add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8), a + hinge * -w * 0.22, y + q * h, -0.08, 0x34353a, R90, 0, 0.1, 6); }
  if (split) F.box(w, 0.03, 0.09, a, y + 0.0, -0.12, 0x231a13);
  F.add(new THREE.TorusGeometry(0.06, 0.013, 6, 14), a - hinge * w * 0.34, y - 0.08, -0.07, 0x4a4438, 0, 0, 0.05, 6);
  if (!arch) { for (const s of [-1, 1]) F.beam(a + s * (w / 2 + 0.07), y - h / 2 - 0.05, a + s * (w / 2 + 0.06), top + 0.05, 0.0, 0.17, 0.28, T, s * 0.015); F.beam(a - w / 2 - 0.28, top + 0.12, a + w / 2 + 0.24, top + 0.14, 0.02, 0.24, 0.34, T, 0.035); }
  else if (!bare) for (let i = 0; i < 11; i++) { const t = PI - (i + 0.5) / 11 * PI, r = w / 2 + 0.14, q = F.p(a + cos(t) * r, top - arch + sin(t) * (arch + 0.14), 0.02); k.add(STONES[i % 5].clone().scale(0.17, 0.125 * (w > 1.2 ? 1.25 : 1), 0.18), pick(k, RIVER_STONE), q.x, q.y, q.z, 0, F.f, t, 0.12, 3); }
}
const steps = (F, a, w, y, n, e0 = 0.2) => { for (let i = 0; i < n; i++) { const t = (i + 1) / n, hh = y * (1 - i / n); F.box(w + i * 0.28, hh, 0.36, a + (F.k.R() - 0.5) * 0.05, hh / 2 - 0.02, e0 + i * 0.34, 0xa69c8a, 0, 0.08, 3); for (const [p, q] of split(F.k.R, -(w + i * 0.28 + 0.06) / 2, (w + i * 0.28 + 0.06) / 2, 0.75)) F.add(block(F.k.R, q - p - 0.014, 0.42, 0.10, 1.3, 0.016).rotateX(-R90), a + (p + q) / 2, hh - 0.03 + F.k.R() * 0.01, e0 + i * 0.34 + 0.02, pick(F.k, PALE), 0, (F.k.R() - 0.5) * 0.015, 0.08, RIVEN); } };

// ---------- 배를 뒤집은 듯한 지붕 ----------
// axis 용마루 방향, L 길이, run 앞뒤로 [+쪽, -쪽] 뻗은 거리, Y 용마루 높이, drop 처마까지 내려가는 높이, sheer 양 끝이 들리는 정도, sag 가운데 처짐
function roof(k, { axis, L, run, Y, drop, sheer = 0.35, sag = 0.16, flare = 0.6, at = 0, tiles, row = 0.36, gaps = 0.004, prow = 1, trim = OAK[1] }) {
  const R = k.R, ridge = u => Y + sheer * abs(u) ** 3 - sag * (1 - u * u) * (1 + 0.5 * sin(u * 2.4 + 0.8)), swap = (a, y, b) => axis === 'x' ? V(a, y, b) : V(b, y, a);
  const at3 = (u, v, s) => { const c = lerp(v, 1 - max(0, 1 - v) ** 1.6, flare), r = ridge(u), low = Y - drop + (r - Y) * 0.45; return swap(at + u * L / 2, lerp(r, low, c) + 0.025 * sin(u * 8 + v * 5 + s * 2) * v, s * (s > 0 ? run[0] : run[1]) * v); };
  const frame = (u, v, s) => { const P = at3(u, v, s), U = at3(u + 0.01, v, s).sub(at3(u - 0.01, v, s)).normalize(), D = at3(u, v + 0.01, s).sub(at3(u, max(0, v - 0.01), s)).normalize(), N = U.clone().cross(D).normalize(); if (N.y < 0) N.negate(); return { P, U, D, N }; };
  const skin = (nx, ny, nz, fn, col, vary, m) => { const g = new THREE.BoxGeometry(1, 1, 1, nx, ny, nz), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); // 뒤집힌 쪽은 면을 다시 바깥으로 돌립니다
    const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), ix = g.index.array; let vol = 0; for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); vol += a.dot(b.clone().cross(c)); } if (vol < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.computeVertexNormals(); } k.put(g, col, I, vary, m); };
  for (const s of [1, -1]) {
    const len = hypot(drop, s > 0 ? run[0] : run[1]) * 1.04, rows = Math.round(len / row);
    skin(12, 1, 10, (x, y, z) => { const f = frame(x * 1.94, z + 0.5, s); return f.P.addScaledVector(f.N, -0.07 + y * 0.10); }, 0x4a3626, 0.05, 1); // 지붕널
    for (let i = 0; i < rows; i++) { // 손으로 쪼갠 널: 폭과 길이가 제각각이고 몇 장은 비거나 새것입니다
      let x = -L / 2 - 0.03 - R() * 0.12; const v = (i + 0.6) / rows;
      while (x < L / 2) {
        const w = 0.20 + 0.24 * R(), u = (x + w / 2) / (L / 2); x += w; if (abs(u) > 1.02 || R() < gaps) continue; const vv = v + (R() - 0.5) * 0.018, f = frame(max(-1, min(1, u)), min(1, vv), s), Z = f.U.clone().cross(f.N), g = Math.sign(Z.dot(f.D));
        const l = len / rows * (1.35 + 0.25 * R()), q = new THREE.Matrix4().makeBasis(f.U, f.N, Z).multiply(new THREE.Matrix4().makeRotationX(-g * (0.085 + R() * 0.05))).multiply(new THREE.Matrix4().makeRotationY((R() - 0.5) * 0.07)).setPosition(f.P.clone().addScaledVector(f.N, 0.02 + R() * 0.018));
        const c = new THREE.Color(pick(k, tiles)), moss = smooth(0.55, 1, v) * (0.35 + 0.65 * R()) * (s > 0 ? 0.55 : 0.9); c.lerp(new THREE.Color(0x66703f), moss * 0.55); if (R() < 0.03) c.lerp(new THREE.Color(0xc2a67c), 0.6);
        k.put(new THREE.BoxGeometry(w * 0.95, 0.045, l), c, q, 0.16, 4);
      }
    }
    for (const e of [-1, 1]) skin(1, 1, 12, (x, y, z) => { const f = frame(e, (z + 0.5) * 1.02, s); return f.P.addScaledVector(f.N, -0.10 + y * (0.30 - 0.06 * z)).add(swap(x * 0.09 + e * 0.045, 0, 0)); }, trim, 0.08, 1); // 박공널
    for (let i = 0, n = Math.round(L / 0.75); i < n; i++) { const u = ((i + 0.5) / n + (R() - 0.5) * 0.02) * 1.9 - 0.95, A = frame(u, 0.74, s), B = frame(u, 0.985, s); beam(k, A.P.addScaledVector(A.N, -0.2), B.P.addScaledVector(B.N, -0.19), 0.11, 0.13, trim, 0, swap(1, 0, 0)); } // 서까래 끝
  }
  for (let i = 0, n = Math.round(L / 0.46); i < n; i++) { const u = ((i + 0.5) / n) * 2 - 1, f = frame(u, 0, 1), X = f.U, Zz = X.clone().cross(UP).normalize(), Yy = Zz.clone().cross(X); k.put(new THREE.CylinderGeometry(0.15, 0.17, L / n * 1.14, 9).rotateZ(R90), pick(k, tiles), new THREE.Matrix4().makeBasis(X, Yy, Zz).setPosition(f.P.clone().add(V(0, 0.05 + R() * 0.02, 0))), 0.14, 4); }
  if (prow) for (const e of [-1, 1]) { // 용마루 끝의 뱃머리
    const P = at3(e * 0.90, 0, 1); skin(1, 1, 12, (x, y, z) => { const t = z + 0.5, a = t * 1.5, w = 0.15 * (1 - 0.62 * t), c = P.clone().add(swap(e * (L * 0.05 + sin(a) * 0.62 * prow) * smooth(0, 0.2, t) ** 0.5, 0.06 + (1 - cos(a)) * 0.98 * prow, 0)); return c.add(swap(-e * sin(a) * y * w * 2.2, cos(a) * y * w * 2.2, x * w)); }, trim, 0.05, 1);
  }
  return { at3, frame, skin };
}
// 지붕 모양을 그대로 따라가는 박공벽
function gable(F, top, d0, d1, y0, thick, col, m) {
  // d0~d1: 벽의 좌우 끝. 지붕면에서 그 자리의 높이를 찾아 이어 줍니다
  const pts = [new THREE.Vector2(d0, y0)]; for (let i = 0; i <= 24; i++) { const a = lerp(d0, d1, i / 24); pts.push(new THREE.Vector2(a, max(y0 + 0.01, top(a) - 0.10))); } pts.push(new THREE.Vector2(d1, y0));
  F.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.reverse()), { depth: thick, bevelEnabled: false }), 0, 0, -thick, col, 0, 0, 0, m);
}
// 벽 자리 a에서의 지붕 높이를 찾는 함수
const profile = (rf, u, axis, F, run) => a => { const w = F.side.clone().multiplyScalar(a), b = axis === 'x' ? w.z : w.x, s = b >= 0 ? 1 : -1; return rf.at3(u, min(1, abs(b) / (s > 0 ? run[0] : run[1])), s).y; };

// 강돌 굴뚝: 위로 갈수록 좁아지고 조금 기웁니다
function chimney(k, x, z, w, d, y0, y1, smoke, size = 0.34) {
  const steps = 3; for (let i = 0; i < steps; i++) { const a = lerp(y0, y1, i / steps), b = lerp(y0, y1, (i + 1) / steps), q = 1 - i * 0.14, W = w * q, D = d * q; k.box(W - 0.04, b - a + 0.1, D - 0.04, 0x8b8273, x, (a + b) / 2, z, 0, 0, 0, 0, 3); for (const [f, l, e] of [[0, W, D], [PI, W, D], [R90, D, W], [-R90, D, W]]) rubble(face(k, f, e / 2, x, z), -l / 2, l / 2, a, b, [], size * q, 0.07); }
  const W = w * 0.72 + 0.26, D = d * 0.72 + 0.26; k.box(W, 0.14, D, 0xa79d8b, x, y1 + 0.05, z, 0, 0.03, 0.02, 0.05, 3); for (const s of [-1, 1]) k.box(0.16, 0.36, D * 0.8, 0x9b917f, x + s * W * 0.33, y1 + 0.28, z, 0, 0.03, 0, 0.1, 3); k.box(W * 0.95, 0.09, D * 0.95, 0x8d8473, x, y1 + 0.5, z, 0.02, 0.06, -0.03, 0.05, 3);
  smoke.push(V(x, y1 + 0.8, z).applyMatrix4(k.base));
}
const rope = (k, A, B, r = 0.014, col = 0xb79b66) => { const d = B.clone().sub(A), l = d.length(); k.put(new THREE.CylinderGeometry(r, r, l, 5), col, new THREE.Matrix4().compose(A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), V(1, 1, 1)), 0.1, 5); };
const tube = (k, pts, r, col, M, m, n = 40, closed = false) => k.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 7, closed), col, M, 0.05, m);
const place = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s));
const dirt = (k, eave, soot) => { k.tint = v => (0.62 + 0.38 * smooth(-0.1, 1.1, v.y)) * (eave ? 1 - 0.20 * smooth(eave - 0.7, eave, v.y) * (v.y < eave + 0.1 ? 1 : 0) : 1) * (soot ? soot(v) : 1); };

// ---------- 대장간 ----------
// 낮고 넓은 지붕, 트인 작업장, 크고 그을린 굴뚝. 오른쪽은 주인이 사는 방
export function smithy(k, h, T) {
  const R = k.R, oak = OAK[1], S = 0x8f8677; k.at(h.x, h.y, h.z, h.rot);
  k.warp = v => { const up = max(0, v.y - 1); v.x += up * 0.022 + up * 0.012 * sin(v.z * 0.6); v.z += up * 0.016 * sin(v.x * 0.7 + 1); v.y -= 0.07 * smooth(1, 2.6, v.y) * smooth(-0.5, -2.6, v.x); };
  dirt(k, 2.6, v => 1 - 0.42 * smooth(2.6, 0.4, hypot(v.x + 2.45, (v.y - 2.6) * 0.5, v.z + 1.8)));
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) k.box(0.72, 0.1, 0.72, 0x8b8374, -3.0 + i * 0.75 + (j % 2) * 0.2, 0.03 + R() * 0.02, -2.4 + j * 0.78, 0, (R() - 0.5) * 0.06, 0, 0.14, 3); // 바닥돌
  const F = face(k, 0, 2.7), B = face(k, PI, 2.7), Rt = face(k, R90, 3.3), L = face(k, -R90, 3.3), P = face(k, -R90, -0.5), inB = face(k, 0, -2.45);
  // 방: 문은 왼쪽으로 치우치고 창은 작습니다
  const dr = { a: 1.28, y: 1.06, w: 0.95, h: 1.96 }, wn = { a: 2.55, y: 1.62, w: 0.62, h: 0.66 };
  wall(F, 0.5, 3.3, 0, 2.66, [dr, wn], 0.26, LIME, 10); rubble(F, 0.5, 3.3, 0, 1.12, [dr, wn], 0.40); door(F, dr, { col: 0x5f6a5c, T: oak, split: true }); win(F, wn, { lit: true, T: oak, shut: [[1, 0.5]] }); steps(F, 1.28, 1.15, 0.12, 1, 0.16);
  const sw = { a: 0.7, y: 1.7, w: 0.8, h: 0.8 }; wall(Rt, -2.7, 2.7, 0, 2.95, [sw], 0.26, LIME, 10); rubble(Rt, -2.7, 2.7, 0, 1.5, [sw], 0.42); win(Rt, sw, { T: oak });
  wall(B, -3.3, 3.3, 0, 2.6, [], 0.26, S, 3); rubble(B, -3.3, 3.3, 0, 2.55, [], 0.44); wall(L, -2.7, 1.0, 0, 2.95, [], 0.26, S, 3); rubble(L, -2.7, 1.0, 0, 2.75, [], 0.44); rubble(face(k, R90, -3.04), -1.0, 2.5, 0, 2.6, [], 0.40, 0.05); rubble(inB, -3.1, 0.4, 0, 2.6, [], 0.40, 0.05);
  wall(P, -2.6, 2.66, 0, 2.66, [], 0.2, 0xcdbb9c, 10);
  // 지붕: 검은 널을 얹어 작업장 앞까지 길게 내립니다
  const run = [3.65, 3.25], rf = roof(k, { axis: 'x', L: 7.9, run, Y: 5.62, drop: 3.3, sheer: 0.42, sag: 0.24, flare: 0.5, tiles: [0x655f57, 0x706a60, 0x59544e, 0x7a6e5f], row: 0.37, prow: 0.9, trim: oak });
  for (const [G, u, e] of [[Rt, 0.835, 1], [L, -0.835, -1]]) { const top = profile(rf, u, 'x', G, run); gable(G, top, -2.7, 2.7, 2.5, 0.22, e > 0 ? LIME : 0xbfae92, 10); G.beam(-2.75, 2.62, 2.75, 2.66, 0.03, 0.22, 0.20, oak, -0.04); G.beam(0.1 * e, 2.7, 0.0, top(0) - 0.2, 0.02, 0.17, 0.14, oak, 0.03); G.beam(-1.5, 2.7, -0.15, 4.15, 0.02, 0.14, 0.12, oak, 0.12); }
  Rt.box(0.5, 0.5, 0.05, 0.95, 3.35, 0.0, 0x241b14); for (const q of [-0.14, 0.02, 0.16]) Rt.box(0.09, 0.5, 0.04, 0.95 + q, 3.35, 0.03, 0x7a5f45, 0.02, 0.2, 1); // 다락 환기구
  // 작업장 앞: 휜 기둥 셋과 처진 들보. 가운데 기둥은 나중에 바꿔 단 새 나무
  const g = (a, y, e = 0) => V(a, y, 2.55 + e); beam(k, g(-3.45, 2.56), g(0.75, 2.56), 0.26, 0.28, oak, -0.10);
  beam(k, g(-3.15, 0.1), g(-3.12, 2.65), 0.27, 0.26, oak, 0.07); beam(k, g(-1.45, 0.1), g(-1.35, 2.6), 0.21, 0.21, 0xa58459, -0.05); for (const y of [0.5, 2.15]) k.box(0.27, 0.06, 0.27, 0x3b3d42, -1.43 + y * 0.03, y, 2.55, 0, 0, 0, 0.05, 6);
  for (const [a, b] of [[-3.1, 0.75], [-1.4, 0.7], [-1.4, -0.7]]) beam(k, g(a, 1.85), g(a + b, 2.62), 0.15, 0.13, oak, b > 0 ? 0.1 : -0.1); for (const a of [-3.15, -1.45]) lump(k, 0x9c9484, a, 0.08, 2.55, 0.34, 0.2, 0.34, 0, 3);
  // 화덕과 그을린 갓, 굴뚝
  const fx = -2.35, fz = -1.5; k.box(1.45, 0.8, 1.35, 0x6f675b, fx, 0.42, fz, 0, 0, 0, 0.03, 3); rubble(face(k, 0, 0.68, fx, fz), -0.75, 0.75, 0, 0.84, [], 0.3); rubble(face(k, R90, 0.73, fx, fz), -0.7, 0.7, 0, 0.84, [], 0.3); for (const [x, z, w, d] of [[0, 0.62, 1.6, 0.24], [0, -0.6, 1.6, 0.24], [0.68, 0, 0.24, 1.1], [-0.68, 0, 0.24, 1.1]]) k.box(w, 0.16, d, 0x8e8575, fx + x, 0.9, fz + z, 0, 0, (R() - 0.5) * 0.02, 0.1, 3);
  for (let i = 0; i < 46; i++) { const a = R() * TAU, r = 0.5 * Math.sqrt(R()), hot = r < 0.30 && R() < 0.7; lump(k, hot ? 0xff7a2a : 0x1d1b1a, fx + cos(a) * r, 0.88 + 0.12 * (1 - r * 2) + R() * 0.03, fz + sin(a) * r * 0.85, 0.07, 0.055, 0.065, a, hot ? 7 : 6); }
  k.add(new THREE.CylinderGeometry(0.52, 1.05, 0.95, 4, 1).rotateY(PI / 4), 0x4b443d, fx, 2.2, fz, 0, 0, 0, 0.03, 2); k.box(1.62, 0.12, 1.5, oak, fx, 1.72, fz, 0, 0, 0, 0.05, 1);
  chimney(k, fx, fz, 1.25, 1.15, 2.6, 7.35, T.smoke, 0.38);
  T.lamps.push((q => ({ x: q.x, y: q.y, z: q.z, power: 9, fire: 0.5 }))(V(fx, 1.25, fz + 0.1).applyMatrix4(k.base)));
  // 풀무
  for (const s of [-1, 1]) k.box(0.95, 0.05, 0.6, 0x7d5d40, -1.05, 0.95 + s * 0.2, -1.55, 0, 0.1, s * 0.16, 0.1, 1); for (let i = 0; i < 4; i++) k.box(0.05 + 0.2 * 0, 0.16 + i * 0.07, 0.52, 0x4b2f20, -1.38 + i * 0.22, 0.95, -1.55, 0, 0.1, 0, 0.1, 5); beam(k, V(-0.62, 1.15, -1.5), V(-0.3, 2.0, -1.2), 0.06, 0.06, 0x8c6b48); k.box(0.1, 0.8, 0.5, oak, -0.75, 0.4, -1.55, 0, 0.1, 0, 0.1, 1);
  // 모루와 그루터기, 망치
  k.add(new THREE.CylinderGeometry(0.29, 0.34, 0.52, 13), 0x7c6046, -0.75, 0.3, 0.75, 0, 0.4, 0, 0.05, 1); k.add(new THREE.TorusGeometry(0.315, 0.018, 5, 20), 0x3b3d42, -0.75, 0.42, 0.75, R90, 0, 0, 0.05, 6);
  const an = (g0, y, x = 0) => k.put(g0, 0x565b62, place(-0.75 + x * 0.9, y, 0.75 - x * 0.35, 0.37), 0.03, 6); an(new THREE.BoxGeometry(0.42, 0.09, 0.24), 0.61); an(new THREE.BoxGeometry(0.22, 0.14, 0.15), 0.72); an(new THREE.BoxGeometry(0.56, 0.14, 0.2), 0.86); an(new THREE.CylinderGeometry(0.02, 0.09, 0.3, 10).rotateZ(-R90).scale(1, 0.75, 1), 0.88, 0.42);
  for (let i = 0; i < 4; i++) k.R(); // 망치는 대장장이가 들고 있습니다 (folk.js). 나머지 생김새가 달라지지 않게 난수만 넘깁니다
  T.barrel(k, -2.8, 1.75, 0.05); // 담금질 물통
  // 벽에 건 연장: 실제로 쓰는 집게, 망치, 벼리다 만 칼
  P.beam(-1.5, 2.05, 1.7, 2.02, 0.03, 0.12, 0.06, 0x7a5a3e); [[-1.2, 0.6, 0], [-0.8, 0.75, 1], [-0.45, 0.5, 2], [0.0, 0.72, 1], [0.4, 0.95, 3], [0.75, 0.88, 3], [1.15, 0.6, 2], [1.5, 0.7, 0]].forEach(([a, l, t]) => {
    const tilt = (R() - 0.5) * 0.1, I1 = 0x50545a; if (t === 3) { P.box(0.055, l, 0.015, a, 1.98 - l / 2, 0.09, 0x8a9098, tilt, 0.1, 6); P.box(0.02, 0.2, 0.02, a, 2.0, 0.09, I1, tilt, 0.1, 6); return; }
    if (t === 1) { for (const s of [-1, 1]) P.box(0.022, l, 0.022, a + s * 0.03, 1.98 - l / 2, 0.09, I1, tilt + s * 0.05, 0.1, 6); return; }
    P.box(0.035, l, 0.035, a, 2.0 - l / 2, 0.09, 0x93704b, tilt, 0.15, 1); P.box(t ? 0.17 : 0.22, t ? 0.09 : 0.11, 0.09, a, 2.0 - l + 0.04, 0.10, I1, tilt, 0.1, 6);
  });
  // 들보에 건 편자 셋, 구석의 석탄, 기대 세운 쇠막대
  [-2.5, -2.22, -0.75].forEach((a, i) => k.add(new THREE.TorusGeometry(0.10, 0.022, 5, 14, PI * 1.35), 0x5b5652, a, 2.44 - i * 0.02, 2.73, 0, 0, -0.55 + (R() - 0.5) * 0.3, 0.1, 6));
  for (let i = 0; i < 40; i++) { const a = R() * TAU, r = 0.55 * Math.sqrt(R()); lump(k, 0x232223, -0.25 + cos(a) * r * 0.8, 0.12 + 0.34 * (1 - r / 0.55) * R(), -2.0 + sin(a) * r * 0.8, 0.10, 0.085, 0.09, a, 6); }
  for (let i = 0; i < 5; i++) beam(k, V(-3.0 + i * 0.09, 0.1, 0.65 + i * 0.05), V(-3.02 + i * 0.05, 1.7 + R() * 0.5, 0.35), 0.03, 0.03, 0x5c5e62);
  // 길가에 세운 간판: 쇠로 만든 망치와 편자
  k.warp = k.tint = null; const sx = 3.95, sz = 3.5; beam(k, V(sx, -0.1, sz), V(sx + 0.07, 3.25, sz), 0.17, 0.17, oak, 0.05); beam(k, V(sx + 0.15, 3.0, sz), V(sx - 1.25, 3.12, sz), 0.12, 0.12, oak); beam(k, V(sx, 2.35, sz), V(sx - 0.55, 3.0, sz), 0.09, 0.09, oak, 0.06); lump(k, 0x9c9484, sx, 0.05, sz, 0.3, 0.2, 0.3, 0, 3);
  for (const q of [-0.45, -0.95]) rope(k, V(sx + q, 3.05, sz), V(sx - 0.7 + (q + 0.7) * 0.5, 2.74, sz), 0.012, 0x3b3d42); k.box(0.085, 0.95, 0.06, 0x8a6847, sx - 0.7, 2.28, sz, 0, 0, 0.09, 0.05, 1); k.box(0.52, 0.22, 0.14, 0x4b4f55, sx - 0.74, 2.68, sz, 0, 0, 0.09, 0.05, 6); k.add(new THREE.TorusGeometry(0.25, 0.045, 6, 20, PI * 1.35), 0x5b5f66, sx - 0.69, 2.12, sz + 0.05, 0, 0, -0.5, 0.05, 6);
  T.solid(sx, sz, 0.2); T.solid(-0.75, 0.75, 0.4); T.solid(-2.8, 1.75, 0.35); T.solid(-3.15, 2.55, 0.2); T.solid(-1.45, 2.55, 0.18);
}

// ---------- 여관 ----------
// 마을에서 가장 크고 화려한 집. 긴 발코니, 세 칸 창, 큰 아치문, 옆에 덧붙인 마구간
export function inn(k, h, T) {
  const R = k.R, oak = OAK[0], lime = 0xefe4cb, p0 = 0.5; k.at(h.x, h.y, h.z, h.rot);
  k.warp = v => { const up = max(0, v.y - 2.8); v.x -= up * 0.020 + 0.03 * sin(v.y * 0.7) * smooth(1, 3, v.y); v.z += up * 0.012 * sin(v.x * 0.5 + 0.4) + up * 0.01; v.y += 0.035 * sin(v.x * 0.9 + 0.6) * smooth(2, 3.5, v.y); }; dirt(k, 0);
  const F = face(k, 0, 2.6), B = face(k, PI, 2.6), Rt = face(k, R90, 2.9), L = face(k, -R90, 2.9), o = 0.25, F2 = face(k, 0, 2.6 + o), B2 = face(k, PI, 2.6 + o), R2 = face(k, R90, 2.9 + o), L2 = face(k, -R90, 2.9 + o);
  // 1층: 강돌. 큰 아치문은 왼쪽, 불 켠 넓은 창은 오른쪽
  const dr = { a: -1.3, y: p0 + 1.16, w: 1.5, h: 2.3, arch: 0.62 }, w1 = { a: 1.35, y: 1.95, w: 1.75, h: 1.05 }, w2 = { a: -0.9, y: 1.95, w: 0.75, h: 0.85 };
  k.box(5.6, p0, 5.0, 0x8b8273, 0, p0 / 2 - 0.02, 0, 0, 0, 0, 0, 3);
  wall(F, -2.9, 2.9, 0, 3.05, [dr, w1], 0.32, 0x9a9080, 3); rubble(F, -2.9, 2.9, 0, 3.0, [dr, w1], 0.42); door(F, dr, { col: 0x5d3f2b }); win(F, w1, { lit: true, T: oak, stone: true, cols: 6 }); steps(F, -1.3, 1.9, p0, 3);
  wall(Rt, -2.6, 2.6, 0, 3.05, [w2], 0.3, 0x9a9080, 3); rubble(Rt, -2.6, 2.6, 0, 3.0, [w2], 0.44); win(Rt, w2, { T: oak, stone: true }); for (const G of [B, L]) { const a = G === B ? 2.9 : 2.6; wall(G, -a, a, 0, 3.05, [], 0.3, 0x9a9080, 3); rubble(G, -a, a, 0, 3.0, [], 0.5); }
  // 2층: 빈 회벽, 세 칸이 붙은 창, 발코니로 나가는 문
  const y2 = 3.05, dd = { a: -1.75, y: 4.1, w: 0.85, h: 1.95 }, tri = [0.2, 1.0, 1.8].map(a => ({ a, y: 4.32, w: 0.66, h: 1.0 })), r1 = { a: 1.2, y: 4.3, w: 0.75, h: 0.95 }, r2 = { a: -1.4, y: 4.55, w: 0.5, h: 0.55 };
  for (let i = 0; i < 8; i++) { const a = -2.75 + i * 0.79 + (R() - 0.5) * 0.06; F.beam(a, 3.02, a, 3.02 + 0.001 + 0.2, 0.3, 0.2, 0.75, oak); }
  wall(F2, -3.15, 3.15, y2, 5.75, [dd, ...tri], 0.26, lime, 10); wall(R2, -2.85, 2.85, y2, 5.75, [r1, r2], 0.26, lime, 10); wall(B2, -3.15, 3.15, y2, 5.75, [], 0.26, lime, 10); wall(L2, -2.85, 2.85, y2, 5.75, [], 0.26, lime, 10);
  door(F2, dd, { col: 0x58706a, T: oak, hinge: 1 }); tri.forEach((q, i) => win(F2, q, { lit: i !== 1, T: oak })); win(R2, r1, { lit: true, T: oak, shut: [[-1, 0.35], [1, 0.12]] }); win(R2, r2, { T: oak });
  for (const [G, a] of [[F2, 3.15], [B2, 3.15], [R2, 2.85], [L2, 2.85]]) { G.beam(-a - 0.1, 3.12, a + 0.1, 3.10, 0.02, 0.26, 0.2, oak, -0.03); G.beam(-a - 0.1, 5.62, a + 0.1, 5.66, 0.02, 0.22, 0.18, oak, 0.03); for (const s of [-1, 1]) G.beam(s * a, 3.1, s * (a - 0.02), 5.7, 0.0, 0.26, 0.22, oak, s * 0.03); }
  R2.beam(0.1, 3.2, -0.1, 5.6, 0.01, 0.2, 0.16, oak, 0.03); R2.beam(-2.7, 3.25, -0.95 - 1.1, 5.55, 0.01, 0.16, 0.14, oak, 0.14);
  // 지붕과 박공: 앞쪽 박공에 이 마을의 태양을 새깁니다
  const run = [3.95, 3.95], rf = roof(k, { axis: 'z', L: 7.1, run, Y: 10.35, drop: 5.15, sheer: 0.55, sag: 0.24, flare: 0.62, tiles: [0x9a5138, 0x8a4631, 0xa8624a, 0x7d4a38, 0x94604a], row: 0.40, prow: 1.25, trim: oak });
  for (const [G, u] of [[F2, 0.80], [B2, -0.80]]) { const top = profile(rf, u, 'z', G, run); gable(G, top, -3.15, 3.15, 5.6, 0.22, lime, 10); if (G === B2) continue;
    G.beam(-1.85, 7.35, 1.85, 7.38, 0.02, 0.22, 0.18, oak, 0.05); G.beam(0, 8.6, 0, top(0) - 0.2, 0.02, 0.2, 0.15, oak); for (const s of [-1, 1]) { G.beam(s * 2.25, 5.75, s * 1.35, 7.3, 0.02, 0.18, 0.14, oak, s * -0.16); }
    for (const s of [-0.42, 0.42]) { const q = { a: s, y: 6.45, w: 0.56, h: 0.82 }; G.box(0.66, 0.92, 0.05, s, 6.45, 0.0, 0x241b14); win({ ...G, p: (a, y, e = 0) => G.p(a, y, e + 0.17), box: (w, hh, d, a, y, e, ...r) => G.box(w, hh, d, a, y, e + 0.19, ...r), beam: (a0, b0, a1, b1, e, ...r) => G.beam(a0, b0, a1, b1, e + 0.05, ...r) }, q, { lit: s > 0, T: oak }); }
    G.add(new THREE.CylinderGeometry(0.30, 0.33, 0.10, 18), 0, 8.1, 0.06, 0xc9962f, R90, 0, 0.03, 1); for (let i = 0; i < 12; i++) { const t = i / 12 * TAU, l = i % 2 ? 0.2 : 0.3; G.box(0.085, l, 0.06, sin(t) * (0.38 + l / 2), 8.1 + cos(t) * (0.38 + l / 2), 0.05, 0xc9962f, -t, 0.08, 1); } } // 손으로 깎은 태양
  chimney(k, 1.75, -1.3, 0.95, 0.85, 5.6, 10.9, T.smoke, 0.32);
  // 발코니: 앞을 다 두르고 오른쪽으로 꺾입니다
  const dk = 3.13, ox = 1.3; for (let i = 0; i < 24; i++) k.box(0.31, 0.07, ox + 0.08, 0x8b6a4a, -3.5 + i * 0.333, dk + R() * 0.012, 2.85 + ox / 2, 0, (R() - 0.5) * 0.012, 0, 0.2, 1); for (let i = 0; i < 9; i++) k.box(1.15, 0.07, 0.31, 0x8b6a4a, 3.15 + 0.55, dk + R() * 0.012, 2.65 - i * 0.333, 0, 0, 0, 0.2, 1);
  const pE = 2.85 + ox - 0.08, rail = (A, C) => { const out = A.x === C.x ? V(1, 0, 0) : V(0, 0, 1), l = A.distanceTo(C), n = Math.round(l / 0.21); beam(k, A.clone().setY(dk + 1.0), C.clone().setY(dk + 1.02), 0.11, 0.15, oak, -0.025, out); beam(k, A.clone().setY(dk + 0.2), C.clone().setY(dk + 0.2), 0.08, 0.08, oak, 0, out); beam(k, A.clone().setY(dk - 0.1), C.clone().setY(dk - 0.1), 0.2, 0.15, oak, -0.04, out); for (let i = 1; i < n; i++) { const q = A.clone().lerp(C, i / n); k.box(out.x ? 0.035 : 0.12 + R() * 0.03, 0.8, out.x ? 0.12 + R() * 0.03 : 0.035, 0x7d5d40, q.x, dk + 0.6, q.z, 0, 0, (R() - 0.5) * 0.04 * (out.x ? 0 : 1), 0.2, 1); } };
  rail(V(-3.5, 0, pE), V(4.2, 0, pE)); rail(V(4.2, 0, pE), V(4.2, 0, -0.25)); rail(V(-3.5, 0, pE), V(-3.5, 0, 2.9)); for (const [x, z, y] of [[-3.5, pE, 1.2], [-0.15, pE, 1.2], [4.2, pE, 1.2], [4.2, -0.25, 1.2]]) beam(k, V(x, dk - 0.1, z), V(x, dk + y, z), 0.15, 0.15, oak);
  for (const [x, z] of [[-3.4, pE - 0.05], [0.25, pE - 0.05], [4.1, pE - 0.05], [4.1, -0.2]]) { const base = -0.05; beam(k, V(x + (R() - 0.5) * 0.08, base, z), V(x, dk - 0.1, z), 0.24, 0.24, oak, (R() - 0.5) * 0.12); lump(k, 0x9c9484, x, 0.05, z, 0.34, 0.22, 0.34, 0, 3); for (const s of [-1, 1]) if (x + s * 0.6 > -3.5 && x + s * 0.6 < 4.2) beam(k, V(x, dk - 0.95, z), V(x + s * 0.72, dk - 0.15, z), 0.13, 0.13, oak, s * 0.1); T.solid(x, z, 0.2); }
  // 난간에 널어 말리는 이불
  for (const [x, w, c, d] of [[2.6, 1.05, [0x9a3f33, 0xe4d6b8], 0.95], [1.35, 0.7, [0xd9cfb8, 0xd0c4a8], 0.7]]) for (let i = 0; i < 7; i++) rf.skin(1, 1, 8, (a, b, t) => { const q = t + 0.5, over = smooth(0, 0.16, q); return V(x + (i - 3) * w / 7 + a * w / 7, dk + 1.11 - q * d + 0.03 * sin(q * 3), pE - 0.1 + over * 0.2 + 0.025 * sin(i * 1.3 + q * 4) * q + b * 0.03); }, c[i % 3 ? 0 : 1], 0.03, 5);
  // 마구간: 나중에 덧붙여서 지붕색과 벽이 다릅니다
  const lw = 2.0, LX = -2.9 - lw, Lf = face(k, 0, 1.7), Ls = face(k, -R90, 2.9 + lw), sd = { a: -3.95, y: 1.1, w: 1.15, h: 2.0 };
  wall(Lf, LX, -2.9, 0, 2.35, [sd], 0.14, 0x8a7558, 1); for (const a of [LX + 0.12, LX + 0.4, -3.12]) { if (abs(a - sd.a) > 0.6) Lf.box(0.26, 2.3, 0.05, a, 1.15, 0.02, 0x86694a, (R() - 0.5) * 0.02, 0.2, 1); } door(Lf, sd, { col: 0x7b5c3f, T: OAK[2], split: true });
  rubble(Ls, -1.7, 2.3, 0, 1.0, [], 0.42); wall(Ls, -1.7, 2.3, 0, 2.0, [], 0.14, 0x8a7558, 1); for (let i = 0; i < 16; i++) Ls.box(0.235, 1.15 + R() * 0.08, 0.05, -1.58 + i * 0.25, 1.5, 0.03, 0x86694a, (R() - 0.5) * 0.02, 0.22, 1);
  const lean = (u, v) => V(lerp(-2.8, LX - 0.45, v), 3.02 - v * 1.12 - 0.07 * sin(v * PI) - 0.06 * sin((u + 1) * R90), u * 2.35 - 0.25); rf.skin(10, 1, 5, (x, y, z) => lean(x * 2, z + 0.5).add(V(0, -0.05 + y * 0.09, 0)), 0x4a3626, 0.05, 1);
  for (let i = 0; i < 7; i++) { let z = -2.4; while (z < 2.35) { const w = 0.26 + 0.3 * R(), u = (z + w / 2) / 2.35; z += w; if (u > 1.02) break; const P = lean(u, (i + 0.55) / 7); k.box(0.52, 0.045, w * 0.95, pick(k, [0x8c8573, 0x9c937d, 0x7c7868, 0x6d7050]), P.x, P.y + 0.05 + R() * 0.02, P.z, 0, 0, 0.44 - 0.09, 0.18, 4); } }
  for (let i = 0; i < 26; i++) { const a = R() * TAU, r = 0.4 * Math.sqrt(R()); k.box(0.02, 0.02, 0.4 + R() * 0.3, pick(k, [0xd9b65f, 0xb98f43]), -3.2 + cos(a) * r, 0.05 + R() * 0.12, 2.15 + sin(a) * r * 0.6, (R() - 0.5) * 0.5, R() * 3, 0, 0.15, 5); } // 문 앞에 흘린 짚
  // 간판: 해를 실은 배
  k.warp = k.tint = null; const bx = 4.75, bz = pE - 0.05; beam(k, V(4.1, dk + 0.75, bz), V(5.5, dk + 0.8, bz), 0.13, 0.13, oak); beam(k, V(4.15, dk + 0.1, bz), V(4.7, dk + 0.72, bz), 0.09, 0.09, oak, 0.07); for (const q of [-0.38, 0.38]) rope(k, V(bx + 0.1 + q, dk + 0.76, bz), V(bx + 0.1 + q * 1.1, dk + 0.02, bz), 0.013, 0x3b3d42);
  const hull = new THREE.Shape(); hull.moveTo(-0.62, 0.12); hull.quadraticCurveTo(-0.4, -0.22, 0, -0.24); hull.quadraticCurveTo(0.4, -0.22, 0.62, 0.12); hull.quadraticCurveTo(0, -0.06, -0.62, 0.12); k.add(new THREE.ExtrudeGeometry(hull, { depth: 0.09, bevelEnabled: false }), 0x7a5234, bx + 0.1, dk - 0.1, bz - 0.045, 0, 0, 0, 0.03, 1); k.add(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 20), 0xc9962f, bx + 0.1, dk + 0.12, bz, R90, 0, 0, 0.03, 1);
  T.lantern(k, 0.25, 1.95, pE + 0.22); beam(k, V(0.25, 2.5, pE), V(0.25, 2.52, pE + 0.3), 0.06, 0.06, oak, 0, V(1, 0, 0)); T.barrel(k, 2.35, 3.3, 0); T.barrel(k, 3.05, 3.12, 0); k.box(1.7, 0.07, 0.34, 0x8b6a4a, 1.1, 0.46, 3.0, 0, 0, 0.01, 0.1, 1); for (const s of [-1, 1]) k.box(0.1, 0.44, 0.3, oak, 1.1 + s * 0.62, 0.22, 3.0, 0, 0, s * 0.06, 0.1, 1); T.solid(2.35, 3.3, 0.35); T.solid(3.05, 3.12, 0.35); T.solid(0.8, 3.0, 0.3); T.solid(1.5, 3.0, 0.3);
}

// ---------- 빵집 ----------
// 작고 뾰족한 집. 벽 밖으로 불룩 나온 화덕과 굽은 굴뚝, 들창을 올려 만든 가게 앞
export function bakery(k, h, T) {
  const R = k.R, oak = OAK[2], lime = 0xf0e3c6, p0 = 0.34; k.at(h.x, h.y, h.z, h.rot);
  k.warp = v => { const up = max(0, v.y - 1.2); v.x += up * 0.030 * smooth(0, 3, up) + 0.035 * sin(v.y * 0.9) * smooth(1, 3, v.y); v.z += up * 0.010; v.y -= 0.06 * smooth(1.5, 3, v.y) * smooth(0, -2.7, v.x); }; dirt(k, 0);
  const F = face(k, 0, 2.5), B = face(k, PI, 2.5), Rt = face(k, R90, 2.7), L = face(k, -R90, 2.7), top0 = 3.1;
  const dr = { a: 1.45, y: p0 + 1.06, w: 1.0, h: 2.1, arch: 0.46 }, ht = { a: -0.95, y: 1.92, w: 2.0, h: 1.1 }, lw = { a: 0.5, y: 1.95, w: 0.6, h: 0.7 };
  k.box(5.1, p0, 4.7, 0x8b8273, 0, p0 / 2 - 0.02, 0, 0, 0, 0, 0, 3);
  wall(F, -2.7, 2.7, 0, top0, [dr, ht], 0.28, lime, 10); rubble(F, -2.7, 2.7, 0, 1.2, [dr, ht], 0.38); door(F, dr, { col: 0x7c4f33 }); steps(F, 1.45, 1.2, p0, 2);
  for (const [G, a, q] of [[Rt, 2.5, []], [L, 2.5, [lw]], [B, 2.7, []]]) { wall(G, -a, a, 0, G === B ? top0 : 2.74, q, 0.28, lime, 10); rubble(G, -a, a, 0, 1.15 + R() * 0.2, [], 0.40); } win(L, lw, { lit: true, T: oak, shut: [[-1, 0.2]] });
  // 벽에는 뼈대를 모서리와 처마에만 씁니다
  for (const s of [-1, 1]) for (const G of [F, B]) G.beam(s * 2.66, 1.1, s * 2.64, top0, 0.0, 0.24, 0.22, oak, s * 0.03);
  const run = [3.35, 3.35], rf = roof(k, { axis: 'z', L: 6.5, run, Y: 7.35, drop: 4.75, sheer: 0.38, sag: 0.26, flare: 0.66, tiles: [0xb08a52, 0x9c7a4a, 0xbd9a62, 0x8d7048, 0xa98c60], row: 0.36, prow: 0.8, trim: oak });
  for (const [G, u] of [[F, 0.77], [B, -0.77]]) { const top = profile(rf, u, 'z', G, run); gable(G, top, -2.7, 2.7, 2.95, 0.22, lime, 10); if (G === B) continue; G.beam(-2.8, 3.1, 2.8, 3.12, 0.03, 0.25, 0.2, oak, 0.05); G.beam(-0.95, 5.2, 0.95, 5.22, 0.02, 0.18, 0.15, oak, 0.05);
    const q = { a: 0.1, y: 4.2, w: 0.72, h: 0.8 }; win({ ...G, p: (a, y, e = 0) => G.p(a, y, e + 0.17), box: (w, hh, d, a, y, e, ...r) => G.box(w, hh, d, a, y, e + 0.19, ...r), beam: (a0, b0, a1, b1, e, ...r) => G.beam(a0, b0, a1, b1, e + 0.05, ...r) }, q, { lit: true, T: oak, shut: [[1, 0.6]] }); }
  // 가게 창: 안쪽에 빵 선반, 앞에 받침대, 들창은 막대로 받쳐 차양이 됩니다
  F.box(2.3, 1.4, 0.05, -0.95, 1.95, -0.95, 0x8a6a45, 0, 0, 1); for (const s of [-1, 1]) F.box(0.05, 1.4, 0.75, -0.95 + s * 1.12, 1.95, -0.6, 0x7a5c3c, 0, 0, 1); F.box(2.3, 0.05, 0.75, -0.95, 1.36, -0.6, 0x8a6a45, 0, 0, 1); F.box(2.3, 0.05, 0.75, -0.95, 2.58, -0.6, 0x4a3626, 0, 0, 1); F.box(2.2, 0.05, 0.28, -0.95, 1.98, -0.8, 0x7d5d40, 0.01, 0.1, 1);
  const loaf = (a, y, e, t) => { const c = pick(k, [0xb9772f, 0xa7642a, 0xc98d43]), q = F.p(a, y, e); if (t === 0) lump(k, c, q.x, q.y + 0.075, q.z, 0.16, 0.10, 0.14, R() * 3); else if (t === 1) lump(k, c, q.x, q.y + 0.06, q.z, 0.10, 0.07, 0.27, (R() - 0.5) * 0.5); else for (const s of [0, 1, 2]) lump(k, c, q.x + (s - 1) * 0.11, q.y + 0.055, q.z + (s % 2) * 0.08, 0.075, 0.065, 0.075, s); };
  [-1.75, -1.4, -0.95, -0.55, -0.2].forEach((a, i) => loaf(a, 2.0, -0.8, i % 2 ? 0 : 1)); [-1.6, -1.1, -0.7].forEach((a, i) => loaf(a, 1.39, -0.5, i));
  F.beam(-2.15, 1.34, 0.25, 1.32, 0.28, 0.08, 0.72, 0x9a7650, -0.015); for (const s of [-1, 1]) F.beam(-0.95 + s * 0.9, 0.72, -0.95 + s * 0.9, 1.28, 0.2, 0.1, 0.1, oak); [[-1.8, 0], [-1.3, 1], [-1.05, 1], [-0.35, 2], [0.0, 0]].forEach(([a, t]) => loaf(a, 1.37, 0.32 + R() * 0.06, t)); F.box(0.62, 0.04, 0.42, -0.35, 1.375, 0.32, 0x7d5d40, 0, 0.1, 1);
  for (const s of [-1, 1]) F.beam(-0.95 + s * 1.05, 1.3, -0.95 + s * 1.05, 2.52, 0.0, 0.11, 0.2, oak); F.beam(-2.2, 2.58, 0.3, 2.56, 0.03, 0.2, 0.26, oak, 0.03);
  for (let i = 0; i < 8; i++) { const a = -2.0 + i * 0.3, q = F.p(a, 2.64, 0.58); k.box(0.285, 0.04, 1.08 + R() * 0.07, 0x58706a, q.x, q.y + R() * 0.01, q.z, -0.12, 0, 0, 0.18, 1); } for (const e of [0.25, 0.9]) F.beam(-2.15, 2.66 + e * 0.07, 0.25, 2.66 + e * 0.07, e, 0.07, 0.05, 0x46382b); for (const a of [-1.95, 0.08]) beam(k, F.p(a, 1.36, 0.55), F.p(a, 2.66, 0.98), 0.05, 0.05, 0x8c6b48);
  // 화덕: 돌 받침 위의 흙 돔, 입구에는 쇠문
  const cx = 3.0, cz = -0.35, clay = 0xc3946a; for (let i = 0; i < 4; i++) for (let j = 0; j < 15; j++) { const t = -PI * 0.62 + (j + (i % 2) * 0.5) / 15 * PI * 1.24 + R90, r = 1.36 - i * 0.02; lump(k, pick(k, RIVER_STONE), cx + sin(t) * r * 0.95, 0.1 + i * 0.25, cz + cos(t) * r, 0.25, 0.15, 0.16, t, 3, 0.15); } k.add(new THREE.CylinderGeometry(1.3, 1.34, 1.0, 22), 0x8b8273, cx, 0.48, cz, 0, 0, 0, 0.02, 3);
  { const g = new THREE.SphereGeometry(1, 30, 16, 0, TAU, 0, R90), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + 0.035 * sin(x * 4 + z * 3) + 0.02 * sin(z * 7 + y * 5); p.setXYZ(i, x * 1.30 * q, y * 1.22 * q, z * 1.34 * q); } g.computeVertexNormals(); k.add(g, clay, cx, 0.96, cz, 0, 0, 0, 0, 10); }
  const O = face(k, 0, 1.12, cx + 0.15, cz); O.box(0.72, 0.6, 0.35, 0, 1.28, 0.02, 0x7c7263, 0, 0, 3); O.box(0.46, 0.4, 0.05, 0, 1.24, 0.175, 0x14100d, 0, 0, 3); O.box(0.38, 0.06, 0.03, 0, 1.08, 0.20, 0xff8a34, 0, 0, 7); { const q = O.p(0.42, 1.24, 0.40); k.box(0.035, 0.42, 0.44, 0x2b2c30, q.x, q.y, q.z, 0, 0.30, 0, 0, 6); } for (let i = 0; i < 7; i++) { const t = PI - (i + 0.5) / 7 * PI, q = O.p(cos(t) * 0.36, 1.38 + sin(t) * 0.3, 0.12); k.add(STONES[i % 5].clone().scale(0.13, 0.09, 0.2), pick(k, RIVER_STONE), q.x, q.y, q.z, 0, 0, t, 0.12, 3); }
  T.lamps.push((q => ({ x: q.x, y: q.y, z: q.z, power: 4 }))(O.p(0, 1.35, 0.6).applyMatrix4(k.base)));
  rf.skin(8, 1, 16, (x, y, z) => { const t = z + 0.5, a = x * TAU, r = lerp(0.36, 0.23, t) * (1 + 0.05 * sin(t * 14)) * (y > 0 ? 1 : 0.6); return V(3.72 + 0.30 * sin(t * 2.6) + cos(a) * r, 1.7 + t * 4.3, cz - 0.25 + 0.12 * sin(t * 4) + sin(a) * r); }, clay, 0.02, 10); // 굽은 흙 굴뚝
  k.add(new THREE.ConeGeometry(0.42, 0.28, 9, 1), 0x7d5a42, 3.94, 6.42, cz - 0.33, 0, 0, 0.06, 0.05, 4); for (const s of [0, 2.1, 4.2]) k.box(0.05, 0.4, 0.05, 0x55483b, 3.92 + cos(s) * 0.22, 6.14, cz - 0.33 + sin(s) * 0.22); T.smoke.push(V(3.94, 6.7, cz - 0.33).applyMatrix4(k.base));
  // 화덕 옆 장작과 빵 삽, 왼쪽 처마 밑 장작더미
  for (let r = 0; r < 6; r++) for (let i = 0; i < 12 - (r > 4 ? 5 : 0); i++) k.add(new THREE.CylinderGeometry(0.085 + R() * 0.025, 0.09, 0.5 + R() * 0.1, 7).rotateZ(R90), pick(k, [0x8a6d4e, 0xa07f58, 0x6f5740]), -3.02, 0.12 + r * 0.165, -2.2 + i * 0.19 + (r % 2) * 0.09, 0, (R() - 0.5) * 0.1, 0, 0.18, 1);
  beam(k, V(4.15, 0.02, 0.95), V(3.75, 2.15, 0.62), 0.045, 0.045, 0xa58459, 0.02); k.box(0.34, 0.5, 0.03, 0xb08d60, 3.70, 2.36, 0.58, -0.15, 0, 0.18, 0.05, 1);
  // 밀가루 자루 셋: 하나는 기대어 있습니다
  for (const [x, z, y, rz] of [[2.45, 3.0, 0.3, 0], [2.95, 2.85, 0.3, 0.05], [2.72, 3.42, 0.24, 1.2]]) { k.add(new THREE.SphereGeometry(1, 14, 10).scale(0.25, 0.36, 0.21), 0xe6d8b4, x, y, z, 0, 0.3, rz, 0.06, 5); if (!rz || rz < 0.5) { k.add(new THREE.ConeGeometry(0.13, 0.2, 8, 1, true).rotateX(PI), 0xd8cba9, x, y + 0.42, z, 0, 0, rz, 0.05, 5); k.add(new THREE.TorusGeometry(0.075, 0.016, 5, 12), 0x8f7446, x, y + 0.35, z, R90, 0, 0, 0.05, 5); } }
  // 간판: 프레첼
  k.warp = k.tint = null; const sy = 3.62, sz = 3.35, px = 1.45; beam(k, V(px + 0.1, 3.95, 2.4), V(px + 0.1, 4.0, 3.65), 0.12, 0.12, oak, 0, V(1, 0, 0)); rope(k, V(px + 0.1, 3.95, sz - 0.2), V(px + 0.1, 3.72, sz - 0.2), 0.013, 0x3b3d42); rope(k, V(px + 0.1, 3.95, sz + 0.2), V(px + 0.1, 3.72, sz + 0.2), 0.013, 0x3b3d42);
  const pts = []; for (let t = -4; t <= 4.001; t += 0.4) pts.push(V((3.3 - 0.4 * t * t) * sin(t) * 0.1, (2.5 - 0.3 * t * t) * cos(t) * 0.1, 0.04 * sin(t * 2.2))); tube(k, pts, 0.062, 0xa9662b, place(px + 0.1, sy - 0.1, sz, R90 * 0.62), 0, 70);
  T.solid(2.6, 3.1, 0.55);
}
export const BUILD = { smithy, inn, bakery };
export { V, R90, OAK, LIME, RIVER_STONE, STONES, PEBBLES, pick, lump, beam, face, wall, rubble, win, door, steps, roof, gable, profile, chimney, rope, dirt };
