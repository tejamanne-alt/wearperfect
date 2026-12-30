/* GLB asset contract checker. Reads the file in the browser (or Node); nothing is uploaded. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./body.js') : {});

  WP.CONTRACT = {
    format: 'GLB (glTF 2.0), metres, +Y up, facing +Z, A-pose, feet on the floor at Y = 0',
    heightMetres: [1.4, 2.05],
    maxBytes: 10 * 1024 * 1024,
    maxTexture: 2048,
    lods: [['High', 40000, 80000], ['Medium', 20000, 40000], ['Low', 8000, 20000]],
    bones: ['Hips', 'Spine', 'Chest', 'Neck', 'Head',
      'LeftShoulder', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'RightShoulder', 'RightUpperArm', 'RightForearm', 'RightHand',
      'LeftThigh', 'LeftShin', 'LeftFoot', 'RightThigh', 'RightShin', 'RightFoot']
  };
  /* Common Meshy / Mixamo spellings mapped to the canonical names. */
  const ALIAS = { pelvis: 'hips', spine1: 'chest', spine01: 'chest', spine2: 'chest', spine02: 'chest', leftarm: 'leftupperarm', rightarm: 'rightupperarm', leftupleg: 'leftthigh', rightupleg: 'rightthigh', leftleg: 'leftshin', rightleg: 'rightshin' };
  const norm = n => { const s = String(n || '').replace(/^.*:/, '').toLowerCase().replace(/[^a-z0-9]/g, ''); return ALIAS[s] || s; };

  WP.parseGLB = function (buffer) {
    const dv = new DataView(buffer);
    if (buffer.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a GLB file. Export as glTF Binary (.glb).');
    if (dv.getUint32(4, true) !== 2) throw new Error('Only glTF 2.0 is supported.');
    let off = 12, json = null, bin = null;
    while (off + 8 <= buffer.byteLength) {
      const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (off + 8 + len > buffer.byteLength) throw new Error('The file is cut off: a chunk runs past the end.');
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, off + 8, len)));
      else if (type === 0x004e4942) bin = new Uint8Array(buffer, off + 8, len);
      off += 8 + len;
    }
    if (!json) throw new Error('The GLB has no JSON chunk.');
    return { json, bin };
  };

  function imageSize(b) {
    if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      return [v.getUint32(16), v.getUint32(20)];
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
        i += 2 + ((b[i + 2] << 8) | b[i + 3]);
      }
    }
    return null;
  }

  WP.checkGLB = function (buffer) {
    const { json: g, bin } = WP.parseGLB(buffer);
    const C = WP.CONTRACT, checks = [];
    const add = (level, title, detail) => checks.push({ level, title, detail });
    const acc = g.accessors || [];
    let triangles = 0, noUV = 0, noNormals = 0, prims = 0;
    const targets = new Set(); let unnamed = 0;
    (g.meshes || []).forEach(mesh => (mesh.primitives || []).forEach(p => {
      prims++;
      const pos = acc[p.attributes.POSITION];
      const mode = p.mode === undefined ? 4 : p.mode;
      const count = p.indices !== undefined ? acc[p.indices].count : pos.count;
      if (mode === 4) triangles += count / 3; else if (mode === 5 || mode === 6) triangles += count - 2;
      if (p.attributes.TEXCOORD_0 === undefined) noUV++;
      if (p.attributes.NORMAL === undefined) noNormals++;
      const names = (mesh.extras && mesh.extras.targetNames) || (p.extras && p.extras.targetNames) || [];
      (p.targets || []).forEach((t, i) => { if (names[i]) targets.add(names[i]); else unnamed++; });
    }));
    triangles = Math.round(triangles);

    /* Height from position bounds, carried through node scale and translation. */
    let lo = Infinity, hi = -Infinity;
    const walk = (i, m) => {
      const n = g.nodes[i];
      let local = n.matrix;
      if (!local) {
        const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
        local = [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
          2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
          2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
      }
      const world = new Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) world[c * 4 + r] = m[r] * local[c * 4] + m[4 + r] * local[c * 4 + 1] + m[8 + r] * local[c * 4 + 2] + m[12 + r] * local[c * 4 + 3];
      if (n.mesh !== undefined) {
        const use = n.skin !== undefined ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : world;
        g.meshes[n.mesh].primitives.forEach(p => {
          const a = acc[p.attributes.POSITION];
          if (!a.min || !a.max) return;
          for (let k = 0; k < 8; k++) {
            const v = [0, 1, 2].map(d => (k >> d) & 1 ? a.max[d] : a.min[d]);
            const y = use[1] * v[0] + use[5] * v[1] + use[9] * v[2] + use[13];
            lo = Math.min(lo, y); hi = Math.max(hi, y);
          }
        });
      }
      (n.children || []).forEach(ch => walk(ch, world));
    };
    const scene = g.scenes && g.scenes[g.scene || 0];
    (scene ? scene.nodes : []).forEach(i => walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
    const height = isFinite(hi - lo) ? hi - lo : 0;

    const size = buffer.byteLength;
    add(size <= C.maxBytes ? 'pass' : 'warn', 'File size', (size / 1048576).toFixed(2) + ' MB (target under 10 MB)');

    const tier = C.lods.find(l => triangles >= l[1] && triangles <= l[2]);
    add(tier ? 'pass' : 'warn', 'Triangle count', triangles.toLocaleString('en-IN') + (tier ? ' fits the ' + tier[0].toLowerCase() + ' quality budget' : ' is outside all three budgets (8,000 to 80,000)'));

    if (height) {
      const ok = height >= C.heightMetres[0] && height <= C.heightMetres[1];
      add(ok ? 'pass' : 'fail', 'Real-world scale', height.toFixed(2) + ' m tall' + (ok ? '' : '. Expected 1.40 to 2.05 m; check export units.'));
      add(Math.abs(lo) < 0.02 ? 'pass' : 'warn', 'Feet on the floor', 'Lowest point is at Y = ' + lo.toFixed(3) + ' m');
    } else add('fail', 'Geometry', 'No positioned mesh found in the default scene.');

    const missing = WP.MORPH_NAMES.filter(n => !targets.has(n));
    const onlyBust = missing.length === 2 && missing.every(n => n.startsWith('bust_'));
    add(!missing.length || onlyBust ? 'pass' : missing.length === WP.MORPH_NAMES.length ? 'fail' : 'warn', 'Morph targets',
      !missing.length ? 'All ' + WP.MORPH_NAMES.length + ' standard names present' :
        onlyBust ? '18 standard names present. No bust targets, which is expected for a male template only.' :
          (WP.MORPH_NAMES.length - missing.length) + ' of ' + WP.MORPH_NAMES.length + ' present. Missing: ' + missing.join(', '));
    if (unnamed) add('warn', 'Unnamed morph targets', unnamed + ' targets have no name, so sliders cannot drive them. Export shape key names.');

    const joints = new Set();
    (g.skins || []).forEach(s => s.joints.forEach(j => joints.add(norm(g.nodes[j].name))));
    if (!joints.size) add('fail', 'Skeleton', 'No skin found. The model is not rigged.');
    else {
      const miss = C.bones.filter(b => !joints.has(norm(b)));
      add(miss.length ? 'warn' : 'pass', 'Skeleton', miss.length ? joints.size + ' joints. Not matched: ' + miss.join(', ') : joints.size + ' joints, all required bones matched');
    }

    add(noUV ? 'warn' : 'pass', 'UV mapping', noUV ? noUV + ' of ' + prims + ' primitives have no UVs' : 'Present on every primitive');
    add(noNormals ? 'warn' : 'pass', 'Normals', noNormals ? noNormals + ' of ' + prims + ' primitives have no normals' : 'Present on every primitive');

    let biggest = 0, unread = 0;
    (g.images || []).forEach(im => {
      if (im.bufferView === undefined || !bin) { unread++; return; }
      const v = g.bufferViews[im.bufferView];
      const s = imageSize(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
      if (s) biggest = Math.max(biggest, s[0], s[1]); else unread++;
    });
    if ((g.images || []).length) add(biggest > C.maxTexture || unread ? 'warn' : 'pass', 'Textures',
      g.images.length + ' image(s), largest ' + (biggest || 'unknown') + ' px' + (unread ? ', ' + unread + ' not readable here' : ''));

    const ext = g.extensionsUsed || [];
    const comp = ext.filter(e => /draco|meshopt|basisu|quantization/i.test(e));
    add(comp.length ? 'pass' : 'warn', 'Compression', comp.length ? comp.join(', ') : 'None. Add meshopt and KTX2 before publishing.');

    const verdict = checks.some(c => c.level === 'fail') ? 'fail' : checks.some(c => c.level === 'warn') ? 'warn' : 'pass';
    return { verdict, checks, triangles, size, height, targets: [...targets], joints: joints.size };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
