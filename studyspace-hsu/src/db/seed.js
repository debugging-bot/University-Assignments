// 샘플 데이터: 사용자, 스터디룸(평면도 좌표 포함), 최근 3주 + 다음 2주 예약
// (실제 학교 정보가 아닌 시연용 가상 데이터)
const { hashPassword } = require('../utils/security');
const T = require('../utils/time');

// 실행할 때마다 같은 샘플이 나오도록 고정 시드 난수
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 평면도 SVG 좌표 (viewBox 0 0 800 480)
const ROOMS = [
  // 1층
  { name: '스터디룸 A', floor: 1, capacity: 4, equipment: 'whiteboard', x: 40, y: 30, w: 220, h: 170 },
  { name: '스터디룸 B', floor: 1, capacity: 4, equipment: 'whiteboard,monitor', x: 275, y: 30, w: 220, h: 170 },
  { name: '세미나실 C', floor: 1, capacity: 8, equipment: 'whiteboard,monitor,projector', x: 510, y: 30, w: 250, h: 170 },
  { name: '포커스룸 D', floor: 1, capacity: 2, equipment: 'monitor', x: 40, y: 280, w: 170, h: 170 },
  // 2층
  { name: '포커스룸 E', floor: 2, capacity: 2, equipment: '', x: 40, y: 30, w: 150, h: 170 },
  { name: '포커스룸 F', floor: 2, capacity: 2, equipment: 'monitor', x: 205, y: 30, w: 150, h: 170 },
  { name: '스터디룸 G', floor: 2, capacity: 4, equipment: 'whiteboard', x: 370, y: 30, w: 190, h: 170 },
  { name: '팀플룸 H', floor: 2, capacity: 6, equipment: 'whiteboard,monitor', x: 575, y: 30, w: 185, h: 170 },
  { name: '스터디룸 I', floor: 2, capacity: 4, equipment: 'whiteboard,monitor', x: 40, y: 280, w: 220, h: 170 },
  // 3층
  { name: '대회의실 J', floor: 3, capacity: 10, equipment: 'whiteboard,monitor,projector', x: 40, y: 30, w: 330, h: 170 },
  { name: '스터디룸 K', floor: 3, capacity: 4, equipment: 'whiteboard', x: 385, y: 30, w: 180, h: 170 },
  { name: '팀플룸 L', floor: 3, capacity: 6, equipment: 'monitor,projector', x: 580, y: 30, w: 180, h: 170 },
  { name: '세미나실 M', floor: 3, capacity: 8, equipment: 'whiteboard,projector', x: 40, y: 280, w: 250, h: 170 },
  { name: '포커스룸 N', floor: 3, capacity: 2, equipment: 'monitor', x: 305, y: 280, w: 130, h: 170 },
];

const USERS = [
  { id_name: 'admin', password: 'admin1234', username: '관리자', student_no: null, role: 'admin' },
  { id_name: 'student', password: 'student1234', username: '이승직', student_no: '2271437', role: 'student' },
  { id_name: 'hansung01', password: 'student1234', username: '김한성', student_no: '2370001', role: 'student' },
  { id_name: 'hansung02', password: 'student1234', username: '박상상', student_no: '2370002', role: 'student' },
  { id_name: 'hansung03', password: 'student1234', username: '최미래', student_no: '2470003', role: 'student' },
  { id_name: 'hansung04', password: 'student1234', username: '정코딩', student_no: '2470004', role: 'student' },
  { id_name: 'hansung05', password: 'student1234', username: '한스터디', student_no: '2570005', role: 'student' },
];

// 혼잡도 통계가 자연스럽게 나오도록 가상의 학생 30명을 추가 (비밀번호 동일)
const FAMILY = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임'];
const GIVEN = ['민준', '서연', '도윤', '하은', '지호', '수아', '예준', '지우', '현우', '채원', '건우', '다은', '우진', '서윤', '태윤'];
for (let i = 1; i <= 30; i++) {
  USERS.push({
    id_name: `hsu${String(i).padStart(3, '0')}`,
    password: 'student1234',
    username: FAMILY[i % FAMILY.length] + GIVEN[(i * 7) % GIVEN.length],
    student_no: String(2370100 + i),
    role: 'student',
  });
}

