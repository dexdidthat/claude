// Builds assets/body.bin: one smooth, continuous human figure in a T-pose with
// every muscle sculpted into the surface. Each vertex is tagged with the
// muscle it belongs to (plus how strongly, and whether it sits in the groove
// between two muscles) so the browser can light muscles up individually.
//
// The figure is a signed distance field (blended capsules and ellipsoids),
// meshed with naive surface nets. Run: node tools/build-body.mjs

import { writeFileSync, mkdirSync } from 'node:fs';

// Order matters: index + 1 is the id stored per vertex (0 = no muscle).
export const MUSCLE_IDS = [
  'chest', 'frontDelts', 'sideDelts', 'rearDelts', 'triceps', 'biceps', 'forearms',
  'traps', 'upperBack', 'lats', 'lowerBack', 'abs', 'obliques',
  'glutes', 'quads', 'hamstrings', 'adductors', 'calves',
];

/* ---------- vector + SDF helpers ---------- */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const norm = (a) => mul(a, 1 / len(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// iq's round cone: a capsule whose radius goes from r1 at a to r2 at b.
function roundCone(a, b, r1, r2) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba);
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const bound = Math.sqrt(l2) / 2 + Math.max(r1, r2);
  const c = mul(add(a, b), 0.5);
  return {
    c, bound,
    d(p) {
      const pa = sub(p, a);
      const y = dot(pa, ba);
      const z = y - l2;
      const q = sub(mul(pa, l2), mul(ba, y));
      const x2 = dot(q, q);
      const y2 = y * y * l2;
      const z2 = z * z * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
    },
  };
}

