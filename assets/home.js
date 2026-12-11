/* 首頁：通行密碼 → 回到我的頁面／寄個人連結／配對查詢／管理頁 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app');
  function start() {
    if (!ED.ready()) return;
    ED.loading(root);
    ED.call('gate').then(draw, function (e) { ED.fail(root, e, start); });
  }
  function draw(info) {
    var mine = ED.store('mine'), b = ED.base();
    var h = '<header class="top slim"><div class="in"><h1>' + esc((info && info.unit) || '急診醫學部') + '<br>教學回饋</h1><p>PGY 評量、學員回饋、帶教配對</p></div></header><main class="wrap">';
    if (mine && mine.t) {
      h += '<div class="home-c"><a href="' + esc(b + (mine.kind === 'att' ? 'att' : 'me') + '/#t=' + encodeURIComponent(mine.t)) + '" style="background:var(--teal);color:var(--teal-ink)"><b>進入我的頁面</b><span style="color:inherit;opacity:.85">' + esc(mine.name) + (mine.kind === 'att' ? '・主治' : '') + '</span></a></div>' +
        '<p class="small muted">不是 ' + esc(mine.name) + '？<button type="button" class="ev-link" data-act="forget" style="display:inline;padding:0">讓這支手機忘記</button></p>';
    }
    h += '<h3>第一次使用</h3><div class="card"><p style="margin:0 0 10px">輸入你的名字，系統把<b>個人頁連結</b>寄到你登記的 Email。主治的信裡也會附 PIN。</p>' +
      '<form id="lf" class="row" autocomplete="off"><label class="fld" style="flex:1 1 180px"><span>姓名（和班表上相同）</span><input name="name" required maxlength="20"></label><button class="btn" type="submit">寄給我</button></form><p id="lm" class="small" role="status"></p></div>';
    h += '<div class="home-c"><a href="' + esc(b + 'lookup/') + '"><b>配對查詢</b><span>這個月哪位主治帶了誰、學員跟了哪些主治</span></a>' +
      '<a href="' + esc(b + 'admin/') + '"><b>管理頁</b><span>計畫主持人、助理、總醫師</span></a></div>';
    h += '<h3>怎麼用</h3><ol class="small" style="padding-left:20px;line-height:1.7"><li>PGY 下班前打開自己的頁面，出示 QR code。</li><li>主治用手機相機掃描，1 分鐘填完回饋（第一次要輸入通行密碼與 PIN，可記住手機）。</li><li>PGY 在自己的頁面看得到分數與建議；主治頁看得到自己帶了誰、完成幾份。</li></ol></main>';
    root.innerHTML = h;
    root.querySelector('#lf').onsubmit = function (e) {
      e.preventDefault();
      var name = e.target.name.value.replace(/\s+/g, ''), m = root.querySelector('#lm');
      if (!name) return;
      m.textContent = '處理中…';
      ED.call('link', { name: name }).then(function (r) { m.textContent = r.message; }, function (er) { m.textContent = er.message; });
    };
    var f = root.querySelector('[data-act=forget]');
    if (f) f.onclick = function () { ED.store('mine', null); ED.store('dev', null); draw(info); ED.toast('已忘記'); };
  }
  start();
})();
