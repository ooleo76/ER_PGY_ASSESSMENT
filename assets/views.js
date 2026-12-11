/* Views — 主治畫面（自己的班表與帶教）、學員畫面（PGY 的 QR、回饋、判讀）；首頁登入後與個人連結頁共用 */
var Views = (function () {
  'use strict';
  var esc = ED.esc;
  function evalUrl(D, r) { return (D.base || ED.base()) + 'e/#q=' + encodeURIComponent(r.q) + '&d=' + r.date + '&c=' + encodeURIComponent(r.code) + '&v=att'; }

  /* ---------- 主治 ---------- */
  function att(D, opts) {
    opts = opts || {};
    var S = D.summary, h = '';
    var rate = S.expected ? Math.round(S.done / S.expected * 100) : 0;
    h += '<div class="sum"><div class="hl"><b>' + S.done + '<small style="font-size:15px">/' + S.expected + '</small></b><span>PGY 評量完成' + (S.expected ? '（' + rate + '%）' : '') + '</span></div>' +
      '<div><b>' + S.patients + '</b><span>PGY 看的病人數</span></div><div' + (S.missing ? ' class="bad"' : '') + '><b>' + S.missing + '</b><span>未評（已過期限）</span></div>' +
      '<div><b>' + S.pending + '</b><span>待評</span></div>' + (S.late ? '<div><b>' + S.late + '</b><span>逾期送出</span></div>' : '') + (S.low ? '<div><b>' + S.low + '</b><span>互動太少</span></div>' : '') + '</div>';
    h += '<p class="small muted">「已評」＝下班後 ' + D.cfg.deadline + ' 小時內送出。PGY 沒跟到你、或同一班已由別的主治評過，不列入應評。</p>';
    if (D.todo.length) {
      h += '<h3>需要評的 PGY</h3><div class="list">' + D.todo.map(function (r) {
        return '<div class="li"><div class="t">' + esc(ED.md(r.date)) + '（' + esc(r.wd) + '）' + esc(r.code) + '　' + esc(r.tr) + ' ' + ED.badge(r.label) + '</div>' +
          '<div class="m">' + ED.status(r.status) + (r.status === '待評' && r.due ? ' 期限 ' + esc(r.due.slice(5).replace('-', '/')) : '') + '</div>' +
          '<div class="act"><a class="btn" href="' + esc(evalUrl(D, r)) + '">評量</a></div></div>';
      }).join('') + '</div>';
    }
    // 整月班表
    var withT = D.sched.filter(function (s) { return s.pgy.length || s.others.length; }).length, clin = D.sched.filter(function (s) { return s.clinical; }).length;
    h += '<h3>我的班表（' + esc(ED.monthLabel(D.month)) + '）</h3><p class="small muted">' + clin + ' 個臨床班，其中 ' + withT + ' 班有帶學員。點 PGY 的名字可以評量或修改。</p>';
    if (!D.sched.length) h += '<p class="empty">這個月的班表上沒有你的班。</p>';
    else {
      h += '<div class="sched">' + D.sched.map(function (s) {
        var people = s.pgy.map(function (r) {
          var inner = esc(r.tr) + ' <small>' + esc(r.label) + '</small> ' + ED.status(r.status, r.status === '由他人評' ? r.by : '') + (r.patients !== null && r.patients !== undefined && r.patients !== '' ? ' <small class="muted">病人 ' + esc(r.patients) + '</small>' : '');
          return r.q && r.status !== '未開始' && r.status !== '由他人評' ? '<a class="pp" href="' + esc(evalUrl(D, r)) + '">' + inner + '</a>' : '<span class="pp">' + inner + '</span>';
        }).concat(s.others.map(function (o) { return '<span class="pp oth">' + esc(o.tr) + ' <small>' + esc(o.label) + '</small></span>'; }));
        return '<div class="sd' + (s.clinical ? '' : ' dim') + (people.length ? '' : ' none') + (s.date === D.today ? ' today' : '') + '"><div class="sd-d">' + esc(ED.md(s.date)) + '<span>（' + esc(s.wd) + '）</span></div>' +
          '<div class="sd-c"><code>' + esc(s.code) + '</code>' + (s.clinical ? '<span class="muted small">' + esc(s.period) + '</span>' : '') + (s.outside ? ' <span class="pill">班表外</span>' : '') + '</div>' +
          '<div class="sd-p">' + (people.length ? people.join('') : '<span class="muted small">' + (s.clinical ? '沒有學員' : '') + '</span>') + '</div></div>';
      }).join('') + '</div>';
    }
    // 我給的回饋
    h += '<h3>我給的回饋</h3>';
    if (!D.given.length) h += '<p class="empty">這個月還沒有送出評量。</p>';
    D.given.forEach(function (g) {
      h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(g.date)) + ' ' + esc(g.code) + '　' + esc(g.pgy) + '</b>' + ED.status(g.status === '已評' && g.late ? '逾期' : g.status) +
        (g.patients !== null && g.patients !== '' && g.patients !== undefined ? '<span>病人 ' + esc(g.patients) + '</span>' : '') + '</div>';
      if (g.items.length) h += '<p class="small" style="margin:8px 0 0">' + g.items.map(function (it) { return esc(it.title) + ' <b>' + it.score + '</b>'; }).join('・') + '</p>';
      if (g.good || g.better) h += '<div class="fb-tx">' + (g.good ? '<p><span>做得好</span>' + esc(g.good) + '</p>' : '') + (g.better ? '<p><span>下次可以更好</span>' + esc(g.better) + '</p>' : '') + '</div>';
      if (g.flag || g.pdNote) h += '<p class="small" style="margin:8px 0 0">🔒 ' + (g.flag ? '<b>需要關注</b> ' : '') + esc(g.pdNote) + '</p>';
      h += '</article>';
    });
    if (opts.selfLink) h += '<a class="btn big-link" href="' + esc((D.base || ED.base()) + 'e/#self=1') + '">直接評量（自己選這個月的 PGY）</a>';
    return h;
  }

  /* ---------- 學員 ---------- */
  function shiftLine(D, s) {
    var who = s.atts.length ? s.atts.map(esc).join('、') : '<span class="warn">班表上找不到同代號主治</span>';
    var st = '';
    if (D.me.title === 'PGY') {
      var ev = (s.evals || [])[0];
      if (ev) st = ED.status(ev.status === '已評' ? '已評' : ev.status, ev.status === '已評' ? ev.att : '');
      else if (s.date <= D.today) st = '<span class="pill">沒有評量</span>';
    }
    return '<div class="li"><div class="t">' + esc(ED.md(s.date)) + '（' + esc(s.wd) + '）<code style="margin-left:6px">' + esc(s.code) + '</code> <span class="small muted">' + esc(s.period) + '</span></div>' +
      '<div class="m">主治：' + who + '</div><div class="act">' + st + '</div></div>';
  }
  function me(D) {
    var h = '', isPgy = D.me.title === 'PGY';
    if (isPgy) {
      h += '<section class="qrcard"><b style="font-size:17px">給當班主治掃描</b><div class="qrbox" data-act="full">' + ED.qrSvg(D.qrUrl) + '</div><p>下班前打開這頁，請主治用手機相機掃描。</p>' +
        '<button type="button" class="btn ghost" data-act="full">放大 QR code</button></section>';
      var past = D.shifts.filter(function (s) { return s.date <= D.today; });
      var none = past.filter(function (s) { return !(s.evals || []).length; }).length;
      h += '<div class="sum"><div class="hl"><b>' + D.evals.length + '</b><span>份回饋</span></div><div><b>' + past.length + '</b><span>已上的班</span></div><div><b>' + none + '</b><span>班沒有評量</span></div>' +
        (D.lowInteraction.length ? '<div><b>' + D.lowInteraction.length + '</b><span>互動太少</span></div>' : '') + '</div>';
      var A = D.analysis;
      if (A) {
        h += '<h3>這個月的判讀</h3><div class="card an">' + A.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
        if (A.need.length) h += '<p class="an-h need">需要加強</p><ul>' + A.need.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
        if (A.good.length) h += '<p class="an-h good">表現不錯</p><ul>' + A.good.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
        if (A.ok.length) h += '<p class="an-h">符合預期</p><p class="small">' + A.ok.map(esc).join('、') + '</p>';
        if (A.thin.length) h += '<p class="an-h">還需要觀察（不到 2 筆）</p><p class="small">' + A.thin.map(esc).join('、') + '</p>';
        if (A.notYet.length) h += '<p class="an-h">這個月還沒評到</p><p class="small">' + A.notYet.map(esc).join('、') + '</p>';
        h += '<p class="small muted" style="margin-top:10px">每題至少 2 筆才下結論；判讀只用於回饋，不用來判定是否通過。</p></div>';
      }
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
    } else {
      var atts = {}; D.shifts.forEach(function (s) { s.atts.forEach(function (a) { atts[a] = (atts[a] || 0) + 1; }); });
      var top = Object.keys(atts).sort(function (x, y) { return atts[y] - atts[x]; });
      h += '<div class="sum"><div class="hl"><b>' + D.shifts.length + '</b><span>個臨床班</span></div><div><b>' + top.length + '</b><span>位主治</span></div></div>';
      if (top.length) h += '<p class="small muted">最常同班：' + top.slice(0, 3).map(function (n) { return esc(n) + '（' + atts[n] + ' 班）'; }).join('、') + '</p>';
    }
    h += '<h3>我的班與主治</h3>' + (D.shifts.length ? '<div class="list">' + D.shifts.map(function (s) { return shiftLine(D, s); }).join('') + '</div>' : '<p class="empty">這個月沒有班。</p>');
    return h;
  }
  // QR 放大（me 頁、首頁共用）
  function bindQr(root, D) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act=full]') : null; if (!t || !D() || !D().qrUrl) return;
      var el = document.createElement('div'); el.className = 'qrfull'; el.setAttribute('role', 'dialog');
      el.innerHTML = '<div style="width:100%"><div class="qrbox">' + ED.qrSvg(D().qrUrl) + '</div><p>' + esc(D().me.name) + '</p><p style="font-size:14px;font-weight:400;color:#6B807A">點一下關閉</p></div>';
      el.onclick = function () { el.remove(); }; document.body.appendChild(el);
    });
  }
  return { att: att, me: me, bindQr: bindQr };
})();
