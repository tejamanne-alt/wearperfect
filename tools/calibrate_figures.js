// Measure how each girth responds to each scale factor, then invert (damped).
// Prints new CALIBRATION gains for js/figure.js. Run after changing either figure mesh.
//   node tools/calibrate_figures.js
const fs = require('fs'), path = require('path'); const root = path.join(__dirname, '..');
let src = fs.readFileSync(root + '/js/figure.js', 'utf8');
src = src.replace(/const CALIBRATION = \{[\s\S]*?\n  \};/, 'const CALIBRATION = { male: { bend: {}, keys: [], gain: [] }, female: { bend: {}, keys: [], gain: [] } };');
const WP = require(root + '/js/body.js'); require(root + '/js/fit.js'); require(root + '/js/clothes.js'); require(root + '/js/extras.js'); eval(src);
for (const n of ['male', 'female']) {
  const j = JSON.parse(fs.readFileSync(`${root}/models/${n}.json`)), b = Buffer.from(j.mesh, 'base64');
  WP.addFigure(n, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
const KEYS = { male: ['chest', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle'], female: ['bust', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle'] };
function solve(A, B) { // A X = B by elimination
  const n = A.length, M = A.map((r, i) => r.concat(B[i]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let q = c; q < M[r].length; q++) M[r][q] -= k * M[c][q]; }
  }
  return M.map((r, i) => r.slice(n).map(v => v / r[i]));
}
for (const p of ['male', 'female']) {
  const t = WP.template(p === 'male' ? 'HUM_M_02' : 'HUM_F_02'), keys = KEYS[p];
  const read = m => WP.measureMesh(WP.onFigure(t, m), p);
  const base = read(t.defaults), J = keys.map(() => keys.map(() => 0));
  keys.forEach((k, j) => {
    const up = read(Object.assign({}, t.defaults, { [k]: t.defaults[k] * 1.12 })), down = read(Object.assign({}, t.defaults, { [k]: t.defaults[k] * 0.9 }));
    keys.forEach((m, i) => { J[i][j] = (up[m] - down[m]) / base[m] / 0.22; });
  });
  console.log(p, 'response\n' + J.map((r, i) => keys[i].padEnd(10) + r.map(v => v.toFixed(2).padStart(6)).join('')).join('\n'));
  const lambda = +process.env.LAMBDA || 0.02, n = keys.length;
  const JtJ = keys.map((_, a) => keys.map((_, b) => J.reduce((s, r) => s + r[a] * r[b], 0) + (a === b ? lambda : 0)));
  // damped towards "no correction": (JtJ + l I) X = Jt + l I
  const rhs = keys.map((_, a) => keys.map((_, b) => J[b][a] + (a === b ? lambda : 0)));
  const X = solve(JtJ, rhs);
  console.log(`    ${p}: { keys: [${keys.map(k => `'${k}'`).join(', ')}], gain: [\n` + X.map(r => '      [' + r.map(v => v.toFixed(2)).join(', ') + ']').join(',\n') + '] },');
}
