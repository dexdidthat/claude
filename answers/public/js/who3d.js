// Who Am I?'s 3D table. A cosy game-night living room in the same cartoon style as the characters (toon
// shading, ink outlines): a plank floor and a patterned rug, wallpaper and wood panelling, a window with
// the moon, string lights, pictures and a shelf of board games. Everyone sits around a round table with
// popcorn, a bowl of chips, a cup each and an hourglass running down the round, wearing a headband with
// a card clipped to the front saying who they are.
// You see it from your own seat: your hands on the table, the bottom of your own card peeking down from
// the top of the screen (you only ever see its back) and everyone else across the table. Whoever's
// talking gets a speech bubble and the room turns to look at them. Get yours and your card comes down in
// front of you and flips over; a wrong guess shakes your card and gets a red ✗.
// Playing alone (a daily), you see yourself from across the table instead.
//   A.who3d.update(host, view) on every change · A.who3d.stop()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const TABLE_Y = 1.32, R_TABLE = 2.9, R_SEAT = 3.75;
const SEAT_Y = 1.02, CHAR_Z = -0.15;               // where the character sits in its chair (seat-local)
const CAT_COLORS = { games: '#ff5d8f', heroes: '#4d7cff', animals: '#2ec4b6', countries: '#f0a020', food: '#ff8c42', music: '#a77cff' };
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;

// ---------- the cartoon look (shared with the main stage) ----------
let K = null; // toon helpers, filled in on first build (the stage loads first)
const texCache = new Map();
function canvasTex(key, w, h, paint, repeat) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  texCache.set(key, t); return t;
}
const toonMap = (map, color = 0xffffff, opts = {}) => new THREE.MeshToonMaterial({ color, map, gradientMap: K.gradient, ...opts });
const ink = (geo, color, k = 0.05) => { const g = K.outlined(geo, color, k); g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
const inkMat = (geo, mat, k = 0.05) => { const g = K.inked(geo, mat, k); g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
function roundRect(x, X, Y, w, h, r) { x.beginPath(); x.roundRect(X, Y, w, h, r); }
function roundedShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// A flat shape whose texture spans it exactly (ShapeGeometry's UVs are in shape units)
function fitUV(geo, w, h) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5); uv.needsUpdate = true; return geo; }

