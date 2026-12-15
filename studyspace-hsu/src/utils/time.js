// 날짜·시간 계산 도우미 (서버 컴퓨터의 현지 시간 기준)

const OPEN_MIN = 9 * 60;      // 운영 시작 09:00
const CLOSE_MIN = 22 * 60;    // 운영 종료 22:00
const SLOT_MIN = 30;          // 예약 단위 30분
const MAX_DAILY_MIN = 120;    // 1인 1일 최대 2시간
const BOOK_DAYS = 14;         // 오늘 포함 14일(2주) 이내 예약
const CANCEL_LIMIT_MIN = 60;  // 시작 1시간 전까지 변경/취소

const pad = (n) => String(n).padStart(2, '0');

// Date → 'YYYY-MM-DD'
function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 'YYYY-MM-DD' + n일
function addDays(str, n) {
  const [y, m, d] = str.split('-').map(Number);
  return dateStr(new Date(y, m - 1, d + n));
}

// 'YYYY-MM-DD' → 요일 (0=일 ~ 6=토)
function weekday(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

// 'HH:MM' ↔ 분
function toMin(hm) {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}
function toHM(min) {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

// 지금 시각(분)
function nowMin(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes();
}

// 예약 시작까지 남은 분 (음수면 이미 시작)
function minutesUntil(date, startHM, now = new Date()) {
  const [y, m, d] = date.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, toMin(startHM));
  return Math.floor((start - now) / 60000);
}

module.exports = {
  OPEN_MIN, CLOSE_MIN, SLOT_MIN, MAX_DAILY_MIN, BOOK_DAYS, CANCEL_LIMIT_MIN,
  dateStr, addDays, weekday, toMin, toHM, nowMin, minutesUntil,
};
