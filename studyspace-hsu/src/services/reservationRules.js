// 예약 규칙 검사 (서버에서 최종 확인)
//  1. 같은 방·같은 날짜에 시간이 겹치는 예약 불가
//  2. 1인 하루 최대 2시간
//  3. 오늘부터 14일(2주) 이내, 지난 시간 불가, 운영시간 09:00~22:00, 30분 단위
//  4. 사용 인원 ≤ 방 수용 인원
const db = require('../db');
const T = require('../utils/time');
const AppError = require('../utils/AppError');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const PURPOSES = ['스터디', '팀플', '회의', '기타'];

/**
 * @param {object} input  { userId, roomId, date, start_time, end_time, people, purpose, excludeId }
 * @returns {object} 검증된 값 (room 포함)
 */
function validateReservation(input) {
  const { userId, roomId, date, start_time, end_time, purpose, excludeId = 0 } = input;
  const people = Number(input.people);

  // 형식
  if (!DATE_RE.test(String(date)) || !TIME_RE.test(String(start_time)) || !TIME_RE.test(String(end_time))) {
    throw new AppError(400, '날짜 또는 시간 형식이 올바르지 않습니다.');
  }
  const start = T.toMin(start_time);
  const end = T.toMin(end_time);
  if (start % T.SLOT_MIN !== 0 || end % T.SLOT_MIN !== 0) {
    throw new AppError(400, '예약은 30분 단위로만 가능합니다.');
  }
  if (start >= end) throw new AppError(400, '종료 시간은 시작 시간보다 늦어야 합니다.');
  if (start < T.OPEN_MIN || end > T.CLOSE_MIN) {
    throw new AppError(400, '운영 시간(09:00 ~ 22:00) 안에서만 예약할 수 있습니다.');
  }
  if (!PURPOSES.includes(purpose)) throw new AppError(400, '사용 목적을 선택해 주세요.');

  // 방
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
  if (!room) throw new AppError(404, '존재하지 않는 스터디룸입니다.');
  if (!room.is_active) throw new AppError(400, '현재 운영하지 않는 스터디룸입니다.');

  // 인원
  if (!Number.isInteger(people) || people < 1) throw new AppError(400, '사용 인원을 1명 이상 입력해 주세요.');
  if (people > room.capacity) {
    throw new AppError(400, `${room.name}의 수용 인원은 최대 ${room.capacity}명입니다.`);
  }

  // 날짜 범위 (오늘 ~ 오늘+13일)
  const today = T.dateStr();
  const lastDay = T.addDays(today, T.BOOK_DAYS - 1);
  if (date < today || date > lastDay) {
    throw new AppError(400, `오늘부터 ${T.BOOK_DAYS}일 이내(~${lastDay})만 예약할 수 있습니다.`);
  }
  if (date === today && start <= T.nowMin()) {
    throw new AppError(400, '이미 지난 시간은 예약할 수 없습니다.');
  }

  // 시간 겹침 (같은 방, 같은 날짜)
  const conflict = db.prepare(`
    SELECT start_time, end_time FROM reservations
    WHERE room_id = ? AND date = ? AND id != ?
      AND start_time < ? AND ? < end_time
    LIMIT 1
  `).get(roomId, date, excludeId, end_time, start_time);
  if (conflict) {
    throw new AppError(409, `이미 예약된 시간(${conflict.start_time} ~ ${conflict.end_time})과 겹칩니다.`);
  }

  // 하루 최대 2시간 (본인의 다른 예약 합계)
  const mine = db.prepare(
    'SELECT start_time, end_time FROM reservations WHERE user_id = ? AND date = ? AND id != ?'
  ).all(userId, date, excludeId);
  const used = mine.reduce((sum, r) => sum + (T.toMin(r.end_time) - T.toMin(r.start_time)), 0);
  if (used + (end - start) > T.MAX_DAILY_MIN) {
    const left = Math.max(0, T.MAX_DAILY_MIN - used);
    throw new AppError(400, `하루 최대 2시간까지 예약할 수 있습니다. (이 날짜에 남은 시간: ${left}분)`);
  }

  return { room, date, start_time, end_time, people, purpose };
}

// 시작 1시간 전까지만 변경/취소 가능 (관리자는 예외)
function assertChangeable(resv, user) {
  if (user.role === 'admin') return;
  if (T.minutesUntil(resv.date, resv.start_time) < T.CANCEL_LIMIT_MIN) {
    throw new AppError(400, '예약 시작 1시간 전부터는 변경하거나 취소할 수 없습니다.');
  }
}

module.exports = { validateReservation, assertChangeable, PURPOSES };