// ---------- painted textures ----------
function fitText(x, text, maxW, maxLines, big, small, weight = 900) {
  for (let size = big; size >= small; size -= 2) {
    x.font = `${weight} ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    const words = String(text).split(' '), lines = [];
    let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    if (lines.length <= maxLines && lines.every(l => x.measureText(l).width <= maxW)) return { lines, size };
  }
  return { lines: [String(text)], size: small };
}
// The card's face: a playing card with the category's colour, its emoji up top and the name, big
function cardFront(name, cat, got) {
  const col = got ? '#2ecc71' : CAT_COLORS[cat.id] || '#ff9f43';
  return canvasTex('front:' + cat.id + ':' + name + ':' + got, 512, 720, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fffdf7'); g.addColorStop(1, got ? '#e3fbea' : '#f6efe2');
    x.fillStyle = g; roundRect(x, 0, 0, w, h, 52); x.fill();
    x.lineWidth = 22; x.strokeStyle = col; roundRect(x, 22, 22, w - 44, h - 44, 36); x.stroke();
    x.lineWidth = 4; x.strokeStyle = 'rgba(29,26,46,.25)'; roundRect(x, 44, 44, w - 88, h - 88, 24); x.stroke();
    // banner: the category, with its emoji
    x.fillStyle = col; roundRect(x, 64, 64, w - 128, 96, 48); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 34px "Bricolage Grotesque", system-ui'; x.fillText(`${cat.emoji} ${cat.name.toUpperCase()}`, w / 2, 113, w - 170);
    // the name, as big as it'll go
    x.fillStyle = '#1d1a2e';
    const { lines, size } = fitText(x, name, w - 100, 3, 150, 58);
    x.font = `900 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    const y0 = 400 - (lines.length - 1) * size * 0.53;
    lines.forEach((l, i) => x.fillText(l, w / 2, y0 + i * size * 1.06));
    if (got) { x.fillStyle = col; x.font = '900 64px system-ui'; x.fillText('✓', w - 96, h - 96); }
    // corner pips
    x.fillStyle = col; x.font = '900 54px system-ui'; x.fillText('★', 96, h - 96); if (!got) x.fillText('★', w - 96, h - 96);
  });
}
// The back: candy stripes in the category's colour and a big question mark
function cardBack(cat) {
  const col = CAT_COLORS[cat && cat.id] || '#ff9f43';
  return canvasTex('back:' + col, 512, 720, (x, w, h) => {
    x.fillStyle = '#fffdf7'; roundRect(x, 0, 0, w, h, 52); x.fill();
    x.save(); roundRect(x, 26, 26, w - 52, h - 52, 34); x.clip();
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 26;
    for (let i = -h; i < w + h; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i - h, h); x.stroke(); }
    x.restore();
    x.fillStyle = '#fffdf7'; x.beginPath(); x.arc(w / 2, h / 2 - 20, 150, 0, Math.PI * 2); x.fill();
    x.lineWidth = 12; x.strokeStyle = '#1d1a2e'; x.stroke();
    x.fillStyle = col; x.font = '900 230px "Bricolage Grotesque", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', w / 2, h / 2 - 8);
    x.fillStyle = '#fff'; x.font = '900 46px "Bricolage Grotesque", system-ui'; x.fillText('WHO AM I?', w / 2, h - 110);
  });
}
const T = {
  planks: () => canvasTex('planks', 512, 512, (x, w, h) => {
    const rows = 8, rh = h / rows;
    x.fillStyle = 'rgb(160,112,72)'; x.fillRect(0, 0, w, h); // (no gaps between boards)
    for (let r = 0; r < rows; r++) {
      let off = (r * 137) % w;
      for (let k = -1; k < 3; k++) {
        const L = 200 + ((r * 31 + k * 17) % 5) * 30, X = off + k * 260;
        const base = 128 + ((r * 7 + k * 13) % 4) * 6;
        x.fillStyle = `rgb(${base + 40},${base - 10},${base - 50})`; x.fillRect(X, r * rh, L, rh);
        x.strokeStyle = 'rgba(60,30,15,.25)'; x.lineWidth = 2;
        for (let g = 0; g < 5; g++) { x.beginPath(); const gy = r * rh + 6 + g * (rh - 12) / 4; x.moveTo(X, gy); x.bezierCurveTo(X + L * .3, gy + 4, X + L * .6, gy - 4, X + L, gy + 2); x.stroke(); }
        x.fillStyle = 'rgba(60,30,14,.35)'; x.fillRect(X + L - 2, r * rh, 2, rh);
      }
      x.fillStyle = 'rgba(60,30,14,.4)'; x.fillRect(0, r * rh, w, 2);
    }
  }, [9, 9]),
  rug: () => canvasTex('rug', 1024, 1024, (x, w, h) => {
    const cx = w / 2, bands = ['#4b2f7a', '#e9b44c', '#4b2f7a', '#c8553d', '#2a6f6a', '#e9b44c', '#3d2a6b', '#c8553d', '#4b2f7a'];
    bands.forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cx, w / 2 - i * 52, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = '#f3e2c0';
    for (let ring = 0; ring < 3; ring++) {
      const r = w / 2 - 26 - ring * 156, n = 28 - ring * 7;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.save(); x.translate(cx + Math.cos(a) * r, cx + Math.sin(a) * r); x.rotate(a); x.beginPath(); x.moveTo(0, -12); x.lineTo(10, 0); x.lineTo(0, 12); x.lineTo(-10, 0); x.fill(); x.restore(); }
    }
    // woven texture
    x.globalAlpha = 0.08; x.fillStyle = '#000';
    for (let i = 0; i < w; i += 6) x.fillRect(i, 0, 2, h);
    x.globalAlpha = 1;
  }),
  wallpaper: () => canvasTex('wallpaper', 512, 512, (x, w, h) => {
    x.fillStyle = '#3b2550'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#43295c' : '#3b2550'; x.fillRect(i * 64, 0, 64, h); }
    x.fillStyle = 'rgba(255,214,150,.13)';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const X = c * 128 + (r % 2) * 64 + 32, Y = r * 128 + 64;
      x.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; x.ellipse(X + Math.cos(a) * 14, Y + Math.sin(a) * 14, 12, 6, a, 0, Math.PI * 2); } x.fill();
      x.beginPath(); x.arc(X, Y, 6, 0, Math.PI * 2); x.fill();
    }
  }, [8, 2]),
  panel: () => canvasTex('panel', 512, 256, (x, w, h) => {
    x.fillStyle = '#6b3d24'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { x.fillStyle = '#5a3119'; roundRect(x, i * 128 + 14, 22, 100, h - 44, 8); x.fill(); x.strokeStyle = '#7e4b2e'; x.lineWidth = 5; x.stroke(); }
  }, [10, 1]),
  wood: () => canvasTex('wood', 512, 512, (x, w, h) => {
    x.fillStyle = '#8a5230'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(${60 + (i % 3) * 15},28,10,${0.12 + (i % 4) * 0.04})`; x.lineWidth = 1 + (i % 3); x.beginPath(); const y = i * 7.3; x.moveTo(0, y); for (let X = 0; X <= w; X += 32) x.lineTo(X, y + Math.sin(X * 0.02 + i) * 5); x.stroke(); }
  }, [2, 2]),
  felt: () => canvasTex('felt', 512, 512, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2); g.addColorStop(0, '#2f8a5c'); g.addColorStop(1, '#1f6a45');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.035)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.strokeStyle = '#e9c46a'; x.lineWidth = 6; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 34, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 2; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 46, 0, Math.PI * 2); x.stroke();
  }),
  stripes: (a, b, n = 10) => canvasTex('stripes' + a + b + n, 256, 64, (x, w, h) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * w / n, 0, w / n + 1, h); } }),
  night: () => canvasTex('night', 512, 640, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1240'); g.addColorStop(0.7, '#2a2a6e'); g.addColorStop(1, '#5a3a7a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`; const s = Math.random() < 0.1 ? 3 : 1.6; x.fillRect(Math.random() * w, Math.random() * h * 0.75, s, s); }
    x.fillStyle = '#fff6d8'; x.shadowColor = '#fff3c0'; x.shadowBlur = 40; x.beginPath(); x.arc(w * 0.68, h * 0.26, 62, 0, Math.PI * 2); x.fill(); x.shadowBlur = 0;
    x.fillStyle = 'rgba(200,190,160,.35)'; x.beginPath(); x.arc(w * 0.66, h * 0.24, 12, 0, 7); x.arc(w * 0.71, h * 0.29, 8, 0, 7); x.fill();
    // skyline
    x.fillStyle = '#120f2e';
    let X = 0; while (X < w) { const bw = 30 + Math.random() * 50, bh = 60 + Math.random() * 150; x.fillRect(X, h - bh, bw, bh); for (let wy = h - bh + 12; wy < h - 10; wy += 18) for (let wx = X + 6; wx < X + bw - 8; wx += 14) if (Math.random() < 0.35) { x.fillStyle = '#ffd56b'; x.fillRect(wx, wy, 6, 8); x.fillStyle = '#120f2e'; } X += bw + 4; }
  }),
  poster: (kind) => canvasTex('poster' + kind, 256, 320, (x, w, h) => {
    if (kind === 0) { // a sunset
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ff7e5f'); g.addColorStop(1, '#feb47b'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffe29a'; x.beginPath(); x.arc(w / 2, h * 0.62, 60, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#6a3d7a'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * .72); x.lineTo(w * .35, h * .55); x.lineTo(w * .6, h * .72); x.lineTo(w * .8, h * .6); x.lineTo(w, h * .7); x.lineTo(w, h); x.fill();
    } else if (kind === 1) { // GAME NIGHT
      x.fillStyle = '#1d1a2e'; x.fillRect(0, 0, w, h);
      ['#ffd23f', '#ff5d8f', '#2ec4b6', '#4d7cff'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(40 + i * 58, 70 + (i % 2) * 30, 26, 0, Math.PI * 2); x.fill(); });
      x.fillStyle = '#fff'; x.font = '900 58px system-ui'; x.textAlign = 'center'; x.fillText('GAME', w / 2, 200); x.fillStyle = '#ffd23f'; x.fillText('NIGHT', w / 2, 260);
    } else { // a cat
      x.fillStyle = '#9fd8cb'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#ff9f43'; x.beginPath(); x.ellipse(w / 2, h * 0.62, 70, 80, 0, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(w / 2, h * 0.36, 56, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.moveTo(w / 2 - 50, h * .3); x.lineTo(w / 2 - 36, h * .16); x.lineTo(w / 2 - 14, h * .27); x.fill(); x.beginPath(); x.moveTo(w / 2 + 50, h * .3); x.lineTo(w / 2 + 36, h * .16); x.lineTo(w / 2 + 14, h * .27); x.fill();
      x.fillStyle = '#1d1a2e'; x.beginPath(); x.arc(w / 2 - 20, h * .35, 6, 0, 7); x.arc(w / 2 + 20, h * .35, 6, 0, 7); x.fill();
    }
  }),
  glow: () => canvasTex('glow', 128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,230,180,1)'); g.addColorStop(0.25, 'rgba(255,200,120,.55)'); g.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }),
  sign: (cat) => canvasTex('sign:' + cat.id, 512, 256, (x, w, h) => {
    const col = CAT_COLORS[cat.id] || '#ff9f43';
    x.fillStyle = '#fffdf7'; roundRect(x, 0, 0, w, h, 30); x.fill();
    x.fillStyle = col; roundRect(x, 14, 14, w - 28, h - 28, 22); x.fill();
    x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '800 30px "Bricolage Grotesque", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText("WHO'S ON YOUR HEAD?", w / 2, 62);
    x.fillStyle = '#fff'; const { lines, size } = fitText(x, `${cat.emoji} ${cat.name}`, w - 70, 2, 64, 30); x.font = `900 ${size}px "Bricolage Grotesque", system-ui`;
    lines.forEach((l, i) => x.fillText(l, w / 2, 150 + (i - (lines.length - 1) / 2) * size));
  }),
  place: (name, color, sub) => canvasTex('place:' + name + color + sub, 512, 200, (x, w, h) => {
    x.fillStyle = '#fffdf7'; roundRect(x, 0, 0, w, h, 24); x.fill();
    x.fillStyle = color; roundRect(x, 0, 0, w, 34, 16); x.fill(); x.fillRect(0, 18, w, 16);
    x.fillStyle = '#1d1a2e'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const { size } = fitText(x, name, w - 60, 1, 76, 36); x.font = `900 ${size}px "Bricolage Grotesque", system-ui`; x.fillText(name, w / 2, 100);
    x.fillStyle = sub.startsWith('✓') ? '#1f9d55' : '#6b6280'; x.font = '800 32px "Bricolage Grotesque", system-ui'; x.fillText(sub, w / 2, 166);
  }),
  cross: () => canvasTex('cross', 128, 128, (x, w) => { x.fillStyle = '#e5484d'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); x.moveTo(40, 40); x.lineTo(88, 88); x.moveTo(88, 40); x.lineTo(40, 88); x.stroke(); }),
};

