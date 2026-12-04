// The front door in 3D, drawn behind the two halves of the home screen.
// Left (Multiplayer): a light-up dance floor under a spinning disco ball, coloured beams sweeping,
// a crowd of characters dancing. Right (Daily Games): your own character alone on a little round
// stage under a spotlight, with every game's object standing on the floor around them on a little glowing pad.
// Hovering a half turns its lights up and the other half's down.
// Opening the site plays a short opening: the room starts dark, the sign drops in and buzzes on, the dance
// floor lights up in a wave, the disco ball drops and the dancers pop up, the spotlight thunks on, your character
// drops onto their stage, and the games pop up out of the floor one by one. A click skips it.
//   A.home3d.start(host) · A.home3d.hover('left' | 'right' | null) · A.home3d.refresh()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
let S = null;
let hoverSide = null;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Dark polished boards
function floorTex() {
  const t = canvasTex(1024, 1024, (x, W, H) => {
    x.fillStyle = '#2a1a14'; x.fillRect(0, 0, W, H);
    const rows = 16, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      let px = -((r * 197) % 300);
      while (px < W) {
        const len = 260 + ((r * 53 + px) % 220);
        const l = 14 + ((r * 31 + px * 7) % 9);
        x.fillStyle = `hsl(18, 34%, ${l}%)`;
        x.fillRect(px + 1, r * rh + 1, len - 2, rh - 2);
        x.strokeStyle = 'rgba(255,220,180,.04)'; x.lineWidth = 2;
        for (let g = 0; g < 4; g++) { x.beginPath(); x.moveTo(px + 6, r * rh + 8 + g * 13); x.bezierCurveTo(px + len * .3, r * rh + 4 + g * 13, px + len * .6, r * rh + 14 + g * 13, px + len - 6, r * rh + 8 + g * 13); x.stroke(); }
        px += len;
      }
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, r * rh, W, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}

// A soft glow for the floor under the spotlight and the beams' landing spots
const glowTex = (() => {
  let t;
  return () => t || (t = canvasTex(256, 256, (x, W) => {
    const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  }));
})();

// A cone of light, brightest at its tip and fading toward the floor
function beam(color, len, radius, opacity) {
  const geo = new THREE.ConeGeometry(radius, len, 40, 1, true);
  geo.translate(0, -len / 2, 0); // tip at the origin, pointing down
  const tex = canvasTex(4, 256, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  });
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, alphaMap: tex, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.userData.base = opacity;
  return m;
}

// The disco ball: a sphere of little mirror tiles
function discoBall() {
  const g = new THREE.Group();
  const tiles = new THREE.IcosahedronGeometry(0.62, 3);
  const ball = new THREE.Mesh(tiles, new THREE.MeshPhongMaterial({ color: 0xb8c2d8, specular: 0xffffff, shininess: 120, flatShading: true, emissive: 0x1a1a26 }));
  g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.3 }));
  cap.position.y = 0.66; g.add(cap);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 8, 6), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  rod.position.y = 4.7; g.add(rod);
  // Sparkles that catch the light
  const sp = [];
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1);
    s.position.set(Math.sin(b) * Math.cos(a) * 0.64, Math.cos(b) * 0.64, Math.sin(b) * Math.sin(a) * 0.64);
    s.scale.setScalar(0.22); s.userData.ph = Math.random() * 10;
    ball.add(s); sp.push(s);
  }
  g.userData = { ball, sp };
  return g;
}

const DANCE_COLORS = ['#ff5d8f', '#2ec4b6', '#ffd23f', '#b88cff', '#ff8c42', '#4de1ff'];
const TILE_COLORS = [0xff2e88, 0x4de1ff, 0xffd23f, 0xb88cff, 0x2ec4b6, 0xff8c42];

