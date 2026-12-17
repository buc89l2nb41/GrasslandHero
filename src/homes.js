// 나머지 집 열여섯 채. 집마다 주인과 쓰임새를 먼저 정하고(함수 위의 설명), houses.js의 도구로 짓습니다.
// 규칙: 처지고 휘는 데는 이유가 있을 것, 빈 벽을 남길 것, 물건은 그 집 주인이 쓰는 것만, 눈에 띄는 것은 한 집에 한두 개
import * as THREE from 'three';
import { PI, TAU, sin, cos, min, max, abs, lerp, smooth } from './world.js';
import { ashlar, surround, pier, slab, block, DRESSED, PALE } from './masonry.js';
import { V, R90, OAK, LIME, RIVER_STONE, STONES, PEBBLES, pick, lump, beam, face, wall, rubble, win, door, steps, roof, gable, profile, chimney, rope, dirt } from './houses.js';

const SLATE = [0x655f57, 0x706a60, 0x59544e, 0x7a6e5f], RED = [0x9a5138, 0x8a4631, 0xa8624a, 0x7d4a38], STRAW = [0xb59a5c, 0xa58a50, 0xc2a86c, 0x947c4a], GREY = [0x8c8573, 0x9c937d, 0x7c7868, 0x857a66], TURF = [0x6a7a3c, 0x5c6c36, 0x7b8646, 0x6f6a3c], UMBER = [0x7d5f45, 0x8c6c4e, 0x6d523d, 0x937657];
const W = (a, y, w, h, arch) => ({ a, y, w, h, arch }), IRON = 0x3b3d42, WOOD = 0x8b6a4a;
const post = (k, x, z, y0, y1, w, col = OAK[1], bow = 0) => beam(k, V(x, y0, z), V(x + (k.R() - 0.5) * 0.06, y1, z), w, w, col, bow);
const foot = (k, x, z, s = 0.3) => lump(k, 0x9c9484, x, 0.05, z, s, 0.2, s, 0, 3);
// 집의 한 부분을 옆으로 옮겨 짓습니다
const sub = (k, x, z, rot, fn) => { const b = k.base.clone(); k.base.multiply(new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z)); fn(); k.base.copy(b); };
// 집마다 다른 기울기: 위로 갈수록 ax, az만큼 밀리고, 한쪽(side) 바닥이 drop만큼 내려앉습니다
const lean = (k, ax, az, side = 0, drop = 0.06) => { k.warp = v => { const u = max(0, v.y - 1); v.x += u * ax + 0.03 * sin(v.y * 0.8 + 1) * smooth(1, 3, v.y); v.z += u * az; if (side) v.y -= drop * smooth(1, 2.6, v.y) * smooth(-0.5, 2.6, v.x * side); }; };
const start = (k, h) => { k.at(h.x, h.y, h.z, h.rot); k.lite = true; dirt(k, 0); };
const lampAt = (k, T, p, power, fire) => { const q = p.clone().applyMatrix4(k.base); T.lamps.push({ x: q.x, y: q.y, z: q.z, power, ...(fire ? { fire } : {}) }); };
const smokeAt = (k, T, x, y, z) => T.smoke.push(V(x, y, z).applyMatrix4(k.base));

// 세로 널을 이어 붙인 벽. top은 높이 또는 자리마다의 높이 함수
function boards(F, a0, a1, y0, top, holes, col) {
  const R = F.k.R, T = typeof top === 'function' ? top : () => top; let x = a0;
  while (x < a1 - 0.03) {
    let w = 0.19 + 0.15 * R(); if (x + w > a1 - 0.1) w = a1 - x; const c = x + w / 2, t = min(T(x + 0.02), T(x + w - 0.02)) - 0.12; x += w; let y = y0 - 0.06 * R();
    const cut = holes.filter(h => abs(h.a - c) < (h.w + w) / 2 - 0.02).map(h => [h.y - h.h / 2, h.y + h.h / 2]).sort((a, b) => a[0] - b[0]);
    if (F.k.aged) { // 물가 집: 아래 끝이 삭아 들쭉날쭉하고, 몇 장은 썩은 아래쪽만 잘라 새 널로 이었습니다
      const k = F.k, ragged = (h, hi) => { const g = new THREE.BoxGeometry(w * 0.955, 1, 0.05, 5, Math.max(1, Math.ceil(h / 0.6)), 1), p = g.attributes.position, s = R() * 9, d = 0.03 + 0.10 * R() ** 2; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + 0.5, e = hi(u), cut = v < 0.01 ? d * (0.5 + 0.3 * sin(u * 47 + s) + 0.3 * sin(u * 113 + s * 2)) : 0; p.setY(i, y + cut + v * (e - y - cut)); } g.computeVertexNormals(); return g; };
      const end = cut.length ? min(cut[0][0], t) : t;
      if (end - y > 1 && R() < 0.09) { const h = 0.35 + R() * 0.75; k.fresh = true; F.box(w * 0.94, h - 0.012, 0.05, c, y + h / 2, 0.034, pick(k, [0xc09a68, 0xb48c5a]), (R() - 0.5) * 0.012, 0.08, 1); k.fresh = false; y += h; }
      else if (end - y > 0.3) { const slope = end === t && T(a0) !== T((a0 + a1) / 2); F.add(ragged(end - y, u => slope ? max(y + 0.1, T(c + u) - 0.07) : end), c, 0, 0.015 + R() * 0.018, col, 0, 0, 0.22, 1); y = cut.length && end < t ? cut[0][1] : end; if (end === t) continue; }
    }
    for (const [b, e] of [...cut, [t, t]]) { const q = min(b, t); if (q === t && T(a0) !== T((a0 + a1) / 2) && q - y > -0.3) { // 박공에 닿는 널은 지붕선을 따라 비스듬히 자릅니다
      const g = new THREE.BoxGeometry(w * 0.955, 1, 0.05, 1, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, y + (p.getY(i) + 0.5) * max(0.02, T(c + p.getX(i)) - 0.07 - y)); F.add(g, c, 0, 0.015 + R() * 0.018, col, 0, 0, 0.22, 1);
    } else if (q - y > 0.05) F.box(w * 0.955, q - y, 0.05, c, (q + y) / 2, 0.015 + R() * 0.018, col, (R() - 0.5) * 0.008, 0.22, 1); y = max(y, e); }
  }
}
const up = (G, e) => ({ ...G, p: (a, y, q = 0) => G.p(a, y, q + e), box: (w, h, d, a, y, q, ...r) => G.box(w, h, d, a, y, q + e + 0.02, ...r), beam: (a0, b0, a1, b1, q, ...r) => G.beam(a0, b0, a1, b1, q + 0.05, ...r) });
const attic = (G, q, o) => { G.box(q.w + 0.1, q.h + 0.1, 0.05, q.a, q.y, 0, 0x241b14); win(up(G, 0.17), q, o); };
const faces = (k, w, d) => ({ F: face(k, 0, d / 2), B: face(k, PI, d / 2), R: face(k, R90, w / 2), L: face(k, -R90, w / 2) });
// 네 벽과 지붕. 벽 높이는 처진 지붕에 맞춰 저절로 정해집니다. clad: 널을 댄 면, stone: 강돌을 쌓은 높이
function cottage(k, o) {
  const { w, d, y0 = 0, stone = 1.1, axis, L, over = [0.7, 0.7], holes = {}, col = LIME, clad = '', board = 0x7d6549, T = OAK[0], size = 0.42, dressed = false } = o;
  const half = (axis === 'x' ? d : w) / 2, long = (axis === 'x' ? w : d) / 2, run = [half + over[0], half + over[1]], U = long / (L / 2), rf = roof(k, { trim: T, row: 0.40, ...o.roof, axis, L, run }), G = faces(k, w, d);
  const eave = s => { let m = 99; for (let i = -4; i <= 4; i++) m = min(m, rf.at3(i / 4 * U, half / (s > 0 ? run[0] : run[1]), s).y); return m - 0.17; };
  const ends = axis === 'x' ? { R: 1, L: -1 } : { F: 1, B: -1 }, sides = axis === 'x' ? { F: 1, B: -1 } : { R: 1, L: -1 }, yg = min(eave(1), eave(-1)) - 0.05;
  for (const n of 'FBRL') {
    const g = G[n], l = ('FB'.includes(n) ? w : d) / 2, hs = holes[n] || [], end = n in ends, top = end ? yg : eave(sides[n]), full = stone >= top - 0.25, sh = full ? top : stone, pl = clad.includes(n), tp = end ? profile(rf, ends[n] * U, axis, g, run) : null;
    wall(g, -l, l, y0, top, hs, 0.26, pl ? 0x4a3a2c : full ? 0x8f8677 : col, pl ? 1 : full ? 3 : 10); if (stone > 0) (dressed ? ashlar(g, -l, l, y0, sh, hs) : rubble(g, -l, l, y0, sh, hs, size));
    if (end) gable(g, tp, -l, l, yg, 0.22, pl ? 0x4a3a2c : col, pl ? 1 : 10); if (pl) boards(g, -l, l, max(y0, stone > 0 ? sh : y0), tp ?? top + 0.1, hs, board); g.top = tp ?? (() => top);
  }
  return { ...G, rf, yg, eave };
}
// 네 모서리 기둥과 처마 들보만 두는 뼈대
const corners = (G, w, d, y0, y1, T) => { for (const s of [-1, 1]) for (const g of [G.F, G.B]) g.beam(s * (w / 2 - 0.03), y0, s * (w / 2 - 0.05), y1, 0.0, 0.23, 0.2, T, s * 0.03); };
const box4 = (k, w, d, y0, y1, holes, size = 0.42, dressed = false) => { const G = faces(k, w, d); for (const n of 'FBRL') { const l = ('FB'.includes(n) ? w : d) / 2, hs = holes[n] || []; wall(G[n], -l, l, y0, y1, hs, 0.28, dressed ? 0x9b917f : 0x8f8677, dressed ? DRESSED : 3); if (dressed) ashlar(G[n], -l, l, y0, y1, hs, { row: size, len: size * 1.9 }); else rubble(G[n], -l, l, y0, y1, hs, size); } return G; };
// 뾰족 지붕: sides 4면 네모, 많으면 둥근 탑
function spire(k, x, y, z, r, h, tiles, sides, row = 0.36) {
  const R = k.R, n = Math.round(h / row), tn = Math.tan(PI / sides), tilt = -Math.atan(r / h), sl = Math.hypot(r, h) / n;
  k.add(new THREE.ConeGeometry(r / cos(PI / sides) - 0.03, h, sides).rotateY(PI / sides), 0x4a3626, x, y + h / 2, z, 0, 0, 0, 0, 1);
  for (let i = 0; i < n; i++) { const t = (i + 0.35) / n, q = r * (1 - t), hw = q * tn, m = max(1, Math.round(hw * 2 / 0.32)); for (let s = 0; s < sides; s++) for (let j = 0; j < m; j++) { const f = s / sides * TAU, F = face(k, f, q + 0.03 + R() * 0.02, x, z); F.add(new THREE.BoxGeometry(hw * 2 / m * 0.97 + 0.02, sl * 1.35, 0.045), ((j + 0.5) / m * 2 - 1) * hw, y + t * h, 0, pick(k, tiles), tilt + 0.07, (R() - 0.5) * 0.05, 0.16, 4); } }
}
// 배: up이면 바로, 아니면 뒤집어서
const hull = (k, rf, x, y, z, len, bw, dep, flip, col, axis = 'x') => rf.skin(18, 1, 10, (a, b, c) => { const t = a * 2, g = c * PI, q = 1 + b * 0.09, wd = bw * Math.sqrt(max(0.01, 1 - abs(t) ** 2.6)), u = sin(g) * wd * q, v = -(max(0, cos(g)) ** 0.8) * dep * q * (1 - 0.25 * t * t) + 0.22 * t * t; return axis === 'x' ? V(x + t * len / 2, y + v * flip, z + u) : V(x + u, y + v * flip, z + t * len / 2); }, col, 0.04, 1);
const sheet = (k, rf, x, z, yt, w, len, col, ph = 0) => rf.skin(5, 1, 8, (a, b, c) => { const t = c + 0.5; return V(x + a * w * (1 - 0.06 * t), yt - t * len, z + 0.09 * sin(t * 2.6 + ph) * t + 0.05 * sin(a * 7 + ph) * t + b * 0.025); }, col, 0.03, 5);
const sack = (k, x, z, y = 0.3, rz = 0) => { k.add(new THREE.SphereGeometry(1, 12, 8).scale(0.25, 0.36, 0.21), 0xe0d2ae, x, y, z, 0, k.R() * 3, rz, 0.08, 5); if (!rz) k.add(new THREE.ConeGeometry(0.12, 0.18, 8, 1, true).rotateX(PI), 0xd8cba9, x, y + 0.39, z, 0, 0, 0, 0.05, 5); };
const log = (k, x, y, z, r, len, ry = 0, col = 0x86694b) => k.add(new THREE.CylinderGeometry(r, r * 1.08, len, 10).rotateZ(R90), col, x, y, z, 0, ry, 0, 0.15, 1);
const hay = (k, x, z, r, h, n = 90) => { const R = k.R; k.add(new THREE.SphereGeometry(1, 14, 8).scale(r * 0.85, h * 0.85, r * 0.7), 0xb08c42, x, 0.05, z, 0, 0, 0, 0.05, 5); for (let i = 0; i < n; i++) { const a = R() * TAU, t = R(), q = r * (0.35 + 0.6 * t); k.box(0.025, 0.02, 0.35 + R() * 0.3, pick(k, [0xd9b65f, 0xb98f43, 0xe6c877]), x + cos(a) * q, 0.06 + h * 0.9 * Math.sqrt(1 - t * t * 0.95), z + sin(a) * q * 0.8, (R() - 0.5) * 0.9, R() * 3, 0, 0.12, 5); } };
const ladder = (k, A, B, w = 0.45) => { const o = V(w / 2, 0, 0); for (const s of [-1, 1]) beam(k, A.clone().addScaledVector(o, s), B.clone().addScaledVector(o, s * 0.85), 0.07, 0.06, WOOD); const n = Math.round(A.distanceTo(B) / 0.33); for (let i = 1; i < n; i++) { const p = A.clone().lerp(B, i / n); k.box(w, 0.045, 0.05, WOOD, p.x, p.y, p.z, 0, 0, (k.R() - 0.5) * 0.06, 0.2, 1); } };

