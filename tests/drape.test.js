/* Clothes that have fallen: by their size chart, outside the skin, and each cloth in its own way. node tests/drape.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const WP = require('../js/body.js'); ['fit', 'clothes', 'extras', 'figure', 'tailor', 'drape'].forEach(n => require('../js/' + n + '.js'));
for (const name of ['male', 'female']) {
  const b = Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, '../models', name + '.json'))).mesh, 'base64');
  WP.addFigure(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
/* what goes into the fall and what comes out of it */
const fall = WP.fall; let went = null;
WP.fall = (base, stuff, solid) => { const fell = fall(base, stuff, solid); went = { base, stuff, solid, fell }; return fell; };
const gap = (Q, a, b) => Math.hypot(Q[a * 3] - Q[b * 3], Q[a * 3 + 1] - Q[b * 3 + 1], Q[a * 3 + 2] - Q[b * 3 + 2]), part = (list, k) => list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * k))];
/* how far the cloth is outside what it lies on, for every third point; only what is close to the skin counts */
const outside = ({ solid: { pos: S, nor: M }, fell: F }, each = 3) => {
  const out = [];
  for (let i = 0; i < F.length; i += 3 * each) {
    let best = -1, far = 16; for (let j = 0; j < S.length; j += 3) { const d = (S[j] - F[i]) ** 2 + (S[j + 1] - F[i + 1]) ** 2 + (S[j + 2] - F[i + 2]) ** 2; if (d < far) { far = d; best = j; } }
    if (best >= 0) out.push((F[i] - S[best]) * M[best] + (F[i + 1] - S[best + 1]) * M[best + 1] + (F[i + 2] - S[best + 2]) * M[best + 2]);
  }
  return out;
};
/* the cloth round a hanging part, against how it was cut: one number for each height */
const rounds = ({ base, fell }) => {
  const rows = new Map(), seen = new Set();
  for (let e = 0; e < base.idx.length; e++) {
    const a = base.idx[e], b = base.idx[e % 3 === 2 ? e - 2 : e + 1], key = Math.min(a, b) + '_' + Math.max(a, b); if (seen.has(key) || Math.abs(base.pos[a * 3 + 1] - base.pos[b * 3 + 1]) > 0.01 || !base.axis(a, b)) continue;
    seen.add(key); const y = base.pos[a * 3 + 1].toFixed(1), r = rows.get(y) || rows.set(y, [0, 0]).get(y); r[0] += gap(base.pos, a, b); r[1] += gap(fell, a, b);
  }
  return [...rows.values()].filter(r => r[0] > 20).map(r => r[1] / r[0]);
};
const sunk = ({ base, fell }) => { let low = 1e9; for (let i = 1; i < base.pos.length; i += 3) low = Math.min(low, base.pos[i]); const out = []; for (let i = 1; i < base.pos.length; i += 3) if (base.pos[i] < low + 0.1) out.push(fell[i] - low); return part(out, 0.5); };
/* how much the cloth of the body turns from one triangle to the next, in degrees, at the heights asked for */
const bends = (Q, { idx, arm }, from = -1e9, to = 1e9) => {
  const N = [], at = new Map(), turn = [];
  for (let e = 0; e < idx.length; e += 3) { const [a, b, c] = [0, 1, 2].map(k => idx[e + k] * 3), u = [0, 1, 2].map(k => Q[b + k] - Q[a + k]), v = [0, 1, 2].map(k => Q[c + k] - Q[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; N.push(n.map(x => x / l)); }
  for (let e = 0; e < idx.length; e++) { const a = idx[e], b = idx[e % 3 === 2 ? e - 2 : e + 1], key = Math.min(a, b) + '_' + Math.max(a, b), t = (e / 3) | 0; if (arm[a] || Q[a * 3 + 1] < from || Q[a * 3 + 1] > to) continue; if (at.has(key)) turn.push(Math.acos(Math.max(-1, Math.min(1, [0, 1, 2].reduce((s, k) => s + N[t][k] * N[at.get(key)][k], 0)))) * 57.3); else at.set(key, t); }
  return turn;
};

/* ---------- Every body, every garment ---------- */
let furthest = 0, pieces = 0;
for (const t of WP.TEMPLATES) for (const g of WP.GARMENTS) {
  const sex = t.presentation; if (!g.sizes[sex]) continue;
  const size = WP.recommendSize(g, t.defaults, sex).best.size, label = `${t.code} ${g.id} ${size}`; went = null;
  const parts = WP.buildGarment(g, size, WP.onFigure(t, t.defaults), sex, {}); assert(went, label + ' did not fall'); pieces++;
  for (const p of parts) assert(p.pos.every(Number.isFinite) && p.nor.every(Number.isFinite), `${label} ${p.name} has NaN`);
  const { base, fell } = went, long = [];
  for (let e = 0; e < base.idx.length; e += 3) { const a = base.idx[e], b = base.idx[e + 1], l = gap(base.pos, a, b); if (l > 0.4) long.push(gap(fell, a, b) / (base.length ? base.length(a, b, l) : l)); }
  assert(part(long, 0.5) < 1.03 && part(long, 0.98) < 1.2, `${label}: the cloth stretches, ${part(long, 0.5).toFixed(2)} ${part(long, 0.98).toFixed(2)}`);
  /* where a trouser leg gathers on the shoe its folds stand out and in by turns, so there the mean counts */
  const round = rounds(went), mean = round.reduce((a, b) => a + b, 0) / round.length, most = g.kind === 'jeans' ? part(round.slice(), 0.75) : Math.max(...round); assert(round.length > 8 && mean < (g.kind === 'jeans' ? 1.05 : 1.02) && most < 1.05, `${label}: more cloth round the body than was cut, ${mean.toFixed(3)} ${most.toFixed(3)}`);
  /* the hem hangs where the chart says; trouser legs are longer than legs and settle on the shoes */
  if (g.kind !== 'jeans') { const down = sunk(went); furthest = Math.max(furthest, Math.abs(down)); assert(Math.abs(down) < 1.6, `${label}: the hem is ${down.toFixed(1)} cm off`); }
  else for (let i = 0; i < fell.length; i += 3) { assert(fell[i + 1] > 0.3, label + ' goes through the floor'); if (base.side[i / 3]) assert(fell[i] * base.side[i / 3] > 0, label + ': a leg crosses to the other side'); }
  /* where the hanging part is sewn on, under the chest, cloth goes straight over the folds of the body */
  if (base.hangs) { const sharp = bends(base.pos, base, base.hangs - 3, base.hangs + 3).filter(v => v > 40).length; assert(sharp < 40, `${label}: a ridge where the hanging part begins, ${sharp}`); }
  const near = outside(went, 6); assert(near.filter(v => v < -0.05).length < near.length * 0.04 && Math.min(...near) > -1.5, `${label} goes through the skin: ${near.filter(v => v < -0.05).length} of ${near.length}, ${Math.min(...near).toFixed(1)}`);
}

/* ---------- The cloth ---------- */
const man = WP.template('HUM_M_02'), him = WP.onFigure(man, man.defaults), CHART = { size: 'M', chest: 118, waist: 114, hip: 116, bicep: 42, sleeve: 63, length: 76 };
const made = (cloth, more, opts) => { went = null; const g = WP.makeGarment(Object.assign({ id: 'own_a', kind: 'shirt', cloth, color: '#9db9dc', of: 'cloth', person: 'male', sizes: [CHART] }, more)), parts = WP.buildGarment(g, 'M', him, 'male', opts || {}); return Object.assign({ parts }, went); };
const folded = ({ base, fell }) => { const turn = bends(fell, base); return turn.reduce((a, b) => a + b, 0) / turn.length; };
const how = {}, cut = {}; for (const c of ['silk', 'viscose', 'cotton', 'linen', 'polyester', 'denim', 'leather']) how[c] = folded(cut[c] = made(c));
const told = Object.entries(how).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ');
assert(how.silk > how.denim * 1.15 && how.viscose > how.denim * 1.15 && how.cotton > how.denim && how.denim > how.leather, 'soft cloth falls in more folds than stiff cloth: ' + told);
/* how far being worn has moved it from the same cloth ironed flat, in cm */
const creased = c => { const m = cut[c], flat = { base: m.base, fell: fall(m.base, Object.assign({}, m.stuff, { crease: 0 }), m.solid) }; let far = 0; for (let i = 0; i < m.fell.length; i += 3) far += Math.hypot(m.fell[i] - flat.fell[i], m.fell[i + 1] - flat.fell[i + 1], m.fell[i + 2] - flat.fell[i + 2]); return far / m.fell.length * 3; }, linen = creased('linen'), poly = creased('polyester');
assert(linen > 0.1 && linen > poly * 1.3, 'linen creases, polyester hardly does: ' + linen.toFixed(2) + ' ' + poly.toFixed(2));
/* the same clothes always fall the same way */
const one = cut.cotton, again = made('cotton', { color: '#112233' }); let a = fall(one.base, one.stuff, one.solid), b = fall(one.base, one.stuff, one.solid); assert(a.every((v, i) => v === b[i]), 'it falls differently each time');
assert(!again.fell && again.parts.every((p, i) => p.pos.every((v, k) => v === one.parts[i].pos[k])), 'the same shirt in another colour does not have to fall again');
/* a longer shirt hangs lower, by as much as its chart says */
const low = o => { const f = o.fell; let v = 1e9; for (let i = 1; i < f.length; i += 3) v = Math.min(v, f[i]); return v; }, usual = made('wool'), longer = made('wool', { sizes: [Object.assign({}, CHART, { length: 84 })] }), lower = low(usual) - low(longer); assert(Math.abs(lower - 8) < 1.5, '8 cm longer hangs ' + lower.toFixed(1) + ' cm lower');
/* what is too small to close stands open and is not dropped; small pictures show the clothes as they were cut */
assert(!made('cotton', { sizes: [Object.assign({}, CHART, { chest: 84, waist: 76, hip: 84 })] }).fell, 'a shirt that does not close'); assert(!made('cotton', { color: '#445566' }, { fall: false }).fell, 'the small pictures');
/* a jacket lies on the shirt that is under it */
const shirt = one, jacket = made('wool', { id: 'own_b', kind: 'jacket', sizes: [Object.assign({}, CHART, { chest: 124, waist: 122, hip: 122, bicep: 46 })] }, { layer: 1, over: shirt.parts }), on = outside(jacket, 5);
assert(on.filter(v => v < -0.05).length < on.length * 0.03, 'the shirt comes through the jacket: ' + on.filter(v => v < -0.05).length + ' of ' + on.length);
console.log(`clothes that fall passed (${pieces} garments, the hem at most ${furthest.toFixed(1)} cm off its chart; folds: ${told})`);
