/* ED — 每一頁共用：呼叫後台、登入狀態、本機記憶（先顯示上次的資料再更新）、版本標示 */
var ED = (function () {
  'use strict';
  var VERSION = 'v3.10.1';
  // 網頁與後台只要前兩碼一樣（v3.4.x）就是同一套介面：只改網頁的小版本（例如 v3.4.1）不用重新部署 Apps Script
  // 版本比大小要一段一段比數字（v3.10 比 v3.9 新；用文字比會弄反）
  function verLt(a, b) { var x = String(a || '').replace(/^v/, '').split('.'), y = String(b || '').replace(/^v/, '').split('.'); for (var i = 0; i < 3; i++) { var p = +x[i] || 0, q = +y[i] || 0; if (p !== q) return p < q; } return false; }
  function sameApi(v) { return !!v && String(v).split('.').slice(0, 2).join('.') === VERSION.split('.').slice(0, 2).join('.'); }
  var C = window.CONFIG || {}, PREFIX = 'edfb3.';
  var server = { v: '' };

  function store(k, v, session) {
    var S;
    try {
      S = session ? window.sessionStorage : window.localStorage;   // 有些瀏覽器設定連讀取都會出錯
      if (v === undefined) return JSON.parse(S.getItem(PREFIX + k) || 'null');
      if (v === null) S.removeItem(PREFIX + k); else S.setItem(PREFIX + k, JSON.stringify(v));
    } catch (e) { return null; }
    return null;
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function toast(t) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }
  function md(iso) { return (+iso.slice(5, 7)) + '/' + (+iso.slice(8, 10)); }
  function monthLabel(m) { return (+m.slice(0, 4) - 1911) + ' 年 ' + (+m.slice(5, 7)) + ' 月'; }
  function hashParams() {
    var o = {};
    String(location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i > 0) { try { o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* 壞掉的參數略過 */ } } else if (kv) o[kv] = '1';
    });
    return o;
  }
  function qrSvg(text) { var q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
  var TCLS = { '急診住院醫師': 't-r', '外訓住院醫師': 't-xr', 'PGY': 't-p2', 'PGY1': 't-p1', 'PGY2': 't-p2', 'UGY': 't-u', '牙科Intern': 't-d', '主治': 't-a',
    '急診R': 't-r', '外訓R': 't-xr', '牙科intern': 't-d' };
  function badge(t) { return t ? '<span class="bd ' + (TCLS[t] || 't-r') + '">' + esc(t) + '</span>' : ''; }
  // 狀態標籤：「逾期」＝下班超過評量期限才送出，一樣算完成，只用顏色區分（顯示成「逾時完成」）
  var ST = { '已評': 'st-done', '逾期': 'st-late', '待評': 'st-wait', '未評': 'st-miss', '互動太少': 'st-low', 'PGY未到': 'st-na', '由他人評': 'st-other', '未開始': 'st-soon', '不列入': 'st-na' };
  var STL = { 'PGY未到': 'PGY 未到', '逾期': '逾時完成' };
  function statusLabel(s) { return STL[s] || s; }
  function status(s, extra) { return '<span class="st ' + (ST[s] || 'st-other') + '">' + esc(statusLabel(s)) + (extra ? ' ' + esc(extra) : '') + '</span>'; }
  // 個人頁的月份：一排按鈕（舊→新），比下拉選單好找
  function monthChips(months, cur) {
    if (!months || months.length < 2) return '<span>' + esc(monthLabel(cur)) + '</span>';
    return '<span class="mchips" role="group" aria-label="月份">' + months.slice().sort().map(function (m) {
      return '<button type="button" class="mchip" data-act="month" data-v="' + m + '" aria-pressed="' + (m === cur) + '" title="' + esc(monthLabel(m)) + '">' + (+m.slice(5, 7)) + ' 月</button>';
    }).join('') + '</span>';
  }
  // 使用說明（v3.11）：PGY 看 PGY 學員操作手冊，主治看主治醫師操作說明；另開分頁，看完關掉就回到系統
  function guideUrl(kind) { return base() + 'guide/' + (kind === 'att' ? 'att' : 'pgy') + '.html'; }
  function guideLink(kind) { return '<div class="tl"><a class="hb" href="' + esc(guideUrl(kind)) + '" target="_blank" rel="noopener">使用說明</a></div>'; }
  function base() { return location.href.replace(/#.*$/, '').replace(/[?].*$/, '').replace(/[^/]*$/, '').replace(/\/(e|me|att|lookup|admin)\/$/, '/'); }
  // 標題置中；版本號在上方中間，左上角放「使用說明」（登入後依身分），右上角放按鈕
  function header(title, o) {
    o = o || {};
    return '<header class="top' + (o.cls ? ' ' + o.cls : '') + '"><div class="in">' + (o.left || '') + '<span class="ver" title="網頁版本' + (server.v ? '；後台 ' + esc(server.v) : '') + '">' + VERSION + '</span>' +
      (o.right || '') + '<h1>' + title + '</h1>' + (o.sub ? '<div class="sub">' + o.sub + '</div>' : '') + (o.extra || '') + '</div></header>';
  }

  /* ---------- 登入狀態：記住我＝localStorage；不記住＝關掉瀏覽器就登出 ---------- */
  function sess() { return store('sess') || store('sess', undefined, true) || null; }
  function setSess(o, persist) {
    store('sess', null); store('sess', null, true);
    if (o) store('sess', { token: o.token, name: o.name, title: o.title, grade: o.grade || '' }, persist === false);
  }
  function clearSess() { setSess(null); clearCache(); }

  /* ---------- 呼叫後台 ---------- */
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
      .then(function (t) {
        var o; try { o = JSON.parse(t); } catch (e) { return { ok: false, code: 'net', error: '後台回應不正確，請稍後再試（可能 Apps Script 尚未部署新版本，或存取權沒有設成「所有人」）。' }; }
        if (o && o.v) server.v = o.v;
        return o;
      });
  }
  // 自動帶上登入代碼；後台說要重新登入時清掉
  function call(a, data) {
    var s = sess(), body = Object.assign({ a: a }, data || {});
    if (s && s.token && body.s === undefined) body.s = s.token;
    return post(body).then(function (res) {
      if (res.ok) return res.data;
      if (res.code === 'session' && body.s) clearSess();
      var msg = res.error || '發生錯誤', code = res.code;
      if (/^不認得的(管理)?動作/.test(msg)) { msg = oldBackend(); code = 'version'; }
      var e = new Error(msg); e.code = code; throw e;
    }, function () { var e = new Error('連不上後台，請確認網路後再試一次。'); e.code = 'net'; throw e; });
  }

  // 網頁已更新、後台還是舊版（Apps Script 沒有部署新版本，或 config.js 指到舊的部署）
  function oldBackend(v) {
    v = v || server.v;
    return '後台還是舊版（後台 ' + (v && v !== VERSION ? v : '舊版') + '，網頁 ' + VERSION + '）。請到 Apps Script：「部署 → 管理部署作業」→ 鉛筆 →「版本」選「新版本」→「部署」；' +
      '並確認 GitHub 的 assets/config.js 填的是這個部署的網址。';
  }
  function versionWarn() {
    return server.v && !sameApi(server.v) ? '<div class="card warnbox vwarn"><b>網頁與後台版本不一樣</b>（網頁 ' + esc(VERSION) + '、後台 ' + esc(server.v) + '）。' +
      (verLt(server.v, VERSION) ? '後台還是舊版：到 Apps Script「部署 → 管理部署作業」→ 鉛筆 →「版本」選「新版本」→「部署」，並確認 config.js 的網址是這個部署。' : 'GitHub 上的網頁檔案還沒全部更新，請重新上傳後再整理頁面。') + '</div>' : '';
  }

  /* ---------- 本機記憶：先顯示上次的資料，同時向後台要新的；有變才重畫 ---------- */
  function cacheKey(parts) { return 'c.' + hash(parts.join('|')); }
  function clearCache() {
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PREFIX + 'c.') === 0) localStorage.removeItem(k); }); } catch (e) { /* 沒有 localStorage */ }
    store('cidx', null);
  }
  function putCache(key, val) {
    var idx = store('cidx') || {};
    idx[key] = Date.now();
    var keys = Object.keys(idx).sort(function (a, b) { return idx[b] - idx[a]; });
    keys.slice(30).forEach(function (k) { store(k, null); delete idx[k]; });
    store(key, val); store('cidx', idx);
  }
  function swr(key, fetcher, render, onError) {
    var hit = store(key), shown = false;
    if (hit && hit.d) { try { render(hit.d, true); shown = true; } catch (e) { shown = false; } }
    return fetcher().then(function (d) {
      var h = hash(JSON.stringify(d));
      if (!hit || hit.h !== h || !shown) render(d, false);
      putCache(key, { t: Date.now(), h: h, d: d });
      return d;
    }, function (e) {
      if (!shown) onError(e); else if (e.code === 'session') onError(e); else toast('沒有更新成功：' + e.message);
    });
  }

  function fail(root, err, retry) {
    root.innerHTML = '<main class="wrap"><div class="empty" style="margin-top:30px"><p style="font-size:17px;color:var(--ink);margin:0 0 8px">' + esc(err.message || err) + '</p>' +
      (retry ? '<button class="btn" type="button" id="retry">再試一次</button>' : '') + '<p class="small" style="margin-top:14px"><a href="' + esc(base()) + '">回首頁</a></p></div></main>';
    var b = document.getElementById('retry'); if (b) b.onclick = retry;
  }
  function loading(root, text) { root.innerHTML = header('&nbsp;', { cls: 'slim' }) + '<main class="wrap"><p class="muted" style="margin-top:40px;text-align:center"><span class="spin"></span>' + esc(text || '載入中…') + '</p></main>'; }
  function monthSelect(months, cur) {
    if (!months || months.length < 2) return '<span>' + esc(monthLabel(cur)) + '</span>';
    return '<select data-act="month" aria-label="月份">' + months.map(function (m) { return '<option value="' + m + '"' + (m === cur ? ' selected' : '') + '>' + monthLabel(m) + '</option>'; }).join('') + '</select>';
  }
  return { VERSION: VERSION, guideUrl: guideUrl, guideLink: guideLink, sameApi: sameApi, verLt: verLt, versionWarn: versionWarn, oldBackend: oldBackend, C: C, server: server, store: store, esc: esc, hash: hash, toast: toast, md: md, monthLabel: monthLabel, hash2: hashParams, hashParams: hashParams, qrSvg: qrSvg,
    badge: badge, status: status, statusLabel: statusLabel, monthChips: monthChips, base: base, header: header, sess: sess, setSess: setSess, clearSess: clearSess, ready: ready, post: post, call: call,
    cacheKey: cacheKey, clearCache: clearCache, putCache: putCache, swr: swr, fail: fail, loading: loading, monthSelect: monthSelect };
})();
