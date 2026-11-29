// Clout in 3D: a game-show set. Two giant towers, each topped by a screen with the topic and how
// many people look it up a month; the challenger's number is hidden until the reveal, when it rolls
// up like a slot machine and its tower rises. Everyone still in stands between two pads,
// ▲ HIGHER and ▼ LOWER. At the reveal they walk onto the pad they picked, and the wrong pad's
// trapdoor drops open. A lifeline catches you; otherwise you fall through. Survivors cheer.
//   A.clout3d.update(host, view) every tick · A.clout3d.stop()
// view: { key, n, stage, champ, challenger, players: [{ id, color, look, name, alive, locked, pick, fate }], revealT0 }
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeIO = t => { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const full = n => Math.round(n).toLocaleString('en-US');
const big = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n);
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c }; return t;
}

let S = null; // the live scene

function stop() {
  if (!S) return;
  cancelAnimationFrame(S.raf); S.ro.disconnect(); S.renderer.dispose(); S.wrap.remove(); S = null;
}

// A topic screen: emoji, name, and the monthly lookups (or ? ? ?), drawn on a canvas
function drawScreen(tex, topic, number, color, hidden) {
  const c = tex.userData.c, x = c.getContext('2d'), W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141a33'); g.addColorStop(1, '#0a0d1c');
  x.fillStyle = g; x.beginPath(); x.roundRect(6, 6, W - 12, H - 12, 36); x.fill();
  x.lineWidth = 10; x.strokeStyle = color; x.shadowColor = color; x.shadowBlur = 30; x.stroke(); x.shadowBlur = 0;
  // LED dots for texture
  x.fillStyle = 'rgba(255,255,255,.03)'; for (let i = 20; i < W; i += 14) for (let j = 20; j < H; j += 14) x.fillRect(i, j, 3, 3);
  if (!topic) { tex.needsUpdate = true; return; }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '150px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillText(topic.emoji || '★', W / 2, 140);
  let fs = 74; x.font = `800 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`;
  while (x.measureText(topic.label).width > W - 80 && fs > 34) { fs -= 4; x.font = `800 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`; }
  x.fillStyle = '#ffffff'; x.fillText(topic.label, W / 2, 285);
  x.font = '800 104px "Bricolage Grotesque", system-ui, sans-serif';
  x.fillStyle = hidden ? '#8a90b8' : color; x.shadowColor = color; x.shadowBlur = hidden ? 0 : 24;
  x.fillText(hidden ? '? ? ?' : full(number), W / 2, 420); x.shadowBlur = 0;
  x.font = '600 36px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(hidden ? 'higher or lower?' : 'monthly searches', W / 2, 500);
  tex.needsUpdate = true;
}

