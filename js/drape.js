/* Lets cut clothes fall. js/tailor.js cuts a garment in the size on its chart, standing clear of the body; here
   that cloth gets weight. It slides down until the body, the collar or the waistband holds it, and because cloth
   cannot shrink, what is spare has to lie in folds. Every length comes from the cut, so from the chart.
   Plain numbers in, plain numbers out: no browser and no three.js needed. Units: cm. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp } = WP.util;

  const ease01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* Points sorted into small cubes, to find the nearest one quickly. */
  function sorted(pos, C) {
    const n = pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n * 3; i++) { const k = i % 3, v = pos[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const X = Math.floor((hi[0] - lo[0]) / C) + 1, Y = Math.floor((hi[1] - lo[1]) / C) + 1, Z = Math.floor((hi[2] - lo[2]) / C) + 1;
    const start = new Uint32Array(X * Y * Z + 1), at = new Uint32Array(n), list = new Uint32Array(n);
    for (let i = 0; i < n; i++) { at[i] = (Math.floor((pos[i * 3] - lo[0]) / C) * Y + Math.floor((pos[i * 3 + 1] - lo[1]) / C)) * Z + Math.floor((pos[i * 3 + 2] - lo[2]) / C); start[at[i] + 1]++; }
    for (let i = 0; i < X * Y * Z; i++) start[i + 1] += start[i];
    const next = start.slice(); for (let i = 0; i < n; i++) list[next[at[i]]++] = i;
    /* the nearest point to a place, or -1 when there is none within reach; `fits` may turn points down */
    return (x, y, z, fits) => {
      const a = Math.floor((x - lo[0]) / C), b = Math.floor((y - lo[1]) / C), c = Math.floor((z - lo[2]) / C);
      let best = -1, far = 1e9;
      for (let i = Math.max(0, a - 1); i <= Math.min(X - 1, a + 1); i++) for (let j = Math.max(0, b - 1); j <= Math.min(Y - 1, b + 1); j++) {
        const row = (i * Y + j) * Z, from = start[row + Math.max(0, Math.min(Z, c - 1))], to = start[row + Math.max(0, Math.min(Z, c + 2))];
        for (let q = from; q < to; q++) {
          const p = list[q], k = p * 3, dx = pos[k] - x, dy = pos[k + 1] - y, dz = pos[k + 2] - z, d = dx * dx + dy * dy + dz * dz;
          if (d < far && (!fits || fits(p))) { far = d; best = p; }
        }
      }
      return best;
    };
  }
  function normals(pos, idx, out) {
    out.fill(0);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
    }
    for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
    return out;
  }

  /* How cloth behaves, found by trying and looking: how often it is moved, how hard the stiffest cloth resists folding
     and how fast that goes with softness, its weight, how uneven it starts, how soft cloth clings, how much swing it
     keeps, how often small knots are evened out, and how much longer the way along the threads is than the cloth. */
  const RULES = { steps: 120, bend: 0.3, soften: 5.2, pull: 0.014, stir: 0.1, press: 0.004, keep: 0.97, calm: 4, rope: 0.97 };

  /* The cloth falls. `base` is { pos, idx, hold, stiff, along }: hold is 1 where something keeps the cloth in its
     place, stiff is how much stiffer than the rest a part is, length makes threads longer than they were cut, side and
     floor keep trouser legs apart and on top of the shoe, as [height, middle, slope], axis is the middle of a hanging part, which starts at hangs. `solid` is
     { pos, nor, gap }: the points the cloth may not go behind. Returns where each point comes to rest. */
  WP.fall = function (base, stuff, solid, opts) {
    const T = RULES;
    const o = Object.assign({ steps: T.steps }, opts), n = base.pos.length / 3, P = new Float32Array(base.pos), Q = new Float32Array(base.pos), free = new Float32Array(n);
    const home = [], first = base.pos; for (let i = 0; i < n; i++) { free[i] = base.hold[i] >= 1 ? 0 : 1; if (free[i] && base.hold[i] > 0.01) home.push(i); }
    /* worn cloth is a little longer here and a little shorter there, which the chart's width does not show */
    const uneven = stuff.crease || 0, patch = (a, b) => {
      if (!uneven) return 1;
      const x = (P[a * 3] + P[b * 3]) / 2, y = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2, up = Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) / (dist(a, b) || 1);
      /* across, in long strips, so that it falls in upright folds; along, in wide bands */
      const across = Math.sin(x * 0.46 + y * 0.09 + 2 + Math.sin(y * 0.11)) + Math.sin(z * 0.5 - y * 0.07 + 0.6 * Math.sin(x * 0.2)) + Math.sin(x * 0.8 - y * 0.16 + z * 0.35 + 4), along = Math.sin(y * 0.36 + x * 0.12 + 1) + Math.sin(y * 0.58 - z * 0.17 + 2.2);
      return 1 + uneven * 0.8 * lerp(across, along, up); };
    /* threads, and pairs across each thread that keep the cloth from folding too sharply */
    const key = (a, b) => a < b ? a * n + b : b * n + a, seen = new Map(), ea = [], eb = [], el = [], ba = [], bb = [], bl = [], bk = [];
    const dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    const bend = T.bend * Math.exp(-T.soften * clamp(stuff.soft, 0, 1)) * (1 + Math.max(0, stuff.thick - 0.12) * 4);
    for (let t = 0; t < base.idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = base.idx[t + e], b = base.idx[t + (e + 1) % 3], c = base.idx[t + (e + 2) % 3], k = key(a, b), had = seen.get(k);
      if (had === undefined) { seen.set(k, c); ea.push(a); eb.push(b); el.push((base.length ? base.length(a, b, dist(a, b)) : dist(a, b)) * patch(a, b)); }
      else if (had >= 0) { ba.push(had); bb.push(c); const l = dist(had, c); bl.push(l); bk.push(Math.min(0.9, bend * Math.max(base.stiff[a], base.stiff[b]) * clamp(6.5 / (l * l), 0.7, 5))); seen.set(k, -1); }   /* fine threads bend no easier than coarse ones */
    }
    /* from the top down, so that the weight of the whole length is carried in one pass */
    const order = ea.map((_, i) => i).sort((i, j) => Math.max(P[ea[j] * 3 + 1], P[eb[j] * 3 + 1]) - Math.max(P[ea[i] * 3 + 1], P[eb[i] * 3 + 1]));
    { const a = order.map(i => ea[i]), b = order.map(i => eb[i]), l = order.map(i => el[i]); order.forEach((_, i) => { ea[i] = a[i]; eb[i] = b[i]; el[i] = l[i]; }); }
    const A = Uint32Array.from(ea, v => v * 3), B = Uint32Array.from(eb, v => v * 3), L = Float32Array.from(el), BA = Uint32Array.from(ba, v => v * 3), BB = Uint32Array.from(bb, v => v * 3), BL = Float32Array.from(bl), BK = Float32Array.from(bk);
    /* Threads that go round a hanging part keep their order, seen from its middle: a fold never runs through the next one. */
    const ra = [], rb = [], rx = [], rz = [], rs = [];
    if (base.axis) for (let e = 0; e < ea.length; e++) {
      const a = ea[e], b = eb[e], c = Math.abs(P[a * 3 + 1] - P[b * 3 + 1]) < 0.05 && base.axis(a, b); if (!c) continue;
      const turn = (P[a * 3] - c[0]) * (P[b * 3 + 2] - c[1]) - (P[a * 3 + 2] - c[1]) * (P[b * 3] - c[0]);
      if (turn) { ra.push(turn > 0 ? a : b); rb.push(turn > 0 ? b : a); rx.push(c[0]); rz.push(c[1]); rs.push(Math.min(0.12 * el[e], Math.abs(turn) / 3 / Math.hypot(P[a * 3] - c[0], P[a * 3 + 2] - c[1]))); }
    }
    /* And what was higher stays higher where a leg gathers on the shoe: the spare length lies in folds, it does not roll up. */
    const ua = [], ub = [], us = [];
    if (base.floor) for (let e = 0; e < ea.length; e++) { const a = ea[e], b = eb[e], d = P[a * 3 + 1] - P[b * 3 + 1]; if (Math.abs(d) > 0.8 && Math.min(P[a * 3 + 1], P[b * 3 + 1]) < base.gathers) { ua.push(d > 0 ? a : b); ub.push(d > 0 ? b : a); us.push(Math.abs(d) * 0.45); } }
    const inOrder = () => {
      for (let e = 0; e < ua.length; e++) { const a = ua[e] * 3 + 1, b = ub[e] * 3 + 1, v = us[e] - (P[a] - P[b]); if (v > 0) { P[a] += v * 0.5 * free[ua[e]]; P[b] -= v * 0.5 * free[ub[e]]; } }
      for (let e = 0; e < ra.length; e++) {
        const a = ra[e] * 3, b = rb[e] * 3, ax = P[a] - rx[e], az = P[a + 2] - rz[e], bx = P[b] - rx[e], bz = P[b + 2] - rz[e], mx = ax + bx, mz = az + bz, r = Math.sqrt(mx * mx + mz * mz); if (r < 2) continue;
        const ux = -mz / r, uz = mx / r, apart = (bx - ax) * ux + (bz - az) * uz; if (apart >= rs[e]) continue;
        const v = rs[e] - apart, u = free[ra[e]] * v * 0.5, w = free[rb[e]] * v * 0.5; P[a] -= ux * u; P[a + 2] -= uz * u; P[b] += ux * w; P[b + 2] += uz * w;
      }
    };
    const share = (a, b) => free[a] + free[b] ? free[a] / (free[a] + free[b]) : 0;
    const wa = Float32Array.from(ea, (a, i) => share(a, eb[i])), wb = Float32Array.from(eb, (b, i) => share(b, ea[i]));
    /* Cloth does not stretch under its own weight: no point can be further from where the cloth is held than the
       cloth between them is long. So a hem never hangs lower than the chart allows. */
    const rope = new Float32Array(n).fill(1e9), tied = new Int32Array(n).fill(-1);
    {
      const from = new Uint32Array(n + 1), to = new Uint32Array(ea.length * 2), far = new Float32Array(ea.length * 2);
      for (let e = 0; e < ea.length; e++) { from[ea[e] + 1]++; from[eb[e] + 1]++; }
      for (let i = 0; i < n; i++) from[i + 1] += from[i];
      const next = from.slice(); for (let e = 0; e < ea.length; e++) { to[next[ea[e]]] = eb[e]; far[next[ea[e]]++] = el[e]; to[next[eb[e]]] = ea[e]; far[next[eb[e]]++] = el[e]; }
      const shelf = []; for (let i = 0; i < n; i++) if (base.hold[i] >= 1) { rope[i] = 0; tied[i] = i; (shelf[0] = shelf[0] || []).push(i); }
      for (let d = 0; d < shelf.length; d++) for (let q = 0; shelf[d] && q < shelf[d].length; q++) {
        const a = shelf[d][q]; if (Math.floor(rope[a] * 4) < d) continue;
        for (let k = from[a]; k < from[a + 1]; k++) { const b = to[k], l = rope[a] + far[k]; if (l < rope[b] - 1e-4) { rope[b] = l; tied[b] = tied[a]; const at = Math.floor(l * 4); (shelf[at] = shelf[at] || []).push(b); } }
      }
      /* the way along the threads is a little longer than the cloth itself */
      for (let i = 0; i < n; i++) if (tied[i] >= 0 && free[i]) rope[i] = Math.max(dist(i, tied[i]), rope[i] * T.rope);
      /* A chart measures a length along the cloth, but the cut counts straight down. The way over a chest or a belly is
         longer, so about half of that, which is what comes down, is taken off the part that hangs below. */
      if (base.hangs) {
        let low = 1e9; for (let i = 1; i < n * 3; i += 3) low = Math.min(low, P[i]);
        const more = []; for (let i = 0; i < n; i++) if (P[i * 3 + 1] < low + 0.1 && tied[i] >= 0) more.push(rope[i] - Math.abs(P[i * 3 + 1] - P[tied[i] * 3 + 1]));
        const off = more.length ? clamp(more.sort((x, y) => x - y)[more.length >> 1] * 0.55, 0, 5) / (base.hangs - low) : 0;
        for (let e = 0; e < L.length; e++) { const a = A[e] + 1, b = B[e] + 1, along = Math.abs(P[a] - P[b]); if (P[a] < base.hangs && P[b] < base.hangs && along) L[e] = Math.sqrt(Math.max(0, L[e] * L[e] - along * along * (1 - (1 - off) * (1 - off)))); }
        for (let i = 0; i < n; i++) if (tied[i] >= 0 && P[i * 3 + 1] < base.hangs) rope[i] -= off * (base.hangs - P[i * 3 + 1]);
      }
    }
    const ropes = () => {
      for (let i = 0; i < n; i++) {
        if (!free[i] || tied[i] < 0) continue;
        const k = i * 3, h = tied[i] * 3, x = P[k] - P[h], y = P[k + 1] - P[h + 1], z = P[k + 2] - P[h + 2], l = x * x + y * y + z * z;
        if (l > rope[i] * rope[i]) { const v = rope[i] / Math.sqrt(l); P[k] = P[h] + x * v; P[k + 1] = P[h + 1] + y * v; P[k + 2] = P[h + 2] + z * v; }
      }
    };
    const find = solid ? sorted(solid.pos, 3) : null, near = new Int32Array(n).fill(-1), S = solid && solid.pos, M = solid && solid.nor, gaps = solid && solid.gap, span = solid && solid.span;
    const look = () => { for (let i = 0; i < n; i++) if (free[i]) near[i] = find(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); };
    const keepOut = slip => {
      if (base.floor) for (let k = 1; k < n * 3; k += 3) { const at = Math.max(0.4, base.floor[0] + (P[k + 1] - base.floor[1]) * base.floor[2]); if (P[k] < at) { P[k] = at; Q[k - 1] = P[k - 1]; Q[k + 1] = P[k + 1]; } }   /* what lies on the shoe does not slide */
      /* a skirt is stretched from leg to leg: it falls a little way in between them, not all the way */
      if (span) for (let i = 0; i < n; i++) { const k = i * 3, y = P[k + 1] - span.y; if (y < 0 || y >= span.front.length - 1 || Math.abs(P[k]) > span.wide || !free[i]) continue;
        const j = y | 0, t = y - j, front = first[k + 2] > span.mid, z = front ? lerp(span.front[j], span.front[j + 1], t) - span.deep : lerp(span.back[j], span.back[j + 1], t) + span.deep; if (front ? P[k + 2] < z : P[k + 2] > z) P[k + 2] += (z - P[k + 2]) * 0.5; }
      for (let i = 0; i < n; i++) {
        const c = near[i]; if (c < 0) continue;
        const k = i * 3, s = c * 3, nx = M[s], ny = M[s + 1], nz = M[s + 2], x = P[k] - S[s], y = P[k + 1] - S[s + 1], z = P[k + 2] - S[s + 2], in_ = Math.min(0.6, gaps[c] - (x * nx + y * ny + z * nz));
        if (in_ <= 0) continue;
        P[k] += nx * in_; P[k + 1] += ny * in_; P[k + 2] += nz * in_;
        /* cloth does not slide freely over what holds it */
        const dx = P[k] - Q[k], dy = P[k + 1] - Q[k + 1], dz = P[k + 2] - Q[k + 2], up = dx * nx + dy * ny + dz * nz, tx = dx - up * nx, ty = dy - up * ny, tz = dz - up * nz, l = Math.sqrt(tx * tx + ty * ty + tz * tz), hold = l > 1e-9 ? Math.min(1, slip * in_ / l) : 0;
        P[k] -= tx * hold; P[k + 1] -= ty * hold; P[k + 2] -= tz * hold;
        Q[k] += up * nx; Q[k + 1] += up * ny; Q[k + 2] += up * nz;
      }
      if (base.side) for (let i = 0; i < n; i++) if (base.side[i] && free[i] && P[i * 3] * base.side[i] < 0.12) P[i * 3] = 0.12 * base.side[i];
    };
    const threads = give => {
      for (let e = 0; e < A.length; e++) {
        const a = A[e], b = B[e], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, off = (l - L[e]) / l * (l > L[e] ? 1 : give), u = off * wa[e], v = off * wb[e];
        P[a] += x * u; P[a + 1] += y * u; P[a + 2] += z * u; P[b] -= x * v; P[b + 1] -= y * v; P[b + 2] -= z * v;
      }
    };
    const folds = () => {
      for (let e = 0; e < BA.length; e++) {
        const a = BA[e], b = BB[e], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        const off = (l - BL[e]) / l * BK[e] * 0.5, u = free[a / 3] * off, v = free[b / 3] * off;
        P[a] += x * u; P[a + 1] += y * u; P[a + 2] += z * u; P[b] -= x * v; P[b + 1] -= y * v; P[b + 2] -= z * v;
      }
    };
    /* nothing in life hangs perfectly even: a small unevenness decides where the folds start */
    { const nn = normals(base.pos, base.idx, new Float32Array(n * 3)); for (let i = 0; i < n; i++) if (free[i]) { const k = i * 3, x = P[k], y = P[k + 1], z = P[k + 2], v = T.stir * (Math.sin(x * 0.71 + y * 0.13 + 1.3) + Math.sin(z * 0.83 - y * 0.21 + 0.4) + Math.sin(x * 0.37 - z * 0.49 + y * 0.33)); P[k] += nn[k] * v; P[k + 1] += nn[k + 1] * v; P[k + 2] += nn[k + 2] * v; } }
    Q.set(P);
    const heavy = T.pull * lerp(0.8, 1.25, clamp(stuff.thick / 0.3, 0, 1)), cling = T.press * clamp((stuff.soft - 0.3) / 0.7, 0, 1), slip = stuff.slip === undefined ? 0.45 : stuff.slip;
    for (let step = 0; step < o.steps; step++) {
      const late = step / o.steps, keep = late < 0.6 ? T.keep : 0.9, pull = heavy * (late < 0.5 ? 1 : lerp(1, 0.15, (late - 0.5) * 2));   /* light at the end, so the threads are no longer stretched */
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        if (!free[i]) continue;
        const x = P[k], y = P[k + 1], z = P[k + 2];
        P[k] += (x - Q[k]) * keep; P[k + 1] += (y - Q[k + 1]) * keep - pull; P[k + 2] += (z - Q[k + 2]) * keep;
        Q[k] = x; Q[k + 1] = y; Q[k + 2] = z;
      }
      if (cling && late < 0.8) for (let i = 0; i < n; i++) { const c = near[i]; if (c < 0 || !free[i]) continue; const k = i * 3, s = c * 3, d = (P[k] - S[s]) * M[s] + (P[k + 1] - S[s + 1]) * M[s + 1] + (P[k + 2] - S[s + 2]) * M[s + 2]; if (d > gaps[c] && d < 6) { const v = cling; P[k] -= M[s] * v; P[k + 1] -= M[s + 1] * v; P[k + 2] -= M[s + 2] * v; } }
      /* near the collar it may move a little, and less the closer it is */
      for (const i of home) { const k = i * 3, v = base.hold[i] * 0.5; P[k] += (first[k] - P[k]) * v; P[k + 1] += (first[k + 1] - P[k + 1]) * v; P[k + 2] += (first[k + 2] - P[k + 2]) * v; }
      threads(0.8); folds(); ropes(); threads(0.8); inOrder();
      if (find) { if (step % 6 === 0) look(); keepOut(slip); }
    }
    /* last, the lengths are put right without any weight on them */
    /* and small knots go, as they do in real cloth: every point a little towards its neighbours, and back again by as much, which leaves the folds */
    const near2 = new Float32Array(n), to = new Float32Array(n * 3), even = by => {
      near2.fill(0); to.fill(0);
      for (let e = 0; e < A.length; e++) { const a = A[e], b = B[e]; for (let k = 0; k < 3; k++) { to[a + k] += P[b + k]; to[b + k] += P[a + k]; } near2[a / 3]++; near2[b / 3]++; }
      for (let i = 0; i < n; i++) { const v = by * free[i] * (1 - base.hold[i]); if (near2[i] > 2 && v) for (let k = i * 3; k < i * 3 + 3; k++) P[k] += (to[k] / near2[i] - P[k]) * v; }
    };
    for (let i = 0; i < T.calm; i++) { even(0.5); even(-0.53); }
    for (let i = 0; i < 12; i++) { threads(1); ropes(); inOrder(); if (find) { if (i % 4 === 0) look(); Q.set(P); keepOut(0); } }
    return P;
  };

  /* ---------- From the cloth that fell to the pieces that are drawn ---------- */
  /* Ties every drawn point to the piece of cloth it lies on, so that seams, buttons and collars go where it goes. */
  function tie(part, base, find, around) {
    const n = part.pos.length / 3, tri = new Uint32Array(n), w = new Float32Array(n * 3), p = part.pos, B = base.pos;
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], near = find(x, y, z); let far = 1e9;
      if (near < 0) { tri[i] = 0xffffffff; continue; }
      const look = at => { for (let q = around.start[at]; q < around.start[at + 1]; q++) {
        const t = around.list[q], a = base.idx[t] * 3, b = base.idx[t + 1] * 3, c = base.idx[t + 2] * 3;
        const ux = B[b] - B[a], uy = B[b + 1] - B[a + 1], uz = B[b + 2] - B[a + 2], vx = B[c] - B[a], vy = B[c + 1] - B[a + 1], vz = B[c + 2] - B[a + 2], rx = x - B[a], ry = y - B[a + 1], rz = z - B[a + 2];
        const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, ru = rx * ux + ry * uy + rz * uz, rv = rx * vx + ry * vy + rz * vz, D = uu * vv - uv * uv || 1e-9;
        let s = clamp((vv * ru - uv * rv) / D, 0, 1), t_ = clamp((uu * rv - uv * ru) / D, 0, 1); if (s + t_ > 1) { const k = s + t_; s /= k; t_ /= k; }
        const dx = rx - ux * s - vx * t_, dy = ry - uy * s - vy * t_, dz = rz - uz * s - vz * t_, d = dx * dx + dy * dy + dz * dz;
        if (d < far) { far = d; tri[i] = t; w[i * 3] = 1 - s - t_; w[i * 3 + 1] = s; w[i * 3 + 2] = t_; }
      } };
      look(near);
      /* beside a long narrow triangle the nearest point may belong to another one */
      if (far > 0.0025) { const from = around.start[near], end = around.start[near + 1]; for (let q = from; q < end; q++) for (let k = 0; k < 3; k++) { const v = base.idx[around.list[q] + k]; if (v !== near) look(v); } }
    }
    return { tri, w };
  }
  /* Turns a direction along with a triangle: how it stood before, and how it stands now. */
  function turned(out, X, from, to, a, b, c, na, nb) {
    const axes = (p, n, f) => {
      let ux = p[b] - p[a] + (p[c] - p[a]) * 0.5, uy = p[b + 1] - p[a + 1] + (p[c + 1] - p[a + 1]) * 0.5, uz = p[b + 2] - p[a + 2] + (p[c + 2] - p[a + 2]) * 0.5;
      const k = ux * n[0] + uy * n[1] + uz * n[2]; ux -= k * n[0]; uy -= k * n[1]; uz -= k * n[2];
      const l = Math.hypot(ux, uy, uz) || 1; f[0] = ux / l; f[1] = uy / l; f[2] = uz / l;
      f[3] = n[1] * f[2] - n[2] * f[1]; f[4] = n[2] * f[0] - n[0] * f[2]; f[5] = n[0] * f[1] - n[1] * f[0];
      return f;
    };
    const f = axes(from, na, turned.f), g = axes(to, nb, turned.g);
    const u = X[0] * f[0] + X[1] * f[1] + X[2] * f[2], v = X[0] * f[3] + X[1] * f[4] + X[2] * f[5], n = X[0] * na[0] + X[1] * na[1] + X[2] * na[2];
    out[0] = u * g[0] + v * g[3] + n * nb[0]; out[1] = u * g[1] + v * g[4] + n * nb[1]; out[2] = u * g[2] + v * g[5] + n * nb[2];
    return out;
  }
  turned.f = new Float64Array(6); turned.g = new Float64Array(6);

  /* The drawn pieces of a garment after its cloth has fallen. */
  WP.carry = function (parts, base, fell) {
    const n = base.pos.length / 3, from = normals(base.pos, base.idx, new Float32Array(n * 3)), to = normals(fell, base.idx, new Float32Array(n * 3)), find = sorted(base.pos, 3);
    const start = new Uint32Array(n + 1), list = new Uint32Array(base.idx.length);
    for (const i of base.idx) start[i + 1]++;
    for (let i = 0; i < n; i++) start[i + 1] += start[i];
    const next = start.slice(); for (let t = 0; t < base.idx.length; t++) list[next[base.idx[t]]++] = t - t % 3;
    /* where the cloth is hollow less light gets in */
    const dark = new Float32Array(n), mid = new Float32Array(n * 3), many = new Float32Array(n);
    for (let t = 0; t < base.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = base.idx[t + e], b = base.idx[t + (e + 1) % 3]; for (let k = 0; k < 3; k++) { mid[a * 3 + k] += fell[b * 3 + k] - fell[a * 3 + k]; mid[b * 3 + k] += fell[a * 3 + k] - fell[b * 3 + k]; } many[a]++; many[b]++; }
    for (let i = 0; i < n; i++) { const k = i * 3, m = many[i] || 1; dark[i] = (mid[k] * to[k] + mid[k + 1] * to[k + 1] + mid[k + 2] * to[k + 2]) / m; }
    for (let pass = 0; pass < 5; pass++) { const sum = new Float32Array(n), c = new Float32Array(n); for (let t = 0; t < base.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = base.idx[t + e], b = base.idx[t + (e + 1) % 3]; sum[a] += dark[b]; sum[b] += dark[a]; c[a]++; c[b]++; } for (let i = 0; i < n; i++) dark[i] = dark[i] * 0.5 + (c[i] ? sum[i] / c[i] : 0) * 0.5; }
    const X = [0, 0, 0], out = [0, 0, 0], na = [0, 0, 0], nb = [0, 0, 0];
    return parts.map(part => {
      const ties = tie(part, base, find, { start, list }), m = part.pos.length / 3, pos = new Float32Array(part.pos), nor = new Float32Array(part.nor), shade = part.shade ? new Float32Array(part.shade) : null;
      for (let i = 0; i < m; i++) {
        const t = ties.tri[i]; if (t === 0xffffffff) continue;
        const a = base.idx[t] * 3, b = base.idx[t + 1] * 3, c = base.idx[t + 2] * 3, wa = ties.w[i * 3], wb = ties.w[i * 3 + 1], wc = ties.w[i * 3 + 2];
        let la = 0, lb = 0;
        for (let k = 0; k < 3; k++) { na[k] = from[a + k] * wa + from[b + k] * wb + from[c + k] * wc; nb[k] = to[a + k] * wa + to[b + k] * wb + to[c + k] * wc; la += na[k] * na[k]; lb += nb[k] * nb[k]; }
        la = Math.sqrt(la) || 1; lb = Math.sqrt(lb) || 1; for (let k = 0; k < 3; k++) { na[k] /= la; nb[k] /= lb; }
        for (let k = 0; k < 3; k++) X[k] = part.pos[i * 3 + k] - (base.pos[a + k] * wa + base.pos[b + k] * wb + base.pos[c + k] * wc);
        turned(out, X, base.pos, fell, a, b, c, na, nb);
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = fell[a + k] * wa + fell[b + k] * wb + fell[c + k] * wc + out[k];
        for (let k = 0; k < 3; k++) X[k] = part.nor[i * 3 + k];
        turned(out, X, base.pos, fell, a, b, c, na, nb);
        const l = Math.hypot(out[0], out[1], out[2]) || 1, same = ease01(0.75, 0.9, X[0] * na[0] + X[1] * na[1] + X[2] * na[2]);   /* plain cloth takes the light as one sheet; edges, seams and buttons keep their own shape */
        for (let k = 0; k < 3; k++) nor[i * 3 + k] = lerp(out[k] / l, nb[k], same);
        if (shade) shade[i] *= 1 - clamp((dark[a / 3] * wa + dark[b / 3] * wb + dark[c / 3] * wc) * 2.2, -0.06, 0.34);
      }
      return Object.assign({}, part, { pos, nor }, shade ? { shade } : null);
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
