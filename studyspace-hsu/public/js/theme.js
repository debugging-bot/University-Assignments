// 다크 / 라이트 모드 (선택값은 localStorage에 저장 → 다음 방문에도 유지)
const Theme = (() => {
  const KEY = 'ss_theme';
  const root = document.documentElement;

  function set(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch (e) { /* 무시 */ }
    window.dispatchEvent(new CustomEvent('theme:change', { detail: theme }));
  }
  function toggle() {
    set(root.dataset.theme === 'dark' ? 'light' : 'dark');
  }
  function init() {
    document.getElementById('theme-toggle').addEventListener('click', toggle);
  }
  return { init, toggle, get: () => root.dataset.theme };
})();
