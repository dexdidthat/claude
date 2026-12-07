import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// the projects arrive decrypted from the door (door.js); none are in the page itself
const PROJECTS = (window.__B7 && window.__B7.projects) || [];
import { makeSurfaces, keyboardTexture, ventTexture } from './textures.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = innerWidth < 700;

/* ------------------------------------------------------------------ renderer */

const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  fallback();
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.5 : 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
const camera = new THREE.PerspectiveCamera(narrow ? 74 : 62, innerWidth / innerHeight, 0.05, 90);
camera.rotation.order = 'YXZ';

/* ------------------------------------------------------------------ post-processing */

// ambient occlusion (soft contact shadows in every corner), bloom on lights and screens,
// then a film pass: vignette, a touch of lens fringing, colour grade and grain
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform vec2 res; varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * 0.012;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float vig = smoothstep(0.9, 0.2, length(c * vec2(1.0, 0.85)));
      col *= mix(0.58, 1.0, vig);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col * vec3(0.95, 1.0, 1.05), col * vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.9, l));
      float n = fract(sin(dot(floor(vUv * res) + fract(time) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.045 * (0.25 + l);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
let gtao = null;
if (!narrow) {
  gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 1.0;
  gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
  composer.addPass(gtao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.38, 0.6, 0.88);
composer.addPass(bloom);
const grade = new ShaderPass(GradeShader);
composer.addPass(grade);
composer.addPass(new OutputPass());
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(innerWidth, innerHeight);
const perf = { t: 0, n: 0, step: 0 };
// if frames run slow, drop the most expensive effects first
function adaptQuality(dt) {
  perf.t += dt; perf.n++;
  if (perf.n < 90) return;
  const avg = perf.t / perf.n;
  perf.t = 0; perf.n = 0;
  if (avg < 0.04) return;
  if (gtao && gtao.enabled) { gtao.enabled = false; return; }
  if (perf.step === 0) { perf.step = 1; renderer.setPixelRatio(1); composer.setPixelRatio(1); composer.setSize(innerWidth, innerHeight); return; }
  if (perf.step === 1) { perf.step = 2; bloom.enabled = false; }
}


/* ------------------------------------------------------------------ helpers */

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const std = (color, roughness = 0.85, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const basic = (color) => new THREE.MeshBasicMaterial({ color });

// textures tile at real-world size: a material's userData.tile is metres per repeat
function worldUV(geo, w, h, d, tile) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
    }
  }
}
function box(w, h, d, mat, x, y, z, parent) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (mat.userData && mat.userData.tile) worldUV(geo, w, h, d, mat.userData.tile);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function rbox(w, h, d, r, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function ball(r, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function capsule(r, len, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
function plane(w, h, mat, x, y, z, ry, parent) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  if (parent) parent.add(m);
  return m;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.g = g;
  return t;
}
function castAll(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}
// a wall along x at depth z with a rectangular hole (for doors)
function wallWithHole(parent, mat, x0, x1, h, z, thick, hx, hw, hh) {
  const l = hx - hw / 2 - x0, r = x1 - (hx + hw / 2);
  if (l > 0) box(l, h, thick, mat, x0 + l / 2, h / 2, z, parent);
  if (r > 0) box(r, h, thick, mat, x1 - r / 2, h / 2, z, parent);
  box(hw, h - hh, thick, mat, hx, hh + (h - hh) / 2, z, parent);
}

/* ------------------------------------------------------------------ reflections for metal */

function makeEnv() {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x6a6e72, side: THREE.BackSide }));
  env.add(room);
  const lamp = (w, d, x, y, z, c) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(x, y, z);
    env.add(m);
  };
  lamp(6, 1.2, 0, 2.9, 0, 0xffffff);
  lamp(8, 0.6, 0, 0.5, -4.9, 0xb8bcc0);
  lamp(8, 0.6, 0, 0.5, 4.9, 0xb8bcc0);
  lamp(1, 6, -4, 2.6, 0, 0xd8e4ff);
  lamp(1, 6, 4, 2.6, 0, 0xfff1dc);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 10), new THREE.MeshBasicMaterial({ color: 0x0c0c0c }));
  floor.position.y = -2.95;
  env.add(floor);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(env, 0.02).texture;
  pm.dispose();
  return t;
}
const envTex = makeEnv();

const T = makeSurfaces(narrow);
const surf = (t, tile, extra = {}) => {
  const mat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, ...extra });
  mat.userData.tile = tile;
  return mat;
};
const cloth = (color, rough = 0.95) => new THREE.MeshStandardMaterial({ color, normalMap: T.cloth.normalMap, normalScale: new THREE.Vector2(0.3, 0.3), roughness: rough });
const M = {
  steel: surf(T.brushed, 2.0, { metalness: 0.92, envMap: envTex, envMapIntensity: 1.5, normalScale: new THREE.Vector2(0.15, 0.15) }),
  steelDark: std(0x80868c, 0.4, 1, { envMap: envTex, envMapIntensity: 0.9 }),
  seam: basic(0x1a1c1e),
  carFloor: surf(T.rubber, 0.5),
  wall: surf(T.plaster, 2.4, { normalScale: new THREE.Vector2(0.18, 0.18) }),
  ceiling: surf(T.ceiling, 1.2, { normalScale: new THREE.Vector2(0.35, 0.35), emissive: 0xffffff, emissiveMap: T.ceiling.map, emissiveIntensity: 0.32 }),
  carpet: surf(T.carpet, 1.0, { normalScale: new THREE.Vector2(0.55, 0.55) }),
  marble: surf(T.marble, 1.2, { envMap: envTex, envMapIntensity: 0.5 }),
  wood: surf(T.wood, 1.8),
  base: std(0x3c4a3e, 0.7),
  panel: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.25, 1.2) }),
  deskTop: surf(T.laminate, 1.4),
  edge: std(0xb9b4a5, 0.5),
  deskLeg: std(0x9fa39a, 0.5, 0.6, { envMap: envTex }),
  fabric: surf(T.fabric, 0.3),
  trim: std(0xcfd2c8, 0.5, 0.3),
  beige: surf(T.plastic, 0.35),
  keys: std(0xcfc9b6, 0.6),
  keyTop: new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6 }),
  vents: new THREE.MeshStandardMaterial({ map: ventTexture(), roughness: 0.6 }),
  dark: std(0x1d1f1f, 0.6),
  chair: new THREE.MeshStandardMaterial({ color: 0x3a3f3e, map: T.fabric.map, normalMap: T.fabric.normalMap, roughness: 1 }),
  pants: cloth(0x2c3036),
  shoe: std(0x15161a, 0.5),
  paper: std(0xfbfaf5, 0.9),
  pot: std(0xeceae2, 0.6),
  leaf: std(0x2f5a3a, 0.8),
  cabinet: std(0xc8cbc4, 0.5, 0.2),
  hit: new THREE.MeshBasicMaterial({ visible: false }),
  // CRT glass: adds a faint reflection of the room on top of the picture
  glass: new THREE.MeshStandardMaterial({ color: 0x000000, metalness: 1, roughness: 0.12, envMap: envTex, envMapIntensity: 0.5, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
};

/* ------------------------------------------------------------------ elevator car */

const car = new THREE.Group();
scene.add(car);
const DOOR_W = 1.1, DOOR_H = 2.15, CAR_H = 2.6;

box(2.04, 0.04, 2.24, M.carFloor, 0, -0.02, 1.1, car);
box(0.04, CAR_H, 2.24, M.steel, -1.02, CAR_H / 2, 1.1, car);
box(0.04, CAR_H, 2.24, M.steel, 1.02, CAR_H / 2, 1.1, car);
box(2.08, CAR_H, 0.04, M.steel, 0, CAR_H / 2, 2.22, car);
for (const z of [0.55, 1.1, 1.65]) {
  box(0.004, CAR_H, 0.008, M.seam, -0.998, CAR_H / 2, z, car);
  box(0.004, CAR_H, 0.008, M.seam, 0.998, CAR_H / 2, z, car);
}
for (const x of [-0.5, 0.5]) box(0.008, CAR_H, 0.004, M.seam, x, CAR_H / 2, 2.198, car);
// handrails
const rail = cyl(0.022, 0.022, 1.7, M.steelDark, 0, 0.95, 2.12, car);
rail.rotation.z = Math.PI / 2;
for (const x of [-0.8, 0.8]) box(0.03, 0.03, 0.09, M.steelDark, x, 0.95, 2.16, car);
// ceiling and light
box(2.08, 0.04, 2.26, M.dark, 0, CAR_H + 0.02, 1.1, car);
const carLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.22, 1.08) });
box(1.5, 0.012, 1.5, carLamp, 0, CAR_H - 0.006, 1.1, car);
const carLight = new THREE.PointLight(0xfff0da, 5.5, 0, 2);
carLight.position.set(0, CAR_H - 0.2, 1.2);
car.add(carLight);
// front wall with the door hole
wallWithHole(car, M.steel, -1.04, 1.04, CAR_H, -0.01, 0.06, 0, DOOR_W, DOOR_H);
// doors
const doorL = box(0.57, DOOR_H, 0.03, M.steel, 0, DOOR_H / 2, 0.045, car);
const doorR = box(0.57, DOOR_H, 0.03, M.steel, 0, DOOR_H / 2, 0.045, car);
let doorOpen = 1, doorTarget = 1;
function placeDoors() {
  const k = ease(doorOpen);
  doorL.position.x = lerp(-0.28, -0.84, k);
  doorR.position.x = lerp(0.28, 0.84, k);
}
placeDoors();

