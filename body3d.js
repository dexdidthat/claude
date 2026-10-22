/* =========================================================================
   3D body scan — a holographic figure in a T-pose that slowly spins
   forever. Every muscle is its own shape: grey when you haven't trained it
   this week, Matrix green when you have (brighter the more you've hit it).
   Exposes window.Body3D.mount(el, muscles, selectedId, onPick).
   ========================================================================= */

import * as THREE from './vendor/three.module.min.js';

const GREY = new THREE.Color(0x737d89);
const GREEN_LOW = new THREE.Color(0x0f7a3a);
const GREEN_HIGH = new THREE.Color(0x3dff8f);
const SKIN = new THREE.Color(0x2bd977);
const HEIGHT = 1.78;
const ARM_RAISE = THREE.MathUtils.degToRad(78); // close to a full T-pose
const SPIN_SPEED = 0.32; // radians per second

let renderer, scene, camera, figure, wrap, canvas, rain, clock;
let skinMat, scanRing, particles, haloArcs;
let raf = 0;
let resizeObs = null;
const meshes = {}; // muscle id -> Mesh[]
let muscleData = {};
let selected = null;
let pickCb = null;

const spin = { angle: 0.4, vel: 0, drag: null };

/* ---------- shaders ---------- */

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
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.6);
    float band = smoothstep(0.06, 0.0, abs(vY - uScan));
    float lines = step(0.92, fract(vY * 70.0)) * 0.3;
    float a = 0.02 + rim * 0.55 + band * 0.35 + lines * rim;
    gl_FragColor = vec4(uColor * (0.35 + rim + band * 1.4), a);
  }`;

// Muscles: soft lighting + fibre striations running along the muscle, a rim
// glow, and (when trained) green light flowing through it.
const muscleVertex = `
  varying vec3 vN;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vLen;
  void main() {
    vUv = uv;
    vLen = position.y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }`;
const muscleFragment = `
  uniform vec3 uColor;
  uniform float uLevel;
  uniform float uPulse;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vLen;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vView);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    float diff = max(dot(n, normalize(vec3(0.35, 0.6, 0.75))), 0.0) * 0.55 + 0.45;
    float fibre = smoothstep(0.15, 1.0, 0.5 + 0.5 * sin(vUv.x * 6.2831 * 16.0));
    vec3 col = uColor * diff * (0.72 + 0.28 * fibre);
    col += uColor * rim * (0.5 + uLevel * 0.8);
    float flow = smoothstep(0.82, 1.0, sin(vLen * 14.0 - uTime * 3.0)) * 0.45 * uLevel;
    col += uColor * flow * fibre;
    col *= 1.0 + uPulse;
    gl_FragColor = vec4(col, 1.0);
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
function makeMuscleMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: GREY.clone() }, uLevel: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 } },
    vertexShader: muscleVertex,
    fragmentShader: muscleFragment,
  });
}

const coreMat = new THREE.MeshBasicMaterial({ color: 0x05080a });

/* ---------- geometry ---------- */

// A unit sphere reshaped into a muscle belly. taper > 0 makes the top wider
// than the bottom (like a lat or calf), taper < 0 the reverse; bend curves it
// forward like a muscle wrapping a bone.
const geoCache = {};
function muscleGeo(taper = 0, bend = 0) {
  const key = `${taper}|${bend}`;
  if (geoCache[key]) return geoCache[key];
  const g = new THREE.SphereGeometry(1, 32, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const w = 1 + taper * y * 0.6;
    p.setX(i, p.getX(i) * w);
    p.setZ(i, p.getZ(i) * w + bend * (1 - y * y) * 0.5);
  }
  g.computeVertexNormals();
  return (geoCache[key] = g);
}
const SPHERE = new THREE.SphereGeometry(1, 28, 18);

// A body segment: a near-black solid core (hides muscles on the far side) + glowing skin.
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

function muscle(id, parent, pos, scale, { rot = [0, 0, 0], taper = 0, bend = 0 } = {}) {
  const m = new THREE.Mesh(muscleGeo(taper, bend), makeMuscleMat());
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.renderOrder = 1;
  m.userData.muscle = id;
  m.userData.scale = m.scale.clone();
  parent.add(m);
  (meshes[id] = meshes[id] || []).push(m);
}

