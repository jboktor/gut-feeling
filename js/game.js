/* Gut Feeling: the runner, the live gut view, and the screens. */
(function () {
  'use strict';
  var S = window.GutSim, A = window.GutArt;
  var FOODS = S.FOODS, TAXA = S.TAXA, NUT = S.NUTRIENTS, QUIET = S.QUIET;
  var clamp = A.clamp, TAU = Math.PI * 2;
  var FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif';

  var DAYS = 7, DAY_LEN = 11, RUN_LEN = DAYS * DAY_LEN;
  var GROUND = 40, CHAR_X = 66, GRAV = 1500, JUMP_V = 545;
  var LOW_Y = 19, HIGH_Y = 96, FOOD_R = 13;
  var PER = 10; // microbes drawn per unit of abundance
  var HINTS = ['Tap to jump and grab it', 'Jump over food to skip it', 'High or low? You choose'];

  var cv = document.getElementById('game'), ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1, L = null, st = null, paused = false;
  function $(id) { return document.getElementById(id); }
  function font(w, px) { return w + ' ' + px.toFixed(1) + 'px ' + FONT; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function easeOutBack(t) { var c = 1.70158; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; }

  /* ---------------- sound ---------------- */
  var AC = null, muted = false;
  try { muted = localStorage.getItem('gf_mute') === '1'; } catch (e) {}
  function audioOn() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (C) { try { AC = new C(); } catch (e) { AC = null; } }
  }
  function tone(f0, f1, dur, type, vol, delay) {
    if (muted || !AC) return;
    var t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.03);
  }
  var sfx = {
    jump: function () { tone(380, 640, 0.11, 'sine', 0.12); },
    jump2: function () { tone(520, 860, 0.1, 'sine', 0.1); },
    good: function () { tone(660, 680, 0.1, 'triangle', 0.14); tone(990, 1000, 0.16, 'triangle', 0.12, 0.08); },
    live: function () { tone(520, 540, 0.1, 'triangle', 0.13); tone(780, 800, 0.1, 'triangle', 0.11, 0.07); tone(1040, 1050, 0.14, 'triangle', 0.1, 0.14); },
    junk: function () { tone(210, 120, 0.2, 'square', 0.06); },
    day: function () { tone(523, 523, 0.12, 'sine', 0.08); tone(659, 659, 0.12, 'sine', 0.08, 0.1); tone(784, 784, 0.2, 'sine', 0.08, 0.2); },
    end: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.22, 'triangle', 0.1, i * 0.12); }); }
  };

  /* ---------------- layout ---------------- */
  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(vw * DPR); cv.height = Math.round(vh * DPR);
    cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
    W = vw; H = vh;
    var land = vw > vh * 1.15, world, gut, stage, old = L;
    if (land) {
      var sh = Math.min(vh, 700), sw = Math.min(vw, Math.max(sh * 1.8, 640), 1240);
      stage = { x: Math.round((vw - sw) / 2), y: Math.round((vh - sh) / 2), w: sw, h: sh };
      world = { x: stage.x, y: stage.y, w: Math.round(sw * 0.56), h: sh };
      gut = { x: stage.x + world.w, y: stage.y, w: sw - world.w, h: sh };
    } else {
      var pw = Math.min(vw, 560);
      stage = { x: Math.round((vw - pw) / 2), y: 0, w: pw, h: vh };
      world = { x: stage.x, y: 0, w: pw, h: Math.round(vh * 0.43) };
      gut = { x: stage.x, y: world.h, w: pw, h: vh - world.h };
    }
    var s = Math.min(world.w / 300, world.h / 236);
    var u = clamp(Math.min(gut.w / 390, gut.h / 440), 0.8, 1.35);
    L = { land: land, stage: stage, world: world, gut: gut, s: s, u: u, vw: world.w / s, vh: world.h / s };
    L.pad = 8 * u; L.legY = 21 * u; L.rowH = 23 * u;
    L.gaugeY = L.legY + 2 * L.rowH + 4 * u;
    L.lumTop = L.gaugeY + 21 * u;
    L.epiH = clamp(gut.h * 0.095, 26 * u, 46 * u);
    L.epiTop = gut.h - L.epiH;
    L.mucMax = gut.h * 0.15;
    L.mu = 0.94 * u;
    L.nCell = Math.max(8, Math.round(gut.w / (27 * u)));
    buildSprites();
    if (old && st) {
      var kx = gut.w / old.gut.w, ky = gut.h / old.gut.h;
      st.agents.forEach(function (a) { a.x *= kx; a.y *= ky; });
      st.bits.forEach(function (b) { b.x *= kx; b.y *= ky; b.ty *= ky; });
      st.buty.length = 0;
    }
  }

  var spr = { food: {}, mic: {} };
  function buildSprites() {
    FOODS.forEach(function (f) {
      spr.food[f.id] = A.sprite(44, L.s * DPR, function (c) { A.food[f.id](c); });
    });
    TAXA.forEach(function (t) {
      spr.mic[t.id] = [-1, 0, 1].map(function (m) {
        return A.sprite(46, L.mu * DPR, function (c) { A.microbe(c, t.id, m, t.color, L.mu * DPR); });
      });
    });
  }
  var iconCache = {};
  function iconURL(kind, id) {
    var k = kind + id;
    if (!iconCache[k]) {
      iconCache[k] = (kind === 'food'
        ? A.sprite(44, 2.4, function (c) { A.food[id](c); })
        : A.sprite(44, 2.4, function (c) { A.microbe(c, id, 0, S.TAXON_BY_ID[id].color, 2.4); })).toDataURL();
    }
    return iconCache[k];
  }

  /* ---------------- state ---------------- */
  function reset(mode) {
    st = {
      mode: mode, t: 0, clock: st ? st.clock : 0, dist: st ? st.dist : 0, day: 1, speed: 116,
      ch: { y: 0, vy: 0, ground: true, jumps: 0, phase: 0, blink: 0, blinkT: 2, squash: 0 },
      foods: [], pops: [], nextSpawn: 0, group: 0, bagP: [], bagJ: [],
      sim: S.createSim(), agents: [], bits: [], buty: [], butyAcc: 0, cellGlow: [], digest: [],
      msgs: [], msg: null, flags: {}, quiet: {}, lastQuiet: -99, mood: {}, trend: {}, cool: {}, told: {},
      toast: null, banner: null, jumped: false, eaten: {}, hist: [], histT: 0, endT: 0, shownH: 0
    };
    st.nextSpawn = st.dist + 250;
    st.shownH = st.sim.H;
    TAXA.forEach(function (t) {
      st.quiet[t.id] = st.sim.a[t.id] < QUIET; st.cool[t.id] = 0; st.mood[t.id] = 0; st.trend[t.id] = 0;
      var n = Math.max(1, Math.round(st.sim.a[t.id] * PER));
      for (var i = 0; i < n; i++) spawnAgent(t.id, false);
    });
  }

  function zone() {
    var u = L.u, mucTop = L.epiTop - L.mucMax * st.sim.M;
    var lo = L.lumTop + 14 * u, hi = mucTop - 9 * u;
    if (hi < lo + 40 * u) hi = lo + 40 * u;
    return { lo: lo, hi: hi, mucTop: mucTop };
  }

  function spawnAgent(tax, fromParent) {
    var z = zone(), g = L.gut, u = L.u, x, y, parent = null, born = 1;
    if (fromParent) {
      var same = st.agents.filter(function (a) { return a.tax === tax && !a.dying; });
      if (same.length && tax !== 'lacto') parent = same[(Math.random() * same.length) | 0];
      born = 0;
    }
    if (parent) { x = parent.x + rnd(-8, 8) * u; y = parent.y + rnd(-8, 8) * u; parent.pulse = 1; }
    else if (fromParent) { x = rnd(0.2, 0.8) * g.w; y = L.lumTop + 4 * u; }
    else { x = rnd(14 * u, g.w - 14 * u); y = rnd(z.lo, z.hi); }
    if (tax === 'akk' && !parent) y = rnd(z.mucTop + 3 * u, L.epiTop - 8 * u);
    st.agents.push({
      tax: tax, x: x, y: y, th: Math.random() * TAU, sp: rnd(9, 19), ph: Math.random() * TAU,
      sz: rnd(0.88, 1.1), born: born, pulse: 0, dying: 0, seekT: Math.random() * 0.4, tgt: null,
      nib: Math.random() < 0.45
    });
  }
  function killAgent(tax) {
    var same = st.agents.filter(function (a) { return a.tax === tax && !a.dying; });
    if (same.length) same[(Math.random() * same.length) | 0].dying = 0.001;
  }

  /* ---------------- food spawning ---------------- */
  function fromBag(bag, pool, avoid) {
    if (!bag.length) {
      pool.forEach(function (f) { bag.push(f.id); });
      for (var i = bag.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
    }
    var id = bag.pop();
    if (id === avoid && bag.length) { var o = bag.pop(); bag.push(id); id = o; }
    return id;
  }
  var PLANTS = FOODS.filter(function (f) { return f.kind !== 'junk'; });
  var JUNK = FOODS.filter(function (f) { return f.kind === 'junk'; });
  function pickPlant(avoid) { return fromBag(st.bagP, PLANTS, avoid); }
  function pickJunk() { return fromBag(st.bagJ, JUNK); }

  function spawnGroup() {
    var i = st.group++, g, x = st.nextSpawn, r = Math.random();
    if (i === 0) g = [['broccoli', HIGH_Y]];
    else if (i === 1) g = [['burger', LOW_Y]];
    else if (i === 2) g = [['apple', HIGH_Y], ['fries', LOW_Y]];
    else if (r < 0.5) {
      var p = pickPlant(), q = Math.random() < 0.72 ? pickJunk() : pickPlant(p);
      g = Math.random() < 0.5 ? [[p, HIGH_Y], [q, LOW_Y]] : [[q, HIGH_Y], [p, LOW_Y]];
    } else if (r < 0.77) g = [[Math.random() < 0.5 ? pickPlant() : pickJunk(), LOW_Y]];
    else g = [[Math.random() < 0.62 ? pickPlant() : pickJunk(), HIGH_Y]];
    g.forEach(function (it) {
      st.foods.push({ id: it[0], x: x, y: it[1], g: i, ph: Math.random() * TAU, eaten: false });
    });
    st.nextSpawn += i < 3 ? 235 : rnd(172, 215);
  }

  /* ---------------- messages ---------------- */
  function say(text, color, prio) {
    st.msgs.push({ text: text, color: color || '#FFFFFF', prio: prio || 1, age: 0 });
    while (st.msgs.length > 2) {
      var k = -1;
      for (var i = 0; i < st.msgs.length; i++) if (st.msgs[i].prio === 1) { k = i; break; }
      st.msgs.splice(k < 0 ? 0 : k, 1);
    }
  }
  function updateMsgs(dt) {
    if (st.msg) {
      st.msg.age += dt;
      var hold = st.msg.prio > 1 ? 3.0 : (st.msgs.length ? 1.5 : 2.8);
      if (st.msg.age > hold) st.msg = null;
    }
    if (!st.msg && st.msgs.length) st.msg = st.msgs.shift();
  }

  function milestones() {
    var sim = st.sim, f = st.flags, a = sim.a;
    if (sim.M < 0.42 && !f.mucus) { f.mucus = true; say('No fiber for a while. Hungry microbes are eating your mucus barrier.', '#FF9B8A', 2); }
    if (sim.M > 0.66 && f.mucus) { f.mucus = false; say('Fiber is back. Your mucus barrier is rebuilding.', '#8FF0DC', 2); }
    if (sim.I > 0.5 && !f.inf) { f.inf = true; say('Microbes are reaching the gut lining. It is inflamed.', '#FF8A8A', 2); }
    if (sim.I < 0.2) f.inf = false;
    if (a.bilophila > 0.72 && !f.bil) { f.bil = true; say('Bilophila is blooming on bile from all that fat.', '#D9A6FF', 2); }
    if (a.bilophila < 0.4) f.bil = false;
    if (sim.B > 0.72 && !f.but) { f.but = true; say('Butyrate is flowing. It fuels your gut lining.', '#FFD86B', 2); }
    if (sim.B < 0.4) f.but = false;
    if (sim.rich === TAXA.length && sim.D > 0.88 && !f.rich && st.t > 14) { f.rich = true; say('All 8 groups are active. That is a diverse gut.', '#8FF0DC', 2); }
    if (sim.rich < TAXA.length - 1) f.rich = false;
    TAXA.forEach(function (t) {
      var q = a[t.id] < QUIET;
      if (q && !st.quiet[t.id] && t.id !== 'lacto' && t.id !== 'bilophila' && st.t - st.lastQuiet > 6) {
        st.lastQuiet = st.t;
        say(t.name + ' went quiet. It needs ' + t.needs + '.', t.color, 2);
      }
      st.quiet[t.id] = q;
    });
  }

  /* ---------------- update ---------------- */
  function jump() {
    if (st.mode !== 'play' && st.mode !== 'ending') return;
    var ch = st.ch, v = JUMP_V * (0.93 + 0.07 * st.sim.H / 100);
    if (ch.ground) { ch.vy = v; ch.ground = false; ch.jumps = 1; st.jumped = true; sfx.jump(); }
    else if (ch.jumps < 2) { ch.vy = v * 0.82; ch.jumps = 2; sfx.jump2(); }
  }

  function eat(f, sx) {
    var food = S.FOOD_BY_ID[f.id];
    f.eaten = true;
    st.pops.push({ id: f.id, x: sx, y: f.y, t: 0 });
    st.digest.push({ food: food, t: 1.0 });
    st.eaten[f.id] = (st.eaten[f.id] || 0) + 1;
    st.toast = { food: food, t: 0 };
    if (food.kind === 'junk') sfx.junk(); else if (food.kind === 'ferment') sfx.live(); else sfx.good();
  }

  function arrive(food) {
    var g = L.gut, u = L.u, z = zone(), cx = rnd(0.25, 0.75) * g.w, k, i, main = null, best = 0;
    st.sim.eat(food, 0);
    for (k in food.n) {
      if (food.n[k] > best) { best = food.n[k]; main = k; }
      var n = Math.round(food.n[k] * 7);
      for (i = 0; i < n; i++) {
        st.bits.push({
          k: k, x: clamp(cx + rnd(-70, 70) * u, 10 * u, g.w - 10 * u), y: L.lumTop + rnd(-6, 8) * u,
          ty: k === 'sugar' ? L.lumTop + rnd(20, 60) * u : rnd(z.lo + 10 * u, z.hi),
          life: k === 'sugar' ? rnd(0.9, 1.5) : rnd(6, 9), ph: Math.random() * TAU,
          rot: Math.random() * TAU, spin: rnd(-1, 1), s: rnd(0.9, 1.2)
        });
      }
    }
    if (!st.told[food.id] || (!st.msg && !st.msgs.length)) say(food.fact, NUT[main].color, 1);
    st.told[food.id] = true;
  }

  function update(dt) {
    var ch = st.ch, sim = st.sim, i;
    st.clock += dt;
    ch.blinkT -= dt;
    if (ch.blinkT < 0) { ch.blink = 0.12; ch.blinkT = rnd(1.8, 4); }
    if (ch.blink > 0) ch.blink -= dt;

    if (st.mode === 'title' || st.mode === 'end') {
      st.dist += 46 * dt; ch.phase += dt * 7.5;
      updateGut(dt, false);
      return;
    }

    st.t += dt;
    var day = Math.min(DAYS, Math.floor(st.t / DAY_LEN) + 1);
    if (day !== st.day && st.mode === 'play') { st.day = day; st.banner = { text: 'Day ' + day, t: 0 }; sfx.day(); }
    st.speed = 116 + 5 * (st.day - 1);
    st.dist += st.speed * dt;
    ch.phase += dt * (9 + 3 * sim.H / 100);
    if (!ch.ground) {
      ch.vy -= GRAV * dt; ch.y += ch.vy * dt;
      if (ch.y <= 0) { ch.y = 0; ch.vy = 0; ch.ground = true; ch.jumps = 0; ch.squash = 1; }
    }
    if (ch.squash > 0) ch.squash -= dt * 6;

    if (st.t < RUN_LEN - 2.6) while (st.nextSpawn < st.dist + L.vw + 40) spawnGroup();

    for (i = st.foods.length - 1; i >= 0; i--) {
      var f = st.foods[i], sx = CHAR_X + f.x - st.dist;
      if (!f.eaten) {
        var nx = clamp(sx, CHAR_X - 9, CHAR_X + 9), ny = clamp(f.y, ch.y + 3, ch.y + 57);
        var dx = sx - nx, dy = f.y - ny;
        if (dx * dx + dy * dy < FOOD_R * FOOD_R) eat(f, sx);
      }
      if (sx < -40 || f.eaten) st.foods.splice(i, 1);
    }
    for (i = st.pops.length - 1; i >= 0; i--) { st.pops[i].t += dt; if (st.pops[i].t > 0.24) st.pops.splice(i, 1); }
    for (i = st.digest.length - 1; i >= 0; i--) {
      st.digest[i].t -= dt;
      if (st.digest[i].t <= 0) { arrive(st.digest[i].food); st.digest.splice(i, 1); }
    }

    sim.step(dt);
    st.shownH += (sim.H - st.shownH) * Math.min(1, dt * 6);
    st.histT -= dt;
    if (st.histT <= 0) { st.histT = 0.5; st.hist.push(sim.H); }
    milestones();
    updateGut(dt, true);

    if (st.toast) { st.toast.t += dt; if (st.toast.t > 1.9) st.toast = null; }
    if (st.banner) { st.banner.t += dt; if (st.banner.t > 1.6) st.banner = null; }

    if (st.mode === 'play' && st.t >= RUN_LEN) {
      st.mode = 'ending'; st.endT = 0; st.banner = { text: '7 days done', t: 0 }; sfx.end();
    }
    if (st.mode === 'ending') { st.endT += dt; if (st.endT > 2.3) showEnd(); }
  }

  function updateGut(dt, live) {
    var g = L.gut, u = L.u, sim = st.sim, z = zone(), i, j, ag, T;
    if (live) {
      var counts = {};
      st.agents.forEach(function (a) { if (!a.dying) counts[a.tax] = (counts[a.tax] || 0) + 1; });
      TAXA.forEach(function (t) {
        st.cool[t.id] -= dt;
        var d = sim.target[t.id] - sim.a[t.id], av = sim.a[t.id];
        st.mood[t.id] = av < QUIET ? -1 : (d > 0.05 || av > 0.5) ? 1 : (d < -0.08 && av < 0.4) ? -1 : 0;
        st.trend[t.id] = d > 0.05 ? 1 : d < -0.05 ? -1 : 0;
        if (st.cool[t.id] > 0) return;
        var want = Math.max(1, Math.round(sim.a[t.id] * PER)), have = counts[t.id] || 0;
        if (have < want) { spawnAgent(t.id, true); st.cool[t.id] = 0.2; }
        else if (have > want) { killAgent(t.id); st.cool[t.id] = 0.28; }
      });
    }
    var reach = 150 * u; reach *= reach;
    for (i = st.agents.length - 1; i >= 0; i--) {
      ag = st.agents[i]; T = S.TAXON_BY_ID[ag.tax];
      if (ag.born < 1) ag.born = Math.min(1, ag.born + dt * 2.6);
      if (ag.pulse > 0) ag.pulse -= dt * 3;
      if (ag.dying) { ag.dying += dt; if (ag.dying > 1.1) { st.agents.splice(i, 1); continue; } }
      var mood = st.mood[ag.tax];
      ag.th += (Math.random() - 0.5) * 3.2 * dt;
      var sp = ag.sp * u * (mood > 0 ? 1.3 : mood < 0 ? 0.55 : 1);
      var vx = Math.cos(ag.th) * sp, vy = Math.sin(ag.th) * sp * 0.6;
      ag.seekT -= dt;
      if (ag.seekT <= 0) {
        ag.seekT = rnd(0.25, 0.55); ag.tgt = null;
        if (T.eats.length && !ag.dying) {
          var best = reach;
          for (j = 0; j < st.bits.length; j++) {
            var b = st.bits[j];
            if (b.life < 0.6 || T.eats.indexOf(b.k) < 0) continue;
            var d2 = (b.x - ag.x) * (b.x - ag.x) + (b.y - ag.y) * (b.y - ag.y);
            if (d2 < best) { best = d2; ag.tgt = b; }
          }
        }
      }
      if (ag.tgt) {
        if (ag.tgt.life <= 0.26) ag.tgt = null;
        else {
          var tx = ag.tgt.x - ag.x, ty = ag.tgt.y - ag.y, td = Math.sqrt(tx * tx + ty * ty) + 0.01;
          vx += tx / td * sp * 2.8; vy += ty / td * sp * 2.8;
          if (td < 10 * u) { ag.tgt.life = 0.25; ag.pulse = 1; ag.tgt = null; }
        }
      }
      var lo = z.lo, hi = z.hi;
      if (ag.tax === 'akk') { hi = L.epiTop - 7 * u; lo = Math.min(z.mucTop + 3 * u, hi - 8 * u); }
      else if (ag.tax === 'bacteroides' && sim.starve > 0.62 && ag.nib) { lo = z.mucTop - 5 * u; hi = z.mucTop + 5 * u; }
      else if (sim.M < 0.4 && ag.nib) { hi = L.epiTop - 9 * u; }
      if (ag.y < lo) vy += (lo - ag.y) * 3;
      if (ag.y > hi) vy -= (ag.y - hi) * 3;
      if (ag.x < 14 * u) vx += (14 * u - ag.x) * 3;
      if (ag.x > g.w - 14 * u) vx -= (ag.x - (g.w - 14 * u)) * 3;
      ag.x += vx * dt; ag.y += vy * dt;
    }
    for (i = st.bits.length - 1; i >= 0; i--) {
      var bt = st.bits[i];
      bt.life -= dt;
      bt.y += (bt.ty - bt.y) * Math.min(1, dt * 1.2);
      bt.x += Math.sin(st.clock * 1.2 + bt.ph) * 5 * u * dt;
      bt.rot += bt.spin * dt;
      if (bt.life <= 0) st.bits.splice(i, 1);
    }
    if (live) {
      st.butyAcc += sim.B * 5 * dt;
      while (st.butyAcc >= 1) {
        st.butyAcc -= 1;
        var makers = st.agents.filter(function (a) { return (a.tax === 'faecali' || a.tax === 'roseburia') && !a.dying; });
        if (makers.length) {
          var m = makers[(Math.random() * makers.length) | 0];
          st.buty.push({ x: m.x, y: m.y, ph: Math.random() * TAU });
        }
      }
    }
    var cw = g.w / L.nCell;
    for (i = st.buty.length - 1; i >= 0; i--) {
      var by = st.buty[i];
      by.y += 44 * u * dt; by.x += Math.sin(st.clock * 3 + by.ph) * 8 * u * dt;
      if (by.y >= L.epiTop + 2) { st.cellGlow[clamp(Math.floor(by.x / cw), 0, L.nCell - 1)] = 1; st.buty.splice(i, 1); }
    }
    for (i = 0; i < L.nCell; i++) if (st.cellGlow[i] > 0) st.cellGlow[i] -= dt * 1.6;
    updateMsgs(dt);
  }

  /* ---------------- drawing: world ---------------- */
  var SKY = [
    [0.00, '#FFB88A', '#FFE6C4'], [0.16, '#8FD2FF', '#E2F5FF'], [0.62, '#79C4FA', '#E6F7FF'],
    [0.84, '#FF9E6B', '#FFD7A1'], [0.94, '#6A5AA0', '#F5A27C'], [1.00, '#FFB88A', '#FFE6C4']
  ];
  function skyAt(p) {
    for (var i = 0; i < SKY.length - 1; i++) {
      if (p <= SKY[i + 1][0]) {
        var t = (p - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]);
        return [A.mixHex(SKY[i][1], SKY[i + 1][1], t), A.mixHex(SKY[i][2], SKY[i + 1][2], t)];
      }
    }
    return [SKY[0][1], SKY[0][2]];
  }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function ridge(off, base, amp, f1, f2, col) {
    var VW = L.vw;
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (var x = 0; x <= VW + 6; x += 6) {
      var X = x + off;
      ctx.lineTo(x, -GROUND - base - amp * (0.6 * Math.sin(X * f1) + 0.4 * Math.sin(X * f2 + 1.7)));
    }
    ctx.lineTo(VW + 6, 0); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }

  function drawWorld() {
    var w = L.world, s = L.s, VW = L.vw, VH = L.vh, ch = st.ch, i;
    var playing = st.mode === 'play' || st.mode === 'ending';
    var p = playing ? (st.t % DAY_LEN) / DAY_LEN : 0.3;
    if (st.mode === 'end') p = 0.86;
    var sky = skyAt(p), dusk = clamp(1 - Math.abs(p - 0.93) / 0.09, 0, 1);
    ctx.save();
    ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip();
    var gr = ctx.createLinearGradient(0, w.y, 0, w.y + w.h - GROUND * s);
    gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
    ctx.fillStyle = gr; ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.translate(w.x, w.y + w.h); ctx.scale(s, s);

    // sun
    var sunX = VW * (0.12 + 0.76 * p), sunY = -GROUND - 18 - Math.sin(Math.PI * clamp(p / 0.92, 0, 1)) * (VH - GROUND - 60);
    ctx.fillStyle = 'rgba(255,244,200,0.35)'; ctx.beginPath(); ctx.arc(sunX, sunY, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = A.mixHex('#FFF3B0', '#FF9A5A', clamp(Math.abs(p - 0.45) * 2.4 - 0.3, 0, 1));
    ctx.beginPath(); ctx.arc(sunX, sunY, 13, 0, TAU); ctx.fill();

    // clouds
    for (i = 0; i < 4; i++) {
      var span = VW + 120, cx = ((i * 137 + 40 - st.dist * (0.05 + i * 0.012)) % span + span) % span - 60;
      A.cloud(ctx, cx, -GROUND - VH * 0.52 - (i % 3) * 22 - 20, 0.9 + (i % 2) * 0.35, 'rgba(255,255,255,' + (0.85 - dusk * 0.3) + ')');
    }
    ridge(st.dist * 0.07, 74, 28, 0.012, 0.029, A.mixHex('#A9B6EA', sky[1], 0.35));
    ridge(st.dist * 0.16 + 200, 44, 15, 0.019, 0.043, A.mixHex('#8FCBB0', sky[1], 0.25));
    ridge(st.dist * 0.3 + 500, 16, 10, 0.027, 0.061, A.mixHex('#74C984', sky[1], 0.12));

    // palms
    var off = st.dist * 0.55, gap = 176, i0 = Math.floor(off / gap) - 1, i1 = Math.floor((off + VW) / gap) + 1;
    for (i = i0; i <= i1; i++) {
      if (hash(i) < 0.22) continue;
      var px = i * gap + hash(i + 9) * 90 - off;
      A.palm(ctx, px, -GROUND + 2, 50 + hash(i + 3) * 30, Math.sin(st.clock * 1.1 + i) * 1.2, '#B58A63', '#3DA36A');
    }
    // bushes
    off = st.dist * 0.8; gap = 97; i0 = Math.floor(off / gap) - 1; i1 = Math.floor((off + VW) / gap) + 1;
    ctx.fillStyle = '#56B56C';
    for (i = i0; i <= i1; i++) {
      if (hash(i * 3 + 1) < 0.4) continue;
      var bx = i * gap + hash(i + 5) * 50 - off, bs = 0.7 + hash(i + 2) * 0.6;
      ctx.beginPath(); ctx.arc(bx, -GROUND, 9 * bs, Math.PI, 0); ctx.arc(bx + 11 * bs, -GROUND, 7 * bs, Math.PI, 0); ctx.fill();
    }
    // ground
    ctx.fillStyle = '#F2DFB3'; ctx.fillRect(0, -GROUND, VW, GROUND);
    ctx.fillStyle = '#E7CD98'; ctx.fillRect(0, -9, VW, 9);
    ctx.fillStyle = '#62C06D'; ctx.fillRect(0, -GROUND - 1, VW, 9);
    ctx.fillStyle = '#48A85A'; ctx.fillRect(0, -GROUND + 7, VW, 2.2);
    ctx.fillStyle = '#DDBF86';
    gap = 47; i0 = Math.floor(st.dist / gap) - 1; i1 = Math.floor((st.dist + VW) / gap) + 1;
    for (i = i0; i <= i1; i++) {
      var gx = i * gap + hash(i + 77) * 30 - st.dist;
      ctx.beginPath(); ctx.ellipse(gx, -GROUND + 15 + hash(i) * 14, 4 + hash(i + 1) * 3, 1.5, 0, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#3F9A52'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    gap = 23; i0 = Math.floor(st.dist / gap) - 1; i1 = Math.floor((st.dist + VW) / gap) + 1;
    for (i = i0; i <= i1; i++) {
      if (hash(i + 31) < 0.5) continue;
      var tx = i * gap - st.dist;
      ctx.beginPath(); ctx.moveTo(tx, -GROUND); ctx.lineTo(tx - 2, -GROUND - 5); ctx.moveTo(tx + 2, -GROUND); ctx.lineTo(tx + 4, -GROUND - 4); ctx.stroke();
    }
    if (dusk > 0) { ctx.fillStyle = 'rgba(70,50,120,' + (dusk * 0.2) + ')'; ctx.fillRect(0, -VH, VW, VH); }

    // foods
    for (i = 0; i < st.foods.length; i++) {
      var f = st.foods[i], fx = CHAR_X + f.x - st.dist, fy = -GROUND - f.y + Math.sin(st.clock * 3 + f.ph) * 1.8;
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(fx, -GROUND + 4, 10 - f.y * 0.04, 2.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(fx, fy, 19, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.drawImage(spr.food[f.id], fx - 22, fy - 22, 44, 44);
    }
    // runner
    var cy = -GROUND - ch.y;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(CHAR_X, -GROUND + 4, Math.max(5, 15 - ch.y * 0.07), 3.4, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(CHAR_X, cy);
    if (ch.squash > 0) ctx.scale(1 + ch.squash * 0.1, 1 - ch.squash * 0.12);
    A.runner(ctx, { phase: ch.phase, air: !ch.ground, vy: ch.vy, health: st.shownH / 100, blink: ch.blink > 0, t: st.clock });
    ctx.restore();
    // eaten food flies to the mouth
    for (i = 0; i < st.pops.length; i++) {
      var pp = st.pops[i], k = pp.t / 0.24;
      var ex = pp.x + (CHAR_X + 9 - pp.x) * k, ey = -GROUND - (pp.y + (ch.y + 55 - pp.y) * k);
      ctx.globalAlpha = 1 - k * 0.5;
      ctx.drawImage(spr.food[pp.id], ex - 22 * (1 - k * 0.7), ey - 22 * (1 - k * 0.7), 44 * (1 - k * 0.7), 44 * (1 - k * 0.7));
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    L.lens = { x: w.x + (CHAR_X + 2.5) * s, y: w.y + w.h + (cy - 33) * s };
  }

  function drawCone() {
    var g = L.gut, le = L.lens, x1, y1, x2, y2;
    if (L.land) { x1 = g.x; y1 = g.y + 12; x2 = g.x; y2 = g.y + g.h - 12; }
    else { x1 = g.x + 12; y1 = g.y; x2 = g.x + g.w - 12; y2 = g.y; }
    ctx.beginPath(); ctx.moveTo(le.x, le.y); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
    ctx.fillStyle = L.land ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.10)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(le.x, le.y); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  }

  /* ---------------- drawing: HUD ---------------- */
  function heart(x, y, s, col) {
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.95);
    ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.75, y - s * 1.2, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.75, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.95);
    ctx.fillStyle = col; ctx.fill();
  }
  function pill(x, y, w, h, fill, stroke) {
    A.rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  function healthColor(h) {
    return h > 60 ? A.mixHex('#F6C445', '#3DDC97', (h - 60) / 40) : A.mixHex('#FF5A5A', '#F6C445', h / 60);
  }

  function drawHud() {
    var w = L.world, u = L.u, pad = 10 * u, sim = st.sim;
    var playing = st.mode === 'play' || st.mode === 'ending';
    var r = 15 * u, mx = w.x + w.w - pad - r, my = w.y + pad + r;
    L.mute = { x: mx, y: my, r: r + 6 };
    ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.fillStyle = 'rgba(27,18,48,0.55)'; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.7 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(mx - 7 * u, my - 2.6 * u); ctx.lineTo(mx - 3.5 * u, my - 2.6 * u); ctx.lineTo(mx + 0.5 * u, my - 6 * u);
    ctx.lineTo(mx + 0.5 * u, my + 6 * u); ctx.lineTo(mx - 3.5 * u, my + 2.6 * u); ctx.lineTo(mx - 7 * u, my + 2.6 * u); ctx.closePath(); ctx.fill();
    if (muted) { ctx.beginPath(); ctx.moveTo(mx + 3 * u, my - 3 * u); ctx.lineTo(mx + 8 * u, my + 3 * u); ctx.moveTo(mx + 8 * u, my - 3 * u); ctx.lineTo(mx + 3 * u, my + 3 * u); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(mx + 1 * u, my, 4.5 * u, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(mx + 1 * u, my, 7.8 * u, -0.8, 0.8); ctx.stroke(); }
    if (!playing) return;

    // health
    var bh = 22 * u, bw = Math.min(w.w * 0.48, 220 * u), x = w.x + pad, y = w.y + pad + 4 * u, h = st.shownH;
    pill(x, y, bw, bh, 'rgba(27,18,48,0.6)');
    var iw = (bw - bh - 4 * u) * clamp(h / 100, 0.04, 1);
    pill(x + bh, y + 3.5 * u, Math.max(iw, bh - 7 * u), bh - 7 * u, healthColor(h));
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    A.rr(ctx, x + bh + 4 * u, y + 5.2 * u, Math.max(2, iw - 8 * u), 3 * u, 1.5 * u); ctx.fill();
    var beat = 1 + 0.08 * Math.sin(st.clock * (5 + (100 - h) * 0.06));
    heart(x + bh * 0.52, y + bh * 0.52, 7.2 * u * beat, '#FF5E7A');
    ctx.font = font(800, 15 * u); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.lineWidth = 3.5 * u; ctx.strokeStyle = 'rgba(27,18,48,0.75)'; ctx.lineJoin = 'round';
    var tx = x + bw + 7 * u, ty = y + bh / 2 + 0.5;
    ctx.strokeText(Math.round(h), tx, ty); ctx.fillStyle = '#FFFFFF'; ctx.fillText(Math.round(h), tx, ty);
    var d = sim.Ht - sim.H;
    if (Math.abs(d) > 4) {
      var ax = tx + ctx.measureText(Math.round(h)).width + 8 * u, up = d > 0 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(ax, ty + up * 5 * u); ctx.lineTo(ax - 4.5 * u, ty - up * 3 * u); ctx.lineTo(ax + 4.5 * u, ty - up * 3 * u); ctx.closePath();
      ctx.strokeStyle = 'rgba(27,18,48,0.75)'; ctx.lineWidth = 2.5 * u; ctx.stroke();
      ctx.fillStyle = d > 0 ? '#5BF0A5' : '#FF7A6B'; ctx.fill();
    }
    ctx.font = font(700, 10.5 * u); ctx.fillStyle = 'rgba(27,18,48,0.75)';
    ctx.fillText('Health', x + bh, y + bh + 8 * u);

    // day
    var label = 'Day ' + st.day + ' of ' + DAYS;
    ctx.font = font(800, 13 * u);
    var lw = ctx.measureText(label).width + 20 * u, lx = mx - r - 8 * u - lw;
    pill(lx, y, lw, bh, 'rgba(27,18,48,0.6)');
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.fillText(label, lx + lw / 2, ty);
    var prog = clamp((st.t % DAY_LEN) / DAY_LEN, 0, 1);
    ctx.fillStyle = 'rgba(27,18,48,0.35)'; A.rr(ctx, lx + 8 * u, y + bh + 4 * u, lw - 16 * u, 3.5 * u, 2 * u); ctx.fill();
    ctx.fillStyle = '#FFD86B'; A.rr(ctx, lx + 8 * u, y + bh + 4 * u, Math.max(3, (lw - 16 * u) * prog), 3.5 * u, 2 * u); ctx.fill();

    // toast
    if (st.toast) {
      var t = st.toast.t, sc = easeOutBack(t / 0.22), al = clamp((1.9 - t) / 0.3, 0, 1);
      var name = st.toast.food.name, key = st.toast.food.key;
      ctx.font = font(800, 14 * u); var w1 = ctx.measureText(name).width;
      ctx.font = font(600, 12.5 * u); var w2 = ctx.measureText(key).width;
      var tw = 30 * u + w1 + 8 * u + w2 + 16 * u, th = 30 * u;
      var cx = w.x + w.w / 2, cy = y + bh + 34 * u;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(cx, cy); ctx.scale(sc, sc);
      var junk = st.toast.food.kind === 'junk';
      pill(-tw / 2, -th / 2, tw, th, '#FFFDF7', junk ? '#FF8A7A' : '#49C58B');
      ctx.drawImage(spr.food[st.toast.food.id], -tw / 2 + 4 * u, -13 * u, 26 * u, 26 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = '#2A1B3D'; ctx.font = font(800, 14 * u);
      ctx.fillText(name, -tw / 2 + 33 * u, 1);
      ctx.fillStyle = junk ? '#C2493B' : '#1F8A5B'; ctx.font = font(600, 12.5 * u);
      ctx.fillText(key, -tw / 2 + 33 * u + w1 + 8 * u, 1);
      ctx.restore();
    }
    // day banner
    if (st.banner) {
      var bt = st.banner.t, ba = clamp(bt / 0.2, 0, 1) * clamp((1.6 - bt) / 0.4, 0, 1);
      ctx.save(); ctx.globalAlpha = ba; ctx.textAlign = 'center';
      ctx.font = font(900, 38 * u); ctx.lineWidth = 7 * u; ctx.strokeStyle = 'rgba(27,18,48,0.8)';
      var bx = w.x + w.w / 2, byy = w.y + w.h * 0.42 - (1 - easeOutBack(bt / 0.3)) * 14;
      ctx.strokeText(st.banner.text, bx, byy); ctx.fillStyle = '#FFF4D6'; ctx.fillText(st.banner.text, bx, byy);
      ctx.restore();
    }
    // tutorial hint
    var nf = null, i;
    for (i = 0; i < st.foods.length; i++) if (CHAR_X + st.foods[i].x - st.dist > CHAR_X - 14) { nf = st.foods[i]; break; }
    var hint = nf && nf.g < HINTS.length ? HINTS[nf.g] : (!st.jumped && st.t < 2.5 ? HINTS[0] : null);
    if (hint && st.mode === 'play') {
      ctx.font = font(800, 14.5 * u); ctx.textAlign = 'center';
      var hw = ctx.measureText(hint).width + 26 * u, hx = w.x + w.w / 2 + 20 * u, hy = w.y + w.h - (GROUND * L.s) / 2;
      var bob = Math.sin(st.clock * 5) * 2;
      pill(hx - hw / 2, hy - 14 * u + bob, hw, 28 * u, 'rgba(27,18,48,0.85)', '#FFD86B');
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(hint, hx, hy + bob + 1);
    }
  }

  /* ---------------- drawing: gut ---------------- */
  function fitFont(text, maxW, weight, px, minPx) {
    ctx.font = font(weight, px);
    while (px > minPx && ctx.measureText(text).width > maxW) { px -= 0.5; ctx.font = font(weight, px); }
  }
  function wrap(text, maxW) {
    var words = text.split(' '), lines = [], cur = '';
    words.forEach(function (wd) {
      var t = cur ? cur + ' ' + wd : wd;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = wd; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function drawGut() {
    var g = L.gut, u = L.u, sim = st.sim, i, x;
    var mucTop = L.epiTop - L.mucMax * sim.M;
    ctx.save();
    ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
    ctx.translate(g.x, g.y);
    var gr = ctx.createRadialGradient(g.w / 2, g.h * 0.5, 10, g.w / 2, g.h * 0.5, Math.max(g.w, g.h) * 0.8);
    gr.addColorStop(0, '#35225A'); gr.addColorStop(1, '#150D24');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, g.w, g.h);
    // drifting specks
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (i = 0; i < 26; i++) {
      var sx = (hash(i) * g.w + st.clock * (3 + hash(i + 40) * 5)) % g.w;
      var sy = L.lumTop + hash(i + 20) * (L.epiTop - L.lumTop) + Math.sin(st.clock * 0.6 + i) * 5;
      ctx.beginPath(); ctx.arc(sx, sy, (0.6 + hash(i + 60) * 1.4) * u, 0, TAU); ctx.fill();
    }
    // food bits
    for (i = 0; i < st.bits.length; i++) {
      var b = st.bits[i];
      ctx.save(); ctx.globalAlpha = clamp(b.life / 0.8, 0, 1) * 0.95;
      ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      A.bit(ctx, b.k, NUT[b.k].color, b.s * u * 1.15);
      ctx.restore();
    }
    // butyrate
    for (i = 0; i < st.buty.length; i++) {
      var by = st.buty[i];
      ctx.fillStyle = 'rgba(255,214,107,0.28)'; ctx.beginPath(); ctx.arc(by.x, by.y, 4.6 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFE08A'; ctx.beginPath(); ctx.arc(by.x, by.y, 2 * u, 0, TAU); ctx.fill();
    }
    // microbes
    drawAgents(false);
    ctx.setTransform(DPR, 0, 0, DPR, DPR * g.x, DPR * g.y);

    // mucus
    var rag = sim.starve * 3.2 * u;
    ctx.beginPath(); ctx.moveTo(0, L.epiTop + 2);
    for (x = 0; x <= g.w + 8; x += 8) {
      ctx.lineTo(x, mucTop + Math.sin(x * 0.045 + st.clock * 1.1) * 2 * u + Math.sin(x * 0.33 + st.clock * 2.3) * rag);
    }
    ctx.lineTo(g.w + 8, L.epiTop + 2); ctx.closePath();
    var mg = ctx.createLinearGradient(0, mucTop, 0, L.epiTop);
    mg.addColorStop(0, 'rgba(120,235,215,0.20)'); mg.addColorStop(1, 'rgba(165,250,235,0.50)');
    ctx.fillStyle = mg; ctx.fill();
    ctx.beginPath();
    for (x = 0; x <= g.w + 8; x += 8) {
      ctx.lineTo(x, mucTop + Math.sin(x * 0.045 + st.clock * 1.1) * 2 * u + Math.sin(x * 0.33 + st.clock * 2.3) * rag);
    }
    ctx.strokeStyle = 'rgba(190,255,245,0.75)'; ctx.lineWidth = 1.5 * u; ctx.stroke();
    var thin = sim.M < 0.42;
    ctx.font = font(700, 10 * u); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillStyle = thin ? 'rgba(255,150,140,' + (0.7 + 0.3 * Math.sin(st.clock * 7)) + ')' : 'rgba(225,255,250,0.85)';
    ctx.fillText(thin ? 'mucus barrier is thin' : 'mucus barrier', g.w - 8 * u, Math.min(L.epiTop - 7 * u, mucTop + Math.max(8 * u, (L.epiTop - mucTop) / 2)));

    drawAgents(true);
    ctx.setTransform(DPR, 0, 0, DPR, DPR * g.x, DPR * g.y);

    // gut lining
    var cw = g.w / L.nCell, base = A.mixHex('#F58FB6', '#FF4B4B', sim.I);
    for (i = 0; i < L.nCell; i++) {
      var gl = Math.max(0, st.cellGlow[i] || 0);
      var jit = sim.I > 0.45 ? Math.sin(st.clock * 22 + i * 2.1) * sim.I * 1.2 * u : 0;
      A.rr(ctx, i * cw + 1, L.epiTop + jit, cw - 2, L.epiH + 12, 7 * u);
      ctx.fillStyle = gl > 0 ? A.mixHex(base, '#FFE08A', gl * 0.75) : base; ctx.fill();
      ctx.strokeStyle = 'rgba(40,16,50,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#5B7DFF';
      ctx.beginPath(); ctx.ellipse(i * cw + cw / 2, L.epiTop + L.epiH * 0.62 + jit, 4.4 * u, 5 * u, 0, 0, TAU); ctx.fill();
    }
    if (sim.I > 0.08) {
      var ig = ctx.createLinearGradient(0, L.epiTop - 90 * u, 0, g.h);
      ig.addColorStop(0, 'rgba(255,60,60,0)'); ig.addColorStop(1, 'rgba(255,60,60,' + (sim.I * 0.42) + ')');
      ctx.fillStyle = ig; ctx.fillRect(0, L.epiTop - 90 * u, g.w, 90 * u + L.epiH);
    }
    ctx.font = font(700, 10 * u); ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(40,16,50,0.75)';
    ctx.fillText('gut lining', 8 * u, g.h - 8 * u);

    drawGutHeader();
    drawMsg();
    // frame
    ctx.fillStyle = '#FFC857';
    if (L.land) ctx.fillRect(0, 0, 3, g.h); else ctx.fillRect(0, 0, g.w, 3);
    ctx.restore();
  }

  function drawAgents(inMucus) {
    var g = L.gut, sim = st.sim, size = 46 * L.mu, i;
    for (i = 0; i < st.agents.length; i++) {
      var ag = st.agents[i], mood = st.mood[ag.tax] || 0;
      if ((ag.tax === 'akk') !== inMucus) continue;
      var k = easeOutBack(ag.born) * (1 + 0.28 * Math.max(0, ag.pulse)) * ag.sz;
      var al = sim.a[ag.tax] < QUIET ? 0.6 : 1;
      if (ag.dying) { k *= 1 - ag.dying / 1.1; al *= 1 - ag.dying / 1.1; }
      var w = Math.sin(st.clock * 1.4 + ag.ph) * 0.3, c = Math.cos(w) * k, sn = Math.sin(w) * k;
      ctx.setTransform(DPR * c, DPR * sn, -DPR * sn, DPR * c, DPR * (g.x + ag.x), DPR * (g.y + ag.y));
      ctx.globalAlpha = al;
      ctx.drawImage(spr.mic[ag.tax][ag.dying ? 0 : mood + 1], -size / 2, -size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGutHeader() {
    var g = L.gut, u = L.u, sim = st.sim, pad = L.pad, i;
    var hg = ctx.createLinearGradient(0, 0, 0, L.lumTop + 10 * u);
    hg.addColorStop(0, 'rgba(21,13,36,0.92)'); hg.addColorStop(0.85, 'rgba(21,13,36,0.8)'); hg.addColorStop(1, 'rgba(21,13,36,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, 0, g.w, L.lumTop + 10 * u);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = font(800, 11.5 * u); ctx.fillStyle = '#FFD86B';
    ctx.fillText('Inside your gut', pad + 2 * u, 12.5 * u);
    ctx.textAlign = 'right'; ctx.font = font(700, 11 * u);
    ctx.fillStyle = sim.rich >= 7 ? '#8FF0DC' : sim.rich >= 5 ? '#E9DCFF' : '#FF9B8A';
    ctx.fillText(sim.rich + ' of ' + TAXA.length + ' groups active', g.w - pad - 2 * u, 12.5 * u);

    var cw = (g.w - pad * 2) / 4, ic = 19 * u;
    for (i = 0; i < TAXA.length; i++) {
      var t = TAXA[i], col = i % 4, row = (i / 4) | 0;
      var x = pad + col * cw, y = L.legY + row * L.rowH, a = sim.a[t.id], q = a < QUIET;
      ctx.globalAlpha = q ? 0.45 : 1;
      ctx.drawImage(spr.mic[t.id][1], x - 1 * u, y + (L.rowH - ic) / 2 - 1 * u, ic, ic);
      var nx = x + ic + 1 * u, nw = cw - ic - 12 * u;
      ctx.textAlign = 'left'; ctx.fillStyle = '#F4EEFF';
      fitFont(t.short, nw, 700, 10.5 * u, 7.5 * u);
      ctx.fillText(t.short, nx, y + 7.5 * u);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; A.rr(ctx, nx, y + 14 * u, nw + 6 * u, 4.2 * u, 2.1 * u); ctx.fill();
      ctx.fillStyle = t.color; A.rr(ctx, nx, y + 14 * u, Math.max(4.2 * u, (nw + 6 * u) * clamp(a / 1.05, 0, 1)), 4.2 * u, 2.1 * u); ctx.fill();
      ctx.globalAlpha = 1;
      if (st.trend[t.id]) {
        var up = st.trend[t.id] > 0, ax = x + cw - 7 * u, ay = y + 7.5 * u, d = up ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(ax, ay + d * 3.4 * u); ctx.lineTo(ax - 3.4 * u, ay - d * 2.6 * u); ctx.lineTo(ax + 3.4 * u, ay - d * 2.6 * u); ctx.closePath();
        ctx.fillStyle = up ? '#5BF0A5' : '#FF7A6B'; ctx.fill();
      }
    }
    var gs = [['Diversity', clamp((sim.D - 0.5) / 0.45, 0, 1), '#3ED6B5'], ['Butyrate', sim.B, '#FFD23F'], ['Mucus', sim.M, '#8FE9F0']];
    var gw = (g.w - pad * 2) / 3;
    for (i = 0; i < 3; i++) {
      var gx = pad + i * gw, gy = L.gaugeY + 8 * u, v = gs[i][1];
      ctx.textAlign = 'left'; ctx.font = font(700, 10.5 * u); ctx.fillStyle = '#CFC2EE';
      ctx.fillText(gs[i][0], gx + 2 * u, gy);
      var lw = ctx.measureText(gs[i][0]).width + 8 * u, bw = gw - lw - 10 * u;
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; A.rr(ctx, gx + lw, gy - 3.5 * u, bw, 7 * u, 3.5 * u); ctx.fill();
      ctx.fillStyle = v < 0.3 ? '#FF7A6B' : gs[i][2];
      A.rr(ctx, gx + lw, gy - 3.5 * u, Math.max(7 * u, bw * v), 7 * u, 3.5 * u); ctx.fill();
    }
  }

  function drawMsg() {
    if (!st.msg) return;
    var g = L.gut, u = L.u, m = st.msg;
    var hold = m.prio > 1 ? 3.0 : 2.8, al = clamp(m.age / 0.18, 0, 1) * clamp((hold - m.age) / 0.25, 0.0, 1);
    if (m.prio === 1 && st.msgs.length) al = clamp(m.age / 0.18, 0, 1) * clamp((1.5 - m.age) / 0.2, 0, 1);
    ctx.font = font(700, 13 * u);
    var lines = wrap(m.text, g.w - 60 * u), lh = 17 * u, bw = 0;
    lines.forEach(function (l) { bw = Math.max(bw, ctx.measureText(l).width); });
    bw += 34 * u;
    var bh = lines.length * lh + 12 * u, x = (g.w - bw) / 2, y = L.lumTop + 6 * u + (1 - easeOutBack(m.age / 0.25)) * -8;
    ctx.save(); ctx.globalAlpha = al;
    A.rr(ctx, x, y, bw, bh, Math.min(bh / 2, 15 * u)); ctx.fillStyle = 'rgba(20,12,36,0.88)'; ctx.fill();
    ctx.strokeStyle = m.color; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(x + 13 * u, y + bh / 2, 4 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    lines.forEach(function (l, i) { ctx.fillText(l, x + 23 * u, y + 6 * u + lh * (i + 0.5) + 0.5); });
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#120B1F'; ctx.fillRect(0, 0, W, H);
    drawWorld();
    drawGut();
    drawCone();
    drawHud();
  }

  /* ---------------- screens ---------------- */
  function start() {
    audioOn();
    reset('play');
    st.banner = { text: 'Day 1', t: 0 };
    $('title').classList.remove('show'); $('end').classList.remove('show'); $('sci').classList.remove('show');
    sfx.day();
  }

  function verdict(sim) {
    var H = sim.H;
    if (H >= 85) return ['Rainforest gut', 'Diverse, well fed, and making plenty of butyrate.'];
    if (H >= 68) return ['Well-tended garden', 'Most of your microbes had what they needed.'];
    if (H >= 45) return ['Patchy lawn', 'Some groups were fed. Others went hungry.'];
    if (sim.a.bilophila > 0.6) return ['Bile bloom', 'Lots of fat, little fiber. One group took over.'];
    return ['Hungry gut', 'Your microbes ran out of fiber and started on your mucus barrier.'];
  }
  function tip(sim, plantsTried, nPlant, nJunk) {
    if (sim.H >= 75 && plantsTried >= 6) return 'You fed many microbes many kinds of fiber. Variety is what builds a diverse gut.';
    if (nJunk > nPlant) return 'Burgers are not poison. Missing fiber is the real problem. With no fiber, microbes eat the mucus that protects your gut lining.';
    if (nPlant + nJunk < 8) return 'An empty gut is a hungry gut. Microbes need a steady supply of fiber to keep making butyrate.';
    var worst = null;
    TAXA.forEach(function (t) {
      if (t.id === 'bilophila' || t.id === 'lacto') return;
      if (!worst || sim.a[t.id] < sim.a[worst.id]) worst = t;
    });
    if (worst && sim.a[worst.id] < 0.3) return worst.name + ' stayed low. Next time, try ' + worst.needs + '.';
    return 'Different fibers feed different microbes. Mix them up, and keep them coming.';
  }

  function sparkline(hist) {
    var w = 300, h = 76, n = hist.length, i, d = '', a;
    if (n < 2) return '';
    for (i = 0; i < n; i++) {
      var x = 4 + (w - 8) * i / (n - 1), y = 6 + (h - 12) * (1 - hist[i] / 100);
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    a = d + 'L' + (w - 4) + ' ' + (h - 4) + 'L4 ' + (h - 4) + 'Z';
    var ticks = '';
    for (i = 1; i < DAYS; i++) { var tx = 4 + (w - 8) * i / DAYS; ticks += '<line x1="' + tx + '" y1="4" x2="' + tx + '" y2="' + (h - 4) + '" stroke="#2A1B3D" stroke-opacity="0.12"/>'; }
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="spark" role="img" aria-label="Health over 7 days">' + ticks +
      '<path d="' + a + '" fill="#3DDC97" fill-opacity="0.18"/><path d="' + d + '" fill="none" stroke="#1FA971" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function showEnd() {
    st.mode = 'end';
    var sim = st.sim, H = Math.round(sim.H), v = verdict(sim), nPlant = 0, nJunk = 0, tried = 0, eatenHtml = '', k;
    FOODS.forEach(function (f) {
      var c = st.eaten[f.id] || 0;
      if (!c) return;
      if (f.kind === 'junk') nJunk += c; else { nPlant += c; tried++; }
      eatenHtml += '<span class="ate' + (f.kind === 'junk' ? ' junk' : '') + '"><img alt="' + f.name + '" src="' + iconURL('food', f.id) + '"><b>' + c + '</b></span>';
    });
    var gauges = [['Diversity', clamp((sim.D - 0.5) / 0.45, 0, 1), '#22B89A'], ['Butyrate', sim.B, '#E9A800'], ['Mucus barrier', sim.M, '#3BB8C9']]
      .map(function (g) {
        return '<div class="gauge"><span>' + g[0] + '</span><i><em style="width:' + Math.round(g[1] * 100) + '%;background:' + g[2] + '"></em></i></div>';
      }).join('');
    var taxa = TAXA.map(function (t) {
      var a = sim.a[t.id], q = a < QUIET;
      return '<div class="tax' + (q ? ' quiet' : '') + '"><img alt="" src="' + iconURL('mic', t.id) + '"><div><span>' + t.name + '</span><i><em style="width:' +
        Math.round(clamp(a / 1.05, 0.03, 1) * 100) + '%;background:' + t.color + '"></em></i></div></div>';
    }).join('');
    $('endCard').innerHTML =
      '<div class="kicker">After 7 days</div>' +
      '<div class="score"><div class="ring" style="--p:' + H + ';--c:' + healthColor(H) + '"><b>' + H + '</b><small>health</small></div>' +
      '<div><h2>' + v[0] + '</h2><p>' + v[1] + '</p></div></div>' +
      sparkline(st.hist) +
      '<div class="gauges">' + gauges + '</div>' +
      '<div class="dark"><div class="lab">Your microbes · ' + sim.rich + ' of ' + TAXA.length + ' groups active</div><div class="taxa">' + taxa + '</div></div>' +
      (eatenHtml ? '<div class="lab2">What you ate</div><div class="ateRow">' + eatenHtml + '</div>' : '') +
      '<p class="tip">' + tip(sim, tried, nPlant, nJunk) + '</p>' +
      '<button class="btn" id="againBtn">Play again</button>' +
      '<button class="link" id="sciBtn2">The science behind the game</button>' +
      '<div class="credit">Mazmanian Lab · Caltech</div>';
    $('end').classList.add('show');
    $('end').scrollTop = 0;
    $('againBtn').onclick = start;
    $('sciBtn2').onclick = openSci;
  }

  function openSci() {
    if (!$('sciTaxa').innerHTML) {
      $('sciTaxa').innerHTML = TAXA.map(function (t) {
        return '<div class="row"><img alt="" src="' + iconURL('mic', t.id) + '"><div><b>' + t.name + '</b><br>' + t.role + '</div></div>';
      }).join('');
      $('sciFoods').innerHTML = FOODS.map(function (f) {
        return '<div class="row"><img class="light" alt="" src="' + iconURL('food', f.id) + '"><div><b>' + f.name + '</b> · ' + f.key + '<br>' + f.fact + '</div></div>';
      }).join('');
    }
    $('sci').classList.add('show'); $('sci').scrollTop = 0;
  }

  /* ---------------- input ---------------- */
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audioOn();
    var m = L.mute;
    if (m && Math.abs(e.clientX - m.x) < m.r && Math.abs(e.clientY - m.y) < m.r) {
      muted = !muted;
      try { localStorage.setItem('gf_mute', muted ? '1' : '0'); } catch (err) {}
      return;
    }
    jump();
  });
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (st.mode === 'play' || st.mode === 'ending') { e.preventDefault(); if (!e.repeat) jump(); }
    }
  });
  document.addEventListener('touchmove', function (e) { if (e.target === cv) e.preventDefault(); }, { passive: false });
  document.addEventListener('visibilitychange', function () { paused = document.hidden; last = 0; });
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });

  $('startBtn').onclick = start;
  $('sciBtn1').onclick = openSci;
  $('sciClose').onclick = function () { $('sci').classList.remove('show'); };

  /* ---------------- loop ---------------- */
  var last = 0;
  function frame(ts) {
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
    last = ts;
    if (!paused && dt > 0) update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  layout();
  reset('title');
  requestAnimationFrame(frame);

  window.GutGame = {
    state: function () { return st; }, start: start, jump: jump, layout: function () { return L; },
    step: function (sec) { for (var t = 0; t < sec; t += 1 / 30) update(1 / 30); },
    feed: function (id) { arrive(S.FOOD_BY_ID[id]); st.eaten[id] = (st.eaten[id] || 0) + 1; }
  };
})();
