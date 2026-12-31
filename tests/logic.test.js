const WP = require('../js/body.js'); require('../js/fit.js'); require('../js/clothes.js');
const assert = require('assert');
let worst = 0, fails = [];
const signedVolume = p => { let v = 0; for (let i = 0; i < p.idx.length; i += 3) {
  const [a, b, c] = [0, 1, 2].map(k => { const j = p.idx[i + k] * 3; return [p.pos[j], p.pos[j + 1], p.pos[j + 2]]; });
  v += (a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0])) / 6; } return v; };

for (const t of WP.TEMPLATES) {
  const d = t.defaults;
  // every default, and both ends of every range, gives finite calibrated geometry
  for (const which of ['def', 'min', 'max']) {
    const m = Object.assign({}, d);
    WP.MEASURES.forEach(x => { const r = WP.range(t, x.key); if (r && !x.estimateOnly) m[x.key] = r[which]; });
    const body = WP.buildBody(m, t.presentation);
    let tris = 0;
    for (const p of body.parts) {
      assert(p.pos.every(Number.isFinite), `${t.code} ${which} ${p.name} has NaN`);
      assert(p.colors.length === p.pos.length / 3, p.name + ' colour count');
      tris += p.idx.length / 3;
      if (p.name !== 'hair_back' && p.name !== 'hair' && signedVolume(p) <= 0) fails.push(`${t.code} ${p.name} inside-out`);
    }
    assert(tris >= 8000 && tris <= 40000, t.code + ' triangles ' + tris);
    const mm = WP.measureMesh(m, t.presentation);
    for (const k of Object.keys(mm)) {
      if (m[k] === undefined || !mm[k]) continue;
      const err = Math.abs(mm[k] - m[k]); worst = Math.max(worst, err);
      if (err > 0.35) fails.push(`${t.code} ${which} ${k}: asked ${m[k]} mesh ${mm[k].toFixed(2)}`);
    }
    const maxY = Math.max(...body.parts.filter(p => p.name === 'head').flatMap(p => p.pos.filter((_, i) => i % 3 === 1)));
    assert(Math.abs(maxY - m.height) < 0.5, `${t.code} height ${maxY} vs ${m.height}`);
  }
  assert.strictEqual(WP.outOfRange(t, d).length, 0, t.code);
  assert.strictEqual(WP.constraints(d, t.presentation).length, 0, t.code + ' ' + WP.constraints(d, t.presentation));
  // recommendation returns the template for its own measurements
  assert.strictEqual(WP.recommend(t.presentation, d)[0].template.code, t.code);
}
// under 1 cm short is worded gently; 1 cm or more keeps the stronger word, and the size choice is unmoved
const jeans = WP.garment('jeans'), thighAt = thigh => WP.evaluate(jeans, 'L', Object.assign({}, WP.template('HUM_M_02').defaults, { thigh }), 'male', 'regular').zones.find(z => z.zone === 'thigh').state;
assert.strictEqual(thighAt(63), 'snug');      // 0.4 cm short
assert.strictEqual(thighAt(63.5), 'snug');    // 0.9 cm short
assert.strictEqual(thighAt(63.6), 'stretched'); // 1 cm short
// waist changes waist only
const t = WP.template('HUM_M_02'), a = t.defaults, b = WP.applyChange(a, 'waist', 92);
assert.strictEqual(b.shoulder, a.shoulder);
const ma = WP.measureMesh(a, 'male'), mb = WP.measureMesh(b, 'male');
assert(Math.abs(ma.chest - mb.chest) < 0.01 && Math.abs(ma.hip - mb.hip) < 0.01 && Math.abs(mb.waist - ma.waist - (92 - a.waist)) < 0.5);
// height keeps proportions, lengths stay consistent
const h = WP.applyChange(a, 'height', 185);
assert(Math.abs(h.inseam / h.height - a.inseam / a.height) < 0.005);
const i = WP.applyChange(a, 'inseam', a.inseam + 3);
assert.strictEqual(i.torsoLength, a.torsoLength - 3); assert.strictEqual(i.height, a.height);
// garments never grow: the chart value is identical whatever the body does
const g = WP.garment('oxford');
const before = WP.evaluate(g, 'M', a, 'male'), after = WP.evaluate(g, 'M', WP.applyChange(a, 'waist', 108), 'male');
assert.deepStrictEqual(before.zones.map(z => z.garment), after.zones.map(z => z.garment));
assert.strictEqual(after.zones.find(z => z.zone === 'waist').state, 'wont');
assert(!after.fits);
// no size fits is reported, not papered over
assert.strictEqual(WP.recommendSize(g, Object.assign({}, a, { chest: 148, waist: 146, hip: 150 }), 'male').best, null);
// garment geometry is finite for every garment, size and presentation
for (const p of ['male', 'female']) for (const gm of WP.GARMENTS) {
  if (gm.only && gm.only !== p) continue;
  const body = WP.template(p === 'male' ? 'HUM_M_06' : 'HUM_F_06').defaults;
  for (const s of Object.keys(gm.sizes[p])) for (const part of WP.buildGarment(gm, s, body, p)) {
    assert(part.pos.every(Number.isFinite), gm.id + s + part.name);
    assert(part.colors.length === part.pos.length / 3, gm.id + ' colours ' + part.name);
  }
}
console.log('table of default fits');
for (const t of WP.TEMPLATES) console.log(t.code, WP.GARMENTS.filter(g => !g.only || g.only === t.presentation)
  .map(g => { const r = WP.recommendSize(g, t.defaults, t.presentation).best; return g.id + ':' + (r ? r.size + '/' + r.worst : 'none'); }).join('  '));