function buildFigure() {
  figure = new THREE.Group();

  // Torso: a lathe profile (radius by height), flattened front-to-back.
  const profile = [
    [0.0, 0.84], [0.1, 0.85], [0.15, 0.89], [0.168, 0.94], [0.152, 1.02], [0.138, 1.08], [0.148, 1.16],
    [0.168, 1.26], [0.183, 1.34], [0.188, 1.4], [0.168, 1.46], [0.12, 1.5], [0.06, 1.53], [0.0, 1.535],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  segment(new THREE.LatheGeometry(profile, 40), figure, [0, 0, 0], [1, 1, 0.62]);
  segment(new THREE.CylinderGeometry(0.046, 0.054, 0.12, 20), figure, [0, 1.56, 0]);
  segment(SPHERE, figure, [0, 1.67, 0.005], [0.088, 0.108, 0.098]);

  // muscles along the centre line
  muscle('traps', figure, [0, 1.37, -0.106], [0.05, 0.095, 0.022], { taper: 0.9 });
  const absZ = (y) => 0.62 * Math.sqrt((y < 1.05 ? 0.14 : y < 1.12 ? 0.142 : y < 1.19 ? 0.15 : 0.163) ** 2 - 0.032 ** 2) - 0.003;
  for (const s of [1, -1]) {
    // front of torso
    muscle('chest', figure, [s * 0.084, 1.34, 0.096], [0.084, 0.064, 0.034], { rot: [0.12, s * 0.36, s * -0.12], taper: -0.3 });
    for (const [y, h] of [[1.235, 0.03], [1.165, 0.031], [1.095, 0.031], [1.015, 0.042]]) {
      muscle('abs', figure, [s * 0.033, y, absZ(y)], [0.029, h, 0.017]);
    }
    muscle('obliques', figure, [s * 0.118, 1.1, 0.04], [0.032, 0.085, 0.045], { rot: [0, s * 0.95, s * 0.1], taper: 0.3 });

    // back of torso
    muscle('traps', figure, [s * 0.07, 1.478, -0.03], [0.08, 0.032, 0.045], { rot: [0, 0, s * -0.36] });
    muscle('upperBack', figure, [s * 0.062, 1.33, -0.1], [0.03, 0.06, 0.02], { rot: [0, 0, s * 0.35] }); // rhomboids
    muscle('upperBack', figure, [s * 0.122, 1.355, -0.08], [0.045, 0.045, 0.024], { rot: [0, s * -0.55, 0] }); // infraspinatus / teres
    muscle('lats', figure, [s * 0.122, 1.2, -0.066], [0.058, 0.14, 0.033], { rot: [0, s * -0.62, s * 0.22], taper: 0.7 });
    muscle('lowerBack', figure, [s * 0.03, 1.07, -0.08], [0.024, 0.095, 0.022], { taper: 0.2 });
    muscle('glutes', figure, [s * 0.074, 0.9, -0.074], [0.077, 0.08, 0.054]);
    muscle('glutes', figure, [s * 0.132, 0.955, -0.025], [0.034, 0.045, 0.042], { rot: [0, s * 0.8, 0] }); // glute medius

    // arm, raised into a T-pose
    const arm = new THREE.Group();
    arm.position.set(s * 0.21, 1.43, 0);
    arm.rotation.z = s * ARM_RAISE;
    segment(new THREE.CapsuleGeometry(0.046, 0.22, 6, 18), arm, [0, -0.15, 0]);
    segment(new THREE.CapsuleGeometry(0.038, 0.2, 6, 18), arm, [0, -0.43, 0]);
    segment(SPHERE, arm, [0, -0.61, 0.005], [0.034, 0.06, 0.022]);
    muscle('frontDelts', arm, [0, -0.045, 0.04], [0.044, 0.072, 0.034], { taper: 0.4 });
    muscle('sideDelts', arm, [s * 0.034, -0.055, 0], [0.034, 0.078, 0.044], { taper: 0.4 });
    muscle('rearDelts', arm, [0, -0.045, -0.04], [0.044, 0.072, 0.034], { taper: 0.4 });
    muscle('biceps', arm, [0, -0.165, 0.03], [0.035, 0.09, 0.03], { taper: -0.25 });
    muscle('triceps', arm, [s * 0.008, -0.15, -0.032], [0.04, 0.1, 0.03], { taper: 0.35 });
    muscle('forearms', arm, [0, -0.37, 0.016], [0.036, 0.095, 0.028], { taper: 0.6 });
    muscle('forearms', arm, [0, -0.37, -0.016], [0.034, 0.095, 0.026], { taper: 0.6 });
    figure.add(arm);

    // leg
    const leg = new THREE.Group();
    leg.position.set(s * 0.09, 0.88, 0);
    leg.rotation.z = s * 0.05;
    segment(new THREE.CapsuleGeometry(0.072, 0.26, 6, 20), leg, [0, -0.2, 0]);
    segment(new THREE.CapsuleGeometry(0.048, 0.3, 6, 18), leg, [0, -0.62, 0]);
    segment(SPHERE, leg, [0, -0.85, 0.05], [0.045, 0.03, 0.105]);
    muscle('quads', leg, [0, -0.19, 0.05], [0.034, 0.16, 0.032], { taper: 0.3 }); // rectus femoris
    muscle('quads', leg, [s * 0.042, -0.2, 0.022], [0.034, 0.15, 0.04], { taper: 0.2 }); // vastus lateralis
    muscle('quads', leg, [s * -0.03, -0.31, 0.036], [0.034, 0.07, 0.032], { taper: -0.5 }); // vastus medialis
    muscle('hamstrings', leg, [s * 0.024, -0.21, -0.04], [0.031, 0.15, 0.033], { taper: 0.2 });
    muscle('hamstrings', leg, [s * -0.024, -0.21, -0.04], [0.031, 0.15, 0.033], { taper: 0.2 });
    muscle('adductors', leg, [s * -0.045, -0.12, 0.004], [0.032, 0.12, 0.045], { taper: 0.6 });
    muscle('calves', leg, [s * 0.018, -0.53, -0.03], [0.026, 0.085, 0.031], { taper: 0.5 });
    muscle('calves', leg, [s * -0.018, -0.53, -0.03], [0.026, 0.085, 0.031], { taper: 0.5 });
    figure.add(leg);
  }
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

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(0.8, 64),
    new THREE.MeshBasicMaterial({ map: radialTexture([[0, 'rgba(43,217,119,0.32)'], [0.5, 'rgba(43,217,119,0.07)'], [1, 'rgba(43,217,119,0)']]), transparent: true, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  for (const [r, o] of [[0.48, 0.5], [0.64, 0.22]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.006, 96), new THREE.MeshBasicMaterial({ ...glow, opacity: o, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    scene.add(ring);
  }
  haloArcs = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    haloArcs.add(new THREE.Mesh(new THREE.RingGeometry(0.54, 0.555, 48, 1, (i * 2 * Math.PI) / 3, 1.3), new THREE.MeshBasicMaterial({ ...glow, opacity: 0.7, side: THREE.DoubleSide })));
  }
  haloArcs.rotation.x = -Math.PI / 2;
  haloArcs.position.y = 0.004;
  scene.add(haloArcs);

  scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.0035, 8, 96), new THREE.MeshBasicMaterial({ ...glow, opacity: 0.9 }));
  scanRing.rotation.x = Math.PI / 2;
  scene.add(scanRing);

  const n = 160;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.65;
    pos.set([Math.cos(a) * r, Math.random() * HEIGHT * 1.1, Math.sin(a) * r], i * 3);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  particles = new THREE.Points(pg, new THREE.PointsMaterial({ ...glow, size: 0.011, opacity: 0.5 }));
  scene.add(particles);
}

/* ---------- Matrix code rain behind the figure ---------- */

const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ0123456789';
function makeRain() {
  const c = document.createElement('canvas');
  c.className = 'body3d-rain';
  const ctx = c.getContext('2d');
  const size = 14;
  let drops = [];
  let w = 0, h = 0, last = 0;
  return {
    el: c,
    resize(nw, nh) {
      w = nw;
      h = nh;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops = Array.from({ length: Math.ceil(w / size) }, () => Math.random() * -h / size);
      ctx.fillStyle = '#040806';
      ctx.fillRect(0, 0, w, h);
    },
    draw(now) {
      if (now - last < 55) return;
      last = now;
      ctx.fillStyle = 'rgba(4, 8, 6, 0.14)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = `${size - 2}px monospace`;
      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * size;
        ctx.fillStyle = Math.random() < 0.06 ? 'rgba(170, 255, 200, 0.55)' : 'rgba(43, 217, 119, 0.28)';
        ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], i * size, y);
        drops[i] = y > h && Math.random() > 0.975 ? 0 : drops[i] + 1;
      }
    },
  };
}

