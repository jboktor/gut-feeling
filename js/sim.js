/*
 * Gut model. Pure logic, no drawing.
 *
 * Three layers of lag make effects cumulative, not instant:
 *   food -> nutrient pools in the colon (decay over ~1 game day)
 *   pools -> microbe abundances (rise and fall over a few seconds)
 *   microbes -> butyrate, mucus barrier, inflammation -> health (slowest)
 *
 * All food and microbe facts live in NUTRIENTS, FOODS and TAXA below so the
 * lab can review them in one place.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GutSim = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // teach = what training mode says the first time you eat this kind of food.
  // feeds = the groups that training mode points at.
  var NUTRIENTS = {
    fructan: { name: 'Inulin', color: '#FFE08A', feeds: ['bifido'],
      teach: 'You cannot digest this fiber. Bifidobacterium can. Watch it multiply.' },
    starch: { name: 'Resistant starch', color: '#F3EEE3', feeds: ['bromii', 'roseburia'],
      teach: 'Ruminococcus breaks it open. Roseburia shares the pieces and makes butyrate.' },
    pectin: { name: 'Pectin', color: '#9BE7A8', feeds: ['faecali', 'bacteroides'],
      teach: 'Pectin feeds Faecalibacterium, a top butyrate maker. Bacteroides takes a share.' },
    glucan: { name: 'Beta-glucan', color: '#7FE3E0', feeds: ['roseburia', 'bacteroides'],
      teach: 'Beta-glucan feeds Roseburia, a butyrate maker. Bacteroides takes a share.' },
    poly: { name: 'Polyphenols', color: '#B79CFF', feeds: ['akk'],
      teach: 'These plant pigments favor Akkermansia, which lives in your mucus layer.' },
    live: { name: 'Live microbes', color: '#C9F27B', feeds: ['lacto'],
      teach: 'Fermented foods carry live microbes. Lactobacillus joins your gut for a while, then moves on.' },
    fat: { name: 'Saturated fat', color: '#FFC14D', feeds: ['bilophila'],
      teach: 'Fat brings bile into your gut. Bilophila thrives on bile. The fiber eaters get nothing.' },
    sugar: { name: 'Added sugar', color: '#FFFFFF', feeds: [],
      teach: 'Sugar is absorbed before it reaches your gut microbes. They get nothing to eat.' },
    // Not a pool. Only the lesson for foods that carry several fibers at once.
    mixed: { name: 'Mixed fibers', color: '#9BE7A8', feeds: ['bacteroides'],
      teach: 'Several fibers at once. Bacteroides, the generalist, can digest them all.' }
  };

  // n     = how much of each nutrient reaches the colon (0 to 1).
  // fill  = how much room the food takes in your stomach (out of 100).
  // feeds = the group shown on the food's badge. It is the group that gains most.
  var FOODS = [
    { id: 'onion', name: 'Onion', kind: 'plant', key: 'inulin', fill: 6, feeds: 'bifido',
      n: { fructan: 1.0 },
      fact: 'Inulin feeds Bifidobacterium.' },
    { id: 'banana', name: 'Green banana', kind: 'plant', key: 'resistant starch', fill: 12, feeds: 'bromii',
      n: { starch: 0.9, fructan: 0.15 },
      fact: 'Resistant starch feeds Ruminococcus.' },
    { id: 'oats', name: 'Oats', kind: 'plant', key: 'beta-glucan', fill: 13, feeds: 'roseburia',
      n: { glucan: 1.0, starch: 0.25 },
      fact: 'Beta-glucan feeds Roseburia and Bacteroides.' },
    { id: 'beans', name: 'Beans', kind: 'plant', key: 'resistant starch', fill: 14, feeds: 'bromii',
      n: { starch: 0.8, fructan: 0.35 },
      fact: 'Beans bring starch that Ruminococcus opens up.' },
    { id: 'apple', name: 'Apple', kind: 'plant', key: 'pectin', fill: 9, feeds: 'faecali',
      n: { pectin: 1.0, poly: 0.3 },
      fact: 'Pectin feeds Faecalibacterium.' },
    { id: 'broccoli', name: 'Broccoli', kind: 'plant', key: 'mixed fibers', fill: 7, feeds: 'bacteroides', main: 'mixed',
      n: { pectin: 0.4, glucan: 0.3, fructan: 0.3, poly: 0.15 },
      fact: 'Mixed fibers feed many groups at once.' },
    { id: 'berries', name: 'Blueberries', kind: 'plant', key: 'polyphenols', fill: 7, feeds: 'akk',
      n: { poly: 1.0, pectin: 0.25 },
      fact: 'Polyphenols favor Akkermansia.' },
    { id: 'yogurt', name: 'Yogurt', kind: 'ferment', key: 'live microbes', fill: 10, feeds: 'lacto',
      n: { live: 1.0 },
      fact: 'Live Lactobacillus visit for a while.' },
    { id: 'kimchi', name: 'Kimchi', kind: 'ferment', key: 'live microbes', fill: 6, feeds: 'lacto',
      n: { live: 0.8, pectin: 0.3 },
      fact: 'Fermented foods add live microbes.' },
    { id: 'burger', name: 'Cheeseburger', kind: 'junk', key: 'saturated fat', fill: 30, feeds: 'bilophila',
      n: { fat: 1.0 },
      fact: 'Fat brings bile. Bilophila thrives on it.' },
    { id: 'fries', name: 'Fries', kind: 'junk', key: 'fat, little fiber', fill: 22, feeds: 'bilophila',
      n: { fat: 0.7, starch: 0.08 },
      fact: 'Lots of fat. Almost no fiber for microbes.' },
    { id: 'soda', name: 'Soda', kind: 'junk', key: 'added sugar', fill: 14, feeds: null,
      n: { sugar: 1.0 },
      fact: 'Sugar is absorbed early. Microbes get nothing.' },
    { id: 'donut', name: 'Donut', kind: 'junk', key: 'sugar and fat', fill: 22, feeds: 'bilophila',
      n: { sugar: 0.7, fat: 0.6 },
      fact: 'Sugar and fat, but no fiber.' }
  ];

  var TAXA = [
    { id: 'bifido', name: 'Bifidobacterium', short: 'Bifido', color: '#4C8DF0',
      eats: ['fructan', 'starch'],
      role: 'Loves inulin. Makes acetate that feeds other microbes.',
      needs: 'inulin (onion, beans)' },
    { id: 'bromii', name: 'Ruminococcus', short: 'Rumino', color: '#9A72E8',
      eats: ['starch'],
      role: 'A keystone. It opens up resistant starch so others can share.',
      needs: 'resistant starch (banana, beans)' },
    { id: 'bacteroides', name: 'Bacteroides', short: 'Bacteroides', color: '#19A796',
      eats: ['pectin', 'glucan', 'fructan'],
      role: 'Generalists with a huge fiber toolkit. With no fiber, they eat mucus.',
      needs: 'mixed fibers (broccoli)' },
    { id: 'roseburia', name: 'Roseburia', short: 'Roseburia', color: '#4CAF6A',
      eats: ['glucan', 'starch'],
      role: 'Turns beta-glucan and starch leftovers into butyrate.',
      needs: 'beta-glucan (oats)' },
    { id: 'faecali', name: 'Faecalibacterium', short: 'Faecali', color: '#F2B21F',
      eats: ['pectin'],
      role: 'A top butyrate maker. Often low when the gut is inflamed.',
      needs: 'pectin (apple)' },
    { id: 'akk', name: 'Akkermansia', short: 'Akkermansia', color: '#F06CA0',
      eats: ['poly'],
      role: 'Lives in the mucus layer and helps keep it in shape.',
      needs: 'polyphenols (berries)' },
    { id: 'lacto', name: 'Lactobacillus', short: 'Lacto', color: '#9CCB3B',
      eats: [],
      role: 'Arrives with fermented foods. Mostly passes through.',
      needs: 'fermented foods (yogurt, kimchi)' },
    { id: 'bilophila', name: 'Bilophila', short: 'Bilophila', color: '#F2743A',
      eats: ['fat'],
      role: 'A normal resident that blooms on bile, which fat brings.',
      needs: 'nothing extra' }
  ];

  var QUIET = 0.12; // below this a group counts as "gone quiet"
  var FED = 0.35;   // at or above this a group counts as "fed"

  var TAU_POOL = { fructan: 9, starch: 10, pectin: 9, glucan: 9, poly: 9, live: 8, fat: 9, sugar: 4 };
  var TAU_UP = 3.2, TAU_DOWN = 6.5;
  var TAU_HEALTH = 9;

  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function sat(x, k) { return x / (x + k); }
  function approach(cur, target, dt, tau) { return cur + (target - cur) * (1 - Math.exp(-dt / tau)); }

  function createSim() {
    var s = {
      time: 0,
      pools: { fructan: 0.36, starch: 0.36, pectin: 0.36, glucan: 0.36, poly: 0.26, live: 0.15, fat: 0.55, sugar: 0 },
      a: {}, target: {},
      M: 0.62,  // mucus barrier thickness, 0 to 1
      B: 0.5,   // butyrate output, 0 to 1
      I: 0.05,  // inflammation, 0 to 1
      D: 0.8,   // diversity (effective number of groups / 8)
      rich: 8,  // groups above the quiet line
      fed: 8,   // groups at or above the fed line. This is what health rewards.
      div: 1,   // the same idea as a smooth 0 to 1 score
      starve: 0, // 1 = no fiber at all for the microbes
      hunger: 0, // 1 = the runner's own stomach is empty. Set by the game.
      stuffed: 0, // 1 = the runner ate far past full. Set by the game.
      ox: 0,     // oxygen leaking from the gut lining into the gut, 0 to 1
      H: 70, Ht: 70,
      pending: []
    };

    function targets() {
      var P = s.pools, a = s.a, K = 0.8;
      var fiber = P.fructan + P.starch + P.pectin + P.glucan;
      var F = sat(fiber, 1.2);
      s.starve = 1 - sat(fiber, 0.45);
      var t = s.target;
      t.bifido = 0.08 + 0.95 * sat(P.fructan, K) + 0.25 * sat(P.starch, K);
      t.bromii = 0.07 + 1.05 * sat(P.starch, K);
      // Bacteroides digests many fibers, and persists on host mucus when fiber is missing.
      t.bacteroides = 0.28 + 0.72 * sat(0.6 * P.pectin + 0.6 * P.glucan + 0.4 * P.fructan, 0.6) + 0.10 * s.starve;
      // Roseburia uses beta-glucan, and cross-feeds on starch that Ruminococcus opens up.
      t.roseburia = 0.05 + 0.75 * sat(P.glucan, K) +
        0.45 * sat(P.starch, K) * (0.4 + 0.6 * Math.min(1, a.bromii || 0.5));
      // Faecalibacterium uses pectin, cross-feeds on acetate from Bifidobacterium,
      // and drops when the gut is inflamed.
      t.faecali = (0.05 + 0.75 * sat(P.pectin, K) +
        0.45 * Math.min(1, a.bifido || 0.5) * sat(P.fructan + P.starch, 1.0)) * (1 - 0.45 * s.I);
      // Akkermansia lives in mucus. Less mucus, less home.
      t.akk = (0.26 + 0.75 * sat(P.poly, 0.7) + 0.12 * s.starve) * (0.35 + 0.65 * s.M);
      t.lacto = 0.03 + 1.0 * sat(P.live, 0.8);
      t.bilophila = clamp(0.12 + 1.15 * sat(P.fat, 0.9) - 0.22 * F, 0.14, 1.3);
      return F;
    }

    function indices() {
      var a = s.a, sum = 0, i, id;
      for (i = 0; i < TAXA.length; i++) sum += a[TAXA[i].id];
      var Hs = 0, rich = 0, fed = 0, credit = 0;
      for (i = 0; i < TAXA.length; i++) {
        id = TAXA[i].id;
        var p = a[id] / sum;
        if (p > 0) Hs -= p * Math.log(p);
        if (a[id] >= QUIET) rich++;
        // Bilophila is a resident that needs no feeding, so it always counts.
        if (a[id] >= FED || id === 'bilophila') fed++;
        // Health credit ramps up as a group nears the fed line, so there is no cliff.
        if (id !== 'bilophila') credit += clamp((a[id] - 0.18) / 0.22, 0, 1);
      }
      s.div = credit / (TAXA.length - 1);
      s.D = Math.exp(Hs) / TAXA.length;
      s.rich = rich;
      s.fed = fed;
    }

    function healthTarget() {
      // Diversity here means: how many of the seven fiber-fed groups have enough to eat.
      return 100 * clamp(0.06 + 0.38 * s.div + 0.26 * s.B + 0.30 * s.M - 0.36 * s.I - 0.28 * s.hunger - 0.45 * s.stuffed, 0.03, 1);
    }

    // Start at equilibrium for the starting pools.
    var i, k;
    for (i = 0; i < TAXA.length; i++) s.a[TAXA[i].id] = 0.5;
    for (k = 0; k < 6; k++) { targets(); for (i = 0; i < TAXA.length; i++) s.a[TAXA[i].id] = s.target[TAXA[i].id]; }
    indices();
    s.B = clamp((s.a.faecali * 0.55 + s.a.roseburia * 0.45) * 1.25, 0, 1);
    s.Ht = healthTarget();
    s.H = s.Ht;

    s.eat = function (food, delay, mult) {
      s.pending.push({ n: food.n, t: delay || 0, m: mult || 1 });
    };

    s.step = function (dt) {
      var i, k, id;
      s.time += dt;
      for (i = s.pending.length - 1; i >= 0; i--) {
        var p = s.pending[i];
        p.t -= dt;
        if (p.t <= 0) {
          for (k in p.n) s.pools[k] += p.n[k] * p.m;
          s.pending.splice(i, 1);
        }
      }
      for (k in s.pools) s.pools[k] *= Math.exp(-dt / TAU_POOL[k]);

      var F = targets();
      for (i = 0; i < TAXA.length; i++) {
        id = TAXA[i].id;
        var T = s.target[id];
        s.a[id] = approach(s.a[id], T, dt, T > s.a[id] ? TAU_UP : TAU_DOWN);
      }

      // Butyrate needs both the makers and something to ferment.
      var Bt = clamp((s.a.faecali * 0.55 + s.a.roseburia * 0.45) * (0.35 + 0.65 * F) * 1.7, 0, 1);
      s.B = approach(s.B, Bt, dt, 3);

      // Mucus: butyrate fuels the lining that makes it. Starved microbes eat it.
      var regen = 0.05 * (0.3 + 0.7 * s.B);
      var erosion = 0.062 * s.starve * s.starve * (0.5 + 0.5 * (s.a.bacteroides + s.a.akk)) +
        0.04 * Math.max(0, s.a.bilophila - 0.3);
      s.M = clamp(s.M + (regen * (1 - s.M) - erosion * s.M) * dt, 0.04, 1);

      // Fermented foods lowered inflammation markers in people (Wastyk 2021).
      var It = clamp(0.95 * Math.max(0, 0.62 - s.M) + 0.7 * Math.max(0, s.a.bilophila - 0.3) +
        0.15 * sat(s.pools.sugar, 1) - 0.15 * s.B - 0.12 * sat(s.pools.live, 0.8), 0, 1);
      s.I = approach(s.I, It, dt, 7);
      // The lining burns butyrate with oxygen, which keeps the gut oxygen-poor.
      // With little butyrate, or with inflammation, oxygen leaks into the gut
      // (Byndloss 2017, Litvak 2018). Oxygen-sensitive groups then struggle.
      s.ox = approach(s.ox, clamp(1.15 - 1.5 * s.B + 0.6 * s.I, 0, 1), dt, 4);

      indices();
      s.Ht = healthTarget();
      // Health is slow to build and a little quicker to lose.
      s.H = approach(s.H, s.Ht, dt, s.Ht > s.H ? TAU_HEALTH * 1.5 : TAU_HEALTH);
    };

    return s;
  }

  var FOOD_BY_ID = {};
  FOODS.forEach(function (f) { FOOD_BY_ID[f.id] = f; });
  var TAXON_BY_ID = {};
  TAXA.forEach(function (t) { TAXON_BY_ID[t.id] = t; });

  return {
    NUTRIENTS: NUTRIENTS, FOODS: FOODS, TAXA: TAXA, QUIET: QUIET, FED: FED,
    FOOD_BY_ID: FOOD_BY_ID, TAXON_BY_ID: TAXON_BY_ID,
    createSim: createSim, clamp: clamp
  };
});
