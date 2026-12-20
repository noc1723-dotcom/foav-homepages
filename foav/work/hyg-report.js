/* 위생검사 월간 보고서 — 관리자 화면 '🧼 위생검사일지'
 *
 * Work.hygReport({ el, call, who })
 *   ① 표지 리포트 (한눈에 보는 결과·그래프·검사 기록)   — A4 세로
 *   ② 품질 관리 일지 (엑셀 'FOAV-Q' 양식 그대로)         — A4 가로
 *   ③ 첨부: 잔류세제 · ATP · 써모라벨 · 외관 사진          — A4 세로
 *   '인쇄 / PDF로 저장' → 브라우저 인쇄 창에서 'PDF로 저장'
 */
(() => {
  const W = window.Work;
  const pad = (n) => String(n).padStart(2, '0');
  const E = W.esc;
  const dd = (d) => (+d.slice(5, 7)) + '월 ' + (+d.slice(8, 10)) + '일';
  const dot = (d) => d.slice(2, 4) + '. ' + (+d.slice(5, 7)) + '. ' + (+d.slice(8, 10)) + '.';
  const res = (v) => (v === '불량' ? '<b class="bad">불량</b>' : v === '양호' ? '양호' : '');

  W.hygReport = (o) => {
    const el = o.el, pics = {}; // 사진 원본 (받는 중이면 Promise)
    let Y, M, data = null;
    const opt = { cover: true, photos: true }; // 인쇄·PDF에 넣을 것 (처음처럼 다 나와요)
    // 화면도 PDF와 똑같이 표지·일지·사진을 다 보여 줘요 (12-17 대표님). 사진은 화면에 가까워질 때 작게 불러와 빠르게

    el.innerHTML =
      '<div class="card hr-tools">' +
        '<div class="hr-row">' +
          '<button class="arrow" type="button" data-mv="-1" aria-label="지난달">‹</button><h2 class="hr-month"></h2><button class="arrow" type="button" data-mv="1" aria-label="다음 달">›</button>' +
          '<span class="hr-gap"></span>' +
          '<button class="btn hr-go" type="button">🧪 검사 적기</button>' + // 12-16 대표님: 달 → 검사 적기 → PDF 순서
          '<button class="btn hr-print" type="button">⬇ PDF 저장</button>' +
        '</div>' +
        '<div class="hr-row hr-opts"><b class="small">인쇄·PDF에 같이</b>' +
          '<label><input type="checkbox" data-opt="cover" checked> 표지 리포트</label>' +
          '<label><input type="checkbox" data-opt="photos" checked> 사진 첨부</label>' +
          '<label class="hr-to">제출처 <input type="text" maxlength="40" placeholder="비우면 ‘고객사 귀중’"></label>' +
          '<span class="hr-gap"></span>' +
        '</div>' +
        // 작성자(검사자) 한 줄, 결재란(팀장·대표이사) 한 줄 (12-16 대표님)
        [['작성자', [['inspA', '검사자'], ['inspB', '검사자']]], ['결재란', [['lead', '팀장'], ['boss', '대표이사']]]].map(([h, slots]) =>
          '<div class="hr-row hr-signers"><b class="small hr-sh">' + h + '</b>' +
          slots.map(([k, l]) => k.indexOf('insp') === 0
            // 12-20 대표님: 검사자도 결재란처럼 칸 둘(김정숙·조유미) — 이번 달 검사한 사람이 자기 칸 '확인'을 누르면 그 사람이 검사자
            ? '<span class="hr-sg" data-slot="' + k + '"><label><span class="sg-l">' + l + '</span><input type="text" maxlength="20" data-signer="' + k + '"></label><button class="mini" type="button" data-insp-pick="' + k + '">확인</button></span>'
            : '<span class="hr-sg" data-slot="' + k + '"><label><span class="sg-l">' + l + '</span><input type="text" maxlength="20" data-signer="' + k + '"></label>' +
            // 12-17 대표님: 결재란엔 서명 버튼 없이 결재(체크·해지)만
            '<button class="mini sg-btn" type="button" data-sign="' + k + '">결재</button></span>').join('') +
          '</div>').join('') +
        '<input type="file" accept="image/*" hidden data-imgfile>' +
        '<div class="hr-plan"></div><div class="hr-plan-edit" hidden></div>' +
      '</div>' +
      '<div class="hr-doc"></div>';
    const q = (s) => el.querySelector(s);

    el.querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => {
      let y = Y, m = M + Number(b.dataset.mv);
      if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
      load(y, m);
    }));
    el.querySelectorAll('[data-opt]').forEach((c) => c.addEventListener('change', () => { opt[c.dataset.opt] = c.checked; render(); }));
    // 제출처는 저장하지 않아요: 이 화면에서만 쓰고, 나갔다 오면 늘 빈칸 → '고객사 귀중' (12-16 대표님)
    q('.hr-to input').addEventListener('input', (e) => {
      if (!data) return;
      data.to = e.target.value.trim();
      const t = el.querySelector('.cv-to'); if (t) t.textContent = (data.to || '고객사') + ' 귀중'; // 글자 칠 때마다 표 전체를 다시 그리지 않게
    });
    // 검사자: 두 칸 중 그 달 검사한 사람이 자기 칸 '확인' → 그 달 일지의 검사자 (12-20, 달마다 따로·처음엔 아무도 안 골라짐)
    el.querySelectorAll('[data-insp-pick]').forEach((b) => b.addEventListener('click', async () => {
      const nm = String(((data && data.signers) || {})[b.dataset.inspPick] || '').trim();
      if (!nm) { alert('검사자 이름이 비어 있어요.'); return; }
      const off = ((data && data.signers) || {}).insp === nm; // 켜진 '확인 ✓'을 다시 누르면 취소 (12-20)
      b.disabled = true;
      const r = await o.call({ action: 'admin.hygSigners', month: Y + '-' + pad(M), insp: off ? '' : nm });
      b.disabled = false;
      if (!r.ok) { alert(r.error); return; }
      data.signers = r.signers; data.signImgs = r.signImgs; render();
    }));
    el.querySelectorAll('[data-signer]').forEach((inp) => inp.addEventListener('change', async () => {
      const k = inp.dataset.signer, cur = (data && data.signers) || {}, body = { action: 'admin.hygSigners', month: Y + '-' + pad(M), [k]: inp.value.trim() };
      if (k.indexOf('insp') === 0 && cur.insp && cur.insp === cur[k]) body.insp = inp.value.trim(); // 확인된 검사자 이름을 고치면 일지 이름도 같이
      const r = await o.call(body);
      if (!r.ok) { alert(r.error); return; }
      data.signers = r.signers; data.signImgs = r.signImgs; render();
    }));
    // 서명 그림: 흰 종이에 쓴 서명 사진 → 배경을 투명하게 바꿔서 올려요 (관리자 화면에서만 보여요)
    let imgSlot = '';
    el.querySelectorAll('[data-img]').forEach((b) => b.addEventListener('click', async () => {
      imgSlot = b.dataset.img;
      const nm = (data.signers || {})[imgSlot];
      if (!nm) { alert('먼저 이름을 넣어 주세요.'); return; }
      if ((data.signImgs || {})[nm]) {
        const c = await W.ask(nm + '님 서명 그림이 이미 있어요.', { choices: [{ label: '닫기', value: null, ghost: true }, { label: '지우기', value: '2', danger: true }, { label: '새로 바꾸기', value: '1' }] });
        if (c === '2') { const r = await o.call({ action: 'admin.hygSignImg', name: nm, remove: true }); if (r.ok) { data.signImgs = r.signImgs; render(); } return; }
        if (c !== '1') return;
      }
      q('[data-imgfile]').click();
    }));
    q('[data-imgfile]').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      const nm = data.signers[imgSlot];
      try {
        const png = await inkPng(f);
        const r = await o.call({ action: 'admin.hygSignImg', name: nm, image: png.split(',')[1] });
        if (!r.ok) throw new Error(r.error);
        data.signImgs = r.signImgs; render();
      } catch (err) { alert(err.message); }
    });
    // 12-17 대표님: 결재는 그 칸 본인 또는 관리자만
    const canSign = (slot) => { const me = (o.me && o.me()) || { boss: true }; const nm = String(((data && data.signers) || {})[slot] || '').trim(); return !!(me.boss || me.role === 'S' || (nm && nm === me.name)); };
    el.querySelectorAll('[data-sign]').forEach((b) => b.addEventListener('click', async () => {
      const slot = b.dataset.sign, done = data && data.sign && data.sign[slot];
      const label = slot === 'boss' ? '대표이사' : '팀장', nm = (data.signers || {})[slot] || '';
      if (!canSign(slot)) { await W.ask(label + ' 결재는 ' + (nm ? nm + '님 본인' : '본인') + ' 또는 관리자만 할 수 있어요.', { choices: [{ label: '알겠어요', value: null }] }); return; }
      if (done && !(await W.ask(label + ' 결재(' + done.name + ')를 취소할까요?', { yes: '결재 취소', danger: true }))) return;
      if (!done && !(await W.ask(Y + '년 ' + M + '월 품질 관리 일지에 ' + label + ' ' + nm + ' 결재를 넣을까요?', { yes: '결재하기' }))) return;
      const r = await o.call({ action: 'admin.hygSign', month: Y + '-' + pad(M), slot, clear: !!done });
      if (!r.ok) { alert(r.error); return; }
      data.sign = r.sign; render();
    }));
    // 검사 적기: 이번 달이면 오늘, 지난달이면 그달 마지막 날부터 (날짜는 화면에서 바꿀 수 있어요)
    q('.hr-go').addEventListener('click', () => {
      const t = W.today(), mk = Y + '-' + pad(M);
      if (o.onInspect) o.onInspect(t.slice(0, 7) === mk || mk > t ? t : W.monthDates(Y, M).slice(-1)[0]);
    });
    // 팀장·대표이사 결재가 끝나야 인쇄·PDF 저장 (12-16 대표님)
    const signedAll = () => !!(data && data.sign && data.sign.lead && data.sign.boss);
    /** 아직 결재 안 한 사람: '팀장 박도원' 처럼 */
    const unsigned = () => [['lead', '팀장'], ['boss', '대표이사']].filter(([k]) => !(data && data.sign && data.sign[k]))
      .map(([k, l]) => l + ' ' + (((data && data.signers) || {})[k] || '')).map((x) => x.trim());
    /** 버튼 아래 작은 글씨: 팀장 박도원 미결재 · 대표이사 박성집 결재 ✓ */
    const signState = () => [['lead', '팀장'], ['boss', '대표이사']].map(([k, l]) => {
      const ok = !!(data && data.sign && data.sign[k]), nm = (((data && data.signers) || {})[k] || '').trim();
      return '<span class="' + (ok ? 'ok' : 'no') + '">' + W.esc((l + ' ' + nm).trim()) + ' ' + (ok ? '결재 ✓' : '미결재') + '</span>';
    }).join('');
    const printLabel = () => (signedAll() ? '⬇ PDF 저장' : '🔒 PDF 저장') + '<small class="pb-st">' + signState() + '</small>';
    /* PDF 저장 (12-17 대표님: 인쇄 창 없이 파일로 바로 받기). 표지(세로)·일지(가로)·사진(세로)을 쪽마다 방향 맞춰 A4로 */
    let pdfTools = null;
    const loadJs = (src) => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => no(new Error('PDF 도구를 못 불러왔어요. 인터넷을 확인해 주세요.')); document.head.appendChild(sc); });
    function pdfLibs() {
      if (!pdfTools) pdfTools = Promise.all([
        window.html2canvas ? 0 : loadJs('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'),
        window.jspdf ? 0 : loadJs('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js')
      ]).catch((e) => { pdfTools = null; throw e; });
      return pdfTools;
    }
    async function savePdf(name) {
      await pdfLibs();
      const sheets = [...q('.hr-doc').querySelectorAll('.sheet')];
      let doc = null;
      for (const sh of sheets) {
        sh.style.zoom = '';
        const land = sh.classList.contains('land'), pw = land ? 297 : 210, ph = land ? 210 : 297;
        const cv = await window.html2canvas(sh, { scale: 2, backgroundColor: '#ffffff', useCORS: true, scrollX: 0, scrollY: -window.scrollY, windowWidth: document.documentElement.scrollWidth });
        const pxPerMm = cv.width / pw, pageH = Math.round(ph * pxPerMm), k = cv.width / sh.offsetWidth;
        // 사진·표 줄이 가운데서 잘리지 않게, 자를 자리를 그것들 사이로 옮겨요
        const top0 = sh.getBoundingClientRect().top;
        const boxes = [...sh.querySelectorAll('img, figure, tr, .ph-h')].map((x) => { const r = x.getBoundingClientRect(); return [(r.top - top0) * k, (r.bottom - top0) * k]; });
        const cutAt = (y) => {
          const room = y ? pageH - Math.round(10 * pxPerMm) : pageH; // 이어지는 쪽은 위 1cm 띄운 만큼 덜 담아요
          let c = y + room;
          if (c >= cv.height) return cv.height;
          for (let n = 0; n < 50; n++) { const hit = boxes.find(([t, bt]) => t < c - 1 && bt > c + 1 && t > y + 8); if (!hit) break; c = hit[0] - 6; }
          return c > y + room * 0.3 ? c : y + room;
        };
        for (let y = 0; y < cv.height - 4;) { // 사진 쪽이 A4보다 길면 여러 장으로 나눠요
          const cut = cutAt(y), h = cut - y, part = document.createElement('canvas');
          part.width = cv.width; part.height = h;
          const g = part.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, part.width, h); g.drawImage(cv, 0, y, cv.width, h, 0, 0, cv.width, h);
          const orient = land ? 'landscape' : 'portrait';
          if (!doc) doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: orient });
          else doc.addPage('a4', orient);
          doc.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, y ? 10 : 0, pw, h / pxPerMm); // 이어지는 쪽은 위를 1cm 띄워요
          y = cut;
        }
      }
      doc.save(name + '.pdf');
    }
    q('.hr-print').addEventListener('click', async () => {
      const b = q('.hr-print');
      if (!signedAll()) {
        alert(unsigned().join(' · ') + ' 결재가 끝나야 PDF로 저장할 수 있어요.\n위 결재란에서 \'결재\'를 눌러 주세요.');
        return;
      }
      b.disabled = true; b.textContent = '사진 준비 중…';
      try {
        await loadPics();
        b.textContent = 'PDF 만드는 중…';
        await savePdf('품질관리일지_' + Y + '-' + pad(M) + (data.to ? '_' + data.to : ''));
      } catch (e) { alert(e.message || 'PDF를 만들지 못했어요.'); }
      finally { b.disabled = false; b.innerHTML = printLabel(); fit(); }
    });

    async function load(y, m) {
      Y = y; M = m;
      q('.hr-month').textContent = y + '년 ' + m + '월';
      q('.hr-doc').innerHTML = '<p class="mute" style="text-align:center;padding:40px">불러오는 중…</p>';
      try {
        const r = await o.call({ action: 'admin.hyg', month: y + '-' + pad(m) });
        if (!r.ok) throw new Error(r.error);
        data = r;
        data.to = q('.hr-to input').value.trim(); // 서버에 남은 예전 제출처는 안 써요
        render();
      } catch (e) { q('.hr-doc').innerHTML = '<p class="msg err" style="text-align:center;padding:40px">' + E(e.message) + '</p>'; }
    }

    /* ── 검사일 바꾸기 (그달만) ── */
    function planEditor(f) {
      const box = q('.hr-plan-edit'), mk = Y + '-' + pad(M);
      const first = mk + '-01', last = W.monthDates(Y, M).slice(-1)[0];
      let week = f.weekPlan.slice(), atp = f.atpPlan || '';
      const draw = () => {
        const di = (v, attr) => '<input type="date" min="' + first + '" max="' + last + '" value="' + E(v) + '" ' + attr + '>';
        box.innerHTML = '<p class="pe-h"><b>' + M + '월 검사일 바꾸기</b> <span class="mute small">바꾼 날짜는 폰 알림 카드와 보고서에 바로 반영돼요. 이달만 바뀌어요.</span></p>' +
          '<div class="pe-row"><span class="pe-lab">주간 검사<br><small>써모라벨·잔류세제·외관</small></span><div class="pe-list">' +
          week.map((d, i) => '<span class="pe-d">' + di(d, 'data-w="' + i + '"') + '<em>' + (d ? W.weekday(d) : '') + '</em><button type="button" class="pe-x" data-wx="' + i + '" aria-label="빼기">✕</button></span>').join('') +
          '<button type="button" class="mini" data-wadd>+ 날짜 추가</button></div></div>' +
          '<div class="pe-row"><span class="pe-lab">ATP 오염도<br><small>달 1회</small></span><div class="pe-list"><span class="pe-d">' + di(atp, 'data-atp') + '<em>' + (atp ? W.weekday(atp) : '') + '</em></span></div></div>' +
          '<div class="pe-btns"><button type="button" class="btn" data-psave>저장</button><button type="button" class="btn ghost" data-preset>기본 일정으로 (매주 수요일 · ATP 셋째 수요일)</button><button type="button" class="btn ghost" data-pclose>닫기</button></div>';
        box.querySelectorAll('[data-w]').forEach((inp) => inp.addEventListener('change', () => { week[+inp.dataset.w] = inp.value; draw(); }));
        box.querySelectorAll('[data-wx]').forEach((b) => b.addEventListener('click', () => { week.splice(+b.dataset.wx, 1); draw(); }));
        box.querySelector('[data-wadd]').addEventListener('click', () => { week.push(''); draw(); });
        box.querySelector('[data-atp]').addEventListener('change', (e) => { atp = e.target.value; draw(); });
        box.querySelector('[data-pclose]').addEventListener('click', () => { box.hidden = true; });
        box.querySelector('[data-psave]').addEventListener('click', () => send({ week: week.filter(Boolean), atp }));
        box.querySelector('[data-preset]').addEventListener('click', async () => { if (await W.ask(M + '월 검사일을 기본(매주 수요일 + 셋째 수요일 ATP)으로 되돌릴까요?')) send({ reset: true }); });
      };
      const send = async (body) => {
        const r = await o.call(Object.assign({ action: 'admin.hygPlan', month: mk }, body));
        if (!r.ok) { alert(r.error); return; }
        data.plan = r.plan; box.hidden = true; render();
      };
      draw(); box.hidden = false;
    }

    /* ── 계산 ── */
    function facts() {
      const rows = data.rows, mKey = Y + '-' + pad(M);
      const plan = W.hygPlan(Y, M, data.plan), t = W.today();
      const weekPlan = Object.keys(plan).filter((d) => plan[d].week).sort();
      const atpPlan = Object.keys(plan).find((d) => plan[d].atp);
      const weekRows = rows.filter((r) => r.thermo || r.ph || r.phRes || r.look);
      const weeksDone = weekPlan.filter((d) => W.hygWeekDone(rows, d));
      const phs = rows.filter((r) => r.phUnit !== 'ppm' && !W.blank(r.ph)).map((r) => Number(r.ph)).filter(r0); // 값 없는 날(양호만 적힌 날)은 빼요
      const ppms = rows.filter((r) => r.phUnit === 'ppm' && !W.blank(r.ph)).map((r) => Number(r.ph)).filter(r0);
      const atps = rows.filter((r) => !W.blank(r.atp));
      const bad = [];
      rows.forEach((r) => ['thermo', 'phRes', 'atpRes', 'look'].forEach((k) => { if (r[k] === '불량') bad.push({ d: r.date, k }); }));
      const waste = rows.reduce((n, r) => n + (Number(r.waste) || 0), 0);
      const temps = rows.map((r) => Number(r.temp)).filter(r0), hums = rows.map((r) => Number(r.hum)).filter(r0);
      const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
      const people = [...new Set(rows.flatMap((r) => String(r.by || '').split(' / ').filter(Boolean)))];
      return { rows, mKey, plan, t, weekPlan, atpPlan, weekRows, weeksDone, phs, atps, bad, waste, avgT: avg(temps), avgH: avg(hums), avgPh: avg(phs), avgPpm: avg(ppms), ppms, people,
        atpDone: W.hygMonthAtp(rows, mKey), thermoOk: rows.filter((r) => r.thermo === '양호').length, thermoN: rows.filter((r) => r.thermo).length,
        lookN: rows.filter((r) => r.look).length };
    }
    const r0 = (n) => typeof n === 'number' && !isNaN(n) && isFinite(n);

    /* ── 그리기 ── */
    function render() {
      const f = facts();
      // 화면 위 일정 줄 (인쇄 안 함)
      const chips = Object.keys(f.plan).sort().map((d) => {
        const p = f.plan[d], done = (p.week ? W.hygWeekDone(f.rows, d) : true) && (p.atp ? f.atpDone : true);
        const future = d > f.t;
        const lab = (+d.slice(8, 10)) + '일(' + W.weekday(d) + ') ' + [p.week ? '주간' : '', p.atp ? 'ATP' : ''].filter(Boolean).join('+') + ' ' + (done ? '✓' : future ? '예정' : d === f.t ? '오늘' : '빠짐');
        return future ? '<span class="hr-chip wait">' + lab + '</span>'
          : '<button type="button" class="hr-chip ' + (done ? 'ok' : d === f.t ? 'today' : 'miss') + '" data-go="' + d + '" title="눌러서 이날 검사 적기·보기">' + lab + '</button>';
      }).join('');
      const sg = data.sign || {};
      const sn = data.signers || {}, si = data.signImgs || {};
      ['lead', 'boss'].forEach((k) => { const b = q('[data-sign="' + k + '"]'); const mine = canSign(k); b.textContent = (sg[k] ? '결재됨 ✓' : '결재') + (mine ? '' : ' 🔒'); b.classList.toggle('on', !!sg[k]); b.classList.toggle('locked', !mine); b.title = mine ? '' : '본인 또는 관리자만 결재할 수 있어요'; });
      { const pb = q('.hr-print'); if (!pb.disabled) pb.innerHTML = printLabel(); pb.classList.toggle('locked', !signedAll());
        pb.title = signedAll() ? '' : unsigned().join(' · ') + ' 결재가 끝나야 인쇄할 수 있어요'; }
      ['inspA', 'inspB'].forEach((k) => { // 검사자 두 칸: 확인 ✓ 가 켜진 사람이 이번 일지의 검사자
        const b = q('[data-insp-pick="' + k + '"]'), on = !!sn[k] && sn.insp === sn[k];
        b.textContent = on ? '확인 ✓' : '확인'; b.classList.toggle('on', on);
      });
      ['inspA', 'inspB', 'lead', 'boss'].forEach((k) => {
        const inp = q('[data-signer="' + k + '"]'); if (document.activeElement !== inp) inp.value = sn[k] || '';
        { const me = (o.me && o.me()) || { boss: true }; inp.readOnly = !(me.boss || me.role === 'S'); inp.title = inp.readOnly ? '검사자·팀장·대표이사 이름은 관리자만 바꿀 수 있어요' : ''; }
      });
      // 12-17 대표님: 폰에서도 누르기 쉽게 — 제목 / 날짜 단추 / 바꾸기 단추 / 안내 글을 한 줄씩
      q('.hr-plan').innerHTML = '<div class="hp-head"><b>이달 검사 일정</b>' + (data.plan ? '<span class="hr-chip changed">바꾼 일정</span>' : '') +
        '<button class="mini hp-edit" type="button" data-plan-edit>✏️ 검사일 바꾸기</button></div>' +
        '<div class="hp-chips">' + chips + '</div>' +
        '<p class="hp-info mute small">기록 ' + f.rows.length + '건 · 온도·습도는 ' + E(data.loc || '') + ' 날씨로 자동</p>';
      q('[data-plan-edit]').addEventListener('click', () => planEditor(f));
      q('.hr-plan').querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => o.onInspect && o.onInspect(b.dataset.go)));
      const pages = [];
      if (opt.cover) pages.push(cover(f));
      pages.push(form(f));
      if (opt.photos) pages.push(...photoPages(f));
      q('.hr-doc').innerHTML = pages.join('');
      fit();
      lazyPics();
    }
    /* 화면이 좁으면 종이를 줄여서 보여 줘요 (인쇄는 실제 크기) */
    function fit() {
      const box = q('.hr-doc'), w = box.clientWidth - 8;
      box.querySelectorAll('.sheet').forEach((sh) => { sh.style.zoom = ''; const z = Math.min(1, w / sh.offsetWidth); if (z < 1) sh.style.zoom = z.toFixed(3); });
    }
    window.addEventListener('resize', () => { if (data && !el.closest('[hidden]')) fit(); });

    /* 결재란 한 칸: 서명 그림이 있으면 그림, 없으면 이름 도장 */
    // 검사자 이름 — 그 달에 '확인'한 한 사람, 아무도 안 눌렀으면 빈칸 (12-20 대표님)
    function inspNames() { const s = data.signers || {}; return s.insp ? [s.insp] : []; }
    function signCell(name, signed) {
      if (!signed || !name) return '';
      const img = (data.signImgs || {})[name];
      return img ? '<img class="sig" src="' + img + '" alt="' + E(name) + ' 서명">' : '<span class="stamp">' + E(name) + '</span>';
    }
    async function inkPng(file) {
      const url = await W.shrink(file, 1000), img = new Image();
      img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let i = 0; i < p.length; i += 4) {
        const v = (p[i] + p[i + 1] + p[i + 2]) / 3, a = Math.max(0, Math.min(255, (190 - v) * 255 / 130));
        p[i] = 20; p[i + 1] = 22; p[i + 2] = 40; p[i + 3] = a;
        if (a > 60) { const k = i / 4, x = k % c.width, y = (k / c.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
      if (x1 <= x0) throw new Error('서명을 찾지 못했어요. 흰 종이에 진하게 쓴 사진으로 올려 주세요.');
      g.putImageData(d, 0, 0);
      const o2 = document.createElement('canvas'); o2.width = x1 - x0 + 1; o2.height = y1 - y0 + 1;
      o2.getContext('2d').drawImage(c, x0, y0, o2.width, o2.height, 0, 0, o2.width, o2.height);
      return o2.toDataURL('image/png');
    }

    /* ① 표지 리포트 */
    function cover(f) {
      const ok = !f.bad.length;
      const weekN = f.weekPlan.filter((d) => d <= f.t || f.weeksDone.includes(d)).length;
      const verdict = !f.rows.length ? ['none', '이달 검사 기록이 아직 없어요', '폰에서 위생검사를 적으면 여기에 모여요.'] :
        ok ? ['ok', '전 항목 기준 적합', M + '월 주간 검사 ' + f.weeksDone.length + '회' + (f.atpDone ? '와 ATP 오염도 검사 1회' : '') + '를 실시했고, 모든 결과가 기준 안에 있었습니다.'] :
        ['bad', '확인이 필요한 항목 ' + f.bad.length + '건', f.bad.map((b) => dd(b.d) + ' ' + ({ thermo: '써모라벨', phRes: '잔류세제', atpRes: 'ATP', look: '외관' })[b.k]).join(', ') + ' 결과가 불량으로 기록되었습니다.'];
      const atpLast = f.atps[f.atps.length - 1];
      const kpi = (h, v, s, cls) => '<div class="kpi ' + (cls || '') + '"><p>' + h + '</p><b>' + v + '</b><small>' + s + '</small></div>';
      const kpis =
        kpi('주간 위생검사', f.weeksDone.length + ' <i>/ ' + f.weekPlan.length + '회</i>', planText(f).split(' · ATP')[0] + ' · 써모라벨·잔류세제·외관', f.weeksDone.length >= weekN ? 'ok' : 'warn') +
        kpi('써모라벨', f.thermoN ? (f.thermoOk === f.thermoN ? '모두 양호' : (f.thermoN - f.thermoOk) + '회 불량') : '-', '세척 온도 71℃ 이상 도달 확인', f.thermoN && f.thermoOk === f.thermoN ? 'ok' : '') +
        kpi('잔류세제', [f.avgPh != null ? 'pH ' + f.avgPh : '', f.avgPpm != null ? f.avgPpm + '<i>ppm</i>' : ''].filter(Boolean).join(' · ') || '-', '평균 · 기준 5ppm 이하 또는 pH 7 부근', f.rows.some((r) => r.phRes === '불량') ? 'bad' : f.phs.length || f.ppms.length ? 'ok' : '') +
        kpi('ATP 오염도', atpLast ? E(atpLast.atp) + ' <i>RLU</i>' : '-', atpLast ? dd(atpLast.date) + ' 측정 · 기준 30 RLU 이하' : '셋째 수요일 측정', atpLast ? (atpLast.atpRes === '불량' ? 'bad' : 'ok') : '') +
        kpi('외관 검사', f.lookN ? (f.rows.some((r) => r.look === '불량') ? '불량 있음' : '이상 없음') : '-', '폐기 ' + f.waste + '개 · 찌그러짐·뒤틀림 육안', f.rows.some((r) => r.look === '불량') ? 'bad' : f.lookN ? 'ok' : '') +
        kpi('측정 환경', f.avgT != null ? f.avgT + '<i>℃</i> · ' + f.avgH + '<i>%</i>' : '-', '검사 시각 평균 · 포항 날씨 자료', '');
      const log = f.rows.map((r) => '<tr><td>' + dd(r.date) + ' (' + W.weekday(r.date) + ')</td><td>' + E(r.time || '') + '</td><td>' + (r.temp ? E(r.temp) + '℃ / ' + E(r.hum) + '%' : '') + '</td><td>' + res(r.thermo) + '</td><td>' + res(r.phRes) + (r.ph ? ' <small>' + E(W.hygPhText(r)) + '</small>' : '') + '</td><td>' + res(r.atpRes) + (r.atp ? ' <small>' + E(r.atp) + ' RLU</small>' : '') + '</td><td>' + res(r.look) + (Number(r.waste) ? ' <small>폐기 ' + E(r.waste) + '</small>' : '') + '</td></tr>').join('') ||
        '<tr><td colspan="7" class="mute">기록이 없어요</td></tr>';
      const sg = data.sign || {};
      return '<section class="sheet port cover">' +
        '<header class="cv-top"><div class="cv-brand">FOAV <span>포아브</span></div><div class="cv-no">FOAV-Q-' + Y + '-' + M + '<br>발행 ' + W.today().replace(/-/g, '. ') + '</div></header>' +
        '<div class="cv-title"><p>식판, 식기, 다회용기 세척 위생 품질관리</p><h1>' + Y + '년 ' + M + '월 월간 리포트</h1><p class="cv-to">' + (data.to ? E(data.to) : '고객사') + ' 귀중</p></div>' +
        '<div class="verdict ' + verdict[0] + '"><span class="vi">' + (verdict[0] === 'ok' ? '✓' : verdict[0] === 'bad' ? '!' : '·') + '</span><div><b>' + verdict[1] + '</b><p>' + E(verdict[2]) + '</p></div></div>' +
        '<div class="kpis">' + kpis + '</div>' +
        '<div class="cv-charts">' + phChart(f) + scheduleBox(f) + '</div>' +
        '<h3 class="cv-h">검사 기록</h3><table class="cv-log"><thead><tr><th>검사일</th><th>시간</th><th>기온 / 습도</th><th>써모라벨</th><th>잔류세제</th><th>ATP</th><th>외관</th></tr></thead><tbody>' + log + '</tbody></table>' +
        '<footer class="cv-foot"><div>검사자 <b>' + E(inspNames(f).join(' · ') || '-') + '</b> · 팀장 <b>' + E((data.signers || {}).lead || '') + '</b> ' + (sg.lead ? '결재' : '미결재') + ' · 대표이사 <b>' + E((data.signers || {}).boss || '') + '</b> ' + (sg.boss ? '결재' : '미결재') + '</div>' +
        '<div class="mute">주식회사 포아브 · 경북 포항시 북구 한동로 386 · 첨부: 품질 관리 일지' + (opt.photos ? ', 검사 사진' : '') + '</div></footer>' +
        '</section>';
    }

    function phChart(f) {
      // 이달에 더 많이 쓴 단위(pH 또는 ppm)로 그려요
      const ppm = f.ppms.length > f.phs.length;
      const pts = f.rows.filter((r) => !W.blank(r.ph) && !isNaN(Number(r.ph)) && (r.phUnit === 'ppm') === ppm);
      const w = 330, h = 132, l = 34, rr = 22, t = 14, b = 26;
      const lo = ppm ? 0 : 6, hi = ppm ? 10 : 8.5, bandLo = ppm ? 0 : W.HYG_STD.phMin, bandHi = ppm ? W.HYG_STD.ppmMax : W.HYG_STD.phMax, y = (v) => t + (h - t - b) * (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo));
      const n = Math.max(pts.length, 1), x = (i) => l + (w - l - rr) * (n === 1 ? 0.5 : i / (n - 1));
      let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart" role="img" aria-label="잔류세제 pH 추이">';
      s += '<rect x="' + l + '" y="' + y(bandHi) + '" width="' + (w - l - rr) + '" height="' + (y(bandLo) - y(bandHi)) + '" class="band"/>';
      (ppm ? [0, 5, 10] : [6, 7, 8]).forEach((v) => { s += '<line x1="' + l + '" x2="' + (w - rr) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/><text x="' + (l - 6) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + v + '</text>'; });
      if (pts.length > 1) s += '<polyline class="ln" points="' + pts.map((p, i) => x(i) + ',' + y(+p.ph)).join(' ') + '"/>';
      pts.forEach((p, i) => { s += '<circle cx="' + x(i) + '" cy="' + y(+p.ph) + '" r="4" class="pt' + (p.phRes === '불량' ? ' bad' : '') + '"/><text x="' + x(i) + '" y="' + (y(+p.ph) - 8) + '" class="vl" text-anchor="middle">' + E(p.ph) + '</text><text x="' + x(i) + '" y="' + (h - 8) + '" class="ax" text-anchor="middle">' + (+p.date.slice(5, 7)) + '/' + (+p.date.slice(8, 10)) + '</text>'; });
      if (!pts.length) s += '<text x="' + (w / 2) + '" y="' + (h / 2) + '" class="ax" text-anchor="middle">잔류세제 기록이 없어요</text>';
      s += '</svg>';
      return '<div class="cv-box"><h3>잔류세제 ' + (ppm ? '농도(ppm)' : 'pH') + ' 추이 <small>초록 띠: 양호 범위' + (ppm ? ' 5ppm 이하' : '') + '</small></h3>' + s + '</div>';
    }

    /** 일정 설명: 기본이면 '매주 수요일 · ATP 셋째 수요일', 바꾼 일정이면 실제 요일로 (예: 매주 월요일 · ATP 11/30) */
    function planText(f) {
      if (!data.plan) return '매주 수요일 · ATP 셋째 수요일';
      const wd = Array.from(new Set(f.weekPlan.map((d) => W.weekday(d))));
      const a = f.atpPlan ? ' · ATP ' + (+f.atpPlan.slice(5, 7)) + '/' + (+f.atpPlan.slice(8, 10)) : '';
      return (wd.length === 1 ? '매주 ' + wd[0] + '요일' : '정한 검사일') + a;
    }
    function scheduleBox(f) {
      const items = Object.keys(f.plan).sort().map((d) => {
        const p = f.plan[d], rec = f.rows.find((r) => W.weekStart(r.date) === W.weekStart(d) && (p.atp ? (r.atp || r.atpRes) : (r.thermo || r.ph || r.phRes || r.look)));
        const st = rec ? 'ok' : d > f.t ? 'wait' : 'miss';
        return '<li class="' + st + '"><span>' + (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) + ' ' + W.weekday(d) + '</span><span>' + [p.week ? '주간 검사' : '', p.atp ? 'ATP' : ''].filter(Boolean).join(' + ') + '</span><b>' + (rec ? '✓ ' + (rec.date !== d ? (+rec.date.slice(8, 10)) + '일 실시' : '실시') : st === 'wait' ? '예정' : '미실시') + '</b></li>';
      }).join('');
      return '<div class="cv-box"><h3>검사 일정 준수 <small>' + planText(f) + '</small></h3><ul class="sched">' + items + '</ul></div>';
    }

    /* ② 품질 관리 일지 (엑셀 양식 그대로, A4 가로) */
    function form(f) {
      const sg = data.sign || {}, inspL = inspNames(f), insp = inspL.join(' · ');
      const by = {}; f.rows.forEach((r) => { by[r.date] = r; });
      const rows = W.monthDates(Y, M).map((d, i) => {
        const r = by[d] || {}, red = W.isRed(d);
        const tm = r.time ? r.time.replace(':', ' : ') : ':';
        const th = r.temp || r.hum ? E(r.temp || '') + ' / ' + E(r.hum || '') : '/';
        return '<tr><td class="' + (red ? 'red' : '') + '">' + (+d.slice(5, 7)) + '월' + (+d.slice(8, 10)) + '일</td><td class="' + (red ? 'red' : '') + '">' + W.weekday(d) + '</td>' +
          '<td>' + tm + '</td><td>' + th + '</td><td>' + res(r.thermo) + '</td><td>' + res(r.phRes) + (r.ph ? ' <small>(' + E(W.hygPhText(r)) + ')</small>' : '') + '</td>' +
          '<td>' + res(r.atpRes) + (r.atp ? ' <small>(' + E(r.atp) + ')</small>' : '') + '</td><td>' + res(r.look) + (Number(r.waste) ? ' <small>폐기 ' + E(r.waste) + '</small>' : '') + '</td>' +
          (i === 0 ? '<td class="crit" rowspan="' + W.daysIn(Y, M) + '"><div class="crit-in" style="height:calc(' + W.daysIn(Y, M) + ' * 4.35mm - 2px)">' + criteria() + '</div></td>' : '') + '</tr>';
      }).join('');
      return '<section class="sheet land qform">' +
        '<div class="qf-top"><div><span class="qf-no">FOAV-Q-' + Y + '-' + M + '</span><span class="qf-note">* 학교에는 해당 검사(측정)내역 이미지 별도 첨부하여 매월 제공</span></div>' +
        '<table class="qf-sign"><tr><td rowspan="2" class="qf-k">결<br>재</td><td>검사자</td><td>팀장</td><td>대표이사</td></tr>' +
        '<tr class="sg"><td>' + inspL.map((n) => ((data.signImgs || {})[n]) ? signCell(n, true) : '<span class="insp-n">' + E(n) + '</span>').join('') + '</td><td>' + signCell(sg.lead && sg.lead.name, !!sg.lead) + '</td><td>' + signCell(sg.boss && sg.boss.name, !!sg.boss) + '</td></tr></table></div>' +
        '<h1 class="qf-title">품질 관리 일지</h1>' +
        '<table class="qf"><colgroup><col style="width:10%"><col style="width:4%"><col style="width:8.5%"><col style="width:10.5%"><col style="width:11.5%"><col style="width:12%"><col style="width:11.5%"><col style="width:9%"><col style="width:23%"></colgroup>' +
        '<thead><tr class="yr"><th colspan="7">' + Y + '년</th><th>검사자</th><th class="ppl">' + E(insp) + '</th></tr>' +
        '<tr><th colspan="2" class="g">날짜</th><th class="g">측정시간</th><th class="g">온도/습도</th><th class="c1">Thermolabel / 결과</th><th class="c2">잔류세제 측정</th><th class="c3">ATP 오염도 측정</th><th class="c4">외관</th><th class="c5">검사기준</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
        '<p class="qf-foot">온도/습도: 측정 시각의 ' + E(data.loc || '') + ' 기온·습도 (Open-Meteo 날씨 자료) · ATP 괄호 안은 측정값(RLU)</p>' +
        '</section>';
    }
    function criteria() {
      return '<div class="cr"><b class="cr-h c1">Thermolabel <small>주 1회 검사</small></b><p>온도라벨 사용<br>- 라벨 색상 변화 - <span class="blue">양호</span><br>"온도 71" 이상 양호</p></div>' +
        '<div class="cr"><b class="cr-h c2">잔류세제 측정 <small>주 1회 검사</small></b><p>- <span class="blue">5PPM 이하 양호 or PH 7 양호</span></p>' +
        '<div class="ppm"><div class="ppm-bar"></div><div class="lbl"><span>0</span><span>5ppm 이하 권장</span><span>1000 ppm</span></div><div class="phs"><i>7</i><i>8</i><i>9</i><i>10</i><i>11</i><i>12</i></div><div class="lbl"><span>순수한물</span><span>세제 → pH</span></div></div></div>' +
        '<div class="cr"><b class="cr-h c3">오염도 검사 <small>월 1회 검사</small></b><p>ATP측정기 사용<br>- <span class="blue">30RLU 이하 양호</span> (측정값 기록)<br>스테인레스 200RLU 이하 양호 기준</p></div>' +
        '<div class="cr"><b class="cr-h c4">외관 불량 기준 <small>폐기수량</small></b><p>육안 검사<br>- 찌그러짐 2곳 이상 <span class="redt">불량</span><br>- 후지 틀어짐 2곳 이상 <span class="redt">불량</span></p></div>';
    }

    /* ③ 사진 첨부 */
    function photoPages(f) {
      const pages = [];
      const fig = (id, cap, cls) => '<figure class="' + (cls || '') + '"><img data-id="' + E(id) + '" alt=""><figcaption>' + cap + '</figcaption></figure>';
      const sec = (n, title, body) => '<section class="sheet port flow photos"><h2 class="ph-h"><span>첨부 ' + n + '</span>' + title + '</h2>' + body + '</section>';
      let n = 1;
      const ph = f.rows.filter((r) => r.photos && (r.photos.ph || []).length);
      if (ph.length) pages.push(sec(n++, '잔류세제 측정', '<div class="figs two">' + ph.flatMap((r) => r.photos.ph.map((id) => fig(id, dd(r.date) + ' (' + W.weekday(r.date) + ') ' + E(r.time || '') + ' · ' + (r.ph ? '<b>' + E(W.hygPhText(r)) + '</b> ' : '') + res(r.phRes)))).join('') + '</div>'));
      // ATP: ① 식판 검사 ② 검사 장면 전체 ③ 결과값 — 정해진 3칸 (빈 칸은 건너뜀)
      const atp = f.rows.filter((r) => r.photos && (r.photos.atp || []).some(Boolean));
      atp.forEach((r) => {
        const shots = r.photos.atp.map((id, i) => ({ id, i })).filter((x) => x.id);
        const cap = (i) => (W.ATP_SHOTS[i] ? '<b>' + '①②③'[i] + ' ' + W.ATP_SHOTS[i].t + '</b> · ' : '사진 ' + (i + 1) + ' · ') + dd(r.date) + ' ' + E(r.time || '');
        pages.push(sec(n++, M + '월(' + dd(r.date) + '자) ATP 검사 결과', '<p class="ph-sub">측정값 <b>' + E(r.atp || '-') + ' RLU</b> · ' + res(r.atpRes) + ' (기준 30 RLU 이하)</p><div class="figs atp3">' +
          shots.map((x) => fig(x.id, cap(x.i), x.i === 2 ? 'big' : '')).join('') + '</div>'));
      });
      const th = f.rows.filter((r) => r.photos && (r.photos.thermo || []).length);
      if (th.length) pages.push(sec(n++, '써모라벨 시험', '<div class="thermo-grid">' + th.flatMap((r) => r.photos.thermo.map((id) => '<div class="tg"><p>' + dot(r.date) + '</p><img data-id="' + E(id) + '" alt=""><small>' + res(r.thermo) + '</small></div>')).join('') + '</div>'));
      const lk = f.rows.filter((r) => r.photos && (r.photos.look || []).length);
      if (lk.length) pages.push(sec(n++, '외관 검사', '<div class="figs two">' + lk.flatMap((r) => r.photos.look.map((id) => fig(id, dd(r.date) + ' · ' + res(r.look) + (Number(r.waste) ? ' · 폐기 ' + E(r.waste) + '개' : '')))).join('') + '</div>'));
      return pages;
    }

    /* 화면용: 사진이 화면 가까이 올 때만 받아서, 작게 줄여(긴 변 700px) 보여 줘요. PDF 저장 땐 loadPics 가 원본으로 바꿔요 */
    const small = {};
    let watcher = null;
    async function getPic(id) {
      if (pics[id] == null) {
        pics[id] = o.call({ action: 'admin.hygPhoto', id }).then((r) => (r.ok ? 'data:' + r.type + ';base64,' + r.data : ''), () => '');
      }
      return pics[id];
    }
    function shrinkUrl(url) {
      return new Promise((ok) => {
        const im = new Image();
        im.onload = () => {
          const k = Math.min(1, 700 / Math.max(im.width, im.height));
          if (k >= 1) return ok(url);
          const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.7));
        };
        im.onerror = () => ok(url); im.src = url;
      });
    }
    function lazyPics() {
      if (watcher) watcher.disconnect();
      const imgs = [...q('.hr-doc').querySelectorAll('img[data-id]')];
      const show = async (img) => {
        const id = img.dataset.id;
        if (!small[id]) { const u = await getPic(id); small[id] = u ? await shrinkUrl(u) : ''; }
        if (small[id] && !img.dataset.full) img.src = small[id];
      };
      if (!('IntersectionObserver' in window)) { imgs.forEach(show); return; }
      watcher = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { watcher.unobserve(e.target); show(e.target); } }), { rootMargin: '600px 0px' });
      imgs.forEach((img) => watcher.observe(img));
    }
    async function loadPics() {
      const imgs = [...q('.hr-doc').querySelectorAll('img[data-id]')];
      await Promise.all(imgs.map(async (img) => {
        const id = img.dataset.id;
        const u = await getPic(id);
        if (u && img.src !== u) { img.dataset.full = '1'; img.src = u; await img.decode().catch(() => {}); }
      }));
    }

    return { load: (y, m) => load(y, m), reload: () => Y && load(Y, M) };
  };
})();
