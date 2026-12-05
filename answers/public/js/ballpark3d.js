// Ballpark in 3D: the reveal is a night game. Every guess is an at-bat, and everybody bats at once:
// the players' characters stand side by side at the plate with bats, the pitches come in together,
// they all swing, CRACK, and each ball flies as far as that guess was close (a wild guess dribbles a
// few feet; within about 10% clears the wall). The camera chases the big hits, home runs go into slow motion over the wall, and the
// closest cheers under fireworks. Daily Games use a real-looking baseball; multiplayer balls are
// each player's color.
//   A.ballpark3d.play(host, { answer, label, unit, guesses: [{ id, color, look, value, name, text, sub, win }] }) · stop()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const short = n => n >= 1e12 ? +(n / 1e12).toFixed(1) + 'T' : n >= 1e9 ? +(n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(+n.toFixed(n < 10 ? 2 : 0));

let TEX = null;
function textures() {
  if (TEX) return TEX;
  const grass = canvasTex(512, 512, (x, W, H) => {
    // Mowed stripes, plus a little noise so it doesn't look flat
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#2f7d32' : '#3a8f3c'; x.fillRect(0, (i * H) / 16, W, H / 16); }
    const r = rng(4);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.04})`; x.fillRect(r() * W, r() * H, 2, 2); }
  });
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(6, 6);
  const dirt = canvasTex(256, 256, (x, W, H) => {
    x.fillStyle = '#a8673a'; x.fillRect(0, 0, W, H);
    const r = rng(5);
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '60,30,10' : '230,180,130'},${0.08 + r() * 0.1})`; x.fillRect(r() * W, r() * H, 2, 2); }
  });
  dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping; dirt.repeat.set(4, 4);
  const glow = canvasTex(128, 128, (x, W) => {
    const g = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
  });
  TEX = { grass, dirt, glow };
  return TEX;
}
function textSprite(text, { size = 64, color = '#ffffff', bg = null, pad = 18 } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + pad * 2, h = size + pad * 2;
  c.width = w; c.height = h;
  x.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, h / 3); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, w / 2, h / 2 + size * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.userData.aspect = w / h;
  return s;
}

