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

/* ---------- Charts as real shops write them ---------- */
const first = (text, kind, unit) => WP.readChart(text, kind, unit).rows[0];
const inCm = (text, kind, who, how) => WP.fromChart(WP.readChart(text, kind, how.unit), kind, who, Object.assign({ of: 'cloth', flat: false }, how));
/* both units in one cell, or in two columns: the chosen one is taken */
const two = 'Size\tChest\tLength\nS\t20.5" (52.0 cm)\t26" (66.0 cm)\nM\t21 1/2" (54.5cm)\t27" (68.5cm)';
assert.deepStrictEqual(read(two, 'tee').rows[0], { size: 'S', chest: 52, length: 66 });
assert.deepStrictEqual(WP.readChart(two, 'tee', 'cm').rows[1], { size: 'M', chest: 54.5, length: 68.5 });
assert.deepStrictEqual(WP.readChart(two, 'tee', 'in').rows[1], { size: 'M', chest: 21.5, length: 27 });
/* ranges are how the sizes of people are written; parts of an inch, and sizes such as 8-10, are none */
const ranged = (text, kind) => WP.readChart(text, kind || 'tee').ranges;
assert.strictEqual(ranged('Size\tChest\nS\t81-86\nM\t91 – 97'), true); assert.strictEqual(ranged('Size\tBust (in)\tWaist (in)\n8\t34 to 35\n10\t36 to 37', 'dress'), true);
for (const t of ['Size\tChest\nS\t100\nM\t106', 'Size\tChest (in)\nS\t20-1/2\nM\t21-1/2', 'Size\tChest\tLength\n8-10\t96\t70\n12-14\t102\t72', 'Size\tChest\tWaist\tLength\nS\t100\t60-90\t70\nM\t106\t64-96\t72']) assert.strictEqual(ranged(t), false, t);
assert.strictEqual(WP.readChart(two, 'tee', 'in').unit, 'in'); assert.strictEqual(WP.readChart(two, 'tee', 'cm').unit, 'cm');
for (const cell of ['20.5 / 52', '20.5in/52cm', '52 cm (20.5 in)', '52.0cm / 20.5"', '20.5 (52)', '52 (20.5)', '20-21" (51-53 cm)']) { assert.strictEqual(first('Size\tChest\nM\t' + cell, 'tee', 'in').chest, 20.5, cell); assert.strictEqual(first('Size\tChest\nM\t' + cell, 'tee', 'cm').chest, 52, cell); }
for (const unit of ['in', 'cm']) assert.deepStrictEqual(first('Size\tChest (in)\tChest (cm)\tLength (in)\tLength (cm)\nM\t20.5\t52\t26\t66', 'tee', unit), unit === 'in' ? { size: 'M', chest: 20.5, length: 26 } : { size: 'M', chest: 52, length: 66 });
assert.strictEqual(first('Size\tWaist\nM\t76-81', 'jeans', 'in').waist, 78.5, 'a range is not two units');
/* parts of an inch, however they are written */
for (const [cell, v] of [['18 5/16', 18.3125], ['18-5/16', 18.3125], ['18 1/2"', 18.5], ['18⅛', 18.125], ['18 ⅜', 18.375], ['18⅝"', 18.625], ['18⅞', 18.875], ['18¾', 18.75], ['18 3⁄4', 18.75], ['18 11/32', 18.34375], ['18 1/2 - 19 1/2', 19], ['38-40', 39]]) near(first('Size\tChest\nM\t' + cell, 'tee', 'in').chest, v, 1e-9, cell);
assert.deepStrictEqual(first('Size Chest Length\nM 18 5/16 26 1/2', 'tee', 'in'), { size: 'M', chest: 18.3125, length: 26.5 }, 'with spaces only');
assert.deepStrictEqual(first('Size Chest (cm) Body Length (cm)\nM 52 70', 'tee', 'cm'), { size: 'M', chest: 52, length: 70 });
assert.strictEqual(read('Size\tChest\nM\t18⅜', 'tee').unit, 'in'); assert.strictEqual(read('Size\tChest\nM\t18 5/16', 'tee').unit, 'in'); assert.strictEqual(read('Size\tChest\nM\t52', 'tee').unit, null);
const unitOf = (text, kind, chosen) => WP.guessUnit(WP.readChart(text, kind, chosen), kind, chosen);
for (const chosen of ['in', 'cm']) {
  assert.strictEqual(unitOf('Size\tWaist\tInseam\n34\t36\t32\n36\t38\t32', 'jeans', chosen), 'in', 'a waist of 36 with a leg of 32'); assert.strictEqual(unitOf('Size\tWaist\tInseam\nM\t43\t79', 'jeans', chosen), 'cm');
  assert.strictEqual(unitOf('Size\tBust\tWaist\nS\t34\t27\nM\t36\t29', 'dress', chosen), 'in'); assert.strictEqual(unitOf('Size\tChest\nM\t96', 'tee', chosen), 'cm'); for (const kind of ['tee', 'jeans']) { assert.strictEqual(unitOf('Size\tChest\tWaist\tHips\nM\t39\t33\t39', kind, chosen), 'in'); assert.strictEqual(unitOf('Size\tChest\tWaist\tHips\nM\t99\t84\t99', kind, chosen), 'cm'); } assert.strictEqual(unitOf('Size\tWaist\nM\t40', 'trousers', chosen), chosen, 'it could be either');
  for (const k of WP.KINDS) for (const m of [k.m, k.f]) if (k.id !== 'shorts') for (const by of [1, 2.54]) { const z = m.length ? 'length' : 'inseam'; assert.strictEqual(unitOf(`Size\t${WP.placeOf(k.id, k.ask[0]).name}\t${WP.placeOf(k.id, z).name}\nM\t${m[k.ask[0]] / 2 / by}\t${m[z] / by}`, k.id, chosen), by === 1 ? 'cm' : 'in', k.id); }
}
/* sizes across the top */
const names = (text, kind) => WP.readChart(text, kind).rows.map(r => r.size);
assert.deepStrictEqual(names('Size\t38/M\t40/L\t42/XL\nChest\t42\t44\t46\nLength\t40\t41\t42', 'shirt'), ['38/M', '40/L', '42/XL']);
assert.deepStrictEqual(names('Cotton kurta\t\t\n\tM (38)\tL (40)\nTo fit chest\t38\t40\nChest\t42\t44', 'shirt'), ['M (38)', 'L (40)']);
assert.strictEqual(first('\tM (38)\tL (40)\nTo fit chest\t38\t40\nChest\t42\t44', 'shirt').chest, 42, 'the clothes, not who they are for');
assert.deepStrictEqual(names('US\t0\t2\t4\nUK\t4\t6\t8\nSize\tXS\tS\tM\nBust\t32\t33\t34', 'dress'), ['XS', 'S', 'M']);
assert.deepStrictEqual(names('Size | EU 48 | EU 50\nChest | 104 | 108\nLength | 70 | 71', 'tee'), ['EU 48', 'EU 50']);
assert.strictEqual(read('Chest\t42\t44\t46\nLength\t40\t41\t42', 'tee'), null, 'measurements are never taken for sizes');
/* the plain name wins, wherever it stands */
for (const order of ['Size\tFixed waist sizes\tWaist\tHip\nS\t28\t30\t37', 'Size\tWaist\tFixed waist sizes\tHip\nS\t30\t28\t37', 'Size\tWaist (stretched)\tWaist (relaxed)\tHip\nS\t36\t30\t37']) assert.strictEqual(first(order, 'trousers').waist, 30, order);
assert.strictEqual(first('Size\tSleeve length from shoulder\tCuff width\tChest\nM\t62\t10\t112', 'shirt').sleeve, 62); assert.strictEqual(first('Size\tCuff width\tChest\nM\t10\t112', 'shirt').hip, undefined, 'a cuff is not the bottom edge');
for (const words of ['Body width', 'Width', 'Bust/Chest']) assert.strictEqual(first('Size\tLength\t' + words + '\nM\t70\t53', 'tee').chest, 53, words);
/* a size that is smaller than the one before is questioned, unless the list runs down or starts again */
const falls = (rows, kind) => inCm('Size\tWaist\tHip\n' + rows, kind || 'trousers', 'female', { unit: 'in' }).falls;
assert.deepStrictEqual(falls('S\t30\t37\nM\t28\t39\nL\t34\t41'), { place: 'waist', size: 'M', before: 'S' });
assert.strictEqual(falls('S\t28\t37\nM\t30\t39\nL\t32\t41'), null); assert.strictEqual(falls('XL\t34\t43\nL\t32\t41\nM\t30\t39'), null); assert.strictEqual(falls('S\t28\t37\nM\t30\t39\nS TALL\t28\t37\nM TALL\t30\t39'), null); assert.strictEqual(falls('00\t24\t34\n0\t25\t35\n2\t26\t36'), null);
/* long names, and the order of the chart */
assert.deepStrictEqual(names('Size\tChest\nSmall\t38\nX-Large\t44\nXXX-Large\t50\nExtra Large Tall\t45', 'tee'), ['S', 'XL', '3XL', 'XL TALL']);
const dozen = ['00', '0', '2', '4', '10', '16', '14W'], list_ = WP.makeGarment({ id: 'own_n', kind: 'skirt', cloth: 'cotton', person: 'female', sizes: dozen.map((size, i) => ({ size, waist: 62 + i * 3, length: 60 })) });
assert.deepStrictEqual(WP.sizesOf(list_, 'female'), dozen); assert.deepStrictEqual(WP.recommendSize(list_, WP.template('HUM_F_02').defaults, 'female', 'regular').all.map(r => r.size), dozen, 'sizes stay in the order of the chart');

