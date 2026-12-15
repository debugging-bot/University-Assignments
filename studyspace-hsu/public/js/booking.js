// 예약 패널: 날짜 선택 + 드래그 타임라인 + 예약/변경
const Booking = (() => {
  const panel = document.getElementById('booking-panel');
  const backdrop = document.getElementById('panel-backdrop');
  const tl = document.getElementById('bp-timeline');
  const warnEl = document.getElementById('bp-warning');
  const summaryEl = document.getElementById('bp-summary');
  const submitBtn = document.getElementById('bp-submit');
  const peopleEl = document.getElementById('bp-people');
  const purposeEl = document.getElementById('bp-purpose');
  const formView = document.getElementById('bp-form-view');
  const doneView = document.getElementById('bp-done-view');

  const SLOT_COUNT = (U.CLOSE - U.OPEN) / U.SLOT; // 26칸 (09:00 ~ 22:00)
  const ROW_H = 26;
  const TOP_PAD = 10; // 타임라인 위쪽 여백 (첫 시간 글자가 잘리지 않게)
  const MAX_SLOTS = 4; // 한 번에 최대 2시간

  const st = {
    room: null, date: null, editId: null,
    slots: [], sel: null, // sel = [시작칸, 끝칸]
    dragging: false, anchor: 0, selEl: null,
    moved: false, tapAnchor: null, // 클릭 두 번(시작 → 끝)으로 범위 선택
  };

  const slotStart = (i) => U.OPEN + i * U.SLOT;
  const available = (i) => st.slots[i] && st.slots[i].state === 'free';

  // ---------- 헤더 ----------
  function renderHead() {
    const r = st.room;
    document.getElementById('bp-floor').textContent = `${r.floor}F · ${st.editId ? '예약 변경' : '새 예약'}`;
    document.getElementById('bp-title').textContent = r.name;
    const stateTag = r.status === 'busy'
      ? `<span class="tag busy">사용 중 · ${r.remaining_min}분 남음</span>`
      : r.status === 'soon' ? `<span class="tag soon">${r.next_start} 시작 예정</span>` : '<span class="tag free">지금 비어있음</span>';
    const eq = r.equipment.map((e) => `<span class="tag">${U.EQUIP[e].icon} ${U.EQUIP[e].label}</span>`).join('');
    const userTag = r.current_user ? `<span class="tag busy">👤 ${U.escapeHtml(r.current_user.username)} 사용 중</span>` : '';
    document.getElementById('bp-meta').innerHTML = `${stateTag}${userTag}<span class="tag">👥 최대 ${r.capacity}명</span>${eq}`;
  }

  // ---------- 날짜 ----------
  function renderDates() {
    const box = document.getElementById('bp-dates');
    const today = U.dateStr();
    box.innerHTML = '';
    for (let i = 0; i < U.BOOK_DAYS; i++) {
      const ds = U.addDays(today, i);
      const d = U.parseDate(ds);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `date-chip${ds === st.date ? ' active' : ''}${d.getDay() === 0 ? ' sun' : ''}${d.getDay() === 6 ? ' sat' : ''}`;
      btn.innerHTML = `<small>${i === 0 ? '오늘' : U.DAYS[d.getDay()]}</small><b>${d.getDate()}</b>`;
      btn.addEventListener('click', () => {
        if (st.date === ds) return;
        st.date = ds;
        st.sel = null;
        st.tapAnchor = null;
        renderDates();
        loadSlots();
      });
      box.appendChild(btn);
    }
  }

  // ---------- 타임라인 ----------
  async function loadSlots(presel) {
    let list = [];
    try {
      list = await Api.get(`/api/rooms/${st.room.id}/reservations?date=${st.date}`);
    } catch (err) {
      Toast.error(err.message);
    }
    const isToday = st.date === U.dateStr();
    const now = U.nowMin();
    st.slots = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = slotStart(i);
      const r = list.find((x) => x.id !== st.editId && U.toMin(x.start_time) <= s && s < U.toMin(x.end_time));
      if (r) st.slots.push({ state: r.mine ? 'mine' : 'booked', first: U.toMin(r.start_time) === s, mine: r.mine });
      else if (isToday && s <= now) st.slots.push({ state: 'past' });
      else st.slots.push({ state: 'free' });
    }
    renderTimeline();
    if (presel) setSel(presel[0], presel[1], false);
    else updateSummary();
  }

  function renderTimeline() {
    tl.innerHTML = '';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const m = slotStart(i);
      const hour = m % 60 === 0;
      const t = document.createElement('div');
      t.className = `tl-time${hour ? ' hour' : ''}`;
      t.textContent = hour ? U.toHM(m) : '';
      const s = document.createElement('div');
      const info = st.slots[i];
      s.className = `tl-slot ${info.state}${hour ? ' hour' : ''}`;
      s.dataset.i = i;
      if ((info.state === 'booked' || info.state === 'mine') && info.first) {
        s.innerHTML = `<span class="tl-tag">${info.mine ? '내 예약' : '예약됨'}</span>`;
      }
      tl.append(t, s);
    }
    st.selEl = document.createElement('div');
    st.selEl.className = 'tl-sel hidden-sel';
    tl.appendChild(st.selEl);

    // 현재 시각 선
    const now = U.nowMin();
    if (st.date === U.dateStr() && now >= U.OPEN && now <= U.CLOSE) {
      const line = document.createElement('div');
      line.className = 'tl-now';
      line.style.top = `${TOP_PAD + ((now - U.OPEN) / U.SLOT) * ROW_H}px`;
      tl.appendChild(line);
    }
  }

  function setSel(a, b, animate = true) {
    st.sel = [Math.min(a, b), Math.max(a, b)];
    const [s, e] = st.sel;
    st.selEl.classList.remove('hidden-sel');
    st.selEl.style.top = `${TOP_PAD + s * ROW_H + 2}px`;
    st.selEl.style.height = `${(e - s + 1) * ROW_H - 4}px`;
    st.selEl.textContent = `${U.toHM(slotStart(s))} ~ ${U.toHM(slotStart(e + 1))}`;
    updateSummary(animate);
  }

  function warn(msg) {
    warnEl.textContent = msg;
    if (st.selEl) {
      st.selEl.classList.remove('shake');
      void st.selEl.offsetWidth;
      st.selEl.classList.add('shake');
    }
  }

  function updateSummary(animate) {
    if (!st.sel) {
      summaryEl.textContent = '시간표를 드래그해서 시간을 선택해 주세요';
      submitBtn.disabled = true;
      return;
    }
    const [s, e] = st.sel;
    const start = slotStart(s);
    const end = slotStart(e + 1);
    summaryEl.textContent = `${U.fmtDate(st.date)} · ${U.toHM(start)} ~ ${U.toHM(end)} · ${U.fmtDur(end - start)}`;
    if (animate) {
      summaryEl.classList.remove('bump');
      void summaryEl.offsetWidth;
      summaryEl.classList.add('bump');
    }
    submitBtn.disabled = false;
    submitBtn.textContent = st.editId ? '이 시간으로 변경하기' : '예약하기';
  }

  // 드래그: 기준 칸(anchor)에서 j칸 방향으로 늘리되, 막힌 칸/최대 2시간에서 멈춤
  function extendTo(j) {
    const a = st.anchor;
    const dir = j >= a ? 1 : -1;
    let end = a;
    let blocked = false;
    let limit = false;
    for (let k = a + dir; dir > 0 ? k <= j : k >= j; k += dir) {
      if (!available(k)) { blocked = true; break; }
      if (Math.abs(k - a) + 1 > MAX_SLOTS) { limit = true; break; }
      end = k;
    }
    setSel(a, end, false);
    if (blocked) warn('이미 예약된 시간과 겹쳐요. 다른 시간을 골라 주세요.');
    else if (limit) warn('한 번에 최대 2시간까지만 예약할 수 있어요.');
    else warnEl.textContent = '';
  }

  function slotFromEvent(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const slot = el && el.closest('.tl-slot');
    return slot && tl.contains(slot) ? Number(slot.dataset.i) : null;
  }

  function bindTimeline() {
    tl.addEventListener('pointerdown', (e) => {
      const i = slotFromEvent(e);
      if (i === null) return;
      if (!available(i)) {
        const s = st.slots[i].state;
        warn(s === 'past' ? '이미 지난 시간이에요.' : s === 'mine' ? '이미 내 예약이 있는 시간이에요.' : '이미 예약된 시간이에요.');
        return;
      }
      e.preventDefault();
      st.dragging = true;
      st.moved = false;
      warnEl.textContent = '';
      tl.setPointerCapture(e.pointerId);
      // 앞에서 시작 칸만 클릭해 둔 상태라면 → 이번 클릭을 '끝 칸'으로 보고 범위 선택
      if (st.tapAnchor !== null && st.tapAnchor !== i) {
        st.anchor = st.tapAnchor;
        st.moved = true;
        extendTo(i);
        return;
      }
      st.anchor = i;
      setSel(i, i);
    });
    tl.addEventListener('pointermove', (e) => {
      if (!st.dragging) return;
      const j = slotFromEvent(e);
      if (j === null) return;
      if (j !== st.anchor) st.moved = true;
      extendTo(j);
    });
    const stop = () => {
      if (!st.dragging) return;
      st.dragging = false;
      if (!st.moved && st.sel && st.sel[0] === st.sel[1]) {
        // 한 칸만 클릭 → 다음 클릭을 끝 시간으로 사용
        st.tapAnchor = st.sel[0];
        updateSummary(true);
        summaryEl.textContent += '  ·  끝 시간을 한 번 더 누르면 범위가 선택돼요';
      } else {
        st.tapAnchor = null;
        updateSummary(true);
      }
    };
    tl.addEventListener('pointerup', stop);
    tl.addEventListener('pointercancel', stop);
  }

  // ---------- 인원 ----------
  function clampPeople() {
    const max = st.room ? st.room.capacity : 30;
    let v = Number(peopleEl.value) || 1;
    v = Math.min(max, Math.max(1, v));
    peopleEl.value = v;
    peopleEl.max = max;
  }

  // ---------- 예약 / 변경 ----------
  async function submit() {
    if (!st.sel) return;
    clampPeople();
    const [s, e] = st.sel;
    const body = {
      room_id: st.room.id,
      date: st.date,
      start_time: U.toHM(slotStart(s)),
      end_time: U.toHM(slotStart(e + 1)),
      people: Number(peopleEl.value),
      purpose: purposeEl.value,
    };
    submitBtn.disabled = true;
    try {
      const resv = st.editId
        ? await Api.put(`/api/reservations/${st.editId}`, body)
        : await Api.post('/api/reservations', body);
      showDone(resv);
      MapView.refresh();
      MyView.refresh();
      window.dispatchEvent(new Event('booking:changed')); // 빈 방 찾기 결과 새로고침용
    } catch (err) {
      Toast.error(err.message);
      warn(err.message);
      if (err.status === 409) loadSlots();
      submitBtn.disabled = false;
    }
  }

  function showDone(resv) {
    document.getElementById('bp-done-title').textContent = st.editId ? '예약이 변경되었어요!' : '예약이 완료되었어요!';
    document.getElementById('bp-ticket').innerHTML = `
      <div class="t-no">RESERVATION NO. ${String(resv.id).padStart(5, '0')}</div>
      <div class="t-room">${U.escapeHtml(resv.room_name)} <small>(${resv.room_floor}층)</small></div>
      <div class="t-row"><span>날짜</span><b>${U.fmtDate(resv.date)}</b></div>
      <div class="t-row"><span>시간</span><b>${resv.start_time} ~ ${resv.end_time}</b></div>
      <div class="t-row"><span>인원 · 목적</span><b>${resv.people}명 · ${U.escapeHtml(resv.purpose)}</b></div>`;
    formView.classList.add('hidden');
    doneView.classList.remove('hidden');
    const rect = panel.getBoundingClientRect();
    Fx.confetti(rect.left + rect.width / 2, rect.top + 140);
  }

  // ---------- 열기 / 닫기 ----------
  async function open(room, opts = {}) {
    st.room = room;
    st.editId = opts.editId || null;
    // 오늘 운영이 끝났으면(21:30 이후) 기본 날짜를 내일로
    const todayClosed = U.nowMin() >= U.CLOSE - U.SLOT;
    st.date = opts.date || (todayClosed ? U.addDays(U.dateStr(), 1) : U.dateStr());
    st.sel = null;
    st.tapAnchor = null;
    warnEl.textContent = '';
    formView.classList.remove('hidden');
    doneView.classList.add('hidden');
    peopleEl.value = opts.people || Math.min(2, room.capacity);
    purposeEl.value = opts.purpose || '스터디';
    clampPeople();
    renderHead();
    renderDates();
    panel.classList.add('open');
    backdrop.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    const presel = opts.start && opts.end
      ? [(U.toMin(opts.start) - U.OPEN) / U.SLOT, (U.toMin(opts.end) - U.OPEN) / U.SLOT - 1]
      : null;
    await loadSlots(presel);
    // 선택 가능한 첫 시간 근처로 스크롤
    const firstFree = st.slots.findIndex((x) => x.state === 'free');
    const target = presel ? presel[0] : Math.max(0, firstFree - 2);
    const tlTop = tl.getBoundingClientRect().top - formView.getBoundingClientRect().top + formView.scrollTop;
    formView.scrollTop = Math.max(0, tlTop + target * ROW_H - 160);
  }

  function close() {
    panel.classList.remove('open');
    backdrop.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    MapView.clearSelected();
  }

  function init() {
    bindTimeline();
    submitBtn.addEventListener('click', submit);
    document.getElementById('bp-close').addEventListener('click', close);
    document.getElementById('bp-done-close').addEventListener('click', close);
    document.getElementById('bp-go-my').addEventListener('click', () => { close(); App.showPage('my'); });
    backdrop.addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panel.classList.contains('open') && !document.getElementById('confirm-modal').classList.contains('open')) close();
    });
    panel.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
      peopleEl.value = Number(peopleEl.value) + Number(b.dataset.step);
      clampPeople();
    }));
    peopleEl.addEventListener('change', clampPeople);
  }

  return { init, open, close };
})();
