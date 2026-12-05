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
  const tex = new THREE.DataTexture(new Uint8Array([95, 165, 215, 255]), 4, 1, THREE.RedFormat) // four crisp bands of light;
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
// Every option from shared/looks.js, built from simple shapes with toon shading and ink outlines.
const Looks = window.Looks;
const SHAPES = { round: [1, 0.94, 1], tall: [0.86, 1.14, 0.86], squish: [1.16, 0.78, 1.1], bean: [0.92, 1.04, 0.92] };
const ink = () => flatInk;
const surf = (x, y) => Math.sqrt(Math.max(0, 1 - x * x - y * y));

function starShape(r1, r2, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? r2 : r1;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}
function heartShape(k) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9 * k);
  s.bezierCurveTo(-1.1 * k, -0.1 * k, -0.9 * k, 0.8 * k, 0, 0.35 * k);
  s.bezierCurveTo(0.9 * k, 0.8 * k, 1.1 * k, -0.1 * k, 0, -0.9 * k);
  return s;
}
const flat3 = (shape, depth = 0.05) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
  g.center();
  return g;
};
function at(obj, x, y, z, s) { obj.position.set(x, y, z); if (s != null) (Array.isArray(s) ? obj.scale.set(...s) : obj.scale.setScalar(s)); return obj; }
const sph = (color, k = 0.12) => outlined(SMALL_SPHERE, color, k);

const EX = 0.3, EY = 0.17; // eye spacing and height, shared with glasses
const IRIS_MAT = new THREE.MeshToonMaterial({ color: 0x5b3a22, gradientMap: gradient });
function makeEyes(kind) {
  const g = new THREE.Group();
  const ex = EX, ey = EY;
  const bigEye = (x, y, r, px = 0.05, py = 0.02, pr = 0.12) => {
    const z = surf(x, y);
    g.add(at(sph(0xffffff, 0.12), x, y, z - 0.06, r));
    // A coloured iris ring around the pupil, a big highlight and a small one
    g.add(at(new THREE.Mesh(SMALL_SPHERE, IRIS_MAT), x + px, y + py, z + r * 0.69, [pr * 1.32, pr * 1.36, 0.07]));
    g.add(at(new THREE.Mesh(SMALL_SPHERE, flatInk), x + px, y + py, z + r * 0.72, [pr * 0.82, pr * 0.86, 0.07]));
    g.add(at(new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff })), x + px - pr * 0.38, y + py + pr * 0.42, z + r * 0.8, 0.038));
    g.add(at(new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff })), x + px + pr * 0.4, y + py - pr * 0.4, z + r * 0.8, 0.016));
  };
  const arc = (x, y, up) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 18, Math.PI), flatInk);
    if (!up) m.rotation.z = Math.PI;
    g.add(at(m, x, y, surf(x, y) + 0.01));
  };
  for (const s of [-1, 1]) {
    const x = s * ex;
    switch (kind) {
      case 'big': bigEye(x, ey, 0.22); break;
      case 'dots': case 'angry': g.add(at(new THREE.Mesh(SMALL_SPHERE, flatInk), x, ey, surf(x, ey) + 0.01, [0.11, 0.14, 0.07])); break;
      case 'happy': arc(x, ey - 0.03, true); break;
      case 'sleepy': {
        arc(x, ey + 0.02, false);
        g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), flatInk), x, ey + 0.1, surf(x, ey + 0.1) + 0.01));
        break;
      }
      case 'wink': if (s < 0) bigEye(x, ey, 0.22); else arc(x, ey - 0.03, true); break;
      case 'googly': bigEye(x, ey + 0.02, 0.25, s < 0 ? -0.06 : 0.08, s < 0 ? 0.08 : -0.06, 0.09); break;
      case 'hearts': {
        const h = outlined(flat3(heartShape(0.16)), 0xff3b5c, 0.1);
        g.add(at(h, x, ey, surf(x, ey) + 0.02));
        break;
      }
      case 'stars': {
        const st = outlined(flat3(starShape(0.19, 0.08)), 0xffd23f, 0.12);
        g.add(at(st, x, ey, surf(x, ey) + 0.02));
        break;
      }
    }
    if (kind === 'angry') {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), flatInk);
      brow.rotation.z = s * 0.45;
      g.add(at(brow, x * 0.9, ey + 0.2, surf(x * 0.9, ey + 0.2) + 0.01));
    }
  }
  if (kind === 'cyclops') {
    bigEye(0, ey + 0.04, 0.34, 0.04, 0, 0.15);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.05), flatInk);
    g.add(at(brow, 0, ey + 0.46, surf(0, ey + 0.46) + 0.03));
  }
  return g;
}

// Where the upper teeth hang from, for each mouth
const TEETH_Y = { smile: -0.31, smirk: -0.3, tongue: -0.31, grin: -0.13, open: -0.12, shocked: -0.17, flat: -0.28 };

function makeMouth(kind) {
  const g = new THREE.Group();
  const dark = new THREE.MeshBasicMaterial({ color: 0x3a1020, side: THREE.DoubleSide });
  const pink = toon(0xff6b8a);
  if (kind === 'smile' || kind === 'tongue') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 24, Math.PI), flatInk);
    m.rotation.z = Math.PI; m.rotation.x = 0.2;
    g.add(at(m, 0, -0.12, 0.96));
    if (kind === 'tongue') g.add(at(outlined(SMALL_SPHERE, 0xff6b8a, 0.15), 0.05, -0.38, 0.9, [0.1, 0.13, 0.06]));
  } else if (kind === 'grin') {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24, Math.PI, Math.PI), dark);
    m.rotation.x = -0.15;
    g.add(at(m, 0, -0.12, 0.985));
    g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.11, 16, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6b8a, side: THREE.DoubleSide })), 0, -0.27, 0.975));
  } else if (kind === 'open') {
    g.add(at(outlined(SMALL_SPHERE, 0x3a1020, 0.1), 0, -0.26, surf(0, -0.26) - 0.02, [0.13, 0.15, 0.05]));
    g.add(at(new THREE.Mesh(SMALL_SPHERE, toon(0xff6b8a)), 0, -0.33, surf(0, -0.33) + 0.0, [0.08, 0.05, 0.03]));
  } else if (kind === 'shocked') {
    g.add(at(new THREE.Mesh(SMALL_SPHERE, toon(0x3a1020)), 0, -0.28, 0.95, [0.1, 0.12, 0.05]));
    g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 24), flatInk), 0, -0.28, 0.965));
  } else if (kind === 'smirk') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 24, Math.PI * 0.6), flatInk);
    m.rotation.z = Math.PI * 1.25; m.rotation.x = 0.2;
    g.add(at(m, 0.06, -0.14, 0.96));
  } else if (kind === 'flat') {
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.04), flatInk), 0, -0.27, surf(0, -0.27) + 0.01));
  }
  return g;
}

// ---------- detail kit: painted textures, crisper shading, tapered tubes ----------
// Textures are painted once on small canvases (fabric ribs, stitching, felt, metal shine, wood grain)
// and multiplied by each part's colour, so a beanie looks knitted and a crown looks like metal.
const texCache = new Map();
function paintTex(key, w, h, draw, repeat) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  texCache.set(key, t);
  return t;
}
const noise = (x, w, h, amt, n = 1800) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * amt})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };
const TEX = {
  // Knit: vertical ribs of little V stitches
  knit: () => paintTex('knit', 256, 256, (x, w, h) => {
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, h);
    for (let c = 0; c < 16; c++) for (let r = 0; r < 22; r++) {
      const cx = c * 16 + 8, cy = r * 12 + 4;
      x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(cx - 6, cy); x.quadraticCurveTo(cx - 3, cy + 8, cx, cy + 10); x.quadraticCurveTo(cx + 3, cy + 8, cx + 6, cy); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx - 4, cy + 1); x.lineTo(cx - 1, cy + 7); x.stroke();
    }
    for (let c = 0; c < 16; c++) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(c * 16, 0, 1.5, h); }
  }, [3, 2]),
  // Cuff ribbing: bold vertical ribs
  rib: () => paintTex('rib', 128, 32, (x, w, h) => {
    for (let c = 0; c < 16; c++) { const g = x.createLinearGradient(c * 8, 0, c * 8 + 8, 0); g.addColorStop(0, '#bdbdbd'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#bdbdbd'); x.fillStyle = g; x.fillRect(c * 8, 0, 8, h); }
  }, [6, 1]),
  // Felt / cotton: soft speckle
  felt: () => paintTex('felt', 128, 128, (x, w, h) => { x.fillStyle = '#ededed'; x.fillRect(0, 0, w, h); noise(x, w, h, 0.12, 2600); }, [3, 3]),
  // Cap panels: six seams with stitching, sewn from the button down
  panels: () => paintTex('panels', 512, 256, (x, w, h) => {
    x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, w, h); noise(x, w, h, 0.06, 2000);
    for (let i = 0; i < 6; i++) {
      const px = (i / 6) * w;
      x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(px - 1.5, 0, 3, h);
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.5; x.setLineDash([5, 5]);
      for (const d of [-7, 7]) { x.beginPath(); x.moveTo(px + d, 0); x.lineTo(px + d, h); x.stroke(); }
      x.setLineDash([]);
    }
    // a row of stitching around the bottom edge
    x.strokeStyle = 'rgba(255,255,255,.7)'; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(0, h - 18); x.lineTo(w, h - 18); x.stroke(); x.setLineDash([]);
  }),
  // Brim: arcs of stitching
  brim: () => paintTex('brim', 256, 256, (x, w, h) => {
    x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 2; x.setLineDash([7, 6]);
    for (const r of [40, 70, 100]) { x.beginPath(); x.arc(w / 2, h / 2, r, 0, Math.PI * 2); x.stroke(); }
    x.setLineDash([]);
  }),
  // Party-hat stripes and dots
  party: () => paintTex('party', 256, 256, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    for (let i = -8; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(255,214,63,.95)' : 'rgba(255,255,255,0)'; x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 16 + 64, h); x.lineTo(i * 32 + 64, h); x.fill(); }
    for (let i = 0; i < 40; i++) { x.fillStyle = ['#ff5d8f', '#2ec4b6', '#ffffff'][i % 3]; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 3, 0, Math.PI * 2); x.fill(); }
  }),
  // Metal: bright bands of reflection (gold, steel)
  metal: () => paintTex('metal', 256, 64, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    [[0, '#8a8a8a'], [0.18, '#ffffff'], [0.32, '#c8c8c8'], [0.55, '#7a7a7a'], [0.75, '#e6e6e6'], [1, '#9a9a9a']].forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 2;
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 16 + 8, h * 0.3); x.lineTo(i * 16 + 4, h * 0.5); x.lineTo(i * 16 + 8, h * 0.7); x.lineTo(i * 16 + 12, h * 0.5); x.closePath(); x.stroke(); } // engraving
  }, [3, 1]),
  shine: () => paintTex('shine', 128, 128, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h);
    [[0, '#b0b0b0'], [0.35, '#ffffff'], [0.45, '#dcdcdc'], [0.7, '#9a9a9a'], [1, '#d8d8d8']].forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }),
  // Leather / straw for the cowboy hat
  leather: () => paintTex('leather', 256, 256, (x, w, h) => {
    x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h); noise(x, w, h, 0.14, 3500);
    x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = 1;
    for (let i = 0; i < 60; i++) { x.beginPath(); const sx = Math.random() * w, sy = Math.random() * h; x.moveTo(sx, sy); x.lineTo(sx + 8 + Math.random() * 20, sy + (Math.random() - 0.5) * 6); x.stroke(); }
  }, [2, 2]),
  // Satin band: a soft sheen
  satin: () => paintTex('satin', 128, 32, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#a0a0a0'); g.addColorStop(0.45, '#ffffff'); g.addColorStop(1, '#8a8a8a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }, [4, 1]),
  // Chef's toque pleats
  pleats: () => paintTex('pleats', 256, 64, (x, w, h) => {
    for (let i = 0; i < 24; i++) { const g = x.createLinearGradient(i * 10.7, 0, i * 10.7 + 10.7, 0); g.addColorStop(0, '#d6d6d6'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#cfcfcf'); x.fillStyle = g; x.fillRect(i * 10.7, 0, 11, h); }
  }, [2, 1]),
  // Leaf veins
  leafvein: () => paintTex('leafvein', 128, 128, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(0,60,0,.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
    x.lineWidth = 1.5; for (let i = 1; i < 7; i++) { x.beginPath(); x.moveTo(i * 18, h / 2); x.lineTo(i * 18 + 16, h / 2 - 30); x.moveTo(i * 18, h / 2); x.lineTo(i * 18 + 16, h / 2 + 30); x.stroke(); }
  }),
  // Polka dots for the bow
  dots: () => paintTex('dots', 128, 128, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,1)';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.fillStyle = '#ffe3ee'; x.beginPath(); x.arc(c * 32 + (r % 2) * 16 + 8, r * 32 + 16, 6, 0, Math.PI * 2); x.fill(); }
  }, [2, 2]),
  // Shoe sole: tread lines
  tread: () => paintTex('tread', 128, 32, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 16; i++) x.fillRect(i * 8, 0, 2, h); }, [4, 1]),
};
// A toon material with a texture painted over the colour, and optional extra shine
const sharpGradient = gradient;
function toonTex(color, texName, opts = {}) {
  const key = 'tt' + color + texName + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: sharpGradient, map: texName ? TEX[texName]() : null, ...opts });
  matCache.set(key, m);
  return m;
}
// Shiny metal (gold, steel): standard material so it catches the lights
function metal(color, rough = 0.28) {
  const key = 'mt' + color + rough;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: rough, map: TEX.metal(), emissive: new THREE.Color(color).multiplyScalar(0.38) }));
  return matCache.get(key);
}
// A mesh plus its ink outline, using any material
function inked(geo, mat, k = 0.06) {
  const g = new THREE.Group();
  const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(1 + k);
  g.add(o, new THREE.Mesh(geo, mat));
  return g;
}
// A tube along points that tapers from r0 to r1, with an outline; for horns, mustaches, springs
function taper(points, r0, r1, mat, outline = 0.35, seg = 32) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const mk = k => {
    const geo = new THREE.TubeGeometry(curve, seg, 1, 12, false);
    const pos = geo.attributes.position, n = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, r = (r0 + (r1 - r0) * t) * k;
      curve.getPointAt(t, c);
      for (let j = 0; j <= 12; j++) {
        const idx = i * 13 + j;
        n.fromBufferAttribute(pos, idx).sub(c).normalize().multiplyScalar(r).add(c);
        pos.setXYZ(idx, n.x, n.y, n.z);
      }
    }
    geo.computeVertexNormals();
    return geo;
  };
  const g = new THREE.Group();
  if (outline) g.add(new THREE.Mesh(mk(1 + outline), inkMat));
  g.add(new THREE.Mesh(mk(1), mat));
  return g;
}
// A fluffy pom-pom: a cluster of little balls
function pompom(color, r) {
  const g = new THREE.Group();
  g.add(at(new THREE.Mesh(SMALL_SPHERE, inkMat), 0, 0, 0, r * 1.12));
  const m = toonTex(color, 'felt');
  const rr = rng(hash('pom' + color));
  for (let i = 0; i < 14; i++) {
    const v = new THREE.Vector3(rr() - 0.5, rr() - 0.5, rr() - 0.5).normalize().multiplyScalar(r * 0.55);
    g.add(at(new THREE.Mesh(SMALL_SPHERE, m), v.x, v.y, v.z, r * 0.55));
  }
  return g;
}
// A rounded box (for teeth, plates, patches), centred on the origin
function roundBox(w, h, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: Math.min(r, d) * 0.6, bevelThickness: d * 0.4, bevelSegments: 3, curveSegments: 6 });
  g.center();
  return g;
}

// A soft glossy highlight, like light catching a rubber toy
const glossMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.7, map: paintTex('gloss', 128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}) });
function gloss(parent, nx, ny, nz, sx, sy, r = 1) {
  const n = new THREE.Vector3(nx, ny, nz).normalize();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), glossMat);
  m.position.copy(n).multiplyScalar(r * 1.005);
  m.lookAt(n.clone().multiplyScalar(r * 3));
  parent.add(m);
  return m;
}

// ---------- teeth: rounded, shaded, with a glint; braces with brackets and a wire ----------
const IVORY = 0xfffbf0;
function makeTeeth(kind, mouth) {
  const g = new THREE.Group();
  if (kind === 'none') return g;
  const y0 = TEETH_Y[mouth] ?? -0.3;
  const clampA = v => Math.asin(Math.max(-0.85, Math.min(0.85, v)));
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const tooth = (x, w = 0.1, h = 0.14, mat = toonTex(IVORY, null), rot = 0) => {
    const t = inked(roundBox(w, h, 0.035, w * 0.3), mat, 0.12);
    const y = y0 - h / 2;
    t.rotation.set(-clampA(y) * 0.8, clampA(x) * 0.8, rot);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.2, h * 0.45), glint);
    gl.position.set(-w * 0.2, h * 0.1, 0.034); t.add(gl);
    g.add(at(t, x, y, surf(x, y) + 0.012));
    return t;
  };
  if (kind === 'buck') { tooth(-0.054, 0.1, 0.16); tooth(0.054, 0.1, 0.16); }
  if (kind === 'gap') { tooth(-0.09, 0.1, 0.14); tooth(0.09, 0.1, 0.14); }
  if (kind === 'snaggle') {
    const t = tooth(0.07, 0.095, 0.16, toonTex(0xfff1cc, null), 0.38);
    // a chip out of the corner
    t.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.026, 3), new THREE.MeshBasicMaterial({ color: 0x3a1020 })), 0.034, -0.07, 0.036));
  }
  if (kind === 'gold') {
    tooth(-0.1, 0.09, 0.12); tooth(0.1, 0.09, 0.12);
    const gt = tooth(0, 0.09, 0.12, metal(0xffc93a, 0.18));
    const spark = new THREE.Mesh(flat3(starShape(0.045, 0.014, 4), 0.005), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    gt.add(at(spark, 0.03, 0.045, 0.045));
    g.userData.sparkle = spark;
  }
  if (kind === 'braces') {
    const xs = [-0.15, -0.05, 0.05, 0.15], steel = metal(0xc9d2dc, 0.22);
    xs.forEach(x => { const t = tooth(x, 0.088, 0.1); t.add(at(inked(new THREE.BoxGeometry(0.036, 0.032, 0.02), steel, 0.15), 0, -0.005, 0.042)); });
    const pts = []; for (let i = 0; i <= 12; i++) { const x = -0.2 + (0.4 * i) / 12, y = y0 - 0.055; pts.push([x, y, surf(x, y) + 0.065]); }
    g.add(taper(pts, 0.009, 0.009, steel, 0.4, 24));
  }
  if (kind === 'fangs') {
    for (const s of [-1, 1]) {
      const x = s * 0.11, z = surf(x, y0) + 0.02;
      g.add(taper([[x, y0 + 0.01, z], [x + s * 0.008, y0 - 0.08, z + 0.012], [x + s * 0.02, y0 - 0.18, z + 0.03]], 0.042, 0.004, toonTex(IVORY, null), 0.25, 16));
    }
  }
  return g;
}

