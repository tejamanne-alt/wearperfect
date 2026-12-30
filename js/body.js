/* WearPerfect body engine: templates, measurement rules and development mannequin geometry.
   Units are centimetres. y is up, the floor is y = 0, the avatar faces +z. No dependencies. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || {};

  const M = (key, label, group, min, max, step, unit, extra) =>
    Object.assign({ key, label, group, min, max, step: step || 0.5, unit: unit || 'cm' }, extra || {});

  WP.MEASURES = [
    M('height', 'Height', 'primary', 140, 205),
    M('weight', 'Weight', 'primary', 35, 160, 0.5, 'kg', { estimateOnly: true }),
    M('shoulder', 'Shoulder width', 'primary', 30, 58),
    M('chest', 'Chest', 'primary', 70, 150),
    M('bust', 'Bust', 'primary', 70, 150, 0.5, 'cm', { only: 'female' }),
    M('waist', 'Waist', 'primary', 55, 150),
    M('hip', 'Hip', 'primary', 75, 155),
    M('armLength', 'Arm length', 'primary', 45, 75),
    M('legLength', 'Leg length', 'primary', 65, 115),
    M('inseam', 'Inseam', 'primary', 60, 100),
    M('torsoLength', 'Torso length', 'primary', 46, 84),
    M('thigh', 'Thigh', 'primary', 40, 90),
    M('neck', 'Neck', 'advanced', 27, 55),
    M('upperArm', 'Upper arm', 'advanced', 20, 55),
    M('forearm', 'Forearm', 'advanced', 18, 42),
    M('wrist', 'Wrist', 'advanced', 12, 23),
    M('underbust', 'Underbust', 'advanced', 60, 140),
    M('backWidth', 'Back width', 'advanced', 28, 52),
    M('calf', 'Calf', 'advanced', 28, 55),
    M('ankle', 'Ankle', 'advanced', 17, 32),
    M('posture', 'Posture (forward lean)', 'advanced', -3, 14, 0.5, '°'),
    M('shoulderSlope', 'Shoulder slope', 'advanced', 12, 28, 0.5, '°')
  ];
  WP.measure = key => WP.MEASURES.find(m => m.key === key);

  /* Order: height weight shoulder chest bust waist hip thigh neck upperArm forearm wrist underbust backWidth calf ankle */
  const ROWS = [
    ['HUM_M_01', 'male', 'Slim', 176, 60, 42, 90, null, 74, 93, 52, 37.5, 27, 25, 16, 80, 37, 35, 22.5],
    ['HUM_M_02', 'male', 'Average', 175, 74, 45, 98, null, 85, 98, 56, 38.5, 31, 27, 17, 92, 40, 37.5, 23],
    ['HUM_M_03', 'male', 'Athletic', 181, 78, 48, 109, null, 79, 101, 61, 43, 36, 30.5, 17.5, 93, 44, 40, 23.5],
    ['HUM_M_04', 'male', 'Muscular', 178, 93, 50.5, 120, null, 90, 110, 69, 47, 41, 34, 19, 105, 47, 44, 25.5],
    ['HUM_M_05', 'male', 'Broad', 184, 98, 51, 116, null, 103, 112, 66, 45.5, 36, 32, 19, 107, 47, 43, 26],
    ['HUM_M_06', 'male', 'Plus Size', 175, 115, 48, 124, null, 120, 122, 71, 47, 39.5, 32.5, 19, 120, 45.5, 45, 27],
    ['HUM_F_01', 'female', 'Slim', 166, 52, 36.5, 83, 86, 64, 90, 51, 32.5, 24.5, 22, 14.5, 72, 32.5, 32, 20],
    ['HUM_F_02', 'female', 'Average', 163, 62, 38.5, 86, 92, 74, 99, 57, 32.5, 28, 23.5, 15.5, 76, 35, 35.5, 22],
    ['HUM_F_03', 'female', 'Athletic', 170, 64, 40.5, 92, 94, 69, 98, 58, 34.5, 29, 25, 15.5, 77, 37, 36.5, 21.5],
    ['HUM_F_04', 'female', 'Curvy', 165, 72, 38.5, 95, 108, 79, 116, 67, 35, 32, 26, 15.5, 82, 36, 38.5, 22.5],
    ['HUM_F_05', 'female', 'Petite', 152, 49, 35.5, 83, 88, 66, 92, 53, 32, 25, 22.5, 14, 72, 32, 32.5, 20],
    ['HUM_F_06', 'female', 'Plus Size', 164, 95, 41.5, 108, 119, 104, 127, 74, 39, 38, 30, 17, 96, 40.5, 43.5, 25]
  ];
  const KEYS = ['height', 'weight', 'shoulder', 'chest', 'bust', 'waist', 'hip', 'thigh', 'neck', 'upperArm', 'forearm', 'wrist', 'underbust', 'backWidth', 'calf', 'ankle'];
  const half = v => Math.round(v * 2) / 2;

  WP.makeTemplate = function (code, presentation, bodyType, defaults, version) {
    return { code, presentation, bodyType, name: bodyType, version: version || 'v1', status: 'published', defaults };
  };
  WP.TEMPLATES = ROWS.map(r => {
    const d = {};
    KEYS.forEach((k, i) => { if (r[3 + i] !== null) d[k] = r[3 + i]; });
    const h = d.height;
    d.inseam = half(h * 0.455);
    d.torsoLength = half(h * 0.372);
    d.armLength = half(h * 0.34);
    d.legLength = half(h * 0.455 + 9);
    d.posture = 3;
    d.shoulderSlope = 19;
    return WP.makeTemplate(r[0], r[1], r[2], d);
  });
  WP.template = (code, list) => (list || WP.TEMPLATES).find(t => t.code === code);

  /* What a typical person of each kind measures: the starting point for estimates. */
  const TYPICAL = {
    male: Object.assign({}, WP.template('HUM_M_02').defaults),
    female: Object.assign({}, WP.template('HUM_F_02').defaults)
  };
  /* The two "Average" templates are shown with scanned-style models, so their numbers are the models' own. */
  Object.assign(WP.template('HUM_M_02').defaults,
    { chest: 102, waist: 86.5, hip: 107, thigh: 63, neck: 44, upperArm: 32.5, forearm: 29.5, wrist: 17.5, underbust: 90, calf: 40, ankle: 25 });
  Object.assign(WP.template('HUM_F_02').defaults,
    { chest: 94, bust: 100, waist: 77.5, hip: 105, thigh: 61, neck: 35.5, upperArm: 29.5, forearm: 26, wrist: 15.5, underbust: 80.5, calf: 35.5, ankle: 22 });

  WP.appliesTo = (m, presentation) => !m.only || m.only === presentation;

  /* Supported adjustment range of one template for one measurement. */
  WP.range = function (tpl, key) {
    const d = tpl.defaults[key], m = WP.measure(key);
    if (d === undefined) return null;
    const abs = { height: 9, shoulder: 3.5, armLength: 5, legLength: 7, inseam: 6, torsoLength: 5.5, backWidth: 4, posture: 6, shoulderSlope: 5 };
    let lo, hi;
    if (m.estimateOnly) { lo = m.min; hi = m.max; }
    else if (abs[key] !== undefined) { lo = d - abs[key]; hi = d + abs[key]; }
    else { lo = d * 0.91; hi = d * 1.11; }
    return { min: half(Math.max(m.min, lo)), max: half(Math.min(m.max, hi)), def: d };
  };

  WP.outOfRange = function (tpl, meas) {
    return WP.MEASURES.filter(m => !m.estimateOnly && WP.appliesTo(m, tpl.presentation) && meas[m.key] !== undefined)
      .map(m => {
        const r = WP.range(tpl, m.key), v = meas[m.key];
        return r && (v < r.min - 0.01 || v > r.max + 0.01) ? { key: m.key, label: m.label, value: v, min: r.min, max: r.max } : null;
      }).filter(Boolean);
  };

  /* What the mannequin can actually show: values held inside the template's range.
     Fit analysis keeps using the requested values. */
  WP.shapeFor = function (tpl, meas) {
    const s = Object.assign({}, tpl.defaults, meas);
    WP.MEASURES.forEach(m => {
      const r = WP.range(tpl, m.key);
      if (r && !m.estimateOnly) s[m.key] = Math.min(r.max, Math.max(r.min, s[m.key]));
    });
    return s;
  };

  /* Apply one edit while keeping linked lengths consistent. */
  WP.applyChange = function (meas, key, value) {
    const n = Object.assign({}, meas);
    const delta = value - (meas[key] === undefined ? value : meas[key]);
    n[key] = value;
    if (key === 'height' && meas.height) {
      const k = value / meas.height;
      ['inseam', 'torsoLength', 'armLength', 'legLength'].forEach(f => { n[f] = half(meas[f] * k); });
    } else if (key === 'inseam') { n.legLength += delta; n.torsoLength -= delta; }
    else if (key === 'legLength') { n.inseam += delta; n.torsoLength -= delta; }
    else if (key === 'torsoLength') { n.inseam -= delta; n.legLength -= delta; }
    return n;
  };

  /* Anatomical plausibility of the combined values. */
  WP.constraints = function (m, presentation) {
    const out = [];
    const chest = presentation === 'female' ? m.bust : m.chest;
    if (m.waist > chest + 8 && m.waist > m.hip + 4) out.push('Waist is larger than both chest and hip. Check where the tape sat.');
    if (m.hip - m.waist > 46) out.push('Hip to waist difference is over 46 cm, beyond what the morphs can blend cleanly.');
    if (m.thigh > m.hip * 0.66) out.push('Thigh is large for this hip size.');
    if (m.forearm >= m.upperArm) out.push('Forearm is as large as the upper arm.');
    if (m.wrist > m.forearm * 0.75) out.push('Wrist is large for this forearm.');
    if (m.calf > m.thigh * 0.8) out.push('Calf is large for this thigh.');
    if (m.ankle > m.calf * 0.75) out.push('Ankle is large for this calf.');
    if (presentation === 'female' && m.underbust > m.bust - 2) out.push('Underbust is at or above the bust measurement.');
    const headNeck = (m.height - m.inseam - m.torsoLength) / m.height;
    if (headNeck < 0.135 || headNeck > 0.21) out.push('Inseam and torso length do not add up to this height.');
    return out;
  };

  /* Start from average-template proportions and scale by height and BMI. An estimate, nothing more. */
  WP.estimate = function (presentation, height, weight) {
    const base = TYPICAL[presentation === 'female' ? 'female' : 'male'];
    const bmi = w => w.weight / Math.pow(w.height / 100, 2);
    const dBmi = weight ? bmi({ weight, height }) - bmi(base) : 0;
    const k = { chest: 0.020, bust: 0.022, underbust: 0.022, waist: 0.033, hip: 0.021, thigh: 0.023, neck: 0.012, upperArm: 0.027, forearm: 0.018, wrist: 0.008, calf: 0.017, ankle: 0.010 };
    let m = WP.applyChange(base, 'height', height);
    Object.keys(k).forEach(key => {
      if (base[key] !== undefined) m[key] = half(base[key] * (1 + k[key] * dBmi) * Math.pow(height / base.height, 0.3));
    });
    m.shoulder = half(base.shoulder * Math.pow(height / base.height, 0.6) * (1 + 0.004 * dBmi));
    m.backWidth = half(base.backWidth * (m.shoulder / base.shoulder));
    if (weight) m.weight = weight;
    return m;
  };

  WP.recommend = function (presentation, given, templates) {
    const scale = { height: 7, weight: 14, chest: 6, bust: 6, waist: 6, hip: 6, shoulder: 2.5, thigh: 4, inseam: 4 };
    const keys = Object.keys(scale).filter(k => given[k] !== undefined && !isNaN(given[k]));
    return (templates || WP.TEMPLATES)
      .filter(t => t.presentation === presentation && t.status === 'published')
      .map(t => {
        let dist = 0, inRange = 0, counted = 0;
        keys.forEach(k => {
          if (t.defaults[k] === undefined) return;
          const d = (given[k] - t.defaults[k]) / scale[k];
          dist += d * d * (k === 'weight' ? 0.5 : 1);
          if (k !== 'weight') { counted++; const r = WP.range(t, k); if (given[k] >= r.min && given[k] <= r.max) inRange++; }
        });
        return { template: t, distance: Math.sqrt(dist / Math.max(1, keys.length)), inRange, counted };
      })
      .sort((a, b) => (b.inRange - a.inRange) || (a.distance - b.distance));
  };

  /* ---------- Morph and skeleton values for production GLBs ---------- */
  WP.MORPHS = {
    chest: ['chest_expand', 'chest_contract'], bust: ['bust_expand', 'bust_contract'],
    waist: ['waist_expand', 'waist_contract'], hip: ['hip_expand', 'hip_contract'],
    shoulder: ['shoulder_widen', 'shoulder_narrow'], abdomen: ['abdomen_expand', 'abdomen_contract'],
    thigh: ['thigh_expand', 'thigh_contract'], upperArm: ['upper_arm_expand', 'upper_arm_contract'],
    calf: ['calf_expand', 'calf_contract'], neck: ['neck_expand', 'neck_contract']
  };
  WP.MORPH_NAMES = [].concat.apply([], Object.values(WP.MORPHS));
  WP.UNCOVERED = ['forearm', 'wrist', 'underbust', 'backWidth', 'ankle', 'posture', 'shoulderSlope'];

  WP.morphValues = function (tpl, meas) {
    const out = {};
    Object.keys(WP.MORPHS).forEach(key => {
      const src = key === 'abdomen' ? 'waist' : key;
      const names = WP.MORPHS[key];
      const r = WP.range(tpl, src);
      let up = 0, down = 0;
      if (r && meas[src] !== undefined) {
        const v = meas[src];
        if (v > r.def) up = Math.min(1, (v - r.def) / (r.max - r.def || 1));
        else down = Math.min(1, (r.def - v) / (r.def - r.min || 1));
      }
      if (key === 'abdomen') { up *= 0.7; down *= 0.7; }
      out[names[0]] = +up.toFixed(3);
      out[names[1]] = +down.toFixed(3);
    });
    return out;
  };

  WP.skeletonAdjustments = function (tpl, meas) {
    const s = WP.shapeFor(tpl, meas), d = tpl.defaults, r = (a, b) => +(a / b).toFixed(4);
    return {
      spine: r(s.torsoLength, d.torsoLength), upper_arm: r(s.armLength, d.armLength), forearm: r(s.armLength, d.armLength),
      thigh: r(s.inseam, d.inseam), shin: r(s.inseam, d.inseam),
      posture_deg: +(s.posture - d.posture).toFixed(1), shoulder_slope_deg: +(s.shoulderSlope - d.shoulderSlope).toFixed(1)
    };
  };

  /* ---------- Geometry ---------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

  /* One horizontal cross-section: a superellipse with optional radial bumps. */
  function ringPoint(r, th) {
    if (r.rad) {   /* an outline taken from a real figure: radius at even angles round (cx, cz) */
      const n = r.rad.length, u = ((th % TAU) + TAU) % TAU / TAU * n, i = Math.floor(u) % n, f = u - Math.floor(u);
      const R = r.rad[i] * (1 - f) + r.rad[(i + 1) % n] * f;
      return [(r.cx || 0) + R * Math.cos(th), r.y, r.cz + R * Math.sin(th)];
    }
    let x = r.a * spow(Math.cos(th), 2 / r.n), z = r.b * spow(Math.sin(th), 2 / r.n), k = 1;
    (r.bumps || []).forEach(u => {
      let d = Math.abs(th % TAU - u.at); d = Math.min(d, TAU - d);
      k += u.amp * Math.exp(-(d * d) / (u.w * u.w));
    });
    return [x * (1 + (k - 1) * 0.35), r.y, r.cz + z * k];
  }
  function ringPoints(r, seg, from, to) {
    const open = from !== undefined, a = open ? from : 0, b = open ? to : TAU, pts = [];
    const count = open ? seg + 1 : seg;
    for (let i = 0; i < count; i++) pts.push(ringPoint(r, a + (b - a) * i / seg));
    return pts;
  }
  function perimeter(pts) {
    let p = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      p += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    return p;
  }
  const SEG = 56;
  function fitRing(r, circumference) {
    const k = circumference / perimeter(ringPoints(r, SEG));
    return Object.assign({}, r, { a: r.a * k, b: r.b * k }, r.rad ? { rad: r.rad.map(v => v * k) } : null);
  }
  WP.geo = { ringPoints, ringPoint, perimeter, fitRing, SEG };

  /* Smooth in-between rings; key rings are kept exactly. */
  function subdivide(keys, steps) {
    const out = [];
    const cr = (p0, p1, p2, p3, t) => {
      const v = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
      return clamp(v, Math.min(p1, p2) - Math.abs(p2 - p1) * 0.12, Math.max(p1, p2) + Math.abs(p2 - p1) * 0.12);
    };
    for (let i = 0; i < keys.length - 1; i++) {
      const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps, r = {};
        ['y', 'a', 'b', 'n', 'cz'].forEach(f => { r[f] = s === 0 ? k1[f] : cr(k0[f], k1[f], k2[f], k3[f], t); });
        r.y = lerp(k1.y, k2.y, t);
        const n = Math.max((k1.bumps || []).length, (k2.bumps || []).length);
        r.bumps = [];
        for (let j = 0; j < n; j++) {
          const u = (k1.bumps || [])[j], v = (k2.bumps || [])[j], base = u || v;
          r.bumps.push({ at: base.at, w: base.w, amp: lerp(u ? u.amp : 0, v ? v.amp : 0, t) });
        }
        out.push(r);
      }
    }
    out.push(keys[keys.length - 1]);
    return out;
  }

  /* Stitch rings of equal length into a surface. */
  function loft(name, rings, opts) {
    opts = opts || {};
    const pos = [], idx = [], n = rings[0].length;
    rings.forEach(r => r.forEach(p => pos.push(p[0], p[1], p[2])));
    const closed = !opts.open;
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < (closed ? n : n - 1); j++) {
        const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
        if (opts.flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
    }
    const cap = (ri, top) => {
      const r = rings[ri], c = [0, 0, 0];
      r.forEach(p => { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; });
      const ci = pos.length / 3; pos.push(c[0], c[1], c[2]);
      for (let j = 0; j < n; j++) {
        const a = ri * n + j, b = ri * n + (j + 1) % n;
        if (top !== !!opts.flip) idx.push(a, ci, b); else idx.push(a, b, ci);
      }
    };
    if (opts.capStart) cap(0, false);
    if (opts.capEnd) cap(rings.length - 1, true);
    return { name, pos, idx };
  }
  WP.geo.loft = loft;
  WP.geo.subdivide = subdivide;

  function ellipsoid(name, c, rx, ry, rz, seg, rows, warp) {
    const rings = [];
    for (let i = 0; i <= rows; i++) {
      const lat = -Math.PI / 2 + Math.PI * i / rows, ring = [];
      for (let j = 0; j < seg; j++) {
        const th = TAU * j / seg, cl = Math.max(0.02, Math.cos(lat));
        let p = [rx * cl * Math.cos(th), ry * Math.sin(lat), rz * cl * Math.sin(th)];
        if (warp) p = warp(p, lat, th);
        ring.push([c[0] + p[0], c[1] + p[1], c[2] + p[2]]);
      }
      rings.push(ring);
    }
    return loft(name, rings, { capStart: true, capEnd: true });
  }

  /* Tube along a straight axis: stations are [distance, radiusU, radiusV]. */
  function tube(name, origin, dir, u, v, stations, seg, flip) {
    const rings = stations.map(s => {
      const c = [origin[0] + dir[0] * s[0], origin[1] + dir[1] * s[0], origin[2] + dir[2] * s[0]];
      const ring = [];
      for (let j = 0; j < seg; j++) {
        const th = TAU * j / seg, cu = Math.cos(th) * s[1], cv = Math.sin(th) * s[2];
        ring.push([c[0] + u[0] * cu + v[0] * cv, c[1] + u[1] * cu + v[1] * cv, c[2] + u[2] * cu + v[2] * cv]);
      }
      return ring;
    });
    return loft(name, rings, { capStart: true, capEnd: true, flip });
  }

  /* Landmarks and key rings derived from a set of measurements. */
  WP.frame = function (m, presentation) {
    const real = m.figure && WP.figureFrame && WP.figureFrame(m);
    if (real) return real;
    const female = presentation === 'female';
    const H = m.height, I = m.inseam, T = m.torsoLength;
    const fat = clamp((m.waist / H - 0.45) / 0.24, 0, 1);
    const neckR = m.neck / TAU, upR = m.upperArm / TAU;
    const sw = m.shoulder;
    const neckY = I + T;
    const shoulderY = neckY - Math.tan(m.shoulderSlope * Math.PI / 180) * (sw / 2 - neckR);
    const y = { crotch: I, lowHip: I + 0.06 * T, hip: I + 0.15 * T, waist: I + 0.40 * T, underbust: I + 0.54 * T, chest: I + 0.65 * T, highChest: I + 0.76 * T, shoulder: shoulderY, neck: neckY };
    const lean = Math.tan(m.posture * Math.PI / 180);
    const cz = (yy, base) => base + (yy > y.waist ? lean * (yy - y.waist) : 0);
    const R = (yy, ratio, n, C, zc, bumps) => fitRing({ y: yy, a: 10, b: 10 * ratio, n, cz: cz(yy, zc), bumps }, C);
    const butt = amp => [{ at: Math.PI * 1.5 - 0.5, w: 0.45, amp }, { at: Math.PI * 1.5 + 0.5, w: 0.45, amp }, { at: Math.PI / 2, w: 0.7, amp: 0 }];
    const belly = amp => [{ at: Math.PI * 1.5 - 0.5, w: 0.45, amp: 0 }, { at: Math.PI * 1.5 + 0.5, w: 0.45, amp: 0 }, { at: Math.PI / 2, w: 0.75, amp }];
    const bustB = amp => [{ at: Math.PI / 2 - 0.55, w: 0.36, amp }, { at: Math.PI / 2 + 0.55, w: 0.36, amp }, { at: Math.PI / 2, w: 0.7, amp: 0 }];
    const cup = female ? clamp((m.bust - m.underbust) / 100, 0.04, 0.26) : 0;

    const hip = R(y.hip, (female ? 0.72 : 0.74) + 0.07 * fat, 2.3, m.hip, -0.6, butt(female ? 0.09 : 0.06));
    const lowHip = R(y.lowHip, (female ? 0.71 : 0.73) + 0.06 * fat, 2.3, m.hip * 0.965, -0.6, butt(female ? 0.07 : 0.05));
    const waist = R(y.waist, (female ? 0.69 : 0.73) + 0.20 * fat, 2.15, m.waist, 0.2, belly(0.10 * fat));
    const underbust = R(y.underbust, 0.70 + 0.14 * fat, 2.3, m.underbust, 0.4, belly(0.04 * fat));
    const chest = R(y.chest, female ? 0.66 : 0.68 + 0.08 * fat, female ? 2.3 : 2.55, female ? m.bust : m.chest, 0.6, female ? bustB(cup * 0.95) : belly(0));
    /* Back width sets how wide the upper torso is; depth follows from the circumference. */
    const widthShare = clamp(m.backWidth / (m.chest * 0.40), 0.88, 1.14);
    const highChest = R(y.highChest, clamp((female ? 0.66 : 0.68) / (widthShare * widthShare), 0.5, 0.9), 2.5, m.chest * (female ? 1 : 0.99), 0.2);
    const crotch = { y: I - 1.5, a: hip.a * 0.46, b: hip.b * 0.62, n: 2, cz: -0.6, bumps: butt(0) };
    const shoulder = { y: shoulderY, a: sw / 2 - upR * 0.35, b: highChest.b * 0.80, n: 2.4, cz: cz(shoulderY, -0.8), bumps: [] };
    const trap = { y: lerp(shoulderY, neckY, 0.70), a: lerp(neckR * 1.15, sw / 2, 0.50), b: highChest.b * 0.60, n: 2.2, cz: cz(neckY, -1.2), bumps: [] };
    const top = { y: neckY, a: neckR * 1.18, b: neckR * 1.12, n: 2, cz: cz(neckY, -0.8), bumps: [] };

    const torso = [crotch, lowHip, hip, waist, underbust, chest, highChest, shoulder, trap, top];
    const smooth = subdivide(torso, 6);
    const at = yy => {
      if (yy <= smooth[0].y) return smooth[0];
      for (let i = 1; i < smooth.length; i++) {
        if (yy <= smooth[i].y) {
          const p = smooth[i - 1], q = smooth[i], t = (yy - p.y) / (q.y - p.y || 1), r = {};
          ['a', 'b', 'n', 'cz'].forEach(f => { r[f] = lerp(p[f], q[f], t); });
          r.y = yy;
          r.bumps = (q.bumps || []).map((u, j) => ({ at: u.at, w: u.w, amp: lerp(p.bumps[j] ? p.bumps[j].amp : 0, u.amp, t) }));
          return r;
        }
      }
      return smooth[smooth.length - 1];
    };

    /* Legs */
    const thighR = m.thigh / TAU;
    const xThigh = Math.max(thighR * 1.01, hip.a * 0.47), xAnkle = Math.max(sw * 0.27, thighR * 0.8);
    const leg = [
      { y: 3, C: m.ankle * 1.02, x: xAnkle }, { y: Math.max(7.5, I * 0.095), C: m.ankle, x: xAnkle, key: 'ankle' },
      { y: I * 0.23, C: m.calf * 0.76, x: lerp(xAnkle, xThigh, 0.16) }, { y: I * 0.43, C: m.calf, x: lerp(xAnkle, xThigh, 0.34), key: 'calf' },
      { y: I * 0.57, C: (m.calf * 0.92 + m.thigh * 0.62) / 2, x: lerp(xAnkle, xThigh, 0.52) }, { y: I * 0.63, C: (m.calf + m.thigh * 0.66) / 2, x: lerp(xAnkle, xThigh, 0.58) },
      { y: I * 0.82, C: m.thigh * 0.85, x: lerp(xAnkle, xThigh, 0.82) }, { y: I - 3, C: m.thigh, x: xThigh, key: 'thigh' },
      { y: I + 0.11 * T, C: m.thigh * 0.93, x: hip.a * 0.45 }
    ];
    const legRing = s => ({ y: s.y, a: s.C / TAU, b: s.C / TAU, n: 2, cz: -0.4, x: s.x });
    const legKeys = leg.map(legRing);
    const legAt = yy => {
      let i = 1; while (i < legKeys.length - 1 && legKeys[i].y < yy) i++;
      const p = legKeys[i - 1], q = legKeys[i], t = clamp((yy - p.y) / (q.y - p.y || 1), 0, 1);
      const C = lerp(leg[i - 1].C, leg[i].C, t);
      return { y: yy, C, r: C / TAU, x: lerp(p.x, q.x, t), cz: -0.4 };
    };

    /* Arms: open the A-pose until the arm clears the torso. */
    const L = m.armLength;
    const joint = [sw / 2 - upR * 0.55, shoulderY - upR * 0.75, cz(shoulderY, -0.8)];
    let ang = 0.34;
    [0.45, 0.68, 0.95].forEach(f => {
      const s = f * L, yy = joint[1] - s * Math.cos(ang);
      const need = at(Math.max(y.crotch, yy)).a + upR * (f < 0.5 ? 1 : 0.65) + 1.6;
      ang = Math.max(ang, Math.asin(clamp((need - joint[0]) / s, 0, 0.72)));
    });
    const armC = [[0, m.upperArm * 1.02], [0.12, m.upperArm * 1.07], [0.28, m.upperArm], [0.46, (m.upperArm * 0.80 + m.forearm * 0.12)], [0.60, m.forearm], [0.84, lerp(m.forearm, m.wrist, 0.68)], [1, m.wrist]];
    const armAt = f => {
      let i = 1; while (i < armC.length - 1 && armC[i][0] < f) i++;
      return lerp(armC[i - 1][1], armC[i][1], clamp((f - armC[i - 1][0]) / (armC[i][0] - armC[i - 1][0]), 0, 1));
    };
    const axis = side => ({
      origin: [side * joint[0], joint[1], joint[2]],
      dir: [side * Math.sin(ang), -Math.cos(ang), 0],
      u: [side * Math.cos(ang), Math.sin(ang), 0], v: [0, 0, 1]
    });

    return { m, female, fat, y, H, I, T, L, neckR, upR, sw, torso, smooth, at, leg, legKeys, legAt, armC, armAt, axis, angle: ang, cz, lean };
  };

  /* Circumference read back from the generated mesh rings. */
  /* A textured figure is read where its own tape would sit. The chest above a bust is left out
     there, because at that height the arms are still joined to the body. */
  WP.measureMesh = function (shape, presentation) {
    const f = WP.frame(shape, presentation), P = r => perimeter(ringPoints(r, SEG));
    const out = { hip: P(f.torso[2]), waist: P(f.torso[3]), underbust: P(f.torso[4]), thigh: 0, calf: 0, ankle: 0, upperArm: 0, forearm: 0, wrist: 0, neck: 0 };
    if (presentation === 'female') { out.bust = P(f.torso[5]); out.chest = P(f.torso[6]); } else out.chest = P(f.torso[5]);
    f.leg.forEach((s, i) => { if (s.key) out[s.key] = P(f.legKeys[i]); });
    const circle = C => perimeter(ringPoints({ y: 0, a: C / TAU, b: C / TAU, n: 2, cz: 0 }, 96));
    out.upperArm = circle(f.armAt(0.28)); out.forearm = circle(f.armAt(0.60)); out.wrist = circle(f.armAt(1)); out.neck = circle(shape.neck);
    if (f.figure) {
      out.upperArm = circle(f.armAt(0.3));   /* just clear of the armpit */
      out.neck = f.neckC;
      out.hip = P(f.neckRing(f.hipThick));
      if (presentation === 'female') delete out.chest;
    }
    return out;
  };

  WP.SKIN = ['#f6d7c3', '#eac0a1', '#d9a47f', '#c68a63', '#ad724c', '#8d5838', '#6b3f28', '#4a2b1c'];
  WP.HAIR_COLORS = { Black: '#17130f', 'Dark brown': '#38261a', Brown: '#62432b', Auburn: '#7a3420', Blonde: '#c6a15b', Grey: '#9a9894' };
  WP.HAIRSTYLES = ['None', 'Buzz', 'Short', 'Curly', 'Long', 'Bun', 'Ponytail'];
  WP.FACIAL = ['None', 'Stubble', 'Moustache', 'Beard'];
  WP.FACES = { Oval: { w: 1, h: 1, jaw: 0.34 }, Round: { w: 1.08, h: 0.97, jaw: 0.20 }, Square: { w: 1.03, h: 1, jaw: 0.10 }, Long: { w: 0.93, h: 1.04, jaw: 0.32 } };
  /* ownSkin: a textured figure keeps its own skin tone until a colour is picked. */
  WP.defaultAppearance = p => ({ skin: WP.SKIN[3], ownSkin: true, hair: p === 'female' ? 'Bun' : 'Short', hairColor: 'Black', facialHair: 'None', face: 'Oval' });

  /* Where the head sits and how big it is; hair, face and accessories all build on this. */
  WP.headOf = function (f, look) {
    if (f.head) return f.head;
    const H = f.H, headH = H * 0.141, face = WP.FACES[look.face] || WP.FACES.Oval;
    const hc = [0, H - headH / 2 * face.h, f.cz(H - headH, -0.8) + 0.6];
    const rx = headH * 0.335 * face.w, ry = headH / 2 * face.h, rz = headH * 0.405;
    return { headH, face, hc, rx, ry, rz, front: hc[2] + rz };
  };
  WP.geo.tube = tube; WP.geo.ellipsoid = ellipsoid;

  /* The development mannequin. Returns parts with per-vertex colour roles. */
  WP.buildBody = function (shape, presentation, look) {
    look = look || WP.defaultAppearance(presentation);
    const f = WP.frame(shape, presentation), parts = [], H = f.H, I = f.I, T = f.T;
    if (f.figure) return { parts: [WP.figurePart(shape, look)], frame: f };
    const skin = look.skin, base = '#59636e', hairC = WP.HAIR_COLORS[look.hairColor] || '#17130f';
    const add = (part, color, paint) => {
      part.colors = [];
      for (let i = 0; i < part.pos.length; i += 3) part.colors.push(paint ? paint(part.pos[i], part.pos[i + 1], part.pos[i + 2]) : color);
      parts.push(part); return part;
    };
    /* Fitted base clothing: shorts for everyone, a sports top for female templates. */
    const wear = (x, yy) => (yy < I + 0.33 * T && yy > I * 0.84) || (f.female && yy > f.y.underbust - 2 && yy < f.y.highChest) ? base : skin;

    const sharpen = (rings, edges, make) => rings.concat([].concat(...edges.map(e => [make(e - 0.05), make(e + 0.05)]))
      .filter(r => r.y > rings[0].y && r.y < rings[rings.length - 1].y)).sort((p, q) => p.y - q.y);
    const torsoEdges = [I + 0.33 * T].concat(f.female ? [f.y.underbust - 2, f.y.highChest] : []);
    add(loft('torso', sharpen(f.smooth, torsoEdges, f.at).map(r => ringPoints(r, SEG)), { capStart: true, capEnd: true }), null, wear);

    [-1, 1].forEach(side => {
      const sfx = side < 0 ? '_r' : '_l';
      const keys = sharpen(subdivide(f.legKeys, 4), [I * 0.84], y => { const l = f.legAt(y); return { y, a: l.r, b: l.r, n: 2, cz: l.cz }; });
      const rings = keys.map((r, i) => {
        const x = f.legAt(r.y).x * side;
        return ringPoints(r, 32).map(p => [p[0] + x, p[1], p[2]]);
      });
      add(loft('leg' + sfx, rings, { capStart: true, capEnd: true }), null, wear);

      /* Foot */
      const ax = f.legKeys[0].x * side, len = H * 0.147;
      add(tube('foot' + sfx, [ax, 0, -len * 0.30], [0, 0, 1], [1, 0, 0], [0, 1, 0], [
        [0, 2.4, 2.2], [len * 0.12, 3.7, 3.8], [len * 0.38, 3.9, 3.9], [len * 0.62, 4.6, 2.9], [len * 0.86, 4.7, 2.0], [len, 2.6, 1.1]
      ], 20, true), skin);
      const foot = parts[parts.length - 1];
      for (let i = 1; i < foot.pos.length; i += 3) {
        const along = (foot.pos[i + 1] + len * 0.30) / len;
        foot.pos[i] += along < 0.5 ? 3.9 : lerp(3.9, 1.6, (along - 0.5) * 2);
      }

      /* Arm */
      const ax3 = f.axis(side), L = f.L;
      const st = [[-f.upR * 0.75, f.upR * 0.45, f.upR * 0.45]];
      const fr = [0, 0.05, 0.12, 0.2, 0.28, 0.37, 0.46, 0.52, 0.60, 0.72, 0.84, 0.93, 1];
      fr.forEach(t => { const r = f.armAt(t) / TAU; st.push([t * L, r, r]); });
      add(tube('arm' + sfx, ax3.origin, ax3.dir, ax3.u, ax3.v, st, 24, side > 0), skin);

      /* Hand: palm faces the thigh, fingers kept apart. */
      const wr = f.m.wrist / TAU, hs = H / 175;
      const w0 = [ax3.origin[0] + ax3.dir[0] * L, ax3.origin[1] + ax3.dir[1] * L, ax3.origin[2]];
      add(tube('palm' + sfx, w0, ax3.dir, ax3.u, ax3.v, [[-1, wr, wr], [2.5 * hs, 1.9 * hs, 3.6 * hs], [7 * hs, 1.5 * hs, 4.1 * hs], [9.3 * hs, 0.9 * hs, 3.6 * hs]], 16, side > 0), skin);
      [-2.85, -0.95, 0.95, 2.85].forEach((off, i) => {
        const o = [w0[0] + ax3.dir[0] * 8.6 * hs, w0[1] + ax3.dir[1] * 8.6 * hs, w0[2] + off * hs];
        const length = [6.2, 7.4, 7.9, 6.6][i] * hs;
        add(tube('finger' + i + sfx, o, ax3.dir, ax3.u, ax3.v, [[0, 0.95 * hs, 0.8 * hs], [length * 0.6, 0.82 * hs, 0.7 * hs], [length, 0.5 * hs, 0.45 * hs]], 10, side > 0), skin);
      });
      const td = [ax3.dir[0] * 0.82, ax3.dir[1] * 0.82, 0.57];
      add(tube('thumb' + sfx, [w0[0] + ax3.dir[0] * 2.5 * hs, w0[1] + ax3.dir[1] * 2.5 * hs, w0[2] + 3 * hs], td, ax3.u, [0, 0, 1], [[0, 1.3 * hs, 1.2 * hs], [3.6 * hs, 1.05 * hs, 1 * hs], [6.6 * hs, 0.6 * hs, 0.55 * hs]], 10, side > 0), skin);
    });

    /* Neck and head */
    const { headH, face, hc, rx, ry, rz, front } = WP.headOf(f, look);
    const nr = f.neckR;
    add(tube('neck', [0, f.y.neck - 2, f.cz(f.y.neck, -0.8)], [0, 1, 0], [1, 0, 0], [0, 0, 1],
      [[0, nr * 1.12, nr * 1.1], [(H - headH - f.y.neck) * 0.55 + 2, nr, nr], [H - headH * 0.62 - f.y.neck + 2, nr, nr]], 28, false), skin);
    const jawWarp = (p, lat) => {
      const t = Math.max(0, -Math.sin(lat));
      p[0] *= 1 - face.jaw * t * t; if (p[2] < 0) p[2] *= 1 - 0.45 * t * t;
      return p;
    };
    const stubble = look.facialHair === 'Stubble' || look.facialHair === 'Beard';
    add(ellipsoid('head', hc, rx, ry, rz, 36, 26, jawWarp), null, (x, yy, z) =>
      stubble && yy < hc[1] - ry * 0.36 && z > hc[2] - rz * 0.1 ? mix(skin, hairC, look.facialHair === 'Beard' ? 0.85 : 0.3) : skin);
    [-1, 1].forEach(s => {
      add(ellipsoid('eye', [s * rx * 0.36, hc[1] + ry * 0.07, front - rz * 0.075], 1.15, 0.55, 0.55, 10, 6), '#241a14');
      add(ellipsoid('brow', [s * rx * 0.37, hc[1] + ry * 0.21, front - rz * 0.075], 1.9, 0.33, 0.45, 10, 6), hairC);
      add(ellipsoid('ear', [s * rx * 0.985, hc[1], hc[2] - 0.6], 0.8, 2.8, 1.7, 12, 8), skin);
    });
    add(ellipsoid('nose', [0, hc[1] - ry * 0.12, front - 0.25], 1.15, 2.1, 1.25, 12, 8), skin);
    add(ellipsoid('mouth', [0, hc[1] - ry * 0.43, front - rz * 0.12], 2.3, 0.45, 0.7, 14, 6), mix(skin, '#8e3b3b', 0.55));
    if (look.facialHair === 'Moustache' || look.facialHair === 'Beard') {
      add(ellipsoid('moustache', [0, hc[1] - ry * 0.34, front - rz * 0.085], 3.1, 0.75, 1, 14, 6), hairC);
    }

    if (look.hair !== 'None') {
      const style = look.hair, puff = { Buzz: 1.015, Short: 1.075, Curly: 1.2, Long: 1.08, Bun: 1.05, Ponytail: 1.05 }[style];
      const segs = 44, rows = 14, rings = [];
      for (let i = 0; i <= rows; i++) {
        const ring = [];
        for (let j = 0; j < segs; j++) {
          const th = TAU * j / segs, s = Math.sin(th);
          const low = s > 0 ? lerp(0.05, 0.62, Math.pow(s, 1.6)) : lerp(0.05, -0.55, Math.pow(-s, 0.7));
          const lat = lerp(low, Math.PI / 2, i / rows), cl = Math.max(0.015, Math.cos(lat));
          const curl = style === 'Curly' ? 1 + 0.055 * Math.sin(th * 11) * Math.sin(lat * 13) : 1;
          const p = jawWarp([rx * puff * curl * cl * Math.cos(th), ry * puff * curl * Math.sin(lat), rz * puff * curl * cl * s], lat);
          ring.push([hc[0] + p[0], hc[1] + p[1] + (style === 'Short' && i > rows / 2 ? 0.7 : 0), hc[2] + p[2]]);
        }
        rings.push(ring);
      }
      add(loft('hair', rings, { capEnd: true }), hairC);
      if (style === 'Long') {
        const curtain = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, yy = lerp(hc[1] + ry * 0.1, f.y.shoulder - 6, t), ring = [];
          for (let j = 0; j <= 24; j++) {
            const th = Math.PI * 0.93 + Math.PI * 1.14 * j / 24;
            const w = rx * lerp(1.09, 1.45, t), d = lerp(rz * 1.09, rz * 1.25, t);
            ring.push([w * Math.cos(th), yy, hc[2] - t * 3 + d * Math.sin(th)]);
          }
          curtain.push(ring);
        }
        add(loft('hair_back', curtain, { open: true, flip: true }), hairC);
      }
      if (style === 'Bun') add(ellipsoid('bun', [0, hc[1] + ry * 0.55, hc[2] - rz * 0.95], 4.3, 4.1, 4, 18, 12), hairC);
      if (style === 'Ponytail') add(tube('ponytail', [0, hc[1] + ry * 0.35, hc[2] - rz * 0.92], [0, -0.93, -0.37], [1, 0, 0], [0, -0.37, 0.93], [[0, 2, 2], [6, 3.4, 3], [18, 2.2, 2], [25, 0.5, 0.5]], 16, true), hairC);
    }
    return { parts, frame: f };
  };

  function mix(a, b, t) {
    const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('');
  }
  WP.mix = mix;
  WP.util = { clamp, lerp, TAU, half };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
