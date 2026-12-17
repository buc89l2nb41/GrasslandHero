// 세계의 모양을 정하는 함수들. 땅, 풀, 물, 충돌이 모두 이 파일을 같이 씁니다.
// 지형·길·강 줄기·나무 자리·풀 밀도는 MapSmith 맵(public/map)이고, 게임에서 강폭을 넓히고 다리와 집터를 다듬습니다.
export const { sin, cos, abs, min, max, floor, sqrt, PI, hypot } = Math;
export const TAU = PI * 2;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(sin(b - a), cos(b - a));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const i = floor(x), j = floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export function fbm(x, y, n = 4) {
  let a = 0.5, s = 0, t = 0;
  for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / t;
}

// ---------- MapSmith 맵 읽기 ----------
const at = f => `${import.meta.env.BASE_URL}map/${f}`;
const [M, bin] = await Promise.all([fetch(at('map.json')).then(r => r.json()), fetch(at('map.bin')).then(r => r.arrayBuffer())]);
const N = M.n, H16 = new Uint16Array(bin, 0, N * N), MASK = new Uint8Array(bin, N * N * 2), [DX, DY] = M.dir;
export const LAKE = M.lake, HALF_MAP = M.size / 2, POIS = M.pois, POI = Object.fromEntries(M.pois.map(p => [p.id, p]));
// 게임 (x, z) → 맵의 가로(동)·세로(남) 미터
let mu = 0, mv = 0;
function toMap(x, z) { const q = z - M.shift; mu = HALF_MAP + M.village[0] - DY * x + DX * q; mv = HALF_MAP - M.village[1] - DX * x - DY * q; }
export const edge = (x, z) => { toMap(x, z); return min(mu, mv, M.size - mu, M.size - mv); }; // 맵 가장자리까지 남은 거리
export const CENTER = (() => { const a = -M.village[0], c = -M.village[1]; return { x: -DY * a + DX * c, z: DX * a + DY * c + M.shift }; })();

