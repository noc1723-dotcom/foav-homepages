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
    const QUICK = ['세제가 없어요', '화장지가 없어요', '수세미가 없어요', '고무장갑이 없어요', '라텍스장갑이 없어요']; // 12-20 대표님: 핸드타올·핸드워시 빼고 라텍스장갑 넣음
    const sendCard = (k, title, hint, ph) =>
      '<section class="card op-send" data-k="' + k + '" hidden><h2 style="font-size:17px">' + title + ' <span class="mute small op-sub">' + hint + '</span></h2>' +
        (k === 'req' ? '<p class="mute small" style="margin:8px 0 6px">무엇이 필요하세요? 눌러서 고르세요 (여러 개 가능)</p><div class="qk-chips">' + QUICK.map((t) => '<button type="button" class="qk" aria-pressed="false" data-t="' + t + '">' + t + '</button>').join('') +
          '<button type="button" class="qk qk-etc" aria-pressed="false">✏️ 기타 (직접 입력)</button></div>' : '') +
        (k === 'req' ? '<p class="op-autoTo" hidden></p>' : '') +
        '<div class="field op-toField" style="margin-top:10px"><label>받는 사람 <span class="mute small">(여러 명 골라도 돼요)</span></label><div class="op-to"></div></div>' +
        '<div class="field op-txField" style="margin-top:10px"' + (k === 'req' ? ' hidden' : '') + '><label>' + (k === 'req' ? '기타 내용' : '할 일') + '</label><textarea class="op-text" maxlength="500" placeholder="' + ph + '"></textarea></div>' +
        '<div class="field" style="margin-top:10px"' + (k === 'req' ? ' hidden' : '') + '><label>기간 <span class="mute small">(시작일 ~ 끝나는 날, 끝나는 날은 비워도 돼요)</span></label>' +
          '<div class="op-period"><input type="date" class="op-start" aria-label="시작일"><span>~</span><input type="date" class="op-due" aria-label="끝나는 날"></div></div>' +
        '<button class="btn op-go" type="button" style="margin-top:14px">' + (k === 'req' ? '요청 보내기' : '지시 보내기') + '</button></section>';
    el.innerHTML =
      '<div class="op-week card"><button type="button" class="arrow op-wPrev" aria-label="지난주">‹</button>' +
        '<div class="op-wMid"><b class="op-wTitle"></b><span class="op-wRange"></span></div>' +
        '<button type="button" class="arrow op-wNext" aria-label="다음 주">›</button></div>' +
      '<section class="card op-inbox"><h2 class="ib-h">📌 받은 업무 <b class="op-count"></b></h2><ul class="olist op-ibList"></ul>' +
        '<details class="op-done" hidden><summary class="op-doneSum"></summary><ul class="olist op-doneList"></ul></details></section>' +
      '<section class="card op-memo" hidden><h2 class="ib-h">💬 작업일지 요청사항 <b class="op-memoCount"></b></h2><ul class="olist op-memoList"></ul></section>' +
      sendCard('ord', '📝 업무 지시하기', '(아랫사람에게)', '예: 내일 아침 바트 세척기 필터 청소해 주세요') +
      sendCard('req', '🙋 업무 요청하기', '(윗사람에게)', '예: 세제가 다 떨어졌어요. 2통 주문 부탁드려요') +
      '<section class="card op-belowBox" hidden><h2 style="font-size:17px">👀 아랫사람이 받은 지시·요청 <span class="mute small">(다른 분이 보낸 것 · 이 주에 걸친 것 + 안 끝난 것)</span></h2><ul class="olist op-below"></ul></section>' +
      '<section class="card op-sentBox"><h2 style="font-size:17px">보낸 지시·요청 <span class="mute small">(이 주에 걸친 것 + 안 끝난 것)</span></h2><ul class="olist op-sent"></ul></section>';
    const box = (k) => el.querySelector('.op-send[data-k="' + k + '"]');
    const q = (c) => el.querySelector('.' + c);
    const short = (at) => (at || '').slice(5, 16).replace('-', '/');
    const sd = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10));
    const dueTxt = (x, done) => { // 기간 12/17~12/19 · 기한 12/19 · 12/17부터 (12-17) · 다 끝난 일은 기한이 지나도 빨간색 안 함 (12-20)
      if (!x.due && !x.start) return '';
      const t = x.start && x.due ? '기간 ' + sd(x.start) + '~' + sd(x.due) : x.due ? '기한 ' + sd(x.due) : sd(x.start) + '부터';
      return '<span class="due' + (x.due && x.due < W.today() && !done ? ' late' : '') + '">' + t + '</span>';
    };
    const mark = (x) => (x.marks || {})[data.me] || {};
    // 12-17 대표님: 달 대신 '이번 한 주' 단위로 보기 (오늘 날짜 + ‹ › 로 주 넘기기)
    const T0 = W.today(), WK0 = W.weekStart(T0);
    let wk = WK0;
    const wkEnd = () => W.addDays(wk, 6);
    const span = (x) => { const s0 = x.start || (x.at || '').slice(0, 10), e0 = x.due || s0; return [s0, e0 < s0 ? s0 : e0]; };
    // 그 주에 걸친 일 + (이번 주에는) 지난주에 못 끝낸 일도 이어서
    const inWk = (x, finished) => { const [a, b] = span(x); return (a <= wkEnd() && b >= wk) || (wk === WK0 && !finished && b < wk); };
    function drawWeek() {
      const lab = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + ' (' + W.weekday(d) + ')';
      const diff = Math.round((W.parse(wk) - W.parse(WK0)) / 604800000);
      q('op-wTitle').textContent = diff === 0 ? '이번 주 · 오늘 ' + lab(T0) : diff === -1 ? '지난주' : diff === 1 ? '다음 주' : diff < 0 ? (-diff) + '주 전' : diff + '주 뒤';
      q('op-wRange').textContent = lab(wk) + ' ~ ' + lab(wkEnd());
      q('op-wNext').disabled = diff >= 4; q('op-wPrev').disabled = diff <= -4;
    }
    const isProg = (m) => m.s === 'prog' || (m.s === 'done' && !!m.p); // 진행중 불: 진행중이거나, 진행중을 거쳐 완료한 것
    // 12-20 대표님: 관리자는 받은 업무·아랫사람 업무, 부관리자는 받은 업무를 지울 수 있어요 (시험으로 보낸 것 정리)
    const delBtn = (x, inb) => (inb ? data.canDelInbox || data.canDelAll : data.canDelAll) ? '<button type="button" class="lamp-del" data-delx="' + x.id + '">지우기</button>' : '';
    const bindDel = (root) => root.querySelectorAll('[data-delx]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await W.ask('이 업무를 지울까요? 보낸 사람·받은 사람 화면 모두에서 사라져요.', { yes: '지우기', danger: true }))) return;
      act('orderDelete', { id: b.dataset.delx }, '지웠어요');
    }));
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
      const fr0 = freshMemos(), ms0 = memos.filter((x) => (x.date >= wk && x.date <= wkEnd()) || (wk === WK0 && fr0.indexOf(x) >= 0 && x.date < wk));
      const box = q('op-memo'); box.hidden = !ms0.length;
      const fr = fr0.filter((x) => ms0.indexOf(x) >= 0);
      q('op-memoCount').innerHTML = ms0.length + '건' + (fr.length ? ' <span class="ob-new">새 요청 ' + fr.length + '</span>' : '');
      q('op-memoList').innerHTML = ms0.map((x) => '<li class="oitem' + (fr.indexOf(x) >= 0 ? ' unread' : '') + '"><p class="otext">' + E(x.memo) + '</p>' +
        '<p class="ometa">' + dLabel(x.date) + ' 작업일지' + (x.author ? ' · ' + E(x.author) : '') + '</p></li>').join('') +
        (fr.length ? '<li style="padding-top:10px"><button type="button" class="mini-btn go op-memoOk">✓ 확인했어요</button></li>' : '');
      const ok = q('op-memoOk');
      if (ok) ok.addEventListener('click', () => { localStorage.setItem(SEEN, JSON.stringify(seenList().concat(fr.map(sig)).slice(-300))); renderMemos(); toast('확인했어요 ✓'); });
      count();
    }
    function count() { if (o.onCount) o.onCount(unread() + freshMemos().length, data); }

    function render() {
      drawWeek();
      // 12-17 대표님: [응답] [완료]는 불 꺼진 버튼 → 누르면 불이 켜져요 (다시 누르면 꺼짐). 다 한 일도 그 주 동안은 목록에 그대로
      const list = data.inbox.filter((x) => inWk(x, mark(x).s === 'done'));
      const n = unread(), nOpen = list.filter((x) => mark(x).s !== 'done').length;
      q('op-count').innerHTML = (list.length ? nOpen + '/' + list.length + '건' : '') + (n ? ' <span class="ob-new">응답 전 ' + n + '</span>' : '');
      // 12-17 대표님: 위생검사를 빠뜨렸으면 받은 업무 맨 위에 안내 글
      const nt = notice && wk === WK0 ? noticeHtml(notice) : '';
      // 12-20 대표님: 응답 → 진행중 → 완료 3단계, 진행중을 안 눌러도 완료는 바로 돼요
      const lamp = (x, k, on, lab) => '<button type="button" class="lamp ' + k + (on ? ' on' : '') + '" data-id="' + x.id + '" data-k="' + k + '" aria-pressed="' + on + '"><i></i>' + lab + '</button>';
      q('op-ibList').innerHTML = nt + (list.length ? list.map((x) => { const s0 = mark(x).s || '';
        return '<li class="oitem' + (s0 === 'done' ? ' done' : s0 ? ' seen' : ' unread') + '"><p class="otext">' + tag(x) + E(x.text) + '</p>' +
        '<p class="ometa">' + E(x.from) + ' → ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x, s0 === 'done') + '</p>' +
        '<div class="lamps">' + lamp(x, 'ok', !!s0, '응답') + lamp(x, 'prog', isProg(mark(x)), '진행중') + lamp(x, 'done', s0 === 'done', '완료') +
        (mark(x).at ? '<span class="lamp-at">' + short(mark(x).at) + '</span>' : '') + delBtn(x, true) + '</div></li>'; }).join('')
        : (nt ? '' : '<li class="mute small" style="padding:6px 2px">' + (wk === WK0 ? '새로 받은 업무가 없어요.' : '이 주에 받은 업무가 없어요.') + '</li>'));
      const hg = q('op-ibList').querySelector('.op-hygGo'); if (hg && o.onHygGo) hg.addEventListener('click', o.onHygGo);
      q('op-done').hidden = true;
      bindDel(q('op-ibList'));
      q('op-ibList').querySelectorAll('.lamp[data-id]').forEach((b) => b.addEventListener('click', () => {
        const x = data.inbox.find((y) => y.id === b.dataset.id), m = mark(x), s0 = m.s || '', on = b.classList.contains('on'), k = b.dataset.k;
        // 응답: 켜기 → ok, 끄기 → 처음으로 · 진행중: 켜기 → prog, 끄기 → ok (완료였으면 진행중으로 되돌림)
        // 완료: 켜기 → done (진행중 안 거쳐도 돼요), 끄기 → 진행중을 거쳤으면 prog, 아니면 ok
        const next = k === 'ok' ? (on ? '' : (s0 || 'ok')) : k === 'prog' ? (on ? (s0 === 'done' ? 'prog' : 'ok') : 'prog') : (on ? (isProg(m) ? 'prog' : 'ok') : 'done');
        b.classList.toggle('on', !on); // 누르는 순간 불부터
        if (k !== 'ok' && !on) b.parentNode.querySelector('.lamp.ok').classList.add('on');
        act('orderMark', { id: x.id, state: next }, next === 'done' ? '완료 ✓' : next === 'prog' ? '진행중 ✓' : next === 'ok' ? '응답 ✓' : '응답을 껐어요');
      }));
      // 지시하기(아랫사람) · 요청하기(윗사람) — 받는 사람은 체크로 여러 명 (12-17)
      const canOrd = (o.canSend ? o.canSend() : true) && (data.targets || []).length;
      drawTo('ord', canOrd ? data.targets : []);
      // 12-17 대표님: 요청하기 칸은 누구에게나 — 위에 사람이 없으면(맨 윗사람) 현장 사람들에게 요청
      const up = data.upTargets || [], reqTo = up.length ? up : (data.targets || []);
      drawTo('req', (o.canRequest ? o.canRequest() : true) ? reqTo : []);
      const rs = box('req').querySelector('.op-sub'); if (rs) rs.textContent = up.length ? '(윗사람에게)' : '(현장에)';
      // 12-17 대표님: 일반 작업자는 받는 사람을 고르지 않아요 — 윗사람 모두(등급 전체)에게 바로 가요
      const auto = !!(o.autoReq && o.autoReq() && up.length), rb = box('req');
      rb.dataset.auto = auto ? '1' : ''; rb.querySelector('.op-toField').hidden = auto;
      const at = rb.querySelector('.op-autoTo'); at.hidden = !auto;
      if (auto) at.innerHTML = '📨 보내면 <b>' + E(up.filter((t) => t.to.indexOf('role:') === 0).map((t) => t.label.replace(/ 전체.*$/, '')).reverse().join('·')) + '</b>에게 바로 가요';
      q('op-sentBox').hidden = !data.sent.length && box('ord').hidden && box('req').hidden;
      const st = { ok: '응답', done: '완료' };
      // 12-20 대표님: 보낸 것도 아직 안 끝났으면(진행중 포함) 다음 주에도 계속 보이고, 다 완료된 건 그 주가 지나면 사라져요
      const allDone = (x) => { const ms = x.members || []; return !ms.length || ms.every((nm) => ((x.marks || {})[nm] || {}).s === 'done'); };
      const sentW = data.sent.filter((x) => inWk(x, allDone(x)));
      // 아랫사람이 받은 지시 (12-17): 보기만, 사람마다 응답·완료 불
      const belowW = (data.below || []).filter((x) => (x.members || []).length && inWk(x, allDone(x)));
      q('op-belowBox').hidden = !(data.below || []).length;
      q('op-below').innerHTML = belowW.length ? belowW.map((x) => {
        const ms = x.members || [], nDone = ms.filter((nm) => ((x.marks || {})[nm] || {}).s === 'done').length;
        return '<li class="oitem' + (ms.length && nDone === ms.length ? ' done' : '') + '"><p class="otext">' + tag(x) + E(x.text) + '</p>' +
          '<p class="ometa">' + E(x.from) + ' → ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x, ms.length > 0 && nDone === ms.length) + ' · <b>' + nDone + '/' + ms.length + ' 완료</b></p>' +
          '<div class="who-lamps">' + ms.map((nm) => { const m = (x.marks || {})[nm] || {};
            return '<div class="wl"><b>' + E(nm) + '</b><span class="lamp ok' + (m.s ? ' on' : '') + '"><i></i>응답</span><span class="lamp prog' + (isProg(m) ? ' on' : '') + '"><i></i>진행중</span><span class="lamp done' + (m.s === 'done' ? ' on' : '') + '"><i></i>완료</span>' +
              (m.at ? '<small>' + short(m.at) + '</small>' : '') + '</div>'; }).join('') + '</div></li>';
      }).join('') : '<li class="mute small" style="padding:6px 2px">이 주에는 없어요.</li>';
      if (data.canDelAll) { q('op-below').querySelectorAll('.oitem').forEach((li, i) => li.insertAdjacentHTML('beforeend', delBtn(belowW[i]).replace('lamp-del', 'link-btn'))); bindDel(q('op-below')); }
      q('op-sent').innerHTML = sentW.length ? sentW.map((x) => {
        const ms = x.members || [], nDone = ms.filter((nm) => ((x.marks || {})[nm] || {}).s === 'done').length;
        return '<li class="oitem' + (ms.length && nDone === ms.length ? ' done' : '') + '"><p class="otext">' + tag(x) + E(x.text) + '</p>' +
          '<p class="ometa">→ ' + E(x.toLabel) + ' · ' + short(x.at) + ' ' + dueTxt(x, ms.length > 0 && nDone === ms.length) + ' · <b>' + nDone + '/' + ms.length + ' 완료</b></p>' +
          '<div class="who-lamps">' + ms.map((nm) => { const m = (x.marks || {})[nm] || {};
            return '<div class="wl"><b>' + E(nm) + '</b><span class="lamp ok' + (m.s ? ' on' : '') + '"><i></i>응답</span><span class="lamp prog' + (isProg(m) ? ' on' : '') + '"><i></i>진행중</span><span class="lamp done' + (m.s === 'done' ? ' on' : '') + '"><i></i>완료</span>' +
              (m.at ? '<small>' + short(m.at) + '</small>' : '') + '</div>'; }).join('') + '</div>' + '</p>' +
          // 12-20 대표님: 일반은 받은 사람이 응답하기 전까지만 지우기 (응답 뒤엔 잠김)
          (data.delUntilReply && Object.keys(x.marks || {}).length ? '<button type="button" class="link-btn" disabled title="응답을 받아서 지울 수 없어요">지우기</button><span class="del-lock">응답 받은 요청은 못 지워요</span>'
            : '<button type="button" class="link-btn" data-del="' + x.id + '">지우기</button>') + '</li>';
      }).join('') : '<li class="mute small" style="padding:6px 2px">이 주에 보낸 지시·요청이 없어요.</li>';
      q('op-sent').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await W.ask('이 요청을 지울까요? 받은 사람 화면에서도 사라져요.', { yes: '지우기', danger: true }))) return;
        act('orderDelete', { id: b.dataset.del }, '지웠어요');
      }));
      count();
    }
    function drawTo(k, list) {
      const b = box(k); b.hidden = !list.length; if (!list.length) return;
      const wrap = b.querySelector('.op-to'), was = picked(k);
      // 12-17 대표님: 한 줄에 한 역할 — [역할]  (전체) (이름) (이름) 작은 버튼
      const rowsG = []; let cur = null;
      list.forEach((t) => {
        if (t.to.indexOf('role:') === 0) { cur = { g: t, ms: [] }; rowsG.push(cur); }
        else if (cur) cur.ms.push(t); else rowsG.push({ g: null, ms: [t] });
      });
      const pill = (t, txt, grp) => '<label class="to-pill' + (grp ? '' : ' all') + '"' + (grp ? ' data-grp="' + E(grp) + '"' : '') + '><input type="checkbox" value="' + E(t.to) + '"' + (was.indexOf(t.to) >= 0 ? ' checked' : '') + '><span>' + E(txt) + '</span></label>';
      let html = '';
      rowsG.forEach((r) => {
        const role = r.g ? r.g.label.replace(/ 전체.*$/, '').replace(/ \(.*$/, '') : '';
        const allTxt = r.g ? (r.g.to === 'role:staff' ? '현장 전체' : '전체 ' + (r.ms.length || '') + '명').replace('전체 명', '전체') : '';
        html += '<div class="to-row"><span class="to-role">' + E(role) + '</span><div class="to-pills">' +
          (r.g ? pill(r.g, allTxt, '') : '') + r.ms.map((m) => pill(m, m.label.replace(/ \(.*\)$/, ''), r.g ? r.g.to : '')).join('') + '</div></div>';
      });
      wrap.innerHTML = html;
      const sync = () => wrap.querySelectorAll('[data-grp]').forEach((l) => { // 전체를 고르면 그 안의 개인은 자동 포함
        const on = wrap.querySelector('input[value="' + l.dataset.grp + '"]').checked, i = l.querySelector('input');
        i.disabled = on; l.classList.toggle('inc', on); if (on) i.checked = false;
      });
      wrap.querySelectorAll('input').forEach((i) => i.addEventListener('change', sync)); sync();
    }
    const picked = (k) => box(k).dataset.auto === '1' ? (data.upTargets || []).filter((t) => t.to.indexOf('role:') === 0).map((t) => t.to)
      : Array.from(box(k).querySelectorAll('.op-to input:checked')).map((i) => i.value);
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
      const sa = b.querySelector('.op-start'); sa.value = W.today();
      sa.addEventListener('change', () => { du.min = sa.value || W.today(); if (du.value && du.value < du.min) du.value = du.min; });
      du.min = W.today();
      // 12-17 대표님: 자주 쓰는 요청은 눌러서 바로 고르기 (켜짐/꺼짐), 기타는 직접 입력 칸 열기
      const chips = () => [...b.querySelectorAll('.qk[data-t].on')].map((c) => c.dataset.t);
      b.querySelectorAll('.qk').forEach((c) => c.addEventListener('click', () => {
        const on = !c.classList.contains('on'); c.classList.toggle('on', on); c.setAttribute('aria-pressed', on);
        if (c.classList.contains('qk-etc')) { b.querySelector('.op-txField').hidden = !on; if (on) tx.focus(); else tx.value = ''; }
        if (k === 'req' && on && box(k).dataset.auto !== '1' && !picked(k).length) { const g = b.querySelector('.op-to input'); if (g) g.click(); } // 받는 사람은 맨 앞(바로 윗사람 전체)으로 미리
      }));
      go.addEventListener('click', async () => {
        const tos = picked(k), text = chips().concat(tx.value.trim() ? [tx.value.trim()] : []).join(', ');
        if (!tos.length) { alert('받는 사람을 골라 주세요.'); return; }
        if (!text) { alert(k === 'req' ? '필요한 것을 골라 주세요.' : '할 일을 적어 주세요.'); if (k !== 'req') tx.focus(); return; }
        const lab = go.textContent; go.disabled = true; go.textContent = '보내는 중…';
        if (await act('orderSend', { tos, text, start: k === 'req' ? '' : sa.value, due: k === 'req' ? '' : du.value, kind: k }, (k === 'req' ? '요청' : '지시') + '을 보냈어요 ✓' + (b.dataset.auto === '1' ? '' : ' (' + tos.length + '곳)'))) {
          b.querySelectorAll('.qk.on').forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-pressed', false); }); if (k === 'req') b.querySelector('.op-txField').hidden = true;
          tx.value = ''; du.value = ''; sa.value = W.today(); b.querySelectorAll('.op-to input').forEach((i) => { i.checked = false; i.disabled = false; }); b.querySelectorAll('.to-pill').forEach((l) => l.classList.remove('inc'));
        }
        go.disabled = false; go.textContent = lab;
      });
    });
    q('op-wPrev').addEventListener('click', () => { wk = W.addDays(wk, -7); render(); renderMemos(); });
    q('op-wNext').addEventListener('click', () => { wk = W.addDays(wk, 7); render(); renderMemos(); });
    q('op-wTitle').addEventListener('click', () => { if (wk !== WK0) { wk = WK0; render(); renderMemos(); } });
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
