// 넓은잎나무의 잎: 종류마다 다른 잎 모양을 잔가지 단위로 그리고, 접히고 휘어진 판과 낱잎으로 나무를 채웁니다.
import * as THREE from 'three';
import { rng, TAU, sin, cos, sqrt, hypot, lerp, smooth, max, min } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;

// ---------- 잎 모양 ----------
// t 잎자루 쪽(0)에서 끝(1)까지, 가운데 맥에서 가장자리까지의 너비
const SHAPE = [
  t => 0.29 * sin(PI * t ** 1.2) ** 0.6 * (0.88 + 0.15 * cos(t * TAU * 3.4 + 0.5)), // 참나무: 둥글게 패인 잎
  t => 0.27 * sin(PI * t ** 0.85) ** 0.85 * (1 + 0.10 * ((t * 11) % 1)), // 느릅나무: 톱니가 있는 달걀 모양
  t => (t < 0.24 ? 0.40 * sin(t / 0.24 * PI / 2) ** 0.7 : 0.40 * (1 - (t - 0.24) / 0.76) ** 0.85), // 포플러: 세모에 가까운 넓은 잎
  t => 0.25 * sin(PI * t ** 0.9) ** 0.6, // 덤불: 작고 둥근 잎
];
const byte = v => max(0, min(255, v)) | 0, code = (v, x, y) => `rgb(${byte(v)},${byte(128 + 127 * x)},${byte(128 + 127 * y)})`;

// 잎 한 장. 빨강에는 밝기, 초록과 파랑에는 그 자리가 기운 방향을 담습니다. 명암은 그리지 않고 빛이 만들게 합니다
function leaf(g, shape, R, x, y, a, l, v) {
  const tx = (R() - 0.5) * 0.8, ty = (R() - 0.5) * 0.8, ca = cos(a), sa = sin(a), N = 26, wide = 0.85 + 0.3 * R();
  g.save(); g.translate(x, y); g.rotate(a);
  g.strokeStyle = code(v * 0.8, 0, 0); g.lineWidth = max(1.5, l * 0.025); g.beginPath(); g.moveTo(-l * 0.14, 0); g.lineTo(l * 0.1, 0); g.stroke();
  for (const s of [1, -1]) {
    const gr = g.createLinearGradient(0, 0, l, 0), at = k => code(v * lerp(0.93, 1.04, k), tx + sa * s * 0.34 + ca * lerp(-0.25, 0.5, k), ty - ca * s * 0.34 + sa * lerp(-0.25, 0.5, k));
    for (const k of [0, 0.5, 1]) gr.addColorStop(k, at(k)); g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= N; i++) { const t = i / N; g.lineTo(l * t, s * l * wide * (SHAPE[shape](t) || 0)); } g.lineTo(0, -s * 0.6); g.closePath(); g.fill();
    if (l > 60) { g.strokeStyle = code(v * 0.90, tx, ty); g.lineWidth = l * 0.007; for (let i = 1; i < 6; i++) { const t = i / 6.5, w = SHAPE[shape](min(1, t + 0.13)) * wide * 0.82; g.beginPath(); g.moveTo(l * t, 0); g.lineTo(l * (t + 0.13), s * l * w); g.stroke(); } }
  }
  g.strokeStyle = code(v * 1.12, tx, ty); g.lineWidth = max(1.2, l * 0.014); g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore();
}