// 부드러운 곡면으로 높이를 읽습니다 (칸 사이가 꺾여 보이지 않게).
function base(x, z) {
  toMap(x, z);
  const u = clamp(mu / M.cell, 1, N - 2.001), v = clamp(mv / M.cell, 1, N - 2.001), i = floor(u + 0.5), j = floor(v + 0.5), a = u - i, b = v - j;
  const p = 0.5 * (0.5 - a) ** 2, q = 0.75 - a * a, r = 0.5 * (0.5 + a) ** 2, k = (j - 1) * N + i, l = k + N, m = l + N;
  return ((0.5 * (0.5 - b) ** 2) * (H16[k - 1] * p + H16[k] * q + H16[k + 1] * r) + (0.75 - b * b) * (H16[l - 1] * p + H16[l] * q + H16[l + 1] * r)
    + (0.5 * (0.5 + b) ** 2) * (H16[m - 1] * p + H16[m] * q + H16[m + 1] * r)) / 65535 * M.hmax - M.y0;
}
// 0 풀, 1 꽃, 2 바위, 3 모래 (0~1)
export function mask(x, z, c) {
  toMap(x, z);
  const u = clamp(mu / M.cell, 0, N - 1.001), v = clamp(mv / M.cell, 0, N - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = (j * N + i) * 4 + c, d = N * 4;
  return lerp(lerp(MASK[k], MASK[k + 4], a), lerp(MASK[k + d], MASK[k + d + 4], a), b) / 255;
}

// ---------- 강과 길: 선에서 떨어진 거리를 격자에 찍어 둡니다 ----------
const FN = 505, FC = M.size / (FN - 1), grid = v => new Float32Array(FN * FN).fill(v);
const gRiver = grid(40), gY = grid(LAKE), gW = grid(1), gK = grid(0), gPath = grid(12), gL = grid(0), gS = grid(0);
function stamp(x0, z0, x1, z1, R, put) {
  toMap(x0, z0); const a0 = mu / FC, b0 = mv / FC; toMap(x1, z1); const a1 = mu / FC, b1 = mv / FC, r = R / FC;
  const ex = a1 - a0, ez = b1 - b0, L = ex * ex + ez * ez || 1e-6;
  for (let j = max(0, floor(min(b0, b1) - r)); j <= min(FN - 1, max(b0, b1) + r); j++) for (let i = max(0, floor(min(a0, a1) - r)); i <= min(FN - 1, max(a0, a1) + r); i++) {
    const t = clamp(((i - a0) * ex + (j - b0) * ez) / L); put(j * FN + i, hypot(i - a0 - ex * t, j - b0 - ez * t) * FC, t, ex * (j - b0) - ez * (i - a0) < 0 ? -1 : 1);
  }
}
function read(g, x, z) {
  toMap(x, z);
  const u = clamp(mu / FC, 0, FN - 1.001), v = clamp(mv / FC, 0, FN - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * FN + i;
  return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + FN] * (1 - a) + g[k + FN + 1] * a) * b;
}
export const RIVER = []; // {x, z, y 수면, w 폭 배율, k 강(1)~호수(0), l 길이}
{
  let l = 0; const P = M.river;
  P.forEach((p, i) => {
    if (i) l += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
    RIVER.push({ x: p[0], z: p[1], y: p[2], l, w: lerp(0.38, 1, smooth(0, 34, l)), k: smooth(0.03, 0.22, p[2] - LAKE) });
  });
  for (let i = 1; i < RIVER.length; i++) {
    const a = RIVER[i - 1], b = RIVER[i];
    stamp(a.x, a.z, b.x, b.z, 30, (c, d, t, s) => { if (d >= gRiver[c]) return; gRiver[c] = d; gY[c] = lerp(a.y, b.y, t); gW[c] = lerp(a.w, b.w, t); gK[c] = lerp(a.k, b.k, t); gL[c] = lerp(a.l, b.l, t); gS[c] = s * d; });
  }
}
export const riverD = (x, z) => read(gRiver, x, z);
export const riverUV = (x, z) => [read(gL, x, z), read(gS, x, z), read(gK, x, z)]; // 강을 따라간 길이, 가운데에서 벗어난 거리, 강(1)~호수(0)
export function riverZ(x) { for (let i = 1; i < RIVER.length; i++) { const a = RIVER[i - 1], b = RIVER[i]; if (x >= a.x && x <= b.x) return lerp(a.z, b.z, (x - a.x) / (b.x - a.x || 1)); } return x < RIVER[0].x ? RIVER[0].z : RIVER.at(-1).z; }
// 이 자리의 수면 높이 (강에서 멀면 호수 높이)
export function waterY(x, z) { const d = read(gRiver, x, z); return d < 16 * read(gW, x, z) + 1 ? lerp(read(gY, x, z), LAKE, (1 - read(gK, x, z)) * smooth(5, 15, d)) : LAKE; }

export const BRIDGE = { x: 0, z: -6, half: 11.4, width: 1.75 };
export const PLAZA = { x: 0, z: -37, r: 11.4 };
// 마을 안쪽(1)에서 바깥(0)으로. 돌바닥과 땅 고르기에 같이 씁니다.
export const town = (x, z) => smooth(41, 34, abs(x)) * smooth(-15.5, -18.5, z) * smooth(-64, -57, z);
export const pathX = z => 1.6 * sin((z + 6) * 0.1) * smooth(8, 16, abs(z + 6)) * smooth(36, 22, abs(z + 6));
export const PATHS = M.roads.map(r => r.pts);
{ // 게임에서 더한 길: 광장-다리, 다리-초원, 마을 안길, 물레방아
  const main = []; for (let z = -37; z <= 8; z += 2.5) main.push([pathX(z), z]);
  const lane = []; for (let x = -32; x <= 33; x += 3) lane.push([x, PLAZA.z + 2.4 * sin(x * 0.07)]);
  PATHS.push([...main, [0.8, 13], [2.4, 20], [5.5, 28], [10, 36], [15, 42], [20, 46]], lane, [[0, -37], [0, -56]]);
}
for (const p of PATHS) for (let i = 1; i < p.length; i++) stamp(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], 11, (c, d) => { if (d < gPath[c]) gPath[c] = d; });
export function pathD(x, z) { return min(read(gPath, x, z), max(0, hypot(x - PLAZA.x, z - PLAZA.z) - PLAZA.r + 1.4)); }

