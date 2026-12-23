/* 主治個人連結頁（att/#t=個人代碼）：和首頁登入後的畫面相同；可以在這支手機登入 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hashParams(), D = null, month = '';
  function start() {
    if (!ED.ready()) return;
    if (!H.t) return ED.fail(root, new Error('這個網址少了個人代碼；主治請到首頁用人事號登入。'));
    if (!D) ED.loading(root);
    ED.swr(ED.cacheKey(['att', H.t, month]), function () { return ED.call('att', { t: H.t, month: month, s: '' }); }, function (d, cached) { D = d; month = d.month; draw(cached); },
      function (e) { ED.fail(root, e, start); }).then(function () { var u = root.querySelector('.upd'); if (u) u.remove(); });
  }
  function draw(cached) {
    var s = ED.sess(), signed = s && s.name === D.me.name;
    var h = ED.header(esc(D.me.name) + ' 醫師', { left: ED.guideLink('att'), sub: ED.monthChips(D.months, D.month) + (cached ? '<span class="upd">更新中…</span>' : '') }) + '<main class="wrap wide">';
    h += Views.att(D, { selfLink: signed, canFill: signed });
    h += '<h3>這支手機</h3><div class="card small">' + (signed ? '這支手機已登入，送出評量不用輸入密碼。<a class="ev-link" href="' + esc(ED.base()) + '">到首頁</a>' :
      (D.cfg.allowRemember ? '<p style="margin:0 0 8px">在這支手機登入後，掃 PGY 的 QR code 會自動選你的名字，送出不用密碼。公用電腦請不要按。</p><button type="button" class="btn" data-act="bind">在這支手機登入</button>' : '')) + '</div>';
    root.innerHTML = h + '<p class="foot">網頁 ' + ED.VERSION + '</p></main>';
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act=bind]') : null; if (!t) return;
    t.disabled = true;
    ED.call('bind', { t: H.t, s: '' }).then(function (r) { ED.setSess(r, true); draw(false); ED.toast('已在這支手機登入'); }, function (er) { t.disabled = false; ED.toast(er.message); });
  });
  Views.bindMonth(root, function (m) { month = m; D = null; start(); });
  Views.bindSched(root, function () { return D; }, function () { draw(false); });
  Views.bindFill(root, function () { start(); });
  start();
})();
