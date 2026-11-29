// Headless check of the gut model. Run: node tools/tune.js
const { createSim, FOODS, TAXA } = require('../js/sim.js');

const plants = FOODS.filter(f => f.kind !== 'junk');
const junk = FOODS.filter(f => f.kind === 'junk');
const byId = id => FOODS.find(f => f.id === id);

const strategies = {
  'varied plants, 1 per 2.5s': i => plants[i % plants.length],
  'varied plants, 1 per 5s  ': i => (i % 2 ? null : plants[(i / 2) % plants.length]),
  'half plants, half junk   ': i => (i % 2 ? junk[(i >> 1) % junk.length] : plants[(i >> 1) % plants.length]),
  'onion only               ': () => byId('onion'),
  'yogurt only              ': () => byId('yogurt'),
  'junk only                ': i => junk[i % junk.length],
  'eat nothing              ': () => null,
  'junk 4 days, then plants ': i => (i < 18 ? junk[i % junk.length] : plants[i % plants.length])
};

for (const [name, pick] of Object.entries(strategies)) {
  const s = createSim();
  let i = 0, next = 1, line = [];
  for (let t = 0; t < 79; t += 1 / 30) {
    if (t >= next && t < 77) { const f = pick(i++); if (f) s.eat(f, 1); next += 2.5; }
    s.step(1 / 30);
    if (Math.abs((t % 11) - 10.9) < 1 / 60) line.push(Math.round(s.H));
  }
  const ab = TAXA.map(t => t.short.slice(0, 4) + ' ' + s.a[t.id].toFixed(2)).join('  ');
  console.log(`${name} H by day: ${line.join(' ')} | D ${s.D.toFixed(2)} rich ${s.rich} B ${s.B.toFixed(2)} M ${s.M.toFixed(2)} I ${s.I.toFixed(2)}`);
  console.log('    ' + ab);
}
