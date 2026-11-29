// Final Hand's 3D table: everyone sits around an oval felt table under a hanging lamp, with their
// chip stack (as tall as their chips), two cards dealt face down in front of them, the five board
// cards flipping up in the middle, bets that slide into the pot, cards that flip at the showdown
// (with everyone's odds over their heads), and the pot sliding over to the winner.
//   A.poker3d.update(host, view) every tick · A.poker3d.stop()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const RX = 6.4, RZ = 3.9, TABLE_Y = 1.55;
const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };

const faceCache = new Map();
function faceTex(c) {
  if (faceCache.has(c)) return faceCache.get(c);
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 180;
  const x = cv.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.beginPath(); x.roundRect(2, 2, 124, 176, 12); x.fill();
  const red = c[1] === 'h' || c[1] === 'd'; x.fillStyle = red ? '#d3263b' : '#16171d';
  const r = c[0] === 'T' ? '10' : c[0];
  x.font = '800 40px system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(r, 10, 8);
  x.font = '34px system-ui'; x.fillText(SUIT[c[1]], 12, 48);
  x.font = '80px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SUIT[c[1]], 64, 112);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.center.set(0.5, 0.5); t.rotation = Math.PI; // the face sits on the underside, so turn it to read upright once flipped
  faceCache.set(c, t); return t;
}
let backTexture = null;
function backTex() {
  if (backTexture) return backTexture;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 180;
  const x = cv.getContext('2d');
  x.fillStyle = '#fbfaf6'; x.beginPath(); x.roundRect(2, 2, 124, 176, 12); x.fill();
  x.fillStyle = '#8c1d2f'; x.beginPath(); x.roundRect(10, 10, 108, 160, 8); x.fill();
  x.strokeStyle = 'rgba(255,215,140,.55)'; x.lineWidth = 2;
  for (let i = -180; i < 180; i += 12) { x.beginPath(); x.moveTo(10 + i, 10); x.lineTo(10 + i + 160, 170); x.stroke(); x.beginPath(); x.moveTo(118 - i, 10); x.lineTo(118 - i - 160, 170); x.stroke(); }
  x.strokeStyle = '#f2c14e'; x.lineWidth = 4; x.strokeRect(16, 16, 96, 148);
  backTexture = new THREE.CanvasTexture(cv); backTexture.colorSpace = THREE.SRGBColorSpace;
  return backTexture;
}

function makeCard(scale = 1) {
  const card = new THREE.Group();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.62 * scale, 0.87 * scale), new THREE.MeshStandardMaterial({ map: backTex(), roughness: 0.6 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.006;
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.62 * scale, 0.87 * scale), new THREE.MeshStandardMaterial({ map: backTex(), roughness: 0.6 }));
  under.rotation.x = Math.PI / 2;
  card.add(top, under); card.userData = { face: null };
  return card;
}
// The face goes on the underside, so a half-turn flip shows it
function setFace(card, c) {
  if (card.userData.face === c) return;
  card.userData.face = c;
  card.children[1].material = new THREE.MeshStandardMaterial({ map: c ? faceTex(c) : backTex(), roughness: 0.6, emissive: 0x000000 });
}

let S = null;
function stop() { if (!S) return; cancelAnimationFrame(S.raf); S.ro.disconnect(); S.renderer.dispose(); S.wrap.remove(); S = null; }

