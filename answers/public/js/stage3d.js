// The 3D stage: cartoon blob characters for every player, an interactive lobby,
// a spinning prop for each game's intro, 3D score columns and the final podium.
// Drawn behind the page on one full-screen canvas. If WebGL isn't available,
// the page falls back to its flat 2D screens.
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const INK = 0x1d1a2e;
const BRAND = [0xffd23f, 0xff5d8f, 0x2ec4b6, 0x4d7cff, 0xff8c42];

// ---------- helpers ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

const gradient = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
})();
const matCache = new Map();
function toon(color) {
  const key = 't' + color;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: gradient }));
  return matCache.get(key);
}
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const flatInk = new THREE.MeshBasicMaterial({ color: INK });

// A mesh with a thick cartoon outline (an inflated copy drawn inside-out).
function outlined(geo, color, thickness = 0.06) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, toon(color));
  const o = new THREE.Mesh(geo, inkMat);
  o.scale.setScalar(1 + thickness);
  g.add(o, m);
  g.userData.mesh = m;
  return g;
}

const SPHERE = new THREE.SphereGeometry(1, 48, 32);
const SMALL_SPHERE = new THREE.SphereGeometry(1, 20, 14);
const SHADOW_GEO = new THREE.CircleGeometry(1, 32);
const shadowMat = new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.18, depthWrite: false });

// ---------- the blob characters ----------
const EYES = ['big', 'dots', 'happy', 'big'];
const MOUTHS = ['smile', 'open', 'grin', 'smile'];
const HATS = ['none', 'antenna', 'party', 'bow', 'leaf', 'horns', 'none'];