// floor indicator above the door
const FLOORS = ['L', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
let floorShown = 'L', floorArrow = '';
const indTex = canvasTex(256, 80, () => {});
function drawIndicator() {
  const g = indTex.userData.g;
  g.fillStyle = '#0b0b0a';
  g.fillRect(0, 0, 256, 80);
  g.fillStyle = '#ffb347';
  g.shadowColor = '#ff8a1f';
  g.shadowBlur = 14;
  g.font = 'bold 54px "Archivo Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(floorShown, 150, 44);
  if (floorArrow) {
    g.beginPath();
    g.moveTo(62, 28); g.lineTo(90, 28); g.lineTo(76, 56); g.closePath();
    g.fill();
  }
  g.shadowBlur = 0;
  indTex.needsUpdate = true;
}
drawIndicator();
plane(0.46, 0.144, new THREE.MeshBasicMaterial({ map: indTex }), 0, 2.38, 0.024, 0, car);

// button panel
const btnTex = canvasTex(128, 360, () => {});
let lit = -1;
function drawButtons() {
  const g = btnTex.userData.g;
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#9aa0a6'); grad.addColorStop(0.5, '#d3d7db'); grad.addColorStop(1, '#a3a9ae');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 360);
  const labels = ['L', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7'];
  labels.forEach((l, i) => {
    const x = i % 2 ? 88 : 40, y = 60 + Math.floor(i / 2) * 64;
    g.beginPath(); g.arc(x, y, 20, 0, Math.PI * 2);
    g.fillStyle = i === lit ? '#ffcf7a' : '#3a3d40'; g.fill();
    g.lineWidth = 3; g.strokeStyle = i === lit ? '#ff9b2e' : '#6c7176'; g.stroke();
    g.fillStyle = i === lit ? '#3a2200' : '#d9dcdf';
    g.font = 'bold 16px "Archivo Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(l, x, y + 1);
  });
  btnTex.needsUpdate = true;
}
drawButtons();
plane(0.17, 0.48, new THREE.MeshBasicMaterial({ map: btnTex }), 0.995, 1.2, 0.42, -Math.PI / 2, car);

/* ------------------------------------------------------------------ lobby (the surface) */

const lobby = new THREE.Group();
scene.add(lobby);
{
  const wood = canvasTex(256, 256, (g) => {
    g.fillStyle = '#3a2618'; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = `rgba(0,0,0,${0.25 + (x % 64 ? 0.1 : 0)})`; g.fillRect(x, 0, 3, 256);
      for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,220,180,0.035)'; g.fillRect(x + 4 + Math.random() * 26, 0, 1, 256); }
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(3, 1);
  void wood;
  const woodMat = M.wood;
  const stone = M.marble;
  box(10, 0.04, 10, stone, 0, -0.02, -5, lobby);
  box(10, 0.04, 10, std(0x1b1512, 0.9), 0, 3.6, -5, lobby);
  box(0.1, 3.6, 10, woodMat, -4.5, 1.8, -5, lobby);
  box(0.1, 3.6, 10, woodMat, 4.5, 1.8, -5, lobby);
  box(9, 3.6, 0.1, woodMat, 0, 1.8, -9, lobby);
  wallWithHole(lobby, std(0x1d1d1d, 0.4, 0.2), -4.5, 4.5, 3.6, -0.08, 0.06, 0, DOOR_W, DOOR_H);
  // brass frame
  const brass = std(0xb08a4a, 0.3, 1, { envMap: envTex });
  box(0.07, DOOR_H + 0.07, 0.05, brass, -DOOR_W / 2 - 0.035, DOOR_H / 2, -0.13, lobby);
  box(0.07, DOOR_H + 0.07, 0.05, brass, DOOR_W / 2 + 0.035, DOOR_H / 2, -0.13, lobby);
  box(DOOR_W + 0.14, 0.07, 0.05, brass, 0, DOOR_H + 0.035, -0.13, lobby);
  // logo wall
  const logo = canvasTex(1024, 320, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f6e7c8'; g.shadowColor = '#ffcf8a'; g.shadowBlur = 30;
    g.font = '800 120px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DEX INDUSTRIES', w / 2, h / 2 - 20);
    g.shadowBlur = 0; g.fillStyle = '#b99d6c'; g.font = '500 38px Archivo, sans-serif';
    g.fillText('Work that never stops', w / 2, h / 2 + 80);
  });
  const lm = new THREE.MeshBasicMaterial({ map: logo, transparent: true, blending: THREE.AdditiveBlending });
  plane(4.2, 1.3, lm, 0, 2.2, -8.94, 0, lobby);
  // reception desk
  const desk = box(2.6, 1.05, 0.7, std(0x0f0f0f, 0.3), 0, 0.525, -5.6, lobby);
  box(2.64, 0.04, 0.74, brass, 0, 1.07, -5.6, lobby);
  void desk;
  const lampShade = cyl(0.12, 0.18, 0.18, std(0xf1d9a8, 0.8, 0, { emissive: 0xffb86b, emissiveIntensity: 1.4 }), 0.8, 1.36, -5.7, lobby);
  void lampShade;
  cyl(0.015, 0.015, 0.28, brass, 0.8, 1.2, -5.7, lobby);
  // plants
  for (const x of [-3.6, 3.6]) {
    cyl(0.3, 0.24, 0.6, std(0x151515, 0.4), x, 0.3, -2.4, lobby);
    for (let i = 0; i < 7; i++) {
      const lf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.1, 6), M.leaf);
      lf.position.set(x + Math.sin(i * 0.9) * 0.15, 1.05, -2.4 + Math.cos(i * 0.9) * 0.15);
      lf.rotation.set(Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4);
      lobby.add(lf);
    }
  }
  const warm = new THREE.PointLight(0xffc98a, 20, 0, 2);
  warm.position.set(0, 3.1, -4);
  lobby.add(warm);
  const warm2 = new THREE.PointLight(0xffb070, 6, 0, 2);
  warm2.position.set(0, 2.6, -8);
  lobby.add(warm2);
  lobby.add(new THREE.AmbientLight(0x6b5040, 0.5));
}

/* ------------------------------------------------------------------ office floor */

const office = new THREE.Group();
office.visible = false;
scene.add(office);

const nDesks = Math.max(4, Math.ceil((PROJECTS.length + 1) / 4) * 4);
const nPods = nDesks / 4;
const cols = nPods <= 3 ? nPods : nPods === 4 ? 2 : 3;
const rows = Math.ceil(nPods / cols);
const SP = 7.5;
const W = Math.max(20, cols * SP + 8);
const D = Math.max(18, 7.5 + (rows - 1) * SP + 9);
const H = 3.0;
const podCenters = [];
for (let i = 0; i < nPods; i++) {
  const r = Math.floor(i / cols), c = i % cols;
  const inRow = Math.min(cols, nPods - r * cols);
  podCenters.push(new THREE.Vector2((c - (inRow - 1) / 2) * SP, -7.5 - r * SP));
}

