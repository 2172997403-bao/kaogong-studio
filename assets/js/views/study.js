/* 自习室：番茄钟 + 专注统计 + 白噪音 + 氛围座位 */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var RING_C = 2 * Math.PI * 122;
  var lastTickSec = -1;

  function timerObj() { return PG.store.state.timer; }
  function totalOf(t) { return (t.mode === 'break' ? (PG.store.state.breakMin || 5) : t.min) * 60; }
  function remainOf(t) {
    if (t.phase === 'running') return Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
    return Math.max(0, t.remain);
  }
  function fmtClock(sec) { sec = Math.max(0, sec); var m = Math.floor(sec / 60), s = sec % 60; return U.pad(m) + ':' + U.pad(s); }

  function soundTile(d) {
    var on = (PG.sound.current() || '') === d.id;
    return '<button class="sound-tile' + (on ? ' active' : '') + '" data-sound="' + d.id + '"><span class="sound-ic">' + d.icon + '</span>' +
      '<span class="sound-name">' + d.name + '</span><span class="sound-desc">' + d.desc + '</span>' +
      (on ? '<span class="eq"><i></i><i></i><i></i><i></i></span>' : '') + '</button>';
  }
  function updateSoundTiles(el, now) {
    U.$$('.sound-tile', el).forEach(function (x) {
      var on = x.getAttribute('data-sound') === now;
      x.classList.toggle('active', on);
      var eq = x.querySelector('.eq');
      if (on && !eq) { var s = document.createElement('span'); s.className = 'eq'; s.innerHTML = '<i></i><i></i><i></i><i></i>'; x.appendChild(s); }
      if (!on && eq) eq.remove();
    });
    var off = U.$('#snd-off', el); if (off) off.hidden = !now;
  }
  function qqOutchain(songid) {
    return 'https://i.y.qq.com/n2/m/outchain/player/index.html?songid=' + songid + '&songtype=0';
  }
  function qqSrcFrom(text) {
    var s = String(text || '').trim();
    if (!s) return null;
    if (/^\d{6,12}$/.test(s)) return qqOutchain(s);
    var m = s.match(/<iframe[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
    var url = m ? m[1] : (s.indexOf('<') < 0 ? s : '');
    url = String(url || '').trim().replace(/^\/\//, 'https://');
    var sid = s.match(/songid=(\d{6,12})/i);
    if (sid && /^https?:\/\/([\w-]+\.)*qq\.com\//i.test(url)) return qqOutchain(sid[1]);
    if (!/^https?:\/\//i.test(url)) return null;
    try {
      var host = new URL(url).hostname.toLowerCase();
      if (host === 'qq.com' || host.slice(-7) === '.qq.com') return url;
    } catch (e) { }
    return null;
  }
  function qqSongLink(text) {
    var m = String(text || '').match(/https?:\/\/y\.qq\.com\/n\/ryqq\/songDetail\/[A-Za-z0-9]+/i);
    return m ? m[0] : 'https://y.qq.com';
  }
  function qqHeightFrom(text) {
    var m = String(text || '').match(/height\s*=\s*["']?(\d{2,4})/i);
    return m ? U.clamp(+m[1], 80, 360) : 120;
  }
  function openQQModal(el) {
    var html = '<div class="m-head"><h3>设置 QQ 音乐外链播放器</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<p class="set-desc">在 QQ 音乐网页版（<b>y.qq.com</b>）打开歌曲 →「分享」→ 复制链接，粘贴到下面即可自动转成官方外链播放器；也支持直接粘贴 <b>&lt;iframe&gt;</b> 嵌入代码或纯数字 songid。只接受 <b>qq.com</b> 域名。注意：腾讯对第三方站点可能限制音频流，听完整版请点「去 QQ 音乐听完整版」。</p>' +
      '<textarea id="qqm-code" rows="5" placeholder="粘贴 QQ 音乐歌曲分享链接（含 songid=...）或 &lt;iframe ...&gt; 嵌入代码"></textarea>' +
      '<div id="qqm-err" class="import-error" hidden></div></div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="qqm-save">保存播放器</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
      U.$('#qqm-save', root).addEventListener('click', function () {
        var raw = U.$('#qqm-code', root).value, src = qqSrcFrom(raw);
        if (!src) {
          var e = U.$('#qqm-err', root); e.hidden = false;
          e.textContent = '没有识别到 qq.com 的播放器地址，请确认粘贴的是 QQ 音乐官方分享嵌入代码或播放器链接。';
          return;
        }
        var st = PG.store.state;
        st.settings.qqMusicSrc = src;
        st.settings.qqMusicHeight = qqHeightFrom(raw);
        st.settings.qqMusicSongUrl = qqSongLink(raw);
        PG.store.save(); api.close(); PG.views.study.rerender(el);
        PG.toast('QQ 音乐播放器已设置', 'ok');
      });
    } });
  }

  /* ---------------- 计时器 ---------------- */
  var T = PG.timer = {
    get: timerObj,
    remain: function () { return remainOf(timerObj()); },
    total: function () { return totalOf(timerObj()); },
    start: function (min, mode) {
      var st = PG.store.state, t = st.timer;
      if (mode === 'break') {
        t.phase = 'running'; t.mode = 'break'; t.remain = (st.breakMin || 5) * 60; t.endAt = Date.now() + t.remain * 1000;
      } else {
        if (min) t.min = min;
        t.phase = 'running'; t.mode = 'focus'; t.remain = t.min * 60; t.endAt = Date.now() + t.remain * 1000;
      }
      PG.store.save(); T.paint(); T.notify();
    },
    pause: function () {
      var t = timerObj(); if (t.phase !== 'running') return;
      t.remain = remainOf(t); t.phase = 'paused'; t.endAt = 0; PG.store.save(); T.paint(); T.notify();
    },
    resume: function () {
      var t = timerObj(); if (t.phase !== 'paused') return;
      t.endAt = Date.now() + t.remain * 1000; t.phase = 'running'; PG.store.save(); T.paint(); T.notify();
    },
    toggle: function () { var t = timerObj(); if (t.phase === 'running') T.pause(); else if (t.phase === 'paused') T.resume(); else T.start(); },
    reset: function () {
      var t = timerObj(); t.phase = 'idle'; t.mode = 'focus'; t.remain = t.min * 60; t.endAt = 0; PG.store.save(); T.paint(); T.notify();
    },
    setFocusMin: function (min) {
      min = U.clamp(Math.round(min) || 25, 1, 180);
      var t = timerObj(); t.min = min; if (t.phase === 'idle') { t.mode = 'focus'; t.remain = min * 60; }
      PG.store.save(); T.paint(); T.notify();
    },
    finish: function () {
      var st = PG.store.state, t = st.timer;
      if (t.phase !== 'running') return;
      if (t.mode === 'break') {
        t.phase = 'idle'; t.mode = 'focus'; t.remain = t.min * 60; t.endAt = 0; PG.store.save();
        if (st.settings.chime !== false) PG.sound.chime();
        PG.toast('休息结束，回到书桌啦', 'ok');
        T.paint(); T.notify();
        if (PG.hooks && PG.hooks.finish) PG.hooks.finish({ mode: 'break' });
        return;
      }
      var mins = t.min, label = t.label || '专注学习';
      var snapshot = { mode: 'focus', min: mins, label: label };
      t.phase = 'idle'; t.mode = 'focus'; t.remain = t.min * 60; t.endAt = 0;
      PG.stats.addSession('focus', mins, label, U.ymd());
      PG.store.save();
      if (st.settings.chime !== false) PG.sound.chime();
      T.paint(); T.notify();
      if (PG.hooks && PG.hooks.finish) PG.hooks.finish(snapshot);
      else PG.toast('番茄完成：' + mins + ' 分钟「' + label.slice(0, 16) + '」', 'ok');
    },
    tick: function () {
      var t = timerObj();
      if (t.phase === 'running' && remainOf(t) <= 0) T.finish();
      else T.paint();
    },
    /* 更新页面上的计时显示（不重建 DOM） */
    paint: function () {
      var t = timerObj();
      var timeEl = document.getElementById('t-time');
      if (timeEl) {
        var r = remainOf(t), total = totalOf(t) || 1;
        timeEl.textContent = fmtClock(r);
        var ring = document.getElementById('t-ring');
        if (ring) {
          var p = t.phase === 'idle' ? 1 : U.clamp(r / total, 0, 1);
          ring.style.strokeDasharray = RING_C.toFixed(1);
          ring.style.strokeDashoffset = (RING_C * (1 - p)).toFixed(1);
        }
        var card = document.getElementById('timer-card');
        if (card) {
          card.classList.toggle('is-running', t.phase === 'running' && t.mode === 'focus');
          card.classList.toggle('is-break', t.mode === 'break' && t.phase !== 'idle');
          card.classList.toggle('is-paused', t.phase === 'paused');
        }
        var status = document.getElementById('t-status');
        if (status) {
          status.textContent = t.phase === 'running' ? (t.mode === 'break' ? '休息中 · 让眼睛离开屏幕' : '专注中 · 手机翻面') : (t.phase === 'paused' ? '已暂停 · 按继续接着计时' : (t.mode === 'break' ? '准备休息' : '准备开始'));
        }
        var btn = document.getElementById('t-main-btn');
        if (btn) {
          var mainTxt = t.phase === 'running' ? '暂停' : (t.phase === 'paused' ? '继续' : (t.mode === 'break' ? '开始休息' : '开始专注'));
          btn.innerHTML = (t.phase === 'running' ? PG.icon('pause') : PG.icon('play')) + '<span>' + mainTxt + '</span>';
          btn.className = 'btn big block ' + (t.phase === 'running' ? 'gold' : 'primary');
        }
        var skip = document.getElementById('t-skip');
        if (skip) skip.style.display = (t.mode === 'break' && t.phase !== 'idle') ? '' : 'none';
        var docTitle = document.title;
      }
      T.updateMini();
    },
    updateMini: function () {
      var el = document.getElementById('mini-timer');
      if (!el) return;
      var t = timerObj(), onStudy = (location.hash || '').indexOf('#/study') === 0;
      if (t.phase === 'running' && t.mode === 'focus' && !onStudy) {
        el.classList.add('show');
        el.innerHTML = '<span class="mini-dot"></span><span class="mini-time">' + fmtClock(remainOf(t)) + '</span><span class="mini-label">' + esc((t.label || '专注中').slice(0, 12)) + '</span><span class="mini-go">回到自习室</span>';
      } else {
        el.classList.remove('show');
      }
    },
    notify: function () { if (PG.hooks && PG.hooks.tick) PG.hooks.tick(); }
  };

  /* ---------------- 白噪音 / 氛围数据 ---------------- */
  var SEATS = [
    { av: '周', n: '上岸的小周', g: '目标：资料分析 85%', s: '正在做资料分析限时 15 分钟' },
    { av: '杰', n: '绵阳阿杰', g: '目标：判断推理 75%', s: '刚完成 2 个番茄钟，在整理错题' },
    { av: '杏', n: '成都银杏', g: '目标：背完法律 52 条', s: '正在背法律必背 · 第 3 页' },
    { av: '陈', n: '米易小陈', g: '目标：申论二类文', s: '正在掐时间写申论小题' },
    { av: '何', n: '盐边小何', g: '目标：选词填空 70%', s: '做选词填空 20 题，已做 12 题' },
    { av: '攀', n: '东区攀橙', g: '目标：常识每天 20 条', s: '在看《常识必背 202 条》' }
  ];

  PG.views = PG.views || {};
  PG.views.study = {
    _timers: [],
    render: function (el) {
      PG.views.study._timers.forEach(clearInterval);
      PG.views.study._timers = [];
      var st = PG.store.state, t = st.timer;
      var today = U.ymd();
      var det = PG.stats.dayDetail(today);
      var days14 = PG.stats.lastDays(14);
      var weekMin = days14.slice(-7).reduce(function (s, d) { return s + d.minutes; }, 0);
      var streak = PG.stats.streak();
      var pomoToday = PG.stats.focusCountToday();
      var curSound = PG.sound.current() || '';
      var taskOptions = ((st.tasks[today] && st.tasks[today].items) || []).filter(function (x) { return !x.done; }).slice(0, 3);

      var h = '<div class="view study">' +
        '<header class="view-head"><div><h1 class="view-title">自习室</h1><p class="view-sub">番茄钟专注、白噪音陪伴、每天的学习时长都记在这里。数据只存在这台电脑的浏览器里。</p></div>' +
        '<div class="head-chips"><span class="head-chip"><b>' + det.focus + '</b> 分钟 今日专注</span><span class="head-chip"><b>' + pomoToday + '</b> 个 今日番茄</span><span class="head-chip"><b>' + streak + '</b> 天 连续打卡</span></div></header>' +

        '<div class="study-grid">' +
        /* ---------- 番茄钟 ---------- */
        '<section class="card timer-card' + (t.phase === 'running' && t.mode === 'focus' ? ' is-running' : '') + (t.mode === 'break' && t.phase !== 'idle' ? ' is-break' : '') + '" id="timer-card">' +
        '<div class="timer-modes" role="tablist">' +
        [25, 50, 90].map(function (m) {
          return '<button class="tm-chip' + (t.min === m && t.mode !== 'break' ? ' active' : '') + '" data-min="' + m + '"><b>' + m + '</b><span>分钟</span></button>';
        }).join('') +
        '<div class="tm-custom"><input type="number" id="t-custom-min" min="1" max="180" value="' + (t.min === 25 || t.min === 50 || t.min === 90 ? '' : t.min) + '" placeholder="自定"><button class="tm-set" id="t-set-min">设定</button></div>' +
        '</div>' +
        '<div class="timer-stage">' +
        '<svg class="ring" viewBox="0 0 280 280"><circle class="ring-bg" cx="140" cy="140" r="122"/><circle class="ring-fg" id="t-ring" cx="140" cy="140" r="122" transform="rotate(-90 140 140)"/></svg>' +
        '<div class="timer-center"><div class="t-status" id="t-status"></div><div class="t-time" id="t-time">' + fmtClock(remainOf(t)) + '</div><div class="t-mode-label">' + (t.mode === 'break' ? '休息 ' + (st.breakMin || 5) + ' 分钟' : (t.min + ' 分钟 · 深度学习')) + '</div></div>' +
        '</div>' +
        '<div class="timer-goal"><label for="t-label">本次目标</label><input id="t-label" type="text" maxlength="40" value="' + esc(t.label || '') + '" placeholder="例如：资料分析公式默写 + 2 篇材料" autocomplete="off">' +
        (taskOptions.length ? '<div class="goal-chips">' + taskOptions.map(function (x) { return '<button class="goal-chip" data-goal="' + esc(x.text.slice(0, 38)) + '">' + esc(x.text.slice(0, 22)) + '…</button>'; }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="timer-actions"><button class="btn big block primary" id="t-main-btn"></button><div class="timer-sub-actions"><button class="btn ghost sm" id="t-reset">' + PG.icon('reset') + '重置</button><button class="btn ghost sm" id="t-skip" style="display:none">跳过休息</button></div></div>' +
        '<div class="timer-foot">' +
        '<div class="pomo-row"><span class="pomo-label">今日番茄</span>' + (pomoToday ? new Array(pomoToday + 1).join('<span class="pomo">🍅</span>') : '<span class="muted">还没有，先来一个吧</span>') + '</div>' +
        '<label class="switch-line"><input type="checkbox" id="t-chime"' + (st.settings.chime !== false ? ' checked' : '') + '><span>结束提示音</span></label>' +
        '</div>' +
        '</section>' +

        /* ---------- 右侧 ---------- */
        '<div class="study-right">' +

        /* 数据统计 */
        '<section class="card stats-card">' +
        '<div class="card-head"><div><h2 class="card-title">专注统计</h2><p class="card-sub">专注 + 上课的每一分钟都在里面</p></div><a class="link" href="#/exam">模考成绩 →</a></div>' +
        '<div class="stat-trio"><div><span>今日</span><b>' + det.total + '<small> 分钟</small></b></div><div><span>本周</span><b>' + weekMin + '<small> 分钟</small></b></div><div><span>累计</span><b>' + PG.stats.totalMinutes() + '<small> 分钟</small></b></div></div>' +
        '<div class="chart-block"><div class="chart-title"><span>最近 14 天</span><span class="muted">列上数字为分钟</span></div>' + barsHtml(days14) + '</div>' +
        '<div class="chart-block"><div class="chart-title"><span>打卡热力图</span><span class="muted">最近 16 周 · 颜色越深学得越久</span></div>' + heatmapHtml() + '</div>' +
        '</section>' +

        /* 白噪音与专注音乐 */
        '<section class="card sound-card">' +
        '<div class="card-head"><div><h2 class="card-title">背景音 · 白噪音与专注音乐</h2><p class="card-sub">纯音乐 / Emo 夜雨 / 白噪音全部本地实时合成，点一下开启、再点一下关闭；戴耳机效果更好</p></div>' +
        '<div class="sound-head-right"><button class="btn ghost sm" id="snd-off"' + (curSound ? '' : ' hidden') + '>关闭声音</button>' +
        '<div class="vol-box">' + PG.icon('volume') + '<input type="range" id="snd-vol" min="0" max="100" value="' + Math.round((st.settings.volume == null ? 0.6 : st.settings.volume) * 100) + '"></div></div></div>' +
        '<div class="sound-group-label">🎹 纯音乐 / Emo 氛围</div>' +
        '<div class="sound-grid music">' + PG.sound.defs.filter(function (d) { return d.kind === 'music'; }).map(soundTile).join('') + '</div>' +
        '<div class="sound-group-label">🌧️ 白噪音 / 自习氛围</div>' +
        '<div class="sound-grid">' + PG.sound.defs.filter(function (d) { return !d.kind; }).map(soundTile).join('') + '</div>' +
        (PG.sound.supported ? '' : '<p class="muted">当前浏览器不支持网页音频，建议用 Chrome / Edge 打开。</p>') +
        '</section>' +

        /* QQ 音乐官方分享播放器 */
        '<section class="card qqmusic-card">' +
        '<div class="card-head"><div><h2 class="card-title">QQ 音乐 · 外链播放器</h2><p class="card-sub">已预置官方外链播放器；粘贴歌曲分享链接或嵌入代码可换歌。注：腾讯按来源限制，第三方站点可能只显示界面不出声，听完整版请点进 QQ 音乐</p></div>' +
        '<div class="qqm-actions"><button class="btn ghost sm" id="qqm-edit">' + (st.settings.qqMusicSrc ? '换一首歌' : '填入代码') + '</button>' +
        (st.settings.qqMusicSrc ? '<button class="btn ghost sm" id="qqm-clear">清除</button>' : '') +
        '<a class="btn soft sm" href="' + esc(st.settings.qqMusicSongUrl || (window.PG_GH && window.PG_GH.qqMusicPreset ? window.PG_GH.qqMusicPreset.songUrl : 'https://y.qq.com')) + '" target="_blank" rel="noopener">去 QQ 音乐听完整版 ↗</a></div></div>' +
        (st.settings.qqMusicSrc
          ? '<div class="qqm-frame"><iframe src="' + esc(st.settings.qqMusicSrc) + '" height="' + (st.settings.qqMusicHeight || 66) + '" frameborder="0" scrolling="no" allow="autoplay" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div>'
          : '<div class="qqm-empty">还没有设置播放器。在 QQ 音乐打开歌曲 →「分享」→ 复制链接，点「填入代码」粘贴即可；设置只保存在本机浏览器。</div>') +
        '</section>' +

        /* 氛围座位 */
        '<section class="card seat-card">' +
        '<div class="card-head"><div><h2 class="card-title">自习室 · 今日同桌</h2><p class="card-sub">模拟氛围（非真实在线用户），给自己一点“有人在旁边学”的感觉</p></div></div>' +
        '<div class="my-seat"><div class="seat-av mine">' + (st.settings.name ? esc(st.settings.name.slice(0, 1)) : '我') + '</div>' +
        '<div class="my-seat-info"><div class="my-seat-row"><input id="seat-name" type="text" maxlength="8" value="' + esc(st.settings.name || '') + '" placeholder="你的称呼"><span class="seat-no">12 号座位 · 今日目标</span></div>' +
        '<input id="seat-goal" type="text" maxlength="28" value="' + esc(st.settings.seatGoal || '') + '" placeholder="例如：今天把资料分析公式背到能默写"></div></div>' +
        '<ul class="seat-list">' + SEATS.map(function (s, i) {
          return '<li class="seat-item claim" data-i="' + i + '"><span class="seat-av">' + s.av + '</span><div class="seat-info"><div class="seat-top"><b>' + s.n + '</b><span class="seat-tag">' + s.g + '</span></div><div class="seat-status">' + s.s + '</div></div></li>';
        }).join('') + '</ul>' +
        '<p class="seat-tip">📌 专注时把手机翻面；一个番茄结束后再回消息。今天是 ' + U.dateCN(new Date()) + ' ' + U.weekdayCN(new Date()) + '。</p>' +
        '</section>' +

        '</div></div></div>';

      el.innerHTML = h;

      /* ---------- 绑定事件 ---------- */
      var card = U.$('#timer-card', el);
      // 模式
      U.on(el, 'click', '.tm-chip', function (e, b) {
        var min = +b.getAttribute('data-min');
        if (t.phase !== 'idle') { PG.confirm('计时正在进行，切换时长会重置本次计时，确定吗？', { okText: '切换并重置' }).then(function (ok) { if (ok) { T.reset(); T.setFocusMin(min); el && PG.views.study.rerender(el); } }); return; }
        T.setFocusMin(min); PG.views.study.rerender(el);
      });
      var setBtn = U.$('#t-set-min', el);
      if (setBtn) setBtn.addEventListener('click', function () {
        var v = +U.$('#t-custom-min', el).value;
        if (!v || v < 1) { PG.toast('请输入 1–180 之间的分钟数'); return; }
        if (t.phase !== 'idle') { PG.confirm('计时正在进行，切换时长会重置本次计时，确定吗？', { okText: '切换并重置' }).then(function (ok) { if (ok) { T.reset(); T.setFocusMin(v); PG.views.study.rerender(el); } }); return; }
        T.setFocusMin(v); PG.views.study.rerender(el);
      });
      U.$('#t-main-btn', el).addEventListener('click', function () {
        var tt = timerObj();
        if (tt.phase === 'idle' && tt.mode === 'break') T.start(null, 'break');
        else if (tt.phase === 'idle') T.start(tt.min, 'focus');
        else if (tt.phase === 'running') T.pause();
        else T.resume();
      });
      U.$('#t-reset', el).addEventListener('click', function () {
        var tt = timerObj();
        if (tt.phase === 'idle') return;
        PG.confirm(tt.mode === 'break' ? '结束本次休息？' : '确定放弃本次专注吗？放弃后本次不会计入统计。', { okText: '放弃本次', danger: tt.mode !== 'break' }).then(function (ok) {
          if (ok) { T.reset(); el && PG.views.study.rerender(el); }
        });
      });
      U.$('#t-skip', el).addEventListener('click', function () { T.reset(); PG.views.study.rerender(el); });
      U.$('#t-label', el).addEventListener('input', U.debounce(function (e) { timerObj().label = e.target.value.trim(); PG.store.save(); }, 250));
      U.on(el, 'click', '.goal-chip', function (e, b) {
        var v = b.getAttribute('data-goal'); U.$('#t-label', el).value = v; timerObj().label = v; PG.store.save();
      });
      U.$('#t-chime', el).addEventListener('change', function (e) { st.settings.chime = e.target.checked; PG.store.save(); });

      // 背景音（纯音乐 / Emo / 白噪音）
      U.on(el, 'click', '.sound-tile', function (e, b) {
        var id = b.getAttribute('data-sound');
        if (!PG.sound.supported) { PG.toast('当前浏览器不支持网页音频'); return; }
        var now = PG.sound.toggle(id);
        st.settings.volume = (st.settings.volume == null ? 0.6 : st.settings.volume);
        PG.store.save();
        updateSoundTiles(el, now);
      });
      var offBtn = U.$('#snd-off', el);
      if (offBtn) offBtn.addEventListener('click', function () { PG.sound.stop(); updateSoundTiles(el, ''); PG.toast('背景音已关闭'); });
      var vol = U.$('#snd-vol', el);
      if (vol) vol.addEventListener('input', function (e) { var v = +e.target.value / 100; st.settings.volume = v; PG.sound.setVolume(v); PG.store.save(); });

      // QQ 音乐嵌入播放器
      var qedit = U.$('#qqm-edit', el);
      if (qedit) qedit.addEventListener('click', function () { openQQModal(el); });
      var qclear = U.$('#qqm-clear', el);
      if (qclear) qclear.addEventListener('click', function () {
        PG.confirm('清除已设置的 QQ 音乐播放器？', { okText: '清除' }).then(function (ok) {
          if (!ok) return;
          st.settings.qqMusicSrc = ''; PG.store.save(); PG.views.study.rerender(el); PG.toast('已清除');
        });
      });

      // 座位
      var sn = U.$('#seat-name', el), sg = U.$('#seat-goal', el);
      if (sn) sn.addEventListener('change', function (e) { st.settings.name = e.target.value.trim(); PG.store.save(); PG.views.study.rerender(el); });
      if (sg) sg.addEventListener('input', U.debounce(function (e) { st.settings.seatGoal = e.target.value.trim(); PG.store.save(); }, 300));

      // 同桌状态轮换（模拟氛围）
      var timer = setInterval(function () {
        var items = U.$$('.seat-item', el);
        if (!items.length) return;
        var one = items[Math.floor(Math.random() * items.length)];
        one.classList.add('claim');
        setTimeout(function () { one.classList.remove('claim'); }, 2600);
      }, 5200);
      PG.views.study._timers.push(timer);

      // 计时钩子
      PG.hooks = PG.hooks || {};
      PG.hooks.tick = function () { T.paint(); };
      PG.hooks.finish = function (info) {
        if (info.mode === 'focus') { showFinishModal(info); }
        PG.views.study.rerender(el);
      };
      T.paint();
    },
    rerender: function (el) { el = el || document.getElementById('view'); if (el) PG.views.study.render(el); PG.sound.setVolume(PG.store.state.settings.volume == null ? 0.6 : PG.store.state.settings.volume); },
    destroy: function () {
      PG.views.study._timers.forEach(clearInterval);
      PG.views.study._timers = [];
      if (PG.hooks) { PG.hooks.finish = null; PG.hooks.tick = null; }
    }
  };

  function showFinishModal(info) {
    var st = PG.store.state;
    var det = PG.stats.dayDetail(U.ymd());
    var bm = st.breakMin || 5;
    var m = PG.openModal(
      '<div class="m-head"><h3>🍅 完成一个番茄</h3></div>' +
      '<div class="m-body finish-body">' +
      '<div class="finish-ring"><b>' + info.min + '</b><span>分钟</span></div>' +
      '<div class="finish-title">' + esc(info.label || '专注学习') + '</div>' +
      '<div class="finish-stats"><span>今日已学 <b>' + det.total + ' 分钟</b></span><span>连续打卡 <b>' + PG.stats.streak() + ' 天</b></span></div>' +
      '<p class="finish-hint">站起来活动一下、看看远处，休息是为了下一个番茄更专注。</p>' +
      '</div>' +
      '<div class="m-foot"><button class="btn ghost" data-act="close">先收下</button><button class="btn soft" data-act="break">休息 ' + bm + ' 分钟</button><button class="btn primary" data-act="again">再来一个 ' + info.min + ' 分钟</button></div>',
      { cls: 'modal-sm', onMount: function (modal, api) {
        modal.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]'); if (!b) return;
          var act = b.getAttribute('data-act');
          if (act === 'break') { T.start(null, 'break'); api.close(); PG.toast('开始休息 ' + bm + ' 分钟', 'ok'); }
          else if (act === 'again') { T.start(info.min, 'focus'); api.close(); }
          else api.close();
        });
      } });
  }

  /* ---------------- 图表 ---------------- */
  function barsHtml(days) {
    var max = Math.max.apply(null, days.map(function (d) { return d.minutes; }).concat([30]));
    var h = '<div class="bars">';
    days.forEach(function (d) {
      var pctH = Math.round(d.minutes / max * 100);
      var dt = U.parseYmd(d.date);
      var isToday = d.date === U.ymd();
      h += '<div class="bar-col' + (isToday ? ' today' : '') + '" title="' + d.date + '：' + d.minutes + ' 分钟（专注 ' + d.detail.focus + ' · 上课 ' + d.detail.cls + '）">' +
        '<span class="bar-val">' + (d.minutes ? d.minutes : '') + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="height:' + (d.minutes ? Math.max(6, pctH) : 0) + '%"></div></div>' +
        '<span class="bar-lab">' + (isToday ? '今' : (dt.getMonth() + 1) + '/' + dt.getDate()) + '</span></div>';
    });
    return h + '</div>';
  }

  function heatmapHtml() {
    var today = new Date();
    // 从 15 周前的周一开始，共 16 周 = 112 天
    var monday = U.addDays(today, -((today.getDay() + 6) % 7));
    var start = U.addDays(monday, -7 * 15);
    var cells = '';
    for (var i = 0; i < 112; i++) {
      var d = U.addDays(start, i);
      var k = U.ymd(d);
      var mins = PG.stats.dayMinutes(k);
      var lv = mins === 0 ? 0 : (mins < 15 ? 1 : (mins < 30 ? 2 : (mins < 60 ? 3 : 4)));
      var future = d.getTime() > today.getTime();
      var dt = PG.stats.dayDetail(k);
      cells += '<span class="hm-cell lv' + lv + (future ? ' future' : '') + '" title="' + k + ' ' + U.weekdayCN(d) + '：' + mins + ' 分钟（专注 ' + dt.focus + ' · 上课 ' + dt.cls + '）"></span>';
    }
    return '<div class="hm-wrap"><div class="hm-days"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div><div class="hm-grid">' + cells + '</div></div>';
  }
})();
