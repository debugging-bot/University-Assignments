// 전역 에러 처리: 모든 에러를 JSON { message } 형태로 응답
module.exports = function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error('[서버 오류]', err);
  res.status(status).json({
    message: status >= 500 ? '서버 내부 오류가 발생했습니다.' : err.message,
  });
};
