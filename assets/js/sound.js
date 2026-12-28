/* 白噪音 + 专注音乐引擎：全部用 Web Audio 实时合成，不需要任何音频文件 */
(function () {
  var PG = window.PG = window.PG || {};
  var ctx = null, master = null, cur = null, curId = '', vol = 0.6;

  var DEFS = [
    { id: 'rain', name: '雨打窗棂', icon: '🌧️', desc: '中雨 · 最适合刷题' },
    { id: 'waves', name: '潮汐海浪', icon: '🌊', desc: '慢节奏 · 适合背书' },
    { id: 'fire', name: '壁炉柴火', icon: '🔥', desc: '噼啪声 · 适合夜晚' },
    { id: 'cafe', name: '咖啡馆', icon: '☕', desc: '低声人语 · 自习氛围' },
    { id: 'white', name: '安静白噪音', icon: '🎧', desc: '纯净底噪 · 隔绝杂音' },
    { id: 'piano', name: '深夜钢琴', icon: '🎹', desc: '纯音乐 · 温柔慢速琶音', kind: 'music' },
    { id: 'emo', name: 'Emo 夜雨', icon: '🌙', desc: '小调钢琴 + 细雨 · 情绪沉浸', kind: 'music' },
    { id: 'lofi', name: 'Lo-fi 专注', icon: '📼', desc: '低保真和弦 · 轻节拍', kind: 'music' }
  ];
  var MUSIC = { piano: true, emo: true, lofi: true };

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = vol;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
    return ctx;
  }

  function makeNoise(kind, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'white') { data[i] = w; }
      else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; data[i] = last * 3.5; }
      else { // pink
        b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
        data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
      }
    }
    return buf;
  }

  function lfo(target, freq, depth, base) {
    target.value = base;
    var osc = ctx.createOscillator(); osc.frequency.value = freq; osc.type = 'sine';
    var g = ctx.createGain(); g.gain.value = depth;
    osc.connect(g); g.connect(target);
    osc.start();
    return osc;
  }

  function loopSrc(buffer) {
    var s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.start(); return s;
  }

  /* ---------- 纯音乐 / Emo 氛围：本地实时合成的钢琴、和弦与轻节拍 ---------- */
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function buildMusic(id) {
    var out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.9);
    var nodes = [], timers = [];

    // 简易空间混响（延迟 + 低通反馈）
    var delay = ctx.createDelay(1), fb = ctx.createGain(), damp = ctx.createBiquadFilter();
    delay.delayTime.value = 0.33; fb.gain.value = 0.22;
    damp.type = 'lowpass'; damp.frequency.value = 1800;
    delay.connect(damp); damp.connect(fb); fb.connect(delay); damp.connect(out);

    function tone(freq, t, dur, amp, type, verb) {
      var o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = type || 'triangle'; o.frequency.value = freq;
      lp.type = 'lowpass'; lp.frequency.value = type === 'sine' ? 2400 : 1900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * 0.3), t + Math.min(0.6, dur * 0.38));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(lp); lp.connect(g); g.connect(out);
      if (verb !== false) g.connect(delay);
      o.start(t); o.stop(t + dur + 0.05);
      o.onended = function () { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch (e) { } };
    }
    function pad(notes, t, dur, amp) {
      notes.forEach(function (m) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = midi(m);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.9);
        g.gain.linearRampToValueAtTime(amp * 0.7, t + dur - 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
        o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) { } };
      });
    }
    function bed(kind, freq, gainVal) {
      var s = loopSrc(makeNoise(kind, 4)), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = freq; g.gain.value = gainVal;
      s.connect(lp); lp.connect(g); g.connect(out); nodes.push(s);
    }

    var step = 0, barMs, play;
    if (id === 'piano') {
      var CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 67]];
      var TOP = [72, 74, 76, 79, 81];
      barMs = 2600;
      play = function () {
        var t = ctx.currentTime + 0.05, ch = CH[step % CH.length];
        ch.forEach(function (m, i) {
          tone(midi(m), t + i * 0.24, 2.7, 0.085, 'triangle');
          tone(midi(m + 12), t + i * 0.24, 1.4, 0.012, 'sine', false);
        });
        if (step % 2 === 1) tone(midi(TOP[Math.floor(Math.random() * TOP.length)]), t + 1.35, 1.8, 0.045, 'sine');
        step++;
      };
    } else if (id === 'emo') {
      var ECH = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]];
      barMs = 3400;
      bed('pink', 2200, 0.11); // 夜雨底噪
      play = function () {
        var t = ctx.currentTime + 0.05, ch = ECH[step % ECH.length];
        pad([ch[0] - 12, ch[1], ch[2]], t, 3.5, 0.028);
        ch.forEach(function (m, i) { tone(midi(m), t + i * 0.42, 3.0, 0.062, 'triangle'); });
        if (step % 2 === 0) tone(midi(ch[2] + 12), t + 2.2, 2.1, 0.035, 'sine');
        step++;
      };
    } else { // lofi
      var LCH = [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 60, 64, 67]];
      barMs = 2200;
      bed('pink', 3200, 0.025); // 黑胶底噪
      play = function () {
        var t = ctx.currentTime + 0.05, ch = LCH[step % LCH.length];
        ch.forEach(function (m, i) { tone(midi(m), t + i * 0.045, 2.0, 0.055, 'sine'); });
        // 柔和底鼓
        [0, 1.1].forEach(function (d) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(110, t + d); o.frequency.exponentialRampToValueAtTime(46, t + d + 0.13);
          g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.17, t + d + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.24);
          o.connect(g); g.connect(out); o.start(t + d); o.stop(t + d + 0.26);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) { } };
        });
        // 轻擦片
        [0.55, 1.65].forEach(function (d) {
          var s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
          s.buffer = makeNoise('white', 0.12); hp.type = 'highpass'; hp.frequency.value = 6500;
          g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.028, t + d + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
          s.connect(hp); hp.connect(g); g.connect(out); s.start(t + d);
        });
        step++;
      };
    }
    play();
    timers.push(setInterval(play, barMs));
    return {
      out: out, stop: function () {
        timers.forEach(clearInterval);
        nodes.forEach(function (n) { try { n.stop(); } catch (e) { } try { n.disconnect(); } catch (e) { } });
        try {
          out.gain.cancelScheduledValues(ctx.currentTime);
          out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
          out.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
          setTimeout(function () { try { out.disconnect(); delay.disconnect(); damp.disconnect(); fb.disconnect(); } catch (e) { } }, 380);
        } catch (e) { }
      }
    };
  }

  function build(id) {
    if (MUSIC[id]) return buildMusic(id);
    var nodes = [], timers = [], out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
    // 淡入
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.6);
    var white = makeNoise('white', 4), pink = makeNoise('pink', 4), brown = makeNoise('brown', 5);

    if (id === 'rain') {
      var s1 = loopSrc(pink), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g1 = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 320; lp.type = 'lowpass'; lp.frequency.value = 2600;
      s1.connect(hp); hp.connect(lp); lp.connect(g1); g1.connect(out);
      nodes.push(s1); lfo(g1.gain, 0.13, 0.06, 0.42);
      var s2 = loopSrc(white), bp = ctx.createBiquadFilter(), g2 = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.7; g2.gain.value = 0.07;
      s2.connect(bp); bp.connect(g2); g2.connect(out); nodes.push(s2);
    } else if (id === 'waves') {
      var s3 = loopSrc(brown), lp3 = ctx.createBiquadFilter(), g3 = ctx.createGain();
      lp3.type = 'lowpass'; lp3.frequency.value = 720; lp3.Q.value = 0.4;
      s3.connect(lp3); lp3.connect(g3); g3.connect(out); nodes.push(s3);
      lfo(g3.gain, 0.075, 0.26, 0.52);
      var s4 = loopSrc(pink), bp4 = ctx.createBiquadFilter(), g4 = ctx.createGain();
      bp4.type = 'bandpass'; bp4.frequency.value = 1700; bp4.Q.value = 0.5;
      s4.connect(bp4); bp4.connect(g4); g4.connect(out); nodes.push(s4);
      lfo(g4.gain, 0.075, 0.06, 0.07);
    } else if (id === 'fire') {
      var s5 = loopSrc(brown), lp5 = ctx.createBiquadFilter(), g5 = ctx.createGain();
      lp5.type = 'lowpass'; lp5.frequency.value = 240; g5.gain.value = 0.75;
      s5.connect(lp5); lp5.connect(g5); g5.connect(out); nodes.push(s5);
      timers.push(setInterval(function () {
        if (Math.random() > 0.42) return;
        var t = ctx.currentTime, dur = 0.02 + Math.random() * 0.05;
        var src = ctx.createBufferSource(); src.buffer = white;
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100 + Math.random() * 2800; bp.Q.value = 3.5;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 + Math.random() * 0.35, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bp); bp.connect(g); g.connect(out);
        src.start(t, Math.random() * 3, dur + 0.02);
      }, 90));
    } else if (id === 'cafe') {
      var s6 = loopSrc(brown), lp6 = ctx.createBiquadFilter(), g6 = ctx.createGain();
      lp6.type = 'lowpass'; lp6.frequency.value = 460; g6.gain.value = 0.55;
      s6.connect(lp6); lp6.connect(g6); g6.connect(out); nodes.push(s6);
      timers.push(setInterval(function () {
        var r = Math.random(), t = ctx.currentTime;
        if (r < 0.52) { // 低声人语
          var dur = 0.22 + Math.random() * 0.5;
          var src = ctx.createBufferSource(); src.buffer = pink;
          var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 280 + Math.random() * 620; bp.Q.value = 2.2;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 + Math.random() * 0.07, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          src.connect(bp); bp.connect(g); g.connect(out); src.start(t, Math.random() * 2.5, dur + 0.05);
        } else if (r > 0.975) { // 杯子轻碰
          var o = ctx.createOscillator(), og = ctx.createGain();
          o.type = 'sine'; o.frequency.value = 1900 + Math.random() * 1400;
          og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.05, t + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
          o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.2);
        }
      }, 280));
    } else { // white
      var s7 = loopSrc(white), lp7 = ctx.createBiquadFilter(), g7 = ctx.createGain();
      lp7.type = 'lowpass'; lp7.frequency.value = 4800; g7.gain.value = 0.26;
      s7.connect(lp7); lp7.connect(g7); g7.connect(out); nodes.push(s7);
    }
    return {
      out: out, stop: function () {
        timers.forEach(clearInterval);
        nodes.forEach(function (n) { try { n.stop(); } catch (e) { } try { n.disconnect(); } catch (e) { } });
        try {
          out.gain.cancelScheduledValues(ctx.currentTime);
          out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
          out.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
          setTimeout(function () { try { out.disconnect(); } catch (e) { } }, 320);
        } catch (e) { }
      }
    };
  }

  function stop() {
    if (cur) { cur.stop(); cur = null; }
    curId = '';
  }

  function play(id) {
    if (!ensure()) return false;
    if (curId === id) return true;
    stop();
    cur = build(id); curId = id;
    var st = PG.store.state; st.settings.lastSound = id; PG.store.save();
    return true;
  }

  var sound = {
    defs: DEFS,
    supported: !!(window.AudioContext || window.webkitAudioContext),
    play: play, stop: stop,
    toggle: function (id) { if (curId === id) { stop(); } else { play(id); } return curId; },
    current: function () { return curId; },
    setVolume: function (v) {
      vol = Math.max(0, Math.min(1, v));
      if (master) master.gain.value = vol;
    },
    /* 番茄钟结束提示音：三声清脆的木鱼/风铃 */
    chime: function () {
      if (!ensure()) return;
      var t0 = ctx.currentTime;
      [0, 0.22, 0.44].forEach(function (d, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = i === 2 ? 1046.5 : 784;
        g.gain.setValueAtTime(0.0001, t0 + d);
        g.gain.exponentialRampToValueAtTime(0.32, t0 + d + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.9);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0 + d); o.stop(t0 + d + 1);
      });
    }
  };
  PG.sound = sound;
})();
