// 길 잃은 노인을 마을까지 바래다주기.
// 노인은 정해 둔 길 위에서만 움직이고, 용사가 그 길을 따라간 만큼 뒤따라옵니다. 그래서 물가나 나무에 걸리지 않습니다.
// 차례: lost 야영지에서 기다림 → go 함께 걷기 → arrive 마을 어귀 도착 → back 다리 앞으로 돌아감 → home 다리지기
import { PATHS, PI, sin, cos, abs, min, max, clamp, smooth, hypot, damp, angDiff, floorY, addSolid } from './world.js';

function line(src) { // 모난 길을 둥글리고 0.5m마다 점을 찍습니다
  let p = src; for (let k = 0; k < 2; k++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i]; q.push([a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]); } q.push(p.at(-1)); p = q; }
  const out = [p[0]]; let left = 0.5; for (let i = 1; i < p.length; i++) { let [a, b] = p[i - 1]; const [c, d] = p[i]; let l = hypot(c - a, d - b); while (l >= left && l > 0) { a += (c - a) * left / l; b += (d - b) * left / l; out.push([a, b]); l = hypot(c - a, d - b); left = 0.5; } left -= l; }
  const len = (out.length - 1) * 0.5; return { len, at(s) { const u = clamp(s * 2, 0, out.length - 1.001), i = u | 0, f = u - i, a = out[i], b = out[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])]; }, near(x, z) { let q = 1e9, k = 0; out.forEach((p, i) => { const d = hypot(p[0] - x, p[1] - z); if (d < q) { q = d; k = i; } }); return [k / 2, q]; } };
}
const to = (list, x, z) => list.reduce((b, p, i) => (hypot(p[0] - x, p[1] - z) < hypot(list[b][0] - x, list[b][1] - z) ? i : b), 0);
const camp = PATHS.find(p => hypot(p.at(-1)[0] - 106.2, p.at(-1)[1] - 56.5) < 4 && p.length < 40), mid = PATHS.find(p => hypot(p[0][0] - 20, p[0][1] - 46) < 2 && p.length > 20), main = PATHS.find(p => hypot(p.at(-1)[0] - 20, p.at(-1)[1] - 46) < 2 && hypot(p[0][0], p[0][1] + 37) < 2);
const side = (pts, k) => pts.map((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * k, p[1] + (b[0] - a[0]) / l * k]; }); // 길 한가운데는 용사에게 비켜 줍니다
const OUT = line(side([...[...camp].reverse(), ...mid.slice(0, to(mid, ...camp[0]) + 1).reverse().slice(1), ...[...main].reverse().slice(1).filter(p => p[1] > -24.5)], 0.75)), BACK = line([...main.filter(p => p[1] > -24.5 && p[1] < 8), [0.2, 8.3], [-1.3, 8.2], [-2.7, 7.6]]);
export const POST = { x: -2.7, z: 7.6, yaw: 0.55 }, END = (() => { const [x, z] = OUT.at(OUT.len); return { x, z }; })();

const ASK = text => ({ text, pick: [['같이 가요', ['고맙소, 고마워! 걸음이 느려도 너무 나무라지 마시오.', '*지도*에 붉은 점선이 보이시오? 그 길 끝이 우리 마을이라오. 나는 *용사님만* 따라가겠소.'], 'escort'], ['조금 이따가요', ['그러시오. 나는 이 불가에서 기다리고 있겠소.']]] });
const SCRIPT = {
  lost: o => (o.asked++ ? [ASK('이제 떠날 참이오? *마을까지* 바래다주겠소?')] : ['오, 깨어났구려! 마침 잘 만났소, 젊은 용사.', '떠내려가는 나뭇가지를 건지겠다고 *강*을 따라 내려왔다가, 안개 속에서 그만 길을 잃었다오.', ASK('눈이 어두워 혼자서는 못 가겠소. *마을까지* 바래다주겠소?')]),
  go: () => ['마을은 아직이오? *지도의 붉은 점선*을 따라가면 된다오.', '나는 뒤에서 잘 따라가고 있으니 걱정 마시오.'],
  arrive: () => ['여기요, 여기가 *우리 마을*이오! 이 냄새를 다시 맡는구려.', '정말 고맙소. 이건 오는 길에 주워 둔 *분홍 방울*이오. 염색집에서 쓸모가 있을 거요. 사실 나는 저 *다리를 지키는* 사람이라오. 이제 내 자리로 돌아가야지.', '참, *촌장*이 용사를 애타게 찾고 있었소. 광장에서 *오른쪽 길* 끝, 바깥에 돌계단이 있는 집이라오.'],
  back: () => ['이제 *다리 앞* 내 자리로 돌아가는 길이오. 여기부터는 눈을 감고도 간다오.'],
};
// 길에서 하는 말: [지나온 길의 끝에서부터 남은 거리, 말]. 망루, 강, 다리가 가까워질 때
const WORDS = [[126, '저 무너진 망루! 저건 기억이 나오.'], [84, '물소리가 들리오. 강이 가깝구려!'], [50, '저 다리요! 다리만 건너면 우리 마을이라오!'], [20, '킁킁, 갓 구운 빵 냄새로군.']];

