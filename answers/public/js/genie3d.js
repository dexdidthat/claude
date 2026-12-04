// The Genie, in 3D: a big blue genie with a curly mustache and a feathered turban, floating out of a gold
// lamp on a trail of smoke. He strikes a pose for each moment of the game:
//   ask (one hand out, asking), think (hand on chin), guess (fingers to his temples, reading your mind),
//   win (arms up, spinning), lose (head in his hands).
//   A.genie3d.mount(el) · A.genie3d.mood(name) · A.genie3d.stop() · A.genie3d.build() → { group, animate(t, dt) }
import * as THREE from '../vendor/three.module.min.js';

const A = window.A;
const INK = 0x1d1a2e;
const SKIN = 0x5fb4ff, SKIN_D = 0x3d8ee0, GOLD = 0xf2c14e, VEST = 0x8a3ffc, TURBAN = 0xff4f8b;

const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([90, 160, 215, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
// A shape with an ink outline (a slightly bigger copy, inside out)
function inked(geo, color, k = 0.06, mat) {
  const m = new THREE.Mesh(geo, mat || toon(color));
  const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(1 + k); m.add(o);
  return m;
}
const at = (o, x, y, z, s) => { o.position.set(x, y, z); if (s != null) (Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s)); return o; };
const SPH = new THREE.SphereGeometry(1, 32, 20);

function build() {
  const root = new THREE.Group();

  // ---------- the lamp, on a velvet cushion ----------
  const lamp = new THREE.Group(); root.add(lamp);
  const cushion = inked(new THREE.SphereGeometry(1, 32, 16), 0xb0306a, 0.03); at(cushion, 0, 0.28, 0, [1.7, 0.32, 1.2]); lamp.add(cushion);
  for (const [x, z] of [[-1.45, 0.95], [1.45, 0.95], [-1.45, -0.95], [1.45, -0.95]]) { const ts = inked(new THREE.ConeGeometry(0.1, 0.32, 10), GOLD, 0.12); at(ts, x * 0.92, 0.18, z * 0.82); lamp.add(ts); }
  const gold = toon(GOLD, { emissive: 0x3a2400 });
  const pot = inked(new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.5, 0.06], [0.78, 0.22], [0.86, 0.38], [0.7, 0.55], [0.32, 0.64], [0.26, 0.74], [0, 0.76]].map(p => new THREE.Vector2(...p)), 40), GOLD, 0.05, gold);
  at(pot, 0, 0.5, 0); lamp.add(pot);
  const knob = inked(SPH, GOLD, 0.1, gold); at(knob, 0, 1.32, 0, 0.11); lamp.add(knob);
  const spoutCurve = new THREE.CatmullRomCurve3([[0.6, 0.85, 0], [1.1, 0.95, 0], [1.5, 1.2, 0], [1.75, 1.42, 0]].map(p => new THREE.Vector3(...p)));
  const spout = inked(new THREE.TubeGeometry(spoutCurve, 24, 0.11, 12), GOLD, 0.12, gold); lamp.add(spout);
  const handle = inked(new THREE.TorusGeometry(0.32, 0.06, 10, 30, Math.PI * 1.3), GOLD, 0.15, gold); at(handle, -0.86, 0.95, 0); handle.rotation.z = Math.PI * 0.35; lamp.add(handle);
  lamp.position.set(0.3, 0, 0.8);

  // ---------- the smoke trail, from the spout up to his waist ----------
  const tail = new THREE.Group(); root.add(tail);
  const puffMat = toon(SKIN), puffs = [];
  for (let i = 0; i < 16; i++) { const p = inked(SPH, SKIN, 0.05, puffMat); tail.add(p); puffs.push(p); }

  // ---------- the genie ----------
  const g = new THREE.Group(); root.add(g);
  const skin = toon(SKIN);
  // torso: a narrow waist swelling to a round belly and big shoulders
  const torso = inked(new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.72, 0.35], [0.92, 0.75], [0.92, 1.1], [1.0, 1.45], [0.9, 1.75], [0.55, 1.95], [0.28, 2.02], [0, 2.04]].map(p => new THREE.Vector2(...p)), 40), SKIN, 0.035, skin);
  at(torso, 0, 2.1, 0); g.add(torso);
  // an open purple vest with gold trim
  const vest = new THREE.Mesh(new THREE.LatheGeometry([[0.5, 0.75], [0.97, 0.78], [0.99, 1.1], [1.06, 1.45], [0.96, 1.76], [0.6, 1.98]].map(p => new THREE.Vector2(...p)), 40, Math.PI * 0.32, Math.PI * 1.36), toon(VEST, { side: THREE.DoubleSide }));
  at(vest, 0, 2.1, 0); g.add(vest);
  const belt = inked(new THREE.TorusGeometry(0.66, 0.1, 10, 40), GOLD, 0.06, gold); belt.rotation.x = Math.PI / 2; at(belt, 0, 2.4, 0); g.add(belt);
  const buckle = inked(new THREE.SphereGeometry(0.14, 16, 10), 0xff4f8b, 0.1); at(buckle, 0, 2.42, 0.68); g.add(buckle);

  // head
  const head = new THREE.Group(); head.position.set(0, 4.55, 0.05); g.add(head);
  const skull = inked(SPH, SKIN, 0.04, skin); skull.scale.set(0.66, 0.7, 0.62); head.add(skull);
  const nose = inked(SPH, SKIN_D, 0.08); at(nose, 0, -0.02, 0.62, [0.17, 0.15, 0.16]); head.add(nose);
  const ears = [-1, 1].map(s => { const e = inked(new THREE.ConeGeometry(0.13, 0.38, 12), SKIN, 0.08, skin); at(e, s * 0.66, 0.08, -0.02); e.rotation.z = -s * 1.25; head.add(e); return e; });
  const hoop = inked(new THREE.TorusGeometry(0.1, 0.025, 8, 24), GOLD, 0.2, gold); at(hoop, 0.7, -0.15, 0.02); hoop.rotation.y = Math.PI / 2; head.add(hoop);
  // eyes with eyelids (for blinking and moods) and big black brows
  const eyes = [], lids = [], pupils = [], brows = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(SPH, toon(0xffffff)); at(eye, s * 0.22, 0.17, 0.5, [0.14, 0.18, 0.1]); head.add(eye); eyes.push(eye);
    const ring = new THREE.Mesh(SPH, inkMat); ring.scale.setScalar(1.18); eye.add(ring);
    const pupil = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: INK })); at(pupil, s * 0.22, 0.15, 0.59, [0.06, 0.075, 0.04]); head.add(pupil); pupils.push(pupil);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(SKIN_D)); at(lid, s * 0.22, 0.17, 0.5, [0.155, 0.195, 0.115]); head.add(lid); lids.push(lid);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 10), new THREE.MeshBasicMaterial({ color: INK })); brow.rotation.z = Math.PI / 2; at(brow, s * 0.22, 0.43, 0.53); head.add(brow); brows.push(brow);
  }
  // a big curly mustache and a wide grin
  const stache = new THREE.Group(); stache.position.set(0, -0.15, 0.6); head.add(stache);
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [s * 0.2, -0.05, -0.02], [s * 0.4, 0.02, -0.08], [s * 0.48, 0.16, -0.1], [s * 0.4, 0.22, -0.1]].map(p => new THREE.Vector3(...p)));
    const half = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.055, 10), new THREE.MeshBasicMaterial({ color: INK }));
    stache.add(half);
    const bulb = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: INK })); at(bulb, s * 0.1, -0.02, 0, [0.12, 0.08, 0.07]); stache.add(bulb);
  }
  const mouth = new THREE.Group(); mouth.position.set(0, -0.34, 0.52); head.add(mouth);
  const grin = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0x4a1030 })); mouth.add(grin);
  const teeth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff })); teeth.position.set(0, -0.03, 0.005); mouth.add(teeth);
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.08, 20, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6f91 })); tongue.position.set(0, -0.12, 0.006); mouth.add(tongue);
  // the turban: wraps of pink cloth, a gold band, a ruby and a feather
  const turban = new THREE.Group(); turban.position.set(0, 0.48, -0.02); head.add(turban);
  const cloth = toon(TURBAN);
  const dome = inked(SPH, TURBAN, 0.05, cloth); dome.scale.set(0.72, 0.5, 0.68); turban.add(dome);
  for (let i = 0; i < 3; i++) { const w = inked(new THREE.TorusGeometry(0.62 - i * 0.12, 0.13, 10, 36), TURBAN, 0.05, cloth); w.rotation.x = Math.PI / 2 + 0.12 * (i - 1); w.position.y = 0.02 + i * 0.16; turban.add(w); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.035, 8, 40), gold); band.rotation.x = Math.PI / 2; band.position.y = -0.08; turban.add(band);
  const ruby = inked(new THREE.OctahedronGeometry(0.15), 0xff2e55, 0.12, toon(0xff2e55, { emissive: 0x550010 })); at(ruby, 0, 0.12, 0.68); turban.add(ruby);
  const feather = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), toon(0xffe27a)); at(feather, 0.05, 0.62, 0.45, [0.09, 0.42, 0.04]); feather.rotation.z = -0.4; turban.add(feather);

  // arms: shoulder → elbow → hand, rebuilt as the pose changes; gold cuffs and round hands
  const arms = [-1, 1].map(s => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), skin); g.add(mesh);
    const ink = new THREE.Mesh(new THREE.BufferGeometry(), inkMat); g.add(ink);
    const hand = inked(SPH, SKIN, 0.08, skin); hand.scale.setScalar(0.24); g.add(hand);
    const thumb = inked(SPH, SKIN, 0.12, skin); at(thumb, s * -0.55, 0.45, 0.4, [0.38, 0.5, 0.38]); hand.add(thumb);
    const cuff = inked(new THREE.TorusGeometry(0.17, 0.06, 8, 24), GOLD, 0.1, gold); g.add(cuff);
    return { s, mesh, ink, hand, cuff, cur: new THREE.Vector3(s * 1.4, 3.3, 0.5), goal: new THREE.Vector3() };
  });
  const shoulder = s => new THREE.Vector3(s * 0.9, 3.75, 0);
  function shapeArm(a) {
    const sh = shoulder(a.s), h = a.cur;
    const mid = sh.clone().lerp(h, 0.5); mid.x += a.s * 0.35; mid.y -= 0.25; mid.z -= 0.1;
    const curve = new THREE.CatmullRomCurve3([sh, mid, h]);
    a.mesh.geometry.dispose(); a.mesh.geometry = new THREE.TubeGeometry(curve, 16, 0.17, 10);
    a.ink.geometry.dispose(); a.ink.geometry = new THREE.TubeGeometry(curve, 16, 0.2, 10);
    a.hand.position.copy(h);
    const dir = h.clone().sub(curve.getPoint(0.85)).normalize();
    a.cuff.position.copy(curve.getPoint(0.86)); a.cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  }

  // the mind-reading swirl around his head
  const swirl = new THREE.Group(); swirl.position.set(0, 4.7, 0); g.add(swirl);
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.95 + i * 0.22, 0.03, 6, 60, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: [0xffe27a, 0xff7ac6, 0x7dffe6][i], transparent: true, opacity: 0 })); r.rotation.x = Math.PI / 2 - 0.3; swirl.add(r); }
  // sparkles for a win
  const stars = [];
  for (let i = 0; i < 14; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: [0xffe27a, 0xffffff, 0xff7ac6][i % 3], transparent: true, opacity: 0 })); root.add(st); stars.push(st); }

  // ---------- poses ----------
  // hands [left, right] in the genie's space; brows: lift; lids: 0 open → 1 shut; head tilt
  const POSES = {
    ask: { hands: [[-1.15, 2.55, 0.45], [1.75, 3.9, 0.75]], brow: 0.05, lid: 0.15, tilt: [0.05, 0.12, -0.08], look: [0.3, 0], mouth: 1 },
    think: { hands: [[-0.35, 3.15, 0.85], [0.22, 4.08, 0.72]], brow: 0.12, lid: 0.25, tilt: [-0.15, -0.25, 0.12], look: [-0.25, 0.6], mouth: 0.5 },
    guess: { hands: [[-0.62, 4.75, 0.38], [0.62, 4.75, 0.38]], brow: -0.06, lid: 0.95, tilt: [0.05, 0, 0], look: [0, 0], mouth: 0.6 },
    win: { hands: [[-1.5, 5.6, 0.3], [1.5, 5.6, 0.3]], brow: 0.14, lid: 0, tilt: [-0.18, 0, 0], look: [0, 0.3], mouth: 1.4 },
    lose: { hands: [[-0.55, 4.95, 0.55], [0.55, 4.95, 0.55]], brow: -0.12, lid: 0.55, tilt: [0.32, 0, 0], look: [0, -0.5], mouth: 0.15 },
  };
  let mood = 'ask', moodAt = 0, blinkAt = 2;
  const st = { brow: 0, lid: 0, tx: 0, ty: 0, tz: 0, lx: 0, ly: 0, mouth: 1, glow: 0, float: 0 };
  const ease = (cur, goal, k) => cur + (goal - cur) * k;

  function animate(t, dt) {
    const P = POSES[mood] || POSES.ask, k = 1 - Math.exp(-dt * 7);
    // float and sway
    const lift = mood === 'lose' ? -0.35 : mood === 'win' ? 0.35 : 0;
    st.float = ease(st.float, lift, k);
    g.position.y = st.float + Math.sin(t * 1.6) * 0.12;
    g.rotation.z = Math.sin(t * 0.9) * 0.04;
    g.rotation.y = mood === 'win' ? Math.sin((t - moodAt) * 5) * 0.5 : Math.sin(t * 0.6) * 0.12;
    // arms
    arms.forEach((a, i) => {
      const h = P.hands[i];
      a.goal.set(h[0], h[1], h[2]);
      if (mood === 'ask' && i === 1) a.goal.y += Math.sin(t * 2.2) * 0.12;
      if (mood === 'guess') { a.goal.x += Math.sin(t * 9 + i) * 0.03; }
      if (mood === 'win') { a.goal.y += Math.sin(t * 8 + i * Math.PI) * 0.2; }
      a.cur.lerp(a.goal, k);
      shapeArm(a);
    });
    // face
    st.brow = ease(st.brow, P.brow + (mood === 'think' ? Math.sin(t * 2) * 0.03 : 0), k);
    brows.forEach((b, i) => { b.position.y = 0.43 + st.brow + (mood === 'think' && i === 1 ? 0.06 : 0); b.rotation.z = Math.PI / 2 + (i ? -1 : 1) * (mood === 'lose' ? -0.35 : mood === 'guess' ? 0.25 : 0.05); });
    let lid = P.lid;
    if (t > blinkAt) { if (t > blinkAt + 0.14) blinkAt = t + 2 + Math.random() * 3; else lid = 1; }
    st.lid = ease(st.lid, lid, Math.min(1, k * 2));
    lids.forEach(l => { l.rotation.x = -Math.PI / 2 + st.lid * Math.PI * 0.55 - 0.3; });
    st.lx = ease(st.lx, P.look[0] + (mood === 'think' ? Math.sin(t * 1.3) * 0.3 : 0), k); st.ly = ease(st.ly, P.look[1], k);
    pupils.forEach((p, i) => { p.position.x = (i ? 1 : -1) * 0.22 + st.lx * 0.05; p.position.y = 0.15 + st.ly * 0.06; });
    st.tx = ease(st.tx, P.tilt[0], k); st.ty = ease(st.ty, P.tilt[1], k); st.tz = ease(st.tz, P.tilt[2], k);
    head.rotation.set(st.tx, st.ty, st.tz + (mood === 'think' ? Math.sin(t * 1.1) * 0.05 : 0));
    st.mouth = ease(st.mouth, P.mouth, k);
    mouth.scale.set(0.8 + st.mouth * 0.25, Math.max(0.15, st.mouth), 1);
    stache.rotation.z = Math.sin(t * 3) * 0.04; stache.scale.y = 1 + (mood === 'win' ? Math.sin(t * 12) * 0.12 : 0);
    feather.rotation.z = -0.4 + Math.sin(t * 2.4) * 0.15;
    // the swirl while he reads your mind
    st.glow = ease(st.glow, mood === 'guess' ? 1 : 0, k);
    swirl.children.forEach((r, i) => { r.material.opacity = st.glow * 0.85; r.rotation.z = t * (1.5 + i * 0.6) * (i % 2 ? -1 : 1); });
    swirl.scale.setScalar(1 + Math.sin(t * 6) * 0.03);
    // sparkles fountain up on a win
    stars.forEach((s, i) => {
      const life = ((t - moodAt) * 0.8 + i / stars.length) % 1;
      const on = mood === 'win';
      s.material.opacity = on ? (1 - life) : Math.max(0, s.material.opacity - dt * 3);
      const a = i * 2.4;
      s.position.set(Math.cos(a) * (0.8 + life * 2.2), 4 + life * 3 + g.position.y, Math.sin(a) * (0.8 + life * 1.2));
      s.rotation.set(t * 3, t * 2, 0);
    });
    // the smoke trail: from the spout tip, swirling up to his waist
    const tip = new THREE.Vector3(1.75, 1.42, 0).add(lamp.position), waist = new THREE.Vector3(0, 2.25 + g.position.y, 0);
    puffs.forEach((p, i) => {
      const u = i / (puffs.length - 1);
      const x = THREE.MathUtils.lerp(tip.x, waist.x, u) + Math.sin(u * Math.PI) * 0.9 + Math.sin(t * 2 + u * 6) * 0.08 * (1 - u);
      const y = THREE.MathUtils.lerp(tip.y, waist.y, Math.pow(u, 0.8));
      const z = THREE.MathUtils.lerp(tip.z, waist.z, u) + Math.sin(u * Math.PI) * 0.35;
      p.position.set(x, y, z);
      p.scale.setScalar(0.1 + Math.pow(u, 1.4) * 0.5 + Math.sin(t * 3 + i) * 0.015);
    });
  }
  function setMood(m) { if (m !== mood) { mood = m; moodAt = performance.now() / 1000; } }
  animate(0.5, 1);
  return { group: root, animate, setMood };
}

