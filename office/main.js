import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as V from './vault.js';
import * as Staff from './staff.js';
import { makeSurfaces, keyboardTexture, ventTexture } from './textures.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const narrow = touch || Math.min(innerWidth, innerHeight) < 500;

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
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.02, 90);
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
let doorOpen = 0, doorTarget = 0;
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
  lobby.add(new THREE.AmbientLight(0x6b5040, 0.9));
}

/* ------------------------------------------------------------------ badge readers on the wall */

// a timekeeper: a dark box with a green LCD, a red/amber/green light and a pad for the badge
const LCD_W = 512, LCD_H = 192;
const LED = { idle: 0xff2a1a, busy: 0xffa31a, wait: 0xffa31a, deny: 0xff1a1a, ok: 0x2bff7a, off: 0x1a0604 };
const nowText = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase();
const shellMat = std(0x26292b, 0.42, 0.65, { envMap: envTex, envMapIntensity: 0.7 });
const brassMat = std(0xb08a4a, 0.3, 1, { envMap: envTex });

class Reader {
  constructor(parent, x, y, z, title) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = Math.PI;
    parent.add(g);
    this.g = g;
    this.title = title;
    rbox(0.2, 0.3, 0.03, 0.012, shellMat, 0, 0, 0.015, g);
    rbox(0.176, 0.084, 0.006, 0.004, M.dark, 0, 0.083, 0.031, g);
    this.tex = canvasTex(LCD_W, LCD_H, () => {});
    this.lcd = plane(0.16, 0.06, new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }), 0, 0.083, 0.0345, 0, g);
    this.ledMat = new THREE.MeshBasicMaterial({ color: LED.idle, toneMapped: false });
    ball(0.0055, this.ledMat, 0.079, 0.136, 0.031, g);
    const pad = canvasTex(256, 200, (c, w, h) => {
      c.fillStyle = '#121517'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#2c3236'; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20);
      c.strokeStyle = '#8b949a'; c.lineWidth = 7; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(104, 92, 22 + i * 20, -0.75, 0.75); c.stroke(); }
      c.fillStyle = '#8b949a'; c.beginPath(); c.arc(98, 92, 7, 0, Math.PI * 2); c.fill();
      c.font = '700 20px "Archivo Narrow", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#6c757b';
      c.fillText('PRESENT BADGE', w / 2, 172);
    });
    this.padMat = new THREE.MeshBasicMaterial({ map: pad, color: 0x8a8a8a });
    plane(0.15, 0.117, this.padMat, 0, -0.05, 0.0315, 0, g);
    // a brass plate above the reader
    const sign = canvasTex(512, 150, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#9c7a40'); gr.addColorStop(0.5, '#d8b56e'); gr.addColorStop(1, '#8f6f38');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2a1d0a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '800 46px Archivo, sans-serif'; c.fillText(title.includes('B7') ? 'CLOCK OUT' : 'CLOCK IN', w / 2, 56);
      c.font = '700 24px "Archivo Narrow", sans-serif'; c.fillText('AUTHORIZED STAFF ONLY', w / 2, 108);
    });
    plane(0.26, 0.076, std(0xffffff, 0.35, 0.6, { map: sign, envMap: envTex, envMapIntensity: 0.4 }), 0, 0.26, 0.003, 0, g);
    const hit = box(0.34, 0.5, 0.3, M.hit, 0, 0.02, 0.12, g);
    hit.castShadow = hit.receiveShadow = false;
    hit.layers.set(1);
    hit.userData.reader = this;
    this.hit = hit;
    castAll(g);
    hit.castShadow = false;
    this.l1 = ''; this.l2 = ''; this.btns = null; this.entry = false; this.hover = -1;
    this.state = 'idle'; this.reading = 0; this.dirty = true; this.blink = 0; this.minute = '';
    this.show('PRESENT BADGE', '');
  }
  show(l1, l2 = '', opts = {}) {
    this.l1 = l1; this.l2 = l2;
    this.btns = opts.btns || null;
    this.entry = !!opts.entry;
    this.hover = -1;
    this.dirty = true;
  }
  led(s) { this.state = s; }
  setHover(i) { if (i !== this.hover) { this.hover = i; this.dirty = true; } }
  btnAt(uv) {
    if (!this.btns) return -1;
    const y = (1 - uv.y) * LCD_H;
    if (y < 104) return -1;
    return uv.x < 0.5 ? 0 : 1;
  }
  // where you stand to use it, and the spot the badge goes
  front(d = 0.44, dy = 0.02) { return this.g.localToWorld(new THREE.Vector3(0, dy, d)); }
  center() { return this.g.localToWorld(new THREE.Vector3(0, 0.02, 0)); }
  draw(t, typed) {
    let on = true;
    if (this.state === 'busy') on = Math.floor(t * 8) % 2 === 0;
    if (this.state === 'deny') on = Math.floor(t * 6) % 2 === 0;
    this.ledMat.color.setHex(on ? LED[this.state] : LED.off);
    const r = this.reading;
    this.padMat.color.setRGB(0.54 + r * (0.2 + Math.sin(t * 18) * 0.15), 0.54 + r * (0.6 + Math.sin(t * 18) * 0.3), 0.54 + r * 0.25);
    const blink = Math.floor(t * 2.5) % 2;
    const minute = nowText();
    if (minute !== this.minute) { this.minute = minute; this.dirty = true; }
    if (!this.dirty && !(this.entry && blink !== this.blink)) return;
    this.blink = blink;
    this.dirty = false;
    const g = this.tex.userData.g;
    g.fillStyle = '#03130b'; g.fillRect(0, 0, LCD_W, LCD_H);
    g.fillStyle = 'rgba(120,255,180,0.035)';
    for (let x = 0; x < LCD_W; x += 4) g.fillRect(x, 0, 1, LCD_H);
    for (let y = 0; y < LCD_H; y += 4) g.fillRect(0, y, LCD_W, 1);
    g.textBaseline = 'middle';
    g.font = '700 22px ui-monospace, Menlo, Consolas, monospace';
    g.fillStyle = '#3c8a62';
    g.textAlign = 'left'; g.fillText(this.title, 22, 26);
    g.textAlign = 'right'; g.fillText(minute, LCD_W - 22, 26);
    g.textAlign = 'left';
    g.shadowColor = '#5dffa8'; g.shadowBlur = 12;
    g.fillStyle = '#c4ffdd';
    let size = 44;
    do { g.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`; size -= 2; } while (g.measureText(this.l1).width > LCD_W - 44 && size > 20);
    g.fillText(this.l1, 22, 84);
    if (this.entry) {
      const n = typed.length;
      if (n) {
        g.font = '700 40px ui-monospace, Menlo, Consolas, monospace';
        const s = '•'.repeat(Math.min(n, 17));
        g.fillText(s + (blink ? '_' : ' '), 22, 146);
      } else {
        g.font = '600 24px ui-monospace, Menlo, Consolas, monospace';
        g.fillStyle = '#7fe0aa';
        g.fillText((blink ? '_ ' : '  ') + 'TYPE CODE · ENTER', 22, 146);
      }
    } else if (this.btns) {
      this.btns.forEach((label, i) => {
        const x = 22 + i * 246, w = 222, y = 118, h = 54;
        const hot = this.hover === i;
        g.shadowBlur = hot ? 16 : 6;
        g.lineWidth = 3; g.strokeStyle = '#9dffc8';
        g.beginPath(); g.rect(x, y, w, h);
        if (hot) { g.fillStyle = '#c4ffdd'; g.fill(); }
        g.stroke();
        g.fillStyle = hot ? '#03130b' : '#c4ffdd';
        g.font = '700 28px ui-monospace, Menlo, Consolas, monospace';
        g.textAlign = 'center';
        g.fillText(`${label}  (${label[0]})`, x + w / 2, y + h / 2 + 1);
        g.textAlign = 'left';
      });
    } else if (this.l2) {
      g.fillStyle = '#86e8b2';
      size = 30;
      do { g.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`; size -= 2; } while (g.measureText(this.l2).width > LCD_W - 44 && size > 16);
      g.fillText(this.l2, 22, 146);
    }
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < LCD_H; y += 3) g.fillRect(0, y, LCD_W, 1);
    this.tex.needsUpdate = true;
  }
}

// the lobby's reader sits right of the elevator; a call button and a floor indicator frame the door
const readerL = new Reader(lobby, 1.78, 1.3, -0.112, 'DEX · TIMEKEEPER');
const callMat = new THREE.MeshBasicMaterial({ color: 0x2c2620, toneMapped: false });
rbox(0.085, 0.16, 0.014, 0.006, brassMat, -1.72, 1.15, -0.118, lobby);
const callBtn = cyl(0.019, 0.019, 0.012, callMat, -1.72, 1.15, -0.128, lobby, 24);
callBtn.rotation.x = Math.PI / 2;
{
  const tri = canvasTex(64, 64, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(18, 22); c.lineTo(46, 22); c.lineTo(32, 44); c.closePath(); c.fill();
  });
  plane(0.022, 0.022, new THREE.MeshBasicMaterial({ map: tri, transparent: true, blending: THREE.AdditiveBlending, color: 0x5a4a30 }), -1.72, 1.214, -0.126, Math.PI, lobby);
}
plane(0.36, 0.113, new THREE.MeshBasicMaterial({ map: indTex, toneMapped: false }), 0, 2.98, -0.112, Math.PI, lobby);
{
  // a pool of light on the elevator wall, and a small lamp over the reader
  const wash = new THREE.SpotLight(0xffe2b8, 8, 9, 0.75, 0.6, 1.6);
  wash.position.set(0, 3.4, -2.6);
  wash.target.position.set(1.78, 1.25, -0.1);
  lobby.add(wash, wash.target);
  const over = new THREE.PointLight(0xfff0d8, 1.6, 2.2, 2);
  over.position.set(1.78, 1.95, -0.45);
  lobby.add(over);
  box(0.24, 0.025, 0.07, brassMat, 1.78, 1.98, -0.145, lobby);
}

/* ------------------------------------------------------------------ the vault door over the elevator */

// A round bank-vault door stands in front of the elevator, and its dial is the clock-in code:
// left to the first number, right past the second once and on to it, left to the third, then
// pull the wheel. The three numbers are the key to vault.json; nothing in the page knows them.
const VCY = 1.24; // the door's centre height
const VZ = 0.34; // how far the frame stands out from the wall
const HX = 1.39; // the hinge, on your right as you face the door
const vaultG = new THREE.Group();
vaultG.position.set(0, 0, -0.08);
vaultG.rotation.y = Math.PI;
lobby.add(vaultG);

// steel turned on a lathe: fine concentric rings that catch the light
function radialBrush(size, base, lo, span) {
  return canvasTex(size, size, (g, w) => {
    g.fillStyle = base; g.fillRect(0, 0, w, w);
    const c = w / 2;
    for (let r = 1; r < c * 1.42; r += 1.15) {
      const v = lo + Math.floor(Math.random() * span);
      g.strokeStyle = `rgba(${v},${v + 2},${v + 5},${0.16 + Math.random() * 0.34})`;
      g.lineWidth = 0.6 + Math.random() * 1.1;
      g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();
    }
    const sh = g.createRadialGradient(c, c, c * 0.2, c, c, c * 1.05);
    sh.addColorStop(0, 'rgba(255,255,255,0.05)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = sh; g.fillRect(0, 0, w, w);
  });
}
const lathe = radialBrush(narrow ? 512 : 1024, '#8c9196', 112, 56);
const VM = {
  face: new THREE.MeshStandardMaterial({ map: lathe, roughness: 0.3, metalness: 1, envMap: envTex, envMapIntensity: 1.3 }),
  side: std(0x80868b, 0.38, 1, { envMap: envTex, envMapIntensity: 1.1 }),
  tube: std(0x5a5f63, 0.42, 1, { envMap: envTex, envMapIntensity: 0.8, side: THREE.BackSide }),
  dark: std(0x232628, 0.5, 0.85, { envMap: envTex, envMapIntensity: 0.6 }),
  chrome: std(0xeef1f3, 0.1, 1, { envMap: envTex, envMapIntensity: 1.7 }),
  brass: std(0xc9a258, 0.24, 1, { envMap: envTex, envMapIntensity: 1.25 }),
};
const alongZ = (m) => { m.rotation.x = Math.PI / 2; return m; };
const tubeZ = (r, len, mat, x, y, z, parent, seg = 48, open = false) => {
  const m = alongZ(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1, open), mat));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
const ringZ = (r, tube, mat, x, y, z, parent, seg = 96) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
const disc = (r, mat, x, y, z, parent, seg = 96) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

// the frame: a thick steel ring set into the wall, riveted, with a keeper for every bolt
const BOLTS_AT = [60, 100, 140, 180, 220, 260, 300].map((d) => THREE.MathUtils.degToRad(d));
{
  const face = new THREE.Mesh(new THREE.RingGeometry(1.205, 1.46, 120, 1), VM.face);
  face.position.set(0, VCY, VZ);
  vaultG.add(face);
  tubeZ(1.46, VZ, VM.side, 0, VCY, VZ / 2, vaultG, 120, true);
  tubeZ(1.205, VZ, VM.tube, 0, VCY, VZ / 2, vaultG, 120, true);
  ringZ(1.205, 0.016, VM.side, 0, VCY, VZ, vaultG, 120);
  ringZ(1.46, 0.02, VM.side, 0, VCY, VZ, vaultG, 120);
  ringZ(1.32, 0.004, VM.dark, 0, VCY, VZ + 0.002, vaultG, 120);
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const r = ball(0.012, VM.side, Math.cos(a) * 1.4, VCY + Math.sin(a) * 1.4, VZ, vaultG);
    r.scale.z = 0.45;
  }
  for (const a of BOLTS_AT) {
    const k = new THREE.Group();
    k.position.set(0, VCY, VZ);
    k.rotation.z = a;
    vaultG.add(k);
    rbox(0.12, 0.12, 0.18, 0.012, VM.side, 1.34, 0, 0.09, k);
    tubeZ(0.036, 0.02, VM.dark, 1.28, 0, 0.125, k, 20).rotation.set(0, 0, Math.PI / 2);
  }
  // the hinge: two heavy barrels on the frame
  for (const y of [-0.52, 0.52]) {
    rbox(0.16, 0.3, 0.12, 0.02, VM.side, HX + 0.02, VCY + y, VZ + 0.06, vaultG);
    cyl(0.07, 0.07, 0.34, VM.chrome, HX + 0.06, VCY + y, VZ + 0.12, vaultG, 32);
    cyl(0.074, 0.074, 0.02, VM.dark, HX + 0.06, VCY + y + 0.18, VZ + 0.12, vaultG, 32);
  }
}

// the door turns on the hinge; everything on it moves with it
const hinge = new THREE.Group();
hinge.position.set(HX + 0.06, VCY, VZ + 0.12);
vaultG.add(hinge);
const door = new THREE.Group();
door.position.set(-(HX + 0.06), 0, -(VZ + 0.12));
hinge.add(door);
const DZ = 0.42; // the door's front face
tubeZ(1.12, 0.3, VM.side, 0, 0, 0.2, door, 96);
tubeZ(1.19, 0.08, VM.side, 0, 0, 0.38, door, 120);
ringZ(1.19, 0.018, VM.side, 0, 0, DZ, door, 120);
disc(1.19, VM.face, 0, 0, DZ + 0.001, door, 120);
ringZ(0.97, 0.005, VM.dark, 0, 0, DZ + 0.002, door, 120);
ringZ(0.94, 0.012, VM.side, 0, 0, DZ + 0.002, door, 120);
ringZ(0.235, 0.012, VM.side, 0, 0.12, DZ + 0.002, door, 64);
{
  // the back of the door, seen once it swings open: plates, linkage, a maker's plate
  const back = disc(1.12, VM.dark, 0, 0, 0.049, door, 96);
  back.rotation.y = Math.PI;
  for (let i = 0; i < 6; i++) {
    const b = box(1.6, 0.05, 0.03, VM.side, 0, 0, 0.035, door);
    b.rotation.z = (i / 6) * Math.PI;
  }
  tubeZ(0.2, 0.06, VM.chrome, 0, 0, 0.02, door, 40);
  // the hinge arms that carry the door
  for (const y of [-0.52, 0.52]) rbox(0.34, 0.16, 0.1, 0.02, VM.side, HX - 0.13, y, 0.43, door);
}
// the bolts: chrome bars in guides on the face, reaching into the keepers on the frame
const bolts = [];
for (const a of BOLTS_AT) {
  const k = new THREE.Group();
  k.rotation.z = a;
  door.add(k);
  const bar = capsule(0.03, 0.34, VM.chrome, 1.16, 0, DZ + 0.045, k);
  bar.rotation.z = Math.PI / 2;
  rbox(0.07, 0.1, 0.07, 0.01, VM.side, 0.97, 0, DZ + 0.04, k);
  box(0.05, 0.006, 0.004, VM.dark, 0.97, 0.03, DZ + 0.076, k);
  box(0.05, 0.006, 0.004, VM.dark, 0.97, -0.03, DZ + 0.076, k);
  bolts.push({ bar, shut: 1.16, open: 0.86 });
}
// a brass maker's plate
{
  const t = canvasTex(1024, 220, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#9c7a3e'); gr.addColorStop(0.45, '#e2c07a'); gr.addColorStop(0.55, '#d4b06a'); gr.addColorStop(1, '#8a6a32');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(255,240,200,${Math.random() * 0.05})`; c.fillRect(0, Math.random() * h, w, 1); }
    c.strokeStyle = '#4a3512'; c.lineWidth = 5; c.strokeRect(16, 16, w - 32, h - 32);
    c.fillStyle = '#2a1d0a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 74px Archivo, sans-serif'; c.fillText('DEX INDUSTRIES', w / 2, 86);
    c.font = '700 34px "Archivo Narrow", sans-serif'; c.fillText('SUBLEVEL B7 · TIME VAULT · NO. 0007', w / 2, 158);
  });
  plane(0.6, 0.129, std(0xffffff, 0.3, 0.9, { map: t, envMap: envTex, envMapIntensity: 0.5 }), 0, 0.66, DZ + 0.004, 0, door);
  for (const x of [-0.28, 0.28]) for (const y of [0.615, 0.705]) { const s = ball(0.007, VM.brass, x, y, DZ + 0.005, door); s.scale.z = 0.4; }
}

