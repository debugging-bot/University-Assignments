# 인터랙티브 스터디룸 예약 웹 서비스 (StudySpace HSU)

너는 풀스택 웹 개발 에이전트야. 아래 명시된 사양과 요구사항을 바탕으로 **인터랙티브 평면도 기반 스터디룸 예약 웹 서비스**의 기능, 데이터베이스 스키마, API, UI/UX 구조를 설계 안을 제시해 줘. 검토 후에 코드 작성 작업을 할 예정이야.

---

## 0. 프로젝트 필수 조건 (반드시 지킬 것)

- 첫 화면(로그인 전 랜딩/로그인 화면 포함)에 **개발자 이름 "이승직"** 이 보여야 함. (예: 헤더 또는 푸터에 `Developed by 이승직`)
- `package.json`에 반드시 다음 스크립트를 포함:
  ```json
  {
    "scripts": {
      "start": "node server.js"
    }
  }
  ```
- `npm install` → `npm start` 만으로 실행되어야 함. 서버 진입 파일은 프로젝트 루트의 `server.js`.
- 제출 zip에는 `node_modules` 폴더를 제외하므로, 필요한 패키지는 모두 `package.json`의 `dependencies`에 명시.
- 실행 환경: Windows 11, Node.js v24. **네이티브 빌드 실패 위험이 있는 패키지는 사용하지 말 것.** (DB는 이미 이 환경에서 동작이 확인된 `better-sqlite3` 사용)
- 최초 실행 시 DB 테이블과 **샘플 데이터(관리자 계정, 스터디룸, 예약 몇 건)** 가 자동으로 생성되어, 설치 직후 바로 시연 가능해야 함.

---

## 1. 프로젝트 개요 (Overview)

- **서비스명:** StudySpace HSU (가칭)
- **목적:** 학생이 학교 스터디룸의 현재 사용 현황을 **층별 평면도**에서 한눈에 확인하고, **타임라인을 드래그**하여 원하는 시간을 바로 예약할 수 있는 웹 서비스 제공.
- **해결하려는 문제:**
  - 어떤 방이 지금 비어 있는지 직접 가보기 전에는 알 수 없음.
  - 같은 방·같은 시간 중복 예약, 한 사람의 장시간 독점.
  - 어느 요일·시간대가 붐비는지 알 수 없어 일정 잡기가 어려움.
- **핵심 가치:** 시각적으로 직관적인 예약 경험, 공정한 예약 규칙, 혼잡도 데이터 제공.
- **공간 데이터:** 실제 학교 정보가 아닌 **샘플 데이터**로 구성하고, 관리자가 방을 추가/수정/삭제할 수 있게 하여 실제 공간 정보만 입력하면 그대로 운영 가능한 구조로 만듦.

---

## 2. 권장 기술 스택 (Tech Stack)

*원하는 스택이 있다면 변경해 줘. 단, 0번 필수 조건은 유지.*

- **Frontend:** Vanilla JavaScript (ES6+), HTML5, CSS3 (프레임워크·빌드 도구 없이)
  - 평면도: 인라인 SVG
  - 혼잡도 차트: HTML5 Canvas (외부 차트 라이브러리 없이 직접 그리기)
  - 테마(다크/라이트) 설정: localStorage 저장
- **Backend:** Node.js (Express)
- **Database:** SQLite (`better-sqlite3`, 파일: `data/studyroom.db`)
- **Authentication:** 아이디/비밀번호 로그인, 비밀번호는 `bcryptjs`로 암호화, 로그인 유지는 JWT(`jsonwebtoken`)

---

## 3. 핵심 기능 요구사항 (Functional Requirements)

### A. 사용자 인증 & 회원가입 (Auth System)
1. **회원가입 (Sign Up):**
   - 아이디, 비밀번호, 이름, 학번 입력.
   - 비밀번호는 암호화(bcrypt)하여 DB 저장.
   - 아이디 중복 체크 기능.
2. **로그인 / 로그아웃 (Login / Logout):**
   - 아이디(DB에서는 `id_name`에 저장)와 비밀번호가 일치하면 로그인 성공.
   - 새로고침해도 로그인 상태 유지.
3. **권한 (Role):**
   - `student`: 예약 생성/조회/취소, 본인 예약만 수정·취소 가능.
   - `admin`: 스터디룸 관리, 전체 예약 조회 및 강제 취소, 통계 조회.
   - 샘플 관리자 계정 자동 생성 (예: `admin` / `admin1234`).

### B. 메인 화면 — 인터랙티브 층별 평면도 (Floor Map View)
1. **층 선택 탭:** 1층 / 2층 / 3층 전환 시 평면도가 부드럽게 전환(페이드/슬라이드).
2. **SVG 평면도:**
   - 각 스터디룸을 평면도 위의 방 도형으로 표시.
   - **실시간 상태 색상:** 비어있음(초록) / 사용 중(빨강) / 30분 이내 예약 시작(노랑).
   - 사용 중인 방에는 남은 시간 표시 (예: `35분 남음`).
   - 30초마다 자동으로 상태 갱신.
