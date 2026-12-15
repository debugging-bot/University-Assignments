// /api/stats : 혼잡도 히트맵, 방별 이용률, 요약 카드
const express = require('express');
const db = require('../db');
const T = require('../utils/time');
const { requireAuth } = require('../middlewares/auth');
const { attachStatus } = require('../services/roomStatus');

const router = express.Router();
router.use(requireAuth);

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const HOURS = [];
for (let h = 9; h < 22; h++) HOURS.push(h); // 9시 ~ 21시 (13칸)
const WINDOW_PAST = 20; // 통계 기간: 오늘 포함 지난 21일 + 앞으로 6일

function windowRange() {
  const today = T.dateStr();
  return { from: T.addDays(today, -WINDOW_PAST), to: T.addDays(today, T.BOOK_DAYS - 1), today };
}

// 요일 × 시간대 예약 수 (30분 칸마다 0.5시간씩 집계 → '예약된 시간' 기준)
function buildHeatmap() {
  const { from, to } = windowRange();
  const rows = db.prepare('SELECT date, start_time, end_time FROM reservations WHERE date BETWEEN ? AND ?').all(from, to);
  const counts = DAYS.map(() => HOURS.map(() => 0));
  for (const r of rows) {
    const wd = T.weekday(r.date);
    for (let m = T.toMin(r.start_time); m < T.toMin(r.end_time); m += T.SLOT_MIN) {
      const hi = Math.floor(m / 60) - HOURS[0];
      if (hi >= 0 && hi < HOURS.length) counts[wd][hi] += 0.5;
    }
  }
  return counts;
}

router.get('/heatmap', (req, res) => {
  const counts = buildHeatmap();
  const max = Math.max(1, ...counts.flat());
  res.json({ days: DAYS, hours: HOURS, counts, max });
});

// 방별 이용률 = 예약된 시간 / 운영 시간 (통계 기간)
router.get('/rooms', (req, res) => {
  const { from, to } = windowRange();
  const totalDays = WINDOW_PAST + T.BOOK_DAYS;
  const available = totalDays * (T.CLOSE_MIN - T.OPEN_MIN);
  const rooms = db.prepare('SELECT id, name, floor FROM rooms WHERE is_active = 1 ORDER BY floor, id').all();
  const rows = db.prepare('SELECT room_id, start_time, end_time FROM reservations WHERE date BETWEEN ? AND ?').all(from, to);
  const minutes = {};
  for (const r of rows) {
    minutes[r.room_id] = (minutes[r.room_id] || 0) + T.toMin(r.end_time) - T.toMin(r.start_time);
  }
  res.json(rooms.map((rm) => ({
    id: rm.id,
    name: rm.name,
    floor: rm.floor,
    minutes: minutes[rm.id] || 0,
    rate: Math.round(((minutes[rm.id] || 0) / available) * 1000) / 10, // %
  })));
});

// 요약 카드 + 한산한 시간 추천
router.get('/summary', (req, res) => {
  const { today } = windowRange();
  const todayCount = db.prepare('SELECT COUNT(*) AS cnt FROM reservations WHERE date = ?').get(today).cnt;
  const rooms = attachStatus(db.prepare('SELECT * FROM rooms WHERE is_active = 1').all());
  const busyNow = rooms.filter((r) => r.status === 'busy').length;

  const popular = db.prepare(`
    SELECT rm.name, COUNT(*) AS cnt FROM reservations r JOIN rooms rm ON rm.id = r.room_id
    WHERE rm.is_active = 1 GROUP BY r.room_id ORDER BY cnt DESC LIMIT 1
  `).get();

  // 오늘 요일 기준, 지금 이후 시간 중 가장 한산한 시간대 추천
  const counts = buildHeatmap();
  const wd = T.weekday(today);
  const nowHour = Math.floor(T.nowMin() / 60);
  let candidates = HOURS.map((h, i) => ({ h, v: counts[wd][i] })).filter((x) => x.h > nowHour);
  let dayLabel = '오늘';
  if (candidates.length === 0) {
    const tw = (wd + 1) % 7; // 오늘 운영이 끝났으면 내일 기준
    candidates = HOURS.map((h, i) => ({ h, v: counts[tw][i] }));
    dayLabel = '내일';
  }
  const quiet = candidates.reduce((a, b) => (b.v < a.v ? b : a));

  res.json({
    today_count: todayCount,
    busy_now: busyNow,
    total_rooms: rooms.length,
    popular_room: popular ? popular.name : '-',
    quiet_time: `${dayLabel} ${String(quiet.h).padStart(2, '0')}:00`,
    recommendation: `${dayLabel} ${quiet.h}시대가 평소 가장 한산해요. 이 시간에 예약하면 원하는 방을 잡기 쉬워요!`,
  });
});

module.exports = router;
