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
    // 歌单/分享短链不是外链播放器地址，官方只支持单曲
    if (/\/playlist\/|disstid=|details\/playlist|taoge\.html|base\/fcgi-bin\/u|\/n\/ryqq\/songDetail\//i.test(s)) return null;
    if (!/^https?:\/\//i.test(url)) return null;
    if (!/outchain|embed|player|playsong|songid/i.test(url)) return null;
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
  function qqLists() {
    var gh = window.PG_GH || {};
    if (gh.qqMusicPlaylists && gh.qqMusicPlaylists.length) return gh.qqMusicPlaylists;
    return gh.qqMusicPlaylist ? [gh.qqMusicPlaylist] : [];
  }
  function qqListIdx(st) { var l = qqLists(); return U.clamp(+st.settings.qqMusicList || 0, 0, Math.max(0, l.length - 1)); }
  function qqList(st) { return qqLists()[qqListIdx(st)] || null; }
  function qqPlaylist() { return qqLists()[0] || null; }   // 兼容旧引用
  function qqIndex(st) {
    var p = qqList(st); if (!p) return 0;
    return U.clamp(+st.settings.qqMusicIndex || 0, 0, p.songs.length - 1);
  }
  function qqSong(st) { var p = qqList(st); return p ? p.songs[qqIndex(st)] : null; }
  /* 记住每个歌单上次听到哪一首 */
  function qqPos(st, p) {
    var m = st.settings.qqMusicPos || {};
    var i = m[p.id]; if (i == null) i = p.defaultIndex || 0;
    return U.clamp(+i || 0, 0, p.songs.length - 1);
  }
  /* 用户点歌单里的某一首：切到该曲的官方外链播放器，并关掉本地合成音，避免两个声音叠在一起 */
  function qqSelect(st, i, keepOn) {
    var p = qqList(st), s; if (!p) return;
    i = U.clamp(i, 0, p.songs.length - 1); s = p.songs[i];
    st.settings.qqMusicPos = st.settings.qqMusicPos || {};
    st.settings.qqMusicPos[p.id] = i;
    st.settings.qqMusicIndex = i;
    st.settings.qqMusicCustom = false;
    st.settings.qqMusicSrc = qqOutchain(s.id);
    st.settings.qqMusicHeight = 66;
    st.settings.qqMusicSongUrl = 'https://y.qq.com/n/ryqq/songDetail/' + s.mid;
    st.settings.biliOn = false;
    if (!keepOn) st.settings.qqMusicOn = true;
    if (PG.sound && PG.sound.current()) PG.sound.stop();
  }
  /* 切歌单：带上该歌单上次的位置，并开启播放器 */
  function qqSelectList(st, li) {
    var l = qqLists(); if (!l.length) return;
    st.settings.qqMusicList = U.clamp(li, 0, l.length - 1);
    var p = qqList(st);
    qqSelect(st, qqPos(st, p));
  }
  /* 迁移旧浏览器数据：旧版预置的是无关单曲，现在一律对齐到用户自己的歌单 */
  function qqMigrate(st) {
    var l = qqLists(); if (!l.length) return;
    if (+st.settings.qqMusicList >= l.length) st.settings.qqMusicList = 0;
    if (st.settings.qqMusicCustom) return;
    var p = qqList(st), i = qqIndex(st), want = qqOutchain(p.songs[i].id);
    if (st.settings.qqMusicSrc === want) return;
    st.settings.qqMusicIndex = i;
    st.settings.qqMusicSrc = want;
    st.settings.qqMusicHeight = 66;
    st.settings.qqMusicSongUrl = 'https://y.qq.com/n/ryqq/songDetail/' + p.songs[i].mid;
    PG.store.save();
  }
  function openQQModal(el) {
    var p = qqList(PG.store.state) || qqPlaylist();
    var html = '<div class="m-head"><h3>自定义 QQ 音乐外链播放器</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<p class="set-desc">' + (p ? '你的歌单已内置（' + qqLists().map(function (x) { return '「' + esc(x.title) + '」' + x.songNum + ' 首'; }).join('、') + '），直接在卡片里点歌切歌即可。' : '') +
      '这里可在 QQ 音乐网页版（<b>y.qq.com</b>）打开<b>单曲</b> →「分享」→ 复制链接，粘贴后自动转成官方外链播放器；也支持 <b>&lt;iframe&gt;</b> 嵌入代码或纯数字 songid，只接受 <b>qq.com</b> 域名。歌单链接不能外链播放，请用上面的歌单卡片。腾讯对第三方站点限制音频流，听原曲请点「去 QQ 音乐听」。</p>' +
      '<textarea id="qqm-code" rows="5" placeholder="粘贴 QQ 音乐单曲分享链接（含 songid=...）或 &lt;iframe ...&gt; 嵌入代码"></textarea>' +
      '<div id="qqm-err" class="import-error" hidden></div></div>' +
      '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="qqm-save">保存播放器</button></div>';
    PG.openModal(html, { cls: 'modal-md', onMount: function (root, api) {
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', api.close); });
      U.$('#qqm-save', root).addEventListener('click', function () {
        var raw = U.$('#qqm-code', root).value, src = qqSrcFrom(raw);
        if (!src) {
          var e = U.$('#qqm-err', root); e.hidden = false;
          e.textContent = /playlist|disstid|c6\.y\.qq\.com\/base\/fcgi-bin\/u/i.test(raw)
            ? '这是歌单分享链接，官方外链播放器只支持单曲。你分享的歌单已内置在自习室卡片里，点曲目即可切换。'
            : '没有识别到 qq.com 的播放器地址，请确认粘贴的是 QQ 音乐官方分享嵌入代码或单曲播放器链接。';
          return;
        }
        var st = PG.store.state;
        st.settings.qqMusicSrc = src;
        st.settings.qqMusicHeight = qqHeightFrom(raw);
        st.settings.qqMusicSongUrl = qqSongLink(raw);
        st.settings.qqMusicCustom = true;
        st.settings.qqMusicOn = true;
        if (PG.sound && PG.sound.current()) PG.sound.stop();
        PG.store.save(); api.close(); PG.views.study.rerender(el);
        PG.toast('QQ 音乐播放器已设置', 'ok');
      });
    } });
  }
  var qqExpanded = false;
  var qqQuery = '';
  function qqCardHtml(st) {
    var lists = qqLists(); if (!lists.length) return '';
    var p = qqList(st), i = qqIndex(st), s = p.songs[i];
    var on = st.settings.qqMusicOn !== false && !!st.settings.qqMusicSrc;
    var total = lists.reduce(function (n, x) { return n + x.songNum; }, 0);
    var listSum = lists.map(function (x) { return '「' + esc(x.title) + '」' + x.songNum + ' 首'; }).join(' + ');
    var h = '<section class="card qqmusic-card" id="qqmusic-card">' +
      '<div class="card-head"><div><h2 class="card-title">QQ 音乐 · 我的歌单「' + esc(p.title) + '」</h2>' +
      '<p class="card-sub">你分享的 ' + lists.length + ' 个歌单（' + listSum + '，共 ' + total + ' 首）已同步到自习室；点曲目切换官方外链播放器，随时可开可关</p></div>' +
      '<div class="qqm-actions">' +
      (st.settings.qqMusicCustom ? '<button class="btn ghost sm" id="qqm-back">回到我的歌单</button>' : '') +
      '<button class="btn ghost sm" id="qqm-edit">自定义嵌入代码</button>' +
      '<a class="btn soft sm" href="' + esc(p.url) + '" target="_blank" rel="noopener">去 QQ 音乐打开歌单 ↗</a></div></div>' +

      (lists.length > 1 ? '<div class="qqm-tabs" role="tablist">' + lists.map(function (x, k) {
        return '<button class="qqm-tab' + (k === qqListIdx(st) && !st.settings.qqMusicCustom ? ' active' : '') + '" data-qq-list="' + k + '">' +
          '<b>' + esc(x.title) + '</b><small>' + x.songNum + ' 首</small></button>';
      }).join('') + '</div>' : '') +

      '<div class="qqm-pl-head">' +
      '<img class="qqm-cover" src="' + esc(p.cover) + '" alt="歌单封面" referrerpolicy="no-referrer" loading="lazy">' +
      '<div class="qqm-pl-meta"><b>' + esc(p.title) + '</b><span>创建者 ' + esc(p.creator || 'QQ 音乐用户') + ' · ' + p.songNum + ' 首 · 来自你的分享链接</span>' +
      '<p class="qqm-tip">' + esc(p.note) + '</p></div>' +
      '<div class="qqm-toggle-box"><button class="btn ' + (on ? 'ghost' : 'primary') + ' sm" id="qqm-toggle">' + (on ? '⏸ 关闭播放器' : '▶ 开启播放器') + '</button>' +
      '<small>' + (on ? '已开启 · 点关闭立即静音' : '已关闭 · 点开启加载') + '</small></div></div>' +

      '<div class="qqm-now"><span class="qqm-now-lab">当前曲目</span>' +
      '<b>' + U.pad(i + 1) + ' · ' + esc(s.name) + '</b><span class="qqm-now-singer">' + esc(s.singer) + '</span>' +
      '<span class="qqm-badge' + (s.free ? '' : ' vip') + '">' + (s.free ? '免费可播' : 'VIP 曲目') + '</span>' +
      '<span class="qqm-now-time">' + esc(s.time) + '</span>' +
      '<div class="qqm-ctrl"><button class="btn ghost sm" id="qqm-prev">‹ 上一首</button><button class="btn ghost sm" id="qqm-next">下一首 ›</button>' +
      '<a class="btn soft sm" id="qqm-song-link" href="' + esc(st.settings.qqMusicCustom ? (st.settings.qqMusicSongUrl || p.url) : 'https://y.qq.com/n/ryqq/songDetail/' + s.mid) + '" target="_blank" rel="noopener">在 QQ 音乐听这首 ↗</a></div></div>' +

      (on ? '<div class="qqm-frame"><iframe src="' + esc(st.settings.qqMusicSrc) + '" height="' + (st.settings.qqMusicHeight || 66) + '" frameborder="0" scrolling="no" allow="autoplay" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe></div>'
        : '<div class="qqm-empty">播放器已关闭。点「开启播放器」加载官方外链；也可用上面的「纯音乐 / Emo 氛围」本地合成音，一定能出声且完全离线。</div>') +

      '<div class="qqm-list-head"><span id="qqm-count">歌单曲目 · ' + p.songNum + ' 首</span>' +
      '<div class="qqm-list-tools"><input id="qqm-search" type="search" placeholder="搜索歌名 / 歌手" value="' + esc(qqQuery) + '" autocomplete="off">' +
      (p.songs.length > 8 ? '<button class="link" id="qqm-expand">' + (qqExpanded ? '收起' : '展开全部 ' + p.songNum + ' 首') + '</button>' : '') + '</div></div>' +
      '<ul class="qqm-songs' + (qqExpanded || qqQuery ? '' : ' collapsed') + '" id="qqm-songs">' + p.songs.map(function (x, k) {
        return '<li data-q="' + esc((x.name + ' ' + x.singer).toLowerCase()) + '"><button class="qq-song' + (k === i && !st.settings.qqMusicCustom ? ' active' : '') + '" data-qq-song="' + k + '">' +
          '<span class="qq-song-no">' + U.pad(k + 1) + '</span><span class="qq-song-main"><b>' + esc(x.name) + '</b><small>' + esc(x.singer) + '</small></span>' +
          (x.free ? '' : '<span class="qq-song-vip">VIP</span>') + '<span class="qq-song-time">' + esc(x.time) + '</span></button></li>';
      }).join('') + '</ul></section>';
    return h;
  }
  /* 搜索过滤：不重绘整页，直接开关 li 的 hidden，输入时不丢焦点 */
  function qqFilter(el, q) {
    var ul = U.$('#qqm-songs', el); if (!ul) return;
    var p = qqList(PG.store.state); if (!p) return;
    q = String(q || '').trim().toLowerCase();
    var n = 0;
    U.$$('li', ul).forEach(function (li) {
      var hit = !q || (li.getAttribute('data-q') || '').indexOf(q) >= 0;
      li.hidden = !hit; if (hit) n++;
    });
    ul.classList.toggle('collapsed', !q && !qqExpanded);
    ul.classList.toggle('filtering', !!q);
    var c = U.$('#qqm-count', el); if (c) c.textContent = q ? '搜索「' + q + '」· ' + n + ' / ' + p.songNum + ' 首' : '歌单曲目 · ' + p.songNum + ' 首';
  }
  /* B 站 emo 合集（官方外链播放器，第三方站点可正常出声） */
  function biliMix() { return (window.PG_GH && window.PG_GH.biliMix) || null; }
  function biliCardHtml(st) {
    var b = biliMix(); if (!b) return '';
    var on = !!st.settings.biliOn;
    return '<section class="card bilimix-card" id="bilimix-card">' +
      '<div class="card-head"><div><h2 class="card-title">B 站 · Emo 合集「音乐一响，遗憾登场」</h2>' +
      '<p class="card-sub">你分享的 B 站 emo 合集：UP 主 ' + esc(b.owner) + ' · 共 ' + b.parts + ' 段；B 站官方播放器，点播放就能出声，和 QQ 歌单 / 本地音不会同时响</p></div>' +
      '<div class="qqm-actions">' +
      '<button class="btn ' + (on ? 'ghost' : 'primary') + ' sm" id="bili-toggle">' + (on ? '⏸ 关闭 B 站播放器' : '▶ 开启 B 站播放器') + '</button>' +
      '<a class="btn soft sm" href="' + esc(b.url) + '" target="_blank" rel="noopener">去 B 站看完整合集 ↗</a></div></div>' +
      (on
        ? '<div class="bili-frame"><iframe src="' + esc(b.embed) + '" frameborder="0" scrolling="no" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer"></iframe></div>'
        : '<div class="bili-off"><img class="bili-cover" src="' + esc(b.cover) + '" alt="" referrerpolicy="no-referrer" loading="lazy"><div class="bili-off-txt"><b>' + esc(b.title) + '</b><p>' + esc(b.note) + '</p></div></div>') +
      '</section>';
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
      qqMigrate(st);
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

        /* QQ 音乐 · 用户自己的歌单 */
        qqCardHtml(st) +

        /* B 站 Emo 合集 */
        biliCardHtml(st) +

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
        // 本地合成音与 QQ 外链 / B 站播放器不同时响
        if (now && (st.settings.qqMusicOn !== false || st.settings.biliOn)) {
          st.settings.qqMusicOn = false; st.settings.biliOn = false;
          PG.store.save(); PG.views.study.rerender(el); return;
        }
        PG.store.save();
        updateSoundTiles(el, now);
      });
      var offBtn = U.$('#snd-off', el);
      if (offBtn) offBtn.addEventListener('click', function () {
        PG.sound.stop();
        if (st.settings.qqMusicOn !== false || st.settings.biliOn) {
          st.settings.qqMusicOn = false; st.settings.biliOn = false;
          PG.store.save(); PG.views.study.rerender(el); return;
        }
        updateSoundTiles(el, ''); PG.toast('背景音已关闭');
      });
      var vol = U.$('#snd-vol', el);
      if (vol) vol.addEventListener('input', function (e) { var v = +e.target.value / 100; st.settings.volume = v; PG.sound.setVolume(v); PG.store.save(); });

      // QQ 音乐歌单播放器（开/关、切歌、全部曲目、自定义外链）
      var qedit = U.$('#qqm-edit', el);
      if (qedit) qedit.addEventListener('click', function () { openQQModal(el); });
      var qtoggle = U.$('#qqm-toggle', el);
      if (qtoggle) qtoggle.addEventListener('click', function () {
        var cur = PG.store.state.settings;
        cur.qqMusicOn = !(cur.qqMusicOn !== false);
        if (cur.qqMusicOn) cur.biliOn = false;
        if (cur.qqMusicOn && qqLists().length && !cur.qqMusicCustom) qqSelect(PG.store.state, qqIndex(PG.store.state), true);
        if (cur.qqMusicOn && PG.sound && PG.sound.current()) PG.sound.stop();
        PG.store.save(); PG.views.study.rerender(el);
        PG.toast(cur.qqMusicOn ? 'QQ 音乐播放器已开启' : 'QQ 音乐已关闭', 'ok');
      });
      var btoggle = U.$('#bili-toggle', el);
      if (btoggle) btoggle.addEventListener('click', function () {
        var s = PG.store.state, next = !s.settings.biliOn;
        s.settings.biliOn = next;
        if (next) {
          s.settings.qqMusicOn = false;
          if (PG.sound && PG.sound.current()) PG.sound.stop();
        }
        PG.store.save(); PG.views.study.rerender(el);
        PG.toast(next ? 'B 站 emo 合集已开启，点播放器里的播放键即可' : 'B 站播放器已关闭', 'ok');
      });
      var qprev = U.$('#qqm-prev', el), qnext = U.$('#qqm-next', el);
      function qqStep(d) {
        var s = PG.store.state, p = qqList(s); if (!p) return;
        if (s.settings.qqMusicCustom) s.settings.qqMusicCustom = false;
        qqSelect(s, (qqIndex(s) + d + p.songs.length) % p.songs.length);
        PG.store.save(); PG.views.study.rerender(el);
      }
      if (qprev) qprev.addEventListener('click', function () { qqStep(-1); });
      if (qnext) qnext.addEventListener('click', function () { qqStep(1); });
      var qsongs = U.$('#qqm-songs', el);
      if (qsongs) qsongs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-qq-song]'); if (!b) return;
        qqSelect(PG.store.state, +b.getAttribute('data-qq-song'));
        PG.store.save(); PG.views.study.rerender(el);
        PG.toast('已切到「' + qqSong(PG.store.state).name + '」', 'ok');
      });
      var qtabs = U.$('.qqm-tabs', el);
      if (qtabs) qtabs.addEventListener('click', function (e) {
        var b = e.target.closest('[data-qq-list]'); if (!b) return;
        qqQuery = ''; qqExpanded = false;
        qqSelectList(PG.store.state, +b.getAttribute('data-qq-list'));
        PG.store.save(); PG.views.study.rerender(el);
        PG.toast('已切到歌单「' + qqList(PG.store.state).title + '」', 'ok');
      });
      var qsearch = U.$('#qqm-search', el);
      if (qsearch) qsearch.addEventListener('input', function (e) {
        qqQuery = e.target.value;
        qqFilter(el, qqQuery);
      });
      var qexpand = U.$('#qqm-expand', el);
      if (qexpand) qexpand.addEventListener('click', function () {
        qqExpanded = !qqExpanded;
        var ul = U.$('#qqm-songs', el);
        if (qqExpanded) qqQuery = '';
        if (ul) ul.classList.toggle('collapsed', !qqExpanded);
        var s = U.$('#qqm-search', el); if (s) s.value = '';
        qqFilter(el, '');
        qexpand.textContent = qqExpanded ? '收起' : '展开全部 ' + qqList(PG.store.state).songNum + ' 首';
      });
      var qback = U.$('#qqm-back', el);
      if (qback) qback.addEventListener('click', function () {
        var s = PG.store.state; s.settings.qqMusicCustom = false;
        qqSelect(s, qqIndex(s)); PG.store.save(); PG.views.study.rerender(el); PG.toast('已回到「' + qqList(s).title + '」歌单', 'ok');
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
