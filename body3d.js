/* =========================================================================
   3D body scan — a holographic figure that spins 360° and lights up each
   muscle group by how much you've trained it this week.
   Exposes window.Body3D.mount(el, muscles, selectedId, onPick, { face }).
   ========================================================================= */

import * as THREE from './vendor/three.module.min.js';

const TYPE_COLORS = { push: 0xff8a65, pull: 0x64b5f6, legs: 0x81c784, core: 0xb39ddb };
const IDLE = new THREE.Color(0x1d2a3c);
const IDLE_GLOW = new THREE.Color(0x1b4a6b);
const SKIN = new THREE.Color(0x6fd3ff);
const HEIGHT = 1.78;

// Which way the figure should face to show a muscle (0 = front, PI = back).
const FACING = {
  chest: 0, frontDelts: 0, abs: 0, biceps: 0, quads: 0, adductors: 0, forearms: 0.4,
  sideDelts: Math.PI / 2,
  traps: Math.PI, upperBack: Math.PI, lats: Math.PI, rearDelts: Math.PI, triceps: Math.PI,
  lowerBack: Math.PI, glutes: Math.PI, hamstrings: Math.PI, calves: Math.PI,
};

let renderer, scene, camera, figure, canvas, clock;
let skinMat, scanRing, particles, haloArcs;
let raf = 0;
let resizeObs = null;
const meshes = {}; // muscle id -> Mesh[]
let muscleData = {};
let selected = null;
let pickCb = null;

const spin = { angle: 0.5, vel: 0, target: null, idleUntil: 0, drag: null };

/* ---------- materials ---------- */

const skinVertex = `
  varying vec3 vN;
  varying vec3 vView;
  varying float vY;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vY = wp.y;
    vec4 mv = viewMatrix * wp;
    vView = -mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }`;
const skinFragment = `
  uniform vec3 uColor;
  uniform float uScan;
  varying vec3 vN;
  varying vec3 vView;
  varying float vY;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.4);
    float band = smoothstep(0.07, 0.0, abs(vY - uScan));
    float lines = step(0.9, fract(vY * 55.0)) * 0.35;
    float a = 0.03 + rim * 0.7 + band * 0.45 + lines * rim;
    gl_FragColor = vec4(uColor * (0.5 + rim + band * 1.5), a);
  }`;

function makeSkinMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: SKIN }, uScan: { value: 0 } },
    vertexShader: skinVertex,
    fragmentShader: skinFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const coreMat = new THREE.MeshBasicMaterial({ color: 0x070a12 });

/* ---------- figure construction ---------- */

const SPHERE = new THREE.SphereGeometry(1, 28, 18);

// A body segment: a dark solid core (hides muscles on the far side) + glowing skin.
function segment(geo, parent, pos, scale = [1, 1, 1], rot = [0, 0, 0]) {
  for (const [mat, grow] of [[coreMat, 0.985], [skinMat, 1]]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(scale[0] * grow, scale[1] * grow, scale[2] * grow);
    m.rotation.set(...rot);
    m.renderOrder = mat === skinMat ? 2 : 0;
    parent.add(m);
  }
}