// the combination dial: a fixed bezel with the index at the top, the numbered dial inside it,
// a knurled knob, and a magnifier over the index so you can read the exact number
const dialBase = new THREE.Group();
dialBase.position.set(0, 0.12, DZ);
door.add(dialBase);
tubeZ(0.215, 0.022, VM.side, 0, 0, 0.011, dialBase, 72);
ringZ(0.215, 0.008, VM.brass, 0, 0, 0.022, dialBase, 72);
{
  const t = canvasTex(512, 512, (c, w) => {
    const m = w / 2;
    c.fillStyle = '#0d0e0f'; c.beginPath(); c.arc(m, m, m, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a3d40'; c.lineWidth = 3; c.beginPath(); c.arc(m, m, m - 3, 0, Math.PI * 2); c.stroke();
    // the opening index: a white wedge at the top
    c.fillStyle = '#f4efe2';
    c.beginPath(); c.moveTo(m - 13, 8); c.lineTo(m + 13, 8); c.lineTo(m, 50); c.closePath(); c.fill();
    // the change index, small, off to the left
    c.save(); c.translate(m, m); c.rotate(-Math.PI / 6.5);
    c.fillRect(-2.5, -m + 10, 5, 22); c.restore();
    c.font = '700 22px "Archivo Narrow", sans-serif'; c.textAlign = 'center';
    const words = 'TURN SLOWLY · DO NOT FORCE';
    const r = m - 26;
    const span = 0.065;
    [...words].forEach((ch, i) => {
      const a = Math.PI + (i - (words.length - 1) / 2) * -span;
      c.save(); c.translate(m + Math.sin(a) * r, m - Math.cos(a) * r); c.rotate(a + Math.PI); c.fillStyle = '#8b8f92'; c.fillText(ch, 0, 8); c.restore();
    });
  });
  const bez = new THREE.Mesh(new THREE.RingGeometry(0.153, 0.192, 96, 1), std(0xffffff, 0.35, 0.3, { map: t, envMap: envTex, envMapIntensity: 0.4 }));
  bez.position.z = 0.0225;
  dialBase.add(bez);
  ringZ(0.192, 0.006, VM.chrome, 0, 0, 0.0225, dialBase, 72);
}
const dialSpin = new THREE.Group();
dialSpin.position.z = 0.024;
dialBase.add(dialSpin);
const dialTex = canvasTex(1024, 1024, (c, w) => {
  const m = w / 2, R = m;
  const gr = c.createRadialGradient(m, m * 0.8, 20, m, m, R);
  gr.addColorStop(0, '#e7e9ea'); gr.addColorStop(0.7, '#c6c9cb'); gr.addColorStop(1, '#9ea2a5');
  c.fillStyle = gr; c.beginPath(); c.arc(m, m, R, 0, Math.PI * 2); c.fill();
  for (let r = 4; r < R; r += 1.4) {
    c.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.06})`;
    c.lineWidth = 1; c.beginPath(); c.arc(m, m, r, 0, Math.PI * 2); c.stroke();
  }
  c.strokeStyle = '#111'; c.lineWidth = 5; c.beginPath(); c.arc(m, m, R * 0.975, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.arc(m, m, R * 0.83, 0, Math.PI * 2); c.stroke();
  // numbers go up clockwise, so turning left brings bigger numbers to the index
  c.fillStyle = '#111'; c.strokeStyle = '#111'; c.lineCap = 'butt';
  for (let n = 0; n < 100; n++) {
    const a = (n / 100) * Math.PI * 2;
    const major = n % 10 === 0, mid = n % 5 === 0;
    const len = major ? 0.13 : mid ? 0.1 : 0.06;
    c.lineWidth = major ? 7 : mid ? 5 : 3;
    const r1 = R * 0.965, r0 = R * (0.965 - len);
    c.beginPath();
    c.moveTo(m + Math.sin(a) * r0, m - Math.cos(a) * r0);
    c.lineTo(m + Math.sin(a) * r1, m - Math.cos(a) * r1);
    c.stroke();
    if (major) {
      c.save(); c.translate(m + Math.sin(a) * R * 0.71, m - Math.cos(a) * R * 0.71); c.rotate(a);
      c.font = '800 84px Archivo, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(n), 0, 0); c.restore();
    } else if (mid) {
      c.save(); c.translate(m + Math.sin(a) * R * 0.73, m - Math.cos(a) * R * 0.73); c.rotate(a);
      c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }
  const words = 'DEX INDUSTRIES · SUBLEVEL B7 · ';
  c.font = '700 30px "Archivo Narrow", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#3c3f42';
  [...words.repeat(2)].forEach((ch, i, all) => {
    const a = (i / all.length) * Math.PI * 2;
    c.save(); c.translate(m + Math.sin(a) * R * 0.555, m - Math.cos(a) * R * 0.555); c.rotate(a); c.fillText(ch, 0, 10); c.restore();
  });
});
tubeZ(0.15, 0.026, VM.chrome, 0, 0, 0.013, dialSpin, 96);
disc(0.15, std(0xffffff, 0.28, 0.75, { map: dialTex, envMap: envTex, envMapIntensity: 0.55 }), 0, 0, 0.0265, dialSpin);
{
  // the knob: knurled all round so your fingers can grip it
  const knurl = canvasTex(512, 64, (c, w, h) => {
    c.fillStyle = '#8d9296'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { c.fillStyle = '#d9dcde'; c.fillRect(x, 0, 3, h); c.fillStyle = '#3e4245'; c.fillRect(x + 5, 0, 2, h); }
  });
  const km = new THREE.MeshStandardMaterial({ map: knurl, bumpMap: knurl, bumpScale: 0.6, roughness: 0.3, metalness: 1, envMap: envTex, envMapIntensity: 1.3 });
  tubeZ(0.082, 0.01, VM.chrome, 0, 0, 0.031, dialSpin, 64);
  tubeZ(0.068, 0.058, km, 0, 0, 0.065, dialSpin, 64);
  ringZ(0.066, 0.006, VM.chrome, 0, 0, 0.094, dialSpin, 64);
  const cap = canvasTex(256, 256, (c, w) => {
    const m = w / 2;
    const gr = c.createRadialGradient(m * 0.8, m * 0.7, 10, m, m, m);
    gr.addColorStop(0, '#f4d896'); gr.addColorStop(1, '#a37a34');
    c.fillStyle = gr; c.beginPath(); c.arc(m, m, m, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#5a3f14'; c.lineWidth = 4; c.beginPath(); c.arc(m, m, m - 16, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#4a3410'; c.font = '800 70px Archivo, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('DEX', m, m - 6);
    c.font = '700 26px "Archivo Narrow", sans-serif'; c.fillText('B7', m, m + 48);
  });
  disc(0.06, std(0xffffff, 0.25, 1, { map: cap, envMap: envTex, envMapIntensity: 0.9 }), 0, 0, 0.0945, dialSpin, 48);
}
// the magnifier: a lens in a brass ring over the index
const magTex = canvasTex(256, 256, () => {});
{
  ringZ(0.034, 0.007, VM.brass, 0, 0.136, 0.064, dialBase, 40);
  box(0.016, 0.03, 0.006, VM.brass, 0, 0.176, 0.06, dialBase);
  disc(0.034, new THREE.MeshBasicMaterial({ map: magTex, color: 0xd8d8d8 }), 0, 0.136, 0.064, dialBase, 40);
  const glint = ball(0.034, M.glass, 0, 0.136, 0.064, dialBase);
  glint.scale.z = 0.22;
}
function drawMag(v) {
  const g = magTex.userData.g, w = 256, m = 128;
  const gr = g.createLinearGradient(0, 0, 0, w);
  gr.addColorStop(0, '#f0f1f1'); gr.addColorStop(1, '#b8bcbe');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
  g.fillStyle = '#111'; g.strokeStyle = '#111';
  const px = 46;
  for (let n = Math.floor(v) - 4; n <= Math.ceil(v) + 4; n++) {
    const x = m + (n - v) * px;
    const k = ((n % 100) + 100) % 100;
    const major = k % 10 === 0, mid = k % 5 === 0;
    g.lineWidth = major ? 7 : mid ? 5 : 3.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, major ? 92 : mid ? 74 : 52); g.stroke();
  }
  // the number at the index, large, under its tick
  const n0 = Math.round(v);
  g.font = '800 92px Archivo, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(((n0 % 100) + 100) % 100), m + (n0 - v) * px, 168);
  g.fillStyle = '#c0281c'; g.fillRect(m - 1.5, 0, 3, 104);
  const vg = g.createRadialGradient(m, m, 70, m, m, 130);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, w, w);
  magTex.needsUpdate = true;
}

// the wheel you pull once the dial is set: three spokes with chrome balls on the ends
const wheelBase = new THREE.Group();
wheelBase.position.set(-0.5, -0.26, DZ);
door.add(wheelBase);
tubeZ(0.08, 0.035, VM.side, 0, 0, 0.0175, wheelBase, 48);
ringZ(0.08, 0.006, VM.brass, 0, 0, 0.035, wheelBase, 48);
const wheelSpin = new THREE.Group();
wheelSpin.position.z = 0.035;
wheelBase.add(wheelSpin);
tubeZ(0.055, 0.075, VM.chrome, 0, 0, 0.0375, wheelSpin, 40);
disc(0.045, VM.brass, 0, 0, 0.0755, wheelSpin, 40);
for (let k = 0; k < 3; k++) {
  const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
  const s = cyl(0.014, 0.018, 0.24, VM.chrome, Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.045, wheelSpin, 20);
  s.rotation.z = a - Math.PI / 2;
  ball(0.032, VM.chrome, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.045, wheelSpin);
}
const wheelHit = disc(0.36, M.hit, 0, 0, 0.09, wheelBase, 24);
wheelHit.layers.set(1);

// an engraved plate under the dial with the way to dial, and a lamp for each step
const LAMP = { off: 0x221812, amber: 0xffa31a, green: 0x2bff7a, red: 0xff2a1a };
const lamps = [];
{
  const W2 = 0.44, H2 = 0.14;
  const t = canvasTex(880, 280, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#8f6e36'); gr.addColorStop(0.5, '#d9b670'); gr.addColorStop(1, '#8a6a32');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,240,200,${Math.random() * 0.05})`; c.fillRect(0, Math.random() * h, w, 1); }
    c.strokeStyle = '#4a3512'; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#24190a'; c.textBaseline = 'middle';
    const rows = ['LEFT TO THE FIRST NUMBER', 'RIGHT · PASS THE SECOND ONCE · STOP ON IT', 'LEFT TO THE THIRD NUMBER', 'PULL THE WHEEL'];
    rows.forEach((r, i) => {
      c.font = '800 30px "Archivo Narrow", sans-serif'; c.fillText(String(i + 1), 86, 52 + i * 58);
      c.font = '700 30px "Archivo Narrow", sans-serif'; c.fillText(r, 122, 52 + i * 58);
    });
  });
  const plate = plane(W2, H2, std(0xffffff, 0.3, 0.9, { map: t, envMap: envTex, envMapIntensity: 0.5 }), 0, -0.2, DZ + 0.004, 0, door);
  void plate;
  for (let i = 0; i < 4; i++) {
    const x = -W2 / 2 + (44 / 880) * W2, y = -0.2 + H2 / 2 - ((52 + i * 58) / 280) * H2;
    ringZ(0.0085, 0.0025, VM.chrome, x, y, DZ + 0.006, door, 20);
    const mat = new THREE.MeshBasicMaterial({ color: LAMP.off, toneMapped: false });
    const b = ball(0.0085, mat, x, y, DZ + 0.006, door);
    b.scale.z = 0.6;
    lamps.push({ mat, want: 'off', blink: false });
  }
}
castAll(vaultG);
vaultG.traverse((o) => { if (o.isMesh && (o.material === M.hit || o.material === M.glass)) o.castShadow = o.receiveShadow = false; });
// light on the door, and a lamp in the passage behind it that comes on as it opens
{
  const s = new THREE.SpotLight(0xfff0dc, 5, 7, 0.5, 0.6, 1.4);
  s.position.set(1.1, 3.2, -2.6);
  s.target.position.set(0, 1.25, -0.4);
  lobby.add(s, s.target);
}
const passage = new THREE.PointLight(0xdbe6ff, 0, 3, 2);
passage.position.set(0, 2.1, -0.25);
lobby.add(passage);
const vaultDoor = { open: 0, unsealed: false };

// the badge in your hand: a card on a lanyard, held low and to the right
scene.add(camera);
const held = new THREE.Group();
camera.add(held);
const cardTex = canvasTex(320, 512, () => {});
function drawCard(info) {
  const g = cardTex.userData.g, w = 320, h = 512;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#f3efe4';
  g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 22) : g.rect(0, 0, w, h); g.fill();
  g.fillStyle = '#9aa0a6'; g.beginPath(); g.roundRect ? g.roundRect(118, 14, 84, 12, 6) : g.rect(118, 14, 84, 12); g.fill();
  g.fillStyle = '#1f3a2c'; g.fillRect(20, 44, w - 40, 52);
  g.fillStyle = '#e9e4d6'; g.font = '700 26px "Archivo Narrow", sans-serif'; g.textBaseline = 'middle';
  g.fillText('DEX INDUSTRIES', 34, 71);
  const cg = g.createLinearGradient(250, 58, 286, 84); cg.addColorStop(0, '#e6c46a'); cg.addColorStop(1, '#b38b2e');
  g.fillStyle = cg; g.fillRect(250, 58, 36, 26);
  // photo
  g.fillStyle = '#cfd6cf'; g.fillRect(85, 118, 150, 150);
  g.fillStyle = '#f4f2ec'; g.beginPath(); g.ellipse(160, 268, 62, 46, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#3cf08f'; g.fillRect(153, 226, 14, 42);
  g.fillStyle = '#e0ac85'; g.beginPath(); g.arc(160, 182, 32, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3b2618'; g.beginPath(); g.arc(160, 176, 33, Math.PI, 0); g.fill();
  g.fillStyle = '#1d1f1f'; g.beginPath(); g.arc(149, 186, 3.5, 0, 7); g.arc(171, 186, 3.5, 0, 7); g.fill();
  g.fillStyle = '#121513'; g.textAlign = 'center';
  g.font = '800 40px Archivo, sans-serif'; g.fillText(info.name || 'Staff', w / 2, 316);
  g.fillStyle = '#4a4d48'; g.font = '500 22px Archivo, sans-serif'; g.fillText(info.role || '', w / 2, 354);
  g.textAlign = 'left'; g.fillStyle = '#8a8d86'; g.font = '700 24px ui-monospace, Menlo, monospace';
  g.fillText(info.number || '', 26, 462);
  g.fillStyle = '#121513';
  for (let x = 180, i = 0; x < 294; i++) { const bw = 2 + ((i * 7) % 5); g.fillRect(x, 438, bw, 48); x += bw + 2 + ((i * 3) % 3); }
  cardTex.needsUpdate = true;
}
drawCard({ name: '', role: '', number: '' });
const cardMat = new THREE.MeshStandardMaterial({ map: cardTex, transparent: true, alphaTest: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: cardTex, emissiveIntensity: 0.07 });
const cardFace = plane(0.054, 0.0864, cardMat, 0, 0, 0, 0, held);
plane(0.054, 0.0864, std(0xf0ece2, 0.6), 0, 0, -0.0006, Math.PI, held);
box(0.016, 0.007, 0.004, M.steelDark, 0, 0.044, 0.0005, held);
held.scale.setScalar(0.88);
held.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
const POSE = {
  hand: { p: new THREE.Vector3(0.15, -0.118, -0.36), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, -0.36, 0.09)) },
  low: { p: new THREE.Vector3(0.15, -0.34, -0.3), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, -0.36, 0.09)) },
  // the opening: the badge big in front of you, waiting to be dragged to the reader
  door: { p: new THREE.Vector3(0.052, -0.06, -0.24), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, -0.2, 0.09)) },
  drag: { p: new THREE.Vector3(0, -0.06, -0.24), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, -0.05, 0.02)) },
};
held.position.copy(POSE.low.p);
held.quaternion.copy(POSE.low.q);
let badgePose = 'door';
let padReader = null;

/* ------------------------------------------------------------------ office floor */

const office = new THREE.Group();
office.visible = false;
scene.add(office);

