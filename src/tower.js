// 언덕 위 망루: 초원을 살피고 깃발로 마을에 알리던 탑. 위쪽이 안으로 무너져 내려 문 안이 돌무더기로 막혔습니다.
// 벽은 두께 0.6m의 고리로 쌓고, 돌마다 아랫돌이 받치는지 확인합니다. 떠 있는 돌이나 깃대가 생기지 않습니다.
import * as THREE from 'three';
import { face } from './houses.js';
import { quarried, split, surround, slab, RIVEN } from './masonry.js';
import { textured } from './shared.js';
import { PI, TAU, sin, cos, abs, min, max, hypot, height, smooth, addSolid, rng } from './world.js';

const T = 0.6, RO = y => 3.06 - 0.052 * max(0, y); // 벽 두께, 위로 갈수록 좁아지는 바깥 반지름
const HIGH = 0.97, TOP = a => 7.7 + 2.5 * cos(a - HIGH); // 가장 높이 남은 쪽과 남은 벽 높이
const STONE = [0xa19d91, 0x959287, 0xaaa598, 0x8c8a80, 0x9b9689], pick = (R, l) => l[Math.floor(R() * l.length)];
const DOOR = { w: 1.2, h: 2.2, y: 0.1, band: 0.3 }, SLITS = [[PI + 0.95, 3.3], [PI - 1.15, 4.4], [0.35, 6.9]]; // 화살 구멍 [방향, 높이]
const FLOOR = 6.1;

// 둥근 벽에 맞게 휜 돌 하나. 보이는 면이 +z
// trim(옆, 위)은 문 아치에 맞춰 깎는 함수 (아치와 벽돌 사이에 틈이 없게)
function curved(R, w, h, r, d = T, trim = null, rough = 0.12) {
  const g = quarried(R, w, h, d, rough, true), p = g.attributes.position, m = r - d / 2;
  for (let i = 0; i < p.count; i++) { if (trim) { const [u, v] = trim(p.getX(i), p.getY(i)); p.setX(i, u); p.setY(i, v); } const a = p.getX(i) / r, q = m + p.getZ(i); p.setX(i, sin(a) * q); p.setZ(i, cos(a) * q - m); }
  g.computeVertexNormals(); return g;
}
// 돌 뒤의 회반죽: 벽 두께 가운데에 돌보다 조금 크게 넣어, 돌 사이 틈으로 탑 안이나 하늘이 비치지 않게 합니다(틈이 벽을 뚫어 화질을 낮추면 밝은 선으로 보였습니다)
function backing(w, h, r, d, trim) {
  const g = new THREE.BoxGeometry(w, h, 0.12, max(2, Math.ceil(w / 0.3)), 1, 1), p = g.attributes.position, m = r - d / 2;
  for (let i = 0; i < p.count; i++) { if (trim) { const [u, v] = trim(p.getX(i), p.getY(i)); p.setX(i, u); p.setY(i, v); } const a = p.getX(i) / r, q = m + p.getZ(i); p.setX(i, sin(a) * q); p.setZ(i, cos(a) * q - m); }
  g.computeVertexNormals(); return g;
}
const MORTAR = 0x5f5a50;

