// 내 예약: 다가오는 / 지난 예약 카드, 카운트다운, 변경·취소
const MyView = (() => {
  const listEl = document.getElementById('my-list');
  let tab = 'upcoming';
  let items = [];
  let timer = null;
  let active = false;

  const endsAt = (r) => U.minutesUntil(r.date, r.end_time);
  const startsIn = (r) => U.minutesUntil(r.date, r.start_time);

  function countdown(r) {
    const s = startsIn(r);
    const e = endsAt(r);
    if (e <= 0) return { cls: 'done', text: '이용 완료' };
    if (s <= 0) return { cls: 'live', text: `이용 중 · ${e}분 남음` };
    if (s < 60) return { cls: 'soon', text: `${s}분 후 시작` };
    if (s < 24 * 60) return { cls: 'soon', text: `${Math.floor(s / 60)}시간 후 시작` };
    const days = Math.round((U.parseDate(r.date) - U.parseDate(U.dateStr())) / 86400000);
    return { cls: '', text: `D-${days}` };
  }

  function card(r, i) {
    const cd = countdown(r);
    const d = U.parseDate(r.date);
    const canChange = startsIn(r) >= 60;
    const past = endsAt(r) <= 0;
    const actions = past ? '' : `
      <div class="rc-actions">
        <button class="btn btn-ghost btn-sm" data-act="edit" data-id="${r.id}" ${canChange ? '' : 'disabled title="시작 1시간 전부터는 변경할 수 없어요"'}>시간 변경</button>
        <button class="btn btn-sm ${canChange ? 'btn-danger' : 'btn-ghost'}" data-act="cancel" data-id="${r.id}" ${canChange ? '' : 'disabled title="시작 1시간 전부터는 취소할 수 없어요"'}>예약 취소</button>
      </div>`;
    return `
      <article class="resv-card glass ${past ? 'past' : ''} ${cd.cls === 'live' ? 'live' : ''}" style="animation-delay:${i * 60}ms">
        <div class="rc-top">
          <div>
            <div class="rc-floor">${r.room_floor}층 · 예약번호 ${String(r.id).padStart(5, '0')}</div>
            <div class="rc-room">${U.escapeHtml(r.room_name)}</div>
          </div>
          <span class="countdown ${cd.cls}">${cd.text}</span>
        </div>
        <div class="rc-when">
          <div class="rc-date"><small>${d.getMonth() + 1}월 · ${U.DAYS[d.getDay()]}</small><b>${d.getDate()}</b></div>
          <div>
            <div class="rc-time">${r.start_time} ~ ${r.end_time}</div>
            <div class="rc-sub">${U.fmtDur(U.toMin(r.end_time) - U.toMin(r.start_time))} · ${r.people}명 · ${U.escapeHtml(r.purpose)}</div>
          </div>
        </div>
        ${actions}
      </article>`;
  }

  function render() {
    const upcoming = items.filter((r) => endsAt(r) > 0);
    const past = items.filter((r) => endsAt(r) <= 0).reverse();
    const list = tab === 'upcoming' ? upcoming : past;
    if (!list.length) {
      listEl.innerHTML = tab === 'upcoming'
        ? '<div class="empty"><span class="big">🗓️</span>다가오는 예약이 없어요.<br>평면도에서 빈 방을 골라 예약해 보세요!<br><br><button class="btn btn-primary btn-sm" data-act="go-map">평면도로 가기</button></div>'
        : '<div class="empty"><span class="big">📭</span>지난 예약이 없어요.</div>';
      return;
    }
    listEl.innerHTML = list.map(card).join('');
  }

  // 관리자가 강제 취소한 예약 안내 (최근 30일)
  async function loadNotices() {
    const box = document.getElementById('my-notices');
    const notices = await Api.get('/api/reservations/notices');
    if (!notices.length) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="notice-box glass">
        <h4>📢 관리자에 의해 취소된 예약</h4>
        ${notices.map((n) => `
          <div class="notice-item">
            <span>${n.seen ? '' : '<i class="new-badge">NEW</i>'}${U.escapeHtml(n.room_name)} · ${U.fmtDate(n.date)} ${n.start_time} ~ ${n.end_time}</span>
            <span>사유: <span class="reason">${U.escapeHtml(n.reason)}</span></span>
          </div>`).join('')}
      </div>`;
    if (notices.some((n) => !n.seen)) {
      await Api.post('/api/reservations/notices/seen');
      App.setMyBadge(false);
    }
  }

  async function load() {
    try {
      items = await Api.get('/api/reservations/me');
      render();
      loadNotices();
    } catch (err) {
      if (err.status !== 401) Toast.error(err.message);
    }
  }

  async function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'go-map') return App.showPage('map');
    const r = items.find((x) => x.id === Number(btn.dataset.id));
    if (!r) return;

    if (btn.dataset.act === 'edit') {
      try {
        const room = await Api.get(`/api/rooms/${r.room_id}`);
        Booking.open(room, { editId: r.id, date: r.date, start: r.start_time, end: r.end_time, people: r.people, purpose: r.purpose });
      } catch (err) {
        Toast.error(err.message);
      }
    }
    if (btn.dataset.act === 'cancel') {
      const ok = await Confirm.open({
        title: '예약을 취소할까요?',
        message: `${r.room_name}\n${U.fmtDate(r.date)} ${r.start_time} ~ ${r.end_time}\n\n취소한 예약은 되돌릴 수 없어요.`,
        okText: '예약 취소',
      });
      if (!ok) return;
      try {
        await Api.del(`/api/reservations/${r.id}`);
        Toast.success('예약을 취소했어요.');
        load();
        MapView.refresh();
      } catch (err) {
        Toast.error(err.message);
      }
    }
  }

  function init() {
    Seg.bind(document.getElementById('my-tabs'), (btn) => { tab = btn.dataset.my; render(); });
    listEl.addEventListener('click', onClick);
  }

  function setActive(on) {
    active = on;
    clearInterval(timer);
    if (on) {
      load();
      timer = setInterval(render, 30000); // 카운트다운 갱신
    }
  }

  return { init, setActive, refresh: () => { if (active) load(); } };
})();