// ---------- glasses, monocle, patch, mustache ----------
TEX.lens = () => paintTex('lens', 128, 128, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4a3a78'); g.addColorStop(0.55, '#141222'); g.addColorStop(1, '#2a2240');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.moveTo(20, 0); x.lineTo(48, 0); x.lineTo(10, h); x.lineTo(-18, h); x.fill();
  x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.moveTo(60, 0); x.lineTo(70, 0); x.lineTo(32, h); x.lineTo(22, h); x.fill();
});
function makeFace(kind, eyes) {
  const g = new THREE.Group();
  // A one-eyed (cyclops) character gets a single big lens in the middle instead of a pair
  const one = eyes === 'cyclops';
  const ex = EX, ey = EY, front = (one ? surf(0, ey + 0.04) + 0.14 : surf(ex, ey)) + 0.2; // the big eye bulges, so sit further out
  const LENS = one ? [0] : [-ex, ex], K = one ? 1.75 : 1, ly = one ? ey + 0.04 : ey;
  const frameMat = toonTex(0x1d1a2e, null), glass = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22 });
  // Arms from the outer edge of each lens back along the side of the head to the ear
  // Arms from the outer edge of each lens, hugging the side of the head back to the ear
  const arms = (y, mat, from) => {
    for (const s of [-1, 1]) {
      const pts = [[s * from, y, front - 0.02]];
      for (let i = 1; i <= 10; i++) { const t = i / 10, x = from + t * (0.99 - from), yy = y - t * 0.06; pts.push([s * x, yy, Math.max(0.02, Math.sqrt(Math.max(0, 1 - x * x - yy * yy))) + 0.035 - (i === 1 ? -0.06 : 0)]); }
      g.add(taper(pts, 0.022, 0.018, mat, 0.4, 24));
    }
  };
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
  if (kind === 'specs') {
    for (const cx of LENS) {
      const rim = inked(new THREE.TorusGeometry(0.2 * K, 0.034 * Math.sqrt(K), 14, 48), frameMat, 0.2);
      g.add(at(rim, cx, ly, front, [1, 0.88, 1]));
      g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.19 * K, 40), glass), cx, ly, front - 0.005, [1, 0.88, 1]));
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.18), shineMat); sh.rotation.z = -0.6;
      g.add(at(sh, cx - 0.06 * K, ly + 0.04 * K, front + 0.01));
    }
    if (!one) g.add(taper([[-0.12, ey + 0.03, front], [0, ey + 0.07, front + 0.03], [0.12, ey + 0.03, front]], 0.024, 0.024, frameMat, 0.35, 12));
    arms(ly, frameMat, one ? 0.2 * K : ex + 0.2);
  }
  if (kind === 'shades') {
    const lens = new THREE.MeshBasicMaterial({ map: TEX.lens() });
    for (const cx of LENS) {
      const l = new THREE.Group();
      const o = new THREE.Mesh(SMALL_SPHERE, inkMat); o.scale.setScalar(1.1);
      l.add(o, new THREE.Mesh(SMALL_SPHERE, lens));
      g.add(at(l, cx, ly + 0.01, front - 0.02, [0.28 * K, 0.21 * K, 0.045]));
      const rimTop = taper([[cx - 0.27 * K, ly + 0.13 * K, front - 0.02], [cx, ly + 0.2 * K, front + 0.01], [cx + 0.27 * K, ly + 0.13 * K, front - 0.02]], 0.028, 0.028, frameMat, 0.3, 16);
      g.add(rimTop);
    }
    if (!one) g.add(taper([[-0.1, ey + 0.08, front], [0, ey + 0.1, front + 0.02], [0.1, ey + 0.08, front]], 0.026, 0.026, frameMat, 0.3, 12));
    arms(ly + 0.08 * K, frameMat, one ? 0.27 * K : ex + 0.26);
  }
  if (kind === 'starglasses') {
    const pink = toonTex(0xff5d8f, null), tint = new THREE.MeshBasicMaterial({ color: 0xff9ec2, transparent: true, opacity: 0.35 });
    for (const cx of LENS) {
      const sh = starShape(0.3 * K, 0.155 * K);
      sh.holes.push(new THREE.Path(starShape(0.22 * K, 0.11 * K).getPoints().reverse()));
      g.add(at(inked(flat3(sh, 0.04), pink, 0.06), cx, ly, front));
      g.add(at(new THREE.Mesh(new THREE.ShapeGeometry(starShape(0.22 * K, 0.11 * K)), tint), cx, ly, front - 0.01));
      for (let k = 0; k < 3; k++) g.add(at(new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff })), cx + Math.cos(k * 2.1) * 0.22 * K, ly + Math.sin(k * 2.1) * 0.22 * K, front + 0.035, 0.016)); // rhinestones
    }
    if (!one) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.035), pink), 0, ey + 0.02, front));
    arms(ly, pink, one ? 0.3 * K : ex + 0.28);
  }
  if (kind === 'monocle') {
    const mx = one ? 0 : ex, my = ly, M = one ? 1.6 : 1;
    const gold = metal(0xffc93a, 0.2);
    g.add(at(inked(new THREE.TorusGeometry(0.22 * M, 0.038, 14, 48), gold, 0.2), mx, my, front));
    g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.21 * M, 40), glass), mx, my, front - 0.005));
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.2), shineMat); sh.rotation.z = -0.6; g.add(at(sh, mx - 0.07 * M, my + 0.05 * M, front + 0.01));
    // A little chain hanging from the rim down past the cheek
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = mx + 0.2 * M + t * 0.28, y = my - 0.12 - Math.sin(t * Math.PI) * 0.32 - t * 0.12; pts.push([x, y, surf(Math.min(0.95, x), y) + 0.05]); }
    g.add(taper(pts, 0.014, 0.014, gold, 0.3, 28));
  }
  if (kind === 'eyepatch') {
    const px = one ? 0 : -ex, P = one ? 1.6 : 1; // over the only eye on a cyclops
    const patch = inked(new THREE.SphereGeometry(1, 32, 16), toonTex(0x1a1822, 'felt'), 0.08);
    g.add(at(patch, px, ly, front - 0.03, [0.23 * P, 0.2 * P, 0.05]));
    const stitch = new THREE.Mesh(new THREE.TorusGeometry(0.155 * P, 0.006, 6, 40), new THREE.MeshBasicMaterial({ color: 0x77738a }));
    g.add(at(stitch, px, ly, front + 0.022, [1.05, 0.9, 1]));
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, x = px - 0.2 * (P - 1) - t * 0.62, y = ly + t * 0.42; pts.push([x, y, surf(x, y) + 0.025]); }
    g.add(taper(pts, 0.026, 0.026, toonTex(0x1a1822, null), 0.3, 24));
    const pts2 = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = px + 0.18 * P + t * 0.6, y = ly + 0.04 + t * 0.32; pts2.push([x, y, surf(Math.min(0.9, x), y) + 0.025]); }
    g.add(taper(pts2, 0.024, 0.024, toonTex(0x1a1822, null), 0.3, 16));
  }
  if (kind === 'mustache') {
    // A handlebar: thick in the middle, tapering out and curling up at the tips
    const brown = toonTex(0x5a341a, 'felt');
    for (const s of [-1, 1]) {
      const pts = [[0, -0.05], [s * 0.12, -0.1], [s * 0.24, -0.09], [s * 0.33, -0.03], [s * 0.36, 0.04], [s * 0.31, 0.07]].map(([x, y]) => [x, y, surf(x, y) + 0.05]);
      g.add(taper(pts, 0.08, 0.014, brown, 0.3, 28));
    }
    g.add(at(inked(SMALL_SPHERE, brown, 0.15), 0, -0.055, surf(0, -0.055) + 0.04, [0.08, 0.06, 0.05]));
  }
  return g;
}

// ---------- hats ----------
TEX.seg = colors => paintTex('seg' + colors.join(), 256, 64, (x, w, h) => { colors.forEach((c, i) => { x.fillStyle = c; x.fillRect((i / colors.length) * w, 0, w / colors.length + 1, h); }); noise(x, w, h, 0.05, 600); });
// Bend a flat disc: lift the sides (k) and drop the front and back (k2), like a real brim
function bentDisc(r, h, k, k2 = 0, seg = 64) {
  const geo = new THREE.CylinderGeometry(r, r, h, seg, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + k * (x / r) ** 2 * r - k2 * (z / r) ** 2 * r); }
  geo.computeVertexNormals();
  return geo;
}
function makeHat(kind) {
  const g = new THREE.Group();
  const dome = (r, mat, k = 0.05, squash = 1) => { const d = inked(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat, k); d.scale.y = squash; return d; };
  switch (kind) {
    case 'party': {
      const cone = new THREE.Group();
      cone.add(inked(new THREE.ConeGeometry(0.36, 0.8, 40, 1, true), toonTex(0x4d7cff, 'party', { side: THREE.DoubleSide }), 0.05));
      // a ruffled trim around the base
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; cone.add(at(new THREE.Mesh(SMALL_SPHERE, toonTex(0xffd23f, 'felt')), Math.cos(a) * 0.36, -0.4, Math.sin(a) * 0.36, [0.07, 0.05, 0.07])); }
      cone.add(at(pompom(0xffffff, 0.12), 0, 0.42, 0));
      cone.rotation.z = -0.25;
      g.add(at(cone, 0.12, 0.33, 0));
      break;
    }
    case 'cap': {
      const red = 0xff5d8f;
      g.add(at(dome(0.68, toonTex(red, 'panels'), 0.04, 0.92), 0, -0.2, 0));
      g.add(at(inked(new THREE.SphereGeometry(0.07, 16, 10), toonTex(red, 'felt'), 0.2), 0, 0.43, 0, [1, 0.5, 1])); // button
      const brim = inked(bentDisc(0.44, 0.045, 0.1, 0.02), toonTex(new THREE.Color(red).multiplyScalar(0.85).getHex(), 'brim'), 0.08);
      g.add(at(brim, 0, -0.17, 0.56, [1, 1, 1.3]));
      // a round patch with a star on the front
      const patch = new THREE.Group();
      patch.add(inked(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 32), toonTex(0xffffff, 'felt'), 0.08));
      const star = new THREE.Mesh(flat3(starShape(0.11, 0.05), 0.02), toonTex(0xffd23f, null)); star.rotation.x = -Math.PI / 2; star.position.y = 0.025; patch.add(star);
      patch.rotation.x = Math.PI / 2 - 0.55;
      g.add(at(patch, 0, 0.06, 0.55));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; g.add(at(new THREE.Mesh(SMALL_SPHERE, flatInk), Math.cos(a) * 0.36, 0.26, Math.sin(a) * 0.36, 0.022)); } // eyelets
      break;
    }
    case 'crown': {
      const gold = metal(0xffc93a, 0.22);
      g.add(at(dome(0.42, toonTex(0xa3122c, 'felt'), 0.04, 0.6), 0, -0.02, 0)); // velvet cap inside
      g.add(at(inked(new THREE.CylinderGeometry(0.46, 0.5, 0.3, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.75, roughness: 0.22, map: TEX.metal(), side: THREE.DoubleSide, emissive: 0x2e2000 }), 0.04), 0, 0.02, 0));
      for (const y of [-0.13, 0.17]) { const r = new THREE.Mesh(new THREE.TorusGeometry(y < 0 ? 0.5 : 0.46, 0.028, 10, 48), gold); r.rotation.x = Math.PI / 2; g.add(at(r, 0, y, 0)); }
      const gems = [0xff2d4e, 0x3d7cff, 0x26d07c];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(at(inked(new THREE.ConeGeometry(0.1, 0.26, 4), gold, 0.1), Math.cos(a) * 0.45, 0.3, Math.sin(a) * 0.45));
        g.add(at(new THREE.Mesh(SMALL_SPHERE, gold), Math.cos(a) * 0.45, 0.45, Math.sin(a) * 0.45, 0.045));
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), new THREE.MeshStandardMaterial({ color: gems[i % 3], metalness: 0.2, roughness: 0.1, emissive: new THREE.Color(gems[i % 3]).multiplyScalar(0.35), flatShading: true }));
        gem.rotation.y = a; gem.scale.set(1, 1.2, 0.6);
        const ga = a + Math.PI / 6;
        g.add(at(gem, Math.cos(ga) * 0.5, 0.02, Math.sin(ga) * 0.5));
      }
      break;
    }
    case 'tophat': {
      const felt = toonTex(0x24222e, 'felt');
      const brimGeo = new THREE.LatheGeometry([[0, 0.03], [0.42, 0.03], [0.66, 0.06], [0.7, 0.08], [0.68, 0.05], [0.6, 0.01], [0.4, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 64);
      g.add(at(inked(brimGeo, felt, 0.03), 0, -0.08, 0));
      g.add(at(inked(new THREE.CylinderGeometry(0.43, 0.39, 0.74, 48), felt, 0.04), 0, 0.31, 0));
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.395, 0.395, 0.13, 48, 1, true), toonTex(0xd3263b, 'satin')), 0, 0.02, 0, [1.01, 1, 1.01]));
      const bow = new THREE.Group();
      for (const s of [-1, 1]) bow.add(at(inked(SMALL_SPHERE, toonTex(0xd3263b, 'satin'), 0.15), s * 0.07, 0, 0, [0.08, 0.06, 0.03]));
      bow.add(at(new THREE.Mesh(SMALL_SPHERE, toonTex(0xa81c2e, null)), 0, 0, 0.01, 0.035));
      bow.rotation.y = Math.PI / 2;
      g.add(at(bow, 0.41, 0.02, 0.06));
      const top = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 48), new THREE.MeshBasicMaterial({ color: 0x5c5870 })); top.rotation.x = Math.PI / 2;
      g.add(at(top, 0, 0.68, 0));
      break;
    }
    case 'beanie': {
      const teal = 0x2ec4b6;
      g.add(at(dome(0.75, toonTex(teal, 'knit'), 0.04, 1.05), 0, -0.24, 0));
      g.add(at(inked(new THREE.CylinderGeometry(0.78, 0.8, 0.24, 64, 1, true), toonTex(new THREE.Color(teal).multiplyScalar(0.88).getHex(), 'rib', { side: THREE.DoubleSide }), 0.03), 0, -0.2, 0));
      g.add(at(pompom(0xfff7e3, 0.2), 0, 0.58, 0));
      break;
    }
    case 'cowboy': {
      const tan = 0xa87342, leather = toonTex(tan, 'leather', { side: THREE.DoubleSide });
      g.add(at(inked(bentDisc(0.98, 0.04, 0.28, 0.04, 72), leather, 0.03), 0, -0.1, 0, [1, 1, 0.86]));
      // The crown: taller in the middle with a pinched crease on top
      const crown = new THREE.LatheGeometry([[0.48, -0.05], [0.48, -0.02], [0.46, 0.1], [0.42, 0.42], [0.34, 0.5], [0.18, 0.44], [0, 0.38]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
      const p = crown.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (y > 0.3) p.setY(i, y - 0.1 * Math.exp(-(x * x) / 0.02)); p.setZ(i, p.getZ(i) * 0.85); }
      crown.computeVertexNormals();
      g.add(at(inked(crown, leather, 0.04), 0, 0.02, 0));
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.485, 0.1, 48, 1, true), toonTex(0x3b2412, 'leather')), 0, 0.03, 0, [1, 1, 0.86]));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add(at(new THREE.Mesh(SMALL_SPHERE, metal(0xd8dde6, 0.2)), Math.cos(a) * 0.49, 0.03, Math.sin(a) * 0.49 * 0.86, 0.025)); }
      break;
    }
    case 'chef': {
      const white = toonTex(0xffffff, 'felt');
      g.add(at(inked(new THREE.CylinderGeometry(0.44, 0.42, 0.34, 48, 1, true), toonTex(0xffffff, 'pleats', { side: THREE.DoubleSide }), 0.04), 0, 0.08, 0));
      g.add(at(inked(new THREE.SphereGeometry(0.56, 32, 20), white, 0.04), 0, 0.42, 0, [1, 0.62, 1]));
      for (const [x, y, z, r] of [[-0.26, 0.5, 0.1, 0.25], [0.26, 0.52, 0.08, 0.26], [0, 0.6, -0.18, 0.27], [0.02, 0.64, 0.2, 0.24], [-0.2, 0.62, -0.22, 0.22], [0.24, 0.6, -0.2, 0.22]]) g.add(at(inked(SMALL_SPHERE, white, 0.05), x, y, z, r));
      break;
    }
    case 'viking': {
      const steel = metal(0xb5bfca, 0.32), brass = metal(0xd4a640, 0.25);
      g.add(at(dome(0.71, steel, 0.04, 1.02), 0, -0.22, 0));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.06, 10, 64), brass); band.rotation.x = Math.PI / 2; g.add(at(band, 0, -0.2, 0));
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.04, 8, 64, Math.PI), brass); ridge.rotation.y = Math.PI / 2; g.add(at(ridge, 0, -0.2, 0));
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.add(at(new THREE.Mesh(SMALL_SPHERE, steel), Math.cos(a) * 0.76, -0.2, Math.sin(a) * 0.76, 0.03)); }
      g.add(at(inked(roundBox(0.09, 0.34, 0.04, 0.03), steel, 0.12), 0, -0.36, 0.72)); // nose guard
      for (const s of [-1, 1]) {
        g.add(taper([[s * 0.64, -0.02, 0], [s * 0.92, 0.1, 0.02], [s * 1.06, 0.4, 0.06], [s * 1.0, 0.7, 0.12]], 0.15, 0.02, toonTex(0xf4ecd8, 'felt'), 0.18, 40));
        for (const k of [0.2, 0.42]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12 - k * 0.1, 0.02, 8, 24), brass); ring.position.set(s * (0.68 + k * 0.7), 0.0 + k * 0.4, 0.02); ring.rotation.y = Math.PI / 2; ring.rotation.x = s * 0.5; g.add(ring); }
      }
      break;
    }
    case 'propeller': {
      g.add(at(dome(0.66, toonTex(0xffffff, null, { map: TEX.seg(['#ffd23f', '#ff5d8f', '#2ec4b6', '#4d7cff']) }), 0.04, 0.95), 0, -0.2, 0));
      const brim = inked(bentDisc(0.3, 0.04, 0.06), toonTex(0xff5d8f, 'brim'), 0.1); g.add(at(brim, 0, -0.17, 0.62, [1, 1, 1.1]));
      g.add(at(inked(new THREE.CylinderGeometry(0.035, 0.05, 0.22, 12), metal(0xc9d2dc), 0.15), 0, 0.5, 0));
      const prop = new THREE.Group();
      for (const s of [-1, 1]) { const blade = inked(roundBox(0.5, 0.12, 0.025, 0.05), toonTex(s < 0 ? 0xff5d8f : 0x4d7cff, null), 0.1); blade.rotation.x = Math.PI / 2; blade.rotation.y = s * 0.25; prop.add(at(blade, s * 0.27, 0, 0)); }
      prop.add(at(inked(SMALL_SPHERE, toonTex(0xffd23f, null), 0.15), 0, 0.02, 0, 0.06));
      g.add(at(prop, 0, 0.62, 0));
      g.userData.spin = prop;
      break;
    }
    case 'halo': {
      const ring = new THREE.Group();
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 16, 64), new THREE.MeshBasicMaterial({ color: 0xfff1a0 }));
      h.rotation.x = Math.PI / 2; ring.add(h);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 12, 64), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = Math.PI / 2; ring.add(glow);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const sp = new THREE.Mesh(flat3(starShape(0.05, 0.015, 4), 0.004), new THREE.MeshBasicMaterial({ color: 0xffffff })); ring.add(at(sp, Math.cos(a) * 0.48, 0.06, Math.sin(a) * 0.48)); }
      g.add(at(ring, 0, 0.45, 0));
      g.userData.float = ring;
      break;
    }
    case 'flower': {
      const f = new THREE.Group();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const pt = inked(SMALL_SPHERE, toonTex(i % 2 ? 0xffffff : 0xfff0f5, 'felt'), 0.1); pt.rotation.z = a; f.add(at(pt, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0, [0.12, 0.05, 0.03])); pt.rotation.z = a; }
      f.add(at(inked(SMALL_SPHERE, toonTex(0xffc21a, 'felt'), 0.12), 0, 0, 0.02, [0.08, 0.08, 0.05]));
      for (let i = 0; i < 9; i++) f.add(at(new THREE.Mesh(SMALL_SPHERE, toonTex(0xb06a10, null)), Math.cos(i * 2.4) * 0.04 * Math.sqrt(i / 9), Math.sin(i * 2.4) * 0.04 * Math.sqrt(i / 9), 0.07, 0.012));
      const lf = inked(new THREE.ShapeGeometry(heartShape(0.13)), toonTex(0x3dbb5a, 'leafvein', { side: THREE.DoubleSide }), 0.08); lf.rotation.z = 2.4; f.add(at(lf, -0.12, -0.16, -0.02));
      f.rotation.y = 0.6;
      g.add(at(f, 0.5, 0.0, 0.35));
      break;
    }
    case 'antenna': {
      const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 10; pts.push([0.08 * t + Math.cos(a) * 0.05, 0.02 + t * 0.5, Math.sin(a) * 0.05]); }
      g.add(taper(pts, 0.016, 0.016, metal(0xc9d2dc, 0.2), 0.3, 160));
      g.add(at(inked(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 20), toonTex(0x2b2b33, null), 0.1), 0, 0.0, 0));
      const bulb = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xff4d6d }));
      g.add(at(bulb, 0.08, 0.62, 0, 0.12));
      g.add(at(new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })), 0.08, 0.62, 0, 0.22));
      g.add(at(new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff })), 0.04, 0.67, 0.08, 0.03));
      g.userData.bulb = bulb;
      break;
    }
    case 'bow': {
      const bow = new THREE.Group(), m = toonTex(0xff3d7f, 'dots');
      for (const s of [-1, 1]) {
        const loop = inked(new THREE.SphereGeometry(1, 24, 16), m, 0.08); loop.rotation.z = s * 0.25;
        bow.add(at(loop, s * 0.17, 0.02, 0, [0.17, 0.12, 0.07]));
        const tail = inked(roundBox(0.07, 0.2, 0.02, 0.02), m, 0.1); tail.rotation.z = s * 0.35;
        bow.add(at(tail, s * 0.06, -0.14, 0.01));
      }
      bow.add(at(inked(roundBox(0.09, 0.1, 0.06, 0.03), toonTex(0xd92a66, null), 0.12), 0, 0.01, 0.03));
      g.add(at(bow, 0.45, 0.02, 0.28));
      break;
    }
    case 'horns': {
      const m = toonTex(0xe8452c, 'felt');
      for (const s of [-1, 1]) {
        g.add(taper([[s * 0.36, -0.05, 0], [s * 0.5, 0.12, 0.02], [s * 0.52, 0.34, 0.08], [s * 0.42, 0.48, 0.14]], 0.12, 0.012, m, 0.2, 36));
        for (const k of [0.1, 0.22]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1 - k * 0.15, 0.012, 6, 20), toonTex(0xa82a18, null)); ring.position.set(s * (0.4 + k * 0.5), k * 0.75, 0.02); ring.rotation.x = Math.PI / 2 - 0.3; ring.rotation.z = s * 0.4; g.add(ring); }
      }
      break;
    }
    case 'leaf': {
      const lf = new THREE.Group();
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.bezierCurveTo(0.12, 0.1, 0.3, 0.1, 0.42, 0); shape.bezierCurveTo(0.3, -0.1, 0.12, -0.1, 0, 0);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 });
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.42, uv.getY(i) / 0.2 + 0.5);
      lf.add(inked(geo, toonTex(0x3dbb5a, 'leafvein', { side: THREE.DoubleSide }), 0.06));
      lf.add(taper([[0, 0, 0.01], [-0.06, -0.03, 0.01], [-0.1, -0.08, 0.01]], 0.018, 0.012, toonTex(0x6b4a24, null), 0.3, 8));
      lf.rotation.set(0.4, -0.3, 0.6);
      g.add(at(lf, 0.08, 0.05, 0));
      break;
    }
  }
  return g;
}
// Headphones wrap the whole head (unit-sphere coordinates)
function makeHeadphones(r = 1) {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.06 * r, 0.075, 12, 48, Math.PI), toonTex(0x2b2b33, 'leather'));
  g.add(at(band, 0, 0.05, 0));
  const pad = new THREE.Mesh(new THREE.TorusGeometry(1.0 * r, 0.09, 12, 32, Math.PI * 0.5), toonTex(0x3a3a46, 'felt'));
  pad.rotation.z = Math.PI * 0.25; g.add(at(pad, 0, 0.05, 0));
  for (const s of [-1, 1]) {
    const cup = new THREE.Group();
    cup.add(inked(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 32), toonTex(0xff5d8f, null), 0.08));
    const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 12, 32), toonTex(0x2b2b33, 'felt')); cushion.rotation.x = Math.PI / 2; cushion.position.y = -s * 0.12; cup.add(cushion);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 32), metal(0xd8dde6, 0.2)); disc.position.y = s * 0.12; cup.add(disc);
    cup.rotation.z = Math.PI / 2;
    g.add(at(cup, s * 1.04 * r, 0.05, 0));
    g.add(at(inked(new THREE.BoxGeometry(0.06, 0.26, 0.08), metal(0xc9d2dc, 0.25), 0.15), s * 1.02 * r, 0.3, 0)); // sliders
  }
  return g;
}

