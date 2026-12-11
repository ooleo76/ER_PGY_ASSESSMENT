/* 管理頁：計畫主持人／助理（全部）、總醫師（班表、人員職稱、QR 卡片） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app');
  var S = { rp: '', role: '', B: null, tab: '', month: '', upload: null, pf: '全部', q: '', bank: null, evals: null, evalMonth: '', cards: null, cardMonth: '', settings: null, check: null, busy: false };
  var FULL_TABS = [['home', '總覽'], ['sched', '班表'], ['people', '人員'], ['qr', 'QR 卡片'], ['bank', '題庫'], ['evals', '評量'], ['set', '設定']];
  var CHIEF_TABS = [['sched', '班表'], ['people', '人員'], ['qr', 'QR 卡片']];
  var TITLES = ['主治', 'PGY', 'UGY', '急診住院醫師', '外訓住院醫師', '牙科Intern', '排除'];
  var KINDS = { VS: '主治', R: '住院醫師', UGY: 'UGY／牙科' };

  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem('edfb3.' + k) || ''; if (v === null) sessionStorage.removeItem('edfb3.' + k); else sessionStorage.setItem('edfb3.' + k, v); } catch (e) { return ''; } return ''; }
  function now() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7); }
  function adm(op, args) {
    return ED.post({ a: 'admin', rp: S.rp, op: op, args: args || {} }).then(function (res) {
      if (res.ok) return res.data;
      if (res.code === 'role') { logout(res.error); throw new Error(res.error); }
      var e = new Error(res.error || '發生錯誤'); e.code = res.code; throw e;
    }, function () { throw new Error('連不上後台，請確認網路。'); });
  }
  function modal(title, body, buttons) {
    return new Promise(function (resolve) {
      var el = document.createElement('div'); el.className = 'gate'; el.style.background = 'rgba(0,0,0,.45)';
      el.innerHTML = '<div class="card" role="dialog" aria-modal="true" style="max-width:460px;width:100%;background:var(--bg);box-shadow:0 10px 40px rgba(0,0,0,.3)"><h3 style="margin-top:0">' + esc(title) + '</h3><div>' + body + '</div><div class="row" style="justify-content:flex-end;margin-top:14px">' +
        buttons.map(function (b, i) { return '<button type="button" class="btn' + (b.ghost ? ' ghost' : '') + (b.danger ? ' danger' : '') + '" data-i="' + i + '">' + esc(b.label) + '</button>'; }).join('') + '</div></div>';
      el.onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b) return; el.remove(); resolve(buttons[+b.getAttribute('data-i')].value); };
      document.body.appendChild(el);
      var f = el.querySelector('[data-i]:last-child'); if (f) f.focus();
    });
  }
  function confirmBox(title, text, ok, danger) { return modal(title, '<p>' + esc(text) + '</p>', [{ label: '取消', ghost: true, value: false }, { label: ok, value: true, danger: danger }]); }
  function warnBox(list) {
    if (!list || !list.length) return Promise.resolve();
    return modal('請注意', '<ul style="padding-left:20px;margin:0">' + list.map(function (w) { return '<li style="margin:6px 0">' + esc(w) + '</li>'; }).join('') + '</ul>', [{ label: '知道了', value: true }]);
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
    root.innerHTML = '<div class="gate"><form autocomplete="off"><div class="lock" aria-hidden="true">🔒</div><h2>管理頁</h2><p>輸入管理者、助理或總醫師密碼。<br>密碼在試算表選單「急診評量 → ② 顯示管理頁密碼」。</p>' +
      '<input type="password" name="rp" aria-label="管理頁密碼" required><button class="btn" type="submit">登入</button><div class="err" role="alert">' + esc(msg || '') + '</div></form></div>';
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
    if (!S.month) S.month = (b.months[0] || {}).month || now();
  }
  function tabsOf() { return S.role === '總醫師' ? CHIEF_TABS : FULL_TABS; }
  function full() { return S.role !== '總醫師'; }

  /* ---------- 版面 ---------- */
  function draw() {
    var B = S.B;
    var h = '<header class="top no-print"><div class="in"><h1>管理頁</h1><div class="sub"><span>' + esc(B.unit) + '</span><span class="pill" style="background:#2E443F;color:#CFE3DD">' + esc(S.role) + '</span><span class="small">' + esc(B.version) + '</span>' +
      '<button type="button" class="ev-link" data-act="logout" style="color:#CFE3DD;padding:0">登出</button></div><div class="tabs" role="tablist">' +
      tabsOf().map(function (t) { return '<button type="button" role="tab" data-act="tab" data-v="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div></div></header><main class="page" id="pane"></main>';
    root.innerHTML = h;
    pane();
  }
  function view(h) { var p = document.getElementById('pane'); if (p) p.innerHTML = h; }
  function pane() {
    var f = { home: vHome, sched: vSched, people: vPeople, qr: vQr, bank: vBank, evals: vEvals, set: vSet }[S.tab];
    f();
  }
  function monthOpts(list, cur, act) {
    return '<select data-act="' + act + '" aria-label="月份">' + list.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + ED.monthLabel(m) + '</option>'; }).join('') + '</select>';
  }
  function monthsAll() { var a = S.B.months.map(function (m) { return m.month; }); if (a.indexOf(now()) < 0) a.unshift(now()); return a.sort().reverse(); }

  /* ---------- 總覽 ---------- */
  function vHome() {
    var B = S.B, st = B.stats, cnt = {};
    B.people.forEach(function (p) { if (p.active) cnt[p.title] = (cnt[p.title] || 0) + 1; });
    var h = '<div class="sum"><div class="hl"><b>' + (st ? st.done : 0) + '<small style="font-size:15px">/' + (st ? st.evals : 0) + '</small></b><span>' + ED.monthLabel(st ? st.month : now()) + '評量（已評／全部）</span></div>' +
      '<div' + (st && st.flags ? ' class="bad"' : '') + '><b>' + (st ? st.flags : 0) + '</b><span>需要關注／給主持人</span></div><div><b>' + (cnt['PGY'] || 0) + '</b><span>PGY</span></div><div><b>' + (cnt['主治'] || 0) + '</b><span>主治</span></div><div><b>' + B.months.length + '</b><span>個月的班表</span></div></div>';
    h += '<div class="card"><h3 style="margin-top:0">UGY 班表同步</h3>' + (B.ugy.set ? '<p class="small">最後同步：' + esc(B.ugy.last || '還沒同步') + '　每小時自動同步：' + (B.ugy.trigger ? '已開啟' : '<span class="warn">未開啟（試算表選單「急診評量 → 安裝每小時自動同步」）</span>') + '</p><button type="button" class="btn" data-act="sync">立即同步</button>' :
      '<p class="small warn">還沒設定 UGY 排班試算表的網址，請到「設定」填寫。</p>') + '</div>';
    h += '<div class="card"><h3 style="margin-top:0">網址</h3><p class="small">首頁：<a href="' + esc(B.base) + '" target="_blank" rel="noopener">' + esc(B.base) + '</a><br>配對查詢：<a href="' + esc(B.base + 'lookup/') + '" target="_blank" rel="noopener">' + esc(B.base + 'lookup/') + '</a></p>' +
      '<p class="small muted">分數圖表、主治月報與補助名單在第 2 批加入。</p></div>';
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
      h += '<div style="margin-top:12px"><b>' + esc(u.fileName) + '</b><ul class="small" style="padding-left:20px">' + u.items.map(function (it) {
        return '<li>' + KINDS[it.kind] + '：' + it.parsed.people.length + ' 人、' + it.parsed.people.reduce(function (s, p) { return s + p.shifts.length; }, 0) + ' 個班' + (it.parsed.title ? '（' + esc(it.parsed.title) + '）' : '') + '</li>';
      }).join('') + (u.roster.length ? '<li>名單：' + u.roster.length + ' 人</li>' : '') + '</ul>' +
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
        h += '<p class="small">主治 ' + c.counts.attendings + ' 位、學員 ' + c.counts.trainees + ' 位、配對 ' + c.counts.pairs + ' 列。</p>';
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

  /* ---------- 人員 ---------- */
  function vPeople() {
    var B = S.B, F = full();
    var list = B.people.filter(function (p) { return (S.pf === '全部' || p.title === S.pf) && (!S.q || p.name.indexOf(S.q) >= 0 || String(p.pid || '').indexOf(S.q) >= 0); });
    var cnt = {}; B.people.forEach(function (p) { cnt[p.title] = (cnt[p.title] || 0) + 1; });
    var h = '<p class="small muted">改職稱或年級後，所有月份的配對會重算。PGY 的人事號會印在 QR 卡片上。' + (F ? '個人頁連結寄出前請確認 Email。' : '') + '</p>';
    h += '<div class="row" style="margin:8px 0"><div class="chips">' + ['全部'].concat(TITLES).filter(function (t) { return t === '全部' || cnt[t]; }).map(function (t) {
      return '<button type="button" class="chip" data-act="pf" data-v="' + esc(t) + '" aria-pressed="' + (S.pf === t) + '">' + esc(t) + ' ' + (t === '全部' ? B.people.length : cnt[t]) + '</button>';
    }).join('') + '</div><label class="fld"><span>搜尋</span><input data-act="q" value="' + esc(S.q) + '" placeholder="姓名或人事號"></label></div>';
    if (F) h += '<p><button type="button" class="btn ghost" data-act="sendall">寄個人連結給目前列出、有 Email 的人</button></p>';
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>姓名</th><th>職稱</th><th>年級</th><th>人事號</th>' + (F ? '<th>Email</th><th class="c">啟用</th><th>個人頁</th><th>PIN</th><th></th>' : '') + '</tr></thead><tbody>';
    list.forEach(function (p) {
      var n = esc(p.name);
      h += '<tr data-name="' + n + '"><td class="nm">' + n + (p.auto && p.auto !== p.title ? '<br><span class="pill">原判斷：' + esc(p.auto) + '</span>' : '') + '</td>';
      h += '<td><select data-f="title">' + TITLES.map(function (t) { return '<option' + (t === p.title ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></td>';
      h += '<td>' + (p.title === 'PGY' ? '<select data-f="grade">' + ['PGY1', 'PGY2'].map(function (g) { return '<option' + (g === p.grade ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select>' : '') + '</td>';
      h += '<td><input type="text" data-f="pid" value="' + esc(p.pid) + '" style="min-width:90px"></td>';
      if (F) {
        h += '<td><input type="email" data-f="email" value="' + esc(p.email) + '" style="min-width:170px"></td><td class="c"><input type="checkbox" data-f="active"' + (p.active ? ' checked' : '') + ' aria-label="啟用"></td>';
        h += '<td><button type="button" class="btn ghost" data-act="copylink" style="min-height:34px;padding:4px 10px">複製連結</button></td>';
        h += '<td class="mono">' + (p.title === '主治' ? esc(p.pin) : '') + '</td>';
        h += '<td><select data-act="regen" aria-label="重設"><option value="">重設…</option>' + (p.title === 'PGY' ? '<option value="q">QR code（舊卡片失效）</option>' : '') + '<option value="t">個人連結（舊連結失效）</option>' + (p.title === '主治' ? '<option value="pin">PIN</option>' : '') + '</select></td>';
      }
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (!list.length) h += '<p class="empty">沒有符合的人員。上傳班表後會自動加入。</p>';
    view(h);
  }
  function person(name) { return S.B.people.filter(function (p) { return p.name === name; })[0]; }
  function linkOf(p) { return S.B.base + (p.title === '主治' ? 'att' : 'me') + '/#t=' + p.t; }

  /* ---------- QR 卡片 ---------- */
  function vQr() {
    var m = S.cardMonth || now(), list = monthsAll();
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(list, m, 'cmonth') + '</label><button type="button" class="btn" data-act="cards">產生這個月所有 PGY 的 QR 卡片</button>' +
      (S.cards ? '<button type="button" class="btn ghost" data-act="print">列印</button>' : '') + '</div><p class="small muted no-print">每位 PGY 一張，掃描後開啟他的評量表。卡片可以印出來護貝；PGY 的個人頁也有同一個 QR code。重設 QR code（人員頁）後舊卡片就失效。</p>';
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
    var h = '<div class="row no-print" style="margin-bottom:8px"><label class="fld"><span>月份</span>' + monthOpts(monthsAll(), m, 'emonth') + '</label><button type="button" class="btn ghost" data-act="csv"' + (L.length ? '' : ' disabled') + '>下載 CSV</button></div>';
    h += '<div class="sum"><div class="hl"><b>' + live.filter(function (e) { return e.status === '已評' && !e.late; }).length + '</b><span>已評（期限內）</span></div><div><b>' + live.filter(function (e) { return e.late; }).length + '</b><span>逾期</span></div><div><b>' + c('互動太少') + '</b><span>互動太少</span></div><div><b>' + c('PGY未到') + '</b><span>PGY 未到</span></div><div class="bad"><b>' + live.filter(function (e) { return e.flag || e.pdNote; }).length + '</b><span>需要關注／給主持人</span></div></div>';
    if (!L.length) { view(h + '<p class="empty">這個月還沒有評量。</p>'); return; }
    h += '<div class="scroll"><table class="ad-tb"><thead><tr><th>日期</th><th>班別</th><th>PGY</th><th>主治</th><th>狀態</th><th class="n">病人</th><th>分數</th><th>回饋</th><th></th></tr></thead><tbody>';
    L.forEach(function (e) {
      var sc = e.asked.filter(function (k) { return e.scores[k]; }).map(function (k) { return k + ' ' + e.scores[k]; }).join('・');
      h += '<tr' + (e.deleted ? ' style="opacity:.45;text-decoration:line-through"' : '') + '><td style="white-space:nowrap">' + esc(ED.md(e.date)) + '</td><td><code>' + esc(e.code) + '</code></td><td class="nm">' + esc(e.pgy) + '</td><td style="white-space:nowrap">' + esc(e.att) +
        (e.sched.length && e.sched.indexOf(e.att) < 0 ? '<br><span class="pill">班表：' + esc(e.sched.join('、')) + '</span>' : '') + '</td><td>' + ED.status(e.status === '已評' && e.late ? '逾期' : e.status) + '</td><td class="n">' + (e.patients === null ? '' : e.patients) + '</td><td class="small mono">' + esc(sc) + '</td>' +
        '<td class="small" style="min-width:200px">' + (e.good ? '👍 ' + esc(e.good) + '<br>' : '') + (e.better ? '➜ ' + esc(e.better) : '') + (e.flag || e.pdNote ? '<br><b class="warn">🔒 ' + (e.flag ? '需要關注 ' : '') + esc(e.pdNote) + '</b>' : '') + '</td>' +
        '<td><button type="button" class="btn ghost" data-act="' + (e.deleted ? 'restore' : 'delev') + '" data-v="' + esc(e.id) + '" style="min-height:34px;padding:4px 10px">' + (e.deleted ? '復原' : '刪除') + '</button></td></tr>';
    });
    view(h + '</tbody></table></div>');
  }
  function csv() {
    var L = S.evals.list, codes = {};
    L.forEach(function (e) { e.asked.forEach(function (k) { codes[k] = 1; }); });
    var cs = Object.keys(codes).sort();
    var head = ['編號', '日期', '班別', '時段', 'PGY', '年級', '主治', '班表主治', '狀態', '逾期', '病人數'].concat(cs).concat(['做得好', '下次可以更好', '需要關注', '給主持人', '送出時間', '修改時間', '刪除']);
    var rows = [head].concat(L.map(function (e) {
      return [e.id, e.date, e.code, e.period, e.pgy, e.grade, e.att, e.sched.join('、'), e.status, e.late ? '是' : '', e.patients === null ? '' : e.patients].concat(cs.map(function (k) { return e.scores[k] || ''; }))
        .concat([e.good, e.better, e.flag ? '是' : '', e.pdNote, e.ts, e.mt, e.deleted ? '是' : '']);
    }));
    var text = '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v === null || v === undefined ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = '評量紀錄_' + S.evals.month + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- 設定 ---------- */
  function vSet() {
    if (!S.settings) { view('<p class="muted">讀取設定…</p>'); adm('settings').then(function (d) { S.settings = d.settings; vSet(); }, function (e) { view('<p class="warn">' + esc(e.message) + '</p>'); }); return; }
    var h = '<form id="setf" class="card" autocomplete="off"><div class="ad-set">';
    S.settings.forEach(function (s) {
      if (s.key === 'UGY最後同步') return;
      var id = 'set-' + s.key.replace(/[^\w一-鿿]/g, '');
      h += '<label for="' + id + '">' + esc(s.key) + '</label><input id="' + id + '" name="' + esc(s.key) + '" value="' + esc(s.value) + '"' + (/密碼$/.test(s.key) ? ' class="mono"' : '') + '><small>' + esc(s.note) + '</small>';
    });
    h += '</div><div class="row" style="margin-top:12px"><button class="btn" type="submit">儲存設定</button><span class="small muted">改了「網站密碼」，所有手機都要重新輸入一次。</span></div></form>';
    view(h);
    document.getElementById('setf').onsubmit = function (e) {
      e.preventDefault();
      var vals = {}, old = {}; S.settings.forEach(function (s) { old[s.key] = String(s.value); });
      Array.prototype.forEach.call(e.target.elements, function (el) { if (el.name && String(el.value).trim() !== old[el.name]) vals[el.name] = el.value.trim(); });
      if (!Object.keys(vals).length) { ED.toast('沒有變更'); return; }
      adm('setSettings', { values: vals }).then(function (d) {
        S.settings = d.settings; setBoot(d.boot);
        if (vals['網站密碼']) ED.store('pw', vals['網站密碼']);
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
    if (act === 'tab') { S.tab = v; draw(); }
    else if (act === 'logout') logout();
    else if (act === 'pf') { S.pf = v; vPeople(); }
    else if (act === 'upload') doUpload();
    else if (act === 'sync') {
      S.busy = true; pane();
      adm('syncUgy').then(function (d) {
        S.busy = false; setBoot(d.boot); pane();
        ED.toast('UGY 班表：讀到 ' + d.result.months.length + ' 個月' + (d.result.changed.length ? '，更新 ' + d.result.changed.map(ED.monthLabel).join('、') : '，沒有變更'));
        warnBox(d.result.warnings);
      }, function (er) { S.busy = false; pane(); ED.toast(er.message); });
    } else if (act === 'check') {
      adm('check', { month: v }).then(function (d) { S.check = d; vSched(); var el = document.getElementById('checkres'); if (el && el.scrollIntoView) el.scrollIntoView(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'delmonth') {
      confirmBox('刪除' + ED.monthLabel(v) + '班表', '只刪除班表與配對，已經送出的評量紀錄會保留。', '刪除', true).then(function (yes) {
        if (!yes) return;
        adm('deleteMonth', { month: v }).then(function (d) { setBoot(d.boot); S.check = null; pane(); ED.toast('已刪除'); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'copylink') {
      var p = person(t.closest('tr').getAttribute('data-name'));
      if (navigator.clipboard) navigator.clipboard.writeText(linkOf(p)).then(function () { ED.toast('已複製 ' + p.name + ' 的個人連結'); }, function () { ED.toast(linkOf(p)); });
      else ED.toast(linkOf(p));
    } else if (act === 'sendall') {
      var names = S.B.people.filter(function (p) { return p.active && p.email && (S.pf === '全部' || p.title === S.pf) && (!S.q || p.name.indexOf(S.q) >= 0); }).map(function (p) { return p.name; });
      if (!names.length) { ED.toast('列出的人都沒有 Email'); return; }
      confirmBox('寄出個人連結', '寄給 ' + names.length + ' 人（' + names.slice(0, 6).join('、') + (names.length > 6 ? '…' : '') + '）。一般 Gmail 帳號每天最多寄約 100 封。', '寄出').then(function (yes) {
        if (!yes) return;
        adm('sendLinks', { names: names }).then(function (d) { ED.toast(d.message); }, function (er) { ED.toast(er.message); });
      });
    } else if (act === 'cards') {
      adm('qrCards', { month: S.cardMonth || now() }).then(function (d) { S.cards = d; vQr(); }, function (er) { ED.toast(er.message); });
    } else if (act === 'print') window.print();
    else if (act === 'savebank') saveBank();
    else if (act === 'csv') csv();
    else if (act === 'delev' || act === 'restore') {
      adm(act === 'delev' ? 'deleteEval' : 'restoreEval', { id: v }).then(function () { S.evals = null; vEvals(); ED.toast(act === 'delev' ? '已刪除（可復原）' : '已復原'); }, function (er) { ED.toast(er.message); });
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
    else if (act === 'regen' && t.value) {
      var nm = t.closest('tr').getAttribute('data-name'), which = t.value, label = { q: 'QR code', t: '個人連結', pin: 'PIN' }[which];
      t.value = '';
      confirmBox('重設 ' + nm + ' 的' + label, which === 'q' ? '舊的 QR 卡片會失效，要重新列印。' : which === 't' ? '舊的個人連結會失效，要重新寄一次。' : '舊的 PIN 會失效。', '重設', true).then(function (yes) {
        if (!yes) return;
        adm('regen', { name: nm, which: which }).then(function (d) { setBoot(d.boot); vPeople(); ED.toast('已重設 ' + nm + ' 的' + label); }, function (er) { ED.toast(er.message); });
      });
    } else if (f) {
      var tr = t.closest('tr'), name = tr.getAttribute('data-name'), args = { name: name };
      args[f] = t.type === 'checkbox' ? t.checked : t.value.trim();
      if (f === 'title' && t.value === 'PGY') args.grade = (person(name) || {}).grade || 'PGY1';
      t.disabled = true;
      adm('setPerson', args).then(function (d) { setBoot(d.boot); vPeople(); ED.toast('已儲存 ' + name + (f === 'title' || f === 'grade' ? '，配對已重算' : '')); },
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
      S.busy = false; S.upload = null; setBoot(d.boot); vSched();
      ED.toast('已上傳 ' + ED.monthLabel(d.result.month) + '：主治 ' + d.result.attendings + '、學員 ' + d.result.trainees + '、配對 ' + d.result.pairs + ' 列');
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
