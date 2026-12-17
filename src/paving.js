// 마을 바닥의 판석을 한 장씩 입체로 만듭니다. 낮은 각도에서도 돌의 높낮이와 파인 틈이 보입니다.
// 돌의 자리와 윤곽은 terrain.js 셰이더의 flags·paving과 같은 계산이라 그림과 입체가 맞물립니다. 한쪽을 고치면 다른 쪽도 고칩니다
import * as THREE from 'three';
import { shed, forget } from './shared.js';
import { PI, TAU, sin, cos, abs, min, max, lerp, smooth, hypot, rng, height, paved, pathD, openness, mask, waterY, fbm, PLAZA } from './world.js';

export const SINK = 0.026; // 틈 바닥은 원래 땅보다 이만큼 낮고, 돌 윗면은 원래 땅 높이쯤에 옵니다
export const bedded = (x, z) => smooth(0.35, 0.8, paved(x, z));
const fr = x => x - Math.floor(x), IN = 10.8, SIDE = 6.5, CHUNK = 6;
// 거리 단계(m): EASE[0]~[1]에서 촘촘한 돌이 단순한 돌 모양으로 서서히 바뀌고, [2]~[3]에서 땅으로 가라앉습니다. 다 바뀐 뒤에만 갈아 끼우므로 바뀌는 순간이 보이지 않습니다
export const EASE = [6, 17, 17, 40];
const h22 = (a, b) => { let x = fr(a * 0.1031), y = fr(b * 0.1030); const d = x * (y + 33.33) + y * (x + 33.33); x += d; y += d; return [fr((x + y) * y), fr(2 * x * x * 1.7)]; };
const rowAt = i => i + (h22(i, 1)[0] - 0.5) * 0.10, mod = (j, n) => ((j % n) + n) % n, cutAt = (j, n, s) => j + (h22(mod(j, n), s + 3)[0] - 0.5) * 0.30, zig = x => abs(fr(x) - 0.5) * 4 - 1;

// 돌 가장자리까지의 거리(m). 바깥은 음수. 닳은 귀퉁이와 깨진 귀퉁이를 포함합니다
function inside(cx, cy, hx, hy, id, K) {
  const gx = cx >= 0 ? 1 : 0, gy = cy >= 0 ? 1 : 0, k = K[gx + gy * 2], r = k[0] < 0.16 ? 0.035 + 0.085 * k[1] : 0.009, px = id[0] * 40 + gx * 9, py = id[1] * 40 + gy * 9;
  const wx = sin(cy * 16 + px) + 0.65 * sin(cy * 39 + py * 1.7) + 0.35 * sin(cy * 97 + px * 2.3), wy = sin(cx * 14 + py) + 0.65 * sin(cx * 43 + px * 1.7) + 0.35 * sin(cx * 97 + py * 2.3);
  const qx = abs(cx) - hx + r + wx * 0.0024, qy = abs(cy) - hy + r + wy * 0.0024; let d = r - hypot(max(qx, 0), max(qy, 0)) - min(max(qx, qy), 0);
  if (k[0] > 0.945) { const ax = hx - abs(cx), ay = hy - abs(cy), t = ax - ay; d = min(d, ax * 0.8 + ay * 0.6 - 0.05 - 0.10 * k[1] + 0.012 * zig(t * 8 + k[1] * 9) + 0.006 * zig(t * 23)); }
  return d;
}
// 쪼갠 바위 면의 높낮이(m). a는 굴곡의 세기, d는 가장자리까지의 거리. 가운데는 크게 솟고 패이며, 깎은 가장자리로 갈수록 잦아들어 네모 윤곽이 반듯하게 남습니다
export function relief(x, y, seed, d, a) {
  const b = fbm(x * 4.2 + seed, y * 4.2 - seed, 3) * 8, step = (Math.floor(b) + smooth(0.45, 0.95, fr(b))) / 8; // 결을 따라 층지게 떨어진 면을 섞습니다
  return ((b / 8 * 0.45 + step * 0.55 - 0.5) * a + (fbm(x * 9 - seed, y * 9 + seed, 2) - 0.5) * a * 0.40) * (0.06 + 0.94 * smooth(0.005, 0.10, d));
}
// 가장자리는 촘촘하고 가운데는 성긴 눈금 (-h ~ h)
function marks(h, step) { const a = [-h, -h + 0.009, -h + 0.045], n = max(2, Math.round((2 * h - 0.09) / step)); for (let i = 1; i < n; i++) a.push(-h + 0.045 + i / n * (2 * h - 0.09)); return [...a, h - 0.045, h - 0.009, h]; }