/* Two sizes with the same letters: both stay, with both names. */
const US = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20], ABC = ['XS', 'XS', 'S', 'S', 'M', 'L', 'XL', 'XL', '1X', '1X', '2X'], BOTH = ABC.map((l, i) => l + ' ' + US[i]), BUST = [32, 33, 34, 35, 36, 38, 40, 42, 44, 46, 48];
const line = (...cells) => cells.flat().join('\t'), once = ABC.map((l, i) => l === ABC[i - 1] ? '' : l), col = rows => rows.join('\n');
const sameBust = (text, wanted, why) => { const r = WP.readChart(text, 'tee', 'in').rows; assert.deepStrictEqual(r.map(x => x.size), wanted, why); assert.deepStrictEqual(r.map(x => x.chest), BUST, why); };
for (const label of ['Alpha', 'Size', 'Letter size', 'Brand']) for (const tag of ['Numeric', 'US', 'Size', 'Women']) {
  sameBust(col([line(tag, US), line(label, ABC), line('Bust', BUST)]), BOTH, tag + ', then ' + label); sameBust(col([line(label, ABC), line(tag, US), line('Bust', BUST)]), BOTH, label + ', then ' + tag);
}
sameBust(col([line(US), line(ABC), line('Bust', BUST)]), BOTH, 'no words in the corner');
sameBust(col([line('US', US), line('', ABC), line('Front rise', BUST.map(v => v / 4)), line('Bust', BUST)]), BOTH, 'an empty corner, and a place that is not known');
sameBust(col([line('US', US), line('Alpha', once), line('Bust', BUST)]), BOTH, 'joined cells that come out empty');
sameBust(col([line('US', US), line('Alpha', [...new Set(ABC)]), line('Bust', BUST)]), US.map(String), 'joined cells that come out as one: the numbers are sure');
sameBust(col([line('Size', 'US', 'Bust')].concat(US.map((n, i) => line(ABC[i], n, BUST[i])))), BOTH, 'down the side');
sameBust(col([line('Size', 'US', 'Bust')].concat(US.map((n, i) => line(once[i], n, BUST[i])))), BOTH, 'down the side, joined cells');
sameBust(col([line('Size', 'Front rise', 'Price', 'Bust', 'EU')].concat(US.map((n, i) => line(ABC[i], 9 + i / 2, 98, BUST[i], 30 + n)))), ABC.map((l, i) => l + ' ' + (30 + US[i])), 'only names are joined');
sameBust(col([line('US', 'Size', 'Bust')].concat(US.map((n, i) => line(n, ABC[i], BUST[i])))), US.map(String), 'the first names are enough');
const plus = WP.readChart(col([line('Size', 'US', 'Bust'), line('XL', 12, 40), line('XL', 14, 42), line('Size', 'US', 'Bust'), line('XL', 12, 101), line('XL', 14, 106)]), 'tee', 'in');
assert.deepStrictEqual(plus.rows, [{ size: 'XL 12', chest: 40 }, { size: 'XL 14', chest: 42 }], 'a second table of the same sizes is left out'); assert.deepStrictEqual(plus.lost, []);
assert.deepStrictEqual(WP.readChart('Size\tChest\nL\t38\nXL\t40\nXL\t42\nXL\t42', 'tee', 'in').lost, ['XL'], 'nothing tells them apart, so it is said'); assert.deepStrictEqual(WP.readChart('Size\tChest\nL\t38\nXL\t40\nXL\t40', 'tee', 'in').lost, []);
{ /* someone who needs a 14 gets it */
  const shape = Object.assign({}, WP.template('HUM_F_02').defaults, { bust: 106.5, chest: 106.5, waist: 86, hip: 112, hips: 112 }), sheet = WP.fromChart(WP.readChart(col([line('US', US), line('Alpha', ABC), line('Bust', BUST)]), 'tee', 'in'), 'tee', 'female', { unit: 'in', flat: false, of: 'body' });
  const g = WP.makeGarment(WP.cleanSpec({ id: 'own_lu', kind: 'tee', cloth: 'jersey', of: 'body', person: 'female', sizes: sheet.rows })); assert.strictEqual(WP.recommendSize(g, shape, 'female', 'regular').best.size, 'XL 14'); assert.deepStrictEqual(WP.sizesOf(g, 'female'), BOTH);
}
const many = Array.from({ length: 22 }, (_, i) => String(24 + i)), long_ = WP.readChart('Waist size\tWaist\n'.replace('Waist size', 'Size') + many.map((n, i) => n + '\t' + (62 + i * 2)).join('\n'), 'jeans', 'cm').rows;
assert.deepStrictEqual(long_.map(r => r.size), many, 'a long list stays whole'); assert.strictEqual(WP.cleanSpec({ id: 'own_a', kind: 'jeans', cloth: 'denim', sizes: long_ }).sizes.length, 22);
/* A short sleeve measured from the neck can look like a longer one measured from the shoulder. */
const arm = (kind, head, v, how) => inCm('Size\tBust\tWaist\tLength\t' + head + '\nS\t38\t36\t45\t' + (v - 0.5) + '\nM\t40\t38\t45.5\t' + v + '\nL\t43\t41\t46\t' + (v + 0.5), kind, 'female', Object.assign({ unit: 'in' }, how));
for (const kind of ['dress', 'shirt', 'tee', 'kurta']) {
  const open = arm(kind, 'Sleeve', 19), yes = arm(kind, 'Sleeve', 19, { short: true }), no = arm(kind, 'Sleeve', 19, { short: false });
  assert(open.short && open.sleeve === null, kind + ': it is asked'); near(no.rows[1].sleeve, 48.26, 0.01, kind + ': a longer sleeve stays as it is'); assert.strictEqual(no.sleeve, null);
  assert(yes.rows.every(r => r.sleeve > 22 && r.sleeve < 31), kind + ': a short one is short: ' + yes.rows.map(r => r.sleeve)); assert.strictEqual(yes.sleeve, 'guess');
  const said = arm(kind, 'Sleeve (center back)', 19); assert(!said.short && said.rows[1].sleeve > 22 && said.rows[1].sleeve < 31, kind + ': no question when the chart says so');
  assert(!arm(kind, 'Sleeve length from shoulder', 19).short); for (const v of [8, 12, 23, 24]) assert(!arm(kind, 'Sleeve', v).short, kind + ' ' + v); assert(!arm(kind, 'Sleeve', 19, { of: 'body' }).short); assert(!arm(kind, 'Sleeve', 19, { asIs: true }).short);
}
assert.strictEqual(inCm('Size\tChest\tShoulder\tSleeve\nM\t22\t18\t19', 'shirt', 'male', { unit: 'in', flat: true, short: true }).rows[0].sleeve, 25.4, 'the shoulder of the chart is used');
/* Sleeves measured from the back of the neck. */
const neck = (head, rows, kind, unit) => inCm(head + '\n' + rows, kind, 'male', { unit, flat: true });
for (const words of ['Sleeve length (from center back)', 'Center back sleeve length', 'Sleeve - centre back neck', 'CB sleeve', 'Sleeve from back of neck']) {
  const hoodie = neck('Size\tChest\tShoulder\t' + words, 'M\t22\t20\t35', 'sweater', 'in');
  assert(hoodie.sleeve === 'less', words); near(hoodie.rows[0].sleeve, 25 * 2.54, 0.06, words);
}
const fleece = neck('Size\tChest\tSleeve Length', 'M\t22\t34.5\nL\t23\t35.5', 'jacket', 'in');   /* not said, but no arm is that long */
assert(fleece.sleeve === 'left' && fleece.rows.every(r => r.sleeve === undefined), 'without the shoulders the sleeve is left out');
assert(neck('Size\tChest\tSleeve', 'M\t56\t63', 'sweater', 'cm').sleeve === null, 'an ordinary sleeve stays');
assert(inCm('Size\tBust\tWaist\tSleeve (center back)\nM\t36\t29\t31', 'dress', 'female', { unit: 'in' }).rows[0].sleeve > 40, 'a dress keeps its sleeves');

