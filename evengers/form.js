// 문의하기 폼: data-endpoint(구글 Apps Script 웹앱 주소)로 보냅니다.
// 주소가 비어 있으면 보내지 않고 전화·메일을 안내합니다.
(() => {
  const form = document.getElementById('ask-form');
  if (!form) return;
  const status = form.querySelector('.form__status');
  const button = form.querySelector('button[type="submit"]');

  const say = (text, state) => {
    status.textContent = text;
    if (state) status.dataset.state = state; else delete status.dataset.state;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let firstBad = null;
    for (const el of form.querySelectorAll('[required]')) {
      const bad = el.type === 'checkbox' ? !el.checked : !el.value.trim() || (el.type === 'email' && !el.checkValidity());
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad && !firstBad) firstBad = el;
    }
    if (firstBad) {
      say(firstBad.type === 'checkbox' ? '개인정보 수집과 이용에 동의해 주세요.' : '빈칸이나 이메일 형식을 확인해 주세요.', 'error');
      firstBad.focus();
      return;
    }

    const endpoint = form.dataset.endpoint;
    if (!endpoint) {
      say('지금은 온라인 문의를 준비 중입니다. 010 5904 4723 또는 foav20@naver.com 으로 연락해 주세요.', 'error');
      return;
    }

    const data = new URLSearchParams(new FormData(form));
    data.set('site', location.hostname || 'esgconnect.co.kr');
    button.disabled = true;
    say('보내는 중입니다.');
    try {
      const res = await fetch(endpoint, { method: 'POST', body: data });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'fail');
      form.reset();
      say('문의가 접수되었습니다. 확인 후 연락드리겠습니다.');
    } catch (err) {
      say('보내지 못했습니다. 잠시 뒤 다시 시도하시거나 010 5904 4723 으로 연락해 주세요.', 'error');
    } finally {
      button.disabled = false;
    }
  });
})();
