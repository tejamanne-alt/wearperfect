/* Interface and saved data. Shared or stored values are only ever set as text.
   The screen is three plain steps (body, clothes, fit) around the figure, with a list of everything being worn. */
(function () {
  'use strict';
  const WP = window.WP;
  const $ = id => document.getElementById(id);
  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value' || k === 'checked') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(c => { if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c)); });
    return el;
  };
  const cm = v => (Math.round(v * 10) / 10).toFixed(1);
  let toastTimer;
  /* A short message at the bottom, with a button when there is something to do about it. */
  const toast = (msg, label, act) => {
    const t = $('toast'), hide = () => t.classList.remove('show', 'asks');
    t.replaceChildren(h('span', {}, msg), label ? h('button', { type: 'button', onclick: () => { hide(); act(); } }, label) : '');
    t.classList.add('show'); t.classList.toggle('asks', !!label);
    clearTimeout(toastTimer); toastTimer = setTimeout(hide, label ? 7000 : 3200);
  };

  /* Fixed line drawings; no shared or stored text ever goes through this. */
  const ICONS = {
    person: '<circle cx="12" cy="4.500" r="2.500"/><path d="M8 9h8l1.500 6-2 .5-1-3.500v10h-2v-6h-1v6h-2V12l-1 3.500-2-.5z"/>',
    man: '<circle cx="12" cy="5" r="3"/><path d="M7 10h10v6h-2v6H9v-6H7z"/>',
    woman: '<circle cx="12" cy="5" r="3"/><path d="M9 10h6l3 8h-3.500v4h-5v-4H6z"/>',
    tee: '<path d="M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-7 2-8 0z"/>',
    oxford: '<path d="M8 4 4 7l-1 10 3 .5 1-7V20h10v-9.500l1 7 3-.5-1-10-4-3-4 3zM12 7v13"/>',
    jeans: '<path d="M7 3h10l2 18h-5l-2-11-2 11H5zM7 6h10"/>',
    longtee: '<path d="M8 4 4 7l-1.500 11 3 .5L7 11v9h10v-9l1.500 7.500 3-.5L20 7l-4-3c-1 2-7 2-8 0z"/>',
    vest: '<path d="M8 3c.5 3-.5 5-2.500 6.500V21h13V9.500C16.500 8 15.500 6 16 3h-2c0 4-4 4-4 0z"/>',
    sweater: '<path d="M8 4 4 7l-1.500 11 3 .5L7 11v9h10v-9l1.500 7.500 3-.5L20 7l-4-3c-1 2-7 2-8 0zM7 17.500h10M3 15.500l3 .5M21 15.500l-3 .5"/>',
    kurta: '<path d="M8.500 3 4.500 5.500 2.500 15l2.500.5L7 9.500 6.500 21h11L17 9.500l2 6 2.500-.5-2-9.500-4-2.500c-1 1.500-6 1.500-7 0zM12 4.500v6.500M7 15.500v5.500M17 15.500v5.500"/>',
    jacket: '<path d="M8.500 3 4 6 2.500 18l3 .5L7 11v10h10V11l1.500 7.500 3-.5L20 6l-4.500-3L12 7zM12 7v14M9 15v3M15 15v3"/>',
    skirt: '<path d="M8 4h8v3l4 13H4L8 7zM8 7h8"/>',
    trousers: '<path d="M7 3h10l1 18h-4.500L12 9l-1.500 12H6zM7 6h10"/>',
    leggings: '<path d="M8 3h8l1 6-1.500 12h-2.500L12 10l-1 11H8.500L7 9zM8 5.500h8"/>',
    shorts: '<path d="M6 5h12l2 13h-6.500L12 11l-1.500 7H4zM6 8h12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.700 0l3.500-3.500a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.500 3.500a4 4 0 0 0 5.700 5.700l1.500-1.500"/>',
    back: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    dress: '<path d="M9 3c0 3 6 3 6 0l1 5-2 3 4 10H6l4-10-2-3z"/>',
    cap: '<path d="M4 15a8 8 0 0 1 16 0zM12 7V5.500M13 15h9l-2 3h-6z"/>',
    glasses: '<circle cx="6.500" cy="14" r="3.500"/><circle cx="17.500" cy="14" r="3.500"/><path d="M10 14c1-1.500 3-1.500 4 0M3 14l2-7M21 14l-2-7"/>',
    shoes: '<path d="M3 8l6 1 3 4 8 2c1 .5 1 3 0 3H3zM3 15h18"/>',
    watch: '<circle cx="12" cy="12" r="5.500"/><path d="M12 9v3l2 1M9 7l1-5h4l1 5M9 17l1 5h4l1-5"/>',
    happy: '<circle cx="12" cy="12" r="9.500"/><path d="M8 14c2 3 6 3 8 0M9 9v.5M15 9v.5"/>',
    okay: '<circle cx="12" cy="12" r="9.500"/><path d="M8 15h8M9 9v.5M15 9v.5"/>',
    sad: '<circle cx="12" cy="12" r="9.500"/><path d="M8 16.500c2-3 6-3 8 0M9 9v.5M15 9v.5"/>',
    check: '<circle cx="12" cy="12" r="9.500"/><path d="M7.500 12.500l3 3 6-7"/>',
    tick: '<path d="M5 12.500l4.500 4.500L19 7"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    heart: '<path d="M12 20S3 14.500 3 8.500C3 5.500 5 4 7.500 4c2 0 3.500 1 4.500 3 1-2 2.500-3 4.500-3C19 4 21 5.500 21 8.500 21 14.500 12 20 12 20z"/>',
    map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>',
    tape: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3M18 8v4"/>',
    ruler: '<path d="M7 2h10v20H7zM7 6h4M7 10h6M7 14h4M7 18h6"/>',
    brush: '<path d="M14 4l6 6-8 8H6v-6zM4 21h16"/>',
    tools: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.500"/><circle cx="15" cy="17" r="2.500"/>',
    compare: '<path d="M7 4v16M17 4v16M3 8l4-4 4 4M13 16l4 4 4-4"/>'
  };
  const icon = (name, cls) => { const t = document.createElement('template'); t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; const s = t.content.firstChild; if (cls) s.setAttribute('class', cls); return s; };
  /* A garment or accessory drawn in its own colour, for when 3D pictures are not available. */
  const gicon = g => { const span = document.createElement('span'); span.className = 'gi'; span.style.setProperty('--g', g.color); span.append(icon(ICONS[g.id] ? g.id : g.kind === 'shirt' ? 'oxford' : g.kind)); return span; };

  const VIEWS = ['studio', 'saved', 'assets'];
  /* Links from earlier versions of the app still lead to the matching step. */
  const OLD_HASH = { find: { step: 1, open: 'own' }, adjust: { step: 1, open: 'expert' }, 'try-on': { step: 2 }, gallery: { step: 2 } };
  const TABS = [[1, 'Body'], [2, 'Clothes']];
  const PREFS = [['close', 'Tight'], ['regular', 'Normal'], ['relaxed', 'Loose']];
  const FITS = [['dressed', 'My clothes'], ['fitmap', 'Tight spots'], ['tape', 'Measure']];
  const TONE = { loose: '#0ea5e9', good: '#22c55e', snug: '#facc15', stretched: '#f97316', tight: '#ef4444', wont: '#7f1d1d' };
  const UNKNOWN = '#a8adb4';   /* in the fit map: a place nobody gave a size for */
  const MOOD = { good: 'happy', loose: 'okay', snug: 'okay', stretched: 'sad', tight: 'sad', wont: 'sad', unknown: 'ruler' };
  const ZONE = { chest: 'chest', waist: 'waist', hip: 'hips', thigh: 'thighs', bicep: 'arms' };
  const BODY_NAMES = { Slim: 'Thin', Average: 'Medium', Athletic: 'Sporty', Muscular: 'Strong', Broad: 'Broad', 'Plus Size': 'Large', Curvy: 'Curvy', Petite: 'Small' };
  const bodyName = t => BODY_NAMES[t.bodyType] || t.bodyType;
  const IN = 2.54, LB = 0.45359;

  const state = {
    view: 'studio', step: 1, presentation: 'male', code: 'HUM_M_02', meas: null, mine: false, look: null, guessed: false, given: {}, compare: [],
    worn: {}, extras: [], pref: 'regular', focus: null, guide: null, undo: [], sel: null, fit: 'dressed', open: {}, unit: 'in',
    comparing: false, cmpKind: 'sizes', cmpSizes: [], own: [],
    theme: document.documentElement.dataset.skin === 'dark' ? 'dark' : 'light'
  };
  let templates = WP.TEMPLATES.slice();
  const tpl = () => templates.find(t => t.code === state.code) || templates.find(t => t.presentation === state.presentation);
  /* The values the figure can show; a template with a textured model says so in the shape. */
  const shape = () => WP.onFigure(tpl(), WP.shapeFor(tpl(), state.meas));
  const chestKey = () => state.presentation === 'female' ? 'bust' : 'chest';
  /* Clothes the person added come first, the newest on top. */
  const ownClothes = () => state.own.map(s => WP.garment(s.id)).filter(Boolean).reverse();
  const wearable = () => ownClothes().concat(WP.GARMENTS.filter(g => !g.only || g.only === state.presentation));
  const sizesOf = g => WP.sizesOf(g, state.presentation), hasSizes = w => sizesOf(WP.garment(w.id)).length > 1;
  const ONE = 'One size', sizeWord = size => size === ONE ? ONE : size[0] === '~' ? WP.STATES.unknown.label : 'Size ' + size;   /* ~ see usualRows in clothes.js */
  const bestOf = g => WP.recommendSize(g, state.meas, state.presentation, state.pref).best;
  const suggest = g => { const all = sizesOf(g); return (bestOf(g) || { size: all[all.length - 1] }).size; };
  /* Lengths are shown in the unit the person chose; everything is stored in cm. */
  const toUnit = v => Math.round((state.unit === 'in' ? v / IN : v) * 2) / 2;
  const fmt = (key, v) => {
    if (state.unit !== 'in') return toUnit(v) + ' cm';
    if (key === 'height') { const all = Math.round(v / IN); return Math.floor(all / 12) + ' ft ' + (all % 12) + ' in'; }
    return toUnit(v) + ' in';
  };

  /* How one measurement is typed and read back in the chosen unit. */
  const setUnit = v => { state.unit = v; render(); };
  const unitChoice = () => seg('Measure in', [['in', 'Inch'], ['cm', 'Centimetre']], state.unit, setUnit);
  function scaleOf(m) {
    const k = state.unit !== 'in' ? 1 : m.unit === 'cm' ? IN : m.unit === 'kg' ? LB : 1;
    return { k, unit: k === 1 ? m.unit : m.unit === 'kg' ? 'lb' : 'in', out: v => k === 1 ? v : Math.round(v / k * 10) / 10, back: v => k === 1 ? v : Math.round(v * k * 100) / 100 };
  }

  /* Clothes go on by their size chart. Without one they stay in the list until it is added. */
  const needsChart = id => !!(WP.garment(id) || {}).unsized;
  function wear(id, size) {
    const g = WP.garment(id);
    if (needsChart(id)) return;
    /* a dress takes the place of a top and trousers; a jacket goes over anything */
    if (g.slot === 'full') { delete state.worn.top; delete state.worn.bottom; } else if (g.slot !== 'outer') delete state.worn.full;
    state.worn[g.slot] = { id, size: size || suggest(g) };
  }
  const wornAs = id => { const g = WP.garment(id), w = g && state.worn[g.slot]; return w && w.id === id ? w : null; };
  const wornList = () => ['outer', 'full', 'top', 'bottom'].map(slot => state.worn[slot]).filter(Boolean);
  const extraList = () => WP.ACCESSORIES.filter(a => state.extras.includes(a.id));
  const resize = () => Object.values(state.worn).forEach(w => { w.size = suggest(WP.garment(w.id)); });
  /* The outfit shown before anything has been picked. */
  function outfit() { wear('jeans'); wear('tee'); state.extras = ['shoes']; state.sel = 'tee'; state.cmpSizes = []; }

  function selectTemplate(code, keepGiven) {
    const t = templates.find(x => x.code === code);
    if (!t) return;
    const changed = state.presentation !== t.presentation, before = changed ? wornList().map(w => w.id) : [], oldLook = state.look;
    if (changed) { state.worn = {}; state.look = null; state.compare = []; state.cmpSizes = []; }
    state.code = code; state.presentation = t.presentation;
    let m = Object.assign({}, t.defaults);
    if (keepGiven) {
      ['height', 'inseam', 'weight', 'chest', 'bust', 'waist', 'hip'].forEach(k => {
        const v = state.given[k];
        if (v !== undefined && WP.appliesTo(WP.measure(k), t.presentation)) m = k === 'height' || k === 'inseam' ? WP.applyChange(m, k, v) : Object.assign(m, { [k]: v });
      });
    }
    state.meas = m; state.mine = !!keepGiven; state.guessed = false;
    state.look = state.look || Object.assign(WP.defaultAppearance(t.presentation), oldLook ? { skin: oldLook.skin, ownSkin: oldLook.ownSkin, hairColor: oldLook.hairColor } : {});
    state.undo = []; state.focus = null;
    /* Switching between man and woman keeps the outfit where the clothes exist for both. */
    before.filter(id => wearable().some(g => g.id === id)).forEach(id => wear(id));
    if (before.length && !wornList().length) { wear('jeans'); wear('tee'); }
  }
  const remember = () => { state.undo.push(JSON.stringify({ code: state.code, meas: state.meas, look: state.look })); if (state.undo.length > 60) state.undo.shift(); };
  function undo() {
    const s = state.undo.pop();
    if (!s) return;
    const o = JSON.parse(s);
    Object.assign(state, { code: o.code, meas: o.meas, look: o.look });
    state.presentation = tpl().presentation;
    render();
  }

  /* Values the person set stay; everything else comes from the candidate template. */
  function alternative(out) {
    const t = tpl(), own = {};
    Object.keys(state.meas).forEach(k => { if (k !== 'weight' && (state.meas[k] !== t.defaults[k] || state.given[k] !== undefined)) own[k] = state.meas[k]; });
    return templates.filter(c => c.presentation === t.presentation && c.status === 'published' && c.code !== t.code)
      .map(c => {
        const meas = Object.assign({}, c.defaults, own);
        const far = Object.keys(own).reduce((sum, k) => sum + Math.abs(own[k] - c.defaults[k]) / Math.max(1, Math.abs(c.defaults[k])), 0);
        return { c, meas, count: WP.outOfRange(c, meas).length, far };
      })
      .filter(x => x.count < out.length)
      .sort((x, y) => x.count - y.count || x.far - y.far)[0];
  }
  function warnings() {
    const t = tpl(), out = WP.outOfRange(t, state.meas), cons = WP.constraints(state.meas, t.presentation), nodes = [];
    if (out.length) {
      const alt = alternative(out);
      nodes.push(h('div', { class: 'note bad' },
        h('b', {}, 'This figure cannot show all your numbers'),
        out.slice(0, 5).map(o => { const u = scaleOf(WP.measure(o.key)); return h('div', {}, nameOf(o.key) + ' ' + u.out(o.value) + ' ' + u.unit + ' (it can show ' + u.out(o.min) + ' to ' + u.out(o.max) + ')'); }),
        h('div', {}, 'The fit answer still uses your numbers.'),
        alt ? h('button', { type: 'button', onclick: () => {
          remember(); state.code = alt.c.code; state.meas = alt.meas; render();
        } }, 'Use the ' + bodyName(alt.c).toLowerCase() + ' figure') : null));
    }
    cons.forEach(c => nodes.push(h('div', { class: 'note' }, c)));
    return nodes;
  }

  /* ---------- Clothes the person added ---------- */
  const OWN = 'wearperfect.own', MOST_OWN = 40;
  function register(spec) {
    const g = WP.makeGarment(spec);
    if (g) WP.OWN = WP.OWN.filter(x => x.id !== g.id).concat(g);
    return g;
  }
  /* A saved look carries its own copy of such clothes, so it still opens after they were deleted. */
  const adopt = w => w.own && w.own.id === w.id ? register(w.own) : null;
  const ownSave = () => { if (!window.claude) try { localStorage.setItem(OWN, JSON.stringify(state.own)); return true; } catch (e) { return false; } return true; };
  const ownLoad = list => { state.own = (Array.isArray(list) ? list : []).slice(-MOST_OWN).map(s => register(s)).filter(Boolean).map(g => g.own); };
  function shelve(spec) {
    const g = register(spec);
    if (!g) return null;
    const at = state.own.findIndex(s => s.id === g.id);
    if (at < 0) state.own = state.own.concat(g.own).slice(-MOST_OWN); else state.own = state.own.map((s, i) => (i === at ? g.own : s));
    if (!ownSave()) toast('This browser blocked saving, so it lasts until you close the page.');
    return g;
  }
  function unshelve(id) {
    const spec = state.own.find(s => s.id === id), w = wornAs(id), at = state.own.indexOf(spec);
    if (!spec) return;
    if (w) toggle(id);
    state.own = state.own.filter(s => s.id !== id); ownSave(); render();
    toast('Deleted.', 'Put it back', () => { register(spec); state.own = state.own.slice(0, at).concat(spec, state.own.slice(at)); ownSave(); if (w) wear(id, w.size); render(); });
  }

  /* ---------- Saved avatars ---------- */
  let db = null, uid = null, downloads = null, canEdit = false, saved = [], storageReady = false;
  const LOCAL = 'wearperfect.avatars';
  const localLoad = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch (e) { return []; } };
  const localSave = () => { try { localStorage.setItem(LOCAL, JSON.stringify(saved)); return true; } catch (e) { return false; } };
  const remote = () => db && uid;

  function record() {
    const t = tpl(), now = new Date().toISOString();
    const next = 1 + saved.reduce((n, a) => { const m = /^Look (\d+)$/.exec(a.avatar_name || ''); return m ? Math.max(n, +m[1]) : n; }, 0);
    return {
      humanoid_template_id: t.code, template_version: t.version, avatar_name: 'Look ' + next,
      measurements: state.meas, morph_values: WP.morphValues(t, state.meas), skeleton_adjustments: WP.skeletonAdjustments(t, state.meas),
      /* The outfit travels inside the appearance field, so the record keeps the same columns. */
      appearance_configuration: Object.assign({}, state.look, { outfit: wornList().map(w => { const g = WP.garment(w.id); return Object.assign({ id: w.id, size: w.size }, g.own ? { own: g.own } : null); }), extras: state.extras.slice() }),
      fit_preferences: { ease: state.pref }, is_default: !saved.some(a => a.is_default), created_at: now, updated_at: now
    };
  }
  let saving = false;
  async function saveLook() {
    if (saving) return;
    saving = true;
    const id = 'av_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = record();
    try {
      if (remote()) await db.doc('data/users/' + uid + '/' + id).set(rec);
      else { saved.push(Object.assign({ id }, rec)); if (!localSave()) { toast('This browser blocked saving, so it lasts until you close the page.'); return; } }
      toast('Saved as “' + rec.avatar_name + '”.', 'See My looks', () => { location.hash = 'saved'; });
    } catch (e) { toast('Could not save. Check your internet and try again.'); }
    finally { saving = false; }
  }
  async function removeAvatar(a) {
    if (remote()) await db.doc('data/users/' + uid + '/' + a.id).delete();
    else { saved = saved.filter(x => x.id !== a.id); localSave(); render(); }
  }
  const usable = a => a && a.measurements && typeof a.measurements.height === 'number' && templates.some(t => t.code === a.humanoid_template_id);
  /* Only known clothes, sizes and accessories are taken from a stored record. */
  const known = (list, pres) => (Array.isArray(list) ? list : []).filter(w => w && (WP.garment(w.id) || adopt(w)))
    .map(w => { const g = WP.garment(w.id), all = g.sizes[pres] || {}; return all[w.size] ? w : g.own ? Object.assign({}, w, { size: Object.keys(all)[0] }) : null; }).filter(Boolean);
  const storedOutfit = a => known((a.appearance_configuration || {}).outfit, state.presentation);
  const storedExtras = a => (Array.isArray((a.appearance_configuration || {}).extras) ? a.appearance_configuration.extras : null);
  function storedLook(a) {
    const out = WP.defaultAppearance(templates.find(t => t.code === a.humanoid_template_id).presentation), look = a.appearance_configuration || {};
    Object.keys(out).forEach(k => { if (typeof look[k] === typeof out[k]) out[k] = look[k]; });
    return out;
  }
  function openLook(a) {
    selectTemplate(a.humanoid_template_id);
    state.meas = Object.assign({}, tpl().defaults, a.measurements);
    state.mine = Object.keys(tpl().defaults).some(k => state.meas[k] !== tpl().defaults[k]);
    const look = a.appearance_configuration || {};
    state.look = storedLook(a);
    state.pref = (a.fit_preferences || {}).ease || 'regular';
    const clothes = storedOutfit(a), extras = storedExtras(a);
    clothes.filter(w => WP.garment(w.id).own && !state.own.some(s => s.id === w.id)).forEach(w => shelve(WP.garment(w.id).own));
    if (Array.isArray(look.outfit)) { state.worn = {}; clothes.forEach(w => wear(w.id, w.size)); } else resize();
    const bare = clothes.filter(w => needsChart(w.id)).map(w => WP.garment(w.id).name);
    if (bare.length) setTimeout(() => toast(listed(bare) + (bare.length > 1 ? ' are' : ' is') + ' left out. First add the size chart.'), 400);
    if (extras) state.extras = extras.filter(id => WP.accessory(id));
    state.sel = null; state.comparing = false; state.fit = 'dressed'; state.step = 2;
    location.hash = 'studio';
  }
  async function download(filename, obj) {
    try { await downloads.save({ filename, data: JSON.stringify(obj, null, 2) }); } catch (e) { toast('The download was not completed.'); }
  }
  /* ---------- Assets and library ---------- */
  let report = null, previewing = false, glbBuffer = null;
  function mergeLibrary(docs) {
    const list = WP.TEMPLATES.map(t => Object.assign({}, t));
    docs.forEach(d => {
      if (!d || typeof d.code !== 'string' || !/^HUM_[MF]_\d{2,3}$/.test(d.code)) return;
      let t = list.find(x => x.code === d.code);
      if (!t) {
        const def = d.defaults || {}, pres = d.code[4] === 'M' ? 'male' : 'female';
        const ok = WP.MEASURES.filter(m => WP.appliesTo(m, pres) || m.key === 'chest').every(m => typeof def[m.key] === 'number' && isFinite(def[m.key]));
        if (!ok) return;
        t = WP.makeTemplate(d.code, pres, String(d.bodyType || 'Custom').slice(0, 30), def);
        list.push(t);
      }
      if (d.status === 'published' || d.status === 'retired' || d.status === 'draft') t.status = d.status;
      if (typeof d.version === 'string' && /^v\d+$/.test(d.version)) t.version = d.version;
    });
    templates = list;
    if (!templates.some(t => t.code === state.code)) selectTemplate('HUM_M_02');
  }
  let localLibrary = [];
  async function saveTemplate(t, patch) {
    const doc = Object.assign({ code: t.code, bodyType: t.bodyType, version: t.version, status: t.status, defaults: t.defaults }, patch);
    try {
      if (db) await db.doc('library/' + t.code).set(doc);
      else { localLibrary = localLibrary.filter(d => d.code !== doc.code).concat(doc); mergeLibrary(localLibrary); render(); }
    } catch (e) { toast('Only an owner or editor can change the library.'); }
  }

  function pickBody(code) {
    remember();
    const undoList = state.undo;
    selectTemplate(code); state.undo = undoList;
    resize(); state.comparing = false; render();
  }
  function setPresentation(p) {
    if (p === state.presentation) return;
    delete state.given.chest; delete state.given.bust;
    const pool = templates.filter(t => t.presentation === p && t.status === 'published');
    selectTemplate((pool.find(t => t.code === (p === 'male' ? 'HUM_M_02' : 'HUM_F_02')) || pool[0]).code);
    resize(); state.comparing = false; render();
  }
  /* One tap puts an item on, the next takes it off. */
  function toggle(id) {
    const extra = WP.accessory(id), item = extra || WP.garment(id);
    if (!extra && needsChart(id)) { editOwn(item); return askChart(); }
    if (extra) state.extras = state.extras.includes(id) ? state.extras.filter(x => x !== id) : state.extras.concat(id);
    else if (wornAs(id)) { delete state.worn[item.slot]; if (state.sel === id) state.sel = null; }
    else { wear(id); state.sel = id; }
    state.cmpSizes = [];
    if (state.fit === 'tape' || (extra && state.fit === 'fitmap')) state.fit = 'dressed';
    if (state.comparing && state.cmpKind === 'sizes' && !wornList().some(hasSizes)) state.comparing = false;
    else if (state.comparing && state.cmpKind === 'sizes') startPair();
    render();
  }
  function removeAll() {
    const was = Object.values(state.worn), extras = state.extras;
    state.worn = {}; state.extras = []; state.sel = null; state.comparing = false; render();
    toast('Everything is off.', 'Put it back', () => {
      was.filter(w => wearable().some(g => g.id === w.id)).forEach(w => wear(w.id, known([w], state.presentation).length ? w.size : null));
      state.extras = extras; render();
    });
  }

  /* ---------- 3D ---------- */
  const stage = WP.createStage($('view'), placeMarkers);
  if (!stage) { $('nogl').hidden = false; document.querySelector('.tools').hidden = true; }
  /* Pictures that could not be made in the meantime are made now. Should the memory never come back, one tap opens the page afresh. */
  if (stage) {
    stage.onBack(() => render());
    $('view').addEventListener('webglcontextlost', () => setTimeout(function check() { if (!stage.lost()) return; if (document.hidden) return setTimeout(check, 2000); toast('The picture stopped.', 'Show it again', () => location.reload()); }, 4000));
  }
  let dots = [];
  /* Each name sits beside its dot, on the outer side, so it covers neither the face nor the tape.
     A name that would land on another one, or on the Save button, moves down; a line leads back to the dot. */
  function placeMarkers() {
    if (!stage || !dots.length) return;
    const width = $('stage').clientWidth, height = $('stage').clientHeight, behind = Math.cos(stage.view.yaw) < 0, reach = 13;
    const taken = [$('quickSave'), $('answerbar'), $('fitViews'), document.querySelector('.tools')].filter(o => o.offsetWidth).map(o => ({ x: o.offsetLeft, y: o.offsetTop, w: o.offsetWidth, h: o.offsetHeight }));
    dots.map(d => ({ d, p: stage.project(d.at), w: d.tag.offsetWidth, h: d.tag.offsetHeight })).sort((a, b) => a.p.y - b.p.y).forEach(({ d, p, w, h }) => {
      /* On its usual side, moved down past whatever is there; on the other side if there is no room. */
      const place = left => {
        const at = { left, x: left ? p.x - reach - w : p.x + reach, y: p.y - h / 2, w, h };
        if (p.y > 0) at.y = Math.max(4, at.y);
        for (let hit; (hit = taken.find(o => at.x < o.x + o.w + 3 && o.x < at.x + w + 3 && at.y < o.y + o.h + 3 && o.y < at.y + h + 3));) at.y = hit.y + hit.h + 3.01;
        at.fits = at.x >= 4 && at.x + w <= width - 4 && at.y + h <= height - 4;
        return at;
      };
      const usual = place(WP.LEFT_TAGS.includes(d.key) !== behind), other = usual.fits ? usual : place(!usual.left), at = other.fits ? other : usual, left = at.left;
      taken.push(at);
      const dx = left ? -reach : reach, dy = at.y + h / 2 - p.y;
      d.el.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
      d.tag.style.transform = 'translate(' + (at.x - p.x).toFixed(1) + 'px,' + (at.y - p.y).toFixed(1) + 'px)';
      d.line.style.width = Math.hypot(dx, dy).toFixed(1) + 'px';
      d.line.style.transform = 'rotate(' + Math.atan2(dy, dx).toFixed(3) + 'rad)';
      d.el.classList.toggle('far', p.far);
    });
  }
  const PART = { height: 'Height', chest: 'Chest', bust: 'Bust', waist: 'Waist', hip: 'Hips', shoulder: 'Shoulders', inseam: 'Inside leg', thigh: 'Thigh' };
  const nameOf = key => PART[key] || WP.measure(key).label;
  function buildMarkers(on, s) {
    const box = $('markers');
    box.replaceChildren(); dots = [];
    if (!(on || state.guide) || !stage) return;
    (state.guide ? [state.guide] : [chestKey(), 'waist', 'hip', 'shoulder', 'inseam', 'thigh']).forEach(key => {
      const at = stage.anchor(key, s, state.presentation);
      if (!at) return;
      const tag = h('span', {}, state.guide ? 'Measure here: ' + PART[key].toLowerCase() : PART[key] + ' ' + fmt(key, state.meas[key])), line = h('i', {});
      const el = h('div', { class: 'dot', 'data-key': key }, line, tag);
      box.append(el); dots.push({ key, el, tag, line, at });
    });
    placeMarkers();
  }

  /* The garments as they sit on one figure. `real` holds the person's own measurements. */
  function dress(s, real, pres, sizes, outfit) {
    const on = outfit || state.worn, list = ['bottom', 'top', 'full', 'outer'].map(slot => on[slot]).filter(Boolean), sizeOf = w => sizes && sizes[w.id] || w.size;
    const inside = [], outlines = [], arms = [], below = []; let layer = 0;   /* below: what was put on before, which the next one lies on */
    const most = (fs, at) => Math.max(0, ...fs.map(f => f(at)));
    const made = list.map((w, i) => {
      const g = WP.garment(w.id), size = sizeOf(w);
      let paint = null;
      if (state.fit === 'fitmap') {
        const zones = WP.evaluate(g, size, real, pres, state.pref).zones;
        paint = zone => { const z = zones.find(x => x.zone === zone); return z ? TONE[z.state] : UNKNOWN; };
      }
      const hems = g.slot === 'bottom' ? list.slice(i + 1).map(a => WP.hemOf(WP.garment(a.id), sizeOf(a), s, real, pres)).filter(Boolean) : [];
      const built = WP.buildGarment(g, size, s, pres, { strain: true, layer, real, paint, over: below, covered: hems.length ? Math.min(...hems) : 0,
        under: inside.length ? y => most(inside, y) : null, inside: outlines.length ? outlines : null, underArm: arms.length ? t => most(arms, t) : null });
      if (built.girthAt) inside.push(built.girthAt);
      if (built.outline) outlines.push(built.outline);
      if (built.armGirthAt) arms.push(built.armGirthAt);
      below.push(...built); layer += 1 + Math.max(0, WP.cloth(g.cloth).thick - 0.12) * 2.2;
      return built;
    });
    /* what is well inside the clothes above it is left out, so that it can never show through them */
    const covers = made.map(m => m.covers).filter(Boolean);
    const parts = made.map((m, i) => made.slice(i + 1).filter(o => o.covers).reduce((kept, o) => Object.assign(WP.underneath(kept, o), { armGirthAt: m.armGirthAt }), m));
    return Object.assign([].concat(...parts), { covers });
  }
  /* The two figures of the comparison view, or null when there is only one figure. */
  function pairing() {
    if (!state.comparing) return null;
    if (state.cmpKind === 'bodies') {
      const two = state.compare.map(c => templates.find(x => x.code === c));
      return two.length === 2 && two.every(Boolean) ? two.map(t => ({ name: bodyName(t), template: t })) : null;
    }
    const g = state.sel && wornAs(state.sel) && WP.garment(state.sel);
    return g && hasSizes(g) && state.cmpSizes.length === 2 ? state.cmpSizes.map(size => ({ name: sizeWord(size), size })) : null;
  }
  function startPair() {
    if (state.cmpKind === 'sizes') {
      const now = state.sel && wornAs(state.sel);
      if (!now || !hasSizes(now)) { const first = wornList().find(hasSizes); state.sel = first ? first.id : null; }
      if (!state.sel) { state.comparing = false; return; }
      const all = sizesOf(WP.garment(state.sel));
      if (state.cmpSizes.length !== 2 || !state.cmpSizes.every(x => all.includes(x))) {
        const at = all.indexOf(wornAs(state.sel).size);
        state.cmpSizes = at < all.length - 1 ? [all[at], all[at + 1]] : [all[at - 1], all[at]];
      }
    } else {
      const codes = templates.filter(t => t.presentation === state.presentation && t.status === 'published').map(t => t.code);
      const keep = state.compare.filter(c => codes.includes(c));
      if (keep.length !== 2) state.compare = [state.code, codes.find(c => c !== state.code) || state.code];
      else state.compare = keep;
    }
  }

  /* ---------- Fit in plain words ---------- */
  const fitOf = (w, size) => WP.evaluate(WP.garment(w.id), size || w.size, state.meas, state.presentation, state.pref);
  /* "Tight at chest and waist. Loose at hips. Sleeves are short." */
  const listed = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
  function where(r) {
    const groups = {};
    r.zones.filter(z => z.state !== 'good').forEach(z => { (groups[z.state] = groups[z.state] || []).push(ZONE[z.zone]); });
    const said = Object.keys(groups).sort((a, b) => WP.STATES[b].rank - WP.STATES[a].rank).map(st => WP.STATES[st].label + ' at ' + listed(groups[st]));
    return { main: said[0] || WP.STATES[r.worst].label, rest: said.slice(1).map(x => x + '.').concat(r.plain) };
  }
  /* What to do about it, for one item in the size it is worn in. */
  function advice(w) {
    const best = bestOf(WP.garment(w.id));
    if (!hasSizes(w)) return best ? '' : 'It does not fit you.';
    return !best ? 'No size fits you.' : best.size !== w.size ? 'Size ' + best.size + ' is better.' : w.size + ' is your best size.';
  }
  function overall() {
    const list = wornList().map(w => ({ w, g: WP.garment(w.id), r: fitOf(w) }));
    if (!list.length) return { st: null, text: 'No clothes on yet' };
    const worst = list.reduce((a, b) => WP.STATES[b.r.worst].rank > WP.STATES[a.r.worst].rank ? b : a);
    if (worst.r.worst === 'good') return { st: 'good', text: list.length > 1 ? 'Everything fits' : worst.g.name + ': fits well' };
    return { st: worst.r.worst, text: worst.g.name + ': ' + WP.STATES[worst.r.worst].label.toLowerCase(), tip: advice(worst.w) };
  }
  const mood = st => icon(st ? MOOD[st] : 'tee', 'face');
  const pill = (st, text) => h('span', { class: 'badge s-' + st }, mood(st), text || WP.STATES[st].label);

  /* The fit answer sits on the picture, with one button that puts every item in its best size. */
  const offSize = () => wornList().some(w => { const best = bestOf(WP.garment(w.id)); return best && best.size !== w.size; });
  function answer() {
    const busy = (draft && draft.trial) || previewing || state.view === 'assets' || state.fit === 'tape' || !!state.guide || !!pairing();
    const box = $('verdict'), v = overall(), bar = $('answerbar'), units = $('units');
    /* while the tape is out, the choice of inch or centimetre takes the place of the answer */
    const tape = state.fit === 'tape' && state.view === 'studio' && !previewing && !state.guide && !pairing();
    bar.hidden = busy && !tape;
    units.hidden = !tape;
    if (tape && units.dataset.unit !== state.unit) { units.dataset.unit = state.unit; units.replaceChildren(seg('Show sizes in', [['in', 'inch'], ['cm', 'cm']], state.unit, setUnit)); }
    box.hidden = busy;
    box.className = v.st ? 's-' + v.st : '';
    box.replaceChildren(mood(v.st), h('span', {}, h('b', {}, v.text), v.tip ? h('small', {}, v.tip) : null));
    $('bestSize').hidden = busy || state.view !== 'studio' || !offSize();
  }

  let pending = false, moving = false, still = null, settle = 0, big = false;
  /* `sliding` is true for each step of a slider. */
  function update3d(sliding) {
    if (!stage) return;
    moving = sliding === true;
    clearTimeout(settle);
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const t = tpl(), s = shape(), pres = t.presentation, two = state.guide ? null : pairing();
      const names = $('stageNames'); names.replaceChildren();
      const dressed = state.fit !== 'tape' && !state.guide;
      const extras = state.fit === 'dressed' && !state.guide ? state.extras : [];
      const look = WP.lookWith(state.look, extras);
      const addOns = (shp) => [].concat(...extras.map(id => WP.buildAccessory(id, shp, pres, look)));
      stage.setPlain(state.fit === 'fitmap');
      /* A moment of "loading" is better than showing one body and then swapping it for another. */
      if (waiting(t.presentation) && !two) {
        stage.setBody([]); stage.setGarments([]); stage.setCompare(null); stage.setTapes([], s, pres); buildMarkers(false, s);
        stage.view.spread = 0; stage.view.height = s.height; answer();
        names.append(h('span', { class: 'loading' }, 'Loading the figure…'));
        stage.draw();
        return;
      }
      if (two) {
        const figure = x => {
          const shp = x.template ? WP.onFigure(x.template, x.template.defaults) : s, real = x.template ? x.template.defaults : state.meas;
          const worn = dressed ? dress(shp, real, pres, x.size ? { [state.sel]: x.size } : null) : [];
          return { body: WP.tucked(WP.buildBody(shp, pres, look).parts, worn.covers), clothes: worn.concat(addOns(shp)), height: shp.height };
        };
        const a = figure(two[0]), b = figure(two[1]);
        stage.setBody(a.body); stage.setGarments(a.clothes); stage.setCompare(b.body, b.clothes);
        stage.view.spread = 52; stage.view.height = Math.max(a.height, b.height);
        two.forEach(x => names.append(h('span', {}, x.name)));
      } else {
        const body = WP.buildBody(s, pres, look).parts, on = outfitNow(), same = JSON.stringify([t.code, pres, on, state.fit, state.pref]);
        let worn = [];
        if (moving && dressed && still && still.same === same) {
          stage.setBody(still.go.body(body)); worn = still.go.clothes(body);
          settle = setTimeout(update3d, 200);
        } else {
          worn = dressed ? dress(s, state.meas, pres, null, on) : [];
          if (dressed && on !== state.worn) names.append(h('span', { id: 'trialName' }, 'Not saved yet'));
          const shown = WP.tucked(body, worn.covers), go = worn.length ? WP.follower(body, worn, shown) : null;
          still = go && { same, go };
          stage.setBody(shown);
        }
        stage.setGarments(dressed ? worn.concat(addOns(s)) : []);
        stage.setCompare(null);
        stage.view.spread = 0; stage.view.height = s.height;
      }
      answer();
      const small = matchMedia('(max-width:700px)').matches && !big;
      stage.view.unit = state.unit;
      /* The answer card sits to one side of the figure; only the names over a comparison need room above. */
      if (!two && !$('trialName')) stage.view.head = small ? 6 : 30;
      else stage.view.head = small ? 40 : 46;
      $('stage').classList.toggle('pairs', !!two);
      stage.view.ruler = (state.fit === 'tape' || state.guide === 'height') && !two;
      /* While a size is being typed on a phone, the picture buttons step aside so the figure is bigger. */
      const roomy = !!state.guide && small;
      $('stage').classList.toggle('measuring', roomy);
      stage.view.reserve = roomy ? 8 : small ? 40 : 62;
      if (roomy) stage.view.head = 4;
      const tapes = !two && state.fit === 'tape' ? ['shoulder', chestKey(), 'waist', 'hip', 'thigh'] : [];
      const marked = state.guide || state.focus;
      if (!two && marked && !tapes.includes(marked)) tapes.push(marked);
      stage.setTapes(tapes, s, pres);
      /* hold still while one measurement is being looked at */
      stage.view.hold = !!marked;
      buildMarkers(state.fit === 'tape' && !two && !previewing && state.view === 'studio', s);
      if (previewing) names.append(h('span', {}, 'Your 3D file'));
      $('legend').hidden = state.fit !== 'fitmap' || previewing || !$('legend').children.length;
      stage.morphGLB(WP.morphValues(t, state.meas));
      stage.draw();
    });
  }

  /* ---------- Pictures ---------- */
  const thumbs = {};
  function thumb(t) {
    if (!stage) return null;
    const k = state.theme + t.code + t.version + JSON.stringify(t.defaults);
    return thumbs[k] || (thumbs[k] = stage.thumbnail(WP.buildBody(WP.onFigure(t, t.defaults), t.presentation).parts, t.defaults.height));
  }
  const arrived = {}, waiting = pres => !!stage && !!WP.FIGURES[pres] && !arrived[pres];
  function loadFigures() {
    if (!stage) return;
    const first = state.presentation, others = Object.keys(WP.FIGURES).filter(p => p !== first);
    const load = pres => stage.loadFigure(pres, WP.FIGURES[pres]).catch(() => toast('A figure could not be loaded, so a simple one is shown.')).then(() => {
      arrived[pres] = true;
      if (pres === state.presentation || state.view === 'saved') render();
    });
    load(first).then(() => others.forEach(load));
  }
  const blank = () => h('span', { class: 'wait' });
  const bodyPicture = t => { const src = waiting(t.presentation) ? null : thumb(t); return h('span', { class: 'pic body' }, src ? h('img', { src, alt: '' }) : waiting(t.presentation) ? blank() : icon('person')); };
  /* A saved look is shown as it was worn. Each picture takes a moment to make, so they are drawn one after another. */
  let drawing = 0, photosIn = 0;
  const lookKey = a => state.theme + 'look' + a.id + (a.updated_at || '') + photosIn;
  function lookPicture(a, t) {
    const src = thumbs[lookKey(a)];
    return h('span', { class: 'pic body' }, src ? h('img', { src, alt: '' }) : stage ? blank() : icon('person'));
  }
  function drawLooks() {
    clearTimeout(drawing);
    drawing = setTimeout(() => {
      const a = state.view === 'saved' && stage && !stage.lost() && saved.filter(usable).find(x => !thumbs[lookKey(x)] && !waiting(templates.find(t => t.code === x.humanoid_template_id).presentation));
      if (!a) return;
      const t = templates.find(x => x.code === a.humanoid_template_id), real = Object.assign({}, t.defaults, a.measurements), s = WP.onFigure(t, WP.shapeFor(t, real));
      const outfit = {}, extras = (storedExtras(a) || []).filter(id => WP.accessory(id)), look = WP.lookWith(storedLook(a), extras);
      known((a.appearance_configuration || {}).outfit, t.presentation).forEach(w => { outfit[WP.garment(w.id).slot] = w; });
      const worn = dress(s, real, t.presentation, null, outfit);
      const parts = WP.tucked(WP.buildBody(s, t.presentation, look).parts, worn.covers).concat(worn, ...extras.map(id => WP.buildAccessory(id, s, t.presentation, look)));
      const src = thumbs[lookKey(a)] = stage.thumbnail(parts, real.height);
      document.querySelectorAll('.look').forEach(el => { if (el.dataset.look === a.id) el.querySelector('.pic').replaceChildren(h('img', { src, alt: '' })); });
      drawLooks();
    }, 30);
  }
  const SHOT = { cap: [-0.75, 0.25], glasses: [0, 0.14], shoes: [-1.05, 0.5], watch: [-0.25, 0.1] };
  /* Every item is shown as a real picture of itself. */
  function picture(id) {
    const extra = WP.accessory(id), item = extra || WP.garment(id);
    if (!stage) return gicon(item);
    if (!extra && waiting(state.presentation)) return blank();
    const p = extra ? 'male' : state.presentation, key = state.theme + p + id + (item.own ? JSON.stringify(item.own) : '') + (item.photo && WP.PHOTOS.has(item.photo) ? '+' + item.photo : '');
    if (!thumbs[key]) {
      const t = WP.template(p === 'female' ? 'HUM_F_02' : 'HUM_M_02'), m = extra ? t.defaults : WP.onFigure(t, t.defaults);
      const size = !extra && (item.own ? (WP.recommendSize(item, t.defaults, p).best || { size: WP.sizesOf(item, p)[0] }).size : 'M');
      const parts = extra ? WP.buildAccessory(id, m, p, null, true) : WP.buildGarment(item, size, m, p, { strain: false, fall: false });
      thumbs[key] = stage.itemShot(parts, extra ? SHOT[id][0] : 0, extra ? SHOT[id][1] : 0);
    }
    return thumbs[key] ? h('img', { src: thumbs[key], alt: '' }) : blank();
  }

  /* ---------- Small pieces ---------- */
  let meters = {};
  function meter(key) {
    const m = WP.measure(key), t = tpl(), u = scaleOf(m), name = nameOf(key);
    const num = h('input', { type: 'number', inputmode: 'decimal', id: 'n-' + key, min: u.out(m.min), max: u.out(m.max), step: u.k === 1 ? m.step : 0.1, 'aria-label': name + ' in ' + u.unit });
    const range = h('input', { type: 'range', id: 'r-' + key, min: m.min, max: m.max, step: m.step, 'aria-label': name });
    const r = m.estimateOnly ? null : WP.range(t, key);
    const box = h('div', { class: 'meter' }, h('div', { class: 'top2' }, h('span', {}, name), h('span', { class: 'row' }, num, h('small', {}, u.unit))), range,
      h('small', {}, r ? 'This figure can show ' + u.out(r.min) + ' to ' + u.out(r.max) + ' ' + u.unit : 'Only used to guess the other sizes'));
    let before = false;
    const apply = (v, sliding) => {
      if (!isFinite(v)) return;
      v = Math.max(m.min, Math.min(m.max, v));
      if (!before) { remember(); before = true; }
      state.meas = WP.applyChange(state.meas, key, v);
      state.mine = true;
      state.focus = key;
      refresh(); update3d(sliding);
    };
    range.addEventListener('input', () => apply(parseFloat(range.value), true));
    num.addEventListener('change', () => { apply(u.back(parseFloat(num.value))); before = false; });
    range.addEventListener('change', () => { before = false; });
    [range, num].forEach(el => el.addEventListener('focus', () => { state.focus = key; update3d(); }));
    meters[key] = { box, num, range, r, u };
    return box;
  }
  function syncMeters() {
    Object.entries(meters).forEach(([k, el]) => {
      const v = state.meas[k];
      if (document.activeElement !== el.num) el.num.value = v === undefined ? '' : el.u.out(v);
      if (v !== undefined) el.range.value = v;
      el.box.classList.toggle('out', !!el.r && (v < el.r.min - 0.01 || v > el.r.max + 0.01));
    });
  }
  let refreshers = [];
  const refresh = () => { syncMeters(); refreshers.forEach(f => f()); };
  const live = (el, fill) => { const f = () => el.replaceChildren(...[fill()].flat(Infinity).filter(Boolean)); refreshers.push(f); return el; };
  const card = (title, ...kids) => h('section', { class: 'card' }, title ? h('h2', {}, title) : null, ...kids);
  const seg = (label, list, current, pick) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    list.map(([v, text, ic]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(current === v), onclick: () => pick(v) }, ic ? icon(ic) : null, text)));
  const drawer = (id, ic, title, sub, ...kids) => h('details', { class: 'drawer', id, open: !!state.open[id], ontoggle: e => { state.open[id] = e.target.open; } },
    h('summary', {}, icon(ic), h('span', {}, h('b', {}, title), sub ? h('small', {}, sub) : null)), h('div', { class: 'inside' }, ...kids));
  const nextButton = (text, step) => h('button', { type: 'button', class: 'primary big next', onclick: () => goStep(step) }, h('span', {}, text), icon('arrow'));

  function goStep(n) {
    state.step = n; state.focus = null;
    render();
    $('panel').scrollTop = 0;
    /* if the page has scrolled past the start of the choices, bring it back under the pinned tabs */
    const over = $('tabbar').getBoundingClientRect().bottom - $('panel').getBoundingClientRect().top;
    if (over > 1) window.scrollBy(0, -over);
  }
  const tabs = () => h('div', { class: 'tabs', role: 'group', 'aria-label': 'What to choose' }, TABS.map(([n, text]) =>
    h('button', { type: 'button', 'data-step': String(n), 'aria-pressed': String(state.step === n), onclick: () => goStep(n) }, text)));

  /* ---------- Body tab ---------- */
  function ownForm() {
    const female = state.presentation === 'female', inch = state.unit === 'in';
    /* While a size box is in use, the clothes come off and the tape shows where to measure. */
    const tape = k => () => { state.guide = k; update3d(); };
    const done = () => { state.guide = null; update3d(); };
    const num = (id, props) => h('input', Object.assign({ type: 'number', inputmode: 'decimal', id, min: 0, onblur: done }, props));
    let height;
    if (inch) {
      const all = state.given.height === undefined ? null : Math.round(state.given.height / IN);
      const set = () => { const f = parseFloat($('g-ft').value), i = parseFloat($('g-in').value) || 0; if (isFinite(f)) state.given.height = (f * 12 + i) * IN; else delete state.given.height; };
      height = h('fieldset', {}, h('legend', {}, 'Height'), h('div', { class: 'pairbox' },
        h('label', {}, num('g-ft', { placeholder: '5', max: 7, value: all === null ? '' : Math.floor(all / 12), oninput: set, onfocus: tape('height') }), 'feet'),
        h('label', {}, num('g-in', { placeholder: '8', max: 11, value: all === null ? '' : all % 12, oninput: set, onfocus: tape('height') }), 'inch')));
    } else height = h('label', {}, 'Height (cm)', num('g-height', { placeholder: '172', value: state.given.height === undefined ? '' : toUnit(state.given.height), onfocus: tape('height'),
      oninput: e => { const v = parseFloat(e.target.value); if (isFinite(v)) state.given.height = v; else delete state.given.height; } }));
    const field = (k, label, ex) => h('label', {}, label + ' (' + (inch ? 'inch' : 'cm') + ')', num('g-' + k, {
      step: '0.5', placeholder: String(inch ? Math.round(ex / IN) : ex), value: state.given[k] === undefined ? '' : toUnit(state.given[k]), onfocus: tape(k),
      oninput: e => { const v = parseFloat(e.target.value); if (isFinite(v)) state.given[k] = inch ? v * IN : v; else delete state.given[k]; }
    }));
    const w = scaleOf(WP.measure('weight')), weight = h('label', {}, 'Weight (' + (inch ? 'pounds' : 'kg') + ')', num('g-weight', {
      placeholder: String(Math.round((female ? 62 : 74) / w.k)), value: state.given.weight === undefined ? '' : Math.round(state.given.weight / w.k),
      oninput: e => { const v = parseFloat(e.target.value); if (isFinite(v)) state.given.weight = v * w.k; else delete state.given.weight; } }));
    return h('form', { id: 'ownForm', novalidate: true, onsubmit: e => {
      e.preventDefault();
      if (document.activeElement) document.activeElement.blur();
      if (!state.given.height) return toast('First type your height.');
      const wrong = ['height', 'weight', chestKey(), 'waist', 'hip'].find(k => { const v = state.given[k], m = WP.measure(k); return v !== undefined && (v < m.min - 1 || v > m.max + 1); });
      if (wrong) return toast('Please check your ' + PART_OR_HEIGHT[wrong] + '. That number looks wrong.');
      /* What was left out is guessed from height and weight, when there is a weight. */
      const typed = [chestKey(), 'waist', 'hip'].filter(k => state.given[k] !== undefined), guess = state.given.weight && typed.length < 3;
      const all = guess ? WP.estimate(state.presentation, state.given.height, state.given.weight) : {}, sizes = Object.assign({}, state.given);
      if (guess) [chestKey(), 'waist', 'hip'].forEach(k => { if (sizes[k] === undefined) sizes[k] = all[k]; });
      const near = WP.recommend(state.presentation, sizes, templates)[0];
      if (near) {
        selectTemplate(near.template.code, true);
        if (guess) state.meas = Object.assign({}, typed.length ? state.meas : all, Object.fromEntries(['weight', chestKey(), 'waist', 'hip'].map(k => [k, sizes[k]])));
        state.guessed = !!guess; resize(); state.comparing = false;
        /* on a phone the form keeps the picture small, so it closes to show the result */
        if (matchMedia('(max-width:700px)').matches) { state.open.own = false; window.scrollTo(0, 0); }
        toast(guess ? 'Done. Sizes you left out are a guess.' : 'Done. The figure now has your size.');
      }
      render();
    } },
      unitChoice(),
      h('div', { class: 'form' }, height, weight, field(chestKey(), female ? 'Bust' : 'Chest', female ? 92 : 97), field('waist', 'Waist', female ? 76 : 84), field('hip', 'Hips', 98)),
      h('p', { class: 'mute' }, 'Skip what you do not know. With your weight, the app guesses the rest. Tap a size box to see where to measure.'),
      h('button', { type: 'submit', class: 'primary big' }, 'Use my size'));
  }
  const PART_OR_HEIGHT = { height: 'height', weight: 'weight', chest: 'chest', bust: 'bust', waist: 'waist', hip: 'hips' };
  function styleForm() {
    const set = (k, v) => { remember(); state.look = Object.assign({}, state.look, { [k]: v }, k === 'skin' ? { ownSkin: false } : null); render(); };
    const sw = (k, list, labelFor) => h('div', { class: 'swatches' }, list.map(([v, color]) => h('button', { type: 'button', style: 'background:' + color, 'data-look': k + v, 'aria-label': labelFor(v), title: labelFor(v), 'aria-pressed': String(state.look[k] === v), onclick: () => set(k, v) })));
    const pick = (k, label, list) => h('label', {}, label, h('select', { id: 'look-' + k, onchange: e => set(k, e.target.value) }, list.map(v => h('option', { value: v, selected: state.look[k] === v }, v))));
    const skins = sw('skin', WP.SKIN.map(c => [c, c]), v => 'Skin colour ' + (WP.SKIN.indexOf(v) + 1));
    /* A textured figure comes with its own face and hair; only its skin tone can be changed. */
    const real = WP.figure(tpl().presentation);
    if (real) {
      const own = state.look.ownSkin !== false;
      skins.querySelectorAll('button').forEach(b => { if (own) b.setAttribute('aria-pressed', 'false'); });
      skins.prepend(h('button', { type: 'button', style: 'background:' + real.skinTone, 'data-look': 'skinOwn', class: 'own', 'aria-label': 'Skin as pictured', title: 'Skin as pictured', 'aria-pressed': String(own), onclick: () => { remember(); state.look = Object.assign({}, state.look, { ownSkin: true }); render(); } }, 'A'));
      return [h('h3', {}, 'Skin colour'), skins, h('p', { class: 'mute' }, 'This figure keeps its own face and hair. A is the colour as pictured.')];
    }
    return [h('h3', {}, 'Skin colour'), skins,
      h('h3', {}, 'Hair colour'), sw('hairColor', Object.entries(WP.HAIR_COLORS), v => v),
      h('div', { class: 'form' }, pick('hair', 'Hair', WP.HAIRSTYLES), pick('facialHair', 'Beard', WP.FACIAL), pick('face', 'Face shape', Object.keys(WP.FACES)))];
  }
  /* Fine sliders for tailors and shop staff. */
  function expertForm() {
    const t = tpl();
    const group = g => WP.MEASURES.filter(m => m.group === g && WP.appliesTo(m, t.presentation)).map(m => meter(m.key));
    return [unitChoice(), h('div', { class: 'row' },
      h('button', { type: 'button', id: 'undo', onclick: undo }, 'Undo'),
      h('button', { type: 'button', id: 'resetBody', onclick: () => { remember(); state.meas = Object.assign({}, tpl().defaults); state.mine = false; state.look = WP.defaultAppearance(state.presentation); render(); } }, 'Reset'),
      h('button', { type: 'button', id: 'estimate', onclick: () => {
        remember(); state.meas = WP.estimate(state.presentation, state.meas.height, state.meas.weight); state.mine = state.guessed = true; refresh(); update3d();
        toast('Guessed from height and weight. Measure with a tape to be sure.');
      } }, 'Guess from height and weight')),
      live(h('div', { class: 'stack', id: 'warnings' }), warnings),
      group('primary'),
      h('details', { class: 'more', id: 'adv', open: !!state.open.adv, ontoggle: e => { state.open.adv = e.target.open; } }, h('summary', {}, 'More measurements'), group('advanced')),
      h('details', { class: 'more', id: 'cal', open: !!state.open.cal, ontoggle: e => { state.open.cal = e.target.open; } }, h('summary', {}, 'Accuracy check'),
        h('p', { class: 'mute' }, 'Girth read back from the 3D figure, compared with the number it was asked to make. In centimetres.'),
        live(h('div', { class: 'scroll' }), () => {
          const s = shape(), got = WP.measureMesh(s, t.presentation);
          return h('table', {}, h('thead', {}, h('tr', {}, ['', 'Asked', 'On figure', 'Error'].map(x => h('th', {}, x)))),
            h('tbody', {}, ['neck', 'chest', 'bust', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle', 'upperArm', 'forearm', 'wrist']
              .filter(k => got[k] && s[k] !== undefined).map(k => h('tr', {}, h('td', {}, WP.measure(k).label), h('td', {}, cm(s[k])), h('td', {}, cm(got[k])), h('td', {}, Math.abs(got[k] - s[k]).toFixed(2))))));
        }))];
  }
  function bodyStep() {
    const bodies = templates.filter(t => t.presentation === state.presentation && t.status === 'published');
    return [h('h2', {}, 'Which body is like yours?'),
      seg('Man or woman', [['male', 'Man', 'man'], ['female', 'Woman', 'woman']], state.presentation, setPresentation),
      h('div', { class: 'cards bodies' }, bodies.map(t => {
        const on = !state.mine && t.code === state.code;
        return h('button', { type: 'button', class: 'pickcard', 'data-code': t.code, 'aria-pressed': String(on), onclick: () => pickBody(t.code) },
          bodyPicture(t), h('b', {}, bodyName(t)), on ? icon('tick', 'tick') : null);
      })),
      state.mine ? h('p', { class: 'note good', id: 'mine' }, state.guessed ? 'The figure is using your height and weight. The other sizes are a guess: measure with a tape to be sure.' : 'The figure is using your own size.') : null,
      drawer('own', 'ruler', 'I know my size', 'Type your height and weight', ownForm()),
      drawer('style', 'brush', WP.figure(tpl().presentation) ? 'Skin colour' : 'Skin and hair', null, styleForm()),
      drawer('expert', 'tools', 'Fine settings', null, expertForm()),
      nextButton('Next: pick clothes', 2)];
  }

  /* ---------- Add your own clothes ---------- */
  const DYES = [['#34383f', 'Black'], ['#f1f1ee', 'White'], ['#8d939b', 'Grey'], ['#35507a', 'Dark blue'], ['#5b8fd0', 'Blue'], ['#4f8a63', 'Green'], ['#c4483e', 'Red'], ['#dfa0b2', 'Pink'], ['#8c3b5e', 'Plum'], ['#cbbfb0', 'Stone'], ['#6f4f3c', 'Brown']];
  let draft = null;   /* the form being filled in; sizes in cm, all the way round */
  const newDraft = () => ({ id: null, kind: 'tee', cloth: 'jersey', ownCloth: false, color: '#5b8fd0', name: '', flat: true, many: false, of: 'cloth', size: '', vals: {}, text: '', asIs: false, said: {}, more: false, at: null, short: false, person: null,
    link: '', site: '', reading: false, problem: null, shop: null, told: null, from: {}, mine: {}, words: '', sold: [], pics: [], sides: {}, side: 'front', photo: null, seen: null, cut: null, trial: null, newPhoto: false, looking: false, picked: false, factsOpen: false });
  const openForm = d => { draft = d; state.guide = null; state.comparing = false; render(); $('panel').scrollTop = 0; window.scrollTo(0, 0); };
  const endTrial = d => { if (!d) return; if (d.cut) WP.PHOTOS.delete(d.cut.id); WP.OWN = WP.OWN.filter(g => g.id !== TRIAL); d.cut = d.trial = null; };
  const closeForm = () => { endTrial(draft); draft = null; render(); $('panel').scrollTop = 0; window.scrollTo(0, 0); };
  const TRIAL = 'own_trial';
  const placesOf = kind => WP.kind(kind).ask.concat(WP.kind(kind).more);
  /* What one box holds: half the way round when the garment lies flat, in the chosen unit. */
  const boxScale = key => (state.unit === 'in' ? IN : 1) * (draft.flat && draft.of === 'cloth' && WP.PLACES[key].girth ? 2 : 1);
  const boxValue = (key, v) => v === undefined ? '' : String(Math.round(v / boxScale(key) * 100) / 100);
  function editOwn(g) {
    const s = g.own, d = Object.assign(newDraft(), { id: s.id, kind: s.kind, cloth: s.cloth, ownCloth: true, color: s.color, name: s.name === WP.kind(s.kind).name ? '' : s.name, flat: !!s.flat, of: s.of, many: s.sizes.length !== 1 || s.of === 'body' || !!s.shop, short: !!s.short, seen: s.seen || null, person: s.unsized || s.shop ? s.person : null, shop: s.shop || null, photo: s.photo || null });
    d.mine.short = true;   /* settled when it was added */
    draft = d;
    if (s.photo) WP.photoSides(s.photo).then(sides => {
      if (draft !== d || d.newPhoto) return;
      Object.values(sides).forEach(x => { x.pic = { canvas: x.photo }; d.pics.push(x.pic); }); d.sides = sides; render();
    });
    if (s.unsized) d.from.sizes = 'none';   /* kept from when clothes could be worn without */
    else if (d.many) {
      d.flat = false; d.asIs = true;   /* these numbers were checked when they were added */
      const keys = placesOf(s.kind).filter(k => s.sizes.some(r => r[k] !== undefined));
      d.text = [['Size'].concat(keys.map(k => WP.placeOf(s.kind, k).name))].concat(s.sizes.map(r => [r.size].concat(keys.map(k => boxValue(k, r[k]))))).map(r => r.join('\t')).join('\n');
    } else { d.size = s.sizes[0].size === ONE ? '' : s.sizes[0].size; d.vals = Object.assign({}, s.sizes[0]); delete d.vals.size; d.more = WP.kind(s.kind).more.some(k => d.vals[k] !== undefined); }
    openForm(d);
  }
  /* The pasted chart as it stands, and in cm and all the way round; null when nothing could be read. */
  function readList() {
    const got = WP.readChart(draft.text, draft.kind, state.unit);
    return got && Object.assign(WP.fromChart(got, draft.kind, state.presentation, { unit: state.unit, flat: draft.flat, of: draft.of, asIs: draft.asIs, short: draft.said.short === undefined && draft.short && draft.from.short !== 'guess' ? true : draft.said.short }), { written: got.rows, lost: got.lost });
  }
  const placeName = key => WP.placeOf(draft.kind, key).name.toLowerCase();
  /* What only the person can answer about the list, or null. */
  const openQuestion = list => list.person && !draft.said.person ? 'person' : list.short && draft.said.short === undefined ? 'short' : list.falls && !draft.said.falls ? 'falls' : null;
  function aboutList(list, again) {
    const ask = openQuestion(list), many = list.other.map(placeName), notes = [], first = text => text[0].toUpperCase() + text.slice(1);
    if (many.length) notes.push(first(listed(many)) + (many.length > 1 || /s$/.test(many[0]) ? ' were' : ' was') + (draft.flat ? ' read as all the way round.' : ' read as lying flat.'));
    if (list.sleeve) notes.push('The sleeve was measured from the back of the neck, so ' + (list.sleeve === 'left' ? 'it is left out.' : 'half of the shoulders was taken off.'));
    if (list.lost.length) notes.push((list.lost.length > 1 ? 'Sizes ' + listed(list.lost) + ' are' : 'Size ' + list.lost[0] + ' is') + ' in the list twice. Only the first is used.');
    const answer = (text, act) => h('button', { type: 'button', onclick: () => { act(); again(); } }, text);
    return [notes.length ? h('p', { class: 'mute', id: 'chartNotes' }, notes.join(' ')) : null,
      ask === 'person' ? h('div', { class: 'note asks', id: 'chartAsk' }, h('b', {}, 'Is this the size of the person?'), h('div', { class: 'row' }, answer('Yes, the person', () => { draft.of = 'body'; }), answer('No, the clothes', () => { draft.said.person = true; })))
        : ask === 'short' ? h('div', { class: 'note asks', id: 'chartAsk' }, h('b', {}, 'Is this a short sleeve?'), h('div', { class: 'row' }, answer('Yes, it is short', () => { draft.said.short = true; }), answer('No, it is longer', () => { draft.said.short = false; })))
        : ask ? h('div', { class: 'note asks', id: 'chartAsk' }, h('b', {}, 'Size ' + list.falls.size + ' is smaller than size ' + list.falls.before + ' (' + placeName(list.falls.place) + '). Is that right?'),
          h('div', { class: 'row' }, answer('Yes, it is right', () => { draft.said.falls = true; }))) : null];
  }
  /* Picks inch or cm and flat or round by what the chart says, or by how large its numbers are. */
  function readUnits() {
    const got = WP.readChart(draft.text, draft.kind, state.unit);
    if (!got) return;
    const first = WP.kind(draft.kind).ask[0], way = (got.says[first] || {}).way, list = got.rows.map(r => r[first]).filter(Boolean).sort((a, b) => a - b), mid = list[list.length >> 1] || 0;
    state.unit = WP.guessUnit(got, draft.kind, state.unit);
    const round = mid * (state.unit === 'in' ? IN : 1);
    /* between the two, the heading decides: a chest width, or a chest circumference */
    const limit = first === 'chest' ? 74 : 54;
    if (mid && draft.of === 'cloth') draft.flat = round < limit * (way === 'flat' ? 1.25 : way === 'round' ? 0.8 : 1);
  }
  const wrongSize = (kind, key, v) => { const p = WP.placeOf(kind, key); return v < p.min ? 'small' : v > p.max ? 'big' : null; };
  /* Says what is wrong with one size and, when the numbers look halved or doubled, offers to read them the other way. */
  function complain(key, v, size, other_) {
    const how = wrongSize(draft.kind, key, v), other = draft.flat ? v / 2 : v * 2, swap = !other_ && draft.of === 'cloth' && WP.PLACES[key].girth && !wrongSize(draft.kind, key, other);
    const name = WP.placeOf(draft.kind, key).name.toLowerCase(), msg = 'Please check the ' + name + (size && size !== ONE ? ' of size ' + size : '') + '. It looks too ' + how + '.';
    if (swap) toast(msg + (draft.flat ? ' Is it all the way round?' : ' Is it measured flat?'), draft.flat ? 'All round' : 'Flat', () => { turnFlat(!draft.flat); render(); }); else toast(msg);
    const box = $('c-' + key); if (box) box.focus();
  }
  /* The numbers that were typed stay as they are; only what they mean changes. */
  function turnFlat(flat) {
    if (flat === draft.flat) return;
    Object.keys(draft.vals).forEach(k => { if (WP.PLACES[k].girth) draft.vals[k] *= flat ? 2 : 0.5; });
    draft.flat = flat;
  }
  function submitOwn() {
    const k = WP.kind(draft.kind), first = k.ask[0], need = WP.placeOf(draft.kind, first).name.toLowerCase();
    let rows, list = null;
    if (draft.reading) return toast('One moment, the page is still being read.');
    if (draft.many) {
      list = readList(); rows = (list ? list.rows : []).filter(r => r[first]);
      if (!rows.length) { askChart(); return toast(draft.text.trim() ? 'No sizes found yet. The list needs a line for each size, with the ' + need + '.' : 'This needs its size chart first.'); }
      if (openQuestion(list)) { const box = $('chartAsk'); box.scrollIntoView({ block: 'center' }); box.querySelector('button').focus({ preventScroll: true }); return toast('First answer the question about the list.'); }
    } else {
      if (!draft.vals[first]) { const box = $('c-' + first); if (box) box.focus(); return toast('First type the ' + need + '.'); }
      rows = [Object.assign({ size: draft.size.trim() || ONE }, draft.vals)];
    }
    for (const r of rows) for (const key of Object.keys(r)) if (key !== 'size' && wrongSize(draft.kind, key, r[key])) return complain(key, r[key], r.size, !!list && list.other.includes(key));
    const some = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sides = sidesOf(draft), filmed = draft.newPhoto && Object.keys(sides).length > 0, made = filmed ? WP.makePhoto(draft.kind, sides) : null, photo = made ? 'ph_' + some() : draft.newPhoto ? null : draft.photo;
    if (filmed && !made) { $('photos').scrollIntoView({ block: 'start' }); return toast('The dots on the photo are too close together.'); }
    const spec = { id: draft.id || 'own_' + some(), kind: draft.kind, cloth: draft.cloth, color: made ? made.colour : draft.color, name: draft.name, of: draft.many ? draft.of : 'cloth', flat: draft.flat, person: draft.person || state.presentation, sizes: rows, short: draft.short, seen: draft.seen, photo, shop: draft.shop };
    if (made) WP.keepPhoto(photo, made, sides).then(ok => { if (!ok) toast('This browser cannot keep the photos, so they last until you close the page.'); });
    const old = draft.id && wornAs(draft.id), g = shelve(spec);
    if (!g) return toast('These sizes could not be used. Please check them.');
    if (draft.id) Object.keys(state.worn).forEach(slot => { if (state.worn[slot].id === g.id) delete state.worn[slot]; });
    wear(g.id, old && g.sizes[state.presentation][old.size] ? old.size : null);
    state.sel = g.id; state.cmpSizes = []; if (state.fit === 'tape') state.fit = 'dressed';
    closeForm();
  }
  /* What was put into a text in one go: all that is new between the old beginning and the old end. */
  function putIn(was, now) {
    const most = Math.min(was.length, now.length); let a = 0, b = 0;
    while (a < most && was[a] === now[a]) a++;
    while (b < most - a && was[was.length - 1 - b] === now[now.length - 1 - b]) b++;
    return now.slice(a, now.length - b).trim();
  }
  /* A moment after typing stops: numbers that cannot be right are read again, in inch or cm and flat or round.
     A phone keyboard can also put in what was copied, and the browser calls that typing. Two lines or two
     numbers at once are never typed (`pasted`): they are read like any other paste, as soon as all of it is there. */
  let typing = 0, fresh = false;
  function typed(d, pasted) {
    clearTimeout(typing); fresh = fresh || !!pasted;
    typing = setTimeout(() => {
      const area = draft === d && $('chartText'), was = state.unit + d.flat, anew = fresh; fresh = false;
      if (!area) return;
      if (anew) d.asIs = false;
      if (anew || !draftRows(d)) readUnits();
      if (!anew && was === state.unit + d.flat) return peek();
      const on = document.activeElement === area, at = area.selectionStart;
      render();
      if (on) { $('chartText').focus({ preventScroll: true }); $('chartText').setSelectionRange(at, at); }
    }, fresh ? 60 : 700);
  }
  /* Takes the person to the place where the size chart goes. */
  function askChart() { const box = $('chartText'); if (!box) return; box.scrollIntoView({ block: 'center' }); box.focus({ preventScroll: true }); }
  function sketchOf(kind) {
    const s = WP.sketch(kind), t = document.createElement('template');   /* fixed drawings only */
    t.innerHTML = '<svg viewBox="0 0 120 142" class="sketch" aria-hidden="true"><path class="cloth" d="' + s.outline + '"/>' + placesOf(kind).filter(k => s.lines[k]).map(k => {
      const [a, b, c, d] = s.lines[k], l = Math.hypot(c - a, d - b) || 1, nx = -(d - b) / l * 2.6, ny = (c - a) / l * 2.6;
      return '<g data-line="' + k + '"><path d="M' + a + ' ' + b + 'L' + c + ' ' + d + 'M' + (a - nx) + ' ' + (b - ny) + 'L' + (a + nx) + ' ' + (b + ny) + 'M' + (c - nx) + ' ' + (d - ny) + 'L' + (c + nx) + ' ' + (d + ny) + '"/></g>';
    }).join('') + '</svg>';
    return t.content.firstChild;
  }
  function howTo(key) {
    const p = WP.placeOf(draft.kind, key);
    return [h('b', {}, p.name), h('span', {}, p.girth && !draft.flat ? 'All the way round. Measure across and double it.' : p.flat + '.')];
  }
  function sizeBoxes() {
    const k = WP.kind(draft.kind), usual = WP.usualFor(draft.kind, draft.cloth, state.presentation, state.meas), sketch = sketchOf(draft.kind), how = h('div', { class: 'how' });
    if (draft.short && usual.sleeve) usual.sleeve = WP.guessSizes(draft.kind, state.presentation, {}, true).sleeve;
    const point = key => { draft.at = key; sketch.querySelectorAll('[data-line]').forEach(g => g.classList.toggle('on', g.dataset.line === key)); how.replaceChildren(...howTo(key)); };
    const u = state.unit === 'in' ? 'inch' : 'cm';
    const box = key => h('label', {}, WP.placeOf(draft.kind, key).name + ' (' + u + ')', h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: 0, id: 'c-' + key,
      placeholder: usual[key] === undefined ? '' : String(Math.round(usual[key] / boxScale(key) * (state.unit === 'in' ? 2 : 1)) / (state.unit === 'in' ? 2 : 1)), value: boxValue(key, draft.vals[key]), onfocus: () => point(key),
      oninput: e => { const v = parseFloat(e.target.value); if (isFinite(v) && v > 0) draft.vals[key] = v * boxScale(key); else delete draft.vals[key]; peek(500); } }));
    point(placesOf(draft.kind).includes(draft.at) ? draft.at : k.ask[0]);
    return [h('div', { class: 'measure' }, sketch, how),
      h('div', { class: 'form' }, k.ask.map(box)),
      h('details', { class: 'more', id: 'moreSizes', open: draft.more, ontoggle: e => { draft.more = e.target.open; } }, h('summary', {}, 'More sizes, for a better answer'), h('div', { class: 'form' }, k.more.map(box))),
      h('p', { class: 'mute' }, 'Skip what you do not know. It is guessed for the picture, and not checked.')];
  }
  function chartBox() {
    const seen = h('div', { class: 'scroll', id: 'chartSeen' }), k = WP.kind(draft.kind), u = state.unit === 'in' ? 'inch' : 'cm';
    const show = () => {
      const list = readList(), got = list && { rows: list.written };
      if (!draft.text.trim()) return seen.replaceChildren();
      if (!got) return seen.replaceChildren(h('p', { class: 'note' }, 'No sizes found yet. Start each line with the size, then its numbers. The first line says what they are.'));
      const keys = [...new Set(got.rows.flatMap(r => Object.keys(r)))].filter(key => key !== 'size');   /* in the order of the chart, to compare them easily */
      seen.replaceChildren(h('p', { class: 'mute' }, 'This is what was read, in ' + u + ':'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Size'), keys.map(key => h('th', {}, WP.placeOf(draft.kind, key).name)))),
        h('tbody', {}, got.rows.map(r => h('tr', {}, h('td', {}, h('b', {}, r.size)), keys.map(key => h('td', {}, r[key] === undefined ? '–' : String(Math.round(r[key] * 100) / 100))))))), ...aboutList(list, render).filter(Boolean));
    };
    show();
    const usual = state.presentation === 'female' ? k.f : k.m;
    const example = [['Size'].concat(k.ask.map(key => WP.placeOf(draft.kind, key).name))].concat(['S', 'M', 'L'].map((size, i) => [size].concat(k.ask.map(key => Math.round((usual[key] + (i - 1) * (k.step[key] || 0)) / boxScale(key))))));
    const area = h('textarea', { id: 'chartText', rows: 6, spellcheck: 'false', 'aria-label': 'Size chart', placeholder: example.map(r => r.join('  ')).join('\n'), oninput: e => {
      const was = draft.text; draft.text = e.target.value.slice(0, 8000); draft.said = {}; show();
      typed(draft, !/^history/.test(e.inputType || '') && /\n|\d\D*\s\D*\d/.test(putIn(was, draft.text)));
    },
      onpaste: () => setTimeout(() => { clearTimeout(typing); fresh = false; draft.text = area.value.slice(0, 8000); draft.asIs = false; draft.said = {}; readUnits(); render(); }, 0) });
    area.value = draft.text;
    return [h('p', { class: 'mute' }, 'Copy the size chart from the shop’s page and paste it here. Is it a picture? Then type it. The line of your own size is enough.'), area, seen];
  }
  /* ---------- Clothes from a shop: its link, its words and its photos ---------- */
  const PROBLEMS = {
    refused: s => s + ' does not let other apps read its pages.', busy: s => s + ' did not let the app in just now. Wait a few minutes and try again.', missing: s => s + ' has no page at this link any more.',
    slow: s => s + ' took too long to answer.', gone: s => s + ' did not answer the app.', big: () => 'This page is too large to read.', nothing: () => 'No clothes were found on this page. Open one item in the shop and copy its link.',
    address: () => 'This link cannot be used. Copy the link of the item from the shop.', many: () => 'That was a lot of links. Wait a minute, then try again.', offline: () => 'You are not online right now.', off: () => 'This copy of the app cannot read links.'
  };
  const AGAIN = ['busy', 'slow', 'gone', 'many', 'offline'];
  async function askShop(link) {
    if (navigator.onLine === false) return { problem: 'offline' };
    try {
      const res = await fetch('api/shop?page=' + encodeURIComponent(link), { headers: { accept: 'application/json' } });
      if (!/json/.test(res.headers.get('content-type') || '')) return { problem: 'off' };
      const got = await res.json();
      return res.ok ? got : { problem: PROBLEMS[got.problem] ? got.problem : 'off' };
    } catch (e) { return { problem: window.claude ? 'off' : 'gone' }; }
  }
  async function readShop() {
    const d = draft, found = WP.findLink(d.link);
    if (!found) { const box = $('shopLink'); if (box) box.focus(); return toast(d.link.trim() ? 'No link was found in this. Copy it again from the shop.' : 'First paste the link.'); }
    if (d.reading) return;
    if (document.activeElement) document.activeElement.blur();
    Object.assign(d, { reading: true, problem: null, shop: null, pics: d.pics.filter(p => !p.url), site: WP.siteName(found.site), words: '' });
    if (d.from.sizes === 'shop') { d.text = ''; d.from.sizes = null; }   /* the last shop's chart is not for this one */
    dropPhotos(d); render();
    const got = await askShop(found.link);
    if (draft !== d) return;   /* the form was closed meanwhile */
    d.reading = false;
    if (got.problem) {
      /* even then the words in the link tell something */
      d.problem = got.problem;
      const told = WP.readProduct({ link: found.link, words: found.words });
      takeIn(told, 'link'); d.shop = { link: found.link, brand: told.brand, price: '', title: told.title, facts: [] };
      d.many = true; if (!d.text.trim()) d.from.sizes = 'none';
      render();
      return pickPhotos(d);   /* photos of the person's own may be left */
    }
    const told = WP.readProduct(got), facts = [['Made of', got.material], ['Colour', got.colour]].concat(got.details || []).filter(f => f[1]);
    d.shop = { link: got.link, brand: told.brand || got.shop, price: WP.priceWords(got.price), title: told.title, facts: facts.filter((f, i) => facts.findIndex(x => x[0].toLowerCase() === f[0].toLowerCase()) === i) };
    d.site = WP.siteName(got.site); const order = [...'2XS XXS XS S M L XL XXL 2XL 3XL XXXL 4XL 5XL 6XL'.split(' ')], rank = s => { const i = order.indexOf(String(s).toUpperCase()); return i < 0 ? parseFloat(s) || 99 : i; };
    d.sold = (got.sizes || []).slice().sort((a, b) => rank(a) - rank(b));
    takeIn(told, 'shop');
    if (!takeCharts(got.charts || [])) { d.many = true; d.text = ''; d.from.sizes = 'none'; }
    d.pics = d.pics.concat((got.photos || []).map(p => ({ url: p.url, alt: p.alt })));
    render();
    pickPhotos(d);
  }
  /* Fills in what was told, unless the person has chosen it already. `by` says where it came from: 'shop' or 'link'. */
  function takeIn(told, by) {
    const d = draft;
    d.told = told; d.person = told.person || null;
    if (!d.mine.short) { d.short = !!told.short; d.from.short = told.short || told.full ? by : null; }
    if (!d.mine.kind) { if (told.kind) setKind(told.kind); d.from.kind = told.kind ? by : 'guess'; }
    if (!d.mine.cloth) { d.ownCloth = !!told.cloth; d.cloth = told.cloth || WP.kind(d.kind).cloth; d.from.cloth = told.cloth ? by : 'guess'; }
    if (!d.mine.color) { if (told.color) d.color = told.color; d.from.color = told.color ? by : 'guess'; }
    if (!d.mine.name) d.name = told.name || '';
  }
  /* Takes the size table that says most about these clothes. */
  function takeCharts(texts) {
    const first = WP.kind(draft.kind).ask[0]; let best = null;
    texts.forEach(text => {
      const got = WP.readChart(text, draft.kind, state.unit), n = got ? got.rows.filter(r => r[first]).length : 0;
      if (!n) return;
      /* the size of the clothes says more than the size of the person, which is often written as "81-86" */
      const score = n - (WP.fromChart(got, draft.kind, state.presentation, { unit: WP.guessUnit(got, draft.kind, state.unit), flat: true, of: 'cloth' }).person ? 0.5 : 0) - (got.ranges ? 0.5 : 0);
      if (!best || score > best.score) best = { text, score };
    });
    if (!best) return false;
    Object.assign(draft, { many: true, of: 'cloth', text: best.text.slice(0, 8000), asIs: false, said: {} }); draft.from.sizes = 'shop';
    readUnits();
    return true;
  }
  function useWords() {
    const d = draft, text = d.words.trim();
    if (!text) { $('shopWords').focus(); return toast('First paste the words from the shop.'); }
    const told = WP.readProduct({ link: d.shop.link, text });
    takeIn(told, 'shop'); Object.assign(d.shop, { brand: d.shop.brand || told.brand, title: told.title || d.shop.title, facts: told.details });
    const sized = takeCharts([text]);
    render(); toast(sized ? 'Done. The sizes were found as well.' : draft.text.trim() ? 'Done. Now check what was filled in.' : 'Done. Now add the size chart.');
  }
  /* Where a value came from, next to its question. */
  function mark(key) {
    const by = draft.from[key], said = draft.told && draft.told.said[key];
    if (!by || draft.mine[key]) return null;
    return by === 'guess' ? h('span', { class: 'badge s-snug', 'data-mark': key }, 'A guess. Please check.') : h('span', { class: 'badge s-good', 'data-mark': key }, 'From the ' + by + (said ? ': ' + said : ''));
  }

  /* ---------- Photos on the clothes ---------- */
  const sideNow = () => WP.photoCovers(draft.kind) ? draft.side : 'front';
  const sidesOf = d => WP.photoCovers(d.kind) ? d.sides : d.sides.front ? { front: d.sides.front } : {};
  /* Many shops make smaller copies when asked. */
  const sized = (url, w) => { try { const u = new URL(url); if (u.hostname === 'cdn.shopify.com' || u.pathname.includes('/cdn/shop/')) { u.searchParams.set('width', w); u.searchParams.delete('height'); } return u.href; } catch (e) { return url; } };
  const through = url => 'api/shop?photo=' + encodeURIComponent(url);
  async function openPic(p) {
    if (p.canvas) return p.canvas;
    const url = sized(p.url, 1100), get = async (u, how) => { const r = await fetch(u, how); if (!r.ok) throw new Error('photo'); return WP.openPhoto(await r.blob()); };
    /* straight from the shop where its pictures may be used on a canvas, otherwise through our own address */
    try { p.canvas = await get(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (e) { p.canvas = await get(through(url)); }
    return p.canvas;
  }
  const guessOn = (d, canvas) => WP.guessDots(WP.pointsOf(canvas), d.kind, d.mine.color ? d.color : (d.told || {}).color || null);
  const about = dots => ({ short: dots.short, long: dots.long });
  const useFor = (d, side, p, dots) => { const all = dots || guessOn(d, p.canvas); p.about = about(all); d.sides[side] = { photo: p.canvas, dots: all.map(x => x.slice()), pic: p }; d.newPhoto = true; learnCut(d); };
  /* The photos also tell whether the sleeves are short and how long the clothes are. What the shop or the person says comes first. */
  function learnCut(d) {
    const who = d.person || state.presentation, worn = WP.cutFrom(d.kind, Object.values(sidesOf(d)).map(s => s.pic && s.pic.about).filter(Boolean), who), all = WP.cutFrom(d.kind, d.pics.map(p => p.about).filter(Boolean), who);
    if (all.length || !d.id) d.seen = all.length;
    if (!d.mine.short && !(d.told && (d.told.short || d.told.full)) && worn.short !== null) { d.short = worn.short; d.from.short = 'guess'; }
  }
  /* Another link is read: what the photos of the last shop put on the figure goes with them. */
  function dropPhotos(d) {
    Object.keys(d.sides).forEach(s => { const p = d.sides[s].pic; if (p && !d.pics.includes(p)) { delete d.sides[s]; d.newPhoto = true; d.picked = false; d.side = 'front'; } });
    learnCut(d);
  }
  /* Looks through the first photos for a front and a back. The person sees what was picked, and can pick another. */
  async function pickPhotos(d) {
    if (d.sides.front || !d.pics.length) return;
    const run = d.looking = {}; render();
    const seen = [], here = p => d.pics.includes(p);   /* not when another link was read meanwhile */
    for (const p of d.pics.slice(0, 8)) {
      if (!here(p)) continue;
      try { const c = await openPic(p), dots = guessOn(d, c); p.about = about(dots); seen.push({ p, dots, like: dots.like || 0, back: !!dots.back }); } catch (e) { p.bad = true; }
      if (draft !== d) return;
      await new Promise(ok => setTimeout(ok));
    }
    if (d.looking === run) d.looking = false;
    seen.splice(0, seen.length, ...seen.filter(x => here(x.p)));
    if (!d.sides.front) {
      const best = list => list.map((x, i) => Object.assign({ score: x.like * 0.94 ** i }, x)).sort((a, b) => b.score - a.score)[0];
      const fronts = seen.filter(x => !x.back), front = best(fronts.length ? fronts : seen), back = fronts.length && WP.photoCovers(d.kind) && best(seen.filter(x => x.back && x.like > front.like * 0.6));   /* a close-up is no back */
      if (front) { useFor(d, 'front', front.p, front.dots); d.picked = true; }
      if (back && !d.sides.back) useFor(d, 'back', back.p, back.dots);
    }
    render();
  }
  async function choosePic(p) {
    const d = draft, side = sideNow(), now = d.sides[side];
    d.picked = false;
    if (now && now.pic === p) { delete d.sides[side]; d.newPhoto = true; return render(); }
    p.busy = true; render();
    try { await openPic(p); } catch (e) { p.bad = true; }
    p.busy = false;
    if (draft !== d || !d.pics.includes(p)) return;
    if (p.canvas) useFor(d, side, p); else toast('This photo could not be opened. Try another one.');
    render();
  }
  async function takePhotos(files) {
    const d = draft; let lost = 0, first = null;
    for (const f of files.slice(0, 12)) try { const p = { canvas: await WP.openPhoto(f) }; d.pics.push(p); first = first || p; } catch (e) { lost++; }
    if (draft !== d) return;
    if (lost) toast(lost > 1 ? lost + ' photos could not be opened.' : 'This photo could not be opened. Try another one.');
    if (first && d.side === 'back' && !d.sides.back && WP.photoCovers(d.kind)) useFor(d, 'back', first);
    render();
    pickPhotos(d);
  }
  function setKind(kind) {
    const was = draft.kind, d = draft;
    d.kind = kind;
    if (!d.ownCloth) d.cloth = WP.kind(kind).cloth;
    if (was === kind) return;
    Object.keys(d.vals).forEach(key => { if (!placesOf(kind).includes(key)) delete d.vals[key]; }); d.at = null;
    /* other clothes are marked in other places */
    Object.values(d.sides).forEach(s => { d.newPhoto = true; if (WP.dotGroup(was) !== WP.dotGroup(kind)) { const all = guessOn(d, s.photo); s.dots = all.map(x => x.slice()); s.moved = false; if (s.pic) s.pic.about = about(all); } });
    learnCut(d);
  }
  /* The clothes with the photo on them, small in the form and at once on the big figure, so that a wrong dot shows. */
  let peeking = 0, peeks = 0;
  /* `wait`: a little longer while someone is still typing */
  function peek(wait) {
    clearTimeout(peeking);
    peeking = setTimeout(() => {
      const d = draft, box = $('photoPeek'), sides = d && sidesOf(d);
      if (!box || !Object.keys(sides).length) return;
      const same = d.kind + JSON.stringify(Object.keys(sides).map(s => [s, d.pics.indexOf(sides[s].pic), sides[s].dots]));
      if (!d.cut || d.cut.same !== same) { const made = WP.makePhoto(d.kind, sides); if (d.cut) WP.PHOTOS.delete(d.cut.id); d.cut = { same, made, id: 'ph_trial' + (++peeks) }; if (made) WP.PHOTOS.set(d.cut.id, made); }
      const { made, id } = d.cut, side = sideNow();
      if (!made) { endTrial(d); update3d(); return box.replaceChildren(h('p', { class: 'mute' }, 'The dots are too close together.')); }
      let src = null;
      if (stage && !waiting(state.presentation)) {
        const pres = state.presentation, t = WP.template(pres === 'female' ? 'HUM_F_02' : 'HUM_M_02'), m = WP.onFigure(t, t.defaults);
        const look = { id: TRIAL, kind: d.kind, cloth: d.cloth, color: made.colour, short: d.short, seen: d.seen, person: d.person || pres, photo: id }, rows = draftRows(d);
        /* the small picture only checks the dots, in the usual size; the big figure waits for the real sizes */
        const free = WP.makeGarment(Object.assign({ unsized: true, sizes: [] }, look)), g = rows && register(Object.assign({ of: d.many ? d.of : 'cloth', sizes: rows }, look));
        src = stage.itemShot(WP.buildGarment(free, WP.recommendSize(free, t.defaults, pres).best.size, m, pres, { strain: false, fall: false }), side === 'back' ? Math.PI : 0, 0);
        /* on a phone the form takes the place of the big figure */
        if (!g) { if (d.trial) { d.trial = null; update3d(); } }
        else if ($('stage').offsetParent) {
          const rec = WP.recommendSize(g, state.meas, pres, state.pref), old = d.id && wornAs(d.id);
          d.trial = { photo: id, slot: g.slot, id: g.id, size: old && g.sizes[pres][old.size] ? old.size : (rec.best || rec.all[rec.all.length - 1]).size };
          update3d();
        }
      }
      box.replaceChildren(src ? h('img', { src, alt: 'The clothes with this photo on them' }) : made[side] || made.tile);
    }, wait || 60);
  }
  /* The sizes typed so far, or null when there are none that could be used yet. */
  function draftRows(d) {
    const first = WP.kind(d.kind).ask[0], list = d.many ? readList() : null, rows = (d.many ? list ? list.rows : [] : [Object.assign({ size: d.size.trim() || ONE }, d.vals)]).filter(r => r[first]);
    return rows.length && rows.every(r => Object.keys(r).every(key => key === 'size' || !wrongSize(d.kind, key, r[key]))) ? rows : null;
  }
  /* What is on the figure: while clothes are being added, those take the place of what was worn there. */
  function outfitNow() {
    const t = draft && state.fit === 'dressed' && draft.trial;
    if (!t) return state.worn;
    const on = Object.assign({}, state.worn, { [t.slot]: { id: t.id, size: t.size } });
    if (t.slot === 'full') { delete on.top; delete on.bottom; } else if (t.slot !== 'outer') delete on.full;
    return on;
  }
  const smallOf = p => { if (!p.small) { const c = document.createElement('canvas'), k = 240 / p.canvas.width; c.width = 240; c.height = Math.round(p.canvas.height * k); c.getContext('2d').drawImage(p.canvas, 0, 0, c.width, c.height); p.small = c.toDataURL('image/jpeg', 0.8); } return p.small; };
  function photosBox() {
    const d = draft, two = WP.photoCovers(d.kind), side = sideNow(), now = d.sides[side], group = WP.dotGroup(d.kind), some = d.pics.length > 0;
    const shot = (p, i) => h('button', { type: 'button', class: 'shot' + (p.busy ? ' busy' : ''), 'data-pic': String(i), 'aria-pressed': String(!!now && now.pic === p), disabled: p.bad, 'aria-label': 'Photo ' + (i + 1) + (p.alt ? ': ' + p.alt.slice(0, 80) : ''), onclick: () => choosePic(p) },
      p.url && !p.canvas ? h('img', { src: p.far ? through(sized(p.url, 240)) : sized(p.url, 240), alt: '', referrerpolicy: 'no-referrer', loading: 'lazy', onerror: e => { if (!p.far) { p.far = true; e.target.src = through(sized(p.url, 240)); } else { p.bad = true; e.target.closest('button').disabled = true; } } }) : h('img', { src: smallOf(p), alt: '' }),
      now && now.pic === p ? icon('tick', 'tick') : null);
    const add = h('label', { class: some ? 'shot add' : 'addshots' }, icon('camera'), h('span', {}, some ? 'Add' : 'Add photos'), h('input', { type: 'file', id: 'addPhotos', class: 'sr', accept: 'image/*', multiple: true, onchange: e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) takePhotos(files); } }));
    const tap = !two ? 'Tap a photo that shows the cloth well.' : side === 'front' ? 'Tap the photo that shows the whole front.' : 'Tap a photo of the back. Without one, the back is plain cloth.';
    /* What the dots are for, one line for each colour and place. */
    const dot = (tone, name, where) => h('li', {}, h('i', { class: tone, 'aria-hidden': 'true' }), h('span', {}, h('b', {}, name), ' ' + where));
    const key = group === 'legs' ? [dot('red', 'The red box:', 'put it on one leg, on plain cloth without a pocket.')]
      : [group === 'skirt' ? null : dot('blue', 'Blue dot:', 'the middle of the neck, at the collar.'), dot('red', 'Two red dots at the top:', group === 'skirt' ? 'the left and right end of the waist.' : 'just under the arms, left and right.'),
        dot('red', 'Two red dots at the bottom:', group === 'skirt' ? 'the bottom corners.' : 'the bottom corners. If it is tucked in, put them at the belt.')];
    const help = h('div', { class: 'dothelp', id: 'dotHelp' }, h('h4', {}, group === 'legs' ? 'What is the box for?' : 'What are the dots for?'),
      h('p', {}, group === 'legs' ? 'It shows the app which cloth to use. Only the colour and pattern inside it go on the figure.' : 'They show the app where the clothes are in the photo. Then the cloth goes on the figure, and not the face, the arms or the wall.'),
      h('ul', {}, key), h('p', {}, 'In the wrong place? Drag it there. The small picture below changes with it.'));
    if (Object.keys(sidesOf(d)).length) peek(); else endTrial(d);
    return h('div', { class: 'ask', id: 'photos' }, h('div', { class: 'askhead' }, h('h3', {}, some ? 'Photos' : 'Photos (you can skip this)'), now && d.picked ? h('span', { class: 'badge s-snug' }, 'A guess. Please check.') : null),
      two && some ? seg('Which side', [['front', 'Front'], ['back', 'Back']], side, v => { d.side = v; render(); }) : null,
      h('p', { class: d.looking ? 'mute busy' : 'mute' }, d.looking ? 'Looking at the photos…' : some ? tap : 'They show the real cloth, colour and print on the figure. They stay on this device.'),
      some ? h('div', { class: 'strip', role: 'group', 'aria-label': 'Photos' }, d.pics.map(shot), add) : add,
      now ? h('div', { class: 'dotstep' }, h('p', {}, group === 'legs' ? 'Is the box on one leg? If not, drag it there.' : 'Are the dots in the right place? If not, drag them.'), WP.dotBox(now.photo, now.dots, d.kind, dots => { if (!dots) return; now.dots = dots; now.moved = true; d.newPhoto = true; d.picked = false; peek(); }), help,
        h('div', { class: 'peek' }, h('div', { id: 'photoPeek', class: 'pic' }, blank()), h('div', {}, h('b', {}, 'This is how it will look'), h('p', { class: 'mute' }, !two ? 'Pockets and seams are drawn, not taken from the photo.' : 'Sleeves and sides are drawn in the same cloth, not taken from the photo.' + (d.sides.back ? '' : ' The back is plain cloth until you add a photo of it.'))))) : null);
  }

  /* The link and what came of it. */
  function shopBox() {
    const d = draft, s = d.shop, told = d.told || {};
    const field = h('input', { type: 'text', inputmode: 'url', id: 'shopLink', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'https://', value: d.link, 'aria-label': 'Link from a shop', oninput: e => { d.link = e.target.value.slice(0, 4000); },
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); readShop(); } }, onpaste: () => setTimeout(() => { if (draft !== d) return; d.link = field.value.slice(0, 4000); if (WP.findLink(d.link)) readShop(); }, 0) });
    const warn = told.cannot ? 'This looks like ' + told.cannot + '. Only clothes can go on the figure.' : told.child ? 'This looks like clothes for children. The figures here are grown-ups.' : null;
    return h('div', { class: 'ask shopbox', id: 'shopBox' }, h('h3', {}, 'Paste a link from a shop'),
      h('div', { class: 'linkrow' }, field, h('button', { type: 'button', id: 'readLink', class: 'primary', disabled: d.reading, onclick: readShop }, d.reading ? 'Reading…' : 'Read it')),
      h('div', { role: 'status', id: 'shopSaid' },
        d.reading ? h('p', { class: 'mute busy' }, 'Reading the page of ' + d.site + '…')
          : d.problem ? [h('div', { class: 'note asks', id: 'shopProblem' }, h('b', {}, PROBLEMS[d.problem](d.site)), AGAIN.includes(d.problem) ? h('div', { class: 'row' }, h('button', { type: 'button', onclick: readShop }, 'Try again')) : null,
            ['address', 'nothing'].includes(d.problem) ? null : [h('p', {}, 'You can still add it:'), h('ol', {}, h('li', {}, 'Save the photos from the shop, or take screenshots. Add them below.'), h('li', {}, 'Copy the words about it from the shop, and paste them here.'), h('li', {}, 'Check the rest, and add the size chart. It is needed.')),
              h('textarea', { id: 'shopWords', rows: 4, class: 'words', 'aria-label': 'Words from the shop', placeholder: 'Name, cloth, colour, size table…', value: d.words, oninput: e => { d.words = e.target.value.slice(0, 20000); }, onpaste: e => { const box = e.target; setTimeout(() => { if (draft !== d) return; d.words = box.value.slice(0, 20000); useWords(); }, 0); } }),
              h('div', { class: 'row' }, h('button', { type: 'button', id: 'useWords', onclick: useWords }, 'Use these words'))])]
          : s ? [shopCard(s), noChart()] : h('p', { class: 'mute' }, 'Shirts, dresses, trousers and more. Only the link is sent, never your sizes.')),
      warn && !d.reading ? h('div', { class: 'note', id: 'shopWarn' }, warn) : null);
  }
  /* Nothing goes on the figure without its size chart, and the form says so at once. */
  const noChart = () => !draft.many || draft.from.sizes !== 'none' || draft.text.trim() ? null : h('div', { class: 'note asks', id: 'noChart' }, h('b', {}, 'No size chart was found.'),
    h('p', {}, 'Clothes go on by their size chart, so this cannot be put on without one. Look for “Size chart” in the shop.' + (draft.sold.length ? ' It sells ' + listed(draft.sold.slice(0, 12)) + '.' : '')), h('div', { class: 'row' }, h('button', { type: 'button', id: 'toChart', onclick: askChart }, 'Add the size chart')));
  function shopCard(s) {
    return h('div', { class: 'found', id: 'found' }, h('b', {}, s.title || s.brand), h('p', { class: 'mute' }, [s.brand, s.price].filter(Boolean).join(', ') + (s.link ? ' ' : ''), s.link ? h('a', { href: s.link, target: '_blank', rel: 'noopener noreferrer' }, 'See in shop') : null),
      s.facts && s.facts.length ? h('details', { class: 'more', id: 'shopFacts', open: draft.factsOpen, ontoggle: e => { if (draft) draft.factsOpen = e.target.open; } }, h('summary', {}, 'What the shop says'), h('dl', {}, s.facts.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))) : null);
  }

  /* Long or short: only asked when no number says it. */
  const sleeveAsk = () => ['shirt', 'kurta', 'sweater'].includes(draft.kind) && !(draftRows(draft) || []).some(r => r.sleeve !== undefined);
  function addForm() {
    const k = WP.kind(draft.kind), c = WP.cloth(draft.cloth), known_ = !!draft.id;
    const pick = kind => { draft.mine.kind = true; setKind(kind); render(); }, filmed = Object.keys(sidesOf(draft)).length > 0 || (!!draft.photo && !draft.newPhoto);
    const head = (text, key) => h('div', { class: 'askhead' }, h('h3', {}, text), mark(key));
    const words = h('p', { class: 'mute', id: 'clothWords' }, WP.clothWords(c));
    const swatches = h('div', { class: 'swatches' }, DYES.map(([v, name]) => h('button', { type: 'button', style: 'background:' + v, 'data-look': 'dye' + v, 'aria-label': name, title: name, 'aria-pressed': String(draft.color === v), onclick: () => { draft.color = v; draft.mine.color = true; render(); } })),
      h('label', { class: 'dye' + (DYES.some(d => d[0] === draft.color) ? '' : ' on'), title: 'Another colour' }, h('input', { type: 'color', id: 'dyeAny', value: draft.color, 'aria-label': 'Another colour', onchange: e => { draft.color = e.target.value; draft.mine.color = true; render(); } })));
    const flat = draft.many && draft.of === 'body' ? null : h('div', { class: 'ask' }, h('h3', {}, 'How were they measured?'), seg('How were they measured?', [['flat', 'Lying flat'], ['round', 'All the way round']], draft.flat ? 'flat' : 'round', v => { turnFlat(v === 'flat'); render(); }));
    return [h('button', { type: 'button', class: 'link backlink', id: 'addBack', onclick: closeForm }, icon('back'), h('span', {}, 'Back to clothes')),
      h('form', { id: 'addForm', novalidate: true, onsubmit: e => { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); submitOwn(); } },
        h('h2', {}, known_ ? 'Change your clothes' : 'Add your own clothes'),
        known_ ? [draft.shop ? shopCard(draft.shop) : null, noChart()] : shopBox(), photosBox(),
        h('div', { class: 'ask' }, head('What is it?', 'kind'), draft.told && !draft.mine.kind && draft.from.kind !== 'guess' ? h('div', { class: 'chosen', id: 'kindSaid' }, icon(ICONS[k.id] ? k.id : 'oxford'), h('b', {}, k.name), h('button', { type: 'button', id: 'kindChange', onclick: () => { draft.mine.kind = true; render(); } }, 'Change')) : h('div', { class: 'kinds', role: 'group', 'aria-label': 'What is it?' }, WP.KINDS.map(x => h('button', { type: 'button', 'data-kind': x.id, 'aria-pressed': String(x.id === draft.kind), onclick: () => pick(x.id) }, icon(ICONS[x.id] ? x.id : 'oxford'), h('span', {}, x.name))))),
        sleeveAsk() ? h('div', { class: 'ask', id: 'sleeveAsk' }, head('Sleeves', 'short'), seg('Sleeves', [['long', 'Long'], ['short', 'Short']], draft.short ? 'short' : 'long', v => { draft.short = v === 'short'; draft.mine.short = true; render(); })) : null,
        h('div', { class: 'ask' }, h('div', { class: 'askhead' }, h('label', { for: 'clothPick' }, h('h3', {}, 'What is it made of?')), mark('cloth')), h('select', { id: 'clothPick', onchange: e => { draft.cloth = e.target.value; draft.ownCloth = draft.mine.cloth = true; document.querySelectorAll('[data-mark=cloth]').forEach(x => x.remove()); words.textContent = WP.clothWords(WP.cloth(draft.cloth)); } }, WP.CLOTHS.map(x => h('option', { value: x.id, selected: x.id === draft.cloth }, x.name))), words),
        /* something from a shop has a size chart; something at home can be measured */
        draft.shop ? h('div', { class: 'ask', id: 'chartHead' }, head('Size chart', draft.from.sizes === 'shop' ? 'sizes' : ''), draft.from.sizes === 'none' && !draft.text.trim() ? h('p', { class: 'mute' }, 'Needed, or it cannot be put on.') : null)
          : h('div', { class: 'ask' }, h('h3', {}, 'What sizes do you have?'), seg('What sizes do you have?', [['one', 'One item'], ['many', 'A size chart']], draft.many ? 'many' : 'one', v => { draft.many = v === 'many'; render(); })),
        unitChoice(),
        draft.many ? h('div', { class: 'ask' }, h('h3', {}, 'The numbers are the size of'), seg('The numbers are the size of', [['cloth', 'The clothes'], ['body', 'The person']], draft.of, v => { draft.of = v; render(); })) : null,
        flat, draft.many ? chartBox() : sizeBoxes(),
        draft.many ? null : h('label', { class: 'ask' }, h('h3', {}, 'Size on the label (you can skip this)'), h('input', { type: 'text', id: 'c-label', maxlength: WP.LONGEST_SIZE, placeholder: 'M', value: draft.size, oninput: e => { draft.size = e.target.value; } })),
        h('div', { class: 'ask' }, head('Colour', filmed ? '' : 'color'), filmed ? h('p', { class: 'mute', id: 'photoColour' }, 'The colour comes from the photo.') : swatches),
        h('label', { class: 'ask' }, h('h3', {}, 'Name (you can skip this)'), h('input', { type: 'text', id: 'c-name', maxlength: 24, placeholder: k.name, value: draft.name, oninput: e => { draft.name = e.target.value; draft.mine.name = true; } })),
        h('button', { type: 'submit', class: 'primary big', id: 'addSave' }, known_ ? 'Save the changes' : 'Put it on'),
        known_ ? h('button', { type: 'button', class: 'link', id: 'addDelete', onclick: () => { const id = draft.id; endTrial(draft); draft = null; unshelve(id); } }, 'Delete it') : null)];
  }

  /* ---------- Clothes tab: one tile per item, with everything about it inside ---------- */
  function sizePicker(g, rec, w) {
    const names = rec.all.map(x => x.size), long = Math.max(...names.map(n => n.length));
    return h('div', { class: 'sizes' + (names.length > 7 || (long > 4 && names.length > 2) ? ' many' : ''), role: 'group', 'aria-label': g.name + ' size' }, rec.all.map(x => {
      const best = rec.best && rec.best.size === x.size;
      const say = 'Size ' + x.size + ', ' + WP.STATES[x.worst].label + (best ? ', best for you' : '');
      return h('button', { type: 'button', class: best ? 'best' : null, 'data-size': x.size, title: say, 'aria-label': say, 'aria-pressed': String(!!w && w.size === x.size),
        /* choosing a size of something that is off puts it on in that size */
        onclick: () => { if (!wornAs(g.id)) toggle(g.id); wear(g.id, x.size); state.sel = g.id; render(); } }, x.size, best ? h('i', { 'aria-hidden': 'true' }, '★') : null);
    }));
  }
  function itemTile(item) {
    const extra = WP.accessory(item.id), w = extra ? null : wornAs(item.id), on = extra ? state.extras.includes(item.id) : !!w;
    const rec = extra ? null : WP.recommendSize(item, state.meas, state.presentation, state.pref);
    const r = w ? fitOf(w) : null;
    const free = item.unsized, only = rec && (free ? { size: ONE, worst: 'unknown' } : rec.all.length === 1 ? rec.all[0] : null), change = item.own && (() => { editOwn(item); if (free) askChart(); }), shop = item.own && item.own.shop;   /* a single item, not a range of sizes */
    const at = r && where(r), said = r ? pill(r.worst, at.main) : only ? pill(only.worst) : h('span', { class: 'badge' }, extra ? on ? 'Wearing' : 'One size' : rec.best ? 'Best size ' + rec.best.size : 'No size fits you');
    const unsure = item.own && !free ? Object.keys(item.ease).filter(z => item.guessed.includes(z) && z !== 'bicep').map(z => ZONE[z]) : [];
    const why = free ? 'It can go on when its size chart is added.' : r ? at.rest.concat(rec.best && rec.best.size === w.size ? [] : advice(w)).join(' ') : '';
    return h('div', { class: 'tile' + (on ? ' on' : ''), 'data-tile': item.id },
      h('div', { class: 'top' },
        h('button', { type: 'button', class: 'pickcard item', 'data-item': item.id, 'aria-pressed': String(on), 'aria-label': item.name, onclick: () => toggle(item.id) },
          h('span', { class: 'pic' }, picture(item.id)), on ? icon('tick', 'tick') : null),
        h('div', { class: 'info' },
          h('div', { class: 'name' }, h('b', {}, item.name),
            h('button', { type: 'button', class: on ? 'wear quiet' : 'wear', 'data-wear': item.id, 'aria-label': (on ? 'Take off ' : free ? 'Add sizes of ' : 'Try on ') + item.name, onclick: () => toggle(item.id) }, on ? 'Take off' : free ? 'Add sizes' : 'Try on')),
          said,
          why ? h('p', { class: 'why' }, why) : null,
          unsure.length ? h('p', { class: 'why mute' }, 'Not checked: ' + listed(unsure) + '.') : null,
          shop ? h('p', { class: 'why mute shopline' }, [shop.brand, shop.price].filter(Boolean).join(', '), shop.link ? h('a', { href: shop.link, target: '_blank', rel: 'noopener noreferrer', 'data-shop': item.id, 'aria-label': 'See ' + item.name + ' in the shop' }, 'See in shop') : null) : null,
          item.own ? h('div', { class: 'made' }, h('small', {}, WP.cloth(item.cloth).name + (only && only.size !== ONE ? ', size ' + only.size : '')), h('button', { type: 'button', class: 'link', 'data-change': item.id, 'aria-label': 'Change ' + item.name, onclick: change }, 'Change')) : null)),
      rec && !only ? sizePicker(item, rec, w) : null);
  }
  function clothesStep() {
    if (draft) return addForm();
    const mine = ownClothes();
    return [h('div', { class: 'listhead' }, h('h2', {}, 'Pick your clothes'), h('span', { class: 'mute key' }, h('i', { 'aria-hidden': 'true' }, '★'), 'best for you')),
      h('button', { type: 'button', id: 'addOwn', class: 'addown', onclick: () => openForm(newDraft()) }, icon('plus'), h('span', {}, h('b', {}, 'Add your own clothes'), h('small', {}, 'Paste a shop link, or type the sizes'))),
      mine.length ? h('div', { class: 'cards items' }, mine.map(itemTile)) : null,
      h('p', { class: 'mute samples' }, 'Sample sizes, not from a real shop.'),
      h('div', { class: 'cards items' }, wearable().filter(g => !g.own).map(itemTile)),
      h('div', { class: 'listhead' }, h('h2', {}, 'Extras')),
      h('div', { class: 'cards items' }, WP.ACCESSORIES.map(itemTile))];
  }

  /* ---------- Does it fit: controls around the picture ---------- */
  function compareTable(two) {
    const t = tpl();
    if (state.cmpKind === 'bodies') {
      const [a, b] = two.map(x => x.template), keys = WP.MEASURES.filter(m => m.group === 'primary' && WP.appliesTo(m, t.presentation) && !m.estimateOnly);
      return h('table', {}, h('thead', {}, h('tr', {}, ['', bodyName(a), bodyName(b)].map(x => h('th', {}, x)))),
        h('tbody', {}, keys.map(m => h('tr', {}, h('td', {}, nameOf(m.key)), h('td', {}, fmt(m.key, a.defaults[m.key])), h('td', {}, fmt(m.key, b.defaults[m.key]))))));
    }
    const w = wornAs(state.sel), [a, b] = two.map(x => fitOf(w, x.size));
    return h('table', {}, h('thead', {}, h('tr', {}, ['', 'You', sizeWord(a.size), sizeWord(b.size)].map(x => h('th', {}, x)))),
      h('tbody', {}, a.zones.map((z, i) => h('tr', {}, h('td', {}, z.label), h('td', {}, fmt(z.zone, z.body)),
        [z, b.zones[i]].map(y => h('td', {}, fmt(y.zone, y.garment), h('br'), h('span', { class: 'badge s-' + y.state }, WP.STATES[y.state].label)))))));
  }
  function compareForm() {
    const t = tpl(), bodies = state.cmpKind === 'bodies', worn = wornList().filter(hasSizes);
    const kind = seg('What to compare', [['sizes', 'Two sizes'], ['bodies', 'Two bodies']], state.cmpKind, v => {
      if (v === 'sizes' && !wornList().some(hasSizes)) return toast(wornList().length ? 'These clothes come in one size only.' : 'Put on some clothes first.');
      state.cmpKind = v; startPair(); render();
    });
    if (!bodies && !worn.length) return [kind, h('p', { class: 'note' }, 'Put on some clothes first.')];
    const item = !bodies && WP.garment(wornAs(state.sel) ? state.sel : worn[0].id);
    const options = bodies ? templates.filter(x => x.presentation === t.presentation && x.status === 'published').map(x => [x.code, bodyName(x)])
      : sizesOf(item).map(x => [x, sizeWord(x)]);
    const key = bodies ? 'compare' : 'cmpSizes';
    const current = state[key].length === 2 && state[key].every(v => options.some(o => o[0] === v)) ? state[key] : [options[0][0], options[1][0]];
    const pick = i => h('select', { id: 'cmp' + i, 'aria-label': (i ? 'Second ' : 'First ') + (bodies ? 'body' : 'size'), onchange: e => {
      const next = current.slice(); next[i] = e.target.value; state[key] = next; render();
    } }, options.map(([v, text]) => h('option', { value: v, selected: current[i] === v }, text)));
    const two = pairing();
    return [kind,
      !bodies && worn.length > 1 ? h('select', { id: 'cmpItem', 'aria-label': 'Which clothing', onchange: e => { state.sel = e.target.value; state.cmpSizes = []; startPair(); render(); } },
        worn.map(w => h('option', { value: w.id, selected: w.id === item.id }, WP.garment(w.id).name))) : null,
      h('div', { class: 'pair', id: 'sides' }, [0, 1].map(i => h('div', { class: 'side' }, pick(i), two && !bodies ? pill(fitOf(wornAs(state.sel), two[i].size).worst) : null))),
      two ? h('div', { class: 'scroll', id: 'cmpTable' }, compareTable(two)) : null];
  }
  function compare() {
    state.comparing = !state.comparing;
    if (state.comparing) {
      if (state.cmpKind === 'sizes' && !wornList().some(hasSizes)) state.cmpKind = 'bodies';
      if (state.fit === 'tape') state.fit = 'dressed';
      startPair();
    }
    render();
  }
  function fitControls() {
    const on = state.view === 'studio', views = $('fitViews'), more = $('fitmore');
    views.hidden = more.hidden = !on;
    $('middle').classList.toggle('comparing', on && state.comparing);
    views.replaceChildren(); more.replaceChildren();
    if (!on) return;
    views.append(...FITS.map(([val, text]) => h('button', { type: 'button', 'data-fit': val, 'aria-pressed': String(state.fit === val),
      onclick: () => { state.fit = val; state.focus = null; if (val === 'tape') state.comparing = false; render(); } }, text)));
    more.append(h('div', { class: 'fitrow' }, h('b', {}, 'I like my clothes'),
      seg('How you like your clothes', PREFS, state.pref, val => { state.pref = val; render(); }),
      h('button', { type: 'button', id: 'compareBtn', class: state.comparing ? 'primary' : null, onclick: compare }, icon('compare'), h('span', {}, state.comparing ? 'Stop comparing' : 'Compare'))));
    if (state.comparing) more.append(h('div', { class: 'comparebox' }, compareForm()));
  }

  /* ---------- Everything being worn ---------- */
  const offButton = item => h('button', { type: 'button', class: 'off', 'data-off': item.id, 'aria-label': 'Take off ' + item.name, title: 'Take off', onclick: () => toggle(item.id) }, icon('cross'));
  function clothRow(w) {
    const g = WP.garment(w.id), rec = WP.recommendSize(g, state.meas, state.presentation, state.pref);
    const best = rec.best && rec.best.size === w.size;
    return h('li', { class: 'worn', 'data-worn': g.id },
      h('div', { class: 'line' }, h('span', { class: 'pic' }, picture(g.id)),
        h('div', { class: 'who' }, h('b', {}, g.name), h('span', { class: 'row' }, h('small', { 'data-chosen': w.size, class: best && hasSizes(w) ? 'best' : null, title: best && hasSizes(w) ? 'Your best size' : null }, sizeWord(w.size)), pill(fitOf(w).worst))),
        offButton(g)));
  }
  const extraRow = a => h('li', { class: 'worn', 'data-worn': a.id },
    h('div', { class: 'line' }, h('span', { class: 'pic' }, picture(a.id)), h('div', { class: 'who' }, h('b', {}, a.name), h('small', {}, 'One size, for looks')), offButton(a)));
  function wearingCard(box) {
    const clothes = wornList(), extras = extraList(), count = clothes.length + extras.length;
    box.append(h('div', { class: 'wearhead' }, h('h2', {}, 'You’re wearing'), h('span', { class: 'count', 'aria-label': count + ' items' }, String(count))));
    if (!count) {
      box.append(h('div', { class: 'empty' }, icon('tee'), h('p', {}, 'Nothing on yet.'), h('button', { type: 'button', class: 'primary', onclick: () => { if (state.view !== 'studio') { state.step = 2; location.hash = 'studio'; } else goStep(2); } }, 'Pick clothes')));
      return;
    }
    if (clothes.length) box.append(h('h3', {}, 'Clothes'), h('ul', {}, clothes.map(clothRow)));
    if (extras.length) box.append(h('h3', {}, 'Extras'), h('ul', {}, extras.map(extraRow)));
    box.append(h('div', { class: 'wearfoot' }, h('button', { type: 'button', class: 'primary big', id: 'saveLook', onclick: saveLook }, icon('heart'), h('span', {}, 'Save this look')),
      h('button', { type: 'button', class: 'link', id: 'removeAll', onclick: removeAll }, 'Take everything off')));
  }

  /* ---------- Saved looks ---------- */
  let armed = null;
  function savedPanel(box) {
    box.append(h('div', { class: 'stack tight' }, h('h2', {}, 'My looks'),
      h('p', { class: 'mute' }, remote() ? 'Only you can see these.' : storageReady ? 'Saved on this device only.' : 'Loading your saved looks.')));
    const list = saved.filter(usable).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    if (!list.length && storageReady) {
      box.append(h('div', { class: 'empty' }, icon('heart'), h('p', {}, 'Nothing saved yet. Put on some clothes, then press Save.'),
        h('button', { type: 'button', class: 'primary', onclick: () => { state.step = 2; location.hash = 'studio'; } }, 'Pick clothes')));
      return;
    }
    list.forEach(a => {
      const t = templates.find(x => x.code === a.humanoid_template_id), look = a.appearance_configuration || {};
      const items = (Array.isArray(look.outfit) ? look.outfit : []).filter(w => w && (WP.garment(w.id) || adopt(w))).map(w => WP.garment(w.id).name + ' ' + (WP.garment(w.id).sizes[t.presentation][w.size] && w.size !== ONE && w.size[0] !== '~' ? w.size : '')).map(text => text.trim())
        .concat((storedExtras(a) || []).filter(id => WP.accessory(id)).map(id => WP.accessory(id).name));
      box.append(h('div', { class: 'look', 'data-look': a.id }, lookPicture(a, t),
        h('div', { class: 'who' }, h('b', {}, a.avatar_name), h('small', {}, items.length ? items.join(', ') : bodyName(t) + ' body'), h('small', {}, 'Height ' + fmt('height', a.measurements.height)),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'primary', onclick: () => openLook(a) }, 'Wear this'),
          h('button', { type: 'button', class: armed === a.id ? 'danger' : 'quiet', onclick: async () => {
            if (armed !== a.id) { armed = a.id; render(); return; }
            armed = null; try { await removeAvatar(a); } catch (e) { toast('Could not delete.'); }
          } }, armed === a.id ? 'Tap again to delete' : 'Delete')))));
    });
    drawLooks();
    box.append(h('a', { class: 'back', href: '#studio' }, 'Back to trying on'));
  }

  function readFile(file) {
    if (!file) return;
    if (file.size > 80 * 1048576) return toast('That file is over 80 MB. Export a smaller GLB.');
    file.arrayBuffer().then(buf => {
      if (previewing && stage) { stage.hideGLB(); previewing = false; }
      try { report = Object.assign(WP.checkGLB(buf), { name: file.name }); glbBuffer = buf; }
      catch (e) { report = { name: file.name, error: e.message || 'The file could not be read.' }; glbBuffer = null; }
      render();
    });
  }
  function assetsPanel(left, right) {
    const t = tpl();
    const drop = h('label', { id: 'drop', ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
      ondrop: e => { e.preventDefault(); drop.classList.remove('over'); readFile(e.dataTransfer.files[0]); } },
      'Drop a humanoid .glb here, or choose one. It stays on your device.', h('input', { type: 'file', id: 'glb', accept: '.glb', onchange: e => readFile(e.target.files[0]) }));
    left.append(h('h2', {}, 'Check a Meshy export'), drop);
    if (report) {
      left.append(h('h3', {}, report.name));
      if (report.error) left.append(h('div', { class: 'note bad' }, report.error));
      else {
        left.append(h('div', { class: 'note' + (report.verdict === 'fail' ? ' bad' : '') },
          report.verdict === 'fail' ? 'Not ready. Fix the failed checks before publishing.' : report.verdict === 'warn' ? 'Usable for preview. Review the warnings before publishing.' : 'Passes the automated checks. Still review A-pose, anatomy and weight painting by eye.'));
        if (stage) left.append(h('button', { type: 'button', id: 'preview', onclick: () => {
          if (previewing) { stage.hideGLB(); previewing = false; render(); return; }
          stage.showGLB(glbBuffer, () => { previewing = true; state.comparing = false; stage.morphGLB(WP.morphValues(tpl(), state.meas)); render(); }, () => toast('This GLB could not be displayed. Compressed files need a decoder this preview does not include.'));
        } }, previewing ? 'Back to the mannequin' : 'Preview on the stage'));
        left.append(h('div', {}, report.checks.map(c => h('div', { class: 'item' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, c.title),
          h('span', { class: 'badge ' + (c.level === 'pass' ? 's-good' : c.level === 'warn' ? 's-tight' : 's-wont') }, c.level === 'pass' ? 'Pass' : c.level === 'warn' ? 'Check' : 'Fail')),
          h('div', { class: 'mute' }, c.detail)))));
      }
    }
    const C = WP.CONTRACT;
    left.append(h('h3', {}, 'Asset contract'), h('p', { class: 'mute' }, C.format + '.'),
      h('details', { class: 'more' }, h('summary', {}, 'Morph target names'), h('code', {}, WP.MORPH_NAMES.join(', ')),
        h('p', { class: 'mute', style: 'margin-top:8px' }, 'Your list has no morph for ' + WP.UNCOVERED.map(k => WP.measure(k).label.toLowerCase()).join(', ') + '. Add targets or bone controls for these before calibration.')),
      h('details', { class: 'more' }, h('summary', {}, 'Bone names'), h('code', {}, C.bones.join(', '))));
    if (downloads) left.append(
      h('button', { type: 'button', onclick: () => download(t.code + '-measurements.json', { code: t.code, version: t.version, unit: 'cm', default_measurements: t.defaults, supported_measurements: Object.fromEntries(Object.keys(t.defaults).map(k => [k, WP.range(t, k)])) }) }, t.code + ' measurements.json'),
      h('button', { type: 'button', onclick: () => download(t.code + '-morph-targets.json', Object.entries(WP.MORPHS).map(([k, names]) => { const r = WP.range(t, k === 'abdomen' ? 'waist' : k); return { measurement_type: k, targets: names, minimum_value: r && r.min, default_value: r && r.def, maximum_value: r && r.max, unit: 'cm', calibration_data: 'placeholder, replace with values measured on the production mesh' }; })) }, t.code + ' morph-targets.json'));

    const admin = !db || canEdit;
    right.append(card('Humanoid library',
      h('p', { class: 'mute' }, db ? (canEdit ? 'Changes here reach everyone who opens this page.' : 'Only owners and editors can change the library.') : 'Changes last for this visit only.'),
      h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Template', 'Version', 'Status'].map(x => h('th', {}, x)))),
        h('tbody', {}, templates.map(x => h('tr', {},
          h('td', {}, x.code, h('div', { class: 'mute' }, x.bodyType)),
          h('td', {}, h('button', { type: 'button', disabled: !admin, title: 'Publish a new version', 'aria-label': 'New version of ' + x.code + ', now ' + x.version, onclick: () => saveTemplate(x, { version: 'v' + (parseInt(x.version.slice(1), 10) + 1) }) }, x.version + ' +')),
          h('td', {}, h('button', { type: 'button', disabled: !admin, 'aria-label': (x.status === 'published' ? 'Retire ' : 'Publish ') + x.code, onclick: () => {
            if (x.status === 'published' && templates.filter(y => y.presentation === x.presentation && y.status === 'published').length < 2) return toast('Keep at least one published template.');
            saveTemplate(x, { status: x.status === 'published' ? 'retired' : 'published' });
          } }, x.status === 'published' ? 'Published' : x.status === 'draft' ? 'Draft' : 'Retired')))))))),
      card('Add a template',
        h('p', { class: 'mute' }, 'Takes the current ' + state.presentation + ' figure and its measurements as a new draft. No code change needed.'),
        h('form', { class: 'stack', style: 'margin-top:10px', onsubmit: e => {
          e.preventDefault();
          const name = $('newType').value.trim();
          if (!name) return toast('Give the new body type a name.');
          const prefix = state.presentation === 'male' ? 'HUM_M_' : 'HUM_F_';
          const next = Math.max(0, ...templates.filter(x => x.code.startsWith(prefix)).map(x => parseInt(x.code.slice(6), 10))) + 1;
          saveTemplate({ code: prefix + String(next).padStart(2, '0'), bodyType: name, version: 'v1', status: 'draft', defaults: WP.shapeFor(tpl(), state.meas) }, {});
        } }, h('input', { type: 'text', id: 'newType', maxlength: 30, placeholder: 'Body type, e.g. Tall', 'aria-label': 'Body type name' }), h('button', { type: 'submit', disabled: !admin }, 'Add draft'))),
      card('Pipeline status',
        h('ol', { class: 'flow' }, [['Meshy generation and export', 'Waiting on assets'], ['Blender cleanup, shape keys, LODs', 'Script supplied'], ['Rigging and weight painting', 'Manual'], ['GLB contract check', 'Built here'], ['Supabase schema and storage', 'SQL supplied'], ['Selection and customization', 'Built here'], ['Fit analysis and size advice', 'Prototype'], ['Cloth simulation and collision', 'Not built']]
          .map(([a, b]) => h('li', {}, h('span', {}, a), h('span', { class: 'mute' }, b))))));
  }

  /* ---------- Shell ---------- */
  function keyOf(el) {
    if (!el || el === document.body) return null;
    if (el.id) return '#' + el.id;
    const tile = el.closest('[data-tile]');
    if (tile && el.dataset.size) return '[data-tile="' + tile.dataset.tile + '"] [data-size="' + el.dataset.size + '"]';
    const attr = ['data-item', 'data-wear', 'data-kind', 'data-code', 'data-fit', 'data-step', 'data-v', 'data-look'].find(a => el.hasAttribute(a));
    return attr ? '[' + attr + '="' + el.getAttribute(attr) + '"]' : null;
  }
  function render() {
    const panel = $('panel'), wearing = $('wearing');
    const held = keyOf(document.activeElement), keep = panel.scrollTop, keepSide = wearing.scrollTop;
    meters = {}; refreshers = []; state.guide = null;
    document.querySelectorAll('[data-view]:not(main)').forEach(a => { if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('main').dataset.view = state.view; $('main').dataset.tab = state.step === 1 ? 'body' : 'clothes';
    if (draft && (state.view !== 'studio' || state.step !== 2)) { endTrial(draft); draft = null; }
    $('main').classList.toggle('adding', !!draft);
    const tabbar = $('tabbar');
    panel.replaceChildren(); wearing.replaceChildren(); tabbar.replaceChildren();
    wearing.className = state.view === 'assets' ? 'stack' : '';
    if (state.view === 'studio') { tabbar.append(tabs()); panel.append(...[bodyStep, clothesStep][state.step - 1]().filter(Boolean)); }
    else if (state.view === 'saved') savedPanel(panel);
    else {
      assetsPanel(panel, wearing);
      if (downloads && stage) panel.append(h('button', { type: 'button', id: 'glbBtn', onclick: () => {
        if (previewing) return toast('This is your own file. Go back to the mannequin to download one.');
        stage.exportGLB(buf => saveFile('wearperfect-' + state.code + '-glb.zip', zip('wearperfect-' + state.code + '.glb', buf)), () => toast('The figure could not be exported.'));
      } }, 'Download the 3D figure'));
      if (downloads) panel.append(h('button', { type: 'button', id: 'lookBtn', onclick: () => download('wearperfect-look.json', record()) }, 'Download this look and its sizes'));
    }
    if (state.view !== 'assets') wearingCard(wearing);
    $('quickSave').hidden = state.view !== 'studio' || !(wornList().length + extraList().length);
    legend();
    fitControls();
    answer();
    refresh();
    if (state.view !== 'assets') refreshers.push(() => { wearing.replaceChildren(); wearingCard(wearing); });
    refreshers.push(fitControls, answer, legend, remind);
    remind();
    panel.scrollTop = keep; wearing.scrollTop = keepSide;
    if (held) { const el = document.querySelector(held); if (el) el.focus({ preventScroll: true }); }
    update3d();
  }
  /* Only the colours that can be seen on the figure now: a top hides the waist and hips of the trousers. */
  function legend() {
    const used = new Set(), two = pairing(), over = state.worn.outer, hidden = (slot, z) => slot !== 'outer' && (over ? z.zone !== 'thigh' : slot === 'bottom' && (state.worn.top || state.worn.full) && ['waist', 'hip'].includes(z.zone));
    (two && state.cmpKind === 'bodies' ? two.map(x => x.template.defaults) : [state.meas]).forEach(meas => wornList().forEach(w => {
      const sizes = two && state.cmpKind === 'sizes' && w.id === state.sel ? state.cmpSizes : [w.size];
      sizes.forEach(size => WP.evaluate(WP.garment(w.id), size, meas, state.presentation, state.pref).zones.forEach(z => { if (!hidden(WP.garment(w.id).slot, z)) used.add(z.state); }));
    }));
    const blank = wornList().some(w => { const g = WP.garment(w.id); return Object.keys(g.ease).some(z => (g.guessed || []).includes(z)); });
    $('legend').replaceChildren(...['wont', 'tight', 'stretched', 'snug', 'good', 'loose'].filter(k => used.has(k)).map(k => h('span', {}, h('i', { style: 'background:' + TONE[k] }), WP.STATES[k].label)),
      ...(blank ? [h('span', {}, h('i', { style: 'background:' + UNKNOWN }), 'Not checked')] : []));
  }
  function route() {
    const raw = location.hash.slice(1), old = OLD_HASH[raw];
    if (old) { state.step = old.step; if (old.open) state.open[old.open] = true; }
    const next = VIEWS.includes(raw) ? raw : 'studio';
    if (next !== state.view) {
      state.view = next; state.focus = null; armed = null; $('toast').classList.remove('show', 'asks');
      setBig(false);
      if (next !== 'studio') { state.comparing = false; state.fit = 'dressed'; }
      if (previewing && next !== 'assets') { stage.hideGLB(); previewing = false; }
      window.scrollTo(0, 0);
      render(); $('panel').scrollTop = 0;
      return;
    }
    render();
  }

  /* ---------- Picture buttons ---------- */
  /* On a phone the picture can fill the screen. The phone's own Back button closes it as well. */
  function setBig(on) {
    if (on === big) return;
    if (!on && history.state && history.state.big) { history.back(); return; }   /* comes back here through popstate */
    showBig(on);
    if (on) try { history.pushState({ big: true }, ''); } catch (e) { /* then only the button closes it */ }
  }
  function showBig(on) {
    big = on;
    $('main').classList.toggle('big', on); document.documentElement.classList.toggle('still', on);
    const b = document.querySelector('[data-tool=full]');
    b.setAttribute('aria-pressed', String(on)); b.querySelector('span').textContent = on ? 'Close' : 'Bigger';
    if (stage && !on) stage.reset();
    update3d();
  }
  window.addEventListener('popstate', () => { if (big && !(history.state && history.state.big)) showBig(false); });
  /* On an ordinary web page the browser saves the file itself. A phone or tablet opens its share
     sheet for a picture, which is where "Save Image" is; anything else becomes a normal download. */
  const browserSave = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/json' });
      if (blob.type.startsWith('image/') && matchMedia('(pointer:coarse)').matches && navigator.canShare) {
        const files = [new File([blob], filename, { type: blob.type })];
        if (navigator.canShare({ files })) {
          try { return await navigator.share({ files }); }
          catch (e) { if (e && e.name === 'AbortError') return; /* closed by the person; any other trouble falls through to a download */ }
        }
      }
      const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };
  async function saveFile(filename, data) {
    try { await downloads.save({ filename, data }); } catch (e) { if (!e || e.code !== 'declined') toast('The file was not saved.'); }
  }
  /* A one-file zip without compression, because .glb is not a permitted download type. */
  function zip(name, buffer) {
    const data = new Uint8Array(buffer), nm = new TextEncoder().encode(name);
    let crc = -1;
    for (let i = 0; i < data.length; i++) { crc ^= data[i]; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1)); }
    crc = (crc ^ -1) >>> 0;
    const head = (sig, size, fields) => { const b = new DataView(new ArrayBuffer(size)); b.setUint32(0, sig, true); fields.forEach(([at, v, n]) => n === 4 ? b.setUint32(at, v, true) : b.setUint16(at, v, true)); return new Uint8Array(b.buffer); };
    const local = head(0x04034b50, 30, [[4, 20, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, nm.length, 2]]);
    const central = head(0x02014b50, 46, [[4, 20, 2], [6, 20, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, nm.length, 2], [42, 0, 4]]);
    const end = head(0x06054b50, 22, [[8, 1, 2], [10, 1, 2], [12, 46 + nm.length, 4], [16, 30 + nm.length + data.length, 4]]);
    return new Blob([local, nm, data, central, nm, end]);
  }
  if (stage) {
    document.querySelectorAll('.tools button').forEach(b => b.addEventListener('click', () => {
      const tool = b.dataset.tool;
      if (tool === 'turn') stage.turn(Math.PI / 4);
      if (tool === 'full') setBig(!big);
      if (tool === 'in') stage.zoom(1.2);
      if (tool === 'out') stage.zoom(1 / 1.2);
      if (tool === 'reset') { stage.reset(); state.focus = null; update3d(); }
      if (tool === 'shot') stage.snapshot(blob => blob && saveFile('wearperfect-photo.png', blob));
    }));
  }
  function applyTheme() {
    const dark = state.theme === 'dark', button = $('theme'), text = 'Switch to ' + (dark ? 'light' : 'dark') + ' theme';
    if (dark) document.documentElement.dataset.skin = 'dark'; else delete document.documentElement.dataset.skin;
    button.title = text; button.setAttribute('aria-label', text);
    if (stage) stage.setTheme(!dark);
  }
  $('theme').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('wearperfect.theme', state.theme); } catch (e) { /* the choice then lasts for this visit */ }
    applyTheme(); render();
  });
  $('bestSize').addEventListener('click', () => { resize(); render(); toast('Changed to the best sizes for you.'); });
  /* On a phone the list sits far below, so the picture carries the save button. */
  $('quickSave').addEventListener('click', saveLook);
  /* Photos of clothes are kept apart from the rest and take a moment to read; what nothing uses any more is thrown away. */
  const photosUsed = () => {
    const read = key => { try { const list = JSON.parse(localStorage.getItem(key)); return Array.isArray(list) ? list : []; } catch (e) { return []; } };
    const looks = saved.concat(read(LOCAL)).flatMap(a => { const o = ((a || {}).appearance_configuration || {}).outfit; return (Array.isArray(o) ? o : []).map(w => w && w.own); });
    return new Set(state.own.concat(read(OWN), looks, WP.OWN.map(g => g.own)).map(s => s && s.photo).filter(p => typeof p === 'string'));
  };
  const loadPhotos = () => WP.fetchPhotos(photosUsed(), new Map(state.own.filter(s => s.photo).map(s => [s.photo, s.kind])), (id, got) => {
    state.own.filter(s => s.photo === id).forEach(s => { const cut = WP.cutFrom(s.kind, got.looks, s.person); shelve(Object.assign({}, s, { color: got.colour, short: s.short || cut.short === true, seen: s.seen || cut.length })); });
  }).then(n => { if (n) { photosIn++; if (!draft) render(); } if (!window.claude) WP.tidyPhotos(photosUsed()); });
  async function connect() {
    const use = async n => { try { return window.claude && window.claude.use ? await window.claude.use(n) : null; } catch (e) { return null; } };
    const fallback = setTimeout(() => { if (!storageReady) { saved = localLoad(); storageReady = true; if (state.view === 'saved') render(); } }, 8000);
    const [d, user, dl] = await Promise.all([use('db'), use('user'), use('downloads')]);
    downloads = dl || (window.claude ? null : browserSave);   /* a Claude page without the permission cannot save files */
    if (downloads && stage) document.querySelectorAll('[data-tool=shot]').forEach(b => { b.hidden = false; });
    if (d && user) {
      try { uid = await user.id(); canEdit = !!(await user.canEdit()); } catch (e) { uid = null; }
    }
    db = d;
    clearTimeout(fallback);
    if (remote()) {
      db.collection('data/users/' + uid).onSnapshot(snap => {
        saved = snap.docs.map(x => Object.assign({ id: x.id }, x.data())); storageReady = true; loadPhotos();
        if (state.view === 'saved') render();
      }, () => { storageReady = true; toast('Saved looks could not be loaded.'); });
    } else { saved = localLoad(); storageReady = true; loadPhotos(); }
    if (db) db.collection('library').onSnapshot(snap => {
      const before = JSON.stringify(templates);
      mergeLibrary(snap.docs.map(x => x.data()));
      if (JSON.stringify(templates) !== before) render();
    }, () => {});
    if (state.view === 'saved' || state.view === 'assets') render();
  }
  const KEEP = ['step', 'meas', 'mine', 'guessed', 'look', 'given', 'worn', 'extras', 'compare', 'pref', 'sel', 'fit', 'open', 'unit', 'comparing', 'cmpKind', 'cmpSizes', 'theme'];   /* and `own`, which boot() reads first */
  /* On an ordinary web page the body and clothes are kept on this device, so that opening the page again,
     or a phone that drops the tab, does not lose them. Only known clothes and sizes are taken back. */
  const VISIT = 'wearperfect.visit', KEPT = ['step', 'meas', 'mine', 'guessed', 'look', 'given', 'worn', 'extras', 'pref', 'unit'];
  let reminder = 0;
  function remind() {
    if (window.claude) return;
    clearTimeout(reminder);
    reminder = setTimeout(() => { try { localStorage.setItem(VISIT, JSON.stringify(Object.fromEntries(['code'].concat(KEPT).map(k => [k, state[k]])))); } catch (e) { /* then the next visit starts fresh */ } }, 300);
  }
  function lastVisit() {
    if (window.claude) return null;
    try { ownLoad(JSON.parse(localStorage.getItem(OWN))); } catch (e) { /* damaged: start without them */ }
    try {
      const d = JSON.parse(localStorage.getItem(VISIT)), t = d && WP.TEMPLATES.find(x => x.code === d.code);
      if (!t || !Object.keys(t.defaults).every(k => isFinite(d.meas[k]) && d.meas[k] !== null)) return null;
      const out = { code: d.code, worn: {}, extras: (Array.isArray(d.extras) ? d.extras : []).filter(id => WP.accessory(id)), look: storedLook({ humanoid_template_id: d.code, appearance_configuration: d.look }) };
      known(Object.values(d.worn || {}), t.presentation).filter(w => !needsChart(w.id)).forEach(w => { out.worn[WP.garment(w.id).slot] = { id: w.id, size: w.size }; });
      out.given = Object.fromEntries(Object.entries(d.given || {}).filter(([k, v]) => WP.measure(k) && isFinite(v) && v !== null));
      out.meas = Object.fromEntries(Object.keys(t.defaults).map(k => [k, d.meas[k]]));
      out.step = d.step; out.mine = !!d.mine; out.guessed = !!d.guessed; out.unit = d.unit === 'cm' ? 'cm' : 'in'; out.pref = PREFS.some(p => p[0] === d.pref) ? d.pref : 'regular';
      return out;
    } catch (e) { return null; }
  }
  function boot(data) {
    if (data && data.own) ownLoad(data.own);
    if (data && data.code && WP.template(data.code)) {
      selectTemplate(data.code);
      KEEP.forEach(k => { if (data[k] !== undefined) state[k] = data[k]; });
      Object.keys(state.worn).forEach(slot => { if (!WP.garment(state.worn[slot].id) || needsChart(state.worn[slot].id)) delete state.worn[slot]; });
      if (!FITS.some(f => f[0] === state.fit)) state.fit = 'dressed';
      if (state.step !== 1) state.step = 2;
      /* A figure nobody has resized follows its template, also when the template has changed since. */
      if (!state.mine) state.meas = Object.assign({}, tpl().defaults);
    } else { selectTemplate('HUM_M_02'); outfit(); }
    applyTheme();
    window.addEventListener('hashchange', route);
    state.view = 'studio';
    route();
    if (stage && !(hot && hot.data && hot.data.code)) stage.intro();
    loadFigures();
    connect();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => Object.fromEntries(['code', 'own'].concat(KEEP).map(k => [k, state[k]])));
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || lastVisit() || {});
})();