function init() {
  wrap = document.createElement('div');
  wrap.className = 'body3d-wrap';
  rain = makeRain();
  canvas = document.createElement('canvas');
  canvas.className = 'body3d';
  canvas.setAttribute('aria-label', 'Rotating 3D body scan: muscles trained this week glow green');
  canvas.setAttribute('role', 'img');
  wrap.append(rain.el, canvas);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  clock = new THREE.Clock();

  skinMat = makeSkinMat();
  buildFigure();
  buildStage();
  bindPointer();
}

/* ---------- interaction ---------- */

function bindPointer() {
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => {
    spin.drag = { x: e.clientX, y: e.clientY, lastX: e.clientX, moved: 0 };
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
    if (!d || d.moved > 6 || e.type === 'pointercancel') return;
    spin.vel = 0;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hits = ray.intersectObjects(Object.values(meshes).flat(), false);
    if (pickCb) pickCb(hits.length ? hits[0].object.userData.muscle : null);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

/* ---------- applying data ---------- */

function paint() {
  for (const [id, list] of Object.entries(meshes)) {
    const c = Math.max(0, Math.min(1, (muscleData[id] && muscleData[id].coverage) || 0));
    for (const m of list) {
      const u = m.material.uniforms;
      if (c > 0) u.uColor.value.copy(GREEN_LOW).lerp(GREEN_HIGH, c);
      else u.uColor.value.copy(GREY);
      u.uLevel.value = c;
    }
  }
}

/* ---------- render loop ---------- */

function frame(now) {
  if (!wrap.isConnected) { raf = 0; return; }
  raf = requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // always turning; a drag or flick just adds to it
  if (!spin.drag) {
    spin.angle += (SPIN_SPEED + spin.vel) * dt;
    spin.vel *= Math.pow(0.05, dt);
  }
  figure.rotation.y = spin.angle;
  figure.position.y = Math.sin(t * 1.3) * 0.005;

  const scanY = (Math.sin(t * 0.8) * 0.5 + 0.5) * HEIGHT * 0.98 + 0.02;
  skinMat.uniforms.uScan.value = scanY;
  scanRing.position.y = scanY;
  scanRing.scale.setScalar(scanY > 1.5 ? 0.6 : scanY < 0.85 ? 0.75 : 1);
  haloArcs.rotation.z = t * 0.5;

  const p = particles.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) + dt * 0.06;
    if (y > HEIGHT * 1.1) y = 0;
    p.setY(i, y);
  }
  p.needsUpdate = true;

  const pulse = Math.sin(t * 5) * 0.5 + 0.5;
  for (const [id, list] of Object.entries(meshes)) {
    const on = id === selected;
    for (const m of list) {
      m.material.uniforms.uTime.value = t;
      m.material.uniforms.uPulse.value = on ? 0.4 + 0.6 * pulse : 0;
      m.scale.copy(m.userData.scale).multiplyScalar(on ? 1.05 + 0.07 * pulse : 1);
    }
  }
  rain.draw(now);
  renderer.render(scene, camera);
}

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  rain.resize(w, h);
  camera.aspect = w / h;
  // fit the whole T-pose (about 1.9 wide, 1.95 tall) whatever the screen shape
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(1.95 / 2 / tan, 1.9 / 2 / (tan * camera.aspect));
  camera.position.set(0, 1.0, dist);
  camera.lookAt(0, 0.9, 0);
  camera.updateProjectionMatrix();
}

function mount(el, data, selectedId, onPick) {
  try {
    if (!renderer) init();
  } catch (e) {
    el.innerHTML = '<p class="scan-fallback">3D isn’t supported on this browser. Your muscle list is below.</p>';
    return;
  }
  muscleData = data || {};
  pickCb = onPick;
  selected = selectedId || null;
  paint();
  el.replaceChildren(wrap);
  if (resizeObs) resizeObs.disconnect();
  resizeObs = new ResizeObserver(resize);
  resizeObs.observe(el);
  resize();
  if (!raf) { clock.getDelta(); raf = requestAnimationFrame(frame); }
}

window.Body3D = { mount };
window.dispatchEvent(new Event('body3d-ready'));