function build(host) {
  const wrap = document.createElement('div');
  wrap.className = 'c3';
  wrap.innerHTML = '<canvas></canvas><div class="c3-labels"></div><div class="c3-ui"></div>';
  host.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: A.gfx.aa() });
  renderer.setPixelRatio(A.gfx.ratio(2));
  A.gfx.onChange(() => { try { renderer.setPixelRatio(A.gfx.ratio(2)); } catch {} });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06060f);
  scene.fog = new THREE.Fog(0x06060f, 30, 70);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0x8080b0, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 14, 12); scene.add(key);
  const pinkL = new THREE.PointLight(0xff2e88, 40, 30); pinkL.position.set(-7, 6, 4); scene.add(pinkL);
  const cyanL = new THREE.PointLight(0x2ee6d6, 40, 30); cyanL.position.set(7, 6, 4); scene.add(cyanL);

  // Stage: a glossy round platform with a neon rim, an LED wall behind
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(14, 14.5, 0.6, 96), new THREE.MeshStandardMaterial({ color: 0x14152a, metalness: 0.6, roughness: 0.25 }));
  floor.position.y = -0.3; scene.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(14.2, 0.1, 8, 128), new THREE.MeshBasicMaterial({ color: 0xff2e88 }));
  rim.rotation.x = Math.PI / 2; scene.add(rim);
  const wallTex = canvasTex(1024, 512, (x, W, H) => {
    x.fillStyle = '#07071a'; x.fillRect(0, 0, W, H);
    for (let i = 6; i < W; i += 16) for (let j = 6; j < H; j += 16) { const d = Math.hypot(i - W / 2, j - H * 0.45) / W; x.fillStyle = `hsla(${300 + d * 160},90%,${30 + 30 * Math.max(0, 0.6 - d)}%,${0.25 + 0.5 * Math.max(0, 0.7 - d)})`; x.beginPath(); x.arc(i, j, 4, 0, Math.PI * 2); x.fill(); }
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(56, 28), new THREE.MeshBasicMaterial({ map: wallTex }));
  wall.position.set(0, 12, -12); scene.add(wall);
  const vs = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshBasicMaterial({ map: canvasTex(256, 128, (x, W, H) => { x.font = '900 100px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.shadowColor = '#ff2e88'; x.shadowBlur = 20; x.fillText('VS', W / 2, H / 2 + 6); }), transparent: true }));
  vs.position.set(0, 11.5, -2); scene.add(vs);

  // The two towers and their screens
  const tower = (x, color) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 0.5, 6), new THREE.MeshStandardMaterial({ color: 0x1d1f38, metalness: 0.7, roughness: 0.3 }));
    base.position.y = 0.25;
    const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 2.6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, metalness: 0.3, roughness: 0.3, transparent: true, opacity: 0.92 }));
    col.geometry.translate(0, 0.5, 0); col.position.y = 0.5;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 2.9), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const tex = canvasTex(640, 560, () => {});
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 6.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    screen.position.set(0, 14.5, 0);
    g.add(base, col, cap, screen);
    g.position.set(x, 0, -3.5);
    scene.add(g);
    return { g, col, cap, screen, tex, color: '#' + new THREE.Color(color).getHexString(), h: 0.01 };
  };
  const left = tower(-7.2, 0xff2e88), right = tower(7.2, 0x2ee6d6);

  // The two pads, each with a trapdoor (two halves that swing down) over a dark pit
  const pad = (x, color, text) => {
    const g = new THREE.Group();
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 6, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }));
    pit.position.y = -3; g.add(pit);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.14, 10, 64), new THREE.MeshBasicMaterial({ color }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    const doors = [-1, 1].map(s => {
      const hinge = new THREE.Group(); hinge.position.set(s * 2.3, 0.02, 0);
      const half = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.12, 40, 1, false, s > 0 ? Math.PI : 0, Math.PI), new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.35), emissive: color, emissiveIntensity: 0.25, metalness: 0.5, roughness: 0.4 }));
      half.position.x = -s * 2.3; hinge.add(half); g.add(hinge);
      return hinge;
    });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(340, 110, (x, W, H) => { x.font = '900 64px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.fillText(text, W / 2, H / 2 + 4); }), transparent: true }));
    label.rotation.x = -Math.PI / 2; label.position.set(0, 0.12, 3.1); g.add(label);
    g.position.set(x, 0, 6.4); scene.add(g);
    return { g, doors, x, open: 0 };
  };
  const pads = { higher: pad(-2.8, 0x7dffb0, '▲ HIGHER'), lower: pad(2.8, 0xff4d6d, '▼ LOWER') }; // the calls on the new topic (right)

  // Confetti for the survivors
  const MAXP = 600, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const conf = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.32, vertexColors: true, toneMapped: false, fog: false })); conf.frustumCulled = false; scene.add(conf);
  let pn = 0;
  const burst = (x, z) => { pGeo.attributes.color.needsUpdate = true; for (let k = 0; k < 140; k++) { const i = pn; pn = (pn + 1) % MAXP; pPos.set([x + (Math.random() - 0.5) * 3, 6 + Math.random() * 2, z + (Math.random() - 0.5) * 3], i * 3); pVel.set([(Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3], i * 3); const c = new THREE.Color().setHSL(Math.random(), 1, 0.65); pCol.set([c.r, c.g, c.b], i * 3); pLife[i] = 2 + Math.random(); } };

  const ro = new ResizeObserver(() => { const w = wrap.clientWidth || 800, h = wrap.clientHeight || 500; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(wrap);
  return { wrap, renderer, scene, camera, ro, left, right, pads, burst, pPos, pVel, pLife, pGeo, MAXP, actors: new Map(), view: null, raf: 0, last: performance.now() / 1000, shown: {} };
}

function actor(p) {
  let a = S.actors.get(p.id);
  if (a && a.lookKey === p.color + JSON.stringify(p.look)) return a;
  if (a) { S.scene.remove(a.n); a.label.remove(); }
  const n = A.stage3d.makeNoodle(p.color, p.look);
  n.scale.setScalar(0.95);
  S.scene.add(n);
  const label = document.createElement('div'); label.className = 'c3-label';
  S.wrap.querySelector('.c3-labels').appendChild(label);
  a = { n, label, lookKey: p.color + JSON.stringify(p.look), x: 0, z: 1, y: 0, fall: 0, vy: 0, spin: 0 };
  S.actors.set(p.id, a);
  return a;
}

function frame() {
  S.raf = requestAnimationFrame(frame);
  const now = performance.now() / 1000, dt = Math.min(0.05, now - S.last); S.last = now;
  const v = S.view; if (!v) return;
  const t = now, sinceReveal = v.stage === 'reveal' ? (performance.now() - v.revealT0) / 1000 : -1;
  // Towers: champion at its height; challenger rises with the roll during the reveal
  const maxV = Math.max(v.champ ? v.champ.views : 1, v.challenger ? v.challenger.views : 1);
  const hOf = n => 0.6 + Math.sqrt(n / maxV) * 10;
  const rollK = sinceReveal < 0 ? 0 : easeIO(sinceReveal / 1.6);
  const wantL = v.champ ? hOf(v.champ.views) : 0.6, wantR = sinceReveal < 0 ? 0.6 : 0.6 + (hOf(v.challenger.views) - 0.6) * rollK;
  S.left.h += (wantL - S.left.h) * Math.min(1, dt * 4); S.right.h += (wantR - S.right.h) * Math.min(1, dt * 10);
  for (const tw of [S.left, S.right]) { tw.col.scale.y = Math.max(0.01, tw.h); tw.cap.position.y = 0.5 + tw.h + 0.09; }
  // Screens (redraw only when what they show changes; the challenger's number while it rolls)
  const kL = v.champ ? v.champ.label + v.champ.views : '', kR = v.challenger ? v.challenger.label + (sinceReveal < 0 ? 'hidden' : Math.round(v.challenger.views * rollK)) : '';
  if (S.shown.L !== kL) { S.shown.L = kL; drawScreen(S.left.tex, v.champ, v.champ && v.champ.views, S.left.color, false); }
  if (S.shown.R !== kR) { S.shown.R = kR; drawScreen(S.right.tex, v.challenger, v.challenger && v.challenger.views * rollK, S.right.color, sinceReveal < 0); }
  for (const tw of [S.left, S.right]) tw.screen.position.y = 14.5 + Math.sin(t * 1.2 + tw.g.position.x) * 0.12;
  // Trapdoors: the wrong side opens after the roll lands (unless everyone missed)
  const landed = sinceReveal > 1.75;
  for (const [side, pd] of Object.entries(S.pads)) {
    const open = landed && v.answer && side !== v.answer && !v.everyone;
    pd.open += ((open ? 1 : 0) - pd.open) * Math.min(1, dt * 7);
    pd.doors.forEach((d, i) => { d.rotation.z = (i ? 1 : -1) * pd.open * 1.75; }); // swing down into the pit
  }
  if (landed && !S.cheered) { S.cheered = true; if (v.answer && S.pads[v.answer]) S.burst(S.pads[v.answer].x, 6.4); }
  // People: in the middle row while picking; on their pad at the reveal; the wrong pad drops them
  const alive = v.players.filter(p => p.alive || p.fate === 'out');
  const row = alive.filter(p => !(sinceReveal >= 0 && p.pick));
  const tags = [];
  alive.forEach(p => {
    const a = actor(p), n = a.n, u = n.userData;
    let tx, tz;
    if (sinceReveal >= 0 && p.pick) {
      const team = alive.filter(q => q.pick === p.pick), k = team.indexOf(p), per = Math.ceil(Math.sqrt(team.length));
      tx = S.pads[p.pick].x + ((k % per) - (per - 1) / 2) * 1.2; tz = 6.4 + (Math.floor(k / per) - (Math.ceil(team.length / per) - 1) / 2) * 1.2;
    } else {
      const k = row.indexOf(p), spread = Math.min(1.6, 14 / Math.max(1, row.length));
      tx = (k - (row.length - 1) / 2) * spread; tz = 0.6;
    }
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
    if (d > 0.03 && a.fall === 0) { const step = Math.min(d, 4.2 * dt); a.x += dx / d * step; a.z += dz / d * step; u.stride = (u.stride || 0) + step / 0.4 * Math.PI * 0.5; n.rotation.y += (Math.atan2(dx, dz) - n.rotation.y) * 0.2; }
    else n.rotation.y += (0 - n.rotation.y) * 0.1;
    u.walk = (u.walk || 0) + ((d > 0.03 && a.fall === 0 ? 1 : 0) - (u.walk || 0)) * Math.min(1, dt * 8);
    // The drop: out players fall through the open trapdoor, spinning; a lifeline catches you halfway
    const onOpen = p.pick && S.pads[p.pick] && S.pads[p.pick].open > 0.6;
    if (onOpen && (p.fate === 'out' || p.fate === 'saved')) {
      if (a.fall === 0) { a.fall = 1; a.vy = 0; }
      if (p.fate === 'saved' && a.y < -1.6) { a.vy = Math.min(a.vy + 30 * dt, 8); if (!a.caught) { a.caught = true; } }
      else a.vy -= 22 * dt;
      a.y += a.vy * dt; a.spin += dt * 8;
      if (p.fate === 'saved' && a.caught && a.y >= 0) { a.y = 0; a.vy = 0; a.fall = 0; a.caught = false; a.spin = 0; u.hopAt = t; }
      n.rotation.z = p.fate === 'out' ? Math.sin(a.spin) * 0.6 : 0;
    } else if (a.fall === 0) { a.y = 0; n.rotation.z = 0; }
    n.visible = a.y > -7;
    u.mood = landed && p.fate === 'right' ? 'cheer' : null;
    n.position.set(a.x, a.y, a.z);
    A.stage3d.animateNoodle(n, t);
    // Name label over the head; lifeline and lock-in marks
    const lab = `${p.name}${p.locked && sinceReveal < 0 ? ' ✓' : ''}${p.lifeline ? ' 🛟' : ''}`;
    if (a.label.dataset.t !== lab) { a.label.dataset.t = lab; a.label.textContent = lab; }
    const vv = new THREE.Vector3(a.x, a.y + 2.9, a.z).project(S.camera);
    a.label.style.opacity = n.visible ? '' : 0;
    a.label.style.setProperty('--c', p.color);
    tags.push({ el: a.label, x: (vv.x * 0.5 + 0.5) * S.wrap.clientWidth, y: (-vv.y * 0.5 + 0.5) * S.wrap.clientHeight });
  });
  A.placeTags(tags); // never let two names sit on top of each other
  for (const [id, a] of S.actors) if (!alive.some(p => p.id === id)) { a.n.visible = false; a.label.style.opacity = 0; }
  // Confetti
  for (let i = 0; i < S.MAXP; i++) {
    if (S.pLife[i] <= 0) { S.pPos[i * 3 + 1] = -99; continue; }
    S.pLife[i] -= dt; S.pVel[i * 3 + 1] -= 4 * dt;
    S.pPos[i * 3] += S.pVel[i * 3] * dt; S.pPos[i * 3 + 1] += S.pVel[i * 3 + 1] * dt; S.pPos[i * 3 + 2] += S.pVel[i * 3 + 2] * dt;
  }
  S.pGeo.attributes.position.needsUpdate = true;
  // Camera: a slow drift, pushing in a little on the drop
  const push = landed ? easeIO((sinceReveal - 1.75) / 0.8) : 0;
  S.camera.position.set(Math.sin(t * 0.15) * 2, 11 - push * 0.6, 28 - push * 2.5);
  S.camera.lookAt(0, 7.2 - push * 0.6, 0);
  S.renderer.render(S.scene, S.camera);
}

function update(host, view) {
  if (!A.stage3d || !A.stage3d.makeNoodle) return false;
  if (S && (S.key !== view.key || !host.contains(S.wrap))) stop();
  if (!S) {
    try { S = build(host); } catch { S = null; return false; }
    S.key = view.key;
    frame();
  }
  if (!S.view || S.view.n !== view.n || S.view.stage !== view.stage) { S.cheered = false; for (const a of S.actors.values()) { a.fall = 0; a.y = 0; a.caught = false; } }
  S.view = view;
  return true;
}

A.clout3d = { update, stop, ui: () => S && S.wrap.querySelector('.c3-ui') };