export function makePaving(mat) {
  const group = new THREE.Group(), R = rng(733), chunks = new Map(); group.name = 'paving';
  // at(cx, cy): 돌 안의 좌표(m)를 세상 좌표로. half(cy): 그 줄에서의 반쪽 너비
  const stone = (zone, at, half, hy, id, K, step) => {
    const C = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => at(a * half(b * hy), b * hy)), mid = at(0, 0);
    const lost = ([x, z]) => zone !== 'round' && (hypot(x - PLAZA.x, z - PLAZA.z) < IN || (zone === 'side' && abs(x) < SIDE) || (zone === 'mid' && abs(x) > SIDE)); if (C.every(lost)) return;
    const pv = C.map(([x, z]) => paved(x, z)); if (max(...pv) < 0.3) return;
    const h = C.map(([x, z]) => height(x, z)), op = C.map(([x, z]) => openness(x, z)), pd = C.map(([x, z]) => min(9, pathD(x, z))), up = min(6, h[0] - waterY(...mid)), m2 = mask(...mid, 2), m3 = mask(...mid, 3);
    const key = Math.floor(mid[0] / CHUNK) + ',' + Math.floor(mid[1] / CHUNK), G = chunks.get(key) ?? chunks.set(key, { pos: [], info: [], msk: [], idx: [], low: [], to: [], toN: [], bed: [], parts: [] }).get(key);
    const us = marks(half(0), step), vs = marks(hy, step), U = us.length, V = vs.length, o = G.pos.length / 3, mix = (q, a, b) => lerp(lerp(q[0], q[1], a), lerp(q[2], q[3], a), b);
    // 돌마다 놓인 높이와 기울기가 조금씩 다르고, 열에 하나는 조금 꺼졌습니다
    const lift = -0.002 + (R() - 0.5) * 0.009 - (R() < 0.1 ? 0.005 : 0), tx = (R() - 0.5) * 0.014, ty = (R() - 0.5) * 0.018, seed = R() * 90;
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const cy = vs[j], hx = half(cy), cx = us[i] / half(0) * hx, a = i / (U - 1), b = j / (V - 1), fa = (cx / hx + 1) / 2, fb = (cy / hy + 1) / 2; let [x, z] = at(cx, cy), seam = 9; // seam: 다른 무늬와 만나 잘린 선까지의 거리
      if (zone !== 'round') { seam = max(0, zone === 'side' ? abs(x) - SIDE : SIDE - abs(x)); if (seam === 0) x = Math.sign(x || 1) * SIDE; const dx = x - PLAZA.x, dz = z - PLAZA.z, r = hypot(dx, dz); seam = min(seam, max(0, r - IN - 0.008)); if (r < IN + 0.008) { x = PLAZA.x + dx / r * (IN + 0.008); z = PLAZA.z + dz / r * (IN + 0.008); } }
      const d = inside(cx, cy, hx, hy, id, K), rim = a === 0 || a === 1 || b === 0 || b === 1, p = mix(pv, fa, fb), k = smooth(0.35, 0.8, p), g = mix(h, fa, fb);
      const lump = relief(x, z, seed, min(d, seam), 0.175), raw = (lift + tx * cx + ty * cy) * smooth(0, 0.1, seam) + lump - 0.006 * (1 - smooth(0, 0.03, d)), top = raw < 0 ? -0.02 * (1 - Math.exp(raw / 0.02)) : raw; // 패인 곳이 밑의 땅(-SINK)보다 낮아지면 땅이 비쳐 보입니다
      const solid = rim ? 0 : smooth(-0.003, 0.009, d); G.pos.push(x, g + lerp(-SINK - 0.02, top, solid * k) - (1 - k) * 0.01, z); G.info.push(mix(pd, fa, fb), up, mix(op, fa, fb)); G.msk.push(m2, m3, p); G.bed.push(g - SINK * k - 0.006);
    }
    const weave = (out, I, J) => { for (let j = 0; j < J.length - 1; j++) for (let i = 0; i < I.length - 1; i++) { const a = o + J[j] * U + I[i], c = o + J[j] * U + I[i + 1], b = o + J[j + 1] * U + I[i], d = o + J[j + 1] * U + I[i + 1]; if (zone === 'side') out.push(a, c, b, c, d, b); else out.push(a, b, c, c, b, d); } };
    G.parts.push([o, U, V, [0, 1, U >> 1, U - 2, U - 1], [0, 1, V >> 1, V - 2, V - 1], us, vs]);
    weave(G.idx, [...us.keys()], [...vs.keys()]); weave(G.low, [0, 1, U >> 1, U - 2, U - 1], [0, 1, V >> 1, V - 2, V - 1]); // 먼 돌은 같은 점 가운데 몇 개만 씁니다
  };
  const row = (zone, H, i, part, span) => {
    let b0 = rowAt(i) * H, b1 = rowAt(i + 1) * H, L = lerp(0.72, 1.02, h22(i, 5)[0]), s = i, n = 4096; const off = h22(i, 9)[0] * 7, round = zone === 'round';
    if (part) { if (part === 1) { b1 = b0 + 0.24; L = 1.15; s = i + 53; } else b0 += 0.24; }
    if (round && b1 > IN) b1 = IN; const v = (b0 + b1) / 2, hy = (b1 - b0) / 2 - 0.008; if (hy < 0.04) return; if (round) n = max(5, Math.floor(PI * (b0 + b1) / L + 0.5));
    const j0 = round ? 0 : Math.floor(span[0] / L + off) - 1, j1 = round ? n - 1 : Math.floor(span[1] / L + off) + 1;
    for (let j = j0; j <= j1; j++) {
      const c0 = cutAt(j, n, s), c1 = cutAt(j + 1, n, s), um = (c0 + c1) / 2, id = h22(mod(j, n) + 11, s + 17), K = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => h22(mod(j, n) + 41 + a * 3, s + 71 + b * 5));
      if (round) stone(zone, (cx, cy) => { const r = v + cy, t = (um / n - 0.5) * TAU + cx / r; return [PLAZA.x + sin(t) * r, PLAZA.z + cos(t) * r]; }, cy => (c1 - c0) * TAU * (v + cy) / n / 2 - 0.008, hy, id, K, 0.065);
      else { const u = (um - off) * L, hx = (c1 - c0) * L / 2 - 0.008; stone(zone, zone === 'side' ? (cx, cy) => [v + cy - 31, u + cx - 31] : (cx, cy) => [u + cx, v + cy], () => hx, hy, id, K, 0.085); }
    }
  };
  for (let i = 4; i < 18; i++) if (i === 5 || i === 13) { row('round', 0.6, i, 1); row('round', 0.6, i, 2); } else row('round', 0.6, i, 0);
  for (let i = Math.floor(-65 / 0.54); i < -14 / 0.54; i++) row('mid', 0.54, i, 0, [-SIDE, SIDE]);
  for (let i = Math.floor(-12 / 0.54); i < 73 / 0.54; i++) if (abs((i + 0.5) * 0.54 - 31) > SIDE - 0.6) row('side', 0.54, i, 0, [-34, 17]);
  for (const [key, G] of chunks) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(G.info, 3)); g.setAttribute('aMask', new THREE.Float32BufferAttribute(G.msk, 3)); g.setIndex(G.idx); g.computeVertexNormals(); g.computeBoundingSphere(); const full = g.index, low = new THREE.BufferAttribute(new Uint32Array(G.low), 1); // 법선은 촘촘한 돌에서 구해 둘 다 씁니다
    settle(g, G); g.computeBoundingBox(); g.boundingSphere.radius += 0.1; shed(g); low.onUpload(forget);
    const m = new THREE.Mesh(g, mat), b = g.boundingBox; m.receiveShadow = true; m.renderOrder = -1; m.userData = { b, full, low }; group.add(m); // 땅보다 먼저 그려서 가려진 땅은 계산하지 않습니다
  }
  group.lod = cam => { for (const m of group.children) { const u = m.userData, d = hypot(max(u.b.min.x - cam.x, cam.x - u.b.max.x, 0), max(u.b.min.z - cam.z, cam.z - u.b.max.z, 0)), ix = d < EASE[1] ? u.full : u.low; m.visible = d < EASE[3]; if (m.geometry.index !== ix) m.geometry.setIndex(ix); } };
  return group;
}

