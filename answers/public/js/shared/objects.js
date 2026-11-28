// Things to split in half by WEIGHT, shared by the browser (drawing) and the server (scoring).
// Every object is made of parts, each a polygon with its own density: a pineapple's leaves
// are light, a hammer's head is steel, cheese has holes that weigh nothing. Overlapping parts
// add up, and holes are parts with negative density. A cut's weight on each side is the sum of
// (area × density) of every part on that side, so the fair cut is rarely through the middle.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SplitObjects = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FW = 900, FH = 600; // field size in game units
  const CUTS = 3;
  const RING = { x: FW / 2, y: FH / 2, r: 280 }; // the cutting ring everything sits in
  const TAU = Math.PI * 2;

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
  const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  const bump = (t, c, w) => Math.sqrt(Math.max(0, 1 - ((t - c) / w) ** 2));

  // ---------- shape helpers (local units, y points down) ----------
  function ellipse(cx, cy, rx, ry, n = 56, wob) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const t = (k / n) * TAU, f = wob ? wob(t) : 1;
      out.push([cx + Math.cos(t) * rx * f, cy + Math.sin(t) * ry * f]);
    }
    return out;
  }
  // Turned shape: half-width w(t) from y0 (t=0) to y1 (t=1), optional sideways bend(t).
  function lathe(y0, y1, w, n = 40, bend) {
    const right = [], left = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = y0 + (y1 - y0) * t, b = bend ? bend(t) : 0, hw = Math.max(0.5, w(t));
      right.push([b + hw, y]);
      left.push([b - hw, y]);
    }
    return right.concat(left.reverse());
  }
  // Thick curve along path(t) with half-width w(t).
  function tube(path, w, n = 40) {
    const right = [], left = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, [x, y] = path(t);
      const [x2, y2] = path(Math.min(1, t + 0.01)), [x0, y0] = path(Math.max(0, t - 0.01));
      let dx = x2 - x0, dy = y2 - y0;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const hw = Math.max(0.5, w(t));
      right.push([x - dy * hw, y + dx * hw]);
      left.push([x + dy * hw, y - dx * hw]);
    }
    return right.concat(left.reverse());
  }
  function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
  function rrect(x, y, w, h, r, n = 5) {
    r = Math.min(r, w / 2, h / 2);
    const out = [];
    const corner = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    corner(x + w - r, y + r, -Math.PI / 2); corner(x + w - r, y + h - r, 0);
    corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI);
    return out;
  }
  function leaf(bx, by, ang, len, w, curve = 0, n = 14) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    return tube(t => [bx + ca * len * t - sa * curve * len * t * t, by + sa * len * t + ca * curve * len * t * t],
      t => w * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.04 + t)), 0.8), n);
  }
  const deg = d => d * Math.PI / 180;

  // ---------- styles ----------
  // Realistic base colours; draw-objects.js paints each material's texture and lighting.
  const ST = {
    pineapple: { fill: '#e6b04c', fill2: '#b07322' },
    leaf: { fill: '#6aa84f', fill2: '#2e6b2c' },
    darkleaf: { fill: '#4f8f3a', fill2: '#24521f' },
    stem: { fill: '#8a6a3f', fill2: '#5a4426' },
    pumpkin: { fill: '#f08a2a', fill2: '#c2540e' },
    carrot: { fill: '#f07a1a', fill2: '#c9560a' },
    apple: { fill: '#c92a2a', fill2: '#7e0f18' },
    pear: { fill: '#c8d35c', fill2: '#97a43a' },
    strawberry: { fill: '#e0283c', fill2: '#a3102a' },
    eggplant: { fill: '#4d2263', fill2: '#24092f' },
    banana: { fill: '#f6d74a', fill2: '#dcae26' },
    tip: { fill: '#5a4020', fill2: '#3a2810' },
    broccoli: { fill: '#3f7f3a', fill2: '#244f1f' },
    stalk: { fill: '#a2c86e', fill2: '#6f9a45' },
    mushcap: { fill: '#cc2f28', fill2: '#8a1712' },
    mushstem: { fill: '#f0e8d6', fill2: '#cdbf9f' },
    cone: { fill: '#dcaa62', fill2: '#ab7330' },
    wood: { fill: '#b9874c', fill2: '#83542a' },
    steel: { fill: '#d5dbe2', fill2: '#8a95a2' },
    darksteel: { fill: '#7f8996', fill2: '#454c56' },
    gold: { fill: '#ecc65c', fill2: '#b07e22' },
    rubber: { fill: '#2e2e35', fill2: '#141418' },
    strings: { fill: 'rgba(240,234,214,.25)', see: true },
    guitar: { fill: '#cd8c47', fill2: '#8c4f1b' },
    candy: { fill: '#ff6fae', fill2: '#d93a7d' },
    stick: { fill: '#f7f4ec', fill2: '#ddd6c6' },
    meat: { fill: '#c0702f', fill2: '#7a3a12' },
    bone: { fill: '#f3e9d3', fill2: '#d6c6a0' },
    wrapper: { fill: '#8fcde3', fill2: '#4e9fbd' },
    frosting: { fill: '#f8cfdd', fill2: '#e79ab8' },
    cherry: { fill: '#b8121c', fill2: '#650810' },
    glass: { fill: 'rgba(190,230,210,.28)', fill2: 'rgba(120,180,150,.35)', see: true },
    wine: { fill: '#5e1026', fill2: '#2a0611' },
    honey: { fill: '#eaa51a', fill2: '#b46f06' },
    cork: { fill: '#c69c6d', fill2: '#987046' },
    lid: { fill: '#d6a944', fill2: '#946c1c' },
    rind: { fill: '#2f6b2a', fill2: '#1b4318' },
    melon: { fill: '#e8434f', fill2: '#c22a38' },
    cheese: { fill: '#f3d168', fill2: '#ddb03c' },
    hole: { hole: 'through' },
    crater: { hole: 'crater' },
    glowhole: { hole: 'glow' },
    corn: { fill: '#f2c94c', fill2: '#d6a128' },
    husk: { fill: '#c9d990', fill2: '#91a659' },
    leekwhite: { fill: '#eef2dc', fill2: '#c3d19f' },
    root: { fill: '#e6d9bc', fill2: '#c9b893' },
    radish: { fill: '#d8245b', fill2: '#951140' },
    pin: { fill: '#f6f3ec', fill2: '#d8d3c6' },
    marble: { fill: '#34333a', fill2: '#18171c' },
    rocket: { fill: '#e7ebf0', fill2: '#a7b1bd' },
    fin: { fill: '#c9302a', fill2: '#821812' },
    nose: { fill: '#2f5fd1', fill2: '#1a3a8a' },
    brush: { fill: '#2f72db', fill2: '#1b469e' },
    bristle: { fill: '#f6f9fb', fill2: '#cfe3ec' },
    avoflesh: { fill: '#dde27e', fill2: '#97bd48' },
    avoskin: { fill: '#2f4a1f', fill2: '#18280f' },
    pit: { fill: '#7c4b24', fill2: '#46260f' },
    bulb: { fill: 'rgba(255,252,236,.32)', see: true },
    screw: { fill: '#c9cfd6', fill2: '#7d8794' },
    mug: { fill: '#f4f1ea', fill2: '#cfc9bd' },
    coffee: { fill: '#4a2c16', fill2: '#24130a' },
    icecream: { fill: '#f7d6df', fill2: '#e2a9b9' },
  };
  for (const k in ST) ST[k].m = k; // material name, used by the painter

  // ---------- the objects ----------
  // Each returns { name, emoji, grams, parts: [[polygon, density, style], ...] } in local units.
  const P = (poly, d, s) => [poly, d, s];
  const T = {};

  T.pineapple = r => {
    const a = 85 + r() * 25, b = a * (1.3 + r() * 0.25), bul = 0.06 + r() * 0.1;
    const body = ellipse(0, 50, a, b, 64, t => 1 + bul * Math.sin(t) + 0.03 * Math.cos(3 * t));
    const top = 50 - b * (1 - bul);
    const parts = [];
    const n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const ang = deg(-90 + (i / (n - 1) - 0.5) * (90 + r() * 40));
      parts.push(P(leaf(0, top + 12, ang, 90 + r() * 70, 13 + r() * 6, (r() - 0.5) * 0.4), 0.2, ST.leaf));
    }
    parts.push(P(body, 1, ST.pineapple));
    return { name: 'Pineapple', emoji: '🍍', grams: 1500, parts };
  };
  T.pumpkin = r => {
    const R = 140 + r() * 30, ry = R * (0.7 + r() * 0.12), asym = (r() - 0.5) * 0.12;
    const body = ellipse(0, 0, R, ry, 80, t => 1 + 0.045 * Math.cos(10 * t) + asym * Math.cos(t));
    const parts = [P(body, 0.9, ST.pumpkin)];
    // Carved face: holes weigh nothing
    const ex = R * 0.35, ey = -ry * 0.15, es = R * 0.16;
    parts.push(P([[-ex - es, ey + es * 0.6], [-ex + es, ey + es * 0.6], [-ex + (r() - 0.5) * 10, ey - es]], -0.9, ST.glowhole));
    parts.push(P([[ex - es, ey + es * 0.6], [ex + es, ey + es * 0.6], [ex + (r() - 0.5) * 10, ey - es]], -0.9, ST.glowhole));
    const mw = R * (0.5 + r() * 0.2), my = ry * 0.35;
    const mouth = [];
    for (let i = 0; i <= 8; i++) { const x = -mw + (2 * mw * i) / 8; mouth.push([x, my - (i % 2 ? 14 : 0) - 10 * Math.cos((x / mw) * Math.PI / 2)]); }
    for (let i = 8; i >= 0; i--) { const x = -mw + (2 * mw * i) / 8; mouth.push([x, my + 26 * Math.cos((x / mw) * Math.PI / 2)]); }
    parts.push(P(mouth, -0.9, ST.glowhole));
    const sl = 55 + r() * 35, sb = (r() - 0.5) * 50;
    parts.unshift(P(tube(t => [sb * t * t, -ry + 10 - sl * t], t => 13 - 3 * t, 16), 0.8, ST.stem));
    return { name: 'Jack-o\'-lantern', emoji: '🎃', grams: 3500, parts };
  };
  T.carrot = r => {
    const L = 300 + r() * 80, W = 38 + r() * 12, bend = (r() - 0.5) * 80;
    const body = lathe(-L * 0.35, L * 0.65, t => W * Math.pow(1 - t, 0.85) + 3, 40, t => bend * t * t);
    const parts = [];
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) parts.push(P(leaf((i - (n - 1) / 2) * 8, -L * 0.35 + 6, deg(-90 + (i / (n - 1 || 1) - 0.5) * 70), 110 + r() * 90, 14 + r() * 6, (r() - 0.5) * 0.5), 0.12, ST.leaf));
    parts.push(P(body, 1, ST.carrot));
    return { name: 'Carrot', emoji: '🥕', grams: 130, parts };
  };
  T.apple = r => {
    const R = 115 + r() * 20;
    const body = ellipse(0, 0, R, R * 0.95, 64, t => 1 - 0.16 * Math.exp(-((t - 1.5 * Math.PI) ** 2) / 0.06) - 0.08 * Math.exp(-((t - 0.5 * Math.PI) ** 2) / 0.05) + 0.04 * Math.cos(t + r()));
    const sl = 50 + r() * 25, lean = (r() - 0.5) * 0.6;
    return { name: 'Apple', emoji: '🍎', grams: 200, parts: [
      P(tube(t => [lean * 40 * t, -R * 0.8 - sl * t], () => 6, 10), 0.6, ST.stem),
      P(leaf(lean * 20, -R * 0.8 - sl * 0.6, deg(-20 - r() * 40), 80 + r() * 40, 24, 0.2), 0.3, ST.leaf),
      P(body, 0.85, ST.apple),
    ] };
  };
  T.pear = r => {
    const H = 300 + r() * 50, W = 100 + r() * 20, neck = 0.45 + r() * 0.15;
    const lean = (r() - 0.5) * 30;
    const body = lathe(-H / 2, H / 2, t => W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.02 + t)), 0.55) * (neck + (1 - neck) * smooth(0.25, 0.75, t)), 48, t => lean * (1 - t) * (1 - t));
    return { name: 'Pear', emoji: '🍐', grams: 180, parts: [
      P(tube(t => [8 * t, -H / 2 + 6 - 55 * t], () => 6, 10), 0.6, ST.stem),
      P(body, 0.9, ST.pear),
    ] };
  };
  T.strawberry = r => {
    const H = 260 + r() * 40, W = 110 + r() * 20;
    const lean = (r() - 0.5) * 40;
    const body = lathe(-H * 0.4, H * 0.6, t => W * Math.pow(1 - t, 0.75) * (0.82 + 0.18 * Math.sin(Math.PI * t)) + 3, 40, t => lean * t * t);
    const parts = [P(body, 0.95, ST.strawberry)];
    const n = 6 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) parts.push(P(leaf(0, -H * 0.4 + 4, deg(-175 + (i / (n - 1)) * 170), 60 + r() * 25, 17, 0.2), 0.3, ST.darkleaf));
    parts.push(P(tube(t => [0, -H * 0.4 - 40 * t], () => 7, 8), 0.5, ST.darkleaf));
    return { name: 'Strawberry', emoji: '🍓', grams: 30, parts };
  };
  T.eggplant = r => {
    const L = 360 + r() * 60, bend = 60 + r() * 60;
    const body = tube(t => [bend * Math.sin(t * 1.4), -L / 2 + L * t], t => 22 + 75 * smooth(0, 0.85, t) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.5 + t * 0.5)), 0.4), 44);
    const parts = [P(body, 0.6, ST.eggplant)];
    for (let i = 0; i < 5; i++) parts.push(P(leaf(0, -L / 2 + 25, deg(60 + i * 15 - 30 * (i % 2)), 70 + r() * 20, 16, 0.3), 0.5, ST.darkleaf));
    parts.push(P(tube(t => [-10 * t, -L / 2 + 20 - 60 * t], () => 11, 8), 0.7, ST.darkleaf));
    return { name: 'Eggplant', emoji: '🍆', grams: 450, parts };
  };
  T.banana = r => {
    const R = 230 + r() * 60, span = deg(95 + r() * 30);
    const path = t => { const a = -Math.PI / 2 - span / 2 + span * t; return [Math.cos(a) * R, Math.sin(a) * R + R * 0.75]; };
    const body = tube(path, t => 6 + 40 * Math.pow(Math.sin(Math.PI * t), 0.55) * (0.85 + 0.15 * t), 48);
    const end = tube(t => path(1 + 0.12 * t), () => 9, 6);
    return { name: 'Banana', emoji: '🍌', grams: 120, parts: [P(body, 0.95, ST.banana), P(end, 1.4, ST.tip)] };
  };
  T.broccoli = r => {
    const parts = [P(lathe(-10, 200 + r() * 40, t => 30 + 12 * t + 8 * Math.sin(t * 9) * 0.3, 20), 1, ST.stalk)];
    const R = 140 + r() * 30;
    parts.push(P(ellipse(0, -70, R, R * 0.68, 72, t => 1 + 0.07 * Math.cos(9 * t) + (Math.sin(t) > 0.6 ? -0.15 : 0)), 0.4, ST.broccoli));
    return { name: 'Broccoli', emoji: '🥦', grams: 300, parts };
  };
  T.mushroom = r => {
    const R = 140 + r() * 40, h = 90 + r() * 40, tilt = (r() - 0.5) * 50;
    const cap = [];
    for (let i = 0; i <= 32; i++) { const a = Math.PI + (i / 32) * Math.PI; cap.push([Math.cos(a) * R + tilt * (1 + Math.sin(a)), Math.sin(a) * h]); }
    for (let i = 0; i <= 12; i++) { const x = R - (2 * R * i) / 12; cap.push([x, 18 * Math.cos((x / R) * Math.PI / 2)]); }
    return { name: 'Mushroom', emoji: '🍄', grams: 90, parts: [
      P(lathe(0, 170 + r() * 50, t => 38 + 18 * t * t, 20), 0.9, ST.mushstem),
      P(cap, 0.45, ST.mushcap),
    ] };
  };
  T.icecream = r => {
    const parts = [P([[-75, 0], [75, 0], [0, 250 + r() * 30]], 0.3, ST.cone)];
    const flavors = [{ m: 'icecream', fill: '#f4c2cf', fill2: '#dd94a8' }, { m: 'icecream', fill: '#cdebd5', fill2: '#97cba5' }, { m: 'icecream', fill: '#7a4a2e', fill2: '#4f2c18' }, { m: 'icecream', fill: '#f8edd0', fill2: '#e3cf98' }];
    const n = 1 + Math.floor(r() * 3);
    let y = -10, x = 0;
    for (let i = 0; i < n; i++) {
      const rr = 78 - i * 6 + r() * 10;
      x += (r() - 0.5) * 50;
      parts.push(P(ellipse(x, y - rr * 0.55, rr, rr * 0.9, 48, t => 1 + 0.05 * Math.cos(7 * t)), 1, flavors[Math.floor(r() * flavors.length)]));
      y -= rr * 1.25;
    }
    return { name: n > 1 ? `${n}-scoop cone` : 'Ice cream cone', emoji: '🍦', grams: 120 + n * 80, parts };
  };
  T.hammer = r => {
    const L = 360 + r() * 60, hw = 14 + r() * 4, hl = 170 + r() * 50;
    const head = [[-hl * 0.4, -L / 2 - 50], [hl * 0.6, -L / 2 - 50], [hl * 0.62, -L / 2 + 6], [-hl * 0.15, -L / 2 + 6], [-hl * 0.42, -L / 2 + 30], [-hl * 0.5, -L / 2 + 5], [-hl * 0.42, -L / 2 - 20]];
    return { name: 'Hammer', emoji: '🔨', grams: 650, parts: [
      P(rrect(-hw, -L / 2, hw * 2, L, hw), 0.65, ST.wood),
      P(rrect(-hw - 3, L / 2 - 110, hw * 2 + 6, 110, hw), 1.1, ST.rubber),
      P(head, 7.8, ST.steel),
    ] };
  };
  T.axe = r => {
    const L = 400 + r() * 60, bw = 110 + r() * 40;
    const blade = [[0, -L / 2 + 10], [bw * 0.45, -L / 2 - 20], [bw, -L / 2 - 50], [bw * 1.05, -L / 2 + 60], [bw, -L / 2 + 110], [bw * 0.45, -L / 2 + 80], [0, -L / 2 + 70]];
    return { name: 'Axe', emoji: '🪓', grams: 1600, parts: [
      P(tube(t => [12 * Math.sin(t * 3), -L / 2 + L * t], t => 14 + 3 * Math.sin(t * 9), 30), 0.6, ST.wood),
      P(blade, 7.8, ST.darksteel),
    ] };
  };
  T.sledge = r => {
    const L = 440 + r() * 40, hw = 70 + r() * 25;
    return { name: 'Sledgehammer', emoji: '🔨', grams: 4500, parts: [
      P(rrect(-13, -L / 2 + 20, 26, L - 20, 12), 0.65, ST.wood),
      P(rrect(-hw, -L / 2 - 30, hw * 2, 70, 10), 7.8, ST.darksteel),
    ] };
  };
  T.wrench = r => {
    const L = 380 + r() * 40, R1 = 55 + r() * 10, R2 = 38 + r() * 8;
    return { name: 'Wrench', emoji: '🔧', grams: 300, parts: [
      P(rrect(-14, -L / 2 + R1 * 0.6, 28, L - R1 * 0.6 - R2 * 0.6, 10), 7.8, ST.steel),
      P(ellipse(0, -L / 2, R1, R1, 40), 7.8, ST.steel),
      P([[-R1 * 0.38, -L / 2 - R1 * 1.1], [R1 * 0.38, -L / 2 - R1 * 1.1], [R1 * 0.38, -L / 2 + 6], [-R1 * 0.38, -L / 2 + 6]], -7.8, ST.hole),
      P(ellipse(0, L / 2, R2, R2, 36), 7.8, ST.steel),
      P(ellipse(0, L / 2, R2 * 0.55, R2 * 0.55, 6), -7.8, ST.hole),
    ] };
  };
  T.golf = r => {
    const L = 470 + r() * 30, hx = 50 + r() * 25;
    return { name: 'Golf club', emoji: '🏌️', grams: 330, parts: [
      P(rrect(-16, -L / 2, 32, 120, 12), 1.1, ST.rubber),
      P(lathe(-L / 2 + 110, L / 2 - 20, t => 9 - 4 * t, 10), 2.5, ST.steel),
      P(ellipse(hx * 0.6, L / 2, hx, 26, 32, t => 1 + 0.2 * Math.cos(t)), 6, ST.darksteel),
    ] };
  };
  T.bat = r => {
    const L = 480 + r() * 40, B = 38 + r() * 8;
    return { name: 'Baseball bat', emoji: '🏏', grams: 900, parts: [
      P(lathe(-L / 2, L / 2, t => (t < 0.035 ? 22 : 12) + (B - 12) * smooth(0.3, 0.85, t) - (t > 0.97 ? 10 * (t - 0.97) / 0.03 : 0), 48), 0.7, ST.wood),
    ] };
  };
  T.racket = r => {
    const rx = 100 + r() * 15, ry = rx * 1.3, cy = -110, hl = 210 + r() * 30;
    return { name: 'Tennis racket', emoji: '🎾', grams: 300, parts: [
      P(rrect(-14, cy + ry - 10, 28, hl, 10), 0.9, ST.rubber),
      P(ellipse(0, cy, rx, ry, 56), 1.3, ST.nose),
      P(ellipse(0, cy, rx * 0.86, ry * 0.88, 56), -1.2, ST.strings),
    ] };
  };
  T.guitar = r => {
    const s = 1 + (r() - 0.5) * 0.1;
    const body = lathe(0, 300 * s, t => Math.max(98 * bump(t, 0.25, 0.27), 130 * bump(t, 0.68, 0.33)) + 1, 56);
    return { name: 'Guitar', emoji: '🎸', grams: 2200, parts: [
      P(rect(-17, -250, 34, 270), 0.7, ST.wood),
      P(rrect(-26, -320, 52, 80, 12), 0.7, ST.wood),
      P(body, 0.45, ST.guitar),
      P(ellipse(0, 300 * s * 0.37, 32, 32, 32), -0.45, ST.hole),
    ] };
  };
  T.lollipop = r => {
    const R = 100 + r() * 25, L = 260 + r() * 60;
    return { name: 'Lollipop', emoji: '🍭', grams: 60, parts: [
      P(rect(-8, R * 0.8, 16, L), 0.25, ST.stick),
      P(ellipse(0, 0, R, R, 56), 1.5, { ...ST.candy, fill: ['#ff6fae', '#5aa0ff', '#5fe0a0', '#ffc94a'][Math.floor(r() * 4)] }),
    ] };
  };
  T.drumstick = r => {
    const H = 250 + r() * 40, W = 95 + r() * 20;
    const meat = lathe(-H * 0.6, H * 0.4, t => W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.96)), 0.7) * (1 - 0.45 * t), 40, t => 12 * Math.sin(t * 4));
    const bl = 130 + r() * 30;
    return { name: 'Drumstick', emoji: '🍗', grams: 180, parts: [
      P(rect(-11, H * 0.3, 22, bl), 1.9, ST.bone),
      P(ellipse(-13, H * 0.3 + bl, 17, 17, 20), 1.9, ST.bone),
      P(ellipse(13, H * 0.3 + bl, 17, 17, 20), 1.9, ST.bone),
      P(meat, 1, ST.meat),
    ] };
  };
  T.cupcake = r => {
    const w = 95 + r() * 15;
    const parts = [P([[-w, 0], [w, 0], [w * 0.75, 140], [-w * 0.75, 140]], 0.8, ST.wrapper)];
    let y = 0, rw = w * 1.08;
    for (let i = 0; i < 3; i++) { parts.push(P(ellipse((r() - 0.5) * 20, y - 20, rw, 42, 40), 0.45, ST.frosting)); y -= 48; rw *= 0.72; }
    parts.push(P(ellipse(8, y - 18, 30, 28, 28), 1, ST.cherry));
    parts.push(P(tube(t => [8 + 30 * t, y - 40 - 50 * t], () => 3.5, 8), 0.6, ST.stem));
    return { name: 'Cupcake', emoji: '🧁', grams: 110, parts };
  };
  function vessel(name, emoji, grams, body, inner, level, glassD, liquidD, glassS, liquidS, extra = []) {
    // Liquid = the inside of the vessel below the fill line
    const top = Math.min(...inner.map(p => p[1])), bot = Math.max(...inner.map(p => p[1]));
    const fy = bot - (bot - top) * level;
    const liquid = clip(inner, -1000, fy, 1000, fy, 1);
    return { name, emoji, grams, parts: [P(body, glassD, glassS), P(liquid, liquidD, liquidS), ...extra] };
  }
  T.bottle = r => {
    const prof = t => (t < 0.28 ? 20 : t < 0.42 ? 20 + 44 * smooth(0.28, 0.42, t) : 64);
    const body = lathe(-270, 270, prof, 60), inner = lathe(-262, 262, t => prof(t) - 8, 60);
    const level = 0.25 + r() * 0.55;
    return vessel('Wine bottle', '🍷', 1300, body, inner, level * 0.7, 0.35, 1, ST.glass, ST.wine, [P(rect(-17, -300, 34, 40), 0.25, ST.cork)]);
  };
  T.honey = r => {
    const w = 105 + r() * 20, h = 230 + r() * 30;
    const body = rrect(-w, -h / 2, w * 2, h, 34), inner = rrect(-w + 10, -h / 2 + 10, w * 2 - 20, h - 20, 26);
    return vessel('Honey jar', '🍯', 700, body, inner, 0.3 + r() * 0.6, 0.4, 1.4, ST.glass, ST.honey, [P(rrect(-w - 8, -h / 2 - 40, w * 2 + 16, 48, 10), 1.2, ST.lid)]);
  };
  T.watermelon = r => {
    const R = 300 + r() * 50, span = deg(55 + r() * 25);
    const sector = (rad) => { const out = [[0, 0]]; for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 - span / 2 + span * i / 24; out.push([Math.cos(a) * rad, Math.sin(a) * rad]); } return out; };
    return { name: 'Watermelon slice', emoji: '🍉', grams: 700, parts: [
      P(sector(R), 1.1, ST.rind),
      P(sector(R - 28 - r() * 14), -0.15, ST.melon),
    ] };
  };
  T.cheese = r => {
    const w = 330 + r() * 50, h = 190 + r() * 40;
    const parts = [P([[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2 + 20], [-w / 2, h / 2 - h * 0.15]], 1.1, ST.cheese)];
    const n = 4 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const rr = 14 + r() * 26, x = -w / 2 + 60 + r() * (w - 100), y = h / 2 - 20 - r() * (h * 0.45);
      parts.push(P(ellipse(x, y, rr, rr * (0.8 + r() * 0.3), 24), -1.1, ST.crater));
    }
    return { name: 'Swiss cheese', emoji: '🧀', grams: 400, parts };
  };
  T.corn = r => {
    const L = 360 + r() * 50;
    const parts = [];
    for (const [ang, len] of [[60 + r() * 20, 170], [110 + r() * 20, 190], [90, 150]]) parts.push(P(leaf(0, L * 0.3, deg(ang), len + r() * 40, 30, (r() - 0.5) * 0.3), 0.2, ST.husk));
    parts.push(P(lathe(-L * 0.7, L * 0.35, t => 48 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.35), 40), 1, ST.corn));
    return { name: 'Corn on the cob', emoji: '🌽', grams: 260, parts };
  };
  T.leek = r => {
    const parts = [];
    const n = 3 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) parts.push(P(leaf((i - 1) * 10, 20, deg(-90 + (i - (n - 1) / 2) * (18 + r() * 10)), 260 + r() * 60, 26, (r() - 0.5) * 0.3), 0.25, ST.leaf));
    parts.push(P(lathe(0, 220, t => 34 - 4 * t, 16), 1, ST.leekwhite));
    for (let i = 0; i < 6; i++) parts.push(P(tube(t => [(i - 2.5) * 9 + (r() - 0.5) * 30 * t, 220 + 50 * t], () => 2.5, 6), 0.4, ST.root));
    return { name: 'Leek', emoji: '🥬', grams: 350, parts };
  };
  T.radish = r => {
    const R = 75 + r() * 20, parts = [];
    for (let i = 0; i < 4; i++) parts.push(P(leaf(0, -R + 10, deg(-90 + (i - 1.5) * 25), 160 + r() * 80, 28, (r() - 0.5) * 0.5), 0.12, ST.leaf));
    parts.push(P(tube(t => [20 * Math.sin(t * 2), R * 0.7 + 150 * t], t => 9 * (1 - t) + 1, 16), 0.8, ST.radish));
    parts.push(P(ellipse(0, 0, R, R * 0.92, 48), 1, ST.radish));
    return { name: 'Radish', emoji: '🌱', grams: 40, parts };
  };
  T.pin = r => ({ name: 'Bowling pin', emoji: '🎳', grams: 1500, parts: [
    P(lathe(-240, 240, t => Math.max(28 * bump(t, 0.12, 0.12) + 2, t > 0.2 ? 15 + 47 * smooth(0.28, 0.65, t) - 16 * smooth(0.86, 1, t) : 0), 60), 1, ST.pin),
  ] });
  T.trophy = r => {
    const cw = 120 + r() * 20, bw = 80 + r() * 30;
    const cup = lathe(-230, -40, t => cw * Math.pow(1 - t, 0.5) * 0.9 + 18, 30);
    return { name: 'Trophy', emoji: '🏆', grams: 2500, parts: [
      P(ellipse(-cw - 5, -170, 42, 55, 32), 2.5, ST.gold), P(ellipse(-cw - 5, -170, 24, 36, 24), -2.5, ST.hole),
      P(ellipse(cw + 5, -170, 42, 55, 32), 2.5, ST.gold), P(ellipse(cw + 5, -170, 24, 36, 24), -2.5, ST.hole),
      P(cup, 1.4, ST.gold),
      P(lathe(-45, 110, t => 16 + 30 * t * t, 16), 3, ST.gold),
      P(rrect(-bw, 110, bw * 2, 70, 8), 2.7, ST.marble),
    ] };
  };
  T.rocket = r => {
    const H = 380 + r() * 40, W = 60 + r() * 10;
    const body = lathe(-H / 2, H / 2, t => W * Math.pow(Math.min(1, t / 0.35), 0.6) * (1 - 0.15 * t), 48);
    return { name: 'Rocket', emoji: '🚀', grams: 1000, parts: [
      P([[-W * 0.85, H * 0.15], [-W * 1.9, H / 2 + 30], [-W * 0.7, H / 2]], 1.5, ST.fin),
      P([[W * 0.85, H * 0.15], [W * 1.9, H / 2 + 30], [W * 0.7, H / 2]], 1.5, ST.fin),
      P(body, 0.8, ST.rocket),
      P(lathe(-H / 2, -H / 2 + H * 0.26, t => W * Math.pow(t / 0.743, 0.6) * 0.96, 20), 0.8, ST.nose),
      P(ellipse(0, -H * 0.08, W * 0.42, W * 0.42, 32), -0.8, ST.hole),
    ] };
  };
  T.key = r => {
    const L = 360 + r() * 40, R = 85 + r() * 15, parts = [];
    parts.push(P(ellipse(0, -L / 2, R, R, 48), 8, ST.gold));
    parts.push(P(ellipse(0, -L / 2 - R * 0.15, R * 0.42, R * 0.42, 32), -8, ST.hole));
    parts.push(P(rect(-14, -L / 2 + R * 0.8, 28, L - R * 0.8), 8, ST.gold));
    const teeth = [[14, L / 2 - 140]];
    for (let i = 0; i < 5; i++) teeth.push([14 + 18 + r() * 34, L / 2 - 140 + i * 28 + 4], [14 + 10, L / 2 - 140 + i * 28 + 18]);
    teeth.push([14, L / 2]);
    parts.push(P(teeth, 8, ST.gold));
    return { name: 'Key', emoji: '🔑', grams: 20, parts };
  };
  T.toothbrush = r => {
    const L = 470 + r() * 30, bend = 30 + r() * 20;
    return { name: 'Toothbrush', emoji: '🪥', grams: 20, parts: [
      P(tube(t => [bend * Math.sin(t * 2.4), -L / 2 + L * t], t => 14 + 7 * Math.sin(Math.PI * t * 0.9) + (t < 0.18 ? 6 : 0), 40), 1, ST.brush),
      P(rrect(bend * Math.sin(0.1 * 2.4) + 10, -L / 2 + 6, 44, 90, 6), 0.3, ST.bristle),
    ] };
  };
  T.avocado = r => {
    const H = 300 + r() * 40, W = 105 + r() * 15;
    const prof = t => W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.02 + t)), 0.6) * (0.6 + 0.4 * smooth(0.2, 0.7, t));
    return { name: 'Avocado half', emoji: '🥑', grams: 170, parts: [
      P(lathe(-H / 2, H / 2, prof, 48), 0.9, ST.avoskin),
      P(lathe(-H / 2 + 10, H / 2 - 10, t => prof(t) - 12, 48), 0.05, ST.avoflesh),
      P(ellipse(0, H * 0.15, W * 0.45, W * 0.5, 40), 0.45, ST.pit),
    ] };
  };
  T.lightbulb = r => {
    const R = 110 + r() * 15;
    return { name: 'Light bulb', emoji: '💡', grams: 60, parts: [
      P(ellipse(0, -60, R, R, 56, t => (Math.sin(t) > 0.7 ? 0.95 : 1)), 0.06, ST.bulb),
      P(lathe(-60 + R * 0.75, 110, t => R * 0.55 - 20 * t, 16), 0.06, ST.bulb),
      P(rrect(-48, 105, 96, 90, 10), 4, ST.screw),
      P(lathe(195, 225, t => 30 * (1 - t) + 10, 8), 4, ST.darksteel),
    ] };
  };
  T.mug = r => {
    const w = 105 + r() * 15, h = 220 + r() * 30;
    return { name: 'Coffee mug', emoji: '☕', grams: 350, parts: [
      P(ellipse(w + 10, 0, 70, 80, 40), 2, ST.mug), P(ellipse(w + 10, 0, 40, 50, 32), -2, ST.hole),
      P(rrect(-w, -h / 2, w * 2, h, 18), 1.2, ST.mug),
      P(rrect(-w + 14, -h / 2 + 14, w * 2 - 28, h * (0.2 + r() * 0.5), 10), 0.2, ST.coffee),
    ] };
  };

  // ---- more things to split ----
  T.pan = r => {
    const R = 120 + r() * 15, L = 190 + r() * 40;
    return { name: 'Frying pan', emoji: '🍳', grams: 1400, parts: [
      P(rrect(R - 10, -13, L, 26, 12), 0.7, ST.wood),
      P(ellipse(0, 0, R, R, 64), 3.2, ST.darksteel),
      P(ellipse(-R * 0.15, -R * 0.1, R * 0.35, R * 0.22, 24), 0.4, ST.cheese), // a little melted butter
    ] };
  };
  T.screwdriver = r => {
    const L = 380 + r() * 50, hl = 140 + r() * 20, hw = 30 + r() * 6;
    return { name: 'Screwdriver', emoji: '🪛', grams: 160, parts: [
      P(rrect(-hw, -L / 2, hw * 2, hl, hw * 0.8), 1.1, ST.brush),
      P(rect(-8, -L / 2 + hl, 16, L - hl - 20), 7.8, ST.steel),
      P([[-8, L / 2 - 20], [8, L / 2 - 20], [3, L / 2], [-3, L / 2]], 7.8, ST.steel),
    ] };
  };
  T.kettlebell = r => {
    const R = 120 + r() * 15;
    return { name: 'Kettlebell', emoji: '🏋️', grams: 8000, parts: [
      P(tube(t => [Math.cos(Math.PI * t) * R * 0.62, -R * 0.55 - Math.sin(Math.PI * t) * R * 0.95], () => 18, 30), 7, ST.darksteel),
      P(ellipse(0, R * 0.25, R, R * 0.92, 64, t => 1 + (Math.sin(t) > 0.85 ? -0.12 : 0)), 7, ST.darksteel),
    ] };
  };
  T.pizza = r => {
    const L = 340 + r() * 40, W = 230 + r() * 40, bend = (r() - 0.5) * 20;
    const slice = [[-W / 2, -L / 2], [W / 2, -L / 2], [bend, L / 2]];
    const parts = [P(rrect(-W / 2 - 8, -L / 2 - 30, W + 16, 42, 20), 0.6, ST.meat), P(slice, 0.9, ST.cheese)];
    const n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const t = 0.15 + r() * 0.6, x = (r() - 0.5) * W * (1 - t) * 0.7 + bend * t, y = -L / 2 + L * t;
      parts.push(P(ellipse(x, y, 26, 26, 24), 1.5, ST.apple)); // pepperoni
    }
    return { name: 'Pizza slice', emoji: '🍕', grams: 110, parts };
  };
  T.hotdog = r => {
    const L = 380 + r() * 40, over = 40 + r() * 40, side = r() < 0.5 ? -1 : 1;
    return { name: 'Hot dog', emoji: '🌭', grams: 150, parts: [
      P(rrect(-L / 2, -34, L, 68, 34), 0.35, ST.bone), // the bun
      P(rrect(-L / 2 + 20 + side * over, -22, L - 40, 44, 22), 1.05, ST.meat),
      P(tube(t => [-L / 2 + 40 + (L - 80) * t, -6 + Math.sin(t * 18) * 8], () => 5, 40), 1, ST.cheese), // a squiggle of mustard
    ] };
  };
  T.sword = r => {
    const L = 470 + r() * 40, bw = 22 + r() * 6;
    return { name: 'Sword', emoji: '🗡️', grams: 1100, parts: [
      P([[-bw, -L / 2 + 120], [bw, -L / 2 + 120], [bw * 0.9, L / 2 - 50], [0, L / 2], [-bw * 0.9, L / 2 - 50]], 7.8, ST.steel),
      P(rrect(-80, -L / 2 + 100, 160, 22, 8), 8.5, ST.gold),
      P(rrect(-15, -L / 2 + 20, 30, 82, 10), 1.1, ST.rubber),
      P(ellipse(0, -L / 2 + 14, 22, 22, 24), 8.5, ST.gold),
    ] };
  };
  T.paintbrush = r => {
    const L = 400 + r() * 50, bw = 34 + r() * 8;
    return { name: 'Paintbrush', emoji: '🖌️', grams: 60, parts: [
      P(lathe(-L / 2, L / 2 - 150, t => 10 + 6 * Math.sin(Math.PI * Math.min(1, t * 1.3)), 24), 0.6, ST.wood),
      P(rrect(-bw * 0.6, L / 2 - 150, bw * 1.2, 50, 6), 7, ST.steel),
      P(lathe(L / 2 - 100, L / 2, t => bw * 0.6 * (1 - 0.6 * t * t), 20), 0.5, ST.bristle),
    ] };
  };
  T.skateboard = r => {
    const L = 470 + r() * 30, W = 95 + r() * 10, wheels = r() < 0.5;
    const parts = [P(rrect(-L / 2, -W / 2, L, W, W / 2), 0.7, ST.wood)];
    for (const x of [-L * 0.32, L * 0.32]) {
      parts.push(P(rect(x - 30, -W / 2 - 14, 60, W + 28), 4, ST.darksteel));
      for (const y of [-W / 2 - 22, W / 2 + 22]) parts.push(P(ellipse(x, y, 22, 16, 20), 1.2, wheels ? ST.rubber : ST.candy));
    }
    return { name: 'Skateboard', emoji: '🛹', grams: 2000, parts };
  };
  T.lemon = r => {
    const a = 120 + r() * 15, b = a * (0.78 + r() * 0.08);
    const body = ellipse(0, 0, a, b, 64, t => 1 + 0.14 * Math.exp(-((t - 0) ** 2) / 0.04) + 0.14 * Math.exp(-((t - Math.PI) ** 2) / 0.04));
    return { name: 'Lemon', emoji: '🍋', grams: 110, parts: [
      P(leaf(-a * 0.8, -b * 0.6, deg(-150 + r() * 30), 90 + r() * 30, 26, 0.2), 0.3, ST.leaf),
      P(body, 0.95, ST.banana),
    ] };
  };
  T.cherries = r => {
    const s = 110 + r() * 40, R1 = 62 + r() * 8, R2 = 52 + r() * 10;
    return { name: 'Cherries', emoji: '🍒', grams: 20, parts: [
      P(tube(t => [-s * 0.5 * (1 - t), 120 - 230 * t + 30 * Math.sin(Math.PI * t)], () => 5, 16), 0.5, ST.stem),
      P(tube(t => [s * 0.5 * (1 - t), 140 - 250 * t - 20 * Math.sin(Math.PI * t)], () => 5, 16), 0.5, ST.stem),
      P(leaf(0, -110, deg(-30 - r() * 30), 110, 30, 0.2), 0.3, ST.leaf),
      P(ellipse(-s * 0.5, 120 + R1 * 0.8, R1, R1 * 0.95, 40), 1, ST.cherry),
      P(ellipse(s * 0.5, 140 + R2 * 0.8, R2, R2 * 0.95, 40), 1, ST.cherry),
    ] };
  };
  T.wineglass = r => {
    const H = 420 + r() * 40, bw = 95 + r() * 15, fill = 0.25 + r() * 0.45;
    const bowl = lathe(-H / 2, -H / 2 + 200, t => bw * Math.pow(Math.sin(Math.PI * (0.5 + t * 0.5)), 0.6) + 4, 32);
    const wine = lathe(-H / 2 + 200 * (1 - fill), -H / 2 + 196, t => bw * 0.95 * Math.pow(Math.sin(Math.PI * (0.5 + (1 - fill + t * fill) * 0.5)), 0.6), 24);
    return { name: 'Glass of wine', emoji: '🍷', grams: 300, parts: [
      P(bowl, 0.4, ST.glass), P(wine, 1.0, ST.wine),
      P(rect(-7, -H / 2 + 196, 14, H - 230), 2.5, ST.glass),
      P(ellipse(0, H / 2 - 14, 80, 14, 32), 2.5, ST.glass),
    ] };
  };
  T.shovel = r => {
    const L = 460 + r() * 40, bw = 85 + r() * 15;
    return { name: 'Shovel', emoji: '⛏️', grams: 2200, parts: [
      P(tube(t => [Math.cos(Math.PI * 2 * t) * 34, -L / 2 + 30 + Math.sin(Math.PI * 2 * t) * 22], () => 8, 24), 1.1, ST.rubber),
      P(rrect(-12, -L / 2 + 50, 24, L - 210, 10), 0.7, ST.wood),
      P([[-bw, L / 2 - 170], [bw, L / 2 - 170], [bw * 0.95, L / 2 - 40], [0, L / 2], [-bw * 0.95, L / 2 - 40]], 4.5, ST.darksteel),
    ] };
  };
  T.donut = r => {
    const R = 140 + r() * 15, start = r() * 6.3, cover = 0.55 + r() * 0.35;
    const icing = tube(t => { const a = start + t * Math.PI * 2 * cover; return [Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72]; }, t => R * 0.3 * (0.85 + 0.15 * Math.sin(t * 20)), 60);
    return { name: 'Donut', emoji: '🍩', grams: 70, parts: [
      P(ellipse(0, 0, R, R, 64), 0.45, ST.meat), // golden fried dough
      P(icing, 0.9, ST.frosting),
      P(ellipse(0, 0, R * 0.33, R * 0.33, 32), -0.9, ST.hole),
    ] };
  };

  const KINDS = Object.keys(T);

  // ---------- geometry ----------
  function area(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      s += x1 * y2 - x2 * y1;
    }
    return Math.abs(s) / 2;
  }
  // The part of a polygon on one side (side = 1 or -1) of the line through (x1,y1)→(x2,y2).
  function clip(poly, x1, y1, x2, y2, side) {
    const f = ([x, y]) => side * ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1));
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p);
      if ((fp >= 0) !== (fq >= 0)) {
        const t = fp / (fp - fq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out;
  }

  // Object number i of a round: a random kind, size, tilt and mirror, sized to fit the field.
  function make(seed, i, kindOverride) {
    const r = rng(seed * 31 + i * 7919 + 11);
    // One shuffled deck per round, so the objects in a round are all different kinds.
    const order = rng(seed * 7 + 3), deck = KINDS.slice();
    for (let k = deck.length - 1; k > 0; k--) { const j = Math.floor(order() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; }
    const kind = kindOverride || deck[i % deck.length];
    const def = T[kind](r);
    let parts = def.parts.filter(p => p[0].length > 2);

    // Nothing gets to be symmetrical: a mirror line would be a free perfect cut. Every object is
    // warped a little at random: one side fatter than the other, one end taller, and a gentle bend.
    {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [poly, d] of parts) if (d > 0) for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const wcx = (x0 + x1) / 2, wcy = (y0 + y1) / 2, hw = (x1 - x0) / 2 || 1, hh = (y1 - y0) / 2 || 1;
      const sgn = () => (r() < 0.5 ? -1 : 1);
      const lumpSide = sgn(), lumpAt = (r() - 0.5) * 1.2;
      const fat = sgn() * (0.26 + r() * 0.12), tall = sgn() * (0.2 + r() * 0.12), bend = sgn() * (0.12 + r() * 0.12);
      parts = parts.map(([poly, d, st]) => [poly.map(([x, y]) => {
        const u = (x - wcx) / hw, v = (y - wcy) / hh;
        // plus a lump on one side, so even round things have no easy middle
        const lump = 1 + 0.22 * Math.max(0, u * lumpSide) * Math.max(0, 1 - Math.abs(v - lumpAt));
        return [wcx + (x - wcx) * (1 + fat * v) * lump + hw * bend * (v * v - 0.33), wcy + (y - wcy) * (1 + tall * u)];
      }), d, st]);
    }

    // Random tilt (bigger for long thin things) and mirror
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [poly, d] of parts) if (d > 0) for (const [x, y] of poly) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const lcx = (minX + maxX) / 2, lcy = (minY + maxY) / 2;
    const ang = (r() - 0.5) * deg(100);
    const mx = r() < 0.5 ? -1 : 1;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    // Fit the rotated bounding box into the field with room to swipe
    const corners = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]].map(([x, y]) => [(x - lcx) * mx * cos - (y - lcy) * sin, (x - lcx) * mx * sin + (y - lcy) * cos]);
    const bw = Math.max(...corners.map(c => c[0])) - Math.min(...corners.map(c => c[0]));
    const bh = Math.max(...corners.map(c => c[1])) - Math.min(...corners.map(c => c[1]));
    // Fit inside the cutting ring (a circle in the middle of the field)
    const reach = Math.max(...parts.flatMap(([poly]) => poly.map(([x, y]) => { const px = (x - lcx) * mx, py = y - lcy; return Math.hypot(px, py); })));
    const s = Math.min(RING.r * 0.86 / reach, 1.25) * (0.92 + r() * 0.08);
    const cx = RING.x, cy = RING.y;
    // ctx.transform(a, b, c, d, e, f): x' = a·x + c·y + e, y' = b·x + d·y + f
    const a = s * cos * mx, b = s * sin * mx, c = -s * sin, d = s * cos;
    const e = cx - (a * lcx + c * lcy), f = cy - (b * lcx + d * lcy);
    const m = [a, b, c, d, e, f];
    const world = poly => poly.map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
    const built = parts.map(([poly, density, style]) => ({ local: poly, world: world(poly), density, style }));
    const raw = built.reduce((sum, p) => sum + p.density * area(p.world), 0);
    const grams = Math.round(def.grams * (0.85 + r() * 0.3));
    return { kind, name: def.name, emoji: def.emoji, grams, k: grams / raw, parts: built, m, scale: s };
  }

  // Weigh both sides of the line through the swipe's start and end.
  function cut(obj, x1, y1, x2, y2) {
    let wl = 0, wr = 0;
    for (const p of obj.parts) {
      const L = clip(p.world, x1, y1, x2, y2, 1), R = clip(p.world, x1, y1, x2, y2, -1);
      if (L.length > 2) wl += p.density * area(L);
      if (R.length > 2) wr += p.density * area(R);
    }
    wl = Math.max(0, wl); wr = Math.max(0, wr);
    const total = wl + wr || 1;
    return {
      leftGrams: wl * obj.k, rightGrams: wr * obj.k,
      leftShare: wl / total, rightShare: wr / total,
      small: Math.min(wl, wr) / total, diff: Math.abs(wl - wr) / total,
    };
  }

  // Precision pays: 50/50 = full points, 49/51 ≈ 82%, 48/52 ≈ 67%, 45/55 ≈ 35%, 42/58 or worse = 0.
  function points(diff, max) { return Math.round(max * Math.pow(Math.max(0, 1 - 6 * diff), 1.5)); }

  return { FW, FH, CUTS, RING, KINDS, make, cut, points, clip, area };
});
