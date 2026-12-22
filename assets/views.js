/* Views — 主治畫面（自己的班表與帶教）、PGY 畫面（QR、班表、個人評估歷程）；首頁登入後與個人連結頁共用
 * 班表有「列表／月曆」兩種看法，可以存成圖片（Cal）；PGY 的個人評估歷程＝管理頁「PGY 分析」的本人版（Charts） */
var Views = (function () {
  'use strict';
  var esc = ED.esc;
  function evalUrl(D, r) { return (D.base || ED.base()) + 'e/#q=' + encodeURIComponent(r.q) + '&d=' + r.date + '&c=' + encodeURIComponent(r.code) + '&v=att'; }
  function has(v) { return v !== null && v !== undefined && v !== ''; }
  // 班表的列表／月曆記在這支手機；PGY 的分頁每次打開都從「班表與 QR code」開始（下班前要出示 QR）
  var MEM = {};
  function pref(k, v) {
    if (k === 'meTab' || k === 'histAll') { if (v === undefined) return MEM[k] || ''; MEM[k] = v; return v; }
    if (k === 'attTab') { if (v === undefined) return ED.store('pref.attTab', undefined, true) || ''; ED.store('pref.attTab', v, true); return v; }   // 主治的分頁：同一個瀏覽器分頁記住（評量完回來還在同一頁）
    if (v === undefined) return ED.store('pref.' + k) || ''; ED.store('pref.' + k, v); return v;
  }
  // 日期＋班別放一起：「12/16（三） e'2」
  function dateCode(date, wd, code, extra) {
    return '<span class="dc-d">' + esc(ED.md(date)) + '<small>（' + esc(wd) + '）</small></span><code>' + esc(code) + '</code>' + (extra || '');
  }
  // 主治的月曆＝查班表用：只看班別與一起上班的人，用顏色分職級（評量狀態看列表）
  var RANK = { 'PGY': 'r-pgy', '急診住院醫師': 'r-er', '外訓住院醫師': 'r-ext', '牙科Intern': 'r-dent', 'UGY': 'r-ugy' };
  var RANK_LEGEND = [['r-pgy', 'PGY'], ['r-er', '急診住院醫師'], ['r-ext', '外訓住院醫師'], ['r-dent', '牙科 Intern'], ['r-ugy', 'UGY']];
  // 班表上自己的班：月曆、圖片、列表都只放這些。評了別班的 PGY（班表外）不算進自己的班表，另外列在列表最下面
  function ownSched(D) {
    return D.sched.filter(function (s) { return !s.outside; }).map(function (s) {
      return s.pgy.some(function (r) { return r.outside; }) ? Object.assign({}, s, { pgy: s.pgy.filter(function (r) { return !r.outside; }) }) : s;
    });
  }
  function outsideSched(D) {
    var by = {}, list = [];
    D.sched.forEach(function (s) {
      var rows = s.outside ? s.pgy : s.pgy.filter(function (r) { return r.outside; });
      if (!rows.length) return;
      var k = s.date + '|' + s.code, g = by[k];
      if (!g) { g = by[k] = { date: s.date, wd: s.wd, code: s.code, period: s.period, clinical: true, outside: true, pgy: [], others: [] }; list.push(g); }
      rows.forEach(function (r) { g.pgy.push(r); });
    });
    return list.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.code < y.code ? -1 : 1; });
  }
  function attLegend(D) {
    var have = {}; ownSched(D).forEach(function (s) { if (s.pgy.length) have['r-pgy'] = 1; s.others.forEach(function (o) { have[RANK[o.title] || 'r-ugy'] = 1; }); });
    return RANK_LEGEND.filter(function (x) { return have[x[0]]; });
  }
  var PGY_LEGEND = [['s-done', '已評'], ['s-late', '逾時完成'], ['s-na', '互動太少／不列入']];
  // Procedure EPA：「傷口縫合 3a（教師事後重點確認）」
  var EPA_FALLBACK = [['2a', '教師在旁逐步共同操作'], ['2b', '教師在旁必要時協助'], ['3a', '教師事後重點確認'], ['3b', '必要時知會教師確認'], ['4', '獨立執行']];
  function procLine(procs, epa) {
    if (!procs || !procs.length) return '';
    var d = {}; (epa || EPA_FALLBACK).forEach(function (x) { d[x[0]] = x[1]; });
    if (window.Charts) return Charts.procLine(procs, epa);
    return '<p class="fb-proc"><span>Procedure</span>' + procs.map(function (p) { return esc(p.name) + ' <b class="epa e' + esc(p.level) + '">' + esc(p.level) + '</b><small>' + esc(d[p.level] || '') + '</small>' + (p.note ? '<br><small class="fb-pn">建議：' + esc(p.note) + '</small>' : ''); }).join('<br>') + '</p>';
  }
  // 每一筆回饋都標記錄時間：「送出 12/19 16:05」（改過的加「修改 …」）
  function tsLine(ts, mt) {
    var f = function (x) { return String(x || '').slice(5, 16).replace('-', '/'); };
    return ts ? '<span class="fb-ts">送出 ' + esc(f(ts)) + (mt ? '・修改 ' + esc(f(mt)) : '') + '</span>' : '';
  }
  function noteLine(t) { return t ? '<div class="fb-note"><span>建議</span>' + esc(t) + '</div>' : ''; }
  function nowStamp() { var d = new Date(Date.now() + 8 * 3600e3).toISOString(); return d.slice(0, 10).replace(/-/g, '/') + ' ' + d.slice(11, 16); }

  /* ---------- 班表：列表／月曆＋存成圖片 ---------- */
  function unpubNote(D) { return D.unpub ? '<p class="small warn unpubnote">這個月的班表還沒公布（可能還會調整），先顯示到今天為止的班。</p>' : ''; }
  function schedHead(title, note) {
    var mode = pref('sched') === 'cal' ? 'cal' : 'list';
    return '<div class="sch-h"><h3>' + title + '</h3><div class="chips seg" role="group" aria-label="班表顯示方式">' +
      '<button type="button" class="chip" data-act="schedview" data-v="list" aria-pressed="' + (mode === 'list') + '">列表</button>' +
      '<button type="button" class="chip" data-act="schedview" data-v="cal" aria-pressed="' + (mode === 'cal') + '">月曆</button></div>' +
      '<button type="button" class="btn ghost sm" data-act="schedimg">存成圖片</button></div>' + (note ? '<p class="small muted">' + note + '</p>' : '');
  }
  function attCells(D) {
    var cells = {};
    ownSched(D).forEach(function (s) {
      if (s.gaveTo) return;            // 調給別人的班不放進月曆
      var lines = s.pgy.map(function (r) { return { t: r.tr, s: r.label, rank: 'r-pgy', tip: r.label }; })
        .concat(s.others.map(function (o) { return { t: o.tr, s: o.title === 'PGY' ? o.label : '', rank: RANK[o.title] || 'r-ugy', tip: o.label }; }));
      (cells[s.date] = cells[s.date] || []).push({ code: s.code, dim: !s.clinical, lines: lines });
    });
    return cells;
  }
  function pgyCells(D) {
    var cells = {};
    D.shifts.forEach(function (s) {
      var ev = s.evals || [], cls = function (e) { return e ? (e.status === '已評' ? (e.late ? 's-late' : 's-done') : 's-na') : ''; };
      var lines = s.atts.map(function (a) { var e = ev.filter(function (x) { return x.att === a; })[0]; return { t: a, cls: cls(e), tip: e ? ED.statusLabel(e.status === '已評' && e.late ? '逾期' : e.status) : '' }; });
      ev.filter(function (e) { return s.atts.indexOf(e.att) < 0; }).forEach(function (e) { lines.push({ t: e.att, cls: cls(e), tip: ED.statusLabel(e.status === '已評' && e.late ? '逾期' : e.status) }); });
      if (!lines.length) lines.push({ t: '無對應主治', cls: 's-na' });
      if (s.excl) lines.push({ t: '不列入', s: s.excl, cls: 's-na' });
      (cells[s.date] = cells[s.date] || []).push({ code: s.code, dim: false, lines: lines });
    });
    (D.other || []).forEach(function (o) { (cells[o.date] = cells[o.date] || []).push({ code: o.code, dim: !o.offsite, lines: o.offsite ? [{ t: o.site, cls: 's-na' }] : [] }); });
    return cells;
  }
  // 「存成圖片」
  function schedImage(D) {
    var isAtt = D.kind === 'att', who = isAtt ? D.me.name + ' 醫師' : D.me.name + (D.me.grade ? '（' + D.me.grade + '）' : '');
    var c = Cal.image(D.month, isAtt ? attCells(D) : pgyCells(D), { today: D.today, title: who + '・' + ED.monthLabel(D.month) + '班表',
      sub: (D.unit || '') + (isAtt ? '・班別與一起上班的學員' : '・每一班的當班主治'), legend: isAtt ? attLegend(D) : PGY_LEGEND, foot: '產生於 ' + nowStamp() });
    Cal.preview(c, (D.me.name + '_' + D.month + '_班表.png').replace(/[\\/:*?"<>|\s]/g, ''));
  }

  /* ---------- 主治 ---------- */
  // 列表的一班：日期、班別、時段；學員一個名字一列（PGY 可以點進去評量或修改）
  function schedRow(D, s) {
    var people = s.pgy.map(function (r) {
      var pat = (r.status === '已評' || r.status === '逾期') && has(r.patients) ? '<small class="muted">病人 ' + esc(r.patients) + '</small>' : '';   // v3.8：病人數由 PGY 填，主治這裡不提醒
      var inner = '<span class="pn">' + esc(r.tr) + '<small>（' + esc(r.label) + '）</small></span>' + ED.status(r.status, r.status === '由他人評' ? r.by : r.status === '不列入' ? r.reason : '') + pat;
      return r.q && r.status !== '未開始' && r.status !== '由他人評' && r.status !== '不列入' ? '<a class="pp" href="' + esc(evalUrl(D, r)) + '">' + inner + '</a>' : '<span class="pp">' + inner + '</span>';
    }).concat(s.others.map(function (o) { return '<span class="pp oth"><span class="pn">' + esc(o.tr) + '<small>（' + esc(o.label) + '）</small></span></span>'; }));
    if (s.gaveTo) return '<div class="sd dim none gave"><div class="sd-d">' + dateCode(s.date, s.wd, s.code, '<span class="muted small">' + esc(s.period || '') + '</span>') + '</div>' +
      '<div class="sd-p"><span class="muted small">已調班給 ' + esc(s.gaveTo) + '</span></div></div>';
    return '<div class="sd' + (s.clinical ? '' : ' dim') + (people.length ? '' : ' none') + (s.date === D.today ? ' today' : '') + '">' +
      '<div class="sd-d">' + dateCode(s.date, s.wd, s.code, (s.clinical ? '<span class="muted small">' + esc(s.period || '') + '</span>' : '<span class="muted small">非臨床</span>') + (s.outside ? ' <span class="pill">班表外</span>' : '') +
        (s.swapFrom ? ' <span class="pill swp" title="調班：原本是 ' + esc(s.swapFrom) + ' 的班">調班</span>' : '')) + '</div>' +
      '<div class="sd-p">' + (people.length ? people.join('') : '<span class="muted small">' + (s.offsite ? esc(s.site) + '，不列入帶教' : s.clinical ? '沒有學員' : '') + '</span>') + '</div></div>';
  }
  // 院外的班（PGY 自己的班表）：只列出來對班表，不配對主治、不算評量
  function offLine(o) {
    return '<div class="sd none"><div class="sd-d">' + dateCode(o.date, o.wd, o.code, '<span class="muted small">' + esc(o.period || '') + '</span>') + '</div><div class="sd-p"><span class="muted small">' + esc(o.site) + '，不列入評量</span></div></div>';
  }
  function mergeOff(D, html) {   // 一般的班＋院外的班，依日期排在一起
    var off = (D.other || []).filter(function (o) { return o.offsite; });
    if (!off.length) return html.map(function (x) { return x[1]; }).join('');
    return html.concat(off.map(function (o) { return [o.date, offLine(o)]; })).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }).map(function (x) { return x[1]; }).join('');
  }
  // 主治畫面：上面只放「4/6 PGY 評量完成（67%）」，下面三個分頁：PGY 評量、班表、已評量
  var ATT_TABS = [['todo', 'PGY 評量'], ['sched', '班表'], ['given', '已評量']];
  function att(D, opts) {
    opts = opts || {};
    var S = D.summary, done = S.completed !== undefined ? S.completed : S.done + (S.late || 0), rate = S.expected ? Math.round(done / S.expected * 100) : 0;
    var tab = pref('attTab'); if (!ATT_TABS.some(function (x) { return x[0] === tab; })) tab = 'todo';
    var h = '<div class="sum one"><div class="hl"><b>' + done + '<small>/' + S.expected + '</small></b><span>PGY 評量完成' + (S.expected ? '（' + rate + '%）' : '') + '</span></div></div>';
    h += '<div class="chips seg metabs atttabs" role="tablist">' + ATT_TABS.map(function (x) {
      var n = x[0] === 'todo' ? (D.todo.length + (D.prevTodo || []).length) : x[0] === 'given' ? D.given.length : 0;
      return '<button type="button" class="chip" role="tab" data-act="atttab" data-v="' + x[0] + '" aria-selected="' + (tab === x[0]) + '" aria-pressed="' + (tab === x[0]) + '">' + x[1] + (n ? '<span class="tabn">' + n + '</span>' : '') + '</button>';
    }).join('') + '</div>';
    if (tab === 'sched') return h + attSched(D);
    if (tab === 'given') return h + attGiven(D);
    return h + attTodo(D, opts);
  }
  // PGY 評量：已經上過班、需要評的 PGY；下面是「直接評量」
  function attTodo(D, opts) {
    var h = '';
    var todoLi = function (r) {
      return '<div class="li"><div class="t">' + dateCode(r.date, r.wd, r.code) + '　' + esc(r.tr) + '<small class="muted">（' + esc(r.label) + '）</small></div>' +
        '<div class="m">' + ED.status(r.status) + (r.status === '待評' && r.due ? ' 期限 ' + esc(r.due.slice(5).replace('-', '/')) : '') + '</div>' +
        '<div class="act"><a class="btn" href="' + esc(evalUrl(D, r)) + '">評量</a></div></div>';
    };
    if ((D.prevTodo || []).length) h += '<h3>上個月還沒評的 PGY</h3><p class="small muted">' + esc(ED.monthLabel(D.prevMonth)) + '的班，期限快到了。</p><div class="list prevtodo">' + D.prevTodo.map(todoLi).join('') + '</div>';
    h += '<h3>需要評的 PGY</h3>';
    h += D.todo.length ? '<div class="list">' + D.todo.map(todoLi).join('') + '</div>' : '<p class="empty">' + ((D.prevTodo || []).length ? '這個月' : '') + '目前沒有需要評的 PGY（已經上過班、還沒評的才會列在這裡）。</p>';
    h += '<p class="small muted">評量期限是' + esc(D.cfg.deadline) + '；超過才送出的評量標示「逾時完成」（橘色），一樣算完成。PGY 沒跟到你、同一班已由別的主治評過、或請假換班（標示「不列入」），不算在應評裡。</p>';
    if (opts.selfLink) h += '<a class="btn big-link" href="' + esc((D.base || ED.base()) + 'e/#self=1') + '">直接評量（自己選這個月的 PGY）</a>';
    return h;
  }
  // 班表：整月班表（列表或月曆）；評了別班的 PGY 在「已評量」
  function attSched(D) {
    var h = '', own = ownSched(D), outs = outsideSched(D), nOut = outs.reduce(function (t, s) { return t + s.pgy.length; }, 0);
    var withT = own.filter(function (s) { return s.pgy.length || s.others.length; }).length, clin = own.filter(function (s) { return s.clinical && !s.offsite; }).length;
    var nOff = own.filter(function (s) { return s.offsite; }).length, cal = pref('sched') === 'cal';
    h += schedHead('我的班表（' + esc(ED.monthLabel(D.month)) + '）', clin + ' 個臨床班' + (nOff ? '（另有院外 ' + nOff + ' 班）' : '') + '，其中 ' + withT + ' 班有帶學員。' + (cal ? '月曆只列班表上自己的班與一起上班的人；評量狀態請切到「列表」。' : '點 PGY 的名字可以評量或修改。'));
    h += unpubNote(D);
    if (!own.length) h += '<p class="empty">這個月的班表上沒有你的班。</p>';
    else if (cal) h += Cal.grid(D.month, attCells(D), { today: D.today, legend: attLegend(D), big: true });
    else h += '<div class="sched">' + own.map(function (s) { return schedRow(D, s); }).join('') + '</div>';
    if (nOut) h += '<p class="small muted outnote">另有 ' + nOut + ' 份班表外的評量（你評了、但班表上不是你的班），在「已評量」最下面。</p>';
    return h;
  }
  // 已評量：我給的回饋；班表外的評量放在下面
  function attGiven(D) {
    var h = '<h3>我給的回饋</h3>';
    if (!D.given.length) h += '<p class="empty">這個月還沒有送出評量。</p>';
    D.given.forEach(function (g) {
      h += '<article class="fb' + (g.status === '已評' && g.late ? ' late' : '') + '"><div class="fb-h"><b>' + esc(ED.md(g.date)) + ' ' + esc(g.code) + '　' + esc(g.pgy) + '</b>' + ED.status(g.status === '已評' && g.late ? '逾期' : g.status) +
        (has(g.patients) ? '<span>病人 ' + esc(g.patients) + '</span>' : '') + tsLine(g.ts, g.mt) + '</div>';
      if (g.items.length) h += '<p class="small" style="margin:8px 0 0">' + g.items.map(function (it) { return esc(it.title) + ' <b>' + it.score + '</b>'; }).join('・') + '</p>' +
        g.items.filter(function (it) { return it.note; }).map(function (it) { return '<div class="fb-note"><span>' + esc(it.title) + '・建議</span>' + esc(it.note) + '</div>'; }).join('');
      h += procLine(g.procs, D.epa);
      if (g.good || g.better) h += '<div class="fb-tx">' + (g.good ? '<p><span>做得好</span>' + esc(g.good) + '</p>' : '') + (g.better ? '<p><span>下次可以更好</span>' + esc(g.better) + '</p>' : '') + '</div>';
      if (g.flag || g.pdNote) h += '<p class="small" style="margin:8px 0 0">🔒 ' + (g.flag ? '<b>需要關注</b> ' : '') + esc(g.pdNote) + '</p>';
      h += '</article>';
    });
    var outs = outsideSched(D);
    if (outs.length) h += '<h3>班表外的評量</h3><p class="small muted">你評了、但線上班表（含調班）上不是你的班（例如臨時換班、幫忙評）。只列在這裡，不放進班表、月曆和圖片。如果是調班，請總醫師或助理在管理頁「調班」登記，登記後就會算進你的班。</p>' +
      '<div class="sched outside">' + outs.map(function (s) { return schedRow(D, s); }).join('') + '</div>';
    return h;
  }

  /* ---------- PGY ---------- */
  function shiftLine(D, s) {
    var who = s.atts.length ? s.atts.map(function (a) { return '<span class="pn">' + esc(a) + '</span>'; }).join('') : '<span class="warn">班表上找不到同代號主治</span>';
    var st = '';
    if (D.me.title === 'PGY') {
      var ev = (s.evals || [])[0];
      if (ev) st = ED.status(ev.status === '已評' ? (ev.late ? '逾期' : '已評') : ev.status, ev.status === '已評' ? ev.att : '');
      else if (s.excl) st = ED.status('不列入', s.excl);
      else if (s.date <= D.today) st = '<span class="pill">沒有評量</span>';
      var pn = patOf(D, s);
      if (pn && pn.started && !s.excl) st += ' ' + patBtn(D, pn);
      else if (has(s.patients)) st += ' <small class="muted">病人 ' + esc(s.patients) + '</small>';
    }
    return '<div class="sd' + (s.date === D.today ? ' today' : '') + '"><div class="sd-d">' + dateCode(s.date, s.wd, s.code, '<span class="muted small">' + esc(s.period) + '</span>') + '</div>' +
      '<div class="sd-p">' + who + (st ? '<div class="sd-st">' + st + '</div>' : '') + '</div></div>';
  }
  /* PGY 自己填病人數：出示 QR code 那一頁提醒「這班看了幾位病人」，班表每一班也能填或改 */
  function patKey(x) { return x.date + '|' + x.code; }
  function patOf(D, s) { return (D.patients || []).filter(function (x) { return x.date === s.date && x.code === s.code; })[0] || null; }
  function patBtn(D, x) {
    if (D.pEdit === patKey(x)) return patEditor(x, false);
    if (!x.edit) return has(x.n) ? '<small class="muted">病人 ' + esc(x.n) + '</small>' : '';
    return has(x.n) ? '<button type="button" class="pfill done" data-act="pedit" data-k="' + esc(patKey(x)) + '">病人 ' + esc(x.n) + '<small>改</small></button>' :
      '<button type="button" class="pfill" data-act="pedit" data-k="' + esc(patKey(x)) + '">填病人數</button>';
  }
  function patEditor(x, big) {
    var k = esc(patKey(x)), v = has(x.n) ? x.n : '';
    return '<span class="pedit' + (big ? ' big' : '') + '"><button type="button" data-act="pstep" data-k="' + k + '" data-v="-1" aria-label="減一">−</button>' +
      '<input type="number" inputmode="numeric" min="0" max="99" data-pn="' + k + '" value="' + esc(v) + '" placeholder="0" aria-label="' + esc(ED.md(x.date) + ' ' + x.code + ' 的病人數') + '">' +
      '<button type="button" data-act="pstep" data-k="' + k + '" data-v="1" aria-label="加一">+</button>' +
      '<button type="button" class="btn sm" data-act="psave" data-k="' + k + '">' + (has(x.n) ? '更新' : '儲存') + '</button></span>';
  }
  function patCard(D) {
    var x = D.patientCur; if (!x) return '';
    var now = !x.ended;
    return '<section class="card pcard"><b>' + (now ? '這班看了幾位病人？' : '上一班看了幾位病人？') + '</b><p class="small muted">' + esc(ED.md(x.date)) + '（' + esc(x.wd) + '）' + esc(x.code) + ' ' + esc(x.period || '') +
      (has(x.n) ? '・已填 ' + esc(x.n) + ' 位' + (x.src === '補登' ? '（助理補登）' : '') + '，可以改' : now ? '・下班前填好，主治掃 QR code 時順手填' : '・還沒填') + '</p>' + patEditor(x, true) + '</section>';
  }
  function feedback(D) {
    var h = '<h3>主治給我的回饋</h3>';
    if (!D.evals.length) return h + '<p class="empty">這個月還沒有回饋。</p>';
    D.evals.forEach(function (e) {
      h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(e.date)) + ' ' + esc(e.code) + '</b><span>' + esc(e.att) + '</span>' + (has(e.patients) ? '<span>看了 ' + esc(e.patients) + ' 位病人</span>' : '') + tsLine(e.ts, e.mt) + '</div>';
      e.items.forEach(function (it) {
        h += '<div class="fb-it"><div class="q">' + esc(it.title) + '</div><div class="lv"><span class="sc">' + it.score + '/5</span><span>' + esc(it.level) + '</span>' +
          (it.next ? '<span class="nx">下一步：' + esc(it.next) + '</span>' : '') + '</div>' + noteLine(it.note) + '</div>';
      });
      h += procLine(e.procs, D.epa);
      if (e.good || e.better) h += '<div class="fb-tx">' + (e.good ? '<p><span>做得好</span>' + esc(e.good) + '</p>' : '') + (e.better ? '<p><span>下次可以更好</span>' + esc(e.better) + '</p>' : '') + '</div>';
      h += '</article>';
    });
    return h;
  }
  // 個人評估歷程：管理頁「PGY 分析」的本人版（判讀、必問題趨勢、每班病人數、各題表現、回饋）
  function history(D) {
    var A = D.analysis, L = D.load || {}, Hs = D.history;
    if (!A) return '<p class="empty">還沒有資料。</p>';
    var h = '';
    if (Hs && Hs.months && Hs.months.length > 1) {   // 來過不只一次：可以看全部輪訓
      var all = pref('histAll') === '1';
      h += '<div class="chips seg histseg" role="group" aria-label="範圍"><button type="button" class="chip" data-act="histall" data-v="0" aria-pressed="' + !all + '">' + esc(ED.monthLabel(D.month)) + '</button>' +
        '<button type="button" class="chip" data-act="histall" data-v="1" aria-pressed="' + all + '">全部輪訓（' + Hs.months.length + ' 個月）</button></div>';
      if (all) return h + Charts.history(Hs, D.month, { hours: D.hours || L.hours, target: D.target === undefined ? L.target : D.target, epa: D.epa }, { admin: false });
      var before = Hs.months.filter(function (m) { return m.month < D.month; });
      if (before.length) h += '<p class="small histnote">之前也來過：' + before.map(function (m) { return esc(ED.monthLabel(m.month)) + '（' + m.evals + ' 份' + (m.e0 !== null ? '，必問題平均 ' + m.e0 : '') + '）'; }).join('、') + '。按「全部輪訓」可以看前後比較。</p>';
    }
    h += '<div class="sum"><div class="hl"><b>' + D.evals.length + '</b><span>份回饋</span></div>' +
      '<div><b>' + (L.avg === null || L.avg === undefined ? '—' : L.avg) + '</b><span>平均每班病人數</span></div>' +
      '<div' + (L.target && L.pph !== null && L.pph < L.target ? ' class="bad"' : '') + '><b>' + (L.pph === null || L.pph === undefined ? '—' : L.pph) + (L.target ? '<small class="tgt">目標 ' + L.target + '</small>' : '') + '</b><span>PPH（每小時）</span></div>' +
      (L.missing ? '<div><b>' + L.missing + '</b><span>班病人數待補</span></div>' : '') + '</div>';
    h += '<p class="small muted">PPH＝當班病人數 ÷ ' + (D.hours || L.hours) + ' 小時' + (L.target ? '；目標 ' + L.target + '，相當於每班約 ' + Math.round(L.target * (D.hours || L.hours) * 10) / 10 + ' 位病人' : '') + '。</p>';
    h += Charts.analysis(A, { hours: D.hours || L.hours, target: D.target === undefined ? L.target : D.target, epa: D.epa }, { admin: false, texts: false });
    return h + feedback(D);
  }
  function me(D, opts) {
    opts = opts || {};
    var h = '', isPgy = D.me.title === 'PGY';
    if (!isPgy) {
      var atts = {}; D.shifts.forEach(function (s) { s.atts.forEach(function (a) { atts[a] = (atts[a] || 0) + 1; }); });
      var top = Object.keys(atts).sort(function (x, y) { return atts[y] - atts[x]; });
      h += '<div class="sum"><div class="hl"><b>' + D.shifts.length + '</b><span>個臨床班</span></div><div><b>' + top.length + '</b><span>位主治</span></div></div>';
      if (top.length) h += '<p class="small muted">最常同班：' + top.slice(0, 3).map(function (n) { return esc(n) + '（' + atts[n] + ' 班）'; }).join('、') + '</p>';
      return h + '<h3>我的班與主治</h3>' + unpubNote(D) + (D.shifts.length ? '<div class="sched">' + D.shifts.map(function (s) { return shiftLine(D, s); }).join('') + '</div>' : '<p class="empty">這個月沒有班。</p>');
    }
    var tab = pref('meTab') === 'hist' ? 'hist' : 'sched';
    h += '<div class="chips seg metabs" role="tablist"><button type="button" class="chip" role="tab" data-act="metab" data-v="sched" aria-selected="' + (tab === 'sched') + '" aria-pressed="' + (tab === 'sched') + '">班表與 QR code</button>' +
      '<button type="button" class="chip" role="tab" data-act="metab" data-v="hist" aria-selected="' + (tab === 'hist') + '" aria-pressed="' + (tab === 'hist') + '">個人評估歷程</button></div>';
    if (tab === 'hist') return h + history(D);
    if (!opts.noQr) h += '<section class="qrcard"><b style="font-size:17px">給當班主治掃描</b><div class="qrbox" data-act="full">' + ED.qrSvg(D.qrUrl) + '</div><p>下班前打開這頁，請主治用手機相機掃描。</p>' +
      '<button type="button" class="btn ghost" data-act="full">放大 QR code</button></section>';
    h += patCard(D);
    var pMiss = (D.patients || []).filter(function (x) { return x.ended && x.edit && !has(x.n); });
    if (pMiss.length) h += '<p class="small warn pmiss">還有 ' + pMiss.length + ' 班沒填病人數（下面班表按「填病人數」）。</p>';
    var past = D.shifts.filter(function (s) { return s.date <= D.today && !s.excl; });
    var none = past.filter(function (s) { return !(s.evals || []).length; }).length;
    h += '<div class="sum"><div class="hl"><b>' + D.evals.length + '</b><span>份回饋</span></div><div><b>' + past.length + '</b><span>已上的班</span></div><div><b>' + none + '</b><span>班沒有評量</span></div>' +
      (D.lowInteraction.length ? '<div><b>' + D.lowInteraction.length + '</b><span>互動太少</span></div>' : '') + '</div>';
    h += schedHead('我的班與主治（' + esc(ED.monthLabel(D.month)) + '）', '');
    h += unpubNote(D);
    if (!D.shifts.length && !(D.other || []).some(function (o) { return o.offsite; })) h += '<p class="empty">這個月沒有班。</p>';
    else if (pref('sched') === 'cal') h += Cal.grid(D.month, pgyCells(D), { today: D.today, legend: PGY_LEGEND });
    else h += '<div class="sched">' + mergeOff(D, D.shifts.map(function (s) { return [s.date, shiftLine(D, s)]; })) + '</div>';
    h += '<p class="small muted" style="margin-top:12px">回饋、判讀與看診量在上面的「個人評估歷程」。</p>';
    return h;
  }
  // QR 放大（首頁、個人連結頁共用）
  function bindQr(root, D) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act=full]') : null; if (!t || !D() || !D().qrUrl) return;
      var el = document.createElement('div'); el.className = 'qrfull'; el.setAttribute('role', 'dialog');
      el.innerHTML = '<div style="width:100%"><div class="qrbox">' + ED.qrSvg(D().qrUrl) + '</div><p>' + esc(D().me.name) + '</p><p style="font-size:14px;font-weight:400;color:#6B807A">點一下關閉</p></div>';
      el.onclick = function () { el.remove(); }; document.body.appendChild(el);
    });
  }
  // 班表列表／月曆切換、存成圖片、PGY 的分頁（redraw＝頁面重畫）
  function bindSched(root, D, redraw) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null; if (!t || !D()) return;
      var act = t.getAttribute('data-act');
      if (act === 'schedview') { pref('sched', t.getAttribute('data-v')); redraw(); }
      else if (act === 'metab') { pref('meTab', t.getAttribute('data-v')); redraw(); window.scrollTo(0, 0); }
      else if (act === 'atttab') { pref('attTab', t.getAttribute('data-v')); redraw(); }
      else if (act === 'histall') { pref('histAll', t.getAttribute('data-v')); redraw(); }
      else if (act === 'schedimg') { try { schedImage(D()); } catch (er) { ED.toast('沒辦法產生圖片：' + er.message); } }
    });
  }
  // 補病人數（主治首頁、主治個人頁；要登入）
  function bindFill(root, done) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act=fillsave]') : null; if (!t) return;
      var id = t.getAttribute('data-v'), inp = root.querySelector('[data-fill="' + id + '"]'), v = inp ? String(inp.value).trim() : '';
      if (!/^\d{1,2}$/.test(v)) { ED.toast('請填 0–99 的病人數'); if (inp) inp.focus(); return; }
      t.disabled = true;
      ED.call('setPatients', { id: id, patients: v }).then(function () { ED.toast('已補上病人數'); done(); }, function (er) { t.disabled = false; ED.toast(er.message); });
    });
  }
  // PGY 填病人數（首頁登入、個人連結頁都可以；個人連結頁帶 t）
  function bindPatients(root, D, done, t) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act=pedit],[data-act=pstep],[data-act=psave]') : null; if (!b || !D()) return;
      var act = b.getAttribute('data-act'), k = b.getAttribute('data-k');
      if (act === 'pedit') { D().pEdit = k; done(false); var i0 = root.querySelector('[data-pn="' + k + '"]'); if (i0) i0.focus(); return; }
      var inp = root.querySelector('[data-pn="' + k + '"]'); if (!inp) return;
      if (act === 'pstep') { inp.value = Math.max(0, Math.min(99, (parseInt(inp.value, 10) || 0) + +b.getAttribute('data-v'))); return; }
      var v = String(inp.value).trim();
      if (!/^\d{1,2}$/.test(v)) { ED.toast('請填 0–99 的病人數'); inp.focus(); return; }
      b.disabled = true;
      var parts = k.split('|'), body = { date: parts[0], code: parts[1], n: v };
      if (t) { body.t = t; body.s = ''; }
      ED.call('pgyPatients', body).then(function () {
        (D().patients || []).concat(D().patientCur ? [D().patientCur] : []).forEach(function (x) { if (x.date === parts[0] && x.code === parts[1]) { x.n = +v; x.src = '學員'; } });
        D().pEdit = null; ED.toast('已記錄病人數 ' + v + ' 位'); done(true);
      }, function (er) { b.disabled = false; ED.toast(er.message); });
    });
  }
  // 月份按鈕（首頁、個人連結頁）
  function bindMonth(root, pick) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act=month]') : null;
      if (!t || t.tagName === 'SELECT' || t.getAttribute('aria-pressed') === 'true') return;
      pick(t.getAttribute('data-v'));
    });
    root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'month') pick(e.target.value); });
  }
  return { att: att, me: me, bindQr: bindQr, bindFill: bindFill, bindSched: bindSched, bindMonth: bindMonth, bindPatients: bindPatients, dateCode: dateCode, attCells: attCells, pgyCells: pgyCells, procLine: procLine, tsLine: tsLine };
})();
