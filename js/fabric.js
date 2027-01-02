/* What each garment looks like close up. The kind of garment says where its seams, stitching and pockets go;
   the cloth says what threads it has, how strong its creases are and how it shines. Drawn once in the browser.
   Everything is placed in centimetres on the flat garment: front half on the left, back half on the right,
   hem at the bottom. Jeans have four panels: front left, front right, back left, back right. */
(function (root) {
  'use strict';
  const WP = root.WP;

  const steady = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  /* The raised and sunken places of the cloth, in cm. */
  function relief(w, h, res) {
    const at = new Float32Array(res * res), kx = res / w, ky = res / h;
    const each = (x0, x1, y0, y1, fn) => {
      for (let r = Math.max(0, Math.floor((h - y1) * ky)); r <= Math.min(res - 1, Math.ceil((h - y0) * ky)); r++)
        for (let c = Math.max(0, Math.floor(x0 * kx)); c <= Math.min(res - 1, Math.ceil(x1 * kx)); c++) at[r * res + c] += fn((c + 0.5) / kx, h - (r + 0.5) / ky);
    };
    return {
      /* a soft ridge from one point to another, bent sideways by `bow`, fading out at both ends */
      fold(x0, y0, x1, y1, wide, high, bow) {
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, pad = wide * 3 + Math.abs(bow || 0);
        each(Math.min(x0, x1) - pad, Math.max(x0, x1) + pad, Math.min(y0, y1) - pad, Math.max(y0, y1) + pad, (x, y) => {
          const t = ((x - x0) * dx + (y - y0) * dy) / (l * l);
          if (t <= 0 || t >= 1) return 0;
          const side = ((x - x0) * dy - (y - y0) * dx) / l - (bow || 0) * 4 * t * (1 - t), s = side / wide, fade = Math.sin(Math.PI * t);
          return high * Math.exp(-s * s) * fade;
        });
      },
      /* a stitched seam: a narrow groove */
      seam(x0, y0, x1, y1, wide, deep) {
        const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, pad = wide * 3;
        each(Math.min(x0, x1) - pad, Math.max(x0, x1) + pad, Math.min(y0, y1) - pad, Math.max(y0, y1) + pad, (x, y) => {
          const t = ((x - x0) * dx + (y - y0) * dy) / (l * l), s = ((x - x0) * dy - (y - y0) * dx) / l / wide;
          return t < 0 || t > 1 ? 0 : -deep * Math.exp(-s * s);
        });
      },
      all(fn) { each(0, w, 0, h, fn); },
      /* the folds on a photographed side are in the photo already */
      calm(half, left) { each(half * w / 2, (half + 1) * w / 2, 0, h, () => 0); for (let r = 0; r < res; r++) for (let i = half * res / 2; i < (half + 1) * res / 2; i++) at[r * res + i] *= left; },
      dent(x, y, wide, deep) { each(x - wide * 1.6, x + wide * 1.6, y - wide * 1.6, y + wide * 1.6, (a, b) => -deep * Math.exp(-((a - x) ** 2 + (b - y) ** 2) / (wide * wide * 0.5))); },
      picture() {
        const c = document.createElement('canvas'); c.width = c.height = res;
        const g = c.getContext('2d'), img = g.createImageData(res, res), d = img.data;
        for (let r = 0; r < res; r++) for (let i = 0; i < res; i++) {
          const a = at[r * res + Math.max(0, i - 1)], b = at[r * res + Math.min(res - 1, i + 1)], u = at[Math.max(0, r - 1) * res + i], v = at[Math.min(res - 1, r + 1) * res + i];
          const nx = -(b - a) / 2 * kx, ny = -(u - v) / 2 * ky, l = Math.hypot(nx, ny, 1), o = (r * res + i) * 4;
          d[o] = (nx / l * 0.5 + 0.5) * 255; d[o + 1] = (ny / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        return c;
      }
    };
  }
  /* The colour of the cloth, with helpers that draw in centimetres from the hem up. `colour` is a colour, or cloth
     taken from a photo (see photo.js): a tile of WP.TILE cm that is laid side by side. */
  function dye(w, h, res, colour, grain, cross) {
    const c = document.createElement('canvas'); c.width = c.height = res;
    const g = c.getContext('2d'), next = steady(7), tile = colour.tile;
    if (tile) {   /* a check lies as on the photo: `at` is what belongs on the middle of the front, at the hem */
      const [cm, rise] = colour.size || [WP.TILE, WP.TILE], [x0, y0] = colour.size ? [w / 4 - colour.at[0], colour.at[1]] : [0, 0], p = g.createPattern(tile, 'repeat');
      p.setTransform(new DOMMatrix([cm / tile.width * res / w, 0, 0, rise / tile.height * res / h, x0 * res / w, res - y0 * res / h]));
      g.imageSmoothingQuality = 'high'; g.fillStyle = p; g.fillRect(0, 0, res, res);
    }
    else { g.fillStyle = colour; g.fillRect(0, 0, res, res); }
    if (tile) { grain *= 0.3; cross = null; }   /* a photo shows its own threads */
    const img = g.getImageData(0, 0, res, res), d = img.data;
    for (let r = 0; r < res; r++) for (let i = 0; i < res; i++) {
      const o = (r * res + i) * 4, k = 1 + (next() - 0.5) * grain + (cross ? cross(i, r) : 0);
      d[o] *= k; d[o + 1] *= k; d[o + 2] *= k;
    }
    g.putImageData(img, 0, 0);
    g.setTransform(res / w, 0, 0, -res / h, 0, res); g.lineCap = 'round';
    const path = pts => { g.beginPath(); pts.forEach((p, i) => (p.length === 4 ? g.quadraticCurveTo(...p) : i ? g.lineTo(...p) : g.moveTo(...p))); };
    return {
      line(pts, wide, style, dash) { path(pts); g.lineWidth = wide; g.strokeStyle = style; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); },
      patch(pts, style) { path(pts); g.closePath(); g.fillStyle = style; g.fill(); },
      glow(x, y, rx, ry, style, strength) {
        g.save(); g.translate(x, y); g.scale(rx, ry);
        const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, style + strength + ')'); s.addColorStop(1, style + '0)');
        g.fillStyle = s; g.fillRect(-1, -1, 2, 2); g.restore();
      },
      /* a whole side from a photo, over what was drawn there */
      side(img, half) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(img, half * res / 2, 0, res / 2, res); g.restore(); },
      picture: () => c
    };
  }

  const DARK = 'rgba(10,14,28,', LIGHT = 'rgba(255,255,255,';
  /* The threads of each weave, as a small change in brightness per point of the picture. */
  const THREADS = {
    check: (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 0.022 : -0.022,
    twill: (x, y) => (x + y) % 4 < 2 ? 0.035 : -0.035,
    finetwill: (x, y) => (x + 2 * y) % 6 < 3 ? 0.022 : -0.022,
    fine: (x, y) => (x + y) % 2 ? 0.012 : -0.012,
    slub: (() => { const next = steady(97), across = Float32Array.from({ length: 1024 }, () => next() - 0.5), down = Float32Array.from({ length: 1024 }, () => next() - 0.5); return (x, y) => across[(y + (x >> 6) * 37) & 1023] * 0.1 + down[(x + (y >> 6) * 53) & 1023] * 0.1; })()
  };
  /* Cloth with a surface of its own: rows of knitted stitches, or the grain of leather. */
  function surface(r, w, h, c) {
    if (c.weave === 'knit') r.all((x, y) => { const row = y / 0.62, col = x / 0.8, v = Math.abs((col % 1) - 0.5) * 2; return 0.05 * Math.cos(Math.PI * v) + 0.035 * Math.cos((row + v * 0.8) * Math.PI * 2); });
    if (c.weave === 'pebble') { const next = steady(61); for (let i = 0; i < w * h * 0.5; i++) r.dent(next() * w, next() * h, 0.28 + next() * 0.4, 0.02 + next() * 0.03); }
  }
  const paper = (w, h, colour, c, small) => {
    const r = relief(w, h, small ? 256 : c.weave === 'knit' ? 1024 : 512), d = dye(w, h, small ? 512 : 1024, colour, c.grain, THREADS[c.weave]);
    surface(r, w, h, c);
    return [d, r];
  };

  /* The large folds are in the cloth itself (see drape.js); these are the small ones that are too fine for it.
     They run from under each arm and up from the hem. `half` is the width of front or back. */
  const FINE = 0.3;
  function hang(r, half, h, seed, c) {
    const next = steady(seed), pit = h * 0.66, strong = c.fold * FINE, wide = c.wide * 0.8;
    [0, half].forEach((x, back) => {
      [[1, 0], [half - 1, 1]].forEach(([from, right]) => {
        const to = d => x + (right ? half - d : d);
        r.fold(to(1.5), pit + 3, to(15 + next() * 4), pit - 13 - next() * 4, 1.5 * wide, 0.42 * strong, right ? -1.5 : 1.5);
        r.fold(to(1), pit - 3, to(12 + next() * 4), pit - 22, 1.7 * wide, 0.34 * strong, right ? -1.5 : 1.5);
        r.fold(to(4), pit + 9, to(13), pit - 1, 1.2 * wide, 0.26 * strong, right ? 1 : -1);
        r.fold(to(1), pit - 12, to(9), h * 0.2, 1.8 * wide, 0.28 * strong, right ? -1 : 1);
      });
      for (let i = 0; i < 6; i++) { const a = x + half * (0.1 + 0.16 * i + 0.05 * next()); r.fold(a, -6, a + (next() - 0.5) * 7, h * (0.28 + 0.2 * next()), (1.5 + next()) * wide, (0.24 + 0.2 * next()) * strong, (next() - 0.5) * 3); }
    });
    creases(r, half * 2, h, seed + 1, c);
  }
  /* Linen is never quite smooth: many short creases in every direction. Shirt cotton has some, polyester and wool none. */
  function creases(r, w, h, seed, c) {
    const much = Math.min(1.2, (c.crease - 0.012) / 0.028), next = steady(seed); if (!(much > 0)) return;
    for (let i = 0; i < w * h / 60 * much; i++) { const x = next() * w, y = next() * h, a = next() * Math.PI, l = 3 + next() * 6; r.fold(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.35 + next() * 0.3, (next() - 0.35) * (0.08 + 0.06 * much), next() * 2 - 1); }
  }
  const sideSeams = (c, r, w, h, strength) => [0, w / 2, w].forEach(x => { c.line([[x, 0], [x, h]], 0.35, DARK + strength); r.seam(x, 0, x, h, 0.3, 0.08); });
  const stitched = (c, r, w, y, gap) => [y, y + gap].forEach(v => { r.seam(0, v, w, v, 0.22, 0.055); c.line([[0, v], [w, v]], 0.13, DARK + '.22)', [0.35, 0.18]); });
  /* Ribbing at the hem and the cuffs of knitted clothes */
  const ribs = (c, r, w, y0, y1, step) => { for (let x = step / 2; x < w; x += step) { r.seam(x, y0, x, y1, step * 0.24, step * 0.13); c.line([[x, y0], [x, y1]], step * 0.3, DARK + '.13)'); } c.line([[0, y1], [w, y1]], 0.3, DARK + '.2)'); r.seam(0, y1, w, y1, 0.4, 0.14); };

  /* Creases of a long sleeve: round the elbow, and running down to the wrist. */
  function elbow(r, h, c) {
    const next = steady(31), at = h / 2, strong = c.fold * FINE, wide = c.wide;
    for (let i = 0; i < 6; i++) { const y = at - 9 + i * 3.6, left = i % 2; r.fold(left ? 0 : 15, y, left ? 23 : 38, y + (left ? 5 : -5) + next() * 2, 1.35 * wide, (0.3 + next() * 0.14) * strong, 1.5 - next() * 3); }
    for (let i = 0; i < 6; i++) { const x = 3 + i * 6; r.fold(x, 5, x + next() * 6 - 3, 17 + next() * 6, 0.9 * wide, (0.24 + next() * 0.14) * strong, next() * 2 - 1); r.fold(x + 2, h - 18, x + next() * 8 - 4, h - 2, 1.3 * wide, (0.2 + next() * 0.14) * strong, next() * 2 - 1); }
    creases(r, 38, h, 33, c);
  }
  const longSleeve = (colour, cloth, h, ribbed) => {
    const w = 38, [c, r] = paper(w, h, colour, cloth, true);
    elbow(r, h, cloth);
    c.line([[0, 0], [0, h]], 0.5, DARK + '.2)'); c.line([[w, 0], [w, h]], 0.5, DARK + '.2)');
    if (ribbed) ribs(c, r, w, 0, 6, 1);
    return [c, r];
  };
  const shortSleeve = (colour, cloth) => {
    const w = 38, h = 24, [c, r] = paper(w, h, colour, cloth, true), next = steady(5);
    for (let i = 0; i < 7; i++) { const x = 2 + i * 5.4; r.fold(x, 1 + next() * 4, x + 5 - next() * 10, 15 + next() * 6, 1.1 * cloth.wide, (0.2 + next() * 0.16) * cloth.fold * FINE, next() * 2 - 1); }
    creases(r, w, h, 35, cloth);
    stitched(c, r, w, 1.8, 0.6);
    return [c, r];
  };
  const sleeve = (colour, cloth, long, h) => long ? longSleeve(colour, cloth, h) : shortSleeve(colour, cloth);
  const plainTop = (colour, cloth, h) => {
    const w = 108, [c, r] = paper(w, h, colour, cloth);
    hang(r, 54, h, 11, cloth); stitched(c, r, w, 2.2, 0.7);
    [0, 54, 108].forEach(x => { c.line([[x, 0], [x, h]], 0.35, DARK + '.16)'); r.seam(x, 0, x, h, 0.3, 0.07); });
    return [c, r];
  };
  /* One leg after another: front left, front right, back left, back right. */
  const legs = (colour, cloth, h, draw) => {
    const p = 28, w = p * 4, [c, r] = paper(w, h, colour, cloth), next = steady(53), wide = cloth.wide, k = cloth.fold;
    for (let i = 0; i < 4; i++) {
      const x = p * i, back = i > 1;
      c.line([[x, 0], [x, h]], 0.6, DARK + '.28)'); c.line([[x + p, 0], [x + p, h]], 0.45, DARK + '.28)'); r.seam(x, 0, x, h, 0.35, 0.1); r.seam(x + p, 0, x + p, h, 0.35, 0.1);
      draw(c, r, x, back, i, next, p, wide, k);
    }
    creases(r, w, h, 57, cloth);
    return [c, r];
  };
  /* long folds that fall from the seat, and a few across the back of the knee */
  const legFolds = (r, x, h, back, next, p, wide, k) => {
    for (let i = 0; i < 4; i++) { const a = x + 4 + i * 6.5 + next() * 2; r.fold(a, -4, a + (next() - 0.5) * 4, h * (0.42 + 0.25 * next()), (1.4 + next()) * wide, (0.2 + 0.14 * next()) * k, (next() - 0.5) * 2); }
    if (back) for (let i = 0; i < 3; i++) { const y = h * 0.42 + i * 3.2; r.fold(x + 3, y, x + p - 4, y + next() * 4 - 2, 1 * wide, 0.22 * k, 1.4 - next() * 2.8); }
    else for (let i = 0; i < 3; i++) r.fold(x + p - 1, h * 0.76 + i * 1.5, x + 6 + next() * 4, h * 0.73 + i * 5, 1 * wide, 0.22 * k, 1.2);
  };

  /* Collar, cuffs and bands in the cloth of the rest. */
  const plainCloth = (colour, cloth) => paper(40, 20, colour, cloth, true);

  const DRAW = {
    tee: { body: (colour, cloth) => plainTop(colour, cloth, 72), sleeve },
    longtee: { body: (colour, cloth) => plainTop(colour, cloth, 72), sleeve },
    vest: { body: (colour, cloth) => plainTop(colour, cloth, 72) },
    sweater: {
      body(colour, cloth) {
        const w = 108, h = 70, [c, r] = paper(w, h, colour, cloth);
        hang(r, 54, h, 17, cloth); ribs(c, r, w, 0, 6.5, 1.15);
        sideSeams(c, r, w, h, '.12)');
        return [c, r];
      },
      sleeve: (colour, cloth, long, h) => long ? longSleeve(colour, cloth, h, true) : shortSleeve(colour, cloth)
    },
    kurta: {   /* long and plain: no pocket, a narrow turned-up edge */
      body(colour, cloth) {
        const w = 112, h = 104, [c, r] = paper(w, h, colour, cloth);
        hang(r, 56, h, 37, cloth); stitched(c, r, w, 2.4, 0.5); sideSeams(c, r, w, h, '.2)');
        c.line([[56, 92], [112, 92]], 0.28, DARK + '.2)'); r.seam(56, 92, 112, 92, 0.3, 0.1);
        return [c, r];
      },
      sleeve: (colour, cloth, long, h) => { const s = sleeve(colour, cloth, long, h); if (long) stitched(s[0], s[1], 38, 2.4, 0.5); return s; }
    },
    jacket: {
      body(colour, cloth) {
        const w = 112, h = 74, [c, r] = paper(w, h, colour, cloth);
        hang(r, 56, h, 29, cloth); stitched(c, r, w, 3.4, 0.5); sideSeams(c, r, w, h, '.26)');
        /* a slanted pocket on each side, and a seam across the shoulders */
        [[8, 14], [48, 42]].forEach(([a, b]) => { const q = [[a, 13], [b, 28]]; c.line(q, 1.5, DARK + '.14)'); c.line(q, 0.34, DARK + '.5)'); r.seam(...q[0], ...q[1], 0.5, 0.24); });
        c.line([[56, 62], [112, 62]], 0.32, DARK + '.3)'); r.seam(56, 62, 112, 62, 0.35, 0.12);
        [[4, 60, 52, 60]].forEach(q => { c.line([[q[0], q[1]], [q[2], q[3]]], 0.26, DARK + '.2)'); r.seam(...q, 0.3, 0.1); });
        return [c, r];
      },
      sleeve: (colour, cloth, long, h) => { const s = longSleeve(colour, cloth, h); if (long) stitched(s[0], s[1], 38, 3, 0.5); return s; }
    },
    shirt: {
      body(colour, cloth) {
        const w = 108, h = 76, [c, r] = paper(w, h, colour, cloth);
        hang(r, 54, h, 23, cloth);
        c.line([[0, 1], [w, 1]], 0.12, DARK + '.2)', [0.3, 0.15]);
        sideSeams(c, r, w, h, '.2)');
        /* pocket on the wearer's left */
        const p = [[34, 58], [34, 47], [39.5, 44.8], [45, 47], [45, 58]];
        c.line(p.concat([[34, 58]]), 0.32, DARK + '.24)'); c.line([[34, 56], [45, 56]], 0.12, DARK + '.24)', [0.3, 0.15]);
        c.line([[34.45, 57.8], [34.45, 47.3], [39.5, 45.3], [44.55, 47.3], [44.55, 57.8]], 0.12, LIGHT + '.35)', [0.3, 0.15]);
        for (let i = 0; i < p.length - 1; i++) r.seam(...p[i], ...p[i + 1], 0.3, 0.12);
        r.seam(34, 58, 45, 58, 0.35, 0.16);
        /* yoke and pleat on the back */
        c.line([[54, 64], [108, 64]], 0.32, DARK + '.24)'); c.line([[54, 63.4], [108, 63.4]], 0.12, LIGHT + '.3)', [0.3, 0.15]); r.seam(54, 64, 108, 64, 0.35, 0.12);
        [79.4, 82.6].forEach(x => { c.line([[x, 64], [x, 40]], 0.2, DARK + '.14)'); r.fold(x, 64, x, 22, 0.7, 0.22, 0); });
        return [c, r];
      },
      sleeve
    },
    dress: {
      body(colour, cloth) {
        const w = 104, h = 98, [c, r] = paper(w, h, colour, cloth), next = steady(41), k = cloth.fold, wide = cloth.wide;
        [0, 52].forEach((x, back) => {
          for (let i = 0; i < 7; i++) { const a = x + 4 + i * 7.3 + next() * 2; r.fold(a, -14, a + (next() - 0.5) * 5, 34 + next() * 18, (1.9 + next()) * wide, (0.36 + next() * 0.3) * k, (next() - 0.5) * 3); }
          [[1, 1], [51, -1]].forEach(([from, way]) => { r.fold(x + from, 73, x + from + way * 13, 66, 1.4 * wide, 0.26 * k, 1.2 * way); r.fold(x + from, 58, x + from + way * 15, 53, 1.2 * wide, 0.24 * k, -1 * way); r.fold(x + from, 54, x + from + way * 12, 47, 1.2 * wide, 0.2 * k, -1 * way); });
          /* darts at the waist */
          [17, 35].forEach(a => { c.line([[x + a, 46], [x + a, 66]], 0.2, DARK + '.22)'); r.seam(x + a, 46, x + a, 66, 0.28, 0.09); });
          if (back) { c.line([[x + 26, 98], [x + 26, 42]], 0.28, DARK + '.3)'); r.seam(x + 26, 98, x + 26, 42, 0.3, 0.1); }
        });
        sideSeams(c, r, w, h, '.2)');
        c.line([[0, 2.6], [w, 2.6]], 0.13, DARK + '.24)', [0.35, 0.2]); r.seam(0, 2.6, w, 2.6, 0.24, 0.06);
        creases(r, w, h, 43, cloth);
        return [c, r];
      },
      sleeve
    },
    skirt: {
      body(colour, cloth) {
        const w = 108, h = 58, [c, r] = paper(w, h, colour, cloth), next = steady(47), k = cloth.fold, wide = cloth.wide;
        [0, 54].forEach((x, back) => {
          for (let i = 0; i < 7; i++) { const a = x + 5 + i * 7.2 + next() * 2; r.fold(a, -10, a + (next() - 0.5) * 4, h * (0.5 + next() * 0.3), (1.6 + next()) * wide, (0.24 + next() * 0.2) * k, (next() - 0.5) * 2.4); }
          [17, 37].forEach(a => { c.line([[x + a, h], [x + a, h - 11]], 0.2, DARK + '.22)'); r.seam(x + a, h, x + a, h - 11, 0.28, 0.09); });
          if (back) { c.line([[x + 27, h], [x + 27, h - 20]], 0.28, DARK + '.3)'); r.seam(x + 27, h, x + 27, h - 20, 0.3, 0.1); }
        });
        sideSeams(c, r, w, h, '.2)'); stitched(c, r, w, 2.4, 0.4); creases(r, w, h, 49, cloth);
        return [c, r];
      }
    },
    trousers: {
      body: (colour, cloth) => legs(colour, cloth, 104, (c, r, x, back, i, next, p, wide, k) => {
        legFolds(r, x, 104, back, next, p, wide, k);
        /* pressed crease down the middle of the leg, in cloth that holds one */
        if (cloth.fold < 1.2 && cloth.stretch < 0.09 && cloth.crease < 0.03) { const m = x + p * 0.5; r.fold(m, -6, m, back ? 100 : 92, 0.45, 0.24, 0); c.line([[m, 0], [m, 88]], 0.16, LIGHT + '.10)'); c.line([[m + 0.25, 0], [m + 0.25, 88]], 0.16, DARK + '.10)'); }
        if (!back) { const q = [[x + 9, 104], [x + 1, 87]]; c.line(q, 0.34, DARK + '.36)'); r.seam(...q[0], ...q[1], 0.35, 0.16); if (!i) c.line([[x + p - 3.4, 104], [x + p - 3.4, 92], [x + p - 3.2, 87, x + p - 0.4, 85.5]], 0.15, DARK + '.24)'); }
        else { const q = [[x + 8, 90], [x + 21, 90.6]]; c.line(q, 0.4, DARK + '.42)'); r.seam(...q[0], ...q[1], 0.35, 0.18); c.line([[x + 14.5, 104], [x + 14.5, 94]], 0.2, DARK + '.24)'); }
        c.line([[x, 3.6], [x + p, 3.6]], 0.12, DARK + '.12)');
      })
    },
    leggings: {
      body: (colour, cloth) => legs(colour, cloth, 100, (c, r, x, back, i, next, p, wide, k) => {
        for (let n = 0; n < 4; n++) { const y = 3 + n * 2.6; r.fold(x + (n % 2 ? 2 : 6), y, x + (n % 2 ? 20 : 26), y + next() * 2 - 1, 0.7, 0.14 * k, 1 - next() * 2); }
        for (let n = 0; n < 3; n++) { const y = 42 + n * 3; r.fold(x + 3, y, x + p - 4, y + next() * 3 - 1.5, 0.8, 0.18 * k, 1.2 - next() * 2.4); }
        stitched(c, r, 112, 1.4, 0.5);
      })
    },
    shorts: {
      body: (colour, cloth) => legs(colour, cloth, 46, (c, r, x, back, i, next, p, wide, k) => {
        for (let n = 0; n < 4; n++) { const a = x + 4 + n * 6.5 + next() * 2; r.fold(a, -3, a + (next() - 0.5) * 4, 20 + next() * 10, (1.2 + next()) * wide, (0.2 + 0.14 * next()) * k, (next() - 0.5) * 2); }
        c.line([[x, 2.4], [x + p, 2.4]], 0.13, DARK + '.26)', [0.35, 0.2]); r.seam(x, 2.4, x + p, 2.4, 0.24, 0.08);
        if (!back) { const q = [[x + 10, 46], [x + 1, 30]]; c.line(q, 0.34, DARK + '.36)'); r.seam(...q[0], ...q[1], 0.35, 0.16); if (!i) c.line([[x + p - 3.4, 46], [x + p - 3.4, 34], [x + p - 3.2, 29, x + p - 0.4, 27.5]], 0.15, DARK + '.24)'); }
        else { const q = [[x + 7, 34], [x + 7, 21], [x + 20, 21], [x + 20, 34.5]]; c.line(q.concat([q[0]]), 0.3, DARK + '.3)'); for (let e = 0; e < 4; e++) r.seam(...q[e], ...q[(e + 1) % 4], 0.3, 0.13); }
      })
    },
    jeans: {
      body(colour, cloth) {
        const p = 28, w = p * 4, h = 104, top = 100, next = steady(53), [c, r] = paper(w, h, colour, cloth);
        const thread = 'rgba(214,212,204,.72)', dash = [0.42, 0.2];
        for (let i = 0; i < 4; i++) {
          const x = p * i, back = i > 1;
          /* worn lighter where denim rubs */
          if (cloth.weave === 'twill') c.glow(x + p * 0.46, back ? 84 : 66, 11, back ? 15 : 24, 'rgba(178,198,228,', back ? '.2' : '.26'); if (cloth.weave === 'twill' && !back) c.glow(x + p * 0.46, 42, 9, 12, 'rgba(178,198,228,', '.2');
          /* outer seam, inner seam, hem */
          c.line([[x, 0], [x, top]], 0.7, DARK + '.35)'); c.line([[x + p, 0], [x + p, top]], 0.5, DARK + '.35)'); r.seam(x, 0, x, h, 0.4, 0.14); r.seam(x + p, 0, x + p, h, 0.4, 0.12);
          c.line([[x + p - 0.7, 0], [x + p - 0.7, top]], 0.14, thread, dash);
          c.line([[x, 1.7], [x + p, 1.7]], 0.16, thread, dash); r.seam(x, 1.9, x + p, 1.9, 0.3, 0.12);
          /* creases: ankle, knee, top of the leg */
          for (let k = 0; k < 4; k++) { const y = 4 + k * 2.6; r.fold(x + (k % 2 ? 0 : 7), y, x + (k % 2 ? 20 : 28), y + next() * 3 - 1.5, 0.75, 0.24 + next() * 0.12, 1.4 - next() * 2.8); }
          for (let k = 0; k < (back ? 6 : 4); k++) { const y = 36 + k * 2.9; r.fold(x + 1 + next() * 5, y, x + 27 - next() * 6, y + next() * 5 - 2.5, 0.85, (back ? 0.34 : 0.2) + next() * 0.12, 1.6 - next() * 3.2); }
          if (back) { for (let k = 0; k < 3; k++) r.fold(x + 5, 69 - k * 3, x + 28, 73 - k * 2.4, 0.9, 0.28 - k * 0.05, 1.5); }
          else for (let k = 0; k < 5; k++) {   /* fan of creases from the crotch */
            const y = 70 + k * 3.2, a = [x + 27, 74 + k * 1.2], b = [x + 5 + next() * 4, y + (k - 1.5) * 2.4];
            r.fold(a[0], a[1], b[0], b[1], 0.85, 0.26 + next() * 0.1, 1.2); c.line([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 1.2, b[0], b[1]]], 0.9, 'rgba(190,208,234,.1)');
          }
          for (let k = 0; k < 3; k++) { const y = 52 + k * 5; r.fold(x + 26, y, x + 8 + next() * 5, y + 7, 1.3, 0.16, 1); }
          if (!back) {   /* front pocket */
            const q = [[x + 14.5, top], [x + 13, top - 9.5, x + 0.2, top - 10.5]];
            c.patch([[x, top - 10.5], [x, top], ...q], DARK + '.13)'); c.line(q, 0.4, DARK + '.42)');
            [0.8, 1.35].forEach(o => c.line([[x + 14.5 + o, top], [x + 13 + o, top - 9.5 - o, x + 0.2, top - 10.5 - o]], 0.15, thread, dash));
            r.seam(x + 14.3, top, x + 12, top - 5.5, 0.35, 0.16); r.seam(x + 12, top - 5.5, x + 7, top - 9, 0.35, 0.16); r.seam(x + 7, top - 9, x, top - 10.5, 0.35, 0.16);
            if (!i) [[4.2, 0], [4.8, 0.5]].forEach(([d, o]) => c.line([[x + p - d, top], [x + p - d, top - 11], [x + p - d, top - 17 - o, x + p - 0.6, top - 18.5 - o]], 0.15, thread, dash));
          } else {   /* yoke and back pocket */
            c.line([[x, top - 5], [x + p, top - 8.5]], 0.4, DARK + '.4)'); [0.55, 1.1].forEach(o => c.line([[x, top - 5 - o], [x + p, top - 8.5 - o]], 0.15, thread, dash)); r.seam(x, top - 5, x + p, top - 8.5, 0.35, 0.14);
            const t = top - 11, q = [[x + 6.5, t], [x + 7.2, t - 13], [x + 13.8, t - 16.5], [x + 20.4, t - 14], [x + 21, t - 1.2]];
            c.patch(q, 'rgba(178,198,228,.07)'); c.line(q.concat([q[0]]), 0.42, DARK + '.42)');
            const n = q.map(([a, b]) => [x + 13.8 + (a - x - 13.8) * 0.91, t - 8 + (b - t + 8) * 0.92]); c.line(n, 0.15, thread, dash); c.line([[x + 6.9, t - 1.6], [x + 20.8, t - 2.7]], 0.15, thread, dash);
            for (let k = 0; k < q.length; k++) r.seam(...q[k], ...q[(k + 1) % q.length], 0.38, 0.18);
          }
        }
        return [c, r];
      }
    }
  };

  /* Pictures are kept, the ones used last at the end; when there are many, the oldest leave the graphics card. */
  const ready = new Map(), MOST = 40;
  function keep(key, make) {
    const had = ready.get(key);
    if (had) { ready.delete(key); ready.set(key, had); return had; }
    const made = make();
    ready.set(key, made);
    if (ready.size > MOST) { const [old, x] = ready.entries().next().value; ready.delete(old); x.dispose(); }
    return made;
  }
  /* The material for one part of a garment. In the fit map the folds stay but the zone's colour shows. */
  WP.fabric = function (THREE, fabric, sharp) {
    const { kind, colour, painted, hard, panel, long } = fabric, cloth = WP.cloth(fabric.cloth), draw = !hard && (panel === 'cloth' ? plainCloth : (DRAW[kind] || DRAW.tee)[panel]);
    const photo = (!painted && draw && fabric.photo && WP.PHOTOS && WP.PHOTOS.get(fabric.photo)) || null, sides = photo && panel === 'body' ? [photo.front, photo.back] : [null, null], from = photo ? fabric.photo : '';
    return keep(['cloth', kind, cloth.id, panel, painted || hard ? '' : colour, painted, hard, long, from].join('/'), () => {
      const look = { vertexColors: true, roughness: hard ? 0.35 : cloth.rough, metalness: 0, side: THREE.DoubleSide };
      if (draw) {
        const both = [], drawn = () => {
          if (!both.length) { both.push(...draw(photo || colour, cloth, long, panel === 'sleeve' ? 62 : 0)); sides.forEach((img, half) => { if (img) { both[0].side(img, half); both[1].calm(half, 0.25); } }); }
          return both;
        };
        const picture = (key, i) => keep(key, () => { const t = new THREE.CanvasTexture(drawn()[i].picture()); t.anisotropy = sharp; return t; });
        if (!painted) look.map = picture(['dye', kind, cloth.id, panel, long, colour, from].join('/'), 0);
        look.normalMap = picture(['folds', kind, cloth.id, panel, long, sides.some(Boolean) ? from : ''].join('/'), 1); look.normalScale = new THREE.Vector2(1, 1);
      }
      return new THREE.MeshStandardMaterial(look);
    });
  };
})(window);