export function makeTower(k, at) {
  const R = k.R, rot = 0.5, y0 = height(at.x, at.z), C0 = cos(rot), S0 = sin(rot), G = 3; k.at(at.x, y0, at.z, rot);
  const world = (x, z) => [at.x + x * C0 + z * S0, at.z - x * S0 + z * C0], ground = (x, z) => height(...world(x, z)) - y0;
  const LIM = DOOR.w / 2 + DOOR.band - 0.03, YS = DOOR.y + DOOR.h - DOOR.w / 2, fit = (a, yc, r) => { const c = (a - PI) * r; return (x, y) => { const u = c + x, v = yc + y - YS; if (v <= 0) return [abs(u) < LIM ? (u < 0 ? -LIM : LIM) - c : x, y]; const q = hypot(u, v); return q >= LIM || q < 0.01 ? [x, y] : [u / q * LIM - c, v / q * LIM + YS - yc]; }; };
  // 회반죽은 따로 정한 난수를 써서 돌의 모양과 색이 예전과 같게 둡니다
  const mR = rng(4417), back = (a, w, y, h, r, d, trim) => { const keep = k.R; k.R = mR; k.add(backing(w + 0.012, h + 0.01, r, d, trim), MORTAR, sin(a) * (r - d / 2), y + h / 2, cos(a) * (r - d / 2), 0, a, 0, 0.05, RIVEN); k.R = keep; };
  const put = (a, p, t, y, h, r, d, tone) => { const trim = abs(a - PI) < 0.7 && y > 0 && y < YS + LIM ? fit(a, y + h / 2, r) : null; k.add(curved(R, (t - p) / G * r - 0.014, h - 0.014, r, d, trim), pick(R, STONE), sin(a) * (r - d / 2), y + h / 2, cos(a) * (r - d / 2), 0, a, 0, tone, RIVEN); back(a, (t - p) / G * r, y, h, r, d, trim); };

  // 벽: 가로줄은 수평을 지키고 돌의 너비만 다릅니다. 길이는 반지름 G인 고리 위의 값으로 셉니다
  const ringLen = TAU * G, ys = DOOR.y + DOOR.h - DOOR.w / 2, holesAt = (y, h) => {
    const l = [], m = y + h * 0.92, rx = DOOR.w / 2 + DOOR.band - 0.03, q = m < ys ? rx : m < ys + rx ? Math.sqrt(rx * rx - (m - ys) ** 2) : 0; if (q) l.push([PI, q]);
    for (const [a, s] of SLITS) if (y + h / 2 > s && y + h / 2 < s + 0.85) l.push([a, 0.085]); return l.map(([a, q]) => [a * G - q * G / RO(y), a * G + q * G / RO(y)]);
  };
  const over = (spans, p, t) => { let s = 0; for (const o of [-ringLen, 0, ringLen]) for (const [a, b] of spans) s += max(0, min(t, b + o) - max(p, a + o)); return s; };
  { let prev = []; for (const [p, t] of split(R, 0, ringLen, 1.1)) put((p + t) / 2 / G, p, t, -0.5, 0.62, RO(0) + 0.14, T + 0.2, 0.08); // 땅에 묻힌 굵은 기초
    let y = 0.12, spans = [[0, ringLen]]; while (y < 10.6) {
      const h = 0.36 + 0.09 * R(), r = RO(y + h / 2), start = R() * 0.8, joints = [...prev, ...prev.map(q => q + ringLen), ...prev.map(q => q - ringLen)], kept = [], hs = holesAt(y, h); prev = [];
      for (const [p0, t0] of split(R, start, start + ringLen, 0.8, joints)) {
        prev.push(t0 % ringLen); let parts = [[p0, t0]]; for (const o of [0, ringLen]) for (const [a, b] of hs) parts = parts.flatMap(([p, t]) => [[p, min(t, a + o)], [max(p, b + o), t]]).filter(([p, t]) => t - p > 0.1);
        for (const [p, t] of parts) { const a = (p + t) / 2 / G; if (y + h > TOP(a) + (R() - 0.5) * 0.9 || (y > 3.4 && over(spans, p, t) < (t - p) * (hs.length ? 0.45 : 0.62))) continue; kept.push([p, t]); put(a, p, t, y, h, r, T, 0.10); }
      }
      spans = kept; y += h;
    } }

  // 문: 벽 두께만큼 깊은 문설주와 맞물린 아치, 닳은 문턱
  surround(face(k, PI, RO(1)), { a: 0, y: DOOR.y + DOOR.h / 2, w: DOOR.w, h: DOOR.h, arch: DOOR.w / 2 }, { band: DOOR.band, depth: T + 0.1, e: -0.31, tint: STONE, sill: false });
  slab(k, 1.75, 0.95, 0.2, 0, 0.06, -2.95, 0, 0, 0, RIVEN); slab(k, 1.5, 0.5, 0.2, 0.06, ground(0, -3.65) + 0.01, -3.65, 0, 0.04, 0, RIVEN);

  // 안쪽: 무너져 내린 돌과 흙. 뒤로 갈수록 높이 쌓였고 문턱까지 흘러나왔습니다
  const heap = (x, z) => 0.12 + 1.75 * smooth(-2.75, 0.5, z) + 0.12 * sin(x * 3.1 + z * 2) * smooth(-3, -1.5, z) + 0.06 * sin(x * 7 - z * 5);
  { const rings = new THREE.RingGeometry(0.02, 2.62, 36, 14).rotateX(-PI / 2), p = rings.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heap(p.getX(i), p.getZ(i))); rings.computeVertexNormals(); k.add(rings, 0x5d5545, 0, 0, 0, 0, 0, 0, 0, 3); }
  const rubble = (x, y, z, s, sink = 0.25) => k.add(quarried(R, s * (1.1 + 0.7 * R()), s * 0.75, s * (0.7 + 0.3 * R()), 0.14, true), pick(R, STONE), x, y + s * (0.375 - sink), z, (R() - 0.5) * 0.7, R() * TAU, (R() - 0.5) * 0.6, 0.12, RIVEN);
  for (let i = 0; i < 46; i++) { const a = R() * TAU, r = 1.95 * Math.sqrt(R()), x = sin(a) * r, z = cos(a) * r; rubble(x, heap(x, z), z, 0.26 + 0.24 * R()); }
  for (const [x, z, s] of [[-0.30, -2.35, 0.46], [0.28, -2.15, 0.52], [0.05, -1.75, 0.5], [-0.36, -1.7, 0.42], [0.40, -2.72, 0.30], [-0.12, -2.8, 0.26]]) rubble(x, heap(x, z), z, s, 0.2);
  for (const [x, y, z, ry, rz, l] of [[0.25, 1.55, -1.1, 0.5, 0.62, 2.6], [-0.55, 1.5, -0.9, 2.2, 0.45, 2.2]]) k.add(new THREE.BoxGeometry(l, 0.19, 0.17), 0x5e4a38, x, y, z, 0.2, ry, rz, 0.1, 1); // 내려앉은 들보

  // 2층 마루: 높이 남은 벽 쪽만 들보에 걸려 남았습니다. d는 높은 벽 쪽, u는 그 옆
  const hx = sin(HIGH), hz = cos(HIGH), inner = RO(FLOOR) - T, P = (u, d) => [hx * d + hz * u, hz * d - hx * u];
  for (const d of [-0.15, 0.75, 1.55]) { const half = Math.sqrt((inner + 0.3) ** 2 - d * d), [x, z] = P(0, d); k.add(new THREE.BoxGeometry(half * 2, 0.22, 0.18), 0x5e4a38, x, FLOOR - 0.15, z, 0, HIGH, 0, 0.1, 1); }
  for (let i = 0; i < 17; i++) { const w = 2 * inner / 17, u = (i + 0.5) * w - inner, end = Math.sqrt(max(0, (inner + 0.06) ** 2 - u * u)), from = -0.28 - 0.5 * R() ** 2 + (R() < 0.2 ? 0.95 : 0); if (end - from < 0.3) continue; const [x, z] = P(u, (from + end) / 2); k.add(new THREE.BoxGeometry(w - 0.014, 0.05, end - from), pick(R, [0x75604a, 0x84694c, 0x6b5640]), x, FLOOR - 0.015 + 0.006 * R(), z, 0, HIGH, 0, 0.15, 1); }

  // 깃대: 마루에 서고, 높이 남은 벽 안쪽에 쇠고리 둘로 묶었습니다
  const mr = RO(9.6) - T - 0.12, mx = hx * mr, mz = hz * mr, H = 13.1; k.add(new THREE.CylinderGeometry(0.045, 0.068, H - FLOOR, 10, 6), 0x7a6248, mx, (H + FLOOR) / 2, mz, 0, 0, 0, 0.05, 1);
  for (const y of [7.3, 9.0]) { const gap = RO(y) - T - mr + 0.12; for (const e of [-0.03, 0.03]) k.add(new THREE.TorusGeometry(0.076, 0.013, 6, 16), 0x3b3d42, mx, y + e, mz, PI / 2, 0, 0, 0.05, 6); k.add(new THREE.BoxGeometry(0.05, 0.09, gap), 0x3b3d42, hx * (mr + 0.06 + gap / 2), y, hz * (mr + 0.06 + gap / 2), 0, HIGH, 0, 0.05, 6); }
  k.add(new THREE.SphereGeometry(0.07, 12, 8), 0x6b5640, mx, H + 0.04, mz, 0, 0, 0, 0.05, 1);
  for (const y of [H - 0.14, H - 0.98]) k.add(new THREE.TorusGeometry(0.056, 0.012, 5, 14), 0xb59a64, mx, y, mz, PI / 2 + 0.15, 0, 0, 0.1, 5); // 깃발을 묶은 줄

  // 밖으로 떨어진 돌: 벽이 낮게 무너진 쪽에 몰려 있습니다
  for (let i = 0; i < 24; i++) { const a = HIGH + PI + (R() + R() + R() - 1.5) * 1.15, r = 3.75 + 3.2 * R() ** 1.6, x = sin(a) * r, z = cos(a) * r; if (abs(x) < 0.9 && z < 0) continue; rubble(x, ground(x, z), z, 0.28 + 0.34 * R(), 0.28); }
  addSolid(at.x, at.z, 3.12); const [fx, fz] = world(mx, mz); return flag(fx, y0 + H - 0.12, fz);
}