// Gloves: stitched fingers and a rolled cuff
function glove() {
  const g = new THREE.Group();
  const white = toonTex(0xffffff, 'felt');
  g.add(inked(SMALL_SPHERE, white, 0.12));
  g.add(at(inked(SMALL_SPHERE, white, 0.16), 0.6, 0.45, 0.25, 0.42)); // thumb
  for (const x of [-0.3, 0, 0.3]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), flatInk), x, 0.25, 0.86, [1, 1, 1]));
  g.add(at(inked(new THREE.CylinderGeometry(0.62, 0.7, 0.35, 20), white, 0.1), -0.1, -0.85, 0));
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 10, 24), white); roll.rotation.x = Math.PI / 2; g.add(at(roll, -0.1, -0.95, 0));
  return g;
}

// One shoe, centred on its own ankle
function noodleFoot(kind, color) {
  const g = new THREE.Group();
  if (kind === 'sneakers') {
    g.add(at(inked(SMALL_SPHERE, toonTex(0xffffff, 'felt'), 0.12), 0, 0.12, 0.12, [0.2, 0.13, 0.3]));
    g.add(at(inked(SMALL_SPHERE, toonTex(0xf2f2f2, null), 0.1), 0, 0.09, 0.3, [0.17, 0.09, 0.12])); // toe cap
    g.add(at(inked(roundBox(0.42, 0.06, 0.64, 0.05), toonTex(0xff3b4e, 'tread'), 0.06), 0, 0.03, 0.12));
    for (let i = 0; i < 3; i++) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.025), flatInk), 0, 0.235 - i * 0.012, 0.06 + i * 0.07)); // laces
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 16, Math.PI), toonTex(0xff3b4e, null)); stripe.rotation.y = Math.PI / 2; g.add(at(stripe, 0.2, 0.1, 0.12));
  } else if (kind === 'boots') {
    const brown = toonTex(0x7a4a24, 'leather');
    g.add(at(inked(SMALL_SPHERE, brown, 0.12), 0, 0.12, 0.12, [0.2, 0.13, 0.3]));
    g.add(at(inked(new THREE.CylinderGeometry(0.15, 0.17, 0.34, 20), brown, 0.08), 0, 0.3, 0.02));
    g.add(at(inked(roundBox(0.32, 0.05, 0.5, 0.03), toonTex(0x2e1a0c, null), 0.06), 0, 0.025, 0.12));
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.02), toonTex(0xe8d6b0, null)); l.rotation.z = i % 2 ? 0.5 : -0.5; g.add(at(l, 0, 0.2 + i * 0.065, 0.17)); }
  } else {
    g.add(at(sph(new THREE.Color(color).multiplyScalar(0.72).getHex(), 0.12), 0, 0.1, 0.1, [0.19, 0.11, 0.28]));
    for (let i = 0; i < 3; i++) g.add(at(new THREE.Mesh(SMALL_SPHERE, toon(new THREE.Color(color).multiplyScalar(0.6).getHex())), (i - 1) * 0.07, 0.16, 0.34, 0.04)); // toes
  }
  return g;
}

function makeShoes(kind, color, sx) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const x = s * 0.42 * sx;
    if (kind === 'sneakers') {
      g.add(at(sph(0xffffff, 0.12), x, 0.12, 0.17, [0.32, 0.17, 0.42]));
      g.add(at(outlined(new THREE.BoxGeometry(0.62, 0.07, 0.86), 0xff3b4e, 0.06), x, 0.03, 0.17));
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.3), flatInk), x, 0.27, 0.22));
    } else if (kind === 'boots') {
      g.add(at(sph(0x7a4a24, 0.12), x, 0.11, 0.17, [0.31, 0.17, 0.42]));
      g.add(at(outlined(new THREE.CylinderGeometry(0.22, 0.24, 0.35, 16), 0x7a4a24, 0.08), x, 0.3, 0.05));
    } else {
      g.add(at(sph(new THREE.Color(color).multiplyScalar(0.75).getHex(), 0.12), x, 0.1, 0.15, [0.3, 0.16, 0.38]));
    }
  }
  return g;
}

function makeBlob(color, lookIn) {
  const look = typeof lookIn === 'object' && lookIn ? Looks.clean(lookIn, 'x') : Looks.random(String(lookIn));
  const [sx, sy, sz] = SHAPES[look.shape] || SHAPES.round;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);
  const col = new THREE.Color(color).getHex();

  const shell = outlined(SPHERE, col, 0.055);
  shell.scale.set(sx, sy, sz);
  if (look.shape === 'bean') shell.rotation.z = 0.12;
  body.add(shell);

  // Face features sit on the shell, so they share its stretch.
  const face = new THREE.Group();
  face.scale.set(sx, sy, sz);
  body.add(face);
  const eyes = makeEyes(look.eyes);
  face.add(eyes);
  face.add(makeMouth(look.mouth));
  face.add(makeTeeth(look.teeth, look.mouth));
  const big = look.face === 'blush';
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xff8fb1, transparent: true, opacity: big ? 0.9 : 0.7 }));
    cheek.scale.set(big ? 0.22 : 0.15, big ? 0.13 : 0.09, 0.04);
    cheek.position.set(s * 0.6, -0.14, 0.77);
    cheek.lookAt(s * 1.3, -0.2, 2);
    face.add(cheek);
  }
  face.add(makeFace(look.face, look.eyes));

  // Headphones wrap the whole head; everything else sits on top.
  const hat = makeHat(look.hat === 'headphones' ? 'none' : look.hat);
  hat.position.y = sy * 0.96;
  body.add(hat);
  if (look.hat === 'headphones') body.add(makeHeadphones(sx));

  root.add(makeShoes(look.shoes, color, sx));
  const shadow = new THREE.Mesh(SHADOW_GEO, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.05 * sx, 0.8, 1);
  shadow.position.y = 0.01;
  root.add(shadow);

  root.userData = { body, eyes, shell, look, shadow, hat, phase: Math.random() * 10, hopAt: -10, spinAt: -10, blinkAt: 2 + Math.random() * 4 };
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
  if (u.hat && u.hat.userData.spin) u.hat.userData.spin.rotation.y = t * 9;
  if (u.hat && u.hat.userData.float) u.hat.userData.float.position.y = 0.45 + Math.sin(t * 2.2) * 0.06;
  u.shadow.scale.setScalar(1 - Math.max(0, y - 1.05) * 0.25);
  u.shadow.scale.y *= 0.8;
}

// ---------- Noodles: the players' characters ----------
// A tall rubber-hose body with noodle arms and white gloves; the head wears the same faces and hats.
const NOODLE_SCALE = 0.78;
const NOODLE_BUILD = {
  round: { r: 0.36, len: 0.7, leg: 1.05, head: [0.62, 0.62, 0.62] },
  tall: { r: 0.31, len: 1.0, leg: 1.32, head: [0.57, 0.62, 0.57] },
  squish: { r: 0.47, len: 0.38, leg: 0.72, head: [0.72, 0.66, 0.68] },
  bean: { r: 0.42, len: 0.55, leg: 0.95, head: [0.68, 0.58, 0.64], lean: 0.12 },
};

// A bendy tube with an outline (a thicker tube drawn inside-out). set(points) re-bends it.
function hose(points, r, color) {
  const g = new THREE.Group();
  const mk = (pts, rad) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 20, rad, 10);
  const inner = new THREE.Mesh(mk(points, r), toon(color));
  const outer = new THREE.Mesh(mk(points, r * 1.45), inkMat);
  g.add(outer, inner);
  g.userData.set = pts => {
    inner.geometry.dispose(); outer.geometry.dispose();
    inner.geometry = mk(pts, r); outer.geometry = mk(pts, r * 1.45);
  };
  return g;
}



// Body types: multipliers on the build (torso radius and length, leg length, limb thickness, head size),
// plus extras like a belly or big shoulders.
const BODY = {
  normal: {},
  chubby: { r: 1.6, len: 0.8, leg: 0.85, limb: 1.3, belly: 1.15 },
  buff: { r: 1.25, len: 1.0, leg: 1.0, limb: 1.9, chest: true, head: 0.92 },
  twig: { r: 0.6, len: 1.2, leg: 1.12, limb: 0.6, head: 1.05 },
  chonk: { r: 2.0, len: 0.55, leg: 0.6, limb: 1.5, belly: 1.25, head: 0.95 },
  stubby: { r: 1.1, len: 0.75, leg: 0.42, limb: 1.15, head: 1.22 },
  lanky: { r: 0.75, len: 1.55, leg: 1.65, limb: 0.75, head: 0.88 },
  pear: { r: 1.0, len: 0.9, leg: 0.85, limb: 1.1, hips: 1.55 },
};

