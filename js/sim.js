/*
 * Gut model. Pure logic, no drawing.
 *
 * Three layers of lag make effects cumulative, not instant:
 *   food -> nutrient pools in the colon (decay over ~1 game day)
 *   pools -> microbe abundances (rise and fall over a few seconds)
 *   microbes -> butyrate, mucus barrier, inflammation -> health (slowest)
 *
 * All food and microbe facts live in NUTRIENTS, FOODS and TAXA below so the
 * lab can review them in one place. The score, the food amounts, the "fed"
 * line and the timescale are game rules. No study validates their numbers.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GutSim = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Every claim carries its evidence. ev: human | mouse | culture | review | food | rule.
  // "food" means a plain fact about what a food contains. "rule" means a game rule,
  // not a finding. src points at REFS below.
  var EVIDENCE = { human: 'Human study', mouse: 'Mouse study', culture: 'Lab culture', review: 'Review', food: 'Food composition', rule: 'Game rule' };
  var REFS = {
    sender: { label: 'Sender 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/27541692/' },
    david: { label: 'David 2014', url: 'https://pubmed.ncbi.nlm.nih.gov/24336217/' },
    desai: { label: 'Desai 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/27863247/' },
    sonnenburg: { label: 'Sonnenburg 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/26762459/' },
    wastyk: { label: 'Wastyk 2021', url: 'https://pubmed.ncbi.nlm.nih.gov/34256014/' },
    ze: { label: 'Ze 2012', url: 'https://pubmed.ncbi.nlm.nih.gov/22343308/' },
    devkota: { label: 'Devkota 2012', url: 'https://pubmed.ncbi.nlm.nih.gov/22722865/' },
    vandeputte: { label: 'Vandeputte 2017', url: 'https://pubmed.ncbi.nlm.nih.gov/28213610/' },
    lopez: { label: 'Lopez-Siles 2012', url: 'https://pubmed.ncbi.nlm.nih.gov/22101049/' },
    roopchand: { label: 'Roopchand 2015', url: 'https://pubmed.ncbi.nlm.nih.gov/25845659/' },
    byndloss: { label: 'Byndloss 2017', url: 'https://pubmed.ncbi.nlm.nih.gov/28798125/' },
    litvak: { label: 'Litvak 2018', url: 'https://pubmed.ncbi.nlm.nih.gov/30498100/' },
    mazmanian: { label: 'Mazmanian 2008', url: 'https://pubmed.ncbi.nlm.nih.gov/18509436/' },
    everard: { label: 'Everard 2013', url: 'https://pubmed.ncbi.nlm.nih.gov/23671105/' },
    sokol: { label: 'Sokol 2008', url: 'https://pubmed.ncbi.nlm.nih.gov/18936492/' },
    sheridan: { label: 'Sheridan 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/28348841/' },
    belenguer: { label: 'Belenguer 2006', url: 'https://pubmed.ncbi.nlm.nih.gov/16672507/' }
  };

  // teach = what the tutorial says the first time you eat this kind of food.
  // feeds = the groups the tutorial points at.
  var NUTRIENTS = {
    fructan: { name: 'Inulin-type fructans', color: '#FFE08A', feeds: ['bifido'], ev: 'human', src: 'vandeputte',
      teach: 'Your own enzymes cannot break this fiber down. Many bifidobacteria can. Watch them multiply.' },
    starch: { name: 'Resistant starch', color: '#F3EEE3', feeds: ['bromii', 'roseburia'], ev: 'culture', src: 'ze',
      teach: 'Ruminococcus bromii opens resistant starch up. Others, like Roseburia, share the pieces and make butyrate.' },
    pectin: { name: 'Pectin', color: '#9BE7A8', feeds: ['faecali', 'bacteroides'], ev: 'culture', src: 'lopez',
      teach: 'Pectin can feed several microbes, including some Faecalibacterium strains that make butyrate.' },
    glucan: { name: 'Beta-glucan', color: '#7FE3E0', feeds: ['roseburia', 'bacteroides'], ev: 'culture', src: 'sheridan',
      teach: 'Several gut microbes can ferment beta-glucan, including some butyrate producers.' },
    poly: { name: 'Polyphenols', color: '#B79CFF', feeds: ['akk'], ev: 'mouse', src: 'roopchand',
      teach: 'Polyphenols are plant compounds. In some mouse studies, polyphenol-rich diets came with more Akkermansia.' },
    live: { name: 'Live microbes', color: '#C9F27B', feeds: ['lacto'], ev: 'human', src: 'david',
      teach: 'Fermented foods with live cultures bring microbes that visit your gut for a while, then move on.' },
    fat: { name: 'Saturated fat', color: '#FFC14D', feeds: ['bilophila'], ev: 'mouse', src: 'devkota',
      teach: 'In mouse studies, some saturated fats changed bile acids in ways that favored Bilophila.' },
    sugar: { name: 'Added sugar', color: '#FFFFFF', feeds: [], ev: 'food', src: null,
      teach: 'Sugar is mostly absorbed in the small intestine. It brings no dietary fiber for colon microbes.' },
    // Not a pool. Only the lesson for foods that carry several fibers at once.
    mixed: { name: 'Mixed fibers', color: '#9BE7A8', feeds: ['bacteroides'], ev: 'mouse', src: 'desai',
      teach: 'A mixture of fibers. Different microbes each take a share. Many Bacteroides species can use several of them.' }
  };

  // n     = how much of each nutrient reaches the colon in this model (0 to 1). Illustrative, not measured.
  // fill  = how much room the food takes on the stomach meter (out of 100). A game rule.
  // feeds = the group shown on the food's badge. It is the group that gains most in the model.
  var FOODS = [
    { id: 'onion', name: 'Onion', kind: 'plant', key: 'fructans', fill: 6, feeds: 'bifido', ev: 'human', src: 'vandeputte',
      n: { fructan: 1.0 },
      fact: 'Onion contains fructans that some bifidobacteria can use.' },
    { id: 'banana', name: 'Green banana', kind: 'plant', key: 'resistant starch', fill: 12, feeds: 'bromii', ev: 'culture', src: 'ze',
      n: { starch: 0.9, fructan: 0.15 },
      fact: 'Green banana contains resistant starch that some gut microbes can break down.' },
    { id: 'oats', name: 'Oats', kind: 'plant', key: 'beta-glucan', fill: 13, feeds: 'roseburia', ev: 'culture', src: 'sheridan',
      n: { glucan: 1.0, starch: 0.25 },
      fact: 'Oat beta-glucan can be fermented by several gut microbes, including some butyrate producers.' },
    { id: 'beans', name: 'Beans', kind: 'plant', key: 'resistant starch', fill: 14, feeds: 'bromii', ev: 'culture', src: 'ze',
      n: { starch: 0.8, fructan: 0.35 },
      fact: 'Beans provide resistant starch and other fibers for a community of microbes.' },
    { id: 'apple', name: 'Apple', kind: 'plant', key: 'pectin', fill: 9, feeds: 'faecali', ev: 'culture', src: 'lopez',
      n: { pectin: 1.0, poly: 0.3 },
      fact: 'Apple pectin can feed several microbes, including some Faecalibacterium strains.' },
    { id: 'broccoli', name: 'Broccoli', kind: 'plant', key: 'mixed fibers', fill: 7, feeds: 'bacteroides', main: 'mixed', ev: 'mouse', src: 'desai',
      n: { pectin: 0.4, glucan: 0.3, fructan: 0.3, poly: 0.15 },
      fact: 'Broccoli brings a mixture of fibers that different microbes can use.' },
    { id: 'berries', name: 'Blueberries', kind: 'plant', key: 'polyphenols', fill: 7, feeds: 'akk', ev: 'mouse', src: 'roopchand',
      n: { poly: 1.0, pectin: 0.25 },
      fact: 'Berries contain polyphenols. Some mouse studies link polyphenol-rich diets with more Akkermansia.' },
    { id: 'yogurt', name: 'Yogurt', kind: 'ferment', key: 'live cultures', fill: 10, feeds: 'lacto', ev: 'human', src: 'david',
      n: { live: 1.0 },
      fact: 'Yogurt with live cultures brings microbes that may pass through your gut.' },
    { id: 'kimchi', name: 'Kimchi', kind: 'ferment', key: 'live cultures', fill: 6, feeds: 'lacto', ev: 'human', src: 'wastyk',
      n: { live: 0.8, pectin: 0.3 },
      fact: 'Kimchi that has not been heat-treated can contain live microbes, along with plant fiber.' },
    { id: 'burger', name: 'Cheeseburger', kind: 'junk', key: 'saturated fat', fill: 30, feeds: 'bilophila', ev: 'mouse', src: 'devkota',
      n: { fat: 1.0 },
      fact: 'Some diets high in saturated fat change bile acids in ways that favor Bilophila.' },
    { id: 'fries', name: 'Fries', kind: 'junk', key: 'added fat', fill: 22, feeds: 'bilophila', ev: 'food', src: null,
      n: { fat: 0.7, starch: 0.2 },
      fact: 'Fries contain potato fiber and added fat. Portion size and preparation matter.' },
    { id: 'soda', name: 'Soda', kind: 'junk', key: 'added sugar', fill: 14, feeds: null, ev: 'food', src: null,
      n: { sugar: 1.0 },
      fact: 'Regular soda provides added sugar but no dietary fiber for colon microbes.' },
    { id: 'donut', name: 'Donut', kind: 'junk', key: 'sugar and fat', fill: 22, feeds: 'bilophila', ev: 'food', src: null,
      n: { sugar: 0.7, fat: 0.6, starch: 0.05 },
      fact: 'Donuts usually provide little fiber alongside added sugar and fat.' }
  ];

  // name    = the short scientific name used in play.
  // species = the precise organism the evidence is about. Used on the science page.
  // short   = the character's nickname.
  // needs   = foods to try when the group runs low in this model. Always more than one.
  var TAXA = [
    { id: 'bifido', name: 'Bifidobacterium', species: 'Bifidobacterium (many species)', short: 'Bifido', color: '#4C8DF0',
      eats: ['fructan', 'starch'], ev: 'human', src: 'vandeputte', src2: 'belenguer',
      role: 'Many bifidobacteria can use inulin-type fructans. They make acetate and lactate that other microbes use.',
      needs: 'onion or beans' },
    { id: 'bromii', name: 'Ruminococcus', species: 'Ruminococcus bromii', short: 'Rumino', color: '#9A72E8',
      eats: ['starch'], ev: 'culture', src: 'ze',
      role: 'A keystone species for resistant starch. It opens the starch up so that other microbes can share it.',
      needs: 'green banana or beans' },
    { id: 'bacteroides', name: 'Bacteroides', species: 'Bacteroides (several species)', short: 'Bacteroides', color: '#19A796',
      eats: ['pectin', 'glucan', 'fructan'], ev: 'mouse', src: 'desai',
      role: 'Different species can break down many complex carbohydrates. Some can also use mucus sugars.',
      needs: 'broccoli, oats or apple' },
    { id: 'roseburia', name: 'Roseburia', species: 'Roseburia (some species)', short: 'Roseburia', color: '#4CAF6A',
      eats: ['glucan', 'starch'], ev: 'culture', src: 'sheridan', src2: 'belenguer',
      role: 'Butyrate producers. Some species can use beta-glucan, and they share starch that others open up.',
      needs: 'oats, beans or green banana' },
    { id: 'faecali', name: 'Faecalibacterium', species: 'Faecalibacterium prausnitzii', short: 'Faecali', color: '#F2B21F',
      eats: ['pectin'], ev: 'culture', src: 'lopez', src2: 'sokol',
      role: 'A butyrate producer. Many strains can use pectin. It is often less abundant in some inflammatory conditions.',
      needs: 'apple, broccoli or onion' },
    { id: 'akk', name: 'Akkermansia', species: 'Akkermansia muciniphila', short: 'Akkermansia', color: '#F06CA0',
      eats: ['poly'], ev: 'mouse', src: 'everard',
      role: 'Uses mucin, the main part of mucus, as its food. In one mouse study, giving it thickened the mucus layer. More is not always better.',
      needs: 'berries or apple' },
    { id: 'lacto', name: 'Lactobacillus', species: 'Lactobacillus and other food microbes', short: 'Lacto', color: '#9CCB3B',
      eats: [], ev: 'human', src: 'david',
      role: 'Arrives with some fermented foods and mostly passes through. Not every product carries live cultures.',
      needs: 'yogurt or kimchi' },
    { id: 'bilophila', name: 'Bilophila', species: 'Bilophila wadsworthia', short: 'Bilophila', color: '#F2743A',
      eats: ['fat'], ev: 'mouse', src: 'devkota',
      role: 'A normal resident. In mice, a milk-fat diet changed bile acids in ways that let it expand. It is not a group to feed.',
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
      fed: 7,   // of the seven food-supported groups, how many are at or above the fed line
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
        // Seven groups can be supported by food. Bilophila is not a target, so it is not counted.
        if (id !== 'bilophila' && a[id] >= FED) fed++;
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
      s.ox = approach(s.ox, clamp(1.0 - 1.6 * s.B + 0.6 * s.I, 0, 1), dt, 4);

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
    NUTRIENTS: NUTRIENTS, FOODS: FOODS, TAXA: TAXA, QUIET: QUIET, FED: FED, REFS: REFS, EVIDENCE: EVIDENCE,
    FOOD_BY_ID: FOOD_BY_ID, TAXON_BY_ID: TAXON_BY_ID,
    createSim: createSim, clamp: clamp
  };
});
