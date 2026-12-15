// /api/auth : 회원가입, 로그인, 내 정보, 아이디 중복 확인
const express = require('express');
const db = require('../db');
const { hashPassword, verifyPassword, signToken } = require('../utils/security');
const { requireAuth } = require('../middlewares/auth');
const AppError = require('../utils/AppError');

const router = express.Router();
const ID_RE = /^[a-zA-Z0-9_]{4,20}$/;

const publicUser = (u) => ({
  id: u.id, id_name: u.id_name, username: u.username, student_no: u.student_no, role: u.role,
});

// 아이디 중복 확인
router.get('/check-id', (req, res) => {
  const idName = String(req.query.id_name || '').trim();
  if (!ID_RE.test(idName)) {
    throw new AppError(400, '아이디는 영문, 숫자, _ 로 4~20자여야 합니다.');
  }
  const exists = db.prepare('SELECT 1 FROM users WHERE id_name = ?').get(idName);
  res.json({ available: !exists, message: exists ? '이미 사용 중인 아이디입니다.' : '사용 가능한 아이디입니다.' });
});

// 회원가입 → 바로 로그인 토큰 발급
router.post('/register', (req, res) => {
  const idName = String(req.body.id_name || '').trim();
  const password = String(req.body.password || '');
  const username = String(req.body.username || '').trim();
  const studentNo = String(req.body.student_no || '').trim() || null;

  if (!ID_RE.test(idName)) throw new AppError(400, '아이디는 영문, 숫자, _ 로 4~20자여야 합니다.');
  if (password.length < 6) throw new AppError(400, '비밀번호는 6자 이상이어야 합니다.');
  if (!username) throw new AppError(400, '이름을 입력해 주세요.');
  if (studentNo && !/^\d{7,10}$/.test(studentNo)) throw new AppError(400, '학번은 숫자 7~10자리로 입력해 주세요.');

  const exists = db.prepare('SELECT 1 FROM users WHERE id_name = ?').get(idName);
  if (exists) throw new AppError(409, '이미 사용 중인 아이디입니다.');

  const result = db.prepare(
    'INSERT INTO users (id_name, password_hash, username, student_no) VALUES (?, ?, ?, ?)'
  ).run(idName, hashPassword(password), username, studentNo);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ token: signToken({ uid: user.id }), user: publicUser(user) });
});

// 로그인
router.post('/login', (req, res) => {
  const idName = String(req.body.id_name || '').trim();
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE id_name = ?').get(idName);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new AppError(401, '아이디 또는 비밀번호가 올바르지 않습니다.');
  }
  res.json({ token: signToken({ uid: user.id }), user: publicUser(user) });
});

// 내 정보 (새로고침 시 로그인 유지 확인용)
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
