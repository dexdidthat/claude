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

  // Phones get the field on its side; same crowd, just transposed.
  let view = { rot: false, s: 1 };
  const toScreen = (x, y) => (view.rot ? [y, x] : [x, y]);
  function fit() {
    const canvas = $('oddCanvas');
    const wrapEl = canvas.parentElement;
    const w = Math.max(280, wrapEl.clientWidth - 8), h = Math.max(260, wrapEl.clientHeight - 8);
    const rot = w < 560 && h > w;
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
  }
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? A.escape(p.name) : 'Someone'; };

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

    if (d.stage === 'hunt' && huntT() < 0) overlay(`Round ${i + 1}: ${ROUND_INFO[i]}<small>Get ready… ${Math.ceil(-huntT())}</small>`, 'intro');
    else if (d.stage === 'found') overlay(hunt.winner ? `${hunt.winner === A.myId() ? '🎉 You found it!' : '👀 ' + nameOf(hunt.winner) + ' found it!'}<small>${hunt.time.toFixed(1)}s</small>` : '⏰ Nobody found it!<small>It was this one</small>', (hunt.winner === A.myId() ? 'good' : 'bad') + ' top');
    else if (now < g.frozenUntil) overlay('🧊 Frozen!<small>Not that one</small>', 'bad');
    else overlay(null);

    const sp = spritesFor(i, scale);
    if (huntT() >= 0 || d.stage !== 'hunt') {
      W.blobs.forEach((b, k) => { const [x, y] = toScreen(...position(b, t)); stamp(ctx, k === W.targetIndex ? sp.target : sp.decoy, x, y, b.r); });
    }
    if (d.stage === 'found') {
      const [x, y] = toScreen(...position(W.blobs[W.targetIndex], t));
      ctx.strokeStyle = hunt.winner ? '#2ee59d' : '#ff5a5f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x, y, 38 + (now % 700) / 35, 0, 7); ctx.stroke();
    }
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
      $('oddWanted').append(thumb(W.decoy, W.color, 26));
      const label = document.createElement('div');
      label.innerHTML = `<b>Round ${i + 1} of 3 · ${ROUND_INFO[i]}</b><span>Everyone looks like this, except one. First to tap the odd one wins!</span>`;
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
