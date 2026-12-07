// Surface textures made in the browser: a colour map, a bump (normal) map and a roughness map
// for each material, from tiling noise. Nothing is downloaded.
import * as THREE from 'three';

let s = 1234567;
const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const LAT = new Float32Array(512 * 512);
for (let i = 0; i < LAT.length; i++) LAT[i] = rand();

// value noise that repeats every `p` lattice cells, so textures tile seamlessly
function noise(x, y, p) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p;
  const x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = LAT[y0 * 512 + x0], b = LAT[y0 * 512 + x1], c = LAT[y1 * 512 + x0], d = LAT[y1 * 512 + x1];
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
// fractal noise over u,v in [0,1): `f` cells across at the first octave
function fbm(u, v, f, oct = 4, fy = f) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    const k = 1 << i;
    sum += noise(u * f * k, v * fy * k, Math.min(f * k, 512)) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

function tex(data, size, srgb, repeat) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

// fn(u, v, out) fills out = [r, g, b, height, roughness] (colour 0-255, others 0-1)
function surface(size, fn, bump = 2, repeat) {
  const n = size * size;
  const col = new Uint8Array(n * 4), rough = new Uint8Array(n * 4), nor = new Uint8Array(n * 4);
  const h = new Float32Array(n);
  const o = [0, 0, 0, 0, 1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      fn(x / size, y / size, o);
      const i = y * size + x;
      col[i * 4] = o[0]; col[i * 4 + 1] = o[1]; col[i * 4 + 2] = o[2]; col[i * 4 + 3] = 255;
      const r = Math.max(0, Math.min(255, o[4] * 255));
      rough[i * 4] = r; rough[i * 4 + 1] = r; rough[i * 4 + 2] = r; rough[i * 4 + 3] = 255;
      h[i] = o[3];
    }
  }
  const k = bump * size / 256;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const d = h[((y - 1 + size) % size) * size + x], u = h[((y + 1) % size) * size + x];
      let nx = (l - r) * k, ny = (d - u) * k, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      nor[i] = (nx / len * 0.5 + 0.5) * 255;
      nor[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      nor[i + 2] = (nz / len * 0.5 + 0.5) * 255;
      nor[i + 3] = 255;
    }
  }
  return { map: tex(col, size, true, repeat), normalMap: tex(nor, size, false, repeat), roughnessMap: tex(rough, size, false, repeat) };
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function makeSurfaces(small) {
  const S = small ? 256 : 512;
  const out = {};

  // office carpet tiles: two-by-two tiles, ribs turned 90 degrees on alternate tiles
  out.carpet = surface(S, (u, v, o) => {
    const tx = Math.floor(u * 2), ty = Math.floor(v * 2);
    const dir = (tx + ty) % 2;
    const rib = Math.sin((dir ? u : v) * Math.PI * 2 * 70) * 0.5 + 0.5;
    const pile = fbm(u, v, 128, 2);
    const blot = fbm(u, v, 6, 3);
    const lu = (u * 2) % 1, lv = (v * 2) % 1;
    const edge = Math.min(lu, 1 - lu, lv, 1 - lv);
    const seam = edge < 0.005 ? 0.84 : 1;
    const tint = 0.94 + ((tx * 7 + ty * 13) % 5) * 0.015;
    const shade = (0.78 + pile * 0.32 + rib * 0.1 + (blot - 0.5) * 0.12) * seam * tint;
    o[0] = 68 * shade; o[1] = 98 * shade; o[2] = 70 * shade;
    o[3] = rib * 0.35 + pile * 0.65 - (seam < 1 ? 0.25 : 0);
    o[4] = 1;
  }, 3.2);

  // painted plaster walls
  out.plaster = surface(S, (u, v, o) => {
    const n = fbm(u, v, 24, 4), m = fbm(u, v, 3, 3);
    const c = 0.97 + n * 0.02 + (m - 0.5) * 0.02;
    o[0] = 243 * c; o[1] = 241 * c; o[2] = 234 * c;
    o[3] = n;
    o[4] = 0.82 + n * 0.12;
  }, 1.1);

  // acoustic ceiling: two-by-two 60 cm tiles with pinholes and fissures, in a white T-bar grid
  out.ceiling = surface(S, (u, v, o) => {
    const lu = (u * 2) % 1, lv = (v * 2) % 1;
    const edge = Math.min(lu, 1 - lu, lv, 1 - lv);
    if (edge < 0.012) {
      o[0] = 230; o[1] = 230; o[2] = 226; o[3] = 1; o[4] = 0.45;
      return;
    }
    const bevel = edge < 0.022 ? (edge - 0.012) / 0.01 : 1;
    const pit = noise(u * 180, v * 180, 180) < 0.13 ? 0.6 : 1;
    const fis = Math.abs(fbm(u, v, 40, 3) - 0.5) < 0.018 ? 0.75 : 1;
    const n = fbm(u, v, 90, 2);
    const c = (0.93 + n * 0.06) * Math.min(pit, fis);
    o[0] = 244 * c; o[1] = 243 * c; o[2] = 238 * c;
    o[3] = 0.6 * bevel + n * 0.2 - (pit < 1 ? 0.35 : 0) - (fis < 1 ? 0.25 : 0);
    o[4] = 0.95;
  }, 2.2);

  // desk laminate: warm white with fine speckle and a few smudges
  out.laminate = surface(S, (u, v, o) => {
    const sp = noise(u * 300, v * 300, 300);
    const speck = sp > 0.93 ? 0.88 : sp < 0.05 ? 1.03 : 1;
    const streak = fbm(u, v, 2, 3, 40);
    const smudge = fbm(u, v, 5, 4);
    const c = (0.96 + (streak - 0.5) * 0.04) * speck;
    o[0] = 232 * c; o[1] = 227 * c; o[2] = 214 * c;
    o[3] = sp * 0.15;
    o[4] = 0.42 + smudge * 0.3;
  }, 0.6);

  // cubicle fabric: a tight basket weave
  out.fabric = surface(S / 2, (u, v, o) => {
    const k = 64;
    const cu = Math.floor(u * k), cv = Math.floor(v * k);
    const fu = (u * k) % 1, fv = (v * k) % 1;
    const over = (cu + cv) % 2;
    const w = over ? Math.sin(fu * Math.PI) : Math.sin(fv * Math.PI);
    const fiber = noise(u * 256, v * 256, 256);
    const mott = fbm(u, v, 8, 3);
    const c = 0.8 + w * 0.15 + fiber * 0.08 + (mott - 0.5) * 0.1;
    o[0] = 92 * c; o[1] = 114 * c; o[2] = 100 * c;
    o[3] = w * 0.7 + fiber * 0.3;
    o[4] = 1;
  }, 2.6);

  // old beige computer plastic: fine stipple, slightly yellowed in patches
  out.plastic = surface(S / 2, (u, v, o) => {
    const st = noise(u * 220, v * 220, 220);
    const yel = fbm(u, v, 4, 3);
    o[0] = mix(222, 214, yel) * (0.97 + st * 0.04);
    o[1] = mix(216, 203, yel) * (0.97 + st * 0.04);
    o[2] = mix(199, 172, yel) * (0.97 + st * 0.04);
    o[3] = st;
    o[4] = 0.55 + st * 0.15;
  }, 0.9);

  // brushed stainless steel: long horizontal streaks
  out.brushed = surface(S, (u, v, o) => {
    const st = fbm(u, v, 2, 3, 256);
    const fine = noise(u * 4, v * 512, 512);
    const c = 0.92 + st * 0.05 + fine * 0.03;
    o[0] = 214 * c; o[1] = 218 * c; o[2] = 222 * c;
    o[3] = st * 0.5 + fine * 0.5;
    o[4] = 0.24 + st * 0.08 + fine * 0.05;
  }, 0.25);

  // elevator floor: dark rubber with raised coins
  out.rubber = surface(S / 2, (u, v, o) => {
    const k = 12;
    const fu = (u * k) % 1 - 0.5, fv = (v * k) % 1 - 0.5;
    const d = Math.hypot(fu, fv);
    const coin = d < 0.28 ? 1 : d < 0.32 ? (0.32 - d) / 0.04 : 0;
    const n = noise(u * 200, v * 200, 200);
    const c = 0.85 + n * 0.15 + coin * 0.05;
    o[0] = 38 * c; o[1] = 39 * c; o[2] = 41 * c;
    o[3] = coin * 0.8 + n * 0.2;
    o[4] = 0.7 - coin * 0.15;
  }, 2.4);

  // lobby floor: black marble, 60 cm tiles, polished
  out.marble = surface(S, (u, v, o) => {
    const lu = (u * 2) % 1, lv = (v * 2) % 1;
    const edge = Math.min(lu, 1 - lu, lv, 1 - lv);
    const warp = fbm(u, v, 4, 5);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 2 + v * 1.3 + warp * 2.4) * Math.PI * 2)), 18);
    const cloud = fbm(u, v, 8, 4);
    const g = edge < 0.004 ? 0.4 : 1;
    const c = (0.5 + cloud * 0.6) * g;
    o[0] = (18 + vein * 95) * c; o[1] = (18 + vein * 92) * c; o[2] = (20 + vein * 88) * c;
    o[3] = edge < 0.004 ? 0 : 1;
    o[4] = edge < 0.004 ? 0.9 : 0.08 + cloud * 0.1;
  }, 1.4);

  // lobby walnut panels
  out.wood = surface(S, (u, v, o) => {
    const plank = Math.floor(u * 6);
    const pu = (u * 6) % 1;
    const warp = fbm(u + plank * 0.37, v, 3, 4, 2);
    const ring = Math.sin((pu * 9 + warp * 7 + plank * 1.7) * Math.PI * 2) * 0.5 + 0.5;
    const fine = noise(u * 400, v * 12, 400);
    const gap = pu < 0.012 || pu > 0.988 ? 0.35 : 1;
    const c = (0.6 + ring * 0.25 + fine * 0.15) * gap;
    o[0] = 92 * c; o[1] = 58 * c; o[2] = 36 * c;
    o[3] = (ring * 0.5 + fine * 0.5) * gap;
    o[4] = 0.45 + fine * 0.2 + (gap < 1 ? 0.4 : 0);
  }, 1.2);

  // shirt and trouser cloth: fine twill, white so the material colour tints it
  out.cloth = surface(S / 4, (u, v, o) => {
    const t = Math.sin((u + v) * Math.PI * 2 * 48) * 0.5 + 0.5;
    const n = noise(u * 128, v * 128, 128);
    const c = 0.9 + t * 0.07 + n * 0.05;
    o[0] = 255 * c; o[1] = 255 * c; o[2] = 255 * c;
    o[3] = t * 0.7 + n * 0.3;
    o[4] = 0.9;
  }, 1.6);

  // hair: strands running one way
  out.hair = surface(S / 4, (u, v, o) => {
    const st = fbm(u, v, 48, 3, 2);
    const c = 0.8 + st * 0.3;
    o[0] = 255 * c; o[1] = 255 * c; o[2] = 255 * c;
    o[3] = st;
    o[4] = 0.6 + st * 0.2;
  }, 1.2);

  return out;
}