function makeNoodle(color, lookIn) {
  const look = typeof lookIn === 'object' && lookIn ? Looks.clean(lookIn, 'x') : Looks.random(String(lookIn));
  const B0 = NOODLE_BUILD[look.shape] || NOODLE_BUILD.round, BD = BODY[look.build] || BODY.normal;
  const B = { ...B0, r: B0.r * (BD.r || 1), len: B0.len * (BD.len || 1), leg: B0.leg * (BD.leg || 1), head: B0.head.map(v => v * (BD.head || 1)) };
  const limbR = BD.limb || 1, out = Math.max(0, B.r - 0.36) * 1.1; // thicker limbs; arms sit further out on a wide body
  const col = new THREE.Color(color).getHex();
  const limb = new THREE.Color(color).multiplyScalar(0.88).getHex();

  const root = new THREE.Group();
  const char = new THREE.Group(); // everything that hops and squashes
  char.scale.setScalar(NOODLE_SCALE);
  root.add(char);
  const body = new THREE.Group();
  char.add(body);

  // Legs and feet: each leg is a bendy hose from the hip to the ankle, re-bent every frame by
  // legPose() so the character can stand, walk heel-to-toe, or sit with knees bent.
  const hipY = B.leg + 0.14, legLen = hipY + 0.1 - 0.2;
  const legs = [-1, 1].map(s => {
    const hose_ = hose([[s * 0.19, hipY + 0.1, 0], [s * 0.23, hipY * 0.55, 0.04], [s * 0.22, 0.2, 0.06]], 0.075 * Math.min(1.5, limbR), limb);
    const foot = noodleFoot(look.shoes, color);
    body.add(hose_, foot);
    return { s, hose: hose_, foot };
  });
  // swing: radians the leg swings forward (+) or back (-) at the hip; bend 0..1 lifts and bends the knee
  const legPose = (i, swing, bend, sit) => {
    const L = legs[i], hx = L.s * 0.19, hy = hipY + 0.1;
    let knee, ankle;
    if (sit) {
      // Thigh straight forward, shin hanging down, foot flat
      knee = [L.s * 0.23, hy - 0.05, legLen * 0.55];
      ankle = [L.s * 0.23, hy - legLen * 0.5, legLen * 0.6];
    } else {
      const thigh = legLen * 0.5, shin = legLen * 0.5, kneeAng = swing + bend * 0.9; // the shin trails behind the thigh
      knee = [L.s * 0.22, hy - Math.cos(swing) * thigh, Math.sin(swing) * thigh];
      ankle = [L.s * 0.22, knee[1] - Math.cos(swing - bend * 1.1) * shin, knee[2] + Math.sin(swing - bend * 1.1) * shin];
    }
    L.hose.userData.set([[hx, hy, 0], knee, ankle]);
    L.foot.position.set(ankle[0], ankle[1] - 0.2 + 0.0, ankle[2] - 0.06);
    L.foot.rotation.x = sit ? 0 : -(swing - bend * 1.1) * 0.6;
  };
  legPose(0, 0, 0); legPose(1, 0, 0);

  // Torso (a capsule), leaning a little for the bean build
  const torsoH = B.len + B.r * 2, torsoY = hipY - 0.08 + torsoH / 2, top = hipY - 0.08 + torsoH;
  const torso = outlined(new THREE.CapsuleGeometry(B.r, B.len, 8, 20), col, 0.045);
  torso.rotation.z = B.lean || 0;
  body.add(at(torso, 0, torsoY, 0));
  { const st = gloss(torso, -0.55, 0.15, 0.82, B.r * 0.35, B.len * 0.8 + B.r, B.r); }
  // Body extras: a round belly, a pear's hips, a strongman's chest and shoulders
  if (BD.belly) { const bel = outlined(SPHERE, col, 0.04); bel.scale.set(B.r * 0.95, B.r * 0.85, B.r * 0.75 * BD.belly); body.add(at(bel, 0, hipY + B.r * 0.55, B.r * 0.42)); gloss(bel, -0.4, 0.4, 0.8, 0.3, 0.2); }
  if (BD.hips) { const hp = outlined(SPHERE, col, 0.04); hp.scale.set(B.r * BD.hips, B.r * 0.85, B.r * 1.15); body.add(at(hp, 0, hipY + B.r * 0.2, 0)); }
  if (BD.chest) {
    const ch = outlined(SPHERE, col, 0.04); ch.scale.set(B.r * 1.5, B.r * 0.75, B.r * 0.95); body.add(at(ch, 0, top - B.r * 0.95, 0.04));
    for (const s2 of [-1, 1]) {
      const pec = new THREE.Mesh(SMALL_SPHERE, toon(new THREE.Color(color).multiplyScalar(0.8).getHex())); pec.scale.set(B.r * 0.55, B.r * 0.3, 0.06);
      body.add(at(pec, s2 * B.r * 0.42, top - B.r * 0.95, B.r * 0.92 + 0.02));
      const del = outlined(SPHERE, col, 0.05); del.scale.setScalar(B.r * 0.5); body.add(at(del, s2 * B.r * 1.25, top - B.r * 0.55, 0));
    }
    // a little six-pack
    for (let k = 0; k < 6; k++) { const ab = new THREE.Mesh(SMALL_SPHERE, toon(new THREE.Color(color).multiplyScalar(0.82).getHex())); ab.scale.set(0.07, 0.055, 0.03); body.add(at(ab, (k % 2 ? 1 : -1) * 0.075, top - B.r * 1.7 - Math.floor(k / 2) * 0.14, B.r * 0.97)); }
  }

  // Neck and head; the face and hat live on the head, in the same units as before
  body.add(at(outlined(new THREE.CylinderGeometry(0.085, 0.1, 0.26, 12), limb, 0.12), 0, top + 0.05, 0));
  const head = new THREE.Group();
  const headY = top + 0.1 + B.head[1] * 0.95;
  head.position.set((B.lean || 0) * -0.6, headY, 0);
  head.scale.set(...B.head);
  body.add(head);
  head.add(outlined(SPHERE, col, 0.05));
  gloss(head, -0.45, 0.62, 0.62, 0.42, 0.26);
  const face = new THREE.Group();
  head.add(face);
  const eyes = makeEyes(look.eyes);
  face.add(eyes, makeMouth(look.mouth), makeTeeth(look.teeth, look.mouth));
  const big = look.face === 'blush';
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xff8fb1, transparent: true, opacity: big ? 0.9 : 0.7 }));
    cheek.scale.set(big ? 0.22 : 0.15, big ? 0.13 : 0.09, 0.04);
    cheek.position.set(s * 0.6, -0.14, 0.77);
    cheek.lookAt(s * 1.3, -0.2, 2);
    face.add(cheek);
  }
  face.add(makeFace(look.face, look.eyes));
  const hat = makeHat(look.hat === 'headphones' ? 'none' : look.hat);
  hat.position.y = 0.96;
  head.add(hat);
  if (look.hat === 'headphones') head.add(makeHeadphones());

  // Noodle arms with white gloves
  const sh = [B.r * (BD.chest ? 1.25 : 0.85), top - B.r * 0.9];
  const arms = [-1, 1].map(s => hose([[s * sh[0], sh[1], 0], [s * (0.7 + out), sh[1] - 0.4, 0.1], [s * (0.75 + out), sh[1] - 0.85, 0.15]], 0.068 * limbR, col));
  arms.forEach(a => body.add(a));
  const hands = [-1, 1].map(s => { const h = glove(); const gs = 0.17 * Math.min(1.45, Math.max(0.85, limbR)); h.scale.set(gs * s, gs, gs); body.add(h); return h; });

  // Arm pose: up = 0 hanging, 1 overhead. Waves now and then; both arms up while jumping.
  // armSwing: -1..1 while walking (each arm swings opposite its leg). sit: hands rest on the knees.
  const pose = (t, phase, cheer, armSwing = 0, sit = false, isWalking = false) => {
    [-1, 1].forEach((s, i) => {
      if (sit === true && !cheer) {
        const ex = s * (0.42 + out * 0.5), ey = hipY + 0.05, ez = legLen * 0.5;
        arms[i].userData.set([[s * sh[0], sh[1], 0], [s * 0.62, sh[1] - 0.45, 0.2], [ex, ey, ez]]);
        hands[i].position.set(ex, ey + 0.02, ez + 0.04); hands[i].rotation.z = s * 0.3;
        return;
      }
      const walking = isWalking || Math.abs(armSwing) > 0.01;
      const slump = sit === 'slump';
      const waving = !walking && !slump && s > 0 && ((t * 0.22 + phase * 0.1) % 1) < 0.3;
      let up = cheer ? 1 : slump ? -0.12 : waving ? 0.85 : 0.08 + 0.06 * Math.sin(t * 1.8 + phase + i);
      const wig = waving && !cheer ? Math.sin(t * 9) * 0.18 : 0;
      const fwd = walking && !cheer ? armSwing * (i ? 1 : -1) * 0.55 : 0; // hand forward (+) or back (-)
      const ex = s * (0.68 + out + up * 0.12 + wig - Math.abs(fwd) * 0.12), ey = sh[1] - 0.85 + up * 1.75 + Math.abs(fwd) * 0.12, ez = 0.15 + up * 0.08 + fwd;
      const mx = s * (0.72 + out + up * 0.25), my = sh[1] - 0.35 + up * 0.6 + Math.sin(t * 3.5 + i + phase) * 0.05;
      arms[i].userData.set([[s * sh[0], sh[1], 0], [mx, my, 0.12 + fwd * 0.5], [ex, ey, ez]]);
      hands[i].position.set(ex, ey + 0.02, ez + 0.02);
      hands[i].rotation.z = s * (up > 0.5 ? 0 : 0.3);
    });
  };
  pose(2, 0, false); // arms resting (not mid-wave) for still pictures

  const shadow = new THREE.Mesh(SHADOW_GEO, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.55 + out * 0.8, 0.42 + out * 0.6, 1);
  shadow.position.y = 0.01;
  root.add(shadow);

  root.userData = {
    kind: 'noodle', body: char, eyes, look, shadow, hat, pose, legPose, head, hipY: hipY * NOODLE_SCALE, arms, hands, shoulder: sh, bodyHipY: hipY,
    walk: 0, stride: 0, sitting: false, // set walk 0..1 and advance stride (radians) to walk; sitting = seated pose
    headY: headY * NOODLE_SCALE, height: (headY + B.head[1] + 0.3) * NOODLE_SCALE,
    phase: Math.random() * 10, hopAt: -10, spinAt: -10, blinkAt: 2 + Math.random() * 4,
  };
  return root;
}

function animateNoodle(b, t) {
  const u = b.userData;
  // Seated (in the UFO): hips stay on the seat, knees bent, hands on knees, the head still bobs
  if (u.sitting) {
    u.body.position.set(0, -u.hipY, 0);
    u.body.scale.setScalar(NOODLE_SCALE);
    u.body.rotation.set(0, 0, Math.sin(t * 1.6 + u.phase) * 0.03);
    u.legPose(0, 0, 0, true); u.legPose(1, 0, 0, true);
    u.pose(t, u.phase, false, 0, true);
    if (t > u.blinkAt) { u.blinkAt = t + 2.5 + Math.random() * 3.5; u.blinkEnd = t + 0.12; }
    u.eyes.scale.y = t < (u.blinkEnd || 0) ? 0.15 : 1;
    u.shadow.visible = false;
    return;
  }
  u.shadow.visible = true;
  u.body.position.z = 0;
  let y = Math.abs(Math.sin(t * 2.2 + u.phase)) * 0.03 * (1 - u.walk), sq = 1;
  const h = (t - u.hopAt) / 0.6;
  const jumping = h >= 0 && h < 1.2;
  if (h >= 0 && h < 1) { y += Math.sin(h * Math.PI) * 1.0; sq = 1 + Math.sin(h * Math.PI) * 0.06; }
  else if (h >= 1 && h < 1.3) { sq = 1 - Math.sin((h - 1) / 0.3 * Math.PI) * 0.1; }
  // Walking: one foot in front of the other. The stride phase is advanced by distance travelled,
  // so feet don't slide; the body rises over each step and sways a little side to side.
  // Moods: a cheer is a happy bounce every second or so; a slump hangs the head and the arms
  if (u.mood === 'cheer' && t - u.hopAt > 1.25 + (u.phase % 0.4)) u.hopAt = t;
  const slump = u.mood === 'slump';
  const w = u.walk, ph = u.stride;
  if (w > 0.01 && !jumping) {
    const swing = Math.sin(ph) * 0.48 * w;
    u.legPose(0, swing, Math.max(0, -Math.cos(ph)) * 0.75 * w);
    u.legPose(1, -swing, Math.max(0, Math.cos(ph)) * 0.75 * w);
    y += Math.abs(Math.cos(ph)) * 0.06 * w;
  } else { u.legPose(0, 0, 0); u.legPose(1, 0, 0); }
  u.body.position.y = y;
  u.body.scale.set(NOODLE_SCALE / Math.sqrt(sq), NOODLE_SCALE * sq, NOODLE_SCALE / Math.sqrt(sq));
  u.body.rotation.z = Math.sin(t * 1.6 + u.phase) * 0.035 * (1 - w) + Math.sin(ph) * 0.05 * w;
  u.body.rotation.x = 0.06 * w + (slump ? 0.16 : 0); // lean into the walk, or hunch when sad
  if (u.head) u.head.rotation.x += ((slump ? 0.45 : 0) - u.head.rotation.x) * 0.1;
  const s = (t - u.spinAt) / 0.7;
  u.body.rotation.y = s >= 0 && s < 1 ? ease(s) * Math.PI * 2 : Math.sin(ph) * 0.08 * w;
  u.pose(t, u.phase, jumping, w > 0.01 ? Math.sin(ph) * w : 0, slump && !jumping ? 'slump' : false, w > 0.3);
  if (t > u.blinkAt) { u.blinkAt = t + 2.5 + Math.random() * 3.5; u.blinkEnd = t + 0.12; }
  u.eyes.scale.y = t < (u.blinkEnd || 0) ? 0.15 : 1;
  if (u.hat && u.hat.userData.spin) u.hat.userData.spin.rotation.y = t * 9;
  if (u.hat && u.hat.userData.float) u.hat.userData.float.position.y = 0.45 + Math.sin(t * 2.2) * 0.06;
  u.shadow.scale.set(0.55 * (1 - y * 0.25), 0.42 * (1 - y * 0.25), 1);
}

// ---------- renderer and scene ----------
const canvas = document.getElementById('stage3d');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: A.gfx.aa(), alpha: true });
} catch (e) {
  document.body.classList.add('no3d');
  throw e;
}
renderer.setPixelRatio(A.gfx.ratio(2));
A.gfx.onChange(() => { try { renderer.setPixelRatio(A.gfx.ratio(2)); } catch {} });
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2c0, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 9, 7);
scene.add(sun);
const rimLight = new THREE.DirectionalLight(0xbcd4ff, 1.1); // from behind: a bright edge on every outline
rimLight.position.set(-5, 4, -6);
scene.add(rimLight);

const groups = { lobby: new THREE.Group(), intro: new THREE.Group(), standings: new THREE.Group(), final: new THREE.Group(), bee: new THREE.Group() };
Object.values(groups).forEach(g => scene.add(g));
const labelsEl = document.getElementById('stageLabels');

// ---------- lobby set ----------
(() => {
  const g = groups.lobby;
  const stage = outlined(new THREE.CylinderGeometry(7.2, 7.6, 0.6, 72), 0x232733, 0.025);
  stage.position.y = -0.3;
  g.add(stage);
  const rim = outlined(new THREE.CylinderGeometry(7.65, 7.65, 0.18, 72), 0xf2c14e, 0.02);
  rim.position.y = -0.55;
  g.add(rim);
  // Stage lights along the front edge
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (0.15 + 0.7 * i / 17);
    const bulb = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    bulb.scale.setScalar(0.06);
    bulb.position.set(Math.cos(a) * -7.35, -0.3, Math.sin(a) * 7.35);
    bulb.userData.bulb = i;
    g.add(bulb);
  }
})();