function makeBlob(color, seed, force = {}) {
  const r = rng(typeof seed === 'number' ? seed : hash(String(seed)));
  const look = {
    eyes: force.eyes || EYES[Math.floor(r() * EYES.length)],
    mouth: force.mouth || MOUTHS[Math.floor(r() * MOUTHS.length)],
    hat: force.hat || HATS[Math.floor(r() * HATS.length)],
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);
  const col = new THREE.Color(color).getHex();

  const shell = outlined(SPHERE, col, 0.055);
  shell.scale.set(1, 0.94, 1);
  body.add(shell);

  // Face
  const face = new THREE.Group();
  body.add(face);
  const eyes = new THREE.Group();
  face.add(eyes);
  for (const s of [-1, 1]) {
    if (look.eyes === 'big') {
      const white = outlined(SMALL_SPHERE, 0xffffff, 0.12);
      white.scale.setScalar(0.25);
      white.position.set(s * 0.34, 0.2, 0.86);
      const pupil = new THREE.Mesh(SMALL_SPHERE, flatInk);
      pupil.scale.set(0.12, 0.13, 0.08);
      pupil.position.set(s * 0.34, 0.19, 1.08);
      eyes.add(white, pupil);
    } else if (look.eyes === 'dots') {
      const dot = new THREE.Mesh(SMALL_SPHERE, flatInk);
      dot.scale.set(0.11, 0.14, 0.07);
      dot.position.set(s * 0.32, 0.18, 0.93);
      eyes.add(dot);
    } else {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 18, Math.PI), flatInk);
      arc.position.set(s * 0.32, 0.14, 0.95);
      eyes.add(arc);
    }
  }
  if (look.mouth === 'smile') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 24, Math.PI), flatInk);
    m.rotation.z = Math.PI;
    m.rotation.x = 0.2;
    m.position.set(0, -0.12, 0.96);
    face.add(m);
  } else if (look.mouth === 'open') {
    const m = new THREE.Mesh(SMALL_SPHERE, toon(0x5a1a2a));
    m.scale.set(0.14, 0.17, 0.06);
    m.position.set(0, -0.26, 0.95);
    face.add(m);
  } else {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0x3a1020, side: THREE.DoubleSide }));
    m.position.set(0, -0.12, 0.985);
    m.rotation.x = -0.15;
    const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6b8a, side: THREE.DoubleSide }));
    tongue.position.set(0, -0.27, 0.975);
    face.add(m, tongue);
  }
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xff8fb1, transparent: true, opacity: 0.7 }));
    cheek.scale.set(0.15, 0.09, 0.04);
    cheek.position.set(s * 0.58, -0.08, 0.8);
    cheek.lookAt(s * 1.2, -0.1, 2);
    face.add(cheek);
  }

  // Hat / accessory
  const top = new THREE.Group();
  top.position.y = 0.92;
  body.add(top);
  if (look.hat === 'antenna') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8), flatInk);
    stick.position.set(0.08, 0.25, 0);
    stick.rotation.z = -0.25;
    const ball = outlined(SMALL_SPHERE, 0xff4d6d, 0.15);
    ball.scale.setScalar(0.13);
    ball.position.set(0.16, 0.55, 0);
    top.add(stick, ball);
  } else if (look.hat === 'party') {
    const cone = outlined(new THREE.ConeGeometry(0.36, 0.75, 24), BRAND[Math.floor(r() * BRAND.length)], 0.08);
    cone.position.set(0.12, 0.32, 0);
    cone.rotation.z = -0.25;
    const pom = outlined(SMALL_SPHERE, 0xffffff, 0.15);
    pom.scale.setScalar(0.11);
    pom.position.set(0.3, 0.68, 0);
    top.add(cone, pom);
  } else if (look.hat === 'bow') {
    for (const s of [-1, 1]) {
      const wing = outlined(new THREE.ConeGeometry(0.2, 0.36, 4), 0xff3d7f, 0.1);
      wing.rotation.z = s * Math.PI / 2;
      wing.position.set(0.45 + s * 0.17, 0.02, 0.25);
      top.add(wing);
    }
    const knot = outlined(SMALL_SPHERE, 0xff3d7f, 0.15);
    knot.scale.setScalar(0.09);
    knot.position.set(0.45, 0.02, 0.3);
    top.add(knot);
  } else if (look.hat === 'leaf') {
    const leaf = outlined(SMALL_SPHERE, 0x3dbb5a, 0.1);
    leaf.scale.set(0.32, 0.08, 0.16);
    leaf.position.set(0.15, 0.12, 0);
    leaf.rotation.z = 0.5;
    top.add(leaf);
  } else if (look.hat === 'horns') {
    for (const s of [-1, 1]) {
      const horn = outlined(new THREE.ConeGeometry(0.12, 0.4, 12), 0xf4f1e6, 0.12);
      horn.position.set(s * 0.38, 0.05, 0);
      horn.rotation.z = -s * 0.35;
      top.add(horn);
    }
  }

  // Feet and a soft shadow
  for (const s of [-1, 1]) {
    const foot = outlined(SMALL_SPHERE, new THREE.Color(color).multiplyScalar(0.75).getHex(), 0.12);
    foot.scale.set(0.3, 0.16, 0.38);
    foot.position.set(s * 0.42, 0.1, 0.15);
    root.add(foot);
  }
  const shadow = new THREE.Mesh(SHADOW_GEO, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.05, 0.8, 1);
  shadow.position.y = 0.01;
  root.add(shadow);

  root.userData = { body, eyes, shell, look, shadow, phase: r() * 10, hopAt: -10, spinAt: -10, blinkAt: 2 + r() * 4 };
  return root;
}

// Idle life: bob, blink, hop and spin when asked.
function animateBlob(b, t) {
  const u = b.userData;
  const bob = Math.sin(t * 2.4 + u.phase) * 0.04;
  let y = 1.05 + bob, sq = 1;
  const h = (t - u.hopAt) / 0.55;
  if (h >= 0 && h < 1) { y += Math.sin(h * Math.PI) * 1.1; sq = 1 + Math.sin(h * Math.PI) * 0.08; }
  else if (h >= 1 && h < 1.35) { sq = 1 - Math.sin((h - 1) / 0.35 * Math.PI) * 0.16; }
  u.body.position.y = y;
  u.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  const s = (t - u.spinAt) / 0.7;
  u.body.rotation.y = s >= 0 && s < 1 ? ease(s) * Math.PI * 2 : 0;
  if (t > u.blinkAt) { u.blinkAt = t + 2.5 + Math.random() * 3.5; u.blinkEnd = t + 0.12; }
  u.eyes.scale.y = t < (u.blinkEnd || 0) ? 0.15 : 1;
  u.shadow.scale.setScalar(1 - Math.max(0, y - 1.05) * 0.25);
  u.shadow.scale.y *= 0.8;
}

// ---------- renderer and scene ----------
const canvas = document.getElementById('stage3d');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  document.body.classList.add('no3d');
  throw e;
}
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2c0, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 9, 7);
scene.add(sun);

