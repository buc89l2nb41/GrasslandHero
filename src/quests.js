// 부탁과 보답, 그리고 머리 위 표시.
// '!' 받을 부탁이 있음, 금빛 '?' 보답을 받을 수 있음, 빛바랜 '?' 부탁을 하는 중
import * as THREE from 'three';
import { sin, abs, clamp } from './world.js';
import { ITEMS } from './dye.js';
import { baseLines } from './talk.js';

// 재료를 모아다 주는 작은 부탁. 촌장의 부탁을 받은 뒤부터 나옵니다
const FAVOR = {
  '약초사': { item: 'shroom', n: 3, gift: 'heart',
    ask: ['마침 잘 오셨어요! 기운이 솟는 *탕약*을 달이려는데 재료가 하나 모자라요.', '*버섯 갓 세 개*만 구해다 주시겠어요? 버섯돌이가 떨어뜨리는 그거요. 첫 잔은 용사님께 드릴게요!'], yes: ['고마워요! 버섯돌이는 멀리서도 달려드니 조심하세요.'],
    wait: k => `버섯 갓이 아직 *${k}개* 모자라요. 천천히 모아 오세요!`, ready: '와, *버섯 갓*을 다 모으셨네요! 탕약에 넣게 *세 개*를 주시겠어요?', thanks: ['자, 쭉 들이켜세요! 조금 쓰지만 *몸이 튼튼해질* 거예요.'] },
  '대장장이': { item: 'slime', n: 4, gift: 'sword',
    ask: ['네 검, 날이 조금 무르네. 내가 *벼려* 줄 수 있는데 말이야.', '달군 쇠를 식히는 데는 *초록 방울*이 최고거든. *네 개*만 가져와. 값은 그걸로 됐어.'], yes: ['좋아. 초록 슬라임을 잡으면 나올 거야. 화덕은 달궈 놓을게.'],
    wait: k => `초록 방울이 *${k}개* 더 있어야 해. 화덕은 달궈 놨어.`, ready: '오, *초록 방울*을 다 모았군. *네 개*를 써서 지금 벼려 줄까?', thanks: ['…치익! 됐다. 휘둘러 봐, *한 대 한 대*가 전보다 묵직할 거야.'] },
};
const v = new THREE.Vector3();
const CHIEF = {
  ask: yes => ['오, 견습 용사로군. 먼 길 오느라 고생 많았네.', '요즘 강 건너 초원에 *몬스터*가 부쩍 늘었어. 양 떼도 풀어 놓지를 못하고 있다네.', { text: '*열 마리*만 줄여 주면 한숨 돌릴 텐데. 해 주겠나?', pick: [['맡겨 주세요', () => { yes(); return ['고맙네! 일이 끝나면 꼭 들르게. *보답*은 넉넉히 하겠네.', '다치면 무리하지 말고 *야영지 모닥불* 앞에 앉아 쉬게나.']; }], ['조금 무서운데요', () => { yes(); return ['허허, 나도 자네 나이엔 그랬지. 서두르지 말고 *할 수 있는 만큼만* 해 보게.', '싸우는 법이 궁금하거든 *대장장이*에게 물어보게. 검과 방패라면 훤하니까.']; }]] }],
  ready: ['자네가 *왕슬라임*까지 물리쳤다지! 이제 아무도 견습이라고 부르지 못하겠어.', '이건 우리 집안에 내려오던 *생명의 부적*일세. 자네가 지니는 게 맞겠네. 받아 주게.'],
};

// ---------- 표시 그림 ----------
// 나무를 깎아 금칠한 것처럼: 짙은 테두리, 금빛 몸, 해를 받는 왼쪽 면
function glyph(kind, dull) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192; const x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round';
  const body = new Path2D(), dot = new Path2D(); dot.moveTo(64, 140); dot.lineTo(82, 157); dot.lineTo(65, 177); dot.lineTo(46, 159); dot.closePath();
  if (kind === '!') { body.moveTo(42, 22); body.quadraticCurveTo(64, 10, 87, 20); body.lineTo(73, 124); body.lineTo(56, 125); body.closePath(); }
  else { body.moveTo(24, 62); body.bezierCurveTo(22, 6, 108, 4, 106, 56); body.bezierCurveTo(105, 88, 75, 88, 75, 124); body.lineTo(53, 125); body.bezierCurveTo(51, 84, 80, 78, 80, 57); body.bezierCurveTo(80, 34, 50, 36, 49, 65); body.closePath(); }
  const [ink, gold, lit] = dull ? ['#3b362c', '#a19a88', '#c2bba8'] : ['#3a2410', '#f0ae2c', '#ffe08a'];
  x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 17; for (const p of [body, dot]) x.stroke(p); x.fillStyle = gold; for (const p of [body, dot]) { x.fill(p); x.save(); x.clip(p); x.strokeStyle = lit; x.lineWidth = 11; x.translate(5, 4); x.stroke(p); x.translate(-5, -4); x.fillStyle = gold; x.translate(9, 5); x.fill(p); x.restore(); x.fillStyle = gold; }
  return c.toDataURL();
}

