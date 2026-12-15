// StudySpace HSU - 서버 진입점
// Developed by 이승직
const express = require('express');
const path = require('path');

const initDB = require('./src/db/init');
const errorHandler = require('./src/middlewares/errorHandler');

// 1. DB 테이블 생성 + (처음 실행 시) 샘플 데이터 넣기
initDB();

const app = express();

// 2. 공통 미들웨어
app.use(express.json());                          // fetch()로 보낸 JSON 본문 파싱
app.use(express.urlencoded({ extended: true }));  // form 전송 파싱
app.use(express.static(path.join(__dirname, 'public'))); // 프론트엔드 정적 파일

// 3. API 라우터
app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/rooms', require('./src/routes/rooms.routes'));
app.use('/api/reservations', require('./src/routes/reservations.routes'));
app.use('/api/stats', require('./src/routes/stats.routes'));
app.use('/api/admin', require('./src/routes/admin.routes'));

// 4. 없는 API 요청은 404 JSON
app.use('/api', (req, res) => {
  res.status(404).json({ message: '요청한 API를 찾을 수 없습니다.' });
});

// 5. 에러 처리
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('==============================================');
  console.log(' StudySpace HSU  (Developed by 이승직)');
  console.log(` 서버 실행 중: http://localhost:${PORT}`);
  console.log('==============================================');
});
