// 상태 코드를 함께 담는 에러 (규칙 위반 등 예상된 에러)
class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = AppError;
