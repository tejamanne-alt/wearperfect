/* Clothes made from someone's own sizes: node tests/own.test.js
   Reading size charts, checking stored records, and what the cloth does to the fit and the shape. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const WP = require('../js/body.js');
['fit', 'clothes', 'extras', 'figure', 'tailor'].forEach(n => require('../js/' + n + '.js'));
for (const name of ['male', 'female']) {
  const b = Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, '../models', name + '.json'))).mesh, 'base64');
  WP.addFigure(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
const own = (kind, cloth, sizes, more) => WP.makeGarment(Object.assign({ id: 'own_t', kind, cloth, person: 'female', sizes: sizes.map((s, i) => Object.assign({ size: 'S' + i }, s)) }, more));
const near = (a, b, by, what) => assert(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);

/* ---------- Reading a size chart as people paste it ---------- */
const read = (text, kind) => WP.readChart(text, kind);
assert.deepStrictEqual(read('Size\tChest\tLength\nS\t92\t68\nM\t98\t70', 'tee').rows, [{ size: 'S', chest: 92, length: 68 }, { size: 'M', chest: 98, length: 70 }]);
assert.deepStrictEqual(read('Size | S | M\nBust | 88 | 94\nWaist | 70 | 76', 'dress').rows, [{ size: 'S', chest: 88, waist: 70 }, { size: 'M', chest: 94, waist: 76 }], 'sizes across the top');
near(read('Size,Waist,Hip\nM,34 1/2",42"', 'jeans').rows[0].waist, 34.5, 1e-9, 'fractions of an inch');
assert.strictEqual(read('Size,Waist,Hip\nM,34 1/2",42"', 'jeans').unit, 'in');
near(read('Size  Chest\nM  96-101', 'shirt').rows[0].chest, 98.5, 1e-9, 'a range is read as its middle');
for (const junk of ['', 'hello', 'Size\nM', '\t\t\n\n', 'M L XL', '<b>Size</b>', 'x'.repeat(8000)]) assert.strictEqual(read(junk, 'tee'), null, 'not a chart: ' + junk.slice(0, 20));

/* ---------- Records that come back from storage ---------- */
const good = { id: 'own_a1', kind: 'tee', cloth: 'jersey', color: '#5b8fd0', name: 'Mine', person: 'male', sizes: [{ size: 'M', chest: 104, length: 70 }] };
assert(WP.cleanSpec(good));
for (const bad of [null, 7, 'x', {}, { ...good, id: 'tee' }, { ...good, id: 'own_<b>' }, { ...good, kind: 'hat' }, { ...good, kind: 'constructor' }, { ...good, sizes: 'M' }, { ...good, sizes: [] }, { ...good, sizes: [null, { size: 'M' }] }, { ...good, sizes: [{ size: 'M', length: 70 }] }, { ...good, sizes: [{ size: 'M', chest: NaN }] }, { ...good, sizes: [{ size: 'M', chest: 9e9 }] }])
  assert.strictEqual(WP.cleanSpec(bad), null, 'refused: ' + JSON.stringify(bad));
