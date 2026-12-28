/* 核心：工具函数 + 本地存储 */
(function () {
  var PG = window.PG = window.PG || {};

  /* ---------------- 工具 ---------------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function diffDays(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
  function weekdayCN(d) { return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]; }
  function dateCN(d) { return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function fmtMin(m) {
    m = Math.round(m || 0);
    if (m < 60) return m + ' 分钟';
    var h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' 小时 ' + r + ' 分钟' : h + ' 小时';
  }
  function pct(v, digits) { return (v * 100).toFixed(digits == null ? 0 : digits) + '%'; }
  function debounce(fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); }; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(root, evt, sel, fn) {
    root.addEventListener(evt, function (e) {
      var t = e.target.closest(sel);
      if (t && root.contains(t)) fn.call(t, e, t);
    });
  }

  PG.util = { pad: pad, ymd: ymd, parseYmd: parseYmd, addDays: addDays, diffDays: diffDays, weekdayCN: weekdayCN, dateCN: dateCN, uid: uid, clamp: clamp, esc: esc, shuffle: shuffle, fmtMin: fmtMin, pct: pct, debounce: debounce, $: $, $$: $$, on: on };

  /* ---------------- 数据模型 ---------------- */
  var KEY = 'pg2027_state_v1';

  PG.TARGETS = { zzll: 0.65, cs: 0.5, yy: 0.7, sl: 0.5, pd: 0.75, zl: 0.85 };
  PG.MODULES = [
    { k: 'zl', name: '资料分析', tip: '背熟公式；每天限时 2 篇材料（10 题）；错题按公式 / 计算 / 找数归类' },
    { k: 'pd', name: '判断推理', tip: '先看错题集中在图形 / 定义 / 类比 / 逻辑哪一块，再专项刷 20 题 / 天' },
    { k: 'yy', name: '言语理解', tip: '每周 1 套限时；选词填空每天 5 组词 + 10 个成语（用《公考高频成语 502》）' },
    { k: 'zzll', name: '政治理论', tip: '按《政治理论与常识积累指南》过框架；每天学习强国 15 分钟；背时政原话' },
    { k: 'cs', name: '常识判断', tip: '靠日常积累：每天 10 道常识题；不单独系统啃教材' },
    { k: 'sl', name: '数量关系', tip: '保持：10 分钟做 3–5 题会做的，其余统一蒙一个选项，别加时间' }
  ];
  PG.MODULE_NAMES = ['资料分析', '判断推理', '言语理解', '政治理论', '常识判断', '数量关系', '其他'];
  PG.REASONS = ['知识点不会', '公式不熟', '粗心看错', '时间不够/蒙', '其他'];

  function defaults() {
    return {
      settings: { name: '', rate: 1, voice: '', autoNext: true, chime: true, volume: 0.6, seatGoal: '', lastSound: '',
        qqMusicOn: true,
        qqMusicList: 0,
        qqMusicIndex: (window.PG_GH && window.PG_GH.qqMusicPlaylists && window.PG_GH.qqMusicPlaylists[0] ? window.PG_GH.qqMusicPlaylists[0].defaultIndex : 0),
        qqMusicPos: {},
        qqMusicCustom: false,
        qqMusicSrc: (window.PG_GH && window.PG_GH.qqMusicPreset ? window.PG_GH.qqMusicPreset.embed : ''),
        qqMusicHeight: (window.PG_GH && window.PG_GH.qqMusicPreset ? window.PG_GH.qqMusicPreset.height : 66),
        qqMusicSongUrl: (window.PG_GH && window.PG_GH.qqMusicPreset ? window.PG_GH.qqMusicPreset.songUrl : 'https://y.qq.com'),
        biliOn: false },
      sessions: [],        // {id, date, minutes, label, kind:'focus'|'class', ts}
      lessonProg: {},      // lessonId -> {status:'doing'|'done', slide, seconds, lastAt}
      notes: {},           // lessonId -> text
      tasks: {},           // date -> {items:[{id,text,tag,min,done,custom}]}
      wrongs: [],          // 错题
      exams: [{
        id: 'exam-1', date: '2026-12-20', name: '第一套摸底',
        s: { zzll: 0.4, cs: 0.4, yy: 0.63, sl: 0.5, pd: 0.628, zl: 0.45 },
        note: '零基础第一套，平均约 50%'
      }],
      targets: Object.assign({}, PG.TARGETS),
      customCourses: [],
      externalCourses: (window.PG_GH && window.PG_GH.externalCourses ? window.PG_GH.externalCourses.map(function (x) {
        return Object.assign({}, x, { doneHours: 0, notes: '', lastAt: 0 });
      }) : []),    // 已报名的外部课程（入口 + 学习进度）
      githubQuestions: [],   // 用户自行导入的真题（仅存本机，不上传）
      timer: { phase: 'idle', mode: 'focus', min: 25, remain: 25 * 60, endAt: 0, label: '', cycle: 0 },
      breakMin: 5,
      meta: { createdAt: Date.now(), bestStreak: 0 }
    };
  }

  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    var out = Object.assign({}, base);
    Object.keys(base).forEach(function (k) {
      if (saved[k] === undefined) return;
      if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) {
        out[k] = Object.assign({}, base[k], saved[k]);
      } else {
        out[k] = saved[k];
      }
    });
    return out;
  }

  var state;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      state = merge(defaults(), raw ? JSON.parse(raw) : null);
    } catch (e) {
      console.warn('读取本地数据失败，使用默认数据', e);
      state = defaults();
    }
    return state;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn('保存本地数据失败', e); PG.util && PG.toast && PG.toast('本地存储写入失败，可能是浏览器禁用了存储空间'); }
  }
  function reset() { state = defaults(); save(); }
  function exportJSON() { return JSON.stringify(state, null, 2); }
  function importJSON(text) {
    var obj = JSON.parse(text);
    if (!obj || typeof obj !== 'object' || !obj.settings) throw new Error('不是有效的备份文件');
    state = merge(defaults(), obj);
    save();
  }

  load();

  PG.store = {
    get state() { return state; },
    save: save, reset: reset, exportJSON: exportJSON, importJSON: importJSON,
    update: function (fn) { fn(state); save(); }
  };

  /* ---------------- 学习数据统计 ---------------- */
  PG.stats = {
    /* 某天学习分钟（专注 + 课堂） */
    dayMinutes: function (date) {
      return state.sessions.reduce(function (s, x) { return x.date === date ? s + x.minutes : s; }, 0);
    },
    dayDetail: function (date) {
      var f = 0, c = 0;
      state.sessions.forEach(function (x) { if (x.date === date) { if (x.kind === 'class') c += x.minutes; else f += x.minutes; } });
      return { focus: f, cls: c, total: f + c };
    },
    totalMinutes: function () { return state.sessions.reduce(function (s, x) { return s + x.minutes; }, 0); },
    classMinutes: function () { return state.sessions.reduce(function (s, x) { return x.kind === 'class' ? s + x.minutes : s; }, 0); },
    focusCountToday: function () {
      var t = ymd();
      return state.sessions.filter(function (x) { return x.date === t && x.kind !== 'class'; }).length;
    },
    addSession: function (kind, minutes, label, date) {
      minutes = Math.round(minutes);
      if (minutes <= 0) return;
      state.sessions.push({ id: uid('s'), date: date || ymd(), minutes: minutes, label: label || '', kind: kind || 'focus', ts: Date.now() });
      PG.stats.recalcStreak();
      save();
    },
    recalcStreak: function () {
      var days = {};
      state.sessions.forEach(function (x) { days[x.date] = true; });
      var cur = 0, d = new Date();
      // 允许“今天还没学”时从昨天算起
      if (!days[ymd(d)]) d = addDays(d, -1);
      while (days[ymd(d)]) { cur++; d = addDays(d, -1); }
      var today = ymd();
      var all = Object.keys(days).sort();
      var best = 0, run = 0, prev = null;
      all.forEach(function (k) {
        if (prev && diffDays(prev, k) === 1) run++; else run = 1;
        if (run > best) best = run;
        prev = k;
      });
      state.meta.streak = cur; state.meta.bestStreak = Math.max(best, state.meta.bestStreak || 0);
      return cur;
    },
    streak: function () {
      var days = {};
      state.sessions.forEach(function (x) { days[x.date] = true; });
      var cur = 0, d = new Date();
      if (!days[ymd(d)]) d = addDays(d, -1);
      while (days[ymd(d)]) { cur++; d = addDays(d, -1); }
      return cur;
    },
    /* 最近 n 天（含今天）每日分钟 */
    lastDays: function (n) {
      var out = [], d = new Date();
      for (var i = n - 1; i >= 0; i--) {
        var k = ymd(addDays(d, -i));
        out.push({ date: k, minutes: PG.stats.dayMinutes(k), detail: PG.stats.dayDetail(k) });
      }
      return out;
    }
  };

  /* ---------------- 课程访问 ---------------- */
  PG.courses = {
    all: function () {
      var list = (window.PG_COURSES || []).concat((window.PG_BANK && window.PG_BANK.bankCourses) || []);
      if (window.PG_GH && window.PG_GH.guideCourse) list = list.concat([window.PG_GH.guideCourse]);
      return list.concat(state.customCourses || []);
    },
    byId: function (id) {
      return PG.courses.all().filter(function (c) { return c.id === id; })[0] || null;
    },
    lesson: function (course, lessonId) {
      if (!course) return null;
      for (var i = 0; i < course.lessons.length; i++) if (course.lessons[i].id === lessonId) return course.lessons[i];
      return null;
    },
    lessonCount: function () {
      return PG.courses.all().reduce(function (s, c) { return s + c.lessons.length; }, 0);
    },
    doneCount: function () {
      var n = 0; var prog = state.lessonProg || {};
      PG.courses.all().forEach(function (c) { c.lessons.forEach(function (l) { if (prog[l.id] && prog[l.id].status === 'done') n++; }); });
      return n;
    },
    /* 按“资料 → 判断 → 言语 → 数量 → 常识 → 时政 → 考情”的优先级推荐下一讲 */
    nextLesson: function () {
      var order = ['zl', 'pd', 'xc', 'sl', 'cs', 'sz', 'kq', 'csbk', 'cy', 'gwy'];
      var list = PG.courses.all();
      list.sort(function (a, b) {
        var ia = order.indexOf(a.id), ib = order.indexOf(b.id);
        if (ia < 0) ia = 99; if (ib < 0) ib = 99;
        return ia - ib;
      });
      var prog = state.lessonProg || {};
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.id === 'cy' || c.id === 'csbk') continue; // 积累类课程只做推荐兜底
        for (var j = 0; j < c.lessons.length; j++) {
          var l = c.lessons[j];
          if (!prog[l.id] || prog[l.id].status !== 'done') {
            return { course: c, lesson: l, status: prog[l.id] ? 'doing' : 'new' };
          }
        }
      }
      return null;
    }
  };
})();
