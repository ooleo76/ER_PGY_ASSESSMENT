/* ==========================================================================
 * EDCore — 急診班表配對引擎（查詢工具與 Google Apps Script 共用同一份）
 * 規則：同一天、同一個班別代號 → 主治帶該受訓者。
 * 輸入：工作表的二維陣列（rows[0] = 第 1 列，rows[r][0] = A 欄），
 *       Google 試算表 getDataRange().getValues() 與 SheetJS 讀出的格式相同。
 * ========================================================================== */
var EDCore = (function () {
  'use strict';

  var WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

  // ---------- 代號正規化：全形→半形、各式撇號→' 、去空白 ----------
  function toHalfWidth(s) {
    return s.replace(/[！-～]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).replace(/　/g, ' ');
  }
  function normCode(v) {
    if (v === null || v === undefined) return '';
    var s = String(v);
    if (s.normalize) { try { s = s.normalize('NFKC'); } catch (e) { /* 舊環境 */ } }
    s = toHalfWidth(s);
    return s.replace(/[‘’′´`]/g, "'").replace(/\s+/g, '');
  }
  // UGY 範本用的簡寫 → 主治班表的代號：OD→○D、ON→○N、d→d'、d2→d'2、e2→e'2、n→n'
  function aliasCode(c) {
    var m = /^[Oo0○]([DENABdenab])(\d?)$/.exec(c);
    if (m) return '○' + m[1].toUpperCase() + m[2];
    var n = /^([den])(\d?)$/.exec(c);
    if (n) return n[1] + "'" + n[2];
    return c;
  }
  function normName(v) {
    return (v === null || v === undefined) ? '' : String(v).replace(/[\s　]+/g, '');
  }

  // ---------- 代號分類（取自本部班表範本的統計列，可由設定覆寫） ----------
  // 不是臨床班（假別、行政、會議…）：一律不配對
  var NON_CLINICAL = ['出', '長', '師', '課', '會', '公', 'S', "s'", 'H', '婚', '喪', '事', '休', '假', '病', '產', '補', '特'];
  // 整天教學：預設不算臨床配對，可切換
  var TEACHING = ['T', "t'"];

  var PERIOD = {};
  function setPeriod(list, p) { list.forEach(function (c) { PERIOD[c] = p; }); }
  setPeriod(['公', 'S', "s'", 'T', 'D', "d'", '○D', 'D#', '◇D', 'D*', 'δ', '!D1', '!D2', '!D3', '!A', 'D2', "d'2",
    'A', "a'", '○A', "◇d'", 'P', 'J', 'A*', "a'*", '柳A', "柳a'", '柳D', '柳!A', '柳P', '柳δ', '柳!D',
    '佳A', '佳D', '佳P', "佳a'", '郭D', '旗A'], '白班');
  setPeriod(['E', "e'", '○E', 'E#', '◇E', 'E*', '!E', 'E2', "e'2", "◇e'", 'C', 'K', 'Q', '柳C', '柳Q', '柳E',
    "柳q'", '柳ε', '佳E', '佳Q', '佳C', '佳K', '郭E', '旗C'], '小夜');
  setPeriod(['N', "n'", '○N', 'N*', '!N', '!B', 'B', "b'", '○B', 'B*', "b'*", '柳B', "柳b'", '柳β',
    '佳B', "佳b'", '郭N', '旗B', 'RN', "Rn'"], '大夜');

  var KIND = {};
  function setKind(list, k) { list.forEach(function (c) { KIND[c] = k; }); }
  setKind(['D', "d'", 'E', "e'", 'N', "n'", 'A', "a'", 'B', "b'"], '帶R班');
  setKind(['○D', '○E', '○N', '○A', '○B'], '圈圈班');
  setKind(['δ', '!D1', '!D2', '!D3', '!E', '!N', '!A', '!B', '柳!A', '柳δ', '柳!D'], '觀察班');
  setKind(['D*', 'E*', 'N*', 'A*', "a'*", 'B*', "b'*", '柳Q'], '兒科班');
  setKind(['D#', 'E#', '◇D', '◇E', "◇d'", "◇e'", '柳ε'], '急門診班');
  setKind(['T', "t'"], '教學班');

  function periodOf(code) {
    if (PERIOD[code]) return PERIOD[code];
    var core = code.replace(/^[柳佳郭旗○◇!R]+/, '').replace(/[#*'\d]+$/g, '');
    var ch = core.charAt(0);
    if (/[DdAaPJδ]/.test(ch)) return '白班';
    if (/[EeCKQε]/.test(ch)) return '小夜';
    if (/[NnBbβ]/.test(ch)) return '大夜';
    return '';
  }
  function kindOf(code) {
    if (KIND[code]) return KIND[code];
    if (/^[柳佳]/.test(code)) return '分院班';
    if (/^[郭旗]/.test(code)) return '外院支援';
    return '';
  }
  function isNonClinical(code) { return NON_CLINICAL.indexOf(code) >= 0; }
  // 院外的班：柳營、佳里分院（柳、佳開頭）與外院支援（郭、旗開頭）。只放在個人班表，不配對、不列入帶教分析與無主治檢查
  function isOffsite(code) { return /^[柳佳郭旗]/.test(String(code || '')); }
  function isTeaching(code) { return TEACHING.indexOf(code) >= 0; }
  function isKnownCode(code) {
    return isNonClinical(code) || isTeaching(code) || !!PERIOD[code];
  }

  // ---------- 小工具 ----------
  function cell(rows, r, c) { var row = rows[r]; return row ? row[c] : undefined; }
  function asDay(v) {
    if (typeof v === 'number' && v >= 1 && v <= 31 && Math.floor(v) === v) return v;
    if (typeof v === 'string' && /^\s*\d{1,2}\s*$/.test(v)) { var n = +v; if (n >= 1 && n <= 31) return n; }
    return 0;
  }
  function isNameLike(h) {
    if (!h) return false;
    if (/^(星期|假期|日期|人事號|額外|extra|姓名|班別|類別|年級|備註|單位|科別|職稱|代號|時段|身分)$/i.test(h)) return false;
    return /^[㐀-鿿豈-﫿][㐀-鿿豈-﫿·・]{1,7}$/.test(h);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  function isoDate(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function weekdayOf(y, m, d) { return WEEKDAY[new Date(y, m - 1, d).getDay()]; }
  function parseYearMonth(text) {
    var t = normCode(text);
    var mt = /(\d{2,4})年(\d{1,2})月/.exec(t);
    if (!mt) return null;
    var y = +mt[1]; if (y < 1911) y += 1911;
    return { year: y, month: +mt[2] };
  }
  function splitCodes(v) {
    var s = normCode(v);
    if (!s) return [];
    return s.split(/[\/、,，+]/).filter(function (x) { return !!x; }).map(aliasCode);
  }

  // ---------- 解析：直式矩陣（本部範本：第 2 列人名、B 欄日期） ----------
  function findDateHeader(rows) {
    for (var r = 0; r < Math.min(rows.length, 20); r++) {
      var row = rows[r] || [];
      for (var c = 0; c < Math.min(row.length, 8); c++) {
        if (normName(row[c]) === '日期') return { r: r, c: c };
      }
    }
    return null;
  }

  function readLegendHours(rows, codeCol) {
    var hours = {};
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r] || [];
      for (var c = 0; c < row.length - 2; c++) {
        if (normName(row[c]) === '實' && normName(row[c + 1]) === '交' && normName(row[c + 2]) === '總') {
          for (var k = r + 1; k < rows.length; k++) {
            var code = normCode(cell(rows, k, codeCol));
            var real = cell(rows, k, c), ho = cell(rows, k, c + 1), tot = cell(rows, k, c + 2);
            if (code && typeof real === 'number') hours[code] = { real: real, handover: +ho || 0, total: +tot || real };
          }
          return hours;
        }
      }
    }
    return hours;
  }

  function parseMatrix(rows, sheetName) {
    var hd = findDateHeader(rows);
    if (!hd) return null;
    var title = '', ym = null;
    for (var r0 = 0; r0 < hd.r && !title; r0++) {
      (rows[r0] || []).some(function (v) { if (v && String(v).trim()) { title = String(v).trim(); return true; } return false; });
    }
    ym = parseYearMonth(title);
    for (var r1 = 0; r1 < hd.r && !ym; r1++) {   // 標題不在第一格時，往上面幾列找「○○年○○月」
      (rows[r1] || []).some(function (v) { var x = v ? parseYearMonth(v) : null; if (x) { ym = x; title = String(v).trim(); return true; } return false; });
    }
    var dayRows = [], pidRow = -1, tagRows = [];
    for (var r = hd.r + 1; r < rows.length; r++) {
      var dv = cell(rows, r, hd.c);
      var d = asDay(dv);
      if (d) { dayRows.push({ r: r, d: d }); continue; }
      if (dayRows.length) break;
      if (normName(dv) === '人事號') pidRow = r; else tagRows.push(r);
    }
    var head = rows[hd.r] || [];
    var people = [], skipped = [];
    for (var c = hd.c + 1; c < head.length; c++) {
      var h = normName(head[c]);
      if (!h) continue;
      if (isKnownCode(normCode(h))) {                // 代號：連續好幾個代號＝右側代號統計區，停；零星的統計欄（V、S…）略過
        var ahead = [], k;
        for (k = c + 1; k < head.length && ahead.length < 4; k++) { var hk = normName(head[k]); if (hk) ahead.push(hk); }
        if (ahead.length && ahead.filter(function (x) { return isKnownCode(normCode(x)); }).length >= Math.min(3, ahead.length)) break;
        skipped.push(h); continue;
      }
      if (!isNameLike(h)) { skipped.push(h); continue; }
      var pid = pidRow >= 0 ? cell(rows, pidRow, c) : '';
      var tag = '';
      tagRows.forEach(function (tr) {
        var t = normCode(cell(rows, tr, c));
        if (/PGY|UGY|實習|見習|clerk|intern|[A-Za-z一-鿿]R$/i.test(t)) tag = t;
      });
      var shifts = [];
      dayRows.forEach(function (x) {
        var raw = cell(rows, x.r, c);
        splitCodes(raw).forEach(function (code) { shifts.push({ d: x.d, code: code }); });
      });
      people.push({ name: h, pid: pid === null || pid === undefined ? '' : String(pid).trim(), tag: tag, col: c, shifts: shifts });
    }
    return {
      sheet: sheetName || '', layout: 'matrix', title: title,
      year: ym ? ym.year : 0, month: ym ? ym.month : 0,
      days: dayRows.map(function (x) { return x.d; }),
      people: people, skippedHeaders: skipped,
      hours: readLegendHours(rows, hd.c)
    };
  }

  // ---------- 解析：橫式矩陣（第一列為 1..31，人名在左側） ----------
  function parseTransposed(rows, sheetName) {
    for (var r = 0; r < Math.min(rows.length, 20); r++) {
      var row = rows[r] || [], cols = [];
      for (var c = 0; c < row.length; c++) { var d = asDay(row[c]); if (d) cols.push({ c: c, d: d }); }
      if (cols.length < 20 || cols[0].d !== 1) continue;
      var people = [];
      for (var k = r + 1; k < rows.length; k++) {
        var rr = rows[k] || [], name = '', tag = '';
        for (var j = 0; j < cols[0].c; j++) {
          var t = normName(rr[j]);
          if (!name && isNameLike(t)) name = t;
          else if (t && /PGY|UGY|實習|見習|clerk|intern|年級|R$/i.test(t)) tag = normCode(t);
        }
        if (!name) continue;
        var shifts = [];
        cols.forEach(function (x) { splitCodes(rr[x.c]).forEach(function (code) { shifts.push({ d: x.d, code: code }); }); });
        people.push({ name: name, pid: '', tag: tag, col: k, shifts: shifts });
      }
      var title = '';
      for (var t0 = 0; t0 < r && !title; t0++) (rows[t0] || []).some(function (v) { if (v) { title = String(v).trim(); return true; } return false; });
      var ym = parseYearMonth(title);
      return { sheet: sheetName || '', layout: 'transposed', title: title, year: ym ? ym.year : 0, month: ym ? ym.month : 0,
        days: cols.map(function (x) { return x.d; }), people: people, skippedHeaders: [], hours: {} };
    }
    return null;
  }

  // ---------- 解析：清單格式（日期｜姓名｜班別｜類別） ----------
  function toYMD(v) {
    if (v instanceof Date && !isNaN(v)) return { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate() };
    if (typeof v === 'number') {
      if (v >= 1 && v <= 31) return { y: 0, m: 0, d: v };
      if (v > 30000) { var dt = new Date(Math.round((v - 25569) * 86400000)); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; }
    }
    var s = normCode(v);
    var a = /^(\d{2,4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/.exec(s);
    if (a) { var y = +a[1]; if (y < 1911) y += 1911; return { y: y, m: +a[2], d: +a[3] }; }
    var b = /^(\d{1,2})[\/\-.月](\d{1,2})/.exec(s);
    if (b) return { y: 0, m: +b[1], d: +b[2] };
    var c = /^(\d{1,2})日?$/.exec(s);
    if (c) return { y: 0, m: 0, d: +c[1] };
    return null;
  }
  function parseLong(rows, sheetName) {
    for (var r = 0; r < Math.min(rows.length, 20); r++) {
      var row = (rows[r] || []).map(normName), iD = -1, iN = -1, iC = -1, iT = -1;
      row.forEach(function (h, i) {
        if (iD < 0 && /^(日期|日)$/.test(h)) iD = i;
        else if (iN < 0 && /^(姓名|名字|學生|受訓者)$/.test(h)) iN = i;
        else if (iC < 0 && /^(班別|班|代號|班別代號|班次)$/.test(h)) iC = i;
        else if (iT < 0 && /^(類別|年級|身分|職級)$/.test(h)) iT = i;
      });
      if (iD < 0 || iN < 0 || iC < 0) continue;
      var map = {}, order = [], y = 0, m = 0, days = {};
      for (var k = r + 1; k < rows.length; k++) {
        var rr = rows[k] || [], name = normName(rr[iN]), dt = toYMD(rr[iD]);
        if (!name || !dt || !dt.d) continue;
        if (dt.y) y = dt.y; if (dt.m) m = dt.m;
        if (!map[name]) { map[name] = { name: name, pid: '', tag: iT >= 0 ? normCode(rr[iT]) : '', col: k, shifts: [] }; order.push(name); }
        days[dt.d] = 1;
        splitCodes(rr[iC]).forEach(function (code) { map[name].shifts.push({ d: dt.d, code: code }); });
      }
      return { sheet: sheetName || '', layout: 'long', title: '', year: y, month: m,
        days: Object.keys(days).map(Number).sort(function (a, b) { return a - b; }),
        people: order.map(function (n) { return map[n]; }), skippedHeaders: [], hours: {} };
    }
    return null;
  }

  // 三種格式都試，取讀到最多班的那一種
  function parseAny(rows, sheetName) {
    var best = null, bestN = 0;
    [parseMatrix, parseTransposed, parseLong].forEach(function (fn) {
      var r = null;
      try { r = fn(rows, sheetName); } catch (e) { r = null; }
      if (!r) return;
      var n = r.people.reduce(function (s, p) { return s + p.shifts.length; }, 0);
      if (n > bestN) { best = r; bestN = n; }
    });
    return best;
  }

  // ---------- 受訓者類別 ----------
  var GROUPS = { R: ['急診R', '他科R'], PGY: ['PGY1', 'PGY2', 'PGY'], UGY: ['UGY', '牙科intern'] };
  // 學員類別 → 題庫的輪替對象
  function bankGroup(type) {
    if (type === '牙科intern') return '牙科';
    if (/^PGY/.test(type)) return 'PGY';
    if (type === '他科R' || type === '急診R' || type === 'UGY') return type;
    return 'PGY';
  }

  // ---------- 題目輪替：本月評過最少次的先出，同次數時用固定種子打散 ----------
  function hash32(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
    return h >>> 0;
  }
  /* items: [{code}]；counts: {code: 本月已評次數}；seed: 學員|日期|班別；k: 要出幾題；alt: 備用題數 */
  function pickItems(items, counts, seed, k, alt) {
    counts = counts || {};
    var sorted = items.slice().sort(function (a, b) {
      return ((counts[a.code] || 0) - (counts[b.code] || 0)) || (hash32(seed + '|' + a.code) - hash32(seed + '|' + b.code));
    });
    return { pick: sorted.slice(0, k), alt: sorted.slice(k, k + (alt === undefined ? 4 : alt)) };
  }

  // ---------- UGY 範本「名單」分頁：姓名｜身分｜學校｜實習起｜實習迄｜Email ----------
  function parseRoster(rows) {
    for (var r = 0; r < Math.min(rows.length, 15); r++) {
      var head = (rows[r] || []).map(normName), col = {};
      head.forEach(function (h, i) {
        if (/^姓名$/.test(h)) col.name = i;
        else if (/^(身分|類別)$/.test(h)) col.type = i;
        else if (/^學校$/.test(h)) col.school = i;
        else if (/^實習起|^開始/.test(h)) col.from = i;
        else if (/^實習迄|^結束/.test(h)) col.to = i;
        else if (/^(e-?mail|電子郵件|信箱)/i.test(h)) col.email = i;
      });
      if (col.name === undefined || (col.type === undefined && col.school === undefined)) continue;
      var out = [];
      for (var k = r + 1; k < rows.length; k++) {
        var row = rows[k] || [], name = normName(row[col.name]);
        if (!isNameLike(name)) continue;
        var ymd = function (v) { var d = toYMD(v); return d && d.y ? isoDate(d.y, d.m, d.d) : ''; };
        out.push({ name: name, type: col.type !== undefined ? normCode(row[col.type]) : '', school: col.school !== undefined ? String(row[col.school] || '').trim() : '',
          from: col.from !== undefined ? ymd(row[col.from]) : '', to: col.to !== undefined ? ymd(row[col.to]) : '',
          email: col.email !== undefined ? String(row[col.email] || '').trim() : '' });
      }
      return out;
    }
    return [];
  }
  function traineeType(tag, source) {
    var t = normCode(tag).toUpperCase();
    if (/牙/.test(t)) return '牙科intern';             // 總班表標「牙科R」的也是牙科 intern
    if (source === 'UGY' || /UGY|實習|見習|CLERK|INTERN/.test(t)) return 'UGY';
    if (/PGY-?1/.test(t)) return 'PGY1';
    if (/PGY-?2/.test(t)) return 'PGY2';
    if (/PGY/.test(t)) return 'PGY';
    if (/R$/.test(t) && t !== 'R') return '他科R';
    return '急診R';
  }

  /* ---------- 建立配對模型 ----------
   * opts = { vs, r, ugy: [parsed...], includeTeaching, roleOverrides: {姓名: '主治'|'急診R'|'他科R'|'PGY1'|'PGY2'|'UGY'|'排除'} }
   */
  // 不帶學生的班別：D*/E*/N*、!D1/!D2/!D3/!E/!N、D#/E#/◇E。班表一開始就排學生沒關係，但調整時不要建議把學生挪進來
  var NO_STUDENT = /^(?:[DEN]\*|!D\d|!E|!N|[DE]#|◇E)$/;
  function isNoStudent(code) { return NO_STUDENT.test(normCode(code)); }
  // 配對：學員的每一班找同一天、同代號的主治（非臨床、院外、教學班不配）
  function pairUp(attendings, trainees, year, month, dim, includeTeaching) {
    var slot = {}, dupSlots = [];
    attendings.forEach(function (a) {
      a.shifts.forEach(function (s) {
        if (s.d > dim || isNonClinical(s.code) || isOffsite(s.code)) return;
        var key = s.d + '|' + s.code;
        (slot[key] = slot[key] || []).push(a.name);
      });
    });
    Object.keys(slot).forEach(function (k) {
      if (slot[k].length > 1 && !isTeaching(k.split('|')[1])) dupSlots.push({ key: k, names: slot[k] });
    });
    var pairs = [], unmatched = [];
    trainees.forEach(function (t) {
      t.shifts.forEach(function (s) {
        if (s.d > dim || isNonClinical(s.code) || isOffsite(s.code)) return;
        if (isTeaching(s.code) && !includeTeaching) return;
        var atts = slot[s.d + '|' + s.code] || [];
        var base = {
          date: isoDate(year, month, s.d), d: s.d, wd: year ? weekdayOf(year, month, s.d) : '',
          code: s.code, period: periodOf(s.code), kind: kindOf(s.code),
          tr: t.name, type: t.type, tag: t.tag
        };
        if (!atts.length) { unmatched.push(base); return; }
        atts.forEach(function (a) {
          var p = {}; for (var k in base) p[k] = base[k];
          p.att = a; pairs.push(p);
        });
      });
    });
    pairs.sort(function (a, b) { return a.d - b.d || a.code.localeCompare(b.code) || a.att.localeCompare(b.att); });
    unmatched.sort(function (a, b) { return a.d - b.d; });
    return { pairs: pairs, unmatched: unmatched, dupSlots: dupSlots };
  }
  // 調班（不動班表檔案）：某位主治某一天的某一班換給另一位主治，換完重新配對。
  // swaps：[{ d: 日, code, from: 原主治, to: 新主治 }]，依序套用；每一筆的結果放在 M.swapResult
  function applySwaps(M, swaps) {
    var by = {}, res = [];
    M.attendings.forEach(function (a) { by[a.name] = a; });
    (swaps || []).forEach(function (w) {
      var d = +w.d, code = normCode(w.code), A = by[w.from], B = by[w.to];
      if (!w.to || w.to === w.from) { res.push({ ok: false, why: '新主治要選另一位' }); return; }
      var s = A ? A.shifts.filter(function (x) { return x.d === d && x.code === code; })[0] : null;
      if (!s) { res.push({ ok: false, why: A ? w.from + ' 這天沒有 ' + code + ' 班' : '這個月的班表上沒有 ' + w.from }); return; }
      if (!B) { B = by[w.to] = { name: w.to, base: w.to, pid: w.toPid || '', type: '主治', tag: '', source: 'swap', autoType: '主治', shifts: [] }; M.attendings.push(B); }
      A.shifts.splice(A.shifts.indexOf(s), 1);
      (A.given = A.given || []).push({ d: d, code: code, to: w.to });
      var dup = B.shifts.some(function (x) { return x.d === d && x.code === code; });
      if (!dup) { B.shifts.push({ d: d, code: code, from: w.from }); B.shifts.sort(function (a, b) { return a.d - b.d; }); }
      res.push({ ok: true, dup: dup });
    });
    var P = pairUp(M.attendings, M.trainees, M.year, M.month, M.daysInMonth, M.includeTeaching);
    M.pairs = P.pairs; M.unmatched = P.unmatched; M.duplicateSlots = P.dupSlots; M.swapResult = res;
    return M;
  }
  function buildModel(opts) {
    var vs = opts.vs, rs = opts.r, ugys = (opts.ugy || []).filter(Boolean);
    var ov = opts.roleOverrides || {};
    var includeTeaching = !!opts.includeTeaching;
    var year = (vs && vs.year) || (rs && rs.year) || 0, month = (vs && vs.month) || (rs && rs.month) || 0;
    ugys.forEach(function (u) { if (!year && u.year) year = u.year; if (!month && u.month) month = u.month; });
    var warnings = [];
    if (vs && rs && vs.year && rs.year && (vs.year !== rs.year || vs.month !== rs.month)) {
      warnings.push('主治與住院醫師班表的年月不一致：' + vs.title + '／' + rs.title);
    }
    ugys.forEach(function (u) {
      if (u.year && u.month && year && (u.year !== year || u.month !== month)) warnings.push('UGY 班表的年月（' + u.year + '/' + u.month + '）與主班表不同，已依主班表的年月對齊日期。');
    });
    var dim = year && month ? daysInMonth(year, month) : 31;

    var people = {}; // name -> person
    function addPerson(p, role, type, tag, source) {
      if (!p.shifts.length) return;
      var name = p.name, ex = people[name];
      if (ex && p.pid && ex.pid && p.pid !== ex.pid) {   // 同名、人事號不同：是兩個人，後來的名字後面加人事號區分
        warnings.push(p.name + '：班表上有兩位同名（人事號 ' + ex.pid + '、' + p.pid + '），系統當成兩個人。');
        name = p.name + '（' + p.pid + '）'; ex = people[name];
      }
      if (ex) {                       // 同名同人在多張表出現：合併班別
        p.shifts.forEach(function (s) { if (!ex.shifts.some(function (z) { return z.d === s.d && z.code === s.code; })) ex.shifts.push(s); });
        return;
      }
      people[name] = { name: name, base: p.base || p.name, pid: p.pid, tag: tag || '', role: role, type: type, source: source, col: p.col, order: Object.keys(people).length, shifts: p.shifts.slice() };
    }

    var traineePid = {}, traineeName = {}, rPidByName = {}, ugyByName = {}, mismatch = [];
    ugys.forEach(function (u) { u.people.forEach(function (p) { if (p.shifts.length) ugyByName[p.name] = p; }); });
    var sig = function (p) { return p.shifts.filter(function (s) { return s.d <= 31; }).map(function (s) { return s.d + ':' + s.code; }).sort().join(' '); };
    (rs ? rs.people : []).forEach(function (p) {
      if (!p.shifts.length) return;
      if (p.pid) { traineePid[p.pid] = 1; rPidByName[p.name] = p.pid; } traineeName[p.name] = 1;
      var u = ugyByName[p.name];
      if (u) {                                         // 同時在 UGY 班表：以 UGY 班表為準
        if (sig(u) !== sig(p)) mismatch.push(p.name);
        return;
      }
      addPerson(p, 'trainee', traineeType(p.tag, 'R'), p.tag, 'R');
    });
    if (mismatch.length) warnings.push(mismatch.join('、') + '：總班表與 UGY 班表的班不一致，以 UGY 班表為準。');
    ugys.forEach(function (u) {
      u.people.forEach(function (p) {
        if (!p.shifts.length) return;
        traineeName[p.name] = 1;
        addPerson(p, 'trainee', traineeType(p.tag, 'UGY'), p.tag, 'UGY');
      });
    });
    var mirrors = [], mirrorCols = [];
    (vs ? vs.people : []).forEach(function (p) {
      if (!p.shifts.length) return;
      // 主治表右側的「住院醫師鏡像欄」：人事號相同，或同名而人事號對不上（其中一邊沒填）。
      // 同名但人事號不同（或同名的是沒有人事號的 UGY 學生）＝主治和學員剛好同名，是兩個人
      var rp = rPidByName[p.name], other = traineeName[p.name] && p.pid && (rp ? rp !== p.pid : !rs || !rs.people.some(function (x) { return x.name === p.name && x.shifts.length; }));
      if ((p.pid && traineePid[p.pid]) || (traineeName[p.name] && !other)) { mirrors.push(p.name); mirrorCols.push(p.col); return; }
      if (other && people[p.name]) {
        warnings.push(p.name + '：主治和學員同名（' + (people[p.name].pid ? '人事號 ' + people[p.name].pid + '、' : '') + p.pid + '），系統當成兩個人。');
        addPerson({ name: p.name + '（' + p.pid + '）', base: p.name, pid: p.pid, col: p.col, shifts: p.shifts }, 'attending', '主治', '', 'VS');
        return;
      }
      addPerson(p, 'attending', '主治', '', 'VS');
    });
    // 找出主治表裡「住院醫師鏡像欄」連續成塊的起點
    var minMirrorCol = Infinity;
    mirrorCols.sort(function (a, b) { return a - b; });
    for (var i = 0, runStart = 0; i < mirrorCols.length; i++) {
      if (i > 0 && mirrorCols[i] - mirrorCols[i - 1] > 2) runStart = i;
      if (i - runStart + 1 >= 2) { minMirrorCol = mirrorCols[runStart]; break; }
    }
    // 主治表中排在「住院醫師區塊」右側的人：身分可能不是主治，交給使用者確認
    var reviewNames = Object.keys(people).filter(function (n) {
      var p = people[n]; return p.source === 'VS' && p.col > minMirrorCol;
    });

    // 手動指定身分
    Object.keys(ov).forEach(function (name) {
      var p = people[name], role = ov[name];
      if (!p || !role) return;
      p.autoType = p.role === 'attending' ? '主治' : p.type;   // 程式原本判斷的身分
      if (role === '排除') { p.role = 'excluded'; return; }
      if (role === '主治') { p.role = 'attending'; p.type = '主治'; }
      else { p.role = 'trainee'; p.type = role; }
    });

    var list = Object.keys(people).map(function (k) { return people[k]; }).sort(function (a, b) { return a.order - b.order; });
    var attendings = list.filter(function (p) { return p.role === 'attending'; });
    var trainees = list.filter(function (p) { return p.role === 'trainee'; });

    var PU = pairUp(attendings, trainees, year, month, dim, includeTeaching), pairs = PU.pairs, unmatched = PU.unmatched, dupSlots = PU.dupSlots;

    var hours = {};
    [vs, rs].concat(ugys).forEach(function (x) { if (x && x.hours) for (var c in x.hours) hours[c] = x.hours[c]; });

    function strip(p) {
      return { name: p.name, base: p.base || p.name, pid: p.pid || '', type: p.type, tag: p.tag, source: p.source, autoType: p.autoType || (p.role === 'attending' ? '主治' : p.type),
        shifts: p.shifts.filter(function (s) { return s.d <= dim; }).sort(function (a, b) { return a.d - b.d; }) };
    }
    return {
      year: year, month: month, daysInMonth: dim,
      titles: { vs: vs ? vs.title : '', r: rs ? rs.title : '', ugy: ugys.map(function (u) { return u.title || u.sheet; }) },
      attendings: attendings.map(strip), trainees: trainees.map(strip),
      pairs: pairs, unmatched: unmatched, mirrors: mirrors, duplicateSlots: dupSlots, reviewNames: reviewNames,
      hours: hours, warnings: warnings, includeTeaching: includeTeaching, ugyMismatch: mismatch
    };
  }

  return {
    normCode: normCode, normName: normName, periodOf: periodOf, kindOf: kindOf,
    isNonClinical: isNonClinical, isTeaching: isTeaching, isOffsite: isOffsite, isNoStudent: isNoStudent,
    parseMatrix: parseMatrix, parseTransposed: parseTransposed, parseLong: parseLong, parseAny: parseAny,
    buildModel: buildModel, applySwaps: applySwaps, traineeType: traineeType, GROUPS: GROUPS, WEEKDAY: WEEKDAY,
    aliasCode: aliasCode, bankGroup: bankGroup, pickItems: pickItems, hash32: hash32, parseRoster: parseRoster, toYMD: toYMD,
    isoDate: isoDate, weekdayOf: weekdayOf, daysInMonth: daysInMonth,
    NON_CLINICAL: NON_CLINICAL, TEACHING: TEACHING
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = EDCore;