// 다리지기: 강이 불으면 종을 쳐서 알리는 사람. 물이 닿지 않게 높이 올린 돌탑과 망보는 다락
function keeper(k, h, T) {
  start(k, h); lean(k, -0.012, 0.006); const oak = OAK[1], dr = W(-0.9, 1.45, 1.0, 2.1, 0.45), G = box4(k, 4.7, 4.7, 0, 5.2, { F: [dr, W(1.1, 3.6, 0.5, 0.9)], R: [W(0.3, 3.2, 0.5, 0.9)], L: [W(-0.2, 3.7, 0.5, 0.9)] }, 0.46);
  door(G.F, dr, { col: 0x56685f }); steps(G.F, -0.9, 1.3, 0.4, 2); win(G.F, W(1.1, 3.6, 0.5, 0.9), { lit: true, T: oak, stone: true }); win(G.R, W(0.3, 3.2, 0.5, 0.9), { T: oak, stone: true }); win(G.L, W(-0.2, 3.7, 0.5, 0.9), { T: oak, stone: true });
  k.box(5.3, 0.16, 5.3, oak, 0, 5.2, 0, 0, 0, 0, 0.05, 1); for (const f of [0, PI, R90, -R90]) { const g = face(k, f, 2.35); for (const a of [-2.1, -0.7, 0.7, 2.1]) g.beam(a, 4.45, a, 5.15, 0.2, 0.15, 0.4, oak, 0.05); }
  const look = [-1.45, 0, 1.45].map(a => W(a, 6.75, 0.95, 0.85)), one = [W(-0.8, 6.75, 0.95, 0.85), W(0.8, 6.75, 0.95, 0.85)];
  const C = cottage(k, { w: 5.3, d: 5.3, y0: 5.2, stone: 0, axis: 'z', L: 6.8, over: [0.65, 0.65], clad: 'FBRL', board: 0x7a6650, T: oak, holes: { F: look, R: one, L: one }, roof: { Y: 11.2, drop: 4.1, sheer: 0.5, sag: 0.2, tiles: SLATE, prow: 1.1 } });
  look.forEach((q, i) => win(C.F, q, { lit: i === 1, T: oak })); one.forEach(q => { win(C.R, q, { T: oak }); win(C.L, q, { T: oak }); }); corners(C, 5.3, 5.3, 5.2, C.yg, oak);
  // 박공 앞에 매단 물 종
  beam(k, V(0, 9.5, 2.5), V(0, 9.6, 3.75), 0.16, 0.16, oak, 0, V(1, 0, 0)); beam(k, V(0, 8.7, 2.7), V(0, 9.45, 3.3), 0.1, 0.1, oak, 0, V(1, 0, 0)); k.add(new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.24, -0.08], [0.27, -0.3], [0.38, -0.46], [0, -0.44]].map(p => new THREE.Vector2(...p)).reverse(), 16), 0xa9853c, 0, 9.35, 3.45, 0, 0, 0, 0.03, 6); rope(k, V(0, 8.9, 3.45), V(0.1, 5.6, 3.2));
  k.warp = k.tint = null; post(k, 2.75, 3.3, -0.1, 1.5, 0.2); foot(k, 2.75, 3.3); beam(k, V(2.75, 0.7, 3.45), V(3.6, 4.2, 3.45), 0.12, 0.12, 0xb9ac92); for (const t of [0.35, 0.55, 0.75]) beam(k, V(2.75 + 0.85 * t, 0.7 + 3.5 * t, 3.45), V(2.75 + 0.85 * (t + 0.08), 0.7 + 3.5 * (t + 0.08), 3.45), 0.14, 0.14, 0x9a4034); // 올려 둔 통행 막대
  beam(k, V(-2.0, 2.75, 2.35), V(-2.0, 2.8, 3.05), 0.08, 0.08, oak, 0, V(1, 0, 0)); T.lantern(k, -2.0, 2.28, 2.95); T.solid(2.75, 3.3, 0.2);
}

