// 스터디룸의 '지금' 상태 계산: free(비어있음) / busy(사용 중) / soon(30분 이내 시작)
const db = require('../db');
const T = require('../utils/time');

const SOON_MIN = 30;

// withUsers = true 이면(관리자) 지금 사용 중인 사람과 다음 예약자 이름도 함께 담음
function attachStatus(rooms, { withUsers = false } = {}) {
  const today = T.dateStr();
  const now = T.nowMin();
  const rows = db.prepare(`
    SELECT r.room_id, r.start_time, r.end_time, u.username, u.id_name
    FROM reservations r JOIN users u ON u.id = r.user_id
    WHERE r.date = ? ORDER BY r.start_time
  `).all(today);
  const who = (r) => (withUsers && r ? { username: r.username, id_name: r.id_name } : null);

  const byRoom = {};
  for (const r of rows) (byRoom[r.room_id] = byRoom[r.room_id] || []).push(r);

  return rooms.map((room) => {
    const list = byRoom[room.id] || [];
    const current = list.find((r) => T.toMin(r.start_time) <= now && now < T.toMin(r.end_time));
    const next = list.find((r) => T.toMin(r.start_time) > now);
    let status = 'free';
    if (current) status = 'busy';
    else if (next && T.toMin(next.start_time) - now <= SOON_MIN) status = 'soon';

    return {
      ...room,
      equipment: room.equipment ? room.equipment.split(',').filter(Boolean) : [],
      is_active: !!room.is_active,
      status,
      remaining_min: current ? T.toMin(current.end_time) - now : null,
      current_end: current ? current.end_time : null,
      next_start: next ? next.start_time : null,
      today_count: list.length,
      current_user: who(current),
      next_user: who(next),
    };
  });
}

module.exports = { attachStatus };