// 몬스터가 들어오지 못하는 마을: 강 가운데부터 마을 쪽 땅. gate를 주면 다리 전체와 초원 쪽 어귀까지 (gate는 몸집)
export const inVillage = (x, z, gate = -1) => abs(x) < 52 && z > -76 && z < (gate >= 0 && abs(x - BRIDGE.x) < 4 + gate ? BRIDGE.z + BRIDGE.half + 1 + gate : riverZ(x));

// 돌을 깐 정도: 마을 안의 길과 광장
export const paved = (x, z) => { const t = town(x, z); return t < 0.01 ? 0 : t * smooth(4.1, 3.3, pathD(x, z)); };

// ---------- 마을 배치 (rot 0이면 앞문이 +z, 즉 강 쪽) ----------
// n 층수, kind 집 종류(houses.js와 homes.js의 설계), solid 막힌 자리 [x0, x1, z0, z1]. h는 처마 높이
export const HOUSES = [
  // 다리에서 광장으로 들어오는 길 양옆
  { x: -8.6, z: -21.6, rot: PI / 2, w: 6, d: 5.2, n: 3, kind: 'keeper', solid: [[-2.35, 2.35, -2.35, 2.35]] },
  { x: 8.6, z: -21.6, rot: -PI / 2, w: 6, d: 5.2, n: 3, kind: 'fisher', solid: [[-2.9, 2.9, -2.6, 3.0]] },
  // 광장 둘레 (모두 우물터를 바라봅니다)
  { x: 17, z: -26.2, rot: -2.14, w: 6.6, d: 5.4, n: 3, kind: 'dyer', solid: [[-3.2, 3.2, -2.7, 1.2]] },
  { x: 17, z: -43.8, rot: -1.18, w: 6.4, d: 5.4, n: 3, kind: 'herbalist', solid: [[-3.1, 1.6, -2.6, 2.6]] },
  { x: 8.4, z: -55.6, rot: -0.42, w: 5.4, d: 5, n: 2, kind: 'bakery', solid: [[-2.7, 2.7, -2.5, 2.5], [2.7, 4.3, -1.8, 1.1]] },
  { x: -8.6, z: -54.4, rot: 0.44, w: 5.8, d: 5.2, n: 3, kind: 'inn', solid: [[-2.9, 2.9, -2.6, 2.6], [-4.9, -2.9, -2.3, 1.7]] },
  { x: -16.6, z: -47.4, rot: 1.0, w: 6.6, d: 5.4, n: 2, kind: 'smithy', solid: [[0.4, 3.3, -2.7, 2.7], [-3.3, 0.4, -2.7, -0.7], [-3.3, -3.0, -0.7, 1.0]] },
  { x: -17.6, z: -30.6, rot: 1.95, w: 6, d: 5.2, n: 3, kind: 'carpenter', solid: [[-2.8, 2.8, -2.6, 0.2]] },
  // 동쪽과 서쪽 길
  { x: 25.8, z: -28.6, rot: PI, w: 6, d: 5.2, n: 2, kind: 'potter', solid: [[-3.2, 1.1, -2.45, 2.05]] },
  { x: 33.4, z: -28.8, rot: PI + 0.1, w: 6.4, d: 5, n: 2, kind: 'barn', solid: [[-3.2, 3.2, -2.45, 2.45]] },
  { x: 25.4, z: -41.6, rot: 0, w: 6.4, d: 5.2, n: 3, kind: 'elder', solid: [[-3.1, 3.1, -2.7, 1.9], [-3.5, 1.05, 1.9, 3.05]] },
  { x: 33.4, z: -41.4, rot: -0.1, w: 6, d: 5, n: 2, kind: 'granny', solid: [[-2.7, 2.1, -2.2, 1.8]] },
  { x: 22.4, z: -52, rot: -2.09, w: 6, d: 5, n: 2, kind: 'granary', solid: [[-2.5, 2.5, -2.0, 2.2]] },
  { x: -25.6, z: -45.6, rot: 0, w: 6.2, d: 5.2, n: 3, kind: 'twins', solid: [[-3.15, 0, -2.6, 2.2], [0, 3.1, -2.1, 2.8]] },
  { x: -33.4, z: -45.2, rot: 0.1, w: 6, d: 5, n: 2, kind: 'mason', solid: [[-3.0, 2.4, -2.5, 1.9]] },
  { x: -26, z: -32, rot: PI, w: 6.2, d: 5.2, n: 2, kind: 'brewery', solid: [[-3.1, 3.1, -2.6, 2.6]] },
  { x: -34, z: -32.4, rot: PI - 0.1, w: 6, d: 5, n: 2, kind: 'shepherd', solid: [[-3.1, 2.5, -2.4, 1.7]] },
  { x: 0, z: -62, rot: 0, w: 7.2, d: 9, h: 6.2, kind: 'chapel', solid: [[-3.3, 3.3, -4.4, 4.4], [-4.1, -1.4, 3.1, 5.8]] },
  { x: -17, z: riverZ(-17) - 11.6, rot: 0.12, w: 6.4, d: 4.6, h: 3.0, kind: 'mill' },
];
export const STOREY = [2.75, 2.45]; // 1층, 위층 높이
for (const h of HOUSES) { h.kind ??= 'house'; h.h ??= STOREY[0] + (h.n - 1) * STOREY[1]; }
for (const h of HOUSES) { h.solid ??= [[-h.w / 2, h.w / 2, -h.d / 2, h.d / 2]]; h.r =hypot(h.w, h.d) / 2; h.c = cos(h.rot); h.s = sin(h.rot); }

