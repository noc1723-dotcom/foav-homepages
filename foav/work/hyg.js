/* 위생검사 (품질 관리 일지) — 작업자 폰 화면
 *
 * Work.hygPhone({ api, show, toast, back, cardEl, areaEl })
 *   cardEl: 입력 화면 위 알림 카드 자리 / areaEl: 검사 적는 화면 자리
 *   검사 날: 매주 수요일(쉬는 날이면 앞 평일) + 셋째 수요일 ATP (같은 날 함께)  → common.js W.hygPlan
 */
(() => {
  const W = window.Work;
  const pad = (n) => String(n).padStart(2, '0');
  const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const md = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10));
  const KIND = Object.fromEntries(W.HYG_KINDS.map((k) => [k.k, k]));

  W.hygPhone = (o) => {
    const { api, toast } = o;
    const cache = {};      // 달 → 기록 목록
    const plans = {};      // 달 → 관리자가 바꾼 검사일 (없으면 기본)
    const pics = {};       // 사진 id → 화면에 보일 주소
    let cur = null;        // 지금 적는 날의 값
    let busy = 0;          // 올라가는 중인 사진 수

    const loadMonth = async (m, fresh) => {
      if (cache[m] && !fresh) return cache[m];
      const r = await api({ action: 'worker.hyg', month: m });
      if (!r.ok) throw new Error(r.error);
      cache[m] = r.rows || []; plans[m] = r.plan || null;
      return cache[m];
    };

    /* ── 알림 카드: 오늘 검사하는 날인지, 이번 주에 아직 안 했는지 ── */
    async function card() {
      const el = o.cardEl;
      const t = W.today(), m = t.slice(0, 7);
      let rows;
      try {
        rows = (await loadMonth(m, true)).slice();
        const ws = W.weekStart(t);
        if (ws.slice(0, 7) !== m) rows = rows.concat(await loadMonth(ws.slice(0, 7)));
        const lw = W.addDays(ws, -7).slice(0, 7); // 지난주 확인용 (12-17)
        if (lw !== m && lw !== ws.slice(0, 7)) rows = rows.concat(await loadMonth(lw));
      } catch (e) { el.hidden = true; return; }
      const plan = W.hygPlan(+m.slice(0, 4), +m.slice(5, 7), plans[m]);
      const weekDay = Object.keys(plan).find((d) => plan[d].week && W.weekStart(d) === W.weekStart(t)) || '';
      const atpDay = Object.keys(plan).find((d) => plan[d].atp) || '';
      const weekDone = W.hygWeekDone(rows, t), atpDone = W.hygMonthAtp(rows, m);
      const needWeek = weekDay && weekDay <= t && !weekDone;
      const needAtp = atpDay && atpDay <= t && !atpDone;
      // 지난주 검사를 빠뜨렸는지 (지난주에 검사일이 있었는데 기록이 없으면)
      const lws = W.addDays(W.weekStart(t), -7), lm = lws.slice(0, 7);
      const lplan = Object.assign({}, W.hygPlan(+lm.slice(0, 4), +lm.slice(5, 7), plans[lm]), plan);
      const lastDay = Object.keys(lplan).find((d) => lplan[d].week && W.weekStart(d) === lws) || '';
      const needLast = !!(lastDay && !W.hygWeekDone(rows, lastDay));
      if (o.onNotice) o.onNotice({ needWeek: !!needWeek, needAtp: !!needAtp, needLast, weekDay, atpDay, lastDay, today: t });
      const next = Object.keys(plan).filter((d) => d > t && (plan[d].week || plan[d].atp)).sort()[0] || '';
      let html, alert = false;
      if (needWeek || needAtp) {
        alert = true;
        const what = [needWeek ? '써모라벨 · 잔류세제 · 외관' : '', needAtp ? 'ATP 오염도 (이달 1회)' : ''].filter(Boolean).join(' + ');
        const head = (weekDay === t || atpDay === t) ? '🧪 오늘은 위생검사 날이에요' : '🧪 이번 주 위생검사가 아직이에요 (' + md(weekDay || atpDay) + ' ' + W.weekday(weekDay || atpDay) + ')';
        html = '<p class="hyg-h">' + head + '</p><p class="hyg-what">' + what + '<br><span>사진을 찍어 올리면 잔류세제·ATP 숫자는 AI가 읽고, 온도·습도는 날씨로 자동으로 들어가요.</span></p>';
      } else {
        html = '<p class="hyg-h ok">🧪 위생검사 ' + (weekDone ? '이번 주 완료 ✓' : '') + '</p><p class="hyg-what">' +
          (next ? '다음 검사: ' + md(next) + ' (' + W.weekday(next) + ')' + (plan[next].atp ? ' · ATP 포함' : '') : '이달 검사 일정이 끝났어요.') + '</p>';
      }
      // 12-17 대표님: 작업일지 화면엔 카드 대신 위생검사일지 책갈피에 할 일 숫자 스티커
      if (o.onPending) o.onPending((needWeek ? 1 : 0) + (needAtp ? 1 : 0));
      if (o.noCard && o.noCard()) { el.hidden = true; return; }
      el.innerHTML = html + '<button class="btn ' + (alert ? '' : 'ghost') + '" type="button" id="hygGo">' + (alert ? '📷 검사 적으러 가기' : '위생검사 적기 · 보기') + '</button>';
      el.classList.toggle('alert', alert);
      el.hidden = false;
      el.querySelector('#hygGo').addEventListener('click', () => open(t));
    }

    /* ── 검사 적는 화면 ── */
    const seg = (name, v) => '<div class="seg" data-seg="' + name + '">' + ['양호', '불량'].map((x) => '<button type="button" data-v="' + x + '" aria-pressed="' + (v === x) + '">' + x + '</button>').join('') + '</div>';
    const tiles = (k) => '<div class="ph-tiles" data-tiles="' + k + '"></div><label class="ph-add"><input type="file" accept="image/*" capture="environment" data-add="' + k + '"' + (k === 'atp' ? ' multiple' : '') + ' hidden>📷 사진 ' + (k === 'atp' ? '찍기 (여러 장)' : '찍기') + '</label>';

    async function open(d) {
      o.show();
      const a = o.areaEl;
      a.innerHTML = '<section class="card"><p class="mute">불러오는 중…</p></section>';
      window.scrollTo({ top: 0 });
      let rows;
      try { rows = await loadMonth(d.slice(0, 7)); } catch (e) { a.innerHTML = '<section class="card"><p class="msg err">' + W.esc(e.message) + '</p></section>'; return; }
      const row = rows.find((r) => r.date === d);
      cur = row ? JSON.parse(JSON.stringify(row)) : { date: d, photos: {} };
      for (const k of W.HYG_KINDS) cur.photos[k.k] = (cur.photos && cur.photos[k.k]) || [];
      const plan = W.hygPlan(+d.slice(0, 4), +d.slice(5, 7), plans[d.slice(0, 7)])[d] || {};
      const isNew = !row;
      if (isNew && d === W.today()) cur.time = nowHM();
      if (isNew) { cur.thermo = '양호'; cur.look = '양호'; } // 새로 적는 날은 결과 기본값 '양호' (불량일 때만 눌러 바꿔요, 12-16)
      a.innerHTML = '<section class="card hyg-form">' +
        '<div class="mhead"><button class="arrow" id="hBack" type="button" aria-label="돌아가기">‹</button><h2>위생검사</h2><span style="width:38px"></span></div>' +
        '<div class="field" style="margin-top:8px"><label for="hDate">검사 날짜</label><input type="date" id="hDate" value="' + d + '" max="' + W.today() + '"></div>' +
        '<p class="hyg-plan">' + (plan.week || plan.atp ? '이날 할 검사: ' + [plan.week ? '주간 검사 (써모라벨·잔류세제·외관)' : '', plan.atp ? 'ATP 오염도 (이달 1회)' : ''].filter(Boolean).join(' + ') : '정해진 검사 날은 아니지만 적을 수 있어요.') + '</p>' +
        '<div class="grid3">' +
          '<div class="field"><label for="hTime">측정 시간</label><input type="time" id="hTime" value="' + W.esc(cur.time || '') + '"></div>' +
          '<div class="field"><label for="hTemp">온도 ℃</label><input id="hTemp" inputmode="decimal" value="' + W.esc(cur.temp || '') + '"></div>' +
          '<div class="field"><label for="hHum">습도 %</label><input id="hHum" inputmode="decimal" value="' + W.esc(cur.hum || '') + '"></div>' +
        '</div>' +
        '<button class="linkish" type="button" id="hWx">🌤 포항 한동로 날씨로 다시 받기</button> <span class="small mute" id="hWxMsg"></span>' +

        '<div class="hyg-block"><h3>① Thermolabel (써모라벨) <small>라벨 색이 바뀌면 양호 · 71℃ 이상</small></h3>' + tiles('thermo') + '<p class="lab">결과</p>' + seg('thermo', cur.thermo) + '</div>' +
        '<div class="hyg-block"><h3>② 잔류세제 측정 <small>5ppm 이하 또는 pH 7 부근이면 양호</small></h3><p class="ai-note">🤖 측정기 화면 사진을 올리면 <b>AI가 측정값과 결과(양호·불량)를 자동으로 입력</b>해요.</p>' + tiles('ph') +
          '<div class="unit-seg" data-unit><span>측정 단위</span>' + ['pH', 'ppm'].map((u) => '<button type="button" data-u="' + u + '" aria-pressed="' + ((cur.phUnit || 'pH') === u) + '">' + u + '</button>').join('') + '</div>' +
          '<div class="grid2" style="margin-top:8px"><div class="field"><label for="hPh" id="hPhLab">' + ((cur.phUnit || 'pH') === 'ppm' ? '농도 ppm' : 'pH 값') + '</label><input id="hPh" inputmode="decimal" placeholder="사진 올리면 자동" value="' + W.esc(cur.ph || '') + '"></div><div class="field"><label>결과</label>' + seg('phRes', cur.phRes) + '</div></div></div>' +
        '<details class="hyg-block" id="hAtpBox" open><summary><h3>③ ATP 오염도 측정 <small>달 1회 · 30 RLU 이하 양호</small></h3></summary>' +
          '<p class="atp-guide">아래 순서대로 <b>3장</b>을 찍어 주세요.</p><p class="ai-note">🤖 ③ 결과값 사진을 올리면 <b>AI가 측정값과 결과(양호·불량)를 자동으로 입력</b>해요.</p><div class="atp-shots" data-atp></div>' +
          '<div class="grid2" style="margin-top:8px"><div class="field"><label for="hAtp">측정값 RLU</label><input id="hAtp" inputmode="decimal" placeholder="사진 올리면 자동" value="' + W.esc(cur.atp || '') + '"></div><div class="field"><label>결과</label>' + seg('atpRes', cur.atpRes) + '</div></div></details>' +
        '<div class="hyg-block"><h3>④ 외관 검사 <small>찌그러짐·뒤틀림 2곳 이상 불량</small></h3>' +
          '<p class="lab">결과</p>' + seg('look', cur.look) +
          '</div>' + // 외관 사진 올리기 줄은 뺐어요 (12-16 대표님) — 예전에 올린 외관 사진은 그대로 남아요
        '<button class="btn" id="hSave" type="button" style="margin-top:14px">저장하기</button>' +
        '<p class="msg" id="hMsg" role="status"></p>' +
        (row ? '<p class="small mute" style="margin:6px 0 0;text-align:center">검사자 ' + W.esc(row.by || '') + ' · 마지막 저장 ' + W.esc(row.at || '') + '</p>' : '') +
        '</section>';
      const $ = (id) => a.querySelector('#' + id);
      const at = cur.photos.atp || []; cur.photos.atp = [0, 1, 2].map((i) => at[i] || ''); // ATP 는 정해진 3칸
      W.HYG_KINDS.forEach((k) => (k.k === 'atp' ? drawAtp() : drawTiles(k.k)));
      a.querySelectorAll('.seg').forEach((s) => s.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const k = s.dataset.seg, v = cur[k] === b.dataset.v ? '' : b.dataset.v; // 한 번 더 누르면 지워요
        cur[k] = v; s.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v)));
      }));
      const setSeg = (k, v) => { cur[k] = v; const s = a.querySelector('[data-seg="' + k + '"]'); s.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v))); };
      cur.phUnit = cur.phUnit || 'pH';
      const setUnit = (u) => {
        cur.phUnit = u;
        a.querySelectorAll('[data-u]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.u === u)));
        $('hPhLab').textContent = u === 'ppm' ? '농도 ppm' : 'pH 값';
        const j = W.hygJudge('ph', $('hPh').value, u); if (j) setSeg('phRes', j);
      };
      a.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', () => setUnit(b.dataset.u)));
      $('hPh').addEventListener('change', () => { const j = W.hygJudge('ph', $('hPh').value, cur.phUnit); if (j) setSeg('phRes', j); });
      $('hAtp').addEventListener('change', () => { const j = W.hygJudge('atp', $('hAtp').value); if (j) setSeg('atpRes', j); });
      uiRef = { setSeg, setUnit, $ };
      a.querySelectorAll('[data-add]').forEach((inp) => inp.addEventListener('change', async () => {
        const k = inp.dataset.add, files = [...inp.files]; inp.value = '';
        for (const f of files) await upload(k, f, uiRef);
      }));
      $('hBack').addEventListener('click', async () => { if (busy && !(await W.ask('사진이 아직 올라가는 중이에요. 그래도 나갈까요?', { yes: '나가기' }))) return; o.back(); });
      $('hDate').addEventListener('change', () => { const v = $('hDate').value; if (v && v <= W.today()) open(v); });
      const wx = async (quiet) => {
        $('hWxMsg').textContent = '받는 중…';
        try {
          const r = await api({ action: 'worker.hygWeather', date: $('hDate').value, time: $('hTime').value });
          if (!r.ok) throw new Error(r.error);
          $('hTemp').value = r.temp; $('hHum').value = r.hum;
          $('hWxMsg').textContent = r.loc + ' 날씨 · ' + ($('hTime').value || '지금');
        } catch (e) { $('hWxMsg').textContent = quiet ? '' : e.message; }
      };
      $('hWx').addEventListener('click', () => wx(false));
      $('hTime').addEventListener('change', () => wx(true));
      if (!cur.temp && !cur.hum) wx(true);
      $('hSave').addEventListener('click', save);
    }

    /* ATP 3칸: 칸마다 찍을 장면 안내 + 찍기·다시 찍기 */
    let uiRef = null;
    const atpBusy = {};
    function drawAtp() {
      const box = o.areaEl.querySelector('[data-atp]');
      if (!box) return;
      box.innerHTML = W.ATP_SHOTS.map((g, i) => {
        const id = cur.photos.atp[i], wait = atpBusy[i];
        const pic = wait ? '<img src="' + wait + '" alt=""><span class="wait">' + (i === 2 ? '숫자 읽는 중…' : '올리는 중…') + '</span>'
          : id ? '<img alt="ATP 사진 ' + (i + 1) + '" data-id="' + W.esc(id) + '" src="' + (pics[id] || '') + '">' : '<span class="empty">📷</span>';
        return '<div class="atp-shot' + (id ? ' done' : '') + '"><div class="ash-pic">' + pic + '</div>' +
          '<p class="ash-t"><b>' + (i + 1) + '</b> ' + g.t + (id ? ' ✓' : '') + '</p><p class="ash-d">' + g.d + '</p>' +
          '<label class="ash-btn"><input type="file" accept="image/*" capture="environment" data-slot="' + i + '" hidden>' + (id ? '다시 찍기' : '찍기') + '</label></div>';
      }).join('');
      box.querySelectorAll('[data-slot]').forEach((inp) => inp.addEventListener('change', async () => {
        const f = inp.files[0]; inp.value = ''; if (f) await upload('atp', f, uiRef, +inp.dataset.slot);
      }));
      box.querySelectorAll('img[data-id]').forEach(async (img) => {
        const id = img.dataset.id; if (pics[id]) return;
        try { const r = await api({ action: 'worker.hygPhoto', id }); if (r.ok) { pics[id] = 'data:' + r.type + ';base64,' + r.data; img.src = pics[id]; } } catch (e) {}
      });
    }

    function drawTiles(k) {
      const box = o.areaEl.querySelector('[data-tiles="' + k + '"]');
      if (!box) return;
      box.innerHTML = cur.photos[k].map((id, i) => '<div class="ph-tile"><img alt="' + KIND[k].short + ' 사진 ' + (i + 1) + '" data-id="' + W.esc(id) + '" src="' + (pics[id] || '') + '"><button type="button" data-del="' + i + '" aria-label="사진 빼기">✕</button></div>').join('');
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await W.ask('이 사진을 뺄까요?', { yes: '빼기', danger: true }))) return;
        cur.photos[k].splice(+b.dataset.del, 1); drawTiles(k);
      }));
      box.querySelectorAll('img').forEach(async (img) => { // 저장돼 있던 사진은 서버에서 받아 보여요
        const id = img.dataset.id; if (pics[id]) return;
        try { const r = await api({ action: 'worker.hygPhoto', id }); if (r.ok) { pics[id] = 'data:' + r.type + ';base64,' + r.data; img.src = pics[id]; } } catch (e) {}
      });
    }

    async function upload(k, file, ui, slot) {
      const isAtp = k === 'atp', tmp = document.createElement('div');
      if (!isAtp) { tmp.className = 'ph-tile up'; tmp.innerHTML = '<span>올리는 중…</span>'; o.areaEl.querySelector('[data-tiles="' + k + '"]').appendChild(tmp); }
      busy++;
      try {
        const url = await W.shrink(file, 1600);
        if (isAtp) { atpBusy[slot] = url; drawAtp(); }
        else { tmp.innerHTML = '<img alt=""><span>' + (k === 'ph' ? '숫자 읽는 중…' : '올리는 중…') + '</span>'; tmp.querySelector('img').src = url; }
        const r = await api({ action: 'worker.hygUpload', date: cur.date, kind: k, slot: isAtp ? slot + 1 : undefined, image: url.split(',')[1] });
        if (!r.ok) throw new Error(r.error);
        pics[r.id] = url;
        if (isAtp) cur.photos.atp[slot] = r.id; else cur.photos[k].push(r.id);
        if (r.read && r.read.value && (k === 'ph' || k === 'atp')) {
          const inp = ui.$(k === 'ph' ? 'hPh' : 'hAtp');
          inp.value = r.read.value;
          if (k === 'ph' && (r.read.unit === 'pH' || r.read.unit === 'ppm')) ui.setUnit(r.read.unit);
          const j = W.hygJudge(k, r.read.value, cur.phUnit); if (j) ui.setSeg(k === 'ph' ? 'phRes' : 'atpRes', j);
          toast((k === 'ph' ? W.hygPhText({ ph: r.read.value, phUnit: cur.phUnit }) : 'ATP ' + r.read.value + ' RLU') + ' 읽었어요. 맞는지 확인해 주세요');
        } else if (k === 'thermo' && !cur.thermo) ui.setSeg('thermo', '양호');
        else if ((k === 'ph' || k === 'atp') && r.read && !r.read.value && r.read.meter === false) toast('사진에서 측정기 숫자를 못 찾았어요. 직접 적어 주세요');
      } catch (e) { toast(e.message); }
      finally { busy--; if (isAtp) { delete atpBusy[slot]; drawAtp(); } else drawTiles(k); }
    }

    async function save() {
      const a = o.areaEl, $ = (id) => a.querySelector('#' + id), msg = $('hMsg');
      if (busy) { msg.className = 'msg err'; msg.textContent = '사진이 다 올라간 뒤에 저장해 주세요.'; return; }
      const values = {
        time: $('hTime').value, temp: $('hTemp').value.trim(), hum: $('hHum').value.trim(),
        thermo: cur.thermo || '', ph: $('hPh').value.trim(), phUnit: $('hPh').value.trim() ? cur.phUnit || 'pH' : '', phRes: cur.phRes || '',
        atp: $('hAtp').value.trim(), atpRes: cur.atpRes || '', look: cur.look || ''
      };
      const any = values.thermo || values.phRes || values.ph || values.atp || values.atpRes || values.look || W.HYG_KINDS.some((k) => cur.photos[k.k].some(Boolean));
      if (!any) { msg.className = 'msg err'; msg.textContent = '검사 결과나 사진을 하나 이상 넣어 주세요.'; return; }
      $('hSave').disabled = true; msg.className = 'msg'; msg.textContent = '저장하는 중…';
      try {
        const r = await api({ action: 'worker.hygSave', date: cur.date, values, photos: cur.photos });
        if (!r.ok) throw new Error(r.error);
        delete cache[cur.date.slice(0, 7)];
        toast('위생검사를 저장했어요 ✓');
        o.back();
      } catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
      finally { $('hSave').disabled = false; }
    }

    return { card, open };
  };
})();
