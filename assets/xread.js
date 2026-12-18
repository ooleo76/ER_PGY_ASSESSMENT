/* XRead — 在瀏覽器把 xlsx 班表讀成 EDCore 的格式（管理頁上傳用；測試時 Node 也用同一份）
 * XRead.read(XLSX, arrayBuffer, kindPref) → { items:[{kind:'VS'|'R'|'UGY', parsed}], roster:[], ugy:[{month, sheet, parsed}], month:'YYYY-MM'|'' }
 */
var XRead = (function () {
  'use strict';
  var EDC = typeof EDCore !== 'undefined' ? EDCore : (typeof require === 'function' ? require('./core.js') : null);
  function rowsOf(XLSX, ws) {
    if (!ws || !ws['!ref']) return [];
    var rg = XLSX.utils.decode_range(ws['!ref']), rows = [];
    for (var r = 0; r <= rg.e.r; r++) {
      var row = [];
      for (var c = 0; c <= rg.e.c; c++) { var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })]; row.push(cell ? cell.v : null); }
      rows.push(row);
    }
    return rows;
  }
  function kindOf(p, sheetName, kindPref, have) {
    var text = (p.title || '') + ' ' + sheetName;
    if (kindPref === 'UGY' || /UGY|實習|見習|intern|clerk/i.test(text)) return 'UGY';
    if (/主治/.test(text) || /^VS\b/i.test(sheetName)) return 'VS';
    if (/住院/.test(text) || /^R\b/i.test(sheetName)) return 'R';
    return have.VS ? 'R' : 'VS';
  }
  // UGY 試算表下載的 xlsx 一個月一張（「115年12月」）：每個月都收，讓管理者選要上傳哪幾個月
  function monthOf(n, p) {
    var m = /^(\d{2,3})年(\d{1,2})月$/.exec(String(n).trim());
    if (m) return (+m[1] + 1911) + '-' + ('0' + m[2]).slice(-2);
    return p.year ? p.year + '-' + ('0' + p.month).slice(-2) : '';
  }
  function read(XLSX, buf, kindPref) {
    var wb = XLSX.read(buf, { type: 'array', cellDates: true }), items = [], roster = [], have = {}, ugy = [];
    wb.SheetNames.forEach(function (n) {
      var rows = rowsOf(XLSX, wb.Sheets[n]);
      var r = EDC.parseRoster(rows); if (r.length) { roster = roster.concat(r); return; }
      var p = EDC.parseAny(rows, n);
      if (!p || !p.people.some(function (x) { return x.shifts.length; })) return;
      p.people = p.people.filter(function (x) { return x.shifts.length; });
      delete p.skippedHeaders;
      var kind = kindOf(p, n, kindPref, have);
      if (kind === 'UGY') { var mo = monthOf(n, p); if (mo && !ugy.some(function (u) { return u.month === mo; })) ugy.push({ month: mo, sheet: n, parsed: p }); }
      if (have[kind]) return;                 // 同一類型只取第一張
      have[kind] = 1;
      items.push({ kind: kind, parsed: p });
    });
    var ym = items.filter(function (it) { return it.parsed.year; })[0];
    ugy.sort(function (a, b) { return a.month < b.month ? -1 : 1; });
    return { items: items, roster: roster, ugy: ugy, month: ym ? ym.parsed.year + '-' + ('0' + ym.parsed.month).slice(-2) : '' };
  }
  return { read: read, rowsOf: rowsOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = XRead;