// 점마다 '단순한 돌에서의 자리와 법선', '땅까지 내려갈 높이'를 구해 둡니다. 셰이더(terrain.js)가 거리에 따라 그쪽으로 옮깁니다
function settle(g, G) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, to = new Float32Array(n * 3), toN = new Float32Array(n * 3), bed = new Float32Array(n);
  for (const [o, U, V, I, J, us, vs] of G.parts) {
    const cell = (L, i) => { let k = 0; while (k < L.length - 2 && i > L[k + 1]) k++; return k; };
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const ci = cell(I, i), cj = cell(J, j), i0 = I[ci], i1 = I[ci + 1], j0 = J[cj], j1 = J[cj + 1], s = (us[i] - us[i0]) / (us[i1] - us[i0]), t = (vs[j] - vs[j0]) / (vs[j1] - vs[j0]);
      const a = o + j0 * U + i0, c = o + j0 * U + i1, b = o + j1 * U + i0, d = o + j1 * U + i1, w = s + t <= 1 ? [[a, 1 - s - t], [c, s], [b, t]] : [[d, s + t - 1], [b, 1 - s], [c, 1 - t]], v = o + j * U + i; // weave가 자른 세모와 같은 세모 안에서 섞습니다
      for (let q = 0; q < 3; q++) { let p = 0, m = 0; for (const [e, f] of w) { p += P[e * 3 + q] * f; m += N[e * 3 + q] * f; } to[v * 3 + q] = p - P[v * 3 + q]; toN[v * 3 + q] = m - N[v * 3 + q]; }
      bed[v] = G.bed[v] - P[v * 3 + 1] - to[v * 3 + 1];
    }
  }
  g.setAttribute('aTo', new THREE.BufferAttribute(to, 3)); g.setAttribute('aToN', new THREE.BufferAttribute(toN, 3)); g.setAttribute('aBed', new THREE.BufferAttribute(bed, 1));
}
