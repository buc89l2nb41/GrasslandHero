// 8비트 PNG를 읽는 작은 해독기 (map 폴더의 그림을 숫자로 바꿀 때만 씁니다)
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export function readPng(file) {
  const b = readFileSync(file), idat = [];
  let w = 0, h = 0, depth = 0, type = 0;
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; }
    if (t === 'IDAT') idat.push(d);
    p += n + 12;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type], bpp = ch * depth / 8, raw = inflateSync(Buffer.concat(idat)), row = w * bpp;
  const out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[y * row + x - bpp] : 0, u = y ? out[(y - 1) * row + x] : 0, c = y && x >= bpp ? out[(y - 1) * row + x - bpp] : 0;
      let v = raw[y * (row + 1) + 1 + x];
      if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1;
      else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      out[y * row + x] = v;
    }
  }
  return { w, h, ch, depth, data: out };
}
