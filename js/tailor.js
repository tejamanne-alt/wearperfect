/* Clothes for the real figures, cut from the figure's own surface so that shoulders, sleeves and seat
   are one smooth piece. Low down, where cloth hangs free of the body, it is a plain ring of fabric.
   Every edge is a clean cut, and collars, cuffs, bands and buttons are added on top. Units: cm.
   How large a garment is comes from its size chart alone; this file only decides how that looks. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp, TAU } = WP.util;
  const ease01 = (a, b, v) => { const t = clamp((v - a) / (b - a || 1), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- Pieces of cloth ----------
     One list of numbers per point: place, normal, texture place, shade, how far down the arm it is,
     and whether it belongs to an arm. */
  const N = 11, NX = 3, U = 6, SHADE = 8, ARM_T = 9, ARM = 10;
  const piece = () => ({ v: [], idx: [], cut: [] });
  const count = m => m.v.length / N;

  /* Cuts a piece along the line where `value` is nought. Returns the part above nought, and the part below. */
  function split(m, value, both) {
    const n = count(m), at = new Float32Array(n);
    for (let i = 0; i < n; i++) at[i] = value(m.v[i * N], m.v[i * N + 1], m.v[i * N + 2], i * N);
    const side = up => {
      const out = piece(), own = new Int32Array(n).fill(-1), mids = new Map();
      const keep = i => {
        if (own[i] < 0) { own[i] = count(out); for (let k = 0; k < N; k++) out.v.push(m.v[i * N + k]); }
        return own[i];
      };
      const mid = (a, b) => {
        const key = a < b ? a * n + b : b * n + a;
        if (!mids.has(key)) {
          const t = at[a] / (at[a] - at[b]);
          mids.set(key, count(out));
          for (let k = 0; k < N; k++) out.v.push(m.v[a * N + k] + (m.v[b * N + k] - m.v[a * N + k]) * t);
        }
        return mids.get(key);
      };
      const inside = i => (at[i] > 0) === up;
      for (let t = 0; t < m.idx.length; t += 3) {
        let a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
        const ins = inside(a) + inside(b) + inside(c);
        if (!ins) continue;
        if (ins === 3) { out.idx.push(keep(a), keep(b), keep(c)); continue; }
        /* turn the triangle until the odd one out comes first */
        while (inside(a) === inside(b) || inside(a) === inside(c)) [a, b, c] = [b, c, a];
        const p = mid(a, b), q = mid(a, c);
        if (ins === 1) { out.idx.push(keep(a), p, q); out.cut.push([p, q]); }
        else { out.idx.push(p, keep(b), keep(c), p, keep(c), q); out.cut.push([q, p]); }
      }
      return out;
    };
    return both ? [side(true), side(false)] : side(true);
  }
  /* Quarters the triangles that `near` picks out, so that a curve cut through them comes out round. */
  function refine(m, near) {
    const out = piece(), mids = new Map(), n = count(m), pick = new Uint8Array(n);
    out.v = m.v; out.cut = m.cut;
    for (let i = 0; i < n; i++) pick[i] = near(m.v[i * N], m.v[i * N + 1], m.v[i * N + 2], i * N) ? 1 : 0;
    const mid = (a, b) => {
      const key = a < b ? a * n + b : b * n + a;
      if (!mids.has(key)) { mids.set(key, count(out)); for (let k = 0; k < N; k++) out.v.push((out.v[a * N + k] + out.v[b * N + k]) / 2); }
      return mids.get(key);
    };
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
      if (!pick[a] && !pick[b] && !pick[c]) { out.idx.push(a, b, c); continue; }
      const p = mid(a, b), q = mid(b, c), r = mid(c, a);
      out.idx.push(a, p, r, p, b, q, r, q, c, p, q, r);
    }
    return out;
  }
  function join(list) {
    const out = piece();
    list.forEach(m => { const from = count(out); for (const x of m.v) out.v.push(x); for (const i of m.idx) out.idx.push(i + from); for (const [a, b] of m.cut) out.cut.push([a + from, b + from]); });
    return out;
  }
  /* The same cut on the left and the right half, so that a line close to the middle of a wide triangle comes out straight. */
  function splitHalves(m, value) {
    const sides = split(m, x => x, true).map(h => split(h, value(h), true));
    return [join([sides[0][0], sides[1][0]]), join([sides[0][1], sides[1][1]])];
  }
  function setNormals(v, idx) {
    for (let i = 0; i < v.length; i += N) v[i + NX] = v[i + NX + 1] = v[i + NX + 2] = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * N, b = idx[t + 1] * N, c = idx[t + 2] * N;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (const i of [a, b, c]) { v[i + NX] += nx; v[i + NX + 1] += ny; v[i + NX + 2] += nz; }
    }
    for (let i = 0; i < v.length; i += N) {
      const l = Math.hypot(v[i + NX], v[i + NX + 1], v[i + NX + 2]) || 1;
      v[i + NX] /= l; v[i + NX + 1] /= l; v[i + NX + 2] /= l;
    }
  }
  /* Trims a ragged cut: loose scraps go, and the line is evened out along its length. */
  function smoothCut(m, passes) {
    const n = count(m), root = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, size = new Map();
    for (let i = 0; i < m.idx.length; i += 3) { const a = find(m.idx[i]); root[find(m.idx[i + 1])] = a; root[find(m.idx[i + 2])] = a; }
    for (let i = 0; i < m.idx.length; i += 3) { const r = find(m.idx[i]); size.set(r, (size.get(r) || 0) + 1); }
    const most = Math.max(...size.values()), kept = i => size.get(find(i)) > most * 0.05;
    m.idx = m.idx.filter((v, i) => kept(m.idx[i - i % 3])); m.cut = m.cut.filter(([a]) => kept(a));
    const beside = new Map(); m.cut.forEach(([a, b]) => { [[a, b], [b, a]].forEach(([p, q]) => { if (!beside.has(p)) beside.set(p, []); beside.get(p).push(q); }); });
    for (let pass = 0; pass < passes; pass++) {
      const to = [...beside].filter(([, near]) => near.length === 2).map(([i, [a, b]]) => [i, [0, 1, 2].map(k => m.v[i * N + k] * 0.5 + (m.v[a * N + k] + m.v[b * N + k]) * 0.25)]);
      to.forEach(([i, at]) => at.forEach((v, k) => { m.v[i * N + k] = v; }));
    }
    return m;
  }
  const lifted = (m, by) => { for (let i = 0; i < m.v.length; i += N) for (let k = 0; k < 3; k++) m.v[i + k] += m.v[i + NX + k] * by; return m; };
  const shaded = (m, by) => { for (let i = SHADE; i < m.v.length; i += N) m.v[i] *= by; return m; };
  /* A seam: a thin darker line along a cut, on the cloth beside it. */
  function seam(m, wide, by) {
    const out = piece(), v = m.v;
    m.cut.forEach(([a, b]) => {
      const p = a * N, q = b * N, d = [0, 1, 2].map(k => v[q + k] - v[p + k]), l = Math.hypot(...d) || 1, from = count(out);
      [p, q].forEach(i => {
        const n = [v[i + NX], v[i + NX + 1], v[i + NX + 2]], inward = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
        [0, wide].forEach(w => { for (let k = 0; k < N; k++) out.v.push(v[i + k] + (k < 3 ? inward[k] / l * w + n[k] * 0.09 : 0)); out.v[out.v.length - N + SHADE] *= by; });
      });
      out.idx.push(from, from + 2, from + 1, from + 1, from + 2, from + 3);
    });
    return out;
  }
  /* The turned-in edge of a cut, so that cloth looks as thick as it is. */
  function edge(m, deep) {
    const out = piece();
    m.cut.forEach(([a, b]) => {
      const from = count(out);
      [a, b].forEach(i => [0, deep].forEach(d => {
        for (let k = 0; k < N; k++) out.v.push(m.v[i * N + k] - (k < 3 ? m.v[i * N + NX + k] * d : 0));
        out.v[out.v.length - N + SHADE] *= d ? 0.55 : 0.85;
      }));
      out.idx.push(from, from + 2, from + 1, from + 1, from + 2, from + 3);
    });
    return out;
  }
  const points = m => [...new Set([].concat(...m.cut))].map(i => m.v.slice(i * N, i * N + N));
  /* How far each point is from a line of points; used to keep a band the same width all round. */
  const farFrom = line => (x, y, z) => { let best = 1e9; for (const q of line) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };

  /* A surface through rows of points; rows may be open or closed. */
  function sheet(rows, closed, shade) {
    const m = piece(), n = rows[0].length;
    rows.forEach(r => r.forEach(q => m.v.push(q[0], q[1], q[2], 0, 0, 0, 0.5, 0.5, shade === undefined ? 1 : shade, 0, 0)));
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
      m.idx.push(a, c, b, b, c, d);
    }
    setNormals(m.v, m.idx);
    return m;
  }
  /* A small round button lying on the cloth at one point. */
  function button(at, r) {
    const n = [at[NX], at[NX + 1], at[NX + 2]], s = Math.hypot(n[2], n[0]) || 1, a = [n[2] / s, 0, -n[0] / s];
    const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
    const ring = (rad, up) => Array.from({ length: 14 }, (_, i) => { const t = -TAU * i / 14; return [0, 1, 2].map(k => at[k] + n[k] * up + (a[k] * Math.cos(t) + b[k] * Math.sin(t)) * rad); });
    const m = sheet([ring(r, 0), ring(r, 0.22), ring(r * 0.8, 0.27), ring(r * 0.62, 0.17), ring(0.01, 0.17)], true);
    for (let i = 14 * 3; i < 14 * 5; i++) m.v[i * N + SHADE] = 0.86;
    return m;
  }
  const nearest = (m, want) => {
    let best = null, far = 1e9;
    for (let i = 0; i < m.v.length; i += N) { const d = want(m.v[i], m.v[i + 1], m.v[i + 2]); if (d < far) { far = d; best = i; } }
    return best === null ? null : m.v.slice(best, best + N);
  };

  /* ---------- From skin to cloth ---------- */
  /* The cut of the cloth round the body at any height, read from a list of rings. */
  function rounds(list) {
    const rings = list.map(c => c.ring), n = rings[0].rad.length;
    return y => {
      let i = 1; while (i < rings.length - 1 && rings[i].y < y) i++;
      const a = rings[i - 1], b = rings[i], t = clamp((y - a.y) / (b.y - a.y || 1), 0, 1);
      const cx = lerp(a.cx || 0, b.cx || 0, t), cz = lerp(a.cz, b.cz, t);
      return { cx, cz, deep: lerp(list[i - 1].deep || 0, list[i].deep || 0, t), gap: lerp(list[i - 1].gap, list[i].gap, t), most: lerp(list[i - 1].most || 0, list[i].most || 0, t), rad: th => {
        const u = ((th / TAU) % 1 + 1) % 1 * n, j = Math.floor(u) % n, k = u - Math.floor(u), j1 = (j + 1) % n;
        return lerp(a.rad[j] * (1 - k) + a.rad[j1] * k, b.rad[j] * (1 - k) + b.rad[j1] * k, t);
      }, floor: th => {   /* the nearest the cloth may come, also in the hollow of a fold */
        const p = list[i - 1].floor, q = list[i].floor; if (!p || !q) return 0;
        const u = ((th / TAU) % 1 + 1) % 1 * n, j = Math.floor(u) % n, k = u - Math.floor(u), j1 = (j + 1) % n;
        return lerp(p[j] * (1 - k) + p[j1] * k, q[j] * (1 - k) + q[j1] * k, t);
      } };
    };
  }
  const ripple = (th, n) => WP.ripple(th, n);
  /* A hanging tube of cloth from ring to ring, hem first, with its folds. The hollows of the folds are in shade. */
  function hanging(at, hemY, low, folds, wave) {
    const steps = Math.max(8, Math.round((low - hemY) / 1.5)), deepest = at(hemY).deep, turns = deepest > 0.3 ? 128 : 96, rows = [], dark = [];
    for (let i = 0; i <= steps + 2; i++) {
      const yy = lerp(hemY, low, i / steps), o = at(yy), fall = Math.pow(clamp((low - yy) / (low - hemY), 0, 1), 1.6) * wave;
      rows.push(Array.from({ length: turns }, (_, j) => {
        const th = TAU * j / turns, fold = o.deep ? ripple(th, folds) : 0;
        const r = (o.deep ? Math.max(o.rad(th) + o.deep * fold, Math.min(o.rad(th), o.floor(th))) : o.rad(th)) - (i > steps ? 0.12 : 0) + fall * (1 + 0.6 * Math.sin(th * 7 + 0.8) + 0.4 * Math.sin(th * 4 - 1.3));
        dark.push(1 - 0.2 * Math.max(0, -fold) * o.deep / (o.deep + 1.2));
        return [o.cx + Math.cos(th) * r, yy, o.cz + Math.sin(th) * r];
      }));
    }
    const m = tube(rows, 0, steps + 1);
    for (let i = 0; i < count(m); i++) m.v[i * N + SHADE] = dark[i];
    m.rows = rows.slice(0, steps); m.all = rows.slice(0, steps + 1);
    return m;
  }
  /* The open edges of a sheet, each as a list of points in order. */
  function edges(idx) {
    const used = new Set(), next = new Map(), done = new Set(), out = []; let top = 0;
    for (const i of idx) if (i >= top) top = i + 1;
    for (let i = 0; i < idx.length; i++) used.add(idx[i] * top + idx[i % 3 === 2 ? i - 2 : i + 1]);
    for (let i = 0; i < idx.length; i++) { const a = idx[i], b = idx[i % 3 === 2 ? i - 2 : i + 1]; if (!used.has(b * top + a)) next.set(b, a); }
    for (const first of next.keys()) { const loop = []; let a = first; while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a); } if (a === first) out.push(loop); }
    return out;
  }
  /* Closes small holes that were left where pieces were sewn together; necks, arms and hems stay open. */
  function mend(idx, pos) {
    edges(idx).forEach(l => {
      const round = l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]); }, 0);
      if (l.length > 2 && round < 14) for (let i = 1; i < l.length - 1; i++) idx.push(l[0], l[i], l[i + 1]);
    });
  }
  /* Points that nearly touch become one, unless that would turn a triangle over: tiny triangles make falling cloth
     jump. Open edges keep their line. Returns the triangles that are left; `pos` is changed in place. */
  function tidy(pos, idx, small) {
    const T = []; for (let i = 0; i < idx.length; i += 3) T.push([idx[i], idx[i + 1], idx[i + 2]]);
    const at = []; T.forEach((q, t) => q.forEach(i => (at[i] = at[i] || new Set()).add(t)));
    const rim = new Map(); edges(idx).forEach((l, k) => l.forEach(i => rim.set(i, k)));
    const len = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
    const P = (i, moved, to) => moved.includes(i) ? to : [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const normal = (q, moved, to) => { const a = P(q[0], moved, to), b = P(q[1], moved, to), c = P(q[2], moved, to), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
    const beside = a => { const out = new Set(); at[a].forEach(t => T[t].forEach(i => { if (i !== a) out.add(i); })); return out; };
    for (let pass = 0, going = true; going && pass < 6; pass++) {
      going = false;
      const short = []; T.forEach(q => { if (q) for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3], l = len(a, b); if (l < small && (a < b || rim.has(a) && rim.has(b))) short.push([l, a, b]); } });
      short.sort((x, y) => x[0] - y[0]).forEach(([, a, b]) => {
        if (!at[a].size || !at[b].size || a === b) return;
        const shared = [...at[a]].filter(t => at[b].has(t)); if (!shared.length || len(a, b) >= small) return;
        if (rim.has(a) && rim.has(b) && (shared.length > 1 || rim.get(a) !== rim.get(b))) return;
        if (rim.has(b) && !rim.has(a)) { const c = a; a = b; b = c; }
        const near = beside(b), both = [...beside(a)].filter(i => near.has(i)).length; if (both !== shared.length) return;
        const to = rim.has(a) && !rim.has(b) ? P(a, [], 0) : [0, 1, 2].map(k => (pos[a * 3 + k] + pos[b * 3 + k]) / 2), all = [...new Set([...at[a], ...at[b]])], left = all.filter(t => !shared.includes(t));
        const way = [0, 0, 0]; all.forEach(t => normal(T[t], [], 0).forEach((v, k) => { way[k] += v; })); const L = Math.hypot(...way) || 1;
        const bad = (list, moved) => list.filter(t => { const n = normal(T[t], moved, to), l = Math.hypot(...n); return n[0] * way[0] + n[1] * way[1] + n[2] * way[2] < 0.2 * l * L || l < 1e-4; }).length;
        const now = bad(left, [a, b]); if (now && now >= bad(all, [])) return;
        shared.forEach(t => { T[t].forEach(i => at[i].delete(t)); T[t] = null; });
        at[b].forEach(t => { T[t] = T[t].map(i => i === b ? a : i); at[a].add(t); }); at[b] = new Set();
        for (let k = 0; k < 3; k++) pos[a * 3 + k] = to[k];
        going = true;
      });
    }
    /* what still lies folded over is laid flat between its neighbours */
    for (let pass = 0; pass < 8; pass++) {
      const over = new Set(), edge_ = new Map();
      T.forEach((q, t) => { if (q) { const n = normal(q, [], 0); for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3], key = a < b ? a + '_' + b : b + '_' + a, o = edge_.get(key); if (!o) edge_.set(key, n); else if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0.1 * Math.hypot(...n) * Math.hypot(...o)) { q.forEach(i => over.add(i)); over.add(a); } } } });
      if (!over.size) break;
      over.forEach(i => { if (rim.has(i)) return; const near = [...beside(i)]; if (near.length) for (let k = 0; k < 3; k++) pos[i * 3 + k] = near.reduce((v, j) => v + pos[j * 3 + k], 0) / near.length; });
    }
    return [].concat(...T.filter(Boolean));
  }
  /* The whole cloth of a garment as one sheet, before collars and bands are cut from it: js/drape.js lets that fall.
     `tubes` hang from `m`: each is rows of points, the hem first, and the topmost row
     is sewn to the lower edge of `m`, for one leg to the edge on its own side. */
  function oneCloth(m, tubes) {
    const pos = [], arm = [], t = [], known = new Map(), own = new Int32Array(count(m)).fill(-1);
    for (const i of m.idx) {
      if (own[i] >= 0) continue;
      const v = i * N, key = Math.round(m.v[v] * 500) + ',' + Math.round(m.v[v + 1] * 500) + ',' + Math.round(m.v[v + 2] * 500);
      if (!known.has(key)) { known.set(key, arm.length); pos.push(m.v[v], m.v[v + 1], m.v[v + 2]); arm.push(m.v[v + ARM] > 0.5 ? 1 : 0); t.push(m.v[v + ARM_T]); }
      own[i] = known.get(key);
    }
    let idx = []; const tri = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
    for (let i = 0; i < m.idx.length; i += 3) tri(own[m.idx[i]], own[m.idx[i + 1]], own[m.idx[i + 2]]);
    idx = tidy(pos, idx, 0.9);
    const mean = (l, k) => l.reduce((s, i) => s + pos[i * 3 + k], 0) / l.length, rims = tubes.length ? edges(idx).filter(l => l.length > 7 && l.filter(i => arm[i]).length * 2 < l.length) : [];
    tubes.forEach(({ rows, side }) => {
      const n = rows[0].length, from = arm.length, last = from + (rows.length - 1) * n;
      rows.forEach(row => row.forEach(q => { pos.push(q[0], q[1], q[2]); arm.push(0); t.push(0); }));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = from + i * n + j, b = from + i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
      let up = rims.filter(l => !side || mean(l, 0) * side > 0).sort((a, b) => mean(a, 1) - mean(b, 1))[0];
      if (!up) return;
      /* both edges are walked round together, always by the shorter way across */
      const apart = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]), round = l => l.reduce((s, a, i) => { const b = l[(i + 1) % l.length]; return s + pos[a * 3] * pos[b * 3 + 2] - pos[a * 3 + 2] * pos[b * 3]; }, 0);
      const down = Array.from({ length: n }, (_, j) => last + j); if (round(up) * round(down) < 0) up = up.slice().reverse();
      const start = up.reduce((m_, a, i) => apart(a, down[0]) < apart(up[m_], down[0]) ? i : m_, 0), U = i => up[(start + i) % up.length], D = j => down[j % n];
      for (let i = 0, j = 0; i < up.length || j < n;) {
        if (j < n && (i >= up.length || apart(D(j + 1), U(i)) <= apart(D(j), U(i + 1)))) { tri(D(j), U(i), D(j + 1)); j++; } else { tri(D(j), U(i), U(i + 1)); i++; }
      }
    });
    mend(idx, pos);
    /* only the points that are still in use */
    const at = new Int32Array(arm.length).fill(-1), kept = []; idx.forEach(i => { if (at[i] < 0) { at[i] = kept.length; kept.push(i); } });
    return { pos: Float32Array.from({ length: kept.length * 3 }, (_, k) => pos[kept[(k / 3) | 0] * 3 + k % 3]), idx: Uint32Array.from(idx, i => at[i]), arm: kept.map(i => arm[i]), t: kept.map(i => t[i]),
      hold: new Float32Array(kept.length), stiff: new Float32Array(kept.length).fill(1) };
  }
  /* The size of the garment's own thickness at an edge, and how far cloth is smoothed: stiff cloth bridges more. */
  const thickOf = c => 0.42 + c.thick, evened = (c, usual) => Math.round(usual * clamp(1.6 - 1.1 * c.soft, 0.6, 1.5));

  /* Half the angle by which the front stands open at any height: enough that no more cloth is drawn than there is. */
  function opening(at) {
    const known = new Map();
    return yy => {
      const key = Math.round(yy * 4);
      if (!known.has(key)) {
        const o = at(yy); let half = 0;
        if (o.gap > 0.004) {
          const step = 0.03, p = i => { const th = TAU * i / 72, r = o.rad(th); return [Math.cos(th) * r, Math.sin(th) * r]; };
          let round = 0; for (let i = 0; i < 72; i++) { const u = p(i), v = p(i + 1); round += Math.hypot(u[0] - v[0], u[1] - v[1]); }
          for (let arc = 0; half < 1.9 && arc < round - o.most * 1.01; half += step) arc += (o.rad(Math.PI / 2 + half) + o.rad(Math.PI / 2 - half)) * step; half = Math.max(half, o.gap / 2);
        }
        known.set(key, half);
      }
      return known.get(key);
    };
  }
  /* Takes the skin inside `region`, moves each point to where `target` wants the cloth, and lets the cloth
     settle: it bridges hollows but never comes closer to the skin than `clear`. */
  function fromSkin(f, region, target, settle, clear, passes, covered) {
    const d = WP.figure(f.figure), p = f.positions, nn = f.normals, id = new Int32Array(d.part.length).fill(-1), used = [], m = piece();
    const wanted = new Int8Array(d.part.length);
    const ok = i => { const r = d.rep[i]; if (!wanted[r]) wanted[r] = region(p[r * 3], p[r * 3 + 1], p[r * 3 + 2], d.part[r]) ? 1 : -1; return wanted[r] > 0; };
    const own = i => { const r = d.rep[i]; if (id[r] < 0) { id[r] = used.length; used.push(r); } return id[r]; };
    for (let t = 0; t < d.index.length; t += 3) {
      const a = d.index[t], b = d.index[t + 1], c = d.index[t + 2];
      if (ok(a) && ok(b) && ok(c)) m.idx.push(own(a), own(b), own(c));
    }
    const n = used.length, goal = new Float32Array(n * 3), loose = new Float32Array(n), arm = new Float32Array(n), armT = new Float32Array(n);
    used.forEach((r, i) => {
      const q = [p[r * 3], p[r * 3 + 1], p[r * 3 + 2]], nq = [nn[r * 3], nn[r * 3 + 1], nn[r * 3 + 2]];
      const g = target(q, nq, d.part[r]);
      for (let k = 0; k < 3; k++) goal[i * 3 + k] = g.at[k];
      arm[i] = d.part[r] ? 1 : 0; armT[i] = g.t || 0; loose[i] = settle(q[1], d.part[r]);
    });
    const { start, list } = d.near;
    /* who is next to whom, among the points in use; the outer border is held still, or smoothing would pull it in */
    const from = new Uint32Array(n + 1), next = [];
    for (let i = 0; i < n; i++) {
      for (let j = start[used[i]]; j < start[used[i] + 1]; j++) { const o = id[list[j]]; if (o < 0) loose[i] = 0; else next.push(o); }
      from[i + 1] = next.length;
    }
    const to = Uint32Array.from(next);
    /* evens out a list of points or directions, each one moving `w` of the way to the middle of its neighbours */
    const smooth = (a, times, w, after) => {
      let b = new Float32Array(n * 3);
      for (let pass = 0; pass < times; pass++) {
        for (let i = 0, j = 0; i < n; i++) {
          const end = from[i + 1], c = end - j, k = i * 3;
          let x = 0, y = 0, z = 0;
          for (; j < end; j++) { const o = to[j] * 3; x += a[o]; y += a[o + 1]; z += a[o + 2]; }
          const v = c ? w[i] : 0, q = c ? v / c : 0;
          b[k] = a[k] * (1 - v) + x * q; b[k + 1] = a[k + 1] * (1 - v) + y * q; b[k + 2] = a[k + 2] * (1 - v) + z * q;
        }
        if (after) after(b);
        const t = a; a = b; b = t;
      }
      return a;
    };
    /* Cloth does not follow the smallest shapes of the skin, so it is kept off a softened skin. */
    const skin = new Float32Array(n * 3), lean = new Float32Array(n * 3), firm = new Float32Array(n), bare = new Uint8Array(n);
    /* Near an opening the skin is still drawn. There the cloth is that same skin moved straight out, so that
       the two can never cut through each other. */
    if (covered) {
      used.forEach((r, i) => { firm[i] = bare[i] = covered(p[r * 3], p[r * 3 + 1], p[r * 3 + 2], d.part[r]) ? 0 : 1; });
      for (let i = 0; i < n; i++) if (bare[i]) for (let j = from[i]; j < from[i + 1]; j++) firm[to[j]] = 1;
    }
    used.forEach((r, i) => { for (let k = 0; k < 3; k++) { skin[i * 3 + k] = p[r * 3 + k]; lean[i * 3 + k] = nn[r * 3 + k]; } });
    const all = new Float32Array(n).fill(0.7), some = loose.map(v => v * 0.7);
    const soft = smooth(skin.slice(), 14, all), up = smooth(lean, 6, all), aim = smooth(goal.slice(), 14, some);
    for (let k = 0; k < n * 3; k += 3) { const l = Math.sqrt(up[k] * up[k] + up[k + 1] * up[k + 1] + up[k + 2] * up[k + 2]) || 1; up[k] /= l; up[k + 1] /= l; up[k + 2] /= l; }
    const a = smooth(goal, passes, some, b => {
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const ux = up[k], uy = up[k + 1], uz = up[k + 2];
        let x = b[k], y = b[k + 1], z = b[k + 2];
        /* drawn back a little to its proper size, or smoothing would shrink it */
        if (loose[i]) { x += (aim[k] - x) * 0.06; y += (aim[k + 1] - y) * 0.06; z += (aim[k + 2] - z) * 0.06; }
        const push = clear - ((x - soft[k]) * ux + (y - soft[k + 1]) * uy + (z - soft[k + 2]) * uz);
        if (push > 0) { x += ux * push; y += uy * push; z += uz * push; }
        if (firm[i]) {
          const h = Math.max(0.35, (x - skin[k]) * ux + (y - skin[k + 1]) * uy + (z - skin[k + 2]) * uz);
          if (h < 1.6) { const near = 1 - ease01(0.7, 1.6, h); x += (skin[k] + ux * h - x) * near; y += (skin[k + 1] + uy * h - y) * near; z += (skin[k + 2] + uz * h - z) * near; }
        }
        b[k] = x; b[k + 1] = y; b[k + 2] = z;
      }
    });
    /* Where the skin has a fold or a hard step, the cloth is laid flat across it. */
    for (let round = 0; round < 3; round++) {
      let bad = new Uint8Array(n), any = false;
      for (let t = 0; t < m.idx.length; t += 3) {
        const i = m.idx[t], p0 = i * 3, p1 = m.idx[t + 1] * 3, p2 = m.idx[t + 2] * 3;
        const ax = a[p1] - a[p0], ay = a[p1 + 1] - a[p0 + 1], az = a[p1 + 2] - a[p0 + 2], bx = a[p2] - a[p0], by = a[p2 + 1] - a[p0 + 1], bz = a[p2 + 2] - a[p0 + 2];
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
        if (x * up[p0] + y * up[p0 + 1] + z * up[p0 + 2] < 0.45 * Math.sqrt(x * x + y * y + z * z)) { bad[i] = bad[p1 / 3] = bad[p2 / 3] = 1; any = true; }
      }
      if (!any) break;
      for (let pass = 0; pass < 2; pass++) { const was = bad; bad = was.slice(); for (let i = 0; i < n; i++) if (was[i]) for (let j = from[i]; j < from[i + 1]; j++) bad[to[j]] = 1; }
      const spots = []; for (let i = 0; i < n; i++) if (bad[i] && loose[i] > (covered ? 0.15 : 0.5) && !firm[i]) spots.push(i);
      for (let pass = 0; pass < 24; pass++) spots.forEach(i => {
        const c = from[i + 1] - from[i]; let x = 0, y = 0, z = 0;
        for (let j = from[i]; j < from[i + 1]; j++) { const o = to[j] * 3; x += a[o]; y += a[o + 1]; z += a[o + 2]; }
        a[i * 3] = x / c; a[i * 3 + 1] = y / c; a[i * 3 + 2] = z / c;
      });
    }
    for (let i = 0; i < n; i++) m.v.push(a[i * 3], a[i * 3 + 1], a[i * 3 + 2], 0, 0, 0, 0, 0, 1, armT[i], arm[i]);
    setNormals(m.v, m.idx);
    /* light falls softly on cloth: small creases of the skin below do not show */
    let nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nor[i * 3 + k] = m.v[i * N + NX + k];
    nor = smooth(nor, 5, all);
    for (let i = 0; i < n; i++) { const x = nor[i * 3], y = nor[i * 3 + 1], z = nor[i * 3 + 2], l = Math.hypot(x, y, z) || 1; m.v[i * N + NX] = x / l; m.v[i * N + NX + 1] = y / l; m.v[i * N + NX + 2] = z / l; }
    return m;
  }
  /* A tube of cloth from ring to ring. `rowAt(i)` gives one closed ring of points; the first and last rows
     only steady the normals and are then dropped, unless `keepEnds`. */
  function tube(rows, first, last) {
    const all = sheet(rows, true), n = rows[0].length, out = piece();
    for (let i = first * n; i < (last + 1) * n; i++) for (let k = 0; k < N; k++) out.v.push(all.v[i * N + k]);
    all.idx.forEach((_, t) => { if (t % 3) return; const q = [0, 1, 2].map(e => all.idx[t + e] - first * n); if (q.every(i => i >= 0 && i < (last - first + 1) * n)) out.idx.push(...q); });
    for (let j = 0; j < n; j++) out.cut.push([(j + 1) % n, j]);
    return out;
  }

  /* Where a fitted piece meets a hanging one, both take the light of the same plain shape, so the join does not show.
     `spot(angle, height, side)` is a point of that shape and `turn(x, y, z)` the angle of a point on it. */
  function blend(m, share, spot, turn) {
    for (let i = 0; i < m.v.length; i += N) {
      const x = m.v[i], yy = m.v[i + 1], z = m.v[i + 2], w = m.v[i + ARM] > 0.5 ? 0 : share(yy);
      if (w <= 0) continue;
      const side = x < 0 ? -1 : 1, th = turn(x, yy, z), a = spot(th - 0.06, yy, side), b = spot(th + 0.06, yy, side), c = spot(th, yy - 1, side), d = spot(th, yy + 1, side);
      const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => d[k] - c[k]), n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1;
      const mixed = [0, 1, 2].map(k => lerp(m.v[i + NX + k], n[k] / l, w)), r = Math.hypot(...mixed) || 1;
      for (let k = 0; k < 3; k++) m.v[i + NX + k] = mixed[k] / r;
    }
    return m;
  }

  /* Cloth held off the skin: straight out by `clear`. */
  const off = (q, n, clear) => [q[0] + n[0] * clear, q[1] + n[1] * clear, q[2] + n[2] * clear];
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  /* ---------- Tops and dresses ---------- */
  const CUT = {
    tee: { neck: { side: 0.9, front: 6.2, back: 0.8 }, band: 2.1, hemWave: 0.7 },
    longtee: { neck: { side: 0.9, front: 5.6, back: 0.7 }, band: 2.1, hemWave: 0.7 },
    vest: { neck: { side: 0.2, front: 9.5, back: 3 }, band: 1.1, hemWave: 0.7 },
    shirt: { neck: { side: 0.9, front: 5, back: 0.4 }, open: 8.5, placket: 1.6, cuff: 5.6, tail: 5, hemWave: 0.5, collar: true },
    sweater: { neck: { side: 1.3, front: 4.4, back: 0.3 }, band: 2.8, hemWave: 0.2 },
    kurta: { neck: { side: 0.9, front: 4.4, back: 0.4 }, open: 6, placket: 1.7, partway: 27, hemWave: 0.3, collar: true, stand: true },
    jacket: { neck: { side: 1.1, front: 4.6, back: 0.2 }, open: 12, placket: 2, hemWave: 0.3, collar: true, coat: true },
    dress: { neck: { side: 0.2, front: 8.5, back: 1.8 }, band: 1.1, hemWave: 0.5 }
  };
  WP.cutTop = function (g, f, list, opts) {
    const cut = CUT[g.kind] || CUT.tee, clear = opts.clear, gm = opts.chart, y = f.y, stuff = opts.cloth, thick = thickOf(stuff);
    const at = rounds(list), hemY = list[0].ring.y, topY = y.neck, high = y.highChest;
    const low = f.armpit - (f.figure === 'female' ? 9 : 5);   /* on her, below the band of the top she wears */
    const [S, E, W] = f.bones, upper = Math.hypot(...E.map((v, k) => v - S[k])), fore = Math.hypot(...W.map((v, k) => v - E[k])), total = upper + fore;
    const armT = (q, side) => {
      let best = null;
      [[S, E, upper, 0], [E, W, fore, upper]].forEach(([a, b, l, from], i) => {
        const d = b.map((v, k) => (v - a[k]) / l), r = [q[0] * side - a[0], q[1] - a[1], q[2] - a[2]];
        let k = r[0] * d[0] + r[1] * d[1] + r[2] * d[2];
        k = i ? Math.max(0, k) : Math.min(l, k);
        const far = Math.hypot(r[0] - d[0] * k, r[1] - d[1] * k, r[2] - d[2] * k);
        if (!best || far < best.far) best = { far, t: (from + k) / total };
      });
      return best.t;
    };
    const long = g.sleeve && gm.sleeve > 30, end = g.sleeve ? clamp((gm.sleeve + 2) / f.L, 0.15, 1.04) : 0;
    const ownGirth = t => long ? WP.interp([[0.12, gm.bicep], [0.28, gm.bicep], [0.6, gm.bicep * 0.82], [0.9, gm.bicep * 0.68], [1, gm.bicep * 0.6]], t) : gm.bicep;
    /* the arm, and the sleeve that is worn under this one */
    const armIn = t => Math.max(f.armAt(clamp(t, 0.05, 1)) + 2.2 + Math.max(0, clear - 1.2) * TAU, opts.underArm ? opts.underArm(t) + 5 : 0), sleeveGirth = t => Math.max(ownGirth(t), armIn(t));
    const reach = (g.sleeve ? end : 0.1) + 0.2;

    /* Neckline: a curve that dips at the front, and a little at the back. */
    const neckZ = f.at(topY).cz, neckW = f.at(topY + cut.neck.side).a;
    const neckline = (x, yy, z) => topY + cut.neck.side - lerp(cut.neck.back, cut.neck.front, ease01(-2.5, 2.5, z - neckZ)) * neckW / 10 * Math.max(0, 1 - Math.pow(Math.abs(x) / neckW, 2.7)) - yy;
    const vee = topY - (cut.open || 0);
    /* The armhole: a line from the point of the shoulder, curving in, to under the arm. */
    const seat = f.sw / 2 - (g.sleeve ? 0 : 1.8), inner = f.armpitX - (g.sleeve ? 0 : 0.4);
    /* Without a sleeve, cloth under the arm ends where the garment hangs at the side; what lies further out is the arm. */
    const pit = f.armpit + (f.figure === 'female' ? 2 : 0), side = yy => { const o = at(Math.min(yy, f.armpit - 2)); return Math.max(o.rad(0) + o.cx, o.rad(Math.PI) - o.cx) + 0.6; };
    const armhole = m => (x, yy, z, i) => {
      const rise = clamp((yy - f.armpit) / (y.shoulder - f.armpit), 0, 1.3);
      const line = lerp(inner, seat, rise) - Math.sin(Math.min(1, rise) * Math.PI) * 0.9 + (g.sleeve ? 0 : (side(yy) - inner) * ease01(pit + 4, pit - 1, yy));
      const plane = line - Math.abs(x), under = (0.5 - m.v[i + ARM]) * 4, w = ease01(f.armpit - 1, f.armpit + 4, yy);
      return g.sleeve ? lerp(under, plane, w) : yy < f.armpit - 1 ? Math.min(plane, under) : plane;
    };
    /* Too small to close: the front stands open by as much as is missing. */
    const ajar = opening(at), ease = [-6, -3, 0, 3, 6], open = yy => {   /* evened out, and closing towards the neck */
      let sum = 0; for (const d of ease) sum += ajar(Math.min(yy + d, high - 2.5));
      return 2 * Math.max(sum / ease.length, ajar(Math.min(yy, high - 2.5))) * (1 - ease01(high - 4, topY + 1, yy));
    };
    const fromFront = (x, yy, z) => { const o = at(yy); return { a: Math.atan2(x, z - o.cz), r: Math.hypot(x, z - o.cz) }; };
    const gaping = list.some(c => c.gap > 0.02);
    /* Skin that is well inside the cloth is not drawn, so it can never show through. */
    const slit = WP.slitOf(g, hemY, f), hemEnd = hemY + 4 + (cut.tail || 0) + slit, armLine = armhole({ v: { [ARM]: 0 } });
    /* `near` is for clothes worn under this one: they stop being drawn closer to its edges than the skin does. */
    const covers = (x, yy, z, part, near) => {
      if (part) return !!g.sleeve && (end - armT([x, yy, z], part === 1 ? 1 : -1)) * total > (near ? -0.3 : 3);
      /* next to a slit there is something to see, further in there is not */
      if (slit && near && yy > hemY + 2 && yy < hemEnd && Math.abs(z - at(yy).cz) > 6) return true;
      if (yy < hemEnd - (near ? 2.5 : 0) || neckline(x, yy, z) < 0.6) return false;
      if (cut.open && z > neckZ && yy > vee - 1 && Math.abs(x) < (yy - vee) * 0.34 + 0.9) return false;
      if (gaping) { const q = fromFront(x, yy, z); if ((Math.abs(q.a) - open(yy) / 2) * q.r < 3) return false; }
      return !!g.sleeve || armLine(x, yy, z, 0) > lerp(1.8, 0.4, ease01(f.armpit + 3, f.armpit + 9, yy));
    };

    /* Upper part, from just under the arms to the neck, with the sleeves. */
    const top = fromSkin(f,
      (x, yy, z, part) => part ? armT([x, yy, z], part === 1 ? 1 : -1) < reach : yy > low - 10 && yy < topY + 14,
      (q, n, part) => {
        const clear = opts.clear + 0.3 * ease01(topY, topY - 12, q[1]);   /* cloth spans the small shapes of the chest */
        if (part) {
          const side = part === 1 ? 1 : -1, t = armT(q, side);
          if (!g.sleeve) return { at: off(q, n, clear), t };
          const here = f.armPoint(side, clamp(t, 0, 1.1)), skin = f.armAt(Math.min(1, Math.max(0.05, t)));
          const want = sleeveGirth(t), k = want / skin, r = q.map((v, i) => v - here.c[i]);
          /* a loose sleeve hangs: most of its spare width is under the arm */
          const hangs = opts.underArm ? 0.25 : clamp(stuff.soft + 0.05, 0.25, 0.8), spare = (k - 1) * skin / TAU, down = [0, -1, 0], dd = here.dir[1] * -1, drop = down.map((v, i) => v - here.dir[i] * dd);
          const sleeve = r.map((v, i) => here.c[i] + v * k + drop[i] * spare * hangs);
          return { at: mix3(off(q, n, clear), sleeve, ease01(0.04, 0.24, t)), t };
        }
        /* on the shoulders, where the skin faces up, cloth lies on it; further down it spans the folds of the body */
        const o = at(q[1]), dx = q[0] - o.cx, dz = q[2] - o.cz, r = Math.hypot(dx, dz) || 1, wall = o.rad(Math.atan2(dz, dx));
        const wide = lerp(wall, Math.max(wall, r + clear * 0.6), ease01(low, low + 4, q[1])), shell = [o.cx + dx / r * wide, q[1], o.cz + dz / r * wide];
        return { at: mix3(off(q, n, clear), shell, (1 - ease01(0.3, 0.75, n[1]) * ease01(low + 3, low + 9, q[1])) * (1 - ease01(topY - 7, topY - 1, q[1])) * ease01(0.2, 0.45, r / wall)) };
      },
      (yy, part) => part ? 1 : ease01(low, low + 10, yy), 0.3, evened(stuff, 26), covers);
    for (let i = 0; i < top.v.length; i += N) if (top.v[i + ARM]) top.v[i + ARM_T] = armT([top.v[i], top.v[i + 1], top.v[i + 2]], top.v[i] < 0 ? -1 : 1);
    const spot = (th, yy) => { const o = at(yy), r = o.rad(th); return [o.cx + Math.cos(th) * r, yy, o.cz + Math.sin(th) * r]; }, turn = (x, yy, z) => { const o = at(yy); return Math.atan2(z - o.cz, x - o.cx); };
    blend(top, yy => 1 - ease01(low, low + 6, yy), spot, turn);
    let whole = split(top, (x, yy, z, i) => top.v[i + ARM] > 0.5 ? 1 : yy - low);
    if (g.sleeve) whole = split(whole, (x, yy, z, i) => whole.v[i + ARM] > 0.02 ? (end - whole.v[i + ARM_T]) * total : 1);
    const sleeveEnds = whole.cut.length ? whole : null, uncut = whole;

    /* Lower part, hanging from there to the hem. A loose hem falls in soft waves. */
    const wave = cut.hemWave * clamp((opts.spare || 0) / 8, 0.25, 1) * clamp(stuff.soft / 0.45, 0.2, 1);
    const skirt = blend(hanging(at, hemY, low, opts.folds, wave), yy => ease01(low - 5, low, yy), spot, turn);
    const parts = [], add = (m, name, extra) => { if (m.idx.length) parts.push(Object.assign({ name: g.id + '_' + name, piece: m }, extra)); };
    /* a band of doubled cloth: it stands a little proud, with a visible edge */
    const trim = (m, by, shade, name, extra) => { add(shaded(lifted(m, by), shade), name, Object.assign({ plain: true, trimmed: true }, extra)); add(edge(m, by + 0.03), name + '_edge', Object.assign({ trimmed: true }, extra)); add(seam(m, 0.22, 0.7), name + '_seam', Object.assign({ trimmed: true }, extra)); };
    const zones = [['hip', (y.hip + y.waist) / 2], ['waist', (y.waist + y.chest) / 2], ['chest', 1e9]];

    if (!g.sleeve) { const line = armhole(whole); whole = refine(whole, (x, yy, z, i) => Math.abs(line(x, yy, z, i)) < 0.8); }
    let [trunkTop, armsBoth] = split(whole, armhole(whole), true);
    if (!g.sleeve) smoothCut(trunkTop, 14);
    trunkTop = refine(trunkTop, (x, yy, z) => { const v = neckline(x, yy, z); return v > -0.5 && v < 2.6; });

    /* Shirts also open in a V, down to the first closed button. */
    let trunk = split(trunkTop, neckline);
    const rim = points(trunk), rimTrunk = trunk;
    if (cut.open) trunk = splitHalves(trunk, () => (x, yy, z) => z < neckZ ? 1 : Math.abs(x) - (yy - vee) * 0.34)[0];
    if (!cut.open) add(edge(rimTrunk, thick), 'neck_edge');
    else add(edge(trunk, thick - 0.08), 'front_edge');
    if (!g.sleeve) add(edge(trunkTop, thick), 'arm_edge');

    /* without sleeves the sheet goes on a little past the armhole, so that the drawn edge lies on it */
    const wide = m => { const line = armhole(m); return (x, yy, z, i) => line(x, yy, z, i) + 1.3 * ease01(f.armpit - 2.5, f.armpit + 0.5, yy); };
    const sheet_ = oneCloth(split(g.sleeve ? uncut : split(uncut, wide(uncut)), neckline), [{ rows: skirt.rows }]), cuffT = end - (cut.cuff && end * total > 40 ? cut.cuff + 0.5 : 1.2) / total;
    sheet_.hangs = low;
    sheet_.axis = a => { const yy = sheet_.pos[a * 3 + 1]; if (sheet_.arm[a] || yy > low - 0.5) return null; const o = at(yy); return [o.cx, o.cz]; };
    for (let i = 0; i < sheet_.arm.length; i++) {
      const x = sheet_.pos[i * 3], yy = sheet_.pos[i * 3 + 1], z = sheet_.pos[i * 3 + 2], onArm = sheet_.arm[i];
      const below = onArm ? 99 : neckline(x, yy, z);
      sheet_.hold[i] = onArm ? long && (cut.cuff || g.kind === 'sweater') ? ease01(cuffT - 0.03, cuffT, sheet_.t[i]) : 0 : yy > high ? 1 - ease01(1.4, 7, below) : 0;
      if (cut.placket && !onArm && z > neckZ && Math.abs(x) < 2.2) sheet_.stiff[i] = 3;
      if (!onArm && yy < hemY + 2.5) sheet_.stiff[i] = Math.max(sheet_.stiff[i], 1.8);
    }
    /* A sleeve is as long as its chart says, also when the arm is shorter: then it gathers. And so that an arm can be
       raised, there is cloth under it that hangs in folds while the arm is down. Neither changes a measured width. */
    const extra = Math.max(1.05, g.sleeve ? (gm.sleeve + 2) / f.L / end : 1), P = sheet_.pos;
    sheet_.length = !g.sleeve ? null : (a, b, d) => {
      if (sheet_.arm[a] && sheet_.arm[b]) { const along = Math.abs(sheet_.t[a] - sheet_.t[b]) * total, k = long ? extra : 1; return Math.sqrt(Math.max(0, d * d - along * along) + along * along * k * k); }
      const x = Math.abs(P[a * 3] + P[b * 3]) / 2, yy = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, near = ease01(inner - 9, inner - 1, x) * ease01(f.armpit - 7, f.armpit + 1, yy) * (1 - ease01(y.shoulder - 6, y.shoulder, yy));
      return d * (1 + 0.04 * near);
    };
    let body = join([trunk, skirt]);
    add(edge(skirt, thick), 'hem_edge');
    if (cut.tail && !(hemY > y.waist)) {   /* a shirt tail is higher at the sides */
      const o = at(hemY + 3); parts.pop();
      body = split(body, (x, yy, z) => { const r = Math.hypot(x - o.cx, z - o.cz) || 1, c = (x - o.cx) / r; return yy - hemY - 0.05 - cut.tail * Math.pow(Math.abs(c), 2.5); });
      add(edge(body, 0.4), 'hem_edge');
    }
    if (gaping) { body = splitHalves(body, () => (x, yy, z) => { const q = fromFront(x, yy, z), half = open(yy) / 2; return half > 0.004 ? (Math.abs(q.a) - half) * q.r : 1; })[0]; add(edge(body, 0.4), 'gap_edge'); }

    /* Texture: front and back halves side by side, hem at the bottom. */
    const place = (m, front) => {
      for (let i = 0; i < m.v.length; i += N) {
        const o = at(m.v[i + 1]), z = m.v[i + 2] - o.cz, th = Math.atan2(front ? Math.max(0, z) : Math.min(0, z), m.v[i] - o.cx);
        m.v[i + U] = front ? 0.5 * (1 - th / Math.PI) : 0.5 + 0.5 * Math.min(1, (th > 0 ? Math.PI : -th) / Math.PI);
        m.v[i + U + 1] = (m.v[i + 1] - hemY) / (topY - hemY);
      }
      return m;
    };
    let [front, rear] = split(body, (x, yy, z) => z - at(yy).cz, true);
    front.cut = []; rear.cut = [];
    if (slit) [front, rear] = [front, rear].map(m => { const open_ = split(m, (x, yy, z) => Math.abs(z - at(yy).cz) - (hemY + slit - yy) * 0.045); add(edge(open_, 0.35), 'slit_edge'); add(seam(open_, 0.2, 0.75), 'slit_seam'); open_.cut = []; return open_; });
    if (cut.band) {
      const far = farFrom(rim), lowRim = Math.min(...rim.map(q => q[1])) - cut.band - 1, band = m => { const [main, strip] = split(m, (x, yy, z) => yy < lowRim ? 9 : far(x, yy, z) - cut.band, true); trim(strip, 0.16, 0.95, 'neckband'); return main; };
      front = band(front); rear = band(rear);
    }
    /* a photo of the front shows its own buttons or zip */
    const shown = !opts.paint && g.photo && WP.PHOTOS && !!(WP.PHOTOS.get(g.photo) || {}).front;
    if (cut.placket && (!shown || gaping)) {
      const ends = cut.partway ? topY - cut.partway : -1e9;   /* some open only down to the chest */
      const [main, strip] = splitHalves(front, () => (x, yy, z) => { const half = open(yy) / 2; if (half < 0.01) return Math.max(Math.abs(x) - cut.placket, ends - yy); const q = fromFront(x, yy, z); return Math.max((Math.abs(q.a) - half) * q.r - cut.placket, ends - yy); });
      front = main;
      add(place(lifted(strip, 0.18), true), 'placket', { panel: 'body' }); add(edge(strip, 0.2), 'placket_edge'); add(seam(strip, 0.16, 0.7), 'placket_seam');
      /* a coat of wool or cotton has a few large buttons, any other jacket a zip */
      const zip = cut.coat && !['wool', 'cotton', 'linen', 'knit', 'denim', 'sdenim'].includes(stuff.id), few = cut.partway || cut.coat ? 4 : 6, bottom = cut.partway ? ends + 2.5 : hemY + Math.min(cut.coat ? 14 : 9, (vee - hemY) * 0.3);
      if (zip && !shown) add(shaded(lifted(split(strip, (x, yy, z) => { const half = open(yy) / 2; if (half < 0.01) return 0.42 - Math.abs(x); const q = fromFront(x, yy, z); return 0.5 - (Math.abs(q.a) - half) * q.r; }), 0.16), 1), 'zip', { plain: true, colour: '#83888f' });
      const spots = [], step = (vee - 1 - bottom) / (few - 1);
      for (let i = 0; i < (zip || shown ? 0 : few); i++) {
        const yy = vee - 1 - step * i, half = open(yy) / 2, x = half > 0.02 ? -Math.sin(half) * at(yy).rad(Math.PI / 2) - 0.9 : 0;
        const spot = nearest(strip, (a, b, c) => Math.hypot(a - x, b - yy) + (c < at(yy).cz ? 99 : 0));
        if (spot) spots.push(button(spot, cut.coat ? 1.05 : 0.58));
      }
      if (spots.length) add(join(spots), 'buttons', { plain: true, colour: cut.coat ? '#3a3d42' : '#f1f1ee' });
    }
    add(place(front, true), 'front', { panel: 'body' });
    add(place(rear, false), 'back', { panel: 'body' });
    if (cut.collar) add(collar(f, rim, split(trunkTop, (x, yy) => yy - vee - 4 + 9 * (Math.abs(x) > 14)), neckZ, topY, cut.stand), 'collar', { plain: true, trimmed: true });

    if (g.sleeve) {
      if (sleeveEnds) add(edge(sleeveEnds, thick - 0.05), 'sleeve_edge', { zone: 'bicep' });
      const frameAt = (v, i) => { const side = v[i] < 0 ? -1 : 1, here = f.armPoint(side, clamp(v[i + ARM_T], 0, 1.1)), r = [0, 1, 2].map(k => v[i + k] - here.c[k]); return { u: r[0] * here.u[0] + r[1] * here.u[1] + r[2] * here.u[2], w: r[0] * here.v[0] + r[1] * here.v[1] + r[2] * here.v[2] }; };
      let sleeves = armsBoth;
      add(seam(armsBoth, 0.28, 0.72), 'arm_seam', { zone: 'bicep' });
      if (cut.cuff && end * total > 40) {
        const [cuff, main] = split(sleeves, (x, yy, z, i) => (sleeves.v[i + ARM_T] - end) * total + cut.cuff, true);
        trim(cuff, 0.2, 0.98, 'cuffs', { zone: 'bicep' });
        const studs = [-1, 1].map(side => nearest(cuff, (a, b, c) => { const h = f.armPoint(side, end - cut.cuff / 2 / total); return Math.hypot(a - h.c[0] - h.v[0] * -1 - h.u[0] * 3, b - h.c[1] - h.v[1] * -1 - h.u[1] * 3, c - h.c[2] + 1); })).filter(Boolean);
        add(join(studs.map(s => button(s, 0.5))), 'cuff_buttons', { plain: true, colour: '#f1f1ee', zone: 'bicep' });
        sleeves = main;
      }
      split(sleeves, (x, yy, z, i) => frameAt(sleeves.v, i).w, true).forEach((m, k) => {
        for (let i = 0; i < m.v.length; i += N) {
          const q = frameAt(m.v, i), th = Math.atan2(k ? Math.min(-1e-6, q.w) : Math.max(1e-6, q.w), q.u);
          m.v[i + U] = 0.5 + th / TAU; m.v[i + U + 1] = 1 - m.v[i + ARM_T] / end;
        }
        add(m, 'sleeves' + k, { panel: 'sleeve', zone: 'bicep' });
      });
    }
    return Object.assign(finish(parts, g, opts, zones), { cloth: gaping ? null : sheet_, covers, collar: !!cut.collar, armGirthAt: t => g.sleeve && t < end ? sleeveGirth(t) : 0 });
  };

  /* A shirt collar: a stand round the neck, folded over into a leaf with two points at the front.
     With `stand` it is only the stand, as on a kurta. */
  function collar(f, rim, cloth, neckZ, topY, stand) {
    const turn = q => Math.atan2(q[0], q[2] - neckZ), sorted = rim.slice().sort((a, b) => turn(a) - turn(b)), start = 0.24, n = 57;
    const pick = a => {
      let i = 1; while (i < sorted.length - 1 && turn(sorted[i]) < a) i++;
      const p = sorted[i - 1], q = sorted[i], t = clamp((a - turn(p)) / (turn(q) - turn(p) || 1), 0, 1);
      return [0, 1, 2].map(k => lerp(p[k], q[k], t));
    };
    /* from the wearer's left, round the back, to the right */
    const way = Array.from({ length: n }, (_, i) => lerp(start, TAU - start, i / (n - 1))).map(a => (a > Math.PI ? a - TAU : a));
    let base = way.map(pick);
    for (let pass = 0; pass < 6; pass++) base = base.map((q, i) => i && i < n - 1 ? q.map((v, k) => (base[i - 1][k] + 2 * v + base[i + 1][k]) / 4) : q);
    const outside = (q, by, lies) => {   /* never inside the shirt it lies on */
      for (let pass = 0; pass < 2; pass++) {
        const s = nearest(cloth, (a, b, c) => (a - q[0]) ** 2 + (b - q[1]) ** 2 + (c - q[2]) ** 2);
        const d = (q[0] - s[0]) * s[NX] + (q[1] - s[1]) * s[NX + 1] + (q[2] - s[2]) * s[NX + 2];
        if (d < by) q = q.map((v, k) => v + s[NX + k] * (by - d));
        else if (lies && d > by + 0.2) q = q.map((v, k) => v - s[NX + k] * (d - by - 0.2) * lies);   /* the leaf lies on the shirt */
      }
      return q;
    };
    /* the neck itself, a little loose, set by its girth and by where its back is */
    const ring = f.at(topY + 1.5), neckA = f.neckC / TAU * 0.93 + 0.9, neckB = f.neckC / TAU * 1.05 + 0.9, neckC = ring.cz - ring.b + neckB - 0.7;
    const rows = [[], [], [], [], [], [], []];
    base.forEach((b, i) => {
      const a = way[i], front = Math.max(0, Math.cos(a)), tip = Math.pow(ease01(1.15, start, Math.abs(a)), 1.4);
      const out = [Math.sin(a), 0, Math.cos(a)], yTop = b[1] + 3.3 - 0.8 * front;
      const top = [out[0] * neckA, yTop, neckC + out[2] * neckB];
      const fold = top, leaf = 4.4 + 3.2 * tip;
      /* the leaf runs down and out; its points lean towards the middle */
      const side = [Math.sign(a || 1), 0, 0], tipLean = tip * 1.1;
      const drop = k => outside([0, 1, 2].map(e => fold[e] + out[e] * (0.5 + 1.5 * k + 0.5 * tip * k) + side[e] * tipLean * k - (e === 1 ? leaf * k : 0)), 0.42 + 0.12 * k, 0.75 * k * k);
      rows[0].push(b.map((v, k) => v - out[k] * 0.25)); rows[1].push(fold);
      rows[2].push([fold[0] + out[0] * 0.3, yTop + 0.28, fold[2] + out[2] * 0.3]);
      [0.12, 0.4, 0.7, 1].forEach((k, j) => rows[3 + j].push(drop(k)));
    });
    if (stand) {
      /* straight up or leaning in, never outwards */
      const low = rows[0], high = rows[1].map((q, i) => { const b = low[i], k = Math.min(1, Math.hypot(b[0], b[2] - neckZ) * 0.985 / (Math.hypot(q[0], q[2] - neckZ) || 1)); return [q[0] * k, q[1], neckZ + (q[2] - neckZ) * k]; }), out = way.map(a => [Math.sin(a), 0, Math.cos(a)]), at = (k, by) => low.map((b, i) => [0, 1, 2].map(e => lerp(b[e], high[i][e], k) + out[i][e] * by));
      return sheet([at(0.06, 0.1), at(0.96, 0), at(1, 0.16), at(0.96, 0.34), at(0.5, 0.42), at(0, 0.5)], false);
    }
    const m = sheet(rows, false);
    for (let j = 0; j < n; j++) { m.v[j * N + SHADE] = 0.7; m.v[(6 * n + j) * N + SHADE] = 0.9; }
    return m;
  }

  /* ---------- Bands at the waist ---------- */
  const WAIST = { jeans: { band: 4, loops: true, colour: '#a3a7ad' }, trousers: { band: 3.6, loops: true, colour: '#3a3d42' }, shorts: { band: 3.8, loops: true, colour: '#e4e4e0' }, leggings: { band: 4.5 }, skirt: { band: 3.2 } };
  function waistband(g, band, bandY, waist, at, ajar, add) {
    const style = WAIST[g.kind] || WAIST.jeans;
    add(shaded(lifted(band, 0.22), 0.96), 'waistband', { plain: true }); add(edge(band, 0.24), 'waistband_edge'); add(seam(band, 0.2, 0.55), 'waistband_seam');
    if (!style.loops) return;
    const loops = [0.62, 2.0, Math.PI, -2.0, -0.62].map(a => {
      const spot = yy => nearest(band, (x, b, z) => { const o = at(yy); return Math.abs(b - yy) + 6 * Math.abs(Math.atan2(Math.sin(Math.atan2(x - o.cx, z - o.cz) - a), Math.cos(Math.atan2(x - o.cx, z - o.cz) - a))); });
      const high = [bandY - 0.3, waist - 2, waist - 0.1];
      return sheet(high.map(yy => { const s = spot(yy), t = [-s[NX + 2], 0, s[NX]]; return [-0.55, 0.55].map(w => [s[0] + s[NX] * 0.4 + t[0] * w, yy, s[2] + s[NX + 2] * 0.4 + t[2] * w]); }), false);
    });
    add(join(loops), 'loops', { plain: true });
    const half = ajar(waist - 2), x = half > 0.02 ? -Math.sin(half) * at(waist - 2).rad(Math.PI / 2) - 1.2 : 0;
    const stud = nearest(band, (a, b, c) => Math.hypot(a - x, b - (waist - 2)) + (c < 0 ? 99 : 0));
    if (stud) add(button(stud, 0.85), 'button', { plain: true, colour: style.colour });
  }
  /* Opens a piece at the front by the cloth that is missing, as a fly or a zip that does not close. */
  const ajarAt = (piece_, at, half) => splitHalves(piece_, () => (x, yy, z) => { const h = half(yy); if (h <= 0.004) return 1; const o = at(yy); return (Math.abs(Math.atan2(x - o.cx, z - o.cz)) - h) * Math.hypot(x - o.cx, z - o.cz); })[0];

  /* A waistband, or whatever is tucked in under a top, keeps the cloth in its place; a hem is a little stiffer. */
  const held = (sheet_, top, band, hemY) => { for (let i = 0; i < sheet_.arm.length; i++) { const yy = sheet_.pos[i * 3 + 1]; sheet_.hold[i] = ease01(top - band - 5, top - band, yy); if (yy < hemY + 2.5) sheet_.stiff[i] = 1.8; } };

  /* ---------- Skirts ---------- */
  WP.cutSkirt = function (g, f, list, opts) {
    const at = rounds(list), ajar = opening(at), hemY = list[0].ring.y, waist = opts.waist, y = f.y, thick = thickOf(opts.cloth), covered = opts.covered && opts.covered < waist ? Math.max(opts.covered, hemY + 4) : 0;
    const parts = [], add = (m, name, extra) => { if (m.idx.length) parts.push(Object.assign({ name: g.id + '_' + name, piece: m }, extra)); };
    let whole = hanging(at, hemY, waist, opts.folds, 0); const rows = whole.all;
    add(edge(whole, thick), 'hem_edge');
    const gaping = list.some(c => c.gap > 0.02);
    if (covered) whole = split(whole, (x, yy) => covered - yy);   /* nobody sees what is under a top */
    else { const top = split(whole, (x, yy) => waist - 0.02 - yy); add(edge(top, thick), 'waist_edge'); whole = top; }
    if (gaping) { whole = ajarAt(whole, at, yy => ajar(yy) * ease01(y.lowHip - 6, y.lowHip + 2, yy)); add(edge(whole, thick), 'gap_edge'); }
    const bandY = waist - WAIST.skirt.band, sheet_ = oneCloth(piece(), [{ rows: rows.filter((r, i) => !i || rows[i - 1][0][1] < (covered || waist)) }]);
    held(sheet_, covered || waist, covered ? 1.5 : WAIST.skirt.band, hemY);
    sheet_.axis = a => { const o = at(sheet_.pos[a * 3 + 1]); return [o.cx, o.cz]; };
    if (!covered) { const [main, band] = split(whole, (x, yy) => bandY - yy, true); whole = main; waistband(g, band, bandY, waist, at, ajar, add); }
    split(whole, (x, yy, z) => z - at(yy).cz, true).forEach((m, back) => {
      for (let i = 0; i < m.v.length; i += N) {
        const o = at(m.v[i + 1]), z = m.v[i + 2] - o.cz, th = Math.atan2(back ? Math.min(0, z) : Math.max(0, z), m.v[i] - o.cx);
        m.v[i + U] = back ? 0.5 + 0.5 * Math.min(1, (th > 0 ? Math.PI : -th) / Math.PI) : 0.5 * (1 - th / Math.PI);
        m.v[i + U + 1] = (m.v[i + 1] - hemY) / (waist - hemY);
      }
      add(m, back ? 'back' : 'front', { panel: 'body' });
    });
    return Object.assign(finish(parts, g, opts, [['hip', (y.hip + y.waist) / 2], ['waist', 1e9]]),
      { cloth: gaping ? null : sheet_, covers: (x, yy, z, part) => !part && yy > hemY + 4 && yy < (covered || waist) - 3 && !(gaping && yy > y.lowHip - 8 && z > 0) });
  };

  /* ---------- Jeans, trousers, leggings and shorts ---------- */
  WP.cutJeans = function (g, f, list, opts) {
    const ajar = opening(rounds(list)), stuff = opts.cloth, thick = thickOf(stuff);
    const clear = opts.clear, gm = opts.chart, y = f.y, I = f.I, at = rounds(list), waist = y.waist - 2.5, hemY = opts.hemY, short = hemY > I - 13, low = short ? Math.min(hemY, I - 3) : I - 11;
    const girth = WP.legStops(gm, hemY, f), hold = 1 - 0.55 * clamp((stuff.soft - 0.25) / 0.75, 0, 1), folds = Math.round(lerp(3, 7, stuff.soft));
    /* one leg: how wide it stands at a height, and how deep its folds are */
    const legC = yy => {
      const skin = f.legAt(yy).C + clear * TAU, want = WP.interp(girth, yy), w = clamp((low - yy) / 16, 0, 1);
      const fall = w && hold < 1 && want > skin + 1 ? WP.hang(skin, want, 1 - (1 - hold) * w, folds) : { round: Math.max(want, skin), deep: 0 };
      if (gm.inseam > I - 5) fall.round += Math.max(0, Math.sin(yy * 1.5 + 1)) * 1.7 * (1 - ease01(9, 19, yy));
      return fall;
    };
    const n = 64;
    const cache = new Map(), leg = (side, yy) => {
      const key = side + ':' + Math.round(yy * 4);
      if (!cache.has(key)) {
        const c = f.legCentre(side, yy), fall = legC(yy), rad = f.legRing(side, Math.round(yy * 4) / 4, fall.round, n).map((q, j) => {
          const r = Math.hypot(q[0] - c[0], q[2] - c[1]), inward = -Math.cos(TAU * j / n) * side;
          return inward > 0.05 ? Math.min(r, (Math.abs(c[0]) - 0.1) / inward) : r;   /* wide legs meet in the middle and go no further */
        });
        cache.set(key, { c, rad, deep: fall.deep });
      }
      return cache.get(key);
    };
    const ringOf = (side, yy) => { const l = leg(side, yy); return Array.from({ length: n }, (_, j) => { const th = TAU * j / n, r = l.rad[j] + (l.deep ? l.deep * ripple(th, folds) : 0); return [Math.max(0.1, (l.c[0] + Math.cos(th) * r) * side) * side, yy, l.c[1] + Math.sin(th) * r]; }); };
    const upper = fromSkin(f, (x, yy, z, part) => !part && yy > low - 10 && yy < waist + 10,
      (q, nq) => {
        const side = q[0] < 0 ? -1 : 1, skin = off(q, nq, clear), w = ease01(I - 3, I + 7, q[1]);
        const l = leg(side, Math.min(q[1], I - 1.5)), dx = q[0] - l.c[0], dz = q[2] - l.c[1], r = Math.hypot(dx, dz) || 1;
        const th = ((Math.atan2(dz, dx) / TAU) % 1 + 1) % 1 * n, j = Math.floor(th) % n, wall = lerp(l.rad[j], l.rad[(j + 1) % n], th - Math.floor(th));
        const legAt = lerp(wall, Math.max(wall, r + clear * 0.6), ease01(low, low + 4, q[1])), onLeg = [l.c[0] + dx / r * legAt, q[1], l.c[1] + dz / r * legAt];
        const o = at(Math.max(q[1], I)), ex = q[0] - o.cx, ez = q[2] - o.cz, er = Math.hypot(ex, ez) || 1, trunk = o.rad(Math.atan2(ez, ex)), trunkAt = Math.max(trunk, er + clear * 0.6);
        const onTrunk = mix3(skin, [o.cx + ex / er * trunkAt, q[1], o.cz + ez / er * trunkAt], ease01(0.5, 0.85, er / trunk));
        const out = mix3(onLeg, onTrunk, w);
        return { at: [q[1] < I + 1 ? Math.max(0.12, out[0] * side) * side : out[0], out[1], out[2]] };
      }, yy => ease01(low + 2.5, low + 12, yy), Math.min(0.4, clear), evened(stuff, 14));
    const spot = (th, yy, side) => { const l = leg(side, yy), u = ((th / TAU) % 1 + 1) % 1 * n, j = Math.floor(u) % n, r = lerp(l.rad[j], l.rad[(j + 1) % n], u - Math.floor(u)); return [l.c[0] + Math.cos(th) * r, yy, l.c[1] + Math.sin(th) * r]; };
    const turn = (x, yy, z) => { const l = leg(x < 0 ? -1 : 1, yy); return Math.atan2(z - l.c[1], x - l.c[0]); };
    blend(upper, yy => 1 - ease01(low, low + 5, yy), spot, turn);
    let seat = split(upper, (x, yy) => yy - low);
    seat = split(seat, (x, yy) => waist - yy);
    const parts = [], add = (m, name, extra) => { if (m.idx.length) parts.push(Object.assign({ name: g.id + '_' + name, piece: m }, extra)); };
    if (!opts.covered) add(edge(seat, thick), 'waist_edge');
    /* short legs end while they still follow the thigh; longer ones hang from there as a tube */
    if (short) { seat = split(seat, (x, yy) => yy - low - 0.02); add(edge(seat, thick), 'hem_edge'); }
    const legs = short ? [] : [1, -1].map(side => {
      const rows = [], steps = 40;
      for (let i = 0; i <= steps + 2; i++) rows.push(ringOf(side, lerp(hemY, low, i / steps)));
      const m = blend(tube(rows, 0, steps + 1), yy => ease01(low - 5, low, yy), spot, turn); add(edge(m, thick), 'hem_edge');
      m.rows = rows.slice(0, steps);
      return m;
    });
    let whole = join([seat].concat(legs));
    if (opts.covered) whole = split(whole, (x, yy) => opts.covered - yy);   /* nobody sees what is under a top */
    const sheet_ = oneCloth(opts.covered ? split(seat, (x, yy) => opts.covered - yy) : seat, legs.map((m, k) => ({ rows: m.rows, side: k ? -1 : 1 }))), top = Math.min(opts.covered || 1e9, waist), spare = Math.max(1, 1 + (gm.inseam - (I - hemY)) / 26), P = sheet_.pos;
    held(sheet_, top, opts.covered && opts.covered < waist ? 1.5 : (WAIST[g.kind] || WAIST.jeans).band, hemY);
    sheet_.axis = (a, b) => { const yy = P[a * 3 + 1]; return yy < low - 0.5 ? f.legCentre(P[a * 3] + P[b * 3] < 0 ? -1 : 1, yy) : null; };
    /* each leg stays on its own side; what is too long for the leg gathers on the foot */
    sheet_.side = Int8Array.from(sheet_.arm, (_, i) => P[i * 3 + 1] < I - 2 ? (P[i * 3] < 0 ? -1 : 1) : 0); sheet_.floor = null; sheet_.gathers = hemY + 26;
    sheet_.length = spare > 1.001 && !short ? (a, b, d) => { const along = Math.abs(P[a * 3 + 1] - P[b * 3 + 1]), k = (P[a * 3 + 1] + P[b * 3 + 1]) / 2 < hemY + 26 ? Math.min(spare, 1.5) : 1; return Math.sqrt(Math.max(0, d * d - along * along) + along * along * k * k); } : null;
    if (list.some(c => c.gap > 0.02)) {   /* the fly does not close */
      whole = ajarAt(whole, at, yy => yy < I ? 0 : ajar(yy) * ease01(I, I + 6, yy));
      add(edge(whole, thick), 'gap_edge');
    }
    const bandY = waist - (WAIST[g.kind] || WAIST.jeans).band;
    if (!opts.covered || opts.covered > waist) {
      const [main, band] = split(whole, (x, yy) => bandY - yy, true);
      whole = main;
      waistband(g, band, bandY, waist, at, ajar, add);
    }
    /* Four panels, as jeans are cut: front and back of each leg, from the outer seam to the inner one. */
    const mid = yy => { const o = at(Math.max(yy, I)), w = ease01(I - 1, I + 9, yy); return { o, w }; };
    const zMid = (x, yy) => { const { o, w } = mid(yy), c = f.legCentre(x < 0 ? -1 : 1, Math.min(yy, I - 1.5)); return lerp(c[1], o.cz, w); };
    split(whole, x => x, true).forEach((sideM, k) => split(sideM, (x, yy, z) => z - zMid(k ? -1 : 1, yy), true).forEach((m, b) => {
      const side = k ? -1 : 1;
      for (let i = 0; i < m.v.length; i += N) {
        const x = m.v[i] * side, yy = m.v[i + 1], { o, w } = mid(yy), c = f.legCentre(side, Math.min(yy, I - 1.5)), z = m.v[i + 2];
        const legS = Math.atan2(Math.abs(z - c[1]), x - c[0] * side) / Math.PI, trunkS = Math.atan2(Math.abs(z - o.cz), Math.max(1e-6, x)) / (Math.PI / 2);
        m.v[i + U] = (b * 2 + k + clamp(lerp(legS, trunkS, w), 0, 1)) / 4; m.v[i + U + 1] = (yy - hemY) / (waist - hemY);
      }
      add(m, 'panel' + k + b, { panel: 'body' });
    }));
    const gaping = list.some(c => c.gap > 0.02);
    /* for what is worn over them: one line round both legs */
    const seatC = yy => { const o = at(yy); let sum = 0; for (let i = 0; i < 48; i++) { const a = TAU * i / 48, b = TAU * (i + 1) / 48, r = o.rad(a), s = o.rad(b); sum += Math.hypot(Math.cos(a) * r - Math.cos(b) * s, Math.sin(a) * r - Math.sin(b) * s); } return sum; };
    /* for a long coat or kurta over them: how far out the two legs reach, all the way round */
    const outline = yy => {
      if (yy < hemY || yy > I - 1) return null;
      const body = f.skirtRing(yy), turns = body.rad.length, far = new Array(turns).fill(0);
      [1, -1].forEach(side => { const ring = ringOf(side, yy); ring.forEach((p, i) => { const q = ring[(i + 1) % n]; for (let t = 0; t < 1; t += 0.25) {
        const x = lerp(p[0], q[0], t) - (body.cx || 0), z = lerp(p[2], q[2], t) - body.cz, j = Math.round(((Math.atan2(z, x) / TAU) % 1 + 1) % 1 * turns) % turns; far[j] = Math.max(far[j], Math.hypot(x, z)); } }); });
      return far;
    };
    const girthAt = yy => yy < hemY || yy > waist ? 0 : yy >= I - 1 ? seatC(yy) : legC(yy).round + 4 * Math.abs(f.legCentre(1, yy)[0]);
    return Object.assign(finish(parts, g, opts, [['thigh', I + 1.5], ['hip', (y.hip + y.waist) / 2], ['waist', 1e9]]),
      { cloth: gaping || g.kind === 'leggings' ? null : sheet_, girthAt, outline, covers: (x, yy, z, part) => !part && yy > hemY + (short ? 4 : 3) && yy < Math.min(waist, opts.covered || waist) - 3 && !(gaping && yy > I - 2 && z > 0) });
  };
  /* Clothes without the parts that are well inside whatever is worn over them. */
  WP.underneath = (parts, over) => parts.map(part => {
    if (!part.fabric || !part.arm) return part;
    if (over.collar && /_collar/.test(part.name)) return Object.assign({}, part, { idx: [] });   /* two collars do not fit inside each other */
    /* trousers are left in place for some way up, for anyone who looks in from below */
    const up = parts.armGirthAt ? 0 : 8, covers = (x, y, z, arm) => over.covers(x, y, z, arm, true) && (!!arm || !up || over.covers(x, y - up, z, 0, true));
    const p = part.pos, hid = Uint8Array.from({ length: part.arm.length }, (_, i) => covers(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], part.arm[i]) ? 1 : 0), idx = [];
    for (let t = 0; t < part.idx.length; t += 3) if (!(hid[part.idx[t]] && hid[part.idx[t + 1]] && hid[part.idx[t + 2]])) idx.push(part.idx[t], part.idx[t + 1], part.idx[t + 2]);
    return idx.length === part.idx.length ? part : Object.assign({}, part, { idx });
  }).filter(part => part.idx.length);
  /* The figure without the skin that its clothes cover. */
  WP.tucked = function (parts, covers) {
    return !covers || !covers.length ? parts : parts.map(part => {
      if (!part.figure) return part;
      const d = WP.figure(part.figure), p = part.pos, under = new Uint8Array(d.part.length), idx = [];
      for (let i = 0; i < under.length; i++) if (covers.some(c => c(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], d.part[i]))) under[i] = 1;
      for (let t = 0; t < part.idx.length; t += 3) { const a = part.idx[t], b = part.idx[t + 1], c = part.idx[t + 2]; if (!(under[a] && under[b] && under[c])) idx.push(a, b, c); }
      return Object.assign({}, part, { idx: new d.index.constructor(idx) });
    });
  };

  /* Cutting clothes takes a moment, too long for every step of a slider. While one is being moved, the clothes
     already cut go along with the skin next to them; they are cut again as soon as it stops. */
  WP.follower = function (body, clothes, shown) {
    const skin = body.find(p => p.figure);
    if (!skin || !clothes.length) return null;
    const p = skin.pos, C = 2.5, cells = new Map(), key = (x, y, z) => (x + 100) * 1e6 + (y + 100) * 1e3 + z + 100;
    const sort = () => { for (let i = 0; i < p.length / 3; i++) {
      const k = key(Math.floor(p[i * 3] / C), Math.floor(p[i * 3 + 1] / C), Math.floor(p[i * 3 + 2] / C));
      if (cells.has(k)) cells.get(k).push(i); else cells.set(k, [i]);
    } };
    const nearestSkin = (x, y, z) => {
      const cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
      let best = -1, far = 1e9;
      for (let r = 1; r <= 5 && best < 0; r += 2) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        const list = cells.get(key(cx + a, cy + b, cz + c));
        if (list) for (const i of list) { const d = (p[i * 3] - x) ** 2 + (p[i * 3 + 1] - y) ** 2 + (p[i * 3 + 2] - z) ** 2; if (d < far) { far = d; best = i; } }
      }
      return best;
    };
    let tied = null;
    const kept = shown.find(q => q.figure).idx;
    return {
      body: now => now.map(q => q.figure ? Object.assign({}, q, { idx: kept }) : q),
      clothes: now => {
        const to = now.find(q => q.figure).pos;
        if (!tied) sort();
        tied = tied || clothes.map(c => Int32Array.from({ length: c.pos.length / 3 }, (_, i) => nearestSkin(c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2])));
        return clothes.map((c, n) => {
          const pos = new Float32Array(c.pos), tie = tied[n];
          for (let i = 0; i < tie.length; i++) if (tie[i] >= 0) for (let k = 0; k < 3; k++) pos[i * 3 + k] += to[tie[i] * 3 + k] - p[tie[i] * 3 + k];
          return Object.assign({}, c, { pos });
        });
      }
    };
  };

  /* Turns the pieces into parts for the stage. In the fit map each piece is cut where one zone meets the
     next, and takes the colour of its zone. */
  function finish(parts, g, opts, zones) {
    const out = [], photo = (g.photo && WP.PHOTOS && WP.PHOTOS.get(g.photo)) || null, band = (photo && photo.trim) || g.color, same = !!photo && !photo.trim;   /* collar, cuffs and bands as in the photo */
    parts.forEach(({ name, piece: whole, panel, trimmed, colour, zone }) => {
      let rest = whole;
      (opts.paint && !zone && !colour ? zones : [[zone, 1e9]]).forEach(([id, upTo], k) => {
        let m = rest;
        if (upTo < 1e9) [rest, m] = split(rest, (x, yy) => yy - upTo, true);
        const n = count(m), tone = colour ? (opts.paint ? '#ffffff' : colour) : opts.paint ? opts.paint(id) : trimmed ? band : g.color;
        if (!m.idx.length) return;
        const part = { name: k ? name + '_' + id : name, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), shade: new Float32Array(n), colors: new Array(n).fill(tone), idx: m.idx, doubleSide: true };
        for (let i = 0; i < n; i++) {
          const v = i * N;
          for (let e = 0; e < 3; e++) { part.pos[i * 3 + e] = m.v[v + e]; part.nor[i * 3 + e] = m.v[v + NX + e]; }
          part.uv[i * 2] = m.v[v + U]; part.uv[i * 2 + 1] = m.v[v + U + 1]; part.shade[i] = m.v[v + SHADE];
        }
        part.arm = new Uint8Array(n);
        for (let i = 0; i < n; i++) part.arm[i] = m.v[i * N + ARM] > 0.5 ? m.v[i * N] < 0 ? 2 : 1 : 0;
        /* in the cloth of the rest: laid round the neck or each wrist in cm, mirrored from front to back, so that
           there is no seam where the pattern would start again and the two cuffs are a pair */
        const cloth = same && trimmed && !colour;
        if (cloth) {
          const mid = [0, 1, 2].map(() => [0, 0, 1e9, 0]); for (let i = 0; i < n; i++) { const c = mid[part.arm[i]]; c[0] += part.pos[i * 3]; c[1] += part.pos[i * 3 + 2]; c[2] = Math.min(c[2], part.pos[i * 3 + 1]); c[3]++; }
          for (let i = 0; i < n; i++) { const k = part.arm[i], c = mid[k]; part.uv[i * 2] = 0.5 + Math.abs(Math.atan2(part.pos[i * 3] - c[0] / c[3], part.pos[i * 3 + 2] - c[1] / c[3])) * (k ? 4 : 7.5) / 40; part.uv[i * 2 + 1] = (part.pos[i * 3 + 1] - c[2]) / 20 % 1; }
        }
        part.fabric = { kind: g.kind, cloth: g.cloth, photo: g.photo || null, colour: g.color, long: !!(g.sleeve && opts.chart.sleeve > 30), panel: cloth ? 'cloth' : panel || 'plain', painted: !!opts.paint, hard: !!colour };
        out.push(part);
      });
    });
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