// Basis from Euler angles (x, then y, then z).
function basis([rx, ry, rz] = [0, 0, 0]) {
  const rot = (v) => {
    let [x, y, z] = v;
    [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
    [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
    [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
    return [x, y, z];
  };
  return [rot([1, 0, 0]), rot([0, 1, 0]), rot([0, 0, 1])];
}

// Ellipsoid (iq's bound-preserving approximation) in an arbitrary frame.
function ellipsoid(c, r, frame = basis()) {
  const [u, v, w] = frame;
  const local = (p) => { const q = sub(p, c); return [dot(q, u), dot(q, v), dot(q, w)]; };
  return {
    c, r, local, bound: Math.max(...r),
    d(p) {
      const l = local(p);
      const k0 = Math.hypot(l[0] / r[0], l[1] / r[1], l[2] / r[2]);
      const k1 = Math.hypot(l[0] / (r[0] * r[0]), l[1] / (r[1] * r[1]), l[2] / (r[2] * r[2]));
      return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    },
    // 1 on the ellipsoid's surface, < 1 inside
    e(p) { const l = local(p); return Math.hypot(l[0] / r[0], l[1] / r[1], l[2] / r[2]); },
  };
}

function field(parts) {
  // parts: [{ prim, k }]; blended in order with smooth-min
  return (p) => {
    let d = 1e9;
    for (const { prim, k } of parts) {
      if (len(sub(p, prim.c)) - prim.bound > d + k) continue; // can't affect the blend
      d = d === 1e9 ? prim.d(p) : smin(d, prim.d(p), k);
    }
    return d;
  };
}

/* ---------- skeleton (the base figure) ---------- */

const base = [];
const B = (prim, k = 0.05) => base.push({ prim, k });
const ARM_DOWN = (10 * Math.PI) / 180; // a relaxed T-pose
const limbs = {};

B(ellipsoid([0, 1.665, 0], [0.071, 0.097, 0.087]), 0.02); // cranium
B(ellipsoid([0, 1.6, 0.024], [0.056, 0.046, 0.06]), 0.04); // jaw
B(ellipsoid([0, 1.648, 0.087], [0.011, 0.02, 0.013]), 0.012); // nose
B(roundCone([0, 1.47, -0.012], [0, 1.6, -0.004], 0.058, 0.047), 0.04); // neck
B(ellipsoid([0, 1.33, -0.006], [0.145, 0.165, 0.103]), 0.06); // ribcage
B(ellipsoid([0, 1.1, 0], [0.118, 0.12, 0.083]), 0.07); // waist
B(ellipsoid([0, 0.94, -0.006], [0.148, 0.095, 0.094]), 0.06); // pelvis

for (const s of [1, -1]) {
  B(ellipsoid([s * 0.072, 1.657, -0.004], [0.012, 0.026, 0.018]), 0.01); // ear
  B(roundCone([s * 0.03, 1.435, -0.02], [s * 0.19, 1.43, -0.016], 0.058, 0.052), 0.05); // shoulder girdle

  const sh = [s * 0.205, 1.43, -0.01];
  const d = [s * Math.cos(ARM_DOWN), -Math.sin(ARM_DOWN), 0];
  const n = [s * Math.sin(ARM_DOWN), Math.cos(ARM_DOWN), 0]; // "up" side of the arm
  const w = [0, 0, 1];
  const elbow = add(sh, mul(d, 0.29));
  const wrist = add(elbow, mul(d, 0.255));
  const armFrame = [d, n, w];
  B(roundCone(sh, elbow, 0.049, 0.037), 0.03);
  B(roundCone(elbow, wrist, 0.04, 0.025), 0.025);
  B(ellipsoid(add(wrist, mul(d, 0.052)), [0.048, 0.016, 0.039], armFrame), 0.02); // palm
  B(ellipsoid(add(wrist, mul(d, 0.122)), [0.044, 0.011, 0.036], armFrame), 0.02); // fingers
  B(roundCone(add(add(wrist, mul(d, 0.03)), mul(w, 0.034)), add(add(wrist, mul(d, 0.075)), mul(w, 0.058)), 0.012, 0.009), 0.012); // thumb

  const hip = [s * 0.088, 0.9, 0];
  const knee = [s * 0.1, 0.49, 0.012];
  const ankle = [s * 0.105, 0.085, -0.012];
  B(roundCone(hip, knee, 0.08, 0.049), 0.05);
  B(ellipsoid(add(knee, [0, 0.005, 0.034]), [0.028, 0.034, 0.018]), 0.02); // kneecap
  B(roundCone(knee, ankle, 0.05, 0.029), 0.03);
  B(roundCone([s * 0.105, 0.04, -0.03], [s * 0.112, 0.026, 0.14], 0.037, 0.026), 0.035); // foot

  limbs[s] = { sh, d, n, w, elbow, wrist, armFrame, hip, knee, ankle };
}

const baseSdf = field(base);

/* ---------- muscles, placed on the surface ---------- */

// March outward from `origin` along `dir` until we reach the skin, then sink
// the muscle a little below it so it bulges out by roughly half its depth.
function onSurface(origin, dir, depth) {
  dir = norm(dir);
  let t = 0;
  while (baseSdf(add(origin, mul(dir, t))) < 0 && t < 0.4) t += 0.001;
  return add(origin, mul(dir, t - depth * 0.42));
}

const muscles = []; // { id, prim }
function M(id, origin, dir, r, frame) {
  muscles.push({ id, prim: ellipsoid(onSurface(origin, dir, r[2]), r, frame) });
}

// frame whose depth axis (z) points along `dir`, long axis (y) along `along`
function frameFor(dir, along) {
  const w = norm(dir);
  let v = sub(along, mul(w, dot(along, w)));
  v = norm(v);
  const u = cross(v, w);
  return [u, v, w];
}

for (const s of [1, -1]) {
  const L = limbs[s];
  const up = [0, 1, 0];

  // chest + core
  M('chest', [s * 0.074, 1.345, 0], [0, 0, 1], [0.08, 0.06, 0.04], basis([0.1, s * 0.3, s * -0.15]));
  M('chest', [s * 0.07, 1.4, 0], [0, 0.25, 1], [0.07, 0.035, 0.026], basis([0, s * 0.25, s * 0.1])); // upper (clavicular) chest
  for (const [y, h] of [[1.235, 0.029], [1.168, 0.03], [1.1, 0.03], [1.025, 0.04]]) {
    M('abs', [s * 0.031, y, 0], [0, 0, 1], [0.026, h, 0.016]);
  }
  M('obliques', [s * 0.09, 1.1, 0], [s * 0.8, 0, 0.6], [0.03, 0.08, 0.03], frameFor([s * 0.8, 0, 0.6], up));

  // back
  M('traps', [s * 0.07, 1.46, -0.02], [0, 0.6, -0.8], [0.075, 0.03, 0.04], basis([0, 0, s * -0.35]));
  M('upperBack', [s * 0.058, 1.33, 0], [0, 0, -1], [0.028, 0.055, 0.018], basis([0, 0, s * 0.35]));
  M('upperBack', [s * 0.112, 1.36, 0], [s * 0.35, 0, -0.94], [0.044, 0.044, 0.022], frameFor([s * 0.35, 0, -0.94], up));
  M('lats', [s * 0.105, 1.2, 0], [s * 0.55, 0, -0.83], [0.054, 0.13, 0.028], frameFor([s * 0.55, 0, -0.83], [s * -0.2, 1, 0]));
  M('lats', [s * 0.12, 1.26, 0], [s * 0.95, 0, -0.3], [0.03, 0.09, 0.022], frameFor([s * 0.95, 0, -0.3], up)); // outer lat sweep
  M('lowerBack', [s * 0.03, 1.065, 0], [0, 0, -1], [0.024, 0.09, 0.018]);
  M('glutes', [s * 0.074, 0.9, 0], [0, -0.1, -1], [0.076, 0.08, 0.048]);
  M('glutes', [s * 0.115, 0.97, 0], [s * 0.9, 0, -0.44], [0.034, 0.045, 0.028], frameFor([s * 0.9, 0, -0.44], up));

  // shoulders + arms (frames run along the arm)
  const along = L.d;
  const at = (p, t) => add(p, mul(L.d, t));
  M('frontDelts', at(L.sh, 0.035), [0, 0.3, 1], [0.05, 0.05, 0.034], frameFor([0, 0.3, 1], along));
  M('sideDelts', at(L.sh, 0.045), L.n, [0.052, 0.05, 0.032], frameFor(L.n, along));
  M('rearDelts', at(L.sh, 0.035), [0, 0.3, -1], [0.05, 0.05, 0.034], frameFor([0, 0.3, -1], along));
  M('biceps', at(L.sh, 0.15), [0, -0.15, 1], [0.03, 0.085, 0.028], frameFor([0, -0.15, 1], along));
  M('triceps', at(L.sh, 0.14), [0, 0.15, -1], [0.034, 0.095, 0.028], frameFor([0, 0.15, -1], along));
  M('forearms', at(L.elbow, 0.08), add(L.n, [0, 0, 0.3]), [0.03, 0.08, 0.024], frameFor(add(L.n, [0, 0, 0.3]), along));
  M('forearms', at(L.elbow, 0.08), add(mul(L.n, -1), [0, 0, 0.3]), [0.03, 0.08, 0.024], frameFor(add(mul(L.n, -1), [0, 0, 0.3]), along));

  // legs (frames run along the bone)
  const thigh = norm(sub(L.knee, L.hip));
  const shin = norm(sub(L.ankle, L.knee));
  const onThigh = (t) => add(L.hip, mul(thigh, t));
  const onShin = (t) => add(L.knee, mul(shin, t));
  M('quads', onThigh(0.2), [0, 0, 1], [0.03, 0.15, 0.028], frameFor([0, 0, 1], thigh));
  M('quads', onThigh(0.2), [s * 0.75, 0, 0.66], [0.032, 0.15, 0.028], frameFor([s * 0.75, 0, 0.66], thigh));
  M('quads', onThigh(0.33), [-s * 0.6, 0, 0.8], [0.032, 0.062, 0.026], frameFor([-s * 0.6, 0, 0.8], thigh));
  M('hamstrings', onThigh(0.21), [s * 0.4, 0, -0.92], [0.03, 0.15, 0.028], frameFor([s * 0.4, 0, -0.92], thigh));
  M('hamstrings', onThigh(0.21), [-s * 0.4, 0, -0.92], [0.03, 0.15, 0.028], frameFor([-s * 0.4, 0, -0.92], thigh));
  M('adductors', onThigh(0.12), [-s, 0, 0.15], [0.03, 0.11, 0.03], frameFor([-s, 0, 0.15], thigh));
  M('calves', onShin(0.11), [s * 0.45, 0, -0.9], [0.026, 0.08, 0.026], frameFor([s * 0.45, 0, -0.9], shin));
  M('calves', onShin(0.11), [-s * 0.45, 0, -0.9], [0.026, 0.08, 0.026], frameFor([-s * 0.45, 0, -0.9], shin));
  M('calves', onShin(0.15), [s * 0.5, 0, 0.85], [0.018, 0.1, 0.016], frameFor([s * 0.5, 0, 0.85], shin)); // tibialis (front of the lower leg)
}

M('traps', [0, 1.36, 0], [0, 0, -1], [0.048, 0.1, 0.018]); // mid-trap diamond

const sdf = field([{ prim: { c: [0, 0.9, 0], bound: 10, d: baseSdf }, k: 0 }, ...muscles.map((m) => ({ prim: m.prim, k: 0.012 }))]);

/* ---------- surface nets ---------- */

const H = Number(process.env.BODY_H) || 0.004; // grid spacing in metres: smaller is smoother up close and a bigger file
const min = [-0.98, -0.01, -0.21];
const max = [0.98, 1.79, 0.23];
const nx = Math.ceil((max[0] - min[0]) / H) + 1;
const ny = Math.ceil((max[1] - min[1]) / H) + 1;
const nz = Math.ceil((max[2] - min[2]) / H) + 1;
const idx = (i, j, k) => i + nx * (j + ny * k);
console.log(`grid ${nx}×${ny}×${nz} = ${(nx * ny * nz / 1e6).toFixed(1)}M samples`);

const vals = new Float32Array(nx * ny * nz);
const t0 = Date.now();
for (let k = 0; k < nz; k++) {
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      vals[idx(i, j, k)] = sdf([min[0] + i * H, min[1] + j * H, min[2] + k * H]);
    }
  }
}
console.log(`sampled in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
const cidx = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
const positions = [];
const CORNERS = [];
for (let c = 0; c < 8; c++) CORNERS.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);
const EDGES = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
  const da = CORNERS[a], db = CORNERS[b];
  if (Math.abs(da[0] - db[0]) + Math.abs(da[1] - db[1]) + Math.abs(da[2] - db[2]) === 1) EDGES.push([a, b]);
}

for (let k = 0; k < nz - 1; k++) {
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const v = CORNERS.map(([a, b, c]) => vals[idx(i + a, j + b, k + c)]);
      let inside = 0;
      for (const x of v) if (x < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of EDGES) {
        if ((v[a] < 0) === (v[b] < 0)) continue;
        const t = v[a] / (v[a] - v[b]);
        const ca = CORNERS[a], cb = CORNERS[b];
        sx += ca[0] + (cb[0] - ca[0]) * t;
        sy += ca[1] + (cb[1] - ca[1]) * t;
        sz += ca[2] + (cb[2] - ca[2]) * t;
        n++;
      }
      cellVert[cidx(i, j, k)] = positions.length;
      positions.push([min[0] + (i + sx / n) * H, min[1] + (j + sy / n) * H, min[2] + (k + sz / n) * H]);
    }
  }
}

const tris = [];
const quad = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; tris.push([a, b, c], [a, c, d]); };
for (let k = 1; k < nz - 1; k++) {
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      const inside = vals[idx(i, j, k)] < 0;
      if (inside !== (vals[idx(i + 1, j, k)] < 0) && i < nx - 1) {
        quad(cellVert[cidx(i, j - 1, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j - 1, k)]);
      }
      if (inside !== (vals[idx(i, j + 1, k)] < 0)) {
        quad(cellVert[cidx(i - 1, j, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)]);
      }
      if (inside !== (vals[idx(i, j, k + 1)] < 0)) {
        quad(cellVert[cidx(i - 1, j - 1, k)], cellVert[cidx(i, j - 1, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)]);
      }
    }
  }
}

// snap vertices onto the true surface and take normals from the field gradient
const grad = (p) => {
  const e = 0.0008;
  return norm([
    sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]),
    sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]),
    sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e]),
  ]);
};
const normals = positions.map((p, i) => {
  for (let it = 0; it < 2; it++) {
    const g = grad(p);
    p = sub(p, mul(g, sdf(p)));
  }
  positions[i] = p;
  return grad(p);
});

// wind every triangle so it faces outward
for (const t of tris) {
  const [a, b, c] = t.map((x) => positions[x]);
  const fn = cross(sub(b, a), sub(c, a));
  const vn = add(add(normals[t[0]], normals[t[1]]), normals[t[2]]);
  if (dot(fn, vn) < 0) [t[1], t[2]] = [t[2], t[1]];
}

/* ---------- per-vertex muscle tags ---------- */

const muscleId = new Uint8Array(positions.length);
const mask = new Uint8Array(positions.length);
const groove = new Uint8Array(positions.length);
positions.forEach((p, vi) => {
  let e1 = 9, e2 = 9, best = -1;
  muscles.forEach((m, mi) => {
    if (len(sub(p, m.prim.c)) > m.prim.bound * 1.8) return;
    const e = m.prim.e(p);
    if (e < e1) { e2 = e1; e1 = e; best = mi; } else if (e < e2) e2 = e;
  });
  if (best < 0 || e1 > 1.9) return;
  const m = Math.min(1, Math.max(0, (1.9 - e1) / 0.4));
  muscleId[vi] = MUSCLE_IDS.indexOf(muscles[best].id) + 1;
  mask[vi] = Math.round(m * 255);
  const g = e2 < 1.95 ? Math.min(1, Math.max(0, 1 - (e2 - e1) / 0.16)) : 0;
  groove[vi] = Math.round(g * m * 255);
});

/* ---------- write ---------- */

const vc = positions.length;
const ic = tris.length * 3;
const big = vc > 65535;
const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
for (const p of positions) for (let a = 0; a < 3; a++) { bmin[a] = Math.min(bmin[a], p[a]); bmax[a] = Math.max(bmax[a], p[a]); }

const header = new Float32Array([vc, ic, big ? 1 : 0, ...bmin, ...bmax]); // 9 floats
const pos = new Uint16Array(vc * 3);
positions.forEach((p, i) => { for (let a = 0; a < 3; a++) pos[i * 3 + a] = Math.round(((p[a] - bmin[a]) / (bmax[a] - bmin[a])) * 65535); });
const nrm = new Int8Array(vc * 4);
normals.forEach((n, i) => { for (let a = 0; a < 3; a++) nrm[i * 4 + a] = Math.round(n[a] * 127); });
const attr = new Uint8Array(vc * 4);
for (let i = 0; i < vc; i++) { attr[i * 4] = muscleId[i]; attr[i * 4 + 1] = mask[i]; attr[i * 4 + 2] = groove[i]; }
const ind = big ? new Uint32Array(ic) : new Uint16Array(ic);
tris.forEach((t, i) => ind.set(t, i * 3));

// keep every section 4-byte aligned
const pad = (buf) => { const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength); const extra = (4 - (b.length % 4)) % 4; return Buffer.concat([b, Buffer.alloc(extra)]); };
const out = Buffer.concat([pad(header), pad(pos), pad(nrm), pad(attr), pad(ind)]);
mkdirSync(new URL('../assets/', import.meta.url), { recursive: true });
writeFileSync(new URL('../assets/body.bin', import.meta.url), out);
console.log(`${vc} vertices, ${tris.length} triangles, ${(out.length / 1024).toFixed(0)} KB`);