{
  // carpet
  const carpet = canvasTex(256, 256, (g) => {
    g.fillStyle = '#4b6649'; g.fillRect(0, 0, 256, 256);
    const img = g.getImageData(0, 0, 256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.fillRect(0, 0, 256, 2); g.fillRect(0, 0, 2, 256);
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
  carpet.repeat.set(W / 1.2, D / 1.2);
  void carpet;
  const floor = box(W, 0.04, D, M.carpet, 0, -0.02, -D / 2, office);
  floor.name = 'floor';

  box(W, 0.05, D, M.ceiling, 0, H + 0.025, -D / 2, office);
  box(0.1, H, D, M.wall, -W / 2 - 0.05, H / 2, -D / 2, office);
  box(0.1, H, D, M.wall, W / 2 + 0.05, H / 2, -D / 2, office);
  wallWithHole(office, M.wall, -W / 2, W / 2, H, -0.07, 0.06, 0, DOOR_W, DOOR_H);
  const hallX = W / 2 - 3.2;
  wallWithHole(office, M.wall, -W / 2, W / 2, H, -D - 0.05, 0.1, hallX, 1.6, 2.4);
  // baseboards
  box(W, 0.1, 0.02, M.base, 0, 0.05, -D + 0.01, office);
  box(0.02, 0.1, D, M.base, -W / 2 + 0.01, 0.05, -D / 2, office);
  box(0.02, 0.1, D, M.base, W / 2 - 0.01, 0.05, -D / 2, office);
  // steel frame around the elevator on this side
  box(0.09, DOOR_H + 0.09, 0.05, M.steel, -DOOR_W / 2 - 0.045, DOOR_H / 2, -0.12, office);
  box(0.09, DOOR_H + 0.09, 0.05, M.steel, DOOR_W / 2 + 0.045, DOOR_H / 2, -0.12, office);
  box(DOOR_W + 0.18, 0.09, 0.05, M.steel, 0, DOOR_H + 0.045, -0.12, office);
  const b7 = canvasTex(128, 64, (g) => {
    g.fillStyle = '#0b0b0a'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#ffb347'; g.font = 'bold 40px "Archivo Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('B7', 64, 34);
  });
  plane(0.24, 0.12, new THREE.MeshBasicMaterial({ map: b7 }), 0, DOOR_H + 0.25, -0.105, Math.PI, office);

  // ceiling light panels
  const geo = new THREE.BoxGeometry(1.2, 0.02, 0.6);
  for (let x = -W / 2 + 2; x <= W / 2 - 1.5; x += 2.5) {
    for (let z = -2; z >= -D + 1; z -= 2.5) {
      const p = new THREE.Mesh(geo, M.panel);
      p.position.set(x, H - 0.005, z);
      office.add(p);
    }
  }

  // hallway beyond the far wall
  const hz = -D - 0.1, hl = 18;
  box(1.6, 0.04, hl, std(0xd9d8d2, 0.9), hallX, -0.02, hz - hl / 2, office);
  box(1.7, 0.04, hl, M.ceiling, hallX, 2.42, hz - hl / 2, office);
  box(0.06, 2.4, hl, M.wall, hallX - 0.83, 1.2, hz - hl / 2, office);
  box(0.06, 2.4, hl, M.wall, hallX + 0.83, 1.2, hz - hl / 2, office);
  box(1.6, 2.4, 0.06, M.wall, hallX, 1.2, hz - hl, office);
  box(0.9, 2.05, 0.04, std(0x3e5a49, 0.6), hallX, 1.03, hz - hl + 0.05, office);
  for (let z = hz - 1.5; z > hz - hl; z -= 2.2) box(0.9, 0.015, 0.5, M.panel, hallX, 2.4, z, office);

  // lighting
  office.add(new THREE.HemisphereLight(0xffffff, 0x7d8b78, 1.35));
  office.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(3, 14, -D / 2 + 4);
  sun.target.position.set(0, 0, -D / 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -W / 2 - 1; sc.right = W / 2 + 1; sc.top = D / 2 + 1; sc.bottom = -D / 2 - 1; sc.near = 1; sc.far = 30;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  office.add(sun, sun.target);
  const entry = new THREE.PointLight(0xffffff, 6, 0, 2);
  entry.position.set(0, 2.7, -1.5);
  office.add(entry);

  // far wall sign
  const sign = canvasTex(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#2f4a3a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 82px Archivo, sans-serif';
    g.fillText('ONGOING PROJECTS', w / 2, h / 2 - 22);
    g.font = '500 34px Archivo, sans-serif'; g.fillStyle = '#5b6e62';
    g.fillText('Department B7  ·  Every project matters equally', w / 2, h / 2 + 52);
  });
  plane(5, 1.25, new THREE.MeshBasicMaterial({ map: sign, transparent: true, color: 0xdedede }), -1.5, 2.05, -D + 0.01, 0, office);

  // posters
  const posters = [
    ['Keep typing.', '#e8553d'],
    ['Ship it.\nThen ship it again.', '#3fbf7f'],
    ['Your project\nmisses you.', '#5aa9e6'],
    ['Every keystroke\ncounts.', '#f2c14e'],
  ];
  posters.forEach(([text, col], i) => {
    const t = canvasTex(300, 400, (g, w, h) => {
      g.fillStyle = '#f7f4ea'; g.fillRect(0, 0, w, h);
      g.fillStyle = col; g.beginPath(); g.arc(w / 2, 150, 90, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f7f4ea'; g.beginPath(); g.arc(w / 2 + 30, 130, 50, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1c211e'; g.font = '800 30px Archivo, sans-serif'; g.textAlign = 'center';
      text.split('\n').forEach((ln, j) => g.fillText(ln, w / 2, 300 + j * 36));
      g.font = '500 14px Archivo, sans-serif'; g.fillStyle = '#7a7a70'; g.fillText('DEX INDUSTRIES', w / 2, 380);
    });
    const left = i % 2 === 0;
    const x = left ? -W / 2 + 0.02 : W / 2 - 0.02;
    const z = -4 - Math.floor(i / 2) * 6;
    const frame = box(0.04, 1.02, 0.78, M.dark, x, 1.65, z, office);
    void frame;
    plane(0.7, 0.93, new THREE.MeshBasicMaterial({ map: t, color: 0xe8e8e8 }), x + (left ? 0.025 : -0.025), 1.65, z, left ? Math.PI / 2 : -Math.PI / 2, office);
  });

  // decor
  const decor = new THREE.Group();
  office.add(decor);
  // water cooler
  const wx = -W / 2 + 0.5, wz = -1.6;
  box(0.34, 0.95, 0.34, M.cabinet, wx, 0.475, wz, decor);
  const jug = cyl(0.15, 0.15, 0.42, new THREE.MeshPhysicalMaterial({ color: 0x9fd3f2, roughness: 0.05, transmission: 0.6, thickness: 0.2, transparent: true, opacity: 0.75 }), wx, 1.16, wz, decor);
  void jug;
  // filing cabinets
  for (let i = 0; i < 4; i++) {
    const z = -3 - i * 0.62;
    box(0.55, 1.3, 0.6, M.cabinet, W / 2 - 0.3, 0.65, z, decor);
    for (let j = 0; j < 4; j++) box(0.01, 0.02, 0.2, M.dark, W / 2 - 0.58, 0.25 + j * 0.3, z, decor);
  }
  // plants in the corners
  const plant = (x, z, s = 1) => {
    cyl(0.22 * s, 0.17 * s, 0.42 * s, M.pot, x, 0.21 * s, z, decor);
    for (let i = 0; i < 9; i++) {
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 8, 6), M.leaf);
      lf.scale.set(0.5, 1.8, 0.5);
      lf.position.set(x + Math.sin(i * 2.4) * 0.14 * s, (0.6 + (i % 3) * 0.2) * s, z + Math.cos(i * 2.4) * 0.14 * s);
      lf.rotation.set(Math.cos(i * 2.4) * 0.5, 0, -Math.sin(i * 2.4) * 0.5);
      decor.add(lf);
    }
  };
  plant(-W / 2 + 0.6, -D + 0.6, 1.2);
  plant(W / 2 - 0.6, -D + 0.6, 1.2);
  plant(-1.2, -0.5);
  plant(1.2, -0.5);
  castAll(decor);
}

// wall clock with the real time
const clockTex = canvasTex(256, 256, () => {});
function drawClock() {
  const g = clockTex.userData.g, now = new Date();
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#fbfaf6'; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
  g.lineWidth = 8; g.strokeStyle = '#222'; g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.lineWidth = i % 3 ? 3 : 6;
    g.beginPath(); g.moveTo(128 + Math.sin(a) * 98, 128 - Math.cos(a) * 98); g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke();
  }
  const hand = (a, len, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); g.stroke(); };
  const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
  hand((h / 12) * Math.PI * 2, 60, 8, '#222');
  hand((m / 60) * Math.PI * 2, 88, 5, '#222');
  hand((s / 60) * Math.PI * 2, 96, 2, '#c8402c');
  clockTex.needsUpdate = true;
}
drawClock();
plane(0.5, 0.5, new THREE.MeshBasicMaterial({ map: clockTex, transparent: true }), -3.5, 2.35, -0.105, Math.PI, office);

/* ------------------------------------------------------------------ monitor screens */

