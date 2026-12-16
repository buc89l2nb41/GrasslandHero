// 지도에 그릴 길 찾기: 길 위에 점을 찍어 두고, 목적지에서 거꾸로 거리를 재어 가장 짧은 길을 고릅니다
import { PATHS, hypot, height, waterY, onBridge, onDock } from './world.js';
const N = [], LINK = [], OFF = 1.35; // OFF: 길을 벗어나 걷는 것은 그만큼 멀게 칩니다
for (const p of PATHS) for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i], n = Math.max(1, Math.ceil(hypot(c - a, d - b) / 2)); for (let k = i > 1 ? 1 : 0; k <= n; k++) N.push([a + (c - a) * k / n, b + (d - b) * k / n]); }
N.forEach((p, i) => { LINK[i] = []; N.forEach((q, j) => { const d = hypot(p[0] - q[0], p[1] - q[1]); if (i !== j && d < 3.2) LINK[i].push([j, d + 0.01]); }); });
// 헤엄쳐야 하는 곳을 가로지르면 크게 돌아가게 합니다
const wet = (x, z) => waterY(x, z) - height(x, z) > 0.8 && !onBridge(x, z, 0.4) && !onDock(x, z, 0.4);
const swim = (a, b, c, d) => { const n = Math.ceil(hypot(c - a, d - b) / 2); for (let i = 1; i < n; i++) if (wet(a + (c - a) * i / n, b + (d - b) * i / n)) return 300; return 0; };
let key = '', D, up;
function measure(x, z) {
  D = new Float64Array(N.length).fill(1e9); up = new Int32Array(N.length).fill(-1); const done = new Uint8Array(N.length);
  const near = N.map((p, i) => [hypot(p[0] - x, p[1] - z), i]).sort((a, b) => a[0] - b[0]).slice(0, 40); for (const [d, i] of near) D[i] = d * OFF + swim(N[i][0], N[i][1], x, z);
  for (;;) { let b = -1, q = 1e9; for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < q) { q = D[i]; b = i; } if (b < 0) break; done[b] = 1; for (const [j, d] of LINK[b]) if (D[b] + d < D[j]) { D[j] = D[b] + d; up[j] = b; } }
}
export function findRoute(from, to) { // [x, z] 점들. 용사에서 시작해 목적지에서 끝납니다
  const k = Math.round(to.x / 3) + ',' + Math.round(to.z / 3); if (k !== key) { key = k; measure(to.x, to.z); }
  let best = -1, q = hypot(from.x - to.x, from.z - to.z) * OFF; q += swim(from.x, from.z, to.x, to.z);
  const list = N.map((p, i) => [hypot(p[0] - from.x, p[1] - from.z), i]).sort((a, b) => a[0] - b[0]).slice(0, 40).map(([d, i]) => [d * OFF + D[i], i]).sort((a, b) => a[0] - b[0]); for (const [d, i] of list) { if (d >= q) break; const c = d + swim(from.x, from.z, ...N[i]); if (c < q) { q = c; best = i; } }
  const out = [[from.x, from.z]]; for (let i = best, g = 0; i >= 0 && g < N.length; i = up[i], g++) out.push(N[i]); out.push([to.x, to.z]); return out;
}