// 어부: 못 쓰게 된 배를 뒤집어 현관 지붕으로 얹고, 바깥에서 그물을 말립니다
function fisher(k, h, T) {
  start(k, h); lean(k, 0.018, -0.008, 1, 0.08); const oak = OAK[2], blue = 0x7d8f90, p0 = 0.7; let C;
  sub(k, 0, -0.6, 0, () => {
    const dr = W(-1.3, p0 + 1.03, 0.95, 2.0), w1 = W(1.2, p0 + 1.25, 1.0, 0.85), w2 = W(0.2, p0 + 1.3, 0.8, 0.8), at = W(0.15, 4.35, 0.6, 0.6);
    C = cottage(k, { w: 5.8, d: 4.0, stone: 0.85, axis: 'x', L: 7.1, over: [0.6, 0.75], clad: 'FBRL', board: blue, T: oak, holes: { F: [dr, w1], L: [w2, at], R: [w2, at] }, roof: { Y: 6.0, drop: 3.2, sheer: 0.6, sag: 0.3, tiles: GREY, prow: 1.2 } });
    door(C.F, dr, { col: 0x9a5a3c, T: oak }); win(C.F, w1, { lit: true, T: oak }); for (const g of [C.L, C.R]) { win(g, w2, { T: oak }); attic(g, at, { T: oak, lit: g === C.L }); } chimney(k, 1.7, -0.9, 0.85, 0.8, 3.6, 6.9, T.smoke);
  });
  for (let i = 0; i < 19; i++) k.box(0.295, 0.07, 1.65, 0x8d8471, -2.75 + i * 0.306, p0 - 0.04 + k.R() * 0.015, 2.2, 0, (k.R() - 0.5) * 0.015, 0, 0.2, 1); beam(k, V(-2.9, p0 - 0.15, 2.95), V(2.9, p0 - 0.15, 2.95), 0.2, 0.14, oak, -0.03); for (const x of [-2.7, -0.9, 0.9, 2.7]) { post(k, x, 2.85, -0.1, p0 - 0.1, 0.2, oak); foot(k, x, 2.85, 0.26); } steps(face(k, 0, 3.0), -1.3, 1.1, p0, 2, 0.2);
  hull(k, C.rf, -0.9, 3.0, 2.35, 4.3, 0.95, 0.75, -1, 0x9a6f4a); for (const s of [-0.5, 0, 0.5]) beam(k, V(-0.9 + s * 3, 2.98, 1.45), V(-0.9 + s * 3, 2.98, 3.2), 0.09, 0.08, oak, 0, V(1, 0, 0)); for (const x of [-2.6, 0.75]) post(k, x, 2.85, p0, 3.0, 0.15, oak, 0.05); // 뒤집은 배
  for (let i = 0; i < 7; i++) { const x = 1.15 + i * 0.22; k.add(new THREE.SphereGeometry(1, 8, 6).scale(0.065, 0.2 + k.R() * 0.04, 0.03), 0xa9a79a, x, 2.28, 2.9, 0, (k.R() - 0.5) * 0.6, 0, 0.12, 0); k.box(0.09, 0.08, 0.015, 0x8f8d82, x, 2.05, 2.9, 0, 0, 0.78, 0.1, 0); } beam(k, V(0.75, 2.52, 2.88), V(2.75, 2.54, 2.88), 0.07, 0.07, oak); post(k, 2.7, 2.88, p0, 2.6, 0.13, oak); // 말리는 생선
  k.warp = k.tint = null; const nx = 4.0; for (const z of [-2.2, 2.0]) { post(k, nx, z, -0.1, 2.4, 0.14, oak); T.solid(nx, z, 0.2); } beam(k, V(nx, 2.3, -2.4), V(nx, 2.32, 2.2), 0.1, 0.1, oak, -0.05, V(1, 0, 0)); const N = (u, v) => V(nx + 0.12 + 0.5 * v * v, 2.28 - 2.0 * v * (1 - 0.12 * sin(u * PI)), lerp(-2.1, 1.9, u) + 0.12 * sin(v * 3)); for (let i = 0; i <= 13; i++) for (let j = 0; j < 4; j++) rope(k, N(i / 13, j / 4), N(i / 13, (j + 1) / 4), 0.011, 0x7c7254); for (let j = 1; j <= 8; j++) for (let i = 0; i < 6; i++) rope(k, N(i / 6, j / 8), N((i + 1) / 6, j / 8), 0.011, 0x7c7254); for (let i = 0; i < 7; i++) { const p = N(i / 6, 1); k.add(new THREE.SphereGeometry(0.07, 8, 6), 0xb0703c, p.x, p.y, p.z, 0, 0, 0, 0.1, 1); } // 그물
  for (const q of [0, 0.22]) { beam(k, V(-2.85 + q, 0, 3.35), V(-3.15 + q * 1.2, 2.5, 2.6), 0.055, 0.055, 0xa58b66); k.box(0.17, 0.6, 0.035, 0xa58b66, -3.15 + q * 1.2, 2.75, 2.55, -0.25, 0, 0.1, 0.1, 1); }
}

// 염색집: 앞으로 길게 내린 지붕 밑 널마루에서 물들인 천을 말리고, 아래에는 물감 통
function dyer(k, h, T) {
  start(k, h); lean(k, -0.01, 0.014, -1, 0.07); const oak = OAK[0], y2 = 2.85, dr = W(-1.7, 1.12, 1.15, 2.2), w1 = W(0.9, 1.55, 1.3, 0.9), ud = W(1.5, 3.95, 0.85, 1.95), uw = W(-1.2, 4.1, 0.9, 0.85); let C;
  sub(k, 0, -0.75, 0, () => {
    const sw = W(0, 1.6, 0.7, 0.8), su = W(0.2, 5.0, 0.75, 0.85); C = cottage(k, { w: 6.4, d: 3.9, stone: 2.7, size: 0.46, axis: 'x', L: 7.6, over: [1.95, 0.6], col: 0xe6d2a8, T: oak, holes: { F: [dr, w1, ud, uw], R: [sw, su], L: [sw] }, roof: { Y: 7.9, drop: 3.5, sheer: 0.4, sag: 0.28, flare: 0.75, tiles: UMBER, prow: 0.9 } });
    door(C.F, dr, { col: 0x6b4a5c, T: oak }); win(C.F, w1, { lit: true, T: oak }); door(C.F, ud, { col: 0x6d4a31, T: oak }); win(C.F, uw, { lit: true, T: oak }); for (const g of [C.L, C.R]) win(g, sw, { T: oak, stone: true }); attic(C.R, su, { lit: true, T: oak, shut: [[1, 0.3]] }); C.R.beam(-2, y2, 2, y2 + 0.02, 0.03, 0.24, 0.2, oak, -0.03); C.L.beam(-2, y2, 2, y2 + 0.02, 0.03, 0.24, 0.2, oak, 0.03); chimney(k, -2.1, -0.8, 0.9, 0.85, 5, 8.7, T.smoke);
  });
  for (let i = 0; i < 21; i++) k.box(0.3, 0.07, 1.55, WOOD, -3.1 + i * 0.31, y2 + k.R() * 0.012, 1.95, 0, 0, 0, 0.2, 1); const z = 2.65; beam(k, V(-3.25, y2 - 0.12, z), V(3.25, y2 - 0.12, z), 0.22, 0.16, oak, -0.05); beam(k, V(-3.2, y2 + 0.9, z), V(3.2, y2 + 0.92, z), 0.09, 0.1, oak, -0.02); beam(k, V(-3.3, 4.78, z), V(3.3, 4.74, z), 0.2, 0.17, oak, -0.06);
  for (const x of [-3.1, -0.2, 3.1]) { post(k, x, z, 0, 4.75, 0.2, oak, (k.R() - 0.5) * 0.12); foot(k, x, z); T.solid(x, z, 0.2); } for (let i = 0; i < 24; i++) { const x = -3 + i * 0.26; k.box(0.05, 0.85, 0.04, oak, x, y2 + 0.46, z, 0, 0, (k.R() - 0.5) * 0.04, 0.15, 1); }
  [[-2.5, 0.8, 2.6, 0x2f5f86], [-1.45, 0.75, 2.2, 0x3f7a94], [0.55, 0.85, 2.75, 0xa63f34], [1.5, 0.6, 1.9, 0xd08f35], [2.4, 0.8, 2.45, 0xc9a640]].forEach(([x, w, l, c], i) => sheet(k, C.rf, x, z + 0.16, 4.72, w, l, c, i * 1.7)); // 물들인 천
  k.warp = k.tint = null; for (const [x, zz, c] of [[0.2, 3.5, 0x2f5f86], [1.35, 3.75, 0xa63f34], [2.45, 3.4, 0xc9a640]]) { k.add(new THREE.CylinderGeometry(0.46, 0.4, 0.72, 16, 1, true), 0x87643f, x, 0.36, zz, 0, 0, 0, 0.08, 1); k.add(new THREE.RingGeometry(0.405, 0.46, 16, 1), 0x87643f, x, 0.72, zz, -R90, 0, 0, 0.08, 1); k.add(new THREE.CylinderGeometry(0.405, 0.405, 0.12, 16, 1, true).scale(-1, 1, 1), 0x5e4330, x, 0.66, zz, 0, 0, 0, 0.05, 1); for (const y of [0.16, 0.58]) k.add(new THREE.TorusGeometry(0.4 + y * 0.085, 0.022, 5, 22), IRON, x, y, zz, R90, 0, 0, 0.05, 6); T.vats?.push({ p: V(x, 0.63, zz).applyMatrix4(k.base), c }); T.solid(x, zz, 0.5); } // 물감 통: 위가 열려 있고, 물감은 통 가장자리보다 9cm 낮게 찹니다 (물감 면은 dyevat.js)
}

// 약초사: 둥근 탑은 풀을 말리는 방. 처마 밑에 묶어 건 약초
function herbalist(k, h, T) {
  start(k, h); lean(k, 0.026, 0.006, -1, 0.09); const oak = OAK[1], col = 0xe3d8b8, p0 = 0.35, dr = W(-0.3, p0 + 1.05, 0.95, 2.05, 0.42), w1 = W(-1.5, 1.95, 0.7, 0.8), s1 = W(-0.7, 1.95, 0.8, 0.85), s2 = W(0.6, 4.1, 0.6, 0.7); let C;
  sub(k, -0.75, 0, 0, () => {
    C = cottage(k, { w: 4.7, d: 5.2, stone: 1.35, axis: 'z', L: 6.7, over: [0.6, 0.7], col, T: oak, holes: { F: [dr, w1], L: [s1, s2], R: [W(1.2, 1.95, 0.7, 0.8)] }, roof: { Y: 8.6, drop: 4.9, sheer: 0.45, sag: 0.26, flare: 0.55, tiles: [0x6b6f58, 0x7a7a60, 0x5c6150, 0x85795c], prow: 1 } });
    door(C.F, dr, { col: 0x4f6a50 }); steps(C.F, -0.3, 1.15, p0, 2); win(C.F, w1, { lit: true, T: oak }); win(C.L, s1, { lit: true, T: oak, shut: [[1, 0.25]] }); win(C.R, W(1.2, 1.95, 0.7, 0.8), { T: oak }); attic(C.F, W(-0.35, 5.3, 0.75, 0.9), { lit: true, T: oak }); C.F.beam(-2.4, 3.45, 2.4, 3.5, 0.03, 0.24, 0.2, oak, 0.05); C.F.beam(-1.2, 6.5, 1.2, 6.48, 0.02, 0.17, 0.14, oak, 0.04); corners(C, 4.7, 5.2, 1.3, 3.5, oak); chimney(k, -1.3, -1.5, 0.85, 0.8, 5, 9.0, T.smoke);
  });
  const x = 2.1, z = 1.15, r = 1.42; k.add(new THREE.CylinderGeometry(r, r + 0.04, 6.2, 26, 6), col, x, 3.1, z, 0, 0, 0, 0, 10); for (let i = 0; i < 4; i++) for (let j = 0; j < 15; j++) { const t = (j + (i % 2) * 0.5) / 15 * TAU; lump(k, pick(k, RIVER_STONE), x + sin(t) * r, 0.16 + i * 0.36, z + cos(t) * r, 0.36, 0.23, 0.15, t, 3, 0.15); }
  k.add(new THREE.TorusGeometry(r + 0.03, 0.09, 6, 28), oak, x, 3.6, z, R90, 0, 0, 0.05, 1); k.add(new THREE.TorusGeometry(r + 0.05, 0.1, 6, 28), oak, x, 6.1, z, R90, 0, 0, 0.05, 1); spire(k, x, 6.0, z, r + 0.5, 3.9, [0x6b6f58, 0x7a7a60, 0x5c6150, 0x85795c], 16); k.add(new THREE.CylinderGeometry(0.02, 0.09, 1.0, 7), oak, x, 10.1, z, 0, 0, 0.1, 0.05, 1);
  for (const [f, y, l] of [[0.25, 4.7, 1], [1.5, 4.75, 0], [0.7, 2.2, 1]]) attic(face(k, f, r, x, z), W(0, y, 0.55, 0.95), { lit: !!l, T: oak });
  beam(k, V(-3.2, 3.02, 3.15), V(0.5, 3.0, 3.15), 0.07, 0.07, oak, -0.03); for (const a of [-3.0, 0.3]) beam(k, V(a, 3.02, 2.55), V(a, 3.02, 3.2), 0.07, 0.07, oak, 0, V(1, 0, 0)); for (let i = 0; i < 9; i++) { const a = -3.0 + i * 0.39; if (i === 6) continue; k.add(new THREE.ConeGeometry(0.11 + k.R() * 0.04, 0.42 + k.R() * 0.12, 7), pick(k, [0x6d7c45, 0x84804a, 0x7a6a86, 0x5c7048]), a, 2.72, 3.15, 0, k.R() * 3, 0, 0.12, 9); } // 말리는 약초
  k.warp = k.tint = null; T.solid(x, z, 1.5);
}