// ---------- the forehead card on its headband ----------
const CARD_W = 1.5, CARD_H = 2.1, CARD_D = 0.06; // in head units (the head is a unit sphere)
function makeCard(cat) {
  const g = new THREE.Group();
  const shape = roundedShape(CARD_W, CARD_H, 0.22);
  const edge = new THREE.ExtrudeGeometry(shape, { depth: CARD_D, bevelEnabled: false, curveSegments: 6 });
  edge.translate(0, 0, -CARD_D / 2);
  const body = inkMat(edge, K.toon(0xfffdf7), 0.035); g.add(body);
  const faceGeo = fitUV(new THREE.ShapeGeometry(roundedShape(CARD_W - 0.04, CARD_H - 0.04, 0.2), 6), CARD_W - 0.04, CARD_H - 0.04);
  const front = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: cardBack(cat) })); front.position.z = CARD_D / 2 + 0.003;
  const back = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: cardBack(cat) })); back.rotation.y = Math.PI; back.position.z = -CARD_D / 2 - 0.003;
  g.add(front, back);
  g.userData = { front, back, key: null };
  return g;
}
function setFace(card, map, key) { if (card.userData.key === key) return; card.userData.key = key; card.userData.front.material.map = map; card.userData.front.material.needsUpdate = true; }
function makeHeadband(color, cat) {
  const g = new THREE.Group();
  // the band: a soft elastic ring round the forehead, with a stripe
  const band = ink(new THREE.TorusGeometry(1.01, 0.085, 12, 56), new THREE.Color(color).multiplyScalar(0.55).getHex(), 0.18);
  band.rotation.x = Math.PI / 2 - 0.22; band.position.y = 0.42; g.add(band);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(1.035, 0.03, 8, 56), K.toon(0xfffdf7)); stripe.rotation.copy(band.rotation); stripe.position.copy(band.position); g.add(stripe);
  // the clip at the front, and the card standing up out of it
  const clip = ink(new THREE.BoxGeometry(0.42, 0.3, 0.16), 0x2b2b33, 0.12); clip.position.set(0, 0.62, 0.98); clip.rotation.x = -0.2; g.add(clip);
  const card = makeCard(cat);
  card.position.set(0, 0.62 + CARD_H * 0.68, 1.04); card.rotation.x = -0.12;
  g.add(card);
  g.userData = { card };
  return g;
}

// ---------- furniture and props ----------
function makeChair(color) {
  const g = new THREE.Group();
  const woodM = toonMap(T.wood(), 0xb07a52);
  const leg = new THREE.CylinderGeometry(0.06, 0.045, 0.92, 10);
  for (const [lx, lz] of [[-0.5, 0.38], [0.5, 0.38], [-0.5, -0.62], [0.5, -0.62]]) g.add(at(inkMat(leg, woodM, 0.12), lx, 0.46, lz));
  const seat = inkMat(new THREE.BoxGeometry(1.24, 0.12, 1.14), woodM, 0.04); g.add(at(seat, 0, 0.92, -0.12));
  const pad = ink(new THREE.CylinderGeometry(0.55, 0.58, 0.1, 28).scale(1, 1, 0.92), new THREE.Color(color).multiplyScalar(0.85).getHex(), 0.05); g.add(at(pad, 0, 1.0, -0.12));
  // back: two posts and a curved top rail with a slat
  for (const sx of [-0.52, 0.52]) g.add(at(inkMat(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 10), woodM, 0.12), sx, 1.6, -0.66));
  const rail = inkMat(new THREE.TorusGeometry(0.62, 0.09, 10, 24, Math.PI), woodM, 0.08); rail.position.set(0, 2.08, -0.66); rail.scale.set(0.86, 0.38, 1); g.add(rail);
  const slat = inkMat(new THREE.BoxGeometry(0.95, 0.42, 0.08), woodM, 0.06); g.add(at(slat, 0, 1.68, -0.66));
  return g;
}
function makeHourglass() {
  const g = new THREE.Group();
  const woodM = toonMap(T.wood(), 0xd49a62);
  const cap = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 24);
  g.add(at(inkMat(cap, woodM, 0.06), 0, 0.05, 0), at(inkMat(cap, woodM, 0.06), 0, 1.25, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(at(inkMat(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), woodM, 0.15), Math.cos(a) * 0.34, 0.65, Math.sin(a) * 0.34)); }
  const glassM = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.42, depthWrite: false });
  const bulb = new THREE.SphereGeometry(0.29, 22, 16).scale(1, 1.15, 1);
  const edgeM = new THREE.MeshBasicMaterial({ color: 0x1d1a2e, side: THREE.BackSide });
  void edgeM;
  for (const y of [0.37, 0.93]) { g.add(at(new THREE.Mesh(bulb, glassM), 0, y, 0)); const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.22), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); shine.position.set(-0.14, y + 0.04, 0.24); shine.rotation.z = -0.3; g.add(shine); }
  const sandM = new THREE.MeshBasicMaterial({ color: 0xffc94a });
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 18), sandM); top.rotation.x = Math.PI; top.position.y = 0.92; g.add(top);
  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.3, 18), sandM); bottom.position.y = 0.26; g.add(bottom);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), sandM); stream.position.y = 0.6; g.add(stream);
  g.userData = { top, bottom, stream };
  return g;
}
function makePopcorn() {
  const g = new THREE.Group();
  const bucket = inkMat(new THREE.CylinderGeometry(0.42, 0.3, 0.7, 24, 1, true), toonMap(T.stripes('#e5484d', '#fffdf7', 12), 0xffffff, { side: THREE.DoubleSide }), 0.05);
  g.add(at(bucket, 0, 0.35, 0));
  const popM = K.toon(0xfff1c4), kernels = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.085, 0), popM, 46);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39, r = 0.36 * Math.sqrt((i % 23) / 23), y = 0.68 + (i < 23 ? 0 : 0.09) + Math.sin(i) * 0.03;
    q.setFromEuler(e.set(i, i * 2, i * 3)); m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, new THREE.Vector3(1, 0.85 + (i % 3) * 0.12, 1));
    kernels.setMatrixAt(i, m);
  }
  kernels.castShadow = true; g.add(kernels);
  return g;
}
function makeChips() {
  const g = new THREE.Group();
  const bowl = inkMat(new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x4d7cff, gradientMap: K.gradient, side: THREE.DoubleSide }), 0.04);
  bowl.position.y = 0.42; g.add(bowl);
  const chipM = K.toon(0xf0a63a), chips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 6).scale(1, 0.18, 0.8), chipM, 22);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 22; i++) { const a = i * 2.2, r = 0.34 * Math.sqrt(i / 22); q.setFromEuler(e.set(Math.sin(i) * 0.9, i, Math.cos(i * 1.3) * 0.7)); m.compose(new THREE.Vector3(Math.cos(a) * r, 0.36 + (i % 4) * 0.025, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1)); chips.setMatrixAt(i, m); }
  g.add(chips);
  return g;
}
function makeCup(color) {
  const g = new THREE.Group();
  g.add(at(ink(new THREE.CylinderGeometry(0.2, 0.15, 0.5, 18), color, 0.06), 0, 0.25, 0));
  g.add(at(ink(new THREE.CylinderGeometry(0.215, 0.215, 0.05, 18), 0xfffdf7, 0.08), 0, 0.52, 0));
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), toonMap(T.stripes('#ffffff', '#e5484d', 8))); straw.position.set(0.05, 0.78, 0); straw.rotation.z = -0.25; g.add(straw);
  g.add(at(ink(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 22), 0xe9c46a, 0.06), 0, 0.01, 0)); // coaster
  return g;
}
function makePlaceCard() {
  // a little tent card: two leaves leaning together, a name on each
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.9, 0.36);
  const mat = new THREE.MeshBasicMaterial({ map: null, side: THREE.DoubleSide });
  const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat);
  a.position.set(0, 0.17, 0.07); a.rotation.x = -0.38; b.position.set(0, 0.17, -0.07); b.rotation.x = 0.38; b.rotation.y = Math.PI;
  g.add(a, b); g.userData = { mat, key: null };
  return g;
}
function makeHands(color) {
  // Your own two white cartoon gloves resting on the edge of the table (first person), with sleeves
  const g = new THREE.Group();
  const white = 0xfafafa;
  [-1, 1].forEach(s => {
    const h = new THREE.Group();
    h.add(ink(new THREE.SphereGeometry(0.26, 20, 14).scale(1, 0.62, 1.15), white, 0.07));
    for (let f = 0; f < 3; f++) h.add(at(ink(new THREE.CapsuleGeometry(0.07, 0.16, 4, 10).rotateX(Math.PI / 2), white, 0.1), -s * 0.02 + (f - 1) * 0.13, -0.03, 0.27));
    h.add(at(ink(new THREE.CapsuleGeometry(0.07, 0.12, 4, 10).rotateZ(Math.PI / 2), white, 0.1), s * -0.27, 0, 0.06));
    h.add(at(ink(new THREE.TorusGeometry(0.2, 0.07, 10, 20), white, 0.08), 0, 0, -0.26));
    const sleeve = ink(new THREE.CapsuleGeometry(0.17, 0.9, 6, 14).rotateX(Math.PI / 2), color, 0.05); sleeve.position.set(0, 0.02, -0.82); h.add(sleeve);
    h.position.set(s * 1.25, 0, 0.1); h.rotation.y = -s * 0.32;
    h.userData.side = s;
    g.add(h);
  });
  return g;
}

