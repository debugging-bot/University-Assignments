// /api/admin : 관리자 전용
//  - 스터디룸 전체 목록(운영 중지 포함)
//  - 전체 예약 조회, 사유를 남기는 강제 취소, 강제 취소 기록
//  - 회원 목록, 권한(학생/관리자) 변경
const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { attachStatus } = require('../services/roomStatus');
const AppError = require('../utils/AppError');
const T = require('../utils/time');

const router = express.Router();
router.use(requireAuth, requireAdmin);

// ---------- 스터디룸 ----------
router.get('/rooms', (req, res) => {
  res.json(attachStatus(db.prepare('SELECT * FROM rooms ORDER BY floor, id').all(), { withUsers: true }));
});

// ---------- 예약 ----------
// 전체 예약 조회 (날짜, 방 필터)
router.get('/reservations', (req, res) => {
  const where = [];
  const params = [];
  if (req.query.date) { where.push('r.date = ?'); params.push(req.query.date); }
  if (req.query.room_id) { where.push('r.room_id = ?'); params.push(Number(req.query.room_id)); }
  const sql = `
    SELECT r.id, r.date, r.start_time, r.end_time, r.people, r.purpose,
           rm.name AS room_name, rm.floor AS room_floor,
           u.username, u.id_name, u.student_no
    FROM reservations r
    JOIN rooms rm ON rm.id = r.room_id
    JOIN users u ON u.id = r.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.date DESC, r.start_time
    LIMIT 300
  `;
  res.json(db.prepare(sql).all(...params));
});

// 강제 취소 (사유 필수) → 예약 삭제 + 취소 기록 저장 (학생에게 안내됨)
router.post('/reservations/:id/cancel', (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 2) throw new AppError(400, '취소 사유를 2자 이상 입력해 주세요.');
  if (reason.length > 100) throw new AppError(400, '취소 사유는 100자 이내로 입력해 주세요.');

  const resv = db.prepare(`
    SELECT r.*, rm.name AS room_name FROM reservations r JOIN rooms rm ON rm.id = r.room_id WHERE r.id = ?
  `).get(req.params.id);
  if (!resv) throw new AppError(404, '존재하지 않는 예약입니다.');

  db.prepare(`
    INSERT INTO cancel_logs (user_id, room_name, date, start_time, end_time, reason, canceled_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(resv.user_id, resv.room_name, resv.date, resv.start_time, resv.end_time, reason, req.user.id);
  db.prepare('DELETE FROM reservations WHERE id = ?').run(resv.id);
  res.json({ message: '예약을 강제 취소하고 예약자에게 사유를 안내했습니다.' });
});

// 강제 취소 기록 (최근 순)
router.get('/cancel-logs', (req, res) => {
  res.json(db.prepare(`
    SELECT c.id, c.room_name, c.date, c.start_time, c.end_time, c.reason, c.seen, c.created_at,
           u.username, u.id_name, a.username AS admin_name
    FROM cancel_logs c
    JOIN users u ON u.id = c.user_id
    LEFT JOIN users a ON a.id = c.canceled_by
    ORDER BY c.id DESC LIMIT 100
  `).all());
});

// ---------- 회원 ----------
// 회원 목록 + 예약 통계
router.get('/users', (req, res) => {
  const today = T.dateStr();
  res.json(db.prepare(`
    SELECT u.id, u.id_name, u.username, u.student_no, u.role, u.created_at,
           COUNT(r.id) AS total_count,
           SUM(CASE WHEN r.date >= ? THEN 1 ELSE 0 END) AS upcoming_count
    FROM users u LEFT JOIN reservations r ON r.user_id = u.id
    GROUP BY u.id
    ORDER BY CASE u.role WHEN 'admin' THEN 0 ELSE 1 END, u.id
  `).all(today).map((u) => ({ ...u, upcoming_count: u.upcoming_count || 0, is_me: u.id === req.user.id })));
});

// 권한 변경 (학생 ↔ 관리자)
router.put('/users/:id/role', (req, res) => {
  const role = req.body.role;
  if (!['student', 'admin'].includes(role)) throw new AppError(400, '권한은 student 또는 admin 이어야 합니다.');
  const id = Number(req.params.id);
  if (id === req.user.id) throw new AppError(400, '내 계정의 권한은 직접 바꿀 수 없습니다. (관리자 잠금 방지)');
  const target = db.prepare('SELECT id, role, username FROM users WHERE id = ?').get(id);
  if (!target) throw new AppError(404, '존재하지 않는 회원입니다.');
  if (target.role === 'admin' && role === 'student') {
    const admins = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get().cnt;
    if (admins <= 1) throw new AppError(400, '관리자는 최소 1명 이상 있어야 합니다.');
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  res.json({ message: `${target.username}님의 권한을 ${role === 'admin' ? '관리자' : '학생'}(으)로 변경했습니다.` });
});

module.exports = router;
