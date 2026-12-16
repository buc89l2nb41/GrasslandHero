// 화면 표시: 하트, 마법 칸, 종이 지도, 대화창. 평소에는 거의 비워 두고 대화 중에는 모두 숨깁니다.
// 무늬는 용사의 방패와 같은 태양과 물결입니다.
import { HOUSES, PATHS, TREES, CAMPS, PLAZA, BRIDGE, DOCK, POI, RIVER, PI, sin, cos, abs, min, max, clamp, smooth, hypot, height, waterY, edge, fbm, noise, rng } from './world.js';
import { findRoute } from './route.js';
const $ = id => document.getElementById(id), make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

// ---------- 그림 ----------
export const ICON = {
  fire: '<svg viewBox="0 0 40 40"><path fill="#b8401c" d="M21 3c2 6 11 10 11 20 0 8-5 14-12 14S8 31 8 24c0-5 3-8 5-11 0 3 1 5 3 6 0-6 1-11 5-16z"/><path fill="#ee8a2c" d="M21 13c1 5 7 7 7 14 0 5-3 9-8 9s-8-4-8-8c0-3 1-5 3-7 0 2 1 4 3 4 0-5 0-8 3-12z"/><path fill="#ffdc84" d="M21 23c0 3 3 4 3 7s-2 5-4 5-5-2-5-5 2-3 3-4c0 1 1 2 2 1s0-2 1-4z"/></svg>',
  bolt: '<svg viewBox="0 0 40 40"><path fill="#3f72c4" d="M25 2 9 22l8 1-6 15 20-22-9-1 9-13z"/><path fill="#b9dcff" d="M23 6 13 20l8 1-5 11 11-14-9-1 7-11z"/></svg>',
  sword: '<svg viewBox="0 0 40 40"><path fill="#d9dde0" d="m35 4-3 10-15 15-5-5L27 8z"/><path fill="#98a2aa" d="m35 4-20 23 2 2 15-15z"/><path fill="#d6a544" d="m8 21 12 12-3 2L6 24z"/><path fill="#7a4e2f" d="m10 28 3 3-6 6-3-3z"/></svg>',
  shield: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#d0a24a"/><circle cx="20" cy="20" r="13" fill="#3a62a8"/><path fill="#e8bd5c" d="m20 10 2 5 5-3-2 6 6 2-6 2 2 6-5-3-2 5-2-5-5 3 2-6-6-2 6-2-2-6 5 3z"/></svg>',
  bag: '<svg viewBox="0 0 40 40"><path fill="none" stroke="#8a5a34" stroke-width="3" d="M14 13c0-9 12-9 12 0"/><path fill="#8a5a34" d="M8 14h24l3 17q0 4-4 4H9q-4 0-4-4z"/><path fill="#a8703f" d="M7 13h26l1 9q-14 8-28 0z"/><path fill="#d6a544" d="M17 22h6v7h-6z"/><path fill="#5a3a20" d="M19 25h2v3h-2z"/></svg>',
  roll: '<svg viewBox="0 0 40 40"><path fill="none" stroke="#ece2cb" stroke-width="4" stroke-linecap="round" d="M9 25a12 12 0 1 1 8 7"/><path fill="#ece2cb" d="m20 25-1 13-10-7z"/></svg>',
  foe: '<svg viewBox="0 0 30 24"><path fill="#69b98d" d="M3 18C3 9 8 2 15 2s12 7 12 16c0 4-5 5-12 5S3 22 3 18z"/><path fill="#cdeedb" d="M9 8c1-2 3-3 5-3 0 2-3 3-4 6-2 0-2-1-1-3z"/><path fill="#1c2b22" d="M10 13h2v5h-2zm8 0h2v5h-2z"/></svg>',
};
// 대화창 양 끝: 안으로 파인 모서리, 가운데 태양, 위아래로 말리는 물결
const END = `<svg viewBox="0 0 46 140" preserveAspectRatio="none"><path class="ink" d="M46 1H25c0 10-7 15-17 16v106c10 1 17 6 17 16h21z"/><path class="line" d="M46 1.5H25c0 10-7 15-17 15.5v106c10 .5 17 5.5 17 15.500h21"/><g class="orn"><path d="M8 57c9-1 17-7 17-16 0-6-5-10-10-9-4 1-6 6-3 8 3 2 6-1 5-3"/><path d="M8 83c9 1 17 7 17 16 0 6-5 10-10 9-4-1-6-6-3-8 3-2 6 1 5 3"/><path d="M25 41c2-6 6-9 12-10M25 99c2 6 6 9 12 10"/></g><path class="sun" d="m8 59 2 6 5-4-2 6 7 3-7 3 2 6-5-4-2 6-2-6-5 4 2-6-3-3 3-3-2-6 5 4z"/></svg>`;

