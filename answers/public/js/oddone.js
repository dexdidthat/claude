// Mini-game: Odd One Out. A big moving crowd of identical blobs, and one of them is slightly different.
// Everyone gets the same crowds (from a shared seed) and plays 3 waves at their own pace.
(() => {
  const { $ } = A;
  const FH = 560; // field height in game units
  let FW = 960;   // field width: set per round to match the screen's shape
  const PAUSE_MS = 1400; // matches the server's pause between waves
  const FREEZE_MS = 1500;

  const EYES = ['dots', 'big', 'sleepy', 'angry'];
  const MOUTHS = ['smile', 'open', 'flat', 'grin'];
  const EXTRAS = ['none', 'antenna', 'bow', 'horns', 'leaf', 'freckles'];
  const COLORS = ['#ffcf3f', '#ff9fbd', '#6fd8cb'];
  const DIFF = ['extra', 'eyes', 'mouth']; // what differs gets subtler each wave
  const WAVE_INFO = [
    ['The Parade', 'One of them has an extra detail'],
    ['The Swarm', 'One of them has different eyes'],
    ['The Whirlpool', 'One of them has a different mouth'],
  ];

  let g = null; // local state for the current round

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
  const wrap = (v, size, pad) => ((((v + pad) % (size + 2 * pad)) + size + 2 * pad) % (size + 2 * pad)) - pad;

  // ---------- the crowds ----------
  function makeWave(seed, w) {
    const r = rng(seed * 7 + w * 1013 + 1);
    const decoy = { eyes: pick(r, EYES), mouth: pick(r, MOUTHS), extra: pick(r, EXTRAS.slice(1)) };
    if (w === 0) decoy.extra = 'none';
    const target = { ...decoy };
    const key = DIFF[w];
    const pool = { eyes: EYES, mouth: MOUTHS, extra: EXTRAS }[key].filter(v => v !== decoy[key]);
    target[key] = w === 0 ? pick(r, pool.filter(v => v !== 'freckles')) : pick(r, pool);

    const blobs = [];
    if (w === 0) {
      // The Parade: lanes drifting left and right, bunched up and overlapping.
      const lanes = 8, rad = 21;
      for (let lane = 0; lane < lanes; lane++) {
        const dir = lane % 2 ? -1 : 1, speed = 38 + r() * 34;
        const count = Math.round((15 + Math.floor(r() * 5)) * FW / 960);
        for (let i = 0; i < count; i++) {
          blobs.push({ kind: 'lane', x: r() * (FW + 2 * rad), y: (lane + 0.5) * FH / lanes + (r() - 0.5) * 22,
            r: rad, vx: dir * speed * (0.85 + r() * 0.3), phase: r() * 6.28 });
        }
      }
    } else if (w === 1) {
      // The Swarm: everyone wandering in their own direction, off one edge and back on the other.
      const count = Math.round(175 * FW / 960), rad = 20;
      for (let i = 0; i < count; i++) {
        const ang = r() * Math.PI * 2, speed = 28 + r() * 52;
        blobs.push({ kind: 'swarm', x: r() * FW, y: r() * FH, r: rad, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          phase: r() * 6.28, wob: 6 + r() * 10 });
      }
    } else {
      // The Whirlpool: rings orbiting the middle, in and out of the edges, breathing in and out.
      const count = Math.round(215 * FW / 960), rad = 19, maxR = Math.hypot(FW, FH) / 2 + 30;
      for (let i = 0; i < count; i++) {
        const ring = 30 + Math.sqrt(r()) * maxR;
        const dir = Math.floor(ring / 70) % 2 ? -1 : 1;
        blobs.push({ kind: 'orbit', ring, a0: r() * Math.PI * 2, w: dir * (40 + r() * 45) / ring,
          r: rad, phase: r() * 6.28, breathe: 10 + r() * 22 });
      }
    }
    // Shuffle draw order so the odd one can end up partly under the crowd.
    for (let i = blobs.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [blobs[i], blobs[j]] = [blobs[j], blobs[i]];
    }
    const targetIndex = Math.floor(blobs.length * (0.35 + r() * 0.5));
    return { color: COLORS[w], decoy, target, blobs, targetIndex, diff: key };
  }

  function position(b, t) {
    if (b.kind === 'lane') {
      return [wrap(b.x + b.vx * t, FW, b.r * 1.8), b.y + Math.sin(t * 2.2 + b.phase) * 5];
    }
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

  // ---------- local round state ----------
  const round = () => A.state.round;

  function ensureState() {
    const s = A.state, r = round();
    const key = s.code + ':' + r.number;
    if (g && g.key === key) return;
    const done = (r.data.progress && r.data.progress[A.myId()]) || 0;
    const startedAt = r.deadline - r.seconds * 1000 - A.clockOffset; // local clock
    // Shape the field like the space on screen, so the crowd fills it.
    const wrapEl = $('oddCanvas').parentElement;
    const ww = wrapEl.clientWidth || 960, wh = wrapEl.clientHeight || 560;
    const aspect = ww < 560 ? wh / ww : ww / wh;
    FW = Math.round(FH * Math.min(2.4, Math.max(1.25, aspect || 1.7)));
    g = {
      key, waveDefs: r.data.waves,
      waves: [0, 1, 2].map(w => makeWave(r.data.seed, w)),
      wave: typeof done === 'number' ? done : done.length,
      results: [],
      waveStart: done ? Date.now() : startedAt,
      frozenUntil: 0, flash: null, sending: false, raf: null, sprites: {},
    };
  }

  function playing() {
    const m = A.me();
    return A.state && A.state.phase === 'playing' && round().mode === 'oddone' && m && m.playing;
  }

  // On narrow (phone) screens the field is turned on its side so the blobs stay big.
  // Same layout for everyone, just transposed: field (x, y) is drawn at screen (y, x).
  let view = { rot: false, s: 1, dpr: 1 };
  const toScreen = (x, y) => view.rot ? [y, x] : [x, y];

  function fit() {
    const canvas = $('oddCanvas');
    // Size from the game card, not the frame (the frame hugs the canvas).
    const wrapEl = canvas.parentElement;
    const w = Math.max(280, wrapEl.clientWidth - 12);
    const rot = w < 560;
    const maxH = Math.max(280, wrapEl.clientHeight - 12);
    const sw = rot ? FH : FW, sh = rot ? FW : FH;
    const s = Math.min(w / sw, maxH / sh);
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.round(sw * s), cssH = Math.round(sh * s);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
    }
    view = { rot, s, dpr };
    return { canvas, scale: s * dpr };
  }

  function spritesFor(w, scale) {
    const k = w + ':' + scale.toFixed(3);
    if (!g.sprites[k]) {
      const W = g.waves[w], r = W.blobs[0].r;
      g.sprites[k] = { decoy: sprite(W.decoy, W.color, r, scale), target: sprite(W.target, W.color, r, scale) };
    }
    return g.sprites[k];
  }

  function frame() {
    if (!g) return;
    g.raf = null;
    if (!playing() || $('mode-oddone').hidden) return;
    const { canvas, scale } = fit();
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const now = Date.now();
    renderWaves();

    if (g.wave >= 3) { overlay('🎉 All done!<small>Waiting for everyone else…</small>'); return; }
    const W = g.waves[g.wave];
    const def = g.waveDefs[g.wave];
    const t = Math.max(0, (now - g.waveStart) / 1000);

    if (g.flash) overlay(g.flash.html, g.flash.cls);
    else if (now < g.waveStart) overlay(`${WAVE_INFO[g.wave][0]}<small>${WAVE_INFO[g.wave][1]}</small>`, 'intro');
    else if (now < g.frozenUntil) overlay('🧊 Frozen!<small>Not that one</small>', 'bad');
    else overlay(null);

    const sp = spritesFor(g.wave, scale);
    W.blobs.forEach((b, i) => {
      const [x, y] = toScreen(...position(b, t));
      stamp(ctx, i === W.targetIndex ? sp.target : sp.decoy, x, y, b.r);
    });

    // Ring the odd one after a find or a timeout.
    if (g.flash && g.flash.at) {
      const [x, y] = toScreen(...g.flash.at);
      ctx.strokeStyle = g.flash.cls === 'good' ? '#2ee59d' : '#ff5a5f';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, 36, 0, 7); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 46 + (now % 600) / 30, 0, 7); ctx.stroke();
    }
    if (g.miss && now - g.miss.time < 600) {
      const [x, y] = toScreen(...g.miss.at);
      ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 14, y + 14); ctx.moveTo(x + 14, y - 14); ctx.lineTo(x - 14, y + 14); ctx.stroke();
    }

    // Wave timer
    if (now >= g.waveStart && !g.flash) {
      const left = Math.max(0, def.limit - t);
      $('oddClock').textContent = left.toFixed(1) + 's';
      $('oddClock').classList.toggle('urgent', left < 5);
    }

    // Out of time for this wave
    if (!g.flash && !g.sending && now >= g.waveStart && t >= def.limit) {
      finishWave(false, position(W.blobs[W.targetIndex], t), t);
    }
    g.raf = requestAnimationFrame(frame);
  }

  function overlay(html, cls) {
    const o = $('oddOverlay');
    if (!html) { o.hidden = true; return; }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; }
    o.className = 'odd-overlay ' + (cls || '');
    o.hidden = false;
  }

  async function finishWave(found, at, t) {
    const w = g.wave, key = g.key;
    const def = g.waveDefs[w];
    g.sending = true;
    const pts = found ? Math.round(def.max * (1 - 0.5 * Math.min(t, def.limit) / def.limit)) : 0;
    g.flash = found
      ? { html: `✅ Found it!<small>${t.toFixed(1)}s · +${pts}</small>`, cls: 'good', at }
      : { html: '⏰ Time!<small>It was this one</small>', cls: 'bad', at };
    g.results[w] = found ? { found: true, time: t } : { found: false };
    try {
      await A.api('act', { wave: w, found });
    } catch (err) {
      if (err.data && typeof err.data.wave === 'number' && g.key === key) {
        g.wave = err.data.wave; g.waveStart = Date.now(); g.flash = null; g.sending = false;
        return;
      }
    }
    if (g.key !== key) return;
    g.waveStart = Date.now() + PAUSE_MS;
    setTimeout(() => {
      if (g.key !== key) return;
      g.flash = null;
      g.wave = w + 1;
      g.sending = false;
    }, PAUSE_MS);
  }

  function renderWaves() {
    if (!g) return;
    const html = [0, 1, 2].map(w => {
      const r = g.results[w];
      const cls = r ? (r.found ? 'ok' : 'miss') : w === g.wave ? 'now' : '';
      return `<span class="${cls}">${r ? (r.found ? '✓' : '✗') : w + 1}</span>`;
    }).join('');
    if ($('oddWaves').innerHTML !== html) $('oddWaves').innerHTML = html;
    if (g.wave < 3) {
      const W = g.waves[g.wave];
      const key = g.wave;
      if ($('oddWanted').dataset.w !== String(key)) {
        $('oddWanted').dataset.w = key;
        $('oddWanted').innerHTML = '';
        $('oddWanted').append(thumb(W.decoy, W.color, 40));
        const label = document.createElement('div');
        label.innerHTML = `<b>${WAVE_INFO[key][0]}</b><span>${W.blobs.length} in the crowd · ${WAVE_INFO[key][1].toLowerCase()}</span>`;
        $('oddWanted').append(label);
      }
    }
  }

  // ---------- input ----------
  $('oddCanvas').addEventListener('pointerdown', e => {
    if (!g || !playing() || g.wave >= 3 || g.sending || g.flash) return;
    const now = Date.now();
    if (now < g.waveStart || now < g.frozenUntil) return;
    const rect = $('oddCanvas').getBoundingClientRect();
    const sx = (e.clientX - rect.left) / view.s, sy = (e.clientY - rect.top) / view.s;
    const [px, py] = view.rot ? [sy, sx] : [sx, sy]; // back to field units
    const W = g.waves[g.wave];
    const t = (now - g.waveStart) / 1000;
    // Tapping anywhere on the odd one counts, even where another blob overlaps it.
    const slack = e.pointerType === 'touch' ? 1.2 : 1.0;
    const under = i => {
      const [x, y] = position(W.blobs[i], t);
      return Math.hypot(px - x, py - y) <= W.blobs[i].r * slack;
    };
    let hit = under(W.targetIndex) ? W.targetIndex : -1;
    for (let i = W.blobs.length - 1; i >= 0 && hit < 0; i--) if (under(i)) hit = i;
    if (hit < 0) return;
    if (hit === W.targetIndex) {
      finishWave(true, position(W.blobs[hit], t), t);
    } else {
      g.frozenUntil = now + FREEZE_MS;
      g.miss = { at: [px, py], time: now };
      const wrapEl = document.querySelector('.odd-wrap');
      wrapEl.classList.remove('shake'); void wrapEl.offsetWidth; wrapEl.classList.add('shake');
    }
  });

  window.addEventListener('resize', () => { if (g && !g.raf && playing()) frame(); });

  // ---------- reveal ----------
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
    const r = round();
    const box = $('oddResults');
    const waves = [0, 1, 2].map(w => makeWave(r.data.seed, w));
    const progress = r.data.progress || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (r.points[b.id] || 0) - (r.points[a.id] || 0));
    const best = [0, 1, 2].map(w => {
      let id = null, time = Infinity;
      for (const p of players) {
        const res = (progress[p.id] || [])[w];
        if (res && res.found && res.time < time) { time = res.time; id = p.id; }
      }
      return id;
    });
    box.innerHTML = `
      <div class="odd-compare compare-row">${waves.map((W, i) => `
        <div class="cmp"><div class="cmp-title">${WAVE_INFO[i][0]}</div><div class="cmp-pics" data-w="${i}"></div>
        <div class="muted small">${W.blobs.length} in the crowd · different ${W.diff === 'extra' ? 'detail' : W.diff}</div></div>`).join('')}
      </div>
      ${A.resultCards(players, r.points, p => [0, 1, 2].map(w => {
        const res = (progress[p.id] || [])[w];
        if (!res) return '<span class="muted">—</span>';
        if (!res.found) return '<span class="miss">✗</span>';
        return `<span class="${best[w] === p.id ? 'best' : ''}">${res.time.toFixed(1)}s${best[w] === p.id ? '⚡' : ''}</span>`;
      }))}`;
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
    if (!A.me() || !A.me().playing) { overlay('👀 Next game is yours<small>You joined mid-game</small>'); return; }
    if (!g.raf) frame();
  }

  A.modes.oddone = {
    render,
    sideStatus: p => {
      const prog = A.state.round.data && A.state.round.data.progress;
      const n = prog && typeof prog[p.id] === 'number' ? prog[p.id] : 0;
      return `<small>wave ${Math.min(3, n + 1)}/3</small>`;
    },
    // For automated tests: where the odd one is on screen right now.
    targetPoint() {
      if (!g || g.wave >= 3 || Date.now() < g.waveStart || g.flash) return null;
      const W = g.waves[g.wave];
      const [x, y] = toScreen(...position(W.blobs[W.targetIndex], (Date.now() - g.waveStart) / 1000));
      const rect = $('oddCanvas').getBoundingClientRect();
      return { x: rect.left + x * view.s, y: rect.top + y * view.s, wave: g.wave };
    },
  };
})();
