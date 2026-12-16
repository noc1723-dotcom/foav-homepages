/*
 * 작업일지 한 달 표 + 줄 아래 입력 칸 — 폰(index.html)과 관리자(admin.html)가 같이 쓰는 코드 (12-16 통합)
 *
 * 폰 화면을 기준으로 만들었어요. 여기만 고치면 두 화면에 같이 반영돼요.
 *  - 날짜 줄을 누르면 바로 아래에 입력 칸이 열려요.
 *  - 누른 칸에 따라: 다가감 칸 → 식판~바트+휴무, 가스·세제 칸 → 가스·세제·요청사항+휴무, 날짜·작업자 칸 → 모든 칸
 *  - 표 아래 '🎉 행사 식판' 목록에서 행사 식판을 따로 적어요 (일지 칸·합계엔 안 들어가요)
 *
 * W.logBoard({
 *   el,                       // 그릴 자리
 *   load: async (ym) => ({ by:{날짜:entry}, prevGas, gasPrice }),   // 한 달 기록
 *   get: async (d) => entry,  // 그날 기록 (없으면 null)
 *   save: async (d, values) => entry,  // 바뀐 칸만 저장
 *   canDo: (f) => bool, who: (f) => '팀장·관리자',  // 등급별 권한
 *   writers: [] , writer: () => '',    // (폰) 작성자 고르기 — 없으면 안 보여요
 *   nav: true,                // 달 넘기기 버튼 (관리자는 위 도구줄에서 넘겨요)
 *   history: (d) => html,     // (관리자) 입력 칸 아래 '고친 기록'
 *   onLoaded: (ym, by) => {}, // 한 달을 불러온 뒤
 *   toast
 * })
 * → { open(d), setMonth('YYYY-MM'), reload(), dirty(), date(), month() }
 */
