/* 포아브 협업 — '📝 업무 요청' 책갈피 한 화면 (관리자 화면 · 폰 같이 씀, 12-17)
 * 받은 업무 / 작업일지 요청사항 / 업무 지시하기(아랫사람) / 업무 요청하기(윗사람) / 보낸 것
 * Work.ordersPanel({ el, call, canSend, toast, onCount })
 *   call: (kind, payload) => Promise  — kind: 'orders' | 'orderSend' | 'orderMark' | 'orderDelete'
 *   onCount(n): 아직 '확인' 안 한 받은 업무 수 (책갈피 빨간 숫자)
 */
(function () {
  const W = window.Work;
  W.ordersPanel = (o) => {
    const el = o.el, E = W.esc, toast = o.toast || (() => {});
    let data = { inbox: [], sent: [], targets: [], me: '' };
    const QUICK = ['세제가 없어요', '화장지가 없어요', '핸드타올이 없어요', '핸드워시가 없어요', '수세미가 없어요', '고무장갑이 없어요'];
    const sendCard = (k, title, hint, ph) =>
      '<section class="card op-send" data-k="' + k + '" hidden><h2 style="font-size:17px">' + title + ' <span class="mute small">' + hint + '</span></h2>' +
        (k === 'req' ? '<div class="qk-chips">' + QUICK.map((t) => '<button type="button" class="qk" data-t="' + t + '">' + t + '</button>').join('') + '</div>' : '') +
        '<div class="field" style="margin-top:10px"><label>받는 사람 <span class="mute small">(여러 명 골라도 돼요)</span></label><div class="op-to"></div></div>' +
        '<div class="field" style="margin-top:10px"><label>' + (k === 'req' ? '요청할 내용' : '할 일') + '</label><textarea class="op-text" maxlength="500" placeholder="' + ph + '"></textarea></div>' +
        '<div class="field" style="margin-top:10px"><label>언제까지 <span class="mute small">(없으면 비워 두세요)</span></label><input type="date" class="op-due"></div>' +
        '<button class="btn op-go" type="button" style="margin-top:14px">' + (k === 'req' ? '요청 보내기' : '지시 보내기') + '</button></section>';
    el.innerHTML =
      '<section class="card op-inbox"><h2 class="ib-h">📌 받은 업무 <b class="op-count"></b></h2><ul class="olist op-ibList"></ul>' +
        '<details class="op-done" hidden><summary class="op-doneSum"></summary><ul class="olist op-doneList"></ul></details></section>' +
      '<section class="card op-memo" hidden><h2 class="ib-h">💬 작업일지 요청사항 <b class="op-memoCount"></b></h2><ul class="olist op-memoList"></ul></section>' +
      sendCard('ord', '📝 업무 지시하기', '(아랫사람에게)', '예: 내일 아침 바트 세척기 필터 청소해 주세요') +
      sendCard('req', '🙋 업무 요청하기', '(윗사람에게)', '예: 세제가 다 떨어졌어요. 2통 주문 부탁드려요') +
      '<section class="card op-sentBox"><h2 style="font-size:17px">보낸 지시·요청 <span class="mute small">(지난 30일)</span></h2><ul class="olist op-sent"></ul></section>';
    const box = (k) => el.querySelector('.op-send[data-k="' + k + '"]');
    const q = (c) => el.querySelector('.' + c);
    const short = (at) => (at || '').slice(5, 16).replace('-', '/');
    const dueTxt = (x) => x.due ? '<span class="due' + (x.due < W.today() ? ' late' : '') + '">기한 ' + x.due.slice(5).replace('-', '/') + '</span>' : '';
    const mark = (x) => (x.marks || {})[data.me] || {};
    const tag = (x) => '<span class="okind ' + (x.kind === 'req' ? 'req' : 'ord') + '">' + (x.kind === 'req' ? '요청' : '지시') + '</span>';
    const unread = () => data.inbox.filter((x) => !mark(x).s).length;
    // 12-17 대표님: 작업일지에 적힌 요청사항(예: 세제 2통)도 여기 맨 위에, 확인 전엔 '새' 표시 + 책갈피 숫자
    const SEEN = 'work.memoSeen', sig = (x) => x.date + '|' + String(x.memo).trim();
    const seenList = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } };
    let memos = [], notice = null;
    const mdw = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + ' ' + W.weekday(d);
    function noticeHtml(n) {
      const lines = [];
      if (n.needLast) lines.push('지난주(' + mdw(n.lastDay) + ') 위생검사가 빠졌어요. 이번 주에 꼭 함께 해 주세요.');
      if (n.needWeek) lines.push(n.weekDay === n.today ? '오늘은 위생검사 날이에요. 써모라벨·잔류세제·외관 검사를 해 주세요.' : '이번 주(' + mdw(n.weekDay) + ') 위생검사가 아직이에요. 이번 주 안에 꼭 해 주세요.');
      if (n.needAtp) lines.push('이달 ATP 오염도 검사(한 달에 한 번)가 아직이에요.');
      if (!lines.length) return '';
      return '<li class="oitem notice"><p class="otext">📢 위생검사 안내</p><ul class="nt-list">' + lines.map((x) => '<li>' + E(x) + '</li>').join('') + '</ul>' +
        '<p class="ometa">위생검사는 매주 한 번 해야 해요 · 자동 안내</p>' + (o.onHygGo ? '<div class="obtns"><button type="button" class="mini-btn go op-hygGo">🧼 위생검사일지로 가기</button></div>' : '') + '</li>';
    }
    const freshMemos = () => { if (o.memoAlert && !o.memoAlert()) return []; const sn = seenList(); return memos.filter((x) => sn.indexOf(sig(x)) < 0); };
    const WD = '일월화수목금토';
    const dLabel = (d) => d === W.today() ? '오늘' : (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + ' (' + WD[new Date(d + 'T00:00:00').getDay()] + ')';
    function renderMemos() {
      const box = q('op-memo'); box.hidden = !memos.length;
      const fr = freshMemos();
      q('op-memoCount').innerHTML = memos.length + '건' + (fr.length ? ' <span class="ob-new">새 요청 ' + fr.length + '</span>' : '');
      q('op-memoList').innerHTML = memos.map((x) => '<li class="oitem' + (fr.indexOf(x) >= 0 ? ' unread' : '') + '"><p class="otext">' + E(x.memo) + '</p>' +
        '<p class="ometa">' + dLabel(x.date) + ' 작업일지' + (x.author ? ' · ' + E(x.author) : '') + '</p></li>').join('') +
        (fr.length ? '<li style="padding-top:10px"><button type="button" class="mini-btn go op-memoOk">✓ 확인했어요</button></li>' : '');
      const ok = q('op-memoOk');
      if (ok) ok.addEventListener('click', () => { localStorage.setItem(SEEN, JSON.stringify(seenList().concat(fr.map(sig)).slice(-300))); renderMemos(); toast('확인했어요 ✓'); });
      count();
    }
    function count() { if (o.onCount) o.onCount(unread() + freshMemos().length, data); }

    function render() {
      const open = data.inbox.filter((x) => mark(x).s !== 'done'), done = data.inbox.filter((x) => mark(x).s === 'done');
      const n = unread();
      q('op-count').innerHTML = (open.length ? open.length + '건' : '') + (n ? ' <span class="ob-new">미확인 ' + n + '</span>' : '');
      // 12-17 대표님: 위생검사를 빠뜨렸으면 받은 업무 맨 위에 안내 글
      const nt = notice ? noticeHtml(notice) : '';
      q('op-ibList').innerHTML = nt + (open.length ? open.map((x) => '<li class="oitem' + (mark(x).s === 'ok' ? ' seen' : ' unread') + '"><p class="otext">' + E(x.text) + '</p>' +
        '<p class="ometa">' + E(x.from) + ' → ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x) + '</p>' +
        '<div class="obtns"><button type="button" class="mini-btn" data-id="' + x.id + '" data-s="ok"' + (mark(x).s === 'ok' ? ' disabled' : '') + '>' + (mark(x).s === 'ok' ? '확인함 ✓' : '확인했어요') + '</button>' +
        '<button type="button" class="mini-btn go" data-id="' + x.id + '" data-s="done">다 했어요</button></div></li>').join('') : (nt ? '' : '<li class="mute small" style="padding:6px 2px">새로 받은 업무가 없어요.</li>'));
      const hg = q('op-ibList').querySelector('.op-hygGo'); if (hg && o.onHygGo) hg.addEventListener('click', o.onHygGo);
      q('op-done').hidden = !done.length;
      q('op-doneSum').textContent = '다 한 업무 ' + done.length + '건';
      q('op-doneList').innerHTML = done.map((x) => '<li class="oitem done"><p class="otext">' + E(x.text) + '</p><p class="ometa">' + E(x.from) + ' · ' + short(x.at) + ' · 완료 ' + short(mark(x).at) +
        ' <button type="button" class="link-btn" data-id="' + x.id + '" data-s="">되돌리기</button></p></li>').join('');
      q('op-inbox').querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => act('orderMark', { id: b.dataset.id, state: b.dataset.s },
        b.dataset.s === 'done' ? '완료로 표시했어요 ✓' : b.dataset.s === 'ok' ? '확인했어요 ✓' : '되돌렸어요')));
      // 지시하기(아랫사람) · 요청하기(윗사람) — 받는 사람은 체크로 여러 명 (12-17)
      const canOrd = (o.canSend ? o.canSend() : true) && (data.targets || []).length;
      drawTo('ord', canOrd ? data.targets : []);
      drawTo('req', (o.canRequest ? o.canRequest() : true) ? (data.upTargets || []) : []);
      q('op-sentBox').hidden = !data.sent.length && box('ord').hidden && box('req').hidden;
      const st = { ok: '확인', done: '완료' };
      q('op-sent').innerHTML = data.sent.length ? data.sent.map((x) => {
        const ms = x.members || [], nDone = ms.filter((nm) => ((x.marks || {})[nm] || {}).s === 'done').length;
        return '<li class="oitem' + (ms.length && nDone === ms.length ? ' done' : '') + '"><p class="otext">' + tag(x) + E(x.text) + '</p>' +
          '<p class="ometa">→ ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x) + ' · <b>' + nDone + '/' + ms.length + ' 완료</b></p>' +
          '<p class="ochips">' + ms.map((nm) => { const m = (x.marks || {})[nm] || {}; return '<span class="ochip ' + (m.s || 'wait') + '">' + E(nm) + ' ' + (st[m.s] || '대기') + '</span>'; }).join('') + '</p>' +
          '<button type="button" class="link-btn" data-del="' + x.id + '">지우기</button></li>';
      }).join('') : '<li class="mute small" style="padding:6px 2px">아직 보낸 요청이 없어요.</li>';
      q('op-sent').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await W.ask('이 요청을 지울까요? 받은 사람 화면에서도 사라져요.', { yes: '지우기', danger: true }))) return;
        act('orderDelete', { id: b.dataset.del }, '지웠어요');
      }));
      count();
    }
    function drawTo(k, list) {
      const b = box(k); b.hidden = !list.length; if (!list.length) return;
      const wrap = b.querySelector('.op-to'), was = picked(k);
      let html = '', grp = '';
      list.forEach((t) => {
        const isG = t.to.indexOf('role:') === 0;
        if (isG) grp = t.to;
        html += '<label class="to-pick' + (isG ? ' grp' : '') + '"' + (!isG && grp ? ' data-grp="' + E(grp) + '"' : '') + '><input type="checkbox" value="' + E(t.to) + '"' + (was.indexOf(t.to) >= 0 ? ' checked' : '') + '> ' + E(t.label) + '</label>';
      });
      wrap.innerHTML = html;
      const sync = () => wrap.querySelectorAll('[data-grp]').forEach((l) => { // 전체를 고르면 그 안의 개인은 자동 포함
        const on = wrap.querySelector('input[value="' + l.dataset.grp + '"]').checked, i = l.querySelector('input');
        i.disabled = on; l.classList.toggle('inc', on); if (on) i.checked = false;
      });
      wrap.querySelectorAll('input').forEach((i) => i.addEventListener('change', sync)); sync();
    }
    const picked = (k) => Array.from(box(k).querySelectorAll('.op-to input:checked')).map((i) => i.value);
    async function act(kind, p, msg) {
      try {
        const r = await o.call(kind, p);
        if (!r.ok) throw new Error(r.error);
        data = Object.assign(data, r); render(); if (msg) toast(msg);
        return true;
      } catch (e) { alert(e.message); return false; }
    }
    ['ord', 'req'].forEach((k) => {
      const b = box(k), go = b.querySelector('.op-go'), tx = b.querySelector('.op-text'), du = b.querySelector('.op-due');
      du.min = W.today();
      b.querySelectorAll('.qk').forEach((c) => c.addEventListener('click', () => { // 자주 쓰는 요청: 눌러서 내용에 넣기
        const cur = tx.value.trim(); tx.value = cur ? cur + ', ' + c.dataset.t : c.dataset.t; tx.focus();
      }));
      go.addEventListener('click', async () => {
        const tos = picked(k), text = tx.value.trim();
        if (!tos.length) { alert('받는 사람을 골라 주세요.'); return; }
        if (!text) { alert((k === 'req' ? '요청할 내용' : '할 일') + '을 적어 주세요.'); tx.focus(); return; }
        const lab = go.textContent; go.disabled = true; go.textContent = '보내는 중…';
        if (await act('orderSend', { tos, text, due: du.value, kind: k }, (k === 'req' ? '요청' : '지시') + '을 보냈어요 ✓ (' + tos.length + '곳)')) {
          tx.value = ''; du.value = ''; b.querySelectorAll('.op-to input').forEach((i) => { i.checked = false; i.disabled = false; }); b.querySelectorAll('.to-pick').forEach((l) => l.classList.remove('inc'));
        }
        go.disabled = false; go.textContent = lab;
      });
    });
    const api = {
      async load() {
        try { const r = await o.call('orders', {}); if (r.ok) { data = Object.assign(data, r); render(); } } catch (e) { /* 못 불러와도 다른 화면은 그대로 */ }
        this.loadMemos();
      },
      async loadMemos() {
        if (!o.memos || (o.showMemos && !o.showMemos())) { memos = []; renderMemos(); return; }
        try {
          const list = await o.memos();
          memos = (list || []).filter((x) => String(x.memo || '').trim()).sort((a, b) => b.date < a.date ? -1 : 1); // 최근 날짜가 위로
          renderMemos();
        } catch (e) { /* 그대로 */ }
      },
      set(r) { data = Object.assign(data, r); render(); },
      notice(n) { notice = n; render(); }
    };
    return api;
  };
})();