// keyboard top: rows of keycaps with letters
export function keyboardTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 176;
  const g = c.getContext('2d');
  g.fillStyle = '#bdb6a1'; g.fillRect(0, 0, 512, 176);
  const rows = ['1234567890-=', 'QWERTYUIOP[]', 'ASDFGHJKL;\'', 'ZXCVBNM,./'];
  const kw = 34, kh = 34;
  rows.forEach((r, ri) => {
    const x0 = 14 + ri * 10;
    [...r].forEach((ch, ci) => {
      const x = x0 + ci * (kw + 4), y = 8 + ri * (kh + 4);
      g.fillStyle = '#8f8875'; g.fillRect(x, y + 2, kw, kh);
      g.fillStyle = ri === 0 ? '#ddd6c2' : '#e9e3d0'; g.fillRect(x, y, kw, kh - 3);
      g.fillStyle = '#4d4a42'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ch, x + kw / 2, y + kh / 2 - 1);
    });
  });
  g.fillStyle = '#8f8875'; g.fillRect(118, 162, 230, 12);
  g.fillStyle = '#e9e3d0'; g.fillRect(118, 160, 230, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// the back of a CRT: a moulded case with rows of vent slots
export function ventTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d7d0b9'; g.fillRect(0, 0, 256, 256);
  for (let y = 40; y < 140; y += 12) {
    for (let x = 30; x < 226; x += 22) {
      g.fillStyle = '#5b574b'; g.fillRect(x, y, 16, 5);
    }
  }
  g.fillStyle = '#b9b29c'; g.font = 'bold 13px sans-serif'; g.fillText('DEX-80  MONITOR', 70, 190);
  g.fillText('CAUTION: HIGH VOLTAGE', 52, 210);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
