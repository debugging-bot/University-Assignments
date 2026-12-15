// 공통 도우미 함수
const U = (() => {
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const EQUIP = {
    whiteboard: { icon: '🖊️', label: '화이트보드' },
    monitor: { icon: '🖥️', label: '모니터' },
    projector: { icon: '📽️', label: '빔프로젝터' },
  };
  const OPEN = 9 * 60;
  const CLOSE = 22 * 60;
  const SLOT = 30;
  const BOOK_DAYS = 14; // 오늘 포함 2주 (서버 time.js와 같은 값)

  function dateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function parseDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(str, n) {
    const d = parseDate(str);
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }
  const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const toHM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

  // 'YYYY-MM-DD' → '12월 9일 (수)'
  function fmtDate(str) {
    const d = parseDate(str);
    return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`;
  }
  // 분 → '1시간 30분'
  function fmtDur(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ') || '0분';
  }
  // 예약 시작까지 남은 분
  function minutesUntil(date, hm) {
    const d = parseDate(date);
    d.setMinutes(toMin(hm));
    return Math.floor((d - new Date()) / 60000);
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function svg(tag, attrs = {}, parent) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (parent) parent.appendChild(el);
    return el;
  }
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  return {
    pad, DAYS, EQUIP, OPEN, CLOSE, SLOT, BOOK_DAYS,
    dateStr, parseDate, addDays, toMin, toHM, nowMin, fmtDate, fmtDur, minutesUntil, escapeHtml, svg, cssVar,
  };
})();
