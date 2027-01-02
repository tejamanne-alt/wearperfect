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
     slip:    how well it holds on to what it lies on; silk slides, wool and fleece do not.
     crease:  how much it creases when it is worn, as a share of its length: linen a lot, polyester hardly.
     The rest is how it looks: threads, how strong its creases are, and how dull it is.
     These are usual values for each kind of cloth, not measurements of one roll. */
  const cloth = (id, name, stretch, thick, soft, look) => Object.assign({ id, name, stretch, thick, soft, slip: 0.45, crease: 0.015, weave: null, grain: 0.05, fold: 1, wide: 1, rough: 0.88 }, look);
  WP.CLOTHS = [
    cloth('jersey', 'T-shirt cotton', 0.18, 0.08, 0.55, { crease: 0.012, grain: 0.055 }),
    cloth('cotton', 'Shirt cotton', 0.02, 0.05, 0.45, { crease: 0.024, weave: 'check', fold: 1.15 }),
    cloth('linen', 'Linen', 0.015, 0.06, 0.4, { crease: 0.04, weave: 'slub', grain: 0.07, fold: 1.25, rough: 0.94 }),
    cloth('polyester', 'Polyester', 0.03, 0.05, 0.65, { crease: 0.008, slip: 0.3, weave: 'fine', grain: 0.02, fold: 0.9, rough: 0.6 }),
    cloth('viscose', 'Viscose (rayon)', 0.03, 0.04, 0.9, { crease: 0.014, slip: 0.3, grain: 0.03, fold: 1.1, wide: 1.25, rough: 0.7 }),
    cloth('silk', 'Silk or satin', 0.01, 0.03, 1, { crease: 0.01, slip: 0.15, grain: 0.012, fold: 1.3, wide: 1.4, rough: 0.36 }),
    cloth('denim', 'Denim, no stretch', 0.01, 0.12, 0.15, { crease: 0.016, weave: 'twill', grain: 0.16, rough: 0.95 }),
    cloth('sdenim', 'Stretch denim', 0.05, 0.1, 0.25, { crease: 0.014, weave: 'twill', grain: 0.16, rough: 0.95 }),
    cloth('wool', 'Suit wool', 0.03, 0.08, 0.5, { crease: 0.009, weave: 'finetwill', grain: 0.07, fold: 0.8, rough: 0.92 }),
    cloth('knit', 'Knitted wool', 0.25, 0.35, 0.5, { crease: 0.006, slip: 0.7, weave: 'knit', grain: 0.06, fold: 0.7, wide: 1.5, rough: 1 }),
    cloth('fleece', 'Fleece', 0.12, 0.3, 0.3, { crease: 0.006, slip: 0.8, grain: 0.11, fold: 0.6, wide: 1.5, rough: 1 }),
    cloth('sport', 'Sports stretch', 0.35, 0.07, 0.6, { crease: 0.006, weave: 'fine', grain: 0.015, fold: 0.35, rough: 0.55 }),
    cloth('leather', 'Leather', 0.02, 0.14, 0.05, { crease: 0.014, slip: 0.35, weave: 'pebble', grain: 0.03, fold: 0.85, wide: 0.8, rough: 0.42 }),
    cloth('ponte', 'Thick jersey', 0.10, 0.1, 0.5, { crease: 0.007, grain: 0.045 })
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
      { chest: 111, waist: 106, hip: 105, shoulder: 47, sleeve: 62, length: 69, bicep: 40 }, { chest: 103, waist: 96, hip: 101, shoulder: 40, sleeve: 58, length: 62, bicep: 35 }, TOP, { sleeve: true, ribbed: true }),
    kind('kurta', 'Kurta or tunic', 'top', 'cotton', ['chest', 'length'], trunk.concat('hem'), { chest: [6.5, 20], waist: [4.5, 26], hip: [4, 26], bicep: [1.5, 12] },
      { chest: 110, waist: 106, hip: 114, shoulder: 46, sleeve: 61, length: 102, hem: 122, bicep: 38 }, { chest: 99, waist: 90, hip: 108, shoulder: 38.5, sleeve: 46, length: 106, hem: 116, bicep: 33 }, Object.assign({}, TOP, { hem: 8, length: 1 }), { sleeve: true }),
    kind('jacket', 'Jacket or coat', 'outer', 'polyester', ['chest', 'length'], trunk, { chest: [10, 28], waist: [9, 34], hip: [7, 28], bicep: [5, 18] },
      { chest: 118, waist: 112, hip: 116, shoulder: 48, sleeve: 63, length: 72, bicep: 44 }, { chest: 109, waist: 99, hip: 113, shoulder: 41, sleeve: 59, length: 66, bicep: 39 }, TOP, { sleeve: true }),
    kind('dress', 'Dress', 'full', 'ponte', ['chest', 'waist', 'length'], ['hip', 'shoulder', 'sleeve', 'bicep', 'hem'], { chest: [3.5, 11], waist: [3.5, 14], hip: [3.5, 14], bicep: [3.5, 11] },
      { chest: 105, waist: 96, hip: 110, shoulder: 45, length: 105, hem: 116, bicep: 36 }, { chest: 94, waist: 78, hip: 103, shoulder: 37, length: 98, hem: 98, bicep: 31 }, Object.assign({}, TOP, { hem: 8, length: 1 }), { sleeve: true, bare: true }),
    kind('skirt', 'Skirt', 'bottom', 'cotton', ['waist', 'length'], ['hip', 'hem'], { waist: [0.5, 5], hip: [3, 14] },
      { waist: 88, hip: 110, hem: 126, length: 60 }, { waist: 78, hip: 107, hem: 122, length: 58 }, { waist: 8, hip: 7, hem: 8, length: 1 }),
    kind('jeans', 'Jeans', 'bottom', 'sdenim', ['waist', 'inseam'], ['hip'].concat(leg), { waist: [0, 4.5], hip: [1.5, 8.5], thigh: [1.5, 8] },
      { waist: 86, hip: 103, thigh: 61, inseam: 79, knee: 46, hem: 41 }, { waist: 76, hip: 101, thigh: 59, inseam: 75, knee: 43, hem: 37 }, LEG),   /* straight legs, until a chart says otherwise */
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
    if (key === 'hip' && (k.slot === 'top' || k.slot === 'outer') && !k.more.includes('hem')) return Object.assign({}, p, { name: 'Bottom edge', flat: 'Across the bottom edge' });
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
  /* `short`: the sleeves are short, but nobody said how long they are. `seen`: the length of a size M as a photo shows it. */
  const SHORT_SLEEVE = { male: 24, female: 20 };
  WP.guessSizes = function (kindId, presentation, given, short, seen) {
    const k = WP.kind(kindId), usual = presentation === 'female' ? k.f : k.m, out = {};
    const known = ['chest', 'waist', 'hip', 'thigh'].filter(z => given[z] !== undefined && usual[z]), steps = known.map(z => (given[z] - usual[z]) / k.step[z]);
    const n = steps.length ? steps.reduce((a, b) => a + b, 0) / steps.length : 0;
    k.ask.concat(k.more).forEach(z => {
      if (given[z] !== undefined) out[z] = given[z];
      else if (usual[z] !== undefined) out[z] = +(usual[z] + clamp(n, -6, 12) * (k.step[z] || 0)).toFixed(1);
    });
    if (given.length === undefined && usual.length) {
      if (seen) out.length = +(out.length - usual.length + seen).toFixed(1);
      else if (short && kindId === 'shirt') out.length = +(out.length - 4).toFixed(1);   /* made to hang out, so cut shorter */
    }
    if (short && k.sleeve && given.sleeve === undefined) out.sleeve = SHORT_SLEEVE[presentation === 'female' ? 'female' : 'male'];
    else if (kindId === 'dress' && given.sleeve === undefined) { delete out.sleeve; delete out.bicep; }
    /* neighbours agree: a wide bottom edge widens the hips and the knee, never the other way round */
    if (kindId === 'skirt' && given.hem === undefined) out.hem = +(out.hip + 4 + (out.length || 58) * 0.18).toFixed(1);
    if (kindId === 'dress' && given.hem === undefined) out.hem = +(out.hip * 0.95 + (out.length || 98) * 0.02).toFixed(1);
    if (given.hip === undefined && out.hip && out.waist > out.hip) out.hip = out.waist;
    if (given.waist === undefined && out.waist && k.slot !== 'bottom') out.waist = Math.max(out.waist, Math.min(out.chest, out.hip) * 0.86);
    if (out.knee && given.knee === undefined) out.knee = +((out.thigh + out.hem) / 2 * 0.91).toFixed(1);   /* slim or wide, the knee lies between the two */
    if (kindId === 'kurta' && given.hem === undefined) out.hem = +(out.hip + 6).toFixed(1);
    if (kindId === 'shorts' && given.hem === undefined) out.hem = +(out.thigh * 0.95).toFixed(1);
    return out;
  };

  /* A size of this kind that suits a body: what the empty boxes show before anything is typed. */
  WP.usualFor = function (kindId, clothId, presentation, body) {
    const k = WP.kind(kindId), usual = presentation === 'female' ? k.f : k.m, sizes = {};
    for (let i = -2; i <= 6; i++) { const m = sizes['s' + i] = {}; Object.keys(usual).forEach(z => { m[z] = +(usual[z] + i * (k.step[z] || 0)).toFixed(1); }); }
    const g = { kind: k.id, slot: k.slot, stretch: WP.cloth(clothId).stretch, ease: WP.roomFor(kindId, clothId), sizes: { [presentation]: sizes }, sleeve: false, give: k.ribbed ? { hip: 0.6 } : null };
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
  const LONGEST = WP.LONGEST_SIZE = 16, MOST = 30;   /* letters in the name of a size, and sizes in a chart */
  /* Nobody knows the sizes: then the garment is drawn in the usual size for the body, and no word is said about the fit.
     These rows are only for drawing; their names start with ~ and are never shown. */
  const usualRows = k => Array.from({ length: 14 }, (_, i) => i - 4).map(i => ({ i, name: '~' + (i + 4) }));
  /* Where it came from: a plain https address, a few short texts and what the shop says about it. */
  function cleanShop(s) {
    if (!s || typeof s !== 'object') return null;
    const text = (v, most) => String(typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, most); let link = '';
    try { const u = new URL(text(s.link, 1000)); if (u.protocol === 'https:' && !u.username && !u.password) link = u.href; } catch (e) { /* then without a link */ }
    const out = { link, brand: text(s.brand, 40), price: text(s.price, 24) };
    const title = text(s.title, 120), facts = (Array.isArray(s.facts) ? s.facts : []).filter(f => Array.isArray(f)).slice(0, 16).map(f => [text(f[0], 40), text(f[1], 200)]).filter(f => f[0] && f[1]);
    if (title) out.title = title; if (facts.length) out.facts = facts;
    return out.link || out.brand || out.price || title ? out : null;
  }
  const isColour = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  WP.cleanSpec = function (spec) {
    const k = spec && WP.kind(spec.kind);
    if (!k || !Array.isArray(spec.sizes) || typeof spec.id !== 'string' || !/^own_[a-z0-9]{1,24}$/.test(spec.id)) return null;
    const names = new Set(), keys = k.ask.concat(k.more);
    const sizes = spec.sizes.slice(0, MOST).map(row => {
      const size = String((row && row.size) || '').trim().slice(0, LONGEST), out = { size };
      if (!size || names.has(size) || size === 'size') return null;
      names.add(size);
      keys.forEach(z => { const p = WP.placeOf(k.id, z), v = row[z]; if (typeof v === 'number' && isFinite(v) && v >= p.min * 0.7 && v <= p.max * 1.3) out[z] = Math.round(v * 100) / 100; });
      return out[k.ask[0]] ? out : null;   /* the chest, or the waist of what is worn below: nothing can be said without it */
    }).filter(Boolean);
    if (!sizes.length && !spec.unsized) return null;
    const photo = typeof spec.photo === 'string' && /^ph_[a-z0-9]{1,24}$/.test(spec.photo) ? spec.photo : null, shop = cleanShop(spec.shop), at = k.slot !== 'bottom' && WP.placeOf(k.id, 'length'), seen = at && typeof spec.seen === 'number' && spec.seen >= at.min && spec.seen <= at.max ? Math.round(spec.seen) : 0;
    return Object.assign({ id: spec.id, kind: k.id, cloth: WP.CLOTHS.some(c => c.id === spec.cloth) ? spec.cloth : k.cloth, color: isColour(spec.color) ? spec.color : '#7c9cc4',
      name: String(spec.name || '').trim().slice(0, 24) || k.name, of: spec.of === 'body' ? 'body' : 'cloth', flat: !!spec.flat, person: spec.person === 'female' ? 'female' : 'male', sizes: spec.unsized ? [] : sizes },
      spec.unsized ? { unsized: true } : null, spec.short && k.sleeve ? { short: true } : null, seen ? { seen } : null, photo ? { photo } : null, shop ? { shop } : null);
  };
  WP.makeGarment = function (dirty) {
    const spec = WP.cleanSpec(dirty);
    if (!spec) return null;
    const k = WP.kind(spec.kind), c = WP.cloth(spec.cloth), ease = WP.roomFor(k.id, c.id), chart = {}, guessed = new Set();
    const usual = spec.person === 'female' ? k.f : k.m;
    if (spec.unsized) usualRows(k).forEach(({ i, name }) => { const row = {}; Object.keys(usual).forEach(z => { row[z] = +(usual[z] + i * (k.step[z] || 0)).toFixed(1); guessed.add(z); }); if (spec.short) row.sleeve = undefined; if (spec.short || spec.seen) row.length = undefined; chart[name] = WP.guessSizes(k.id, spec.person, JSON.parse(JSON.stringify(row)), spec.short, spec.seen); });
    spec.sizes.forEach(row => {
      const given = Object.assign({}, row); delete given.size;
      if (spec.of === 'body') Object.keys(given).forEach(z => { if (ease[z] && z !== 'bicep') given[z] = +(given[z] + lerp(ease[z][0], ease[z][1], 0.3)).toFixed(1); });
      chart[row.size] = WP.guessSizes(k.id, spec.person, given, spec.short, spec.seen);
      Object.keys(chart[row.size]).forEach(z => { if (row[z] === undefined) guessed.add(z); });
    });
    const all = Object.values(chart), sleeve = !!k.sleeve && all.every(m => m.sleeve);
    if (!sleeve) delete ease.bicep;
    /* A ribbed bottom edge is knitted narrow and opens up to go round the hips, so it may be much smaller than they are. */
    const give = k.ribbed ? { hip: 0.6 } : null;
    if (give) ease.hip[0] = -45;
    /* wide on purpose is not "loose": a full skirt, or trousers with wide legs */
    if (k.id === 'skirt' && all.some(m => m.hem > m.hip * 1.25)) ease.hip[1] = 999;
    if (k.id === 'dress' && all.some(m => m.hem > m.hip * 1.35)) ease.hip[1] = 999;
    if (k.slot === 'bottom' && ease.thigh && all.some(m => m.hem > m.thigh * 0.85)) ease.thigh[1] = 999;
    return { id: spec.id, name: spec.name, kind: k.id, slot: k.slot, cloth: c.id, fabric: c.name, stretch: c.stretch, color: spec.color, sleeve, ease,
      sizes: { male: chart, female: chart }, order: spec.unsized ? Object.keys(chart) : spec.sizes.map(row => row.size), give, own: spec, guessed: [...guessed], unsized: !!spec.unsized, photo: spec.photo || null };
  };

  /* ---------- Reading a size chart ---------- */
  const PHRASES = [[/pit\s*(to|2|-)\s*pit|armpit\s*to\s*armpit|(?:chest|bust|body)\s*width|^\s*width\s*$|\bbust\b|\bptp\b/g, ' chest '], [/inside\s*leg|inner\s*leg|in[\s-]?seam/g, ' inseam '],
    [/leg\s*(opening|bottom|hem)|bottom\s*(opening|width|edge|hem)|\bsweep\b|hem\s*width|\bbottom\b/g, ' hem '], [/sleeve\s*width|upper\s*arm|\bbiceps?\b/g, ' bicep '],
    [/sleeve\s*length|arm\s*length/g, ' sleeve '], [/shoulders?\s*(width|to\s*shoulder)|across\s*shoulders?|\bshoulders\b/g, ' shoulder '], [/(body|total|full|back|front|garment|skirt|dress|outer|overall)\s*length|\bhps\b/g, ' length '],
    [/waist\s*(width|band)|\bwaistband\b/g, ' waist '], [/hips?\s*width|\bhips\b|\bseat\b/g, ' hip '], [/thighs?\s*width|\bthighs\b/g, ' thigh ']];
  const inPlainWords = text => PHRASES.reduce((t, [from, to]) => t.replace(from, to), text);
  const INCH = /["”″]|''|\binch|\d\s*in\b|\(\s*in\.?\s*\)|[\s,]in\.?$/, CM = /(?:\b|\d)cms?\b|centimet/;
  /* Written in one of these parts a tape can be read; 28/30 is a size, not a part of an inch. */
  const isPart = (n, d) => n > 0 && n < d && [2, 3, 4, 5, 8, 16, 32].includes(d);
  /* Every number in a cell with its unit, if it names one. "96-101" is taken in the middle. */
  function numbers(cell) {
    const t = String(cell).replace(/[¼-¾⅐-⅞]/g, c => ' ' + c.normalize('NFKC')).replace(/⁄/g, '/').replace(/(\d),(\d)/g, '$1.$2');
    const find = /(\d+(?:\.\d+)?)(?:[\s-]+(\d{1,2})\s*\/\s*(\d{1,2})(?!\d))?/g, out = [];
    for (let m, end = 0; (m = find.exec(t));) {
      let v = +m[1], stop = m.index + m[1].length;
      if (m[2] && isPart(+m[2], +m[3])) { v += m[2] / m[3]; stop = find.lastIndex; }
      const mark = /^\s*(cms?\b|centimet\w*|["”″]|''|in(?:ch(?:es)?)?\b)/.exec(t.slice(stop)), unit = mark ? (mark[1][0] === 'c' ? 'cm' : 'in') : null, last = out[out.length - 1];
      if (mark) stop += mark[0].length;
      if (last && /^\s*(?:-|–|—|to)\s*$/.test(t.slice(end, m.index))) { last.all.push(v); last.unit = last.unit || unit; } else out.push({ all: [v], unit });
      find.lastIndex = end = stop;
    }
    return out.map(x => ({ unit: x.unit, range: x.all.length > 1, v: x.all.reduce((a, b) => a + b, 0) / x.all.length }));
  }
  /* The same length twice, in inches and in centimetres: 20.5" (52.0 cm), or 20.5 / 52. */
  const twice = list => {
    if (list.length < 2) return false;
    const [a, b] = [list[0].v, list[1].v].sort((x, y) => x - y);
    return a > 0 && b / a > 2.44 && b / a < 2.64 && !(list[0].unit && list[0].unit === list[1].unit);
  };
  function number(cell, unit) {
    const list = numbers(cell);
    if (!list.length) return null;
    if (twice(list)) { const named = list.slice(0, 2).find(x => x.unit === unit), two = [list[0].v, list[1].v]; return named ? named.v : unit === 'in' ? Math.min(...two) : Math.max(...two); }
    return list[0].v;
  }
  /* S, 3XL, Medium, XX-Large, 38, 00, EU 48, 32R, and two of them together: 38/M, M (38). */
  const LETTER = '(?:\\d{0,2}[\\s-]?x{0,5}[\\s-]?(?:s|l|small|large)|m|med|medium|\\d{1,2}x|(?:extra[\\s-]*)+(?:small|large)|(?:one|free)[\\s-]?size)(?:[\\s-]?(?:tall|short|petite|regular|long|t|p))?';
  const NUMBER = '(?:(?:us|uk|eu|it|fr|de|jp|au|in)[\\s-]?)?\\d{1,3}(?:\\.5)?(?:[\\s-]?[wrsl])?';
  const ANY = '(?:' + LETTER + '|' + NUMBER + ')', SIZE = new RegExp('^' + ANY + '(?:\\s*[/(|-]\\s*' + ANY + '\\s*\\)?)?$', 'i'), LETTERS = new RegExp('^' + LETTER + '$|^' + LETTER + '\\s*[/(|-]|[/(|-]\\s*' + LETTER + '\\s*\\)?$', 'i');
  /* Long words become the letters people know from labels: XXX-Large is 3XL. */
  function sizeName(cell) {
    const t = String(cell).replace(/^sizes?\b\s*[:.]?\s*/i, '').trim().toUpperCase();
    if (/^(ONE|FREE)[\s-]?SIZE$/.test(t)) return 'One size';
    return t.replace(/(?:(\d{1,2})[\s-]?X[\s-]?|(X+)[\s-]?|((?:EXTRA[\s-]*)+))?\b(SMALL|MEDIUM|LARGE)\b/g, (_, n, x, extra, word) => {
      const many = n ? +n : x ? x.length : extra ? extra.match(/EXTRA/g).length : 0;
      return word === 'MEDIUM' ? 'M' : (many > 2 ? many + 'X' : 'X'.repeat(many)) + word[0];
    }).slice(0, LONGEST);
  }
  /* A line of names may hold the same letters twice: 12 and 14 are both XL. Then a second line of names is joined to it,
     "XL 12" and "XL 14", so that no size is lost. An empty cell belongs to the letters before it. */
  const NO_NAME = /\brise\b|weight|height|length|width|neck|\bage\b|\bcup\b|band|price|strap|calf|ankle|wrist|\bkgs?\b|\blbs?\b/, A_NAME = /size|\b(us|uk|eur?|it|fr|de|jp|au|num\w*|alpha|letters?)\b/;
  const isName = cell => !!cell && SIZE.test(cell), different = list => new Set(list.filter(Boolean)).size;
  function sizeNames(head, body, isPlace) {
    const names = body.map(r => sizeName(r[0] || '')), others = [];
    for (let i = 1; i < head.length; i++) {
      const filled = body.filter(r => r[i]);
      if (isPlace(head[i]) || NO_NAME.test(head[i]) || filled.length < 2 || filled.filter(r => isName(r[i])).length < filled.length * 0.7) continue;
      let before = '';
      others.push({ told: A_NAME.test(head[i]), names: body.map((r, j) => {
        const other = isName(r[i]) ? sizeName(r[i]) : '', mine = names[j] || (other ? before : '');
        before = mine;
        const both = [mine, other].filter(Boolean).join(' ');
        return both.length > LONGEST ? other : both;
      }) });
    }
    const best = others.sort((a, b) => b.told - a.told || different(b.names) - different(a.names))[0];
    return best && different(best.names) > different(names) ? best.names : names;
  }
  /* How large a name says it is, among letters or among numbers; null when it does not say. */
  function rank(name) {
    const m = /(?:^|[^A-Z])(?:(\d{1,2})X|(X*))([SML])(?![A-Z])/.exec(' ' + name);
    if (m) return { by: 'letter', at: m[3] === 'M' ? 0 : (m[3] === 'L' ? 1 : -1) * (1 + (m[1] ? +m[1] : m[2].length)) };
    const n = /\d+/.exec(name);
    return n ? { by: 'number', at: n[0] === '00' ? -1 : +n[0] } : null;
  }
  /* What one heading says: the place, its unit, flat or round, and how plain the name is (0 is plainest). */
  function heading(cell, keys, legs) {
    const t = cell.toLowerCase(), bare = t.replace(/\(.*?\)/g, ' ');
    const places = text => Object.keys(WP.PLACES).map(k => [k, text.search(new RegExp('\\b' + k + '\\b'))]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]);
    if (!legs && /\bcuff|sleeve\s*(opening|hem)/.test(bare) && !/\bto\b/.test(bare)) return null;   /* the end of a sleeve is not asked for */
    const text = inPlainWords(legs ? bare.replace(/\bcuffs?\b/g, ' hem ') : bare), found = places(text)[0] || places(inPlainWords(t))[0];
    if (!found) return null;
    const key = found[0] === 'hem' && !keys.includes('hem') ? 'hip' : found[0];   /* the bottom edge of a top */
    const spare = text.replace(new RegExp('\\b' + found[0] + '\\b'), ' ').replace(/["”″]|\b(cms?|in|inch|inches|centimet\w*|circumference|girth|width|garment|measurements?)\b/g, ' ').trim().split(/[^a-z]+/).filter(Boolean);
    return { place: found[0], key: keys.includes(key) ? key : null,
      unit: CM.test(t) === INCH.test(t) ? null : CM.test(t) ? 'cm' : 'in',
      way: /circumference|\bgirth\b|\baround\b|\bround\b|\btotal\b/.test(t) ? 'round' : (found[0] !== 'bicep' && /\bwidth\b/.test(t)) || /\bacross\b|\bflat\b|\bhalf\b|1\/2|½|pit\s*(to|2|-)\s*pit|armpit\s*to|\bptp\b/.test(t) ? 'flat' : null,
      seam: found[0] === 'sleeve' && /\bshoulders?\b/.test(t),
      neck: found[0] === 'sleeve' && /cent(er|re)|\bcb|mid(dle)?\s*back|back\s*(of\s*(the\s*)?)?neck|from\s*(the\s*)?(back|neck)|neck\s*to/.test(t),
      plain: spare.length + (/\bsizes?\b|\bfixed\b|\bfits?\b|\bbody\b|\bnumeric\b/.test(t) ? 5 : 0) + (/stretch|extended|\bmax/.test(t) && !/relaxed|un-?stretch|not\s*stretch/.test(t) ? 3 : 0) };
  }
  /* With nothing but spaces between the cells, what belongs together is first moved together. */
  const gathered = line => inPlainWords(line.replace(/\s*\(\s*([^()]*?)\s*\)/g, (_, x) => '(' + x.replace(/\s+/g, '') + ')').replace(/(\d)\s+([¼-¾⅐-⅞])/g, '$1$2').replace(/(\d)\s+(\d{1,2})\s*[/⁄]\s*(\d{1,2})(?!\d)/g, (all, a, n, d) => isPart(+n, +d) ? a + '-' + n + '/' + d : all)
    .replace(/(\d)\s+(cms?\b|in\b|inch(?:es)?\b|["”″])/g, '$1$2').replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1-').replace(/\b(one|free|extra|x{1,5}|\dx)[\s-]+(size|small|large)\b/g, '$1-$2'));
  const middle = list => { const a = list.slice().sort((x, y) => x - y); return a[a.length >> 1]; };

  /* Takes a chart pasted from a shop page or a spreadsheet. Sizes may run down or across. `chosen` is the unit the person
     picked; it decides which number is taken when the chart gives both.
     Returns the numbers as written, or null: { unit, rows: [{ size, chest, ... }], says: { waist: { way, neck, seam } }, trio,
     lost: sizes whose name is there twice with other numbers, when no second name tells them apart,
     ranges: most numbers are written as "81-86", as for the sizes of people } */
  WP.readChart = function (text, kindId, chosen) {
    const t = String(text || '').toLowerCase().replace(/\r/g, '').replace(/\u00a0/g, ' ').slice(0, 8000), want = chosen === 'in' ? 'in' : 'cm', kind_ = WP.kind(kindId);
    /* an empty first cell stays, unless every line starts with one */
    let lines = t.split('\n').map(l => l.replace(/^ +|\s+$/g, '')).filter(l => l.trim());
    while (lines.length && lines.every(l => l[0] === '\t')) lines = lines.map(l => l.slice(1).replace(/^ +/, ''));
    const all = lines.join('\n');
    if (!lines.length) return null;
    const by = /\t/.test(all) ? /\t/ : /\|/.test(all) ? /\|/ : /;/.test(all) ? /;/ : /,\s|,(?=[a-z])/.test(all) || /\d,\d+,/.test(all) ? /,/ : / {2,}/.test(lines[0]) && lines.length > 1 ? / {2,}/ : /\s+/;
    let grid = (by.source === '\\s+' ? lines.map(gathered) : lines).map(l => l.split(by).map(c => c.trim())).map(r => { if (by.source === '\\|') { while (r.length && !r[0]) r.shift(); while (r.length && !r[r.length - 1]) r.pop(); } else while (r.length && !r[r.length - 1]) r.pop(); return r; })
      .filter(r => r.length > 1 && !r.every(c => /^[-:=\s]*$/.test(c)));
    if (!grid.length) return null;
    const keys = kind_.ask.concat(kind_.more), seenHead = new Map();
    const head_ = cell => { if (!seenHead.has(cell)) seenHead.set(cell, heading(cell, keys, kind_.slot === 'bottom' && kindId !== 'skirt')); return seenHead.get(cell); };
    const keyOf = cell => (head_(cell) || {}).key;
    const named = r => r.slice(1).filter(c => keyOf(c)).length, down = g => g.slice(1).filter(r => keyOf(r[0])).length;
    let head = grid.findIndex(r => named(r) > 0);
    if (head < 0 || down(grid) > named(grid[head])) {   /* sizes across the top: turn it round */
      const from = grid.findIndex(r => keyOf(r[0])), count = (r, test) => r.filter(c => test.test(c)).length;
      /* the sizes are in a line above the first measurement; letters are preferred to the numbers of one country */
      const size = Math.max(...grid.slice(Math.max(0, from)).map(r => r.length));
      /* one cell short: the corner is missing, or the last cell is empty */
      const whole = r => r.length !== size - 1 ? r : isName(r[0]) || !r.slice(1).every(c => !c || isName(c)) ? [''].concat(r) : r.concat('');
      const fits = r => r.length === size || (r.length === size - 1 && (isName(r[0]) || r.slice(1).includes('')));   /* otherwise cells were joined, and it is not known which */
      const above = grid.slice(0, Math.max(0, from)).map((r, i) => ({ i, fits: fits(r), good: count(r, LETTERS) * 2 + count(r, SIZE) + (/^sizes?$/.test(r[0]) ? 1 : 0), full: r.length >= grid[from].length - 1 }));
      const best = above.filter(x => x.good > 1 || (x.good && grid[from].length <= 2)).sort((a, b) => b.fits - a.fits || b.good - a.good || a.i - b.i)[0] || above.filter(x => x.full).pop();
      if (!best) return null;
      const more = best.fits ? above.filter(x => x !== best && x.fits && x.good > 1).map(x => grid[x.i]) : [];   /* other names of the same sizes */
      const g = [grid[best.i]].concat(more).map(whole).concat(grid.slice(from)), wide = Math.max(...g.map(r => r.length));
      grid = Array.from({ length: wide }, (_, i) => g.map(r => r[i] || '')); head = 0;
    }
    const top = grid[head].map((c, i) => i ? head_(c) : null), body = grid.slice(head + 1), called = sizeNames(grid[head], body, c => head_(c)), cells = body.flatMap(r => top.map((h, i) => h && h.key ? r[i] || '' : '')).map(numbers).filter(x => x.length);
    const pair = top.some(h => h && h.key && h.unit === 'cm' && top.some(o => o && o.key === h.key && o.unit === 'in')), both = pair || cells.filter(twice).length > cells.length / 2;
    const plainest = z => top.map((h, i) => ({ h, i })).filter(x => x.h && (z === x.h.key || z === '_' + x.h.place)).sort((a, b) => (pair ? (b.h.unit === want) - (a.h.unit === want) : 0) || a.h.plain - b.h.plain || a.i - b.i);
    /* each place is read from the heading with the plainest name; the next one only fills its holes */
    const used = keys.map(z => [z, plainest(z)]).filter(x => x[1].length).sort((a, b) => a[1][0].i - b[1][0].i), rows = [], kept = [], lost = [], seen = new Set();
    const valueIn = (r, list) => { for (const x of list) { const v = number(r[x.i] || '', want); if (v !== null && v > 0) return v; } };
    body.forEach((r, i) => {
      const size = called[i], row = { size }, last = rows[rows.length - 1];
      if (!size || (seen.has(size) && called[i - 1] !== size)) return;   /* a second table, often in the other unit */
      used.forEach(([z, list]) => { const v = valueIn(r, list.filter(x => x.h.plain < 5 || list[0].h.plain >= 5)); if (v !== undefined) row[z] = v; });
      if (seen.has(size)) { if (!lost.includes(size) && Object.keys(row).some(z => row[z] !== last[z])) lost.push(size); }
      else if (Object.keys(row).length > 1) { rows.push(row); kept.push(r); seen.add(size); }
    });
    if (!rows.length) return null;
    const cm = CM.test(all), inch = INCH.test(all) || (!cm && (/\bin\b/.test(all) || body.some(r => r.slice(1).some(c => /[¼-¾⅛-⅞]|\d[\s-]+\d{1,2}\s*[/⁄]\s*(2|4|8|16|32)(?!\d)/.test(c)))));   /* nobody writes 3/8 of a centimetre */
    /* chest, waist and hips by those very names, also when this kind of clothing has no use for one of them */
    const three = ['chest', 'waist', 'hip'].map(z => { const list = plainest('_' + z); return [z, list.length ? middle(kept.map(r => valueIn(r, list)).filter(Boolean)) : 0]; });
    return { unit: both ? want : cm && inch ? null : cm ? 'cm' : inch ? 'in' : null, rows: rows.slice(0, MOST), lost, ranges: cells.filter(x => x.some(v => v.range)).length > cells.length / 2,
      says: Object.fromEntries(used.map(([z, list]) => [z, { way: list[0].h.way, neck: list[0].h.neck, seam: list[0].h.seam }])), trio: three.every(x => x[1]) ? Object.fromEntries(three) : null };
  };

  /* The unit of a chart that does not name one. A length tells best, as it is never measured flat or all the way round:
     no shirt is 39 inches long, and none is 37 cm. Otherwise the first place decides when it can; else it stays as chosen. */
  const LONG = { kurta: 62, dress: 64, jacket: 51, skirt: 43, jeans: 42, trousers: 42, leggings: 42 };
  WP.guessUnit = function (got, kindId, chosen) {
    if (got.unit) return got.unit;
    const mid = z => middle(got.rows.map(r => r[z]).filter(Boolean)) || 0, long = kindId === 'shorts' ? 0 : mid('length') || mid('inseam');
    if (long) return long > (LONG[kindId] || 38) ? 'cm' : 'in';
    if (got.trio && got.trio.chest < 47) return 'in';   /* chest, waist and hips without a length: the sizes of people */
    const first = WP.kind(kindId).ask[0], v = mid(first);
    return v > 58 ? 'cm' : v && v < (first === 'chest' ? 37 : 28) ? 'in' : chosen;   /* no grown-up is that small in cm, even measured flat */
  };

  /* How far one place may lie from what its neighbours lead to expect, before it is read the other way. */
  const WIDEST = { bicep: 1.7, knee: 1.9, hem: 2.2 }, SMALLEST = 0.62;
  /* A chart as it was read, in cm and all the way round. how: { unit, flat, of: 'cloth' or 'body', asIs, short }
     `flat` is how the first place was measured. The others are checked one by one, because shops mix the two.
     Returns { rows, other: places read the other way, sleeve: what was done to a sleeve measured from the neck,
     short: is this a short sleeve measured from the neck, or a longer one measured from the shoulder? `how.short` answers it,
     falls: a size that is smaller than the one before, person: the numbers look like somebody's own }. */
  WP.fromChart = function (got, kindId, presentation, how) {
    const k = WP.kind(kindId), by = how.unit === 'in' ? 2.54 : 1, people = how.of === 'body', first = k.ask[0], out = { rows: [], other: [], sleeve: null, short: false, falls: null, person: false };
    const used = Object.keys(WP.PLACES).filter(z => got.rows.some(r => r[z] !== undefined)), mid = z => middle(got.rows.map(r => r[z]).filter(v => v !== undefined)) * by;
    const flat = {}, known = {}, heed = !got.says[first] || !got.says[first].way || (got.says[first].way === 'flat') === how.flat;   /* someone who says otherwise knows better than the headings */
    used.filter(z => !WP.PLACES[z].girth).forEach(z => { if (z !== 'sleeve' && z !== 'shoulder') known[z] = mid(z); });
    let last = how.flat;
    used.filter(z => WP.PLACES[z].girth).sort((a, b) => (b === first) - (a === first)).forEach(z => {
      let half = !people && (z === first || how.asIs ? how.flat : z === 'bicep' ? how.flat : last);
      if (!people && !how.asIs && z !== first) {
        const says = heed && got.says[z] && got.says[z].way, v = mid(z), usual = WP.guessSizes(kindId, presentation, k.bare ? Object.assign({ sleeve: 20 }, known) : known)[z];
        if (says) half = says === 'flat';
        const odd = h => { const r = v * (h ? 2 : 1) / usual; return r > (WIDEST[z] || 1.5) || r < SMALLEST; };
        if (usual && odd(half) && !odd(!half)) half = !half;
        if (half !== how.flat) out.other.push(z);
      }
      flat[z] = half; known[z] = mid(z) * (half ? 2 : 1);
      if (z !== 'bicep') last = half;
    });
    out.rows = got.rows.map(r => Object.fromEntries(Object.entries(r).map(([z, v]) => [z, z === 'size' ? v : v * by * (flat[z] ? 2 : 1)])));
    if (how.asIs) return out;
    /* No sleeve is this long from the shoulder: it was measured from the back of the neck, as shirts and sportswear often are. */
    const arm = used.includes('sleeve') ? mid('sleeve') : 0, from = got.says.sleeve || {}, either = arm >= 35 && arm <= 55;
    out.short = either && !people && !from.neck && !from.seam;
    if (arm && (from.neck || arm > 75 || (out.short && how.short))) {
      const guess = k.bare || either;   /* left out, a short sleeve would be drawn as a long one */
      out.sleeve = used.includes('shoulder') ? 'less' : guess ? 'guess' : 'left';
      out.rows.forEach(r => {
        const across = r.shoulder || (guess ? WP.guessSizes(kindId, presentation, Object.assign({}, r, { size: undefined })).shoulder : 0);
        if (across && r.sleeve) r.sleeve = Math.round((r.sleeve - across / 2) * 10) / 10; else delete r.sleeve;
      });
    }
    if (!people && got.trio) {   /* a person goes in more at the waist than clothes do */
      const c = got.trio.chest * by, w = got.trio.waist * by, h = got.trio.hip * by, [a, b] = presentation === 'female' ? [13, 18] : [10, 8];
      out.person = c > 74 && c < 160 && c - w >= a && c - w < 36 && h - w >= b && h - w < 42;
    }
    for (let i = 1; i < out.rows.length && !out.falls; i++) {
      const was = out.rows[i - 1], now = out.rows[i], a = rank(was.size), b = rank(now.size);
      if (a && b && a.by === b.by && b.at < a.at) continue;   /* a list that runs down, or starts again */
      const z = ['chest', 'waist', 'hip'].find(x => now[x] < was[x] - 0.3);
      if (z) out.falls = { place: z, size: now.size, before: was.size };
    }
    return out;
  };

  /* ---------- A drawing of the flat garment, with a line for each measurement ---------- */
  const OUTLINE = {
    top: 'M42 22 L22 32 L8 66 L22 73 L31 56 L31 118 L89 118 L89 56 L98 73 L112 66 L98 32 L78 22 C72 32 48 32 42 22Z',
    long: 'M42 22 L22 32 L6 104 L19 108 L33 60 L31 122 L89 122 L87 60 L101 108 L114 104 L98 32 L78 22 C72 32 48 32 42 22Z',
    kurta: 'M44 12 L26 20 L10 84 L22 88 L34 48 L31 102 L28 132 L92 132 L89 102 L86 48 L98 88 L110 84 L94 20 L76 12 C72 19 48 19 44 12Z',
    vest: 'M40 20 L34 22 C36 40 34 46 28 52 L30 120 L90 120 L92 52 C86 46 84 40 86 22 L80 20 C78 42 42 42 40 20Z',
    dress: 'M42 12 L36 14 C38 30 36 34 30 40 L38 66 L22 134 L98 134 L82 66 L90 40 C84 34 82 30 84 14 L78 12 C76 32 44 32 42 12Z',
    skirt: 'M40 16 L80 16 L82 24 L100 126 L20 126 L38 24Z',
    leg: 'M38 12 L82 12 L88 44 L84 130 L66 130 L60 54 L54 130 L36 130 L32 44Z',
    shorts: 'M36 24 L84 24 L92 96 L64 98 L60 66 L56 98 L28 96Z'
  };
  const LINES = {
    top: { chest: [31, 58, 89, 58], waist: [31, 84, 89, 84], hip: [31, 113, 89, 113], shoulder: [22, 27, 98, 27], sleeve: [101, 31, 115, 64], bicep: [14, 52, 30, 60], length: [68, 24, 68, 118] },
    long: { chest: [32, 62, 88, 62], waist: [32, 88, 88, 88], hip: [31, 117, 89, 117], shoulder: [22, 27, 98, 27], sleeve: [102, 31, 118, 103], bicep: [17, 56, 33, 61], length: [68, 24, 68, 122] },
    kurta: { chest: [34, 46, 86, 46], waist: [33, 68, 87, 68], hip: [31, 94, 89, 94], shoulder: [26, 16, 94, 16], sleeve: [98, 19, 114, 83], bicep: [18, 47, 33, 52], length: [68, 14, 68, 132], hem: [29, 128, 91, 128] },
    vest: { chest: [29, 56, 91, 56], waist: [30, 84, 90, 84], hip: [30, 115, 90, 115], length: [83, 20, 83, 120] },
    dress: { chest: [31, 42, 89, 42], waist: [38, 66, 82, 66], hip: [33, 88, 87, 88], shoulder: [36, 11, 84, 11], length: [74, 14, 74, 134], hem: [23, 129, 97, 129], sleeve: null, bicep: null },
    skirt: { waist: [40, 16, 80, 16], hip: [35, 46, 85, 46], length: [66, 16, 66, 126], hem: [21, 121, 99, 121] },
    leg: { waist: [38, 12, 82, 12], hip: [33, 38, 87, 38], thigh: [61, 58, 87, 58], knee: [64, 92, 85, 92], hem: [66, 126, 84, 126], inseam: [57, 56, 51, 130] },
    shorts: { waist: [36, 24, 84, 24], hip: [32, 54, 88, 54], thigh: [61, 72, 89, 72], hem: [64, 95, 91, 93], inseam: [57, 68, 53, 98] }
  };
  const SHAPE = { tee: 'top', longtee: 'long', shirt: 'long', sweater: 'long', jacket: 'long', kurta: 'kurta', vest: 'vest', dress: 'dress', skirt: 'skirt', shorts: 'shorts' };
  WP.sketch = kindId => { const s = SHAPE[kindId] || 'leg'; return { outline: OUTLINE[s], lines: LINES[s] }; };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
