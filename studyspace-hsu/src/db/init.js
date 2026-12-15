// 테이블 생성 + 샘플 데이터 (처음 실행할 때 한 번만)
const db = require('./index');
const { seedBase, fillSampleReservations } = require('./seed');

function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      id_name       TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      username      TEXT NOT NULL,
      student_no    TEXT,
      role          TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
      created_at    DATETIME DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL UNIQUE,
      floor      INTEGER NOT NULL,
      capacity   INTEGER NOT NULL CHECK (capacity > 0),
      equipment  TEXT DEFAULT '',
      map_x      INTEGER NOT NULL,
      map_y      INTEGER NOT NULL,
      map_w      INTEGER NOT NULL,
      map_h      INTEGER NOT NULL,
      is_active  INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      room_id    INTEGER NOT NULL,
      date       TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time   TEXT NOT NULL,
      people     INTEGER NOT NULL,
      purpose    TEXT NOT NULL,
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      updated_at DATETIME DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE,
      CHECK (start_time < end_time)
    );

    -- 관리자 강제 취소 기록 (사유 + 학생 확인 여부)
    CREATE TABLE IF NOT EXISTS cancel_logs (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL,
      room_name   TEXT NOT NULL,
      date        TEXT NOT NULL,
      start_time  TEXT NOT NULL,
      end_time    TEXT NOT NULL,
      reason      TEXT NOT NULL,
      canceled_by INTEGER,
      seen        INTEGER NOT NULL DEFAULT 0,
      created_at  DATETIME DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      FOREIGN KEY (canceled_by) REFERENCES users (id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_resv_room_date ON reservations (room_id, date);
    CREATE INDEX IF NOT EXISTS idx_resv_user_date ON reservations (user_id, date);
  `);

  // 처음 실행: 계정 + 스터디룸 생성
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    seedBase(db);
    console.log('✅ 샘플 계정·스터디룸 생성 (관리자: admin / admin1234, 학생: student / student1234)');
  }

  // 실행할 때마다: 목표보다 비어 있는 날짜·방에만 샘플 예약을 추가 (기존 예약은 하나도 지우지 않음)
  const added = fillSampleReservations(db);
  console.log(`✅ 샘플 예약 ${added}건 추가 (기존 예약·직접 만든 계정은 그대로 유지)`);
}

module.exports = initDB;