// ---------- the theater: curtains, valance and spotlights around the lobby stage ----------
const theater = (() => {
  const g = groups.lobby;
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  // Velvet: a plane folded into soft pleats, with darker shadows in the creases
  const velvet = (w, h, folds, color) => {
    const geo = new THREE.PlaneGeometry(w, h, folds * 8, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * folds * Math.PI * 2) * 0.32);
    geo.computeVertexNormals();
    const shade = canvasTex(256, 4, (x, W) => {
      for (let i = 0; i < W; i++) { const k = 0.55 + 0.45 * Math.pow(Math.abs(Math.sin((i / W) * folds * Math.PI)), 0.6); x.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(255 * k)},${Math.round(255 * k)})`; x.fillRect(i, 0, 1, 4); }
    });
    return new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color, map: shade, gradientMap: gradient, side: THREE.DoubleSide }));
  };
  const back = velvet(30, 14, 14, 0x4a0b16);
  back.position.set(0, 4.6, -7);
  g.add(back);
  for (const side of [-1, 1]) {
    const drape = velvet(4.2, 13, 3, 0x5c0f1d);
    drape.position.set(side * 9.4, 4.4, -1.2);
    drape.rotation.y = -side * 0.5;
    g.add(drape);
    const tie = outlined(new THREE.TorusGeometry(0.5, 0.09, 8, 24), 0xd9ab3f, 0.06);
    tie.position.set(side * 8.4, 2.2, -0.4); tie.rotation.y = Math.PI / 2;
    g.add(tie);
  }
  // Valance across the top with a gold fringe
  const valance = velvet(30, 1.8, 10, 0x3e0912);
  valance.position.set(0, 8.1, -0.6);
  g.add(valance);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(30, 0.16, 0.2), toon(0xd9ab3f));
  trim.position.set(0, 7.2, -0.4);
  g.add(trim);

  // Spotlights: soft beams from above, each with a pool of light on the stage floor
  const beamTex = canvasTex(4, 128, (x, W, H) => {
    const gr = x.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,.15)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
  });
  const poolTex = canvasTex(128, 128, (x, W) => {
    const gr = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, W, W);
  });
  const LEN = 10.4;
  const spots = [[0.5, 0xfff1cf, 0.075, 3.4, 0], [-4.2, 0xffe2a8, 0.05, 2.4, 1.7], [5.2, 0xffe2a8, 0.05, 2.4, 3.1]].map(([x, color, op, r, phase]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x * 0.6, 10.2, 1.2);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, r, LEN, 40, 1, true), new THREE.MeshBasicMaterial({
      color, alphaMap: beamTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    beam.position.y = -LEN / 2;
    pivot.add(beam);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(r * 1.05, 48), new THREE.MeshBasicMaterial({
      color, alphaMap: poolTex, transparent: true, opacity: op * 4, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pool.rotation.x = -Math.PI / 2;
    g.add(pivot, pool);
    return { pivot, pool, x, phase, op };
  });
  return {
    tick(t) {
      for (const s of spots) {
        // A slow, gentle sweep, pointing each beam at a spot on the stage
        const tx = s.x + Math.sin(t * 0.35 + s.phase) * (s.x ? 1.4 : 0.6), tz = 1.2 + Math.cos(t * 0.27 + s.phase) * 0.6;
        const dx = tx - s.pivot.position.x, dy = -LEN;
        s.pivot.rotation.z = Math.atan2(dx, -dy);
        s.pivot.rotation.x = Math.atan2(tz - 1.2, LEN) * 0.6;
        s.pool.position.set(tx, 0.02, tz);
      }
    },
  };
})();

// Camera flashes out in the dark audience, now and then
const flashes = (() => {
  const el = document.createElement('div');
  el.id = 'flashes';
  document.body.appendChild(el);
  let next = 0;
  return {
    tick(now, on) {
      el.hidden = !on;
      if (!on || now < next) return;
      next = now + 0.6 + Math.random() * 2.2;
      const f = document.createElement('i');
      // Mostly along the bottom and the far sides, where an audience would be
      const edge = Math.random();
      const x = edge < 0.5 ? Math.random() * 100 : edge < 0.75 ? Math.random() * 14 : 86 + Math.random() * 14;
      const y = edge < 0.5 ? 72 + Math.random() * 26 : 30 + Math.random() * 60;
      f.style.left = x + '%'; f.style.top = y + '%';
      f.style.setProperty('--s', (0.6 + Math.random() * 0.8).toFixed(2));
      el.appendChild(f);
      setTimeout(() => f.remove(), 700);
      if (Math.random() < 0.18) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } // the odd big one lights the whole room
    },
  };
})();

// Floating background bits for every 3D screen
const floaters = new THREE.Group();
floaters.visible = false; // kept off: the show reads better without toys floating around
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
  // A little rollercoaster: a looping track on wooden supports with a car racing round it
  const g = new THREE.Group();
  const pts = [[-3, 0.6, 0], [-1.8, 2.4, 0], [-0.8, 0.5, 0], [0.4, 1.2, 0], [1.2, 2.8, 0.4], [1.9, 1.6, 1.1], [1.3, 0.7, 0.4], [2.6, 1.9, -0.2], [3.2, 0.8, 0]]
    .map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.08, 8), toon(0xdfe6ee));
  const rail2 = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.08, 8), toon(0xdfe6ee));
  rail2.position.z = 0.32;
  g.add(rail, rail2);
  for (let i = 0; i <= 26; i++) {
    const p = curve.getPoint(i / 26);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, p.y + 0.4, 0.09), toon(0x8a5a3b));
    leg.position.set(p.x, (p.y - 0.4) / 2, p.z + 0.16);
    g.add(leg);
  }
  const ground = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 2.6), toon(0x2a2340));
  ground.position.y = -0.46;
  g.add(ground);
  const car = new THREE.Group();
  const body = outlined(new THREE.BoxGeometry(0.62, 0.32, 0.5), 0xff5c7a, 0.08);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.52), toon(0xf2c14e));
  stripe.position.y = 0.06;
  car.add(body, stripe);
  for (const hx of [-0.14, 0.14]) { const head = outlined(SMALL_SPHERE, 0xf4d7b8, 0.1); head.scale.setScalar(0.13); head.position.set(hx, 0.3, 0); car.add(head); }
  g.add(car);
  g.userData.tick = t => {
    const u = (t * 0.22) % 1, p = curve.getPoint(u), tan = curve.getTangent(u);
    car.position.set(p.x, p.y + 0.24, p.z + 0.16);
    car.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tan.normalize());
    g.rotation.y = Math.sin(t * 0.5) * 0.35 - 0.15;
  };
  return g;
})();
props.oddone = (() => {
  const g = new THREE.Group();
  const spots = [[-2.6, 0, 0], [-1.3, 0, 1], [0, 0, 0.2], [1.3, 0, 1], [2.6, 0, 0], [-1.9, 0, -1.4], [0.6, 0, -1.5], [2.1, 0, -1.6]];
  spots.forEach(([x, y, z], i) => {
    const odd = i === 2;
    const b = makeBlob(0xff9fbd, { shape: 'round', eyes: 'dots', mouth: odd ? 'open' : 'smile', teeth: 'none', hat: odd ? 'antenna' : 'none', face: 'none', shoes: 'bare' });
    b.position.set(x, y - 1, z);
    b.scale.setScalar(0.85);
    g.add(b);
  });
  g.userData.tick = t => g.children.forEach((b, i) => { animateBlob(b, t); b.rotation.y = Math.sin(t * 1.5 + i) * 0.3; if (Math.random() < 0.004) b.userData.hopAt = t; });
  return g;
})();
props.niche = (() => {
  // A solid little flying saucer beaming down onto a simple cartoon Earth
  const g = new THREE.Group();
  const saucer = outlined(new THREE.SphereGeometry(1.5, 32, 16), 0xc9d2de, 0.05); saucer.scale.set(1, 0.26, 1);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 8, 48), toon(0x4de1ff)); rim.rotation.x = Math.PI / 2;
  const dome = outlined(new THREE.SphereGeometry(0.72, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), 0x8fe3ff, 0.06); dome.position.y = 0.22;
  const lights = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const l = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xfff6a8 })); l.scale.setScalar(0.11); l.position.set(Math.cos(a) * 1.25, -0.12, Math.sin(a) * 1.25); lights.push(l); }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = -1.3;
  const ship = new THREE.Group(); ship.add(saucer, rim, dome, beam, ...lights); ship.position.y = 2.6;
  // Earth: a blue ball with a few green land blobs and white ice caps
  const earth = new THREE.Group();
  earth.add(outlined(new THREE.SphereGeometry(1.15, 32, 16), 0x2f7fe0, 0.04));
  for (const [lat, lon, sx, sz] of [[0.3, 0.2, 0.55, 0.4], [-0.35, 1.4, 0.45, 0.6], [0.5, 2.6, 0.6, 0.35], [-0.1, 3.9, 0.5, 0.45], [0.15, 5.1, 0.35, 0.5]]) {
    const land = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), toon(0x4cc35a));
    const r = 1.06; land.position.set(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.sin(lon));
    land.scale.set(sx, 0.18, sz); land.lookAt(0, 0, 0); land.rotateX(Math.PI / 2); earth.add(land);
  }
  for (const y of [1, -1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), toon(0xf4f8ff)); cap.scale.set(0.45, 0.12, 0.45); cap.position.y = y * 1.1; earth.add(cap); }
  earth.position.y = -0.5;
  g.add(ship, earth);
  g.userData.tick = t => { ship.position.y = 2.6 + Math.sin(t * 1.6) * 0.2; ship.rotation.y = t * 0.8; beam.material.opacity = 0.14 + Math.sin(t * 4) * 0.06; lights.forEach((l, i) => { l.visible = Math.floor(t * 4 + i) % 2 === 0; }); earth.rotation.y = t * 0.35; };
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
props.hockey = (() => {
  // An air hockey table with two mallets batting a puck back and forth
  const g = new THREE.Group();
  const rail = outlined(new THREE.BoxGeometry(6.6, 0.4, 3.8), 0x2d3340, 0.03);
  const top = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.06, 3.4), toon(0xeef3f8));
  top.position.y = 0.21;
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 3.4), toon(0x8a96a8));
  line.position.y = 0.25;
  g.add(rail, top, line);
  for (const s of [-1, 1]) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.1), new THREE.MeshBasicMaterial({ color: 0x07080b }));
    slot.position.set(s * 3.15, 0.22, 0); g.add(slot);
  }
  const mallet = color => {
    const m = new THREE.Group();
    const base = outlined(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 32), color, 0.06);
    const knob = outlined(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 20), color, 0.08);
    knob.position.y = 0.28; m.add(base, knob); m.position.y = 0.33;
    return m;
  };
  const a = mallet(0xff5c7a), b = mallet(0x5b8cff);
  const puck = outlined(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 28), 0x16181f, 0.08);
  puck.position.y = 0.29;
  g.add(a, b, puck);
  g.userData.tick = t => {
    const k = Math.sin(t * 2.4);
    puck.position.x = k * 2.2; puck.position.z = Math.sin(t * 4.8) * 0.6;
    a.position.set(-2.6 + Math.max(0, -k) * 0.4, 0.33, puck.position.z * 0.8);
    b.position.set(2.6 - Math.max(0, k) * 0.4, 0.33, puck.position.z * 0.8);
    g.rotation.y = Math.sin(t * 0.5) * 0.35;
  };
  g.rotation.x = 0.25;
  return g;
})();
props.kickoff = (() => {
  // A football tumbling end over end through a set of goalposts
  const g = new THREE.Group();
  const post = c => outlined(new THREE.CylinderGeometry(0.09, 0.09, c, 10), 0xf2c14e, 0.1);
  const base = post(1.0); base.position.set(0, 0.5, -1.2);
  const bar = post(3.0); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.0, -1.2);
  const l = post(1.6), r = post(1.6); l.position.set(-1.5, 1.8, -1.2); r.position.set(1.5, 1.8, -1.2);
  const ball = new THREE.Group();
  const body = outlined(new THREE.SphereGeometry(0.62, 24, 16), 0x8b4a1f, 0.06);
  body.scale.set(1, 0.62, 0.62);
  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  lace.position.y = 0.39;
  ball.add(body, lace);
  for (const x of [-0.16, 0, 0.16]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff })); st.position.set(x, 0.39, 0); ball.add(st); }
  const turf = new THREE.Mesh(new THREE.BoxGeometry(6, 0.12, 3.2), toon(0x2f8a3a));
  turf.position.y = -0.06;
  g.add(turf, base, bar, l, r, ball);
  g.userData.tick = t => {
    const k = (t * 0.45) % 1;
    ball.position.set(0, 0.5 + Math.sin(k * Math.PI) * 1.9, 1.6 - k * 3.4);
    ball.rotation.x = t * 7;
    g.rotation.y = Math.sin(t * 0.5) * 0.4;
  };
  return g;
})();
props.pitch = (() => {
  // A tuning fork humming, with sound rings rolling out of it
  const g = new THREE.Group();
  const fork = new THREE.Group();
  const prong = x => { const m = outlined(new THREE.BoxGeometry(0.22, 2.2, 0.22), 0xc9d2de, 0.08); m.position.set(x, 2.1, 0); return m; };
  const bend = outlined(new THREE.TorusGeometry(0.36, 0.11, 10, 24, Math.PI), 0xc9d2de, 0.08);
  bend.rotation.z = Math.PI; bend.position.y = 1.0;
  const stem = outlined(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 12), 0xc9d2de, 0.08);
  stem.position.y = 0.3;
  const pa = prong(-0.36), pb = prong(0.36);
  fork.add(pa, pb, bend, stem);
  g.add(fork);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: 0x34c3a0, transparent: true }));
    ring.position.y = 2.4; ring.userData.p = i / 3; rings.push(ring); g.add(ring);
  }
  g.userData.tick = t => {
    const w = Math.sin(t * 60) * 0.025;
    pa.position.x = -0.36 - w; pb.position.x = 0.36 + w;
    for (const r of rings) { const k = (t * 0.5 + r.userData.p) % 1; r.scale.setScalar(0.6 + k * 2.4); r.material.opacity = 1 - k; }
    g.rotation.y = Math.sin(t * 0.6) * 0.5;
  };
  return g;
})();
props.ballpark = (() => {
  // A big jar of gumballs: how many are in there? (The classic guessing game.)
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3, 40, 1, true), new THREE.MeshToonMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
  glass.position.y = 1.5;
  const lid = outlined(new THREE.CylinderGeometry(1.5, 1.5, 0.3, 40), 0xf2c14e, 0.04);
  lid.position.y = 3.15;
  const base = outlined(new THREE.CylinderGeometry(1.45, 1.45, 0.12, 40), 0xcfe6ff, 0.04);
  g.add(glass, lid, base);
  const cols = [0xff5c7a, 0x5b8cff, 0x34c3a0, 0xf2c14e, 0xff9a4d, 0xb88cff];
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1.15;
    const ball = new THREE.Mesh(SMALL_SPHERE, toon(cols[i % cols.length]));
    ball.scale.setScalar(0.24); ball.position.set(Math.cos(a) * r, 0.3 + (i / 70) * 2.3 + Math.random() * 0.2, Math.sin(a) * r);
    g.add(ball);
  }
  // A floating question mark
  const q = new THREE.Group();
  const hook = outlined(new THREE.TorusGeometry(0.42, 0.13, 10, 24, Math.PI * 1.4), 0xffffff, 0.08);
  hook.rotation.z = -0.6; hook.position.y = 0.55;
  const stem = outlined(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 10), 0xffffff, 0.08); stem.position.set(0.05, -0.05, 0);
  const dot = outlined(SMALL_SPHERE, 0xffffff, 0.08); dot.scale.setScalar(0.16); dot.position.set(0.05, -0.5, 0);
  q.add(hook, stem, dot); q.position.set(2.2, 3.2, 0);
  g.add(q);
  g.userData.tick = t => { g.rotation.y = t * 0.4; q.position.y = 3.2 + Math.sin(t * 2) * 0.2; q.rotation.y = -t * 0.4; };
  return g;
})();
props.clout = (() => {
  // Two bars racing each other with up and down arrows
  const g = new THREE.Group();
  const a = outlined(new THREE.BoxGeometry(1.1, 1, 1.1), 0xff2e88, 0.05), b = outlined(new THREE.BoxGeometry(1.1, 1, 1.1), 0x2ee6d6, 0.05);
  a.position.x = -1; b.position.x = 1;
  const arrow = (color, up) => { const m = outlined(new THREE.ConeGeometry(0.45, 0.7, 4), color, 0.08); m.rotation.z = up ? 0 : Math.PI; return m; };
  const up = arrow(0x7dffb0, true), down = arrow(0xff4d6d, false);
  g.add(a, b, up, down);
  g.userData.tick = t => {
    const ha = 1.6 + Math.sin(t * 1.7) * 1.2, hb = 1.6 + Math.sin(t * 1.7 + 2.4) * 1.2;
    a.scale.y = ha; a.position.y = ha / 2; b.scale.y = hb; b.position.y = hb / 2;
    up.position.set(-1, ha + 0.7, 0); down.position.set(1, hb + 0.7, 0);
    up.visible = ha > hb; down.visible = ha > hb;
    if (ha <= hb) { up.visible = true; up.position.set(1, hb + 0.7, 0); down.visible = true; down.position.set(-1, ha + 0.7, 0); }
    g.rotation.y = Math.sin(t * 0.5) * 0.4;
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
props.faces = (() => {
  // The MASH-O-MATIC 3000: two famous heads ride down glass tubes, the machine rattles and
  // steams, and a two-tone mashed head pops out of the porthole. Loops every 3.6 seconds.
  const g = new THREE.Group();
  const machine = new THREE.Group();
  g.add(machine);
  // Body, trim and feet
  machine.add(at(outlined(new THREE.BoxGeometry(3.2, 2.9, 1.8), 0x3d4552, 0.035), 0, 0, 0));
  machine.add(at(outlined(new THREE.BoxGeometry(3.4, 0.25, 2), 0x252a33, 0.06), 0, 1.55, 0));
  machine.add(at(outlined(new THREE.BoxGeometry(3.4, 0.25, 2), 0x252a33, 0.06), 0, -1.55, 0));
  for (const x of [-1.3, 1.3]) machine.add(at(outlined(new THREE.CylinderGeometry(0.18, 0.24, 0.35, 12), 0x1b1f26, 0.1), x, -1.85, 0.4));
  // Hazard stripe along the bottom
  const stripe = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#ffd23f'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#1d1a2e';
    for (let i = -2; i < 18; i++) { x.beginPath(); x.moveTo(i * 16, 32); x.lineTo(i * 16 + 8, 32); x.lineTo(i * 16 + 24, 0); x.lineTo(i * 16 + 16, 0); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  machine.add(at(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.3), new THREE.MeshBasicMaterial({ map: stripe })), 0, -1.22, 0.91));
  // Sign on top
  const sign = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112;
    const x = c.getContext('2d');
    x.fillStyle = '#12161d'; x.fillRect(0, 0, 512, 112);
    x.strokeStyle = '#7dffb0'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 100);
    x.font = '900 52px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#7dffb0'; x.shadowBlur = 16; x.fillStyle = '#b9ffd6'; x.fillText('MASH-O-MATIC', 256, 50);
    x.font = '700 22px system-ui, sans-serif'; x.shadowBlur = 0; x.fillStyle = '#ffd23f'; x.fillText('★ 3000 ★', 256, 90);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  machine.add(at(outlined(new THREE.BoxGeometry(2.7, 0.62, 0.14), 0x12161d, 0.06), 0, 2.05, 0.3));
  machine.add(at(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.57), new THREE.MeshBasicMaterial({ map: sign })), 0, 2.05, 0.38));
  // Porthole: brass ring, swirling glowing brew behind the glass
  const ring = outlined(new THREE.TorusGeometry(0.85, 0.14, 12, 40), 0xc9a24a, 0.06);
  machine.add(at(ring, -0.2, 0.15, 0.92));
  const swirl = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(128, 128, 10, 128, 128, 128); grd.addColorStop(0, '#fff3fb'); grd.addColorStop(0.5, '#ff7ac6'); grd.addColorStop(1, '#5a2ee6');
    x.fillStyle = grd; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(77,225,255,.8)'; x.lineWidth = 10;
    for (let a = 0; a < 3; a++) { x.beginPath(); for (let k = 0; k < 60; k++) { const r = k * 2, th = k * 0.12 + a * 2.09; x.lineTo(128 + Math.cos(th) * r, 128 + Math.sin(th) * r); } x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const brew = new THREE.Mesh(new THREE.CircleGeometry(0.84, 40), new THREE.MeshBasicMaterial({ map: swirl }));
  machine.add(at(brew, -0.2, 0.15, 0.9));
  // Gauges and blinking bulbs on the right of the front panel
  const needles = [];
  [[1.05, 0.75], [1.05, -0.25]].forEach(([x, y]) => {
    machine.add(at(outlined(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24), 0xfff7e3, 0.08), x, y, 0.92).rotateX(Math.PI / 2));
    const n = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2e88 }));
    n.geometry.translate(0, 0.12, 0);
    machine.add(at(n, x, y, 0.98)); needles.push(n);
  });
  const bulbs = [0xff4d6d, 0xffd23f, 0x7dffb0, 0x4de1ff, 0xff7ac6].map((c, i) => {
    const b = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: c }));
    machine.add(at(b, -1.2 + i * 0.6, 1.8, 0.75, 0.1)); return b;
  });
  // Chimney with puffs of steam
  machine.add(at(outlined(new THREE.CylinderGeometry(0.2, 0.25, 0.9, 14), 0x252a33, 0.08), 1.1, 2.6, -0.4));
  const puffs = Array.from({ length: 5 }, (_, i) => { const p = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); p.userData.o = i / 5; machine.add(p); return p; });
  // Glass tubes on each side, with a head riding down into each
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.22, depthWrite: false });
  const looks = [[0xff5a5f, { eyes: 'big', mouth: 'grin', teeth: 'buck', hat: 'tophat', face: 'none' }], [0x4d8bff, { eyes: 'angry', mouth: 'smile', teeth: 'none', hat: 'none', face: 'shades' }]];
  const tubes = [-1, 1].map((s, i) => {
    const x = s * 2.35;
    const tube = new THREE.Group();
    tube.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3.2, 24, 1, true), glass), 0, 0.4, 0));
    tube.add(at(outlined(new THREE.TorusGeometry(0.56, 0.07, 8, 28), 0xc9a24a, 0.1), 0, 2.0, 0).rotateX(Math.PI / 2));
    tube.add(at(outlined(new THREE.CylinderGeometry(0.62, 0.7, 0.3, 24), 0x252a33, 0.06), 0, -1.25, 0));
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), new THREE.MeshBasicMaterial({ color: looks[i][0], transparent: true, opacity: 0.55 }));
    tube.add(liquid);
    // Pipe into the machine
    tube.add(at(outlined(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 10), 0x9aa6b5, 0.1), -s * 0.55, -0.9, 0).rotateZ(Math.PI / 2));
    const head = new THREE.Group();
    head.add(outlined(SPHERE, looks[i][0], 0.05));
    head.add(makeEyes(looks[i][1].eyes), makeMouth(looks[i][1].mouth), makeTeeth(looks[i][1].teeth, looks[i][1].mouth), makeFace(looks[i][1].face));
    const hat = makeHat(looks[i][1].hat); hat.position.y = 0.96; head.add(hat);
    head.scale.setScalar(0.42);
    tube.add(head);
    tube.position.x = x;
    g.add(tube);
    return { tube, liquid, head, s };
  });
  // The mashed result: a head that's half one color, half the other, popping out of the porthole
  const mash = new THREE.Group();
  const halfL = outlined(new THREE.SphereGeometry(1, 32, 24, -Math.PI / 2, Math.PI), looks[0][0], 0.05);
  const halfR = outlined(new THREE.SphereGeometry(1, 32, 24, Math.PI / 2, Math.PI), looks[1][0], 0.05);
  mash.add(halfL, halfR, makeEyes('big'), makeMouth('grin'), makeFace('shades'));
  const mhat = makeHat('tophat'); mhat.position.y = 0.96; mash.add(mhat);
  mash.position.set(-0.2, 0.15, 1.2);
  g.add(mash);
  const spark = new THREE.Group();
  for (let i = 0; i < 10; i++) { const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd23f : 0x7dffb0 })); s2.userData.a = (i / 10) * Math.PI * 2; spark.add(s2); }
  spark.position.copy(mash.position);
  g.add(spark);
  g.position.y = 0.2;
  g.userData.boost = 1.3;
  g.userData.tick = t => {
    const cyc = 3.6, k = (t % cyc) / cyc; // 0-0.4 heads ride down, 0.4-0.65 cook, 0.65-1 mash shows
    const down = Math.min(1, k / 0.4), cook = k > 0.38 && k < 0.66;
    tubes.forEach(({ liquid, head }, i) => {
      const lvl = 1.6 - down * 1.1 + (k > 0.66 ? (k - 0.66) / 0.34 * 1.1 : 0);
      liquid.scale.y = Math.max(0.05, lvl); liquid.position.y = -1.1 + liquid.scale.y / 2;
      const show = k < 0.42;
      head.visible = show;
      head.position.y = 2.6 - down * 3.2 + Math.sin(t * 6 + i) * 0.05;
      head.rotation.y = Math.sin(t * 2 + i * 2) * 0.6;
    });
    // Rattle while cooking
    const shake = cook ? 1 : 0.15;
    machine.position.x = Math.sin(t * 47) * 0.06 * shake;
    machine.rotation.z = Math.sin(t * 31) * 0.02 * shake;
    brew.rotation.z = -t * (cook ? 9 : 1.5);
    needles.forEach((n, i) => { n.rotation.z = cook ? Math.sin(t * 20 + i * 2) * 1.2 : -0.9 + i * 0.3 + Math.sin(t) * 0.1; });
    bulbs.forEach((b, i) => { b.visible = cook ? Math.floor(t * 12 + i) % 2 === 0 : Math.floor(t * 2) % bulbs.length !== i; });
    puffs.forEach(p => { const q = (t * (cook ? 0.9 : 0.35) + p.userData.o) % 1; p.position.set(1.1 + Math.sin(q * 6 + p.userData.o * 9) * 0.25, 3.1 + q * 1.6, -0.4); p.scale.setScalar(0.15 + q * 0.35); p.material.opacity = 0.65 * (1 - q); });
    // Pop!
    const pk = k < 0.66 ? 0 : Math.min(1, (k - 0.66) / 0.08);
    const pop = pk < 1 ? pk * 1.2 : 1 + Math.sin((k - 0.74) * 30) * 0.04;
    mash.visible = k > 0.66;
    mash.scale.setScalar(0.62 * pop);
    mash.position.z = 1.2 + pk * 0.5;
    mash.rotation.y = Math.sin(t * 2.5) * 0.35;
    spark.visible = k > 0.66 && k < 0.82;
    spark.children.forEach((s2, i) => { const a = s2.userData.a + t * 3, r = 0.8 + (k - 0.66) * 6; s2.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.6); s2.rotation.x = t * 5; });
    g.rotation.y = Math.sin(t * 0.5) * 0.28;
  };
  return g;
})();
props.poker = (() => {
  // A fanned royal flush over stacks of chips, slowly turning
  const g = new THREE.Group();
  const card = (label, red, i) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 180;
    const x = c.getContext('2d');
    x.fillStyle = '#fbfaf6'; x.beginPath(); x.roundRect(2, 2, 124, 176, 12); x.fill();
    x.fillStyle = red ? '#d3263b' : '#16171d'; x.font = '800 44px system-ui'; x.textBaseline = 'top'; x.fillText(label, 10, 8);
    x.font = '84px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♥', 64, 112);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.6), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    const piv = new THREE.Group(); piv.add(m); m.position.y = 0.9;
    piv.rotation.z = (2 - i) * 0.22; piv.position.z = i * 0.02;
    return piv;
  };
  const fan = new THREE.Group();
  ['10', 'J', 'Q', 'K', 'A'].forEach((l, i) => fan.add(card(l, true, i)));
  fan.position.y = 0.9;
  g.add(fan);
  const colors = [0xd8263a, 0x1f6b3a, 0x1d1a2e, 0xf2c14e];
  colors.forEach((col, k) => {
    const st = new THREE.Group();
    for (let i = 0; i < 5 + k * 2; i++) { const c = outlined(new THREE.CylinderGeometry(0.42, 0.42, 0.13, 24), col, 0.06); c.position.y = i * 0.14; st.add(c); }
    st.position.set((k - 1.5) * 1.05, -1.1, 0.6 - (k % 2) * 0.5);
    g.add(st);
  });
  g.userData.tick = t => { g.rotation.y = Math.sin(t * 0.7) * 0.5; fan.rotation.z = Math.sin(t * 1.3) * 0.06; };
  return g;
})();
props.spell = (() => {
  // A cartoon bee buzzing round a spelling-bee microphone
  const g = new THREE.Group();
  const mic = new THREE.Group();
  mic.add(at(outlined(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10), 0x9aa6b5, 0.1), 0, -0.6, 0));
  mic.add(at(outlined(new THREE.CylinderGeometry(0.6, 0.75, 0.12, 24), 0x3b3a48, 0.06), 0, -1.7, 0));
  mic.add(at(outlined(SMALL_SPHERE, 0x3b3a48, 0.06), 0, 0.65, 0, [0.42, 0.55, 0.42]));
  g.add(mic);
  const bee = new THREE.Group();
  const body = outlined(SMALL_SPHERE, 0xffd23f, 0.06); body.scale.set(0.7, 0.55, 0.55); bee.add(body);
  for (const x of [-0.18, 0.18]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 24, 1, true), flatInk); st.rotation.z = Math.PI / 2; st.scale.set(1, 1, 1.05); bee.add(at(st, x, 0, 0, [1.1, 1, 1])); }
  const head = outlined(SMALL_SPHERE, 0x2b2b33, 0.06); head.scale.setScalar(0.32); bee.add(at(head, 0.72, 0.08, 0));
  bee.add(at(sph(0xffffff, 0.15), 0.85, 0.18, 0.2, 0.09), at(sph(0xffffff, 0.15), 0.85, 0.18, -0.2, 0.09));
  const wings = [-1, 1].map(s2 => { const wg = new THREE.Mesh(SMALL_SPHERE, new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.85 })); wg.scale.set(0.35, 0.08, 0.22); bee.add(at(wg, 0, 0.5, s2 * 0.3)); return wg; });
  const sting = outlined(new THREE.ConeGeometry(0.08, 0.25, 8), 0x2b2b33, 0.1); sting.rotation.z = Math.PI / 2; bee.add(at(sting, -0.8, 0, 0));
  g.add(bee);
  g.userData.tick = t => {
    const a = t * 1.4;
    bee.position.set(Math.cos(a) * 2.1, 0.5 + Math.sin(t * 3) * 0.3, Math.sin(a) * 1.2);
    bee.rotation.y = -a - Math.PI / 2;
    wings.forEach((wg, i) => { wg.rotation.x = Math.sin(t * 40 + i * Math.PI) * 0.7; });
    mic.rotation.y = Math.sin(t * 0.8) * 0.3;
  };
  return g;
})();
props.clock = (() => {
  // A chunky stopwatch: a glowing face, a hand that sweeps, the button on top clicking down
  const g = new THREE.Group();
  const body = outlined(new THREE.CylinderGeometry(1.5, 1.5, 0.55, 48), 0x9b8cff, 0.05); body.rotation.x = Math.PI / 2; g.add(body);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.22, 48), new THREE.MeshBasicMaterial({ color: 0xfff7e3 })); face.position.z = 0.29; g.add(face);
  for (let i = 0; i < 12; i++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.05, i % 3 ? 0.14 : 0.26, 0.02), flatInk); const a = i / 12 * Math.PI * 2; tk.position.set(Math.sin(a) * 1.03, Math.cos(a) * 1.03, 0.3); tk.rotation.z = -a; g.add(tk); }
  const hand = new THREE.Group(); const hb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.0, 0.03), new THREE.MeshBasicMaterial({ color: 0xff5d8f })); hb.position.y = 0.45; hand.add(hb); hand.position.z = 0.32; g.add(hand);
  const hub = outlined(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), 0x1d1a2e, 0.03); hub.rotation.x = Math.PI / 2; hub.position.z = 0.33; g.add(hub);
  const stem = outlined(new THREE.CylinderGeometry(0.16, 0.16, 0.35, 16), 0xd8d2ff, 0.04); stem.position.y = 1.65; g.add(stem);
  const btn = outlined(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 24), 0xff5d8f, 0.04); btn.position.y = 1.9; g.add(btn);
  g.userData.tick = t => {
    hand.rotation.z = -((t * 1.2) % (Math.PI * 2));
    btn.position.y = 1.9 - (Math.sin(t * 2.4) > 0.92 ? 0.08 : 0);
    g.rotation.y = Math.sin(t * 0.6) * 0.35;
  };
  return g;
})();
props.who = (() => {
  // Who Am I?: a round head wearing a headband with a card clipped to the front (the back of it: a big "?"),
  // eyes glancing up at it
  const g = new THREE.Group();
  const head = outlined(new THREE.SphereGeometry(1.35, 40, 28), 0xff9f43, 0.05); g.add(head);
  const eyes = [];
  for (const x of [-0.45, 0.45]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff })); white.position.set(x, -0.25, 1.17); white.scale.z = 0.5; g.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: 0x1d1a2e })); pupil.position.set(x, -0.2, 1.31); g.add(pupil); eyes.push(pupil);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1d1a2e })); mouth.position.set(0, -0.72, 1.12); mouth.rotation.z = Math.PI; g.add(mouth);
  // the headband
  const band = outlined(new THREE.TorusGeometry(1.36, 0.11, 12, 56), 0x7a3f12, 0.12); band.rotation.x = Math.PI / 2 - 0.22; band.position.y = 0.45; g.add(band);
  // the card: candy stripes and a "?"
  const c = document.createElement('canvas'); c.width = 256; c.height = 360;
  const x = c.getContext('2d');
  x.fillStyle = '#fffdf7'; x.beginPath(); x.roundRect(0, 0, 256, 360, 26); x.fill();
  x.save(); x.beginPath(); x.roundRect(13, 13, 230, 334, 17); x.clip(); x.fillStyle = '#ff5d8f'; x.fillRect(0, 0, 256, 360);
  x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 13; for (let i = -360; i < 620; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i - 360, 360); x.stroke(); } x.restore();
  x.fillStyle = '#fffdf7'; x.beginPath(); x.arc(128, 170, 76, 0, Math.PI * 2); x.fill(); x.lineWidth = 6; x.strokeStyle = '#1d1a2e'; x.stroke();
  x.fillStyle = '#ff5d8f'; x.font = '900 116px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 128, 176);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Group();
  const edge = outlined(new THREE.BoxGeometry(1.2, 1.68, 0.05), 0xfffdf7, 0.04); card.add(edge);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.66), new THREE.MeshBasicMaterial({ map: tex })); face.position.z = 0.03; card.add(face);
  const pin = new THREE.Group(); pin.position.set(0, 0.62, 1.22); g.add(pin);
  card.position.set(0, 0.86, 0.05); card.rotation.x = -0.12; pin.add(card);
  const clip = outlined(new THREE.BoxGeometry(0.34, 0.24, 0.14), 0x2b2b33, 0.12); clip.position.set(0, 0.04, 0.02); pin.add(clip);
  g.userData.tick = t => {
    pin.rotation.z = Math.sin(t * 1.7) * 0.06; // the card wobbles on its clip
    const up = (Math.sin(t * 0.9) + 1) / 2; for (const e of eyes) e.position.y = -0.24 + 0.1 * up; // glancing up at it
    g.rotation.y = Math.sin(t * 0.6) * 0.4;
  };
  return g;
})();
props.gavel = (() => {
  // An auctioneer's gavel: it lifts slowly, then comes down hard on its sound block (a little bounce)
  const g = new THREE.Group();
  const block = outlined(new THREE.CylinderGeometry(1.1, 1.2, 0.35, 40), 0x7a4a2a, 0.05); block.position.y = -0.9; g.add(block);
  const ring = outlined(new THREE.TorusGeometry(1.0, 0.05, 8, 40), 0xe0b04a, 0.02); ring.rotation.x = Math.PI / 2; ring.position.y = -0.72; g.add(ring);
  // The pivot is at the grip; the head sits crosswise at the far end, right over the block
  const arm = new THREE.Group(); arm.position.set(2.4, -0.3, 0); g.add(arm);
  const handle = outlined(new THREE.CylinderGeometry(0.1, 0.13, 2.2, 16), 0x8b5a33, 0.04); handle.rotation.z = Math.PI / 2; handle.position.x = -1.1; arm.add(handle);
  const head = outlined(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 28), 0x6a3d20, 0.05); head.rotation.x = Math.PI / 2; head.position.x = -2.4; arm.add(head);
  for (const z of [-0.42, 0.42]) { const band = outlined(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 28), 0xe0b04a, 0.02); band.rotation.x = Math.PI / 2; band.position.set(-2.4, 0, z); arm.add(band); }
  const ease = x => x * x * (3 - 2 * x);
  g.userData.tick = t => {
    const k = (t * 0.8) % 1;
    // up slowly (0 → 0.55), hold, then a fast strike (0.7 → 0.78), a tiny bounce, rest
    let lift;
    if (k < 0.55) lift = 0.75 * ease(k / 0.55);
    else if (k < 0.7) lift = 0.75;
    else if (k < 0.78) lift = 0.75 * (1 - Math.pow((k - 0.7) / 0.08, 2));
    else if (k < 0.86) lift = 0.08 * Math.sin((k - 0.78) / 0.08 * Math.PI);
    else lift = 0;
    arm.rotation.z = -lift;
    const hit = k >= 0.78 && k < 0.82;
    block.position.y = -0.9 - (hit ? 0.04 : 0); ring.position.y = block.position.y + 0.18;
    g.rotation.y = Math.sin(t * 0.5) * 0.35;
  };
  return g;
})();
Object.values(props).forEach(p => {
  // Measure each picture once so it can be centered in the middle band and sized to fit
  const box = new THREE.Box3().setFromObject(p), size = box.getSize(new THREE.Vector3());
  p.userData.cy = (box.min.y + box.max.y) / 2;
  p.userData.fit = 0.5 * Math.min(1, 5.2 / Math.max(size.y, size.x * 0.75)) * (p.userData.boost || 1);
  p.visible = false;
  groups.intro.add(p);
});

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

// ---------- podium: an awards ceremony on the theater stage ----------
// Round tiered pedestals (dark marble base, a metal drum, a gold-trimmed top), a medal on the front
// of each, and a spotlight beam on each of the top three. The lobby's theater (curtains, sweeping lights) is the backdrop.
function medalTexture(n, c1, c2) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(100, 90, 10, 128, 128, 128);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, c1); g.addColorStop(1, c2);
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill();
  x.lineWidth = 10; x.strokeStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(128, 128, 104, 0, Math.PI * 2); x.stroke();
  x.font = '800 140px "Bricolage Grotesque", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 12; x.strokeStyle = 'rgba(40,24,0,.55)'; x.strokeText(n, 128, 140);
  x.fillStyle = '#ffffff'; x.fillText(n, 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const podiumSpots = [
  { x: 0, h: 2.5, c: 0xe6b83f, c1: '#ffe48a', c2: '#b8861e', beam: 0xffe6a0 }, // gold
  { x: -3.1, h: 1.75, c: 0xc3cad4, c1: '#ffffff', c2: '#8d96a3', beam: 0xdfe8ff }, // silver
  { x: 3.1, h: 1.2, c: 0xc0814f, c1: '#ffd0a8', c2: '#8a4f24', beam: 0xffd9b8 }, // bronze
];
const podiumBeamTex = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
})();
const podiumBlocks = podiumSpots.map((s, i) => {
  const g = new THREE.Group();
  const base = outlined(new THREE.CylinderGeometry(1.55, 1.7, 0.4, 48), 0x2b2632, 0.04);
  base.position.y = 0.2;
  const drumH = s.h - 0.62;
  const drum = outlined(new THREE.CylinderGeometry(1.22, 1.3, drumH, 48), s.c, 0.04);
  drum.position.y = 0.4 + drumH / 2;
  // Fluting: thin darker ribs around the drum
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, drumH * 0.86, 0.06), toon(new THREE.Color(s.c).multiplyScalar(0.72).getHex()));
    rib.position.set(Math.sin(a) * 1.27, 0.4 + drumH / 2, Math.cos(a) * 1.27);
    g.add(rib);
  }
  const cap = outlined(new THREE.CylinderGeometry(1.45, 1.4, 0.22, 48), 0x2b2632, 0.04);
  cap.position.y = s.h - 0.11;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 8, 64), toon(0xf2c14e));
  rim.rotation.x = Math.PI / 2; rim.position.y = s.h;
  const medal = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), new THREE.MeshBasicMaterial({ map: medalTexture(i + 1, s.c1, s.c2), transparent: true }));
  medal.position.set(0, 0.4 + drumH * 0.55, 1.32);
  // Ribbon tails under the medal
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.6), new THREE.MeshBasicMaterial({ color: [0xd33f49, 0x3a6ff7, 0x2fb67c][i], side: THREE.DoubleSide }));
    tail.position.set(side * 0.2, 0.4 + drumH * 0.55 - 0.65, 1.3); tail.rotation.z = side * 0.25;
    g.add(tail);
  }
  // A spotlight beam from the rig above, and a warm pool on the pedestal top
  const LEN = 11 - s.h;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.55, LEN, 40, 1, true), new THREE.MeshBasicMaterial({
    color: s.beam, alphaMap: podiumBeamTex, transparent: true, opacity: i === 0 ? 0.16 : 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  beam.position.y = s.h + LEN / 2;
  g.userData.beam = beam;
  g.add(base, drum, cap, rim, medal, beam);
  g.position.set(s.x, 0, 0);
  g.userData.h = s.h;
  groups.final.add(g);
  return g;
});
// ---------- the finale set: marquee, red carpet, nameplates, trophies, balloons, fireworks, sparkles ----------
const finaleSet = (() => {
  const g = groups.final;
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
  // A light-bulb marquee over the stage with the champion's name on it
  const signCv = document.createElement('canvas'); signCv.width = 1024; signCv.height = 220;
  const signTex = new THREE.CanvasTexture(signCv); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  const SW = 7.4, SH = 1.45, SY = 6.75, SZ = -3.6;
  const board = outlined(new THREE.BoxGeometry(SW + 0.5, SH + 0.5, 0.25), 0x2a0d12, 0.02);
  board.position.set(0, SY, SZ - 0.15);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: signTex }));
  face.position.set(0, SY, SZ);
  g.add(board, face);
  const bulbs = [];
  const BULB = new THREE.SphereGeometry(0.075, 10, 8);
  const per = (w, h) => { const pts = []; const nx = 26, ny = 6; for (let i = 0; i <= nx; i++) { pts.push([-w / 2 + (w * i) / nx, h / 2], [-w / 2 + (w * i) / nx, -h / 2]); } for (let j = 1; j < ny; j++) { pts.push([-w / 2, -h / 2 + (h * j) / ny], [w / 2, -h / 2 + (h * j) / ny]); } return pts; };
  per(SW + 0.32, SH + 0.32).forEach(([x, y], i) => { const b = new THREE.Mesh(BULB, glow(0xfff3c4)); b.position.set(x, SY + y, SZ + 0.05); b.userData.k = i; g.add(b); bulbs.push(b); });
  // Ropes up to the rigging
  for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4), glow(0x111111)); r.position.set(sx * (SW / 2 - 0.4), SY + SH / 2 + 2.2, SZ - 0.1); g.add(r); }
  function drawSign(name) {
    const x = signCv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, '#3a0c16'); gr.addColorStop(1, '#14040a');
    x.fillStyle = gr; x.fillRect(0, 0, 1024, 220);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 40px "Bricolage Grotesque", system-ui, sans-serif'; x.fillStyle = '#f2c14e';
    x.fillText('★  PARTY NIGHT CHAMPION  ★', 512, 52);
    let size = 112; x.font = `900 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    while (x.measureText(name).width > 940 && size > 50) { size -= 6; x.font = `900 ${size}px "Bricolage Grotesque", system-ui, sans-serif`; }
    x.shadowColor = '#ffcf3a'; x.shadowBlur = 28; x.fillStyle = '#fff6d6'; x.fillText(name, 512, 140);
    x.shadowBlur = 0;
    signTex.needsUpdate = true;
  }
  drawSign('');

  // Red carpet from the front of the stage up to the winner's pedestal, with brass posts and velvet ropes
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 6.6), new THREE.MeshToonMaterial({ color: 0xb3122c, gradientMap: gradient }));
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.025, 1.7 + 3.3); g.add(carpet);
  for (const sx of [-1, 1]) { const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 6.6), glow(0xf2c14e)); edge.rotation.x = -Math.PI / 2; edge.position.set(sx * 0.95, 0.03, 5); g.add(edge); }
  const brass = toon(0xe2b04a), velvet = toon(0x7a0f22);
  for (const sx of [-1, 1]) {
    const posts = [2.4, 4.5, 6.6].map(z => {
      const p = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 12), brass); pole.position.y = 0.5;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 20), brass); foot.position.y = 0.03;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), brass); knob.position.y = 1.05;
      p.add(pole, foot, knob); p.position.set(sx * 1.35, 0, z); g.add(p); return p;
    });
    for (let k = 0; k < posts.length - 1; k++) {
      const a = posts[k].position, b = posts[k + 1].position;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, 0.98, a.z), new THREE.Vector3(a.x, 0.62, (a.z + b.z) / 2), new THREE.Vector3(b.x, 0.98, b.z));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.045, 8), velvet));
    }
  }

  // Gold nameplates on the front of each pedestal
  const plates = podiumBlocks.map((b, i) => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(b.position.x, 0.21, 1.74); m.rotation.x = -0.12;
    g.add(m);
    return { cv, tex, name: null };
  });
  function drawPlate(pl, i, name, pts) {
    const key = name + '|' + pts;
    if (pl.name === key) return;
    pl.name = key;
    const x = pl.cv.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, ['#ffe48a', '#f4f6fa', '#ffd0a8'][i]); gr.addColorStop(1, ['#b8861e', '#8d96a3', '#8a4f24'][i]);
    x.fillStyle = gr; x.beginPath(); x.roundRect(2, 2, 508, 92, 14); x.fill();
    x.strokeStyle = 'rgba(40,24,0,.55)'; x.lineWidth = 4; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#24160a';
    let size = 44; x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    const text = name ? `${name} · ${pts}` : '';
    while (x.measureText(text).width > 470 && size > 20) { size -= 3; x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`; }
    x.fillText(text, 256, 50);
    pl.tex.needsUpdate = true;
  }

  // A laurel wreath around the gold medal
  const leafGeo = new THREE.SphereGeometry(1, 10, 6), leafMat = toon(0x3f9a4a);
  const gold = podiumBlocks[0], medalY = 0.4 + (podiumSpots[0].h - 0.62) * 0.55;
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + side * (0.35 + k * 0.27);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.scale.set(0.07, 0.14, 0.03);
    leaf.position.set(Math.cos(a) * 0.78, medalY + Math.sin(a) * 0.78 + 0.0, 1.36);
    leaf.rotation.z = a + side * 0.6;
    gold.add(leaf);
  }

  // Two big gold trophies at the back corners of the stage
  const cupPts = [[0, 0], [0.55, 0], [0.55, 0.12], [0.18, 0.2], [0.14, 0.75], [0.35, 0.9], [0.62, 1.25], [0.72, 1.75], [0.74, 1.85], [0.6, 1.85]].map(([x, y]) => new THREE.Vector2(x, y));
  const cupGeo = new THREE.LatheGeometry(cupPts, 32);
  const trophyMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.85, roughness: 0.25, emissive: 0x3a2600, side: THREE.DoubleSide });
  const trophies = [-1, 1].map(sx => {
    const t = new THREE.Group();
    const plinth = outlined(new THREE.BoxGeometry(1.3, 1.3, 1.3), 0x1d1a22, 0.03); plinth.position.y = 0.65;
    const cup = new THREE.Mesh(cupGeo, trophyMat); cup.position.y = 1.3;
    for (const hx of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 10, 24, Math.PI * 1.2), trophyMat); h.position.set(hx * 0.72, 2.55, 0); h.rotation.z = hx > 0 ? -Math.PI * 0.6 : Math.PI * 1.6; t.add(h); }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), glow(0xfff1a8)); star.position.y = 3.45; t.add(star); t.userData.star = star;
    t.add(plinth, cup);
    t.position.set(sx * 6.7, 0, -3.4); t.scale.setScalar(1.1);
    g.add(t);
    return t;
  });
  // Warm light so the metal shines
  const shine = new THREE.PointLight(0xffe2a8, 18, 14); shine.position.set(0, 6, 4); g.add(shine);

  // Flower bouquets at the foot of the winner's pedestal
  const petal = [0xff5d8f, 0xffd23f, 0xffffff, 0xff8a3d, 0xc77dff];
  for (const sx of [-1, 1]) {
    const b = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 14, 1, true), toon(0xf4efe6)); wrap.rotation.x = Math.PI; wrap.position.y = 0.35;
    b.add(wrap);
    for (let k = 0; k < 9; k++) { const f = new THREE.Mesh(SMALL_SPHERE, toon(petal[k % petal.length])); f.scale.setScalar(0.13); const a = k * 2.4; f.position.set(Math.cos(a) * 0.2 * (k % 3 ? 1 : 0.3), 0.78 + (k % 3) * 0.05, Math.sin(a) * 0.2 * (k % 3 ? 1 : 0.3)); b.add(f); }
    b.position.set(sx * 1.55, 0, 1.55); b.rotation.z = sx * 0.25;
    g.add(b);
  }

  // Balloons in everyone's colors drifting up behind the podium
  const BAL = 22;
  const balloon = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshToonMaterial({ gradientMap: gradient }), BAL);
  balloon.frustumCulled = false; g.add(balloon);
  const strings = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 1), glow(0xdddddd), BAL);
  strings.frustumCulled = false; g.add(strings);
  const bal = Array.from({ length: BAL }, (_, i) => ({ x: (Math.random() - 0.5) * 18, z: -3 - Math.random() * 2.5, y: Math.random() * 14 - 2, v: 0.5 + Math.random() * 0.5, ph: Math.random() * 6 }));
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(1, 1.18, 1), ONE = new THREE.Vector3(1, 1, 1);

  // Fireworks: bursts of glowing sparks high behind the stage
  const SPARKS = 90, BURSTS = 4;
  const bursts = Array.from({ length: BURSTS }, () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; g.add(pts);
    return { pts, at: -10, cx: 0, cy: 0, dirs: Array.from({ length: SPARKS }, () => new THREE.Vector3().randomDirection().multiplyScalar(0.7 + Math.random() * 0.5)) };
  });
  let nextBurst = 0, colors = [0xffd23f];

  // Gold sparkles swirling around the champion
  const SP = 50;
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SP * 3), 3));
  const sparkles = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xffe27a, size: 0.12, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparkles.frustumCulled = false; g.add(sparkles);
  const sp = Array.from({ length: SP }, () => ({ r: 0.9 + Math.random() * 0.8, h: Math.random() * 3.4, s: 0.6 + Math.random() * 1.4, a: Math.random() * 6.3 }));

  return {
    set(players) {
      const sorted = players.slice().sort((a, b) => b.total - a.total);
      drawSign(sorted[0] ? sorted[0].name : '');
      plates.forEach((pl, i) => drawPlate(pl, i, sorted[i] ? sorted[i].name : '', sorted[i] ? sorted[i].total : ''));
      colors = players.map(p => new THREE.Color(p.color).getHex()).concat([0xffd23f, 0xffffff]);
      bal.forEach((b, i) => balloon.setColorAt(i, new THREE.Color(colors[i % colors.length])));
      balloon.instanceColor.needsUpdate = true;
    },
    tick(dt, t) {
      bulbs.forEach(b => b.material.color.setHex((Math.floor(t * 5) + b.userData.k) % 3 ? 0xfff3c4 : 0xf2a83a));
      trophies.forEach((tr, i) => { tr.rotation.y = Math.sin(t * 0.6 + i) * 0.35; tr.userData.star.rotation.y = t * 2; tr.userData.star.scale.setScalar(1 + Math.sin(t * 4 + i) * 0.2); });
      bal.forEach((b, i) => {
        b.y += b.v * dt; if (b.y > 13) { b.y = -1.5; b.x = (Math.random() - 0.5) * 18; }
        P.set(b.x + Math.sin(t * 0.7 + b.ph) * 0.5, b.y, b.z);
        M.compose(P, Q.identity(), SC); balloon.setMatrixAt(i, M);
        P.y -= 0.95; M.compose(P, Q.identity(), ONE); strings.setMatrixAt(i, M);
      });
      balloon.instanceMatrix.needsUpdate = true; strings.instanceMatrix.needsUpdate = true;
      if (t > nextBurst) {
        const b = bursts.reduce((o, x) => (x.at < o.at ? x : o));
        b.at = t; b.cx = (Math.random() < 0.5 ? -1 : 1) * (4.6 + Math.random() * 3.6); b.cy = 6.2 + Math.random() * 2.6; b.pts.material.color.setHex(colors[Math.floor(Math.random() * colors.length)]);
        nextBurst = t + 0.7 + Math.random() * 1.1;
      }
      for (const b of bursts) {
        const k = t - b.at, arr = b.pts.geometry.attributes.position.array;
        b.pts.visible = k < 1.8;
        if (!b.pts.visible) continue;
        const r = 2.3 * (1 - Math.pow(1 - Math.min(1, k / 1.1), 3));
        b.dirs.forEach((d, i) => { arr[i * 3] = b.cx + d.x * r; arr[i * 3 + 1] = b.cy + d.y * r - k * k * 0.9; arr[i * 3 + 2] = -4.2 + d.z * r * 0.4; });
        b.pts.geometry.attributes.position.needsUpdate = true;
        b.pts.material.opacity = Math.max(0, 1 - k / 1.8);
      }
      const arr = sgeo.attributes.position.array, h0 = podiumSpots[0].h;
      sp.forEach((s, i) => { const a = s.a + t * s.s; arr[i * 3] = Math.cos(a) * s.r; arr[i * 3 + 1] = h0 + ((s.h + t * 0.5 * s.s) % 3.4); arr[i * 3 + 2] = Math.sin(a) * s.r * 0.6; });
      sgeo.attributes.position.needsUpdate = true;
      sparkles.material.opacity = 0.65 + Math.sin(t * 6) * 0.3;
    },
  };
})();

// ---------- actors ----------
const actors = new Map(); // playerId → { blob, label, color }
function actorFor(p) {
  let a = actors.get(p.id);
  const lookKey = p.color + JSON.stringify(p.look || {});
  if (!a || a.lookKey !== lookKey) {
    // New player, or they changed their look: rebuild the model, keep their spot and label.
    const old = a;
    const blob = makeNoodle(p.color, p.look || p.id);
    blob.userData.id = p.id;
    let label = old && old.label;
    if (!label) { label = document.createElement('div'); label.className = 's3-label'; labelsEl.appendChild(label); }
    if (old) {
      const parent = old.blob.parent;
      if (parent) { parent.remove(old.blob); parent.add(blob); }
      blob.position.copy(old.blob.position);
      blob.rotation.copy(old.blob.rotation);
      blob.userData.hopAt = performance.now() / 1000; // a happy hop for the new look
    }
    a = { ...(old || { x: 0, z: 0, scale: 1, enteredAt: performance.now() / 1000 }), blob, label, color: p.color, lookKey };
    actors.set(p.id, a);
  }
  a.emote = p.emote;
  return a;
}

// A glowing ring under your own blob in the lobby
const youRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.18, 64), new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.7 }));
youRing.rotation.x = -Math.PI / 2;
youRing.visible = false;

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

// The open gap between the two lobby side panels, measured on screen and turned into stage units,
// so the cast always stands where nobody's covered, whatever size the window is.
function lobbyGap() {
  const W = window.innerWidth;
  const left = document.getElementById('customPanel'), right = document.querySelector('#lobby .lineup-note');
  const lr = left && left.offsetParent ? left.getBoundingClientRect().right + 18 : 18;
  const rr = right && right.offsetParent ? right.getBoundingClientRect().left - 18 : W - 18;
  // Units per pixel on the front row (about 14.5 units from the camera)
  const visible = 2 * Math.tan((camera.fov * Math.PI) / 360) * 14.5 * camera.aspect;
  const perPx = visible / W;
  return { center: ((lr + rr) / 2 - W / 2) * perPx, width: Math.max(2, (rr - lr) * perPx) };
}
let lobbyCenter = 0;
function placeLobby(players) {
  // One row for up to 7; past that two rows, the back row standing in the gaps of the front row
  const n = players.length;
  const front = n > 7 ? Math.ceil(n / 2) : n;
  const gap = lobbyGap();
  lobbyCenter = gap.center;
  // Each Noodle is about 1.7 units wide with arms out at full size
  let scale = n > 7 ? 0.7 : n > 5 ? 0.76 : 0.82;
  scale = Math.min(scale, gap.width / front / 1.7);
  const spread = front > 1 ? Math.min(1.7, (gap.width - 1.7 * scale) / (front - 1)) : 0;
  players.forEach((p, i) => {
    const a = actorFor(p);
    const row = i < front ? 0 : 1;
    const k = row ? i - front : i, count = row ? n - front : front;
    a.x = (k - (count - 1) / 2) * spread + (row && count === front ? spread / 2 : 0) + gap.center;
    a.z = row ? -2.3 : 1.0;
    a.y = 0;
    a.scale = scale;
    a.mood = null;
    a.labelText = `<b>${A.escape(p.name)}</b>${p.id === A.state.hostId ? '<span>👑 host</span>' : p.id === A.myId() ? '<span>you</span>' : ''}`;
    a.placed = true;
    groups.lobby.add(a.blob);
  });
}

// ---------- the Spelling Bee: a vintage microphone at the front of the theater stage ----------
const BEE_MIC = { x: 0.62, z: 2.75 };
(() => {
  const g = groups.bee;
  const metal = 0xc9d2de, dark = 0x2a2e3a;
  const base = outlined(new THREE.CylinderGeometry(0.42, 0.5, 0.08, 32), dark, 0.05);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 12), toon(metal));
  pole.position.y = 1.0;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10), toon(metal));
  arm.position.set(-0.18, 2.05, 0); arm.rotation.z = 1.1;
  // A capsule-shaped old-time mic head with a grille
  const head = outlined(new THREE.CapsuleGeometry(0.13, 0.16, 6, 16), metal, 0.06);
  head.position.set(-0.4, 2.15, 0); head.rotation.z = 0.5;
  const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 20), toon(0xf2c14e));
  grille.position.copy(head.position); grille.rotation.z = 0.5;
  const mic = new THREE.Group();
  mic.add(base, pole, arm, head, grille);
  mic.position.set(BEE_MIC.x, 0, BEE_MIC.z);
  g.add(mic);
  // A warm pool of light on the spot where the speller stands
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.6, 'rgba(255,230,180,.45)'); gr.addColorStop(1, 'rgba(255,230,180,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.03, 2.2);
  g.add(pool);
})();

// Everyone still in stands in a row at the back; the speller walks up to the mic;
// whoever goes out walks off into the wings.
function placeBee(state) {
  const d = (state.round && state.round.data) || {};
  const players = state.players.filter(p => p.playing);
  const alive = new Set(d.alive || []), speller = d.turn && d.stage !== 'done' ? d.turn.player : null;
  const justOut = d.turn && d.stage === 'result' && d.turn.ok === false ? d.turn.player : null;
  const n = players.length, spread = Math.min(1.5, 8.5 / Math.max(1, n - 1));
  players.forEach((p, i) => {
    const a = actorFor(p);
    let slotX = (i - (n - 1) / 2) * spread;
    slotX += (slotX >= 0 ? 1 : -1) * 0.9; // leave a gap behind the mic so nobody hides behind the speller
    let x = slotX, z = -3.3, gone = false;
    if (p.id === speller) { x = 0; z = 2.2; }
    if (!alive.has(p.id) && p.id !== justOut) { x = slotX < 0 ? -11 : 11; z = -0.6; gone = true; }
    if (a.beeGone && gone) { a.placed = false; return; } // already off stage
    a.x = x; a.z = z; a.y = 0;
    a.scale = p.id === speller ? 0.72 : 0.46; // smaller, so the whole stage fits above the word panel
    a.beeGone = false; a.walkOff = gone;
    a.labelText = `<b>${A.escape(p.name)}</b>${p.id === speller ? '<span>🎤 spelling</span>' : ''}`;
    a.placed = true;
    groups.bee.add(a.blob);
  });
  const sp = speller && actors.get(speller);
  return sp;
}

// Standings are a moment, not a chart: everyone starts in last game's order, the columns grow to the new
// totals, then whoever moved swaps places (climbers pass in front, fallers behind) and the rank badges flip
// with a big ▲2 / ▼1. Timing (seconds from the start): grow 0.3–1.7, swap 2.0–3.0, arrows at 3.0.
const SWAP = { at: 2.0, dur: 1.0 };
function placeStandings(players, max) {
  const sorted = players.slice().sort((a, b) => b.total - a.total);
  const before = players.slice().sort((a, b) => b.prevTotal - a.prevTotal).map(p => p.id);
  const n = sorted.length;
  const spread = Math.min(2.4, 14 / Math.max(1, n));
  const slot = i => (i - (n - 1) / 2) * spread;
  sorted.forEach((p, i) => {
    const a = actorFor(p);
    const was = before.indexOf(p.id), moved = was - i; // + climbed, − dropped
    a.fromX = slot(was); a.toX = slot(i); a.moved = moved;
    a.x = a.toX;
    a.z = 0;
    a.scale = Math.min(0.85, spread / 2.6);
    a.fromH = 0.2 + 3.4 * (p.prevTotal / max);
    a.toH = 0.2 + 3.4 * (p.total / max);
    const gain = p.total - p.prevTotal;
    const bestGain = Math.max(...sorted.map(q => q.total - q.prevTotal));
    a.mood = moved > 0 || (gain > 0 && gain === bestGain) ? 'cheer' : moved < 0 || (n >= 3 && i === n - 1) ? 'slump' : null;
    const badge = moved ? `<i class="sd-rank"><s class="sd-was">#${was + 1}</s><s class="sd-now">#${i + 1}</s></i>` : `<i>#${i + 1}</i>`;
    const arrow = moved > 0 ? `<u class="sd-mv up">▲${moved}</u>` : moved < 0 ? `<u class="sd-mv down">▼${-moved}</u>` : '';
    a.labelText = `${badge}${arrow}<b>${A.escape(p.name)}</b><span>${p.total}${gain ? ` <em>+${gain}</em>` : ''}</span>`;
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
      // Everyone else stands beside the podium, alternating left and right
      const k = i - 3, side = k % 2 ? 1 : -1, step = Math.floor(k / 2);
      a.x = side * (5.6 + step * 1.3); a.z = 0.8 + step * 0.4; a.y = 0; a.scale = 0.7;
    }
    a.rank = i;
    a.mood = i === 0 ? 'cheer' : (sorted.length >= 3 && i === sorted.length - 1) ? 'slump' : null;
    a.labelText = `<b>${A.escape(p.name)}</b><span>${p.total}</span>`;
    a.placed = true;
    groups.final.add(a.blob);
  });
}

