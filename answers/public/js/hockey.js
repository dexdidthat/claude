// Mini-game: Hockey. Two teams on one rink. The server runs the physics and streams
// positions about 20 times a second; this draws them smoothly and sends your keys.
(() => {
  const { $ } = A;
  const TEAM = { red: '#ff5c7a', blue: '#5b8cff' };
  const TEAM_NAME = { red: 'Red', blue: 'Blue' };
  const DELAY = 90; // draw others slightly in the past so movement between updates is smooth

  let ticks = [];      // recent position updates
  let raf = null, key = null;
  const trail = [];
  const round = () => A.state.round;
  const data = () => round().data || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'hockey';
  const player = id => A.state.players.find(p => p.id === id);
  const teamOf = id => ((data().teams || {}).red || []).includes(id) ? 'red' : 'blue';
  const nameOf = id => (id && id.startsWith('cpu') ? 'CPU' : (player(id) || {}).name || '?');
  const onIce = () => { const t = data().teams; return t && (t.red.includes(A.myId()) || t.blue.includes(A.myId())); };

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

  function drawRink(ctx, R) {
    const { w, h, corner, mouth, goalX } = R;
    // Ice
    rr(ctx, 0, 0, w, h, corner);
    const ice = ctx.createLinearGradient(0, 0, 0, h);
    ice.addColorStop(0, '#f3f7fb'); ice.addColorStop(1, '#e2ebf3');
    ctx.fillStyle = ice; ctx.fill();
    ctx.save(); ctx.clip();
    // Skate scratches, for texture
    ctx.strokeStyle = 'rgba(120, 150, 180, .07)'; ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) { const y = (i * 137) % h, x = (i * 389) % w; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 60, y + 8, x + 130, y - 4); ctx.stroke(); }
    // Lines
    ctx.fillStyle = 'rgba(217, 74, 90, .85)'; ctx.fillRect(w / 2 - 4, 0, 8, h);
    ctx.fillStyle = 'rgba(74, 115, 217, .8)'; ctx.fillRect(w * 0.33 - 5, 0, 10, h); ctx.fillRect(w * 0.67 - 5, 0, 10, h);
    ctx.fillStyle = 'rgba(217, 74, 90, .7)'; ctx.fillRect(goalX[0] - 1.5, 0, 3, h); ctx.fillRect(goalX[1] - 1.5, 0, 3, h);
    // Center circle and face-off circles
    ctx.strokeStyle = 'rgba(74, 115, 217, .8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 70, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(74, 115, 217, .9)'; ctx.beginPath(); ctx.arc(w / 2, h / 2, 6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 74, 90, .6)';
    for (const x of [w * 0.17, w * 0.83]) for (const y of [h * 0.27, h * 0.73]) {
      ctx.beginPath(); ctx.arc(x, y, 52, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(217, 74, 90, .8)'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
    }
    // Creases
    ctx.fillStyle = 'rgba(110, 160, 230, .28)'; ctx.strokeStyle = 'rgba(217, 74, 90, .7)'; ctx.lineWidth = 2;
    for (const [x, dir] of [[goalX[0], 1], [goalX[1], -1]]) {
      ctx.beginPath(); ctx.arc(x, h / 2, 62, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // Nets
    for (const [x, dir, team] of [[goalX[0], -1, 'red'], [goalX[1], 1, 'blue']]) {
      const nx = dir < 0 ? x - 30 : x, ny = h / 2 - mouth / 2;
      ctx.fillStyle = 'rgba(30, 34, 44, .18)'; ctx.fillRect(nx, ny, 30, mouth);
      ctx.strokeStyle = 'rgba(30, 34, 44, .25)'; ctx.lineWidth = 1;
      for (let k = 6; k < mouth; k += 9) { ctx.beginPath(); ctx.moveTo(nx, ny + k); ctx.lineTo(nx + 30, ny + k); ctx.stroke(); }
      for (let k = 6; k < 30; k += 9) { ctx.beginPath(); ctx.moveTo(nx + k, ny); ctx.lineTo(nx + k, ny + mouth); ctx.stroke(); }
      ctx.strokeStyle = TEAM[team]; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, ny); ctx.lineTo(nx + (dir < 0 ? 0 : 30), ny); ctx.lineTo(nx + (dir < 0 ? 0 : 30), ny + mouth); ctx.lineTo(x, ny + mouth); ctx.stroke();
    }
    // Boards
    rr(ctx, 0, 0, w, h, corner);
    ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, .5)'; ctx.lineWidth = 2;
    rr(ctx, 4, 4, w - 8, h - 8, corner - 4); ctx.stroke();
  }

  function drawSkater(ctx, R, s, me) {
    const [id, x, y, fx, fy, dashing] = s;
    const team = teamOf(id), r = R.skaterR, p = player(id);
    // Shadow
    ctx.fillStyle = 'rgba(20, 30, 50, .18)';
    ctx.beginPath(); ctx.ellipse(x + 3, y + 5, r + 2, r * 0.75, 0, 0, 7); ctx.fill();
    if (dashing) {
      ctx.strokeStyle = 'rgba(40, 50, 70, .35)'; ctx.lineWidth = 2;
      for (const o of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(x - fx * (r + 6) - fy * o, y - fy * (r + 6) + fx * o); ctx.lineTo(x - fx * (r + 26) - fy * o, y - fy * (r + 26) + fx * o); ctx.stroke(); }
    }
    // Stick
    const sx = x + fx * (r + 14) + fy * 8, sy = y + fy * (r + 14) - fx * 8;
    ctx.strokeStyle = '#3b2c22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + fy * 10, y - fx * 10); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - fy * 9, sy + fx * 9); ctx.stroke();
    // Body: team jersey ring with your face
    ctx.fillStyle = TEAM[team];
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = p ? p.color : '#9aa3b5';
    ctx.beginPath(); ctx.arc(x, y, r - 4, 0, 7); ctx.fill();
    const img = p && faceImg(p);
    if (img && img.complete && img.naturalWidth) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 4, 0, 7); ctx.clip();
      ctx.drawImage(img, x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1);
      ctx.restore();
    } else if (!p) {
      ctx.fillStyle = '#fff'; ctx.font = '700 10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CPU', x, y + 1);
    }
    if (me) { ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke(); }
    // Name
    ctx.font = '600 13px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const label = me ? 'You' : nameOf(id);
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(15, 18, 24, .72)'; rr(ctx, x - tw / 2, y - r - 24, tw, 18, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, x, y - r - 8);
  }

  function drawGoalie(ctx, R, team, y) {
    const x = team === 'red' ? R.goalX[0] + 14 : R.goalX[1] - 14, r = R.goalieR;
    ctx.fillStyle = 'rgba(20, 30, 50, .18)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 5, r + 3, r * 0.8, 0, 0, 7); ctx.fill();
    // Pads
    ctx.fillStyle = '#f5f5f2'; ctx.strokeStyle = TEAM[team]; ctx.lineWidth = 2;
    for (const o of [-1, 1]) { rr(ctx, x - 7, y + o * (r - 2) - 9, 14, 18, 5); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = TEAM[team]; ctx.beginPath(); ctx.arc(x, y, r - 4, 0, 7); ctx.fill();
    // Mask
    ctx.fillStyle = '#fafafa'; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill();
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5;
    for (const o of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(x - 7, y + o); ctx.lineTo(x + 7, y + o); ctx.stroke(); }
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
    return {
      s: b.s.map(s => { const o = prev[s[0]] || s; return [s[0], L(o[1], s[1]), L(o[2], s[2]), s[3], s[4], s[5]]; }),
      p: [L(a.p[0], b.p[0]), L(a.p[1], b.p[1]), b.p[2]],
      g: [L(a.g[0], b.g[0]), L(a.g[1], b.g[1])],
    };
  }

  function frame() {
    raf = null;
    if (!active() || $('mode-hockey').hidden) return;
    const d = data(), R = d.rink;
    if (!R) return;
    const canvas = $('hkCanvas'), wrap = canvas.parentElement;
    const PAD = 46, W = R.w + PAD * 2, Hh = R.h + 16;
    const s = Math.min((wrap.clientWidth - 4) / W, (wrap.clientHeight - 4) / Hh), dpr = window.devicePixelRatio || 1;
    const cw = Math.round(W * s), ch = Math.round(Hh * s);
    if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, PAD * s * dpr, 8 * s * dpr);
    drawRink(ctx, R);

    const now = A.serverNow();
    const snap = sample(now - DELAY);
    const latest = ticks[ticks.length - 1] || snap;
    if (snap) {
      drawGoalie(ctx, R, 'red', snap.g[0]);
      drawGoalie(ctx, R, 'blue', snap.g[1]);
      // Your own skater uses the newest position, so your keys feel quick
      const mine = latest && latest.s.find(x => x[0] === A.myId());
      const list = snap.s.map(x => (x[0] === A.myId() && mine ? mine : x)).sort((u, v) => u[2] - v[2]);
      // Puck, with a little trail when it's flying
      let [px, py, owner] = snap.p;
      if (owner === A.myId() && mine) { px = mine[1] + mine[3] * (R.skaterR + R.puckR + 3); py = mine[2] + mine[4] * (R.skaterR + R.puckR + 3); }
      trail.push([px, py]); if (trail.length > 8) trail.shift();
      if (!owner) trail.forEach(([tx, ty], i) => { ctx.fillStyle = `rgba(20, 24, 32, ${0.04 * i})`; ctx.beginPath(); ctx.arc(tx, ty, R.puckR * (0.5 + i / 16), 0, 7); ctx.fill(); });
      for (const sk of list) drawSkater(ctx, R, sk, sk[0] === A.myId());
      ctx.fillStyle = 'rgba(20, 30, 50, .25)'; ctx.beginPath(); ctx.ellipse(px + 2, py + 3, R.puckR, R.puckR * 0.7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#14161c'; ctx.beginPath(); ctx.arc(px, py, R.puckR, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, .25)'; ctx.beginPath(); ctx.arc(px - 2, py - 2, R.puckR * 0.45, 0, 7); ctx.fill();
    }
    overlay(now);
    raf = requestAnimationFrame(frame);
  }

  function overlay(now) {
    const d = data(), o = $('hkOverlay');
    let html = '';
    if (d.stage === 'faceoff') html = `<b>Face-off</b><span>${Math.max(1, Math.ceil((d.stageUntil - now) / 1000))}</span>`;
    else if (d.stage === 'goal' && d.lastGoal) {
      const g = d.lastGoal;
      html = `<b style="color:${TEAM[g.team]}">GOAL!</b><span>${g.by ? (g.by === A.myId() ? 'You scored' : A.escape(nameOf(g.by)) + ' scores') : g.own ? 'Own goal!' : TEAM_NAME[g.team] + ' scores'} for ${TEAM_NAME[g.team]}</span>`;
    }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; o.hidden = !html; }
  }

  // ---------- controls ----------
  const held = new Set();
  let sent = '';
  function sendMove() {
    if (!active() || !onIce()) return;
    const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    const k = x + ',' + y;
    if (k === sent) return;
    sent = k;
    A.api('act', { type: 'move', x, y }).catch(() => {});
  }
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', e => {
    if (!active() || !onIce() || e.target.matches('input, textarea')) return;
    if (KEYS[e.code]) { e.preventDefault(); held.add(KEYS[e.code]); sendMove(); }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) A.api('act', { type: 'shoot' }).catch(() => {}); }
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); if (!e.repeat) A.api('act', { type: 'check' }).catch(() => {}); }
  });
  window.addEventListener('keyup', e => { if (KEYS[e.code]) { held.delete(KEYS[e.code]); sendMove(); } });
  window.addEventListener('blur', () => { held.clear(); sendMove(); });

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
    if (key !== k) { key = k; ticks = []; held.clear(); sent = ''; }
    const revealed = A.state.phase !== 'playing';
    for (const id of ['hkCanvas', 'hkOverlay']) $(id).closest('.hk-wrap').hidden = revealed;
    $('hkResults').hidden = !revealed;
    document.querySelector('#mode-hockey .hk-keys').hidden = revealed || !onIce();
    if (!d.teams) return;
    $('hkRed').innerHTML = teamList('red');
    $('hkBlue').innerHTML = teamList('blue');
    $('hkScore').innerHTML = `<span style="color:${TEAM.red}">${d.score.red}</span> – <span style="color:${TEAM.blue}">${d.score.blue}</span>`;
    $('hkClock').textContent = onIce() ? `You're on ${TEAM_NAME[teamOf(A.myId())]}` : '';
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
      return `<span style="color:${TEAM[teamOf(p.id)]}">${TEAM_NAME[teamOf(p.id)]}</span>${g ? ` · ${g}🥅` : ''}`;
    },
  };
})();
