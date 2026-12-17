// 설정 창: 화질, 1초에 그릴 장수, 사람 텍스처, 프레임 수 표시. 이 기기에 저장해 둡니다(저장이 막힌 브라우저에서는 이번 실행 동안만)
const KEY = 'gh-options', DEF = { q: 'auto', fps: 'auto', tex: 'auto', show: false };
// 사람 텍스처의 가장 큰 단계(한 변 픽셀). 자동은 휴대폰 1024, 컴퓨터 2048
export const TEX = { high: 2048, mid: 1024, low: 512 };
export function loadOptions() { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } }
const save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { } };

const ROWS = [
  ['q', '화질', [['auto', '자동'], ['high', '높음'], ['mid', '보통'], ['low', '낮음']]],
  ['fps', '1초에 그릴 장수', [['auto', '자동'], ['60', '60'], ['30', '30'], ['24', '24']]],
  ['tex', '사람 텍스처', [['auto', '자동'], ['high', '높음'], ['mid', '보통'], ['low', '낮음']]],
  ['show', '프레임 수 표시', [[false, '끔'], [true, '켬']]],
];

// opt: 지금 설정(이 객체를 고칩니다), apply(opt): 바뀔 때마다 부릅니다, sound: 누를 때 소리
export class Options {
  constructor(opt, apply, sound) {
    this.opt = opt; this.apply = apply; this.sound = sound; this.on = false; this.texNow = opt.tex;
    const box = this.box = document.createElement('div'); box.id = 'opts'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '설정');
    box.innerHTML = `<div class="win"><h3>설정</h3>${ROWS.map(([k, name, vals]) => `<div class="row"><span>${name}</span><div class="seg" data-k="${k}">${vals.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
      <p class="note">자동: 기기가 버거우면 화질을 먼저 낮추고, 그래도 버거우면 1초에 60 → 30 → 24장으로 낮춥니다. 바꿀 때는 화면 위에 알려 드립니다.<br>사람 텍스처: 높음 2048, 보통 1024, 낮음 512픽셀. 자동은 휴대폰 보통, 컴퓨터 높음입니다. 낮출수록 메모리를 덜 씁니다.</p><p class="redo">사람 텍스처는 다시 불러와야 바뀝니다. <button type="button" class="reload">지금 다시 불러오기</button></p><button type="button" class="close"><kbd>Esc</kbd>닫기</button></div>`;
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) { if (e.target === box) this.close(); return; }
      if (b.classList.contains('close')) { this.close(); return; }
      if (b.classList.contains('reload')) { location.reload(); return; }
      const k = b.parentNode.dataset.k, raw = b.dataset.v; opt[k] = k === 'show' ? raw === 'true' : raw; save(opt); this.mark(); this.sound?.tone(520, 500, 0.05, 0.05, 'triangle'); apply(opt);
    });
    document.body.append(box); this.mark();
  }
  mark() { for (const s of this.box.querySelectorAll('.seg')) for (const b of s.children) b.classList.toggle('sel', String(this.opt[s.dataset.k]) === b.dataset.v); this.box.querySelector('.redo').classList.toggle('on', this.opt.tex !== this.texNow); }
  open(done) { this.done = done; this.on = true; this.box.classList.add('on'); this.box.querySelector('.seg .sel')?.focus(); }
  close() { if (!this.on) return; this.on = false; this.box.classList.remove('on'); const d = this.done; this.done = null; d?.(); }
}
