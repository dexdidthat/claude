// Mini-game: Odd One Out. Everyone hunts in the same moving crowd at the same moment;
// one face is completely different, and the first to tap it wins the round. 3 rounds.
(() => {
  const { $ } = A;
  const FW = 1040, FH = 600; // one field size for everyone, so the crowd is identical on every screen
  const FREEZE_MS = 1500;

  const EYES = ['dots', 'big', 'sleepy', 'angry'];
  const MOUTHS = ['smile', 'open', 'flat', 'grin'];
  const EXTRAS = ['none', 'antenna', 'bow', 'horns', 'leaf'];
  const COLORS = ['#ffcf3f', '#ff9fbd', '#6fd8cb'];
  const ROUND_INFO = ['The Parade', 'The Swarm', 'The Whirlpool'];

  let g = null; // local state for the current game

  // ---------- seeded random ----------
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
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const other = (r, arr, not) => pick(r, arr.filter(v => v !== not));
  const wrap = (v, size, pad) => ((((v + pad) % (size + 2 * pad)) + size + 2 * pad) % (size + 2 * pad)) - pad;

  // ---------- the crowds ----------
  // The odd one is a whole different face: new eyes, new mouth and a different accessory.
  function makeWave(seed, w) {
    const r = rng(seed * 7 + w * 1013 + 1);
    const decoy = { eyes: pick(r, EYES), mouth: pick(r, MOUTHS), extra: pick(r, EXTRAS) };
    const target = { eyes: other(r, EYES, decoy.eyes), mouth: other(r, MOUTHS, decoy.mouth), extra: other(r, EXTRAS, decoy.extra) };

    const blobs = [];
    if (w === 0) {
      // The Parade: lanes drifting left and right, piled on top of each other.
      const lanes = 15, rad = 25;
      for (let lane = 0; lane < lanes; lane++) {
        const dir = lane % 2 ? -1 : 1, speed = 36 + r() * 34;
        const count = 44 + Math.floor(r() * 8);
        for (let i = 0; i < count; i++) {
          blobs.push({ kind: 'lane', x: r() * (FW + 2 * rad), y: (lane + 0.5) * FH / lanes + (r() - 0.5) * 26,
            r: rad, vx: dir * speed * (0.85 + r() * 0.3), phase: r() * 6.28 });
        }
      }
    } else if (w === 1) {
      // The Swarm: everyone wandering, off one edge and back on the other.
      const count = 760, rad = 24;
      for (let i = 0; i < count; i++) {
        const ang = r() * Math.PI * 2, speed = 28 + r() * 52;
        blobs.push({ kind: 'swarm', x: r() * FW, y: r() * FH, r: rad, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          phase: r() * 6.28, wob: 6 + r() * 10 });
      }
    } else {
      // The Whirlpool: rings orbiting the middle, breathing in and out past the edges.
      const count = 900, rad = 23, maxR = Math.hypot(FW, FH) / 2 + 30;
      for (let i = 0; i < count; i++) {
        const ring = 30 + Math.sqrt(r()) * maxR;
        const dir = Math.floor(ring / 70) % 2 ? -1 : 1;
        blobs.push({ kind: 'orbit', ring, a0: r() * Math.PI * 2, w: dir * (40 + r() * 45) / ring,
          r: rad, phase: r() * 6.28, breathe: 10 + r() * 22 });
      }
    }
    for (let i = blobs.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [blobs[i], blobs[j]] = [blobs[j], blobs[i]];
    }
    // Somewhere in the middle of the pile: faces drawn after it slide over it, so it keeps getting covered up.
    const targetIndex = Math.floor(blobs.length * (0.45 + r() * 0.3));
    return { color: COLORS[w], decoy, target, blobs, targetIndex };
  }

  function position(b, t) {
    if (b.kind === 'lane') return [wrap(b.x + b.vx * t, FW, b.r * 1.8), b.y + Math.sin(t * 2.2 + b.phase) * 5];
    if (b.kind === 'swarm') {
      return [wrap(b.x + b.vx * t + Math.sin(t * 1.3 + b.phase) * b.wob, FW, b.r * 1.8),
              wrap(b.y + b.vy * t + Math.cos(t * 1.1 + b.phase) * b.wob, FH, b.r * 1.8)];
    }
    const ring = b.ring + Math.sin(t * 0.9 + b.phase) * b.breathe;
    const a = b.a0 + b.w * t;
    return [FW / 2 + Math.cos(a) * ring, FH / 2 + Math.sin(a) * ring * 0.8];
  }

  // ---------- drawing a blob ----------
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(Math.min(255, Math.max(0, v * f))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function drawBlob(ctx, x, y, r, f, color) {
    const ink = '#1b1b2a';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Behind the body
    if (f.extra === 'antenna') {
      ctx.strokeStyle = ink;
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.9); ctx.quadraticCurveTo(x + r * 0.3, y - r * 1.3, x + r * 0.15, y - r * 1.55); ctx.stroke();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(x + r * 0.15, y - r * 1.55, r * 0.18, 0, 7); ctx.fill();
    }
    if (f.extra === 'horns') {
      ctx.fillStyle = '#f4f1e6'; ctx.strokeStyle = ink;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * r * 0.35, y - r * 0.8); ctx.lineTo(x + s * r * 0.62, y - r * 1.38); ctx.lineTo(x + s * r * 0.75, y - r * 0.55);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    // Body
    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    grad.addColorStop(0, shade(color, 1.18));
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.strokeStyle = shade(color, 0.55);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();

    // Eyes
    const ex = r * 0.34, ey = y - r * 0.12;
    ctx.fillStyle = ink; ctx.strokeStyle = ink;
    if (f.eyes === 'dots' || f.eyes === 'angry') {
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * ex, ey, r * 0.12, 0, 7); ctx.fill(); }
      if (f.eyes === 'angry') {
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(x + s * ex * 1.6, ey - r * 0.36); ctx.lineTo(x + s * ex * 0.4, ey - r * 0.2); ctx.stroke();
        }
      }
    } else if (f.eyes === 'big') {
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x + s * ex, ey, r * 0.24, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath(); ctx.arc(x + s * ex + r * 0.05, ey + r * 0.03, r * 0.11, 0, 7); ctx.fill();
      }
    } else if (f.eyes === 'sleepy') {
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(x + s * ex, ey - r * 0.05, r * 0.14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    }

    // Mouth
    const my = y + r * 0.35;
    ctx.strokeStyle = ink; ctx.fillStyle = ink;
    if (f.mouth === 'smile') {
      ctx.beginPath(); ctx.arc(x, my - r * 0.15, r * 0.26, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else if (f.mouth === 'open') {
      ctx.beginPath(); ctx.ellipse(x, my, r * 0.13, r * 0.17, 0, 0, 7); ctx.fill();
    } else if (f.mouth === 'flat') {
      ctx.beginPath(); ctx.moveTo(x - r * 0.22, my); ctx.lineTo(x + r * 0.22, my); ctx.stroke();
    } else if (f.mouth === 'grin') {
      ctx.beginPath(); ctx.moveTo(x - r * 0.3, my - r * 0.1); ctx.arc(x, my - r * 0.1, r * 0.3, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6b8a';
      ctx.beginPath(); ctx.arc(x, my + r * 0.1, r * 0.11, 0, Math.PI); ctx.fill();
    }

    // On top of the body
    if (f.extra === 'bow') {
      ctx.fillStyle = '#ff3d7f'; ctx.strokeStyle = ink;
      const bx = x + r * 0.55, by = y - r * 0.75;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + s * r * 0.38, by - r * 0.22); ctx.lineTo(bx + s * r * 0.38, by + r * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(bx, by, r * 0.1, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (f.extra === 'leaf') {
      ctx.fillStyle = '#3dbb5a'; ctx.strokeStyle = ink;
      ctx.beginPath(); ctx.ellipse(x + r * 0.15, y - r * 1.05, r * 0.32, r * 0.15, -0.6, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (f.extra === 'freckles') {
      ctx.fillStyle = shade(color, 0.6);
      for (const s of [-1, 1]) for (const [dx, dy] of [[0.45, 0.15], [0.58, 0.25], [0.4, 0.3]]) {
        ctx.beginPath(); ctx.arc(x + s * r * dx, y + r * dy, r * 0.05, 0, 7); ctx.fill();
      }
    }
  }

  // Each face is drawn once into a small image, then stamped hundreds of times per frame.
  function sprite(f, color, r, scale) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(3.6 * r * scale);
    c.height = Math.ceil(3.8 * r * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    drawBlob(ctx, 1.8 * r, 2 * r, r, f, color);
    return c;
  }
  const stamp = (ctx, img, x, y, r) => ctx.drawImage(img, x - 1.8 * r, y - 2 * r, 3.6 * r, 3.8 * r);

  // ---------- local state ----------
  const round = () => A.state.round;
  const data = () => round().data || {};
  const huntT = () => (A.serverNow() - data().huntStart) / 1000;

  function ensureState() {
    const key = A.state.code + ':' + round().number;
    if (g && g.key === key) return;
    const seed = data().seed;
    g = { key, waves: [0, 1, 2].map(w => makeWave(seed, w)), frozenUntil: 0, miss: null, sprites: {}, raf: null, claimed: -1 };
  }

  const playing = () => A.state && A.state.phase === 'playing' && round().mode === 'oddone';
  const canTap = () => { const m = A.me(); return playing() && m && m.playing && data().stage === 'hunt' && huntT() >= 0 && g.claimed !== data().current; };

  let view = { rot: false, s: 1 };
  const toScreen = (x, y) => (view.rot ? [y, x] : [x, y]);
  function fit() {
    const canvas = $('oddCanvas');
    const wrapEl = canvas.parentElement;
    const w = Math.max(280, wrapEl.clientWidth - 8), h = Math.max(260, wrapEl.clientHeight - 8);
    const rot = false; // a PC game: the field is always landscape
    const sw = rot ? FH : FW, sh = rot ? FW : FH;
    const s = Math.min(w / sw, h / sh);
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.round(sw * s), cssH = Math.round(sh * s);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    }
    view = { rot, s };
    return { canvas, scale: s * dpr };
  }
  function spritesFor(w, scale) {
    const k = w + ':' + scale.toFixed(3);
    if (!g.sprites[k]) { const W = g.waves[w], r = W.blobs[0].r; g.sprites[k] = { decoy: sprite(W.decoy, W.color, r, scale), target: sprite(W.target, W.color, r, scale) }; }
    return g.sprites[k];
  }

  function overlay(html, cls) {
    const o = $('oddOverlay');
    if (!html) { o.hidden = true; return; }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; }
    o.className = 'odd-overlay ' + (cls || '');
    o.hidden = false;
    if (!/odd-found/.test(cls || '')) o.style.left = o.style.top = '';
  }
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? A.escape(p.name) : 'Someone'; };

  const CHECK = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27 l8 8 l15 -17"/></svg>';
  const CROSS = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M18 18 L34 34 M34 18 L18 34"/></svg>';
  // The badge sits just above the odd one (or below it, if it's near the top)
  function placeBadge(x, y, r) {
    const o = $('oddOverlay'), c = $('oddCanvas'), cr = c.getBoundingClientRect(), wr = c.parentElement.getBoundingClientRect();
    const px = cr.left - wr.left + x * view.s, above = y * view.s > 150;
    const py = cr.top - wr.top + (above ? y - r * 2.1 : y + r * 2.1) * view.s;
    o.style.left = Math.max(170, Math.min(wr.width - 170, px)) + 'px';
    o.style.top = py + 'px';
    o.dataset.side = above ? 'above' : 'below';
  }
  // A burst of little sparks and streamers from the odd one
  function sparks(x, y, r) {
    const cols = ['#ffd23f', '#2ee59d', '#4de1ff', '#ff5d8f', '#ffffff', '#b88cff'];
    return Array.from({ length: 34 }, (_, k) => {
      const a = (k / 34) * Math.PI * 2 + Math.random() * 0.3, v = 180 + Math.random() * 260;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, c: cols[k % cols.length], s: 3 + Math.random() * 4, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, strip: k % 3 === 0, delay: Math.random() * 0.08 };
    });
  }
  // Its silhouette in one colour, for the outline
  function silhouette(img, color) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function drawFound(ctx, sp, x, y, r, now, won, fo, scale) {
    const e = (now - g.foundAt) / 1000;
    const col = won ? '#2ee59d' : '#ff5a5f';
    // Spotlight: everything but the odd one sinks into shadow
    const R = r * 2.3;
    const vg = ctx.createRadialGradient(x, y, R * 0.7, x, y, R * 3.2);
    vg.addColorStop(0, 'rgba(8,6,18,0)'); vg.addColorStop(1, `rgba(8,6,18,${0.62 * fo})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, FW, FH);
    // A soft halo behind it
    const hg = ctx.createRadialGradient(x, y, 0, x, y, R * 1.25);
    hg.addColorStop(0, won ? `rgba(46,229,157,${0.45 * fo})` : `rgba(255,90,95,${0.35 * fo})`); hg.addColorStop(1, 'rgba(46,229,157,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(x, y, R * 1.25, 0, 7); ctx.fill();
    // Shockwave rings
    if (won) for (const d of [0, 0.14]) {
      const k = (e - d) / 0.75;
      if (k > 0 && k < 1) {
        ctx.strokeStyle = `rgba(255,255,255,${(1 - k) * 0.8})`; ctx.lineWidth = 7 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(x, y, r * (1.2 + k * 3.2), 0, 7); ctx.stroke();
      }
    }
    // The odd one pops up big, with a little wobble, then breathes
    const k = Math.min(1, e / 0.55);
    const pop = k < 1 ? 1 + 0.45 * (1 - Math.pow(1 - k, 3)) + 0.22 * Math.sin(k * Math.PI * 2.5) * (1 - k) : 1.45 + 0.035 * Math.sin((e - 0.55) * 4);
    const rr = r * pop;
    if (!g.sil || g.sil.src !== sp.target || g.sil.col !== col) g.sil = { src: sp.target, col, img: silhouette(sp.target, col), white: silhouette(sp.target, '#ffffff') };
    // Outline: the silhouette stamped all round it, white inside the colour, glowing
    const ow = r * 0.13 * pop;
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = 22 * scale * fo;
    for (let a = 0; a < 16; a++) stamp(ctx, g.sil.img, x + Math.cos(a / 16 * 6.283) * ow * 1.9, y + Math.sin(a / 16 * 6.283) * ow * 1.9, rr);
    ctx.restore();
    for (let a = 0; a < 12; a++) stamp(ctx, g.sil.white, x + Math.cos(a / 12 * 6.283) * ow, y + Math.sin(a / 12 * 6.283) * ow, rr);
    stamp(ctx, sp.target, x, y, rr);
    // A quick white flash over it as it pops
    if (e < 0.25) { ctx.globalAlpha = (1 - e / 0.25) * 0.7; stamp(ctx, g.sil.white, x, y, rr); ctx.globalAlpha = 1; }
    // Sparks fly out, slow down and fall
    for (const p of g.sparks || []) {
      const tt = e - p.delay; if (tt <= 0 || tt > 1.6) continue;
      const drag = (1 - Math.exp(-2.4 * tt)) / 2.4;
      const px = p.x + p.vx * drag, py = p.y + p.vy * drag + 160 * tt * tt;
      ctx.globalAlpha = Math.max(0, 1 - tt / 1.6);
      ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot + p.spin * tt);
      if (p.strip) ctx.fillRect(-p.s, -p.s * 0.35, p.s * 2.4, p.s * 0.7);
      else { ctx.beginPath(); for (let j = 0; j < 8; j++) { const rad = j % 2 ? p.s * 0.4 : p.s * 1.2, a = j / 8 * 6.283; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  // A little rising chime (brighter when it's you who found it)
  function chime(mine) {
    try {
      const ac = chime.ac || (chime.ac = new (window.AudioContext || window.webkitAudioContext)());
      const vol = (A.master ? A.master() : 1) * (mine ? 0.22 : 0.12);
      if (!vol) return;
      const notes = mine ? [659.3, 830.6, 987.8, 1318.5] : [587.3, 740];
      notes.forEach((f, j) => {
        const o = ac.createOscillator(), gn = ac.createGain(), t0 = ac.currentTime + j * 0.075;
        o.type = 'triangle'; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.012); gn.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.55);
        o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 0.6);
      });
    } catch {}
  }

  // Where the odd one is on the page right now (used by the automated tests)
  A.oddTarget = () => {
    if (!g || !playing()) return null;
    const W = g.waves[data().current]; if (!W) return null;
    const [x, y] = toScreen(...position(W.blobs[W.targetIndex], Math.max(0, huntT()))), r = $('oddCanvas').getBoundingClientRect();
    return { x: r.left + x * view.s, y: r.top + y * view.s };
  };

  function frame() {
    if (!g) return;
    g.raf = null;
    if (!playing() || $('mode-oddone').hidden) return;
    const d = data(), i = d.current;
    if (i < 0) return;
    const { canvas, scale } = fit();
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const W = g.waves[i];
    const hunt = d.hunts[i] || {};
    // Freeze the crowd where it was when the round ended, so everyone sees where the odd one was
    if (d.stage === 'hunt') g.stopT = null;
    else if (g.stopT == null) g.stopT = Math.min(huntT(), (hunt.time != null ? hunt.time : d.hunt));
    const t = Math.max(0, g.stopT != null ? g.stopT : huntT());
    const now = Date.now();

    if (d.stage === 'hunt' && huntT() < 0) overlay(`Round ${i + 1}: ${ROUND_INFO[i]}<small>Get ready… ${Math.ceil(-huntT())}</small>`, 'odd-intro');
    else if (d.stage === 'found') {
      const mine = hunt.winner === A.myId();
      overlay(`<span class="of-icon">${hunt.winner ? CHECK : CROSS}</span><span class="of-text"><b>${hunt.winner ? (mine ? 'You found it' : nameOf(hunt.winner) + ' found it') : 'Nobody spotted it'}</b><small>${hunt.winner ? hunt.time.toFixed(1) + ' seconds' : 'This was the odd one'}</small></span>`,
        'odd-found ' + (hunt.winner ? (mine ? 'mine' : 'theirs') : 'none'));
    }
    else if (now < g.frozenUntil) overlay('🧊 Frozen!<small>Not that one</small>', 'bad');
    else overlay(null);
    // During the countdown the crowd stays hidden, so nobody can start looking before the hunt begins
    if (d.stage === 'hunt' && huntT() < 0) { g.raf = requestAnimationFrame(frame); return; }

    const sp = spritesFor(i, scale);
    const found = d.stage === 'found';
    const tb = W.blobs[W.targetIndex];
    const [tx, ty] = toScreen(...position(tb, t));
    if (found && g.foundKey !== i) {
      g.foundKey = i; g.foundAt = now; g.sparks = hunt.winner ? sparks(tx, ty, tb.r) : [];
      if (hunt.winner) chime(hunt.winner === A.myId());
      placeBadge(tx, ty, tb.r);
    }
    // The moment it's found: the crowd steps back and dims, a spotlight lands on the odd one
    const fe = found ? Math.min(1, (now - g.foundAt) / 650) : 0, fo = 1 - Math.pow(1 - fe, 3);
    if (huntT() >= 0 || !found) {
      W.blobs.forEach((b, k) => {
        if (k === W.targetIndex && found) return;
        let [x, y] = toScreen(...position(b, t));
        if (fo) {
          const dx = x - tx, dy = y - ty, dist = Math.hypot(dx, dy) || 1, push = fo * 46 * Math.exp(-dist / 220);
          x += dx / dist * push; y += dy / dist * push;
          ctx.globalAlpha = 1 - 0.7 * fo;
        }
        stamp(ctx, k === W.targetIndex ? sp.target : sp.decoy, x, y, b.r);
      });
      ctx.globalAlpha = 1;
    }
    if (found) drawFound(ctx, sp, tx, ty, tb.r, now, !!hunt.winner, fo, scale);
    if (g.miss && now - g.miss.time < 600) {
      const [x, y] = toScreen(...g.miss.at);
      ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 14, y + 14); ctx.moveTo(x + 14, y - 14); ctx.lineTo(x - 14, y + 14); ctx.stroke();
    }
    g.raf = requestAnimationFrame(frame);
  }

  function renderHud() {
    const d = data(), i = d.current;
    $('oddWaves').innerHTML = [0, 1, 2].map(k => {
      const h = d.hunts[k];
      const done = h && (k < i || d.stage === 'found');
      const cls = done ? (h.winner === A.myId() ? 'ok' : 'miss') : k === i ? 'now' : '';
      return `<span class="${cls}">${done ? (h.winner === A.myId() ? '★' : '·') : k + 1}</span>`;
    }).join('');
    if (i >= 0 && $('oddWanted').dataset.w !== String(i)) {
      const W = g.waves[i];
      $('oddWanted').dataset.w = i;
      $('oddWanted').innerHTML = '';
      $('oddWanted').append(thumb(W.target, W.color, 26)); // the one to find, so you know what you're looking for
      const label = document.createElement('div');
      label.innerHTML = `<b>Round ${i + 1} of 3 · ${ROUND_INFO[i]}</b><span>Find this face hiding in the crowd. First to tap it wins!</span>`;
      $('oddWanted').append(label);
    }
  }

  // ---------- input ----------
  $('oddCanvas').addEventListener('pointerdown', async e => {
    if (!g || !canTap()) return;
    const now = Date.now();
    if (now < g.frozenUntil) return;
    const d = data(), i = d.current, W = g.waves[i], t = huntT();
    const rect = $('oddCanvas').getBoundingClientRect();
    const sx = (e.clientX - rect.left) / view.s, sy = (e.clientY - rect.top) / view.s;
    const [px, py] = view.rot ? [sy, sx] : [sx, sy];
    const slack = e.pointerType === 'touch' ? 1.25 : 1.05;
    const under = k => { const [x, y] = position(W.blobs[k], t); return Math.hypot(px - x, py - y) <= W.blobs[k].r * slack; };
    if (under(W.targetIndex)) {
      g.claimed = i;
      try { await A.api('act', { round: i }); } catch (err) { A.toast(err.message); }
      return;
    }
    let hit = false;
    for (let k = 0; k < W.blobs.length && !hit; k++) if (under(k)) hit = true;
    if (!hit) return;
    g.frozenUntil = now + FREEZE_MS;
    g.miss = { at: [px, py], time: now };
    const wrapEl = document.querySelector('.odd-wrap');
    wrapEl.classList.remove('shake'); void wrapEl.offsetWidth; wrapEl.classList.add('shake');
  });
  window.addEventListener('resize', () => { if (g && !g.raf && playing()) frame(); });

  // ---------- results ----------
  function thumb(f, color, r = 20) {
    const c = document.createElement('canvas');
    const dpr = window.devicePixelRatio || 1;
    const w = r * 2.8, h = r * 3.2;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = w + 'px'; c.style.height = h + 'px';
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    drawBlob(ctx, w / 2, h * 0.6, r, f, color);
    return c;
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const waves = [0, 1, 2].map(w => makeWave(d.seed, w));
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    const box = $('oddResults');
    box.innerHTML = `
      <div class="odd-compare compare-row">${waves.map((W, i) => {
        const h = d.hunts[i] || {};
        return `<div class="cmp"><div class="cmp-title">Round ${i + 1}</div><div class="cmp-pics" data-w="${i}"></div>
          <div class="small">${h.winner ? `⚡ ${nameOf(h.winner)} · ${h.time.toFixed(1)}s` : 'nobody found it'}</div></div>`;
      }).join('')}</div>
      ${A.resultCards(players, pts, p => d.hunts.map(h => (h.winner === p.id ? `<span class="best">★ ${h.time.toFixed(1)}s</span>` : '<span class="muted">·</span>')))}`;
    box.querySelectorAll('.cmp-pics').forEach(el => {
      const W = waves[Number(el.dataset.w)];
      el.append(thumb(W.decoy, W.color, 24));
      const vs = document.createElement('span'); vs.textContent = 'vs'; vs.className = 'muted';
      el.append(vs, thumb(W.target, W.color, 24));
    });
  }

  function render() {
    ensureState();
    const revealed = A.state.phase !== 'playing';
    document.querySelector('.odd-wrap').hidden = revealed;
    $('oddHud').hidden = revealed;
    $('oddResults').hidden = !revealed;
    if (revealed) { renderResults(); return; }
    if (data().stage === 'hunt') g.stopT = null;
    renderHud();
    $('oddClock').textContent = '';
    if (!g.raf) frame();
  }

  A.modes.oddone = {
    render,
    sideStatus: () => '👀 hunting',
    // For automated tests: where the odd one is on screen right now.
    targetPoint() {
      if (!g || !canTap()) return null;
      const d = data(), W = g.waves[d.current];
      const [x, y] = toScreen(...position(W.blobs[W.targetIndex], huntT()));
      const rect = $('oddCanvas').getBoundingClientRect();
      return { x: rect.left + x * view.s, y: rect.top + y * view.s, round: d.current };
    },
  };
})();