// A baseball: leather with the figure-eight seam and its red double stitching (white stitches on a
// colored ball). Drawn once per color onto a canvas wrapped around the sphere.
const BALLS = {};
function ballTex(color) {
  const key = color || 'real';
  if (BALLS[key]) return BALLS[key];
  const t = canvasTex(1024, 512, (x, W, H) => {
    const base = color ? new THREE.Color(color) : new THREE.Color(0xf3efe4);
    x.fillStyle = '#' + base.getHexString(); x.fillRect(0, 0, W, H);
    const r = rng(11);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`; x.fillRect(r() * W, r() * H, 2, 2); } // leather grain
    // The seam: a curve on the sphere (like a tennis ball's), sampled and mapped to longitude/latitude
    const A_ = 0.75, B_ = 0.25, C_ = 2 * Math.sqrt(A_ * B_), N = 1400;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * Math.PI * 2;
      let px = A_ * Math.cos(s) + B_ * Math.cos(3 * s), py = A_ * Math.sin(s) - B_ * Math.sin(3 * s), pz = C_ * Math.sin(2 * s);
      const l = Math.hypot(px, py, pz); px /= l; py /= l; pz /= l;
      pts.push([(Math.atan2(pz, px) / (Math.PI * 2) + 0.5) * W, (0.5 - Math.asin(py) / Math.PI) * H]);
    }
    const seam = color ? 'rgba(255,255,255,.5)' : 'rgba(150,40,40,.35)';
    const stitch = color ? '#ffffff' : '#c8102e';
    x.lineCap = 'round';
    x.strokeStyle = seam; x.lineWidth = 6; x.beginPath();
    pts.forEach(([u, v], i) => { if (i && Math.abs(u - pts[i - 1][0]) > W / 2) x.moveTo(u, v); else if (i) x.lineTo(u, v); else x.moveTo(u, v); });
    x.stroke();
    // Stitches: little angled ticks on both sides of the seam, like a V pointing along it
    x.strokeStyle = stitch; x.lineWidth = 3.2;
    for (let i = 0; i < N; i += 9) {
      const [u, v] = pts[i], [u2, v2] = pts[i + 1];
      if (Math.abs(u2 - u) > W / 2) continue;
      const dx = u2 - u, dy = v2 - v, l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l, nx = -ty, ny = tx;
      for (const side of [-1, 1]) { x.beginPath(); x.moveTo(u + nx * side * 3, v + ny * side * 3); x.lineTo(u + nx * side * 13 - tx * 6, v + ny * side * 13 - ty * 6); x.stroke(); }
    }
  });
  BALLS[key] = t;
  return t;
}

// Ballpark sounds, made on the spot: the crack of the bat, a thud on the grass, the crowd going up
let AC = null;
const sound = (() => {
  const ctx = () => { try { return AC || (AC = new (window.AudioContext || window.webkitAudioContext)()); } catch { return null; } };
  const vol = () => (A.master ? A.master() : 0.8);
  const noise = (ac, secs) => { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * secs), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; };
  return {
    // A sharp wooden crack: a click, a bright noise burst and a short hollow tone (louder for better hits)
    crack(q) {
      const ac = ctx(); if (!ac || !vol()) return; const t = ac.currentTime, v = vol() * (0.35 + 0.5 * q);
      const n = noise(ac, 0.12), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.9;
      const g = ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      n.connect(bp).connect(g).connect(ac.destination); n.start(t);
      const o = ac.createOscillator(), og = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.08);
      og.gain.setValueAtTime(v * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1); o.connect(og).connect(ac.destination); o.start(t); o.stop(t + 0.12);
    },
    thud() {
      const ac = ctx(); if (!ac || !vol()) return; const t = ac.currentTime;
      const n = noise(ac, 0.15), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const g = ac.createGain(); g.gain.setValueAtTime(vol() * 0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      n.connect(lp).connect(g).connect(ac.destination); n.start(t);
    },
    // A little brass-ish fanfare for an on-the-money hit
    fanfare() {
      const ac = ctx(); if (!ac || !vol()) return; const t = ac.currentTime;
      [[523.3, 0], [659.3, 0.14], [784, 0.28], [1046.5, 0.46], [784, 0.7], [1046.5, 0.84]].forEach(([f, d]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = f;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(vol() * 0.12, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.42);
        o.connect(lp).connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + 0.45);
      });
    },
    // The crowd rising: filtered noise swelling up and fading out
    roar() {
      const ac = ctx(); if (!ac || !vol()) return; const t = ac.currentTime;
      const n = noise(ac, 3.2), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5;
      const g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol() * 0.22, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + 3.1);
      n.connect(bp).connect(g).connect(ac.destination); n.start(t);
    },
  };
})();

let cur = null;
function stop() {
  if (!cur) return;
  cancelAnimationFrame(cur.raf); cur.ro.disconnect(); cur.renderer.dispose(); cur.wrap.remove(); cur = null;
}

function play(host, q) {
  let Q = q; // the question being shown (while everyone's guessing it has no answer yet)
  stop();
  const T = textures();
  const wrap = document.createElement('div');
  wrap.className = 'b3';
  wrap.innerHTML = `<canvas></canvas><div class="b3-q">${q.questionHtml || ''}</div><div class="b3-labels"></div><div class="b3-answer"></div>${q.footHtml ? `<div class="b3-foot">${q.footHtml}</div>` : ''}`;
  host.innerHTML = ''; host.appendChild(wrap);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: A.gfx.aa() }); } catch { wrap.remove(); return false; }
  renderer.setPixelRatio(A.gfx.ratio(1.5)); // sharper than 1, much smoother than 2
  A.gfx.onChange(() => { try { renderer.setPixelRatio(A.gfx.ratio(1.5)); resize && resize(); } catch {} });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a18);
  scene.fog = new THREE.Fog(0x070a18, 140, 320);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  scene.add(new THREE.AmbientLight(0x8090c0, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e0, 2.2); key.position.set(30, 80, 40); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x1e3a1c, 0.7));

  // Distance is ACCURACY: how far the ball goes depends on how close the guess was to the answer
  // (on the same ratio scale as the points). Way off = a dribble a few feet in front of the plate;
  // within about 10% = over the wall for a home run, whatever size the answer is.
  const R0 = 3, R1 = 92, WALL = R1 + 6, HR = 0.955;
  const acc = v => Math.max(0, 1 - Math.abs(Math.log10(v / Q.answer)));
  const distAcc = k => R0 + Math.pow(Math.min(1, k / HR), 1.7) * (WALL - 3 - R0);
  const dist = v => (acc(v) >= HR ? WALL + 14 + (acc(v) - HR) * 120 : distAcc(acc(v)));
  const SPAN = Math.PI / 2; // fair territory: 90 degrees, centred straight out (-z)
  const at = (r, a) => new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r);

  // ---- the ballpark ----
  const sector = (r, color, map, y = 0) => {
    const g = new THREE.CircleGeometry(r, 96, Math.PI / 2 - SPAN / 2, SPAN);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, map, roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = 0; m.position.y = y;
    // CircleGeometry's angle 90° points along +y, which after the rotation is straight out (-z)
    return m;
  };
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x14301a, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2; outside.position.y = -0.05; scene.add(outside);
  scene.add(sector(R1 + 6, 0xffffff, T.grass, 0));
  scene.add(sector(30, 0xffffff, T.dirt, 0.02));
  // Infield grass diamond
  const diamond = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.grass, roughness: 0.95 }));
  diamond.rotation.x = -Math.PI / 2; diamond.rotation.z = Math.PI / 4; diamond.position.set(0, 0.04, -13.4); scene.add(diamond);
  // Bases and home plate
  const baseM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  for (const [x, z] of [[13.4, -13.4], [0, -26.8], [-13.4, -13.4]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 1), baseM); b.position.set(x, 0.1, z); b.rotation.y = Math.PI / 4; scene.add(b); }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 5), baseM); plate.position.set(0, 0.07, 0); plate.rotation.y = Math.PI; scene.add(plate);
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.35, 32), new THREE.MeshStandardMaterial({ map: T.dirt, roughness: 1 })); mound.position.set(0, 0.17, -13.4); scene.add(mound);
  // Foul lines
  for (const s of [-1, 1]) {
    const len = R1 + 6, l = new THREE.Mesh(new THREE.PlaneGeometry(0.35, len), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    l.rotation.x = -Math.PI / 2; l.rotation.z = -s * SPAN / 2; l.position.copy(at(len / 2, s * SPAN / 2)); l.position.y = 0.06; scene.add(l);
  }
  // Outfield wall with a yellow top line, and stands rising behind it
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 6, R1 + 6, 4, 96, 1, true, -SPAN / 2 - 0.02, SPAN + 0.04), new THREE.MeshStandardMaterial({ color: 0x163d2a, side: THREE.DoubleSide, roughness: 0.8 }));
  wall.rotation.y = Math.PI; wall.position.y = 2; scene.add(wall);
  for (const sd of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 6, R1 + 6, 4, 48, 1, true, sd < 0 ? -SPAN / 2 - 1.5 : SPAN / 2, 1.5), wall.material);
    side.rotation.y = Math.PI; side.position.y = 2; scene.add(side);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 6.05, R1 + 6.05, 0.3, 96, 1, true, -SPAN / 2 - 0.02, SPAN + 0.04), new THREE.MeshBasicMaterial({ color: 0xf2c14e, side: THREE.DoubleSide }));
  cap.rotation.y = Math.PI; cap.position.y = 4.1; scene.add(cap);
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(R1 + 40, R1 + 8, 26, 160, 1, true, -SPAN / 2 - 1.5, SPAN + 3.0), new THREE.MeshStandardMaterial({ color: 0x1d2236, side: THREE.DoubleSide, roughness: 0.9 }));
  stands.rotation.y = Math.PI; stands.position.y = 15; scene.add(stands);
  // The crowd: thousands of little dots on the stands, some flashing cameras
  const CN = 6500, cPos = new Float32Array(CN * 3), cCol = new Float32Array(CN * 3), cr = rng(9);
  for (let i = 0; i < CN; i++) {
    const a = (cr() - 0.5) * (SPAN + 2.9), k = cr(), r = R1 + 9 + k * 30, y = 3 + k * 25;
    const p = at(r, a); cPos.set([p.x, y, p.z], i * 3);
    const c = new THREE.Color().setHSL(cr(), 0.5, 0.45 + cr() * 0.3); cCol.set([c.r, c.g, c.b], i * 3);
  }
  const crowdGeo = new THREE.BufferGeometry(); crowdGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3)); crowdGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
  scene.add(new THREE.Points(crowdGeo, new THREE.PointsMaterial({ size: 0.9, vertexColors: true })));
  const flashes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 5, map: T.glow, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(flashes);
  // Light towers with glowing banks of lamps, beams down onto the field
  for (const a of [-SPAN / 2 - 0.25, -0.35, 0.35, SPAN / 2 + 0.25]) {
    const base = at(R1 + 24, a);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 46, 12), new THREE.MeshStandardMaterial({ color: 0x3a3f4c, metalness: 0.5 }));
    pole.position.set(base.x, 23, base.z); scene.add(pole);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 0.8), new THREE.MeshBasicMaterial({ color: 0xfff6dc }));
    bank.position.set(base.x, 47, base.z); bank.lookAt(0, 0, -40); scene.add(bank);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff1c8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.copy(bank.position); halo.scale.setScalar(38); scene.add(halo);
  }
  // Stars
  const SN = 1200, sPos = new Float32Array(SN * 3), sr = rng(2);
  for (let i = 0; i < SN; i++) { const a = sr() * Math.PI * 2, e = 0.15 + sr() * 1.2, r = 400; sPos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r - 60], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.4, color: 0xffffff, sizeAttenuation: false, fog: false })));

  // "HOME RUN" painted across the outfield wall
  const hrSign = textSprite('HOME RUN ZONE', { size: 56, color: '#ffd23f', bg: 'rgba(10,30,20,.85)' });
  hrSign.position.set(0, 6.3, -WALL); hrSign.scale.set(6 * hrSign.userData.aspect * 0.5, 3, 1); scene.add(hrSign);

  // The scoreboard in center field: shows ? ? ? and then the real answer before anyone bats
  const sbCanvas = document.createElement('canvas'); sbCanvas.width = 1024; sbCanvas.height = 400;
  const sbTex = new THREE.CanvasTexture(sbCanvas); sbTex.colorSpace = THREE.SRGBColorSpace;
  const drawBoard = (shown, flash) => {
    const x = sbCanvas.getContext('2d'), W = 1024, H = 400;
    x.fillStyle = '#0b1a12'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#f2c14e'; x.lineWidth = 14; x.strokeRect(7, 7, W - 14, H - 14);
    x.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 18; i < W; i += 12) for (let j = 18; j < H; j += 12) x.fillRect(i, j, 4, 4);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 46px system-ui, sans-serif'; x.fillStyle = '#9fe8bb'; x.fillText('THE ANSWER', W / 2, 70);
    let fs = 150; x.font = `900 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`;
    const txt = flash || (shown ? Q.answerPlain : '? ? ?');
    while (x.measureText(txt).width > W - 80 && fs > 60) { fs -= 8; x.font = `900 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`; }
    x.fillStyle = shown ? '#ffe08a' : '#6b7a70'; x.shadowColor = '#ffb020'; x.shadowBlur = shown ? 30 : 0; x.fillText(txt, W / 2, 205); x.shadowBlur = 0;
    x.font = '600 44px system-ui, sans-serif'; x.fillStyle = '#cfe9d8'; x.fillText(shown ? Q.unitPlain || '' : '', W / 2, 330);
    sbTex.needsUpdate = true;
  };
  drawBoard(false);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(46, 18), new THREE.MeshBasicMaterial({ map: sbTex }));
  board.position.set(0, 44, -WALL - 44); scene.add(board);
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(48, 20, 1.5), new THREE.MeshStandardMaterial({ color: 0x1b1f2a, metalness: 0.5 }));
  boardFrame.position.set(0, 44, -WALL - 45); scene.add(boardFrame);
  for (const sx of [-14, 14]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(2, 36, 2), boardFrame.material); leg.position.set(sx, 17, -WALL - 45); scene.add(leg); }

  // ---- the at-bats ----
  // Each guess is one at-bat, worst first and closest last: the player's character steps up to the
  // plate with a bat, a pitch comes in, they swing, CRACK (a flash, a shake, a split-second freeze),
  // and the ball flies as far as the guess was good. The camera chases the big hits. In a Daily Game
  // the ball is a real-looking baseball; in multiplayer each player's ball is their own color.
  const solo = !!(A.state && A.state.solo);
  const MOUND = new THREE.Vector3(0, 1.7, -13.4), CONTACT = new THREE.Vector3(0.15, 1.05, -0.2);
  const PITCH = 0.5;
  let hits = [], lastLand = Infinity, ansStart = Infinity, winners = [];
  const buildHits = () => {
  const q = Q;
  const n = q.guesses.length;
  const ordered = q.guesses.slice().sort((x, y) => acc(x.value) - acc(y.value));
  let clock = 1.6; // first pitch, after the scoreboard shows the answer
  hits = ordered.map((g, i) => {
    const a = n > 1 ? (-0.32 + (0.64 * i) / (n - 1)) * SPAN : (acc(g.value) > 0.5 ? -0.08 : 0.12) * SPAN;
    // On the money (within 1%): the ball turns gold and leaves the stadium altogether
    const money = Math.abs(Math.log10(g.value / Q.answer)) <= 0.0043;
    const r = money ? WALL + 75 : dist(g.value), land = at(r, a), homer = money || acc(g.value) >= HR;
    if (homer) land.y = money ? 46 : 6 + (r - WALL) * 0.45; // up in the bleachers (or clean out of the park)
    const feature = solo || homer || i >= n - 2; // (an on-the-money hit is always a homer) // the closest two (and every homer) get the full treatment
    const dur = money ? 4.4 : 0.55 + Math.sqrt(r) * 0.24 + (homer ? 0.5 : 0);
    const apex = money ? 52 : homer ? 26 + (r - WALL) * 0.2 : 0.5 + r * 0.3;
    // Everyone bats at once: the batters stand side by side at the plate, the pitches come in
    // together and everybody swings on the same beat (a Daily has just the one batter)
    const pitchAt = clock, contact = clock + PITCH;
    const batX = n > 1 ? (i - (n - 1) / 2) * 2.4 - 1.25 : -1.25;
    const cp = new THREE.Vector3(batX + 1.4, 1.05, -0.2);
    const color = new THREE.Color(g.color);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(money ? 0.42 : 0.32, 32, 20), money ? new THREE.MeshStandardMaterial({ map: ballTex('#ffcf3a'), color: 0xffd65a, emissive: 0xffa400, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25 }) : new THREE.MeshStandardMaterial({ map: ballTex(solo ? null : g.color), roughness: 0.55 }));
    ball.visible = false; scene.add(ball);
    // A soft glow so the ball reads from far away
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: money ? 0xffc83a : solo ? 0xfff6e0 : color, transparent: true, opacity: money ? 0.95 : 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glowS.scale.setScalar(money ? 3.2 : 1.6); ball.add(glowS);
    // The trail: soft dots along the ball's own path a moment ago (smooth at any frame rate)
    const trail = [];
    for (let k = 0; k < 26; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: money ? 0xffd24a : solo ? 0xffffff : color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.visible = false; scene.add(s); trail.push(s);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(land.x, 0.1, land.z); scene.add(ring);
    let who = null, bat = null;
    if (A.stage3d && A.stage3d.makeNoodle) {
      try {
        who = A.stage3d.makeNoodle(g.color, g.look); who.visible = false; scene.add(who);
        // The bat: a tapered wooden club on a pivot at the batter's hands
        bat = new THREE.Group();
        const club = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 1.6, 14), new THREE.MeshStandardMaterial({ color: 0xc8925a, roughness: 0.45 }));
        club.rotation.z = -Math.PI / 2; club.position.x = 0.72; bat.add(club);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), club.material); knob.position.x = -0.05; bat.add(knob);
        bat.visible = false; scene.add(bat);
      } catch { who = null; }
    }
    const label = document.createElement('div');
    label.className = 'b3-label tag' + (g.win ? ' win' : '');
    label.style.setProperty('--c', g.color);
    label.innerHTML = `<b>${g.name}</b><span>${g.text}</span><small>${g.sub}</small><em>${money ? '💰 ON THE MONEY!' : 'HOME RUN!'}</em>`;
    wrap.querySelector('.b3-labels').appendChild(label);
    if (homer) label.classList.add('homer');
    if (money) label.classList.add('money');
    return { g, a, r, land, homer, money, feature, dur, apex, pitchAt, contact, batX, cp, ball, trail, ring, who, bat, label, stage: 0 };
  });
  lastLand = Math.max(2, ...hits.map(h => h.contact + h.dur));
  ansStart = lastLand + 0.6;
  winners = hits.filter(h => h.g.win);
  };

  // While everyone's guessing: the players wait side by side by the first-base line, hopping once they've
  // locked in a guess; the scoreboard shows ? ? ?
  const lineup = [];
  if (q.idle && A.stage3d && A.stage3d.makeNoodle) {
    (q.players || []).forEach((p, i) => {
      try {
        const nd = A.stage3d.makeNoodle(p.color, p.look);
        // side by side in foul territory on the first-base side, facing the camera (two rows if many)
        nd.position.set(3.6 + (i % 6) * 2.1, 0.04, 2.6 - Math.floor(i / 6) * 2.6);
        nd.rotation.y = -0.25; // facing the camera nd.scale.setScalar(0.9); nd.userData.phase = i * 1.3;
        scene.add(nd);
        const label = document.createElement('div'); label.className = 'b3-label in idle'; label.style.setProperty('--c', p.color); label.innerHTML = `<b>${p.name}</b>`;
        wrap.querySelector('.b3-labels').appendChild(label);
        lineup.push({ id: p.id, nd, label, locked: false });
      } catch {}
    });
  }
  if (!q.idle) buildHits();

  // Where the ball is s seconds after contact: straight out along the ground, up in an arc and down
  const flight = (h, s, out) => {
    const k = Math.min(1, Math.max(0, s / h.dur));
    const C = h.cp;
    return out.set(C.x + (h.land.x - C.x) * k, C.y + (h.land.y - C.y) * k + 4 * h.apex * k * (1 - k), C.z + (h.land.z - C.z) * k);
  };

  // Fireworks, dirt puffs
  const MAXP = 2600, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 1.2, map: T.glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  let pn = 0;
  const burst = (x, y, z, hue, count = 160, speed = 8) => { for (let k = 0; k < count; k++) { const i = pn; pn = (pn + 1) % MAXP; const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = speed + Math.random() * speed; pPos.set([x, y, z], i * 3); pVel.set([Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp], i * 3); const c = new THREE.Color().setHSL(hue + Math.random() * 0.08, 1, 0.6); pCol.set([c.r, c.g, c.b], i * 3); pLife[i] = 1.5 + Math.random(); } };
  const puff = (x, z) => { for (let k = 0; k < 24; k++) { const i = pn; pn = (pn + 1) % MAXP; const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3; pPos.set([x, 0.3, z], i * 3); pVel.set([Math.cos(a) * sp, 2 + Math.random() * 3, Math.sin(a) * sp], i * 3); pCol.set([0.55, 0.42, 0.3], i * 3); pLife[i] = 0.6 + Math.random() * 0.4; } };
  // The flash of contact at the plate
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff4d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.position.copy(CONTACT); scene.add(flash);
  let fired = false, boardShown = false, roared = false;
  const cracked = new Set();

  // On the money: the biggest moment in the game. A gold flash and freeze at contact, the ball burning a
  // trail of sparks out of the park, then it bursts into a huge gold firework, the stadium lights strobe
  // gold, coins and dollar bills rain down over the field, and ON THE MONEY slams in letter by letter.
  const goldFlash = () => {
    const f = document.createElement('div'); f.className = 'b3-goldflash'; wrap.appendChild(f);
    setTimeout(() => f.remove(), 1400);
  };
  // Money rain: spinning gold coins and green bills, falling over the whole field
  const cashTex = (() => {
    const mk = draw => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const coin = mk(x => { const g = x.createRadialGradient(54, 50, 6, 64, 64, 60); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#b8860b'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.strokeStyle = '#8a6100'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#8a6100'; x.font = '900 70px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 64, 68); });
    const bill = mk(x => { x.fillStyle = '#5fae5a'; x.fillRect(4, 34, 120, 60); x.strokeStyle = '#2f6b2c'; x.lineWidth = 5; x.strokeRect(8, 38, 112, 52); x.fillStyle = '#d8f0c9'; x.beginPath(); x.ellipse(64, 64, 18, 20, 0, 0, 7); x.fill(); x.fillStyle = '#2f6b2c'; x.font = '900 28px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 64, 66); });
    return { coin, bill };
  })();
  const RAIN = 220;
  const rain = ['coin', 'bill'].map(k => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(k === 'coin' ? 1.4 : 2.4, k === 'coin' ? 1.4 : 2.4), new THREE.MeshBasicMaterial({ map: cashTex[k], transparent: true, side: THREE.DoubleSide, depthWrite: false }), RAIN); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, d: [] }; });
  let rainT0 = null;
  const startRain = () => {
    rainT0 = 0;
    for (const r of rain) { r.m.visible = true; r.d = Array.from({ length: RAIN }, () => ({ x: (Math.random() - 0.5) * 160, y: 45 + Math.random() * 70, z: -10 - Math.random() * 130, vy: 6 + Math.random() * 6, sw: Math.random() * 6, rx: Math.random() * 6, ry: Math.random() * 6, sp: 2 + Math.random() * 4 })); }
  };
  const rainM = new THREE.Matrix4(), rainQ = new THREE.Quaternion(), rainE = new THREE.Euler(), rainP = new THREE.Vector3(), rainS = new THREE.Vector3(1, 1, 1);
  const tickRain = dt => {
    if (rainT0 == null) return;
    rainT0 += dt;
    for (const r of rain) {
      r.d.forEach((q, i) => {
        q.y -= q.vy * dt; q.rx += q.sp * dt; q.ry += q.sp * 0.7 * dt;
        rainP.set(q.x + Math.sin(rainT0 * 1.5 + q.sw) * 2, Math.max(-5, q.y), q.z);
        rainQ.setFromEuler(rainE.set(q.rx, q.ry, 0)); rainM.compose(rainP, rainQ, rainS); r.m.setMatrixAt(i, rainM);
      });
      r.m.instanceMatrix.needsUpdate = true;
      if (rainT0 > 14) r.m.visible = false;
    }
  };
  const onTheMoney = h => {
    // the ball bursts into a giant gold firework where it left the park, then the whole sky goes off
    burst(h.land.x, h.land.y, h.land.z, 0.11, 600, 18);
    setTimeout(() => cur && burst(h.land.x, h.land.y + 8, h.land.z, 0.13, 400, 12), 180);
    const hues = [0.12, 0.14, 0.1, 0.55, 0.8, 0.33];
    for (let k = 0; k < 18; k++) setTimeout(() => cur && burst((Math.random() - 0.5) * 140, 40 + Math.random() * 45, -WALL - 20 - Math.random() * 60, hues[k % hues.length], 220, 12), 300 + k * 200);
    shake = 1.2;
    startRain();
    sound.roar(); setTimeout(() => cur && sound.roar(), 1200); setTimeout(() => cur && sound.roar(), 2600); sound.fanfare();
    if (A.sfx) { A.sfx.play('sold'); setTimeout(() => A.sfx && A.sfx.play('great'), 500); }
    // gold strobes across the screen, like the stadium lights going crazy
    const strobe = document.createElement('div'); strobe.className = 'b3-strobe'; wrap.appendChild(strobe); setTimeout(() => strobe.remove(), 3600);
    // the banner: every letter slams in on its own
    const word = 'ON THE MONEY!';
    const b = document.createElement('div'); b.className = 'b3-money big';
    b.innerHTML = `<small>${h.g.name} nailed it</small><b>${[...word].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('')}</b>`;
    wrap.appendChild(b);
    setTimeout(() => { b.style.opacity = 0; setTimeout(() => b.remove(), 700); }, 5600);
    let flips = 0; const flip = () => { if (!cur || flips++ > 13) { if (cur) drawBoard(true); return; } drawBoard(true, flips % 2 ? '💰 ON THE MONEY' : null); setTimeout(flip, 260); }; flip();
  };
  const resize = () => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

  // Time: the show runs on its own clock, so a hit can freeze for a split second and a home run can
  // go into slow motion as it clears the wall
  let simT = 0, prev = performance.now() / 1000, shake = 0;
  const v = new THREE.Vector3(), bp = new THREE.Vector3(), tp = new THREE.Vector3();
  const batDir = new THREE.Vector3(), X_AXIS = new THREE.Vector3(1, 0, 0);
  const HOME_CAM = new THREE.Vector3(1.2, 4.2, 13), HOME_LOOK = new THREE.Vector3(-0.4, 1.4, -14);
  const camPos = HOME_CAM.clone(), camLook = HOME_LOOK.clone(), camVel = new THREE.Vector3(), lookVel = new THREE.Vector3();
  // A smooth spring toward a target (no jerks when the target jumps)
  const spring = (pos, vel, target, dt, k) => { const w = k, x = pos.clone().sub(target); const a = x.multiplyScalar(-w * w).sub(vel.clone().multiplyScalar(2 * w)); vel.addScaledVector(a, dt); pos.addScaledVector(vel, dt); };
  // Every name tag this frame goes through A.placeTags, so tags that land close together stack instead of overlapping
  let tags = [];
  const project = (p, el, dy = 0) => { v.copy(p); v.y += dy; v.project(camera); const vis = v.z < 1; el.style.opacity = vis ? '' : 0; if (vis) tags.push({ el, x: (v.x * 0.5 + 0.5) * wrap.clientWidth, y: (-v.y * 0.5 + 0.5) * wrap.clientHeight }); };
  const flashPos = new Float32Array(9 * 3); flashes.geometry.setAttribute('position', new THREE.BufferAttribute(flashPos, 3));

  const frame = () => {
    cur.raf = requestAnimationFrame(frame);
    const now = performance.now() / 1000, rdt = Math.min(0.05, now - prev); prev = now;
    if (!wrap.offsetParent) return; // not on screen: don't draw
    // Hit-stop right after contact, slow motion as a feature home run clears the wall
    let speed = 1;
    for (const h of hits) {
      const s = simT - h.contact;
      if (s >= 0 && s < (h.money ? 0.35 : 0.09)) speed = Math.min(speed, h.money ? 0.05 : 0.12); // a money hit freezes for a beat
      if (h.money) { const k = s / h.dur; if (k > 0.1 && k < 0.95) speed = Math.min(speed, 0.55); } // the whole flight in slow motion
      else if (h.homer && h.feature) { const k = s / h.dur; if (k > 0.62 && k < 0.9) speed = Math.min(speed, 0.4); }
    }
    const dt = cur.hold != null ? 0 : rdt * speed; if (cur.hold != null) simT = cur.hold; simT += dt;
    const t = simT;
    let focus = null;
    tags = [];
    for (const h of hits) {
      const s = t - h.contact;
      // Batter steps in, waits, swings
      if (h.who) {
        const up = t > h.pitchAt - 0.7 && s < 0.7;
        h.who.visible = up || h.stage >= 2; h.bat.visible = up;
        if (up) {
          h.who.position.set(h.batX, 0.04, 0.15); h.who.scale.setScalar(0.85);
          const sw = Math.min(1, Math.max(0, (t - (h.contact - 0.14)) / 0.3)); // the swing, centred on contact
          const swing = sw < 1 ? sw * sw * (3 - 2 * sw) : 1;
          h.who.rotation.set(0, Math.PI / 2 + 0.35 - swing * 1.6, 0); // turn the hips through the ball
          // The bat starts up over the back shoulder, whips flat through the zone over the plate at
          // contact and wraps round in the follow-through
          h.bat.position.set(h.batX + 0.3, 1.15 + 0.1 * (1 - swing), 0.2);
          const wiggle = sw === 0 ? Math.sin(t * 9) * 0.12 : 0; // a waggle while waiting
          const yaw = -2.3 + swing * 4.7 + wiggle, el = swing < 0.5 ? 1.25 * (1 - swing * 2) + 0.05 : 0.05 + (swing - 0.5) * 1.4;
          batDir.set(Math.cos(yaw) * Math.cos(el), Math.sin(el), -Math.sin(yaw) * Math.cos(el));
          h.bat.quaternion.setFromUnitVectors(X_AXIS, batDir);
          A.stage3d.animateNoodle(h.who, t);
        }
      }
      // Name tags: over the batter at the plate, then riding along with the ball, so you always know whose hit it is
      if (h.stage < 2) {
        const atPlate = h.who ? t > h.pitchAt - 0.7 && s < 0.25 : false;
        if (atPlate) { h.label.classList.add('in'); project(new THREE.Vector3(h.batX, 2.55, 0.15), h.label); }
        else if (h.stage === 1) { h.label.classList.add('in'); project(h.ball.position, h.label, 1.1); }
        else h.label.classList.remove('in');
      }
      // The pitch
      const pk = (t - h.pitchAt) / PITCH;
      if (pk >= 0 && pk < 1) { h.ball.visible = true; h.ball.position.lerpVectors(MOUND, h.cp, pk); h.ball.position.y += Math.sin(pk * Math.PI) * 0.25; h.ball.rotation.x -= dt * 40; }
      // Contact!
      if (s >= 0 && h.stage === 0) {
        h.stage = 1; flash.material.opacity = 1; flash.scale.setScalar(h.money ? 16 : h.homer ? 9 : 5);
        if (h.money) { flash.material.color.set(0xffd23f); goldFlash(); } else flash.material.color.set(0xfff4d0);
        shake = h.homer ? 0.6 : h.feature ? 0.35 : 0.15;
        if (!cracked.has(h.contact)) { cracked.add(h.contact); sound.crack(Math.max(...hits.filter(x => x.contact === h.contact).map(x => acc(x.g.value)))); } // one crack for everyone
        if (h.homer && !roared) { roared = true; sound.roar(); }
        flash.position.copy(h.cp);
        burst(h.cp.x, h.cp.y, h.cp.z, 0.12, 30, 3);
      }
      // In flight
      if (h.stage === 1) {
        flight(h, s, bp);
        h.ball.visible = true; h.ball.position.copy(bp);
        // On the money: the ball burns gold and sheds sparks the whole way out of the park
        if (h.money && dt > 0) for (let q = 0; q < 6; q++) { const i = pn; pn = (pn + 1) % MAXP; pPos.set([bp.x + (Math.random() - 0.5) * 0.6, bp.y + (Math.random() - 0.5) * 0.6, bp.z + (Math.random() - 0.5) * 0.6], i * 3); pVel.set([(Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3], i * 3); const c = new THREE.Color().setHSL(0.09 + Math.random() * 0.06, 1, 0.55 + Math.random() * 0.2); pCol.set([c.r, c.g, c.b], i * 3); pLife[i] = 0.5 + Math.random() * 0.6; }
        h.ball.rotation.x += dt * 30; h.ball.rotation.y += dt * 11;
        h.trail.forEach((sp, k) => {
          const back = (k + 1) * 0.028, s2 = s - back;
          sp.visible = s2 > 0;
          if (s2 > 0) { flight(h, s2, sp.position); sp.material.opacity = 0.5 * (1 - k / h.trail.length); sp.scale.setScalar(0.75 * (1 - k / h.trail.length * 0.7)); }
        });
        if (!focus || h.feature) focus = h;
        if (s >= h.dur) {
          h.stage = 2; h.ball.visible = false; h.trail.forEach(sp => (sp.visible = false));
          h.label.classList.remove('tag'); h.label.classList.add('in', 'scored');
          if (h.money) onTheMoney(h);
          if (h.homer) { burst(h.land.x, h.land.y + 6, h.land.z, 0.12); setTimeout(() => cur && burst(h.land.x - 5, h.land.y + 10, h.land.z, 0.55), 250); if (h.who) h.who.userData.mood = 'cheer'; }
          else { puff(h.land.x, h.land.z); sound.thud(); }
          h.landedAt = t;
        }
      }
      // Landed: the batter pops up where the ball came down
      if (h.stage >= 2) {
        const k = ease((t - h.landedAt) / 0.35) * 0.9;
        if (h.who) { h.who.visible = true; h.who.position.set(h.land.x, h.land.y, h.land.z); h.who.rotation.set(0, Math.atan2(-h.land.x, -h.land.z) + Math.PI, 0); h.who.scale.setScalar(Math.max(0.001, k) * (h.homer ? 1.6 : 1)); A.stage3d.animateNoodle(h.who, t); }
        h.ring.material.opacity = h.homer ? 0 : 0.75;
        project(new THREE.Vector3(h.land.x, h.land.y + (h.who ? (h.homer ? 4.4 : 2.8) : 1), h.land.z), h.label);
        if (t - h.landedAt < 0.9 && h.feature && !focus) focus = { landed: h };
      }
    }
    for (const m of lineup) {
      m.nd.userData.mood = m.locked ? 'cheer' : null;
      A.stage3d.animateNoodle(m.nd, t);
      project(new THREE.Vector3(m.nd.position.x, 2.9, m.nd.position.z), m.label);
      m.label.classList.toggle('locked', m.locked);
    }
    A.placeTags(tags.filter(x => x.el.classList.contains('in')));
    flash.material.opacity = Math.max(0, flash.material.opacity - rdt * 6);
    // The scoreboard flips to the answer before anyone bats
    if (!boardShown && t > 0.8 && hits.length) { boardShown = true; drawBoard(true); }
    if (!fired && t > ansStart) {
      fired = true;
      for (const w of winners) { if (!w.homer) burst(w.land.x, 12, w.land.z, 0.1); if (w.who) w.who.userData.mood = 'cheer'; w.label.classList.add('champ'); }
    }
    for (let i = 0; i < MAXP; i++) {
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; continue; }
      pLife[i] -= dt; pVel[i * 3 + 1] -= 9 * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    }
    pGeo.attributes.position.needsUpdate = true;
    tickRain(dt);
    if (Math.random() < 0.3) { for (let i = 0; i < 9; i++) { const k = (Math.random() * CN) | 0; flashPos.set([cPos[k * 3], cPos[k * 3 + 1], cPos[k * 3 + 2]], i * 3); } flashes.geometry.attributes.position.needsUpdate = true; }

    // Camera: a broadcast view behind the plate; it chases the big hits from behind and above the
    // ball, holds on where they land, and at the end rises over the whole field
    const rise = easeIO((t - ansStart) / 2);
    const far = Math.max(40, ...hits.map(h => Math.min(h.r, WALL + 10)));
    let wantPos = HOME_CAM.clone(), wantLook = HOME_LOOK.clone(), stiff = 3;
    if (hits.length > 1) { wantPos.z += hits.length * 1.1; wantPos.y += hits.length * 0.25; wantPos.x = -1.25 + 1.4 * 0; } // room for the whole line of batters
    if (lineup.length || !hits.length) { wantPos.x += Math.sin(t * 0.18) * 2; wantPos.y += Math.sin(t * 0.25) * 0.4; wantLook.x += 3; } // waiting: a slow drift
    if (focus && focus.ball) {
      const h = focus, b = h.ball.position, dir = tp.set(h.land.x, 0, h.land.z).normalize();
      if (h.feature && h.r > 20) {
        // Chase: behind the ball and above it, looking where it's heading
        // riding just above and behind it, looking past it toward where it will come down
        wantPos = new THREE.Vector3(b.x - dir.x * 12, b.y + 3.5, b.z - dir.z * 12 + 1);
        wantLook = new THREE.Vector3().lerpVectors(b, h.land, 0.4);
        stiff = 4.5;
      } else { wantPos = new THREE.Vector3(b.x * 0.15, 4 + b.y * 0.3, 10 + b.z * 0.12); wantLook = b.clone(); stiff = 3.5; }
    } else if (focus && focus.landed) {
      const h = focus.landed;
      wantPos = new THREE.Vector3(h.land.x * 0.8, h.land.y + 6, h.land.z * 0.8 + 14); wantLook = new THREE.Vector3(h.land.x, h.land.y + 1.5, h.land.z); stiff = 3;
    }
    const top = new THREE.Vector3(0, 30 + far * 0.55, 30), topLook = new THREE.Vector3(0, 0, -far * 0.58);
    wantPos.lerp(top, rise); wantLook.lerp(topLook, rise);
    spring(camPos, camVel, wantPos, rdt, stiff); spring(camLook, lookVel, wantLook, rdt, stiff * 1.4);
    shake = Math.max(0, shake - rdt * 1.6);
    const sx = (Math.random() - 0.5) * shake * shake, sy = (Math.random() - 0.5) * shake * shake;
    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    camera.lookAt(camLook);
    renderer.render(scene, camera);
  };
  cur = { wrap, renderer, ro, raf: 0, hold: null, key: q.key, idle: () => !!lineup.length || !hits.length,
    info: () => ({ hits: hits.map(h => ({ contact: h.contact, dur: h.dur, homer: h.homer })), ansStart }),
    locked: ids => { for (const m of lineup) m.locked = ids.has(m.id); },
    // The guesses are in: the warm-up clears and the at-bats start, in the same stadium
    reveal: q2 => {
      for (const m of lineup) { scene.remove(m.nd); m.label.remove(); }
      lineup.length = 0;
      Q = q2; buildHits(); simT = 0; boardShown = false; fired = false; roared = false; cracked.clear(); drawBoard(false);
      wrap.querySelector('.b3-q').innerHTML = q2.questionHtml || '';
      if (q2.footHtml && !wrap.querySelector('.b3-foot')) { const f = document.createElement('div'); f.className = 'b3-foot'; f.innerHTML = q2.footHtml; wrap.appendChild(f); }
      wrap.classList.remove('waiting');
    } };
  if (q.idle) wrap.classList.add('waiting');
  frame();
  return true;
}

// hold(t): freeze the show at t seconds (for checking frames in automated tests); hold(null) resumes
// While everyone guesses: the stadium with the players warming up (key: which question)
function waiting(host, players, key) {
  if (cur && cur.key === key && cur.wrap.isConnected) return true;
  return play(host, { idle: true, players, key, guesses: [] });
}
// The reveal: in the waiting stadium if it's the same question, otherwise a fresh one
function reveal(host, q, key) {
  if (cur && cur.key === key && cur.wrap.isConnected && cur.idle()) { cur.reveal(q); return true; }
  return play(host, { ...q, key });
}
A.ballpark3d = { play, stop, waiting, reveal, locked: ids => cur && cur.locked && cur.locked(ids), hold: t => cur && (cur.hold = t), info: () => cur && cur.info() };
