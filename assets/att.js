/* 主治個人頁（att/#t=個人代碼）：哪幾天帶了誰、評量是否完成、病人數；可直接點「評量」 */
(function () {
  'use strict';
  var esc = ED.esc, root = document.getElementById('app'), H = ED.hash(), D = null, month = '', filter = '全部';
  var TITLES = ['全部', 'PGY', 'UGY', '急診住院醫師', '外訓住院醫師', '牙科Intern'];
  function start() {
    if (!ED.ready()) return;
    if (!H.t) return ED.fail(root, new Error('這個網址少了個人代碼，請用 Email 裡的連結打開。'));
    ED.loading(root);
    ED.call('att', { t: H.t, month: month }).then(function (d) { D = d; month = d.month; draw(); }, function (e) { ED.fail(root, e, start); });
  }
  function evalUrl(r) { return D.base + 'e/#q=' + encodeURIComponent(r.q) + '&d=' + r.date + '&c=' + encodeURIComponent(r.code) + '&v=att'; }
  function draw() {
    var S = D.summary, dev = ED.store('dev'), mine = ED.store('mine');
    var h = '<header class="top slim"><div class="in"><h1>' + esc(D.me.name) + ' 醫師</h1><div class="sub">' + ED.monthSelect(D.months, D.month) + '<span>帶教與評量</span></div></div></header><main class="wrap" style="max-width:760px">';
    var rate = S.expected ? Math.round(S.done / S.expected * 100) : 0;
    h += '<div class="sum"><div class="hl"><b>' + S.done + '<small style="font-size:15px">/' + S.expected + '</small></b><span>PGY 評量完成' + (S.expected ? '（' + rate + '%）' : '') + '</span></div>' +
      '<div><b>' + S.patients + '</b><span>PGY 看的病人數</span></div><div' + (S.missing ? ' class="bad"' : '') + '><b>' + S.missing + '</b><span>未評（已過期限）</span></div>' +
      '<div><b>' + S.pending + '</b><span>待評</span></div>' + (S.late ? '<div><b>' + S.late + '</b><span>逾期送出</span></div>' : '') + (S.low ? '<div><b>' + S.low + '</b><span>互動太少</span></div>' : '') + '</div>';
    h += '<p class="small muted">「已評」＝下班後 ' + D.cfg.deadline + ' 小時內送出。PGY 沒跟到你、或同一班已由別的主治評過，不列入應評。</p>';
    var todo = D.list.filter(function (r) { return r.title === 'PGY' && (r.status === '待評' || r.status === '未評') && r.q; });
    h += '<h3>需要評的 PGY</h3>';
    if (!todo.length) h += '<p class="empty">目前沒有待評的 PGY。</p>';
    else h += '<div class="list">' + todo.map(function (r) {
      return '<div class="li"><div class="t">' + esc(ED.md(r.date)) + '（' + esc(r.wd) + '）' + esc(r.code) + '　' + esc(r.tr) + ' ' + ED.badge(r.grade || 'PGY') + '</div>' +
        '<div class="m">' + ED.status(r.status) + (r.status === '待評' && r.due ? ' 期限 ' + esc(r.due.slice(5).replace('-', '/')) : '') + '</div>' +
        '<div class="act"><a class="btn" href="' + esc(evalUrl(r)) + '">評量</a></div></div>';
    }).join('') + '</div>';
    // 本月帶的學員
    var present = {}; D.list.forEach(function (r) { present[r.title] = 1; });
    h += '<h3>本月帶的學員</h3><div class="chips" style="margin-bottom:8px">' + TITLES.filter(function (t) { return t === '全部' || present[t]; }).map(function (t) {
      var n = t === '全部' ? D.list.length : D.list.filter(function (r) { return r.title === t; }).length;
      return '<button type="button" class="chip" data-act="filter" data-v="' + esc(t) + '" aria-pressed="' + (filter === t) + '">' + esc(t) + ' ' + n + '</button>';
    }).join('') + '</div>';
    var rows = D.list.filter(function (r) { return filter === '全部' || r.title === filter; });
    if (!rows.length) h += '<p class="empty">這個月沒有帶到學員。</p>';
    else {
      h += '<div class="scroll"><table><thead><tr><th>日期</th><th>班別</th><th>學員</th><th>評量</th><th class="n">病人</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var st = r.title === 'PGY' ? ED.status(r.status, r.status === '由他人評' ? r.by : '') + (r.outside ? ' <span class="pill">班表外</span>' : '') : '<span class="muted small">—</span>';
        h += '<tr><td style="white-space:nowrap">' + esc(ED.md(r.date)) + '（' + esc(r.wd) + '）</td><td><code>' + esc(r.code) + '</code></td><td style="white-space:nowrap">' + esc(r.tr) + ' ' + ED.badge(r.grade || r.title) + '</td><td>' + st + '</td><td class="n">' + (r.patients === null || r.patients === undefined || r.patients === '' ? '' : esc(r.patients)) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    // 我給的回饋
    h += '<h3>我給的回饋</h3>';
    if (!D.given.length) h += '<p class="empty">這個月還沒有送出評量。</p>';
    D.given.forEach(function (g) {
      h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(g.date)) + ' ' + esc(g.code) + '　' + esc(g.pgy) + '</b>' + ED.status(g.status === '已評' && g.late ? '逾期' : g.status) + (g.patients !== null && g.patients !== '' && g.patients !== undefined ? '<span>病人 ' + esc(g.patients) + '</span>' : '') + '</div>';
      if (g.items.length) h += '<p class="small" style="margin:8px 0 0">' + g.items.map(function (it) { return esc(it.title) + ' <b>' + it.score + '</b>'; }).join('・') + '</p>';
      if (g.good || g.better) h += '<div class="fb-tx">' + (g.good ? '<p><span>做得好</span>' + esc(g.good) + '</p>' : '') + (g.better ? '<p><span>下次可以更好</span>' + esc(g.better) + '</p>' : '') + '</div>';
      if (g.flag || g.pdNote) h += '<p class="small" style="margin:8px 0 0">🔒 ' + (g.flag ? '<b>需要關注</b> ' : '') + esc(g.pdNote) + '</p>';
      h += '</article>';
    });
    // 這支手機
    h += '<h3>這支手機</h3><div class="card small">';
    if (dev && dev.name === D.me.name) h += '<p style="margin:0">已記住你，送出評量不用輸入 PIN。</p><button type="button" class="ev-link" data-act="unbind">取消記住</button>';
    else if (D.cfg.allowRemember) h += '<p style="margin:0 0 8px">記住之後，掃 PGY 的 QR code 會自動選你的名字，送出不用 PIN。公用電腦請不要按。</p><button type="button" class="btn" data-act="bind">記住這支手機是我的</button>';
    h += '<hr style="border:0;border-top:1px solid var(--rule);margin:12px 0">' + (mine && mine.t === H.t ? '首頁會直接帶你回到這頁。<button type="button" class="ev-link" data-act="forget">不要記住這頁</button>' :
      '<button type="button" class="btn ghost" data-act="remember">從首頁直接進來這頁</button>') + '<p class="muted" style="margin:8px 0 0">個人連結請勿轉傳。</p></div></main>';
    root.innerHTML = h;
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null; if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'filter') { filter = t.getAttribute('data-v'); draw(); }
    else if (act === 'bind') {
      t.disabled = true;
      ED.call('bind', { t: H.t }).then(function (r) { ED.store('dev', { name: r.name, token: r.device }); ED.store('mine', { kind: 'att', t: H.t, name: r.name }); draw(); ED.toast('已記住這支手機'); },
        function (er) { t.disabled = false; ED.toast(er.message); });
    } else if (act === 'unbind') {
      var d = ED.store('dev');
      ED.call('unbind', { device: d ? d.token : '' }).then(function () { ED.store('dev', null); draw(); ED.toast('已取消'); }, function (er) { ED.toast(er.message); });
    } else if (act === 'remember') { ED.store('mine', { kind: 'att', t: H.t, name: D.me.name }); draw(); ED.toast('已記住'); }
    else if (act === 'forget') { ED.store('mine', null); draw(); }
  });
  root.addEventListener('change', function (e) { if (e.target.getAttribute('data-act') === 'month') { month = e.target.value; start(); } });
  start();
})();
