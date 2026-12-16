// MapSmith 생성기(읽기만 함)로 시드를 훑어, 마을 곁에 강이 흐르고 길이 강을 건너는 맵을 찾습니다.
// 쓰는 법: node tools/scan-maps.mjs <시작 시드> <개수>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
const MS = 'D:/Claude/MapSmith/src/';
const load = p => import(pathToFileURL(MS + p).href);
const { generateMap } = await load('core/generate.js');
const { renderTopdown } = await load('render/topdown.js');
const { encodePNG } = await load('export/png.js');
const { runChecks } = await load('check/checks.js');

const spec = JSON.parse(fs.readFileSync(new URL('./map-spec.json', import.meta.url)));
const from = +(process.argv[2] ?? 0), n = +(process.argv[3] ?? 200), out = [];
const cross = (a, b, c, d) => {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], q = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(q) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / q, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / q;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t, Math.abs(q) / (Math.hypot(...r) * Math.hypot(...s))] : null;
};
for (let seed = from; seed < from + n; seed++) {
  const m = generateMap({ ...spec, seed });
  const v = m.pois.find(p => p.type === 'village');
  if (!v || !m.river) continue;
  const c = m.cell, near = Math.min(...m.river.map(p => Math.hypot(p[0] - v.x, p[1] - v.y))) * c;
  const hits = [];
  for (const r of m.roads) for (let i = 4; i < r.pts.length; i += 4) for (let j = 4; j < m.river.length; j += 4) {
    const h = cross(r.pts[i - 4], r.pts[i], m.river[j - 4], m.river[j]);
    if (h) hits.push({ d: Math.hypot(h[0] - v.x, h[1] - v.y) * c, sin: h[2], k: j / m.river.length });
  }
  hits.sort((a, b) => a.d - b.d);
  const b = hits.find(h => h.sin > 0.75 && h.d > 26 && h.d < 75);
  if (near < 24 || near > 46 || !b) continue;
  // 마을 둘레 70m의 풀밭 비율
  let g = 0, t = 0; const R = 80 / c;
  for (let y = Math.max(0, v.y - R | 0); y < Math.min(m.res, v.y + R); y++) for (let x = Math.max(0, v.x - R | 0); x < Math.min(m.res, v.x + R); x++) if (Math.hypot(x - v.x, y - v.y) < R) { t++; g += m.detailDensity[(y * m.res + x) * 2] / 255; }
  out.push({ seed, near, bridge: b.d, sin: b.sin, along: b.k, crossings: hits.length, grass: g / t, trees: m.instances.length, m });
}
out.sort((a, b) => score(b) - score(a));
function score(o) { return o.grass * 2 + o.sin * 0.5 + o.along * 0.6 - Math.abs(o.bridge - 45) / 60 - (o.crossings - 1) * 0.08; }
fs.mkdirSync('exports/scan', { recursive: true });
for (const o of out.slice(0, 4)) {
  const ch = runChecks(o.m), img = renderTopdown(o.m, { scale: 2, paths: ch.paths });
  fs.writeFileSync(`exports/scan/seed_${o.seed}.png`, encodePNG({ width: img.width, height: img.height, colorType: 6, bitDepth: 8, pixels: new Uint8Array(img.data.buffer) }, b => zlib.deflateSync(b)));
  o.ok = ch.ok; o.fail = ch.items.filter(i => !i.pass).map(i => i.id).join(',');
}
console.log(out.length + ' 후보');
for (const { m, ...o } of out.slice(0, 8)) console.log(JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
