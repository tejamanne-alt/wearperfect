/* Kinds of clothes, the cloth they are made of, and clothes that people add with their own measurements.
   All numbers are the garment's own, in cm and all the way round. The cloth decides how much room a
   garment needs, how far it stretches, and how it hangs; it never changes the size of the garment. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp, TAU } = WP.util;

  /* ---------- Cloth ----------
     stretch: how much longer it gets before it stops, as a share of its size.
     thick:   in cm. Thick cloth takes up room inside.
     soft:    0 stands away from the body like card, 1 falls straight down in folds.
     The rest is how it looks: threads, how strong its creases are, and how dull it is.
     These are usual values for each kind of cloth, not measurements of one roll. */
  const cloth = (id, name, stretch, thick, soft, look) => Object.assign({ id, name, stretch, thick, soft, weave: null, grain: 0.05, fold: 1, wide: 1, rough: 0.88 }, look);
  WP.CLOTHS = [
    cloth('jersey', 'T-shirt cotton', 0.18, 0.08, 0.55, { grain: 0.055 }),
    cloth('cotton', 'Shirt cotton', 0.02, 0.05, 0.45, { weave: 'check', fold: 1.15 }),
    cloth('linen', 'Linen', 0.015, 0.06, 0.4, { weave: 'slub', grain: 0.07, fold: 1.25, creased: true, rough: 0.94 }),
    cloth('polyester', 'Polyester', 0.03, 0.05, 0.65, { weave: 'fine', grain: 0.02, fold: 0.9, rough: 0.6 }),
    cloth('viscose', 'Viscose (rayon)', 0.03, 0.04, 0.9, { grain: 0.03, fold: 1.1, wide: 1.25, rough: 0.7 }),
    cloth('silk', 'Silk or satin', 0.01, 0.03, 1, { grain: 0.012, fold: 1.3, wide: 1.4, rough: 0.36 }),
    cloth('denim', 'Denim, no stretch', 0.01, 0.12, 0.15, { weave: 'twill', grain: 0.16, rough: 0.95 }),
    cloth('sdenim', 'Stretch denim', 0.05, 0.1, 0.25, { weave: 'twill', grain: 0.16, rough: 0.95 }),
    cloth('wool', 'Suit wool', 0.03, 0.08, 0.5, { weave: 'finetwill', grain: 0.07, fold: 0.8, rough: 0.92 }),
    cloth('knit', 'Knitted wool', 0.25, 0.35, 0.5, { weave: 'knit', grain: 0.06, fold: 0.7, wide: 1.5, rough: 1 }),
    cloth('fleece', 'Fleece', 0.12, 0.3, 0.3, { grain: 0.11, fold: 0.6, wide: 1.5, rough: 1 }),
    cloth('sport', 'Sports stretch', 0.35, 0.07, 0.6, { weave: 'fine', grain: 0.015, fold: 0.35, rough: 0.55 }),
    cloth('leather', 'Leather', 0.02, 0.14, 0.05, { weave: 'pebble', grain: 0.03, fold: 0.85, wide: 0.8, rough: 0.42 }),
    cloth('ponte', 'Thick jersey', 0.10, 0.1, 0.5, { grain: 0.045 })
  ];
  WP.cloth = id => WP.CLOTHS.find(c => c.id === id) || WP.CLOTHS[0];
  /* "Does not stretch. Thick and stiff." */
  WP.clothWords = function (c) {
    const stretch = c.stretch < 0.04 ? 'Does not stretch' : c.stretch < 0.09 ? 'Stretches a little' : c.stretch < 0.22 ? 'Stretches' : 'Stretches a lot';
    const hang = [c.thick > 0.2 ? 'thick' : '', c.soft >= 0.8 ? 'falls in soft folds' : c.soft <= 0.2 ? 'stiff' : ''].filter(Boolean).join(' and ');
    return stretch + (hang ? ', ' + hang : '') + '.';
  };

  /* ---------- Kinds of clothes ----------
     ask:  the measurements a garment cannot do without; more: the others, guessed when they are missing.
     room: how much bigger than the body it should be, from [tight, loose], in cloth that does not stretch.
     m, f: a usual size M for a man and a woman; step: how much each number changes from one size to the next. */
  const TOP = { chest: 8, waist: 8, hip: 8, shoulder: 1.8, sleeve: 0.8, length: 2, bicep: 2.4 }, LEG = { waist: 8, hip: 7, thigh: 3.6, knee: 2, hem: 1.2, inseam: 0.8 };
  const kind = (id, name, slot, cloth, ask, more, room, m, f, step, extra) => Object.assign({ id, name, slot, cloth, ask, more, room, m, f, step }, extra);
  const trunk = ['waist', 'hip', 'shoulder', 'sleeve', 'bicep'], leg = ['thigh', 'knee', 'hem'];
  WP.KINDS = [
    kind('tee', 'T-shirt', 'top', 'jersey', ['chest', 'length'], trunk, { chest: [6, 12], waist: [6, 23], hip: [5, 17], bicep: [3.5, 11] },
      { chest: 103, waist: 98, hip: 103, shoulder: 45, sleeve: 21, length: 70, bicep: 35 }, { chest: 94, waist: 86, hip: 101, shoulder: 38, sleeve: 16, length: 62, bicep: 30 }, TOP, { sleeve: true }),
    kind('longtee', 'Long-sleeve top', 'top', 'jersey', ['chest', 'length'], trunk, { chest: [6, 12], waist: [6, 23], hip: [5, 17], bicep: [3.5, 11] },
      { chest: 104, waist: 99, hip: 103, shoulder: 45, sleeve: 61, length: 71, bicep: 36 }, { chest: 95, waist: 87, hip: 101, shoulder: 38.5, sleeve: 57, length: 63, bicep: 31 }, TOP, { sleeve: true }),
    kind('vest', 'Sleeveless top', 'top', 'jersey', ['chest', 'length'], ['waist', 'hip'], { chest: [5, 12], waist: [5, 23], hip: [4, 17] },
      { chest: 101, waist: 97, hip: 102, length: 70 }, { chest: 93, waist: 85, hip: 100, length: 61 }, TOP),
    kind('shirt', 'Shirt or blouse', 'top', 'cotton', ['chest', 'length'], trunk, { chest: [6.5, 18], waist: [4.5, 22], hip: [3.5, 18], bicep: [1.5, 11] },
      { chest: 110, waist: 102, hip: 108, shoulder: 46.5, sleeve: 61, length: 76, bicep: 38 }, { chest: 101, waist: 90, hip: 105, shoulder: 39.5, sleeve: 57, length: 66, bicep: 33 }, TOP, { sleeve: true }),
    kind('sweater', 'Sweater', 'top', 'knit', ['chest', 'length'], trunk, { chest: [7, 24], waist: [6, 30], hip: [3, 22], bicep: [4, 15] },
      { chest: 111, waist: 106, hip: 105, shoulder: 47, sleeve: 62, length: 69, bicep: 40 }, { chest: 103, waist: 96, hip: 101, shoulder: 40, sleeve: 58, length: 62, bicep: 35 }, TOP, { sleeve: true }),
    kind('jacket', 'Jacket or coat', 'outer', 'polyester', ['chest', 'length'], trunk, { chest: [10, 28], waist: [9, 34], hip: [7, 28], bicep: [5, 18] },
      { chest: 118, waist: 112, hip: 116, shoulder: 48, sleeve: 63, length: 72, bicep: 44 }, { chest: 109, waist: 99, hip: 113, shoulder: 41, sleeve: 59, length: 66, bicep: 39 }, TOP, { sleeve: true }),
    kind('dress', 'Dress', 'full', 'ponte', ['chest', 'waist', 'length'], ['hip', 'shoulder', 'sleeve', 'bicep', 'hem'], { chest: [3.5, 11], waist: [3.5, 14], hip: [3.5, 14], bicep: [3.5, 11] },
      { chest: 105, waist: 96, hip: 110, shoulder: 45, length: 105, hem: 116, bicep: 36 }, { chest: 94, waist: 78, hip: 103, shoulder: 37, length: 98, hem: 98, bicep: 31 }, Object.assign({}, TOP, { hem: 8, length: 1 }), { sleeve: true, bare: true }),
    kind('skirt', 'Skirt', 'bottom', 'cotton', ['waist', 'length'], ['hip', 'hem'], { waist: [0.5, 5], hip: [3, 14] },
      { waist: 88, hip: 110, hem: 126, length: 60 }, { waist: 78, hip: 107, hem: 122, length: 58 }, { waist: 8, hip: 7, hem: 8, length: 1 }),
    kind('jeans', 'Jeans', 'bottom', 'sdenim', ['waist', 'inseam'], ['hip'].concat(leg), { waist: [0, 4.5], hip: [1.5, 8.5], thigh: [1.5, 8] },
      { waist: 86, hip: 101, thigh: 59, inseam: 79, knee: 41, hem: 33 }, { waist: 76, hip: 101, thigh: 59, inseam: 75, knee: 37, hem: 29 }, LEG),
    kind('trousers', 'Trousers', 'bottom', 'wool', ['waist', 'inseam'], ['hip'].concat(leg), { waist: [0.5, 5], hip: [3, 13], thigh: [3, 15] },
      { waist: 88, hip: 108, thigh: 66, inseam: 79, knee: 48, hem: 39 }, { waist: 79, hip: 107, thigh: 64, inseam: 75, knee: 44, hem: 36 }, LEG),
    kind('leggings', 'Leggings', 'bottom', 'sport', ['waist', 'inseam'], ['hip'].concat(leg), { waist: [0, 3], hip: [1, 4], thigh: [1, 4] },
      { waist: 76, hip: 96, thigh: 55, inseam: 72, knee: 36, hem: 23 }, { waist: 68, hip: 94, thigh: 53, inseam: 68, knee: 33, hem: 20 }, LEG),
    kind('shorts', 'Shorts', 'bottom', 'cotton', ['waist', 'inseam'], ['hip', 'thigh', 'hem'], { waist: [0.5, 6], hip: [3, 16], thigh: [3, 18] },
      { waist: 88, hip: 110, thigh: 68, inseam: 20, hem: 62 }, { waist: 79, hip: 109, thigh: 66, inseam: 11, hem: 63 }, Object.assign({}, LEG, { hem: 3.4, inseam: 0.4 }))
  ];
  WP.kind = id => WP.KINDS.find(k => k.id === id);

  /* Where each number is taken. `girth`: goes all the way round, so half of it is what a tape reads on the flat garment. */
  WP.PLACES = {
    chest: { name: 'Chest', girth: true, flat: 'Across, from armpit to armpit', min: 55, max: 200 },
    waist: { name: 'Waist', girth: true, flat: 'Across the waist', min: 40, max: 190 },
    hip: { name: 'Hips', girth: true, flat: 'Across the widest part of the hips', min: 55, max: 220 },
    shoulder: { name: 'Shoulders', flat: 'From one shoulder seam to the other', min: 25, max: 75 },
    sleeve: { name: 'Sleeve', flat: 'From the shoulder seam to the end of the sleeve', min: 5, max: 85 },
    bicep: { name: 'Sleeve width', girth: true, flat: 'Across the widest part of the sleeve', min: 18, max: 80 },
    length: { name: 'Length', flat: 'From the top to the bottom edge', min: 20, max: 160 },
    inseam: { name: 'Inside leg', flat: 'From the crotch down to the bottom edge', min: 3, max: 100 },
    thigh: { name: 'Thigh', girth: true, flat: 'Across one leg, at the top', min: 30, max: 130 },
    knee: { name: 'Knee', girth: true, flat: 'Across one leg, at the knee', min: 20, max: 130 },
    hem: { name: 'Bottom edge', girth: true, flat: 'Across the bottom edge', min: 14, max: 500 }
  };
  /* On a top the lowest number is taken along its bottom edge; on trousers `hem` is one leg. */
  WP.placeOf = function (kindId, key) {
    const k = WP.kind(kindId), p = WP.PLACES[key];
    if (key === 'hip' && (k.slot === 'top' || k.slot === 'outer')) return Object.assign({}, p, { name: 'Bottom edge', flat: 'Across the bottom edge' });
    if (key === 'hem' && k.slot === 'bottom' && kindId !== 'skirt') return Object.assign({}, p, { name: 'Leg bottom', flat: 'Across one leg, at the bottom edge', max: 160 });
    if (key === 'waist' && k.slot === 'bottom') return Object.assign({}, p, { flat: 'Across the top edge' });
    if (key === 'length' && kindId === 'skirt') return Object.assign({}, p, { flat: 'From the waist down to the bottom edge', min: 15, max: 120 });
    if (key === 'length') return Object.assign({}, p, { flat: 'From the top of the shoulder to the bottom edge' });
    return p;
  };

  /* The room a kind of garment needs in one cloth. Stretch means it may be smaller; thickness takes room away. */
  WP.roomFor = function (kindId, clothId) {
    const k = WP.kind(kindId), c = WP.cloth(clothId), out = {};
    Object.keys(k.room).forEach(z => { const [lo, hi] = k.room[z], less = 28 * c.stretch, more = TAU * Math.max(0, c.thick - 0.1); out[z] = [+(lo - less + more).toFixed(1), +(hi + more).toFixed(1)]; });
    return out;
  };

  /* Fills in what is missing, going by the numbers there are: a garment two sizes up in the chest is two sizes up elsewhere. */
  WP.guessSizes = function (kindId, presentation, given) {
    const k = WP.kind(kindId), usual = presentation === 'female' ? k.f : k.m, out = {};
    const known = ['chest', 'waist', 'hip', 'thigh'].filter(z => given[z] !== undefined && usual[z]), steps = known.map(z => (given[z] - usual[z]) / k.step[z]);
    const n = steps.length ? steps.reduce((a, b) => a + b, 0) / steps.length : 0;
    k.ask.concat(k.more).forEach(z => {
      if (given[z] !== undefined) out[z] = given[z];
      else if (usual[z] !== undefined) out[z] = +(usual[z] + clamp(n, -6, 12) * (k.step[z] || 0)).toFixed(1);
    });
    if (kindId === 'dress' && given.sleeve === undefined) { delete out.sleeve; delete out.bicep; }
    /* neighbours agree: a wide bottom edge widens the hips and the knee, never the other way round */
    if (kindId === 'skirt' && given.hem === undefined) out.hem = +(out.hip + 4 + (out.length || 58) * 0.18).toFixed(1);
    if (kindId === 'dress' && given.hem === undefined) out.hem = +(out.hip * 0.95 + (out.length || 98) * 0.02).toFixed(1);
    if (given.hip === undefined && out.hip && out.waist > out.hip) out.hip = out.waist;
    if (given.waist === undefined && out.waist && k.slot !== 'bottom') out.waist = Math.max(out.waist, Math.min(out.chest, out.hip) * 0.86);
    if (out.knee && given.knee === undefined) out.knee = +Math.max(out.knee, Math.min(out.thigh, out.hem * 0.9)).toFixed(1);
    if (kindId === 'shorts' && given.hem === undefined) out.hem = +(out.thigh * 0.95).toFixed(1);
    return out;
  };

  /* A size of this kind that suits a body: what the empty boxes show before anything is typed. */
  WP.usualFor = function (kindId, clothId, presentation, body) {
    const k = WP.kind(kindId), usual = presentation === 'female' ? k.f : k.m, sizes = {};
    for (let i = -2; i <= 6; i++) { const m = sizes['s' + i] = {}; Object.keys(usual).forEach(z => { m[z] = +(usual[z] + i * (k.step[z] || 0)).toFixed(1); }); }
    const g = { kind: k.id, slot: k.slot, stretch: WP.cloth(clothId).stretch, ease: WP.roomFor(kindId, clothId), sizes: { [presentation]: sizes }, sleeve: false };
    if (k.bare || !k.sleeve) delete g.ease.bicep;
    const r = WP.recommendSize(g, body, presentation, 'regular');
    const pick = r.best || r.all[r.all.length - 1], out = Object.assign({}, sizes[pick.size]);
    /* One row of a chart rarely suits every place at once, so each number is moved to where it would fit. */
    pick.zones.forEach(z => { const e = g.ease[z.zone]; out[z.zone] = Math.round(Math.min(z.body + e[1], Math.max(z.body + e[0], out[z.zone]))); });
    return out;
  };

  /* ---------- A garment from someone's own numbers ----------
     spec: { id, kind, cloth, color, name, of: 'cloth' or 'body', person, sizes: [{ size: 'M', chest: 104, ... }] }
     With of: 'body' the chart gives the body each size is meant for, and the usual room is added.
     Everything is checked, because a spec can come from a stored or shared record. */
  const isColour = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  WP.cleanSpec = function (spec) {
    const k = spec && WP.kind(spec.kind);
    if (!k || !Array.isArray(spec.sizes) || typeof spec.id !== 'string' || !/^own_[a-z0-9]{1,24}$/.test(spec.id)) return null;
    const names = new Set(), keys = k.ask.concat(k.more);
    const sizes = spec.sizes.slice(0, 15).map(row => {
      const size = String((row && row.size) || '').trim().slice(0, 8), out = { size };
      if (!size || names.has(size) || size === 'size') return null;
      names.add(size);
      keys.forEach(z => { const p = WP.placeOf(k.id, z), v = row[z]; if (typeof v === 'number' && isFinite(v) && v >= p.min * 0.7 && v <= p.max * 1.3) out[z] = Math.round(v * 100) / 100; });
      return out[k.ask[0]] ? out : null;   /* the chest, or the waist of what is worn below: nothing can be said without it */
    }).filter(Boolean);
    if (!sizes.length) return null;
    return { id: spec.id, kind: k.id, cloth: WP.CLOTHS.some(c => c.id === spec.cloth) ? spec.cloth : k.cloth, color: isColour(spec.color) ? spec.color : '#7c9cc4',
      name: String(spec.name || '').trim().slice(0, 24) || k.name, of: spec.of === 'body' ? 'body' : 'cloth', flat: !!spec.flat, person: spec.person === 'female' ? 'female' : 'male', sizes };
  };
  WP.makeGarment = function (dirty) {
    const spec = WP.cleanSpec(dirty);
    if (!spec) return null;
    const k = WP.kind(spec.kind), c = WP.cloth(spec.cloth), ease = WP.roomFor(k.id, c.id), chart = {}, guessed = new Set();
    spec.sizes.forEach(row => {
      const given = Object.assign({}, row); delete given.size;
      if (spec.of === 'body') Object.keys(given).forEach(z => { if (ease[z] && z !== 'bicep') given[z] = +(given[z] + lerp(ease[z][0], ease[z][1], 0.3)).toFixed(1); });
      chart[row.size] = WP.guessSizes(k.id, spec.person, given);
      Object.keys(chart[row.size]).forEach(z => { if (row[z] === undefined) guessed.add(z); });
    });
    const all = Object.values(chart), sleeve = !!k.sleeve && all.every(m => m.sleeve);
    if (!sleeve) delete ease.bicep;
    /* wide on purpose is not "loose": a full skirt, or trousers with wide legs */
    if (k.id === 'skirt' && all.some(m => m.hem > m.hip * 1.25)) ease.hip[1] = 999;
    if (k.id === 'dress' && all.some(m => m.hem > m.hip * 1.35)) ease.hip[1] = 999;
    if (k.slot === 'bottom' && ease.thigh && all.some(m => m.hem > m.thigh * 0.85)) ease.thigh[1] = 999;
    return { id: spec.id, name: spec.name, kind: k.id, slot: k.slot, cloth: c.id, fabric: c.name, stretch: c.stretch, color: spec.color, sleeve, ease,
      sizes: { male: chart, female: chart }, own: spec, guessed: [...guessed] };
  };

  /* ---------- Reading a size chart ---------- */
  const PHRASES = [[/pit\s*(to|2|-)\s*pit|armpit\s*to\s*armpit|chest\s*width|bust\s*width|\bbust\b|\bptp\b/g, ' chest '], [/inside\s*leg|inner\s*leg|in[\s-]?seam/g, ' inseam '],
    [/leg\s*(opening|bottom|hem)|bottom\s*(opening|width|edge|hem)|\bcuff\b|\bsweep\b|hem\s*width|\bbottom\b/g, ' hem '], [/sleeve\s*(width|opening)|upper\s*arm|\bbiceps?\b/g, ' bicep '],
    [/sleeve\s*length|arm\s*length/g, ' sleeve '], [/shoulders?\s*(width|to\s*shoulder)|across\s*shoulders?|\bshoulders\b/g, ' shoulder '], [/(body|total|full|back|front|garment|skirt|dress|outer|overall)\s*length|\bhps\b/g, ' length '],
    [/waist\s*(width|band)|\bwaistband\b/g, ' waist '], [/hips?\s*width|\bhips\b|\bseat\b/g, ' hip '], [/thighs?\s*width|\bthighs\b/g, ' thigh ']];
  const number = text => {
    const t = String(text).replace(/[¼½¾]/g, c => ' ' + { '¼': '1/4', '½': '1/2', '¾': '3/4' }[c]).replace(/(\d),(\d)/g, '$1.$2');
    const one = s => { const m = /(\d+(?:\.\d+)?)(?:\s+(\d)\/(\d))?/.exec(s); return m ? +m[1] + (m[2] ? m[2] / m[3] : 0) : null; };
    const parts = t.split(/\s*(?:-|–|—|\bto\b)\s*/).map(one).filter(v => v !== null);   /* "96-101" is taken in the middle */
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  };
  const SIZE = /^(\d?x{0,4}[sl]|x{0,4}s|m|\d{1,2}xl|small|medium|large|one\s?size|\d{1,3}(\/\d{1,3})?)$/i;
  /* Takes a chart pasted from a shop page or a spreadsheet. Sizes may run down or across.
     Returns { unit, rows: [{ size, chest, ... }] } with the numbers as written, or null. */
  WP.readChart = function (text, kindId) {
    let t = String(text || '').toLowerCase().replace(/\r/g, '').slice(0, 8000);
    const unit = /\bcm\b|centimet/.test(t) ? 'cm' : /\bin\b|\binch|["”″]/.test(t) ? 'in' : null;
    PHRASES.forEach(([from, to]) => { t = t.replace(from, to); });
    const lines = t.split('\n').map(l => l.trim()).filter(Boolean), all = lines.join('\n');
    const by = /\t/.test(all) ? /\t/ : /\|/.test(all) ? /\|/ : /;/.test(all) ? /;/ : /,\s|,(?=[a-z])/.test(all) || /\d,\d+,/.test(all) ? /,/ : / {2,}/.test(lines[0]) && lines.length > 1 ? / {2,}/ : /\s+/;
    let grid = lines.map(l => l.split(by).map(c => c.trim())).map(r => { if (by.source === '\\|') { while (r.length && !r[0]) r.shift(); while (r.length && !r[r.length - 1]) r.pop(); } else while (r.length && !r[r.length - 1]) r.pop(); return r; })
      .filter(r => r.length > 1 && !r.every(c => /^[-:=\s]*$/.test(c)));
    if (!grid.length) return null;
    const keys = WP.kind(kindId).ask.concat(WP.kind(kindId).more);
    const keyOf = cell => {
      const word = cell.replace(/\(.*?\)|["”″]|\bcm\b|\bin(ch(es)?)?\b/g, ' ').trim(), found = Object.keys(WP.PLACES).find(k => new RegExp('\\b' + k + '\\b').test(word));
      const key = found === 'hem' && !keys.includes('hem') ? 'hip' : found;   /* the bottom edge of a top */
      return keys.includes(key) ? key : null;
    };
    const named = r => r.slice(1).filter(c => keyOf(c)).length, down = g => g.slice(1).filter(r => keyOf(r[0])).length;
    let head = grid.findIndex(r => named(r) > 0);
    if (head < 0 || down(grid) > named(grid[head])) {   /* sizes across the top: turn it round */
      const top = grid.findIndex(r => r.slice(1).filter(c => SIZE.test(c)).length > 0);
      if (top < 0) return null;
      const g = grid.slice(top), wide = Math.max(...g.map(r => r.length));
      /* the corner may be missing, which leaves the first row one cell short */
      if (g[0].length < wide) g[0].unshift('');
      grid = Array.from({ length: wide }, (_, i) => g.map(r => r[i] || '')); head = 0;
    }
    const top = grid[head].map(keyOf), rows = [], seen = new Set();
    grid.slice(head + 1).forEach(r => {
      const size = r[0].replace(/^size\s*/, '').toUpperCase().slice(0, 8), row = { size };
      if (!size || seen.has(size)) return;
      top.forEach((k, i) => { if (!k || !i || row[k] !== undefined) return; const v = number(r[i] || ''); if (v !== null && v > 0) row[k] = v; });
      if (Object.keys(row).length > 1) { rows.push(row); seen.add(size); }
    });
    return rows.length ? { unit, rows: rows.slice(0, 15) } : null;
  };

  /* ---------- A drawing of the flat garment, with a line for each measurement ---------- */
  const OUTLINE = {
    top: 'M42 22 L22 32 L8 66 L22 73 L31 56 L31 118 L89 118 L89 56 L98 73 L112 66 L98 32 L78 22 C72 32 48 32 42 22Z',
    long: 'M42 22 L22 32 L6 104 L19 108 L33 60 L31 122 L89 122 L87 60 L101 108 L114 104 L98 32 L78 22 C72 32 48 32 42 22Z',
    vest: 'M40 20 L34 22 C36 40 34 46 28 52 L30 120 L90 120 L92 52 C86 46 84 40 86 22 L80 20 C78 42 42 42 40 20Z',
    dress: 'M42 12 L36 14 C38 30 36 34 30 40 L38 66 L22 134 L98 134 L82 66 L90 40 C84 34 82 30 84 14 L78 12 C76 32 44 32 42 12Z',
    skirt: 'M40 16 L80 16 L82 24 L100 126 L20 126 L38 24Z',
    leg: 'M38 12 L82 12 L88 44 L84 130 L66 130 L60 54 L54 130 L36 130 L32 44Z',
    shorts: 'M36 24 L84 24 L92 96 L64 98 L60 66 L56 98 L28 96Z'
  };
  const LINES = {
    top: { chest: [31, 58, 89, 58], waist: [31, 84, 89, 84], hip: [31, 113, 89, 113], shoulder: [22, 27, 98, 27], sleeve: [101, 31, 115, 64], bicep: [14, 52, 30, 60], length: [68, 24, 68, 118] },
    long: { chest: [32, 62, 88, 62], waist: [32, 88, 88, 88], hip: [31, 117, 89, 117], shoulder: [22, 27, 98, 27], sleeve: [102, 31, 118, 103], bicep: [17, 56, 33, 61], length: [68, 24, 68, 122] },
    vest: { chest: [29, 56, 91, 56], waist: [30, 84, 90, 84], hip: [30, 115, 90, 115], length: [83, 20, 83, 120] },
    dress: { chest: [31, 42, 89, 42], waist: [38, 66, 82, 66], hip: [33, 88, 87, 88], shoulder: [36, 11, 84, 11], length: [74, 14, 74, 134], hem: [23, 129, 97, 129], sleeve: null, bicep: null },
    skirt: { waist: [40, 16, 80, 16], hip: [35, 46, 85, 46], length: [66, 16, 66, 126], hem: [21, 121, 99, 121] },
    leg: { waist: [38, 12, 82, 12], hip: [33, 38, 87, 38], thigh: [61, 58, 87, 58], knee: [64, 92, 85, 92], hem: [66, 126, 84, 126], inseam: [57, 56, 51, 130] },
    shorts: { waist: [36, 24, 84, 24], hip: [32, 54, 88, 54], thigh: [61, 72, 89, 72], hem: [64, 95, 91, 93], inseam: [57, 68, 53, 98] }
  };
  const SHAPE = { tee: 'top', longtee: 'long', shirt: 'long', sweater: 'long', jacket: 'long', vest: 'vest', dress: 'dress', skirt: 'skirt', shorts: 'shorts' };
  WP.sketch = kindId => { const s = SHAPE[kindId] || 'leg'; return { outline: OUTLINE[s], lines: LINES[s] }; };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