// ---------- the room ----------
let S = null;
function stop() { if (!S) return; cancelAnimationFrame(S.raf); S.ro.disconnect(); S.renderer.dispose(); S.wrap.remove(); S = null; }

function build(host) {
  K = A.stage3d;
  const low = A.gfx.low;
  const wrap = document.createElement('div');
  wrap.className = 'w3';
  wrap.innerHTML = '<canvas></canvas><div class="w3-labels"></div><div class="w3-vignette"></div>';
  host.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: A.gfx.aa() });
  renderer.setPixelRatio(A.gfx.ratio(2));
  renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  A.gfx.onChange(l => { try { renderer.setPixelRatio(A.gfx.ratio(2)); renderer.shadowMap.enabled = !l; } catch {} });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1026);
  scene.fog = new THREE.Fog(0x1a1026, 16, 30);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);
  // Light like the main stage (so the characters look like themselves), warmed by the lamp, with a cool rim from the window
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x4a3560, 1.35));
  const key = new THREE.DirectionalLight(0xffe2b8, 1.7); key.position.set(2.5, 11, 3);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -7; key.shadow.camera.right = key.shadow.camera.top = 7; key.shadow.bias = -0.0008; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.15); rim.position.set(-2, 5, -10); scene.add(rim);
  const lampLight = new THREE.PointLight(0xffb866, 30, 12, 1.6); lampLight.position.set(0, 6.2, 0); scene.add(lampLight);
  const fill = new THREE.PointLight(0xff8fb0, 8, 14, 1.8); fill.position.set(-7, 3, -5); scene.add(fill);

  // Floor, rug
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), toonMap(T.planks(), 0xffffff)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(5.6, 72), toonMap(T.rug())); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.012; rug.receiveShadow = true; scene.add(rug);
  if (!low) { const fr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 5), K.toon(0xf3e2c0), 120); const m = new THREE.Matrix4(); for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; m.makeRotationY(-a).premultiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 5.72, 0.015, Math.sin(a) * 5.72)); m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); fr.setMatrixAt(i, m); } scene.add(fr); }

  // Walls: a curved room behind everyone, wallpaper over wood panelling, a rail and a skirting board
  const ROOM = 11.5, arc = Math.PI * 2, a0 = 0; // all the way round (the daily view looks back the other way)
  const wallGeo = (h, y) => { const geo = new THREE.CylinderGeometry(ROOM, ROOM, h, 96, 1, true, a0, arc); geo.translate(0, y, 0); return geo; };
  scene.add(new THREE.Mesh(wallGeo(7.5, 6.25), toonMap(T.wallpaper(), 0xffffff, { side: THREE.BackSide })));
  scene.add(new THREE.Mesh(wallGeo(2.5, 1.25), toonMap(T.panel(), 0xffffff, { side: THREE.BackSide })));
  // the chair rail and skirting board: thin bands just in front of the wall
  const band = (h, y, inset, color) => { const geo = new THREE.CylinderGeometry(ROOM - inset, ROOM - inset, h, 96, 1, true, a0, arc); geo.translate(0, y, 0); scene.add(new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color, gradientMap: K.gradient, side: THREE.BackSide }))); };
  band(0.22, 2.55, 0.08, 0x4a2814); band(0.3, 0.15, 0.06, 0x3a1f10);
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(ROOM, 64), K.toon(0x241634)); ceiling.rotation.x = Math.PI / 2; ceiling.position.y = 10; scene.add(ceiling);
  const onWall = (o, ang, y, inset = 0.12) => { o.position.set(Math.cos(ang) * (ROOM - inset), y, Math.sin(ang) * (ROOM - inset)); o.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang)); scene.add(o); return o; };
  const BACK = -Math.PI / 2; // straight behind the table, opposite the camera

  // The window: night sky and the moon, a chunky frame, curtains
  const win = new THREE.Group();
  win.add(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.9), new THREE.MeshBasicMaterial({ map: T.night() })));
  const frameM = K.toon(0xf3e2c0);
  for (const [w, h, x, y] of [[3.6, 0.22, 0, 2.05], [3.6, 0.32, 0, -2.0], [0.22, 4.2, -1.7, 0], [0.22, 4.2, 1.7, 0], [3.2, 0.1, 0, 0.2], [0.1, 3.9, 0, 0]]) win.add(at(inkMat(new THREE.BoxGeometry(w, h, 0.16), frameM, 0.04), x, y, 0.08));
  const sill = inkMat(new THREE.BoxGeometry(4.0, 0.16, 0.6), frameM, 0.04); win.add(at(sill, 0, -2.2, 0.25));
  const curtainGeo = (() => { const geo = new THREE.PlaneGeometry(1.5, 5.0, 24, 1); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.09); geo.computeVertexNormals(); return geo; })();
  const curtM = new THREE.MeshToonMaterial({ color: 0xc8553d, gradientMap: K.gradient, side: THREE.DoubleSide });
  win.add(at(new THREE.Mesh(curtainGeo, curtM), -2.25, -0.1, 0.35), at(new THREE.Mesh(curtainGeo, curtM), 2.25, -0.1, 0.35));
  win.add(at(inkMat(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 10).rotateZ(Math.PI / 2), K.toon(0xd4a24c), 0.15), 0, 2.55, 0.4));
  onWall(win, BACK, 5.3, 0.25);
  // Pictures on the wall either side
  [[BACK - 0.62, 5.6, 0], [BACK + 0.6, 5.9, 1], [BACK + 0.92, 5.1, 2]].forEach(([ang, y, k]) => {
    const p = new THREE.Group();
    p.add(inkMat(new THREE.BoxGeometry(1.7, 2.1, 0.12), K.toon(k === 1 ? 0x1d1a2e : 0xd4a24c), 0.03));
    p.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.8), new THREE.MeshBasicMaterial({ map: T.poster(k) })), 0, 0, 0.07));
    p.rotation.z = (k - 1) * 0.04;
    onWall(p, ang, y, 0.2);
  });
  // A shelf of board games and a plant
  const shelf = new THREE.Group();
  shelf.add(at(inkMat(new THREE.BoxGeometry(3.4, 0.14, 0.6), toonMap(T.wood(), 0xb07a52), 0.03), 0, 0, 0));
  const boxColors = [0xff5d8f, 0x2ec4b6, 0xffd23f, 0x4d7cff, 0xff8c42];
  let bx = -1.45;
  boxColors.forEach((c, i) => { const w = 0.38 + (i % 2) * 0.12, h = 0.5 + (i % 3) * 0.14; shelf.add(at(ink(new THREE.BoxGeometry(w, h, 0.5), c, 0.04), bx + w / 2, h / 2 + 0.07, 0)); bx += w + 0.06; });
  const pot = ink(new THREE.CylinderGeometry(0.22, 0.17, 0.36, 16), 0xc8553d, 0.07); shelf.add(at(pot, 1.25, 0.25, 0));
  for (let i = 0; i < 6; i++) { const leaf = ink(new THREE.SphereGeometry(0.18, 10, 8).scale(0.55, 1.4, 0.3), 0x3aa56a, 0.08); leaf.position.set(1.25 + Math.cos(i) * 0.12, 0.62 + (i % 3) * 0.08, Math.sin(i) * 0.12); leaf.rotation.z = Math.cos(i * 1.7) * 0.7; leaf.rotation.x = Math.sin(i * 1.3) * 0.5; shelf.add(leaf); }
  onWall(shelf, BACK - 1.0, 3.6, 0.45);
  // Behind your seat (seen in a daily): a tall bookcase full of games and books, and a round mirror
  const FRONT = Math.PI / 2;
  const bookcase = new THREE.Group();
  const caseM = toonMap(T.wood(), 0x9a6238);
  // a hollow case: back, sides, top (the shelves come next), so the books stand inside it
  bookcase.add(at(inkMat(new THREE.BoxGeometry(3.2, 4.6, 0.08), caseM, 0.02), 0, 2.3, -0.31));
  for (const sx of [-1.56, 1.56]) bookcase.add(at(inkMat(new THREE.BoxGeometry(0.12, 4.6, 0.7), caseM, 0.03), sx, 2.3, 0));
  bookcase.add(at(inkMat(new THREE.BoxGeometry(3.3, 0.14, 0.76), caseM, 0.03), 0, 4.62, 0));
  const spineCols = [0xff5d8f, 0x2ec4b6, 0xffd23f, 0x4d7cff, 0xff8c42, 0xa77cff, 0xe5484d, 0x3aa56a];
  for (let r = 0; r < 4; r++) {
    bookcase.add(at(inkMat(new THREE.BoxGeometry(3.0, 0.08, 0.6), caseM, 0.04), 0, 0.5 + r * 1.08, 0.08));
    let bx2 = -1.35;
    for (let b = 0; bx2 < 1.3; b++) { const bw = 0.14 + ((r * 5 + b * 3) % 4) * 0.05, bh = 0.6 + ((r * 3 + b * 7) % 5) * 0.07; const book = ink(new THREE.BoxGeometry(bw, bh, 0.46), spineCols[(r * 3 + b) % spineCols.length], 0.05); book.position.set(bx2 + bw / 2, 0.55 + r * 1.08 + bh / 2, -0.02); if (b % 7 === 5) book.rotation.z = 0.25; bookcase.add(book); bx2 += bw + 0.02; }
  }
  onWall(bookcase, FRONT - 0.45, 0, 0.5);
  const mirror = new THREE.Group();
  mirror.add(ink(new THREE.TorusGeometry(0.95, 0.12, 12, 40), 0xd4a24c, 0.08));
  mirror.add(new THREE.Mesh(new THREE.CircleGeometry(0.92, 40), new THREE.MeshBasicMaterial({ color: 0x9fb8d8 })));
  mirror.add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })), -0.3, 0.15, 0.01));
  onWall(mirror, FRONT + 0.4, 5.2, 0.2);
  // A floor lamp off to the side, glowing
  const fl = new THREE.Group();
  fl.add(at(ink(new THREE.CylinderGeometry(0.4, 0.45, 0.1, 20), 0x2b2b33, 0.06), 0, 0.05, 0));
  fl.add(at(ink(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 8), 0x2b2b33, 0.2), 0, 2.65, 0));
  fl.add(at(ink(new THREE.CylinderGeometry(0.5, 0.85, 0.9, 24, 1, true), 0xfff0c8, 0.04), 0, 5.4, 0));
  onWall(fl, BACK + 1.35, 0, 1.6);
  // String lights draped along the wall
  const bulbs = new THREE.Group(), glowMat = new THREE.SpriteMaterial({ map: T.glow(), color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const nB = low ? 40 : 96, from = 0, to = Math.PI * 2;
  const wirePts = [];
  for (let i = 0; i <= nB; i++) {
    const u = i / nB, ang = from + (to - from) * u, sag = Math.abs(Math.sin(u * Math.PI * 9)) * -0.55;
    const pos = new THREE.Vector3(Math.cos(ang) * (ROOM - 0.3), 8.6 + sag, Math.sin(ang) * (ROOM - 0.3));
    wirePts.push(pos.clone().add(new THREE.Vector3(0, 0.08, 0)));
    const c = [0xffd23f, 0xff7ac6, 0x6ee7ff, 0x9dff8a, 0xffa04d][i % 5];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8).scale(1, 1.3, 1), new THREE.MeshBasicMaterial({ color: c })); b.position.copy(pos); bulbs.add(b);
    if (!low) { const s = new THREE.Sprite(glowMat.clone()); s.material.color.set(c); s.position.copy(pos); s.scale.setScalar(0.9); bulbs.add(s); }
  }
  bulbs.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 200, 0.018, 5), new THREE.MeshBasicMaterial({ color: 0x1d1a2e })));
  scene.add(bulbs);

  // The hanging lamp over the table: a dome shade, a glowing bulb, a soft halo
  const lamp = new THREE.Group();
  lamp.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4), new THREE.MeshBasicMaterial({ color: 0x111111 })), 0, 2.2, 0));
  const shadeGeo = new THREE.SphereGeometry(1.05, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
  lamp.add(inkMat(shadeGeo, new THREE.MeshToonMaterial({ color: 0xff9f43, gradientMap: K.gradient, side: THREE.DoubleSide }), 0.03));
  lamp.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })), 0, 0.1, 0));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 })); halo.scale.setScalar(4.2); halo.position.y = -0.1; lamp.add(halo);
  lamp.position.y = 6.8; scene.add(lamp);

  // The table: a chunky round wooden top with a felt inlay and gold trim, on a turned pedestal
  const woodM = toonMap(T.wood(), 0xc58a5a);
  const top = inkMat(new THREE.CylinderGeometry(R_TABLE, R_TABLE, 0.2, 72), woodM, 0.02); top.position.y = TABLE_Y - 0.1; scene.add(top);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R_TABLE, 0.1, 10, 72), woodM); lip.rotation.x = Math.PI / 2; lip.position.y = TABLE_Y - 0.02; lip.castShadow = true; scene.add(lip);
  const felt = new THREE.Mesh(new THREE.CircleGeometry(R_TABLE - 0.32, 72), toonMap(T.felt())); felt.rotation.x = -Math.PI / 2; felt.position.y = TABLE_Y + 0.003; felt.receiveShadow = true; scene.add(felt);
  const apron = inkMat(new THREE.CylinderGeometry(R_TABLE - 0.2, R_TABLE - 0.35, 0.3, 64, 1, true), toonMap(T.wood(), 0x8a5230, { side: THREE.DoubleSide }), 0.02); apron.position.y = TABLE_Y - 0.35; scene.add(apron);
  const post = inkMat(new THREE.LatheGeometry([[0, 0], [0.9, 0], [0.95, 0.08], [0.55, 0.22], [0.32, 0.4], [0.24, 0.65], [0.3, 0.8], [0.22, 0.95], [0.26, 1.05], [0.4, 1.15], [0, 1.15]].map(([x, y]) => new THREE.Vector2(x, y)), 28), woodM, 0.03);
  post.scale.y = (TABLE_Y - 0.2) / 1.15; scene.add(post);
  // On the table
  const hourglass = makeHourglass(); hourglass.position.set(1.4, TABLE_Y, 0.55); hourglass.scale.setScalar(0.85); scene.add(hourglass);
  const signG = new THREE.Group(); const signMat = new THREE.MeshBasicMaterial({ map: null, side: THREE.DoubleSide });
  const leafG = new THREE.PlaneGeometry(1.5, 0.75); const l1 = new THREE.Mesh(leafG, signMat), l2 = new THREE.Mesh(leafG, signMat);
  l1.position.set(0, 0.35, 0.12); l1.rotation.x = -0.32; l2.position.set(0, 0.35, -0.12); l2.rotation.x = 0.32; l2.rotation.y = Math.PI;
  signG.add(l1, l2); signG.position.set(-0.95, TABLE_Y, 0.95); signG.rotation.y = 0.35; signG.scale.setScalar(0.72); scene.add(signG);
  const popcorn = makePopcorn(); popcorn.position.set(-1.1, TABLE_Y, -0.55); popcorn.scale.setScalar(0.62); scene.add(popcorn);
  const chips = makeChips(); chips.position.set(1.0, TABLE_Y, -0.75); chips.scale.setScalar(0.6); scene.add(chips);
  // A deck and a few cards spread on the felt
  const deck = new THREE.Group();
  const backT = cardBack({ id: 'games' });
  for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.7), [K.toon(0xfffdf7), K.toon(0xfffdf7), new THREE.MeshBasicMaterial({ map: backT }), K.toon(0xfffdf7), K.toon(0xfffdf7), K.toon(0xfffdf7)]); c.position.y = i * 0.014; c.rotation.y = Math.sin(i * 7) * 0.06; c.castShadow = true; deck.add(c); }
  deck.position.set(0.25, TABLE_Y + 0.008, 0.95); deck.rotation.y = 0.4; scene.add(deck);
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.7), [K.toon(0xfffdf7), K.toon(0xfffdf7), new THREE.MeshBasicMaterial({ map: backT }), K.toon(0xfffdf7), K.toon(0xfffdf7), K.toon(0xfffdf7)]); c.position.set(-0.9 + i * 0.22, TABLE_Y + 0.008 + i * 0.013, 0.75 + i * 0.05); c.rotation.y = -0.5 + i * 0.35; scene.add(c); }

  const ro = new ResizeObserver(() => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(wrap);
  // Confetti for a right guess
  const CONF = 140, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  const confCols = [0xffd23f, 0xff5d8f, 0x2ec4b6, 0x4d7cff, 0x9dff8a, 0xffffff].map(c => new THREE.Color(c));
  for (let i = 0; i < CONF; i++) conf.setColorAt(i, confCols[i % confCols.length]);
  conf.count = 0; conf.frustumCulled = false; scene.add(conf);
  // Your view: your hands on the table, and your card peeking down from the top
  const hands = new THREE.Group(); scene.add(hands);
  const peek = new THREE.Group(); camera.add(peek); scene.add(camera);
  const cross = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.cross(), transparent: true, depthTest: false })); cross.scale.setScalar(0.6); cross.visible = false; scene.add(cross);
  return { wrap, renderer, scene, camera, ro, seats: new Map(), hourglass, signMat, signKey: null, lampLight, halo, conf, confParts: [], hands, handsKey: null, peek, peekCard: null, peekKey: null, cross, crossAt: -9, crossSize: 0.5, crossPos: new THREE.Vector3(), view: null, raf: 0, yaw: 0, gotSeen: new Set(), wrongSeen: new Set(), myRevealAt: -9 };
}

