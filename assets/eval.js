/* 評量表單：主治掃 PGY 的 QR code（e/#q=…），或從主治頁點「評量」（e/#q=…&d=日期&c=班別&v=att） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hash();
  var MODES = { '已評': '送出回饋', '互動太少': '送出：今天互動太少', 'PGY未到': '送出：PGY 今天沒跟到我' };
  var st = null, ctx = null;

  function start() {
    if (!ED.ready()) return;
    if (!H.q) return ED.fail(root, new Error('這個網址少了 PGY 的 QR 代碼，請重新掃描 QR code。'));
    ED.loading(root, '讀取 PGY 與班表…');
    ED.call('evalCtx', { q: H.q, d: H.d || '', c: H.c || '' }).then(function (c) { ctx = c; init(); }, function (e) { ED.fail(root, e, start); });
  }
  function strip(t) { return String(t || '').replace(/\s*\[\d+(?:[–,、]\s*\d+)*\]/g, ''); }
  function dev() { return ED.store('dev'); }
  function draftKey() { return 'draft.' + H.q; }

  function init(keep) {
    var d = keep ? null : ED.store(draftKey());
    if (d && (Date.now() - d.savedAt > 12 * 3600e3 || d.pgy !== ctx.pgy.name)) { ED.store(draftKey(), null); d = null; }
    var old = st || {};
    st = {
      pgy: ctx.pgy.name, shiftKey: ctx.detected || (ctx.shifts[0] ? ctx.shifts[0].key : 'manual'), manual: { date: ctx.today, code: '' },
      attending: '', items: ctx.items, skipped: [], scores: {}, patients: '', good: '', better: '', flag: false, pdNote: '', mode: '已評',
      pin: '', remember: !!ctx.cfg.allowRemember, busy: false, error: '', done: null, loadingItems: false, pinMsg: '', pdOpen: false
    };
    if (keep) { ['attending', 'patients', 'good', 'better', 'flag', 'pdNote', 'mode'].forEach(function (k) { st[k] = old[k]; }); }
    st.attending = st.attending || defaultAttending();
    if (d) {
      ['shiftKey', 'manual', 'attending', 'items', 'skipped', 'scores', 'patients', 'good', 'better', 'flag', 'pdNote', 'mode'].forEach(function (k) { if (d[k] !== undefined) st[k] = d[k]; });
      st.restored = true;
    }
    if (st.shiftKey !== 'manual' && !shift()) st.shiftKey = ctx.shifts[0] ? ctx.shifts[0].key : 'manual';
    draw();
  }
  function shift() { return ctx.shifts.filter(function (s) { return s.key === st.shiftKey; })[0] || null; }
  function defaultAttending() {
    var r = dev(), s = shift();
    if (r && ctx.attendings.indexOf(r.name) >= 0) return r.name;
    return s && s.atts.length ? s.atts[0] : '';
  }
  function deviceOk() { var r = dev(); return !!(r && r.name === st.attending); }
  function asked() { return st.items.fixed.concat(st.items.pick); }
  function patientsOk() { return /^\d{1,2}$/.test(String(st.patients)); }
  function target() { var s = shift(); return s ? { date: s.date, code: s.code } : { date: st.manual.date, code: st.manual.code.trim() }; }
  function missing() {
    var m = [], t = target();
    if (!st.attending) m.push('主治');
    if (!t.date || !t.code) m.push('班別');
    if (st.mode === '已評') {
      if (!patientsOk()) m.push('病人數');
      var n = asked().filter(function (it) { return !st.scores[it.code]; }).length;
      if (n) m.push(n + ' 題');
      if (ctx.cfg.requireText && !st.good.trim()) m.push('做得好');
      if (ctx.cfg.requireText && !st.better.trim()) m.push('下次可以更好');
    }
    if (st.attending && ctx.cfg.needPin && !deviceOk() && !/^\d{4}$/.test(st.pin)) m.push('PIN');
    return m;
  }
  function saveDraft() {
    if (st.done) return;
    ED.store(draftKey(), { savedAt: Date.now(), pgy: st.pgy, shiftKey: st.shiftKey, manual: st.manual, attending: st.attending, items: st.items, skipped: st.skipped,
      scores: st.scores, patients: st.patients, good: st.good, better: st.better, flag: st.flag, pdNote: st.pdNote, mode: st.mode });
  }

  function itemHtml(it, swappable) {
    var v = st.scores[it.code] || 0, h = '<section class="ev-item" data-code="' + esc(it.code) + '">';
    h += '<div class="ev-q"><b>' + esc(it.title) + '</b>' + (it.fixed ? '<span class="ev-opt">每次都問</span>' : '') + '</div>';
    if (it.ask) h += '<div class="ev-ask">' + esc(it.ask) + '</div>';
    h += '<div class="ev-opts" role="radiogroup" aria-label="' + esc(it.title) + '">';
    (it.levels || []).forEach(function (lv, i) {
      h += '<button type="button" role="radio" data-act="score" data-code="' + esc(it.code) + '" data-v="' + (i + 1) + '" aria-checked="' + (v === i + 1) + '"><i>' + (i + 1) + '</i><span>' + esc(lv) + '</span></button>';
    });
    h += '</div>';
    if ((it.basis || []).some(Boolean) || it.when) {
      h += '<details class="ev-basis"><summary>ⓘ 評分依據</summary>' + (it.when ? '<p class="when"><b>看哪裡：</b>' + esc(strip(it.when)) + '</p>' : '') +
        '<ol>' + it.basis.map(function (b) { return '<li>' + esc(strip(b)) + '</li>'; }).join('') + '</ol></details>';
    }
    if (it.code === 'E0' && v === 1) h += '<p class="ev-note warn">選 1 分時，建議在下方「只給計畫主持人」勾選需要關注。</p>';
    if (swappable && st.items.alt.length) h += '<button type="button" class="ev-link" data-act="swap" data-code="' + esc(it.code) + '">今天沒觀察到，換一題' + (it.skipWhen ? '<span class="ev-opt">（' + esc(it.skipWhen) + '）</span>' : '') + '</button>';
    return h + '</section>';
  }

  function draw() {
    var h = '';
    if (st.done) {
      h += '<main class="wrap"><div class="ev ev-done"><div class="ev-ok" aria-hidden="true">✓</div><h2>已送出，謝謝！</h2><p class="ev-sub">' + esc(st.done.message) + '</p>' +
        '<p><button type="button" class="ev-link" data-act="edit">按錯了？回去修改（24 小時內，會取代剛剛那份）</button></p>' +
        (H.v === 'att' ? '<p><button type="button" class="btn ghost" data-act="back">回主治頁</button></p>' : '') + '</div></main>';
      root.innerHTML = h; return;
    }
    var s = shift(), sched = s ? s.atts : [];
    h += '<header class="top slim"><div class="in"><p style="margin:0">' + esc(ctx.unit) + '・PGY 教學回饋</p>';
    h += '<h1><label class="sr" for="ev-pgy" style="position:absolute;left:-9999px">PGY</label><select id="ev-pgy" data-act="pgy" style="font:inherit;color:inherit;background:transparent;border:0;padding:0;max-width:100%">' +
      ctx.pgys.map(function (p) { return '<option value="' + esc(p.name) + '"' + (p.name === st.pgy ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select> ' + ED.badge(ctx.pgy.grade || 'PGY') + '</h1>';
    h += '<div class="sub"><span>不是這位 PGY？點名字可以改</span></div></div></header>';
    h += '<main class="wrap"><div class="ev">';
    if (st.restored) h += '<p class="ev-note ok">已帶回上次沒送出的內容。</p>';
    // 班別
    h += '<div class="ev-row"><label for="ev-shift">班別</label><select id="ev-shift" data-act="shift">';
    ctx.shifts.forEach(function (x) {
      h += '<option value="' + esc(x.key) + '"' + (x.key === st.shiftKey ? ' selected' : '') + '>' + esc(x.label + '　' + x.code + ' ' + x.period) + (x.key === ctx.detected ? '（現在這班）' : '') + '</option>';
    });
    h += '<option value="manual"' + (st.shiftKey === 'manual' ? ' selected' : '') + '>班表上沒有／其他日期…</option></select></div>';
    if (st.shiftKey === 'manual') {
      h += '<div class="ev-row two"><input type="date" data-act="mdate" value="' + esc(st.manual.date) + '" max="' + esc(ctx.today) + '" aria-label="日期"><input type="text" data-act="mcode" value="' + esc(st.manual.code) + '" placeholder="班別代號，例 D" aria-label="班別代號" maxlength="8" autocapitalize="off"></div>';
    }
    // 主治
    h += '<div class="ev-row"><label for="ev-att">主治</label><select id="ev-att" data-act="att"><option value="">選擇你的名字…</option>';
    if (sched.length) h += '<optgroup label="班表上同班">' + sched.map(function (n) { return '<option' + (n === st.attending ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup>';
    h += '<optgroup label="全部主治">' + ctx.attendings.filter(function (n) { return sched.indexOf(n) < 0; }).map(function (n) { return '<option' + (n === st.attending ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup></select></div>';
    if (st.attending && s && sched.length && sched.indexOf(st.attending) < 0) h += '<p class="ev-note">班表上這班是 ' + esc(sched.join('、')) + '；有換班的話照實選就好。</p>';
    if (s && !sched.length && st.shiftKey !== 'manual') h += '<p class="ev-note">班表上這班找不到同代號的主治，請選你的名字。</p>';
    var done = s && s.done ? s.done : [];
    var mine = done.filter(function (x) { return x.att === st.attending; })[0];
    if (mine) h += '<p class="ev-note warn">這班你已經送過（' + esc(mine.status) + '）；再送出會取代上一份。</p>';
    else if (done.length) h += '<p class="ev-note">這班 ' + esc(done.map(function (x) { return x.att; }).join('、')) + ' 已經評過；你也可以再評一份。</p>';

    if (st.mode !== '已評') {
      h += '<div class="ev-mode"><b>' + esc(st.mode === '互動太少' ? '今天互動太少，先不評' : 'PGY 今天沒有跟到我') + '</b><br><span class="small muted">' +
        esc(st.mode === '互動太少' ? '會記錄下來，但不算完成評量。' : '這一班不列入你的應評。') + '</span><br><button type="button" class="ev-link" data-act="mode" data-v="已評">改回正常評量</button></div>';
    } else {
      // 病人數
      h += '<section class="ev-item"><div class="ev-q"><b>今天他看了幾個病人？</b><span class="ev-req">必填</span></div><div class="ev-ask">問 PGY 或看系統都可以，填大約的數字。</div>' +
        '<div class="ev-num"><button type="button" data-act="pm" data-v="-1" aria-label="減一">−</button><input type="number" inputmode="numeric" min="0" max="99" data-act="patients" value="' + esc(st.patients) + '" aria-label="病人數" placeholder="0"><button type="button" data-act="pm" data-v="1" aria-label="加一">+</button></div>' +
        '<div class="ev-quick">' + [5, 8, 10, 12, 15, 20].map(function (n) { return '<button type="button" data-act="pset" data-v="' + n + '">' + n + '</button>'; }).join('') + '</div></section>';
      if (ctx.last) h += '<div class="ev-last"><span>上次給他的建議（' + esc(ED.md(ctx.last.date)) + ' ' + esc(ctx.last.att) + '）</span>' + esc(ctx.last.text) + '</div>';
      // 題目
      if (st.loadingItems) h += '<p class="ev-sub">題目載入中…</p>';
      else { st.items.fixed.forEach(function (it) { h += itemHtml(it, false); }); st.items.pick.forEach(function (it) { h += itemHtml(it, true); }); }
      // 兩句回饋
      var req = ctx.cfg.requireText ? '<span class="ev-req">必填</span>' : '<span class="ev-opt">選填</span>';
      h += '<section class="ev-item"><div class="ev-q"><b>做得好的一件事</b>' + req + '<span class="ev-opt">PGY 看得到</span></div><textarea data-act="good" rows="2" maxlength="500" placeholder="越具體越好，例如：主動回報檢傷二級病人的血壓變化">' + esc(st.good) + '</textarea></section>';
      h += '<section class="ev-item"><div class="ev-q"><b>下次可以更好的一件事</b>' + req + '<span class="ev-opt">PGY 看得到</span></div><textarea data-act="better" rows="2" maxlength="500" placeholder="給一個下次就能做的建議">' + esc(st.better) + '</textarea>' +
        '<p class="ev-mic">打字慢？點輸入框後，按鍵盤上的麥克風直接說話。</p></section>';
    }
    // 只給計畫主持人
    h += '<details class="ev-pdsec"' + (st.pdOpen || st.flag || st.pdNote || st.scores.E0 === 1 ? ' open' : '') + '><summary>🔒 只給計畫主持人<span class="ev-opt">PGY 看不到・選填</span></summary>' +
      '<label class="ev-check"><input type="checkbox" data-act="flag"' + (st.flag ? ' checked' : '') + '>需要計畫主持人關注（病人安全、專業素養、身心狀況）</label>' +
      '<textarea data-act="pd" rows="2" maxlength="1000" placeholder="想私下讓計畫主持人知道的事">' + esc(st.pdNote) + '</textarea></details>';
    // 身分
    if (st.attending) {
      if (deviceOk()) h += '<p class="ev-note ok">這支手機已記住 ' + esc(st.attending) + '，不用輸入 PIN。</p>';
      else if (ctx.cfg.needPin) {
        h += '<section class="ev-item"><div class="ev-q"><b>' + esc(st.attending) + ' 的 PIN</b><span class="ev-opt">4 位數字，確認是本人送出</span></div>';
        h += '<input class="ev-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" data-act="pin" value="' + esc(st.pin) + '" aria-label="PIN">';
        if (ctx.cfg.allowRemember) h += '<label class="ev-check"><input type="checkbox" data-act="remember"' + (st.remember ? ' checked' : '') + '>這是我的手機，記住我（下次不用 PIN）</label>';
        h += '<button type="button" class="ev-link" data-act="forgot">忘記 PIN？寄到我的 Email</button>' + (st.pinMsg ? '<p class="ev-note">' + esc(st.pinMsg) + '</p>' : '') + '</section>';
      }
    }
    if (st.mode === '已評') {
      h += '<details class="ev-pdsec"><summary>今天沒辦法評？</summary><div class="ev-alts"><button type="button" data-act="mode" data-v="互動太少" aria-pressed="false">互動太少，先不評</button><button type="button" data-act="mode" data-v="PGY未到" aria-pressed="false">PGY 沒跟到我</button></div></details>';
    }
    var miss = missing();
    h += '<div class="ev-bar"><button type="button" class="ev-send" data-act="send"' + (!miss.length && !st.busy ? '' : ' disabled') + '>' + (st.busy ? '送出中…' : MODES[st.mode]) + '</button>';
    h += '<p class="ev-hint">' + hint(miss) + '</p>';
    if (st.error) h += '<p class="ev-err" role="alert">' + esc(st.error) + '</p>';
    root.innerHTML = h + '</div></div></main>';
  }
  function hint(miss) { return miss.length ? '還差：' + esc(miss.join('、')) : (st.mode === '已評' ? 'PGY 會看到分數與兩句回饋；🔒 的部分看不到' : '確認後送出'); }
  function refreshBar() {
    var b = root.querySelector('[data-act=send]'), el = root.querySelector('.ev-hint'), m = missing();
    if (b) b.disabled = !!(m.length || st.busy);
    if (el) el.innerHTML = hint(m);
  }
  function reloadItems() {
    var t = target();
    if (!t.date || !t.code) { draw(); return; }
    st.loadingItems = true; draw();
    ED.call('evalItems', { q: H.q, pgy: st.pgy, date: t.date, code: t.code }).then(function (items) {
      st.items = items; st.scores = {}; st.skipped = []; st.loadingItems = false; saveDraft(); draw();
    }, function (e) { st.loadingItems = false; st.error = e.message; draw(); });
  }
  function changePgy(name) {
    st.loadingItems = true; draw();
    ED.call('evalCtx', { q: H.q, pgy: name }).then(function (c) { ctx = c; ED.store(draftKey(), null); init(true); }, function (e) { st.loadingItems = false; st.error = e.message; draw(); });
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t || !root.contains(t) || t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
    var act = t.getAttribute('data-act');
    if (act === 'score') {
      var code = t.getAttribute('data-code'), v = +t.getAttribute('data-v'), was = st.scores[code];
      st.scores[code] = v; saveDraft();
      if (code === 'E0' && (v === 1 || was === 1)) { draw(); return; }
      Array.prototype.forEach.call(t.parentNode.querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', String(+b.getAttribute('data-v') === v)); });
      refreshBar();
    } else if (act === 'swap') {
      var c = t.getAttribute('data-code'), idx = -1;
      st.items.pick.forEach(function (it, i) { if (it.code === c) idx = i; });
      if (idx >= 0 && st.items.alt.length) {
        var next = st.items.alt.shift();
        st.items.alt.push(st.items.pick[idx]);
        if (st.skipped.indexOf(c) < 0) st.skipped.push(c);
        delete st.scores[c];
        st.items.pick[idx] = next; saveDraft(); draw();
        var sec = root.querySelector('.ev-item[data-code="' + next.code + '"]'); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'center' });
      }
    } else if (act === 'pm' || act === 'pset') {
      var n = act === 'pset' ? +t.getAttribute('data-v') : Math.max(0, Math.min(99, (parseInt(st.patients, 10) || 0) + +t.getAttribute('data-v')));
      st.patients = String(n); var inp = root.querySelector('[data-act=patients]'); if (inp) inp.value = st.patients; saveDraft(); refreshBar();
    } else if (act === 'mode') { st.mode = t.getAttribute('data-v'); st.error = ''; saveDraft(); draw(); window.scrollTo(0, 0); }
    else if (act === 'forgot') {
      st.pinMsg = '處理中…'; draw();
      ED.call('forgotPin', { name: st.attending }).then(function (r) { st.pinMsg = r.message; draw(); }, function (er) { st.pinMsg = er.message; draw(); });
    } else if (act === 'send') send();
    else if (act === 'edit') { st.done = null; st.error = ''; draw(); }
    else if (act === 'back') history.back();
  });
  root.addEventListener('change', function (e) {
    var t = e.target, act = t.getAttribute && t.getAttribute('data-act');
    if (act === 'shift') { st.shiftKey = t.value; st.restored = false; if (!dev() || dev().name !== st.attending) st.attending = defaultAttending() || st.attending; if (t.value !== 'manual') reloadItems(); else draw(); }
    else if (act === 'att') { st.attending = t.value; st.pin = ''; st.pinMsg = ''; st.error = ''; saveDraft(); draw(); }
    else if (act === 'pgy') { st.pgy = t.value; changePgy(t.value); }
    else if (act === 'flag') { st.flag = t.checked; saveDraft(); }
    else if (act === 'remember') st.remember = t.checked;
    else if (act === 'mdate' || act === 'mcode') {
      st.manual[act === 'mdate' ? 'date' : 'code'] = t.value.trim();
      if (st.manual.date && st.manual.code) reloadItems(); else refreshBar();
    }
  });
  root.addEventListener('input', function (e) {
    var t = e.target, act = t.getAttribute && t.getAttribute('data-act');
    if (act === 'good') st.good = t.value;
    else if (act === 'better') st.better = t.value;
    else if (act === 'pd') st.pdNote = t.value;
    else if (act === 'patients') { st.patients = t.value.replace(/\D/g, '').slice(0, 2); }
    else if (act === 'pin') { st.pin = t.value.replace(/\D/g, '').slice(0, 4); if (t.value !== st.pin) t.value = st.pin; }
    else if (act === 'mcode') st.manual.code = t.value.trim();
    else return;
    if (act !== 'pin') saveDraft();
    refreshBar();
  });

  function send() {
    if (missing().length || st.busy) return;
    var t = target(), ok = deviceOk();
    var payload = { pgy: st.pgy, date: t.date, code: t.code, attending: st.attending, status: st.mode, via: H.v === 'att' ? 'att' : 'qr',
      flag: st.flag, pdNote: st.pdNote.trim(), pin: ok ? '' : st.pin, device: ok ? dev().token : '', remember: !ok && st.remember };
    if (st.mode === '已評') {
      payload.asked = asked().map(function (it) { return it.code; });
      payload.scores = st.scores; payload.patients = parseInt(st.patients, 10);
      payload.good = st.good.trim(); payload.better = st.better.trim();
      payload.skipped = st.skipped.filter(function (c) { return payload.asked.indexOf(c) < 0; });
    }
    st.busy = true; st.error = ''; refreshBar();
    var b = root.querySelector('[data-act=send]'); if (b) b.textContent = '送出中…';
    ED.call('submit', { q: H.q, payload: payload }).then(function (res) {
      if (res.device) ED.store('dev', { name: st.attending, token: res.device });
      ED.store(draftKey(), null);
      st.busy = false; st.pin = ''; st.done = res; draw(); window.scrollTo(0, 0);
    }, function (err) {
      st.busy = false; st.error = err.message || '沒有送出，請再試一次';
      if (err.code === 'pin' || err.code === 'locked') st.pin = '';
      if (err.code === 'pin' && /沒有綁定/.test(st.error)) ED.store('dev', null);
      draw();
    });
  }
  start();
})();
