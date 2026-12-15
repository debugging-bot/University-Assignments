// 공통 UI 컴포넌트: 토스트, 확인 모달, 세그먼트 탭, 축하 효과, 숫자 카운트업
const Toast = (() => {
  const wrap = document.getElementById('toast-wrap');
  const ICON = { success: '✓', error: '!', info: 'i' };
  function show(message, type = 'info', ms = 2600) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="t-icon">${ICON[type] || 'i'}</span><span></span>`;
    el.lastChild.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      el.addEventListener('animationend', () => el.remove(), { once: true });
    }, ms);
  }
  return {
    show,
    success: (m) => show(m, 'success'),
    error: (m) => show(m, 'error', 3400),
    info: (m) => show(m, 'info'),
  };
})();

const Confirm = (() => {
  const modal = document.getElementById('confirm-modal');
  const title = document.getElementById('confirm-title');
  const msg = document.getElementById('confirm-message');
  const ok = document.getElementById('confirm-ok');
  const cancel = document.getElementById('confirm-cancel');
  let resolver = null;

  function close(result) {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (resolver) resolver(result);
    resolver = null;
  }
  ok.addEventListener('click', () => close(true));
  cancel.addEventListener('click', () => close(false));
  modal.addEventListener('click', (e) => { if (e.target === modal) close(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) close(false); });

  function open({ title: t = '확인', message = '', okText = '확인', danger = true } = {}) {
    title.textContent = t;
    msg.textContent = message;
    ok.textContent = okText;
    ok.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => ok.focus(), 50);
    return new Promise((resolve) => { resolver = resolve; });
  }
  return { open };
})();

// 사유 입력 모달: 입력한 문자열 또는 null(닫기) 반환
const ReasonPrompt = (() => {
  const modal = document.getElementById('reason-modal');
  const input = document.getElementById('reason-input');
  const ok = document.getElementById('reason-ok');
  let resolver = null;

  function close(value) {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (resolver) resolver(value);
    resolver = null;
  }
  ok.addEventListener('click', () => {
    const v = input.value.trim();
    if (v.length < 2) { Toast.error('취소 사유를 2자 이상 입력해 주세요.'); input.focus(); return; }
    close(v);
  });
  document.getElementById('reason-cancel').addEventListener('click', () => close(null));
  modal.addEventListener('click', (e) => { if (e.target === modal) close(null); });
  document.getElementById('reason-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip) { input.value = chip.textContent; input.focus(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) close(null); });

  function open({ title = '강제 취소', message = '' } = {}) {
    document.getElementById('reason-title').textContent = title;
    document.getElementById('reason-message').textContent = message;
    input.value = '';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => input.focus(), 50);
    return new Promise((resolve) => { resolver = resolve; });
  }
  return { open };
})();

const Seg = (() => {
  // 활성 버튼 아래로 알약 모양 표시기가 미끄러지듯 이동
  function update(seg) {
    const active = seg.querySelector('.seg-btn.active');
    const ind = seg.querySelector('.seg-indicator');
    if (!active || !ind) return;
    ind.style.left = `${active.offsetLeft}px`;
    ind.style.width = `${active.offsetWidth}px`;
  }
  function bind(seg, onChange) {
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.classList.contains('active')) return;
      seg.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      update(seg);
      onChange(btn);
    });
    // 숨겨져 있다가 보일 때도 위치를 다시 계산
    new ResizeObserver(() => update(seg)).observe(seg);
    update(seg);
  }
  function select(seg, predicate) {
    seg.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', predicate(b)));
    update(seg);
  }
  return { bind, update, select };
})();

const Fx = (() => {
  // 예약 성공 축하 조각
  function confetti(x = window.innerWidth / 2, y = window.innerHeight / 3) {
    const colors = ['#6366f1', '#06b6d4', '#f472b6', '#22c55e', '#f59e0b'];
    for (let i = 0; i < 46; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      const angle = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 220;
      c.style.left = `${x}px`;
      c.style.top = `${y}px`;
      c.style.background = colors[i % colors.length];
      c.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      c.style.setProperty('--dy', `${Math.sin(angle) * dist + 160}px`);
      c.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      c.style.animationDelay = `${Math.random() * 0.15}s`;
      document.body.appendChild(c);
      c.addEventListener('animationend', () => c.remove(), { once: true });
    }
  }
  // 숫자가 0부터 올라가는 효과
  function countUp(el, target, ms = 900) {
    const start = performance.now();
    function step(t) {
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  return { confetti, countUp };
})();
