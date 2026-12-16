// 다듬은 돌(마름돌) 쌓기. 다리, 분수, 예배당처럼 공들여 지은 곳에 씁니다.
// 규칙: 가로줄은 지키고, 돌의 너비와 이음매와 깨진 모서리만 돌마다 다릅니다. 줄까지 흐트러지면 돌무더기로 보입니다
import * as THREE from 'three';
import { PI, TAU, sin, cos, abs, min, max, lerp, height, paved, hypot } from './world.js';
import { SPOUTS } from './fountain.js';
import { relief } from './paving.js';

export const DRESSED = 12, RIVEN = 14, PALE = [0xcfc6b2, 0xc6bca8, 0xd8cfbc, 0xbdb5a4, 0xcbbfa6, 0xc3bdb0];
const R90 = PI / 2, pick = (R, l) => l[Math.floor(R() * l.length)];

// 반듯하게 켠 돌 하나. 면은 평평하고, 일부만 모서리가 닳거나 귀퉁이가 깨졌습니다. 넓은 면이 ±z를 봅니다
// rough: 쪼갠 그대로 둔 윗면의 높낮이(m)
export function block(R, w, h, d, wear = 1, rough = 0.003) {
  const g = new THREE.BoxGeometry(w, h, d, 5, 4, 1), p = g.attributes.position, b = min((R() < 0.22 ? 0.034 : 0.016) * wear, w * 0.2, h * 0.2), hw = w / 2, hh = h / 2, key = new Map();
  const cx = R() < 0.5 ? -1 : 1, cy = R() < 0.5 ? -1 : 1, big = R() < 0.14 * wear ? 0.05 + 0.07 * R() : 0; // 일곱에 하나는 한 귀퉁이가 크게 떨어져 나갔습니다
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = Math.round((x / w + 0.5) * 5), v = Math.round((y / h + 0.5) * 4), s = Math.sign(z), id = u * 100 + v * 10 + (s > 0 ? 1 : 0); let n = key.get(id); if (!n) key.set(id, n = [R(), R(), R()]);
    x = [-hw, -hw + b, -w * 0.16, w * 0.16, hw - b, hw][u]; y = [-hh, -hh + b, (n[2] - 0.5) * h * 0.2, hh - b, hh][v]; const rim = u === 0 || u === 5 || v === 0 || v === 4;
    if (rim) { z -= s * min(d * 0.3, b * (0.8 + 0.3 * n[0])); if (n[1] < 0.04 * wear) { if (u === 0 || u === 5) x *= 1 - 0.02 / hw; if (v === 0 || v === 4) y *= 1 - 0.018 / hh; } } else z += s * (n[0] - 0.5) * rough * wear;
    if (big && s > 0) { const q = Math.hypot(x - cx * hw, y - cy * hh); if (q < big + b) { z -= min(d * 0.35, (big + b - q) * 0.6); } }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
// 채석한 돌 하나: 네모는 반듯하게 깎고, 보이는 면(+z)은 쪼갠 바위 그대로 둡니다. both면 뒷면도 거칩니다
export function quarried(R, w, h, d, rough = 0.06, both = false) {
  const nx = max(4, Math.round(w / 0.075)), ny = max(3, Math.round(h / 0.075)), g = new THREE.BoxGeometry(w, h, d, nx, ny, 1), p = g.attributes.position, hw = w / 2, hh = h / 2, s0 = R() * 90, b = 0.011, snap = (v, half, n) => { const i = Math.round((v / half + 1) / 2 * n); return i === 1 ? -half + b : i === n - 1 ? half - b : v; };
  const worn = R() < 0.16 ? [R() < 0.5 ? -1 : 1, R() < 0.5 ? -1 : 1, 0.05 + 0.06 * R()] : null; // 여섯에 하나는 귀퉁이가 닳았습니다
  for (let i = 0; i < p.count; i++) {
    const s = Math.sign(p.getZ(i)), x = snap(p.getX(i), hw, nx), y = snap(p.getY(i), hh, ny), e = min(hw - abs(x), hh - abs(y)); let z = d / 2 - (e < 0.001 ? b * 0.9 : 0);
    if (s > 0 || both) z += relief(x + (s < 0 ? 30 : 0), y, s0, e, rough); if (worn && s > 0) { const q = hypot(x - worn[0] * hw, y - worn[1] * hh); if (q < worn[2]) z -= min(d * 0.35, (worn[2] - q) * 0.6); }
    p.setXYZ(i, x, y, s * z);
  }
  if (!both) g.setIndex([...g.index.array].slice(0, g.groups[5].start)); // 안 보이는 뒷면은 뺍니다
  g.computeVertexNormals(); return g;
}
// 한 줄을 너비가 다른 돌로 나눕니다. 아랫줄 이음매(prev) 바로 위는 피합니다
export function split(R, a0, a1, len, prev = []) {
  const out = []; let a = a0; while (a < a1 - 0.02) { let w = len * (0.62 + 0.8 * R()); if (prev.some(q => abs(q - a - w) < 0.09)) w += 0.16; if (a1 - a - w < len * 0.45) w = a1 - a; out.push([a, a + w]); a += w; } return out;
}
// 벽면 F(houses.js의 face)에 마름돌을 쌓습니다
export function ashlar(F, a0, a1, y0, y1, holes = [], { row = 0.42, len = 0.78, depth = 0.10, tint = PALE, clear, rock = 0 } = {}) {
  const R = F.k.R, n = max(1, Math.round((y1 - y0) / row)), hs = Array.from({ length: n }, () => 0.82 + 0.36 * R()), sum = hs.reduce((a, b) => a + b, 0); let y = y0, prev = [];
  for (const q of hs) {
    const rh = q / sum * (y1 - y0); let runs = [[a0, a1]]; for (const h of holes) if (y + rh * 0.85 > h.y - h.h / 2 && y + rh * 0.15 < h.y + h.h / 2) runs = runs.flatMap(([p, e]) => [[p, min(e, h.a - h.w / 2)], [max(p, h.a + h.w / 2), e]]).filter(([p, e]) => e - p > 0.06);
    if (clear) { const l = []; let s = null; for (let a = a0; a <= a1 + 0.001; a += 0.06) { const ok = clear(a, y, rh); if (ok && s === null) s = a; if (s !== null && (!ok || a + 0.06 > a1)) { if (a - s > 0.12) l.push([s, a]); s = null; } } runs = l; }
    const joints = []; for (const [s, e] of runs) for (const [p, t] of split(R, s, e, len, prev)) {
      joints.push(t); const w = t - p, two = R() < 0.07 && rh > 0.3; // 가끔 얇은 돌 두 장으로 한 줄을 채웁니다
      for (const [yy, hh] of two ? [[y + rh * 0.27, rh * 0.54], [y + rh * 0.77, rh * 0.46]] : [[y + rh / 2, rh]]) F.add(rock ? quarried(R, w - 0.014, hh - 0.014, depth, rock) : block(R, w - 0.012 - 0.008 * R(), hh - 0.012 - 0.006 * R(), depth), (p + t) / 2, yy, depth / 2 - 0.045 + (R() - 0.5) * 0.008, pick(R, tint), (R() - 0.5) * 0.004, (R() - 0.5) * 0.003, 0.07, rock ? RIVEN : DRESSED);
    }
    prev = joints; y += rh;
  }
}
// 둥근 문과 창을 두르는 돌: 아래는 문설주, 위는 부채꼴로 맞물린 아치. band 테의 너비
export function surround(F, { a, y, w, h, arch = 0 }, { band = 0.27, depth = 0.24, e = 0.02, tint = PALE, sill = true } = {}) {
  const R = F.k.R, y0 = y - h / 2, ys = y + h / 2 - arch, put = (g, x, yy, rz = 0) => F.add(g, x, yy, e, pick(R, tint), 0, rz, 0.06, DRESSED);
  for (const s of [-1, 1]) { let q = y0; while (q < ys - 0.02) { let hh = 0.34 + 0.26 * R(); if (ys - q - hh < 0.2) hh = ys - q; const b = band * (R() < 0.45 ? 1.35 : 1); put(block(R, b, hh - 0.014, depth), a + s * (w / 2 + b / 2 + 0.005), q + hh / 2); q += hh; } }
  if (!arch) { put(block(R, w + band * 2.3, 0.26, depth + 0.04), a, ys + 0.135); return; }
  const rx = w / 2, n = max(5, Math.round((rx + arch) * PI / 2 / 0.3) | 1); let t = PI; const ws = Array.from({ length: n }, (_, i) => i === n >> 1 ? 1.15 : 0.85 + 0.3 * R()), sum = ws.reduce((p, q) => p + q, 0);
  ws.forEach((q, i) => { const dt = q / sum * PI, m = t - dt / 2; t -= dt; const key = i === n >> 1, b = band * (key ? 1.3 : 1) + 0.02 * R(), g = block(R, 1, b, depth), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const ang = m - p.getX(j) * (dt - 0.012 / rx), r = p.getY(j) + b / 2 + 0.005; p.setX(j, cos(ang) * (rx + r)); p.setY(j, sin(ang) * (arch + r)); } g.computeVertexNormals(); put(g, a, ys); });
  if (sill && y0 > 0.8) put(block(R, w + band * 2.5, 0.18, depth + 0.12), a, y0 - 0.1);
}
// 돌을 포개어 올린 기둥
export function pier(k, x, z, w, d, y0, y1, ry = 0, rh = 0.42) { const R = k.R, n = max(1, Math.round((y1 - y0) / rh)); let y = y0; for (let i = 0; i < n; i++) { const h = (y1 - y0) / n * (i === n - 1 ? 1 : 0.9 + 0.2 * R()), hh = i === n - 1 ? y1 - y : h; k.add(block(R, w * (0.97 + 0.05 * R()), hh - 0.012, d * (0.97 + 0.05 * R()), 1.2), pick(R, PALE), x, y + hh / 2, z, 0, ry + (R() - 0.5) * 0.03, 0, 0.07, DRESSED); y += hh; } }
// 바닥에 까는 돌: 넓은 면이 위를 봅니다
export const slab = (k, w, d, h, x, y, z, rx = 0, ry = 0, rz = 0, m = DRESSED) => k.add(block(k.R, w, d, h, m === RIVEN ? 1.25 : 1, m === RIVEN ? 0.026 : 0.003).rotateX(-R90), pick(k.R, PALE), x, y, z, rx, ry, rz, 0.09, m);