function build(host) {
  const { makeNoodle } = A.stage3d;
  const wrap = document.createElement('div'); wrap.className = 'home3d';
  host.querySelector('.home-wall').after(wrap);
  const renderer = new THREE.WebGLRenderer({ antialias: A.gfx.aa(), alpha: true });
  renderer.setPixelRatio(A.gfx.ratio(2));
  A.gfx.onChange(() => { try { renderer.setPixelRatio(A.gfx.ratio(2)); } catch {} });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  wrap.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b0712, 22, 40);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0x8a7cff, 0x2a1408, 0.55));
  const fill = new THREE.DirectionalLight(0xffe6d0, 0.6); fill.position.set(0, 8, 10); scene.add(fill);
  // Warm light grazing the boards so the floor reads as wood
  const graze = new THREE.DirectionalLight(0xffb070, 1.1); graze.position.set(0, 2, 14); graze.target.position.set(0, 0, -4); scene.add(graze); scene.add(graze.target);

  // The floor runs the width of the room
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), (() => { const ft = floorTex(); return new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 }); })());
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 3); scene.add(floor);

  // ---------- left: the party ----------
  const L = new THREE.Group(); scene.add(L);
  const tiles = [];
  const TW = 7, TD = 4, ts = 0.92;
  for (let i = 0; i < TW; i++) for (let j = 0; j < TD; j++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ts - 0.06, 0.06, ts - 0.06), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: TILE_COLORS[(i + j) % 6], emissiveIntensity: 0.2, roughness: 0.3 }));
    m.position.set((i - (TW - 1) / 2) * ts, 0.03, (j - (TD - 1) / 2) * ts + 0.6);
    m.userData = { i, j, c: (i * 3 + j) % 6 };
    L.add(m); tiles.push(m);
  }
  const ball = discoBall(); ball.position.set(0, 5.4, 0.3); L.add(ball);
  const beams = [], spots = [];
  for (let k = 0; k < 6; k++) {
    const b = beam(TILE_COLORS[k], 6, 0.9, 0.1); b.position.copy(ball.position); L.add(b);
    b.userData.k = k; beams.push(b);
  }
  for (let k = 0; k < 3; k++) {
    const s = new THREE.SpotLight(TILE_COLORS[k * 2], 60, 14, 0.45, 0.6, 1.4);
    s.position.copy(ball.position); L.add(s); L.add(s.target); spots.push(s);
  }
  const ballLight = new THREE.PointLight(0xffffff, 6, 5); ballLight.position.set(1.2, 5.9, 2); L.add(ballLight);
  const dancers = [];
  const spotsXZ = [[-2.5, -0.2], [-1.1, 1.6], [0.2, -0.4], [1.5, 1.5], [2.7, 0], [-0.4, 2.3]];
  DANCE_COLORS.forEach((c, i) => {
    const look = window.Looks ? Looks.random(2000 + i * 131) : String(i);
    const n = makeNoodle(c, look);
    n.position.set(spotsXZ[i][0], 0.06, spotsXZ[i][1]);
    n.userData.dance = i % 3; n.userData.phase = i * 1.37; n.userData.nextMove = 1 + i * 0.7;
    L.add(n); dancers.push(n);
  });

  // ---------- right: the dailies ----------
  const R = new THREE.Group(); scene.add(R);
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.75, 0.34, 64), new THREE.MeshStandardMaterial({ color: 0x1d1a2c, roughness: 0.4, metalness: 0.3 }));
  plat.position.y = 0.17; R.add(plat);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x5ff5e0 });
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.035, 8, 96), rimMat);
  rimRing.rotation.x = Math.PI / 2; rimRing.position.y = 0.3; R.add(rimRing);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xfff1d6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.36; R.add(pool);
  const cone = beam(0xfff1d6, 7.6, 1.9, 0.13); cone.position.set(0, 7.9, 0); R.add(cone);
  const key = new THREE.SpotLight(0xfff1d6, 90, 16, 0.36, 0.5, 1.2);
  key.position.set(0, 9, 0.5); key.target.position.set(0, 0, 0); R.add(key); R.add(key.target);
  const heroHolder = new THREE.Group(); heroHolder.position.y = 0.34; R.add(heroHolder);
  const ring = new THREE.Group(); R.add(ring);
  // Soft lights over each wing of games
  const wingL = [-1, 1].map(sd => { const l = new THREE.SpotLight(0xffe2c4, 40, 14, 0.75, 0.8, 1.2); l.position.set(sd * 3.8, 6, 2.5); l.target.position.set(sd * 4, 0, -0.6); R.add(l); R.add(l.target); return l; });
  // Dust drifting in the spotlight
  const dustGeo = new THREE.BufferGeometry(), dust = new Float32Array(90 * 3);
  for (let i = 0; i < 90; i++) { const r = Math.random() * 1.6, a = Math.random() * 6.28; dust.set([Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r], i * 3); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff4dd, size: 0.05, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  R.add(motes);

  S = { wrap, renderer, scene, camera, L, R, tiles, ball, beams, spots, ballLight, dancers, heroHolder, ring, wingL, cone, key, pool, rimMat, motes, light: { L: 1, R: 1 } };
  const ro = new ResizeObserver(layout); ro.observe(wrap); S.ro = ro;
  layout();
  refresh();
  for (const n of dancers) n.userData.base = n.scale.x;
  startBoot(host);
  const clock = new THREE.Clock();
  const loop = () => {
    S.raf = requestAnimationFrame(loop);
    const raw = clock.getDelta(), dt = Math.min(0.05, raw);
    if (host.hidden) return; // home isn't showing
    tick(clock.elapsedTime, dt, Math.min(0.25, raw));
    renderer.render(scene, camera);
  };
  loop();
}

