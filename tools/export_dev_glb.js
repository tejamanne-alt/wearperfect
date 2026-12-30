#!/usr/bin/env node
/* Writes the 12 development humanoids as GLB files in the storage layout of the spec:
   humanoids/{male|female}/{code}/v1/{model.glb,measurements.json,morph-targets.json}
   These are stand-ins for Meshy assets: rigid skin weights and projected UVs.
   Usage: node tools/export_dev_glb.js [outDir] [CODE ...] */
'use strict';
const fs = require('fs'), path = require('path');
const WP = require('../js/body.js');

const BONES = [['Hips', null], ['Spine', 'Hips'], ['Chest', 'Spine'], ['Neck', 'Chest'], ['Head', 'Neck']];
['Left', 'Right'].forEach(s => BONES.push([s + 'Shoulder', 'Chest'], [s + 'UpperArm', s + 'Shoulder'], [s + 'Forearm', s + 'UpperArm'], [s + 'Hand', s + 'Forearm'],
  [s + 'Thigh', 'Hips'], [s + 'Shin', s + 'Thigh'], [s + 'Foot', s + 'Shin']));
const boneIndex = n => BONES.findIndex(b => b[0] === n);

function jointPositions(f) {
  const p = { Hips: [0, f.y.hip, 0], Spine: [0, f.y.waist, 0], Chest: [0, f.y.underbust, 0], Neck: [0, f.y.neck, -0.8], Head: [0, f.H * 0.875, 0] };
  [['Left', 1], ['Right', -1]].forEach(([s, d]) => {
    const ax = f.axis(d), at = t => ax.origin.map((o, k) => o + ax.dir[k] * t * f.L);
    Object.assign(p, {
      [s + 'Shoulder']: [d * 4, f.y.shoulder, 0], [s + 'UpperArm']: at(0), [s + 'Forearm']: at(0.46), [s + 'Hand']: at(1),
      [s + 'Thigh']: [d * f.legAt(f.I).x, f.I + 0.1 * f.T, 0], [s + 'Shin']: [d * f.legAt(f.I * 0.6).x, f.I * 0.6, 0], [s + 'Foot']: [d * f.legKeys[0].x, f.legKeys[1].y, 0]
    });
  });
  return p;
}
function boneFor(part, f, x, y, z) {
  const side = part.endsWith('_r') ? 'Right' : 'Left';
  if (part === 'torso') return y < f.y.waist ? 'Hips' : y < f.y.underbust ? 'Spine' : y < f.y.neck - 1 ? 'Chest' : 'Neck';
  if (part.startsWith('leg')) return side + (y > f.I * 0.6 ? 'Thigh' : 'Shin');
  if (part.startsWith('foot')) return side + 'Foot';
  if (part.startsWith('arm')) {
    const ax = f.axis(side === 'Left' ? 1 : -1);
    const t = ((x - ax.origin[0]) * ax.dir[0] + (y - ax.origin[1]) * ax.dir[1]) / f.L;
    return side + (t < 0.46 ? 'UpperArm' : 'Forearm');
  }
  if (/^(palm|finger|thumb)/.test(part)) return side + 'Hand';
  return part === 'neck' ? 'Neck' : 'Head';
}

function merge(parts) {
  const pos = [], idx = [], col = [], owner = [];
  parts.forEach(p => {
    const base = pos.length / 3;
    p.pos.forEach(v => pos.push(v));
    p.idx.forEach(i => idx.push(i + base));
    p.colors.forEach(c => { col.push(c); owner.push(p.name); });
  });
  return { pos, idx, col, owner };
}
function normals(pos, idx) {
  const n = new Array(pos.length).fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    const u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    [a, b, c].forEach(j => { for (let k = 0; k < 3; k++) n[j + k] += f[k]; });
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (l > 1e-9) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } else { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
  }
  return n;
}

function morphShape(tpl, name) {
  const [key, names] = Object.entries(WP.MORPHS).find(([, v]) => v.includes(name));
  const up = name === names[0];
  const src = key === 'abdomen' ? 'waist' : key, r = WP.range(tpl, src);
  if (!r) return null;
  return { key, value: up ? r.max : r.min, up };
}
function targetPositions(tpl, base, name, frame) {
  const m = morphShape(tpl, name);
  if (!m) return null;
  if (m.key === 'abdomen') {
    const out = base.pos.slice(), y0 = frame.I + 0.34 * frame.T, spread = 0.13 * frame.T, depth = m.up ? 3.5 : -2;
    for (let i = 0; i < out.length; i += 3) {
      if (base.owner[i / 3] !== 'torso' || out[i + 2] <= 0) continue;
      out[i + 2] += depth * Math.exp(-(((out[i + 1] - y0) / spread) ** 2)) * Math.exp(-((out[i] / 9) ** 2));
    }
    return out;
  }
  const bald = Object.assign(WP.defaultAppearance(tpl.presentation), { hair: 'None' });
  const built = merge(WP.buildBody(Object.assign({}, tpl.defaults, { [m.key]: m.value }), tpl.presentation, bald).parts);
  if (built.pos.length !== base.pos.length) throw new Error(tpl.code + ' ' + name + ': topology changed');
  return built.pos;
}

