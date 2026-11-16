// Ballpark in 3D: the reveal is a night game at a ballpark. Every guess is a ball hit from home plate
// in the player's color; it lands as far out as the guess is big (on a ratio scale, like the number
// line it replaces), and that player's character pops up where it landed. Then a glowing line sweeps
// across the field at the real answer, a giant marker rises with the number, and whoever landed
// closest cheers under fireworks. The camera starts behind the plate, follows the hits, then rises.
//   A.ballpark3d.play(host, { answer, label, unit, guesses: [{ id, color, look, value, name, text, sub, win }] }) · stop()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const short = n => n >= 1e12 ? +(n / 1e12).toFixed(1) + 'T' : n >= 1e9 ? +(n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(+n.toFixed(n < 10 ? 2 : 0));

let TEX = null;
function textures() {
  if (TEX) return TEX;
  const grass = canvasTex(512, 512, (x, W, H) => {
    // Mowed stripes, plus a little noise so it doesn't look flat
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#2f7d32' : '#3a8f3c'; x.fillRect(0, (i * H) / 16, W, H / 16); }
    const r = rng(4);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.04})`; x.fillRect(r() * W, r() * H, 2, 2); }
  });
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(6, 6);
  const dirt = canvasTex(256, 256, (x, W, H) => {
    x.fillStyle = '#a8673a'; x.fillRect(0, 0, W, H);
    const r = rng(5);
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '60,30,10' : '230,180,130'},${0.08 + r() * 0.1})`; x.fillRect(r() * W, r() * H, 2, 2); }
  });
  dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping; dirt.repeat.set(4, 4);
  const glow = canvasTex(128, 128, (x, W) => {
    const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  });
  TEX = { grass, dirt, glow };
  return TEX;
}
function textSprite(text, { size = 64, color = '#ffffff', bg = null, pad = 18 } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + pad * 2, h = size + pad * 2;
  c.width = w; c.height = h;
  x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, h / 3); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, w / 2, h / 2 + size * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.userData.aspect = w / h;
  return s;
}

let cur = null;
function stop() {
  if (!cur) return;
  cancelAnimationFrame(cur.raf); cur.ro.disconnect(); cur.renderer.dispose(); cur.wrap.remove(); cur = null;
}

