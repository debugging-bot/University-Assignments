// 혼잡도 대시보드: 요약 카드 + Canvas 히트맵 + Canvas 막대그래프 (외부 차트 라이브러리 없이 직접 그림)
const Dashboard = (() => {
  const cardsEl = document.getElementById('stat-cards');
  const recoEl = document.getElementById('reco');
  const heatCanvas = document.getElementById('heatmap-canvas');
  const barCanvas = document.getElementById('bar-canvas');
  const heatTip = document.getElementById('heat-tip');
  const ROW_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 ~ 일

  let data = null;
  let heatGeom = null;

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function setupCanvas(canvas, height) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h: height };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ---------- 요약 카드 ----------
  function renderCards(s) {
    const cards = [
      { icon: '📅', label: '오늘 예약', value: s.today_count, unit: '건' },
      { icon: '🔴', label: '지금 사용 중인 방', value: s.busy_now, unit: ` / ${s.total_rooms}` },
      { icon: '🏆', label: '가장 인기 있는 방', text: s.popular_room },
      { icon: '🌙', label: '가장 한산한 시간', text: s.quiet_time },
    ];
    cardsEl.innerHTML = cards.map((c) => `
      <div class="stat-card glass">
        <span class="s-icon">${c.icon}</span>
        <span class="s-label">${c.label}</span>
        ${c.text !== undefined
          ? `<span class="s-value text">${U.escapeHtml(c.text)}</span>`
          : `<span class="s-value"><span data-count="${c.value}">0</span><small class="muted">${c.unit}</small></span>`}
      </div>`).join('');
    cardsEl.querySelectorAll('[data-count]').forEach((el) => Fx.countUp(el, Number(el.dataset.count)));
    recoEl.innerHTML = `<span class="r-icon">💡</span><span>${U.escapeHtml(s.recommendation)}</span>`;
  }

  // ---------- 히트맵 ----------
  function drawHeatmap(progress = 1) {
    const hm = data.heatmap;
    const labelW = 30;
    const topH = 22;
    const cellH = 30;
    const { ctx, w, h } = setupCanvas(heatCanvas, topH + cellH * 7 + 6);
    const cols = hm.hours.length;
    const cellW = (w - labelW) / cols;
    const [r, g, b] = hexToRgb(U.cssVar('--accent'));
    const muted = U.cssVar('--muted');
    ctx.clearRect(0, 0, w, h);
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = muted;
    ctx.textAlign = 'center';
    hm.hours.forEach((hr, i) => {
      if (i % 2 === 0) ctx.fillText(`${hr}시`, labelW + cellW * i + cellW / 2, 14);
    });
    ctx.textAlign = 'right';
    ROW_ORDER.forEach((day, row) => {
      ctx.fillStyle = day === 0 ? '#ef4444' : day === 6 ? '#3b82f6' : muted;
      ctx.fillText(hm.days[day], labelW - 8, topH + row * cellH + cellH / 2 + 4);
      for (let c = 0; c < cols; c++) {
        const v = hm.counts[day][c];
        const appear = Math.max(0, Math.min(1, progress * 1.8 - (c / cols) * 0.8));
        const alpha = (0.07 + 0.93 * (v / hm.max)) * appear;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        roundRect(ctx, labelW + c * cellW + 2, topH + row * cellH + 2, cellW - 4, cellH - 4, 6);
        ctx.fill();
      }
    });
    heatGeom = { labelW, topH, cellW, cellH, cols };
  }

  function onHeatMove(e) {
    if (!heatGeom || !data) return;
    const rect = heatCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const c = Math.floor((x - heatGeom.labelW) / heatGeom.cellW);
    const row = Math.floor((y - heatGeom.topH) / heatGeom.cellH);
    if (c < 0 || c >= heatGeom.cols || row < 0 || row > 6) { heatTip.classList.remove('show'); return; }
    const day = ROW_ORDER[row];
    const hm = data.heatmap;
    heatTip.textContent = `${hm.days[day]}요일 ${hm.hours[c]}시 · 예약 ${hm.counts[day][c]}시간`;
    heatTip.style.left = `${heatGeom.labelW + c * heatGeom.cellW + heatGeom.cellW / 2}px`;
    heatTip.style.top = `${heatGeom.topH + row * heatGeom.cellH}px`;
    heatTip.classList.add('show');
  }

  // ---------- 막대그래프 ----------
  function drawBars(progress = 1) {
    const rooms = data.rooms;
    const rowH = 28;
    const labelW = 92;
    const { ctx, w, h } = setupCanvas(barCanvas, rooms.length * rowH + 8);
    const max = Math.max(10, ...rooms.map((r) => r.rate));
    const barMax = w - labelW - 54;
    const accent = U.cssVar('--accent');
    const accent2 = U.cssVar('--accent-2');
    const text = U.cssVar('--text');
    const line = U.cssVar('--line');
    ctx.clearRect(0, 0, w, h);
    ctx.font = '600 12px system-ui, sans-serif';
    rooms.forEach((r, i) => {
      const y = i * rowH + 4;
      const p = Math.max(0, Math.min(1, progress * 1.6 - i * 0.05));
      const eased = 1 - Math.pow(1 - p, 3);
      ctx.fillStyle = text;
      ctx.textAlign = 'left';
      ctx.fillText(r.name, 0, y + 15);
      ctx.fillStyle = line;
      roundRect(ctx, labelW, y + 4, barMax, 14, 7);
      ctx.fill();
      const bw = Math.max(4, (r.rate / max) * barMax * eased);
      const grad = ctx.createLinearGradient(labelW, 0, labelW + bw, 0);
      grad.addColorStop(0, accent);
      grad.addColorStop(1, accent2);
      ctx.fillStyle = grad;
      roundRect(ctx, labelW, y + 4, bw, 14, 7);
      ctx.fill();
      ctx.fillStyle = text;
      ctx.fillText(`${(r.rate * eased).toFixed(1)}%`, labelW + bw + 8, y + 15);
    });
  }

  function animate() {
    const start = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - start) / 1100);
      drawHeatmap(p);
      drawBars(p);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function load() {
    try {
      const [summary, heatmap, rooms] = await Promise.all([
        Api.get('/api/stats/summary'), Api.get('/api/stats/heatmap'), Api.get('/api/stats/rooms'),
      ]);
      data = { summary, heatmap, rooms };
      renderCards(summary);
      animate();
    } catch (err) {
      if (err.status !== 401) Toast.error(err.message);
    }
  }

  function redraw() {
    if (!data || document.getElementById('page-dashboard').classList.contains('hidden')) return;
    drawHeatmap();
    drawBars();
  }

  function init() {
    heatCanvas.addEventListener('mousemove', onHeatMove);
    heatCanvas.addEventListener('mouseleave', () => heatTip.classList.remove('show'));
    window.addEventListener('theme:change', redraw);
    let t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(redraw, 150); });
  }

  return { init, load };
})();