/* Flat and round in one chart: each place is compared with its neighbours. */
const maxi = inCm('Size\tWaist\tHip\tSweep\tLength\nS\t13.5\t38\t62\t37\nM\t14.5\t40\t64\t37.5', 'skirt', 'female', { unit: 'in', flat: true });
assert.deepStrictEqual(maxi.other, ['hip', 'hem']); near(maxi.rows[0].waist, 27 * 2.54, 0.01, 'waist'); near(maxi.rows[0].hip, 38 * 2.54, 0.01, 'hip'); near(maxi.rows[0].hem, 62 * 2.54, 0.01, 'hem');
const levis = inCm('Size\tWaist\tThigh\tLeg opening\tInseam\n32\t33\t23.5\t8\t32', 'jeans', 'male', { unit: 'in' });
assert.deepStrictEqual(levis.other, ['hem']); near(levis.rows[0].hem, 16 * 2.54, 0.01, 'a leg opening that lies flat');
assert.deepStrictEqual(inCm('Size\tChest\tWaist circumference\nM\t52\t98', 'shirt', 'male', { unit: 'cm', flat: true }).other, ['waist'], 'the heading says so');
for (const k of WP.KINDS) for (const who of ['m', 'f']) for (const flat of [true, false]) {   /* ordinary charts are left alone */
  const at = z => WP.PLACES[z].girth && flat ? k[who][z] / 2 : k[who][z], cols = Object.keys(k[who]);
  const got = inCm(['Size'].concat(cols.map(z => WP.placeOf(k.id, z).name)).join('\t') + '\nM\t' + cols.map(at).join('\t'), k.id, who === 'm' ? 'male' : 'female', { unit: 'cm', flat });
  assert(!got.other.length && !got.sleeve && !got.falls, `${k.id} ${who} ${flat}: ${JSON.stringify(got)}`);
  cols.forEach(z => near(got.rows[0][z], k[who][z], 0.06, k.id + ' ' + z));
  if (k.id !== 'dress') assert(!got.person, k.id + ' is not a person');
}
/* A chart of people that says it is about clothes. */
const isPerson = (text, kind, who) => inCm(text, kind, who, { unit: 'cm' }).person;
assert(isPerson('Size\tChest\tWaist\tHips\nS\t91\t76\t91\nM\t99\t84\t99\nL\t107\t92\t107', 'tee', 'male')); assert(isPerson('Size\tBust\tWaist\tHips\nS\t86\t68\t94\nM\t91\t73\t99', 'jeans', 'female'), 'also when the kind has no use for the chest');
assert(!isPerson('Size\tChest\tWaist\tBottom width\nM\t104\t88\t104', 'shirt', 'male'), 'a bottom edge is not a pair of hips');

