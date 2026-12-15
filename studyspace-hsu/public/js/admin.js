// 관리자: 스터디룸 추가/수정/삭제 + 전체 예약 조회·강제 취소
const Admin = (() => {
  const roomTbody = document.querySelector('#room-table tbody');
  const resvTbody = document.querySelector('#admin-resv-table tbody');
  const form = document.getElementById('room-form');
  const preview = document.getElementById('room-form-preview');
  const dateEl = document.getElementById('admin-date');
  const roomSel = document.getElementById('admin-room');
  const userTbody = document.querySelector('#user-table tbody');
  const logTbody = document.querySelector('#cancel-log-table tbody');
  const userSearch = document.getElementById('user-search');
  const roleFilter = document.getElementById('user-role-filter');
  let rooms = [];
  let users = [];
  let resvList = [];
  let editingId = null;

  function eqText(list) {
    return list.length ? list.map((e) => U.EQUIP[e].icon).join(' ') : '-';
  }

  function renderRooms() {
    roomTbody.innerHTML = rooms.map((r) => `
      <tr>
        <td>${r.floor}F</td>
        <td><b>${U.escapeHtml(r.name)}</b></td>
        <td>${r.capacity}명</td>
        <td>${eqText(r.equipment)}</td>
        <td><span class="badge ${r.is_active ? 'on' : 'off'}">${r.is_active ? '운영 중' : '중지'}</span></td>
        <td class="actions">
          <button class="btn btn-ghost btn-sm" data-edit="${r.id}">수정</button>
          <button class="btn btn-ghost btn-sm" data-del="${r.id}">삭제</button>
        </td>
      </tr>`).join('');
    const cur = roomSel.value;
    roomSel.innerHTML = '<option value="">모든 방</option>' +
      rooms.map((r) => `<option value="${r.id}">${r.floor}F ${U.escapeHtml(r.name)}</option>`).join('');
    roomSel.value = cur;
  }

  async function loadRooms() {
    rooms = await Api.get('/api/admin/rooms');
    renderRooms();
  }

  async function loadResv() {
    const q = new URLSearchParams();
    if (dateEl.value) q.set('date', dateEl.value);
    if (roomSel.value) q.set('room_id', roomSel.value);
    const list = await Api.get(`/api/admin/reservations?${q}`);
    resvList = list;
    resvTbody.innerHTML = list.length ? list.map((r) => `
      <tr>
        <td>${U.fmtDate(r.date)}</td>
        <td>${r.start_time} ~ ${r.end_time}</td>
        <td>${r.room_floor}F ${U.escapeHtml(r.room_name)}</td>
        <td>${U.escapeHtml(r.username)} <span class="muted small">(${U.escapeHtml(r.id_name)})</span></td>
        <td>${r.people}명</td>
        <td>${U.escapeHtml(r.purpose)}</td>
        <td class="actions"><button class="btn btn-ghost btn-sm" data-force="${r.id}">강제 취소</button></td>
      </tr>`).join('') : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">예약이 없습니다.</td></tr>';
  }

  // ---------- 방 추가/수정 폼 ----------
  function openForm(room) {
    editingId = room ? room.id : null;
    document.getElementById('room-form-title').textContent = room ? `방 수정 · ${room.name}` : '방 추가';
    const v = room || { name: '', floor: 1, capacity: 4, is_active: true, equipment: [], map_x: 575, map_y: 280, map_w: 80, map_h: 170 };
    form.name.value = v.name;
    form.floor.value = v.floor;
    form.capacity.value = v.capacity;
    form.is_active.value = v.is_active ? '1' : '0';
    form.querySelectorAll('[name=equipment]').forEach((c) => { c.checked = v.equipment.includes(c.value); });
    ['map_x', 'map_y', 'map_w', 'map_h'].forEach((k) => { form[k].value = v[k]; });
    form.classList.remove('hidden');
    drawPreview();
    form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function drawPreview() {
    preview.innerHTML = '';
    const floor = Number(form.floor.value);
    U.svg('rect', { x: 10, y: 10, width: 780, height: 460, rx: 20, fill: 'none', stroke: 'var(--map-wall)', 'stroke-width': 3 }, preview);
    U.svg('rect', { x: 20, y: 212, width: 760, height: 56, fill: 'var(--map-corridor)' }, preview);
    rooms.filter((r) => r.floor === floor && r.id !== editingId).forEach((r) => {
      U.svg('rect', { x: r.map_x, y: r.map_y, width: r.map_w, height: r.map_h, rx: 10, class: 'other' }, preview);
      const t = U.svg('text', { x: r.map_x + 10, y: r.map_y + 24 }, preview);
      t.textContent = r.name;
    });
    const n = (k) => Number(form[k].value) || 0;
    U.svg('rect', { x: n('map_x'), y: n('map_y'), width: Math.max(10, n('map_w')), height: Math.max(10, n('map_h')), rx: 10, class: 'me' }, preview);
  }

  async function submitForm(e) {
    e.preventDefault();
    const body = {
      name: form.name.value,
      floor: Number(form.floor.value),
      capacity: Number(form.capacity.value),
      is_active: form.is_active.value === '1',
      equipment: [...form.querySelectorAll('[name=equipment]:checked')].map((c) => c.value),
      map_x: Number(form.map_x.value),
      map_y: Number(form.map_y.value),
      map_w: Number(form.map_w.value),
      map_h: Number(form.map_h.value),
    };
    try {
      if (editingId) await Api.put(`/api/rooms/${editingId}`, body);
      else await Api.post('/api/rooms', body);
      Toast.success(editingId ? '스터디룸 정보를 수정했어요.' : '새 스터디룸을 추가했어요.');
      form.classList.add('hidden');
      await loadRooms();
      MapView.refresh();
    } catch (err) {
      Toast.error(err.message);
    }
  }

  async function onRoomTable(e) {
    const editBtn = e.target.closest('[data-edit]');
    const delBtn = e.target.closest('[data-del]');
    if (editBtn) openForm(rooms.find((r) => r.id === Number(editBtn.dataset.edit)));
    if (delBtn) {
      const r = rooms.find((x) => x.id === Number(delBtn.dataset.del));
      const ok = await Confirm.open({
        title: `${r.name}을(를) 삭제할까요?`,
        message: '이 방의 모든 예약도 함께 삭제되며 되돌릴 수 없어요.\n잠시 운영을 멈추려면 "수정 → 운영 중지"를 사용하세요.',
        okText: '삭제',
      });
      if (!ok) return;
      try {
        await Api.del(`/api/rooms/${r.id}`);
        Toast.success('스터디룸을 삭제했어요.');
        await loadRooms();
        loadResv();
        MapView.refresh();
      } catch (err) {
        Toast.error(err.message);
      }
    }
  }

  async function onResvTable(e) {
    const btn = e.target.closest('[data-force]');
    if (!btn) return;
    const r = resvList.find((x) => x.id === Number(btn.dataset.force));
    const reason = await ReasonPrompt.open({
      title: '예약을 강제 취소할까요?',
      message: `${r.username}(${r.id_name}) · ${r.room_name}\n${U.fmtDate(r.date)} ${r.start_time} ~ ${r.end_time}\n\n입력한 사유는 예약자에게 그대로 안내돼요.`,
    });
    if (!reason) return;
    try {
      const res = await Api.post(`/api/admin/reservations/${r.id}/cancel`, { reason });
      Toast.success(res.message);
      loadResv();
      loadLogs();
      loadUsers();
      MapView.refresh();
    } catch (err) {
      Toast.error(err.message);
    }
  }

  // ---------- 회원 관리 ----------
  function renderUsers() {
    const kw = userSearch.value.trim().toLowerCase();
    const role = roleFilter.value;
    const list = users.filter((u) => (!role || u.role === role) &&
      (!kw || [u.username, u.id_name, u.student_no || ''].some((v) => v.toLowerCase().includes(kw))));
    document.getElementById('user-count').textContent = `(${list.length}명 / 전체 ${users.length}명)`;
    userTbody.innerHTML = list.length ? list.map((u) => `
      <tr>
        <td><b>${U.escapeHtml(u.username)}</b>${u.is_me ? '<span class="me-tag">(나)</span>' : ''}</td>
        <td>${U.escapeHtml(u.id_name)}</td>
        <td>${U.escapeHtml(u.student_no || '-')}</td>
        <td><span class="role-pill ${u.role}">${u.role === 'admin' ? '관리자' : '학생'}</span></td>
        <td>${u.upcoming_count} / ${u.total_count}건</td>
        <td>${String(u.created_at).slice(0, 10)}</td>
        <td class="actions">${u.is_me ? '' : `<button class="btn btn-ghost btn-sm" data-role="${u.id}" data-next="${u.role === 'admin' ? 'student' : 'admin'}">${u.role === 'admin' ? '학생으로 변경' : '관리자로 지정'}</button>`}</td>
      </tr>`).join('') : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">검색 결과가 없습니다.</td></tr>';
  }

  async function loadUsers() {
    users = await Api.get('/api/admin/users');
    renderUsers();
  }

  async function onUserTable(e) {
    const btn = e.target.closest('[data-role]');
    if (!btn) return;
    const u = users.find((x) => x.id === Number(btn.dataset.role));
    const next = btn.dataset.next;
    const ok = await Confirm.open({
      title: `${u.username}님의 권한을 바꿀까요?`,
      message: next === 'admin'
        ? '관리자가 되면 스터디룸 관리, 전체 예약 조회, 강제 취소, 회원 권한 변경을 할 수 있어요.'
        : '학생으로 바꾸면 관리자 탭을 더 이상 볼 수 없어요.',
      okText: next === 'admin' ? '관리자로 지정' : '학생으로 변경',
      danger: next === 'student',
    });
    if (!ok) return;
    try {
      const res = await Api.put(`/api/admin/users/${u.id}/role`, { role: next });
      Toast.success(res.message);
      loadUsers();
    } catch (err) {
      Toast.error(err.message);
    }
  }

  // ---------- 강제 취소 기록 ----------
  async function loadLogs() {
    const logs = await Api.get('/api/admin/cancel-logs');
    logTbody.innerHTML = logs.length ? logs.map((l) => `
      <tr>
        <td>${String(l.created_at).slice(0, 16)}</td>
        <td>${U.escapeHtml(l.username)} <span class="muted small">(${U.escapeHtml(l.id_name)})</span></td>
        <td>${U.escapeHtml(l.room_name)} · ${U.fmtDate(l.date)} ${l.start_time}~${l.end_time}</td>
        <td><b>${U.escapeHtml(l.reason)}</b></td>
        <td>${U.escapeHtml(l.admin_name || '-')}</td>
        <td>${l.seen ? '<span class="seen-yes">확인함</span>' : '<span class="seen-no">미확인</span>'}</td>
      </tr>`).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px">강제 취소 기록이 없습니다.</td></tr>';
  }

  async function load() {
    if (!dateEl.value) dateEl.value = U.dateStr();
    try {
      await loadRooms();
      await Promise.all([loadResv(), loadUsers(), loadLogs()]);
    } catch (err) {
      Toast.error(err.message);
    }
  }

  function init() {
    document.getElementById('room-new-btn').addEventListener('click', () => openForm(null));
    document.getElementById('room-form-close').addEventListener('click', () => form.classList.add('hidden'));
    form.addEventListener('submit', submitForm);
    form.addEventListener('input', drawPreview);
    roomTbody.addEventListener('click', onRoomTable);
    resvTbody.addEventListener('click', onResvTable);
    dateEl.addEventListener('change', loadResv);
    roomSel.addEventListener('change', loadResv);
    userTbody.addEventListener('click', onUserTable);
    userSearch.addEventListener('input', renderUsers);
    roleFilter.addEventListener('change', renderUsers);
  }

  return { init, load };
})();
