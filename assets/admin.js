/* 管理頁：計畫主持人／助理（全部）、總醫師（班表、配對查詢、人員職稱、QR 卡片） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app');
  var S = { rp: '', role: '', B: null, tab: '', upload: null, pf: '全部', q: '', bank: null, evals: null, evalMonth: '', cards: null, cardMonth: '', settings: null, check: null, busy: false,
    lk: null, lkMonth: '', lkView: 'att', rep: null, repMonth: '', pr: null, prMonth: '', prSel: '', attn: null, attnF: '未處理', pk: 'att', prog: null, progMonth: '', progView: 'att', progTodo: false };
  var FULL_TABS = [['home', '總覽'], ['sched', '班表'], ['lookup', '配對查詢'], ['people', '人員'], ['qr', 'QR 卡片'], ['bank', '題庫'], ['evals', '評量'], ['prog', '進度'], ['report', '補助'], ['pgy', 'PGY 分析'], ['attn', '需要關注'], ['set', '設定']];
  var CHIEF_TABS = [['sched', '班表'], ['lookup', '配對查詢'], ['people', '人員'], ['qr', 'QR 卡片']];
  var ATT_TITLES = ['主治', '排除'], PGY_TITLES = ['PGY1', 'PGY2', '急診住院醫師', '外訓住院醫師', '牙科Intern', 'UGY', '排除'];
  var KINDS = { VS: '主治', R: '住院醫師', UGY: 'UGY／牙科' };
  var LV = { '需要加強': { c: 'lv-need', g: '▼' }, '表現不錯': { c: 'lv-good', g: '▲' }, '符合預期': { c: 'lv-ok', g: '' }, '資料不足': { c: 'lv-thin', g: '' } };

  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem('edfb3.' + k) || ''; if (v === null) sessionStorage.removeItem('edfb3.' + k); else sessionStorage.setItem('edfb3.' + k, v); } catch (e) { return ''; } return ''; }
  function now() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7); }
  function adm(op, args) {
    return ED.post({ a: 'admin', rp: S.rp, op: op, args: args || {} }).then(function (res) {
      if (res.ok) return res.data;
      if (res.code === 'role') { logout(res.error); throw new Error(res.error); }
      var e = new Error(/^不認得的(管理)?動作/.test(res.error || '') ? ED.oldBackend(S.B && S.B.version) : (res.error || '發生錯誤')); e.code = res.code; throw e;
    }, function () { throw new Error('連不上後台，請確認網路。'); });
  }
  function modal(title, body, buttons) {
    return new Promise(function (resolve) {
      var el = document.createElement('div'); el.className = 'gate'; el.style.background = 'rgba(0,0,0,.45)';
      el.innerHTML = '<div class="card" role="dialog" aria-modal="true" style="max-width:480px;width:100%;background:var(--bg);box-shadow:0 10px 40px rgba(0,0,0,.3);max-height:90vh;overflow:auto"><h3 style="margin-top:0">' + esc(title) + '</h3><div>' + body + '</div><div class="row" style="justify-content:flex-end;margin-top:14px">' +
        buttons.map(function (b, i) { return '<button type="button" class="btn' + (b.ghost ? ' ghost' : '') + (b.danger ? ' danger' : '') + '" data-i="' + i + '">' + esc(b.label) + '</button>'; }).join('') + '</div></div>';
      el.onclick = function (e) {
        var b = e.target.closest('[data-i]'); if (!b) return;
        var v = buttons[+b.getAttribute('data-i')].value, form = {};
        Array.prototype.forEach.call(el.querySelectorAll('[name]'), function (x) { form[x.name] = x.value; });
        el.remove(); resolve(v ? (v === 'form' ? form : v) : false);
      };
      document.body.appendChild(el);
      var f = el.querySelector('input,select') || el.querySelector('[data-i]:last-child'); if (f) f.focus();
    });
  }
  function confirmBox(title, text, ok, danger) { return modal(title, '<p>' + esc(text) + '</p>', [{ label: '取消', ghost: true, value: false }, { label: ok, value: true, danger: danger }]); }
  function warnBox(list) {
    if (!list || !list.length) return Promise.resolve();
    return modal('請注意', '<ul style="padding-left:20px;margin:0">' + list.map(function (w) { return '<li style="margin:6px 0">' + esc(w) + '</li>'; }).join('') + '</ul>', [{ label: '知道了', value: true }]);
  }
  function xlsxDownload(name, sheets) {
    if (typeof XLSX === 'undefined') { ED.toast('Excel 元件還沒載入，請稍候再按一次'); return; }
    var wb = XLSX.utils.book_new();
    sheets.forEach(function (s) { var ws = XLSX.utils.aoa_to_sheet(s.rows); ws['!cols'] = s.rows[0].map(function (h) { return { wch: Math.max(6, String(h).length * 2 + 2) }; }); XLSX.utils.book_append_sheet(wb, ws, s.name); });
    XLSX.writeFile(wb, name);
  }

  /* ---------- 登入 ---------- */
  function start() {
    if (!ED.ready()) return;
    S.rp = ss('rp');
    if (!S.rp) return login();
    ED.loading(root);
    adm('boot').then(function (b) { setBoot(b); draw(); }, function (e) { if (e.code !== 'role') ED.fail(root, e, start); });
  }
  function login(msg) {
    root.innerHTML = ED.header('管理頁', { sub: '<span>計畫主持人・助理・總醫師</span>' }) + '<main class="wrap narrow"><form class="card login" autocomplete="off"><h2>登入管理頁</h2><p class="small muted">輸入管理者、助理或總醫師密碼。密碼在試算表選單「急診評量 → ② 顯示管理頁密碼與網址」。</p>' +
      '<label class="fld"><span>管理頁密碼</span><input type="password" name="rp" required></label><button class="btn wide" type="submit">登入</button><p class="err" role="alert">' + esc(msg || '') + '</p></form><p class="foot">網頁 ' + ED.VERSION + '</p></main>';
    var f = root.querySelector('form'), inp = f.rp, er = f.querySelector('.err');
    setTimeout(function () { inp.focus(); }, 50);
    f.onsubmit = function (e) {
      e.preventDefault(); S.rp = inp.value.trim(); if (!S.rp) return;
      er.textContent = '登入中…';
      adm('boot').then(function (b) { ss('rp', S.rp); S.tab = ''; setBoot(b); draw(); }, function (err) { if (err.code !== 'role') er.textContent = err.message; });
    };
  }
  function logout(msg) { ss('rp', null); S.rp = ''; S.B = null; login(msg); }
  function setBoot(b) {
    S.B = b; S.role = b.role;
    var tabs = tabsOf();
    if (!tabs.some(function (t) { return t[0] === S.tab; })) S.tab = tabs[0][0];
  }
  function tabsOf() { return S.role === '總醫師' ? CHIEF_TABS : FULL_TABS; }
  function full() { return S.role !== '總醫師'; }

  /* ---------- 版面 ---------- */
  function draw() {
    var B = S.B;
    var tabs = '<div class="tabs" role="tablist">' + tabsOf().map(function (t) { return '<button type="button" role="tab" data-act="tab" data-v="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>';
    root.innerHTML = ED.header('管理頁', { cls: 'no-print', right: '<div class="tr"><button type="button" class="hb" data-act="logout">登出</button></div>',
      sub: '<span>' + esc(B.unit) + '</span><span class="pill dark">' + esc(S.role) + '</span><span class="small">後台 ' + esc(B.version) + '</span>', extra: tabs }) + '<main class="page" id="pane"></main><div id="tip" class="tip" role="tooltip" hidden></div>';
    pane();
  }
  // 每一頁上方：網頁與後台版本不一樣時的提醒（常見：Apps Script 沒有部署新版本）
  function vwarn() {
    var bv = S.B && S.B.version;
    if (!bv || bv === ED.VERSION) return '';
    var older = bv < ED.VERSION;
    return '<div class="card warnbox vwarn"><b>網頁 ' + esc(ED.VERSION) + '、後台 ' + esc(bv) + '：版本不一樣。</b> ' + (older ?
      '後台還是舊版，部分功能會出現「不認得的管理動作」。請到 Apps Script：「部署 → 管理部署作業」→ 鉛筆 →「版本」選「新版本」→「部署」；並確認 GitHub 的 assets/config.js 填的是這個部署的網址。' :
      'GitHub 上的網頁檔案還沒全部更新，請重新上傳後重新整理。') + '</div>';
  }
  function view(h) { var p = document.getElementById('pane'); if (p) p.innerHTML = vwarn() + h; }
  function pane() { ({ home: vHome, sched: vSched, lookup: vLookup, people: vPeople, qr: vQr, bank: vBank, evals: vEvals, prog: vProg, report: vReport, pgy: vPgy, attn: vAttn, set: vSet })[S.tab](); }
  function monthOpts(list, cur, act) {
    return '<select data-act="' + act + '" aria-label="月份">' + list.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + ED.monthLabel(m) + '</option>'; }).join('') + '</select>';
  }
  function monthsAll() { var a = S.B.months.map(function (m) { return m.month; }); if (a.indexOf(now()) < 0) a.unshift(now()); return a.sort().reverse(); }
  function attendings() { return S.B.people.filter(function (p) { return p.kind === 'att' && p.title === '主治' && p.active; }).map(function (p) { return p.name; }).sort(function (a, b) { return a.localeCompare(b, 'zh-Hant'); }); }
  function pgyNames() { return S.B.people.filter(function (p) { return p.kind === 'pgy' && p.title === 'PGY' && p.active; }).map(function (p) { return p.name; }); }

  /* ---------- 總覽 ---------- */
  function vHome() {
    var B = S.B, st = B.stats, cnt = {};
    B.people.forEach(function (p) { if (p.active) cnt[p.title] = (cnt[p.title] || 0) + 1; });
    var h = '';
    h += '<div class="sum"><div class="hl"><b>' + (st ? st.done : 0) + '<small style="font-size:15px">/' + (st ? st.evals : 0) + '</small></b><span>' + ED.monthLabel(st ? st.month : now()) + '評量（期限內已評／全部）</span></div>' +
      '<div' + (st && st.flags ? ' class="bad"' : '') + '><b>' + (st ? st.flags : 0) + '</b><span>需要關注（未處理）</span></div><div><b>' + (cnt['PGY'] || 0) + '</b><span>PGY</span></div><div><b>' + (cnt['主治'] || 0) + '</b><span>主治</span></div><div><b>' + B.months.length + '</b><span>個月的班表</span></div></div>';
    var noExt = B.people.filter(function (p) { return (p.title === '主治' || p.title === 'PGY') && p.active && !p.canLogin; });
    if (full() && noExt.length) h += '<div class="card">還有 <b>' + noExt.filter(function (p) { return p.kind === 'att'; }).length + '</b> 位主治、<b>' + noExt.filter(function (p) { return p.kind === 'pgy'; }).length +
      '</b> 位 PGY 沒有登記分機，還不能登入（預設密碼＝分機）。到「人員」用「批次貼上」一次補齊。</div>';
    h += '<div class="card"><h3 style="margin-top:0">UGY 班表同步</h3>' + (B.ugy.set ? '<p class="small">最後同步：' + esc(B.ugy.last || '還沒同步') + '　每小時自動同步：' + (B.ugy.trigger ? '已開啟' : '<span class="warn">未開啟（試算表選單「急診評量 → 安裝每小時自動同步」）</span>') + '</p><button type="button" class="btn" data-act="sync">立即同步</button>' :
      '<p class="small warn">還沒設定 UGY 排班試算表的網址，請到「設定」填寫。</p>') + '</div>';
    h += '<div class="card"><h3 style="margin-top:0">網址</h3><p class="small">首頁（主治與 PGY 用人事號登入）：<a href="' + esc(B.base) + '" target="_blank" rel="noopener">' + esc(B.base) + '</a></p>' +
      '<p class="small muted">網頁 ' + esc(ED.VERSION) + '・後台 ' + esc(B.version) + '</p></div>';
    view(h);
  }

  /* ---------- 班表 ---------- */
  function vSched() {
    var B = S.B, u = S.upload, h = '<section class="card"><h3 style="margin-top:0">上傳總班表</h3><p class="small muted">主治＋住院醫師班表（同一個 xlsx，兩張工作表）。同一個月再上傳會取代舊的；原檔另存一份到雲端硬碟。UGY 班表平常從 Google 試算表自動同步，必要時也可以在這裡上傳 xlsx。</p>';
    h += '<div class="row"><label class="fld"><span>檔案</span><input type="file" data-act="file" accept=".xlsx,.xls,.xlsm"></label><label class="fld"><span>類型</span><select data-act="kind"><option value="auto">自動判斷</option><option value="UGY">UGY／牙科 intern 班表</option></select></label></div>';
    if (u && u.error) h += '<p class="warn">' + esc(u.error) + '</p>';
    else if (u) {
      var opts = []; for (var k = -2; k <= 2; k++) { var d = new Date(+u.month.slice(0, 4), +u.month.slice(5, 7) - 1 + k, 1); opts.push(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2)); }
      var ex = B.months.filter(function (m) { return m.month === u.month; })[0], rep = ex ? u.items.filter(function (it) { return ex.kinds[it.kind]; }).map(function (it) { return KINDS[it.kind]; }) : [];
      var nPgy = 0; u.items.forEach(function (it) { if (it.kind === 'R') it.parsed.people.forEach(function (p) { if (/PGY/i.test(p.tag)) nPgy++; }); });
      h += '<div style="margin-top:12px"><b>' + esc(u.fileName) + '</b><ul class="small" style="padding-left:20px">' + u.items.map(function (it) {
        return '<li>' + KINDS[it.kind] + '：' + it.parsed.people.length + ' 人、' + it.parsed.people.reduce(function (s, p) { return s + p.shifts.length; }, 0) + ' 個班' + (it.kind === 'R' ? '（其中 PGY ' + nPgy + ' 位）' : '') + (it.parsed.title ? '（' + esc(it.parsed.title) + '）' : '') + '</li>';
      }).join('') + (u.roster.length ? '<li>名單：' + u.roster.length + ' 人</li>' : '') + '</ul>' +
        (u.items.some(function (it) { return it.kind === 'R'; }) && !nPgy ? '<p class="small warn">住院醫師班表裡沒有讀到 PGY，請確認 PGY 欄位上方有標「PGY1／PGY2」。</p>' : '') +
        '<div class="row"><label class="fld"><span>月份</span>' + monthOpts(opts, u.month, 'umonth') + '</label><button type="button" class="btn" data-act="upload"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '上傳中…' : '上傳') + '</button></div>' +
        (rep.length ? '<p class="small warn">' + ED.monthLabel(u.month) + '已經有' + esc(rep.join('、')) + '班表，上傳會取代。</p>' : '') + '</div>';
    }
    h += '</section>';
    h += '<section class="card"><h3 style="margin-top:0">UGY 排班試算表</h3>' + (B.ugy.set ? '<p class="small">最後同步：' + esc(B.ugy.last || '還沒同步') + (B.ugy.trigger ? '・每小時自動同步' : '') + '</p><button type="button" class="btn ghost" data-act="sync"' + (S.busy ? ' disabled' : '') + '>立即同步</button>' :
      '<p class="small warn">還沒設定試算表網址' + (full() ? '，請到「設定」填寫「UGY試算表」。' : '，請計畫主持人設定。') + '</p>') + '</section>';
    h += '<h3>已存的班表</h3>';
    if (!B.months.length) h += '<p class="empty">還沒有班表。</p>';
    else {
      h += '<div class="scroll"><table><thead><tr><th>月份</th><th>主治</th><th>住院醫師</th><th>UGY／牙科</th><th></th></tr></thead><tbody>';
      B.months.forEach(function (m) {
        var cell = function (k) { var x = m.kinds[k]; return x ? '<span class="small">' + esc(x.file || k) + '<br><span class="muted">' + esc(x.at) + '・' + x.people + ' 人' + (x.url ? '・<a href="' + esc(x.url) + '" target="_blank" rel="noopener">原檔</a>' : '') + '</span></span>' : '<span class="muted">—</span>'; };
        h += '<tr><td class="nm">' + ED.monthLabel(m.month) + '</td><td>' + cell('VS') + '</td><td>' + cell('R') + '</td><td>' + cell('UGY') + '</td><td style="white-space:nowrap"><button type="button" class="btn ghost" data-act="check" data-v="' + m.month + '">檢查</button> <button type="button" class="btn danger" data-act="delmonth" data-v="' + m.month + '">刪除</button></td></tr>';
      });
      h += '</tbody></table></div>';
    }
    var c = S.check;
    if (c) {
      h += '<section class="card" id="checkres"><h3 style="margin-top:0">' + ED.monthLabel(c.month) + '資料檢查</h3>';
      if (c.empty) h += '<p>這個月沒有班表。</p>';
      else {
        h += '<p class="small">主治 ' + c.counts.attendings + ' 位、學員 ' + c.counts.trainees + ' 位（PGY ' + c.counts.pgy + ' 位）、配對 ' + c.counts.pairs + ' 列。</p>';
        if (c.warnings.length) h += '<p class="warn">' + c.warnings.map(esc).join('<br>') + '</p>';
        if (c.reviewNames.length) h += '<p class="small"><b>主治表右側的人，身分請確認：</b>' + c.reviewNames.map(esc).join('、') + '（到「人員」修改職稱）</p>';
        if (c.duplicateSlots.length) h += '<p class="small"><b>同一天同一代號有兩位主治：</b>' + c.duplicateSlots.slice(0, 12).map(function (d) { return esc(d.key.replace('|', '日 ') + '：' + d.names.join('、')); }).join('；') + '</p>';
        h += '<p class="small"><b>找不到同代號主治的學員班（' + c.unmatched.length + '）</b>' + (c.unmatched.length ? '：' + c.unmatched.slice(0, 40).map(function (u) { return esc(ED.md(u.date) + ' ' + u.code + ' ' + u.tr); }).join('、') + (c.unmatched.length > 40 ? '…' : '') : '') + '</p>';
      }
      h += '</section>';
    }
    view(h);
  }
  function toB64(buf) { var bytes = new Uint8Array(buf), bin = ''; for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
  function readFile(file, kind) {
    return file.arrayBuffer().then(function (buf) {
      if (typeof XLSX === 'undefined') throw new Error('讀檔元件還沒載入，請稍候再選一次檔案。');
      var r = XRead.read(XLSX, buf, kind);
      if (!r.items.length) throw new Error('看不出班表格式：需要有「日期」欄和人名列。');
      return { fileName: file.name, items: r.items, roster: r.roster, month: r.month || now(), b64: buf.byteLength < 8e6 ? toB64(buf) : '' };
    });
  }

  /* ---------- 配對查詢（全科班表；只在管理頁） ---------- */
  function vLookup() {
    if (!S.lk || (S.lkMonth && S.lk.month !== S.lkMonth)) {
      view('<p class="muted">讀取班表…</p>');
      adm('lookup', { month: S.lkMonth }).then(function (d) {
        S.lk = d; S.lkMonth = d.month;
        S.lkM = d.vs || d.r || d.ugy.length ? EDCore.buildModel({ vs: d.vs, r: d.r, ugy: d.ugy, includeTeaching: false, roleOverrides: d.overrides }) : null;
        vLookup();
      }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var ui = ED.store('lk.ui') || {};
    if (ui.month !== S.lk.month) { ['attFrom', 'attTo', 'trFrom', 'trTo'].forEach(function (k) { delete ui[k]; }); ui.month = S.lk.month; }
    view('<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(S.lk.months.length ? S.lk.months : [S.lk.month], S.lk.month, 'lkmonth') + '</label>' +
      '<div class="chips"><button type="button" class="chip" data-act="lkview" data-v="att" aria-pressed="' + (S.lkView === 'att') + '">主治視角</button><button type="button" class="chip" data-act="lkview" data-v="tr" aria-pressed="' + (S.lkView === 'tr') + '">學員視角</button></div></div>' +
      '<p class="small muted">同一天、同一個班別代號＝一起上班。名字後面是職級：急診R、外訓R、PGY1／PGY2、牙科intern、UGY。</p><div id="lk"></div>');
    var el = document.getElementById('lk');
    if (!S.lkM) { el.innerHTML = '<p class="empty">這個月還沒有班表。</p>'; return; }
    var opts = { onChange: function () { ED.store('lk.ui', ui); }, copy: function (text) { if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { ED.toast('已複製，可貼到 Excel'); }); } };
    if (S.lkView === 'att') LookupUI.attending(el, S.lkM, ui, opts); else LookupUI.trainee(el, S.lkM, ui, opts);
    ED.store('lk.ui', ui);
  }

  /* ---------- 人員 ---------- */
  function vPeople() {
    var B = S.B, F = full(), kind = S.pk === 'pgy' ? 'pgy' : 'att';
    var all = B.people.filter(function (p) { return p.kind === kind; });
    var list = all.filter(function (p) { return !S.q || p.name.indexOf(S.q) >= 0 || String(p.pid || '').toUpperCase().indexOf(S.q.toUpperCase()) >= 0; });
    if (kind === 'pgy') list.sort(function (a, b) { return (a.title === 'PGY' ? 0 : 1) - (b.title === 'PGY' ? 0 : 1) || (a.grade < b.grade ? 1 : a.grade > b.grade ? -1 : a.name.localeCompare(b.name, 'zh-Hant')); });
    else list.sort(function (a, b) { return (a.title === '主治' ? 0 : 1) - (b.title === '主治' ? 0 : 1) || a.name.localeCompare(b.name, 'zh-Hant'); });
    var nAtt = B.people.filter(function (p) { return p.kind === 'att'; }).length, nPgy = B.people.filter(function (p) { return p.kind === 'pgy'; }).length;
    var h = '<div class="chips seg" role="tablist" style="margin-bottom:10px"><button type="button" class="chip" data-act="pk" data-v="att" aria-pressed="' + (kind === 'att') + '">主治 ' + nAtt + '</button>' +
      '<button type="button" class="chip" data-act="pk" data-v="pgy" aria-pressed="' + (kind === 'pgy') + '">PGY ' + nPgy + '</button></div>';
    h += '<p class="small muted">' + (kind === 'att' ? '班表上的主治。不是主治的人（例如主治表右側的名字）把狀態改成「排除」。' : '只列需要被評量的 PGY；急診R、外訓R、牙科intern、UGY 的職級直接從班表讀，不放在這裡。上傳班表時，新的 PGY 會自動加入並產生 QR code。') +
      (F ? '　登入：人事號＋密碼，預設密碼＝分機；沒有分機就還不能登入。自己改過的密碼只存加密結果，管理者也看不到，忘記時用「重設 → 密碼改回預設」。' : '') + '</p>';
    if (F) h += '<details class="card imp"><summary><b>批次貼上</b>（主治、PGY 都可以；從 Excel 複製，第一列是標題，例如「姓名　人事號　分機　Email」）</summary>' +
      '<textarea id="imp" rows="6" placeholder="姓名&#9;分機&#10;王大明&#9;7123&#10;林小華&#9;7456"></textarea><div class="row"><button type="button" class="btn" data-act="import">匯入</button><span class="small muted" id="impmsg"></span></div></details>';
    h += '<div class="row" style="margin:8px 0"><label class="fld"><span>搜尋</span><input data-act="q" value="' + esc(S.q) + '" placeholder="姓名或人事號"></label>' +
      (F ? '<button type="button" class="btn ghost" data-act="sendall">寄帳號資訊給目前列出、有 Email 的' + (kind === 'att' ? '主治' : ' PGY') + '</button>' : '') + '</div>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>姓名</th><th>' + (kind === 'att' ? '狀態' : '職稱／年級') + '</th><th>人事號</th>' +
      (F ? '<th>分機</th><th>Email</th><th class="c">啟用</th><th>登入密碼</th><th>個人頁</th><th></th>' : '') + '</tr></thead><tbody>';
    list.forEach(function (p) {
      var n = esc(p.name), cur = kind === 'pgy' ? (p.title === 'PGY' ? (p.grade || 'PGY1') : p.title) : p.title;
      h += '<tr data-name="' + n + '"' + ((kind === 'att' && p.title !== '主治') || (kind === 'pgy' && p.title !== 'PGY') ? ' class="dim"' : '') + '><td class="nm">' + n + (p.auto && p.auto !== p.title ? '<br><span class="pill">班表判斷：' + esc(p.auto) + '</span>' : '') + '</td>';
      h += '<td><select data-f="role">' + (kind === 'att' ? ATT_TITLES : PGY_TITLES).map(function (t) { return '<option' + (t === cur ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></td>';
      h += '<td><input type="text" data-f="pid" value="' + esc(p.pid) + '" style="min-width:90px"></td>';
      if (F) {
        h += '<td><input type="text" data-f="ext" value="' + esc(p.ext) + '" inputmode="numeric" style="width:76px"></td><td><input type="email" data-f="email" value="' + esc(p.email) + '" style="min-width:170px"></td><td class="c"><input type="checkbox" data-f="active"' + (p.active ? ' checked' : '') + ' aria-label="啟用"></td>';
        h += '<td class="small">' + (p.pwSet ? '<span class="pill">已自訂</span>' : p.defPw ? '<span class="mono">' + esc(p.defPw) + '</span> <span class="muted">分機</span>' : '<span class="warn" title="預設密碼＝分機；填了分機才能登入">未填分機</span>') + '</td>';
        h += '<td><button type="button" class="btn ghost" data-act="copylink" style="min-height:34px;padding:4px 10px">複製連結</button></td>';
        h += '<td><select data-act="regen" aria-label="重設"><option value="">重設…</option>' + (kind === 'pgy' ? '<option value="q">QR code（舊卡片失效）</option>' : '') + '<option value="t">個人連結（舊連結失效）</option>' +
          (p.pwSet ? '<option value="pw">密碼改回預設（登出所有手機）</option>' : '') + '</select></td>';
      }
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (!list.length) h += '<p class="empty">' + (all.length ? '沒有符合的人。' : '還沒有' + (kind === 'att' ? '主治' : ' PGY') + '。上傳班表後會自動加入。') + '</p>';
    view(h);
  }
  function person(name) { return S.B.people.filter(function (p) { return p.name === name; })[0]; }
  function linkOf(p) { return S.B.base + (p.kind === 'att' ? 'att' : 'me') + '/#t=' + p.t; }
  function parseImport(text) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String);
    if (lines.length < 2) return { error: '至少要有標題列和一列資料。' };
    var split = function (l) { return l.indexOf('\t') >= 0 ? l.split('\t') : l.split(/[,，]/); };
    var head = split(lines[0]).map(function (h) { return h.replace(/\s+/g, ''); }), map = {};
    head.forEach(function (h, i) { if (/姓名|名字/.test(h)) map.name = i; else if (/人事/.test(h)) map.pid = i; else if (/分機/.test(h)) map.ext = i; else if (/mail|信箱/i.test(h)) map.email = i; });
    if (map.name === undefined && map.pid === undefined) return { error: '標題列要有「姓名」或「人事號」。' };
    if (map.ext === undefined && map.email === undefined && (map.pid === undefined || map.name === undefined)) return { error: '標題列要有「分機」、「Email」或「人事號」其中一欄。' };
    var rows = lines.slice(1).map(function (l) { var c = split(l), o = {}; Object.keys(map).forEach(function (k) { o[k] = String(c[map[k]] === undefined ? '' : c[map[k]]).trim(); }); return o; })
      .filter(function (o) { return o.name || o.pid; });
    return { rows: rows, cols: Object.keys(map) };
  }

  /* ---------- QR 卡片 ---------- */
  function vQr() {
    var m = S.cardMonth || now(), list = monthsAll();
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(list, m, 'cmonth') + '</label><button type="button" class="btn" data-act="cards">產生這個月所有 PGY 的 QR 卡片</button>' +
      (S.cards ? '<button type="button" class="btn ghost" data-act="print">列印</button>' : '') + '</div><p class="small muted no-print">每位 PGY 一張，掃描後直接打開他的評量表（不用通行密碼；送出時要主治密碼）。PGY 的個人頁也有同一個 QR code。重設 QR code（人員頁）後舊卡片就失效。</p>';
    if (S.cards) {
      if (!S.cards.cards.length) h += '<p class="empty">' + ED.monthLabel(S.cards.month) + '班表上沒有 PGY。</p>';
      h += '<div class="ad-cards">' + S.cards.cards.map(function (c) {
        return '<div class="ad-card"><div class="ad-cn">' + esc(c.name) + '</div><div class="pid">' + (c.pid ? '人事號 ' + esc(c.pid) + '・' : '<span class="nopid">人事號未填・</span>') + esc(c.grade || 'PGY') + '</div>' + ED.qrSvg(c.url) + '<div class="hint">主治掃描 → 填寫教學回饋</div></div>';
      }).join('') + '</div>';
    }
    view(h);
  }

  /* ---------- 題庫 ---------- */
  function vBank() {
    if (!S.bank) { view('<p class="muted">讀取題庫…</p>'); adm('bank').then(function (d) { S.bank = d.bank; vBank(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); }); return; }
    var set = {}; S.B.settings.forEach(function (x) { set[x.key] = x.value; });
    var k = +set['每份輪替題數'] || 2, cool = +set['跳過幾次暫停'] || 3;
    var pool = S.bank.filter(function (b) { return b.enabled && b.rotate && !b.fixed; }).length, fixed = S.bank.filter(function (b) { return b.enabled && b.fixed; });
    var h = '<div class="card"><p style="margin:0">每份評量＝<b>必問 ' + fixed.map(function (b) { return esc(b.code); }).join('、') + '</b>＋從 <b>' + pool + ' 題</b>輪替池抽 <b>' + k + ' 題</b>。同一位 PGY 這個月沒評過的題先出，主治按「換一題」跳過的題下次優先；同一題被跳過 ' + cool + ' 次後暫停出題。</p>' +
      '<div class="row" style="margin-top:10px"><label class="fld"><span>每份輪替題數</span><select data-b="k">' + [1, 2, 3].map(function (n) { return '<option' + (n === k ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span>跳過幾次暫停</span><input type="number" min="1" max="20" data-b="cool" value="' + cool + '" style="width:90px"></label><button type="button" class="btn" data-act="savebank">儲存</button></div></div>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>代號</th><th>題目</th><th>領域</th><th class="c">啟用</th><th class="c">必問</th><th class="c">輪替</th></tr></thead><tbody>';
    S.bank.forEach(function (b) {
      h += '<tr data-code="' + esc(b.code) + '"><td class="mono">' + esc(b.code) + '</td><td><details><summary style="cursor:pointer"><b>' + esc(b.title) + '</b></summary><p class="small muted" style="margin:4px 0">' + esc(b.ask) + '</p><ol class="small" style="margin:4px 0;padding-left:18px">' +
        b.levels.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol></details></td><td class="small">' + esc(b.domain) + '</td>' +
        ['enabled', 'fixed', 'rotate'].map(function (f) { return '<td class="c"><input type="checkbox" data-bf="' + f + '"' + (b[f] ? ' checked' : '') + ' aria-label="' + f + '"></td>'; }).join('') + '</tr>';
    });
    h += '</tbody></table></div><p class="small muted">題目文字、選項與評分依據在試算表「題庫」分頁修改。</p>';
    view(h);
  }

  /* ---------- 評量 ---------- */
  function vEvals() {
    var m = S.evalMonth || now();
    if (!S.evals || S.evals.month !== m) {
      view('<p class="muted">讀取評量…</p>');
      adm('evals', { month: m }).then(function (d) { S.evals = { month: m, list: d.evals }; vEvals(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var L = S.evals.list.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.ts < b.ts ? 1 : -1); });
    var live = L.filter(function (e) { return !e.deleted; });
    var c = function (s) { return live.filter(function (e) { return e.status === s; }).length; };
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'emonth') + '</label><button type="button" class="btn ghost" data-act="csv"' + (L.length ? '' : ' disabled') + '>下載這個月（Excel）</button>' +
      '<button type="button" class="btn ghost" data-act="year">下載整年（Excel 備份）</button></div>';
    h += '<div class="sum"><div class="hl"><b>' + live.filter(function (e) { return e.status === '已評' && !e.late; }).length + '</b><span>已評（期限內）</span></div><div><b>' + live.filter(function (e) { return e.late; }).length + '</b><span>逾期</span></div><div><b>' + c('互動太少') + '</b><span>互動太少</span></div><div><b>' + c('PGY未到') + '</b><span>PGY 未到</span></div><div class="bad"><b>' + live.filter(function (e) { return e.flag || e.pdNote; }).length + '</b><span>需要關注／給主持人</span></div></div>';
    if (!L.length) { view(h + '<p class="empty">這個月還沒有評量。</p>'); return; }
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>日期</th><th>班別</th><th>PGY</th><th>主治</th><th>狀態</th><th class="n">病人</th><th>分數</th><th>回饋</th><th></th></tr></thead><tbody>';
    L.forEach(function (e) {
      var sc = e.asked.filter(function (k) { return e.scores[k]; }).map(function (k) { return k + ' ' + e.scores[k]; }).join('・');
      h += '<tr' + (e.deleted ? ' style="opacity:.45;text-decoration:line-through"' : '') + '><td style="white-space:nowrap">' + esc(ED.md(e.date)) + '</td><td><code>' + esc(e.code) + '</code></td><td class="nm">' + esc(e.pgy) + '</td><td style="white-space:nowrap">' + esc(e.att) +
        (e.sched.length && e.sched.indexOf(e.att) < 0 ? '<br><span class="pill">班表：' + esc(e.sched.join('、')) + '</span>' : '') + '<br><span class="small muted">' + esc(e.via || '') + '</span></td><td>' + ED.status(e.status === '已評' && e.late ? '逾期' : e.status) + '</td><td class="n">' + (e.patients === null ? '' : e.patients) + '</td><td class="small mono">' + esc(sc) + '</td>' +
        '<td class="small" style="min-width:200px">' + (e.good ? '👍 ' + esc(e.good) + '<br>' : '') + (e.better ? '➜ ' + esc(e.better) : '') + (e.flag || e.pdNote ? '<br><b class="warn">🔒 ' + (e.flag ? '需要關注 ' : '') + esc(e.pdNote) + '</b>' : '') + '</td>' +
        '<td style="white-space:nowrap">' + (e.deleted ? '' : '<button type="button" class="btn ghost sm" data-act="editev" data-v="' + esc(e.id) + '">更正</button> ') +
        '<button type="button" class="btn ghost sm" data-act="' + (e.deleted ? 'restore' : 'delev') + '" data-v="' + esc(e.id) + '">' + (e.deleted ? '復原' : '刪除') + '</button></td></tr>';
    });
    view(h + '</tbody></table></div>');
  }
  function evalRows(L) {
    var codes = {};
    L.forEach(function (e) { e.asked.forEach(function (k) { codes[k] = 1; }); });
    var cs = Object.keys(codes).sort();
    return [['編號', '日期', '班別', '時段', 'PGY', '年級', '主治', '班表主治', '狀態', '逾期', '病人數'].concat(cs).concat(['做得好', '下次可以更好', '需要關注', '給主持人', '處理狀態', '處理紀錄', '來源', '驗證', '送出時間', '修改時間', '刪除'])].concat(L.map(function (e) {
      return [e.id, e.date, e.code, e.period, e.pgy, e.grade, e.att, e.sched.join('、'), e.status, e.late ? '是' : '', e.patients === null ? '' : e.patients].concat(cs.map(function (k) { return e.scores[k] || ''; }))
        .concat([e.good, e.better, e.flag ? '是' : '', e.pdNote, e.handled || '', e.handleNote || '', e.via, e.auth, e.ts, e.mt, e.deleted ? '是' : '']);
    }));
  }
  function editEval(id) {
    var e = S.evals.list.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var sel = function (name, list, cur) { return '<select name="' + name + '">' + list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select>'; };
    var atts = attendings(); if (atts.indexOf(e.att) < 0) atts.unshift(e.att);
    var pg = pgyNames(); if (pg.indexOf(e.pgy) < 0) pg.unshift(e.pgy);
    var body = '<div class="ad-set" style="grid-template-columns:90px minmax(0,1fr)">' +
      '<label>日期</label><input type="date" name="date" value="' + esc(e.date) + '"><label>班別</label><input name="code" value="' + esc(e.code) + '">' +
      '<label>主治</label>' + sel('att', atts, e.att) + '<label>PGY</label>' + sel('pgy', pg, e.pgy) + '<label>狀態</label>' + sel('status', ['已評', '互動太少', 'PGY未到'], e.status) +
      '<label>病人數</label><input name="patients" inputmode="numeric" value="' + esc(e.patients === null ? '' : e.patients) + '"><label>原因</label><input name="reason" placeholder="例如：換班後選錯主治"></div>' +
      '<p class="small muted">分數與回饋內容不能改；更正會留在「修改紀錄」。</p>';
    modal('更正評量（' + ED.md(e.date) + ' ' + e.pgy + '）', body, [{ label: '取消', ghost: true, value: false }, { label: '儲存更正', value: 'form' }]).then(function (f) {
      if (!f) return;
      var fields = {};
      ['date', 'code', 'att', 'pgy', 'status', 'patients'].forEach(function (k) { var old = k === 'patients' ? (e.patients === null ? '' : String(e.patients)) : String(e[k]); if (String(f[k]).trim() !== old) fields[k] = String(f[k]).trim(); });
      if (!Object.keys(fields).length) { ED.toast('沒有變更'); return; }
      adm('editEval', { id: id, fields: fields, reason: f.reason }).then(function () { S.evals = null; vEvals(); ED.toast('已更正'); }, function (er) { ED.toast(er.message); });
    });
  }

  /* ---------- 進度：每位主治／PGY 每一班的評量與病人數 ---------- */
  var PS = {   // 狀態 → [樣式, 符號, 說明]
    done: ['p-done', '', '已評'], late: ['p-late', '', '逾期送出'], fill: ['p-fill', '?', '已評，病人數待補'], miss: ['p-miss', '✗', '未評（已過期限）'],
    wait: ['p-wait', '…', '待評（還在期限內）'], na: ['p-na', '–', 'PGY 未到／由他人評／互動太少'], soon: ['p-soon', '', '還沒到'], none: ['p-none', '無', '班表上找不到同代號主治'] };
  function pclass(r) {
    if (r.status === '已評' || r.status === '逾期') return r.patients === null || r.patients === undefined ? 'fill' : (r.status === '逾期' ? 'late' : 'done');
    return { '未評': 'miss', '待評': 'wait', '未開始': 'soon', '無對應主治': 'none' }[r.status] || 'na';
  }
  // PGY 視角：同一班有好幾位主治時，合成一格（有人評了就算已評）
  function pgyShift(arr) {
    var ev = arr.filter(function (r) { return r.status === '已評' || r.status === '逾期'; });
    var pick = ev.filter(function (r) { return r.patients !== null && r.patients !== undefined; })[0] || ev[0];
    if (!pick) ['互動太少', '未評', '待評', 'PGY未到', '由他人評', '無對應主治', '未開始'].some(function (st) { pick = arr.filter(function (r) { return r.status === st; })[0]; return !!pick; });
    pick = pick || arr[0];
    return { pgy: pick.pgy, grade: pick.grade, date: pick.date, wd: pick.wd, code: pick.code, status: pick.status, patients: pick.patients, id: pick.id, att: pick.att,
      atts: arr.map(function (r) { return r.att; }).filter(Boolean) };
  }
  function progGroups(R, byAtt) {
    var g = {};
    if (byAtt) R.rows.forEach(function (r) { if (r.att) (g[r.att] = g[r.att] || []).push(r); });
    else {
      var sh = {}; R.rows.forEach(function (r) { var k = r.pgy + '|' + r.date + '|' + r.code; (sh[k] = sh[k] || []).push(r); });
      Object.keys(sh).forEach(function (k) { var x = pgyShift(sh[k]); (g[x.pgy] = g[x.pgy] || []).push(x); });
    }
    return g;
  }
  function progStats(rows, hours) {
    var c = function (k) { return rows.filter(function (r) { return pclass(r) === k; }).length; };
    var withN = rows.filter(function (r) { return (r.status === '已評' || r.status === '逾期') && r.patients !== null && r.patients !== undefined; });
    var sum = withN.reduce(function (t, r) { return t + r.patients; }, 0), avg = withN.length ? sum / withN.length : null;
    return { shifts: rows.length, done: c('done') + c('late') + c('fill'), fill: c('fill'), miss: c('miss'), wait: c('wait'), n: withN.length,
      avg: avg === null ? null : Math.round(avg * 10) / 10, pph: avg === null ? null : Math.round(avg / hours * 100) / 100 };
  }
  function vProg() {
    var m = S.progMonth || now();
    if (!S.prog || S.prog.month !== m) {
      view('<p class="muted">整理中…</p>');
      adm('progress', { month: m }).then(function (d) { S.prog = d; vProg(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.prog, byAtt = S.progView !== 'pgy', G = progGroups(R, byAtt), names = Object.keys(G);
    var stat = {}; names.forEach(function (n) { stat[n] = progStats(G[n], R.hours); });
    if (S.progTodo) names = names.filter(function (n) { return stat[n].miss || stat[n].fill; });
    names.sort(function (a, b) { return byAtt ? a.localeCompare(b, 'zh-Hant') : ((G[a][0].grade < G[b][0].grade ? 1 : G[a][0].grade > G[b][0].grade ? -1 : 0) || a.localeCompare(b, 'zh-Hant')); });
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(R.months.indexOf(m) >= 0 ? R.months : [m].concat(R.months), m, 'progmonth') + '</label>' +
      '<div class="chips seg"><button type="button" class="chip" data-act="progview" data-v="att" aria-pressed="' + byAtt + '">依主治</button><button type="button" class="chip" data-act="progview" data-v="pgy" aria-pressed="' + !byAtt + '">依 PGY</button></div>' +
      '<button type="button" class="chip" data-act="progtodo" aria-pressed="' + !!S.progTodo + '">只看有待補的</button></div>';
    h += '<p class="small muted">每一格是一班（有帶 PGY 的班）：數字＝已評、當班病人數；<b>?</b>＝已評但病人數待補（點一下可以補）；<b>✗</b>＝下班超過 ' + R.deadline + ' 小時還沒評；<b>…</b>＝還在期限內。PPH＝平均每班病人數 ÷ ' + R.hours + ' 小時' +
      (R.target ? '，目標 ' + R.target : '') + '（「設定」可改）。</p>';
    h += '<div class="p-legend small">' + ['done', 'late', 'fill', 'miss', 'wait', 'na'].concat(byAtt ? [] : ['none']).map(function (k) { return '<span><i class="pc ' + PS[k][0] + '">' + (k === 'done' || k === 'late' ? '12' : PS[k][1]) + '</i>' + PS[k][2] + '</span>'; }).join('') + '</div>';
    if (!names.length) { view(h + '<p class="empty">' + (S.progTodo ? '沒有待補的班。' : '這個月沒有帶 PGY 的班。') + '</p>'); return; }
    var y = +m.slice(0, 4), mo = +m.slice(5, 7), WD = '日一二三四五六';
    var days = []; for (var d = 1; d <= R.days; d++) days.push({ d: d, w: new Date(y, mo - 1, d).getDay() });
    h += '<div class="scroll"><table class="prog"><thead><tr><th class="nm">' + (byAtt ? '主治' : 'PGY') + '</th>' +
      '<th class="n">班數</th><th class="n">已評</th><th class="n">未評</th><th class="n">待補<br>病人數</th><th class="n">平均<br>病人數</th><th class="n last">PPH</th>' +
      days.map(function (x) { return '<th class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '">' + x.d + '<small>' + WD.charAt(x.w) + '</small></th>'; }).join('') + '</tr></thead><tbody>';
    names.forEach(function (n) {
      var rows = G[n], st = stat[n], byDay = {};
      rows.forEach(function (r) { var dd = +r.date.slice(8, 10); (byDay[dd] = byDay[dd] || []).push(r); });
      h += '<tr><th class="nm">' + esc(n) + (byAtt ? '' : ' <small>' + esc(rows[0].grade || 'PGY') + '</small>') + '</th>' +
        '<td class="n">' + st.shifts + '</td><td class="n">' + st.done + '</td><td class="n' + (st.miss ? ' warn' : '') + '">' + st.miss + '</td><td class="n' + (st.fill ? ' warn' : '') + '">' + st.fill + '</td>' +
        '<td class="n">' + (st.avg === null ? '—' : st.avg) + '</td><td class="n last' + (R.target && st.pph !== null && st.pph < R.target ? ' below' : '') + '">' + (st.pph === null ? '—' : st.pph) + '</td>' + days.map(function (x) {
        var arr = byDay[x.d]; if (!arr) return '<td class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '"></td>';
        return '<td class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '">' + arr.map(function (r) {
          var k = pclass(r), txt = k === 'done' || k === 'late' ? r.patients : PS[k][1];
          var tip = ED.md(r.date) + '（' + r.wd + '）' + r.code + '　' + (byAtt ? r.pgy : (r.atts && r.atts.length ? '主治 ' + r.atts.join('、') : '')) + '：' + (k === 'done' || k === 'late' ? PS[k][2] + '，病人 ' + r.patients + '（PPH ' + Math.round(r.patients / R.hours * 100) / 100 + '）' : r.status === '由他人評' ? '由 ' + (r.by || '別的主治') + ' 評' : PS[k][2]);
          var click = r.id && (k === 'fill' || k === 'done' || k === 'late');
          return '<' + (click ? 'button type="button" data-act="progcell" data-v="' + esc(r.id) + '"' : 'span') + ' class="pc ' + PS[k][0] + '" data-tip="' + esc(tip + (click ? '　（點一下改病人數）' : '')) + '" aria-label="' + esc(tip) + '">' + esc(txt) + '</' + (click ? 'button' : 'span') + '>';
        }).join('') + '</td>';
      }).join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    // 待補清單：未評（已過期限）、病人數待補
    var todo = [];
    names.forEach(function (n) { G[n].forEach(function (r) { var k = pclass(r); if (k === 'miss' || k === 'fill') todo.push({ who: n, r: r, k: k }); }); });
    h += '<h3>待補清單（' + todo.length + '）</h3>';
    if (!todo.length) h += '<p class="empty">沒有待補的班。</p>';
    else {
      var by = {}; todo.forEach(function (x) { (by[x.who] = by[x.who] || []).push(x); });
      h += '<div class="todo">' + Object.keys(by).map(function (n) {
        return '<p><b>' + esc(n) + '</b>　' + by[n].map(function (x) { return '<span class="' + PS[x.k][0] + '-t">' + esc(ED.md(x.r.date) + ' ' + x.r.code + ' ' + (byAtt ? x.r.pgy : (x.r.atts || []).join('、')) + '（' + (x.k === 'miss' ? '未評' : '病人數待補') + '）') + '</span>'; }).join('、') + '</p>';
      }).join('') + '</div><button type="button" class="btn ghost" data-act="progcopy">複製待補清單</button>';
    }
    S.progTodoList = todo;
    view(h); bindTips();
  }
  function copyTodo() {
    var byAtt = S.progView !== 'pgy', lines = {};
    (S.progTodoList || []).forEach(function (x) { (lines[x.who] = lines[x.who] || []).push(ED.md(x.r.date) + ' ' + x.r.code + ' ' + (byAtt ? x.r.pgy : (x.r.atts || []).join('、')) + '（' + (x.k === 'miss' ? '未評' : '病人數待補') + '）'); });
    var text = Object.keys(lines).map(function (n) { return n + '：' + lines[n].join('、'); }).join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { ED.toast('已複製，可以貼到群組提醒'); }, function () { ED.toast('複製失敗'); }); else ED.toast('這個瀏覽器不能自動複製');
  }
  function fillPatients(id) {
    var r = (S.prog.rows || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
    modal('病人數：' + ED.md(r.date) + ' ' + r.code + ' ' + r.pgy, '<p class="small muted">主治 ' + esc(r.att) + '。只改病人數，會留在「修改紀錄」。</p><input name="n" inputmode="numeric" value="' + esc(r.patients === null ? '' : r.patients) + '" placeholder="0–99" style="width:120px">',
      [{ label: '取消', ghost: true, value: false }, { label: '儲存', value: 'form' }]).then(function (f) {
      if (!f) return;
      adm('setPatients', { id: id, patients: String(f.n).trim() }).then(function () { S.prog = null; S.rep = null; S.pr = null; S.evals = null; vProg(); ED.toast('已儲存病人數'); }, function (er) { ED.toast(er.message); });
    });
  }

  /* ---------- 補助 ---------- */
  function vReport() {
    var m = S.repMonth || now();
    if (!S.rep || S.rep.month !== m) {
      view('<p class="muted">計算中…</p>');
      adm('report', { month: m }).then(function (d) { S.rep = d; vReport(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.rep, rows = R.summary.slice();
    var tot = { shifts: 0, expected: 0, done: 0, late: 0, missing: 0, pending: 0, low: 0, absent: 0, byOther: 0, outside: 0, units: 0, amount: 0, patients: 0, patShifts: 0 };
    rows.forEach(function (r) { Object.keys(tot).forEach(function (k) { tot[k] += r[k] || 0; }); });
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'repmonth') + '</label><button type="button" class="btn" data-act="repxlsx"' + (rows.length ? '' : ' disabled') + '>下載 Excel（彙總＋逐筆明細）</button></div>';
    h += '<p class="small">補助份數＝下班後 ' + R.deadline + ' 小時內完成的 PGY 評量' + (R.lateCounts ? '，<b>含逾期送出</b>' : '（逾期不算）') + (R.perUnit !== null ? '；每份 ' + R.perUnit + ' 元' : '；每份金額沒有設定（「設定」可填）') + '。「互動太少」不算完成；PGY 沒跟到、或同一班已由別的主治評過，不列入應評。</p>';
    if (!rows.length) { view(h + '<p class="empty">這個月沒有帶 PGY 的班。</p>'); return; }
    var cols = [['name', '主治'], ['shifts', '帶 PGY 班數'], ['expected', '應評'], ['done', '已評'], ['late', '逾期'], ['missing', '未評'], ['pending', '待評'], ['low', '互動太少'], ['absent', 'PGY 未到'], ['byOther', '由他人評'], ['outside', '班表外'], ['rate', '完成率'], ['units', '補助份數']]
      .concat(R.perUnit !== null ? [['amount', '金額（元）']] : []).concat([['patients', '病人數合計'], ['patShifts', '有病人數的班'], ['patAvg', '平均病人數'], ['pph', 'PPH']]);
    h += '<div class="scroll"><table class="ad-tb rep"><thead><tr>' + cols.map(function (c) { return '<th' + (c[0] === 'name' ? '' : ' class="n"') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr>' + cols.map(function (c) {
        var v = r[c[0]];
        if (c[0] === 'name') return '<td class="nm">' + esc(v) + (r.pid ? ' <span class="small muted">' + esc(r.pid) + '</span>' : '') + '</td>';
        if (c[0] === 'rate') return '<td class="n">' + (v === null ? '—' : v + '%') + '</td>';
        if (c[0] === 'patAvg' || c[0] === 'pph') return '<td class="n">' + (v === null || v === undefined ? '—' : v) + '</td>';
        return '<td class="n' + ((c[0] === 'missing' || c[0] === 'pending') && v ? ' warn' : '') + (c[0] === 'units' ? ' strong' : '') + '">' + (v === null || v === undefined ? '' : v) + '</td>';
      }).join('') + '</tr>';
    });
    var tAvg = tot.patShifts ? Math.round(tot.patients / tot.patShifts * 10) / 10 : null;
    h += '<tr class="tot">' + cols.map(function (c) { if (c[0] === 'name') return '<td><b>合計</b></td>'; if (c[0] === 'rate') return '<td class="n">' + (tot.expected ? Math.round(tot.done / tot.expected * 1000) / 10 + '%' : '—') + '</td>';
      if (c[0] === 'patAvg') return '<td class="n"><b>' + (tAvg === null ? '—' : tAvg) + '</b></td>'; if (c[0] === 'pph') return '<td class="n"><b>' + (tAvg === null ? '—' : Math.round(tAvg / R.hours * 100) / 100) + '</b></td>';
      return '<td class="n"><b>' + tot[c[0]] + '</b></td>'; }).join('') + '</tr>';
    view(h + '</tbody></table></div>');
  }
  function reportXlsx() {
    var R = S.rep;
    var head = ['主治', '人事號', '帶 PGY 班數', '應評', '已評（期限內）', '逾期', '未評', '待評', '互動太少', 'PGY 未到', '由他人評', '班表外', '完成率（%）', '補助份數'].concat(R.perUnit !== null ? ['金額（元）'] : []).concat(['病人數合計', '有病人數的班', '平均病人數', 'PPH']);
    var sum = [head].concat(R.summary.map(function (r) {
      return [r.name, r.pid, r.shifts, r.expected, r.done, r.late, r.missing, r.pending, r.low, r.absent, r.byOther, r.outside, r.rate === null ? '' : r.rate, r.units].concat(R.perUnit !== null ? [r.amount] : [])
        .concat([r.patients, r.patShifts, r.patAvg === null ? '' : r.patAvg, r.pph === null ? '' : r.pph]);
    }));
    var det = [['主治', '日期', '星期', '班別', '時段', 'PGY', '年級', '狀態', '由誰評', '班表外', '算補助', '病人數', 'PPH', '送出時間']].concat(R.details.map(function (d) {
      return [d.att, d.date, d.wd, d.code, d.period, d.pgy, d.grade, d.status, d.by, d.outside ? '是' : '', d.counts ? '是' : '', d.patients === null ? '' : d.patients, d.pph === null ? '' : d.pph, d.ts];
    }));
    var note = [['說明'], ['月份：' + R.month], ['補助份數＝下班後 ' + R.deadline + ' 小時內完成的 PGY 評量' + (R.lateCounts ? '（含逾期）' : '（逾期不算）')], ['「互動太少」不算完成；「PGY 未到」「由他人評」不列入應評'], ['PPH＝病人數 ÷ 每班 ' + R.hours + ' 小時（設定「PPH：每班計算時數」）'], ['匯出時間：' + new Date().toLocaleString('zh-TW')]];
    xlsxDownload('補助_' + R.month + '.xlsx', [{ name: '主治彙總', rows: sum }, { name: '逐筆明細', rows: det }, { name: '說明', rows: note }]);
  }

  /* ---------- PGY 分析（圖表＋判讀） ---------- */
  function vPgy() {
    var m = S.prMonth || now();
    if (!S.pr || S.pr.month !== m) {
      view('<p class="muted">分析中…</p>');
      adm('pgyReport', { month: m }).then(function (d) { S.pr = d; vPgy(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.pr, h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(R.months.indexOf(m) >= 0 ? R.months : [m].concat(R.months), m, 'prmonth') + '</label>' +
      (S.prSel ? '<button type="button" class="btn ghost" data-act="prback">← 全部 PGY</button>' : '') + '</div>';
    if (!R.pgys.length) { view(h + '<p class="empty">這個月沒有 PGY 的評量。</p>'); return; }
    var P = S.prSel && R.pgys.filter(function (p) { return p.name === S.prSel; })[0];
    if (P) { view(h + pgyDetail(P, R)); bindTips(); return; }
    h += '<p class="small muted">規則（設計規劃）：每題至少 2 筆才下結論；出現 1 分或平均 ≤ 2.5＝需要加強 ▼；平均 ≥ 3.75＝表現不錯 ▲；必問題最後 3 筆比最前 3 筆高或低 0.5 以上＝進步或退步。點 PGY 看詳細。</p>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>PGY</th><th class="n">評量</th><th class="n">必問題平均</th><th class="n">最近</th><th>趨勢</th><th class="n">需要加強</th><th class="n">表現不錯</th><th class="n">需要關注</th><th class="n">平均病人數</th><th class="n">PPH</th></tr></thead><tbody>' +
      R.pgys.map(function (p) {
        return '<tr class="click" data-act="prsel" data-v="' + esc(p.name) + '"><td class="nm"><a href="#" data-act="prsel" data-v="' + esc(p.name) + '">' + esc(p.name) + '</a> ' + ED.badge(p.grade || 'PGY') + '</td><td class="n">' + p.evals + (p.other ? '<span class="small muted">＋' + p.other + '</span>' : '') + '</td>' +
          '<td class="n">' + (p.e0 === null ? '—' : p.e0) + '</td><td class="n">' + (p.e0last === null ? '—' : p.e0last) + '</td><td>' + esc(p.trend || (p.evals ? '未滿 4 筆' : '')) + '</td>' +
          '<td class="n' + (p.need ? ' warn' : '') + '">' + p.need + '</td><td class="n">' + p.good + '</td><td class="n' + (p.flags ? ' warn' : '') + '">' + p.flags + '</td>' +
          '<td class="n">' + (p.patAvg === null || p.patAvg === undefined ? '—' : p.patAvg) + (p.patMissing ? '<span class="small muted">（' + p.patMissing + ' 班待補）</span>' : '') + '</td>' +
          '<td class="n' + (R.target && p.pph !== null && p.pph !== undefined && p.pph < R.target ? ' below' : '') + '">' + (p.pph === null || p.pph === undefined ? '—' : p.pph) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    h += '<h3>各題平均（計畫主持人總表）</h3>' + heatmap(R) + legend();
    view(h); bindTips();
  }
  function legend() {
    return '<div class="lv-legend small">' + ['需要加強', '符合預期', '表現不錯', '資料不足'].map(function (k) { return '<span><i class="sw ' + LV[k].c + '"></i>' + k + (LV[k].g ? ' ' + LV[k].g : '') + '</span>'; }).join('') + '<span class="muted">格子裡是平均分數；不到 2 筆不著色</span></div>';
  }
  function heatmap(R) {
    var h = '<div class="scroll"><table class="heat"><thead><tr><th>PGY</th>' + R.items.map(function (it) { return '<th title="' + esc(it.title) + '">' + esc(it.code) + '</th>'; }).join('') + '</tr></thead><tbody>';
    R.pgys.forEach(function (p) {
      var by = {}; p.analysis.items.forEach(function (it) { by[it.code] = it; });
      h += '<tr><th class="nm">' + esc(p.name) + '</th>' + R.items.map(function (x) {
        var it = by[x.code];
        if (!it || !it.n) return '<td class="lv-none" data-tip="' + esc(p.name + '・' + x.title + '：還沒評') + '">·</td>';
        var lv = LV[it.level];
        return '<td class="' + lv.c + '" tabindex="0" data-tip="' + esc(p.name + '・' + x.code + ' ' + x.title + '：平均 ' + it.mean + '（' + it.n + ' 筆，' + it.min + '–' + it.max + '）' + it.level) + '">' + (Math.round(it.mean * 10) / 10) + (lv.g ? '<small>' + lv.g + '</small>' : '') + '</td>';
      }).join('') + '</tr>';
    });
    return h + '</tbody></table></div>';
  }
  function pgyDetail(P, R) {
    var A = P.analysis, h = '<h2 style="margin:6px 0">' + esc(P.name) + ' ' + ED.badge(P.grade || 'PGY') + (P.pid ? ' <span class="small muted">' + esc(P.pid) + '</span>' : '') + '</h2>';
    h += '<div class="card an">' + A.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
    if (A.need.length) h += '<p class="an-h need">需要加強 ▼</p><ul>' + A.need.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
    if (A.good.length) h += '<p class="an-h good">表現不錯 ▲</p><ul>' + A.good.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
    if (A.ok.length) h += '<p class="an-h">符合預期</p><p class="small">' + A.ok.map(esc).join('、') + '</p>';
    if (A.thin.length) h += '<p class="an-h">還需要觀察（不到 2 筆）</p><p class="small">' + A.thin.map(esc).join('、') + '</p>';
    if (A.notYet.length) h += '<p class="an-h">這個月還沒評到</p><p class="small">' + A.notYet.map(esc).join('、') + '</p>';
    if (A.hard.length) h += '<p class="an-h">常被跳過（不容易觀察）</p><p class="small">' + A.hard.map(esc).join('、') + '</p>';
    h += '</div><div class="charts">';
    h += '<section class="chart"><h3>下一班的監督程度（必問題）</h3>' + chartE0(A.series) + '</section>';
    var LD = A.load || {};
    h += '<section class="chart"><h3>每班病人數</h3><p class="small muted">' + (LD.avg !== null && LD.avg !== undefined ? '平均 ' + LD.avg + ' 人／班、PPH ' + LD.pph : '還沒有病人數') + (R.target ? '（目標 PPH ' + R.target + '＝每班 ' + Math.round(R.target * R.hours * 10) / 10 + ' 人）' : '') +
      (LD.missing ? '；' + LD.missing + ' 班病人數待補' : '') + '</p>' + chartPatients(A.patients, R.target ? R.target * R.hours : null) + '</section>';
    h += '<section class="chart full"><h3>各題表現</h3><p class="small muted">點＝平均，橫線＝最低到最高，右邊是筆數與判讀。</p>' + chartItems(A.items.filter(function (it) { return it.n || it.rotate || it.fixed; })) + '</section></div>';
    h += '<h3>文字回饋</h3>' + (A.texts.length ? A.texts.map(function (t) {
      return '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(t.date)) + ' ' + esc(t.code) + '</b><span>' + esc(t.att) + '</span></div><div class="fb-tx">' + (t.good ? '<p><span>做得好</span>' + esc(t.good) + '</p>' : '') + (t.better ? '<p><span>下次可以更好</span>' + esc(t.better) + '</p>' : '') + '</div>' +
        (t.flag || t.pdNote ? '<p class="small warn" style="margin:8px 0 0"><b>🔒 ' + (t.flag ? '需要關注 ' : '') + '</b>' + esc(t.pdNote) + '</p>' : '') + '</article>';
    }).join('') : '<p class="empty">還沒有文字回饋。</p>');
    return h;
  }
  /* 圖：手刻 SVG；顏色只用來輔助，每個點都有文字／數字 */
  function svgText(x, y, t, a, cls) { return '<text x="' + x + '" y="' + y + '"' + (a ? ' text-anchor="' + a + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '>' + esc(t) + '</text>'; }
  function chartE0(series) {
    if (!series.length) return '<p class="empty">還沒有評量。</p>';
    var W = 520, Hh = 230, L = 34, Rm = 112, T = 14, B = 34, n = series.length;
    var x = function (i) { return L + (n === 1 ? (W - L - Rm) / 2 : i * (W - L - Rm) / (n - 1)); }, y = function (v) { return T + (5 - v) * (Hh - T - B) / 4; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="' + W + '" height="' + Hh + '" class="cv" role="img" aria-label="必問題分數依時間">';
    for (var v = 1; v <= 5; v++) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/>' + svgText(L - 8, y(v) + 4, v, 'end', 'ax');
    [[3, 'PGY 常態 3'], [4, '離開急診前目標 4']].forEach(function (r) { s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(r[0]) + '" y2="' + y(r[0]) + '" class="ref"/>' + svgText(W - Rm + 6, y(r[0]) + 4, r[1], 'start', 'refl'); });
    s += '<polyline class="ln" points="' + series.map(function (p, i) { return x(i) + ',' + y(p.s); }).join(' ') + '"/>';
    series.forEach(function (p, i) {
      s += '<g class="pt" tabindex="0" data-tip="' + esc(ED.md(p.date) + ' ' + p.code + (p.att ? '・' + p.att : '') + '：' + p.s + ' 分') + '"><circle cx="' + x(i) + '" cy="' + y(p.s) + '" r="12" class="hit"/><circle cx="' + x(i) + '" cy="' + y(p.s) + '" r="5" class="dot"/></g>';
      if (n <= 12 || i === 0 || i === n - 1) s += svgText(x(i), Hh - 12, ED.md(p.date), 'middle', 'ax');
    });
    var last = series[n - 1]; s += svgText(x(n - 1), y(last.s) - 10, last.s, 'middle', 'val');
    return s + '</svg>';
  }
  function chartItems(items) {
    if (!items.length) return '<p class="empty">還沒有評量。</p>';
    var W = 1000, rowH = 30, L = 230, Rm = 170, T = 24, Hh = T + items.length * rowH + 8;
    var x = function (v) { return L + (v - 1) * (W - L - Rm) / 4; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="' + W + '" height="' + Hh + '" class="cv" role="img" aria-label="各題平均與範圍">';
    for (var v = 1; v <= 5; v++) s += '<line x1="' + x(v) + '" x2="' + x(v) + '" y1="' + (T - 6) + '" y2="' + (Hh - 6) + '" class="grid"/>' + svgText(x(v), T - 10, v, 'middle', 'ax');
    items.forEach(function (it, i) {
      var cy = T + i * rowH + rowH / 2, lv = LV[it.level];
      s += svgText(8, cy + 4, it.code + ' ' + (it.title.length > 15 ? it.title.slice(0, 15) + '…' : it.title), 'start', 'lab');
      if (it.n) {
        s += '<g class="pt ' + lv.c + '" tabindex="0" data-tip="' + esc(it.code + ' ' + it.title + '：平均 ' + it.mean + '，' + it.min + '–' + it.max + '，' + it.n + ' 筆，' + it.level + (it.raterNote ? '（' + it.raterNote + '）' : '')) + '">' +
          (it.max > it.min ? '<line x1="' + x(it.min) + '" x2="' + x(it.max) + '" y1="' + cy + '" y2="' + cy + '" class="rng"/>' : '') +
          '<rect x="' + (L - 4) + '" y="' + (cy - rowH / 2) + '" width="' + (W - L - Rm + 8) + '" height="' + rowH + '" class="hit"/><circle cx="' + x(it.mean) + '" cy="' + cy + '" r="6" class="dot"/></g>';
      }
      s += svgText(W - Rm + 26, cy + 4, it.n ? it.n + ' 筆・' + it.level + (lv.g ? ' ' + lv.g : '') : '還沒評', 'start', 'lab' + (it.n ? '' : ' mu'));
    });
    return s + '</svg>';
  }
  function chartPatients(list, goal) {
    var pts = list.filter(function (p) { return p.n !== null && p.n !== undefined; });
    if (!pts.length) return '<p class="empty">還沒有病人數。</p>';
    var W = 520, Hh = 230, L = 34, Rm = goal ? 64 : 10, T = 18, B = 30, max = Math.max(5, goal || 0, Math.max.apply(null, pts.map(function (p) { return p.n; })));
    var top = Math.ceil(max / 5) * 5, band = (W - L - Rm) / pts.length, bw = Math.min(24, band * 0.6);
    var y = function (v) { return T + (top - v) * (Hh - T - B) / top; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" width="' + W + '" height="' + Hh + '" class="cv" role="img" aria-label="每班病人數">';
    for (var v = 0; v <= top; v += top / 5) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/>' + svgText(L - 6, y(v) + 4, v, 'end', 'ax');
    var mx = Math.max.apply(null, pts.map(function (p) { return p.n; }));
    pts.forEach(function (p, i) {
      var cx = L + band * i + band / 2, h0 = Math.max(0, (Hh - B) - y(p.n)), r = Math.min(4, h0);
      var path = 'M' + (cx - bw / 2) + ',' + (Hh - B) + ' V' + (y(p.n) + r) + ' Q' + (cx - bw / 2) + ',' + y(p.n) + ' ' + (cx - bw / 2 + r) + ',' + y(p.n) + ' H' + (cx + bw / 2 - r) + ' Q' + (cx + bw / 2) + ',' + y(p.n) + ' ' + (cx + bw / 2) + ',' + (y(p.n) + r) + ' V' + (Hh - B) + ' Z';
      s += '<g class="pt" tabindex="0" data-tip="' + esc(ED.md(p.date) + ' ' + p.code + '：' + p.n + ' 位病人') + '"><rect x="' + (cx - band / 2) + '" y="' + T + '" width="' + band + '" height="' + (Hh - B - T) + '" class="hit"/><path d="' + path + '" class="bar"/></g>';
      if (p.n === mx) s += svgText(cx, y(p.n) - 6, p.n, 'middle', 'val');
      if (pts.length <= 12 || i === 0 || i === pts.length - 1) s += svgText(cx, Hh - 12, ED.md(p.date), 'middle', 'ax');
    });
    if (goal) s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y(goal) + '" y2="' + y(goal) + '" class="ref goal"/>' + svgText(W - Rm + 6, y(goal) + 4, '目標 ' + Math.round(goal * 10) / 10, 'start', 'refl');
    return s + '</svg>';
  }
  function bindTips() {
    var tip = document.getElementById('tip'), pane = document.getElementById('pane');
    if (!tip || !pane) return;
    var show = function (el, x, y) { tip.textContent = el.getAttribute('data-tip'); tip.hidden = false; tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, x + 12) + 'px'; tip.style.top = (y + 14) + 'px'; };
    pane.onpointermove = function (e) { var el = e.target.closest ? e.target.closest('[data-tip]') : null; if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; };
    pane.onpointerleave = function () { tip.hidden = true; };
    pane.onfocusin = function (e) { var el = e.target.closest ? e.target.closest('[data-tip]') : null; if (!el) return; var r = el.getBoundingClientRect(); show(el, r.left, r.bottom); };
    pane.onfocusout = function () { tip.hidden = true; };
  }

  /* ---------- 需要關注 ---------- */
  function vAttn() {
    if (!S.attn) {
      view('<p class="muted">讀取中…</p>');
      adm('attention').then(function (d) { S.attn = d.list; vAttn(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var L = S.attn.filter(function (x) { return S.attnF === '全部' || x.handled === S.attnF; });
    var cnt = {}; S.attn.forEach(function (x) { cnt[x.handled] = (cnt[x.handled] || 0) + 1; });
    var h = '<p class="small muted">主治勾「需要關注」或寫「給計畫主持人」的評量都在這裡（最近 ' + '12 個月），PGY 看不到。可以記錄處理情形。</p><div class="chips" style="margin:8px 0">' +
      ['未處理', '處理中', '已處理', '全部'].map(function (k) { return '<button type="button" class="chip" data-act="attnf" data-v="' + k + '" aria-pressed="' + (S.attnF === k) + '">' + k + ' ' + (k === '全部' ? S.attn.length : (cnt[k] || 0)) + '</button>'; }).join('') + '</div>';
    if (!L.length) { view(h + '<p class="empty">沒有' + (S.attnF === '全部' ? '' : S.attnF + '的') + '項目。</p>'); return; }
    h += L.map(function (x) {
      return '<article class="fb attn" data-id="' + esc(x.id) + '"><div class="fb-h"><b>' + esc(ED.md(x.date)) + ' ' + esc(x.code) + '　' + esc(x.pgy) + '</b><span>主治 ' + esc(x.att) + '</span>' + ED.status(x.status === '已評' && x.late ? '逾期' : x.status) + (x.e0 ? '<span>必問題 ' + x.e0 + ' 分</span>' : '') + '<span class="pill ' + (x.handled === '已處理' ? '' : 'hot') + '">' + esc(x.handled) + '</span></div>' +
        '<p class="warn" style="margin:8px 0 4px"><b>🔒 ' + (x.flag ? '需要關注　' : '') + '</b>' + esc(x.pdNote || '') + '</p>' +
        (x.good || x.better ? '<div class="fb-tx">' + (x.good ? '<p><span>做得好</span>' + esc(x.good) + '</p>' : '') + (x.better ? '<p><span>下次可以更好</span>' + esc(x.better) + '</p>' : '') + '</div>' : '') +
        '<div class="row" style="margin-top:10px;align-items:flex-end"><label class="fld"><span>處理狀態</span><select data-x="status">' + ['未處理', '處理中', '已處理'].map(function (k) { return '<option' + (k === x.handled ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld" style="flex:1 1 260px"><span>處理紀錄</span><input data-x="note" value="' + esc(x.handleNote || '') + '" placeholder="例如：12/12 已約談，排班調整"></label><button type="button" class="btn" data-act="saveattn">儲存</button></div></article>';
    }).join('');
    view(h);
  }

  /* ---------- 設定 ---------- */
  function vSet() {
    if (!S.settings) { view('<p class="muted">讀取設定…</p>'); adm('settings').then(function (d) { S.settings = d.settings; vSet(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); }); return; }
    var h = '<form id="setf" class="card" autocomplete="off"><div class="ad-set">';
    S.settings.forEach(function (s) {
      if (s.key === 'UGY最後同步') return;
      var id = 'set-' + ED.hash(s.key);
      h += '<label for="' + id + '">' + esc(s.key) + '</label><input id="' + id + '" name="' + esc(s.key) + '" value="' + esc(s.value) + '"' + (/密碼$/.test(s.key) ? ' class="mono"' : '') + '><small>' + esc(s.note) + '</small>';
    });
    h += '</div><div class="row" style="margin-top:12px"><button class="btn" type="submit">儲存設定</button></div></form>';
    view(h);
    document.getElementById('setf').onsubmit = function (e) {
      e.preventDefault();
      var vals = {}, old = {}; S.settings.forEach(function (s) { old[s.key] = String(s.value); });
      Array.prototype.forEach.call(e.target.elements, function (el) { if (el.name && String(el.value).trim() !== old[el.name]) vals[el.name] = el.value.trim(); });
      if (!Object.keys(vals).length) { ED.toast('沒有變更'); return; }
      adm('setSettings', { values: vals }).then(function (d) {
        S.settings = d.settings; setBoot(d.boot); S.rep = null;
        if (vals[S.role + '密碼']) { S.rp = vals[S.role + '密碼']; ss('rp', S.rp); }
        ED.toast('已儲存 ' + Object.keys(vals).length + ' 項'); vSet();
      }, function (er) { ED.toast(er.message); });
    };
  }

  /* ---------- 事件 ---------- */
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t || t.tagName === 'SELECT' || t.tagName === 'INPUT') return;
    var act = t.getAttribute('data-act'), v = t.getAttribute('data-v');
    if (t.tagName === 'A') e.preventDefault();
    if (act === 'tab') { S.tab = v; draw(); }
    else if (act === 'logout') logout();
    else if (act === 'pk') { S.pk = v; vPeople(); }
    else if (act === 'progview') { S.progView = v; vProg(); }
    else if (act === 'progtodo') { S.progTodo = !S.progTodo; vProg(); }
    else if (act === 'progcell') fillPatients(v);
    else if (act === 'progcopy') copyTodo();
    else if (act === 'upload') doUpload();
    else if (act === 'sync') {
      S.busy = true; pane();
      adm('syncUgy').then(function (d) {
        S.busy = false; setBoot(d.boot); S.lk = null; pane();
        ED.toast('UGY 班表：讀到 ' + d.result.months.length + ' 個月' + (d.result.changed.length ? '，更新 ' + d.result.changed.map(ED.monthLabel).join('、') : '，沒有變更'));
        warnBox(d.result.warnings);
      }, function (er) { S.busy = false; pane(); ED.toast(er.message); });
    } else if (act === 'check') {
      adm('check', { month: v }).then(function (d) { S.check = d; vSched(); var el = document.getElementById('checkres'); if (el && el.scrollIntoView) el.scrollIntoView(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'delmonth') {
      confirmBox('刪除' + ED.monthLabel(v) + '班表', '只刪除班表與配對，已經送出的評量紀錄會保留。', '刪除', true).then(function (yes) {
        if (!yes) return;
        adm('deleteMonth', { month: v }).then(function (d) { setBoot(d.boot); S.check = null; S.lk = null; pane(); ED.toast('已刪除'); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'lkview') { S.lkView = v; vLookup(); }
    else if (act === 'copylink') {
      var p = person(t.closest('tr').getAttribute('data-name'));
      if (navigator.clipboard) navigator.clipboard.writeText(linkOf(p)).then(function () { ED.toast('已複製 ' + p.name + ' 的個人連結'); }, function () { ED.toast(linkOf(p)); });
      else ED.toast(linkOf(p));
    } else if (act === 'import') {
      var r = parseImport(document.getElementById('imp').value), msg = document.getElementById('impmsg');
      if (r.error) { msg.textContent = r.error; return; }
      msg.textContent = '匯入中…';
      adm('importPeople', { rows: r.rows }).then(function (d) {
        setBoot(d.boot); vPeople();
        ED.toast('更新 ' + d.result.updated + ' 人' + (d.result.missing.length ? '；找不到 ' + d.result.missing.length + ' 人' : ''));
        if (d.result.missing.length) warnBox(['找不到這些人（姓名或人事號和班表不同）：' + d.result.missing.slice(0, 20).join('、') + (d.result.missing.length > 20 ? '…' : '')]);
      }, function (er) { msg.textContent = er.message; });
    } else if (act === 'sendall') {
      var names = S.B.people.filter(function (p) { return p.active && p.email && p.kind === (S.pk === 'pgy' ? 'pgy' : 'att') && (!S.q || p.name.indexOf(S.q) >= 0); }).map(function (p) { return p.name; });
      if (!names.length) { ED.toast('列出的人都沒有 Email'); return; }
      confirmBox('寄出帳號資訊', '寄給 ' + names.length + ' 人（' + names.slice(0, 6).join('、') + (names.length > 6 ? '…' : '') + '）。信裡有網址、人事號與預設密碼的說明。一般 Gmail 帳號每天最多寄約 100 封。', '寄出').then(function (yes) {
        if (!yes) return;
        adm('sendLinks', { names: names }).then(function (d) { ED.toast(d.message); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'cards') {
      adm('qrCards', { month: S.cardMonth || now() }).then(function (d) { S.cards = d; vQr(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'print') window.print();
    else if (act === 'savebank') saveBank();
    else if (act === 'csv') { var mm = S.evals.month; xlsxDownload('評量紀錄_' + mm + '.xlsx', [{ name: mm, rows: evalRows(S.evals.list) }]); }
    else if (act === 'year') {
      var y = (S.evalMonth || now()).slice(0, 4);
      adm('evalsYear', { year: y }).then(function (d) { xlsxDownload('評量紀錄_' + y + '年.xlsx', [{ name: y + '年', rows: evalRows(d.evals) }]); }, function (er) { ED.toast(er.message); });
    } else if (act === 'editev') editEval(v);
    else if (act === 'delev' || act === 'restore') {
      adm(act === 'delev' ? 'deleteEval' : 'restoreEval', { id: v }).then(function () { S.evals = null; S.rep = null; S.pr = null; vEvals(); ED.toast(act === 'delev' ? '已刪除（可復原）' : '已復原'); }, function (er) { ED.toast(er.message); });
    } else if (act === 'repxlsx') reportXlsx();
    else if (act === 'prsel') { S.prSel = v; vPgy(); window.scrollTo(0, 0); }
    else if (act === 'prback') { S.prSel = ''; vPgy(); }
    else if (act === 'attnf') { S.attnF = v; vAttn(); }
    else if (act === 'saveattn') {
      var card = t.closest('[data-id]');
      adm('setAttention', { id: card.getAttribute('data-id'), status: card.querySelector('[data-x=status]').value, note: card.querySelector('[data-x=note]').value }).then(function (d) {
        S.attn = d.list; vAttn(); ED.toast('已儲存');
      }, function (er) { ED.toast(er.message); });
    }
  });
  root.addEventListener('change', function (e) {
    var t = e.target, act = t.getAttribute('data-act'), f = t.getAttribute('data-f');
    if (act === 'file') {
      var file = t.files && t.files[0]; if (!file) return;
      var kind = (root.querySelector('[data-act=kind]') || {}).value || 'auto';
      readFile(file, kind).then(function (u) { S.upload = u; vSched(); }, function (er) { S.upload = { error: er.message }; vSched(); });
    } else if (act === 'umonth') { S.upload.month = t.value; vSched(); }
    else if (act === 'cmonth') { S.cardMonth = t.value; S.cards = null; vQr(); }
    else if (act === 'emonth') { S.evalMonth = t.value; vEvals(); }
    else if (act === 'repmonth') { S.repMonth = t.value; vReport(); }
    else if (act === 'prmonth') { S.prMonth = t.value; S.prSel = ''; vPgy(); }
    else if (act === 'lkmonth') { S.lkMonth = t.value; S.lk = null; vLookup(); }
    else if (act === 'progmonth') { S.progMonth = t.value; vProg(); }
    else if (act === 'regen' && t.value) {
      var nm = t.closest('tr').getAttribute('data-name'), which = t.value, label = { q: 'QR code', t: '個人連結', pw: '密碼（改回預設）' }[which];
      t.value = '';
      confirmBox('重設 ' + nm + ' 的' + label, which === 'q' ? '舊的 QR 卡片會失效，要重新列印。' : which === 't' ? '舊的個人連結會失效，要重新寄一次。' : which === 'pw' ? '他自己設的密碼會清掉，改回預設（分機或初始密碼），所有手機都會登出。' : '沒有分機的人會用新的初始密碼登入。', '重設', true).then(function (yes) {
        if (!yes) return;
        adm(which === 'pw' ? 'resetPw' : 'regen', { name: nm, which: which }).then(function (d) { setBoot(d.boot); vPeople(); ED.toast('已重設 ' + nm + ' 的' + label); }, function (er) { ED.toast(er.message); });
      });
    } else if (f) {
      var tr = t.closest('tr'), name = tr.getAttribute('data-name'), args = { name: name };
      args[f] = t.type === 'checkbox' ? t.checked : t.value.trim();
      if (f === 'role') { delete args.role; if (/^PGY[12]$/.test(t.value)) { args.title = 'PGY'; args.grade = t.value; } else args.title = t.value; f = 'title'; }
      t.disabled = true;
      adm('setPerson', args).then(function (d) { setBoot(d.boot); S.lk = null; vPeople(); ED.toast('已儲存 ' + name + (f === 'title' || f === 'grade' ? '，配對已重算' : '')); },
        function (er) { t.disabled = false; ED.toast(er.message); });
    }
  });
  root.addEventListener('input', function (e) {
    if (e.target.getAttribute('data-act') === 'q') {
      S.q = e.target.value.trim(); clearTimeout(S.qh);
      S.qh = setTimeout(function () { vPeople(); var el = root.querySelector('[data-act=q]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250);
    }
  });
  function doUpload() {
    var u = S.upload; if (!u || S.busy) return;
    S.busy = true; vSched();
    adm('upload', { month: u.month, fileName: u.fileName, b64: u.b64, items: u.items, roster: u.roster }).then(function (d) {
      S.busy = false; S.upload = null; S.lk = null; setBoot(d.boot); vSched();
      ED.toast('已上傳 ' + ED.monthLabel(d.result.month) + '：主治 ' + d.result.attendings + '、學員 ' + d.result.trainees + '（PGY ' + d.result.pgy + '）、配對 ' + d.result.pairs + ' 列');
      warnBox(d.result.warnings);
    }, function (er) { S.busy = false; vSched(); ED.toast(er.message); });
  }
  function saveBank() {
    var rows = [];
    Array.prototype.forEach.call(root.querySelectorAll('tr[data-code]'), function (tr) {
      var r = { code: tr.getAttribute('data-code') };
      Array.prototype.forEach.call(tr.querySelectorAll('[data-bf]'), function (c) { r[c.getAttribute('data-bf')] = c.checked; });
      rows.push(r);
    });
    var k = +root.querySelector('[data-b=k]').value, cool = +root.querySelector('[data-b=cool]').value;
    if (!rows.some(function (r) { return r.enabled && r.rotate && !r.fixed; })) { ED.toast('輪替池至少要有一題'); return; }
    adm('setBank', { rows: rows, k: k, cool: cool }).then(function (d) { S.bank = d.bank; setBoot(d.boot); vBank(); ED.toast('題庫設定已儲存'); }, function (er) { ED.toast(er.message); });
  }
  start();
})();
