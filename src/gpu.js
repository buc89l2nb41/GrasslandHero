// 브라우저가 어떤 그래픽으로 게임을 그리는지 알아내고, 내장 그래픽이나 그래픽 가속 꺼짐이면 바꾸는 법을 안내합니다.
// 웹페이지는 PC 설정을 바꿀 수 없으므로, Windows 그래픽 설정 화면을 바로 여는 단추와 할 일을 보여 줍니다.
// 브라우저는 PC에 다른 그래픽카드가 더 있는지 알려 주지 않으므로 "좋은 그래픽카드가 있다면"으로 안내하고, 다시 보지 않기를 둡니다.
const HIDE_KEY = 'gh-gpu-hide';

export function gpuInfo(renderer, mobile) {
  let raw = '';
  try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); raw = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { }
  // 예: "ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "Intel(R) UHD Graphics"
  const name = /SwiftShader/i.test(raw) ? 'SwiftShader' : ((raw.match(/^ANGLE \([^,]+, (.+?)(?: \(0x[0-9A-Fa-f]+\)| Direct3D|, |\)$)/) || [])[1] || raw).trim();
  const soft = /SwiftShader|Basic Render|llvmpipe|Software/i.test(raw);
  // Intel Arc는 따로 꽂는 그래픽카드라 뺍니다. AMD는 모델 번호 없는 "Radeon(TM) Graphics"와 "Vega 8 Graphics" 같은 이름이 내장입니다
  const weak = !soft && ((/Intel/i.test(raw) && !/\bArc\b/i.test(raw)) || /Radeon\(TM\) Graphics|Vega \d+ Graphics/i.test(raw));
  const windows = /Windows/.test(navigator.userAgent) && !mobile;
  let hidden = false; try { hidden = localStorage.getItem(HIDE_KEY) === '1'; } catch { }
  return { raw, name, soft, weak, windows, hidden, warn: windows && (soft || weak) };
}

const STEPS = {
  weak: name => `<p>지금 브라우저가 <b>${name}</b>(CPU에 붙은 내장 그래픽)으로 게임을 그리고 있습니다. 이 PC에 NVIDIA나 AMD 그래픽카드가 있다면, 아래처럼 바꾸면 훨씬 부드러워집니다.</p>
    <ol><li>아래 <b>Windows 그래픽 설정 열기</b>를 누릅니다. 브라우저가 열지 물으면 '열기'를 누릅니다.</li>
    <li>목록에서 쓰는 브라우저(Chrome, Edge 등)를 고르고 <b>옵션 → 고성능</b>을 고른 뒤 저장합니다. 목록에 없으면 '찾아보기'(또는 '앱 추가')로 넣습니다. Chrome은 보통 <code>C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe</code>에 있습니다.<br><b class="warn">추가한 뒤 꼭 [옵션] → 고성능 → 저장을 누르세요. 'Windows가 결정하도록 허용'으로 남아 있으면 바뀌지 않습니다.</b></li>
    <li>브라우저 창을 <b>모두 닫고</b> 다시 열어 게임에 들어옵니다. 바뀌었는지는 설정 창 맨 아래 '지금 쓰는 그래픽'에서 볼 수 있습니다.</li></ol>
    <p class="sub">노트북은 충전기를 꽂아 두면 더 좋습니다. 바뀌면 이 안내는 더 나오지 않습니다.</p>`,
  soft: name => `<p>지금 브라우저의 그래픽 가속이 꺼져 있어 CPU로 그리고 있습니다(<b>${name}</b>). 이대로는 게임이 아주 느립니다.</p>
    <ol><li>브라우저 설정을 엽니다. Chrome은 주소창에 <code>chrome://settings/system</code>, Edge는 <code>edge://settings/system</code>을 칩니다.</li>
    <li><b>가능한 경우 그래픽 가속 사용</b>을 켭니다.</li>
    <li>브라우저를 다시 시작합니다.</li></ol>`,
};

// 안내창: 시작 화면 띠와 설정 창의 [바꾸는 법]이 같이 씁니다
export function gpuHelp(info) {
  let box = document.getElementById('gpuhelp');
  if (!box) {
    box = document.createElement('div'); box.id = 'gpuhelp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '그래픽 바꾸는 법');
    box.innerHTML = `<div class="win"><h3>${info.soft ? '그래픽 가속 켜기' : '더 좋은 그래픽카드로 바꾸기'}</h3>${(info.soft ? STEPS.soft : STEPS.weak)(info.name || '알 수 없는 그래픽')}
      <div class="btns">${info.soft ? '' : '<a class="open" href="ms-settings:display-advancedgraphics">Windows 그래픽 설정 열기</a>'}<button type="button" class="close">닫기</button></div></div>`;
    const shut = () => box.classList.remove('on');
    box.addEventListener('pointerdown', e => e.stopPropagation());
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('.close')) shut(); });
    // 안내창이 떠 있는 동안 Esc는 안내창만 닫습니다
    addEventListener('keydown', e => { if (box.classList.contains('on') && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); shut(); } }, true);
    document.body.append(box);
  }
  box.classList.add('on'); box.querySelector('.open, .close')?.focus();
}

// 시작 화면 단추 위 띠
export function gpuTitleNote(info, el) {
  if (!info.warn || info.hidden || !el) return;
  el.innerHTML = info.soft
    ? `<b>그래픽 가속이 꺼져 있어</b> 게임이 아주 느립니다. <span class="gl-btns"><button type="button" class="gl-how">켜는 법</button></span>`
    : `지금 <b>내장 그래픽(${info.name})</b>으로 돌고 있습니다. 좋은 그래픽카드가 있다면 바꾸면 훨씬 부드럽습니다. <span class="gl-btns"><button type="button" class="gl-how">바꾸는 법</button><button type="button" class="gl-hide">다시 보지 않기</button></span>`;
  el.hidden = false;
  el.addEventListener('click', e => {
    if (e.target.closest('.gl-how')) gpuHelp(info);
    else if (e.target.closest('.gl-hide')) { try { localStorage.setItem(HIDE_KEY, '1'); } catch { } info.hidden = true; el.hidden = true; }
  });
}
