(function () {
  "use strict";

  var WORLD_W = window.MMLevel.WORLD_W;
  var PLAYER_R = window.MMLevel.PLAYER_R;
  var MAX_SCORE = 9007199254740991;

  var SKINS = [
    { id: "mint", name: "Mint", price: 0, body: "#3dcc9a", belly: "#e8fff6", accent: "#0f7a4e", cheek: "#ff8fab", horn: "#d9fff0" },
    { id: "ember", name: "Ember", price: 60, body: "#ff7a3c", belly: "#ffe6d2", accent: "#b93800", cheek: "#ffd0b0", horn: "#ffd166" },
    { id: "ocean", name: "Ocean", price: 80, body: "#3aa0ff", belly: "#e7f4ff", accent: "#164e8a", cheek: "#ff9ec8", horn: "#c6e6ff" },
    { id: "candy", name: "Candy", price: 100, body: "#ff5fa2", belly: "#ffe4f3", accent: "#c2185b", cheek: "#ffd0e6", horn: "#ffd166" },
    { id: "ghost", name: "Ghost", price: 120, body: "#d9d4f0", belly: "#ffffff", accent: "#6d66a8", cheek: "#eadcff", horn: "#f6f2ff" },
    { id: "royal", name: "Royal", price: 160, body: "#8b5cf6", belly: "#f4e9ff", accent: "#e6b325", cheek: "#ffc4de", horn: "#ffd166" }
  ];

  var FORMS = [
    { id: "blob", name: "Blob", min: 1 },
    { id: "sprout", name: "Sprout", min: 6 },
    { id: "imp", name: "Imp", min: 14 },
    { id: "beast", name: "Beast", min: 26 },
    { id: "titan", name: "Titan", min: 46 },
    { id: "mythic", name: "Mythic", min: 75 }
  ];

  var THEMES = [
    { name: "Sunny Meadow", skyTop: "#79c8ff", skyBottom: "#fff3c4", sun: "#ffe38a", hill: ["#c6ec93", "#67bf5c", "#2f8f4e"], road: "#f3d7a4", roadEdge: "#c48a45", shoulder: "#8ed06a", dash: "#fff8ea", tree: "#2f9a52", trunk: "#8a5a32" },
    { name: "Bubble Beach", skyTop: "#8fd4ff", skyBottom: "#ffe0c2", sun: "#fff1b0", hill: ["#f7d38a", "#f0b45a", "#67c4c4"], road: "#ffe7c2", roadEdge: "#e0a060", shoulder: "#f6d59a", dash: "#fffaf0", tree: "#3cb8a0", trunk: "#a06a3a" },
    { name: "Grape Grove", skyTop: "#8aa4ff", skyBottom: "#ffd0ea", sun: "#ffe6a8", hill: ["#d7b0f0", "#9b7ad8", "#5d4aa8"], road: "#f0d8ef", roadEdge: "#b48ac4", shoulder: "#c9e89a", dash: "#fff4fc", tree: "#6a4fb0", trunk: "#7a4e86" },
    { name: "Pumpkin Patch", skyTop: "#ffb067", skyBottom: "#ffe1a8", sun: "#fff3c0", hill: ["#f0c06a", "#e0893a", "#c45a28"], road: "#f6d7a4", roadEdge: "#c47a32", shoulder: "#d8b15a", dash: "#fff6e4", tree: "#e07a28", trunk: "#7a4324" },
    { name: "Starlight Snow", skyTop: "#24325e", skyBottom: "#8eb0dc", sun: "#f4f7ff", hill: ["#d5e4f8", "#8eadd4", "#4d6ea3"], road: "#f4f0e4", roadEdge: "#b9c6dc", shoulder: "#e7eef8", dash: "#ffffff", tree: "#6f8fbe", trunk: "#6a5344" }
  ];

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var w = 1;
  var h = 1;
  var dpr = 1;
  var layout = { aspect: 1, roadW: 300, zoom: 1, anchorY: 400, horizon: 80, wide: false };
  var phase = "load";
  var paused = false;
  var saveReady = false;
  var progressed = false;
  var audioEnabled = false;
  var didFirst = false;
  var didReady = false;
  var lastSent = -1;
  var save = defaultSave();
  var level = null;
  var player = null;
  var buttons = [];
  var particles = [];
  var floats = [];
  var shake = 0;
  var flash = 0;
  var stretch = { x: 1, y: 1 };
  var keys = { left: false, right: false };
  var pointer = { id: null, x: 0, y: 0, down: false, moved: 0 };
  var lastTs = 0;
  var clock = 0;
  var hintT = 0;
  var evolve = null;
  var toast = null;
  var result = null;
  var bossT = 0;
  var bossWin = false;
  var scored = false;
  var hudPop = 1;
  var dustAcc = 0;
  var bootT = 0;
  var feel = "run";
  var feelT = 0;

  function defaultSave() {
    return {
      v: 1,
      bestScore: 0,
      coins: 0,
      level: 1,
      startBonus: 0,
      skins: ["mint"],
      equippedSkin: "mint",
      runs: 0
    };
  }

  function clampInt(v, lo, hi) {
    var n = typeof v === "number" ? v : parseInt(v, 10);
    if (!isFinite(n)) n = lo;
    n = Math.round(n);
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  function normalizeSave(raw) {
    var o = {};
    if (typeof raw === "string" && raw.length) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) o = parsed;
      } catch (err) {
        o = {};
      }
    }
    var known = {};
    var i;
    for (i = 0; i < SKINS.length; i++) known[SKINS[i].id] = true;
    var skins = [];
    if (Array.isArray(o.skins)) {
      for (i = 0; i < o.skins.length; i++) {
        var id = o.skins[i];
        if (known[id] && skins.indexOf(id) < 0) skins.push(id);
      }
    }
    if (skins.indexOf("mint") < 0) skins.unshift("mint");
    var equipped = "mint";
    if (typeof o.equippedSkin === "string" && skins.indexOf(o.equippedSkin) >= 0) equipped = o.equippedSkin;
    return {
      v: 1,
      bestScore: clampInt(o.bestScore, 0, MAX_SCORE),
      coins: clampInt(o.coins, 0, MAX_SCORE),
      level: clampInt(o.level, 1, 100000),
      startBonus: clampInt(o.startBonus, 0, 8),
      skins: skins,
      equippedSkin: equipped,
      runs: clampInt(o.runs, 0, MAX_SCORE)
    };
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function formFor(size) {
    var f = FORMS[0];
    var i;
    for (i = 0; i < FORMS.length; i++) {
      if (size >= FORMS[i].min) f = FORMS[i];
    }
    return f;
  }

  function formRank(id) {
    var i;
    for (i = 0; i < FORMS.length; i++) if (FORMS[i].id === id) return i;
    return 0;
  }

  function skinById(id) {
    var i;
    for (i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  function equippedSkin() {
    return skinById(save.equippedSkin);
  }

  function themeForLevel(lv) {
    var n = clampInt(lv, 1, 100000);
    return THEMES[(n - 1) % THEMES.length];
  }

  function runTheme() {
    return themeForLevel(level ? level.level : save.level);
  }

  function upgradeCost() {
    return 35 + save.startBonus * 30;
  }

  function persist() {
    if (!saveReady) return;
    var text = JSON.stringify(save);
    if (text.length > 20000) return;
    if (typeof text.isWellFormed === "function" && !text.isWellFormed()) return;
    try {
      var pending = ytgame.game.saveData(text);
      if (pending && typeof pending.then === "function") pending.catch(function () {});
    } catch (err) {}
  }

  function submitBest() {
    var value = save.bestScore | 0;
    if (value <= 0 || value === lastSent || value > MAX_SCORE) return;
    lastSent = value;
    try {
      var pending = ytgame.engagement.sendScore({ value: value });
      if (pending && typeof pending.then === "function") pending.catch(function () {});
    } catch (err) {}
  }

  function setPaused(flag) {
    if (flag) {
      if (paused) return;
      paused = true;
      window.MMAudio.suspend();
      if (saveReady) persist();
    } else if (paused) {
      paused = false;
      window.MMAudio.resume();
      if (phase === "run" || phase === "boss") window.MMAudio.startMusic();
    }
  }

  function bindSdk() {
    try {
      audioEnabled = !!ytgame.system.isAudioEnabled();
    } catch (err) {
      audioEnabled = false;
    }
    window.MMAudio.setEnabled(audioEnabled);
    try {
      ytgame.system.onAudioEnabledChange(function (on) {
        audioEnabled = !!on;
        window.MMAudio.setEnabled(audioEnabled);
        if (!audioEnabled) window.MMAudio.stopMusic();
        else if (!paused && (phase === "run" || phase === "boss")) {
          window.MMAudio.unlock();
          window.MMAudio.startMusic();
        }
      });
      ytgame.system.onPause(function () {
        setPaused(true);
      });
      ytgame.system.onResume(function () {
        setPaused(false);
      });
    } catch (err) {}
  }

  function resize() {
    w = Math.max(1, window.innerWidth || 1);
    h = Math.max(1, window.innerHeight || 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h > 1920 * 1200) dpr = Math.min(dpr, 1.25);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    layoutNow();
  }

  function layoutNow() {
    var aspect = w / h;
    var roadW;
    if (aspect < 0.85) roadW = w * 0.84;
    else if (aspect < 1.25) roadW = Math.min(w * 0.62, h * 0.52);
    else if (aspect < 1.9) roadW = Math.min(w * 0.4, h * 0.62);
    else roadW = Math.min(w * 0.28, h * 0.72);
    roadW = Math.max(180, Math.min(roadW, w * 0.92));
    layout = {
      aspect: aspect,
      roadW: roadW,
      zoom: roadW / WORLD_W,
      anchorY: h * (aspect < 1 ? 0.62 : 0.7),
      horizon: h * (aspect < 1 ? 0.36 : 0.3),
      wide: aspect >= 1.65
    };
  }

  function syncSize() {
    if (window.innerWidth !== w || window.innerHeight !== h) resize();
    else layoutNow();
  }

  function project(wx, wy) {
    var py = player ? player.y : 0;
    var sy = layout.anchorY - (wy - py) * layout.zoom;
    var span = Math.max(40, layout.anchorY - layout.horizon);
    var t = (layout.anchorY - sy) / span;
    if (t < -0.4) t = -0.4;
    if (t > 1.4) t = 1.4;
    var persp = 1 - t * 0.28;
    if (persp < 0.46) persp = 0.46;
    return {
      x: w / 2 + (wx - WORLD_W / 2) * layout.zoom * persp,
      y: sy,
      s: persp
    };
  }

  function visualScale(size, persp) {
    var growth = 0.92 + Math.min(1.05, Math.pow(Math.max(1, size), 0.42) * 0.2);
    return layout.zoom * persp * growth;
  }

  function eventPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function hitButton(x, y) {
    var i;
    for (i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h) return b;
    }
    return null;
  }

  function bindInput() {
    canvas.addEventListener("pointerdown", function (e) {
      if (e.cancelable) e.preventDefault();
      var p = eventPoint(e);
      pointer.down = true;
      pointer.id = e.pointerId;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.moved = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      try { canvas.focus({ preventScroll: true }); } catch (err2) { try { canvas.focus(); } catch (err3) {} }
    }, { passive: false });

    canvas.addEventListener("pointermove", function (e) {
      if (!pointer.down || e.pointerId !== pointer.id) return;
      if (e.cancelable) e.preventDefault();
      var p = eventPoint(e);
      var dx = p.x - pointer.x;
      pointer.moved += Math.abs(dx) + Math.abs(p.y - pointer.y);
      pointer.x = p.x;
      pointer.y = p.y;
      if (!paused && phase === "run" && player) {
        player.x += dx / layout.zoom;
        clampPlayer();
      }
    }, { passive: false });

    function endPointer(e) {
      if (pointer.id !== null && e.pointerId !== pointer.id) return;
      var p = eventPoint(e);
      var moved = pointer.moved;
      pointer.down = false;
      pointer.id = null;
      if (moved < 18 && !paused && phase !== "run" && phase !== "boss" && phase !== "load") {
        var hit = hitButton(p.x, p.y);
        if (hit) onButton(hit.id);
      }
    }

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    window.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "a" || k === "A") {
        keys.left = true;
        e.preventDefault();
      } else if (k === "ArrowRight" || k === "d" || k === "D") {
        keys.right = true;
        e.preventDefault();
      } else if (!e.repeat && (k === "Enter" || k === " ")) {
        e.preventDefault();
        if (paused || phase === "load" || phase === "run" || phase === "boss") return;
        window.MMAudio.unlock();
        if (phase === "menu") onButton("play");
        else if (phase === "result") onButton("again");
        else if (phase === "shop") onButton("back");
      }
    });

    window.addEventListener("keyup", function (e) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
      if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
    });

    window.addEventListener("resize", resize);
  }

  function clampPlayer() {
    if (player.x < 22) player.x = 22;
    if (player.x > WORLD_W - 22) player.x = WORLD_W - 22;
  }

  function onButton(id) {
    window.MMAudio.unlock();
    if (id === "play" || id === "again") {
      window.MMAudio.play("click");
      startRun();
      return;
    }
    if (id === "shop") {
      window.MMAudio.play("click");
      phase = "shop";
      return;
    }
    if (id === "home" || id === "back") {
      window.MMAudio.play("click");
      window.MMAudio.stopMusic();
      phase = "menu";
      return;
    }
    if (id === "upgrade") {
      buyUpgrade();
      return;
    }
    if (id.indexOf("skin:") === 0) buySkin(id.slice(5));
  }

  function buySkin(id) {
    var skin = skinById(id);
    if (!skin || skin.id !== id) return;
    var owned = save.skins.indexOf(id) >= 0;
    if (owned) {
      window.MMAudio.play("click");
      if (save.equippedSkin !== id) {
        save.equippedSkin = id;
        progressed = true;
        persist();
      }
      return;
    }
    if (save.coins < skin.price) {
      window.MMAudio.play("deny");
      toast = { text: "Need more coins", age: 0 };
      shake = Math.min(1, shake + 0.35);
      return;
    }
    save.coins -= skin.price;
    save.skins.push(id);
    save.equippedSkin = id;
    progressed = true;
    persist();
    window.MMAudio.play("coin");
    toast = { text: skin.name + " unlocked", age: 0 };
  }

  function buyUpgrade() {
    if (save.startBonus >= 8) {
      window.MMAudio.play("deny");
      toast = { text: "Start size maxed", age: 0 };
      return;
    }
    var cost = upgradeCost();
    if (save.coins < cost) {
      window.MMAudio.play("deny");
      toast = { text: "Need more coins", age: 0 };
      shake = Math.min(1, shake + 0.35);
      return;
    }
    save.coins -= cost;
    save.startBonus += 1;
    progressed = true;
    persist();
    window.MMAudio.play("evolve");
    toast = { text: "Start size " + (1 + save.startBonus), age: 0 };
  }

  function startRun() {
    var startSize = 1 + save.startBonus;
    var seed = ((save.level * 10007 + (save.runs + 1) * 97 + 13) >>> 0);
    level = window.MMLevel.generate(save.level, seed, startSize);
    player = { x: WORLD_W / 2, y: 0, size: startSize, show: startSize };
    particles = [];
    floats = [];
    evolve = null;
    result = null;
    shake = 0;
    flash = 0;
    stretch.x = 0.7;
    stretch.y = 1.3;
    hintT = 0;
    bossT = 0;
    scored = false;
    dustAcc = 0;
    hudPop = 1.2;
    save.runs += 1;
    progressed = true;
    phase = "run";
    persist();
    window.MMAudio.unlock();
    window.MMAudio.play("go");
    window.MMAudio.startMusic();
  }

  function applyPlayerOp(op, label, sound) {
    var before = player.size;
    var next = window.MMLevel.applyOp(player.size, op);
    var prevForm = formFor(before).id;
    player.size = next;
    if (player.size > player.show + 8) player.show = player.size - 8;
    var positive = op.op === "add" || op.op === "mul";
    if (op.op === "mul") {
      squash(1.32, 0.74);
      shake = Math.min(1, shake + 0.45);
      burst(player.x, player.y, "#ffd166", 14, 120);
    } else if (positive) {
      squash(1.18, 0.84);
      shake = Math.min(1, shake + 0.16);
      burst(player.x, player.y, equippedSkin().body, 10, 90);
    } else {
      squash(0.78, 1.24);
      shake = Math.min(1, shake + 0.4);
      flash = Math.max(flash, 0.28);
      burst(player.x, player.y, "#ff6b81", 12, 100);
    }
    setFeel(positive ? "happy" : "hurt");
    var pp = project(player.x, player.y);
    spawnFloat(pp.x + (positive ? 42 : -42), pp.y - 52, label, positive ? "#fff6d0" : "#ffd5dc");
    hudPop = 1.4;
    window.MMAudio.play(sound);
    if (formFor(next).id !== prevForm) evolveInto(formFor(next));
  }

  function setFeel(kind) {
    feel = kind;
    feelT = 0.55;
  }

  function evolveInto(form) {
    evolve = { name: form.name, age: 0, life: 1.8 };
    shake = 0.7;
    squash(1.24, 0.8);
    setFeel("happy");
    window.MMAudio.play("evolve");
    burst(player.x, player.y, "#ffd166", 12, 150);
    burst(player.x, player.y, equippedSkin().cheek, 8, 110);
  }

  function collectCoin(n, x, y) {
    save.coins += n;
    progressed = true;
    persist();
    window.MMAudio.play("coin");
    var pp = project(x, y);
    spawnFloat(pp.x, pp.y - 20, "+" + n, "#ffd166");
    burst(x, y, "#ffd166", 8, 80);
    squash(1.12, 0.9);
  }

  function burst(wx, wy, color, count, speed) {
    var i;
    for (i = 0; i < count; i++) {
      if (particles.length > 240) particles.shift();
      var a = Math.random() * Math.PI * 2;
      var s = speed * (0.45 + Math.random() * 0.7);
      var dist = 16 + Math.random() * 18;
      particles.push({
        x: wx + Math.cos(a) * dist,
        y: wy + Math.sin(a) * dist,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.4,
        age: 0,
        color: color,
        r: 2 + Math.random() * 3.4,
        grav: 30
      });
    }
  }

  function spawnFloat(x, y, text, color) {
    floats.push({ x: x, y: y, text: text, color: color, age: 0, life: 0.85, vy: -54 });
    if (floats.length > 24) floats.shift();
  }

  function squash(sx, sy) {
    stretch.x = sx;
    stretch.y = sy;
  }

  function updateJuice(dt) {
    shake *= Math.pow(0.045, dt);
    if (shake < 0.012) shake = 0;
    if (flash > 0) flash = Math.max(0, flash - dt * 1.35);
    if (feelT > 0) feelT = Math.max(0, feelT - dt);
    hudPop += (1 - hudPop) * Math.min(1, dt * 9);
    stretch.x += (1 - stretch.x) * Math.min(1, dt * 9);
    stretch.y += (1 - stretch.y) * Math.min(1, dt * 9);
    if (evolve) {
      evolve.age += dt;
      if (evolve.age > evolve.life) evolve = null;
    }
    if (toast) {
      toast.age += dt;
      if (toast.age > 1.7) toast = null;
    }
    var i = particles.length;
    while (i--) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      var carry = phase === "run" && level ? level.speed : 0;
      p.x += p.vx * dt;
      p.y += (p.vy + carry) * dt;
      p.vy -= p.grav * dt;
    }
    i = floats.length;
    while (i--) {
      floats[i].age += dt;
      floats[i].y += floats[i].vy * dt;
      if (floats[i].age > floats[i].life) floats.splice(i, 1);
    }
  }

  function segmentAt(segs, x) {
    var i;
    for (i = 0; i < segs.length; i++) {
      var last = i === segs.length - 1;
      if (x >= segs[i].x0 && (last ? x <= segs[i].x1 : x < segs[i].x1)) return segs[i];
    }
    return segs[0];
  }

  function updateRun(dt) {
    var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) {
      player.x += dir * 740 * dt;
      clampPlayer();
    }
    var prevY = player.y;
    player.y += level.speed * dt;
    var i;
    for (i = 0; i < level.rows.length; i++) {
      var row = level.rows[i];
      if (row.y < prevY - 80 || row.y > player.y + 80) continue;
      if (row.kind === "gate") {
        if (!row.used && prevY < row.y && player.y >= row.y) {
          row.used = true;
          var seg = segmentAt(row.segs, player.x);
          var sound = seg.op === "mul" ? "mul" : seg.op === "div" ? "div" : seg.op === "sub" ? "sub" : "add";
          applyPlayerOp(seg, window.MMLevel.labelOf(seg), sound);
        }
      } else {
        var j;
        for (j = 0; j < row.items.length; j++) {
          var item = row.items[j];
          if (item.taken) continue;
          var crossed = prevY - 20 <= row.y && player.y + 20 >= row.y;
          if (!crossed) continue;
          if (Math.abs(player.x - item.x) > PLAYER_R + item.r) continue;
          item.taken = true;
          if (row.kind === "pickup") applyPlayerOp({ op: "add", n: item.n }, "+" + item.n, "pickup");
          else if (row.kind === "coin") collectCoin(item.n, item.x, row.y);
          else applyPlayerOp({ op: "sub", n: item.n }, "-" + item.n, "hit");
        }
      }
    }
    player.show += (player.size - player.show) * Math.min(1, dt * 7);
    dustAcc += dt;
    if (dustAcc > 0.07) {
      dustAcc = 0;
      if (particles.length < 220) {
        particles.push({
          x: player.x + (Math.random() * 18 - 9),
          y: player.y - 8,
          vx: (Math.random() * 20 - 10),
          vy: -30 - Math.random() * 20,
          life: 0.35,
          age: 0,
          color: "#efd7b0",
          r: 2 + Math.random() * 2,
          grav: 10
        });
      }
    }
    if (player.y >= level.bossY - 130) {
      player.y = level.bossY - 130;
      beginBoss();
    }
  }

  function beginBoss() {
    if (phase !== "run") return;
    phase = "boss";
    bossT = 0;
    bossWin = player.size > level.bossSize;
    scored = false;
    window.MMAudio.stopMusic();
    shake = 0.65;
    window.MMAudio.play("hit");
  }

  function finishScore() {
    var progress = Math.max(0, Math.min(1, player.y / level.bossY));
    var score = player.size * 25 + Math.floor(progress * 40);
    var gained;
    if (bossWin) {
      score += 400 + level.level * 80;
      gained = 12 + level.level * 3 + Math.floor(Math.max(0, player.size - level.bossSize) / 2);
      save.level += 1;
    } else {
      gained = 4 + Math.floor(player.size / 5);
    }
    save.coins += gained;
    if (score > save.bestScore) save.bestScore = score;
    progressed = true;
    persist();
    submitBest();
    result = {
      win: bossWin,
      score: score,
      gained: gained,
      size: player.size,
      boss: level.bossSize,
      best: save.bestScore,
      playedLevel: level.level,
      themeName: runTheme().name
    };
  }

  function updateBoss(dt) {
    bossT += dt;
    player.x += (WORLD_W / 2 - player.x) * Math.min(1, dt * 3);
    player.show += (player.size - player.show) * Math.min(1, dt * 7);
    if (!scored && bossT >= 0.42) {
      scored = true;
      shake = 1;
      flash = 0.45;
      if (bossWin) {
        squash(1.4, 0.66);
        window.MMAudio.play("win");
        burst(WORLD_W / 2, level.bossY, "#ffd166", 34, 210);
        burst(player.x, player.y, equippedSkin().body, 16, 120);
      } else {
        squash(0.68, 1.42);
        window.MMAudio.play("lose");
        burst(player.x, player.y, "#ff8fab", 20, 150);
      }
      finishScore();
    }
    if (bossT > 2.05 && result) phase = "result";
  }

  function update(dt) {
    clock += dt;
    updateJuice(dt);
    if (player && phase === "run") {
      updateRun(dt);
      hintT += dt;
    } else if (player && phase === "boss") {
      updateBoss(dt);
    }
  }

  function roundRect(x, y, rw, rh, r) {
    var rr = Math.max(0, Math.min(r, rw / 2, rh / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, rr);
    ctx.arcTo(x + rw, y + rh, x, y + rh, rr);
    ctx.arcTo(x, y + rh, x, y, rr);
    ctx.arcTo(x, y, x + rw, y, rr);
    ctx.closePath();
  }

  function panel(x, y, rw, rh, fill) {
    roundRect(x, y, rw, rh, 16);
    ctx.fillStyle = fill || "rgba(28, 16, 48, 0.78)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.stroke();
  }

  function drawText(text, x, y, size, color, align, stroke) {
    size = Math.max(11, size);
    ctx.font = "800 " + Math.round(size) + "px Verdana, Trebuchet MS, sans-serif";
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    var str = String(text);
    if (stroke !== false) {
      ctx.lineWidth = Math.max(3, size / 7);
      ctx.strokeStyle = stroke || "rgba(28, 16, 48, 0.92)";
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function addButton(id, x, y, bw, bh, label, kind) {
    buttons.push({ id: id, x: x, y: y, w: bw, h: bh, label: label, kind: kind || "primary" });
  }

  function drawButtons() {
    var i;
    for (i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      if (b.kind === "card") continue;
      var fill = b.kind === "primary" ? "#ffd166" : b.kind === "good" ? "#3dcc9a" : "rgba(255,255,255,0.16)";
      var ink = b.kind === "ghost" ? "#ffffff" : "#2a1b3d";
      roundRect(b.x, b.y, b.w, b.h, 18);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#2a1b3d";
      ctx.stroke();
      drawText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, Math.min(24, b.h * 0.36), ink, "center", false);
    }
  }

  function shakeOffset() {
    var mag = shake * shake * 11;
    return { x: (Math.random() * 2 - 1) * mag, y: (Math.random() * 2 - 1) * mag };
  }

  function drawCloud(x, y, s) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.ellipse(x, y, 26 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 18 * s, y + 4 * s, 18 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 18 * s, y + 6 * s, 16 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTree(x, y, s, theme, kind) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = theme.trunk;
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    roundRect(-5, -6, 10, 26, 3);
    ctx.fill();
    ctx.fillStyle = theme.tree;
    if (kind === 2) {
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.lineTo(24, -6);
      ctx.lineTo(-24, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -24, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (kind === 1) {
        ctx.beginPath();
        ctx.arc(-12, -16, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawFlower(x, y, s, hue) {
    var colors = ["#ff8fab", "#ffd166", "#ffffff", "#d0b3ff", "#ff9f68"];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = colors[hue % colors.length];
    var i;
    for (i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#fff4c8";
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBackdrop(scroll, theme) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = theme.sun;
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.14, Math.min(w, h) * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.14, Math.min(w, h) * 0.09, 0, Math.PI * 2);
    ctx.fill();
    var clouds = (level && level.decor && level.decor.clouds) || [
      { x: 0.15, y: 0.2, s: 0.9, speed: 8 },
      { x: 0.45, y: 0.35, s: 1.1, speed: 6 },
      { x: 0.72, y: 0.15, s: 0.8, speed: 10 }
    ];
    var i;
    for (i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      var cx = ((c.x * w + clock * c.speed * 14) % (w + 220)) - 80;
      var cy = h * (0.06 + (c.y % 1) * 0.2);
      drawCloud(cx, cy, c.s);
    }
    var layers = [
      { color: theme.hill[0], amp: 22, base: 0.48, parallax: 0.012, freq: 0.007 },
      { color: theme.hill[1], amp: 30, base: 0.58, parallax: 0.02, freq: 0.011 },
      { color: theme.hill[2], amp: 26, base: 0.68, parallax: 0.032, freq: 0.015 }
    ];
    for (i = 0; i < layers.length; i++) {
      var layer = layers[i];
      ctx.beginPath();
      ctx.moveTo(0, h);
      var x;
      for (x = 0; x <= w; x += 16) {
        var y = h * layer.base + Math.sin(x * layer.freq + scroll * layer.parallax) * layer.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();
    }
    var b;
    for (b = 0; b < 3; b++) {
      var bx = ((clock * (16 + b * 7) + b * 240) % (w + 100)) - 40;
      var by = h * (0.07 + b * 0.045) + Math.sin(clock * 2 + b) * 6;
      ctx.strokeStyle = "rgba(36, 24, 48, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by);
      ctx.quadraticCurveTo(bx - 2, by - 6, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 6, bx + 7, by);
      ctx.stroke();
    }
  }

  function drawRoad(theme) {
    var y0 = (player ? player.y : 0) - 400;
    var y1 = (player ? player.y : 0) + (layout.anchorY / layout.zoom) + 500;
    var steps = 16;
    function edgePath(xEdge) {
      ctx.beginPath();
      var i;
      for (i = 0; i <= steps; i++) {
        var y = y0 + ((y1 - y0) * i) / steps;
        var p = project(xEdge, y);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
    ctx.beginPath();
    var i;
    for (i = 0; i <= steps; i++) {
      var y = y0 + ((y1 - y0) * i) / steps;
      var p = project(-36, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (i = steps; i >= 0; i--) {
      var yb = y0 + ((y1 - y0) * i) / steps;
      var pb = project(WORLD_W + 36, yb);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.closePath();
    ctx.fillStyle = theme.shoulder;
    ctx.fill();

    ctx.beginPath();
    for (i = 0; i <= steps; i++) {
      var yr = y0 + ((y1 - y0) * i) / steps;
      var pr = project(0, yr);
      if (i === 0) ctx.moveTo(pr.x, pr.y);
      else ctx.lineTo(pr.x, pr.y);
    }
    for (i = steps; i >= 0; i--) {
      var yc = y0 + ((y1 - y0) * i) / steps;
      var pc = project(WORLD_W, yc);
      ctx.lineTo(pc.x, pc.y);
    }
    ctx.closePath();
    ctx.fillStyle = theme.road;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = theme.roadEdge;
    edgePath(0);
    ctx.stroke();
    edgePath(WORLD_W);
    ctx.stroke();

    var base = player ? player.y : 0;
    var dashY = Math.floor(base / 52) * 52;
    var limit = base + layout.anchorY / layout.zoom + 200;
    for (var dy = dashY; dy < limit; dy += 52) {
      var a = project(WORLD_W / 2, dy);
      var b = project(WORLD_W / 2, dy + 24);
      ctx.strokeStyle = theme.dash;
      ctx.lineWidth = Math.max(2, 5 * a.s);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function drawDecor(theme) {
    if (!level || !level.decor) return;
    var i;
    for (i = 0; i < level.decor.trees.length; i++) {
      var tree = level.decor.trees[i];
      var p = project(tree.side < 0 ? -8 : WORLD_W + 8, tree.y);
      if (p.y < -80 || p.y > h + 40) continue;
      var lean = tree.side < 0 ? -28 * tree.scale : 28 * tree.scale;
      drawTree(p.x + lean * p.s, p.y, tree.scale * p.s * layout.zoom * 0.85, theme, tree.kind);
    }
    for (i = 0; i < level.decor.flowers.length; i++) {
      var flower = level.decor.flowers[i];
      var fp = project(flower.side < 0 ? 8 : WORLD_W - 8, flower.y);
      if (fp.y < -20 || fp.y > h + 20) continue;
      var fx = fp.x + flower.side * 18 * fp.s;
      drawFlower(fx, fp.y, flower.scale * fp.s, flower.hue);
    }
  }

  function opColor(op) {
    if (op === "add") return "#2fce73";
    if (op === "sub") return "#ff4d6d";
    if (op === "mul") return "#ffc53d";
    return "#a56bff";
  }

  function drawRows() {
    if (!level) return;
    var list = level.rows.slice().sort(function (a, b) { return b.y - a.y; });
    var i;
    for (i = 0; i < list.length; i++) {
      var row = list[i];
      var probe = project(WORLD_W / 2, row.y);
      if (probe.y < -160 || probe.y > h + 180) continue;
      if (row.kind === "gate") drawGate(row);
      else if (row.kind === "pickup") drawPickups(row);
      else if (row.kind === "obstacle") drawObstacles(row);
      else if (row.kind === "coin") drawCoins(row);
    }
  }

  function drawGate(row) {
    var i;
    for (i = 0; i < row.segs.length; i++) {
      var seg = row.segs[i];
      var left = project(seg.x0, row.y);
      var right = project(seg.x1, row.y);
      var mid = project((seg.x0 + seg.x1) / 2, row.y);
      var gw = Math.max(8, right.x - left.x);
      var gh = Math.max(34, 92 * mid.s);
      var top = mid.y - gh * 0.78;
      var aligned = player && player.x >= seg.x0 && player.x < seg.x1 && Math.abs(row.y - player.y) < 360;
      ctx.globalAlpha = row.used ? 0.38 : 1;
      roundRect(left.x + 5, top, gw - 10, gh, Math.max(8, 16 * mid.s));
      ctx.fillStyle = opColor(seg.op);
      ctx.fill();
      ctx.lineWidth = Math.max(2, 4 * mid.s);
      ctx.strokeStyle = aligned ? "#ffffff" : "#2a1b3d";
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      roundRect(left.x + 10, top + 6, Math.max(4, gw - 20), Math.max(6, gh * 0.24), 8);
      ctx.fill();
      drawText(window.MMLevel.labelOf(seg), mid.x, top + gh * 0.55, Math.max(16, 34 * mid.s), "#ffffff");
      ctx.globalAlpha = 1;
    }
  }

  function drawPickups(row) {
    var i;
    for (i = 0; i < row.items.length; i++) {
      var item = row.items[i];
      if (item.taken) continue;
      var bob = Math.sin(clock * 5 + item.x * 0.05) * 6;
      var p = project(item.x, row.y);
      var palette = SKINS[(item.n + i) % SKINS.length];
      drawMonster(p.x, p.y + bob, "blob", palette, visualScale(4, p.s) * 0.62, 1, 1, clock + i, "happy", false);
      drawText("+" + item.n, p.x, p.y - 28 * p.s + bob, Math.max(13, 18 * p.s), "#ffffff");
    }
  }

  function drawObstacles(row) {
    var i;
    for (i = 0; i < row.items.length; i++) {
      var item = row.items[i];
      if (item.taken) continue;
      var p = project(item.x, row.y);
      var rad = item.r * layout.zoom * p.s;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(clock * 2.2 + item.x);
      ctx.fillStyle = "#7b4dff";
      ctx.strokeStyle = "#2a1b3d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      var k;
      for (k = 0; k < 12; k++) {
        var a = (k / 12) * Math.PI * 2;
        var rr = k % 2 === 0 ? rad : rad * 0.62;
        var px = Math.cos(a) * rr;
        var py = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawText("-" + item.n, p.x, p.y - rad - 10, Math.max(12, 16 * p.s), "#ffe4ea");
    }
  }

  function drawCoins(row) {
    var i;
    for (i = 0; i < row.items.length; i++) {
      var item = row.items[i];
      if (item.taken) continue;
      var p = project(item.x, row.y);
      var bob = Math.sin(clock * 6 + item.x) * 5;
      var squashCoin = 0.35 + Math.abs(Math.cos(clock * 4 + item.x)) * 0.65;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.scale(squashCoin, 1);
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(0, 0, 13 * p.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#b8860b";
      ctx.stroke();
      ctx.fillStyle = "#fff6d0";
      ctx.beginPath();
      ctx.arc(-3 * p.s, -3 * p.s, 3 * p.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function horn(x, y, rot, len, skin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = skin.horn;
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 6);
    ctx.quadraticCurveTo(0, -len, 6, 3);
    ctx.quadraticCurveTo(1, 8, -4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawMonster(x, y, formId, skin, scale, sqx, sqy, time, mood, crowned) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * sqx, scale * sqy);
    ctx.fillStyle = "rgba(36, 20, 48, 0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 36, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    var bob = Math.sin(time * 11) * 2;
    var step = Math.sin(time * 14);
    ctx.translate(0, bob);
    var rank = formRank(formId);

    if (formId === "mythic") {
      ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 4, 40 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (formId === "mythic" || formId === "titan") {
      var flap = Math.sin(time * 7) * 0.35;
      drawWing(-1, flap, skin);
      drawWing(1, flap, skin);
    }
    if (rank >= 2) {
      ctx.strokeStyle = skin.accent;
      ctx.fillStyle = skin.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-8, 16);
      ctx.quadraticCurveTo(-28, 20 + step * 4, -18, 28);
      ctx.lineTo(-12, 24);
      ctx.fill();
    }
    drawFoot(-16, 26, step, skin);
    drawFoot(16, 26, -step, skin);
    drawArm(-1, step, skin, rank);
    drawArm(1, -step, skin, rank);

    ctx.beginPath();
    if (rank <= 1) ctx.ellipse(0, 2, 26, 24, 0, 0, Math.PI * 2);
    else if (rank === 2) ctx.ellipse(0, 2, 26, 27, 0, 0, Math.PI * 2);
    else ctx.ellipse(0, 4, 28, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = skin.body;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#2a1b3d";
    ctx.stroke();

    ctx.fillStyle = skin.belly;
    ctx.beginPath();
    ctx.ellipse(0, 10, rank > 2 ? 15 : 13, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.ellipse(-8, -8, 8, 5, -0.6, 0, Math.PI * 2);
    ctx.fill();

    if (formId === "sprout" || rank >= 1 && formId === "sprout") {
      ctx.fillStyle = "#37b24d";
      ctx.beginPath();
      ctx.ellipse(2, -30, 7, 13, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (rank >= 2) {
      horn(-16, -18, -0.8, rank >= 4 ? 24 : 16, skin);
      horn(16, -18, 0.8, rank >= 4 ? 24 : 16, skin);
    }
    if (rank >= 3) {
      ctx.fillStyle = skin.accent;
      var m;
      for (m = -2; m <= 2; m++) {
        ctx.beginPath();
        ctx.ellipse(m * 8, -24, 5, 8, m * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (rank >= 4) {
      ctx.fillStyle = skin.accent;
      roundRect(-30, -6, 12, 16, 4);
      ctx.fill();
      ctx.stroke();
      roundRect(18, -6, 12, 16, 4);
      ctx.fill();
      ctx.stroke();
    }
    if (crowned || formId === "mythic") drawCrown();
    drawFace(mood, skin, rank);
    ctx.restore();
  }

  function drawWing(side, flap, skin) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(-18, -2);
    ctx.rotate(-0.6 + flap);
    ctx.fillStyle = skin.belly;
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(20, -24, 36, -6);
    ctx.quadraticCurveTo(22, 6, 0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawFoot(x, y, phaseStep, skin) {
    ctx.fillStyle = skin.accent;
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + phaseStep * 3, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawArm(side, phaseStep, skin, rank) {
    ctx.save();
    ctx.translate(side * 20, 2);
    ctx.rotate(side * (0.5 + phaseStep * 0.35));
    ctx.fillStyle = skin.body;
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    roundRect(-5, 0, 10, rank > 2 ? 20 : 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawCrown() {
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(-10, -36);
    ctx.lineTo(-4, -24);
    ctx.lineTo(0, -40);
    ctx.lineTo(4, -24);
    ctx.lineTo(10, -36);
    ctx.lineTo(14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ff5d73";
    ctx.beginPath();
    ctx.arc(0, -30, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFace(mood, skin, rank) {
    var squint = mood === "hurt" || mood === "lose";
    var eyeY = -2;
    function eye(x) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#2a1b3d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (squint) ctx.ellipse(x, eyeY, 6, 2.2, 0, 0, Math.PI * 2);
      else ctx.ellipse(x, eyeY, 6.2, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!squint) {
        ctx.fillStyle = "#24182f";
        ctx.beginPath();
        ctx.arc(x + 1.5, eyeY - 1, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(x + 2.6, eyeY - 2.4, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    eye(-10);
    eye(10);
    if (mood === "boss") {
      ctx.strokeStyle = "#2a1b3d";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-16, eyeY - 9);
      ctx.lineTo(-5, eyeY - 6);
      ctx.moveTo(16, eyeY - 9);
      ctx.lineTo(5, eyeY - 6);
      ctx.stroke();
    }
    ctx.fillStyle = skin.cheek;
    ctx.beginPath();
    ctx.ellipse(-16, 8, 5, 3.1, 0, 0, Math.PI * 2);
    ctx.ellipse(16, 8, 5, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a1b3d";
    ctx.lineWidth = 2.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (mood === "lose" || mood === "hurt") ctx.arc(0, 18, 6, Math.PI * 1.15, Math.PI * 1.85, false);
    else if (mood === "boss") {
      ctx.moveTo(-6, 14);
      ctx.lineTo(0, 17);
      ctx.lineTo(6, 14);
    } else ctx.arc(0, 10, 7, 0.15 * Math.PI, 0.85 * Math.PI, false);
    ctx.stroke();
    if (rank >= 3 && (mood === "boss" || mood === "win")) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(-3, 16);
      ctx.lineTo(0, 12);
      ctx.fill();
    }
  }

  function playerMood() {
    if (phase === "boss") {
      if (bossT > 0.5) return bossWin ? "win" : "lose";
      return "happy";
    }
    if (feelT > 0 && feel === "hurt") return "hurt";
    if (feelT > 0) return "happy";
    return "run";
  }

  function drawActors() {
    if (!player || !level) return;
    var bossP = project(WORLD_W / 2, level.bossY);
    var showBoss = bossP.y > -180 && bossP.y < h + 220;
    if (showBoss) drawBossMonster(bossP);
    var pp = project(player.x, player.y);
    var lunge = 0;
    if (phase === "boss" && bossT > 0.28 && bossT < 0.85) {
      var u = (bossT - 0.28) / 0.57;
      lunge = Math.sin(Math.min(1, u) * Math.PI);
    }
    if (phase === "boss") {
      if (bossWin) pp.y -= lunge * 70;
      else pp.y += lunge * 16;
    }
    var sc = visualScale(Math.max(1, player.show), pp.s);
    var runPulse = phase === "run" ? Math.sin(clock * 16) : 0;
    drawMonster(
      pp.x,
      pp.y,
      formFor(player.size).id,
      equippedSkin(),
      sc,
      stretch.x * (1 + runPulse * 0.05),
      stretch.y * (1 - runPulse * 0.05),
      clock,
      playerMood(),
      false
    );
    drawText(String(player.size), pp.x, pp.y - 46 * sc - 18, Math.max(16, 20 * sc), player.size > level.bossSize ? "#c8ffb0" : "#ffffff");
  }

  function drawBossMonster(bp) {
    var lunge = 0;
    if (phase === "boss" && bossT > 0.28 && bossT < 0.85) {
      var u = (bossT - 0.28) / 0.57;
      lunge = Math.sin(Math.min(1, u) * Math.PI);
    }
    var y = bp.y;
    if (phase === "boss") {
      if (bossWin) y += lunge * 24;
      else y += lunge * 64;
    }
    var mood = "boss";
    if (phase === "boss" && bossT > 0.55) mood = bossWin ? "hurt" : "win";
    var sc = visualScale(level.bossSize, bp.s) * 1.22;
    drawMonster(bp.x, y, formFor(level.bossSize).id, SKINS[(level.level + 1) % SKINS.length], sc, 1, 1, clock * 0.8, mood, true);
    drawText(String(level.bossSize), bp.x, y - 36 * sc - 18, Math.max(16, 20 * sc), "#ffd0dc");
    drawText("BOSS", bp.x, y - 36 * sc - 40, Math.max(12, 14 * sc), "#ffd166");
  }

  function drawWorldParticles() {
    var i;
    for (i = 0; i < particles.length; i++) {
      var p = particles[i];
      var pos = project(p.x, p.y);
      var alpha = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(1.5, p.r * pos.s), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats() {
    var i;
    for (i = 0; i < floats.length; i++) {
      var f = floats[i];
      var alpha = 1 - f.age / f.life;
      ctx.globalAlpha = Math.max(0, alpha);
      drawText(f.text, f.x, f.y, 24, f.color);
    }
    ctx.globalAlpha = 1;
  }

  function drawVignette() {
    var g = ctx.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(24, 12, 36, 0.28)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawHUD() {
    var pad = 10;
    var pillW = Math.min(138, Math.max(108, (w - 36) / 2));
    panel(pad, pad, pillW, 56);
    drawText("SIZE", pad + pillW / 2, pad + 16, 11, "#ffd166", "center", false);
    var winning = player.size > level.bossSize;
    ctx.save();
    ctx.translate(pad + pillW / 2, pad + 38);
    ctx.scale(hudPop, hudPop);
    drawText(String(player.size), 0, 0, 24, winning ? "#c8ffb0" : "#ffffff");
    ctx.restore();

    panel(w - pad - pillW, pad, pillW, 56);
    drawText("COINS", w - pad - pillW / 2, pad + 16, 11, "#ffd166", "center", false);
    drawText(String(save.coins), w - pad - pillW / 2, pad + 38, 22, "#ffd166");

    var ui = Math.max(1, Math.min(1.7, h / 640));
    var barW = w - pad * 2;
    var barX = pad;
    var barY = h - 72;
    var labelY = h - 28;
    if (layout.aspect >= 1 && w > pillW * 2 + 220) {
      barW = Math.min(520, w - pillW * 2 - 48);
      barX = (w - barW) / 2;
      barY = 18;
      labelY = 18 + 30 * ui;
    }
    roundRect(barX, barY, barW, 12 * ui, 6 * ui);
    ctx.fillStyle = "rgba(20, 12, 32, 0.55)";
    ctx.fill();
    var prog = Math.max(0.02, Math.min(1, player.y / level.bossY));
    roundRect(barX, barY, Math.max(12, barW * prog), 12 * ui, 6 * ui);
    ctx.fillStyle = winning ? "#3dcc9a" : "#ffd166";
    ctx.fill();
    var theme = runTheme();
    var form = formFor(player.size);
    var caption = theme.name + "  ·  Boss " + level.bossSize;
    ctx.font = "800 " + Math.round(15 * ui) + "px Verdana, Trebuchet MS, sans-serif";
    var chipW = Math.min(barW, ctx.measureText(caption).width + 28);
    panel((w - chipW) / 2, labelY - 16 * ui, chipW, 32 * ui, "rgba(28, 16, 48, 0.82)");
    drawText(caption, w / 2, labelY, 15 * ui, "#ffffff", "center", false);
    var pipY = layout.aspect >= 1 ? labelY + 26 * ui : barY - 16;
    var pipStart = barX + barW / 2 - (FORMS.length - 1) * 9;
    var pi;
    for (pi = 0; pi < FORMS.length; pi++) {
      var on = player.size >= FORMS[pi].min;
      ctx.beginPath();
      ctx.fillStyle = on ? "#ffd166" : "rgba(255,255,255,0.35)";
      ctx.arc(pipStart + pi * 18, pipY, on ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (layout.wide && (w - layout.roadW) / 2 > 210) {
      panel(18, h * 0.38, 168, 132);
      drawText("BEST", 102, h * 0.38 + 28, 13, "#ffd166", "center", false);
      drawText(String(save.bestScore), 102, h * 0.38 + 62, 28, "#ffffff");
      drawText("Lv " + save.level, 102, h * 0.38 + 98, 16, "#ffffff");
      panel(w - 186, h * 0.38, 168, 132);
      drawText("FORM", w - 102, h * 0.38 + 28, 13, "#ffd166", "center", false);
      drawText(form.name, w - 102, h * 0.38 + 64, 22, "#ffffff");
      drawText("Start " + (1 + save.startBonus), w - 102, h * 0.38 + 98, 15, "#ffffff");
    }
  }

  function drawEvolve() {
    if (!evolve) return;
    var u = evolve.age / evolve.life;
    var pop = u < 0.18 ? u / 0.18 : 1;
    var alpha = u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(w / 2, Math.max(96, layout.horizon * 0.62));
    ctx.scale(0.7 + pop * 0.3, 0.7 + pop * 0.3);
    drawText(evolve.name.toUpperCase() + "!", 0, 0, Math.min(52, w * 0.11), "#ffd166");
    ctx.restore();
  }

  function drawHint() {
    if (!(save.runs <= 2 && hintT < 6.5 && phase === "run") || evolve) return;
    var hintY = layout.horizon - 26;
    ctx.globalAlpha = 0.65 + Math.sin(clock * 5) * 0.3;
    drawText("Drag to steer", w / 2, hintY, Math.min(22, w * 0.05), "#ffffff");
    ctx.globalAlpha = 1;
  }

  function drawRun() {
    buttons = [];
    if (!player || !level) return;
    var theme = runTheme();
    drawBackdrop(player.y, theme);
    var sk = shakeOffset();
    ctx.save();
    ctx.translate(sk.x, sk.y);
    drawRoad(theme);
    drawDecor(theme);
    drawRows();
    drawActors();
    drawWorldParticles();
    ctx.restore();
    drawVignette();
    if (flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + Math.min(0.5, flash * 0.45) + ")";
      ctx.fillRect(0, 0, w, h);
    }
    drawFloats();
    if (phase !== "result") {
      drawHUD();
      if (!evolve && phase === "run" && level.bossY - player.y < 1500) {
        drawText("BOSS AHEAD", w / 2, h * (layout.aspect < 1 ? 0.18 : 0.16), 22, "#ffd0dc");
      }
      drawEvolve();
      drawHint();
    }
  }

  function drawLoading() {
    buttons = [];
    drawBackdrop(clock * 30, THEMES[0]);
    var bounce = Math.sin(clock * 6) * 10;
    drawMonster(w / 2, h * 0.46 + bounce, "blob", SKINS[0], Math.min(2.4, Math.min(w, h) / 220), 1.05, 0.95, clock, "happy", false);
    drawText("MERGE MONSTERS", w / 2, h * 0.18, Math.min(42, w * 0.08), "#ffffff");
    drawText("RUN", w / 2, h * 0.18 + Math.min(42, w * 0.08), Math.min(22, w * 0.045), "#ffd166");
    var dots = ".".repeat(1 + Math.floor(clock * 2) % 3);
    drawText("Loading" + dots, w / 2, h * 0.72, 22, "#ffffff");
  }

  function drawMenu() {
    buttons = [];
    var theme = themeForLevel(save.level);
    drawBackdrop(clock * 24, theme);
    var colW = Math.min(420, w - 36);
    var colX = (w - colW) / 2;
    var titleSize = Math.min(48, w * 0.072, h * 0.09);
    var titleY = Math.max(32, h * 0.09);
    drawText("MERGE MONSTERS", w / 2, titleY, titleSize, "#ffffff");
    drawText("RUN", w / 2, titleY + titleSize * 1.05, titleSize * 0.46, "#ffd166");

    var hintY = h - 16;
    var shopH = 50;
    var playH = 56;
    var statsH = 54;
    var shopY = hintY - 22 - shopH;
    var playY = shopY - 12 - playH;
    var statsY = playY - 14 - statsH;
    if (statsY < titleY + titleSize + 80) {
      shopY = h - 12 - shopH;
      playY = shopY - 10 - playH;
      statsY = playY - 10 - statsH;
      hintY = 0;
    }

    var heroTop = titleY + titleSize * 1.45;
    var heroBottom = statsY - 18;
    var heroRoom = Math.max(48, heroBottom - heroTop);
    var hero = Math.min(2.05, heroRoom / 86, w / 300);
    var heroY = heroTop + heroRoom * 0.58;
    if (layout.aspect > 1.35 && (w - colW) / 2 > 150) {
      var side = Math.min(hero * 0.72, 1.35);
      drawMonster(Math.min(w * 0.14, colX - 70), heroY + 10, "imp", equippedSkin(), side, 1, 1, clock, "happy", false);
      drawMonster(Math.max(w * 0.86, colX + colW + 70), heroY + 6, "beast", equippedSkin(), side, 1, 1, clock + 0.6, "happy", false);
    }
    drawMonster(w / 2, heroY, "beast", equippedSkin(), hero, 1 + Math.sin(clock * 8) * 0.04, 1 - Math.sin(clock * 8) * 0.04, clock, "happy", false);
    var capY = heroY + hero * 64;
    if (capY < statsY - 8) {
      drawText("Grow from Blob to Mythic", w / 2, capY, Math.min(18, w * 0.04), "#ffffff");
    }

    panel(colX, statsY, colW, statsH);
    drawText("Lv " + save.level + "    Best " + save.bestScore + "    Coins " + save.coins, w / 2, statsY + 18, 15, "#ffffff", "center", false);
    drawText("Start size " + (1 + save.startBonus), w / 2, statsY + 38, 13, "#ffd166", "center", false);

    var pulse = 0.35 + (0.5 + Math.sin(clock * 3) * 0.5) * 0.25;
    roundRect(colX - 4, playY - 4, colW + 8, playH + 8, 22);
    ctx.fillStyle = "rgba(255, 209, 102, " + pulse + ")";
    ctx.fill();
    addButton("play", colX, playY, colW, playH, "PLAY", "primary");
    addButton("shop", colX, shopY, colW, shopH, "SHOP", "ghost");
    if (hintY > shopY + shopH) {
      drawText("Drag through gates. Outgrow the boss.", w / 2, hintY, Math.max(14, Math.min(22, h * 0.022)), "#ffffff");
    }
    drawButtons();
  }

  function layoutShop() {
    var pad = 14;
    addButton("back", pad, pad, 112, 46, "BACK", "ghost");
    var gridTop = 78;
    var cols = w >= 1100 ? 6 : w >= 760 ? 3 : 2;
    var rows = Math.ceil(SKINS.length / cols);
    var gap = 10;
    var gridW = Math.min(w - 28, cols >= 6 ? 1140 : 720);
    var gx = (w - gridW) / 2;
    var cardW = (gridW - gap * (cols - 1)) / cols;
    var available = h - gridTop - 92;
    var cardH = Math.max(108, Math.min(168, (available - gap * (rows - 1)) / rows));
    var i;
    for (i = 0; i < SKINS.length; i++) {
      var c = i % cols;
      var r = Math.floor(i / cols);
      addButton(
        "skin:" + SKINS[i].id,
        gx + c * (cardW + gap),
        gridTop + r * (cardH + gap),
        cardW,
        cardH,
        SKINS[i].name,
        "card"
      );
    }
    var upgradeY = gridTop + rows * (cardH + gap) + 6;
    var label;
    if (save.startBonus >= 8) label = "Start size " + (1 + save.startBonus) + " maxed";
    else label = "Start size " + (2 + save.startBonus) + " (" + upgradeCost() + " coins)";
    addButton("upgrade", gx, Math.min(upgradeY, h - 78), gridW, 58, label, "primary");
  }

  function drawSkinCard(b) {
    var id = b.id.slice(5);
    var skin = skinById(id);
    var owned = save.skins.indexOf(id) >= 0;
    var equipped = save.equippedSkin === id;
    roundRect(b.x, b.y, b.w, b.h, 16);
    ctx.fillStyle = equipped ? "rgba(255, 209, 102, 0.96)" : "rgba(28, 18, 48, 0.84)";
    ctx.fill();
    ctx.lineWidth = equipped ? 4 : 2;
    ctx.strokeStyle = "#2a1b3d";
    ctx.stroke();
    var cx = b.x + b.w / 2;
    var scale = Math.min(0.95, b.w / 150, b.h / 150);
    drawMonster(cx, b.y + b.h * 0.42, "imp", skin, scale, 1, 1, clock, "happy", false);
    var ink = equipped ? "#2a1b3d" : "#ffffff";
    drawText(skin.name, cx, b.y + b.h - 34, 15, ink, "center", false);
    var status = equipped ? "Equipped" : owned ? "Equip" : skin.price + " coins";
    var statusColor = equipped ? "#7a5200" : owned ? "#b6ff9a" : "#ffd166";
    drawText(status, cx, b.y + b.h - 16, 12, statusColor, "center", false);
  }

  function drawShop() {
    buttons = [];
    layoutShop();
    drawBackdrop(clock * 20, themeForLevel(save.level));
    ctx.fillStyle = "rgba(20, 12, 32, 0.28)";
    ctx.fillRect(0, 0, w, h);
    drawText("SHOP", w / 2, 36, Math.min(32, w * 0.07), "#ffffff");
    drawText(save.coins + " coins", w - 16, 36, 16, "#ffd166", "right", false);
    var i;
    for (i = 0; i < buttons.length; i++) {
      if (buttons[i].kind === "card") drawSkinCard(buttons[i]);
    }
    drawButtons();
  }

  function drawResult() {
    if (!result) return;
    ctx.fillStyle = "rgba(16, 10, 28, 0.55)";
    ctx.fillRect(0, 0, w, h);
    var colW = Math.min(460, w - 28);
    var colX = (w - colW) / 2;
    var cardH = Math.min(520, h - 24);
    var cardY = Math.max(12, (h - cardH) / 2);
    panel(colX, cardY, colW, cardH, "rgba(28, 16, 48, 0.94)");
    var title = result.win ? "BIGGER!" : "TOO SMALL";
    var titleColor = result.win ? "#ffd166" : "#ff8fab";
    drawText(title, w / 2, cardY + 42, Math.min(40, colW * 0.12), titleColor);
    drawText(result.win ? "The boss steps aside." : "Get bigger and try again.", w / 2, cardY + 74, 15, "#ffffff", "center", false);
    var my = cardY + 150;
    drawMonster(w / 2 - colW * 0.22, my, formFor(result.size).id, equippedSkin(), 1.15, 1, 1, clock, result.win ? "win" : "lose", false);
    drawMonster(w / 2 + colW * 0.22, my, formFor(result.boss).id, SKINS[1], 1.25, 1, 1, clock, result.win ? "hurt" : "boss", true);
    drawText("You " + result.size, w / 2 - colW * 0.22, my + 58, 16, "#c8ffb0");
    drawText("Boss " + result.boss, w / 2 + colW * 0.22, my + 58, 16, "#ffd0dc");
    drawText("Score " + result.score, w / 2, my + 96, 22, "#ffffff");
    drawText("+" + result.gained + " coins    Best " + result.best, w / 2, my + 124, 15, "#ffd166", "center", false);
    var by = cardY + cardH - 150;
    if (w < 720) {
      addButton("again", colX + 16, by, colW - 32, 52, "RUN AGAIN", "primary");
      addButton("shop", colX + 16, by + 60, (colW - 40) / 2, 46, "SHOP", "ghost");
      addButton("home", colX + 24 + (colW - 40) / 2, by + 60, (colW - 40) / 2, 46, "HOME", "ghost");
    } else {
      var bw = (colW - 48) / 3;
      addButton("again", colX + 16, by + 20, bw, 52, "RUN AGAIN", "primary");
      addButton("shop", colX + 24 + bw, by + 20, bw, 52, "SHOP", "ghost");
      addButton("home", colX + 32 + bw * 2, by + 20, bw, 52, "HOME", "ghost");
    }
    drawButtons();
  }

  function drawPause() {
    ctx.fillStyle = "rgba(16, 10, 28, 0.45)";
    ctx.fillRect(0, 0, w, h);
    drawText("Paused", w / 2, h / 2, Math.min(48, w * 0.1), "#ffffff");
  }

  function drawToast() {
    if (!toast) return;
    var alpha = toast.age < 0.15 ? toast.age / 0.15 : toast.age > 1.3 ? Math.max(0, 1 - (toast.age - 1.3) / 0.4) : 1;
    ctx.globalAlpha = alpha;
    var tw = Math.min(280, w - 40);
    panel((w - tw) / 2, h * 0.42, tw, 48, "rgba(28, 16, 48, 0.92)");
    drawText(toast.text, w / 2, h * 0.42 + 24, 16, "#ffd166", "center", false);
    ctx.globalAlpha = 1;
  }

  function render() {
    syncSize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (phase === "load") drawLoading();
    else if (phase === "menu") drawMenu();
    else if (phase === "shop") drawShop();
    else {
      drawRun();
      if (phase === "result") drawResult();
    }
    if (toast && phase !== "load") drawToast();
    if (paused && phase !== "load") drawPause();
  }

  function loop(now) {
    if (!lastTs) lastTs = now;
    var dt = (now - lastTs) / 1000;
    lastTs = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (!paused) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  async function beginLoad() {
    var loadPromise;
    try {
      loadPromise = ytgame.game.loadData();
    } catch (err) {
      loadPromise = Promise.resolve("");
    }
    var wrapped = Promise.resolve(loadPromise).then(
      function (data) {
        return typeof data === "string" ? data : "";
      },
      function () {
        return "";
      }
    );
    var raced = await Promise.race([
      wrapped.then(function (data) { return { ok: true, data: data }; }),
      sleep(3000).then(function () { return { ok: false, data: "" }; })
    ]);
    var elapsed = performance.now() - bootT;
    if (elapsed < 480) await sleep(480 - elapsed);
    if (raced.ok) {
      if (!progressed) save = normalizeSave(raced.data);
      saveReady = true;
    } else {
      wrapped.then(function (data) {
        if (!progressed) save = normalizeSave(data);
        saveReady = true;
        if (progressed) persist();
        if (save.bestScore > 0) submitBest();
      });
    }
    phase = "menu";
    render();
    if (!didReady) {
      didReady = true;
      try { ytgame.game.gameReady(); } catch (err) {}
    }
    if (saveReady && save.bestScore > 0) submitBest();
  }

  function boot() {
    bootT = performance.now();
    resize();
    bindInput();
    bindSdk();
    phase = "load";
    render();
    if (!didFirst) {
      didFirst = true;
      try { ytgame.game.firstFrameReady(); } catch (err) {}
    }
    requestAnimationFrame(loop);
    beginLoad().catch(function () {
      if (!saveReady) {
        save = normalizeSave("");
        saveReady = true;
      }
      phase = "menu";
      if (!didReady) {
        didReady = true;
        try { ytgame.game.gameReady(); } catch (err) {}
      }
    });
  }

  window.__mm = {
    phase: function () { return phase; },
    paused: function () { return paused; },
    size: function () { return player ? player.size : 0; },
    form: function () { return player ? formFor(player.size).id : "blob"; },
    x: function () { return player ? player.x : 0; },
    y: function () { return player ? player.y : 0; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    buttons: function () {
      return buttons.map(function (b) {
        return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h };
      });
    },
    audio: function () { return audioEnabled; },
    boss: function () { return level ? level.bossSize : 0; },
    evolve: function () { return evolve ? evolve.name : ""; },
    ready: function () { return didReady; }
  };

  boot();
})();
