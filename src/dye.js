// 몬스터가 떨어뜨리는 염료 재료와 염색집.
// 슬라임의 방울과 버섯 갓은 색이 되고, 왕슬라임의 왕방울은 그 색이 빠지지 않게 잡아 줍니다. 그래서 왕방울을 가져와야 염색을 시작합니다
import * as THREE from 'three';
import { PI, TAU, sin, cos, max, min, hypot, smooth, floorY, waterY } from './world.js';

// cape 망토 색, tunic 옷 색(비우면 원래 그림 그대로), need 드는 재료
export const DYES = {
  blue: { name: '파랑', cape: 0x27529f, tunic: null },
  jade: { name: '옥색', cape: 0x2b7f80, tunic: 0x1d5158, need: 'slime' },
  rose: { name: '딸기색', cape: 0xb03c50, tunic: 0x7c2c3a, need: 'berry' },
  rust: { name: '주홍색', cape: 0x9a3f20, tunic: 0x83371a, need: 'shroom' },
  royal: { name: '왕의 보라', cape: 0x683a86, tunic: 0x4c2a60 },
};
export const ITEMS = { slime: { name: '초록 방울', color: 0x35c98e }, berry: { name: '분홍 방울', color: 0xf0587e }, shroom: { name: '버섯 갓', color: 0xc9452a }, king: { name: '왕방울', color: 0x5a78ee } };
const COST = 2, TOUCH = matchMedia('(pointer: coarse)').matches;

// ---------- 떨어진 재료 ----------
const V = pts => pts.map(p => new THREE.Vector2(...p));
const DROP = new THREE.LatheGeometry(V([[0, -0.95], [0.45, -0.88], [0.82, -0.58], [0.96, -0.12], [0.86, 0.30], [0.58, 0.66], [0.28, 0.95], [0.10, 1.22], [0, 1.38]]), 26), CAP = new THREE.LatheGeometry(V([[0, 0.05], [0.5, 0.02], [0.92, -0.12], [1.04, -0.05], [1.0, 0.16], [0.82, 0.48], [0.5, 0.72], [0, 0.82]]), 26), DOT = new THREE.SphereGeometry(1, 10, 8);
function model(kind) {
  const g = new THREE.Group(), c = ITEMS[kind].color, shroom = kind === 'shroom';
  const m = new THREE.MeshStandardMaterial(shroom ? { color: c, roughness: 0.45, side: THREE.DoubleSide } : { color: c, roughness: 0.10, transparent: true, opacity: 0.88, emissive: c, emissiveIntensity: 0.16 }), o = new THREE.Mesh(shroom ? CAP : DROP, m); o.castShadow = true; g.add(o);
  if (shroom) for (const [a, e, r] of [[0.4, 0.5, 0.19], [2.3, 0.75, 0.17], [4.2, 0.45, 0.2], [5.5, 0.95, 0.14]]) { const d = new THREE.Mesh(DOT, SPOT); d.position.set(sin(a) * cos(e) * 0.98, 0.05 + sin(e) * 0.76, cos(a) * cos(e) * 0.98); d.scale.setScalar(r); d.scale.y *= 0.55; g.add(d); }
  else { const s = new THREE.Mesh(DOT, CORE); s.scale.set(0.16, 0.24, 0.08); s.position.set(-0.42, 0.34, 0.66); g.add(s); } // 방울에 맺힌 빛
  return g;
}
const SPOT = new THREE.MeshStandardMaterial({ color: 0xfff2da, roughness: 0.7 }), CORE = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
export class Loot {
  constructor(scene, { parts, pick }) { this.scene = scene; this.parts = parts; this.pick = pick; this.list = []; this.n = { slime: 0, berry: 0, shroom: 0, king: 0 }; }
  get crown() { return this.list.find(d => d.kind === 'king') ?? null; } // 아직 줍지 않은 왕방울
  drop(kind, pos) {
    const g = model(kind), a = Math.random() * TAU, s = kind === 'king' ? 0.30 : kind === 'shroom' ? 0.19 : 0.14; g.position.set(pos.x, max(pos.y, floorY(pos.x, pos.z)) + 0.5, pos.z); this.scene.add(g);
    this.list.push({ kind, g, s, x: pos.x, y: g.position.y, z: pos.z, vx: sin(a) * 1.1, vz: cos(a) * 1.1, vy: 3.6, t: 0, spark: 0 }); if (this.list.length > 24) this.remove(this.list.find(d => d.kind !== 'king'));
  }
  remove(d) { this.scene.remove(d.g); d.g.children[0].material.dispose(); this.list.splice(this.list.indexOf(d), 1); }
  update(dt, time, hero) {
    for (const d of [...this.list]) {
      d.t += dt; const base = max(floorY(d.x, d.z), waterY(d.x, d.z) - 0.1) + d.s + 0.22; // 풀에 묻히지 않게 조금 떠 있습니다
      d.vy -= 11 * dt; d.y += d.vy * dt; d.x += d.vx * dt; d.z += d.vz * dt; if (d.y < base) { d.y = base; d.vy = d.vy < -1.4 ? -d.vy * 0.42 : 0; d.vx *= 0.5; d.vz *= 0.5; }
      const dx = hero.pos.x - d.x, dz = hero.pos.z - d.z, l = hypot(dx, dz), up = hero.state !== 'down'; if (d.t > 0.7 && up && l < 2.6) { const v = min(1, (7 - l * 1.6) * dt / max(l, 0.1)); d.x += dx * v; d.z += dz * v; d.y += (hero.pos.y + 0.9 - d.y) * min(1, dt * 6); if (l < 0.6) { this.n[d.kind]++; this.remove(d); this.pick(d.kind, d); continue; } } // 가까이 가면 끌려옵니다
      const left = d.kind === 'king' ? 9 : 50 - d.t; if (left <= 0) { this.remove(d); continue; }
      const wob = 1 + 0.06 * sin(time * 4 + d.x); d.g.position.set(d.x, d.y + 0.05 * sin(time * 2.2 + d.z), d.z); d.g.rotation.y = time * 0.9 + d.x; d.g.scale.set(d.s * wob, d.s * (2 - wob), d.s * wob).multiplyScalar(smooth(0, 0.18, d.t) * smooth(0, 2, left));
      if ((d.spark -= dt) < 0 && l < 40) { d.spark = 0.5 + Math.random() * 0.5; const c = new THREE.Color(ITEMS[d.kind].color); this.parts.emit(d.x + (Math.random() - 0.5) * d.s * 2, d.y + Math.random() * d.s * 2, d.z + (Math.random() - 0.5) * d.s * 2, { kind: 0, size: 0.022, col: [0.5 + c.r * 1.6, 0.5 + c.g * 1.6, 0.5 + c.b * 1.6], life: 0.9, vy: 0.45, drag: 1 }); }
    }
  }
}

