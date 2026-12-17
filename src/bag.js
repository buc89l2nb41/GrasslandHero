// 아이템 창: 주운 염료 재료와 지닌 장비를 봅니다. 열려 있는 동안 세상은 멈춥니다
import { DYES, ITEMS } from './dye.js';
import { ICON } from './ui.js';
const css = h => '#' + h.toString(16).padStart(6, '0'), make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const svg = s => `<svg viewBox="0 0 40 40" aria-hidden="true">${s}</svg>`;
const drop = (c, k = 1) => svg(`<g transform="translate(20 21) scale(${k})"><path fill="${c}" d="M0-16C3-9 11-4 11 4 11 10.500 6 14.500 0 14.500S-11 10.500-11 4C-11-4-3-9 0-16z"/><path fill="#000" opacity=".18" d="M11 4C11 10.500 6 14.500 0 14.500-4 14.500-7.500 12.700-9.500 9.700-2 12 7 9 8.500-2.500 10-.5 11 1.600 11 4z"/><path fill="#fff" opacity=".75" d="M-6.500 1c.4-3 2-5 3.800-6.600.6 2-.6 4-1.200 6.800-.5 2-2.800 1.800-2.600-.2z"/></g>`);
const cap = c => svg(`<path fill="#e9dcc0" d="M15 24h10l2 9q-7 4-14 0z"/><path fill="${c}" d="M4 25C4 14 11 6 20 6s16 8 16 19c-5 3-27 3-32 0z"/><g fill="#fff2da"><ellipse cx="14" cy="15" rx="3.200" ry="2.600"/><ellipse cx="25" cy="12" rx="2.600" ry="2"/><ellipse cx="28" cy="20" rx="3" ry="2.300"/><ellipse cx="18" cy="22" rx="2.200" ry="1.600"/></g>`);
const cape = c => svg(`<path fill="${c}" d="M12 5q8 4 16 0l6 28q-14 5-28 0z"/><path fill="#000" opacity=".18" d="M12 5q8 4 16 0l.6 3q-8.600 4-17.200 0z"/><g fill="none" stroke="#e2b04a" stroke-width="1.600" stroke-linecap="round"><path d="M14 26q3-2 6 0t6 0M15 29.500q2.500-1.800 5 0t5 0M20 12v2.500M13.500 14.500l1.600 2M26.500 14.500l-1.600 2"/></g><path fill="#e2b04a" d="M15 23a5 5 0 0 1 10 0z"/>`);
const tunic = c => svg(`<path fill="#ece2cb" d="M5 20l4 2-2 6-5-2zM35 20l-4 2 2 6 5-2z"/><path fill="${c}" d="M14 5l6 5 6-5 7 4 3 11-6 3-2-5 2 17q-10 4-20 0l2-17-2 5-6-3L7 9z"/><path fill="#ece2cb" d="M15.500 5 20 14l4.500-9L20 8z"/><path fill="#6b4228" d="M11.400 23q8.600 3 17.200 0l.4 3.500q-9 3-18 0z"/>`);

