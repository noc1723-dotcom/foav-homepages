/* 포아브 협업 — 업무 지시 한 화면 (관리자 화면 '📝 업무 지시' 책갈피 · 폰 책갈피가 같이 씀, 12-17)
 * Work.ordersPanel({ el, call, canSend, toast, onCount })
 *   call: (kind, payload) => Promise  — kind: 'orders' | 'orderSend' | 'orderMark' | 'orderDelete'
 *   onCount(n): 아직 '확인' 안 한 받은 업무 수 (책갈피 빨간 숫자)
 */
(function () {
  const W = window.Work;
  W.ordersPanel = (o) => {
    const el = o.el, E = W.esc, toast = o.toast || (() => {});
    let data = { inbox: [], sent: [], targets: [], me: '' };
    el.innerHTML =
      '<section class="card op-inbox"><h2 class="ib-h">📌 받은 업무 <b class="op-count"></b></h2><ul class="olist op-ibList"></ul>' +
        '<details class="op-done" hidden><summary class="op-doneSum"></summary><ul class="olist op-doneList"></ul></details></section>' +
      '<section class="card op-send"><h2 style="font-size:17px">📝 업무 지시하기</h2>' +
        '<div class="field" style="margin-top:10px"><label>받는 사람</label><select class="op-to"></select></div>' +
        '<div class="field" style="margin-top:10px"><label>할 일</label><textarea class="op-text" maxlength="500" placeholder="예: 내일 아침 바트 세척기 필터 청소해 주세요"></textarea></div>' +
        '<div class="field" style="margin-top:10px"><label>언제까지 <span class="mute small">(없으면 비워 두세요)</span></label><input type="date" class="op-due"></div>' +
        '<button class="btn op-go" type="button" style="margin-top:14px">보내기</button></section>' +
      '<section class="card op-sentBox"><h2 style="font-size:17px">보낸 지시 <span class="mute small">(지난 30일)</span></h2><ul class="olist op-sent"></ul></section>';
    const q = (c) => el.querySelector('.' + c);
    const short = (at) => (at || '').slice(5, 16).replace('-', '/');
    const dueTxt = (x) => x.due ? '<span class="due' + (x.due < W.today() ? ' late' : '') + '">기한 ' + x.due.slice(5).replace('-', '/') + '</span>' : '';
    const mark = (x) => (x.marks || {})[data.me] || {};
    const unread = () => data.inbox.filter((x) => !mark(x).s).length;

    function render() {
      const open = data.inbox.filter((x) => mark(x).s !== 'done'), done = data.inbox.filter((x) => mark(x).s === 'done');
      const n = unread();
      q('op-count').innerHTML = (open.length ? open.length + '건' : '') + (n ? ' <span class="ob-new">미확인 ' + n + '</span>' : '');
      q('op-ibList').innerHTML = open.length ? open.map((x) => '<li class="oitem' + (mark(x).s === 'ok' ? ' seen' : ' unread') + '"><p class="otext">' + E(x.text) + '</p>' +
        '<p class="ometa">' + E(x.from) + ' → ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x) + '</p>' +
        '<div class="obtns"><button type="button" class="mini-btn" data-id="' + x.id + '" data-s="ok"' + (mark(x).s === 'ok' ? ' disabled' : '') + '>' + (mark(x).s === 'ok' ? '확인함 ✓' : '확인했어요') + '</button>' +
        '<button type="button" class="mini-btn go" data-id="' + x.id + '" data-s="done">다 했어요</button></div></li>').join('') : '<li class="mute small" style="padding:6px 2px">새로 받은 업무가 없어요.</li>';
      q('op-done').hidden = !done.length;
      q('op-doneSum').textContent = '다 한 업무 ' + done.length + '건';
      q('op-doneList').innerHTML = done.map((x) => '<li class="oitem done"><p class="otext">' + E(x.text) + '</p><p class="ometa">' + E(x.from) + ' · ' + short(x.at) + ' · 완료 ' + short(mark(x).at) +
        ' <button type="button" class="link-btn" data-id="' + x.id + '" data-s="">되돌리기</button></p></li>').join('');
      q('op-inbox').querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => act('orderMark', { id: b.dataset.id, state: b.dataset.s },
        b.dataset.s === 'done' ? '완료로 표시했어요 ✓' : b.dataset.s === 'ok' ? '확인했어요 ✓' : '되돌렸어요')));
      // 지시하기 (보낼 수 있는 사람만)
      const canSend = (o.canSend ? o.canSend() : true) && (data.targets || []).length;
      q('op-send').hidden = !canSend; q('op-sentBox').hidden = !canSend && !data.sent.length;
      const cur = q('op-to').value;
      q('op-to').innerHTML = (data.targets || []).map((t) => '<option value="' + E(t.to) + '">' + E(t.label) + '</option>').join('');
      if (cur) q('op-to').value = cur;
      const st = { ok: '확인', done: '완료' };
      q('op-sent').innerHTML = data.sent.length ? data.sent.map((x) => {
        const ms = x.members || [], nDone = ms.filter((nm) => ((x.marks || {})[nm] || {}).s === 'done').length;
        return '<li class="oitem' + (ms.length && nDone === ms.length ? ' done' : '') + '"><p class="otext">' + E(x.text) + '</p>' +
          '<p class="ometa">→ ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x) + ' · <b>' + nDone + '/' + ms.length + ' 완료</b></p>' +
          '<p class="ochips">' + ms.map((nm) => { const m = (x.marks || {})[nm] || {}; return '<span class="ochip ' + (m.s || 'wait') + '">' + E(nm) + ' ' + (st[m.s] || '대기') + '</span>'; }).join('') + '</p>' +
          '<button type="button" class="link-btn" data-del="' + x.id + '">지우기</button></li>';
      }).join('') : '<li class="mute small" style="padding:6px 2px">아직 보낸 지시가 없어요.</li>';
      q('op-sent').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await W.ask('이 지시를 지울까요? 받은 사람 화면에서도 사라져요.', { yes: '지우기', danger: true }))) return;
        act('orderDelete', { id: b.dataset.del }, '지웠어요');
      }));
      if (o.onCount) o.onCount(n, data);
    }
    async function act(kind, p, msg) {
      try {
        const r = await o.call(kind, p);
        if (!r.ok) throw new Error(r.error);
        data = Object.assign(data, r); render(); if (msg) toast(msg);
        return true;
      } catch (e) { alert(e.message); return false; }
    }
    q('op-due').min = W.today();
    q('op-go').addEventListener('click', async () => {
      const to = q('op-to').value, text = q('op-text').value.trim();
      if (!to) { alert('받는 사람을 골라 주세요.'); return; }
      if (!text) { alert('할 일을 적어 주세요.'); q('op-text').focus(); return; }
      const b = q('op-go'); b.disabled = true; b.textContent = '보내는 중…';
      if (await act('orderSend', { to, text, due: q('op-due').value }, '보냈어요 ✓')) { q('op-text').value = ''; q('op-due').value = ''; }
      b.disabled = false; b.textContent = '보내기';
    });
    return {
      async load() { try { const r = await o.call('orders', {}); if (r.ok) { data = Object.assign(data, r); render(); } } catch (e) { /* 못 불러와도 다른 화면은 그대로 */ } },
      set(r) { data = Object.assign(data, r); render(); }
    };
  };
})();