// ---------- 염색집 ----------
// wear(part, dye) 입히기(미리 보기도 같은 함수), done(part, dye) 물들인 순간, frame(part) 카메라
export class DyeShop {
  constructor(loot, { wear, done, frame }) { this.loot = loot; this.wear = wear; this.dyed = done; this.frame = frame; this.open = false; this.now = { cape: 'blue', tunic: 'blue' }; }
  restore() { for (const p of ['cape', 'tunic']) this.wear(p, DYES[this.now[p]]); }
  script(won) {
    if (this.open) return [this.menu('어서 오세요! 오늘은 *무엇을* 물들일까요?')];
    if (this.loot.n.king) return ['세상에, 그건 *왕방울*이잖아요! 이것만 있으면 어떤 색도 빠지지 않아요.', { text: '초원길도 열렸으니 이제 마음껏 물들일 수 있겠네요. 첫 손님은 당연히 *용사님*이에요!', pick: [['부탁할게요', () => { this.open = true; return [this.menu('왕방울은 *보라색*도 낸답니다. 무엇을 물들일까요?')]; }], ['나중에 할게요', () => { this.open = true; return ['그럼요. 언제든 들러 주세요!']; }]] }];
    return won ? ['왕슬라임을 물리치셨다면서요! 혹시 그 자리에 *커다란 방울* 하나 안 떨어져 있던가요?', '그게 있어야 색이 빠지지 않거든요. 보이면 꼭 *주워* 와 주세요!'] : null;
  }
  menu(text) { return { text, pick: [['망토', () => [this.colors('cape')]], ['옷', () => [this.colors('tunic')]], ['이제 됐어요', ['잘 어울려요! 싫증 나면 또 오세요.']]] }; }
  colors(part, text) {
    this.frame(part); const now = this.now[part], n = this.loot.n, back = () => { this.restore(); this.frame(null); return [this.menu('또 물들일 것이 있나요?')]; };
    const pick = Object.entries(DYES).sort(([a], [b]) => (b === now) - (a === now)).map(([id, d]) => [`${d.name}${id === now ? ' · 지금 색' : d.need ? ` · ${ITEMS[d.need].name} ${n[d.need]}/${COST}` : ''}`, () => {
      if (id === now) return back(); if (d.need && n[d.need] < COST) { this.restore(); return [this.colors(part, `${d.name}을 내려면 *${ITEMS[d.need].name}* 두 개가 있어야 해요. 다른 색은 어때요?`)]; }
      return [this.confirm(part, id, back)]; }, null, () => this.wear(part, d)]); pick.push(['그만두기', back, null, () => this.restore()]);
    return { text: text ?? `${part === 'cape' ? '*망토*는' : '*옷*은'} 어떤 색으로 할까요? ${TOUCH ? '한 번 누르면 *대 보고*, 한 번 더 누르면 골라요.' : '고르기 전에 *대 보셔도* 돼요.'}`, pick };
  }
  // 실수로 누르지 않게 한 번 더 묻습니다. 처음 골라져 있는 것은 '아니요'이고, 묻는 동안 그 색을 입혀 둡니다
  confirm(part, id, back) {
    const d = DYES[id], n = this.loot.n, what = part === 'cape' ? '망토' : '옷'; this.wear(part, d);
    return { text: `${what}${part === 'cape' ? '를' : '을'} *${d.name}*${d.name.endsWith('보라') ? '로' : '으로'} 물들일까요? ${d.need ? `*${ITEMS[d.need].name} ${COST}개*를 써요.` : '재료는 들지 않아요.'}`, pick: [['아니요, 더 볼게요', () => { this.restore(); return [this.colors(part)]; }], ['네, 물들여 주세요', () => {
      if (d.need) n[d.need] -= COST; this.now[part] = id; this.restore(); this.dyed(part, d); return [`짠! *${d.name}* ${what}${part === 'cape' ? '예요' : '이에요'}. 어때요, 곱게 들었죠?`, ...back()]; }]] };
  }
}
