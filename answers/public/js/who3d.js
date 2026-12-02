// Who Am I?'s 3D table: everyone sits around a round game-night table under a hanging lamp, each with
// a card stuck to their forehead saying who they are. You sit nearest the camera, so you only see the
// back of yours (a big "?"). Questions pop up as speech bubbles over whoever asked, answers over whoever
// answered; a right guess turns the card green and they cheer, a wrong one gets a slump.
//   A.who3d.update(host, view) on every change · A.who3d.stop()
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const TABLE_Y = 1.55, R_TABLE = 3.1, R_SEAT = 4.5;

// ---------- the forehead card ----------
function wrapText(x, text, maxW, font) {
  for (let size = 64; size >= 26; size -= 4) {
    x.font = `800 ${size}px system-ui, sans-serif`;
    const words = String(text).split(' '), lines = [];
    let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    if (lines.length <= 2 && lines.every(l => x.measureText(l).width <= maxW)) return { lines, size };
  }
  return { lines: [String(text).slice(0, 18)], size: 26 };
}
function frontTex(name, emoji, got) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
  const x = cv.getContext('2d');
  x.fillStyle = got ? '#d9fbe3' : '#fffdf6'; x.beginPath(); x.roundRect(3, 3, 314, 174, 18); x.fill();
  x.strokeStyle = got ? '#2ecc71' : '#ff9f43'; x.lineWidth = 8; x.beginPath(); x.roundRect(10, 10, 300, 160, 14); x.stroke();
  x.font = '30px system-ui'; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(emoji || '', 20, 16);
  if (got) { x.fillStyle = '#2ecc71'; x.font = '800 30px system-ui'; x.textAlign = 'right'; x.fillText('✓', 298, 16); }
  x.fillStyle = '#231a10'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const { lines, size } = wrapText(x, name, 270);
  x.font = `800 ${size}px system-ui, sans-serif`;
  lines.forEach((l, i) => x.fillText(l, 160, 96 + (i - (lines.length - 1) / 2) * size * 1.05));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let backT = null;
function backTex() {
  if (backT) return backT;
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
  const x = cv.getContext('2d');
  x.fillStyle = '#fffdf6'; x.beginPath(); x.roundRect(3, 3, 314, 174, 18); x.fill();
  x.fillStyle = '#ff9f43'; x.beginPath(); x.roundRect(12, 12, 296, 156, 12); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3;
  for (let i = -200; i < 340; i += 22) { x.beginPath(); x.moveTo(i, 12); x.lineTo(i + 156, 168); x.stroke(); }
  x.fillStyle = '#fff'; x.font = '900 120px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 160, 96);
  backT = new THREE.CanvasTexture(cv); backT.colorSpace = THREE.SRGBColorSpace; return backT;
}
// A card held to the forehead: a thin board with the name on the front and the pattern on the back
function makeCard() {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(2.5, 1.4);
  const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: backTex() }));
  const back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: backTex() })); back.rotation.y = Math.PI; back.position.z = -0.02;
  g.add(front, back);
  g.userData = { front, key: null };
  return g;
}
function setCard(card, key, make) {
  if (card.userData.key === key) return;
  card.userData.key = key;
  const old = card.userData.front.material.map;
  card.userData.front.material.map = make();
  card.userData.front.material.needsUpdate = true;
  if (old && old !== backT) old.dispose();
}

// The sign in the middle of the table: the category, on both sides, turning slowly
function signTex(cat) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const x = cv.getContext('2d');
  x.fillStyle = '#1f1530'; x.beginPath(); x.roundRect(4, 4, 504, 152, 26); x.fill();
  x.strokeStyle = '#ff9f43'; x.lineWidth = 8; x.beginPath(); x.roundRect(12, 12, 488, 136, 20); x.stroke();
  x.fillStyle = '#ffd9a8'; x.font = '700 26px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText("WHO'S ON YOUR HEAD?", 256, 46);
  x.fillStyle = '#fff'; const { lines, size } = wrapText(x, `${cat.emoji} ${cat.name}`, 460); x.font = `800 ${Math.min(size, 50)}px system-ui`; x.fillText(lines.join(' '), 256, 104);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

let S = null;
function stop() { if (!S) return; cancelAnimationFrame(S.raf); S.ro.disconnect(); S.renderer.dispose(); S.wrap.remove(); S = null; }