// Fit both halves to the window: each scene sits in the middle of its half of the screen
function layout() {
  const w = S.wrap.clientWidth || innerWidth, h = S.wrap.clientHeight || innerHeight;
  S.renderer.setSize(w, h, false);
  S.camera.aspect = w / h;
  S.camera.position.set(0, 3.6, 19);
  S.camera.lookAt(0, 1.2, 0);
  S.camera.updateProjectionMatrix();
  const visH = 2 * Math.tan(THREE.MathUtils.degToRad(S.camera.fov / 2)) * 19, visW = visH * S.camera.aspect;
  const k = Math.min(0.95, Math.max(0.55, visW / 26));
  S.L.position.set(-visW / 4, 0, 0); S.L.scale.setScalar(k);
  S.R.position.set(visW / 4, 0, 0); S.R.scale.setScalar(k);
}

// Your character in the spotlight, and the games' pictures around them
function refresh() {
  if (!S) return;
  const { makeNoodle } = A.stage3d;
  const saved = A.savedLook ? A.savedLook() : {};
  const sig = JSON.stringify(saved);
  if (S.heroSig !== sig) {
    S.heroSig = sig;
    S.heroHolder.clear();
    const hero = makeNoodle(saved.color || '#2ec4b6', saved.look || 'you');
    hero.userData.phase = 0.4; S.hero = hero; S.heroHolder.add(hero);
  }
  if (!S.items) buildRing();
}

// Each game's object, copied from the game's own intro prop, standing on a glowing pad in an arc around the stage
function buildRing() {
  const props = A.stage3d.props, games = A.homeGames || [];
  if (!props || !games.length) return;
  S.items = [];
  const list = games.filter(g => props[g.id]), n = list.length, half = Math.ceil(n / 2);
  const padTex = glowTex();
  list.forEach((g, i) => {
    const src = props[g.id];
    // Pose it as the game would, then copy it. Copying keeps only plain data, so set the rest aside meanwhile.
    try { src.userData.tick(1.3); } catch {}
    const fit = src.userData.fit, cy = src.userData.cy, kept = [];
    src.traverse(o => { kept.push([o, o.userData]); o.userData = {}; });
    const vis = src.visible; src.visible = true;
    let obj;
    try { obj = src.clone(true); } finally { kept.forEach(([o, u]) => { o.userData = u; }); src.visible = vis; }
    obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0);
    const k = fit * 0.52; obj.scale.setScalar(k);
    // Stand it on the floor: measure only what's visible
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    obj.traverseVisible(o => { if (o.isMesh && o.geometry && !(o.material && o.material.side === THREE.BackSide)) { o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); box.union(tmp); } });
    const holder = new THREE.Group(), spin = new THREE.Group(); spin.add(obj);
    if (!box.isEmpty()) obj.position.set(-(box.min.x + box.max.x) / 2, -box.min.y + 0.06, -(box.min.z + box.max.z) / 2);
    holder.add(spin);
    const col = new THREE.Color(g.color || '#ffffff');
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: padTex, color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.015; holder.add(glow);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0x1d1a2c, roughness: 0.4, metalness: 0.3 }));
    disc.position.y = 0.03; holder.add(disc);
    const rimM = new THREE.MeshBasicMaterial({ color: col });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.018, 6, 48), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.062; holder.add(rim);
    // Two wings opening out from behind the stage like arms, alternate ones a step back so both rows show
    const side = i < half ? -1 : 1, j = i < half ? half - 1 - i : i - half, m = i < half ? half : n - half;
    const u = m > 1 ? j / (m - 1) : 0, a = side * u;
    holder.position.set(side * (2.2 + u * 2.9), 0, -1.2 + u * 1.7 - (j % 2) * 0.9);
    spin.rotation.y = -side * (0.25 + u * 0.35);
    S.ring.add(holder);
    S.items.push({ holder, spin, glow, rimM, col, a, i, base: spin.rotation.y });
  });
}

