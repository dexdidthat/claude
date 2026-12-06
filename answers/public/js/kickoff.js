// Mini-game: Kick Return. One returner against everyone else, on a retro football field.
// The server runs the play and streams positions; this draws it and sends your keys.
(() => {
  const { $ } = A;
  const DELAY = 80;
  const RET = '#f2c14e', DEF = '#e5484d';
  const PIX = "'Press Start 2P', monospace";
  const PX = 4;  // the arcade screen: 1 pixel = 4 world units, scaled up with no smoothing

  let ticks = [], raf = null, key = null, fieldImg = null;
  const round = () => A.state.round;
  const data = () => round().data || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'kickoff';
  const player = id => A.state.players.find(p => p.id === id);
  const nameOf = id => (id && id.startsWith('cpu') ? 'CPU ' + id.slice(4) : (player(id) || {}).name || '?');
  const inPlay = () => { const d = data(); return d.returner === A.myId() || (d.defenders || []).includes(A.myId()); };
  const amReturner = () => data().returner === A.myId();

  const prevTick = A.onTick;
  A.onTick = t => {
    if (!active()) return prevTick && prevTick(t);
    ticks.push(t);
    if (ticks.length > 30) ticks.shift();
  };

  // ---------- the field, drawn once at low resolution for a chunky retro look ----------
  function makeField(F) {
    const S = PX; // 1 screen pixel = PX world units
    const c = document.createElement('canvas');
    c.width = F.w / S; c.height = Math.round(F.h / S);
    const x = c.getContext('2d');
    // Mowing stripes every 5 yards
    for (let i = 0; i < F.w / 50; i++) { x.fillStyle = i % 2 ? '#2f8a3a' : '#2a7f35'; x.fillRect(i * 50 / S, 0, 50 / S, c.height); }
    // End zones
    x.fillStyle = '#7a2bb0'; x.fillRect(0, 0, F.goal[0] / S, c.height);
    x.fillStyle = '#c0392b'; x.fillRect(F.goal[1] / S, 0, (F.w - F.goal[1]) / S, c.height);
    // Yard lines and hash marks
    x.fillStyle = '#e9f2e6';
    for (let yd = 0; yd <= 100; yd += 5) x.fillRect((F.goal[0] + yd * 10) / S, 0, 1, c.height);
    for (let yd = 1; yd < 100; yd++) for (const hy of [0.35, 0.65]) x.fillRect((F.goal[0] + yd * 10) / S, Math.round(c.height * hy), 1, 2);
    // Sidelines
    x.fillRect(0, 0, c.width, 1); x.fillRect(0, c.height - 1, c.width, 1);
    // End zone lettering
    x.save(); x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '8px "Press Start 2P", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [ex, rot, txt] of [[F.goal[0] / S / 2, -Math.PI / 2, 'RETURN'], [(F.goal[1] + F.w) / S / 2, Math.PI / 2, 'TO DA HOUSE']]) {
      x.save(); x.translate(ex, c.height / 2); x.rotate(rot); x.fillText(txt, 0, 0); x.restore();
    }
    x.restore();
    return c;
  }

  const faces = {};
  function faceImg(p) {
    const k = p.id + JSON.stringify(p.look) + p.color;
    if (!faces[k]) { const url = A.lookURL && A.lookURL(p.color, p.look, 'face'); const img = new Image(); if (url) img.src = url; faces[k] = img; }
    return faces[k];
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- pixel-art football players, built from each person's own character ----------
  // Their helmet is their character's color with their face (shrunk to a few pixels) behind the facemask;
  // the jersey is the side they're on: gold for the returner, red for the tacklers.
  const tiny = {};
  function tinyFace(p) {
    const k = p.id + JSON.stringify(p.look) + p.color;
    if (tiny[k] && tiny[k].ok) return tiny[k];
    const img = faceImg(p), c = tiny[k] || document.createElement('canvas');
    c.width = c.height = 6; tiny[k] = c;
    const x = c.getContext('2d');
    x.fillStyle = p.color; x.fillRect(0, 0, 6, 6);
    if (img.complete && img.naturalWidth) { x.imageSmoothingEnabled = true; x.drawImage(img, img.naturalWidth * 0.18, img.naturalHeight * 0.12, img.naturalWidth * 0.64, img.naturalHeight * 0.64, 0, 0, 6, 6); c.ok = true; }
    return c;
  }
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`; };
  const last = {};
  function drawSprite(g, s, now, isRet) {
    const [id, wx, wy, fx, , flags] = s;
    const p = player(id), spin = flags & 1, fast = flags & 2, down = flags & 4;
    const x = Math.round(wx / PX), y = Math.round(wy / PX) + 5; // feet
    const prev = last[id] || [wx, wy, now];
    const moving = Math.hypot(wx - prev[0], wy - prev[1]) > 0.6;
    if (now - prev[2] > 40) last[id] = [wx, wy, now];
    const step = moving ? Math.floor(now / 110) % 2 : 0;
    let face = fx >= 0 ? 1 : -1;
    if (spin) face = Math.floor(now / 70) % 2 ? 1 : -1;
    const helmet = p ? p.color : '#9aa3b5', jersey = isRet ? '#f2c14e' : '#e5484d', pants = '#eceef3', skin = '#16181f';
    const px = (dx, dy, w, h, col) => { g.fillStyle = col; g.fillRect(x + (face > 0 ? dx : -dx - w), y + dy, w, h); };
    g.save();
    // shadow
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 6, y, 12, 2);
    if (down) { g.translate(x, y - 3); g.rotate(face * Math.PI / 2); g.translate(-x, -(y - 3)); }
    else if (fast && !isRet) { g.translate(x, y); g.rotate(face * 0.6); g.translate(-x, -y); } // diving
    // legs and shoes (two frames of a run)
    const l1 = step ? -1 : 1;
    px(-3, -5 + (step ? 1 : 0), 2, 4, skin); px(1, -5 + (step ? 0 : 1), 2, 4, skin);
    px(-3 + l1, -1, 3, 1, '#0b0c10'); px(1 - l1, -1, 3, 1, '#0b0c10');
    // pants
    px(-4, -8, 8, 3, pants); px(-4, -6, 8, 1, shade(pants, 0.8));
    // jersey with shoulder pads, a stripe and a number
    px(-5, -15, 10, 7, jersey); px(-6, -15, 12, 2, jersey); px(-6, -15, 12, 1, shade(jersey, 1.25));
    px(-5, -9, 10, 1, shade(jersey, 0.7)); px(-1, -13, 2, 3, '#ffffff');
    // arms swing as you run; the returner tucks the ball under one arm
    px(-7, -14 + (step ? 1 : 0), 2, 4, jersey); px(5, -14 + (step ? 0 : 1), 2, 4, jersey);
    if (isRet && last.caught) { px(4, -12, 4, 3, '#8b4a1f'); px(5, -11, 2, 1, '#ffffff'); }
    // helmet in your character's color, your face behind the facemask
    px(-5, -23, 10, 8, helmet); px(-4, -24, 8, 1, helmet); px(-4, -23, 3, 1, shade(helmet, 1.35));
    px(-5, -16, 10, 1, shade(helmet, 0.6));
    const f = p && tinyFace(p);
    if (f) { g.imageSmoothingEnabled = false; g.drawImage(f, face > 0 ? x : x - 6, y - 22, 6, 6); }
    px(0, -19, 6, 1, '#c9d2de'); px(5, -22, 1, 5, '#c9d2de'); // facemask
    g.restore();
    if (fast && !down && isRet) { g.fillStyle = 'rgba(255,255,255,.7)'; for (const o of [-14, -9, -4]) g.fillRect(x - face * 12 - (face > 0 ? 6 : 0), y + o, 6, 1); }
  }

  function drawBall(g, b) {
    if (!b) return;
    const [wx, wy, h, held] = b;
    if (held) return; // tucked under the returner's arm
    const x = Math.round(wx / PX), y = Math.round(wy / PX), hh = Math.round(h / PX);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 2, y + 1, 5, 1);
    const big = hh > 25 ? 1 : 0, spin = Math.floor(performance.now() / 90) % 2;
    g.fillStyle = '#8b4a1f'; g.fillRect(x - 2 - big, y - hh - 1, 5 + big * 2, 3 + big); g.fillRect(x - 1, y - hh - 2, 3, 5 + big);
    g.fillStyle = '#ffffff'; g.fillRect(x - (spin ? 1 : 0), y - hh, 2, 1);
  }

  function sample(time) {
    if (!ticks.length) return data().snap;
    let a = ticks[0], b = ticks[ticks.length - 1];
    if (time >= b.t) return b;
    for (let i = ticks.length - 1; i > 0; i--) if (ticks[i - 1].t <= time) { a = ticks[i - 1]; b = ticks[i]; break; }
    const k = Math.max(0, Math.min(1, (time - a.t) / Math.max(1, b.t - a.t)));
    const L = (u, v) => u + (v - u) * k;
    const prev = Object.fromEntries(a.s.map(s => [s[0], s]));
    return {
      s: b.s.map(s => { const o = prev[s[0]] || s; return [s[0], L(o[1], s[1]), L(o[2], s[2]), s[3], s[4], s[5]]; }),
      b: a.b && b.b ? [L(a.b[0], b.b[0]), L(a.b[1], b.b[1]), L(a.b[2], b.b[2]), b.b[3]] : b.b,
    };
  }

  // Your own player: the newest position, carried forward at its current speed until the
  // next update lands, so your moves show up right away and still glide.
  function ownNow(now) {
    const n = ticks.length;
    if (n < 2) return n ? ticks[0].s.find(x => x[0] === A.myId()) : null;
    const a = ticks[n - 2].s.find(x => x[0] === A.myId()), b = ticks[n - 1].s.find(x => x[0] === A.myId());
    if (!a || !b) return b || null;
    const span = Math.max(1, ticks[n - 1].t - ticks[n - 2].t), k = Math.min(1.2, (now - ticks[n - 1].t) / span);
    return [b[0], b[1] + (b[1] - a[1]) * k, b[2] + (b[2] - a[2]) * k, b[3], b[4], b[5]];
  }

  let screen = null;
  // The camera: shows the whole length of the field and slides up and down the wide field with the ball carrier
  const VIEW = 1200;         // world units across the screen: the whole length, end zone to end zone
  let cam = null;
  function frame() {
    raf = null;
    if (!active() || $('mode-kickoff').hidden) return;
    const d = data(), F = d.field;
    if (!F) return;
    if (!fieldImg) fieldImg = makeField(F);
    const LW = Math.round(F.w / PX), LH = Math.round(F.h / PX);
    const canvas = $('krCanvas'), wrap = canvas.parentElement;
    const VW = Math.round(VIEW / PX), VH = Math.min(LH, Math.max(60, Math.round(VW * (wrap.clientHeight - 4) / Math.max(1, wrap.clientWidth - 4))));
    if (!screen || screen.width !== VW || screen.height !== VH) { screen = document.createElement('canvas'); screen.width = VW; screen.height = VH; }
    const g = screen.getContext('2d');
    g.imageSmoothingEnabled = false;

    const now = A.serverNow();
    const snap = sample(now - DELAY);
    last.caught = d.stage === 'run' || d.stage === 'down';
    let list = [];
    if (snap) { const mine = ownNow(now); list = snap.s.map(x => (x[0] === A.myId() && mine ? mine : x)).sort((u, v) => u[2] - v[2]); }
    const ret = list.find(x => x[0] === d.returner);
    // Follow the returner, looking ahead toward the end zone they're running at
    const fx = ret ? ret[1] / PX - VW * 0.38 : 0, fy = ret ? ret[2] / PX - VH / 2 : LH / 2 - VH / 2;
    const tx = Math.max(0, Math.min(LW - VW, fx)), ty = Math.max(0, Math.min(LH - VH, fy));
    if (!cam || cam.key !== key) cam = { x: tx, y: ty, key };
    cam.x += (tx - cam.x) * 0.12; cam.y += (ty - cam.y) * 0.12;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);

    g.save();
    g.translate(-cx, -cy);
    g.drawImage(fieldImg, 0, 0);
    g.font = `8px ${PIX}`; g.fillStyle = 'rgba(255,255,255,.5)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let yd = 10; yd < 100; yd += 10) { const n = yd <= 50 ? yd : 100 - yd; for (const yy of [14, LH - 13]) g.fillText(String(n), Math.round((F.goal[0] + yd * 10) / PX), yy); }
    if (snap) {
      if (d.kick && d.stage !== 'run' && d.stage !== 'down') {
        // Where the ball comes down: a blinking pixel target
        const lx = Math.round(d.kick.to[0] / PX), ly = Math.round(d.kick.to[1] / PX), on = Math.floor(now / 200) % 2;
        g.fillStyle = on ? '#f2c14e' : '#fff3c4';
        for (const [dx, dy] of [[-6, 0], [5, 0], [0, -6], [0, 5]]) g.fillRect(lx + dx, ly + dy, dx ? 2 : 1, dy ? 2 : 1);
        g.fillRect(lx - 4, ly - 4, 2, 1); g.fillRect(lx + 3, ly - 4, 2, 1); g.fillRect(lx - 4, ly + 4, 2, 1); g.fillRect(lx + 3, ly + 4, 2, 1);
      }
      if (ret && d.stage === 'run') { g.fillStyle = 'rgba(242,193,78,.4)'; g.fillRect(Math.round(ret[1] / PX), 0, 1, LH); }
      for (const e of list) drawSprite(g, e, now, e[0] === d.returner);
      drawBall(g, snap.b);
    }
    g.restore();

    // Blow the little screen up to fill the cabinet, sharp pixels and all
    const k = Math.max(1, Math.min((wrap.clientWidth - 4) / VW, (wrap.clientHeight - 4) / VH)), dpr = window.devicePixelRatio || 1;
    const cw = Math.round(VW * k), ch = Math.round(VH * k);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(screen, 0, 0, canvas.width, canvas.height);
    // Name tags in the arcade font, at full sharpness
    const u = (canvas.width / VW);
    ctx.font = `${Math.round(7 * dpr)}px ${PIX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const e of list) {
      const me = e[0] === A.myId(), label = me ? 'YOU' : nameOf(e[0]).toUpperCase().slice(0, 8);
      const tx2 = (e[1] / PX - cx) * u, ty2 = (e[2] / PX - 22 - cy) * u;
      if (tx2 < -40 || tx2 > canvas.width + 40) continue;
      const tw = ctx.measureText(label).width + 6 * dpr;
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(tx2 - tw / 2, ty2 - 11 * dpr, tw, 11 * dpr);
      ctx.fillStyle = me ? '#7dffb0' : e[0] === d.returner ? '#f2c14e' : '#ffffff';
      ctx.fillText(label, tx2, ty2 - 1.5 * dpr);
    }
    overlay(now);
    raf = requestAnimationFrame(frame);
  }

  function overlay(now) {
    const d = data(), o = $('krOverlay');
    let html = '';
    const who = d.returner === A.myId() ? 'YOU' : A.escape(nameOf(d.returner)).toUpperCase();
    if (d.stage === 'ready') html = `<b>${who} ${d.returner === A.myId() ? 'RETURN' : 'RETURNS'}</b><span>${amReturner() ? 'Catch it and take it to the house!' : 'Stop them! Everyone tackles.'} ${Math.max(1, Math.ceil((d.stageUntil - now) / 1000))}</span>`;
    else if (d.stage === 'kick' && amReturner()) html = '<b>CATCH IT!</b><span>Get under the circle</span>';
    else if (d.stage === 'down') {
      const r = d.results[d.results.length - 1];
      if (r) html = r.td ? `<b class="td">TOUCHDOWN!</b><span>${who} took it all the way</span>`
        : `<b>${r.why === 'Tackled' ? 'TACKLED' : r.why.toUpperCase()}</b><span>${r.tackler ? 'by ' + (r.tackler === A.myId() ? 'you' : A.escape(nameOf(r.tackler))) + ' · ' : ''}${r.yard} yards</span>`;
    }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; o.hidden = !html; }
    // The returner's boosts: one pip each, used ones go dark (everyone sees how many are left)
    const bx = $('krBoosts'), max = d.boostsMax || 0, left = d.boosts ?? 0;
    const showB = max && d.stage !== 'down' && d.stage !== 'done';
    const bh = showB ? `<span>${amReturner() ? 'YOUR BOOSTS' : A.escape(nameOf(d.returner)).toUpperCase() + "'S BOOSTS"}</span><div>${Array.from({ length: max }, (_, k) => `<i class="${k < left ? 'on' : ''}">⚡</i>`).join('')}</div>${amReturner() ? '<small>Shift / BOOST</small>' : ''}` : '';
    if (bx.dataset.html !== bh) { if (bx.dataset.html && bh && (bx.dataset.left || 0) > left) { bx.classList.remove('used'); void bx.offsetWidth; bx.classList.add('used'); } bx.innerHTML = bh; bx.dataset.html = bh; bx.dataset.left = left; bx.hidden = !bh; }
    if ($('khBurst')) $('khBurst').textContent = left ? `BOOST ×${left}` : 'NO BOOSTS';
  }

  // ---------- controls ----------
  const held = new Set();
  let sent = '';
  function sendMove() {
    if (!active() || !inPlay()) return;
    const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    const k = x + ',' + y;
    if (k === sent) return;
    sent = k;
    A.api('act', { type: 'move', x, y }).catch(() => {});
  }
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  window.addEventListener('keydown', e => {
    if (!active() || !inPlay() || e.target.matches('input, textarea')) return;
    if (KEYS[e.code]) { e.preventDefault(); held.add(KEYS[e.code]); sendMove(); }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) A.api('act', { type: 'spin' }).catch(() => {}); }
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); if (!e.repeat) A.api('act', { type: 'burst' }).catch(() => {}); }
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code]) { held.delete(KEYS[e.code]); sendMove(); } });
  window.addEventListener('blur', () => { held.clear(); sendMove(); });

  // ---------- phone controls: a thumb-stick and two buttons (phones have no arrow keys) ----------
  if (document.documentElement.classList.contains('phone')) {
    const stick = $('khStick'), knob = stick.querySelector('i');
    let sid = null;
    const steer = e => {
      const r = stick.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const m = Math.hypot(dx, dy), lim = r.width / 2, k = m > lim ? lim / m : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      held.clear();
      if (m > r.width * 0.18) { if (dx > m * 0.38) held.add('right'); if (dx < -m * 0.38) held.add('left'); if (dy > m * 0.38) held.add('down'); if (dy < -m * 0.38) held.add('up'); }
      sendMove();
    };
    stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); steer(e); e.preventDefault(); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) steer(e); });
    const release = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; held.clear(); sendMove(); };
    stick.addEventListener('pointerup', release); stick.addEventListener('pointercancel', release);
    $('khSpin').addEventListener('pointerdown', e => { e.preventDefault(); A.api('act', { type: 'spin' }).catch(() => {}); });
    $('khBurst').addEventListener('pointerdown', e => { e.preventDefault(); A.api('act', { type: 'burst' }).catch(() => {}); });
    setInterval(() => { $('khPad').hidden = !(active() && inPlay()); }, 300);
  }

  // ---------- screens ----------
  function renderBoard() {
    const d = data();
    $('krBoard').innerHTML = (d.order || []).map((id, i) => {
      const r = d.results[i], now = i === d.turn && d.stage !== 'down';
      return `<div class="kr-row ${now ? 'now' : ''} ${r && r.td ? 'td' : ''}">${player(id) ? A.avatar(player(id)) : ''}<b>${A.escape((id === A.myId() ? 'You' : nameOf(id)).toUpperCase().slice(0, 9))}</b><span>${r ? (r.td ? 'TD!' : r.yard + ' YD') : now ? 'UP' : '---'}</span></div>`;
    }).join('');
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    const best = d.results.slice().sort((a, b) => b.yard - a.yard)[0];
    $('krResults').innerHTML = A.resultCards(players, pts, p => {
      const r = d.results.find(x => x.player === p.id);
      const tackles = d.results.filter(x => x.by === p.id).length;
      return [r ? `<span class="${r === best ? 'best' : ''}">${r.td ? 'Touchdown!' : r.yard + ' yd return'}</span>` : '', tackles ? `<span>${tackles} tackle${tackles > 1 ? 's' : ''}</span>` : ''];
    });
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (key !== k) { key = k; ticks = []; held.clear(); sent = ''; fieldImg = null; screen = null; }
    const revealed = A.state.phase !== 'playing';
    document.querySelector('#mode-kickoff .kr-play').hidden = revealed;
    $('krResults').hidden = !revealed;
    if (!d.order) return;
    const me = amReturner();
    $('krKeys').innerHTML = !inPlay() ? 'WATCHING' : me
      ? 'YOU HAVE THE BALL<br><em>SPACE</em> SPIN &middot; <em>SHIFT</em> BOOST'
      : 'STOP THEM!<br><em>SPACE</em> DIVE';
    $('krTurn').textContent = d.turn >= 0 ? `PLAYER ${d.turn + 1} OF ${d.order.length}` : '';
    renderBoard();
    if (d.snap && !ticks.length) ticks.push(d.snap);
    if (revealed) renderResults();
    else if (!raf) raf = requestAnimationFrame(frame);
  }

  A.modes.kickoff = {
    render,
    sideStatus: p => {
      const d = data();
      if (!d.order) return '';
      const r = d.results.find(x => x.player === p.id);
      return p.id === d.returner && d.stage !== 'down' ? '🏈 returning' : r ? (r.td ? 'TD!' : `${r.yard} yd`) : 'tackling';
    },
  };
})();
