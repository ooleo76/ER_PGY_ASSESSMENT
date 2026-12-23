/* 管理頁：計畫主持人／助理（全部）、總醫師（班表、配對查詢、人員職稱、QR 卡片） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app');
  var S = { rp: '', role: '', B: null, tab: '', upload: null, pf: '全部', q: '', bank: null, evals: null, evalMonth: '', cards: null, cardMonth: '', settings: null, check: null, busy: false,
    sw: null, swMonth: '', swRows: [], swNote: '', swCheck: null,
    lk: null, lkMonth: '', lkView: 'att', rep: null, repMonth: '', pr: null, prMonth: '', prSel: '', attn: null, attnF: '未處理', pk: 'att', prog: null, progMonth: '', progView: 'att', progTodo: false, progSub: 'grid', end: null };
  var FULL_TABS = [['home', '總覽'], ['sched', '班表'], ['swap', '調班'], ['lookup', '配對查詢'], ['people', '人員'], ['qr', 'QR 卡片'], ['bank', '題庫'], ['evals', '評量'], ['prog', '進度'], ['report', '補助'], ['pgy', 'PGY 分析'], ['attn', '需要關注'], ['set', '設定']];
  var CHIEF_TABS = [['sched', '班表'], ['swap', '調班'], ['lookup', '配對查詢'], ['people', '人員'], ['qr', 'QR 卡片']];
  var ATT_TITLES = ['主治', '排除'], PGY_TITLES = ['PGY1', 'PGY2', '急診住院醫師', '外訓住院醫師', '牙科Intern', 'UGY', '排除'];
  var KINDS = { VS: '主治', R: '住院醫師', UGY: 'UGY／牙科' };
  var LV = Charts.LV;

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
  function setBootQuiet() { adm('boot').then(function (b) { setBoot(b); pane(); }, function () { /* 讀不到就算了 */ }); }   // 失敗後重讀狀態（例如 UGY 同步失敗的提醒）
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
    if (!bv || ED.sameApi(bv)) return '';
    var older = ED.verLt(bv, ED.VERSION);
    return '<div class="card warnbox vwarn"><b>網頁 ' + esc(ED.VERSION) + '、後台 ' + esc(bv) + '：版本不一樣。</b> ' + (older ?
      '後台還是舊版，部分功能會出現「不認得的管理動作」。請到 Apps Script：「部署 → 管理部署作業」→ 鉛筆 →「版本」選「新版本」→「部署」；並確認 GitHub 的 assets/config.js 填的是這個部署的網址。' :
      'GitHub 上的網頁檔案還沒全部更新，請重新上傳後重新整理。') + '</div>';
  }
  function view(h) { var p = document.getElementById('pane'); if (p) p.innerHTML = vwarn() + h; }
  function pane() { ({ home: vHome, sched: vSched, swap: vSwap, lookup: vLookup, people: vPeople, qr: vQr, bank: vBank, evals: vEvals, prog: vProg, report: vReport, pgy: vPgy, attn: vAttn, set: vSet })[S.tab](); }
  function monthOpts(list, cur, act) {
    return '<select data-act="' + act + '" aria-label="月份">' + list.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + ED.monthLabel(m) + '</option>'; }).join('') + '</select>';
  }
  // v3.10：班表公布。上傳時的預設：已經有主治／住院醫師班表的月份照目前狀態；新的月份＝這個月以前公布、之後的先不公布
  function unpub(m) { return (S.B.unpub || []).indexOf(m) >= 0; }
  function pubDefault(m) { var ex = S.B.months.filter(function (x) { return x.month === m; })[0]; return ex && (ex.kinds.VS || ex.kinds.R) ? !unpub(m) : m <= now(); }
  function pubLateHtml() {
    var late = (S.B.unpub || []).filter(function (m) { return m === now() && S.B.months.some(function (x) { return x.month === m; }); });   // 過去的月份沒公布也全部看得到，不用提醒
    return late.length ? '<div class="card warnbox publate"><b>' + late.map(ED.monthLabel).join('、') + '的班表還沒公布</b>：這個月已經開始，主治、PGY 只看得到今天以前的班。確定不再改了，到「班表 → 已存的班表」按「公布」。</div>' : '';
  }
  function monthsAll() { var a = S.B.months.map(function (m) { return m.month; }); if (a.indexOf(now()) < 0) a.unshift(now()); return a.sort().reverse(); }
  function attendings() { return S.B.people.filter(function (p) { return p.kind === 'att' && p.title === '主治' && p.active; }).map(function (p) { return p.name; }).sort(function (a, b) { return a.localeCompare(b, 'zh-Hant'); }); }
  function pgyNames() { return S.B.people.filter(function (p) { return p.kind === 'pgy' && p.title === 'PGY' && p.active; }).map(function (p) { return p.name; }); }

  /* ---------- 總覽 ---------- */
  function vHome() {
    var B = S.B, st = B.stats, cnt = {};
    B.people.forEach(function (p) { if (p.active) cnt[p.title] = (cnt[p.title] || 0) + 1; });
    var h = '';
    if (B.migrated && B.migrated.length) h += '<div class="card warnbox"><b>已升級到 ' + esc(B.version) + '：</b>' + B.migrated.map(esc).join('；') + '。</div>';
    h += pubLateHtml();
    h += '<div class="sum"><div class="hl"><b>' + (st ? st.done : 0) + '<small style="font-size:15px">/' + (st ? st.evals : 0) + '</small></b><span>' + ED.monthLabel(st ? st.month : now()) + '評量（已評／全部' + (st && st.late ? '，其中 ' + st.late + ' 份逾時完成' : '') + '）</span></div>' +
      '<div' + (st && st.flags ? ' class="bad"' : '') + '><b>' + (st ? st.flags : 0) + '</b><span>需要關注（未處理）</span></div><div><b>' + (cnt['PGY'] || 0) + '</b><span>PGY</span></div><div><b>' + (cnt['主治'] || 0) + '</b><span>主治</span></div><div><b>' + B.months.length + '</b><span>個月的班表</span></div></div>';
    var noExt = B.people.filter(function (p) { return (p.title === '主治' || p.title === 'PGY') && p.active && !p.canLogin; });
    if (full() && noExt.length) h += '<div class="card">還有 <b>' + noExt.filter(function (p) { return p.kind === 'att'; }).length + '</b> 位主治、<b>' + noExt.filter(function (p) { return p.kind === 'pgy'; }).length +
      '</b> 位 PGY 沒有登記分機，還不能登入（預設密碼＝分機）。到「人員」用「批次貼上」一次補齊。</div>';
    h += '<div class="card"><h3 style="margin-top:0">UGY 班表同步</h3>' + (B.ugy.set ? '<p class="small">最後同步：' + esc(B.ugy.last || '還沒同步') + '　每小時自動同步：' + (B.ugy.trigger ? '已開啟' : '<span class="warn">未開啟（試算表選單「急診評量 → 安裝自動排程」）</span>') + '</p>' + ugyStatusHtml(false) + '<button type="button" class="btn" data-act="sync">立即同步</button>' :
      '<p class="small warn">還沒設定 UGY 排班試算表的網址，請到「設定」填寫。</p>') + '</div>';
    if (full()) h += '<div class="card"><h3 style="margin-top:0">月底清單</h3><p class="small">每月評量期限過後，早上 8 點把上個月「病人數待補」「未評」寄給「設定 → 月底清單寄給」（空白＝計畫主持人）。自動寄信：' +
      (B.monthEndTrigger ? '已開啟' : '<span class="warn">未開啟（試算表選單「急診評量 → 安裝自動排程」，或再按一次「初始化／升級」）</span>') + '。隨時可以到「進度 → 月底清單（補登）」看與補登。</p></div>';
    if (full()) h += '<div class="card bkcard"><h3 style="margin-top:0">自動備份</h3><p class="small">每月 1 號早上 8 點，把整份試算表複製一份到雲端硬碟「急診教學回饋／備份」（上個月底為止的資料），保留「設定 → 備份保留份數」份。自動備份：' +
      (!B.autoBackup ? '<span class="warn">關閉（設定「自動備份」）</span>' : B.monthEndTrigger ? '已開啟' : '<span class="warn">未開啟（試算表選單「急診評量 → 安裝自動排程」）</span>') +
      '。最近一次：' + (B.backup ? esc(B.backup.at) + '　<a href="' + esc(B.backup.url) + '" target="_blank" rel="noopener">' + esc(B.backup.name) + '</a>' : '還沒有') + '</p>' +
      '<button type="button" class="btn ghost" data-act="backup">現在備份一份</button></div>';
    h += '<div class="card"><h3 style="margin-top:0">網址</h3><p class="small">首頁（主治與 PGY 用人事號登入）：<a href="' + esc(B.base) + '" target="_blank" rel="noopener">' + esc(B.base) + '</a></p>' +
      '<p class="small muted">網頁 ' + esc(ED.VERSION) + '・後台 ' + esc(B.version) + '</p></div>';
    view(h);
  }

  /* ---------- 班表 ---------- */
  // UGY 同步狀態：失敗（保留原本的資料）、變動太大先不更新的月份、手動上傳的月份
  function ugyStatusHtml(withBtn) {
    var U = S.B.ugy || {}, h = '';
    if (U.err) h += '<p class="small warn"><b>同步失敗，UGY 班表維持上次的資料。</b>' + esc(U.err.msg) + '（' + esc(U.err.at) + (U.err.since && U.err.since !== U.err.at ? '；' + esc(U.err.since) + ' 起' : '') + '）</p>';
    (U.held || []).forEach(function (x) {
      h += '<p class="small warn"><b>' + ED.monthLabel(x.month) + '試算表的資料變動太大，先不更新：</b>' + esc(x.msg) + '。可能有人誤刪；確認試算表沒問題再更新。' +
        (withBtn ? ' <button type="button" class="btn ghost sm" data-act="ugyforce" data-v="' + x.month + '">確認無誤，仍要更新</button>' : '') + '</p>';
    });
    var man = Object.keys(U.manual || {}).sort();
    if (man.length) h += '<p class="small muted">手動上傳、不自動同步：' + man.map(ED.monthLabel).join('、') + '</p>';
    return h;
  }
  function vSched() {
    var B = S.B, u = S.upload, h = pubLateHtml() + '<section class="card"><h3 style="margin-top:0">上傳總班表</h3><p class="small muted">主治＋住院醫師班表（同一個 xlsx，兩張工作表）。同一個月再上傳會取代舊的；原檔另存一份到雲端硬碟。UGY 班表平常從 Google 試算表自動同步，必要時也可以在這裡上傳 xlsx。</p>';
    h += '<div class="row"><label class="fld"><span>檔案</span><input type="file" data-act="file" accept=".xlsx,.xls,.xlsm"></label><label class="fld"><span>類型</span><select data-act="kind"><option value="auto">自動判斷</option><option value="UGY"' + (S.upKind === 'UGY' ? ' selected' : '') + '>UGY／牙科 intern 班表</option></select></label></div>';
    if (u && u.error) h += '<p class="warn">' + esc(u.error) + '</p>';
    else if (u && u.ugyOnly) {
      h += '<div style="margin-top:12px" class="ugyup"><b>' + esc(u.fileName) + '</b>（UGY／牙科 intern 班表）' +
        '<p class="small muted">勾選要上傳的月份。手動上傳的月份之後不會被 UGY 試算表的自動同步蓋掉；要改回自動同步，在下面「已存的班表」按「改回自動同步」。</p><div class="ugym">' +
        u.ugy.map(function (x, i) {
          var ex = B.months.filter(function (m) { return m.month === x.month; })[0], has = ex && ex.kinds.UGY;
          var n = x.parsed.people.filter(function (p) { return p.shifts.length; }).length, sc = x.parsed.people.reduce(function (s, p) { return s + p.shifts.length; }, 0);
          return '<label class="chk"><input type="checkbox" data-ugym="' + i + '"' + (x.on ? ' checked' : '') + '> ' + ED.monthLabel(x.month) + '　<span class="small muted">' + n + ' 人、' + sc + ' 個班</span>' + (has ? '　<span class="small warn">會取代目前的 UGY 班表</span>' : '') + '</label>';
        }).join('') + '</div>' + (u.roster.length ? '<p class="small muted">名單：' + u.roster.length + ' 人（用來補 Email、學校）</p>' : '') +
        '<div class="row"><button type="button" class="btn" data-act="uploadugy"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '上傳中…' : '上傳 UGY 班表') + '</button></div></div>';
    }
    else if (u) {
      var opts = []; for (var k = -2; k <= 2; k++) { var d = new Date(+u.month.slice(0, 4), +u.month.slice(5, 7) - 1 + k, 1); opts.push(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2)); }
      var ex = B.months.filter(function (m) { return m.month === u.month; })[0], rep = ex ? u.items.filter(function (it) { return ex.kinds[it.kind]; }).map(function (it) { return KINDS[it.kind]; }) : [];
      var nPgy = 0; u.items.forEach(function (it) { if (it.kind === 'R') it.parsed.people.forEach(function (p) { if (/PGY/i.test(p.tag)) nPgy++; }); });
      if (!u.pubTouched) u.pub = pubDefault(u.month);
      h += '<div style="margin-top:12px"><b>' + esc(u.fileName) + '</b><ul class="small" style="padding-left:20px">' + u.items.map(function (it) {
        return '<li>' + KINDS[it.kind] + '：' + it.parsed.people.length + ' 人、' + it.parsed.people.reduce(function (s, p) { return s + p.shifts.length; }, 0) + ' 個班' + (it.kind === 'R' ? '（其中 PGY ' + nPgy + ' 位）' : '') + (it.parsed.title ? '（' + esc(it.parsed.title) + '）' : '') + '</li>';
      }).join('') + (u.roster.length ? '<li>名單：' + u.roster.length + ' 人</li>' : '') + '</ul>' +
        (u.items.some(function (it) { return it.kind === 'R'; }) && !nPgy ? '<p class="small warn">住院醫師班表裡沒有讀到 PGY，請確認 PGY 欄位上方有標「PGY1／PGY2」。</p>' : '') +
        '<div class="row"><label class="fld"><span>月份</span>' + monthOpts(opts, u.month, 'umonth') + '</label><button type="button" class="btn" data-act="upload"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '上傳中…' : '上傳') + '</button></div>' +
        '<div class="pubpick"><label class="chk"><input type="checkbox" data-act="upub"' + (u.pub ? ' checked' : '') + '> <b>公布給所有人查詢</b></label><p class="small muted">' + (u.pub ? '主治、PGY 登入後看得到這個月整個月的班表。' :
          '先不公布（可能還會改）：主治、PGY 只看得到今天以前的班，評量、病人數照常；管理頁看得到全部。確定後在下面「已存的班表」按「公布」。') + '</p></div>' +
        (rep.length ? '<p class="small warn">' + ED.monthLabel(u.month) + '已經有' + esc(rep.join('、')) + '班表，上傳會取代。</p>' : '') + '</div>';
    }
    h += '</section>';
    h += '<section class="card"><h3 style="margin-top:0">UGY 排班試算表</h3>' + (B.ugy.set ? '<p class="small">最後同步：' + esc(B.ugy.last || '還沒同步') + (B.ugy.trigger ? '・每小時自動同步' : '') + '</p>' + ugyStatusHtml(true) + '<button type="button" class="btn ghost" data-act="sync"' + (S.busy ? ' disabled' : '') + '>立即同步</button>' :
      '<p class="small warn">還沒設定試算表網址' + (full() ? '，請到「設定」填寫「UGY試算表」。' : '，請計畫主持人設定。') + '</p><p class="small muted">沒有試算表也可以：在上面選 UGY 班表的 xlsx 上傳。</p>') + '</section>';
    h += '<section class="card"><h3 style="margin-top:0">排班分配檢視（網頁版）</h3><p class="small muted">排班時用：每位主治帶到各類學員的天數、需要調整的班（無主治、帶 3 位以上、帶 2 位而同時段有主治沒帶）與分布建議。選的班表只在瀏覽器裡讀取，不上傳也不儲存，關掉後要重新選檔。</p><a class="btn ghost" href="../alloc/" target="_blank" rel="noopener">開啟排班分配檢視</a></section>';
    h += '<h3>已存的班表</h3>';
    if (B.months.length) h += '<p class="small muted">「未公布」的月份：主治、PGY 只看得到今天以前的班（可能還會改）；「公布」以後就看得到整個月。管理者、助理、總醫師在管理頁一直看得到全部。</p>';
    if (!B.months.length) h += '<p class="empty">還沒有班表。</p>';
    else {
      h += '<div class="scroll"><table><thead><tr><th>月份</th><th>主治</th><th>住院醫師</th><th>UGY／牙科</th><th></th></tr></thead><tbody>';
      B.months.forEach(function (m) {
        var man = (B.ugy.manual || {})[m.month];
        var cell = function (k) { var x = m.kinds[k]; return x ? '<span class="small">' + esc(x.file || k) + '<br><span class="muted">' + esc(x.at) + '・' + x.people + ' 人' + (x.url ? '・<a href="' + esc(x.url) + '" target="_blank" rel="noopener">原檔</a>' : '') + '</span>' +
          (k === 'UGY' && man ? '<br><span class="pill">手動上傳・不自動同步</span>' + (B.ugy.set ? ' <button type="button" class="btn ghost sm" data-act="ugyauto" data-v="' + m.month + '">改回自動同步</button>' : '') : '') + '</span>' : '<span class="muted">—</span>'; };
        var main = m.kinds.VS || m.kinds.R, hid = main && unpub(m.month);
        h += '<tr' + (hid ? ' class="unpubrow"' : '') + '><td class="nm">' + ED.monthLabel(m.month) + (main ? '<br><span class="pill ' + (hid ? 'warnp' : 'pubp') + '">' + (hid ? '未公布' : '已公布') + '</span>' : '') + '</td><td>' + cell('VS') + '</td><td>' + cell('R') + '</td><td>' + cell('UGY') + '</td><td style="white-space:nowrap">' +
          (main ? '<button type="button" class="btn ' + (hid ? '' : 'ghost') + ' sm" data-act="setpub" data-v="' + m.month + '" data-on="' + (hid ? 1 : 0) + '">' + (hid ? '公布' : '取消公布') + '</button> ' : '') +
          '<button type="button" class="btn ghost" data-act="check" data-v="' + m.month + '">檢查</button> <button type="button" class="btn danger" data-act="delmonth" data-v="' + m.month + '">刪除</button></td></tr>';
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
        if ((c.plannedMissing || []).length) h += '<p class="small warn"><b>預定這個月來、但班表上找不到：</b>' + c.plannedMissing.map(esc).join('、') + '（姓名和班表不一樣，或沒有排班；這個月不列入評量）</p>';
        if ((c.dupNames || []).length) h += '<p class="small warn"><b>人員表有重複的名字：</b>' + c.dupNames.map(function (x) { return esc(x.name) + '（' + x.who.map(esc).join('、') + '）'; }).join('；') + '。系統用名字認人，請在試算表把其中一位的姓名改成可以區分的寫法（例如加上人事號）。</p>';
        if ((c.swapsBad || []).length) h += '<p class="small warn"><b>調班紀錄沒有套用：</b>' + c.swapsBad.map(function (x) { return esc(ED.md(x.date)) + ' ' + esc(x.code) + ' ' + esc(x.from) + '→' + esc(x.to) + '（' + esc(x.why) + '）'; }).join('；') + '。多半是重新上傳的班表已經改過這一班；到「調班」取消那一筆，或重新登記。</p>';
        if ((c.dupPids || []).length) h += '<p class="small warn"><b>同一個人事號有兩筆人員資料：</b>' + c.dupPids.map(function (x) { return esc(x.pid) + '：' + x.who.map(esc).join('、'); }).join('；') + '。可能是以前班表寫法不同，系統各建了一筆。請留下一筆（另一筆的人事號清掉或停用），需要的話再按「重新產生配對」。</p>';
        if ((c.renamed || []).length) h += '<p class="small"><b>用人事號認人：</b>' + c.renamed.map(function (x) { return '班表上的「' + esc(x.from) + '」' + (x.pid ? '（' + esc(x.pid) + '）' : '') + ' → ' + esc(x.to); }).join('、') +
          '。班表寫法不同、或和別人同名時，系統依人事號對應到人員表；同名的不同人，名字後面加人事號區分。如果其實是同一人，請把人員表的人事號改成和班表一樣。</p>';
        if ((c.pidMismatch || []).length) h += '<p class="small warn"><b>人事號和班表不一樣（目前當成同一人）：</b>' + c.pidMismatch.map(function (x) { return esc(x.name) + '（' + esc(x.role) + '；人員表 ' + esc(x.sheetPid) + '、班表 ' + esc(x.schedPid) + '）'; }).join('、') +
          '。名字一樣、最近也在，系統先當成同一人；登入用的是人員表的人事號。如果其實是不同人，請把人員表那位的姓名改成可以區分的寫法。</p>';
        if (c.reviewNames.length) h += '<p class="small"><b>主治表右側的人，身分請確認：</b>' + c.reviewNames.map(esc).join('、') + '（到「人員」修改職稱）</p>';
        if (c.duplicateSlots.length) h += '<p class="small"><b>同一天同一代號有兩位主治：</b>' + c.duplicateSlots.slice(0, 12).map(function (d) { return esc(d.key.replace('|', '日 ') + '：' + d.names.join('、')); }).join('；') + '</p>';
        h += '<p class="small"><b>找不到同代號主治的學員班（' + c.unmatched.length + '）</b>' + (c.unmatched.length ? '：' + c.unmatched.slice(0, 40).map(function (u) { return esc(ED.md(u.date) + ' ' + u.code + ' ' + u.tr); }).join('、') + (c.unmatched.length > 40 ? '…' : '') : '') + '</p>';
      }
      h += '</section>';
    }
    view(h);
  }
  function addMonth(m, k) { var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + k; return (y + Math.floor(mo / 12)) + '-' + ('0' + ((mo % 12 + 12) % 12 + 1)).slice(-2); }
  function toB64(buf) { var bytes = new Uint8Array(buf), bin = ''; for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
  function readFile(file, kind) {
    return file.arrayBuffer().then(function (buf) {
      if (typeof XLSX === 'undefined') throw new Error('讀檔元件還沒載入，請稍候再選一次檔案。');
      var r = XRead.read(XLSX, buf, kind);
      if (!r.items.length) throw new Error('看不出班表格式：需要有「日期」欄和人名列。');
      var main = r.items.some(function (it) { return it.kind === 'VS' || it.kind === 'R'; });
      var lo = addMonth(now(), -1), hi = addMonth(now(), 2);
      var ugy = (r.ugy || []).map(function (x) { return Object.assign({ on: x.month >= lo && x.month <= hi }, x); });
      if (ugy.length && !ugy.some(function (x) { return x.on; })) ugy[ugy.length - 1].on = true;
      return { fileName: file.name, items: r.items, roster: r.roster, month: r.month || now(), ugyOnly: !main && ugy.length > 0, ugy: ugy, b64: buf.byteLength < 8e6 ? toB64(buf) : '' };
    });
  }

  /* ---------- 配對查詢（全科班表；只在管理頁） ---------- */
  /* ---------- 調班（v3.9）：小幅更改班表，不動班表 Excel ---------- */
  var WDN = ['日', '一', '二', '三', '四', '五', '六'];
  function swDay(month, d) { var y = +month.slice(0, 4), m = +month.slice(5, 7); return m + '/' + d + '（' + WDN[new Date(y, m - 1, d).getDay()] + '）'; }
  function swDate(month, d) { return month + '-' + (d < 10 ? '0' : '') + d; }
  function swBlank() { return { from: '', slot: '', to: '' }; }
  // 這一筆之前（同一次登記的前幾筆）套用後，某位主治某一天的班
  function swDayShifts(name, d, upto) {
    var a = (S.sw.atts.filter(function (x) { return x.name === name; })[0] || { shifts: [] });
    var list = a.shifts.filter(function (x) { return x[0] === d; }).map(function (x) { return [x[1], x[2], x[3]]; });
    S.swRows.slice(0, upto).forEach(function (r) {
      if (!r.slot || !r.from || !r.to) return;
      var p = r.slot.split('|'), rd = +p[0], code = p[1];
      if (rd !== d) return;
      if (r.from === name) list = list.filter(function (x) { return x[0] !== code; });
      if (r.to === name && !list.some(function (x) { return x[0] === code; })) list.push([code, '', 1]);
    });
    return list;
  }
  function swInfo(r, i) {
    if (!r.from || !r.slot) return '';
    var p = r.slot.split('|'), d = +p[0], code = p[1], trs = (S.sw.trainees || {})[d + '|' + code] || [], h = '';
    h += '<span>這班的學員：' + (trs.length ? trs.map(esc).join('、') : '沒有') + '</span>';
    if (r.to) {
      var other = swDayShifts(r.to, d, i).filter(function (x) { return x[0] !== code; }), same = swDayShifts(r.to, d, i).some(function (x) { return x[0] === code; });
      if (same) h += '<span class="warn">' + esc(r.to) + ' 這天本來就是 ' + esc(code) + ' 班</span>';
      h += other.length ? '<span class="warn">' + esc(r.to) + ' 這天還有：' + other.map(function (x) { return esc(x[0]) + (x[2] === 0 ? '（非臨床）' : ''); }).join('、') + '（不擋，存之前會再列出來）</span>' : '<span class="muted">' + esc(r.to) + ' 這天沒有其他班</span>';
    }
    return h;
  }
  function vSwap() {
    var m = S.swMonth || now();
    if (!S.sw || S.sw.month !== m) {
      view('<p class="muted">讀取中…</p>');
      adm('swapData', { month: m }).then(function (d) { S.sw = d; if (!S.swRows.length) S.swRows = [swBlank()]; vSwap(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var D = S.sw, h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'swmonth') + '</label></div>';
    h += '<div class="card swcard"><h3 style="margin-top:0">登記調班</h3><p class="small muted">小幅更改用，不必改班表 Excel。選原本的主治、他這個月的那一班，再選換給誰；互調就登記兩筆（按「新增一筆」會帶入反方向）。' +
      '存了以後，配對、主治的班表、進度與補助都照調班後的算；之後重新上傳這個月的班表，調班紀錄照樣套用。</p>';
    if (!D.has) { view(h + '<p class="empty">' + ED.monthLabel(m) + '還沒有班表，請先到「班表」上傳。</p></div>'); return; }
    if (D.archived) { view(h + '<p class="warn">這個學年度已封存，不能再調班。</p></div>' + swListHtml(D)); return; }
    var byName = {}; D.atts.forEach(function (a) { byName[a.name] = a; });
    S.swRows.forEach(function (r, i) {
      var a = byName[r.from];
      h += '<div class="swrow"><span class="swn">' + (i + 1) + '</span>' +
        '<label class="fld"><span>原本的主治</span><select data-act="swfrom" data-i="' + i + '"><option value="">選主治</option>' + D.atts.filter(function (x) { return x.shifts.length; }).map(function (x) { return '<option' + (x.name === r.from ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld"><span>日期・班別</span><select data-act="swslot" data-i="' + i + '"' + (a ? '' : ' disabled') + '><option value="">' + (a ? '選他的班' : '先選主治') + '</option>' +
        (a ? a.shifts.map(function (x) { var v = x[0] + '|' + x[1]; return '<option value="' + esc(v) + '"' + (v === r.slot ? ' selected' : '') + '>' + esc(swDay(m, x[0]) + ' ' + x[1] + ' ' + (x[3] === 0 ? '非臨床' : x[3] === 2 ? '院外' : x[2] || '') + (x[4] ? '（調班自 ' + x[4] + '）' : '')) + '</option>'; }).join('') : '') + '</select></label>' +
        '<label class="fld"><span>換給</span><select data-act="swto" data-i="' + i + '"><option value="">選主治</option>' + D.people.filter(function (n) { return n !== r.from; }).map(function (n) { return '<option' + (n === r.to ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
        (S.swRows.length > 1 ? '<button type="button" class="btn ghost sm" data-act="swdel" data-i="' + i + '" aria-label="刪除第 ' + (i + 1) + ' 筆">刪除</button>' : '') +
        '<div class="swinfo small">' + swInfo(r, i) + '</div></div>';
    });
    h += '<div class="row"><button type="button" class="btn ghost" data-act="swadd">＋ 新增一筆調班</button></div>' +
      '<label class="fld"><span>說明（選填，例如原因）</span><input data-act="swnote" maxlength="200" value="' + esc(S.swNote) + '"></label>' +
      '<div class="row"><button type="button" class="btn" data-act="swcheck">檢查</button><span class="small muted">檢查會列出同一天兩班、這班的學員與評量的變化；沒有錯誤才能儲存。</span></div>';
    if (S.swCheck) h += swCheckHtml(S.swCheck, m);
    h += '</div>' + swListHtml(D);
    view(h);
  }
  function swCheckHtml(C, m) {
    var h = '<div class="swres" id="swres">';
    if (C.errors.length) return h + '<p class="warn"><b>有錯誤，請修正後再檢查：</b></p><ul class="small">' + C.errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    h += '<h3>檢查結果</h3>';
    h += C.conflicts.length ? '<p class="warn"><b>同一個人同一天有兩班以上（提醒，不擋）：</b>' + C.conflicts.map(function (c) { return esc(c.name) + ' ' + esc(ED.md(c.date)) + '：' + c.codes.map(esc).join('、'); }).join('；') + '</p>' : '<p class="small ok">沒有人同一天有兩班。</p>';
    if (C.dupSlots.length) h += '<p class="warn"><b>同一班變成兩位主治：</b>' + C.dupSlots.map(function (x) { return esc(ED.md(x.date)) + ' ' + esc(x.code) + '：' + x.names.map(esc).join('、'); }).join('；') + '</p>';
    h += '<ul class="swlist">' + C.rows.map(function (r) {
      var ef = C.effects.filter(function (e) { return e.date === r.date && e.code === r.code && e.kind !== 'mine'; });
      return '<li><b>' + esc(ED.md(r.date)) + '（' + esc(r.wd) + '） ' + esc(r.code) + '　' + esc(r.from) + ' → ' + esc(r.to) + '</b><br><span class="small">這班的學員：' + (r.trainees.length ? r.trainees.map(function (t) { return esc(t.tr) + '（' + esc(t.title) + '）'; }).join('、') : '沒有') + '</span>' +
        ef.map(function (e) {
          var t = e.kind === 'in' ? esc(e.att) + ' 評了 ' + esc(e.pgy) + '：原本是班表外，調班後算班表內（會算進補助）' :
            e.kind === 'out' ? esc(e.att) + ' 評了 ' + esc(e.pgy) + '：原本在這一班，調班後變成班表外（評量還在，補助另外列出）' :
            e.kind === 'other' ? esc(e.att) + ' 接手後，' + esc(e.pgy) + ' 已經由 ' + esc(e.by) + ' 評過（不用再評）' : esc(e.att) + ' 接手後，要評 ' + esc(e.pgy);
          return '<br><span class="small' + (e.kind === 'out' ? ' warn' : '') + '">・' + t + '</span>';
        }).join('') + '</li>';
    }).join('') + '</ul>';
    if (!C.detail && C.effectCount) { var n = C.effectCount; h += '<p class="small">評量的變化：' + n.in + ' 份會變成班表內、' + n.out + ' 份會變成班表外；接手的主治有 ' + n.todo + ' 位 PGY 要評（總醫師看不到評量明細）。</p>'; }
    return h + '<div class="row"><button type="button" class="btn" data-act="swsave">確認儲存（' + C.rows.length + ' 筆）</button></div></div>';
  }
  function swListHtml(D) {
    var h = '<div class="card"><h3 style="margin-top:0">' + ED.monthLabel(D.month) + '的調班紀錄</h3>';
    if (!D.swaps.length) return h + '<p class="empty">還沒有調班紀錄。</p></div>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>日期</th><th>班別</th><th>原主治 → 新主治</th><th>說明</th><th>登記</th><th>狀態</th><th></th></tr></thead><tbody>' + D.swaps.map(function (w) {
      var st = !w.active ? '<span class="muted">已取消</span>' : w.applied ? '<span class="ok">有效</span>' : '<span class="warn">沒有套用：' + esc(w.why) + '</span>';
      return '<tr' + (w.active ? '' : ' class="dim"') + '><td>' + esc(ED.md(w.date)) + '</td><td><code>' + esc(w.code) + '</code></td><td>' + esc(w.from) + ' → ' + esc(w.to) + '</td><td class="small">' + esc(w.note) + '</td>' +
        '<td class="small muted">' + esc(w.by) + '・' + esc(String(w.ts).slice(5, 16).replace('-', '/')) + '</td><td class="small">' + st + '</td>' +
        '<td>' + (D.archived ? '' : '<button type="button" class="btn ghost sm" data-act="' + (w.active ? 'swcancel' : 'swrestore') + '" data-v="' + w.id + '">' + (w.active ? '取消' : '恢復') + '</button>') + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="small muted">取消後回到原本的班表（可以再恢復）；每一次登記、取消都記在「修改紀錄」。</p></div>';
    return h;
  }
  function swItems() {
    return S.swRows.filter(function (r) { return r.from || r.slot || r.to; }).map(function (r) { var p = (r.slot || '|').split('|'); return { date: p[0] ? swDate(S.sw.month, +p[0]) : '', code: p[1] || '', from: r.from, to: r.to }; });
  }

  function vLookup() {
    if (!S.lk || (S.lkMonth && S.lk.month !== S.lkMonth)) {
      view('<p class="muted">讀取班表…</p>');
      adm('lookup', { month: S.lkMonth }).then(function (d) {
        S.lk = d; S.lkMonth = d.month;
        S.lkM = d.vs || d.r || d.ugy.length ? EDCore.buildModel({ vs: d.vs, r: d.r, ugy: d.ugy, includeTeaching: false, roleOverrides: d.overrides }) : null;
        if (S.lkM && (d.swaps || []).length && EDCore.applySwaps) EDCore.applySwaps(S.lkM, d.swaps);   // 調班照樣套用
        vLookup();
      }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var ui = ED.store('lk.ui') || {};
    if (ui.month !== S.lk.month) { ['attFrom', 'attTo', 'trFrom', 'trTo'].forEach(function (k) { delete ui[k]; }); ui.month = S.lk.month; }
    view('<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(S.lk.months.length ? S.lk.months : [S.lk.month], S.lk.month, 'lkmonth') + '</label>' +
      '<div class="chips"><button type="button" class="chip" data-act="lkview" data-v="att" aria-pressed="' + (S.lkView === 'att') + '">主治視角</button><button type="button" class="chip" data-act="lkview" data-v="tr" aria-pressed="' + (S.lkView === 'tr') + '">學員視角</button></div></div>' +
      ((S.lk.unpub || []).indexOf(S.lk.month) >= 0 ? '<p class="small warn lkunpub">這個月的班表還沒公布：主治、PGY 只看得到今天以前的班，這裡（管理頁）看得到全部。</p>' : '') +
      '<p class="small muted">同一天、同一個班別代號＝一起上班。名字後面是職級：急診R、外訓R、PGY1／PGY2、牙科intern、UGY。' + ((S.lk.swaps || []).length ? '這個月有 ' + S.lk.swaps.length + ' 筆調班，已經套用（看「調班」分頁）。' : '') + '</p><div id="lk"></div>');
    var el = document.getElementById('lk');
    if (!S.lkM) { el.innerHTML = '<p class="empty">這個月還沒有班表。</p>'; return; }
    var opts = { onChange: function () { ED.store('lk.ui', ui); }, copy: function (text) { if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { ED.toast('已複製，可貼到 Excel'); }); } };
    if (S.lkView === 'att') LookupUI.attending(el, S.lkM, ui, opts); else LookupUI.trainee(el, S.lkM, ui, opts);
    ED.store('lk.ui', ui);
  }

  /* ---------- 人員 ---------- */
  // PGY 依月份分類（依班表；一位 PGY 可能輪兩個月）
  // PGY 的月份：班表上排到的＋手動新增時填的預定月份
  function pgyMs(p) { var a = (p.months || []).slice(); (p.planned || []).forEach(function (m) { if (a.indexOf(m) < 0) a.push(m); }); return a.sort(); }
  function pgyMonthList() {
    var c = {}, none = 0;
    S.B.people.forEach(function (p) { if (p.kind !== 'pgy') return; var ms = pgyMs(p); if (!ms.length) none++; ms.forEach(function (m) { c[m] = (c[m] || 0) + 1; }); });
    return { months: Object.keys(c).sort().reverse(), count: c, none: none };
  }
  function pgyMonthSel() {
    var L = pgyMonthList();
    if (S.pm === undefined || (S.pm && S.pm !== 'none' && S.pm !== 'all' && !L.count[S.pm])) S.pm = L.count[now()] ? now() : (L.months[0] || 'all');
    return S.pm;
  }
  function peopleShown() {
    var kind = S.pk === 'pgy' ? 'pgy' : 'att', pm = kind === 'pgy' ? pgyMonthSel() : 'all';
    return S.B.people.filter(function (p) {
      if (p.kind !== kind) return false;
      if (pm === 'none' && pgyMs(p).length) return false;
      if (pm !== 'all' && pm !== 'none' && pgyMs(p).indexOf(pm) < 0) return false;
      return !S.q || p.name.indexOf(S.q) >= 0 || String(p.pid || '').toUpperCase().indexOf(S.q.toUpperCase()) >= 0;
    });
  }
  function vPeople() {
    var B = S.B, F = full(), kind = S.pk === 'pgy' ? 'pgy' : 'att';
    var all = B.people.filter(function (p) { return p.kind === kind; });
    var list = peopleShown();
    if (kind === 'pgy') list.sort(function (a, b) { return (a.title === 'PGY' ? 0 : 1) - (b.title === 'PGY' ? 0 : 1) || (a.grade < b.grade ? 1 : a.grade > b.grade ? -1 : a.name.localeCompare(b.name, 'zh-Hant')); });
    else list.sort(function (a, b) { return (a.title === '主治' ? 0 : 1) - (b.title === '主治' ? 0 : 1) || a.name.localeCompare(b.name, 'zh-Hant'); });
    var nAtt = B.people.filter(function (p) { return p.kind === 'att'; }).length, nPgy = B.people.filter(function (p) { return p.kind === 'pgy'; }).length;
    var h = '<div class="chips seg" role="tablist" style="margin-bottom:10px"><button type="button" class="chip" data-act="pk" data-v="att" aria-pressed="' + (kind === 'att') + '">主治 ' + nAtt + '</button>' +
      '<button type="button" class="chip" data-act="pk" data-v="pgy" aria-pressed="' + (kind === 'pgy') + '">PGY ' + nPgy + '</button></div>';
    h += '<p class="small muted">' + (kind === 'att' ? '班表上的主治。不是主治的人（例如主治表右側的名字）把狀態改成「排除」。' : '只列需要被評量的 PGY；急診R、外訓R、牙科intern、UGY 的職級直接從班表讀，不放在這裡。上傳班表時，新的 PGY 會自動加入並產生 QR code。') +
      (F ? '　登入：人事號＋密碼，預設密碼＝分機；沒有分機就還不能登入。自己改過的密碼只存加密結果，管理者也看不到，忘記時用「重設 → 密碼改回預設」。' : '') + '</p>';
    if (F) h += '<details class="card imp"><summary><b>批次貼上</b>（主治、PGY 都可以；從 Excel 複製，第一列是標題，例如「姓名　人事號　分機　Email」）</summary>' +
      '<textarea id="imp" rows="6" placeholder="姓名&#9;分機&#10;王大明&#9;7123&#10;林小華&#9;7456"></textarea><div class="row"><button type="button" class="btn" data-act="import">匯入</button><span class="small muted" id="impmsg"></span></div></details>';
    if (kind === 'att') h += fellowBox();
    if (kind === 'pgy' && F) {
      var ms = []; for (var mi = 0; mi < 7; mi++) { var y = +now().slice(0, 4), mo = +now().slice(5, 7) - 1 + mi; ms.push((y + Math.floor(mo / 12)) + '-' + ('0' + (mo % 12 + 1)).slice(-2)); }
      h += '<details class="card imp addpgy"' + (S.addOpen ? ' open' : '') + '><summary><b>手動新增 PGY</b>（班表還沒上傳，先給 QR code）</summary>' +
        '<p class="small muted">填好就會產生 QR code 與個人連結，「QR 卡片」選那個月就印得到。姓名要和班表上的寫法一樣；實際配對等那個月的班表上傳，班表上沒有他就不列入（資料檢查會提醒）。</p>' +
        '<div class="row"><label class="fld"><span>姓名</span><input id="ap-name" maxlength="20" required></label><label class="fld"><span>年級</span><select id="ap-grade"><option>PGY1</option><option>PGY2</option></select></label>' +
        '<label class="fld"><span>人事號</span><input id="ap-pid" style="width:110px"></label><label class="fld"><span>分機（預設密碼）</span><input id="ap-ext" inputmode="numeric" style="width:90px"></label>' +
        '<label class="fld"><span>Email</span><input id="ap-email" type="email" style="min-width:180px"></label><label class="fld"><span>學校</span><input id="ap-school" style="width:110px"></label></div>' +
        '<fieldset class="apm"><legend class="small">要來的月份（可以多選）</legend>' + ms.map(function (m) { return '<label class="chk"><input type="checkbox" name="ap-m" value="' + m + '"> ' + ED.monthLabel(m) + '</label>'; }).join('') + '</fieldset>' +
        '<div class="row"><button type="button" class="btn" data-act="addpgy">新增</button></div></details>';
    }
    if (kind === 'pgy') {
      var PM = pgyMonthList(), sel = pgyMonthSel();
      h += '<div class="chips pmchips" role="group" aria-label="依月份">' + PM.months.map(function (m) { return '<button type="button" class="chip" data-act="pm" data-v="' + m + '" aria-pressed="' + (sel === m) + '">' + ED.monthLabel(m) + ' <small>' + PM.count[m] + ' 人</small></button>'; }).join('') +
        '<button type="button" class="chip" data-act="pm" data-v="all" aria-pressed="' + (sel === 'all') + '">全部 <small>' + all.length + ' 人</small></button>' +
        (PM.none ? '<button type="button" class="chip" data-act="pm" data-v="none" aria-pressed="' + (sel === 'none') + '">目前班表上沒有 <small>' + PM.none + ' 人</small></button>' : '') + '</div>';
    }
    h += '<div class="row" style="margin:8px 0"><label class="fld"><span>搜尋</span><input data-act="q" value="' + esc(S.q) + '" placeholder="姓名或人事號"></label>' +
      (F ? '<button type="button" class="btn ghost" data-act="sendall">寄帳號資訊給目前列出、有 Email 的' + (kind === 'att' ? '主治' : ' PGY') + '</button>' : '') + '</div>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>姓名</th><th>' + (kind === 'att' ? '狀態' : '職稱／年級') + '</th>' + (kind === 'pgy' ? '<th>月份</th>' : '') + '<th>人事號</th>' +
      (F ? '<th>分機</th><th>Email</th><th class="c">啟用</th><th>登入密碼</th><th>個人頁</th><th></th>' : '') + '</tr></thead><tbody>';
    list.forEach(function (p) {
      var n = esc(p.name), cur = kind === 'pgy' ? (p.title === 'PGY' ? (p.grade || 'PGY1') : p.title) : p.title;
      var fel = kind === 'att' && FELLOW_FROM.indexOf(p.auto) >= 0;   // 住院醫師兼主治：可以改回住院醫師
      h += '<tr data-name="' + n + '"' + ((kind === 'att' && p.title !== '主治') || (kind === 'pgy' && p.title !== 'PGY') ? ' class="dim"' : '') + '><td class="nm">' + n +
        (fel && p.title === '主治' ? '<br><span class="pill">住院醫師兼主治</span>' : p.auto && p.auto !== p.title ? '<br><span class="pill">班表判斷：' + esc(p.auto) + '</span>' : '') + '</td>';
      h += '<td><select data-f="role" aria-label="' + n + ' 的身分">' + (kind === 'att' ? ATT_TITLES.concat(fel ? [p.auto] : []) : PGY_TITLES).map(function (t) { return '<option value="' + esc(t) + '"' + (t === cur ? ' selected' : '') + '>' + (fel && t === p.auto ? (cur === t ? t + '（目前不當主治）' : '改回' + t) : t) + '</option>'; }).join('') + '</select></td>';
      if (kind === 'pgy') h += '<td class="small" style="white-space:nowrap">' + (pgyMs(p).map(function (m) { var pl = (p.months || []).indexOf(m) < 0; return (+m.slice(5, 7)) + ' 月' + (pl ? '<span class="muted">（預定' + (m <= now() ? '，班表上沒有' : '') + '）</span>' : ''); }).join('、') || '<span class="muted">—</span>') + '</td>';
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
  // 從班表加入主治：住院醫師兼主治（例如兒科大夜的 fellow）
  var FELLOW_FROM = ['急診住院醫師', '外訓住院醫師'];
  function fellowBox() {
    var F = S.fel, h = '<div class="card imp fel"><div class="row" style="justify-content:space-between"><b>從班表加入主治</b>' +
      '<button type="button" class="btn ghost" data-act="felopen" aria-expanded="' + !!S.felOpen + '">' + (S.felOpen ? '收起' : '住院醫師兼主治（例如 fellow）…') + '</button></div>';
    if (!S.felOpen) return h + '</div>';
    if (!F) { if (!S.felBusy) { S.felBusy = 1; adm('fellows', { month: S.felMonth || '' }).then(function (d) { S.fel = d; S.felBusy = 0; S.felMonth = d.month; if (S.tab === 'people') vPeople(); }, function (er) { S.felBusy = 0; ED.toast(er.message); }); } return h + '<p class="muted">讀取班表…</p></div>'; }
    h += '<p class="small muted">有些資深住院醫師（fellow）會排主治的班，例如兒科大夜。把他改成主治以後：他排的班就當主治的班，同一天同代號的學員會配給他，他也可以登入、評量 PGY。改一次就記住，之後每個月的班表都自動套用；要改回來，在下面的表把身分選「改回住院醫師」。</p>';
    h += '<div class="row"><label class="fld"><span>從哪個月的班表挑</span>' + monthOpts(F.months, F.month, 'felmonth') + '</label></div>';
    h += F.list.length ? '<div class="scroll"><table class="ad-tb"><thead><tr><th>姓名</th><th>班表上的身分</th><th>這個月的班</th><th></th></tr></thead><tbody>' + F.list.map(function (c) {
      return '<tr><td class="nm">' + esc(c.name) + '</td><td class="small">' + esc(c.title) + (c.mirror ? '<br><span class="pill">也排在主治班表</span>' : '') + (c.noAtt ? '<br><span class="pill warnp">' + c.noAtt + ' 班同代號沒有主治</span>' : '') + '</td>' +
        '<td class="small">' + c.shifts + ' 班：' + esc(c.codes) + '</td><td><button type="button" class="btn ghost" data-act="promote" data-name="' + esc(c.name) + '">改成主治</button></td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="empty">這個月的班表上沒有住院醫師可以改。</p>';
    return h + '</div>';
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
    S.B.people.forEach(function (p) { (p.planned || []).forEach(function (x) { if (list.indexOf(x) < 0) list.push(x); }); });   // 手動新增的預定月份也能先印
    list.sort().reverse();
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(list, m, 'cmonth') + '</label><button type="button" class="btn" data-act="cards">產生這個月所有 PGY 的 QR 卡片</button>' +
      '<button type="button" class="btn ghost" data-act="urlqr">網址 QR code（登入頁、使用說明）</button>' +
      (S.cards || S.urlQr ? '<button type="button" class="btn ghost" data-act="print">列印</button>' : '') + '</div>' +
      (S.urlQr ? '' : '<p class="small muted no-print">每位 PGY 一張，掃描後直接打開他的評量表（不用通行密碼；送出時要主治密碼）。PGY 的個人頁也有同一個 QR code。重設 QR code（人員頁）後舊卡片就失效。</p>');
    if (S.urlQr) {   // v3.10.1：網站網址的 QR：貼在 station 電腦、新人訓練發給 PGY
      var b = S.B.base || ED.base(), U = [['急診教學回饋系統', '主治、PGY 用手機相機掃描登入', b], ['PGY 使用說明', 'PGY 學員操作手冊', b + 'guide/pgy.html'], ['主治使用說明', '主治醫師操作說明', b + 'guide/att.html']];
      h += '<p class="small muted no-print">登入頁的 QR 可以印出來貼在 station 電腦；使用說明的 QR 可以放在新人訓練的投影片或講義。登入後左上角也有「使用說明」（PGY 看 PGY 版、主治看主治版）。</p>';
      h += '<div class="ad-cards urlq">' + U.map(function (u) { return '<div class="ad-card"><div class="ad-cn">' + esc(u[0]) + '</div>' + ED.qrSvg(u[2]) + '<div class="hint">' + esc(u[1]) + '</div><div class="url">' + esc(u[2].replace(/^https?:\/\//, '')) + '</div></div>'; }).join('') + '</div>';
      return view(h);
    }
    if (S.cards) {
      if (!S.cards.cards.length) h += '<p class="empty">' + ED.monthLabel(S.cards.month) + '班表上沒有 PGY，也沒有預定這個月來的 PGY（可以在「人員 → PGY → 手動新增 PGY」先加）。</p>';
      h += '<div class="ad-cards">' + S.cards.cards.map(function (c) {
        return '<div class="ad-card"><div class="ad-cn">' + esc(c.name) + '</div><div class="pid">' + (c.pid ? '人事號 ' + esc(c.pid) + '・' : '<span class="nopid">人事號未填・</span>') + esc(c.grade || 'PGY') + '</div>' + ED.qrSvg(c.url) + '<div class="hint">主治掃描 → 填寫教學回饋</div>' + (c.planned ? '<div class="small muted no-print">預定（班表還沒排到）</div>' : '') + '</div>';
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
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'emonth') + '</label><button type="button" class="btn ghost" data-act="csv"' + (L.length ? '' : ' disabled') + '>下載這個月（Excel）</button></div>';
    h += acadBox();
    h += '<div class="sum"><div class="hl"><b>' + c('已評') + '</b><span>已評</span></div><div class="late"><b>' + live.filter(function (e) { return e.status === '已評' && e.late; }).length + '</b><span>其中逾時完成</span></div><div><b>' + c('互動太少') + '</b><span>互動太少</span></div><div><b>' + c('PGY未到') + '</b><span>PGY 未到</span></div><div class="bad"><b>' + live.filter(function (e) { return e.flag || e.pdNote; }).length + '</b><span>需要關注／給主持人</span></div></div>';
    if (!L.length) { view(h + '<p class="empty">這個月還沒有評量。</p>'); return; }
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>日期</th><th>班別</th><th>PGY</th><th>主治</th><th>狀態</th><th class="n">病人</th><th>分數</th><th>回饋</th><th></th></tr></thead><tbody>';
    L.forEach(function (e) {
      var sc = e.asked.filter(function (k) { return e.scores[k]; }).map(function (k) { return k + ' ' + e.scores[k]; }).join('・');
      var pr = (e.procs || []).map(function (p) { return esc(p.name) + ' ' + Charts.epaChip(p.level); }).join('<br>');
      h += '<tr' + (e.deleted ? ' style="opacity:.45;text-decoration:line-through"' : '') + '><td style="white-space:nowrap">' + esc(ED.md(e.date)) + '</td><td><code>' + esc(e.code) + '</code></td><td class="nm">' + esc(e.pgy) + '</td><td style="white-space:nowrap">' + esc(e.att) +
        (e.sched.length && e.sched.indexOf(e.att) < 0 ? '<br><span class="pill">班表：' + esc(e.sched.join('、')) + '</span>' : '') + '<br><span class="small muted">' + esc(e.via || '') + '</span></td><td>' + ED.status(e.status === '已評' && e.late ? '逾期' : e.status) + '</td><td class="n">' + (e.patients === null ? '' : e.patients) + '</td><td class="small mono">' + esc(sc) + (pr ? '<div class="evproc">' + pr + '</div>' : '') + '</td>' +
        '<td class="small" style="min-width:200px">' + (e.good ? '👍 ' + esc(e.good) + '<br>' : '') + (e.better ? '➜ ' + esc(e.better) : '') +
          Object.keys(e.notes || {}).map(function (k) { return '<br><span class="muted">' + esc(k) + ' 建議：</span>' + esc(e.notes[k]); }).join('') +
          (e.procs || []).filter(function (p) { return p.note; }).map(function (p) { return '<br><span class="muted">' + esc(p.name) + ' 建議：</span>' + esc(p.note); }).join('') +
          (e.flag || e.pdNote ? '<br><b class="warn">🔒 ' + (e.flag ? '需要關注 ' : '') + esc(e.pdNote) + '</b>' : '') +
          '<br><span class="muted">送出 ' + esc(String(e.ts || '').slice(5, 16).replace('-', '/')) + (e.mt ? '・修改 ' + esc(String(e.mt).slice(5, 16).replace('-', '/')) : '') + '</span></td>' +
        '<td style="white-space:nowrap">' + (e.deleted ? '' : '<button type="button" class="btn ghost sm" data-act="editev" data-v="' + esc(e.id) + '">更正</button> ') +
        '<button type="button" class="btn ghost sm" data-act="' + (e.deleted ? 'restore' : 'delev') + '" data-v="' + esc(e.id) + '">' + (e.deleted ? '復原' : '刪除') + '</button></td></tr>';
    });
    view(h + '</tbody></table></div>');
  }
  // 整個學年度（8 月～隔年 7 月）打包下載；兩個學年度以前的評量可以封存
  function acadBox() {
    var Y = S.years;
    if (!Y) { if (!S.yBusy) { S.yBusy = 1; adm('acadYears').then(function (d) { S.years = d; S.yBusy = 0; if (S.tab === 'evals') vEvals(); }, function (er) { S.yBusy = 0; ED.toast(er.message); }); } return ''; }
    if (!Y.years.some(function (x) { return String(x.ay) === String(S.ay); })) S.ay = Y.current;
    var h = '<div class="card acad no-print"><div class="row"><b>整個學年度打包</b><label class="fld"><span>學年度（8 月～隔年 7 月）</span><select data-act="ay" aria-label="學年度">' +
      Y.years.map(function (x) { return '<option value="' + x.ay + '"' + (String(x.ay) === String(S.ay) ? ' selected' : '') + '>' + esc(x.label) + (x.evals ? '・' + x.evals + ' 份' : '') + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="btn ghost" data-act="acad">下載整個學年度（Excel）</button></div>' +
      '<p class="small muted">一個檔案裡有：評量紀錄、Procedure、PGY 彙整（各題平均；PGY1 隔年回來當 PGY2 的，會列出其他學年度也來過的月份）、每月補助、補登。只有按下載時才讀資料，平常的操作速度不受影響。</p>';
    var arc = Y.years.filter(function (x) { return x.canArchive; });
    h += '<p class="small muted">「評量紀錄」目前 ' + Y.rows + ' 筆（約一個學年度 1,500 筆）。目前和前一個學年度要留著，PGY1 隔年回來時個人評估歷程才看得到前後比較；更早的學年度可以封存到同一份試算表的「評量封存」分頁，網頁會比較快，打包下載時一樣會帶進來。' +
      (Y.years.some(function (x) { return x.archived; }) ? '已封存：' + Y.years.filter(function (x) { return x.archived; }).map(function (x) { return esc(x.label) + ' ' + x.archived + ' 筆'; }).join('、') + '。' : '') + '</p>';
    if (arc.length) h += '<div class="row">' + arc.map(function (x) { return '<button type="button" class="btn ghost" data-act="archive" data-v="' + x.ay + '">封存 ' + esc(x.label) + '（' + x.live + ' 筆）</button>'; }).join('') + '</div>';
    return h + '</div>';
  }
  function acadSheets(d) {
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    var avg = function (a) { return a.length ? r2(a.reduce(function (t, x) { return t + x; }, 0) / a.length) : ''; };
    var codes = d.bank.map(function (b) { return b.code; }), fixed = d.bank.filter(function (b) { return b.fixed; }).map(function (b) { return b.code; });
    var y0 = d.from.slice(0, 7), y1 = d.to.slice(0, 7), lm = function (m) { return (+m.slice(5, 7)) + ' 月'; };
    var pg = [['PGY', '年級', '人事號', '學校', '這個學年度的月份', '其他學年度也來過', '已評', '其中逾時完成', '互動太少', 'PGY 未到', '必問題平均'].concat(d.bank.map(function (b) { return b.code + ' ' + b.title; })).concat(['Procedure 次數'])];
    d.pgys.forEach(function (p) {
      var E = d.evals.filter(function (e) { return e.pgy === p.name && !e.deleted; }), done = E.filter(function (e) { return e.status === '已評'; });
      var sc = function (c) { return done.map(function (e) { return e.scores[c]; }).filter(Boolean); };
      var mine = p.months.filter(function (m) { return m >= y0 && m <= y1; }), other = p.months.filter(function (m) { return m < y0 || m > y1; });
      E.forEach(function (e) { var m = e.date.slice(0, 7); if (mine.indexOf(m) < 0) mine.push(m); });
      var grade = (done[done.length - 1] || E[E.length - 1] || {}).grade || p.grade;
      pg.push([p.name, grade, p.pid, p.school, mine.sort().map(lm).join('、'), other.map(function (m) { return ED.monthLabel(m); }).join('、'), done.length,
        done.filter(function (e) { return e.late; }).length, E.filter(function (e) { return e.status === '互動太少'; }).length, E.filter(function (e) { return e.status === 'PGY未到'; }).length,
        avg([].concat.apply([], fixed.map(sc)))].concat(codes.map(function (c) { var v = sc(c); return v.length ? avg(v) + '（' + v.length + '）' : ''; }))
        .concat([done.reduce(function (t, e) { return t + (e.procs || []).length; }, 0)]));
    });
    var rp = [['月份', '主治', '人事號', '應評', '已評', '逾時完成', '完成率（%）', '未評', '互動太少', 'PGY 未到', '不列入', '補助份數', '金額']];
    d.report.forEach(function (m) { m.summary.forEach(function (r) { rp.push([m.month, r.name, r.pid, r.expected, r.done, r.late, r.rate === null ? '' : r.rate, r.missing, r.low, r.absent, r.excluded, r.units, r.amount === null ? '' : r.amount]); }); });
    var aj = [['日期', '班別', 'PGY', '主治', '類型', '病人數', '原因', '備註', '填寫者', '時間']];
    d.adj.forEach(function (a) { aj.push([a.date, a.code, a.pgy, a.att, a.type, a.patients === null ? '' : a.patients, a.reason, a.note, a.by, a.ts]); });
    return [{ name: '評量紀錄', rows: evalRows(d.evals) }, { name: 'Procedure', rows: procRows(d.evals) }, { name: 'PGY 彙整', rows: pg }, { name: '補助（每月）', rows: rp }, { name: '補登', rows: aj }];
  }
  function evalRows(L) {
    var codes = {};
    L.forEach(function (e) { e.asked.forEach(function (k) { codes[k] = 1; }); });
    var cs = Object.keys(codes).sort();
    // 每題的「建議」接在分數後面（「代號 建議」欄），procedure 的建議在「Procedure 建議」欄
    var noteCs = cs.filter(function (k) { return L.some(function (e) { return e.notes && e.notes[k]; }); });
    return [['編號', '日期', '班別', '時段', 'PGY', 'PGY人事號', '年級', '主治', '主治人事號', '班表主治', '狀態', '逾時完成', '病人數'].concat(cs).concat(noteCs.map(function (k) { return k + ' 建議'; }))
      .concat(['Procedure', 'Procedure 建議', '做得好', '下次可以更好', '需要關注', '給主持人', '處理狀態', '處理紀錄', '來源', '驗證', '送出時間', '修改時間', '刪除'])].concat(L.map(function (e) {
      return [e.id, e.date, e.code, e.period, e.pgy, e.pgyPid || '', e.grade, e.att, e.attPid || '', e.sched.join('、'), e.status, e.late ? '是' : '', e.patients === null ? '' : e.patients].concat(cs.map(function (k) { return e.scores[k] || ''; }))
        .concat(noteCs.map(function (k) { return (e.notes || {})[k] || ''; }))
        .concat([e.procText || '', (e.procs || []).filter(function (p) { return p.note; }).map(function (p) { return p.name + ' ' + p.level + '：' + p.note; }).join('；'), e.good, e.better, e.flag ? '是' : '', e.pdNote, e.handled || '', e.handleNote || '', e.via, e.auth, e.ts, e.mt, e.deleted ? '是' : '']);
    }));
  }
  // Procedure 一項一列（方便用樞紐分析看每一項 procedure 的等級）
  var EPA_D = { '2a': '教師在旁逐步共同操作', '2b': '教師在旁必要時協助', '3a': '教師事後重點確認', '3b': '必要時知會教師確認', '4': '獨立執行' };
  function procRows(L) {
    var out = [['編號', '日期', '班別', 'PGY', '年級', '主治', 'Procedure', '等級', '等級說明', '建議', '送出時間']];
    L.forEach(function (e) { if (e.deleted || e.status !== '已評') return; (e.procs || []).forEach(function (p) { out.push([e.id, e.date, e.code, e.pgy, e.grade, e.att, p.name, p.level, EPA_D[p.level] || '', p.note || '', e.ts]); }); });
    return out;
  }
  function editEval(id) {
    var e = S.evals.list.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var sel = function (name, list, cur) { return '<select name="' + name + '">' + list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select>'; };
    var atts = attendings(); if (atts.indexOf(e.att) < 0) atts.unshift(e.att);
    var pg = pgyNames(); if (pg.indexOf(e.pgy) < 0) pg.unshift(e.pgy);
    var body = '<div class="ad-set" style="grid-template-columns:90px minmax(0,1fr)">' +
      '<label>日期</label><input type="date" name="date" value="' + esc(e.date) + '"><label>班別</label><input name="code" value="' + esc(e.code) + '">' +
      '<label>主治</label>' + sel('att', atts, e.att) + '<label>PGY</label>' + sel('pgy', pg, e.pgy) + '<label>狀態</label>' + sel('status', ['已評', '互動太少', 'PGY未到'], e.status) +
      '<label>病人數 <small class="muted">（這一班的；' + (e.patSrc === '學員' ? '目前是 PGY 自己填的，' : '') + '改了會存成補登）</small></label><input name="patients" inputmode="numeric" value="' + esc(e.patients === null || e.patients === undefined ? '' : e.patients) + '">' +
      '<label>Procedure</label><input name="procs" value="' + esc(e.procText || '') + '" placeholder="例如：傷口縫合 3a；導尿管置放 2b">' +
      '<label>原因</label><input name="reason" placeholder="例如：換班後選錯主治"></div>' +
      '<p class="small muted">分數與回饋內容不能改；Procedure 的格式是「名稱 等級」，多項用；分隔（等級：2a、2b、3a、3b、4）。更正會留在「修改紀錄」。</p>';
    modal('更正評量（' + ED.md(e.date) + ' ' + e.pgy + '）', body, [{ label: '取消', ghost: true, value: false }, { label: '儲存更正', value: 'form' }]).then(function (f) {
      if (!f) return;
      var fields = {};
      ['date', 'code', 'att', 'pgy', 'status', 'patients'].forEach(function (k) { var old = k === 'patients' ? (e.patients === null ? '' : String(e.patients)) : String(e[k]); if (String(f[k]).trim() !== old) fields[k] = String(f[k]).trim(); });
      if (String(f.procs || '').trim() !== String(e.procText || '')) fields.procs = String(f.procs || '').trim();
      if (!Object.keys(fields).length) { ED.toast('沒有變更'); return; }
      adm('editEval', { id: id, fields: fields, reason: f.reason }).then(function () { S.evals = null; vEvals(); ED.toast('已更正'); }, function (er) { ED.toast(er.message); });
    });
  }

  /* ---------- 進度：每位主治／PGY 每一班的評量與病人數；月底清單（補登病人數、不列入） ---------- */
  var PS = {   // 狀態 → [樣式, 符號, 說明]
    done: ['p-done', '', '已評'], late: ['p-late', '', '逾時完成（下班超過期限才評，一樣算完成）'], fill: ['p-fill', '?', '已評，PGY 還沒填病人數'], miss: ['p-miss', '✗', '未評（已過期限）'],
    wait: ['p-wait', '…', '待評（還在期限內）'], ex: ['p-ex', '免', '不列入（請假、換班）'], na: ['p-na', '–', 'PGY 未到／由他人評／互動太少'], soon: ['p-soon', '', '還沒到'], none: ['p-none', '無', '班表上找不到同代號主治'] };
  function has(v) { return v !== null && v !== undefined && v !== ''; }
  function dcode(date, wd, code) { return '<span class="dc-d">' + esc(ED.md(date)) + '<small>（' + esc(wd) + '）</small></span> <code>' + esc(code) + '</code>'; }
  function pclass(r) {
    if (r.status === '已評' || r.status === '逾期') return !has(r.patients) ? 'fill' : (r.status === '逾期' ? 'late' : 'done');
    if (r.status === '不列入') return 'ex';
    return { '未評': 'miss', '待評': 'wait', '未開始': 'soon', '無對應主治': 'none' }[r.status] || 'na';
  }
  // PGY 視角：同一班有好幾位主治時，合成一格（有人評了就算已評）；病人數是這一班的（補登優先）
  function pgyShift(arr) {
    var ev = arr.filter(function (r) { return r.status === '已評' || r.status === '逾期'; });
    var pick = ev.filter(function (r) { return has(r.patients); })[0] || ev[0];
    if (!pick) ['互動太少', '未評', '待評', '不列入', 'PGY未到', '由他人評', '無對應主治', '未開始'].some(function (st) { pick = arr.filter(function (r) { return r.status === st; })[0]; return !!pick; });
    pick = pick || arr[0];
    var withN = arr.filter(function (r) { return has(r.patients); })[0];
    return { pgy: pick.pgy, grade: pick.grade, date: pick.date, wd: pick.wd, code: pick.code, status: pick.status, reason: pick.reason, whole: pick.whole, patients: withN ? withN.patients : null, src: withN ? withN.src : '', nId: withN ? withN.nId : '',
      needN: arr.some(function (r) { return r.needN; }), id: pick.id, att: pick.att, atts: arr.map(function (r) { return r.att; }).filter(Boolean), rows: arr };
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
  function progStats(rows, hours, byAtt) {
    var all = rows; if (byAtt) rows = rows.filter(function (r) { return !r.outside; });   // v3.9：主治視角只算線上班表（含調班）的班；班表外另外標
    var c = function (k) { return rows.filter(function (r) { return pclass(r) === k; }).length; };
    var withN = rows.filter(function (r) { return has(r.patients); });
    var sum = withN.reduce(function (t, r) { return t + r.patients; }, 0), avg = withN.length ? sum / withN.length : null;
    return { shifts: rows.filter(function (r) { return r.status !== '不列入'; }).length, done: c('done') + c('late') + c('fill'), late: c('late'), miss: c('miss'), wait: c('wait'), ex: c('ex'),
      fill: byAtt ? c('fill') : rows.filter(function (r) { return r.needN && !has(r.patients); }).length, n: withN.length,
      avg: avg === null ? null : Math.round(avg * 10) / 10, pph: avg === null ? null : Math.round(avg / hours * 100) / 100, outside: all.length - rows.length };
  }
  function progBar(m, list) {
    return '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(list, m, 'progmonth') + '</label>' +
      '<div class="chips seg"><button type="button" class="chip" data-act="progsub" data-v="grid" aria-pressed="' + (S.progSub !== 'end') + '">每日進度</button><button type="button" class="chip" data-act="progsub" data-v="end" aria-pressed="' + (S.progSub === 'end') + '">月底清單（補登）</button></div>' +
      (S.progSub === 'end' ? '' : '<div class="chips seg"><button type="button" class="chip" data-act="progview" data-v="att" aria-pressed="' + (S.progView !== 'pgy') + '">依主治</button><button type="button" class="chip" data-act="progview" data-v="pgy" aria-pressed="' + (S.progView === 'pgy') + '">依 PGY</button></div>' +
        '<button type="button" class="chip" data-act="progtodo" aria-pressed="' + !!S.progTodo + '">只看有待補的</button>') + '</div>';
  }
  function progMonthDefault() {
    if (S.progMonth) return S.progMonth;
    if (S.progSub === 'end' && +new Date(Date.now() + 8 * 3600e3).toISOString().slice(8, 10) <= 10) { var d = new Date(Date.now() + 8 * 3600e3); d.setUTCDate(0); return d.toISOString().slice(0, 7); }
    return now();
  }
  function vProg() {
    if (S.progSub === 'end') return vEnd();
    var m = progMonthDefault();
    if (!S.prog || S.prog.month !== m) {
      view('<p class="muted">整理中…</p>');
      adm('progress', { month: m }).then(function (d) { S.prog = d; vProg(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.prog, byAtt = S.progView !== 'pgy', G = progGroups(R, byAtt), names = Object.keys(G);
    var stat = {}; names.forEach(function (n) { stat[n] = progStats(G[n], R.hours, byAtt); });
    if (S.progTodo) names = names.filter(function (n) { return stat[n].miss || stat[n].fill; });
    names.sort(function (a, b) { return byAtt ? a.localeCompare(b, 'zh-Hant') : ((G[a][0].grade < G[b][0].grade ? 1 : G[a][0].grade > G[b][0].grade ? -1 : 0) || a.localeCompare(b, 'zh-Hant')); });
    var h = progBar(m, R.months.indexOf(m) >= 0 ? R.months : [m].concat(R.months));
    h += '<p class="small muted">每一格是一班（有帶 PGY 的班），點一下可以補病人數或標示不列入：數字＝已評、當班病人數（<b class="p-late-t">橘色</b>＝超過評量期限（' + esc(R.deadline) + '）才評，一樣算完成）；<b>?</b>＝已評，但 PGY 還沒填病人數；<b>✗</b>＝超過評量期限還沒評；<b>…</b>＝還在期限內；<b>免</b>＝請假、換班，不列入。PPH＝平均每班病人數 ÷ ' + R.hours + ' 小時' +
      (R.target ? '，目標 ' + R.target : '') + '（「設定」可改）。</p>';
    h += '<div class="p-legend small">' + ['done', 'late', 'fill', 'miss', 'wait', 'ex', 'na'].concat(byAtt ? [] : ['none']).map(function (k) { return '<span><i class="pc ' + PS[k][0] + '">' + (k === 'done' || k === 'late' ? '12' : PS[k][1]) + '</i>' + PS[k][2] + '</span>'; }).join('') + '</div>';
    if (!names.length) { view(h + '<p class="empty">' + (S.progTodo ? '沒有待補的班。' : '這個月沒有帶 PGY 的班。') + '</p>'); return; }
    var y = +m.slice(0, 4), mo = +m.slice(5, 7), WD = '日一二三四五六';
    var days = []; for (var d = 1; d <= R.days; d++) days.push({ d: d, w: new Date(y, mo - 1, d).getDay() });
    h += '<div class="scroll"><table class="prog"><thead><tr><th class="nm">' + (byAtt ? '主治' : 'PGY') + '</th>' +
      '<th class="n">班數</th><th class="n">已評</th><th class="n">未評</th><th class="n">' + (byAtt ? 'PGY 未填<br>病人數' : '待補<br>病人數') + '</th><th class="n">平均<br>病人數</th><th class="n last">PPH</th>' +
      days.map(function (x) { return '<th class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '">' + x.d + '<small>' + WD.charAt(x.w) + '</small></th>'; }).join('') + '</tr></thead><tbody>';
    var cells = [];
    names.forEach(function (n) {
      var rows = G[n], st = stat[n], byDay = {};
      rows.forEach(function (r) { var dd = +r.date.slice(8, 10); (byDay[dd] = byDay[dd] || []).push(r); });
      h += '<tr><th class="nm">' + esc(n) + (byAtt ? '' : ' <small>' + esc(rows[0].grade || 'PGY') + '</small>') + '</th>' +
        '<td class="n">' + st.shifts + '</td><td class="n">' + st.done + (st.late ? '<small class="p-late-t">（' + st.late + ' 逾時）</small>' : '') + (st.outside ? '<small class="muted">（另有班表外 ' + st.outside + '）</small>' : '') + '</td><td class="n' + (st.miss ? ' warn' : '') + '">' + st.miss + '</td><td class="n' + (st.fill && !byAtt ? ' warn' : byAtt ? ' muted' : '') + '">' + st.fill + '</td>' +
        '<td class="n">' + (st.avg === null ? '—' : st.avg) + '</td><td class="n last' + (R.target && st.pph !== null && st.pph < R.target ? ' below' : '') + '">' + (st.pph === null ? '—' : st.pph) + '</td>' + days.map(function (x) {
        var arr = byDay[x.d]; if (!arr) return '<td class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '"></td>';
        return '<td class="' + (x.w === 0 || x.w === 6 ? 'we' : '') + '">' + arr.map(function (r) {
          var k = pclass(r), txt = k === 'done' || k === 'late' ? r.patients : PS[k][1];
          var who = byAtt ? r.pgy : (r.atts && r.atts.length ? '主治 ' + r.atts.join('、') : '');
          var tip = ED.md(r.date) + '（' + r.wd + '）' + r.code + '　' + who + '：' + (k === 'done' || k === 'late' ? PS[k][2] + '，病人 ' + r.patients + '（PPH ' + Math.round(r.patients / R.hours * 100) / 100 + '）' :
            r.status === '由他人評' ? '由 ' + (r.by || '別的主治') + ' 評' : r.status === '不列入' ? '不列入（' + (r.reason || '') + '）' : PS[k][2] + (has(r.patients) ? '；病人 ' + r.patients : '')) + (r.src === '補登' ? '（病人數為助理補登）' : r.src === '學員' ? '（病人數是 PGY 自己填的）' : '');
          var i = cells.length; cells.push(r);
          var click = k !== 'soon' && r.status !== '由他人評';
          if (byAtt && r.outside) tip += '（班表外：線上班表上這一班不是他，不算應評與補助）';
          return '<' + (click ? 'button type="button" data-act="progcell" data-v="' + i + '"' : 'span') + ' class="pc ' + PS[k][0] + (r.src === '補登' && (k === 'done' || k === 'late') ? ' adj' : '') + (byAtt && r.outside ? ' out' : '') + '" data-tip="' + esc(tip + (click ? '　（點一下補病人數或標示不列入）' : '')) + '" aria-label="' + esc(tip) + '">' + esc(txt) + (byAtt && r.outside ? '<sup>外</sup>' : '') + '</' + (click ? 'button' : 'span') + '>';
        }).join('') + '</td>';
      }).join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    S.progCells = cells;
    // 待補清單：未評（已過期限）、病人數待補
    var todo = [];
    names.forEach(function (n) { G[n].forEach(function (r) { var k = pclass(r); if (k === 'miss' || (!byAtt && r.needN && !has(r.patients))) todo.push({ who: n, r: r, k: k === 'miss' ? 'miss' : 'fill' }); }); });
    h += '<h3>待補清單（' + todo.length + '）</h3><p class="small muted">' + (byAtt ? '主治視角只列「未評」；病人數由 PGY 自己填，切到 PGY 視角看誰還沒填。' : '「病人數待補」請提醒 PGY 到自己的頁面填（掃 QR code 的頁面就有）。') + '要代補病人數或把請假、換班標示「不列入」，用上面的「月底清單（補登）」一次處理比較快。</p>';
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
  function copyText(text, msg) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { ED.toast(msg || '已複製'); }, function () { ED.toast('複製失敗'); }); else ED.toast('這個瀏覽器不能自動複製');
  }
  function copyTodo() {
    var byAtt = S.progView !== 'pgy', lines = {};
    (S.progTodoList || []).forEach(function (x) { (lines[x.who] = lines[x.who] || []).push(ED.md(x.r.date) + ' ' + x.r.code + ' ' + (byAtt ? x.r.pgy : (x.r.atts || []).join('、')) + '（' + (x.k === 'miss' ? '未評' : '病人數待補') + '）'); });
    copyText(Object.keys(lines).map(function (n) { return n + '：' + lines[n].join('、'); }).join('\n'), '已複製，可以貼到群組提醒');
  }
  function reasonOpts(name, list, cur) {
    return '<select name="' + name + '"><option value="">（不變）</option>' + list.map(function (r) { return '<option' + (r === cur ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select>';
  }
  // 點進度表的一格：補病人數（不必有評量）、標示不列入或恢復
  function progCell(i) {
    var r = S.progCells && S.progCells[+i]; if (!r) return;
    var R = S.prog, rows = r.rows || [r], atts = (r.atts || [r.att]).filter(Boolean);
    var exAtt = rows.filter(function (x) { return x.status === '不列入'; })[0];
    var body = '<p class="small">' + rows.map(function (x) { return esc(x.att ? '主治 ' + x.att : '班表上找不到同代號主治') + '：' + esc(ED.statusLabel(x.status)) + (x.status === '不列入' ? '（' + esc(x.reason) + (x.whole ? '，整班' : '') + '）' : '') + (x.status === '由他人評' ? '（' + esc(x.by) + '）' : ''); }).join('<br>') + '</p>' +
      '<div class="ad-set" style="grid-template-columns:96px minmax(0,1fr)"><label>病人數</label><div><input name="n" inputmode="numeric" value="' + esc(has(r.patients) ? r.patients : '') + '" placeholder="0–99" style="width:110px"> <span class="small muted">' +
      (r.src === '補登' ? '目前是助理補登的；清空＝刪掉補登' : r.src === '評量' ? '來自主治的評量；改這裡＝更正那份評量' : '還沒有') + '</span></div>' +
      '<label>不列入</label><div>' + reasonOpts('reason', atts.length ? (R.reasons || ['PGY 請假', '主治請假', '換班', '其他']) : ['PGY 請假'], '') + (atts.length > 1 ? ' <select name="att">' + atts.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select>' : '') +
      '<p class="small muted" style="margin:4px 0 0">PGY 請假＝這一班整班不算（每位主治都不用評、不用病人數）；主治請假、換班、其他＝只有' + (atts.length > 1 ? '選的這位' : '這位') + '主治不用評。</p></div>' +
      '<label>備註</label><input name="note" placeholder="例如：臨時病假"></div>';
    var btns = [{ label: '取消', ghost: true, value: false }];
    if (exAtt) btns.push({ label: '恢復列入', ghost: true, value: 'restore' });
    btns.push({ label: '儲存', value: 'form' });
    modal(ED.md(r.date) + '（' + r.wd + '）' + r.code + '　' + r.pgy, body, btns).then(function (f) {
      if (!f) return;
      var base = { date: r.date, code: r.code, pgy: r.pgy }, items = [], fix = null;
      if (f === 'restore') rows.filter(function (x) { return x.status === '不列入'; }).forEach(function (x) { items.push(Object.assign({ act: 'restore', att: x.whole ? '' : x.att }, base)); });
      else {
        var n = String(f.n || '').trim(), old = has(r.patients) ? String(r.patients) : '';
        if (n !== old && (n !== '' || r.src)) {
          if (n !== '' && !/^\d{1,2}$/.test(n)) { ED.toast('病人數請填 0–99'); return; }
          if (r.src === '評量' && r.nId) fix = { id: r.nId, patients: n };          // 主治評量裡填的 → 更正那份評量
          else items.push(Object.assign({ act: 'n', n: n }, base));                 // 沒有評量或評量沒填 → 補登
        }
        if (f.reason) items.push(Object.assign({ act: 'x', reason: f.reason, note: f.note || '', att: f.att || atts[0] || '' }, base));
      }
      if (!items.length && !fix) { ED.toast('沒有變更'); return; }
      (fix ? adm('setPatients', fix) : Promise.resolve()).then(function () {
        return items.length ? adm('adjust', { month: R.month, view: 'progress', items: items }).then(function (d) { return d.progress; }) : adm('progress', { month: R.month });
      }).then(function (pg) { S.prog = pg; S.rep = null; S.pr = null; S.end = null; S.evals = null; vProg(); ED.toast('已儲存'); }, function (er) { ED.toast(er.message); });
    });
  }

  /* ---------- 月底清單：病人數待補（助理直接補，不必有評量）、未評（請假、換班 → 不列入） ---------- */
  function vEnd() {
    var m = progMonthDefault();
    if (!S.end || S.end.month !== m) {
      view(progBar(m, monthsAll()) + '<p class="muted">整理中…</p>');
      adm('monthEnd', { month: m }).then(function (d) { S.end = d; S.progMonth = d.month; vEnd(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.end, mlist = R.months.indexOf(m) >= 0 ? R.months : [m].concat(R.months);
    var h = progBar(m, mlist);
    h += '<div class="card endinfo"><p style="margin:0">' + (R.complete ? '這個月每一班的評量期限（' + esc(R.deadline) + '）都已經過了，清單是最後結果。' : '這個月還有班在評量期限內' + (R.lastDue ? '（最後一班的期限 ' + esc(ED.md(R.lastDue.slice(0, 10)) + ' ' + R.lastDue.slice(11)) + '）' : '') + '，清單還會變。') +
      '每月期限都過了以後，系統會在早上 8 點把上個月的清單寄給「設定」的「月底清單寄給」（空白＝計畫主持人）' + (S.B.monthEndTrigger ? '' : '<b class="warn">；自動寄信還沒開啟：試算表選單「急診評量 → 安裝自動排程」</b>') + '。</p>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn ghost" data-act="endmail">現在把這個月的清單寄出</button><button type="button" class="btn ghost" data-act="endcopy">複製清單</button>' +
      '<button type="button" class="btn ghost" data-act="endxlsx">下載 Excel</button></div><p class="small muted" style="margin:8px 0 0">Excel 的「病人數待補」最後一欄填好病人數後，整張複製貼到下面的「從 Excel 貼上」就能一次補登。</p></div>';
    // 一、病人數待補
    h += '<h3>一、病人數待補（' + R.patients.length + ' 班）</h3><p class="small muted">PGY 有上班、已經下班，但還沒填病人數（病人數由 PGY 在自己的頁面填）。可以提醒 PGY，或由助理直接填，不必有評量；填好按「儲存」。PGY 那天沒來，按「PGY 請假」。</p>';
    if (!R.patients.length) h += '<p class="empty">沒有待補的病人數。</p>';
    else {
      h += '<details class="card imp"><summary><b>從 Excel 貼上</b>（四欄：日期、班別、PGY、病人數；日期可以寫 12/5 或 2026-12-05）</summary><textarea id="endpaste" rows="5" placeholder="12/5&#9;D2&#9;王大明&#9;14"></textarea>' +
        '<div class="row"><button type="button" class="btn ghost" data-act="endpaste">填入下面的表</button><span class="small muted" id="endpastemsg"></span></div></details>';
      h += '<div class="scroll"><table class="ad-tb endtb"><thead><tr><th>日期・班別</th><th>PGY</th><th>主治</th><th>評量</th><th>病人數</th><th></th></tr></thead><tbody>' + R.patients.map(function (x, i) {
        return '<tr data-i="' + i + '"><td style="white-space:nowrap">' + dcode(x.date, x.wd, x.code) + '</td><td class="nm">' + esc(x.pgy) + ' <small class="muted">' + esc(x.grade || '') + '</small></td><td>' + esc(x.atts.join('、') || '（找不到同代號主治）') + '</td>' +
          '<td class="small">' + esc(x.ev) + '</td><td><input type="text" inputmode="numeric" data-endn="' + i + '" style="width:72px" placeholder="人數" aria-label="' + esc(ED.md(x.date) + ' ' + x.pgy + ' 的病人數') + '"></td>' +
          '<td><button type="button" class="btn ghost sm" data-act="endleave" data-v="' + i + '">PGY 請假</button></td></tr>';
      }).join('') + '</tbody></table></div><div class="row" style="margin-top:8px"><button type="button" class="btn" data-act="endsave">儲存填好的病人數</button><span class="small muted">空白的列不會動。</span></div>';
    }
    // 二、未評
    h += '<h3>二、未評（' + R.missing.length + ' 筆）' + (R.pending || R.upcoming ? '<small class="muted">　另有' + (R.pending ? ' ' + R.pending + ' 筆還在期限內' : '') + (R.upcoming ? (R.pending ? '、' : ' ') + R.upcoming + ' 筆還沒到' : '') + '</small>' : '') + '</h3><p class="small muted">超過評量期限（' + esc(R.deadline) + '）還沒評。如果是臨時請假或換班，選原因後按「不列入」：不算應評、不列入補助與完成率；之後可以恢復。</p>';
    if (!R.missing.length) h += '<p class="empty">沒有未評的班。</p>';
    else h += '<div class="scroll"><table class="ad-tb endtb"><thead><tr><th>日期・班別</th><th>主治</th><th>PGY</th><th>原因</th><th>備註</th><th></th></tr></thead><tbody>' + R.missing.map(function (x, i) {
      return '<tr><td style="white-space:nowrap">' + dcode(x.date, x.wd, x.code) + '</td><td class="nm">' + esc(x.att) + '</td><td>' + esc(x.pgy) + ' <small class="muted">' + esc(x.grade || '') + '</small></td>' +
        '<td><select data-endr="' + i + '">' + R.reasons.map(function (r) { return '<option' + (r === '主治請假' ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></td>' +
        '<td><input type="text" data-endnote="' + i + '" placeholder="（可不填）" style="min-width:120px"></td><td><button type="button" class="btn ghost sm" data-act="endex" data-v="' + i + '">不列入</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    // 三、已不列入
    h += '<h3>已標示不列入（' + R.excluded.length + ' 筆）</h3>';
    if (!R.excluded.length) h += '<p class="empty">沒有。</p>';
    else h += '<div class="scroll"><table class="ad-tb endtb"><thead><tr><th>日期・班別</th><th>PGY</th><th>範圍</th><th>原因</th><th>備註</th><th>誰・何時</th><th></th></tr></thead><tbody>' + R.excluded.map(function (x, i) {
      return '<tr' + (x.off ? ' class="dim"' : '') + '><td style="white-space:nowrap">' + dcode(x.date, x.wd, x.code) + '</td><td class="nm">' + esc(x.pgy) + '</td><td>' + (x.att ? '主治 ' + esc(x.att) : '<b>整班</b>') + '</td><td>' + esc(x.reason) + (x.off ? '<br><span class="small warn">已經有評量，這筆不生效</span>' : '') + '</td><td class="small">' + esc(x.note || '') + '</td>' +
        '<td class="small muted">' + esc(x.by) + '・' + esc(String(x.ts).slice(5)) + '</td><td><button type="button" class="btn ghost sm" data-act="endrestore" data-v="' + i + '">恢復</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    // 四、已補登的病人數
    h += '<h3>已填的病人數（PGY 自己填＋助理補登，' + R.filled.length + ' 班）</h3>';
    if (!R.filled.length) h += '<p class="empty">沒有。</p>';
    else h += '<div class="scroll"><table class="ad-tb endtb"><thead><tr><th>日期・班別</th><th>PGY</th><th class="n">病人數</th><th class="n">舊版評量裡的</th><th>誰・何時</th><th></th></tr></thead><tbody>' + R.filled.map(function (x, i) {
      return '<tr><td style="white-space:nowrap">' + dcode(x.date, x.wd, x.code) + '</td><td class="nm">' + esc(x.pgy) + '</td><td class="n"><b>' + esc(x.n) + '</b></td><td class="n">' + (has(x.evN) ? esc(x.evN) + '<span class="small muted">（不採用）</span>' : '—') + '</td>' +
        '<td class="small muted">' + (x.by === x.pgy ? 'PGY 自己填' : esc(x.by)) + '・' + esc(String(x.ts).slice(5)) + '</td><td><button type="button" class="btn ghost sm" data-act="endclear" data-v="' + i + '">清除</button></td></tr>';
    }).join('') + '</tbody></table></div><p class="small muted">以最後填的為準（PGY 自己填或助理補登）。「舊版評量裡的」＝v3.8 以前主治在評量裡填的，只在沒有人填時才用。「清除」＝刪掉這個數字。</p>';
    if (R.orphans.length) h += '<div class="card warnbox"><b>班表改過、找不到對應班的補登 ' + R.orphans.length + ' 筆</b>（不會算進任何報表）：' + R.orphans.map(function (o) { return esc(ED.md(o.date) + ' ' + o.code + ' ' + o.pgy + ' ' + o.type + (has(o.n) ? ' ' + o.n : '') + (o.reason ? ' ' + o.reason : '')); }).join('、') + '。需要的話到試算表「補登」分頁刪掉那幾列。</div>';
    view(h);
  }
  function endAdjust(items, msg) {
    if (!items.length) { ED.toast('沒有要儲存的資料'); return; }
    adm('adjust', { month: S.end.month, items: items }).then(function (d) { S.end = d.monthEnd; S.prog = null; S.rep = null; S.pr = null; vEnd(); ED.toast(msg || ('已儲存 ' + d.changed + ' 筆')); }, function (er) { ED.toast(er.message); });
  }
  function endKey(x) { return { date: x.date, code: x.code, pgy: x.pgy }; }
  // 貼上：日期（12/5、2026-12-05、115/12/5）、班別、PGY、病人數 → 填進表格（不會直接存）
  function endPaste() {
    var R = S.end, txt = (document.getElementById('endpaste') || {}).value || '', msg = document.getElementById('endpastemsg'), y = +R.month.slice(0, 4), ok = 0, bad = [];
    var norm = function (d) {
      d = String(d || '').trim().replace(/[.\/年月]/g, '-').replace(/日$/, '');
      var p = d.split('-').filter(String).map(Number);
      if (p.length === 2) p = [y, p[0], p[1]]; else if (p.length === 3 && p[0] < 1000) p[0] += 1911;
      return p.length === 3 && p.every(function (v) { return v > 0; }) ? p[0] + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2) : '';
    };
    txt.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String).forEach(function (l) {
      var c = l.indexOf('\t') >= 0 ? l.split('\t') : l.split(/[,，]|\s+/);
      c = c.map(function (v) { return String(v).trim(); }).filter(String);
      if (c.length < 4 || !/^\d{1,2}$/.test(c[c.length - 1])) return;      // 標題列、還沒填的列：略過
      var date = norm(c[0]), code = c[1], pgy = c[2], n = c[c.length - 1];
      var i = -1; R.patients.some(function (x, k) { if (x.date === date && x.code === code && x.pgy === pgy) { i = k; return true; } return false; });
      var inp = i >= 0 ? root.querySelector('[data-endn="' + i + '"]') : null;
      if (inp) { inp.value = n; inp.classList.add('filled'); ok++; } else bad.push(l);
    });
    if (msg) msg.textContent = '填入 ' + ok + ' 班' + (bad.length ? '；對不上 ' + bad.length + ' 列（日期、班別、姓名要和表格一樣）：' + bad.slice(0, 3).join('｜') + (bad.length > 3 ? '…' : '') : '') + '。檢查後按「儲存填好的病人數」。';
  }
  function endXlsx() {
    var R = S.end, atts = function (x) { return x.atts.join('、'); };
    xlsxDownload('月底清單_' + R.month + '.xlsx', [
      { name: '病人數待補', rows: [['日期', '班別', 'PGY', '主治', '評量', '病人數']].concat(R.patients.map(function (x) { return [x.date, x.code, x.pgy, atts(x), x.ev, '']; })) },
      { name: '未評', rows: [['日期', '星期', '班別', '主治', 'PGY', '年級', '期限']].concat(R.missing.map(function (x) { return [x.date, x.wd, x.code, x.att, x.pgy, x.grade, x.due]; })) },
      { name: '不列入', rows: [['日期', '班別', 'PGY', '範圍', '原因', '備註', '誰', '時間']].concat(R.excluded.map(function (x) { return [x.date, x.code, x.pgy, x.att ? '主治 ' + x.att : '整班', x.reason + (x.off ? '（已有評量，不生效）' : ''), x.note || '', x.by, x.ts]; })) },
      { name: '已填病人數', rows: [['日期', '班別', 'PGY', '病人數', '舊版評量裡的病人數', '誰', '時間']].concat(R.filled.map(function (x) { return [x.date, x.code, x.pgy, x.n, has(x.evN) ? x.evN : '', x.by === x.pgy ? 'PGY 自己填' : x.by, x.ts]; })) }
    ]);
  }
  function endText() {
    var R = S.end, md = function (x) { return ED.md(x.date) + '（' + x.wd + '）' + x.code; }, L = [ED.monthLabel(R.month) + ' 月底清單'];
    L.push('', '病人數待補 ' + R.patients.length + ' 班：'); R.patients.forEach(function (x) { L.push(md(x) + ' ' + x.pgy + '（主治 ' + (x.atts.join('、') || '—') + '）'); });
    L.push('', '未評 ' + R.missing.length + ' 筆：'); R.missing.forEach(function (x) { L.push(md(x) + ' 主治 ' + x.att + ' → ' + x.pgy); });
    return L.join('\n');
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
    var tot = { shifts: 0, expected: 0, done: 0, late: 0, completed: 0, missing: 0, pending: 0, low: 0, absent: 0, byOther: 0, excluded: 0, outside: 0, units: 0, amount: 0, patients: 0, patShifts: 0 };
    rows.forEach(function (r) { Object.keys(tot).forEach(function (k) { tot[k] += r[k] || 0; }); });
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'repmonth') + '</label><button type="button" class="btn" data-act="repxlsx"' + (rows.length ? '' : ' disabled') + '>下載 Excel（彙總＋逐筆明細）</button></div>';
    h += '<p class="small">' + (R.lateCounts ? '補助份數＝完成的 PGY 評量（含超過評量期限（' + esc(R.deadline) + '）才送出的「逾時完成」，表中以<b class="p-late-t">橘色</b>另列）' :
      '補助份數＝評量期限（' + esc(R.deadline) + '）內送出的 PGY 評量（「設定」的「補助：逾期也算」目前是「否」）') + (R.perUnit !== null ? '；每份 ' + R.perUnit + ' 元' : '；每份金額沒有設定（「設定」可填）') +
      '。「互動太少」不算完成；PGY 沒跟到、同一班已由別的主治評過、或請假換班（月底清單標示「不列入」），不列入應評。</p>' +
      '<p class="small">應評與補助以<b>線上班表（含調班）</b>的配對為準' + (R.swaps ? '（這個月有 ' + R.swaps + ' 筆調班）' : '') + '。' + (R.outCounts ? '班表外的評量也算補助（「設定 → 補助：班表外也算」＝是）。' :
      '主治評了、但班表上不是同一班的評量（班表外）<b>不算補助</b>，列在最下面確認；如果是調班，到「調班」登記，這裡就會自動算進去。') + '</p>';
    if (!rows.length) { view(h + '<p class="empty">這個月沒有帶 PGY 的班。</p>'); return; }
    var cols = [['name', '主治'], ['shifts', '帶 PGY 班數'], ['expected', '應評'], ['completed', '完成'], ['late', '其中逾時完成'], ['missing', '未評'], ['pending', '待評'], ['low', '互動太少'], ['absent', 'PGY 未到'], ['byOther', '由他人評'], ['excluded', '不列入'], ['outside', '班表外'], ['rate', '完成率'], ['units', '補助份數']]
      .concat(R.perUnit !== null ? [['amount', '金額（元）']] : []).concat([['patients', '病人數合計'], ['patShifts', '有病人數的班'], ['patAvg', '平均病人數'], ['pph', 'PPH']]);
    h += '<div class="scroll"><table class="ad-tb rep"><thead><tr>' + cols.map(function (c) { return '<th' + (c[0] === 'name' ? '' : ' class="n"') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr>' + cols.map(function (c) {
        var v = r[c[0]];
        if (c[0] === 'name') return '<td class="nm">' + esc(v) + (r.pid ? ' <span class="small muted">' + esc(r.pid) + '</span>' : '') + '</td>';
        if (c[0] === 'rate') return '<td class="n">' + (v === null ? '—' : v + '%') + '</td>';
        if (c[0] === 'patAvg' || c[0] === 'pph') return '<td class="n">' + (v === null || v === undefined ? '—' : v) + '</td>';
        return '<td class="n' + ((c[0] === 'missing' || c[0] === 'pending') && v ? ' warn' : '') + (c[0] === 'late' && v ? ' p-late-t' : '') + (c[0] === 'units' ? ' strong' : '') + '">' + (v === null || v === undefined ? '' : v) + '</td>';
      }).join('') + '</tr>';
    });
    var tAvg = tot.patShifts ? Math.round(tot.patients / tot.patShifts * 10) / 10 : null;
    h += '<tr class="tot">' + cols.map(function (c) { if (c[0] === 'name') return '<td><b>合計</b></td>'; if (c[0] === 'rate') return '<td class="n">' + (tot.expected ? Math.round(tot.completed / tot.expected * 1000) / 10 + '%' : '—') + '</td>';
      if (c[0] === 'patAvg') return '<td class="n"><b>' + (tAvg === null ? '—' : tAvg) + '</b></td>'; if (c[0] === 'pph') return '<td class="n"><b>' + (tAvg === null ? '—' : Math.round(tAvg / R.hours * 100) / 100) + '</b></td>';
      return '<td class="n"><b>' + tot[c[0]] + '</b></td>'; }).join('') + '</tr>';
    h += '</tbody></table></div>';
    var outs = R.outside || [];
    if (outs.length) h += '<h3>不在線上班表的配對（' + outs.length + ' 份完成的評量）</h3><p class="small muted">主治評了這位 PGY，但線上班表（含調班）上這一班不是他。' + (R.outCounts ? '目前也算補助。' : '目前<b>沒有算進補助</b>；確認是調班的，到「調班」登記後會自動算進去。') + '</p>' +
      '<div class="scroll"><table class="ad-tb"><thead><tr><th>日期</th><th>班別</th><th>主治</th><th>PGY</th><th>狀態</th><th>線上班表</th><th class="n">算補助</th></tr></thead><tbody>' + outs.map(function (x) {
        return '<tr><td>' + esc(ED.md(x.date)) + '（' + esc(x.wd) + '）</td><td><code>' + esc(x.code) + '</code></td><td>' + esc(x.att) + '</td><td>' + esc(x.pgy) + '</td><td>' + ED.status(x.status) + '</td><td class="small">' + esc(x.sched) + '</td><td class="n">' + (x.counts ? '是' : '否') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    view(h);
  }
  function reportXlsx() {
    var R = S.rep;
    var head = ['主治', '人事號', '帶 PGY 班數', '應評', '完成', '其中準時', '其中逾時完成', '未評', '待評', '互動太少', 'PGY 未到', '由他人評', '不列入', '班表外', '完成率（%）', '補助份數'].concat(R.perUnit !== null ? ['金額（元）'] : []).concat(['病人數合計', '有病人數的班', '平均病人數', 'PPH']);
    var sum = [head].concat(R.summary.map(function (r) {
      return [r.name, r.pid, r.shifts, r.expected, r.completed, r.done, r.late, r.missing, r.pending, r.low, r.absent, r.byOther, r.excluded || 0, r.outside, r.rate === null ? '' : r.rate, r.units].concat(R.perUnit !== null ? [r.amount] : [])
        .concat([r.patients, r.patShifts, r.patAvg === null ? '' : r.patAvg, r.pph === null ? '' : r.pph]);
    }));
    var det = [['主治', '日期', '星期', '班別', '時段', 'PGY', '年級', '狀態', '由誰評', '不列入原因', '班表外', '算補助', '病人數', '病人數來源', 'PPH', '送出時間']].concat(R.details.map(function (d) {
      return [d.att, d.date, d.wd, d.code, d.period, d.pgy, d.grade, ED.statusLabel(d.status), d.by, d.reason || '', d.outside ? '是' : '', d.counts ? '是' : '', d.patients === null ? '' : d.patients, d.src || '', d.pph === null ? '' : d.pph, d.ts];
    }));
    var note = [['說明'], ['月份：' + R.month], [R.lateCounts ? '補助份數＝完成的 PGY 評量（含超過評量期限（' + R.deadline + '）才送出的「逾時完成」）' : '補助份數＝評量期限（' + R.deadline + '）內送出的 PGY 評量（設定「補助：逾期也算」＝否）'], ['「互動太少」不算完成；「PGY 未到」「由他人評」「不列入」（請假、換班）不列入應評'], ['PPH＝病人數 ÷ 每班 ' + R.hours + ' 小時（設定「PPH：每班計算時數」）'], ['匯出時間：' + new Date().toLocaleString('zh-TW')]];
    var outR = [['日期', '星期', '班別', '主治', 'PGY', '狀態', '線上班表（含調班）', '算補助', '送出時間']].concat((R.outside || []).map(function (x) { return [x.date, x.wd, x.code, x.att, x.pgy, ED.statusLabel(x.status), x.sched, x.counts ? '是' : '否', x.ts]; }));
    note.push([R.outCounts ? '班表外的評量也算補助（設定「補助：班表外也算」＝是）' : '應評與補助以線上班表（含調班）的配對為準；班表外的評量不算補助，列在「班表外」工作表確認（調班登記後會自動算進去）']);
    xlsxDownload('補助_' + R.month + '.xlsx', [{ name: '主治彙總', rows: sum }, { name: '逐筆明細', rows: det }, { name: '班表外', rows: outR }, { name: '說明', rows: note }]);
  }

  /* ---------- PGY 分析（圖表＋判讀） ---------- */
  function vPgy() {
    var m = S.prMonth || now();
    if (!S.pr || S.pr.month !== m) {
      view('<p class="muted">分析中…</p>');
      adm('pgyReport', { month: m }).then(function (d) { S.pr = d; S.prHist = null; vPgy(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); });
      return;
    }
    var R = S.pr, h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(R.months.indexOf(m) >= 0 ? R.months : [m].concat(R.months), m, 'prmonth') + '</label>' +
      (S.prSel ? '<button type="button" class="btn ghost" data-act="prback">← 全部 PGY</button>' : '') + '</div>';
    if (!R.pgys.length) { view(h + '<p class="empty">這個月沒有 PGY 的評量。</p>'); return; }
    var P = S.prSel && R.pgys.filter(function (p) { return p.name === S.prSel; })[0];
    if (P) { view(h + pgyDetail(P, R)); bindTips(); return; }
    h += '<p class="small muted">規則（設計規劃）：每題至少 2 筆才下結論；出現 1 分或平均 ≤ 2.5＝需要加強 ▼；平均 ≥ 3.75＝表現不錯 ▲；必問題最後 3 筆比最前 3 筆高或低 0.5 以上＝進步或退步。點 PGY 看詳細。</p>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>PGY</th><th class="n">評量</th><th class="n">必問題平均</th><th class="n">最近</th><th>趨勢</th><th class="n">需要加強</th><th class="n">表現不錯</th><th class="n">需要關注</th><th class="n">平均病人數</th><th class="n">PPH</th><th class="n">Procedure</th></tr></thead><tbody>' +
      R.pgys.map(function (p) {
        return '<tr class="click" data-act="prsel" data-v="' + esc(p.name) + '"><td class="nm"><a href="#" data-act="prsel" data-v="' + esc(p.name) + '">' + esc(p.name) + '</a> ' + ED.badge(p.grade || 'PGY') + (p.rot > 1 ? ' <span class="pill" title="這位 PGY 有 ' + p.rot + ' 個月的評量">來過 ' + p.rot + ' 個月</span>' : '') + '</td><td class="n">' + p.evals + (p.other ? '<span class="small muted">＋' + p.other + '</span>' : '') + '</td>' +
          '<td class="n">' + (p.e0 === null ? '—' : p.e0) + '</td><td class="n">' + (p.e0last === null ? '—' : p.e0last) + '</td><td>' + esc(p.trend || (p.evals ? '未滿 4 筆' : '')) + '</td>' +
          '<td class="n' + (p.need ? ' warn' : '') + '">' + p.need + '</td><td class="n">' + p.good + '</td><td class="n' + (p.flags ? ' warn' : '') + '">' + p.flags + '</td>' +
          '<td class="n">' + (p.patAvg === null || p.patAvg === undefined ? '—' : p.patAvg) + (p.patMissing ? '<span class="small muted">（' + p.patMissing + ' 班待補）</span>' : '') + '</td>' +
          '<td class="n' + (R.target && p.pph !== null && p.pph !== undefined && p.pph < R.target ? ' below' : '') + '">' + (p.pph === null || p.pph === undefined ? '—' : p.pph) + '</td><td class="n">' + (p.procN || 0) + '</td></tr>';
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
    var h = '<h2 style="margin:6px 0">' + esc(P.name) + ' ' + ED.badge(P.grade || 'PGY') + (P.pid ? ' <span class="small muted">' + esc(P.pid) + '</span>' : '') + '</h2>';
    if (P.rot > 1) {   // 同一位 PGY 來過不只一次：可以看全部輪訓
      var all = S.prAll === P.name;
      h += '<div class="chips seg histseg no-print"><button type="button" class="chip" data-act="prall" data-v="0" aria-pressed="' + !all + '">' + esc(ED.monthLabel(R.month)) + '</button><button type="button" class="chip" data-act="prall" data-v="1" aria-pressed="' + all + '">全部輪訓（' + P.rot + ' 個月）</button></div>';
      if (all) {
        var Hs = S.prHist && S.prHist.name === P.name ? S.prHist : null;
        if (!Hs) {
          adm('pgyHistory', { name: P.name }).then(function (d) { S.prHist = d.history || { name: P.name, months: [], series: [], items: [], procs: [], texts: [] }; vPgy(); }, function (e) { ED.toast(e.message); });
          return h + '<p class="muted">整理之前的輪訓…</p>';
        }
        return h + Charts.history(Hs, R.month, R, { admin: true });
      }
    }
    return h + Charts.analysis(P.analysis, R, { admin: true });
  }
  function bindTips() { Charts.bindTips(document.getElementById('pane')); }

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
      return '<article class="fb attn" data-id="' + esc(x.id) + '"><div class="fb-h"><b>' + esc(ED.md(x.date)) + ' ' + esc(x.code) + '　' + esc(x.pgy) + '</b><span>主治 ' + esc(x.att) + '</span>' + ED.status(x.status === '已評' && x.late ? '逾期' : x.status) + (x.e0 ? '<span>必問題 ' + x.e0 + ' 分</span>' : '') + '<span class="pill ' + (x.handled === '已處理' ? '' : 'hot') + '">' + esc(x.handled) + '</span>' + (x.ts ? '<span class="fb-ts">送出 ' + esc(String(x.ts).slice(5, 16).replace('-', '/')) + '</span>' : '') + '</div>' +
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
      if (s.key === 'Procedure 選項') { h += '<label for="' + id + '">' + esc(s.key) + '</label><textarea id="' + id + '" name="' + esc(s.key) + '" rows="9">' + esc(String(s.value || '').split(/[\n\r,，、；;]+/).map(function (x) { return x.trim(); }).filter(String).join('\n')) + '</textarea><small>' + esc(s.note) + '</small>'; return; }
      h += '<label for="' + id + '">' + esc(s.key) + '</label><input id="' + id + '" name="' + esc(s.key) + '" value="' + esc(s.value) + '"' + (/密碼$/.test(s.key) ? ' class="mono"' : '') + '><small>' + esc(s.note) + '</small>';
    });
    h += '</div><div class="row" style="margin-top:12px"><button class="btn" type="submit">儲存設定</button></div></form>';
    view(h);
    document.getElementById('setf').onsubmit = function (e) {
      e.preventDefault();
      var vals = {}, old = {}; S.settings.forEach(function (s) { old[s.key] = s.key === 'Procedure 選項' ? String(s.value || '').split(/[\n\r,，、；;]+/).map(function (x) { return x.trim(); }).filter(String).join('\n') : String(s.value); });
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
    else if (act === 'swadd') {
      var last = S.swRows[S.swRows.length - 1] || swBlank();
      S.swRows.push(last.from && last.to ? { from: last.to, slot: '', to: last.from } : swBlank()); S.swCheck = null; vSwap();   // 互調：帶入反方向
    }
    else if (act === 'swdel') { S.swRows.splice(+t.getAttribute('data-i'), 1); if (!S.swRows.length) S.swRows = [swBlank()]; S.swCheck = null; vSwap(); }
    else if (act === 'swcheck' || act === 'swsave') {
      var items = swItems();
      if (!items.length) { ED.toast('請先填一筆調班'); return; }
      t.disabled = true;
      if (act === 'swcheck') adm('swapCheck', { month: S.sw.month, items: items }).then(function (d) { S.swCheck = d; vSwap(); var el = document.getElementById('swres'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }, function (er) { t.disabled = false; ED.toast(er.message); });
      else adm('swapSave', { month: S.sw.month, items: items, note: S.swNote }).then(function (d) {
        S.sw = d.data; S.swRows = [swBlank()]; S.swNote = ''; S.swCheck = null; S.lk = null; S.rep = null; S.prog = null; setBoot(d.boot); vSwap(); ED.toast('已登記 ' + d.saved + ' 筆調班，配對已更新');
      }, function (er) { t.disabled = false; ED.toast(er.message); });
    }
    else if (act === 'swcancel' || act === 'swrestore') {
      var go = function () {
        adm('swapCancel', { id: +v, restore: act === 'swrestore' }).then(function (d) { S.sw = d.data; S.swCheck = null; S.lk = null; S.rep = null; S.prog = null; setBoot(d.boot); vSwap(); ED.toast(act === 'swrestore' ? '已恢復這筆調班' : '已取消這筆調班'); },
          function (er) { ED.toast(er.message); });
      };
      if (act === 'swrestore') go(); else confirmBox('取消這筆調班', '取消後回到原本的班表，配對會重算（之後可以再恢復）。', '取消調班', true).then(function (yes) { if (yes) go(); });
    }
    else if (act === 'pk') { S.pk = v; vPeople(); }
    else if (act === 'backup') {
      t.disabled = true; ED.toast('備份中…');
      adm('backup').then(function (d) { setBoot(d.boot); vHome(); ED.toast('已備份：' + d.backup.name); }, function (er) { t.disabled = false; ED.toast(er.message); });
    }
    else if (act === 'addpgy') {
      var gv = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
      var mm = Array.prototype.map.call(document.querySelectorAll('input[name="ap-m"]:checked'), function (x) { return x.value; });
      if (!gv('ap-name')) { ED.toast('請填姓名'); return; }
      if (!mm.length) { ED.toast('請選要來的月份'); return; }
      t.disabled = true;
      adm('addPgy', { name: gv('ap-name'), grade: gv('ap-grade'), pid: gv('ap-pid'), ext: gv('ap-ext'), email: gv('ap-email'), school: gv('ap-school'), months: mm }).then(function (d) {
        setBoot(d.boot); S.addOpen = true; S.pm = mm[0]; S.cardMonth = mm[0]; S.cards = null; vPeople(); ED.toast(d.message);
      }, function (er) { t.disabled = false; ED.toast(er.message); });
    }
    else if (act === 'felopen') { S.felOpen = !S.felOpen; if (!S.felOpen) S.fel = null; vPeople(); }
    else if (act === 'promote') {
      var fn = t.getAttribute('data-name');
      confirmBox('把 ' + fn + ' 改成主治', '他在班表上的班都會當成主治的班：同一天同代號的學員配給他，他也可以登入、評量 PGY。之後每個月都自動套用；要改回來，在人員表把身分選「改回住院醫師」。', '改成主治').then(function (yes) {
        if (!yes) return;
        t.disabled = true;
        adm('promote', { name: fn, month: S.fel ? S.fel.month : '' }).then(function (d) { setBoot(d.boot); S.fel = d.fellows; S.lk = null; vPeople(); ED.toast('已把 ' + fn + ' 改成主治，配對已重算；記得在表裡填他的分機（預設密碼）'); },
          function (er) { t.disabled = false; ED.toast(er.message); });
      });
    }
    else if (act === 'pm') { S.pm = v; vPeople(); }
    else if (act === 'prall') { S.prAll = v === '1' ? S.prSel : ''; vPgy(); }
    else if (act === 'progview') { S.progView = v; vProg(); }
    else if (act === 'progtodo') { S.progTodo = !S.progTodo; vProg(); }
    else if (act === 'progcell') progCell(v);
    else if (act === 'progcopy') copyTodo();
    else if (act === 'progsub') { S.progSub = v; vProg(); }
    else if (act === 'endpaste') endPaste();
    else if (act === 'endcopy') copyText(endText(), '已複製月底清單');
    else if (act === 'endxlsx') endXlsx();
    else if (act === 'endmail') {
      confirmBox('寄出月底清單', '把' + ED.monthLabel(S.end.month) + '的清單寄給「月底清單寄給」（空白＝計畫主持人 Email）。', '寄出').then(function (yes) {
        if (yes) adm('sendMonthEnd', { month: S.end.month }).then(function (d) { ED.toast(d.message); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'endsave') {
      var its = [];
      Array.prototype.forEach.call(root.querySelectorAll('[data-endn]'), function (inp) {
        var val = String(inp.value).trim(); if (val === '') return;
        if (!/^\d{1,2}$/.test(val)) { its = null; inp.focus(); return; }
        if (its) its.push(Object.assign({ act: 'n', n: val }, endKey(S.end.patients[+inp.getAttribute('data-endn')])));
      });
      if (its === null) { ED.toast('病人數請填 0–99'); return; }
      endAdjust(its, '已儲存 ' + its.length + ' 班的病人數');
    } else if (act === 'endleave') {
      var xp = S.end.patients[+v];
      confirmBox('PGY 請假：' + xp.pgy, ED.md(xp.date) + ' ' + xp.code + ' 整班不列入：每位主治都不用評、也不用病人數。之後可以在「已標示不列入」恢復。', '標示不列入').then(function (yes) {
        if (yes) endAdjust([Object.assign({ act: 'x', reason: 'PGY 請假', att: '' }, endKey(xp))], '已標示 PGY 請假');
      });
    } else if (act === 'endex') {
      var xm = S.end.missing[+v], rs = root.querySelector('[data-endr="' + v + '"]'), nt = root.querySelector('[data-endnote="' + v + '"]');
      endAdjust([Object.assign({ act: 'x', reason: rs ? rs.value : '主治請假', note: nt ? nt.value : '', att: xm.att }, endKey(xm))], '已標示不列入');
    } else if (act === 'endrestore') { var xr = S.end.excluded[+v]; endAdjust([Object.assign({ act: 'restore', att: xr.att }, endKey(xr))], '已恢復列入'); }
    else if (act === 'endclear') { var xc = S.end.filled[+v]; endAdjust([Object.assign({ act: 'n', n: '' }, endKey(xc))], '已清除補登的病人數'); }
    else if (act === 'upload') doUpload();
    else if (act === 'sync' || act === 'ugyforce') {
      S.busy = true; pane();
      adm('syncUgy', act === 'ugyforce' ? { force: true, month: v } : {}).then(function (d) {
        S.busy = false; setBoot(d.boot); S.lk = null; pane();
        var r = d.result;
        ED.toast('UGY 班表：讀到 ' + r.months.length + ' 個月' + (r.changed.length ? '，更新 ' + r.changed.map(ED.monthLabel).join('、') : '，沒有變更') +
          ((r.held || []).length ? '；' + r.held.map(function (x) { return ED.monthLabel(x.month); }).join('、') + '變動太大，先不更新' : '') +
          ((r.skipped || []).length ? '；' + r.skipped.map(ED.monthLabel).join('、') + '是手動上傳的，不同步' : ''));
        warnBox(r.warnings);
      }, function (er) { S.busy = false; setBootQuiet(); pane(); ED.toast(er.message); });
    }
    else if (act === 'uploadugy') {
      var uu = S.upload, pick = (uu && uu.ugy || []).filter(function (x) { return x.on; });
      if (!pick.length) { ED.toast('請勾選要上傳的月份'); return; }
      S.busy = true; vSched();
      adm('uploadUgy', { fileName: uu.fileName, b64: uu.b64, roster: uu.roster, months: pick.map(function (x) { return { month: x.month, sheet: x.sheet, parsed: x.parsed }; }) }).then(function (d) {
        S.busy = false; S.upload = null; S.check = null; S.lk = null; setBoot(d.boot); vSched();
        ED.toast(d.result.months.length ? '已上傳 UGY 班表：' + d.result.months.map(ED.monthLabel).join('、') + '（之後不自動同步）' : '沒有上傳任何月份');
        warnBox(d.result.warnings);
      }, function (er) { S.busy = false; vSched(); ED.toast(er.message); });
    }
    else if (act === 'ugyauto') {
      confirmBox('改回自動同步：' + ED.monthLabel(v), '會立刻從 UGY 試算表讀一次這個月，取代手動上傳的資料；之後每小時自動同步。讀不到的話維持手動上傳的資料。', '改回自動同步').then(function (yes) {
        if (!yes) return;
        S.busy = true; vSched();
        adm('ugyAuto', { month: v }).then(function (d) { S.busy = false; S.lk = null; setBoot(d.boot); vSched(); ED.toast(ED.monthLabel(v) + '的 UGY 班表改回自動同步'); warnBox(d.result.warnings); },
          function (er) { S.busy = false; vSched(); ED.toast(er.message); });
      });
    } else if (act === 'check') {
      adm('check', { month: v }).then(function (d) { S.check = d; vSched(); var el = document.getElementById('checkres'); if (el && el.scrollIntoView) el.scrollIntoView(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'setpub') {
      var pon = t.getAttribute('data-on') === '1';
      (pon ? confirmBox('公布' + ED.monthLabel(v) + '班表', '主治、PGY 登入後就看得到這個月整個月的班表（之後還是可以取消公布或重新上傳）。', '公布') : Promise.resolve(true)).then(function (yes) {
        if (!yes) return;
        adm('setPub', { month: v, on: pon }).then(function (d) { setBoot(d.boot); S.lk = null; pane(); ED.toast(ED.monthLabel(v) + (pon ? '的班表已公布：主治、PGY 看得到整個月' : '的班表改成先不公布：主治、PGY 只看得到今天以前的班')); }, function (er) { ED.toast(er.message); });
      });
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
      var names = peopleShown().filter(function (p) { return p.active && p.email; }).map(function (p) { return p.name; });
      if (!names.length) { ED.toast('列出的人都沒有 Email'); return; }
      confirmBox('寄出帳號資訊', '寄給 ' + names.length + ' 人（' + names.slice(0, 6).join('、') + (names.length > 6 ? '…' : '') + '）。信裡有網址、人事號與預設密碼的說明。一般 Gmail 帳號每天最多寄約 100 封。', '寄出').then(function (yes) {
        if (!yes) return;
        adm('sendLinks', { names: names }).then(function (d) { ED.toast(d.message); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'urlqr') { S.urlQr = true; S.cards = null; vQr(); }
    else if (act === 'cards') {
      adm('qrCards', { month: S.cardMonth || now() }).then(function (d) { S.cards = d; S.urlQr = false; vQr(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'print') window.print();
    else if (act === 'savebank') saveBank();
    else if (act === 'csv') { var mm = S.evals.month; xlsxDownload('評量紀錄_' + mm + '.xlsx', [{ name: mm, rows: evalRows(S.evals.list) }, { name: 'Procedure', rows: procRows(S.evals.list) }]); }
    else if (act === 'acad') {
      var ay = S.ay; t.disabled = true; ED.toast('打包中，資料多時要等十幾秒…');
      adm('acadPack', { ay: ay }).then(function (d) { t.disabled = false; xlsxDownload('評量_' + (d.ay - 1911) + '學年度.xlsx', acadSheets(d)); }, function (er) { t.disabled = false; ED.toast(er.message); });
    } else if (act === 'archive') {
      var yy = S.years.years.filter(function (x) { return String(x.ay) === v; })[0];
      confirmBox('封存 ' + yy.label, '這個學年度的 ' + yy.live + ' 筆評量會從「評量紀錄」搬到同一份試算表的「評量封存」分頁（不會刪掉）。之後網頁上的月份、進度、PGY 分析就看不到這個學年度；要看請用「下載整個學年度」。建議先下載一份備份。', '封存').then(function (yes) {
        if (!yes) return;
        adm('archiveYear', { ay: v }).then(function (d) { S.years = d.years; S.evals = null; vEvals(); ED.toast('已封存 ' + d.result.moved + ' 筆'); }, function (er) { ED.toast(er.message); });
      });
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
    } else if (act === 'kind') { S.upKind = t.value; }
    else if (act === 'umonth') { S.upload.month = t.value; vSched(); }
    else if (act === 'upub') { S.upload.pub = t.checked; S.upload.pubTouched = true; vSched(); }
    else if (t.hasAttribute && t.hasAttribute('data-ugym')) { var ux = S.upload && S.upload.ugy && S.upload.ugy[+t.getAttribute('data-ugym')]; if (ux) ux.on = t.checked; }
    else if (act === 'cmonth') { S.cardMonth = t.value; S.cards = null; vQr(); }
    else if (act === 'emonth') { S.evalMonth = t.value; vEvals(); }
    else if (act === 'ay') { S.ay = t.value; vEvals(); }
    else if (act === 'repmonth') { S.repMonth = t.value; vReport(); }
    else if (act === 'swmonth') { S.swMonth = t.value; S.sw = null; S.swRows = [swBlank()]; S.swCheck = null; vSwap(); }
    else if (act === 'swfrom' || act === 'swslot' || act === 'swto') {
      var sr = S.swRows[+t.getAttribute('data-i')]; if (!sr) return;
      if (act === 'swfrom') { sr.from = t.value; sr.slot = ''; if (sr.to === sr.from) sr.to = ''; } else if (act === 'swslot') sr.slot = t.value; else sr.to = t.value;
      S.swCheck = null; vSwap();
    }
    else if (act === 'prmonth') { S.prMonth = t.value; S.prSel = ''; vPgy(); }
    else if (act === 'lkmonth') { S.lkMonth = t.value; S.lk = null; vLookup(); }
    else if (act === 'felmonth') { S.felMonth = t.value; S.fel = null; vPeople(); }
    else if (act === 'progmonth') { S.progMonth = t.value; S.prog = null; S.end = null; vProg(); }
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
      adm('setPerson', args).then(function (d) { setBoot(d.boot); S.lk = null; S.fel = null; vPeople(); ED.toast('已儲存 ' + name + (f === 'title' || f === 'grade' ? '，配對已重算' : '')); },
        function (er) { t.disabled = false; ED.toast(er.message); });
    }
  });
  root.addEventListener('input', function (e) {
    if (e.target.getAttribute('data-act') === 'swnote') { S.swNote = e.target.value; return; }
    if (e.target.getAttribute('data-act') === 'q') {
      S.q = e.target.value.trim(); clearTimeout(S.qh);
      S.qh = setTimeout(function () { vPeople(); var el = root.querySelector('[data-act=q]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250);
    }
  });
  function doUpload() {
    var u = S.upload; if (!u || S.busy) return;
    S.busy = true; vSched();
    adm('upload', { month: u.month, fileName: u.fileName, b64: u.b64, items: u.items, roster: u.roster, publish: !!u.pub }).then(function (d) {
      S.busy = false; S.upload = null; S.lk = null; setBoot(d.boot); vSched();
      ED.toast('已上傳 ' + ED.monthLabel(d.result.month) + '：主治 ' + d.result.attendings + '、學員 ' + d.result.trainees + '（PGY ' + d.result.pgy + '）、配對 ' + d.result.pairs + ' 列' + (d.result.published === false ? '；先不公布' : ''));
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