// ---------- the opening ----------
const easeBack = x => { if (x <= 0) return 0; if (x >= 1) return 1; const c1 = 2.2, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const easeBounce = x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// 0 → 1 over [start, start + len] seconds into the opening (1 when there's no opening)
function boot(_, start, len) { return S.bootT == null ? 1 : Math.max(0, Math.min(1, (S.bootT - start) / len)); }
const BOOT_END = 3.2;
function startBoot(host) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  S.bootT = 0; S.host = host;
  host.classList.add('boot', 'boot-sign', 'boot-dark', 'boot-unlit', 'boot-labels');
  // The first click only skips the opening
  const skip = e => { if (S.bootT == null) return; e.preventDefault(); e.stopPropagation(); S.bootT = BOOT_END; };
  host.addEventListener('pointerdown', skip, true); host.addEventListener('click', e => { if (S.skipClick) { e.preventDefault(); e.stopPropagation(); S.skipClick = false; } }, true);
  host.addEventListener('pointerdown', () => { if (S.bootT != null) S.skipClick = true; }, true);
  S.unSkip = () => host.removeEventListener('pointerdown', skip, true);
}
function stepBoot(dt) {
  if (S.bootT == null) return;
  // wall-clock time, so it ends on time even when frames are slow
  const now = performance.now();
  if (S.bootWall == null) S.bootWall = now - S.bootT * 1000;
  S.bootT = Math.max(S.bootT, (now - S.bootWall) / 1000);
  const T = S.bootT, h = S.host.classList;
  const at = (time, cls) => { if (T >= time && h.contains(cls)) { h.remove(cls); return true; } };
  at(0.15, 'boot-sign');
  at(0.55, 'boot-dark');
  if (at(0.95, 'boot-unlit')) { const hang = S.host.querySelector('.neon-hang'); if (hang) { hang.classList.remove('flick'); void hang.offsetWidth; hang.classList.add('flick'); } }
  at(2.2, 'boot-labels');
  if (T >= BOOT_END) { S.bootT = null; h.remove('boot', 'boot-sign', 'boot-dark', 'boot-unlit', 'boot-labels'); S.unSkip && S.unSkip(); S.skipClick = false; }
}