// the floor is built once the vault opens: until then there are no projects in the page
let PROJECTS = [];
let W = 20, D = 18;
const H = 3.0;
let podCenters = [], projectDesks = [], vacantDesks = [];
const desks = [], hitboxes = [];
let ROOM = [-9.5, 9.5, -17.5, -0.42];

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
    this.drawBanner(g, t);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (let yy = 0; yy < 240; yy += 3) g.fillRect(0, yy, 320, 1);
    const vg = g.createRadialGradient(160, 120, 80, 160, 120, 210);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = vg; g.fillRect(0, 0, 320, 240);
    this.tex.needsUpdate = true;
  }
  // a strip across the bottom while the worker is on a real shift
  drawBanner(g, t) {
    if (!this.banner) return;
    const on = Math.floor(t * 1.5) % 2 === 0;
    g.fillStyle = 'rgba(4,8,6,0.88)'; g.fillRect(0, 206, 320, 34);
    g.fillStyle = this.p.color; g.fillRect(0, 206, 320, 2);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = on ? this.p.color : '#3a5a4a'; g.beginPath(); g.arc(12, 223, 4.5, 0, 7); g.fill();
    g.fillStyle = '#e6f5ec'; g.font = 'bold 12px "Archivo Narrow", sans-serif';
    let text = this.banner;
    while (g.measureText(text).width > 290 && text.length > 4) text = text.slice(0, -2);
    if (text !== this.banner) text += '…';
    g.fillText(text, 24, 224);
    g.textBaseline = 'alphabetic';
    this.dirty = true;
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
    this.drawBanner(g, t);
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

function makeWorker(p) {
  const tie = p.color;
  const g = new THREE.Group();
  g.position.set(0, 0, 0.74);
  const look = { skin: pick(SKIN), hair: pick(HAIR), shirt: pick(SHIRT) };
  if (p.look === 'visor') look.hair = '#8c8c8c';
  const skin = std(look.skin, 0.62);
  const hair = std(look.hair, 0.85);
  const shirt = cloth(look.shirt);
  const shirtDark = cloth(new THREE.Color(look.shirt).multiplyScalar(0.86));
  const tieM = std(tie, 0.55);
  const dark = M.dark;
  const style = p.look || ['mustache', 'headphones', 'visor', 'beanie', 'bun', 'curls'][Math.floor(rnd() * 6)];
  const glasses = rnd() < 0.4 || style === 'visor';
  const rolled = rnd() < 0.5;

  // chair, with armrests and a gas lift
  const chair = new THREE.Group();
  g.add(chair);
  rbox(0.46, 0.08, 0.44, 0.035, M.chair, 0, 0.45, 0.02, chair);
  const back = rbox(0.44, 0.52, 0.07, 0.035, M.chair, 0, 0.8, 0.27, chair);
  back.rotation.x = 0.12;
  box(0.06, 0.32, 0.03, M.steelDark, 0, 0.55, 0.25, chair).rotation.x = 0.12;
  cyl(0.025, 0.025, 0.32, M.steelDark, 0, 0.26, 0.02, chair);
  cyl(0.04, 0.04, 0.08, dark, 0, 0.13, 0.02, chair);
  for (const s of [-1, 1]) {
    box(0.025, 0.18, 0.025, M.steelDark, s * 0.25, 0.56, 0.06, chair);
    rbox(0.055, 0.03, 0.24, 0.012, dark, s * 0.25, 0.66, 0.02, chair);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.28, 0.025, 0.04, dark, Math.cos(a) * 0.13, 0.06, 0.02 + Math.sin(a) * 0.13, chair);
    leg.rotation.y = -a;
    const wheel = cyl(0.025, 0.025, 0.022, dark, Math.cos(a) * 0.26, 0.025, 0.02 + Math.sin(a) * 0.26, chair, 12);
    wheel.rotation.z = Math.PI / 2;
  }

  const body = new THREE.Group();
  g.add(body);
  // legs, with socks and laced shoes
  for (const s of [-1, 1]) {
    const th = capsule(0.062, 0.3, M.pants, s * 0.09, 0.53, -0.16, body);
    th.rotation.x = Math.PI / 2;
    capsule(0.055, 0.3, M.pants, s * 0.09, 0.3, -0.33, body);
    cyl(0.05, 0.05, 0.05, dark, s * 0.09, 0.1, -0.34, body, 12);
    rbox(0.095, 0.07, 0.21, 0.025, M.shoe, s * 0.09, 0.035, -0.39, body);
    box(0.05, 0.004, 0.06, std(0x2a2b30, 0.6), s * 0.09, 0.071, -0.43, body);
  }
  // torso: shirt, collar, pocket with pens, badge, belt and tie
  const torso = capsule(0.16, 0.3, shirt, 0, 0.86, 0, body);
  torso.scale.set(1, 1, 0.72);
  torso.rotation.x = -0.12;
  const front = new THREE.Group();
  front.rotation.x = -0.12;
  front.position.set(0, 0.86, 0);
  body.add(front);
  // (front's children sit in the torso's tilted frame, 0 = the middle of the chest)
  for (const s of [-1, 1]) {
    const c = box(0.075, 0.045, 0.012, shirt, s * 0.035, 0.235, -0.096, front);
    c.rotation.set(-0.35, 0, s * 0.55);
  }
  box(0.012, 0.2, 0.006, shirtDark, 0.0, 0.02, -0.117, front);
  for (let i = 0; i < 3; i++) ball(0.0055, std(0xe8e4da, 0.4), 0.018, -0.06 + i * 0.07, -0.119, front);
  const tieMesh = box(0.045, 0.26, 0.01, tieM, 0, 0.05, -0.121, front);
  void tieMesh;
  const tip = box(0.032, 0.032, 0.01, tieM, 0, -0.08, -0.121, front);
  tip.rotation.z = Math.PI / 4;
  box(0.06, 0.04, 0.014, tieM, 0, 0.19, -0.112, front);
  box(0.016, 0.006, 0.014, M.steel, 0, 0.09, -0.133, front);
  // pocket and pens
  box(0.06, 0.07, 0.006, shirtDark, 0.08, 0.07, -0.101, front).rotation.y = -0.5;
  cyl(0.006, 0.006, 0.07, std(0x1f4fa8, 0.4), 0.07, 0.11, -0.106, front, 8);
  cyl(0.006, 0.006, 0.06, std(0xb8322a, 0.4), 0.088, 0.105, -0.099, front, 8);
  // clip-on ID badge in the project's colour
  const idTex = canvasTex(64, 96, (c, w, h) => {
    c.fillStyle = '#f3efe4'; c.fillRect(0, 0, w, h);
    c.fillStyle = tie; c.fillRect(0, 0, w, 24);
    c.fillStyle = '#cfd6cf'; c.fillRect(18, 32, 28, 30);
    c.fillStyle = look.skin; c.beginPath(); c.arc(32, 44, 8, 0, 7); c.fill();
    c.fillStyle = '#121513'; c.font = 'bold 13px "Archivo Narrow", sans-serif'; c.textAlign = 'center';
    c.fillText(String(p.worker || '').toUpperCase(), 32, 80);
  });
  plane(0.034, 0.05, new THREE.MeshStandardMaterial({ map: idTex, roughness: 0.5 }), -0.08, 0.07, -0.104, Math.PI - 0.5, front);
  box(0.01, 0.012, 0.004, M.steel, -0.08, 0.1, -0.104, front).rotation.y = 0.5;
  // belt and buckle
  const belt = cyl(0.164, 0.162, 0.042, std(0x2a1c14, 0.5), 0, -0.15, 0, front, 28);
  belt.scale.z = 0.74;
  box(0.04, 0.03, 0.008, std(0xc9b27a, 0.3, 0.9, { envMap: envTex }), 0, -0.15, -0.122, front);
  cyl(0.045, 0.05, 0.1, skin, 0, 1.15, -0.02, body);

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.27, -0.03);
  body.add(head);
  const skull = ball(0.115, skin, 0, 0, 0, head);
  skull.scale.set(1, 1.08, 1);
  for (const s of [-1, 1]) {
    const ear = ball(0.024, skin, s * 0.115, -0.01, 0.01, head);
    ear.scale.set(0.5, 1, 0.8);
  }
  // eyes that blink
  const eyes = [];
  const white = std(0xf6f4ee, 0.3);
  const iris = std(pick([0x3b2a1e, 0x2e4a6a, 0x3c5a3a, 0x1c1a18]), 0.3);
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(s * 0.042, 0.012, -0.099);
    head.add(e);
    const w = ball(0.017, white, 0, 0, 0, e);
    w.scale.set(1, 0.8, 0.55);
    ball(0.0085, iris, 0, 0, -0.009, e);
    ball(0.0045, dark, 0, 0, -0.0125, e);
    const lid = ball(0.0185, skin, 0, 0.004, 0.002, e);
    lid.scale.set(1.05, 0.5, 0.6);
    eyes.push(e);
  }
  const mouth = box(0.045, 0.008, 0.01, std(0x8a4a3a, 0.8), 0, -0.052, -0.108, head);
  void mouth;
  const nose = ball(0.022, skin, 0, -0.014, -0.118, head);
  nose.scale.set(0.8, 1.1, 0.9);
  for (const sx of [-1, 1]) {
    const brow = box(0.038, 0.009, 0.01, hair, sx * 0.043, 0.042, -0.108, head);
    brow.rotation.z = sx * -0.12;
  }
  const cap = (sy = 1.05) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.122, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hair);
    m.position.set(0, 0.015, 0.012);
    m.scale.set(1, sy, 1.02);
    head.add(m);
    // sideburns and the back of the head
    for (const s of [-1, 1]) box(0.012, 0.05, 0.035, hair, s * 0.112, 0.0, 0.0, head);
    const backHair = ball(0.112, hair, 0, -0.01, 0.025, head);
    backHair.scale.set(1, 0.85, 0.9);
    return m;
  };
  if (style === 'mustache') {
    cap();
    const m = box(0.065, 0.016, 0.014, hair, 0, -0.036, -0.116, head);
    m.rotation.x = 0.2;
  } else if (style === 'headphones') {
    cap(0.98);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.011, 8, 28, Math.PI), dark);
    band.position.set(0, 0.0, 0.01);
    head.add(band);
    for (const s of [-1, 1]) {
      const cup = cyl(0.042, 0.042, 0.032, dark, s * 0.128, -0.005, 0.01, head, 20);
      cup.rotation.z = Math.PI / 2;
      const pad = cyl(0.036, 0.036, 0.012, std(tie, 0.6), s * 0.148, -0.005, 0.01, head, 20);
      pad.rotation.z = Math.PI / 2;
    }
  } else if (style === 'visor') {
    cap(0.9);
    const green = new THREE.MeshStandardMaterial({ color: 0x2f9a5a, transparent: true, opacity: 0.72, roughness: 0.3, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.126, 0.028, 28, 1, true), green);
    ring.position.set(0, 0.05, 0.005);
    head.add(ring);
    const brim = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24, Math.PI, Math.PI), green);
    brim.rotation.x = -Math.PI / 2 + 0.35;
    brim.position.set(0, 0.04, -0.09);
    brim.scale.set(1, 0.85, 1);
    head.add(brim);
  } else if (style === 'beanie') {
    const knit = cloth(new THREE.Color(tie).multiplyScalar(0.75), 1);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), knit);
    b.position.set(0, 0.02, 0.01);
    b.scale.set(1, 1.15, 1.03);
    head.add(b);
    cyl(0.13, 0.13, 0.04, knit, 0, 0.03, 0.01, head, 28);
    ball(0.03, knit, 0, 0.16, 0.01, head);
    for (const s of [-1, 1]) box(0.012, 0.045, 0.035, hair, s * 0.112, -0.005, 0.0, head);
  } else if (style === 'bun') {
    cap(1.0);
    ball(0.05, hair, 0, 0.1, 0.085, head);
    cyl(0.03, 0.03, 0.015, std(tie, 0.5), 0, 0.075, 0.07, head, 16).rotation.x = 0.9;
  } else {
    cap(1.0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ball(0.035, hair, Math.cos(a) * 0.105, 0.05 + Math.sin(i * 1.7) * 0.03, 0.02 + Math.sin(a) * 0.1, head);
    }
    ball(0.06, hair, 0, 0.11, 0.02, head);
  }
  if (glasses) {
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 6, 18), dark);
      r.position.set(s * 0.042, 0.012, -0.116);
      head.add(r);
      const arm = box(0.004, 0.004, 0.1, dark, s * 0.07, 0.014, -0.065, head);
      void arm;
    }
    box(0.026, 0.005, 0.005, dark, 0, 0.014, -0.118, head);
  }

  // arms: sleeves (rolled up or buttoned), hands with a thumb, a watch on the left
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.19, 1.06, -0.02);
    sh.rotation.set(0.6, 0, -s * 0.16);
    body.add(sh);
    capsule(0.05, 0.19, shirt, 0, -0.13, 0, sh);
    const el = new THREE.Group();
    el.position.y = -0.28;
    el.rotation.x = 0.88;
    sh.add(el);
    if (rolled) {
      capsule(0.04, 0.2, skin, 0, -0.14, 0, el);
      cyl(0.052, 0.05, 0.05, shirt, 0, -0.02, 0, el, 16);
    } else {
      capsule(0.044, 0.2, shirt, 0, -0.13, 0, el);
      cyl(0.047, 0.047, 0.035, shirtDark, 0, -0.245, 0, el, 16);
      ball(0.004, std(0xe8e4da, 0.4), 0, -0.245, -0.047, el);
    }
    if (s < 0) {
      cyl(0.043, 0.043, 0.02, dark, 0, -0.262, 0, el, 18);
      const face = cyl(0.016, 0.016, 0.008, std(0xd9d2b8, 0.3, 0.8, { envMap: envTex }), 0, -0.262, -0.04, el, 16);
      face.rotation.x = Math.PI / 2;
    }
    const hand = new THREE.Group();
    hand.position.y = -0.29;
    el.add(hand);
    rbox(0.07, 0.075, 0.03, 0.013, skin, 0, -0.02, 0, hand);
    const fingers = rbox(0.066, 0.05, 0.024, 0.01, skin, 0, -0.07, 0.006, hand);
    fingers.rotation.x = 0.35;
    const thumb = capsule(0.011, 0.035, skin, -s * 0.038, -0.025, -0.01, hand);
    thumb.rotation.z = -s * 0.6;
    arms.push({ sh, el, s, hand, fingers });
  }
  castAll(g);
  return { g, body, head, torso, arms, eyes, look };
}

// the things on a desk: every desk is a little different, and it says whose it is
const steamTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});
const STICKY = ['#f7e36b', '#ffb3c7', '#9fe0c0', '#ffd27a'];
function deskProps(d, p, rec) {
  const occupied = !!p;
  // the monitor's power light and maker's mark
  const led = new THREE.MeshBasicMaterial({ color: occupied ? 0x3cff7a : 0x2a3a2a, toneMapped: false });
  ball(0.0055, led, 0.17, 0.83, 0.022, d);
  const mark = canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#d8d0b8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6b6450'; g.font = '800 22px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DEX', w / 2, h / 2 + 1);
  });
  plane(0.05, 0.0125, new THREE.MeshStandardMaterial({ map: mark, roughness: 0.6 }), 0, 0.83, 0.0215, 0, d);
  // a sticky note on the bezel
  if (occupied) {
    const note = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = pick(STICKY); g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(30,30,60,0.75)'; g.lineWidth = 2.2; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(8, 18 + i * 14); g.lineTo(18 + rnd() * 36, 18 + i * 14 + (rnd() - 0.5) * 3); g.stroke(); }
    });
    const n = plane(0.055, 0.055, new THREE.MeshStandardMaterial({ map: note, roughness: 0.9, side: THREE.DoubleSide }), 0.205, 1.125, 0.026, 0, d);
    n.rotation.z = -0.18;
  }
  // PC tower under the desk
  rbox(0.19, 0.42, 0.44, 0.01, M.beige, 0.48, 0.215, -0.08, d);
  box(0.14, 0.03, 0.005, M.dark, 0.48, 0.36, 0.142, d);
  ball(0.006, led, 0.53, 0.3, 0.142, d);
  // paper stack
  for (let i = 0, y = 0.742; i < 2 + Math.floor(rnd() * 3); i++) {
    const sheet = box(0.22, 0.012, 0.29, M.paper, 0.52, y + 0.006, -0.06, d);
    sheet.rotation.y = (rnd() - 0.5) * 0.18;
    y += 0.012;
  }
  // pen cup
  cyl(0.032, 0.028, 0.09, std(pick(['#2e3a3a', '#7a2e2a', '#d8d0b8']), 0.5), 0.36, 0.785, -0.29, d, 16);
  for (let i = 0; i < 3; i++) {
    const pen = cyl(0.005, 0.005, 0.13, std(pick(['#1f4fa8', '#b8322a', '#1c1c1c', '#e0b030']), 0.4), 0.36 + (i - 1) * 0.012, 0.83, -0.29 + (i % 2) * 0.01, d, 6);
    pen.rotation.z = (i - 1) * 0.2;
  }
  if (!occupied) return;
  // a framed photo
  const photo = canvasTex(96, 72, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, pick(['#8fc3e8', '#f2b48a', '#a8d8b0'])); sky.addColorStop(1, '#f4efe0');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a7a4a'; g.beginPath(); g.moveTo(0, h); g.lineTo(30, 38); g.lineTo(60, 52); g.lineTo(96, 30); g.lineTo(96, h); g.fill();
    g.fillStyle = '#3b2a20'; g.beginPath(); g.arc(46, 46, 7, 0, 7); g.fill(); g.fillRect(40, 52, 12, 16);
  });
  const frame = new THREE.Group();
  frame.position.set(0.6, 0.742, -0.3);
  frame.rotation.y = -0.45;
  d.add(frame);
  const fr = box(0.12, 0.095, 0.012, std(0x3a2a1c, 0.5), 0, 0.05, 0, frame);
  fr.rotation.x = -0.18;
  const pic = plane(0.1, 0.075, new THREE.MeshStandardMaterial({ map: photo, roughness: 0.4 }), 0, 0.05, 0.0072, 0, frame);
  pic.rotation.x = -0.18;
  pic.position.z += 0.001;
  // desk phone
  const phone = new THREE.Group();
  phone.position.set(-0.47, 0.742, -0.1);
  phone.rotation.y = 0.35;
  d.add(phone);
  const pb = rbox(0.18, 0.05, 0.2, 0.015, M.dark, 0, 0.025, 0, phone);
  pb.rotation.x = 0.12;
  const handset = capsule(0.022, 0.16, std(0x1a1c1e, 0.45), 0, 0.07, -0.02, phone);
  handset.rotation.z = Math.PI / 2;
  for (let i = 0; i < 9; i++) box(0.02, 0.006, 0.018, std(0xd8d4c8, 0.5), -0.035 + (i % 3) * 0.035, 0.056, 0.035 + Math.floor(i / 3) * 0.028, phone);
  // a mug with a handle, steaming
  const mugMat = std(pick(['#f4f2ec', '#2e4a3c', '#b84a35', '#3a5a8c', p.color]), 0.45);
  const mug = new THREE.Group();
  mug.position.set(-0.52, 0.742, 0.14);
  d.add(mug);
  cyl(0.036, 0.032, 0.095, mugMat, 0, 0.0475, 0, mug, 18);
  cyl(0.031, 0.031, 0.002, std(0x2a1608, 0.2), 0, 0.085, 0, mug, 16);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 8, 14, Math.PI), mugMat);
  handle.position.set(0.036, 0.05, 0);
  handle.rotation.z = -Math.PI / 2;
  mug.add(handle);
  rec.steam = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.setScalar(0.05);
    sp.position.set(0, 0.1, 0);
    sp.userData.t = i / 3;
    mug.add(sp);
    rec.steam.push(sp);
  }
  // the worker's name plate, facing the chair
  const nameTex = canvasTex(256, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#9c7a40'); gr.addColorStop(0.5, '#e0c07a'); gr.addColorStop(1, '#8f6f38');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1d0a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 28px Archivo, sans-serif';
    g.fillText(`${String(p.worker || '').toUpperCase()}  ·  ${p.code}`, w / 2, h / 2 + 2);
  });
  const plate = new THREE.Group();
  plate.position.set(0.5, 0.742, 0.3);
  plate.rotation.y = -0.25;
  d.add(plate);
  box(0.2, 0.012, 0.045, M.dark, 0, 0.006, 0, plate);
  const face = plane(0.19, 0.047, std(0xffffff, 0.3, 0.7, { map: nameTex, envMap: envTex, envMapIntensity: 0.5 }), 0, 0.035, 0.008, 0, plate);
  face.rotation.x = -0.35;
  const backPlate = box(0.19, 0.05, 0.006, M.dark, 0, 0.035, 0.004, plate);
  backPlate.rotation.x = -0.35;
  // a lamp at every other desk
  if (rnd() < 0.5) {
    const lamp = new THREE.Group();
    lamp.position.set(-0.62, 0.742, -0.3);
    d.add(lamp);
    cyl(0.06, 0.07, 0.02, M.dark, 0, 0.01, 0, lamp, 20);
    const arm1 = cyl(0.008, 0.008, 0.3, M.steelDark, 0, 0.15, 0.04, lamp, 8);
    arm1.rotation.x = -0.3;
    const arm2 = cyl(0.008, 0.008, 0.22, M.steelDark, 0, 0.3, 0.14, lamp, 8);
    arm2.rotation.x = 0.9;
    const shade = cyl(0.03, 0.07, 0.08, std(p.color, 0.5, 0.2, { emissive: 0xfff0c8, emissiveIntensity: 0.0 }), 0, 0.3, 0.24, lamp, 18);
    shade.rotation.x = 0.6;
    const bulb = ball(0.022, new THREE.MeshBasicMaterial({ color: 0xfff4d6, toneMapped: false }), 0, 0.27, 0.27, lamp);
    void bulb;
  }
}

/* ------------------------------------------------------------------ desks */

const SLOTS = [[-0.76, 0.43, 0], [0.76, 0.43, 0], [-0.76, -0.43, Math.PI], [0.76, -0.43, Math.PI]];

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

function buildOffice(projects) {
  PROJECTS = projects;
  const nDesks = Math.max(4, Math.ceil((PROJECTS.length + 1) / 4) * 4);
  const nPods = nDesks / 4;
  const cols = nPods <= 3 ? nPods : nPods === 4 ? 2 : 3;
  const rows = Math.ceil(nPods / cols);
  const SP = 7.5;
  W = Math.max(20, cols * SP + 8);
  D = Math.max(18, 7.5 + (rows - 1) * SP + 9);
  podCenters = [];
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
    plant(-1.3, -0.5);
    plant(2.1, -0.5);
    castAll(decor);
  }
  plane(0.5, 0.5, new THREE.MeshBasicMaterial({ map: clockTex, transparent: true }), -4.3, 2.35, -0.105, Math.PI, office);
  const slotProjects = Array.from({ length: nDesks }, () => null);
  PROJECTS.forEach((p, i) => { slotProjects[(i % nPods) * 4 + Math.floor(i / nPods)] = p; });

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
      const scrMesh = plane(0.37, 0.278, scrMat, 0, 0.995, 0.023, 0, d);
      const glassMesh = plane(0.37, 0.278, M.glass, 0, 0.995, 0.026, 0, d);
      // keyboard, mouse, things
      const kb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.15), [M.keys, M.keys, M.keyTop, M.keys, M.keys, M.keys]);
      kb.position.set(0, 0.752, 0.2);
      kb.rotation.x = -0.05;
      d.add(kb);
      box(0.06, 0.025, 0.1, M.keys, 0.33, 0.752, 0.2, d);
      const plaque = makePlaque(p);
      plaque.position.set(-0.48, 1.255, -0.41);
      d.add(plaque);

      const rec = { p, d, screen, scrMat, scrMesh, glassMesh, file: null, aside: 0, asideT: 0, pod, podIndex, slot: si, worker: null, ring: null, steam: null };
      deskProps(d, p, rec);
      // hover ring
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 0.97, 64), new THREE.MeshBasicMaterial({ color: p ? p.color : 0xbcbfb6, transparent: true, opacity: 0, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.012, 0.45);
      d.add(ring);
      rec.ring = ring;
      rec.glow = 0;

      if (p) {
        const w = makeWorker(p);
        d.add(w.g);
        rec.worker = w;
        rec.next = rnd() * 0.5;
        rec.burst = 10 + Math.floor(rnd() * 20);
        rec.press = [0, 0];
        rec.speed = 0.85 + rnd() * 0.5;
        rec.phase = rnd() * 10;
        rec.thinking = 0;
        rec.blink = 1 + rnd() * 4;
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
      if (p) {
        // the person: look at them and E talks to them
        const who = box(0.66, 1.45, 0.6, M.hit, 0, 0.72, 0.78, d);
        who.castShadow = who.receiveShadow = false;
        who.userData.rec = rec;
        who.userData.talk = true;
        who.layers.set(1);
        hitboxes.push(who);
      }
      desks.push(rec);
    });
  });
  // order desks so the directory and Next follow the project list
  projectDesks = PROJECTS.map((p) => desks.find((r) => r.p === p));
  vacantDesks = desks.filter((r) => !r.p);
  ROOM = [-W / 2 + 0.45, W / 2 - 0.45, -D + 0.45, -0.42];
  buildLanding();
}


/* ------------------------------------------------------------------ the B7 landing: clock-out reader and directory */

let readerB = null;
let boardTex = null;
function buildLanding() {
  readerB = new Reader(office, 0.95, 1.3, -0.102, 'DEX · TIMEKEEPER B7');
  readerB.show('CLOCKED IN', 'PRESENT BADGE TO LEAVE');
  readerB.led('ok');
  // the floor directory, left of the elevator
  box(1.58, 1.12, 0.03, M.dark, -2.45, 1.5, -0.115, office);
  boardTex = canvasTex(1024, 720, () => {});
  drawBoard();
  plane(1.5, 1.055, new THREE.MeshBasicMaterial({ map: boardTex, color: 0xe2e2e2 }), -2.45, 1.5, -0.132, Math.PI, office);
}

