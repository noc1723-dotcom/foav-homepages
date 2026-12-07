document.documentElement.classList.add('js');

/* 맨 위 메뉴: 파란 화면을 지나면 흰 바탕으로 */
(() => {
  const nav = document.getElementById('nav');
  if (!nav) return;
  const set = () => nav.classList.toggle('is-solid', scrollY > 40);
  set();
  addEventListener('scroll', set, { passive: true });
})();

/* 스크롤하면 부드럽게 나타나기 */
(() => {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -10% 0px' });
  items.forEach((el) => io.observe(el));
})();

/* 숫자가 0부터 올라가기 */
(() => {
  const nums = document.querySelectorAll('.count');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const fmt = (n) => n.toLocaleString('ko-KR');
  const run = (el) => {
    const to = Number(el.dataset.to), t0 = performance.now(), d = 1400;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(to * e));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
  }, { threshold: 0.6 });
  nums.forEach((el) => io.observe(el));
})();

/* 걸음 전환 체험 */
(() => {
  const card = document.querySelector('[data-convert]');
  if (!card) return;
  const ready = card.querySelector('[data-ready]'), given = card.querySelector('[data-given]'), btn = card.querySelector('[data-go]');
  const num = (el) => Number(el.textContent.replace(/,/g, ''));
  const fmt = (n) => n.toLocaleString('ko-KR');
  btn.addEventListener('click', () => {
    const r = num(ready), g = num(given);
    if (!r) return;
    btn.disabled = true;
    const t0 = performance.now(), d = 900;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3), moved = Math.round(r * e);
      ready.textContent = fmt(r - moved); given.textContent = fmt(g + moved);
      if (p < 1) requestAnimationFrame(tick);
      else { given.classList.remove('is-bump'); void given.offsetWidth; given.classList.add('is-bump'); btn.textContent = '전환 완료'; }
    };
    requestAnimationFrame(tick);
  });
})();

/* 맨 위 파란 바탕: 깃발이 펄럭이듯 접힌 비단 물결 */
(() => {
  const cv = document.querySelector('.hero__silk');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const low = document.createElement('canvas'), lc = low.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const deep = [8, 36, 92], mid = [27, 78, 158], lift = [92, 146, 214], shine = [196, 222, 248];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  let W = 0, H = 0, img = null, run = true, t0 = performance.now();
  const size = () => {
    const r = cv.getBoundingClientRect();
    cv.width = Math.round(r.width); cv.height = Math.round(r.height);
    W = Math.max(60, Math.round(r.width / 6)); H = Math.max(40, Math.round(r.height / 6));
    low.width = W; low.height = H; img = lc.createImageData(W, H);
  };
  const draw = (now) => {
    const t = (now - t0) / 1000, d = img.data;
    for (let y = 0; y < H; y++) {
      const v = y / H;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        /* 깃대는 왼쪽, 오른쪽으로 갈수록 크게 펄럭임 */
        const reach = 0.45 + 0.55 * u;
        const bend = Math.sin(v * 2.2 + t * 0.5) * 0.6 * reach;
        const p1 = u * 6.28 + v * 1.6 + bend - t * 0.8;
        const light = Math.cos(p1) * reach;
        const k = 0.5 + 0.5 * light;
        let c = k < 0.5 ? mix(deep, mid, k * 2) : mix(mid, lift, (k - 0.5) * 2);
        const glint = Math.pow(Math.max(0, light), 6) * 0.55;
        c = mix(c, shine, glint);
        const shade = (1 - 0.28 * v * v) * (1 - 0.3 * Math.max(0, 1 - v * 7));
        const i = (y * W + x) * 4;
        d[i] = c[0] * shade; d[i + 1] = c[1] * shade; d[i + 2] = c[2] * shade; d[i + 3] = 255;
      }
    }
    lc.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(low, 0, 0, cv.width, cv.height);
  };
  const loop = (now) => { if (!run) return; draw(now); requestAnimationFrame(loop); };
  size();
  addEventListener('resize', () => { size(); if (still) draw(performance.now() + 4000); });
  if (still) { draw(t0 + 4000); return; }
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting && !document.hidden; if (run && !was) requestAnimationFrame(loop); }).observe(cv);
  document.addEventListener('visibilitychange', () => { const was = run; run = !document.hidden; if (run && !was) requestAnimationFrame(loop); });
  requestAnimationFrame(loop);
})();

/* 캠페인 문의: 맨 아래 기업 안내로 내려가서 메일 버튼 반짝 */
(() => {
  const mail = document.querySelector('.foot__mail');
  if (!mail) return;
  const flash = () => { mail.classList.remove('is-flash'); void mail.offsetWidth; mail.classList.add('is-flash'); };
  document.querySelectorAll('a[href="#inquiry"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: document.documentElement.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    history.replaceState(null, '', '#inquiry');
    setTimeout(flash, 900);
    setTimeout(() => mail.focus({ preventScroll: true }), 900);
  }));
  if (location.hash === '#inquiry') setTimeout(flash, 500);
})();
