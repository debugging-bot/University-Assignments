// SQLite 연결 (better-sqlite3)
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'studyroom.db'));
db.exec('PRAGMA foreign_keys = ON;'); // 외래키(ON DELETE CASCADE) 활성화

module.exports = db;
