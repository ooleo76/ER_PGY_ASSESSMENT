/* ED — 每一頁共用：通行密碼、呼叫後台、小工具 */
var ED = (function () {
  'use strict';
  var C = window.CONFIG || {}, PREFIX = 'edfb3.';

  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(PREFIX + k) || 'null');
      if (v === null) localStorage.removeItem(PREFIX + k); else localStorage.setItem(PREFIX + k, JSON.stringify(v));
    } catch (e) { return null; }
    return null;
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function toast(t) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }
  function md(iso) { return (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)); }
  function monthLabel(m) { return (+m.slice(0, 4) - 1911) + ' 年 ' + (+m.slice(5, 7)) + ' 月'; }
  function hash() {
    var o = {};
    String(location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i > 0) { try { o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* 壞掉的參數略過 */ } }
    });
    return o;
  }
  function qrSvg(text) { var q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
  var TCLS = { '急診住院醫師': 't-r', '外訓住院醫師': 't-xr', 'PGY': 't-p2', 'PGY1': 't-p1', 'PGY2': 't-p2', 'UGY': 't-u', '牙科Intern': 't-d', '主治': 't-a' };
  function badge(t) { return t ? '<span class="bd ' + (TCLS[t] || 't-r') + '">' + esc(t) + '</span>' : ''; }
  var ST = { '已評': 'st-done', '逾期': 'st-late', '待評': 'st-wait', '未評': 'st-miss', '互動太少': 'st-low', 'PGY未到': 'st-na', '由他人評': 'st-other', '未開始': 'st-soon' };
  function status(s, extra) { return '<span class="st ' + (ST[s] || 'st-other') + '">' + esc(s === 'PGY未到' ? 'PGY 未到' : s) + (extra ? ' ' + esc(extra) : '') + '</span>'; }
  function base() { return location.href.replace(/#.*$/, '').replace(/[^/]*$/, '').replace(/\/(e|me|att|lookup|admin)\/$/, '/'); }

  function ready() {
    if (!C.api || !/^https?:\/\//.test(C.api)) {
      document.body.innerHTML = '<main class="wrap"><h2>還沒設定後台網址</h2><p class="muted">請管理者在 GitHub 的 <code>assets/config.js</code> 填入 Apps Script 網頁應用程式的網址（結尾 /exec）。</p></main>';
      return false;
    }
    return true;
  }
  function post(body) {
    return fetch(C.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { return { ok: false, code: 'net', error: '後台回應不正確，請稍後再試（可能 Apps Script 尚未部署或權限沒有開「任何人」）。' }; } });
  }
  function netErr() { var e = new Error('連不上後台，請確認網路後再試一次。'); e.code = 'net'; return e; }
  // 需要通行密碼的呼叫：沒有密碼或密碼錯 → 跳出輸入框，輸入正確後自動重送
  function call(a, data) {
    return new Promise(function (resolve, reject) {
      function go() {
        post(Object.assign({ a: a, pw: store('pw') || '' }, data || {})).then(function (res) {
          if (res.ok) return resolve(res.data);
          if (res.code === 'pw') { store('pw', null); gate(go, store('pwSeen') ? '通行密碼已更改，請重新輸入。' : ''); return; }
          var e = new Error(res.error || '發生錯誤'); e.code = res.code; reject(e);
        }, function () { reject(netErr()); });
      }
      if (!store('pw')) gate(go); else go();
    });
  }
  function gate(next, msg) {
    var old = document.getElementById('gate'); if (old) old.remove();
    var el = document.createElement('div'); el.id = 'gate'; el.className = 'gate';
    el.innerHTML = '<form autocomplete="off"><div class="lock" aria-hidden="true">🔒</div><h2>請輸入通行密碼</h2><p>同一支手機輸入一次就會記住。<br>不知道密碼請問計畫主持人或總醫師。</p>' +
      '<input type="password" name="pw" aria-label="通行密碼" autocomplete="off" required><button class="btn" type="submit">進入</button><div class="err" role="alert">' + esc(msg || '') + '</div></form>';
    document.body.appendChild(el);
    var f = el.querySelector('form'), inp = el.querySelector('input'), er = el.querySelector('.err'), btn = el.querySelector('button');
    setTimeout(function () { inp.focus(); }, 50);
    f.onsubmit = function (e) {
      e.preventDefault();
      var pw = inp.value.trim(); if (!pw) return;
      btn.disabled = true; er.textContent = '';
      post({ a: 'gate', pw: pw }).then(function (res) {
        btn.disabled = false;
        if (res.ok) { store('pw', pw); store('pwSeen', 1); el.remove(); next(); }
        else { er.textContent = res.code === 'pw' ? '通行密碼不對。' : res.error; inp.select(); }
      }, function () { btn.disabled = false; er.textContent = '連不上後台，請確認網路。'; });
    };
  }
  function fail(root, err, retry) {
    root.innerHTML = '<main class="wrap"><div class="empty" style="margin-top:30px"><p style="font-size:17px;color:var(--ink);margin:0 0 8px">' + esc(err.message || err) + '</p>' +
      (retry ? '<button class="btn" type="button" id="retry">再試一次</button>' : '') + '<p class="small" style="margin-top:14px"><a href="' + esc(base()) + '">回首頁</a></p></div></main>';
    var b = document.getElementById('retry'); if (b) b.onclick = retry;
  }
  function loading(root, text) { root.innerHTML = '<main class="wrap"><p class="muted" style="margin-top:40px;text-align:center">' + esc(text || '載入中…') + '</p></main>'; }
  function monthSelect(months, cur) {
    if (!months || months.length < 2) return '<span>' + esc(monthLabel(cur)) + '</span>';
    return '<select data-act="month" aria-label="月份">' + months.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + monthLabel(m) + '</option>'; }).join('') + '</select>';
  }
  return { C: C, store: store, esc: esc, toast: toast, md: md, monthLabel: monthLabel, hash: hash, qrSvg: qrSvg, badge: badge, status: status, base: base,
    ready: ready, post: post, call: call, gate: gate, fail: fail, loading: loading, monthSelect: monthSelect };
})();
