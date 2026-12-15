// 로그인 확인(Bearer 토큰) / 관리자 권한 확인 미들웨어
const db = require('../db');
const { verifyToken } = require('../utils/security');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token && verifyToken(token);
  if (!payload) {
    return res.status(401).json({ message: '로그인이 필요합니다.' });
  }
  const user = db.prepare(
    'SELECT id, id_name, username, student_no, role FROM users WHERE id = ?'
  ).get(payload.uid);
  if (!user) {
    return res.status(401).json({ message: '존재하지 않는 사용자입니다. 다시 로그인해 주세요.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: '관리자만 사용할 수 있는 기능입니다.' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };
