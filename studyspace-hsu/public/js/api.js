// fetch() 래퍼 + 로그인 토큰 관리
const Api = (() => {
  const TOKEN_KEY = 'ss_token';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }
  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) { /* 저장소를 못 쓰는 환경이면 무시 */ }
  }

  async function request(method, url, body) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error('서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해 주세요.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* 본문 없음 */ }

    if (!res.ok) {
      const err = new Error((data && data.message) || '요청을 처리하지 못했습니다.');
      err.status = res.status;
      // 토큰 만료 → 로그인 화면으로
      if (res.status === 401 && !url.startsWith('/api/auth/login')) {
        setToken(null);
        window.dispatchEvent(new Event('auth:expired'));
      }
      throw err;
    }
    return data;
  }

  return {
    getToken,
    setToken,
    get: (url) => request('GET', url),
    post: (url, body) => request('POST', url, body ?? {}),
    put: (url, body) => request('PUT', url, body ?? {}),
    del: (url) => request('DELETE', url),
  };
})();