// ---------- 종이 지도 ----------
// 위쪽이 마을이 바라보는 반대편(-z), 오른쪽이 +x 입니다. 땅을 1m마다 재서 물과 뭍을 나누고, 길과 집은 그 위에 펜으로 그립니다
const X0 = -156, Z0 = -288, SIZE = 496, K = 2, ZOOM = 1.5;
function drawMap() {
  const S = SIZE, a = make('canvas'), b = make('canvas'); a.width = a.height = S; b.width = b.height = S * K; const x = a.getContext('2d'), im = x.createImageData(S, S), d = im.data, mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  const paper = [214, 194, 152], stain = [184, 158, 112], water = [134, 150, 142], ink = [86, 66, 44], high = [196, 172, 126];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const X = X0 + i, Z = Z0 + j, h = height(X, Z), w = waterY(X, Z) - h; let c = mix(paper, stain, 0.65 * smooth(0.42, 0.72, fbm(X * 0.03, Z * 0.03, 3)) + 0.12 * noise(X * 0.9, Z * 0.9)); c = mix(c, high, 0.6 * smooth(8, 22, h));
    const band = abs(h / 5 - Math.round(h / 5)); if (w < -1 && h > 4) c = mix(c, ink, 0.20 * smooth(0.10, 0.02, band)); // 높낮이를 알려 주는 옅은 선
    c = mix(c, water, 0.85 * smooth(-0.05, 0.25, w)); c = mix(c, ink, 0.75 * smooth(0.45, 0.05, abs(w - 0.1)) * smooth(30, 10, abs(h))); if (w > 0.8) c = mix(c, ink, 0.13 * smooth(0.5, 0.9, sin(Z * 0.9 + sin(X * 0.12) * 2)) );
    const k = (j * S + i) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0); const g = b.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, S * K, S * K); g.scale(K, K); g.translate(-X0, -Z0); g.lineCap = g.lineJoin = 'round';
  const line = (pts, w, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  g.globalAlpha = 0.55; for (const p of PATHS) line(p, 3.4, '#6b5132'); g.globalAlpha = 1; for (const p of PATHS) line(p, 2.2, '#e6d6ad');
  g.beginPath(); g.arc(PLAZA.x, PLAZA.z, PLAZA.r - 1, 0, 7); g.fillStyle = '#e6d6ad'; g.fill(); g.lineWidth = 0.7; g.strokeStyle = '#6b5132'; g.stroke(); g.beginPath(); g.arc(PLAZA.x, PLAZA.z, 2.2, 0, 7); g.stroke();
  line([[BRIDGE.x, BRIDGE.z - BRIDGE.half], [BRIDGE.x, BRIDGE.z + BRIDGE.half]], 5.4, '#5a4229'); line([[BRIDGE.x, BRIDGE.z - BRIDGE.half], [BRIDGE.x, BRIDGE.z + BRIDGE.half]], 3.6, '#e6d6ad'); line([[DOCK.x, DOCK.z0], [DOCK.x, DOCK.z1]], 2.6, '#5a4229');
  const R = rng(7); g.strokeStyle = '#5f6138'; g.lineWidth = 0.55; for (const t of TREES) if (t.type !== 3 && R() < 0.8) { const r = 1.5 * t.s; g.beginPath(); if (t.type === 4) { g.moveTo(t.x - r, t.z + r); g.lineTo(t.x, t.z - r * 1.5); g.lineTo(t.x + r, t.z + r); } else g.arc(t.x, t.z, r, PI * 0.85, PI * 2.15); g.globalAlpha = 0.7; g.fillStyle = '#a3a06a'; g.fill(); g.stroke(); } g.globalAlpha = 1;
  for (const h of HOUSES) { g.save(); g.translate(h.x, h.z); g.rotate(-h.rot); g.fillStyle = h.kind === 'chapel' ? '#8a5a3a' : '#9b7550'; g.strokeStyle = '#4a3522'; g.lineWidth = 0.7; g.fillRect(-h.w / 2, -h.d / 2, h.w, h.d); g.strokeRect(-h.w / 2, -h.d / 2, h.w, h.d); g.beginPath(); g.moveTo(-h.w / 2, 0); g.lineTo(h.w / 2, 0); g.stroke(); g.restore(); }
  for (const c of CAMPS) { g.fillStyle = '#a8431f'; g.strokeStyle = '#4a2a16'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(c.x, c.z - 5); g.quadraticCurveTo(c.x + 5, c.z, c.x + 2, c.z + 3); g.lineTo(c.x - 2, c.z + 3); g.quadraticCurveTo(c.x - 4.5, c.z, c.x, c.z - 5); g.fill(); g.stroke(); line([[c.x - 3, c.z + 4.6], [c.x + 3, c.z + 3.4]], 1, '#4a2a16'); line([[c.x + 3, c.z + 4.6], [c.x - 3, c.z + 3.4]], 1, '#4a2a16'); }
  const t = POI.tower1; if (t) { g.fillStyle = '#8d8168'; g.strokeStyle = '#3f3324'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(t.x - 2.6, t.z + 3.4); g.lineTo(t.x - 2.6, t.z - 4); g.lineTo(t.x - 0.8, t.z - 2.6); g.lineTo(t.x + 0.6, t.z - 4.4); g.lineTo(t.x + 2.6, t.z - 1); g.lineTo(t.x + 2.6, t.z + 3.4); g.closePath(); g.fill(); g.stroke(); }
  return b;
}
let mapEl, pin, king, mate, ring, way, wayT = 0, wayAt = '';
export function buildUI() {
  mapEl = drawMap(); mapEl.style.width = mapEl.style.height = `${SIZE * ZOOM}px`; const m = $('map'); m.append(mapEl); king = make('i', 'king'); mate = make('i', 'mate'); pin = make('i', 'pin', '<svg viewBox="0 0 20 24"><path d="m10 1 8 21-8-5-8 5z"/></svg>'); ring = make('i', 'ring', '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="10.5"/><circle cx="15" cy="15" r="10.5"/></svg>'); way = make('div', 'way', `<svg width="100%" height="100%"><path/><path/></svg>`); m.append(way, king, mate, ring, pin);
  document.querySelectorAll('[data-icon]').forEach(e => { e.insertAdjacentHTML('afterbegin', ICON[e.dataset.icon]); });
}
// 표시는 모두 실제 자리에만 둡니다. 지도 밖으로 나가면 종이 가장자리에서 잘려 보이지 않습니다
const put = (e, dx, dz, show) => { e.style.opacity = show ? 1 : 0; e.style.transform = `translate(${dx * ZOOM}px,${dz * ZOOM}px)`; };
const signs = []; // 부탁이나 보답이 있는 사람
export function updateMap(p, yaw, boss, friend, givers = []) {
  givers.forEach((o, i) => { const e = signs[i] ??= $('map').insertBefore(make('i', 'sign'), ring), k = o.mark === 'new' ? '!' : o.mark === 'ready' ? '?' : ''; if (e.now !== k) { e.now = k; e.innerHTML = k && `<b>${k}</b>`; } put(e, o.x - p.x, o.z - p.z, !!k); });
  const R = $('map').R ??= $('map').clientWidth / 2; mapEl.style.transform = `translate(${R - (p.x - X0) * ZOOM}px,${R - (p.z - Z0) * ZOOM}px)`; pin.style.transform = `rotate(${PI - yaw}rad)`;
  put(king, (boss?.pos.x ?? 0) - p.x, (boss?.pos.z ?? 0) - p.z, !!boss); put(mate, (friend?.x ?? 0) - p.x, (friend?.z ?? 0) - p.z, !!friend);
}
// 목적지: 길을 따라가는 점선과 동그라미. 점선은 목적지에서부터 그려서, 걸어도 점이 땅에 붙어 있습니다
const RING = 10.5; let route = [];
export function updateGoal(dt, p, goal) {
  way.style.opacity = goal ? 1 : 0; put(ring, (goal?.x ?? 0) - p.x, (goal?.z ?? 0) - p.z, !!goal); if (!goal) { wayAt = ''; return; }
  const k = Math.round(goal.x) + ',' + Math.round(goal.z); if ((wayT -= dt) <= 0 || k !== wayAt) { wayT = 0.2; wayAt = k; route = findRoute(p, goal); }
  const R = $('map').R, pts = route.map(([x, z]) => [(x - p.x) * ZOOM, (z - p.z) * ZOOM]).reverse(), e = pts[0] = [(goal.x - p.x) * ZOOM, (goal.z - p.z) * ZOOM]; pts[pts.length - 1] = [0, 0]; const away = q => hypot(q[0] - e[0], q[1] - e[1]);
  const i = pts.findIndex(q => away(q) >= RING); let d = ''; // 동그라미 테두리에서 시작합니다
  if (i > 0) { const a = pts[i - 1], b = pts[i]; let lo = 0, hi = 1; for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (away([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]) < RING) lo = m; else hi = m; } d = 'M' + [[a[0] + (b[0] - a[0]) * hi, a[1] + (b[1] - a[1]) * hi], ...pts.slice(i)].map(v => (v[0] + R).toFixed(1) + ' ' + (v[1] + R).toFixed(1)).join('L'); }
  for (const o of way.querySelectorAll('path')) o.setAttribute('d', d);
}
// 얻은 물건을 잠깐 알려 줍니다
let gotT = 0; export function showGot(name, color, n) { const e = $('got'); e.innerHTML = ''; const i = make('i'); i.style.background = color; e.append(i, name); if (n) e.append(make('b', '', String(n))); e.classList.add('on'); gotT = 3.2; }
export const updateGot = dt => { if (gotT > 0 && (gotT -= dt) <= 0) $('got').classList.remove('on'); };
// 걸으면서 하는 말: 머리 위에 잠깐 뜹니다
let bub, bubO = null, bubT = 0;
export function saySoft(o, text, t = 3) { bub ??= document.body.appendChild(make('div', 'hud')); bub.id = 'bubble'; bub.textContent = text; bubO = o; bubT = t; }
export function updateSoft(dt, camera, v, hide) {
  if (!bub) return; bubT -= dt; const o = bubO; v.set(o.x, o.y + 2.02, o.z); const d = v.distanceTo(camera.position); v.project(camera); const on = bubT > 0 && !hide && v.z < 1 && abs(v.x) < 1.1 && abs(v.y) < 1.1 && d < 34; bub.classList.toggle('on', on); if (v.z < 1) bub.style.transform = `translate(${clamp((v.x + 1) / 2 * innerWidth, bub.offsetWidth / 2 + 10, innerWidth - bub.offsetWidth / 2 - 10)}px,${clamp((1 - v.y) / 2, 0.13, 0.9) * innerHeight}px) translate(-50%,calc(-100% - ${(o.signH ?? 0).toFixed(0)}px))`;
}
addEventListener('resize', () => { $('map').R = undefined; });

