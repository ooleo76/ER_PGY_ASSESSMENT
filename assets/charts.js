/* Charts — PGY 分析的判讀與圖（管理頁「PGY 分析」、PGY 自己的「個人評估歷程」共用）
 * 手刻 SVG；顏色只用來輔助，每個點都有文字或數字。窄螢幕（手機）自動改成直式版面，字不會縮到看不清楚。
 * 「需要關注」、給主持人的話、評分者提醒只在管理頁顯示（opts.admin）；後台也不會把這些資料傳給 PGY。 */
var Charts = (function () {
  'use strict';
  var esc = ED.esc;
  var LV = { '需要加強': { c: 'lv-need', g: '▼' }, '表現不錯': { c: 'lv-good', g: '▲' }, '符合預期': { c: 'lv-ok', g: '' }, '資料不足': { c: 'lv-thin', g: '' } };
  function narrow() { return (window.innerWidth || 1000) < 640; }
  function svgText(x, y, t, a, cls) { return '<text x="' + x + '" y="' + y + '"' + (a ? ' text-anchor="' + a + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '>' + esc(t) + '</text>'; }
  function svgOpen(W, H, label) { return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="cv" role="img" aria-label="' + esc(label) + '">'; }

  // 必問題（下一班的監督程度）依時間
  function e0(series) {
    if (!series.length) return '<p class="empty">還沒有評量。</p>';
    var nw = narrow(), W = nw ? 360 : 520, Hh = 230, L = 30, Rm = nw ? 74 : 112, T = 14, B = 34, n = series.length;
    var x = function (i) { return L + (n === 1 ? (W - L - Rm) / 2 : i * (W - L - Rm) / (n - 1)); }, y = function (v) { return T + (5 - v) * (Hh - T - B) / 4; };
    var s = svgOpen(W, Hh, '必問題分數依時間');
    for (var v = 1; v <= 5; v++) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/>' + svgText(L - 8, y(v) + 4, v, 'end', 'ax');
    [[3, nw ? 'PGY 常態' : 'PGY 常態 3'], [4, nw ? '離開前目標' : '離開急診前目標 4']].forEach(function (r) { s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(r[0]) + '" y2="' + y(r[0]) + '" class="ref"/>' + svgText(W - Rm + 6, y(r[0]) + 4, r[1], 'start', 'refl'); });
    // 跨月份（全部輪訓）：月份之間畫分隔線、上面標月份
    if (series.some(function (p, i) { return i && p.month && p.month !== series[i - 1].month; })) {
      series.forEach(function (p, i) {
        if (i === 0 || p.month !== series[i - 1].month) {
          var xs = i === 0 ? L : (x(i - 1) + x(i)) / 2;
          if (i) s += '<line x1="' + xs + '" x2="' + xs + '" y1="' + (T - 6) + '" y2="' + (Hh - B + 4) + '" class="msep"/>';
          s += svgText(xs + 4, T + 2, (+p.month.slice(5, 7)) + ' 月', 'start', 'mlab');
        }
      });
    }
    s += '<polyline class="ln" points="' + series.map(function (p, i) { return x(i) + ',' + y(p.s); }).join(' ') + '"/>';
    var every = nw ? Math.ceil(n / 6) : (n <= 12 ? 1 : Math.ceil(n / 12));
    series.forEach(function (p, i) {
      s += '<g class="pt" tabindex="0" data-tip="' + esc(ED.md(p.date) + ' ' + p.code + (p.att ? '・' + p.att : '') + '：' + p.s + ' 分') + '"><circle cx="' + x(i) + '" cy="' + y(p.s) + '" r="12" class="hit"/><circle cx="' + x(i) + '" cy="' + y(p.s) + '" r="5" class="dot"/></g>';
      if (i % every === 0 || i === n - 1) s += svgText(x(i), Hh - 12, ED.md(p.date), 'middle', 'ax');
    });
    var last = series[n - 1]; s += svgText(x(n - 1), y(last.s) - 10, last.s, 'middle', 'val');
    return s + '</svg>';
  }
  // 各題：點＝平均，橫線＝最低到最高
  function items(list) {
    if (!list.length) return '<p class="empty">還沒有評量。</p>';
    var nw = narrow();
    if (nw) {   // 手機：題目一行、刻度一行
      var W = 360, rowH = 50, L = 14, Rm = 14, T = 16, Hh = T + list.length * rowH + 4, x = function (v) { return L + (v - 1) * (W - L - Rm) / 4; };
      var s = svgOpen(W, Hh, '各題平均與範圍');
      for (var v = 1; v <= 5; v++) s += svgText(x(v), T - 4, v, 'middle', 'ax');
      list.forEach(function (it, i) {
        var y0 = T + i * rowH, cy = y0 + 33, lv = LV[it.level] || LV['資料不足'];
        s += svgText(L - 4, y0 + 15, it.code + ' ' + (it.title.length > 13 ? it.title.slice(0, 13) + '…' : it.title), 'start', 'lab');
        s += svgText(W - Rm + 4, y0 + 15, it.n ? it.n + ' 筆・' + it.level + (lv.g ? ' ' + lv.g : '') : '還沒評', 'end', 'lab' + (it.n ? '' : ' mu'));
        s += '<line x1="' + x(1) + '" x2="' + x(5) + '" y1="' + cy + '" y2="' + cy + '" class="grid"/>';
        for (var k = 1; k <= 5; k++) s += '<line x1="' + x(k) + '" x2="' + x(k) + '" y1="' + (cy - 4) + '" y2="' + (cy + 4) + '" class="grid"/>';
        if (it.n) s += '<g class="pt ' + lv.c + '" tabindex="0" data-tip="' + esc(it.code + ' ' + it.title + '：平均 ' + it.mean + '，' + it.min + '–' + it.max + '，' + it.n + ' 筆，' + it.level) + '">' +
          (it.max > it.min ? '<line x1="' + x(it.min) + '" x2="' + x(it.max) + '" y1="' + cy + '" y2="' + cy + '" class="rng"/>' : '') +
          '<rect x="0" y="' + y0 + '" width="' + W + '" height="' + rowH + '" class="hit"/><circle cx="' + x(it.mean) + '" cy="' + cy + '" r="6" class="dot"/></g>';
      });
      return s + '</svg>';
    }
    var W2 = 1000, rowH2 = 30, L2 = 230, Rm2 = 170, T2 = 24, H2 = T2 + list.length * rowH2 + 8;
    var x2 = function (v) { return L2 + (v - 1) * (W2 - L2 - Rm2) / 4; };
    var s2 = svgOpen(W2, H2, '各題平均與範圍');
    for (var v2 = 1; v2 <= 5; v2++) s2 += '<line x1="' + x2(v2) + '" x2="' + x2(v2) + '" y1="' + (T2 - 6) + '" y2="' + (H2 - 6) + '" class="grid"/>' + svgText(x2(v2), T2 - 10, v2, 'middle', 'ax');
    list.forEach(function (it, i) {
      var cy = T2 + i * rowH2 + rowH2 / 2, lv = LV[it.level] || LV['資料不足'];
      s2 += svgText(8, cy + 4, it.code + ' ' + (it.title.length > 15 ? it.title.slice(0, 15) + '…' : it.title), 'start', 'lab');
      if (it.n) {
        s2 += '<g class="pt ' + lv.c + '" tabindex="0" data-tip="' + esc(it.code + ' ' + it.title + '：平均 ' + it.mean + '，' + it.min + '–' + it.max + '，' + it.n + ' 筆，' + it.level + (it.raterNote ? '（' + it.raterNote + '）' : '')) + '">' +
          (it.max > it.min ? '<line x1="' + x2(it.min) + '" x2="' + x2(it.max) + '" y1="' + cy + '" y2="' + cy + '" class="rng"/>' : '') +
          '<rect x="' + (L2 - 4) + '" y="' + (cy - rowH2 / 2) + '" width="' + (W2 - L2 - Rm2 + 8) + '" height="' + rowH2 + '" class="hit"/><circle cx="' + x2(it.mean) + '" cy="' + cy + '" r="6" class="dot"/></g>';
      }
      s2 += svgText(W2 - Rm2 + 26, cy + 4, it.n ? it.n + ' 筆・' + it.level + (lv.g ? ' ' + lv.g : '') : '還沒評', 'start', 'lab' + (it.n ? '' : ' mu'));
    });
    return s2 + '</svg>';
  }
  // 各題的文字：分數旁邊附上那個分數的描述，以及主治寫的「建議」（收合，按一下展開）
  function ts(x) { return x ? String(x).slice(5, 16).replace('-', '/') : ''; }
  function notesList(notes, withMonth) {
    if (!notes || !notes.length) return '';
    return '<details class="inotes"><summary>建議 ' + notes.length + ' 則</summary><ul>' + notes.map(function (n) {
      return '<li><span class="in-h">' + (withMonth && n.month ? esc(ED.monthLabel(n.month)) + ' ' : '') + esc(ED.md(n.date)) + ' ' + esc(n.code) + (n.att ? '・' + esc(n.att) : '') + (n.s ? '・' + n.s + ' 分' : '') + (n.ts ? '<small>送出 ' + esc(ts(n.ts)) + '</small>' : '') + '</span>' + esc(n.text) + '</li>';
    }).join('') + '</ul></details>';
  }
  function itemsText(list) {
    var rows = list.filter(function (it) { return it.n; });
    if (!rows.length) return '';
    return '<div class="itxt">' + rows.map(function (it) {
      var lv = LV[it.level] || LV['資料不足'];
      return '<div class="itxt-r"><div class="itxt-h"><b>' + esc(it.code + ' ' + it.title) + '</b><span class="' + lv.c + '">平均 ' + it.mean + (it.n > 1 ? '（' + it.min + '–' + it.max + '）' : '') + '・' + it.n + ' 筆・' + esc(it.level) + '</span></div>' +
        (it.desc ? '<p class="itxt-d">約 ' + Math.min(5, Math.max(1, Math.round(it.mean))) + ' 分：' + esc(it.desc) + '</p>' : '') + notesList(it.notes) + '</div>';
    }).join('') + '</div>';
  }
  // 每班病人數（goal＝目標 PPH × 每班時數，畫成虛線）
  function patients(list, goal) {
    var pts = list.filter(function (p) { return p.n !== null && p.n !== undefined; });
    if (!pts.length) return '<p class="empty">還沒有病人數。</p>';
    var nw = narrow(), W = nw ? 360 : 520, Hh = 230, L = 30, Rm = goal ? (nw ? 52 : 64) : 10, T = 18, B = 30, max = Math.max(5, goal || 0, Math.max.apply(null, pts.map(function (p) { return p.n; })));
    var top = Math.ceil(max / 5) * 5, band = (W - L - Rm) / pts.length, bw = Math.min(24, band * 0.6);
    var y = function (v) { return T + (top - v) * (Hh - T - B) / top; };
    var s = svgOpen(W, Hh, '每班病人數');
    for (var v = 0; v <= top; v += top / 5) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/>' + svgText(L - 6, y(v) + 4, v, 'end', 'ax');
    var mx = Math.max.apply(null, pts.map(function (p) { return p.n; })), every = nw ? Math.ceil(pts.length / 6) : (pts.length <= 12 ? 1 : Math.ceil(pts.length / 12));
    pts.forEach(function (p, i) {
      var cx = L + band * i + band / 2, h0 = Math.max(0, (Hh - B) - y(p.n)), r = Math.min(4, h0);
      var path = 'M' + (cx - bw / 2) + ',' + (Hh - B) + ' V' + (y(p.n) + r) + ' Q' + (cx - bw / 2) + ',' + y(p.n) + ' ' + (cx - bw / 2 + r) + ',' + y(p.n) + ' H' + (cx + bw / 2 - r) + ' Q' + (cx + bw / 2) + ',' + y(p.n) + ' ' + (cx + bw / 2) + ',' + (y(p.n) + r) + ' V' + (Hh - B) + ' Z';
      s += '<g class="pt" tabindex="0" data-tip="' + esc(ED.md(p.date) + ' ' + p.code + '：' + p.n + ' 位病人' + (p.src === '補登' ? '（助理補登）' : '')) + '"><rect x="' + (cx - band / 2) + '" y="' + T + '" width="' + band + '" height="' + (Hh - B - T) + '" class="hit"/><path d="' + path + '" class="bar"/></g>';
      if (p.n === mx) s += svgText(cx, y(p.n) - 6, p.n, 'middle', 'val');
      if (i % every === 0 || i === pts.length - 1) s += svgText(cx, Hh - 12, ED.md(p.date), 'middle', 'ax');
    });
    if (goal) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(goal) + '" y2="' + y(goal) + '" class="ref goal"/>' + svgText(W - Rm + 6, y(goal) + 4, '目標 ' + Math.round(goal * 10) / 10, 'start', 'refl');
    return s + '</svg>';
  }
  // Procedure EPA：每一項 procedure 一列（和三題的 1–5 分分開，不平均、不混算）
  var EPA_DEF = [['2a', '教師在旁逐步共同操作'], ['2b', '教師在旁必要時協助'], ['3a', '教師事後重點確認'], ['3b', '必要時知會教師確認'], ['4', '獨立執行']];
  function epaChip(lv, tip) { return '<b class="epa e' + esc(lv) + '"' + (tip ? ' data-tip="' + esc(tip) + '" tabindex="0"' : '') + '>' + esc(lv) + '</b>'; }
  function procs(list, epa) {
    var E = epa || EPA_DEF, d = {}; E.forEach(function (x) { d[x[0]] = x[1]; });
    var h = '<p class="small muted">選填，只有主治有勾的班才有紀錄；等級是「這一項」的信任程度，和三題的 1–5 分分開看。</p>';
    if (!list || !list.length) return h + '<p class="empty">還沒有 procedure 紀錄。</p>';
    h += '<div class="scroll"><table class="ptab"><thead><tr><th>Procedure</th><th class="n">次數</th><th>最近</th><th>最高</th><th class="n">主治人數</th><th>歷次（舊 → 新）</th></tr></thead><tbody>' + list.map(function (x) {
      var withNote = x.list.filter(function (l) { return l.note; }).reverse();
      return '<tr><td class="nm">' + esc(x.name) + '</td><td class="n">' + x.n + '</td><td>' + epaChip(x.last) + '</td><td>' + epaChip(x.best) + '</td><td class="n">' + x.raters + '</td><td class="hist">' +
        x.list.map(function (l) { return epaChip(l.level, ED.md(l.date) + ' ' + l.code + (l.att ? '・' + l.att : '') + '：' + l.level + ' ' + (d[l.level] || '') + (l.note ? '；建議：' + l.note : '')); }).join('') +
        (withNote.length ? notesList(withNote.map(function (l) { return { date: l.date, code: l.code, att: l.att, text: l.level + '　' + l.note, ts: l.ts }; })) : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return h + '<p class="epa-legend small">' + E.map(function (x) { return epaChip(x[0]) + esc(x[1]); }).join('　') + '</p>';
  }
  // 各題：之前的輪訓 → 這一次（空心點＝之前，實心點＝這次）
  function itemsDelta(H, cur) {
    var ms = H.months.map(function (m) { return m.month; }), curM = ms.indexOf(cur) >= 0 ? cur : ms[ms.length - 1];
    var prev = H.months.filter(function (m) { return m.month < curM; }), now0 = H.months.filter(function (m) { return m.month === curM; })[0];
    var mean = function (recs, code) {
      var n = 0, t = 0; recs.forEach(function (m) { m.items.forEach(function (it) { if (it.code === code && it.n) { n += it.n; t += it.mean * it.n; } }); });
      return n ? { mean: Math.round(t / n * 100) / 100, n: n } : null;
    };
    var rows = H.items.map(function (it) { return { code: it.code, title: it.title, p: mean(prev, it.code), c: mean(now0 ? [now0] : [], it.code) }; }).filter(function (r) { return r.p || r.c; });
    var lab = (prev.length ? prev.map(function (m) { return (+m.month.slice(5, 7)) + ' 月'; }).join('、') : '（沒有更早的）') + ' → ' + (+curM.slice(5, 7)) + ' 月';
    var h = '<p class="small muted">空心點＝之前的輪訓（' + esc(lab.split(' → ')[0]) + '），實心點＝' + esc(ED.monthLabel(curM)) + '；右邊是平均的變化。</p>';
    if (!rows.length) return h + '<p class="empty">還沒有可以比較的題目。</p>';
    var nw = narrow(), W = nw ? 360 : 1000, rowH = nw ? 50 : 30, L = nw ? 14 : 230, Rm = nw ? 14 : 190, T = nw ? 16 : 24, Hh = T + rows.length * rowH + 6;
    var x = function (v) { return L + (v - 1) * (W - L - Rm) / 4; };
    var s = svgOpen(W, Hh, '各題前後比較');
    for (var v = 1; v <= 5; v++) s += (nw ? '' : '<line x1="' + x(v) + '" x2="' + x(v) + '" y1="' + (T - 6) + '" y2="' + (Hh - 6) + '" class="grid"/>') + svgText(x(v), T - (nw ? 4 : 10), v, 'middle', 'ax');
    rows.forEach(function (r, i) {
      var y0 = T + i * rowH, cy = nw ? y0 + 33 : y0 + rowH / 2, d = r.p && r.c ? Math.round((r.c.mean - r.p.mean) * 10) / 10 : null;
      var txt = r.p && r.c ? r.p.mean + ' → ' + r.c.mean + (d >= 0.3 ? ' ▲' : d <= -0.3 ? ' ▼' : '') : r.c ? '這次 ' + r.c.mean + '（之前沒評過）' : '之前 ' + r.p.mean + '（這次還沒評）';
      var title = r.code + ' ' + (r.title.length > (nw ? 13 : 15) ? r.title.slice(0, nw ? 13 : 15) + '…' : r.title);
      if (nw) { s += svgText(L - 4, y0 + 15, title, 'start', 'lab') + svgText(W - Rm + 4, y0 + 15, txt, 'end', 'lab'); s += '<line x1="' + x(1) + '" x2="' + x(5) + '" y1="' + cy + '" y2="' + cy + '" class="grid"/>'; }
      else s += svgText(8, cy + 4, title, 'start', 'lab') + svgText(W - Rm + 26, cy + 4, txt, 'start', 'lab');
      var tip = r.code + ' ' + r.title + '：' + (r.p ? '之前平均 ' + r.p.mean + '（' + r.p.n + ' 筆）' : '之前沒評過') + '；' + (r.c ? '這次平均 ' + r.c.mean + '（' + r.c.n + ' 筆）' : '這次還沒評');
      s += '<g class="pt dl' + (d >= 0.3 ? ' up' : d <= -0.3 ? ' down' : '') + '" tabindex="0" data-tip="' + esc(tip) + '"><rect x="0" y="' + y0 + '" width="' + W + '" height="' + rowH + '" class="hit"/>' +
        (r.p && r.c && Math.abs(r.c.mean - r.p.mean) > 0.05 ? '<line x1="' + x(r.p.mean) + '" x2="' + x(r.c.mean) + '" y1="' + cy + '" y2="' + cy + '" class="rng"/>' : '') +
        (r.p ? '<circle cx="' + x(r.p.mean) + '" cy="' + cy + '" r="6" class="dot hollow"/>' : '') + (r.c ? '<circle cx="' + x(r.c.mean) + '" cy="' + cy + '" r="6" class="dot"/>' : '') + '</g>';
    });
    return h + s + '</svg>';
  }
  function procLine(list, epa) {
    if (!list || !list.length) return '';
    var d = {}; (epa || EPA_DEF).forEach(function (x) { d[x[0]] = x[1]; });
    return '<p class="fb-proc"><span>Procedure</span>' + list.map(function (p) { return esc(p.name) + ' ' + epaChip(p.level) + '<small>' + esc(d[p.level] || '') + '</small>' + (p.note ? '<br><small class="fb-pn">建議：' + esc(p.note) + '</small>' : ''); }).join('<br>') + '</p>';
  }
  function textsHtml(texts, admin, epa) {
    return texts.map(function (t) {
      return '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(t.date)) + ' ' + esc(t.code) + '</b><span>' + esc(t.att) + '</span>' + (t.ts ? '<span class="fb-ts">送出 ' + esc(ts(t.ts)) + (t.mt ? '・修改 ' + esc(ts(t.mt)) : '') + '</span>' : '') + '</div>' +
        (t.notes || []).map(function (n) { return '<div class="fb-note"><span>' + esc(n.title) + (n.s ? ' ' + n.s + ' 分' : '') + '・建議</span>' + esc(n.text) + '</div>'; }).join('') + procLine(t.procs, epa) +
        '<div class="fb-tx">' + (t.good ? '<p><span>做得好</span>' + esc(t.good) + '</p>' : '') + (t.better ? '<p><span>下次可以更好</span>' + esc(t.better) + '</p>' : '') + '</div>' +
        (admin && (t.flag || t.pdNote) ? '<p class="small warn" style="margin:8px 0 0"><b>🔒 ' + (t.flag ? '需要關注 ' : '') + '</b>' + esc(t.pdNote) + '</p>' : '') + '</article>';
    }).join('');
  }
  // 全部輪訓的各題：所有月份合起來的平均＋那個分數的描述＋全部的建議
  function histItemsText(H) {
    var rows = (H.items || []).map(function (it) {
      var n = 0, t = 0; H.months.forEach(function (m) { m.items.forEach(function (x) { if (x.code === it.code && x.n) { n += x.n; t += x.mean * x.n; } }); });
      return { it: it, n: n, mean: n ? Math.round(t / n * 100) / 100 : null };
    }).filter(function (r) { return r.n || (r.it.notes || []).length; });
    if (!rows.length) return '';
    return '<div class="itxt">' + rows.map(function (r) {
      var k = r.mean ? Math.min(5, Math.max(1, Math.round(r.mean))) : 0, d = k && r.it.levels ? r.it.levels[k - 1] : '';
      return '<div class="itxt-r"><div class="itxt-h"><b>' + esc(r.it.code + ' ' + r.it.title) + '</b><span>' + (r.n ? '全部輪訓平均 ' + r.mean + '・' + r.n + ' 筆' : '還沒評') + '</span></div>' +
        (d ? '<p class="itxt-d">約 ' + k + ' 分：' + esc(d) + '</p>' : '') + notesList(r.it.notes, true) + '</div>';
    }).join('') + '</div>';
  }
  // 全部輪訓：每次輪訓的摘要、必問題跨月份趨勢、各題前後比較、procedure、依月份的回饋
  function history(H, cur, R, opts) {
    opts = opts || {};
    var total = H.months.reduce(function (t, m) { return t + m.evals; }, 0);
    var h = '<div class="card an"><p>' + esc(H.name) + ' 來急診 ' + H.months.length + ' 個月（' + H.months.map(function (m) { return esc(ED.monthLabel(m.month)); }).join('、') + '），共 ' + total + ' 份評量。下面把每次輪訓放在一起看。</p></div>';
    h += '<div class="scroll"><table class="ad-tb rot"><thead><tr><th>月份</th><th class="n">評量</th><th class="n">必問題平均</th><th class="n">最後一筆</th><th class="n">平均病人數</th><th class="n">PPH</th><th class="n">需要加強</th><th class="n">表現不錯</th><th class="n">Procedure</th></tr></thead><tbody>' +
      H.months.map(function (m) {
        var d = function (v) { return v === null || v === undefined ? '—' : v; };
        return '<tr' + (m.month === cur ? ' class="cur"' : '') + '><td class="nm">' + esc(ED.monthLabel(m.month)) + (m.month === cur ? ' <small>（這次）</small>' : '') + '</td><td class="n">' + m.evals + '</td><td class="n">' + d(m.e0) + '</td><td class="n">' + d(m.e0last) +
          '</td><td class="n">' + d(m.patAvg) + '</td><td class="n">' + d(m.pph) + '</td><td class="n' + (m.need ? ' warn' : '') + '">' + m.need + '</td><td class="n">' + m.good + '</td><td class="n">' + (m.procN || 0) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    h += '<div class="charts"><section class="chart full"><h3>下一班的監督程度（必問題，跨月份）</h3>' + e0(H.series) + '</section>';
    h += '<section class="chart full"><h3>各題：之前 → 這次</h3>' + itemsDelta(H, cur) + histItemsText(H) + '</section>';
    h += '<section class="chart full"><h3>Procedure EPA（全部輪訓）</h3>' + procs(H.procs, R && R.epa) + '</section></div>';
    h += '<h3>文字回饋（依月份）</h3>';
    var byM = {}; H.texts.forEach(function (t) { (byM[t.month] = byM[t.month] || []).push(t); });
    h += Object.keys(byM).sort().reverse().map(function (m) {
      return '<details class="hmonth"' + (m === cur || !byM[cur] && m === Object.keys(byM).sort().reverse()[0] ? ' open' : '') + '><summary>' + esc(ED.monthLabel(m)) + '（' + byM[m].length + ' 份）</summary>' + textsHtml(byM[m], opts.admin, R && R.epa) + '</details>';
    }).join('') || '<p class="empty">還沒有文字回饋。</p>';
    return h;
  }
  function list(title, cls, arr) { return arr.length ? '<p class="an-h' + (cls ? ' ' + cls : '') + '">' + title + '</p><ul>' + arr.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : ''; }
  function line(title, arr) { return arr.length ? '<p class="an-h">' + title + '</p><p class="small">' + arr.map(esc).join('、') + '</p>' : ''; }
  // 判讀＋三張圖＋文字回饋
  //   A：analyzePgy_ 的結果；R：{ hours, target }；opts.admin：管理頁；opts.texts：要不要列文字回饋（PGY 頁另外列完整回饋）
  function analysis(A, R, opts) {
    opts = opts || {};
    var h = '<div class="card an">' + A.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
    h += list('需要加強 ▼', 'need', A.need) + list('表現不錯 ▲', 'good', A.good) + line('符合預期', A.ok) + line('還需要觀察（不到 2 筆）', A.thin) + line('這個月還沒評到', A.notYet) + line('常被跳過（不容易觀察）', A.hard);
    if (!opts.admin) h += '<p class="small muted" style="margin-top:10px">每題至少 2 筆才下結論；判讀只用於回饋，不用來判定是否通過。</p>';
    h += '</div><div class="charts">';
    h += '<section class="chart"><h3>下一班的監督程度（必問題）</h3>' + e0(A.series) + '</section>';
    var LD = A.load || {}, goal = R.target ? R.target * R.hours : null;
    h += '<section class="chart"><h3>每班病人數</h3><p class="small muted">' + (LD.avg !== null && LD.avg !== undefined ? '平均 ' + LD.avg + ' 人／班、PPH ' + LD.pph : '還沒有病人數') +
      (R.target ? '（目標 PPH ' + R.target + '＝每班 ' + Math.round(goal * 10) / 10 + ' 人）' : '') + (LD.missing ? '；' + LD.missing + ' 班病人數待補' : '') + '</p>' + patients(A.patients, goal) + '</section>';
    h += '<section class="chart full"><h3>各題表現</h3><p class="small muted">點＝平均，橫線＝最低到最高，' + (narrow() ? '上面' : '右邊') + '是筆數與判讀。下面附上平均分數對應的文字，以及主治寫的建議。</p>' +
      items(A.items.filter(function (it) { return it.n || it.rotate || it.fixed; })) + itemsText(A.items) + '</section>';
    h += '<section class="chart full"><h3>Procedure EPA</h3>' + procs(A.procs, R.epa) + '</section></div>';
    if (opts.texts !== false) h += '<h3>文字回饋</h3>' + (A.texts.length ? textsHtml(A.texts, opts.admin, R.epa) : '<p class="empty">還沒有文字回饋。</p>');
    return h;
  }
  // 滑過／點到圖上的點顯示說明（沒有 #tip 就建一個）
  function bindTips(pane) {
    var tip = document.getElementById('tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.appendChild(tip); }
    if (!pane) return;
    var show = function (el, x, y) { tip.textContent = el.getAttribute('data-tip'); tip.hidden = false; tip.style.left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, x + 12)) + 'px'; tip.style.top = (y + 14) + 'px'; };
    pane.onpointermove = function (e) { var el = e.target.closest ? e.target.closest('[data-tip]') : null; if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; };
    pane.onpointerleave = function () { tip.hidden = true; };
    pane.onfocusin = function (e) { var el = e.target.closest ? e.target.closest('[data-tip]') : null; if (!el) return; var r = el.getBoundingClientRect(); show(el, r.left, r.bottom); };
    pane.onfocusout = function () { tip.hidden = true; };
  }
  return { LV: LV, e0: e0, items: items, patients: patients, analysis: analysis, history: history, procs: procs, epaChip: epaChip, procLine: procLine, bindTips: bindTips };
})();
