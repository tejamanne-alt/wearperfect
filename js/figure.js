/* The figures: one textured model per sex, made from the Meshy exports (tools/make_web_figures.py).
   It is reshaped to any set of measurements, then sliced, so that clothes, shoes, accessories and the
   measuring tape wrap the real body. It offers the same "frame" the drawn mannequin does. Units: cm. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});
  const { clamp, lerp, TAU } = WP.util;
  const { loft, ringPoint, ringPoints, perimeter, SEG } = WP.geo;

  WP.FIGURES = { male: 'male', female: 'female' };
  /* The template whose numbers are the model's own. */
  const BASE = { male: 'HUM_M_02', female: 'HUM_F_02' };
  /* Where the face is on each model. */
  const HEAD = {
    male: { eyeY: 162.2, eyeX: 3.75, eyeZ: 9.8, chin: 150.3, rx: 8.6, front: 11.3, back: -10.4, earX: 9.5, earZ: -0.3 },
    female: { eyeY: 150.4, eyeX: 3.55, eyeZ: 9.9, chin: 139, rx: 8.8, front: 11.6, back: -9.9, earX: 9.2, earZ: 0 }
  };
  const data = {}, made = new Map();
  const TYPES = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array };

  WP.addFigure = function (code, buffer) {
    const length = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
    const read = key => { const b = head.blocks[key]; return new TYPES[b.type](buffer, 4 + length + b.at, b.n); };
    const position = Float32Array.from(read('position'), v => v / 100);
    const uv = Float32Array.from(read('uv'), v => v / 65535);
    const index = read('index'), weld = read('weld'), part = read('part');
    /* Triangles by body part: trunk and legs, left arm, right arm. A triangle joining two belongs to the arm. */
    const tris = [[], [], []];
    for (let t = 0; t < index.length; t += 3) {
      const p = part[index[t]] || part[index[t + 1]] || part[index[t + 2]];
      tris[p].push(t);
    }
    /* `weld` numbers the distinct points; `rep` names one vertex to stand for each. */
    const first = new Int32Array(part.length).fill(-1), rep = new Int32Array(part.length);
    for (let i = 0; i < part.length; i++) { if (first[weld[i]] < 0) first[weld[i]] = i; rep[i] = first[weld[i]]; }
    data[code] = {
      code, presentation: WP.FIGURES[code], position, uv, index, weld, rep, part, tris, lm: head.landmarks,
      skinTone: head.skinTone, roughness: head.roughness, near: neighbours(part.length, index, rep)
    };
    made.clear();
  };
  WP.figure = code => data[code] || null;
  /* A shape that should be drawn with a figure carries its code. */
  WP.onFigure = (tpl, shape) => tpl && data[tpl.presentation] ? Object.assign({}, shape, { figure: tpl.presentation }) : shape;

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k) => [a[0] + b[0] * (k === undefined ? 1 : k), a[1] + b[1] * (k === undefined ? 1 : k), a[2] + b[2] * (k === undefined ? 1 : k)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const size = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  /* ---------- Shaping ----------
     One textured model per sex makes every body. Lengths stretch in their own bands, each girth scales
     its own cross-section, and the difference is smoothed over the surface so that no seam shows.
     A figure at its base template's numbers is the model, untouched. */
  const ease01 = (a, b, v) => { const t = clamp((v - a) / (b - a || 1), 0, 1); return t * t * (3 - 2 * t); };
  /* Neighbouring girths blunt one another when the surface is smoothed. These gains, worked out from the
     two models, push each scale factor far enough that the girth read back is the one asked for. */
  const CALIBRATION = {
    male: { bend: { chest: 0.6 }, keys: ['chest', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle'], gain: [
      [1.53, -0.21, 0, -0.06, 0.01, 0, 0],
      [-0.61, 2.33, -0.77, 0.04, 0, 0, 0],
      [0.08, -0.67, 1.72, -0.13, 0.01, 0, 0],
      [0, 0.05, -0.15, 1.31, -0.18, 0, 0],
      [0, -0.03, 0.09, -0.92, 1.85, 0, 0],
      [0, 0, -0.01, 0.09, -0.17, 1.38, -0.14],
      [0, 0, 0, -0.01, 0.02, -0.14, 1.23]] },
    female: { bend: { bust: 0.45 }, keys: ['bust', 'underbust', 'waist', 'hip', 'thigh', 'calf', 'ankle'], gain: [
      [1.6, -0.15, 0.02, -0.04, 0.01, 0, 0],
      [-0.26, 1.84, -0.63, 0.02, 0, 0, 0],
      [0.02, -0.76, 1.83, -0.13, 0.01, 0, 0],
      [0, 0.05, -0.13, 1.36, -0.25, 0, 0],
      [0, -0.03, 0.08, -1, 2.03, -0.06, 0],
      [0, 0, -0.01, 0.11, -0.22, 1.47, -0.18],
      [0, 0, 0, -0.02, 0.04, -0.25, 1.33]] }
  };
  function calibrated(presentation, ratio) {
    const c = CALIBRATION[presentation], out = Object.assign({}, ratio), extra = c.keys.map(k => ratio[k] - 1);
    c.keys.forEach((k, i) => { out[k] = clamp(1 + c.gain[i].reduce((sum, g, j) => sum + g * extra[j], 0) - (c.bend[k] || 0) * extra[i] * extra[i], 0.6, 1.9); });
    return out;
  }
  /* The value at y from stops [y, value, ...] in rising order. */
  function along_(stops, y, k) {
    if (y <= stops[0][0]) return stops[0][k];
    for (let i = 1; i < stops.length; i++) if (y <= stops[i][0]) {
      return lerp(stops[i - 1][k], stops[i][k], (y - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0] || 1));
    }
    return stops[stops.length - 1][k];
  }
  /* Who touches whom on the welded surface. */
  function neighbours(n, index, rep) {
    const count = new Uint32Array(n + 1);
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { count[rep[index[t + e]]]++; count[rep[index[t + (e + 1) % 3]]]++; }
    const start = new Uint32Array(n + 1);
    for (let i = 0; i < n; i++) start[i + 1] = start[i] + count[i];
    const list = new Uint32Array(start[n]), at = start.slice(0, n);
    for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = rep[index[t + e]], b = rep[index[t + (e + 1) % 3]];
      list[at[a]++] = b; list[at[b]++] = a;
    }
    return { start, list };
  }
  const SPREAD = 0.75, PASSES = 9;
  function smoothField(d, field, passes) {
    const { start, list } = d.near, n = d.rep.length;
    let a = field, b = new Float32Array(field.length);
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (d.rep[i] !== i || start[i] === start[i + 1]) { b[k] = a[k]; b[k + 1] = a[k + 1]; b[k + 2] = a[k + 2]; continue; }
        let x = 0, y = 0, z = 0;
        for (let j = start[i]; j < start[i + 1]; j++) { const v = list[j] * 3; x += a[v]; y += a[v + 1]; z += a[v + 2]; }
        const m = start[i + 1] - start[i];
        const w = SPREAD / m, own = 1 - SPREAD;
        b[k] = a[k] * own + x * w; b[k + 1] = a[k + 1] * own + y * w; b[k + 2] = a[k + 2] * own + z * w;
      }
      const swap = a; a = b; b = swap;
    }
    return a;
  }

  /* Height, legs, trunk and arm length: the same stretch the model would get from its bones. */
  function stretched(d, shape, def) {
    const lm = d.lm, p = Float32Array.from(d.position);
    const kLeg = shape.inseam / def.inseam, kTrunk = shape.torsoLength / def.torsoLength, kArm = shape.armLength / def.armLength;
    const crotch = lm.crotch * kLeg, neck = crotch + (lm.neckBase - lm.crotch) * kTrunk, H = lm.H * shape.height / def.height;
    const mapY = y => y < lm.crotch ? y * kLeg : y < lm.neckBase ? crotch + (y - lm.crotch) * kTrunk : neck + (y - lm.neckBase) * (H - neck) / (lm.H - lm.neckBase);
    const path = lm.arm, lift = mapY(path[0][1]) - path[0][1];
    const along = unit(sub(path[2], path[0])), reach = size(sub(path[2], path[0]));
    const armMove = (x, side, y0) => {
      const s = [path[0][0] * side, path[0][1], path[0][2]], a = [along[0] * side, along[1], along[2]];
      const t = dot(sub(x, s), a) / reach, blend = clamp(t / 0.35, 0, 1);
      const out = add(x, a, Math.max(0, t) * reach * (kArm - 1));
      out[1] += lerp(mapY(y0) - y0, lift, blend);
      return out;
    };
    for (let i = 0; i < d.part.length; i++) {
      const at = i * 3;
      if (!d.part[i]) { p[at + 1] = mapY(p[at + 1]); continue; }
      const m = armMove([p[at], p[at + 1], p[at + 2]], d.part[i] === 1 ? 1 : -1, p[at + 1]);
      p[at] = m[0]; p[at + 1] = m[1]; p[at + 2] = m[2];
    }
    return { p, mapY, crotch, neck, H, arm: path.map(q => armMove(q, 1, q[1])) };
  }

  /* Where the trunk and legs of the untouched model are at the heights that steer the reshaping.
     Lengthening moves those heights up or down but leaves the cross-sections as they are. */
  function slices(d) {
    if (d.slices) return d.slices;
    const lm = d.lm, p = d.position, trunk = banded(d, p, d.tris[0]), T = lm.neckBase - lm.crotch;
    const level = (y, side) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      crossing(d, p, trunk[Math.floor(y / BAND)] || [], [0, y, 0], [0, 1, 0], []).forEach(q => {
        if (side && q[0] * side <= 0) return;
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]);
      });
      return { y, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
    };
    return (d.slices = {
      crotch: level(lm.crotch + 0.5), hip: level(lm.hip), waist: level(lm.waist), underbust: level(lm.crotch + 0.54 * T), chest: level(lm.chest),
      highChest: level(Math.max(lm.chest + 1, lm.crotch + 0.76 * T)), shoulder: level(lerp(lm.armpit, lm.neckBase, 0.55)), neckBase: level(lm.neckBase),
      legs: [1, -1].map(side => [lm.H * 0.02, lm.H * 0.064, lm.crotch * 0.43, lm.crotch * 0.6, lm.crotch - 5].map(y => level(y, side)))
    });
  }

  function shaped(d, shape) {
    const def = WP.template(BASE[d.presentation]).defaults, lm = d.lm, female = d.presentation === 'female';
    const s = stretched(d, shape, def), p = s.p, mapY = s.mapY, I = s.crotch, N = s.neck, T = N - I, H = s.H;
    const [S, E, W] = s.arm;
    const r = k => shape[k] && def[k] ? shape[k] / def[k] : 1;
    const tan = v => Math.tan((v || 0) * Math.PI / 180);
    const lean = tan(shape.posture) - tan(def.posture), slope = tan(shape.shoulderSlope) - tan(def.shoulderSlope);
    const rChest = r('chest'), rBust = female ? r('bust') : rChest, rUnder = r('underbust'), rWaist = r('waist'), rHip = r('hip');
    const rThigh = r('thigh'), rCalf = r('calf'), rAnkle = r('ankle'), rNeck = r('neck'), rShoulder = r('shoulder');
    const rUpper = r('upperArm'), rFore = r('forearm'), rWrist = r('wrist');
    /* the head keeps its face; it only follows the neck a little */
    const hk = clamp(1 + (rNeck - 1) * 0.3, 0.95, 1.05);
    const h0 = HEAD[d.presentation], headZ = (h0.front + h0.back) / 2;
    const back = clamp((shape.backWidth / def.backWidth) / rChest, 0.9, 1.12);
    /* factors for the surface itself; the plain ratios above still say how much room the limbs need */
    const k_ = calibrated(d.presentation, { chest: rChest, bust: rBust, underbust: rUnder, waist: rWaist, hip: rHip, thigh: rThigh, calf: rCalf, ankle: rAnkle });
    const fChest = k_.chest, fBust = female ? k_.bust : k_.chest;

    const at_ = slices(d);

    /* The trunk: [height, width factor, depth factor, where the growth is anchored].
       Anchoring towards the back sends growth forward (bust, belly), and the other way for the seat. */
    const armpit = mapY(lm.armpit), shoulderLine = lerp(armpit, N, 0.55), neckY = mapY(lm.neck);
    const stop = (y, l, sx, sz, lead) => [y, sx, sz, l.cz + lead * l.hd];
    const stops = [
      stop(I + 0.5, at_.crotch, k_.hip, k_.hip, 0.2), stop(mapY(lm.hip), at_.hip, k_.hip, k_.hip, 0.25), stop(mapY(lm.waist), at_.waist, k_.waist, k_.waist, -0.45),
      stop(I + 0.54 * T, at_.underbust, k_.underbust, k_.underbust, -0.4), stop(mapY(lm.chest), at_.chest, fBust, fBust, female ? -0.6 : -0.25),
      stop(Math.max(mapY(lm.chest) + 1, I + 0.76 * T), at_.highChest, fChest, fChest, -0.3), stop(shoulderLine, at_.shoulder, rShoulder, fChest, 0),
      stop(N, at_.neckBase, rNeck, (rNeck + rChest) / 2, 0), [neckY, rNeck, rNeck, headZ], [neckY + 5, hk, hk, headZ], [H, hk, hk, headZ]
    ].sort((a, b) => a[0] - b[0]);

    /* Each leg about its own line; a wider body also stands a little wider. */
    const legK = [1 + (k_.ankle - 1) * 0.5, k_.ankle, k_.calf, Math.sqrt(k_.calf * k_.thigh), k_.thigh];
    const legStops = at_.legs.map(leg => leg.map((l, i) => [mapY(l.y), legK[i], l.cx, l.cz, l.hw]));
    const thighRad = at_.legs[0][4].hw, hipHalf = at_.hip.hw;
    const apart0 = Math.max(thighRad * (rThigh - 1), hipHalf * (rHip - 1) * 0.6);
    const apart = apart0 > 0 ? apart0 : apart0 * 0.4;

    /* The arms: thicker or thinner about their own line, then moved to stay clear of the trunk. */
    const armpitHalf = lm.armpitX, waistY = mapY(lm.waist);
    const atShoulder = S[0] * (rShoulder - 1), atChest = armpitHalf * (rBust - 1) * 0.85;
    const upperGrow = shape.upperArm / TAU - def.upperArm / TAU;
    const armX = (atChest > atShoulder ? atChest : atShoulder) + Math.max(0, upperGrow) * 0.55;
    const armY = -slope * Math.max(0, S[0] - def.neck / TAU), armZ = lean * Math.max(0, S[1] - waistY);
    const lower = Math.max(at_.waist.hw * (rWaist - 1), hipHalf * (rHip - 1));
    const open = Math.atan(Math.max(0, lower - armX) / Math.max(10, S[1] - waistY));
    const seg = [[S, E], [E, W]].map(([a, b]) => ({ a, v: sub(b, a), l: size(sub(b, a)) })), total = seg[0].l + seg[1].l;
    function onArm(q) {
      let best = null;
      seg.forEach((g, i) => {
        let k = dot(sub(q, g.a), g.v) / (g.l * g.l);
        k = i ? Math.max(0, k) : Math.min(1, k);
        const c = add(g.a, g.v, k), far = size(sub(q, c));
        if (!best || far < best.far) best = { far, c, t: (i ? seg[0].l + k * g.l : k * g.l) / total };
      });
      return best;
    }
    const girthAlong = [[-0.1, (rUpper + rChest) / 2], [0.14, rUpper], [0.34, rUpper], [0.62, rFore], [1, rWrist], [1.16, 1 + (rWrist - 1) * 0.6]];
    const cosA = Math.cos(open), sinA = Math.sin(open);
    const placeArm = q => {
      const x = q[0] - S[0], y = q[1] - S[1];
      return [S[0] + x * cosA - y * sinA + armX, S[1] + x * sinA + y * cosA + armY, q[2] + armZ];
    };

    const neckR = def.neck / TAU * 1.1, tip = def.shoulder / 2;
    function body(x, y, z) {
      const yy = Math.max(y, I + 0.5);
      let sx = along_(stops, yy, 1);
      const sz = along_(stops, yy, 2), zc = along_(stops, yy, 3), ax = Math.abs(x);
      let nx = ax * sx;
      if (yy > shoulderLine && ax > neckR) {   /* from the neck out to the point of the shoulder */
        const outer = (rShoulder * tip - sx * neckR) / (tip - neckR);
        nx = neckR * sx + (ax - neckR) * lerp(rShoulder, outer, ease01(shoulderLine, N, yy));
      }
      if (z < zc) nx *= lerp(1, back, ease01(I + 0.54 * T, I + 0.72 * T, yy) * (1 - ease01(N - 3, N + 2, yy)) * clamp((zc - z) / 6, 0, 1));
      const drop = -slope * clamp(ax - neckR, 0, tip - neckR + 2) * ease01(I + 0.54 * T, shoulderLine, yy) * (1 - ease01(neckY, neckY + 4, yy));
      return [(x < 0 ? -nx : nx), y + drop, zc + (z - zc) * sz + lean * clamp(y - waistY, 0, N - waistY)];
    }

    const field = new Float32Array(p.length), keep = new Float32Array(d.part.length);
    for (let i = 0; i < d.part.length; i++) {
      if (d.rep[i] !== i) continue;
      const at = i * 3, x = p[at], y = p[at + 1], z = p[at + 2];
      let out;
      if (d.part[i]) {
        const side = d.part[i] === 1 ? 1 : -1, q = [x * side, y, z], n = onArm(q), k = along_(girthAlong, n.t, 1);
        const m = placeArm(add(n.c, sub(q, n.c), k));
        out = [m[0] * side, m[1], m[2]];
        keep[i] = ease01(0.1, 0.24, n.t);   /* down the arm nothing needs smoothing, and it would thin it */
      } else {
        out = body(x, y, z);
        const legness = (1 - ease01(I - 7, I + 3, y)) * ease01(0.2, 3.5, Math.abs(x));
        if (legness > 0) {
          const side = x > 0 ? 1 : -1, list = legStops[side > 0 ? 0 : 1];
          const k = along_(list, y, 1), cx = along_(list, y, 2), cz = along_(list, y, 3);
          const leg = [cx + (x - cx) * k + side * apart, y, cz + (z - cz) * k];
          out = [lerp(out[0], leg[0], legness), lerp(out[1], leg[1], legness), lerp(out[2], leg[2], legness)];
        }
      }
      field[at] = out[0] - x; field[at + 1] = out[1] - y; field[at + 2] = out[2] - z;
    }
    const smooth = smoothField(d, field.slice(), PASSES);
    for (let i = 0; i < d.part.length; i++) {
      const v = d.rep[i] * 3, at = i * 3, k = keep[d.rep[i]];
      for (let j = 0; j < 3; j++) p[at + j] += lerp(smooth[v + j], field[v + j], k);
    }
    const headDz = lean * Math.max(0, N - waistY);
    return {
      p, mapY, crotch: I, neck: N, H, arm: s.arm.map(placeArm), armpitX: lm.armpitX * along_(stops, armpit, 1),
      head: { k: hk, dz: headDz, z: v => headZ + (v - headZ) * hk + headDz, centre: headZ + headDz }
    };
  }

  /* Smooth normals across the texture seams. */
  function normals(d, p) {
    const sum = new Float32Array(p.length), out = new Float32Array(p.length), ix = d.index, w = d.weld;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (let k = 0; k < 3; k++) { const v = w[ix[t + k]] * 3; sum[v] += n[0]; sum[v + 1] += n[1]; sum[v + 2] += n[2]; }
    }
    for (let i = 0; i < w.length; i++) {
      const v = w[i] * 3, l = Math.hypot(sum[v], sum[v + 1], sum[v + 2]) || 1;
      out[i * 3] = sum[v] / l; out[i * 3 + 1] = sum[v + 1] / l; out[i * 3 + 2] = sum[v + 2] / l;
    }
    return out;
  }

  /* ---------- Slicing ---------- */
  const BAND = 2;
  /* Triangles filed by height so that one slice only looks at those nearby. */
  function banded(d, p, list) {
    const bands = [];
    list.forEach(t => {
      const a = p[d.index[t] * 3 + 1], b = p[d.index[t + 1] * 3 + 1], c = p[d.index[t + 2] * 3 + 1];
      for (let i = Math.floor(Math.min(a, b, c) / BAND); i <= Math.floor(Math.max(a, b, c) / BAND); i++) (bands[i] = bands[i] || []).push(t);
    });
    return bands;
  }
  /* Where the triangle edges cross the plane through `at` with normal `n`. */
  function crossing(d, p, list, at, n, out) {
    for (const t of list) {
      for (let e = 0; e < 3; e++) {
        const i = d.index[t + e] * 3, j = d.index[t + (e + 1) % 3] * 3;
        const a = (p[i] - at[0]) * n[0] + (p[i + 1] - at[1]) * n[1] + (p[i + 2] - at[2]) * n[2];
        const b = (p[j] - at[0]) * n[0] + (p[j + 1] - at[1]) * n[1] + (p[j + 2] - at[2]) * n[2];
        if ((a > 0) === (b > 0)) continue;
        const k = a / (a - b);
        out.push([p[i] + (p[j] - p[i]) * k, p[i + 1] + (p[j + 1] - p[i + 1]) * k, p[i + 2] + (p[j + 2] - p[i + 2]) * k]);
      }
    }
    return out;
  }
  /* The outline a tape or a piece of cloth would take: the convex hull. */
  function hull(pts) {
    const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (s.length < 3) return s;
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = list => { const out = []; for (const q of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q); } out.pop(); return out; };
    return half(s).concat(half(s.reverse()));
  }
  /* Radius of a hull at n even angles round a point inside it. */
  function polar(h, cx, cz, n) {
    const rad = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const th = TAU * j / n, dx = Math.cos(th), dz = Math.sin(th);
      let best = 0;
      for (let i = 0; i < h.length; i++) {
        const a = h[i], b = h[(i + 1) % h.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const s = ((a[0] - cx) * ez - (a[1] - cz) * ex) / den, t = ((a[0] - cx) * dz - (a[1] - cz) * dx) / den;
        if (t >= -1e-6 && t <= 1 + 1e-6 && s > best) best = s;
      }
      rad[j] = best;
    }
    return rad;
  }
  const bounds = h => h.reduce((r, q) => [Math.min(r[0], q[0]), Math.max(r[1], q[0]), Math.min(r[2], q[1]), Math.max(r[3], q[1])], [1e9, -1e9, 1e9, -1e9]);
  const RAYS = 72;

  function build(d, shape) {
    const s = shaped(d, shape), p = s.p, lm = d.lm;
    const female = d.presentation === 'female';
    const H = s.H, I = s.crotch, N = s.neck, T = N - I, mapY = s.mapY;
    const trunk = banded(d, p, d.tris[0]), arms = [null, banded(d, p, d.tris[1]), banded(d, p, d.tris[2])];
    const armpit = mapY(lm.armpit);
    const inBand = (bands, y) => bands[Math.floor(y / BAND)] || [];
    const level = (bands, y, out) => crossing(d, p, inBand(bands, y), [0, y, 0], [0, 1, 0], out);

    /* Shoulder height: the top of the body just inside the shoulder point. */
    let shoulderY = armpit + 8;
    for (let i = 0; i < p.length; i += 3) {
      const x = Math.abs(p[i]);
      if (x > shape.shoulder / 2 - 3.5 && x < shape.shoulder / 2 - 2 && p[i + 1] > shoulderY && p[i + 1] < N + 5) shoulderY = p[i + 1];
    }
    /* Neckline: where the slope of the shoulders turns into the neck. */
    const neckR = shape.neck / TAU;
    let neckline = shoulderY + 1;
    while (neckline < N + 9 && level(trunk, neckline, []).reduce((w, q) => Math.max(w, Math.abs(q[0])), 0) > neckR * 1.45) neckline += 0.5;

    /* The trunk at one height, arms left out; above the armpit the outline stops at the shoulders. */
    const cache = new Map();
    function at(y) {
      const key = Math.round(y * 4);
      if (cache.has(key)) return cache.get(key);
      const rise = clamp((y - armpit) / (shoulderY - armpit || 1), 0, 1);
      const pts = [], limit = y <= armpit ? 1e9 : lerp(s.armpitX - 0.6, shape.shoulder / 2 - 0.3, rise);
      [-0.6, 0, 0.6].forEach(off => {
        level(trunk, y + off, pts);
        if (y > armpit) { level(arms[1], y + off, pts); level(arms[2], y + off, pts); }
      });
      const flat = pts.map(q => [clamp(q[0], -limit, limit), q[2]]);
      let ring;
      if (flat.length < 6) ring = { y, a: 4, b: 4, n: 2, cz: 0, cx: 0, rad: new Float32Array(RAYS).fill(4) };
      else {
        const h = hull(flat), [x0, x1, z0, z1] = bounds(h), cz = (z0 + z1) / 2, cx = (x0 + x1) / 2;
        ring = { y, a: (x1 - x0) / 2, b: (z1 - z0) / 2, n: 2, cz, cx, rad: polar(h, cx, cz, RAYS) };
      }
      cache.set(key, ring);
      return ring;
    }

    /* One leg at one height. Below the ankle the foot is left to the shoe. */
    const legCache = new Map();
    function legSlice(side, y) {
      const yy = clamp(y, H * 0.062, I - 1.5), key = side + ':' + Math.round(yy * 4);
      if (!legCache.has(key)) {
        const flat = level(trunk, yy, []).filter(q => q[0] * side > -0.2).map(q => [q[0], q[2]]);
        const h = hull(flat), [x0, x1, z0, z1] = bounds(h), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const ring = { y: yy, cx, cz, a: (x1 - x0) / 2, b: (z1 - z0) / 2, n: 2, rad: polar(h, cx, cz, 48) };
        ring.C = perimeter(ringPoints(ring, 48));
        legCache.set(key, ring);
      }
      return legCache.get(key);
    }
    const legAt = y => { const r = legSlice(1, y); return { y, C: r.C, r: r.C / TAU, x: r.cx, cz: r.cz }; };
    function legRing(side, y, C, n) {
      const r = legSlice(side, y);
      return ringPoints(Object.assign({}, r, { y, rad: r.rad.map(v => v * C / r.C) }), n);
    }

    /* The arm as a bent line: shoulder, elbow, wrist. t runs from 0 at the shoulder to 1 at the wrist. */
    const [S, E, W] = s.arm, upper = size(sub(E, S)), fore = size(sub(W, E));
    function armPoint(side, t) {
      const d1 = unit(sub(E, S)), d2 = unit(sub(W, E)), reach = t * (upper + fore);
      const bend = clamp((reach - upper + 4) / 8, 0, 1);
      const c = reach <= upper ? add(S, d1, reach) : add(E, d2, reach - upper);
      const dir = unit(add([d1[0] * (1 - bend), d1[1] * (1 - bend), d1[2] * (1 - bend)], d2, bend));
      const v = unit(sub([0, 0, 1], [dir[0] * dir[2], dir[1] * dir[2], dir[2] * dir[2]]));
      let u = unit(cross(v, dir)); if (u[0] < 0) u = [-u[0], -u[1], -u[2]];
      const mirror = q => [q[0] * side, q[1], q[2]];
      return { c: mirror(c), dir: mirror(dir), u: mirror(u), v: mirror(v) };
    }
    const armCache = new Map();
    /* Near the shoulder the outline takes in the whole deltoid on the outer side, and stops at the
       thickness of the upper arm on the inner side, where the body begins. */
    function armSlice(side, t) {
      const k = clamp(t, -0.05, 1), key = side + ':' + Math.round(k * 200);
      if (!armCache.has(key)) {
        const at_ = armPoint(side, k), list = d.tris[side > 0 ? 1 : 2], top_ = k < 0.3;
        const inner = top_ ? armSlice(side, 0.34).C / TAU : 11;
        let pts = crossing(d, p, top_ ? list.concat(d.tris[0]) : list, at_.c, at_.dir, []).map(q => { const r = sub(q, at_.c); return [dot(r, at_.u), dot(r, at_.v)]; })
          .filter(q => Math.hypot(q[0], q[1]) < 12);
        if (top_) pts = pts.filter(q => Math.abs(q[1]) < inner * 1.6).map(q => [Math.max(q[0], -inner * 1.35), q[1]])
          .concat(Array.from({ length: 16 }, (_, i) => [Math.cos(TAU * i / 16) * inner * 0.8, Math.sin(TAU * i / 16) * inner * 0.8]));
        const h = hull(pts.length > 5 ? pts : [[-4, -4], [4, -4], [4, 4], [-4, 4]]), [x0, x1, y0, y1] = bounds(h), cu = (x0 + x1) / 2, cv = (y0 + y1) / 2;
        const rad = polar(h, cu, cv, 48);
        armCache.set(key, { cu, cv, rad, C: perimeter(ringPoints({ y: 0, cx: 0, cz: 0, rad }, 48)) });
      }
      return armCache.get(key);
    }
    const armAt = t => armSlice(1, t).C;
    /* Points of a ring of circumference C round the arm, shaped like the arm there. */
    function armRing(side, t, C, n) {
      const slice = armSlice(side, t), here = armPoint(side, t), k = C / slice.C;
      return Array.from({ length: n }, (_, j) => {
        const th = TAU * j / n, x = (th / TAU) * slice.rad.length, i = Math.floor(x), f = x - i;
        const r = (slice.rad[i % slice.rad.length] * (1 - f) + slice.rad[(i + 1) % slice.rad.length] * f) * k;
        return add(add(here.c, here.u, slice.cu + Math.cos(th) * r), here.v, slice.cv + Math.sin(th) * r);
      });
    }
    const axis = side => {
      const dir = unit([(W[0] - S[0]) * side, W[1] - S[1], W[2] - S[2]]), v = unit(sub([0, 0, 1], [dir[0] * dir[2], dir[1] * dir[2], dir[2] * dir[2]]));
      let u = unit(cross(v, dir)); if (u[0] * side < 0) u = [-u[0], -u[1], -u[2]];
      return { origin: [S[0] * side, S[1], S[2]], dir, u, v };
    };

    /* Round the neck at its own height only: a thicker slice would take in the chin. */
    const neckC = perimeter(hull(level(trunk, mapY(lm.neck), []).map(q => [q[0], q[2]])).map(q => [q[0], 0, q[1]]));

    /* Levels the clothes and the tape refer to. */
    const y = { crotch: I, lowHip: I + 0.04 * T, hip: Math.max(mapY(lm.hip), I + 0.1 * T), waist: mapY(lm.waist), underbust: I + 0.54 * T, chest: mapY(lm.chest), highChest: I + 0.76 * T, shoulder: shoulderY, neck: neckline };
    const torso = [I - 1.5, y.lowHip, y.hip, y.waist, y.underbust, y.chest, y.highChest, y.shoulder, lerp(y.shoulder, neckline, 0.7), neckline].map(at);
    const leg = [{ key: 'ankle', y: H * 0.064 }, { key: 'calf', y: I * 0.43 }, { key: 'thigh', y: I - 4 }];
    const legKeys = leg.map(l => { const r = legSlice(1, l.y); return { y: l.y, a: r.C / TAU, b: r.C / TAU, n: 2, cz: r.cz, x: r.cx }; });

    /* Head: outlines of the skull for the cap, and the face for the glasses. */
    const h0 = HEAD[d.presentation], lift = v => mapY(v) - v, up = lift(h0.eyeY), top = H, q_ = s.head;
    const headZ = q_.centre, eyeY = h0.eyeY + up, chin = h0.chin + lift(h0.chin), rearZ = q_.z(h0.back);
    const head = {
      hc: [0, (top + chin) / 2, headZ], rx: h0.rx * q_.k, ry: (top - chin) / 2, rz: (h0.front - h0.back) / 2 * q_.k, front: q_.z(h0.front),
      headH: top - chin, eyeY, eyeX: h0.eyeX * q_.k, eyeZ: q_.z(h0.eyeZ), earX: h0.earX * q_.k, earZ: q_.z(h0.earZ), top,
      /* radius of the skull at a height, at n angles; the hair at the back of the neck is left out */
      outline(yy, n) {
        const pts = level(trunk, Math.min(yy, top - 0.15), []).map(q => [q[0], Math.max(q[2], rearZ)]);
        if (pts.length < 6) return new Float32Array(n).fill(0.2);
        return polar(hull(pts), 0, headZ, n);
      }
    };

    /* A shoe wraps the foot: outlines taken along it from heel to toe. */
    function shoe(side, colour, sole) {
      const foot = [];
      for (let i = 0; i < p.length; i += 3) if (!d.part[i / 3] && p[i] * side > 0 && p[i + 1] < H * 0.052) foot.push([p[i], p[i + 1], p[i + 2]]);
      let mx = 0, mz = 0; foot.forEach(q => { mx += q[0] / foot.length; mz += q[2] / foot.length; });
      let xx = 0, xz = 0, zz = 0; foot.forEach(q => { xx += (q[0] - mx) ** 2; xz += (q[0] - mx) * (q[2] - mz); zz += (q[2] - mz) ** 2; });
      const turn = 0.5 * Math.atan2(2 * xz, zz - xx), fwd = [Math.sin(turn), Math.cos(turn)], sideways = [fwd[1], -fwd[0]];
      const local = foot.map(q => ({ f: (q[0] - mx) * fwd[0] + (q[2] - mz) * fwd[1], s: (q[0] - mx) * sideways[0] + (q[2] - mz) * sideways[1], y: q[1] }));
      const heel = Math.min(...local.map(q => q.f)), toe = Math.max(...local.map(q => q.f)), len = toe - heel;
      const world = (f, sd, yy) => [mx + fwd[0] * f + sideways[0] * sd, yy, mz + fwd[1] * f + sideways[1] * sd];
      const N_ = 24, stations = 14, rings = [], under = [[], []], tops = [];
      for (let i = 0; i <= stations; i++) {
        const t = i / stations, f = heel + len * clamp(t, 0.015, 0.985), slab = local.filter(q => Math.abs(q.f - f) < len / stations * 1.1);
        const high = lerp(H * 0.048, H * 0.02, clamp((t - 0.28) / 0.6, 0, 1));
        const h = hull(slab.map(q => [q.s, Math.min(q.y, high)]).concat(slab.map(q => [q.s, 0.3])));
        const [x0, x1, y0, y1] = bounds(h), cs = (x0 + x1) / 2, cy = (y0 + y1) / 2, rad = polar(h, cs, cy, N_);
        const grow = 0.6, f_ = heel + len * t + (i === 0 ? -0.7 : i === stations ? 0.8 : 0), shrink = i === stations || i === 0 ? 0.6 : 1;
        rings.push(Array.from({ length: N_ }, (_, j) => {
          const th = TAU * j / N_, r = (rad[j] + grow) * shrink;
          return world(f_, cs + Math.cos(th) * r, Math.max(0.5, cy + Math.sin(th) * r));
        }));
        const wide = rings[i].map(q => (q[0] - mx) * sideways[0] + (q[2] - mz) * sideways[1]);
        under[0].push([Math.min(...wide) - 0.25, f_]); under[1].push([Math.max(...wide) + 0.25, f_]); tops.push(y1 + grow);
      }
      const paint = (part, c) => { part.colors = Array(part.pos.length / 3).fill(c); part.doubleSide = true; return part; };
      const outline = under[0].concat(under[1].slice().reverse());
      const soleRings = [-0.1, 1.4].map(yy => outline.map(([sd, f]) => world(f, sd, yy)));
      const parts = [paint(loft('shoe', rings, { capStart: true, capEnd: true, flip: true }), colour), paint(loft('sole', soleRings, { capStart: true, capEnd: true, flip: true }), sole)];
      [8, 9, 10].forEach(i => {
        const f = heel + len * i / stations, w = 2, yy = tops[i] + 0.15;
        parts.push(paint(loft('lace', [[world(f - 0.3, -w, yy - 0.5), world(f + 0.3, -w, yy - 0.5)], [world(f - 0.3, 0, yy), world(f + 0.3, 0, yy)], [world(f - 0.3, w, yy - 0.5), world(f + 0.3, w, yy - 0.5)]], { open: true }), sole));
      });
      return parts;
    }

    const sw = shape.shoulder;
    /* The skin of one shoulder, lifted a little: whatever the sleeve and the trunk leave bare. */
    let smooth = null;
    function shoulderCover(side, lift_) {
      smooth = smooth || normals(d, p);
      const own = side > 0 ? 1 : 2, S_ = [S[0] * side, S[1], S[2]], d1 = unit(sub(E, S)), dir = [d1[0] * side, d1[1], d1[2]];
      const pos = [], idx = [], seen = new Map();
      const vertex = i => {
        const w = d.weld[i];
        if (!seen.has(w)) {
          seen.set(w, pos.length / 3);
          for (let k = 0; k < 3; k++) pos.push(p[i * 3 + k] + smooth[i * 3 + k] * lift_);
        }
        return seen.get(w);
      };
      for (let t = 0; t < d.index.length; t += 3) {
        const c = [0, 0, 0];
        for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) c[k] += p[d.index[t + e] * 3 + k] / 3;
        if (c[0] * side <= 0) continue;
        const part = d.part[d.index[t]], along_ = dot(sub(c, S_), dir) / (upper + fore);
        const onArm = part === own && along_ < 0.12;
        const onTrunk = !part && Math.abs(c[0]) > sw / 2 - 4.5 && c[1] > lerp(armpit, shoulderY, 0.45) && size(sub(c, S_)) < 11;
        if (onArm || onTrunk) idx.push(vertex(d.index[t]), vertex(d.index[t + 1]), vertex(d.index[t + 2]));
      }
      return { pos, idx };
    }
    /* The line of a tape from shoulder to shoulder: up each slope and round the back of the neck. */
    function shoulderLine(lift_) {
      const near = [0, 1, 2].map(k => d.tris[k].filter(t => p[d.index[t] * 3 + 1] > armpit - 2 && p[d.index[t] * 3 + 1] < neckline + 6));
      const slope = side => {
        const list = near[0].concat(near[side > 0 ? 1 : 2]), out = [];
        for (let i = 0; i <= 10; i++) {
          const x = lerp(sw / 2, neckR, i / 10) * side;
          const cut = crossing(d, p, list, [x, 0, 0], [1, 0, 0], []);
          if (!cut.length) continue;
          const top_ = cut.reduce((a, b) => (b[1] > a[1] ? b : a));
          if (top_[1] >= neckline) break;
          out.push([x, top_[1] + lift_, top_[2]]);
        }
        return out;
      };
      const ring = at(neckline), round = [];
      for (let i = 0; i <= 12; i++) {
        const q = ringPoint(ring, -Math.PI * i / 12), k = 1 + lift_ / ring.a;
        round.push([q[0] * k, neckline + lift_ * 0.4, ring.cz + (q[2] - ring.cz) * k]);
      }
      return slope(1).concat(round, slope(-1).reverse());
    }
    return {
      shoulderCover, shoulderLine,
      figure: d.code, neckThin: mapY(lm.neck), neckC, hipThick: mapY(lm.hip), m: shape, female, H, I, T, L: shape.armLength, sw, y, torso, at, head,
      neckR, upR: shape.upperArm / TAU,
      cz: yy => at(yy).cz, skirtRing: at, neckRing: at,
      leg, legKeys, legAt, legRing, armAt, armRing, armPoint, axis, shoe,
      positions: p, normals: normals(d, p)
    };
  }

  const KEYS = ['height', 'inseam', 'torsoLength', 'armLength', 'shoulder', 'chest', 'bust', 'waist', 'hip', 'thigh', 'upperArm', 'calf', 'neck',
    'forearm', 'wrist', 'underbust', 'backWidth', 'ankle', 'posture', 'shoulderSlope'];
  /* The frame of a figure for one shape; recent ones are kept. */
  WP.figureFrame = function (shape) {
    const d = data[shape.figure];
    if (!d) return null;
    const key = shape.figure + KEYS.map(k => shape[k]).join(',');
    if (!made.has(key)) {
      if (made.size > 15) made.delete(made.keys().next().value);
      made.set(key, build(d, shape));
    }
    return made.get(key);
  };
  /* The body itself, as one textured part for the stage. */
  WP.figurePart = function (shape, look) {
    const d = data[shape.figure], f = WP.figureFrame(shape);
    return { name: 'figure', figure: d.code, pos: f.positions, normals: f.normals, uv: d.uv, idx: d.index, tone: look && look.ownSkin === false ? look.skin : null };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
