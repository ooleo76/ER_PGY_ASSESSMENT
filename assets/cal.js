/* Cal — 個人班表的月曆版面與「存成圖片」（主治、PGY 的個人頁共用）
 *   Cal.grid(month, cells, opts) → HTML
 *   Cal.image(month, cells, opts) → canvas（白底、1080 寬，手機看、傳 LINE 都清楚）
 *   Cal.preview(canvas, fileName) → 預覽圖片＋儲存／分享
 * cells：{ 'YYYY-MM-DD': [ { code, dim, lines: [ { t: 名字, s: 小字, cls: 's-done…'（評量狀態）或 rank: 'r-pgy…'（職級顏色）, tip, href } ] } ] } */
var Cal = (function () {
  'use strict';
  var esc = ED.esc, WD = '日一二三四五六';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function info(month) {
    var y = +month.slice(0, 4), m = +month.slice(5, 7);
    return { y: y, m: m, days: new Date(y, m, 0).getDate(), first: new Date(y, m - 1, 1).getDay() };
  }
  var SYM = { 's-done': '✓', 's-late': '✓', 's-wait': '…', 's-miss': '✗' };

  function grid(month, cells, opts) {
    opts = opts || {};
    var M = info(month), h = '<div class="pcal' + (opts.big ? ' big' : '') + '"><div class="pc-h">' + WD.split('').map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="pc-g">';
    for (var i = 0; i < M.first; i++) h += '<div class="pc-c empty" aria-hidden="true"></div>';
    for (var d = 1; d <= M.days; d++) {
      var iso = month + '-' + pad(d), w = new Date(M.y, M.m - 1, d).getDay(), bl = cells[iso] || [];
      h += '<div class="pc-c' + (w === 0 || w === 6 ? ' we' : '') + (iso === opts.today ? ' today' : '') + (bl.length ? '' : ' off') + '"><div class="pc-top"><b class="pc-d">' + d + '</b>' +
        bl.map(function (b) { return '<code class="' + (b.dim ? 'dim' : '') + '">' + esc(b.code) + '</code>'; }).join('') + '</div>' +
        bl.filter(function (b) { return b.lines.length; }).map(function (b) {
          return '<div class="pc-sh">' + (bl.length > 1 ? '<small class="pc-k">' + esc(b.code) + '</small>' : '') + b.lines.map(function (l) {
            var inner = esc(l.t) + (l.s ? '<small>' + esc(l.s) + '</small>' : '') + (SYM[l.cls] ? '<i aria-hidden="true">' + SYM[l.cls] + '</i>' : '');
            var at = ' class="pc-n ' + (l.rank ? 'rk ' + l.rank : (l.cls || '')) + '"' + (l.tip ? ' title="' + esc(l.tip) + '" aria-label="' + esc(l.t + '：' + l.tip) + '"' : '');
            return l.href ? '<a' + at + ' href="' + esc(l.href) + '">' + inner + '</a>' : '<span' + at + '>' + inner + '</span>';
          }).join('') + '</div>';
        }).join('') + '</div>';
    }
    var tail = (M.first + M.days) % 7;
    if (tail) for (var j = tail; j < 7; j++) h += '<div class="pc-c empty" aria-hidden="true"></div>';
    h += '</div></div>';
    if (opts.legend) h += '<div class="pc-legend small">' + opts.legend.map(function (x) { return '<span><i class="pc-sw ' + x[0] + '"></i>' + esc(x[1]) + '</span>'; }).join('') + '</div>';
    return h;
  }

  /* ---------- 存成圖片：直接用 canvas 畫（不靠截圖套件），字體用系統的中文字型 ---------- */
  var FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif';
  var COL = { ink: '#1F2D2A', muted: '#6B807A', rule: '#D9E4E1', card: '#F4F8F7', we: '#E9F1EF', teal: '#157A6E', amber: '#A66300', brick: '#C8553D', head: '#1F2D2A' };
  var DOT = { 's-done': COL.teal, 's-late': COL.amber, 's-wait': '#7FB7AE', 's-miss': COL.brick, 's-na': '#B5C3BF' };
  // 職級顏色（底色、字色）：PGY 綠、急診住院醫師 藍、外訓住院醫師 紫、牙科 Intern 橘、UGY 灰
  var RK = { 'r-pgy': ['#DDF0DF', '#1E6B2B'], 'r-er': ['#DCE8F8', '#1B4F96'], 'r-ext': ['#ECE5F7', '#5B3F92'], 'r-dent': ['#FBE8D3', '#8F4C00'], 'r-ugy': ['#E7ECEA', '#4D5B57'] };
  function image(month, cells, opts) {
    opts = opts || {};
    var M = info(month), W = 1080, PAD = 28, GAP = 8, cw = (W - PAD * 2 - GAP * 6) / 7, LH = 34, rows = Math.ceil((M.first + M.days) / 7), CF = 24;
    var c = document.createElement('canvas'), x = c.getContext('2d');
    var f = function (size, bold) { return (bold ? '700 ' : '400 ') + size + 'px ' + FONT; };
    // 先量每格需要幾行，決定每一週的高度
    x.font = f(24);
    var fit = function (t, max) { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
    var lay = {}, rowH = [];
    for (var r = 0; r < rows; r++) rowH.push(118);
    for (var d = 1; d <= M.days; d++) {
      var iso = month + '-' + pad(d), bl = cells[iso] || [], n = 0;
      bl.forEach(function (b) { if (b.lines.length) n += b.lines.length + (bl.length > 1 ? 1 : 0); });
      x.font = f(26, true); var codes = 0, cx0 = 10 + x.measureText(String(d)).width + 10;
      x.font = f(CF, true);
      bl.forEach(function (b) { var wv = x.measureText(b.code).width + 14; if (cx0 + wv > cw - 6) { codes++; cx0 = 8; } cx0 += wv + 4; });
      lay[d] = { lines: n, codeRows: codes };
      var hh = 54 + codes * 34 + n * LH + 12, ri = Math.floor((M.first + d - 1) / 7);
      rowH[ri] = Math.max(rowH[ri], hh);
    }
    var top = 150, H = top + 40 + rowH.reduce(function (t, v) { return t + v + GAP; }, 0) + 70;
    c.width = W; c.height = H;
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
    x.textBaseline = 'alphabetic';
    x.fillStyle = COL.head; x.font = f(40, true); x.fillText(fit(opts.title || '', W - PAD * 2), PAD, 64);
    x.fillStyle = COL.muted; x.font = f(24); x.fillText(fit(opts.sub || '', W - PAD * 2), PAD, 104);
    x.font = f(22, true); x.textAlign = 'center';
    for (var k = 0; k < 7; k++) { x.fillStyle = k === 0 || k === 6 ? COL.teal : COL.muted; x.fillText(WD.charAt(k), PAD + k * (cw + GAP) + cw / 2, top + 26); }
    x.textAlign = 'left';
    var y0 = top + 40, rr = function (px, py, w, h, rad) { x.beginPath(); x.moveTo(px + rad, py); x.arcTo(px + w, py, px + w, py + h, rad); x.arcTo(px + w, py + h, px, py + h, rad); x.arcTo(px, py + h, px, py, rad); x.arcTo(px, py, px + w, py, rad); x.closePath(); };
    for (var ri2 = 0; ri2 < rows; ri2++) {
      for (var col = 0; col < 7; col++) {
        var dd = ri2 * 7 + col - M.first + 1, px = PAD + col * (cw + GAP);
        if (dd < 1 || dd > M.days) continue;
        var iso2 = month + '-' + pad(dd), bl2 = cells[iso2] || [];
        rr(px, y0, cw, rowH[ri2], 12); x.fillStyle = col === 0 || col === 6 ? COL.we : COL.card; x.fill();
        if (iso2 === opts.today) { x.lineWidth = 3; x.strokeStyle = COL.teal; x.stroke(); }
        x.fillStyle = bl2.length ? COL.ink : COL.muted; x.font = f(26, true); x.fillText(String(dd), px + 10, y0 + 34);
        // 班別代號（和上面量的位置一樣）
        var cx = px + 10 + x.measureText(String(dd)).width + 10, cy = y0 + 9;
        x.font = f(CF, true);
        bl2.forEach(function (b) {
          var tw = x.measureText(b.code).width + 14;
          if (cx + tw > px + cw - 6) { cx = px + 8; cy += 34; }
          rr(cx, cy, tw, 32, 6); x.fillStyle = '#FFFFFF'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = b.dim ? '#B5C3BF' : '#9FB3AE'; if (b.dim) x.setLineDash([4, 3]); x.stroke(); x.setLineDash([]);
          x.fillStyle = b.dim ? COL.muted : COL.ink; x.fillText(b.code, cx + 7, cy + 24);
          cx += tw + 4;
        });
        var ly = y0 + 54 + lay[dd].codeRows * 34 + 24;
        bl2.forEach(function (b) {
          if (!b.lines.length) return;
          if (bl2.length > 1) { x.font = f(18); x.fillStyle = COL.muted; x.fillText(b.code, px + 10, ly); ly += LH; }
          b.lines.forEach(function (l) {
            var dot = DOT[l.cls], lx = px + 10, rk = RK[l.rank];
            if (rk) {   // 職級：整個名字放在有顏色的小方塊裡
              x.font = f(23, true);
              var nm = fit(l.t, cw - 28), nw0 = x.measureText(nm).width;   // 顏色已經表示職級，圖上只放名字
              rr(lx - 3, ly - 24, Math.min(cw - 14, nw0 + 12), 31, 7); x.fillStyle = rk[0]; x.fill();
              x.fillStyle = rk[1]; x.fillText(nm, lx + 3, ly - 1);
              ly += LH; return;
            }
            if (dot) { x.beginPath(); x.arc(lx + 6, ly - 8, 6, 0, Math.PI * 2); x.fillStyle = dot; x.fill(); lx += 18; }
            x.font = f(24, l.cls !== 's-oth'); x.fillStyle = l.cls === 's-oth' || l.cls === 's-na' ? COL.muted : COL.ink;
            var name = fit(l.t, px + cw - 8 - lx);
            x.fillText(name, lx, ly);
            if (l.s) { var nw = x.measureText(name).width; x.font = f(17); x.fillStyle = COL.muted; if (lx + nw + 4 + x.measureText(l.s).width < px + cw - 6) x.fillText(l.s, lx + nw + 4, ly); }
            ly += LH;
          });
        });
      }
      y0 += rowH[ri2] + GAP;
    }
    // 圖例＋產生時間
    var lx2 = PAD, ly2 = H - 34;
    x.font = f(20);
    (opts.legend || []).forEach(function (g) {
      var dot2 = DOT[g[0]], rk2 = RK[g[0]];
      if (dot2) { x.beginPath(); x.arc(lx2 + 7, ly2 - 7, 7, 0, Math.PI * 2); x.fillStyle = dot2; x.fill(); lx2 += 20; }
      if (rk2) { rr(lx2, ly2 - 17, 18, 18, 4); x.fillStyle = rk2[0]; x.fill(); x.lineWidth = 2; x.strokeStyle = rk2[1]; x.stroke(); lx2 += 26; }
      x.fillStyle = COL.muted; x.fillText(g[1], lx2, ly2); lx2 += x.measureText(g[1]).width + 22;
    });
    x.textAlign = 'right'; x.fillStyle = COL.muted; x.fillText(opts.foot || '', W - PAD, ly2); x.textAlign = 'left';
    return c;
  }
  // 預覽＋儲存：手機用分享（可存到相簿、傳 LINE），電腦直接下載；長按圖片也可以存
  function preview(canvas, name) {
    var url = canvas.toDataURL('image/png'), el = document.createElement('div');
    el.className = 'imgprev'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="ip-in"><div class="ip-h"><b>班表圖片</b><button type="button" class="btn ghost sm" data-x="close">關閉</button></div>' +
      '<img src="' + url + '" alt="' + esc(name) + '"><p class="small muted">手機可以長按圖片存到相簿；或按下面的按鈕。</p>' +
      '<div class="row"><button type="button" class="btn" data-x="save">' + (touch() ? '分享／儲存圖片' : '下載圖片') + '</button></div></div>';
    el.onclick = function (e) {
      var t = e.target.closest ? e.target.closest('[data-x]') : null;
      if (e.target === el || (t && t.getAttribute('data-x') === 'close')) { el.remove(); return; }
      if (t && t.getAttribute('data-x') === 'save') save(canvas, name);
    };
    document.body.appendChild(el);
  }
  function touch() { try { return window.matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } }
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function save(canvas, name) {
    canvas.toBlob(function (blob) {
      if (!blob) { ED.toast('這個瀏覽器不能產生圖片'); return; }
      var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
      if (touch() && file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: name }).then(null, function (e) { if (!e || e.name !== 'AbortError') download(blob, name); });
      } else download(blob, name);
    }, 'image/png');
  }
  return { grid: grid, image: image, preview: preview, save: save };
})();
