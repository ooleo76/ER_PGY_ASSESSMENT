/* 首頁：登入（人事號＋密碼，預設＝分機）、忘記密碼、更改密碼；登入後看自己的班表與帶教（PGY 另有 QR 與個人評估歷程） */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hashParams(), D = null, month = '', lastPw = '', showPw = false;

  function start() {
    if (!ED.ready()) return;
    if (H.reset) return resetView();
    if (!ED.sess()) return loginView('login');
    loadHome();
  }

  /* ---------- 未登入 ---------- */
  function loginView(mode, msg) {
    var title = '急診醫學部<br>教學回饋';
    var h = ED.header(title, { sub: '<span>PGY 評量・帶教班表</span>' }) + '<main class="wrap narrow">';
    if (mode === 'login') {
      h += '<form id="f" class="card login" autocomplete="on"><h2>登入</h2>' +
        '<label class="fld"><span>人事號</span><input name="id" autocomplete="username" autocapitalize="characters" spellcheck="false" required></label>' +
        '<label class="fld"><span>密碼</span><input name="pw" type="password" inputmode="numeric" autocomplete="current-password" required></label>' +
        '<p class="small muted" style="margin:2px 0 0">預設密碼是你的分機號碼（主治、PGY 都一樣）。</p>' +
        '<label class="ev-check"><input type="checkbox" name="remember" checked>記住我（公用電腦請不要勾）</label>' +
        '<button class="btn wide" type="submit">登入</button><p class="err" role="alert">' + esc(msg || '') + '</p>' +
        '<div class="row between"><button type="button" class="ev-link" data-act="forgot">忘記密碼</button><button type="button" class="ev-link" data-act="change">更改密碼</button></div></form>';
    } else if (mode === 'forgot') {
      h += '<form id="f" class="card login"><h2>忘記密碼</h2><p class="small">輸入人事號，系統會把「重設密碼」的連結寄到你登記的 Email（1 小時內有效）。</p>' +
        '<label class="fld"><span>人事號</span><input name="id" autocomplete="username" autocapitalize="characters" required></label>' +
        '<button class="btn wide" type="submit">寄重設連結</button><p class="err" role="alert">' + esc(msg || '') + '</p><button type="button" class="ev-link" data-act="back">回到登入</button></form>';
    } else {
      h += '<form id="f" class="card login"><h2>更改密碼</h2>' +
        '<label class="fld"><span>人事號</span><input name="id" autocomplete="username" autocapitalize="characters" required></label>' +
        '<label class="fld"><span>目前的密碼</span><input name="old" type="password" inputmode="numeric" autocomplete="current-password" required></label>' + newPwFields() +
        '<button class="btn wide" type="submit">更改</button><p class="err" role="alert">' + esc(msg || '') + '</p><button type="button" class="ev-link" data-act="back">回到登入</button></form>';
    }
    h += '<p class="small muted center">PGY 下班前打開自己的頁面出示 QR code，主治用手機相機掃描就能評量。</p><p class="foot">網頁 ' + ED.VERSION + '</p></main>';
    root.innerHTML = h;
    var f = root.querySelector('#f'), er = f.querySelector('.err');
    var first = f.querySelector('input'); if (first) setTimeout(function () { first.focus(); }, 50);
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = function (n) { return f[n] ? String(f[n].value).trim() : ''; }, btn = f.querySelector('button[type=submit]');
      btn.disabled = true; er.textContent = '處理中…';
      var done = function () { btn.disabled = false; };
      if (mode === 'login') {
        ED.call('login', { id: v('id'), pw: v('pw') }).then(function (r) {
          ED.setSess(r, f.remember.checked); lastPw = v('pw'); showPw = !!r.mustChange; loadHome();
        }, function (err) { done(); er.textContent = err.message; });
      } else if (mode === 'forgot') {
        ED.call('forgotPw', { id: v('id') }).then(function (r) { done(); er.textContent = r.message; er.className = 'ok'; }, function (err) { done(); er.textContent = err.message; });
      } else {
        if (v('newPw') !== v('newPw2')) { done(); er.textContent = '兩次輸入的新密碼不一樣。'; return; }
        ED.call('changePw', { id: v('id'), old: v('old'), newPw: v('newPw') }).then(function () { loginView('login', '密碼已更新，請用新密碼登入。'); }, function (err) { done(); er.textContent = err.message; });
      }
    };
  }
  function newPwFields() {
    return '<label class="fld"><span>新密碼（4–8 位數字）</span><input name="newPw" type="password" inputmode="numeric" autocomplete="new-password" required pattern="\\d{4,8}"></label>' +
      '<label class="fld"><span>再輸入一次</span><input name="newPw2" type="password" inputmode="numeric" autocomplete="new-password" required></label>';
  }
  function resetView(msg) {
    var h = ED.header('設定新密碼') + '<main class="wrap narrow"><form id="f" class="card login"><p class="small">請設定新的密碼（4–8 位數字，不能和分機一樣）。設定後其他手機會被登出。</p>' + newPwFields() +
      '<label class="ev-check"><input type="checkbox" name="remember" checked>這是我的手機，記住我</label>' +
      '<button class="btn wide" type="submit">設定並登入</button><p class="err" role="alert">' + esc(msg || '') + '</p></form></main>';
    root.innerHTML = h;
    var f = root.querySelector('#f');
    f.onsubmit = function (e) {
      e.preventDefault();
      if (f.newPw.value !== f.newPw2.value) { f.querySelector('.err').textContent = '兩次輸入的新密碼不一樣。'; return; }
      ED.call('resetPw', { reset: H.reset, newPw: f.newPw.value.trim() }).then(function (r) {
        ED.setSess(r, f.remember.checked); history.replaceState(null, '', location.pathname); H = {}; ED.toast('密碼已設定'); loadHome();
      }, function (err) { f.querySelector('.err').textContent = err.message; });
    };
  }

  /* ---------- 登入後 ---------- */
  function loadHome() {
    var s = ED.sess();
    if (!s) return loginView('login');
    if (!D) ED.loading(root);
    ED.swr(ED.cacheKey(['home', s.token, month]), function () { return ED.call('home', { month: month }); }, function (d, cached) { D = d; month = d.month; draw(cached); },
      function (e) { if (e.code === 'session') { D = null; loginView('login', '登入已過期，請重新登入。'); } else ED.fail(root, e, loadHome); })
      .then(function () { var u = root.querySelector('.upd'); if (u) u.remove(); });
  }
  function draw(cached) {
    var isAtt = D.kind === 'att';
    var right = '<div class="tr"><button type="button" class="hb" data-act="pw">改密碼</button><button type="button" class="hb" data-act="logout">登出</button></div>';
    var title = esc(D.me.name) + (isAtt ? ' 醫師' : ' ' + ED.badge(D.me.grade || D.me.title));
    var guide = isAtt ? ED.guideLink('att') : D.me.title === 'PGY' ? ED.guideLink('pgy') : '';   // 左上角「使用說明」：主治看主治版、PGY 看 PGY 版
    var h = ED.header(title, { left: guide, right: right, sub: ED.monthChips(D.months, D.month) + (cached ? '<span class="upd">更新中…</span>' : '') }) + '<main class="wrap' + (isAtt ? ' wide' : '') + '">';
    if (showPw || D.me.pwDefault && !ED.store('pwLater', undefined, true)) h += pwCard();
    h += isAtt ? Views.att(D, { selfLink: true, canFill: true }) : Views.me(D);
    h += '<p class="foot">網頁 ' + ED.VERSION + (ED.server.v ? '・後台 ' + esc(ED.server.v) : '') + '</p></main>';
    root.innerHTML = h;
    if (window.Charts) Charts.bindTips(root);
    var f = root.querySelector('#pwf');
    if (f) f.onsubmit = function (e) {
      e.preventDefault();
      var er = f.querySelector('.err'), old = f.old ? f.old.value.trim() : lastPw;
      if (f.newPw.value !== f.newPw2.value) { er.textContent = '兩次輸入的新密碼不一樣。'; return; }
      ED.call('changePw', { old: old, newPw: f.newPw.value.trim() }).then(function () { showPw = false; lastPw = ''; D.me.pwDefault = false; ED.toast('密碼已更新'); draw(false); },
        function (err) { er.textContent = err.message; });
    };
  }
  function pwCard() {
    return '<form id="pwf" class="card pwcard"><b>' + (D.me.pwDefault ? '你的密碼還是預設的，建議現在改成自己的密碼' : '更改密碼') + '</b>' +
      (lastPw ? '' : '<label class="fld"><span>目前的密碼</span><input name="old" type="password" inputmode="numeric" autocomplete="current-password" required></label>') + newPwFields() +
      '<div class="row"><button class="btn" type="submit">更改</button><button type="button" class="ev-link" data-act="later">' + (D.me.pwDefault ? '以後再說' : '取消') + '</button></div><p class="err" role="alert"></p></form>';
  }

  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null; if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'forgot' || act === 'change') loginView(act);
    else if (act === 'back') loginView('login');
    else if (act === 'logout') { ED.call('logout').then(null, function () {}); ED.clearSess(); D = null; month = ''; loginView('login', '已登出。'); }
    else if (act === 'pw') { showPw = !showPw; draw(false); }
    else if (act === 'later') { showPw = false; ED.store('pwLater', 1, true); draw(false); }
  });
  Views.bindMonth(root, function (m) { month = m; D = null; loadHome(); });
  Views.bindSched(root, function () { return D; }, function () { draw(false); });
  Views.bindQr(root, function () { return D; });
  Views.bindFill(root, function () { loadHome(); });
  // 填好病人數：先更新畫面，再到後台重抓（個人評估歷程、看診量、PPH 一起更新；不先顯示舊的快取）
  Views.bindPatients(root, function () { return D; }, function (saved) { draw(false); var s = ED.sess(); if (saved && s) { ED.store(ED.cacheKey(['home', s.token, month]), null); loadHome(); } });
  start();
})();
