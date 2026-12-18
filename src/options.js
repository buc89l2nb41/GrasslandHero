// 설정 창: 화질, 1초에 그릴 장수, 사람 텍스처, 건물, 그림자·강물 반사·풀·먼 나무·화면 효과, 프레임 수 표시. 이 기기에 저장해 둡니다(저장이 막힌 브라우저에서는 이번 실행 동안만)
// 브라우저는 남은 메모리를 알려 주지 않으므로 기기 정보로 대략 가립니다.
// 메모리 2GB 이하라고 알려 주는 기기(크롬·안드로이드)와 화면이 작은 옛 아이폰(6~8, SE: 메모리 2~3GB)은 처음부터 가볍게 시작합니다
const UA = navigator.userAgent, MOBILE = !matchMedia('(pointer: fine)').matches || /Android|iPhone|iPad|Mobile/i.test(UA);
// 처음 값. 게임 중에 저절로 바꾸지 않으므로, 버거우면 설정 창의 [내 기기에 맞추기]로 고릅니다. fps 'auto'는 화면 주사에 맞춤
const KEY = 'gh-options', DEF = { q: MOBILE ? 'mid' : 'high', fps: 'auto', tex: 'auto', house: 'auto', refl: 'on', shadow: MOBILE ? 'mid' : 'high', grass: 'many', trees: 'detail', fx: 'high', rock: 'lod', grassMid: 'light', feet: 'on', cull: 'on', flowerMerge: 'off', show: false };
// 예전에 저장한 '자동'은 처음 값으로 바꿉니다(자동 조절을 없앴습니다)
const LOOK_KEYS = ['q', 'refl', 'shadow', 'grass', 'trees', 'fx'];
// 사람 텍스처의 가장 큰 단계(한 변 픽셀)
export const TEX = { high: 2048, mid: 1024, low: 512 };
export const WEAK = (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2) || (/iPhone|iPod/.test(UA) && Math.max(screen.width, screen.height) <= 667);
const AUTO_TEX = WEAK ? 'low' : MOBILE ? 'mid' : 'high';
export const texName = o => (o.tex === 'auto' ? AUTO_TEX : o.tex);
// 건물: high 가까운 집은 자세히·먼 집은 단순하게, simple 모두 단순하게(마을 도형 메모리가 절반쯤). 기기에 맞춤은 휴대폰에서 단순하게
const AUTO_HOUSE = MOBILE ? 'simple' : 'high';
export const houseName = o => (o.house === 'auto' ? AUTO_HOUSE : o.house);
export function loadOptions() {
  let o; try { o = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { o = { ...DEF }; }
  for (const k of LOOK_KEYS) if (o[k] === 'auto') o[k] = DEF[k]; delete o.qmin;
  // 예전 자동 조절이 기억해 두던 값
  try { localStorage.removeItem('gh-tune'); } catch { }
  return o;
}
export const save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { } };

// 실행 기록: 불러오는 중이나 게임 중에 적어 두고, 페이지를 정상으로 떠날 때 지웁니다.
// 다음에 열 때 남아 있으면 휴대폰이 메모리가 모자라 페이지를 끈 것이니 설정을 한 단계 낮춥니다
const RUN = 'gh-run';
export const markRun = (phase, stage) => { try { localStorage.setItem(RUN, JSON.stringify({ phase, stage })); } catch { } };
export const clearRun = () => { try { localStorage.removeItem(RUN); } catch { } };
export function lastCrash() { try { return JSON.parse(localStorage.getItem(RUN) || 'null'); } catch { return null; } }
const NAMES = { high: '높음', mid: '보통', low: '낮음' }, DOWN = { high: 'mid', mid: 'low' };
// 사람 텍스처를 먼저, 다음은 건물, 그다음 화질을 낮춥니다. 더 낮출 수 없으면 null
export function lowerFor(o) {
  const t = texName(o); if (DOWN[t]) { o.tex = DOWN[t]; save(o); return `사람 텍스처를 ${NAMES[o.tex]}으로`; }
  if (houseName(o) !== 'simple') { o.house = 'simple'; save(o); return '건물을 단순한 모양으로'; }
  const q = o.q === 'auto' ? 'high' : o.q; if (DOWN[q]) { o.q = DOWN[q]; save(o); return `화질을 ${NAMES[o.q]}으로`; }
  return null;
}

