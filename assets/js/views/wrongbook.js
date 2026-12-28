/* 错题本 */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var WB = { module: '全部', reason: '全部', status: 'pending', q: '' };

  var MOD_COLOR = { '资料分析': '#b4552d', '判断推理': '#2f6b5e', '言语理解': '#355e8d', '数量关系': '#7a4d8c', '常识判断': '#8a5a2b', '政治理论': '#a23b3b', '其他': '#5c6a63' };
  var REASON_COLOR = { '知识点不会': '#c1452b', '公式不熟': '#d07a2c', '粗心看错': '#c2933f', '时间不够/蒙': '#5b7a9d', '其他': '#8d968f' };

  function moduleColor(m) { return MOD_COLOR[m] || '#5c6a63'; }

  PG.views = PG.views || {};
  PG.views.wrong = {
    render: function (el) {
      var st = PG.store.state, all = st.wrongs || [];
      var pending = all.filter(function (w) { return !w.mastered; });
      var mastered = all.filter(function (w) { return w.mastered; });
      var today = U.ymd();
      var weekNew = all.filter(function (w) { return U.diffDays(w.date, today) <= 7; });

      // 错因分布（全部错题）
      var byReason = PG.REASONS.map(function (r) { return { r: r, n: all.filter(function (w) { return w.reason === r; }).length }; });
      var maxR = Math.max.apply(null, byReason.map(function (x) { return x.n; }).concat([1]));
      var byMod = PG.MODULE_NAMES.map(function (m) { return { m: m, n: all.filter(function (w) { return w.module === m; }).length }; }).filter(function (x) { return x.n > 0; });
      var topReason = byReason.slice().sort(function (a, b) { return b.n - a.n; })[0];

      // 过滤
      var list = all.filter(function (w) {
        if (WB.status === 'pending' && w.mastered) return false;
        if (WB.status === 'mastered' && !w.mastered) return false;
        if (WB.module !== '全部' && w.module !== WB.module) return false;
        if (WB.reason !== '全部' && w.reason !== WB.reason) return false;
        if (WB.q) { var q = WB.q.toLowerCase(); if ((w.stem + ' ' + w.point + ' ' + w.src).toLowerCase().indexOf(q) < 0) return false; }
        return true;
      });
      list.sort(function (a, b) { return (a.mastered ? 1 : 0) - (b.mastered ? 1 : 0) || (a.date < b.date ? 1 : -1); });

      var h = '<div class="view wrongbook">' +
        '<header class="view-head"><div><h1 class="view-title">错题本</h1><p class="view-sub">刷 1 万题不如把错题吃透。课堂随堂测答错的题会自动进来，也可以手动录入；每道题标一个错因，周末集中重做。</p></div>' +
        '<div class="head-actions"><button class="btn primary" id="wb-add">' + PG.icon('plus') + '手动录入错题</button></div></header>' +

        '<section class="wb-top">' +
        '<div class="wb-stats">' +
        wbStat('待重做', pending.length, '道', 'red') + wbStat('已掌握', mastered.length, '道', 'green') + wbStat('近 7 天新增', weekNew.length, '道', 'gold') +
        '<div class="wb-stat-card wide"><div class="wbs-label">最常错的错因</div><div class="wbs-val small">' + (topReason && topReason.n ? esc(topReason.r) : '暂无数据') + '</div><div class="wbs-sub">' + (topReason && topReason.n ? topReason.n + ' 道 · 说明该补这一块' : '做几套随堂测就有了') + '</div></div>' +
        '</div>' +
        '<div class="wb-dist">' +
        '<div class="card wb-reason-card"><div class="card-head"><h2 class="card-title">错因分布</h2><span class="muted">全部 ' + all.length + ' 道</span></div>' +
        byReason.map(function (x) {
          return '<div class="rz-row"><span class="rz-name">' + esc(x.r) + '</span><div class="rz-track"><i style="width:' + Math.round(x.n / maxR * 100) + '%;background:' + REASON_COLOR[x.r] + '"></i></div><b>' + x.n + '</b></div>';
        }).join('') +
        '<p class="rz-tip">「知识点不会 / 公式不熟」多 → 回去补课；「粗心看错 / 时间不够」多 → 练限时和审题。</p></div>' +
        '<div class="card wb-mod-card"><div class="card-head"><h2 class="card-title">模块分布</h2></div><div class="mod-cloud">' +
        (byMod.length ? byMod.map(function (x) { return '<span class="mod-chip" style="--c:' + moduleColor(x.m) + '">' + esc(x.m) + '<b>' + x.n + '</b></span>'; }).join('') : '<span class="muted">还没有错题</span>') +
        '</div>' +
        '<div class="wb-tip">' + PG.icon('target') + '<span>每道错题只标一个<b>主要原因</b>；第二天先重做昨天的错题，做对了才算过。</span></div></div>' +
        '</div>' +
        '</section>' +

        '<section class="card wb-list-card">' +
        '<div class="wb-filters">' +
        '<div class="seg">' + [['pending', '待重做 ' + pending.length], ['mastered', '已掌握 ' + mastered.length], ['all', '全部 ' + all.length]].map(function (s) {
          return '<button class="seg-btn' + (WB.status === s[0] ? ' active' : '') + '" data-status="' + s[0] + '">' + s[1] + '</button>';
        }).join('') + '</div>' +
        '<select id="wb-f-mod"><option value="全部">全部模块</option>' + PG.MODULE_NAMES.map(function (m) { return '<option value="' + m + '"' + (WB.module === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>' +
        '<select id="wb-f-reason"><option value="全部">全部错因</option>' + PG.REASONS.map(function (m) { return '<option value="' + m + '"' + (WB.reason === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>' +
        '<div class="wb-search">' + PG.icon('zoom') + '<input id="wb-f-q" type="text" placeholder="搜索题干 / 知识点" value="' + esc(WB.q) + '"></div>' +
        '</div>';

      if (!all.length) {
        h += '<div class="empty-box"><div class="empty-ico">📕</div><h3>错题本还是空的</h3><p>去课堂听一讲、做一次「随堂测」，答错的题会自动记到这里；也可以点右上角手动录入。</p><button class="btn primary" data-go="#/class">去课堂</button></div>';
      } else if (!list.length) {
        h += '<div class="empty-box small"><div class="empty-ico">🔍</div><h3>没有符合条件的错题</h3><p>换个筛选条件试试。</p></div>';
      } else {
        h += '<div class="wb-list">';
        list.forEach(function (w) {
          h += '<article class="wrong-card' + (w.mastered ? ' mastered' : '') + '" data-id="' + esc(w.id) + '">' +
            '<div class="wc-top"><span class="wc-mod" style="--c:' + moduleColor(w.module) + '">' + esc(w.module) + '</span>' +
            '<span class="wc-point">' + esc(w.point || '未填知识点') + '</span><span class="wc-date">' + esc(w.date) + '</span>' +
            (w.src ? '<span class="wc-src">来自：' + esc(w.src) + '</span>' : '') +
            (w.mastered ? '<span class="wc-done-tag">' + PG.icon('check') + '已掌握</span>' : '') + '</div>' +
            '<div class="wc-stem">' + esc(w.stem || '（未填题干）') + '</div>' +
            '<div class="wc-answers"><div class="ans bad"><span>我的答案</span><b>' + esc(w.myAns || '—') + '</b></div><div class="ans good"><span>正确答案</span><b>' + esc(w.rightAns || '—') + '</b></div></div>' +
            (w.analysis ? '<div class="wc-ex"><span class="wc-ex-label">解析</span><span>' + esc(w.analysis) + '</span></div>' : '') +
            '<div class="wc-foot">' +
            '<label class="wc-reason">错因<select data-reason>' + PG.REASONS.map(function (r) { return '<option value="' + r + '"' + (w.reason === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label>' +
            '<div class="wc-acts">' +
            (w.mastered ? '<button class="btn ghost sm" data-act="unmaster">移回待重做</button>' : '<button class="btn primary sm" data-act="master">' + PG.icon('check') + '重做对了，标记已掌握</button>') +
            '<button class="btn ghost sm" data-act="del" title="删除">' + PG.icon('trash') + '</button>' +
            '</div></div>' +
            '</article>';
        });
        h += '</div>';
      }
      h += '</section></div>';
      el.innerHTML = h;

      /* 事件 */
      U.on(el, 'click', '[data-go]', function (e, t) { location.hash = t.getAttribute('data-go'); });
      U.on(el, 'click', '[data-status]', function (e, t) { WB.status = t.getAttribute('data-status'); PG.views.wrong.render(el); });
      var fm = U.$('#wb-f-mod', el), fr = U.$('#wb-f-reason', el), fq = U.$('#wb-f-q', el);
      fm.addEventListener('change', function () { WB.module = fm.value; PG.views.wrong.render(el); });
      fr.addEventListener('change', function () { WB.reason = fr.value; PG.views.wrong.render(el); });
      fq.addEventListener('input', U.debounce(function () { WB.q = fq.value.trim(); PG.views.wrong.render(el); var n = U.$('#wb-f-q', el); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 320));
      U.$('#wb-add', el).addEventListener('click', function () { openWrongModal(el); });
      U.on(el, 'click', '.wc-stem', function (e, t) { t.classList.toggle('open'); });

      U.on(el, 'change', '[data-reason]', function (e, t) {
        var card = t.closest('.wrong-card'), w = findWrong(card.getAttribute('data-id'));
        if (w) { w.reason = t.value; PG.store.save(); PG.views.wrong.render(el); PG.toast('错因已更新为：' + t.value, 'ok'); }
      });
      U.on(el, 'click', '[data-act]', function (e, t) {
        var card = t.closest('.wrong-card'), id = card.getAttribute('data-id'), w = findWrong(id), act = t.getAttribute('data-act');
        if (!w) return;
        if (act === 'master') { w.mastered = true; w.redos = (w.redos || 0) + 1; w.masteredAt = U.ymd(); PG.store.save(); PG.views.wrong.render(el); PG.toast('太棒了，这道题已掌握', 'ok'); }
        else if (act === 'unmaster') { w.mastered = false; PG.store.save(); PG.views.wrong.render(el); }
        else if (act === 'del') {
          PG.confirm('删除这道错题？删除后无法恢复。', { okText: '删除', danger: true, title: '删除错题' }).then(function (ok) {
            if (!ok) return;
            PG.store.state.wrongs = PG.store.state.wrongs.filter(function (x) { return x.id !== id; });
            PG.store.save(); PG.views.wrong.render(el); PG.toast('已删除', 'ok');
          });
        }
      });
    }
  };

  function findWrong(id) { return (PG.store.state.wrongs || []).filter(function (w) { return w.id === id; })[0]; }

  function wbStat(label, n, unit, tone) {
    return '<div class="wb-stat-card ' + tone + '"><div class="wbs-label">' + label + '</div><div class="wbs-val">' + n + '<small> ' + unit + '</small></div></div>';
  }

  function openWrongModal(el) {
    var html = '<div class="m-head"><h3>手动录入错题</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<div class="form-row two"><div><label>模块 <i>*</i></label><select id="wm-module">' + PG.MODULE_NAMES.map(function (m) { return '<option value="' + m + '">' + m + '</option>'; }).join('') + '</select></div>' +
      '<div><label>错因 <i>*</i></label><select id="wm-reason">' + PG.REASONS.map(function (m) { return '<option value="' + m + '">' + m + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="form-row two"><div><label>知识点 / 题型</label><input id="wm-point" type="text" maxlength="30" placeholder="例如：两期比重差"></div>' +
      '<div><label>来源</label><input id="wm-src" type="text" maxlength="40" placeholder="例如：2024 四川省考真题 / 粉笔模考"></div></div>' +
      '<div class="form-row"><label>题干 <i>*</i></label><textarea id="wm-stem" rows="3" placeholder="把题干贴进来，或者写出关键条件"></textarea></div>' +
      '<div class="form-row two"><div><label>我的答案</label><input id="wm-my" type="text" maxlength="40" placeholder="例如：B. 240 亿元"></div>' +
      '<div><label>正确答案</label><input id="wm-right" type="text" maxlength="40" placeholder="例如：A. 200 亿元"></div></div>' +
      '<div class="form-row"><label>解析 / 反思</label><textarea id="wm-ex" rows="2" placeholder="为什么错？正确思路是什么？下次怎么避免？"></textarea></div>' +
      '<div class="import-error" id="wm-err" hidden></div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="wm-save">保存到错题本</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      U.$('#wm-save', root).addEventListener('click', function () {
        var stem = U.$('#wm-stem', root).value.trim();
        var errEl = U.$('#wm-err', root);
        if (!stem) { errEl.hidden = false; errEl.textContent = '题干不能为空'; U.$('#wm-stem', root).focus(); return; }
        var st = PG.store.state;
        st.wrongs.unshift({
          id: U.uid('w'), date: U.ymd(), module: U.$('#wm-module', root).value, point: U.$('#wm-point', root).value.trim(),
          stem: stem, myAns: U.$('#wm-my', root).value.trim(), rightAns: U.$('#wm-right', root).value.trim(),
          reason: U.$('#wm-reason', root).value, analysis: U.$('#wm-ex', root).value.trim(), src: U.$('#wm-src', root).value.trim(),
          mastered: false, redos: 0
        });
        PG.store.save(); api.close(); PG.toast('已记入错题本', 'ok');
        WB.status = 'pending'; WB.module = '全部'; WB.reason = '全部'; WB.q = '';
        if (location.hash.indexOf('#/wrong') === 0) PG.views.wrong.render(el);
      });
    } });
  }
})();
