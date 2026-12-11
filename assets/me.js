/* 學員個人頁（me/#t=個人代碼）：PGY 有 QR code 與回饋；其他學員看跟了哪些主治 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hash(), D = null, month = '';
  function start() {
    if (!ED.ready()) return;
    if (!H.t) return ED.fail(root, new Error('這個網址少了個人代碼，請用 Email 裡的連結打開。'));
    ED.loading(root);
    ED.call('me', { t: H.t, month: month }).then(function (d) { D = d; month = d.month; draw(); }, function (e) { ED.fail(root, e, start); });
  }
  function shiftLine(s) {
    var who = s.atts.length ? s.atts.map(esc).join('、') : '<span class="warn">班表上找不到同代號主治</span>';
    var st = '';
    if (D.me.title === 'PGY') {
      var ev = (s.evals || [])[0];
      if (ev) st = ED.status(ev.status === '已評' ? '已評' : ev.status, ev.status === '已評' ? ev.att : '');
      else if (s.date < D.today) st = '<span class="pill">沒有評量</span>';
    }
    return '<div class="li"><div class="t">' + esc(ED.md(s.date)) + '（' + esc(s.wd) + '）<code style="margin-left:6px">' + esc(s.code) + '</code> <span class="small muted">' + esc(s.period) + '</span></div>' +
      '<div class="m">主治：' + who + '</div><div class="act">' + st + '</div></div>';
  }
  function draw() {
    var me = D.me, isPgy = me.title === 'PGY', mine = ED.store('mine');
    D.today = D.today || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    var h = '<header class="top slim"><div class="in"><h1>' + esc(me.name) + ' ' + ED.badge(me.grade || me.title) + '</h1><div class="sub">' + ED.monthSelect(D.months, D.month) + (me.school ? '<span>' + esc(me.school) + '</span>' : '') + '</div></div></header><main class="wrap">';
    if (isPgy) {
      h += '<section class="qrcard"><b style="font-size:17px">給當班主治掃描</b><div class="qrbox" data-act="full">' + ED.qrSvg(D.qrUrl) + '</div><p>下班前打開這頁，請主治用手機相機掃描。</p>' +
        '<button type="button" class="btn ghost" data-act="full">放大 QR code</button></section>';
      var done = D.evals.length, low = D.lowInteraction.length;
      var past = D.shifts.filter(function (s) { return s.date <= D.today; });
      var none = past.filter(function (s) { return !(s.evals || []).length; }).length;
      h += '<div class="sum"><div class="hl"><b>' + done + '</b><span>份回饋</span></div><div><b>' + past.length + '</b><span>已上的班</span></div><div><b>' + none + '</b><span>班沒有評量</span></div>' + (low ? '<div><b>' + low + '</b><span>互動太少</span></div>' : '') + '</div>';
      h += '<h3>主治給我的回饋</h3>';
      if (!D.evals.length) h += '<p class="empty">這個月還沒有回饋。</p>';
      D.evals.forEach(function (e) {
        h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(e.date)) + ' ' + esc(e.code) + '</b><span>' + esc(e.att) + '</span>' + (e.patients !== null && e.patients !== undefined && e.patients !== '' ? '<span>看了 ' + esc(e.patients) + ' 位病人</span>' : '') + '</div>';
        e.items.forEach(function (it) {
          h += '<div class="fb-it"><div class="q">' + esc(it.title) + '</div><div class="lv"><span class="sc">' + it.score + '/5</span><span>' + esc(it.level) + '</span>' +
            (it.next ? '<span class="nx">下一步：' + esc(it.next) + '</span>' : '') + '</div></div>';
        });
        if (e.good || e.better) h += '<div class="fb-tx">' + (e.good ? '<p><span>做得好</span>' + esc(e.good) + '</p>' : '') + (e.better ? '<p><span>下次可以更好</span>' + esc(e.better) + '</p>' : '') + '</div>';
        h += '</article>';
      });
      if (D.coverage && D.coverage.length) {
        h += '<h3>這個月評過的項目</h3><div class="cov">' + D.coverage.map(function (c) { return '<span class="' + (c.n >= 2 ? 'twice' : c.n ? 'done' : '') + '">' + esc(c.title) + (c.n ? ' ×' + c.n : '') + '</span>'; }).join('') + '</div>' +
          '<p class="small muted">還沒評過的項目，系統會優先出題。</p>';
      }
    } else {
      var atts = {}; D.shifts.forEach(function (s) { s.atts.forEach(function (a) { atts[a] = (atts[a] || 0) + 1; }); });
      var top = Object.keys(atts).sort(function (x, y) { return atts[y] - atts[x]; });
      h += '<div class="sum"><div class="hl"><b>' + D.shifts.length + '</b><span>個臨床班</span></div><div><b>' + top.length + '</b><span>位主治</span></div></div>';
      if (top.length) h += '<p class="small muted">最常同班：' + top.slice(0, 3).map(function (n) { return esc(n) + '（' + atts[n] + ' 班）'; }).join('、') + '</p>';
    }
    h += '<h3>我的班與主治</h3>' + (D.shifts.length ? '<div class="list">' + D.shifts.map(shiftLine).join('') + '</div>' : '<p class="empty">這個月沒有班。</p>');
    h += '<div class="card small" style="margin-top:20px">' + (mine && mine.t === H.t ? '這支手機已記住你的頁面，下次從首頁就能進來。<button type="button" class="ev-link" data-act="forget">不要記住</button>' :
      '<button type="button" class="btn ghost" data-act="remember">記住這支手機（下次從首頁直接進來）</button>') + '<p class="muted" style="margin:8px 0 0">個人連結請勿轉傳。</p></div></main>';
    root.innerHTML = h;
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null; if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'full') {
      var el = document.createElement('div'); el.className = 'qrfull'; el.setAttribute('role', 'dialog');
      el.innerHTML = '<div style="width:100%"><div class="qrbox">' + ED.qrSvg(D.qrUrl) + '</div><p>' + esc(D.me.name) + '</p><p style="font-size:14px;font-weight:400;color:#6B807A">點一下關閉</p></div>';
      el.onclick = function () { el.remove(); }; document.body.appendChild(el);
    } else if (act === 'remember') { ED.store('mine', { kind: 'me', t: H.t, name: D.me.name }); draw(); ED.toast('已記住'); }
    else if (act === 'forget') { ED.store('mine', null); draw(); }
  });
  root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'month') { month = e.target.value; start(); } });
  start();
})();