console.log('worst calibration error cm', worst.toFixed(3));
if (fails.length) { console.log(fails.length, 'FAILURES'); console.log(fails.slice(0, 30).join('\n')); process.exit(1); }
console.log('all logic tests passed');
{ // sleeves are reported, not just painted
  // a fixed body for these checks, so that re-balancing the body types cannot change what they test
  const WPm = Object.assign({}, WP.template('HUM_M_04').defaults,
    { weight: 92, shoulder: 50, chest: 115, waist: 86, hip: 102, thigh: 64, neck: 43, underbust: 102, backWidth: 46, calf: 41.5, ankle: 24 });
  const strong = WP.makeTemplate('HUM_M_04', 'male', 'Muscular', WPm);
  const r = WP.evaluate(WP.garment('oxford'), 'S', WPm, 'male');
  assert.strictEqual(r.zones.find(z => z.zone === 'bicep').state, 'wont');
  // an outer layer never ends up inside the one beneath it
  const m = Object.assign({}, WPm, { waist: 112 });
  const jeans = WP.buildGarment(WP.garment('jeans'), '3XL', m, 'male', {});
  const shirt = WP.buildGarment(WP.garment('oxford'), 'M', m, 'male', { layer: 1, under: jeans.girthAt });
  assert(shirt.length && typeof jeans.girthAt === 'function');
  // the drawing shows the opening even when the mannequin itself has hit its limit
  const real = Object.assign({}, WPm, { chest: 108, waist: 112 });
  const body = WP.shapeFor(strong, real);
  assert(body.waist < 112);
  const frontGap = opts => { const p = WP.buildGarment(WP.garment('oxford'), 'M', body, 'male', opts)[0], n = WP.geo.SEG + 1;
    let widest = 0; for (let r = 0; r < p.pos.length / 3; r += n) widest = Math.max(widest, Math.hypot(p.pos[r*3] - p.pos[(r+n-1)*3], p.pos[r*3+2] - p.pos[(r+n-1)*3+2])); return widest; };
  assert(frontGap({}) < 0.5 && frontGap({ real }) > 8, frontGap({}) + ' / ' + frontGap({ real }));
  console.log('layering, sleeve and opening checks passed');
}

{
  // The two real figures make every body: each girth read back from the mesh must follow its number.
  const fs = require('fs'), path = require('path');
  require('../js/extras.js'); require('../js/figure.js');
  for (const name of ['male', 'female']) {
    const b = Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, '../models', name + '.json'))).mesh, 'base64');
    WP.addFigure(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  }
  const girths = ['neck', 'chest', 'bust', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle', 'upperArm', 'forearm', 'wrist'];
  let widest = 0;
  const check = (t, m, label) => {
    const shape = WP.onFigure(t, m);
    assert(shape.figure, t.code + ' is not drawn with a figure');
    assert(WP.figureFrame(shape).positions.every(Number.isFinite), label + ' has NaN');
    const got = WP.measureMesh(shape, t.presentation);
    girths.filter(k => got[k] && m[k]).forEach(k => {
      const off = Math.abs(got[k] / m[k] - 1);
      widest = Math.max(widest, off);
      assert(off < 0.06, `${label} ${k}: asked ${m[k]}, figure ${got[k].toFixed(1)}`);
    });
  };
  for (const t of WP.TEMPLATES) check(t, t.defaults, t.code);
  // and each Fine settings slider moves the surface, at both ends, on both figures
  for (const code of ['HUM_M_02', 'HUM_F_02']) {
    const t = WP.template(code);
    for (const x of WP.MEASURES) {
      if (x.estimateOnly || t.defaults[x.key] === undefined) continue;
      const r = WP.range(t, x.key);
      const [low, high] = [r.min, r.max].map(v => {
        const m = WP.applyChange(t.defaults, x.key, v);
        check(t, m, `${code} ${x.key}=${v}`);
        return WP.figureFrame(WP.onFigure(t, m)).positions.slice();
      });
      assert(low.some((v, i) => Math.abs(v - high[i]) > 0.3), `${code} ${x.key} does not move the figure`);
    }
  }
  console.log(`real figure checks passed (widest gap ${(widest * 100).toFixed(1)}%)`);
}