// 목수: 아래층 앞을 터서 일하고 위층에 삽니다. 박공의 들보로 나무를 끌어 올립니다
function carpenter(k, h, T) {
  start(k, h); lean(k, -0.018, 0.012, 1, 0.08); const oak = OAK[2], dr = W(-1.5, 1.1, 0.95, 2.05), y2 = 2.75;
  sub(k, 0, -1.2, 0, () => { const G = box4(k, 5.6, 2.7, 0, y2, { F: [dr, W(1.0, 1.6, 1.1, 0.85)], R: [], L: [] }, 0.46); door(G.F, dr, { col: 0x8a6440, T: oak }); win(G.F, W(1.0, 1.6, 1.1, 0.85), { lit: true, T: oak }); });
  k.box(5.9, 0.14, 5.4, 0x6d523a, 0, y2, 0, 0, 0, 0, 0.05, 1); for (let i = 0; i < 8; i++) beam(k, V(-2.75 + i * 0.785, y2 - 0.15, -0.2), V(-2.75 + i * 0.785, y2 - 0.15, 2.85), 0.17, 0.18, oak, 0, V(1, 0, 0)); beam(k, V(-3, y2 - 0.36, 2.45), V(3, y2 - 0.36, 2.45), 0.28, 0.26, oak, -0.08); for (const [x, b] of [[-2.8, 0.08], [0.35, -0.05], [2.8, 0.06]]) { post(k, x, 2.45, 0, y2 - 0.45, 0.26, oak, b); foot(k, x, 2.45, 0.32); T.solid(x, 2.45, 0.2); for (const s of [-1, 1]) if (abs(x + s * 0.6) < 2.9) beam(k, V(x, 1.75, 2.45), V(x + s * 0.65, 2.4, 2.45), 0.14, 0.13, oak, s * 0.08); }
  const F1 = [W(-1.2, 4.1, 0.85, 0.95), W(0.95, 4.1, 0.85, 0.95), W(0, 6.15, 1.0, 1.4)], S = [W(0.3, 4.1, 0.8, 0.9)], C = cottage(k, { w: 6.0, d: 5.5, y0: y2, stone: 0, axis: 'z', L: 7.1, over: [0.7, 0.7], col: 0xe0c9a0, clad: 'FB', board: 0x9a7a55, T: oak, holes: { F: F1, R: S, L: S }, roof: { Y: 9.1, drop: 4.6, sheer: 0.4, sag: 0.3, flare: 0.5, tiles: UMBER, prow: 0.9 } });
  win(C.F, F1[0], { lit: true, T: oak }); win(C.F, F1[1], { T: oak, shut: [[1, 0.5]] }); C.F.box(1.0, 1.4, 0.04, 0, 6.15, 0.0, 0x241b14); for (const s of [-1, 1]) { C.F.beam(s * 0.55, 5.4, s * 0.55, 6.9, 0.05, 0.12, 0.12, oak); } C.F.beam(-0.75, 6.92, 0.75, 6.94, 0.05, 0.16, 0.16, oak); win(C.R, S[0], { lit: true, T: oak }); win(C.L, S[0], { T: oak }); corners(C, 6, 5.5, y2, C.yg, oak); chimney(k, 1.8, -1.7, 0.9, 0.85, 5, 9.2, T.smoke);
  beam(k, V(0, 7.45, 2.4), V(0, 7.55, 4.2), 0.2, 0.2, oak, 0, V(1, 0, 0)); k.add(new THREE.TorusGeometry(0.13, 0.04, 6, 14), IRON, 0, 7.25, 4.0, 0, R90, 0, 0.05, 6); rope(k, V(0, 7.2, 4.0), V(0.1, 5.1, 4.0), 0.02); k.warp = k.tint = null;
  for (let i = 0; i < 3; i++) beam(k, V(-0.95, 4.85 + i * 0.09, 4.0 + (i - 1) * 0.04), V(1.15, 5.05 + i * 0.09, 4.0), 0.24, 0.06, 0xc19a66); // 끌어 올리는 널
  for (const x of [1.0, 2.2]) for (const s of [-1, 1]) beam(k, V(x, 0, 1.2 + s * 0.3), V(x, 0.75, 1.2 + s * 0.05), 0.09, 0.09, 0x9a7650, 0, V(1, 0, 0)); log(k, 1.6, 0.88, 1.2, 0.15, 2.1, 0.05, 0xa98560); k.R(); k.R(); T.solid(1.2, 1.2, 0.45); T.solid(2.0, 1.2, 0.45); for (let i = 0; i < 26; i++) k.box(0.09, 0.015, 0.05, 0xd8b787, 1.6 + (k.R() - 0.5) * 1.6, 0.04, 1.3 + (k.R() - 0.5) * 1.1, 0, k.R() * 3, 0, 0.1, 1);
  for (let i = 0; i < 6; i++) beam(k, V(-2.6 + i * 0.16, 0, 0.75), V(-2.65 + i * 0.15, 2.0 + k.R() * 0.4, 0.3), 0.15, 0.04, pick(k, [0xc19a66, 0xa98560, 0x9a7a55])); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) sub(k, -3.5 + (i + r / 2) * 0.36 - 0.5, -0.4, R90, () => log(k, 0, 0.18 + r * 0.31, 0, 0.17, 3.0)); for (const z of [-1.4, -0.4, 0.6]) T.solid(-3.5, z, 0.7);
}

// 도자기 장인: 집보다 가마가 주인공. 구운 그릇을 선반에 늘어놓습니다
function potter(k, h, T) {
  start(k, h); lean(k, 0.012, 0.01, -1, 0.07); const oak = OAK[2], dr = W(0.75, 1.1, 0.95, 2.05), w1 = W(-0.95, 1.65, 1.1, 0.85), s1 = W(0, 1.7, 0.7, 0.8);
  sub(k, -1.05, -0.2, 0, () => { const C = cottage(k, { w: 4.3, d: 4.5, stone: 0.7, axis: 'x', L: 5.6, over: [0.75, 0.7], col: 0xdcb98c, T: oak, holes: { F: [dr, w1], L: [s1] }, roof: { Y: 5.9, drop: 3.4, sheer: 0.4, sag: 0.24, tiles: RED, prow: 0.9 } }); door(C.F, dr, { col: 0x8a5a3a, T: oak }); win(C.F, w1, { lit: true, T: oak }); win(C.L, s1, { T: oak, shut: [[1, 0.3]] }); attic(C.L, W(0.1, 4.1, 0.55, 0.6), { T: oak }); C.F.beam(-2.2, 2.7, 2.2, 2.68, 0.02, 0.2, 0.16, oak, -0.04); });
  const x = 2.55, z = 0.5, R = k.R; { const g = new THREE.LatheGeometry([[1.42, 0], [1.46, 0.8], [1.4, 1.7], [1.15, 2.6], [0.78, 3.4], [0.52, 4.2], [0.46, 4.9], [0.56, 5.1], [0.36, 5.12], [0.34, 4.6]].map(p => new THREE.Vector2(...p)), 30), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = 1 + 0.02 * sin(p.getY(i) * 5 + p.getX(i) * 3); p.setXYZ(i, p.getX(i) * q, p.getY(i), p.getZ(i) * q); } g.computeVertexNormals(); k.add(g, 0x8f6653, x, 0, z, 0, 0, 0, 0, 10); for (let i = 0; i < 21; i++) { const y = 0.95 + i * 0.195, q = y < 1.7 ? lerp(1.46, 1.4, (y - 0.8) / 0.9) : y < 2.6 ? lerp(1.4, 1.15, (y - 1.7) / 0.9) : y < 3.4 ? lerp(1.15, 0.78, (y - 2.6) / 0.8) : y < 4.2 ? lerp(0.78, 0.52, (y - 3.4) / 0.8) : lerp(0.52, 0.47, (y - 4.2) / 0.7), n = Math.round(q * TAU / 0.4); for (let j = 0; j < n; j++) { if (R() < 0.12) continue; const f = (j + (i % 2) * 0.5) / n * TAU; face(k, f, q, x, z).box(0.36, 0.165, 0.07, 0, y, 0.0, pick(k, [0x9a5f47, 0x8a523e, 0xa86f52, 0x7a4a3a]), (R() - 0.5) * 0.04, 0.14, 3); } } } // 병 모양 가마: 벽돌을 쌓고 흙을 발랐습니다
  for (let i = 0; i < 3; i++) for (let j = 0; j < 16; j++) { const t = (j + (i % 2) * 0.5) / 16 * TAU; lump(k, pick(k, RIVER_STONE), x + sin(t) * 1.46, 0.14 + i * 0.3, z + cos(t) * 1.46, 0.33, 0.19, 0.14, t, 3, 0.15); } for (const y of [1.75, 2.7]) k.add(new THREE.TorusGeometry(y < 2 ? 1.42 : 1.14, 0.035, 5, 30), IRON, x, y, z, R90, 0, 0, 0.05, 6);
  const O = face(k, 0.1, 1.42, x, z); O.box(0.8, 1.0, 0.3, 0, 0.85, 0, 0x3a2c24, 0, 0, 3); O.box(0.5, 0.2, 0.05, 0, 0.55, 0.15, 0xff8a34, 0, 0, 7); for (let i = 0; i < 9; i++) { const t = PI - (i + 0.5) / 9 * PI, q = O.p(cos(t) * 0.46, 1.1 + sin(t) * 0.42, 0.08); k.add(STONES[i % 5].clone().scale(0.15, 0.1, 0.2), 0x9a6048, q.x, q.y, q.z, 0, 0.1, t, 0.15, 3); } lampAt(k, T, O.p(0, 0.9, 0.7), 4); smokeAt(k, T, x, 5.4, z); T.solid(x, z, 1.6);
  const jar = (a, y, b, s) => k.add(new THREE.LatheGeometry([[0, 0], [0.11, 0], [0.17, 0.12], [0.15, 0.26], [0.08, 0.34], [0.1, 0.39], [0, 0.37]].map(p => new THREE.Vector2(p[0] * s, p[1] * s)), 12), pick(k, [0xb06a45, 0xc08a5c, 0x6f7f7a, 0x8a5a44]), a, y, b, 0, 0, 0, 0.1, 10);
  for (const y of [0.45, 1.0]) k.box(2.0, 0.06, 0.4, WOOD, -2.15, y, 2.6, 0, 0, (R() - 0.5) * 0.02, 0.1, 1); for (const a of [-3.1, -1.2]) beam(k, V(a, 0, 2.6), V(a, 1.1, 2.6), 0.09, 0.36, oak); for (let i = 0; i < 6; i++) { jar(-2.95 + i * 0.32, 1.03, 2.6, 0.75 + R() * 0.35); if (i !== 2) jar(-2.95 + i * 0.32, 0.48, 2.6, 0.85 + R() * 0.3); } for (const a of [-2.8, -2.1, -1.5]) T.solid(a, 2.6, 0.3);
}

