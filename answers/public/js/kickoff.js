// Mini-game: Kick Return. One returner against everyone else, on a retro football field.
// The server runs the play and streams positions; this draws it and sends your keys.
(() => {
  const { $ } = A;
  const DELAY = 80;
  const RET = '#f2c14e', DEF = '#e5484d';
  const PIX = "'Press Start 2P', monospace";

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
    const S = 4; // 1 field pixel = 4 world units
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
    for (const [ex, rot, txt] of [[F.goal[0] / S / 2, -Math.PI / 2, 'RETURN'], [(F.goal[1] + F.w) / S / 2, Math.PI / 2, 'ANSWERS']]) {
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

  function drawPlayer(ctx, F, s, now, isRet, me) {
    const [id, x, y, fx, fy, flags] = s;
    const p = player(id), r = F.r, spin = flags & 1, fast = flags & 2, down = flags & 4;
    const jersey = isRet ? RET : DEF;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(3, 5, r + 2, r * 0.7, 0, 0, 7); ctx.fill();
    if (fast && !down) { // speed lines
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
      for (const o of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(-fx * (r + 4) - fy * o, -fy * (r + 4) + fx * o); ctx.lineTo(-fx * (r + 22) - fy * o, -fy * (r + 22) + fx * o); ctx.stroke(); }
    }
    ctx.rotate(spin ? now / 40 : down ? 1.3 : 0);
    // Shoulder pads: a chunky block body, like an old cartridge game
    ctx.fillStyle = jersey; rr(ctx, -r, -r * 0.72, r * 2, r * 1.44, 4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(-r, r * 0.28, r * 2, r * 0.44);
    // Helmet with your face
    const hr = r * 0.78;
    ctx.fillStyle = isRet ? '#fff4d1' : '#ffd9d9'; ctx.beginPath(); ctx.arc(0, -2, hr + 2, 0, 7); ctx.fill();
    const img = p && faceImg(p);
    if (img && img.complete && img.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, -2, hr, 0, 7); ctx.clip(); ctx.drawImage(img, -hr * 1.1, -2 - hr * 1.1, hr * 2.2, hr * 2.2); ctx.restore(); }
    else { ctx.fillStyle = '#9aa3b5'; ctx.beginPath(); ctx.arc(0, -2, hr, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(30,30,40,.7)'; ctx.lineWidth = 1.5;
    for (const o of [-2, 3]) { ctx.beginPath(); ctx.moveTo(-hr * 0.8, o); ctx.lineTo(hr * 0.8, o); ctx.stroke(); }
    ctx.restore();
    if (me) { ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    // Name tag in pixel type
    ctx.font = `8px ${PIX}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const label = me ? 'YOU' : nameOf(id).toUpperCase().slice(0, 10), tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - tw / 2, y - r - 20, tw, 13);
    ctx.fillStyle = isRet ? RET : '#fff'; ctx.fillText(label, x, y - r - 8);
  }

  function drawBall(ctx, b) {
    if (!b) return;
    const [x, y, h, held] = b;
    if (held) return; // tucked under the returner's arm
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 9 - h / 40, 5 - h / 70, 0, 0, 7); ctx.fill();
    const s = 1 + h / 110;
    ctx.save(); ctx.translate(x, y - h); ctx.rotate(performance.now() / 120); ctx.scale(s, s);
    ctx.fillStyle = '#8b4a1f'; ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
    for (const o of [-2, 0, 2]) { ctx.beginPath(); ctx.moveTo(o, -2); ctx.lineTo(o, 2); ctx.stroke(); }
    ctx.restore();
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

  function frame() {
    raf = null;
    if (!active() || $('mode-kickoff').hidden) return;
    const d = data(), F = d.field;
    if (!F) return;
    if (!fieldImg) fieldImg = makeField(F);
    const canvas = $('krCanvas'), wrap = canvas.parentElement;
    const PAD = 10, W = F.w + PAD * 2, H = F.h + PAD * 2;
    const s = Math.min((wrap.clientWidth - 4) / W, (wrap.clientHeight - 4) / H), dpr = window.devicePixelRatio || 1;
    const cw = Math.round(W * s), ch = Math.round(H * s);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, PAD * s * dpr, PAD * s * dpr);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fieldImg, 0, 0, F.w, F.h);
    ctx.imageSmoothingEnabled = true;
    // Yard numbers
    ctx.font = `14px ${PIX}`; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let yd = 10; yd < 100; yd += 10) { const n = yd <= 50 ? yd : 100 - yd; for (const yy of [40, F.h - 40]) ctx.fillText(String(n), F.goal[0] + yd * 10, yy); }

    const now = A.serverNow();
    const snap = sample(now - DELAY), latest = ticks[ticks.length - 1] || snap;
    if (snap) {
      const mine = ownNow(now);
      // Where the ball will come down
      if (d.kick && d.stage !== 'run' && d.stage !== 'down') {
        const [lx, ly] = d.kick.to, pulse = 1 + Math.sin(now / 120) * 0.15;
        ctx.strokeStyle = 'rgba(242,193,78,.9)'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(lx, ly, 24 * pulse, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      }
      const list = snap.s.map(x => (x[0] === A.myId() && mine ? mine : x)).sort((u, v) => u[2] - v[2]);
      for (const e of list) drawPlayer(ctx, F, e, now, e[0] === d.returner, e[0] === A.myId());
      drawBall(ctx, snap.b);
      // Line of scrimmage marker: how far the returner has got
      const ret = list.find(x => x[0] === d.returner);
      if (ret && d.stage === 'run') { ctx.fillStyle = 'rgba(242,193,78,.35)'; ctx.fillRect(ret[1] - 1.5, 0, 3, F.h); }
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

  // ---------- screens ----------
  function renderBoard() {
    const d = data();
    $('krBoard').innerHTML = (d.order || []).map((id, i) => {
      const r = d.results[i], now = i === d.turn && d.stage !== 'down';
      return `<div class="kr-row ${now ? 'now' : ''} ${r && r.td ? 'td' : ''}">${player(id) ? A.avatar(player(id)) : ''}<b>${A.escape(id === A.myId() ? 'You' : nameOf(id))}</b><span>${r ? (r.td ? 'TD!' : r.yard + ' yd') : now ? 'up now' : ''}</span></div>`;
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
    if (key !== k) { key = k; ticks = []; held.clear(); sent = ''; fieldImg = null; }
    const revealed = A.state.phase !== 'playing';
    document.querySelector('#mode-kickoff .kr-play').hidden = revealed;
    $('krResults').hidden = !revealed;
    if (!d.order) return;
    const me = amReturner();
    $('krKeys').innerHTML = !inPlay() ? '' : me
      ? '<kbd>W A S D</kbd> run · <kbd>Space</kbd> spin (breaks a tackle) · <kbd>Shift</kbd> burst of speed'
      : '<kbd>W A S D</kbd> run · <kbd>Space</kbd> dive (miss and you eat turf)';
    $('krTurn').textContent = d.turn >= 0 ? `Return ${d.turn + 1} of ${d.order.length}` : '';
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
