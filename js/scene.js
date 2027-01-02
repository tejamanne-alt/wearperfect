/* 3D stage: mannequins, garments, the measuring tape and uploaded GLB previews. Units: cm. */
(function (root) {
  'use strict';
  const WP = root.WP, THREE = root.THREE;

  /* Measurements named on the left of the figure; the rest are named on the right. */
  WP.LEFT_TAGS = ['waist', 'hip', 'thigh'];

  WP.createStage = function (canvas, onFrame) {
    if (!THREE) return null;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); }
    catch (e) { return null; }
    renderer.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 10, 3000);
    const sky = new THREE.HemisphereLight(0xffffff, 0x4a4a4a, 0.74); scene.add(sky);
    const key = new THREE.DirectionalLight(0xffffff, 0.55); key.position.set(120, 260, 220); scene.add(key); scene.add(key.target);
    /* An arm shades the side, a collar the chest, and every fold what lies next to it. */
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    key.castShadow = true; key.target.position.set(0, 92, 0); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.9; key.shadow.bias = -0.0006; key.shadow.radius = 3;
    Object.assign(key.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 60, far: 640 });
    const rim = new THREE.DirectionalLight(0xffffff, 0.5); rim.position.set(-180, 160, -200); scene.add(rim);

    /* The floor under the figure: a soft contact shadow inside one hairline circle. */
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4d4d8, transparent: true, side: THREE.DoubleSide });
    const shade = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      r.addColorStop(0, 'rgba(9,9,11,.34)'); r.addColorStop(0.55, 'rgba(9,9,11,.12)'); r.addColorStop(1, 'rgba(9,9,11,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    })();
    function floor() {
      const f = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(39.6, 40.2, 128), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.3; f.add(ring);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(70, 50), shade); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.2; f.add(shadow);
      return f;
    }

    /* Height scale behind the figure: every 10 cm, or every 3 inches, in the unit the person chose. */
    const ruler = new THREE.Group(); scene.add(ruler);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x8c8c8c, transparent: true, opacity: 0.7 });
    const seg = pts => new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), lineMat);
    const labels = [], scales = {};
    const scale = (unit, step, every, top, say) => {
      const group = scales[unit] = new THREE.Group(); ruler.add(group);
      group.add(seg([[0, 0, 0], [0, top * step, 0]]));
      for (let i = 0; i <= top; i++) {
        const y = i * step;
        group.add(seg([[0, y, 0], [i % every ? 4 : 8, y, 0]]));
        if (i % every || !i || i === top) continue;
        const c = document.createElement('canvas'); c.width = 128; c.height = 64;
        const g = c.getContext('2d'); g.font = '600 34px sans-serif'; g.textAlign = 'center';
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
        labels.push({ g, s, text: say(i / every), map: s.material.map });
        s.position.set(-10, y, 0); group.add(s);
      }
    };
    scale('cm', 10, 5, 20, n => n * 50 + ' cm');
    scale('in', 7.62, 4, 26, n => n + ' ft');

    const tapeCanvas = document.createElement('canvas'); tapeCanvas.width = 320; tapeCanvas.height = 32;
    {
      const g = tapeCanvas.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 320, 32); g.fillStyle = '#000000';
      for (let i = 0; i < 20; i++) g.fillRect(i * 16, 0, 2, i % 10 === 0 ? 24 : i % 5 === 0 ? 17 : 10);
    }
    const tapeTex = new THREE.CanvasTexture(tapeCanvas); tapeTex.wrapS = THREE.RepeatWrapping;

    /* Floor, ruler, tape and lights are tuned to whichever backdrop the page is showing. */
    let light = false;
    function setTheme(isLight) {
      light = isLight;
      sky.intensity = light ? 0.62 : 0.56; key.intensity = light ? 0.62 : 0.66; rim.intensity = light ? 0.22 : 0.45;
      ringMat.color.set(light ? 0xd4d4d8 : 0x52525b);
      lineMat.color.set(light ? 0x86868b : 0x8e8e93);
      plainMat.color.set(light ? 0xd4d4d8 : 0x71717a);
      labels.forEach(l => { l.g.clearRect(0, 0, 128, 64); l.g.fillStyle = light ? '#4a4a4a' : '#9a9a9a'; l.g.fillText(l.text, 64, 42); l.map.needsUpdate = true; });
      const t = tapeCanvas.getContext('2d');
      t.fillStyle = '#2563eb'; t.fillRect(0, 0, 320, 32); t.fillStyle = '#ffffff';
      for (let i = 0; i < 20; i++) t.fillRect(i * 16, 0, 2, i % 10 === 0 ? 24 : i % 5 === 0 ? 17 : 10);
      tapeTex.needsUpdate = true;
    }

    const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
    /* In the tight-spots view the person becomes a plain mannequin, so that only the clothes have colour. */
    const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    let plain = false;
    const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    const groups = { a: new THREE.Group(), b: new THREE.Group(), bwear: new THREE.Group(), wear: new THREE.Group(), tape: new THREE.Group(), glb: new THREE.Group() };
    const turn = new THREE.Group(); scene.add(turn);
    const slotA = new THREE.Group(), slotB = new THREE.Group(); turn.add(slotA); turn.add(slotB);
    slotA.add(groups.a, groups.wear, groups.tape, groups.glb); slotB.add(groups.b, groups.bwear);
    const standA = floor(), standB = floor(); slotA.add(standA); slotB.add(standB); standB.visible = false;

    function toMesh(part, mat) {
      if (part.figure) return figureMesh(part);
      const g = new THREE.BufferGeometry();
      if (part.fabric) mat = WP.fabric(THREE, part.fabric, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
      g.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
      const col = new Float32Array(part.colors.length * 3), c = new THREE.Color(), cache = {};
      part.colors.forEach((hex, i) => {
        const v = cache[hex] || (c.set(mat.map ? '#ffffff' : hex), cache[hex] = [c.r, c.g, c.b]);   /* a drawn fabric brings its own colour */
        const k = part.shade ? part.shade[i] : 1;
        col[i * 3] = v[0] * k; col[i * 3 + 1] = v[1] * k; col[i * 3 + 2] = v[2] * k;
      });
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(part.idx);
      if (part.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
      if (part.nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(part.nor, 3)); else g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }
    function clear(group) {
      group.children.slice().forEach(m => { group.remove(m); if (m.geometry) m.geometry.dispose(); });
    }
    function fill(group, parts, mat) { clear(group); parts.forEach(p => group.add(toMesh(p, mat))); }

    /* ---------- Textured figures ---------- */
    const skins = {};
    function picture(url, done) {
      return fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.blob(); }).then(blob => new Promise((ok, no) => {
        const img = new Image(), src = URL.createObjectURL(blob);
        img.onload = () => { URL.revokeObjectURL(src); ok(img); }; img.onerror = no; img.src = src;
      }));
    }
    const texture = img => { const t = new THREE.Texture(img); t.flipY = false; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
    function figureMaterial(data, maps) {
      const uniforms = { skinMask: { value: texture(maps[2]) }, skinRatio: { value: new THREE.Color(1, 1, 1) } };
      const mat = new THREE.MeshStandardMaterial({ map: texture(maps[0]), normalMap: texture(maps[1]), normalScale: new THREE.Vector2(0.8, -0.8), roughness: Math.max(0.68, data.roughness), metalness: 0 });
      mat.color.setScalar(0.96);
      /* A picked skin colour changes the skin only, not the hair or the base clothing. */
      mat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = 'uniform sampler2D skinMask;\nuniform vec3 skinRatio;\n' + shader.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * skinRatio, vec3(1.0)), texture2D(skinMask, vUv).r);');
      };
      return { mat, uniforms, base: new THREE.Color(data.skinTone), data };
    }
    /* Fetches one figure: its shape and its three pictures. Resolves once it can be drawn. */
    function loadFigure(code, name) {
      /* the mesh is binary, sent as text so that everyone who can open the app also receives it */
      const shapeData = fetch('models/' + name + '.json').then(r => { if (!r.ok) throw new Error(name); return r.json(); })
        .then(j => Uint8Array.from(atob(j.mesh), c => c.charCodeAt(0)).buffer);
      return Promise.all([shapeData].concat(['color', 'normal', 'skin'].map(k => picture('models/' + name + '-' + k + '.jpg')))).then(all => {
        WP.addFigure(code, all[0]);
        skins[code] = figureMaterial(WP.figure(code), all.slice(1));
      });
    }
    function figureMesh(part) {
      const skin = skins[part.figure], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(part.normals, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      g.setIndex(new THREE.BufferAttribute(part.idx, 1));
      const tone = part.tone ? new THREE.Color(part.tone) : skin.base;
      skin.uniforms.skinRatio.value.setRGB(tone.r / skin.base.r, tone.g / skin.base.g, tone.b / skin.base.b);
      const mesh = new THREE.Mesh(g, plain ? plainMat : skin.mat);
      mesh.userData.figure = part.figure; mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }

    const HOME = -0.25;
    /* Everyone is framed for the same height, just over the tallest body type, so shorter people look shorter.
       Only someone taller than this makes the view step back. */
    const FRAME_HEIGHT = 185;
    const view = { yaw: HOME, zoom: 1, height: 175, spread: 0, reserve: 66, head: 0, auto: false, ruler: false, unit: 'cm' };
    let queued = false;
    function draw() {
      if (queued) return; queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const tan = Math.tan(camera.fov * Math.PI / 360);
        const free = Math.max(0.6, (h - view.reserve - view.head) / h);
        const framed = Math.max(view.height, FRAME_HEIGHT);
        const needH = framed * (h < 420 ? 1.1 : 1.19) / free,   /* short stages keep less empty margin */
           needW = view.spread ? view.spread * 2 + 105 : 128;
        const dist = Math.max(needH / 2 / tan, needW / 2 / (tan * camera.aspect)) / view.zoom;
        /* Zooming in moves the aim from the shared floor line to this person's chest and face, without a jump. */
        const near = Math.max(0, Math.min(1, (view.zoom - 1) / 0.4));
        const ty = framed * 0.485 * (1 - near) + view.height * Math.min(0.72, 0.48 + Math.max(0, view.zoom - 1) * 0.3) * near;
        camera.position.set(0, ty + 14 / view.zoom, dist); camera.lookAt(0, ty, 0);
        camera.setViewOffset(w, h, 0, (view.reserve - view.head) / 2, w, h);
        camera.updateProjectionMatrix();
        slotA.position.x = -view.spread; slotB.position.x = view.spread;
        standB.visible = !!view.spread;
        slotA.rotation.y = slotB.rotation.y = view.yaw;
        // Keep the height labels inside narrow stages without sliding the ruler into the figure.
        const halfWide = tan * camera.aspect * (dist * view.zoom + 30);
        /* On a small stage the numbers grow and the ruler stands further off, clear of the names. */
        const px = h / 2 / (tan * dist), big = Math.max(1, Math.min(2.1, 2 / px));
        labels.forEach(l => { l.s.scale.set(18 * big, 9 * big, 1); l.s.position.x = -10 * big; });
        Object.keys(scales).forEach(u => { scales[u].visible = u === view.unit; });
        const room = halfWide - 22 * big, nearest = view.spread + 38;
        ruler.visible = view.ruler && (!view.spread || room >= nearest);
        ruler.position.set(-Math.max(nearest, Math.min(view.spread + Math.max(68, 124 / px), room)), 0, -30);
        renderer.render(scene, camera);
        if (onFrame) onFrame();
      });
    }

    /* One finger or mouse turns the figure, two fingers or the wheel zoom. */
    const pointers = new Map(); let drag = null, pinch = 0;
    const clampZoom = z => Math.max(0.7, Math.min(2.4, z));
    const spreadOf = () => { const p = [...pointers.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    canvas.addEventListener('pointerdown', e => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
      if (pointers.size === 2) { pinch = spreadOf(); drag = null; } else drag = { x: e.clientX, yaw: view.yaw };
    });
    canvas.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinch) { const d = spreadOf(); view.zoom = clampZoom(view.zoom * d / pinch); pinch = d; draw(); }
      else if (drag) { view.yaw = drag.yaw + (e.clientX - drag.x) * 0.012; draw(); }
    });
    ['pointerup', 'pointercancel'].forEach(t => canvas.addEventListener(t, e => { pointers.delete(e.pointerId); drag = null; pinch = 0; }));
    canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clampZoom(view.zoom * (e.deltaY < 0 ? 1.08 : 0.92)); draw(); }, { passive: false });
    if (root.ResizeObserver) new ResizeObserver(draw).observe(canvas); else root.addEventListener('resize', draw);
    /* A phone may take the graphics memory back, for instance while another app is open. three.js sets everything up again
       when it returns, but draws nothing by itself. Coming back to the page also draws, because iOS can empty the
       picture without saying so. */
    const lost = () => renderer.getContext().isContextLost(); let whenBack = null;
    canvas.addEventListener('webglcontextrestored', () => { draw(); if (whenBack) whenBack(); });
    const shown = () => { if (!document.hidden) draw(); };
    document.addEventListener('visibilitychange', shown); root.addEventListener('pageshow', shown);
    let last = performance.now();
    (function spin(now) {
      requestAnimationFrame(spin);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0)); last = now || last;
      if (view.auto && !view.hold && !drag && pointers.size === 0 && !document.hidden && canvas.offsetParent) { view.yaw += dt * 0.35; draw(); }
    })(last);

    let anchor = null;

    /* Tape ribbon along a closed or open polyline. */
    function ribbon(pts, width, closed, normalOf) {
      const list = closed ? pts.concat([pts[0]]) : pts, pos = [], uv = [], idx = [];
      let run = 0;
      list.forEach((p, i) => {
        if (i) run += Math.hypot(p[0] - list[i - 1][0], p[1] - list[i - 1][1], p[2] - list[i - 1][2]);
        const n = normalOf;
        pos.push(p[0] - n[0] * width / 2, p[1] - n[1] * width / 2, p[2] - n[2] * width / 2, p[0] + n[0] * width / 2, p[1] + n[1] * width / 2, p[2] + n[2] * width / 2);
        uv.push(run / 20, 0, run / 20, 1);
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tapeTex, side: THREE.DoubleSide }));
    }

    function tapePath(key, shape, presentation) {
      const f = WP.frame(shape, presentation), P = WP.geo.ringPoints;
      const grow = (r, by) => WP.geo.fitRing(r, WP.geo.perimeter(P(r, 72)) + by * Math.PI * 2);
      const torsoIndex = { hip: 2, waist: 3, underbust: 4, chest: presentation === 'female' ? 6 : 5, bust: 5 };
      const ring = pts => ({ pts, closed: true, n: [0, 1, 0] });
      if (torsoIndex[key] !== undefined) return ring(P(grow(f.torso[torsoIndex[key]], 0.9), 72));
      const legKey = f.leg.findIndex(s => s.key === key);
      const leg = key === 'thigh' ? -1 : 1;   /* its name goes on the left, with waist and hips */
      if (legKey >= 0 && f.legRing) { const r = f.legKeys[legKey]; return ring(f.legRing(leg, r.y, r.a * Math.PI * 2 + 0.8 * Math.PI * 2, 48)); }
      if (legKey >= 0) { const r = f.legKeys[legKey]; return ring(P({ y: r.y, a: r.a + 0.8, b: r.b + 0.8, n: 2, cz: r.cz }, 48).map(p => [p[0] + r.x * leg, p[1], p[2]])); }
      const circle = (c, u, v, r) => Array.from({ length: 48 }, (_, i) => { const t = i / 48 * Math.PI * 2; return [0, 1, 2].map(k => c[k] + u[k] * Math.cos(t) * r + v[k] * Math.sin(t) * r); });
      if (key === 'neck' && f.neckRing) return ring(P(grow(f.neckRing(f.y.neck + (f.H * 0.855 - f.y.neck) * 0.7), 0.6), 72));
      if (key === 'neck') return ring(circle([0, f.y.neck + (f.H * 0.87 - f.y.neck) * 0.45, f.cz(f.y.neck, -0.8)], [1, 0, 0], [0, 0, 1], f.neckR + 0.6));
      const armF = { upperArm: 0.28, forearm: 0.6, wrist: 0.98 }[key], ax = f.axis(1);
      const along = (s, out) => [0, 1, 2].map(k => ax.origin[k] + ax.dir[k] * s + ax.u[k] * out);
      if (armF !== undefined && f.armRing) return { pts: f.armRing(1, armF, f.armAt(armF) + 0.7 * Math.PI * 2, 48), closed: true, n: f.armPoint(1, armF).dir };
      if (key === 'armLength' && f.armRing) return { pts: [0, 0.16, 0.32, 0.48, 0.64, 0.8, 1].map(t => { const a = f.armPoint(1, t), r = f.armAt(t) / (Math.PI * 2) + 1; return [0, 1, 2].map(k => a.c[k] + a.u[k] * r); }), closed: false, n: [0, 0, 1] };
      if (armF !== undefined) return { pts: circle(along(armF * f.L, 0), ax.u, ax.v, f.armAt(armF) / (Math.PI * 2) + 0.7), closed: true, n: ax.dir };
      const line = (a, b, n) => ({ pts: [a, b], closed: false, n: n || [1, 0, 0] });
      const hipRing = f.torso[2], front = f.torso[5].cz + f.torso[5].b + 5;
      if (key === 'height') return line([f.sw / 2 + 30, 0, 0], [f.sw / 2 + 30, f.H, 0]);
      if (key === 'inseam') return line([0, 0, 4], [0, f.I, 4]);
      if (key === 'legLength') return line([hipRing.a + 9, 0, 0], [hipRing.a + 4, f.I + 9, 0]);
      if (key === 'torsoLength') return line([0, f.I, front], [0, f.y.neck, front]);
      if (key === 'armLength') return line(along(0, f.upR + 1.5), along(f.L, f.m.wrist / 6 + 1.5), ax.v);
      if ((key === 'shoulder' || key === 'shoulderSlope') && f.shoulderLine) return { pts: f.shoulderLine(0.9), closed: false, n: [0, 0.6, -0.8] };
      if (key === 'shoulder' || key === 'shoulderSlope') return line([-f.sw / 2, f.y.shoulder + 3.5, f.torso[7].cz], [f.sw / 2, f.y.shoulder + 3.5, f.torso[7].cz], [0, 1, 0]);
      if (key === 'backWidth') { const r = f.torso[6], z = r.cz - r.b - 1; return line([-f.m.backWidth / 2, r.y, z], [f.m.backWidth / 2, r.y, z], [0, 1, 0]); }
      return null;
    }

    function screen(point, slot) {
      slot.updateMatrixWorld();
      const v = new THREE.Vector3(point[0], point[1], point[2]).applyMatrix4(slot.matrixWorld).project(camera);
      return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight };
    }

    /* Trim an item picture to what was drawn and centre it, so its longest side is the same for every item. */
    function evenly(source) {
      const from = 480, read = document.createElement('canvas'); read.width = read.height = from;
      const g = read.getContext('2d'); g.drawImage(source, 0, 0, from, from);
      const a = g.getImageData(0, 0, from, from).data;
      let x0 = from, y0 = from, x1 = -1, y1 = -1;
      for (let y = 0; y < from; y++) for (let x = 0; x < from; x++) if (a[(y * from + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < 0) return source.toDataURL('image/png');
      const size = 320, w = x1 - x0 + 1, h = y1 - y0 + 1, k = size * 0.86 / Math.max(w, h);
      const out = document.createElement('canvas'); out.width = out.height = size;
      out.getContext('2d').drawImage(read, x0, y0, w, h, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
      return out.toDataURL('image/png');
    }

    return {
      view, draw, loadFigure, lost,
      /* Called when the graphics memory has come back and the figure is drawn again. */
      onBack(fn) { whenBack = fn; },
      /* The figure turns to face the room once, when the app first opens. */
      intro() {
        if (root.matchMedia && root.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
        const from = HOME - 1.5, began = performance.now();
        let last = view.yaw = from;
        const step = now => {
          if (view.yaw !== last) return;   /* the person has taken hold of the figure */
          const t = Math.min(1, (now - began) / 1400);
          last = view.yaw = from + (HOME - from) * (1 - Math.pow(1 - t, 3));
          draw();
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      },
      setTheme(isLight) { setTheme(isLight); draw(); },
      setBody(parts) { fill(groups.a, parts, plain ? plainMat : skinMat); },
      /* Takes effect the next time a body is drawn. */
      setPlain(on) { plain = on; },
      setCompare(parts, wear) { if (parts) { fill(groups.b, parts, plain ? plainMat : skinMat); fill(groups.bwear, wear || [], clothMat); } else { clear(groups.b); clear(groups.bwear); } },
      setGarments(parts) { fill(groups.wear, parts, clothMat); },
      setTapes(keys, shape, presentation) {
        clear(groups.tape);
        keys.forEach(key => { const path = tapePath(key, shape, presentation); if (path) groups.tape.add(ribbon(path.pts, 1.7, path.closed, path.n)); });
      },
      /* A point on the body where the marker for one measurement sits. */
      anchor(key, shape, presentation) {
        const f = WP.frame(shape, presentation);
        if (key === 'height') return [0, f.H + 3, 0];
        if (key === 'inseam') return [0, f.I * 0.55, 3];
        const path = tapePath(key, shape, presentation);
        if (!path) return null;
        if (key === 'shoulder') return path.pts.reduce((a, b) => (b[0] > a[0] ? b : a));
        if (!path.closed) return path.pts[1];
        /* front, towards the side where its name goes */
        const side = WP.LEFT_TAGS.includes(key) ? -1 : 1;
        return path.pts.reduce((a, b) => (b[0] * side * 0.8 + b[2] > a[0] * side * 0.8 + a[2] ? b : a));
      },
      /* Screen position of a body point, and whether it is round the back. */
      project(point) {
        const p = screen(point, slotA);
        p.far = -point[0] * Math.sin(view.yaw) + point[2] * Math.cos(view.yaw) < -7;
        return p;
      },
      zoom(f) { view.zoom = clampZoom(view.zoom * f); draw(); },
      turn(rad) { view.yaw += rad; draw(); },
      reset() { view.yaw = HOME; view.zoom = 1; draw(); },
      /* PNG of the stage on the backdrop of the current theme. */
      snapshot(done) {
        const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
        const x = out.getContext('2d'), g = x.createRadialGradient(out.width / 2, out.height * 0.45, 0, out.width / 2, out.height * 0.45, Math.max(out.width, out.height) * 0.6);
        const stops = light ? ['#ffffff', '#fbfbfc', '#f4f4f5'] : ['#2e2e33', '#232327', '#1b1b1f'];
        [0, 0.55, 1].forEach((at, i) => g.addColorStop(at, stops[i]));
        x.fillStyle = g; x.fillRect(0, 0, out.width, out.height);
        renderer.render(scene, camera); x.drawImage(canvas, 0, 0);
        out.toBlob(done, 'image/png');
      },
      /* The figure and what it wears, as a binary GLB in metres. */
      exportGLB(done, fail) {
        if (!THREE.GLTFExporter) return fail();
        const out = new THREE.Group(), temp = [];
        [groups.a, groups.wear].forEach(src => src.children.forEach(m => {
          if (m.userData.figure) {   /* a textured figure keeps its picture */
            const geo = m.geometry.clone(), mat = new THREE.MeshStandardMaterial({ map: m.material.map, roughness: 0.75, metalness: 0 });
            temp.push(geo, mat); out.add(new THREE.Mesh(geo, mat)); return;
          }
          const geo = m.geometry.clone(), col = geo.getAttribute('color'), c = new THREE.Color();
          for (let i = 0; i < col.count; i++) { c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).convertSRGBToLinear(); col.setXYZ(i, c.r, c.g, c.b); }
          const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: m.material.map, normalMap: m.material.normalMap, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
          temp.push(geo, mat); out.add(new THREE.Mesh(geo, mat));
        }));
        out.scale.setScalar(0.01); out.updateMatrixWorld(true);
        try { new THREE.GLTFExporter().parse(out, buf => { temp.forEach(x => x.dispose()); done(buf); }, { binary: true }); }
        catch (e) { fail(e); }
      },
      thumbnail(parts, height) {
        if (lost()) return null;   /* nothing would be on it */
        const keep = turn.visible, was = plain, tones = Object.values(skins).map(s => [s, s.uniforms.skinRatio.value.clone()]);
        turn.visible = false; ruler.visible = false; plain = false;
        const g = new THREE.Group(); parts.forEach(p => g.add(toMesh(p, skinMat))); g.rotation.y = -0.3; scene.add(g);
        const ratio = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(200, 320, false);
        const cam = new THREE.PerspectiveCamera(24, 200 / 320, 10, 3000);
        cam.position.set(0, 98, 200 / 2 / Math.tan(12 * Math.PI / 180)); cam.lookAt(0, 93, 0);
        renderer.render(scene, cam);
        const url = canvas.toDataURL('image/png');
        scene.remove(g); clear(g); turn.visible = keep; renderer.setPixelRatio(ratio); plain = was;
        tones.forEach(([s, tone]) => s.uniforms.skinRatio.value.copy(tone));   /* the figure on the stage keeps its own skin colour */
        draw();
        return url;
      },
      /* A picture of one item on its own, framed to fit, on a clear background. */
      itemShot(parts, yaw, pitch) {
        if (lost()) return null;
        const keep = turn.visible, wasRuler = ruler.visible; turn.visible = false; ruler.visible = false;
        const g = new THREE.Group(); parts.forEach(p => g.add(toMesh(p, clothMat))); g.rotation.y = yaw || 0; scene.add(g);
        g.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        const half = Math.max(s.x, s.y, s.z * Math.sin(pitch || 0)) * 0.55, dist = half / Math.tan(10 * Math.PI / 180) + s.z / 2;
        const cam = new THREE.PerspectiveCamera(20, 1, 1, 6000);
        cam.position.set(c.x, c.y + Math.sin(pitch || 0) * dist, c.z + Math.cos(pitch || 0) * dist); cam.lookAt(c);
        const ratio = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(480, 480, false);
        renderer.render(scene, cam);
        const url = evenly(canvas);
        scene.remove(g); clear(g); turn.visible = keep; ruler.visible = wasRuler; renderer.setPixelRatio(ratio);
        draw();
        return url;
      },
      showGLB(buffer, done, fail) {
        if (!THREE.GLTFLoader) return fail(new Error('The GLB loader did not load.'));
        new THREE.GLTFLoader().parse(buffer, '', gltf => {
          clear(groups.glb);
          gltf.scene.scale.setScalar(100);
          gltf.scene.traverse(o => {
            if (!o.isMesh) return;
            o.frustumCulled = false;
            // glTF lights in linear space. Encode this model's output to sRGB without altering the mannequin's materials.
            [].concat(o.material).forEach(m => {
              m.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>', 'gl_FragColor = LinearTosRGB(gl_FragColor);'); };
              m.customProgramCacheKey = () => 'glb-srgb';
              m.metalness = Math.min(m.metalness, 0.2);
            });
          });
          groups.glb.add(gltf.scene); groups.a.visible = groups.wear.visible = groups.tape.visible = false;
          draw(); done();
        }, fail);
      },
      hideGLB() { groups.glb.children.slice().forEach(c => groups.glb.remove(c)); groups.a.visible = groups.wear.visible = groups.tape.visible = true; draw(); },
      morphGLB(values) {
        groups.glb.traverse(o => {
          if (!o.morphTargetDictionary) return;
          Object.keys(values).forEach(n => { const i = o.morphTargetDictionary[n]; if (i !== undefined) o.morphTargetInfluences[i] = values[n]; });
        });
        draw();
      }
    };
  };
})(window);
