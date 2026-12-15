// /api/rooms : 스터디룸 목록(+현재 상태), 조건 검색(빈 방 찾기), 상세, 날짜별 예약 현황, 관리자 CRUD
const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { attachStatus } = require('../services/roomStatus');
const AppError = require('../utils/AppError');
const T = require('../utils/time');

const router = express.Router();
const EQUIPMENTS = ['whiteboard', 'monitor', 'projector'];

// 입력값 정리 (관리자 추가/수정 공통)
function parseRoomBody(body) {
  const name = String(body.name || '').trim();
  const floor = Number(body.floor);
  const capacity = Number(body.capacity);
  const equipment = (Array.isArray(body.equipment) ? body.equipment : String(body.equipment || '').split(','))
    .map((e) => String(e).trim())
    .filter((e) => EQUIPMENTS.includes(e))
    .join(',');
  const nums = ['map_x', 'map_y', 'map_w', 'map_h'].map((k) => Number(body[k]));
  const isActive = body.is_active === undefined ? 1 : (body.is_active === true || body.is_active === 1 || body.is_active === '1' ? 1 : 0);

  if (!name) throw new AppError(400, '방 이름을 입력해 주세요.');
  if (![1, 2, 3].includes(floor)) throw new AppError(400, '층은 1 ~ 3 중에서 선택해 주세요.');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 30) throw new AppError(400, '수용 인원은 1 ~ 30명이어야 합니다.');
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 800)) throw new AppError(400, '평면도 좌표는 0 ~ 800 사이 숫자여야 합니다.');
  const [map_x, map_y, map_w, map_h] = nums.map(Math.round);
  if (map_w < 60 || map_h < 60) throw new AppError(400, '방 크기(가로/세로)는 60 이상이어야 합니다.');
  return { name, floor, capacity, equipment, map_x, map_y, map_w, map_h, is_active: isActive };
}

// 층별 목록 + 현재 상태 (운영 중인 방만)
router.get('/', requireAuth, (req, res) => {
  const floor = Number(req.query.floor);
  const rooms = floor
    ? db.prepare('SELECT * FROM rooms WHERE is_active = 1 AND floor = ? ORDER BY id').all(floor)
    : db.prepare('SELECT * FROM rooms WHERE is_active = 1 ORDER BY floor, id').all();
  res.json(attachStatus(rooms, { withUsers: req.user.role === 'admin' }));
});

// 조건으로 빈 방 찾기 (호텔 검색처럼): 날짜·시작 시간·이용 시간·인원·층·설비
// → 그 시간에 바로 예약 가능한 방 + 꽉 찼다면 가장 가까운 다른 시간에 가능한 방 추천
router.get('/available', requireAuth, (req, res) => {
  const date = String(req.query.date || '');
  const startHM = String(req.query.start || '');
  const duration = Number(req.query.duration);
  const people = Math.max(1, Number(req.query.people) || 1);
  const floor = Number(req.query.floor) || 0;
  const eq = String(req.query.equipment || '').split(',').filter((e) => EQUIPMENTS.includes(e));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startHM)) {
    throw new AppError(400, '날짜와 시작 시간을 선택해 주세요.');
  }
  const today = T.dateStr();
  const lastDay = T.addDays(today, T.BOOK_DAYS - 1);
  if (date < today || date > lastDay) throw new AppError(400, `오늘부터 ${T.BOOK_DAYS}일 이내(~${lastDay})만 검색할 수 있습니다.`);
  if (![30, 60, 90, 120].includes(duration)) throw new AppError(400, '이용 시간은 30분 ~ 2시간 중에서 선택해 주세요.');
  const start = T.toMin(startHM);
  const end = start + duration;
  if (start % T.SLOT_MIN !== 0 || start < T.OPEN_MIN || end > T.CLOSE_MIN) {
    throw new AppError(400, '운영 시간(09:00 ~ 22:00) 안에서 30분 단위로 선택해 주세요.');
  }
  const now = T.nowMin();
  if (date === today && start <= now) throw new AppError(400, '이미 지난 시간입니다. 이후 시간을 선택해 주세요.');

  // 조건(층·인원·설비)에 맞는 방
  const rooms = db.prepare('SELECT * FROM rooms WHERE is_active = 1 ORDER BY floor, id').all()
    .filter((r) => (!floor || r.floor === floor) && r.capacity >= people)
    .filter((r) => eq.every((e) => (r.equipment || '').split(',').includes(e)));

  // 그날의 예약을 방별로 모음
  const busy = {};
  for (const r of db.prepare('SELECT room_id, start_time, end_time FROM reservations WHERE date = ?').all(date)) {
    (busy[r.room_id] = busy[r.room_id] || []).push([T.toMin(r.start_time), T.toMin(r.end_time)]);
  }
  const isFree = (roomId, s, e) => !(busy[roomId] || []).some(([bs, be]) => bs < e && s < be);

  const available = [];
  const alternatives = [];
  for (const room of rooms) {
    if (isFree(room.id, start, end)) {
      available.push(room);
      continue;
    }
    // 같은 날 가장 가까운 다른 시작 시간 찾기
    let best = null;
    for (let t = T.OPEN_MIN; t + duration <= T.CLOSE_MIN; t += T.SLOT_MIN) {
      if (date === today && t <= now) continue;
      if (!isFree(room.id, t, t + duration)) continue;
      if (best === null || Math.abs(t - start) < Math.abs(best - start)) best = t;
    }
    if (best !== null) alternatives.push({ room, start: best });
  }

  // 인원에 딱 맞는 방(남는 자리가 적은 방)부터
  available.sort((a, b) => (a.capacity - b.capacity) || (a.floor - b.floor) || (a.id - b.id));
  alternatives.sort((a, b) => Math.abs(a.start - start) - Math.abs(b.start - start) || a.room.capacity - b.room.capacity);
  const bestCap = available.length ? available[0].capacity : null;

  // 내가 이 날 더 예약할 수 있는 시간
  const usedRows = db.prepare('SELECT start_time, end_time FROM reservations WHERE user_id = ? AND date = ?').all(req.user.id, date);
  const used = usedRows.reduce((s, r) => s + T.toMin(r.end_time) - T.toMin(r.start_time), 0);

  res.json({
    query: { date, start: startHM, end: T.toHM(end), duration, people, floor, equipment: eq },
    available: attachStatus(available).map((r) => ({ ...r, best_fit: r.capacity === bestCap })),
    alternatives: alternatives.slice(0, 6).map((a) => ({
      ...attachStatus([a.room])[0], suggest_start: T.toHM(a.start), suggest_end: T.toHM(a.start + duration),
    })),
    my_remaining_min: Math.max(0, T.MAX_DAILY_MIN - used),
  });
});

