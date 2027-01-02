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

  /* `kind` says how it is cut and `cloth` how it hangs; both are described in js/clothes.js. */
  WP.GARMENTS = [
    { id: 'tee', name: 'T-shirt', slot: 'top', kind: 'tee', cloth: 'jersey', stretch: 0.18, color: '#e8765c', sleeve: 'short',
      ease: { chest: [1, 10], waist: [2, 20], hip: [0, 14], bicep: [-1.5, 9] },
      sizes: {
        male: chart(MEN, 1, { chest: 103, waist: 98, hip: 103, shoulder: 45, sleeve: 21, length: 70, bicep: 35 }, { chest: 8, waist: 8, hip: 8, shoulder: 1.8, sleeve: 0.8, length: 2, bicep: 2.4 }),
        female: chart(WOMEN, 2, { chest: 94, waist: 86, hip: 101, shoulder: 38, sleeve: 16, length: 62, bicep: 30 }, { chest: 7, waist: 7, hip: 7, shoulder: 1.2, sleeve: 0.5, length: 1.5, bicep: 2 }) } },
    { id: 'oxford', name: 'Shirt', slot: 'top', kind: 'shirt', cloth: 'cotton', stretch: 0.02, color: '#9db9dc', sleeve: 'long',
      ease: { chest: [6, 18], waist: [4, 22], hip: [3, 18], bicep: [1, 11] },
      sizes: {
        male: chart(MEN, 1, { chest: 110, waist: 102, hip: 108, shoulder: 46.5, sleeve: 61, length: 76, bicep: 38 }, { chest: 8, waist: 8, hip: 8, shoulder: 1.6, sleeve: 1.2, length: 2, bicep: 2.2 }),
        female: chart(WOMEN, 2, { chest: 101, waist: 90, hip: 105, shoulder: 39.5, sleeve: 57, length: 66, bicep: 33 }, { chest: 7, waist: 7, hip: 7, shoulder: 1.2, sleeve: 0.8, length: 1.5, bicep: 2 }) } },
    { id: 'jeans', name: 'Jeans', slot: 'bottom', kind: 'jeans', cloth: 'sdenim', stretch: 0.05, color: '#35507a',
      ease: { waist: [-1.5, 4], hip: [0, 7], thigh: [0, 6] },
      sizes: {
        male: chart(MEN, 1, { waist: 86, hip: 101, thigh: 59, inseam: 79, knee: 41, hem: 33 }, { waist: 8, hip: 7, thigh: 3.6, inseam: 0.8, knee: 2, hem: 1.2 }),
        female: chart(WOMEN, 2, { waist: 76, hip: 101, thigh: 59, inseam: 75, knee: 37, hem: 29 }, { waist: 7, hip: 7, thigh: 3.6, inseam: 0.6, knee: 1.8, hem: 1 }) } },
    { id: 'dress', name: 'Dress', slot: 'full', kind: 'dress', cloth: 'ponte', stretch: 0.10, color: '#8c3b5e', only: 'female',
      ease: { chest: [0, 8], waist: [0, 10], hip: [0, 10] },
      sizes: { female: chart(WOMEN, 2, { chest: 94, waist: 78, hip: 103, shoulder: 37, length: 101, hem: 98 }, { chest: 7, waist: 7, hip: 7, shoulder: 1, length: 1, hem: 7 }) } }
  ];
  WP.OWN = [];   /* clothes the person added, made by WP.makeGarment */
  WP.garment = id => WP.GARMENTS.find(g => g.id === id) || WP.OWN.find(g => g.id === id);

  WP.STATES = {
    wont: { label: 'Too small', rank: 5 }, tight: { label: 'Very tight', rank: 4 },
    stretched: { label: 'Tight', rank: 3 }, snug: { label: 'A bit tight', rank: 2 },
    loose: { label: 'Loose', rank: 1 }, good: { label: 'Fits well', rank: 0 }, unknown: { label: 'Size not known', rank: -1 }
  };

  /* The sizes of a garment in the order of its chart. An object would put 00 after 16. */
  WP.sizesOf = (g, presentation) => g.order || Object.keys(g.sizes[presentation]);

  const bodyValue = (body, presentation, zone) => zone === 'bicep' ? body.upperArm : zone === 'chest' && presentation === 'female' ? body.bust : body[zone];
  const ZONE_LABEL = { chest: 'Chest', waist: 'Waist', hip: 'Hip', thigh: 'Thigh', bicep: 'Upper arm' };

  /* Long sleeves end near the wrist; anything clearly shorter is meant to be short. */
  const longSleeve = (g, gm) => g.sleeve === 'long' || (g.sleeve === true && gm.sleeve >= 48);
  WP.longSleeve = longSleeve;

  WP.evaluate = function (g, size, body, presentation, preference) {
    const gm = g.sizes[presentation][size];
    const offset = preference === 'close' ? -0.3 : preference === 'relaxed' ? 0.8 : 0.3;
    let penalty = 0;
    /* A number that was only guessed is good enough to draw with, but nothing is said about it. */
    const knows = k => gm[k] !== undefined && (g.unsized || !(g.guessed || []).includes(k)), upper = g.slot === 'top' || g.slot === 'outer';
    /* a short top ends before it reaches the hips, or even the waist */
    const reaches = zone => !upper || !gm.length || !(zone === 'hip' || zone === 'waist') || gm.length > body.torsoLength * (zone === 'hip' ? 0.95 : 0.58) - 3;
    const zones = Object.keys(g.ease).filter(z => knows(z) && reaches(z)).map(zone => {
      const lo = g.ease[zone][0], hi = g.ease[zone][1];
      const b = bodyValue(body, presentation, zone), c = gm[zone];
      const give = g.give && g.give[zone], stretch = give || g.stretch;   /* a ribbed edge opens up much further than the cloth above it */
      const ease = c - b, need = Math.max(0, -ease) / c;
      let state = 'good', counts = null;
      if (need > stretch + 1e-9) state = 'wont';
      else if (ease < lo) {
        counts = ease < 0 ? (need > stretch * 0.5 ? 'tight' : 'stretched') : 'snug';
        /* Under 1 cm short is about what a tape can tell apart, so it is worded gently.
           Choosing the best size still counts it in full. */
        state = ease > -1 ? 'snug' : counts;
      }
      else if (ease > hi) state = 'loose';
      penalty += { wont: 200, tight: 16, stretched: 7, snug: 3, loose: 3, good: 0 }[counts || state];
      penalty += (give ? 0 : Math.abs(ease - lerp(lo, hi, clamp(offset, 0, 1))) * 0.25) + (state === 'loose' ? (ease - hi) * 0.4 : 0);
      const label = zone === 'chest' && presentation === 'female' ? 'Bust' : ZONE_LABEL[zone];
      return { zone, label, body: b, garment: c, ease: +ease.toFixed(1), stretchUsed: need ? Math.round(need / stretch * 100) : 0, state };
    });
    const notes = [], plain = [];
    if (knows('shoulder')) {
      const d = gm.shoulder - body.shoulder;
      if (d < -1.5) { plain.push('Shoulders are narrow.'); notes.push('Shoulder seam sits ' + (-d).toFixed(1) + ' cm inside your shoulder point.'); penalty += -d * 2; }
      else if (d > (g.slot === 'outer' ? 6 : 4)) { plain.push('Shoulders are wide.'); notes.push('Shoulder seam drops ' + d.toFixed(1) + ' cm past your shoulder.'); penalty += d * 0.6; }
    }
    if (longSleeve(g, gm) && knows('sleeve')) {
      const d = gm.sleeve - body.armLength;
      if (d < -1.5) { plain.push('Sleeves are short.'); notes.push('Sleeves stop ' + (-d).toFixed(1) + ' cm above your wrist.'); penalty += -d; }
      else if (d > 3) { plain.push('Sleeves are long.'); notes.push('Sleeves run ' + d.toFixed(1) + ' cm past your wrist.'); penalty += d * 0.6; }
    }
    if (gm.inseam && g.kind !== 'shorts') {
      const d = gm.inseam - body.inseam;
      if (d > 3) { plain.push('Legs are long.'); notes.push('Legs are ' + d.toFixed(1) + ' cm long and will bunch at the ankle.'); }
      else if (d < (g.kind === 'leggings' ? -14 : -4)) { plain.push('Legs are short.'); notes.push('Legs end ' + (-d).toFixed(1) + ' cm above your ankle bone.'); }
      penalty += Math.abs(d) * 0.3;
    }
    if ((g.slot !== 'bottom' && gm.length > body.inseam + body.torsoLength - 3) || (g.kind === 'skirt' && gm.length > body.inseam + body.torsoLength * 0.4 - 5)) { plain.push('It touches the floor.'); penalty += 2; }
    const worst = zones.reduce((a, z) => WP.STATES[z.state].rank > WP.STATES[a].rank ? z.state : a, 'good');
    /* In a usual size, which is only good for a picture, nothing may be said about the fit. */
    if (g.unsized) return { size, zones: [], notes: [], plain: [], worst: 'unknown', penalty, fits: worst !== 'wont' };
    return { size, zones, notes, plain, worst, penalty, fits: worst !== 'wont' };
  };

  WP.recommendSize = function (g, body, presentation, preference) {
    const all = WP.sizesOf(g, presentation).map(s => WP.evaluate(g, s, body, presentation, preference));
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

  WP.interp = interp;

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
    return { ring, gap, strain, floor, most: size * (1 + stretch) };   /* `most`: all the cloth there is */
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
      const C = Math.max(size, skin + 2.2), r = C / TAU;
      const s = t * f.L, ring = [];
      for (let j = 0; j < seg; j++) {
        const th = TAU * j / seg, cu = Math.cos(th) * r, cv = Math.sin(th) * r;
        ring.push([0, 1, 2].map(k => ax.origin[k] + ax.dir[k] * s + ax.u[k] * cu + ax.v[k] * cv));
      }
      rings.push(ring);
      const strain = clamp((skin + (extra || 0) - size) / size / Math.max(stretch, 0.02), 0, 1);
      for (let j = 0; j < seg; j++) colors.push(strainMap ? WP.mix(color, hot || HOT, strain * 0.92) : color);
    }
    const part = loft(name, rings, { flip: side > 0 });
    part.colors = colors; part.doubleSide = true;
    return part;
  }

  /* How spare cloth hangs. Stiff cloth stands away from the body; soft cloth drops close to it, and what is
     then not in the outline goes into the folds, so that the cloth is as long as the size chart says.
     `hold` is the share of the spare cloth that stays in the outline. */
  const waved = s => { let sum = 0; for (let i = 0; i < 24; i++) { const v = s * Math.cos(TAU * i / 24); sum += Math.sqrt(1 + v * v); } return sum / 24; };
  WP.hang = function (skin, size, hold, folds) {
    if (size <= skin + 0.5) return { round: Math.max(size, skin), deep: 0 };
    for (let share = Math.min(1, hold); ; share = Math.min(1, share + 0.06)) {
      const round = skin + (size - skin) * share;
      let lo = 0, hi = 9;
      for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (waved(m) < size / round) lo = m; else hi = m; }
      const deep = share === 1 ? 0 : lo * round / TAU / folds;
      if (share === 1 || (hi < 8.9 && deep <= (round - skin) / TAU + 0.4)) return { round, deep };
    }
  };
  /* The folds of hanging cloth: uneven, as real ones are. `n` of them round the body. */
  WP.ripple = (th, n) => Math.sin(n * th + 0.8 * Math.sin(2 * th + 0.7) + 0.5 * Math.sin(3 * th + 2)) * (0.82 + 0.18 * Math.sin(5 * th + 1));
  /* Last step, once the outline is smooth: the folds are made just deep enough to use up the cloth on the chart.
     Folds have no room to be deeper than the cloth stands away from the body; then the outline gives way instead. */
  function useUp(list, folds) {
    const turns = 168, waves = Array.from({ length: turns }, (_, j) => WP.ripple(TAU * j / turns, folds));
    const length = (rad, deep, floor) => {
      let sum = 0, x0 = 0, z0 = 0;
      for (let j = 0; j <= turns; j++) {
        const u = j % turns / turns * rad.length, i = Math.floor(u), flat = lerp(rad[i], rad[(i + 1) % rad.length], u - i), r = deep && floor ? Math.max(flat + deep * waves[j % turns], Math.min(flat, lerp(floor[i], floor[(i + 1) % rad.length], u - i))) : flat + deep * waves[j % turns], th = TAU * j / turns, x = Math.cos(th) * r, z = Math.sin(th) * r;
        if (j) sum += Math.hypot(x - x0, z - z0); x0 = x; z0 = z;
      }
      return sum;
    };
    list.forEach(c => {
      if (!c.wants || !c.ring.rad) return;
      let rad = c.ring.rad, deep = 0;
      for (let turn = 0; turn < 40; turn++) {
        const round = length(rad, 0), room = c.deep ? Math.max(0, (round - c.skin) / TAU) + 0.5 : 0;
        if (round >= c.wants) { deep = 0; break; }
        if (length(rad, room, c.floor) >= c.wants) { let lo = 0, hi = room; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (length(rad, m, c.floor) < c.wants) lo = m; else hi = m; } deep = hi; break; }
        const more = c.deep ? 1.01 : c.wants / round; rad = rad.map(v => v * more); deep = room;
        if (!c.deep) break;
      }
      c.ring = Object.assign({}, c.ring, { rad }); c.deep = deep;
    });
  }
  WP.foldsIn = c => Math.round(lerp(5, 14, c.soft));
  const clothOf = g => WP.cloth(g.cloth);

  const waistTop = f => f.y.waist - 2.5;
  function hemAt(g, gm, f) {
    if (g.kind === 'skirt') return clamp(waistTop(f) - gm.length, 9, waistTop(f) - 12);
    return clamp(f.y.neck - gm.length, 9, f.y.chest - 14);   /* as long as the chart says, down to the floor */
  }
  /* A kurta is open at the sides, up to a little under the hips. */
  WP.slitOf = (g, hemY, f) => g.kind === 'kurta' ? clamp((f.y.hip - 7 - hemY) * 0.8, 0, 30) : 0;
  /* How low trousers can be left out under a top: nothing shows above this. 0 when the top stands open. */
  WP.hemOf = function (g, size, shape, real, presentation) {
    const gm = g.sizes[presentation][size], f = WP.frame(shape, presentation);
    return WP.evaluate(g, size, real, presentation).fits ? Math.min(f.y.waist, hemAt(g, gm, f) + 13 + WP.slitOf(g, hemAt(g, gm, f), f)) : 0;
  };
  /* Sizes that were only guessed are drawn as if they just go round, so a guess never looks like a bad fit. */
  function drawnSizes(g, size, real, presentation) {
    const gm = g.sizes[presentation][size];
    if (!g.give && (!g.guessed || !g.guessed.length)) return gm;
    const out = Object.assign({}, gm);
    /* a ribbed edge is drawn opened up, as it is when it is worn */
    Object.keys(g.give || {}).forEach(z => { const b = bodyValue(real, presentation, z); if (out[z]) out[z] = Math.max(out[z], Math.min(b + 1, out[z] * (1 + g.give[z]))); });
    g.guessed.forEach(z => { const b = ['chest', 'waist', 'hip', 'thigh', 'bicep'].includes(z) && bodyValue(real, presentation, z); if (b && out[z] !== undefined) out[z] = Math.max(out[z], b + 1); });
    return out;
  }

  /* How wide one leg is at each height: the bottom edge, the knee when it reaches that far, and the thigh. */
  WP.legStops = (gm, hemY, f) => [[Math.max(5, hemY), gm.hem]].concat(gm.knee && hemY < f.I * 0.6 - 8 ? [[f.I * 0.6, gm.knee]] : [], [[Math.max(f.I - 3, hemY + 1), gm.thigh], [f.y.hip, gm.thigh * 1.04]]);

  /* Returns mesh parts for one garment at one size. `layer` adds clearance for outer pieces. */
  WP.buildGarment = function (g, size, shape, presentation, opts) {
    const parts = cutGarment(g, size, shape, presentation, opts || {});
    return parts.cloth && WP.fall && (opts || {}).fall !== false ? drop(parts, g, size, shape, presentation, opts || {}) : parts;
  };
  const lain = new Map(), marks = a => { const b = new Uint32Array(a.buffer, a.byteOffset, a.length); let v = 2166136261; for (let i = 0; i < b.length; i++) v = Math.imul(v ^ b[i], 16777619) ^ (v >>> 13); return v; };
  /* The cut clothes get weight and come to rest on the body and on what is worn under them (see drape.js). */
  function drop(parts, g, size, shape, presentation, opts) {
    const f = WP.frame(shape, presentation), d = WP.figure(f.figure), stuff = clothOf(g), base = parts.cloth, pos = [], nor = [], gap = [];
    let low = 1e9; for (let i = 1; i < base.pos.length; i += 3) low = Math.min(low, base.pos[i]);
    const put = (p, n, i, far) => { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); gap.push(far); };
    for (let i = 0; i < d.part.length; i++) if (d.rep[i] === i && f.positions[i * 3 + 1] > low - 6 && f.positions[i * 3 + 1] < f.y.neck + 6) put(f.positions, f.normals, i * 3, base.floor !== undefined && f.positions[i * 3 + 1] < 11.5 ? 1.6 : 0.55);   /* trousers fall over shoes */
    /* A trouser leg comes to rest where the foot gets too wide for it: on top of the shoe, a little lower at the heel. A
       wide leg falls over the shoe, down to the ground. */
    if (base.floor !== undefined) {
      const P = base.pos, seen = new Set(); let round = 0;
      for (let e = 0; e < base.idx.length; e++) { const a = base.idx[e] * 3, b = base.idx[e % 3 === 2 ? e - 2 : e + 1] * 3, k = Math.min(a, b) + '_' + Math.max(a, b); if (P[a] > 0 && P[a + 1] < low + 0.1 && P[b + 1] < low + 0.1 && !seen.has(k)) { seen.add(k); round += Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2]); } }
      for (let y = 2; y < low + 3; y += 0.5) {
        const box = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < f.positions.length; i += 3) if (f.positions[i] > 0 && Math.abs(f.positions[i + 1] - y) < 0.8) { box[0] = Math.min(box[0], f.positions[i]); box[1] = Math.max(box[1], f.positions[i]); box[2] = Math.min(box[2], f.positions[i + 2]); box[3] = Math.max(box[3], f.positions[i + 2]); }
        const a = (box[1] - box[0]) / 2 + 1, b = (box[3] - box[2]) / 2 + 1; base.floor = [y, (box[2] + box[3]) / 2, y > 3 ? 0.3 : 0];
        if (Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) <= round) break;
      }
    }
    /* how far the two legs stand out to the front and the back, at each centimetre: a skirt or a long top hangs from leg to leg */
    let span = null;
    if (base.side === undefined && low < f.I - 1) {
      const y = Math.floor(low - 4), front = [], back = []; for (let h = y; h < f.I + 2; h++) { const c = f.legCentre(1, Math.min(h, f.I - 1.5)), ring = f.legRing(1, Math.min(h, f.I - 1.5), f.legAt(Math.min(h, f.I - 1.5)).C, 32).map(q => q[2]); front.push(Math.max(...ring)); back.push(Math.min(...ring)); span = { wide: Math.abs(c[0]) * 0.8, mid: c[1] }; }
      Object.assign(span, { y, front, back, deep: 1.6 });
    }
    (opts.over || []).forEach(p => { if (p.fabric && p.fabric.panel !== 'plain') for (let i = 0; i < p.pos.length; i += 3) put(p.pos, p.nor, i, 0.45 + stuff.thick); });
    const solid = { pos: new Float32Array(pos), nor: new Float32Array(nor), gap: new Float32Array(gap), span };
    /* the same clothes on the same body lie the same: what fell before is kept for a while */
    const key = [g.kind, g.cloth, stuff.soft, stuff.thick, JSON.stringify(drawnSizes(g, size, opts.real || shape, presentation)), base.idx.length, marks(base.pos), marks(base.hold), marks(solid.pos), marks(solid.gap)].join();
    let fell = lain.get(key); if (fell) lain.delete(key); else fell = WP.fall(base, stuff, solid);
    lain.set(key, fell); if (lain.size > 12) lain.delete(lain.keys().next().value);
    const out = Object.assign(WP.carry(parts, base, fell), { fell });
    Object.keys(parts).forEach(k => { if (isNaN(k)) out[k] = parts[k]; });
    return out;
  }
  function cutGarment(g, size, shape, presentation, opts) {
    const real = opts.real || shape;
    const f = WP.frame(shape, presentation), gm = drawnSizes(g, size, real, presentation), stuff = clothOf(g);
    const parts = [], color = g.color, map = opts.strain !== false;
    const clear = (stuff.id === 'sport' ? 0.35 : 0.65) + Math.max(0, stuff.thick - 0.12) * 1.2 + (opts.layer || 0) * 0.55;
    const under = opts.under || (() => 0);
    const over = k => real[k] === undefined ? 0 : real[k] - shape[k];
    const chestKey = presentation === 'female' ? 'bust' : 'chest';
    const extra = y => interp([[f.y.hip, over('hip')], [f.y.waist, over('waist')], [f.y.chest, over(chestKey)]], y);
    const skirt = g.kind === 'skirt', full = g.slot === 'full';

    if (g.slot !== 'bottom' || skirt) {
      const chestY = f.y.chest, waistY = f.y.waist, hipY = f.y.hip;
      const hemY = hemAt(g, gm, f), folds = WP.foldsIn(stuff);
      /* the bottom edge, then every place above it that the garment reaches */
      const stops = [[hemY, gm.hem || gm.hip]].concat([[hipY, gm.hip], [waistY, gm.waist], [chestY, gm.chest], [f.y.highChest, gm.chest * 0.985]].filter(q => q[1] && q[0] > hemY + 1));
      const list = [];
      const top = skirt ? waistY + 1 : f.y.shoulder, rows = 40;
      const own = y => f.figure ? interp([[hipY, shape.hip], [waistY, shape.waist], [chestY, shape[chestKey]]], y) : 0;
      /* Below the hips a skirt hangs free, and so does the lower part of a top in soft cloth. */
      const hold = full || skirt ? lerp(0.95, 0.4, stuff.soft) : 1 - 0.55 * clamp((stuff.soft - 0.55) / 0.45, 0, 1), from = full || skirt ? hipY + 3 : f.armpit - 9;
      const hangs = (body, y, least) => {
        const size_ = interp(stops, y), skin = Math.max(perimeter(ringPoints(body, SEG)) + clear * TAU, least || 0), w = clamp((from - y) / 14, 0, 1);
        if (!w || hold === 1 || !f.figure || size_ < skin + 1) return null;
        const h = WP.hang(skin, size_, 1 - (1 - hold) * w, folds), out = cloth(body, h.round, g.stretch, clear, least, 0, 0);
        /* the wider it is, the rounder it gets */
        const k = clamp((h.round / skin - 1.12) / 0.6, 0, 0.85) * (full || skirt ? 1 : 0.3), r = h.round / TAU;
        if (out.ring.rad) out.ring = Object.assign({}, out.ring, { rad: out.ring.rad.map((v, j) => Math.max(lerp(v, r, k), out.floor ? out.floor[j] : 0)) });
        out.deep = h.deep; out.most = 1e4; out.wants = size_; out.skin = skin;
        return out;
      };
      for (let i = 0; i <= rows; i++) {
        const y = lerp(hemY, top, i / rows);
        if ((full || skirt) && y < f.I + 3) {
          /* Skirt wraps both legs. */
          const l = f.legAt(y), a = l.x + l.r + clear, b = l.r + clear + 0.6;
          const wrap = f.skirtRing ? f.skirtRing(y) : { y, a, b, n: 2.1, cz: -0.4, bumps: [] };
          list.push(hangs(wrap, y, under(y)) || cloth(wrap, interp(stops, y), g.stretch, f.skirtRing ? clear : 0, under(y), 0));
        } else if (y > f.y.highChest) {
          const body = f.at(y), t = (y - f.y.highChest) / (top - f.y.highChest || 1);
          const girth = perimeter(ringPoints(body, SEG));
          const c = cloth(body, lerp(Math.max(gm.chest, girth), girth, t), g.stretch, clear, 0, over(chestKey) * (1 - t));
          c.gap *= 1 - t; c.strain *= 1 - t;
          if (f.figure) c.gap = c.strain = 0;
          list.push(c);
        } else if (f.figure && y < f.I + 1) {
          /* a long top hangs past the seat, round both legs */
          const least = Math.max(under(y), y > f.I - 9 ? under(f.I + 1) : 0);
          list.push(hangs(f.skirtRing(y), y, least && least + 3) || cloth(f.skirtRing(y), interp(stops, y), g.stretch, clear + 0.4, least, extra(y), 0));
        } else {
          const body = f.at(Math.max(y, f.I)), least = under(y);
          const loose = (real[y > (waistY + chestY) / 2 ? chestKey : y > (hipY + waistY) / 2 ? 'waist' : 'hip'] || 0) < interp(stops, y);
          list.push((loose && hangs(body, y, least && least + 3)) || cloth(body, interp(stops, y), g.stretch, clear, least, extra(y), own(y)));
        }
      }
      /* for what goes over this: how far round it stands, with its folds and the waves of its hem */
      const girthAt = y => { const c = list.find(x => x.ring.y >= y); return c && y >= hemY ? perimeter(ringPoints(c.ring, SEG)) + TAU * ((c.deep || 0) + (full || skirt ? 0 : 0.8 * clamp((hemY + 12 - y) / 12, 0, 1))) : 0; };
      const outline = y => {
        const i = list.findIndex(x => x.ring.y >= y), b = list[i], a = list[Math.max(0, i - 1)];
        if (i < 0 || y < hemY || !b.ring.rad || !a.ring.rad) return null;
        const t = clamp((y - a.ring.y) / (b.ring.y - a.ring.y || 1), 0, 1), more = (b.deep || 0) + (full || skirt ? 0 : clamp((hemY + 12 - y) / 12, 0, 1));
        return a.ring.rad.map((v, j) => lerp(v, b.ring.rad[j], t) + more);
      };
      /* An outer layer keeps clear of the one inside it all the way round, not just in its total. */
      if (opts.inside && f.figure) list.forEach(c => opts.inside.forEach(at => {
        const rad = c.floor && at(c.ring.y);
        if (!rad) return;
        c.floor = c.floor.map((v, j) => Math.max(v, rad[j] + 0.7));
        c.ring = Object.assign({}, c.ring, { rad: c.ring.rad.map((v, j) => Math.max(v, c.floor[j])) });
      }));
      const passes = Math.round(lerp(10, 5, clamp(stuff.soft, 0.3, 0.9) / 0.9));
      if (skirt) {
        if (f.figure) {
          drape(list, passes); useUp(list, folds);
          /* Folds that a top lies on are pressed flat; they open below its hem. */
          if (opts.covered) list.forEach(c => { if (c.deep) c.deep *= clamp((opts.covered - 12 - c.ring.y) / 12, 0, 1); });
          return Object.assign(WP.cutSkirt(g, f, list, { clear, chart: gm, paint: opts.paint, covered: opts.covered, waist: waistTop(f), cloth: stuff, folds }), { girthAt, outline });
        }
        if (opts.paint) list.forEach(c => { c.paint = opts.paint(c.ring.y > (hipY + waistY) / 2 ? 'waist' : 'hip'); });
        return Object.assign([shell(g.id + '_body', list, color, map, opts.hot)], { girthAt });
      }
      /* Shoulders up to the neckline. */
      (f.figure ? [0.12, 0.26, 0.4, 0.54, 0.68, 0.8, 0.9] : [0.3, 0.62, 0.84]).forEach(t => {
        const y = lerp(top, f.y.neck, t), body = f.at(y);
        list.push({ ring: fitRing(body, perimeter(ringPoints(body, SEG)) + clear * TAU), gap: 0, strain: 0 });
      });
      if (f.figure) { drape(list, passes); useUp(list, folds); return Object.assign(WP.cutTop(g, f, list, { clear, chart: gm, paint: opts.paint, spare: gm.hip - shape.hip, cloth: stuff, folds, underArm: opts.underArm }), { girthAt, outline }); }
      /* Fit map: each band of the garment takes the colour of the zone it covers. */
      if (opts.paint) list.forEach(c => { c.paint = opts.paint(c.ring.y < (hipY + waistY) / 2 ? 'hip' : c.ring.y < (waistY + chestY) / 2 ? 'waist' : 'chest'); });
      parts.push(shell(g.id + '_body', list, color, map, opts.hot));

      if (g.sleeve) {
        const long = gm.sleeve > 30;
        const end = clamp((gm.sleeve + 2) / f.L, 0.15, 1.04);
        [-1, 1].forEach(side => parts.push(sleeveTube(g.id + '_sleeve' + side, f, side, -0.04, end,
          t => long ? interp([[0.12, gm.bicep], [0.28, gm.bicep], [0.6, gm.bicep * 0.82], [1, gm.bicep * 0.6]], t) : gm.bicep,
          opts.paint ? opts.paint('bicep') : color, map && !opts.paint, g.stretch, over('upperArm'), opts.hot)));
      }
    } else {
      /* Trousers: waistband and seat, then two legs cut to the chart's inseam. */
      const stops = [[f.I, gm.hip * 0.94], [f.y.lowHip, gm.hip * 0.98], [f.y.hip, gm.hip], [f.y.waist, gm.waist]];
      const list = [], snug = g.kind === 'leggings' ? 0.35 : clear;
      for (let i = 0; i <= 18; i++) {
        const y = lerp(f.I - 1, f.y.waist + 1, i / 18);
        const mine = f.figure ? interp([[f.I, shape.hip * 0.9], [f.y.lowHip, shape.hip * 0.96], [f.y.hip, shape.hip], [f.y.waist, shape.waist]], y) : 0;
        list.push(cloth(f.at(y), interp(stops, y), g.stretch, snug, 0, extra(y), mine));
      }
      if (f.figure) drape(list, 4);
      if (opts.paint) list.forEach(c => { c.paint = opts.paint(f.figure && c.ring.y < f.I + 1.5 ? 'thigh' : c.ring.y > (f.y.hip + f.y.waist) / 2 ? 'waist' : 'hip'); });
      parts.push(shell(g.id + '_seat', list, color, map, opts.hot));
      const seat = list.map(c => [c.ring.y, perimeter(ringPoints(c.ring, SEG))]);
      parts.girthAt = y => y >= seat[0][0] && y <= seat[seat.length - 1][0] ? interp(seat, y) : 0;
      /* over a real foot the leg ends where a shoe begins */
      const hemY = Math.max(f.figure ? f.H * 0.047 : 5, f.I - gm.inseam);
      if (f.figure) return WP.cutJeans(g, f, list, { clear: snug, chart: gm, paint: opts.paint, hemY, covered: opts.covered, cloth: stuff });
      const girth = WP.legStops(gm, hemY, f);
      [-1, 1].forEach(side => {
        const rings = [], colors = [];
        for (let i = 0; i <= 34; i++) {
          const y = lerp(hemY, f.I + 0.07 * f.T, i / 34), l = f.legAt(y), size_ = interp(girth, y);
          let C = Math.max(size_, l.C + snug * TAU);
          if (gm.inseam > f.I - 5 && y < 18) C += Math.sin(y * 1.9) * 1.6;
          const r = C / TAU, ring = [];
          for (let j = 0; j < 32; j++) { const th = TAU * j / 32; ring.push([side * l.x + r * Math.cos(th), y, l.cz + r * Math.sin(th)]); }
          rings.push(ring);
          /* a real thigh widens towards the hip, so colour it by the tape measurement the advice uses */
          const strain = y > f.I + 1 ? 0 : clamp((l.C + (y > f.I * 0.75 ? over('thigh') : over('calf')) - size_) / size_ / g.stretch, 0, 1);
          for (let j = 0; j < 32; j++) colors.push(opts.paint ? opts.paint('thigh') : map ? WP.mix(color, opts.hot || HOT, strain * 0.92) : color);
        }
        const part = loft(g.id + '_leg' + side, rings, {});
        part.colors = colors; part.doubleSide = true;
        parts.push(part);
      });
    }
    return parts;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