class Screen {
  constructor(p) {
    this.p = p;
    this.tex = canvasTex(480, 360, () => {});
    this.g = this.tex.userData.g;
    this.g.setTransform(1.5, 0, 0, 1.5, 0, 0);
    // real screenshots of the project: the monitor flips between them and the typing
    this.imgs = ((p && p.shots) || []).map((src) => {
      const im = new Image();
      im.decoding = 'async';
      im.src = src;
      return im;
    });
    this.slide = -1;
    this.slideIdx = Math.floor(rnd() * 6);
    this.timer = 2 + rnd() * 7;
    this.switchT = -9;
    this.prevT = 0;
    this.focus = false;
    this.lines = [];
    this.cur = '';
    this.li = Math.floor(rnd() * 10);
    this.ci = 0;
    this.series = Array.from({ length: 70 }, (_, i) => 100 + Math.sin(i / 6) * 4 + rnd() * 3);
    this.grid = Array.from({ length: 40 }, () => ({ v: Math.floor(rnd() * 10), heat: 0 }));
    this.words = [];
    this.frame = 0;
    this.dirty = true;
    this.last = 0;
    if (!p) this.drawVacant();
  }
  key() {
    const src = this.p.lines;
    const s = src[this.li % src.length];
    if (this.ci < s.length) this.cur += s[this.ci++];
    else {
      this.lines.push(this.cur);
      if (this.lines.length > 12) this.lines.shift();
      this.cur = '';
      this.ci = 0;
      this.li++;
    }
    const mode = this.p.screen;
    if (mode === 'ticker') {
      const last = this.series[this.series.length - 1];
      this.series.push(last + (rnd() - 0.48) * 1.6);
      if (this.series.length > 70) this.series.shift();
    } else if (mode === 'grid') {
      const c = this.grid[Math.floor(rnd() * this.grid.length)];
      c.v = Math.floor(rnd() * 10);
      c.heat = 1;
    } else if (mode === 'video') {
      if (rnd() < 0.25) this.frame = (this.frame + 1) % 6;
    }
    this.dirty = true;
  }
  drawVacant() {
    const g = this.g;
    g.fillStyle = '#0d1110'; g.fillRect(0, 0, 320, 240);
    g.fillStyle = '#2b3531'; g.font = 'bold 22px "Archivo Narrow", sans-serif'; g.textAlign = 'center';
    g.fillText('OPEN SEAT', 160, 118);
    g.font = '14px ui-monospace, monospace'; g.fillText('projects.js', 160, 144);
    this.tex.needsUpdate = true;
  }
  nextSlide(t) {
    const ready = this.imgs.filter((im) => im.complete && im.naturalWidth);
    if (!ready.length) { this.slide = -1; this.timer = 4; return; }
    if (this.slide === -1 || this.focus) {
      this.slideIdx = (this.slideIdx + 1) % ready.length;
      this.slide = this.imgs.indexOf(ready[this.slideIdx]);
      this.timer = this.focus ? 5 : 5 + rnd() * 3;
      this.slideDur = this.timer;
    } else {
      this.slide = -1;
      this.timer = 6 + rnd() * 6;
    }
    this.switchT = t;
    this.dirty = true;
  }
  drawSlide(t) {
    const g = this.g, p = this.p, im = this.imgs[this.slide];
    g.fillStyle = '#040605'; g.fillRect(0, 0, 320, 240);
    const top = 26, H = 240 - top - 16;
    const age = t - this.switchT;
    const tall = im.naturalHeight > im.naturalWidth;
    // wide shots fit the screen; tall phone shots fill its width and scroll down slowly
    const k = tall ? 230 / im.naturalWidth : Math.min(300 / im.naturalWidth, H / im.naturalHeight);
    const w = im.naturalWidth * k, h = im.naturalHeight * k;
    const x = (320 - w) / 2;
    let y = top + (H - h) / 2 + 2;
    if (tall) {
      const span = Math.max(0, h - H);
      const prog = clamp((age - 0.8) / Math.max(1, (this.slideDur || 5) - 1.6), 0, 1);
      y = top + 2 - span * ease(prog);
      this.dirty = true;
    }
    g.save();
    g.beginPath(); g.rect(0, top, 320, 240 - top); g.clip();
    if (age < 0.28) {
      // the picture rolls in like an old tube warming up
      const r = age / 0.28;
      g.globalAlpha = r;
      g.drawImage(im, x + (1 - r) * 14 * Math.sin(t * 90), y, w, h * (0.15 + r * 0.85));
      g.globalAlpha = 1;
      g.fillStyle = `rgba(220,255,235,${(1 - r) * 0.5})`; g.fillRect(0, y + h * r * 0.9, 320, 3);
      this.dirty = true;
    } else {
      g.drawImage(im, x, y, w, h);
    }
    g.restore();
    g.fillStyle = p.color; g.fillRect(0, 0, 320, 26);
    g.fillStyle = '#0b0d0c'; g.font = 'bold 15px "Archivo Narrow", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`${p.code}  ${p.name.toUpperCase()}`, 10, 14);
    g.textAlign = 'right'; g.fillText(`LIVE ${this.slide + 1}/${this.imgs.length}`, 310, 14);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (let yy = 0; yy < 240; yy += 3) g.fillRect(0, yy, 320, 1);
    const vg = g.createRadialGradient(160, 120, 80, 160, 120, 210);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = vg; g.fillRect(0, 0, 320, 240);
    this.tex.needsUpdate = true;
  }
  draw(t) {
    if (!this.p) return;
    const dt = Math.min(t - this.prevT, 0.1);
    this.prevT = t;
    if (this.imgs.length) {
      this.timer -= dt;
      if (this.timer <= 0) this.nextSlide(t);
      if (this.slide >= 0) {
        if (!this.dirty) return;
        if (t - this.last < 0.05) return;
        this.last = t;
        this.dirty = false;
        this.drawSlide(t);
        return;
      }
    }
    const blink = Math.floor(t * 2) % 2;
    if (!this.dirty && blink === this.blink) return;
    if (t - this.last < 0.07) return;
    this.last = t;
    this.blink = blink;
    this.dirty = false;
    const g = this.g, p = this.p, acc = p.color;
    g.fillStyle = '#07120e'; g.fillRect(0, 0, 320, 240);
    // header
    g.fillStyle = acc; g.fillRect(0, 0, 320, 26);
    g.fillStyle = '#0b0d0c'; g.font = 'bold 15px "Archivo Narrow", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`${p.code}  ${p.name.toUpperCase()}`, 10, 14);
    g.textAlign = 'right'; g.fillText(`${(this.li % 97) + 1}%`, 310, 14);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const mono = '13px ui-monospace, Menlo, monospace';
    const typed = () => {
      g.fillStyle = '#d7f5e3'; g.font = mono;
      const s = '> ' + this.cur;
      g.fillText(s, 10, 226);
      if (blink) g.fillRect(10 + g.measureText(s).width + 1, 215, 8, 13);
    };
    if (p.screen === 'code') {
      g.font = mono;
      const shown = this.lines.slice(-10);
      shown.forEach((ln, i) => {
        g.fillStyle = '#3d6a55'; g.fillText(String(this.li - shown.length + i + 1).padStart(3, ' '), 6, 48 + i * 17);
        g.fillStyle = i === shown.length - 1 ? '#bdf0d2' : '#7fb79a'; g.fillText(ln, 36, 48 + i * 17);
      });
      typed();
    } else if (p.screen === 'grid') {
      g.font = 'bold 18px ui-monospace, Menlo, monospace'; g.textAlign = 'center';
      this.grid.forEach((c, i) => {
        const x = 26 + (i % 8) * 38, y = 54 + Math.floor(i / 8) * 31;
        c.heat *= 0.9;
        g.fillStyle = c.heat > 0.05 ? acc : '#6fa98b';
        g.globalAlpha = 0.55 + c.heat * 0.45;
        g.fillText(String(c.v), x + Math.sin(t * 1.3 + i) * 1.5, y + Math.cos(t * 1.1 + i * 2) * 1.5);
      });
      g.globalAlpha = 1; g.textAlign = 'left';
      if (this.grid.some((c) => c.heat > 0.05)) this.dirty = true;
      typed();
    } else if (p.screen === 'ticker') {
      const s = this.series, lo = Math.min(...s), hi = Math.max(...s);
      g.strokeStyle = 'rgba(111,169,139,0.18)'; g.lineWidth = 1;
      for (let y = 50; y < 190; y += 28) { g.beginPath(); g.moveTo(10, y); g.lineTo(310, y); g.stroke(); }
      const up = s[s.length - 1] >= s[0];
      g.strokeStyle = up ? '#3fdc8a' : '#ff5a5a'; g.lineWidth = 2.2; g.beginPath();
      s.forEach((v, i) => {
        const x = 10 + (i / (s.length - 1)) * 250, y = 186 - ((v - lo) / (hi - lo || 1)) * 140;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      });
      g.stroke();
      g.fillStyle = up ? '#3fdc8a' : '#ff5a5a'; g.font = 'bold 15px ui-monospace, Menlo, monospace';
      g.fillText(s[s.length - 1].toFixed(2), 262, 60);
      g.font = '11px ui-monospace, Menlo, monospace'; g.fillStyle = '#7fb79a';
      g.fillText(up ? 'LONG' : 'FLAT', 262, 80);
      typed();
    } else {
      // video: a 9:16 frame and a timeline
      const fx = 14, fy = 36, fw = 92, fh = 164;
      const grad = g.createLinearGradient(fx, fy, fx, fy + fh);
      grad.addColorStop(0, ['#2b3a67', '#5c2b4f', '#1f5c4a', '#5c4a1f', '#3a2b5c', '#1f3f5c'][this.frame]);
      grad.addColorStop(1, '#0b0d0c');
      g.fillStyle = grad; g.fillRect(fx, fy, fw, fh);
      g.fillStyle = '#fff'; g.font = 'bold 14px Archivo, sans-serif'; g.textAlign = 'center';
      const word = this.cur.split(/[^A-Za-z]+/).filter(Boolean).pop() || 'hook';
      g.fillText(word.slice(0, 9).toUpperCase(), fx + fw / 2, fy + fh * 0.72);
      g.textAlign = 'left';
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i === this.frame ? acc : '#2a4a3c';
        g.fillRect(124 + i * 30, 60, 26, 46);
      }
      g.fillStyle = '#2a4a3c'; g.fillRect(124, 126, 178, 6);
      g.fillStyle = acc; g.fillRect(124, 126, ((this.ci + 1) / 30 % 1) * 178, 6);
      g.fillStyle = '#7fb79a'; g.font = '12px ui-monospace, Menlo, monospace';
      g.fillText('1080x1920  30fps', 124, 156);
      g.fillText(`take ${(this.li % 9) + 1} / captions on`, 124, 176);
      typed();
    }
    // scanlines and the curve of the tube
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < 240; y += 3) g.fillRect(0, y, 320, 1);
    const vg = g.createRadialGradient(160, 120, 80, 160, 120, 210);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = vg; g.fillRect(0, 0, 320, 240);
    this.tex.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ workers */

const SKIN = ['#f1c7a5', '#e0ac85', '#c68a62', '#9a6544', '#6f4a33', '#f5d4bb'];
const HAIR = ['#1b1512', '#3b2618', '#6b4428', '#a8743f', '#c9b08a', '#2a2a2e', '#8c8c8c'];
const SHIRT = ['#f4f2ec', '#dde6ee', '#ebe3d2', '#d9dfe3', '#f0ece6'];