function writeGLB(tpl) {
  const bald = Object.assign(WP.defaultAppearance(tpl.presentation), { hair: 'None' });
  const { parts, frame } = WP.buildBody(tpl.defaults, tpl.presentation, bald);
  const base = merge(parts), count = base.pos.length / 3;
  const chunks = [], views = [], accessors = [];
  let length = 0;
  const add = (typed, componentType, type, target, extra) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    views.push(Object.assign({ buffer: 0, byteOffset: length, byteLength: buf.length }, target ? { target } : {}));
    chunks.push(buf, Buffer.alloc(pad)); length += buf.length + pad;
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    accessors.push(Object.assign({ bufferView: views.length - 1, componentType, count: typed.length / size, type }, extra || {}));
    return accessors.length - 1;
  };
  const bounds = a => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.length; i++) { min[i % 3] = Math.min(min[i % 3], a[i]); max[i % 3] = Math.max(max[i % 3], a[i]); }
    return { min, max };
  };
  const metres = Float32Array.from(base.pos, v => v / 100);
  const nrm = normals(base.pos, base.idx);
  const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const color = new Float32Array(count * 3);
  base.col.forEach((hex, i) => [1, 3, 5].forEach((o, k) => { color[i * 3 + k] = linear(parseInt(hex.slice(o, o + 2), 16) / 255); }));
  const uv = new Float32Array(count * 2), joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const x = base.pos[i * 3], y = base.pos[i * 3 + 1], z = base.pos[i * 3 + 2];
    uv[i * 2] = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1; uv[i * 2 + 1] = 1 - y / frame.H;
    joints[i * 4] = boneIndex(boneFor(base.owner[i], frame, x, y, z)); weights[i * 4] = 1;
  }

  const attributes = {
    POSITION: add(metres, 5126, 'VEC3', 34962, bounds(metres)),
    NORMAL: add(Float32Array.from(nrm), 5126, 'VEC3', 34962),
    TEXCOORD_0: add(uv, 5126, 'VEC2', 34962),
    COLOR_0: add(color, 5126, 'VEC3', 34962),
    JOINTS_0: add(joints, 5121, 'VEC4', 34962),
    WEIGHTS_0: add(weights, 5126, 'VEC4', 34962)
  };
  const indices = add(Uint16Array.from(base.idx), 5123, 'SCALAR', 34963);
  const names = [], targets = [];
  WP.MORPH_NAMES.forEach(name => {
    const p = targetPositions(tpl, base, name, frame);
    if (!p) return; /* bust morphs do not apply to male templates */
    const n = normals(p, base.idx);
    const dp = Float32Array.from(p, (v, i) => (v - base.pos[i]) / 100), dn = Float32Array.from(n, (v, i) => v - nrm[i]);
    targets.push({ POSITION: add(dp, 5126, 'VEC3', 34962, bounds(dp)), NORMAL: add(dn, 5126, 'VEC3', 34962) });
    names.push(name);
  });

  const jp = jointPositions(frame);
  const nodes = BONES.map(([name, parent]) => {
    const at = jp[name], from = parent ? jp[parent] : [0, 0, 0];
    return { name, translation: at.map((v, k) => (v - from[k]) / 100) };
  });
  BONES.forEach(([, parent], i) => { if (parent) (nodes[boneIndex(parent)].children = nodes[boneIndex(parent)].children || []).push(i); });
  const inverse = new Float32Array(BONES.length * 16);
  BONES.forEach(([name], i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -jp[name][0] / 100, -jp[name][1] / 100, -jp[name][2] / 100, 1], i * 16));
  const ibm = add(inverse, 5126, 'MAT4');
  nodes.push({ name: tpl.code, mesh: 0, skin: 0 });

  const json = {
    asset: { version: '2.0', generator: 'WearPerfect development mannequin (not a Meshy asset)' },
    scene: 0, scenes: [{ nodes: [0, nodes.length - 1] }], nodes,
    meshes: [{ name: tpl.code, primitives: [{ attributes, indices, targets, material: 0 }], extras: { targetNames: names }, weights: names.map(() => 0) }],
    materials: [{ name: 'body', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.75 }, doubleSided: true }],
    skins: [{ joints: BONES.map((_, i) => i), inverseBindMatrices: ibm, skeleton: 0 }],
    accessors, bufferViews: views, buffers: [{ byteLength: length }]
  };
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, text, bh, bin]);
}

function exportTemplate(tpl, outDir) {
  const dir = path.join(outDir, 'humanoids', tpl.presentation, tpl.code, tpl.version);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'model.glb'), writeGLB(tpl));
  fs.writeFileSync(path.join(dir, 'measurements.json'), JSON.stringify({
    code: tpl.code, version: tpl.version, unit: 'cm', development_asset: true, default_measurements: tpl.defaults,
    supported_measurements: Object.fromEntries(Object.keys(tpl.defaults).map(k => [k, WP.range(tpl, k)]))
  }, null, 2));
  fs.writeFileSync(path.join(dir, 'morph-targets.json'), JSON.stringify(Object.entries(WP.MORPHS).flatMap(([key, names]) => {
    const r = WP.range(tpl, key === 'abdomen' ? 'waist' : key);
    return r ? names.map((n, i) => ({ morph_target_name: n, measurement_type: key, unit: 'cm', default_value: r.def,
      minimum_value: i ? r.min : r.def, maximum_value: i ? r.def : r.max, calibration_data: { weight_0_cm: r.def, weight_1_cm: i ? r.min : r.max } })) : [];
  }), null, 2));
  return dir;
}

module.exports = { writeGLB, exportTemplate };
if (require.main === module) {
  const [outDir = 'dist', ...codes] = process.argv.slice(2);
  WP.TEMPLATES.filter(t => !codes.length || codes.includes(t.code)).forEach(t => console.log(exportTemplate(t, outDir)));
}