3. **마우스 인터랙션:**
   - 방에 마우스를 올리면 살짝 떠오르는 효과 + 정보 툴팁(방 이름, 수용 인원, 설비, 다음 예약 시간).
   - 방 클릭 시 화면 오른쪽(모바일은 하단)에서 예약 패널이 슬라이드로 열림.
4. **필터:** 인원 수(2/4/6/8인 이상), 설비(화이트보드, 모니터, 빔프로젝터)로 필터링 시 조건에 맞지 않는 방은 흐리게 표시.

### C. 예약 패널 — 드래그 타임라인 (Reservation Timeline)
1. **날짜 선택:** 오늘부터 2주(14일) 이내 날짜만 선택 가능.
2. **타임라인 그리드:**
   - 운영 시간 09:00 ~ 22:00, 30분 단위 칸.
   - 이미 예약된 시간은 빗금 패턴 + "예약됨" 표시로 선택 불가.
   - 지나간 시간은 회색 비활성화.
3. **드래그 선택:**
   - 마우스(모바일은 터치)로 드래그하면 예약 블록이 생기고 시작~종료 시간이 실시간 표시.
   - 예약된 칸과 겹치게 드래그하면 블록이 흔들리는 애니메이션 + 경고 메시지.
4. **예약 정보 입력:** 사용 인원(방 수용 인원 이하), 사용 목적(스터디/팀플/회의/기타) 입력 후 예약.
5. **예약 완료 연출:** 성공 시 체크 애니메이션 + 예약 확인 카드(방, 날짜, 시간, 예약 번호) 표시.

### D. 예약 규칙 (Business Rules) — 서버에서 반드시 검사
1. 같은 방·같은 날짜에 시간이 겹치는 예약 불가.
2. 한 사용자는 하루 최대 2시간(4칸)까지만 예약 가능.
3. 오늘부터 2주(14일) 이내 날짜만 예약 가능, 지난 시간 예약 불가.
4. 사용 인원은 방 수용 인원을 넘을 수 없음.
5. 시작 시간 1시간 전까지만 본인 예약 취소 가능 (관리자는 언제든 가능).
6. 규칙 위반 시 이유가 담긴 에러 메시지를 JSON으로 응답하고, 화면에 Toast로 표시.

### E. 내 예약 (My Reservations)
1. 다가오는 예약 / 지난 예약 탭으로 구분한 카드 목록.
2. 다가오는 예약은 D-day / "N시간 후 시작" 카운트다운 표시.
3. 예약 시간 변경(수정) 및 취소(확인 팝업 후 삭제).

### F. 혼잡도 대시보드 (Statistics Dashboard)
1. **요일 × 시간대 히트맵:** 최근 예약 데이터를 기준으로 색이 진할수록 붐비는 시간대. (Canvas로 그리기)
2. **방별 이용률 막대그래프:** Canvas로 그리고, 화면에 나타날 때 막대가 자라나는 애니메이션.
3. **요약 카드:** 오늘 예약 수, 현재 사용 중인 방 수, 가장 인기 있는 방, 가장 한산한 시간대.
4. 학생은 "덜 붐비는 시간 추천" 문구 확인, 관리자는 전체 통계 확인.

### G. 관리자 페이지 (Admin)
1. 스터디룸 추가/수정/삭제 (이름, 층, 수용 인원, 설비, 평면도 위치 좌표).
2. 전체 예약 목록 조회 (날짜·방 필터) 및 강제 취소.

---

## 4. 데이터베이스 스키마 설계 (Database Schema)

### `users` 테이블
- `id` (Auto-Increment INT, Primary Key)
- `id_name` (VARCHAR, Unique, Not Null) — 로그인 아이디
- `password_hash` (VARCHAR, Not Null)
- `username` (VARCHAR, Not Null) — 이름
- `student_no` (VARCHAR, Optional) — 학번
- `role` (VARCHAR, Not Null, Default `'student'`) — `'student'` 또는 `'admin'`
- `created_at` (TIMESTAMP, Default NOW())

### `rooms` 테이블
- `id` (Auto-Increment INT, Primary Key)
- `name` (VARCHAR, Not Null, Unique) — 예: `스터디룸 A`
- `floor` (INT, Not Null) — 층
- `capacity` (INT, Not Null) — 수용 인원
- `equipment` (VARCHAR, Optional) — 쉼표로 구분 (예: `whiteboard,monitor`)
- `map_x`, `map_y`, `map_w`, `map_h` (INT, Not Null) — 평면도 SVG 위 위치·크기
- `is_active` (INT, Default 1) — 운영 여부
- `created_at` (TIMESTAMP, Default NOW())

