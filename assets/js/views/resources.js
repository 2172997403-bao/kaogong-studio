/* GitHub 精选资料：开源仓库导航 + 真题实战（少量引用 + 本地导入） */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var RV = PG.resourceView = { tab: 'links', paper: '全部', module: '全部', idx: 0, answers: {} };

  function gh() { return window.PG_GH || { repos: [], guideCourse: null, realQuestions: [], sources: {} }; }
  function allQuestions() {
    return (gh().realQuestions || []).concat(PG.store.state.githubQuestions || []);
  }
  function filtered() {
    return allQuestions().filter(function (q) {
      if (RV.paper !== '全部' && paperName(q) !== RV.paper) return false;
      if (RV.module !== '全部' && q.module !== RV.module) return false;
      return true;
    });
  }
  function paperName(q) {
    if (!q || !q.paper) return '我导入的';
    var s = q.paper.replace(/（网友回忆版）/g, '');
    if (s.indexOf('2026年四川省考') >= 0) return '2026 四川省考';
    if (s.indexOf('2025年四川省考') >= 0) return '2025 四川省考';
    if (s.indexOf('2026年国家公务员') >= 0) return '2026 国考（行政执法）';
    return s.slice(0, 18);
  }
  function clean(s) {
    return String(s || '').replace(/<[^>]+>/g, '').replace(/\*\*/g, '').replace(/✅/g, '')
      .replace(/\u3000|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function parseMarkdownQuestions(text) {
    var parts = String(text || '').split(/^## 第\s*\d+\s*题/m), out = [], skipped = 0;
    for (var i = 1; i < parts.length; i++) {
      var p = parts[i];
      if (/<img|src=/.test(p)) { skipped++; continue; }
      var os = p.search(/^- \*\*A\*\*\./m);
      if (os < 0) continue;
      var seg = p.slice(0, os).replace(/<sub>[\s\S]*?<\/sub>/g, '').replace(/^#.*$/gm, '').replace(/^>.*$/gm, '');
      var stem = clean(seg);
      var opts = [];
      for (var k = 0; k < 4; k++) {
        var L = 'ABCD'[k];
        var m = p.match(new RegExp('^- \\*\\*' + L + '\\*\\*\\.\\s*(.+)$', 'm'));
        if (!m) break;
        opts.push(clean(m[1]));
      }
      if (opts.length !== 4 || stem.length < 8) continue;
      var am = p.match(/\*\*答案\*\*\s*[:：]\s*([A-D])/);
      if (!am) {
        for (var j = 0; j < 4; j++) {
          var om2 = p.match(new RegExp('^- \\*\\*' + 'ABCD'[j] + '\\*\\*\\.\\s*.+$', 'm'));
          if (om2 && /✅/.test(om2[0])) { am = [null, 'ABCD'[j]]; break; }
        }
      }
      if (!am) continue;
      var exm = p.match(/\*\*官方解析\*\*\s*([\s\S]*?)(?=\n---\s*$|\s*$)/);
      out.push({
        id: U.uid('gq'), stem: stem, opts: opts, a: 'ABCD'.indexOf(am[1]),
        ex: exm ? clean(exm[1]).slice(0, 800) : '', module: '其他',
        paper: '我导入的', year: '', region: '', srcUrl: '', custom: true
      });
    }
    return { list: out, skipped: skipped };
  }

  function renderLinks(el) {
    var links = gh().links || [];
    var groups = [];
    links.forEach(function (x) { if (groups.indexOf(x.group) < 0) groups.push(x.group); });
    var h = '<div class="card res-links">' +
      '<div class="card-head"><div><h2 class="card-title">官方公告与免费资料入口</h2>' +
      '<p class="card-sub">考情、公告、大纲、职位表与免费题库，全部直达原站；报考政策以官方发布为准</p></div>' +
      '<span class="pill pill-green">' + links.length + ' 个入口</span></div>';
    groups.forEach(function (g) {
      h += '<div class="rl-group"><h3 class="rl-group-title">' + esc(g) + '</h3><div class="rl-grid">';
      links.filter(function (x) { return x.group === g; }).forEach(function (x) {
        h += '<a class="rl-card" style="--c:' + esc(x.color) + '" href="' + esc(x.url) + '" target="_blank" rel="noopener">' +
          '<div class="rl-top"><span class="rl-icon">' + esc(x.icon) + '</span><span class="rl-badge">' + esc(x.badge) + '</span><span class="rl-go">↗</span></div>' +
          '<div class="rl-title">' + esc(x.title) + '</div>' +
          '<div class="rl-desc">' + esc(x.desc) + '</div>' +
          '<div class="rl-url">' + esc(x.url.replace(/^https?:\/\//, '').split('/')[0]) + '</div>' +
          '</a>';
      });
      h += '</div></div>';
    });
    h += '<div class="res-warn">' + PG.icon('shield') + '<div><b>防诈骗提醒</b>' +
      '<p>国考唯一官方报名与成绩查询域名为 <code>bm.scs.gov.cn</code>，四川为 <code>www.scpta.com.cn</code>；已出现 <code>scs-gov.cn</code> 等仿冒站，报名前请核对域名。官方明确声明：<b>不出版也不指定考试辅导用书，不举办也不委托任何机构举办考试辅导培训班</b>，付费课程请自行甄别，勿轻信“内部资料 / 保过”宣传。</p></div></div></div>';
    return h;
  }

  function renderRepos(el) {
    var d = gh(), st = PG.store.state;
    var prog = st.lessonProg || {};
    var guide = d.guideCourse;
    var done = 0;
    if (guide) guide.lessons.forEach(function (l) { if (prog[l.id] && prog[l.id].status === 'done') done++; });
    var h = '<div class="card res-repos">' +
      '<div class="card-head"><div><h2 class="card-title">精选 GitHub 公考开源项目</h2>' +
      '<p class="card-sub">把社区里口碑最好的真题、教程与刷题工具整理到你的备考桌面上，尊重每一项开源许可</p></div>' +
      '<span class="pill pill-green">' + d.repos.length + ' 个精选项目</span></div>' +
      '<div class="res-grid">';
    d.repos.forEach(function (r) {
      var entry = r.entry === 'course'
        ? '<button class="btn soft sm" data-tab="realtime">做示例真题</button>'
        : '';
      h += '<article class="res-card" style="--c:' + esc(r.color) + '">' +
        '<div class="res-card-top"><span class="res-icon">' + esc(r.icon) + '</span><span class="res-tag">' + esc(r.tag) + '</span><span class="res-star">★ ' + esc(r.stars) + '</span></div>' +
        '<h3 class="res-name">' + esc(r.owner) + '<span>/</span>' + esc(r.name) + '</h3>' +
        '<p class="res-desc">' + esc(r.desc) + '</p>' +
        '<div class="res-note">' + esc(r.note) + '</div>' +
        '<div class="res-license">' + PG.icon('shield') + ' ' + esc(r.license) + '</div>' +
        '<div class="res-actions">' +
        (r.entry === 'course'
          ? '<button class="btn primary sm" data-go="#/room/gwy/gwy-1">' + PG.icon('play') + '进课堂学习' + (guide ? '（' + done + '/' + guide.lessons.length + ' 讲）' : '') + '</button>'
          : r.entry === 'realtime' ? '<button class="btn primary sm" data-tab="realtime">' + PG.icon('target') + '做示例真题</button>' : '') +
        '<a class="btn ghost sm" href="' + esc(r.url) + '" target="_blank" rel="noopener">去 GitHub ↗</a>' +
        '</div></article>';
    });
    h += '</div>';
    if (guide) {
      h += '<div class="res-guide-box"><div class="rg-head"><b>站内课程：程序员公考上岸指南</b><span>' + guide.lessons.length + ' 讲 · 整理自 Developer2gwy</span></div>' +
        '<div class="rg-list">' + guide.lessons.map(function (l, i) {
          return '<a href="#/room/gwy/' + esc(l.id) + '"><span>第 ' + (i + 1) + ' 讲</span>' + esc(l.title) + ' →</a>';
        }).join('') + '</div></div>';
    }
    h += '<div class="res-copyright"><b>来源与许可声明</b>' +
      '<p>' + esc((d.sources || {}).guide || '') + '</p>' +
      '<p>' + esc((d.sources || {}).questions || '') + '</p>' +
      '<p>' + esc((d.sources || {}).shuati || '') + '</p></div></div>';
    return h;
  }

  function renderQuestion(el) {
    var list = filtered();
    if (!list.length) return '<div class="empty-line">没有符合条件的题目，换个筛选试试。</div>';
    RV.idx = U.clamp(RV.idx, 0, list.length - 1);
    var q = list[RV.idx], picked = RV.answers[q.id];
    var h = '<div class="rq-top"><span class="rq-no">第 ' + (RV.idx + 1) + ' / ' + list.length + ' 题</span>' +
      '<span class="pill">' + esc(q.module || '其他') + '</span>' +
      '<span class="rq-paper">' + esc(paperName(q)) + '</span>' +
      (q.point ? '<span class="rq-point">' + esc(q.point) + '</span>' : '') + '</div>' +
      '<div class="rq-stem">' + esc(q.stem) + '</div>' +
      '<div class="rq-opts">' + q.opts.map(function (o, i) {
        var cls = '';
        if (picked != null) { if (i === q.a) cls = ' right'; else if (i === picked) cls = ' wrong'; }
        return '<button class="rq-opt' + cls + '" data-qopt="' + i + '"' + (picked != null ? ' disabled' : '') + '><b>' + 'ABCD'[i] + '</b><span>' + esc(o) + '</span></button>';
      }).join('') + '</div>';
    if (picked != null) {
      var ok = picked === q.a;
      h += '<div class="rq-fb ' + (ok ? 'ok' : 'bad') + '"><div class="rq-fb-h">' +
        (ok ? '✓ 回答正确' : '✗ 回答错误，正确答案是 ' + 'ABCD'[q.a] + '（已自动记入错题本）') + '</div>' +
        (q.ex ? '<div class="rq-ex"><b>官方解析</b>　' + esc(q.ex) + '</div>' : '') +
        (q.srcUrl ? '<a class="rq-src" href="' + esc(q.srcUrl) + '" target="_blank" rel="noopener">查看原仓库本题 ↗</a>' : '') + '</div>';
    }
    h += '<div class="rq-nav"><button class="btn ghost sm" data-qprev="' + (RV.idx - 1) + '"' + (RV.idx <= 0 ? ' disabled' : '') + '>← 上一题</button>' +
      '<button class="btn soft sm" data-qnext="' + (RV.idx + 1) + '"' + (RV.idx >= list.length - 1 ? ' disabled' : '') + '>下一题 →</button></div>';
    return h;
  }

  function renderRealtime(el) {
    var all = allQuestions(), imported = PG.store.state.githubQuestions || [];
    var papers = ['全部'], modules = ['全部'];
    all.forEach(function (q) { var p = paperName(q); if (papers.indexOf(p) < 0) papers.push(p); });
    PG.MODULES.forEach(function (m) { modules.push(m.name); });
    if (papers.indexOf(RV.paper) < 0) RV.paper = '全部';
    if (modules.indexOf(RV.module) < 0) RV.module = '全部';
    var doneN = Object.keys(RV.answers).length;
    var rightN = all.filter(function (q) { return RV.answers[q.id] === q.a; }).length;
    var h = '<div class="card res-quiz">' +
      '<div class="card-head"><div><h2 class="card-title">真题实战 · 示例题</h2>' +
      '<p class="card-sub">合规少量引用四川省考与国考真题，答错自动进错题本；也可粘贴原仓库 Markdown 自行导入练习（仅存本机）</p></div>' +
      '<button class="btn primary sm" id="res-import">' + PG.icon('upload') + '导入真题</button></div>' +
      '<div class="res-stats"><div><b>' + (gh().realQuestions || []).length + '</b><span>示例真题</span></div>' +
      '<div><b>' + imported.length + '</b><span>我导入的</span></div>' +
      '<div><b>' + doneN + '</b><span>本次已做</span></div>' +
      '<div><b>' + (doneN ? Math.round(rightN / doneN * 100) + '%' : '—') + '</b><span>本次正确率</span></div></div>' +
      '<div class="res-filters"><div class="rf-row"><span>来源</span>' +
      papers.map(function (p) { return '<button class="filter-chip' + (RV.paper === p ? ' active' : '') + '" data-rpaper="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') +
      '</div><div class="rf-row"><span>模块</span>' +
      modules.map(function (m) { return '<button class="filter-chip' + (RV.module === m ? ' active' : '') + '" data-rmodule="' + esc(m) + '">' + esc(m) + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="rq-body" id="rq-body">' + renderQuestion(el) + '</div>' +
      '<div class="res-tip">' + PG.icon('info') + ' 资料分析、图形推理等含图题需要对照原图，本站未收录；可在 <a href="https://github.com/ERRRC/xingcezhenti" target="_blank" rel="noopener">ERRRC/xingcezhenti</a> 查看完整真题，或把对应 Markdown 粘贴导入。题目版权归原来源方所有，仅供个人学习，请勿商用或二次分发。</div>' +
      '</div>';
    return h;
  }

  function openImport(el) {
    var html = '<div class="m-head"><h3>导入真题（仅存本机浏览器）</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<p class="set-desc">把 <b>ERRRC/xingcezhenti</b> 里任意题目的 Markdown 原文复制粘贴进来（支持「## 第 N 题 / - **A**. / **答案**：X / **官方解析**」格式），会自动拆成题目。含图片的题目会跳过，避免无法作答。导入内容只保存在你自己浏览器里，不会上传到公开站点。</p>' +
      '<textarea id="ri-text" class="ri-textarea" placeholder="## 第 1 题　<sub>qid 12345 · 逻辑填空</sub>&#10;题干内容……&#10;&#10;- **A**. 选项一&#10;- **B**. 选项二&#10;- **C**. 选项三&#10;- **D**. 选项四　✅&#10;&#10;**答案**：D&#10;&#10;**官方解析**&#10;解析内容……"></textarea>' +
      '<div id="ri-msg" class="import-error" hidden></div></div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="ri-save">解析并导入</button></div>';
    PG.openModal(html, { cls: 'modal-lg', onMount: function (root, api) {
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
      U.$('#ri-save', root).addEventListener('click', function () {
        var res = parseMarkdownQuestions(U.$('#ri-text', root).value);
        if (!res.list.length) {
          var msg = U.$('#ri-msg', root); msg.hidden = false;
          msg.textContent = '没有解析出题目，请确认包含「## 第 N 题」「- **A**.」和「**答案**：X」。' + (res.skipped ? '（已跳过 ' + res.skipped + ' 道含图题）' : '');
          return;
        }
        var st = PG.store.state;
        st.githubQuestions = res.list.concat(st.githubQuestions || []);
        PG.store.save(); api.close();
        RV.paper = '我导入的'; RV.module = '全部'; RV.idx = 0;
        render(el);
        PG.toast('成功导入 ' + res.list.length + ' 道题' + (res.skipped ? '（跳过 ' + res.skipped + ' 道含图题）' : ''), 'ok');
      });
    } });
  }

  function addToWrong(q, picked) {
    var st = PG.store.state;
    var dup = st.wrongs.some(function (w) { return w.stem === q.stem && !w.mastered; });
    if (dup) return;
    st.wrongs.unshift({
      id: U.uid('w'), date: U.ymd(), module: q.module || '其他', point: q.point || paperName(q),
      stem: q.stem, myAns: 'ABCD'[picked] + '. ' + q.opts[picked],
      rightAns: 'ABCD'[q.a] + '. ' + q.opts[q.a],
      reason: '知识点不会', analysis: q.ex || '', src: '真题实战 · ' + paperName(q),
      mastered: false, redos: 0
    });
    PG.store.save(); PG.refreshChrome();
  }

  function render(el) {
    var d = gh();
    var h = '<div class="view resources">' +
      '<div class="view-head"><div><h1 class="vh-title">资料中心</h1><p class="vh-sub">官方公告、免费题库与 GitHub 开源项目，一并装进你的备考桌面</p></div>' +
      '<div class="res-tabs">' +
      '<button class="res-tab' + (RV.tab === 'links' ? ' active' : '') + '" data-rtab="links">官方与免费资料</button>' +
      '<button class="res-tab' + (RV.tab === 'repos' ? ' active' : '') + '" data-rtab="repos">开源项目</button>' +
      '<button class="res-tab' + (RV.tab === 'realtime' ? ' active' : '') + '" data-rtab="realtime">真题实战 <span>' + allQuestions().length + '</span></button></div></div>' +
      (RV.tab === 'links' ? renderLinks(el) : (RV.tab === 'repos' ? renderRepos(el) : renderRealtime(el))) +
      '</div>';
    el.innerHTML = h;
    bind(el);
  }

  function bind(el) {
    if (RV.bound === el) return;
    RV.bound = el;
    U.on(el, 'click', '[data-rtab]', function (e, t) { RV.tab = t.getAttribute('data-rtab'); render(el); });
    U.on(el, 'click', '[data-tab]', function (e, t) { RV.tab = t.getAttribute('data-tab'); RV.idx = 0; render(el); });
    U.on(el, 'click', '[data-go]', function (e, t) { location.hash = t.getAttribute('data-go'); });
    U.on(el, 'click', '[data-rpaper]', function (e, t) { RV.paper = t.getAttribute('data-rpaper'); RV.idx = 0; render(el); });
    U.on(el, 'click', '[data-rmodule]', function (e, t) { RV.module = t.getAttribute('data-rmodule'); RV.idx = 0; render(el); });
    U.on(el, 'click', '#res-import', function () { openImport(el); });
    U.on(el, 'click', '[data-qopt]', function (e, t) {
      var list = filtered(), q = list[RV.idx]; if (!q || RV.answers[q.id] != null) return;
      var i = +t.getAttribute('data-qopt');
      RV.answers[q.id] = i;
      if (i !== q.a) {
        addToWrong(q, i);
        PG.toast('答错了，已自动记入错题本', 'ok');
      }
      var body = U.$('#rq-body', el); if (body) body.innerHTML = renderQuestion(el);
      var stats = U.$('.res-stats', el); if (stats) { var tmp = document.createElement('div'); tmp.innerHTML = renderRealtime(el); stats.innerHTML = U.$('.res-stats', tmp).innerHTML; }
    });
    U.on(el, 'click', '[data-qprev]', function (e, t) { RV.idx = Math.max(0, +t.getAttribute('data-qprev')); var b = U.$('#rq-body', el); if (b) b.innerHTML = renderQuestion(el); });
    U.on(el, 'click', '[data-qnext]', function (e, t) { RV.idx = +t.getAttribute('data-qnext'); var b = U.$('#rq-body', el); if (b) b.innerHTML = renderQuestion(el); });
  }

  PG.views = PG.views || {};
  PG.views.resources = { render: render };
})();