function sync(state, prev) {
  const phase = state ? state.phase : null;
  const next = state && state.solo && (phase === 'final' || phase === 'lobby') ? null // daily solo: no lobby, no podium
    : phase === 'playing' && state.round && state.round.mode === 'spell' ? 'bee'
    : ({ lobby: 'lobby', intro: 'intro', standings: 'standings', final: 'final' })[phase] || null;
  const changed = next !== mode;
  mode = next;
  document.body.classList.toggle('has3d-scene', !!mode);
  canvas.style.display = mode ? 'block' : 'none';
  labelsEl.style.display = mode ? 'block' : 'none';
  Object.entries(groups).forEach(([k, g]) => { g.visible = k === mode || (k === 'lobby' && (mode === 'bee' || mode === 'final')); }); // the bee and the finale use the lobby's theater // the bee uses the lobby's theater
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
    // Lean the camera a little toward your own blob, and mark it with a ring on the stage.
    const mine = actors.get(A.myId());
    const mx = mine ? mine.x : 0;
        setCamera((mx - lobbyCenter) * 0.06, 2.6, 15.5, (mx - lobbyCenter) * 0.08, 1.25, 0, changed);
    if (mine) {
      youRing.visible = true;
      youRing.userData.actor = mine;
      groups.lobby.add(youRing);
    }
  } else if (mode === 'bee') {
    youRing.visible = false;
    placeBee(state);
    // High and looking down a little, so the stage sits in the top half above the word panel
    setCamera(0, 5.4, 21.5, 0, -0.9, -0.4, changed); // further back: the whole line-up and the mic in view
  } else if (mode === 'intro') {
    Object.entries(props).forEach(([k, p]) => { p.visible = false; }); // (the intro shows the game's cover picture now)
    setCamera(0, 1.4, 12.5, 0, 0.75, 0, changed);
  } else if (mode === 'standings') {
    placeStandings(players, Math.max(1, ...players.map(p => p.total)));
    setCamera(0, 4.6, 23.5, 0, 4.5, 0, changed); // aimed a little high, so the tallest column's name stays clear of the title
  } else if (mode === 'final') {
    placeFinal(players);
    finaleSet.set(players);
    setCamera(0, 3.4, 19.5, 0, 3.0, 0, changed);
    if (changed) confetti.reset(players.map(p => p.color).concat(['#ffd23f', '#ff5d8f']));
  }
  tidy();
  // (only when the text changes: re-setting it would replay the standings' rank flip)
  for (const a of actors.values()) if (a.labelText && a.label.dataset.t !== a.labelText) { a.label.innerHTML = a.labelText; a.label.dataset.t = a.labelText; a.label.style.setProperty('--c', a.color); }
  if (changed) for (const a of actors.values()) a.blob.userData.hopAt = performance.now() / 1000 + Math.random() * 0.6;
}