function build(host) {
  const wrap = document.createElement('div');
  wrap.className = 'p3';
  wrap.innerHTML = '<canvas></canvas><div class="p3-labels"></div>';
  host.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: A.gfx.aa() });
  renderer.setPixelRatio(A.gfx.ratio(2));
  A.gfx.onChange(low => { try { renderer.setPixelRatio(A.gfx.ratio(2)); renderer.shadowMap.enabled = !low; } catch {} });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !A.gfx.low; // shadows are the first thing to go on a slow computer
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0807);
  scene.fog = new THREE.Fog(0x0b0807, 22, 48);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0x6a5a50, 0.55));
  // The hanging lamp: a warm cone of light straight down onto the felt
  const lamp = new THREE.SpotLight(0xffe2b0, 260, 40, 0.75, 0.55, 1.4);
  lamp.position.set(0, 12, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024);
  scene.add(lamp, lamp.target);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.4, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f4a2c, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.5 }));
  shade.position.set(0, 9.6, 0); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1cf })); bulb.position.set(0, 9.1, 0); scene.add(bulb);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); cord.position.set(0, 14, 0); scene.add(cord);
  // Floor rug and dark room
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x2a1712, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(11, 64), new THREE.MeshStandardMaterial({ color: 0x5a1420, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; rug.scale.set(1, 0.72, 1); rug.receiveShadow = true; scene.add(rug);
  // The table: felt top with a gold racetrack line, padded leather rail, a pedestal base
  const oval = (r, h, color, opts = {}) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96), new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.9, metalness: opts.metal ?? 0 })); m.scale.set(RX / r * (opts.k || 1), 1, RZ / r * (opts.k || 1)); return m; };
  const felt = oval(1, 0.2, 0x0f6b3a); felt.position.y = TABLE_Y; felt.receiveShadow = true; scene.add(felt);
  const line = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 128), new THREE.MeshBasicMaterial({ color: 0xe8c66a }));
  line.rotation.x = Math.PI / 2; line.scale.set(RX * 0.72, RZ * 0.72, 1); line.position.y = TABLE_Y + 0.11; scene.add(line);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1, 0.11, 16, 128), new THREE.MeshStandardMaterial({ color: 0x2b1510, roughness: 0.35, metalness: 0.1 }));
  rail.rotation.x = Math.PI / 2; rail.scale.set(RX + 0.25, RZ + 0.25, 2.4); rail.position.y = TABLE_Y + 0.08; rail.castShadow = true; scene.add(rail);
  const apron = oval(1, 0.5, 0x3a2216, { k: 1.03, rough: 0.6 }); apron.position.y = TABLE_Y - 0.3; scene.add(apron);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, TABLE_Y - 0.5, 24), new THREE.MeshStandardMaterial({ color: 0x24140e, roughness: 0.5 })); post.position.y = (TABLE_Y - 0.5) / 2; scene.add(post);
  const ro = new ResizeObserver(() => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(wrap);
  // Pot pile in the middle
  const pot = new THREE.Group(); pot.position.set(0, TABLE_Y + 0.1, 0); scene.add(pot);
  // The board: five big cards across the middle of the felt
  const board = [];
  for (let i = 0; i < 5; i++) { const c = makeCard(1.35); c.position.set((i - 2) * 0.98, TABLE_Y + 0.12, -0.35); c.visible = false; scene.add(c); board.push(c); }
  return { wrap, renderer, scene, camera, ro, seats: new Map(), pot, board, boardAt: [], view: null, raf: 0, last: performance.now() / 1000 };
}

const CHIP = new THREE.CylinderGeometry(0.22, 0.22, 0.07, 24);
function chipMat(color) { return new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 }); }
// A stack of n chips (up to 3 towers of 12), in the player's color with white and gold mixed in
function setStack(group, n, color) {
  if (group.userData.n === n && group.userData.color === color) return;
  group.userData.n = n; group.userData.color = color;
  while (group.children.length) group.remove(group.children[0]);
  const mats = [chipMat(color), chipMat(0xf4f1ea), chipMat(0xe0b44a)];
  for (let i = 0; i < n; i++) {
    const tower = Math.floor(i / 12), k = i % 12;
    const c = new THREE.Mesh(CHIP, mats[(i % 5 === 4) ? 2 : (i % 3 === 2) ? 1 : 0]);
    c.position.set((tower - 1) * 0.5, k * 0.075, (tower % 2) * 0.1); c.rotation.y = i * 0.7; c.castShadow = true;
    group.add(c);
  }
}
const chipsFor = pts => Math.max(0, Math.min(36, Math.round(Math.sqrt(Math.max(0, pts)) / 2.2)));

function seatFor(p) {
  let s = S.seats.get(p.id);
  if (s) return s;
  s = { group: new THREE.Group(), cards: [], stack: new THREE.Group(), bet: new THREE.Group(), label: document.createElement('div') };
  // Chair
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.6 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.2), new THREE.MeshStandardMaterial({ color: 0x7a1d2a, roughness: 0.7 })); seat.position.set(0, 0.95, -0.15);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.14), wood); back.position.set(0, 1.7, -0.78);
  for (const [lx, lz] of [[-0.55, 0.4], [0.55, 0.4], [-0.55, -0.7], [0.55, -0.7]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95), wood); leg.position.set(lx, 0.47, lz); s.group.add(leg); }
  s.group.add(seat, back);
  // The player, seated
  if (A.stage3d && A.stage3d.makeNoodle) { try { s.who = A.stage3d.makeNoodle(p.color, p.look); s.who.userData.sitting = true; s.who.position.set(0, 1.02, -0.15); s.group.add(s.who); } catch {} }
  S.scene.add(s.group);
  // Two cards and chips on the table in front of the seat (in world space, set each frame)
  for (let i = 0; i < 2; i++) { const card = makeCard(1.15); S.scene.add(card); s.cards.push(card); }
  S.scene.add(s.stack, s.bet);
  s.label.className = 'p3-label'; S.wrap.querySelector('.p3-labels').appendChild(s.label);
  S.seats.set(p.id, s);
  return s;
}