const groups = { lobby: new THREE.Group(), intro: new THREE.Group(), standings: new THREE.Group(), final: new THREE.Group() };
Object.values(groups).forEach(g => scene.add(g));
const labelsEl = document.getElementById('stageLabels');

// ---------- lobby set ----------
(() => {
  const g = groups.lobby;
  const stage = outlined(new THREE.CylinderGeometry(7.2, 7.6, 0.6, 72), 0xffd23f, 0.025);
  stage.position.y = -0.3;
  g.add(stage);
  const rim = outlined(new THREE.CylinderGeometry(7.65, 7.65, 0.18, 72), 0xff5d8f, 0.02);
  rim.position.y = -0.55;
  g.add(rim);
  // Stage lights along the front edge
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (0.15 + 0.7 * i / 17);
    const bulb = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    bulb.scale.setScalar(0.1);
    bulb.position.set(Math.cos(a) * -7.35, -0.3, Math.sin(a) * 7.35);
    bulb.userData.bulb = i;
    g.add(bulb);
  }
})();

// Floating background bits for every 3D screen
const floaters = new THREE.Group();
scene.add(floaters);
(() => {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 0.45 : 1;
    i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  starGeo.center();
  const pieces = [
    [starGeo, 0xffd23f, -8.5, 6.2, -6, 0.9], [starGeo, 0xff5d8f, 9, 5, -7, 0.7], [new THREE.TorusGeometry(0.7, 0.28, 16, 32), 0x2ec4b6, -10, 2, -8, 1],
    [new THREE.IcosahedronGeometry(0.8, 0), 0x4d7cff, 10.5, 1.5, -8, 1], [starGeo, 0xff8c42, 0, 8, -10, 0.6], [new THREE.OctahedronGeometry(0.7, 0), 0xff5d8f, -5, 7.5, -9, 1],
  ];
  for (const [geo, col, x, y, z, s] of pieces) {
    const o = outlined(geo, col, 0.06);
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    o.userData.spin = 0.3 + Math.random() * 0.5;
    o.userData.y0 = y;
    floaters.add(o);
  }
})();

