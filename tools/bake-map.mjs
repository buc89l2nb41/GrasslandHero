// MapSmith 결과를 게임이 읽는 파일 두 개(public/map/map.bin, map.json)로 바꿉니다.
// 좌표: 마을이 (0,-37), 다리 자리가 (0,-6)이 되도록 맵을 돌리고 옮깁니다. 높이는 다리 밑 수면이 0.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readPng } from './png.mjs';
const D = process.argv[2] ?? 'assets/mapsmith_seed99', J = n => JSON.parse(readFileSync(`${D}/${n}`, 'utf8'));
const map = J('map.json'), pl = J('placement.json'), hm = readPng(`${D}/heightmap_rg.png`), sp = readPng(`${D}/splat.png`), dd = readPng(`${D}/detail_density.png`);
const N = hm.w, size = map.size_m, hmax = map.heightRange_m[1], cell = size / (N - 1);
const V = pl.pois.find(p => p.type === 'village');

// 강 중심선: 칸 모양의 꺾임을 펴고 촘촘하게 나눕니다. 처음 5점은 길이 강을 덮은 둑이라 뺍니다.
const smoothLine = (p, n) => { for (let k = 0; k < n; k++) p = p.map((q, i) => i && i < p.length - 1 ? q.map((v, a) => (p[i - 1][a] + 2 * v + p[i + 1][a]) / 4) : q); return p; };
const Hm = (x, y) => { const u = (x + size / 2) / cell, v = (size / 2 - y) / cell, i = Math.min(N - 2, Math.max(0, Math.floor(u))), j = Math.min(N - 2, Math.max(0, Math.floor(v))), a = u - i, b = v - j, g = (i, j) => { const k = (j * N + i) * hm.ch; return (hm.data[k] * 256 + hm.data[k + 1]) / 65535 * hmax; }; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
const lake = map.waterLevel_m;
let river = pl.river.slice(5).map(p => [p[0], p[1], Math.max(lake, Hm(p[0], p[1]) + 0.9)]);
for (let i = 1; i < river.length; i++) river[i][2] = Math.min(river[i][2], river[i - 1][2]); // 물은 내려가기만 합니다
river = smoothLine(river, 5);

let b = 0; river.forEach((p, i) => { if (Math.hypot(p[0] - V.x, p[1] - V.y) < Math.hypot(river[b][0] - V.x, river[b][1] - V.y)) b = i; });
const l = Math.hypot(river[b][0] - V.x, river[b][1] - V.y), ux = (river[b][0] - V.x) / l, uy = (river[b][1] - V.y) / l, y0 = river[b][2], shift = -6 - l;
const r2 = v => Math.round(v * 100) / 100;
const G = (x, y) => { const a = x - V.x, c = y - V.y; return [-uy * a + ux * c, ux * a + uy * c + shift]; }; // 맵 → 게임 (x, z)
const g3 = (x, y, z) => { const [a, c] = G(x, y); return [r2(a), r2(c), r2(z - y0)]; };

const out = {
  source: { tool: 'MapSmith', seed: map.spec.seed, hash: map.hash }, n: N, cell, size, hmax, y0, lake: r2(lake - y0),
  village: [V.x, V.y], dir: [ux, uy], shift,
  river: river.map(p => g3(...p)),
  roads: pl.roads.map(r => ({ to: r.to, pts: smoothLine(r.points, 6).map(p => G(p[0], p[1]).map(r2)) })),
  pois: pl.pois.map(p => { const [x, z, y] = g3(p.x, p.y, p.z); return { id: p.id, type: p.type, x, y, z, r: p.r }; }),
  inst: pl.instances.map(p => { const [x, z] = G(p.x, p.y).map(r2); return [['pine', 'round', 'bush', 'rock'].indexOf(p.type), x, z, p.s, Math.round(p.yaw)]; }),
};
const bin = Buffer.alloc(N * N * 6);
for (let i = 0; i < N * N; i++) {
  bin[i * 2] = hm.data[i * hm.ch + 1]; bin[i * 2 + 1] = hm.data[i * hm.ch]; // 높이 16비트 (리틀 엔디언)
  const q = N * N * 2 + i * 4; bin[q] = dd.data[i * dd.ch]; bin[q + 1] = dd.data[i * dd.ch + 1]; bin[q + 2] = sp.data[i * sp.ch + 1]; bin[q + 3] = sp.ch > 3 ? sp.data[i * 4 + 3] : 0; // 풀, 꽃, 바위, 모래
}
mkdirSync('public/map', { recursive: true }); writeFileSync('public/map/map.bin', bin); writeFileSync('public/map/map.json', JSON.stringify(out));
console.log('density', dd.w, 'splat', sp.w, 'y0', y0.toFixed(2), 'lake', out.lake, 'bridge idx', b, 'of', river.length);
console.log('pois', out.pois.map(p => `${p.id}(${p.x},${p.z},y${p.y})`).join(' '));
for (const r of out.roads) console.log(r.to, r.pts.filter((_, i) => i % 3 === 0).map(p => p.map(Math.round).join(',')).join(' '));
console.log('river', out.river.filter((_, i) => i % 3 === 0).map(p => p.join(',')).join(' | '));
const c = [0, 0, 0, 0]; out.inst.forEach(p => c[p[0]]++); console.log('pine/round/bush/rock', c.join('/'), 'near', out.inst.filter(p => Math.hypot(p[1], p[2]) < 60).length);
