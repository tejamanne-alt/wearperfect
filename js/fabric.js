/* What each fabric looks like: threads, seams, stitching and soft folds, drawn once in the browser.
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
  /* The colour of the cloth, with helpers that draw in centimetres from the hem up. */
  function dye(w, h, res, colour, grain, cross) {
    const c = document.createElement('canvas'); c.width = c.height = res;
    const g = c.getContext('2d'), next = steady(7);
    g.fillStyle = colour; g.fillRect(0, 0, res, res);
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
      picture: () => c
    };
  }

  const DARK = 'rgba(10,14,28,', LIGHT = 'rgba(255,255,255,';
  /* Folds that run from under each arm, and those a loose hem makes. `half` is the width of front or back. */
  function hang(r, half, h, seed, strong) {
    const next = steady(seed), pit = h * 0.66;
    [0, half].forEach((x, back) => {
      [[1, 0], [half - 1, 1]].forEach(([from, right]) => {
        const to = d => x + (right ? half - d : d);
        r.fold(to(1.5), pit + 3, to(15 + next() * 4), pit - 13 - next() * 4, 1.5, 0.42 * strong, right ? -1.5 : 1.5);
        r.fold(to(1), pit - 3, to(12 + next() * 4), pit - 22, 1.7, 0.34 * strong, right ? -1.5 : 1.5);
        r.fold(to(4), pit + 9, to(13), pit - 1, 1.2, 0.26 * strong, right ? 1 : -1);
        r.fold(to(1), pit - 12, to(9), h * 0.2, 1.8, 0.28 * strong, right ? -1 : 1);
      });
      for (let i = 0; i < 6; i++) { const a = x + half * (0.1 + 0.16 * i + 0.05 * next()); r.fold(a, -6, a + (next() - 0.5) * 7, h * (0.28 + 0.2 * next()), 1.5 + next(), (0.24 + 0.2 * next()) * strong, (next() - 0.5) * 3); }
      if (back) for (let i = 0; i < 4; i++) { const y = h * (0.3 + i * 0.05); r.fold(x + half * 0.22 + next() * 4, y, x + half * 0.78 - next() * 4, y + (next() - 0.5) * 3, 1, 0.28 * strong, -1.5 - next() * 1.5); }
    });
  }
  const DRAW = {
    tee: {
      body(colour) {
        const w = 108, h = 72, r = relief(w, h, 512), c = dye(w, h, 1024, colour, 0.055);
        hang(r, 54, h, 11, 1);
        r.seam(0, 2.2, w, 2.2, 0.22, 0.06); r.seam(0, 2.9, w, 2.9, 0.22, 0.05);
        [2.2, 2.9].forEach(y => c.line([[0, y], [w, y]], 0.13, DARK + '.22)', [0.35, 0.18]));
        [0, 54, 108].forEach(x => { c.line([[x, 0], [x, h]], 0.35, DARK + '.16)'); r.seam(x, 0, x, h, 0.3, 0.07); });
        return [c, r];
      },
      sleeve(colour) {
        const w = 38, h = 24, r = relief(w, h, 256), c = dye(w, h, 512, colour, 0.055), next = steady(5);
        for (let i = 0; i < 7; i++) { const x = 2 + i * 5.4; r.fold(x, 1 + next() * 4, x + 5 - next() * 10, 15 + next() * 6, 1.1, 0.2 + next() * 0.16, next() * 2 - 1); }
        [1.8, 2.4].forEach(y => { c.line([[0, y], [w, y]], 0.13, DARK + '.22)', [0.35, 0.18]); r.seam(0, y, w, y, 0.2, 0.05); });
        return [c, r];
      }
    },
    oxford: {
      body(colour) {
        const w = 108, h = 76, r = relief(w, h, 512), c = dye(w, h, 1024, colour, 0.05, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 0.022 : -0.022);
        hang(r, 54, h, 23, 1.15);
        [1].forEach(y => { c.line([[0, y], [w, y]], 0.12, DARK + '.2)', [0.3, 0.15]); });
        [0, 54, 108].forEach(x => { c.line([[x, 0], [x, h]], 0.35, DARK + '.2)'); r.seam(x, 0, x, h, 0.3, 0.08); });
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
      sleeve(colour) {
        const w = 38, h = 62, r = relief(w, h, 256), c = dye(w, h, 512, colour, 0.05, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 0.022 : -0.022), next = steady(31);
        const elbow = 31;
        for (let i = 0; i < 6; i++) { const y = elbow - 9 + i * 3.6, left = i % 2; r.fold(left ? 0 : 15, y, left ? 23 : 38, y + (left ? 5 : -5) + next() * 2, 1.35, 0.3 + next() * 0.14, 1.5 - next() * 3); }
        for (let i = 0; i < 6; i++) { const x = 3 + i * 6; r.fold(x, 5, x + next() * 6 - 3, 17 + next() * 6, 0.9, 0.24 + next() * 0.14, next() * 2 - 1); r.fold(x + 2, 44, x + next() * 8 - 4, 60, 1.3, 0.2 + next() * 0.14, next() * 2 - 1); }
        c.line([[0, 0], [0, h]], 0.5, DARK + '.2)'); c.line([[w, 0], [w, h]], 0.5, DARK + '.2)');
        return [c, r];
      }
    },
    dress: {
      body(colour) {
        const w = 104, h = 98, r = relief(w, h, 512), c = dye(w, h, 1024, colour, 0.045), next = steady(41);
        [0, 52].forEach((x, back) => {
          for (let i = 0; i < 7; i++) { const a = x + 4 + i * 7.3 + next() * 2; r.fold(a, -14, a + (next() - 0.5) * 5, 34 + next() * 18, 1.9 + next(), 0.36 + next() * 0.3, (next() - 0.5) * 3); }
          [[1, 1], [51, -1]].forEach(([from, way]) => { r.fold(x + from, 73, x + from + way * 13, 66, 1.4, 0.26, 1.2 * way); r.fold(x + from, 58, x + from + way * 15, 53, 1.2, 0.24, -1 * way); r.fold(x + from, 54, x + from + way * 12, 47, 1.2, 0.2, -1 * way); });
          /* darts at the waist */
          [17, 35].forEach(a => { c.line([[x + a, 46], [x + a, 66]], 0.2, DARK + '.22)'); r.seam(x + a, 46, x + a, 66, 0.28, 0.09); });
          if (back) { c.line([[x + 26, 98], [x + 26, 42]], 0.28, DARK + '.3)'); r.seam(x + 26, 98, x + 26, 42, 0.3, 0.1); }
        });
        [0, 52, 104].forEach(x => { c.line([[x, 0], [x, h]], 0.35, DARK + '.2)'); r.seam(x, 0, x, h, 0.3, 0.08); });
        c.line([[0, 2.6], [w, 2.6]], 0.13, DARK + '.24)', [0.35, 0.2]); r.seam(0, 2.6, w, 2.6, 0.24, 0.06);
        return [c, r];
      }
    },
    jeans: {
      body(colour) {
        const p = 28, w = p * 4, h = 104, top = 100, r = relief(w, h, 512), next = steady(53);
        const c = dye(w, h, 1024, colour, 0.16, (x, y) => (x + y) % 4 < 2 ? 0.035 : -0.035), thread = 'rgba(214,212,204,.72)', dash = [0.42, 0.2];
        for (let i = 0; i < 4; i++) {
          const x = p * i, back = i > 1;
          /* worn lighter where denim rubs */
          c.glow(x + p * 0.46, back ? 84 : 66, 11, back ? 15 : 24, 'rgba(178,198,228,', back ? '.2' : '.26'); if (!back) c.glow(x + p * 0.46, 42, 9, 12, 'rgba(178,198,228,', '.2');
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

  const ready = new Map();
  /* The material for one part of a garment. In the fit map the folds stay but the zone's colour shows. */
  WP.fabric = function (THREE, fabric, sharp) {
    const key = [fabric.id, fabric.panel, fabric.painted, fabric.hard].join('/');
    if (ready.has(key)) return ready.get(key);
    const look = { vertexColors: true, roughness: fabric.hard ? 0.35 : fabric.id === 'jeans' ? 0.95 : 0.88, metalness: 0, side: THREE.DoubleSide };
    const draw = DRAW[fabric.id] && DRAW[fabric.id][fabric.panel];
    if (draw) {
      const pics = fabric.id + '/' + fabric.panel;
      if (!ready.has(pics)) ready.set(pics, draw(WP.garment(fabric.id).color).map(x => { const t = new THREE.CanvasTexture(x.picture()); t.anisotropy = sharp; return t; }));
      const [map, normalMap] = ready.get(pics);
      if (!fabric.painted) look.map = map;
      look.normalMap = normalMap; look.normalScale = new THREE.Vector2(1, 1);
    }
    const mat = new THREE.MeshStandardMaterial(look);
    ready.set(key, mat);
    return mat;
  };
})(window);