(() => {
  const W = window.Work;
  const DEFAULT_WRITER = '김주경'; // 일반 폰에서 다가감 적을 때 처음 골라져 있는 작성자
  const KEY_PERM = { sikpan: 'dg', gukJo: 'dg', gukCo: 'dg', bat: 'dg', gas: 'stock', sejae: 'stock', memo: 'memo', off: 'off' };
  const PH = { gas: '예: 1234.5', sejae: '예: 3', memo: '예: 세제 2통 주문 부탁드려요' };
  const pad = (n) => String(n).padStart(2, '0');
  const prevOf = (m) => { const y = +m.slice(0, 4), n = +m.slice(5, 7) - 1; return n < 1 ? (y - 1) + '-12' : y + '-' + pad(n); };
  const nextOf = (m) => { const y = +m.slice(0, 4), n = +m.slice(5, 7) + 1; return n > 12 ? (y + 1) + '-01' : y + '-' + pad(n); };

  const FORM_HTML =
    '<div class="ed-head"><b class="lb-edTitle"></b><span class="lb-edSub"></span><button type="button" class="ed-close lb-close" aria-label="입력 칸 닫기">✕ 닫기</button></div>' +
    '<div class="state lb-state" role="status">불러오는 중…</div>' +
    '<div class="sec-dg">' +
      '<div class="grid3">' +
        '<div class="field"><label>식판</label><input data-k="sikpan" inputmode="numeric" pattern="[0-9]*" placeholder="개수"></div>' +
        '<div class="field"><label>국그릇</label><input data-k="gukCo" inputmode="numeric" pattern="[0-9]*" placeholder="개수"></div>' +
        '<div class="field"><label>바트</label><input data-k="bat" inputmode="numeric" pattern="[0-9]*" placeholder="개수"></div>' +
      '</div>' +
    '</div>' +
    '<div class="sec-ls lb-secLs">' +
      '<div class="sep only-all"></div>' +
      '<p class="lead-note lb-leadNote"></p>' +
      '<div class="grid2">' +
        '<div class="field"><label>가스</label><input data-k="gas" inputmode="decimal" placeholder="예: 1234.5"></div>' +
        '<div class="field"><label>세제 재고</label><input data-k="sejae" inputmode="decimal" placeholder="예: 3"></div>' +
      '</div>' +
      '<p class="gas-hint lb-gasHint"></p>' +
    '</div>' +
    '<div class="sec-etc">' +
      '<div class="field lb-memoF"><label>요청사항 <span class="mute small">(없으면 비워 두세요)</span></label><textarea data-k="memo" maxlength="500" placeholder="예: 세제 2통 주문 부탁드려요"></textarea></div>' +
      '<div class="sep"></div>' +
      '<label class="off"><input type="checkbox" data-k="off"> 이날은 작업 없음 (휴무)</label>' +
    '</div>' +
    '<button class="more lb-more" type="button">가스·세제 재고·요청사항·휴무도 보기 ▾</button>' +
    '<div class="field writer-box lb-writerBox" hidden><label>작성자</label><select class="lb-writer"></select></div>' +
    '<button class="btn lb-save" type="button" style="margin-top:14px">저장하기</button>' +
    '<div class="lb-hist" hidden><h3 class="lb-hist-h">고친 기록</h3><ul class="hist lb-histList"></ul></div>';

  W.logBoard = (o) => {
    const el = o.el, t0 = W.today();
    const canDo = o.canDo || (() => true), who = o.who || (() => '');
    const toast = o.toast || (() => {});
    el.innerHTML =
      (o.nav !== false ? '<div class="mhead"><button class="arrow lb-prev" type="button" aria-label="지난달">‹</button><h2 class="lb-title"></h2><button class="arrow lb-next" type="button" aria-label="다음 달">›</button></div>' : '') +
      '<p class="mute small lb-help" style="margin:4px 0 10px;text-align:center"><span class="lb-swipe">표를 옆으로 밀면 가스·세제 재고·작업자가 보여요 →</span></p>' +
      '<p class="gas-total lb-gasTotal" hidden></p>' +
      '<details class="memo-box lb-memoBox" hidden><summary class="lb-memoSum"></summary><ul class="lb-memoList"></ul></details>' +
      '<div class="mwrap lb-wrap"><table class="mlog">' +
        '<thead><tr><th rowspan="2">일자</th><th rowspan="2">요일</th><th class="y" colspan="3">다가감</th><th rowspan="2" class="ls">가스</th><th rowspan="2" class="ls">세제<br>재고</th><th rowspan="2" class="ls">작업자</th></tr>' +
        '<tr class="sub"><th class="y">식판</th><th class="y">국그릇</th><th class="y">바트</th></tr></thead>' +
        '<tbody class="lb-rows"></tbody><tfoot class="lb-foot"></tfoot></table></div>' +
      '<div class="ev-panel lb-ev" hidden></div>' +
      '<div class="lb-hold" hidden><form class="editor lb-form" autocomplete="off" data-mode="all">' + FORM_HTML + '</form></div>';
    const q = (c) => el.querySelector('.' + c);
    const FORM = q('lb-form'), f = (c) => FORM.querySelector('.' + c);
    const inputs = Array.from(FORM.querySelectorAll('[data-k]'));
    const inp = (k) => FORM.querySelector('[data-k="' + k + '"]');
    const tb = q('lb-rows');
    let date = o.date || t0, month = (o.month || date).slice(0, 7), loaded = {}, busy = false, firstShow = true;
    let monthBy = {}, prevGas = null, gasPrice = 0;

    /* ---------- 권한 ---------- */
    function applyRole() {
      f('lb-leadNote').textContent = canDo('stock') ? '' : '가스·세제 재고는 ' + who('stock') + '만 적는 칸이에요.';
      f('lb-leadNote').hidden = canDo('stock');
      // 12-17 대표님: 권한 없는 칸(가스·세제 재고, 요청사항)은 아예 안 보이게
      f('lb-secLs').hidden = !canDo('stock');
      f('lb-memoF').hidden = !canDo('memo');
      inputs.forEach((x) => {
        const k = x.dataset.k;
        if (x.type === 'checkbox') { x.closest('label').classList.toggle('no-perm', !canDo(KEY_PERM[k])); return; }
        x.placeholder = canDo(KEY_PERM[k]) ? (PH[k] || '개수') : (k === 'gas' || k === 'sejae' ? who('stock') + ' 입력' : '권한 없음');
      });
      const ws = o.writers || [];
      const sel = f('lb-writer');
      // 이름 뒤엔 '님', 처음엔 김주경님이 골라져 있어요 (12-16 대표님)
      sel.innerHTML = '<option value="">고르지 않음 (일반)</option>' + ws.map((w) => '<option value="' + W.esc(w) + '">' + W.esc(w) + '님</option>').join('');
      sel.value = o.writer && ws.indexOf(o.writer()) >= 0 ? o.writer() : ws.indexOf(DEFAULT_WRITER) >= 0 ? DEFAULT_WRITER : '';
      f('lb-writerBox').hidden = !ws.length;
      if (o.saveLabel) f('lb-save').textContent = o.saveLabel;
      syncOff();
    }
    function syncOff() {
      const off = inp('off').checked;
      inputs.forEach((x) => { const k = x.dataset.k; x.disabled = !canDo(KEY_PERM[k]) || (off && k !== 'off' && k !== 'memo'); });
    }

    /* ---------- 입력 칸 ---------- */
    function setWhen() {
      const t = W.today();
      f('lb-edTitle').textContent = W.label(date);
      f('lb-edTitle').className = 'lb-edTitle' + (W.isRed(date) ? ' red' : '');
      f('lb-edSub').textContent = (W.HOLIDAYS[date] ? W.HOLIDAYS[date] + ' · ' : '') + (date === t ? '오늘' : date < t ? W.diffDays(t, date) + '일 전' : '');
    }
    /** 입력 칸을 표의 그 날짜 줄 바로 아래로 옮겨요 */
    let closed = false; // 저장하고 나면 입력 칸을 닫고 표만 보여요 (12-16 대표님). 줄을 다시 누르면 열려요
    function placeEditor() {
      const old = tb.querySelector('tr.edrow'); if (old) old.remove();
      tb.querySelectorAll('tr[data-d]').forEach((tr) => tr.classList.toggle('sel', !closed && tr.dataset.d === date));
      if (closed) { q('lb-hold').appendChild(FORM); return; }
      const row = tb.querySelector('tr[data-d="' + date + '"]');
      if (!row) { q('lb-hold').appendChild(FORM); return; }
      const er = document.createElement('tr'); er.className = 'edrow';
      const td = document.createElement('td'); td.colSpan = 8;
      FORM.style.width = q('lb-wrap').clientWidth + 'px'; // 표가 옆으로 밀려도 입력 칸은 화면 폭 그대로
      td.appendChild(FORM); er.appendChild(td);
      row.after(er);
    }
    function fill(entry) {
      loaded = {};
      inputs.forEach((x) => {
        const k = x.dataset.k, v = entry ? entry[k] : (k === 'off' ? false : '');
        if (x.type === 'checkbox') { x.checked = !!v; loaded[k] = !!v; }
        else { x.value = W.blank(v) ? '' : String(v); loaded[k] = x.value; }
        x.classList.remove('changed');
      });
      syncOff(); gasHint();
      const h = o.history ? o.history(date) : '';
      f('lb-hist').hidden = !o.history;
      if (o.history) f('lb-histList').innerHTML = h || '<li class="mute">아직 기록이 없어요.</li>';
    }
    const current = () => { const r = {}; inputs.forEach((x) => { r[x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value.trim(); }); return r; };
    function changes() { const now = current(), out = {}; Object.keys(now).forEach((k) => { if (String(now[k]) !== String(loaded[k])) out[k] = now[k]; }); return out; }
    const dirty = () => Object.keys(changes()).length > 0;
    inputs.forEach((x) => x.addEventListener('input', () => {
      if (x.inputMode === 'numeric') x.value = x.value.replace(/\D/g, '').slice(0, 6);
      if (x.inputMode === 'decimal') x.value = x.value.replace(/[^\d.]/g, '').slice(0, 12);
      const k = x.dataset.k, v = x.type === 'checkbox' ? x.checked : x.value.trim();
      x.classList.toggle('changed', String(v) !== String(loaded[k]));
      if (k === 'off') syncOff();
    }));

    async function loadDay(d) {
      date = d; setWhen(); placeEditor();
      const st = f('lb-state');
      st.className = 'state lb-state'; st.textContent = '불러오는 중…';
      fill(null);
      try {
        const e = await o.get(d);
        if (d !== date) return;
        fill(e);
        if (e) { st.className = 'state done lb-state'; st.textContent = (e.author || '') + '님이 ' + (e.updated || e.created || '').slice(5).replace('-', '/') + '에 적었어요. 고칠 칸만 고쳐서 저장하면 돼요.'; }
        else st.textContent = '아직 아무도 안 적었어요.';
      } catch (e) { st.textContent = e.message; }
    }

    /** 가스 계량기 값을 넣을 때 앞 기록과의 차이·추정 비용 */
    function gasHint() {
      const h = f('lb-gasHint'), v = inp('gas').value.trim();
      let prev = null;
      Object.keys(monthBy).sort().forEach((d) => { const e = monthBy[d]; if (d < date && e && !W.blank(e.gas)) prev = { date: d, gas: e.gas }; });
      if (!prev && prevGas && prevGas.date < date) prev = prevGas;
      if (!prev) { h.textContent = ''; return; }
      const head = '앞 기록 ' + prev.date.slice(5).replace('-', '/') + ': ' + Number(prev.gas).toLocaleString('ko-KR');
      if (v === '' || isNaN(Number(v))) { h.className = 'gas-hint lb-gasHint mute'; h.textContent = head; return; }
      const use = Math.round((Number(v) - Number(prev.gas)) * 100) / 100;
      if (use < 0) { h.className = 'gas-hint lb-gasHint warn'; h.textContent = head + ' → 앞 기록보다 작아요. 계량기 숫자를 다시 확인해 주세요.'; return; }
      h.className = 'gas-hint lb-gasHint';
      h.textContent = (date === W.today() ? '오늘' : '이날') + ' 가스 사용량 ' + use.toLocaleString('ko-KR') + (gasPrice ? ', 비용은 약 ' + W.won(use * gasPrice) + '입니다.' : '입니다.');
    }
    inp('gas').addEventListener('input', gasHint);

    function setMode(m) {
      FORM.dataset.mode = m;
      // 권한 없는 칸은 말에서도 빼요 (12-17 대표님: 일반은 식판·국그릇·바트·휴무만)
      const more = (m === 'ls' ? ['식판·국그릇·바트', canDo('memo') && '요청사항', canDo('off') && '휴무'] : [canDo('stock') && '가스·세제 재고', canDo('memo') && '요청사항', canDo('off') && '휴무']).filter(Boolean);
      f('lb-more').textContent = more.join('·') + '도 보기 ▾';
      f('lb-more').hidden = !more.length;
      const first = inp(m === 'ls' ? 'gas' : 'sikpan');
      if (m !== 'all' && first && !first.disabled) setTimeout(() => first.focus({ preventScroll: true }), 80);
    }
    f('lb-more').addEventListener('click', () => setMode('all'));
    const scrollToRow = (d) => { const row = tb.querySelector('tr[data-d="' + d + '"]'); if (row) setTimeout(() => window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - 100, behavior: 'smooth' }), 50); };
    async function goDay(d) {
      if (!closed && dirty() && !(await W.ask('적던 내용이 저장되지 않았어요. 다른 날로 갈까요?', { yes: '그냥 가기' }))) return false;
      closed = false;
      loadDay(d); scrollToRow(d);
      return true;
    }
    const tooOld = (d) => W.diffDays(W.today(), d) > 31 && !canDo('old');

    /* ---------- 한 달 표 ---------- */
    async function loadMonth() {
      const t = W.today(), cur = t.slice(0, 7);
      const y = +month.slice(0, 4), m = +month.slice(5, 7);
      if (o.nav !== false) {
        q('lb-title').textContent = y + '년 ' + m + '월';
        q('lb-prev').disabled = month !== cur && !canDo('old'); // '31일 지난 날' 권한이 있으면 더 앞 달도 볼 수 있어요
        q('lb-next').disabled = month >= cur;
      }
      if (tb.dataset.m !== month) { // 다른 달로 갈 때만 비우고, 저장 뒤 새로 그릴 땐 화면이 튀지 않게 그대로 둬요
        q('lb-hold').appendChild(FORM);
        tb.innerHTML = '<tr><td colspan="8" class="mute">불러오는 중…</td></tr>'; q('lb-foot').innerHTML = '';
      }
      try {
        const r = await o.load(month);
        const by = r.by || {};
        monthBy = by; prevGas = r.prevGas || null; gasPrice = r.gasPrice || 0;
        const mine = {}; Object.keys(by).forEach((d) => { if (d.slice(0, 7) === month) mine[d] = by[d]; });
        const uses = W.gasUses(mine, prevGas);
        const tot = Object.keys(uses).reduce((n, k) => n + Math.max(0, uses[k]), 0);
        const gt = q('lb-gasTotal');
        gt.hidden = !Object.keys(uses).length;
        gt.innerHTML = m + '월 가스 누적 <b>' + (Math.round(tot * 100) / 100).toLocaleString('ko-KR') + '</b> 사용' + (gasPrice ? ' · 약 <b class="won">' + W.won(tot * gasPrice) + '</b>' : '');
        // 행사 식판 (표 아래 따로)
        W.evPanel({
          box: q('lb-ev'), by: mine, y, m, canEdit: canDo('dg'),
          minDate: canDo('old') ? '' : W.addDays(t, -31),
          save: async (d, ev) => { await o.save(d, { events: ev }, (f('lb-writer').value || '')); toast('행사 식판을 저장했어요 ✓'); },
          after: () => loadMonth()
        });
        // 이번 달 요청사항 모아보기
        const memos = Object.keys(mine).sort().filter((k) => String(mine[k].memo || '').trim());
        q('lb-memoBox').hidden = !memos.length;
        // 12-17 대표님: 반장·부관리자·관리자에겐 새 요청사항이 눈에 띄게 (확인 누르기 전까지 펼쳐진 채 '새 요청')
        const SEEN = 'work.memoSeen', seen = (() => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } })();
        const sig = (k) => k + '|' + String(mine[k].memo).trim();
        const fresh = o.memoAlert && o.memoAlert() ? memos.filter((k) => seen.indexOf(sig(k)) < 0) : [];
        q('lb-memoSum').innerHTML = '💬 ' + m + '월 요청사항 ' + memos.length + '건' + (fresh.length ? ' <b class="memo-new">새 요청 ' + fresh.length + '</b>' : '');
        q('lb-memoBox').classList.toggle('alert', !!fresh.length);
        if (fresh.length) q('lb-memoBox').open = true;
        q('lb-memoList').innerHTML = memos.map((k) => '<li' + (fresh.indexOf(k) >= 0 ? ' class="new"' : '') + '><button type="button" data-d="' + k + '"><b>' + k.slice(5).replace('-', '/') + '</b><span>' + W.esc(mine[k].memo) + '</span></button></li>').join('') +
          (fresh.length ? '<li class="memo-ok-li"><button type="button" class="memo-ok">✓ 확인했어요</button></li>' : '');
        const okB = q('lb-memoList').querySelector('.memo-ok');
        if (okB) okB.addEventListener('click', () => {
          const all = seen.concat(fresh.map(sig)).slice(-300);
          localStorage.setItem(SEEN, JSON.stringify(all));
          q('lb-memoBox').classList.remove('alert'); q('lb-memoBox').open = false;
          q('lb-memoSum').textContent = '💬 ' + m + '월 요청사항 ' + memos.length + '건';
          q('lb-memoList').querySelectorAll('li.new').forEach((li) => li.classList.remove('new'));
          okB.closest('li').remove();
        });
        q('lb-memoList').querySelectorAll('button[data-d]').forEach((b) => b.addEventListener('click', async () => {
          const d = b.dataset.d;
          if (tooOld(d)) { toast('31일 넘은 날은 ' + who('old') + '만 고칠 수 있어요'); return; }
          if (d !== date && !(await goDay(d))) return;
          setMode('all'); if (d === date) scrollToRow(d);
        }));
        // 줄
        let html = '', workDays = 0; // 총 작업일: 숫자가 적힌 날 (휴무 빼고) — 12-17 대표님
        const sum = { sikpan: 0, guk: 0, bat: 0 };
        for (let i = 1; i <= W.daysIn(y, m); i++) {
          const d = month + '-' + pad(i);
          const fut = d > t; // 아직 안 온 날: 날짜만 흐리게 보여 주고 누를 수 없어요 (12-16)
          const e = fut ? null : W.logEntry(mine[d]), red = W.isRed(d), miss = !fut && !e && !red; // 행사만 적힌 날은 빈칸
          if (e && !e.off) workDays++;
          if (e && !e.off) { sum.sikpan += W.num(e.sikpan); sum.guk += W.num(e.gukJo) + W.num(e.gukCo); sum.bat += W.num(e.bat); }
          const can = !tooOld(d);
          const cls = [red ? 'red' : '', miss ? 'miss' : '', d === date ? 'sel' : '', d === t ? 'today' : '', can ? '' : 'old', fut ? 'fut' : '', e && e.off ? 'offday' : ''].join(' ');
          const v = (k) => W.esc(e && !W.blank(e[k]) ? e[k] : '');
          const wh = '<td class="who">' + W.esc(e ? String(e.author || '').replace(' · 종이 대조', ' (종이)') : '') + '</td>';
          const vals = fut ? '<td colspan="3" class="dg"></td><td class="ls"></td><td class="ls"></td><td class="who"></td>' : e && e.off ? '<td colspan="3" class="mute dg">휴무</td><td class="ls"></td><td class="ls"></td>' + wh :
            miss ? '<td colspan="3" class="blank dg">' + (can ? '빈칸 · 눌러서 적기' : '빈칸') + '</td><td class="ls"></td><td class="ls"></td><td class="who"></td>' :
            '<td class="dg">' + W.esc(e && !W.blank(e.sikpan) ? Number(e.sikpan).toLocaleString('ko-KR') : '') + '</td><td class="dg">' + W.esc(W.guk(e)) + '</td><td class="dg">' + v('bat') + '</td>' +
            '<td class="ls gas">' + v('gas') + (e ? W.gasNote(uses[d], gasPrice) : '') + '</td><td class="ls">' + v('sejae') + '</td>' + wh;
          html += '<tr class="' + cls + '" data-d="' + d + '"><td class="dt">' + pad(i) + '일' + (e && String(e.memo || '').trim() ? '<i class="mm" title="요청사항 있음"></i>' : '') + '</td><td class="dt wd">' + W.weekday(d) + '</td>' + vals + '</tr>';
        }
        tb.innerHTML = html || '<tr><td colspan="8" class="mute">아직 날짜가 없어요.</td></tr>';
        tb.dataset.m = month;
        q('lb-foot').innerHTML = html ? '<tr class="lb-sum"><td colspan="2">합계</td><td>' + W.fmt(sum.sikpan) + '</td><td>' + W.fmt(sum.guk) + '</td><td>' + W.fmt(sum.bat) + '</td><td colspan="3" class="ls">' +
          '<b class="work-days">총 작업일 ' + workDays + '일</b></td></tr>' : '';
        placeEditor(); gasHint();
        if (o.history) f('lb-histList').innerHTML = o.history(date) || '<li class="mute">아직 기록이 없어요.</li>'; // 저장 뒤 고친 기록도 새로
        if (firstShow) { // 처음 열면 오늘(또는 고르던 날) 입력 칸이 바로 보이게
          firstShow = false;
          if (o.scrollFirst !== false) { const row = tb.querySelector('tr[data-d="' + date + '"]'); if (row) { row.scrollIntoView({ block: 'start' }); window.scrollBy(0, -100); } }
        }
        tb.querySelectorAll('tr[data-d]').forEach((tr) => tr.addEventListener('click', async (ev) => {
          if (tr.classList.contains('fut')) { toast('아직 안 온 날이에요'); return; }
          if (tr.classList.contains('old')) { toast('31일 넘은 날은 ' + who('old') + '만 고칠 수 있어요'); return; }
          // 누른 칸에 따라 입력창을 나눠요: 다가감 칸 → 식판~바트만, 가스·세제 칸 → 그 두 칸만, 그 밖 → 모든 칸
          // 칸 순서(cellIndex)로 보면 빈 날·휴무 날은 4칸이 하나로 합쳐져 있어 가스 칸을 눌러도 다가감으로 잘못 열려요 → 칸 이름(class)으로 봐요
          const td = ev.target.closest('td');
          const offDay = tr.querySelector('td.mute') && tr.querySelector('td.mute').textContent === '휴무';
          const mode = offDay || !td ? 'all' : td.classList.contains('dg') ? 'dg' : td.classList.contains('ls') ? 'ls' : 'all';
          if (tr.dataset.d === date) { if (closed) { closed = false; placeEditor(); } setMode(mode); return; }
          if (!(await goDay(tr.dataset.d))) return;
          setMode(mode);
        }));
        if (o.onLoaded) o.onLoaded(month, by);
      } catch (e) { q('lb-hold').appendChild(FORM); tb.innerHTML = '<tr><td colspan="8" class="mute">' + W.esc(e.message) + '</td></tr>'; }
    }
    // 다른 폰·관리자 화면에서 고친 값도 보이게: 이 창을 다시 볼 때 표를 새로 받아요 (적던 내용이 있으면 그대로 둬요)
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !dirty() && tb.dataset.m && el.offsetParent) loadMonth(); });
    window.addEventListener('resize', () => { if (FORM.closest('.lb-wrap')) FORM.style.width = q('lb-wrap').clientWidth + 'px'; });
    if (o.nav !== false) {
      q('lb-prev').addEventListener('click', () => { month = prevOf(month); loadMonth(); });
      q('lb-next').addEventListener('click', () => { const c = W.today().slice(0, 7); month = nextOf(month) > c ? c : nextOf(month); loadMonth(); });
    }

    /* 입력 칸 닫기 (12-16): 적던 게 있으면 한 번 묻고 닫아요 */
    f('lb-close').addEventListener('click', async () => {
      if (dirty() && !(await W.ask('적던 내용이 저장되지 않았어요. 그래도 닫을까요?', { yes: '닫기' }))) return;
      closed = true; loadDay(date); scrollToRow(date); // 고치던 값은 버리고 원래 값으로 되돌려 둬요
    });

    /* ---------- 저장 ---------- */
    f('lb-save').addEventListener('click', async () => {
      if (busy) return;
      const ch = changes();
      if (!Object.keys(ch).length) { toast('바뀐 칸이 없어요'); return; }
      const b = f('lb-save'), t0b = b.textContent;
      busy = true; b.disabled = true; b.textContent = '저장하는 중…';
      try {
        const e = await o.save(date, ch, f('lb-writer').value);
        fill(e);
        f('lb-state').className = 'state done lb-state';
        f('lb-state').textContent = '저장했어요. ' + W.label(date) + ' · ' + (e && e.author || '');
        toast('저장했어요 ✓');
        closed = true; placeEditor(); scrollToRow(date); // 입력 칸 닫고 표로
        loadMonth();
      } catch (e) { alert(e.message); }
      finally { busy = false; b.disabled = false; b.textContent = t0b; }
    });

    return {
      /** 처음 열기: 고르던 날 입력 칸 + 그 달 표 */
      start(d) { if (d) date = d; month = date.slice(0, 7); firstShow = true; delete tb.dataset.m; applyRole(); const p = loadMonth(); loadDay(date); return p; }, // 한 달 불러오기를 먼저 시작해요
      open(d) { if (d.slice(0, 7) !== month) { closed = false; month = d.slice(0, 7); date = d; loadDay(d); loadMonth(); return; } goDay(d).then((ok) => { if (ok) setMode('all'); }); },
      setMonth(ym) { month = ym; return loadMonth(); }, // 고르던 날이 다른 달이면 입력 칸은 숨었다가, 줄을 누르면 열려요
      reload: () => loadMonth(),
      applyRole, dirty, date: () => date, month: () => month, setWriters(ws) { o.writers = ws; applyRole(); },
      setLabel(t) { o.saveLabel = t; f('lb-save').textContent = t; }
    };
  };
})();