function drawBoard() {
  const g = boardTex.userData.g, w = 1024, h = 720;
  g.fillStyle = '#f1ede2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, 92);
  g.fillStyle = '#e9e4d6'; g.textBaseline = 'middle';
  g.font = '800 40px Archivo, sans-serif'; g.fillText('FLOOR DIRECTORY', 36, 48);
  g.textAlign = 'right'; g.font = '700 22px "Archivo Narrow", sans-serif'; g.fillStyle = '#b9c9bd';
  g.fillText('SUBLEVEL B7 · ONGOING PROJECTS', w - 36, 50);
  g.textAlign = 'left';
  // the list: press the number to go straight to that desk
  let y = 136;
  projectDesks.forEach((rec, i) => {
    const p = rec.p;
    if (i < 9) {
      g.strokeStyle = '#1c211e'; g.lineWidth = 2.5; g.strokeRect(36, y - 19, 38, 38);
      g.fillStyle = '#1c211e'; g.font = '800 22px "Archivo Narrow", sans-serif'; g.textAlign = 'center';
      g.fillText(String(i + 1), 55, y + 1); g.textAlign = 'left';
    }
    g.fillStyle = p.color; g.beginPath(); g.arc(102, y, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6a6c62'; g.font = '700 20px "Archivo Narrow", sans-serif'; g.fillText(p.code, 124, y + 1);
    g.fillStyle = '#121513';
    let size = 28;
    do { g.font = `800 ${size}px Archivo, sans-serif`; size -= 1; } while (g.measureText(p.name).width > 300 && size > 18);
    g.fillText(p.name, 196, y + 1);
    g.fillStyle = '#6a6c62'; g.font = '500 19px Archivo, sans-serif';
    g.fillText(`${p.status} · pod ${rec.podIndex + 1}`, 196, y + 27);
    y += 66;
  });
  if (vacantDesks.length) {
    g.fillStyle = '#8a8c82'; g.font = '500 19px Archivo, sans-serif';
    g.fillText(`${vacantDesks.length} open seat${vacantDesks.length > 1 ? 's' : ''} for the next project`, 36, y);
  }
  // the map
  const mx = 560, my = 120, mw = 428, mh = 440;
  g.strokeStyle = '#c8c3b4'; g.lineWidth = 2; g.strokeRect(mx, my, mw, mh);
  // fit the map to the pods and the elevator
  let x0 = -2, x1 = 2, z0 = 0;
  podCenters.forEach((c) => { x0 = Math.min(x0, c.x - 2.2); x1 = Math.max(x1, c.x + 2.2); z0 = Math.min(z0, c.y - 2.2); });
  const s = Math.min((mw - 40) / (x1 - x0), (mh - 70) / -z0);
  const ox = mx + mw / 2 - ((x0 + x1) / 2) * s, oz = my + 50;
  const toMap = (x, z) => [ox + x * s, oz - z * s];
  podCenters.forEach((c) => {
    const [px, pz] = toMap(c.x, c.y);
    g.fillStyle = '#d7d2c3'; g.fillRect(px - 1.6 * s, pz - 0.03 * s, 3.2 * s, 0.06 * s + 2); g.fillRect(px - 1, pz - 0.85 * s, 2, 1.7 * s);
  });
  desks.forEach((rec) => {
    rec.d.updateWorldMatrix(true, false);
    const v = rec.d.localToWorld(new THREE.Vector3(0, 0, 0));
    const [px, pz] = toMap(v.x, v.z);
    g.fillStyle = rec.p ? rec.p.color : '#d7d2c3';
    g.fillRect(px - 0.7 * s, pz - 0.37 * s, 1.4 * s, 0.75 * s);
    const n = projectDesks.indexOf(rec);
    if (n >= 0 && n < 9) {
      g.fillStyle = '#0b0d0c'; g.font = `800 ${Math.round(0.5 * s)}px "Archivo Narrow", sans-serif`; g.textAlign = 'center';
      g.fillText(String(n + 1), px, pz + 1); g.textAlign = 'left';
    }
  });
  const [ex, ez] = toMap(0, 0);
  g.fillStyle = '#e8553d'; g.beginPath(); g.arc(ex, ez - 8, 9, 0, Math.PI * 2); g.fill();
  g.font = '800 17px "Archivo Narrow", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#e8553d';
  g.fillText('YOU ARE HERE', ex, ez - 30); g.textAlign = 'left';
  // how to get around
  g.fillStyle = '#1c211e'; g.fillRect(0, h - 120, w, 120);
  g.fillStyle = '#e9e4d6'; g.font = '700 22px "Archivo Narrow", sans-serif';
  const tips = [
    ['WASD', 'walk'], ['SHIFT', 'hurry'], ['MOUSE', 'look'], ['E / CLICK', 'sit at a desk'],
    ['1–9', 'go straight to a desk'], ['M', 'sound'], ['ESC', 'pause'],
  ];
  let tx = 36, ty = h - 82;
  for (const [k, v] of tips) {
    g.font = '800 20px "Archivo Narrow", sans-serif';
    const kw = g.measureText(k).width + 18;
    g.font = '500 20px Archivo, sans-serif';
    const vw = g.measureText(v).width;
    if (tx + kw + vw + 12 > w - 30) { tx = 36; ty += 44; }
    g.strokeStyle = '#e9e4d6'; g.lineWidth = 2; g.strokeRect(tx, ty - 16, kw, 32);
    g.fillStyle = '#e9e4d6'; g.font = '800 20px "Archivo Narrow", sans-serif'; g.fillText(k, tx + 9, ty + 1);
    g.font = '500 20px Archivo, sans-serif'; g.fillStyle = '#b9b4a5'; g.fillText(v, tx + kw + 10, ty + 1);
    tx += kw + vw + 40;
  }
  boardTex.needsUpdate = true;
}

/* ------------------------------------------------------------------ the message strip in the car */

const msgTex = canvasTex(512, 56, () => {});
let msgText = '';
function setMsg(text) {
  msgText = text;
  const g = msgTex.userData.g;
  g.fillStyle = '#0b0b0a'; g.fillRect(0, 0, 512, 56);
  g.fillStyle = '#ffb347'; g.shadowColor = '#ff8a1f'; g.shadowBlur = 10;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 28;
  do { g.font = `700 ${size}px "Archivo Narrow", sans-serif`; size -= 1; } while (g.measureText(text).width > 490 && size > 12);
  g.fillText(text, 256, 30);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < 512; x += 3) g.fillRect(x, 0, 1, 56);
  msgTex.needsUpdate = true;
}
setMsg('DEX INDUSTRIES');
plane(0.5, 0.055, new THREE.MeshBasicMaterial({ map: msgTex, toneMapped: false }), 0, 2.255, 0.024, 0, car);


/* ------------------------------------------------------------------ the project file, on the monitor */

// when you sit at a desk the worker rolls aside and the monitor shows that project's file
const VACANT = {
  code: 'OPEN', name: 'Open seat', status: 'Vacant', color: '#bcbfb6',
  tagline: 'The next project sits here.',
  description: 'Add it to projects.js and seal the vault again. A new worker sits down at this desk, and a fresh empty desk appears whenever the last one fills.',
  highlights: [], stack: [], links: [],
};
function wrapText(g, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (line && g.measureText(test).width > maxW) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
}

class FileView {
  constructor(rec) {
    this.rec = rec;
    this.p = rec.p || VACANT;
    this.tex = canvasTex(1024, 768, () => {});
    this.tex.anisotropy = 8;
    this.g = this.tex.userData.g;
    this.imgs = rec.screen.imgs;
    this.shot = 0; this.shotT = 0; this.switchT = 0; this.boot = 0;
    this.scroll = 0; this.maxScroll = 0;
    this.hover = null; this.btns = [];
    this.dirty = true; this.last = -1;
    this.tab = 'file';
    this.talk = rec.p ? loadTalk(rec.p) : null;
  }
  open(t) { this.boot = t; this.switchT = t; this.shotT = 0; this.dirty = true; }
  shotBy(d, t) {
    const n = this.imgs.length;
    if (n < 2) return;
    this.shot = (this.shot + d + n) % n;
    this.switchT = t; this.shotT = 0; this.dirty = true;
  }
  scrollBy(dy) {
    if (this.tab === 'talk') {
      const s = clamp(this.talk.scroll + dy, 0, this.talk.maxScroll || 0);
      if (s !== this.talk.scroll) { this.talk.scroll = s; this.dirty = true; }
      return;
    }
    const s = clamp(this.scroll + dy, 0, this.maxScroll);
    if (s !== this.scroll) { this.scroll = s; this.dirty = true; }
  }
  setHover(id) { if (id !== this.hover) { this.hover = id; this.dirty = true; } }
  btnAt(uv) {
    const x = uv.x * 1024, y = (1 - uv.y) * 768;
    const b = this.btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    return b ? b.id : null;
  }
  label(id) {
    const b = this.btns.find((b) => b.id === id);
    return b ? b.title : '';
  }
  button(id, text, x, y, w, h, primary, title) {
    const g = this.g, hot = this.hover === id, acc = this.p.color;
    rrect(g, x, y, w, h, 8);
    if (hot) { g.fillStyle = '#eef4ea'; g.fill(); } else if (primary) { g.fillStyle = acc; g.fill(); } else { g.strokeStyle = '#3f6f58'; g.lineWidth = 2; g.stroke(); }
    g.fillStyle = hot || primary ? '#0b0d0c' : '#cfe9da';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + h / 2 + 1);
    g.textAlign = 'left';
    this.btns.push({ id, x, y, w, h, title: title || text });
  }
  draw(t, dt) {
    if (this.tab === 'file' && this.imgs.length > 1) {
      this.shotT += dt;
      if (this.shotT > 7) this.shotBy(1, t);
    }
    const im = this.imgs[this.shot];
    const ok = im && im.complete && im.naturalWidth;
    const tall = ok && im.naturalHeight > im.naturalWidth;
    const age = t - this.switchT;
    if (this.tab === 'file' && (tall || age < 0.5 || (im && !ok))) this.dirty = true;
    if (t - this.boot < 0.7) this.dirty = true;
    if (this.tab === 'talk') {
      const blink = Math.floor(t * 2.2) % 2;
      if (blink !== this.blink || this.talk.busy) this.dirty = true;
      this.blink = blink;
    }
    if (!this.dirty || t - this.last < 1 / 30) return;
    this.last = t;
    this.dirty = false;
    const g = this.g, p = this.p, acc = p.color;
    this.btns = [];
    g.fillStyle = '#07100c'; g.fillRect(0, 0, 1024, 768);
    // header
    g.fillStyle = acc; g.fillRect(0, 0, 1024, 70);
    g.fillStyle = '#0b0d0c'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = '700 26px "Archivo Narrow", sans-serif';
    g.fillText(p.code, 28, 37);
    const cw = g.measureText(p.code).width;
    g.textAlign = 'right'; g.font = '700 22px "Archivo Narrow", sans-serif';
    const st = `● ${String(p.status).toUpperCase()}`;
    g.fillText(st, 996, 37);
    const sw = g.measureText(st).width;
    g.textAlign = 'left';
    let size = 34;
    const nameW = 1024 - 28 - cw - 22 - sw - 50;
    do { g.font = `800 ${size}px Archivo, sans-serif`; size -= 1; } while (g.measureText(p.name.toUpperCase()).width > nameW && size > 18);
    g.fillText(p.name.toUpperCase(), 28 + cw + 22, 38);
    // the two tabs: the project's file, and the person who works on it
    if (this.rec.p) {
      g.font = '700 19px "Archivo Narrow", sans-serif';
      const tabs = [['tab:file', 'THE FILE', 'Read the file'], ['tab:talk', `TALK TO ${p.worker.toUpperCase()}  (T)`, `Talk to ${p.worker}`]];
      let tx = 28;
      for (const [id, text, title] of tabs) {
        const w = g.measureText(text).width + 40, on = this.tab === id.slice(4), hot = this.hover === id;
        rrect(g, tx, 80, w, 40, 8);
        g.fillStyle = on ? '#16271f' : hot ? '#10201a' : '#07100c'; g.fill();
        g.strokeStyle = on ? acc : '#2c4a3b'; g.lineWidth = 2; g.stroke();
        if (on) { g.fillStyle = acc; g.fillRect(tx + 12, 116, w - 24, 3); }
        g.fillStyle = on ? '#eef7f1' : '#8fb7a2'; g.textAlign = 'center';
        g.fillText(text, tx + w / 2, 101); g.textAlign = 'left';
        this.btns.push({ id, x: tx, y: 80, w, h: 40, title });
        tx += w + 10;
      }
      const s = Staff.shift(p);
      if (s.working) {
        g.fillStyle = Math.floor(t * 1.5) % 2 ? acc : '#3a5a4a';
        g.beginPath(); g.arc(tx + 16, 100, 6, 0, 7); g.fill();
        g.fillStyle = '#cfe9da'; g.font = '700 18px "Archivo Narrow", sans-serif';
        g.fillText(`${p.worker.toUpperCase()} IS ON A SHIFT`, tx + 30, 101);
        this.dirty = true;
      }
    }

    if (this.tab === 'talk' && this.talk) this.drawTalk(t);
    else this.drawFile(t, im, ok, tall, age);

    // footer: open the project, other desks, stand up
    g.fillStyle = '#0c1813'; g.fillRect(0, 684, 1024, 84);
    let bx = 28;
    g.font = '700 20px Archivo, sans-serif';
    (p.links || []).filter((l) => /^https?:\/\//.test(l.url)).slice(0, 2).forEach((l, i) => {
      let text = l.label + '  ↗';
      while (g.measureText(text).width > 300 && text.length > 6) text = text.slice(0, -4) + '…↗';
      const w = Math.min(340, g.measureText(text).width + 40);
      this.button('link:' + i, text, bx, 702, w, 50, i === 0, l.label);
      bx += w + 12;
    });
    g.font = '700 18px "Archivo Narrow", sans-serif';
    const right = [['stand', 'STAND UP  (E)', 'Stand up'], ['nextDesk', 'NEXT DESK  ›', 'Next desk'], ['prevDesk', '‹  PREV', 'Previous desk']];
    let rx = 996;
    for (const [id, text, title] of right) {
      const w = g.measureText(text).width + 34;
      rx -= w;
      if (rx < bx + 10) break;
      this.button(id, text, rx, 702, w, 50, false, title);
      rx -= 10;
    }
    // the tube: power-on flash, scanlines, curved edges
    const boot = clamp((t - this.boot) / 0.55, 0, 1);
    if (boot < 1) {
      g.fillStyle = `rgba(0,0,0,${1 - boot})`; g.fillRect(0, 0, 1024, 768);
      g.fillStyle = `rgba(210,255,230,${(1 - boot) * 0.6})`; g.fillRect(0, 384 - 3, 1024, 6 * boot + 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.07)';
    for (let yy = 0; yy < 768; yy += 3) g.fillRect(0, yy, 1024, 1);
    const vg = g.createRadialGradient(512, 384, 300, 512, 384, 680);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = vg; g.fillRect(0, 0, 1024, 768);
    this.tex.needsUpdate = true;
  }
  drawFile(t, im, ok, tall, age) {
    const g = this.g, p = this.p, acc = p.color;
    const top = this.rec.p ? 136 : 94, bottom = 664;
    let x0 = 32;
    if (this.imgs.length) {
      const px = 28, py = top, pw = 440, ph = bottom - top - 48;
      rrect(g, px, py, pw, ph, 10); g.fillStyle = '#020504'; g.fill();
      g.save(); rrect(g, px, py, pw, ph, 10); g.clip();
      if (ok) {
        const k = tall ? pw / im.naturalWidth : Math.min(pw / im.naturalWidth, ph / im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        let y = py + (ph - h) / 2;
        if (tall) y = py - Math.max(0, h - ph) * ease(clamp((age - 1.2) / 5, 0, 1));
        g.globalAlpha = clamp(age / 0.35, 0, 1);
        g.drawImage(im, px + (pw - w) / 2, y, w, h);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = '#3f6f58'; g.font = '600 20px ui-monospace, Menlo, monospace'; g.textAlign = 'center';
        g.fillText('LOADING…', px + pw / 2, py + ph / 2); g.textAlign = 'left';
      }
      g.restore();
      const n = this.imgs.length, cy = bottom - 38;
      if (n > 1) {
        g.font = '800 30px Archivo, sans-serif';
        this.button('prevShot', '‹', px, cy, 52, 38, false, 'Previous screenshot');
        this.button('nextShot', '›', px + pw - 52, cy, 52, 38, false, 'Next screenshot');
        for (let i = 0; i < n; i++) {
          g.fillStyle = i === this.shot ? acc : '#2c4a3b';
          g.beginPath(); g.arc(px + pw / 2 + (i - (n - 1) / 2) * 20, cy + 19, 5.5, 0, Math.PI * 2); g.fill();
        }
      }
      x0 = 500;
    }
    // the words, scrollable with the wheel
    const tw = 1024 - x0 - 44;
    g.save(); g.beginPath(); g.rect(x0 - 4, top, 1024 - x0 - 16, bottom - top); g.clip();
    let y = top + 4 - this.scroll;
    g.textBaseline = 'top';
    g.fillStyle = '#eef7f1'; g.font = '700 30px Archivo, sans-serif';
    for (const ln of wrapText(g, p.tagline, tw)) { g.fillText(ln, x0, y); y += 38; }
    y += 14;
    g.fillStyle = '#a8c8b6'; g.font = '400 21px Archivo, sans-serif';
    for (const ln of wrapText(g, p.description, tw)) { g.fillText(ln, x0, y); y += 31; }
    y += 18;
    g.font = '400 20px Archivo, sans-serif';
    for (const hl of p.highlights || []) {
      g.fillStyle = acc; g.fillRect(x0, y + 12, 12, 3);
      g.fillStyle = '#dcefe4';
      for (const ln of wrapText(g, hl, tw - 28)) { g.fillText(ln, x0 + 28, y); y += 29; }
      y += 5;
    }
    y += 14;
    g.font = '700 17px "Archivo Narrow", sans-serif';
    let cx = x0;
    for (const s of p.stack || []) {
      const label = String(s).toUpperCase();
      const w = g.measureText(label).width + 24;
      if (cx + w > x0 + tw) { cx = x0; y += 38; }
      rrect(g, cx, y, w, 30, 15); g.strokeStyle = '#3f6f58'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#9fd0b6'; g.fillText(label, cx + 12, y + 7);
      cx += w + 8;
    }
    if ((p.stack || []).length) y += 46;
    if (p.draft) {
      g.fillStyle = '#7d9186'; g.font = 'italic 400 18px Archivo, sans-serif';
      for (const ln of wrapText(g, `Placeholder text. Tell ${p.worker || 'the worker'} about it on the TALK tab, or write it in projects.js and seal the vault again.`, tw)) { g.fillText(ln, x0, y); y += 25; }
    }
    g.restore();
    g.textBaseline = 'middle';
    this.maxScroll = Math.max(0, y + this.scroll - top - (bottom - top) + 10);
    if (this.maxScroll > 0) {
      const trackH = bottom - top, barH = Math.max(40, trackH * trackH / (trackH + this.maxScroll));
      g.fillStyle = '#16271f'; g.fillRect(1006, top, 6, trackH);
      g.fillStyle = '#3f6f58'; g.fillRect(1006, top + (trackH - barH) * (this.scroll / this.maxScroll), 6, barH);
    }
  }
  // the TALK tab: who works here, what they are doing, and a line to them
  drawTalk(t) {
    const g = this.g, p = this.p, acc = p.color, tk = this.talk;
    const top = 136, bottom = 664;
    const L = Staff.lines(), s = Staff.shift(p);
    // left: the worker's card
    const lx = 28, lw = 300;
    rrect(g, lx, top, lw, bottom - top, 10); g.fillStyle = '#0b1712'; g.fill();
    g.textBaseline = 'middle';
    // a little portrait
    g.save(); rrect(g, lx + 18, top + 18, 76, 76, 8); g.clip();
    g.fillStyle = '#cfd6cf'; g.fillRect(lx + 18, top + 18, 76, 76);
    const look = this.rec.worker && this.rec.worker.look;
    g.fillStyle = look ? look.shirt : '#f4f2ec'; g.beginPath(); g.ellipse(lx + 56, top + 98, 34, 26, 0, Math.PI, 0); g.fill();
    g.fillStyle = acc; g.fillRect(lx + 52, top + 74, 8, 22);
    g.fillStyle = look ? look.skin : '#e0ac85'; g.beginPath(); g.arc(lx + 56, top + 52, 17, 0, 7); g.fill();
    g.fillStyle = look ? look.hair : '#3b2618'; g.beginPath(); g.arc(lx + 56, top + 48, 18, Math.PI, 0); g.fill();
    g.restore();
    g.fillStyle = '#eef7f1'; g.font = '800 34px Archivo, sans-serif'; g.fillText(p.worker || 'Nobody', lx + 110, top + 44);
    g.fillStyle = '#8fb7a2'; g.font = '700 18px "Archivo Narrow", sans-serif'; g.fillText(`DESK ${p.code}`, lx + 110, top + 76);
    // shift status
    let y = top + 128;
    const dot = (c, label) => {
      g.fillStyle = c; g.beginPath(); g.arc(lx + 26, y, 6, 0, 7); g.fill();
      g.fillStyle = '#dcefe4'; g.font = '700 20px "Archivo Narrow", sans-serif'; g.fillText(label, lx + 42, y + 1);
      y += 34;
    };
    if (!L.status && !L.orders) dot('#6b6b5e', 'PHONE LINES DOWN');
    else if (!Staff.loadedYet()) dot('#c9a23a', 'CHECKING THE ROTA…');
    else if (s.working) dot(Math.floor(t * 1.5) % 2 ? acc : '#3a5a4a', 'ON A SHIFT NOW');
    else if (s.hired) dot('#3cf08f', 'AT THE DESK');
    else dot('#c9a23a', 'NOT ON THE PAYROLL');
    g.fillStyle = '#8fb7a2'; g.font = '400 17px Archivo, sans-serif';
    const note = (text) => { for (const ln of wrapText(g, text, lw - 36).slice(0, 3)) { g.fillText(ln, lx + 18, y); y += 24; } y += 6; };
    if (!L.status && !L.orders) note('Orders reach the floor only when this office is opened inside Claude, with the Claude Code Remote connector.');
    else if (Staff.error()) note(Staff.error());
    else if (s.last) note(`Last shift ${ago(s.last.fired_at)}${s.failed ? ', it did not finish' : s.working ? '' : ', done'}.`);
    else if (s.hired) note('No shifts yet. Give an order and a cloud session starts on it.');
    else note('The first order you give hires them: a scheduled task in Claude Code that works on this project.');
    // buttons
    g.font = '700 18px "Archivo Narrow", sans-serif';
    const bw = lw - 36;
    if (s.session) { this.button('session', 'WATCH THE SHIFT  ↗', lx + 18, y, bw, 44, true, 'Open the session in Claude Code'); y += 54; }
    if (L.night || L.hire) {
      this.button('night', s.night ? 'NIGHT SHIFT: ON' : 'NIGHT SHIFT: OFF', lx + 18, y, bw, 44, false, s.night ? 'Stop the nightly shifts' : `Have ${p.worker} make one small improvement every night`);
      y += 54;
    }
    if (L.status) { this.button('refresh', 'CHECK AGAIN', lx + 18, y, bw, 40, false, 'Ask for the latest status'); y += 50; }
    // recent orders
    const past = Staff.orders(p).slice(0, 3);
    if (past.length && y < bottom - 70) {
      y += 6;
      g.fillStyle = '#5f8a74'; g.font = '700 15px "Archivo Narrow", sans-serif'; g.fillText('YOUR LAST ORDERS', lx + 18, y); y += 24;
      g.font = '400 15px Archivo, sans-serif';
      for (const o of past) {
        if (y > bottom - 22) break;
        let text = `${ago(o.at)} · ${o.text}`;
        while (g.measureText(text).width > lw - 36 && text.length > 8) text = text.slice(0, -2);
        g.fillStyle = '#a8c8b6'; g.fillText(text, lx + 18, y); y += 22;
      }
    }

    // right: the conversation
    const rx = lx + lw + 24, rw = 1024 - rx - 28;
    const inputH = 58, inputY = bottom - inputH;
    const confirmH = tk.pending ? 150 : 0;
    const logBottom = inputY - 12 - confirmH;
    g.save(); g.beginPath(); g.rect(rx, top, rw, logBottom - top); g.clip();
    // lay the bubbles out from the bottom up
    const items = tk.log.slice(-30).map((m) => ({ ...m }));
    if (tk.busy) items.push({ who: 'them', text: tk.stream || '…', live: true });
    g.font = '400 20px Archivo, sans-serif';
    let total = 0;
    for (const m of items) {
      const mine = m.who === 'me', sys = m.who === 'sys';
      g.font = sys ? 'italic 400 17px Archivo, sans-serif' : '400 20px Archivo, sans-serif';
      m.lines = wrapText(g, m.text, rw * (sys ? 0.92 : 0.74) - 32);
      m.h = m.lines.length * (sys ? 24 : 28) + (sys ? 14 : 24) + (mine || sys ? 0 : 22);
      m.mine = mine; m.sys = sys;
      total += m.h + 12;
    }
    tk.maxScroll = Math.max(0, total - (logBottom - top));
    tk.scroll = clamp(tk.scroll || 0, 0, tk.maxScroll);
    let by = logBottom - total + tk.scroll + 12;
    if (!items.length) {
      g.fillStyle = '#5f8a74'; g.font = 'italic 400 19px Archivo, sans-serif'; g.textAlign = 'center';
      const hint = L.talk ? `Say something to ${p.worker}. Ask about the project, or tell them what to change.`
        : L.orders ? `Type an order for ${p.worker}. You will see it before it goes out.`
          : 'Open this office inside Claude to talk to the floor.';
      wrapText(g, hint, rw - 80).forEach((ln, i) => g.fillText(ln, rx + rw / 2, (top + logBottom) / 2 + i * 26));
      g.textAlign = 'left';
    }
    for (const m of items) {
      if (by + m.h > top - 40) {
        const bwid = Math.min(rw * (m.sys ? 0.92 : 0.74), Math.max(...m.lines.map((ln) => { g.font = m.sys ? 'italic 400 17px Archivo, sans-serif' : '400 20px Archivo, sans-serif'; return g.measureText(ln).width; }), m.mine || m.sys ? 0 : 90) + 32);
        const bx = m.mine ? rx + rw - bwid : m.sys ? rx + (rw - bwid) / 2 : rx;
        rrect(g, bx, by, bwid, m.h, 12);
        g.fillStyle = m.mine ? acc : m.sys ? '#0f1d17' : '#e9eee7'; g.fill();
        if (m.sys) { g.strokeStyle = '#2c4a3b'; g.lineWidth = 1.5; g.stroke(); }
        let ty = by + 12;
        g.textBaseline = 'top';
        if (!m.mine && !m.sys) {
          g.fillStyle = '#5d6b62'; g.font = '700 15px "Archivo Narrow", sans-serif'; g.fillText(p.worker.toUpperCase(), bx + 16, ty); ty += 22;
        }
        g.fillStyle = m.mine ? '#0b0d0c' : m.sys ? '#9fc3b0' : '#1a1f1c';
        g.font = m.sys ? 'italic 400 17px Archivo, sans-serif' : '400 20px Archivo, sans-serif';
        if (m.sys) g.textAlign = 'center';
        for (const ln of m.lines) { g.fillText(ln, m.sys ? bx + bwid / 2 : bx + 16, ty); ty += m.sys ? 24 : 28; }
        g.textAlign = 'left'; g.textBaseline = 'middle';
      }
      by += m.h + 12;
    }
    g.restore();
    // the order waiting for your OK
    if (tk.pending) {
      const cy = inputY - 12 - confirmH + 6, ch = confirmH - 12;
      rrect(g, rx, cy, rw, ch, 12); g.fillStyle = '#14261d'; g.fill();
      g.strokeStyle = acc; g.lineWidth = 3; g.stroke();
      g.fillStyle = acc; g.font = '700 17px "Archivo Narrow", sans-serif'; g.fillText(`ORDER FOR ${p.worker.toUpperCase()}`, rx + 18, cy + 22);
      g.fillStyle = '#eef7f1'; g.font = '400 18px Archivo, sans-serif'; g.textBaseline = 'top';
      const ls = wrapText(g, tk.pending, rw - 36);
      ls.slice(0, 2).forEach((ln, i) => g.fillText(i === 1 && ls.length > 2 ? ln.slice(0, -3) + '…' : ln, rx + 18, cy + 38 + i * 24));
      g.textBaseline = 'middle';
      g.font = '700 18px "Archivo Narrow", sans-serif';
      this.button('yes', tk.sending ? 'SENDING…' : 'PUT TO WORK  (Y)', rx + 18, cy + ch - 50, 230, 40, true, `Send ${p.worker} to work on this`);
      this.button('no', 'NOT YET  (N)', rx + 260, cy + ch - 50, 160, 40, false, 'Drop this order');
    }
    // the line you type on
    rrect(g, rx, inputY, rw, inputH, 10);
    g.fillStyle = '#0b1712'; g.fill();
    g.strokeStyle = tk.focus ? acc : '#2c4a3b'; g.lineWidth = 2; g.stroke();
    g.font = '400 21px Archivo, sans-serif';
    const caret = tk.focus && this.blink ? '▏' : ' ';
    if (tk.typing) {
      let text = tk.typing;
      while (g.measureText(text).width > rw - 160 && text.length > 1) text = text.slice(1);
      g.fillStyle = '#eef7f1'; g.fillText((text !== tk.typing ? '…' : '') + text + caret, rx + 18, inputY + inputH / 2 + 1);
    } else {
      g.fillStyle = '#5f8a74';
      g.fillText(tk.busy ? `${p.worker} is typing…` : (tk.focus ? caret : '') + (touch ? 'Tap here to type' : `Type to ${p.worker}…`), rx + 18, inputY + inputH / 2 + 1);
    }
    g.font = '700 17px "Archivo Narrow", sans-serif';
    this.button('send', 'SEND ⏎', rx + rw - 110, inputY + 9, 96, inputH - 18, !!tk.typing, 'Send');
    this.btns.push({ id: 'say', x: rx, y: inputY, w: rw - 120, h: inputH, title: 'Type here' });
  }
}

