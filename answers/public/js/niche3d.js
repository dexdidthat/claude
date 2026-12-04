// Niche in 3D: the reveal is a rocket launch. Every answer is a real rocket on its own launch tower.
// After a countdown they lift off one after another in clouds of smoke, and the rarer the answer,
// the higher the rocket climbs: up through blue sky, into the dark of the upper atmosphere, out past
// the Moon and on toward the galaxy. The sky darkens as the camera rides the rocket up. Each answer
// lands in a tier with a space pun:
//   BAD LAUNCH          no answer, or a very common one: the rocket blows up on or just off the pad
//   LIFTOFF             fairly common: blue sky
//   RARE AIR            rare: the thin, dark-blue upper atmosphere
//   OVER THE MOON       very rare: black space, past the Moon
//   ONE IN A MILKY WAY  one in a million: all the way up to the galaxy
// The camera rides the rockets, then settles on the highest; a board lists everyone's result.
//   A.niche3d.waiting(host, players, key) while answering · A.niche3d.launch(host, lanes, { title, foot, key }) to
//   launch in the same scene · A.niche3d.play(host, lanes, { title, foot, final }) · A.niche3d.stop()
// lanes: [{ id, color, look, depth 0..1, delay seconds, title html, sub html, quiet }]
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The tiers: where each starts on the 0..1 rarity scale, and the band of sky it reaches. The bands are
// far apart, so each tier is a visibly different place.
const TIERS = [
  { key: 'bad', name: 'BAD LAUNCH', from: 0, y: [0, 0] },
  { key: 'lift', name: 'LIFTOFF', from: 0.15, y: [26, 70] },
  { key: 'rare', name: 'RARE AIR', from: 0.4, y: [120, 190] },
  { key: 'moon', name: 'OVER THE MOON', from: 0.65, y: [250, 320] },
  { key: 'milky', name: 'ONE IN A MILKY WAY', from: 0.88, y: [380, 430] },
];
const tierOf = (depth, quiet) => (quiet ? TIERS[0] : [...TIERS].reverse().find(t => depth >= t.from) || TIERS[0]);
const altitude = (depth, quiet) => {
  const t = tierOf(depth, quiet), i = TIERS.indexOf(t);
  if (!i) return 0;
  const next = TIERS[i + 1] ? TIERS[i + 1].from : 1.0001;
  const k = Math.min(1, (depth - t.from) / (next - t.from));
  return t.y[0] + (t.y[1] - t.y[0]) * k;
};
// The sky by altitude: daylight blue, deep blue, navy, black
const SKY = [[0, 0x8cc7ff], [60, 0x4b8be0], [150, 0x18307a], [240, 0x060a24], [340, 0x010208]];
const skyAt = (y, out) => {
  for (let i = 1; i < SKY.length; i++) if (y <= SKY[i][0] || i === SKY.length - 1) {
    const [y0, c0] = SKY[i - 1], [y1, c1] = SKY[i];
    return out.set(c0).lerp(new THREE.Color(c1), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
  }
  return out;
};

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let TEX = null;
// The cartoon look (the same as the characters): toon shading in a few flat bands, and ink outlines
let GRAD = null;
function tm(color, o = {}) {
  if (!GRAD) {
    GRAD = (A.stage3d && A.stage3d.gradient) || (() => { const t = new THREE.DataTexture(new Uint8Array([95, 165, 215, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  }
  return new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o });
}
const INKM = new THREE.MeshBasicMaterial({ color: 0x1d1a2e, side: THREE.BackSide });
function inked(mesh, k = 0.05) { const o = new THREE.Mesh(mesh.geometry, INKM); o.scale.setScalar(1 + k); mesh.add(o); return mesh; }
function textures() {
  if (TEX) return TEX;
  const glow = canvasTex(256, 256, (x, W) => {
    const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  });
  // A soft, lumpy puff for clouds and smoke
  const puff = canvasTex(256, 256, (x, W) => {
    // a cartoon cloud: round lobes with crisp edges, a little shade underneath
    const r = rng(21), lobes = [];
    for (let i = 0; i < 9; i++) lobes.push([W / 2 + (r() - 0.5) * W * 0.5, W * 0.54 + (r() - 0.5) * W * 0.16 - (1 - Math.abs(i - 4) / 4) * W * 0.08, W * (0.12 + r() * 0.08)]);
    x.fillStyle = 'rgba(200,214,235,1)'; for (const [px, py, rad] of lobes) { x.beginPath(); x.arc(px, py + rad * 0.18, rad, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#ffffff'; for (const [px, py, rad] of lobes) { x.beginPath(); x.arc(px, py, rad * 0.94, 0, Math.PI * 2); x.fill(); }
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
  const moon = canvasTex(512, 256, (x, W, H) => {
    const rr = rng(11);
    x.fillStyle = '#c4c4ca'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(90,90,100,.35)'; x.beginPath(); x.ellipse(rr() * W, rr() * H, 20 + rr() * 50, 14 + rr() * 30, rr() * 3, 0, Math.PI * 2); x.fill(); } // seas
    for (let i = 0; i < 220; i++) { const px = rr() * W, py = rr() * H, rad = 1 + rr() * 7; x.strokeStyle = 'rgba(70,70,80,.45)'; x.lineWidth = 1.2; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.stroke(); }
  });
  const ground = canvasTex(512, 512, (x, W) => {
    // freshly mown stripes and a few flowers
    const rr = rng(5);
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#6fc24c' : '#62b543'; x.fillRect(0, i * W / 8, W, W / 8); }
    for (let i = 0; i < 40; i++) { x.fillStyle = ['#ffffff', '#ffd23f', '#ff8fb1'][i % 3]; x.beginPath(); x.arc(rr() * W, rr() * W, 3, 0, Math.PI * 2); x.fill(); }
    for (let i = 0; i < 120; i++) { x.strokeStyle = 'rgba(40,110,40,.5)'; x.lineWidth = 2; const px = rr() * W, py = rr() * W; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 3, py - 8); x.moveTo(px, py); x.lineTo(px + 3, py - 7); x.stroke(); }
  });
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.repeat.set(40, 40);
  TEX = { glow, puff, galaxy, moon, ground };
  return TEX;
}

let cur = null;
function stop() {
  if (!cur) return;
  cancelAnimationFrame(cur.raf); cur.ro.disconnect(); cur.renderer.dispose(); cur.wrap.remove(); cur = null;
}

// A rocket: white body with the player's color on the band and fins, a nose cone, an engine bell
function rocket(color) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const white = tm(0xf6f4ef);
  const dark = tm(0x2b2b38);
  const paint = tm(c);
  const body = inked(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 6.4, 32), white), 0.06); body.position.y = 3.6; g.add(body);
  const nose = inked(new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.9, 32), paint), 0.07); nose.position.y = 7.75; g.add(nose);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 16), dark); tip.position.y = 8.6; g.add(tip);
  for (const [y, h, m] of [[6.2, 0.55, paint], [1.3, 0.35, dark], [4.6, 0.12, dark]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.635, 0.635, h, 32), m); b.position.y = y; g.add(b); }
  // A little porthole near the top
  const port = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x9fd8ff })); port.position.set(0, 5.4, 0.63); g.add(port);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 24), new THREE.MeshBasicMaterial({ color: 0x1d1a2e })); rim.position.set(0, 5.4, 0.632); g.add(rim);
  for (let i = 0; i < 4; i++) {
    const fin = inked(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.6, 1.05), paint), 0.08);
    const a = i * Math.PI / 2 + Math.PI / 4;
    fin.position.set(Math.cos(a) * 0.95, 1.15, Math.sin(a) * 0.95); fin.rotation.y = -a; g.add(fin);
  }
  const bell = inked(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.55, 0.7, 24, 1, false), dark), 0.06); bell.position.y = 0.05; g.add(bell);
  // The flame: two additive cones, flickered every frame
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI; flame.position.y = -1.6; g.add(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.9, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.rotation.x = Math.PI; core.position.y = -1.0; g.add(core);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffa040, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.y = -1.2; glow.scale.setScalar(5); g.add(glow);
  g.userData = { flame, core, glow };
  return g;
}

