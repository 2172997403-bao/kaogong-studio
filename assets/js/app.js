/* 应用入口：路由、侧栏、全局计时、设置与数据备份 */
(function () {
  var PG = window.PG, U = PG.util, esc = U.esc;
  var currentLeave = null, currentNav = '';

  function parseHash() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var p = raw.split('/').filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
    if (!p.length) return { name: 'home' };
    if (p[0] === 'home') return { name: 'home' };
    if (p[0] === 'study') return { name: 'study' };
    if (p[0] === 'wrong') return { name: 'wrong' };
    if (p[0] === 'exam') return { name: 'exam' };
    if (p[0] === 'resources') return { name: 'resources' };
    if (p[0] === 'class') {
      if (p[1] === 'c' && p[2]) return { name: 'class', view: 'course', courseId: p[2] };
      return { name: 'class', view: 'hall' };
    }
    if (p[0] === 'room' && p[1] && p[2]) return { name: 'class', view: 'room', courseId: p[1], lessonId: p[2] };
    return { name: 'home' };
  }

  function setNav(nav) {
    if (nav === currentNav) return;
    currentNav = nav;
    U.$$('.nav-link').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === nav); });
  }

  function renderRoute() {
    var r = parseHash();
    var el = document.getElementById('view');
    if (!el) return;
    if (currentLeave) { try { currentLeave(); } catch (e) { console.warn(e); } currentLeave = null; }

    if (r.name === 'home') { PG.views.home.render(el); currentLeave = null; }
    else if (r.name === 'study') {
      PG.views.study.render(el);
      currentLeave = function () { PG.views.study.destroy(); };
    }
    else if (r.name === 'class') {
      PG.views.classroom.render(el, r);
      currentLeave = function () { PG.views.classroom.leave(); };
    }
    else if (r.name === 'wrong') { PG.views.wrong.render(el); currentLeave = null; }
    else if (r.name === 'exam') { PG.views.exam.render(el); currentLeave = null; }
    else if (r.name === 'resources') { PG.views.resources.render(el); currentLeave = null; }

    setNav(r.name === 'class' ? 'class' : r.name);
    document.body.classList.toggle('in-room', r.view === 'room');
    window.scrollTo(0, 0);
    refreshChrome();
  }

  function refreshChrome() {
    var st = PG.store.state;
    var daysEl = document.getElementById('side-days');
    if (daysEl) { var d = U.diffDays(U.ymd(), '2027-12-05'); daysEl.textContent = d >= 0 ? d : 0; }
    var badge = document.getElementById('nav-wrong-badge');
    if (badge) { var n = (st.wrongs || []).filter(function (w) { return !w.mastered; }).length; badge.textContent = n ? n : ''; badge.style.display = n ? '' : 'none'; }
    var dot = document.getElementById('nav-study-dot');
    if (dot) { var t = st.timer; dot.style.display = (t.phase !== 'idle') ? '' : 'none'; dot.classList.toggle('on', t.phase === 'running'); }
  }
  PG.refreshChrome = refreshChrome;

  /* ---------------- 设置与数据 ---------------- */
  function openSettings() {
    var st = PG.store.state;
    var html = '<div class="m-head"><h3>设置与数据备份</h3><button class="icon-btn m-close" data-close>' + PG.icon('close') + '</button></div>' +
      '<div class="m-body form-body">' +
      '<div class="form-row two"><div><label>怎么称呼你</label><input id="st-name" type="text" maxlength="10" value="' + esc(st.settings.name || '') + '" placeholder="同学"></div>' +
      '<div><label>休息时长（分钟）</label><input id="st-break" type="number" min="1" max="60" value="' + (st.breakMin || 5) + '"></div></div>' +
      '<div class="set-block"><div class="set-title">数据备份</div><p class="set-desc">所有学习记录（番茄钟、上课进度、笔记、错题、模考成绩、自定义课程）都存在这台电脑的浏览器里。<b>换浏览器或清理浏览器数据前请先导出备份。</b></p>' +
      '<div class="set-btns"><button class="btn soft sm" id="st-export">' + PG.icon('download') + '导出备份（.json）</button><button class="btn ghost sm" id="st-import-btn">' + PG.icon('upload') + '导入备份</button><input type="file" id="st-import" accept=".json,application/json" hidden></div></div>' +
      '<div class="set-block"><div class="set-title">使用小贴士</div><ul class="set-tips">' +
      '<li><b>老师讲课</b>用的是浏览器自带的中文语音（离线可用）。想听更自然的“晓晓 / 云希”，建议用 Edge 浏览器打开本页面，并在控制条「声音」里切换。</li>' +
      '<li>浏览器要求“先点一下页面”才能出声：进入教室后点「老师讲课」即可；白噪音同理。</li>' +
      '<li>快捷键：教室里 <kbd>空格</kbd> 播放 / 暂停，<kbd>←</kbd> <kbd>→</kbd> 翻页。</li>' +
      '<li>课堂答错的随堂题会自动进入错题本；自习室和课堂的学习时长都会计入统计与热力图。</li>' +
      '</ul></div>' +
      '<div class="set-block danger-block"><div class="set-title">重置全部数据</div><p class="set-desc">清空所有学习记录并恢复到初始状态（会保留你导入的自定义课程以外的全部内容为初始状态）。建议先导出备份。</p><button class="btn ghost sm danger-text" id="st-reset">' + PG.icon('reset') + '重置全部数据</button></div>' +
      '</div>' +
      '<div class="m-foot"><button class="btn primary" data-close>保存并关闭</button></div>';
    PG.openModal(html, { cls: 'modal-md', maskClose: false, onMount: function (root, api) {
      api.mask.addEventListener('mousedown', function (e) { if (e.target === api.mask) { savePrefs(); } });
      function savePrefs() {
        st.settings.name = U.$('#st-name', root).value.trim();
        var b = +U.$('#st-break', root).value; st.breakMin = U.clamp(b || 5, 1, 60);
        PG.store.save(); refreshChrome();
        if (location.hash.indexOf('#/home') === 0 || location.hash === '' || location.hash === '#/') PG.views.home.render(document.getElementById('view'));
      }
      var origClose = api.close;
      api.close = function () { savePrefs(); origClose(); };
      root.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { api.close(); }); });

      U.$('#st-export', root).addEventListener('click', function () {
        var blob = new Blob([PG.store.exportJSON()], { type: 'application/json;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '攀枝花考公自习室_备份_' + U.ymd() + '.json';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        PG.toast('备份文件已导出到下载目录', 'ok');
      });
      U.$('#st-import-btn', root).addEventListener('click', function () { U.$('#st-import', root).click(); });
      U.$('#st-import', root).addEventListener('change', function (e) {
        var f = e.target.files[0]; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            PG.importJSON(fr.result);
            PG.toast('备份已恢复，正在刷新…', 'ok');
            setTimeout(function () { location.reload(); }, 600);
          } catch (err) { PG.toast('导入失败：' + err.message); }
        };
        fr.readAsText(f, 'utf-8');
      });
      U.$('#st-reset', root).addEventListener('click', function () {
        PG.confirm('确定重置全部数据吗？番茄钟记录、上课进度、笔记、错题、模考成绩和自定义课程都会被清空，且无法恢复。', { okText: '确认重置', danger: true, title: '重置全部数据' }).then(function (ok) {
          if (!ok) return;
          PG.store.reset(); origClose(); PG.toast('已重置，回到初始状态', 'ok');
          setTimeout(function () { location.hash = '#/home'; location.reload(); }, 500);
        });
      });
    } });
  }

  /* ---------------- 启动 ---------------- */
  PG.tts.init();
  PG.sound.setVolume(PG.store.state.settings.volume == null ? 0.6 : PG.store.state.settings.volume);

  window.addEventListener('hashchange', renderRoute);
  document.addEventListener('DOMContentLoaded', function () {
    if (!location.hash) location.hash = '#/home'; else renderRoute();
    var sb = document.getElementById('open-settings');
    if (sb) sb.addEventListener('click', openSettings);
    var mini = document.getElementById('mini-timer');
    if (mini) mini.addEventListener('click', function () { location.hash = '#/study'; });
    // 恢复上次的计时状态显示
    PG.timer.paint();
    setInterval(function () { PG.timer.tick(); if (location.hash.indexOf('#/wrong') === 0 || location.hash.indexOf('#/home') === 0) refreshChrome(); }, 500);
    window.addEventListener('beforeunload', function () { try { PG.store.save(); } catch (e) { } });
  });
})();
