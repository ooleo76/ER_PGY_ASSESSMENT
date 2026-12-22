/* 評量表單
 *  掃 QR：e/#q=QR代碼（主治頁點「評量」會再帶 &d=日期&c=班別&v=att）
 *  自己選：e/#self=1（主治已登入；PGY 只列本月班表上的人） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hashParams();
  var MODES = { '已評': '送出回饋', '互動太少': '送出：今天互動太少', 'PGY未到': '送出：PGY 今天沒跟到我' };
  var st = null, ctx = null;

  // 只能評 60 天內的班（和後台一樣）
  function backDay(iso) { var p = String(iso).split('-'); var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] - 60)); return d.toISOString().slice(0, 10); }
  function start() {
    if (!ED.ready()) return;
    if (!H.q && !H.self) return ED.fail(root, new Error('請掃 PGY 的 QR code；主治也可以從首頁登入後按「直接評量」。'));
    if (H.self && !ED.sess()) return needLogin('請先登入，才能自己選 PGY 評量。');
    fetchCtx(H.pgy || '', true);
  }
  function needLogin(msg) {
    root.innerHTML = ED.header('教學回饋', { cls: 'slim' }) + '<main class="wrap narrow"><div class="card center"><p>' + esc(msg) + '</p><a class="btn" href="' + esc(ED.base()) + '">到首頁登入</a></div></main>';
  }
  function strip(t) { return String(t || '').replace(/\s*\[\d+(?:[–,、]\s*\d+)*\]/g, ''); }
  function me() { return ED.sess(); }
  // 掃 QR：同一張 QR 的內容不因誰登入而不同，用 QR 代碼存；自己選：每位主治各存一份
  function ctxKey(pgy) { return ED.cacheKey(['ev', H.q || 'self', H.q ? '' : (me() || {}).token || '', pgy || '', H.d || '', H.c || '']); }

  /* ---------- 讀資料：先用這支手機上次存的，同時向後台要新的 ---------- */
  function fetchCtx(pgy, useCache, keep) {
    var key = ctxKey(pgy), hit = useCache ? ED.store(key) : null, shown = false;
    if (hit && hit.d && hit.d.pgys) {
      ctx = hit.d;
      var s = me(); ctx.who = s && s.title === '主治' ? { name: s.name, title: s.title } : (H.q ? null : ctx.who);   // 以這支手機現在的登入為準
      init(keep, true); shown = true;
    }
    else if (!st) ED.loading(root, '讀取 PGY 與班表…');
    else { st.loadingItems = true; draw(); }
    ED.call('evalCtx', { q: H.q || undefined, d: H.d || '', c: H.c || '', pgy: pgy || '' }).then(function (c) {
      ED.putCache(key, { t: Date.now(), d: c });
      if (!shown || !st.touched) { ctx = c; init(keep, false); } else merge(c);
    }, function (e) {
      if (e.code === 'session' && !H.q) return needLogin('登入已過期，請重新登入。');
      if (!shown) ED.fail(root, e, function () { fetchCtx(pgy, false, keep); });
      else { st.fromCache = false; draw(); ED.toast('沒有更新成功：' + e.message); }
    });
  }
  // 後台的新資料到了、但主治已經開始填 → 只更新不影響作答的部分；班別若還沒手動選，改成現在這一班
  function merge(c) {
    ['month', 'who', 'pgys', 'attendings', 'last', 'cfg', 'today'].forEach(function (k) { ctx[k] = c[k]; });
    if (c.pgy && ctx.pgy && c.pgy.name === ctx.pgy.name) {
      ctx.shifts = c.shifts;
      if (c.detected && c.detected !== st.shiftKey && !st.shiftChosen && st.shiftKey !== 'manual') {
        st.shiftKey = c.detected; ctx.detected = c.detected;
        var s = shift(); st.note = '已依現在時間改成 ' + (s ? s.label + ' ' + s.code : '') + '，請確認。';
      }
    }
    st.fromCache = false;
    draw();
  }
  function draftKey() { return 'draft.' + (H.q || 'self') + '.' + (ctx.pgy ? ctx.pgy.name : ''); }
  function init(keep, fromCache) {
    var old = st || {};
    st = { shiftKey: 'manual', manual: { date: ctx.today, code: '' }, attending: '', items: ctx.items, skipped: [], scores: {}, notes: {}, noteOpen: {}, good: '', better: '', flag: false, pdNote: '', procs: [newProc()],
      mode: '已評', pin: '', remember: false, busy: false, error: '', done: null, loadingItems: false, pinMsg: '', touched: false, fromCache: fromCache, note: '' };
    if (!ctx.pgy) { draw(); return; }
    st.shiftKey = ctx.detected || (ctx.shifts[0] ? ctx.shifts[0].key : 'manual');
    if (keep) ['attending', 'notes', 'noteOpen', 'good', 'better', 'flag', 'pdNote', 'mode', 'procs'].forEach(function (k) { if (old[k] !== undefined) st[k] = old[k]; });
    var d = keep ? null : ED.store(draftKey());
    if (d && (Date.now() - d.savedAt > 12 * 3600e3)) { ED.store(draftKey(), null); d = null; }
    if (d) { ['shiftKey', 'manual', 'attending', 'items', 'skipped', 'scores', 'notes', 'noteOpen', 'good', 'better', 'flag', 'pdNote', 'mode', 'procs'].forEach(function (k) { if (d[k] !== undefined) st[k] = d[k]; }); st.restored = true; st.touched = true; st.shiftChosen = true; }
    st.notes = st.notes || {}; st.noteOpen = st.noteOpen || {};
    if (!st.procs || !st.procs.length) st.procs = [newProc()];
    if (st.shiftKey !== 'manual' && !shift()) st.shiftKey = ctx.shifts[0] ? ctx.shifts[0].key : 'manual';
    if (shift() && shift().future) { var ok0 = ctx.shifts.filter(function (x) { return !x.future; })[0]; st.shiftKey = ok0 ? ok0.key : 'manual'; }   // 還沒開始的班不能評
    if (ctx.mode === 'self' && ctx.who) st.attending = ctx.who.name;
    st.attending = st.attending || defaultAttending();
    draw();
  }
  function shift() { return ctx.shifts ? ctx.shifts.filter(function (s) { return s.key === st.shiftKey; })[0] || null : null; }
  function defaultAttending() {
    var s = shift();
    if (ctx.who && ctx.who.title === '主治') return ctx.who.name;
    return s && s.atts.length ? s.atts[0] : '';
  }
  function signedAs(name) { return !!(ctx.who && ctx.who.name === name); }
  function asked() { return st.items.fixed.concat(st.items.pick); }
  function target() { var s = shift(); return s ? { date: s.date, code: s.code } : { date: st.manual.date, code: st.manual.code.trim() }; }
  function cfgPw() { return ctx.cfg.needPw !== undefined ? ctx.cfg.needPw : ctx.cfg.needPin; }
  function needPw() { return st.attending && cfgPw() && !signedAs(st.attending); }
  /* Procedure EPA（選填）：一列＝一項 procedure＋信任等級 */
  function newProc() { return { name: '', other: '', level: '', note: '' }; }
  function procCfg() { return ctx && ctx.cfg && ctx.cfg.proc; }
  function procName(p) { return p.name === '其他' ? '其他：' + String(p.other || '').trim() : p.name; }
  function procMissing() {
    var m = [];
    if (!procCfg()) return m;
    st.procs.forEach(function (p) {
      if (p.name && !p.level) m.push('「' + (p.name === '其他' ? (p.other || '其他') : p.name) + '」的信任等級');
      else if (!p.name && p.level) m.push('procedure 項目');
      else if (p.name === '其他' && !String(p.other || '').trim()) m.push('procedure 名稱');
    });
    return m;
  }
  function missing() {
    var m = [], t = target();
    if (!st.attending) m.push('主治');
    if (!t.date || !t.code) m.push('班別');
    else if (shift() && shift().future) m.push('班別（這班還沒開始）');
    if (st.mode === '已評') {
      var n = asked().filter(function (it) { return !st.scores[it.code]; }).length;
      if (n) m.push(n + ' 題');
      if (ctx.cfg.requireText && !st.good.trim()) m.push('做得好');
      if (ctx.cfg.requireText && !st.better.trim()) m.push('下次可以更好');
      m = m.concat(procMissing());
    }
    if (needPw() && !/^\d{4,8}$/.test(st.pin)) m.push('密碼');
    return m;
  }
  function saveDraft() {
    st.touched = true;
    if (st.done || !ctx.pgy) return;
    ED.store(draftKey(), { savedAt: Date.now(), shiftKey: st.shiftKey, manual: st.manual, attending: st.attending, items: st.items, skipped: st.skipped,
      scores: st.scores, notes: st.notes, noteOpen: st.noteOpen, good: st.good, better: st.better, flag: st.flag, pdNote: st.pdNote, mode: st.mode, procs: st.procs });
  }

  /* ---------- 畫面 ---------- */
  // 每題、每項 procedure 下面的「建議」（選填，PGY 看得到）：平常收起來，按一下才展開
  function noteBox(act, key, val, open, label) {
    if (!open && !val) return '<button type="button" class="ev-link ev-addnote' + (act === 'pnote' ? ' ev-addnote-p' : '') + '" data-act="' + act + 'open" data-k="' + esc(key) + '">＋ ' + (act === 'pnote' ? '這項 procedure 的建議' : '建議') + '（選填）</button>';
    return '<div class="ev-note-in"><label class="small"><b>建議</b><span class="ev-opt">選填・PGY 看得到</span></label><textarea data-act="' + act + '" data-k="' + esc(key) + '" rows="2" maxlength="300" placeholder="' + esc(label) + '">' + esc(val || '') + '</textarea></div>';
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
    h += noteBox('inote', it.code, st.notes[it.code], st.noteOpen[it.code], '這一題下次可以怎麼做得更好');
    if (swappable && st.items.alt.length) h += '<button type="button" class="ev-swap" data-act="swap" data-code="' + esc(it.code) + '"><i aria-hidden="true">↻</i><span>今天沒觀察到，換一題' + (it.skipWhen ? '<small>' + esc(it.skipWhen) + '</small>' : '') + '</span></button>';
    return h + '</section>';
  }
  function procHtml() {
    var C = procCfg(), h = '<section class="ev-item ev-proc"><div class="ev-q"><b>Procedure</b><span class="ev-opt">選填</span></div><div class="ev-ask">今天有讓他做 procedure 嗎？選項目和信任等級；沒有就跳過。</div>';
    st.procs.forEach(function (p, i) {
      h += '<div class="ev-prow" data-i="' + i + '">' + (st.procs.length > 1 ? '<div class="ev-pn">第 ' + (i + 1) + ' 項<button type="button" class="ev-link" data-act="procdel" data-i="' + i + '">移除</button></div>' : '') +
        '<select data-act="procname" data-i="' + i + '" aria-label="Procedure 項目"><option value="">（沒有做，或不填）</option>' +
        C.options.map(function (o) { return '<option' + (o === p.name ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>' +
        (p.name === '其他' ? '<input type="text" data-act="procother" data-i="' + i + '" value="' + esc(p.other || '') + '" maxlength="30" placeholder="是什麼 procedure？" aria-label="其他 procedure 名稱">' : '');
      if (p.name) {
        h += '<div class="ev-opts ev-epa" role="radiogroup" aria-label="' + esc(procName(p)) + ' 的信任等級">' + C.levels.map(function (lv) {
          return '<button type="button" role="radio" data-act="proclv" data-i="' + i + '" data-v="' + lv[0] + '" aria-checked="' + (p.level === lv[0]) + '"><i>' + lv[0] + '</i><span>' + esc(lv[1]) + '</span></button>';
        }).join('') + '</div>';
        h += noteBox('pnote', String(i), p.note, p.noteOpen, '這項 procedure 下次可以注意什麼');
      }
      h += '</div>';
    });
    var last = st.procs[st.procs.length - 1];
    if (st.procs.length < (C.max || 3) && last && last.name && last.level) h += '<button type="button" class="ev-link" data-act="procadd">＋ 再加一項 procedure（同一項做了兩次也可以再加）</button>';
    return h + '</section>';
  }
  function pgySelect() {
    var groups = [['和你同班過', ctx.pgys.filter(function (p) { return p.withMe; })], [ctx.pgys.some(function (p) { return p.withMe; }) ? '本月其他 PGY' : '本月 PGY', ctx.pgys.filter(function (p) { return !p.withMe; })]];
    var cur = ctx.pgy ? ctx.pgy.name : '';
    return '<select id="ev-pgy" data-act="pgy" aria-label="PGY">' + (cur ? '' : '<option value="">選擇 PGY…</option>') + groups.filter(function (g) { return g[1].length; }).map(function (g) {
      return '<optgroup label="' + g[0] + '">' + g[1].map(function (p) { return '<option value="' + esc(p.name) + '"' + (p.name === cur ? ' selected' : '') + '>' + esc(p.name) + '（' + esc(p.grade || 'PGY') + '）</option>'; }).join('') + '</optgroup>';
    }).join('') + '</select>';
  }
  function head() {
    // 右上角：本月主治；PGY 的「個人首頁登入」（這支手機已登入這位 PGY 時直接進首頁）
    var right = '<div class="tr">' + (ctx.pgy && ctx.month ? '<button type="button" class="hb" data-act="monthpanel">本月主治</button>' : '') +
      (ctx.mode === 'qr' ? '<a class="hb" href="' + esc(ED.base()) + '">' + (ownPhone() ? '我的首頁' : '個人首頁登入') + '</a>' : '') + '</div>';
    var title = ctx.pgy ? '<span class="pgy-sel">' + pgySelect() + '</span>' : '選擇 PGY';
    var sub = ctx.pgy ? '<span>' + (ctx.mode === 'self' ? '自己選的 PGY・可以改' : '不是這位 PGY？點名字可以改') + '</span>' : '';
    return ED.header(title, { cls: 'slim', right: right, sub: (st.fromCache ? '<span class="upd">顯示上次的資料，更新中…</span>' : '') + sub, extra: '<p class="unit">' + esc(ctx.unit) + '・PGY 教學回饋</p>' });
  }
  function chooser() {
    var g = function (label, list) { return list.length ? '<h3>' + label + '</h3><div class="pick">' + list.map(function (p) { return '<button type="button" class="chip" data-act="pickpgy" data-v="' + esc(p.name) + '">' + esc(p.name) + ' <small>' + esc(p.grade || 'PGY') + (p.withMe ? '・同班 ' + p.withMe + ' 次' : '') + '</small></button>'; }).join('') + '</div>' : ''; };
    return '<p class="small muted">只列出這個月班表上的 PGY。</p>' + g('和你同班過', ctx.pgys.filter(function (p) { return p.withMe; })) + g('本月其他 PGY', ctx.pgys.filter(function (p) { return !p.withMe; })) +
      (ctx.pgys.length ? '' : '<p class="empty">這個月班表上沒有 PGY。</p>');
  }
  // 這支手機登入的是 PGY（常見：PGY 用自己的手機掃自己的 QR，再交給主治填）→ 不提供「記住我」，以免 PGY 的手機記住主治
  function pgyPhone() { var s = me(); return !!(s && s.title === 'PGY'); }
  function ownPhone() { var s = me(); return !!(s && s.title === 'PGY' && ctx && ctx.pgy && s.name === ctx.pgy.name); }
  function draw() {
    var focus = captureFocus();
    if (st.done) {
      // v3.8：PGY 自己的手機交給主治填 → 送出後直接換 PGY 填這班的病人數（也可以之後在自己的頁面填）
      var at = st.done.at, pd = st.done.patDone, patH = '';
      if (ownPhone() && at && at.mode !== 'PGY未到') patH = '<section class="card pcard ev-pat"><b>' + esc(ctx.pgy.name) + '：這班看了幾位病人？</b><p class="small muted">主治填完了，換你填這班的病人數（也可以之後在自己的頁面填）。</p>' +
        (pd !== undefined ? '<p class="ok">已記錄 ' + esc(pd) + ' 位 ✓</p>' : '<span class="pedit big"><button type="button" data-act="evpstep" data-v="-1" aria-label="減一">−</button><input type="number" inputmode="numeric" min="0" max="99" id="ev-pn" placeholder="0" aria-label="這班的病人數">' +
          '<button type="button" data-act="evpstep" data-v="1" aria-label="加一">+</button><button type="button" class="btn sm" data-act="evpsave">儲存</button></span>') + '</section>';
      root.innerHTML = head() + '<main class="wrap"><div class="ev ev-done"><div class="ev-ok" aria-hidden="true">✓</div><h2>已送出，謝謝！</h2><p class="ev-sub">' + esc(st.done.message) + '</p>' + patH +
        '<p><button type="button" class="ev-link" data-act="edit">按錯了？回去修改（24 小時內，會取代剛剛那份）</button></p>' +
        (H.v === 'att' || ctx.mode === 'self' || me() ? '<p><a class="btn ghost" href="' + esc(ED.base()) + '">回我的班表</a></p>' : '') + '</div></main>';
      return;
    }
    var h = head() + '<main class="wrap"><div class="ev">';
    if (!ctx.pgy) { root.innerHTML = h + chooser() + '</div></main>'; return; }
    var s = shift(), sched = s ? s.atts : [];
    if (st.restored) h += '<p class="ev-note ok">已帶回上次沒送出的內容。</p>';
    if (st.note) h += '<p class="ev-note warn">' + esc(st.note) + '</p>';
    // 班別
    h += '<div class="ev-row"><label for="ev-shift">班別</label><select id="ev-shift" data-act="shift">';
    ctx.shifts.forEach(function (x) {
      h += '<option value="' + esc(x.key) + '"' + (x.key === st.shiftKey ? ' selected' : '') + (x.future ? ' disabled' : '') + '>' + esc(x.label + '　' + x.code + ' ' + x.period) + (x.future ? '（還沒開始）' : x.key === ctx.detected ? '（現在這班）' : '') + '</option>';
    });
    h += '<option value="manual"' + (st.shiftKey === 'manual' ? ' selected' : '') + '>班表上沒有／其他日期…</option></select></div>';
    if (st.shiftKey === 'manual') h += '<div class="ev-row two"><input type="date" data-act="mdate" value="' + esc(st.manual.date) + '" min="' + esc(backDay(ctx.today)) + '" max="' + esc(ctx.today) + '" aria-label="日期"><input type="text" data-act="mcode" value="' + esc(st.manual.code) + '" placeholder="班別代號，例 D" aria-label="班別代號" maxlength="8" autocapitalize="off"></div>';
    // 主治
    if (ctx.mode === 'self') h += '<div class="ev-row"><label>評量者</label><div class="who">' + esc(ctx.who.name) + ' <span class="pill">已登入</span></div></div>';
    else {
      h += '<div class="ev-row"><label for="ev-att">主治</label><select id="ev-att" data-act="att"><option value="">選擇你的名字…</option>';
      if (sched.length) h += '<optgroup label="班表上同班">' + sched.map(function (n) { return '<option' + (n === st.attending ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup>';
      h += '<optgroup label="全部主治">' + ctx.attendings.filter(function (n) { return sched.indexOf(n) < 0; }).map(function (n) { return '<option' + (n === st.attending ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup></select></div>';
    }
    if (st.attending && s && sched.length && sched.indexOf(st.attending) < 0) h += '<p class="ev-note">班表上這班是 ' + esc(sched.join('、')) + '；有換班的話照實選就好。</p>';
    if (s && !sched.length && st.shiftKey !== 'manual') h += '<p class="ev-note">班表上這班找不到同代號的主治。</p>';
    var done = s && s.done ? s.done : [];
    var mine = done.filter(function (x) { return x.att === st.attending; })[0];
    if (mine) h += '<p class="ev-note warn">這班你已經送過（' + esc(mine.status) + '）；再送出會取代上一份。</p>';
    else if (done.length) h += '<p class="ev-note">這班 ' + esc(done.map(function (x) { return x.att; }).join('、')) + ' 已經評過；你也可以再評一份。</p>';

    if (st.mode !== '已評') {
      h += '<div class="ev-mode"><b>' + esc(st.mode === '互動太少' ? '今天互動太少，先不評' : 'PGY 今天沒有跟到我') + '</b><br><span class="small muted">' +
        esc(st.mode === '互動太少' ? '會記錄下來，但不算完成評量。' : '這一班不列入你的應評。') + '</span><br><button type="button" class="ev-link" data-act="mode" data-v="已評">改回正常評量</button></div>';
    } else {
      if (ctx.last) h += '<div class="ev-last"><span>上次給他的建議（' + esc(ED.md(ctx.last.date)) + ' ' + esc(ctx.last.att) + '）</span>' + esc(ctx.last.text) + '</div>';
      if (st.loadingItems) h += '<p class="ev-sub">題目載入中…</p>';
      else { st.items.fixed.forEach(function (it) { h += itemHtml(it, false); }); st.items.pick.forEach(function (it) { h += itemHtml(it, true); }); }
      if (procCfg() && !st.loadingItems) h += procHtml();
      var req = ctx.cfg.requireText ? '<span class="ev-req">必填</span>' : '<span class="ev-opt">選填</span>';
      h += '<section class="ev-item"><div class="ev-q"><b>做得好的一件事</b>' + req + '<span class="ev-opt">PGY 看得到</span></div><textarea data-act="good" rows="2" maxlength="500" placeholder="越具體越好，例如：主動回報檢傷二級病人的血壓變化">' + esc(st.good) + '</textarea></section>';
      h += '<section class="ev-item"><div class="ev-q"><b>下次可以更好的一件事</b>' + req + '<span class="ev-opt">PGY 看得到</span></div><textarea data-act="better" rows="2" maxlength="500" placeholder="給一個下次就能做的建議">' + esc(st.better) + '</textarea>' +
        '<p class="ev-mic">打字慢？點輸入框後，按鍵盤上的麥克風直接說話。</p></section>';
    }
    h += '<details class="ev-pdsec"' + (st.flag || st.pdNote || st.scores.E0 === 1 ? ' open' : '') + '><summary>🔒 只給計畫主持人<span class="ev-opt">PGY 看不到・選填</span></summary>' +
      '<label class="ev-check"><input type="checkbox" data-act="flag"' + (st.flag ? ' checked' : '') + '>需要計畫主持人關注（病人安全、專業素養、身心狀況）</label>' +
      '<textarea data-act="pd" rows="2" maxlength="1000" placeholder="想私下讓計畫主持人知道的事">' + esc(st.pdNote) + '</textarea></details>';
    if (st.attending && ctx.mode !== 'self') {
      if (signedAs(st.attending)) h += '<p class="ev-note ok">這支手機已登入 ' + esc(st.attending) + '，不用輸入密碼。</p>';
      else if (cfgPw()) {
        h += '<section class="ev-item"><div class="ev-q"><b>' + esc(st.attending) + ' 的密碼</b><span class="ev-opt">預設是分機號碼</span></div>';
        h += '<input class="ev-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="current-password" data-act="pin" value="' + esc(st.pin) + '" aria-label="密碼">';
        if (ctx.cfg.allowRemember && !pgyPhone()) h += '<label class="ev-check"><input type="checkbox" data-act="remember"' + (st.remember ? ' checked' : '') + '>這是我（主治）自己的手機，記住我（下次免密碼）</label>';
        h += '<button type="button" class="ev-link" data-act="forgot">忘記密碼？寄重設連結到我的 Email</button>' + (st.pinMsg ? '<p class="ev-note">' + esc(st.pinMsg) + '</p>' : '') + '</section>';
      }
    }
    if (st.mode === '已評') h += '<details class="ev-pdsec"><summary>今天沒辦法評？</summary><div class="ev-alts"><button type="button" data-act="mode" data-v="互動太少" aria-pressed="false">互動太少，先不評</button><button type="button" data-act="mode" data-v="PGY未到" aria-pressed="false">PGY 沒跟到我</button></div></details>';
    var miss = missing();
    h += '<div class="ev-bar"><button type="button" class="ev-send" data-act="send"' + (!miss.length && !st.busy ? '' : ' disabled') + '>' + (st.busy ? '送出中…' : MODES[st.mode]) + '</button>';
    h += '<p class="ev-hint">' + hint(miss) + '</p>' + (st.error ? '<p class="ev-err" role="alert">' + esc(st.error) + '</p>' : '');
    root.innerHTML = h + '</div></div></main>';
    restoreFocus(focus);
  }
  // 重畫後把游標放回原本的輸入框。下拉選單、日期、勾選框不要：iPhone 上程式聚焦下拉選單會把選單再打開一次
  function captureFocus() {
    var a = document.activeElement;
    if (!a || !root.contains(a) || !a.getAttribute('data-act')) return null;
    var tag = a.tagName, type = String(a.type || '').toLowerCase();
    if (tag === 'SELECT' || tag === 'BUTTON' || type === 'checkbox' || type === 'radio' || type === 'date') return null;
    return { act: a.getAttribute('data-act'), i: a.getAttribute('data-i'), k: a.getAttribute('data-k'), s: a.selectionStart, e: a.selectionEnd };
  }
  function restoreFocus(f) {
    if (!f) return;
    var el = root.querySelector('[data-act="' + f.act + '"]' + (f.i !== null ? '[data-i="' + f.i + '"]' : '') + (f.k !== null ? '[data-k="' + f.k + '"]' : ''));
    if (!el) return;
    try { el.focus({ preventScroll: true }); if (f.s !== null && f.s !== undefined && el.setSelectionRange) el.setSelectionRange(f.s, f.e); } catch (e) { /* 不能選取的欄位 */ }
  }
  function hint(miss) { return miss.length ? '還差：' + esc(miss.join('、')) : (st.mode === '已評' ? 'PGY 會看到分數與兩句回饋；🔒 的部分看不到' : '確認後送出'); }
  function refreshBar() {
    var b = root.querySelector('[data-act=send]'), el = root.querySelector('.ev-hint'), m = missing();
    if (b) b.disabled = !!(m.length || st.busy);
    if (el) el.innerHTML = hint(m);
  }
  function monthPanel() {
    var M = ctx.month, el = document.createElement('div'); el.className = 'sheet'; el.setAttribute('role', 'dialog');
    el.innerHTML = '<div class="sheet-in"><div class="sheet-h"><b>' + esc(ctx.pgy.name) + '・' + esc(ED.monthLabel(M.month)) + '的班與主治</b><button type="button" class="btn ghost" data-close>關閉</button></div>' +
      (M.unpub ? '<p class="small warn unpubnote">這個月的班表還沒公布，先列到今天為止。</p>' : '') +
      (M.shifts.length ? '<div class="sched">' + M.shifts.map(function (s) {
        return '<div class="sd' + (s.date === ctx.today ? ' today' : '') + '"><div class="sd-d">' + Views.dateCode(s.date, s.wd, s.code, '<span class="muted small">' + esc(s.period) + '</span>') + '</div>' +
          '<div class="sd-p">' + (s.atts.length ? s.atts.map(function (a) { return '<span class="pn">' + esc(a) + '</span>'; }).join('') : '<span class="warn">班表上找不到同代號主治</span>') + '</div></div>';
      }).join('') + '</div>' : '<p class="empty">這個月班表上沒有班。</p>') + '</div>';
    el.onclick = function (e) { if (e.target === el || e.target.hasAttribute('data-close')) el.remove(); };
    document.body.appendChild(el);
  }
  function reloadItems() {
    var t = target();
    if (!t.date || !t.code) { draw(); return; }
    st.loadingItems = true; draw();
    ED.call('evalItems', { q: H.q || undefined, pgy: ctx.pgy.name, date: t.date, code: t.code }).then(function (items) {
      st.items = items; st.scores = {}; st.skipped = []; st.loadingItems = false; saveDraft(); draw();
    }, function (e) { st.loadingItems = false; st.error = e.message; draw(); });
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
    } else if (act === 'inoteopen') { st.noteOpen[t.getAttribute('data-k')] = true; draw(); var ta = root.querySelector('[data-act=inote][data-k="' + t.getAttribute('data-k') + '"]'); if (ta) ta.focus(); }
    else if (act === 'pnoteopen') { var pp = st.procs[+t.getAttribute('data-k')]; if (pp) { pp.noteOpen = true; draw(); var tb = root.querySelector('[data-act=pnote][data-k="' + t.getAttribute('data-k') + '"]'); if (tb) tb.focus(); } }
    else if (act === 'mode') { st.mode = t.getAttribute('data-v'); st.error = ''; saveDraft(); draw(); window.scrollTo(0, 0); }
    else if (act === 'forgot') {
      st.pinMsg = '處理中…'; draw();
      ED.call('forgotPw', { name: st.attending }).then(function (r) { st.pinMsg = r.message; draw(); }, function (er) { st.pinMsg = er.message; draw(); });
    } else if (act === 'send') send();
    else if (act === 'edit') { st.done = null; st.error = ''; draw(); }
    else if (act === 'evpstep') { var pn = root.querySelector('#ev-pn'); if (pn) pn.value = Math.max(0, Math.min(99, (parseInt(pn.value, 10) || 0) + +t.getAttribute('data-v'))); }
    else if (act === 'evpsave') {
      var pi2 = root.querySelector('#ev-pn'), pv2 = pi2 ? String(pi2.value).trim() : '';
      if (!/^\d{1,2}$/.test(pv2)) { ED.toast('請填 0–99 的病人數'); if (pi2) pi2.focus(); return; }
      t.disabled = true;
      ED.call('pgyPatients', { date: st.done.at.date, code: st.done.at.code, n: pv2 }).then(function () { st.done.patDone = +pv2; ED.toast('已記錄病人數 ' + pv2 + ' 位'); draw(); },
        function (er) { t.disabled = false; ED.toast(er.message || '沒有存成功'); });
    }
    else if (act === 'monthpanel') monthPanel();
    else if (act === 'proclv') {
      var pi = +t.getAttribute('data-i'), pv = t.getAttribute('data-v');
      if (st.procs[pi]) { st.procs[pi].level = st.procs[pi].level === pv ? '' : pv; saveDraft(); draw(); }
    } else if (act === 'procadd') { st.procs.push(newProc()); saveDraft(); draw(); }
    else if (act === 'procdel') { st.procs.splice(+t.getAttribute('data-i'), 1); if (!st.procs.length) st.procs = [newProc()]; saveDraft(); draw(); }
    else if (act === 'pickpgy') { var name = t.getAttribute('data-v'); ED.store(draftKey(), null); fetchCtx(name, true, false); }
  });
  root.addEventListener('change', function (e) {
    var t = e.target, act = t.getAttribute && t.getAttribute('data-act');
    if (act === 'shift') { st.shiftKey = t.value; st.shiftChosen = true; st.note = ''; st.restored = false; if (ctx.mode !== 'self' && !signedAs(st.attending)) st.attending = defaultAttending() || st.attending; saveDraft(); if (t.value !== 'manual') reloadItems(); else draw(); }
    else if (act === 'att') { st.attending = t.value; st.pin = ''; st.pinMsg = ''; st.error = ''; saveDraft(); draw(); }
    else if (act === 'pgy') { if (t.value) fetchCtx(t.value, true, true); }
    else if (act === 'flag') { st.flag = t.checked; saveDraft(); }
    else if (act === 'remember') st.remember = t.checked;
    else if (act === 'procname') { var pr = st.procs[+t.getAttribute('data-i')]; if (pr) { pr.name = t.value; if (!t.value) pr.level = ''; if (t.value !== '其他') pr.other = ''; saveDraft(); draw(); } }
    else if (act === 'mdate' || act === 'mcode') {
      st.manual[act === 'mdate' ? 'date' : 'code'] = t.value.trim(); st.shiftChosen = true;
      if (st.manual.date && st.manual.code) reloadItems(); else refreshBar();
    }
  });
  root.addEventListener('input', function (e) {
    var t = e.target, act = t.getAttribute && t.getAttribute('data-act');
    if (act === 'good') st.good = t.value;
    else if (act === 'better') st.better = t.value;
    else if (act === 'pd') st.pdNote = t.value;
    else if (act === 'inote') { st.notes[t.getAttribute('data-k')] = t.value; }
    else if (act === 'pnote') { var pq = st.procs[+t.getAttribute('data-k')]; if (pq) pq.note = t.value; }
    else if (act === 'pin') { st.pin = t.value.replace(/\D/g, '').slice(0, 8); if (t.value !== st.pin) t.value = st.pin; st.touched = true; refreshBar(); return; }
    else if (act === 'mcode') st.manual.code = t.value.trim();
    else if (act === 'procother') { var po = st.procs[+t.getAttribute('data-i')]; if (po) po.other = t.value; }
    else return;
    saveDraft();
    refreshBar();
  });

  function send() {
    if (missing().length || st.busy) return;
    var t = target(), signed = signedAs(st.attending);
    var payload = { pgy: ctx.pgy.name, date: t.date, code: t.code, attending: st.attending, status: st.mode, via: H.v === 'att' ? 'att' : 'qr',
      flag: st.flag, pdNote: st.pdNote.trim(), pw: signed ? '' : st.pin, remember: !signed && st.remember };
    if (st.mode === '已評') {
      payload.asked = asked().map(function (it) { return it.code; });
      payload.scores = st.scores;
      payload.itemNotes = {}; payload.asked.forEach(function (c) { var nt = String(st.notes[c] || '').trim(); if (nt) payload.itemNotes[c] = nt; });
      payload.good = st.good.trim(); payload.better = st.better.trim();
      payload.skipped = st.skipped.filter(function (c) { return payload.asked.indexOf(c) < 0; });
      if (procCfg()) payload.procs = st.procs.filter(function (p) { return p.name && p.level; }).map(function (p) { return { name: procName(p), level: p.level, note: String(p.note || '').trim() }; });
    }
    st.busy = true; st.error = ''; refreshBar();
    var b = root.querySelector('[data-act=send]'); if (b) b.textContent = '送出中…';
    ED.call('submit', { q: H.q || undefined, payload: payload }).then(function (res) {
      if (res.session) { ED.setSess(res.session, true); ctx.who = { name: res.session.name, title: res.session.title }; }
      ED.store(draftKey(), null);
      st.busy = false; st.pin = ''; st.done = res; st.done.at = { date: t.date, code: t.code, mode: st.mode }; draw(); window.scrollTo(0, 0);
    }, function (err) {
      st.busy = false; st.error = err.message || '沒有送出，請再試一次';
      if (err.code === 'pw' || err.code === 'locked') st.pin = '';
      if (err.code === 'session') { ctx.who = null; }
      draw();
    });
  }
  start();
})();
