/* 老师语音（浏览器语音合成）：分句朗读 + 回调给字幕；无中文语音时自动降级为“字幕计时模式” */
(function () {
  var PG = window.PG = window.PG || {};
  var synth = window.speechSynthesis || null;
  var voices = [], zh = [], token = 0, timedState = null, latestCallback = null;

  function score(name) {
    var s = 0;
    if (/Natural|Online/i.test(name)) s += 5;
    if (/Xiaoxiao|Xiaoyi|Yunxi|Yunjian/i.test(name)) s += 2;
    if (/Google/i.test(name)) s += 1.5;
    if (/Huihui|Yaoyao|Kangkang|Tracy/i.test(name)) s += 0.8;
    return s;
  }
  function refresh() {
    if (!synth) return;
    var all = [];
    try { all = synth.getVoices() || []; } catch (e) { }
    voices = all.filter(function (v) { return /^(zh|cmn)|Chinese|中文|普通话/i.test((v.lang || '') + ' ' + (v.name || '')); });
    zh = voices.slice().sort(function (a, b) { return score(b.name) - score(a.name); });
  }

  function splitChunks(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return [];
    var parts = text.match(/[^。！？；!?;]+[。！？；!?;]?/g) || [text];
    var chunks = [], buf = '';
    parts.forEach(function (p) {
      p = p.trim(); if (!p) return;
      if (buf && (buf.length + p.length > 64 || buf.length >= 26)) { chunks.push(buf); buf = ''; }
      buf += p;
    });
    if (buf) chunks.push(buf);
    return chunks;
  }

  function chunkMs(chunk, rate) {
    return Math.max(1400, Math.min(16000, chunk.length * 215 / (rate || 1)));
  }

  function stopTimed() {
    if (timedState) { clearTimeout(timedState.timer); timedState = null; }
  }

  function stop() {
    token++;
    stopTimed();
    if (synth) { try { synth.cancel(); } catch (e) { } }
  }

  function runTimed(chunks, rate, my, opts, startIdx, delay) {
    var st = { chunks: chunks, rate: rate, my: my, opts: opts, i: startIdx || 0, paused: false, timer: null, remaining: 0, endAt: 0 };
    st.step = function () {
      if (st.my !== token) return;
      if (st.i >= st.chunks.length) { var o = st.opts; timedState = null; o.onEnd && o.onEnd({ fallback: true }); return; }
      var idx = st.i, dur = chunkMs(st.chunks[idx], st.rate);
      st.opts.onChunk && st.opts.onChunk(idx, st.chunks[idx]);
      st.endAt = Date.now() + dur;
      st.timer = setTimeout(function () { st.i++; st.step(); }, dur);
    };
    timedState = st;
    if (delay) { st.timer = setTimeout(function () { st.step(); }, delay); } else st.step();
    return st;
  }

  function speak(text, opts) {
    opts = opts || {};
    stop();
    var my = token;
    var chunks = splitChunks(text);
    if (!chunks.length) { opts.onEnd && opts.onEnd({ fallback: false }); return; }
    var rate = opts.rate || 1;
    if (!synth || !zh.length) { runTimed(chunks, rate, my, opts, 0, 0); return; }
    var voice = zh.filter(function (v) { return v.name === opts.voice; })[0] || zh[0];
    var i = 0;

    function fallbackFrom(idx) { runTimed(chunks.slice(idx), rate, my, opts, idx, 0); }

    function next() {
      if (my !== token) return;
      if (i >= chunks.length) { opts.onEnd && opts.onEnd({ fallback: false }); return; }
      var idx = i++;
      var u;
      try { u = new SpeechSynthesisUtterance(chunks[idx]); } catch (e) { fallbackFrom(idx); return; }
      u.lang = voice.lang || 'zh-CN'; u.rate = rate; u.pitch = 1.03; u.volume = 1;
      try { u.voice = voice; } catch (e) { }
      var started = false;
      var watchdog = setTimeout(function () {
        if (!started && my === token) { try { synth.cancel(); } catch (e) { } fallbackFrom(idx); }
      }, 3200);
      u.onstart = function () { started = true; clearTimeout(watchdog); opts.onChunk && opts.onChunk(idx, chunks[idx]); };
      u.onend = function () { clearTimeout(watchdog); if (my !== token) return; next(); };
      u.onerror = function () {
        clearTimeout(watchdog); if (my !== token) return;
        if (!started) { try { synth.cancel(); } catch (e) { } fallbackFrom(idx); } else next();
      };
      try { synth.speak(u); } catch (e) { clearTimeout(watchdog); fallbackFrom(idx); }
    }
    next();
  }

  function pause() {
    if (timedState && !timedState.paused) {
      var st = timedState; st.paused = true; clearTimeout(st.timer);
      st.remaining = Math.max(200, st.endAt - Date.now()); return;
    }
    if (synth && synth.speaking && !synth.paused) { try { synth.pause(); } catch (e) { } }
  }
  function resume() {
    if (timedState && timedState.paused) {
      var st = timedState; st.paused = false; st.endAt = Date.now() + st.remaining;
      st.timer = setTimeout(function () { st.i++; st.step(); }, st.remaining);
      return;
    }
    if (synth && synth.paused) { try { synth.resume(); } catch (e) { } }
  }
  function isActive() {
    if (timedState) return !timedState.paused;
    return !!(synth && synth.speaking && !synth.paused);
  }

  var tts = {
    get supported() { return !!synth; },
    get voices() { return zh.slice(); },
    hasZh: function () { refresh(); return zh.length > 0; },
    init: function () {
      refresh();
      if (synth && typeof synth.onvoiceschanged !== 'undefined') {
        synth.onvoiceschanged = function () { refresh(); if (latestCallback) latestCallback(); };
      }
      if (!tts._t) {
        var n0 = zh.length;
        tts._t = setInterval(function () { refresh(); if (zh.length !== n0) { n0 = zh.length; if (latestCallback) latestCallback(); } }, 800);
        setTimeout(function () { clearInterval(tts._t); tts._t = null; }, 8000);
      }
    },
    onVoices: function (cb) { latestCallback = cb; },
    refresh: refresh,
    speak: speak, stop: stop, pause: pause, resume: resume, isActive: isActive,
    splitChunks: splitChunks
  };
  PG.tts = tts;
})();
