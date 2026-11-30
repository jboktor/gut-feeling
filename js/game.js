/* Gut Feeling: the runner, the live gut view, and the screens. */
(function () {
  'use strict';
  var S = window.GutSim, A = window.GutArt;
  var FOODS = S.FOODS, TAXA = S.TAXA, NUT = S.NUTRIENTS, QUIET = S.QUIET, FED = S.FED, REFS = S.REFS, EVID = S.EVIDENCE;
  var NGROUPS = TAXA.length - 1; // the groups food can support. Bilophila is not a target.
  var clamp = A.clamp, TAU = Math.PI * 2;
  var FONT = '"Nunito", ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, -apple-system, sans-serif';
  var FONT_D = '"Grandstander", ' + FONT;

  var DAYS = 7, DAY_LEN = 11;
  var TUTOR_DAYS = 3; // the tutorial is a short practice round, not a full week
  var READ_MORE = 4; // extra seconds each tutorial card stays up before it closes itself. A tap still closes it sooner.
  var NIGHT = 3.5;      // seconds of night between days. The run rests and the gut takes the stage.
  var NIGHT_TUTOR = 2;  // extra seconds for each tutorial night, so there is time to read it. A tap ends a night sooner.
  var MIN_GAP = 96;   // the least distance between two foods. They never sit one above the other.
  var GROUND = 40, CHAR_X = 66, GRAV = 1500, JUMP_V = 545;
  var LOW_Y = 19, HIGH_Y = 96, FOOD_R = 13;
  var HINTS_T = ['Tap to jump and grab it', 'Stay on the ground to eat it', 'Jump over to skip it. Or eat it and see.', 'Grab one. Skip the other.'];
  var SLOW = 0.85; // the tutorial runs just under full pace
  // Full-speed difficulty, all in one place.
  var FAST = {
    v0: 135, v1: 85,            // speed on day 1, and how much it gains by day 7
    runFrom: 0.1, runRamp: 0.6, runMax: 0.4, // staggered runs: when they start, how fast they take over, their ceiling
    triple: 0.25,               // late in the week, the chance a staggered run has three foods
    gapLo: 0.9, gapHi: 1.2,     // spacing inside a run, as a share of one jump. Each food is its own decision.
    gapSame: 1.12,              // two ground foods in a row sit further apart, so one plain jump each clears them
    rest: 1.55, restDrop: 0.5,  // seconds of breathing room between patterns, and how much is lost by day 7
    plant: 0.62, plantDrop: 0.14, // share of foods that are plants, and how much scarcer they get
    dose: 1.15,                 // how much one food counts for
    common: ['onion', 'banana', 'oats', 'broccoli'] // these turn up twice as often. The rest are worth saving room for.
  };
  // Your stomach. It fills as you eat and empties as you run.
  // Past "full" you can still eat, but you are stuffed, and that costs health.
  var STOMACH = { start: 45, drain: 3, hungry: 15, full: 90, max: 125 };
  // One goal per day, by day number. Training starts them on day 2.
  var GOALS = {
    fast: ['variety', 'feed', 'dodge', 'feed', 'variety', 'feed', 'dodge'],
    train: [null, 'feed', 'dodge'],
    need: { fast: { feed: 2, dodge: 5, variety: 4 }, train: { feed: 1, dodge: 2, variety: 3 } }
  };

  var cv = document.getElementById('game'), ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1, L = null, st = null, paused = false, userPaused = false, uiKey = '', statusT = 0, liveT = -9;
  function $(id) { return document.getElementById(id); }
  // No game text goes below 11px, whatever the screen size.
  function font(w, px) { return w + ' ' + Math.max(11, px).toFixed(1) + 'px ' + FONT; }
  function fontD(w, px) { return w + ' ' + Math.max(11, px).toFixed(1) + 'px ' + FONT_D; }
  var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (document.fonts && document.fonts.load) {
    ['900 20px "Grandstander"', '800 20px "Grandstander"', '600 14px "Nunito"', '700 14px "Nunito"', '800 14px "Nunito"']
      .forEach(function (f) { try { document.fonts.load(f); } catch (e) {} });
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function easeOutBack(t) { var c = 1.70158; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; }

  /* ---------------- sound ---------------- */
  var AC = null, muted = false;
  try { muted = localStorage.getItem('gf_mute') === '1'; } catch (e) {}
  var training = true;
  try { training = localStorage.getItem('gf_train') !== '0'; } catch (e) {}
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
    tick: function () { tone(600, 610, 0.05, 'sine', 0.06); },
    star: function () { tone(784, 790, 0.1, 'triangle', 0.13); tone(1047, 1050, 0.1, 'triangle', 0.12, 0.09); tone(1319, 1320, 0.22, 'triangle', 0.11, 0.18); },
    bump: function () { tone(160, 110, 0.12, 'sine', 0.12); },
    lesson: function () { tone(700, 720, 0.09, 'sine', 0.08); tone(930, 940, 0.14, 'sine', 0.07, 0.08); },
    night: function () { tone(659, 659, 0.2, 'sine', 0.06); tone(494, 494, 0.36, 'sine', 0.05, 0.16); },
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
    // Four names to a row where they fit at a readable size. Three where they do not.
    ctx.font = font(800, 11);
    var longest = 0;
    TAXA.forEach(function (t) { longest = Math.max(longest, ctx.measureText(t.short).width); });
    L.cols = (gut.w - L.pad * 2) / 4 - 24 * u >= longest ? 4 : 3;
    L.gaugeY = L.legY + Math.ceil(TAXA.length / L.cols) * L.rowH + 4 * u;
    L.fullTop = L.gaugeY + 21 * u; // bottom of the full community panel, shown when paused or teaching
    L.lumTop = 46 * u;             // bottom of the short header shown during play
    // The bottom of the gut view is tissue: lining cells on top, crypts dipping
    // into the wall, and a blood vessel. Everything above is the lumen.
    L.cellH = clamp(gut.h * 0.058, 20 * u, 27 * u);
    L.tisH = clamp(gut.h * 0.285, 96 * u, 146 * u);
    L.epiTop = gut.h - L.tisH;
    L.mucMax = gut.h * 0.11;
    L.mu = 0.86 * u;
    buildTissue();
    // microbes drawn per unit of abundance: more when there is room
    L.per = clamp(Math.round(gut.w * (L.epiTop - L.mucMax * 0.6 - L.lumTop) / 5600), 9, 14);
    buildSprites();
    placeButtons();
    if (old && st) {
      var kx = gut.w / old.gut.w, ky = gut.h / old.gut.h;
      st.agents.forEach(function (a) { a.x *= kx; a.y *= ky; });
      st.bits.forEach(function (b) { b.x *= kx; b.y *= ky; b.ty *= ky; });
      st.buty.length = 0; st.o2.length = 0; st.cellGlow = [];
    }
  }

  // Lay out the cells of the gut wall once per screen size.
  // type: C = colonocyte, GC = goblet cell, TA = dividing cell, SC = stem cell.
  // side: which way the cell's top (apical) face points.
  // The gut wall is one smooth curve: a gently rolling surface with two crypts
  // that differ in place, width, depth and lean. Nothing is mirrored.
  // Lining cells are laid along the curve and stand at right angles to it.
  // type: C = colonocyte, GC = goblet cell, TA = dividing cell, SC = stem cell.
  function buildTissue() {
    var g = L.gut, u = L.u, E0 = L.epiTop, ch = L.cellH, avail = L.tisH - ch - 28 * u, i, k;
    var ws = clamp(g.w / (375 * u), 1, 1.6);
    var V = [
      { c: g.w * 0.3, sl: 44 * u * ws, sr: 35 * u * ws, d: avail * 0.95 },
      { c: g.w * 0.77, sl: 27 * u * ws, sr: 39 * u * ws, d: avail * 0.56 }
    ];
    L.valleys = V;
    L.valY = function (x) {
      var sum = 0, j, t;
      for (j = 0; j < V.length; j++) { t = (x - V[j].c) / (x < V[j].c ? V[j].sl : V[j].sr); sum += V[j].d * Math.exp(-t * t); }
      return sum;
    };
    L.surfY = function (x) {
      return E0 + 11 * u + (x / g.w - 0.5) * 10 * u + 3.5 * u * Math.sin(x / (61 * u) + 0.8) + 2.2 * u * Math.sin(x / (27 * u) + 2.1);
    };
    L.yA = function (x) { return L.surfY(x) + L.valY(x); };

    // sample the curve and measure length along it
    var pts = [], len = 0, x, y, x0 = -40 * u, x1 = g.w + 40 * u;
    for (x = x0; x <= x1; x += 2) {
      y = L.yA(x);
      if (pts.length) len += Math.sqrt((x - pts[pts.length - 1].x) * (x - pts[pts.length - 1].x) + (y - pts[pts.length - 1].y) * (y - pts[pts.length - 1].y));
      pts.push({ x: x, y: y, s: len });
    }
    L.wall = pts;
    L.surfMin = 1e9; L.surfMax = -1e9;
    for (x = 0; x <= g.w; x += 4) { y = L.surfY(x); if (y < L.surfMin) L.surfMin = y; if (y > L.surfMax) L.surfMax = y; }
    var cur = 0;
    function at(sv) { // point, direction and inward normal at a distance along the curve
      sv = clamp(sv, 0, len - 0.01);
      if (pts[cur].s > sv) cur = 0;
      while (cur < pts.length - 2 && pts[cur + 1].s < sv) cur++;
      var a = pts[cur], b = pts[cur + 1], f = (sv - a.s) / Math.max(1e-6, b.s - a.s);
      var tx = b.x - a.x, ty = b.y - a.y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
      tx /= tl; ty /= tl;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: -ty, ny: tx, th: Math.atan2(ty, tx) };
    }
    var aw = 18.5 * u, n = Math.floor(len / aw), edge = [], cells = [], ins = 2.6 * u;
    for (i = 0; i <= n; i++) {
      var q = at(i * aw), d6 = 6 * u;
      // Where the wall bulges into the tissue, keep cells shorter than the bend so they never cross.
      var bend = (at(i * aw + d6).th - at(Math.max(0, i * aw - d6)).th) / (2 * d6);
      q.h = bend > 0 ? Math.min(ch, 0.82 / bend) : ch;
      q.bx = q.x + q.nx * q.h; q.by = q.y + q.ny * q.h;
      edge.push(q);
    }
    function toward(px, py, cx, cy, dist) {
      var dx = cx - px, dy = cy - py, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      return [px + dx / dl * dist, py + dy / dl * dist];
    }
    for (i = 0; i < n; i++) {
      var a0 = edge[i], a1 = edge[i + 1], m = at((i + 0.5) * aw), mh = (a0.h + a1.h) / 2;
      var cx = m.x + m.nx * mh * 0.5, cy = m.y + m.ny * mh * 0.5;
      if (cx < -22 * u || cx > g.w + 22 * u) continue;
      // which crypt is this cell in, and how deep
      var best = 0, frac = 0, t;
      for (k = 0; k < V.length; k++) {
        t = (m.x - V[k].c) / (m.x < V[k].c ? V[k].sl : V[k].sr);
        if (Math.exp(-t * t) > frac) { frac = Math.exp(-t * t); best = k; }
      }
      var type = frac > 0.9 ? 'SC' : frac > 0.5 ? 'TA' : (cells.length % 3 === 1 ? 'GC' : 'C');
      // corners pulled in a little, so each cell reads as its own rounded block
      var p0 = toward(a0.x, a0.y, cx, cy, ins * 1.35), p1 = toward(a1.x, a1.y, cx, cy, ins * 1.35);
      var p2 = toward(a1.bx, a1.by, cx, cy, ins * 1.35), p3 = toward(a0.bx, a0.by, cx, cy, ins * 1.35);
      var am = [m.x + m.nx * ins, m.y + m.ny * ins], bm = [m.x + m.nx * (mh - ins), m.y + m.ny * (mh - ins)];
      cells.push({
        type: type, surf: frac < 0.25, cx: cx, cy: cy, mx: m.x, my: m.y, nx: m.nx, ny: m.ny, h: mh, r: ins,
        path: [p0[0], p0[1], 2 * am[0] - (p0[0] + p1[0]) / 2, 2 * am[1] - (p0[1] + p1[1]) / 2, p1[0], p1[1],
          p2[0], p2[1], 2 * bm[0] - (p2[0] + p3[0]) / 2, 2 * bm[1] - (p2[1] + p3[1]) / 2, p3[0], p3[1]]
      });
    }
    L.cells = cells;
    L.surf = [];
    cells.forEach(function (c, idx) { if (c.surf && c.type === 'C' && c.cx > 0 && c.cx < g.w) L.surf.push(idx); });

    // Put the blood vessel where the wall leaves the most room beneath it.
    var bestX = g.w * 0.55, bestRoom = -1, rx0 = 30 * u;
    for (x = g.w * 0.14; x <= g.w * 0.86; x += 6) {
      var top = Math.max(L.yA(x - rx0), L.yA(x), L.yA(x + rx0)), room = g.h - top - ch;
      if (room > bestRoom) { bestRoom = room; bestX = x; }
    }
    var vry = clamp((bestRoom - 22 * u) / 2, 8 * u, 22 * u), vtop = Math.max(L.yA(bestX - vry * 1.5), L.yA(bestX), L.yA(bestX + vry * 1.5));
    L.vessel = { x: bestX, y: vtop + ch + vry + 6 * u, rx: vry * 1.5, ry: vry };
  }

  // Top of the mucus at a given x. It rests on the surface and fills the crypts.
  // As the barrier thins, the level sinks into the crypts too.
  function mucAt(x) {
    var M = st.sim.M;
    return L.surfY(x) + (0.16 + 0.5 * (1 - M)) * L.valY(x) - L.mucMax * M;
  }

  /* ---------------- real buttons, pause, and text for screen readers ---------------- */
  // Sound, Pause and Skip are real buttons laid over the canvas, so a keyboard
  // or a screen reader can reach them.
  function placeButtons() {
    var w = L.world, u = L.u, pad = 10 * u, d = 30 * u, top = w.y + pad;
    function put(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = d + 'px'; el.style.height = d + 'px'; }
    put($('muteBtn'), w.x + w.w - pad - d, top);
    put($('pauseBtn'), w.x + w.w - pad - d * 2 - 7 * u, top);
    var sk = $('skipBtn');
    sk.style.right = (W - (w.x + w.w - pad)) + 'px'; sk.style.top = (top + d + 6 * u) + 'px';
    sk.style.fontSize = Math.max(12, 12.5 * u) + 'px';
    var pc = $('pause'), pcw = Math.min(w.w - 28, 340);
    pc.style.left = (w.x + (w.w - pcw) / 2) + 'px'; pc.style.width = pcw + 'px'; pc.style.top = (w.y + 68 * u) + 'px';
  }
  function syncUi() {
    var playing = st.mode === 'play' || st.mode === 'ending', ready = st.day >= 2;
    $('pauseBtn').hidden = !playing;
    $('muteBtn').hidden = !playing;
    $('pauseBtn').setAttribute('aria-label', userPaused ? 'Resume' : 'Pause');
    $('pauseBtn').classList.toggle('on', userPaused);
    $('skipBtn').hidden = !(st.mode === 'play' && training);
    $('skipBtn').textContent = ready ? 'Play the real game' : 'Skip tutorial';
    $('skipBtn').classList.toggle('ready', ready);
    $('muteBtn').setAttribute('aria-pressed', muted ? 'false' : 'true');
    $('muteBtn').classList.toggle('off', muted);
  }
  function setPaused(v) {
    if (v && st.mode !== 'play') return;
    // A lesson already freezes the run. Pausing there keeps the card up until you continue.
    if (v && st.lesson) { holdLesson(); return; }
    if (!!v === userPaused) return;
    userPaused = !!v; last = 0;
    $('pause').hidden = !userPaused;
    if (userPaused) { $('resumeBtn').focus(); announce('Paused. Every microbe group and its bar is showing.'); }
    else { dropFocus(); announce('Resumed.'); }
  }
  // A button that has just been hidden must not keep the keyboard. Space has to jump.
  function dropFocus() { var el = document.activeElement; if (el && el !== document.body && el.blur) el.blur(); }
  function holdLesson() {
    var les = st.lesson;
    if (!les || les.hold) return;
    les.hold = true;
    announce('This card will stay until you continue. Tap or press Space to continue.');
  }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('gf_mute', muted ? '1' : '0'); } catch (err) {}
    syncUi();
  }
  // Short spoken updates. A screen reader hears what a sighted player sees.
  function announce(text) { var el = $('live'); el.textContent = ''; el.textContent = text; }
  function goalSpoken(g) {
    if (!g) return '';
    if (g.done) return 'Today\'s goal is done.';
    if (g.type === 'feed') {
      return 'Goal: eat ' + g.need + ' of ' + PLANTS.filter(function (f) { return f.feeds === g.group; }).map(function (f) { return f.name.toLowerCase(); }).join(' or ') +
        ', for ' + S.TAXON_BY_ID[g.group].name + '. ' + g.got + ' of ' + g.need + ' so far.';
    }
    if (g.type === 'dodge') return 'Goal: skip ' + g.need + ' junk foods. ' + g.got + ' of ' + g.need + ' so far.';
    return 'Goal: eat ' + g.need + ' different plants. ' + g.got + ' of ' + g.need + ' so far.';
  }
  function statusText() {
    if (st.mode !== 'play' && st.mode !== 'ending') return '';
    var full = st.stomach >= STOMACH.full ? ', full' : st.stomach < STOMACH.hungry ? ', empty' : '';
    return (st.night ? 'Night ' + st.night.n + '. The run rests. ' : 'Day ' + st.day + ' of ' + st.days + '. ') + 'Gut score ' + Math.round(st.sim.H) + ' out of 100. Stomach meter ' +
      Math.round(st.stomach / STOMACH.max * 100) + ' percent' + full + '. ' + st.sim.fed + ' of ' + NGROUPS + ' groups have food. ' + goalSpoken(st.goal);
  }
  // The full community panel shows whenever the run is not moving.
  function showDetail() { return (st.mode !== 'play' && st.mode !== 'ending') || userPaused || !!st.lesson; }
  var hdrK = 1, hdrT = 0, autoPause = true;
  function hdrBottom() { return L.lumTop + (L.fullTop - L.lumTop) * hdrK; }

  var spr = { food: {}, mic: {}, bokeh: {} };
  function buildSprites() {
    FOODS.forEach(function (f) {
      spr.food[f.id] = A.sprite(44, L.s * DPR, function (c) { A.food[f.id](c); });
    });
    spr.bokeh = {};
    TAXA.forEach(function (t) {
      spr.mic[t.id] = [-1, 0, 1].map(function (m) {
        // drawn at 1.5 times size, so they stay sharp when the night zooms in
        return A.sprite(46, L.mu * DPR * 1.5, function (c) { A.microbe(c, t.id, m, t.color, L.mu * DPR); });
      });
      spr.bokeh[t.id] = A.sprite(64, 1, function (c) {
        var gd = c.createRadialGradient(0, 0, 0, 0, 0, 32);
        gd.addColorStop(0, A.rgba(t.color, 0.9)); gd.addColorStop(0.45, A.rgba(t.color, 0.45)); gd.addColorStop(1, A.rgba(t.color, 0));
        c.fillStyle = gd; c.fillRect(-32, -32, 64, 64);
      });
    });
  }
  var iconCache = {};
  function iconURL(kind, id, mood) {
    var k = kind + id + (mood || 0);
    if (!iconCache[k]) {
      iconCache[k] = (kind === 'food'
        ? A.sprite(44, 2.4, function (c) { A.food[id](c); })
        : A.sprite(44, 2.4, function (c) { A.microbe(c, id, mood || 0, S.TAXON_BY_ID[id].color, 2.4); })).toDataURL();
    }
    return iconCache[k];
  }

  /* ---------------- state ---------------- */
  function reset(mode) {
    st = {
      mode: mode, t: 0, clock: st ? st.clock : 0, dist: st ? st.dist : 0, day: 1, speed: training ? 122 : FAST.v0, ts: training ? SLOW : 1,
      ch: { y: 0, vy: 0, ground: true, jumps: 0, phase: 0, blink: 0, blinkT: 2, squash: 0 },
      foods: [], pops: [], nextSpawn: 0, group: 0, bagP: [], bagJ: [],
      sim: S.createSim(), agents: [], bits: [], buty: [], butyAcc: 0, cellGlow: [], digest: [],
      msgs: [], msg: null, flags: {}, quiet: {}, lastQuiet: -99, mood: {}, trend: {}, cool: {}, told: {},
      toast: null, banner: null, jumped: false, eaten: {}, hist: [], histT: 0, endT: 0, shownH: 0,
      lesson: null, lessonQ: [], lessonCool: 0, taught: {}, evTaught: {}, H0: 0, fx: [], ripples: [],
      stomach: STOMACH.start, fullN: 0, hungryT: 0, floats: [],
      goal: null, stars: 0, goalsN: 0, lastFeed: null,
      o2: [], o2Acc: 0, ox: 0, gfl: [], evN: 0, lessonN: 0, taughtN: 0, dust: [], dustAcc: 0, ate: null,
      acc: { n: 0, div: 0, B: 0, M: 0, I: 0, hunger: 0, stuffed: 0 },
      night: null, nightN: 0, nightFor: 0, ns: 1, dayA: null, dayEats: [], bubble: null
    };
    st.days = training ? TUTOR_DAYS : DAYS; st.runLen = st.days * DAY_LEN;
    st.nextSpawn = st.dist + 250;
    st.shownH = st.sim.H;
    st.H0 = st.sim.H;
    st.dayA = copyA(st.sim.a);
    TAXA.forEach(function (t) {
      st.quiet[t.id] = st.sim.a[t.id] < QUIET; st.cool[t.id] = 0; st.mood[t.id] = 0; st.trend[t.id] = 0;
      var n = Math.max(1, Math.round(st.sim.a[t.id] * L.per));
      for (var i = 0; i < n; i++) spawnAgent(t.id, false);
    });
  }

  function zone() {
    var u = L.u, mucTop = L.surfMin - L.mucMax * st.sim.M;
    var lo = L.lumTop + 14 * u, hi = mucTop - 9 * u;
    if (hi < lo + 40 * u) hi = lo + 40 * u;
    return { lo: lo, hi: hi, mucTop: mucTop };
  }

  function spawnAgent(tax, fromParent) {
    var z = zone(), g = L.gut, u = L.u, x, y, parent = null, born = 1, kx = 0, ky = 0;
    if (fromParent) {
      // Prefer a parent that has just eaten, so eating visibly leads to dividing.
      var same = st.agents.filter(function (a) { return a.tax === tax && !a.dying; });
      var fed = same.filter(function (a) { return a.pulse > 0; });
      if (same.length && tax !== 'lacto') parent = (fed.length ? fed : same)[(Math.random() * (fed.length || same.length)) | 0];
      born = 0;
    }
    if (parent) {
      // Binary fission: the cell stretches, then the two halves slide apart.
      var ang = rnd(-0.5, 0.5) + (Math.random() < 0.5 ? 0 : Math.PI);
      x = parent.x; y = parent.y; born = 0.55;
      kx = Math.cos(ang) * 34 * u; ky = Math.sin(ang) * 16 * u;
      parent.kx = -kx; parent.ky = -ky; parent.fis = 1; parent.pulse = 0;
      st.gfl.push({ x: x, y: y - 12 * u, t: 0, col: S.TAXON_BY_ID[tax].color });
    }
    else if (fromParent) { x = rnd(0.2, 0.8) * g.w; y = L.lumTop + 4 * u; }
    else { x = rnd(14 * u, g.w - 14 * u); y = rnd(z.lo, z.hi); }
    if (tax === 'akk' && !parent) y = rnd(mucAt(x) + 3 * u, L.yA(x) - 8 * u);
    st.agents.push({
      tax: tax, x: x, y: y, th: Math.random() * TAU, sp: rnd(9, 19), ph: Math.random() * TAU,
      sz: rnd(0.88, 1.1), born: born, pulse: 0, dying: 0, seekT: Math.random() * 0.4, tgt: null,
      nib: Math.random() < 0.45, kx: kx, ky: ky, fis: parent ? 1 : 0, rot0: rnd(-0.42, 0.42)
    });
  }
  function killAgent(tax) {
    var same = st.agents.filter(function (a) { return a.tax === tax && !a.dying; });
    if (same.length) same[(Math.random() * same.length) | 0].dying = 0.001;
  }

  /* ---------------- food spawning ---------------- */
  function fromBag(bag, pool, avoid) {
    if (!bag.length) {
      pool.forEach(function (f) { bag.push(f.id); if (FAST.common.indexOf(f.id) >= 0) bag.push(f.id); });
      for (var i = bag.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
    }
    var id = bag.pop();
    if (id === avoid && bag.length) { var o = bag.pop(); bag.push(id); id = o; }
    return id;
  }
  var PLANTS = FOODS.filter(function (f) { return f.kind !== 'junk'; });
  var JUNK = FOODS.filter(function (f) { return f.kind === 'junk'; });
  function pickPlant(avoid) {
    var gl = st.goal;
    if (gl && !gl.done && gl.type === 'feed' && Math.random() < 0.5) {
      var opts = PLANTS.filter(function (f) { return f.feeds === gl.group; });
      if (opts.length) return opts[(Math.random() * opts.length) | 0].id;
    }
    return fromBag(st.bagP, PLANTS, avoid);
  }
  function pickJunk() { return fromBag(st.bagJ, JUNK); }

  // Full speed: how fast the world moves at point p (0 to 1) of the week.
  function fastSpeed(p) { return FAST.v0 + FAST.v1 * p; }

  function spawnGroup() {
    var i = st.group++, g = [], x = st.nextSpawn, p = clamp(st.t / st.runLen, 0, 1), k;
    var v = training ? 122 : fastSpeed(p), jd = 0.727 * v; // jd = how far one jump carries you
    // On a "skip junk" day there is more junk about. On a "feed" day in training, more plants.
    var gl = st.goal, tempt = !gl || gl.done ? 0 : gl.type === 'dodge' ? 0.15 : (training && gl.type === 'feed') ? -0.15 : 0;
    if (training && i < 4) g = [[['broccoli', HIGH_Y]], [['onion', LOW_Y]], [['burger', LOW_Y]], [['apple', HIGH_Y, 0], ['fries', LOW_Y, 104]]][i];
    else if (!training && i < 3) g = [[['broccoli', HIGH_Y]], [['burger', LOW_Y]], [['apple', HIGH_Y, 0], ['fries', LOW_Y, 104]]][i];
    else if (!training && Math.random() < clamp((p - FAST.runFrom) * FAST.runRamp, 0, FAST.runMax)) {
      // A staggered run: two or three foods, closer together than one jump.
      // Getting the fiber and dodging the rest takes early jumps and double jumps.
      var n = p > 0.55 && Math.random() < FAST.triple ? 3 : 2, off = 0, lowJunk = 0, prevLow = false;
      for (k = 0; k < n; k++) {
        var plant = Math.random() < FAST.plant - FAST.plantDrop * p - tempt, low = Math.random() < (plant ? 0.4 : 0.65);
        if (!plant && low && lowJunk >= 2) low = false;
        if (!plant && low) lowJunk++;
        // room to land and jump again when two ground foods follow each other
        if (k > 0) off += Math.max(MIN_GAP, jd * (low && prevLow ? rnd(FAST.gapSame, FAST.gapSame + 0.25) : rnd(FAST.gapLo, FAST.gapHi)));
        prevLow = low;
        g.push([plant ? pickPlant() : pickJunk(), low ? LOW_Y : HIGH_Y, off]);
      }
    } else {
      var r = Math.random(), pp = (training ? 0.5 : FAST.plant - FAST.plantDrop * p) - tempt;
      // A high-low pair, always one behind the other. Two foods never share a spot,
      // so you are never forced to eat one of them.
      if (r < (training ? 0.07 : 0.12)) {
        var a = pickPlant(), b = Math.random() < 0.72 ? pickJunk() : pickPlant(a), gap2 = Math.max(MIN_GAP, jd * rnd(FAST.gapLo, FAST.gapHi));
        // Later in the run, fiber takes more effort: plants sit high, junk sits in your path.
        g = Math.random() < 0.5 + 0.3 * p ? [[a, HIGH_Y, 0], [b, LOW_Y, 0]] : [[b, HIGH_Y, 0], [a, LOW_Y, 0]];
        g[Math.random() < 0.5 ? 0 : 1][2] = gap2;
        g.sort(function (m, n) { return m[2] - n[2]; });
      } else if (r < (training ? 0.55 : 0.58)) g = [[Math.random() < pp ? pickPlant() : pickJunk(), LOW_Y]];
      else g = [[Math.random() < pp + 0.12 ? pickPlant() : pickJunk(), HIGH_Y]];
    }
    var last = 0;
    g.forEach(function (it) {
      last = it[2] || 0;
      st.foods.push({ id: it[0], x: x + last, y: it[1], g: i, ph: Math.random() * TAU, eaten: false });
    });
    if (training) st.nextSpawn = x + last + rnd(175, 215);
    else st.nextSpawn = x + last + Math.max(150, jd * 1.15, fastSpeed(p) * (i < 3 ? 1.8 : (FAST.rest - FAST.restDrop * p) * rnd(0.9, 1.15)));
  }

  /* ---------------- messages ---------------- */
  function say(text, color, prio, food) {
    // Only the newest food note waits its turn. An old one would be read against the wrong food.
    if (food) st.msgs = st.msgs.filter(function (m) { return !m.food; });
    st.msgs.push({ text: text, color: color || '#FFFFFF', prio: prio || 1, age: 0, food: food || null });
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

  /* ---------------- daily goals ---------------- */
  function newGoal(day) {
    var type = (training ? GOALS.train : GOALS.fast)[day - 1];
    if (!type) return null;
    var g = { type: type, need: GOALS.need[training ? 'train' : 'fast'][type], got: 0, done: false, seen: {}, group: null, pulse: 0 };
    if (type === 'feed') {
      // Ask for the group that is lowest right now.
      var best = null;
      TAXA.forEach(function (t) {
        if (t.id === 'bilophila' || t.id === st.lastFeed) return;
        if (!best || st.sim.a[t.id] < st.sim.a[best.id]) best = t;
      });
      g.group = best.id; st.lastFeed = best.id;
    }
    st.goalsN++;
    return g;
  }
  function goalText(g) {
    if (g.done) return 'Goal done';
    if (g.type === 'feed') return 'Feed ' + S.TAXON_BY_ID[g.group].short + ':';
    if (g.type === 'dodge') return 'Skip junk foods';
    return 'Eat different plants';
  }
  function goalStep(g) {
    if (!g || g.done) return;
    g.got++; g.pulse = 1;
    if (g.got >= g.need) {
      g.done = true; st.stars++; sfx.star(); announce('Goal done. You earned a star.');
      st.floats.push({ text: 'Goal done', x: CHAR_X + 46, y: 86, t: 0, col: '#FFD86B', star: true });
    }
  }

  /* ---------------- tutorial lessons (the code calls this mode "training") ---------------- */
  function mainNutrient(food) {
    var best = 0, main = null, k;
    if (food.main) return food.main;
    for (k in food.n) if (food.n[k] > best) { best = food.n[k]; main = k; }
    return main;
  }
  function foodLesson(food, main) {
    return { delay: 0.27, food: food, steps: [{
      hole: 'gut', card: 'world', icon: food.id, title: food.name, chip: food.key, text: NUT[main].teach,
      taxa: NUT[main].feeds, color: NUT[main].color, ev: NUT[main].ev, min: 0.6, auto: (st.taughtN++ === 0 ? 3.4 : 2.3) + READ_MORE
    }] };
  }
  // Two taps, then you are running. Everything else is taught as it happens.
  // Two taps, then you are running. Everything else is taught as it happens.
  function tourLesson() {
    return { delay: 0.4, tour: true, steps: [
      { hole: 'world', card: 'gut', title: 'Tap to jump', min: 0.5,
        text: 'Jump to grab a food up high. Hop over a food on the ground to skip it. Tap again in the air to jump further.' },
      { hole: 'gut', card: 'world', title: 'Feed your gut community', min: 0.5, cta: 'Tap to start running',
        text: 'Different foods support different parts of the community. Mix your plant foods and watch what changes.' }
    ] };
  }
  // In training, a first-time event pauses the game and explains itself.
  // Otherwise it shows as a short message in the gut view.
  function tell(key, title, text, short, color, opts) {
    // At most three event pauses per run, plus the one that explains goals. More would drag.
    if (training && st.mode === 'play' && !st.evTaught[key] && (key === 'goal' || st.evN < 2)) {
      st.evTaught[key] = true;
      if (key !== 'goal') st.evN++;
      var step = { hole: 'gut', card: 'world', title: title, text: text, color: color, taxa: [], min: 0.6, auto: 2.6 + READ_MORE }, k;
      for (k in opts) step[k] = opts[k];
      st.lessonQ.push({ delay: 0, steps: [step] });
    } else if (short) say(short, color, 2);
  }
  function openLesson(les) {
    les.i = 0; les.t = 0; les.arrived = false; les.simT = 0;
    st.lesson = les; st.lessonN++;
    st.msg = null; st.msgs = []; // an older note must not sit beside a new lesson
    announce(les.steps[0].title + '. ' + les.steps[0].text + (les.steps[0].auto ? ' Press P to keep this card open.' : ' Tap or press Space to continue.'));
    sfx.lesson();
  }
  function closeLesson() {
    var les = st.lesson;
    if (!les) return;
    if (les.food && !les.arrived) arrive(les.food, true);
    st.lesson = null; st.lessonCool = 2.4;
    if (les.tour) { st.banner = { text: 'Day 1', t: 0 }; sfx.day(); }
  }
  function advanceLesson() {
    var les = st.lesson;
    if (les.t < les.steps[les.i].min) return;
    if (les.i < les.steps.length - 1) { les.i++; les.t = 0; sfx.lesson(); announce(les.steps[les.i].title + '. ' + les.steps[les.i].text + ' Tap or press Space to continue.'); }
    else closeLesson();
  }
  function updateLesson(dt) {
    var les = st.lesson, live = false, stp = les.steps[les.i];
    les.t += dt;
    // Most lessons close on their own. A tap only closes them sooner.
    if (stp.auto && !les.hold && les.t >= stp.auto) { closeLesson(); return; }
    if (les.food) {
      if (!les.arrived && les.t >= 0.55) {
        les.arrived = true; les.simT = 1.8; les.n0 = {};
        les.steps[0].taxa.forEach(function (id) { les.n0[id] = st.agents.filter(function (a) { return a.tax === id && !a.dying; }).length; });
        arrive(les.food, true);
      }
      if (les.simT > 0) {
        // three times normal speed, so the group grows while you watch
        les.simT -= dt; st.sim.step(dt * 3);
        st.shownH += (st.sim.H - st.shownH) * Math.min(1, dt * 6);
        live = true;
      }
    }
    updateGut(dt, live);
  }
  /* ---------------- night: the run rests and the gut takes the stage ---------------- */
  // The model's clock stops at night too, so the gut score is exactly what it would be without nights.
  function copyA(a) { var o = {}, k; for (k in a) o[k] = a[k]; return o; }
  // Does this food give this group something it uses?
  function feedsGroup(food, id) {
    if (food.feeds === id) return true;
    for (var k in food.n) if (food.n[k] >= 0.3 && NUT[k] && NUT[k].feeds.indexOf(id) >= 0) return true;
    return false;
  }
  function foodList(ids) {
    var names = ids.map(function (id, i) { var nm = S.FOOD_BY_ID[id].name; return i ? nm.toLowerCase() : nm; });
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  }
  function startNight() {
    var sim = st.sim, up = null, down = null, lines = [], fx = {};
    // the group that grew most today, and the one that shrank most
    TAXA.forEach(function (t) {
      var d = sim.a[t.id] - st.dayA[t.id];
      if (d > 0.04 && (!up || d > up.d)) up = { id: t.id, d: d };
      if (d < -0.04 && (!down || d < down.d)) down = { id: t.id, d: d };
    });
    if (up) {
      var T = S.TAXON_BY_ID[up.id], tally = {};
      st.dayEats.forEach(function (id) { if (feedsGroup(S.FOOD_BY_ID[id], up.id)) tally[id] = (tally[id] || 0) + 1; });
      var ids = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; }).slice(0, 2);
      lines.push({ text: ids.length ? foodList(ids) + ' fed ' + T.short + '.' : T.short + ' grew the most today.', good: up.id !== 'bilophila' });
    }
    if (down) {
      var D = S.TAXON_BY_ID[down.id];
      lines.push(down.id === 'bilophila'
        ? { text: 'Bilophila shrank. In this model it grows on saturated fat.', good: true }
        : { text: D.short + ' shrank. Try ' + D.needs + '.', good: false });
    }
    if (!lines.length) lines.push({ text: 'Your community held steady today.', good: true });
    // the two groups gather side by side, where the zoomed view can see them
    if (up) fx[up.id] = down ? 0.37 : 0.5;
    if (down) fx[down.id] = up ? 0.63 : 0.5;
    st.nightN++; st.nightFor = st.day; // one night per day
    st.night = { t: 0, len: NIGHT + (training ? NIGHT_TUTOR : 0), n: st.nightN, up: up && up.id, down: down && down.id, lines: lines, fx: fx };
    st.msg = null; st.msgs = []; st.ate = null; st.bubble = null;
    sfx.night();
    announce('Night ' + st.nightN + '. The run rests. ' + lines.map(function (l) { return l.text; }).join(' ') + ' Tap or press Space to skip.');
  }
  function endNight() {
    if (!st.night) return;
    st.night = null;
    st.t = st.day * DAY_LEN; // dawn: the next day begins
  }
  function skipNight() {
    var n = st.night;
    if (n && n.t > 0.8 && n.t < n.len - 0.45) n.t = n.len - 0.45;
  }
  // 0 by day, 1 at full night, with a short fade at each end
  function nightK() {
    var n = st && st.night;
    if (!n) return 0;
    if (calm) return 1;
    var k = clamp(Math.min(n.t / 0.5, (n.len - n.t) / 0.45), 0, 1);
    return k * k * (3 - 2 * k);
  }
  // How the gut view is drawn: its scale, where its top left lands, and the panel it fills.
  // On a phone the panel grows up over the dimmed runner. Side by side, it zooms in place.
  var GV = null;
  function gutView() {
    // Paused at night, the gut goes back to its normal view so the full group list fits.
    var g = L.gut, u = L.u, e = userPaused ? 0 : nightK(), V = { k: e, s: 1, x: g.x, y: g.y, P: { x: g.x, y: g.y, w: g.w, h: g.h } };
    if (e <= 0) return V;
    var zmax = L.land ? 1 + 0.32 * clamp((g.h - 380) / 280, 0, 1) : clamp((g.y + g.h - (L.world.y + 72 * u)) / g.h, 1, 1.5), s = 1 + (zmax - 1) * e;
    V.s = s; V.x = g.x + g.w / 2 * (1 - s); V.y = g.y + g.h * (1 - s);
    if (!L.land) V.P = { x: g.x, y: g.y + g.h * (1 - s), w: g.w, h: g.h * s };
    return V;
  }

  // Leave the tutorial and start the real game at once.
  function skipTutorial() { setTraining(false); start(); }

  function setTraining(v) {
    training = !!v;
    try { localStorage.setItem('gf_train', training ? '1' : '0'); } catch (e) {}
    $('trainChk').checked = training;
    $('startBtn').textContent = training ? 'Start tutorial' : 'Start';
    if (!training && st) {
      closeLesson();
      st.lessonQ.forEach(function (q) { if (q.food) st.digest.push({ food: q.food, t: 0.3 }); });
      st.lessonQ = [];
    }
  }

  // Things worth saying as they happen. Each says "in this model" where it is a
  // model, and names the kind of evidence behind it.
  function milestones() {
    var sim = st.sim, f = st.flags, a = sim.a;
    if (sim.M < 0.42 && !f.mucus) {
      f.mucus = true;
      tell('mucus', 'The mucus barrier is thinning', 'In this model, a long gap without fiber lets some microbes use more of the mucus that shields the colon lining. Mouse studies showed this.',
        'Low fiber for a while. In this model, microbes are using more of the mucus barrier.', '#FF9B8A', { mark: 'mucus', taxa: ['bacteroides'], ev: 'mouse' });
    }
    if (sim.M > 0.66 && f.mucus) { f.mucus = false; say('Fiber is back. In this model, the mucus barrier rebuilds.', '#8FF0DC', 2); }
    if (sim.I > 0.5 && !f.inf) {
      f.inf = true;
      tell('inf', 'The lining is reacting', 'With a thin barrier, microbes get closer to the lining. In this model that adds inflammation and lowers your gut score.',
        'Microbes are close to the lining. The model adds inflammation.', '#FF8A8A', { mark: 'lining', ev: 'mouse' });
    }
    if (sim.I < 0.2) f.inf = false;
    if (sim.ox > 0.72 && st.t > 12 && !f.ox) {
      f.ox = true;
      tell('ox', 'More oxygen near the lining', 'Colon-lining cells use up oxygen when they burn butyrate. With less butyrate, more oxygen can reach the microbes nearby. Many of them do poorly in oxygen.',
        'Less butyrate. In this model, more oxygen reaches the microbes near the lining.', '#FF8A8A', { mark: 'lining', ev: 'mouse' });
    }
    if (sim.ox < 0.3) f.ox = false;
    if (a.bilophila > 0.72 && !f.bil) {
      f.bil = true;
      tell('bil', 'Bilophila is increasing', 'In mouse studies, some saturated fats changed bile acids in ways that favored Bilophila wadsworthia.',
        'Bilophila is increasing in this model.', '#FFB08A', { taxa: ['bilophila'], ev: 'mouse' });
    }
    if (a.bilophila < 0.4) f.bil = false;
    if (sim.B > 0.72 && !f.but) {
      f.but = true;
      tell('but', 'Butyrate is flowing', 'The gold dots are butyrate, a short-chain fatty acid. Microbes make it from fiber. It is an important fuel for colon-lining cells.',
        'Butyrate is flowing. It is an important fuel for colon-lining cells.', '#FFD86B', { taxa: ['faecali', 'roseburia'], mark: 'lining', ev: 'review' });
    }
    if (sim.B < 0.4) f.but = false;
    if (sim.fed === NGROUPS && !f.rich && st.t > 14) {
      f.rich = true;
      tell('rich', 'Your community is well supported', 'A mix of plant foods is giving every group in this model something to use.',
        'Every group in this model has food. Your mix is working.', '#8FF0DC', { ev: 'rule' });
    }
    if (sim.fed < NGROUPS - 1) f.rich = false;
    TAXA.forEach(function (t) {
      var q = a[t.id] < QUIET;
      if (q && !st.quiet[t.id] && t.id !== 'lacto' && t.id !== 'bilophila' && st.t - st.lastQuiet > 6) {
        st.lastQuiet = st.t;
        tell('quiet', t.name + ' is less active', 'In this model it has run low on food. Try ' + t.needs + '.',
          t.name + ' is less active in this model. Try ' + t.needs + '.', t.color, { taxa: [t.id], ev: 'rule' });
      }
      st.quiet[t.id] = q;
    });
    if (st.stomach >= STOMACH.full && !f.full) {
      f.full = true;
      tell('full', 'Your stomach meter is full', 'This is a game rule. Extra food now lowers your gut score until the meter falls. Save room for foods your community can use.',
        st.told.full ? '' : 'Stomach meter full. In this game, extra food lowers your score.', '#FFB02E', { hole: 'stomach', ev: 'rule' });
      st.told.full = true;
    }
    if (st.stomach < STOMACH.full - 12) f.full = false;
    if (st.stomach < STOMACH.hungry && !f.hungry) {
      f.hungry = true;
      tell('hungry', 'Your stomach meter is empty', 'This is a game rule. Skipping every food lowers your gut score too.',
        'Stomach meter empty. In this game, that lowers your score.', '#FF8A7A', { hole: 'stomach', ev: 'rule' });
    }
    if (st.stomach > STOMACH.hungry + 12) f.hungry = false;
    if (training && !st.evTaught.health && Math.abs(sim.H - st.H0) > 7) {
      var up = sim.H > st.H0;
      tell('health', up ? 'Your gut score is rising' : 'Your gut score is dropping',
        'The score follows your gut community with a delay. One food did not do this. The pattern did.',
        '', up ? '#5BF0A5' : '#FF8A7A', { hole: 'health', ev: 'rule' });
    }
  }

  /* ---------------- update ---------------- */
  function jump() {
    if (st.mode !== 'play' && st.mode !== 'ending') return;
    if (st.night) return; // she is resting
    var ch = st.ch, v = JUMP_V * (0.93 + 0.07 * st.sim.H / 100);
    if (ch.ground) { ch.vy = v; ch.ground = false; ch.jumps = 1; st.jumped = true; sfx.jump(); }
    else if (ch.jumps < 2) { ch.vy = v * 0.82; ch.jumps = 2; sfx.jump2(); }
  }

  function eat(f, sx) {
    var food = S.FOOD_BY_ID[f.id], main = mainNutrient(food), gl = st.goal;
    f.eaten = true;
    st.stomach = Math.min(STOMACH.max, st.stomach + food.fill);
    if (st.stomach > STOMACH.full) {
      // Eating past full. Nothing stops you, but it costs health.
      st.fullN++; sfx.bump();
      // the stomach bar itself now says Full or Stuffed, so no extra word in the world
    }
    st.pops.push({ id: f.id, x: sx, y: f.y, t: 0 });
    st.fx.push({ x: sx, y: f.y, t: 0, col: food.kind === 'junk' ? '#FF8A7A' : food.kind === 'ferment' ? '#FFD86B' : '#5BF0A5' });
    if (training && st.mode === 'play' && !st.taught[main]) {
      st.taught[main] = true;
      st.lessonQ.unshift(foodLesson(food, main));
    } else {
      st.digest.push({ food: food, t: 1.0 });
      st.ate = { food: food, t: 0 }; // named under the health panel, a fixed spot clear of the food
    }
    st.eaten[f.id] = (st.eaten[f.id] || 0) + 1;
    st.dayEats.push(f.id);
    if (gl && !gl.done) {
      if (gl.type === 'feed' && food.feeds === gl.group) goalStep(gl);
      else if (gl.type === 'variety' && food.kind === 'plant' && !gl.seen[food.id]) { gl.seen[food.id] = true; goalStep(gl); }
    }
    if (food.kind === 'junk') sfx.junk(); else if (food.kind === 'ferment') sfx.live(); else sfx.good();
  }

  function arrive(food, quiet) {
    var g = L.gut, u = L.u, z = zone(), cx = rnd(0.25, 0.75) * g.w, k, i, main = mainNutrient(food);
    // Training has about half as many foods per day, so each one counts for more.
    st.sim.eat(food, 0, training ? 1.4 : FAST.dose);
    st.ripples.push({ x: cx, y: L.lumTop + 4 * u, t: 0, col: NUT[main].color });
    for (k in food.n) {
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
    // At night the card speaks for the gut, so a food that lands then stays quiet.
    var loud = !quiet && !st.night;
    if (loud && (!st.told[food.id] || (!st.msg && !st.msgs.length))) say(food.fact, NUT[main].color, 1, food.id);
    if (loud && st.clock - liveT > 5) { liveT = st.clock; announce('Ate ' + food.name + '. ' + food.fact); }
    // A bubble by the runner shows who this food fed, so you see it without looking away.
    if (loud && st.mode === 'play') st.bubble = { mic: food.feeds, food: food.id, junk: food.kind === 'junk', t: 0 };
    if (!st.night) st.told[food.id] = true;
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

    // A lesson freezes the run. The gut keeps moving.
    if (st.lesson) { updateLesson(dt); return; }
    // At night the run rests. The gut keeps moving, and the model's clock waits.
    if (st.night) { st.night.t += dt; if (st.night.t >= st.night.len) endNight(); }
    var night = !!st.night;
    if (!night) {
      if (st.lessonCool > 0) st.lessonCool -= dt;
      if (st.lessonQ.length) {
        if (st.mode !== 'play') {
          st.lessonQ.forEach(function (q) { if (q.food) st.digest.push({ food: q.food, t: 0 }); });
          st.lessonQ = [];
        } else {
          var q = st.lessonQ[0];
          q.delay -= dt;
          if (q.delay <= 0 && (q.tour || (ch.ground && (q.food || st.lessonCool <= 0)))) { st.lessonQ.shift(); openLesson(q); return; }
        }
      }
    }

    // Training slows the world. Full speed ramps up over the week.
    st.ts += ((training ? SLOW : 1) - st.ts) * Math.min(1, dt * 2.5);
    // The world eases to a stop for the night, and back up to speed at dawn.
    st.ns = night ? Math.max(0, st.ns - dt * 2.6) : Math.min(1, st.ns + dt * 2.2);
    var wdt = dt * st.ts, mdt = wdt * st.ns;
    if (!night) {
      st.t += dt;
      // The day is over. Night comes next, once any tutorial card has had its turn.
      var dayEnd = st.day * DAY_LEN;
      if (st.mode === 'play' && st.day < st.days && st.nightFor !== st.day && st.t >= dayEnd) {
        st.t = dayEnd - 1e-4;
        if (!st.lessonQ.length) { startNight(); night = true; }
      }
    }
    var day = Math.min(st.days, Math.floor(st.t / DAY_LEN) + 1);
    if (day !== st.day && st.mode === 'play') {
      st.day = day; st.banner = { text: 'Day ' + day, t: 0 }; sfx.day();
      st.dayA = copyA(sim.a); st.dayEats = [];
      st.goal = newGoal(day);
      if (st.goal) tell('goal', "Today's goal", 'Each day has one goal. Finish it to earn a star.', '', '#FFD86B', { hole: 'goal', card: 'gut', ev: 'rule' });
      announce('Day ' + day + '. ' + goalSpoken(st.goal));
    }
    var target = training ? 122 : fastSpeed(clamp(st.t / st.runLen, 0, 1));
    st.speed += (target - st.speed) * Math.min(1, dt * 1.5);
    st.dist += st.speed * mdt;
    if (!night) {
      // Your stomach empties as you run. Empty for too long and health suffers. At night it holds still.
      st.stomach = Math.max(0, st.stomach - STOMACH.drain * wdt);
      sim.hunger = clamp((STOMACH.hungry - st.stomach) / STOMACH.hungry, 0, 1);
      sim.stuffed = clamp((st.stomach - STOMACH.full) / (STOMACH.max - STOMACH.full), 0, 1);
      if (st.stomach < STOMACH.hungry) st.hungryT += dt;
    }
    if (st.goal && st.goal.pulse > 0) st.goal.pulse -= dt * 3;
    ch.phase += mdt * (9 + 3 * sim.H / 100) * Math.pow(st.speed / 122, 0.6);
    if (!ch.ground) {
      ch.vy -= GRAV * wdt; ch.y += ch.vy * wdt;
      if (ch.y <= 0) {
        ch.y = 0; ch.vy = 0; ch.ground = true; ch.jumps = 0; ch.squash = 1;
        for (i = 0; i < 4; i++) st.dust.push({ x: CHAR_X + rnd(-12, 10), y: rnd(0, 3), t: 0, r: rnd(2.6, 4.4) });
      }
    }
    if (ch.squash > 0) ch.squash -= dt * 6;

    if (!night && st.t < st.runLen - 2.6) while (st.nextSpawn < st.dist + L.vw + 40) spawnGroup();

    for (i = st.foods.length - 1; i >= 0; i--) {
      var f = st.foods[i], sx = CHAR_X + f.x - st.dist;
      if (!f.eaten) {
        var nx = clamp(sx, CHAR_X - 9, CHAR_X + 9), ny = clamp(f.y, ch.y + 3, ch.y + 57);
        var dx = sx - nx, dy = f.y - ny;
        if (dx * dx + dy * dy < FOOD_R * FOOD_R) eat(f, sx);
      }
      if (!f.eaten && !f.passed && sx < CHAR_X - 26) {
        f.passed = true;
        if (S.FOOD_BY_ID[f.id].kind === 'junk' && st.goal && st.goal.type === 'dodge') goalStep(st.goal);
      }
      if (sx < -40 || f.eaten) st.foods.splice(i, 1);
    }
    for (i = st.pops.length - 1; i >= 0; i--) { st.pops[i].t += dt; if (st.pops[i].t > 0.24) st.pops.splice(i, 1); }
    for (i = st.digest.length - 1; i >= 0; i--) {
      st.digest[i].t -= dt;
      if (st.digest[i].t <= 0) { arrive(st.digest[i].food); st.digest.splice(i, 1); }
    }

    if (!night) {
      sim.step(dt);
      var ac = st.acc; ac.n++; ac.div += sim.div; ac.B += sim.B; ac.M += sim.M; ac.I += sim.I; ac.hunger += sim.hunger; ac.stuffed += sim.stuffed;
      st.histT -= dt;
      if (st.histT <= 0) { st.histT = 0.5; st.hist.push(sim.H); }
      milestones();
    }
    st.shownH += (sim.H - st.shownH) * Math.min(1, dt * 6);
    updateGut(dt, true);

    for (i = st.floats.length - 1; i >= 0; i--) { st.floats[i].t += dt; if (st.floats[i].t > 1.3) st.floats.splice(i, 1); }
    if (st.ate) { st.ate.t += dt; if (st.ate.t > 1.7) st.ate = null; }
    if (st.bubble) { st.bubble.t += dt; if (st.bubble.t > 1.7) st.bubble = null; }
    // dust at the runner's heels
    st.dustAcc += mdt;
    if (ch.ground && st.dustAcc > 0.2) { st.dustAcc = 0; st.dust.push({ x: CHAR_X - 7, y: 1.5, t: 0, r: rnd(2, 3.2) }); }
    for (i = st.dust.length - 1; i >= 0; i--) { var du = st.dust[i]; du.t += dt; du.x -= st.speed * mdt * 0.5; if (du.t > 0.45) st.dust.splice(i, 1); }
    if (st.banner) { st.banner.t += dt; if (st.banner.t > 1.6) st.banner = null; }

    if (st.mode === 'play' && st.t >= st.runLen) {
      st.mode = 'ending'; st.endT = 0; st.banner = { text: training ? 'Tutorial done' : '7 days done', t: 0 }; sfx.end();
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
        var want = Math.max(1, Math.round(sim.a[t.id] * L.per)), have = counts[t.id] || 0;
        if (have < want) { spawnAgent(t.id, true); st.cool[t.id] = 0.2; }
        else if (have > want) { killAgent(t.id); st.cool[t.id] = 0.28; }
      });
    }
    var reach = 150 * u; reach *= reach;
    var focus = st.lesson && st.lesson.steps[st.lesson.i].taxa, nfx = st.night && st.night.fx;
    for (i = st.agents.length - 1; i >= 0; i--) {
      ag = st.agents[i]; T = S.TAXON_BY_ID[ag.tax];
      if (ag.born < 1) ag.born = Math.min(1, ag.born + dt * 2.6);
      if (ag.pulse > 0) ag.pulse -= dt * 1.2;
      if (ag.fis > 0) ag.fis -= dt * 2.4;
      if (ag.kx || ag.ky) {
        ag.x += ag.kx * dt; ag.y += ag.ky * dt;
        var kd = Math.exp(-dt * 5); ag.kx *= kd; ag.ky *= kd;
      }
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
      // During a lesson, the group it is about drifts to the middle so you can watch it divide.
      if (focus && focus.indexOf(ag.tax) >= 0 && ag.tax !== 'akk') {
        // pull only from outside a loose central patch, so they gather without piling up
        var fdx = g.w / 2 - ag.x, fdy = (Math.max(z.lo, L.fullTop + 34 * u) + z.hi) / 2 - ag.y, fr = Math.min(g.w * 0.3, 95 * u), fh = Math.min((z.hi - z.lo) * 0.3, 55 * u);
        if (Math.abs(fdx) > fr) vx += (fdx - (fdx > 0 ? fr : -fr)) * 1.4;
        if (Math.abs(fdy) > fh) vy += (fdy - (fdy > 0 ? fh : -fh)) * 1.4;
      }
      if (nfx && nfx[ag.tax] != null && ag.tax !== 'akk' && !ag.dying) {
        var ndx = g.w * nfx[ag.tax] - ag.x, ndy = z.lo + (z.hi - z.lo) * 0.62 - ag.y, nr = g.w * 0.11, nh = (z.hi - z.lo) * 0.18;
        if (Math.abs(ndx) > nr) vx += (ndx - (ndx > 0 ? nr : -nr)) * 1.4;
        if (Math.abs(ndy) > nh) vy += (ndy - (ndy > 0 ? nh : -nh)) * 1.4;
      }
      var lo = z.lo, hi = z.hi;
      if (ag.tax === 'akk') { hi = L.yA(ag.x) - 8 * u; lo = Math.min(mucAt(ag.x) + 3 * u, hi - 8 * u); }
      else if (ag.tax === 'bacteroides' && sim.starve > 0.62 && ag.nib) { lo = mucAt(ag.x) - 5 * u; hi = lo + 10 * u; }
      else if (sim.M < 0.4 && ag.nib) { hi = L.yA(ag.x) - 10 * u; }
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
    for (i = st.buty.length - 1; i >= 0; i--) {
      var by = st.buty[i];
      by.y += 44 * u * dt; by.x += Math.sin(st.clock * 3 + by.ph) * 8 * u * dt;
      if (by.y >= L.yA(by.x) - 1) {
        // the nearest lining cell takes it up and burns it
        var bi = 0, bd = 1e12;
        for (j = 0; j < L.cells.length; j++) {
          var tc = L.cells[j], dd = (tc.mx - by.x) * (tc.mx - by.x) + (tc.my - by.y) * (tc.my - by.y);
          if (dd < bd) { bd = dd; bi = j; }
        }
        st.cellGlow[bi] = 1; st.buty.splice(i, 1);
      }
    }
    for (i = 0; i < L.cells.length; i++) if (st.cellGlow[i] > 0) st.cellGlow[i] -= dt * 1.6;

    // Oxygen leaves the blood vessel for the lining. Healthy cells use it up.
    // With little butyrate it passes through and rises into the gut.
    st.ox += (sim.ox - st.ox) * Math.min(1, dt * 2.5);
    st.o2Acc += dt * 2.6;
    while (st.o2Acc >= 1 && L.surf.length) {
      st.o2Acc -= 1;
      var oc = L.cells[L.surf[(Math.random() * L.surf.length) | 0]], vv = L.vessel, oa = -Math.PI * rnd(0.12, 0.88);
      st.o2.push({ x: vv.x + Math.cos(oa) * vv.rx, y: vv.y + Math.sin(oa) * vv.ry, tx: oc.cx, ty: oc.cy, leak: false, t: 0, vx: 0 });
    }
    for (i = st.o2.length - 1; i >= 0; i--) {
      var o = st.o2[i];
      if (!o.leak) {
        var ox = o.tx - o.x, oy = o.ty - o.y, od = Math.sqrt(ox * ox + oy * oy);
        if (od < 3 * u) {
          if (Math.random() < st.ox) { o.leak = true; o.t = 0; o.vx = rnd(-7, 7) * u; }
          else st.o2.splice(i, 1);
        } else { o.x += ox / od * 50 * u * dt; o.y += oy / od * 50 * u * dt; }
      } else {
        o.t += dt; o.y -= 30 * u * dt; o.x += (o.vx + Math.sin(st.clock * 3 + i) * 5 * u) * dt;
        if (o.t > 2.4) st.o2.splice(i, 1);
      }
    }
    for (i = st.gfl.length - 1; i >= 0; i--) { st.gfl[i].t += dt; if (st.gfl[i].t > 0.9) st.gfl.splice(i, 1); }
    for (i = st.ripples.length - 1; i >= 0; i--) { st.ripples[i].t += dt; if (st.ripples[i].t > 0.6) st.ripples.splice(i, 1); }
    for (i = st.fx.length - 1; i >= 0; i--) { st.fx[i].t += dt; if (st.fx[i].t > 0.3) st.fx.splice(i, 1); }
    updateMsgs(dt);
  }

  /* ---------------- drawing: world ---------------- */
  // A calm, warm sky. It shifts through the day but never shouts.
  var SKY = [
    [0.00, '#F9D8C2', '#FFF0E0'], [0.22, '#CFE4EA', '#FFF4E8'], [0.60, '#BFDDE8', '#FDF2E5'],
    [0.84, '#F4C3A6', '#FFE6CF'], [0.95, '#CFA0B4', '#F8CCB6'], [1.00, '#F9D8C2', '#FFF0E0']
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

  // A mountain ridge with real peaks, like the San Gabriels behind Pasadena.
  function ridge(off, base, amp, f1, f2, col) {
    var VW = L.vw;
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (var x = 0; x <= VW + 5; x += 5) {
      var X = x + off;
      ctx.lineTo(x, -GROUND - base - amp * (0.62 * Math.abs(Math.sin(X * f1)) + 0.26 * Math.sin(X * f2 + 1.7) + 0.12 * Math.sin(X * f2 * 2.7)));
    }
    ctx.lineTo(VW + 5, 0); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }

  // The world is paper cut-outs in a few muted tones, so the things you act on
  // (the runner and the food tokens, with their ink outlines) stand clear of it.
  function drawWorld() {
    var w = L.world, s = L.s, VW = L.vw, VH = L.vh, ch = st.ch, i, G = -GROUND;
    var playing = st.mode === 'play' || st.mode === 'ending';
    var p = playing ? (st.t % DAY_LEN) / DAY_LEN : 0.3;
    if (st.mode === 'end') p = 0.86;
    var sky = skyAt(p), sb = sky[1];
    ctx.save();
    ctx.beginPath(); ctx.rect(w.x, w.y, w.w, w.h); ctx.clip();
    var gr = ctx.createLinearGradient(0, w.y, 0, w.y + w.h - GROUND * s);
    gr.addColorStop(0, sky[0]); gr.addColorStop(1, sb);
    ctx.fillStyle = gr; ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.translate(w.x, w.y + w.h); ctx.scale(s, s);

    // sun: large, soft, low in contrast
    var sunX = VW * (0.16 + 0.7 * p), sunY = G - 36 - Math.sin(Math.PI * clamp(p / 0.94, 0, 1)) * (VH - GROUND - 100);
    ctx.fillStyle = 'rgba(255,250,236,0.42)'; ctx.beginPath(); ctx.arc(sunX, sunY, 31, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFF9E8'; ctx.beginPath(); ctx.arc(sunX, sunY, 17, 0, TAU); ctx.fill();
    for (i = 0; i < 3; i++) {
      var span = VW + 220, cx = ((i * 171 + 60 - st.dist * (0.03 + i * 0.01)) % span + span) % span - 110;
      A.cloudBand(ctx, cx, G - VH * 0.55 - i * 27, 72 + i * 18, 'rgba(255,255,255,0.6)');
    }
    ridge(st.dist * 0.045, 84, 36, 0.0085, 0.021, A.mixHex('#CDB2C3', sb, 0.52));
    ridge(st.dist * 0.1 + 240, 54, 26, 0.0115, 0.031, A.mixHex('#B892AA', sb, 0.3));

    // a campus skyline: round hall, arcades, a tower, oaks, thin palms
    var col = A.mixHex('#9C8197', sb, 0.16), lite = A.mixHex(col, sb, 0.66);
    var off = st.dist * 0.28, pitch = 178, i0 = Math.floor(off / pitch) - 1, i1 = Math.floor((off + VW) / pitch) + 1;
    ctx.save(); ctx.translate(0, G);
    for (i = i0; i <= i1; i++) {
      var r = hash(i * 7 + 3), bx = i * pitch + 60 - off;
      if (r < 0.17) A.hall(ctx, bx + 30, col, lite);
      else if (r < 0.4) A.arcade(ctx, bx - 10, col, lite, 5 + ((hash(i + 1) * 4) | 0));
      else if (r < 0.54) { A.tower(ctx, bx + 8, col, lite); A.oak(ctx, bx + 60, 1.1, col); }
      else if (r < 0.8) { A.oak(ctx, bx, 1.25, col); A.oak(ctx, bx + 40, 0.9, col); if (hash(i + 2) > 0.5) A.oak(ctx, bx + 86, 1.1, col); }
      else { A.slimPalm(ctx, bx + 10, 78, 2, col); A.slimPalm(ctx, bx + 44, 60, -2, col); }
    }
    ctx.fillStyle = col; ctx.fillRect(0, -3.2, VW, 3.2);
    // nearer: hedges and the odd tall palm, in sage
    var near = A.mixHex('#6FA08D', sb, 0.14), hedge = A.mixHex('#92BFAA', sb, 0.12);
    off = st.dist * 0.6; pitch = 146; i0 = Math.floor(off / pitch) - 1; i1 = Math.floor((off + VW) / pitch) + 1;
    for (i = i0; i <= i1; i++) {
      var hx = i * pitch + hash(i + 5) * 70 - off;
      if (hash(i * 5 + 2) > 0.6) A.slimPalm(ctx, hx + 34, 92 + hash(i) * 26, calm ? 2 : Math.sin(st.clock * 0.9 + i) * 2.4, near);
      if (hash(i * 3 + 1) > 0.42) {
        ctx.fillStyle = hedge; ctx.beginPath();
        ctx.arc(hx - 13, 0, 8, Math.PI, 0); ctx.arc(hx, 0, 13, Math.PI, 0); ctx.arc(hx + 15, 0, 9, Math.PI, 0); ctx.fill();
      }
    }
    ctx.restore();

    // the path
    ctx.fillStyle = '#F1DEC2'; ctx.fillRect(0, G, VW, GROUND);
    ctx.fillStyle = '#8FBDA8'; ctx.fillRect(0, G - 2.4, VW, 3);
    ctx.fillStyle = '#E2C9A0'; ctx.fillRect(0, G + 0.6, VW, 2.2);
    ctx.fillStyle = '#E8D3AF';
    var lane = 52, l0 = Math.floor(st.dist / lane) - 1, l1 = Math.floor((st.dist + VW) / lane) + 1;
    for (i = l0; i <= l1; i++) {
      A.rr(ctx, i * lane - st.dist, G + 16, 20, 2.6, 1.3); ctx.fill();
      A.rr(ctx, i * lane + 26 - st.dist, G + 29, 14, 2.2, 1.1); ctx.fill();
    }
    // speed lines once the pace picks up
    var rush = clamp((st.speed * st.ts * st.ns - 160) / 60, 0, 1);
    if (rush > 0 && !calm) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * rush) + ')'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      for (i = 0; i < 6; i++) {
        var lx = VW - ((st.dist * 2.2 + i * 97) % (VW + 80)), ly = G - 26 - hash(i + 9) * (VH - GROUND - 90);
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 16 + 22 * rush, ly); ctx.stroke();
      }
    }
    // dust
    for (i = 0; i < st.dust.length; i++) {
      var du = st.dust[i], dk = du.t / 0.45;
      ctx.fillStyle = 'rgba(214,190,150,' + (0.55 * (1 - dk)) + ')';
      ctx.beginPath(); ctx.arc(du.x, G - du.y - dk * 5, du.r * (0.7 + dk * 0.9), 0, TAU); ctx.fill();
    }

    // Food tokens: a white disc with an ink edge, and a badge for the microbe it feeds.
    for (i = 0; i < st.foods.length; i++) {
      var f = st.foods[i], fx = CHAR_X + f.x - st.dist, fy = G - f.y + (calm ? 0 : Math.sin(st.clock * 3 + f.ph) * 1.6);
      var fd = S.FOOD_BY_ID[f.id], bt = fd.feeds ? S.TAXON_BY_ID[fd.feeds] : null, gl = st.goal;
      // Your gut asks for a food when its group is hungry, or when today's goal names it.
      var want = (!!bt && bt.id !== 'bilophila' && st.sim.a[bt.id] < FED) || (!!gl && !gl.done && gl.type === 'feed' && fd.feeds === gl.group);
      ctx.fillStyle = 'rgba(58,24,38,0.13)';
      ctx.beginPath(); ctx.ellipse(fx, G + 5, 11 - f.y * 0.04, 2.8, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(fx, fy);
      if (want) {
        // a turning gold ring: the one clear signal for "take this"
        if (!calm) { var pk = 1 + 0.045 * Math.sin(st.clock * 7 + f.ph); ctx.scale(pk, pk); }
        ctx.save(); ctx.rotate(calm ? 0 : st.clock * 1.5 + f.ph);
        ctx.setLineDash([7.5, 5.3]); ctx.strokeStyle = '#F2A900'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(0, 0, 24.5, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(58,24,38,0.18)'; ctx.beginPath(); ctx.arc(0, 2.4, 19.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFDF8'; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
      ctx.strokeStyle = A.OUT; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.drawImage(spr.food[f.id], -20.5, -20.5, 41, 41);
      ctx.beginPath(); ctx.arc(14.5, 14.5, 10, 0, TAU);
      ctx.fillStyle = bt ? A.mixHex(bt.color, '#FFFFFF', 0.7) : '#EEE6EA'; ctx.fill();
      ctx.strokeStyle = A.OUT; ctx.lineWidth = 1.6; ctx.stroke();
      if (bt) ctx.drawImage(spr.mic[bt.id][1], 3, 3, 23, 23);
      else {
        ctx.strokeStyle = '#8E7F88'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(11, 11); ctx.lineTo(18, 18); ctx.moveTo(18, 11); ctx.lineTo(11, 18); ctx.stroke();
      }
      ctx.restore();
    }
    // a quick burst where a food was eaten
    ctx.lineCap = 'round';
    for (i = 0; i < st.fx.length; i++) {
      var fxo = st.fx[i], fk = fxo.t / 0.3, fe = 1 - (1 - fk) * (1 - fk), fyy = G - fxo.y;
      ctx.strokeStyle = fxo.col; ctx.lineWidth = 3 * (1 - fk) + 0.6;
      for (var ray = 0; ray < 8; ray++) {
        var an = ray * TAU / 8 + 0.3, r1 = 13 + 20 * fe, r2 = r1 + 8 * (1 - fk);
        ctx.beginPath(); ctx.moveTo(fxo.x + Math.cos(an) * r1, fyy + Math.sin(an) * r1); ctx.lineTo(fxo.x + Math.cos(an) * r2, fyy + Math.sin(an) * r2); ctx.stroke();
      }
    }
    // runner
    var cy = G - ch.y;
    ctx.fillStyle = 'rgba(58,24,38,0.16)';
    ctx.beginPath(); ctx.ellipse(CHAR_X, G + 4, Math.max(5, 15 - ch.y * 0.07), 3.4, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(CHAR_X, cy);
    if (ch.squash > 0 && !calm) ctx.scale(1 + ch.squash * 0.1, 1 - ch.squash * 0.12);
    var nk = nightK();
    A.runner(ctx, { phase: ch.phase, air: !ch.ground, vy: ch.vy, health: st.shownH / 100, blink: ch.blink > 0 || nk > 0.6, t: st.clock, rest: playing ? 1 - st.ns : 0 });
    ctx.restore();
    if (st.bubble) drawBubble(G, ch);
    // eaten food flies to the mouth
    for (i = 0; i < st.pops.length; i++) {
      var pp = st.pops[i], k = pp.t / 0.24;
      var ex = pp.x + (CHAR_X + 9 - pp.x) * k, ey = G - (pp.y + (ch.y + 55 - pp.y) * k);
      ctx.globalAlpha = 1 - k * 0.5;
      ctx.drawImage(spr.food[pp.id], ex - 22 * (1 - k * 0.7), ey - 22 * (1 - k * 0.7), 44 * (1 - k * 0.7), 44 * (1 - k * 0.7));
      ctx.globalAlpha = 1;
    }
    // words by the runner: what was eaten, "Full", "Goal done"
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (i = 0; i < st.floats.length; i++) {
      var fl = st.floats[i], flk = fl.t / 1.3, fly = G - fl.y - 20 * (1 - (1 - flk) * (1 - flk));
      ctx.globalAlpha = clamp(fl.t / 0.12, 0, 1) * clamp((1.3 - fl.t) / 0.3, 0, 1);
      ctx.font = fontD(900, 12.5); ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(58,24,38,0.9)';
      ctx.strokeText(fl.text, fl.x, fly); ctx.fillStyle = fl.col; ctx.fillText(fl.text, fl.x, fly);
      if (fl.star) star5(fl.x - ctx.measureText(fl.text).width / 2 - 9, fly, 6, fl.col);
      if (fl.sub) {
        ctx.font = font(800, 10.5); ctx.lineWidth = 3;
        ctx.strokeText(fl.sub, fl.x, fly + 12); ctx.fillStyle = '#FFE9B8'; ctx.fillText(fl.sub, fl.x, fly + 12);
      }
      ctx.globalAlpha = 1;
    }
    if (nk > 0) drawNightSky(nk, G, cy);
    ctx.restore();

    L.lens = { x: w.x + (CHAR_X + 2.5) * s, y: w.y + w.h + (cy - 33) * s };
  }


  // The microbe a food just fed floats up out of the runner's gut window.
  function drawBubble(G, ch) {
    var b = st.bubble, t = b.t, life = 1.7, u = L.u, i;
    var al = clamp(t / 0.12, 0, 1) * clamp((life - t) / 0.35, 0, 1), pk = calm ? 1 : Math.max(0.2, easeOutBack(clamp(t / 0.3, 0, 1)));
    var mx = CHAR_X + 1.5, my = G - ch.y - 32, drift = calm ? 0 : t;
    // stay under the score panel when she jumps high
    var top = -L.vh + 92 * u / L.s + 18;
    var bx = CHAR_X - 31 - drift * 5, by = Math.max(G - ch.y - 76 - drift * 7, top);
    var col = b.junk ? '#FF7A6B' : '#3DDC97', r = 16.5 * pk;
    ctx.save(); ctx.globalAlpha = al;
    for (i = 1; i <= 2; i++) {
      var k = i / 3, dr = (1.6 + i * 1.3) * pk;
      ctx.beginPath(); ctx.arc(mx + (bx - mx) * k, my + (by - my) * k, dr, 0, TAU);
      ctx.fillStyle = '#FFFDF8'; ctx.fill(); ctx.strokeStyle = A.OUT; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fillStyle = '#FFFDF8'; ctx.fill();
    ctx.strokeStyle = A.OUT; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(bx, by, Math.max(0.5, r - 2.6), 0, TAU); ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.stroke();
    if (b.mic) {
      ctx.drawImage(spr.mic[b.mic][2], bx - 15 * pk, by - 15 * pk, 30 * pk, 30 * pk);
      // an arrow: this group goes up
      var ax = bx + r * 0.78, ay = by - r * 0.72;
      ctx.beginPath(); ctx.arc(ax, ay, 6.2, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = A.OUT; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax, ay - 3.4); ctx.lineTo(ax - 3.2, ay + 1.6); ctx.lineTo(ax + 3.2, ay + 1.6); ctx.closePath();
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
    } else {
      // nothing in the gut uses this food
      ctx.globalAlpha = al * 0.55;
      ctx.drawImage(spr.food[b.food], bx - 12 * pk, by - 12 * pk, 24 * pk, 24 * pk);
      ctx.globalAlpha = al;
      ctx.strokeStyle = '#8E7F88'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - 6, by - 6); ctx.lineTo(bx + 6, by + 6); ctx.moveTo(bx + 6, by - 6); ctx.lineTo(bx - 6, by + 6); ctx.stroke();
    }
    ctx.restore();
  }
  // A crescent moon. The bite is cut out, so it sits on any background.
  function moon(x, y, r) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x - r * 2, y - r * 2, r * 4, r * 4); ctx.arc(x + r * 0.48, y - r * 0.28, r * 0.84, 0, TAU); ctx.clip('evenodd');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = '#FFE9A8'; ctx.fill();
    ctx.restore();
  }
  // Night over the runner's world: the sky dims, stars come out, she sleeps standing up.
  function drawNightSky(nk, G, cy) {
    var VW = L.vw, VH = L.vh, i;
    ctx.save();
    ctx.fillStyle = 'rgba(16,14,46,' + (0.66 * nk) + ')'; ctx.fillRect(0, -VH, VW, VH);
    ctx.fillStyle = '#FFF6E0';
    for (i = 0; i < 18; i++) {
      var sx = hash(i * 3 + 1) * VW, sy = -VH + 10 + hash(i * 7 + 2) * (VH - GROUND - 96);
      ctx.globalAlpha = nk * (calm ? 0.75 : 0.5 + 0.4 * Math.sin(st.clock * 2.2 + i * 1.7));
      ctx.beginPath(); ctx.arc(sx, sy, 0.8 + hash(i + 9) * 1.1, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = nk;
    if (L.land) moon(VW * 0.82, -VH + 128, 11); else moon(VW * 0.56, -VH + 50, 11);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (i = 0; i < 3; i++) {
      var zt = calm ? i / 3 : (st.clock * 0.6 + i / 3) % 1;
      ctx.globalAlpha = nk * Math.sin(Math.PI * zt);
      ctx.font = fontD(900, 11 + i * 2.5); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(16,14,46,0.9)';
      var zx = CHAR_X + 12 + zt * 14, zy = cy - 54 - zt * 26;
      ctx.strokeText('z', zx, zy); ctx.fillStyle = '#FFF6E0'; ctx.fillText('z', zx, zy);
    }
    ctx.restore();
  }

  /* ---------------- drawing: HUD ---------------- */
  function pill(x, y, w, h, fill, stroke) {
    A.rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  // Every HUD element sits on this one surface: dark ink, a hairline edge.
  function panel(x, y, w, h, r, edge) {
    A.rr(ctx, x, y, w, h, r); ctx.fillStyle = 'rgba(46,19,33,0.82)'; ctx.fill();
    ctx.strokeStyle = edge || 'rgba(255,255,255,0.18)'; ctx.lineWidth = edge ? 1.8 : 1; ctx.stroke();
  }
  function healthColor(h) {
    return h > 60 ? A.mixHex('#F6C445', '#3DDC97', (h - 60) / 40) : A.mixHex('#FF5A5A', '#F6C445', h / 60);
  }

  function drawHud() {
    var w = L.world, u = L.u, pad = 10 * u, sim = st.sim, i;
    if (st.mode !== 'play' && st.mode !== 'ending') return;
    var track = 'rgba(255,255,255,0.17)';

    // Top left: the two things you manage. Gut score above, stomach below.
    var px = w.x + pad, py = w.y + pad, pw = Math.min(w.w * 0.42, 168 * u), ph = 50 * u, h = st.shownH;
    var sv = st.stomach, isFull = sv >= STOMACH.full, isStuffed = sv > 100, isHungry = sv < STOMACH.hungry, alarm = isStuffed || isHungry;
    panel(px, py, pw, ph, 13 * u, alarm ? 'rgba(255,110,110,' + (calm ? 0.9 : 0.55 + 0.4 * Math.sin(st.clock * 9)) + ')' : null);
    var bx = px + 30 * u, bh = 9 * u, r1 = py + 15.5 * u, r2 = py + 35 * u, hw = pw - 30 * u - 44 * u, sw = pw - 30 * u - 11 * u;
    var beat = calm ? 1 : 1 + 0.09 * Math.sin(st.clock * (5 + (100 - h) * 0.06));
    // a small microbe marks the gut score. It is a game score, not a health reading.
    ctx.save(); ctx.translate(px + 16 * u, r1 + 0.4 * u); ctx.scale(beat, beat);
    A.rr(ctx, -7 * u, -4.4 * u, 14 * u, 8.8 * u, 4.4 * u); ctx.fillStyle = '#FF8FA3'; ctx.fill();
    ctx.fillStyle = '#2E1321'; ctx.beginPath(); ctx.arc(-2.4 * u, -0.2 * u, 1.1 * u, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(2.4 * u, -0.2 * u, 1.1 * u, 0, TAU); ctx.fill();
    ctx.restore();
    A.rr(ctx, bx, r1 - bh / 2, hw, bh, bh / 2); ctx.fillStyle = track; ctx.fill();
    A.rr(ctx, bx, r1 - bh / 2, Math.max(bh, hw * clamp(h / 100, 0, 1)), bh, bh / 2); ctx.fillStyle = healthColor(h); ctx.fill();
    ctx.font = fontD(800, 15.5 * u); ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = '#FFFFFF';
    ctx.fillText(Math.round(h), px + pw - 10 * u, r1 + 1);
    var d = sim.Ht - sim.H;
    if (Math.abs(d) > 4) {
      var ax = bx + hw + 8 * u, up = d > 0 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(ax, r1 + up * 4 * u); ctx.lineTo(ax - 3.8 * u, r1 - up * 2.6 * u); ctx.lineTo(ax + 3.8 * u, r1 - up * 2.6 * u); ctx.closePath();
      ctx.fillStyle = d > 0 ? '#5BF0A5' : '#FF7A6B'; ctx.fill();
    }
    L.healthRect = { x: px - 3, y: py - 3, w: pw + 6, h: 28 * u };

    // stomach: safe in the middle, red at both ends
    A.stomach(ctx, px + 16 * u, r2 + 0.4 * u, 1.04 * u, '#FFFFFF');
    var hx0 = sw * STOMACH.hungry / STOMACH.max, fx0 = sw * STOMACH.full / STOMACH.max;
    ctx.save();
    A.rr(ctx, bx, r2 - bh / 2, sw, bh, bh / 2); ctx.clip();
    ctx.fillStyle = track; ctx.fillRect(bx, r2 - bh / 2, sw, bh);
    ctx.fillStyle = 'rgba(255,96,96,0.45)'; ctx.fillRect(bx, r2 - bh / 2, hx0, bh); ctx.fillRect(bx + fx0, r2 - bh / 2, sw - fx0, bh);
    ctx.fillStyle = alarm ? '#FF5A5A' : isFull ? '#FFB02E' : '#7CC8F2';
    ctx.fillRect(bx, r2 - bh / 2, Math.max(sw * clamp(sv / STOMACH.max, 0, 1), 3 * u), bh);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(bx + hx0 - 0.75, r2 - bh / 2 - 1.5 * u, 1.5, bh + 3 * u); ctx.fillRect(bx + fx0 - 0.75, r2 - bh / 2 - 1.5 * u, 1.5, bh + 3 * u);
    L.stomachRect = { x: px - 3, y: py + 24 * u, w: pw + 6, h: 29 * u };
    // For the first few seconds the bars carry their names. Then the names step aside.
    var na = clamp((8 - st.t) / 1.5, 0, 1);
    if (na > 0 || isFull || isHungry) {
      ctx.textAlign = 'left'; ctx.font = font(800, 10.5 * u); ctx.lineJoin = 'round'; ctx.lineWidth = 2.6 * u; ctx.strokeStyle = 'rgba(46,19,33,0.85)';
      if (na > 0) { ctx.globalAlpha = na; ctx.strokeText('Gut score', bx + 5 * u, r1 + 0.5); ctx.fillStyle = '#FFFFFF'; ctx.fillText('Gut score', bx + 5 * u, r1 + 0.5); }
      var word = isStuffed ? 'Stuffed' : isFull ? 'Full' : isHungry ? 'Hungry' : 'Stomach';
      ctx.globalAlpha = isFull || isHungry ? 1 : na;
      ctx.strokeText(word, bx + hx0 + 5 * u, r2 + 0.5); ctx.fillStyle = '#FFFFFF'; ctx.fillText(word, bx + hx0 + 5 * u, r2 + 0.5);
      ctx.globalAlpha = 1;
    }

    // What you just ate, in a fixed spot under the panel.
    var dayK = clamp(1 - 2 * nightK(), 0, 1); // the day's widgets are gone before the night card arrives
    if (st.ate && !st.lesson && dayK > 0.01) {
      var at = st.ate.t, aa = clamp(at / 0.14, 0, 1) * clamp((1.7 - at) / 0.3, 0, 1), afood = st.ate.food, junk = afood.kind === 'junk';
      ctx.font = fontD(800, 12.5 * u); var w1 = ctx.measureText(afood.name).width;
      ctx.font = font(700, 11.5 * u); var w2 = ctx.measureText(afood.key).width;
      var aw = Math.min(26 * u + w1 + 6 * u + w2 + 11 * u, w.w - pad * 2), ay = py + ph + 5 * u + (calm ? 0 : (1 - clamp(at / 0.14, 0, 1)) * -6);
      ctx.save(); ctx.globalAlpha = aa * dayK;
      panel(px, ay, aw, 23 * u, 11.5 * u, junk ? 'rgba(255,138,122,0.85)' : 'rgba(91,240,165,0.8)');
      ctx.drawImage(spr.food[afood.id], px + 3 * u, ay + 1.5 * u, 20 * u, 20 * u);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF'; ctx.font = fontD(800, 12.5 * u); ctx.fillText(afood.name, px + 25 * u, ay + 12 * u);
      ctx.fillStyle = junk ? '#FFB3A8' : '#A6F5CB'; ctx.font = font(700, 11.5 * u); ctx.fillText(afood.key, px + 25 * u + w1 + 6 * u, ay + 12 * u);
      ctx.restore();
    }

    // Top right: the week. Seven pips, one per day.
    var sr = 15 * u, sx = w.x + w.w - pad - sr, dw = 84 * u, dh = 30 * u, dx = sx - sr - 7 * u - 37 * u - dw; // left of the Pause and Sound buttons
    panel(dx, py, dw, dh, 12 * u);
    ctx.font = fontD(800, 12.5 * u); ctx.textAlign = 'center'; ctx.fillStyle = '#FFFFFF';
    ctx.fillText(st.night ? 'Night ' + st.night.n : 'Day ' + st.day + ' of ' + st.days, dx + dw / 2, py + 10.5 * u);
    var pg = 2.4 * u, pwid = (dw - 20 * u - pg * (st.days - 1)) / st.days, prog = clamp((st.t % DAY_LEN) / DAY_LEN, 0, 1);
    for (i = 0; i < st.days; i++) {
      var pxx = dx + 10 * u + i * (pwid + pg), pyy = py + 20.5 * u;
      A.rr(ctx, pxx, pyy, pwid, 4.4 * u, 2.2 * u); ctx.fillStyle = track; ctx.fill();
      var fillw = i < st.day - 1 ? pwid : i === st.day - 1 ? Math.max(2.5, pwid * prog) : 0;
      if (fillw > 0) { A.rr(ctx, pxx, pyy, fillw, 4.4 * u, 2.2 * u); ctx.fillStyle = '#FFD86B'; ctx.fill(); }
    }

    // day banner
    if (st.banner) {
      var bt = st.banner.t, ba = clamp(bt / 0.2, 0, 1) * clamp((1.6 - bt) / 0.4, 0, 1);
      ctx.save(); ctx.globalAlpha = ba; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.font = fontD(900, 34 * u); ctx.lineWidth = 6.5 * u; ctx.strokeStyle = 'rgba(46,19,33,0.85)';
      var bnx = w.x + w.w / 2, bny = w.y + w.h * 0.42 - (calm ? 0 : (1 - easeOutBack(bt / 0.3)) * 14);
      ctx.strokeText(st.banner.text, bnx, bny); ctx.fillStyle = '#FFF6E0'; ctx.fillText(st.banner.text, bnx, bny);
      ctx.restore();
    }
    // tutorial hint, or today's goal: both live on the path, clear of the action
    var nf = null, hints = HINTS_T;
    for (i = 0; i < st.foods.length; i++) if (CHAR_X + st.foods[i].x - st.dist > CHAR_X - 14) { nf = st.foods[i]; break; }
    var hint = !training ? null : nf && nf.g < hints.length ? hints[nf.g] : (!st.jumped && st.t < 2.5 ? hints[0] : null);
    L.goalRect = null;
    if (dayK <= 0.01) return;
    ctx.save(); ctx.globalAlpha = dayK;
    if (hint && st.mode === 'play' && !st.lesson) {
      fitFont(hint, w.w - 60 * u, 800, 14 * u, 11 * u); ctx.textAlign = 'center';
      var hw2 = ctx.measureText(hint).width + 26 * u, hx = w.x + w.w / 2 + 12 * u, hy = w.y + w.h - (GROUND * L.s) / 2;
      hx = clamp(hx, w.x + hw2 / 2 + 6, w.x + w.w - hw2 / 2 - 6);
      panel(hx - hw2 / 2, hy - 14 * u, hw2, 28 * u, 14 * u, '#FFD86B');
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(hint, hx, hy + 1);
      L.goalRect = null;
    } else drawGoal();
    ctx.restore();
  }

  function star5(x, y, r, col) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
      ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }

  // Today's goal sits on the path, out of the way of the food.
  // Today's goal sits on the path, out of the way of the food.
  // Today's goal sits on the path, out of the way of the food. It names the
  // action, shows the foods that count, and gives the count as numbers.
  function drawGoal() {
    var gl = st.goal, w = L.world, u = L.u, i;
    L.goalRect = null;
    if (!gl || st.mode !== 'play') return;
    var text = goalText(gl), h = 30 * u, cy = w.y + w.h - (GROUND * L.s) / 2;
    var icons = gl.type === 'feed' && !gl.done ? PLANTS.filter(function (f) { return f.feeds === gl.group; }) : [];
    var count = gl.done ? '' : gl.got + '/' + gl.need, ic = 24 * u;
    ctx.font = font(800, 13 * u); var tw = ctx.measureText(text).width;
    ctx.font = fontD(800, 14 * u); var cwd = count ? ctx.measureText(count).width + 12 * u : 0;
    var starW = 36 * u, cwid = starW + tw + (icons.length ? icons.length * (ic + 2 * u) + 5 * u : 0) + cwd + 12 * u;
    var cx = clamp(w.x + w.w / 2 + 26 * u, w.x + cwid / 2 + 6, w.x + w.w - cwid / 2 - 6), x = cx - cwid / 2, y = cy - h / 2;
    var pulse = calm ? 0 : Math.max(0, gl.pulse || 0);
    ctx.save();
    if (pulse > 0) { ctx.translate(cx, cy); ctx.scale(1 + pulse * 0.09, 1 + pulse * 0.09); ctx.translate(-cx, -cy); }
    panel(x, y, cwid, h, h / 2, gl.done ? '#FFD86B' : null);
    star5(x + 14 * u, cy, 7.5 * u, '#FFD86B');
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#FFD86B'; ctx.font = fontD(800, 13.5 * u);
    ctx.fillText(st.stars, x + 23.5 * u, cy + 1);
    var tx = x + starW;
    ctx.fillStyle = '#FFFFFF'; ctx.font = font(800, 13 * u); ctx.fillText(text, tx, cy + 0.5);
    tx += tw + 5 * u;
    for (i = 0; i < icons.length; i++) {
      ctx.beginPath(); ctx.arc(tx + ic / 2, cy, ic / 2, 0, TAU); ctx.fillStyle = '#FFFDF8'; ctx.fill();
      ctx.drawImage(spr.food[icons[i].id], tx, cy - ic / 2, ic, ic);
      tx += ic + 2 * u;
    }
    if (count) {
      ctx.font = fontD(800, 14 * u); ctx.textAlign = 'right'; ctx.fillStyle = gl.got > 0 ? '#5BF0A5' : 'rgba(255,255,255,0.85)';
      ctx.fillText(count, x + cwid - 11 * u, cy + 1);
    }
    ctx.restore();
    L.goalRect = { x: x - 6, y: y - 6, w: cwid + 12, h: h + 12 };
  }

  // Sound and tutorial switches. Drawn last so they stay bright during a lesson.

  /* ---------------- drawing: gut ---------------- */
  function fitFont(text, maxW, weight, px, minPx, disp) {
    var f = disp ? fontD : font;
    ctx.font = f(weight, px);
    while (px > minPx && ctx.measureText(text).width > maxW) { px -= 0.5; ctx.font = f(weight, px); }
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
    var g = L.gut, u = L.u, sim = st.sim, i, x, E0 = L.epiTop, ox = st.ox;
    var mucTop = L.surfMin - L.mucMax * sim.M;
    var rad = L.land ? 0 : 20 * u;
    var lumLow = A.mixHex('#F8DFDD', '#EBA5A9', ox);
    var V = GV = gutView(), P = V.P, nk = V.k;
    ctx.save();
    if (rad && !nk) { ctx.fillStyle = '#E7CD98'; ctx.fillRect(g.x, g.y, g.w, rad); }
    ctx.beginPath();
    ctx.moveTo(P.x, P.y + P.h); ctx.lineTo(P.x, P.y + rad); ctx.quadraticCurveTo(P.x, P.y, P.x + rad, P.y);
    ctx.lineTo(P.x + P.w - rad, P.y); ctx.quadraticCurveTo(P.x + P.w, P.y, P.x + P.w, P.y + rad);
    ctx.lineTo(P.x + P.w, P.y + P.h); ctx.closePath();
    ctx.clip();
    gutT();

    // Lumen: pale and oxygen-poor when the gut is healthy.
    var lg = ctx.createLinearGradient(0, L.lumTop - 20 * u, 0, E0);
    lg.addColorStop(0, '#FEF7F4'); lg.addColorStop(1, lumLow);
    ctx.fillStyle = lg; ctx.fillRect(0, 0, g.w, g.h);
    if (ox > 0.04) {
      // oxygen leaking up from the lining
      var og = ctx.createLinearGradient(0, E0 - 130 * u, 0, E0);
      og.addColorStop(0, 'rgba(206,60,74,0)'); og.addColorStop(1, 'rgba(206,60,74,' + (0.5 * ox) + ')');
      ctx.fillStyle = og; ctx.fillRect(0, E0 - 130 * u, g.w, g.h - E0 + 130 * u);
    }
    // soft shapes beyond the focal plane
    for (i = 0; i < 6; i++) {
      var br = (40 + hash(i + 5) * 44) * u, span = g.w + br * 2;
      var bx = (hash(i + 3) * span + st.clock * (2 + hash(i) * 4) * u) % span - br;
      var bokY = L.lumTop + hash(i + 11) * (E0 - L.lumTop - 30 * u);
      ctx.globalAlpha = 0.09;
      ctx.drawImage(spr.bokeh[TAXA[(i * 3) % TAXA.length].id], bx - br, bokY - br, br * 2, br * 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(122,40,52,0.10)';
    for (i = 0; i < 22; i++) {
      var sx = (hash(i) * g.w + st.clock * (3 + hash(i + 40) * 5)) % g.w;
      var sy = L.lumTop + hash(i + 20) * (E0 - L.lumTop) + Math.sin(st.clock * 0.6 + i) * 5;
      ctx.beginPath(); ctx.arc(sx, sy, (0.6 + hash(i + 60) * 1.4) * u, 0, TAU); ctx.fill();
    }

    // Gut wall: deep red, oxygen-rich tissue under one smooth curve.
    var tg = ctx.createLinearGradient(0, E0, 0, g.h);
    tg.addColorStop(0, '#AB4553'); tg.addColorStop(1, '#6A1A27');
    ctx.beginPath(); ctx.moveTo(L.wall[0].x, g.h + 4);
    for (i = 0; i < L.wall.length; i += 2) ctx.lineTo(L.wall[i].x, L.wall[i].y + 2 * u);
    ctx.lineTo(L.wall[L.wall.length - 1].x, g.h + 4); ctx.closePath();
    ctx.fillStyle = tg; ctx.fill();
    drawVessel();
    // oxygen on its way to the lining
    for (i = 0; i < st.o2.length; i++) {
      var o = st.o2[i];
      if (o.leak) continue;
      ctx.beginPath(); ctx.arc(o.x, o.y, 2.3 * u, 0, TAU); ctx.fillStyle = '#FFE7E3'; ctx.fill();
      ctx.strokeStyle = 'rgba(70,14,24,0.7)'; ctx.lineWidth = 0.8; ctx.stroke();
    }

    // food bits, with a dark edge so pale ones show
    for (i = 0; i < st.bits.length; i++) {
      var b = st.bits[i];
      ctx.save(); ctx.globalAlpha = clamp(b.life / 0.8, 0, 1);
      ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      A.bit(ctx, b.k, '#5A1F2C', b.s * u * 1.5);
      A.bit(ctx, b.k, NUT[b.k].color, b.s * u * 1.15);
      ctx.restore();
    }
    for (i = 0; i < st.ripples.length; i++) {
      var rp = st.ripples[i], rk = rp.t / 0.6, re = 1 - (1 - rk) * (1 - rk);
      ctx.beginPath(); ctx.arc(rp.x, rp.y, (10 + 64 * re) * u, 0, TAU);
      ctx.strokeStyle = 'rgba(122,40,52,' + (0.45 * (1 - rk)) + ')'; ctx.lineWidth = 2.5 * u * (1 - rk) + 0.5; ctx.stroke();
    }
    // butyrate on its way down to the lining
    for (i = 0; i < st.buty.length; i++) {
      var by = st.buty[i];
      ctx.beginPath(); ctx.arc(by.x, by.y, 2.6 * u, 0, TAU); ctx.fillStyle = '#F6B81C'; ctx.fill();
      ctx.strokeStyle = '#8A5200'; ctx.lineWidth = 1; ctx.stroke();
    }
    drawAgents(false);
    gutT();

    // Mucus: a gel that keeps microbes off the lining. It rests on the surface and fills the crypts.
    var rag = sim.starve * 3.2 * u;
    function mucY(mx) {
      return Math.min(L.yA(mx) - 1, mucAt(mx) + Math.sin(mx * 0.045 + st.clock * 1.1) * 2 * u + Math.sin(mx * 0.33 + st.clock * 2.3) * rag);
    }
    ctx.beginPath(); ctx.moveTo(0, mucY(0));
    for (x = 6; x <= g.w + 6; x += 6) ctx.lineTo(x, mucY(x));
    for (x = g.w + 6; x >= -6; x -= 6) ctx.lineTo(x, L.yA(x) + 2 * u);
    ctx.closePath();
    ctx.fillStyle = 'rgba(120,190,208,0.46)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, mucY(0));
    for (x = 6; x <= g.w + 6; x += 6) ctx.lineTo(x, mucY(x));
    ctx.strokeStyle = 'rgba(52,128,150,0.85)'; ctx.lineWidth = 1.5 * u; ctx.stroke();
    drawAgents(true);
    gutT();

    drawCells();
    // oxygen that got through
    for (i = 0; i < st.o2.length; i++) {
      var ol = st.o2[i];
      if (!ol.leak) continue;
      var oa = clamp(1 - ol.t / 2.4, 0, 1);
      ctx.beginPath(); ctx.arc(ol.x, ol.y, 3.4 * u, 0, TAU); ctx.fillStyle = 'rgba(222,62,76,' + (0.85 * oa) + ')'; ctx.fill();
      ctx.beginPath(); ctx.arc(ol.x - 1 * u, ol.y - 1 * u, 1.1 * u, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * oa) + ')'; ctx.fill();
    }
    // "+1" where a cell has just divided
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (i = 0; i < st.gfl.length; i++) {
      var gf = st.gfl[i], gk = gf.t / 0.9;
      ctx.globalAlpha = clamp((0.9 - gf.t) / 0.3, 0, 1);
      ctx.font = fontD(900, 13 * u); ctx.lineWidth = 3 * u; ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText('+1', gf.x, gf.y - 18 * u * gk); ctx.fillStyle = A.mixHex(gf.col, '#2A0F1C', 0.35); ctx.fillText('+1', gf.x, gf.y - 18 * u * gk);
    }
    ctx.globalAlpha = 1;

    // labels. At night the zoom crops the edges, so they step aside.
    ctx.globalAlpha = clamp(1 - 2 * nk, 0, 1);
    var thin = sim.M < 0.42, lx = g.w - 8 * u;
    var mlab = thin ? 'mucus barrier is thin' : 'mucus barrier', mly = Math.min(L.yA(lx) - 7 * u, (mucAt(lx) + L.yA(lx)) / 2 + 1);
    ctx.font = font(800, 11.5 * u); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(255,250,248,0.85)';
    ctx.fillStyle = thin ? 'rgba(190,40,50,' + (calm ? 1 : 0.7 + 0.3 * Math.sin(st.clock * 7)) + ')' : '#1F5D6C';
    ctx.strokeText(mlab, lx, mly); ctx.fillText(mlab, lx, mly);
    if (ox > 0.6) {
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(176,28,42,' + (calm ? 1 : 0.7 + 0.3 * Math.sin(st.clock * 6)) + ')';
      ctx.strokeText('more oxygen here', 8 * u, mucTop - 12 * u); ctx.fillText('more oxygen here', 8 * u, mucTop - 12 * u);
    }
    // the deepest crypt gets its name, inside the opening
    var dv = L.valleys[0], cly = L.surfY(dv.c) + dv.d * 0.42;
    if (sim.M > 0.3) { ctx.textAlign = 'center'; ctx.fillStyle = '#1F5D6C'; ctx.strokeText('crypt', dv.c, cly); ctx.fillText('crypt', dv.c, cly); }
    ctx.fillStyle = 'rgba(255,236,232,0.92)'; ctx.textAlign = 'left';
    ctx.fillText('gut lining', 7 * u, g.h - 9 * u);
    ctx.textAlign = 'center';
    var vly = L.vessel.y + L.vessel.ry + 11 * u;
    if (vly < g.h - 4 * u) ctx.fillText('blood vessel', L.vessel.x, vly);

    // the header and notes are never zoomed. At night they make room for the night card.
    ctx.setTransform(DPR, 0, 0, DPR, DPR * g.x, DPR * g.y);
    HA = userPaused ? 1 : clamp(1 - 2 * nk, 0, 1);
    ctx.globalAlpha = HA;
    if (HA > 0.01) { drawGutHeader(); drawMsg(); }
    ctx.globalAlpha = 1; HA = 1;
    ctx.restore();
    // gold rim
    ctx.strokeStyle = '#FFC857'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    if (L.land) { ctx.moveTo(g.x + 1.5, g.y); ctx.lineTo(g.x + 1.5, g.y + g.h); }
    else {
      var ry = P.y;
      ctx.moveTo(g.x + 1.5, ry + rad + 10 * u); ctx.lineTo(g.x + 1.5, ry + rad);
      ctx.quadraticCurveTo(g.x + 1.5, ry + 1.5, g.x + rad, ry + 1.5);
      ctx.lineTo(g.x + g.w - rad, ry + 1.5);
      ctx.quadraticCurveTo(g.x + g.w - 1.5, ry + 1.5, g.x + g.w - 1.5, ry + rad);
      ctx.lineTo(g.x + g.w - 1.5, ry + rad + 10 * u);
    }
    ctx.stroke();
  }

  // Gut-local drawing goes through the current view: plain by day, zoomed at night.
  var HA = 1; // how much of the gut header shows
  function gutT() { ctx.setTransform(DPR * GV.s, 0, 0, DPR * GV.s, DPR * GV.x, DPR * GV.y); }

  // A blood vessel in cross-section: a ring of lining cells around the blood.
  function drawVessel() {
    var v = L.vessel, u = L.u, k = calm ? 1 : 1 + 0.03 * Math.sin(st.clock * 6.2), i;
    var wall = Math.min(7 * u, v.ry * 0.42);
    ctx.save(); ctx.translate(v.x, v.y); ctx.scale(k, k);
    ctx.beginPath(); ctx.ellipse(0, 0, v.rx, v.ry, 0, 0, TAU); ctx.fillStyle = '#DC8F97'; ctx.fill();
    ctx.strokeStyle = '#3F0D15'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, v.rx - wall, v.ry - wall, 0, 0, TAU); ctx.fillStyle = '#56101B'; ctx.fill(); ctx.stroke();
    for (i = 0; i < 7; i++) {
      var a = i * TAU / 7 + 0.35, ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(ca * (v.rx - wall), sa * (v.ry - wall)); ctx.lineTo(ca * v.rx, sa * v.ry); ctx.stroke();
      if (i % 2 === 0) {
        var am = a + TAU / 14;
        ctx.beginPath(); ctx.ellipse(Math.cos(am) * (v.rx - wall / 2), Math.sin(am) * (v.ry - wall / 2), 2.4 * u, 1.5 * u, am + Math.PI / 2, 0, TAU);
        ctx.fillStyle = '#1C0D12'; ctx.fill();
      }
    }
    ctx.restore();
    ctx.font = font(800, 11 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#FFE7E3';
    ctx.fillText('O₂', v.x, v.y + 0.5);
  }

  // The lining cells. Pale pink when healthy. Deep red when they lose their butyrate.
  function drawCells() {
    var u = L.u, sim = st.sim, i, b, dys = clamp(st.ox * 0.85 + sim.I * 0.4, 0, 1);
    var cols = { C: A.mixHex('#F6CDD1', '#C44C59', dys), GC: A.mixHex('#FBE7E5', '#D4727B', dys), TA: A.mixHex('#EAAFB6', '#B4414E', dys), SC: A.mixHex('#DD8D97', '#A23240', dys) };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (i = 0; i < L.cells.length; i++) {
      var c = L.cells[i], q = c.path, gl = Math.max(0, st.cellGlow[i] || 0);
      var fill = gl > 0 ? A.mixHex(cols[c.type], '#FFD257', gl * 0.85) : cols[c.type];
      if (c.type === 'C') {
        // brush border: small bumps on the face toward the lumen
        ctx.fillStyle = fill; ctx.strokeStyle = '#4A121C'; ctx.lineWidth = 1.1;
        for (b = 0.12; b < 0.95; b += 0.19) {
          var it = 1 - b, bx = it * it * q[0] + 2 * it * b * q[2] + b * b * q[4], by = it * it * q[1] + 2 * it * b * q[3] + b * b * q[5];
          ctx.beginPath(); ctx.arc(bx - c.nx * (c.r + 0.4 * u), by - c.ny * (c.r + 0.4 * u), 1.7 * u, 0, TAU); ctx.fill(); ctx.stroke();
        }
      }
      // A fat round-joined stroke turns the four-sided cell into a soft block.
      ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.quadraticCurveTo(q[2], q[3], q[4], q[5]);
      ctx.lineTo(q[6], q[7]); ctx.quadraticCurveTo(q[8], q[9], q[10], q[11]); ctx.closePath();
      ctx.strokeStyle = '#4A121C'; ctx.lineWidth = c.r * 2 + 1.3; ctx.stroke();
      ctx.strokeStyle = fill; ctx.lineWidth = c.r * 2 - 1.1; ctx.stroke();
      ctx.fillStyle = fill; ctx.fill();
      var tx = c.ny, ty = -c.nx;
      if (c.type === 'GC') {
        // goblet cell: packed with mucus granules
        var gx = c.mx + c.nx * c.h * 0.3, gy = c.my + c.ny * c.h * 0.3;
        [[-2.6, -1.4], [0, -2.2], [2.6, -1.4], [-1.4, 1.2], [1.4, 1.2]].forEach(function (pp) {
          ctx.beginPath(); ctx.arc(gx + (tx * pp[0] + c.nx * pp[1]) * u, gy + (ty * pp[0] + c.ny * pp[1]) * u, 1.25 * u, 0, TAU);
          ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = 'rgba(74,18,28,0.55)'; ctx.lineWidth = 0.6; ctx.stroke();
        });
      }
      ctx.beginPath(); ctx.arc(c.mx + c.nx * c.h * 0.66, c.my + c.ny * c.h * 0.66, Math.min(4.3 * u, c.h * 0.19), 0, TAU);
      ctx.fillStyle = '#1C0D12'; ctx.fill();
    }
  }

  function drawAgents(inMucus) {
    var g = L.gut, sim = st.sim, size = 46 * L.mu, i;
    for (i = 0; i < st.agents.length; i++) {
      var ag = st.agents[i], mood = st.mood[ag.tax] || 0;
      if ((ag.tax === 'akk') !== inMucus) continue;
      var k = easeOutBack(ag.born) * (1 + 0.28 * Math.max(0, Math.min(1, ag.pulse))) * ag.sz;
      var al = sim.a[ag.tax] < QUIET ? 0.6 : 1;
      if (ag.dying) { k *= 1 - ag.dying / 1.1; al *= 1 - ag.dying / 1.1; }
      // a dividing cell stretches, then snaps back as the halves part
      var st2 = ag.fis > 0 ? Math.sin(Math.PI * clamp(ag.fis, 0, 1)) : 0, kx = k * (1 + 0.42 * st2), ky = k * (1 - 0.16 * st2);
      var w = (ag.rot0 || 0) + Math.sin(st.clock * 1.4 + ag.ph) * 0.2, c = Math.cos(w), sn = Math.sin(w);
      var zs = DPR * GV.s;
      ctx.setTransform(zs * c * kx, zs * sn * kx, -zs * sn * ky, zs * c * ky, DPR * (GV.x + ag.x * GV.s), DPR * (GV.y + ag.y * GV.s));
      ctx.globalAlpha = al;
      ctx.drawImage(spr.mic[ag.tax][ag.dying ? 0 : mood + 1], -size / 2, -size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGutHeader() {
    var g = L.gut, u = L.u, sim = st.sim, pad = L.pad, i, k = hdrK;
    var track = 'rgba(74,18,28,0.15)', bottom = hdrBottom();
    var hg = ctx.createLinearGradient(0, 0, 0, bottom + 12 * u);
    hg.addColorStop(0, 'rgba(255,251,248,0.97)'); hg.addColorStop(0.86, 'rgba(255,251,248,0.93)'); hg.addColorStop(1, 'rgba(255,251,248,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, 0, g.w, bottom + 12 * u);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = fontD(800, 13 * u); ctx.fillStyle = '#8A2231';
    ctx.fillText('Inside your gut', pad + 7 * u, 13 * u);
    ctx.textAlign = 'right'; ctx.font = font(800, 12 * u);
    ctx.fillStyle = sim.fed >= NGROUPS - 1 ? '#0F7F6C' : sim.fed >= NGROUPS - 3 ? '#6A3A44' : '#C63A33';
    ctx.fillText(sim.fed + ' of ' + NGROUPS + ' groups have food', g.w - pad - 7 * u, 13 * u);

    if (k < 0.5) {
      // During play: only what you can act on. Who is low, and two key signals.
      ctx.save(); ctx.globalAlpha = clamp(1 - 2 * k, 0, 1) * HA;
      var low = TAXA.filter(function (t) { return t.id !== 'bilophila' && sim.a[t.id] < FED; }), y = 32 * u, x = pad + 7 * u, ic = 19 * u;
      ctx.textAlign = 'left'; ctx.font = font(800, 12 * u);
      if (low.length) {
        ctx.fillStyle = '#B5352E'; ctx.fillText('Low:', x, y); x += ctx.measureText('Low:').width + 5 * u;
        for (i = 0; i < low.length && i < 5; i++) { ctx.drawImage(spr.mic[low[i].id][1], x, y - ic / 2 - 1 * u, ic, ic); x += ic + 1 * u; }
      } else { ctx.fillStyle = '#0F7F6C'; ctx.fillText('Every group has food', x, y); }
      var mini = [['Butyrate', sim.B, '#F2B21F'], ['Mucus', sim.M, '#5FB8CC']], bw2 = 34 * u, rx = g.w - pad - 7 * u;
      ctx.font = font(800, 11.5 * u);
      for (i = mini.length - 1; i >= 0; i--) {
        var v2 = mini[i][1];
        ctx.fillStyle = track; A.rr(ctx, rx - bw2, y - 3.5 * u, bw2, 7 * u, 3.5 * u); ctx.fill();
        ctx.fillStyle = v2 < 0.3 ? '#D9453F' : mini[i][2]; A.rr(ctx, rx - bw2, y - 3.5 * u, Math.max(7 * u, bw2 * v2), 7 * u, 3.5 * u); ctx.fill();
        ctx.textAlign = 'right'; ctx.fillStyle = '#6A3A44'; ctx.fillText(mini[i][0], rx - bw2 - 5 * u, y);
        rx -= bw2 + 5 * u + ctx.measureText(mini[i][0]).width + 10 * u;
      }
      ctx.restore();
    }
    if (k <= 0.5) return;
    k = clamp(2 * k - 1, 0, 1);
    ctx.save(); ctx.globalAlpha = k * HA;

    // Paused or teaching: every group, its bar, and its "has food" line.
    var cw = (g.w - pad * 2) / L.cols, ic2 = 19 * u;
    for (i = 0; i < TAXA.length; i++) {
      var t = TAXA[i], col = i % L.cols, row = (i / L.cols) | 0;
      var cxp = pad + col * cw, cyp = L.legY + row * L.rowH, a = sim.a[t.id], q = a < QUIET;
      ctx.globalAlpha = (q ? 0.5 : 1) * k * HA;
      ctx.drawImage(spr.mic[t.id][1], cxp - 1 * u, cyp + (L.rowH - ic2) / 2 - 1 * u, ic2, ic2);
      var nx = cxp + ic2 + 1 * u, nw = cw - ic2 - 5 * u, bwid = nw - 11 * u;
      ctx.textAlign = 'left'; ctx.fillStyle = '#33151C';
      fitFont(t.short, nw, 800, 12 * u, 11);
      ctx.fillText(t.short, nx, cyp + 7 * u);
      ctx.fillStyle = track; A.rr(ctx, nx, cyp + 14.5 * u, bwid, 4.6 * u, 2.3 * u); ctx.fill();
      ctx.fillStyle = t.color; A.rr(ctx, nx, cyp + 14.5 * u, Math.max(4.6 * u, bwid * clamp(a / 1.05, 0, 1)), 4.6 * u, 2.3 * u); ctx.fill();
      if (t.id !== 'bilophila') { ctx.fillStyle = 'rgba(51,21,28,0.8)'; ctx.fillRect(nx + bwid * FED / 1.05 - 0.75, cyp + 13 * u, 1.5, 7.6 * u); }
      ctx.globalAlpha = k * HA;
      if (st.goal && !st.goal.done && st.goal.group === t.id) {
        A.rr(ctx, cxp - 3 * u, cyp - 0.5 * u, cw - 1 * u, L.rowH - 1 * u, 6 * u); ctx.strokeStyle = '#E39A00'; ctx.lineWidth = 2.2; ctx.stroke();
      }
      if (t.id !== 'bilophila' && a < FED && st.mode !== 'title') {
        ctx.beginPath(); ctx.arc(cxp + 2.5 * u, cyp + 4.5 * u, 5.4 * u, 0, TAU); ctx.fillStyle = '#FFB02E'; ctx.fill();
        ctx.fillStyle = '#2A1B3D'; ctx.fillRect(cxp + 1.7 * u, cyp + 1.6 * u, 1.7 * u, 4 * u); ctx.fillRect(cxp + 1.7 * u, cyp + 6.4 * u, 1.7 * u, 1.7 * u);
      }
      if (st.trend[t.id]) {
        var up = st.trend[t.id] > 0, ax = cxp + cw - 9 * u, ay = cyp + 16.8 * u, d = up ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(ax, ay + d * 3.4 * u); ctx.lineTo(ax - 3.4 * u, ay - d * 2.6 * u); ctx.lineTo(ax + 3.4 * u, ay - d * 2.6 * u); ctx.closePath();
        ctx.fillStyle = up ? '#12A36B' : '#D9453F'; ctx.fill();
      }
    }
    var gs = [['Groups fed', sim.div, '#19A796'], ['Butyrate', sim.B, '#F2B21F'], ['Mucus', sim.M, '#5FB8CC']];
    var gw = (g.w - pad * 2) / 3;
    for (i = 0; i < 3; i++) {
      var gx = pad + i * gw, gy = L.gaugeY + 8 * u, v = gs[i][1];
      ctx.textAlign = 'left'; ctx.font = font(800, 12 * u); ctx.fillStyle = '#6A3A44';
      ctx.fillText(gs[i][0], gx + 2 * u, gy);
      var lw = ctx.measureText(gs[i][0]).width + 8 * u, bw = gw - lw - 10 * u;
      ctx.fillStyle = track; A.rr(ctx, gx + lw, gy - 3.5 * u, bw, 7 * u, 3.5 * u); ctx.fill();
      ctx.fillStyle = v < 0.3 ? '#D9453F' : gs[i][2];
      A.rr(ctx, gx + lw, gy - 3.5 * u, Math.max(7 * u, bw * v), 7 * u, 3.5 * u); ctx.fill();
    }
    ctx.restore();
  }

  function drawMsg() {
    if (!st.msg) return;
    var g = L.gut, u = L.u, m = st.msg, ic = m.food ? 24 * u : 0;
    var hold = m.prio > 1 ? 3.0 : 2.8, al = clamp(m.age / 0.18, 0, 1) * clamp((hold - m.age) / 0.25, 0.0, 1);
    if (m.prio === 1 && st.msgs.length) al = clamp(m.age / 0.18, 0, 1) * clamp((1.5 - m.age) / 0.2, 0, 1);
    ctx.font = font(700, 14 * u);
    var lines = wrap(m.text, g.w - 58 * u - ic), lh = 18.5 * u, bw = 0;
    lines.forEach(function (l) { bw = Math.max(bw, ctx.measureText(l).width); });
    bw += 34 * u + (ic ? ic - 6 * u : 0);
    var bh = Math.max(lines.length * lh + 12 * u, ic + 8 * u), x = (g.w - bw) / 2;
    var y = hdrBottom() + 6 * u + (calm ? 0 : (1 - easeOutBack(m.age / 0.25)) * -8);
    ctx.save(); ctx.globalAlpha = al * HA;
    A.rr(ctx, x, y, bw, bh, Math.min(bh / 2, 15 * u)); ctx.fillStyle = 'rgba(20,12,36,0.9)'; ctx.fill();
    ctx.strokeStyle = m.color; ctx.lineWidth = 1.5; ctx.stroke();
    var tx = x + 23 * u;
    if (m.food) {
      // the food this note is about, so it cannot be read against a different one
      ctx.fillStyle = '#FFFDF8'; ctx.beginPath(); ctx.arc(x + 6 * u + ic / 2, y + bh / 2, ic / 2, 0, TAU); ctx.fill();
      ctx.drawImage(spr.food[m.food], x + 6 * u, y + bh / 2 - ic / 2, ic, ic);
      tx = x + 12 * u + ic;
    } else { ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(x + 13 * u, y + bh / 2, 4 * u, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var ty = y + (bh - lines.length * lh) / 2;
    lines.forEach(function (l, i) { ctx.fillText(l, tx, ty + lh * (i + 0.5) + 0.5); });
    ctx.restore();
  }

  // The night card says what changed today. Rings mark the group that grew most and the one that shrank most.
  // On a phone the card sits at the top of the zoomed gut. Side by side, it sits over the resting runner.
  function drawNight() {
    var n = st.night;
    var e = GV ? clamp(2 * GV.k - 1, 0, 1) : 0; // arrives once the day's widgets have gone
    if (!n || e <= 0.01) return;
    var V = GV, P = V.P, g = L.gut, w = L.world, u = L.u, sim = st.sim, i;
    var R = L.land ? { x: w.x, y: w.y + 78 * u, w: w.w } : { x: P.x, y: P.y + 10 * u, w: P.w };
    var cw = Math.min(R.w - 24 * u, 340 * u), pad = 13 * u, lh = 18.5 * u, rows = [];
    ctx.save();
    ctx.globalAlpha = e;
    ctx.font = font(700, 13.5 * u);
    n.lines.forEach(function (l) {
      wrap(l.text, cw - pad * 2 - 14 * u).forEach(function (s, j) { rows.push({ s: s, good: l.good, dot: j === 0 }); });
    });
    var headH = 22 * u, ch = pad + headH + 6 * u + rows.length * lh + 26 * u;
    var cx = R.x + (R.w - cw) / 2, cy = R.y + (calm ? 0 : (1 - e) * -10 * u);
    var labelY = L.land ? P.y + 22 * u : cy + ch + 20 * u, both = !!(n.up && n.down);

    // rings and labels first, inside the gut panel, so the card always sits on top
    ctx.save();
    ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip();
    [n.up, n.down].forEach(function (id, j) {
      if (!id) return;
      var T = S.TAXON_BY_ID[id], grew = j === 0, good = grew !== (id === 'bilophila'), col = good ? '#3DDC97' : '#FF7A6B';
      var fxp = V.x + g.w * (n.fx[id] || 0.5) * V.s, near = null, nd = 1e12, rad = 0;
      for (i = 0; i < st.agents.length; i++) {
        var ag = st.agents[i];
        if (ag.tax !== id || ag.dying) continue;
        var sx = V.x + ag.x * V.s, sy = V.y + ag.y * V.s, rr2 = (16 + 2 * Math.sin(st.clock * 6 + ag.ph)) * u * V.s;
        ctx.beginPath(); ctx.arc(sx, sy, rr2, 0, TAU); ctx.strokeStyle = T.color; ctx.lineWidth = 2.4 * u; ctx.stroke();
        var dd = (sx - fxp) * (sx - fxp) + (sy - labelY) * (sy - labelY) * 0.3;
        if (sy > labelY + 34 * u && sx > P.x && sx < P.x + P.w && dd < nd) { nd = dd; near = { x: sx, y: sy }; rad = rr2; }
      }
      var n0 = Math.max(1, Math.round(st.dayA[id] * L.per)), n1 = Math.max(1, Math.round(sim.a[id] * L.per));
      var label = T.short + (n0 !== n1 ? '  ' + n0 + ' → ' + n1 : '');
      ctx.font = font(800, 12.5 * u);
      var lw = ctx.measureText(label).width + 34 * u, lx, ly = labelY;
      if (both) lx = grew ? clamp(fxp, P.x + lw / 2 + 6, P.x + P.w / 2 - lw / 2 - 4) : clamp(fxp, P.x + P.w / 2 + lw / 2 + 4, P.x + P.w - lw / 2 - 6);
      else lx = clamp(fxp, P.x + lw / 2 + 6, P.x + P.w - lw / 2 - 6);
      if (near) {
        // a dashed line from the label to the nearest member of the group
        var ddx = near.x - lx, ddy = near.y - (ly + 11 * u), dl = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dl > rad + 6) {
          ctx.setLineDash([4 * u, 4 * u]); ctx.strokeStyle = col; ctx.lineWidth = 1.6 * u;
          ctx.beginPath(); ctx.moveTo(lx, ly + 11 * u); ctx.lineTo(near.x - ddx / dl * rad, near.y - ddy / dl * rad); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      pill(lx - lw / 2, ly - 11 * u, lw, 22 * u, 'rgba(20,12,36,0.92)', col);
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx - lw / 2 + 11 * u, ly + 0.5);
      var ax = lx + lw / 2 - 12 * u, d = grew ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(ax, ly + d * 4 * u); ctx.lineTo(ax - 4 * u, ly - d * 3 * u); ctx.lineTo(ax + 4 * u, ly - d * 3 * u); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    });
    ctx.restore();

    // the card
    A.rr(ctx, cx, cy, cw, ch, 16 * u); ctx.fillStyle = 'rgba(20,12,36,0.94)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,216,107,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    var ty = cy + pad + headH / 2 - 2 * u;
    moon(cx + pad + 8 * u, ty, 8 * u);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = fontD(900, 17 * u); ctx.fillStyle = '#FFF6E0';
    var title = 'Night ' + n.n, tx = cx + pad + 22 * u;
    ctx.fillText(title, tx, ty + 1);
    tx += ctx.measureText(title).width + 9 * u;
    var room = cx + cw - pad - tx;
    if (room > 90 * u) {
      fitFont('The run rests. Watch your gut.', room, 700, 12.5 * u, 11);
      ctx.fillStyle = 'rgba(255,246,224,0.7)'; ctx.fillText('The run rests. Watch your gut.', tx, ty + 1);
    }
    var ry = cy + pad + headH + 6 * u;
    ctx.font = font(700, 13.5 * u);
    rows.forEach(function (r, j) {
      var yy = ry + lh * (j + 0.5);
      if (r.dot) { ctx.beginPath(); ctx.arc(cx + pad + 4 * u, yy, 4 * u, 0, TAU); ctx.fillStyle = r.good ? '#5BF0A5' : '#FF8A7A'; ctx.fill(); }
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(r.s, cx + pad + 14 * u, yy + 0.5);
    });
    // like a tutorial card: a bar that runs out, and a tap ends it sooner
    var fy = ry + rows.length * lh + 13 * u;
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; A.rr(ctx, cx + pad, fy - 2 * u, cw * 0.42, 4 * u, 2 * u); ctx.fill();
    ctx.fillStyle = '#FFD86B'; A.rr(ctx, cx + pad, fy - 2 * u, Math.max(4 * u, cw * 0.42 * clamp(n.t / n.len, 0, 1)), 4 * u, 2 * u); ctx.fill();
    ctx.textAlign = 'right'; ctx.font = font(800, 12.5 * u); ctx.fillStyle = 'rgba(255,216,107,0.9)';
    ctx.fillText('Tap to skip', cx + cw - pad, fy);
    ctx.restore();
  }

  function holeRect(name) {
    var w = L.world, g = L.gut;
    if (name === 'world') return { x: w.x, y: w.y, w: w.w, h: w.h };
    if (name === 'gut') return { x: g.x, y: g.y, w: g.w, h: g.h };
    if (name === 'health') return L.healthRect || null;
    if (name === 'stomach') return L.stomachRect || null;
    if (name === 'goal') return L.goalRect || null;
    return null;
  }

  function drawCard(les, step) {
    var u = L.u, g = L.gut, w = L.world, inGut = step.card === 'gut';
    var reg = inGut ? { x: g.x, y: g.y + L.fullTop, w: g.w, h: L.epiTop - L.fullTop }
                    : { x: w.x, y: w.y + 76 * u, w: w.w, h: w.h - 76 * u };
    var cw = Math.min(reg.w - 20 * u, 350 * u), pad = 14 * u, tw = cw - pad * 2;
    var lh = 19.5 * u, headH = step.icon ? 44 * u : 24 * u, evH = step.ev ? 23 * u : 0;
    ctx.font = font(600, 14 * u);
    var lines = wrap(step.text, tw);
    var chH = pad + headH + 8 * u + lines.length * lh + evH + 8 * u + 20 * u + pad * 0.6;
    var x = reg.x + (reg.w - cw) / 2, y = inGut ? reg.y + Math.max(8 * u, (reg.h - chH) / 2 - 10 * u) : reg.y;
    // On short screens a full-width card would cover the runner. Sit beside her instead.
    if (!inGut && step.hole === 'gut' && L.lens && !L.land) {
      var sideX = L.lens.x + 44 * L.s + 10 * u, sideW = w.x + w.w - 8 * u - sideX;
      if (y + chH > L.lens.y - 38 * L.s && sideW > 170 * u) {
        cw = sideW; tw = cw - pad * 2; x = sideX;
        lines = wrap(step.text, tw);
        chH = pad + headH + 8 * u + lines.length * lh + evH + 8 * u + 20 * u + pad * 0.6;
      }
    }
    var pop = calm ? 1 : easeOutBack(les.t / 0.3);
    ctx.save();
    ctx.translate(x + cw / 2, y + chH / 2); ctx.scale(pop, pop); ctx.translate(-cw / 2, -chH / 2);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18 * DPR; ctx.shadowOffsetY = 4 * DPR;
    A.rr(ctx, 0, 0, cw, chH, 18 * u); ctx.fillStyle = '#FFF8EE'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (step.icon) {
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(pad + 22 * u, pad + 22 * u, 23 * u, 0, TAU); ctx.fill();
      ctx.drawImage(spr.food[step.icon], pad, pad, 44 * u, 44 * u);
      var tx = pad + 54 * u;
      ctx.fillStyle = '#2A1B3D'; fitFont(step.title, cw - tx - pad, 900, 19 * u, 13 * u, true); ctx.fillText(step.title, tx, pad + 11 * u);
      ctx.font = font(800, 11.5 * u);
      var cwid = ctx.measureText(step.chip).width + 16 * u;
      pill(tx, pad + 24 * u, cwid, 19 * u, A.mixHex(step.color, '#FFF8EE', 0.25), 'rgba(42,27,61,0.25)');
      ctx.fillStyle = '#2A1B3D'; ctx.fillText(step.chip, tx + 8 * u, pad + 34 * u);
    } else {
      if (step.color) { ctx.fillStyle = step.color; ctx.beginPath(); ctx.arc(pad + 6 * u, pad + 12 * u, 6 * u, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(42,27,61,0.3)'; ctx.lineWidth = 1; ctx.stroke(); }
      var ox = step.color ? 18 * u : 0;
      ctx.fillStyle = '#2A1B3D'; fitFont(step.title, tw - ox, 900, 19 * u, 13 * u, true); ctx.fillText(step.title, pad + ox, pad + 12 * u);
    }
    ctx.font = font(600, 14 * u); ctx.fillStyle = '#2A1B3D';
    var by = pad + headH + 8 * u;
    lines.forEach(function (l, i) { ctx.fillText(l, pad, by + lh * (i + 0.5)); });
    if (step.ev) {
      // the kind of evidence behind this card, right under the claim
      var evt = EVID[step.ev], rule = step.ev === 'rule' || step.ev === 'food', evy = by + lines.length * lh + 4 * u;
      ctx.font = font(800, 11 * u);
      var evw = ctx.measureText(evt).width + 16 * u;
      A.rr(ctx, pad, evy, evw, 18 * u, 9 * u);
      ctx.fillStyle = rule ? '#EDE7F2' : step.ev === 'human' ? '#DDF3E6' : step.ev === 'mouse' ? '#FDE6D2' : '#E3EEFB'; ctx.fill();
      ctx.fillStyle = rule ? '#4A3A5E' : step.ev === 'human' ? '#12643F' : step.ev === 'mouse' ? '#8A4500' : '#1E4E8C';
      ctx.fillText(evt, pad + 8 * u, evy + 9.5 * u);
    }
    var ready = les.t >= step.min, cy = by + lines.length * lh + evH + 8 * u + 10 * u, i;
    ctx.font = font(800, 13 * u); ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(22,128,107,' + (ready ? 0.72 + 0.28 * Math.sin(st.clock * 6) : 0.25) + ')';
    var auto = step.auto && !les.hold;
    ctx.fillText(auto ? 'Tap to skip' : (step.cta || 'Tap to continue') + '  ›', cw - pad, cy);
    if (auto) {
      ctx.fillStyle = 'rgba(42,27,61,0.12)'; A.rr(ctx, pad, cy - 2 * u, cw * 0.42, 4 * u, 2 * u); ctx.fill();
      ctx.fillStyle = '#19A796'; A.rr(ctx, pad, cy - 2 * u, Math.max(4 * u, cw * 0.42 * clamp(les.t / step.auto, 0, 1)), 4 * u, 2 * u); ctx.fill();
    }
    if (les.steps.length > 1) {
      for (i = 0; i < les.steps.length; i++) {
        ctx.beginPath(); ctx.arc(pad + 4 * u + i * 12 * u, cy, 3.4 * u, 0, TAU);
        ctx.fillStyle = i === les.i ? '#2A1B3D' : 'rgba(42,27,61,0.22)'; ctx.fill();
      }
    }
    ctx.restore();
    return { x: x, y: y, w: cw, h: chH };
  }

  function drawLesson() {
    var les = st.lesson;
    if (!les) return;
    var step = les.steps[les.i], u = L.u, g = L.gut, t = les.t, i;
    var hole = holeRect(step.hole), spot = step.hole === 'gut' && L.lens, le = L.lens;
    var fade = les.i === 0 ? clamp(t / 0.25, 0, 1) : 1;

    // Dim everything except the part to look at. Keep the runner lit when the gut is the subject.
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath(); ctx.rect(0, 0, W, H);
    if (hole) ctx.rect(hole.x, hole.y, hole.w, hole.h);
    if (spot) { ctx.moveTo(le.x + 44 * L.s, le.y - 6 * L.s); ctx.arc(le.x, le.y - 6 * L.s, 44 * L.s, 0, TAU); }
    ctx.fillStyle = 'rgba(12,7,22,0.76)'; ctx.fill('evenodd');
    var glow = 'rgba(255,200,87,' + (0.7 + 0.3 * Math.sin(st.clock * 5)) + ')';
    ctx.strokeStyle = glow; ctx.lineWidth = 3;
    if (hole) { A.rr(ctx, hole.x + 1.5, hole.y + 1.5, hole.w - 3, hole.h - 3, 10 * u); ctx.stroke(); }
    if (spot) {
      ctx.beginPath(); ctx.arc(le.x, le.y - 6 * L.s, 44 * L.s, 0, TAU); ctx.stroke();
      var x1, y1, x2, y2;
      if (L.land) { x1 = g.x; y1 = g.y + 12; x2 = g.x; y2 = g.y + g.h - 12; }
      else { x1 = g.x + 12; y1 = g.y; x2 = g.x + g.w - 12; y2 = g.y; }
      ctx.setLineDash([6, 6]); ctx.lineDashOffset = -st.clock * 30; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(le.x, le.y); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // The food drops from the runner into the gut.
    if (les.food && !les.arrived) {
      var k = clamp(t / 0.55, 0, 1), e = k * k;
      var ex = g.x + g.w / 2, ey = g.y + L.fullTop + 10 * u;
      var fx = le.x + (ex - le.x) * e, fy = le.y + (ey - le.y) * e, fs = (58 - 22 * k) * u;
      ctx.drawImage(spr.food[les.food.id], fx - fs / 2, fy - fs / 2, fs, fs);
    }

    // Point at the microbes this is about.
    ctx.save(); ctx.translate(g.x, g.y);
    if (step.taxa && step.taxa.length && (!les.food || les.arrived)) {
      var cw = (g.w - L.pad * 2) / L.cols;
      step.taxa.forEach(function (id) {
        var T = S.TAXON_BY_ID[id], n = 0, first = null, firstD = 0, idx = TAXA.indexOf(T);
        for (i = 0; i < st.agents.length; i++) {
          var ag = st.agents[i];
          if (ag.tax !== id || ag.dying) continue;
          n++;
          var cd = Math.abs(ag.x - g.w / 2) + Math.abs(ag.y - (L.lumTop + L.epiTop) / 2) * 1.5;
          if (!first || cd < firstD) { first = ag; firstD = cd; }
          ctx.beginPath(); ctx.arc(ag.x, ag.y, (16 + 2 * Math.sin(st.clock * 6 + ag.ph)) * u, 0, TAU);
          ctx.strokeStyle = T.color; ctx.lineWidth = 2 * u; ctx.stroke();
        }
        A.rr(ctx, L.pad + (idx % L.cols) * cw - 3 * u, L.legY + ((idx / L.cols) | 0) * L.rowH - 1 * u, cw, L.rowH, 6 * u);
        ctx.strokeStyle = T.color; ctx.lineWidth = 2.5; ctx.stroke();
        if (first) {
          var n0 = les.n0 && les.n0[id];
          var label = n0 != null && n !== n0 ? T.name + '  ' + n0 + ' → ' + n : T.name + '  ×' + n;
          ctx.font = font(800, 12 * u);
          var lw = ctx.measureText(label).width + 16 * u;
          var lx = clamp(first.x, lw / 2 + 4, g.w - lw / 2 - 4), ly = Math.max(L.fullTop + 14 * u, first.y - 28 * u);
          pill(lx - lw / 2, ly - 10 * u, lw, 20 * u, 'rgba(20,12,36,0.92)', T.color);
          ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, lx, ly + 0.5);
        }
      });
    }
    if (step.mark) {
      var mucTop = L.surfMin - L.mucMax * st.sim.M, y0 = step.mark === 'mucus' ? mucTop - 9 * u : L.surfMin - 6 * u;
      var mh = step.mark === 'mucus' ? L.surfMax + L.cellH + 8 * u - y0 : g.h - y0 - 3 * u;
      A.rr(ctx, 4 * u, y0, g.w - 8 * u, mh, 8 * u);
      ctx.strokeStyle = '#3A0E17'; ctx.lineWidth = 5; ctx.stroke();
      ctx.setLineDash([7 * u, 5 * u]); ctx.lineDashOffset = -st.clock * 24;
      ctx.strokeStyle = '#FFD86B'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();

    var card = drawCard(les, step);
    if (step.card === 'world' && step.hole === 'gut') {
      var cyy = card.y + card.h + 15 * u, ccx = card.x + card.w / 2;
      ctx.font = font(800, 12.5 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(12,7,22,0.8)'; ctx.lineJoin = 'round';
      ctx.strokeText('Watch your gut', ccx - 10 * u, cyy); ctx.fillStyle = '#FFD86B'; ctx.fillText('Watch your gut', ccx - 10 * u, cyy);
      var hx = ccx - 10 * u + ctx.measureText('Watch your gut').width / 2 + 12 * u;
      ctx.lineCap = 'round'; ctx.strokeStyle = '#FFD86B'; ctx.lineWidth = 2.6 * u;
      for (i = 0; i < 2; i++) {
        var o = (i * 6 + Math.sin(st.clock * 6) * 2) * u;
        ctx.beginPath();
        if (L.land) { ctx.moveTo(hx + o, cyy - 5 * u); ctx.lineTo(hx + o + 5 * u, cyy); ctx.lineTo(hx + o, cyy + 5 * u); }
        else { ctx.moveTo(hx - 5 * u, cyy - 5 * u + o); ctx.lineTo(hx, cyy + o); ctx.lineTo(hx + 5 * u, cyy - 5 * u + o); }
        ctx.stroke();
      }
    }
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#120B1F'; ctx.fillRect(0, 0, W, H);
    var now = performance.now(), tgt = showDetail() ? 1 : 0, ddt = Math.min(0.05, (now - hdrT) / 1000); hdrT = now;
    hdrK = calm ? tgt : hdrK + (tgt - hdrK) * Math.min(1, ddt * 14);
    if (Math.abs(tgt - hdrK) < 0.01) hdrK = tgt;
    drawWorld();
    drawGut();
    drawNight();
    drawHud();
    drawLesson();
  }

  /* ---------------- screens ---------------- */
  function start() {
    audioOn();
    setPaused(false);
    dropFocus();
    reset('play');
    $('title').classList.remove('show'); $('end').classList.remove('show'); $('sci').classList.remove('show');
    st.goal = newGoal(1);
    if (training) st.lessonQ.push(tourLesson());
    else { st.banner = { text: 'Day 1', t: 0 }; sfx.day(); }
  }

  // Names for outcomes of the simulation. They are not diagnoses.
  function verdict(sim) {
    var H = sim.H;
    if (H >= 85) return ['Rainforest gut', 'In this simulation your community was well supported and made plenty of butyrate.'];
    if (H >= 68) return ['Well-tended garden', 'In this simulation most groups had what they needed.'];
    if (st.fullN >= 8) return ['Overstuffed', 'You often ate past full. In this game that costs score and leaves no room for useful foods.'];
    if (st.hungryT > 9) return ['Running on empty', 'You skipped a lot. In this game an empty stomach meter costs score.'];
    if (H >= 45) return ['Patchy lawn', 'In this simulation some groups were supported and others ran low.'];
    if (sim.a.bilophila > 0.6) return ['Bile bloom', 'In this simulation, saturated fat and little fiber let Bilophila increase.'];
    if (sim.M < 0.5) return ['Thin barrier', 'In this simulation, low fiber let microbes use more of the mucus barrier.'];
    return ['Patchy lawn', 'In this simulation too many groups ran low on food.'];
  }

  // What the score was made of, averaged over the run, in score points.
  function breakdown() {
    var ac = st.acc, n = Math.max(1, ac.n), div = ac.div / n, B = ac.B / n, M = ac.M / n, I = ac.I / n, hu = ac.hunger / n, sf = ac.stuffed / n;
    function desc(x, y) { return y[1] - x[1]; }
    var plus = [['Groups with food', 38 * div], ['Butyrate', 26 * B], ['Mucus barrier', 30 * M]].sort(desc);
    var minus = [['Groups low on food', 38 * (1 - div), 'unfed'], ['Low butyrate', 26 * (1 - B), 'butyrate'], ['Thin mucus', 30 * (1 - M), 'mucus'],
      ['Inflammation', 36 * I, 'inflam'], ['Too full (game rule)', 45 * sf, 'full'], ['Too empty (game rule)', 28 * hu, 'empty']].sort(desc);
    return { plus: plus.slice(0, 2), minus: minus.filter(function (m) { return m[1] >= 1.5; }).slice(0, 2) };
  }
  // One thing to try next time, aimed at the biggest loss.
  function tip(sim, bd) {
    if (training) return 'That was practice. The real game runs 7 days at full speed, with a goal every day.';
    var top = bd.minus[0] ? bd.minus[0][2] : '';
    if (top === 'full') return 'Next run: skip more. In this game some foods use more stomach room and provide less fermentable fiber. Real foods and portions vary.';
    if (top === 'empty') return 'Next run: eat a little more often. Start with the foods that carry a gold ring.';
    if (top === 'unfed') {
      var worst = null;
      TAXA.forEach(function (t) { if (t.id !== 'bilophila' && (!worst || sim.a[t.id] < sim.a[worst.id])) worst = t; });
      return 'Next run: ' + worst.name + ' ran lowest in this model. Try ' + worst.needs + '.';
    }
    if (top === 'butyrate') return 'Next run: try oats, apple and beans. In this model they support the butyrate producers.';
    if (top === 'mucus' || top === 'inflam') return 'Next run: keep some fiber coming every day, so microbes have something other than mucus to use.';
    return 'Next run: different fibers support different microbes. Try a food you skipped this time.';
  }

  // The score over the run, with a scale, day labels and a one-line summary in words.
  function sparkline(hist) {
    var w = 300, top = 8, bot = 70, x0 = 24, x1 = w - 4, n = hist.length, i, d = '', lo = 101, loI = 0;
    if (n < 2) return '';
    for (i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * i / (n - 1), y = top + (bot - top) * (1 - hist[i] / 100);
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      if (hist[i] < lo) { lo = hist[i]; loI = i; }
    }
    var area = d + 'L' + x1 + ' ' + bot + 'L' + x0 + ' ' + bot + 'Z', marks = '', days = st.days;
    for (i = 0; i < days; i++) {
      var dx = x0 + (x1 - x0) * i / days;
      if (i) marks += '<line x1="' + dx + '" y1="' + top + '" x2="' + dx + '" y2="' + bot + '" stroke="#2A1B3D" stroke-opacity="0.12"/>';
      marks += '<text x="' + (dx + (x1 - x0) / days / 2) + '" y="84" text-anchor="middle">Day ' + (i + 1) + '</text>';
    }
    marks += '<text x="19" y="' + (top + 4) + '" text-anchor="end">100</text><text x="19" y="' + (bot + 1) + '" text-anchor="end">0</text>';
    var sum = 'Gut score went from ' + Math.round(hist[0]) + ' to ' + Math.round(hist[n - 1]) + '. Lowest was ' + Math.round(lo) +
      ', on day ' + Math.min(days, Math.floor(loI / n * days) + 1) + '.';
    return '<figure class="chart"><svg viewBox="0 0 ' + w + ' 90" role="img" aria-label="' + sum + '">' + marks +
      '<path d="' + area + '" fill="#3DDC97" fill-opacity="0.18"/><path d="' + d + '" fill="none" stroke="#1FA971" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<figcaption>' + sum + '</figcaption></figure>';
  }

  function starRow() {
    var out = '', i;
    for (i = 0; i < st.goalsN; i++) out += '<i class="' + (i < st.stars ? 'on' : '') + '">★</i>';
    return out;
  }

  function showEnd() {
    st.mode = 'end';
    setPaused(false);
    var sim = st.sim, H = Math.round(sim.H), v = verdict(sim), bd = breakdown(), eatenHtml = '';
    FOODS.forEach(function (f) {
      var c = st.eaten[f.id] || 0;
      if (!c) return;
      eatenHtml += '<span class="ate' + (f.kind === 'junk' ? ' junk' : '') + '"><img alt="' + f.name + '" src="' + iconURL('food', f.id) + '"><b>' + c + '</b></span>';
    });
    function pct(x) { return Math.round(clamp(x, 0, 1) * 100); }
    var gauges = [['Groups with food', sim.div, '#22B89A'], ['Butyrate', sim.B, '#E9A800'], ['Mucus barrier', sim.M, '#3BB8C9']]
      .map(function (g) {
        return '<div class="gauge" role="img" aria-label="' + g[0] + ': ' + pct(g[1]) + ' percent"><span>' + g[0] + '</span><i><em style="width:' + pct(g[1]) + '%;background:' + g[2] + '"></em></i></div>';
      }).join('');
    var taxa = TAXA.map(function (t) {
      var a = sim.a[t.id], q = a < FED && t.id !== 'bilophila', level = pct(a / 1.05);
      return '<div class="tax' + (q ? ' quiet' : '') + '" role="img" aria-label="' + t.name + ': ' + level + ' percent' + (t.id === 'bilophila' ? '' : q ? ', low on food' : ', has food') + '"><img alt="" src="' + iconURL('mic', t.id) + '"><div><span>' + t.name + '</span><i><em style="width:' +
        Math.max(3, level) + '%;background:' + t.color + '"></em></i></div></div>';
    }).join('');
    function rows(list, sign) {
      return list.map(function (r) { return '<li><span>' + r[0] + '</span><b>' + sign + Math.round(r[1]) + '</b></li>'; }).join('');
    }
    var why = '<div class="why"><div><h3>What helped</h3><ul>' + rows(bd.plus, '+') + '</ul></div>' +
      '<div><h3>What lowered your score</h3><ul class="minus">' + (bd.minus.length ? rows(bd.minus, '−') : '<li><span>Nothing much</span><b></b></li>') + '</ul></div></div>' +
      '<p class="whynote">Average effect on your gut score over the run, in points.</p>';
    $('endCard').innerHTML =
      '<div class="kicker">' + (training ? 'Tutorial done' : 'After 7 days') + '</div>' +
      '<div class="score"><div class="ring" style="--p:' + H + ';--c:' + healthColor(H) + '"><b>' + H + '</b><small>gut score</small></div>' +
      '<div><h2>' + v[0] + '</h2><p>' + v[1] + '</p></div></div>' +
      '<p class="simnote">A score from a simulation. Not a health reading.</p>' +
      '<div class="stars" aria-label="' + st.stars + ' of ' + st.goalsN + ' daily goals">' + starRow() + '<span>' + st.stars + ' of ' + st.goalsN + ' daily goals</span></div>' +
      sparkline(st.hist) + why +
      '<div class="gauges">' + gauges + '</div>' +
      '<div class="dark"><div class="lab">Your microbes at the end · ' + sim.fed + ' of ' + NGROUPS + ' groups have food</div><div class="taxa">' + taxa + '</div></div>' +
      (eatenHtml ? '<div class="lab2">What you ate</div><div class="ateRow">' + eatenHtml + '</div>' : '') +
      '<p class="tip">' + tip(sim, bd) + '</p>' +
      (training
        ? '<button class="btn" id="fastBtn">Play the real game</button><button class="link" id="againBtn">Replay the tutorial</button>'
        : '<button class="btn" id="againBtn">Play again</button><button class="link" id="trainBtn">Play with the tutorial</button>') +
      '<button class="link" id="sciBtn2">The science behind the game</button>' +
      '<a class="caltech credit" href="https://sarkis.caltech.edu/" target="_blank" rel="noopener"><b>Caltech</b><i>|</i>Mazmanian Lab</a>';
    $('end').classList.add('show');
    $('end').scrollTop = 0;
    $('againBtn').onclick = start;
    if ($('fastBtn')) $('fastBtn').onclick = function () { setTraining(false); start(); };
    if ($('trainBtn')) $('trainBtn').onclick = function () { setTraining(true); start(); };
    $('sciBtn2').onclick = openSci;
    announce((training ? 'Tutorial done. ' : 'Seven days done. ') + 'Gut score ' + H + ' out of 100. ' + v[0] + '. ' + v[1] + ' ' + tip(sim, bd));
    ($('fastBtn') || $('againBtn')).focus();
  }

  // The science page is a real dialog: focus moves in, stays in, and returns.
  var sciFrom = null;
  function evChip(kind) { return '<span class="ev ev-' + kind + '">' + EVID[kind] + '</span>'; }
  function refLink(key) { return key && REFS[key] ? ' <a href="' + REFS[key].url + '" target="_blank" rel="noopener">' + REFS[key].label + '</a>' : ''; }
  function openSci() {
    if (!$('sciTaxa').innerHTML) {
      $('sciTaxa').innerHTML = TAXA.map(function (t) {
        // only the organism's name is set in italics
        var cut = t.species.search(/ \(| and /), nm = cut < 0 ? t.species : t.species.slice(0, cut), rest = cut < 0 ? '' : t.species.slice(cut);
        return '<div class="row"><img alt="" src="' + iconURL('mic', t.id) + '"><div><b><i>' + nm + '</i>' + rest + '</b>' +
          (t.short !== t.name ? ' <span class="nick">“' + t.short + '”</span>' : '') + '<br>' + t.role + '<br>' + evChip(t.ev) + refLink(t.src) + refLink(t.src2) + '</div></div>';
      }).join('');
      $('sciFoods').innerHTML = FOODS.map(function (f) {
        return '<div class="row"><img class="light" alt="" src="' + iconURL('food', f.id) + '"><div><b>' + f.name + '</b> · ' + f.key + '<br>' + f.fact + '<br>' + evChip(f.ev) + refLink(f.src) + '</div></div>';
      }).join('');
    }
    sciFrom = document.activeElement;
    ['title', 'end', 'game', 'pause', 'muteBtn', 'pauseBtn', 'skipBtn'].forEach(function (id) { $(id).setAttribute('inert', ''); });
    $('sci').classList.add('show'); $('sci').scrollTop = 0;
    $('sciClose').focus();
  }
  function closeSci() {
    if (!$('sci').classList.contains('show')) return;
    $('sci').classList.remove('show');
    ['title', 'end', 'game', 'pause', 'muteBtn', 'pauseBtn', 'skipBtn'].forEach(function (id) { $(id).removeAttribute('inert'); });
    if (sciFrom && sciFrom.focus) sciFrom.focus();
    sciFrom = null;
  }

  /* ---------------- input ---------------- */
  function tap() { if (st.lesson) advanceLesson(); else if (st.night) skipNight(); else jump(); }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audioOn();
    if (userPaused) return;
    tap();
  });
  window.addEventListener('keydown', function (e) {
    var sciOpen = $('sci').classList.contains('show'), el = document.activeElement;
    if (sciOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeSci(); return; }
      if (e.key === 'Tab') {
        // keep focus inside the dialog
        var items = $('sci').querySelectorAll('button, a[href]'), first = items[0], lastEl = items[items.length - 1];
        if (e.shiftKey && el === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && el === lastEl) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    var playing = st.mode === 'play' || st.mode === 'ending';
    if ((e.key === 'Escape' || e.code === 'KeyP') && st.mode === 'play') { e.preventDefault(); setPaused(!userPaused); return; }
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      // a focused button keeps its own Space and Enter
      if (el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'INPUT')) return;
      if (playing) { e.preventDefault(); if (!e.repeat && !userPaused) tap(); }
    }
  });
  document.addEventListener('touchmove', function (e) { if (e.target === cv) e.preventDefault(); }, { passive: false });
  document.addEventListener('visibilitychange', function () {
    paused = document.hidden; last = 0;
    if (document.hidden && st.mode === 'play' && autoPause) setPaused(true); // come back to a paused game, not a lost one
  });
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });

  // After a mouse or touch press, hand focus back so Space goes on jumping.
  function hudPress(id, fn) {
    $(id).addEventListener('click', function (e) { audioOn(); fn(); if (e.detail > 0) this.blur(); });
  }
  hudPress('muteBtn', toggleMute);
  hudPress('pauseBtn', function () { setPaused(!userPaused); });
  hudPress('skipBtn', skipTutorial);
  $('resumeBtn').onclick = function () { setPaused(false); };
  $('pauseSci').onclick = openSci;
  $('pauseQuit').onclick = function () {
    setPaused(false); reset('title');
    $('end').classList.remove('show'); $('title').classList.add('show'); $('startBtn').focus();
  };
  $('startBtn').onclick = start;
  $('trainChk').onchange = function () { setTraining(this.checked); };
  $('sciBtn1').onclick = openSci;
  $('sciClose').onclick = closeSci;
  $('sci').addEventListener('click', function (e) { if (e.target === this) closeSci(); });

  /* ---------------- loop ---------------- */
  var last = 0;
  function frame(ts) {
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
    last = ts;
    if (!paused && !userPaused && dt > 0) update(dt);
    draw();
    // keep the real buttons and the spoken status in step with the game
    var key = st.mode + (training ? 't' : 'r') + (st.day >= 2 ? 2 : 1) + (userPaused ? 'p' : '') + (muted ? 'm' : '');
    if (key !== uiKey) { uiKey = key; syncUi(); statusT = -1e9; } // a new screen refreshes the spoken status at once
    if (ts - statusT > 2000) {
      statusT = ts;
      var stx = statusText();
      $('status').textContent = stx;
      cv.setAttribute('aria-label', 'Game area. ' + stx + ' Tap or press Space to jump. Press P to pause.');
    }
    requestAnimationFrame(frame);
  }
  layout();
  reset('title');
  // Layout measures text. Measure again once the real fonts are in.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); });
  setTraining(training);
  ['bifido', 'akk', 'roseburia', 'bacteroides'].forEach(function (id, i) { $('m' + (i + 1)).src = iconURL('mic', id, 1); });
  requestAnimationFrame(frame);

  window.GutGame = {
    state: function () { return st; }, start: start, jump: jump, tap: tap, layout: function () { return L; },
    setTraining: setTraining, training: function () { return training; }, FAST: FAST, STOMACH: STOMACH, GOALS: GOALS,
    setPaused: setPaused, paused: function () { return userPaused; }, draw: draw, announce: announce, setAutoPause: function (v) { autoPause = !!v; }, settle: function () { hdrK = showDetail() ? 1 : 0; draw(); }, openSci: openSci, closeSci: closeSci, breakdown: breakdown,
    night: function () { return st.night; }, skipNight: skipNight, view: function () { return GV; },
    step: function (sec) { for (var t = 0; t < sec; t += 1 / 30) update(1 / 30); },
    feed: function (id) { arrive(S.FOOD_BY_ID[id]); st.eaten[id] = (st.eaten[id] || 0) + 1; }
  };
})();