// ---------- 높이 ----------
const land = (x, z) => { const t = town(x, z), y = base(x, z); return lerp(y + (fbm(x * 0.085 + 3, z * 0.085 + 8, 3) - 0.5) * 0.4 * smooth(2, 7, read(gPath, x, z)) * (1 - t), 1.15, t * 0.7); };
for (const h of HOUSES) h.y = max(land(h.x, h.z), 0.4 + (h.kind === 'mill' ? waterY(h.x, h.z + 8) : -9));
export function height(x, z) {
  let y = land(x, z);
  for (const h of HOUSES) {
    const dx = x - h.x, dz = z - h.z, q = h.r + 3.5;
    if (abs(dx) > q || abs(dz) > q) continue;
    y = lerp(h.y, y, smooth(h.r - 0.6, q, hypot(dx, dz)));
  }
  // 다리 양쪽 끝은 다리 바닥과 이어지게
  if (abs(x) < 8 && abs(z - BRIDGE.z) < 22) y = lerp(y, 1.08, smooth(7, 2, abs(x)) * smooth(21, 13, abs(z - BRIDGE.z)));
  const d = read(gRiver, x, z);
  if (d < 26) { // 강바닥을 넓게 파고 둑을 다집니다. 호수에 닿으면 MapSmith의 바닥을 그대로 씁니다
    const w = read(gW, x, z), k = read(gK, x, z), s = read(gY, x, z), bank = 13.4 * w;
    if (k > 0.001) {
      const up = max(y, s + 0.62 - max(0, d - bank) * 0.16);
      y = lerp(y, d < bank ? lerp(s - 1.9 * lerp(0.35, 1, (w - 0.38) / 0.62), up, smooth(5 * w, bank, d)) : up, k);
    }
  }
  // 강둑을 파낸 자리라도 다리 끝에는 흙을 돋우어 돌바닥과 턱 없이 이어지게
  const e = abs(z - BRIDGE.z), ax = abs(x - BRIDGE.x);
  if (ax < 4.4 && e > BRIDGE.half - 1 && e < 20) y = max(y, lerp(y, 1.1, smooth(4.4, 2.4, ax) * smooth(BRIDGE.half - 1, BRIDGE.half + 0.3, e) * smooth(19, 15, e)));
  return y - 0.07 * (1 - smooth(0.7, 1.9, pathD(x, z)));
}

