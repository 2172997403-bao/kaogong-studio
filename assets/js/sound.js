/* 白噪音引擎：全部用 Web Audio 实时合成，不需要任何音频文件 */
(function () {
  var PG = window.PG = window.PG || {};
  var ctx = null, master = null, cur = null, curId = '', vol = 0.6;

  var DEFS = [
    { id: 'rain', name: '雨打窗棂', icon: '🌧️', desc: '中雨 · 最适合刷题' },
    { id: 'waves', name: '潮汐海浪', icon: '🌊', desc: '慢节奏 · 适合背书' },
    { id: 'fire', name: '壁炉柴火', icon: '🔥', desc: '噼啪声 · 适合夜晚' },
    { id: 'cafe', name: '咖啡馆', icon: '☕', desc: '低声人语 · 自习氛围' },
    { id: 'white', name: '安静白噪音', icon: '🎧', desc: '纯净底噪 · 隔绝杂音' }
  ];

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

  function build(id) {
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
