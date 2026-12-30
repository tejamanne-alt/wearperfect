/* Accessories: cap, sunglasses, shoes and watch, drawn in code to sit on the same figure.
   They are for looks only. Their size is not checked. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { lerp, TAU } = WP.util;
  const { loft, tube, ellipsoid } = WP.geo;

  WP.ACCESSORIES = [
    { id: 'cap', name: 'Cap', color: '#2f62b8' },
    { id: 'glasses', name: 'Sunglasses', color: '#24242a' },
    { id: 'shoes', name: 'Shoes', color: '#e2463c' },
    { id: 'watch', name: 'Watch', color: '#b8bec8' }
  ];
  WP.accessory = id => WP.ACCESSORIES.find(a => a.id === id);

  const FRAME = '#aab1bc';   /* silver */
  const paint = (part, color) => { part.colors = Array(part.pos.length / 3).fill(color); part.doubleSide = true; return part; };
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* A round bar from a to b. */
  function rod(name, a, b, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dir = norm(d);
    const u = norm(cross(Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], dir)), v = cross(dir, u);
    return tube(name, a, dir, u, v, [[0, r, r], [Math.hypot(d[0], d[1], d[2]), r, r]], 10);
  }

  /* On a real figure the crown follows the outline of the head. */
  function capOn(f, color) {
    const h = f.head, segs = 44, rows = 12, rings = [], outlines = new Map();
    const edge = th => { const s = Math.sin(th); return h.eyeY + (s > 0 ? lerp(2.2, 6.3, Math.pow(s, 1.3)) : lerp(2.2, -0.2, -s)); };
    const radius = (y, j) => { const k = Math.round(y * 2) / 2; if (!outlines.has(k)) outlines.set(k, h.outline(k, segs)); return outlines.get(k)[j]; };
    const at = (j, y, out) => { const th = TAU * (j % segs) / segs, r = out === undefined ? radius(y, j % segs) + 0.6 : out; return [r * Math.cos(th), y, h.hc[2] + r * Math.sin(th)]; };
    for (let i = 0; i <= rows; i++) {
      const t = Math.sin(i / rows * Math.PI / 2);
      rings.push(Array.from({ length: segs }, (_, j) => { const y = lerp(edge(TAU * j / segs), h.top + 0.7, t); return i === rows ? at(j, h.top + 0.8, 0.6) : at(j, y); }));
    }
    const parts = [paint(loft('cap', rings, { capEnd: true }), color)];
    const n = 22, inner = [], outer = [], under = [], back = [];
    for (let j = 0; j <= n; j++) {
      const k = lerp(0.2, 0.8, j / n) * segs / 2, i = Math.floor(k), th = TAU * k / segs, y = edge(th);
      const r = lerp(radius(y, i % segs), radius(y, (i + 1) % segs), k - i) + 0.6, reach = 6.6 * Math.pow(Math.sin(Math.PI * j / n), 0.55);
      const p = [r * Math.cos(th), y, h.hc[2] + r * Math.sin(th)];
      const q = [p[0] * (1 + 0.012 * reach), y - reach * 0.22, p[2] + reach];
      inner.push(p); outer.push(q); under.push([q[0], q[1] - 0.55, q[2]]); back.push([p[0], p[1] - 0.55, p[2]]);
    }
    parts.push(paint(loft('cap_peak', [inner, outer, under, back], { open: true }), color));
    parts.push(paint(ellipsoid('cap_button', [0, h.top + 0.9, h.hc[2]], 1.1, 0.7, 1.1, 12, 8), color));
    return parts;
  }

  function cap(f, look, color) {
    if (f.head) return capOn(f, color);
    const { hc, rx, ry, rz } = WP.headOf(f, look), big = 1.145, segs = 44, rows = 12, rings = [], parts = [];
    const edge = th => { const s = Math.sin(th); return s > 0 ? lerp(0.1, 0.5, Math.pow(s, 1.3)) : lerp(0.1, -0.04, -s); };
    const at = (th, lat) => { const c = Math.max(0.015, Math.cos(lat)); return [hc[0] + rx * big * c * Math.cos(th), hc[1] + ry * big * Math.sin(lat), hc[2] + rz * big * c * Math.sin(th)]; };
    for (let i = 0; i <= rows; i++) rings.push(Array.from({ length: segs }, (_, j) => { const th = TAU * j / segs; return at(th, lerp(edge(th), Math.PI / 2, i / rows)); }));
    parts.push(paint(loft('cap', rings, { capEnd: true }), color));
    /* Peak: from the front edge of the crown, forward and a little down. */
    const n = 22, inner = [], outer = [], under = [], back = [];
    for (let j = 0; j <= n; j++) {
      const th = Math.PI * lerp(0.2, 0.8, j / n), p = at(th, edge(th)), reach = 6.4 * Math.pow(Math.sin(Math.PI * j / n), 0.55);
      const q = [p[0] * (1 + 0.012 * reach), p[1] - reach * 0.12, p[2] + reach];
      inner.push(p); outer.push(q); under.push([q[0], q[1] - 0.55, q[2]]); back.push([p[0], p[1] - 0.55, p[2]]);
    }
    parts.push(paint(loft('cap_peak', [inner, outer, under, back], { open: true }), color));
    parts.push(paint(ellipsoid('cap_button', [hc[0], hc[1] + ry * big, hc[2]], 1.1, 0.7, 1.1, 12, 8), color));
    return parts;
  }

  function glasses(f, look, color) {
    const { hc, rx, ry, rz, front } = WP.headOf(f, look), parts = [];
    const h = f.head;
    const y = h ? h.eyeY : hc[1] + ry * 0.07, z = h ? h.eyeZ + 1.9 : front - rz * 0.075 + 0.8, x = h ? h.eyeX : rx * 0.37;
    [-1, 1].forEach(s => {
      parts.push(paint(ellipsoid('glasses_rim', [s * x, y, z - 0.18], 2.5, 1.75, 0.3, 24, 12), FRAME));
      parts.push(paint(ellipsoid('glasses_lens', [s * x, y, z], 2.15, 1.45, 0.34, 24, 12), color));
      const side = h ? [s * (h.earX - 0.3), y + 0.4, z - 5.2] : [s * rx * 1.02, y + 0.2, hc[2] + rz * 0.45];
      parts.push(paint(rod('glasses_arm', [s * (x + 2.3), y + 0.3, z - 0.2], side, 0.28), FRAME));
      parts.push(paint(rod('glasses_arm', side, h ? [s * (h.earX + 0.1), y + 0.3, h.earZ - 0.6] : [s * rx * 1.07, y - 0.2, hc[2] - 0.8], 0.28), FRAME));
    });
    parts.push(paint(rod('glasses_bridge', [-x + 2.2, y + 0.55, z], [x - 2.2, y + 0.55, z], 0.28), FRAME));
    return parts;
  }

  function shoes(f, color) {
    if (f.shoe) return [].concat(f.shoe(-1, color, '#f2f2f5'), f.shoe(1, color, '#f2f2f5'));
    const parts = [], len = f.H * 0.147;
    /* Same outline as the foot, a little roomier. */
    const lift = (part, offset) => {
      for (let i = 1; i < part.pos.length; i += 3) {
        const along = (part.pos[i + 1] + len * 0.30) / len;
        part.pos[i] += offset !== undefined ? offset : along < 0.5 ? 3.9 : lerp(3.9, 1.6, (along - 0.5) * 2);
      }
      return part;
    };
    [-1, 1].forEach(side => {
      const ax = f.legKeys[0].x * side;
      const last = [[-1, 2.6, 2.4], [len * 0.12, 4.5, 4.6], [len * 0.38, 4.7, 4.7], [len * 0.62, 5.4, 3.7], [len * 0.86, 5.5, 2.8], [len + 1.7, 3.2, 1.6]];
      parts.push(paint(lift(tube('shoe', [ax, 0, -len * 0.30], [0, 0, 1], [1, 0, 0], [0, 1, 0], last, 24)), color));
      parts.push(paint(lift(tube('sole', [ax, 0, -len * 0.30], [0, 0, 1], [1, 0, 0], [0, 1, 0],
        [[-1.3, 3, 0.9], [len * 0.12, 4.9, 1.1], [len * 0.38, 5.1, 1.1], [len * 0.62, 5.8, 1.1], [len * 0.86, 5.9, 1.1], [len + 2.1, 3.4, 0.8]], 24), 0.7), '#f2f2f5'));
      [0.55, 0.66, 0.77].forEach(t => {
        const yy = lerp(3.9, 1.6, (t - 0.5) * 2) + lerp(4.3, 3.0, (t - 0.5) * 3), zz = -len * 0.30 + len * t;
        parts.push(paint(rod('lace', [ax - 2.1, yy - 0.35, zz], [ax + 2.1, yy - 0.35, zz], 0.33), '#f2f2f5'));
      });
    });
    return parts;
  }

  function watchOn(f, color) {
    const t = 1 - 3.1 / f.L, here = f.armPoint(1, t), girth = f.armAt(t) + 0.45 * TAU;
    const band = [-1.4, 1.4].map(off => f.armRing(1, t, girth, 28).map(p => [p[0] + here.dir[0] * off, p[1] + here.dir[1] * off, p[2] + here.dir[2] * off]));
    const outer = band[0].map((p, i) => p.map((v, k) => (v + band[1][i][k]) / 2))
      .reduce((a, b) => (b[0] * here.u[0] + b[1] * here.u[1] + b[2] * here.u[2] > a[0] * here.u[0] + a[1] * here.u[1] + a[2] * here.u[2] ? b : a));
    /* The face lies flat on the arm: its thin side points away from the wrist. */
    const disc = (name, lift, depth, r, c) => {
      const part = ellipsoid(name, [0, 0, 0], depth, r, r * 0.96, 20, 12);
      for (let i = 0; i < part.pos.length; i += 3) {
        const [a, b, c_] = part.pos.slice(i, i + 3);
        for (let k = 0; k < 3; k++) part.pos[i + k] = outer[k] + here.u[k] * (lift + a) - here.dir[k] * b + here.v[k] * c_;
      }
      return paint(part, c);
    };
    return [paint(loft('watch_band', band, {}), '#2a2a30'), disc('watch_face', 0.25, 0.7, 2.2, color), disc('watch_dial', 0.75, 0.35, 1.55, '#f7f7f9')];
  }
  function watch(f, color) {
    if (f.armRing) return watchOn(f, color);
    const ax = f.axis(1), L = f.L, r = s => f.armAt(Math.min(1, s / L)) / TAU + 0.35;
    const on = (s, out) => [0, 1, 2].map(k => ax.origin[k] + ax.dir[k] * s + ax.u[k] * out);
    const s0 = L - 4.4, s1 = L - 1.8, mid = L - 3.1;
    return [
      paint(tube('watch_band', ax.origin, ax.dir, ax.u, ax.v, [[s0, r(s0), r(s0)], [s1, r(s1), r(s1)]], 28, true), '#2a2a30'),
      paint(ellipsoid('watch_face', on(mid, r(mid) + 0.25), 0.7, 2.2, 2.1, 20, 12), color),
      paint(ellipsoid('watch_dial', on(mid, r(mid) + 0.75), 0.35, 1.55, 1.5, 20, 12), '#f7f7f9')
    ];
  }
  /* On its own, for the picture card: a strap and a face looking at you. */
  function watchAlone(color) {
    return [
      paint(tube('strap', [0, -8, -0.6], [0, 1, 0], [1, 0, 0], [0, 0, 1], [[0, 1.9, 0.4], [2, 2.2, 0.5], [14, 2.2, 0.5], [16, 1.9, 0.4]], 20), '#2a2a30'),
      paint(ellipsoid('case', [0, 0, 0], 4.3, 4.3, 0.9, 32, 14), color),
      paint(ellipsoid('dial', [0, 0, 0.75], 3.4, 3.4, 0.45, 32, 12), '#f7f7f9'),
      paint(rod('hand', [0, 0, 1.35], [0, 2.5, 1.35], 0.24), '#2a2a30'),
      paint(rod('hand', [0, 0, 1.35], [1.8, 0.2, 1.35], 0.24), '#2a2a30'),
      paint(ellipsoid('crown', [4.6, 0, 0], 0.7, 0.9, 0.7, 10, 8), color)
    ];
  }

  WP.buildAccessory = function (id, shape, presentation, look, alone) {
    const a = WP.accessory(id), f = WP.frame(shape, presentation);
    look = look || WP.defaultAppearance(presentation);
    if (id === 'cap') return cap(f, look, a.color);
    if (id === 'glasses') return glasses(f, look, a.color);
    if (id === 'shoes') return shoes(f, a.color);
    return alone ? watchAlone(a.color) : watch(f, a.color);
  };
  /* Hair that would poke through a cap is shown cropped while the cap is on. */
  WP.lookWith = (look, extras) => extras.includes('cap') && ['Short', 'Curly'].includes(look.hair) ? Object.assign({}, look, { hair: 'Buzz' }) : look;

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