/* ---------- What the brands showed about fit ---------- */
const man = WP.template('HUM_M_02'), him = man.defaults, hisShape = WP.onFigure(man, him);
const ribbed = WP.makeGarment({ id: 'own_r', kind: 'sweater', cloth: 'knit', person: 'male', sizes: ['S', 'M', 'L', 'XL', 'XXL'].map((size, i) => ({ size, chest: 102 + i * 5, length: 66 + i * 2, hip: 78 + i * 5 })) });
assert(['M', 'L'].includes(WP.recommendSize(ribbed, him, 'male', 'regular').best.size), 'a narrow ribbed edge does not ask for a larger size');
assert.strictEqual(WP.evaluate(WP.makeGarment({ id: 'own_r', kind: 'sweater', cloth: 'knit', person: 'male', sizes: [{ size: 'M', chest: 112, length: 66, hip: 60 }] }), 'M', him, 'male').worst, 'wont', 'but it does not open without end');
const lowest = parts => Math.min(...parts.map(p => { let low = 1e9; for (let i = 1; i < p.pos.length; i += 3) low = Math.min(low, p.pos[i]); return low; }));
for (const [kind, length] of [['kurta', 90], ['kurta', 105], ['kurta', 115], ['shirt', 110], ['jacket', 125]]) {
  const g = WP.makeGarment({ id: 'own_k', kind, cloth: 'cotton', person: 'male', sizes: [{ size: 'M', chest: 112, length }] });
  near(WP.frame(hisShape, 'male').y.neck - lowest(WP.buildGarment(g, 'M', hisShape, 'male', {})), length, 1.5, kind + ' is as long as its chart');
}
const legs_ = WP.makeGarment({ id: 'own_j', kind: 'jeans', cloth: 'denim', person: 'male', sizes: [{ size: '32', waist: 84, inseam: 81 }, { size: 'slim', waist: 84, inseam: 81, hem: 33 }] }).sizes.male;
near(legs_['32'].hem, 41, 1.5, 'jeans are straight until the chart says otherwise'); assert.strictEqual(legs_.slim.hem, 33); assert(legs_.slim.knee < legs_['32'].knee - 2, 'and a narrow leg is narrow at the knee');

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
/* a chart of people, once in inches and below it again in centimetres */
const folk = [['S', 34, 26.5, 37.5], ['M', 36, 28.5, 39.5], ['L', 38.5, 31, 42]], halves = WP.readChart('Size\tBust\tWaist\tHip\n' + folk.map(r => `${r[0]}\t${r[1]}"\t${r[2]}"\t${r[3]}"`).concat(folk.map(r => r.map((v, i) => i ? (v * 2.54).toFixed(1) : v).join('\t'))).join('\n'), 'dress', 'in');
assert.deepStrictEqual([halves.unit, halves.rows.length, halves.rows[1].chest, halves.lost], ['in', 3, 36, []]); assert.strictEqual(WP.fromChart(halves, 'dress', 'female', { unit: 'in', flat: true, of: 'cloth' }).person, true, 'it still asks whether these are people');
const jacket = opts => WP.buildGarment(own('jacket', 'wool', [{ chest: 116, waist: 108, hip: 116, length: 66 }]), 'S0', s, 'female', opts);
const y = WP.frame(s, 'female').y.waist, over = jacket({ layer: 1, under: shirt.girthAt, inside: [shirt.outline], underArm: shirt.armGirthAt });
assert(over.girthAt(y) > shirt.girthAt(y), 'the jacket goes round the shirt');
console.log(`own clothes checks passed (${made} garments built)`);