function makeWorker(tie) {
  const g = new THREE.Group();
  g.position.set(0, 0, 0.74);
  const skin = std(pick(SKIN), 0.7);
  const hair = std(pick(HAIR), 0.8);
  const shirt = cloth(pick(SHIRT));
  const tieM = std(tie, 0.6);
  const style = Math.floor(rnd() * 5);
  const glasses = rnd() < 0.35;

  // chair
  const chair = new THREE.Group();
  g.add(chair);
  rbox(0.46, 0.08, 0.44, 0.035, M.chair, 0, 0.45, 0.02, chair);
  const back = rbox(0.44, 0.52, 0.07, 0.035, M.chair, 0, 0.8, 0.27, chair);
  back.rotation.x = 0.12;
  cyl(0.025, 0.025, 0.32, M.steelDark, 0, 0.26, 0.02, chair);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.28, 0.025, 0.04, M.dark, Math.cos(a) * 0.13, 0.06, 0.02 + Math.sin(a) * 0.13, chair);
    leg.rotation.y = -a;
    ball(0.025, M.dark, Math.cos(a) * 0.26, 0.025, 0.02 + Math.sin(a) * 0.26, chair);
  }

  const body = new THREE.Group();
  g.add(body);
  // legs
  for (const s of [-1, 1]) {
    const th = capsule(0.062, 0.3, M.pants, s * 0.09, 0.53, -0.16, body);
    th.rotation.x = Math.PI / 2;
    capsule(0.055, 0.3, M.pants, s * 0.09, 0.3, -0.33, body);
    box(0.09, 0.07, 0.2, M.shoe, s * 0.09, 0.035, -0.38, body);
  }
  // torso
  const torso = capsule(0.16, 0.3, shirt, 0, 0.86, 0, body);
  torso.scale.set(1, 1, 0.72);
  torso.rotation.x = -0.12;
  const tieMesh = box(0.045, 0.26, 0.012, tieM, 0, 0.91, -0.125, body);
  tieMesh.rotation.x = -0.12;
  box(0.06, 0.04, 0.014, tieM, 0, 1.05, -0.112, body);
  cyl(0.045, 0.05, 0.1, skin, 0, 1.15, -0.02, body);

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.27, -0.03);
  body.add(head);
  const skull = ball(0.115, skin, 0, 0, 0, head);
  skull.scale.set(1, 1.08, 1);
  ball(0.022, skin, -0.115, -0.01, 0.01, head);
  ball(0.022, skin, 0.115, -0.01, 0.01, head);
  for (const s of [-1, 1]) ball(0.014, M.dark, s * 0.042, 0.01, -0.106, head);
  box(0.05, 0.008, 0.01, std(0x8a4a3a, 0.8), 0, -0.05, -0.108, head);
  const nose = ball(0.022, skin, 0, -0.012, -0.118, head);
  nose.scale.set(0.8, 1.1, 0.9);
  for (const sx of [-1, 1]) {
    const brow = box(0.038, 0.009, 0.01, hair, sx * 0.043, 0.042, -0.106, head);
    brow.rotation.z = sx * -0.12;
  }
  if (style !== 2) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair);
    cap.position.set(0, 0.015, 0.012);
    cap.scale.set(1, style === 4 ? 1.4 : 1.05, 1.02);
    head.add(cap);
    if (style === 1) { const b = box(0.23, 0.16, 0.06, hair, 0, -0.04, 0.085, head); b.scale.z = 1; }
    if (style === 3) ball(0.055, hair, 0, 0.1, 0.1, head);
  }
  if (glasses) {
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 16), M.dark);
      r.position.set(s * 0.042, 0.01, -0.112);
      head.add(r);
    }
    box(0.03, 0.006, 0.006, M.dark, 0, 0.012, -0.114, head);
  }

  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.19, 1.06, -0.02);
    sh.rotation.set(0.6, 0, -s * 0.16);
    body.add(sh);
    capsule(0.048, 0.19, shirt, 0, -0.13, 0, sh);
    const el = new THREE.Group();
    el.position.y = -0.28;
    el.rotation.x = 0.88;
    sh.add(el);
    capsule(0.042, 0.2, shirt, 0, -0.14, 0, el);
    const hand = ball(0.042, skin, 0, -0.3, 0, el);
    hand.scale.set(1, 0.8, 1.2);
    arms.push({ sh, el, s });
  }
  castAll(g);
  return { g, body, head, torso, arms };
}

/* ------------------------------------------------------------------ desks */

const desks = [];
const hitboxes = [];
const SLOTS = [[-0.76, 0.43, 0], [0.76, 0.43, 0], [-0.76, -0.43, Math.PI], [0.76, -0.43, Math.PI]];
const slotProjects = Array.from({ length: nDesks }, () => null);
PROJECTS.forEach((p, i) => { slotProjects[(i % nPods) * 4 + Math.floor(i / nPods)] = p; });

function makePlaque(p) {
  const t = canvasTex(320, 110, (g, w, h) => {
    g.fillStyle = p ? p.color : '#bcbfb6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b0d0c'; g.textBaseline = 'middle';
    g.font = 'bold 26px "Archivo Narrow", sans-serif'; g.fillText(p ? p.code : 'OPEN', 18, 32);
    let name = p ? p.name : 'Open seat';
    let size = 34;
    do { g.font = `800 ${size}px Archivo, sans-serif`; size -= 2; } while (g.measureText(name).width > w - 32 && size > 14);
    g.fillText(name, 18, 76);
  });
  const face = new THREE.MeshBasicMaterial({ map: t, color: 0xdddddd });
  const mats = [M.dark, M.dark, M.dark, M.dark, face, face];
  return new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.145, 0.02), mats);
}

podCenters.forEach((c, podIndex) => {
  const pod = new THREE.Group();
  pod.position.set(c.x, 0, c.y);
  office.add(pod);
  // partitions
  box(3.1, 1.15, 0.05, M.fabric, 0, 0.575, 0, pod);
  box(0.05, 1.15, 1.7, M.fabric, 0, 0.575, 0, pod);
  box(3.12, 0.03, 0.07, M.trim, 0, 1.165, 0, pod);
  box(0.07, 0.03, 1.72, M.trim, 0, 1.165, 0, pod);
  for (const x of [-1.55, 1.55]) box(0.07, 1.18, 0.07, M.trim, x, 0.59, 0, pod);

  SLOTS.forEach(([x, z, ry], si) => {
    const p = slotProjects[podIndex * 4 + si];
    const d = new THREE.Group();
    d.position.set(x, 0, z);
    d.rotation.y = ry;
    pod.add(d);
    box(1.4, 0.035, 0.75, M.deskTop, 0, 0.7225, 0, d);
    box(1.402, 0.012, 0.752, M.edge, 0, 0.699, 0, d);
    for (const s of [-1, 1]) box(0.03, 0.7, 0.68, M.deskLeg, s * 0.67, 0.35, 0, d);
    box(1.3, 0.3, 0.02, M.deskLeg, 0, 0.5, -0.33, d);
    // monitor
    box(0.2, 0.03, 0.18, M.beige, 0, 0.755, -0.17, d);
    cyl(0.03, 0.04, 0.06, M.beige, 0, 0.79, -0.17, d);
    rbox(0.46, 0.37, 0.36, 0.035, M.beige, 0, 0.99, -0.16, d);
    rbox(0.32, 0.27, 0.12, 0.03, M.beige, 0, 0.99, -0.36, d);
    plane(0.28, 0.24, M.vents, 0, 0.99, -0.4205, Math.PI, d);
    // dark recess around the tube
    box(0.395, 0.3, 0.01, M.dark, 0, 0.995, 0.017, d);
    const screen = new Screen(p);
    const scrMat = new THREE.MeshBasicMaterial({ map: screen.tex, color: p ? new THREE.Color(1.45, 1.45, 1.45) : 0xffffff });
    plane(0.37, 0.278, scrMat, 0, 0.995, 0.023, 0, d);
    plane(0.37, 0.278, M.glass, 0, 0.995, 0.026, 0, d);
    // keyboard, mouse, things
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.15), [M.keys, M.keys, M.keyTop, M.keys, M.keys, M.keys]);
    kb.position.set(0, 0.752, 0.2);
    kb.rotation.x = -0.05;
    d.add(kb);
    box(0.06, 0.025, 0.1, M.keys, 0.33, 0.752, 0.2, d);
    if (rnd() < 0.7) {
      cyl(0.04, 0.035, 0.1, std(pick(['#f4f2ec', '#2e4a3c', '#b84a35', '#3a5a8c']), 0.5), -0.5, 0.79, 0.05, d);
    }
    box(0.23, 0.02 + rnd() * 0.04, 0.3, M.paper, 0.46, 0.76, -0.12, d);
    const plaque = makePlaque(p);
    plaque.position.set(-0.48, 1.255, -0.41);
    d.add(plaque);

    const rec = { p, d, screen, pod, podIndex, slot: si, worker: null, ring: null };
    // hover ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 0.97, 64), new THREE.MeshBasicMaterial({ color: p ? p.color : 0xbcbfb6, transparent: true, opacity: 0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.012, 0.45);
    d.add(ring);
    rec.ring = ring;
    rec.glow = 0;

    if (p) {
      const w = makeWorker(p.color);
      d.add(w.g);
      rec.worker = w;
      rec.next = rnd() * 0.5;
      rec.burst = 10 + Math.floor(rnd() * 20);
      rec.press = [0, 0];
      rec.speed = 0.85 + rnd() * 0.5;
      rec.phase = rnd() * 10;
      rec.thinking = 0;
    } else {
      // an empty chair, pushed out
      const chair = new THREE.Group();
      chair.position.set(0.15, 0, 0.95);
      chair.rotation.y = 0.5;
      d.add(chair);
      box(0.46, 0.07, 0.44, M.chair, 0, 0.45, 0, chair);
      box(0.44, 0.52, 0.06, M.chair, 0, 0.8, 0.25, chair);
      cyl(0.025, 0.025, 0.32, M.steelDark, 0, 0.26, 0, chair);
      cyl(0.26, 0.26, 0.03, M.dark, 0, 0.05, 0, chair);
    }
    castAll(d);
    ring.castShadow = false;
    const hit = box(1.5, 1.6, 1.8, M.hit, 0, 0.8, 0.4, d);
    hit.castShadow = hit.receiveShadow = false;
    hit.userData.rec = rec;
    hit.layers.set(1);
    hitboxes.push(hit);
    desks.push(rec);
  });
});
// order desks so the directory and Next follow the project list
const projectDesks = PROJECTS.map((p) => desks.find((r) => r.p === p));
const vacantDesks = desks.filter((r) => !r.p);

