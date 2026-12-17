// tools/icons.js가 구운 아이콘을 받아 public/icons에 저장합니다. 이 PC에서만 받고, 1분 동안 오는 것이 없으면 스스로 꺼집니다
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('public/icons', { recursive: true });
let off; const later = () => { clearTimeout(off); off = setTimeout(() => process.exit(), 60000); }; later();
createServer((q, s) => {
  const n = q.url.slice(1), part = []; later(); if (q.method !== 'POST' || !/^[a-z0-9-]+$/.test(n)) { s.statusCode = 404; return s.end(); }
  q.on('data', d => part.push(d)).on('end', () => { const b = Buffer.concat(part); if (b.subarray(8, 12).toString() === 'WEBP') { writeFileSync(n === 'title' ? 'public/title.webp' : `public/icons/${n}.webp`, b); console.log(n, b.length); } s.end(); });
}).listen(5199, '127.0.0.1', () => console.log('ready'));
