/* 模考成绩：录入、趋势、模块达标、诊断建议 */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var EV = { sel: null }; // 当前查看的套次 id

  function avg(s) { var t = 0, n = 0; PG.MODULES.forEach(function (m) { if (typeof s[m.k] === 'number') { t += s[m.k]; n++; } }); return n ? t / n : 0; }
  function targets() { return PG.store.state.targets || PG.TARGETS; }
  function statusOf(v, t) { return v >= t - 1e-9 ? 'reach' : (v >= t * 0.85 - 1e-9 ? 'near' : 'low'); }
  function statusText(st) { return { reach: '达标', near: '接近目标', low: '待提升' }[st]; }
  function f1(v) { return (v * 100).toFixed(1).replace(/\.0$/, '') + '%'; }

  PG.views = PG.views || {};
  PG.views.exam = {
    render: function (el) {
      var st = PG.store.state, exams = st.exams || [], T = targets();
      var latest = exams[exams.length - 1];
      if (!EV.sel || !exams.some(function (e) { return e.id === EV.sel; })) EV.sel = latest ? latest.id : null;
      var cur = exams.filter(function (e) { return e.id === EV.sel; })[0] || latest;
      var avgList = exams.map(function (e) { return avg(e.s); });
      var targetAvg = PG.MODULES.reduce(function (s, m) { return s + (T[m.k] || 0); }, 0) / PG.MODULES.length;
      var latestAvg = latest ? avg(latest.s) : 0;
      var prev = exams.length > 1 ? exams[exams.length - 2] : null;
      var delta = prev ? avg(latest.s) - avg(prev.s) : null;
      var reachN = cur ? PG.MODULES.filter(function (m) { return statusOf(cur.s[m.k], T[m.k]) === 'reach'; }).length : 0;

      var h = '<div class="view examview">' +
        '<header class="view-head"><div><h1 class="view-title">模考成绩</h1><p class="view-sub">每做一套记一行：自动算平均分、画趋势线、对照目标线标颜色，并按差距给出下一步动作。建议每两周一套，先把模块练熟。</p></div>' +
        '<div class="head-actions"><button class="btn ghost" id="ex-targets">' + PG.icon('target') + '调整目标线</button><button class="btn primary" id="ex-add">' + PG.icon('plus') + '录入一套成绩</button></div></header>' +

        '<section class="ex-summary">' +
        '<div class="ex-sum-card main"><div class="esc-label">最新一套平均正确率</div><div class="esc-val">' + (latest ? f1(latestAvg) : '—') + '</div><div class="esc-sub">' + (latest ? esc(latest.name) + ' · ' + esc(latest.date) : '还没有记录') + '</div></div>' +
        '<div class="ex-sum-card"><div class="esc-label">较上一套</div><div class="esc-val ' + (delta == null ? '' : (delta >= 0 ? 'up' : 'down')) + '">' + (delta == null ? '—' : ((delta >= 0 ? '+' : '') + (delta * 100).toFixed(1) + ' 个百分点')) + '</div><div class="esc-sub">' + (prev ? '上一套 ' + f1(avg(prev.s)) : '再录一套就能看到变化') + '</div></div>' +
        '<div class="ex-sum-card"><div class="esc-label">当前查看这套达标模块</div><div class="esc-val">' + reachN + ' <small>/ ' + PG.MODULES.length + '</small></div><div class="esc-sub">平均目标线 ' + f1(targetAvg) + '</div></div>' +
        '<div class="ex-sum-card"><div class="esc-label">已记录模考</div><div class="esc-val">' + exams.length + ' <small>套</small></div><div class="esc-sub">建议频率：每两周 1 套</div></div>' +
        '</section>' +

        '<div class="ex-grid">' +
        '<section class="card ex-trend-card"><div class="card-head"><div><h2 class="card-title">平均正确率趋势</h2><p class="card-sub">虚线为六模块目标线的平均值（' + f1(targetAvg) + '）</p></div></div>' +
        (exams.length ? trendSvg(exams, avgList, targetAvg) : '<div class="empty-box small"><p>录入第一套成绩后，这里会出现折线图。</p></div>') +
        '</section>' +

        '<section class="card ex-diag-card"><div class="card-head"><div><h2 class="card-title">模块诊断</h2><p class="card-sub">' + (cur ? esc(cur.name) + ' · ' + esc(cur.date) : '') + '</p></div>' +
        (exams.length > 1 ? '<select id="ex-sel">' + exams.map(function (e) { return '<option value="' + esc(e.id) + '"' + (cur && e.id === cur.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + '</select>' : '') +
        '</div>' +
        (cur ? moduleBars(cur, T) + diagHtml(cur, T) : '') +
        '</section>' +
        '</div>' +

        '<section class="card ex-table-card"><div class="card-head"><div><h2 class="card-title">成绩记录</h2><p class="card-sub">绿色 = 达到目标线，黄色 = 达到目标线的 85%，红色 = 低于 85%</p></div></div>' +
        (exams.length ? examTable(exams, T) : '<div class="empty-box small"><p>还没有成绩记录。</p></div>') +
        '</section></div>';

      el.innerHTML = h;

      U.$('#ex-add', el).addEventListener('click', function () { openExamModal(el); });
      U.$('#ex-targets', el).addEventListener('click', function () { openTargetsModal(el); });
      var sel = U.$('#ex-sel', el);
      if (sel) sel.addEventListener('change', function () { EV.sel = sel.value; PG.views.exam.render(el); });
      U.on(el, 'click', '[data-del-exam]', function (e, t) {
        var id = t.getAttribute('data-del-exam');
        PG.confirm('删除这条模考记录？', { okText: '删除', danger: true, title: '删除成绩' }).then(function (ok) {
          if (!ok) return;
          st.exams = st.exams.filter(function (x) { return x.id !== id; });
          PG.store.save(); EV.sel = null; PG.views.exam.render(el); PG.toast('已删除', 'ok');
        });
      });
      U.on(el, 'click', '.ex-row', function (e, t) {
        EV.sel = t.getAttribute('data-id'); PG.views.exam.render(el);
      });
    }
  };

  /* ---------- 趋势图 ---------- */
  function trendSvg(exams, avgs, targetAvg) {
    var W = 760, H = 260, L = 46, R = 22, Tp = 22, B = 44;
    var iw = W - L - R, ih = H - Tp - B;
    function y(v) { return Tp + ih * (1 - U.clamp(v, 0, 1)); }
    var n = exams.length;
    function x(i) { return n === 1 ? L + iw / 2 : L + (iw * i) / (n - 1); }
    var s = '<svg class="trend-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="平均正确率趋势图">';
    s += '<defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c1452b" stop-opacity=".26"/><stop offset="100%" stop-color="#c1452b" stop-opacity="0"/></linearGradient></defs>';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (g) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="#e6dcc8" stroke-width="1"/>';
      s += '<text x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end" class="ax">' + Math.round(g * 100) + '%</text>';
    });
    // 目标线
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(targetAvg) + '" y2="' + y(targetAvg) + '" stroke="#2f6b5e" stroke-width="1.6" stroke-dasharray="6 5"/>';
    s += '<text x="' + (W - R) + '" y="' + (y(targetAvg) - 6) + '" text-anchor="end" class="ax target">目标线 ' + Math.round(targetAvg * 100) + '%</text>';
    // 50% 起点参考
    if (n >= 1) {
      var pts = avgs.map(function (v, i) { return [x(i), y(v)]; });
      if (n > 1) {
        var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
        s += '<path d="' + line + ' L ' + pts[n - 1][0].toFixed(1) + ' ' + y(0) + ' L ' + pts[0][0].toFixed(1) + ' ' + y(0) + ' Z" fill="url(#tg)"/>';
        s += '<path d="' + line + '" fill="none" stroke="#c1452b" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
      }
      pts.forEach(function (p, i) {
        s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="5.5" fill="#fffdf8" stroke="#c1452b" stroke-width="2.8"/>';
        s += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 12).toFixed(1) + '" text-anchor="middle" class="val">' + (avgs[i] * 100).toFixed(1) + '%</text>';
        var nm = exams[i].name.length > 7 ? exams[i].name.slice(0, 7) + '…' : exams[i].name;
        s += '<text x="' + p[0].toFixed(1) + '" y="' + (H - 22) + '" text-anchor="middle" class="nm">' + esc(nm) + '</text>';
        s += '<text x="' + p[0].toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" class="dt">' + esc(exams[i].date.slice(5)) + '</text>';
      });
    }
    s += '</svg>';
    return s + '<div class="trend-foot"><span>共 ' + n + ' 套 · 平均 ' + (avgs.reduce(function (a, b) { return a + b; }, 0) / n * 100).toFixed(1) + '%</span><span>最高 ' + (Math.max.apply(null, avgs) * 100).toFixed(1) + '% · 最低 ' + (Math.min.apply(null, avgs) * 100).toFixed(1) + '%</span></div>';
  }

  /* ---------- 模块条 ---------- */
  function moduleBars(exam, T) {
    var h = '<div class="mod-bars">';
    PG.MODULES.forEach(function (m) {
      var v = exam.s[m.k] || 0, t = T[m.k] || 0, stt = statusOf(v, t), gap = t - v;
      var w = Math.round(U.clamp(v, 0, 1) * 100);
      h += '<div class="mb-row ' + stt + '">' +
        '<div class="mb-name">' + esc(m.name) + '</div>' +
        '<div class="mb-track"><i class="mb-fill" style="width:' + w + '%"></i><span class="mb-target" style="left:' + Math.round(t * 100) + '%" title="目标线 ' + Math.round(t * 100) + '%"></span></div>' +
        '<div class="mb-val"><b>' + f1(v) + '</b><span>目标 ' + f1(t) + '</span></div>' +
        '<div class="mb-gap">' + (gap > 0 ? '差 ' + (gap * 100).toFixed(1) + '%' : '已达标') + '</div>' +
        '</div>';
    });
    return h + '</div>';
  }

  function diagHtml(exam, T) {
    var gaps = PG.MODULES.map(function (m) { return { m: m, gap: (T[m.k] || 0) - (exam.s[m.k] || 0), v: exam.s[m.k] || 0, t: T[m.k] || 0 }; });
    var todo = gaps.filter(function (g) { return g.gap > 0; }).sort(function (a, b) { return b.gap - a.gap; });
    var h = '<div class="diag-box"><div class="diag-title">下一步动作</div>';
    if (!todo.length) {
      h += '<p class="diag-all">六科全部达标！把目标线往上调 5%，重点练限时和综合题，保持手感。</p>';
    } else {
      todo.slice(0, 3).forEach(function (g, i) {
        h += '<div class="diag-item"><span class="diag-no">' + (i + 1) + '</span><div><div class="diag-head"><b>' + esc(g.m.name) + '</b><span class="diag-gap">' + f1(g.v) + ' → 目标 ' + f1(g.t) + '（差 ' + (g.gap * 100).toFixed(1) + '%）</span></div><p>' + esc(g.m.tip) + '</p></div></div>';
      });
    }
    h += '</div>';
    return h;
  }

  /* ---------- 成绩表 ---------- */
  function examTable(exams, T) {
    var h = '<div class="ex-table-wrap"><table class="ex-table"><thead><tr><th>#</th><th>日期</th><th>试卷</th>' +
      PG.MODULES.map(function (m) { return '<th>' + esc(m.name) + '</th>'; }).join('') + '<th>平均</th><th></th></tr></thead><tbody>';
    exams.forEach(function (e, i) {
      var a = avg(e.s);
      h += '<tr class="ex-row' + (e.id === EV.sel ? ' sel' : '') + '" data-id="' + esc(e.id) + '">' +
        '<td>' + (i + 1) + '</td><td class="nowrap">' + esc(e.date) + '</td><td class="ex-name">' + esc(e.name) + '</td>' +
        PG.MODULES.map(function (m) {
          var v = e.s[m.k], stt = statusOf(v, T[m.k]);
          return '<td class="cell ' + stt + '" title="' + esc(m.name) + '：' + f1(v) + '，目标 ' + f1(T[m.k]) + '">' + f1(v) + '</td>';
        }).join('') +
        '<td class="avg-cell">' + f1(a) + '</td>' +
        '<td><button class="icon-btn sm" data-del-exam="' + esc(e.id) + '" title="删除">' + PG.icon('trash') + '</button></td></tr>';
    });
    h += '</tbody></table></div>';
    // 目标行说明
    h += '<div class="target-legend">目标线：' + PG.MODULES.map(function (m) { return esc(m.name) + ' ' + Math.round(T[m.k] * 100) + '%'; }).join('　·　') + '</div>';
    return h;
  }

  /* ---------- 录入成绩弹窗 ---------- */
  function openExamModal(el) {
    var st = PG.store.state;
    var html = '<div class="m-head"><h3>录入一套模考成绩</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<div class="form-row two"><div><label>日期</label><input id="em-date" type="date" value="' + U.ymd() + '"></div>' +
      '<div><label>试卷名称 <i>*</i></label><input id="em-name" type="text" maxlength="24" placeholder="例如：第二套 · 2024 四川省考真题"></div></div>' +
      '<div class="em-grid">' + PG.MODULES.map(function (m) {
        return '<div class="em-cell"><label>' + esc(m.name) + '<span>目标 ' + Math.round((st.targets[m.k] || 0) * 100) + '%</span></label><div class="em-input"><input type="number" min="0" max="100" step="0.1" data-k="' + m.k + '" placeholder="0–100"><span>%</span></div></div>';
      }).join('') + '</div>' +
      '<div class="import-hint">填正确率的百分数：比如 63 表示 63%；资料分析 45% 就填 45。六个模块都填。</div>' +
      '<div class="form-row"><label>备注（可选）</label><input id="em-note" type="text" maxlength="60" placeholder="例如：时间不够，数量关系最后没来得及蒙"></div>' +
      '<div class="import-error" id="em-err" hidden></div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="em-save">保存并生成诊断</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      var first = root.querySelector('input[data-k]'); if (first) first.focus();
      U.$('#em-save', root).addEventListener('click', function () {
        var errEl = U.$('#em-err', root);
        var name = U.$('#em-name', root).value.trim();
        var date = U.$('#em-date', root).value || U.ymd();
        if (!name) { errEl.hidden = false; errEl.textContent = '给试卷起个名字，方便以后对比'; U.$('#em-name', root).focus(); return; }
        var s = {};
        var bad = null;
        root.querySelectorAll('input[data-k]').forEach(function (inp) {
          var k = inp.getAttribute('data-k'); var v = inp.value.trim();
          if (v === '' || isNaN(+v)) { if (!bad) bad = { k: k, el: inp }; return; }
          s[k] = U.clamp(+v, 0, 100) / 100;
        });
        if (bad) {
          var m = PG.MODULES.filter(function (x) { return x.k === bad.k; })[0];
          errEl.hidden = false; errEl.textContent = '「' + m.name + '」还没填正确率'; bad.el.focus(); return;
        }
        var ex = { id: U.uid('exam'), date: date, name: name, s: s, note: U.$('#em-note', root).value.trim() };
        st.exams.push(ex); PG.store.save();
        EV.sel = ex.id; api.close();
        PG.toast('已录入：' + name + '，平均 ' + f1(avg(s)), 'ok');
        if (location.hash.indexOf('#/exam') === 0) PG.views.exam.render(el); else location.hash = '#/exam';
      });
    } });
  }

  /* ---------- 调整目标线 ---------- */
  function openTargetsModal(el) {
    var st = PG.store.state, T = st.targets || PG.TARGETS;
    var html = '<div class="m-head"><h3>调整目标线</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<div class="em-grid">' + PG.MODULES.map(function (m) {
        return '<div class="em-cell"><label>' + esc(m.name) + '</label><div class="em-input"><input type="number" min="0" max="100" step="1" data-t="' + m.k + '" value="' + Math.round((T[m.k] || 0) * 100) + '"><span>%</span></div></div>';
      }).join('') + '</div>' +
      '<div class="import-hint">这是每套模考的“及格线”：达到变绿，达到 85% 变黄，更低变红。建议先按默认的 85 / 75 / 70 / 65 / 50 / 50 来。</div>' +
      '<div class="import-error" id="et-err" hidden></div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn ghost" id="et-reset">恢复默认</button><button class="btn primary" id="et-save">保存目标线</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      U.$('#et-reset', root).addEventListener('click', function () {
        root.querySelectorAll('input[data-t]').forEach(function (inp) { inp.value = Math.round(PG.TARGETS[inp.getAttribute('data-t')] * 100); });
      });
      U.$('#et-save', root).addEventListener('click', function () {
        var nt = {}, bad = false;
        root.querySelectorAll('input[data-t]').forEach(function (inp) {
          var v = inp.value.trim(); if (v === '' || isNaN(+v)) { bad = true; return; }
          nt[inp.getAttribute('data-t')] = U.clamp(+v, 0, 100) / 100;
        });
        if (bad) { var e = U.$('#et-err', root); e.hidden = false; e.textContent = '每个模块都要填 0–100 的数字'; return; }
        st.targets = nt; PG.store.save(); api.close(); PG.toast('目标线已更新', 'ok');
        if (location.hash.indexOf('#/exam') === 0) PG.views.exam.render(el);
      });
    } });
  }
})();