// 호숫가 나루터: 물 위로 뻗은 널다리. y는 널판 윗면
export const DOCK = { x: 108, z0: -40.6, z1: -27.4, half: 1.3, y: LAKE + 0.76 };
export const onDock = (x, z, pad = 0) => abs(x - DOCK.x) < DOCK.half + pad && z > DOCK.z0 - pad && z < DOCK.z1 + pad;
// 사람과 몬스터가 딛는 높이 (다리와 나루터 포함)
export const onBridge = (x, z, pad = 0) => abs(x - BRIDGE.x) < BRIDGE.width + pad && abs(z - BRIDGE.z) < BRIDGE.half + pad;
export const bridgeY = z => { const t = (z - BRIDGE.z) / BRIDGE.half; return 1.12 + 0.95 * (1 - t * t); };
export function floorY(x, z) {
  const y = height(x, z);
  return abs(x - BRIDGE.x) < BRIDGE.width && abs(z - BRIDGE.z) < BRIDGE.half + 0.5 ? max(y, bridgeY(z)) // 돌바닥은 난간 끝까지 0.5m 더 나가 있습니다
 : onDock(x, z) ? max(y, DOCK.y) : y;
}

// 야영지: 모닥불 자리와, 불을 바라보는 움막(0)과 바람막이(1). camp3은 마을과 너무 가까워서 세우지 않습니다 (지나가는 길만 남습니다)
export const CAMPS = POIS.filter(p => p.type === 'camp' && p.id !== 'camp3').map(p => ({ x: p.x, z: p.z, huts: [[0.6, 3.7], [2.7, 3.6]].map(([a, r]) => ({ x: p.x + sin(a) * r, z: p.z + cos(a) * r, rot: a + PI })) }));
// 사람이 밟고 지내서 풀이 없는 자리
export const trodden = (x, z) => CAMPS.some(p => hypot(p.x - x, p.z - z) < 7 && (hypot(p.x - x, p.z - z) < 1.75 || p.huts.some(h => hypot(h.x - x, h.z - z) < 1.45) || hypot(p.x + sin(1.65) * 2.5 - x, p.z + cos(1.65) * 2.5 - z) < 0.6));

// 가까운 것만 빨리 찾는 칸 나누기
function buckets(S) {
  const m = new Map(), key = (i, j) => i * 4096 + j, none = [];
  return {
    add(o, r) { for (let i = floor((o.x - r) / S); i <= floor((o.x + r) / S); i++) for (let j = floor((o.z - r) / S); j <= floor((o.z + r) / S); j++) { const k = key(i, j), l = m.get(k); if (l) l.push(o); else m.set(k, [o]); } },
    at: (x, z) => m.get(key(floor(x / S), floor(z / S))) ?? none,
  };
}

