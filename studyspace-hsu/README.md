# 🏫 StudySpace HSU — 인터랙티브 스터디룸 예약 웹 서비스

> **Developed by 이승직** · 2026-2 Web Programming Project

층별 **평면도(SVG)** 에서 스터디룸의 실시간 사용 현황을 한눈에 보고, **타임라인을 드래그**해서 바로 예약하는 풀스택 웹 애플리케이션입니다.
요일·시간대별 **혼잡도 대시보드(Canvas)** 로 덜 붐비는 시간도 추천합니다.

한성대학교 학생을 대상으로 한 서비스이며, 스터디룸의 이름·개수·위치와 평면도는 실제 학교 공간이 아니라 시연을 위해 **가상으로 구성**했습니다.

---

## 🛠️ 기술 스택

| 구분 | 사용 기술 |
| :--- | :--- |
| Frontend | HTML5, CSS3 (CSS 변수·Grid·Flex·애니메이션), **Vanilla JavaScript** (프레임워크 없음) |
| 시각화 | 인라인 **SVG** 평면도, **HTML5 Canvas** 히트맵·막대그래프 (외부 차트 라이브러리 없음) |
| Backend | **Node.js + Express** (REST API) |
| Database | **SQLite** (`better-sqlite3`, 파일: `data/studyroom.db`) |
| 인증 | 비밀번호 `scrypt` 해시(+salt), **JWT(HS256)** 토큰 — Node.js 내장 `crypto` 모듈로 구현 |
| 저장소 | `localStorage` — 로그인 토큰, 다크/라이트 테마 유지 |

---

## 🚀 실행 방법

> **실행 환경:** Node.js **22 이상** (개발·테스트: Windows 11, Node.js 24) — DB 패키지 `better-sqlite3` v13이 Node 22 이상을 요구합니다. Windows·macOS·Linux용 실행 파일이 패키지에 포함되어 있어 별도 빌드 도구 없이 `npm install`만 하면 됩니다.

```bash
npm install
npm start
```

브라우저에서 👉 **http://localhost:3000**

- 처음 실행하면 `data/studyroom.db`가 자동으로 만들어지고 **샘플 데이터**(관리자·학생 계정, 가상의 스터디룸 14개, 최근 3주 + 다음 2주 예약)가 들어갑니다.
- 서버를 켤 때마다 샘플 예약을 **켠 날 기준으로 보충**합니다. 이미 있는 예약은 하나도 지우지 않고, 방·날짜마다 정해진 목표 예약 시간(3~8시간 × 주말·거리 비율)보다 비어 있을 때만 빈 시간에 추가합니다. 그래서 날짜가 다가올수록 다른 학생들이 예약을 더 채워 넣는 것처럼 보이고, 같은 날짜의 기존 예약은 언제 봐도 그대로입니다. **직접 가입한 계정과 그 예약은 절대 지워지지 않으며** 새 샘플 예약은 그 시간을 피해서 들어갑니다.
- 샘플 예약은 실제처럼 **평일 오후에 많고 주말은 한산하며, 날짜가 가까울수록 많고 멀수록 적게** 만들어집니다. 그래서 2주 뒤 주말처럼 먼 날짜는 예약이 거의 없거나 비어 있을 수 있습니다. (정상 동작)
- 샘플 데이터를 처음 상태로 되돌리려면 서버를 끄고 `data` 폴더를 삭제한 뒤 다시 `npm start` 하세요.

### 체험용 계정
| 역할 | 아이디 | 비밀번호 |
| :--- | :--- | :--- |
| 학생 (이승직) | `student` | `student1234` |
| 관리자 | `admin` | `admin1234` |

첫 화면의 **체험용 계정 버튼**을 누르면 바로 로그인됩니다.

---

## ✨ 주요 기능

### 1. 실시간 평면도 (메인)
- 1층 / 2층 / 3층 탭 전환 (슬라이드 애니메이션)
- 방마다 **비어있음(초록) / 30분 내 시작(주황) / 사용 중(빨강)** 색상과 남은 시간 표시, 사용 중인 방은 맥박 효과
- 마우스를 올리면 방이 떠오르고 정보 툴팁(상태, 인원, 설비, 다음 예약) 표시
- 인원·설비(화이트보드/모니터/빔프로젝터) 필터 → 조건에 안 맞는 방은 흐리게
- 30초마다 자동 갱신

### 2. 드래그 타임라인 예약
- 오늘부터 2주(14일) 중 날짜 선택 → 09:00~22:00, 30분 단위 시간표
- 마우스/터치로 **드래그**하거나, 시작 칸 → 끝 칸을 **차례로 클릭**해서 시간 선택 (최대 2시간), 이미 예약된 칸은 빗금 처리
- 예약된 시간과 겹치거나 2시간을 넘기면 **흔들림 애니메이션 + 경고**
- 예약 완료 시 체크 애니메이션, 축하 효과, 예약 티켓 카드