function seatFor(p, cat) {
  let s = S.seats.get(p.id);
  const lookKey = JSON.stringify(p.look) + p.color + (cat ? cat.id : '');
  if (s && s.lookKey === lookKey) return s;
  if (s) { S.scene.remove(s.group); S.scene.remove(s.extras); s.label.remove(); }
  s = { group: new THREE.Group(), extras: new THREE.Group(), label: document.createElement('div'), lookKey, yaw: 0, shakeAt: -9 };
  s.group.add(makeChair(new THREE.Color(p.color).getHex()));
  if (K.makeNoodle) {
    try {
      s.who = K.makeNoodle(p.color, p.look); s.who.userData.sitting = true; s.who.position.set(0, SEAT_Y, CHAR_Z); s.group.add(s.who);
      s.who.traverse(m => { if (m.isMesh) m.castShadow = true; });
      // The headband sits on the head; scale it back so it doesn't follow the head's squash
      const head = s.who.userData.head;
      s.band = makeHeadband(p.color, cat);
      head.add(s.band);
      s.card = s.band.userData.card;
      s.card.scale.set(0.98 / head.scale.x, 0.98 / head.scale.y, 0.98 / head.scale.z); // the same size card on every head shape
    } catch (e) { console.warn(e); }
  }
  s.cup = makeCup(new THREE.Color(p.color).getHex()); s.extras.add(s.cup);
  s.place = makePlaceCard(); s.extras.add(s.place);
  S.scene.add(s.group, s.extras);
  s.label.className = 'w3-label'; S.wrap.querySelector('.w3-labels').appendChild(s.label);
  S.seats.set(p.id, s);
  return s;
}