// 잔가지 두 가지와 낱잎 한 장
export const CELL = { twigA: [0, 0], twigB: [1, 0], one: [0, 1] };
export function leafAtlas(shape, seed) {
  const S = 1024, H = S / 2, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), R = rng(seed); g.lineCap = 'round';
  const cell = (k, draw) => { g.save(); g.beginPath(); g.rect(k[0] * H + 10, k[1] * H + 10, H - 20, H - 20); g.clip(); g.translate(k[0] * H, k[1] * H); draw(); g.restore(); };
  const size = [0.215, 0.20, 0.19, 0.17][shape] * H, pairs = [7, 8, 7, 8][shape];
  for (const k of [CELL.twigA, CELL.twigB]) cell(k, () => {
    const bow = (R() - 0.5) * 70, sx = t => H / 2 + bow * sin(t * PI), sy = t => 16 + t * (H - 36 - size);
    g.strokeStyle = code(96, 0, 0); g.lineWidth = 6; g.beginPath(); g.moveTo(sx(0), sy(0)); for (let i = 1; i <= 8; i++) g.lineTo(sx(i / 8), sy(i / 8)); g.stroke();
    // 뒤쪽 잎은 조금 어둡게 먼저, 앞쪽 잎은 잔가지를 따라 어긋나게
    for (const back of [1, 0]) for (let i = 0; i < pairs; i++) for (const s of [-1, 1]) {
      const t = (i + 0.15 + (s > 0 ? 0.45 : 0) + back * 0.3) / pairs, open = lerp(1.15, 0.5, t) + (R() - 0.5) * 0.6 + back * 0.25, far = back ? size * 0.5 * R() : 0;
      if (R() < 0.10 || t > 1) continue; leaf(g, shape, R, sx(t) + s * far * sin(open), sy(t) + far * cos(open), PI / 2 - s * open, size * (0.78 + 0.4 * R()) * (1 - 0.15 * t), back ? 158 + 26 * R() : 196 + 44 * R());
    }
    leaf(g, shape, R, sx(1), sy(1), PI / 2 + (R() - 0.5) * 0.4, size, 226);
  });
  cell(CELL.one, () => leaf(g, shape, R, H / 2, 70, PI / 2, H - 90, 222));
  const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) { d.data[i] = 190; d.data[i + 1] = d.data[i + 2] = 128; }
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ---------- 거리에 따라 줄이기 ----------
// 멀어져도 다른 나무로 갈아 끼우지 않습니다. 잎 판마다 순번(0~0.85)이 있어서, 멀어질수록 순번이 뒤인 것부터 서서히 작아져 사라지고
// 남은 것은 그만큼 서서히 커집니다(셰이더 GROW). 단계별 모양은 이미 다 작아진 판을 빼기만 한 것이라 바뀌어도 그림이 같습니다.
const TIERS = [0, 18, 32, 55];
const keep = (d, base) => max(base, (1 + max(0, d - 12) / 13) ** -1.05);
export const tierAt = d => (d < TIERS[1] ? 0 : d < TIERS[2] ? 1 : d < TIERS[3] ? 2 : 3);
// rate 거리를 얼마나 빨리 느끼는지(작은 덤불은 크게), base 끝까지 남는 비율, end 이 거리에서 완전히 사라짐
export const GROW = ({ rate = 1, base, end }) => `float ld=distance(instanceMatrix[3].xz,cameraPosition.xz);${base ? `
      { float k=max(${base.toFixed(3)},pow(1.+max(0.,ld*${rate.toFixed(3)}-12.)/13.,-1.05)),f=clamp((k-aLod.x)/(.15*k),0.,1.);
        transformed=aPivot+(transformed-aPivot)*mix(1.,pow(k,-.53),aLod.y)*f; }` : ''}${end ? `
      transformed*=1.-smoothstep(${(end * 0.8).toFixed(1)},${end.toFixed(1)},ld);` : ''}`;
// cards: { rank, full, coarse } 판마다의 순번과 삼각형
export function nested(attrs, cards, base) {
  const make = ids => { const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(ids); return g; };
  cards.sort((a, b) => a.rank - b.rank);
  return { tiers: TIERS.map((from, i) => { const k = i ? keep(from - 7, base) : 1, ids = []; for (const c of cards) { if (c.rank >= k) break; for (const q of i > 1 ? c.coarse : c.full) ids.push(q); } return make(ids); }),
    shade: make(cards.filter(c => c.shut).flatMap(c => c.coarse)) };
}
export const attributes = l => Object.fromEntries(Object.entries(l).map(([k, [a, n]]) => [k, new THREE.Float32BufferAttribute(a, n)]));