### 3. 조건으로 빈 방 찾기 (호텔 검색처럼)
- 날짜·시작 시간·이용 시간(30분~2시간)·인원·층·설비를 고르면 **전 층에서 그 시간에 바로 예약 가능한 방**을 카드로 보여줌
- 카드마다 **미니 평면도**로 방 위치 표시, 인원에 가장 딱 맞는 방에 "👍 인원에 딱 맞아요" 배지
- 그 시간이 꽉 찬 방은 **"조금만 시간을 바꾸면 가능한 방"** 으로 가장 가까운 가능 시간을 추천
- 이 날 내가 더 예약할 수 있는 시간이 부족하면 미리 경고 (1인 하루 2시간)
- "이 방 예약하기" → 예약 패널이 해당 날짜·시간이 선택된 상태로 열림

### 4. 예약 규칙 (서버에서 최종 검사)
| 규칙 | 내용 |
| :--- | :--- |
| 중복 금지 | 같은 방·같은 날짜에 시간이 겹치는 예약 불가 (`409`) |
| 독점 방지 | 1인 하루 최대 2시간 |
| 예약 기간 | 오늘부터 2주(14일) 이내, 지난 시간 불가, 운영 시간 09:00~22:00, 30분 단위 |
| 인원 | 사용 인원 ≤ 방 수용 인원 |
| 변경·취소 | 시작 1시간 전까지만 (관리자는 언제든 가능) |

### 5. 내 예약
- 다가오는 예약 / 지난 예약 탭, D-day·"N시간 후 시작"·"이용 중" 카운트다운
- 시간 변경(타임라인에서 다시 선택), 예약 취소(확인 모달)

### 6. 혼잡도 대시보드
- 요약 카드: 오늘 예약 수, 지금 사용 중인 방, 인기 방, 가장 한산한 시간
- **요일 × 시간대 히트맵** (Canvas, 마우스 올리면 값 표시)
- **방별 이용률 막대그래프** (Canvas, 자라나는 애니메이션)
- "오늘 N시대가 가장 한산해요" 추천

### 7. 관리자 (운영자 관점)
- **실시간 사용자 확인**: 관리자로 로그인하면 평면도의 사용 중인 방에 *지금 쓰는 사람 이름*이 보이고, 마우스를 올리면 다음 예약자까지 표시 (학생에게는 공개하지 않음)
- **스터디룸 관리**: 추가·수정·삭제 (이름, 층, 인원, 설비, 운영 여부, **평면도 좌표 + 미리보기**) — 실제 학교 공간 정보만 넣으면 바로 운영 가능
  - '운영 중지'는 기록을 남긴 채 평면도에서만 숨기고, '삭제'는 예약까지 함께 삭제
- **전체 예약 조회**: 날짜·방 필터, 예약자 이름·아이디 확인
- **사유를 남기는 강제 취소**: 시설 점검·학교 공식 행사 등 사유 필수 입력(자주 쓰는 사유 버튼 제공) → 예약자는 로그인할 때 알림 + '내 예약'에서 사유 확인, 관리자는 **강제 취소 기록**에서 학생 확인 여부까지 확인
- **회원 관리**: 회원 검색, 회원별 예약 수(예정/전체), 권한 변경(학생 ↔ 관리자)
  - 내 계정 권한은 직접 바꿀 수 없고, 관리자는 최소 1명 유지 (관리자 잠금 방지)
- 모든 관리자 기능은 서버에서도 권한을 검사 (학생이 호출하면 `403`)

### 8. 공통
- 다크 / 라이트 모드 (localStorage 저장), 유리 질감(glassmorphism) 디자인
- 반응형: 모바일에서는 예약 패널이 하단 시트로 열림
- Toast 알림, 새로고침해도 로그인 유지

---

## 🗄️ 데이터베이스

```text
users (1) ───< reservations >─── (1) rooms
users (1) ───< cancel_logs   (강제 취소 사유·확인 여부)
```

| 테이블 | 주요 컬럼 |
| :--- | :--- |
| `users` | id, id_name(UNIQUE), password_hash, username, student_no, role(student/admin), created_at |
| `rooms` | id, name(UNIQUE), floor, capacity, equipment, map_x, map_y, map_w, map_h, is_active, created_at |
| `reservations` | id, user_id(FK), room_id(FK), date, start_time, end_time, people, purpose, created_at, updated_at |
| `cancel_logs` | id, user_id(FK), room_name, date, start_time, end_time, reason, canceled_by(FK), seen, created_at — 관리자 강제 취소 기록 |