const ROWS = [
  ['q', '화질', [['high', '높음'], ['mid', '보통'], ['low', '낮음'], ['low50', '아주 낮음']]],
  ['fps', '1초에 그릴 장수', [['free', '제한 없음'], ['auto', '화면에 맞춤'], ['60', '60'], ['30', '30'], ['24', '24']]],
  ['tex', '사람 텍스처', [['auto', '기기에 맞춤'], ['high', '높음'], ['mid', '보통'], ['low', '낮음']]],
  ['house', '건물', [['auto', '기기에 맞춤'], ['high', '자세히'], ['simple', '단순하게']]],
  ['shadow', '그림자', [['high', '높음'], ['mid', '보통'], ['low', '낮음'], ['baked', '구움'], ['off', '끔']]],
  ['refl', '강물 반사', [['on', '켬'], ['half', '2장에 한 번'], ['off', '끔']]],
  ['grass', '풀', [['many', '많이'], ['mid', '보통'], ['few', '적게']]],
  ['trees', '먼 나무', [['detail', '자세히'], ['simple', '단순하게']]],
  ['fx', '화면 효과', [['high', '모두'], ['mid', '햇살 줄기 끔'], ['low', '최소']]],
  ['rock', '바위', [['full', '모두 촘촘하게'], ['lod', '멀면 거칠게']]],
  ['grassMid', '중간 거리 풀', [['full', '자세히'], ['light', '가볍게']]],
  ['feet', '발밑 그늘(구움)', [['on', '켬'], ['off', '끔']]],
  ['cull', '안 보이는 나무·바위', [['off', '모두 그리기'], ['on', '건너뛰기']]],
  ['flowerMerge', '꽃 그리기', [['off', '종류별로'], ['on', '칸마다 묶어서']]],
  ['show', '프레임 수 표시', [[false, '끔'], [true, '켬']]],
];