// 특정 방·날짜의 예약된 시간대 (타임라인 표시용)
router.get('/:id/reservations', requireAuth, (req, res) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError(400, '날짜 형식이 올바르지 않습니다.');
  const rows = db.prepare(
    'SELECT id, user_id, start_time, end_time FROM reservations WHERE room_id = ? AND date = ? ORDER BY start_time'
  ).all(req.params.id, date);
  // 다른 사람의 예약은 시간만 공개
  res.json(rows.map((r) => ({
    id: r.id, start_time: r.start_time, end_time: r.end_time, mine: r.user_id === req.user.id,
  })));
});

// 상세
router.get('/:id', requireAuth, (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) throw new AppError(404, '존재하지 않는 스터디룸입니다.');
  res.json(attachStatus([room], { withUsers: req.user.role === 'admin' })[0]);
});

// 추가 (관리자)
router.post('/', requireAuth, requireAdmin, (req, res) => {
  const r = parseRoomBody(req.body);
  if (db.prepare('SELECT 1 FROM rooms WHERE name = ?').get(r.name)) throw new AppError(409, '같은 이름의 방이 이미 있습니다.');
  const result = db.prepare(
    'INSERT INTO rooms (name, floor, capacity, equipment, map_x, map_y, map_w, map_h, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(r.name, r.floor, r.capacity, r.equipment, r.map_x, r.map_y, r.map_w, r.map_h, r.is_active);
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(attachStatus([room])[0]);
});

// 수정 (관리자)
router.put('/:id', requireAuth, requireAdmin, (req, res) => {
  const r = parseRoomBody(req.body);
  const dup = db.prepare('SELECT id FROM rooms WHERE name = ? AND id != ?').get(r.name, req.params.id);
  if (dup) throw new AppError(409, '같은 이름의 방이 이미 있습니다.');
  const result = db.prepare(`
    UPDATE rooms SET name = ?, floor = ?, capacity = ?, equipment = ?,
      map_x = ?, map_y = ?, map_w = ?, map_h = ?, is_active = ?
    WHERE id = ?
  `).run(r.name, r.floor, r.capacity, r.equipment, r.map_x, r.map_y, r.map_w, r.map_h, r.is_active, req.params.id);
  if (result.changes === 0) throw new AppError(404, '존재하지 않는 스터디룸입니다.');
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  res.json(attachStatus([room])[0]);
});

// 삭제 (관리자) → 해당 방의 예약도 함께 삭제 (ON DELETE CASCADE)
router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM rooms WHERE id = ?').run(req.params.id);
  if (result.changes === 0) throw new AppError(404, '존재하지 않는 스터디룸입니다.');
  res.json({ message: '스터디룸을 삭제했습니다.' });
});

module.exports = router;