// ---------- 다리 ----------
export function stoneBridge(k, { L, W, deck, face }) {
  const R = k.R, tilt = z => -Math.atan2(deck(z + 0.1) - deck(z - 0.1), 0.2), arches = [[-6.3, 1.5], [0, 1.85], [6.3, 1.5]];
  for (const s of [-1, 1]) {
    const F = face(k, s * R90, W), toZ = a => -s * a;
    ashlar(F, -L, L, -2.2, 2.2, [], { row: 0.4, len: 0.8, rock: 0.16, clear: (a, y, rh) => { const z = toZ(a); if (y + rh > deck(z) + 0.02) return false; return arches.every(([c, h]) => { const q = (z - c) / 2.93, v = max(0, y + 0.55) / (h + 0.33); return q * q + v * v > 1; }); } });
    for (const [c, h] of arches) surround(F, { a: -s * c, y: -0.55 + (h - 1.65) / 2, w: 5.2, h: h + 1.65, arch: h }, { band: 0.33, depth: 0.2, e: 0.04, sill: false });
    // 다리의 곡선을 따라가는 띠돌: 가로줄로 쌓은 벽과 휜 난간이 만나는 자리를 덮습니다
    for (const [p, t] of split(R, -L, L, 0.95)) { const z = (p + t) / 2; k.add(quarried(R, t - p - 0.014, 0.44, 0.3, 0.16).rotateY(s * R90), pick(R, PALE), s * (W + 0.03), deck(z) - 0.25, z, tilt(z), 0, 0, 0.08, RIVEN); }
    // 난간 두 줄과 갓돌: 줄은 다리의 곡선을 따라가고 이음매는 어긋납니다
    let prev = []; for (let r = 0; r < 2; r++) { const l = split(R, -L, L, 0.82, prev); prev = l.map(q => q[1]); for (const [p, t] of l) { const z = (p + t) / 2; k.add(quarried(R, t - p - 0.014, 0.258, 0.32, 0.15, true).rotateY(R90), pick(R, PALE), s * W, deck(z) + 0.1 + r * 0.27, z, tilt(z), 0, 0, 0.08, RIVEN); } }
    for (const [p, t] of split(R, -L, L, 1.05)) { const z = (p + t) / 2; k.add(quarried(R, t - p - 0.014, 0.47, 0.14, 0.13).rotateX(-R90).rotateY(R90), pick(R, PALE), s * W, deck(z) + 0.56, z, tilt(z) + (R() - 0.5) * 0.006, (R() - 0.5) * 0.006, (R() - 0.5) * 0.010, 0.07, RIVEN); }
    for (const z of [-L, L]) { pier(k, s * W, z, 0.64, 0.64, deck(z) - 1.3, deck(z) + 0.88); slab(k, 0.8, 0.8, 0.15, s * W, deck(z) + 0.955, z, 0, (R() - 0.5) * 0.05); }
  }
  // 바닥: 다리를 가로지르는 줄. 사람이 많이 밟은 가운데가 조금 낮습니다
  let prev = []; for (const [p, t] of split(R, -L, L, 0.5)) { const z = (p + t) / 2, l = split(R, -1.92, 1.92, 0.64, prev); prev = l.map(q => q[1]); for (const [a, b] of l) { const x = (a + b) / 2; k.add(quarried(R, b - a - 0.016, t - p - 0.016, 0.13, 0.175).rotateX(-R90), pick(R, PALE), x, deck(z) - 0.066 + 0.018 * min(1, abs(x) / 1.3) + R() * 0.005, z, tilt(z) + (R() - 0.5) * 0.007, 0, (R() - 0.5) * 0.007, 0.08, RIVEN); } }
}
// ---------- 분수의 수조 ----------
export function basin(k, face) {
  const R = k.R; for (let i = 0; i < 8; i++) { const q = (i + 0.5) / 8 * TAU, F = face(k, q, 2.36), I = face(k, q + PI, -2.04); ashlar(F, -0.95, 0.95, -0.1, 0.66, [], { row: 0.36, len: 0.7, depth: 0.32 }); k.add(new THREE.BoxGeometry(1.8, 0.7, 0.2), 0x9b917f, sin(q) * 2.16, 0.28, cos(q) * 2.16, 0, q, 0, 0, DRESSED); ashlar(I, -0.85, 0.85, 0.04, 0.66, [], { row: 0.36, len: 0.8 });
    for (const [a, b] of split(R, -1.0, 1.0, 1.0)) { const p = F.p((a + b) / 2, 0.73, -0.14); slab(k, b - a - 0.015, 0.56, 0.15, p.x, p.y, p.z, 0, q + (R() - 0.5) * 0.015, (R() - 0.5) * 0.012); }
    const e = i / 8 * TAU; pier(k, sin(e) * 2.42, cos(e) * 2.42, 0.45, 0.45, -0.1, 0.84, e, 0.46); slab(k, 0.54, 0.54, 0.1, sin(e) * 2.42, 0.87, cos(e) * 2.42, 0, e); }
  k.add(new THREE.CylinderGeometry(2.2, 2.2, 0.06, 8), 0xa8ac9f, 0, 0.05, 0, 0, 0, 0, 0, DRESSED); // 물 밑 바닥
  for (const a of SPOUTS) { const c = cos(a), s = sin(a); for (const [w, h, u, y] of [[0.2, 0.05, 0, 2.185], [0.035, 0.075, 0.09, 2.23], [0.035, 0.075, -0.09, 2.23]]) k.add(new THREE.BoxGeometry(w, h, 0.34), 0xbfb5a2, s * 1.09 + c * u, y, c * 1.09 - s * u, 0, a, 0, 0.03, DRESSED); } // 윗그릇의 물을 흘려보내는 홈통
}
// 나무를 두른 화단 테: 길이가 다른 돌을 둥글게
export function ring(k, r, h, len) { const R = k.R; for (const [a, b] of split(R, 0, TAU, len / r)) { const t = (a + b) / 2, w = (b - a) * r; k.add(block(R, w - 0.02, h * (0.94 + 0.12 * R()), 0.34, 1.3), pick(R, PALE), sin(t) * r, h * 0.36, cos(t) * r, (R() - 0.5) * 0.05, t, 0, 0.08, DRESSED); } }
// ---------- 바닥돌 틈의 풀 ----------
// terrain.js의 paving과 같은 계산으로 (x, z)에 놓인 판석의 자리와 크기를 찾습니다. 셰이더를 고치면 여기도 고칩니다
const fr = x => x - Math.floor(x), hash = (a, b) => { let x = fr(a * 0.1031), y = fr(b * 0.1030); const d = x * (y + 33.33) + y * (x + 33.33); x += d; y += d; return fr((x + y) * y); };
function flagAt(px, pz) {
  const qx = px, qz = pz + 37, r = hypot(qx, qz), round = r < 10.8, side = !round && abs(px) >= 6.5, H = round ? 0.6 : 0.54, v = round ? r : side ? px + 31 : pz, u = round ? Math.atan2(qx, qz) / TAU + 0.5 : side ? pz + 31 : px;
  const B = i => (i + (hash(i, 1) - 0.5) * 0.10) * H; let i = Math.floor(v / H); if (v < B(i)) i--; else if (v > B(i + 1)) i++;
  let b0 = B(i), b1 = B(i + 1), L = lerp(0.72, 1.02, hash(i, 5)), s = i, n = 4096; const off = hash(i, 9) * 7; if (round && (i === 5 || i === 13)) { const m = b0 + 0.24; if (v < m) { b1 = m; L = 1.15; s = i + 53; } else b0 = m; }
  let x = u / L + off; if (round) { n = max(5, Math.floor(PI * (b0 + b1) / L + 0.5)); x = u * n; }
  const J = j => j + (hash(((j % n) + n) % n, s + 3) - 0.5) * 0.30; let j = Math.floor(x); if (x < J(j)) j--; else if (x > J(j + 1)) j++;
  const c0 = J(j), c1 = J(j + 1), vm = (b0 + b1) / 2, um = (c0 + c1) / 2, key = `${round}${side}${s},${j}`;
  if (round) { const t = (um / n - 0.5) * TAU; return { key, r, x: sin(t) * vm, z: -37 + cos(t) * vm, w: (c1 - c0) / n * TAU * vm, d: b1 - b0, ry: t }; }
  const a = (um - off) * L, w = (c1 - c0) * L; return side ? { key, r, x: vm - 31, z: a - 31, w, d: b1 - b0, ry: R90 } : { key, r, x: a, z: vm, w, d: b1 - b0, ry: 0 };
}
// 이음매를 따라 드문드문 자란 풀
export function weeds(k) {
  const R = k.R, used = new Set(), spot = town => { for (let t = 0; t < 60; t++) { const a = R() * TAU, r = 3.8 + 6.6 * R(), x = town ? sin(a) * r : (R() - 0.5) * 76, z = town ? -37 + cos(a) * r : -60 + 42 * R(); if (paved(x, z) < 0.95) continue; const f = flagAt(x, z); if (used.has(f.key) || (!town && f.r < 11.2)) continue; used.add(f.key); return f; } };
  for (let n = 0; n < 34; n++) { const f = spot(n < 14); if (!f) continue; const c = cos(f.ry), s = sin(f.ry), ox = f.w / 2 * (R() < 0.5 ? -1 : 1), oz = f.d / 2, x = f.x + c * ox + s * oz, z = f.z - s * ox + c * oz, y = height(x, z), m = 5 + Math.floor(R() * 6), q = 0.7 + 0.8 * R();
    for (let i = 0; i < m; i++) { const l = q * (0.05 + 0.045 * R()); k.add(new THREE.SphereGeometry(1, 6, 4).scale(l * 0.34, 0.005, l).translate(0, 0, l * 0.9), pick(R, [0x6f8a3c, 0x7f9a48, 0x5f7a36]), x + (R() - 0.5) * 0.05, y + 0.004, z + (R() - 0.5) * 0.05, -0.2 - 0.8 * R(), R() * TAU, 0, 0.12, 9); } }
}