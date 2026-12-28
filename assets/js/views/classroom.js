/* 课堂：课程大厅 / 课程详情 / 黑板教室（攀老师讲课 + 随堂测 + 答疑 + 笔记） */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var CV = PG.classView = { panel: 'toc', filter: '全部', slide: 0 };

  var CATS = ['全部', '行测', '常识', '时政', '考情', '我的课程'];
  var CAT_LABEL = { '全部': '全部课程', '行测': '行测', '常识': '常识', '时政': '时政', '考情': '考情', '我的课程': '我的课程' };

  function curCourse() { return PG.courses.byId(CV.courseId); }
  function curLesson() { return curCourse() ? PG.courses.lesson(curCourse(), CV.lessonId) : null; }
  function progOf(lid) {
    var prog = PG.store.state.lessonProg;
    if (!prog[lid]) prog[lid] = { status: 'doing', slide: 0, seconds: 0, lastAt: 0 };
    return prog[lid];
  }
  function courseProgress(c) {
    var done = 0, started = 0, prog = PG.store.state.lessonProg || {};
    c.lessons.forEach(function (l) { var p = prog[l.id]; if (p) { started++; if (p.status === 'done') done++; } });
    return { done: done, started: started, total: c.lessons.length };
  }
  function quizCountOf(c, l) {
    if (l.autoQuiz) return 5;
    var n = (l.quiz || []).length;
    l.slides.forEach(function (s) { (s.blocks || []).forEach(function (b) { if (b.t === 'ex') n++; }); });
    return n;
  }

  /* =====================================================================
     已报名的外部课程（直达入口 + 学习进度）
     ===================================================================== */
  function extList() { return PG.store.state.externalCourses || []; }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''; }

  function renderExtCourses(el) {
    var list = extList();
    var h = '<section class="ext-course-box">' +
      '<div class="ec-head"><div><h2>我报名的外部课程</h2>' +
      '<p>已购课程一键直达，已学课时和笔记只存在本机；课程视频请到原平台登录观看</p></div>' +
      '<button class="btn ghost sm" id="add-ext-course">' + PG.icon('plus') + '添加课程</button></div><div class="ec-grid">';
    list.forEach(function (c) {
      var url = safeUrl(c.url);
      h += '<article class="ec-card" style="--c:' + esc(c.color || '#a86424') + '">' +
        '<div class="ec-top"><span class="ec-icon">' + esc(c.icon || '🎓') + '</span><span class="ec-badge">' + esc(c.provider || '外部课程') + '</span>' +
        (c.price ? '<span class="ec-price">' + esc(c.price) + '</span>' : '') + '</div>' +
        '<h3 class="ec-title">' + esc(c.title) + '</h3>' +
        (c.hours ? '<div class="ec-meta">' + esc(c.hours) + '</div>' : '') +
        '<div class="ec-tags">' + [c.subjects, c.form, c.valid].filter(Boolean).map(function (t) { return '<span class="tag tag-plain">' + esc(t) + '</span>'; }).join('') + '</div>' +
        (c.note ? '<p class="ec-note">' + esc(c.note) + '</p>' : '') +
        '<div class="ec-prog"><span>已学 <b>' + (c.doneHours || 0) + '</b> 课时</span>' +
        '<span>' + (c.lastAt ? '最近记录 ' + esc(c.lastAt) : '尚未记录进度') + '</span></div>' +
        (c.notes ? '<div class="ec-my-note">' + esc(c.notes) + '</div>' : '') +
        '<div class="ec-actions">' +
        (url ? '<a class="btn primary sm" href="' + esc(url) + '" target="_blank" rel="noopener">' + PG.icon('play') + '去上课 ↗</a>' : '') +
        '<button class="btn soft sm" data-ext-prog="' + esc(c.id) + '">记录进度</button>' +
        '<button class="btn ghost sm" data-ext-focus="' + esc(c.id) + '">专注此课</button>' +
        (c.preset ? '' : '<button class="icon-btn sm" data-ext-del="' + esc(c.id) + '" title="删除">' + PG.icon('trash') + '</button>') +
        '</div></article>';
    });
    h += '</div></section>';
    return h;
  }

  function openExtProgModal(el, id) {
    var c = extList().filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var url = safeUrl(c.url);
    var html = '<div class="m-head"><h3>记录学习进度</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body"><div class="ecm-course">' + esc(c.title) + '</div>' +
      '<div class="form-row two"><div><label>累计已学课时</label><input id="ep-hours" type="number" min="0" max="9999" step="0.5" value="' + (c.doneHours || 0) + '"></div>' +
      '<div><label>最近学习日期</label><input id="ep-date" type="text" value="' + esc(c.lastAt || U.ymd()) + '" placeholder="YYYY-MM-DD"></div></div>' +
      '<div class="form-row"><label>学习记录 / 笔记（本机保存）</label><textarea id="ep-notes" rows="5" placeholder="例如：学到资料分析速算，记下基期公式；下次看第 3 讲回放…">' + esc(c.notes || '') + '</textarea></div>' +
      (url ? '<div class="set-block"><a class="btn soft sm" href="' + esc(url) + '" target="_blank" rel="noopener">打开课程平台 ↗</a></div>' : '') +
      '</div><div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="ep-save">保存进度</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
      U.$('#ep-save', root).addEventListener('click', function () {
        c.doneHours = Math.max(0, +U.$('#ep-hours', root).value || 0);
        c.lastAt = U.$('#ep-date', root).value.trim() || U.ymd();
        c.notes = U.$('#ep-notes', root).value.trim();
        PG.store.save(); api.close(); renderHall(el); PG.toast('学习进度已保存', 'ok');
      });
    } });
  }

  function openAddExtModal(el) {
    var html = '<div class="m-head"><h3>添加已报名的课程</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<div class="form-row two"><div><label>课程名称 <i>*</i></label><input id="ea-title" type="text" maxlength="60" placeholder="例如：2027 四川省考申论专项班"></div>' +
      '<div><label>机构 / 平台</label><input id="ea-provider" type="text" maxlength="20" placeholder="例如：中公教育"></div></div>' +
      '<div class="form-row"><label>上课链接 <i>*</i></label><input id="ea-url" type="url" placeholder="https://..."></div>' +
      '<div class="form-row"><label>课时 / 备注（可选）</label><input id="ea-hours" type="text" maxlength="80" placeholder="例如：直播 60 课时 + 回放"></div>' +
      '<div class="set-block"><p class="set-desc">只保存课程名称、链接和你的学习进度，不搬运课程视频或课件内容；数据只存在本机浏览器。</p></div>' +
      '</div><div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="ea-save">添加课程</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
      U.$('#ea-save', root).addEventListener('click', function () {
        var title = U.$('#ea-title', root).value.trim(), url = safeUrl(U.$('#ea-url', root).value);
        if (!title) { PG.toast('请填写课程名称'); U.$('#ea-title', root).focus(); return; }
        if (!url) { PG.toast('请填写有效的 http(s) 上课链接'); U.$('#ea-url', root).focus(); return; }
        PG.store.state.externalCourses.unshift({
          id: U.uid('ext'), preset: false, icon: '🎓', color: '#365b8a',
          title: title, provider: U.$('#ea-provider', root).value.trim() || '外部课程',
          url: url, hours: U.$('#ea-hours', root).value.trim(), price: '',
          subjects: '', form: '', valid: '', note: '自己添加',
          doneHours: 0, notes: '', lastAt: '', tags: []
        });
        PG.store.save(); api.close(); renderHall(el); PG.toast('已添加到我的外部课程', 'ok');
      });
    } });
  }

  function bindExtCourses(el) {
    if (CV.extBound === el) return;
    CV.extBound = el;
    U.on(el, 'click', '#add-ext-course', function () { openAddExtModal(el); });
    U.on(el, 'click', '[data-ext-prog]', function (e, t) { openExtProgModal(el, t.getAttribute('data-ext-prog')); });
    U.on(el, 'click', '[data-ext-focus]', function (e, t) {
      var c = extList().filter(function (x) { return x.id === t.getAttribute('data-ext-focus'); })[0]; if (!c) return;
      PG.store.state.timer.label = c.title.slice(0, 40); PG.store.save();
      location.hash = '#/study'; PG.toast('已把「' + c.title.slice(0, 18) + '」设为本次专注目标', 'ok');
    });
    U.on(el, 'click', '[data-ext-del]', function (e, t) {
      e.stopPropagation();
      var id = t.getAttribute('data-ext-del');
      PG.confirm('删除这门外部课程？学习记录也会一并删除。', { okText: '删除', danger: true, title: '删除课程' }).then(function (ok) {
        if (!ok) return;
        PG.store.state.externalCourses = extList().filter(function (x) { return x.id !== id; });
        PG.store.save(); renderHall(el); PG.toast('已删除', 'ok');
      });
    });
  }

  /* =====================================================================
     课程大厅
     ===================================================================== */
  function renderHall(el) {
    var st = PG.store.state;
    var all = PG.courses.all();
    var done = PG.courses.doneCount(), total = PG.courses.lessonCount();
    var next = PG.courses.nextLesson();
    var list = all.filter(function (c) { return CV.filter === '全部' || c.cat === CV.filter; });
    // 我的课程永远排最前，其次按原顺序
    list.sort(function (a, b) { return (b.custom ? 1 : 0) - (a.custom ? 1 : 0); });

    var h = '<div class="view classroom">' +
      '<header class="view-head"><div><h1 class="view-title">课堂</h1><p class="view-sub">像坐在教室里一样：黑板板书、攀老师逐页讲课、随堂测当堂检验。也可以新建课程，把自己的讲义导入成课。</p></div>' +
      '<div class="head-actions"><button class="btn primary" id="new-course">' + PG.icon('plus') + '新建课程 / 导入讲义</button></div></header>' +

      '<section class="hall-banner">' +
      '<div class="hb-left"><div class="hb-eyebrow">攀老师 · 课堂</div>';
    if (next) {
      h += '<h2 class="hb-title">' + (next.status === 'doing' ? '继续学习' : '今天从这一讲开始') + '：' + esc(next.lesson.title) + '</h2>' +
        '<p class="hb-sub">' + esc(next.course.title) + ' · ' + esc(next.course.sub || '') + '</p>' +
        '<button class="btn gold" data-go="#/room/' + esc(next.course.id) + '/' + esc(next.lesson.id) + '">' + PG.icon('play') + '进入教室</button>';
    } else {
      h += '<h2 class="hb-title">预设课程都学完了！</h2><p class="hb-sub">去刷随堂测、背常识，或者用模考检验一下成果。</p><button class="btn gold" data-go="#/exam">去模考成绩</button>';
    }
    h += '</div>' +
      '<div class="hb-right">' +
      '<div class="hb-stat"><b>' + all.length + '</b><span>门课程</span></div>' +
      '<div class="hb-stat"><b>' + total + '</b><span>讲</span></div>' +
      '<div class="hb-stat"><b>' + done + '</b><span>讲已学完</span></div>' +
      '<div class="hb-stat"><b>' + U.fmtMin(PG.stats.classMinutes()).replace(' 分钟', '') + '</b><span>累计上课（' + (PG.stats.classMinutes() < 60 ? '分钟' : '小时/分') + '）</span></div>' +
      '</div>' +
      (total ? '<div class="hb-prog"><i style="width:' + Math.round(done / total * 100) + '%"></i></div>' : '') +
      '</section>' +

      renderExtCourses(el) +

      '<div class="filter-row">' + CATS.map(function (c) {
        var n = c === '全部' ? all.length : all.filter(function (x) { return x.cat === c; }).length;
        return '<button class="filter-chip' + (CV.filter === c ? ' active' : '') + '" data-filter="' + c + '">' + CAT_LABEL[c] + '<span>' + n + '</span></button>';
      }).join('') + '</div>' +

      '<div class="course-grid">';
    if (!list.length) {
      h += '<div class="empty-box"><div class="empty-ico">📗</div><h3>还没有自己的课程</h3><p>把 Word（.docx）、Markdown、txt 讲义或一段文字导入，系统会自动切成“讲 → 页”，并为每一页生成攀老师的讲稿。</p><button class="btn primary" data-new>+ 新建课程 / 导入讲义</button></div>';
    }
    list.forEach(function (c) {
      var pr = courseProgress(c);
      var pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;
      h += '<article class="course-card" data-go="#/class/c/' + esc(c.id) + '" style="--c:' + esc(c.color || '#2f5d50') + '">' +
        '<div class="cc-top"><span class="cc-icon">' + c.icon + '</span><span class="cc-cat">' + esc(CAT_LABEL[c.cat] || c.cat) + '</span>' +
        (c.custom ? '<button class="cc-del" data-del-course="' + esc(c.id) + '" title="删除这门课程">' + PG.icon('trash') + '</button>' : '') + '</div>' +
        '<h3 class="cc-title">' + esc(c.title) + '</h3>' +
        '<p class="cc-sub">' + esc(c.sub || '') + '</p>' +
        '<div class="cc-tags">' + (c.tags || []).map(function (t) { return '<span class="tag tag-plain">' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<p class="cc-desc">' + esc(c.desc || '') + '</p>' +
        '<div class="cc-prog"><div class="cc-bar"><i style="width:' + pct + '%"></i></div><span>' + pr.done + ' / ' + pr.total + ' 讲</span></div>' +
        '<div class="cc-foot"><span>' + c.lessons.length + ' 讲 · 约 ' + estMinutes(c) + ' 分钟</span><span class="cc-go">' + (pr.started ? '继续学习' : '进入课程') + ' →</span></div>' +
        '</article>';
    });
    h += '</div></div>';
    el.innerHTML = h;

    U.on(el, 'click', '[data-go]', function (e, t) { if (e.target.closest('[data-del-course]')) return; location.hash = t.getAttribute('data-go'); });
    U.on(el, 'click', '[data-filter]', function (e, t) { CV.filter = t.getAttribute('data-filter'); renderHall(el); });
    U.on(el, 'click', '[data-del-course]', function (e, t) {
      e.stopPropagation();
      var id = t.getAttribute('data-del-course');
      PG.confirm('删除这门自己导入的课程？课程进度和笔记会保留，但无法再进入。', { okText: '删除课程', danger: true, title: '删除课程' }).then(function (ok) {
        if (!ok) return;
        st.customCourses = st.customCourses.filter(function (x) { return x.id !== id; });
        PG.store.save(); PG.toast('已删除课程', 'ok'); renderHall(el);
      });
    });
    var openNew = function (e) { if (e) e.stopPropagation(); openNewCourseModal(); };
    var nb = U.$('#new-course', el); if (nb) nb.addEventListener('click', openNew);
    U.on(el, 'click', '[data-new]', openNew);
    bindExtCourses(el);
  }

  function estMinutes(c) {
    var chars = 0;
    c.lessons.forEach(function (l) { l.slides.forEach(function (s) { chars += (s.say || '').length; }); });
    return Math.max(3, Math.round(chars / 230));
  }

  /* =====================================================================
     课程详情
     ===================================================================== */
  function renderCourse(el, cid) {
    var c = PG.courses.byId(cid);
    if (!c) { PG.toast('课程不存在'); location.hash = '#/class'; return; }
    var pr = courseProgress(c), prog = PG.store.state.lessonProg || {};
    var firstUndone = c.lessons.filter(function (l) { return !(prog[l.id] && prog[l.id].status === 'done'); })[0] || c.lessons[0];
    var qTotal = c.lessons.reduce(function (s, l) { return s + quizCountOf(c, l); }, 0);

    var h = '<div class="view classroom course-detail" style="--c:' + esc(c.color) + '">' +
      '<div class="crumb"><a href="#/class">← 课堂</a><span>/</span><span>' + esc(c.title) + '</span></div>' +
      '<section class="cd-hero" style="--c:' + esc(c.color) + '">' +
      '<div class="cd-icon">' + c.icon + '</div>' +
      '<div class="cd-info"><div class="cd-cat">' + esc(CAT_LABEL[c.cat] || c.cat) + ' · 讲师 ' + esc(c.teacher || '攀老师') + '</div>' +
      '<h1>' + esc(c.title) + '</h1><p class="cd-sub">' + esc(c.sub || '') + '</p><p class="cd-desc">' + esc(c.desc || '') + '</p>' +
      '<div class="cd-meta"><span>' + c.lessons.length + ' 讲</span><span>约 ' + estMinutes(c) + ' 分钟</span><span>随堂题 ' + qTotal + ' 道</span><span>已学完 ' + pr.done + ' / ' + pr.total + ' 讲</span></div>' +
      '<div class="cd-actions"><button class="btn primary" data-go="#/room/' + esc(c.id) + '/' + esc(firstUndone.id) + '">' + PG.icon('play') + (pr.started ? '从「' + esc(shortTitle(firstUndone.title)) + '」继续' : '从第 1 讲开始上课') + '</button>' +
      (c.custom ? '<button class="btn ghost danger-text" id="del-course">' + PG.icon('trash') + '删除课程</button>' : '') + '</div></div>' +
      '</section>' +
      '<section class="card lesson-list-card"><div class="card-head"><div><h2 class="card-title">课程目录</h2><p class="card-sub">点任意一讲进入教室，黑板上会显示这一讲的板书</p></div></div><ol class="lesson-list">';
    c.lessons.forEach(function (l, i) {
      var p = prog[l.id];
      var status = p && p.status === 'done' ? 'done' : (p ? 'doing' : 'new');
      var statusTxt = { done: '已学完', doing: '学习中', 'new': '未开始' }[status];
      h += '<li class="lesson-row" data-go="#/room/' + esc(c.id) + '/' + esc(l.id) + '">' +
        '<span class="lr-no' + (status === 'done' ? ' done' : '') + '">' + (status === 'done' ? '✓' : (i + 1)) + '</span>' +
        '<div class="lr-main"><div class="lr-title">' + esc(l.title) + '</div><div class="lr-meta">' + l.slides.length + ' 页板书 · ' + quizCountOf(c, l) + ' 道随堂题' + (p && p.seconds ? ' · 已学 ' + Math.round(p.seconds / 60) + ' 分钟' : '') + '</div></div>' +
        '<span class="lr-status ' + status + '">' + statusTxt + '</span>' +
        '<span class="lr-go">' + (status === 'new' ? '去上课' : (status === 'done' ? '复习' : '继续')) + ' →</span>' +
        '</li>';
    });
    h += '</ol></section></div>';
    el.innerHTML = h;
    U.on(el, 'click', '[data-go]', function (e, t) { location.hash = t.getAttribute('data-go'); });
    var dc = U.$('#del-course', el);
    if (dc) dc.addEventListener('click', function () {
      PG.confirm('删除这门自己导入的课程？', { okText: '删除课程', danger: true, title: '删除课程' }).then(function (ok) {
        if (!ok) return;
        PG.store.state.customCourses = PG.store.state.customCourses.filter(function (x) { return x.id !== cid; });
        PG.store.save(); PG.toast('已删除课程', 'ok'); location.hash = '#/class';
      });
    });
  }
  function shortTitle(t) { return String(t).replace(/^第 \d+ 讲 · /, '').slice(0, 14); }

  /* =====================================================================
     教室
     ===================================================================== */
  function teacherSvg() {
    return '<svg class="teacher-svg" viewBox="0 0 180 190" aria-hidden="true">' +
      '<ellipse cx="90" cy="184" rx="62" ry="7" fill="rgba(0,0,0,.22)"/>' +
      '<path d="M20 190c0-38 30-55 70-55s70 17 70 55z" fill="#2f5d50"/>' +
      '<path d="M90 136l-19 20 19 34 19-34z" fill="#fbf4e4"/>' +
      '<path d="M71 156l19-20 7 11-13 43z" fill="#24493f"/>' +
      '<path d="M109 156l-19-20-7 11 13 43z" fill="#24493f"/>' +
      '<rect x="79" y="112" width="22" height="30" rx="10" fill="#eec3a4"/>' +
      '<circle cx="92" cy="30" r="17" fill="#2a211d"/>' +
      '<path d="M38 80c0-34 22-56 52-56s52 22 52 56c0 12-4 22-10 30H48c-6-8-10-18-10-30z" fill="#2a211d"/>' +
      '<ellipse cx="90" cy="88" rx="37" ry="39" fill="#f8dcc3"/>' +
      '<path d="M53 76c6-22 21-35 37-35s31 13 37 35c-10-9-22-15-37-15s-27 6-37 15z" fill="#2a211d"/>' +
      '<g class="flower" transform="translate(121,30)">' +
      '<circle cx="0" cy="-8" r="6" fill="#d94f3a"/><circle cx="7.6" cy="-2.5" r="6" fill="#d94f3a"/><circle cx="4.7" cy="6.5" r="6" fill="#d94f3a"/><circle cx="-4.7" cy="6.5" r="6" fill="#d94f3a"/><circle cx="-7.6" cy="-2.5" r="6" fill="#d94f3a"/><circle cx="0" cy="0" r="3.6" fill="#f3c34d"/></g>' +
      '<path d="M63 75q8-6 17-2" stroke="#2a211d" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<path d="M100 73q9-4 17 2" stroke="#2a211d" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<circle cx="71" cy="90" r="12.5" fill="rgba(255,255,255,.28)" stroke="#3a2f2a" stroke-width="2.4"/>' +
      '<circle cx="109" cy="90" r="12.5" fill="rgba(255,255,255,.28)" stroke="#3a2f2a" stroke-width="2.4"/>' +
      '<path d="M83.5 90h13" stroke="#3a2f2a" stroke-width="2.4"/>' +
      '<circle class="eye" cx="71" cy="90" r="3.4" fill="#2a211d"/><circle class="eye" cx="109" cy="90" r="3.4" fill="#2a211d"/>' +
      '<ellipse cx="57" cy="104" rx="7" ry="4" fill="#f29b8b" opacity=".55"/><ellipse cx="123" cy="104" rx="7" ry="4" fill="#f29b8b" opacity=".55"/>' +
      '<ellipse class="mouth" cx="90" cy="110" rx="7.5" ry="2.6" fill="#c0564a"/>' +
      '</svg>';
  }

  function chunkText(t) { return String(t || '').split(/\n|\s*\|\s*/).join(' ').trim(); }

  function blockHtml(b, si, bi) {
    if (!b || !b.t) return '';
    if (b.t === 'p') return '<p class="ch-p">' + esc(b.text) + '</p>';
    if (b.t === 'b') return '<ul class="ch-ul">' + b.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (b.t === 'num') return '<ol class="ch-ol">' + b.items.map(function (x, i) { return '<li><span class="ch-n">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>'; }).join('') + '</ol>';
    if (b.t === 'table') {
      var cols = (b.head || []).length;
      var colg = '';
      if (b.w && b.w.length === cols) colg = '<colgroup>' + b.w.map(function (w) { return '<col style="width:' + w + '%">'; }).join('') + '</colgroup>';
      var masked = b.maskCol != null;
      var head = '<thead><tr>' + (b.head || []).map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead>';
      var body = '<tbody>' + b.rows.map(function (r) {
        return '<tr>' + r.map(function (x, ci) { return '<td>' + (masked && ci === b.maskCol ? '<span class="mask-cell">' + esc(x) + '</span>' : esc(x)) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody>';
      return '<div class="ch-table-wrap"><table class="ch-table' + (b.compact ? ' compact' : '') + '">' + colg + head + body + '</table></div>';
    }
    if (b.t === 'cards') return '<div class="ch-cards' + (b.items.length > 4 ? ' many' : '') + '">' + b.items.map(function (x) { return '<div class="ch-card"><div class="ch-card-k">' + esc(x.k) + '</div><div class="ch-card-v">' + esc(x.v) + '</div></div>'; }).join('') + '</div>';
    if (b.t === 'formula') return '<div class="ch-formulas">' + b.items.map(function (x) { return '<div class="ch-formula"><div class="ch-f-name">' + esc(x.n) + '</div><div class="ch-f-body">' + esc(x.f) + '</div>' + (x.note ? '<div class="ch-f-note">' + esc(x.note) + '</div>' : '') + '</div>'; }).join('') + '</div>';
    if (b.t === 'note') {
      return '<div class="ch-note tone-' + (b.tone || 'tip') + '">' + (b.label ? '<span class="ch-note-label">' + esc(b.label) + '</span>' : '') + '<span class="ch-note-text">' + esc(b.text) + '</span></div>';
    }
    if (b.t === 'quote') return '<blockquote class="ch-quote"><div class="ch-q-mark">“</div><p>' + esc(b.text) + '</p>' + (b.from ? '<cite>—— ' + esc(b.from) + '</cite>' : '') + '</blockquote>';
    if (b.t === 'mnemonic') return '<div class="ch-mn"><span class="ch-mn-tag">口诀</span>' + esc(b.text) + '</div>';
    if (b.t === 'ex') {
      var key = si + '-' + bi, s = CV.exState[key] || {};
      var answered = s.sel != null;
      return '<div class="ch-ex" data-ex="' + key + '">' +
        '<div class="ch-ex-q"><span class="ch-ex-tag">练一练</span>' + esc(b.q) + '</div>' +
        '<div class="ch-ex-opts">' + b.opts.map(function (o, i) {
          var cls = '';
          if (answered) { if (i === b.a) cls = ' right'; else if (s.sel === i) cls = ' wrong'; }
          return '<button class="ch-opt' + cls + '" data-opt="' + i + '"><b>' + 'ABCD'[i] + '</b><span>' + esc(o) + '</span></button>';
        }).join('') + '</div>' +
        '<div class="ch-ex-bar">' + (answered || s.rev ? '' : '<button class="ch-reveal" data-reveal="1">看答案</button>') +
        '<span class="ch-ex-verdict">' + (!answered && !s.rev ? '' : (answered ? (s.sel === b.a ? '✓ 答对了！' : '✗ 选 ' + 'ABCD'[s.sel] + '，正确答案是 ' + 'ABCD'[b.a]) : '答案：' + 'ABCD'[b.a])) + '</span></div>' +
        ((answered || s.rev) ? '<div class="ch-ex-ex"><b>解析</b>　' + esc(b.ex || '') + '</div>' : '') +
        '</div>';
    }
    return '';
  }

  function slideHtml(slide, si) {
    var links = (slide.links || []).map(function (x) {
      return '<a class="ch-src-link" href="' + esc(x.url) + '" target="_blank" rel="noopener">阅读原文：' + esc(x.title) + ' ↗</a>';
    }).join('');
    var h = '<div class="ch-slide">' +
      '<div class="ch-head"><span class="ch-kicker">' + esc(CV.courseShort || '板书') + '</span><h2 class="ch-title">' + esc(slide.h) + '</h2></div>' +
      (links ? '<div class="ch-src-links">' + links + '</div>' : '') +
      '<div class="ch-blocks">' + (slide.blocks || []).map(function (b, bi) { return blockHtml(b, si, bi); }).join('') + '</div>' +
      '</div>';
    return h;
  }

  function renderRoomShell(el, course, lesson) {
    var idx = 0;
    for (var i = 0; i < course.lessons.length; i++) if (course.lessons[i].id === lesson.id) idx = i;
    var options = course.lessons.map(function (l, i) {
      return '<option value="' + esc(l.id) + '"' + (l.id === lesson.id ? ' selected' : '') + '>第 ' + (i + 1) + ' 讲 · ' + esc(shortTitle(l.title)) + '</option>';
    }).join('');
    var hasZh = PG.tts.hasZh();
    var st = PG.store.state;

    el.innerHTML = '<div class="view room" id="room">' +
      '<div class="room-top">' +
      '<button class="btn ghost sm" id="room-back">' + PG.icon('left') + '课程目录</button>' +
      '<div class="room-title"><span class="rt-course">' + course.icon + ' ' + esc(course.title) + '</span><span class="rt-sep">/</span><span class="rt-lesson" id="rt-lesson">' + esc(lesson.title) + '</span></div>' +
      '<div class="room-top-right">' +
      '<select id="lesson-select" title="切换讲次">' + options + '</select>' +
      '<span class="pill" id="page-pill">1 / ' + lesson.slides.length + '</span>' +
      '<button class="icon-btn" id="toggle-side" title="收起 / 展开侧栏">' + PG.icon('more') + '</button>' +
      '</div></div>' +

      '<div class="room-main" id="room-main">' +
      '<div class="stage-col">' +
      '<div class="stage" id="stage">' +
      '<div class="board-frame"><div class="board" id="board"><div class="board-inner" id="board-inner"></div></div>' +
      '<div class="chalk-tray"><span class="chalk c1"></span><span class="chalk c2"></span><span class="chalk c3"></span><span class="eraser"></span></div></div>' +
      '<div class="teacher" id="teacher"><div class="teacher-body">' + teacherSvg() + '</div><div class="teacher-tag">攀老师</div></div>' +
      '<div class="subtitle" id="subtitle"><span class="sub-name">攀老师</span><span class="sub-text" id="sub-text">点击下方「老师讲课」，攀老师会逐页板书讲解，并同步显示字幕。</span><span class="sub-flag" id="sub-flag"></span></div>' +
      '<div class="stage-done" id="stage-done" hidden></div>' +
      '</div>' +

      '<div class="controls" id="controls">' +
      '<button class="ctrl-btn" id="c-prev" title="上一页（←）">' + PG.icon('left') + '</button>' +
      '<button class="btn primary c-play" id="c-play"></button>' +
      '<button class="ctrl-btn" id="c-next" title="下一页（→）">' + PG.icon('right') + '</button>' +
      '<div class="ctrl-dots" id="c-dots"></div>' +
      '<div class="ctrl-right">' +
      '<button class="ctrl-chip" id="c-mask" title="遮住答案列，先自己背一遍">' + PG.icon('eye') + '遮住自测</button>' +
      '<label class="ctrl-select">语速<select id="c-rate">' + [0.8, 1, 1.25, 1.5, 1.75, 2].map(function (r) { return '<option value="' + r + '"' + ((+st.settings.rate || 1) === r ? ' selected' : '') + '>' + r + '×</option>'; }).join('') + '</select></label>' +
      '<label class="ctrl-select">声音<select id="c-voice" title="老师的声音">' + voiceOptions(hasZh, st.settings.voice) + '</select></label>' +
      '<button class="ctrl-chip' + (st.settings.autoNext !== false ? ' on' : '') + '" id="c-autonext" title="一页讲完自动翻到下一页">连播</button>' +
      '<button class="ctrl-chip" id="c-done" title="手动标记本讲已学完">标记学完</button>' +
      '</div></div>' +
      '<div class="tts-hint" id="tts-hint"' + (hasZh ? ' hidden' : '') + '>未检测到中文语音：攀老师将以「字幕模式」讲课。想听真人语音，建议用 Edge 浏览器打开（自带“晓晓 / 云希”等中文语音）。</div>' +
      '</div>' +

      '<aside class="room-side" id="room-side">' +
      '<div class="side-tabs" id="side-tabs">' +
      ['toc', 'quiz', 'qa', 'notes'].map(function (k) {
        var label = { toc: '目录', quiz: '随堂测', qa: '答疑', notes: '笔记' }[k];
        return '<button class="side-tab" data-panel="' + k + '">' + label + '</button>';
      }).join('') +
      '</div>' +
      '<div class="side-body" id="side-body"></div>' +
      '</aside>' +
      '</div>' +

      '<div class="room-foot">快捷键：空格 播放 / 暂停　← → 翻页。学习时长会自动记入自习室统计；答错的随堂题会自动进入错题本。</div>' +
      '</div>';
  }

  function voiceOptions(hasZh, current) {
    var vs = PG.tts.voices;
    if (!vs.length) return '<option value="">字幕模式</option>';
    if (!current) current = vs[0].name;
    return vs.map(function (v) { return '<option value="' + esc(v.name) + '"' + (v.name === current ? ' selected' : '') + '>' + esc(prettyVoice(v.name)) + '</option>'; }).join('');
  }
  function prettyVoice(n) {
    return String(n).replace(/^Microsoft\s+/i, '').replace(/\s*-\s*Chinese.*$/i, '').replace(/\s*Online.*$/i, '').replace(/\s*\(Natural\)/i, ' 自然').replace(/\s*\(.*?\)/, '').trim();
  }

  function enterRoom(el, cid, lid) {
    var course = PG.courses.byId(cid);
    if (!course) { PG.toast('没有找到这门课程'); location.hash = '#/class'; return; }
    var lesson = PG.courses.lesson(course, lid) || course.lessons[0];
    stopRoom();
    CV.active = true; CV.courseId = course.id; CV.lessonId = lesson.id; CV.courseShort = course.title.split(' · ')[0];
    CV.playing = false; CV.paused = false; CV.sayToken = (CV.sayToken || 0) + 1; CV.exState = {}; CV.quiz = null; CV.qa = { list: [], busy: false };
    CV.sessionSec = 0; CV.committedSec = 0; CV.panel = CV.panel || 'toc'; CV.mask = false;
    var prog = progOf(lesson.id);
    prog.lastAt = Date.now();
    var startAt = 0;
    if (CV.pendingJump && CV.pendingJump.courseId === course.id && CV.pendingJump.lessonId === lesson.id) { startAt = CV.pendingJump.slide || 0; CV.pendingJump = null; }
    else if (prog.status !== 'done' && prog.slide && prog.slide < lesson.slides.length) startAt = prog.slide;
    CV.slide = U.clamp(startAt, 0, lesson.slides.length - 1);
    CV.lessonKey = course.id + '/' + lesson.id;
    PG.store.save();

    renderRoomShell(el, course, lesson);
    bindRoom(el, course, lesson);
    renderSlide(el, false);
    renderPanel(el);
    renderControlsState(el);
    PG.tts.onVoices(function () {
      var room = document.getElementById('room'); if (!room) return;
      var hasZh = PG.tts.hasZh(), sel = U.$('#c-voice', room), hint = U.$('#tts-hint', room);
      if (sel) sel.innerHTML = voiceOptions(hasZh, PG.store.state.settings.voice);
      if (hint) hint.hidden = hasZh;
    });
  }

  function stopRoom() {
    if (!CV.active) return;
    CV.sayToken = (CV.sayToken || 0) + 1;
    try { PG.tts.stop(); } catch (e) { }
    clearInterval(CV.timerId);
    if (CV._keyHandler) document.removeEventListener('keydown', CV._keyHandler);
    commitSession(true);
    CV.active = false; CV.playing = false; CV.paused = false; CV.lessonKey = '';
    var t = U.$('#teacher'); if (t) t.classList.remove('speaking');
  }

  function commitSession(silent) {
    if (!CV.active) return;
    var sec = CV.sessionSec - CV.committedSec;
    var mins = Math.floor(sec / 60);
    if (mins >= 1) {
      var c = curCourse(), l = curLesson();
      PG.stats.addSession('class', mins, (c ? c.title : '课堂') + ' · ' + (l ? l.title : ''), U.ymd());
      var p = progOf(CV.lessonId); p.seconds = (p.seconds || 0) + mins * 60;
      CV.committedSec += mins * 60;
      PG.store.save();
    }
  }

  /* ---------------- 翻页 / 渲染 ---------------- */
  function renderSlide(el, animate) {
    var c = curCourse(), l = curLesson();
    if (!c || !l) return;
    var slide = l.slides[CV.slide];
    var inner = U.$('#board-inner', el), board = U.$('#board', el);
    if (!inner) return;
    inner.innerHTML = slideHtml(slide, CV.slide);
    inner.classList.toggle('masked', !!CV.mask && !!slide.maskable);
    if (animate !== false) { inner.classList.remove('ch-in'); void inner.offsetWidth; inner.classList.add('ch-in'); }
    if (board) board.scrollTop = 0;
    var pill = U.$('#page-pill', el); if (pill) pill.textContent = (CV.slide + 1) + ' / ' + l.slides.length;
    var dots = U.$('#c-dots', el);
    if (dots) {
      dots.innerHTML = l.slides.map(function (s, i) {
        return '<button class="ctrl-dot' + (i === CV.slide ? ' active' : '') + (i < CV.slide ? ' passed' : '') + '" data-dot="' + i + '" title="' + esc(s.h) + '"><span>' + (i + 1) + '</span><em>' + esc(s.h) + '</em></button>';
      }).join('');
      var act = dots.querySelector('.active'); if (act && act.scrollIntoView) { try { act.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { } }
    }
    var maskBtn = U.$('#c-mask', el);
    if (maskBtn) { maskBtn.hidden = !slide.maskable; maskBtn.classList.toggle('on', !!CV.mask); }
    var prog = progOf(l.id); prog.slide = CV.slide; if (prog.status !== 'done') prog.status = 'doing';
    PG.store.save();
    var doneOverlay = U.$('#stage-done', el); if (doneOverlay && !CV.doneShown) doneOverlay.hidden = true;
    CV.doneShown = false;
    if (!CV.playing) setSubtitle('', 'idle', '点击下方「老师讲课」，攀老师会逐页板书讲解，并同步显示字幕。');
    if (CV.panel === 'toc') renderPanel(el);
  }

  function go(idx, opts) {
    opts = opts || {};
    var el = U.$('#view'); var l = curLesson(); if (!l) return;
    idx = U.clamp(idx, 0, l.slides.length - 1);
    var changed = idx !== CV.slide;
    CV.slide = idx;
    renderSlide(el, true);
    if (CV.playing) { if (changed || opts.restart) speakSlide(); }
    else { PG.tts.stop(); CV.paused = false; renderControlsState(el); }
    if (changed && CV.playing) CV.sayToken = CV.sayToken; // speakSlide 内部会自增 token
  }

  function renderControlsState(el) {
    el = el || U.$('#room'); if (!el) return;
    var play = U.$('#c-play', el);
    if (play) {
      var txt = CV.playing ? (CV.paused ? '继续讲课' : '暂停讲解') : '老师讲课';
      play.innerHTML = (CV.playing && !CV.paused ? PG.icon('pause') : PG.icon('play')) + '<span>' + txt + '</span>';
      play.classList.toggle('gold', CV.playing && !CV.paused);
    }
    var t = U.$('#teacher'); if (t) { t.classList.toggle('speaking', !!(CV.playing && !CV.paused)); t.classList.toggle('paused', !!(CV.playing && CV.paused)); }
    var an = U.$('#c-autonext', el); if (an) an.classList.toggle('on', PG.store.state.settings.autoNext !== false);
    var prev = U.$('#c-prev', el), next = U.$('#c-next', el), l = curLesson();
    if (prev) prev.disabled = CV.slide <= 0;
    if (next) next.disabled = !l || CV.slide >= l.slides.length - 1;
  }

  function setSubtitle(text, state, hint) {
    var sub = document.getElementById('subtitle'), stx = document.getElementById('sub-text'), flag = document.getElementById('sub-flag');
    if (!sub || !stx) return;
    sub.classList.toggle('speaking', state === 'speaking');
    if (state === 'idle') { stx.textContent = hint || '点击「老师讲课」开始。'; stx.classList.add('hint'); if (flag) flag.textContent = ''; return; }
    stx.classList.remove('hint');
    if (text != null) stx.textContent = text;
    if (flag) flag.textContent = (PG.tts.hasZh() ? '' : '字幕模式');
  }
  function setTeacher(state) {
    var t = document.getElementById('teacher'); if (!t) return;
    t.classList.toggle('speaking', state === 'speaking');
    t.classList.toggle('happy', state === 'happy');
    t.classList.remove('paused');
  }

  /* ---------------- 讲课 ---------------- */
  function speakSlide() {
    var l = curLesson(); if (!l) return;
    var slide = l.slides[CV.slide];
    var st = PG.store.state;
    CV.playing = true; CV.paused = false;
    var tk = ++CV.sayToken;
    PG.tts.stop();
    // stop() 也会自增 token，这里重新取当前值
    tk = CV.sayToken = tk + 1;
    setTeacher('speaking');
    setSubtitle('', 'speaking');
    renderControlsState();
    var text = slide.say || ('同学们，这一页我们看「' + slide.h + '」。' + chunkText(plainText(slide)).slice(0, 200));
    PG.tts.speak(text, {
      rate: +st.settings.rate || 1, voice: st.settings.voice || '',
      onChunk: function (i, chunk) { if (tk !== CV.sayToken) return; setSubtitle(chunk, 'speaking'); },
      onEnd: function () {
        if (tk !== CV.sayToken) return;
        onSlideEnd(tk);
      }
    });
  }
  function plainText(slide) {
    var out = [];
    (slide.blocks || []).forEach(function (b) {
      if (b.t === 'p') out.push(b.text);
      else if (b.t === 'b' || b.t === 'num') out.push(b.items.join('；'));
      else if (b.t === 'mnemonic' || b.t === 'quote') out.push(b.text);
    });
    return out.join(' ');
  }
  function onSlideEnd(tk) {
    var l = curLesson(); if (!l) return;
    setTeacher('idle');
    var flag = document.getElementById('sub-flag'); if (flag && !PG.tts.hasZh()) flag.textContent = '字幕模式';
    if (!CV.playing) return;
    var isLast = CV.slide >= l.slides.length - 1;
    if (PG.store.state.settings.autoNext !== false) {
      if (!isLast) {
        setSubtitle('', 'idle', '本页讲完了，马上进入下一页…');
        setTimeout(function () { if (tk === CV.sayToken && CV.playing) go(CV.slide + 1); }, 650);
      } else {
        finishLesson(true);
      }
    } else {
      CV.paused = false; CV.playing = false; CV.sayToken++;
      setSubtitle('', 'idle', isLast ? '最后一页讲完了。点「标记学完」或做随堂测检验一下。' : '本页讲完了，点「下一页」继续，或再点「老师讲课」重听。');
      renderControlsState();
    }
  }

  function finishLesson(auto) {
    var c = curCourse(), l = curLesson(); if (!c || !l) return;
    CV.playing = false; CV.paused = false; CV.sayToken++;
    try { PG.tts.stop(); } catch (e) { }
    setTeacher('happy');
    var prog = progOf(l.id); prog.status = 'done'; prog.slide = CV.slide; prog.lastAt = Date.now();
    PG.store.save();
    commitSession();
    renderControlsState();
    var overlay = document.getElementById('stage-done'), el = document.getElementById('view');
    if (!overlay) return;
    var idx = c.lessons.indexOf(l), nl = c.lessons[idx + 1];
    var qn = quizCountOf(c, l);
    overlay.hidden = false; CV.doneShown = true;
    overlay.innerHTML = '<div class="done-card">' +
      '<div class="done-badge">🎓</div>' +
      '<h3>本讲讲完了！</h3>' +
      '<p class="done-title">' + esc(l.title) + '</p>' +
      '<div class="done-stats"><span>已学 ' + Math.max(1, Math.round((prog.seconds || 0) / 60 + (CV.sessionSec - CV.committedSec) / 60)) + ' 分钟</span><span>随堂题 ' + qn + ' 道</span>' + (auto ? '<span>已自动标记为「已学完」</span>' : '') + '</div>' +
      '<div class="done-actions">' +
      '<button class="btn ghost sm" data-done-act="toc">看目录</button>' +
      (qn ? '<button class="btn soft sm" data-done-act="quiz">做随堂测（' + qn + '）</button>' : '') +
      (nl ? '<button class="btn primary sm" data-done-act="next">下一讲：' + esc(shortTitle(nl.title)) + ' →</button>' : '<button class="btn primary sm" data-done-act="back">回到课程目录</button>') +
      '</div></div>';
    setSubtitle('', 'idle', '这一讲讲完了！' + (qn ? '点右边「随堂测」检验一下，答错的题会自动进错题本。' : ''));
    PG.toast('已学完：' + shortTitle(l.title), 'ok');
  }

  /* ---------------- 绑定教室事件 ---------------- */
  function bindRoom(el, course, lesson) {
    var st = PG.store.state;

    U.$('#room-back', el).addEventListener('click', function () { location.hash = '#/class/c/' + course.id; });
    U.$('#lesson-select', el).addEventListener('change', function (e) { location.hash = '#/room/' + course.id + '/' + e.target.value; });
    U.$('#toggle-side', el).addEventListener('click', function () {
      var main = U.$('#room-main', el); main.classList.toggle('no-side');
    });

    // 控制条
    U.$('#c-prev', el).addEventListener('click', function () { go(CV.slide - 1); });
    U.$('#c-next', el).addEventListener('click', function () { go(CV.slide + 1); });
    U.$('#c-play', el).addEventListener('click', togglePlay);
    U.$('#c-rate', el).addEventListener('change', function (e) {
      st.settings.rate = +e.target.value; PG.store.save();
      if (CV.playing && !CV.paused) { PG.tts.stop(); speakSlide(); }
    });
    U.$('#c-voice', el).addEventListener('change', function (e) {
      st.settings.voice = e.target.value; PG.store.save();
      PG.toast(st.settings.voice ? '老师声音已切换，下一页生效' : '当前为字幕模式');
    });
    U.$('#c-autonext', el).addEventListener('click', function () {
      st.settings.autoNext = st.settings.autoNext === false ? true : false; PG.store.save(); renderControlsState(el);
      PG.toast(st.settings.autoNext ? '连播已开启：一页讲完自动翻页' : '连播已关闭：讲完一页会停下等你翻页');
    });
    U.$('#c-mask', el).addEventListener('click', function () {
      CV.mask = !CV.mask;
      var slide = curLesson().slides[CV.slide];
      var inner = U.$('#board-inner', el); if (inner) inner.classList.toggle('masked', CV.mask && !!slide.maskable);
      this.classList.toggle('on', CV.mask);
      PG.toast(CV.mask ? '已遮住答案列：先自己背一遍，再点一次显示' : '已显示答案');
    });
    U.$('#c-done', el).addEventListener('click', function () { finishLesson(false); });

    U.on(el, 'click', '[data-dot]', function (e, b) { go(+b.getAttribute('data-dot')); });

    // 板书内交互（例题 / 遮罩点击）
    U.on(el, 'click', '[data-opt]', function (e, b) {
      var ex = b.closest('.ch-ex'); var key = ex.getAttribute('data-ex');
      var s = CV.exState[key]; if (s && s.sel != null) return;
      CV.exState[key] = { sel: +b.getAttribute('data-opt') };
      renderSlide(U.$('#view'), false);
    });
    U.on(el, 'click', '[data-reveal]', function (e, b) {
      var ex = b.closest('.ch-ex'); var key = ex.getAttribute('data-ex');
      CV.exState[key] = Object.assign({}, CV.exState[key] || {}, { rev: true });
      renderSlide(U.$('#view'), false);
    });
    U.on(el, 'click', '.masked .mask-cell', function (e, t) { t.classList.toggle('peek'); });

    // 完成浮层
    U.on(el, 'click', '[data-done-act]', function (e, b) {
      var act = b.getAttribute('data-done-act');
      var overlay = U.$('#stage-done', el); if (overlay) overlay.hidden = true;
      if (act === 'toc') { CV.doneShown = false; switchPanel(el, 'toc'); }
      else if (act === 'quiz') { CV.doneShown = false; switchPanel(el, 'quiz'); }
      else if (act === 'next') {
        var idx = course.lessons.indexOf(lesson), nl = course.lessons[idx + 1];
        if (nl) location.hash = '#/room/' + course.id + '/' + nl.id; else location.hash = '#/class/c/' + course.id;
      } else location.hash = '#/class/c/' + course.id;
    });

    // 侧栏 tabs
    U.on(el, 'click', '.side-tab', function (e, b) { switchPanel(el, b.getAttribute('data-panel')); });

    // 侧栏内容事件（委托到 side-body）
    var body = U.$('#side-body', el);
    U.on(body, 'click', '[data-jump]', function (e, b) {
      var j = b.getAttribute('data-jump');
      if (j.indexOf('|') > 0) { // 跨讲跳转：cid|lid|slide
        var p = j.split('|'); CV.pendingJump = { courseId: p[0], lessonId: p[1], slide: +p[2] || 0 };
        location.hash = '#/room/' + p[0] + '/' + p[1];
      } else { switchPanel(el, 'toc'); go(+j); }
    });
    U.on(body, 'click', '[data-quiz-opt]', function (e, b) { quizAnswer(el, +b.getAttribute('data-quiz-opt')); });
    U.on(body, 'click', '[data-quiz-next]', function () { quizNext(el); });
    U.on(body, 'click', '[data-quiz-retry]', function () { CV.quiz = null; renderPanel(el); });
    U.on(body, 'click', '[data-qa-chip]', function (e, b) { var inp = U.$('#qa-input', body); if (inp) { inp.value = b.getAttribute('data-qa-chip'); askTeacher(el, inp.value); } });
    U.on(body, 'click', '[data-qa-send]', function () { var inp = U.$('#qa-input', body); if (inp) askTeacher(el, inp.value); });
    U.on(body, 'keydown', '#qa-input', function (e) { if (e.key === 'Enter') { askTeacher(el, e.target.value); } });
    U.on(body, 'click', '[data-open-notes]', function () { switchPanel(el, 'notes'); });
    U.on(body, 'input', '#note-area', U.debounce(function (e) {
      PG.store.state.notes[CV.lessonId] = e.target.value; PG.store.save();
      var hint = U.$('#note-hint', body); if (hint) hint.textContent = '已自动保存 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    }, 350));

    // 快捷键
    if (CV._keyHandler) document.removeEventListener('keydown', CV._keyHandler);
    CV._keyHandler = function (e) {
      if (!CV.active || PG.isModalOpen()) return;
      var tg = e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || e.target.isContentEditable) return;
      if (location.hash.indexOf('#/room/') !== 0) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(CV.slide - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(CV.slide + 1); }
      else if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); togglePlay(); }
    };
    document.addEventListener('keydown', CV._keyHandler);

    // 计时：只在真正讲课时累计
    clearInterval(CV.timerId);
    CV.timerId = setInterval(function () {
      if (!CV.active || !CV.playing || CV.paused) return;
      CV.sessionSec++;
      if (CV.sessionSec - CV.committedSec >= 300) commitSession(); // 每 5 分钟落一次盘
      updateClassTimeUI();
    }, 1000);
    updateClassTimeUI();
  }

  function togglePlay() {
    if (!CV.playing) { speakSlide(); return; }
    if (CV.paused) {
      CV.paused = false; PG.tts.resume();
      setSubtitle(null, 'speaking');
    } else {
      CV.paused = true; PG.tts.pause();
      setSubtitle(null, 'paused');
    }
    renderControlsState();
  }

  function updateClassTimeUI() {
    var elm = document.getElementById('class-time'); if (!elm) return;
    var sec = CV.sessionSec || 0;
    elm.textContent = Math.floor(sec / 60) + ' 分 ' + U.pad(sec % 60) + ' 秒';
  }

  function switchPanel(el, key) {
    CV.panel = key;
    U.$$('.side-tab', el).forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-panel') === key); });
    var main = U.$('#room-main', el); if (main) main.classList.remove('no-side');
    renderPanel(el);
  }

  /* =====================================================================
     侧栏内容：目录 / 随堂测 / 答疑 / 笔记
     ===================================================================== */
  function renderPanel(el) {
    el = el || U.$('#room'); if (!el) return;
    var body = U.$('#side-body', el); if (!body) return;
    var c = curCourse(), l = curLesson(); if (!c || !l) return;
    U.$$('.side-tab', el).forEach(function (t) {
      var k = t.getAttribute('data-panel');
      t.classList.toggle('active', k === CV.panel);
      if (k === 'quiz') { var n = quizCountOf(c, l); t.innerHTML = '随堂测' + (n ? '<i>' + n + '</i>' : ''); }
    });
    if (CV.panel === 'toc') body.innerHTML = tocHtml(c, l);
    else if (CV.panel === 'quiz') body.innerHTML = quizHtml(c, l);
    else if (CV.panel === 'qa') body.innerHTML = qaHtml(c, l);
    else body.innerHTML = notesHtml(l);
    body.scrollTop = body.scrollTop;
    if (CV.panel === 'qa') { var q = U.$('#qa-list', body); if (q) q.scrollTop = q.scrollHeight; }
  }

  function tocHtml(c, l) {
    var p = progOf(l.id);
    var h = '<div class="toc-info"><div class="toc-info-row"><span>本讲</span><b>' + l.slides.length + ' 页板书</b></div>' +
      '<div class="toc-info-row"><span>已学</span><b id="class-time">' + Math.floor((CV.sessionSec || 0) / 60) + ' 分 ' + U.pad((CV.sessionSec || 0) % 60) + ' 秒</b></div>' +
      '<div class="toc-info-row"><span>状态</span><b>' + (p.status === 'done' ? '已学完' : '学习中') + '</b></div></div>' +
      '<ol class="toc-list">';
    l.slides.forEach(function (s, i) {
      h += '<li class="toc-item' + (i === CV.slide ? ' active' : '') + (i < CV.slide ? ' passed' : '') + '" data-jump="' + i + '"><span class="toc-no">' + (i < CV.slide ? '✓' : (i + 1)) + '</span><span class="toc-h">' + esc(s.h) + '</span></li>';
    });
    h += '</ol><div class="toc-tip">' + PG.icon('headphones') + '小提示：边听边在「笔记」里记下口诀和易错点，复习时只看笔记就够。</div>';
    return h;
  }

  function notesHtml(l) {
    var v = (PG.store.state.notes || {})[CV.lessonId] || '';
    return '<div class="notes-wrap"><div class="notes-head"><span>我的课堂笔记</span><span class="note-hint" id="note-hint">自动保存在本机</span></div>' +
      '<textarea id="note-area" placeholder="把攀老师强调的口诀、易错点记在这里…&#10;&#10;例如：&#10;· 增长率 = 增长量 ÷ 基期（分母永远是基期）&#10;· 部分增长率 a > 整体增长率 b → 比重上升">' + esc(v) + '</textarea>' +
      '<div class="notes-foot">笔记按「讲」保存，换一讲会自动切换。共 ' + v.length + ' 字。</div></div>';
  }

  /* ---------- 随堂测 ---------- */
  function buildQuiz(c, l) {
    var list = [];
    if (l.autoQuiz) {
      if (l.autoQuiz.type === 'items') {
        var cat = (window.PG_BANK.changshi || []).filter(function (x) { return x.id === l.autoQuiz.cat; })[0];
        if (!cat) return [];
        U.shuffle(cat.items).slice(0, 5).forEach(function (it) {
          var ds = U.shuffle(cat.items.filter(function (x) { return x.k !== it.k && x.v !== it.v; })).slice(0, 3).map(function (x) { return x.v; });
          var opts = U.shuffle([it.v].concat(ds));
          list.push({ q: '「' + it.k + '」的必背内容是？', opts: opts, a: opts.indexOf(it.v), ex: '考点：' + it.k + '。必背内容：' + it.v });
        });
      } else if (l.autoQuiz.type === 'idiom') {
        var all = window.PG_BANK.idioms || [];
        var pool = all.slice(l.autoQuiz.from || 0, l.autoQuiz.to || all.length);
        U.shuffle(pool).slice(0, 5).forEach(function (w) {
          var ds = U.shuffle(all.filter(function (x) { return x.w !== w.w && x.d !== w.d; })).slice(0, 3).map(function (x) { return x.d; });
          var opts = U.shuffle([w.d].concat(ds));
          list.push({ q: '「' + w.w + '」的意思是？', opts: opts, a: opts.indexOf(w.d), ex: (w.tip ? '提示：' + w.tip + '。' : '') + '释义：' + w.d });
        });
      }
      return list;
    }
    (l.quiz || []).forEach(function (q) { list.push({ q: q.q, opts: q.opts.slice(), a: q.a, ex: q.ex || '', src: '随堂测' }); });
    l.slides.forEach(function (s, si) {
      (s.blocks || []).forEach(function (b) {
        if (b.t === 'ex') list.push({ q: b.q, opts: b.opts.slice(), a: b.a, ex: b.ex || '', src: '第 ' + (si + 1) + ' 页例题', slide: si });
      });
    });
    return list;
  }

  function quizHtml(c, l) {
    if (!CV.quiz) {
      CV.quiz = { list: buildQuiz(c, l), idx: 0, answers: [], done: false, added: 0 };
    }
    var q = CV.quiz, n = q.list.length;
    if (!n) return '<div class="side-empty"><div class="se-ico">📝</div><h4>这一讲没有随堂题</h4><p>自己导入的课程暂时没有随堂测。你可以回到板书，把例题遮住答案自己做一遍。</p></div>';
    if (q.done) {
      var right = q.answers.filter(function (a) { return a.correct; }).length;
      var pct = Math.round(right / n * 100);
      var wrongs = q.answers.filter(function (a) { return !a.correct; });
      var h = '<div class="quiz-result">' +
        '<div class="qr-ring" style="--p:' + pct + '"><div><b>' + right + '</b><span>/ ' + n + '</span></div></div>' +
        '<h4>' + (pct === 100 ? '全对！这一讲稳了 🎉' : (pct >= 60 ? '不错，再把错题过一遍就更好' : '别急，回看板书再听一遍')) + '</h4>' +
        '<p class="qr-sub">正确率 ' + pct + '%' + (wrongs.length ? ' · 已自动记入错题本 ' + q.added + ' 道，可在「错题本」里按错因重做' : '') + '</p>' +
        '<div class="qr-actions"><button class="btn primary sm" data-quiz-retry>再测一次</button>' + (wrongs.length ? '<button class="btn soft sm" data-open-notes>看看笔记</button>' : '') + '</div></div>';
      if (wrongs.length) {
        h += '<div class="qr-review"><div class="qr-review-title">错题回顾</div>';
        wrongs.forEach(function (a) {
          h += '<div class="qr-wrong"><div class="qrw-q">' + esc(a.item.q) + '</div><div class="qrw-a"><span class="bad">你选 ' + 'ABCD'[a.chosen] + '</span><span class="good">正确 ' + 'ABCD'[a.item.a] + '</span></div><div class="qrw-ex">' + esc(a.item.ex || '') + '</div></div>';
        });
        h += '</div>';
      }
      return h;
    }
    var item = q.list[q.idx], ans = q.answers[q.idx];
    var h = '<div class="quiz-wrap">' +
      '<div class="quiz-top"><span class="quiz-no">第 ' + (q.idx + 1) + ' / ' + n + ' 题</span>' + (item.src ? '<span class="quiz-src">' + esc(item.src) + '</span>' : '') + '</div>' +
      '<div class="quiz-bar"><i style="width:' + Math.round(q.idx / n * 100) + '%"></i></div>' +
      '<div class="quiz-q">' + esc(item.q) + '</div>' +
      '<div class="quiz-opts">' + item.opts.map(function (o, i) {
        var cls = '';
        if (ans) { if (i === item.a) cls = ' right'; else if (i === ans.chosen) cls = ' wrong'; }
        return '<button class="quiz-opt' + cls + '" data-quiz-opt="' + i + '"' + (ans ? ' disabled' : '') + '><b>' + 'ABCD'[i] + '</b><span>' + esc(o) + '</span></button>';
      }).join('') + '</div>';
    if (ans) {
      h += '<div class="quiz-fb ' + (ans.correct ? 'ok' : 'bad') + '"><div class="qfb-head">' + (ans.correct ? '✓ 回答正确' : '✗ 回答错误，正确答案是 ' + 'ABCD'[item.a] + '（已记入错题本）') + '</div>' +
        '<div class="qfb-ex">' + esc(item.ex || '') + '</div>' +
        '<div class="qfb-actions">' + (item.slide != null ? '<button class="btn ghost sm" data-jump="' + item.slide + '">回看第 ' + (item.slide + 1) + ' 页</button>' : '') +
        '<button class="btn primary sm" data-quiz-next>' + (q.idx >= n - 1 ? '查看结果' : '下一题') + '</button></div></div>';
    }
    return h + '</div>';
  }

  function quizAnswer(el, optIdx) {
    var q = CV.quiz; if (!q || q.done || q.answers[q.idx]) return;
    var c = curCourse(), l = curLesson(), item = q.list[q.idx];
    var correct = optIdx === item.a;
    q.answers[q.idx] = { chosen: optIdx, correct: correct, item: item };
    if (!correct) {
      // 自动记入错题本（同题干未掌握的不重复记）
      var st = PG.store.state;
      var dup = st.wrongs.some(function (w) { return w.stem === item.q && !w.mastered; });
      if (!dup) {
        st.wrongs.unshift({
          id: U.uid('w'), date: U.ymd(), module: c.module || '其他', point: shortTitle(l.title),
          stem: item.q, myAns: 'ABCD'[optIdx] + '. ' + item.opts[optIdx], rightAns: 'ABCD'[item.a] + '. ' + item.opts[item.a],
          reason: '知识点不会', analysis: item.ex || '', src: c.title + ' · ' + shortTitle(l.title), mastered: false, redos: 0
        });
        q.added = (q.added || 0) + 1;
        PG.store.save();
      }
    }
    renderPanel(el);
  }
  function quizNext(el) {
    var q = CV.quiz; if (!q) return;
    if (q.idx >= q.list.length - 1) { q.done = true; renderPanel(el); if (q.added) PG.toast('答错的 ' + q.added + ' 道题已自动记入错题本', 'ok'); }
    else { q.idx++; renderPanel(el); }
  }

  /* ---------- 答疑（基于讲义原文检索） ---------- */
  var STOP = ['怎么', '什么', '如何', '为什么', '请问', '老师', '一下', '可以', '这个', '那个', '的是', '是不', '不是', '有没有', '帮我', '讲讲', '解释', '意思', '我们', '应该', '怎样', '哪些', '哪个', '吗', '呢', '啊', '吧', '的', '了', '是', '和', '与', '在', '有', '就', '都', '要', '会', '我', '你', '他', '它', '这', '那', '请', '问', '说', '讲'];
  function bigrams(text) {
    var s = String(text || '').replace(/[\s，。！？、；：""''（）()《》【】\[\].,!?;:\-—·]/g, '');
    STOP.forEach(function (w) { s = s.split(w).join(' '); });
    s = s.replace(/\s+/g, '');
    var out = [];
    for (var i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    // 去重
    return out.filter(function (x, i) { return out.indexOf(x) === i; });
  }
  function slidePlain(s) {
    var t = s.h + ' ' + (s.say || '');
    (s.blocks || []).forEach(function (b) {
      if (b.t === 'p') t += ' ' + b.text;
      else if (b.t === 'b' || b.t === 'num') t += ' ' + b.items.join(' ');
      else if (b.t === 'table') t += ' ' + b.head.join(' ') + ' ' + b.rows.map(function (r) { return r.join(' '); }).join(' ');
      else if (b.t === 'cards') t += ' ' + b.items.map(function (x) { return x.k + ' ' + x.v; }).join(' ');
      else if (b.t === 'formula') t += ' ' + b.items.map(function (x) { return x.n + ' ' + x.f; }).join(' ');
      else if (b.t === 'note' || b.t === 'mnemonic' || b.t === 'quote') t += ' ' + (b.text || '');
      else if (b.t === 'ex') t += ' ' + b.q + ' ' + b.opts.join(' ');
    });
    return t;
  }
  function searchSlides(question, scopeCourseOnly, cid) {
    var grams = bigrams(question); if (!grams.length) return null;
    var courses = cid ? [PG.courses.byId(cid)] : PG.courses.all();
    var best = null;
    courses.forEach(function (c) {
      if (!c) return;
      c.lessons.forEach(function (l, li) {
        l.slides.forEach(function (s, si) {
          var txt = slidePlain(s), htxt = s.h + ' ' + l.title;
          var sc = 0, hits = [];
          grams.forEach(function (g) { if (txt.indexOf(g) >= 0) { sc += 1; hits.push(g); if (htxt.indexOf(g) >= 0) sc += 2; } });
          if (sc > 0) {
            var bonus = scopeCourseOnly ? 1 : 0;
            var score = sc + bonus;
            if (!best || score > best.score) best = { course: c, lesson: l, lessonIdx: li, slideIdx: si, slide: s, score: score, raw: sc, hits: hits };
          }
        });
      });
    });
    return best;
  }
  function answerText(best) {
    var s = best.slide, lines = [];
    (s.blocks || []).forEach(function (b) {
      if (lines.length >= 3) return;
      if (b.t === 'p') lines.push(b.text);
      else if (b.t === 'b' || b.t === 'num') lines.push(b.items.slice(0, 3).join('；'));
      else if (b.t === 'formula') lines.push(b.items.slice(0, 3).map(function (x) { return x.n + '：' + x.f; }).join('；'));
      else if (b.t === 'note' || b.t === 'mnemonic') lines.push(b.text);
      else if (b.t === 'table') lines.push('表格：' + b.rows.slice(0, 2).map(function (r) { return r.join('，'); }).join('；'));
      else if (b.t === 'cards') lines.push(b.items.slice(0, 3).map(function (x) { return x.k + '：' + x.v; }).join('；'));
    });
    var snippet = lines.join('　').replace(/\s+/g, ' ').slice(0, 150);
    if (snippet.length > 146) snippet += '…';
    return snippet;
  }

  function askTeacher(el, question) {
    question = String(question || '').trim();
    if (!question) return;
    var c = curCourse(), l = curLesson(), st = PG.store.state;
    CV.qa.list.push({ who: 'me', text: question });
    var best = searchSlides(question, false, null);
    var reply = null;
    if (best && best.raw >= 2) {
      var sameLesson = best.course.id === c.id && best.lesson.id === l.id;
      var snippet = answerText(best);
      if (sameLesson) {
        reply = { who: 't', text: '这个问题正好在咱们这一页讲过——「' + best.slide.h + '」。\n' + snippet, jump: String(best.slideIdx), jumpLabel: '跳到第 ' + (best.slideIdx + 1) + ' 页' };
      } else {
        reply = { who: 't', text: '这个知识点在《' + best.course.title + '》· ' + shortTitle(best.lesson.title) + ' 的「' + best.slide.h + '」里有讲。\n' + snippet, jump: best.course.id + '|' + best.lesson.id + '|' + best.slideIdx, jumpLabel: '去听那一讲' };
      }
    } else {
      // 给关键词建议
      var kws = l.slides.slice(0, 4).map(function (s) { return s.h.length > 12 ? s.h.slice(0, 12) : s.h; });
      reply = { who: 't', text: '这一讲里没有翻到和「' + question.slice(0, 20) + '」直接对应的原文。你可以换个说法，或者试试这些关键词：' + kws.join('、') + '。\n（提示：课堂答疑是基于讲义原文检索的，翻到对应那一页，老师会讲给你听。）' };
    }
    CV.qa.list.push(reply);
    PG.store.save();
    renderPanel(el);
    var inp = U.$('#qa-input', el); if (inp) { inp.value = ''; inp.focus(); }
  }

  function qaHtml(c, l) {
    var list = CV.qa.list || [];
    var chips = [];
    l.slides.forEach(function (s) {
      var t = s.h.replace(/^第 \d+ 讲 · /, '').replace(/（\d+–\d+.*?）/, '');
      if (t.length <= 16 && chips.indexOf(t) < 0) chips.push(t);
    });
    chips = chips.slice(0, 3);
    var h = '<div class="qa-wrap"><div class="qa-note">' + PG.icon('target') + '课堂答疑为离线检索：在全部讲义里找最相关的原文页，再由攀老师读给你听。</div><div class="qa-list" id="qa-list">';
    if (!list.length) {
      h += '<div class="qa-empty"><div class="qa-ava">攀</div><div class="qa-bubble t">同学你好，我是攀老师。哪一页没听懂、哪个口诀记不住，直接问我就行。<br>比如：「比重升降怎么判断？」「增长量公式是什么？」</div></div>';
    }
    list.forEach(function (m) {
      if (m.who === 'me') h += '<div class="qa-row me"><div class="qa-bubble me">' + esc(m.text) + '</div></div>';
      else h += '<div class="qa-row"><div class="qa-ava">攀</div><div class="qa-bubble t">' + esc(m.text).replace(/\n/g, '<br>') + (m.jump ? '<div class="qa-jump"><button class="btn soft xs" data-jump="' + esc(m.jump) + '">' + esc(m.jumpLabel || '跳到这一页') + ' →</button></div>' : '') + '</div></div>';
    });
    h += '</div><div class="qa-chips">' + chips.map(function (ch) { return '<button class="qa-chip" data-qa-chip="' + esc(ch) + '">' + esc(ch) + '</button>'; }).join('') + '</div>' +
      '<div class="qa-input"><input id="qa-input" type="text" maxlength="60" placeholder="问问攀老师，例如：基期量怎么算？" autocomplete="off"><button class="btn primary sm" data-qa-send>' + PG.icon('send') + '</button></div></div>';
    return h;
  }

  /* =====================================================================
     新建课程 / 导入讲义
     ===================================================================== */
  function openNewCourseModal() {
    var parsedLines = null, parsedTitle = '';
    var html = '<div class="m-head"><h3>新建课程 / 导入讲义</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body import-body">' +
      '<div class="form-row two"><div><label>课程名称 <i>*</i></label><input id="ic-title" type="text" maxlength="30" placeholder="例如：申论归纳概括 · 我的讲义"></div>' +
      '<div><label>归入模块（用于错题本）</label><select id="ic-module">' + PG.MODULE_NAMES.map(function (m) { return '<option value="' + m + '"' + (m === '资料分析' ? '' : '') + '>' + m + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="form-row"><label>简介（可选）</label><input id="ic-desc" type="text" maxlength="80" placeholder="一句话说明这门课讲什么"></div>' +
      '<div class="import-tabs"><button class="itab active" data-itab="text">粘贴文字</button><button class="itab" data-itab="file">上传文件（.docx / .txt / .md）</button></div>' +
      '<div class="itab-pane" data-pane="text"><textarea id="ic-text" placeholder="把讲义内容粘贴到这里…&#10;&#10;如何分讲：&#10;· 用「一、二、三、」或「第1讲 / 第一章」开头的行会被当作新的一讲&#10;· 用「（一）（二）」或「1.1」开头的行会被当作小标题&#10;· 以 - 或 1. 开头的行会被当作要点&#10;· 用 | 分隔的 Markdown 表格会被还原成表格"></textarea>' +
      '<div class="import-hint">小技巧：不用手动排版，直接把 Word 里的内容复制粘贴进来也能识别。</div></div>' +
      '<div class="itab-pane" data-pane="file" hidden><div class="drop-zone" id="ic-drop"><div class="dz-ico">' + PG.icon('upload') + '</div><div class="dz-main">点击选择文件，或把文件拖到这里</div><div class="dz-sub">支持 .docx（Word 另存为 docx）、.txt、.md；旧版 .doc 请先另存为 .docx 或复制粘贴</div><input type="file" id="ic-file" accept=".docx,.txt,.md,.markdown,.doc" hidden></div><div class="import-hint" id="ic-file-info"></div></div>' +
      '<div class="import-preview" id="ic-preview" hidden></div>' +
      '<div class="import-error" id="ic-error" hidden></div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn soft" id="ic-parse">生成课程预览</button><button class="btn primary" id="ic-create" disabled>确认创建并开始上课</button></div>';

    var modal = PG.openModal(html, { cls: 'modal-lg', onMount: function (root, api) {
      var curTab = 'text';
      function err(msg) { var e = U.$('#ic-error', root); e.hidden = !msg; e.textContent = msg || ''; }
      root.querySelectorAll('[data-itab]').forEach(function (b) {
        b.addEventListener('click', function () {
          curTab = b.getAttribute('data-itab');
          root.querySelectorAll('[data-itab]').forEach(function (x) { x.classList.toggle('active', x === b); });
          root.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== curTab; });
        });
      });
      var file = null;
      var fileInput = U.$('#ic-file', root), drop = U.$('#ic-drop', root);
      function setFile(f) {
        file = f || null; err('');
        var info = U.$('#ic-file-info', root);
        if (file) {
          info.textContent = '已选择：' + file.name + '（' + Math.max(1, Math.round(file.size / 1024)) + ' KB）';
          var ti = U.$('#ic-title', root);
          if (!ti.value.trim()) ti.value = file.name.replace(/\.[^.]+$/, '').slice(0, 28);
        } else info.textContent = '';
        parsedLines = null; U.$('#ic-create', root).disabled = true; U.$('#ic-preview', root).hidden = true;
      }
      drop.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () { setFile(fileInput.files[0]); });
      ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
      drop.addEventListener('drop', function (e) { if (e.dataTransfer.files && e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });

      function getLines() {
        if (curTab === 'file') {
          if (!file) return Promise.reject(new Error('请先选择一个 .docx / .txt / .md 文件'));
          return PG.importer.parseFile(file).then(function (res) { parsedTitle = res.title || ''; return res.lines; });
        }
        var text = U.$('#ic-text', root).value;
        if (!text.trim()) return Promise.reject(new Error('请先粘贴讲义内容，或切到「上传文件」'));
        return Promise.resolve(PG.importer.textToLines(text));
      }
      U.$('#ic-parse', root).addEventListener('click', function () {
        err('');
        getLines().then(function (lines) {
          var lessons = PG.importer.linesToLessons(lines);
          if (!lessons.length) throw new Error('没有解析出内容，请检查讲义文本');
          parsedLines = lines;
          var totalSlides = lessons.reduce(function (s, l) { return s + l.slides.length; }, 0);
          var pv = U.$('#ic-preview', root);
          pv.hidden = false;
          pv.innerHTML = '<div class="pv-head">解析完成：共 <b>' + lessons.length + '</b> 讲 · <b>' + totalSlides + '</b> 页板书</div>' +
            '<ol class="pv-list">' + lessons.slice(0, 12).map(function (l) { return '<li><span>' + esc(l.title) + '</span><em>' + l.slides.length + ' 页</em></li>'; }).join('') + '</ol>' +
            (lessons.length > 12 ? '<div class="pv-more">… 还有 ' + (lessons.length - 12) + ' 讲</div>' : '') +
            '<div class="import-hint">每一页都会自动生成攀老师的讲稿（按页上的要点朗读），你也可以在教室里开「字幕模式」阅读。</div>';
          U.$('#ic-create', root).disabled = false;
          if (!U.$('#ic-title', root).value.trim() && parsedTitle) U.$('#ic-title', root).value = parsedTitle.slice(0, 28);
        }).catch(function (e) { parsedLines = null; U.$('#ic-create', root).disabled = true; U.$('#ic-preview', root).hidden = true; err(e.message || '解析失败'); });
      });
      U.$('#ic-create', root).addEventListener('click', function () {
        var title = U.$('#ic-title', root).value.trim();
        if (!title) { err('给课程起个名字吧'); U.$('#ic-title', root).focus(); return; }
        if (!parsedLines) { err('请先点「生成课程预览」'); return; }
        var course = PG.importer.build({ title: title, module: U.$('#ic-module', root).value, desc: U.$('#ic-desc', root).value.trim() }, parsedLines);
        PG.store.state.customCourses.unshift(course); PG.store.save();
        api.close();
        PG.toast('课程已创建：' + course.lessons.length + ' 讲', 'ok');
        CV.filter = '全部';
        location.hash = '#/class/c/' + course.id;
      });
    } });
    return modal;
  }

  /* =====================================================================
     视图入口
     ===================================================================== */
  PG.views = PG.views || {};
  PG.views.classroom = {
    render: function (el, params) {
      PG.tts.init();
      if (params && params.view === 'room') { enterRoom(el, params.courseId, params.lessonId); }
      else { stopRoom(); if (params && params.view === 'course') renderCourse(el, params.courseId); else renderHall(el); }
    },
    leave: function () { stopRoom(); }
  };

  window.addEventListener('beforeunload', function () { try { commitSession(true); } catch (e) { } });
})();