- 외래키 `ON DELETE CASCADE` (방·사용자 삭제 시 예약도 삭제), `CHECK (start_time < end_time)`
- 인덱스: `(room_id, date)`, `(user_id, date)` — 중복 검사·하루 이용 시간 계산용
- 시간 겹침 조건: `기존.start_time < 새.end_time AND 새.start_time < 기존.end_time`

---

## 🔌 API

| Method | URL | 설명 |
| :--- | :--- | :--- |
| POST | `/api/auth/register` | 회원가입 (토큰 발급) |
| POST | `/api/auth/login` | 로그인 (토큰 발급) |
| GET | `/api/auth/me` | 내 정보 |
| GET | `/api/auth/check-id?id_name=` | 아이디 중복 확인 |
| GET | `/api/rooms?floor=` | 층별 방 목록 + 현재 상태 |
| GET | `/api/rooms/available?date=&start=&duration=&people=&floor=&equipment=` | 조건으로 빈 방 찾기 (+가까운 시간 추천) |
| GET | `/api/rooms/:id` | 방 상세 |
| GET | `/api/rooms/:id/reservations?date=` | 방·날짜별 예약된 시간대 |
| POST / PUT / DELETE | `/api/rooms`, `/api/rooms/:id` | 방 추가 / 수정 / 삭제 (관리자) |
| GET | `/api/reservations/me` | 내 예약 목록 |
| POST | `/api/reservations` | 예약 생성 |
| PUT | `/api/reservations/:id` | 예약 변경 |
| DELETE | `/api/reservations/:id` | 예약 취소 |
| GET / POST | `/api/reservations/notices` · `/notices/seen` | 관리자 강제 취소 안내 조회 / 확인 처리 |
| GET | `/api/stats/heatmap` · `/rooms` · `/summary` | 혼잡도 통계 |
| GET | `/api/admin/rooms` · `/api/admin/reservations` | 관리자 조회 |
| POST | `/api/admin/reservations/:id/cancel` | 사유를 남기는 강제 취소 |
| GET | `/api/admin/cancel-logs` | 강제 취소 기록 |
| GET | `/api/admin/users` | 회원 목록 + 예약 수 |
| PUT | `/api/admin/users/:id/role` | 권한 변경 |

---

## 📁 프로젝트 구조

```text
studyspace-hsu/
├── server.js                    # 서버 진입점 (npm start)
├── package.json · package-lock.json
├── README.md
├── report.pdf                   # 결과 보고서
├── studyroom-spec.md            # 요구사항 명세서 (AI에게 준 원본 프롬프트)
├── src/
│   ├── db/        index.js (연결) · init.js (테이블) · seed.js (샘플 데이터)
│   ├── utils/     time.js (시간 계산) · security.js (해시·JWT) · AppError.js
│   ├── services/  reservationRules.js (예약 규칙) · roomStatus.js (현재 상태 계산)
│   ├── middlewares/ auth.js (로그인·관리자 확인) · errorHandler.js
│   └── routes/    auth · rooms · reservations · stats · admin
└── public/
    ├── index.html
    ├── css/       style.css · map.css · booking.css · pages.css
    └── js/        util · api · ui · theme · auth · map · booking · search · my · dashboard · admin · app
```

---

## 📝 명세서 대비 변경 사항
- 인증: 명세서의 `bcryptjs` + `jsonwebtoken` 패키지 대신 **Node.js 내장 `crypto`** 로 같은 방식(느린 단방향 해시 + JWT 서명)을 구현했습니다. 외부 패키지를 줄여 Windows 환경에서 설치 오류 가능성을 낮추기 위함입니다.
- 추가 기능: 구현 후 사용 흐름을 점검하면서, 원하는 조건을 먼저 정하고 방을 고르는 사용자도 있다는 점을 반영해 **'조건으로 빈 방 찾기'** 페이지를 추가했습니다.
- 혼잡도 대시보드: 명세서에서는 학생과 관리자의 통계 화면을 나누려 했으나, 같은 통계를 모두에게 보여주는 것이 더 유용하다고 판단해 학생·관리자가 같은 대시보드를 봅니다. 관리자 전용 기능은 '관리자' 탭(스터디룸 관리, 전체 예약 조회·강제 취소)에 모았습니다.
- 샘플 데이터: 혼잡도 통계가 의미 있게 보이도록 가상의 학생 계정 35개와 예약을 자동 생성합니다. (스터디룸과 계정 모두 실제 학교 정보 아님)