// 헛간: 마을이 같이 쓰는 건초 창고. 큰 문과 긴 지붕, 굴뚝 없음
function barn(k, h, T) {
  start(k, h); lean(k, 0.022, 0.0, 1, 0.1); const oak = OAK[1], dr = W(0.7, 1.45, 2.5, 2.8), at = W(0.1, 4.7, 1.15, 1.2), red = 0x8a5140;
  const C = cottage(k, { w: 6.4, d: 4.9, stone: 0.55, axis: 'x', L: 8.0, over: [0.8, 1.2], clad: 'FBRL', board: red, T: oak, holes: { F: [dr], R: [at], L: [at] }, roof: { Y: 7.2, drop: 4.0, sheer: 0.35, sag: 0.4, flare: 0.35, tiles: GREY, prow: 0.8 } });
  C.F.box(2.5, 2.8, 0.05, 0.7, 1.45, -0.2, 0x1e1712, 0, 0, 1); C.F.beam(-0.75, 2.95, 2.15, 2.98, 0.04, 0.24, 0.24, oak, 0.03); for (const s of [-1, 1]) C.F.beam(0.7 + s * 1.33, 0, 0.7 + s * 1.33, 2.9, 0.02, 0.2, 0.22, oak);
  const leaf = (x, ang, s) => { for (let i = 0; i < 5; i++) { const d = (i + 0.5) * 0.25; k.box(0.24, 2.72, 0.06, 0x7a5a42, x + s * d * cos(ang), 1.42, 2.55 + d * sin(ang), 0, -s * ang, 0, 0.18, 1); } for (const y of [0.5, 2.3]) k.box(1.25, 0.16, 0.05, oak, x + s * 0.62 * cos(ang), y, 2.6 + 0.62 * sin(ang), 0, -s * ang, 0, 0.1, 1); }; leaf(-0.55, 0.0, 1); leaf(1.95, 1.9, -1); // 한 짝은 열려 있습니다
  for (const g of [C.R, C.L]) { g.box(1.15, 1.2, 0.04, 0.1, 4.7, 0.0, 0x241b14, 0, 0, 1); for (const s of [-1, 1]) g.beam(0.1 + s * 0.63, 4.05, 0.1 + s * 0.63, 5.35, 0.05, 0.12, 0.12, oak); g.beam(-0.65, 5.36, 0.85, 5.36, 0.05, 0.14, 0.14, oak); for (let i = 0; i < 40; i++) { const q = g.p(0.1 + (k.R() - 0.5) * 1.0, 4.15 + k.R() * 0.5, 0.06 + k.R() * 0.12); k.box(0.02, 0.4, 0.02, pick(k, [0xd9b65f, 0xb98f43]), q.x, q.y, q.z, k.R() - 0.5, 0, k.R() * 2, 0.1, 5); } }
  k.warp = k.tint = null; hay(k, -2.0, 3.35, 1.0, 0.95, 130); T.solid(-2.0, 3.35, 0.9); beam(k, V(-1.15, 0, 3.75), V(-1.5, 1.75, 3.3), 0.045, 0.045, 0xa58459); for (const s of [-1, 0, 1]) beam(k, V(-1.5 + s * 0.08, 1.72, 3.3), V(-1.57 + s * 0.09, 2.1, 3.22), 0.025, 0.025, IRON); T.solid(1.95, 3.3, 0.3);
}

// 촌장: 1층은 마을 창고, 사람은 바깥 돌계단으로 2층에 드나듭니다. 꾸밈은 깃발 하나
function elder(k, h, T) {
  start(k, h); lean(k, -0.008, 0.008, 1, 0.05); const oak = OAK[0], y2 = 2.9, gd = W(2.05, 1.15, 1.1, 2.2, 0.45), ud = W(0.35, y2 + 1.1, 0.95, 2.05), uw = W(2.1, y2 + 1.3, 0.95, 1.05), u2 = W(-1.9, y2 + 1.35, 0.7, 0.85), s1 = [W(-0.9, y2 + 1.3, 0.8, 0.95), W(0.9, y2 + 1.3, 0.8, 0.95), W(0, 6.8, 0.8, 0.95)]; let C;
  sub(k, 0, -0.4, 0, () => {
    C = cottage(k, { w: 6.2, d: 4.6, stone: y2, size: 0.5, axis: 'x', L: 7.7, over: [0.8, 0.75], col: 0xefe6d0, T: oak, holes: { F: [gd, ud, uw, u2], R: s1, L: s1 }, roof: { Y: 9.6, drop: 4.5, sheer: 0.5, sag: 0.18, tiles: SLATE, prow: 1.15 } });
    door(C.F, gd, { col: 0x6d4a31 }); door(C.F, ud, { col: 0x3f5f7c, T: oak }); win(C.F, uw, { lit: true, T: oak, shut: [[1, 0.2], [-1, 0.45]] }); win(C.F, u2, { T: oak }); for (const g of [C.R, C.L]) { win(g, s1[0], { lit: true, T: oak }); win(g, s1[1], { T: oak }); attic(g, s1[2], { lit: g === C.L, T: oak }); g.beam(-2.3, y2 + 0.05, 2.3, y2 + 0.08, 0.03, 0.26, 0.2, oak, 0.04); g.beam(-2.3, C.yg, 2.3, C.yg + 0.03, 0.03, 0.22, 0.18, oak, -0.04); } C.F.beam(-3.1, y2 + 0.03, 3.1, y2 + 0.05, 0.02, 0.22, 0.18, oak, -0.03); corners(C, 6.2, 4.6, y2, C.eave(1), oak); chimney(k, -2.0, -0.6, 1.0, 0.95, 6, 10.2, T.smoke, 0.38);
  });
  const z0 = 1.9, dz = 1.15, n = 11; for (let i = 0; i < n; i++) { const t = (i + 1) / n, x = -3.35 + i * 0.28; k.box(0.3, t * y2, dz, 0x948b7c, x, t * y2 / 2, z0 + dz / 2, 0, 0, 0, 0.06, 3); slab(k, 0.37, dz + 0.1, 0.10, x - 0.02, t * y2 - 0.015, z0 + dz / 2, 0, 0, (k.R() - 0.5) * 0.02); } k.box(1.35, y2, dz, 0x948b7c, 0.35, y2 / 2, z0 + dz / 2, 0, 0, 0, 0.04, 3); k.box(1.5, 0.08, dz + 0.12, 0xb5ab98, 0.35, y2 + 0.02, z0 + dz / 2, 0, 0, 0, 0.05, 3); const S = face(k, 0, z0 + dz); for (let i = 0; i < 4; i++) rubble(S, -3.35 + i * 0.95, 1.02, i * 0.72, (i + 1) * 0.72, [], 0.38); rubble(face(k, R90, 1.02), -z0 - dz, -z0, 0, y2, [], 0.4); // 돌계단
  beam(k, V(-3.3, 1.05, z0 + dz - 0.08), V(-0.25, y2 + 0.95, z0 + dz - 0.08), 0.1, 0.1, oak, -0.03); for (let i = 0; i < 5; i++) { const t = i / 4; post(k, lerp(-3.3, -0.25, t), z0 + dz - 0.08, t * y2 * 0.95, lerp(1.05, y2 + 0.95, t), 0.08, oak); } beam(k, V(-0.25, y2 + 0.95, z0 + dz - 0.08), V(1.0, y2 + 0.95, z0 + dz - 0.08), 0.1, 0.1, oak); post(k, 1.0, z0 + dz - 0.08, y2, y2 + 1.0, 0.12, oak);
  const bx = -0.95, by = 5.1, bz = 2.02; k.box(0.8, 0.07, 0.07, oak, bx, by, bz, 0, 0, 0, 0.05, 1); sheet(k, C.rf, bx, bz + 0.02, by - 0.02, 0.66, 1.45, 0x2f5588, 0.5); k.add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14), 0xc9962f, bx, by - 0.55, bz + 0.07, R90, 0, 0, 0.03, 5); for (let i = 0; i < 2; i++) for (let j = 0; j < 5; j++) k.box(0.1, 0.03, 0.03, 0xc9962f, bx - 0.2 + j * 0.1, by - 0.92 - i * 0.12 + (j % 2) * 0.03, bz + 0.1, 0, 0, (j % 2 ? -1 : 1) * 0.5, 0.03, 5); // 태양과 물결
  k.warp = k.tint = null; T.lantern(k, 0.95, y2 + 1.05, z0 + dz - 0.08);
}

