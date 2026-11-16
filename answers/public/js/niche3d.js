// Niche in 3D: the reveal is a space race. Everyone's UFO sits on a launch pad on top of a 3D Earth;
// on the countdown they blast UPWARD one after another, and the more niche your answer, the higher
// you fly, past the Moon, Mars, Saturn and Neptune toward a spiral galaxy. The camera rides with the
// leader, then pulls back to show the whole race. The deepest UFO gets a gold crown and fireworks.
//   A.niche3d.play(hostElement, lanes, { title, foot }) · A.niche3d.stop()
// lanes: [{ id, color, look, depth 0..1, delay seconds, title html, sub html, best, quiet }]
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const TOP = 60;                 // altitude of depth 1 (the edge of the galaxy)
const MARKS = [[0.2, 'The Moon'], [0.4, 'Mars'], [0.6, 'Saturn'], [0.8, 'Neptune'], [1, 'Edge of the galaxy']];
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- textures, made once ----------
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const r = rng(7);
  const earth = canvasTex(1024, 512, (x, W, H) => {
    const sea = x.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#1b4f8f'); sea.addColorStop(0.5, '#1f6fb8'); sea.addColorStop(1, '#1b4f8f');
    x.fillStyle = sea; x.fillRect(0, 0, W, H);
    // Continents: clusters of soft blobs, green in the middle latitudes, sandy near the tropics
    for (let c = 0; c < 9; c++) {
      const cx = r() * W, cy = H * (0.2 + r() * 0.6), n = 40 + r() * 60;
      for (let i = 0; i < n; i++) {
        const px = cx + (r() - 0.5) * 220, py = cy + (r() - 0.5) * 140, rad = 8 + r() * 30;
        const lat = Math.abs(py / H - 0.5);
        x.fillStyle = lat < 0.12 ? (r() < 0.5 ? '#c9b37a' : '#5f9a43') : r() < 0.3 ? '#3f7a34' : '#4f8c3c';
        x.beginPath(); x.ellipse(px, py, rad * 1.4, rad, r() * 3, 0, Math.PI * 2); x.fill();
        for (const off of [-W, W]) { x.beginPath(); x.ellipse(px + off, py, rad * 1.4, rad, 0, 0, Math.PI * 2); x.fill(); }
      }
    }
    x.fillStyle = '#eef6ff'; x.fillRect(0, 0, W, H * 0.07); x.fillRect(0, H * 0.93, W, H * 0.07);
  });
  const clouds = canvasTex(1024, 512, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    for (let i = 0; i < 170; i++) {
      const px = r() * W, py = H * (0.1 + r() * 0.8), w = 20 + r() * 80;
      x.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.16})`;
      x.beginPath(); x.ellipse(px, py, w, w * 0.22, 0, 0, Math.PI * 2); x.fill();
    }
  });
  const banded = (cols, seed) => canvasTex(256, 256, (x, W, H) => {
    const rr = rng(seed);
    for (let y = 0; y < H; y += 2) { x.fillStyle = cols[Math.floor((Math.sin(y * 0.09 + rr() * 0.4) * 0.5 + 0.5) * cols.length) % cols.length]; x.fillRect(0, y, W, 2); }
  });
  const cratered = (base, dark, seed) => canvasTex(512, 256, (x, W, H) => {
    const rr = rng(seed);
    x.fillStyle = base; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const px = rr() * W, py = rr() * H, rad = 2 + rr() * 16; x.fillStyle = dark; x.globalAlpha = 0.25 + rr() * 0.35; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill(); }
    x.globalAlpha = 1;
  });
  const glow = canvasTex(256, 256, (x, W) => {
    const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  });
  const galaxy = canvasTex(512, 512, (x, W) => {
    x.translate(W / 2, W / 2);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, W / 2);
    g.addColorStop(0, 'rgba(255,240,220,1)'); g.addColorStop(0.15, 'rgba(255,190,240,.6)'); g.addColorStop(1, 'rgba(60,20,120,0)');
    x.fillStyle = g; x.fillRect(-W / 2, -W / 2, W, W);
    const rr = rng(3);
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 900; i++) {
      const t = i / 900, a = arm * 2.094 + t * 7, rad = t * W * 0.46, s = (1 - t) * 3 + 0.6;
      x.fillStyle = `hsla(${280 - t * 80 + rr() * 30},90%,${70 + rr() * 25}%,${0.5 * (1 - t) + 0.15})`;
      x.beginPath(); x.arc(Math.cos(a) * rad + (rr() - 0.5) * 18, Math.sin(a) * rad * 0.55 + (rr() - 0.5) * 12, s, 0, Math.PI * 2); x.fill();
    }
  });
  const ring = canvasTex(512, 8, (x, W, H) => {
    for (let i = 0; i < W; i++) { const a = (Math.sin(i * 0.25) * 0.5 + 0.5) * 0.6 + 0.2; x.fillStyle = `rgba(230,205,160,${i < 30 || i > W - 20 ? 0 : a})`; x.fillRect(i, 0, 1, H); }
  });
  const trail = canvasTex(4, 256, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }, false);
  TEX = { earth, clouds, glow, galaxy, ring, trail,
    moon: cratered('#bdbdc4', '#6d6d78', 11), mars: cratered('#c1532f', '#7a2b16', 12),
    saturn: banded(['#e6cf98', '#d8b878', '#c9a466', '#ecdcb0'], 13), neptune: banded(['#3d6fe0', '#4f86f0', '#2f58c4', '#6a9cf5'], 14) };
  return TEX;
}

// ---------- the scene ----------
let cur = null;

function stop() {
  if (!cur) return;
  cancelAnimationFrame(cur.raf);
  cur.ro.disconnect();
  cur.renderer.dispose();
  cur.wrap.remove();
  cur = null;
}

function ufo(color, look, best) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), new THREE.MeshStandardMaterial({ color: c, metalness: 0.55, roughness: 0.28 }));
  hull.scale.set(1.7, 0.38, 1.7);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.55), metalness: 0.7, roughness: 0.35 }));
  belly.scale.set(1.05, 0.55, 1.05); belly.position.y = -0.12;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.09, 12, 64), new THREE.MeshStandardMaterial({ color: best ? 0xf2c14e : 0xd9dee8, metalness: 0.9, roughness: 0.2 }));
  rim.rotation.x = Math.PI / 2;
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 10, 48), new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.5) }));
  glowRing.rotation.x = Math.PI / 2; glowRing.position.y = -0.38;
  const lights = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfff3a0 : 0x9ff7ff }));
    l.position.set(Math.cos(a) * 1.42, 0.08, Math.sin(a) * 1.42);
    lights.push(l); g.add(l);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.12, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfefff, transparent: true, opacity: 0.28, metalness: 0.1, roughness: 0.05, depthWrite: false }));
  dome.position.y = 0.18;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0x2a2d38, roughness: 0.6 }));
  seat.position.set(0, 0.22, -0.12);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.08), seat.material);
  back.position.set(0, 0.45, -0.5); back.rotation.x = -0.15;
  g.add(hull, belly, rim, glowRing, dome, seat, back);
  // The pilot: the player's own character, sitting in the dome
  let pilot = null;
  if (A.stage3d && A.stage3d.makeNoodle) {
    try { pilot = A.stage3d.makeNoodle(color, look); pilot.userData.sitting = true; pilot.scale.setScalar(0.41); pilot.position.set(0, 0.2, -0.12); g.add(pilot); } catch { pilot = null; }
  }
  // Thruster: a flickering flame cone and a glow under the saucer
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  flame.rotation.x = Math.PI; flame.position.y = -1.6;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.6, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.rotation.x = Math.PI; core.position.y = -1.15;
  g.add(flame, core);
  // A crown floats over the winner
  let crown = null;
  if (best) {
    crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide }));
    crown.add(band);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), band.material); sp.position.set(Math.cos(a) * 0.4, 0.27, Math.sin(a) * 0.4); crown.add(sp); }
    crown.position.y = 1.75; crown.visible = false;
    g.add(crown);
  }
  g.userData = { lights, flame, core, pilot, crown, glowRing };
  return g;
}

function play(host, lanes, opts = {}) {
  stop();
  const T = textures();
  const wrap = document.createElement('div');
  wrap.className = 'n3';
  wrap.innerHTML = `<canvas></canvas><div class="n3-title">${opts.title || ''}</div><div class="n3-count"></div><div class="n3-labels"></div><div class="n3-marks"></div>${opts.foot ? `<div class="n3-foot">${opts.foot}</div>` : ''}`;
  host.innerHTML = '';
  host.appendChild(wrap);
  const canvas = wrap.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { wrap.remove(); return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03040c);
  scene.fog = new THREE.FogExp2(0x03040c, 0.0035);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);

  // Light: a sun off to the side, a little fill, and a warm bounce from the Earth below
  scene.add(new THREE.AmbientLight(0x6070a0, 0.65));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.6); sun.position.set(-40, 30, 30); scene.add(sun);
  const bounce = new THREE.HemisphereLight(0x8fb8ff, 0x1d3f7a, 0.5); scene.add(bounce);

  // Stars: three layers at different distances so they parallax as the camera climbs
  const starLayers = [];
  for (const [n, spread, size, op] of [[1600, 900, 1.6, 0.9], [900, 500, 2.2, 0.8], [260, 260, 3.2, 0.95]]) {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), rr = rng(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rr() - 0.5) * spread * 2; pos[i * 3 + 1] = -40 + rr() * (TOP + 220); pos[i * 3 + 2] = -60 - rr() * spread;
      const tint = rr(); col.set(tint < 0.15 ? [1, 0.8, 0.7] : tint < 0.3 ? [0.75, 0.85, 1] : [1, 1, 1], i * 3);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: T.glow, vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, fog: false }));
    scene.add(pts); starLayers.push(pts);
  }
  // Nebula clouds deeper up
  const nebulae = [];
  const nr = rng(5);
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: new THREE.Color().setHSL(0.65 + nr() * 0.3, 0.8, 0.5), transparent: true, opacity: 0.18 + nr() * 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set((nr() - 0.5) * 160, 15 + nr() * (TOP + 40), -120 - nr() * 80); s.scale.setScalar(50 + nr() * 70);
    scene.add(s); nebulae.push(s);
  }

  // Earth: oceans, continents, a cloud layer and a glowing atmosphere. Its top is at y = 0.
  const R = 46;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshStandardMaterial({ map: T.earth, roughness: 0.85, metalness: 0 }));
  earth.position.y = -R; earth.rotation.x = Math.PI / 2 - 0.35; // tip it so the launch site is near the equator, not the ice cap
  const cloudsM = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 96, 64), new THREE.MeshStandardMaterial({ map: T.clouds, transparent: true, depthWrite: false, roughness: 1 }));
  cloudsM.position.copy(earth.position); cloudsM.rotation.x = earth.rotation.x;
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, 64, 48), new THREE.MeshBasicMaterial({ color: 0x5fb4ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false }));
  atmo.position.copy(earth.position);
  scene.add(earth, cloudsM, atmo);

  // Lanes across the top of the Earth
  const N = Math.max(1, lanes.length), gap = 4.6, W = (N - 1) * gap;
  const xOf = i => -W / 2 + i * gap;
  const groundY = x => Math.sqrt(Math.max(0, R * R - x * x)) - R; // the curve of the Earth

  // Planets along the climb, alternating sides
  const side = W / 2 + 13;
  const planet = (tex, rad, y, x, extra) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 48, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    m.position.set(x, y, -14); scene.add(m);
    if (extra) extra(m);
    return m;
  };
  const moon = planet(T.moon, 2.6, TOP * 0.2, -side, null);
  const mars = planet(T.mars, 3.2, TOP * 0.4, side, null);
  const saturn = planet(T.saturn, 4.4, TOP * 0.6, -side - 2, m => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 9.5, 96), new THREE.MeshBasicMaterial({ map: T.ring, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    // map the stripe texture across the ring's width
    const uv = ring.geometry.attributes.uv, p = ring.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, (d - 5.6) / 3.9, 0.5); }
    ring.rotation.x = Math.PI / 2.4; m.add(ring);
  });
  const neptune = planet(T.neptune, 3.6, TOP * 0.8, side + 1, null);
  const galaxy = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.galaxy, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  galaxy.position.set(0, TOP + 16, -70); galaxy.scale.setScalar(70);
  scene.add(galaxy);
  const planets = [moon, mars, saturn, neptune];

  // The UFOs, their launch pads and trails
  const order = lanes.map((l, i) => ({ ...l, i }));
  const best = Math.max(0, ...lanes.map(l => (l.quiet ? -1 : l.depth)));
  const ships = order.map(l => {
    const x = xOf(l.i), gy = groundY(x);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.35, 32), new THREE.MeshStandardMaterial({ color: 0x3a3f4c, metalness: 0.6, roughness: 0.4 }));
    pad.position.set(x, gy + 0.1, 0);
    const padGlow = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.55, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.color), transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    padGlow.rotation.x = -Math.PI / 2; padGlow.position.set(x, gy + 0.3, 0);
    const isBest = !l.quiet && l.depth === best && best > 0;
    const u = ufo(l.color, l.look, isBest);
    u.position.set(x, gy + 1.2, 0);
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.color).lerp(new THREE.Color(0xffffff), 0.35), map: T.trail, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    trail.visible = false;
    scene.add(pad, padGlow, u, trail);
    const label = document.createElement('div');
    label.className = 'n3-label' + (isBest ? ' best' : '') + (l.quiet ? ' quiet' : '');
    label.innerHTML = `<b>${l.title || ''}</b><small>${l.sub || ''}</small>`;
    wrap.querySelector('.n3-labels').appendChild(label);
    const target = gy + 1.2 + (l.quiet ? 0 : 3 + l.depth * TOP);
    return { l, u, trail, label, x, y0: gy + 1.2, target, launchAt: 1.6 + l.delay, dur: 1.8 + l.depth * 2.4, isBest, arrived: false, padGlow };
  });

  // Landmark labels
  const markEls = MARKS.map(([k, name]) => { const el = document.createElement('span'); el.textContent = name; wrap.querySelector('.n3-marks').appendChild(el); return { y: 3 + k * TOP, el }; });

  // Spark particles: thruster exhaust and the winner's fireworks
  const MAXP = 1600;
  const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.35, map: T.glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  let pNext = 0;
  const emit = (x, y, z, vx, vy, vz, color, life) => { const i = pNext; pNext = (pNext + 1) % MAXP; pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3); pCol.set([color.r, color.g, color.b], i * 3); pLife[i] = life; };
  const burst = (x, y, z) => { for (let k = 0; k < 220; k++) { const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 6 + Math.random() * 9; const c = new THREE.Color().setHSL(Math.random() < 0.5 ? 0.12 : Math.random(), 1, 0.6); emit(x, y, z, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp, c, 1.6 + Math.random()); } };

  // Size to the host
  const resize = () => {
    const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

  const start = performance.now() / 1000;
  const v = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 6, 34), camLook = new THREE.Vector3(0, 3, 0);
  const lastLaunch = Math.max(...ships.map(s => s.launchAt + s.dur));
  let prev = start;
  const countEl = wrap.querySelector('.n3-count');

  const frame = () => {
    cur.raf = requestAnimationFrame(frame);
    const now = performance.now() / 1000, t = now - start, dt = Math.min(0.05, now - prev); prev = now;
    // Countdown before liftoff
    const cd = 1.6 - t;
    const cdText = cd > 1.1 ? '3' : cd > 0.6 ? '2' : cd > 0.1 ? '1' : cd > -0.6 ? 'LIFTOFF!' : '';
    if (countEl.textContent !== cdText) { countEl.textContent = cdText; countEl.classList.remove('pop'); void countEl.offsetWidth; if (cdText) countEl.classList.add('pop'); }

    let lead = 0;
    for (const s of ships) {
      const u = s.u, d = u.userData;
      const k = (t - s.launchAt) / s.dur;
      const flying = k > 0 && !s.l.quiet;
      const p = s.l.quiet ? 0 : easeIO(k);
      // A little rumble on the pad, then up with a gentle weave
      const rumble = k > -0.6 && k < 0.05 ? Math.sin(t * 60) * 0.05 : 0;
      u.position.y = s.y0 + (s.target - s.y0) * p;
      u.position.x = s.x + rumble + (flying && k < 1 ? Math.sin(k * 9 + s.l.i) * 0.35 * (1 - k) : 0);
      u.rotation.y = t * (flying && k < 1 ? 5 : 0.8) + s.l.i;
      u.rotation.z = flying && k < 1 ? Math.sin(t * 3 + s.l.i) * 0.08 : Math.sin(t * 1.3 + s.l.i) * 0.03;
      if (k > 0 && k < 1.05) u.position.y += 0; // flight
      if (k >= 1) u.position.y += Math.sin(t * 1.6 + s.l.i) * 0.18; // hover where it stopped
      d.lights.forEach((l, i) => { l.visible = Math.floor(t * 6 + i) % 3 !== 0; });
      const thrust = flying && k < 1 ? 1 : k >= 1 ? 0.25 : (k > -0.6 ? 0.45 : 0.12);
      d.flame.visible = d.core.visible = thrust > 0.15;
      const fl = thrust * (0.85 + Math.random() * 0.3);
      d.flame.scale.set(0.8 + thrust * 0.4, fl, 0.8 + thrust * 0.4); d.core.scale.set(1, fl, 1);
      d.flame.position.y = -0.4 - 1.3 * fl; d.core.position.y = -0.4 - 0.8 * fl;
      if (d.pilot && A.stage3d.animateNoodle) A.stage3d.animateNoodle(d.pilot, t);
      // Exhaust sparks while climbing
      if (flying && k < 1) for (let n = 0; n < 3; n++) emit(u.position.x + (Math.random() - 0.5) * 0.6, u.position.y - 1.2, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2, -6 - Math.random() * 6, (Math.random() - 0.5) * 2, new THREE.Color(Math.random() < 0.5 ? 0xffc46b : 0xfff1c4), 0.5 + Math.random() * 0.4);
      // Trail from the pad up to the ship
      const h = u.position.y - s.y0;
      s.trail.visible = !s.l.quiet && k > 0;
      if (s.trail.visible) { s.trail.scale.y = Math.max(0.01, h); s.trail.position.set(s.x, s.y0 + h / 2 - 0.6, -0.2); s.trail.material.opacity = 0.4 * (k >= 1 ? 0.55 : 1); }
      s.padGlow.material.opacity = 0.5 + 0.4 * Math.sin(t * 4 + s.l.i);
      if (k >= 1 && !s.arrived) {
        s.arrived = true;
        s.label.classList.add('in');
        if (s.isBest) { burst(u.position.x, u.position.y + 1, 0); if (d.crown) d.crown.visible = true; }
      }
      if (d.crown && d.crown.visible) { d.crown.rotation.y = t * 1.5; d.crown.position.y = 1.75 + Math.sin(t * 2.5) * 0.12; }
      if (flying) lead = Math.max(lead, u.position.y);
      // Label under each ship
      v.set(u.position.x, u.position.y - 1.6, 0).project(camera);
      s.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(-50%, 0)`;
    }
    // Sparks physics
    for (let i = 0; i < MAXP; i++) {
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -9999; continue; }
      pLife[i] -= dt;
      pVel[i * 3 + 1] -= 3 * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      const f = Math.min(1, pLife[i]); pCol[i * 3] *= 0.985 + 0.015 * f; pCol[i * 3 + 1] *= 0.985 + 0.015 * f; pCol[i * 3 + 2] *= 0.985 + 0.015 * f;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

    // Camera: close on the pads for the countdown, ride with the leader, then pull back to see everyone
    const fovY = camera.fov * Math.PI / 180, fitW = (W / 2 + 6) / (Math.tan(fovY / 2) * camera.aspect);
    const highest = Math.max(...ships.map(s => s.target));
    const pull = easeIO((t - lastLaunch - 0.3) / 2.2);
    let wantY, wantZ;
    if (t < 1.8) { wantY = 4 + t * 0.6; wantZ = Math.max(26, fitW * 0.8); }
    else { wantY = Math.max(5, lead - 2); wantZ = Math.max(24, fitW * 0.75); }
    const overviewH = highest + 6, overviewZ = Math.max(fitW, (overviewH / 2 + 4) / Math.tan(fovY / 2));
    wantY = wantY * (1 - pull) + (overviewH / 2 - 1) * pull;
    wantZ = wantZ * (1 - pull) + overviewZ * pull;
    camPos.lerp(new THREE.Vector3(Math.sin(t * 0.25) * 3, wantY + 2, wantZ), Math.min(1, dt * 2.5));
    camLook.lerp(new THREE.Vector3(0, wantY, 0), Math.min(1, dt * 3));
    camera.position.copy(camPos); camera.lookAt(camLook);

    // The world turns
    earth.rotation.z += dt * 0.02; cloudsM.rotation.z += dt * 0.032;
    planets.forEach((p, i) => { p.rotation.y += dt * (0.2 + i * 0.05); });
    galaxy.material.rotation = t * 0.04;
    starLayers.forEach((s, i) => { s.position.y = -camPos.y * (0.15 + i * 0.25); });
    nebulae.forEach((n, i) => { n.material.opacity = 0.16 + 0.08 * Math.sin(t * 0.5 + i); });
    // Landmark names beside the climb
    for (const m of markEls) {
      v.set(-W / 2 - 3.5, m.y, 0).project(camera);
      const vis = v.z < 1 && v.y > -1.05 && v.y < 1.05;
      m.el.style.opacity = vis ? 1 : 0;
      m.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(-100%, -50%)`;
    }
    renderer.render(scene, camera);
  };
  cur = { wrap, renderer, ro, raf: 0 };
  frame();
  return true;
}

A.niche3d = { play, stop };