export class Quests {
  constructor({ looks, old, chief, dyer, escort, loot, shop, game, reward, start }) {
    Object.assign(this, { old, chief, dyer, escort, loot, shop, game, reward }); this.state = {}; this.paid = false; this.gift = null; this.sword = false;
    const M = { new: glyph('!'), ready: glyph('?'), wait: glyph('?', true) }; this.M = M; this.givers = [old, chief, dyer, ...looks.filter(o => FAVOR[o.name])];
    for (const o of this.givers) { const s = o.sign = document.body.appendChild(document.createElement('img')); s.className = 'hud sign'; s.alt = ''; }
    chief.script = c => (c.done ? (this.paid ? null : (this.gift = () => { this.paid = true; reward('heart', '촌장의 보답입니다'); }, CHIEF.ready)) : c.king ? null : game.metChief ? null : CHIEF.ask(() => { game.metChief = true; this.gift = start; }));
    for (const o of looks) if (FAVOR[o.name]) o.script = c => this.favor(o, c);
  }
  favor(o, c) {
    const F = FAVOR[o.name], st = this.markOf(o), talk = ['다른 이야기', () => baseLines(o, c)]; if (!st) return null;
    const hand = { text: F.ready, pick: [['나중에 할게요', []], [`네, ${ITEMS[F.item].name} ${F.n}개를 줄게요`, () => { this.loot.n[F.item] -= F.n; this.state[o.name] = 'done'; this.gift = () => { if (F.gift === 'sword') this.sword = true; this.reward(F.gift, `${o.name}의 보답입니다`); }; return F.thanks; }], talk] };
    if (st === 'new') return [F.ask[0], { text: F.ask[1], pick: [['구해 올게요', () => { this.state[o.name] = 'on'; return this.loot.n[F.item] >= F.n ? [hand] : F.yes; }], ['나중에 할게요', []], talk] }];
    if (st === 'wait') return [{ text: F.wait(F.n - this.loot.n[F.item]), pick: [['알겠어요', []], talk] }];
    return [hand];
  }
  // 이야기가 끝난 뒤에 보답을 건넵니다. 이야기하는 동안에는 화면 글자가 숨어 있기 때문입니다
  finish(o) { o.heard = true; if (o === this.old && this.escort.mode === 'arrive') this.gift = () => this.reward('berry', '노인이 주워 둔 것을 주었습니다'); const g = this.gift; this.gift = null; g?.(); }
  markOf(o) {
    const g = this.game, n = this.loot.n;
    if (o === this.old) return { lost: 'new', arrive: 'ready' }[this.escort.mode] ?? null;
    if (o === this.chief) return g.done ? (this.paid ? null : 'ready') : g.metChief ? 'wait' : 'new';
    if (o === this.dyer) return this.shop.open ? null : n.king ? 'ready' : o.heard ? 'wait' : 'new';
    const F = FAVOR[o.name], s = this.state[o.name]; if (!F || s === 'done' || g.king || !(g.metChief || g.done)) return null; return s === 'on' ? (n[F.item] >= F.n ? 'ready' : 'wait') : 'new';
  }
  // 천막이나 지붕에 묻히지 않게 화면 위에 그립니다. 멀수록 작아지되 알아볼 만큼은 남습니다
  update(time, camera, hide) {
    for (const o of this.givers) {
      const s = o.sign, k = o.mark = this.markOf(o); v.set(o.x, o.y + 1.95 * o.size, o.z); const d = v.distanceTo(camera.position); v.project(camera);
      const on = !!k && !hide && v.z < 1 && abs(v.x) < 1.04 && v.y > -1 && v.y < 1.1 && d < (k === 'wait' ? 16 : 48); if (s.on !== on) { s.on = on; s.classList.toggle('on', on); } o.signH = 0; if (!on) continue;
      const h = clamp(430 / d, 33, 56) * (k === 'wait' ? 0.72 : 1); o.signH = h; if (s.kind !== k) { s.kind = k; s.src = this.M[k]; } s.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight - (k === 'wait' ? 0 : 2.5 + 2.5 * sin(time * 2.6 + o.x))).toFixed(1)}px) translate(-50%,-100%) scale(${(h / 54).toFixed(3)})`;
    }
  }
}