function build(host) {
  const wrap = document.createElement('div');
  wrap.className = 'w3';
  wrap.innerHTML = '<canvas></canvas><div class="w3-labels"></div>';
  host.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: A.gfx.aa() });
  renderer.setPixelRatio(A.gfx.ratio(2));
  A.gfx.onChange(low => { try { renderer.setPixelRatio(A.gfx.ratio(2)); renderer.shadowMap.enabled = !low; } catch {} });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !A.gfx.low;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120c1c);
  scene.fog = new THREE.Fog(0x120c1c, 20, 44);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0x7a6a90, 0.6));
  scene.add(new THREE.HemisphereLight(0xffe6c8, 0x2a1838, 0.55));
  // The hanging lamp: a warm pool of light on the table
  const lamp = new THREE.SpotLight(0xffd9a0, 300, 40, 0.8, 0.55, 1.4);
  lamp.position.set(0, 11.5, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024);
  scene.add(lamp, lamp.target);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.2, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xff9f43, side: THREE.DoubleSide, roughness: 0.5 }));
  shade.position.set(0, 9.4, 0); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1cf })); bulb.position.set(0, 8.95, 0); scene.add(bulb);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); cord.position.set(0, 13.9, 0); scene.add(cord);
  // A cosy room: floor, round rug, string lights far behind
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x2a1a2a, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(7.6, 64), new THREE.MeshStandardMaterial({ color: 0x3d2a6b, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; rug.receiveShadow = true; scene.add(rug);
  const rugRing = new THREE.Mesh(new THREE.RingGeometry(6.9, 7.3, 64), new THREE.MeshBasicMaterial({ color: 0xff9f43 })); rugRing.rotation.x = -Math.PI / 2; rugRing.position.y = 0.02; scene.add(rugRing);
  const lights = new THREE.Group();
  for (let i = 0; i < 40; i++) {
    const a = Math.PI * (0.15 + 0.7 * i / 39), r = 16;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: [0xffd23f, 0xff7ac6, 0x6ee7ff, 0x9dff8a][i % 4] }));
    b.position.set(Math.cos(a) * r, 7 + Math.sin(i * 0.9) * 0.4, -Math.sin(a) * r); lights.add(b);
  }
  scene.add(lights);
  // The table: a round wooden top with a felt inlay, a thick edge and a pedestal
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.45 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(R_TABLE, R_TABLE, 0.22, 64), wood); top.position.y = TABLE_Y; top.castShadow = top.receiveShadow = true; scene.add(top);
  const felt = new THREE.Mesh(new THREE.CircleGeometry(R_TABLE - 0.35, 64), new THREE.MeshStandardMaterial({ color: 0x23704a, roughness: 0.95 })); felt.rotation.x = -Math.PI / 2; felt.position.y = TABLE_Y + 0.115; felt.receiveShadow = true; scene.add(felt);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, TABLE_Y - 0.1, 24), wood); post.position.y = (TABLE_Y - 0.1) / 2; scene.add(post);
  // On the table: the category sign, a deck of cards, a bowl of snacks
  const sign = new THREE.Group(); sign.position.set(0, TABLE_Y + 0.42, 0.6); sign.scale.setScalar(0.62); scene.add(sign); // a low tent card, so it hides nobody
  const signMat = new THREE.MeshBasicMaterial({ map: null, transparent: true });
  const signGeo = new THREE.PlaneGeometry(2.6, 0.81);
  const s1 = new THREE.Mesh(signGeo, signMat), s2 = new THREE.Mesh(signGeo, signMat); s2.rotation.y = Math.PI; sign.add(s1, s2);
  const deck = new THREE.Group(); deck.position.set(1.1, TABLE_Y + 0.12, 0.9); scene.add(deck);
  for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.9), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xff9f43 : 0xfffdf6 })); c.position.y = i * 0.014; c.rotation.y = (Math.random() - 0.5) * 0.15; deck.add(c); }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff5d8f, roughness: 0.4, side: THREE.DoubleSide }));
  bowl.position.set(-1.2, TABLE_Y + 0.62, -0.7); scene.add(bowl);
  for (let i = 0; i < 9; i++) { const pop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.9 })); const a = i * 2.4, r = 0.25 * Math.sqrt(i / 9); pop.position.set(-1.2 + Math.cos(a) * r, TABLE_Y + 0.6 + (i % 3) * 0.05, -0.7 + Math.sin(a) * r); scene.add(pop); }
  const ro = new ResizeObserver(() => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(wrap);
  return { wrap, renderer, scene, camera, ro, seats: new Map(), sign, signMat, signKey: null, view: null, raf: 0 };
}

function seatFor(p) {
  let s = S.seats.get(p.id);
  if (s && s.lookKey === JSON.stringify(p.look) + p.color) return s;
  if (s) { S.scene.remove(s.group); s.label.remove(); }
  s = { group: new THREE.Group(), label: document.createElement('div'), lookKey: JSON.stringify(p.look) + p.color, card: makeCard() };
  const woodM = new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.6 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.2), new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color).multiplyScalar(0.7), roughness: 0.7 })); seat.position.set(0, 0.95, -0.15);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.14), woodM); back.position.set(0, 1.7, -0.78);
  for (const [lx, lz] of [[-0.55, 0.4], [0.55, 0.4], [-0.55, -0.7], [0.55, -0.7]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95), woodM); leg.position.set(lx, 0.47, lz); s.group.add(leg); }
  seat.castShadow = back.castShadow = true;
  s.group.add(seat, back);
  if (A.stage3d && A.stage3d.makeNoodle) {
    try {
      s.who = A.stage3d.makeNoodle(p.color, p.look); s.who.userData.sitting = true; s.who.position.set(0, 1.02, -0.15); s.group.add(s.who);
      // The card sits on the forehead, facing out (in the head's own units: the head is a unit sphere)
      const head = s.who.userData.head;
      s.card.position.set(0, 1.15, 1.0); s.card.rotation.x = -0.18;
      s.card.scale.set(1 / head.scale.x * 0.85, 1 / head.scale.y * 0.85, 1);
      head.add(s.card);
    } catch {}
  }
  S.scene.add(s.group);
  s.label.className = 'w3-label'; S.wrap.querySelector('.w3-labels').appendChild(s.label);
  S.seats.set(p.id, s);
  return s;
}