// ---------- walking around (lobby, podium) ----------
// Walk an actor toward a spot at an easy pace; the stride is timed to the distance covered.
// Returns the direction they're facing while walking, or null when they've arrived.
function stepToward(a, b, tx, tz, dt, speed = 1.9) {
  if (a.wx == null) { a.wx = tx; a.wz = tz; }
  let dx = tx - a.wx, dz = tz - a.wz;
  const d = Math.hypot(dx, dz);
  let moved = 0;
  if (d > 0.03) {
    const k = Math.min(1, (speed * Math.min(1, 0.35 + d) * dt) / d);
    let mx = dx * k, mz = dz * k;
    // Step around other people on the same stage, but not on the last stretch to your own spot
    // (otherwise "walk there" and "make room" can cancel out and leave you walking in place)
    const room_ = Math.min(1, Math.max(0, (d - 0.4) / 0.8));
    if (room_ > 0) for (const o of actors.values()) {
      if (o === a || o.wx == null || o.blob.parent !== b.parent) continue;
      const ox = a.wx - o.wx, oz = a.wz - o.wz, dd = Math.hypot(ox, oz), room = 0.55 * (a.scale + o.scale);
      if (dd < room && dd > 1e-4) { const push = (room - dd) / room * 3 * dt * room_; mx += (ox / dd) * push; mz += (oz / dd) * push; }
    }
    a.wx += mx; a.wz += mz;
    moved = Math.hypot(mx, mz);
    b.userData.stride = (b.userData.stride || 0) + moved / Math.max(0.2, 0.42 * a.scale) * Math.PI * 0.5;
    // Stuck (pushed back as hard as you walk)? After a moment, just arrive.
    if (moved < 0.15 * dt) { a.stuck = (a.stuck || 0) + dt; if (a.stuck > 0.6) { a.wx = tx; a.wz = tz; a.stuck = 0; moved = 0; } }
    else a.stuck = 0;
  }
  // The walk animation follows how fast you're really moving, so nobody marches in place
  const walking = moved > 0.25 * dt;
  b.userData.walk = (b.userData.walk || 0) + ((walking ? 1 : 0) - (b.userData.walk || 0)) * Math.min(1, dt * 8);
  return walking ? Math.atan2(dx, dz) : null;
}

