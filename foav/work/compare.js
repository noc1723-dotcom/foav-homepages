/* 한 달 종이 일지 대조 — 팀장(작업자 화면)과 관리자 화면이 같이 씁니다.
 *
 * Work.compare({
 *   el,                        // 그릴 자리
 *   months: ['2026-11','2026-12'], month: '2026-12',
 *   read:  (month, base64) => 서버 답 { ok, photo, paper, entries },
 *   apply: (month, { changes, photo, diffCount }) => 서버 답 { ok, fixed },
 *   onClose, onDone
 * })
 */
(() => {
  const W = window.Work;
  const KEYS = ['sikpan', 'gukCo', 'bat', 'gas', 'sejae']; // 국그릇은 한 칸(gukCo) — 12-16
  const NAME = { sikpan: '식판', gukJo: '국그릇(예전 조식)', gukCo: '국그릇', bat: '바트', gas: '가스', sejae: '세제 재고', off: '휴무' };
  const pad = (n) => String(n).padStart(2, '0');
  const norm = (v) => {
    if (W.blank(v)) return '';
    const s = String(v).replace(/[,\s]/g, '');
    return /^\d+(\.\d+)?$/.test(s) ? String(Number(s)) : s;
  };
  const show = (v) => (v === '' ? '빈칸' : /^\d+(\.\d+)?$/.test(v) ? Number(v).toLocaleString('ko-KR') : v);
  const mLabel = (m) => Number(m.slice(5, 7)) + '월';

  function shrink(file) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 2400, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('사진을 열 수 없어요. 다시 찍어 주세요.')); };
      img.src = url;
    });
  }

  /** 입력값과 종이를 날짜별로 비교 */
  function diffMonth(month, entries, paper) {
    const y = +month.slice(0, 4), m = +month.slice(5, 7);
    const byDate = {}; (entries || []).forEach((e) => { byDate[e.date] = e; });
    const byDay = {}; (paper.rows || []).forEach((r) => { byDay[r.day] = r; });
    const days = [], same = [], onlyInput = [];
    for (let d = 1; d <= W.daysIn(y, m); d++) {
      const date = month + '-' + pad(d), e = byDate[date], p = byDay[d];
      if (!e && !p) continue;
      const eOff = !!(e && e.off), pOff = !!(p && p.off);
      const eHas = !!e && KEYS.some((k) => norm(e[k]) !== '');
      if (!p) { if (eHas || eOff) onlyInput.push(date); continue; }
      const items = [];
      if (pOff && !eOff) items.push({ f: 'off', kind: eHas ? 'conflict' : 'missing', iv: eHas ? '작업함' : '빈칸', pv: '휴무', set: true, on: !eHas });
      if (!pOff) {
        KEYS.forEach((k) => {
          const iv = eOff ? '' : norm(e && e[k]), pv = norm(p[k]);
          if (iv === pv) return;
          const kind = iv === '' ? 'missing' : pv === '' ? 'paperBlank' : 'conflict';
          items.push({ f: k, kind, iv, pv, set: pv, orig: pv, on: kind === 'missing', unclear: (p.unclear || []).indexOf(k) >= 0 });
        });
      }
      if (items.length) days.push({ date, items, inputMissing: !e, eOff });
      else same.push(date);
    }
    return { days, same, onlyInput };
  }

  W.compare = function (o) {
    const el = o.el;
    let month = o.month, busy = false, photoUrl = '', result = null;

    el.innerHTML =
      '<section class="card cmp">' +
      '  <div class="cmp-head"><h2>한 달 종이 일지 대조</h2><button type="button" class="btn ghost sm" data-x>닫기</button></div>' +
      '  <div class="seg" data-months></div>' +
      '  <p class="small mute" style="margin:10px 0 0">손으로 쓴 한 달 표를 찍으면, 그동안 폰으로 입력한 숫자와 한 칸씩 맞춰 봐요. 다른 곳만 골라서 보여 드려요.</p>' +
      '  <ul class="tips small"><li>표 전체(제목부터 요청사항까지)가 화면에 꽉 차게</li><li>위에서 똑바로, 그림자·빛 반사 없이</li></ul>' +
      '  <input type="file" accept="image/*" hidden data-file>' +
      '  <button type="button" class="btn photo-btn" data-shot></button>' +
      '  <div class="cmp-wait" data-wait hidden aria-live="polite">' +
'    <div class="cw-pic"><img alt="" data-wimg><i class="cw-scan"></i></div>' +
'    <div class="cw-txt"><b data-wstage>사진 올리는 중</b><span class="cw-dots"><i></i><i></i><i></i></span>' +
'      <div class="cw-bar"><i data-wbar></i></div>' +
'      <small data-wtime>0초 · 보통 30초~1분 걸려요</small></div>' +
'  </div>' +
'  <p class="msg" data-msg role="status"></p>' +
      '</section>' +
      '<div data-result></div>';
    const q = (s) => el.querySelector(s);

    function drawMonths() {
      const box = q('[data-months]');
      box.innerHTML = o.months.map((m) => '<button type="button" data-m="' + m + '" aria-pressed="' + (m === month) + '">' + Number(m.slice(0, 4)) + '년 ' + mLabel(m) + '</button>').join('');
      box.hidden = o.months.length < 2;
      box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
        if (busy) return;
        month = b.dataset.m; result = null; q('[data-result]').innerHTML = ''; q('[data-msg]').textContent = '';
        drawMonths();
      }));
      q('[data-shot]').textContent = '📷 ' + mLabel(month) + ' 종이 일지 찍기';
    }
    drawMonths();

    q('[data-x]').addEventListener('click', () => { if (!busy && o.onClose) o.onClose(); });
    q('[data-shot]').addEventListener('click', () => { if (!busy) q('[data-file]').click(); });
    q('[data-file]').addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      const msg = q('[data-msg]'), btn = q('[data-shot]');
      busy = true; btn.disabled = true; btn.hidden = true;
      msg.className = 'msg'; msg.textContent = '화면을 끄지 말고 기다려 주세요.';
      q('[data-result]').innerHTML = '';
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      photoUrl = URL.createObjectURL(file);
      const stopWait = wait(photoUrl);
      try {
        const dataUrl = await shrink(file);
        const r = await o.read(month, dataUrl.split(',')[1]);
        if (!r.ok) throw new Error(r.error);
        result = { photo: r.photo, paper: r.paper, entries: r.entries, diff: diffMonth(month, r.entries, r.paper) };
        msg.textContent = '';
        drawResult();
      } catch (e) {
        msg.className = 'msg err'; msg.textContent = e.message;
      } finally {
        stopWait();
        busy = false; btn.disabled = false; btn.hidden = false; btn.textContent = '📷 다시 찍기';
      }
    });

    /** 읽는 동안: 사진 위로 훑는 줄, 단계 글, 시간, 차오르는 막대 */
    function wait(src) {
      const box = q('[data-wait]'), t0 = Date.now();
      q('[data-wimg]').src = src; box.hidden = false;
      const STAGES = [[0, '사진 올리는 중'], [4, '표 모양 찾는 중'], [10, '날짜별로 숫자 읽는 중'], [32, '입력한 숫자와 맞춰 보는 중'], [60, '거의 다 됐어요. 글씨가 많으면 조금 더 걸려요']];
      const tick = () => {
        const s = (Date.now() - t0) / 1000;
        q('[data-wstage]').textContent = STAGES.filter((x) => s >= x[0]).pop()[1];
        q('[data-wbar]').style.width = (96 * (1 - Math.exp(-s / 22))).toFixed(1) + '%';
        q('[data-wtime]').textContent = Math.floor(s) + '초 · 보통 30초~1분 걸려요';
      };
      tick();
      const id = setInterval(tick, 500);
      return () => { clearInterval(id); q('[data-wbar]').style.width = '100%'; box.hidden = true; };
    }

    const rowHtml = (it, di, ii, d) => {
      const first = ii === 0;
      const dl = first ? '<span class="dt' + (W.isRed(d.date) ? ' red' : '') + '">' + W.esc(W.label(d.date).replace(/^(\d+)월 (\d+)일/, '$1/$2')) +
        (d.inputMissing ? '<small class="tag no">입력 안 됨</small>' : d.eOff ? '<small class="tag rest">휴무 입력</small>' : '') + '</span>' : '<span class="dt"></span>';
      const can = it.kind !== 'paperBlank' && it.kind !== 'same';
      const note = it.edited ? ' <em class="ed">✏️ 직접 고침 · 읽은 값 ' + W.esc(show(it.orig)) + '</em>' : it.unclear ? ' <em>⚠ 글씨 흐림</em>' : '';
      const pv = it.f === 'off' ? W.esc(show(it.pv))
        : '<button type="button" class="pv-edit" data-edit="' + di + '.' + ii + '" aria-label="' + NAME[it.f] + ' 종이 값 고치기">' + W.esc(show(it.pv)) + '<i>✏️</i></button>';
      return '<label class="cmp-row ' + it.kind + (first ? ' first' : '') + '" data-row="' + di + '.' + ii + '">' +
        (can ? '<input type="checkbox" data-di="' + di + '" data-ii="' + ii + '"' + (it.on ? ' checked' : '') + '>' : '<span class="nobox">' + (it.kind === 'same' ? '✓' : '') + '</span>') +
        dl + '<span class="f">' + NAME[it.f] + note + (it.kind === 'same' ? ' <em class="ok">입력과 같아졌어요</em>' : '') + '</span>' +
        '<span class="v"><small>입력</small>' + W.esc(show(it.iv)) + '</span>' +
        '<span class="v pp"><small>종이</small>' + pv + '</span>' +
        '</label>';
    };

    /** 종이 값(카메라가 읽은 값)을 눌러 바로 고치기 */
    function editPaper(btn) {
      const [di, ii] = btn.dataset.edit.split('.').map(Number), it = result.diff.days[di].items[ii];
      const inp = document.createElement('input');
      inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'pv-input'; inp.value = it.pv;
      inp.setAttribute('aria-label', NAME[it.f] + ' 종이 값');
      btn.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const finish = (save) => {
        if (done) return; done = true;
        if (save) {
          const v = norm(inp.value);
          if (v !== '' && !/^\d+(\.\d+)?$/.test(v)) { alert('숫자만 넣어 주세요.'); done = false; inp.focus(); return; }
          if (v !== it.pv) {
            it.pv = v; it.set = v; it.edited = v !== it.orig;
            it.kind = v === it.iv ? 'same' : it.iv === '' ? 'missing' : v === '' ? 'paperBlank' : 'conflict';
            it.on = it.kind === 'missing' || it.kind === 'conflict'; // 직접 고친 값은 그대로 쓰겠다는 뜻이라 체크해 둬요
          }
        }
        drawResult(true);
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      inp.addEventListener('blur', () => finish(true));
      inp.addEventListener('click', (e) => e.preventDefault());
    }

    function drawResult(keep) {
      const { diff, paper } = result;
      const conflicts = diff.days.reduce((n, d) => n + d.items.filter((i) => i.kind === 'conflict').length, 0);
      const missing = diff.days.reduce((n, d) => n + d.items.filter((i) => i.kind === 'missing').length, 0);
      const blank = diff.days.reduce((n, d) => n + d.items.filter((i) => i.kind === 'paperBlank').length, 0);
      result.diffCount = conflicts + missing + blank + diff.onlyInput.length;
      const stat = (k, v, cls) => '<div class="stat ' + (cls || '') + '"><span>' + k + '</span><b>' + v + '</b></div>';

      let h = '<section class="card">' +
        '<div class="cmp-top"><a href="' + photoUrl + '" target="_blank" rel="noopener"><img src="' + photoUrl + '" alt="찍은 종이 일지"></a>' +
        '<div><b>' + W.esc(paper.title || mLabel(month) + ' 작업 일지') + '</b><br><span class="small mute">종이에서 ' + (paper.rows || []).length + '줄을 읽었어요.</span>' +
        (paper.note ? '<p class="small cmp-note">' + W.esc(paper.note) + '</p>' : '') + '</div></div>' +
        '<div class="stats cmp-stats">' +
        stat('똑같은 날', diff.same.length + '일', 'good') +
        stat('숫자가 다른 곳', conflicts + '곳', conflicts ? 'warn' : '') +
        stat('입력 안 된 곳', missing + '곳', missing ? 'warn' : '') +
        stat('종이엔 없는 곳', (blank + diff.onlyInput.length) + '곳', '') +
        '</div></section>';

      if (!diff.days.length && !diff.onlyInput.length) {
        h += '<section class="card"><p class="state done" style="margin:0">입력한 숫자와 종이가 모두 같아요. 아래 [대조 마치기]를 눌러 주세요.</p></section>';
      }

      if (diff.days.length) {
        const cnt = diff.days.reduce((n, d) => n + d.items.length, 0);
        h += '<section class="card cmp-list"><h3>다른 곳 ' + cnt + '곳 <small class="mute">· ' + diff.days.length + '일</small></h3>' +
          '<div class="cmp-row cl-head"><span></span><span class="dt">날짜</span><span class="f">항목</span><span class="v">입력</span><span class="v">종이 ✏️</span></div>';
        diff.days.forEach((d, di) => d.items.forEach((it, ii) => { h += rowHtml(it, di, ii, d); }));
        if (diff.days.some((d) => d.items.some((i) => i.kind === 'paperBlank'))) h += '<p class="small mute" style="margin:8px 0 0">종이 칸이 비어 있는 곳은 입력값을 그대로 둬요.</p>';
        h += '</section>';
      }

      if (diff.onlyInput.length) {
        h += '<section class="card"><h3>종이엔 안 적힌 날</h3><p class="small mute" style="margin:4px 0 8px">폰으로는 입력했는데 종이에는 빈 줄이에요. 입력값은 그대로 둬요.</p>' +
          '<div class="chips">' + diff.onlyInput.map((d) => '<span class="chip">' + W.esc(W.label(d)) + '</span>').join('') + '</div></section>';
      }

      const memos = (result.entries || []).filter((e) => e.memo).map((e) => e.date.slice(5).replace('-', '/') + ' ' + e.memo);
      if (paper.memo || memos.length) {
        h += '<section class="card"><h3>요청사항 비교</h3><div class="cmp-memo"><div><small>종이</small><p>' + W.esc(paper.memo || '없음') + '</p></div>' +
          '<div><small>입력</small><p>' + (memos.length ? memos.map(W.esc).join('<br>') : '없음') + '</p></div></div>' +
          '<p class="small mute" style="margin:6px 0 0">요청사항은 자동으로 바꾸지 않아요. 빠진 게 있으면 그날 화면에서 적어 주세요.</p></section>';
      }

      if (diff.same.length) {
        h += '<details class="card cmp-same"><summary>똑같은 날 ' + diff.same.length + '일 보기</summary><div class="chips">' +
          diff.same.map((d) => '<span class="chip">' + W.esc(W.label(d).replace(/^\d+월 /, '')) + '</span>').join('') + '</div></details>';
      }

      h += '<div class="cmp-bar"><button type="button" class="btn" data-apply></button><p class="small mute" style="margin:6px 0 0;text-align:center">종이 숫자를 잘못 읽었으면 그 숫자를 눌러 바로 고치세요. 체크한 곳만 종이 숫자로 바뀌고, 누가 고쳤는지는 기록에 남아요.</p></div>';
      const box = q('[data-result]');
      box.innerHTML = h;
      box.querySelectorAll('input[type=checkbox]').forEach((c) => c.addEventListener('change', () => {
        result.diff.days[+c.dataset.di].items[+c.dataset.ii].on = c.checked; label();
      }));
      box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); editPaper(b); }));
      box.querySelector('[data-apply]').addEventListener('click', apply);
      label();
      if (!keep) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /** 다른 곳 하나하나와 그 처리(종이대로 고침 / 입력 그대로 / 종이엔 없음) — 이력으로 남겨요 */
    function decisions() {
      const out = [];
      result.diff.days.forEach((d) => d.items.forEach((it) => {
        out.push({ d: d.date, f: it.f, iv: it.iv === undefined ? '' : String(it.iv), pv: it.pv === undefined ? '' : String(it.pv),
          act: it.kind === 'paperBlank' ? 'blank' : it.kind !== 'same' && it.on ? 'fix' : 'keep', unclear: !!it.unclear,
          read: it.edited ? String(it.orig) : undefined });
      }));
      result.diff.onlyInput.forEach((d) => out.push({ d, f: '', iv: '입력 있음', pv: '종이 빈 줄', act: 'blank' }));
      return out;
    }
    function picked() {
      const changes = {}; let n = 0;
      result.diff.days.forEach((d) => d.items.forEach((it) => {
        if (!it.on || it.kind === 'paperBlank' || it.kind === 'same') return;
        changes[d.date] = changes[d.date] || {};
        changes[d.date][it.f] = it.set;
        if (it.f !== 'off' && d.eOff) changes[d.date].off = false; // 휴무로 입력된 날에 숫자를 넣으면 휴무를 풀어요
        n++;
      }));
      return { changes, n };
    }
    function label() {
      const { n } = picked();
      q('[data-apply]').textContent = n ? '체크한 ' + n + '곳 종이대로 고치고 대조 마치기' : '고칠 곳 없음 · 대조 마치기';
    }

    async function apply() {
      if (busy) return;
      const { changes, n } = picked();
      if (n && !(await W.ask(n + '곳을 종이 숫자로 바꿀까요?', { yes: '바꾸기' }))) return;
      const b = q('[data-apply]');
      busy = true; b.disabled = true; b.textContent = '저장하는 중…';
      try {
        const r = await o.apply(month, { changes, photo: result.photo, diffCount: result.diffCount, items: decisions() });
        if (!r.ok) throw new Error(r.error);
        q('[data-result]').innerHTML = '<section class="card"><p class="state done" style="margin:0">' + mLabel(month) + ' 종이 대조를 마쳤어요. ' +
          (r.fixed ? r.fixed + '곳을 종이대로 고쳤어요.' : '고친 곳은 없어요.') + '</p></section>';
        result = null;
        if (o.onDone) o.onDone(r);
      } catch (e) { alert(e.message); label(); }
      finally { busy = false; b.disabled = false; }
    }
  };
})();
