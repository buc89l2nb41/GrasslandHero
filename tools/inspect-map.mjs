// MapSmith 결과의 마을·강 주변 높이를 재 봅니다.
import { readFileSync } from 'node:fs';
import { readPng } from './png.mjs';
const D = process.argv[2], J = n => JSON.parse(readFileSync(`${D}/${n}`, 'utf8'));
const map = J('map.json'), pl = J('placement.json'), hm = readPng(`${D}/heightmap_rg.png`), N = hm.w;
console.log('png', N, hm.h, hm.ch, hm.depth, 'map keys', Object.keys(map).join(), JSON.stringify(map).slice(0, 1800));
const size = map.size_m?.[0] ?? map.size_m, hmax = map.heightRange_m[1], cell = size / (N - 1);
const H = (x, y) => { const u = (x + size / 2) / cell, v = (size / 2 - y) / cell, i = Math.min(N - 2, Math.max(0, Math.floor(u))), j = Math.min(N - 2, Math.max(0, Math.floor(v))), a = u - i, b = v - j, g = (i, j) => { const k = (j * N + i) * hm.ch; return (hm.data[k] * 256 + hm.data[k + 1]) / 65535 * hmax; }; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
console.log('size', size, 'cell', cell, 'hmax', hmax, 'pois', JSON.stringify(pl.pois));
for (const r of pl.roads) console.log('road', r.to, r.width, r.points.length, r.points[0], r.points.at(-1));
const R = pl.river; console.log('river', R.length, 'inst', pl.instances.length, pl.instances[0]);
let L = 0; R.forEach((p, i) => { if (i) L += Math.hypot(p[0] - R[i - 1][0], p[1] - R[i - 1][1]); if (i % 4 === 0) console.log(i, L.toFixed(0), p.map(v => v.toFixed(1)).join(), 'bed', H(...p).toFixed(2)); });
const v = pl.pois.find(p => p.type === 'village'); let b = 0; R.forEach((p, i) => { if (Math.hypot(p[0] - v.x, p[1] - v.y) < Math.hypot(R[b][0] - v.x, R[b][1] - v.y)) b = i; });
const n = [R[b][0] - v.x, R[b][1] - v.y], l = Math.hypot(...n), ux = n[0] / l, uy = n[1] / l; console.log('nearest', b, R[b], 'dist', l);
for (let d = -50; d <= 110; d += 4) console.log(d, [-40, -20, 0, 20, 40].map(s => H(v.x + ux * d - uy * s, v.y + uy * d + ux * s).toFixed(2)).join('  '));