/* ------------------------------------------------------------------ audio, all made in the browser */

const A = { ctx: null, on: true };
function audioInit() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || A.ctx) return;
  const ctx = new AC();
  A.ctx = ctx;
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  A.master = ctx.createGain();
  A.master.gain.value = 0.9;
  A.master.connect(comp);

  const mkNoise = (sec, brown) => {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  };
  A.white = mkNoise(2, false);
  A.brown = mkNoise(4, true);
  const loop = (buf, dest, gain, filterHz) => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterHz;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(dest); s.start();
    return g;
  };

  // the office: muffled behind the doors until they open
  A.muffle = ctx.createBiquadFilter();
  A.muffle.type = 'lowpass';
  A.muffle.frequency.value = 300;
  A.office = ctx.createGain();
  A.office.gain.value = 0;
  A.office.connect(A.muffle).connect(A.master);
  loop(A.brown, A.office, 0.25, 260);
  const hum = ctx.createOscillator(); hum.frequency.value = 120;
  const hg = ctx.createGain(); hg.gain.value = 0.012;
  hum.connect(hg).connect(A.office); hum.start();
  const hum2 = ctx.createOscillator(); hum2.frequency.value = 240;
  const hg2 = ctx.createGain(); hg2.gain.value = 0.004;
  hum2.connect(hg2).connect(A.office); hum2.start();

  // the lobby
  A.lobby = loop(A.brown, A.master, 0.16, 400);

  // the lift motor
  A.lift = ctx.createGain();
  A.lift.gain.value = 0;
  A.lift.connect(A.master);
  const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 48;
  const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 150;
  saw.connect(lf).connect(A.lift); saw.start();
  A.liftSaw = saw;
  loop(A.brown, A.lift, 0.9, 520);
}
function ramp(param, v, sec) {
  if (!A.ctx) return;
  const t = A.ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(param.value, t);
  param.linearRampToValueAtTime(v, t + sec);
}
function tone(freq, dur, vol, type = 'sine', when = 0) {
  if (!A.ctx) return;
  const t = A.ctx.currentTime + when;
  const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = A.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(A.master);
  o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  ding() { tone(1318.5, 2.2, 0.16); tone(2637, 1.2, 0.03); tone(1046.5, 2.6, 0.14, 'sine', 0.38); tone(2093, 1.4, 0.025, 'sine', 0.38); },
  beep() { tone(1760, 0.12, 0.06, 'square'); },
  thunk() {
    if (!A.ctx) return;
    tone(70, 0.5, 0.35, 'sine');
    noiseHit(0.25, 300, 0.4);
  },
  doors(sec) {
    if (!A.ctx) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = A.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.25);
    g.gain.linearRampToValueAtTime(0.05, t + sec - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + sec);
    s.connect(f).connect(g).connect(A.master);
    s.start(t); s.stop(t + sec + 0.1);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 92;
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.05, t + 0.2); og.gain.linearRampToValueAtTime(0.0001, t + sec);
    o.connect(og).connect(A.master); o.start(t); o.stop(t + sec + 0.1);
    setTimeout(() => noiseHit(0.15, 900, 0.18), sec * 1000);
  },
};
function noiseHit(dur, hz, vol, dest) {
  const ctx = A.ctx, t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = A.white;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest || A.master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function keyClick(vol, pan) {
  const ctx = A.ctx, t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = A.white;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 2600; f.Q.value = 1.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  s.connect(f).connect(g);
  if (p) { p.pan.value = pan; g.connect(p).connect(A.office); } else g.connect(A.office);
  s.start(t, Math.random() * 1.5); s.stop(t + 0.06);
  // the low thock of the key bottoming out
  const o = ctx.createOscillator(); o.frequency.value = 150 + Math.random() * 60;
  const og = ctx.createGain(); og.gain.setValueAtTime(vol * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(og).connect(A.office); o.start(t); o.stop(t + 0.04);
}
function setSound(on) {
  A.on = on;
  $('soundBtn').textContent = on ? 'Sound on' : 'Sound off';
  $('soundBtn').setAttribute('aria-pressed', String(on));
  if (A.ctx) ramp(A.master.gain, on ? 0.9 : 0, 0.3);
}

/* ------------------------------------------------------------------ the player */

const player = { pos: new THREE.Vector3(0, 1.6, 1.55), yaw: 0, pitch: -0.03 };
let mode = 'gate'; // gate, intro, free, tween, desk
let tween = null;
let walkPhase = 0;
let shake = 0;
const keys = new Set();

function lookAngles(from, to) {
  const d = to.clone().sub(from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
}
function flyTo(pos, look, dur, done) {
  const a = lookAngles(pos, look);
  tween = { t: 0, dur: reduced ? Math.min(dur, 0.4) : dur, from: player.pos.clone(), to: pos.clone(), y0: player.yaw, dy: wrapAngle(a.yaw - player.yaw), p0: player.pitch, p1: a.pitch, done };
}
const ROOM = { x0: -W / 2 + 0.45, x1: W / 2 - 0.45, z0: -D + 0.45, z1: -0.5 };
function collide(v) {
  v.x = clamp(v.x, ROOM.x0, ROOM.x1);
  v.z = clamp(v.z, ROOM.z0, ROOM.z1);
  for (const c of podCenters) {
    const dx = v.x - c.x, dz = v.z - c.y;
    const hx = 1.9, hz = 1.75;
    if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
      const px = hx - Math.abs(dx), pz = hz - Math.abs(dz);
      if (px < pz) v.x = c.x + Math.sign(dx || 1) * hx; else v.z = c.y + Math.sign(dz || 1) * hz;
    }
  }
  return v;
}
function deskView(rec) {
  rec.d.updateWorldMatrix(true, false);
  // keep the monitor clear of the file: left of it on wide screens, above it on phones
  const wide = innerWidth > 600;
  const pos = rec.d.localToWorld(wide ? new THREE.Vector3(0.62, 1.48, 1.5) : new THREE.Vector3(0.75, 1.75, 1.45));
  const look = rec.d.localToWorld(wide ? new THREE.Vector3(0.38, 0.98, -0.1) : new THREE.Vector3(0, 0.45, -0.15));
  return { pos, look };
}
function standView(rec) {
  rec.d.updateWorldMatrix(true, false);
  const pos = collide(rec.d.localToWorld(new THREE.Vector3(0, 1.6, 2.4)));
  pos.y = 1.6;
  const look = rec.d.localToWorld(new THREE.Vector3(0, 0.9, 0));
  return { pos, look };
}

/* ------------------------------------------------------------------ interface */

let current = null;
function fillFile(rec) {
  const p = rec.p || {
    code: 'OPEN', name: 'Open seat', status: 'Vacant', color: '#bcbfb6',
    tagline: 'The next project sits here.',
    description: 'Add an entry to office/projects.js and a new worker takes this desk. A fresh empty desk appears whenever the last one fills up.',
    highlights: [], stack: [], links: [],
  };
  const f = $('file');
  f.style.setProperty('--acc', p.color);
  $('fileCode').textContent = p.code;
  $('fileStatus').textContent = p.status;
  $('fileName').textContent = p.name;
  $('fileTag').textContent = p.tagline;
  $('fileDesc').textContent = p.description;
  const ul = $('fileList');
  ul.replaceChildren(...(p.highlights || []).map((h) => Object.assign(document.createElement('li'), { textContent: h })));
  ul.hidden = !ul.children.length;
  $('fileStack').replaceChildren(...(p.stack || []).map((s) => Object.assign(document.createElement('span'), { textContent: s })));
  $('fileLinks').replaceChildren(...(p.links || []).filter((l) => /^https?:\/\//.test(l.url)).map((l) => {
    const a = document.createElement('a');
    a.href = l.url; a.textContent = l.label; a.target = '_blank'; a.rel = 'noopener';
    return a;
  }));
  $('fileDraft').hidden = !p.draft;
  const shots = $('fileShots');
  shots.replaceChildren(...(p.shots || []).map((src) => {
    const im = document.createElement('img');
    im.src = src; im.alt = `${p.name} screenshot`; im.loading = 'lazy';
    return im;
  }));
  shots.hidden = !shots.children.length;
  shots.scrollLeft = 0;
}
function openFile(rec) {
  current = rec;
  fillFile(rec);
  const f = $('file');
  f.hidden = false;
  requestAnimationFrame(() => f.classList.add('open'));
  if (rec.p) history.replaceState(null, '', '#' + rec.p.id);
}
function closeFile(stepBack = true) {
  const f = $('file');
  f.classList.remove('open');
  setTimeout(() => { if (!f.classList.contains('open')) f.hidden = true; }, 600);
  history.replaceState(null, '', location.pathname + location.search);
  if (stepBack && current && mode === 'desk') {
    const v = standView(current);
    mode = 'tween';
    flyTo(v.pos, v.look, 1.1, () => { mode = 'free'; });
  }
  current = null;
}
function goToDesk(rec) {
  closeDir();
  if (current && current !== rec) closeFile(false);
  const v = deskView(rec);
  mode = 'tween';
  const dist = player.pos.distanceTo(v.pos);
  flyTo(v.pos, v.look, clamp(dist / 3.2, 1.1, 3.2), () => { mode = 'desk'; openFile(rec); });
}
function step(dir) {
  const list = projectDesks.concat(vacantDesks.slice(0, 1));
  const i = list.indexOf(current);
  goToDesk(list[(i + dir + list.length) % list.length]);
}

function buildDirectory() {
  const items = projectDesks.map((rec) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const dot = document.createElement('i');
    dot.style.background = rec.p.color;
    const mid = document.createElement('span');
    const name = document.createElement('b'); name.textContent = rec.p.name;
    const tag = document.createElement('small'); tag.textContent = rec.p.tagline;
    mid.append(name, tag);
    const st = document.createElement('em'); st.textContent = rec.p.status;
    b.append(dot, mid, st);
    b.addEventListener('click', () => goToDesk(rec));
    li.append(b);
    return li;
  });
  if (vacantDesks.length) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const dot = document.createElement('i'); dot.style.background = '#55594f';
    const mid = document.createElement('span');
    const name = document.createElement('b'); name.textContent = 'Open seats';
    const tag = document.createElement('small'); tag.textContent = `${vacantDesks.length} empty desk${vacantDesks.length > 1 ? 's' : ''} for the next project`;
    mid.append(name, tag);
    b.append(dot, mid, document.createElement('em'));
    b.addEventListener('click', () => goToDesk(vacantDesks[0]));
    li.append(b);
    items.push(li);
  }
  $('dirList').replaceChildren(...items);
}
function openDir() { $('dir').hidden = false; $('dirBtn').setAttribute('aria-expanded', 'true'); }
function closeDir() { $('dir').hidden = true; $('dirBtn').setAttribute('aria-expanded', 'false'); }