// ---------- 나무와 바위 (type 0 참나무, 1 느릅, 2 포플러, 3 덤불, 4 소나무) ----------
export const TREES = [], ROCKS = [];
const shade = buckets(8), CROWN = [3.6, 3.2, 1.7, 1.0, 2.3];
{
  const R = rng(20251), free = (x, z, pad, t) => edge(x, z) > 2 && pathD(x, z) > pad && riverD(x, z) > 12.6 * read(gW, x, z) + (t === 3 ? 0 : 1) && height(x, z) > waterY(x, z) + 0.5
    && !HOUSES.some(h => hypot(h.x - x, h.z - z) < h.r + (t === 3 ? 0.6 : 3)) && !POIS.some(p => p.type !== 'village' && hypot(p.x - x, p.z - z) < p.r + 1);
  const put = (x, z, s, type) => { const t = { x, z, s, type, rot: R() * TAU, tint: R(), y: height(x, z) - 0.05 }; TREES.push(t); shade.add(t, s * CROWN[type]); };
  // 구도를 잡는 나무 몇 그루는 손으로 둡니다.
  for (const [x, z, s, t] of [[12.5, 10.5, 1.25, 0], [-14, 15, 1.2, 1], [24, 24, 1.15, 1], [-9, -19.5, 0.9, 1], [9.2, -20, 0.95, 0], [-8.5, -56, 1.1, 0], [8, -57, 1.0, 1], [42, -39, 1.2, 0], [-38, -38, 1.25, 1], [-34, -54, 1.2, 2], [-21.5, -56, 1.3, 2], [26, -55, 1.25, 2], [36, -54, 1.2, 2]]) if (free(x, z, 2.5, t)) put(x, z, s, t);
  for (const [kind, x, z, s, yaw] of M.inst) {
    const t = kind === 0 ? 4 : kind === 2 ? 3 : kind === 1 ? (R() < 0.1 ? 2 : R() < 0.5 ? 0 : 1) : -1;
    if (t < 0) { if (free(x, z, 2, 3)) ROCKS.push({ x, z, s: s * (0.35 + 0.75 * R() ** 2), rot: yaw * PI / 180, t: R(), y: height(x, z) }); continue; }
    const g = s * (t === 3 ? 1.1 : 0.95 + 0.3 * R());
    if (!free(x, z, t === 3 ? 2 : 3.2, t)) continue;
    if (t !== 3 && TREES.some(q => q.type !== 3 && abs(q.x - x) < 3.6 && abs(q.z - z) < 3.6)) continue;
    if (t !== 3 && abs(x) < 46 && z < -14 && z > -68) continue; // 마을 안은 손으로 둔 나무만
    if (t !== 3 && ((abs(x) < 12 && z > 6 && z < 36) || (hypot(x - 2, z - 24) < 27 && R() < 0.6))) continue; // 사냥터 가운데는 트인 초원
    put(x, z, g, t);
  }
  // 광장의 큰 나무 두 그루 (돌 화단은 village.js)
  put(9.2, -32.9, 1.15, 0); put(-9.4, -42.6, 1.1, 1);
  // 집 둘레 덤불, 물가와 여울의 돌
  for (const h of HOUSES) for (let i = 0; i < 7; i++) { const a = R() * TAU, r = h.r + 0.7 + R() * 1.2, x = h.x + sin(a) * r, z = h.z + cos(a) * r; if (free(x, z, 4.4, 3)) { const s = 0.6 + R() * 0.6; if (cos(a - h.rot) < -0.3) put(x, z, s, 3); } } // 집 앞은 덤불로 가리지 않습니다
  for (let i = 0; i < 520; i++) {
    const q = RIVER[floor(R() ** 1.3 * RIVER.length)], a = R() * TAU, r = q.k > 0.5 ? (5 + R() * 6.5) * q.w : 12 + R() * 34, x = q.x + sin(a) * r + (R() - 0.5) * 3, z = q.z + cos(a) * r;
    const rapid = q.l < 34, y = height(x, z), wy = waterY(x, z);
    if (pathD(x, z) < 2.4 || onBridge(x, z, 2) || (!rapid && y < wy - 0.35) || y > wy + 1.2 || HOUSES.some(h => hypot(h.x - x, h.z - z) < h.r + 4)) continue;
    const s = rapid ? 0.25 + 0.75 * R() ** 2 : 0.14 + 0.7 * R() ** 3;
    ROCKS.push({ x, z, s, rot: R() * TAU, t: R(), y });
  }
}

{ // 호숫가 길 끝에서 나루터까지 잇는 길 (나무 자리를 정한 뒤에 찍어서 숲 배치는 그대로 둡니다)
  const p = [[92, -5], [97, -12], [104, -20], [108, -29]];
  for (let i = 1; i < p.length; i++) stamp(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], 11, (c, d) => { if (d < gPath[c]) gPath[c] = d; });
  const off = q => (q.x > 88 && q.x < 112 && q.z > -44 && q.z < -2 && (pathD(q.x, q.z) < 2 || onDock(q.x, q.z, 1.2)));
  for (const l of [TREES, ROCKS]) for (let i = l.length - 1; i >= 0; i--) if (off(l[i])) l.splice(i, 1);
}

{ // 물가에 흩어진 납작한 돌: 물 밖에서 얕은 물속까지 무리 지어 놓입니다
  const R = rng(4242); let n = 0;
  for (let i = 0; i < 60000 && n < 760; i++) {
    const x = -60 + R() * 256, z = -118 + R() * 168; if (edge(x, z) < 8 || noise(x * 0.16 + 3, z * 0.16) < 0.52 || onBridge(x, z, 1) || onDock(x, z, 0.5) || pathD(x, z) < 1.6) continue;
    const y = height(x, z), d = waterY(x, z) - y; if (d < -0.28 || d > 0.8) continue;
    ROCKS.push({ x, z, s: 0.10 + 0.30 * R() ** 2, rot: R() * TAU, t: R(), y, peb: true }); n++;
  }
}