// ---------- intro props ----------
const props = {};
props.drawline = (() => {
  const g = new THREE.Group();
  const board = outlined(new THREE.BoxGeometry(5.4, 3.4, 0.2), 0xffffff, 0.02);
  g.add(board);
  const pts = [[-2.2, -1.1], [-1.2, -0.4], [-0.4, -0.8], [0.5, 0.3], [1.3, 0.1], [2.2, 1.2]].map(([x, y]) => new THREE.Vector3(x, y, 0.2));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.09, 10), toon(0xff5d8f));
  g.add(tube);
  pts.forEach(p => { const d = outlined(SMALL_SPHERE, 0x1d1a2e, 0.1); d.scale.setScalar(0.14); d.position.copy(p); g.add(d); });
  const pencil = new THREE.Group();
  const shaft = outlined(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6), 0xffd23f, 0.08);
  const tip = outlined(new THREE.ConeGeometry(0.16, 0.45, 6), 0xf4d2a1, 0.1);
  tip.position.y = -1.32; tip.rotation.x = Math.PI;
  const eraser = outlined(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12), 0xff8fb1, 0.08);
  eraser.position.y = 1.25;
  pencil.add(shaft, tip, eraser);
  pencil.position.set(2.5, 2.2, 0.6);
  pencil.rotation.z = 0.6;
  g.add(pencil);
  g.userData.tick = t => { pencil.position.y = 2.3 + Math.sin(t * 3) * 0.12; g.rotation.y = Math.sin(t * 0.7) * 0.35; };
  return g;
})();
props.oddone = (() => {
  const g = new THREE.Group();
  const spots = [[-2.6, 0, 0], [-1.3, 0, 1], [0, 0, 0.2], [1.3, 0, 1], [2.6, 0, 0], [-1.9, 0, -1.4], [0.6, 0, -1.5], [2.1, 0, -1.6]];
  spots.forEach(([x, y, z], i) => {
    const odd = i === 2;
    const b = makeBlob(0xff9fbd, 77, { eyes: 'dots', mouth: odd ? 'open' : 'smile', hat: odd ? 'antenna' : 'none' });
    b.position.set(x, y - 1, z);
    b.scale.setScalar(0.85);
    g.add(b);
  });
  g.userData.tick = t => g.children.forEach((b, i) => { animateBlob(b, t); b.rotation.y = Math.sin(t * 1.5 + i) * 0.3; if (Math.random() < 0.004) b.userData.hopAt = t; });
  return g;
})();
props.niche = (() => {
  const g = new THREE.Group();
  const gemMat = new THREE.MeshToonMaterial({ color: 0x2ec4b6, gradientMap: gradient, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), gemMat);
  gem.scale.y = 1.35;
  const out = new THREE.Mesh(gem.geometry, inkMat);
  out.scale.set(1.05, 1.35 * 1.05, 1.05);
  g.add(out, gem);
  const sparkles = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd23f : 0xffffff }));
    s.userData.a = (i / 6) * Math.PI * 2;
    sparkles.add(s);
  }
  g.add(sparkles);
  g.userData.tick = t => {
    gem.rotation.y = out.rotation.y = t * 0.9;
    g.position.y = Math.sin(t * 1.6) * 0.15;
    sparkles.children.forEach((s, i) => {
      const a = s.userData.a + t * 0.8;
      s.position.set(Math.cos(a) * 2.6, Math.sin(t * 2 + i) * 1.2, Math.sin(a) * 2.6);
      s.scale.setScalar(0.6 + Math.sin(t * 5 + i) * 0.4);
    });
  };
  return g;
})();
function pineappleTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#ffd75a'); grad.addColorStop(1, '#e89a24');
  x.fillStyle = grad; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(130, 70, 10, .65)'; x.lineWidth = 6;
  for (let k = -512; k <= 1024; k += 64) {
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 512, 512); x.stroke();
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k - 512, 512); x.stroke();
  }
  x.fillStyle = 'rgba(110, 55, 5, .75)';
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { x.beginPath(); x.ellipse(i * 64, j * 64 + 32, 7, 4, 0, 0, 7); x.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}
props.slice = (() => {
  const g = new THREE.Group();
  // A small 3D pineapple
  const fruit = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + (i / 24) * Math.PI; prof.push(new THREE.Vector2(Math.cos(a) * 1.25 * (1 - 0.1 * Math.sin(a)), Math.sin(a) * 1.75)); }
  const geo = new THREE.LatheGeometry(prof, 48);
  const body = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: pineappleTexture(), gradientMap: gradient }));
  const out = new THREE.Mesh(geo, inkMat);
  out.scale.setScalar(1.04);
  fruit.add(out, body);
  for (let i = 0; i < 9; i++) {
    const leaf = outlined(new THREE.ConeGeometry(0.22, 1.5 + (i % 3) * 0.3, 4), i % 2 ? 0x3dbb5a : 0x2f8f45, 0.1);
    const a = (i / 9) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.25, 2.25, Math.sin(a) * 0.25);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    fruit.add(leaf);
  }
  fruit.scale.setScalar(0.5);
  // The balance scale
  const base = outlined(new THREE.CylinderGeometry(1.3, 1.5, 0.35, 40), 0xffd23f, 0.04);
  base.position.y = -2.1;
  const post = outlined(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 16), 0xff5d8f, 0.08);
  post.position.y = -0.4;
  const beam = new THREE.Group();
  beam.position.y = 1.3;
  const bar = outlined(new THREE.BoxGeometry(5.6, 0.22, 0.22), 0x4d7cff, 0.06);
  const cap = outlined(SMALL_SPHERE, 0xffd23f, 0.1);
  cap.scale.setScalar(0.28);
  beam.add(bar, cap);
  const pans = [-1, 1].map(sd => {
    const pan = new THREE.Group();
    const dish = outlined(new THREE.CylinderGeometry(1.05, 0.7, 0.22, 32), 0xfff7e3, 0.05);
    pan.add(dish);
    for (const k of [-1, 1]) {
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.75, 6), flatInk);
      str.position.set(k * 0.45, 0.85, 0);
      str.rotation.z = -k * 0.27;
      pan.add(str);
    }
    g.add(pan);
    return { pan, sd };
  });
  pans[0].pan.add(fruit);
  fruit.position.y = 0.95;
  const weight = outlined(new THREE.BoxGeometry(1.1, 0.75, 0.75), 0x9aa6b5, 0.06);
  weight.position.y = 0.5;
  pans[1].pan.add(weight);
  g.add(base, post, beam);
  g.userData.tick = t => {
    const tilt = Math.sin(t * 1.6) * 0.18;
    beam.rotation.z = tilt;
    for (const { pan, sd } of pans) {
      pan.position.set(Math.cos(tilt) * sd * 2.7, 1.3 + Math.sin(tilt) * sd * 2.7 - 1.75, 0);
    }
    g.rotation.y = Math.sin(t * 0.6) * 0.45;
  };
  return g;
})();
props.tune = (() => {
  const g = new THREE.Group();
  const record = new THREE.Group();
  const disc = outlined(new THREE.CylinderGeometry(2.2, 2.2, 0.12, 64), 0x221f33, 0.02);
  const label = outlined(new THREE.CylinderGeometry(0.75, 0.75, 0.14, 48), 0xb88cff, 0.02);
  record.add(disc, label);
  for (const r of [1.1, 1.45, 1.8]) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 96), new THREE.MeshBasicMaterial({ color: 0x4a4566 }));
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 0.065;
    record.add(groove);
  }
  record.rotation.x = 1.05;
  g.add(record);
  // Floating music notes
  const notes = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const n = new THREE.Group();
    const head = outlined(SMALL_SPHERE, BRAND[i % BRAND.length], 0.12);
    head.scale.set(0.26, 0.2, 0.2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 8), flatInk);
    stem.position.set(0.22, 0.36, 0);
    n.add(head, stem);
    n.userData.a = (i / 6) * Math.PI * 2;
    notes.add(n);
  }
  g.add(notes);
  g.userData.tick = t => {
    record.rotation.z = 0;
    record.rotation.y = t * 1.8;
    g.position.y = Math.sin(t * 1.4) * 0.12;
    notes.children.forEach((n, i) => {
      const a = n.userData.a + t * 0.6;
      n.position.set(Math.cos(a) * 3.1, Math.sin(t * 1.8 + i) * 0.9 + 0.6, Math.sin(a) * 1.2);
      n.rotation.z = Math.sin(t * 3 + i) * 0.4;
    });
  };
  return g;
})();
props.typerace = (() => {
  const g = new THREE.Group();
  const base = outlined(new THREE.BoxGeometry(6.4, 0.45, 2.6), 0x3b3a48, 0.03);
  g.add(base);
  const keys = [];
  const cols = [0xfff7e3, 0xfff7e3, 0xfff7e3, 0xffd23f, 0xff5d8f, 0x2ec4b6, 0x4d7cff];
  for (let row = 0; row < 4; row++) {
    const n = row === 3 ? 1 : 10 - row;
    for (let i = 0; i < n; i++) {
      const w = row === 3 ? 3.4 : 0.48;
      const key = outlined(new THREE.BoxGeometry(w, 0.3, 0.48), row === 3 ? 0xfff7e3 : cols[(i * 7 + row * 3) % cols.length], 0.08);
      key.position.set(row === 3 ? 0 : (i - (n - 1) / 2) * 0.58 + row * 0.12, 0.38, -0.9 + row * 0.6);
      key.userData.phase = Math.random() * 10;
      keys.push(key);
      g.add(key);
    }
  }
  // A checkered flag waving behind
  const flagTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#1d1a2e' : '#ffffff'; x.fillRect(i * 16, j * 16, 16, 16); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2, 12, 1), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
  flag.position.set(2.9, 1.7, -1.2);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), flatInk);
  pole.position.set(2, 1.1, -1.2);
  g.add(flag, pole);
  const fpos = flag.geometry.attributes.position, fx = Array.from({ length: fpos.count }, (_, i) => fpos.getX(i));
  g.rotation.x = 0.55;
  g.position.y = -0.4;
  g.userData.tick = t => {
    keys.forEach((k, i) => { const p = Math.sin(t * 9 + k.userData.phase * 3); k.position.y = 0.38 - Math.max(0, p - 0.6) * 0.35; });
    for (let i = 0; i < fpos.count; i++) fpos.setZ(i, Math.sin(fx[i] * 3 + t * 6) * 0.12 * (fx[i] + 0.9));
    fpos.needsUpdate = true;
    g.rotation.y = Math.sin(t * 0.6) * 0.35;
  };
  return g;
})();
Object.values(props).forEach(p => { p.visible = false; groups.intro.add(p); });

