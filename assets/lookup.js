/* 配對查詢（舊版的主治／學員視角）：全科都看得到，需要通行密碼 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), D = null, M = null, month = '';
  var ui = ED.store('lk.ui') || {}; ui.view = ui.view || 'att';
  function start() {
    if (!ED.ready()) return;
    ED.loading(root, '讀取班表…');
    ED.call('lookup', { month: month }).then(function (d) {
      D = d; month = d.month;
      M = d.vs || d.r || d.ugy.length ? EDCore.buildModel({ vs: d.vs, r: d.r, ugy: d.ugy, includeTeaching: false, roleOverrides: d.overrides }) : null;
      if (ui.month !== month) { ['attFrom', 'attTo', 'trFrom', 'trTo'].forEach(function (k) { delete ui[k]; }); ui.month = month; }
      draw();
    }, function (e) { ED.fail(root, e, start); });
  }
  function save() { ED.store('lk.ui', ui); }
  function draw() {
    var h = '<header class="top"><div class="in"><h1>配對查詢</h1><div class="sub">' + (D.months.length ? ED.monthSelect(D.months, D.month) : '') + '<span>同一天、同一個班別代號＝一起上班</span></div>' +
      '<div class="tabs" role="tablist"><button type="button" role="tab" data-act="view" data-v="att" aria-selected="' + (ui.view === 'att') + '">主治視角</button><button type="button" role="tab" data-act="view" data-v="tr" aria-selected="' + (ui.view === 'tr') + '">學員視角</button></div></div></header>';
    h += '<main class="page"><div id="lk"></div></main>';
    root.innerHTML = h;
    var el = root.querySelector('#lk');
    if (!M) { el.innerHTML = '<p class="empty">還沒有班表。請管理者在管理頁上傳。</p>'; return; }
    var opts = { onChange: save, copy: copy };
    if (ui.view === 'att') LookupUI.attending(el, M, ui, opts); else LookupUI.trainee(el, M, ui, opts);
  }
  function copy(text) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { ED.toast('已複製，可貼到 Excel'); }, function () { ED.toast('無法複製'); });
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act=view]') : null; if (!t) return;
    ui.view = t.getAttribute('data-v'); save(); draw();
  });
  root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'month') { month = e.target.value; start(); } });
  start();
})();