// 나무 밑과 집 벽 둘레의 은은한 그늘 (1 = 밝음)
export function openness(x, z) {
  let o = 1;
  for (const t of shade.at(x, z)) {
    const dx = x - t.x, dz = z - t.z, r = t.s * CROWN[t.type], q = dx * dx + dz * dz;
    if (q < r * r) o *= 0.5 + 0.5 * smooth(0.15, 1, sqrt(q) / r);
  }
  for (const h of HOUSES) {
    const dx = x - h.x, dz = z - h.z;
    if (dx * dx + dz * dz > (h.r + 2) ** 2) continue;
    const u = abs(dx * h.c - dz * h.s) - h.w / 2, v = abs(dx * h.s + dz * h.c) - h.d / 2;
    o *= 0.5 + 0.5 * smooth(-0.2, 1.5, max(u, v));
  }
  return o;
}

// ---------- 충돌 ----------
const solids = buckets(4);
export const addSolid = (x, z, r) => solids.add({ x, z, r }, r + 1.6);
for (const t of TREES) if (t.type !== 3) addSolid(t.x, t.z, 0.42 * t.s);
for (const r of ROCKS) if (r.s > 0.42) addSolid(r.x, r.z, r.s * 0.85);
// 길게 이어진 벽: 다리 난간과 울타리. half는 두께의 절반, low가 참이면 높이 뜬 몬스터는 넘어갑니다
const WALLS = [];
export function addWall(x0, z0, x1, z1, half, low = false) { const l = hypot(x1 - x0, z1 - z0); WALLS.push({ x: x0, z: z0, x1, z1, l, ux: (x1 - x0) / l, uz: (z1 - z0) / l, half, low }); }
for (const s of [-1, 1]) { // 난간과 양 끝 기둥 (masonry.js의 stoneBridge와 같은 자리)
  const x = BRIDGE.x + s * (BRIDGE.width + 0.3), L = BRIDGE.half + 0.5; addWall(x, BRIDGE.z - L, x, BRIDGE.z + L, 0.26);
  for (const e of [-L, L]) addWall(x, BRIDGE.z + e - 0.4, x, BRIDGE.z + e + 0.4, 0.4);
}
function pushOut(p, r, up) {
  for (const w of WALLS) {
    if (w.low && up > 1.2) continue;
    const ex = p.x - w.x, ez = p.z - w.z, u = ex * w.ux + ez * w.uz, v = ez * w.ux - ex * w.uz, q = w.half + r; if (abs(v) >= q || u <= -r || u >= w.l + r) continue;
    const cu = clamp(u, 0, w.l), cv = clamp(v, -w.half, w.half), d = hypot(u - cu, v - cv); let nu = u, nv = v;
    if (d > 1e-5) { if (d >= r) continue; nu = cu + (u - cu) / d * r; nv = cv + (v - cv) / d * r; } else nv = v < 0 ? -q : q;
    p.x = w.x + nu * w.ux - nv * w.uz; p.z = w.z + nu * w.uz + nv * w.ux;
  }
}
// (x, z)에서 목표로 갈 방향. 울타리가 가로막으면 가까운 쪽 끝으로 돌아갑니다
export function heading(x, z, tx, tz, r = 0.4) {
  for (const w of WALLS) if (w.low) {
    const side = (a, b) => (b - w.z) * w.ux - (a - w.x) * w.uz, s0 = side(x, z), s1 = side(tx, tz); if (s0 * s1 >= 0) continue;
    const t = s0 / (s0 - s1), u = (x + (tx - x) * t - w.x) * w.ux + (z + (tz - z) * t - w.z) * w.uz, pad = r + w.half; if (u < -pad || u > w.l + pad) continue;
    const ends = [[w.x - w.ux * (pad + 0.3), w.z - w.uz * (pad + 0.3)], [w.x1 + w.ux * (pad + 0.3), w.z1 + w.uz * (pad + 0.3)]].map(([a, b]) => [a, b, hypot(a - x, b - z) + hypot(a - tx, b - tz)]).sort((a, b) => a[2] - b[2]);
    return Math.atan2(ends[0][0] - x, ends[0][1] - z);
  }
  return Math.atan2(tx - x, tz - z);
}
// swim이 참이면(용사) 깊은 물에도 들어갑니다. 물이 있는 구역 밖으로는 나가지 못합니다
const inWater = (x, z) => x > -58 && x < 196 && z > -118 && z < 50;
function walkable(x, z, dx = 0, dz = 0, swim = false) {
  if (onBridge(x, z, -0.2) || onDock(x, z, -0.15)) return true;
  const y = height(x, z), wet = y < waterY(x, z) - 0.3;
  if (wet && swim && inWater(x, z) && edge(x, z) > 12 && !(abs(x - BRIDGE.x) < BRIDGE.width + 0.35 && abs(z - BRIDGE.z) < BRIDGE.half)) return true;
  if (wet || edge(x, z) < 12 || (abs(abs(x - BRIDGE.x) - BRIDGE.width) < 0.25 && abs(z - BRIDGE.z) < BRIDGE.half)) return false;
  const l = hypot(dx, dz); // 너무 가파른 오르막은 막습니다 (약 45도)
  return l < 1e-5 || onBridge(x, z, 1.5) || height(x + dx / l * 0.6, z + dz / l * 0.6) - y < 0.6;
}
export const canStand = (x, z) => walkable(x, z) && abs(height(x + 1, z) - height(x - 1, z)) + abs(height(x, z + 1) - height(x, z - 1)) < 1.6;
// up: 땅에서 떠 있는 높이
export function move(p, dx, dz, r = 0.35, swim = false, up = 0) {
  const n = max(1, Math.ceil(hypot(dx, dz) / 0.2)); for (let i = 0; i < n; i++) step(p, dx / n, dz / n, r, swim, up); // 빠를 때 벽을 건너뛰지 않게 나눠 움직입니다
}
// 날아가는 마법이 막히는 자리: 땅, 나무와 바위, 집
export function blocked(x, y, z) {
  if (y < floorY(x, z)) return true; const up = y - height(x, z);
  for (const s of solids.at(x, z)) if (up < max(1.0, s.r * 2) && hypot(x - s.x, z - s.z) < s.r) return true;
  for (const t of TREES) if (t.type !== 3 && abs(x - t.x) < 0.5 && abs(z - t.z) < 0.5 && up < 3 && hypot(x - t.x, z - t.z) < 0.34 * t.s) return true;
  for (const h of HOUSES) { const a = x - h.x, b = z - h.z; if (y > h.y + h.h + 1.5 || hypot(a, b) > h.r + 2) continue; const u = a * h.c - b * h.s, v = a * h.s + b * h.c; if (h.solid.some(s => u > s[0] && u < s[1] && v > s[2] && v < s[3])) return true; }
  return false;
}
function step(p, dx, dz, r, swim, up) {
  // 축을 나눠 움직여서 물가에서 걸리지 않고 미끄러지게 합니다.
  if (walkable(p.x + dx, p.z, dx, 0, swim)) p.x += dx;
  if (walkable(p.x, p.z + dz, 0, dz, swim)) p.z += dz;
  pushOut(p, min(r, 1.1) + 0.05, up); // 몸집이 큰 왕슬라임도 다리는 건널 수 있게
  for (const s of solids.at(p.x, p.z)) {
    const ex = p.x - s.x, ez = p.z - s.z, q = r + s.r;
    if (abs(ex) > q || abs(ez) > q) continue;
    const l = hypot(ex, ez);
    if (l < q && l > 1e-4) { p.x = s.x + ex / l * q; p.z = s.z + ez / l * q; }
  }
  for (const h of HOUSES) {
    const ex = p.x - h.x, ez = p.z - h.z;
    if (hypot(ex, ez) > h.r + r + 2.5) continue;
    let u = ex * h.c - ez * h.s, v = ex * h.s + ez * h.c;
    for (const [a0, a1, b0, b1] of h.solid) { // 집마다 막힌 자리 (대장간 작업장 앞쪽처럼 들어갈 수 있는 곳은 비워 둡니다)
      const mu = (a0 + a1) / 2, mv = (b0 + b1) / 2, U = (a1 - a0) / 2 + r + 0.15, V = (b1 - b0) / 2 + r + 0.15; let du = u - mu, dv = v - mv;
      if (abs(du) >= U || abs(dv) >= V) continue;
      if (U - abs(du) < V - abs(dv)) du = du < 0 ? -U : U; else dv = dv < 0 ? -V : V;
      u = mu + du; v = mv + dv; p.x = h.x + u * h.c + v * h.s; p.z = h.z - u * h.s + v * h.c;
    }
  }
}