// the conversation at each desk survives a reload
function loadTalk(p) {
  let log = [];
  try { log = JSON.parse(localStorage.getItem('b7.talk.' + p.id) || '[]'); } catch (e) { /* ignore */ }
  return { log: Array.isArray(log) ? log.slice(-40) : [], typing: '', busy: false, stream: '', pending: null, sending: false, scroll: 0, maxScroll: 0, focus: false };
}
function saveTalk(p, tk) {
  try { localStorage.setItem('b7.talk.' + p.id, JSON.stringify(tk.log.slice(-40))); } catch (e) { /* full */ }
}
function ago(when) {
  const ms = Date.now() - (typeof when === 'number' ? when : Date.parse(when || 0));
  if (!isFinite(ms) || ms < 0) return 'just now';
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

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
  chirp() { tone(1568, 0.08, 0.05, 'square'); tone(2093, 0.12, 0.05, 'square', 0.1); },
  grant() { tone(880, 0.25, 0.07); tone(1318.5, 0.5, 0.07, 'sine', 0.16); },
  deny() { tone(196, 0.16, 0.08, 'square'); tone(196, 0.22, 0.08, 'square', 0.22); },
  tick() { tone(2600, 0.025, 0.012, 'square'); },
  thunk() {
    if (!A.ctx) return;
    tone(70, 0.5, 0.35, 'sine');
    noiseHit(0.25, 300, 0.4);
  },
  // the vault: a crisp tick at every number, louder on the tens
  dialTick(major) {
    if (!A.ctx) return;
    noiseHit(0.02, major ? 5200 : 7400, major ? 0.09 : 0.055);
    tone(major ? 2200 : 3200, 0.02, major ? 0.022 : 0.012, 'square');
  },
  // a wheel inside the lock being picked up: a soft, deep clunk
  pickup() {
    if (!A.ctx) return;
    tone(132, 0.16, 0.11, 'triangle');
    noiseHit(0.07, 900, 0.14);
  },
  ratchet(sec) {
    if (!A.ctx) return;
    const n = Math.max(3, Math.round(sec * 13));
    for (let i = 0; i < n; i++) {
      setTimeout(() => { noiseHit(0.035, 2600, 0.09); tone(380 + Math.random() * 60, 0.035, 0.03, 'square'); }, (i * sec * 1000) / n);
    }
  },
  bolt() {
    if (!A.ctx) return;
    noiseHit(0.1, 3200, 0.18);
    tone(230, 0.14, 0.08, 'triangle');
    tone(1250, 0.05, 0.02, 'square', 0.012);
  },
  clank(k) {
    if (!A.ctx) return;
    noiseHit(0.3 * k + 0.05, 1600, 0.35 * k);
    tone(98, 0.35 * k + 0.05, 0.12 * k, 'square');
    tone(147, 0.25 * k + 0.05, 0.05 * k, 'sawtooth');
  },
  // the door: a deep rumble, a groaning hinge, and a thud when it comes to rest
  swing(sec) {
    if (!A.ctx) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(34, t); o.frequency.linearRampToValueAtTime(46, t + sec);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.6);
    g.gain.linearRampToValueAtTime(0.1, t + sec - 0.5); g.gain.linearRampToValueAtTime(0.0001, t + sec);
    o.connect(lp).connect(g).connect(A.master); o.start(t); o.stop(t + sec + 0.1);
    const s = ctx.createOscillator(); s.type = 'triangle';
    s.frequency.setValueAtTime(300, t); s.frequency.linearRampToValueAtTime(236, t + sec * 0.6); s.frequency.linearRampToValueAtTime(268, t + sec);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 290; bp.Q.value = 5;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.03, t + 0.9); sg.gain.linearRampToValueAtTime(0.0001, t + sec * 0.9);
    s.connect(bp).connect(sg).connect(A.master); s.start(t); s.stop(t + sec);
    const n = ctx.createBufferSource(); n.buffer = A.brown; n.loop = true;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.5, t + 0.5); ng.gain.linearRampToValueAtTime(0.0001, t + sec);
    n.connect(ng).connect(A.master); n.start(t); n.stop(t + sec + 0.1);
    setTimeout(() => this.thunk(), sec * 1000 - 60);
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

/* ------------------------------------------------------------------ the player */

const BASE_FOV = touch ? 70 : 62;
const player = { pos: new THREE.Vector3(), yaw: Math.PI, pitch: 0 };
const START_FOV = 46;
// a screen taller than it is wide (a phone held upright) gets a taller view, so it still sees
// as much across as a square screen would
function fitFov(v) {
  if (camera.aspect >= 1) return v;
  const t = Math.tan(THREE.MathUtils.degToRad(v) / 2) / camera.aspect;
  return Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(t)));
}
function startView() {
  lobby.updateMatrixWorld(true);
  const pos = readerL.front(touch ? 1.0 : 0.9, -0.02);
  const look = readerL.center();
  look.x -= 0.06; look.y -= 0.035;
  return { pos, look };
}
{
  const v = startView();
  player.pos.copy(v.pos);
  const a = lookAngles(v.pos, v.look);
  player.yaw = a.yaw; player.pitch = a.pitch;
}
let mode = 'start'; // start, free, scan, dial, pull, granted, remember, ride, tween, seated, confirmOut, out
let tween = null;
let focusBase = null; // the view you are locked to at a reader or a monitor, with a little room to look around
const lookOff = { y: 0, p: 0 };
let fovTarget = START_FOV;
let walkPhase = 0, stepCount = 0;
let shake = 0, jolt = 0;
let unlocked = false;
let current = null;
let activeReader = null;
const vel = new THREE.Vector2();
const keys = new Set();
const stick = { x: 0, y: 0 };