function muscle(id, parent, pos, scale, rot = [0, 0, 0]) {
  const mat = new THREE.MeshStandardMaterial({ color: IDLE.clone(), roughness: 0.35, metalness: 0.1, emissive: 0x000000, transparent: true, opacity: 0.94 });
  const m = new THREE.Mesh(SPHERE, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.renderOrder = 1;
  m.userData.muscle = id;
  parent.add(m);
  (meshes[id] = meshes[id] || []).push(m);
}

function buildFigure() {
  figure = new THREE.Group();

  // Torso: a lathe profile (radius by height), flattened front-to-back.
  const profile = [
    [0.0, 0.84], [0.1, 0.85], [0.15, 0.89], [0.17, 0.94], [0.155, 1.02], [0.14, 1.08], [0.15, 1.16],
    [0.17, 1.26], [0.185, 1.34], [0.19, 1.4], [0.17, 1.46], [0.12, 1.5], [0.06, 1.53], [0.0, 1.535],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  segment(new THREE.LatheGeometry(profile, 40), figure, [0, 0, 0], [1, 1, 0.62]);
  segment(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 20), figure, [0, 1.56, 0]);
  segment(SPHERE, figure, [0, 1.67, 0.005], [0.088, 0.108, 0.098]);

  for (const s of [1, -1]) {
    // torso muscles
    muscle('chest', figure, [s * 0.085, 1.335, 0.094], [0.08, 0.06, 0.036], [0.1, s * 0.35, s * -0.1]);
    muscle('frontDelts', figure, [s * 0.19, 1.425, 0.045], [0.045, 0.06, 0.036], [0, s * 0.5, 0]);
    muscle('sideDelts', figure, [s * 0.232, 1.415, 0], [0.034, 0.062, 0.05], [0, 0, s * 0.2]);
    muscle('rearDelts', figure, [s * 0.19, 1.425, -0.045], [0.045, 0.06, 0.036], [0, s * -0.5, 0]);
    muscle('traps', figure, [s * 0.065, 1.478, -0.035], [0.075, 0.032, 0.045], [0, 0, s * -0.38]);
    muscle('lats', figure, [s * 0.118, 1.235, -0.066], [0.055, 0.125, 0.034], [0, s * -0.6, s * 0.2]);
    muscle('lowerBack', figure, [s * 0.035, 1.07, -0.081], [0.03, 0.07, 0.022]);
    muscle('glutes', figure, [s * 0.075, 0.905, -0.076], [0.075, 0.078, 0.052]);
    for (const y of [1.06, 1.13, 1.2]) {
      const z = 0.62 * Math.sqrt((y < 1.1 ? 0.145 : y < 1.17 ? 0.15 : 0.16) ** 2 - 0.033 ** 2) - 0.004;
      muscle('abs', figure, [s * 0.034, y, z], [0.03, 0.031, 0.018]);
    }

    // arm
    const arm = new THREE.Group();
    arm.position.set(s * 0.215, 1.43, 0);
    arm.rotation.z = s * 0.18;
    segment(new THREE.CapsuleGeometry(0.048, 0.22, 6, 18), arm, [0, -0.15, 0]);
    segment(new THREE.CapsuleGeometry(0.04, 0.2, 6, 18), arm, [0, -0.43, 0]);
    segment(SPHERE, arm, [0, -0.61, 0.005], [0.034, 0.06, 0.022]);
    muscle('biceps', arm, [0, -0.15, 0.03], [0.038, 0.095, 0.032]);
    muscle('triceps', arm, [0, -0.14, -0.032], [0.042, 0.105, 0.032]);
    muscle('forearms', arm, [0, -0.39, 0.004], [0.043, 0.1, 0.04]);
    figure.add(arm);

    // leg
    const leg = new THREE.Group();
    leg.position.set(s * 0.09, 0.88, 0);
    leg.rotation.z = s * 0.03;
    segment(new THREE.CapsuleGeometry(0.075, 0.26, 6, 20), leg, [0, -0.2, 0]);
    segment(new THREE.CapsuleGeometry(0.05, 0.3, 6, 18), leg, [0, -0.62, 0]);
    segment(SPHERE, leg, [0, -0.85, 0.05], [0.045, 0.03, 0.105]);
    muscle('quads', leg, [0, -0.2, 0.035], [0.07, 0.17, 0.055]);
    muscle('hamstrings', leg, [0, -0.21, -0.035], [0.065, 0.16, 0.05]);
    muscle('adductors', leg, [s * -0.042, -0.13, 0.005], [0.034, 0.12, 0.05]);
    muscle('calves', leg, [0, -0.55, -0.026], [0.043, 0.1, 0.036]);
    figure.add(leg);
  }
  muscle('upperBack', figure, [0, 1.335, -0.104], [0.075, 0.075, 0.03]);
  scene.add(figure);
}

function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildStage() {
  const glow = { color: SKIN, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  // floor glow + rings
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 64),
    new THREE.MeshBasicMaterial({ map: radialTexture([[0, 'rgba(111,211,255,0.35)'], [0.5, 'rgba(111,211,255,0.08)'], [1, 'rgba(111,211,255,0)']]), transparent: true, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (const [r, o] of [[0.46, 0.5], [0.6, 0.25]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.006, 96), new THREE.MeshBasicMaterial({ ...glow, opacity: o, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);
  }
  haloArcs = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.535, 48, 1, (i * 2 * Math.PI) / 3, 1.3), new THREE.MeshBasicMaterial({ ...glow, opacity: 0.7, side: THREE.DoubleSide }));
    haloArcs.add(arc);
  }
  haloArcs.rotation.x = -Math.PI / 2;
  haloArcs.position.y = 0.004;
  scene.add(haloArcs);

  // the scanning ring that sweeps up and down the body
  scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.0035, 8, 96), new THREE.MeshBasicMaterial({ ...glow, opacity: 0.9 }));
  scanRing.rotation.x = Math.PI / 2;
  scene.add(scanRing);

  // drifting dust
  const n = 140;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.5;
    pos.set([Math.cos(a) * r, Math.random() * HEIGHT * 1.1, Math.sin(a) * r], i * 3);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  particles = new THREE.Points(pg, new THREE.PointsMaterial({ ...glow, size: 0.012, opacity: 0.55 }));
  scene.add(particles);
}

function init() {
  canvas = document.createElement('canvas');
  canvas.className = 'body3d';
  canvas.setAttribute('aria-label', 'Rotating 3D body scan showing the muscles you trained this week');
  canvas.setAttribute('role', 'img');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 1.12, 3.9);
  camera.lookAt(0, 0.9, 0);
  clock = new THREE.Clock();

  scene.add(new THREE.HemisphereLight(0xbfe6ff, 0x0a0f1a, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fd3ff, 1.2);
  rim.position.set(-2, 1.5, -2.5);
  scene.add(rim);

  skinMat = makeSkinMat();
  buildFigure();
  buildStage();
  bindPointer();
}

