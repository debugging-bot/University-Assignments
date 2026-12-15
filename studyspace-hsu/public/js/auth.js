// 첫 화면: 로그인 / 회원가입 / 아이디 중복확인
const Auth = (() => {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const idHint = document.getElementById('id-hint');
  let checkedId = null; // 중복확인을 통과한 아이디

  function showTab(name) {
    loginForm.classList.toggle('hidden', name !== 'login');
    registerForm.classList.toggle('hidden', name !== 'register');
  }

  async function onLogin(e) {
    e.preventDefault();
    const fd = new FormData(loginForm);
    const btn = loginForm.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const data = await Api.post('/api/auth/login', { id_name: fd.get('id_name'), password: fd.get('password') });
      Api.setToken(data.token);
      Toast.success(`${data.user.username}님, 환영해요! 👋`);
      App.enter(data.user);
      loginForm.reset();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function onCheckId() {
    const idName = registerForm.id_name.value.trim();
    try {
      const data = await Api.get(`/api/auth/check-id?id_name=${encodeURIComponent(idName)}`);
      idHint.textContent = data.message;
      idHint.className = `hint ${data.available ? 'ok' : 'bad'}`;
      checkedId = data.available ? idName : null;
    } catch (err) {
      idHint.textContent = err.message;
      idHint.className = 'hint bad';
      checkedId = null;
    }
  }

  async function onRegister(e) {
    e.preventDefault();
    const fd = new FormData(registerForm);
    const idName = String(fd.get('id_name')).trim();
    if (checkedId !== idName) return Toast.error('아이디 중복확인을 먼저 해 주세요.');
    if (fd.get('password') !== fd.get('password2')) return Toast.error('비밀번호 확인이 일치하지 않습니다.');
    const btn = registerForm.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const data = await Api.post('/api/auth/register', {
        id_name: idName,
        password: fd.get('password'),
        username: fd.get('username'),
        student_no: fd.get('student_no'),
      });
      Api.setToken(data.token);
      Toast.success('가입 완료! 바로 예약을 시작해 보세요 🎉');
      App.enter(data.user);
      registerForm.reset();
      checkedId = null;
    } catch (err) {
      Toast.error(err.message);
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    Seg.bind(document.querySelector('.auth-card .seg'), (btn) => showTab(btn.dataset.authTab));
    loginForm.addEventListener('submit', onLogin);
    registerForm.addEventListener('submit', onRegister);
    document.getElementById('check-id-btn').addEventListener('click', onCheckId);
    registerForm.id_name.addEventListener('input', () => {
      checkedId = null;
      idHint.textContent = '영문·숫자·_ 4~20자';
      idHint.className = 'hint';
    });
    // 체험용 계정 버튼 → 자동 입력
    document.querySelectorAll('[data-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const demo = btn.dataset.demo;
        loginForm.id_name.value = demo;
        loginForm.password.value = demo === 'admin' ? 'admin1234' : 'student1234';
        loginForm.requestSubmit();
      });
    });
  }

  return { init };
})();
