// Mini-game: Air Hockey. Two teams at one table. Move the mouse (or drag a finger) to slide
// your mallet around your half. The server runs the physics and streams positions about
// 20 times a second; this draws them smoothly and sends where you're pointing.
(() => {
  const { $ } = A;
  const TEAM = { red: '#ff5c7a', blue: '#5b8cff' };
  const TEAM_NAME = { red: 'Red', blue: 'Blue' };
  const DELAY = 80; // draw slightly in the past so movement between updates is smooth
  const PAD = 34;   // room around the table for the rails

  let ticks = [], raf = null, key = null, view = null;
  // Your own mallet is moved right here every frame, the same way the server moves it,
  // so it glides under your hand instead of hopping each time an update arrives.
  let own = null, lastFrame = 0;
  const trail = [];
  const round = () => A.state.round;
  const data = () => round().data || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'hockey';
  const player = id => A.state.players.find(p => p.id === id);
  const teamOf = id => ((data().teams || {}).red || []).includes(id) ? 'red' : 'blue';
  const nameOf = id => (id && id.startsWith('cpu') ? 'CPU' : (player(id) || {}).name || '?');
  const atTable = () => { const t = data().teams; return t && (t.red.includes(A.myId()) || t.blue.includes(A.myId())); };

  A.onTick = t => {
    if (!active()) return;
    ticks.push(t);
    if (ticks.length > 30) ticks.shift();
  };

  // ---------- drawing ----------
  const faces = {};
  function faceImg(p) {
    const k = p.id + JSON.stringify(p.look) + p.color;
    if (!faces[k]) {
      const url = A.lookURL && A.lookURL(p.color, p.look, 'face');
      const img = new Image();
      if (url) img.src = url;
      faces[k] = img;
    }
    return faces[k];
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  let tableCache = null;
  function drawTable(ctx, T) {
    const { w, h, corner, slot } = T;
    // Rails
    rr(ctx, -22, -22, w + 44, h + 44, corner + 22);
    const rail = ctx.createLinearGradient(0, -22, 0, h + 22);
    rail.addColorStop(0, '#3a4150'); rail.addColorStop(1, '#232833');
    ctx.fillStyle = rail; ctx.fill();
    // Goal slots cut into the end rails
    ctx.fillStyle = '#07080b';
    ctx.fillRect(-22, h / 2 - slot / 2, 24, slot); ctx.fillRect(w - 2, h / 2 - slot / 2, 24, slot);
    for (const [x, team] of [[-22, 'red'], [w + 20, 'blue']]) { ctx.fillStyle = TEAM[team]; ctx.fillRect(x, h / 2 - slot / 2 - 4, 2, slot + 8); }
    // Playing surface
    rr(ctx, 0, 0, w, h, corner);
    const top = ctx.createLinearGradient(0, 0, w, h);
    top.addColorStop(0, '#f7fafc'); top.addColorStop(1, '#e6edf4');
    ctx.fillStyle = top; ctx.fill();
    ctx.save(); ctx.clip();
    // Air holes
    ctx.fillStyle = 'rgba(70, 90, 120, .16)';
    for (let x = 18; x < w; x += 26) for (let y = 16; y < h; y += 26) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); }
    // Team halves, lightly tinted
    ctx.fillStyle = 'rgba(255, 92, 122, .05)'; ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = 'rgba(91, 140, 255, .05)'; ctx.fillRect(w / 2, 0, w / 2, h);
    // Center line and circle
    ctx.strokeStyle = 'rgba(40, 50, 70, .35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w / 2, h / 2, 70, 0, 7); ctx.stroke();
    // Goal creases
    for (const [x, team] of [[0, 'red'], [w, 'blue']]) {
      ctx.strokeStyle = TEAM[team]; ctx.lineWidth = 3; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(x, h / 2, slot / 2 + 30, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Shine along the top edge
    rr(ctx, 0, 0, w, h, corner);
    ctx.strokeStyle = 'rgba(255, 255, 255, .7)'; ctx.lineWidth = 2; ctx.stroke();
  }

  function drawMallet(ctx, T, id, x0, y0, me) {
    const team = teamOf(id), r = T.malletR, p = player(id);
    // Draw upright even when the table is turned sideways on a phone
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(view ? view.upright : 0);
    const x = 0, y = 0;
    ctx.fillStyle = 'rgba(20, 30, 50, .22)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 6, r + 1, r * 0.92, 0, 0, 7); ctx.fill();
    // Outer ring in team color, a dark groove, then the knob with your face
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r);
    g.addColorStop(0, TEAM[team]); g.addColorStop(1, team === 'red' ? '#c93a55' : '#3d64c9');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, .25)'; ctx.beginPath(); ctx.arc(x, y, r * 0.68, 0, 7); ctx.fill();
    const kr = r * 0.6;
    ctx.fillStyle = p ? p.color : '#9aa3b5'; ctx.beginPath(); ctx.arc(x, y - 2, kr, 0, 7); ctx.fill();
    const img = p && faceImg(p);
    if (img && img.complete && img.naturalWidth) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y - 2, kr, 0, 7); ctx.clip();
      ctx.drawImage(img, x - kr * 1.08, y - 2 - kr * 1.08, kr * 2.16, kr * 2.16);
      ctx.restore();
    } else if (!p) {
      ctx.fillStyle = '#fff'; ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CPU', x, y - 1);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, .55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r - 1, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
    if (me) { ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke(); }
    ctx.font = '600 13px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const label = me ? 'You' : nameOf(id), tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(15, 18, 24, .72)'; rr(ctx, x - tw / 2, y - r - 24, tw, 18, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, x, y - r - 8);
    ctx.restore();
  }

  function drawPuck(ctx, T, x, y, speed) {
    const r = T.puckR;
    trail.push([x, y]); if (trail.length > 10) trail.shift();
    if (speed > 250) trail.forEach(([tx, ty], i) => { ctx.fillStyle = `rgba(242, 193, 78, ${0.035 * i})`; ctx.beginPath(); ctx.arc(tx, ty, r * (0.5 + i / 20), 0, 7); ctx.fill(); });
    ctx.fillStyle = 'rgba(20, 30, 50, .25)'; ctx.beginPath(); ctx.arc(x + 3, y + 4, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#16181f'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, .22)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, 7); ctx.fill();
  }

  // Positions at a moment in time, blended between the two updates around it.
  function sample(time) {
    if (!ticks.length) return data().snap;
    let a = ticks[0], b = ticks[ticks.length - 1];
    if (time >= b.t) return b;
    for (let i = ticks.length - 1; i > 0; i--) if (ticks[i - 1].t <= time) { a = ticks[i - 1]; b = ticks[i]; break; }
    const k = Math.max(0, Math.min(1, (time - a.t) / Math.max(1, b.t - a.t)));
    const L = (u, v) => u + (v - u) * k;
    const prev = Object.fromEntries(a.s.map(s => [s[0], s]));
    // A puck that bounced between the two updates would cut the corner, so don't blend big jumps
    const jump = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) > 150;
    return {
      s: b.s.map(s => { const o = prev[s[0]] || s; return [s[0], L(o[1], s[1]), L(o[2], s[2])]; }),
      p: jump ? b.p : [L(a.p[0], b.p[0]), L(a.p[1], b.p[1]), b.p[2]],
    };
  }

  function frame() {
    raf = null;
    if (!active() || $('mode-hockey').hidden) return;
    const d = data(), T = d.table;
    if (!T) return;
    const canvas = $('hkCanvas'), wrap = canvas.parentElement;
    // On a tall screen (a phone held upright) the table turns so your own half is at the bottom
    const turn = wrap.clientHeight > wrap.clientWidth * 1.1 ? (teamOf(A.myId()) === 'blue' && atTable() ? 'blue' : 'red') : null;
    const W = (turn ? T.h : T.w) + PAD * 2, H = (turn ? T.w : T.h) + PAD * 2;
    const s = Math.min((wrap.clientWidth - 4) / W, (wrap.clientHeight - 4) / H), dpr = window.devicePixelRatio || 1;
    const cw = Math.round(W * s), ch = Math.round(H * s);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; }
    view = { s, T, turn, upright: turn === 'red' ? Math.PI / 2 : turn === 'blue' ? -Math.PI / 2 : 0 };
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = s * dpr;
    if (turn === 'red') ctx.setTransform(0, -k, k, 0, PAD * k, (T.w + PAD) * k);       // left end at the bottom
    else if (turn === 'blue') ctx.setTransform(0, k, -k, 0, (T.h + PAD) * k, PAD * k); // right end at the bottom
    else ctx.setTransform(k, 0, 0, k, PAD * k, PAD * k);
    drawTable(ctx, T);

    const now = A.serverNow();
    const snap = sample(now - DELAY);
    const latest = ticks[ticks.length - 1] || snap;
    const t = performance.now(), dt = Math.min(0.05, (t - (lastFrame || t)) / 1000);
    lastFrame = t;
    if (snap) {
      const srv = latest && latest.s.find(x => x[0] === A.myId());
      if (srv) stepOwn(T, srv, dt);
      drawPuck(ctx, T, snap.p[0], snap.p[1], snap.p[2]);
      for (const m of snap.s) {
        if (m[0] === A.myId() && own) drawMallet(ctx, T, m[0], own.x, own.y, true);
        else drawMallet(ctx, T, m[0], m[1], m[2], m[0] === A.myId());
      }
    }
    overlay(now);
    raf = requestAnimationFrame(frame);
  }

  function clampHalf(T, x, y) {
    const r = T.malletR, red = teamOf(A.myId()) === 'red';
    return [Math.max(red ? r : T.w / 2 + r, Math.min(red ? T.w / 2 - r : T.w - r, x)), Math.max(r, Math.min(T.h - r, y))];
  }
  function stepOwn(T, srv, dt) {
    if (!own) own = { x: srv[1], y: srv[2], tx: srv[1], ty: srv[2] };
    const dx = own.tx - own.x, dy = own.ty - own.y, d = Math.hypot(dx, dy), step = (T.speed || 1700) * dt;
    if (d > 0) { const k = Math.min(1, step / d); own.x += dx * k; own.y += dy * k; }
    [own.x, own.y] = clampHalf(T, own.x, own.y);
    // If a teammate shoved us on the server, drift back to where the server says we are
    const off = Math.hypot(srv[1] - own.x, srv[2] - own.y);
    // (The server is always a moment behind while you move, so only correct once you've stopped.)
    if (d < 2 && off > 3) { own.x += (srv[1] - own.x) * 0.1; own.y += (srv[2] - own.y) * 0.1; }
  }

  function overlay(now) {
    const d = data(), o = $('hkOverlay');
    let html = '';
    if (d.stage === 'faceoff') html = `<b>${Math.max(1, Math.ceil((d.stageUntil - now) / 1000))}</b><span>${d.goalLog && d.goalLog.length ? `${TEAM_NAME[d.lastGoal.team === 'red' ? 'blue' : 'red']}'s puck` : 'Get ready'}</span>`;
    else if (d.stage === 'goal' && d.lastGoal) {
      const g = d.lastGoal;
      html = `<b style="color:${TEAM[g.team]}">GOAL!</b><span>${g.by ? (g.by === A.myId() ? 'You scored' : A.escape(nameOf(g.by)) + ' scores') : g.own ? 'Own goal!' : TEAM_NAME[g.team] + ' scores'} for ${TEAM_NAME[g.team]}</span>`;
    }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; o.hidden = !html; }
  }

  // ---------- controls: point with the mouse or a finger ----------
  let pending = null, sending = false, lastSent = 0;
  function aim(e) {
    if (!active() || !atTable() || !view) return;
    const rect = $('hkCanvas').getBoundingClientRect();
    const u = (e.clientX - rect.left) / view.s, v = (e.clientY - rect.top) / view.s, T = view.T;
    const x = view.turn === 'red' ? T.w + PAD - v : view.turn === 'blue' ? v - PAD : u - PAD;
    const y = view.turn === 'red' ? u - PAD : view.turn === 'blue' ? T.h + PAD - u : v - PAD;
    pending = { x: Math.round(x), y: Math.round(y) };
    if (own) [own.tx, own.ty] = clampHalf(view.T, x, y);
    flush();
  }
  function flush() {
    if (!pending || sending) return;
    const wait = 25 - (Date.now() - lastSent);
    if (wait > 0) { setTimeout(flush, wait); return; }
    const body = pending; pending = null; sending = true; lastSent = Date.now();
    A.api('act', body).catch(() => {}).finally(() => { sending = false; if (pending) flush(); });
  }
  // Follow the pointer anywhere on the page, so a big swing past the table still counts
  window.addEventListener('pointermove', aim);
  $('hkCanvas').addEventListener('pointerdown', e => { aim(e); e.preventDefault(); });
  $('hkCanvas').addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // ---------- screens ----------
  function teamList(team) {
    const d = data();
    return `<b style="color:${TEAM[team]}">${TEAM_NAME[team]}</b>` + (d.teams[team] || []).map(id => {
      const p = player(id);
      return `<span class="${id === A.myId() ? 'me' : ''}">${p ? A.avatar(p) : '<i class="cpu">CPU</i>'}${A.escape(id === A.myId() ? 'You' : nameOf(id))}</span>`;
    }).join('');
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    const { red, blue } = d.score;
    const winner = red === blue ? null : red > blue ? 'red' : 'blue';
    $('hkResults').innerHTML = `
      <div class="hk-final"><b style="color:${TEAM.red}">${red}</b><span>${winner ? `${TEAM_NAME[winner]} wins` : 'Tie game'}</span><b style="color:${TEAM.blue}">${blue}</b></div>
      ${A.resultCards(players, pts, p => {
        const team = teamOf(p.id), goals = (d.goals || {})[p.id] || 0;
        return [`<span style="color:${TEAM[team]}">${TEAM_NAME[team]}${winner === team ? ' · won' : ''}</span>`, goals ? `<span class="best">${goals} goal${goals > 1 ? 's' : ''}</span>` : ''];
      })}`;
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (key !== k) { key = k; ticks = []; own = null; }
    const revealed = A.state.phase !== 'playing';
    document.querySelector('#mode-hockey .hk-wrap').hidden = revealed;
    $('hkResults').hidden = !revealed;
    document.querySelector('#mode-hockey .hk-keys').hidden = revealed || !atTable();
    if (!d.teams) return;
    $('hkRed').innerHTML = teamList('red');
    $('hkBlue').innerHTML = teamList('blue');
    $('hkScore').innerHTML = `<span style="color:${TEAM.red}">${d.score.red}</span> – <span style="color:${TEAM.blue}">${d.score.blue}</span>`;
    $('hkClock').textContent = atTable() ? `You're on ${TEAM_NAME[teamOf(A.myId())]} · you defend the ${teamOf(A.myId()) === 'red' ? 'left' : 'right'} slot` : '';
    if (d.snap && !ticks.length) ticks.push(d.snap);
    if (revealed) renderResults();
    else if (!raf) raf = requestAnimationFrame(frame);
  }

  A.modes.hockey = {
    render,
    sideStatus: p => {
      const d = data();
      if (!d.teams) return '';
      const g = (d.goals || {})[p.id] || 0;
      return `<span style="color:${TEAM[teamOf(p.id)]}">${TEAM_NAME[teamOf(p.id)]}</span>${g ? ` · ${g} goal${g > 1 ? 's' : ''}` : ''}`;
    },
  };
})();
