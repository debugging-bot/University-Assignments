// 앱 진입점: 로그인 상태 복원, 화면(페이지) 전환, 로그아웃
const App = (() => {
  const authView = document.getElementById('auth-view');
  const appView = document.getElementById('app-view');
  const nav = document.getElementById('main-nav');
  let user = null;
  let current = null;

  function showAuth() {
    user = null;
    MapView.setActive(false);
    MyView.setActive(false);
    Booking.close();
    appView.classList.add('hidden');
    authView.classList.remove('hidden');
  }

  function enter(u) {
    user = u;
    document.getElementById('user-name').innerHTML =
      `${U.escapeHtml(u.username)}${u.role === 'admin' ? ' <span class="role-badge">관리자</span>' : ''}`;
    document.getElementById('user-avatar').textContent = u.username.charAt(0);
    document.querySelectorAll('.admin-only').forEach((el) => el.classList.toggle('hidden', u.role !== 'admin'));
    authView.classList.add('hidden');
    appView.classList.remove('hidden');
    current = null;
    showPage('map');
    checkNotices();
  }

  // 관리자가 내 예약을 강제 취소했으면 로그인할 때 알려주기
  async function checkNotices() {
    try {
      const notices = await Api.get('/api/reservations/notices');
      const unseen = notices.filter((n) => !n.seen);
      setMyBadge(unseen.length > 0);
      if (unseen.length) {
        Toast.show(`📢 관리자에 의해 취소된 예약이 ${unseen.length}건 있어요. '내 예약'에서 사유를 확인하세요.`, 'error', 5000);
      }
    } catch (e) { /* 무시 */ }
  }
  function setMyBadge(on) {
    document.getElementById('my-badge').classList.toggle('hidden', !on);
  }

  function showPage(name) {
    if (name === 'admin' && (!user || user.role !== 'admin')) name = 'map';
    if (current === name) return;
    current = name;
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('hidden', p.id !== `page-${name}`));
    nav.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
    MapView.setActive(name === 'map');
    MyView.setActive(name === 'my');
    if (name === 'search') Search.activate();
    if (name === 'dashboard') Dashboard.load();
    if (name === 'admin') Admin.load();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function init() {
    Theme.init();
    Auth.init();
    MapView.init();
    Booking.init();
    MyView.init();
    Search.init();
    Dashboard.init();
    Admin.init();

    nav.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-btn');
      if (btn) showPage(btn.dataset.page);
    });
    document.getElementById('logout-btn').addEventListener('click', () => {
      Api.setToken(null);
      showAuth();
      Toast.info('로그아웃했어요.');
    });
    window.addEventListener('auth:expired', () => {
      if (user) Toast.error('로그인이 만료되었어요. 다시 로그인해 주세요.');
      showAuth();
    });

    // 새로고침해도 로그인 유지
    if (Api.getToken()) {
      try {
        const { user: me } = await Api.get('/api/auth/me');
        return enter(me);
      } catch (e) { /* 토큰 만료 → 로그인 화면 */ }
    }
    showAuth();
  }

  return { init, enter, showPage, setMyBadge };
})();

App.init();