### `reservations` 테이블
- `id` (Auto-Increment INT, Primary Key)
- `user_id` (FK -> users.id, On Delete Cascade)
- `room_id` (FK -> rooms.id, On Delete Cascade)
- `date` (DATE, Not Null) — `YYYY-MM-DD`
- `start_time` (VARCHAR, Not Null) — `HH:MM`
- `end_time` (VARCHAR, Not Null) — `HH:MM`
- `people` (INT, Not Null) — 사용 인원
- `purpose` (VARCHAR, Not Null) — 사용 목적
- `created_at` (TIMESTAMP, Default NOW())
- `updated_at` (TIMESTAMP, Default NOW())
- *인덱스: `(room_id, date)`, `(user_id, date)` — 중복 검사와 하루 이용 시간 계산을 빠르게 하기 위함*
- *시간 겹침 검사 조건: 같은 `room_id`, 같은 `date`에서 `기존.start_time < 새.end_time AND 새.start_time < 기존.end_time` 인 예약이 있으면 거절*

---

## 5. API 엔드포인트 명세 (API Endpoints)

### 인증 (Auth)
- `POST /api/auth/register` : 회원가입
- `POST /api/auth/login` : 로그인 (토큰 발급)
- `GET /api/auth/me` : 현재 로그인된 사용자 정보 조회
- `GET /api/auth/check-id?id_name=xxx` : 아이디 중복 확인

### 스터디룸 (Rooms)
- `GET /api/rooms?floor=N` : 층별 스터디룸 목록 + 현재 상태(비어있음/사용 중/곧 시작)
- `GET /api/rooms/:id` : 스터디룸 상세 정보
- `POST /api/rooms` : 스터디룸 추가 (admin)
- `PUT /api/rooms/:id` : 스터디룸 수정 (admin)
- `DELETE /api/rooms/:id` : 스터디룸 삭제 (admin)

### 예약 (Reservations)
- `GET /api/rooms/:id/reservations?date=YYYY-MM-DD` : 특정 방·날짜의 예약된 시간대 (타임라인 표시용)
- `GET /api/reservations/me` : 내 예약 목록
- `POST /api/reservations` : 예약 생성 (3-D 규칙 검사)
- `PUT /api/reservations/:id` : 예약 수정 (본인, 규칙 재검사)
- `DELETE /api/reservations/:id` : 예약 취소 (본인 또는 admin)
- `GET /api/admin/reservations?date=&room_id=` : 전체 예약 조회 (admin)

### 통계 (Statistics)
- `GET /api/stats/heatmap` : 요일 × 시간대별 예약 수
- `GET /api/stats/rooms` : 방별 이용률
- `GET /api/stats/summary` : 오늘 예약 수, 사용 중인 방 수, 인기 방, 한산한 시간대

---

## 6. UI/UX 디자인 가이드라인

1. **첫인상이 "우와" 하는 디자인:** 유리 질감(glassmorphism) 카드, 부드러운 그라데이션 배경, 은은한 그림자.
2. **다크 / 라이트 모드:** 헤더의 토글 버튼으로 전환, 선택값은 localStorage에 저장해 다음 방문에도 유지.
3. **애니메이션:** 페이지·층 전환, 패널 슬라이드, 방 hover 떠오름, 차트 성장, 예약 성공 체크 애니메이션 등 모든 상호작용에 부드러운 전환 효과 (단, 과하지 않게 0.2~0.4초).
4. **반응형 디자인:** 모바일, 태블릿, 데스크톱 모두 대응. 모바일에서는 예약 패널이 하단 시트(Bottom Sheet)로 열림.
5. **직관적인 피드백:** 로그인, 예약 성공/실패, 취소 시 Toast 알림. 규칙 위반 시 이유를 구체적으로 안내.
6. **첫 화면 구성:** 서비스 로고·이름, 한 줄 소개, 개발자 이름(`Developed by 이승직`), 로그인/회원가입 버튼.

---

## 7. 프로젝트 구조 (권장)

```text
studyspace-hsu/
├── data/                  # SQLite DB 파일 (자동 생성)
├── public/                # 프론트엔드 정적 파일
│   ├── index.html
│   ├── css/
│   └── js/
├── src/                   # 백엔드
│   ├── db/                # DB 연결, 테이블 생성, 샘플 데이터
│   ├── middlewares/       # 인증, 관리자 권한, 에러 처리
│   ├── controllers/
│   └── routes/
├── package.json           # "start": "node server.js"
├── server.js
├── README.md              # 실행 방법, 기능 설명
└── studyroom-spec.md      # 본 요구사항 명세서
```

---

## 8. 요청할 결과물 (Output Deliverables)

위 사양을 기반으로 설계 안을 제시해 줘. 설계 안에는 다음을 포함해 줘.

1. 시스템 아키텍처 다이어그램
2. 데이터베이스 ERD 및 테이블 생성 SQL
3. API 요청/응답 예시 (JSON)
4. 화면 구성(와이어프레임 수준 설명)과 화면 간 이동 흐름
5. 예약 규칙 검사 로직 설명