const NEED = Object.fromEntries(Object.values(DYES).filter(d => d.need).map(d => [d.need, d.name])), FROM = { slime: '초록 슬라임', berry: '딸기 슬라임', shroom: '버섯돌이' };
const stuff = k => ({ name: ITEMS[k].name, count: s => s.n[k], icon: () => (k === 'shroom' ? cap(css(ITEMS[k].color)) : drop(css(ITEMS[k].color), k === 'king' ? 1.12 : 0.86)), text: s => k === 'king' ? (s.n.king ? '왕슬라임이 남긴 커다란 방울입니다. 물들인 색이 빠지지 않게 잡아 줍니다.' + (s.open ? '' : ' 염색집 주인에게 가져다주세요.') : '왕슬라임이 지닌 커다란 방울입니다. 이것이 있어야 염색을 할 수 있습니다.') : `${FROM[k]}${k === 'shroom' ? '가' : '이'} 떨어뜨립니다. 염색집에서 ${NEED[k]}을 낼 때 두 개씩 씁니다.` });
const worn = (part, name, draw) => ({ name, icon: s => draw(css(part === 'tunic' ? DYES[s.now.tunic].tunic ?? 0x24365f : DYES[s.now.cape].cape)), text: s => `지금 색은 ${DYES[s.now[part]].name}입니다. ${s.open ? '염색집에서 다른 색으로 물들일 수 있습니다.' : '왕방울이 있으면 염색집에서 물들일 수 있습니다.'}` });
const ROWS = [
  ['재료', ['slime', 'berry', 'shroom', 'king'].map(stuff)],
  ['장비', [{ name: '한손검', icon: () => ICON.sword, text: s => '세 번까지 이어서 벱니다. 마지막 한 번이 가장 셉니다.' + (s.sword ? ' 대장장이가 벼려 주어 더 묵직합니다.' : '') }, { name: '태양 방패', icon: () => ICON.shield, text: () => '앞에서 오는 공격을 막고 몬스터를 튕겨 냅니다.' }, worn('cape', '망토', cape), worn('tunic', '옷', tunic)]],
];
export class Bag {
  constructor(sound, state) { // state(): { n 개수, now 입은 색, open 염색 가능 }
    this.sound = sound; this.state = state; this.on = false; this.sel = 0; this.list = ROWS.flatMap(r => r[1]);
    const b = this.box = make('div', '', '<div class="win" role="dialog" aria-modal="true" aria-label="아이템"><header><b>아이템</b><button class="x" aria-label="닫기"><svg viewBox="0 0 20 20"><path d="M4 4l12 12M16 4 4 16"/></svg></button></header><div class="rows"></div><div class="info" aria-live="polite"><b></b><p></p></div><div class="tip"><span><kbd>W A S D</kbd>고르기</span><span><kbd aria-label="I"><svg class="ki" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0h10v2.600H6.500v6.800H10V12H0V9.400h3.500V2.600H0z"/></svg></kbd>닫기</span></div></div>'); b.id = 'bag'; document.body.append(b); this.cells = [];
    const rows = b.querySelector('.rows'); for (const [t, items] of ROWS) { rows.append(make('h3', '', t)); const r = make('div', 'row'); rows.append(r); for (const it of items) { const c = make('button', 'cell'), i = this.cells.length; c.addEventListener('pointerdown', e => { e.preventDefault(); this.select(i); }); c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.select(i); }); r.append(c); this.cells.push(c); } }
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.target === b || e.target.closest('.x')) this.close(); }); b.addEventListener('contextmenu', e => e.preventDefault());
  }
  open() { const s = this.state(); this.on = true; this.list.forEach((it, i) => { const c = this.cells[i], n = it.count?.(s); c.innerHTML = it.icon(s) + (n === undefined ? '' : `<em>${n}</em>`); c.classList.toggle('none', n === 0); c.setAttribute('aria-label', it.name + (n === undefined ? '' : ` ${n}개`)); }); this.box.classList.add('on'); this.select(this.sel, true); this.sound.tone(392, 587, 0.1, 0.07, 'triangle'); }
  close() { if (!this.on) return; this.on = false; this.box.classList.remove('on'); this.sound.tone(494, 370, 0.09, 0.06, 'triangle'); }
  select(i, quiet) { if (i === this.sel && !quiet) return; this.sel = i; const it = this.list[i], s = this.state(); this.cells.forEach((c, k) => c.classList.toggle('sel', k === i)); this.box.querySelector('.info b').textContent = it.name; this.box.querySelector('.info p').textContent = it.text(s); if (!quiet) this.sound.tone(520, 500, 0.05, 0.05, 'triangle'); }
  key(e) {
    const c = e.code, i = this.sel, n = this.cells.length; e.preventDefault(); if (['KeyI', 'Escape'].includes(c)) { if (!e.repeat) this.close(); return; }
    if (c === 'KeyA' || c === 'ArrowLeft') this.select(i % 4 ? i - 1 : i + 3); else if (c === 'KeyD' || c === 'ArrowRight') this.select(i % 4 < 3 ? i + 1 : i - 3); else if (['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'].includes(c)) this.select((i + 4) % n);
  }
}
