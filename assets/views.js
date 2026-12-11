/* Views — 主治畫面（自己的班表與帶教）、學員畫面（PGY 的 QR、回饋、判讀、看診量）；首頁登入後與個人連結頁共用 */
var Views = (function () {
  'use strict';
  var esc = ED.esc;
  function evalUrl(D, r) { return (D.base || ED.base()) + 'e/#q=' + encodeURIComponent(r.q) + '&d=' + r.date + '&c=' + encodeURIComponent(r.code) + '&v=att'; }
  function has(v) { return v !== null && v !== undefined && v !== ''; }
  // 日期＋班別放一起：「12/16（三） e'2」
  function dateCode(date, wd, code, extra) {
    return '<span class="dc-d">' + esc(ED.md(date)) + '<small>（' + esc(wd) + '）</small></span><code>' + esc(code) + '</code>' + (extra || '');
  }
  function fillBox(f) {
    return '<span class="fill"><input type="number" inputmode="numeric" min="0" max="99" data-fill="' + esc(f.id) + '" aria-label="' + esc(ED.md(f.date) + ' ' + f.pgy + ' 的病人數') + '" placeholder="人數">' +
      '<button type="button" class="btn sm" data-act="fillsave" data-v="' + esc(f.id) + '">儲存</button></span>';
  }

  /* ---------- 主治 ---------- */
  function att(D, opts) {
    opts = opts || {};
    var S = D.summary, h = '', canFill = !!opts.canFill;
    var rate = S.expected ? Math.round(S.done / S.expected * 100) : 0;
    h += '<div class="sum"><div class="hl"><b>' + S.done + '<small style="font-size:15px">/' + S.expected + '</small></b><span>PGY 評量完成' + (S.expected ? '（' + rate + '%）' : '') + '</span></div>' +
      '<div><b>' + S.patients + '</b><span>PGY 看的病人數</span></div><div' + (S.missing ? ' class="bad"' : '') + '><b>' + S.missing + '</b><span>未評（已過期限）</span></div>' +
      '<div><b>' + S.pending + '</b><span>待評</span></div>' + ((D.fill || []).length ? '<div class="bad"><b>' + D.fill.length + '</b><span>病人數待補</span></div>' : '') +
      (S.late ? '<div><b>' + S.late + '</b><span>逾期送出</span></div>' : '') + (S.low ? '<div><b>' + S.low + '</b><span>互動太少</span></div>' : '') + '</div>';
    h += '<p class="small muted">「已評」＝下班後 ' + D.cfg.deadline + ' 小時內送出。PGY 沒跟到你、或同一班已由別的主治評過，不列入應評。</p>';
    if (D.todo.length) {
      h += '<h3>需要評的 PGY</h3><div class="list">' + D.todo.map(function (r) {
        return '<div class="li"><div class="t">' + dateCode(r.date, r.wd, r.code) + '　' + esc(r.tr) + '<small class="muted">（' + esc(r.label) + '）</small></div>' +
          '<div class="m">' + ED.status(r.status) + (r.status === '待評' && r.due ? ' 期限 ' + esc(r.due.slice(5).replace('-', '/')) : '') + '</div>' +
          '<div class="act"><a class="btn" href="' + esc(evalUrl(D, r)) + '">評量</a></div></div>';
      }).join('') + '</div>';
    }
    if ((D.fill || []).length) {
      h += '<h3>病人數待補</h3><p class="small muted">送出時勾了「之後再補」的班。補病人數沒有時間限制。</p><div class="list">' + D.fill.map(function (f) {
        return '<div class="li"><div class="t">' + dateCode(f.date, f.wd, f.code) + '　' + esc(f.pgy) + '</div><div class="act">' +
          (canFill ? fillBox(f) : '<span class="small muted">登入後可以補</span>') + '</div></div>';
      }).join('') + '</div>';
    }
    // 整月班表：日期旁邊是班別；學員一個名字一列
    var withT = D.sched.filter(function (s) { return s.pgy.length || s.others.length; }).length, clin = D.sched.filter(function (s) { return s.clinical; }).length;
    h += '<h3>我的班表（' + esc(ED.monthLabel(D.month)) + '）</h3><p class="small muted">' + clin + ' 個臨床班，其中 ' + withT + ' 班有帶學員。點 PGY 的名字可以評量或修改。</p>';
    if (!D.sched.length) h += '<p class="empty">這個月的班表上沒有你的班。</p>';
    else {
      h += '<div class="sched">' + D.sched.map(function (s) {
        var people = s.pgy.map(function (r) {
          var pat = r.status === '已評' || r.status === '逾期' ? (has(r.patients) ? '<small class="muted">病人 ' + esc(r.patients) + '</small>' : '<span class="pill warnp">病人數待補</span>') : '';
          var inner = '<span class="pn">' + esc(r.tr) + '<small>（' + esc(r.label) + '）</small></span>' + ED.status(r.status, r.status === '由他人評' ? r.by : '') + pat;
          return r.q && r.status !== '未開始' && r.status !== '由他人評' ? '<a class="pp" href="' + esc(evalUrl(D, r)) + '">' + inner + '</a>' : '<span class="pp">' + inner + '</span>';
        }).concat(s.others.map(function (o) { return '<span class="pp oth"><span class="pn">' + esc(o.tr) + '<small>（' + esc(o.label) + '）</small></span></span>'; }));
        return '<div class="sd' + (s.clinical ? '' : ' dim') + (people.length ? '' : ' none') + (s.date === D.today ? ' today' : '') + '">' +
          '<div class="sd-d">' + dateCode(s.date, s.wd, s.code, (s.clinical ? '<span class="muted small">' + esc(s.period) + '</span>' : '<span class="muted small">非臨床</span>') + (s.outside ? ' <span class="pill">班表外</span>' : '')) + '</div>' +
          '<div class="sd-p">' + (people.length ? people.join('') : '<span class="muted small">' + (s.clinical ? '沒有學員' : '') + '</span>') + '</div></div>';
      }).join('') + '</div>';
    }
    // 我給的回饋
    h += '<h3>我給的回饋</h3>';
    if (!D.given.length) h += '<p class="empty">這個月還沒有送出評量。</p>';
    D.given.forEach(function (g) {
      h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(g.date)) + ' ' + esc(g.code) + '　' + esc(g.pgy) + '</b>' + ED.status(g.status === '已評' && g.late ? '逾期' : g.status) +
        (has(g.patients) ? '<span>病人 ' + esc(g.patients) + '</span>' : g.status === '已評' ? '<span class="pill warnp">病人數待補</span>' : '') + '</div>';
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
    var who = s.atts.length ? s.atts.map(function (a) { return '<span class="pn">' + esc(a) + '</span>'; }).join('') : '<span class="warn">班表上找不到同代號主治</span>';
    var st = '';
    if (D.me.title === 'PGY') {
      var ev = (s.evals || [])[0];
      if (ev) st = ED.status(ev.status === '已評' ? '已評' : ev.status, ev.status === '已評' ? ev.att : '');
      else if (s.date <= D.today) st = '<span class="pill">沒有評量</span>';
    }
    return '<div class="sd' + (s.date === D.today ? ' today' : '') + '"><div class="sd-d">' + dateCode(s.date, s.wd, s.code, '<span class="muted small">' + esc(s.period) + '</span>') + '</div>' +
      '<div class="sd-p">' + who + (st ? '<div class="sd-st">' + st + '</div>' : '') + '</div></div>';
  }
  // 看診量：每班病人數與 PPH（目標可在管理頁「設定」改）
  function load(L) {
    if (!L || !L.shifts.length) return '';
    var h = '<h3>看診量</h3><div class="sum"><div class="hl"><b>' + (L.avg === null ? '—' : L.avg) + '</b><span>平均每班病人數</span></div>' +
      '<div' + (L.target && L.pph !== null && L.pph < L.target ? ' class="bad"' : '') + '><b>' + (L.pph === null ? '—' : L.pph) + '</b><span>PPH（每小時）</span></div>' +
      (L.target ? '<div><b>' + L.target + '</b><span>目標 PPH</span></div>' : '') + (L.missing ? '<div><b>' + L.missing + '</b><span>班病人數待補</span></div>' : '') + '</div>';
    h += '<p class="small muted">PPH＝當班病人數 ÷ ' + L.hours + ' 小時' + (L.target ? '；目標 ' + L.target + '，相當於每班約 ' + Math.round(L.target * L.hours * 10) / 10 + ' 位病人' : '') + '。</p>';
    var max = Math.max.apply(null, L.shifts.map(function (x) { return x.patients || 0; }).concat([L.target ? L.target * L.hours : 0, 1]));
    h += '<div class="load">' + L.shifts.map(function (x) {
      var w = has(x.patients) ? Math.max(2, Math.round(x.patients / max * 100)) : 0, below = L.target && has(x.pph) && x.pph < L.target;
      return '<div class="ld"><span class="ld-d">' + esc(ED.md(x.date)) + ' <code>' + esc(x.code) + '</code></span><span class="ld-bar">' +
        (has(x.patients) ? '<i style="width:' + w + '%"></i>' : '') + (L.target ? '<b style="left:' + Math.round(L.target * L.hours / max * 100) + '%" title="目標"></b>' : '') + '</span>' +
        '<span class="ld-n' + (below ? ' below' : '') + '">' + (has(x.patients) ? x.patients + ' 人・' + x.pph : '<span class="pill warnp">待補</span>') + '</span></div>';
    }).join('') + '</div>';
    return h;
  }
  function me(D, opts) {
    opts = opts || {};
    var h = '', isPgy = D.me.title === 'PGY';
    if (isPgy) {
      if (!opts.noQr) h += '<section class="qrcard"><b style="font-size:17px">給當班主治掃描</b><div class="qrbox" data-act="full">' + ED.qrSvg(D.qrUrl) + '</div><p>下班前打開這頁，請主治用手機相機掃描。</p>' +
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
      h += load(D.load);
      h += '<h3>主治給我的回饋</h3>';
      if (!D.evals.length) h += '<p class="empty">這個月還沒有回饋。</p>';
      D.evals.forEach(function (e) {
        h += '<article class="fb"><div class="fb-h"><b>' + esc(ED.md(e.date)) + ' ' + esc(e.code) + '</b><span>' + esc(e.att) + '</span>' + (has(e.patients) ? '<span>看了 ' + esc(e.patients) + ' 位病人</span>' : '') + '</div>';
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
    h += '<h3>我的班與主治</h3>' + (D.shifts.length ? '<div class="sched">' + D.shifts.map(function (s) { return shiftLine(D, s); }).join('') + '</div>' : '<p class="empty">這個月沒有班。</p>');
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
  // 補病人數（主治首頁、主治個人頁；要登入）
  function bindFill(root, done) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act=fillsave]') : null; if (!t) return;
      var id = t.getAttribute('data-v'), inp = root.querySelector('[data-fill="' + id + '"]'), v = inp ? String(inp.value).trim() : '';
      if (!/^\d{1,2}$/.test(v)) { ED.toast('請填 0–99 的病人數'); if (inp) inp.focus(); return; }
      t.disabled = true;
      ED.call('setPatients', { id: id, patients: v }).then(function () { ED.toast('已補上病人數'); done(); }, function (er) { t.disabled = false; ED.toast(er.message); });
    });
  }
  return { att: att, me: me, bindQr: bindQr, bindFill: bindFill, dateCode: dateCode };
})();
