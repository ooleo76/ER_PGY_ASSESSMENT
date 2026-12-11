/* LookupUI — 依班表看「主治帶了誰」與「學員跟了誰」（配對查詢頁）；職稱分 5 類
 * LookupUI.attending(el, model, ui, opts) / LookupUI.trainee(el, model, ui, opts)
 *   model：EDCore.buildModel() 的結果；ui：記住篩選條件的物件；opts.onChange()、opts.copy(text)
 */
var LookupUI = (function () {
  'use strict';
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  var TYPES = ['急診住院醫師', '外訓住院醫師', 'PGY', 'UGY', '牙科Intern'];          // 職稱（篩選與分組）
  var TITLE = { '急診R': '急診住院醫師', '他科R': '外訓住院醫師', 'PGY1': 'PGY', 'PGY2': 'PGY', 'PGY': 'PGY', 'UGY': 'UGY', '牙科intern': '牙科Intern' };
  var LABEL = { '急診R': '急診R', '他科R': '外訓R', 'PGY1': 'PGY1', 'PGY2': 'PGY2', 'PGY': 'PGY', 'UGY': 'UGY', '牙科intern': '牙科intern' };   // 名字後面的職級
  var TCLS = { '急診R': 't-r', '他科R': 't-xr', 'PGY1': 't-p1', 'PGY2': 't-p2', 'PGY': 't-p2', 'UGY': 't-u', '牙科intern': 't-d' };
  function titleOf(t) { return TITLE[t] || t; }
  var PERIODS = ['白班', '小夜', '大夜'];
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function badge(t) { return '<span class="bd ' + (TCLS[t] || 't-r') + '">' + esc(LABEL[t] || t) + '</span>'; }
  function nm(n, t) { return '<span class="lk-nm ' + (TCLS[t] || 't-a') + '">' + esc(n) + (t && LABEL[t] ? '<small>' + esc(LABEL[t]) + '</small>' : '') + '</span>'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(M, d) { return M.year + '-' + pad(M.month) + '-' + pad(d); }
  function wdOf(M, d) { return WD[new Date(M.year, M.month - 1, d).getDay()]; }

  function index(M) {
    if (M._ix) return M._ix;
    var by = function (arr, k) { var o = {}; arr.forEach(function (x) { (o[x[k]] = o[x[k]] || []).push(x); }); return o; };
    var P = {}; M.attendings.forEach(function (p) { P[p.name] = p; });
    var T = {}; M.trainees.forEach(function (p) { T[p.name] = p; });
    M._ix = { att: by(M.pairs, 'att'), tr: by(M.pairs, 'tr'), miss: by(M.unmatched, 'tr'), day: by(M.pairs, 'd'), attP: P, trP: T };
    return M._ix;
  }
  function present(M) { return TYPES.filter(function (t) { return M.trainees.some(function (p) { return titleOf(p.type) === t; }); }); }
  function typeOk(sel, t) { return sel.indexOf(titleOf(t)) >= 0; }
  function defaults(M, ui, prefix) {
    var types = present(M), from = iso(M, 1), to = iso(M, M.daysInMonth);
    if (!Array.isArray(ui[prefix + 'Types'])) ui[prefix + 'Types'] = types.slice();
    ui.knownTypes = ui.knownTypes || [];
    types.forEach(function (t) { if (ui.knownTypes.indexOf(t) < 0) { if (ui[prefix + 'Types'].indexOf(t) < 0) ui[prefix + 'Types'].push(t); ui.knownTypes.push(t); } });
    if (!Array.isArray(ui[prefix + 'Per'])) ui[prefix + 'Per'] = PERIODS.slice();
    if (!ui[prefix + 'From'] || ui[prefix + 'From'].slice(0, 7) !== from.slice(0, 7)) { ui[prefix + 'From'] = from; ui[prefix + 'To'] = to; }
  }
  function chips(k, opts, sel) {
    return '<div class="chips">' + opts.map(function (o) {
      return '<button type="button" class="chip" data-k="' + k + '" data-v="' + esc(o.v) + '" aria-pressed="' + (sel.indexOf(o.v) >= 0) + '"' + (o.disabled ? ' disabled' : '') + '>' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }
  // 月曆：日期旁邊是班別代號，下面一個名字一列
  //   dayBlocks(d) → [{ code, cls, names:[html] }]
  function calendar(M, dayBlocks, from, to) {
    var first = new Date(M.year, M.month - 1, 1).getDay();
    var h = '<div class="lk-cal"><div class="lk-ch">' + WD.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="lk-cg">';
    for (var i = 0; i < first; i++) h += '<div class="lk-cell empty"></div>';
    for (var d = 1; d <= M.daysInMonth; d++) {
      var x = iso(M, d), w = new Date(M.year, M.month - 1, d).getDay(), out = (from && x < from) || (to && x > to), bl = out ? [] : dayBlocks(d);
      h += '<div class="lk-cell' + (out ? ' out' : '') + (w === 0 || w === 6 ? ' we' : '') + '"><div class="lk-top"><span class="lk-dn">' + d + '</span>' +
        bl.map(function (b) { return '<code class="' + (b.cls || '') + '">' + esc(b.code) + '</code>'; }).join('') + '</div>' +
        bl.filter(function (b) { return b.names.length; }).map(function (b) { return '<div class="lk-sh ' + (b.cls || '') + '">' + (bl.length > 1 ? '<small class="lk-c">' + esc(b.code) + '</small>' : '') + b.names.join('') + '</div>'; }).join('') + '</div>';
    }
    return h + '</div></div>';
  }
  function dc(M, d, code) { return M.month + '/' + d + '<small class="muted">（' + wdOf(M, d) + '）</small> <code>' + esc(code) + '</code>'; }
  function stack(list) { return list.length ? list.map(function (x) { return '<div class="lk-row">' + x + '</div>'; }).join('') : '<span class="muted">—</span>'; }
  function table(head, rows) {
    return '<div class="scroll"><table class="lk-tb"><thead><tr>' + head.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + head.length + '" class="muted">沒有符合條件的班</td></tr>') + '</tbody></table></div>';
  }
  function controlsCommon(M, ui, p) {
    var types = present(M);
    return '<div class="fld"><span>職稱</span>' + chips(p + 'Types', TYPES.map(function (t) { return { v: t, label: t, disabled: types.indexOf(t) < 0 }; }), ui[p + 'Types']) + '</div>' +
      '<div class="fld"><span>時段</span>' + chips(p + 'Per', PERIODS.map(function (x) { return { v: x, label: x }; }), ui[p + 'Per']) + '</div>' +
      '<div class="fld"><span>日期</span><div class="row" style="gap:6px"><input type="date" data-k="' + p + 'From" value="' + ui[p + 'From'] + '" min="' + iso(M, 1) + '" max="' + iso(M, M.daysInMonth) + '" aria-label="開始">–<input type="date" data-k="' + p + 'To" value="' + ui[p + 'To'] + '" min="' + iso(M, 1) + '" max="' + iso(M, M.daysInMonth) + '" aria-label="結束"></div></div>';
  }
  function bind(el, M, ui, opts, rerender) {
    el.onclick = function (e) {
      var c = e.target.closest('.chip[data-k]');
      if (c && !c.disabled) {
        var arr = ui[c.getAttribute('data-k')], v = c.getAttribute('data-v'), i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        opts.onChange && opts.onChange(); rerender(); return;
      }
      var cp = e.target.closest('[data-copy]');
      if (cp && opts.copy) opts.copy((el._copy || []).map(function (r) { return r.join('\t'); }).join('\n'));
    };
    el.onchange = function (e) {
      var t = e.target, k = t.getAttribute('data-k');
      if (!k) return;
      if (t.type === 'checkbox') ui[k] = t.checked; else ui[k] = t.value || (k.slice(-4) === 'From' ? iso(M, 1) : k.slice(-2) === 'To' ? iso(M, M.daysInMonth) : '');
      opts.onChange && opts.onChange(); rerender();
    };
  }

  function attending(el, M, ui, opts) {
    opts = opts || {};
    var IX = index(M); defaults(M, ui, 'att');
    if (ui.attAll === undefined) ui.attAll = true;
    var withP = M.attendings.filter(function (a) { return IX.att[a.name]; }), without = M.attendings.filter(function (a) { return !IX.att[a.name]; });
    if (!IX.attP[ui.att]) ui.att = (opts.prefer && IX.att[opts.prefer]) ? opts.prefer : (withP[0] || M.attendings[0] || {}).name;
    var a = IX.attP[ui.att];
    var opt = function (p) { var n = IX.att[p.name] ? new Set(IX.att[p.name].map(function (x) { return x.d + x.code; })).size : 0; return '<option' + (p.name === ui.att ? ' selected' : '') + ' value="' + esc(p.name) + '">' + esc(p.name) + (n ? '（' + n + ' 班）' : '') + '</option>'; };
    var h = '<div class="card row">' + '<label class="fld"><span>主治醫師</span><select data-k="att"><optgroup label="這個月有帶學員">' + withP.map(opt).join('') + '</optgroup><optgroup label="這個月沒有帶學員">' + without.map(opt).join('') + '</optgroup></select></label>' +
      controlsCommon(M, ui, 'att') + '<label class="lk-tog"><input type="checkbox" data-k="attAll"' + (ui.attAll ? ' checked' : '') + '>顯示整個月的班（含沒帶學員的班）</label></div>';
    if (!a) { el.innerHTML = h + '<p class="empty">這個月沒有主治資料。</p>'; return; }
    var inR = function (d) { var x = iso(M, d); return x >= ui.attFrom && x <= ui.attTo; };
    var ps = (IX.att[a.name] || []).filter(function (p) { return typeOk(ui.attTypes, p.type) && (!p.period || ui.attPer.indexOf(p.period) >= 0) && inR(p.d); });
    var clinical = a.shifts.filter(function (s) { return !EDCore.isNonClinical(s.code) && !EDCore.isTeaching(s.code) && inR(s.d); });
    var slots = {}; ps.forEach(function (p) { (slots[p.d + '|' + p.code] = slots[p.d + '|' + p.code] || []).push(p); });
    var people = {}; ps.forEach(function (p) { people[p.tr] = 1; });
    h += '<p class="lead">' + esc(a.name) + '：這段期間 ' + clinical.length + ' 個臨床班，其中 <b>' + Object.keys(slots).length + ' 班有帶學員</b>，共 <b>' + Object.keys(people).length + ' 位</b>。</p>';
    h += calendar(M, function (d) {
      return a.shifts.filter(function (s) { return s.d === d; }).map(function (s) {
        var arr = slots[d + '|' + s.code];
        if (arr) return { code: s.code, names: arr.map(function (p) { return nm(p.tr, p.type); }) };
        return ui.attAll ? { code: s.code, cls: 'dim', names: [] } : null;
      }).filter(Boolean);
    }, ui.attFrom, ui.attTo);
    var list = ui.attAll ? a.shifts.filter(function (s) { return inR(s.d); }).map(function (s) { return { d: s.d, code: s.code, arr: slots[s.d + '|' + s.code] || [], off: EDCore.isNonClinical(s.code) || EDCore.isTeaching(s.code) }; }) :
      Object.keys(slots).map(function (k) { return { d: +k.split('|')[0], code: k.split('|')[1], arr: slots[k] }; });
    list.sort(function (x, y) { return x.d - y.d; });
    el._copy = [['日期', '星期', '班別', '時段', '學員', '職稱']];
    var rows = list.map(function (x) {
      var per = EDCore.periodOf(x.code);
      if (x.arr.length) x.arr.forEach(function (p) { el._copy.push([p.date, p.wd, x.code, per, p.tr, LABEL[p.type] || p.type]); }); else el._copy.push([iso(M, x.d), wdOf(M, x.d), x.code, per, '', '']);
      return [dc(M, x.d, x.code), x.off ? '<span class="muted">非臨床</span>' : esc(per), stack(x.arr.map(function (p) { return esc(p.tr) + ' ' + badge(p.type); }))];
    });
    var tally = {}; ps.forEach(function (p) { (tally[p.tr] = tally[p.tr] || { type: p.type, ds: [] }).ds.push(M.month + '/' + p.d + ' ' + p.code); });
    h += '<div class="lk-two"><div><h3>每一班</h3>' + table(['日期・班別', '時段', '學員'], rows) +
      (opts.copy ? '<button type="button" class="btn ghost" data-copy style="margin-top:10px">複製表格</button>' : '') + '</div><div><h3>帶過的人</h3>' +
      (Object.keys(tally).sort(function (x, y) { return tally[y].ds.length - tally[x].ds.length; }).map(function (n) {
        return '<div class="lk-tl"><span><span class="lk-nm ' + (TCLS[tally[n].type] || 't-a') + '">' + esc(n) + '</span> ' + badge(tally[n].type) + '</span><b>' + tally[n].ds.length + ' 班</b><small>' + esc(tally[n].ds.join('、')) + '</small></div>';
      }).join('') || '<p class="muted">沒有符合條件的學員</p>') + '</div></div>';
    el.innerHTML = h;
    bind(el, M, ui, opts, function () { attending(el, M, ui, opts); });
  }

  function trainee(el, M, ui, opts) {
    opts = opts || {};
    var IX = index(M); defaults(M, ui, 'tr');
    var pool = M.trainees.filter(function (t) { return typeOk(ui.trTypes, t.type); });
    if (!pool.some(function (t) { return t.name === ui.tr; })) ui.tr = (pool[0] || {}).name;
    var groups = TYPES.map(function (ty) { return [ty, pool.filter(function (t) { return titleOf(t.type) === ty; })]; }).filter(function (g) { return g[1].length; });
    var h = '<div class="card row"><label class="fld"><span>學員</span><select data-k="tr">' + groups.map(function (g) {
      return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (t) { return '<option' + (t.name === ui.tr ? ' selected' : '') + ' value="' + esc(t.name) + '">' + esc(t.name) + '</option>'; }).join('') + '</optgroup>';
    }).join('') + '</select></label>' + controlsCommon(M, ui, 'tr') + '</div>';
    var t = IX.trP[ui.tr];
    if (!t) { el.innerHTML = h + '<p class="empty">沒有符合職稱的學員。</p>'; bind(el, M, ui, opts, function () { trainee(el, M, ui, opts); }); return; }
    var ok = function (p) { return (!p.period || ui.trPer.indexOf(p.period) >= 0) && p.date >= ui.trFrom && p.date <= ui.trTo; };
    var ps = (IX.tr[t.name] || []).filter(ok), miss = (IX.miss[t.name] || []).filter(ok);
    var atts = {}; ps.forEach(function (p) { (atts[p.att] = atts[p.att] || []).push(M.month + '/' + p.d + ' ' + p.code); });
    var top = Object.keys(atts).sort(function (x, y) { return atts[y].length - atts[x].length; });
    var nShift = {}; ps.concat(miss).forEach(function (p) { nShift[p.d + p.code] = 1; });
    h += '<p class="lead">' + esc(t.name) + '（' + esc(LABEL[t.type] || t.type) + '）：這段期間 ' + Object.keys(nShift).length + ' 個臨床班，跟過 <b>' + top.length + ' 位主治</b>' +
      (top.length ? '，最常同班的是 <b>' + esc(top[0]) + '</b>（' + atts[top[0]].length + ' 班）' : '') + (miss.length ? '；<span class="warn">' + miss.length + ' 班找不到同代號主治</span>' : '') + '。</p>';
    h += calendar(M, function (d) {
      return t.shifts.filter(function (s) { return s.d === d; }).map(function (s) {
        var p = ps.filter(function (x) { return x.d === d && x.code === s.code; }), m = miss.filter(function (x) { return x.d === d && x.code === s.code; })[0];
        if (p.length) return { code: s.code, names: p.map(function (x) { return nm(x.att, ''); }) };
        if (m) return { code: s.code, cls: 'miss', names: ['<span class="lk-nm">無對應主治</span>'] };
        if (EDCore.isNonClinical(s.code) || EDCore.isTeaching(s.code)) return { code: s.code, cls: 'dim', names: [] };
        return null;
      }).filter(Boolean);
    }, ui.trFrom, ui.trTo);
    var all = ps.map(function (p) { return { p: p, miss: false }; }).concat(miss.map(function (p) { return { p: p, miss: true }; })).sort(function (x, y) { return x.p.d - y.p.d; });
    el._copy = [['日期', '星期', '班別', '時段', '主治', '同班學員']];
    var rows = all.map(function (o) {
      var p = o.p, co = o.miss ? [] : (IX.day[p.d] || []).filter(function (x) { return x.code === p.code && x.att === p.att && x.tr !== p.tr; });
      el._copy.push([p.date, p.wd, p.code, p.period, o.miss ? '（無對應主治）' : p.att, co.map(function (x) { return x.tr; }).join('、')]);
      return [dc(M, p.d, p.code), esc(p.period), o.miss ? '<span class="warn">無對應主治</span>' : esc(p.att), stack(co.map(function (x) { return esc(x.tr) + ' ' + badge(x.type); }))];
    });
    h += '<div class="lk-two"><div><h3>每一班</h3>' + table(['日期・班別', '時段', '主治', '同班學員'], rows) +
      (opts.copy ? '<button type="button" class="btn ghost" data-copy style="margin-top:10px">複製表格</button>' : '') + '</div><div><h3>跟過的主治</h3>' +
      (top.map(function (n) { return '<div class="lk-tl"><span><b>' + esc(n) + '</b></span><b>' + atts[n].length + ' 班</b><small>' + esc(atts[n].join('、')) + '</small></div>'; }).join('') || '<p class="muted">沒有配對到主治</p>') + '</div></div>';
    el.innerHTML = h;
    bind(el, M, ui, opts, function () { trainee(el, M, ui, opts); });
  }
  return { attending: attending, trainee: trainee, index: index, present: present, TYPES: TYPES, TCLS: TCLS, badge: badge, esc: esc, titleOf: titleOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LookupUI;
