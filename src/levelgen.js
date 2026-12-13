(function (root) {
  "use strict";

  var WORLD_W = 300;
  var PLAYER_R = 16;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function applyOp(size, op) {
    var s = size | 0;
    var n = op.n | 0;
    if (n < 1) n = 1;
    if (op.op === "add") s += n;
    else if (op.op === "sub") s -= n;
    else if (op.op === "mul") s *= n;
    else if (op.op === "div") s = Math.floor(s / n);
    if (s < 1) s = 1;
    if (s > 9999) s = 9999;
    return s;
  }

  function labelOf(op) {
    if (op.op === "add") return "+" + op.n;
    if (op.op === "sub") return "-" + op.n;
    if (op.op === "mul") return "x" + op.n;
    return "/" + op.n;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function positiveOp(rng, level, budget) {
    var roll = rng();
    if (roll < 0.16 && budget.x3 > 0) {
      budget.x3 -= 1;
      return { op: "mul", n: 3 };
    }
    if (roll < 0.38 && budget.mul > 0) {
      budget.mul -= 1;
      return { op: "mul", n: 2 };
    }
    var hi = 2 + Math.floor(Math.min(level, 14) * 0.3);
    var n = 1 + Math.floor(rng() * hi);
    if (n > 5) n = 5;
    return { op: "add", n: n };
  }

  function negativeOp(rng, level, budget) {
    if (rng() < 0.24 && budget.div > 0) {
      budget.div -= 1;
      return { op: "div", n: 2 };
    }
    var n = 1 + Math.floor(rng() * (1 + Math.min(level, 16) * 0.28));
    if (n > 6) n = 6;
    return { op: "sub", n: n };
  }

  function makeOp(rng, level, positive, budget) {
    return positive ? positiveOp(rng, level, budget) : negativeOp(rng, level, budget);
  }

  function spreadX(count, rng, margin) {
    var xs = [];
    var usable = WORLD_W - margin * 2;
    for (var i = 0; i < count; i++) {
      var base = margin + ((i + 0.5) * usable) / count;
      var jitter = (rng() - 0.5) * (usable / count) * 0.45;
      xs.push(clamp(base + jitter, margin, WORLD_W - margin));
    }
    return xs;
  }

  function makeGate(rng, level, forced, budget) {
    var count = forced ? 3 : rng() < 0.38 + Math.min(level, 12) * 0.015 ? 3 : 2;
    var danger = Math.min(0.55, 0.16 + (level - 1) * 0.02);
    var segs = [];
    var i;
    for (i = 0; i < count; i++) {
      segs.push(makeOp(rng, level, rng() > danger, budget));
    }
    if (forced) {
      segs[0] = { op: "add", n: 2 };
      segs[1] = { op: "add", n: 3 };
      segs[2] = { op: "add", n: 2 };
    } else if (rng() < 0.88) {
      var idx = Math.floor(rng() * count);
      segs[idx] = positiveOp(rng, level, budget);
    }
    var out = [];
    for (i = 0; i < count; i++) {
      out.push({
        x0: (WORLD_W / count) * i,
        x1: (WORLD_W / count) * (i + 1),
        op: segs[i].op,
        n: segs[i].n,
      });
    }
    return out;
  }

  function overlapsObstacle(x, items) {
    for (var i = 0; i < items.length; i++) {
      if (Math.abs(x - items[i].x) < PLAYER_R + items[i].r) return items[i];
    }
    return null;
  }

  function makeObstacles(rng, level) {
    var count = level < 2 ? 1 : rng() < 0.55 ? 1 : 2;
    var items = [];
    var guard = 0;
    while (items.length < count && guard < 12) {
      guard++;
      var r = 24 + Math.floor(rng() * 12);
      var x = 40 + rng() * (WORLD_W - 80);
      var trial = items.concat([{ x: x, r: r }]);
      var safe = false;
      var step;
      for (step = 18; step <= WORLD_W - 18; step += 8) {
        if (!overlapsObstacle(step, trial)) {
          safe = true;
          break;
        }
      }
      if (!safe) continue;
      var n = 2 + Math.floor(rng() * (1 + Math.min(level, 10) * 0.35));
      if (n > 8) n = 8;
      items.push({ x: x, r: r, n: n, taken: false });
    }
    return items;
  }

  function segmentAt(segs, x) {
    var i;
    for (i = 0; i < segs.length; i++) {
      var last = i === segs.length - 1;
      if (x >= segs[i].x0 && (last ? x <= segs[i].x1 : x < segs[i].x1)) return segs[i];
    }
    return segs[0];
  }

  function bestSegment(segs, size) {
    var best = segs[0];
    var bestSize = -1;
    var i;
    for (i = 0; i < segs.length; i++) {
      var ns = applyOp(size, segs[i]);
      if (ns > bestSize) {
        bestSize = ns;
        best = segs[i];
      }
    }
    return best;
  }

  function secondBest(segs, size, best) {
    var pick = null;
    var pickSize = -1;
    var i;
    for (i = 0; i < segs.length; i++) {
      if (segs[i] === best) continue;
      var ns = applyOp(size, segs[i]);
      if (ns > pickSize) {
        pickSize = ns;
        pick = segs[i];
      }
    }
    return pick || best;
  }

  function safeX(items, prefer) {
    var bestX = prefer;
    var bestD = -1;
    var step;
    for (step = 16; step <= WORLD_W - 16; step += 4) {
      var minD = 9999;
      var i;
      for (i = 0; i < items.length; i++) {
        var d = Math.abs(step - items[i].x) - items[i].r;
        if (d < minD) minD = d;
      }
      var score = minD - Math.abs(step - prefer) * 0.15;
      if (score > bestD) {
        bestD = score;
        bestX = step;
      }
    }
    return bestX;
  }

  function simulate(rows, startSize, policy, seed) {
    var rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    var size = startSize | 0;
    if (size < 1) size = 1;
    var x = WORLD_W / 2;
    var i;
    for (i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (row.kind === "gate") {
        var seg;
        if (policy === "perfect") seg = bestSegment(row.segs, size);
        else if (policy === "sloppy") seg = segmentAt(row.segs, x);
        else {
          var best = bestSegment(row.segs, size);
          seg = rng() < 0.7 ? best : secondBest(row.segs, size, best);
        }
        x = (seg.x0 + seg.x1) / 2;
        size = applyOp(size, seg);
      } else if (row.kind === "pickup") {
        var item = null;
        var j;
        if (policy === "sloppy") {
          for (j = 0; j < row.items.length; j++) {
            if (Math.abs(row.items[j].x - x) < PLAYER_R + row.items[j].r) {
              if (!item || row.items[j].n > item.n) item = row.items[j];
            }
          }
        } else if (policy === "casual" && rng() < 0.22) {
          item = null;
        } else {
          for (j = 0; j < row.items.length; j++) {
            if (!item || row.items[j].n > item.n) item = row.items[j];
          }
        }
        if (item) {
          x = item.x;
          size = applyOp(size, { op: "add", n: item.n });
        }
      } else if (row.kind === "obstacle") {
        if (policy === "sloppy") {
          var hit = overlapsObstacle(x, row.items);
          if (hit) size = applyOp(size, { op: "sub", n: hit.n });
        } else if (policy === "casual" && rng() < 0.18) {
          var bumped = overlapsObstacle(x, row.items);
          if (bumped) size = applyOp(size, { op: "sub", n: bumped.n });
        } else {
          var current = overlapsObstacle(x, row.items);
          if (current) x = safeX(row.items, x);
        }
      }
    }
    return size;
  }

  function generateLevel(level, seed, startSize) {
    var L = level | 0;
    if (L < 1) L = 1;
    var start = startSize | 0;
    if (start < 1) start = 1;
    var rng = mulberry32(seed >>> 0);
    var budget = {
      mul: 1 + Math.min(2, Math.floor((L - 1) / 5)),
      x3: L >= 9 ? 1 : 0,
      div: 1 + Math.floor((L - 1) / 7),
    };
    var duration = Math.min(46, 34 + Math.min(L - 1, 16) * 0.7);
    var speed = 400 + Math.min(L - 1, 18) * 10;
    var distance = Math.round(speed * duration);
    var spacing = Math.max(360, 520 - Math.min(L - 1, 18) * 8);
    var rows = [];
    rows.push({ kind: "gate", y: 520, segs: makeGate(rng, L, true, budget) });
    rows.push({
      kind: "pickup",
      y: 1060,
      items: [
        { x: 78, n: 1, r: 18, taken: false },
        { x: 150, n: 2, r: 20, taken: false },
        { x: 222, n: 1, r: 18, taken: false },
      ],
    });

    var y = 1620;
    var endY = distance - 900;
    var guard = 0;
    while (y < endY && guard < 80) {
      guard++;
      var roll = rng();
      var gateCut = 0.4 - Math.min(L, 16) * 0.004;
      var pickupCut = gateCut + 0.26 - Math.min(L, 16) * 0.004;
      var coinCut = pickupCut + 0.14;
      if (roll < gateCut) {
        rows.push({ kind: "gate", y: Math.round(y), segs: makeGate(rng, L, false, budget) });
      } else if (roll < pickupCut) {
        var pc = 1 + Math.floor(rng() * 3);
        var pxs = spreadX(pc, rng, 36);
        var items = [];
        var p;
        for (p = 0; p < pc; p++) {
          var pn = 1 + Math.floor(rng() * (1 + Math.min(L, 8) * 0.35));
          if (pn > 6) pn = 6;
          items.push({ x: Math.round(pxs[p]), n: pn, r: 18, taken: false });
        }
        rows.push({ kind: "pickup", y: Math.round(y), items: items });
      } else if (roll < coinCut) {
        var cc = 1 + Math.floor(rng() * 3);
        var cxs = spreadX(cc, rng, 40);
        var coins = [];
        var c;
        for (c = 0; c < cc; c++) {
          coins.push({
            x: Math.round(cxs[c]),
            n: rng() < 0.85 ? 1 : 2,
            r: 14,
            taken: false,
          });
        }
        rows.push({ kind: "coin", y: Math.round(y), items: coins });
      } else {
        var obs = makeObstacles(rng, L);
        if (obs.length) rows.push({ kind: "obstacle", y: Math.round(y), items: obs });
      }
      y += spacing + Math.floor(rng() * 70);
    }

    var tuned = tuneBoss(rows, L, start, seed >>> 0);
    var decor = makeDecor(rng, distance);

    return {
      level: L,
      seed: seed >>> 0,
      startSize: start,
      speed: speed,
      duration: duration,
      bossY: distance,
      bossSize: tuned.boss,
      rows: rows,
      decor: decor,
      stats: {
        perfect: tuned.perfect,
        casual: tuned.casual,
        sloppy: tuned.sloppy,
      },
    };
  }

  function tuneBoss(rows, level, startSize, seed) {
    var perfect = simulate(rows, startSize, "perfect", seed);
    var casual = simulate(rows, startSize, "casual", seed);
    var sloppy = simulate(rows, startSize, "sloppy", seed);
    var refPerfect = startSize === 1 ? perfect : simulate(rows, 1, "perfect", seed);
    var refSloppy = startSize === 1 ? sloppy : simulate(rows, 1, "sloppy", seed);
    var t = Math.min(0.76, 0.46 + (level - 1) * 0.022);
    var boss = Math.round(refSloppy + (refPerfect - refSloppy) * t);
    var mercy = 1 - Math.min(0.15, Math.max(0, startSize - 1) * 0.02);
    boss = Math.round(boss * mercy);
    var margin = Math.max(2, Math.round(perfect * 0.05));
    if (boss > perfect - margin) boss = perfect - margin;
    if (boss < 4) boss = 4;
    if (boss >= perfect) boss = Math.max(4, perfect - 1);
    return { boss: boss, perfect: perfect, casual: casual, sloppy: sloppy };
  }

  function makeDecor(rng, distance) {
    var trees = [];
    var flowers = [];
    var clouds = [];
    var y;
    for (y = 200; y < distance; y += 280 + Math.floor(rng() * 160)) {
      trees.push({
        side: rng() < 0.5 ? -1 : 1,
        y: y,
        scale: 0.75 + rng() * 0.7,
        kind: Math.floor(rng() * 3),
      });
    }
    for (y = 120; y < distance; y += 140 + Math.floor(rng() * 90)) {
      flowers.push({
        side: rng() < 0.5 ? -1 : 1,
        y: y + Math.floor(rng() * 40),
        hue: Math.floor(rng() * 5),
        scale: 0.6 + rng() * 0.7,
      });
    }
    var c;
    for (c = 0; c < 7; c++) {
      clouds.push({
        x: rng(),
        y: rng(),
        s: 0.6 + rng() * 1.1,
        speed: 4 + rng() * 10,
      });
    }
    return { trees: trees, flowers: flowers, clouds: clouds };
  }

  root.MMLevel = {
    WORLD_W: WORLD_W,
    PLAYER_R: PLAYER_R,
    generate: generateLevel,
    applyOp: applyOp,
    labelOf: labelOf,
    simulate: simulate,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