// ---------- on screen ----------
let V = null;
function mount(el) {
  if (V && V.el === el) return;
  stop();
  const renderer = new THREE.WebGLRenderer({ antialias: A.gfx ? A.gfx.aa() : true, alpha: true });
  renderer.setPixelRatio(A.gfx ? A.gfx.ratio(2) : Math.min(2, devicePixelRatio));
  renderer.setClearColor(0, 0);
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a5cff, 1.6));
  const key = new THREE.DirectionalLight(0xfff2dd, 2.0); key.position.set(4, 8, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7ac6, 1.4); rim.position.set(-6, 5, -6); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const genie = build(); scene.add(genie.group);
  // a soft glow on the floor under the lamp
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,120,.55)'); gr.addColorStop(1, 'rgba(255,214,120,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(0.3, 0.01, 0.8); scene.add(pool);
  const fit = () => {
    const w = el.clientWidth || 400, h = el.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // keep the whole genie in view whatever the shape of the box
    const dist = Math.max(15.5, 15.5 / Math.min(1, camera.aspect * 1.15));
    camera.position.set(0, 3.6, dist); camera.lookAt(0, 3.1, 0); camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(fit); ro.observe(el); fit();
  const clock = new THREE.Clock();
  V = { el, renderer, scene, camera, genie, ro };
  const loop = () => {
    V.raf = requestAnimationFrame(loop);
    if (!el.isConnected || el.offsetParent === null) return;
    const dt = Math.min(0.05, clock.getDelta());
    genie.animate(clock.elapsedTime, dt);
    renderer.render(scene, camera);
  };
  loop();
}
function stop() {
  if (!V) return;
  cancelAnimationFrame(V.raf); V.ro.disconnect();
  V.renderer.dispose(); V.renderer.domElement.remove();
  V = null;
}
A.genie3d = { mount, stop, build, mood: m => V && V.genie.setMood(m) };
if (A.onGenie3d) A.onGenie3d();