function lookAngles(from, to) {
  const d = to.clone().sub(from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
}
function flyTo(pos, look, dur, done) {
  const a = lookAngles(pos, look);
  tween = { t: 0, dur: reduced ? Math.min(dur, 0.35) : dur, from: player.pos.clone(), to: pos.clone(), y0: player.yaw, dy: wrapAngle(a.yaw - player.yaw), p0: player.pitch, p1: a.pitch, done };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (ok) => new Promise((r) => { const f = () => (ok() ? r() : setTimeout(f, 50)); f(); });

// where you can stand: the lobby (around the reception desk and plants), the doorway when the
// doors are open, the car, and the office floor (around the pods)
const R = { lobby: [-4.1, 4.1, -8.6, -0.42], door: [-0.36, 0.36, -0.7, 0.5], car: [-0.72, 0.72, 0.25, 1.92] };
const inR = (r, x, z) => x > r[0] && x < r[1] && z > r[2] && z < r[3];
function walkable(x, z) {
  if (inR(R.car, x, z)) return true;
  if (inR(R.door, x, z)) return doorOpen > 0.75 && vaultDoor.open >= 1;
  if (!office.visible) {
    if (!inR(R.lobby, x, z)) return false;
    if (Math.abs(x) < 1.62 && Math.abs(z + 5.6) < 0.67) return false;
    for (const px of [-3.6, 3.6]) if (Math.hypot(x - px, z + 2.4) < 0.62) return false;
    return true;
  }
  if (!inR(ROOM, x, z)) return false;
  for (const c of podCenters) if (Math.abs(x - c.x) < 1.9 && Math.abs(z - c.y) < 1.75) return false;
  return true;
}
function move(dx, dz) {
  const p = player.pos;
  if (walkable(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return; }
  if (walkable(p.x + dx, p.z)) { p.x += dx; vel.y *= 0.5; return; }
  if (walkable(p.x, p.z + dz)) { p.z += dz; vel.x *= 0.5; return; }
  vel.set(0, 0);
}
function footstep() {
  if (!A.ctx || !A.on) return;
  const hard = !office.visible && player.pos.z < -0.42;
  if (hard) { noiseHit(0.05, 3200, 0.035); tone(160 + Math.random() * 30, 0.05, 0.03); } else noiseHit(0.09, 380 + Math.random() * 120, 0.08);
}

/* ------------------------------------------------------------------ what you are looking at */

const ray = new THREE.Raycaster();
ray.layers.enable(1);
const ndc = new THREE.Vector2();
function castFrom(nx, ny, objs, far) {
  ndc.set(nx, ny);
  ray.setFromCamera(ndc, camera);
  ray.far = far;
  return ray.intersectObjects(objs, false)[0] || null;
}
function findTarget(nx, ny) {
  if (mode !== 'free') return null;
  const objs = office.visible ? (readerB ? [readerB.hit, ...hitboxes] : hitboxes) : [readerL.hit];
  ndc.set(nx, ny);
  ray.setFromCamera(ndc, camera);
  ray.far = 3.6;
  const hits = ray.intersectObjects(objs, false);
  const h = hits[0];
  if (!h) return null;
  const rd = h.object.userData.reader;
  if (rd) return h.distance < 2.4 ? { reader: rd } : null;
  // the worker sits inside the desk's box: looking at them means talking to them
  const w = hits.find((x) => x.object.userData.talk);
  if (w && w.distance < h.distance + 1.3) return { rec: w.object.userData.rec, talk: true };
  return { rec: h.object.userData.rec, talk: false };
}
function screenBtn(nx, ny) {
  if (!current || !current.file) return null;
  const h = castFrom(nx, ny, [current.scrMesh], 3);
  return h ? current.file.btnAt(h.uv) : null;
}
function readerBtn(rd, nx, ny) {
  const h = castFrom(nx, ny, [rd.lcd], 3);
  return h ? rd.btnAt(h.uv) : -1;
}

/* ------------------------------------------------------------------ on-screen words, kept to a minimum */

const reticle = $('reticle'), promptEl = $('prompt');
let promptKey = '';
const KEYCAP = (k) => (touch || !k ? '' : `<kbd>${k}</kbd>`);
function setPrompt(title, action, key = 'E') {
  const k = title + '|' + action;
  if (k === promptKey) return;
  promptKey = k;
  reticle.classList.toggle('hot', !!(title || action));
  promptEl.classList.toggle('on', !!(title || action));
  if (!title && !action) return;
  $('promptTitle').textContent = title;
  $('promptAct').innerHTML = action ? `${KEYCAP(key)}${action.replace(/[<>&]/g, '')}` : '';
}
let toastTimer = 0;
function toast(text, ms = 2200) {
  const el = $('toast');
  clearTimeout(toastTimer);
  el.textContent = text;
  el.classList.add('on');
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}
function setSound(on) {
  A.on = on;
  if (A.ctx) ramp(A.master.gain, on ? 0.9 : 0, 0.3);
}

/* ------------------------------------------------------------------ the reader: badge, code, door */

let vaultOk = false;
V.ready.then(() => {
  vaultOk = true;
  drawCard(V.badge());
}).catch(() => {
  readerL.show('READER OFFLINE', 'VAULT NOT FOUND');
  readerL.led('deny');
});
if (!V.cryptoOk()) { readerL.show('READER ERROR', 'OPEN OVER HTTPS'); readerL.led('deny'); }

function focusOn(rd, then) {
  focusBase = null;
  activeReader = rd;
  const pos = rd.front(touch ? 0.62 : 0.56, touch ? 0.08 : 0.05);
  const look = rd.center();
  if (touch) look.y += 0.04;
  fovTarget = 46;
  flyTo(pos, look, 0.75, () => {
    focusBase = { yaw: player.yaw, pitch: player.pitch, ry: 0.22, rp: 0.16 };
    lookOff.y = lookOff.p = 0;
    then && then();
  });
}
function toStart(after) {
  focusBase = null;
  activeReader = null;
  fovTarget = START_FOV;
  badgePose = 'door';
  mode = 'tween';
  const v = startView();
  flyTo(v.pos, v.look, 0.8, () => { mode = 'start'; document.body.classList.remove('started'); after && after(); });
}
function leaveFocus(after) {
  if (!office.visible) { toStart(after); return; }
  const rd = activeReader;
  focusBase = null;
  fovTarget = BASE_FOV;
  mode = 'tween';
  const pos = rd.front(1.15, 0.3);
  pos.y = 1.6;
  const look = office.visible ? new THREE.Vector3(pos.x - 1.2, 1.4, pos.z - 4) : new THREE.Vector3(0, 1.3, 0.6);
  flyTo(pos, look, 0.9, () => { mode = 'free'; after && after(); });
  activeReader = null;
}
function who() {
  const b = V.badge();
  return `${String(b.name || 'STAFF').toUpperCase()}${b.number ? ' · ' + b.number : ''}`;
}

async function scan(rd) {
  mode = 'scan';
  badgePose = 'pad';
  padReader = rd;
  focusOn(rd);
  await wait(reduced ? 150 : 520);
  sfx.beep();
  rd.led('busy');
  rd.reading = 1;
  rd.show('READING BADGE', '· · ·');
  await wait(reduced ? 250 : 1050);
  rd.reading = 0;
  if (rd === readerB) return confirmOut();
  if (!vaultOk || !V.cryptoOk()) {
    sfx.deny(); rd.led('deny');
    rd.show(vaultOk ? 'READER ERROR' : 'READER OFFLINE', vaultOk ? 'OPEN OVER HTTPS' : 'VAULT NOT FOUND');
    badgePose = 'hand';
    await wait(1800);
    return leaveFocus();
  }
  sfx.chirp();
  if (V.hasSaved()) {
    rd.show(who(), 'TIME LOCK OPEN');
    let data = null;
    try { data = await V.unlockSaved(); } catch (e) { /* the saved key no longer fits: dial the combination */ }
    if (data) {
      await wait(400);
      await new Promise((r) => toDial(r));
      mode = 'granted';
      await ghostSpin();
      await unseal();
      return grant(data, false);
    }
  }
  badgePose = 'low';
  startDial();
}

async function grant(data, ask) {
  mode = 'granted';
  unlocked = true;
  const b = V.badge();
  readerL.led('ok');
  sfx.grant();
  readerL.show(`WELCOME BACK, ${String(b.name || 'STAFF').toUpperCase()}`, `CLOCKED IN ${nowText()}`);
  badgePose = 'low';
  await wait(80);
  buildOffice(data.projects || []);
  Staff.init();
  await wait(reduced ? 400 : 1500);
  if (ask) {
    mode = 'remember';
    readerL.show('STAY CLOCKED IN HERE?', '', { btns: ['YES', 'NO'] });
    return;
  }
  openElevator();
}
function chooseRemember(yes) {
  if (mode !== 'remember') return;
  lock();
  if (yes) V.remember();
  sfx.beep();
  readerL.show(yes ? 'THIS TERMINAL' : 'CODE NEEDED', yes ? 'WILL REMEMBER YOU' : 'ON EVERY VISIT');
  openElevator();
}
// clocked in: turn to the doors, they open, and you glide into the car
async function openElevator() {
  mode = 'tween';
  badgePose = 'low';
  focusBase = null;
  activeReader = null;
  fovTarget = BASE_FOV;
  await wait(350);
  await swingOpen();
  callMat.color.setRGB(1.6, 1.15, 0.5);
  flyTo(new THREE.Vector3(0.42, 1.6, -1.15), new THREE.Vector3(0, 1.35, 0.6), reduced ? 0.4 : 1.3);
  await wait(reduced ? 300 : 800);
  sfx.ding();
  await wait(500);
  doorTarget = 1;
  sfx.doors(2.2);
  setTimeout(() => readerL.show(`CLOCKED IN ${nowText()}`, 'GOING DOWN'), 600);
  await until(() => doorOpen >= 0.85);
  ride();
}

/* ------------------------------------------------------------------ clocking out on B7 */

function confirmOut() {
  sfx.chirp();
  mode = 'confirmOut';
  badgePose = 'low';
  readerB.led('wait');
  readerB.show('CLOCK OUT NOW?', '', { btns: ['YES', 'NO'] });
}
function chooseOut(yes) {
  if (mode !== 'confirmOut') return;
  if (!yes) {
    sfx.beep();
    readerB.led('ok');
    readerB.show('HAVE A GOOD SHIFT', '');
    setTimeout(() => readerB.show('CLOCKED IN', 'PRESENT BADGE TO LEAVE'), 2600);
    leaveFocus();
    return;
  }
  mode = 'out';
  V.forget();
  sfx.grant();
  readerB.led('ok');
  readerB.show(`CLOCKED OUT ${nowText()}`, 'SEE YOU TOMORROW');
  if (A.ctx) ramp(A.master.gain, 0, 2.2);
  setTimeout(() => $('fade').classList.add('on'), 1500);
  setTimeout(() => {
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  }, 2900);
}

/* ------------------------------------------------------------------ the ride down */

let rideToken = 0;
function arriveOffice() {
  scene.fog = new THREE.Fog(0xdfe3dc, 16, 46);
  lobby.visible = false;
  office.visible = true;
  floorShown = 'B7'; floorArrow = '';
  drawIndicator();
  lit = 7; drawButtons();
}
async function ride() {
  const my = ++rideToken;
  const alive = () => my === rideToken;
  mode = 'ride';
  badgePose = 'low';
  vel.set(0, 0);
  flyTo(new THREE.Vector3(0, 1.6, 1.45), new THREE.Vector3(0, 1.55, -3), 1.4);
  await wait(1000); if (!alive()) return;
  lit = 7; drawButtons(); sfx.beep();
  setMsg('GOING DOWN · SUBLEVEL B7');
  toast(touch ? 'Tap twice to skip the ride' : 'Space skips the ride', 3000);
  await wait(700); if (!alive()) return;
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
    if (i === 2) setMsg('YOUR WORK IS IMPORTANT');
    if (i === 4) { setMsg('IT IS NEVER FINISHED'); flicker = 0.6; }
    if (i === 6) setMsg('NOW ARRIVING · SUBLEVEL B7');
  }
  if (A.ctx) { ramp(A.lift.gain, 0, 1.2); A.liftSaw.frequency.linearRampToValueAtTime(30, A.ctx.currentTime + 1.2); }
  shake = 0.35;
  await wait(1100); if (!alive()) return;
  shake = 0;
  floorArrow = ''; drawIndicator();
  sfx.ding();
  setMsg('B7 · DEPARTMENT OF ONGOING PROJECTS');
  await wait(900); if (!alive()) return;
  doorTarget = 1; sfx.doors(2.4);
  if (A.ctx) { ramp(A.office.gain, 1, 2.4); A.muffle.frequency.setTargetAtTime(16000, A.ctx.currentTime + 0.3, 0.8); }
  await until(() => doorOpen >= 0.6); if (!alive()) return;
  arrived();
}
function skipRide() {
  if (mode !== 'ride') return;
  rideToken++;
  tween = null;
  arriveOffice();
  doorOpen = doorTarget = 1;
  placeDoors();
  shake = 0;
  setMsg('B7 · DEPARTMENT OF ONGOING PROJECTS');
  player.pos.set(0, 1.6, 1.0);
  const a = lookAngles(player.pos, new THREE.Vector3(0, 1.4, -5));
  player.yaw = a.yaw; player.pitch = a.pitch;
  if (A.ctx) {
    ramp(A.lobby.gain, 0, 0.3); ramp(A.lift.gain, 0, 0.3); ramp(A.office.gain, 1, 1);
    A.muffle.frequency.setTargetAtTime(16000, A.ctx.currentTime, 0.2);
  }
  arrived();
}
function arrived() {
  mode = 'free';
  if (canLock && !locked && !dragLook) veil('shift');
  else toast(touch ? 'Left thumb walks, right thumb looks, tap to use' : 'WASD to walk · mouse to look · E to use', 4200);
  const rec = deskFromHash();
  if (rec) sitAt(rec);
}

/* ------------------------------------------------------------------ desks */

function seatView(rec) {
  rec.d.updateWorldMatrix(true, false);
  return { pos: rec.d.localToWorld(new THREE.Vector3(0, 1.13, 0.5)), look: rec.d.localToWorld(new THREE.Vector3(0, 0.985, 0.02)) };
}
function standView(rec) {
  rec.d.updateWorldMatrix(true, false);
  for (const d of [2.2, 2.6, 1.9, 3.0]) {
    const pos = rec.d.localToWorld(new THREE.Vector3(0, 0, d));
    if (walkable(pos.x, pos.z)) {
      pos.y = 1.6;
      return { pos, look: rec.d.localToWorld(new THREE.Vector3(0, 0.95, 0)) };
    }
  }
  const pos = rec.d.localToWorld(new THREE.Vector3(0, 0, 2.2));
  pos.x = clamp(pos.x, ROOM[0], ROOM[1]); pos.z = clamp(pos.z, ROOM[2], ROOM[3]); pos.y = 1.6;
  return { pos, look: rec.d.localToWorld(new THREE.Vector3(0, 0.95, 0)) };
}
function showFile(rec) {
  rec.file = rec.file || new FileView(rec);
  rec.file.open(clock.elapsedTime);
  rec.file.scroll = 0;
  rec.scrMat.map = rec.file.tex;
  rec.scrMat.color.setScalar(1.0);
  rec.glassMesh.visible = false;
}
function releaseDesk(rec) {
  rec.asideT = 0;
  if (rec.file && rec.file.tab === 'talk') { rec.file.tab = 'file'; rec.file.talk.focus = false; sayInput.blur(); }
  rec.scrMat.map = rec.screen.tex;
  rec.scrMat.color.setScalar(rec.p ? 1.45 : 1);
  rec.glassMesh.visible = true;
  if (rec.file) rec.file.setHover(null);
}
function sitAt(rec, tab = 'file') {
  if (!rec) return;
  if (current && current !== rec) releaseDesk(current);
  current = rec;
  rec.asideT = 1;
  mode = 'tween';
  focusBase = null;
  fovTarget = 44;
  const v = seatView(rec);
  const done = () => {
    mode = 'seated';
    focusBase = { yaw: player.yaw, pitch: player.pitch, ry: 0.42, rp: 0.3 };
    lookOff.y = lookOff.p = 0;
    showFile(rec);
    if (tab === 'talk' && rec.p) setTab('talk');
  };
  const dist = player.pos.distanceTo(v.pos);
  if (dist > 2.4) {
    // walk over at head height, then sit
    const s = standView(rec);
    flyTo(s.pos, v.look, clamp(player.pos.distanceTo(s.pos) / 3.4, 0.7, 3.2), () => flyTo(v.pos, v.look, 0.9, done));
  } else flyTo(v.pos, v.look, 0.95, done);
  if (rec.p) history.replaceState(null, '', '#' + rec.p.id);
}
function standUp() {
  if (!current) return;
  const rec = current;
  releaseDesk(rec);
  current = null;
  history.replaceState(null, '', location.pathname + location.search);
  focusBase = null;
  fovTarget = BASE_FOV;
  const s = standView(rec);
  mode = 'tween';
  flyTo(s.pos, s.look.clone().setY(1.2), 0.85, () => { mode = 'free'; });
}
function deskList() { return projectDesks.concat(vacantDesks.slice(0, 1)); }
function stepDesk(dir) {
  const list = deskList();
  const i = list.indexOf(current);
  sitAt(list[(i + dir + list.length) % list.length]);
}
let linkAt = 0;
function act(id) {
  if (!current || !current.file) return;
  const f = current.file, t = clock.elapsedTime;
  sfx.tick();
  if (id === 'prevShot') f.shotBy(-1, t);
  else if (id === 'nextShot') f.shotBy(1, t);
  else if (id === 'prevDesk') stepDesk(-1);
  else if (id === 'nextDesk') stepDesk(1);
  else if (id === 'stand') standUp();
  else if (id === 'tab:file' || id === 'tab:talk') setTab(id.slice(4));
  else if (id === 'yes') putToWork();
  else if (id === 'no') dropOrder();
  else if (id === 'night') toggleNight();
  else if (id === 'refresh') { Staff.refresh(); toast('Checking the rota…'); }
  else if (id === 'send') sendSay();
  else if (id === 'say') sayInput.focus({ preventScroll: true });
  else if (id === 'session') {
    const url = Staff.shift(f.p).session;
    if (url) { linkAt = performance.now(); window.open(url, '_blank', 'noopener'); }
  } else if (id.startsWith('link:')) {
    const l = (f.p.links || []).filter((x) => /^https?:\/\//.test(x.url))[Number(id.slice(5))];
    if (l) { linkAt = performance.now(); window.open(l.url, '_blank', 'noopener'); }
  }
}
function deskFromHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  return id ? projectDesks.find((r) => r.p.id === id) : null;
}

/* ------------------------------------------------------------------ talking to the person at the desk */

const sayInput = $('say');
function talkOf() { return current && current.p && current.file && current.file.talk ? current.file : null; }
function setTab(tab) {
  const f = current && current.file;
  if (!f || !current.p) return;
  if (f.tab !== tab) sfx.tick();
  f.tab = tab;
  f.dirty = true;
  if (tab === 'talk') {
    Staff.refresh();
    sayInput.value = f.talk.typing;
    if (!touch) sayInput.focus({ preventScroll: true });
  } else {
    f.talk.focus = false;
    sayInput.blur();
  }
}
sayInput.addEventListener('focus', () => { const f = talkOf(); if (f) { f.talk.focus = true; f.dirty = true; } });
sayInput.addEventListener('blur', () => {
  const f = talkOf();
  if (!f) return;
  f.talk.focus = false; f.dirty = true;
  // typing keeps going to the screen while you sit at the TALK tab
  if (!touch) setTimeout(() => { const g = talkOf(); if (g && g.tab === 'talk' && mode === 'seated' && document.hasFocus()) sayInput.focus({ preventScroll: true }); }, 0);
});
sayInput.addEventListener('input', () => {
  const f = talkOf();
  if (!f || f.tab !== 'talk') { sayInput.value = ''; return; }
  f.talk.typing = sayInput.value.slice(0, 600);
  f.dirty = true;
  if (A.ctx && A.on) keyClick(0.12, 0);
});
sayInput.addEventListener('keydown', (e) => {
  const f = talkOf();
  if (!f) return;
  const tk = f.talk;
  if (e.key === 'Enter') { e.preventDefault(); sendSay(); return; }
  if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); setTab('file'); return; }
  if (e.key === 'PageUp' || e.key === 'ArrowUp') { if (!sayInput.value) { e.preventDefault(); f.scrollBy(80); } return; }
  if (e.key === 'PageDown' || e.key === 'ArrowDown') { if (!sayInput.value) { e.preventDefault(); f.scrollBy(-80); } return; }
  if (tk.pending && !sayInput.value && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); putToWork(); return; }
  if (tk.pending && !sayInput.value && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); dropOrder(); return; }
});

function sysLine(f, text) {
  f.talk.log.push({ who: 'sys', text });
  saveTalk(f.p, f.talk);
  f.talk.scroll = 0;
  f.dirty = true;
}
async function sendSay() {
  const f = talkOf();
  if (!f) return;
  const tk = f.talk, p = f.p;
  const text = sayInput.value.trim();
  if (!text || tk.busy) return;
  sayInput.value = ''; tk.typing = '';
  tk.log.push({ who: 'me', text });
  tk.scroll = 0;
  saveTalk(p, tk);
  sfx.beep();
  f.dirty = true;
  const L = Staff.lines();
  if (!L.talk) {
    if (L.orders) { tk.pending = text; sysLine(f, `${p.worker} cannot chat from here, but this can go out as an order.`); } else sysLine(f, 'The phone lines are down. Open this office inside Claude to talk to the floor.');
    return;
  }
  tk.busy = true; tk.stream = '';
  const rec = current;
  rec.talking = 1;
  let n = 0;
  try {
    const reply = await Staff.talk(p, tk.log,
      (txt) => { tk.stream = txt; f.dirty = true; if (++n % 3 === 0 && A.ctx && A.on) keyClick(0.08, -0.2); },
      (order) => { if (order) { tk.pending = order; sfx.chirp(); } f.dirty = true; });
    const said = String(reply || tk.stream || '').trim();
    if (said && said !== 'Thinking...') tk.log.push({ who: 'them', text: said });
  } catch (e) {
    const code = e && e.code;
    if (code === 'rate_limited') sysLine(f, `${p.worker} needs a minute. Try again shortly.`);
    else if (code === 'not_granted' || (e && e.message === 'nosample')) {
      if (L.orders) { tk.pending = text; sysLine(f, `${p.worker} cannot chat from here, but this can go out as an order.`); } else sysLine(f, 'Talking needs your OK for Claude on this page.');
    } else sysLine(f, 'The line crackled. Say that again?');
  } finally {
    tk.busy = false; tk.stream = '';
    rec.talking = 0;
    saveTalk(p, tk);
    f.dirty = true;
  }
}
async function putToWork() {
  const f = talkOf();
  if (!f || !f.talk.pending || f.talk.sending) return;
  const tk = f.talk, p = f.p, order = tk.pending;
  tk.sending = true; f.dirty = true;
  try {
    await Staff.give(p, order);
    tk.pending = null;
    sfx.grant();
    sysLine(f, `Order sent ${nowText()}. ${p.worker} is starting a shift: a cloud session that works on it and pushes to the project's branch.`);
    current.burstUntil = clock.elapsedTime + 8;
  } catch (e) {
    sfx.deny();
    sysLine(f, `It did not go out: ${(e && e.message) || 'unknown trouble'}. The order is still here.`);
  } finally {
    tk.sending = false; f.dirty = true;
  }
}
function dropOrder() {
  const f = talkOf();
  if (!f || !f.talk.pending) return;
  f.talk.pending = null;
  sysLine(f, 'Order dropped.');
}
async function toggleNight() {
  const f = talkOf();
  if (!f) return;
  const p = f.p, on = !Staff.shift(p).night;
  try {
    await Staff.setNight(p, on, Math.max(0, PROJECTS.indexOf(p)));
    sysLine(f, on ? `Night shift on. ${p.worker} will make one small improvement every night, around 2 to 7 am UTC.` : 'Night shift off.');
  } catch (e) {
    sysLine(f, `Could not change the night shift: ${(e && e.message) || 'unknown trouble'}.`);
  }
}

// workers on a real shift type faster, and their monitor says what they are on
function applyShifts() {
  for (const rec of projectDesks) {
    const s = Staff.shift(rec.p);
    const last = Staff.orders(rec.p)[0];
    rec.working = s.working;
    rec.screen.banner = s.working ? `ON SHIFT · ${last && Date.now() - last.at < 4 * 3600e3 ? last.text : 'NIGHT SHIFT'}` : '';
    rec.screen.dirty = true;
    if (rec.file) rec.file.dirty = true;
  }
}
Staff.onChange(applyShifts);
setInterval(() => { if (unlocked && office.visible && !document.hidden) Staff.refresh(); }, 60000);

/* ------------------------------------------------------------------ using things */

function use(nx = 0, ny = 0) {
  if (mode === 'free') {
    const t = findTarget(nx, ny);
    if (!t) return;
    if (t.reader === readerL) {
      if (!unlocked) scan(readerL);
      else { sfx.beep(); readerL.show(`CLOCKED IN ${nowText()}`, 'ELEVATOR IS WAITING'); }
    } else if (t.reader && t.reader === readerB) scan(readerB);
    else if (t.rec) sitAt(t.rec, t.talk ? 'talk' : 'file');
  } else if (mode === 'remember' || mode === 'confirmOut') {
    const i = readerBtn(activeReader, nx, ny);
    if (i < 0) return;
    if (mode === 'remember') chooseRemember(i === 0); else chooseOut(i === 0);
  } else if (mode === 'seated') {
    const id = screenBtn(nx, ny);
    if (id) act(id);
  }
}
// the Escape key, or losing the mouse: step back out of whatever you are doing
function backOut() {
  if (mode === 'seated' && current && current.file && current.file.tab === 'talk') setTab('file');
  else if (mode === 'seated') standUp();
  else if (mode === 'dial') leaveDial();
  else if (mode === 'remember') chooseRemember(false);
  else if (mode === 'confirmOut') chooseOut(false);
}

/* ------------------------------------------------------------------ input: mouse, keys and touch */

