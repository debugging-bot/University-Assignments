// 조건으로 빈 방 찾기: 날짜·시작 시간·이용 시간·인원·층·설비 → 예약 가능한 방 + 가까운 다른 시간 추천
const Search = (() => {
  const form = document.getElementById('search-form');
  const dateSel = document.getElementById('sf-date');
  const startSel = document.getElementById('sf-start');
  const peopleEl = document.getElementById('sf-people');
  const resultEl = document.getElementById('search-result');
  const MAX_PEOPLE = 10;

  const state = { duration: 60, floor: 0, eq: new Set(), allRooms: [], last: null, searched: false };

  // ---------- 폼 ----------
  function fillDates() {
    const today = U.dateStr();
    const closed = U.nowMin() >= U.CLOSE - U.SLOT; // 오늘 운영이 끝났으면 내일부터
    dateSel.innerHTML = '';
    for (let i = 0; i < U.BOOK_DAYS; i++) {
      const ds = U.addDays(today, i);
      if (i === 0 && closed) continue;
      const opt = document.createElement('option');
      opt.value = ds;
      opt.textContent = `${U.fmtDate(ds)}${i === 0 ? ' · 오늘' : i === 1 ? ' · 내일' : ''}`;
      dateSel.appendChild(opt);
    }
  }

  function fillStarts(keep) {
    const isToday = dateSel.value === U.dateStr();
    const now = U.nowMin();
    const prev = keep ? startSel.value : null;
    startSel.innerHTML = '';
    for (let m = U.OPEN; m + state.duration <= U.CLOSE; m += U.SLOT) {
      if (isToday && m <= now) continue;
      const opt = document.createElement('option');
      opt.value = U.toHM(m);
      opt.textContent = U.toHM(m);
      startSel.appendChild(opt);
    }
    if (prev && [...startSel.options].some((o) => o.value === prev)) startSel.value = prev;
  }

  function clampPeople() {
    const v = Math.min(MAX_PEOPLE, Math.max(1, Number(peopleEl.value) || 1));
    peopleEl.value = v;
  }

  function query() {
    clampPeople();
    const q = new URLSearchParams({
      date: dateSel.value,
      start: startSel.value,
      duration: state.duration,
      people: peopleEl.value,
      floor: state.floor,
      equipment: [...state.eq].join(','),
    });
    return q.toString();
  }

  // ---------- 결과 ----------
  // 카드 속 작은 평면도: 같은 층의 방들은 흐리게, 이 방만 강조
  function miniMap(room) {
    const others = state.allRooms.filter((r) => r.floor === room.floor && r.id !== room.id);
    const rect = (r, cls) => `<rect x="${r.map_x}" y="${r.map_y}" width="${r.map_w}" height="${r.map_h}" rx="12" class="${cls}"></rect>`;
    return `
      <svg viewBox="0 0 800 480" class="res-map" aria-hidden="true">
        <rect x="10" y="10" width="780" height="460" rx="22" class="rm-floor"></rect>
        <rect x="20" y="212" width="760" height="56" class="rm-corridor"></rect>
        ${others.map((r) => rect(r, 'rm-other')).join('')}
        ${rect(room, 'rm-me')}
        <text x="${room.map_x + room.map_w / 2}" y="${room.map_y + room.map_h / 2 + 14}" text-anchor="middle" class="rm-label">${U.escapeHtml(room.name.split(' ').pop())}</text>
      </svg>`;
  }

  function eqTags(room) {
    return room.equipment.map((e) => `<span class="tag">${U.EQUIP[e].icon} ${U.EQUIP[e].label}</span>`).join('');
  }

  function resultCard(room, i) {
    const q = state.last.query;
    return `
      <article class="res-card glass" style="animation-delay:${i * 50}ms">
        ${miniMap(room)}
        <div class="res-body">
          <div class="res-top">
            <div>
              <div class="res-floor">${room.floor}층</div>
              <h3>${U.escapeHtml(room.name)}</h3>
            </div>
            ${room.best_fit ? '<span class="badge-fit">👍 인원에 딱 맞아요</span>' : ''}
          </div>
          <div class="res-tags"><span class="tag">👥 최대 ${room.capacity}명</span>${eqTags(room)}</div>
          <div class="res-when">${q.start} ~ ${q.end} <span class="muted">· ${U.fmtDur(q.duration)}</span></div>
          <button class="btn btn-primary btn-block" data-book="${room.id}" type="button">이 방 예약하기</button>
        </div>
      </article>`;
  }

  function altCard(room, i) {
    return `
      <article class="alt-card glass" style="animation-delay:${i * 50}ms">
        <div>
          <div class="res-floor">${room.floor}층 · 최대 ${room.capacity}명</div>
          <b>${U.escapeHtml(room.name)}</b>
        </div>
        <div class="alt-time">${room.suggest_start} ~ ${room.suggest_end}</div>
        <button class="btn btn-ghost btn-sm" data-alt="${room.id}" type="button">이 시간으로 예약</button>
      </article>`;
  }

  function render() {
    const d = state.last;
    const q = d.query;
    const head = `
      <div class="res-summary">
        <div><b>${U.fmtDate(q.date)} ${q.start} ~ ${q.end}</b> · ${q.people}명${q.floor ? ` · ${q.floor}층` : ''}</div>
        <div class="res-count">예약 가능한 방 <b>${d.available.length}</b>개</div>
      </div>
      ${d.my_remaining_min < q.duration
        ? `<div class="res-warn">⚠️ 이 날짜에 내가 더 예약할 수 있는 시간은 <b>${U.fmtDur(d.my_remaining_min)}</b>이에요. (1인 하루 최대 2시간)</div>`
        : ''}`;

    const list = d.available.length
      ? `<div class="res-grid">${d.available.map(resultCard).join('')}</div>`
      : `<div class="empty"><span class="big">😢</span>이 시간에는 조건에 맞는 빈 방이 없어요.${d.alternatives.length ? '<br>아래 가까운 시간을 확인해 보세요!' : '<br>인원이나 설비 조건을 줄여서 다시 찾아보세요.'}</div>`;

    const alts = d.alternatives.length
      ? `<h3 class="alt-title">⏰ 조금만 시간을 바꾸면 가능한 방</h3><div class="alt-grid">${d.alternatives.map(altCard).join('')}</div>`
      : '';

    resultEl.innerHTML = head + list + alts;
  }

  async function run() {
    if (!dateSel.value || !startSel.value) {
      resultEl.innerHTML = '<div class="empty"><span class="big">🌙</span>선택할 수 있는 시간이 없어요. 다른 날짜를 골라 주세요.</div>';
      return;
    }
    try {
      if (!state.allRooms.length) state.allRooms = await Api.get('/api/rooms');
      state.last = await Api.get(`/api/rooms/available?${query()}`);
      state.searched = true;
      render();
    } catch (err) {
      Toast.error(err.message);
    }
  }

  function openBooking(room, start, end) {
    const q = state.last.query;
    Booking.open(room, { date: q.date, start, end, people: q.people });
  }

  function onResultClick(e) {
    const book = e.target.closest('[data-book]');
    const alt = e.target.closest('[data-alt]');
    if (book) {
      const room = state.last.available.find((r) => r.id === Number(book.dataset.book));
      openBooking(room, state.last.query.start, state.last.query.end);
    }
    if (alt) {
      const room = state.last.alternatives.find((r) => r.id === Number(alt.dataset.alt));
      openBooking(room, room.suggest_start, room.suggest_end);
    }
  }

  function init() {
    form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    dateSel.addEventListener('change', () => fillStarts(true));
    document.getElementById('sf-duration').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-dur]');
      if (!chip) return;
      state.duration = Number(chip.dataset.dur);
      document.querySelectorAll('#sf-duration .chip').forEach((c) => c.classList.toggle('active', c === chip));
      fillStarts(true);
    });
    form.addEventListener('click', (e) => {
      const fl = e.target.closest('[data-sfloor]');
      const eq = e.target.closest('[data-seq]');
      const st = e.target.closest('[data-sstep]');
      if (fl) {
        state.floor = Number(fl.dataset.sfloor);
        form.querySelectorAll('[data-sfloor]').forEach((c) => c.classList.toggle('active', c === fl));
      }
      if (eq) {
        const k = eq.dataset.seq;
        if (state.eq.has(k)) state.eq.delete(k); else state.eq.add(k);
        eq.classList.toggle('active');
      }
      if (st) {
        peopleEl.value = Number(peopleEl.value) + Number(st.dataset.sstep);
        clampPeople();
      }
    });
    peopleEl.addEventListener('change', clampPeople);
    resultEl.addEventListener('click', onResultClick);
    // 예약이 생기면 결과를 다시 계산 (방금 예약한 방은 목록에서 빠짐)
    window.addEventListener('booking:changed', () => {
      if (state.searched && !document.getElementById('page-search').classList.contains('hidden')) run();
    });
  }

  // 페이지에 들어올 때: 날짜·시간 목록을 '지금' 기준으로 다시 만들고 바로 한 번 검색
  function activate() {
    const prevDate = dateSel.value;
    fillDates();
    if (prevDate && [...dateSel.options].some((o) => o.value === prevDate)) dateSel.value = prevDate;
    fillStarts(true);
    state.allRooms = [];
    run();
  }

  return { init, activate };
})();
