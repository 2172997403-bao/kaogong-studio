/* 首页 · 今日 */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var EXAMS = { sc: '2027-12-05', gk: '2027-11-29', jsj: '2027-03-27' };

  function parseRange(range) {
    var p = String(range || '').split(/[—\-~至]+/);
    function conv(s) {
      var m = String(s || '').trim().match(/(\d{4})\.(\d{1,2})\.(\d{1,2})/);
      return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    }
    return { start: conv(p[0]), end: conv(p[1]) };
  }
  function currentStage(now) {
    var stages = (window.PG_BANK && window.PG_BANK.stages) || [];
    var t = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    for (var i = 0; i < stages.length; i++) {
      var r = parseRange(stages[i].range);
      if (r.start && r.end && t >= r.start.getTime() && t <= r.end.getTime()) return { stage: stages[i], idx: i, r: r };
    }
    if (stages.length) {
      var r0 = parseRange(stages[0].range), rl = parseRange(stages[stages.length - 1].range);
      if (r0.start && t < r0.start.getTime()) return { stage: stages[0], idx: 0, r: r0, before: true };
      if (rl.end && t > rl.end.getTime()) return { stage: stages[stages.length - 1], idx: stages.length - 1, r: rl, after: true };
    }
    return null;
  }

  function schedKeyFor(d) {
    var y = d.getFullYear(), m = d.getMonth() + 1;
    if (y === 2027 && m >= 7 && m <= 8) return 'B';
    if (y === 2027 && m >= 11) return 'C';
    return 'A';
  }
  function minFromRange(label) {
    var m = String(label || '').match(/(\d{1,2}):(\d{2})\s*[-—~至]\s*(\d{1,2}):(\d{2})/);
    if (!m) return 0;
    return (+m[3]) * 60 + (+m[4]) - ((+m[1]) * 60 + (+m[2]));
  }

  function weekInfo(today) {
    var start = U.parseYmd('2026-12-28');
    var w = Math.floor(U.diffDays('2026-12-28', U.ymd(today)) / 7) + 1;
    var weeks = (window.PG_BANK && window.PG_BANK.weeks) || [];
    if (w < 1) return { n: 0, week: weeks[0] || null, before: true };
    if (w > 12) return { n: w, week: null, done: true };
    return { n: w, week: weeks[w - 1] || null };
  }

  function buildTasks(today) {
    var key = U.ymd(today), d = today.getDay(), col = (d + 6) % 7; // 0=周一
    var items = [];
    var mode = schedKeyFor(today);
    var sched = (window.PG_BANK && window.PG_BANK.schedule && window.PG_BANK.schedule[mode]) || null;
    if (sched) {
      sched.rows.forEach(function (row, i) {
        var label = row[0], task = row[1 + col];
        if (!task || task === '—' || task === '-') return;
        var min = minFromRange(label);
        if (label === '周末白天' || !min) min = task.indexOf('休息') >= 0 ? 0 : 120;
        items.push({ id: 's' + i, text: task, time: label, tag: min >= 60 ? '课表' : '固定', min: min, done: false, custom: false });
      });
    }
    var wk = weekInfo(today);
    if (wk.week) {
      items.push({ id: 'wk', text: '第 ' + wk.n + ' 周 · ' + wk.week.module + '：' + wk.week.daily, time: '12 周计划 · ' + wk.week.topic, tag: '本周', min: 30, done: false, custom: false });
    } else if (wk.done) {
      items.push({ id: 'wk', text: '12 周基础计划已完成 · 转入模块刷题 + 每周 1 套模考', time: '系统学习', tag: '计划', min: 30, done: false, custom: false });
    }
    return items;
  }

  function dayOfYear(d) { return Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 0)) / 86400000); }

  var QUOTES = [
    { t: '资料分析不是“会不会”，是“熟不熟”。每天 15 分钟，一个月就能稳定 80%+。', f: '资料分析 · 备考建议' },
    { t: '行测决定你能不能进面，申论决定你排名靠不靠前。两科都不能瘸。', f: '考情 · 行测与申论' },
    { t: '选词填空不是选“最好的词”，是选“唯一不违反语境的词”。', f: '言语理解 · 选词填空' },
    { t: '先说结论：资料分析是行测里唯一能稳定提分的模块——找数准、公式熟、算得快。', f: '攀老师 · 课堂金句' },
    { t: '扩大内需是长期战略，不是权宜之计。', f: '人民日报 · 2026-12-18' },
    { t: '行测靠熟练度，至少 3 个月；申论靠批改反馈，越早开始越好。', f: '考情 · 常见误区' },
    { t: '图形背规律，定义抠字眼，类比记关系，逻辑背公式。', f: '判断推理 · 提分顺序' },
    { t: '别大三就全职备考：学期中每天 1.5–2 小时足够，真正的冲刺在暑假和大四上。', f: '专属避坑 · 第 1 条' }
  ];

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 13) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  PG.views = PG.views || {};
  PG.views.home = {
    render: function (el) {
      var st = PG.store.state, now = new Date(), key = U.ymd(now);
      var name = st.settings.name || '同学';
      var stageInfo = currentStage(now);
      var dSc = U.diffDays(key, EXAMS.sc), dGk = U.diffDays(key, EXAMS.gk), dJsj = U.diffDays(key, EXAMS.jsj);

      // 今日任务：首次进入当天时生成
      if (!st.tasks[key]) {
        st.tasks[key] = { items: buildTasks(now) };
        PG.store.save();
      }
      var dayInfo = st.tasks[key];
      // 清理 7 天前的任务缓存，避免本地数据无限膨胀
      Object.keys(st.tasks).forEach(function (k) { if (U.diffDays(k, key) > 7) delete st.tasks[k]; });

      var det = PG.stats.dayDetail(key), streak = PG.stats.streak();
      var doneLessons = PG.courses.doneCount(), totalLessons = PG.courses.lessonCount();
      var pendingWrong = st.wrongs.filter(function (w) { return !w.mastered; }).length;
      var next = PG.courses.nextLesson();
      var quote = QUOTES[dayOfYear(now) % QUOTES.length];
      var wk = weekInfo(now);
      var items = dayInfo.items, doneN = items.filter(function (t) { return t.done; }).length;
      var pctDone = items.length ? Math.round(doneN / items.length * 100) : 0;

      var h = '';

      /* ---- Hero ---- */
      h += '<section class="hero">' +
        '<div class="hero-main">' +
        '<div class="hero-eyebrow">' + esc(U.dateCN(now)) + ' · ' + U.weekdayCN(now) + (stageInfo ? ' · ' + esc(stageInfo.stage.name) : '') + '</div>' +
        '<h1 class="hero-title">' + greeting() + '，' + esc(name) + '<span class="hero-seal">攀</span></h1>' +
        '<div class="hero-count">' +
        '<div class="count-main"><span class="count-num">' + (dSc >= 0 ? dSc : 0) + '</span><span class="count-unit">天</span>' +
        '<span class="count-label">后 · 2028 四川省考笔试（主战场：攀枝花）</span></div>' +
        '<div class="count-subs">' +
        '<span class="count-chip">国考笔试 <b>' + (dGk >= 0 ? dGk + ' 天' : '已结束') + '</b></span>' +
        '<span class="count-chip">计算机二级 <b>' + (dJsj >= 0 ? dJsj + ' 天' : '已结束') + '</b></span>' +
        '</div>' +
        '</div>' +
        (stageInfo ? '<div class="stage-bar"><div class="stage-bar-label"><span>' + esc(stageInfo.stage.name) + '</span><span>' + esc(stageInfo.stage.range) + ' · ' + esc(stageInfo.stage.days) + ' 天</span></div>' +
          '<div class="stage-bar-track"><div class="stage-bar-fill" style="width:' + stagePct(stageInfo, now) + '%"></div></div></div>' : '') +
        '</div>' +
        '<div class="hero-quote"><div class="quote-mark">“</div><p>' + esc(quote.t) + '</p><span class="quote-from">—— ' + esc(quote.f) + '</span></div>' +
        '</section>';

      /* ---- Stats ---- */
      h += '<section class="stat-row">' +
        statCard('clock', '今日学习', (det.total) + '<small> 分钟</small>', '专注 ' + det.focus + ' 分钟 · 上课 ' + det.cls + ' 分钟', '#/study') +
        statCard('fire', '连续打卡', streak + '<small> 天</small>', '最长连续 ' + Math.max(streak, st.meta.bestStreak || 0) + ' 天', '#/study') +
        statCard('book', '已学课程', doneLessons + '<small> / ' + totalLessons + ' 讲</small>', '累计上课 ' + U.fmtMin(PG.stats.classMinutes()), '#/class') +
        statCard('wrong', '待重做错题', pendingWrong + '<small> 道</small>', '已掌握 ' + st.wrongs.filter(function (w) { return w.mastered; }).length + ' 道', '#/wrong') +
        '</section>';

      /* ---- Main grid ---- */
      h += '<div class="home-grid"><div class="col-main">';

      // 今日任务
      h += '<section class="card tasks-card">' +
        '<div class="card-head"><div><h2 class="card-title">今日任务</h2><p class="card-sub">按《每周时间表》与《12 周基础计划》自动生成，完成一项打一项</p></div>' +
        '<div class="task-progress"><div class="tp-num">' + doneN + '<small>/' + items.length + '</small></div><div class="tp-ring" style="--p:' + pctDone + '"><span>' + pctDone + '%</span></div></div></div>' +
        '<ul class="task-list">';
      if (!items.length) h += '<li class="empty-line">今天没有安排，给自己加一项吧。</li>';
      items.forEach(function (t) {
        h += '<li class="task-item' + (t.done ? ' done' : '') + '" data-id="' + esc(t.id) + '">' +
          '<button class="task-check" data-act="toggle" aria-label="完成">' + PG.icon('check') + '</button>' +
          '<div class="task-body">' +
          '<div class="task-text">' + esc(t.text) + '</div>' +
          '<div class="task-meta">' + (t.time ? '<span class="task-time">' + esc(t.time) + '</span>' : '') + '<span class="tag tag-' + esc(tagCls(t.tag)) + '">' + esc(t.tag) + '</span>' + (t.min ? '<span class="task-min">约 ' + t.min + ' 分钟</span>' : '') + '</div>' +
          '</div>' +
          '<button class="task-go" data-act="focus" title="用番茄钟专注做这一项">' + PG.icon('play') + '<span>专注</span></button>' +
          (t.custom ? '<button class="icon-btn task-del" data-act="del" title="删除">' + PG.icon('close') + '</button>' : '') +
          '</li>';
      });
      h += '</ul>' +
        '<div class="task-add"><input id="task-input" type="text" maxlength="60" placeholder="添加自定义任务，例如：资料分析 2 篇材料限时 15 分钟" autocomplete="off"><button class="btn primary sm" id="task-add-btn">' + PG.icon('plus') + '添加</button></div>' +
        '<div class="tasks-foot"><button class="btn ghost sm" data-go="#/study">' + PG.icon('study') + '去自习室专注</button><button class="btn ghost sm" data-go="#/class">' + PG.icon('class') + '去课堂上课</button></div>' +
        '</section>';

      // 本周计划
      h += '<section class="card week-card">' +
        '<div class="card-head"><div><h2 class="card-title">12 周基础计划</h2><p class="card-sub">2026-12-28 起算 · 每周一个主题，学完打勾</p></div>' +
        (wk.week ? '<span class="pill pill-red">本周第 ' + wk.n + ' 周</span>' : '<span class="pill">' + (wk.done ? '12 周已完成' : '尚未开始') + '</span>') + '</div>';
      if (wk.week) {
        h += '<div class="week-focus"><div class="wf-left"><div class="wf-mod">' + esc(wk.week.module) + '</div><div class="wf-topic">' + esc(wk.week.topic) + '</div>' +
          '<div class="wf-daily">' + PG.icon('target') + '每日任务：' + esc(wk.week.daily) + ' + 20 分钟常识 / 政治</div></div>' +
          '<div class="wf-extra"><div class="we-label">配套课程</div>' + (courseLinksFor(wk.week.module) || '<span class="muted">—</span>') + '</div></div>';
      }
      h += '<div class="week-strip">';
      ((window.PG_BANK && window.PG_BANK.weeks) || []).forEach(function (w) {
        var cls = wk.week && w.w === wk.n ? ' now' : (wk.n > w.w || wk.done ? ' past' : '');
        h += '<div class="week-dot' + cls + '" title="第 ' + w.w + ' 周 · ' + esc(w.module) + '：' + esc(w.topic) + '"><b>' + w.w + '</b><span>' + esc(w.module.slice(0, 2)) + '</span></div>';
      });
      h += '</div></section>';

      h += '</div><div class="col-side">';

      // 推荐下一讲
      h += '<section class="card rec-card">' +
        '<div class="card-head"><h2 class="card-title">下一讲</h2>' + (next ? '<span class="pill">' + (next.status === 'doing' ? '学习中' : '未开始') + '</span>' : '') + '</div>';
      if (next) {
        h += '<div class="rec-course" style="--c:' + esc(next.course.color) + '"><span class="rec-icon">' + next.course.icon + '</span><div><div class="rec-cname">' + esc(next.course.title) + '</div><div class="rec-lname">' + esc(next.lesson.title) + '</div></div></div>' +
          '<p class="rec-desc">' + esc((next.course.desc || '').slice(0, 64)) + '…</p>' +
          '<button class="btn primary block" data-go="#/room/' + esc(next.course.id) + '/' + esc(next.lesson.id) + '">' + PG.icon('play') + '进入教室，听老师讲</button>';
      } else {
        h += '<p class="muted">所有预设课程都学完啦！可以去刷随堂测或做一套模考。</p><button class="btn primary block" data-go="#/exam">去模考成绩</button>';
      }
      h += '</section>';

      // 当前阶段
      if (stageInfo) {
        h += '<section class="card stage-card"><div class="card-head"><h2 class="card-title">当前阶段</h2><span class="pill">阶段 ' + stageInfo.idx + '</span></div>' +
          '<div class="stage-name">' + esc(stageInfo.stage.name.replace(/^阶段\d+\s*/, '')) + '</div>' +
          '<dl class="stage-dl">' +
          '<dt>核心目标</dt><dd>' + esc(stageInfo.stage.goal) + '</dd>' +
          '<dt>主攻</dt><dd>' + esc(stageInfo.stage.focus) + '</dd>' +
          '<dt>关键动作</dt><dd>' + esc(stageInfo.stage.actions) + '</dd>' +
          '<dt>里程碑</dt><dd class="hl">' + esc(stageInfo.stage.milestone) + '</dd>' +
          '</dl></section>';
      }

      // 快捷入口
      h += '<section class="card quick-card"><div class="card-head"><h2 class="card-title">常用入口</h2></div><div class="quick-grid">' +
        '<button class="quick" data-go="#/study"><span class="quick-ic">🍅</span><b>番茄钟</b><small>25 分钟专注</small></button>' +
        '<button class="quick" data-go="#/class"><span class="quick-ic">📚</span><b>全部课程</b><small>' + totalLessons + ' 讲 · 含常识带背</small></button>' +
        '<button class="quick" data-go="#/wrong"><span class="quick-ic">📕</span><b>错题本</b><small>' + pendingWrong + ' 道待重做</small></button>' +
        '<button class="quick" data-go="#/exam"><span class="quick-ic">📈</span><b>模考成绩</b><small>录入与诊断</small></button>' +
        '</div></section>';

      h += '</div></div>';

      el.innerHTML = h;

      /* ---- 事件 ---- */
      U.on(el, 'click', '[data-go]', function (e, t) { e.preventDefault(); location.hash = t.getAttribute('data-go'); });
      U.on(el, 'click', '[data-act]', function (e, t) {
        var li = t.closest('.task-item'), id = li.getAttribute('data-id');
        var item = (st.tasks[key].items || []).filter(function (x) { return x.id === id; })[0];
        if (!item) return;
        var act = t.getAttribute('data-act');
        if (act === 'toggle') { item.done = !item.done; PG.store.save(); PG.views.home.render(el); if (item.done) PG.toast('完成一项：' + item.text.slice(0, 18), 'ok'); }
        else if (act === 'del') { st.tasks[key].items = st.tasks[key].items.filter(function (x) { return x.id !== id; }); PG.store.save(); PG.views.home.render(el); }
        else if (act === 'focus') {
          st.timer.label = item.text.slice(0, 40);
          PG.store.save();
          location.hash = '#/study';
          PG.toast('已把这项设为本次专注目标', 'ok');
        }
      });
      function addTask() {
        var inp = U.$('#task-input', el); var v = (inp.value || '').trim();
        if (!v) { inp.focus(); return; }
        st.tasks[key].items.push({ id: U.uid('t'), text: v, time: '', tag: '自定', min: 25, done: false, custom: true });
        PG.store.save(); PG.views.home.render(el);
      }
      var btn = U.$('#task-add-btn', el);
      if (btn) btn.addEventListener('click', addTask);
      var inp = U.$('#task-input', el);
      if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') addTask(); });
    }
  };

  function stagePct(info, now) {
    var r = info.r;
    if (!r || !r.start || !r.end) return 0;
    var total = r.end - r.start, gone = now - r.start;
    return U.clamp(Math.round(gone / total * 100), 0, 100);
  }
  function tagCls(tag) {
    return { '课表': 'green', '固定': 'gold', '本周': 'red', '计划': 'blue', '自定': 'gray' }[tag] || 'gray';
  }
  function statCard(icon, label, num, sub, href) {
    return '<a class="stat-card" href="' + href + '"><div class="stat-ic">' + PG.icon(icon) + '</div><div class="stat-body"><div class="stat-label">' + label + '</div><div class="stat-num">' + num + '</div><div class="stat-sub">' + sub + '</div></div></a>';
  }
  function courseLinksFor(module) {
    var map = { '资料分析': ['zl'], '判断推理': ['pd'], '言语理解': ['xc', 'cy'], '数量关系': ['sl'], '常识': ['cs', 'csbk'] };
    var ids = map[module] || [];
    if (/数量/.test(module)) ids = ['sl'];
    if (/言语/.test(module)) ids = ['xc', 'cy'];
    return ids.map(function (id) {
      var c = PG.courses.byId(id);
      if (!c) return '';
      return '<button class="chip-link" data-go="#/class/c/' + id + '">' + c.icon + ' ' + esc(c.title.split(' · ')[0]) + '</button>';
    }).join('');
  }
})();