// Lobby: now and then someone wanders off to chat, then strolls back to their spot
function lobbyStep(a, b, t, dt) {
  if (!a.wander || a.wander.key !== startedAt) a.wander = { key: startedAt, next: t + 4 + Math.random() * 14, tx: null, tz: null, back: 0 };
  const w = a.wander;
  if (w.tx == null && t > w.next) {
    // Pick a short trip (mostly a step or two toward the audience) to a spot nobody is standing in
    const clear = (x, z) => [...actors.values()].every(o => o === a || o.blob.parent !== a.blob.parent ||
      (Math.hypot((o.wx ?? o.x) - x, (o.wz ?? o.z) - z) > 1.25 * (a.scale + o.scale) / 1.6 && Math.hypot(o.x - x, o.z - z) > 0.9 * (a.scale + o.scale) / 1.6 &&
       !(o.wander && o.wander.tx != null && Math.hypot(o.wander.tx - x, o.wander.tz - z) < 1.2)));
    for (let tries = 0; tries < 8; tries++) {
      const x = Math.max(-5.2, Math.min(5.2, a.x + (Math.random() - 0.5) * 1.2)), z = Math.max(-2.6, Math.min(2.0, a.z + 0.6 + Math.random() * 0.8));
      if (clear(x, z)) { w.tx = x; w.tz = z; w.back = t + 3.5 + Math.random() * 3; break; }
    }
    if (w.tx == null) w.next = t + 4 + Math.random() * 6;
  }
  if (w.tx != null && t > w.back) { w.tx = null; w.next = t + 10 + Math.random() * 14; }
  return stepToward(a, b, w.tx != null ? w.tx : a.x, w.tx != null ? w.tz : a.z, dt, 1.4);
}

// Podium: walk on from the wings in order (third, second, then the winner), then hop up onto the
// pedestal and turn to the crowd. Everyone else walks in to stand beside it.
function finalStep(a, b, t, dt) {
  if (!a.fin || a.fin.key !== startedAt) {
    const delay = a.rank === 2 ? 0 : a.rank === 1 ? 0.6 : a.rank === 0 ? 1.0 : 0.15 + (a.rank - 3) * 0.25;
    const side = a.x < 0 || (a.x === 0 && a.rank % 2) ? -1 : 1;
    a.fin = { key: startedAt, at: t + delay, state: 'wait', jumpAt: 0 };
    a.wx = side * 9.5; a.wz = 2.4; // just off the edge of the screen
  }
  const f = a.fin, onPodium = a.rank < 3;
  if (f.state === 'wait') { if (t > f.at) f.state = 'walk'; b.userData.walk = 0; return { x: a.wx, z: a.wz, y: 0, face: null, hidden: true }; }
  if (f.state === 'walk') {
    const face = stepToward(a, b, a.x, onPodium ? 2.1 : a.z, dt, a.rank === 0 ? 4.8 : 3.6); // the winner jogs in
    if (face == null) { if (onPodium) { f.state = 'jump'; f.jumpAt = t; } else f.state = 'stand'; }
    return { x: a.wx, z: a.wz, y: 0, face };
  }
  if (f.state === 'jump') {
    // Crouch, spring up in an arc onto the top of the pedestal, then land
    const k = Math.min(1, (t - f.jumpAt) / 0.7);
    if (k === 1) f.state = 'stand';
    b.userData.walk = 0;
    const z = 2.1 + (0 - 2.1) * k, y = a.y * k + Math.sin(k * Math.PI) * 1.3;
    return { x: a.x, z, y, face: k < 0.5 ? Math.PI : 0 };
  }
  b.userData.walk = 0;
  return { x: a.x, z: onPodium ? 0 : a.z, y: a.y, face: null };
}

// ---------- loop ----------
let last = performance.now() / 1000;
const v = new THREE.Vector3();
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = 32;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', () => { resize(); if (mode === 'lobby' && A.state) A.render(); });

function loop() {
  requestAnimationFrame(loop);
  if (!mode) { flashes.tick(0, false); return; }
  const t = performance.now() / 1000, dt = Math.min(0.05, t - last);
  last = t;
  const since = t - startedAt;

  cam.pos.lerp(camTarget.pos, 0.06);
  cam.look.lerp(camTarget.look, 0.06);
  camera.position.copy(cam.pos);
  camera.position.x += pointer.x * 0.25;
  camera.position.y += pointer.y * 0.3;
  camera.lookAt(cam.look);

  floaters.children.forEach((f, i) => {
    f.rotation.x += f.userData.spin * dt;
    f.rotation.y += f.userData.spin * 0.7 * dt;
    f.position.y = f.userData.y0 + Math.sin(t + i) * 0.3;
  });

  if (mode === 'lobby' && youRing.userData.actor) {
    const a = youRing.userData.actor;
    youRing.position.set(a.x, 0.02, a.z);
    youRing.scale.setScalar(a.scale * (1 + Math.sin(t * 3) * 0.05));
  }
  if (mode === 'lobby') {
    groups.lobby.children.forEach(c => { if (c.userData.bulb != null) c.material.color.setHex(Math.floor(t * 4 + c.userData.bulb) % 3 ? 0xfff3c4 : 0xf2c14e); });
    theater.tick(t);
  }
  if (mode === 'bee' || mode === 'final') theater.tick(t);
  if (mode === 'final') {
    podiumBlocks.forEach((b, i) => { b.userData.beam.material.opacity = (i === 0 ? 0.16 : 0.1) * (0.85 + 0.15 * Math.sin(t * 2 + i)); });
    finaleSet.tick(dt, t);
  }
  flashes.tick(t, mode === 'lobby' || mode === 'final');
  if (mode === 'intro') {
    Object.values(props).forEach(p => { if (p.visible) { p.userData.tick(t); const k = p.userData.fit * ease(since / 0.6); p.scale.setScalar(k); p.position.y = 0.5 - p.userData.cy * k; } });
  }

  const tags = [];
  for (const a of actors.values()) {
    const b = a.blob;
    if (!b.parent) continue;
    // Drop in when first shown
    const drop = Math.max(0, 1 - (t - a.enteredAt) / 0.7);
    let y = a.y || 0;
    if (mode === 'standings') {
      const k = ease((since - 0.3) / 1.4);
      const h = a.fromH + (a.toH - a.fromH) * k;
      // Swap places: slide along the row, climbers arcing in front of the others and fallers behind
      const ks = ease((since - SWAP.at) / SWAP.dur), fromX = a.fromX == null ? a.x : a.fromX;
      a.sx = fromX + (a.x - fromX) * ks;
      a.sz = a.z + Math.sin(Math.PI * ks) * (a.moved > 0 ? 1.5 : a.moved < 0 ? -1.5 : 0);
      a.swapping = a.moved && ks > 0 && ks < 1;
      if (a.moved && since >= SWAP.at && a.hopKey !== startedAt) { a.hopKey = startedAt; b.userData.hopAt = t; }
      a.column.scale.y = h;
      a.column.position.set(a.sx, h / 2, a.sz);
      y = h;
    }
    if (mode === 'bee') {
      // Walk (not teleport) to the spot: a gentle stroll with a little bounce, facing where you're going
      if (a.px == null || a.beeKey !== startedAt) { a.px = a.x; a.pz = a.z; a.beeKey = startedAt; }
      const dtw = Math.min(0.1, t - (a.walkT || t)); a.walkT = t; // by the clock, not by frames
      let dx = a.x - a.px, dz = a.z - a.pz;
      const dist = Math.hypot(dx, dz);
      const walking = dist > 0.03;
      if (walking) {
        // Walk toward the spot at an easy pace, slowing for the last step
        const speed = 1.9 * Math.min(1, 0.35 + dist), k = Math.min(1, (speed * dtw) / dist);
        let mx = dx * k, mz = dz * k;
        // Step around anyone in the way instead of walking through them
        for (const o of actors.values()) {
          if (o === a || o.px == null || !o.blob.parent || o.beeGone) continue;
          const ox = a.px - o.px, oz = a.pz - o.pz, d = Math.hypot(ox, oz), room = 0.55 * (a.scale + o.scale);
          if (d < room && d > 1e-4) { const push = (room - d) / room * 3.2 * dtw; mx += (ox / d) * push; mz += (oz / d) * push; }
        }
        // Walking along the row? Take a slight curve forward so you pass in front, not through
        if (Math.abs(dz) < 0.6 && Math.abs(dx) > 1) mz += 0.9 * dtw * Math.sign(1.5 - a.pz) * Math.min(1, Math.abs(dx) / 3);
        a.px += mx; a.pz += mz;
        const moved = Math.hypot(mx, mz);
        b.userData.stride = (b.userData.stride || 0) + moved / Math.max(0.2, 0.42 * (a.ps || a.scale)) * Math.PI * 0.5;
      }
      else if (a.walkOff) { a.beeGone = true; b.parent && b.parent.remove(b); a.label.style.display = 'none'; continue; }
      b.userData.walk = (b.userData.walk || 0) + ((walking ? 1 : 0) - (b.userData.walk || 0)) * Math.min(1, dtw * 8);
      a.ps = (a.ps == null ? a.scale : a.ps) + (a.scale - (a.ps == null ? a.scale : a.ps)) * 0.06;
      b.position.set(a.px, 0, a.pz);
      b.scale.setScalar(a.ps);
      // Face where you're walking; standing still, the back row turns a little toward the speller
      const sp = [...actors.values()].find(o => o.scale > 0.8 && o.blob.parent);
      const want = walking ? Math.atan2(dx, dz) : sp && sp !== a ? Math.atan2((sp.px || 0) - a.px, (sp.pz || 0) - a.pz) * 0.35 : 0;
      let diff = want - b.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      b.rotation.y += diff * 0.12;
      a.labelX = a.px; a.labelZ = a.pz;
    } else {
      let px = a.x, pz = a.z, face = null, dropY = drop * drop * 8;
      if (mode === 'final') { const r = finalStep(a, b, t, dt); px = r.x; pz = r.z; y = r.y; face = r.face; dropY = 0; }
      else if (mode === 'lobby') { face = lobbyStep(a, b, t, dt); px = a.wx; pz = a.wz; }
      else if (mode === 'standings') { px = a.sx; pz = a.sz; face = a.swapping ? (a.x > a.fromX ? Math.PI / 2 : -Math.PI / 2) : null; b.userData.walk = 0; a.wx = px; a.wz = pz; }
      else { b.userData.walk = 0; a.wx = a.x; a.wz = a.z; }
      b.position.set(px, y + dropY, pz);
      b.scale.setScalar(a.scale);
      // Face where you're walking; otherwise look toward the mouse (the winner faces the crowd)
      const want = face != null ? face : pointer.x * 0.7 - px * 0.04;
      let diff = want - b.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      b.rotation.y += diff * (face != null ? 0.15 : 0.08);
      a.labelX = px; a.labelZ = pz; a.labelY = y; a.px = null;
    }
    b.userData.mood = mode === 'standings' ? (since > SWAP.at + SWAP.dur ? a.mood : null) : mode === 'final' ? a.mood : null; // standings: cheer or slump once they've moved
    if (mode === 'final' && a.fin && a.fin.state !== 'stand') b.userData.mood = null;
    // Emotes (jump, spin, dance), sent by the player and seen by everyone
    if (a.emote && a.emote.at !== a.emoteSeen) {
      const fresh = a.emoteSeen !== undefined || Date.now() - a.emote.at < 3000;
      a.emoteSeen = a.emote.at;
      if (fresh) { const k = a.emote.kind; if (k === 'jump') b.userData.hopAt = t; else if (k === 'spin') b.userData.spinAt = t; else if (k === 'dance') { a.danceUntil = t + 3.2; a.danceN = 0; } }
    }
    if (a.danceUntil > t) {
      b.userData.mood = 'cheer'; // arms up
      if (t - (b.userData.hopAt || 0) > 0.42) { b.userData.hopAt = t; a.danceN = (a.danceN || 0) + 1; if (a.danceN % 3 === 0) b.userData.spinAt = t + 0.12; }
    }
    (b.userData.kind === 'noodle' ? animateNoodle : animateBlob)(b, t);

    if (a.labelText) {
      v.set(a.labelX, y + (mode === 'standings' || mode === 'final' ? -0.15 : -0.2), a.labelZ + (mode === 'bee' ? 0.7 : 1.1)).project(camera);
      if (mode === 'standings' || mode === 'final') v.set(a.labelX, (mode === 'final' ? a.labelY : y) + (b.userData.height || 2.75) * a.scale + 0.15, a.labelZ).project(camera);
      if (mode === 'bee') v.set(a.labelX, (b.userData.height || 2.75) * a.ps + 0.2, a.labelZ).project(camera);
      const x = (v.x + 1) / 2 * window.innerWidth, yy = (1 - v.y) / 2 * window.innerHeight;
      a.label.style.display = mode === 'final' && a.rank === 0 ? 'none' : 'block'; // the champion's name is on the marquee
      tags.push({ el: a.label, x, y: yy, below: mode === 'lobby' });
    } else a.label.style.display = 'none';

  }
  A.placeTags(tags); // names that would overlap stack up instead, so everyone stays readable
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
  const rl = new THREE.DirectionalLight(0xbcd4ff, 1.1); rl.position.set(-5, 4, -6); s2.add(rl);
  const c2 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  c2.position.set(0.35, 1.55, 6.6);
  c2.lookAt(0, 1.4, 0);
  // A close-up of the face, for picking eyes, mouths and teeth
  const c3 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  c3.position.set(0, 1.25, 4.3);
  c3.lookAt(0, 1.1, 0);
  const c4 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const c5 = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const cache = new Map();
  return (id, color, look, framing) => {
    const key = id + color + JSON.stringify(look || {}) + (framing || '');
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 400) cache.clear();
    const b = makeNoodle(color, look || id);
    // Face close-ups aim at this character's head (taller builds have higher heads)
    c3.position.set(0, b.userData.headY + 0.1, 2.75);
    c3.lookAt(0, b.userData.headY - 0.02, 0);
    // Head-and-shoulders, for the small avatars in the tray and on cards
    c4.position.set(0.4, b.userData.headY + 0.05, 4.2);
    c4.lookAt(0, b.userData.headY - 0.35, 0);
    b.rotation.y = -0.15;
    s2.add(b);
    // The hat: the head and whatever's on it, filling the picture
    c5.position.set(0.25, b.userData.headY + 0.55, 3.9);
    c5.lookAt(0, b.userData.headY + 0.3, 0);
    r2.render(s2, framing === 'face' ? c3 : framing === 'bust' ? c4 : framing === 'hat' ? c5 : c2);
    const url = r2.domElement.toDataURL('image/png');
    s2.remove(b);
    cache.set(key, url);
    return url;
  };
})();

A.stage3d = { sync, makeNoodle, animateNoodle, makeBlob, animateBlob, glove, props, THREE, toon, outlined, inked, gradient, INK, NOODLE_SCALE }; // (the cartoon look, for scenes of their own: who3d)

// Pictures of each game's intro prop, for the Daily Games cards
A.propShot = (() => {
  let r3;
  try { r3 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return null; }
  r3.setSize(400, 260); r3.setPixelRatio(1);
  const s3 = new THREE.Scene();
  s3.add(new THREE.HemisphereLight(0xffffff, 0xffe2c0, 1.7));
  const l = new THREE.DirectionalLight(0xffffff, 2.3); l.position.set(4, 9, 7); s3.add(l);
  const cam = new THREE.PerspectiveCamera(32, 400 / 260, 0.1, 100);
  cam.position.set(0, 1.4, 12.5); cam.lookAt(0, 0.75, 0);
  const cache = new Map();
  return mode => {
    if (cache.has(mode)) return cache.get(mode);
    const p = props[mode];
    if (!p) return null;
    const parent = p.parent, vis = p.visible, pos = p.position.clone(), sc = p.scale.clone(), rot = p.rotation.clone();
    s3.add(p); p.visible = true;
    p.userData.tick(1.3);
    const k = p.userData.fit * 1.5; p.scale.setScalar(k); p.position.set(0, 0.75 - p.userData.cy * k, 0);
    p.rotation.y += 0.35;
    r3.render(s3, cam);
    const url = r3.domElement.toDataURL('image/png');
    s3.remove(p); if (parent) parent.add(p);
    p.visible = vis; p.position.copy(pos); p.scale.copy(sc); p.rotation.copy(rot);
    cache.set(mode, url);
    return url;
  };
})();
// other 3D scenes (Niche) reuse the characters
A.avatarURL = p => (shot ? shot(p.id, p.color, p.look, 'bust') : null);
// Pictures of a look for the customise panel's option buttons.
A.lookURL = (color, look, framing) => (shot ? shot('opt', color, look, framing) : null);
document.body.classList.add('has3d');
if (A.state) A.render();
if (A.onStage3d) A.onStage3d(); // tell the menus the 3D pictures are ready
