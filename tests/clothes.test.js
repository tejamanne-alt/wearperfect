/* Clothes cut on the real figures: whole, no more cloth than their size chart allows, and skin hidden under them. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const WP = require('../js/body.js'); ['fit', 'clothes', 'extras', 'figure', 'tailor'].forEach(n => require('../js/' + n + '.js'));
for (const name of ['male', 'female']) {
  const b = Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, '../models', name + '.json'))).mesh, 'base64');
  WP.addFigure(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

const line = (parts, y) => {   // how much cloth there is round the body at one height
  let sum = 0;
  parts.filter(p => /_(front|back|placket|panel\d\d|waistband)$/.test(p.name)).forEach(p => {
    for (let t = 0; t < p.idx.length; t += 3) {
      const cut = [];
      for (let e = 0; e < 3; e++) {
        const a = p.idx[t + e] * 3, b = p.idx[t + (e + 1) % 3] * 3, ya = p.pos[a + 1] - y, yb = p.pos[b + 1] - y;
        if (ya > 0 !== yb > 0) { const k = ya / (ya - yb); cut.push([p.pos[a] + (p.pos[b] - p.pos[a]) * k, p.pos[a + 2] + (p.pos[b + 2] - p.pos[a + 2]) * k]); }
      }
      if (cut.length === 2) sum += Math.hypot(cut[0][0] - cut[1][0], cut[0][1] - cut[1][1]);
    }
  });
  return sum;
};
const lowest = parts => Math.min(...parts.map(p => { let low = 1e9; for (let i = 1; i < p.pos.length; i += 3) low = Math.min(low, p.pos[i]); return low; }));
let most = 0, open = 0;
for (const t of WP.TEMPLATES) {
  const sex = t.presentation, s = WP.onFigure(t, t.defaults), f = WP.frame(s, sex), body = WP.buildBody(s, sex, {}).parts;
  for (const g of WP.GARMENTS) {
    if (!g.sizes[sex]) continue;
    const hems = [], sizes = Object.keys(g.sizes[sex]), best = WP.recommendSize(g, t.defaults, sex).best.size;
    for (const z of new Set([sizes[0], best, sizes[sizes.length - 1]])) {
      const label = `${t.code} ${g.id} ${z}`, parts = WP.buildGarment(g, z, s, sex, {}), gm = g.sizes[sex][z];
      assert(parts.length > 3, label + ' has pieces missing');
      hems.push(lowest(parts));
      for (const p of parts) {
        const n = p.pos.length / 3;
        assert(p.pos.every(Number.isFinite) && p.nor.every(Number.isFinite), `${label} ${p.name} has NaN`);
        assert(p.colors.length === n && p.uv.length === n * 2 && p.idx.every(i => i < n), `${label} ${p.name} does not add up`);
      }
      // a garment never grows to fit: there is no more cloth than its chart and its stretch allow
      for (const k of ['waist', 'hip']) {
        const low = g.id === 'jeans' && k === 'waist' ? 4 : 0, here = o => o.waist + (o.hip - o.waist) * (k === 'hip' ? 1 : low / (f.y.waist - f.y.hip)), all = here(gm) * (1 + g.stretch);
        if (here(t.defaults) <= all) continue;   // it goes round
        const more = line(parts, f.y[k] - low) / all;
        most = Math.max(most, more); open++;
        assert(more < 1.05, `${label} ${k}: ${(more * 100).toFixed(0)}% of the cloth there is`);
      }
      // what the clothes cover is not drawn, and the face, hands and feet always are
      const shown = WP.tucked(body, [parts.covers]).find(p => p.figure), whole = body.find(p => p.figure);
      assert(shown.idx.length < whole.idx.length, label + ' hides no skin');
      assert(!parts.covers(0, f.y.neck + 8, 5, 0) && !parts.covers(f.legAt(5).x, 4, 5, 0), label + ' hides the face or the feet');
    }
    if (g.id !== 'jeans') assert(hems[0] >= hems[hems.length - 1], `${t.code} ${g.id}: a bigger size is not longer`);
  }
}
assert(open > 20, 'too few garments were too small to test that');
// while a slider moves, the clothes go along with the skin
const t = WP.template('HUM_M_02'), at = m => WP.onFigure(t, m), wide = WP.applyChange(t.defaults, 'waist', t.defaults.waist + 8);
const body = WP.buildBody(at(t.defaults), 'male', {}).parts, later = WP.buildBody(at(wide), 'male', {}).parts;
const tee = WP.buildGarment(WP.garment('tee'), 'L', at(t.defaults), 'male', {}), go = WP.follower(body, tee, WP.tucked(body, [tee.covers]));
const y = WP.frame(at(t.defaults), 'male').y.waist, grown = line(go.clothes(later), y) - line(tee, y);
assert(line(go.clothes(body), y) === line(tee, y) && grown > 4 && grown < 12, 'the T-shirt follows the waist by ' + grown.toFixed(1));
assert(go.body(later).find(p => p.figure).idx.length < later.find(p => p.figure).idx.length);
console.log(`clothes on the real figures passed (most cloth against its chart ${(most * 100).toFixed(0)}%)`);
