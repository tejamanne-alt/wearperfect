/* Fit engine. A garment's physical measurements come from its size chart and never
   change with the body. The body only changes how that fixed garment sits. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp, TAU } = WP.util;

  /* Sizes are built from the M measurements plus a fixed grade per step. */
  function chart(sizes, mIndex, m, grade) {
    const out = {};
    sizes.forEach((s, i) => {
      out[s] = {};
      Object.keys(m).forEach(k => { out[s][k] = +(m[k] + (grade[k] || 0) * (i - mIndex)).toFixed(1); });
    });
    return out;
  }
  const MEN = ['S', 'M', 'L', 'XL', 'XXL', '3XL'], WOMEN = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

  WP.GARMENTS = [
    { id: 'tee', name: 'T-shirt', slot: 'top', fabric: 'Cotton jersey', stretch: 0.18, color: '#e8765c', sleeve: 'short',
      ease: { chest: [1, 10], waist: [2, 20], hip: [0, 14], bicep: [-1.5, 9] },
      sizes: {
        male: chart(MEN, 1, { chest: 103, waist: 98, hip: 103, shoulder: 45, sleeve: 21, length: 70, bicep: 35 }, { chest: 8, waist: 8, hip: 8, shoulder: 1.8, sleeve: 0.8, length: 2, bicep: 2.4 }),
        female: chart(WOMEN, 2, { chest: 94, waist: 86, hip: 101, shoulder: 38, sleeve: 16, length: 62, bicep: 30 }, { chest: 7, waist: 7, hip: 7, shoulder: 1.2, sleeve: 0.5, length: 1.5, bicep: 2 }) } },
    { id: 'oxford', name: 'Shirt', slot: 'top', fabric: 'Woven cotton', stretch: 0.02, color: '#9db9dc', sleeve: 'long',
      ease: { chest: [6, 18], waist: [4, 22], hip: [3, 18], bicep: [1, 11] },
      sizes: {
        male: chart(MEN, 1, { chest: 110, waist: 102, hip: 108, shoulder: 46.5, sleeve: 61, length: 76, bicep: 38 }, { chest: 8, waist: 8, hip: 8, shoulder: 1.6, sleeve: 1.2, length: 2, bicep: 2.2 }),
        female: chart(WOMEN, 2, { chest: 101, waist: 90, hip: 105, shoulder: 39.5, sleeve: 57, length: 66, bicep: 33 }, { chest: 7, waist: 7, hip: 7, shoulder: 1.2, sleeve: 0.8, length: 1.5, bicep: 2 }) } },
    { id: 'jeans', name: 'Jeans', slot: 'bottom', fabric: 'Stretch denim', stretch: 0.05, color: '#35507a',
      ease: { waist: [-1.5, 4], hip: [0, 7], thigh: [0, 6] },
      sizes: {
        male: chart(MEN, 1, { waist: 86, hip: 101, thigh: 59, inseam: 79, knee: 41, hem: 33 }, { waist: 8, hip: 7, thigh: 3.6, inseam: 0.8, knee: 2, hem: 1.2 }),
        female: chart(WOMEN, 2, { waist: 76, hip: 101, thigh: 59, inseam: 75, knee: 37, hem: 29 }, { waist: 7, hip: 7, thigh: 3.6, inseam: 0.6, knee: 1.8, hem: 1 }) } },
    { id: 'dress', name: 'Dress', slot: 'full', fabric: 'Ponte knit', stretch: 0.10, color: '#8c3b5e', only: 'female',
      ease: { chest: [0, 8], waist: [0, 10], hip: [0, 10] },
      sizes: { female: chart(WOMEN, 2, { chest: 94, waist: 78, hip: 103, shoulder: 37, length: 98, hem: 98 }, { chest: 7, waist: 7, hip: 7, shoulder: 1, length: 1, hem: 7 }) } }
  ];
  WP.garment = id => WP.GARMENTS.find(g => g.id === id);

  WP.STATES = {
    wont: { label: 'Too small', rank: 5 }, tight: { label: 'Very tight', rank: 4 },
    stretched: { label: 'Tight', rank: 3 }, snug: { label: 'A bit tight', rank: 2 },
    loose: { label: 'Loose', rank: 1 }, good: { label: 'Fits well', rank: 0 }
  };

  const bodyValue = (body, presentation, zone) => zone === 'bicep' ? body.upperArm : zone === 'chest' && presentation === 'female' ? body.bust : body[zone];
  const ZONE_LABEL = { chest: 'Chest', waist: 'Waist', hip: 'Hip', thigh: 'Thigh', bicep: 'Upper arm' };

  WP.evaluate = function (g, size, body, presentation, preference) {
    const gm = g.sizes[presentation][size];
    const offset = preference === 'close' ? -0.3 : preference === 'relaxed' ? 0.8 : 0.3;
    let penalty = 0;
    const zones = Object.keys(g.ease).map(zone => {
      const lo = g.ease[zone][0], hi = g.ease[zone][1];
      const b = bodyValue(body, presentation, zone), c = gm[zone];
      const ease = c - b, need = Math.max(0, -ease) / c;
      let state = 'good', counts = null;
      if (need > g.stretch + 1e-9) state = 'wont';
      else if (ease < lo) {
        counts = ease < 0 ? (need > g.stretch * 0.5 ? 'tight' : 'stretched') : 'snug';
        /* Under 1 cm short is about what a tape can tell apart, so it is worded gently.
           Choosing the best size still counts it in full. */
        state = ease > -1 ? 'snug' : counts;
      }
      else if (ease > hi) state = 'loose';
      penalty += { wont: 200, tight: 16, stretched: 7, snug: 3, loose: 3, good: 0 }[counts || state];
      penalty += Math.abs(ease - lerp(lo, hi, clamp(offset, 0, 1))) * 0.25 + (state === 'loose' ? (ease - hi) * 0.4 : 0);
      const label = zone === 'chest' && presentation === 'female' ? 'Bust' : ZONE_LABEL[zone];
      return { zone, label, body: b, garment: c, ease: +ease.toFixed(1), stretchUsed: need ? Math.round(need / g.stretch * 100) : 0, state };
    });
    const notes = [], plain = [];
    if (gm.shoulder) {
      const d = gm.shoulder - body.shoulder;
      if (d < -1.5) { plain.push('Shoulders are narrow.'); notes.push('Shoulder seam sits ' + (-d).toFixed(1) + ' cm inside your shoulder point.'); penalty += -d * 2; }
      else if (d > 4) { plain.push('Shoulders are wide.'); notes.push('Shoulder seam drops ' + d.toFixed(1) + ' cm past your shoulder.'); penalty += d * 0.6; }
    }
    if (g.sleeve === 'long') {
      const d = gm.sleeve - body.armLength;
      if (d < -1.5) { plain.push('Sleeves are short.'); notes.push('Sleeves stop ' + (-d).toFixed(1) + ' cm above your wrist.'); penalty += -d; }
      else if (d > 3) { plain.push('Sleeves are long.'); notes.push('Sleeves run ' + d.toFixed(1) + ' cm past your wrist.'); penalty += d * 0.6; }
    }
    if (gm.inseam) {
      const d = gm.inseam - body.inseam;
      if (d > 3) { plain.push('Legs are long.'); notes.push('Legs are ' + d.toFixed(1) + ' cm long and will bunch at the ankle.'); }
      else if (d < -4) { plain.push('Legs are short.'); notes.push('Legs end ' + (-d).toFixed(1) + ' cm above your ankle bone.'); }
      penalty += Math.abs(d) * 0.3;
    }
    const worst = zones.reduce((a, z) => WP.STATES[z.state].rank > WP.STATES[a].rank ? z.state : a, 'good');
    return { size, zones, notes, plain, worst, penalty, fits: worst !== 'wont' };
  };

  WP.recommendSize = function (g, body, presentation, preference) {
    const all = Object.keys(g.sizes[presentation]).map(s => WP.evaluate(g, s, body, presentation, preference));
    const ok = all.filter(r => r.fits).sort((a, b) => a.penalty - b.penalty);
    return { best: ok[0] || null, all };
  };

  /* ---------- Garment geometry ---------- */
  const { ringPoint, perimeter, fitRing, ringPoints, loft, SEG } = WP.geo;
  const HOT = '#e0352b';

  function interp(stops, y) {
    if (y <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) if (y <= stops[i][0]) {
      return lerp(stops[i - 1][1], stops[i][1], (y - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0] || 1));
    }
    return stops[stops.length - 1][1];
  }

  /* One garment ring: at least skin + clearance, else its own size. If it cannot
     stretch far enough, the shortfall shows as an open gap at the front. */
  /* `extra` is how much larger the person really is than the mesh can show here. */
  /* `measured` is the person's own girth at this height. A real figure is coloured and split by it,
     so that the picture agrees with the written advice and not with one slice of the model. */
  function cloth(bodyRing, size, stretch, clearance, under, extra, measured) {
    const skinC = perimeter(ringPoints(bodyRing, SEG));
    const C = Math.max(size, skinC + clearance * TAU, under ? under + 3 : 0);
    const ring = fitRing(bodyRing, C);
    const real = (measured || skinC) + (extra || 0);
    const short = real - size * (1 + stretch);
    const gap = short > 0 ? Math.min(2.2, short / real * TAU * 1.6 + 0.08) : 0;
    const strain = clamp((real - size) / size / Math.max(stretch, 0.02), 0, 1);
    /* On a real figure, the closest the cloth may come to the body (or to what is worn under it). */
    const floor = bodyRing.rad ? fitRing(bodyRing, Math.max(skinC + Math.min(clearance, 0.55) * TAU, under ? under + 2.4 : 0)).rad : null;
    return { ring, gap, strain, floor };
  }
  /* Fabric bridges the small ups and downs of a real body instead of copying each one. */
  function drape(list, passes) {
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 1; i < list.length - 1; i++) {
        const c = list[i], r = c.ring, a = list[i - 1].ring, b = list[i + 1].ring;
        if (!r.rad || !a.rad || !b.rad) continue;
        const rad = r.rad.map((own, j) => {
          const th = TAU * j / r.rad.length, cs = Math.cos(th), sn = Math.sin(th);
          const seen = o => ((o.cx || 0) + o.rad[j] * cs - (r.cx || 0)) * cs + (o.cz + o.rad[j] * sn - r.cz) * sn;
          return Math.max((seen(a) + 2 * own + seen(b)) / 4, c.floor ? c.floor[j] : 0);
        });
        c.ring = Object.assign({}, r, { rad });
      }
    }
  }
  const openRing = (ring, gap) => {
    const pts = [], a = Math.PI / 2 + gap / 2, b = Math.PI / 2 + TAU - gap / 2;
    for (let j = 0; j <= SEG; j++) pts.push(ringPoint(ring, a + (b - a) * j / SEG));
    return pts;
  };
  function shell(name, list, color, strainMap, hot) {
    const rings = list.map(c => openRing(c.ring, c.gap));
    const part = loft(name, rings, { open: true });
    part.colors = [];
    list.forEach(c => { for (let j = 0; j <= SEG; j++) part.colors.push(c.paint || (strainMap ? WP.mix(color, hot || HOT, c.strain * 0.92) : color)); });
    part.doubleSide = true;
    return part;
  }
  function sleeveTube(name, f, side, from, to, girthAt, color, strainMap, stretch, extra, hot) {
    const ax = f.axis(side), rings = [], colors = [], steps = 16, seg = 24;
    for (let i = 0; i <= steps; i++) {
      const t = lerp(from, to, i / steps);
      const skin = f.armAt(Math.min(1, t)), size = girthAt(t);
      /* the shoulder of a real figure is wider than the arm and does not count as strain */
      const arm = f.armRing ? f.armAt(Math.max(0.34, Math.min(1, t))) : skin;
      /* on a real shoulder the sleeve stays outside the cover, so the two never cut through each other */
      /* the open top of a sleeve is tucked against the shoulder, so its dark inside never shows */
      const C = f.figure && i === 0 ? skin + 0.6 : Math.max(size, skin + (f.figure && t < 0.3 ? 4.6 : 2.2)), r = C / TAU;
      const s = t * f.L, ring = [];
      for (let j = 0; j < seg; j++) {
        const th = TAU * j / seg, cu = Math.cos(th) * r, cv = Math.sin(th) * r;
        ring.push([0, 1, 2].map(k => ax.origin[k] + ax.dir[k] * s + ax.u[k] * cu + ax.v[k] * cv));
      }
      rings.push(f.armRing ? f.armRing(side, t, C, seg) : ring);
      const strain = clamp((arm + (extra || 0) - size) / size / Math.max(stretch, 0.02), 0, 1);
      for (let j = 0; j < seg; j++) colors.push(strainMap ? WP.mix(color, hot || HOT, strain * 0.92) : color);
    }
    /* cloth hangs straight over the small ripples of an arm */
    if (f.armRing) for (let pass = 0; pass < 4; pass++) {
      const was = rings.map(r => r.map(q => q.slice()));
      for (let i = 1; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) for (let k = 0; k < 3; k++) rings[i][j][k] = (was[i - 1][j][k] + 2 * was[i][j][k] + was[i + 1][j][k]) / 4;
    }
    const part = loft(name, rings, { flip: side > 0 });
    part.colors = colors; part.doubleSide = true;
    return part;
  }

  /* Returns mesh parts for one garment at one size. `layer` adds clearance for outer pieces. */
  WP.buildGarment = function (g, size, shape, presentation, opts) {
    opts = opts || {};
    const f = WP.frame(shape, presentation), gm = g.sizes[presentation][size];
    const parts = [], color = g.color, map = opts.strain !== false, clear = 0.65 + (opts.layer || 0) * 0.55;
    const under = opts.under || (() => 0);
    const real = opts.real || shape;
    const over = k => real[k] === undefined ? 0 : real[k] - shape[k];
    const chestKey = presentation === 'female' ? 'bust' : 'chest';
    const extra = y => interp([[f.y.hip, over('hip')], [f.y.waist, over('waist')], [f.y.chest, over(chestKey)]], y);

    if (g.slot === 'top' || g.slot === 'full') {
      const chestY = f.y.chest, waistY = f.y.waist, hipY = f.y.hip;
      const full = g.slot === 'full';
      const hemY = full ? Math.max(f.I * 0.45, f.y.shoulder - gm.length) : Math.max(f.I * 0.6, f.y.neck - gm.length);
      const stops = [[Math.min(hemY, hipY - 1), full ? gm.hem : gm.hip], [hipY, gm.hip], [waistY, gm.waist], [chestY, gm.chest], [f.y.highChest, gm.chest * 0.985]];
      const list = [];
      const top = f.y.shoulder, rows = 40;
      const own = y => f.figure ? interp([[hipY, shape.hip], [waistY, shape.waist], [chestY, shape[chestKey]]], y) : 0;
      for (let i = 0; i <= rows; i++) {
        const y = lerp(hemY, top, i / rows);
        if (full && y < f.I + 3) {
          /* Skirt wraps both legs. */
          const l = f.legAt(y), a = l.x + l.r + clear, b = l.r + clear + 0.6;
          const wrap = f.skirtRing ? f.skirtRing(y) : { y, a, b, n: 2.1, cz: -0.4, bumps: [] };
          const c = cloth(wrap, interp(stops, Math.max(y, hemY)), g.stretch, f.skirtRing ? clear : 0, 0, 0);
          list.push(c);
        } else if (y > f.y.highChest) {
          const body = f.at(y), t = (y - f.y.highChest) / (top - f.y.highChest || 1);
          const girth = perimeter(ringPoints(body, SEG));
          const c = cloth(body, lerp(Math.max(gm.chest, girth), girth, t), g.stretch, clear, 0, over(chestKey) * (1 - t));
          c.gap *= 1 - t; c.strain *= 1 - t;
          if (f.figure) c.gap = c.strain = 0;
          list.push(c);
        } else {
          list.push(cloth(f.at(Math.max(y, f.I)), interp(stops, y), g.stretch, clear, under(y), extra(y), own(y)));
        }
      }
      /* Shoulders up to the neckline. */
      (f.figure ? [0.12, 0.26, 0.4, 0.54, 0.68, 0.8, 0.9] : [0.3, 0.62, 0.84]).forEach(t => {
        const y = lerp(top, f.y.neck, t), body = f.at(y);
        list.push({ ring: fitRing(body, perimeter(ringPoints(body, SEG)) + clear * TAU), gap: 0, strain: 0 });
      });
      if (f.figure) drape(list, 7);
      /* Fit map: each band of the garment takes the colour of the zone it covers. */
      if (opts.paint) list.forEach(c => { c.paint = opts.paint(c.ring.y < (hipY + waistY) / 2 ? 'hip' : c.ring.y < (waistY + chestY) / 2 ? 'waist' : 'chest'); });
      parts.push(shell(g.id + '_body', list, color, map, opts.hot));

      if (g.sleeve) {
        const long = g.sleeve === 'long';
        const end = clamp((gm.sleeve + 2) / f.L, 0.15, 1.04);
        [-1, 1].forEach(side => parts.push(sleeveTube(g.id + '_sleeve' + side, f, side, -0.04, end,
          t => long ? interp([[0.12, gm.bicep], [0.28, gm.bicep], [0.6, gm.bicep * 0.82], [1, gm.bicep * 0.6]], t) : gm.bicep,
          opts.paint ? opts.paint('bicep') : color, map && !opts.paint, g.stretch, over('upperArm'), opts.hot)));
        /* The round of a real shoulder stands proud of both the body and the sleeve: cover it. */
        if (f.shoulderCover) [-1, 1].forEach(side => {
          /* just under the sleeve and trunk, so it only shows where skin otherwise would */
          const cover = f.shoulderCover(side, 0.2);
          cover.name = g.id + '_shoulder' + side;
          cover.colors = Array(cover.pos.length / 3).fill(opts.paint ? opts.paint('bicep') : color);
          cover.doubleSide = true;
          parts.push(cover);
        });
      }
    } else {
      /* Trousers: waistband and seat, then two legs cut to the chart's inseam. */
      const stops = [[f.I, gm.hip * 0.94], [f.y.lowHip, gm.hip * 0.98], [f.y.hip, gm.hip], [f.y.waist, gm.waist]];
      const list = [];
      for (let i = 0; i <= 18; i++) {
        const y = lerp(f.I - 1, f.y.waist + 1, i / 18);
        const mine = f.figure ? interp([[f.I, shape.hip * 0.9], [f.y.lowHip, shape.hip * 0.96], [f.y.hip, shape.hip], [f.y.waist, shape.waist]], y) : 0;
        list.push(cloth(f.at(y), interp(stops, y), g.stretch, clear, 0, extra(y), mine));
      }
      if (f.figure) drape(list, 4);
      if (opts.paint) list.forEach(c => { c.paint = opts.paint(f.figure && c.ring.y < f.I + 1.5 ? 'thigh' : c.ring.y > (f.y.hip + f.y.waist) / 2 ? 'waist' : 'hip'); });
      parts.push(shell('jeans_seat', list, color, map, opts.hot));
      const seat = list.map(c => [c.ring.y, perimeter(ringPoints(c.ring, SEG))]);
      parts.girthAt = y => y >= seat[0][0] && y <= seat[seat.length - 1][0] ? interp(seat, y) : 0;
      /* over a real foot the leg ends where a shoe begins */
      const hemY = Math.max(f.figure ? f.H * 0.047 : 5, f.I - gm.inseam);
      const girth = [[5, gm.hem], [f.I * 0.6, gm.knee], [f.I - 3, gm.thigh], [f.y.hip, gm.thigh * 1.04]];
      [-1, 1].forEach(side => {
        const rings = [], colors = [];
        for (let i = 0; i <= 34; i++) {
          /* on a real figure the legs stop where the seat takes over, so they cannot show through a top */
          const y = lerp(hemY, f.figure ? f.I + 0.6 : f.I + 0.07 * f.T, i / 34), l = f.legAt(y), size_ = interp(girth, y);
          let C = Math.max(size_, l.C + clear * TAU);
          if (gm.inseam > f.I - 5 && y < 18) C += Math.sin(y * 1.9) * 1.6;
          const r = C / TAU, ring = [];
          for (let j = 0; j < 32; j++) { const th = TAU * j / 32; ring.push([side * l.x + r * Math.cos(th), y, l.cz + r * Math.sin(th)]); }
          rings.push(f.legRing ? f.legRing(side, y, C, 32) : ring);
          /* a real thigh widens towards the hip, so colour it by the tape measurement the advice uses */
          let strain = y > f.I + 1 ? 0 : clamp((l.C + (y > f.I * 0.75 ? over('thigh') : over('calf')) - size_) / size_ / g.stretch, 0, 1);
          /* A real leg is not a cone: colour it by the one tape measurement the advice uses, the thigh,
             fading out towards the knee, so that it never shows as a stripe. */
          if (f.figure) strain = clamp((shape.thigh + over('thigh') - gm.thigh) / gm.thigh / g.stretch, 0, 1) * clamp((y - f.I * 0.62) / (f.I * 0.2), 0, 1);
          for (let j = 0; j < 32; j++) colors.push(opts.paint ? opts.paint('thigh') : map ? WP.mix(color, opts.hot || HOT, strain * 0.92) : color);
        }
        const part = loft('jeans_leg' + side, rings, {});
        part.colors = colors; part.doubleSide = true;
        parts.push(part);
      });
    }
    return parts;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
