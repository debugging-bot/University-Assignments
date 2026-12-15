// 비밀번호 암호화 + JWT 토큰 (Node.js 내장 crypto 모듈만 사용)
// - 비밀번호: scrypt + 랜덤 salt (bcrypt와 같은 '느린 단방향 해시' 방식)
// - 토큰: JWT 표준 형식 (HS256 서명) → 추가 패키지 설치 없이 동작
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// 서명용 비밀키: 처음 실행 시 data/secret.key 에 만들어 두고 계속 사용
const SECRET_FILE = path.join(__dirname, '..', '..', 'data', 'secret.key');
let SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  if (!fs.existsSync(SECRET_FILE)) {
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'));
  }
  SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
}

const TOKEN_TTL_SEC = 60 * 60 * 24 * 7; // 7일

// ---------- 비밀번호 ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(hash, 'hex');
  return original.length === test.length && crypto.timingSafeEqual(original, test);
}

// ---------- JWT ----------
const b64url = (buf) => Buffer.from(buf).toString('base64url');

function signToken(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + TOKEN_TTL_SEC };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(body))}`;
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  const expected = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