// 할머니: 지붕이 땅에 닿을 듯한 작은 집. 벌통과 텃밭
function granny(k, h, T) {
  start(k, h); lean(k, 0.03, 0.01, -1, 0.1); const oak = OAK[1], dr = W(0.55, 0.98, 0.9, 1.8, 0.45), w1 = W(-1.1, 1.3, 0.75, 0.65), s1 = W(-0.2, 1.4, 0.65, 0.65);
  sub(k, -0.3, -0.2, 0, () => { const C = cottage(k, { w: 4.8, d: 4.0, stone: 0.6, axis: 'x', L: 6.3, over: [0.75, 0.9], col: 0xf0e4cb, T: oak, holes: { F: [dr, w1], R: [s1], L: [s1] }, roof: { Y: 5.5, drop: 3.7, sheer: 0.3, sag: 0.36, flare: 0.2, tiles: STRAW, row: 0.3, prow: 0.55 } }); door(C.F, dr, { col: 0x9a4a3c }); win(C.F, w1, { lit: true, T: oak, shut: [[-1, 0.3], [1, 0.1]] }); win(C.R, s1, { lit: true, T: oak }); win(C.L, s1, { T: oak }); attic(C.R, W(0, 3.5, 0.6, 0.6), { lit: true, T: oak }); chimney(k, -1.5, -0.4, 0.8, 0.75, 3.4, 6.1, T.smoke, 0.3); });
  k.warp = k.tint = null; const R = k.R; beam(k, V(1.35, 0.5, 2.75), V(3.15, 0.48, 2.75), 0.07, 0.42, WOOD); for (const x of [1.5, 3.0]) k.box(0.09, 0.48, 0.34, oak, x, 0.24, 2.75, 0, 0, 0, 0.1, 1); for (const [x, s] of [[1.7, 1], [2.28, 0.88], [2.82, 1.05]]) for (let i = 0; i < 8; i++) { const t = i / 8; k.add(new THREE.TorusGeometry(0.25 * s * Math.sqrt(1 - t * t * 0.93), 0.045, 6, 16), 0xc19b52, x, 0.56 + i * 0.07 * s, 2.75, R90, 0, 0, 0.1, 5); } for (const [x, s] of [[1.7, 1], [2.28, 0.88], [2.82, 1.05]]) { k.add(new THREE.SphereGeometry(1, 14, 6, 0, TAU, 0, R90).scale(0.25 * s, 0.56 * s, 0.25 * s), 0xa9843f, x, 0.52, 2.75, 0, 0, 0, 0.05, 5); k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8).rotateX(R90), 0x2a1e14, x, 0.62, 2.75 + 0.29 * s, 0, 0, 0, 0, 1); T.solid(x, 2.75, 0.35); } // 짚 벌통
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const x = -3.1 + j * 0.42, z = 2.7 + i * 0.5; lump(k, 0x5c4632, x, 0.03, z, 0.24, 0.09, 0.2, R() * 3, 0); if ((i * 5 + j) % 7 !== 4) for (let q = 0; q < 4; q++) lump(k, pick(k, [0x4a6238, 0x587040, 0x3f5633]), x + cos(q * 1.6) * 0.08, 0.15, z + sin(q * 1.6) * 0.08, 0.11, 0.1, 0.11, q, 9); } // 텃밭
}

// 곡물 창고: 쥐와 물이 못 올라오게 버섯 모양 돌 위에 올린 널집
function granary(k, h, T) {
  start(k, h); lean(k, -0.026, 0.01, 1, 0.09); const oak = OAK[2], f0 = 1.25, dr = W(-0.4, f0 + 1.0, 1.0, 1.85);
  for (const x of [-2.1, 0, 2.1]) for (const z of [-1.6, 1.6]) { k.add(new THREE.CylinderGeometry(0.2, 0.33, 0.95, 10, 2), 0xa39b8b, x, 0.4, z, 0, k.R() * 3, 0, 0.12, 3); k.add(new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, R90).scale(0.48, 0.24, 0.48), 0xb0a796, x, 0.84, z, 0, 0, 0, 0.1, 3); k.add(new THREE.CylinderGeometry(0.47, 0.42, 0.06, 14), 0x8d8576, x, 0.84, z, 0, 0, 0, 0.1, 3); }
  for (const z of [-1.6, 1.6]) beam(k, V(-2.7, f0 - 0.08, z), V(2.7, f0 - 0.08, z), 0.26, 0.26, oak, -0.04); k.box(5.1, 0.14, 4.1, 0x6d523a, 0, f0 + 0.08, 0, 0, 0, 0, 0.05, 1);
  const C = cottage(k, { w: 5.0, d: 4.0, y0: f0, stone: 0, axis: 'x', L: 6.6, over: [0.95, 0.7], clad: 'FBRL', board: 0xa2855c, T: oak, holes: { F: [dr] }, roof: { Y: 6.9, drop: 3.3, sheer: 0.55, sag: 0.26, tiles: STRAW, prow: 1.1 } }); door(C.F, dr, { col: 0x7a5a3c, T: oak }); corners(C, 5, 4, f0, C.eave(1), oak); C.F.beam(0.5, f0 + 0.25, 2.4, C.eave(1) - 0.1, 0.07, 0.15, 0.1, oak, 0.05); for (const g of [C.R, C.L]) { g.beam(-1.9, C.yg, 1.9, C.yg + 0.02, 0.06, 0.2, 0.14, oak, 0.03); for (let i = 0; i < 4; i++) g.box(0.6, 0.07, 0.08, 0, C.yg + 0.95 + i * 0.14, 0.08, 0x5c4230, 0, 0.1, 1); }
  ladder(k, V(-0.4, 0, 3.2), V(-0.4, f0 + 0.2, 2.2), 0.6); k.warp = k.tint = null; sack(k, 1.3, 2.75); sack(k, 1.8, 2.9); sack(k, 1.55, 3.3, 0.22, 1.35); T.solid(1.55, 3.0, 0.5);
}

// 형제의 쌍둥이 집: 형은 높고 반듯하게, 동생은 낮고 삐딱하게 붙여 지었습니다
function twins(k, h, T) {
  start(k, h); const a = OAK[1], b = OAK[2];
  k.warp = v => { const u = max(0, v.y - 1); v.x -= u * 0.008; }; sub(k, -1.55, -0.2, 0, () => {
    const dr = W(0.75, 1.5, 0.9, 2.05), w1 = W(-0.7, 1.9, 0.75, 0.85), u1 = W(-0.65, 4.5, 0.75, 1.0), u2 = W(0.7, 4.5, 0.75, 1.0), s = [W(0.2, 4.5, 0.75, 0.95)]; const C = cottage(k, { w: 3.2, d: 4.8, stone: 2.75, size: 0.44, axis: 'z', L: 6.2, over: [0.4, 0.65], col: 0xeee2c6, T: a, holes: { F: [dr, w1, u1, u2], L: s }, roof: { Y: 10.2, drop: 4.5, sheer: 0.4, sag: 0.14, flare: 0.45, tiles: RED, prow: 1 } });
    door(C.F, dr, { col: 0x4c6274, T: a }); steps(C.F, 0.75, 1.0, 0.45, 2); win(C.F, w1, { lit: true, T: a }); win(C.F, u1, { lit: true, T: a }); win(C.F, u2, { T: a }); win(C.L, s[0], { lit: true, T: a, shut: [[-1, 0.2], [1, 0.2]] }); attic(C.F, W(0, 7.5, 0.65, 0.9), { T: a }); C.F.beam(-1.6, 2.85, 1.6, 2.87, 0.03, 0.24, 0.2, a, 0.02); C.F.beam(-1.6, C.yg + 0.1, 1.6, C.yg + 0.1, 0.03, 0.2, 0.16, a, 0.02); corners(C, 3.2, 4.8, 2.8, C.yg, a);
  });
  lean(k, 0.034, 0.016, 1, 0.14); sub(k, 1.55, 0.35, 0, () => {
    const dr = W(-0.75, 1.05, 0.9, 1.95), w1 = W(0.6, 1.5, 0.85, 0.75), s = [W(-0.3, 1.6, 0.8, 0.8)]; const C = cottage(k, { w: 3.1, d: 4.9, stone: 0.7, axis: 'z', L: 6.3, over: [0.85, 0.1], col: 0xd9b27c, T: b, holes: { F: [dr, w1], R: s }, roof: { Y: 6.9, drop: 4.2, sheer: 0.45, sag: 0.34, flare: 0.65, tiles: UMBER, prow: 0.8 } });
    door(C.F, dr, { col: 0xa06a3a, T: b }); win(C.F, w1, { lit: true, T: b }); win(C.R, s[0], { lit: true, T: b }); attic(C.F, W(0.1, 4.0, 0.8, 0.75), { lit: true, T: b, shut: [[1, 0.7]] }); C.F.beam(-1.55, 2.85, 1.55, 2.78, 0.03, 0.24, 0.2, b, 0.06); corners(C, 3.1, 4.9, 0.7, 2.9, b);
  });
  k.warp = null; chimney(k, 0.15, -1.2, 1.0, 0.9, 5, 10.6, T.smoke, 0.36); k.tint = null; const z = 3.25; k.box(1.5, 0.07, 0.36, WOOD, 2.35, 0.45, z, 0, -0.04, 0.02, 0.1, 1); for (const s of [-1, 1]) k.box(0.1, 0.43, 0.3, b, 2.35 + s * 0.55, 0.22, z, 0, 0, 0, 0.1, 1); T.solid(2.0, z, 0.3); T.solid(2.7, z, 0.3); // 같이 앉는 긴 의자
}

// 석공: 온통 돌집. 옆에 짓다 만 담과 다듬던 돌
function mason(k, h, T) {
  start(k, h); lean(k, 0.004, 0.0); const oak = OAK[1], dr = W(-0.9, 1.15, 1.1, 2.2, 0.5), w1 = W(1.25, 1.65, 0.95, 0.8), s1 = W(0, 1.75, 0.65, 0.85);
  sub(k, -0.3, -0.3, 0, () => { const C = cottage(k, { w: 5.4, d: 4.4, stone: 9, size: 0.54, axis: 'x', L: 6.7, over: [0.55, 0.55], col: 0x9d9585, T: oak, holes: { F: [dr, w1], R: [s1], L: [s1] }, roof: { Y: 5.7, drop: 2.9, sheer: 0.3, sag: 0.1, tiles: SLATE, row: 0.46, prow: 0 } }); door(C.F, dr, { col: 0x5f5348 }); win(C.F, w1, { lit: true, T: oak, stone: true }); for (const g of [C.R, C.L]) { win(g, s1, { T: oak, stone: true, lit: g === C.R }); for (const a of [-1, 1]) for (let i = 0; i < 7; i++) { const t = i / 7, x = a * lerp(2.25, 0.1, t); const q = g.p(x, g.top(x) + 0.12, 0.0); k.box(0.46, 0.26, 0.5, pick(k, RIVER_STONE), q.x, q.y, q.z, 0, g.f, 0, 0.1, 3); } } chimney(k, 2.2, -0.2, 1.1, 1.1, 2.6, 6.9, T.smoke, 0.42); }); // 박공 위 계단 돌
  k.warp = k.tint = null; const R = k.R; for (let i = 0; i < 7; i++) { const n = [5, 5, 4, 4, 3, 2, 1][i]; for (let j = 0; j < n; j++) lump(k, pick(k, RIVER_STONE), 3.55, 0.14 + j * 0.29, -2.0 + i * 0.52 + (j % 2) * 0.2, 0.26, 0.2, 0.37, 0, 3, 0.16); } for (let i = 0; i < 6; i++) T.solid(3.55, -2 + i * 0.6, 0.35);
  for (const [x, y, z, r] of [[1.3, 0.24, 2.9, 0.1], [2.1, 0.24, 3.0, -0.1], [1.65, 0.7, 2.95, 0.25]]) k.box(0.72, 0.44, 0.5, 0xb9b09d, x, y, z, 0, r, 0, 0.08, 3); beam(k, V(1.2, 0.95, 2.95), V(1.55, 1.0, 3.05), 0.04, 0.04, 0x9a7650); k.box(0.13, 0.1, 0.1, IRON, 1.6, 1.0, 3.07, 0, 0.3, 0, 0, 6); T.solid(1.3, 2.9, 0.4); T.solid(2.1, 3.0, 0.4);
  k.box(0.95, 1.15, 0.26, 0xb5ac99, 2.95, 0.56, 2.75, -0.12, -0.25, 0, 0.04, 3); sub(k, 2.95, 2.75, -0.25, () => { k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 18), 0xc3baa7, 0, 0.66, 0.13, R90 - 0.12, 0, 0, 0, 3); for (let i = 0; i < 7; i++) { const t = i / 10 * TAU; k.box(0.06, 0.14, 0.06, 0xc3baa7, sin(t) * 0.31, 0.66 + cos(t) * 0.31, 0.13, -0.12, 0, -t, 0, 3); } }); T.solid(2.95, 2.75, 0.5); // 새기다 만 태양
  for (let i = 0; i < 16; i++) lump(k, 0xb5ac99, 1.3 + R() * 2.2, 0.03, 3.2 + R() * 0.6, 0.05 + R() * 0.05, 0.04, 0.06, R() * 3, 3);
}

// 양조장: 술통이 드나드는 넓은 문, 김을 빼는 지붕 위 환기탑
function brewery(k, h, T) {
  start(k, h); lean(k, -0.014, 0.008, 1, 0.07); const oak = OAK[0], dr = W(-1.35, 1.3, 1.9, 2.5, 0.75), w1 = W(1.45, 1.95, 0.95, 0.7), s1 = [W(0.3, 2.0, 0.75, 0.7)];
  const C = cottage(k, { w: 6.2, d: 5.2, stone: 1.7, size: 0.46, axis: 'x', L: 7.5, over: [0.7, 0.8], col: 0xe4cfa2, T: oak, holes: { F: [dr, w1], R: s1, L: s1 }, roof: { Y: 7.0, drop: 4.0, sheer: 0.4, sag: 0.3, flare: 0.5, tiles: RED, prow: 0.9 } }); door(C.F, dr, { col: 0x5d4a38 }); win(C.F, w1, { lit: true, T: oak }); win(C.R, s1[0], { T: oak }); win(C.L, s1[0], { lit: true, T: oak }); for (const g of [C.R, C.L]) { attic(g, W(-0.1, 4.4, 0.8, 0.8), { T: oak, lit: g === C.R }); g.beam(-2.6, C.yg, 2.6, C.yg + 0.03, 0.03, 0.22, 0.18, oak, 0.05); }
  const vy = 6.75; for (const x of [-0.75, 0.75]) for (const z of [-0.5, 0.5]) post(k, x - 0.3, z, vy - 0.7, vy + 0.95, 0.13, oak); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(1.5, 0.15, 0.04, 0x6b513a, -0.3, vy + 0.2 + i * 0.2, s * 0.5, s * 0.6, 0, 0, 0.12, 1); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) k.box(0.31, 0.04, 0.38, pick(k, RED), -1.3 + i * 0.33, vy + 1.5 - j * 0.23, s * (0.14 + j * 0.27), s * 0.66, 0, 0, 0.14, 4); smokeAt(k, T, -0.3, vy + 1.6, 0); // 환기탑
  k.warp = k.tint = null; const big = (x, z, r, len, ry) => sub(k, x, z, ry, () => { const N = 16, b = t => r * (0.86 + 0.14 * sin(t * PI)); for (let i = 0; i < N; i++) { const f = i / N * TAU, g = new THREE.BoxGeometry(len, 0.05, 1, 6, 1, 1), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const q = b(p.getX(j) / len + 0.5); p.setY(j, p.getY(j) + q); p.setZ(j, p.getZ(j) * 2 * q * Math.tan(PI / N) * 0.97); } g.computeVertexNormals(); k.put(g, 0x94683f, new THREE.Matrix4().makeRotationX(f).setPosition(0, r + 0.2, 0), 0.18, 1); } for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.04, 20).rotateZ(R90), 0xa67c50, s * (len / 2 - 0.08), r + 0.2, 0, 0, 0, 0, 0.05, 1); for (const t of [0.06, 0.28, 0.72, 0.94]) k.add(new THREE.CylinderGeometry(b(t) + 0.035, b(t) + 0.035, 0.07, 24, 1, true).rotateZ(R90), 0x45464a, (t - 0.5) * len, r + 0.2, 0, 0, 0, 0, 0.05, 6); for (const s of [-1, 1]) k.box(0.16, 0.36, r * 1.7, oak, s * len * 0.28, 0.17, 0, 0, 0, 0, 0.1, 1); });
  big(1.75, 3.35, 0.62, 1.5, 0.05); T.solid(1.35, 3.35, 0.65); T.solid(2.15, 3.35, 0.65); T.barrel(k, 3.2, 3.2, 0); T.solid(3.2, 3.2, 0.35); for (const s of [-1, 1]) beam(k, V(-1.35 + s * 0.35, 0.06, 2.8), V(-1.35 + s * 0.35, 0.05, 4.0), 0.12, 0.08, WOOD, 0, V(0, 1, 0)); // 통을 굴리는 받침
}

// 양치기: 풀이 자란 흙지붕의 낮고 긴 돌집. 옆에 엮은 울타리
function shepherd(k, h, T) {
  start(k, h); lean(k, 0.01, 0.0, 1, 0.12); const oak = OAK[1], R = k.R, dr = W(-0.6, 0.98, 0.9, 1.85), w1 = W(1.3, 1.35, 0.7, 0.6), s1 = W(0.1, 1.4, 0.6, 0.6);
  sub(k, -0.3, -0.35, 0, () => {
    const C = cottage(k, { w: 5.6, d: 4.1, stone: 9, size: 0.44, axis: 'x', L: 6.9, over: [0.6, 0.8], col: 0xb9a988, T: oak, holes: { F: [dr, w1], L: [s1], R: [s1] }, roof: { Y: 4.7, drop: 2.65, sheer: 0.2, sag: 0.3, flare: 0.5, tiles: TURF, row: 0.34, prow: 0.6 } }); door(C.F, dr, { col: 0x80603f, T: oak, split: true }); win(C.F, w1, { lit: true, T: oak }); win(C.L, s1, { T: oak }); win(C.R, s1, { lit: true, T: oak }); chimney(k, -1.9, -0.2, 0.8, 0.8, 3, 5.5, T.smoke, 0.3);
    for (let i = 0; i < 230; i++) { const s = R() < 0.6 ? 1 : -1, f = C.rf.frame(R() * 1.9 - 0.95, 0.05 + R() * 0.9, s); for (let j = 0; j < 3; j++) k.add(new THREE.ConeGeometry(0.03, 0.22 + R() * 0.22, 3), pick(k, [0x7f9445, 0x6c8038, 0x97a052]), f.P.x + (R() - 0.5) * 0.1, f.P.y + 0.13, f.P.z + (R() - 0.5) * 0.1, (R() - 0.5) * 0.8, R() * 3, (R() - 0.5) * 0.8, 0.12, 9); } // 지붕에 자란 풀
  });
  k.warp = k.tint = null; const weave = (x0, z0, x1, z1) => { const n = 6; for (let i = 0; i <= n; i++) post(k, lerp(x0, x1, i / n), lerp(z0, z1, i / n), -0.1, 1.05 + R() * 0.12, 0.07, oak); const dx = (x1 - x0) / n, dz = (z1 - z0) / n, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; for (let r = 0; r < 9; r++) for (let i = 0; i < n; i++) { const s = (i + r) % 2 ? 1 : -1; beam(k, V(x0 + dx * i - nx * 0.04 * s, 0.1 + r * 0.1, z0 + dz * i - nz * 0.04 * s), V(x0 + dx * (i + 1) + nx * 0.04 * s, 0.1 + r * 0.1, z0 + dz * (i + 1) + nz * 0.04 * s), 0.055, 0.04, 0x8d7553); } for (let i = 0; i < 4; i++) T.solid(lerp(x0, x1, (i + 0.5) / 4), lerp(z0, z1, (i + 0.5) / 4), 0.3); };
  weave(1.1, 3.3, 3.5, 3.1); weave(3.5, 3.1, 3.6, 0.8); for (const [x, y, z, s] of [[2.0, 0.3, 2.65, 1], [2.6, 0.28, 2.5, 0.9], [2.3, 0.7, 2.6, 0.8]]) for (let q = 0; q < 5; q++) lump(k, 0xe9e2d0, x + cos(q * 1.3) * 0.15 * s, y + sin(q * 2) * 0.07, z + sin(q * 1.3) * 0.13 * s, 0.25 * s, 0.22 * s, 0.22 * s, q, 5, 0.05); // 깎은 양털
  beam(k, V(-1.85, 0, 2.35), V(-2.05, 1.95, 1.95), 0.045, 0.045, 0xa58459); k.add(new THREE.TorusGeometry(0.13, 0.022, 5, 12, PI * 1.2), 0xa58459, -2.16, 1.97, 1.94, 0, 0, -0.3, 0, 1);
}