function frame() {
  S.raf = requestAnimationFrame(frame);
  const now = performance.now() / 1000, dt = Math.min(0.05, now - S.last); S.last = now;
  const v = S.view; if (!v) return;
  const t = now, sinceStage = (A.serverNow() - v.stageStart) / 1000;
  // Seats around the oval; you sit nearest the camera
  const ps = v.players, n = ps.length, mine = Math.max(0, ps.findIndex(p => p.id === v.me));
  const winners = v.result ? v.result.winners : [];
  if (S.hand !== v.h) { S.hand = v.h; S.boardAt = []; }
  ps.forEach((p, i) => {
    const s = seatFor(p);
    const ang = Math.PI / 2 + ((i - mine) / n) * Math.PI * 2; // angle 90° = front (toward camera, +z)
    const ex = Math.cos(ang), ez = Math.sin(ang);
    const sx = ex * (RX + 1.6), sz = ez * (RZ + 1.6);
    s.group.position.set(sx, 0, sz);
    s.group.rotation.y = Math.atan2(-sx, -sz); // face the middle of the table (characters look along +z)
    if (s.who) { s.who.userData.mood = v.stage === 'show' && v.runDone && sinceStage > (v.result.uncontested ? 1 : 3.6 + (v.result.board.length - v.result.shownBefore) * 1.5) && winners.includes(p.id) ? 'cheer' : null; A.stage3d.animateNoodle(s.who, t); }
    // Cards: two in front of the seat, dealt in from the middle at the start of a hand; folded cards slide away
    const cx = ex * (RX - 1.5), cz = ez * (RZ - 1.1), face = Math.atan2(-cx, -cz);
    const deal = v.stage === 'bet' && v.street === 0 ? ease((sinceStage + 1.4 - 0.1 * i) / 0.9) : 1;
    const res = v.result && v.result.players[p.id];
    const flip = v.stage === 'show' && res && res.hole ? easeIO((sinceStage - 0.4 - i * 0.2) / 0.6) : 0;
    const out = p.folded ? 0.55 : 1;
    s.cards.forEach((c, k) => {
      const off = (k - 0.5) * 0.8;
      const tx = cx + Math.cos(face) * off, tz = cz - Math.sin(face) * off;
      c.position.set(tx * deal * out, TABLE_Y + 0.12 + (1 - deal) * 2 + Math.sin(flip * Math.PI) * 0.6, tz * deal * out);
      c.rotation.set(0, face + (p.folded ? 0.6 + k * 0.4 : 0), flip * Math.PI);
      setFace(c, res && res.hole ? res.hole[k] : null);
      c.visible = !p.folded || v.stage !== 'show';
      c.children.forEach(m => { m.material.transparent = p.folded; m.material.opacity = p.folded ? 0.35 : 1; });
    });
    // Chip stack beside the cards: as tall as their chips
    const stx = ex * (RX - 0.55) + Math.cos(face) * 2.1, stz = ez * (RZ - 0.45) - Math.sin(face) * 2.1;
    const shownStack = v.stage === 'show' && res && sinceStage > 3.4 + (v.result.board.length - v.result.shownBefore) * 1.5 ? p.stack + res.won : p.stack;
    setStack(s.stack, chipsFor(shownStack), p.color);
    s.stack.position.set(stx, TABLE_Y + 0.14, stz);
    // What they've put in this hand, in front of them, sliding to the pot as each street ends
    const betN = p.put ? Math.max(1, Math.min(12, chipsFor(p.put))) : 0;
    setStack(s.bet, betN, p.color);
    const slide = v.stage === 'show' ? 1 : 0.15;
    const bx = ex * (RX - 2.6), bz = ez * (RZ - 2.0);
    s.bet.position.set(bx * (1 - slide * 0.75), TABLE_Y + 0.14, bz * (1 - slide * 0.75));
    s.bet.visible = !!betN && v.stage !== 'show';
    // Name, chips and status over each player
    const done = v.stage === 'show' && sinceStage > 3.4 + (v.result.board.length - v.result.shownBefore) * 1.5;
    let status;
    if (p.folded) status = 'folded';
    else if (v.stage === 'show') status = res ? (done && res.hand ? `${res.hand}${res.net ? ` · ${res.net > 0 ? '+' : '−'}${Math.abs(res.net).toLocaleString('en-US')}` : ''}` : res.odds != null ? `<em class="odds">${res.odds}% to win</em>` : res.hand || '') : '';
    else if (p.allIn) status = '<em class="allin">ALL IN</em>';
    else if (v.stage === 'bet' && A.serverNow() >= v.stageStart) status = p.locked ? '✓ moved' : '…';
    else if (v.stage === 'call' && p.toCall && A.serverNow() >= v.stageStart) status = p.locked ? '✓' : 'call or fold?';
    else status = p.action || '';
    const html = `<b>${p.name}</b><span>${Math.round(shownStack).toLocaleString('en-US')} chips${p.put && v.stage !== 'show' ? ` · in ${p.put.toLocaleString('en-US')}` : ''}</span><small>${status}</small>`;
    if (s.label.dataset.h !== html) { s.label.dataset.h = html; s.label.innerHTML = html; }
    s.label.classList.toggle('win', done && winners.includes(p.id));
    s.label.classList.toggle('out', p.folded);
    s.label.style.setProperty('--c', p.color);
    s.label.style.display = p.id === v.me ? 'none' : ''; // your own info is in the panel at the bottom
    const vv = new THREE.Vector3(sx, 4.4, sz).project(S.camera);
    s.label.style.transform = `translate(${(vv.x * 0.5 + 0.5) * S.wrap.clientWidth}px, ${(-vv.y * 0.5 + 0.5) * S.wrap.clientHeight}px) translate(-50%, -100%)`;
  });
  // The board: each new card flips up where it lands
  S.board.forEach((c, i) => {
    const card = v.board[i];
    if (card && !S.boardAt[i]) S.boardAt[i] = t;
    if (!card) S.boardAt[i] = 0;
    c.visible = !!card;
    if (!card) return;
    setFace(c, card);
    const k = easeIO((t - S.boardAt[i] - (i < 3 ? i * 0.18 : 0)) / 0.55);
    c.rotation.set(0, 0, k * Math.PI);
    c.position.y = TABLE_Y + 0.12 + Math.sin(k * Math.PI) * 0.9;
  });
  for (const [id, s] of S.seats) if (!ps.some(p => p.id === id)) { s.group.visible = false; s.label.style.display = 'none'; s.cards.forEach(c => c.visible = false); }
  // The pot: a pile in the middle that slides to the winner(s) at the showdown
  const potN = v.pot ? Math.min(36, chipsFor(v.pot) + 2) : 0;
  setStack(S.pot, potN, 0xd8263a);
  S.pot.visible = !!potN;
  if (v.stage === 'show' && winners.length) {
    const wi = ps.findIndex(p => p.id === winners[0]);
    const at = v.result.uncontested ? 0.6 : 3.4 + (v.result.board.length - v.result.shownBefore) * 1.5;
    const ang = Math.PI / 2 + ((wi - mine) / n) * Math.PI * 2, k = easeIO((sinceStage - at) / 0.9);
    S.pot.position.set(Math.cos(ang) * (RX - 1.2) * k, TABLE_Y + 0.14 + Math.sin(k * Math.PI) * 0.8, 0.95 + (Math.sin(ang) * (RZ - 0.9) - 0.95) * k);
    S.pot.visible = potN && k < 1;
  } else S.pot.position.set(0, TABLE_Y + 0.14, 0.95);
  // Camera: high over your shoulder, gently drifting
  S.camera.position.set(Math.sin(t * 0.12) * 1.2, 11.5, RZ + 10.5);
  S.camera.lookAt(0, TABLE_Y - 0.4, -0.6);
  S.renderer.render(S.scene, S.camera);
}

function update(host, view) {
  if (S && (S.key !== view.key || !host.contains(S.wrap))) stop();
  if (!S) { try { S = build(host); } catch { S = null; return false; } S.key = view.key; frame(); }
  S.view = view;
  return true;
}

A.poker3d = { update, stop };