const canLock = !touch && 'requestPointerLock' in canvas;
let locked = false;
function lock() {
  if (!canLock) return;
  try {
    const p = canvas.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { canvas.requestPointerLock(); } catch (e) { /* ignore */ } });
  } catch (e) { /* ignore */ }
}
function veil(kind) {
  const v = $('veil');
  if (!kind) { v.classList.add('gone'); document.body.classList.add('live'); return; }
  v.classList.remove('gone');
  v.classList.toggle('paused', kind === 'pause');
  document.body.classList.toggle('live', false);
  $('veilGo').textContent = kind === 'pause' ? (touch ? 'Tap to keep working' : 'Click to keep working') : (touch ? 'Tap to start your shift' : 'Click to start your shift');
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) { dragLook = false; document.body.classList.remove('drag'); veil(null); return; }
  keys.clear();
  if (mode === 'out' || mode === 'start' || mode === 'dial' || mode === 'pull' || mode === 'scan' || mode === 'granted' || mode === 'tween' || dragLook) return;
  if (!office.visible) return;
  // a link just opened in a new tab: stay seated
  if (performance.now() - linkAt > 1500) backOut();
  veil('pause');
});
function wake() {
  audioInit();
  if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  setSound(A.on);
}
function begin() {
  wake();
  if (!canLock || dragLook) { if (!touch && !canLock) noLock(); veil(null); return; }
  lock();
  // no answer from the browser: fall back to dragging
  setTimeout(() => { if (!locked && mode !== 'out' && !$('veil').classList.contains('gone')) noLock(); }, 700);
}
$('veil').addEventListener('click', begin);

// pointer lock can be refused (some embedded frames): then hold the button and drag to look
let dragLook = false, drag = null;
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
function noLock() {
  if (dragLook) return;
  dragLook = true;
  document.body.classList.add('drag');
  veil(null);
}
document.addEventListener('pointerlockerror', noLock);
addEventListener('mousemove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  const k = 0.0022 * (camera.fov / BASE_FOV);
  if (locked) turn(e.movementX * k, e.movementY * k);
  else if (drag) {
    drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (drag.moved > 4) turn(e.movementX * k * 1.3, e.movementY * k * 1.3);
  }
});
addEventListener('mouseup', (e) => {
  if (!drag) return;
  const d = drag;
  drag = null;
  canvas.classList.remove('grabbing');
  if (d.moved <= 4) use((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
});
function turn(dx, dy) {
  if (tween) return;
  if (focusBase) {
    lookOff.y = clamp(lookOff.y - dx, -focusBase.ry, focusBase.ry);
    lookOff.p = clamp(lookOff.p - dy, -focusBase.rp, focusBase.rp);
  } else if (mode === 'free' || mode === 'ride') {
    player.yaw -= dx;
    player.pitch = clamp(player.pitch - dy, -1.35, 1.35);
  }
}
canvas.addEventListener('mousedown', (e) => {
  if (touch || e.button !== 0) return;
  if (locked) { use(0, 0); return; }
  if (dragLook) { drag = { moved: 0 }; canvas.classList.add('grabbing'); return; }
  if (mode === 'free' || mode === 'seated' || mode === 'ride' || mode === 'remember' || mode === 'confirmOut') lock();
});
addEventListener('wheel', (e) => {
  if (mode === 'seated' && current && current.file) current.file.scrollBy(e.deltaY * 0.6);
}, { passive: true });

const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
addEventListener('keydown', (e) => {
  if (e.target === sayInput) return;
  if (mode === 'dial' || mode === 'pull') { dialKey(e); return; }
  if (mode === 'start') {
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); startScan(); }
    return;
  }
  if (mode === 'out') return;
  const c = e.code;
  if (MOVE.has(c)) {
    e.preventDefault();
    if (mode === 'seated') {
      if (e.repeat) return;
      const t = clock.elapsedTime, f = current && current.file;
      if (c === 'ArrowLeft' && f) { f.shotBy(-1, t); return; }
      if (c === 'ArrowRight' && f) { f.shotBy(1, t); return; }
      if (c === 'ArrowUp' && f) { f.scrollBy(-90); return; }
      if (c === 'ArrowDown' && f) { f.scrollBy(90); return; }
      if (c.startsWith('Key')) { standUp(); keys.add(c); }
      return;
    }
    if (mode === 'free') keys.add(c);
    return;
  }
  if (e.repeat) return;
  if (c === 'Escape') { backOut(); return; }
  if (c === 'KeyT' && mode === 'seated' && current && current.p) { e.preventDefault(); setTab(current.file.tab === 'talk' ? 'file' : 'talk'); return; }
  if (c === 'KeyM') { setSound(!A.on); toast(A.on ? 'Sound on' : 'Sound off'); return; }
  if (c === 'Space') { e.preventDefault(); if (mode === 'ride') skipRide(); else if (mode === 'free') use(); return; }
  if (c === 'KeyE' || c === 'Enter') {
    e.preventDefault();
    if (mode === 'seated') standUp(); else use();
    return;
  }
  if (c === 'KeyY' || c === 'KeyN') {
    if (mode === 'remember') chooseRemember(c === 'KeyY');
    else if (mode === 'confirmOut') chooseOut(c === 'KeyY');
    return;
  }
  const m = /^Digit([1-9])$/.exec(c);
  if (m && office.visible && (mode === 'free' || mode === 'seated')) {
    const rec = projectDesks[Number(m[1]) - 1];
    if (rec && rec !== current) sitAt(rec);
  }
});

// touch: drag the left part of the screen to walk, drag the right part to look, tap to use
const touches = new Map();
let lastTap = 0;
if (touch) {
  const stickEl = $('stick');
  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'start' || mode === 'dial' || mode === 'pull') return;
    canvas.setPointerCapture(e.pointerId);
    const walk = e.clientX < innerWidth * 0.42 && mode === 'free' && ![...touches.values()].some((t) => t.walk);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0, walk });
    if (walk) {
      stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
      stickEl.hidden = false;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const dx = e.clientX - t.lx, dy = e.clientY - t.ly;
    t.lx = e.clientX; t.ly = e.clientY;
    t.moved = Math.max(t.moved, Math.hypot(e.clientX - t.x, e.clientY - t.y));
    if (t.walk) {
      const ox = e.clientX - t.x, oy = e.clientY - t.y, r = 55;
      const len = Math.min(1, Math.hypot(ox, oy) / r), a = Math.atan2(oy, ox);
      stick.x = Math.cos(a) * len; stick.y = Math.sin(a) * len;
      stickEl.firstElementChild.style.transform = `translate(${stick.x * 30}px, ${stick.y * 30}px)`;
    } else {
      const k = 0.0048 * (camera.fov / BASE_FOV);
      turn(dx * k, dy * k);
    }
  });
  const end = (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    touches.delete(e.pointerId);
    if (t.walk) { stick.x = stick.y = 0; stickEl.hidden = true; }
    if (t.moved < 10 && performance.now() - t.t < 400) {
      const now = performance.now();
      if (mode === 'ride' && now - lastTap < 350) skipRide();
      lastTap = now;
      use((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); stick.x = stick.y = 0; stickEl.hidden = true; });
}

/* ------------------------------------------------------------------ the opening: drag your badge to the reader */

let bdrag = null;
const padNdc = new THREE.Vector3();
function evNdc(e) { return { x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }; }
// the point under the pointer, a little in front of your eyes
function dragTo(n) {
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = 0.24;
  POSE.drag.p.set(n.x * th * camera.aspect * d, n.y * th * d - 0.012, -d);
}
function nearPad(n) {
  readerL.g.updateWorldMatrix(true, false);
  padNdc.copy(readerL.g.localToWorld(tmp.set(0, -0.05, 0.03))).project(camera);
  return Math.hypot((n.x - padNdc.x) * camera.aspect, n.y - padNdc.y) < 0.32;
}
function introHint(text) { const el = $('introHint'); if (el.textContent !== text) el.textContent = text; }
function startScan() {
  if (mode !== 'start') return;
  wake();
  document.body.classList.add('started');
  document.body.classList.remove('carding', 'cardhover');
  readerL.reading = 0;
  // the vault is dialed next with the pointer free; a saved key goes straight down, so take the mouse now
  if (V.hasSaved()) lock();
  scan(readerL);
}
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'start' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  wake();
  const n = evNdc(e);
  const onCard = castFrom(n.x, n.y, [cardFace], 2);
  bdrag = { id: e.pointerId, x: e.clientX, y: e.clientY, card: !!onCard, near: false };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (onCard) {
    badgePose = 'drag';
    dragTo(n);
    document.body.classList.add('carding');
    sfx.tick();
  }
});
canvas.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mode !== 'start') return;
  const n = evNdc(e);
  if (!bdrag) {
    document.body.classList.toggle('cardhover', !touch && !!castFrom(n.x, n.y, [cardFace], 2));
    return;
  }
  if (!bdrag.card || e.pointerId !== bdrag.id) return;
  dragTo(n);
  const near = nearPad(n);
  if (near !== bdrag.near) { bdrag.near = near; if (near) sfx.tick(); introHint(near ? 'Let go to scan' : 'Drag your badge to the reader'); }
  readerL.reading = near ? 0.45 : 0;
});
function endDrag(e, cancel) {
  if (!bdrag || e.pointerId !== bdrag.id) return;
  const b = bdrag;
  bdrag = null;
  document.body.classList.remove('carding');
  readerL.reading = 0;
  if (mode !== 'start') return;
  const n = evNdc(e);
  const moved = Math.hypot(e.clientX - b.x, e.clientY - b.y);
  if (!cancel && (b.card ? b.near || nearPad(n) || moved < 6 : moved < 10 && castFrom(n.x, n.y, [readerL.hit], 4))) { startScan(); return; }
  badgePose = 'door';
  introHint('Drag your badge to the reader');
}
canvas.addEventListener('pointerup', (e) => endDrag(e, false));
canvas.addEventListener('pointercancel', (e) => endDrag(e, true));

/* ------------------------------------------------------------------ dialing the vault */

// The dial reads in whole numbers with a notch at each one. Turning left (counter-clockwise)
// brings bigger numbers to the index. Every change of direction ends a turn, as on a real lock:
//   1. turn left, stop on the first number
//   2. turn right, let the second number pass the index once, stop on it the second time
//   3. turn left, stop on the third number the first time it comes round
//   4. pull the wheel
// The page cannot tell a right number from a wrong one: the three numbers are tried as the key.
const STEP = (Math.PI * 2) / 100;
const dial = { theta: 0, p: 0, shown: 0, drag: null, scroll: 0, lastTick: 0, magV: -1, ghost: false };
const seq = { phase: 'clear', seg: null, nums: [] };
const pad2 = (n) => String(n).padStart(2, '0');
const numAt = (p) => ((p % 100) + 100) % 100;
const turned = () => (seq.seg ? Math.abs(seq.seg.at - seq.seg.from) : 0);

function seqReset() { seq.phase = 'clear'; seq.seg = null; seq.nums = []; dialUI(); }
// the dial changed direction: s is the turn that just ended
function seqTurn(s) {
  const tr = Math.abs(s.at - s.from);
  if (seq.phase === 1 && s.dir > 0) { seq.nums = [numAt(s.at)]; seq.phase = 2; sfx.pickup(); }
  else if (seq.phase === 2 && s.dir < 0) {
    if (tr >= 101 && tr <= 200) { seq.nums.push(numAt(s.at)); seq.phase = 3; sfx.pickup(); } else seq.phase = 'bad';
  } else if (seq.phase === 3 && s.dir > 0) seq.phase = 'bad';
}
function seqStep(p, d) {
  const s = seq.seg;
  if (!s || s.dir !== d) {
    if (s) seqTurn(s);
    seq.seg = { dir: d, from: p - d, at: p };
  } else s.at = p;
  const tr = turned();
  // any turn to the left after a muddle starts over at step 1
  if (d > 0 && (seq.phase === 'clear' || seq.phase === 'bad')) { seq.phase = 1; seq.nums = []; }
  // past the third number and on round again: that is a fresh first turn
  if (seq.phase === 3 && d > 0 && tr > 100) { seq.phase = 1; seq.nums = []; }
  if (seq.phase === 2 && d < 0 && tr > 200) seq.phase = 'bad';
  // each full turn picks up another wheel inside the lock, and you hear it
  if (tr > 0 && tr % 100 === 0 && ((seq.phase === 1 && d > 0) || (seq.phase === 2 && d < 0))) sfx.pickup();
  dialUI();
}

function setDial(theta) {
  dial.theta = theta;
  const pc = theta / STEP;
  while (pc > dial.p + 0.6) { dial.p++; detent(1); }
  while (pc < dial.p - 0.6) { dial.p--; detent(-1); }
}
function detent(d) {
  const now = performance.now();
  if (now - dial.lastTick > 16) { dial.lastTick = now; sfx.dialTick(numAt(dial.p) % 10 === 0); }
  if (!dial.ghost) seqStep(dial.p, d);
}
function nudge(n) {
  const d = Math.sign(n);
  for (let i = 0; i < Math.abs(n); i++) setDial((dial.p + d) * STEP);
}

// the lamps on the plate and the words at the bottom of the screen
const dialHintEl = $('dialHint'), dialStepEl = $('dialStep');
const pullBtn = $('pullBtn');
pullBtn.addEventListener('click', () => pullWheel());
let dialNote = '', dialNoteUntil = 0;
function lampsFor() {
  const ph = seq.phase, tr = turned();
  if (ph === 'bad') return ['red', 'red', 'red', 'off'];
  if (ph === 'clear') return ['off', 'off', 'off', 'off'];
  if (ph === 1) return ['amber*', 'off', 'off', 'off'];
  if (ph === 2) return ['green', tr > 200 ? 'red' : tr >= 101 ? 'amber' : 'amber*', 'off', 'off'];
  return ['green', 'green', 'amber', 'green*'];
}
function stepWords() {
  const ph = seq.phase, tr = turned();
  if (ph === 'clear') return 'Turn the dial left to your first number';
  if (ph === 1) return 'Left to your first number, then turn right';
  if (ph === 2) return tr >= 101 ? 'Now stop on your second number' : 'Right: let your second number pass once';
  if (ph === 3) return 'Left to your third number, then pull the wheel';
  return 'Lost count. Turn left to start again';
}
function dialUI() {
  const want = lampsFor();
  lamps.forEach((l, i) => { l.want = want[i].replace('*', ''); l.blink = want[i].endsWith('*'); });
  const text = performance.now() < dialNoteUntil ? dialNote : stepWords();
  if (dialStepEl.textContent !== text) dialStepEl.textContent = text;
  // once the dial is set, a button stands in for the line of keys (the wheel can be off a
  // narrow screen)
  const ready = seq.phase === 3 && mode === 'dial';
  pullBtn.hidden = !ready;
  $('dialKeys').hidden = ready;
}
function note(text, ms = 2600) { dialNote = text; dialNoteUntil = performance.now() + ms; dialUI(); }
function lockNote() {
  const s = Math.ceil((V.attempts.lockedUntil - Date.now()) / 1000);
  if (s > 0) note(`The vault is on a time lock. Try again in ${s}s`, 900);
  return s > 0;
}

// your view while dialing: the dial big in front of you, the plate and the wheel below it
// Fit to the screen, whatever its shape: the magnifier at the top, the plate and its lamps at
// the bottom, all above the line of help at the foot of the screen.
function dialView() {
  lobby.updateMatrixWorld(true);
  const t = Math.tan(THREE.MathUtils.degToRad(fitFov(46)) / 2);
  const top = 0.24, bottom = -0.42, halfW = 0.25;
  const short = innerHeight <= 520 && innerWidth > innerHeight;
  const hint = dialHintEl.hidden ? 0 : dialStepEl.offsetHeight + (short ? 0 : 50);
  const reserve = clamp(((hint || (short ? 22 : 74)) + 22) / innerHeight, 0.08, 0.32);
  const d = Math.max((top - bottom) / (2 * t * (1 - reserve)), halfW / (t * camera.aspect)) * 1.05;
  const y = (top + bottom) / 2 - reserve * d * t;
  return {
    pos: dialBase.localToWorld(new THREE.Vector3(0, y, d)),
    look: dialBase.localToWorld(new THREE.Vector3(0, y, 0)),
  };
}
function toDial(then) {
  mode = 'tween';
  badgePose = 'low';
  focusBase = null;
  activeReader = null;
  fovTarget = 46;
  const v = dialView();
  flyTo(v.pos, v.look, reduced ? 0.35 : 1.2, () => { mode = 'dial'; then && then(); });
}
if (touch) $('dialKeys').textContent = 'Drag around the dial to turn it · tap the wheel to pull';
function showDialHint(on) {
  dialHintEl.hidden = !on;
  document.body.classList.toggle('dialmode', on);
  if (on) dialUI();
}
function startDial() {
  readerL.show(who(), 'DIAL THE VAULT');
  readerL.led('wait');
  toDial(() => {
    showDialHint(true);
    if (!lockNote()) dialUI();
  });
}
function leaveDial() {
  if (mode !== 'dial') return;
  dial.drag = null;
  showDialHint(false);
  seqReset();
  readerL.led('idle');
  readerL.show('PRESENT BADGE', '');
  toStart();
}

// small timed movements: the wheel, the bolts, the door
const anims = [];
const easeOut = (k) => 1 - (1 - k) ** 3;
function anim(ms, fn, ez = ease) {
  return new Promise((res) => anims.push({ t: 0, d: Math.max(1, ms) / 1000, fn, ez, res }));
}
function runAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    const k = Math.min(1, a.t / a.d);
    a.fn(a.ez(k));
    if (k >= 1) { anims.splice(i, 1); a.res(); }
  }
}

async function pullWheel() {
  if (mode !== 'dial') return;
  wake();
  if (lockNote()) return jiggle();
  if (seq.phase !== 3) {
    note(seq.phase === 'clear' ? 'The wheel will not turn until the dial is set' : 'The wheel will not turn yet. Finish the combination');
    return jiggle();
  }
  const code = `dial ${pad2(seq.nums[0])}-${pad2(seq.nums[1])}-${pad2(numAt(seq.seg.at))}`;
  mode = 'pull';
  dial.drag = null;
  dialUI();
  lock();
  sfx.ratchet(0.7);
  const t0 = performance.now();
  anim(reduced ? 200 : 650, (k) => { wheelSpin.rotation.z = -0.42 * k; }, easeOut);
  let data = null;
  try { data = await V.unlock(code); } catch (e) { data = null; }
  await wait(Math.max(0, (reduced ? 220 : 700) - (performance.now() - t0)));
  if (!data) return refused();
  V.attempts.clear();
  showDialHint(false);
  await unseal();
  // the reader keeps the time and asks whether to remember this computer
  focusOn(readerL, () => grant(data, true));
}
async function jiggle() {
  sfx.clank(0.5);
  await anim(90, (k) => { wheelSpin.rotation.z = -0.07 * k; }, easeOut);
  await anim(220, (k) => { wheelSpin.rotation.z = -0.07 * (1 - k); }, easeOut);
}
async function refused() {
  const r = V.attempts.fail();
  sfx.clank(1);
  sfx.deny();
  jolt = 1;
  seq.phase = 'bad';
  dialUI();
  readerL.led('deny');
  readerL.show('ACCESS DENIED', r.until ? 'TIME LOCK ON' : `${r.left} TR${r.left === 1 ? 'Y' : 'IES'} LEFT`);
  await anim(260, (k) => { wheelSpin.rotation.z = -0.42 * (1 - k); }, easeOut);
  if (document.pointerLockElement) document.exitPointerLock();
  mode = 'dial';
  if (!r.until) note(`The wheel stops dead. Wrong combination: ${r.left} ${r.left === 1 ? 'try' : 'tries'} left`, 3200);
  else lockNote();
  setTimeout(() => { if (mode === 'dial' && seq.phase === 'bad' && !turned()) seqReset(); }, 1400);
  seq.seg = null;
}
// the wheel goes round, the bolts draw back one after another, and the door lets go
async function unseal() {
  mode = 'granted';
  vaultDoor.unsealed = true;
  sfx.ratchet(reduced ? 0.4 : 1.1);
  anim(reduced ? 400 : 1150, (k) => { wheelSpin.rotation.z = lerp(-0.42, -2.3, k); }, ease);
  lamps.forEach((l) => { l.want = 'green'; l.blink = false; });
  const gap = reduced ? 40 : 125;
  bolts.forEach((b, i) => setTimeout(() => {
    sfx.bolt();
    anim(reduced ? 120 : 280, (k) => { b.bar.position.x = lerp(b.shut, b.open, k); }, easeOut);
  }, 260 + i * gap));
  await wait(260 + bolts.length * gap + 320);
  sfx.thunk();
  shake = 0.5;
  await wait(380);
  shake = 0;
  await wait(reduced ? 100 : 350);
}
// a saved key: the dial turns itself, as if someone on the other side knew you were coming
async function ghostSpin() {
  dial.ghost = true;
  const legs = reduced ? [40] : [120 + Math.floor(rnd() * 60), -(110 + Math.floor(rnd() * 60)), 20 + Math.floor(rnd() * 60)];
  for (const leg of legs) {
    const from = dial.p * STEP;
    await anim(Math.abs(leg) * 8, (k) => setDial(from + leg * STEP * k), ease);
    sfx.pickup();
    await wait(110);
  }
  dial.ghost = false;
}
// the heavy door swings out on its hinge, and the lamp in the passage behind it comes on
async function swingOpen() {
  if (vaultDoor.open >= 1) return;
  flyTo(new THREE.Vector3(0.95, 1.6, -2.75), new THREE.Vector3(-0.2, 1.25, -0.3), reduced ? 0.4 : 1.4);
  await wait(reduced ? 300 : 1000);
  const dur = reduced ? 700 : 3600;
  sfx.swing(dur / 1000);
  await anim(dur, (k) => {
    vaultDoor.open = k;
    hinge.rotation.y = 1.8 * k;
    passage.intensity = Math.min(1, k * 3) * 2.2 * (k < 0.2 && Math.random() < 0.3 ? 0.2 : 1);
  }, ease);
  vaultDoor.open = 1;
}

