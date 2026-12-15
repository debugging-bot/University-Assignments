// /api/reservations : 내 예약 조회, 예약 생성/수정/취소
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middlewares/auth');
const { validateReservation, assertChangeable } = require('../services/reservationRules');
const AppError = require('../utils/AppError');

const router = express.Router();
router.use(requireAuth);

const SELECT_WITH_ROOM = `
  SELECT r.id, r.user_id, r.room_id, r.date, r.start_time, r.end_time, r.people, r.purpose,
         r.created_at, r.updated_at, rm.name AS room_name, rm.floor AS room_floor, rm.capacity AS room_capacity
  FROM reservations r JOIN rooms rm ON rm.id = r.room_id
`;

function findOwned(id, user) {
  const resv = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
  if (!resv) throw new AppError(404, '존재하지 않는 예약입니다.');
  if (resv.user_id !== user.id && user.role !== 'admin') {
    throw new AppError(403, '본인의 예약만 변경하거나 취소할 수 있습니다.');
  }
  return resv;
}

// 내 예약 목록
router.get('/me', (req, res) => {
  const rows = db.prepare(`${SELECT_WITH_ROOM} WHERE r.user_id = ? ORDER BY r.date, r.start_time`).all(req.user.id);
  res.json(rows);
});

// 관리자가 강제 취소한 내 예약 안내 (최근 30일)
router.get('/notices', (req, res) => {
  const rows = db.prepare(`
    SELECT id, room_name, date, start_time, end_time, reason, seen, created_at
    FROM cancel_logs
    WHERE user_id = ? AND created_at >= datetime('now', 'localtime', '-30 days')
    ORDER BY id DESC
  `).all(req.user.id);
  res.json(rows.map((r) => ({ ...r, seen: !!r.seen })));
});

// 안내 확인 처리
router.post('/notices/seen', (req, res) => {
  db.prepare('UPDATE cancel_logs SET seen = 1 WHERE user_id = ? AND seen = 0').run(req.user.id);
  res.json({ message: '확인했습니다.' });
});

// 예약 생성
router.post('/', (req, res) => {
  const v = validateReservation({
    userId: req.user.id,
    roomId: Number(req.body.room_id),
    date: req.body.date,
    start_time: req.body.start_time,
    end_time: req.body.end_time,
    people: req.body.people,
    purpose: req.body.purpose,
  });
  const result = db.prepare(
    'INSERT INTO reservations (user_id, room_id, date, start_time, end_time, people, purpose) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, v.room.id, v.date, v.start_time, v.end_time, v.people, v.purpose);
  const created = db.prepare(`${SELECT_WITH_ROOM} WHERE r.id = ?`).get(result.lastInsertRowid);
  res.status(201).json(created);
});

// 예약 수정 (시간·인원·목적 변경)
router.put('/:id', (req, res) => {
  const resv = findOwned(req.params.id, req.user);
  assertChangeable(resv, req.user);
  const v = validateReservation({
    userId: resv.user_id,
    roomId: resv.room_id,
    date: req.body.date || resv.date,
    start_time: req.body.start_time || resv.start_time,
    end_time: req.body.end_time || resv.end_time,
    people: req.body.people ?? resv.people,
    purpose: req.body.purpose || resv.purpose,
    excludeId: resv.id,
  });
  db.prepare(`
    UPDATE reservations
    SET date = ?, start_time = ?, end_time = ?, people = ?, purpose = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(v.date, v.start_time, v.end_time, v.people, v.purpose, resv.id);
  res.json(db.prepare(`${SELECT_WITH_ROOM} WHERE r.id = ?`).get(resv.id));
});

// 예약 취소
router.delete('/:id', (req, res) => {
  const resv = findOwned(req.params.id, req.user);
  assertChangeable(resv, req.user);
  db.prepare('DELETE FROM reservations WHERE id = ?').run(resv.id);
  res.json({ message: '예약을 취소했습니다.' });
});

module.exports = router;
