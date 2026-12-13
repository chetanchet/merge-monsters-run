(function (root) {
  "use strict";

  var ctx = null;
  var master = null;
  var enabled = false;
  var unlocked = false;
  var musicOn = false;
  var musicTimer = 0;
  var step = 0;
  var noiseBuffer = null;

  var SCALE = [262, 294, 330, 392, 440, 523, 392, 330];

  function can() {
    return enabled && unlocked && ctx && master;
  }

  function unlock() {
    if (!enabled) return;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.3;
        master.connect(ctx.destination);
      }
      unlocked = true;
      if (ctx.state === "suspended") {
        var resumed = ctx.resume();
        if (resumed && typeof resumed.then === "function") resumed.catch(function () {});
      }
    } catch (err) {
      ctx = null;
      master = null;
    }
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!ctx || !master) return;
    var now = ctx.currentTime;
    if (enabled) {
      master.gain.setValueAtTime(0.3, now);
      if (unlocked && ctx.state === "suspended") {
        var resumed = ctx.resume();
        if (resumed && typeof resumed.then === "function") resumed.catch(function () {});
      }
    } else {
      master.gain.setValueAtTime(0, now);
      stopMusic();
      if (ctx.state === "running") {
        var suspended = ctx.suspend();
        if (suspended && typeof suspended.then === "function") suspended.catch(function () {});
      }
    }
  }

  function suspend() {
    stopMusic();
    if (!ctx) return;
    if (ctx.state === "running") {
      var suspended = ctx.suspend();
      if (suspended && typeof suspended.then === "function") suspended.catch(function () {});
    }
  }

  function resume() {
    if (!enabled || !ctx || !unlocked) return;
    if (ctx.state === "suspended") {
      var resumed = ctx.resume();
      if (resumed && typeof resumed.then === "function") resumed.catch(function () {});
    }
    if (master) master.gain.setValueAtTime(0.3, ctx.currentTime);
  }

  function envGain(t, dur, peak) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(master);
    return g;
  }

  function tone(freq, dur, type, peak, slideTo) {
    if (!can()) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    var g = envGain(t, dur, peak);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, peak) {
    if (!can()) return;
    var sr = ctx.sampleRate;
    var n = Math.max(1, Math.floor(sr * dur));
    if (!noiseBuffer || noiseBuffer.length < n) {
      noiseBuffer = ctx.createBuffer(1, Math.max(n, sr), sr);
      var data = noiseBuffer.getChannelData(0);
      var i;
      for (i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 500;
    var g = envGain(ctx.currentTime, dur, peak);
    src.connect(filter);
    filter.connect(g);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);
  }

  function chord(freqs, dur, type, peak) {
    var i;
    for (i = 0; i < freqs.length; i++) tone(freqs[i], dur, type, peak, 0);
  }

  function play(name) {
    if (!can()) return;
    if (name === "click") tone(720, 0.05, "sine", 0.05, 0);
    else if (name === "deny") tone(180, 0.12, "square", 0.04, 120);
    else if (name === "go") {
      tone(523, 0.09, "triangle", 0.08, 0);
      tone(784, 0.12, "triangle", 0.08, 0);
    } else if (name === "add") tone(440, 0.12, "square", 0.05, 760);
    else if (name === "pickup") {
      tone(520, 0.08, "triangle", 0.07, 0);
      tone(780, 0.1, "sine", 0.06, 0);
    } else if (name === "mul") chord([523, 659, 784], 0.16, "triangle", 0.05);
    else if (name === "sub") {
      tone(340, 0.2, "sawtooth", 0.04, 110);
      noise(0.08, 0.04);
    } else if (name === "div") tone(480, 0.16, "square", 0.04, 180);
    else if (name === "coin") {
      tone(988, 0.07, "sine", 0.06, 0);
      tone(1480, 0.09, "sine", 0.045, 0);
    } else if (name === "hit") noise(0.1, 0.08);
    else if (name === "evolve") {
      tone(320, 0.28, "triangle", 0.07, 880);
      chord([523, 659, 784, 1046], 0.24, "sine", 0.04);
    } else if (name === "win") {
      var fan = [523, 659, 784, 1046];
      var k;
      for (k = 0; k < fan.length; k++) {
        (function (freq, delay) {
          root.setTimeout(function () {
            tone(freq, 0.18, "triangle", 0.07, 0);
          }, delay);
        })(fan[k], k * 110);
      }
    } else if (name === "lose") {
      tone(220, 0.35, "sine", 0.07, 70);
      noise(0.12, 0.05);
    }
  }

  function scheduleNote() {
    if (!musicOn || !can()) return;
    var freq = SCALE[step % SCALE.length];
    var bass = step % 4 === 0;
    tone(freq, 0.18, "triangle", 0.025, 0);
    if (bass) tone(freq / 2, 0.22, "sine", 0.03, 0);
    step++;
  }

  function startMusic() {
    if (!enabled || !unlocked) return;
    if (musicOn) return;
    musicOn = true;
    step = 0;
    scheduleNote();
    musicTimer = root.setInterval(scheduleNote, 280);
  }

  function stopMusic() {
    musicOn = false;
    if (musicTimer) {
      root.clearInterval(musicTimer);
      musicTimer = 0;
    }
  }

  root.MMAudio = {
    setEnabled: setEnabled,
    unlock: unlock,
    suspend: suspend,
    resume: resume,
    play: play,
    startMusic: startMusic,
    stopMusic: stopMusic,
    isEnabled: function () {
      return enabled;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
