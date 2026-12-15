// 층별 인터랙티브 평면도 (SVG)
const MapView = (() => {
  const svgEl = document.getElementById('floor-map');
  const tip = document.getElementById('room-tip');
  const statsEl = document.getElementById('map-stats');
  const updatedEl = document.getElementById('map-updated');
  const REFRESH_MS = 30000;

  // 방이 아닌 공간(장식)
  const DECO = {
    1: [{ x: 225, y: 280, w: 330, h: 170, label: '로비 · 안내데스크' }, { x: 570, y: 280, w: 85, h: 170, label: '계단' }, { x: 670, y: 280, w: 90, h: 170, label: '엘리베이터' }],
    2: [{ x: 275, y: 280, w: 280, h: 170, label: '휴게 라운지' }, { x: 570, y: 280, w: 85, h: 170, label: '계단' }, { x: 670, y: 280, w: 90, h: 170, label: '엘리베이터' }],
    3: [{ x: 450, y: 280, w: 105, h: 170, label: '프린트존' }, { x: 570, y: 280, w: 85, h: 170, label: '계단' }, { x: 670, y: 280, w: 90, h: 170, label: '엘리베이터' }],
  };

  let floor = 1;
  let rooms = [];
  let timer = null;
  let selectedId = null;
  const filters = { cap: 0, eq: new Set() };

  function statusText(r) {
    if (r.status === 'busy') return `사용 중 · ${r.remaining_min}분 남음`;
    if (r.status === 'soon') return `곧 시작 · ${r.next_start}`;
    return r.next_start ? `비어있음 · 다음 ${r.next_start}` : '비어있음 · 오늘 예약 없음';
  }

  function drawBase() {
    svgEl.innerHTML = '';
    const defs = U.svg('defs', {}, svgEl);
    const pat = U.svg('pattern', { id: 'deco-hatch', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    U.svg('rect', { width: 10, height: 10, fill: 'var(--map-corridor)' }, pat);
    U.svg('line', { x1: 0, y1: 0, x2: 0, y2: 10, stroke: 'var(--map-wall)', 'stroke-width': 1.2, opacity: 0.5 }, pat);

    U.svg('rect', { x: 10, y: 10, width: 780, height: 460, rx: 22, class: 'fm-floor' }, svgEl);
    U.svg('rect', { x: 20, y: 212, width: 760, height: 56, class: 'fm-corridor' }, svgEl);
    U.svg('line', { x1: 30, y1: 240, x2: 770, y2: 240, class: 'fm-corridor-line' }, svgEl);
    const cl = U.svg('text', { x: 400, y: 245, 'text-anchor': 'middle', class: 'fm-label' }, svgEl);
    cl.textContent = `${floor}F  복도`;

    for (const d of DECO[floor]) {
      const g = U.svg('g', { class: 'fm-deco' }, svgEl);
      U.svg('rect', { x: d.x, y: d.y, width: d.w, height: d.h, rx: 12 }, g);
      const t = U.svg('text', { x: d.x + d.w / 2, y: d.y + d.h / 2 + 5, 'text-anchor': 'middle' }, g);
      t.textContent = d.label;
    }
    if (floor === 1) {
      const t = U.svg('text', { x: 390, y: 466, 'text-anchor': 'middle', class: 'fm-label' }, svgEl);
      t.textContent = '▲ 입구';
    }
  }

  function drawRoom(r, index, animate) {
    const g = U.svg('g', { class: `fm-room ${r.status}${animate ? ' enter' : ''}`, 'data-id': r.id, tabindex: 0 }, svgEl);
    if (animate) g.style.animationDelay = `${index * 70}ms`;
    const { map_x: x, map_y: y, map_w: w, map_h: h } = r;

    U.svg('rect', { x, y, width: w, height: h, rx: 14, class: 'room-bg' }, g);
    if (r.status === 'busy') U.svg('rect', { x, y, width: w, height: h, rx: 14, class: 'pulse' }, g);
    // 문 (복도 쪽 벽에 틈)
    const doorY = y < 240 ? y + h : y;
    U.svg('line', { x1: x + w / 2 - 18, y1: doorY, x2: x + w / 2 + 18, y2: doorY, class: 'room-door' }, g);

    const name = U.svg('text', { x: x + 16, y: y + 32, class: 'room-name' }, g);
    name.textContent = r.name;
    const sub = U.svg('text', { x: x + 16, y: y + 52, class: 'room-sub' }, g);
    sub.textContent = `${r.capacity}인실 · 오늘 ${r.today_count}건`;
    if (r.current_user) { // 관리자에게만 오는 정보: 지금 사용 중인 사람
      sub.textContent = `${r.capacity}인실 · 👤 ${r.current_user.username} 사용 중`;
      sub.setAttribute('class', 'room-user');
    }
    if (r.equipment.length) {
      const icons = U.svg('text', { x: x + w - 14, y: y + 30, 'text-anchor': 'end', class: 'room-icons' }, g);
      icons.textContent = r.equipment.map((e) => U.EQUIP[e].icon).join('');
    }

    // 좌석 점 (사용 중이면 빨갛게)
    const perRow = Math.max(1, Math.floor((w - 32) / 16));
    for (let i = 0; i < r.capacity; i++) {
      const cx = x + 22 + (i % perRow) * 16;
      const cy = y + 76 + Math.floor(i / perRow) * 16;
      if (cy > y + h - 46) break;
      U.svg('circle', { cx, cy, r: 5, class: `people-dot${r.status === 'busy' ? ' on' : ''}` }, g);
    }

    // 상태 알약
    const pillBg = U.svg('rect', { x: x + 12, y: y + h - 34, height: 22, width: 60, class: 'room-pill-bg' }, g);
    const pill = U.svg('text', { x: x + 23, y: y + h - 19, class: 'room-pill' }, g);
    pill.textContent = statusText(r);
    let tw = 0;
    try { tw = pill.getComputedTextLength(); } catch (e) { /* 숨김 상태 */ }
    if (!tw) tw = pill.textContent.length * 9;
    const maxW = w - 24;
    if (tw + 22 > maxW) { // 좁은 방은 짧게
      pill.textContent = r.status === 'busy' ? `${r.remaining_min}분 남음` : r.status === 'soon' ? `${r.next_start} 시작` : '비어있음';
      try { tw = pill.getComputedTextLength(); } catch (e) { tw = pill.textContent.length * 9; }
    }
    pillBg.setAttribute('width', Math.min(maxW, tw + 22));

    if (r.id === selectedId) g.classList.add('selected');
    g.addEventListener('animationend', () => g.classList.remove('enter'), { once: true });
  }

  function applyFilters() {
    svgEl.querySelectorAll('.fm-room').forEach((g) => {
      const r = rooms.find((x) => x.id === Number(g.dataset.id));
      const ok = r.capacity >= filters.cap && [...filters.eq].every((e) => r.equipment.includes(e));
      g.classList.toggle('dim', !ok);
    });
  }

  function renderStats() {
    const c = { free: 0, soon: 0, busy: 0 };
    rooms.forEach((r) => c[r.status]++);
    statsEl.innerHTML = `
      <span class="map-stat"><i class="dot free"></i>비어있음 <b>${c.free}</b></span>
      <span class="map-stat"><i class="dot soon"></i>곧 시작 <b>${c.soon}</b></span>
      <span class="map-stat"><i class="dot busy"></i>사용 중 <b>${c.busy}</b></span>
      <span class="map-stat">🏢 ${floor}층 스터디룸 <b>${rooms.length}</b>개</span>`;
  }

  function render(animate) {
    drawBase();
    rooms.forEach((r, i) => drawRoom(r, i, animate));
    applyFilters();
    renderStats();
  }

  // animate: 방이 하나씩 나타나는 효과 (페이지 진입·층 전환 때만, 30초 자동 갱신 때는 X)
  async function load(animate = false, animateFloor = false) {
    try {
      rooms = await Api.get(`/api/rooms?floor=${floor}`);
      if (animateFloor) {
        svgEl.classList.remove('switching');
        void svgEl.getBoundingClientRect();
        svgEl.classList.add('switching');
      }
      render(animate);
      const now = new Date();
      updatedEl.textContent = `· ${U.pad(now.getHours())}:${U.pad(now.getMinutes())}:${U.pad(now.getSeconds())} 업데이트 (30초마다 자동)`;
    } catch (err) {
      if (err.status !== 401) Toast.error(err.message);
    }
  }

  // ---------- 툴팁 ----------
  function showTip(r, e) {
    const eq = r.equipment.length ? r.equipment.map((k) => `${U.EQUIP[k].icon} ${U.EQUIP[k].label}`).join(', ') : '없음';
    const state = r.status === 'busy' ? `사용 중 (~${r.current_end})` : r.status === 'soon' ? `${r.next_start} 시작 예정` : '비어있음';
    tip.innerHTML = `
      <h4>${U.escapeHtml(r.name)}</h4>
      <div class="tip-row"><span>상태</span><b>${state}</b></div>
      <div class="tip-row"><span>수용 인원</span><b>${r.capacity}명</b></div>
      <div class="tip-row"><span>설비</span><b>${eq}</b></div>
      <div class="tip-row"><span>다음 예약</span><b>${r.next_start || '없음'}</b></div>
      ${r.current_user ? `<div class="tip-row"><span>👤 사용자</span><b>${U.escapeHtml(r.current_user.username)} (${U.escapeHtml(r.current_user.id_name)})</b></div>` : ''}
      ${r.next_user ? `<div class="tip-row"><span>👤 다음 예약자</span><b>${U.escapeHtml(r.next_user.username)} (${U.escapeHtml(r.next_user.id_name)})</b></div>` : ''}
      <div class="tip-cta">클릭해서 예약하기 →</div>`;
    tip.classList.add('show');
    moveTip(e);
  }
  function moveTip(e) {
    const pad = 16;
    const rect = tip.getBoundingClientRect();
    let left = e.clientX + pad;
    let top = e.clientY + pad;
    if (left + rect.width > window.innerWidth - 8) left = e.clientX - rect.width - pad;
    if (top + rect.height > window.innerHeight - 8) top = e.clientY - rect.height - pad;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  const hideTip = () => tip.classList.remove('show');

  function bindEvents() {
    svgEl.addEventListener('pointerover', (e) => {
      const g = e.target.closest('.fm-room');
      if (!g || e.pointerType === 'touch') return;
      showTip(rooms.find((r) => r.id === Number(g.dataset.id)), e);
    });
    svgEl.addEventListener('pointermove', (e) => { if (tip.classList.contains('show')) moveTip(e); });
    svgEl.addEventListener('pointerout', (e) => {
      const g = e.target.closest('.fm-room');
      if (g && !g.contains(e.relatedTarget)) hideTip();
    });
    svgEl.addEventListener('click', (e) => {
      const g = e.target.closest('.fm-room');
      if (!g) return;
      hideTip();
      const room = rooms.find((r) => r.id === Number(g.dataset.id));
      setSelected(room.id);
      Booking.open(room);
    });
    svgEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.closest('.fm-room')) e.target.closest('.fm-room').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    Seg.bind(document.getElementById('floor-tabs'), (btn) => {
      floor = Number(btn.dataset.floor);
      load(true, true);
    });

    document.getElementById('map-filters').addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      if (chip.dataset.cap !== undefined) {
        filters.cap = Number(chip.dataset.cap);
        document.querySelectorAll('#map-filters [data-cap]').forEach((c) => c.classList.toggle('active', c === chip));
      } else {
        const eq = chip.dataset.eq;
        if (filters.eq.has(eq)) filters.eq.delete(eq); else filters.eq.add(eq);
        chip.classList.toggle('active');
      }
      applyFilters();
    });
  }

  function setSelected(id) {
    selectedId = id;
    svgEl.querySelectorAll('.fm-room').forEach((g) => g.classList.toggle('selected', Number(g.dataset.id) === id));
  }

  function setActive(active) {
    clearInterval(timer);
    if (active) {
      load(true);
      timer = setInterval(() => load(false), REFRESH_MS);
    }
  }

  return {
    init: bindEvents,
    setActive,
    refresh: () => load(),
    clearSelected: () => setSelected(null),
    goFloor(f) {
      floor = f;
      Seg.select(document.getElementById('floor-tabs'), (b) => Number(b.dataset.floor) === f);
      load(true, true);
    },
  };
})();