const PURPOSES = ['스터디', '팀플', '회의', '기타'];

// 1) 사용자 + 스터디룸 (DB가 처음 만들어질 때 한 번만)
function seedBase(db) {
  const insUser = db.prepare(
    'INSERT INTO users (id_name, password_hash, username, student_no, role) VALUES (?, ?, ?, ?, ?)'
  );
  for (const u of USERS) insUser.run(u.id_name, hashPassword(u.password), u.username, u.student_no, u.role);

  const insRoom = db.prepare(
    'INSERT INTO rooms (name, floor, capacity, equipment, map_x, map_y, map_w, map_h) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const r of ROOMS) insRoom.run(r.name, r.floor, r.capacity, r.equipment, r.x, r.y, r.w, r.h);
}

// 2) 샘플 예약 (서버를 켤 때마다 실행) — "다른 학생들이 날이 다가올수록 예약을 더 채워 넣는" 방식
//  - 이미 있는 예약은 하나도 지우지 않음 (샘플 예약, 내 예약, 데모 학생·관리자 예약 모두 유지)
//  - 방·날짜마다 '목표 예약 시간'을 정하고, 지금 예약된 시간이 목표보다 적을 때만 빈 시간에 추가
//  - 목표 = 방·날짜 고유값(3~8시간) × 주말 비율 × 거리 비율
//      · 방·날짜 고유값은 그 날짜와 방으로만 정해짐 → 언제 켜도 같은 날짜의 기준은 같음
//      · 거리 비율: 지난 날·오늘 1.0 → 내일 0.75 → … → 2주 뒤 0.2 (가까울수록 촘촘, 멀수록 여유)
//  - 오늘은 '지금 이후' 시간에만 추가, 지난 날짜는 예약이 하나도 없을 때만 채움
function fillSampleReservations(db) {
  const today = T.dateStr();
  const rand = mulberry32(Number(today.replace(/-/g, '')) + 7); // 새로 추가할 예약의 시간 뽑기용
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const rooms = db.prepare('SELECT * FROM rooms WHERE is_active = 1').all();
  if (rooms.length === 0) return 0;
  // 샘플 학생 계정 (hansung01~05, hsu001~030)
  const sampleIds = USERS.filter((u) => u.role === 'student' && u.id_name !== 'student').map((u) => u.id_name);
  const studentIds = db.prepare(
    `SELECT id FROM users WHERE id_name IN (${sampleIds.map(() => '?').join(',')}) ORDER BY id`
  ).all(...sampleIds).map((u) => u.id);
  if (studentIds.length === 0) return 0;
  const meRow = db.prepare("SELECT id FROM users WHERE id_name = 'student'").get();
  // 데모 학생 예약은 DB를 처음 만들 때만 넣음 (재시작할 때마다 쌓이지 않도록)
  const addMyPlan = meRow && !db.prepare('SELECT 1 FROM reservations WHERE user_id = ? LIMIT 1').get(meRow.id);

  const existing = db.prepare('SELECT room_id, user_id, start_time, end_time FROM reservations WHERE date = ?');
  const insResv = db.prepare(
    'INSERT INTO reservations (user_id, room_id, date, start_time, end_time, people, purpose) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const roomBusy = {}; // `${roomId}|${date}` → [[start, end], ...]
  const userUsed = {}; // `${userId}|${date}` → 사용한 분
  let added = 0;

  function tryBook(userId, room, date, start, dur, purpose) {
    const end = start + dur;
    if (!room || start < T.OPEN_MIN || end > T.CLOSE_MIN) return false;
    const rk = `${room.id}|${date}`;
    const uk = `${userId}|${date}`;
    const list = roomBusy[rk] || (roomBusy[rk] = []);
    if (list.some(([s, e]) => s < end && start < e)) return false;
    if ((userUsed[uk] || 0) + dur > T.MAX_DAILY_MIN) return false;
    list.push([start, end]);
    userUsed[uk] = (userUsed[uk] || 0) + dur;
    const people = Math.max(1, Math.ceil(room.capacity * (0.5 + rand() * 0.5)));
    insResv.run(userId, room.id, date, T.toHM(start), T.toHM(end), people, purpose || pick(PURPOSES));
    added++;
    return true;
  }

  // 방·날짜 고유 목표(분): 날짜와 방 번호로만 정해지는 값 (180~480분 = 3~8시간)
  function baseTarget(date, roomId) {
    const r = mulberry32(Number(date.replace(/-/g, '')) * 31 + roomId)();
    return 180 + Math.round(r * 300);
  }

  const byName = (n) => rooms.find((r) => r.name === n);
  const myPlan = { // 데모 학생(이승직)의 예약: 지난 2건 + 다가오는 2건
    '-5': ['스터디룸 B', 10 * 60, 120, '스터디'],
    '-2': ['팀플룸 H', 15 * 60, 90, '팀플'],
    1: ['스터디룸 A', 14 * 60, 90, '스터디'],
    3: ['세미나실 C', 10 * 60, 60, '회의'],
  };
  const startHours = [9, 10, 10, 11, 12, 13, 13, 14, 14, 15, 15, 15, 16, 16, 17, 17, 18, 19, 20];

  for (let offset = -21; offset <= T.BOOK_DAYS - 1; offset++) {
    const date = T.addDays(today, offset);
    const rows = existing.all(date);
    if (offset < 0 && rows.length > 0) continue; // 지난 날짜는 기록이 있으면 그대로 둠
    // 오늘: 처음 채우는 거면 하루 전체(지금 사용 중인 방도 생기게), 이미 기록이 있으면 지금 이후만
    const minStart = offset === 0 && rows.length > 0 ? T.nowMin() + 1 : 0;

    // 이미 있는 예약(샘플·내 예약 모두)의 방·시간 표시 → 겹치지 않게
    const bookedMin = {};
    for (const r of rows) {
      const s = T.toMin(r.start_time);
      const e = T.toMin(r.end_time);
      (roomBusy[`${r.room_id}|${date}`] = roomBusy[`${r.room_id}|${date}`] || []).push([s, e]);
      userUsed[`${r.user_id}|${date}`] = (userUsed[`${r.user_id}|${date}`] || 0) + (e - s);
      bookedMin[r.room_id] = (bookedMin[r.room_id] || 0) + (e - s);
    }

    const mine = myPlan[offset];
    if (addMyPlan && mine && tryBook(meRow.id, byName(mine[0]), date, mine[1], mine[2], mine[3])) {
      const room = byName(mine[0]);
      bookedMin[room.id] = (bookedMin[room.id] || 0) + mine[2];
    }

    const wd = T.weekday(date);
    const weekendFactor = wd === 0 || wd === 6 ? 0.35 : 1;
    const distFactor = offset > 0 ? Math.max(0.2, 0.75 - offset * 0.04) : 1;
    for (const room of rooms) {
      const target = baseTarget(date, room.id) * weekendFactor * distFactor;
      let have = bookedMin[room.id] || 0;
      for (let tries = 0; tries < 30 && have + 30 <= target; tries++) {
        const start = pick(startHours) * 60 + (rand() < 0.3 ? 30 : 0);
        const dur = pick([60, 60, 90, 120]);
        if (start < minStart || have + dur > target + 30) continue;
        if (tryBook(pick(studentIds), room, date, start, dur)) have += dur;
      }
    }
  }
  return added;
}

module.exports = { seedBase, fillSampleReservations };