// 바람에 나부끼는 깃발. 깃대에 묶인 쪽은 움직이지 않습니다
function flag(x, y, z) {
  const L = 1.5, W = 0.88, NX = 18, NY = 6, g = new THREE.PlaneGeometry(L, W, NX, NY), p = g.attributes.position, R = rng(31), c = document.createElement('canvas'); c.width = 384; c.height = 224; const q = c.getContext('2d');
  q.fillStyle = '#a23f2e'; q.fillRect(0, 0, 384, 224); for (let i = 0; i < 240; i++) { q.fillStyle = R() < 0.5 ? 'rgba(214,150,116,.07)' : 'rgba(60,20,16,.07)'; q.beginPath(); q.ellipse(R() * 384, R() * 224, 8 + R() * 36, 3 + R() * 10, 0, 0, TAU); q.fill(); } // 볕에 바랜 얼룩
  q.strokeStyle = 'rgba(70,22,16,.7)'; q.lineWidth = 2; q.setLineDash([8, 5]); q.strokeRect(9, 9, 400, 206); q.setLineDash([]);
  q.globalCompositeOperation = 'destination-out'; for (let b = 0; b < 224;) { const w = 5 + R() * 14, h = 4 + R() ** 3 * 62; q.beginPath(); q.moveTo(385, b); q.lineTo(384 - h, b + w / 2); q.lineTo(385, b + w); q.fill(); b += w; } // 해진 끝
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(g, textured(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.92, alphaTest: 0.5 }), 'cloth', { size: 0.17, k: 0.7, tone: 0.8 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  const wind = hypot(0.9, 0.5), dx = 0.9 / wind, dz = 0.5 / wind;
  const update = time => {
    const gust = 0.75 + 0.25 * sin(time * 0.7) * sin(time * 0.43 + 1), turn = 0.16 * sin(time * 0.5);
    const ax = dx * cos(turn) - dz * sin(turn), az = dx * sin(turn) + dz * cos(turn);
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = i / NX, v = j / NY, s = u * L, w = (0.13 * sin(s * 4.6 - time * 6.2 + v * 0.9) + 0.05 * sin(s * 9 - time * 9.5 - v * 2)) * smooth(0, 0.5, u) * gust, e = 0.045 + s * (0.97 - 0.05 * gust); p.setXYZ(j * (NX + 1) + i, ax * e - az * w, -v * W - u * u * (0.34 - 0.24 * gust), az * e + ax * w); }
    p.needsUpdate = true; g.computeVertexNormals();
  };
  update(0); return { mesh: m, update };
}
