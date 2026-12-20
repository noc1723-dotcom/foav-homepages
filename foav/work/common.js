/* 포아브 협업 — 작업일지 공용 도구 (작업자 화면·관리자 화면이 같이 씀) */
(function () {
  const W = {};

  W.endpoint = () => String(window.WORK_ENDPOINT || '').trim();

  /** 서버 호출. text/plain 으로 보내야 구글 앱스 스크립트가 추가 확인 없이 받습니다. */
  /* 작동 중 표시 (12-17 대표님: 버퍼 걸리는 곳은 전부 '작동 중' 애니메이션)
     - 서버를 부르면 0.25초 뒤부터 화면 맨 위에 흐르는 줄 + 아래 '불러오는 중' 알약이 떠요
     - W.busy('들어가는 중…') / W.busy(false) : 화면 전체를 덮는 큰 표시 (자동 로그인처럼 기다려야 할 때) */
  let busyN = 0, busyT = null, busyEl = null, coverEl = null;
  const busyDom = () => {
    if (busyEl) return;
    busyEl = document.createElement('div'); busyEl.className = 'w-busy'; busyEl.hidden = true;
    busyEl.innerHTML = '<div class="w-busy-bar"><i></i></div><div class="w-busy-pill"><span class="w-spin"></span>불러오는 중…</div>';
    document.body.appendChild(busyEl);
  };
  const busyOn = () => { busyN++; if (busyN === 1) { clearTimeout(busyT); busyT = setTimeout(() => { busyDom(); busyEl.hidden = false; }, 250); } };
  const busyOff = () => { busyN = Math.max(0, busyN - 1); if (!busyN) { clearTimeout(busyT); if (busyEl) busyEl.hidden = true; } };
  W.busy = (msg) => {
    if (!coverEl) {
      coverEl = document.createElement('div'); coverEl.className = 'w-cover'; coverEl.hidden = true;
      coverEl.innerHTML = '<div class="w-cover-box"><span class="w-spin big"></span><p></p></div>';
      document.body.appendChild(coverEl);
    }
    if (msg === false) { coverEl.hidden = true; return; }
    coverEl.querySelector('p').textContent = msg || '잠시만요…'; coverEl.hidden = false;
  };

  W.api = async (payload) => {
    busyOn();
    try { return await apiRaw(payload); } finally { busyOff(); }
  };
  const apiRaw = async (payload) => {
    const url = W.endpoint();
    if (!url) throw new Error('아직 서버 주소가 연결되지 않았어요. (config.js)');
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    } catch (e) {
      throw new Error('인터넷 연결을 확인해 주세요.');
    }
    let json;
    try { json = await res.json(); } catch (e) { throw new Error('서버 답이 이상해요. 잠시 뒤 다시 해 주세요.'); }
    return json;
  };

  /* 공휴일 (우주항공청 월력요항 기준, 대체공휴일 포함). 해가 바뀌면 여기에 추가합니다. */
  W.HOLIDAYS = {
    '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
    '2026-03-01': '삼일절', '2026-03-02': '대체공휴일', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날',
    '2026-05-25': '대체공휴일', '2026-06-03': '지방선거', '2026-06-06': '현충일', '2026-08-15': '광복절',
    '2026-08-17': '대체공휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴',
    '2027-02-09': '대체공휴일', '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일',
    '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절',
    '2027-07-19': '대체공휴일', '2027-08-15': '광복절', '2027-08-16': '대체공휴일', '2027-09-14': '추석 연휴',
    '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체공휴일',
    '2027-10-09': '한글날', '2027-10-11': '대체공휴일', '2027-12-25': '성탄절', '2027-12-27': '대체공휴일'
  };

  W.WD = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = (n) => String(n).padStart(2, '0');
  W.ymd = (dt) => dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  W.parse = (s) => { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  W.today = () => W.ymd(new Date());
  W.addDays = (s, n) => { const d = W.parse(s); d.setDate(d.getDate() + n); return W.ymd(d); };
  W.diffDays = (a, b) => Math.round((W.parse(a) - W.parse(b)) / 86400000);
  W.weekday = (s) => W.WD[W.parse(s).getDay()];
  W.isRed = (s) => { const g = W.parse(s).getDay(); return g === 0 || g === 6 || !!W.HOLIDAYS[s]; };
  W.label = (s) => { const d = W.parse(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + W.WD[d.getDay()] + ')'; };
  W.daysIn = (y, m) => new Date(y, m, 0).getDate();
  W.monthDates = (y, m) => { const n = W.daysIn(y, m), out = []; for (let i = 1; i <= n; i++) out.push(y + '-' + pad(m) + '-' + pad(i)); return out; };

  W.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  W.num = (v) => (v === '' || v == null ? 0 : Number(v) || 0);
  W.fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
  W.blank = (v) => v === '' || v == null;

  /**
   * 화면 안 확인 창 — confirm()/prompt() 는 앱 안 브라우저 등에서 저절로 '취소'되는 일이 있어 이걸 써요 (12-16)
   * W.ask('지울까요?') → true/false,  W.ask('…', { yes: '지우기', danger: true })
   * W.ask('…', { choices: [{ label: '바꾸기', value: 1 }, { label: '지우기', value: 2 }] }) → 고른 value (닫으면 null)
   */
  W.ask = (msg, o = {}) => new Promise((done) => {
    const d = document.createElement('dialog'); d.className = 'ask-dlg';
    const btns = o.choices || [{ label: o.no || '취소', value: false, ghost: true }, { label: o.yes || '확인', value: true, danger: o.danger }];
    d.innerHTML = '<p class="ask-msg"></p><div class="ask-btns">' + btns.map((b, i) => '<button type="button" class="btn' + (b.ghost ? ' ghost' : '') + (b.danger ? ' danger' : '') + '" data-i="' + i + '">' + W.esc(b.label) + '</button>').join('') + '</div>';
    d.querySelector('.ask-msg').textContent = msg;
    const none = o.choices ? null : false;
    let over = false;
    // 버튼을 누르면 그 자리에서 바로 답해요 (닫힘 신호가 늦게 오는 브라우저가 있어서, 12-17)
    const finish = (v) => { if (over) return; over = true; try { if (d.open) d.close(); } catch (x) {} d.remove(); done(v); };
    d.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => finish(btns[+b.dataset.i].value)));
    d.addEventListener('close', () => finish(none)); // Esc 등으로 닫히면 취소
    d.addEventListener('click', (e) => { if (e.target === d) finish(none); }); // 바깥 누르면 취소
    document.body.appendChild(d); d.showModal();
    const last = d.querySelector('.ask-btns button:last-child'); if (last) last.focus();
  });

  /* 칸 이름 */
  W.FIELDS = [
    { k: 'sikpan', label: '식판', num: true },
    { k: 'gukJo', label: '국그릇 (예전 조식 칸)', num: true }, // 12-16 국그릇 한 칸으로 합침 — 예전 기록 표시용
    { k: 'gukCo', label: '국그릇', num: true },
    { k: 'bat', label: '바트', num: true },
    { k: 'gas', label: '가스' },
    { k: 'sejae', label: '세제 재고' },
    { k: 'memo', label: '요청사항' },
    { k: 'off', label: '휴무' },
    { k: 'events', label: '행사 식판' }
  ];
  W.LABEL = Object.fromEntries(W.FIELDS.map((f) => [f.k, f.label]));

  /* ── 행사 식판: 그날 '행사 1', '행사 2'처럼 따로 들어온 식판 (12-16) ── */
  /** 행사 목록 [{n, s}] (서버엔 JSON 글자로 저장돼요) */
  W.evList = (e) => {
    const v = e && e.events !== undefined ? e.events : e;
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== 'string') return [];
    try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (x) { return []; }
  };
  W.evSum = (e) => W.evList(e).reduce((n, x) => n + (Number(x.s) || 0), 0);
  /** 행사만 적힌 날은 일지 표에선 '안 적은 날'로 봐요 */
  W.logEntry = (e) => {
    if (!e) return null;
    const has = e.off || ['sikpan', 'gukJo', 'gukCo', 'bat', 'gas', 'sejae', 'memo'].some((k) => !W.blank(e[k]) && String(e[k]).trim() !== '');
    return has ? e : null;
  };
  /**
   * 일지 표 아래 '행사 식판' 목록 — 여기서 바로 추가·고치기·빼기 (일지 칸·합계엔 안 넣어요, 12-16)
   * o: { box, by:{날짜:entry}, y, m, canEdit, minDate, save: async (날짜, 행사JSON) => {}, after: () => {} }
   */
  W.evPanel = (o) => {
    const { box, by, y, m } = o, E = W.esc, t = W.today();
    const ds = W.monthDates(y, m), first = ds[0], last = ds[ds.length - 1] < t ? ds[ds.length - 1] : t;
    const minD = o.minDate && o.minDate > first ? o.minDate : first;
    const rows = [];
    Object.keys(by).sort().forEach((d) => { if (d >= first && d <= ds[ds.length - 1]) W.evList(by[d]).forEach((x, i) => rows.push({ d, i, n: x.n, s: Number(x.s) || 0 })); });
    const tot = rows.reduce((n, x) => n + x.s, 0);
    let editing = null; // {d, i} 또는 'new'
    const canAdd = o.canEdit && first <= t;
    const form = (x) => '<tr class="ev-edit"><td colspan="4"><div class="ev-form">' +
      '<input type="date" class="ev-d" min="' + minD + '" max="' + last + '" value="' + (x ? x.d : (t >= first && t <= ds[ds.length - 1] ? t : last)) + '"' + (x ? ' disabled' : '') + '>' +
      '<input class="ev-n" maxlength="20" placeholder="행사 이름" value="' + E(x ? x.n : '') + '">' +
      '<input class="ev-s" inputmode="numeric" pattern="[0-9]*" placeholder="식판 개수" value="' + (x ? x.s : '') + '">' +
      '<div class="ev-btns"><button type="button" class="btn ev-ok">저장</button><button type="button" class="btn ghost ev-no">취소</button></div></div></td></tr>';
    const draw = () => {
      box.hidden = false;
      const list = rows.map((x) => (editing && editing.d === x.d && editing.i === x.i) ? form(x) :
        '<tr data-d="' + x.d + '" data-i="' + x.i + '"><td>' + x.d.slice(5).replace('-', '/') + ' (' + W.weekday(x.d) + ')</td><td>' + E(x.n) + '</td><td class="n">' + x.s.toLocaleString('ko-KR') + '</td>' +
        '<td class="ev-act">' + (o.canEdit ? '<button type="button" class="mini ev-ed" aria-label="고치기">✏️</button><button type="button" class="mini ev-del" aria-label="빼기">✕</button>' : '') + '</td></tr>').join('');
      box.innerHTML = '<div class="ev-top"><h3>🎉 ' + m + '월 행사 식판 <span class="mute small">일지와 따로' + (rows.length ? ' · ' + rows.length + '건' : '') + '</span></h3>' +
        (canAdd && editing !== 'new' ? '<button type="button" class="ev-add">+ 행사 추가</button>' : '') + '</div>' +
        (rows.length || editing === 'new' ? '<table class="ev-list"><thead><tr><th>날짜</th><th>행사</th><th class="n">식판</th><th></th></tr></thead><tbody>' + list + (editing === 'new' ? form(null) : '') + '</tbody>' +
          (rows.length ? '<tfoot><tr><td colspan="2">행사 합계</td><td class="n">' + tot.toLocaleString('ko-KR') + '</td><td></td></tr></tfoot>' : '') + '</table>'
          : '<p class="ev-none">미입력 <span class="mute small">· 행사가 있던 날 ‘+ 행사 추가’로 적어요</span></p>');
      const add = box.querySelector('.ev-add'); if (add) add.addEventListener('click', () => { editing = 'new'; draw(); box.querySelector('.ev-n').focus(); });
      box.querySelectorAll('.ev-ed').forEach((b) => b.addEventListener('click', () => { const tr = b.closest('tr'); editing = { d: tr.dataset.d, i: +tr.dataset.i }; draw(); }));
      box.querySelectorAll('.ev-del').forEach((b) => b.addEventListener('click', async () => {
        const tr = b.closest('tr'), d = tr.dataset.d, i = +tr.dataset.i, x = W.evList(by[d])[i];
        if (!(await W.ask(d.slice(5).replace('-', '/') + ' ‘' + x.n + ' ' + x.s + '’ 행사를 뺄까요?', { yes: '빼기', danger: true }))) return;
        const list = W.evList(by[d]).filter((_, k) => k !== i);
        await put(d, list, b);
      }));
      const s = box.querySelector('.ev-s'); if (s) s.addEventListener('input', () => { s.value = s.value.replace(/\D/g, '').slice(0, 6); });
      const ok = box.querySelector('.ev-ok');
      if (ok) {
        ok.addEventListener('click', async () => {
          const d = box.querySelector('.ev-d').value, n = box.querySelector('.ev-n').value.trim(), v = box.querySelector('.ev-s').value.trim();
          if (!d || d < minD || d > last) { alert('날짜를 ' + minD.slice(5).replace('-', '/') + ' ~ ' + last.slice(5).replace('-', '/') + ' 사이로 골라 주세요.'); return; }
          if (!v) { alert('식판 개수를 적어 주세요.'); return; }
          const list = W.evList(by[d]).map((x) => ({ n: x.n, s: x.s }));
          if (editing === 'new') list.push({ n: n || '행사 ' + (list.length + 1), s: Number(v) });
          else list[editing.i] = { n: n || '행사 ' + (editing.i + 1), s: Number(v) };
          await put(d, list, ok);
        });
        box.querySelector('.ev-no').addEventListener('click', () => { editing = null; draw(); });
        box.querySelectorAll('.ev-n, .ev-s').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } }));
      }
    };
    const put = async (d, list, btn) => {
      btn.disabled = true;
      try { await o.save(d, list.length ? JSON.stringify(list) : ''); editing = null; if (o.after) o.after(); }
      catch (e) { alert(e.message); btn.disabled = false; }
    };
    draw();
  };
  W.evText = (e) => W.evList(e).map((x) => x.n + ' ' + Number(x.s).toLocaleString('ko-KR')).join(', ');


  /** 보관된 종이 사진 주소 (구글 드라이브) */
  W.photoUrl = (id) => /^[\w-]{10,100}$/.test(String(id || '')) ? String(window.WORK_PHOTO_URL || 'https://drive.google.com/file/d/{id}/view').replace('{id}', id) : '';

  /** 가스: 계량기 누적값을 적으므로, 앞 기록과의 차이가 그날 사용량. bill = 고지서 { use, won } 로 1당 단가를 잡아 추정 비용 계산 */
  W.gasUses = (byDate, prev) => {
    const out = {};
    let last = prev && !W.blank(prev.gas) ? Number(prev.gas) : null;
    Object.keys(byDate).sort().forEach((d) => {
      const e = byDate[d];
      if (!e || W.blank(e.gas) || isNaN(Number(e.gas))) return;
      const g = Number(e.gas);
      if (last !== null) out[d] = Math.round((g - last) * 100) / 100;
      last = g;
    });
    return out;
  };
  W.gasPrice = (bill) => (bill && bill.use > 0 ? bill.won / bill.use : 0);
  W.won = (n) => Math.round(n).toLocaleString('ko-KR') + '원';
  /** 표 칸 아래 작은 빨간 글씨: 추정 비용만 "208,700원" (앞 기록보다 작으면 경고) */
  W.gasNote = (use, price) => {
    if (use == null) return '';
    if (use < 0) return '<small class="gas-note warn">앞 기록보다 작음</small>';
    if (!price) return '';
    return '<small class="gas-note">' + W.won(use * price) + '</small>';
  };

  /** 국그릇: 12-16부터 한 칸(서버 칸 gukCo). 예전 조식 칸(gukJo)에 숫자가 있으면 더해서 보여요 */
  W.guk = (e) => {
    if (!e || (W.blank(e.gukJo) && W.blank(e.gukCo))) return '';
    return String(W.num(e.gukJo) + W.num(e.gukCo));
  };

  /* ───── 위생검사 (품질 관리 일지) ─────
   * 주간 검사: 매주 수요일 (그날이 쉬는 날이면 그 주 앞 평일로, 없으면 뒤 평일로)
   * ATP 오염도: 그달 셋째 수요일의 주간 검사 날 (쉬는 날이면 주간 검사처럼 옮김, 12-16 대표님) */
  W.HYG_STD = { phMin: 6.5, phMax: 7.5, ppmMax: 5, atpMax: 30 };
  W.HYG_KINDS = [
    { k: 'thermo', label: 'Thermolabel (써모라벨)', short: '써모라벨' },
    { k: 'ph', label: '잔류세제 측정', short: '잔류세제' },
    { k: 'atp', label: 'ATP 오염도 측정', short: 'ATP' },
    { k: 'look', label: '외관 검사', short: '외관' }
  ];
  /** ATP 검사 사진 3장 (9·10월 일지 순서). 3번째 결과값 사진만 AI가 숫자를 읽어요 */
  W.ATP_SHOTS = [
    { t: '식판 검사', d: '면봉으로 식판을\n닦는 모습' }, // \n: 카드 세 장 글줄을 똑같이 맞춰요
    { t: '검사 장면 전체', d: '식판·시계·검사기\n모두 보이게' },
    { t: '결과값', d: '식판·시계·검사기\n(결과값)\n모두 보이게' }
  ];
  W.weekStart = (s) => { const d = W.parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return W.ymd(d); }; // 그 주 월요일
  W.hygPlan = (y, m, custom) => {
    const plan = {}, dates = W.monthDates(y, m);
    if (custom && Array.isArray(custom.week)) { // 관리자가 바꾼 일정
      custom.week.forEach((d) => { (plan[d] = plan[d] || {}).week = true; });
      if (custom.atp) (plan[custom.atp] = plan[custom.atp] || {}).atp = true;
      return plan;
    }
    dates.forEach((d) => {
      if (W.parse(d).getDay() !== 3) return; // 수요일
      let c = d;
      if (W.isRed(c)) {
        const mon = W.weekStart(d); let x = W.addDays(d, -1);
        while (x >= mon && W.isRed(x)) x = W.addDays(x, -1);
        if (x >= mon) c = x;
        else { x = W.addDays(d, 1); while (W.parse(x).getDay() !== 6 && W.isRed(x)) x = W.addDays(x, 1); c = W.isRed(x) ? '' : x; }
      }
      if (c && c.slice(0, 7) === d.slice(0, 7)) (plan[c] = plan[c] || {}).week = true;
    });
    const wed3 = dates.filter((d) => W.parse(d).getDay() === 3)[2];
    let a = Object.keys(plan).find((d) => plan[d].week && W.weekStart(d) === W.weekStart(wed3));
    if (!a) { a = wed3; while (a.slice(0, 7) === wed3.slice(0, 7) && W.isRed(a)) a = W.addDays(a, 1); if (a.slice(0, 7) !== wed3.slice(0, 7)) a = ''; }
    if (a) (plan[a] = plan[a] || {}).atp = true;
    return plan;
  };
  /** 측정값으로 '양호/불량' 제안 (최종은 검사자가 고름) */
  W.hygJudge = (k, v, unit) => {
    if (W.blank(v) || isNaN(Number(v))) return '';
    const n = Number(v);
    if (k === 'ph' && unit === 'ppm') return n <= W.HYG_STD.ppmMax ? '양호' : '불량';
    if (k === 'ph') return n >= W.HYG_STD.phMin && n <= W.HYG_STD.phMax ? '양호' : '불량';
    if (k === 'atp') return n <= W.HYG_STD.atpMax ? '양호' : '불량';
    return '';
  };
  /** 잔류세제 값 글자: 'pH 7.2' 또는 '3ppm' */
  W.hygPhText = (r) => (W.blank(r.ph) ? '' : r.phUnit === 'ppm' ? r.ph + 'ppm' : 'pH ' + r.ph);
  /** 그 주(월~일)에 주간 검사를 했는지: 써모라벨·잔류세제·외관 중 하나라도 적힌 날이 있으면 */
  W.hygWeekDone = (rows, d) => {
    const s = W.weekStart(d), e = W.addDays(s, 6);
    return rows.some((r) => r.date >= s && r.date <= e && (r.thermo || r.phRes || r.ph || r.look));
  };
  W.hygMonthAtp = (rows, m) => rows.some((r) => r.date.slice(0, 7) === m && (r.atp || r.atpRes));

  /** 사진 줄이기 (긴 변 1600px, jpeg) → base64 */
  W.shrink = (file, max) => new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const sc = Math.min(1, (max || 1600) / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('사진을 열 수 없어요. 다시 찍어 주세요.')); };
    img.src = url;
  });

  /* ---------- 작업일지 PDF (관리자·폰 같이 씀, 12-20 옮김) — 기존 '작업 일지' 양식 그대로, A4 한 장, 맨 아래 합계) ---------- */
  let pdfLib = null;
  function loadPdf() {
    if (pdfLib) return pdfLib;
    pdfLib = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js';
      s.onload = () => ok(window.html2pdf); s.onerror = () => { pdfLib = null; no(new Error('PDF 도구를 못 불러왔어요. 인터넷을 확인해 주세요.')); };
      document.head.appendChild(s);
    });
    return pdfLib;
  }
  /** 한 달 일지 종이 모양 HTML — blank 이면 현장에서 손으로 쓰는 빈 양식 (같은 모양이라 종이 대조 AI가 그대로 읽어요) */
  W.monthSheetHtml = function monthSheetHtml(y, m, map, blank) {
    const ds = W.monthDates(y, m), E = W.esc, fmt = (v) => (W.blank(v) ? '' : /^\d+(\.\d+)?$/.test(String(v)) ? Number(v).toLocaleString('ko-KR') : E(String(v)));
    const mine = {}, memos = [], evs = [];
    let sk = 0, gk = 0, bt = 0, ev = 0;
    const rows = ds.map((d) => {
      const e = blank ? null : map[d], red = W.isRed(d);
      if (e) mine[d] = e;
      if (e && e.memo) memos.push(d.slice(5).replace('-', '/') + ' ' + e.memo);
      if (e && W.evSum(e)) evs.push(d.slice(5).replace('-', '/') + ' ' + W.evText(e));
      const who = e ? E(String(e.author || '').replace(' · 종이 대조', '')) : '';
      let cells;
      if (e && e.off) cells = '<td class="v">휴무</td><td></td><td></td><td></td><td></td><td class="who">' + who + '</td>';
      else {
        if (e) { sk += W.num(e.sikpan); gk += W.num(e.gukJo) + W.num(e.gukCo); bt += W.num(e.bat); ev += W.evSum(e); }
        cells = e ? '<td>' + fmt(e.sikpan) + '</td><td>' + fmt(W.guk(e)) + '</td><td>' + fmt(e.bat) + '</td><td>' + fmt(e.gas) + '</td><td>' + fmt(e.sejae) + '</td><td class="who">' + who + '</td>'
          : '<td></td><td></td><td></td><td></td><td></td><td></td>';
      }
      return '<tr class="' + (red ? 'red' : '') + (e && e.off ? ' offday' : '') + '"><td>' + pad(m) + '월 ' + d.slice(8) + '일</td><td>' + W.weekday(d) + '</td>' + cells + '</tr>';
    }).join('');
    let pg = null;
    Object.keys(map).sort().forEach((k) => { if (k < ds[0] && !W.blank(map[k].gas)) pg = { date: k, gas: map[k].gas }; });
    const uses = W.gasUses(mine, pg), gas = Math.round(Object.keys(uses).reduce((n, k) => n + Math.max(0, uses[k]), 0) * 100) / 100;
    const n = (v) => v.toLocaleString('ko-KR');
    const evLine = '<span class="ln">날짜 <i></i></span><span class="ln">행사 이름 <i class="w"></i></span><span class="ln">식판 <i></i>개</span>';
    const foot = blank
      ? '<tr class="tot"><td colspan="2">합계</td><td></td><td></td><td></td><td>사용</td><td></td><td></td></tr>' +
        '<tr class="memo evs blank"><td colspan="2">행사 식판<br><small>(일지와 따로)</small></td><td colspan="6">' + evLine + '<br>' + evLine + '<br>' + evLine + '</td></tr>' +
        '<tr class="memo"><td colspan="2">요청사항</td><td colspan="6"></td></tr>'
      : '<tr class="tot"><td colspan="2">합계</td><td>' + n(sk) + '</td><td>' + n(gk) + '</td><td>' + n(bt) + '</td><td>사용 ' + n(gas) + '</td><td></td><td></td></tr>' +
        '<tr class="memo evs"><td colspan="2">행사 식판</td><td colspan="6">' + (evs.length ? evs.map(E).join('<br>') + '<br><b>행사 합계 ' + n(ev) + '</b>' : '미입력') + '</td></tr>' +
        '<tr class="grand"><td colspan="2">식판 총합</td><td colspan="6">일지 ' + n(sk) + ' + 행사 ' + (evs.length ? n(ev) : '0 (미입력)') + ' = <b>' + n(sk + ev) + '</b></td></tr>' +
        '<tr class="memo"><td colspan="2">요청사항</td><td colspan="6">' + (memos.length ? memos.map(E).join('<br>') : '') + '</td></tr>';
    return '<div class="ws-sheet' + (blank ? ' ws-blank' : '') + '"><h1>' + String(y).slice(2) + '. ' + m + '월 작업 일지</h1>' +
      (blank ? '<p class="ws-tip">숫자는 칸 안에 또박또박 · 쉬는 날은 식판 칸에 ‘휴무’ · 행사 식판은 아래 칸에 따로</p>' : '') + '<table>' +
      '<colgroup><col style="width:14%"><col style="width:7%"><col style="width:14%"><col style="width:13%"><col style="width:12%"><col style="width:15%"><col style="width:10%"><col style="width:15%"></colgroup>' +
      '<thead><tr><th colspan="2">작업일</th><th colspan="3">다가감</th><th rowspan="2">가스</th><th rowspan="2">세제<br>재고</th><th rowspan="2">작성자</th></tr>' +
      '<tr><th>일자</th><th>요일</th><th class="y">식판</th><th class="y">국그릇</th><th class="y">바트</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot>' + foot + '</tfoot></table></div>';
  };
  /** 종이 모양 HTML → A4 PDF 한 장 */
  W.sheetPdf = async function sheetPdf(html, filename) {
    const holder = document.createElement('div'); holder.className = 'ws-holder';
    try {
      const html2pdf = await loadPdf();
      holder.innerHTML = html;
      document.body.appendChild(holder);
      await html2pdf().set({
        margin: 0, filename,
        image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 }, // 화면을 내려 둔 채 눌러도 빈 종이가 안 나오게
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(holder.firstChild).save();
    } finally { holder.remove(); }
  };

  window.Work = W;
})();