// A launch tower: a lattice mast with an arm reaching to the rocket
function tower() {
  const g = new THREE.Group();
  const m = tm(0xe2553f);
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { const p = inked(new THREE.Mesh(new THREE.BoxGeometry(0.14, 10, 0.14), m), 0.25); p.children[0].scale.y = 1.004; p.position.set(x, 5, z); g.add(p); }
  for (let y = 0.8; y < 10; y += 1.2) { const r = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.1, 1.04), m); r.position.y = y; g.add(r); }
  const arm = inked(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.3), m), 0.1); arm.position.set(1.1, 7.2, 0); g.add(arm);
  g.userData = { arm };
  return g;
}

function play(host, lanes, opts = {}) {
  stop();
  const T = textures();
  const wrap = document.createElement('div');
  wrap.className = 'n3';
  wrap.innerHTML = `<canvas></canvas><div class="n3-title">${opts.title || ''}</div><div class="n3-count"></div><div class="n3-labels"></div><div class="n3-marks"></div><div class="n3-board" hidden></div>${opts.foot ? `<div class="n3-foot">${opts.foot}</div>` : ''}`;
  host.innerHTML = ''; host.appendChild(wrap);
  const canvas = wrap.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: A.gfx.aa() }); } catch { wrap.remove(); return false; }
  renderer.setPixelRatio(A.gfx.ratio(1.5));
  A.gfx.onChange(() => { try { renderer.setPixelRatio(A.gfx.ratio(1.5)); } catch {} });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const skyCol = new THREE.Color(SKY[0][1]);
  scene.background = skyCol;
  scene.fog = new THREE.Fog(skyCol, 60, 260);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 3000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9fc47a, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.2); sun.position.set(-40, 60, 40); scene.add(sun);
  const rimL = new THREE.DirectionalLight(0xbcd4ff, 1.0); rimL.position.set(30, 30, -60); scene.add(rimL);

  // The ground and the launch site
  const groundM = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), tm(0xffffff, { map: T.ground }));
  groundM.rotation.x = -Math.PI / 2; scene.add(groundM);
  const N = Math.max(1, lanes.length), gap = 7, W = (N - 1) * gap;
  const xOf = i => -W / 2 + i * gap;
  // The pad: pale concrete with a hazard-striped edge and a big painted circle under each rocket
  const padTex = canvasTex(1024, 256, (x, w, h) => {
    x.fillStyle = '#ddd8cc'; x.fillRect(0, 0, w, h);
    const band = 22; for (let i = -h; i < w + h; i += 40) { x.fillStyle = '#ffd23f'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 20, 0); x.lineTo(i + 20 - band, band); x.lineTo(i - band, band); x.fill(); x.beginPath(); x.moveTo(i, h - band); x.lineTo(i + 20, h - band); x.lineTo(i + 20 - band, h); x.lineTo(i - band, h); x.fill(); }
    x.fillStyle = '#1d1a2e'; x.fillRect(0, band, w, 4); x.fillRect(0, h - band - 4, w, 4);
  });
  const apron = inked(new THREE.Mesh(new THREE.BoxGeometry(W + 12, 0.3, 12), [tm(0xc9c3b6), tm(0xc9c3b6), tm(0xffffff, { map: padTex }), tm(0xc9c3b6), tm(0xc9c3b6), tm(0xc9c3b6)]), 0.004);
  apron.position.y = 0.15; scene.add(apron);
  for (let i = 0; i < N; i++) { const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff })); ring.rotation.x = -Math.PI / 2; ring.position.set(xOf(i), 0.31, 0); scene.add(ring); }
  // Distant hills on the horizon
  const hr = rng(8);
  for (let i = 0; i < 18; i++) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), tm([0x58b04a, 0x4da244, 0x6cc24c][i % 3])); h.scale.set(40 + hr() * 60, 14 + hr() * 26, 30 + hr() * 20); h.position.set((hr() - 0.5) * 700, 0, -230 - hr() * 220); scene.add(h); }

  // Clouds: a layer of puffs the rockets punch through
  const clouds = [];
  const cr = rng(13);
  for (let i = 0; i < 70; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.puff, color: 0xffffff, transparent: true, opacity: 0.55 + cr() * 0.3, depthWrite: false }));
    s.position.set((cr() - 0.5) * 260, 34 + cr() * 30, -30 - cr() * 120 + (cr() < 0.25 ? 60 : 0)); s.scale.set(30 + cr() * 40, 14 + cr() * 14, 1);
    scene.add(s); clouds.push(s);
  }
  // Stars, which only show once the sky goes dark
  const SN = 2600, sPos = new Float32Array(SN * 3), sr = rng(4);
  for (let i = 0; i < SN; i++) sPos.set([(sr() - 0.5) * 1400, 120 + sr() * 700, -200 - sr() * 500], i * 3);
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const stars = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 2.2, map: T.glow, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, fog: false }));
  scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 48, 32), new THREE.MeshStandardMaterial({ map: T.moon, roughness: 0.95, fog: false }));
  moon.position.set(W / 2 + 40, 300, -90); scene.add(moon);
  const galaxy = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.galaxy, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  galaxy.position.set(-20, 470, -220); galaxy.scale.setScalar(260); scene.add(galaxy);

  // Particles: fire (glowing) and smoke (soft grey puffs)
  const mk = (n, additive, size) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: additive ? T.glow : T.puff, vertexColors: true, transparent: true, depthWrite: false, opacity: additive ? 1 : 0.7, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    pts.frustumCulled = false; scene.add(pts);
    return { pos, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), geo, n, next: 0 };
  };
  const fire = mk(1400, true, 0.9), smoke = mk(900, false, 5.5);
  const emit = (P, x, y, z, vx, vy, vz, c, life) => { const i = P.next; P.next = (P.next + 1) % P.n; P.pos.set([x, y, z], i * 3); P.vel.set([vx, vy, vz], i * 3); P.col.set([c.r, c.g, c.b], i * 3); P.life[i] = P.max[i] = life; };
  const FIRE = [new THREE.Color(0xffb347), new THREE.Color(0xfff1c4), new THREE.Color(0xff6a1a)];
  const boom = (x, y) => {
    for (let k = 0; k < 260; k++) { const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 4 + Math.random() * 12; emit(fire, x, y, 0, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp + 3, Math.sin(b) * Math.sin(a) * sp, FIRE[k % 3], 0.7 + Math.random() * 0.9); }
    for (let k = 0; k < 70; k++) { const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 4; emit(smoke, x + (Math.random() - 0.5) * 2, y + Math.random() * 2, (Math.random() - 0.5) * 2, Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp, new THREE.Color(0x3a3a3a), 2.5 + Math.random() * 2); }
  };
  const fireworks = (x, y) => { for (let k = 0; k < 240; k++) { const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 7 + Math.random() * 10; emit(fire, x, y, 0, Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp, new THREE.Color().setHSL(Math.random(), 1, 0.65), 1.6 + Math.random()); } };

  // The rockets: shallowest launches first, the rarest last
  // Each rocket is built once; setup() gives it its answer (or, while everyone's still answering, just
  // the player's name and an endless wait on the pad)
  let idle = !!opts.idle, lastDone = Infinity, highest = null;
  const setup = (s, l) => {
    const tier = idle || opts.final ? null : tierOf(l.depth, l.quiet);
    s.l = l; s.tier = tier; s.bad = !!tier && tier.key === 'bad';
    s.target = idle ? 0 : opts.final ? (l.quiet ? 0 : 20 + l.depth * 400) : altitude(l.depth, l.quiet);
    s.launchAt = idle ? Infinity : 2.0 + l.delay;
    // Higher = longer flight, so a deep answer really goes on a journey
    s.dur = s.bad ? (l.quiet ? 0 : 1.1) : 1.6 + Math.sqrt(s.target / 430) * 6.2;
    s.done = false; s.boomed = false; s.r.visible = true;
    s.label.className = 'n3-label' + (idle ? ' idle in' : '') + (s.bad ? ' bad' : '') + (tier ? ' t-' + tier.key : '');
    s.label.innerHTML = idle ? `<b>${l.title || ''}</b>` : `${tier ? `<em>${tier.name}</em>` : ''}<b>${l.title || ''}</b><small>${l.sub || ''}</small>`;
    s.label.style.setProperty('--c', l.color);
    // Before it lands, a small tag with the player's name rides along with the rocket
    const p = A.state && A.state.players && A.state.players.find(x => x.id === l.id);
    s.who.textContent = p ? (A.myId && p.id === A.myId() ? 'You' : p.name) : '';
    s.who.style.setProperty('--c', l.color);
  };
  const ships = lanes.map((l, i) => {
    const x = xOf(i);
    const r = rocket(l.color); r.position.set(x, 0.3, 0); scene.add(r);
    const tw = tower(); tw.position.set(x - 1.9, 0.3, -0.2); scene.add(tw);
    const label = document.createElement('div');
    wrap.querySelector('.n3-labels').appendChild(label);
    const who = document.createElement('div'); who.className = 'n3-who';
    wrap.querySelector('.n3-labels').appendChild(who);
    const s = { i, x, r, tw, label, who, id: l.id };
    setup(s, l);
    return s;
  });
  const finishSetup = () => {
    const best = Math.max(-1, ...ships.map(s => (s.l.quiet ? -1 : s.l.depth)));
    for (const s of ships) { s.isBest = !idle && !s.l.quiet && s.l.depth === best && best > 0; s.label.classList.toggle('best', s.isBest); }
    lastDone = idle ? Infinity : Math.max(3, ...ships.map(s => s.launchAt + s.dur));
    highest = idle ? null : ships.reduce((a, s) => (s.target > (a ? a.target : -1) ? s : a), null);
  };
  finishSetup();

  // Tier names on the side of the climb
  const markEls = opts.final ? [] : TIERS.slice(1).map(t => { const el = document.createElement('span'); el.textContent = t.name; wrap.querySelector('.n3-marks').appendChild(el); return { y: t.y[0], el }; });

  const resize = () => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

  const v = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 6, 30), camLook = new THREE.Vector3(0, 6, 0), camVel = new THREE.Vector3(), lookVel = new THREE.Vector3();
  const spring = (pos, vel, target, dt, w) => { const x = pos.clone().sub(target); vel.addScaledVector(x.multiplyScalar(-w * w).sub(vel.clone().multiplyScalar(2 * w)), dt); pos.addScaledVector(vel, dt); };
  const countEl = wrap.querySelector('.n3-count');
  const board = wrap.querySelector('.n3-board');
  let simT = 0, prev = performance.now() / 1000, shake = 0, boardShown = false;

  const frame = () => {
    cur.raf = requestAnimationFrame(frame);
    const now = performance.now() / 1000, dt = Math.min(0.05, now - prev); prev = now;
    if (!wrap.offsetParent) return; // not on screen (another game is showing): don't draw
    simT = cur.hold != null ? cur.hold : simT + dt;
    const t = simT;
    // Countdown (only once the answers are in)
    const cd = idle ? 99 : 2.0 - t;
    const cdText = idle ? '' : cd > 1.4 ? '3' : cd > 0.8 ? '2' : cd > 0.2 ? '1' : cd > -0.7 ? 'LIFTOFF!' : '';
    if (countEl.textContent !== cdText) { countEl.textContent = cdText; countEl.classList.remove('pop'); void countEl.offsetWidth; if (cdText) countEl.classList.add('pop'); }

    let focus = null;
    for (const s of ships) {
      const k = (t - s.launchAt) / Math.max(0.01, s.dur), d = s.r.userData;
      // Engines light a moment before release; smoke billows from the pad
      const lit = (k > -0.35 && !s.boomed && !(s.l.quiet && opts.final)) || (idle && s.locked);
      const flying = k > 0 && k < 1 && !s.boomed;
      // Climb: slow off the pad, fast through the middle, easing in at the top
      const p = k <= 0 ? 0 : k >= 1 ? 1 : (k < 0.25 ? 0.5 * Math.pow(k / 0.25, 2) * 0.25 : 0.125 + (1 - 0.125) * ease((k - 0.25) / 0.75));
      let y = 0.3 + (s.target) * p;
      if (s.bad && !s.l.quiet) y = 0.3 + 6 * Math.min(1, Math.max(0, k)) ** 2;
      s.r.position.y = y;
      s.r.position.x = s.x + (k > -0.3 && k < 0.15 ? Math.sin(t * 70 + s.i) * 0.04 : 0);
      s.r.rotation.z = s.bad && k > 0.5 && !s.boomed ? Math.sin(t * 20) * 0.15 * (k - 0.5) * 2 : flying ? Math.sin(t * 2 + s.i) * 0.015 : 0;
      s.tw.userData.arm.rotation.y = k > -0.6 ? Math.min(1.4, (k + 0.6) * 3) : 0; // the arm swings away before launch
      d.flame.visible = d.core.visible = d.glow.visible = lit && k < 1.02;
      const thrust = flying ? 1 : 0.55;
      const fl = thrust * (0.85 + Math.random() * 0.3);
      d.flame.scale.set(1, fl, 1); d.core.scale.set(1, fl, 1); d.flame.position.y = -1.6 * fl; d.core.position.y = -1.0 * fl;
      d.glow.material.opacity = 0.6 + Math.random() * 0.3;
      if (idle) { // waiting on the pad: a wisp of vapor now and then; locked-in rockets idle their engines
        if (Math.random() < (s.locked ? 0.5 : 0.04)) emit(smoke, s.x + (Math.random() - 0.5) * 1.5, 0.8, (Math.random() - 0.5), (Math.random() - 0.5) * 2, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 1.5, new THREE.Color(0xf0f0f0), 1.5 + Math.random());
        d.flame.scale.set(0.5, 0.35, 0.5); d.core.scale.set(0.5, 0.35, 0.5); d.flame.position.y = -0.55; d.core.position.y = -0.35;
      } else if (lit && k < 1) {
        // Exhaust: fire right under the bell, smoke billowing (sideways along the ground at liftoff)
        for (let n = 0; n < 4; n++) emit(fire, s.r.position.x + (Math.random() - 0.5) * 0.5, y - 1.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.5, -8 - Math.random() * 6, (Math.random() - 0.5) * 1.5, FIRE[n % 3], 0.25 + Math.random() * 0.25);
        if (Math.random() < (y < 12 ? 0.9 : 0.35)) {
          const low = y < 12, a = Math.random() * Math.PI * 2;
          emit(smoke, s.r.position.x + (Math.random() - 0.5), Math.max(0.8, y - 2.5), (Math.random() - 0.5), low ? Math.cos(a) * (4 + Math.random() * 5) : (Math.random() - 0.5), low ? 0.6 + Math.random() : -2, low ? Math.sin(a) * (2 + Math.random() * 3) : (Math.random() - 0.5), new THREE.Color(y < 80 ? 0xe8e8e8 : 0x8a8f9a), low ? 2.5 + Math.random() * 1.5 : 1.4);
        }
      }
      // Bad launch: it blows up
      if (s.bad && !s.boomed && k >= (s.l.quiet ? 0 : 1)) {
        s.boomed = true; s.r.visible = false; boom(s.x, Math.max(2, y + 2)); shake = Math.max(shake, 0.7);
        s.label.classList.add('in');
      }
      if (!s.bad && k >= 1 && !s.done) { s.done = true; s.label.classList.add('in'); if (s.isBest && !opts.final) fireworks(s.r.position.x, y + 10); }
      if (s.done) s.r.position.y += Math.sin(t * 1.5 + s.i) * 0.15;
      if (flying && (!focus || y > focus.y)) focus = { y, x: s.r.position.x };
      // Label next to the rocket (or where it blew up)
      v.set(s.r.position.x + 1.6, (s.boomed ? Math.max(2, y + 2) : y + 4), 0).project(camera);
      s.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(0, -50%)`;
      s.label.style.visibility = v.z < 1 && v.y > -1.2 && v.y < 1.2 ? '' : 'hidden';
      const tagOn = !idle && !s.done && !s.boomed && k > -0.6 && !!s.who.textContent && !(s.l.quiet && opts.final);
      s.who.classList.toggle('in', tagOn);
      if (tagOn) {
        v.set(s.r.position.x, y + 3.4, 0).project(camera);
        s.who.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(-50%, -100%)`;
      }
    }
    // Particles
    for (const P of [fire, smoke]) {
      for (let i = 0; i < P.n; i++) {
        if (P.life[i] <= 0) { P.pos[i * 3 + 1] = -9999; continue; }
        P.life[i] -= dt;
        const drag = P === smoke ? 0.96 : 0.99;
        P.vel[i * 3] *= drag; P.vel[i * 3 + 2] *= drag; P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * drag + (P === smoke ? 0.4 : -2) * dt;
        P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
        if (P === fire) { const f = Math.max(0, P.life[i] / P.max[i]); P.col[i * 3] *= 0.97 + 0.03 * f; P.col[i * 3 + 1] *= 0.95 + 0.05 * f; P.col[i * 3 + 2] *= 0.93 + 0.07 * f; }
      }
      P.geo.attributes.position.needsUpdate = true; P.geo.attributes.color.needsUpdate = true;
    }

    // Camera: low by the pads for the countdown, then riding the highest rocket in flight, and finally
    // settling beside the rocket that went highest
    const fovY = camera.fov * Math.PI / 180, fitZ = Math.max(22, (W / 2 + 8) / (Math.tan(fovY / 2) * camera.aspect));
    let wantPos, wantLook, stiff = 2.2;
    if (idle) { wantPos = new THREE.Vector3(Math.sin(t * 0.15) * 4, 4.5 + Math.sin(t * 0.21) * 0.8, fitZ * 1.05); wantLook = new THREE.Vector3(0, 7, 0); }
    else if (t < 2.3) { wantPos = new THREE.Vector3(0, 5, fitZ); wantLook = new THREE.Vector3(0, 6, 0); }
    else if (focus) { wantPos = new THREE.Vector3(focus.x * 0.6, focus.y + 3, Math.max(18, fitZ * 0.7)); wantLook = new THREE.Vector3(focus.x * 0.8, focus.y + 4, 0); stiff = 3.2; }
    else if (highest) { const hy = highest.bad ? 4 : highest.target; wantPos = new THREE.Vector3(highest.x * 0.6 + Math.sin(t * 0.2) * 3, hy + 2, Math.max(18, fitZ * 0.7)); wantLook = new THREE.Vector3(highest.x * 0.8, hy + 4, 0); }
    else { wantPos = new THREE.Vector3(0, 5, fitZ); wantLook = new THREE.Vector3(0, 6, 0); }
    spring(camPos, camVel, wantPos, dt, stiff); spring(camLook, lookVel, wantLook, dt, stiff * 1.3);
    shake = Math.max(0, shake - dt * 1.5);
    camera.position.set(camPos.x + (Math.random() - 0.5) * shake, camPos.y + (Math.random() - 0.5) * shake, camPos.z);
    camera.lookAt(camLook);

    // The sky darkens with altitude; stars come out
    const cy = camPos.y;
    skyAt(cy, skyCol);
    scene.fog.color.copy(skyCol);
    scene.fog.near = 60 + cy * 0.6; scene.fog.far = 260 + cy * 3;
    stars.material.opacity = smooth(110, 230, cy);
    hemi.intensity = 1.1 - 0.6 * smooth(60, 250, cy);
    clouds.forEach((c, i) => { c.position.x += dt * (0.6 + (i % 5) * 0.2); if (c.position.x > 140) c.position.x -= 280; });
    moon.rotation.y += dt * 0.03; galaxy.material.rotation = t * 0.03;
    // Tier names beside the climb, at the bottom of each band
    for (const m of markEls) {
      v.set(-W / 2 - 6, m.y, 0).project(camera);
      const vis = v.z < 1 && v.y > -1.05 && v.y < 1.05;
      m.el.style.opacity = vis ? 1 : 0;
      m.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v.y * 0.5 + 0.5) * wrap.clientHeight}px) translate(-100%, -50%)`;
    }
    // The results board once everyone's flown
    if (!boardShown && t > lastDone + 0.8 && ships.length > 1) {
      boardShown = true;
      board.innerHTML = ships.slice().sort((a, b) => b.target - a.target || b.l.depth - a.l.depth).map(s => `<div class="n3-row ${s.isBest ? 'best' : ''} ${s.tier ? 't-' + s.tier.key : ''}" style="--c:${s.l.color}"><i></i><span>${s.tier ? `<em>${s.tier.name}</em>` : ''}<b>${s.l.title || ''}</b></span><small>${s.l.sub || ''}</small></div>`).join('');
      board.hidden = false;
    }
    renderer.render(scene, camera);
  };
  cur = { wrap, renderer, ro, raf: 0, hold: null, key: opts.key, idle: () => idle,
    info: () => ({ lastDone, ships: ships.map(s => ({ tier: s.tier && s.tier.name, target: s.target, launchAt: s.launchAt, dur: s.dur })) }),
    // Who has locked in (their engines fire up on the pad)
    locked: ids => { for (const s of ships) s.locked = ids.has(s.id); },
    // The answers are in: give every rocket its answer and launch, right here in the same scene
    launch: (lanes2, o = {}) => {
      idle = false; simT = 0; boardShown = false; board.hidden = true;
      for (const s of ships) { const l = lanes2.find(x => x.id === s.id) || { ...s.l, quiet: true, depth: 0, delay: 0, sub: 'no answer' }; setup(s, l); }
      finishSetup();
      if (o.title != null) wrap.querySelector('.n3-title').innerHTML = o.title;
      if (o.foot) { let f = wrap.querySelector('.n3-foot'); if (!f) { f = document.createElement('div'); f.className = 'n3-foot'; wrap.appendChild(f); } f.innerHTML = o.foot; }
      wrap.classList.remove('waiting');
    } };
  if (idle) wrap.classList.add('waiting');
  frame();
  return true;
}

// hold(t): freeze the show at t seconds (for checking frames in automated tests); hold(null) resumes
// While everyone answers: the launch site with each player's rocket waiting (key: which question)
function waiting(host, players, key) {
  if (cur && cur.key === key && cur.wrap.isConnected) return true;
  return play(host, players.map(p => ({ id: p.id, color: p.color, look: p.look, depth: 0, delay: 0, title: p.title })), { idle: true, key });
}
// Launch: in the waiting scene if it's the same question, otherwise a fresh scene
function launch(host, lanes, opts = {}) {
  if (cur && cur.key === opts.key && cur.wrap.isConnected && cur.idle()) { cur.launch(lanes, opts); return true; }
  return play(host, lanes, opts);
}
A.niche3d = { play, stop, waiting, launch, locked: ids => cur && cur.locked && cur.locked(ids), hold: t => cur && (cur.hold = t), info: () => cur && cur.info() };
