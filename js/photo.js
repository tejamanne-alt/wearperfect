/* A shop's photo on the clothes. The person puts four dots on the photo; the part between them is straightened into the
   shape of the flat garment (see fabric.js), hands, hair and background are taken out, the light is evened, and a clean
   patch of the same cloth is kept for the sleeves, the sides and a back nobody photographed.
   Everything happens in the browser. The first half works on plain lists of numbers, so it can be tested without one. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp } = WP.util;

  /* Half the way round and the height of each flat garment in cm, as in fabric.js, and where the top dots belong:
     under the arms, or at the waist of a skirt. What has legs takes only its cloth from the photo. */
  const FLAT = { tee: [54, 72, 47], longtee: [54, 72, 47], vest: [54, 72, 47], sweater: [54, 70, 45], shirt: [54, 76, 50], kurta: [56, 104, 78], jacket: [56, 74, 48], dress: [52, 98, 72], skirt: [54, 58, 58] };
  const LEG = 26, PATCH = 12, W = 448, H = 608;   /* one leg across, the clean patch, in cm; the straightened picture, in points */
  WP.photoCovers = kind => !!FLAT[kind];
  /* Kinds in one group are marked in the same way, so their dots can stay when one is changed into another. */
  WP.dotGroup = kind => !FLAT[kind] ? 'legs' : kind === 'skirt' ? 'skirt' : ['dress', 'kurta'].includes(kind) ? 'tall' : 'top';
  const TILE = WP.TILE = PATCH * 2;   /* the patch and its mirror images repeat after this many cm */

  /* ---------- Colour ---------- */
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  /* lightness and two directions of colour; equal steps look equally large */
  function labOf(r, g, b) {
    const R = lin[clamp(r | 0, 0, 255)], G = lin[clamp(g | 0, 0, 255)], B = lin[clamp(b | 0, 0, 255)], x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const LIGHT = 0.55;   /* folds change how light a cloth is more than they change its colour */
  const apart = (p, q, k) => Math.hypot((p[0] - q[0]) * (k || LIGHT), p[1] - q[1], p[2] - q[2]);
  /* Skin, from light to very dark: the darker it is, the less yellow it has. */
  const skin = c => c[0] > 15 && c[0] < 88 && c[1] > (c[0] < 60 ? 5 : 7) && c[1] < 28 && c[2] > Math.max(lerp(2.8, 8, clamp((c[0] - 20) / 45, 0, 1)), c[1] * 0.42) && c[2] < 32;
  const ROUGH = 8;   /* skin stays below it, also in sharp photos */
  const hexOf = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  /* The few colours a set of points is made of, the most common first. */
  function groups(list, n) {
    if (!list.length) return [];
    let mid = [list[list.length >> 1]];
    while (mid.length < n) { let far = null, d = 6; list.forEach(p => { const e = Math.min(...mid.map(m => apart(p, m))); if (e > d) { d = e; far = p; } }); if (!far) break; mid.push(far); }
    let sums;
    for (let turn = 0; turn < 7; turn++) {
      sums = mid.map(() => [0, 0, 0, 0, 0]);
      list.forEach(p => { let b = 0, d = 1e9; mid.forEach((m, i) => { const e = apart(p, m); if (e < d) { d = e; b = i; } }); const s = sums[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; s[4] += d * d; });
      mid = mid.map((m, i) => sums[i][3] ? [sums[i][0] / sums[i][3], sums[i][1] / sums[i][3], sums[i][2] / sums[i][3]] : m);
    }
    return mid.map((m, i) => ({ at: m, share: sums[i][3] / list.length, near: clamp(2.3 * Math.sqrt(sums[i][4] / Math.max(1, sums[i][3])), 8, 20) })).filter(c => c.share > 0.012).sort((a, b) => b.share - a.share);
  }

  /* ---------- Smooth fields ---------- */
  /* Fills the places where `weight` is 0 from what lies around them, softer the further away it is. */
  function spread(field, weight, w, h, n) {
    if (w < 3 || h < 3) { const sum = new Float64Array(n); let all = 0; for (let i = 0; i < w * h; i++) { all += weight[i]; for (let k = 0; k < n; k++) sum[k] += field[i * n + k] * weight[i]; } const out = new Float32Array(field.length); for (let i = 0; i < w * h; i++) for (let k = 0; k < n; k++) out[i * n + k] = all ? sum[k] / all : 0; return out; }
    const w2 = w + 1 >> 1, h2 = h + 1 >> 1, small = new Float32Array(w2 * h2 * n), sw = new Float32Array(w2 * h2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, j = (y >> 1) * w2 + (x >> 1), k = weight[i]; if (k) { sw[j] += k; for (let c = 0; c < n; c++) small[j * n + c] += field[i * n + c] * k; } }
    for (let j = 0; j < sw.length; j++) if (sw[j]) { for (let c = 0; c < n; c++) small[j * n + c] /= sw[j]; sw[j] = Math.min(1, sw[j]); }
    const up = spread(small, sw, w2, h2, n), out = new Float32Array(field.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, fx = clamp((x - 0.5) / 2, 0, w2 - 1), fy = clamp((y - 0.5) / 2, 0, h2 - 1), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w2 - 1, x0 + 1), y1 = Math.min(h2 - 1, y0 + 1), u = fx - x0, v = fy - y0, k = weight[i];
      for (let c = 0; c < n; c++) { const s = lerp(lerp(up[(y0 * w2 + x0) * n + c], up[(y0 * w2 + x1) * n + c], u), lerp(up[(y1 * w2 + x0) * n + c], up[(y1 * w2 + x1) * n + c], u), v); out[i * n + c] = lerp(s, field[i * n + c], k); }
    }
    return out;
  }
  function soften(a, w, h, rx, ry) {   /* three box blurs, close to a round one */
    let p = a, q = new Float32Array(a.length);
    const pass = (from, to, n, m, step, next, r) => { for (let j = 0; j < m; j++) { const at = i => from[j * next + clamp(i, 0, n - 1) * step]; let s = 0; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { to[j * next + i * step] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } };
    for (let t = 0; t < 3; t++) { const s = new Float32Array(a.length); pass(p, q, w, h, 1, w, rx); pass(q, s, h, w, w, 1, ry); p = s; }
    return p;
  }

  /* The colour of a plain collar, cuff or neckband when it is not that of the cloth; null when there is none to be seen.
     Around the dot at the neck, without the skin and the wall. */
  function collarOf(img, px, top, tall, cloth) {
    const at = (x, y) => { const o = (clamp(Math.round(y), 0, img.h - 1) * img.w + clamp(Math.round(x), 0, img.w - 1)) * 4; return labOf(img.data[o], img.data[o + 1], img.data[o + 2]); };
    const edge = [], seen = [], [nx, ny] = px[4]; for (let i = 0; i < 60; i++) edge.push(at(2, img.h * 0.8 * i / 60), at(img.w - 3, img.h * 0.8 * i / 60), at(img.w * i / 60, 2));
    const wall = groups(edge, 3).filter(g => g.share > 0.15); let all = 0;
    for (let j = 0; j < 40; j++) for (let i = 0; i < 48; i++) { const c = at(nx + (i / 47 - 0.5) * top * 0.5, ny + (j / 39 * 0.2 - 0.14) * tall); all++; if (!skin(c) && !wall.some(g => apart(c, g.at, 0.9) < 9)) seen.push(c); }
    const found = groups(seen, 5), main = found[0];
    if (seen.length < all * 0.15 || !main) return null;
    const near = found.filter(g => apart(g.at, main.at, 0.35) < 9), share = near.reduce((t, g) => t + g.share, 0), c = [0, 0, 0]; let k = 0;
    if (share < 0.62 || apart(main.at, labOf(...cloth), 0.8) < 7) return null;
    /* a collar in the same check or print as the rest changes as often as the rest does */
    const d = top * 0.02, busy = (x0, y0, wide, high, ok) => { const out = []; for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const x = x0 + i / 23 * wide, y = y0 + j / 23 * high, c = at(x, y); if (ok(c)) out.push(Math.max(apart(c, at(x + d, y), 0.9), apart(c, at(x, y + d), 0.9))); } return middleOf(out) || 0; };
    const rest = busy(px[0][0] + top * 0.2, px[0][1], top * 0.6, tall * 0.6, () => true), own = busy(nx - top * 0.25, ny - tall * 0.14, top * 0.5, tall * 0.2, c => near.some(g => apart(c, g.at, 0.5) < 14));
    if (rest > 2.5 && own > rest * 0.55) return null;
    for (let j = 0; j < 40; j++) for (let i = 0; i < 48; i++) { const x = nx + (i / 47 - 0.5) * top * 0.5, y = ny + (j / 39 * 0.2 - 0.14) * tall, q = at(x, y); if (apart(q, main.at, 0.5) < 8) { const o = (clamp(Math.round(y), 0, img.h - 1) * img.w + clamp(Math.round(x), 0, img.w - 1)) * 4; for (let e = 0; e < 3; e++) c[e] += img.data[o + e]; k++; } }
    return k ? hexOf(c.map(v => v / k)) : null;
  }

  const middleOf = list => list.sort((a, b) => a - b)[list.length >> 1];
  const nextTo = (w, n) => (o, fn) => { const x = o % w; if (x) fn(o - 1); if (x < w - 1) fn(o + 1); if (o >= w) fn(o - w); if (o < n - w) fn(o + w); };
  /* The photo in w by h coarse points, and which of them are the wall behind the clothes. */
  function wallOf(img, w, h, k, r) {
    const n = w * h, lab = [], around = nextTo(w, n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {   /* the mean of a few points, so that noise and thin stripes do not count */
      const sum = [0, 0, 0]; let c = 0;
      for (let v = 0; v < r; v++) for (let u = 0; u < r; u++) { const o = (Math.min(img.h - 1, Math.floor(y * k) + v * 2) * img.w + Math.min(img.w - 1, Math.floor(x * k) + u * 2)) * 4; for (let e = 0; e < 3; e++) sum[e] += img.data[o + e]; c++; }
      lab.push(labOf(...sum.map(v => v / c)));
    }
    /* The wall: whatever goes on from the edges of the photo without a step. A white shirt on a white wall still has an outline. */
    const edge = []; for (let y = 0; y < h * 0.85; y += 2) edge.push(lab[y * w + 1], lab[y * w + w - 2]); for (let x = 0; x < w; x += 2) edge.push(lab[w + x]);
    const wall = groups(edge, 4).filter(g => g.share > 0.15), plain = wall.length === 1 && wall[0].share > 0.8, far = plain ? clamp(middleOf(edge.map(p => apart(p, wall[0].at, 0.9))) * 4, 3.2, 12) : 16, back = new Uint8Array(n), queue = [];
    const go = (o, from) => { if (!back[o] && wall.some(g => apart(lab[o], g.at, 0.9) < (from < 0 ? Math.min(6, far) : far)) && (from < 0 || apart(lab[o], lab[from], 1) < 1.7)) { back[o] = 1; queue.push(o); } };
    for (let y = 0; y < h; y++) { go(y * w, -1); go(y * w + w - 1, -1); } for (let x = 0; x < w; x++) go(x, -1);
    while (queue.length) { const o = queue.pop(); around(o, q => go(q, o)); }
    /* An arm with its hand on the hip closes off a piece of wall: upright, beside the middle, and smooth like the rest. */
    const body = []; for (let o = 0; o < n; o++) if (!back[o]) body.push(o % w);
    if (wall.length && body.length) {
      const cx = middleOf(body), pieces = [[], []], been = Uint8Array.from(back), like = (o, d) => wall.some(g => apart(lab[o], g.at, 0.9) < d);
      for (let s = 0; s < n; s++) if (!been[s] && like(s, 5)) {
        const cells = [s]; been[s] = 1; for (let c = 0; c < cells.length; c++) around(cells[c], q => { if (!been[q] && like(q, Math.min(8, far)) && apart(lab[q], lab[cells[c]], 1) < 1.7) { been[q] = 1; cells.push(q); } });
        if (cells.length < n * 0.0012) continue;
        let x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0; cells.forEach(o => { const x = o % w, y = o / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sum += x; });
        if (y1 - y0 > (x1 - x0) * 1.5 && Math.abs(sum / cells.length - cx) > w * 0.1) pieces[sum / cells.length > cx ? 1 : 0].push(cells);
      }
      pieces.forEach(p => { if (p.length && p.length < 3) p.forEach(c => c.forEach(o => { back[o] = 1; })); });   /* more of them are white stripes */
    }
    return { lab, back, wall, plain };
  }

  /* ---------- Checks and stripes ----------
     They repeat exactly, so one clean repeat is enough for the whole garment, and no fold, arm or button of the photo comes along.
     `rgb` is the straightened picture, `keep` says where it shows cloth, rows from `y0` down are looked at. Gives the repeat as
     a picture, its size in cm, what lies on the middle of the front at the hem, and how much of the cloth it does not explain. */
  const FINE = 4, SHARP = 9;   /* points a cm: for looking, and for the repeat itself */
  function repeatOf(rgb, keep, w, h, cmx, cmy, y0) {
    const gw = Math.round(w * cmx * FINE), gh = Math.round(h * cmy * FINE), n = gw * gh, sx = w / gw, sy = h / gh, v = [0, 1, 2].map(() => new Float32Array(n)), ok = new Uint8Array(n), top = Math.round(y0 / sy);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const c = [0, 0, 0], o = y * gw + x; let k = 0, all = 0;
      for (let b = Math.floor(y * sy); b < (y + 1) * sy; b++) for (let a = Math.floor(x * sx); a < (x + 1) * sx; a++) { const i = Math.min(h - 1, b) * w + Math.min(w - 1, a); all++; if (keep[i] > 0.9) { k++; for (let e = 0; e < 3; e++) c[e] += rgb[i * 3 + e]; } }
      if (k > all * 0.7) { ok[o] = 1; labOf(...c.map(t => t / k)).forEach((t, e) => { v[e][o] = e ? t : t * 0.8; }); }
    }
    /* light and wide folds change slowly: only what changes quickly is compared */
    const far = Math.round(6 * FINE), base = soften(Float32Array.from(ok), gw, gh, far, far);
    v.forEach((a, e) => { const slow = soften(a, gw, gh, far, far); for (let o = 0; o < n; o++) a[o] = ok[o] ? a[o] - slow[o] / Math.max(0.02, base[o]) : 0; });
    let many = 0, power = 0; for (let o = top * gw; o < n; o++) if (ok[o]) { many++; power += v[0][o] ** 2 + v[1][o] ** 2 + v[2][o] ** 2; } power /= Math.max(1, many);
    if (many < n * 0.2 || power < 9) return null;   /* too little, or cloth of one colour */
    const gap = (o, q) => (v[0][o] - v[0][q]) ** 2 + (v[1][o] - v[1][q]) ** 2 + (v[2][o] - v[2][q]) ** 2, most = 18 * FINE;
    /* each direction on its own: lines that run along with it say nothing and could drown the others */
    const alike = across => {
      const reach = Math.round(5 * FINE), low = soften(Float32Array.from(ok), gw, gh, across ? reach : 0, across ? 0 : reach), u = v.map(a => soften(a, gw, gh, across ? reach : 0, across ? 0 : reach).map((t, o) => ok[o] ? a[o] - t / Math.max(0.05, low[o]) : 0)), x0 = Math.round(gw * 0.14), x1 = gw - x0, out = [1];
      let mine = 0, c = 0; for (let y = top; y < gh; y++) for (let x = x0; x < x1; x++) { const o = y * gw + x; if (ok[o]) { c++; mine += u[0][o] ** 2 + u[1][o] ** 2 + u[2][o] ** 2; } } mine /= Math.max(1, c); const all = c;
      for (let d = 1; d <= most; d++) { let t = 0, c = 0; for (let y = top; y < gh - (across ? 0 : d); y += across ? 2 : 1) for (let x = x0; x < x1 - (across ? d : 0); x += across ? 1 : 2) { const o = y * gw + x, q = across ? o + d : o + d * gw; if (ok[o] && ok[q]) { t += (u[0][o] - u[0][q]) ** 2 + (u[1][o] - u[1][q]) ** 2 + (u[2][o] - u[2][q]) ** 2; c++; } } out.push(c > all * 0.08 ? 1 - t / c / 2 / mine : 0); }
      return Object.assign(out, { power: mine });
    };
    const period = a => { let low = 1, best = 0; const tops = []; for (let d = 1; d < most; d++) { low = Math.min(low, a[d]); if (d >= 1.2 * FINE && a[d] >= a[d - 1] && a[d] > a[d + 1] && a[d] > 0.14 && a[d] - low > 0.4) { tops.push(d); best = Math.max(best, a[d]); } } const d = tops.find(d => a[d] > best * 0.86); return d ? { at: d + clamp((a[d + 1] - a[d - 1]) / 2 / Math.max(1e-6, 2 * a[d] - a[d - 1] - a[d + 1]), -0.5, 0.5), sure: a[d] } : null; };
    const A = alike(true), B = alike(false), even = a => a.power < power * 0.3, px = period(A), py = period(B), lineX = !px && even(A), lineY = !py && even(B);
    if (!(px || lineX) || !(py || lineY) || lineX && lineY) return null;
    let P = px ? px.at : 8 * FINE, Q = py ? py.at : 8 * FINE; const mw = Math.round(P), mh = Math.round(Q), m = [0, 1, 2].map(() => new Float32Array(mw * mh));
    /* where the cloth and its neighbours agree best, the first repeat is taken */
    const step = 2 * FINE, cw = Math.ceil(gw / step), ch = Math.ceil((gh - top) / step), nc = cw * ch, at = c => [(c % cw + 0.5) * step, top + ((c / cw | 0) + 0.5) * step];
    let seed = -1, least = 1e9;
    for (let c = 0; c < nc; c++) {
      const [x, y] = at(c).map(Math.floor); if (x + mw >= gw || y + mh >= gh) continue;
      let t = 0, k = 0, holes = 0; for (let j = 0; j < mh; j += 2) for (let i = 0; i < mw; i += 2) { const o = (y + j) * gw + x + i; if (!ok[o]) { holes++; continue; } [[mw, 0], [-mw, 0], [0, mh], [0, -mh]].forEach(([a, b]) => { const X = x + i + a, Y = y + j + b; if (X < 0 || Y < top || X >= gw || Y >= gh || !ok[Y * gw + X]) return; t += gap(o, Y * gw + X); k++; }); }
      const s = t / Math.max(1, k) + holes / (mw * mh / 4) * power * 8 + (k < mw * mh / 4 ? power : 0); if (s < least) { least = s; seed = c; }
    }
    if (seed < 0) return null;
    { const [x, y] = at(seed).map(Math.floor); for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) for (let e = 0; e < 3; e++) m[e][j * mw + i] = v[e][(y + j) * gw + x + i]; }
    const [ox, oy] = at(seed).map(Math.floor), turn = (a, b) => ((a % b) + b) % b;
    /* how badly the cloth round a place fits the repeat when it has moved by dx, dy */
    const miss = (x, y, dx, dy) => {
      let t = 0, k = 0; const limit = power * 4, x0 = Math.round(x), y0 = Math.round(y), a0 = turn(x0 - step - dx - ox, P) / P * mw, b0 = turn(y0 - step - dy - oy, Q) / Q * mh, sa = mw / P * 2, sb = mh / Q * 2;
      for (let j = -step, b = b0; j <= step; j += 2, b += sb) {
        const Y = y0 + j; if (Y < 0 || Y >= gh) continue;
        while (b >= mh) b -= mh; const j0 = b | 0, fb = b - j0, r0 = (j0 % mh) * mw, r1 = (j0 + 1) % mh * mw;
        for (let i = -step, a = a0; i <= step; i += 2, a += sa) {
          while (a >= mw) a -= mw; const X = x0 + i, o = Y * gw + X; if (X < 0 || X >= gw || !ok[o]) continue;
          const i0 = a | 0, fa = a - i0, i1 = (i0 + 1) % mw, c0 = (1 - fa) * (1 - fb), c1 = fa * (1 - fb), c2 = (1 - fa) * fb, c3 = fa * fb; let q = 0;
          for (let e = 0; e < 3; e++) { const g = m[e], d = v[e][o] - g[r0 + i0] * c0 - g[r0 + i1] * c1 - g[r1 + i0] * c2 - g[r1 + i1] * c3; q += d * d; }
          t += q < limit ? q : limit; k++;
        }
      }
      return k > 20 ? t / k / power : 4;
    };
    const tile = { w: Math.round(P / FINE * SHARP), h: Math.round(Q / FINE * SHARP), rgb: null };
    /* Woven cloth is made of threads that run all the way: a colour that depends on the column and one that depends on the row. */
    const threads = clean => {
      const T = tile.rgb, tw = tile.w, th = tile.h, mean = [0, 0, 0]; let col, row;
      const sums = () => { col = new Float32Array(tw * 3); row = new Float32Array(th * 3); mean.fill(0); for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) for (let e = 0; e < 3; e++) { const t = T[(j * tw + i) * 3 + e]; col[i * 3 + e] += t / th; row[j * 3 + e] += t / tw; mean[e] += t / tw / th; } };
      sums(); let rest = 0, all = 0; for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) for (let e = 0; e < 3; e++) { const t = T[(j * tw + i) * 3 + e], f = col[i * 3 + e] + row[j * 3 + e] - mean[e]; rest += (t - f) ** 2; all += (t - mean[e]) ** 2; }
      const woven = rest < all * 0.45; if (!clean || !woven) return { mean, woven };
      /* each line of points is moved along until it fits the others, so that bent threads are straight again */
      const line = (n, m, at, own, all) => {
        const by = new Float32Array(n), far = Math.min(8, m >> 3); for (let i = 0; i < n; i++) { let best = 1e12; for (let d = -far; d <= far; d++) { let t = 0; for (let j = 0; j < m; j++) for (let e = 0; e < 3; e++) { const q = T[at(i, (j + d + m) % m) * 3 + e] - own[i * 3 + e] + mean[e] - all[j * 3 + e]; t += q * q; } t *= 1 + 0.004 * d * d; if (t < best) { best = t; by[i] = d; } } }
        const calm = by.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].map(k => by[(i + k + n) % n]).sort((a, b) => a - b)[3]), now = new Float32Array(m * 3);
        for (let i = 0; i < n; i++) { const d = (calm[(i + n - 1) % n] + 2 * calm[i] + calm[(i + 1) % n]) / 4, k = Math.floor(d), f = d - k; for (let j = 0; j < m; j++) for (let e = 0; e < 3; e++) now[j * 3 + e] = lerp(T[at(i, (j + k + m) % m) * 3 + e], T[at(i, (j + k + 1 + m) % m) * 3 + e], f); for (let j = 0; j < m; j++) for (let e = 0; e < 3; e++) T[at(i, j) * 3 + e] = now[j * 3 + e]; }
      };
      for (let k = 0; k < 3; k++) { if (py) { line(tw, th, (i, j) => j * tw + i, col, row); sums(); } if (px) { line(th, tw, (j, i) => j * tw + i, row, col); sums(); } }
      for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) for (let e = 0; e < 3; e++) { const o = (j * tw + i) * 3 + e; T[o] = lerp(T[o], col[i * 3 + e] + row[j * 3 + e] - mean[e], 0.75); }
      return { mean, woven };
    };
    let moved, off;
    const straighten = resize => {
      const S = new Float64Array(9), R = new Float64Array(6), use = []; for (let c = 0; c < nc; c++) if (off[c] < 0.6) { const [x, y] = at(c), k = 1 / (0.05 + off[c]), f = [1, (x - ox) / gw, (y - oy) / gw]; use.push(c); for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) S[a * 3 + b] += k * f[a] * f[b]; R[a] += k * f[a] * moved[c * 2]; R[a + 3] += k * f[a] * moved[c * 2 + 1]; } }
      if (use.length < 20) return;
      const solve = r => { const M = [0, 1, 2].map(a => [S[a * 3], S[a * 3 + 1], S[a * 3 + 2], r[a]]); for (let a = 0; a < 3; a++) { M[a][a] += 1e-6; for (let b = 0; b < 3; b++) if (b !== a) { const t = M[b][a] / M[a][a]; for (let q = a; q < 4; q++) M[b][q] -= t * M[a][q]; } } return M.map((m, a) => m[3] / m[a]); };
      const X = solve(R.subarray(0, 3)), Y = solve(R.subarray(3)), B = 8, bent = new Float32Array(B * B * 3), bin = c => { const [x, y] = at(c); return [turn(x - moved[c * 2] - ox, P) / P * B, turn(y - moved[c * 2 + 1] - oy, Q) / Q * B]; };
      use.forEach(c => { const [x, y] = at(c), [u, q] = bin(c), k = 1 / (0.05 + off[c]), fx = (x - ox) / gw, fy = (y - oy) / gw, dx = moved[c * 2] - X[0] - X[1] * fx - X[2] * fy, dy = moved[c * 2 + 1] - Y[0] - Y[1] * fx - Y[2] * fy;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const iu = Math.floor(u) + a, iq = Math.floor(q) + b, d = (iu + 0.5 - u) ** 2 + (iq + 0.5 - q) ** 2, t = k * Math.exp(-d / 1.2), o = (turn(iq, B) * B + turn(iu, B)) * 3; bent[o] += dx * t; bent[o + 1] += dy * t; bent[o + 2] += t; } });
      for (let c = 0; c < nc; c++) { const [u, q] = bin(c), o = (Math.floor(q) % B * B + Math.floor(u) % B) * 3; if (bent[o + 2] > 1e-6) { if (!lineX) moved[c * 2] -= bent[o] / bent[o + 2]; if (!lineY) moved[c * 2 + 1] -= bent[o + 1] / bent[o + 2]; } }
      if (!resize) return;
      const a = px ? clamp(X[1] / gw, -0.12, 0.12) : 0, b = py ? clamp(Y[2] / gw, -0.12, 0.12) : 0;
      for (let c = 0; c < nc; c++) { const [x, y] = at(c); moved[c * 2] -= (x - moved[c * 2] - ox) * a; moved[c * 2 + 1] -= (y - moved[c * 2 + 1] - oy) * b; }
      P *= 1 + a; Q *= 1 + b;
    };
    /* From there outwards the cloth is followed step by step, because it bends with the body. */
    for (let pass = 0; pass < 3; pass++) {
      moved = new Float32Array(nc * 2); off = new Float32Array(nc).fill(9); const done = new Uint8Array(nc), open = new Map([[seed, 0]]), around = nextTo(cw, nc);
      while (open.size) {
        let c = -1, b = 1e9; open.forEach((e, i) => { if (e < b) { b = e; c = i; } }); open.delete(c);
        const [x, y] = at(c); let dx = 0, dy = 0, k = 0; around(c, q => { if (done[q]) { const g = 1 / (0.05 + off[q]); dx += moved[q * 2] * g; dy += moved[q * 2 + 1] * g; k += g; } }); if (k) { dx /= k; dy /= k; }
        let e = miss(x, y, dx, dy), bx = dx, by = dy; const hx = lineX ? [0] : [-3, -2, -1, 0, 1, 2, 3], hy = lineY ? [0] : [-3, -2, -1, 0, 1, 2, 3];
        for (const a of hx) for (const q of hy) { if (!a && !q) continue; const t = miss(x, y, dx + a, dy + q) + (a * a + q * q) * 0.006; if (t < e) { e = t; bx = dx + a; by = dy + q; } }
        for (const s of pass ? [0.5, 0.25] : [0.5]) { const X = bx, Y = by; for (const a of lineX ? [0] : [-s, 0, s]) for (const q of lineY ? [0] : [-s, 0, s]) { const t = miss(x, y, X + a, Y + q); if (t < e) { e = t; bx = X + a; by = Y + q; } } }
        if (e > 1 && k) { bx = dx; by = dy; }   /* nothing to hold on to: goes along with what lies next to it */
        moved[c * 2] = bx; moved[c * 2 + 1] = by; off[c] = e; done[c] = 1; around(c, q => { if (!done[q]) open.set(q, Math.min(open.has(q) ? open.get(q) : 9, e)); });
      }
      straighten(pass < 2);
      const order = Array.from(off).sort((a, b) => a - b), fine = pass === 2 && threads(0).woven, good = Math.max(fine ? 0.04 : 0.16, order[Math.round(nc * (fine ? 0.15 : 0.4))]);
      const field = (x, y) => { const a = clamp(x / step - 0.5, 0, cw - 1), b = clamp((y - top) / step - 0.5, 0, ch - 1), i = Math.min(cw - 2, a | 0), j = Math.min(ch - 2, b | 0), fa = a - i, fb = b - j, o = j * cw + i, mix = (arr, k, s) => lerp(lerp(arr[o * s + k], arr[(o + 1) * s + k], fa), lerp(arr[(o + cw) * s + k], arr[(o + cw + 1) * s + k], fa), fb); return [mix(moved, 0, 2), mix(moved, 1, 2), mix(off, 0, 1)]; };
      /* all repeats laid on each other; the places that fit best count most */
      const sum = new Float64Array(tile.w * tile.h * 4), put = (i, j, k, o) => { const p = ((j % tile.h) * tile.w + i % tile.w) * 4; for (let e = 0; e < 3; e++) sum[p + e] += rgb[o * 3 + e] * k; sum[p + 3] += k; };
      for (let y = Math.round(y0); y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (keep[o] < 0.95) continue; const X = (x + 0.5) / sx - 0.5, Y = (y + 0.5) / sy - 0.5, [dx, dy, e] = field(X, Y), k = Math.exp(-((e / good) ** 2)) + 0.0005; const a = turn(X - dx - ox, P) / P * tile.w, b = turn(Y - dy - oy, Q) / Q * tile.h, i = a | 0, j = b | 0, fa = a - i, fb = b - j; put(i, j, k * (1 - fa) * (1 - fb), o); put(i + 1, j, k * fa * (1 - fb), o); put(i, j + 1, k * (1 - fa) * fb, o); put(i + 1, j + 1, k * fa * fb, o); }
      tile.rgb = new Float32Array(tile.w * tile.h * 3); const filled = new Float32Array(tile.w * tile.h); for (let o = 0; o < filled.length; o++) if (sum[o * 4 + 3] > 1e-3) { filled[o] = 1; for (let e = 0; e < 3; e++) tile.rgb[o * 3 + e] = sum[o * 4 + e] / sum[o * 4 + 3]; }
      tile.rgb = spread(tile.rgb, filled, tile.w, tile.h, 3);
      /* the next round compares with this cleaner repeat */
      const mean = [0, 0, 0], low = []; for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) { const c = [0, 0, 0]; let k = 0; for (let b = Math.floor(j / mh * tile.h); b < (j + 1) / mh * tile.h; b++) for (let a = Math.floor(i / mw * tile.w); a < (i + 1) / mw * tile.w; a++) { const o = (Math.min(tile.h - 1, b) * tile.w + Math.min(tile.w - 1, a)) * 3; for (let e = 0; e < 3; e++) c[e] += tile.rgb[o + e]; k++; } const q = labOf(...c.map(t => t / k)); q[0] *= 0.8; low.push(q); q.forEach((t, e) => { mean[e] += t / (mw * mh); }); }
      low.forEach((q, o) => q.forEach((t, e) => { m[e][o] = t - mean[e]; }));
      tile.field = field;
    }
    let odd = 0, seen = 0; for (let c = 0; c < nc; c++) { const [x, y] = at(c), o = Math.min(gh - 1, Math.round(y)) * gw + Math.min(gw - 1, Math.round(x)); if (ok[o]) { seen++; if (off[c] > 0.75) odd++; } }
    const { mean, woven } = threads(1);
    /* laid wrongly on each other, a print turns into fog */
    let clear = 0; for (let e = 0; e < 3; e++) m[e].forEach(t => { clear += t * t / mw / mh; }); clear /= power;
    const mx = gw / 2 - 0.5, my = gh - 1, [dx, dy] = tile.field(mx, my);
    return { rgb: tile.rgb, w: tile.w, h: tile.h, power, cm: [P / FINE, Q / FINE], at: [turn(mx - dx - ox, P) / FINE, turn(my - dy - oy, Q) / FINE], odd: odd / Math.max(1, seen), clear, sure: Math.min(px ? px.sure : 1, py ? py.sure : 1), mean, woven };
  }

  /* ---------- Cutting the cloth out of a photo ----------
     img: { data, w, h } with four numbers a point. frame: four dots [x, y] as shares of the photo, in the order
     top left, top right, bottom right, bottom left, as seen in the photo; for a top also a fifth, in the middle of the
     neck, which says how far the person is turned. `like` is the other side of the same garment, to match its cloth. */
  WP.cutPhoto = function (img, frame, kind, like) {
    const px = frame.map(([x, y]) => [x * img.w, y * img.h]), [a, b, c, d] = px, legs = !FLAT[kind], top = Math.hypot(b[0] - a[0], b[1] - a[1]), low = Math.hypot(c[0] - d[0], c[1] - d[1]), tall = (Math.hypot(d[0] - a[0], d[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2;
    const wide = legs ? LEG : FLAT[kind][0], pit = legs ? clamp(LEG * tall / Math.max(1, (top + low) / 2), 14, 90) : FLAT[kind][1] && FLAT[kind][2], high = legs ? pit : FLAT[kind][1];
    if (Math.min(top, low, tall) < Math.min(img.w, img.h) * 0.04) return null;   /* the dots are on one spot */
    const n = W * H, rgb = new Float32Array(n * 3), lab = new Array(n), seen = new Uint8Array(n), up = [0, 1].map(k => ((a[k] + b[k]) - (d[k] + c[k])) / 2 / pit), cmx = wide / W, cmy = high / H;
    /* A body is round: near its sides the same width of cloth takes less room in the photo. When it is turned, one side
       is hidden: `clear` says how well each place can be seen. */
    const deep = 1 / 1.3, half = turn => Math.hypot(Math.cos(turn), deep * Math.sin(turn)); let turn = 0;
    if (!legs && px[4]) {
      const lx = (b[0] - a[0]) / top, ly = (b[1] - a[1]) / top, ux = up[0], uy = up[1], dx = px[4][0] - (a[0] + b[0]) / 2, dy = px[4][1] - (a[1] + b[1]) / 2, off = clamp((dx * uy - dy * ux) / ((lx * uy - ly * ux) || 1) / (top / 2), -0.62, 0.62);
      for (let lo = -1.2, hi = 1.2, i = 0; i < 24; i++) { turn = (lo + hi) / 2; if (deep * Math.sin(turn) / half(turn) < off) lo = turn; else hi = turn; }
    }
    const grid = Math.max(1, Math.max(img.w, img.h) / 200), gw = Math.floor(img.w / grid), gh = Math.floor(img.h / grid), around = legs ? null : wallOf(img, gw, gh, grid, Math.max(1, grid >> 1)), behind = new Float32Array(n), place = new Uint32Array(n);
    const across = new Float32Array(W), clear = new Float32Array(W).fill(1);
    for (let i = 0; i < W; i++) {
      const s = (i + 0.5) / W * 2 - 1, th = s * Math.PI / 2, r = 1 / Math.hypot(Math.sin(th), Math.cos(th) / deep), x = Math.sin(th) * r, z = Math.cos(th) * r;
      if (legs) { across[i] = s; continue; }
      const nx = x, nz = z / (deep * deep), facing = (nz * Math.cos(turn) - nx * Math.sin(turn)) / Math.hypot(nx, nz);   /* 1 looks straight at the camera */
      across[i] = facing > 0 ? (x * Math.cos(turn) + z * Math.sin(turn)) / half(turn) : Math.sign(s); clear[i] = clamp((facing - 0.12) / 0.2, 0, 1) * clamp((1 - Math.abs(s)) / 0.06, 0, 1);
    }
    for (let j = 0; j < H; j++) {
      const t = (H - j - 0.5) * cmy / pit, beyond = Math.max(0, t - 1) * pit, k = Math.min(1, t), L = [lerp(d[0], a[0], k) + up[0] * beyond, lerp(d[1], a[1], k) + up[1] * beyond], R = [lerp(c[0], b[0], k) + up[0] * beyond, lerp(c[1], b[1], k) + up[1] * beyond];
      for (let i = 0; i < W; i++) {
        const u = (1 + across[i] * 0.97) / 2, x = lerp(L[0], R[0], u) - 0.5, y = lerp(L[1], R[1], u) - 0.5, o = j * W + i;
        if (x < 0 || y < 0 || x > img.w - 1 || y > img.h - 1) { lab[o] = [0, 0, 0]; continue; }
        const x0 = Math.min(img.w - 2, x | 0), y0 = Math.min(img.h - 2, y | 0), fx = x - x0, fy = y - y0, p = (y0 * img.w + x0) * 4, q = p + img.w * 4;
        for (let e = 0; e < 3; e++) rgb[o * 3 + e] = lerp(lerp(img.data[p + e], img.data[p + 4 + e], fx), lerp(img.data[q + e], img.data[q + 4 + e], fx), fy);
        if (around) { place[o] = Math.min(gh - 1, y / grid | 0) * gw + Math.min(gw - 1, x / grid | 0); behind[o] = around.back[place[o]]; }
        seen[o] = 1; lab[o] = labOf(rgb[o * 3], rgb[o * 3 + 1], rgb[o * 3 + 2]);
      }
    }
    /* The colours in the middle of the garment are its own. Other colours that reach in from an edge are hands, hair,
       skin or the wall; inside, they are buttons, pockets and prints, and stay. */
    const pick = (x0, x1, y0, y1, step) => { const out = []; for (let j = Math.round(y0 * H); j < y1 * H; j += step) for (let i = Math.round(x0 * W); i < x1 * W; i += step) if (seen[j * W + i]) out.push(lab[j * W + i]); return out; };
    const armRow = 1 - pit / high, own = groups(pick(0.24, 0.76, lerp(armRow, 1, 0.12), lerp(armRow, 1, 0.85), 9), 6), out = new Uint8Array(n), queue = [];
    if (!own.length) return null;
    const foreign = o => !seen[o] || own.every(g => apart(lab[o], g.at) > g.near), push = o => { if (!out[o] && foreign(o)) { out[o] = 1; queue.push(o); } };
    for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); }
    for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
    /* An arm in front of the clothes is skin that comes in from an edge, in one or two large pieces. Many pieces are a pattern. */
    const map = around && skin(own[0].at) ? printedOf(img, gw, gh, grid, around.lab, around.back) : null, onPrint = new Uint8Array(n); let brown = false;
    if (map) {   /* the same place in the photo for every point of the cut */
      for (let o = 0; o < n; o++) if (seen[o]) onPrint[o] = map[place[o]];
      let c = 0, all = 0; for (let j = Math.round(H * 0.4); j < H * 0.9; j += 3) for (let i = Math.round(W * 0.25); i < W * 0.75; i += 3) { all++; c += onPrint[j * W + i]; }
      brown = c > all * 0.6;
    }
    if (!skin(own[0].at) || brown) {
      const human = o => skin(lab[o]) && !onPrint[o];
      const was = new Uint8Array(n), arms = [];
      for (let s = 0; s < n; s++) {
        if (was[s] || !seen[s] || !human(s)) continue;
        const piece = [s]; was[s] = 1; let edge = false;
        for (let c = 0; c < piece.length; c++) { const o = piece[c], i = o % W; if (i < 2 || i > W - 3 || o < W * 2 || o >= n - W * 2) edge = true; [i ? o - 1 : o, i < W - 1 ? o + 1 : o, o >= W ? o - W : o, o < n - W ? o + W : o].forEach(q => { if (!was[q] && seen[q] && human(q)) { was[q] = 1; piece.push(q); } }); }
        if (piece.length > n * (brown ? 0.01 : 0.006)) arms.push({ piece, edge });
      }
      if (arms.length < 5) arms.filter(a => a.edge).forEach(a => a.piece.forEach(o => { if (!out[o]) { out[o] = 1; queue.push(o); } }));
    }
    /* A wall as pale as the white of a print looks like cloth. It is known by its size: wider than any line of a print. */
    if (around && !around.wall.some(g => apart(g.at, own[0].at, 0.7) < 12)) {
      const rx = Math.round(1.8 / cmx), ry = Math.round(1.8 / cmy), core = soften(behind, W, H, rx, ry).map(v => v > 0.96 ? 1 : 0), all = soften(core, W, H, rx, ry);
      for (let o = 0; o < n; o++) if (behind[o] && all[o] > 0.001 && !out[o]) { out[o] = 1; queue.push(o); }
    }
    while (queue.length) { const o = queue.pop(), i = o % W, j = (o / W) | 0; if (i) push(o - 1); if (i < W - 1) push(o + 1); if (j) push(o - W); if (j < H - 1) push(o + W); }
    let keep = Float32Array.from(out, v => v ? 0 : 1);
    keep = soften(keep, W, H, 3, 3).map((v, o) => clamp((v - 0.72) / 0.28, 0, 1) * clear[o % W]);   /* a little inside the edge, where colours mix */
    const left = keep.reduce((s, v) => s + v, 0) / n;

    /* The plain cloth, away from a print in the middle; the light on it is evened by looking only at that cloth. */
    const sides = groups(pick(0.08, 0.3, lerp(armRow, 1, 0.1), 0.95, 9).concat(pick(0.7, 0.92, lerp(armRow, 1, 0.1), 0.95, 9)).filter(p => own.some(g => apart(p, g.at) <= g.near)), 5), base = (sides[0] || own[0]).at;
    const light = new Float32Array(n), plain = new Float32Array(n); let much = 0;
    for (let o = 0; o < n; o++) { light[o] = Math.max(4, 0.3 * rgb[o * 3] + 0.59 * rgb[o * 3 + 1] + 0.11 * rgb[o * 3 + 2]); if (keep[o] > 0.9 && apart(lab[o], base, 0.25) < 9) { plain[o] = 1; much++; } }
    /* At the edge of a print two colours mix; such points would pass the colour of the print on as light. */
    let pure = 0; const clean = plain.map((v, o) => { const i = o % W; const k = v && i > 1 && i < W - 2 && o >= W * 2 && o < n - W * 2 && plain[o - 2] && plain[o + 2] && plain[o - W * 2] && plain[o + W * 2] ? 1 : 0; pure += k; return k; });
    if (pure > much * 0.25) { plain.set(clean); much = pure; }
    const lit = much > n * left * 0.12, ref = [0, 0, 0];
    if (lit) {
      const wash = spread(rgb, plain, W, H, 3), one = new Float32Array(n), gain = [], grey = v => 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2];
      for (let e = 0; e < 3; e++) {
        for (let o = 0; o < n; o++) { one[o] = wash[o * 3 + e]; if (plain[o]) ref[e] += rgb[o * 3 + e] / much; }
        gain.push(soften(one, W, H, Math.round(2 / cmx), Math.round(2 / cmy)));
      }
      /* light and shadow are the same for all three colours, or a white print would take on the colour of the cloth */
      for (let o = 0; o < n; o++) { const all = grey(ref) / Math.max(3, grey([gain[0][o], gain[1][o], gain[2][o]])); for (let e = 0; e < 3; e++) rgb[o * 3 + e] *= clamp(clamp(ref[e] / Math.max(3, gain[e][o]), all * 0.94, all * 1.06) ** 0.85, 0.6, 1.6); }
    }

    /* The patch: where the mix of colours is most like the sides, nothing is missing and the light is even. */
    const sortOf = o => { let b = 0, e = 1e9; sides.forEach((g, i) => { const v = apart(lab[o], g.at); if (v < e) { e = v; b = i; } }); return e < Math.max(11, sides[b] ? sides[b].near : 0) ? b : sides.length; }, pw = Math.round(PATCH / cmx), ph = Math.round(PATCH / cmy);
    let best = null;
    for (let y = Math.round(armRow * H); y + ph < H - 2 / cmy; y += Math.max(6, ph >> 2)) for (let x = Math.round(W * 0.06); x + pw < W * 0.94; x += Math.max(4, pw >> 3)) {
      if (!legs && x < W * 0.53 && x + pw > W * 0.47) continue;   /* buttons and zips are in the middle */
      const mix = new Float32Array(sides.length + 1), quarter = [0, 0, 0, 0]; let holes = 0, cnt = 0, mean = 0, rough = 0, was = 0;
      for (let j = 0; j < ph; j += 4) for (let i = 0; i < pw; i += 4) { const o = (y + j) * W + x + i, l = 0.3 * rgb[o * 3] + 0.59 * rgb[o * 3 + 1] + 0.11 * rgb[o * 3 + 2]; cnt++; holes += 1 - keep[o]; mix[sortOf(o)]++; mean += l; if (i) rough += Math.abs(l - was); was = l; quarter[(i * 2 > pw ? 1 : 0) + (j * 2 > ph ? 2 : 0)] += l; }
      const q = quarter.map(v => v / cnt * 4), uneven = (Math.max(...q) - Math.min(...q)) / Math.max(20, mean / cnt), odd = mix.reduce((s, v, i) => s + Math.abs(v / cnt - (sides[i] ? sides[i].share : 0)), 0);
      const score = holes / cnt * 6 + odd + mix[sides.length] / cnt * 8 + (mix[sides.length] ? 0.12 : 0) + uneven * 2 + rough / Math.max(20 * cnt, mean) * 4;
      if (!best || score < best.score) best = { x, y, score };
    }
    if (!best) return null;
    const again = legs || like ? null : repeatOf(rgb, keep, W, H, cmx, cmy, armRow * H);
    const S = 128, patch = new Float32Array(S * S * 3), grey = new Float32Array(S * S), at = (x, y, e) => { const x0 = clamp(x | 0, 0, W - 2), y0 = clamp(y | 0, 0, H - 2), fx = clamp(x - x0, 0, 1), fy = clamp(y - y0, 0, 1), o = (y0 * W + x0) * 3 + e; return lerp(lerp(rgb[o], rgb[o + 3], fx), lerp(rgb[o + W * 3], rgb[o + W * 3 + 3], fx), fy); };
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = j * S + i; for (let e = 0; e < 3; e++) patch[o * 3 + e] = at(best.x + (i + 0.5) / S * pw, best.y + (j + 0.5) / S * ph, e); }
    /* Folds are wide and soft, a pattern is not: what changes slowly is taken out. In cloth of one colour the rest is mostly folds too. */
    const one = sides.filter(g => g.share > 0.08 && apart(g.at, base, 0.3) > 7).length === 0, r = one ? 7 : 15, colour = [0, 0, 0];
    for (let e = 0; e < 3; e++) {
      for (let o = 0; o < S * S; o++) { grey[o] = patch[o * 3 + e]; colour[e] += grey[o] / (S * S); }
      if (!one && lit) continue;   /* a pattern was evened by its plain cloth already */
      const slow = soften(grey, S, S, r, r);
      for (let o = 0; o < S * S; o++) { const v = grey[o] * clamp(colour[e] / Math.max(3, slow[o]), 0.6, 1.7); patch[o * 3 + e] = one ? lerp(colour[e], v, 0.5) : v; }
    }
    const T = S * 2, tile = new Uint8ClampedArray(T * T * 4);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const o = ((j < S ? j : T - 1 - j) * S + (i < S ? i : T - 1 - i)) * 3, p = (j * T + i) * 4; for (let e = 0; e < 3; e++) tile[p + e] = patch[o + e]; tile[p + 3] = 255; }
    const cut = { tile: { data: tile, w: T, h: T }, colour: hexOf(colour), mean: colour.slice(), left, trim: px[4] ? collarOf(img, px, top, tall, colour) : null, again };
    if (again && again.odd < 0.3 && again.clear > (again.woven ? 0.45 : 0.6)) {   /* the cloth says it all: no fold, arm or button of the photo comes along */
      const t = new Uint8ClampedArray(again.w * again.h * 4); for (let o = 0; o < again.w * again.h; o++) { for (let e = 0; e < 3; e++) t[o * 4 + e] = again.rgb[o * 3 + e]; t[o * 4 + 3] = 255; }
      Object.assign(cut, { tile: { data: t, w: again.w, h: again.h }, size: again.cm, at: again.at, colour: hexOf(again.mean), mean: again.mean, clear: again.clear * (1 - again.odd) });
      if (again.odd < 0.22) return cut;
    }
    if (legs) return cut;
    if (like) {   /* two photos of one shirt are seldom equally light */
      for (let e = 0; e < 3; e++) { const g = clamp(like.mean[e] / Math.max(6, colour[e]), 0.75, 1.33); for (let o = e; o < n * 3; o += 3) rgb[o] *= g; colour[e] = like.mean[e]; ref[e] *= g; }
      Object.assign(cut, { tile: like.tile, size: like.size, at: like.at, mean: like.mean, colour: like.colour });
    }

    /* The whole side: the photo where it shows cloth, and the patch with the light around it where it does not. */
    const pattern = cut.tile, size = cut.size || [TILE, TILE], start = cut.size ? [cut.at[0] - wide / 2, cut.at[1]] : [0, 0], part = (v, of) => ((v % of) + of) % of / of;
    const wash = new Float32Array(n * 3); for (let o = 0; o < n * 3; o++) wash[o] = rgb[o];
    const soft = spread(wash, keep.map((v, o) => v > 0.95 && (!lit || plain[o]) ? 1 : 0), W, H, 3), side = new Uint8ClampedArray(n * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = j * W + i, fade = 1 - clear[i], cm = (i + 0.5) * cmx, rise = (H - j - 0.5) * cmy, tx = (part(cm + start[0], size[0]) * pattern.w) | 0, ty = cut.size ? (part(start[1] - rise, size[1]) * pattern.h) | 0 : T - 1 - ((part(rise, TILE) * T) | 0), p = (ty * pattern.w + tx) * 4, k = keep[o];
      for (let e = 0; e < 3; e++) { const own = lit ? ref[e] : colour[e], fill = pattern.data[p + e] * lerp(soft[o * 3 + e], own, Math.max(fade, 0.35)) / Math.max(6, own); side[o * 4 + e] = lerp(fill, rgb[o * 3 + e], k); }
      side[o * 4 + 3] = 255;
    }
    cut.side = { data: side, w: W, h: H };
    return cut;
  };

  /* ---------- A first guess for the dots ---------- */
  const REST = { top: [[0.3, 0.38], [0.7, 0.38], [0.7, 0.8], [0.3, 0.8], [0.5, 0.2]], legs: [[0.3, 0.3], [0.48, 0.3], [0.46, 0.6], [0.3, 0.6]], skirt: [[0.34, 0.2], [0.66, 0.2], [0.76, 0.8], [0.24, 0.8]] };
  /* Cloth with a brown print has the colours of skin. But skin is smooth, and where it is not (eyes, a beard, a tattoo, fingers)
     the place is small; a print is rough over a wide area. Marks the points that have such an area around them. */
  function printedOf(img, w, h, k, lab, back) {
    const n = w * h, rough = new Uint8Array(n), like = new Uint8Array(n), out = new Uint8Array(n), d = img.data, step = Math.max(1, k * 0.45), far = Math.round(Math.max(w, h) * 0.045);
    const uneven = new Float32Array(n), v = new Float32Array(75);
    for (let o = 0; o < n; o++) if (!back[o]) {
      const x = (o % w + 0.5) * k, y = ((o / w | 0) + 0.5) * k, sum = [0, 0, 0]; let c = 0, all = 0;
      for (let q = -2; q <= 2; q++) for (let t = -2; t <= 2; t++) { const p = (clamp(Math.round(y + q * step), 0, img.h - 1) * img.w + clamp(Math.round(x + t * step), 0, img.w - 1)) * 4; for (let e = 0; e < 3; e++) sum[e] += v[c++] = d[p + e]; }
      for (let q = 0; q < 75; q++) all += Math.abs(v[q] - sum[q % 3] / 25);
      uneven[o] = all / 75; like[o] = skin(lab[o]) ? 1 : 0;
    }
    /* the middle value of a small place, so that the edge of an arm or a button does not count */
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const o = y * w + x; if (back[o]) continue; let c = 0; for (let q = -2; q <= 2; q++) for (let t = -2; t <= 2; t++) if (uneven[o + q * w + t] > ROUGH) c++; rough[o] = c > 12 ? 1 : 0; }
    const sums = a => { const s = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, t = 0; x < w; x++) { t += a[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + t; } return (x, y, r) => { const a0 = Math.max(0, x - r), a1 = Math.min(w, x + r + 1), b0 = Math.max(0, y - r), b1 = Math.min(h, y + r + 1); return (s[b1 * (w + 1) + a1] - s[b0 * (w + 1) + a1] - s[b1 * (w + 1) + a0] + s[b0 * (w + 1) + a0]) / ((2 * r + 1) ** 2); }; };
    const wild = sums(rough), skinny = sums(like), core = new Uint8Array(n), around = nextTo(w, n), been = new Uint8Array(n);
    for (let o = 0; o < n; o++) if (!back[o] && wild(o % w, o / w | 0, far) > 0.8 && skinny(o % w, o / w | 0, far) > 0.55) core[o] = 1;
    /* much larger than two hands together */
    for (let o = 0; o < n; o++) if (core[o] && !been[o]) { const cells = [o]; been[o] = 1; let c = 0; while (c < cells.length) around(cells[c++], q => { if (core[q] && !been[q]) { been[q] = 1; cells.push(q); } }); if (cells.length < n * 0.04) cells.forEach(q => { core[q] = 0; }); }
    const near = sums(core); for (let o = 0; o < n; o++) if (!back[o] && rough[o] && near(o % w, o / w | 0, far) > 0) out[o] = 1;
    /* a smooth stripe inside belongs to it */
    const most = sums(out), there = sums(back.map(v => v ? 0 : 1)); for (let o = 0; o < n; o++) if (!back[o] && !out[o] && near(o % w, o / w | 0, far) > 0 && most(o % w, o / w | 0, 4) > there(o % w, o / w | 0, 4) * 0.65) out[o] = 1;
    return out;
  }

  /* Looks for the largest piece of one colour in front of a plain wall. `hint` is the colour the shop names, if any.
     The person can always move the dots, so a rough answer is good enough. */
  WP.guessDots = function (img, kind, hint) {
    const legs = !FLAT[kind], skirt = kind === 'skirt', rest = (legs ? REST.legs : skirt ? REST.skirt : REST.top).map(p => p.slice()), k = Math.max(1, Math.max(img.w, img.h) / 200), w = Math.floor(img.w / k), h = Math.floor(img.h / k), n = w * h, r = Math.max(1, k >> 1);
    if (w < 20 || h < 20) return rest;
    const { lab, back, wall, plain } = wallOf(img, w, h, k, r), queue = [], around = nextTo(w, n), mid = middleOf;
    const body = []; for (let o = 0; o < n; o++) if (!back[o]) body.push(o);
    if (body.length < n * 0.04) return rest;
    const printed = printedOf(img, w, h, k, lab, back), human = Uint8Array.from(lab, (c, o) => !printed[o] && skin(c) ? 1 : 0);
    const want = hint && labOf(...[1, 3, 5].map(i => parseInt(hint.slice(i, i + 2), 16)));
    /* Light and shadow on one cloth count as one colour, and pieces side by side as one garment: a row of buttons may part them. */
    const found = groups(body.filter((_, i) => i % 3 === 0).map(o => lab[o]), 8), sets = found.map(g => found.filter(q => apart(g.at, q.at, 0.22) < 8));
    /* where to expect it: in a photo from head to toe a shirt is high up */
    const bx = body.map(o => o % w), by = body.map(o => o / w | 0).sort((a, b) => a - b), from = by[by.length * 0.01 | 0], to = by[by.length * 0.99 | 0], lean = mid(bx.slice().map(x => Math.abs(x - w / 2))) * 4, whole = (to - from) > 2.4 * Math.max(lean, w * 0.2) && to - from > h * 0.6, hope = whole ? (from + (to - from) * (legs || skirt ? 0.68 : 0.33)) / h : legs || skirt ? 0.62 : 0.48;
    /* A busy print has no colour of its own that is large enough; it is found as the part where the colours change all the time. */
    const busy = new Uint8Array(n), print = new Uint8Array(n), box = (o, r, fn) => { const x = o % w, y = o / w | 0; for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) if (!back[v * w + u]) fn(v * w + u); };
    body.forEach(o => { const sum = [0, 0, 0]; let c = 0, d = 0; box(o, 2, q => { c++; for (let e = 0; e < 3; e++) sum[e] += lab[q][e]; }); const m = sum.map(v => v / c); box(o, 2, q => { d += apart(lab[q], m); }); busy[o] = d / c > 7 ? 1 : 0; });
    let much = 0; body.forEach(o => { let c = 0, d = 0; box(o, 4, q => { c++; d += busy[q]; }); if (d > c * 0.75) { much++; box(o, 2, q => { print[q] = 1; }); } });
    const mid3 = cells => [0, 1, 2].map(e => mid(cells.filter((_, i) => i % 3 === 0).map(o => lab[o][e])));
    /* Lines of a print, stripes and a strip of buttons do not part a garment: narrow places between its pieces belong to it. */
    const reach = Math.max(2, Math.round(Math.max(w, h) * 0.022)), widest = (a, side, most, reach) => { const out = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = most ? 0 : 1; for (let q = -reach; q <= reach; q++) { const X = side ? x + q : x, Y = side ? y : y + q; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; if (most ? a[Y * w + X] : !a[Y * w + X]) { v = most; break; } } out[y * w + x] = v; } return out; };
    const joined = (a, ok, far) => { const r = far || reach, big = widest(widest(a, true, 1, r), false, 1, r); for (let o = 0; o < n; o++) if (!ok(o)) big[o] = 0; const small = widest(widest(big.map((v, o) => ok(o) ? v : 1), true, 0, r), false, 0, r); return a.map((v, o) => v || small[o] && ok(o) ? 1 : 0); };
    /* A hem: below it the mix of colours is another one for good. Without it, a white print and white trousers would be one piece. */
    const which = lab.map((c, o) => { if (back[o]) return -1; let b = 0, e = 1e9; found.forEach((g, i) => { const v = apart(c, g.at, 0.4); if (v < e) { e = v; b = i; } }); return b; });
    const alike = found.map(g => found.map(q => apart(g.at, q.at, 0.22) < 8));   /* light and shadow of one cloth */
    const hemOf = cells => {
      const rows = new Map(), cx = mid(cells.map(o => o % w)); let y0 = h, y1 = 0; const inside = new Uint8Array(n); cells.forEach(o => { const y = o / w | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); inside[o] = 1; });
      const tall = y1 - y0; if (tall < h * 0.2) return 0;
      for (let y = y0; y <= y1; y++) { const row = new Float32Array(found.length); let c = 0; for (let x = Math.max(0, cx - w * 0.13 | 0); x < Math.min(w, cx + w * 0.13); x++) if (inside[y * w + x]) { row[which[y * w + x]]++; c++; } if (c > 3) rows.set(y, row.map((_, i) => row.reduce((t, v, j) => t + (alike[i][j] ? v : 0), 0) / c)); }
      const mean = (from, to) => { const sum = new Float32Array(found.length); let c = 0; for (let y = from; y < to; y++) if (rows.has(y)) { rows.get(y).forEach((v, i) => { sum[i] += v; }); c++; } return sum.map(v => v / Math.max(1, c)); };
      let at = 0, most = kind === 'dress' ? 0.75 : 0.5; const near = Math.round(tall * 0.16);
      for (let y = Math.round(y0 + tall * (legs || skirt ? 0.1 : 0.25)); y < y0 + tall * (legs || skirt ? 0.65 : 0.9); y++) {   /* all above against all below, and also close to the line */
        const gap = (a, b) => a.reduce((t, v, i) => Math.max(t, Math.abs(v - b[i])), 0), v = Math.min(gap(mean(y0, y), mean(y, y1 + 1)), gap(mean(y - near, y), mean(y, y + near)));
        if (v > most) { most = v; at = y; }
      }
      return at;
    };
    const cloths = found.map(() => [0, 0]); which.forEach((i, o) => { if (i >= 0) cloths[i][printed[o]]++; });
    /* where a brown print is found at the height of the clothes, what is smooth and has the colour of skin is skin, whatever colour the shop names */
    const shown = !legs && !skirt && printed.reduce((t, v, o) => t + (v && Math.abs((o / w | 0) / h - hope) < 0.2 ? 1 : 0), 0) > n * 0.03, fleshy = found.map((g, i) => skin(g.at) && !shown && cloths[i][1] <= cloths[i][0]);
    let best = null;
    sets.concat(much > n * 0.02 ? [null] : [], shown ? ['brown'] : []).forEach((what, i) => {
      const set = what === 'brown' ? null : what;
      const own = o => !back[o] && !(set && human[o] && skin(found[i].at) && !fleshy[i]) && (set ? set.some(g => apart(lab[o], g.at, 0.4) < Math.max(10, g.near * 0.8)) : what ? printed[o] : print[o]), flesh = set && fleshy[i], cloth = Uint8Array.from(lab, (_, o) => own(o) ? 1 : 0), all = flesh ? cloth : joined(cloth, o => !back[o] && !human[o]);   /* clothes the colour of skin would be joined with the arms */
      const mark = new Uint8Array(n), is = o => all[o] && !mark[o], list = [];
      body.forEach(start => {
        if (!is(start)) return;
        const cells = [start]; mark[start] = 1;
        for (let c = 0; c < cells.length; c++) around(cells[c], q => { if (is(q)) { mark[q] = 1; cells.push(q); } });
        if (cells.length < n * 0.004) return;
        const xs = cells.map(o => o % w), ys = cells.map(o => o / w | 0); let x0 = w, x1 = 0, y0 = h, y1 = 0; cells.forEach((_, c) => { x0 = Math.min(x0, xs[c]); x1 = Math.max(x1, xs[c]); y0 = Math.min(y0, ys[c]); y1 = Math.max(y1, ys[c]); });
        list.push({ cells, x0, x1, y0, y1 });
      });
      list.sort((a, b) => b.cells.length - a.cells.length);
      list.slice(0, 4).forEach(big => {
        if (big.cells.length < n * 0.008) return;
        /* wide stripes come as many pieces, each next to the one before */
        const near = list.filter(p => p !== big && p.cells.length > big.cells.length * 0.12 && Math.min(p.y1, big.y1) - Math.max(p.y0, big.y0) > (p.y1 - p.y0) * 0.7); let cells = big.cells, x0 = big.x0, x1 = big.x1, step = 0;
        for (let more = true; more;) { more = false; near.forEach((p, i) => { if (p && p.x0 < x1 + w * 0.05 && p.x1 > x0 - w * 0.05) { step = Math.max(step, p.x0 - x1, x0 - p.x1); cells = cells.concat(p.cells); x0 = Math.min(x0, p.x0); x1 = Math.max(x1, p.x1); near[i] = null; more = true; } }); }
        /* between the points of a collar is a neck, not cloth */
        if (!flesh) { let top = h, end = 0; cells.forEach(o => { const y = o / w | 0; if (cloth[o] && y < top) top = y; end = Math.max(end, y); }); cells = cells.filter(o => cloth[o] || (o / w | 0) > top + (end - top) * 0.1); }
        const large = cells.length, solid = cells.reduce((t, o) => t + cloth[o], 0) / large, hem = flesh ? 0 : hemOf(cells); if (hem) { const kept = cells.filter(o => legs || skirt ? (o / w | 0) >= hem : (o / w | 0) < hem); if (kept.length > n * 0.008) cells = kept; }
        const mx = cells.reduce((s, o) => s + o % w, 0) / cells.length / w, my = cells.reduce((s, o) => s + (o / w | 0), 0) / cells.length / h;
        const meant = set && want && apart(found[i].at, want, 0.4) < 12;
        if (set && fleshy[i] && !meant && large < body.length * 0.25) return;   /* a face, an arm or a leg */
        const score = Math.sqrt(cells.length / n) * (1 - Math.abs(mx - 0.5)) * Math.exp(-(((my - hope) / (whole ? 0.17 : 0.3)) ** 2)) * Math.min(1, solid / 0.8) ** 2 * (!set ? (what ? 1 : want ? 0.45 : 0.8) : want ? Math.exp(-apart(found[i].at, want, 0.4) / 16) : fleshy[i] ? 0.5 : 1);
        if (!best || score > best.score) best = { score, cells, step, flesh };
      });
    });
    if (!best) return rest;
    /* The winner once more with a longer reach, so that a wide strip of buttons or a speckled print leaves no gaps. */
    if (!best.flesh) {
      const it = new Uint8Array(n), been = new Uint8Array(n); best.cells.forEach(o => { it[o] = 1; });
      const row = new Uint16Array(h); best.cells.forEach(o => { row[o / w | 0]++; }); const used = [...row.keys()].filter(y => row[y]), wide = mid(used.map(y => row[y])) * 0.6, y0 = used[0], y1 = used.filter(y => row[y] >= wide).pop(), cx = mid(best.cells.map(o => o % w)), half = wide / 0.6 * 0.42, whole = joined(it, o => !back[o] && !human[o] && (o / w | 0) > y0 + (y1 - y0) * 0.1, reach * 2).map((v, o) => v && (o / w | 0) <= y1 && Math.abs(o % w - cx) < half ? 1 : 0), cells = best.cells.slice(); cells.forEach(o => { been[o] = 1; });
      for (let c = 0; c < cells.length; c++) around(cells[c], q => { if (whole[q] && !been[q]) { been[q] = 1; cells.push(q); } });
      best.cells = cells;
    }
    /* Dark hair above a dark collar: rows of hair, then rows that are mostly face or neck. Only what lies below is clothes. */
    if (!legs && !skirt && !best.flesh) {
      const row = new Map(); let y0 = h, y1 = 0; best.cells.forEach(o => { const y = o / w | 0; row.set(y, (row.get(y) || 0) + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      const on = new Uint8Array(n), c0 = mid(best.cells.map(o => o % w)); best.cells.forEach(o => { on[o] = 1; });
      let hair = 0, bare = 0, at = 0;
      for (let y = y0; y < y0 + (y1 - y0) * 0.55; y++) { let s = 0; for (let x = Math.max(0, c0 - w * 0.2 | 0); x < Math.min(w, c0 + w * 0.2); x++) if (!back[y * w + x] && !on[y * w + x] && human[y * w + x]) s++; const c = row.get(y) || 0; if (s > 3 && s > c * 2) { if (hair > 2) { bare++; at = y + 1; } } else if (c > 2 && !at) hair++; }
      if (bare > Math.max(2, h * 0.018)) { const kept = best.cells.filter(o => (o / w | 0) >= at); if (kept.length > best.cells.length * 0.78) best.cells = kept; }
    }
    /* How well this photo would do: all of the clothes in it, large, before a plain wall. */
    const cut = best.cells.filter(o => o % w === 0 || o % w === w - 1).length / h + best.cells.filter(o => o >= n - w).length / w, good = Math.sqrt(Math.min(0.35, best.cells.length / n)) * (plain ? 1 : 0.4) * (cut > 0.12 ? 0.35 : 1);
    const on = new Uint8Array(n).fill(1), hit = new Uint8Array(n); best.cells.forEach(o => { hit[o] = 1; });   /* a print inside belongs to it */
    const air = o => { if (!hit[o] && on[o]) { on[o] = 0; queue.push(o); } };
    for (let y = 0; y < h; y++) { air(y * w); air(y * w + w - 1); } for (let x = 0; x < w; x++) { air(x); air(n - 1 - x); } back.forEach((v, o) => { if (v) air(o); });
    while (queue.length) around(queue.pop(), air);
    const cx = mid(best.cells.map(o => o % w)), gap = Math.max(2, Math.round(w * 0.035), best.step + 1);
    /* how far the piece goes to both sides of a column in one row; a thin gap such as a row of buttons is stepped over, and in a brown print also the skin in an open neck */
    const ends = best.cells.reduce((e, o) => [Math.min(e[0], o / w | 0), Math.max(e[1], o / w | 0)], [h, 0]), open = lerp(ends[0], ends[1], 0.4), one = (y, x) => shown && y < open && human[y * w + x] && Math.abs(x - cx) < w * 0.12 ? 0 : back[y * w + x] && back[y * w + Math.min(w - 1, x + 1)] ? 99 : 1;   /* behind a strip of wall comes an arm */
    const run = (y, at) => { let a = -1, b = -1; for (let x = at, miss = 0; x >= 0 && miss <= gap; x--) if (on[y * w + x]) { a = x; miss = 0; } else miss += one(y, x); for (let x = at, miss = 0; x < w && miss <= gap; x++) if (on[y * w + x]) { b = x + 1; miss = 0; } else miss += one(y, x); return a < 0 && b < 0 ? null : [a < 0 ? at : a, b < 0 ? at : b]; };
    const rows = []; for (let y = 0; y < h; y++) { const e = run(y, cx); if (e && e[1] - e[0] > w * 0.06) rows.push([y, e[0], e[1]]); }
    if (rows.length < h * 0.1) return rest;
    /* narrow rows are hair or a neck, measured against the clothes with their sleeves */
    const size = mid(rows.map(e => { let c = 0; for (let x = 0; x < w; x++) c += on[e[0] * w + x]; return Math.max(c, e[2] - e[1]); })), full = rows.filter(e => e[2] - e[1] > size * 0.42), y0 = full[0][0], y1 = full[full.length - 1][0] + 1, tall = y1 - y0, part = (from, to) => { const list = full.filter(e => e[0] >= lerp(y0, y1, from) && e[0] <= lerp(y0, y1, to)); return list.length ? [mid(list.map(e => e[1])), mid(list.map(e => e[2]))] : null; };
    const done = d => d.map(([x, y]) => [clamp(x / w, 0.01, 0.99), clamp(y / h, 0.01, 0.99)]);
    if (legs) {   /* a box on one leg, clear of its edges */
      const e = part(0.24, 0.5); if (!e) return rest;
      const half = (e[1] - e[0]) / 2, l = e[0] + half * 0.16, q = e[0] + half * 0.84; return Object.assign(done([[l, lerp(y0, y1, 0.24)], [q, lerp(y0, y1, 0.24)], [q, lerp(y0, y1, 0.5)], [l, lerp(y0, y1, 0.5)]]), { like: good });
    }
    const low = part(0.72, 0.95) || part(0.4, 1); if (!low) return rest;
    if (skirt) { const top = part(0, 0.08) || low; return Object.assign(done([[top[0], y0], [top[1], y0], [low[1], y1], [low[0], y1]]), { like: good }); }
    /* Sleeves beside the body make it look wider. The shoulders say how wide it can really be. */
    const high = part(0.1, 0.18) || low, broad = high[1] - high[0];
    /* A brown print with sleeves that touch the body all the way down: no gap shows where the body ends, and no bare arm either. */
    let sleeved = false;
    if (shown && low[1] - low[0] > broad * 0.85) { let c = 0, all = 0; for (let y = Math.round(lerp(y0, y1, 0.35)); y < lerp(y0, y1, 0.6); y++) { let s = 0; for (let x = Math.max(0, Math.round(low[0] - broad * 0.25)); x < Math.min(w, low[1] + broad * 0.25); x++) if ((x < low[0] || x > low[1]) && !back[y * w + x] && !hit[y * w + x] && human[y * w + x]) s++; all++; if (s > broad * 0.06) c++; } sleeved = c < all * 0.3; }
    const wide = Math.min(low[1] - low[0], sleeved ? broad * 0.72 : 1e9, (high[1] - high[0]) * (kind === 'dress' || kind === 'kurta' ? 1.3 : 1.1), tall * (kind === 'dress' || kind === 'kurta' ? 0.7 : 0.95)), cLow = (low[0] + low[1]) / 2, cTop = (cLow + (high[0] + high[1]) / 2) / 2, pit = y0 + tall * (1 - FLAT[kind][2] / (FLAT[kind][1] + 2));
    /* The neck: where the person is narrowest, just above the clothes. Without a head in the photo, the top of the clothes. */
    let thin = null;
    for (let y = Math.round(y0 + tall * 0.03); y > Math.max(1, y0 - tall * 0.2); y--) { let a = -1, b = -1; for (let x = Math.round(cTop - wide * 0.45); x < cTop + wide * 0.45; x++) if (x > 0 && x < w && !back[y * w + x]) { if (a < 0) a = x; b = x + 1; } if (b - a > wide * 0.12 && (!thin || b - a < thin[1] - thin[0])) thin = [a, b]; }
    const neck = thin && thin[1] - thin[0] < wide * 0.6 ? thin : part(0, 0.05) || high, middle = clamp((neck[0] + neck[1]) / 2, cTop - wide * 0.3, cTop + wide * 0.3);
    /* A face or only hair above the clothes tells the front from the back. One person's brown hair has the colour of another
       one's skin, so it is compared with the lighter part of this person's own skin. */
    let head = 0; const tones = [];
    for (let y = Math.max(0, Math.round(y0 - tall * 0.34)); y < y0; y++) for (let x = Math.max(0, Math.round(middle - wide * 0.3)); x < Math.min(w, middle + wide * 0.3); x++) if (!back[y * w + x] && !hit[y * w + x] && !(wall.some(g => apart(lab[y * w + x], g.at, 0.2) < 7) && !human[y * w + x] && lab[y * w + x][0] > 35)) { head++;   /* a shadow on the wall is no hair */ if (human[y * w + x]) tones.push(lab[y * w + x]); }
    const tone = list => [0, 1, 2].map(e => mid(list.map(c => c[e]))), arms = [];
    for (let y = Math.round(y0 + tall * 0.2); y < y1; y++) for (let x = 0; x < w; x++) if (!back[y * w + x] && !hit[y * w + x] && human[y * w + x]) arms.push(lab[y * w + x]);   /* beside the clothes, so not the trousers */
    tones.sort((a, b) => a[0] - b[0]); const light = tones.slice(Math.floor(tones.length * 0.6), Math.floor(tones.length * 0.8) + 1); let own = light.length ? tone(light) : null;
    if (own && arms.length > wide * tall * 0.02) { const arm = tone(arms); if (arm[0] > own[0]) own = arm; }
    const face = own ? tones.filter(c => apart(c, own) < 18).length : 0;
    const dots = done([[cTop - wide / 2, pit], [cTop + wide / 2, pit], [cLow + wide / 2, y1], [cLow - wide / 2, y1], [middle, y0 + tall * 0.04]]);
    /* Hands or arms in front of the clothes would end up on them, so another photo is better. */
    let inside = 0, bare = 0; if (!best.flesh && (!skin(mid3(best.cells)) || best.cells.filter(o => printed[o]).length > best.cells.length / 2)) for (let y = Math.round(y0 + tall * 0.15); y < y1; y++) for (let x = Math.round(Math.max(0, cTop - wide * 0.45)); x < Math.min(w, cTop + wide * 0.45); x++) { inside++; if (!back[y * w + x] && human[y * w + x]) bare++; }
    const turned = Math.abs(middle - cTop) / wide;
    /* Bare arms beside the clothes from the elbow down: the sleeves are short. Hands alone: they are long. */
    const beside = shown ? widest(widest(printed, true, 1, 3), false, 1, 3) : back;   /* the very edge of a brown sleeve looks like an arm */
    let arm = 0, seen = 0; if (!best.flesh) for (let y = Math.round(y0 + tall * 0.38); y < Math.min(y1, y0 + tall * (kind === 'kurta' || kind === 'dress' ? 0.68 : 0.95)); y++) { let c = 0; for (let x = Math.round(Math.max(0, cTop - wide * 1.3)); x < Math.min(w, cTop + wide * 1.3); x++) if (Math.abs(x - cTop) > wide * 0.38 && !back[y * w + x] && !beside[y * w + x] && !hit[y * w + x] && human[y * w + x]) c++; seen++; if (c > Math.max(1, wide * 0.05)) arm++; }
    const sleeves = best.flesh || seen < 8 ? null : arm / seen;
    /* How long the clothes are, as a share of the person, when the photo shows them from head to toe. Below the feet may be a floor. */
    let feet = y1; for (let y = y1, gone = 0; y < h && gone < 3; y++) { let c = 0; for (let x = 0; x < w; x++) c += !back[y * w + x]; if (c > wide * 2) break; if (c > 1) { feet = y; gone = 0; } else gone++; }
    const long = whole && from > 1 && feet < h - 2 && feet - y1 > (y1 - from) * 0.25 ? +(tall / (feet - from)).toFixed(3) : null;
    /* Far too short for its kind: crossed arms or the edge cut it in two, or it is a piece of cloth on a card. */
    const entire = tall / (low[1] - low[0]) > 0.65 * FLAT[kind][1] / FLAT[kind][0];
    return Object.assign(dots, { short: sleeves === null ? null : +sleeves.toFixed(2), long, like: good * (entire ? 1 : 0.3) * (1 - turned) * (1 - Math.min(0.5, bare / Math.max(1, inside) * 5)), back: entire && cut <= 0.12 && head > wide * tall * 0.03 && face < head * 0.52 });
  };
  /* What the photos say about the cut: looks is a list of what guessDots found. Bare arms mean short sleeves; the length is in cm,
     for a size M, and only kept when such clothes can have it: a shirt tucked in looks far too short. */
  WP.cutFrom = function (kind, looks, presentation) {
    const arms = looks.map(d => d.short).filter(v => typeof v === 'number'), k = WP.kind(kind), usual = k && (presentation === 'female' ? k.f : k.m).length, out = { short: null, length: null };
    if (arms.length) { const v = arms.reduce((a, b) => a + b, 0) / arms.length; out.short = v > 0.6 ? true : v < 0.45 ? false : null; }
    /* a garment follows the curves of the body, so it is longer than it looks */
    const long = looks.map(d => d.long).filter(Boolean).map(v => v * (presentation === 'female' ? 190 : 200)).filter(v => usual && v > usual * 0.82 && v < usual * 1.25).sort((a, b) => a - b);
    if (long.length) out.length = Math.round(long[long.length >> 1]);
    return out;
  };
  WP.goodDots = d => Array.isArray(d) && (d.length === 4 || d.length === 5) && d.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && v >= 0 && v <= 1)) ? d.map(p => p.map(v => Math.round(v * 1e4) / 1e4)) : null;

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
  if (typeof document === 'undefined') return;

  /* ---------- Pictures in the browser ---------- */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const paint = p => { const c = canvas(p.w, p.h); c.getContext('2d').putImageData(new ImageData(p.data, p.w, p.h), 0, 0); return c; };
  const LARGEST = 1200;
  /* Any picture the browser can open, upright and not too large. */
  WP.openPhoto = blob => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob), img = new Image(), bad = () => { URL.revokeObjectURL(url); reject(new Error('picture')); };
    img.onerror = bad;
    img.onload = () => {
      const k = Math.min(1, LARGEST / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      if (w < 40 || h < 40) return bad();
      const c = canvas(w, h); c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); resolve(c);
    };
    img.src = url;
  });
  WP.pointsOf = c => ({ data: c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height });
  /* front, back: { photo: canvas, dots }. Without a back, the back is plain cloth; a tile comes from the front if there is one. */
  WP.makePhoto = function (kind, sides) {
    const out = { front: null, back: null, tile: null, size: null, at: null, colour: null, trim: null }; let first = null;
    ['front', 'back'].forEach(s => {
      if (!sides[s]) return;
      const sure = first && !first.side, cut = WP.cutPhoto(WP.pointsOf(sides[s].photo), sides[s].dots, kind, sure ? null : first);
      if (!cut || sure && !(cut.size && !cut.side && cut.clear > first.clear)) return;
      if (sure) first = null;   /* a check or stripe is taken from the photo that shows it best */
      if (cut.side) out[s] = paint(cut.side);
      out.trim = out.trim || cut.trim;   /* a plain collar on a printed shirt */
      if (!first) { first = cut; out.tile = paint(cut.tile); out.size = cut.size || null; out.at = cut.at || null; out.colour = cut.colour; }
    });
    return out.tile ? out : null;
  };

  const DOTS = { top: ['Left armpit', 'Right armpit', 'Right corner at the bottom', 'Left corner at the bottom', 'Middle of the neck'], skirt: ['Left side of the waist', 'Right side of the waist', 'Right corner at the bottom', 'Left corner at the bottom'], legs: ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner'] };
  /* A photo with its dots, to drag with a finger, a mouse or the arrow keys. `done(dots)` is called when one was moved.
     A finger hides the place it points at, so that place is shown larger in a corner of the photo. */
  WP.dotBox = function (photo, dots, kind, done) {
    const el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; }, svg = (tag, cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); e.setAttribute('class', cls); return e; };
    const box = el('div', 'dots'), lines = svg('svg', 'lines'), under = svg('path', 'under'), over = svg('path', 'over'), glass = el('canvas', 'glass'), now = dots.map(p => p.slice()), names = DOTS[WP.dotGroup(kind)] || DOTS.top, SIZE = 192;
    const view = el('canvas', 'photo'); view.width = photo.width; view.height = photo.height; view.getContext('2d').drawImage(photo, 0, 0);
    lines.setAttribute('viewBox', '0 0 100 100'); lines.setAttribute('preserveAspectRatio', 'none'); lines.setAttribute('aria-hidden', 'true'); lines.append(under, over);
    glass.width = glass.height = SIZE; glass.hidden = true; glass.setAttribute('aria-hidden', 'true'); box.append(view, lines);
    const grips = now.map((p, i) => { const b = el('button', i === 4 ? 'grip neck' : 'grip'); b.type = 'button'; b.setAttribute('aria-label', names[i] + '. Drag it, or use the arrow keys.'); b.title = names[i]; box.append(b); return b; });
    box.append(glass);
    const show = () => { const d = 'M' + now.slice(0, 4).map(p => (p[0] * 100).toFixed(2) + ' ' + (p[1] * 100).toFixed(2)).join('L') + 'Z'; under.setAttribute('d', d); over.setAttribute('d', d); grips.forEach((b, i) => { b.style.left = now[i][0] * 100 + '%'; b.style.top = now[i][1] * 100 + '%'; }); };
    const look = i => {
      const g = glass.getContext('2d'), across = photo.width * 0.2, k = SIZE / across, x = now[i][0] * photo.width, y = now[i][1] * photo.height;
      g.fillStyle = '#8d939b'; g.fillRect(0, 0, SIZE, SIZE); g.drawImage(photo, (across / 2 - x) * k, (across / 2 - y) * k, photo.width * k, photo.height * k);
      for (const [c, w] of [['#fff', 5], ['#e11d48', 2]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(SIZE / 2, SIZE / 2, 11, 0, 7); g.stroke(); }
      glass.classList.toggle('right', now[i][0] < 0.5); glass.hidden = false;
    };
    const move = (i, x, y) => { now[i] = [clamp(x, 0, 1), clamp(y, 0, 1)]; show(); look(i); };
    grips.forEach((b, i) => {
      let from = null;
      b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, at: now[i].slice(), moved: false }; look(i); });
      b.addEventListener('pointermove', e => { if (!from) return; const r = view.getBoundingClientRect(); from.moved = true; move(i, from.at[0] + (e.clientX - from.x) / r.width, from.at[1] + (e.clientY - from.y) / r.height); });
      const end = () => { if (!from) return; const moved = from.moved; from = null; glass.hidden = true; if (moved) done(WP.goodDots(now)); };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
      b.addEventListener('keydown', e => { const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!step) return; e.preventDefault(); const k = e.shiftKey ? 0.03 : 0.006; move(i, now[i][0] + step[0] * k, now[i][1] + step[1] * k); });
      b.addEventListener('keyup', e => { if (/^Arrow/.test(e.key)) done(WP.goodDots(now)); });
      b.addEventListener('blur', () => { glass.hidden = true; });
    });
    show();
    return box;
  };

  /* Goes up when the cutting gets better, so that photos kept earlier are cut again. */
  WP.PHOTO_RULES = 4;

  /* ---------- Keeping them ----------
     Photos are too large for the place where sizes are kept, so they have their own on this device. If the browser
     has none to give, they last until the page is closed. They never leave the device. */
  WP.PHOTOS = new Map();
  const STORE = 'photos', ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  let base = null;
  const open = () => base || (base = new Promise((ok, no) => { const r = indexedDB.open('wearperfect', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error || new Error('blocked')); }));
  const store = way => open().then(d => d.transaction(STORE, way).objectStore(STORE));
  const pack = c => new Promise(ok => c.toBlob(b => b.arrayBuffer().then(ok), 'image/jpeg', 0.86)), unpack = a => WP.openPhoto(new Blob([a], { type: 'image/jpeg' }));
  WP.keepPhoto = async function (id, made, sides) {
    WP.PHOTOS.set(id, made);
    try {
      const row = { made: WP.PHOTO_RULES, colour: made.colour, trim: made.trim, size: made.size, at: made.at, tile: await pack(made.tile) };
      for (const s of ['front', 'back']) { if (made[s]) row[s] = await pack(made[s]); if (sides[s]) row[s + 'Photo'] = { dots: sides[s].dots, moved: !!sides[s].moved, photo: await pack(sides[s].photo) }; }
      await ask((await store('readwrite')).put(row, id));
      return true;
    } catch (e) { return false; }
  };
  const room = d => Math.abs(d.slice(0, 4).reduce((t, p, i) => { const q = d[(i + 1) % 4]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  /* A photo kept before the cutting got better is cut again. Dots on a small part of the clothes are guessed again, the others stay. */
  async function renew(id, row, kind) {
    const sides = {}, looks = [];
    for (const s of ['front', 'back']) {
      const old = row[s + 'Photo']; if (!old) continue;
      const photo = await unpack(old.photo), guess = WP.guessDots(WP.pointsOf(photo), kind, null), small = !old.moved && guess.like && (guess.length !== old.dots.length || room(old.dots) < room(guess) * 0.62);
      looks.push(guess); sides[s] = { photo, dots: small ? guess.map(p => p.slice()) : old.dots, moved: !!old.moved };
    }
    const made = sides.front || sides.back ? WP.makePhoto(kind, sides) : null;
    if (!made) return null;
    await WP.keepPhoto(id, made, sides);
    return { colour: made.colour, looks };
  }
  /* Brings back the finished pictures of these garments; says how many it found. `kinds` tells what kind of clothes each is, and
     `renewed` is called for each that was cut again. */
  WP.fetchPhotos = async function (ids, kinds, renewed) {
    let n = 0;
    for (const id of ids) if (!WP.PHOTOS.has(id)) try {
      const row = await ask((await store('readonly')).get(id));
      if (!row) continue;
      if (row.made !== WP.PHOTO_RULES && kinds && kinds.has(id)) { const again = await renew(id, row, kinds.get(id)); if (again) { n++; renewed(id, again); continue; } }
      WP.PHOTOS.set(id, { colour: row.colour, trim: row.trim || null, size: row.size || null, at: row.at || null, tile: await unpack(row.tile), front: row.front ? await unpack(row.front) : null, back: row.back ? await unpack(row.back) : null }); n++;
    } catch (e) { /* then the garment is shown in its plain colour */ }
    return n;
  };
  /* The photos as they were, with their dots, to change them. */
  WP.photoSides = async function (id) {
    const out = {};
    try { const row = await ask((await store('readonly')).get(id)); for (const s of ['front', 'back']) if (row && row[s + 'Photo']) out[s] = { dots: row[s + 'Photo'].dots, moved: !!row[s + 'Photo'].moved, photo: await unpack(row[s + 'Photo'].photo) }; } catch (e) { /* none */ }
    return out;
  };
  /* Throws away the photos that no garment and no saved look uses any more. */
  WP.tidyPhotos = async function (used) {
    try { const s = await store('readwrite'); (await ask(s.getAllKeys())).forEach(k => { if (!used.has(k)) s.delete(k); }); } catch (e) { /* nothing kept */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