function updateVault(dt, t) {
  // the dial follows your hand with a little give at every notch
  const pc = dial.theta / STEP;
  const target = (dial.p + (dial.drag ? clamp(pc - dial.p, -0.5, 0.5) * 0.45 : 0)) * STEP;
  dial.shown = lerp(dial.shown, target, 1 - Math.exp(-dt * 30));
  if (!dial.drag) dial.theta = lerp(dial.theta, dial.p * STEP, 1 - Math.exp(-dt * 20));
  dialSpin.rotation.z = dial.shown;
  const v = dial.shown / STEP;
  if (Math.abs(v - dial.magV) > 0.003) { dial.magV = v; drawMag(v); }
  const on = Math.floor(t * 3.2) % 2 === 0;
  for (const l of lamps) l.mat.color.setHex(LAMP[l.blink && !on ? 'off' : l.want]);
  if (mode === 'dial' && performance.now() > dialNoteUntil && dialNote) { dialNote = ''; dialUI(); }
}

// dragging the dial: it turns with your hand, like gripping the knob
function dialCenterPx() {
  const v = dialBase.getWorldPosition(new THREE.Vector3()).project(camera);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'dial' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  wake();
  const n = evNdc(e);
  if (castFrom(n.x, n.y, [wheelHit], 4)) { pullWheel(); return; }
  const c = dialCenterPx();
  dial.drag = { id: e.pointerId, c, a: Math.atan2(-(e.clientY - c.y), e.clientX - c.x) };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  document.body.classList.add('dialing');
});
canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'dial') return;
  if (!dial.drag) {
    const n = evNdc(e);
    document.body.classList.toggle('wheelhover', !touch && !!castFrom(n.x, n.y, [wheelHit], 4));
    return;
  }
  if (e.pointerId !== dial.drag.id) return;
  const c = dial.drag.c;
  const dx = e.clientX - c.x, dy = e.clientY - c.y;
  if (Math.hypot(dx, dy) < 14) return;
  const a = Math.atan2(-dy, dx);
  const da = clamp(wrapAngle(a - dial.drag.a), -0.9, 0.9);
  dial.drag.a = a;
  setDial(dial.theta + da);
});
function endDialDrag(e) {
  if (!dial.drag || e.pointerId !== dial.drag.id) return;
  dial.drag = null;
  document.body.classList.remove('dialing');
}
canvas.addEventListener('pointerup', endDialDrag);
canvas.addEventListener('pointercancel', endDialDrag);
addEventListener('wheel', (e) => {
  if (mode !== 'dial') return;
  // scroll up turns left; a mouse notch is one number, a trackpad turns smoothly
  dial.scroll += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  const steps = Math.trunc(dial.scroll / 40);
  if (steps) { dial.scroll -= steps * 40; wake(); nudge(-steps); }
}, { passive: true });
function dialKey(e) {
  const c = e.code;
  if (mode === 'pull') { if (c !== 'KeyM') e.preventDefault(); return; }
  const n = e.shiftKey ? 5 : 1;
  if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); wake(); nudge(n); }
  else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); wake(); nudge(-n); }
  else if (e.repeat) return;
  else if (c === 'Enter' || c === 'KeyE' || c === 'Space') { e.preventDefault(); pullWheel(); }
  else if (c === 'Escape') leaveDial();
  else if (c === 'KeyM') { setSound(!A.on); toast(A.on ? 'Sound on' : 'Sound off'); }
}

/* ------------------------------------------------------------------ keys that never stick */

// A key can be let go of while the page is not listening (another window, a shortcut, the
// cursor being released), and then it would walk you in one direction forever. So forget held
// keys whenever focus moves, and drop any key the keyboard has stopped repeating.
let lastKeyAt = 0;
let repeats = false;
function dropKeys() { keys.clear(); }
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) { dropKeys(); return; }
  if (MOVE.has(e.code) && !e.code.startsWith('Shift')) { lastKeyAt = performance.now(); if (e.repeat) repeats = true; }
}, true);
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') dropKeys();
}, true);
addEventListener('blur', dropKeys);
document.addEventListener('visibilitychange', dropKeys);
document.addEventListener('pointerlockchange', dropKeys);
addEventListener('contextmenu', dropKeys);
// while a key is really held the keyboard keeps repeating the last one pressed; when every
// repeat has stopped for over a second, nothing is held, whatever the missed keyups say
function keyWatchdog() {
  if (!repeats || !keys.size || performance.now() - lastKeyAt < 1100) return;
  for (const c of [...keys]) if (!c.startsWith('Shift')) keys.delete(c);
}

addEventListener('hashchange', () => {
  const rec = deskFromHash();
  if (rec && rec !== current && (mode === 'free' || mode === 'seated')) sitAt(rec);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  // keep the whole dial in view when the phone turns or the window changes shape
  if (mode === 'dial' && !tween) {
    const v = dialView();
    player.pos.copy(v.pos);
    const a = lookAngles(v.pos, v.look);
    player.yaw = a.yaw; player.pitch = a.pitch;
  }
});

/* ------------------------------------------------------------------ loop */

let flicker = 0;
const sway = { x: 0, y: 0 };
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const camInv = new THREE.Quaternion();
let clockAcc = 0;

function animateWorker(rec, t, dt) {
  const w = rec.worker;
  // roll aside while you read their screen
  rec.aside = lerp(rec.aside || 0, rec.asideT || 0, 1 - Math.exp(-dt * 3.2));
  const a = ease(clamp(rec.aside, 0, 1));
  w.g.position.set(0.62 * a, 0, 0.74 + 0.24 * a);
  w.g.rotation.y = 0.85 * a;
  const away = rec.asideT > 0;
  rec.next -= dt;
  if (rec.next <= 0 && !away) {
    if (rec.burst <= 0) {
      rec.burst = 12 + Math.floor(rnd() * 40);
      rec.next = 0.25 + rnd() * 0.8;
      rec.thinking = 1;
    } else {
      rec.burst--;
      rec.thinking = 0;
      rec.next = (0.055 + rnd() * 0.1) / (rec.speed * (rec.working || rec.burstUntil > t ? 1.9 : 1));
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
  if (away) rec.thinking = 1;
  const ph = rec.phase;
  w.arms.forEach((arm, i) => {
    rec.press[i] = Math.max(0, rec.press[i] - dt * 14);
    const hover = Math.sin(t * 9 * rec.speed + ph + i * 1.7) * 0.025 * (1 - rec.thinking);
    arm.el.rotation.x = lerp(0.88 - rec.press[i] * 0.13 + hover, 1.5, a);
    arm.sh.rotation.x = lerp(0.6 + rec.press[i] * 0.03, 0.15, a);
    arm.sh.rotation.y = Math.sin(t * 2.3 * rec.speed + ph + i) * 0.06 * (1 - rec.thinking);
  });
  const think = rec.thinking;
  w.head.rotation.x = lerp(w.head.rotation.x, -0.08 + Math.sin(t * 1.7 + ph) * 0.03 - think * 0.06 * (1 - a) + a * 0.05, dt * 4);
  w.head.rotation.y = lerp(w.head.rotation.y, think * Math.sin(ph * 3) * 0.35 * (1 - a) + Math.sin(t * 0.6 + ph) * 0.04 - a * 0.25, dt * 3);
  w.body.rotation.y = Math.sin(t * 0.4 + ph) * 0.03;
  rec.blink -= dt;
  const shut = rec.blink < 0.12;
  if (rec.blink <= 0) rec.blink = 2 + rnd() * 5;
  for (const e of w.eyes) e.scale.y = shut ? 0.12 : 1;
  // talking to you: turn toward the chair you are in, and nod along while answering
  if (rec.talking) {
    w.head.rotation.y = lerp(w.head.rotation.y, -0.75, dt * 4);
    w.head.rotation.x = lerp(w.head.rotation.x, Math.sin(t * 7) * 0.05, dt * 6);
  }
  w.body.position.y = Math.sin(t * 2 + ph) * 0.003;
}

const padPos = new THREE.Vector3(), padQ = new THREE.Quaternion();
function placeBadge(dt) {
  let p, q;
  if (badgePose === 'pad' && padReader) {
    padReader.g.updateWorldMatrix(true, false);
    padPos.copy(padReader.g.localToWorld(tmp.set(0, -0.05, 0.05)));
    camera.worldToLocal(padPos);
    padReader.g.getWorldQuaternion(padQ);
    padQ.premultiply(camInv);
    p = padPos; q = padQ;
  } else {
    const pose = POSE[badgePose] || POSE.low;
    p = pose.p; q = pose.q;
  }
  const k = 1 - Math.exp(-dt * (badgePose === 'pad' ? 7 : badgePose === 'drag' ? 22 : 9));
  held.position.lerp(p, k);
  held.quaternion.slerp(q, k);
  if (badgePose === 'door' && !reduced) {
    held.position.y += Math.sin(clock.elapsedTime * 1.3) * 0.0012;
    held.rotation.z += Math.sin(clock.elapsedTime * 0.9) * 0.0004;
  }
  if (badgePose !== 'pad') {
    const sp = Math.min(1, Math.hypot(vel.x, vel.y) / 2.7);
    held.position.y += Math.sin(walkPhase * 2) * 0.004 * sp;
    held.position.x += Math.cos(walkPhase) * 0.003 * sp;
  }
  held.visible = held.position.y > -0.3 && mode !== 'seated';
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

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
    walkPhase += dt * 6 * (1 - Math.abs(2 * k - 1));
    if (tween.t >= tween.dur) {
      const done = tween.done;
      tween = null;
      done && done();
    }
  } else if (focusBase) {
    player.yaw = focusBase.yaw + lookOff.y;
    player.pitch = focusBase.pitch + lookOff.p;
  } else if (mode === 'free') {
    keyWatchdog();
    let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y;
    let r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.4 : 2.6;
    const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const tx = (-sy * f + cy * r) * speed, tz = (-cy * f - sy * r) * speed;
    const k = 1 - Math.exp(-dt * 9);
    vel.x += (tx - vel.x) * k;
    vel.y += (tz - vel.y) * k;
    if (Math.abs(vel.x) + Math.abs(vel.y) > 0.01) move(vel.x * dt, vel.y * dt);
    const sp = Math.hypot(vel.x, vel.y);
    walkPhase += dt * sp * 3.1;
    const steps = Math.floor(walkPhase / Math.PI);
    if (steps !== stepCount) { stepCount = steps; if (sp > 0.6) footstep(); }
    // step into the open elevator and it takes you down
    if (unlocked && !office.visible && player.pos.z > 0.5) ride();
  } else vel.set(0, 0);

  camera.position.copy(player.pos);
  const bob = Math.min(1, Math.hypot(vel.x, vel.y) / 2.6);
  camera.position.y += Math.sin(walkPhase * 2) * 0.028 * bob;
  camera.rotation.set(player.pitch, player.yaw, Math.sin(walkPhase) * 0.004 * bob);
  if (shake && !reduced) {
    camera.position.x += Math.sin(t * 31) * 0.0025 * shake + Math.sin(t * 13.7) * 0.002 * shake;
    camera.position.y += Math.sin(t * 27.3) * 0.003 * shake;
    camera.rotation.z += Math.sin(t * 9.1) * 0.0018 * shake;
  }
  if (jolt > 0) {
    jolt = Math.max(0, jolt - dt * 3);
    if (!reduced) camera.rotation.y += Math.sin(t * 60) * 0.006 * jolt;
  }
  if (mode === 'start' && !reduced) {
    // the opening view leans a little toward the mouse
    sway.x = lerp(sway.x, mouse.x / innerWidth - 0.5, 1 - Math.exp(-dt * 3));
    sway.y = lerp(sway.y, mouse.y / innerHeight - 0.5, 1 - Math.exp(-dt * 3));
    camera.rotation.y -= sway.x * 0.05;
    camera.rotation.x -= sway.y * 0.03;
  }
  const fovWant = fitFov(fovTarget);
  if (Math.abs(camera.fov - fovWant) > 0.05) {
    camera.fov = lerp(camera.fov, fovWant, 1 - Math.exp(-dt * 5));
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  camInv.copy(camera.quaternion).invert();
  placeBadge(dt);

  // elevator light
  if (flicker > 0) {
    flicker -= dt;
    const on = Math.random() > 0.45 || flicker < 0.05;
    carLight.intensity = on ? 5.5 : 0.6;
    carLamp.color.setScalar(on ? 1.25 : 0.2);
  } else if (carLight.intensity !== 5.5) {
    carLight.intensity = 5.5; carLamp.color.setRGB(1.3, 1.22, 1.08);
  }

  // readers
  runAnims(dt);
  if (lobby.visible) { readerL.draw(t, ''); updateVault(dt, t); }
  if (office.visible && readerB) readerB.draw(t, '');

  // the floor
  if (office.visible) {
    for (const rec of desks) {
      if (rec.worker) animateWorker(rec, t, dt);
      if (rec.steam) for (const sp of rec.steam) {
        const k = (sp.userData.t + t * 0.22) % 1;
        sp.position.set(Math.sin(k * 6 + sp.userData.t * 9) * 0.012, 0.1 + k * 0.16, 0);
        sp.material.opacity = Math.sin(k * Math.PI) * 0.32;
        sp.scale.setScalar(0.035 + k * 0.06);
      }
      if (rec === current && rec.file && mode === 'seated') rec.file.draw(t, dt);
      else rec.screen.draw(t);
      const want = rec === hoverRec ? 0.85 : 0;
      rec.glow = lerp(rec.glow, want, dt * 8);
      rec.ring.material.opacity = rec.glow * (0.75 + Math.sin(t * 4) * 0.25);
      rec.ring.visible = rec.glow > 0.01;
    }
    clockAcc += dt;
    if (clockAcc > 1) { clockAcc = 0; drawClock(); }
  }

  updateAim();

  grade.uniforms.time.value = t;
  grade.uniforms.res.value.set(innerWidth, innerHeight);
  if (mode !== 'start') adaptQuality(dt);
  composer.render(dt);
  requestAnimationFrame(frame);
}

// what the dot in the middle of the screen is on, and the few words under it
let hoverRec = null;
const aim = { x: 0, y: 0 };
function updateAim() {
  hoverRec = null;
  document.body.classList.toggle('aiming', mode === 'free' || mode === 'seated');
  // the dot in the middle, or the mouse pointer when the page may not capture the mouse
  if (dragLook) {
    aim.x = (mouse.x / innerWidth) * 2 - 1; aim.y = -(mouse.y / innerHeight) * 2 + 1;
    promptEl.style.left = mouse.x + 'px'; promptEl.style.top = mouse.y + 22 + 'px';
  } else if (aim.x || aim.y || promptEl.style.left) {
    aim.x = 0; aim.y = 0;
    promptEl.style.left = promptEl.style.top = '';
  }
  if (tween || mode === 'start' || mode === 'out') { setPrompt('', ''); return; }
  if (mode === 'free') {
    const tg = findTarget(aim.x, aim.y);
    // the badge comes up when you face a reader, and stays up until you have clocked in
    badgePose = !unlocked || (tg && tg.reader) ? 'hand' : 'low';
    if (!tg) { setPrompt('', ''); return; }
    if (tg.reader === readerL) {
      if (unlocked) setPrompt('Timekeeper', '');
      else setPrompt('Timekeeper', touch ? 'Tap to scan your badge' : 'Scan your badge');
    } else if (tg.reader) setPrompt('Timekeeper', touch ? 'Tap to clock out' : 'Clock out');
    else {
      hoverRec = tg.rec;
      const p = tg.rec.p;
      if (tg.talk) setPrompt(`${p.worker} · ${p.name}`, touch ? `Tap to talk to ${p.worker}` : `Talk to ${p.worker}`);
      else setPrompt(p ? `${p.code} · ${p.name}` : 'Open seat', touch ? 'Tap to read the file' : 'Sit down and read the file');
    }
    return;
  }
  if (mode === 'remember' || mode === 'confirmOut') {
    const i = touch ? -1 : readerBtn(activeReader, aim.x, aim.y);
    activeReader.setHover(i);
    setPrompt('', touch ? 'Tap YES or NO' : 'Click YES or NO, or press Y or N', '');
    return;
  }
  if (mode === 'seated' && current && current.file) {
    const id = touch ? null : screenBtn(aim.x, aim.y);
    current.file.setHover(id);
    if (id) setPrompt('', current.file.label(id), 'Click');
    else setPrompt('', '');
    hoverRec = null;
    return;
  }
  setPrompt('', '');
}

/* ------------------------------------------------------------------ start */

function fallback() {
  $('veilGo').textContent = 'This browser cannot show the 3D floor.';
  $('veil').style.cursor = 'default';
}

setSound(true);
renderer.compile(scene, camera);
requestAnimationFrame(frame);
// redraw canvas text once the web fonts arrive
document.fonts && document.fonts.ready.then(() => {
  drawIndicator(); drawButtons(); setMsg(msgText);
  readerL.dirty = true;
  if (vaultOk) drawCard(V.badge());
  if (boardTex) drawBoard();
});
// for automated checks only: office/?debug exposes where you are standing
if (/[?&]debug\b/.test(location.search)) {
  window.B7 = {
    state: () => ({ mode, badge: badgePose, unlocked, locked, dragLook, office: office.visible, door: +doorOpen.toFixed(2), pos: player.pos.toArray().map((v) => +v.toFixed(2)), yaw: +player.yaw.toFixed(2), prompt: promptEl.textContent }),
    go(x, z) { player.pos.x = x; player.pos.z = z; },
    face(x, y, z) { const a = lookAngles(player.pos, new THREE.Vector3(x, y, z)); player.yaw = a.yaw; player.pitch = a.pitch; },
    // where the badge and the reader's pad are on the screen, in pixels
    spots() {
      const px = (v) => { v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
      return { card: px(cardFace.getWorldPosition(new THREE.Vector3())), pad: px(readerL.g.localToWorld(new THREE.Vector3(0, -0.05, 0.03))) };
    },
    keys: () => [...keys],
    talk: () => { const f = talkOf(); return f ? { pending: f.talk.pending, busy: f.talk.busy, sending: f.talk.sending, log: f.talk.log.map((m) => m.who + ': ' + m.text) } : null; },
    // stand beside a desk and look at the worker (for screenshots)
    peek(i, x = 0.85, y = 1.35, z = 0.45) {
      const rec = projectDesks[i];
      rec.d.updateWorldMatrix(true, true);
      player.pos.copy(rec.d.localToWorld(new THREE.Vector3(x, y, z)));
      const head = rec.worker.head.getWorldPosition(new THREE.Vector3());
      head.y -= 0.12;
      const a = lookAngles(player.pos, head); player.yaw = a.yaw; player.pitch = a.pitch;
    },
    tab: () => (current && current.file ? current.file.tab : null),
    dialPx: () => dialCenterPx(),
    dial: () => ({ p: dial.p, at: numAt(dial.p), phase: seq.phase, turned: turned(), set: seq.nums.length, step: dialStepEl.textContent, vault: +vaultDoor.open.toFixed(2) }),
  };
}