/* ---------- interaction ---------- */

function bindPointer() {
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => {
    spin.drag = { x: e.clientX, y: e.clientY, lastX: e.clientX, t: performance.now(), moved: 0 };
    spin.target = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const d = spin.drag;
    if (!d) return;
    const dx = e.clientX - d.lastX;
    d.moved += Math.abs(dx) + Math.abs(e.clientY - d.y) * 0.1;
    spin.angle += dx * 0.012;
    spin.vel = dx * 0.012 * 60;
    d.lastX = e.clientX;
  });
  const end = (e) => {
    const d = spin.drag;
    spin.drag = null;
    spin.idleUntil = performance.now() + 2500;
    if (!d || d.moved > 6 || e.type === 'pointercancel') return;
    // a tap: find the muscle under the finger
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hits = ray.intersectObjects(Object.values(meshes).flat(), false);
    const id = hits.length ? hits[0].object.userData.muscle : null;
    if (pickCb) pickCb(id);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function faceMuscle(id) {
  if (!(id in FACING)) return;
  // pick the equivalent target angle closest to where we are now
  const want = -FACING[id];
  const twoPi = Math.PI * 2;
  spin.target = want + Math.round((spin.angle - want) / twoPi) * twoPi;
  spin.idleUntil = performance.now() + 5000;
}

/* ---------- applying data ---------- */

function paint() {
  for (const [id, list] of Object.entries(meshes)) {
    const info = muscleData[id] || { coverage: 0, type: 'core' };
    const c = Math.max(0, Math.min(1, info.coverage));
    const tint = new THREE.Color(TYPE_COLORS[info.type] || TYPE_COLORS.core);
    for (const m of list) {
      m.material.color.copy(IDLE).lerp(tint, c > 0 ? 0.3 + 0.5 * c : 0);
      m.material.emissive.copy(c > 0 ? tint : IDLE_GLOW);
      m.material.emissiveIntensity = c > 0 ? 0.2 + 0.75 * c : 0.35;
      m.userData.scale = m.userData.scale || m.scale.clone();
      m.userData.base = m.material.emissiveIntensity;
    }
  }
}

/* ---------- render loop ---------- */

function frame() {
  if (!canvas.isConnected) { raf = 0; return; }
  raf = requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const now = performance.now();

  if (!spin.drag) {
    if (spin.target !== null) {
      spin.angle += (spin.target - spin.angle) * Math.min(1, dt * 5);
      if (Math.abs(spin.target - spin.angle) < 0.002) spin.target = null;
    } else if (Math.abs(spin.vel) > 0.05) {
      spin.angle += spin.vel * dt;
      spin.vel *= Math.pow(0.04, dt);
    } else if (now > spin.idleUntil) {
      spin.angle += dt * 0.45; // the slow 360° turntable spin
    }
  }
  figure.rotation.y = spin.angle;
  figure.position.y = Math.sin(t * 1.3) * 0.006;

  const scanY = (Math.sin(t * 0.9) * 0.5 + 0.5) * HEIGHT * 0.98 + 0.02;
  skinMat.uniforms.uScan.value = scanY;
  scanRing.position.y = scanY;
  scanRing.scale.setScalar(scanY > 1.5 ? 0.6 : scanY < 0.85 ? 0.75 : 1);
  haloArcs.rotation.z = t * 0.6;

  const p = particles.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) + dt * 0.06;
    if (y > HEIGHT * 1.1) y = 0;
    p.setY(i, y);
  }
  p.needsUpdate = true;

  // a selected muscle pulses
  for (const [id, list] of Object.entries(meshes)) {
    for (const m of list) {
      const base = m.userData.base || 0;
      const pulse = Math.sin(t * 5) * 0.5 + 0.5;
      const on = id === selected;
      m.material.emissiveIntensity = on ? 0.7 + 0.6 * pulse : base;
      if (m.userData.scale) m.scale.copy(m.userData.scale).multiplyScalar(on ? 1.06 + 0.08 * pulse : 1);
    }
  }
  renderer.render(scene, camera);
}

function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = parent.clientWidth, h = parent.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function mount(el, data, selectedId, onPick, opts = {}) {
  try {
    if (!renderer) init();
  } catch (e) {
    el.innerHTML = '<p class="scan-fallback">3D isn’t supported on this browser — your muscle list is below.</p>';
    return;
  }
  muscleData = data || {};
  pickCb = onPick;
  selected = selectedId || null;
  if (selected && opts.face) faceMuscle(selected);
  paint();
  el.replaceChildren(canvas);
  if (resizeObs) resizeObs.disconnect();
  resizeObs = new ResizeObserver(resize);
  resizeObs.observe(el);
  resize();
  if (!raf) { clock.getDelta(); raf = requestAnimationFrame(frame); }
}

window.Body3D = { mount };
window.dispatchEvent(new Event('body3d-ready'));