let capTimer = 0;
function caption(text, ms = 3200) {
  const c = $('caption');
  clearTimeout(capTimer);
  if (!text) { c.classList.remove('on'); return; }
  c.textContent = text;
  c.classList.add('on');
  capTimer = setTimeout(() => c.classList.remove('on'), ms);
}

function tickClock() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/* ------------------------------------------------------------------ the ride down */

let introToken = 0;
// where you stand after stepping out: phones in portrait aim at the first pod so a desk is in view
const startSpot = innerWidth < innerHeight
  ? { pos: new THREE.Vector3(-0.6, 1.6, -3.0), look: new THREE.Vector3(podCenters[0].x, 0.9, podCenters[0].y + 1.2) }
  : { pos: new THREE.Vector3(0, 1.6, -3.4), look: new THREE.Vector3(0, 1.0, podCenters[0].y) };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (ok) => new Promise((r) => { const f = () => (ok() ? r() : setTimeout(f, 50)); f(); });

function arriveOffice() {
  scene.fog = new THREE.Fog(0xdfe3dc, 16, 46);
  lobby.visible = false;
  office.visible = true;
  floorShown = 'B7'; floorArrow = '';
  drawIndicator();
  lit = 7; drawButtons();
}
function enterFree() {
  mode = 'free';
  caption('');
  $('hud').hidden = false;
  const hint = $('hint');
  if (matchMedia('(pointer: coarse)').matches) hint.textContent = 'Drag to look around · Tap the floor to walk · Tap a desk to read its file';
  hint.hidden = false;
  hint.classList.remove('fade');
  setTimeout(() => hint.classList.add('fade'), 9000);
  canvas.focus({ preventScroll: true });
}

async function ride() {
  const my = ++introToken;
  const alive = () => my === introToken;
  mode = 'intro';
  caption('Main lobby', 2200);
  await wait(1700); if (!alive()) return;
  lit = 7; drawButtons(); sfx.beep();
  caption('Going down to B7', 2600);
  await wait(800); if (!alive()) return;
  doorTarget = 0; sfx.doors(2.2);
  await until(() => doorOpen <= 0); if (!alive()) return;
  await wait(150); if (!alive()) return;
  sfx.thunk();
  if (A.ctx) { ramp(A.lobby.gain, 0, 0.6); ramp(A.lift.gain, 0.22, 1.4); }
  arriveOffice();
  floorShown = 'L'; floorArrow = 'down'; drawIndicator();
  renderer.compile(scene, camera);
  shake = 1;
  for (let i = 1; i < FLOORS.length; i++) {
    await wait(i === 1 ? 900 : 780); if (!alive()) return;
    floorShown = FLOORS[i]; drawIndicator();
    tone(880, 0.05, 0.015);
    if (i === 3) caption('Your work is important. It is never finished.', 3600);
    if (i === 4) flicker = 0.6;
  }
  if (A.ctx) { ramp(A.lift.gain, 0, 1.2); A.liftSaw.frequency.linearRampToValueAtTime(30, A.ctx.currentTime + 1.2); }
  shake = 0.35;
  await wait(1100); if (!alive()) return;
  shake = 0;
  floorArrow = ''; drawIndicator();
  sfx.ding();
  await wait(1000); if (!alive()) return;
  doorTarget = 1; sfx.doors(2.4);
  if (A.ctx) { ramp(A.office.gain, 1, 2.4); A.muffle.frequency.setTargetAtTime(16000, A.ctx.currentTime + 0.3, 0.8); }
  caption('Sublevel B7 · Department of Ongoing Projects', 3400);
  await until(() => doorOpen >= 0.85); if (!alive()) return;
  mode = 'tween';
  flyTo(startSpot.pos, startSpot.look, 3.4, () => enterFree());
}

function skipRide(target) {
  introToken++;
  arriveOffice();
  doorOpen = doorTarget = 1;
  placeDoors();
  shake = 0;
  if (A.ctx) {
    ramp(A.lobby.gain, 0, 0.3); ramp(A.lift.gain, 0, 0.3); ramp(A.office.gain, 1, 1);
    A.muffle.frequency.setTargetAtTime(16000, A.ctx.currentTime, 0.2);
  }
  player.pos.copy(startSpot.pos);
  const a = lookAngles(player.pos, startSpot.look);
  player.yaw = a.yaw; player.pitch = a.pitch;
  enterFree();
  if (target) goToDesk(target);
}

/* ------------------------------------------------------------------ input */

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let hovered = null, pointer = null, hoverDirty = false, lastPointer = { x: 0, y: 0 };
const floorMesh = office.getObjectByName('floor');

function castAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  ray.layers.enable(1);
  const hit = ray.intersectObjects(hitboxes, false)[0];
  if (hit) return { rec: hit.object.userData.rec };
  const f = ray.intersectObject(floorMesh, false)[0];
  if (f) return { floor: f.point };
  return null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'gate' || mode === 'intro') return;
  canvas.setPointerCapture(e.pointerId);
  pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: player.yaw, pitch: player.pitch, drag: false };
});
canvas.addEventListener('pointermove', (e) => {
  lastPointer = { x: e.clientX, y: e.clientY };
  hoverDirty = e.pointerType === 'mouse';
  if (!pointer || pointer.id !== e.pointerId) return;
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
  if (!pointer.drag && Math.hypot(dx, dy) > 6) pointer.drag = true;
  if (pointer.drag && (mode === 'free' || mode === 'desk')) {
    const k = (camera.fov / 62) * 0.0042;
    player.yaw = pointer.yaw + dx * k;
    player.pitch = clamp(pointer.pitch + dy * k, -1.2, 1.2);
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (!pointer || pointer.id !== e.pointerId) return;
  const wasDrag = pointer.drag;
  pointer = null;
  if (wasDrag || (mode !== 'free' && mode !== 'desk')) return;
  const hit = castAt(e.clientX, e.clientY);
  if (!hit) return;
  if (hit.rec) {
    if (hit.rec === current && mode === 'desk') return;
    goToDesk(hit.rec);
  } else if (hit.floor) {
    if (current) closeFile(false);
    const to = collide(new THREE.Vector3(hit.floor.x, 1.6, hit.floor.z));
    to.y = 1.6;
    const dir = to.clone().sub(player.pos).setY(0);
    const dist = dir.length();
    if (dist < 0.2) return;
    dir.normalize();
    const look = to.clone().addScaledVector(dir, 6);
    look.y = 1.6 + Math.tan(player.pitch) * 6;
    mode = 'tween';
    flyTo(to, look, clamp(dist / 2.6, 0.5, 4), () => { mode = 'free'; });
    tween.walk = true;
  }
});
canvas.addEventListener('pointercancel', () => { pointer = null; });
canvas.addEventListener('pointerleave', () => { hoverDirty = false; setHover(null); });

addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (!$('dir').hidden) closeDir();
    else if (current) closeFile();
    return;
  }
  if (mode === 'desk' && (k === 'arrowright' || k === 'arrowleft')) { step(k === 'arrowright' ? 1 : -1); return; }
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    if (mode === 'gate' || mode === 'intro') return;
    if (e.target.tagName === 'BUTTON' && k.startsWith('arrow')) return;
    keys.add(k);
    if (mode === 'desk') { closeFile(false); mode = 'free'; }
    if (mode === 'tween' && tween && tween.walk) { tween = null; mode = 'free'; }
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