// ---------- confetti ----------
const confetti = (() => {
  const N = 260;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
  const data = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, vy: 0, rx: 0, ry: 0, s: 0 }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  mesh.frustumCulled = false;
  return {
    mesh,
    reset(colors) {
      data.forEach((d, i) => {
        d.x = (Math.random() - 0.5) * 16; d.y = 6 + Math.random() * 10; d.z = (Math.random() - 0.5) * 6 - 1;
        d.vy = 1.6 + Math.random() * 2; d.rx = Math.random() * 6; d.ry = Math.random() * 6; d.s = 1 + Math.random() * 3;
        mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
      });
      mesh.instanceColor.needsUpdate = true;
    },
    tick(dt, t) {
      data.forEach((d, i) => {
        d.y -= d.vy * dt;
        if (d.y < -1) d.y = 10 + Math.random() * 3;
        p.set(d.x + Math.sin(t * d.s + i) * 0.4, d.y, d.z);
        q.setFromEuler(e.set(d.rx + t * d.s, d.ry + t * d.s * 0.7, 0));
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
})();
groups.final.add(confetti.mesh);

// ---------- podium ----------
function numberTexture(n, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 256, 256);
  x.font = '170px "Lilita One", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 16; x.strokeStyle = '#1d1a2e'; x.strokeText(n, 128, 140);
  x.fillStyle = '#ffffff'; x.fillText(n, 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const podiumSpots = [{ x: 0, h: 2.3, c: '#ffd23f' }, { x: -2.7, h: 1.6, c: '#c9d3e3' }, { x: 2.7, h: 1.1, c: '#ff8c42' }];
const podiumBlocks = podiumSpots.map((s, i) => {
  const geo = new THREE.BoxGeometry(2.4, s.h, 2.2);
  const side = new THREE.MeshToonMaterial({ color: s.c, gradientMap: gradient });
  const front = new THREE.MeshToonMaterial({ map: numberTexture(i + 1, s.c), gradientMap: gradient });
  const mesh = new THREE.Mesh(geo, [side, side, side, side, front, side]);
  const out = new THREE.Mesh(geo, inkMat);
  out.scale.set(1.03, 1.02, 1.03);
  const g = new THREE.Group();
  g.add(out, mesh);
  g.position.set(s.x, s.h / 2, 0);
  g.userData.h = s.h;
  groups.final.add(g);
  return g;
});

// ---------- actors ----------
const actors = new Map(); // playerId → { blob, label, color }
function actorFor(p) {
  let a = actors.get(p.id);
  if (!a || a.color !== p.color) {
    if (a) a.blob.parent && a.blob.parent.remove(a.blob);
    const blob = makeBlob(p.color, p.id);
    blob.userData.id = p.id;
    const label = document.createElement('div');
    label.className = 's3-label';
    labelsEl.appendChild(label);
    a = { blob, label, color: p.color, x: 0, z: 0, scale: 1, enteredAt: performance.now() / 1000 };
    actors.set(p.id, a);
  }
  return a;
}

// ---------- scene state ----------
let mode = null, data = null, startedAt = 0;
const cam = { pos: new THREE.Vector3(0, 3, 12), look: new THREE.Vector3(0, 1, 0) };
const camTarget = { pos: new THREE.Vector3(0, 3, 12), look: new THREE.Vector3(0, 1, 0) };
const pointer = { x: 0, y: 0 };

function setCamera(px, py, pz, lx, ly, lz, snap) {
  camTarget.pos.set(px, py, pz);
  camTarget.look.set(lx, ly, lz);
  if (snap) { cam.pos.copy(camTarget.pos); cam.look.copy(camTarget.look); }
}

function placeLobby(players) {
  const n = players.length;
  const front = n > 7 ? Math.ceil(n / 2) : n;
  players.forEach((p, i) => {
    const a = actorFor(p);
    const row = i < front ? 0 : 1;
    const k = row ? i - front : i, count = row ? n - front : front;
    const spread = Math.min(2.1, 11 / Math.max(1, count));
    a.x = (k - (count - 1) / 2) * spread;
    a.z = row ? -1.8 : 1.2 - Math.abs(a.x) * 0.12;
    a.y = 0;
    a.scale = 0.95;
    a.labelText = `<b>${A.escape(p.name)}</b>${p.id === A.state.hostId ? '<span>👑 host</span>' : p.id === A.myId() ? '<span>you</span>' : ''}`;
    a.placed = true;
    groups.lobby.add(a.blob);
  });
}

function placeStandings(players, max) {
  const sorted = players.slice().sort((a, b) => b.total - a.total);
  const n = sorted.length;
  const spread = Math.min(2.4, 14 / Math.max(1, n));
  sorted.forEach((p, i) => {
    const a = actorFor(p);
    a.x = (i - (n - 1) / 2) * spread;
    a.z = 0;
    a.scale = Math.min(0.85, spread / 2.6);
    a.fromH = 0.2 + 3.4 * (p.prevTotal / max);
    a.toH = 0.2 + 3.4 * (p.total / max);
    const gain = p.total - p.prevTotal;
    a.labelText = `<i>#${i + 1}</i><b>${A.escape(p.name)}</b><span>${p.total}${gain ? ` <em>+${gain}</em>` : ''}</span>`;
    if (!a.column) {
      a.column = outlined(new THREE.BoxGeometry(1, 1, 1), new THREE.Color(p.color).getHex(), 0.04);
    }
    a.column.scale.set(spread * 0.62, a.fromH, spread * 0.62);
    a.placed = true;
    groups.standings.add(a.column, a.blob);
  });
}

function placeFinal(players) {
  const sorted = players.slice().sort((a, b) => b.total - a.total);
  sorted.forEach((p, i) => {
    const a = actorFor(p);
    if (i < 3) {
      a.x = podiumSpots[i].x; a.z = 0; a.y = podiumSpots[i].h; a.scale = 1;
    } else {
      const k = i - 3, n = sorted.length - 3;
      a.x = (k - (n - 1) / 2) * 1.6; a.z = 2.6; a.y = 0; a.scale = 0.6;
    }
    a.rank = i;
    a.labelText = `<b>${A.escape(p.name)}</b><span>${p.total}</span>`;
    a.placed = true;
    groups.final.add(a.blob);
  });
}

function sync(state, prev) {
  const phase = state ? state.phase : null;
  const next = ({ lobby: 'lobby', intro: 'intro', standings: 'standings', final: 'final' })[phase] || null;
  const changed = next !== mode;
  mode = next;
  document.body.classList.toggle('has3d-scene', !!mode);
  canvas.style.display = mode ? 'block' : 'none';
  labelsEl.style.display = mode ? 'block' : 'none';
  Object.entries(groups).forEach(([k, g]) => { g.visible = k === mode; });
  for (const a of actors.values()) a.placed = false;
  const tidy = () => {
    // Anyone not in this scene leaves the stage.
    for (const a of actors.values()) {
      if (a.placed) continue;
      a.blob.parent && a.blob.parent.remove(a.blob);
      if (a.column && a.column.parent) a.column.parent.remove(a.column);
      a.label.style.display = 'none';
      a.labelText = null;
    }
  };
  if (!mode) { tidy(); return; }
  if (changed) startedAt = performance.now() / 1000;
  const players = state.players.filter(p => p.connected || p.total > 0);

  if (mode === 'lobby') {
    placeLobby(state.players.filter(p => p.connected));
    setCamera(0, 3.4, 13.5, 0, 1.1, 0, changed);
  } else if (mode === 'intro') {
    Object.entries(props).forEach(([k, p]) => { p.visible = k === state.round.mode; });
    setCamera(0, 1.0, 12.5, 0, 0.2, 0, changed);
  } else if (mode === 'standings') {
    placeStandings(players, Math.max(1, ...players.map(p => p.total)));
    setCamera(0, 3.4, 22, 0, 3.1, 0, changed);
  } else if (mode === 'final') {
    placeFinal(players);
    setCamera(0, 3.2, 18.5, 0, 2.7, 0, changed);
    if (changed) confetti.reset(players.map(p => p.color).concat(['#ffd23f', '#ff5d8f']));
  }
  tidy();
  for (const a of actors.values()) if (a.labelText) { a.label.innerHTML = a.labelText; a.label.style.setProperty('--c', a.color); }
  if (changed) for (const a of actors.values()) a.blob.userData.hopAt = performance.now() / 1000 + Math.random() * 0.6;
}

// ---------- loop ----------
let last = performance.now() / 1000;
const v = new THREE.Vector3();
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Pull back a little on narrow windows so everyone fits.
  camera.fov = w / h < 1.2 ? 48 : 32;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

function loop() {
  requestAnimationFrame(loop);
  if (!mode) return;
  const t = performance.now() / 1000, dt = Math.min(0.05, t - last);
  last = t;
  const since = t - startedAt;

  cam.pos.lerp(camTarget.pos, 0.06);
  cam.look.lerp(camTarget.look, 0.06);
  camera.position.copy(cam.pos);
  camera.position.x += pointer.x * 0.6;
  camera.position.y += pointer.y * 0.3;
  camera.lookAt(cam.look);

  floaters.children.forEach((f, i) => {
    f.rotation.x += f.userData.spin * dt;
    f.rotation.y += f.userData.spin * 0.7 * dt;
    f.position.y = f.userData.y0 + Math.sin(t + i) * 0.3;
  });

  if (mode === 'lobby') {
    groups.lobby.children.forEach(c => { if (c.userData.bulb != null) c.material.color.setHex(Math.floor(t * 4 + c.userData.bulb) % 3 ? 0xfff3c4 : 0xff5d8f); });
  }
  if (mode === 'intro') {
    Object.values(props).forEach(p => { if (p.visible) { p.userData.tick(t); p.scale.setScalar(0.72 * ease(since / 0.6)); } });
  }

  for (const a of actors.values()) {
    const b = a.blob;
    if (!b.parent) continue;
    // Drop in when first shown
    const drop = Math.max(0, 1 - (t - a.enteredAt) / 0.7);
    let y = a.y || 0;
    if (mode === 'standings') {
      const k = ease((since - 0.3) / 1.4);
      const h = a.fromH + (a.toH - a.fromH) * k;
      a.column.scale.y = h;
      a.column.position.set(a.x, h / 2, a.z);
      y = h;
    }
    b.position.set(a.x, y + drop * drop * 8, a.z);
    b.scale.setScalar(a.scale);
    // Look toward the mouse
    b.rotation.y += ((pointer.x * 0.7 - a.x * 0.04) - b.rotation.y) * 0.08;
    if (mode === 'final' && a.rank === 0 && (t - b.userData.hopAt) > 1.1) b.userData.hopAt = t;
    animateBlob(b, t);

    if (a.labelText) {
      v.set(a.x, y + (mode === 'standings' || mode === 'final' ? -0.15 : -0.2), a.z + 1.1).project(camera);
      if (mode === 'standings' || mode === 'final') v.set(a.x, y + 2.75 * a.scale, a.z).project(camera);
      const x = (v.x + 1) / 2 * window.innerWidth, yy = (1 - v.y) / 2 * window.innerHeight;
      a.label.style.display = 'block';
      a.label.style.transform = `translate(${x}px, ${yy}px) translate(-50%, ${mode === 'lobby' ? '0' : '-100%'})`;
    }
  }
  if (mode === 'final') confetti.tick(dt, t);
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

// ---------- interaction ----------
const ray = new THREE.Raycaster();
window.addEventListener('pointermove', e => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
});
window.addEventListener('pointerdown', e => {
  if (!mode || e.target.closest('button, input, a, form, .card, .s3-ui')) return;
  ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1)), camera);
  const blobs = [...actors.values()].filter(a => a.blob.parent).map(a => a.blob);
  if (mode === 'intro') { const p = Object.values(props).find(p => p.visible); if (p) p.rotation.y += 0; }
  const hit = ray.intersectObjects(blobs, true)[0];
  if (!hit) return;
  let o = hit.object;
  while (o && o.userData.id == null) o = o.parent;
  if (o) { const t = performance.now() / 1000; o.userData.hopAt = t; o.userData.spinAt = t + 0.1; }
});

// ---------- avatar pictures for the 2D screens ----------
const shot = (() => {
  let r2;
  try { r2 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return null; }
  r2.setSize(180, 180);
  r2.setPixelRatio(1);
  const s2 = new THREE.Scene();
  s2.add(new THREE.HemisphereLight(0xffffff, 0xffe2c0, 1.6));
  const l = new THREE.DirectionalLight(0xffffff, 2.2);
  l.position.set(4, 9, 7);
  s2.add(l);
  const c2 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  c2.position.set(0.45, 1.5, 5.3);
  c2.lookAt(0, 1.25, 0);
  const cache = new Map();
  return (id, color) => {
    const key = id + color;
    if (cache.has(key)) return cache.get(key);
    const b = makeBlob(color, id);
    b.rotation.y = -0.15;
    s2.add(b);
    r2.render(s2, c2);
    const url = r2.domElement.toDataURL('image/png');
    s2.remove(b);
    cache.set(key, url);
    return url;
  };
})();

A.stage3d = { sync };
A.avatarURL = p => (shot ? shot(p.id, p.color) : null);
document.body.classList.add('has3d');
if (A.state) A.render();
