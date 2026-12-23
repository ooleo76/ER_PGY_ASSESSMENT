/* PGY 個人連結頁（me/#t=個人代碼）：QR code、班表（列表／月曆）、個人評估歷程 */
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
    var me = D.me, h = ED.header(esc(me.name) + ' ' + ED.badge(me.grade || me.title), { left: me.title === 'PGY' ? ED.guideLink('pgy') : '', sub: ED.monthChips(D.months, D.month) + (me.school ? '<span>' + esc(me.school) + '</span>' : '') + (cached ? '<span class="upd">更新中…</span>' : '') });
    h += '<main class="wrap">' + Views.me(D) + '<p class="small muted center" style="margin-top:20px">個人連結請勿轉傳。也可以到首頁用人事號登入。</p><p class="foot">網頁 ' + ED.VERSION + '</p></main>';
    root.innerHTML = h;
    if (window.Charts) Charts.bindTips(root);
  }
  Views.bindMonth(root, function (m) { month = m; D = null; start(); });
  Views.bindSched(root, function () { return D; }, function () { draw(false); });
  Views.bindQr(root, function () { return D; });
  Views.bindPatients(root, function () { return D; }, function (saved) { draw(false); if (saved) { ED.store(ED.cacheKey(['me', H.t, month]), null); start(); } }, H.t);
  start();
})();