function setHover(rec) {
  if (hovered === rec) return;
  hovered = rec;
  canvas.classList.toggle('hot', !!rec);
  const tip = $('tip');
  if (!rec) { tip.hidden = true; return; }
  const b = document.createElement('b');
  b.textContent = rec.p ? rec.p.name : 'Open seat';
  const s = document.createElement('span');
  s.textContent = rec.p ? `${rec.p.code} · ${rec.p.status}` : 'Waiting for the next project';
  tip.replaceChildren(b, s);
  tip.hidden = false;
}

$('dirBtn').addEventListener('click', () => ($('dir').hidden ? openDir() : closeDir()));
$('soundBtn').addEventListener('click', () => setSound(!A.on));
$('outBtn').addEventListener('click', () => {
  // forget this device and lock the floor again
  try { localStorage.removeItem('b7.key'); } catch (e) { /* ignore */ }
  location.hash = '';
  location.reload();
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.close === 'dir') closeDir(); else closeFile();
}));
$('prevDesk').addEventListener('click', () => step(-1));
$('nextDesk').addEventListener('click', () => step(1));

function deskFromHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  return id ? projectDesks.find((r) => r.p.id === id) : null;
}
addEventListener('hashchange', () => {
  const rec = deskFromHash();
  if (rec && rec !== current && (mode === 'free' || mode === 'desk')) goToDesk(rec);
});

function begin(skip) {
  audioInit();
  if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  $('gate').classList.add('gone');
  setTimeout(() => ($('gate').hidden = true), 1300);
  const target = deskFromHash();
  if (skip || target) skipRide(target);
  else ride();
}
$('enter').addEventListener('click', () => begin(false));
$('skip').addEventListener('click', () => begin(true));

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < 700 ? 74 : 62;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
});

/* ------------------------------------------------------------------ loop */

let flicker = 0;
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
const camInv = new THREE.Quaternion();
let clockAcc = 0;

function animateWorker(rec, t, dt) {
  const w = rec.worker;
  rec.next -= dt;
  if (rec.next <= 0) {
    if (rec.burst <= 0) {
      rec.burst = 12 + Math.floor(rnd() * 40);
      rec.next = 0.25 + rnd() * 0.8;
      rec.thinking = 1;
    } else {
      rec.burst--;
      rec.thinking = 0;
      rec.next = (0.055 + rnd() * 0.1) / rec.speed;
      const hand = rnd() < 0.5 ? 0 : 1;
      rec.press[hand] = 1;
      rec.screen.key();
      if (A.ctx && A.on && office.visible) {
        w.head.getWorldPosition(tmp);
        tmp.sub(camera.position);
        const d2 = tmp.lengthSq();
        const vol = 0.55 / (1 + d2 * 0.3);
        if (vol > 0.008) {
          tmp.applyQuaternion(camInv);
          keyClick(vol, clamp(tmp.x / Math.sqrt(d2 + 0.01), -1, 1) * 0.8);
        }
      }
    }
  }
  const ph = rec.phase;
  w.arms.forEach((a, i) => {
    rec.press[i] = Math.max(0, rec.press[i] - dt * 14);
    const hover = Math.sin(t * 9 * rec.speed + ph + i * 1.7) * 0.025 * (1 - rec.thinking);
    a.el.rotation.x = 0.88 - rec.press[i] * 0.13 + hover;
    a.sh.rotation.x = 0.6 + rec.press[i] * 0.03;
    a.sh.rotation.y = Math.sin(t * 2.3 * rec.speed + ph + i) * 0.06 * (1 - rec.thinking);
  });
  const think = rec.thinking;
  w.head.rotation.x = lerp(w.head.rotation.x, -0.08 + Math.sin(t * 1.7 + ph) * 0.03 - think * 0.06, dt * 4);
  w.head.rotation.y = lerp(w.head.rotation.y, think * Math.sin(ph * 3) * 0.35 + Math.sin(t * 0.6 + ph) * 0.04, dt * 3);
  w.body.rotation.y = Math.sin(t * 0.4 + ph) * 0.03;
  w.body.position.y = Math.sin(t * 2 + ph) * 0.003;
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // doors
  if (doorOpen !== doorTarget) {
    const sp = dt / (doorTarget ? 2.2 : 2.0);
    doorOpen = doorTarget > doorOpen ? Math.min(doorTarget, doorOpen + sp) : Math.max(doorTarget, doorOpen - sp);
    placeDoors();
  }

  // movement
  if (tween) {
    tween.t += dt;
    const k = ease(clamp(tween.t / tween.dur, 0, 1));
    player.pos.lerpVectors(tween.from, tween.to, k);
    player.yaw = tween.y0 + tween.dy * k;
    player.pitch = lerp(tween.p0, tween.p1, k);
    walkPhase += dt * 7 * (1 - Math.abs(2 * k - 1));
    if (tween.t >= tween.dur) {
      const done = tween.done;
      tween = null;
      done && done();
    }
  } else if (mode === 'free' && keys.size) {
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const r = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
    const turn = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0);
    player.yaw += turn * dt * 1.8;
    if (f || r) {
      const sp = 2.6 * dt;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      player.pos.x += (-sy * f + cy * r) * sp;
      player.pos.z += (-cy * f - sy * r) * sp;
      collide(player.pos);
      walkPhase += dt * 9;
    }
  }

  camera.position.copy(player.pos);
  camera.position.y += Math.sin(walkPhase) * 0.022;
  camera.rotation.set(player.pitch, player.yaw, 0);
  if (shake && !reduced) {
    camera.position.x += Math.sin(t * 31) * 0.0025 * shake + Math.sin(t * 13.7) * 0.002 * shake;
    camera.position.y += Math.sin(t * 27.3) * 0.003 * shake;
    camera.rotation.z = Math.sin(t * 9.1) * 0.0018 * shake;
  }
  camera.updateMatrixWorld();
  camInv.copy(camera.quaternion).invert();

  // elevator light
  if (flicker > 0) {
    flicker -= dt;
    const on = Math.random() > 0.45 || flicker < 0.05;
    carLight.intensity = on ? 5.5 : 0.6;
    carLamp.color.setScalar(on ? 1.25 : 0.2);
  } else if (carLight.intensity !== 5.5) {
    carLight.intensity = 5.5; carLamp.color.setRGB(1.3, 1.22, 1.08);
  }

  // the floor
  if (office.visible) {
    for (const rec of desks) {
      if (rec.worker) animateWorker(rec, t, dt);
      if (rec.screen.focus !== (rec === current)) {
        rec.screen.focus = rec === current;
        if (rec.screen.focus) rec.screen.timer = 0.6;
      }
      rec.screen.draw(t);
      const want = rec === hovered || rec === current ? 0.85 : 0;
      rec.glow = lerp(rec.glow, want, dt * 8);
      rec.ring.material.opacity = rec.glow * (0.75 + Math.sin(t * 4) * 0.25);
      rec.ring.visible = rec.glow > 0.01;
    }
    clockAcc += dt;
    if (clockAcc > 1) { clockAcc = 0; drawClock(); }
  }

  if (hoverDirty && !pointer && (mode === 'free' || mode === 'desk')) {
    hoverDirty = false;
    const h = castAt(lastPointer.x, lastPointer.y);
    setHover(h && h.rec ? h.rec : null);
    const tip = $('tip');
    tip.style.left = lastPointer.x + 'px';
    tip.style.top = lastPointer.y + 'px';
  } else if (mode === 'intro' || mode === 'tween') setHover(null);

  grade.uniforms.time.value = t;
  grade.uniforms.res.value.set(innerWidth, innerHeight);
  if (mode !== 'gate') adaptQuality(dt);
  composer.render(dt);
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ start */

function fallback() {
  const card = document.querySelector('.gate-card');
  const ul = document.createElement('ul');
  ul.className = 'flat';
  for (const p of PROJECTS) {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = `${p.code} · ${p.name}`;
    const s = document.createElement('span'); s.textContent = p.tagline;
    li.append(b, s);
    ul.append(li);
  }
  $('enter').textContent = 'This browser cannot show the 3D floor';
  card.append(ul);
}

buildDirectory();
tickClock();
setInterval(tickClock, 15000);
setSound(true);
if (deskFromHash()) $('enter').textContent = `Go to ${deskFromHash().p.name}`;
else $('enter').textContent = 'Begin shift';
$('enter').disabled = false;
$('skip').disabled = false;
player.yaw = 0;
renderer.compile(scene, camera);
requestAnimationFrame(frame);
// redraw canvas text once the web fonts arrive
document.fonts && document.fonts.ready.then(() => { drawIndicator(); drawButtons(); });