// ---------- 나무 채우기 ----------
// clumps 잎 뭉치 [x, y, z, 반지름], len 잔가지 길이, one 낱잎 길이, shut 그림자를 만드는 판의 비율
export function canopy(clumps, seed, { len, dense = 1, one = 0.15, flat = 0.78, base = 0.12, shut = 0.13 }) {
  const R = rng(seed), pos = [], nor = [], uv = [], col = [], pivot = [], lod = [], cards = [];
  const n = V(0, 0, 0), q = V(0, 0, 0), u = V(0, 0, 0), v = V(0, 0, 0), p = V(0, 0, 0), m = V(0, 0, 0), e = V(0, 0, 0), f = V(0, 0, 0);
  let cx = 0, cy = 0, cz = 0, lo = 1e9, hi = -1e9, wide = 0.1;
  for (const b of clumps) { cx += b[0] / clumps.length; cy += b[1] / clumps.length; cz += b[2] / clumps.length; lo = min(lo, b[1] - b[3]); hi = max(hi, b[1] + b[3]); }
  for (const b of clumps) wide = max(wide, hypot(b[0] - cx, b[2] - cz) + b[3] * 0.6);
  // 휘어진 판 하나. p 뿌리 쪽, v 뻗는 방향, u 너비 방향, q 앞면. fold 가운데가 접힌 정도, droop 끝이 처지는 정도
  const card = (L, W, box, fold, droop, NT, tone, dark, b, rank, grow) => {
    const k0 = pos.length / 3, px = p.x + v.x * L * 0.5 + n.x * L * 0.28, py = p.y + v.y * L * 0.5 + n.y * L * 0.28, pz = p.z + v.z * L * 0.5 + n.z * L * 0.28, // 바깥쪽을 붙들고 안으로 커져서 윤곽이 부풀지 않습니다
      out = q.dot(n) < 0 ? -1 : 1;
    for (let i = 0; i <= NT; i++) for (const s of [-1, 0, 1]) {
      const t = i / NT, lift = Math.abs(s) * fold * W - droop * L * t * t;
      e.copy(p).addScaledVector(v, L * t).addScaledVector(u, s * W).addScaledVector(q, lift);
      // 밝기는 판마다 하나가 아니라 점마다: 나무 속과 뭉치 속으로 들어갈수록 어둡게
      const deep = min(1, hypot((e.x - cx) / wide, (e.y - cy) / ((hi - lo) * 0.55), (e.z - cz) / wide)), ty = (e.y - lo) / (hi - lo), in1 = hypot(e.x - b[0], (e.y - b[1]) / flat, e.z - b[2]) / b[3], up = (e.y - b[1]) / b[3];
      const ao = (0.34 + 0.66 * smooth(0.25, 1, deep)) * lerp(0.64, 1, ty) * lerp(0.56, 1.06, smooth(0.35, 1.05, in1)) * lerp(0.84, 1.05, smooth(-0.8, 0.7, up)) * tone;
      m.set((e.x - cx) / wide, (e.y - cy) / (hi - lo) * 1.6 + 0.35, (e.z - cz) / wide).normalize().multiplyScalar(0.55).addScaledVector(n, 0.6);
      f.copy(q).addScaledVector(v, 2 * droop * t).addScaledVector(u, -s * fold).normalize(); m.addScaledVector(f, 0.55 * out).normalize();
      pos.push(e.x, e.y, e.z); nor.push(m.x, m.y, m.z); col.push(ao, ao, ao); pivot.push(px, py, pz); lod.push(rank, grow);
      uv.push((box[0] + 0.5 + s * 0.5 * box[2]) / 2, (box[1] + lerp(0.02, 0.98, t)) / 2);
    }
    const strip = step => { const l = []; for (let i = 0; i < NT; i += step) for (let s = 0; s < 2; s++) { const a = k0 + i * 3 + s, c = a + 3 * step; l.push(a, a + 1, c + 1, a, c + 1, c); } return l; };
    cards.push({ rank, shut: dark, full: strip(1), coarse: strip(NT) });
  };
  let turn = 0; // 순번을 고르게 흩어, 줄어들 때 한쪽만 비지 않게
  for (const b of clumps) {
    const [x, y, z, r] = b, count = max(3, Math.round((26 * r * r + 9) * dense)), tone = 0.9 + 0.2 * R();
    for (let i = 0; i < count; i++) {
      const h = 1 - 2 * (i + 0.5) / count, a = i * 2.39996 + R() * 0.7, s = sqrt(1 - h * h), edge = i % 4 === 0, k0 = edge ? 0.72 + 0.28 * R() : 0.35 + 0.6 * sqrt(R()); n.set(cos(a) * s, h, sin(a) * s);
      q.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.5).add(n); q.y += 0.35; q.normalize();
      v.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.6).addScaledVector(n, edge ? 1.5 : 0.5); if (edge) q.set(R() - 0.5, 0.5 + R(), R() - 0.5); // 네 장에 한 장은 바깥으로 뻗어 윤곽을 만듭니다
      u.crossVectors(v, q).normalize(); v.crossVectors(q, u).normalize(); q.normalize(); u.crossVectors(v, q).normalize();
      const L = len * (0.75 + 0.5 * R()), box = R() < 0.5 ? CELL.twigA : CELL.twigB;
      p.set(x + n.x * r * k0, y + n.y * r * flat * k0, z + n.z * r * k0).addScaledVector(v, -L * 0.3);
      card(L, L * 0.42, [...box, 0.96], 0.22 + 0.3 * R(), 0.10 + 0.28 * R(), 2, tone * (0.93 + 0.14 * R()), R() < shut, b, 0.85 * ((turn++ * 0.618034) % 1), 1);
    }
    // 낱잎: 뭉치 겉에 한 장씩 흩어져 가장자리가 잎으로 끝나게 합니다
    for (let i = 0; i < count * 0.55; i++) {
      const a = R() * TAU, h = 2 * R() - 1, s = sqrt(1 - h * h), k0 = 0.86 + 0.32 * R(); n.set(cos(a) * s, h, sin(a) * s);
      q.set(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.9).addScaledVector(n, 0.7); q.y += 0.4; q.normalize(); v.set(R() - 0.5, R() - 0.8, R() - 0.5).addScaledVector(n, 0.5); u.crossVectors(v, q).normalize(); v.crossVectors(q, u).normalize(); u.crossVectors(v, q).normalize();
      const L = one * (0.75 + 0.5 * R()); p.set(x + n.x * r * k0, y + n.y * r * flat * k0, z + n.z * r * k0);
      card(L, L * 0.40, [...CELL.one, 0.80], 0.25, 0.25, 1, tone * 1.04, false, b, 0.45 + 0.4 * R(), 0);
    }
  }
  return nested(attributes({ position: [pos, 3], normal: [nor, 3], uv: [uv, 2], color: [col, 3], aPivot: [pivot, 3], aLod: [lod, 2] }), cards, base);
}