const v3 = new THREE.Vector3();
function frame() {
  S.raf = requestAnimationFrame(frame);
  const v = S.view; if (!v) return;
  const t = performance.now() / 1000;
  const ps = v.players, n = ps.length, mine = Math.max(0, ps.findIndex(p => p.id === v.me));
  // The sign
  if (v.category && S.signKey !== v.category.id) { S.signKey = v.category.id; if (S.signMat.map) S.signMat.map.dispose(); S.signMat.map = signTex(v.category); S.signMat.needsUpdate = true; }
  S.sign.rotation.y = Math.sin(t * 0.35) * 0.25;
  S.sign.position.y = TABLE_Y + 0.42 + Math.sin(t * 1.3) * 0.03;
  const seen = new Set();
  ps.forEach((p, i) => {
    const s = seatFor(p); seen.add(p.id);
    // You sit at the front (toward the camera); everyone else around the far side, facing the middle
    // (the others sit in a curve across the far side, so their cards face you rather than side-on)
    const k = (i - mine + n) % n, m = n - 1, arc = Math.min(Math.PI * 1.2, m * 0.78);
    const ang = k === 0 ? Math.PI / 2 : m === 1 ? Math.PI * 1.5 : Math.PI * 1.5 + ((k - 1) / (m - 1) - 0.5) * arc;
    const x = Math.cos(ang) * R_SEAT, z = Math.sin(ang) * R_SEAT;
    s.group.position.set(x, 0, z);
    s.group.rotation.y = Math.atan2(-x, -z);
    const st = v.status[p.id] || {};
    if (s.who) {
      s.who.userData.mood = st.got ? 'cheer' : st.slump ? 'slump' : null;
      if (st.hop && st.hop !== s.hopSeen) { s.hopSeen = st.hop; s.who.userData.hopAt = t; }
      A.stage3d.animateNoodle(s.who, t);
    }
    // Your own card shows only its back to you (until you've got it or time's up)
    const isMe = p.id === v.me, hidden = isMe && !st.got && !v.over && n > 1;
    const name = v.cards[p.id];
    if (isMe && n === 1 && !st.got && !v.over) setCard(s.card, 'q', () => backTex());
    else if (hidden || !name) setCard(s.card, 'back', () => backTex());
    else setCard(s.card, name + (st.got ? ':got' : ''), () => frontTex(name, v.category ? v.category.emoji : '', !!st.got));
    // Once you've got yours (or time's up), your card turns round so you can see who you were
    const turn = isMe && n > 1 && (st.got || v.over) ? Math.PI : 0;
    s.card.rotation.y += (turn - s.card.rotation.y) * 0.08;
    // Label: name, plus a speech bubble when they've just asked, answered or guessed
    const hy = s.who ? s.who.userData.height + 0.2 : 2.8;
    v3.set(0, hy + 0.55, 0); s.group.localToWorld(v3); v3.project(S.camera);
    const w = S.wrap.clientWidth, h = S.wrap.clientHeight;
    s.label.style.transform = `translate(${(v3.x + 1) / 2 * w}px, ${(1 - v3.y) / 2 * h}px) translate(-50%, -100%)`;
    s.label.style.setProperty('--c', p.color);
    // (your own name tag would float over the middle of the table: you know which one is you)
    const tag = isMe && n > 1 ? '' : `<b>${A.escape(isMe ? 'You' : p.name)}</b>${st.tag ? `<small>${st.tag}</small>` : ''}`;
    const html = `${st.bubble ? `<div class="w3-bubble ${st.bubbleKind || ''}">${st.bubble}</div>` : ''}${tag}`;
    if (s.label.dataset.h !== html) { s.label.innerHTML = html; s.label.dataset.h = html; }
    s.label.style.display = v3.z < 1 ? 'block' : 'none';
  });
  for (const [id, s] of S.seats) if (!seen.has(id)) { S.scene.remove(s.group); s.label.remove(); S.seats.delete(id); }
  // The camera sits just behind your chair, looking across the table at everyone. Playing alone (a daily),
  // it's across the table from you instead, so you see yourself with the "?" card on your head.
  if (n === 1) { S.camera.position.set(1.4, 5.2, -4.4); S.camera.lookAt(0, 2.3, R_SEAT); }
  else { S.camera.position.set(0, 7.4, R_SEAT + 6.4); S.camera.lookAt(0, 1.9, -1.0); }
  S.renderer.render(S.scene, S.camera);
}

function update(host, view) {
  if (!S || !host.contains(S.wrap)) { stop(); S = build(host); S.raf = requestAnimationFrame(frame); }
  S.view = view;
}

A.who3d = { update, stop };