// 예배당: 마을에서 가장 높은 배 모양 지붕. 종탑은 왼쪽 앞 모서리에 나중에 세웠습니다
function chapel(k, h, T) {
  start(k, h); lean(k, 0.005, 0.0, 1, 0.05); const oak = OAK[1], pale = 0xf0e8d4, p0 = 0.55, dr = W(0.75, p0 + 1.4, 1.65, 2.8, 0.8), lan = [-2.6, 0, 2.6].map(a => W(a, 3.1, 0.65, 2.1));
  const C = cottage(k, { w: 6.6, d: 8.8, stone: 1.5, dressed: true, axis: 'z', L: 10.6, over: [0.85, 0.85], col: pale, T: oak, holes: { F: [dr], R: lan, L: lan }, roof: { Y: 11.4, drop: 6.8, sheer: 0.8, sag: 0.26, flare: 0.5, tiles: SLATE, prow: 1.7, row: 0.42 } });
  door(C.F, dr, { col: 0x3f5a72, bare: true }); surround(C.F, dr, { band: 0.34, depth: 0.34, e: 0.04 }); steps(C.F, 0.75, 2.4, p0, 3); for (const g of [C.R, C.L]) { lan.forEach(q => { win(g, q, { lit: true, T: oak, stone: true }); surround(g, q, { band: 0.22, depth: 0.26, e: 0.05 }); }); for (const a of [-4.1, -1.3, 1.3, 4.1]) { for (const [y, hh, e] of [[0.8, 1.7, 0.85], [2.2, 1.2, 0.55]]) { let q = y - hh / 2; const n = Math.round(hh / 0.42); for (let i = 0; i < n; i++) { g.add(block(k.R, 0.6 + k.R() * 0.04, hh / n - 0.014, e, 1.2), a, q + hh / n / 2, e / 2, pick(k, PALE), 0, 0, 0.07, DRESSED); q += hh / n; } } g.add(block(k.R, 0.72, 0.16, 0.72, 1.3), a, 2.86, 0.26, pick(k, PALE), 0.12, 0, 0.05, DRESSED); } }
  // 태양 창: 둥근 유리와 손으로 깎은 나무 살
  const a0 = 0.75, y0 = 5.6; C.F.add(new THREE.CylinderGeometry(1.0, 1.0, 0.1, 30), a0, y0, 0.0, 0x2b3742, R90, 0, 0, 11); for (let i = 0; i < 15; i++) { const t = i / 15 * TAU, g = block(k.R, 1, 0.26, 0.2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const q = t + p.getX(j) * (TAU / 15 - 0.012), r = 1.13 + p.getY(j); p.setX(j, sin(q) * r); p.setY(j, cos(q) * r); } g.computeVertexNormals(); C.F.add(g, a0, y0, 0.04, pick(k, PALE), 0, 0, 0.07, DRESSED); } // 창을 두른 돌 C.F.add(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 18), a0, y0, 0.08, 0xc9962f, R90, 0, 0.03, 1); for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; C.F.box(0.07, 0.62, 0.08, a0 + sin(t) * 0.66, y0 + cos(t) * 0.66, 0.07, oak, -t, 0.08, 1); }
  C.F.beam(-3.25, C.yg, 3.25, C.yg + 0.04, 0.02, 0.26, 0.18, oak, 0.06); C.F.beam(-1.5, 8.35, 1.5, 8.35, 0.02, 0.2, 0.15, oak, 0.05); beam(k, C.F.p(3.2, 1.5, 0), C.F.p(3.18, C.yg, 0), 0.26, 0.24, oak);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 9; j++) C.F.box(0.34, 0.07, 0.06, a0 - 1.3 + j * 0.325, 3.78 + i * 0.2 + (j % 2) * 0.08, 0.03, 0x5f7f93, (j % 2 ? -1 : 1) * 0.42, 0.06, 1); // 문 위 물결
  sub(k, -2.75, 4.45, 0, () => {
    const s = 2.7, top = 9.2, o = W(0, 6.8, 0.45, 1.1), G = box4(k, s, s, 0, top, { F: [o], L: [o] }, 0.46, true); for (const g of [G.F, G.L]) { win(g, o, { T: oak, stone: true }); surround(g, o, { band: 0.2, depth: 0.24, e: 0.05 }); } for (const [y, q] of [[1.5, 0.16], [5.75, 0.14], [top, 0.3]]) for (const f of [0, PI, R90, -R90]) for (const a of [-0.5, 0.5]) face(k, f, s / 2).add(block(k.R, s / 2 + q / 2, 0.2, 0.3, 1.2), a * (s / 2 + q / 2), y, q / 2 - 0.06, pick(k, PALE), 0, 0, 0.06, DRESSED); k.box(s, 0.18, s, 0x9b917f, 0, top, 0, 0, 0, 0, 0.04, DRESSED); for (const a of [-1, 1]) for (const b of [-1, 1]) { post(k, a * 1.12, b * 1.12, top, top + 1.95, 0.24, oak, a * 0.04); } for (const f of [0, PI, R90, -R90]) { const g = face(k, f, 1.12); g.beam(-1.3, top + 1.95, 1.3, top + 1.95, 0, 0.22, 0.22, oak, -0.03); g.beam(-1.1, top + 0.55, 1.1, top + 0.55, 0, 0.1, 0.1, oak); for (const q of [-1, 1]) g.beam(q * 1.05, top + 1.25, q * 0.45, top + 1.85, 0, 0.12, 0.12, oak, q * 0.06); }
    k.add(new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.36, -0.1], [0.4, -0.4], [0.56, -0.62], [0, -0.6]].map(p => new THREE.Vector2(...p)).reverse(), 18), 0xb08a3e, 0, top + 1.75, 0, 0, 0, 0, 0.03, 6); spire(k, 0, top + 2.0, 0, 1.75, 4.9, SLATE, 4, 0.4);
    const y = top + 7.35; k.add(new THREE.CylinderGeometry(0.035, 0.05, 1.3, 7), IRON, 0, y - 0.1, 0, 0, 0, 0.03, 0, 6); k.add(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 20), 0xc9962f, 0, y + 0.55, 0, R90, 0, 0, 0.03, 6); for (let i = 0; i < 10; i++) { const t = i / 10 * TAU; k.box(0.05, i % 2 ? 0.16 : 0.24, 0.05, 0xc9962f, sin(t) * 0.38, y + 0.55 + cos(t) * 0.38, 0, 0, 0, -t, 0.03, 6); }
    G.F.add(new THREE.CylinderGeometry(0.62, 0.64, 0.1, 24), 0, 4.6, 0.12, 0xcfc6b0, R90, 0, 0.02, 3); for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; G.F.box(0.05, i % 3 ? 0.08 : 0.15, 0.03, sin(t) * 0.5, 4.6 + cos(t) * 0.5, 0.18, 0x3b3d42, -t, 0, 6); } G.F.beam(0, 4.6, 0.12, 4.98, 0.2, 0.045, 0.03, IRON); G.F.beam(0, 4.6, 0.24, 4.5, 0.2, 0.05, 0.03, IRON); // 시계
  });
  k.warp = k.tint = null;
}

// 물레방앗간: 강 쪽은 깊은 돌 기초, 위는 물보라를 막는 널벽
function mill(k, h, T) {
  start(k, h); lean(k, 0.016, 0.01, -1, 0.08); const oak = OAK[1], dr = W(0.7, 1.35, 1.0, 2.05), f1 = W(-1.55, 1.7, 0.65, 0.75), f2 = W(0, 4.7, 0.9, 1.0), s2 = W(-1.2, 1.75, 0.7, 0.75), l1 = W(0.2, 1.75, 0.8, 0.75);
  const C = cottage(k, { w: 5.8, d: 4.6, y0: -1.8, stone: 2.15, size: 0.5, axis: 'z', L: 6.2, over: [0.65, 0.65], clad: 'FBRL', board: 0x8d7558, T: oak, holes: { F: [f1, f2], B: [f2], R: [dr, s2], L: [l1] }, roof: { Y: 7.7, drop: 4.5, sheer: 0.45, sag: 0.3, flare: 0.5, tiles: UMBER, prow: 1 } });
  door(C.R, dr, { col: 0x5c7068, T: oak }); steps(C.R, 0.7, 1.15, 0.3, 2); win(C.F, f1, { lit: true, T: oak, stone: true }); win(C.R, s2, { lit: true, T: oak }); win(C.L, l1, { T: oak }); attic(C.F, f2, { lit: true, T: oak, shut: [[-1, 0.5]] }); attic(C.B, f2, { T: oak }); for (const g of [C.F, C.B]) g.beam(-2.95, 2.2, 2.95, 2.22, 0.06, 0.24, 0.16, oak, -0.04); chimney(k, -1.7, -1.2, 0.85, 0.8, 4.2, 8.3, T.smoke);
  beam(k, V(0, 6.2, -2.2), V(0, 6.28, -3.7), 0.18, 0.18, oak, 0, V(1, 0, 0)); rope(k, V(0, 6.15, -3.5), V(0.05, 4.5, -3.5), 0.02); k.warp = k.tint = null; sack(k, 0.05, -3.5, 4.2); // 끌어 올리는 밀가루 자루
  k.add(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 24), 0xa9a08f, 3.15, 0.58, 1.35, 0, 0, R90 - 0.16, 0.04, 3); k.add(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12), 0x2a241e, 3.16, 0.58, 1.35, 0, 0, R90 - 0.16, 0, 3); T.solid(3.15, 1.35, 0.5); sack(k, 3.3, -1.75); sack(k, 3.45, -2.2); T.solid(3.4, -2.0, 0.45);
}
export const HOMES = { keeper, fisher, dyer, herbalist, carpenter, potter, barn, elder, granny, granary, twins, mason, brewery, shepherd, chapel, mill };