function play(host, q) {
  stop();
  const T = textures();
  const wrap = document.createElement('div');
  wrap.className = 'b3';
  wrap.innerHTML = `<canvas></canvas><div class="b3-q">${q.questionHtml || ''}</div><div class="b3-labels"></div><div class="b3-answer"></div>${q.footHtml ? `<div class="b3-foot">${q.footHtml}</div>` : ''}`;
  host.innerHTML = ''; host.appendChild(wrap);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: true }); } catch { wrap.remove(); return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a18);
  scene.fog = new THREE.Fog(0x070a18, 140, 320);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  scene.add(new THREE.AmbientLight(0x8090c0, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e0, 2.2); key.position.set(30, 80, 40); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x1e3a1c, 0.7));

  // Distance is ACCURACY: how far the ball goes depends on how close the guess was to the answer
  // (on the same ratio scale as the points). Way off = a dribble a few feet in front of the plate;
  // within about 10% = over the wall for a home run, whatever size the answer is.
  const R0 = 3, R1 = 92, WALL = R1 + 6, HR = 0.955;
  const acc = v => Math.max(0, 1 - Math.abs(Math.log10(v / q.answer)));
  const distAcc = k => R0 + Math.pow(Math.min(1, k / HR), 1.7) * (WALL - 3 - R0);
  const dist = v => (acc(v) >= HR ? WALL + 14 + (acc(v) - HR) * 120 : distAcc(acc(v)));
  const SPAN = Math.PI / 2; // fair territory: 90 degrees, centred straight out (-z)
  const at = (r, a) => new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r);

  // ---- the ballpark ----
  const sector = (r, color, map, y = 0) => {
    const g = new THREE.CircleGeometry(r, 96, Math.PI / 2 - SPAN / 2, SPAN);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, map, roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = 0; m.position.y = y;
    // CircleGeometry's angle 90° points along +y, which after the rotation is straight out (-z)
    return m;
  };
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x14301a, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2; outside.position.y = -0.05; scene.add(outside);
  scene.add(sector(R1 + 6, 0xffffff, T.grass, 0));
  scene.add(sector(30, 0xffffff, T.dirt, 0.02));
  // Infield grass diamond
  const diamond = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.grass, roughness: 0.95 }));
  diamond.rotation.x = -Math.PI / 2; diamond.rotation.z = Math.PI / 4; diamond.position.set(0, 0.04, -13.4); scene.add(diamond);
  // Bases and home plate
  const baseM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  for (const [x, z] of [[13.4, -13.4], [0, -26.8], [-13.4, -13.4]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 1), baseM); b.position.set(x, 0.1, z); b.rotation.y = Math.PI / 4; scene.add(b); }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 5), baseM); plate.position.set(0, 0.07, 0); plate.rotation.y = Math.PI; scene.add(plate);
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.35, 32), new THREE.MeshStandardMaterial({ map: T.dirt, roughness: 1 })); mound.position.set(0, 0.17, -13.4); scene.add(mound);
  // Foul lines
  for (const s of [-1, 1]) {
    const len = R1 + 6, l = new THREE.Mesh(new THREE.PlaneGeometry(0.35, len), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    l.rotation.x = -Math.PI / 2; l.rotation.z = -s * SPAN / 2; l.position.copy(at(len / 2, s * SPAN / 2)); l.position.y = 0.06; scene.add(l);
  }
  // Outfield wall with a yellow top line, and stands rising behind it
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 6, R1 + 6, 4, 96, 1, true, -SPAN / 2 - 0.02, SPAN + 0.04), new THREE.MeshStandardMaterial({ color: 0x163d2a, side: THREE.DoubleSide, roughness: 0.8 }));
  wall.rotation.y = Math.PI; wall.position.y = 2; scene.add(wall);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 6.05, R1 + 6.05, 0.3, 96, 1, true, -SPAN / 2 - 0.02, SPAN + 0.04), new THREE.MeshBasicMaterial({ color: 0xf2c14e, side: THREE.DoubleSide }));
  cap.rotation.y = Math.PI; cap.position.y = 4.1; scene.add(cap);
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 40, R1 + 8, 26, 96, 1, true, -SPAN / 2 - 0.4, SPAN + 0.8), new THREE.MeshStandardMaterial({ color: 0x1d2236, side: THREE.DoubleSide, roughness: 0.9 }));
  stands.rotation.y = Math.PI; stands.position.y = 15; scene.add(stands);
  // The crowd: thousands of little dots on the stands, some flashing cameras
  const CN = 3500, cPos = new Float32Array(CN * 3), cCol = new Float32Array(CN * 3), cr = rng(9);
  for (let i = 0; i < CN; i++) {
    const a = (cr() - 0.5) * (SPAN + 0.7), k = cr(), r = R1 + 9 + k * 30, y = 3 + k * 25;
    const p = at(r, a); cPos.set([p.x, y, p.z], i * 3);
    const c = new THREE.Color().setHSL(cr(), 0.5, 0.45 + cr() * 0.3); cCol.set([c.r, c.g, c.b], i * 3);
  }
  const crowdGeo = new THREE.BufferGeometry(); crowdGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3)); crowdGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  scene.add(new THREE.Points(crowdGeo, new THREE.PointsMaterial({ size: 0.9, vertexColors: true })));
  const flashes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 5, map: T.glow, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(flashes);
  // Light towers with glowing banks of lamps, beams down onto the field
  for (const a of [-SPAN / 2 - 0.25, -0.35, 0.35, SPAN / 2 + 0.25]) {
    const base = at(R1 + 24, a);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 46, 12), new THREE.MeshStandardMaterial({ color: 0x3a3f4c, metalness: 0.5 }));
    pole.position.set(base.x, 23, base.z); scene.add(pole);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 0.8), new THREE.MeshBasicMaterial({ color: 0xfff6dc }));
    bank.position.set(base.x, 47, base.z); bank.lookAt(0, 0, -40); scene.add(bank);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff1c8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.copy(bank.position); halo.scale.setScalar(38); scene.add(halo);
  }
  // Stars
  const SN = 1200, sPos = new Float32Array(SN * 3), sr = rng(2);
  for (let i = 0; i < SN; i++) { const a = sr() * Math.PI * 2, e = 0.15 + sr() * 1.2, r = 400; sPos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r - 60], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.4, color: 0xffffff, sizeAttenuation: false, fog: false })));

  // Accuracy markers on the grass: how far off a guess was to land here
  for (const [k, text] of [[0.3, '5× off'], [0.7, '2× off'], [0.82, '1.5× off'], [0.9, '25% off']]) {
    const r = distAcc(k);
    const arc = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r + 0.14, 96, 1, Math.PI / 2 - SPAN / 2, SPAN), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    arc.rotation.x = -Math.PI / 2; arc.position.y = 0.08; scene.add(arc);
    const label = textSprite(text, { size: 44, color: '#ffffff', bg: 'rgba(10,20,15,.55)' });
    const p = at(r, SPAN / 2 + 0.06); label.position.set(p.x, 1.2, p.z); label.scale.set(2.8 * label.userData.aspect * 0.5, 1.4, 1); scene.add(label);
  }
  // "HOME RUN" painted across the outfield wall
  const hrSign = textSprite('HOME RUN ZONE', { size: 56, color: '#ffd23f', bg: 'rgba(10,30,20,.85)' });
  hrSign.position.set(0, 6.3, -WALL); hrSign.scale.set(6 * hrSign.userData.aspect * 0.5, 3, 1); scene.add(hrSign);

  // The scoreboard in center field: shows ? ? ? and then the real answer before anyone bats
  const sbCanvas = document.createElement('canvas'); sbCanvas.width = 1024; sbCanvas.height = 400;
  const sbTex = new THREE.CanvasTexture(sbCanvas); sbTex.colorSpace = THREE.SRGBColorSpace;
  const drawBoard = shown => {
    const x = sbCanvas.getContext('2d'), W = 1024, H = 400;
    x.fillStyle = '#0b1a12'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#f2c14e'; x.lineWidth = 14; x.strokeRect(7, 7, W - 14, H - 14);
    x.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 18; i < W; i += 12) for (let j = 18; j < H; j += 12) x.fillRect(i, j, 4, 4);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 46px system-ui, sans-serif'; x.fillStyle = '#9fe8bb'; x.fillText('THE ANSWER', W / 2, 70);
    let fs = 150; x.font = `900 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`;
    const txt = shown ? q.answerPlain : '? ? ?';
    while (x.measureText(txt).width > W - 80 && fs > 60) { fs -= 8; x.font = `900 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`; }
    x.fillStyle = shown ? '#ffe08a' : '#6b7a70'; x.shadowColor = '#ffb020'; x.shadowBlur = shown ? 30 : 0; x.fillText(txt, W / 2, 205); x.shadowBlur = 0;
    x.font = '600 44px system-ui, sans-serif'; x.fillStyle = '#cfe9d8'; x.fillText(q.unitPlain || '', W / 2, 330);
    sbTex.needsUpdate = true;
  };
  drawBoard(false);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(46, 18), new THREE.MeshBasicMaterial({ map: sbTex }));
  board.position.set(0, 44, -WALL - 44); scene.add(board);
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(48, 20, 1.5), new THREE.MeshStandardMaterial({ color: 0x1b1f2a, metalness: 0.5 }));
  boardFrame.position.set(0, 44, -WALL - 45); scene.add(boardFrame);
  for (const sx of [-14, 14]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(2, 36, 2), boardFrame.material); leg.position.set(sx, 17, -WALL - 45); scene.add(leg); }

  // ---- the hits ----
  const n = q.guesses.length;
  const ordered = q.guesses.slice().sort((x, y) => acc(x.value) - acc(y.value)); // worst bats first, best last
  const hits = ordered.map((g, i) => {
    const a = n > 1 ? (-0.32 + (0.64 * i) / (n - 1)) * SPAN : 0, r = dist(g.value), land = at(r, a);
    const homer = acc(g.value) >= HR;
    if (homer) land.y = 6 + (r - WALL) * 0.45; // up in the bleachers
    const color = new THREE.Color(g.color);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: color, emissiveIntensity: 0.6, roughness: 0.4 }));
    ball.visible = false; scene.add(ball);
    const TRAIL = 40, tPos = new Float32Array(TRAIL * 3);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    trail.visible = false; trail.frustumCulled = false; scene.add(trail);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(land.x, 0.1, land.z); scene.add(ring);
    let who = null;
    if (A.stage3d && A.stage3d.makeNoodle) { try { who = A.stage3d.makeNoodle(g.color, g.look); who.position.copy(land); who.scale.setScalar(0.001); who.rotation.y = Math.atan2(-land.x, -land.z) + Math.PI; scene.add(who); } catch { who = null; } }
    const label = document.createElement('div');
    label.className = 'b3-label' + (g.win ? ' win' : '');
    label.innerHTML = `<b>${g.name}</b><span>${g.text}</span><small>${g.sub}</small><em>HOME RUN!</em>`;
    wrap.querySelector('.b3-labels').appendChild(label);
    if (homer) label.classList.add('homer');
    return { g, a, r, land, ball, trail, tPos, TRAIL, ring, who, label, homer, launch: 2.2 + i * 0.75, dur: 0.6 + Math.sqrt(r) * 0.22 + (homer ? 0.6 : 0), landed: false, hist: [] };
  });
  const lastLand = Math.max(1, ...hits.map(h => h.launch + h.dur));

  const ansStart = lastLand + 0.3;

  // Fireworks for the closest
  const MAXP = 900, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 1.2, map: T.glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  let pn = 0;
  const burst = (x, y, z, hue) => { for (let k = 0; k < 160; k++) { const i = pn; pn = (pn + 1) % MAXP; const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 8 + Math.random() * 8; pPos.set([x, y, z], i * 3); pVel.set([Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp], i * 3); const c = new THREE.Color().setHSL(hue + Math.random() * 0.08, 1, 0.6); pCol.set([c.r, c.g, c.b], i * 3); pLife[i] = 1.5 + Math.random(); } };
  // A little puff of dirt where a ball lands
  const puff = (x, z) => { for (let k = 0; k < 24; k++) { const i = pn; pn = (pn + 1) % MAXP; const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3; pPos.set([x, 0.3, z], i * 3); pVel.set([Math.cos(a) * sp, 2 + Math.random() * 3, Math.sin(a) * sp], i * 3); pCol.set([0.55, 0.42, 0.3], i * 3); pLife[i] = 0.6 + Math.random() * 0.4; } };
  const winners = hits.filter(h => h.g.win);
  let fired = false, boardShown = false;

  const resize = () => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

  const start = performance.now() / 1000;
  let prev = start;
  const v = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 5, 16), camLook = new THREE.Vector3(0, 3, -30);
  const project = (p, el, dy = 0) => { v.copy(p); v.y += dy; v.project(camera); const vis = v.z < 1; el.style.opacity = vis ? '' : 0; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(-50%, -100%)`; };

  const frame = () => {
    cur.raf = requestAnimationFrame(frame);
    const now = performance.now() / 1000, t = now - start, dt = Math.min(0.05, now - prev); prev = now;
    let follow = null;
    for (const h of hits) {
      const k = (t - h.launch) / h.dur;
      if (k < 0) continue;
      const kk = Math.min(1, k);
      // A high fly ball: up and out, then down onto the grass
      const p = new THREE.Vector3(h.land.x * kk, 1 + (h.land.y - 1) * kk + Math.sin(kk * Math.PI) * (0.4 + h.r * 0.38), h.land.z * kk);
      if (k < 1) { h.ball.visible = true; h.ball.position.copy(p); h.ball.rotation.x += dt * 20; follow = follow || p; h.hist.push(p.clone()); if (h.hist.length > h.TRAIL) h.hist.shift(); }
      h.trail.visible = h.hist.length > 1;
      for (let i = 0; i < h.TRAIL; i++) { const q2 = h.hist[Math.min(h.hist.length - 1, i)] || p; h.tPos.set([q2.x, q2.y, q2.z], i * 3); }
      h.trail.geometry.attributes.position.needsUpdate = true;
      h.trail.material.opacity = k < 1 ? 0.9 : Math.max(0.25, 0.9 - (k - 1) * 0.6);
      if (k >= 1 && !h.landed) { h.landed = true; h.ball.visible = false; h.label.classList.add('in'); h.label.classList.add('scored'); if (h.homer) { burst(h.land.x, h.land.y + 6, h.land.z, 0.12); setTimeout(() => cur && burst(h.land.x - 5, h.land.y + 10, h.land.z, 0.55), 250); if (h.who) h.who.userData.mood = 'cheer'; } else puff(h.land.x, h.land.z); }
      if (h.landed) {
        const s = ease((t - h.launch - h.dur) / 0.35) * 0.9;
        if (h.who) { h.who.scale.setScalar(Math.max(0.001, s) * (h.homer ? 1.6 : 1)); h.who.position.y = h.land.y; A.stage3d.animateNoodle(h.who, t); }
        h.ring.material.opacity = h.homer ? 0 : 0.75;
        project(new THREE.Vector3(h.land.x, h.land.y + (h.who ? (h.homer ? 4.4 : 2.8) : 1), h.land.z), h.label);
      }
    }
    // The scoreboard flips to the answer before anyone bats
    if (!boardShown && t > 0.8) { boardShown = true; drawBoard(true); }
    // After the last hit: the closest cheers under fireworks
    if (!fired && t > ansStart) {
      fired = true;
      for (const w of winners) { if (!w.homer) burst(w.land.x, 12, w.land.z, 0.1); if (w.who) w.who.userData.mood = 'cheer'; w.label.classList.add('champ'); }
    }
    // Sparks
    for (let i = 0; i < MAXP; i++) {
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; continue; }
      pLife[i] -= dt; pVel[i * 3 + 1] -= 9 * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    }
    pGeo.attributes.position.needsUpdate = true;
    // Camera flashes in the stands
    if (Math.random() < 0.3) {
      const fp = new Float32Array(9 * 3); for (let i = 0; i < 9; i++) { const k = (Math.random() * CN) | 0; fp.set([cPos[k * 3], cPos[k * 3 + 1], cPos[k * 3 + 2]], i * 3); }
      flashes.geometry.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    }
    // Camera: behind the plate, then following the hits, then up high over the whole field
    const rise = easeIO((t - ansStart) / 1.8);
    const far = Math.max(40, ...hits.map(h => Math.min(h.r, WALL + 10)));
    let wantPos, wantLook;
    if (t < 2.1) { wantPos = new THREE.Vector3(0, 5 + t, 16); wantLook = new THREE.Vector3(0, 14 + t * 6, -60); }
    else { const f = follow || new THREE.Vector3(0, 0, -far * 0.6); wantPos = new THREE.Vector3(f.x * 0.25, 9 + f.y * 0.25, 14 + f.z * 0.25); wantLook = new THREE.Vector3(f.x * 0.6, f.y * 0.5, f.z); }
    const top = new THREE.Vector3(0, 30 + far * 0.55, 30), topLook = new THREE.Vector3(0, 0, -far * 0.58);
    wantPos.lerp(top, rise); wantLook.lerp(topLook, rise);
    camPos.lerp(wantPos, Math.min(1, dt * 2.2)); camLook.lerp(wantLook, Math.min(1, dt * 2.6));
    camera.position.copy(camPos); camera.lookAt(camLook);
    renderer.render(scene, camera);
  };
  cur = { wrap, renderer, ro, raf: 0 };
  frame();
  return true;
}

A.ballpark3d = { play, stop };
