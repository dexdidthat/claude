// Cover art for every game (public/img/daily/<game>.jpg): a little staged scene in the game's own
// cartoon style, built from the real characters and props (A.stage3d) and rendered once.
// Run it with: node tools/keyart/render.js   (starts the game in a browser, injects this file, saves the JPGs)
(() => {
  const S = window.A.stage3d;
  const { THREE, toon, outlined, makeNoodle, animateNoodle, makeBlob, animateBlob, props, gradient, INK } = S;
  const W = 1920, H = 1080, SS = 2; // supersampled 2×, then scaled down

  // ---------- small helpers ----------
  const at = (o, x, y, z, s) => { o.position.set(x, y, z); if (s != null) (Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s)); return o; };
  const C = c => new THREE.Color(c);
  const hex = c => '#' + C(c).getHexString();
  const mix = (a, b, k) => '#' + C(a).lerp(C(b), k).getHexString();
  const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
  const SPH = new THREE.SphereGeometry(1, 32, 20);
  function canvas(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const FONT = '"Bricolage Grotesque", system-ui, sans-serif';
  function shadows(o) { o.traverse(m => { if (m.isMesh && !m.material.isMeshBasicMaterial) { m.castShadow = true; m.receiveShadow = true; } }); return o; }

  // ---------- the set: a sunburst backdrop, a round stage, lights, floating confetti ----------
  // pal: { a: main colour, b: second colour, bg: backdrop dark, floor: stage top, rim: back light }
  function setStage(pal, opt = {}) {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(C(pal.bg).multiplyScalar(0.85), 30, 52);
    const fx = opt.focus ? opt.focus[0] : 0.62, fy = opt.focus ? opt.focus[1] : 0.42;
    // Backdrop: deep colour, soft sunburst rays from behind the subject, a glow, halftone dots at the edges
    const back = canvas(2048, 1152, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, mix(pal.bg, '#000', 0.25)); g.addColorStop(1, hex(pal.bg));
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const cx = w * fx, cy = h * fy;
      if (!opt.noRays) {
        x.save(); x.translate(cx, cy);
        const n = 28;
        for (let i = 0; i < n; i++) {
          x.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0)';
          x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 2600, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2); x.closePath(); x.fill();
        }
        x.restore();
      }
      const glow = x.createRadialGradient(cx, cy, 0, cx, cy, h * 0.9);
      glow.addColorStop(0, hex(pal.glow || pal.a) + '88'); glow.addColorStop(0.45, hex(pal.glow || pal.a) + '22'); glow.addColorStop(1, hex(pal.glow || pal.a) + '00');
      x.fillStyle = glow; x.fillRect(0, 0, w, h);
      if (opt.stars) {
        let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 420; i++) { const a = r() * 0.8 + 0.2, rr = r() < 0.06 ? 2.6 : r() * 1.4 + 0.4; x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(r() * w, r() * h * 0.8, rr, 0, 7); x.fill(); }
      }
      // halftone in the corners
      x.fillStyle = 'rgba(255,255,255,0.05)';
      for (let yy = 0; yy < h; yy += 22) for (let xx = 0; xx < w; xx += 22) {
        const d = Math.hypot((xx - cx) / w, (yy - cy) / h);
        const r = Math.max(0, (d - 0.38) * 14);
        if (r > 0.4) { x.beginPath(); x.arc(xx + (yy / 22 % 2) * 11, yy, Math.min(r, 7), 0, 7); x.fill(); }
      }
      if (opt.paintBack) opt.paintBack(x, w, h);
    });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(64, 36), basic(0xffffff, { map: back, depthWrite: false, fog: false }));
    bd.position.set(0, 7, -22); bd.renderOrder = -10;
    scene.add(bd);

    // The stage: a fat round platform, a gold lip with bulbs
    if (!opt.noStage) {
      const R = opt.stageR || 9;
      const top = canvas(1024, 1024, (x, w, h) => {
        x.fillStyle = hex(pal.floor); x.fillRect(0, 0, w, h);
        for (let i = 9; i > 0; i--) { x.strokeStyle = `rgba(255,255,255,${i % 2 ? 0.05 : 0.0})`; x.lineWidth = 46; x.beginPath(); x.arc(512, 512, i * 54, 0, 7); x.stroke(); }
        const sp = x.createRadialGradient(512, 512, 0, 512, 512, 512); sp.addColorStop(0, 'rgba(255,255,255,.22)'); sp.addColorStop(0.55, 'rgba(255,255,255,.05)'); sp.addColorStop(1, 'rgba(0,0,0,.25)');
        x.fillStyle = sp; x.fillRect(0, 0, w, h);
      });
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.15, 0.7, 96), [
        new THREE.MeshToonMaterial({ color: C(pal.floor).multiplyScalar(0.55), gradientMap: gradient }),
        new THREE.MeshToonMaterial({ map: top, gradientMap: gradient }),
        new THREE.MeshToonMaterial({ color: 0x111111, gradientMap: gradient }),
      ]);
      plat.position.y = -0.35; plat.receiveShadow = true; scene.add(plat);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.13, 10, 120), toon(0xf2c14e)); lip.rotation.x = Math.PI / 2; lip.position.y = 0.0; scene.add(lip);
      const inkLip = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.17, 10, 120), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); inkLip.rotation.x = Math.PI / 2; scene.add(inkLip);
      for (let i = 0; i < 64; i++) {
        const a = i / 64 * Math.PI * 2;
        const bulb = new THREE.Mesh(SPH, basic(0xfff2c0)); bulb.scale.setScalar(0.085);
        bulb.position.set(Math.cos(a) * (R + 0.16), -0.35, Math.sin(a) * (R + 0.16)); scene.add(bulb);
      }
      // a floor beyond the stage, fading into the backdrop
      const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshToonMaterial({ color: C(pal.bg).multiplyScalar(0.7), gradientMap: gradient }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.7; floor.receiveShadow = true; scene.add(floor);
    }

    // Light: like the game's stage, with a coloured back light for a bright edge
    scene.add(new THREE.HemisphereLight(0xffffff, C(pal.bg).lerp(C(0xffffff), 0.5), 1.45));
    const key = new THREE.DirectionalLight(0xfff4e2, 2.3); key.position.set(5, 12, 9);
    key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    scene.add(key);
    const rim = new THREE.DirectionalLight(C(pal.rim || pal.a).lerp(C(0xffffff), 0.35), 1.6); rim.position.set(-6, 6, -8); scene.add(rim);
    const fill = new THREE.PointLight(C(pal.b), 30, 30, 1.6); fill.position.set(-8, 4, 6); scene.add(fill);
    return scene;
  }

  // Confetti and sparkles floating in the air, in front and behind
  function confetti(scene, colors, n = 60, box = [[-12, 12], [1, 11], [-8, 5]], seed = 3) {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const shapes = [new THREE.BoxGeometry(0.34, 0.2, 0.04), new THREE.CircleGeometry(0.16, 16), new THREE.TorusGeometry(0.13, 0.05, 6, 16)];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(shapes[i % 3], toon(colors[i % colors.length]));
      m.material = m.material.clone(); m.material.side = THREE.DoubleSide;
      m.position.set(box[0][0] + r() * (box[0][1] - box[0][0]), box[1][0] + r() * (box[1][1] - box[1][0]), box[2][0] + r() * (box[2][1] - box[2][0]));
      m.rotation.set(r() * 6, r() * 6, r() * 6);
      const k = 0.8 + r() * 0.9; m.scale.setScalar(k);
      scene.add(m);
    }
  }
  function sparkle(scene, x, y, z, s = 0.5, color = 0xffffff) {
    const shape = new THREE.Shape(); const n = 4;
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.22 : 1; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; i ? shape.lineTo(px, py) : shape.moveTo(px, py); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), basic(color));
    at(m, x, y, z, s); scene.add(m); return m;
  }

  // ---------- characters ----------
  // A character in a pose. look: the usual look options. pose: { arms: [[x,y,z] left hand, [x,y,z] right hand] in the
  // character's own units (shoulders at about y 2.2), walk: stride angle, hop: height off the floor, cheer: arms up }
  function guy(color, look, o = {}) {
    const b = makeNoodle(color, { shape: 'round', eyes: 'big', mouth: 'smile', teeth: 'none', hat: 'none', face: 'none', shoes: 'sneakers', ...look });
    const u = b.userData;
    u.phase = 0; u.blinkAt = 99;
    if (o.walk) { u.walk = 1; u.stride = o.walk; }
    animateNoodle(b, 0.3);
    if (o.cheer) u.pose(0.3, 0, true);
    u.walk = 0;
    if (o.walk) { u.legPose(0, Math.sin(o.walk) * 0.5, Math.max(0, -Math.cos(o.walk)) * 0.6); u.legPose(1, -Math.sin(o.walk) * 0.5, Math.max(0, Math.cos(o.walk)) * 0.6); }
    if (o.arms) o.arms.forEach((p, i) => p && reach(b, i, p, o.elbow && o.elbow[i]));
    if (o.sit) { u.legPose(0, 0, 0, true); u.legPose(1, 0, 0, true); }
    u.body.position.y = 0; u.body.rotation.set(o.tilt || 0, 0, o.lean || 0);
    u.body.scale.setScalar(S.NOODLE_SCALE);
    if (o.hop) { b.position.y += o.hop; u.shadow.position.y = -o.hop + 0.01; u.shadow.scale.multiplyScalar(Math.max(0.4, 1 - o.hop * 0.15)); }
    u.eyes.scale.y = 1;
    if (o.head) { u.head.rotation.set(o.head[0] || 0, o.head[1] || 0, o.head[2] || 0); }
    return shadows(b);
  }
  // Put a hand somewhere: bend the arm through a bowed elbow
  function reach(b, i, p, elbow) {
    const u = b.userData, s = i ? 1 : -1, sh = u.shoulder;
    const from = [s * sh[0], sh[1], 0];
    const mid = elbow || [(from[0] + p[0]) / 2 + s * 0.25, (from[1] + p[1]) / 2 - 0.1, (from[2] + p[2]) / 2 + 0.05];
    u.arms[i].userData.set([from, mid, p]);
    u.hands[i].position.set(p[0], p[1] + 0.02, p[2] + 0.02);
    u.hands[i].rotation.set(0, 0, s * 0.2);
  }
  // Hold something in a hand: it's placed in the character's body space at that hand
  function hold(b, i, obj, off = [0, 0, 0]) {
    const h = b.userData.hands[i];
    obj.position.set(h.position.x + off[0], h.position.y + off[1], h.position.z + off[2]);
    h.parent.add(obj);
    return shadows(obj);
  }

  // ---------- render ----------
  let R = null;
  function renderer() {
    if (R) return R;
    R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(1); R.setSize(W * SS, H * SS, false);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.outputColorSpace = THREE.SRGBColorSpace;
    return R;
  }
  function finish(scene, cam, post) {
    const r = renderer();
    cam.aspect = W / H; cam.updateProjectionMatrix();
    r.render(scene, cam);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const x = out.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(r.domElement, 0, 0, W, H);
    // a soft vignette
    const v = x.createRadialGradient(W * 0.55, H * 0.45, H * 0.35, W * 0.55, H * 0.5, H * 1.15);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
    if (post) post(x, W, H);
    return out.toDataURL('image/jpeg', 0.9);
  }
  const camera = (pos, look, fov = 30) => { const c = new THREE.PerspectiveCamera(fov, W / H, 0.1, 200); c.position.set(...pos); c.lookAt(...look); return c; };
  // A game's own prop, out of the intro, at a size and place
  function prop(id, t, s, x, y, z, ry = 0) {
    const p = props[id];
    p.visible = true; p.userData.tick && p.userData.tick(t);
    p.scale.setScalar(s); p.position.set(x, y, z); p.rotation.y = ry;
    return shadows(p);
  }

  const SCENES = {};

  // ---------- Track Record: the coaster rides the chart, someone draws the rest of the track with a giant pencil ----------
  SCENES.drawline = () => {
    const pal = { a: 0xff5c7a, b: 0x7a5cff, bg: 0x2a1748, floor: 0x3b2466, glow: 0xff5c7a };
    const scene = setStage(pal, { stars: true, focus: [0.58, 0.4], paintBack: (x, w, h) => {
      // a chart grid on the back wall
      x.strokeStyle = 'rgba(255,255,255,0.07)'; x.lineWidth = 3;
      for (let i = 0; i < w; i += 96) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
      for (let j = 0; j < h; j += 96) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
      x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(w * 0.83, h * 0.17, 60, 0, 7); x.fill();
    } });
    scene.add(prop('drawline', 2.25, 1.55, 1.2, 1.1, -1.2, -0.25));
    // the artist, on a ladder of confidence, holding a giant pencil to the end of the line
    const artist = guy(0x2ec4b6, { eyes: 'happy', mouth: 'grin', hat: 'cap', shape: 'tall' }, { arms: [[-0.6, 2.6, 0.7], [0.75, 3.4, 0.6]], head: [0.1, 0.4, 0] });
    at(artist, 7.0, 0, 3.4, 1.35); artist.rotation.y = -0.75; scene.add(artist);
    const pencil = new THREE.Group();
    pencil.add(outlined(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 6), 0xffd23f, 0.06));
    pencil.add(at(outlined(new THREE.ConeGeometry(0.16, 0.5, 6), 0xf4d7b8, 0.06), 0, -1.55, 0));
    pencil.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), basic(INK)), 0, -1.75, 0));
    pencil.add(at(outlined(new THREE.CylinderGeometry(0.17, 0.17, 0.25, 12), 0xc9d2de, 0.06), 0, 1.4, 0));
    pencil.add(at(outlined(new THREE.CylinderGeometry(0.17, 0.17, 0.35, 12), 0xff8fb1, 0.06), 0, 1.7, 0));
    pencil.rotation.set(0.3, 0, 0.75);
    hold(artist, 1, pencil, [0.1, 0, 0.1]);
    // the dashed "your guess" line, from the end of the track to the pencil's tip
    scene.updateMatrixWorld(true);
    const tip = pencil.localToWorld(new THREE.Vector3(0, -1.8, 0));
    const curve = new THREE.CatmullRomCurve3([[6.2, 3.0, -1.2], [7.0, 4.4, -0.6], [7.9, 3.2, 0.4], tip.toArray()].map(p => new THREE.Vector3(...p)));
    for (let i = 0; i < 12; i++) {
      const a = curve.getPoint(i / 12), b2 = curve.getPoint((i + 0.55) / 12);
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, a.distanceTo(b2), 8), basic(0xffd23f));
      seg.position.copy(a).lerp(b2, 0.5); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b2.clone().sub(a).normalize());
      scene.add(seg);
    }
    sparkle(scene, tip.x - 0.2, tip.y + 0.5, tip.z + 0.3, 0.4, 0xffe27a);
    // a rider who's very into it
    const fan = guy(0xffb627, { eyes: 'stars', mouth: 'open', hat: 'party', shape: 'squish' }, { cheer: true });
    at(fan, -6.2, 0, 3.6, 1.35); fan.rotation.y = 0.55; scene.add(fan);
    confetti(scene, [0xff5c7a, 0xffd23f, 0x2ec4b6, 0xb56cff], 50);
    [[-9, 8, -4, 0.5], [3, 9.5, -6, 0.35], [10, 8, -3, 0.45], [-2, 10.5, -8, 0.3]].forEach(p => sparkle(scene, ...p, 0xfff2c0));
    return finish(scene, camera([0.5, 4.6, 20], [0.8, 3.6, 0], 34));
  };

  // ---------- Odd One Out: a crowd of the same face, one is different, a detective spots it ----------
  SCENES.oddone = () => {
    const pal = { a: 0xff9fbd, b: 0xffd23f, bg: 0x3a1638, floor: 0x5a2350, glow: 0xffd23f };
    const scene = setStage(pal, { focus: [0.62, 0.45], noStage: false });
    const same = { shape: 'round', eyes: 'dots', mouth: 'smile', teeth: 'none', hat: 'none', face: 'none', shoes: 'bare' };
    let n = 0;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 9 - (row % 2); i++) {
        const x = -7.2 + i * 1.8 + (row % 2) * 0.9 + 2.4, z = -1.6 - row * 1.5, y = row * 1.25;
        const odd = row === 0 && i === 5;
        const bl = makeBlob(odd ? 0xffd23f : 0xffd23f, odd ? { ...same, eyes: 'googly', mouth: 'tongue', hat: 'antenna' } : same);
        bl.userData.phase = 0; animateBlob(bl, n * 0.37); bl.userData.eyes.scale.y = 1;
        at(bl, x, y, z, 0.95); bl.rotation.y = Math.sin(n * 1.7) * 0.25;
        scene.add(shadows(bl)); n++;
        if (odd) {
          // a ring of light around the odd one
          const glow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), basic(0xfff6c8, { transparent: true, opacity: 0.55, depthWrite: false })); glow.position.set(x, y + 1.05, z - 0.75); scene.add(glow);
          sparkle(scene, x + 1.4, y + 2.4, z + 0.6, 0.5); sparkle(scene, x - 1.3, y + 2.5, z + 0.4, 0.32); sparkle(scene, x + 1.6, y + 0.4, z + 0.8, 0.25);
        }
      }
    }
    // risers under the back rows
    for (let row = 1; row < 5; row++) { const st = new THREE.Mesh(new THREE.BoxGeometry(18, row * 1.25, 1.5), toon(mix(0x5a2350, 0x000000, 0.1 * row))); st.position.set(2.4, row * 0.625, -1.6 - row * 1.5); st.receiveShadow = true; scene.add(st); }
    // the detective, magnifying glass up
    const det = guy(0xff5a5f, { eyes: 'big', mouth: 'shocked', hat: 'tophat', face: 'monocle', shape: 'bean' }, { arms: [[-0.7, 1.6, 0.3], [0.55, 3.2, 0.9]], head: [0, -0.35, 0] });
    at(det, -6.6, 0, 4.2, 1.45); det.rotation.y = 0.8; scene.add(det);
    const glass = new THREE.Group();
    glass.add(outlined(new THREE.TorusGeometry(0.55, 0.09, 10, 40), 0x3b3a48, 0.08));
    glass.add(new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
    glass.add(at(outlined(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 10), 0x7a4a2a, 0.08), 0, -1.05, 0));
    glass.rotation.set(0, -0.6, -0.3);
    hold(det, 1, glass, [0, 0.75, 0]);
    confetti(scene, [0xff9fbd, 0xffd23f, 0xffffff], 30, [[-12, 12], [6, 12], [-6, 4]]);
    return finish(scene, camera([0, 5.0, 20], [0.4, 3.4, 0], 34));
  };

  // ---------- Niche: a saucer beams one bold answer-giver up into the night, the others gawp ----------
  SCENES.niche = () => {
    const pal = { a: 0x4de1ff, b: 0x7a5cff, bg: 0x0d1638, floor: 0x1d2a5a, glow: 0x4de1ff };
    const scene = setStage(pal, { stars: true, noRays: true, focus: [0.6, 0.35], paintBack: (x, w, h) => {
      // a ringed planet and a moon in the sky
      x.fillStyle = '#ffb36b'; x.beginPath(); x.arc(w * 0.16, h * 0.22, 90, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,220,170,.8)'; x.lineWidth = 12; x.beginPath(); x.ellipse(w * 0.16, h * 0.22, 170, 38, -0.3, 0, 7); x.stroke();
      x.fillStyle = '#e8ecff'; x.beginPath(); x.arc(w * 0.9, h * 0.6, 46, 0, 7); x.fill();
    } });
    const p = props.niche; p.userData.tick(0.4);
    const ship = p.children[0]; // the saucer, on its own (no Earth)
    p.remove(ship); ship.position.set(2.2, 9.2, -1); ship.scale.setScalar(2.1); ship.rotation.z = -0.08;
    ship.children.forEach(m => { if (m.isMesh && m.material.isMeshBasicMaterial) m.visible = true; });
    ship.children.forEach(m => { if (m.geometry && m.geometry.type === 'ConeGeometry') m.visible = false; });
    scene.add(shadows(ship));
    const light = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 4.2, 9.2, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.13, side: THREE.FrontSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    light.position.set(2.2, 4.4, -1); scene.add(light);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), basic(0x7dffb0, { transparent: true, opacity: 0.35, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(2.2, 0.02, -1); scene.add(pool);
    const flier = guy(0xffb627, { eyes: 'stars', mouth: 'grin', hat: 'propeller', shape: 'round' }, { cheer: true, hop: 3.6, head: [-0.2, 0, 0.1] });
    at(flier, 2.2, flier.position.y, -1, 1.35); flier.rotation.z = 0.12; scene.add(flier);
    const a = guy(0xff7ac6, { eyes: 'big', mouth: 'shocked', hat: 'bow', shape: 'squish' }, { arms: [[-0.6, 1.4, 0.4], [0.5, 3.9, 0.8]], head: [-0.35, 0.3, 0] });
    at(a, -5.6, 0, 3.4, 1.4); a.rotation.y = 0.5; scene.add(a);
    const b = guy(0x2ec4b6, { eyes: 'googly', mouth: 'open', hat: 'beanie', shape: 'tall' }, { arms: [[-0.4, 2.9, 0.9], [0.4, 2.9, 0.9]], head: [-0.3, -0.4, 0] });
    at(b, 7.6, 0, 3.0, 1.4); b.rotation.y = -0.65; scene.add(b);
    for (const [x, y, z, s] of [[-9, 9, -6, 0.5], [6.5, 11, -5, 0.4], [-3, 12, -8, 0.32], [9.5, 6.5, -4, 0.35]]) sparkle(scene, x, y, z, s, 0xbff6ff);
    return finish(scene, camera([0, 4.6, 21], [1, 5.0, 0], 36));
  };

  // ---------- more helpers: signs, notes, question marks, a car ----------
  // A flat sign with words on it (a card, a paddle face, a placard)
  function sign(w, h, paint, frame = 0xffffff, k = 0.04) {
    const g = new THREE.Group();
    g.add(outlined(new THREE.BoxGeometry(w, h, 0.08), frame, k));
    const tex = canvas(Math.round(w * 200), Math.round(h * 200), paint);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.94), basic(0xffffff, { map: tex, transparent: true, alphaTest: 0.02 }));
    face.position.z = 0.05; g.add(face);
    return g;
  }
  function words(x, w, h, text, color, size, y = h / 2, weight = 900) {
    x.fillStyle = color; x.font = `${weight} ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, y);
  }
  function note(color, k = 1) {
    const g = new THREE.Group();
    const head = outlined(SPH, color, 0.08); head.scale.set(0.34, 0.26, 0.26); head.rotation.z = 0.4; g.add(head);
    g.add(at(outlined(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), color, 0.15), 0.28, 0.6, 0));
    const flag = outlined(new THREE.BoxGeometry(0.42, 0.14, 0.08), color, 0.12); flag.rotation.z = -0.5; g.add(at(flag, 0.44, 1.08, 0));
    g.scale.setScalar(k); return g;
  }
  function question(color = 0xffffff, k = 1, ch = '?') {
    // a chunky glyph: ink outline, the colour, a little shine; a thin slab so it has a side
    const tex = canvas(512, 512, (x, w, h) => {
      x.font = `900 440px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineJoin = 'round'; x.strokeStyle = '#1d1a2e'; x.lineWidth = 44; x.strokeText(ch, w / 2, h * 0.54);
      x.fillStyle = hex(color); x.fillText(ch, w / 2, h * 0.54);
      x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, 0, w * 0.45, h * 0.5); x.restore();
    });
    const q = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), basic(0xffffff, { map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
    q.add(m);
    for (let i = 1; i <= 4; i++) { const b = m.clone(); b.material = basic(0x1d1a2e, { map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }); b.position.z = -0.025 * i; q.add(b); }
    q.scale.setScalar(k); return q;
  }
  function roundBox(w, h, d, r) {
    const sh = new THREE.Shape(), x = -w / 2, y = -h / 2;
    sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: r * 0.5, bevelSize: r * 0.5, bevelSegments: 4, curveSegments: 8 });
    geo.translate(0, 0, -d / 2); return geo;
  }
  function car(color) {
    const g = new THREE.Group();
    g.add(at(outlined(roundBox(4.2, 0.9, 1.7, 0.3), color, 0.03), 0, 0.85, 0));
    g.add(at(outlined(roundBox(2.3, 0.85, 1.5, 0.3), color, 0.035), -0.25, 1.65, 0));
    for (const z of [-0.8, 0.8]) { const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), basic(0x9fd8ff)); win.position.set(-0.25, 1.68, Math.sign(z) * 0.93); if (z < 0) win.rotation.y = Math.PI; g.add(win); }
    const wind = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.55), basic(0xbfe6ff)); wind.position.set(1.02, 1.66, 0); wind.rotation.set(0, Math.PI / 2, 0); g.add(wind);
    for (const [x, z] of [[-1.35, 0.9], [1.35, 0.9], [-1.35, -0.9], [1.35, -0.9]]) {
      const tyre = outlined(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 28), 0x23222c, 0.05); tyre.rotation.x = Math.PI / 2; g.add(at(tyre, x, 0.48, z));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 20), toon(0xd8dde6)); hub.rotation.x = Math.PI / 2; g.add(at(hub, x, 0.48, z));
    }
    for (const z of [-0.55, 0.55]) { g.add(at(new THREE.Mesh(SPH, basic(0xfff4c2)), 2.14, 0.95, z, [0.06, 0.16, 0.2])); g.add(at(new THREE.Mesh(SPH, basic(0xff4d5e)), -2.14, 0.95, z, [0.06, 0.12, 0.2])); }
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.12, 1.75), toon(C(color).multiplyScalar(0.7))), 0, 0.5, 0));
    return shadows(g);
  }
  function headband(b, paint, color = 0xff5d8f) {
    // A headband with a card clipped to the front, on a character's head
    const head = b.userData.head;
    const band = outlined(new THREE.TorusGeometry(0.96, 0.05, 10, 48), 0xff5d8f, 0.06); band.rotation.x = Math.PI / 2 - 0.18; band.position.y = 0.32; head.add(band);
    const card = sign(1.35, 1.85, paint, 0xfffdf7, 0.05); card.position.set(0, 1.3, 0.72); card.rotation.x = -0.12; head.add(card);
    head.add(at(outlined(new THREE.BoxGeometry(0.3, 0.2, 0.12), 0x2b2b33, 0.12), 0, 0.38, 0.95));
    return card;
  }
  const cardPaint = (bg, text, sub) => (x, w, h) => {
    x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, 24); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 12; for (let i = -h; i < w + h; i += 36) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i - h, h); x.stroke(); }
    x.fillStyle = '#fffdf7'; x.beginPath(); x.roundRect(w * 0.08, h * 0.3, w * 0.84, h * 0.42, 18); x.fill();
    let size = text.length <= 2 ? 150 : 64; x.font = `900 ${size}px ${FONT}`; while (x.measureText(text).width > w * 0.74) { size -= 2; x.font = `900 ${size}px ${FONT}`; }
    words(x, w, h, text, '#1d1a2e', size, h * 0.51);
    if (sub) words(x, w, h, sub, '#fffdf7', 22, h * 0.15, 800);
  };

  // ---------- Ballpark: a giant jar of gumballs. How many? One squints, one's sure ----------
  SCENES.ballpark = () => {
    const pal = { a: 0xf2c14e, b: 0xff5c7a, bg: 0x1f2a4a, floor: 0x2f4a7a, glow: 0xf2c14e };
    const scene = setStage(pal, { focus: [0.55, 0.4] });
    const jar = prop('ballpark', 0, 1.75, 0.6, 0, -0.6, 0.3);
    jar.children.filter(c => c.type === 'Group' && c.position.x > 2).forEach(q => { q.visible = false; });
    scene.add(jar);
    const q = question(0xffffff, 1.5); at(q, 3.8, 8.4, -0.4); q.rotation.z = -0.12; scene.add(q);
    const squint = guy(0x5cd65c, { eyes: 'sleepy', mouth: 'flat', hat: 'cap', face: 'specs', shape: 'bean' }, { arms: [[-0.5, 1.5, 0.4], [0.3, 2.95, 0.75]], head: [0.1, 0.45, 0.12], lean: -0.1 });
    at(squint, -5.2, 0, 3.0, 1.45); squint.rotation.y = 0.75; scene.add(squint);
    const sure = guy(0xff5a5f, { eyes: 'wink', mouth: 'grin', hat: 'party', shape: 'round' }, { arms: [[-0.85, 3.0, 0.6], [0.85, 3.0, 0.6]] });
    at(sure, 6.6, 0, 3.0, 1.45); sure.rotation.y = -0.5; scene.add(sure);
    const card = sign(2.6, 1.5, (x, w, h) => { x.fillStyle = '#fffdf7'; x.fillRect(0, 0, w, h); words(x, w, h, '1,000?', '#1d1a2e', 150, h * 0.55); });
    card.rotation.y = 0; hold(sure, 0, card, [0.85, 0.45, 0.15]);
    confetti(scene, [0xff5c7a, 0x5b8cff, 0x34c3a0, 0xf2c14e, 0xb88cff], 46);
    return finish(scene, camera([0, 5.0, 21], [0.6, 4.2, 0], 36));
  };

  // ---------- Clout: two towers of numbers. The winner on top of the tall one, the loser sulks on the short one ----------
  SCENES.clout = () => {
    const pal = { a: 0xff2e88, b: 0x2ee6d6, bg: 0x2a0f3a, floor: 0x4a1a5a, glow: 0xff2e88 };
    const scene = setStage(pal, { focus: [0.6, 0.35] });
    const tower = (x, h, color, label, up) => {
      const g = new THREE.Group();
      g.add(at(outlined(roundBox(3, h, 3, 0.2), color, 0.025), 0, h / 2, 0));
      const plate = sign(2.5, 1.1, (c, w, hh) => { c.fillStyle = '#1d1a2e'; c.fillRect(0, 0, w, hh); words(c, w, hh, label, '#fff6d8', 150, hh * 0.55); }, 0x1d1a2e);
      plate.position.set(0, Math.min(h - 0.9, 1.6), 1.7); g.add(plate);
      const arrow = outlined(new THREE.ConeGeometry(0.75, 1.1, 4), up ? 0x7dffb0 : 0xff4d6d, 0.06); arrow.rotation.z = up ? 0 : Math.PI; arrow.rotation.y = Math.PI / 4;
      g.add(at(arrow, up ? -2.2 : 2.2, h - 0.5, 1.2));
      g.position.x = x; scene.add(shadows(g)); return g;
    };
    tower(-3.4, 2.2, 0xff2e88, '20K', false);
    tower(3.2, 6.2, 0x2ee6d6, '155K', true);
    const champ = guy(0xffb627, { eyes: 'stars', mouth: 'grin', hat: 'crown', shape: 'round' }, { cheer: true, hop: 0.4 });
    at(champ, 3.2, 6.2 + 0.4, 0.2, 1.35); champ.rotation.y = -0.25; scene.add(champ);
    const sulk = guy(0x4d8bff, { eyes: 'sleepy', mouth: 'flat', hat: 'beanie', shape: 'squish' }, { sit: true, arms: [[-0.45, 1.15, 0.75], [0.45, 1.15, 0.75]], head: [0.25, 0.25, 0] });
    at(sulk, -3.4, 2.2 + 0.2, 0.9, 1.35); sulk.rotation.y = 0.4; sulk.userData.shadow.visible = false; scene.add(sulk);
    const vs = sign(1.4, 1.4, (x, w, h) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); words(x, w, h, 'VS', '#1d1a2e', 120, h * 0.54); }, 0xffffff, 0.0);
    vs.children[0].visible = false; at(vs, -0.1, 5.2, 0.8); scene.add(vs);
    confetti(scene, [0x2ee6d6, 0xffd23f, 0xff2e88, 0xffffff], 50, [[-12, 12], [3, 12], [-8, 4]]);
    return finish(scene, camera([0, 5.2, 21.5], [0, 4.4, 0], 36));
  };

  // ---------- On The Dot: the big stopwatch, a glowing light, someone holding the button just so ----------
  SCENES.clock = () => {
    const pal = { a: 0x9b8cff, b: 0xffd23f, bg: 0x1d1640, floor: 0x33286a, glow: 0x9b8cff };
    const scene = setStage(pal, { focus: [0.56, 0.36] });
    scene.add(prop('clock', 0.9, 1.85, 0.8, 6.6, -2.4, -0.15));
    // the light that was on, glowing
    const orb = new THREE.Mesh(SPH, basic(0xfff1b0)); at(orb, -4.6, 7.4, -2.2, 0.75); scene.add(orb);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), basic(0xffe27a, { transparent: true, opacity: 0.28, depthWrite: false })); at(halo, -4.6, 7.4, -2.6); scene.add(halo);
    const halo2 = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), basic(0xffe27a, { transparent: true, opacity: 0.35, depthWrite: false })); at(halo2, -4.6, 7.4, -2.5); scene.add(halo2);
    // the button on its pedestal
    const ped = new THREE.Group();
    ped.add(at(outlined(new THREE.CylinderGeometry(0.9, 1.1, 2.2, 32), 0x3b3a48, 0.04), 0, 1.1, 0));
    ped.add(at(outlined(new THREE.CylinderGeometry(1.05, 1.05, 0.25, 32), 0xd8d2ff, 0.05), 0, 2.3, 0));
    const dome = outlined(new THREE.SphereGeometry(0.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0xff5d8f, 0.05); dome.scale.y = 0.6; ped.add(at(dome, 0, 2.4, 0));
    ped.scale.set(1, 0.62, 1); at(ped, 5.6, 0, 3.0); scene.add(shadows(ped));
    const presser = guy(0xff7ac6, { eyes: 'happy', mouth: 'flat', hat: 'headphones', shape: 'round' }, { arms: [[-0.2, 1.3, 1.05], [0.2, 1.3, 1.05]], tilt: 0.32, head: [0.1, 0, 0] });
    at(presser, 3.6, 0, 3.0, 1.4); presser.rotation.y = 1.05; scene.add(presser);
    const watcher = guy(0x2ec4b6, { eyes: 'big', mouth: 'shocked', hat: 'none', face: 'specs', shape: 'tall' }, { arms: [[-0.15, 2.95, 0.75], [0.15, 2.85, 0.75]], head: [0, 0.3, 0] });
    at(watcher, -6.4, 0, 3.2, 1.4); watcher.rotation.y = 0.6; scene.add(watcher);
    for (const [x, y, z, s2] of [[-8.6, 9, -3, 0.45], [7, 10.5, -5, 0.4], [-1.5, 11, -6, 0.3]]) sparkle(scene, x, y, z, s2, 0xfff1b0);
    return finish(scene, camera([0, 5.0, 21.5], [0, 4.8, 0], 36));
  };

  // ---------- Going Once: a shiny car on the turntable, the auctioneer's gavel up, paddles in the air ----------
  SCENES.gavel = () => {
    const pal = { a: 0xe0b04a, b: 0xff5d8f, bg: 0x12261e, floor: 0x1f4434, glow: 0xe0b04a };
    const scene = setStage(pal, { focus: [0.5, 0.38] });
    const turn = outlined(new THREE.CylinderGeometry(4.4, 4.6, 0.5, 64), 0x2b2b33, 0.02); at(turn, 0.4, 0.25, -1.4); scene.add(shadows(turn));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.08, 8, 96), basic(0xffe27a)); ring.rotation.x = Math.PI / 2; at(ring, 0.4, 0.5, -1.4); scene.add(ring);
    const c = car(0xff4d5e); at(c, 0.4, 0.5, -1.4, 1.35); c.rotation.y = -0.45; scene.add(c);
    sparkle(scene, 3.4, 3.7, 0.2, 0.5); sparkle(scene, -2.6, 3.9, -0.3, 0.35); sparkle(scene, 1.6, 4.3, 0.8, 0.28);
    // the auctioneer at the lectern
    const lec = new THREE.Group();
    lec.add(at(outlined(roundBox(2.4, 2.6, 1.4, 0.12), 0x6a3d20, 0.03), 0, 1.3, 0));
    lec.add(at(outlined(new THREE.BoxGeometry(2.8, 0.22, 1.7), 0x4a2a14, 0.05), 0, 2.7, 0));
    lec.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.05), basic(0xe0b04a)), 0, 1.9, 0.75));
    at(lec, -7.2, 0, 1.4); lec.rotation.y = 0.55; scene.add(shadows(lec));
    const auc = guy(0xc9a227, { eyes: 'angry', mouth: 'open', hat: 'tophat', face: 'mustache', shape: 'round' }, { arms: [[-0.6, 2.2, 0.7], [0.6, 3.9, 0.4]] });
    at(auc, -7.5, 0, 0.6, 1.4); auc.rotation.y = 0.55; scene.add(auc);
    const gav = new THREE.Group();
    gav.add(outlined(new THREE.CylinderGeometry(0.07, 0.09, 1.4, 12), 0x8b5a33, 0.06));
    const gh = outlined(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 24), 0x6a3d20, 0.05); gh.rotation.z = Math.PI / 2; gav.add(at(gh, 0, 0.75, 0));
    gav.rotation.z = -0.5; hold(auc, 1, gav, [0, 0.4, 0]);
    // bidders with paddles
    const paddle = (n, color) => {
      const g = new THREE.Group();
      g.add(at(outlined(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8), 0x8b5a33, 0.1), 0, -0.6, 0));
      const face = sign(1.1, 1.1, (x, w, h) => { x.fillStyle = color; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); words(x, w, h, n, '#fff', 120, h * 0.55); }, 0xffffff, 0);
      face.children[0].visible = false; g.add(at(face, 0, 0.45, 0));
      const back = new THREE.Mesh(new THREE.CircleGeometry(0.56, 32), basic(INK)); back.position.z = -0.03; g.add(at(back, 0, 0.45, 0));
      return g;
    };
    const b1 = guy(0x2ec4b6, { eyes: 'big', mouth: 'grin', hat: 'cowboy', shape: 'tall' }, { arms: [[-0.6, 1.6, 0.4], [0.6, 4.0, 0.5]] });
    at(b1, 6.6, 0, 3.0, 1.4); b1.rotation.y = -0.55; scene.add(b1); hold(b1, 1, paddle('12', '#ff5d8f'), [0, 0.6, 0]);
    const b2 = guy(0xb56cff, { eyes: 'wink', mouth: 'smirk', hat: 'bow', shape: 'squish' }, { arms: [[-0.55, 3.6, 0.6], [0.6, 1.4, 0.4]] });
    at(b2, 3.4, 0, 4.4, 1.4); b2.rotation.y = -0.35; scene.add(b2); hold(b2, 0, paddle('7', '#2e9bff'), [0, 0.6, 0]);
    confetti(scene, [0xe0b04a, 0xffffff, 0xff5d8f], 26, [[-12, 12], [6, 12], [-8, 2]]);
    return finish(scene, camera([0, 5.0, 22], [0, 3.6, 0], 36));
  };

  // ---------- Keyboard Derby: a race across a giant keyboard to the chequered flag ----------
  SCENES.typerace = () => {
    const pal = { a: 0xff8c42, b: 0x4d8bff, bg: 0x2a1710, floor: 0x4a2a1a, glow: 0xff8c42 };
    const scene = setStage(pal, { focus: [0.55, 0.38] });
    const kb = new THREE.Group();
    kb.add(at(outlined(roundBox(17, 0.8, 6.4, 0.25), 0x3b3a48, 0.015), 0, 0.4, 0));
    const kc = [0xfff7e3, 0xfff7e3, 0xfff7e3, 0xffd23f, 0xff5d8f, 0x2ec4b6, 0x4d7cff];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 12 - row; i++) {
      const key = outlined(roundBox(1.1, 0.4, 1.1, 0.12), kc[(i * 7 + row * 3) % kc.length], 0.05);
      kb.add(at(key, (i - (11 - row) / 2) * 1.32 + row * 0.3, 1.05, -2.2 + row * 1.42));
    }
    kb.add(at(outlined(roundBox(7.4, 0.4, 1.1, 0.12), 0xfff7e3, 0.03), 0.4, 1.05, 3.5));
    at(kb, 0, 0, -0.4); scene.add(shadows(kb));
    const top = 1.3;
    const run = (color, look, x, z, stride, lead) => {
      const r = guy(color, look, { walk: stride, arms: [[-0.6, 2.1 + lead * 0.3, 0.6 * lead], [0.6, 2.1 - lead * 0.3, -0.5 * lead]], lean: 0, tilt: 0.12 });
      at(r, x, top, z, 1.45); r.rotation.y = Math.PI / 2 - 0.35; scene.add(r); return r;
    };
    run(0xff5a5f, { eyes: 'angry', mouth: 'grin', hat: 'cap', shape: 'tall' }, 3.4, -1.2, 0.9, 1);
    run(0xffb627, { eyes: 'big', mouth: 'tongue', hat: 'propeller', shape: 'round' }, -0.6, 1.0, -0.8, -1);
    run(0x4d8bff, { eyes: 'googly', mouth: 'shocked', hat: 'none', face: 'shades', shape: 'bean' }, -4.8, -0.2, 0.5, 1);
    // the flag
    const flag = new THREE.Group();
    flag.add(at(outlined(new THREE.CylinderGeometry(0.08, 0.08, 6, 10), 0xd8dde6, 0.08), 0, 3, 0));
    const cloth = new THREE.PlaneGeometry(2.4, 1.6, 24, 8); const pos = cloth.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 2.2) * 0.18);
    cloth.computeVertexNormals();
    const chk = canvas(256, 170, (x, w, h) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#1d1a2e' : '#fafafa'; x.fillRect(i * w / 12, j * h / 8, w / 12 + 1, h / 8 + 1); } });
    flag.add(at(new THREE.Mesh(cloth, new THREE.MeshToonMaterial({ map: chk, gradientMap: gradient, side: THREE.DoubleSide })), 1.2, 5.1, 0));
    at(flag, 8.6, 0, -1.6); flag.rotation.y = -0.3; flag.scale.setScalar(1.3); scene.add(shadows(flag));
    // speed lines behind the runners
    for (const [y, z, l] of [[2.8, 0.2, 2.6], [3.6, -0.6, 1.8], [2.2, 1.2, 2.0]]) { const ln = new THREE.Mesh(new THREE.BoxGeometry(l, 0.07, 0.07), basic(0xffffff, { transparent: true, opacity: 0.6 })); at(ln, -8 + l / 2, top + y, z); scene.add(ln); }
    confetti(scene, [0xff8c42, 0xffd23f, 0x4d8bff, 0xffffff], 36, [[-12, 12], [6, 12], [-8, 2]]);
    return finish(scene, camera([0, 7.4, 20], [0.2, 3.4, 0], 36));
  };

  // ---------- Spelling Bee: under the spotlight at the mic, letters in the air, the bee buzzing about ----------
  SCENES.spell = () => {
    const pal = { a: 0xffd23f, b: 0xff5d8f, bg: 0x3a0d18, floor: 0x5a1a26, glow: 0xffd23f };
    const scene = setStage(pal, { focus: [0.5, 0.3], noRays: true, paintBack: (x, w, h) => {
      // red curtains, folds and a gold fringe
      for (let i = 0; i < 46; i++) { const xx = i * (w / 46); const g = x.createLinearGradient(xx, 0, xx + w / 46, 0); g.addColorStop(0, '#6a0f1e'); g.addColorStop(0.5, '#b0213a'); g.addColorStop(1, '#5a0c19'); x.fillStyle = g; x.fillRect(xx, 0, w / 46 + 1, h); }
      const sp = x.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, h * 0.7); sp.addColorStop(0, 'rgba(255,230,160,.35)'); sp.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = sp; x.fillRect(0, 0, w, h);
      x.fillStyle = '#e0b04a'; for (let i = 0; i < w; i += 18) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 9, 70); x.lineTo(i + 18, 0); x.fill(); }
    } });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 3.4, 14, 48, 1, true), basic(0xfff1c0, { transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
    at(beam, 0, 7, 0.5); scene.add(beam);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), basic(0xfff1c0, { transparent: true, opacity: 0.28, depthWrite: false })); pool.rotation.x = -Math.PI / 2; at(pool, 0, 0.02, 0.6); scene.add(pool);
    const sp = props.spell; sp.userData.tick(0.6);
    const mic = sp.children[0], bee = sp.children[1];
    sp.remove(mic); sp.remove(bee);
    at(mic, 1.0, 2.6, 1.0, 1.6); scene.add(shadows(mic));
    at(bee, 4.2, 7.2, 0.4, 1.6); bee.rotation.y = -2.5; scene.add(shadows(bee));
    const speller = guy(0xff5a5f, { eyes: 'happy', mouth: 'open', hat: 'bow', shape: 'round' }, { arms: [[-0.7, 1.8, 0.4], [0.3, 2.6, 0.9]], head: [-0.1, 0.25, 0] });
    at(speller, -0.6, 0, 0.6, 1.45); speller.rotation.y = 0.35; scene.add(speller);
    const tile = (ch, x, y, z, rz) => {
      const t = sign(1.2, 1.2, (c, w, h) => { c.fillStyle = '#f7e2b5'; c.fillRect(0, 0, w, h); words(c, w, h, ch, '#3a2414', 170, h * 0.55); c.font = `800 44px ${FONT}`; c.fillText(String('AEIOULNSTR'.includes(ch) ? 1 : 3), w * 0.82, h * 0.84); }, 0xe9cf98);
      at(t, x, y, z); t.rotation.set(0.05, -0.2, rz); scene.add(shadows(t));
    };
    tile('B', -6.4, 6.8, -0.4, 0.18); tile('E', -4.6, 8.0, -0.8, -0.1); tile('E', -2.8, 8.8, -1.2, 0.12);
    tile('?', 5.8, 4.2, 1.4, -0.2);
    for (const [x, y, z, s2] of [[-8.4, 4.2, 0, 0.4], [7.4, 8.6, -2, 0.36], [2.4, 10, -3, 0.3]]) sparkle(scene, x, y, z, s2, 0xfff1c0);
    return finish(scene, camera([0, 5.0, 20.5], [0, 4.6, 0], 36));
  };

  // ---------- Who Am I?: everyone at the table with a card on their head; one has no idea ----------
  SCENES.who = () => {
    const pal = { a: 0xff9f43, b: 0x7a5cff, bg: 0x2a1640, floor: 0x3b2466, glow: 0xff9f43 };
    const scene = setStage(pal, { focus: [0.5, 0.36], noStage: true });
    // the table: a long felt-topped edge across the front
    const tbl = new THREE.Group();
    tbl.add(at(outlined(roundBox(18, 0.5, 4, 0.2), 0x1f7a4a, 0.01), 0, 1.75, 0));
    tbl.add(at(outlined(new THREE.BoxGeometry(18.4, 0.4, 4.4), 0x7a4a2a, 0.02), 0, 1.4, 0));
    tbl.add(at(outlined(new THREE.BoxGeometry(17.6, 1.5, 0.3), 0x5a3418, 0.02), 0, 0.6, 1.9));
    at(tbl, 0, 0, 2.4); scene.add(shadows(tbl));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), toon(0x3b2252)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const seat = (color, look, x, rot, card, o = {}) => {
      const b = guy(color, look, { arms: o.arms || [[-0.55, 1.5, 1.05], [0.55, 1.5, 1.05]], head: o.head });
      at(b, x, -0.6, 0.4, 1.85); b.rotation.y = rot; scene.add(b);
      headband(b, card); return b;
    };
    seat(0x2ec4b6, { eyes: 'wink', mouth: 'smirk', hat: 'none', shape: 'tall' }, -5.6, 0.3, cardPaint('#2ec4b6', 'Penguin', 'ANIMALS'));
    const me = seat(0xff9f43, { eyes: 'googly', mouth: 'shocked', hat: 'none', shape: 'round' }, 0, 0, cardPaint('#ff5d8f', '?', 'WHO AM I'), { head: [-0.35, 0, 0.1], arms: [[-0.35, 2.95, 0.95], [0.55, 1.5, 1.05]] });
    seat(0xb56cff, { eyes: 'happy', mouth: 'grin', hat: 'none', face: 'shades', shape: 'squish' }, 5.6, -0.3, cardPaint('#4d7cff', 'Pizza', 'FOOD'));
    // a thought bubble over the one in the middle
    const bub = new THREE.Group();
    bub.add(at(outlined(SPH, 0xffffff, 0.04), 0, 0, 0, [1.4, 1.0, 0.3]));
    const qm = question(0xff5d8f, 0.75); qm.position.set(0, 0, 0.35); bub.add(qm);
    for (const [x, y, s2] of [[-1.3, -1.25, 0.28], [-1.75, -1.75, 0.17]]) bub.add(at(outlined(SPH, 0xffffff, 0.06), x, y, 0, s2));
    at(bub, 3.0, 8.4, 0.5); bub.scale.setScalar(1.1); scene.add(bub);
    // popcorn and cups on the table
    for (const [x, col] of [[-3.0, 0xff5d8f], [3.0, 0x4d7cff]]) {
      const cup = outlined(new THREE.CylinderGeometry(0.42, 0.32, 1.0, 20), col, 0.06); at(cup, x, 2.5, 3.0); scene.add(shadows(cup));
    }
    const bowl = outlined(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xffffff, 0.04); at(bowl, -8.0, 2.9, 3.0); scene.add(shadows(bowl));
    for (let i = 0; i < 22; i++) { const k = new THREE.Mesh(SPH, toon(0xfff3c8)); at(k, -8.0 + Math.cos(i * 2.4) * 0.55 * Math.sqrt(i / 22), 2.95 + (i % 3) * 0.1, 3.0 + Math.sin(i * 2.4) * 0.55 * Math.sqrt(i / 22), 0.2); scene.add(k); }
    confetti(scene, [0xff9f43, 0xffd23f, 0xff5d8f, 0x2ec4b6], 28, [[-12, 12], [7, 12], [-8, -1]]);
    return finish(scene, camera([0, 5.4, 15.5], [0, 4.7, 0], 36));
  };

  // ---------- Pitch Finder: a glowing sound wave, a singer holding the note, a tuning fork humming ----------
  SCENES.pitch = () => {
    const pal = { a: 0x2ec4b6, b: 0x4d8bff, bg: 0x0b2a2e, floor: 0x15484c, glow: 0x2ec4b6 };
    const scene = setStage(pal, { focus: [0.55, 0.42], noRays: true, paintBack: (x, w, h) => {
      x.strokeStyle = 'rgba(125,255,230,.08)'; x.lineWidth = 2;
      for (let i = 0; i < w; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
      for (let j = 0; j < h; j += 64) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
    } });
    const pts = []; for (let i = 0; i <= 200; i++) { const xx = -13 + i * 0.13; pts.push(new THREE.Vector3(xx, 7 + Math.sin(xx * 1.6) * 1.1 * (0.5 + 0.5 * Math.cos(xx * 0.18)), -3)); }
    const wave = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(wave, 400, 0.12, 8), basic(0x7dffe6)));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(wave, 400, 0.32, 8), basic(0x2ec4b6, { transparent: true, opacity: 0.25, depthWrite: false })));
    const dot = new THREE.Mesh(SPH, basic(0xffffff)); dot.position.copy(wave.getPoint(0.72)); dot.position.z += 0.1; dot.scale.setScalar(0.36); scene.add(dot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 8, 40), basic(0x7dffe6)); ring.position.copy(dot.position); scene.add(ring);
    const fork = prop('pitch', 0.0, 1.0, 5.6, 0, 1.2, 0.4); fork.children.filter(c => c.type === 'Mesh').forEach(r => { r.visible = false; }); scene.add(fork);
    const singer = guy(0xff7ac6, { eyes: 'happy', mouth: 'open', hat: 'headphones', shape: 'round' }, { arms: [[-0.95, 3.1, 0.6], [0.4, 2.35, 1.0]], head: [-0.25, 0.1, 0] });
    at(singer, -1.4, 0, 2.2, 1.5); singer.rotation.y = 0.2; scene.add(singer);
    const listener = guy(0xffb627, { eyes: 'sleepy', mouth: 'smile', hat: 'beanie', shape: 'bean' }, { arms: [[-0.65, 2.7, 0.4], [0.6, 1.4, 0.3]], head: [0, 0, 0.25] });
    at(listener, -7.2, 0, 2.6, 1.4); listener.rotation.y = 0.6; scene.add(listener);
    [[-3.6, 8.6, 0, 0xff7ac6, 1.0], [2.2, 9.6, -1, 0xffd23f, 0.9], [-9.2, 7.4, -1, 0x7dffe6, 0.8], [7.6, 8.2, -1.5, 0xb56cff, 0.85]].forEach(([x, y, z, col, k]) => { const n = note(col, k); at(n, x, y, z); n.rotation.z = (x % 2) * 0.2; scene.add(shadows(n)); });
    return finish(scene, camera([0, 5.0, 21], [0, 4.8, 0], 36));
  };

  // ---------- Detailed objects (shaded like real things, with reflections), for covers that need more than the cartoon props ----------
  // An environment for reflections: a dark room with a warm softbox above and a cool strip behind
  function studio(scene, warm = 0xfff0d8, cool = 0x9fc8ff) {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1a1412, side: THREE.BackSide })));
    const box = (c, w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    box(warm, 14, 8, 6, 16, 8, 4); box(0xfff4e0, 24, 24, 0, 22, 0, 1.6); box(cool, 20, 3, -14, 6, -10, 2.2); box(warm, 8, 8, -12, 4, 10, 1.1); box(0xffffff, 30, 2, 0, -6, 14, 0.5);
    const pm = new THREE.PMREMGenerator(renderer());
    scene.environment = pm.fromScene(env, 0.035).texture;
  }
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // Wood: long grain with a few darker streaks
  function woodTex(base = '#8a5a33', w = 1024, h = 256, seed = 11) {
    let sd = seed; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    return canvas(w, h, (x) => {
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const y0 = r() * h, a = 2 + r() * 6, f = 0.002 + r() * 0.006, ph = r() * 6;
        x.strokeStyle = r() < 0.5 ? `rgba(40,20,8,${0.08 + r() * 0.16})` : `rgba(255,220,170,${0.04 + r() * 0.08})`;
        x.lineWidth = 0.8 + r() * 2.5; x.beginPath();
        for (let xx = 0; xx <= w; xx += 8) { const yy = y0 + Math.sin(xx * f + ph) * a + Math.sin(xx * f * 3.1 + ph) * a * 0.3; xx ? x.lineTo(xx, yy) : x.moveTo(xx, yy); }
        x.stroke();
      }
    });
  }
  // A pineapple, lengthwise in half: the skin in rows of eyes, the cut face juicy with its pale core
  const PH = 2.3, PR = 0.8;
  const pr = y => { const t = Math.min(1, Math.max(0, y / PH)), u = Math.abs(2 * t - 1) * (t < 0.5 ? 0.97 : 1); return Math.max(0.001, PR * Math.pow(Math.max(0, 1 - Math.pow(u, 2.3)), 0.45) * (1 - 0.07 * t)); };
  function skinTex(bump) {
    return canvas(1024, 1024, (x, w, h) => {
      const cols = 7, rows = 11;
      x.fillStyle = bump ? '#202020' : '#5a3510'; x.fillRect(0, 0, w, h);
      for (let rr = -1; rr <= rows; rr++) for (let c = -1; c <= cols; c++) {
        const cx = (c + (rr % 2 ? 0.5 : 0) + 0.25) / cols * w, cy = (rr + 0.5) / rows * h, ew = w / cols * 0.47, eh = h / rows * 0.56;
        x.save(); x.translate(cx, cy);
        x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; x.lineTo(Math.cos(a) * ew, Math.sin(a) * eh); } x.closePath();
        const g = x.createRadialGradient(0, -eh * 0.15, 0, 0, 0, ew * 1.1);
        const bottom = cy / h; // greener toward the base
        if (bump) { g.addColorStop(0, '#f0f0f0'); g.addColorStop(0.7, '#a0a0a0'); g.addColorStop(1, '#404040'); }
        else { g.addColorStop(0, mix('#e9b24a', '#9db04a', Math.max(0, bottom - 0.65) * 1.6)); g.addColorStop(0.65, mix('#c98a2c', '#7f8f38', Math.max(0, bottom - 0.65) * 1.6)); g.addColorStop(1, '#7a4a18'); }
        x.fillStyle = g; x.fill();
        // the little spiky bract at the top of each eye
        x.fillStyle = bump ? '#303030' : '#4a2a0c'; x.beginPath(); x.moveTo(-ew * 0.35, -eh * 0.25); x.quadraticCurveTo(0, -eh * 0.05, ew * 0.35, -eh * 0.25); x.lineTo(0, -eh * 0.75); x.closePath(); x.fill();
        if (!bump) { x.fillStyle = 'rgba(255,240,190,.35)'; x.beginPath(); x.ellipse(-ew * 0.25, eh * 0.25, ew * 0.22, eh * 0.12, -0.4, 0, 7); x.fill(); }
        x.restore();
      }
    });
  }
  function fleshTex() {
    // drawn over the cut face's own outline: x across [-PR, PR], y up [0, PH]
    const w = 512, h = Math.round(512 * PH / (2 * PR));
    const X = v => (v / PR * 0.5 + 0.5) * w, Y = v => (1 - v / PH) * h;
    return canvas(w, h, (x) => {
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#f2c23a'); g.addColorStop(0.5, '#fbe07c'); g.addColorStop(1, '#f2c23a');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      // juicy fibres fanning out from the core
      for (let i = 0; i < 520; i++) {
        const y0 = 0.08 * PH + r() * 0.84 * PH, side = r() < 0.5 ? -1 : 1, len = pr(y0) * (0.5 + r() * 0.5);
        x.strokeStyle = r() < 0.5 ? `rgba(255,250,210,${0.25 + r() * 0.3})` : `rgba(214,150,20,${0.12 + r() * 0.2})`;
        x.lineWidth = 1 + r() * 2.2; x.beginPath(); x.moveTo(X(side * 0.12), Y(y0)); x.quadraticCurveTo(X(side * len * 0.5), Y(y0 + 0.05), X(side * len), Y(y0 + 0.1 + r() * 0.08)); x.stroke();
      }
      // the core: a pale stripe up the middle
      const cg = x.createLinearGradient(X(-0.16), 0, X(0.16), 0);
      cg.addColorStop(0, 'rgba(255,246,200,0)'); cg.addColorStop(0.3, 'rgba(255,246,200,.9)'); cg.addColorStop(0.7, 'rgba(255,246,200,.9)'); cg.addColorStop(1, 'rgba(255,246,200,0)');
      x.fillStyle = cg; x.fillRect(X(-0.16), Y(PH * 0.93), X(0.16) - X(-0.16), Y(PH * 0.06) - Y(PH * 0.93));
      // the rind: a darker rim around the edge with the eye pits poking in
      x.beginPath();
      for (let i = 0; i <= 60; i++) { const yy = i / 60 * PH; x.lineTo(X(pr(yy)), Y(yy)); }
      for (let i = 60; i >= 0; i--) { const yy = i / 60 * PH; x.lineTo(X(-pr(yy)), Y(yy)); }
      x.closePath(); x.strokeStyle = '#d4a234'; x.lineWidth = 34; x.stroke(); x.strokeStyle = '#8a5a1c'; x.lineWidth = 10; x.stroke();
      for (let i = 1; i < 14; i++) for (const sd2 of [-1, 1]) { const yy = i / 14 * PH; x.fillStyle = 'rgba(120,70,20,.75)'; x.beginPath(); x.ellipse(X(sd2 * (pr(yy) - 0.07)), Y(yy), 6, 10, 0, 0, 7); x.fill(); }
      // wet shine
      x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.ellipse(X(-0.3), Y(PH * 0.62), 40, 160, 0.15, 0, 7); x.fill();
    });
  }
  function leaf(L, wd, tint) {
    const g = new THREE.PlaneGeometry(wd, L, 2, 10); const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + L / 2) / L; let xx = p.getX(i);
      xx *= Math.max(0.06, Math.pow(1 - t, 0.85)) * Math.min(1, 0.55 + t * 4);
      p.setXYZ(i, xx, t * L, Math.abs(xx) * 0.5 - t * t * L * 0.32);
      const c = C(0xa9c47a).lerp(C(tint), Math.min(1, t * 1.4)); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const nm = g.attributes.normal; for (let i = 0; i < nm.count; i++) { const x = nm.getX(i), y = nm.getY(i), z = nm.getZ(i); if (!(Math.hypot(x, y, z) > 0.5)) nm.setXYZ(i, 0, 0.3, 0.95); }
    const m = new THREE.Mesh(g, std({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, emissive: 0x1f4a22, emissiveIntensity: 0.9 }));
    m.userData.noShadow = true; return m;
  }
  function pineHalf(seed = 1) {
    const g = new THREE.Group();
    const pts = []; for (let i = 0; i <= 48; i++) { const y = i / 48 * PH; pts.push(new THREE.Vector2(Math.max(0.001, pr(y)), y)); }
    const skinMap = skinTex(false), bumpMap = skinTex(true);
    const skin = new THREE.Mesh(new THREE.LatheGeometry(pts, 48, Math.PI / 2, Math.PI), std({ map: skinMap, bumpMap, bumpScale: 3.5, roughness: 0.62 }));
    g.add(skin);
    const sh = new THREE.Shape();
    pts.forEach((v, i) => i ? sh.lineTo(v.x, v.y) : sh.moveTo(v.x, v.y));
    for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(-pts[i].x, pts[i].y);
    const fg = new THREE.ShapeGeometry(sh, 24), uv = fg.attributes.uv, fp = fg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, fp.getX(i) / PR * 0.5 + 0.5, fp.getY(i) / PH);
    g.add(new THREE.Mesh(fg, std({ map: fleshTex(), roughness: 0.22, metalness: 0 })));
    // the crown, its back half (the knife went through the middle of it)
    let sd = seed * 977; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const crown = new THREE.Group(); crown.position.y = PH - 0.06; g.add(crown);
    for (let k = 0; k < 60; k++) {
      const layer = k / 60, az = k * 2.39996, s = Math.sin(az);
      if (Math.cos(az) > 0.15) continue; // keep the back half
      const L = 1.45 - layer * 0.8 + r() * 0.25, lf = leaf(L, 0.3, r() < 0.5 ? 0x24703c : 0x3a8a3e);
      lf.rotation.order = 'YXZ'; lf.rotation.y = az + Math.PI; lf.rotation.x = -(0.08 + layer * 1.1 + r() * 0.12);
      lf.position.set(Math.sin(az) * 0.12 * layer, 0, Math.cos(az) * 0.12 * layer);
      crown.add(lf);
    }
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = !m.userData.noShadow; } });
    return g;
  }
  // A brass balance scale on a walnut base; tilt > 0 lowers the left pan
  function balance(tilt = 0) {
    const g = new THREE.Group();
    const brass = std({ color: 0xd9a845, metalness: 1, roughness: 0.26 }), dark = std({ color: 0x8a6420, metalness: 1, roughness: 0.4 });
    const walnut = std({ map: woodTex('#5a3418'), roughness: 0.38 });
    const base = new THREE.Mesh(roundBox(3.6, 0.55, 1.7, 0.12), walnut); base.position.y = 0.275; g.add(base);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.35, 48), brass); plinth.position.y = 0.72; g.add(plinth);
    const CH = 2.35, col = new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0], [0.2, 0], [0.16, 0.15], [0.13, 0.4], [0.13, CH - 0.3], [0.2, CH - 0.2], [0.2, CH - 0.1], [0.12, CH], [0.0, CH]].map(p => new THREE.Vector2(...p)), 40), brass);
    col.position.y = 0.88; g.add(col);
    for (const y of [1.5, 2.3]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 12, 40), dark); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); }
    const PIV = 0.88 + CH + 0.15;
    const beam = new THREE.Group(); beam.position.y = PIV; beam.rotation.z = tilt; g.add(beam);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 3.2, 24), brass); bar.rotation.z = Math.PI / 2;
    beam.add(at(bar.clone(), -1.6, 0, 0)); const br = bar.clone(); br.rotation.z = -Math.PI / 2; beam.add(at(br, 1.6, 0, 0));
    beam.add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 16), brass));
    const needle = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.9, 16), dark); needle.position.y = -0.75; needle.rotation.z = Math.PI; beam.add(needle);
    // a little dial behind the needle
    const pans = [];
    for (const sd of [-1, 1]) {
      const ex = Math.cos(tilt) * sd * 3.2, ey = PIV + Math.sin(tilt) * sd * 3.2;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10), brass); g.add(at(knob, ex, ey, 0));
      const stem = new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0], [0.09, 0], [0.07, 0.3], [0.07, 0.55], [0.3, 0.65], [0.0, 0.66]].map(p => new THREE.Vector2(...p)), 32), brass);
      stem.position.set(ex, ey + 0.08, 0); g.add(stem);
      const panY = ey + 0.72;
      const pan = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.0, 0.02], [1.3, 0.16], [1.38, 0.26], [1.33, 0.27]].map(p => new THREE.Vector2(...p)), 64), std({ color: 0xd9a845, metalness: 1, roughness: 0.2, side: THREE.DoubleSide }));
      pan.position.set(ex, panY, 0); g.add(pan);
      pans.push(new THREE.Vector3(ex, panY + 0.03, 0));
    }
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    g.userData.pans = pans;
    return g;
  }
  // A proper chef's knife: polished steel with a bright edge bevel, a black handle with brass rivets
  function chefKnife() {
    const k = new THREE.Group();
    const bl = new THREE.Shape(); bl.moveTo(0, 0); bl.lineTo(2.5, 0.0); bl.bezierCurveTo(2.9, 0.02, 3.25, 0.25, 3.4, 0.62); bl.lineTo(0, 0.68); bl.lineTo(0, 0);
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bl, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 2 }), std({ color: 0xe8edf2, metalness: 1, roughness: 0.16 }));
    k.add(blade);
    const handle = new THREE.Mesh(roundBox(1.35, 0.4, 0.26, 0.1), std({ color: 0x1b1b20, roughness: 0.35 })); handle.position.set(-0.68, 0.36, 0.01); k.add(handle);
    const bolster = new THREE.Mesh(roundBox(0.14, 0.5, 0.2, 0.04), std({ color: 0xc8ced6, metalness: 1, roughness: 0.25 })); bolster.position.set(-0.02, 0.38, 0.01); k.add(bolster);
    for (const x of [-0.25, -0.7, -1.15]) { const rv = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 16), std({ color: 0xd9a845, metalness: 1, roughness: 0.3 })); rv.rotation.x = Math.PI / 2; rv.position.set(x, 0.36, 0.01); k.add(rv); }
    k.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
    return k;
  }

  // ---------- Fair Split: a pineapple cut down the middle, one half in each pan of a brass scale. Is it fair? ----------
  SCENES.slice = () => {
    const pal = { a: 0xffb627, b: 0xff8a5c, bg: 0x24160c, floor: 0x4a2f18, glow: 0xffb627 };
    const scene = setStage(pal, { focus: [0.5, 0.36] });
    studio(scene);
    const sc = balance(0.04); at(sc, -0.2, 0, -0.6, 1.08); scene.add(sc);
    // the two halves stand in the pans, cut faces to the front; the left one's a touch bigger
    sc.userData.pans.forEach((p, i) => {
      const h = pineHalf(i + 3); h.position.copy(p); h.position.y += 0.02; h.scale.setScalar(i ? 0.97 : 1.03); h.rotation.y = i ? -0.8 : 0.8;
      sc.add(h);
    });
    // a juice drip and a couple of chunks on the base
    const chunk = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.3), std({ color: 0xf6cf55, roughness: 0.25 })); m.castShadow = true; return m; };
    const c1 = chunk(); at(c1, 1.0, 0.68, 0.45); c1.rotation.y = 0.5; sc.add(c1);
    const c2 = chunk(); at(c2, 1.25, 0.68, 0.25, 0.8); c2.rotation.y = -0.3; sc.add(c2);
    // the chef, knife up, very pleased with that cut
    const chef = guy(0xff5a5f, { eyes: 'happy', mouth: 'smirk', hat: 'chef', face: 'mustache', shape: 'round' }, { arms: [[-0.65, 2.3, 0.6], [0.6, 3.55, 0.7]], head: [0.05, -0.35, 0] });
    at(chef, 5.6, 0, 3.2, 1.45); chef.rotation.y = -0.6; scene.add(chef);
    const knife = chefKnife(); knife.scale.setScalar(0.62); knife.rotation.set(0, Math.PI, 1.0); hold(chef, 1, knife, [0.1, 0.05, 0.2]);
    // a judge squinting at the needle
    const fan = guy(0x5cd65c, { eyes: 'sleepy', mouth: 'flat', hat: 'none', face: 'monocle', shape: 'squish' }, { arms: [[-0.45, 2.9, 0.7], [0.5, 1.6, 0.4]], head: [-0.15, 0.35, 0.1] });
    at(fan, -6.2, 0, 3.6, 1.4); fan.rotation.y = 0.6; scene.add(fan);
    for (const [x, y, z, sz] of [[-1.4, 7.4, 0.4, 0.28], [1.6, 7.9, 0.2, 0.22], [0.2, 8.6, -1, 0.16]]) sparkle(scene, x, y, z, sz, 0xfff0c0);
    return finish(scene, camera([0, 5.2, 17.5], [-0.2, 3.7, 0], 38));
  };

  // ---------- The Genie: he floats out of his lamp, fingers to his temples, reading a very nervous mind ----------
  SCENES.genie = () => {
    if (!A.genie3d) return null;
    const pal = { a: 0x8a3ffc, b: 0xff7ac6, bg: 0x1a0f3a, floor: 0x2e1a5e, glow: 0xb06bff };
    const scene = setStage(pal, { stars: true, focus: [0.5, 0.36] });
    const gn = A.genie3d.build();
    gn.setMood('guess');
    for (let i = 0; i < 40; i++) gn.animate(3 + i * 0.05, 0.05);
    at(gn.group, -0.2, 0, -0.6, 1.25); scene.add(shadows(gn.group));
    // the player, thinking very hard about someone, a thought bubble with a big "?"
    const thinker = guy(0xffb627, { eyes: 'big', mouth: 'flat', hat: 'cap', shape: 'round' }, { arms: [[-0.6, 1.5, 0.4], [0.3, 3.0, 0.9]], head: [-0.2, -0.3, 0.1] });
    at(thinker, 6.4, 0, 3.0, 1.45); thinker.rotation.y = -0.55; scene.add(thinker);
    for (const [x, y, r] of [[5.6, 6.4, 0.2], [5.0, 7.1, 0.32]]) { const b = outlined(SPH, 0xffffff, 0.08); at(b, x, y, 3.0, r); scene.add(b); }
    const cloud = new THREE.Group();
    for (const [x, y, r] of [[0, 0, 1.0], [0.9, 0.2, 0.8], [-0.9, 0.15, 0.8], [0.4, 0.75, 0.75], [-0.45, 0.7, 0.7]]) { const b = outlined(SPH, 0xffffff, 0.04); at(b, x, y, 0, r); cloud.add(b); }
    at(cloud, 4.2, 8.6, 2.4, 0.95); scene.add(cloud);
    const q = question(0x8a3ffc, 0.75); at(q, 4.2, 8.75, 3.4); scene.add(q);
    // a friend, amazed
    const fan = guy(0x2ec4b6, { eyes: 'stars', mouth: 'open', hat: 'party', shape: 'squish' }, { arms: [[-0.5, 3.6, 0.8], [0.5, 3.6, 0.8]], head: [-0.2, 0.3, 0] });
    at(fan, -6.8, 0, 3.0, 1.4); fan.rotation.y = 0.6; scene.add(fan);
    for (const [x, y, z, s2, c2] of [[-3.4, 9.8, 0, 0.4, 0xffe27a], [3.0, 10.6, -1, 0.3, 0xff7ac6], [-1.0, 11.4, -1, 0.25, 0x7dffe6], [-8.6, 8.4, -2, 0.35, 0xffe27a]]) sparkle(scene, x, y, z, s2, c2);
    return finish(scene, camera([0, 5.6, 21], [0, 5.2, 0], 36));
  };

  // ---------- Face Mash: the Mash-o-matic, steaming; the crowd can't quite place the face ----------
  SCENES.faces = () => {
    const pal = { a: 0xff7ac6, b: 0x2ec4b6, bg: 0x2a1030, floor: 0x46204e, glow: 0xff7ac6 };
    const scene = setStage(pal, { focus: [0.52, 0.38] });
    const m = prop('faces', 2.6, 1.55, 0.4, 3.2, -1.2, -0.2); scene.add(m);
    const left = guy(0x5cd65c, { eyes: 'big', mouth: 'flat', hat: 'cap', shape: 'tall' }, { arms: [[-0.4, 3.3, 0.4], [0.5, 1.5, 0.4]], head: [0, 0.4, 0.15] });
    at(left, -6.6, 0, 3.0, 1.45); left.rotation.y = 0.6; scene.add(left);
    const right = guy(0xffb627, { eyes: 'stars', mouth: 'open', hat: 'party', shape: 'round' }, { arms: [[-0.95, 2.9, 0.9], [0.55, 1.6, 0.4]], head: [0, -0.4, 0] });
    at(right, 6.6, 0, 3.0, 1.45); right.rotation.y = -0.65; scene.add(right);
    const q1 = question(0xffffff, 0.9); at(q1, -6.4, 6.8, 3.0); q1.rotation.z = 0.2; scene.add(q1);
    const q2 = question(0x7dffe6, 0.6); at(q2, -5.0, 7.8, 2.6); q2.rotation.z = -0.2; scene.add(q2);
    for (const [x, y, z, s2] of [[6.4, 7.2, 2.6, 0.5], [7.6, 6.2, 2.4, 0.3], [-1.6, 9.8, -3, 0.35]]) sparkle(scene, x, y, z, s2, 0xffe27a);
    confetti(scene, [0xff7ac6, 0x2ec4b6, 0xffd23f], 30, [[-12, 12], [7, 12], [-8, 0]]);
    return finish(scene, camera([0, 5.0, 21.5], [0.2, 4.4, 0], 36));
  };

  // ---------- Earworm: a record spinning, headphones on, everybody dancing ----------
  SCENES.tune = () => {
    const pal = { a: 0xb88cff, b: 0xff5d8f, bg: 0x1e1240, floor: 0x33206a, glow: 0xb88cff };
    const scene = setStage(pal, { focus: [0.5, 0.36] });
    const rec = prop('tune', 0.8, 1.6, 0.2, 6.0, -3, 0); rec.rotation.x = 1.15; scene.add(rec);
    const d1 = guy(0xff5a5f, { eyes: 'happy', mouth: 'grin', hat: 'headphones', shape: 'round' }, { cheer: true, hop: 0.9, lean: 0.12 });
    at(d1, -4.2, d1.position.y, 1.8, 1.45); d1.rotation.y = 0.35; scene.add(d1);
    const d2 = guy(0x2ec4b6, { eyes: 'wink', mouth: 'tongue', hat: 'headphones', shape: 'tall' }, { arms: [[-0.95, 3.4, 0.4], [0.75, 1.6, 0.6]], lean: -0.14 });
    at(d2, 1.4, 0, 3.0, 1.45); d2.rotation.y = -0.1; scene.add(d2);
    const d3 = guy(0xffb627, { eyes: 'happy', mouth: 'open', hat: 'headphones', shape: 'squish' }, { arms: [[-0.7, 1.5, 0.7], [0.95, 3.2, 0.4]], lean: 0.12 });
    at(d3, 6.6, 0, 2.2, 1.45); d3.rotation.y = -0.45; scene.add(d3);
    [[-8.2, 7.6, -1, 0xff5d8f, 1.0], [-2.4, 9.4, -2, 0xffd23f, 0.85], [4.6, 9.0, -1.5, 0x7dffe6, 0.95], [9, 6.6, -1, 0xb88cff, 0.8], [-6.0, 4.6, 2, 0xffffff, 0.6]].forEach(([x, y, z, col, k]) => { const n = note(col, k); at(n, x, y, z); n.rotation.z = Math.sin(x) * 0.3; scene.add(shadows(n)); });
    // disco floor lights
    for (let i = 0; i < 7; i++) { const sp = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), basic([0xff5d8f, 0x7dffe6, 0xffd23f, 0xb88cff][i % 4], { transparent: true, opacity: 0.35, depthWrite: false })); sp.rotation.x = -Math.PI / 2; at(sp, -7 + i * 2.3, 0.02, 5 - (i % 2) * 2.2); scene.add(sp); }
    confetti(scene, [0xff5d8f, 0x7dffe6, 0xffd23f, 0xb88cff], 46);
    return finish(scene, camera([0, 5.0, 21], [0, 4.6, 0], 36));
  };

  // ---------- Air Hockey: two players over the table, mallets down, the puck flying ----------
  SCENES.hockey = () => {
    const pal = { a: 0x4d8bff, b: 0xff5a5f, bg: 0x0f1a3a, floor: 0x1d2f66, glow: 0x4d8bff };
    const scene = setStage(pal, { focus: [0.5, 0.4] });
    const t = prop('hockey', 0.7, 2.0, 0, 0, -0.6, 0); scene.add(t);
    const bb = new THREE.Box3().setFromObject(t); t.position.y -= bb.min.y - 0.0;
    const tableTop = bb.max.y - bb.min.y;
    const puck = t.children[t.children.length - 1]; puck.position.set(0.9, 0.29, 0.25); puck.scale.setScalar(1.25);
    const left = guy(0xff5a5f, { eyes: 'angry', mouth: 'grin', hat: 'cap', shape: 'round' }, { arms: [[-0.6, 1.8, 0.9], [0.35, 1.7, 1.2]], tilt: 0.3 });
    at(left, -7.6, 0, -0.4, 1.45); left.rotation.y = 1.25; scene.add(left);
    const right = guy(0x4d8bff, { eyes: 'big', mouth: 'shocked', hat: 'beanie', shape: 'tall' }, { arms: [[-0.6, 3.6, 0.5], [0.6, 3.6, 0.5]], tilt: -0.05 });
    at(right, 7.6, 0, -0.4, 1.45); right.rotation.y = -1.25; scene.add(right);
    // speed lines behind the puck
    for (const [dx, dz] of [[0, 0], [0.4, 0.35], [0.3, -0.35]]) { const ln = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.08), basic(0x4d8bff)); at(ln, 3.6 + dx, tableTop + 0.15, 0.5 + dz); scene.add(ln); }
    confetti(scene, [0x4d8bff, 0xff5a5f, 0xffffff, 0xffd23f], 36, [[-12, 12], [6, 12], [-8, 2]]);
    return finish(scene, camera([0, 8.4, 18.5], [0, 2.8, 0], 36));
  };

  // ---------- TO DA HOUSE!: the runner breaks free with the ball, the tacklers dive ----------
  SCENES.kickoff = () => {
    const pal = { a: 0x3fbf5a, b: 0xffd23f, bg: 0x0d2a16, floor: 0x2e8a3e, glow: 0xfff6a8 };
    const scene = setStage(pal, { focus: [0.5, 0.36], stageR: 10, paintBack: (x, w, h) => {
      // stadium lights and a crowd of dots
      for (const cx of [w * 0.12, w * 0.88]) { x.fillStyle = 'rgba(255,255,230,.9)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { x.beginPath(); x.arc(cx - 60 + i * 40, 90 + j * 40, 14, 0, 7); x.fill(); } }
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 1400; i++) { x.fillStyle = ['#ff5d8f', '#ffd23f', '#4d8bff', '#fff', '#2ec4b6'][i % 5] + '55'; x.beginPath(); x.arc(r() * w, h * 0.42 + r() * h * 0.2, 6, 0, 7); x.fill(); }
    } });
    // yard lines on the stage
    for (let i = -4; i <= 4; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 15), basic(0xffffff, { transparent: true, opacity: 0.75 })); l.rotation.x = -Math.PI / 2; at(l, i * 2.2, 0.012, 0); scene.add(l); }
    const posts = prop('kickoff', 0, 1.9, 6.4, 0, -4.5, -0.4); posts.children[0].visible = false; posts.children[5].visible = false; // (its turf and its own ball) scene.add(posts);
    const bb = new THREE.Box3().setFromObject(posts); posts.position.y -= bb.min.y;
    const ball = new THREE.Group(); ball.add(at(outlined(SPH, 0x8b4a24, 0.06), 0, 0, 0, [0.42, 0.27, 0.27]));
    for (let i = 0; i < 4; i++) ball.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.02), basic(0xffffff)), -0.08 + i * 0.055, 0.26, 0));
    const runner = guy(0xffb627, { eyes: 'angry', mouth: 'grin', hat: 'cap', shape: 'round' }, { walk: 1.0, arms: [[-0.45, 2.0, 0.6], [0.7, 2.7, -0.4]], tilt: 0.2 });
    at(runner, 1.2, 0, 1.6, 1.5); runner.rotation.y = 1.05; scene.add(runner);
    ball.rotation.set(0, 0, 0.4); hold(runner, 0, ball, [0.1, 0.05, 0.2]);
    const t1 = guy(0x4d8bff, { eyes: 'googly', mouth: 'shocked', hat: 'viking', shape: 'squish' }, { arms: [[-0.6, 2.6, 1.0], [0.6, 2.6, 1.0]], tilt: 1.1 });
    at(t1, -3.6, 1.0, 1.8, 1.5); t1.rotation.y = 1.3; t1.userData.shadow.visible = false; scene.add(t1);
    const t2 = guy(0xff5a5f, { eyes: 'angry', mouth: 'open', hat: 'horns', shape: 'tall' }, { walk: -0.8, arms: [[-0.6, 2.9, 0.9], [0.6, 2.9, 0.9]], tilt: 0.35 });
    at(t2, -6.6, 0, -0.4, 1.5); t2.rotation.y = 1.15; scene.add(t2);
    for (const [y, z, l] of [[2.4, 1.6, 2.4], [3.2, 1.2, 1.6], [1.6, 2.0, 1.8]]) { const ln = new THREE.Mesh(new THREE.BoxGeometry(l, 0.07, 0.07), basic(0xffffff, { transparent: true, opacity: 0.6 })); at(ln, -0.6 - l / 2, y, z); scene.add(ln); }
    confetti(scene, [0xffd23f, 0xffffff, 0x3fbf5a, 0xff5d8f], 40, [[-12, 12], [6, 12], [-8, 2]]);
    return finish(scene, camera([0, 6.4, 21], [0, 3.6, 0], 36));
  };

  // ---------- Final Hand: the showdown. A royal flush, a smug winner, a sweating rival ----------
  SCENES.poker = () => {
    const pal = { a: 0xe0b04a, b: 0xff5d8f, bg: 0x101f17, floor: 0x14532d, glow: 0xe0b04a };
    const scene = setStage(pal, { focus: [0.5, 0.4], noStage: true });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), toon(0x2a1a14)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const tbl = new THREE.Group();
    tbl.add(at(outlined(new THREE.CylinderGeometry(7.2, 7.2, 0.5, 72), 0x6a3d20, 0.01), 0, 2.2, 0));
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.6, 0.52, 72), toon(0x1f7a4a)); tbl.add(at(felt, 0, 2.22, 0));
    tbl.add(at(outlined(new THREE.CylinderGeometry(1.2, 1.8, 2.0, 32), 0x4a2a14, 0.03), 0, 1.0, 0));
    scene.add(shadows(tbl));
    const p = prop('poker', 1.3, 1.15, 0, 2.6, 0.4, 0.0); scene.add(p);
    const bb = new THREE.Box3().setFromObject(p); p.position.y += 2.48 - bb.min.y;
    const smug = guy(0xb56cff, { eyes: 'happy', mouth: 'smirk', hat: 'tophat', face: 'shades', shape: 'round' }, { arms: [[-0.6, 1.9, 1.0], [0.4, 2.3, 1.0]] });
    at(smug, -4.2, 0, -1.4, 1.75); smug.rotation.y = 0.5; scene.add(smug);
    const sweat = guy(0x2ec4b6, { eyes: 'googly', mouth: 'shocked', hat: 'cowboy', shape: 'tall' }, { arms: [[-0.3, 3.1, 0.6], [0.3, 3.1, 0.6]], head: [0.1, -0.2, 0] });
    at(sweat, 4.4, 0, -1.4, 1.75); sweat.rotation.y = -0.5; scene.add(sweat);
    for (const [x, y, z] of [[5.5, 7.4, -0.6], [5.8, 6.8, -0.4]]) { const d = new THREE.Mesh(SPH, basic(0x9fe0ff)); at(d, x, y, z, [0.1, 0.16, 0.1]); scene.add(d); }
    // chips scattered on the felt
    const chipCols = [0xff5d8f, 0x4d8bff, 0xffffff, 0xe0b04a, 0x1d1a2e];
    for (let i = 0; i < 26; i++) { const c = outlined(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 24), chipCols[i % 5], 0.06); const a = i * 2.4, r = 2.8 + (i % 4) * 0.7; at(c, Math.cos(a) * r, 2.54 + Math.floor(i / 9) * 0.13, Math.sin(a) * r * 0.55 + 1.6); scene.add(shadows(c)); }
    confetti(scene, [0xe0b04a, 0xffffff], 24, [[-12, 12], [7, 12], [-8, -2]]);
    return finish(scene, camera([0, 7.2, 16], [0, 4.2, 0], 36));
  };

  // ---------- Bonus Stars: the awards. A gold star on a stand, a winner taking a bow ----------
  SCENES.bonus = () => {
    const pal = { a: 0xffd23f, b: 0xff5d8f, bg: 0x2a1140, floor: 0x4a2066, glow: 0xffd23f };
    const scene = setStage(pal, { focus: [0.5, 0.34] });
    const starGeo = (() => { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1; const px = Math.cos(a) * r, py = Math.sin(a) * r; i ? sh.lineTo(px, py) : sh.moveTo(px, py); } return new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3 }); })();
    const big = outlined(starGeo, 0xffd23f, 0.04); at(big, 0, 6.8, -1.6, 2.4); big.rotation.y = -0.2; scene.add(shadows(big));
    const glow = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), basic(0xfff1a8, { transparent: true, opacity: 0.25, depthWrite: false })); at(glow, 0, 7, -2.4); scene.add(glow);
    // the winner's podium step
    scene.add(shadows(at(outlined(roundBox(3.6, 1.4, 3, 0.18), 0xff5d8f, 0.02), 0, 0.7, 0.4)));
    const win = guy(0xffb627, { eyes: 'stars', mouth: 'grin', hat: 'crown', shape: 'round' }, { cheer: true });
    at(win, 0, 1.4, 0.4, 1.5); scene.add(win);
    const medal = new THREE.Group(); medal.add(at(outlined(starGeo, 0xffd23f, 0.06), 0, 0, 0, 0.32)); medal.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 24, Math.PI), toon(0xff5d8f)), 0, 0.3, -0.1)); medal.children[1].rotation.z = 0;
    at(medal, 0, 1.4 + 2.15 * 1.5 * 0.78 / 1.2, 0.4 + 0.75); scene.add(medal);
    const clap = (color, look, x, rot) => { const b = guy(color, look, { arms: [[-0.08, 2.4, 0.95], [0.08, 2.5, 0.95]] }); at(b, x, 0, 2.6, 1.45); b.rotation.y = rot; scene.add(b); };
    clap(0x2ec4b6, { eyes: 'happy', mouth: 'open', hat: 'party', shape: 'tall' }, -5.8, 0.6);
    clap(0xff7ac6, { eyes: 'hearts', mouth: 'smile', hat: 'bow', shape: 'squish' }, 5.8, -0.6);
    for (const [x, y, z, s2] of [[-4.2, 9.4, -2, 0.6], [4.6, 9.8, -3, 0.5], [-8.4, 6.6, -1, 0.4], [8.6, 6.2, -1, 0.45], [2.8, 4.6, 1.4, 0.3]]) sparkle(scene, x, y, z, s2, 0xfff1a8);
    confetti(scene, [0xffd23f, 0xff5d8f, 0x2ec4b6, 0xffffff], 60);
    return finish(scene, camera([0, 5.0, 21], [0, 4.8, 0], 36));
  };

  window.keyart = async (id) => { await document.fonts.ready; return SCENES[id] ? SCENES[id]() : null; };
  window.keyartIds = () => Object.keys(SCENES);
})();