// ---------- 대화창 ----------
// 쪽: '글' 또는 { text, pick: [[고를 말, 이어질 쪽들], ...] }. 글에서 *별표*로 감싼 말은 색을 달리합니다
export class Dialog {
  constructor(sound) {
    this.sound = sound; this.on = false; const b = this.box = make('div', '', `<div class="picks"></div><div class="say">${END}<div class="body"><b></b><p></p><i class="more"></i></div>${END}</div><div class="tip"><span><kbd>E</kbd>다음</span><span><kbd>Esc</kbd>대화 끝내기</span></div>`); b.id = 'talk'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', '대화'); document.body.append(b);
    this.name = b.querySelector('b'); this.text = b.querySelector('p'); this.picks = b.querySelector('.picks'); this.more = b.querySelector('.more'); this.live = make('div', 'live'); this.live.setAttribute('aria-live', 'polite'); b.append(this.live);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!e.target.closest('.picks')) this.next(); }); b.addEventListener('contextmenu', e => e.preventDefault());
  }
  open(who, pages, { pitch = 170, page, done, chose } = {}) { this.chose = chose; this.on = true; this.who = who; this.pages = [...pages]; this.pitch = pitch; this.turned = page; this.done = done; this.box.classList.add('on'); this.name.textContent = who; this.wait = 0.45; this.show(); }
  show() {
    const p = this.page = this.pages.shift(), src = typeof p === 'string' ? p : p.text; this.text.textContent = ''; this.chars = []; let hot = false, word = null;
    // 낱말째 묶어 두면 글자가 나오는 동안 줄이 바뀌지 않습니다
    for (const c of src) { if (c === '*') { hot = !hot; continue; } if (c === ' ') { word = null; this.text.append(' '); this.chars.push(null); continue; } if (!word) { word = make('span', 'w'); this.text.append(word); } const e = make('span', hot ? 'c hot' : 'c'); e.textContent = c; word.append(e); this.chars.push(e); }
    this.at = 0; this.t = 0; this.picks.classList.remove('on'); this.more.classList.remove('on'); this.box.querySelector('.tip').firstChild.innerHTML = p.pick ? '<kbd>W S</kbd>고르기&ensp;<kbd>E</kbd>정하기' : '<kbd>E</kbd>다음'; this.live.textContent = `${this.who}: ${src.replaceAll('*', '')}`; this.turned?.();
  }
  get typing() { return this.on && this.at < this.chars.length; }
  finish() { for (; this.at < this.chars.length; this.at++) this.chars[this.at]?.classList.add('on'); this.full(); }
  full() { if (this.page.pick) { this.sel = 0; this.picks.innerHTML = ''; this.page.pick.forEach(([t], i) => { const b = make('button'); b.textContent = t; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType === 'touch' && this.page.pick[i][3] && this.sel !== i) this.select(i); else this.choose(i); }); b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') this.select(i); }); this.picks.append(b); }); this.select(0, true); this.picks.classList.add('on'); } else { this.more.classList.toggle('end', !this.pages.length); this.more.classList.add('on'); } }
  select(i, quiet) { const n = this.page.pick.length; this.sel = (i + n) % n; [...this.picks.children].forEach((b, k) => b.classList.toggle('sel', k === this.sel)); this.page.pick[this.sel][3]?.(); if (!quiet) this.sound.tone(520, 500, 0.05, 0.05, 'triangle'); }
  choose(i) { const go = this.page.pick[i][1], key = this.page.pick[i][2]; if (key) this.chose?.(key); this.sound.tone(440, 660, 0.12, 0.08, 'triangle'); this.pages = [...(typeof go === 'function' ? go() : go)]; if (this.pages.length) this.show(); else this.close(); }
  next() { if (!this.on || this.wait > 0) return; if (this.typing) return this.finish(); if (this.page.pick) return this.choose(this.sel); this.sound.tone(392, 494, 0.09, 0.06, 'triangle'); if (this.pages.length) this.show(); else this.close(); }
  move(d) { if (this.on && !this.typing && this.page.pick) this.select(this.sel + d); }
  close() { if (!this.on) return; this.on = false; this.box.classList.remove('on'); this.done?.(); }
  key(e) { const c = e.code; if (['KeyE', 'Space', 'Enter', 'KeyJ', 'NumpadEnter'].includes(c)) this.next(); else if (c === 'Escape') this.close(); else if (c === 'KeyW' || c === 'ArrowUp') this.move(-1); else if (c === 'KeyS' || c === 'ArrowDown') this.move(1); e.preventDefault(); }
  update(dt) {
    if (!this.on) return; if (this.wait > 0) { this.wait -= dt; return; } if (!this.typing) return; this.t -= dt;
    while (this.t <= 0 && this.typing) { const e = this.chars[this.at++]; if (!e) { this.t += 0.03; continue; } e.classList.add('on'); const c = e.textContent, stop = /[.?!…]/.test(c); this.t += stop ? 0.26 : c === ',' ? 0.14 : 0.036; if (!stop && this.at % 2) { const f = this.pitch * (0.92 + 0.22 * ((c.codePointAt(0) * 7) % 11) / 11); this.sound.tone(f, f * 0.9, 0.065, 0.045, 'triangle'); } } // 글자마다 목소리 높이가 조금씩 다릅니다
    if (!this.typing) this.full();
  }
}
