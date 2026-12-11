/* 學員個人頁（me/#t=個人代碼）：PGY 有 QR code、回饋與判讀；其他學員看跟了哪些主治 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hashParams(), D = null, month = '';
  function start() {
    if (!ED.ready()) return;
    if (!H.t) return ED.fail(root, new Error('這個網址少了個人代碼，請用 Email 裡的連結打開，或到首頁登入。'));
    if (!D) ED.loading(root);
    ED.swr(ED.cacheKey(['me', H.t, month]), function () { return ED.call('me', { t: H.t, month: month, s: '' }); }, function (d, cached) { D = d; month = d.month; draw(cached); },
      function (e) { ED.fail(root, e, start); }).then(function () { var u = root.querySelector('.upd'); if (u) u.remove(); });
  }
  function draw(cached) {
    var me = D.me, h = ED.header(esc(me.name) + ' ' + ED.badge(me.grade || me.title), { sub: ED.monthSelect(D.months, D.month) + (me.school ? '<span>' + esc(me.school) + '</span>' : '') + (cached ? '<span class="upd">更新中…</span>' : '') });
    h += '<main class="wrap">' + Views.me(D) + '<p class="small muted center" style="margin-top:20px">個人連結請勿轉傳。也可以到首頁用人事號登入。</p><p class="foot">網頁 ' + ED.VERSION + '</p></main>';
    root.innerHTML = h;
  }
  root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'month') { month = e.target.value; D = null; start(); } });
  Views.bindQr(root, function () { return D; });
  start();
})();