export class Escort {
  constructor(o, { say, auto }) { this.o = o; this.say = say; this.auto = auto; this.mode = 'lost'; this.s = 0; this.word = 0; this.quiet = 2; this.lag = 0; Object.assign(o, { v: 0, gw: 0, ph: 0, run: 0, asked: 0, name: '길 잃은 노인', script: () => SCRIPT[this.mode]?.(o) }); }
  get active() { return this.mode === 'go' || this.mode === 'arrive'; }
  get aim() { return this.active ? '노인을 마을까지' : ''; }
  begin(path) { const o = this.o; this.path = path; this.s = path.near(o.x, o.z)[0]; const [x, z] = path.at(this.s); this.ox = o.x - x; this.oz = o.z - z; this.moving = false; } // 길에서 벗어나 서 있던 만큼은 걸으면서 줄어듭니다
  accept() { if (this.mode === 'lost') { this.mode = 'go'; this.begin(OUT); this.quiet = 3; } }
  talked() { if (this.mode === 'arrive') { this.mode = 'back'; this.begin(BACK); this.s = this.path.near(this.o.x, this.o.z)[0]; this.o.name = '다리지기'; } }
  update(dt, hero, monsters, talking) {
    const o = this.o, d = hypot(hero.pos.x - o.x, hero.pos.z - o.z), M = this.mode; this.quiet -= dt; o.attend = false; let want = 0;
    if (M === 'home') return;
    if (M === 'lost') { o.attend = d < 10; if (!talking && this.quiet < 0 && d < 10) { this.quiet = 13; this.say(o, o.asked ? '준비되면 말을 걸어 주시오.' : '여보시오, 젊은 용사!'); } }
    else {
      o.met = true; let goal = this.path.len, fear = false;
      if (M === 'go') {
        const [s, off] = this.path.near(hero.pos.x, hero.pos.z); goal = off < 18 ? min(this.path.len, max(this.s, s + (s > this.path.len - 5 ? 3 : -1.8))) : this.s; fear = monsters.some(m => m.alive && !['idle', 'spawn'].includes(m.state) && hypot(m.pos.x - o.x, m.pos.z - o.z) < 7);
        if (fear && this.quiet < 0) { this.quiet = 9; this.say(o, '모, 몬스터요! 부탁하오!'); } if (!fear && d > 17 && this.quiet < 0) { this.quiet = 14; this.say(o, '같이 갑시다! 숨이 차는구려.'); }
        const left = this.path.len - this.s; while (this.word < WORDS.length && left < WORDS[this.word][0]) { const w = WORDS[this.word++]; if (left > w[0] - 12) { this.quiet = 7; this.say(o, w[1], 3.6); } }
      }
      const gap = goal - this.s; if (gap > 1.4 || (M === 'back' && gap > 0.05)) this.moving = true; if (gap < 0.12) this.moving = false;
      if (this.moving && !talking && !fear) want = M === 'back' ? min(1.45, 0.35 + gap * 0.8) : clamp(0.5 + gap * 0.5, 0.5, 3.7); else if (M !== 'back') o.attend = d < 16;
      if (M === 'go' && this.path.len - this.s < 0.2 && !talking) { this.mode = 'arrive'; this.quiet = 0.7; }
      if (M === 'arrive' && d < 4.2 && !talking && !(this.quiet > 0) && hero.state === 'idle' && !hero.swim && !hero.air) { this.quiet = 2; this.auto(o); }
    }
    o.v = damp(o.v, want, want > o.v ? 3 : 7, dt); if (o.v < 0.02 && !want) o.v = 0;
    if (o.v > 0) {
      const ds = min(o.v * dt, max(0, this.path.len - this.s)), k = Math.exp(-ds / 2.5); this.s += ds; this.ox *= k; this.oz *= k; const [x, z, a] = this.path.at(this.s), nx = x + this.ox, nz = z + this.oz, go = hypot(nx - o.x, nz - o.z) > 0.003 ? Math.atan2(nx - o.x, nz - o.z) : a; o.x = nx; o.z = nz; o.yaw += angDiff(o.yaw, go) * (1 - Math.exp(-6 * dt));
      if (M === 'back' && this.path.len - this.s < 0.03) { this.mode = 'home'; this.home = true; o.v = 0; addSolid(o.x, o.z, 0.30); }
    }
    if (M === 'back' && this.path.len - this.s < 1) o.yaw += angDiff(o.yaw, POST.yaw) * (1 - Math.exp(-3 * dt));
    o.run = smooth(1.7, 3.2, o.v); o.gw = damp(o.gw, smooth(0.05, 0.7, o.v), 9, dt); o.beat = 1.02 - 0.40 * smooth(0.8, 3.6, o.v); o.ph = (o.ph + dt / o.beat * smooth(0, 0.3, o.v)) % 1;
    o.y = damp(o.y, floorY(o.x, o.z), 14, dt); o.root.position.set(o.x, o.y, o.z); if (!o.attend && !o.talk) o.root.rotation.y = o.yaw + (o.turn ?? 0);
  }
}
// 한쪽 발: p는 한 바퀴 가운데 어디쯤인지. 뒤꿈치로 딛고, 디딘 발은 땅에 붙어 뒤로 가고, 발끝으로 밀고 나갑니다. 돌려주는 값은 [앞뒤, 높이, 발끝 기울기]
export function footfall(p, v, beat, run) {
  const duty = 0.62 - 0.15 * run, A = min(0.95, v * beat * duty); if (p < duty) { const u = p / duty, off = smooth(0.66, 1, u); return [A * (0.5 - u), 0.07 * off, -0.28 * (1 - smooth(0, 0.16, u)) + 0.62 * off]; }
  const u = (p - duty) / (1 - duty); return [A * (smooth(0, 1, u) - 0.5), 0.07 * (1 - u) + (0.07 + 0.06 * run) * sin(u * PI), 0.62 + (-0.28 - 0.62) * smooth(0, 0.85, u)];
}
