// The front door in 3D, drawn behind the two halves of the home screen.
// Left (Multiplayer): a light-up dance floor under a spinning disco ball, coloured beams sweeping,
// a crowd of characters dancing. Right (Daily Games): your own character alone on a little round
// stage under a spotlight, with the games' pictures circling them like a carousel.
// Hovering a half turns its lights up and the other half's down.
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
  const carousel = new THREE.Group(); carousel.position.y = 1.25; R.add(carousel);
  // Dust drifting in the spotlight
  const dustGeo = new THREE.BufferGeometry(), dust = new Float32Array(90 * 3);
  for (let i = 0; i < 90; i++) { const r = Math.random() * 1.6, a = Math.random() * 6.28; dust.set([Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r], i * 3); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xfff4dd, size: 0.05, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  R.add(motes);

  S = { wrap, renderer, scene, camera, L, R, tiles, ball, beams, spots, ballLight, dancers, heroHolder, carousel, cone, key, pool, rimMat, motes, light: { L: 1, R: 1 } };
  const ro = new ResizeObserver(layout); ro.observe(wrap); S.ro = ro;
  layout();
  refresh();
  const clock = new THREE.Clock();
  const loop = () => {
    S.raf = requestAnimationFrame(loop);
    if (host.hidden) return; // home isn't showing
    tick(clock.getElapsedTime(), Math.min(0.05, clock.getDelta()));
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
  if (!S.cards && A.propShot) {
    const games = (A.homeGames || []).map(g => g.id);
    S.cards = [];
    const loader = new THREE.TextureLoader();
    games.forEach((id, i) => {
      const url = A.propShot(id);
      if (!url) return;
      const tex = loader.load(url); tex.colorSpace = THREE.SRGBColorSpace;
      const card = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.95), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      card.userData.a = (i / games.length) * Math.PI * 2;
      S.carousel.add(card); S.cards.push(card);
    });
  }
}

function tick(t, dt) {
  const hov = hoverSide;
  // Lights ease toward the hovered side
  const goL = hov === 'right' ? 0.35 : hov === 'left' ? 1.35 : 1, goR = hov === 'left' ? 0.35 : hov === 'right' ? 1.35 : 1;
  S.light.L += (goL - S.light.L) * Math.min(1, dt * 5);
  S.light.R += (goR - S.light.R) * Math.min(1, dt * 5);
  const lL = S.light.L, lR = S.light.R;
  const beat = t * 2.1; // about 126 bpm

  // Dance floor: tiles pulse on the beat in waves
  for (const m of S.tiles) {
    const u = m.userData;
    const on = (Math.floor(beat) + u.i + u.j * 2) % 4 === 0;
    const pulse = Math.max(0, 1 - (beat % 1) * 1.6);
    m.material.emissive.setHex(TILE_COLORS[(u.c + Math.floor(beat / 4)) % 6]);
    m.material.emissiveIntensity = (0.12 + (on ? 0.9 * pulse + 0.25 : 0)) * lL;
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
  if (S.cards) {
    const sp = hov === 'right' ? 0.45 : 0.18;
    S.carouselA = (S.carouselA || 0) + dt * sp;
    S.cards.forEach((c, i) => {
      const a = c.userData.a + S.carouselA;
      c.position.set(Math.sin(a) * 3.6, Math.sin(t * 1.3 + i) * 0.14 + Math.cos(a) * 0.3 + 0.9, Math.cos(a) * 2.2);
      c.lookAt(S.camera.position.x - S.R.position.x, S.camera.position.y, S.camera.position.z);
      const front = (Math.cos(a) + 1) / 2;
      c.material.opacity = (0.35 + 0.65 * front) * Math.min(1, 0.5 + lR * 0.5);
      c.scale.setScalar(0.8 + front * 0.35);
    });
  }
  const p = S.motes.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.12; if (y > 7) y = 0; p.setY(i, y); }
  p.needsUpdate = true;
  S.cone.material.opacity = S.cone.userData.base * lR;
  S.key.intensity = 90 * lR;
  S.pool.material.opacity = 0.55 * lR;
  S.rimMat.color.setHSL(0.47, 0.9, 0.35 + 0.25 * lR * (0.8 + 0.2 * Math.sin(t * 2)));
}

A.home3d = {
  start(host) { if (!S && A.stage3d) build(host); else refresh(); },
  hover(side) { hoverSide = side; },
  refresh,
};
if (A.onHome3d) A.onHome3d();