// Rest the forearms on the table (the seated pose puts the hands on the knees, under the table)
function armsOnTable(who) {
  const u = who.userData; if (!u.arms || !u.hands) return;
  const S0 = K.NOODLE_SCALE, toModelY = wy => (wy - SEAT_Y) / S0 + u.bodyHipY;
  const reach = (R_SEAT - CHAR_Z - R_TABLE + 0.08) / S0, y = toModelY(TABLE_Y + 0.1);
  [-1, 1].forEach((s, i) => {
    const sh = u.shoulder;
    u.arms[i].userData.set([[s * sh[0], sh[1], 0], [s * (sh[0] + 0.25), (sh[1] + y) / 2 - 0.1, reach * 0.45], [s * 0.32, y, reach]]);
    u.hands[i].position.set(s * 0.32, y + 0.02, reach + 0.03); u.hands[i].rotation.set(-0.3, 0, s * 0.5);
  });
}

const v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
function frame() {
  S.raf = requestAnimationFrame(frame);
  const v = S.view; if (!v) return;
  const t = performance.now() / 1000, now = A.serverNow();
  const ps = v.players, n = ps.length, mine = Math.max(0, ps.findIndex(p => p.id === v.me)), solo = n === 1;
  const cat = v.category;
  if (cat && S.signKey !== cat.id) { S.signKey = cat.id; S.signMat.map = T.sign(cat); S.signMat.needsUpdate = true; }
  // The hourglass runs with the round's clock; the lamp breathes a little
  const hg = S.hourglass.userData, left = v.deadline > v.startAt ? Math.max(0, Math.min(1, (v.deadline - now) / (v.deadline - v.startAt))) : 1;
  hg.top.scale.set(Math.cbrt(left) || 0.001, left || 0.001, Math.cbrt(left) || 0.001); hg.top.position.y = 0.78 + 0.15 * left;
  hg.bottom.scale.set(Math.cbrt(1 - left) || 0.001, (1 - left) || 0.001, Math.cbrt(1 - left) || 0.001); hg.bottom.position.y = 0.12 + 0.15 * (1 - left);
  hg.stream.visible = left > 0 && left < 1 && !v.over;
  S.hourglass.rotation.y = t * 0.15;
  S.lampLight.intensity = 30 + Math.sin(t * 2.1) * 1.2;
  // Who's talking: everyone turns toward them (and so do you)
  let speakerPos = null;
  const seen = new Set();
  ps.forEach((p, i) => {
    const s = seatFor(p, cat); seen.add(p.id);
    const k = (i - mine + n) % n, m = n - 1;
    const isMe = p.id === v.me, firstPerson = isMe && !solo;
    // You sit at the front (the camera); everyone else in a curve across the far side
    const arcW = Math.min(2.6, Math.max(0.9, m * 0.55));
    const ang = k === 0 ? Math.PI / 2 : m === 1 ? Math.PI * 1.5 : Math.PI * 1.5 + ((k - 1) / (m - 1) - 0.5) * arcW;
    const x = Math.cos(ang) * R_SEAT, z = Math.sin(ang) * R_SEAT;
    s.group.position.set(x, 0, z); s.group.rotation.y = Math.atan2(-x, -z);
    s.group.visible = !firstPerson; // in first person you're the camera
    // the cup and the place card on the table in front of the seat
    const ex = Math.cos(ang), ez = Math.sin(ang), side = new THREE.Vector3(-ez, 0, ex);
    s.cup.position.set(ex * (R_TABLE - 0.42) + side.x * 0.62, TABLE_Y, ez * (R_TABLE - 0.42) + side.z * 0.62);
    s.place.position.set(ex * (R_TABLE - 0.5), TABLE_Y, ez * (R_TABLE - 0.5)); s.place.rotation.y = Math.atan2(-ex, -ez) + Math.PI;
    s.place.visible = !firstPerson;
    const st = v.status[p.id] || {};
    const sub = st.got ? `✓ got it ${st.place || ''}` : `${st.asked || 0} asked`;
    const pk = (isMe ? 'You' : p.name) + p.color + sub;
    if (s.place.userData.key !== pk) { s.place.userData.key = pk; s.place.userData.mat.map = T.place(isMe ? 'You' : p.name, p.color, sub); s.place.userData.mat.needsUpdate = true; }
    if (st.speaking && !isMe) speakerPos = s.group.position;
    // Events: a right guess (confetti), a wrong one (shake and a red ✗)
    if (st.gotAt && !S.gotSeen.has(p.id + st.gotAt)) { S.gotSeen.add(p.id + st.gotAt); if (now - st.gotAt < 4000) { if (firstPerson || (isMe && solo)) S.myRevealAt = t; burst(s, firstPerson); } }
    if (st.wrongAt && !S.wrongSeen.has(p.id + st.wrongAt)) { S.wrongSeen.add(p.id + st.wrongAt); if (now - st.wrongAt < 3000) { s.shakeAt = t; if (!firstPerson && s.who) { s.who.userData.head.getWorldPosition(S.crossPos); S.crossPos.y += 1.3; S.crossAt = t; } else if (firstPerson) { S.crossPos.set(-0.55, 2.62, R_SEAT + 0.75); S.crossAt = t; }
      S.crossSize = firstPerson ? 0.2 : 0.55; } }
    if (s.who && !firstPerson) {
      const u = s.who.userData;
      u.mood = st.got ? 'cheer' : st.slump ? 'slump' : null;
      if (st.hop && st.hop !== s.hopSeen) { s.hopSeen = st.hop; u.hopAt = t; }
      K.animateNoodle(s.who, t);
      if (!u.mood) armsOnTable(s.who);
      // turn a little toward whoever's talking
      let want = 0;
      if (S.speaker && S.speaker !== s.group.position) { v4.copy(S.speaker); s.group.worldToLocal(v4); want = Math.max(-0.6, Math.min(0.6, Math.atan2(v4.x, v4.z))); }
      s.yaw = lerp(s.yaw, want, 0.05); s.who.rotation.y = s.yaw;
      // the card: your own shows its back until you've got it; a wrong guess shakes it
      if (s.card) {
        const name = v.cards[p.id];
        if (isMe && !st.got && !v.over) setFace(s.card, cardBack(cat), 'back');
        else if (name) setFace(s.card, cardFront(name, cat, !!st.got), name + st.got);
        const sh = t - s.shakeAt; s.card.rotation.z = sh < 0.7 ? Math.sin(sh * 40) * 0.25 * (1 - sh / 0.7) : Math.sin(t * 1.3 + i) * 0.03;
      }
    }
    // Speech bubble over their head (yours sits at the bottom of the screen in first person)
    const w = S.wrap.clientWidth, h = S.wrap.clientHeight;
    // (beside their card, on the side toward the middle of the screen, so it never hides the card)
    let sx, sy, vis = true, bside = '';
    if (firstPerson) { sx = w / 2; sy = h * 0.72; s.label.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`; }
    else {
      const anchor = s.card || (s.who ? s.who.userData.head : s.group);
      anchor.getWorldPosition(v3); v3.project(S.camera); vis = v3.z < 1;
      const cx = (v3.x + 1) / 2 * w, cy = (1 - v3.y) / 2 * h;
      // half the card's width on screen
      v4.set(CARD_W / 2, 0, 0); if (s.card) { s.card.localToWorld(v4); v4.project(S.camera); } const half = s.card ? Math.abs((v4.x + 1) / 2 * w - cx) + 10 : 40;
      // on the outer side (away from the neighbours' cards); the one in the middle, or anyone at the very edge, above the card
      bside = Math.abs(cx - w / 2) < w * 0.1 ? 'top' : cx < w / 2 ? 'side-l' : 'side-r';
      if (bside === 'side-l' && cx - half < 230) bside = 'top';
      if (bside === 'side-r' && cx + half > w - 230) bside = 'top';
      if (bside === 'top') {
        v4.set(0, CARD_H / 2, 0); if (s.card) { s.card.localToWorld(v4); v4.project(S.camera); }
        sx = Math.max(130, Math.min(w - 130, cx)); sy = Math.max(118, s.card ? (1 - v4.y) / 2 * h - 6 : cy - 60);
        s.label.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
        bside = '';
      } else {
        sx = bside === 'side-r' ? cx + half : cx - half; sy = Math.max(110, Math.min(h - 140, cy));
        s.label.style.transform = `translate(${sx}px, ${sy}px) translate(${bside === 'side-r' ? '0' : '-100%'}, -50%)`;
      }
    }
    s.label.style.setProperty('--c', p.color);
    const revealing = firstPerson && t - S.myRevealAt < 4.2;
    const html = st.bubble && !revealing ? `<div class="w3-bubble ${st.bubbleKind || ''} ${firstPerson ? 'mine' : bside}">${st.bubble}</div>` : '';
    if (s.label.dataset.h !== html) { s.label.innerHTML = html; s.label.dataset.h = html; }
    s.label.style.display = vis && html ? 'block' : 'none';
  });
  for (const [id, s] of S.seats) if (!seen.has(id)) { S.scene.remove(s.group, s.extras); s.label.remove(); S.seats.delete(id); }
  S.speaker = speakerPos;

  // Your view
  const me = ps[mine], myStatus = (me && v.status[me.id]) || {};
  if (!solo) {
    // First person from your seat: lean toward whoever's talking, breathe a little
    // a closer look with few players, a wider one with a full table
    // (full screen with friends: wide enough that the whole table fits, even on a tall phone)
    const others = n - 1, aspect = S.camera.aspect || 1.6;
    let fov = others <= 1 ? 36 : others === 2 ? 44 : others <= 4 ? 50 : 56;
    // (full screen with friends: wide enough that the whole table fits; past a comfortable lens, step back instead)
    let back = 0;
    if (v.wide) {
      const hf = (others <= 2 ? 72 : others <= 4 ? 90 : 106) * Math.PI / 180;
      fov = 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI;
      if (fov > 64) { back = Math.min(5.5, (fov - 64) * 0.16); fov = Math.min(84, 64 + Math.max(0, fov - 64 - back / 0.16) * 0.5); }
    }
    if (Math.abs(S.camera.fov - fov) > 0.01) { S.camera.fov = fov; S.camera.updateProjectionMatrix(); }
    const eye = new THREE.Vector3(0, 3.55 + Math.max(0, others - 4) * 0.12 + back * 0.55, R_SEAT + 1.5 + Math.max(0, others - 4) * 0.35 + back);
    let wantYaw = 0;
    if (S.speaker && !v.wide) wantYaw = Math.max(-0.35, Math.min(0.35, Math.atan2(S.speaker.x, -(S.speaker.z - eye.z)) * 0.55));
    S.yaw = lerp(S.yaw, wantYaw, 0.03);
    S.camera.position.set(eye.x + Math.sin(t * 0.5) * 0.04, eye.y + Math.sin(t * 0.8) * 0.03, eye.z);
    if (v.wide) v4.set(0, 2.2 - back * 0.12, -0.6); // (the middle of the table, everyone around it)
    else v4.set(Math.sin(S.yaw) * 8, 2.0, eye.z - Math.cos(S.yaw) * 8);
    S.camera.lookAt(v4);
    // your hands on the table
    if (me && S.handsKey !== me.color) { S.handsKey = me.color; while (S.hands.children.length) S.hands.remove(S.hands.children[0]); S.hands.add(makeHands(new THREE.Color(me.color).getHex())); }
    S.hands.visible = true;
    S.hands.position.set(0, TABLE_Y + 0.12, R_TABLE - 1.15);
    S.hands.children[0] && S.hands.children[0].children.forEach((hnd, k) => {
      const tap = myStatus.speaking ? Math.max(0, Math.sin(t * 9 + k * 1.6)) * 0.06 : 0;
      hnd.position.y = Math.sin(t * 1.4 + k) * 0.012 + tap;
    });
    // your card, peeking down from the top of the screen; it comes down and flips when you get it
    if (!S.peekCard && cat) { S.peekCard = makeCard(cat); S.peekCard.scale.setScalar(0.22); S.peek.add(S.peekCard); }
    if (S.peekCard && me) {
      const name = v.cards[me.id], show = (myStatus.got || v.over) && name;
      const r = t - S.myRevealAt, down = r >= 0 && r < 4.2 ? easeIO(Math.min(1, r / 0.7)) * (1 - easeIO((r - 3.4) / 0.8)) : 0;
      // the back faces you while it's on your head; once it comes down it turns round to show the name
      S.peekCard.position.set(0, lerp(0.74, -0.02, down), -1.2);
      const turned = show ? (down > 0 ? easeIO((r - 0.5) / 0.6) : 1) : 0;
      S.peekCard.rotation.set(lerp(0.35, 0, down), Math.PI * (1 - turned) + 0, 0);
      setFace(S.peekCard, show ? cardFront(name, cat, !!myStatus.got) : cardBack(cat), show ? name + 'f' + myStatus.got : 'b');
      if (!show) S.peekCard.userData.back.material.map = cardBack(cat);
      const sh = t - (S.seats.get(me.id) || {}).shakeAt;
      S.peekCard.rotation.z = sh < 0.7 ? Math.sin(sh * 40) * 0.2 * (1 - sh / 0.7) : Math.sin(t * 1.1) * 0.02;
      S.peekCard.scale.setScalar(lerp(0.22, 0.36, down));
    }
  } else {
    // Playing alone: you, across the table, with the card on your head
    S.hands.visible = false;
    S.camera.position.set(-1.0 + Math.sin(t * 0.4) * 0.15, 4.4, -2.9);
    S.camera.lookAt(0, 2.6, R_SEAT);
  }
  // The red ✗ after a wrong guess
  const cr = t - S.crossAt; S.cross.visible = cr < 1.3; if (S.cross.visible) { S.cross.position.copy(S.crossPos); S.cross.position.y += cr * 0.4; S.cross.material.opacity = 1 - Math.max(0, (cr - 0.8) / 0.5); S.cross.scale.setScalar(S.crossSize * (cr < 0.15 ? cr / 0.15 * 1.3 : 1)); }
  tickConfetti(1 / 60);
  S.renderer.render(S.scene, S.camera);
}

// Confetti over someone who just got theirs
function burst(s, mine) {
  const origin = new THREE.Vector3();
  if (mine) origin.set(0, 3.4, R_SEAT - 1.2); else if (s.who) { s.who.userData.head.getWorldPosition(origin); origin.y += 1.2; }
  for (let i = 0; i < 70; i++) {
    S.confParts.push({ p: origin.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 4, 3 + Math.random() * 3.5, (Math.random() - 0.5) * 4), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), spin: (Math.random() - 0.5) * 12, life: 2.6 + Math.random() });
  }
  if (S.confParts.length > 140) S.confParts.splice(0, S.confParts.length - 140);
}
const cm = new THREE.Matrix4(), cq = new THREE.Quaternion();
function tickConfetti(dt) {
  const parts = S.confParts;
  for (const c of parts) { c.v.y -= 7 * dt; c.v.multiplyScalar(0.985); c.p.addScaledVector(c.v, dt); if (c.p.y < TABLE_Y + 0.02 && Math.hypot(c.p.x, c.p.z) < R_TABLE) { c.p.y = TABLE_Y + 0.02; c.v.set(0, 0, 0); } c.r.x += c.spin * dt; c.r.y += c.spin * 0.7 * dt; c.life -= dt; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
  parts.forEach((c, i) => { cq.setFromEuler(c.r); cm.compose(c.p, cq, new THREE.Vector3(1, 1, 1)); S.conf.setMatrixAt(i, cm); });
  S.conf.count = parts.length; S.conf.instanceMatrix.needsUpdate = true;
}

function update(host, view) {
  if (!A.stage3d || !A.stage3d.outlined) return;
  if (!S || !host.contains(S.wrap)) { stop(); S = build(host); S.raf = requestAnimationFrame(frame); }
  S.view = view;
}

A.who3d = { update, stop };