const mended = WP.cleanSpec({ ...good, cloth: 'gold', color: 'url(x)', name: 'n'.repeat(400), sizes: [{ size: 'M', chest: 104, waist: 'x' }, { size: 'M', chest: 90 }] });
assert(WP.CLOTHS.some(c => c.id === mended.cloth) && /^#[0-9a-f]{6}$/i.test(mended.color) && mended.name.length <= 40 && mended.sizes.length === 1 && mended.sizes[0].waist === undefined);
assert.deepStrictEqual(WP.cleanSpec(WP.cleanSpec(good)), WP.cleanSpec(good), 'checking twice changes nothing');

/* ---------- Sizes that were not given are drawn but never judged ---------- */
const body = WP.template('HUM_F_02').defaults;
const partly = own('tee', 'jersey', [{ chest: 104, length: 66 }]);
assert(partly.guessed.includes('hip') && !partly.guessed.includes('chest'));
assert(WP.evaluate(partly, 'S0', body, 'female').zones.every(z => !partly.guessed.includes(z.zone)), 'a guess is not judged');
const people = own('shirt', 'cotton', [{ chest: body.bust, waist: body.waist, hip: body.hip }], { of: 'body' });
assert(['good', 'loose'].includes(WP.evaluate(people, 'S0', body, 'female').worst), 'a chart of people leaves room in the clothes');

/* ---------- The cloth decides ---------- */
const verdict = cloth => WP.evaluate(own('longtee', cloth, [{ chest: body.bust - 8, length: 66 }]), 'S0', body, 'female').zones.find(z => z.zone === 'chest').state;
assert.strictEqual(verdict('cotton'), 'wont'); assert.strictEqual(verdict('leather'), 'wont');
assert(verdict('sport') !== 'wont' && verdict('jersey') !== 'wont', 'stretch lets a small size go on');
for (const k of WP.KINDS) assert(WP.roomFor(k.id, 'sport')[k.ask[0]][0] < WP.roomFor(k.id, 'cotton')[k.ask[0]][0], k.id + ': stretch needs less room');

/* Every kind in very different cloths, on small and large bodies: whole, and never larger than its chart. */
const spread = parts => { let far = 0, low = 1e9; parts.forEach(p => { for (let i = 0; i < p.pos.length; i += 3) { assert(isFinite(p.pos[i]) && isFinite(p.pos[i + 1]) && isFinite(p.pos[i + 2]), p.name + ' has a point that is not a number'); if (p.pos[i + 1] < low) low = p.pos[i + 1]; } }); parts.forEach(p => { for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i + 1] < low + 2) far = Math.max(far, Math.abs(p.pos[i])); }); return far; };
let made = 0;
for (const code of ['HUM_F_01', 'HUM_F_06', 'HUM_M_02', 'HUM_M_06']) {
  const t = WP.template(code), figure = t.presentation, s = WP.onFigure(t, t.defaults);
  for (const k of WP.KINDS) for (const cloth of ['silk', 'leather']) {
    const g = WP.makeGarment({ id: 'own_t', kind: k.id, cloth, person: figure, sizes: [Object.assign({ size: 'M' }, WP.usualFor(k.id, cloth, figure, t.defaults))] });
    const parts = WP.buildGarment(g, 'M', s, figure, {});
    assert(parts.length > 2, `${code} ${k.id} ${cloth} has its parts`); spread(parts); made++;
  }
}
/* The same skirt: leather stands out at the hem, silk falls into folds, and both use the cloth on the chart. */
const t = WP.template('HUM_F_02'), s = WP.onFigure(t, t.defaults), flared = { waist: 80, hip: 112, length: 62, hem: 170 };
const hem = cloth => { const built = WP.buildGarment(own('skirt', cloth, [flared]), 'S0', s, 'female', {}); return { wide: spread(built), round: built.girthAt }; };
const silk = hem('silk'), leather = hem('leather');
assert(leather.wide > silk.wide + 2, `leather stands out more: ${leather.wide} against ${silk.wide}`);

const cloth = (parts, y) => {   /* how much cloth goes round at one height, along every fold */
  let sum = 0;
  parts.filter(p => /_(front|back)$/.test(p.name)).forEach(p => { for (let i = 0; i < p.idx.length; i += 3) {
    const cut = [];
    for (let e = 0; e < 3; e++) { const a = p.idx[i + e] * 3, b = p.idx[i + (e + 1) % 3] * 3, ya = p.pos[a + 1] - y, yb = p.pos[b + 1] - y; if (ya > 0 !== yb > 0) { const k = ya / (ya - yb); cut.push([p.pos[a] + (p.pos[b] - p.pos[a]) * k, p.pos[a + 2] + (p.pos[b + 2] - p.pos[a + 2]) * k]); } }
    if (cut.length === 2) sum += Math.hypot(cut[0][0] - cut[1][0], cut[0][1] - cut[1][1]);
  } });
  return sum;
};
for (const c of ['silk', 'jersey', 'cotton', 'leather']) {
  const parts = WP.buildGarment(own('skirt', c, [flared]), 'S0', s, 'female', {}); let low = 1e9;
  parts.forEach(p => { for (let i = 1; i < p.pos.length; i += 3) low = Math.min(low, p.pos[i]); });
  near(cloth(parts, low + 0.3), flared.hem, 1, c + ' uses the cloth on the chart at the hem');
}

/* A jacket is cut to go round what is worn under it. */
const shirt = WP.buildGarment(own('shirt', 'cotton', [{ chest: 112, waist: 104, hip: 114, length: 70 }]), 'S0', s, 'female', {});
const jacket = opts => WP.buildGarment(own('jacket', 'wool', [{ chest: 116, waist: 108, hip: 116, length: 66 }]), 'S0', s, 'female', opts);
const y = WP.frame(s, 'female').y.waist, over = jacket({ layer: 1, under: shirt.girthAt, inside: [shirt.outline], underArm: shirt.armGirthAt });
assert(over.girthAt(y) > shirt.girthAt(y), 'the jacket goes round the shirt');
console.log(`own clothes checks passed (${made} garments built)`);