// opt: 지금 설정(이 객체를 고칩니다), apply(opt): 바뀔 때마다 부릅니다, sound: 누를 때 소리
// texNow: 불러온 사람 텍스처. 불러오기 전(시작 화면)에는 null이라 바꾸면 그대로 쓰입니다
export class Options {
  constructor(opt, apply, sound) {
    this.opt = opt; this.apply = apply; this.sound = sound; this.on = false; this.texNow = null;
    const box = this.box = document.createElement('div'); box.id = 'opts'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '설정');
    box.innerHTML = `<div class="win"><h3>설정</h3>${ROWS.map(([k, name, vals]) => `<div class="row"><span>${name}${k === 'q' ? ' <button type="button" class="bench">내 기기에 맞추기</button>' : ''}</span><div class="seg" data-k="${k}">${vals.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
      <p class="note">내 기기에 맞추기: 실제 게임보다 무거운 시험 장면(다리·마을·숲·강을 한 화면에, 몬스터와 이펙트를 잔뜩)을 그려 보며, 1초에 60장(안 되면 30장)이 넉넉히 나오는 가장 좋은 값을 골라 위 칸들에 적어 줍니다. 20초쯤 걸립니다. 게임 중에는 저절로 바꾸지 않습니다. <b class="bench-res"></b><br>1초에 그릴 장수 화면에 맞춤: 모니터 주사율대로 그립니다(휴대폰은 60장까지).<br>1초에 그릴 장수 제한 없음: 화면 주사를 기다리지 않고 쉬지 않고 그려, 이 기기가 1초에 몇 장까지 그릴 수 있는지 프레임 수로 보여 줍니다(화면에는 모니터 주사율만큼만 보입니다). 그래픽카드가 늘 최대로 일하니 확인할 때만 쓰세요.<br>사람 텍스처: 높음 2048, 보통 1024, 낮음 512픽셀. 낮출수록 메모리를 덜 씁니다. 기기에 맞춤은 지금 이 기기에서 <b class="auto-tex"></b>입니다. 게임을 시작할 때 정해집니다.<br>건물: 자세히는 가까운 집만 원래 모양으로 그리고 먼 집은 단순하게 그립니다. 단순하게는 모든 집을 단순하게 지어 메모리를 덜 씁니다(가까이서는 돌담이 조금 거칠어 보입니다). 기기에 맞춤은 지금 이 기기에서 <b class="auto-house"></b>입니다. 게임을 시작할 때 정해집니다.<br>그림자 구움: 집·나무·바위의 그림자를 시작할 때 한 번만 그려 두고 다시 그리지 않아 가볍습니다. 용사·몬스터·마을 사람은 그림자를 드리우지 않습니다(그늘에는 들어갑니다). 발밑 그늘(구움)을 켜면 가까운 몬스터와 마을 사람 발밑 땅을 조금 어둡게 합니다.<br>바위 멀면 거칠게: 먼 바위를 같은 모양의 거친 바위로 그려 가볍습니다. 중간 거리 풀 가볍게: 6~18m 풀의 잎 마디를 줄여 가볍습니다. 모습은 거의 같습니다.<br>강물 반사 2장에 한 번: 물에 비친 풍경을 두 장에 한 번만 새로 그립니다. 카메라를 돌릴 때 반사가 아주 조금 늦게 따라옵니다.<br>안 보이는 나무·바위 건너뛰기: 화면·반사·그림자 밖에 있는 나무와 바위 묶음은 그리지 않습니다. 모습은 같습니다.<br>꽃 그리기 칸마다 묶어서: 한 칸의 꽃 여덟 종류를 한 번에 그려 그리기 횟수를 줄입니다. 프로세서(CPU) 일은 줄지만 그래픽카드 일은 조금 늘어서, 그래픽카드가 넉넉하고 프로세서가 느린 기기에서만 도움이 됩니다. 바꾸면 둘레 풀을 다시 심느라 잠깐 멈칫합니다.<br>직접 고를 때 효과가 큰 순서: 강물 반사, 그림자, 풀, 화면 효과, 먼 나무. 화질은 해상도입니다(높음 100%, 보통 80%, 낮음 60%, 아주 낮음 50%). 화면 효과 최소는 구석 그늘·빛 번짐·햇살 줄기를 모두 끕니다.</p><p class="gpu-line"><span>지금 쓰는 그래픽: <b class="gpu-name">알 수 없음</b></span><button type="button" class="gpu-how" hidden>바꾸는 법</button></p><p class="redo">사람 텍스처와 건물은 다시 불러와야 바뀝니다. <button type="button" class="reload">지금 다시 불러오기</button></p><button type="button" class="close"><kbd>Esc</kbd>닫기</button></div>`;
    box.querySelector('.auto-tex').textContent = NAMES[AUTO_TEX]; box.querySelector('.auto-house').textContent = AUTO_HOUSE === 'simple' ? '단순하게' : '자세히';
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) { if (e.target === box) this.close(); return; }
      if (b.classList.contains('close')) { this.close(); return; }
      if (b.classList.contains('reload')) { location.reload(); return; }
      if (b.classList.contains('gpu-how')) { this.gpuHow?.(); return; }
      if (b.classList.contains('bench')) { this.sound?.ui('move'); this.bench?.(); return; }
      const k = b.parentNode.dataset.k, raw = b.dataset.v; opt[k] = k === 'show' ? raw === 'true' : raw; save(opt); this.mark(); this.sound?.ui('move'); apply(opt);
    });
    document.body.append(box); this.mark(); this.benchRes();
  }
  mark() { for (const s of this.box.querySelectorAll('.seg')) for (const b of s.children) b.classList.toggle('sel', String(this.opt[s.dataset.k]) === b.dataset.v); this.box.querySelector('.redo').classList.toggle('on', this.texNow !== null && (texName(this.opt) !== this.texNow || houseName(this.opt) !== this.houseNow)); }
  // 설정 창 아래에 지금 쓰는 그래픽 이름을 적고, 내장 그래픽이나 가속 꺼짐이면 [바꾸는 법]을 보입니다
  gpu(info, how) {
    const line = this.box.querySelector('.gpu-line'), b = line.querySelector('.gpu-how');
    line.querySelector('.gpu-name').textContent = (info.name || '알 수 없음') + (info.soft ? ' (그래픽 가속 꺼짐)' : info.weak ? ' (내장 그래픽)' : '');
    line.classList.toggle('warn', info.warn); b.hidden = !info.warn; b.textContent = info.soft ? '켜는 법' : '바꾸는 법'; this.gpuHow = how;
  }
  // 마지막으로 잰 결과(설명 줄에 적고 기기에 기억해 둡니다). text가 없으면 기억해 둔 것을 보입니다
  benchRes(text) {
    if (text) try { localStorage.setItem('gh-bench', text); } catch { }
    let t = text; if (!t) try { t = localStorage.getItem('gh-bench'); } catch { }
    this.box.querySelector('.bench-res').textContent = t ? `지난번 결과: ${t}` : '';
  }
  open(done) { this.done = done; this.on = true; this.box.classList.add('on'); this.box.querySelector('.seg .sel')?.focus(); }
  close() { if (!this.on) return; this.on = false; this.box.classList.remove('on'); const d = this.done; this.done = null; d?.(); }
}