function tick(t, dt, raw = dt) {
  stepBoot(raw); // the opening keeps to the clock even when frames are slow
  const hov = hoverSide;
  // Lights ease toward the hovered side
  const goL = hov === 'right' ? 0.35 : hov === 'left' ? 1.35 : 1, goR = hov === 'left' ? 0.35 : hov === 'right' ? 1.35 : 1;
  S.light.L += (goL - S.light.L) * Math.min(1, dt * 5);
  S.light.R += (goR - S.light.R) * Math.min(1, dt * 5);
  // During the opening each half's lights come on in turn (with a flicker), on top of the hover level
  const onL = boot('L', 0.6, 0.35), onR = boot('R', 1.3, 0.12);
  const flickL = onL > 0 && onL < 1 ? (Math.sin(S.bootT * 90) > 0 ? 1 : 0.2) : 1;
  const thunk = S.bootT != null && S.bootT > 1.3 && S.bootT < 1.9 ? 1 + 0.8 * (1 - (S.bootT - 1.3) / 0.6) : 1;
  const lL = S.light.L * onL * flickL, lR = S.light.R * onR * thunk;
  // The camera starts close and low and eases back to its place
  if (S.bootT != null) {
    const c = smooth(S.bootT / 2.9), cam = S.camera;
    cam.position.set(0, 2.4 + 1.2 * c, 12.5 + 6.5 * c); cam.lookAt(0, 1.2 + (1 - c) * 0.6, 0);
  } else if (S.camMoved !== false) { S.camMoved = false; S.camera.position.set(0, 3.6, 19); S.camera.lookAt(0, 1.2, 0); }
  // The disco ball drops in on its rod, the hero drops onto their stage
  S.ball.position.y = 5.4 + (1 - easeBounce(boot('ball', 0.55, 0.9))) * 6;
  const fall = boot('hero', 1.4, 0.38);
  S.heroHolder.position.y = 0.34 + (1 - fall * fall) * 8;
  const land = S.bootT == null ? 1 : Math.max(0, Math.min(1, (S.bootT - 1.78) / 0.45));
  const sq = land > 0 && land < 1 ? Math.sin(land * Math.PI) * (1 - land) * 0.9 : 0;
  S.heroHolder.scale.set(1 + sq * 0.5, 1 - sq * 0.6, 1 + sq * 0.5);
  const beat = t * 2.1; // about 126 bpm

  // Dance floor: tiles pulse on the beat in waves
  for (const m of S.tiles) {
    const u = m.userData;
    const on = (Math.floor(beat) + u.i + u.j * 2) % 4 === 0;
    const pulse = Math.max(0, 1 - (beat % 1) * 1.6);
    m.material.emissive.setHex(TILE_COLORS[(u.c + Math.floor(beat / 4)) % 6]);
    const dist = Math.hypot(u.i - 3, (u.j - 1.5) * 1.3), wake = boot('tile', 0.6 + dist * 0.08, 0.25);
    const flashT = wake > 0 && wake < 1 ? 1.6 * (1 - wake) : 0;
    m.material.emissiveIntensity = (0.12 + (on ? 0.9 * pulse + 0.25 : 0)) * lL * (wake > 0 ? 1 : 0) + flashT;
  }
  // Disco ball spins; beams sweep around under it
  S.ball.userData.ball.rotation.y = t * 0.6;
  for (const s of S.ball.userData.sp) s.material.opacity = Math.max(0, Math.sin(t * 3 + s.userData.ph * 7)) ** 8 * lL;
  for (const b of S.beams) {
    const k = b.userData.k, a = t * 0.5 + k * (Math.PI / 3);
    b.rotation.set(0.42 + Math.sin(t * 0.7 + k) * 0.12, 0, 0);
    b.rotation.order = 'YXZ'; b.rotation.y = a;
    b.material.opacity = b.userData.base * lL * (0.7 + 0.3 * Math.sin(t * 2 + k));
  }
  S.spots.forEach((s, k) => {
    const a = t * 0.8 + k * 2.1;
    s.target.position.set(Math.cos(a) * 2.4, 0, 0.6 + Math.sin(a) * 1.6);
    s.intensity = 60 * lL;
  });
  S.ballLight.intensity = 6 * lL;

  // The crowd: everyone bounces on the beat; now and then someone spins or jumps
  for (const n of S.dancers) {
    const u = n.userData;
    if (t > u.nextMove) {
      if (Math.random() < 0.45) u.spinAt = t; else u.hopAt = t;
      u.nextMove = t + (hov === 'left' ? 0.8 : 2) + Math.random() * 2.5;
    }
    const pop = boot('dancer', 0.95 + u.phase * 0.09, 0.5);
    n.visible = pop > 0; n.scale.setScalar(u.base * easeBack(pop));
    A.stage3d.animateNoodle(n, t);
    const bob = Math.abs(Math.sin(beat * Math.PI + u.phase * 0.3));
    if (u.dance === 0) { n.rotation.z = Math.sin(beat * Math.PI) * 0.12; n.position.y = 0.06 + bob * 0.12; }
    else if (u.dance === 1) { n.rotation.y = Math.sin(beat * Math.PI / 2) * 0.6; n.position.y = 0.06 + bob * 0.08; }
    else { n.rotation.x = Math.sin(beat * Math.PI) * 0.08; n.rotation.y = Math.sin(t * 0.8 + u.phase) * 0.4; n.position.y = 0.06 + bob * 0.16; }
  }

  // Right: the hero breathes, waves when you look their way; the games circle slowly
  if (S.hero) {
    const u = S.hero.userData;
    u.mood = hov === 'right' ? 'cheer' : null;
    A.stage3d.animateNoodle(S.hero, t);
    S.hero.rotation.y = Math.sin(t * 0.5) * 0.25;
  }
  if (S.items) {
    // A gentle sway; when you look this way a little wave runs around the ring
    S.items.forEach(it => {
      const pop = boot('item', 1.95 + it.i * 0.06, 0.55);
      it.holder.scale.setScalar(easeBack(pop));
      it.holder.visible = pop > 0;
      const wave = hov === 'right' ? Math.max(0, Math.sin(t * 4 - it.i * 0.55)) ** 6 : 0;
      it.spin.position.y = wave * 0.22 + Math.sin(t * 1.4 + it.i) * 0.025;
      it.spin.rotation.y = it.base + Math.sin(t * 0.6 + it.i * 0.8) * 0.25;
      const flash = pop > 0 && pop < 1 ? 1 - pop : 0;
      it.glow.material.opacity = (0.32 + 0.3 * wave + 1.2 * flash) * (0.5 + 0.5 * lR);
      it.glow.scale.setScalar(1 + flash * 1.4 + wave * 0.3);
    });
  }
  const p = S.motes.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.12; if (y > 7) y = 0; p.setY(i, y); }
  p.needsUpdate = true;
  S.cone.material.opacity = S.cone.userData.base * lR;
  S.key.intensity = 90 * lR;
  S.wingL.forEach(l => { l.intensity = 40 * lR * boot('w', 1.9, 0.4); });
  S.pool.material.opacity = 0.55 * lR;
  S.rimMat.color.setHSL(0.47, 0.9, 0.35 + 0.25 * lR * (0.8 + 0.2 * Math.sin(t * 2)));
}

A.home3d = {
  start(host) { if (!S && A.stage3d) build(host); else refresh(); },
  hover(side) { hoverSide = side; },
  refresh,
};
if (A.onHome3d) A.onHome3d();
