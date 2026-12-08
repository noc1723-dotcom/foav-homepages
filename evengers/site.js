// 첫 화면 사진 위에서는 메뉴를 투명하게, 내리면 흰 바탕으로 바꿉니다.
(() => {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const set = () => nav.classList.toggle('is-solid', window.scrollY > 40);
  set();
  window.addEventListener('scroll', set, { passive: true });
})();

// 축제 카드 사진을 3초마다 다음 현장 사진으로 바꿉니다.
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('[data-slides]').forEach((box) => {
    const imgs = box.querySelectorAll('img');
    if (imgs.length < 2) return;
    let i = 0;
    setInterval(() => {
      const cur = imgs[i];
      i = (i + 1) % imgs.length;
      const next = imgs[i];
      imgs.forEach((im) => { if (im !== cur) im.classList.remove('is-prev'); });
      next.classList.remove('is-on');
      void next.offsetWidth; // 다음 사진을 투명한 상태에서 다시 시작
      cur.classList.remove('is-on');
      cur.classList.add('is-prev'); // 앞 사진은 그대로 깔아 두고
      next.classList.add('is-on');  // 그 위로 다음 사진이 서서히 나타납니다
    }, +box.dataset.interval || 3000);
  });
})();

// 숫자가 화면에 보이면 0부터 올라갑니다.
(() => {
  const els = document.querySelectorAll('[data-count]');
  if (!els.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const fmt = (n) => n.toLocaleString('ko-KR');
  const run = (el) => {
    const t0 = performance.now(), dur = 1800, end = +el.dataset.count;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(end * e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); run(en.target); } });
  }, { threshold: 0.6 });
  els.forEach((el) => { el.textContent = '0'; io.observe(el); });
})();

// 방문 기록: 문의하기와 같은 구글 Apps Script 주소로 '페이지를 열었다'만 알립니다.
// 이름·IP는 보내지 않고, 이 기기에만 저장되는 임의의 번호로 같은 방문자를 셉니다.
(() => {
  const form = document.getElementById('ask-form');
  const endpoint = form && form.dataset.endpoint;
  if (!endpoint || !navigator.sendBeacon) return;
  if (/^(localhost|127\.|$)/.test(location.hostname) || location.protocol === 'file:') return;
  let vid = '';
  try {
    vid = localStorage.getItem('ev_vid') || '';
    if (!vid) { vid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('ev_vid', vid); }
  } catch (e) { /* 저장 막힌 브라우저 */ }
  let ref = '직접 방문';
  try {
    const r = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, '');
    if (r && r !== location.hostname.replace(/^www\./, '')) {
      ref = /naver/.test(r) ? '네이버' : /google/.test(r) ? '구글' : /daum|kakao/.test(r) ? '다음·카카오' : /instagram|facebook/.test(r) ? 'SNS' : r;
    }
  } catch (e) { /* 그대로 직접 방문 */ }
  const w = Math.min(screen.width, innerWidth);
  const dev = w < 640 ? '휴대폰' : w < 1024 ? '태블릿' : '컴퓨터';
  const data = new URLSearchParams({ t: 'pv', path: location.pathname || '/', ref, dev, vid });
  navigator.sendBeacon(endpoint, data);
})();
