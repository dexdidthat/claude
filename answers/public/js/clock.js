// Mini-game: On The Dot. A light comes on, glows for a while and goes off (no clock, no numbers).
// Then everyone holds a button for what feels like the same time. At the reveal everyone's hold
// replays as a bar racing the real one, so you see who stopped right on the dot.
(() => {
  const { $ } = A;
  const round = () => A.state.round;
  const data = () => (round() && round().data) || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'clock';
  const canPlay = () => { const m = A.me(); return active() && m && m.playing; };
  const unhide = s => { try { return Number([...atob(s)].reverse().join('')); } catch { return 0; } };
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? (p.id === A.myId() ? 'You' : p.name) : '?'; };
  let local = { key: null };

  // ---------- sound: a warm hum while the light is on; a softer one while you hold ----------
  let ac = null, hum = null;
  const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} return ac; };
  function startHum(base, at = 0, vol = 0.12) {
    const c = audio(); if (!c) return null;
    const t = Math.max(c.currentTime, at), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1400;
    const oscs = [[base, 'sine', 1], [base * 1.5, 'sine', 0.35], [base * 2.005, 'triangle', 0.18]].map(([f, type, v]) => {
      const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = f; og.gain.value = v;
      o.connect(og).connect(lp); o.start(t); return o;
    });
    const m = (A.master ? A.master() : 0.8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * m, t + 0.06);
    lp.connect(g).connect(c.destination);
    return { stop: (when = 0) => { const s = Math.max(c.currentTime, when); g.gain.cancelScheduledValues(s); g.gain.setValueAtTime(g.gain.value || vol * m, s); g.gain.linearRampToValueAtTime(0, s + 0.05); oscs.forEach(o => o.stop(s + 0.1)); } };
  }
  const atServer = ms => { const c = audio(); return c ? c.currentTime + Math.max(0, (ms - A.serverNow()) / 1000) : 0; };

  // ---------- holding ----------
  let holdStart = 0, holdHum = null;
  function down(e) {
    const d = data();
    if (!canPlay() || d.stage !== 'hold' || local.sent[d.q] != null || holdStart) return;
    if (e) e.preventDefault();
    holdStart = performance.now();
    holdHum = startHum(196, 0, 0.1);
    if (A.sfx) A.sfx.play('tap');
    $('dotHold').classList.add('down');
  }
  async function up() {
    if (!holdStart) return;
    const ms = performance.now() - holdStart, d = data();
    holdStart = 0;
    if (holdHum) { holdHum.stop(); holdHum = null; }
    $('dotHold').classList.remove('down');
    if (ms < 80) return; // a stray tap, not a hold
    local.sent[d.q] = ms;
    if (A.sfx) A.sfx.play('lock');
    render();
    try { await A.api('act', { r: d.q, ms }); } catch (err) { local.sent[d.q] = null; A.toast(err.message); render(); }
  }
  const btn = $('dotHold');
  btn.addEventListener('pointerdown', e => { btn.setPointerCapture(e.pointerId); down(e); });
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  window.addEventListener('keydown', e => { if (e.code === 'Space' && active() && !e.repeat && !e.target.matches('input, textarea')) down(e); });
  window.addEventListener('keyup', e => { if (e.code === 'Space') up(); });
  window.addEventListener('blur', up);

  // ---------- screens ----------
  function steps(d) {
    $('dotSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && d.stage === 'show') ? 'done' : k === d.q ? 'now' : ''}">Light ${k + 1}</span>`).join('');
  }
  const secs = ms => (ms / 1000).toFixed(2);

  // The reveal: the real light's bar (gold) and everyone's hold, all growing at the same speed
  function bars(res) {
    const rows = Object.entries(res.holds).sort((a, b) => a[1].err - b[1].err);
    const longest = Math.max(res.target * 1000, ...rows.map(([, h]) => h.ms));
    const P = Object.fromEntries(A.state.players.map(p => [p.id, p]));
    const speed = Math.max(1, longest / 2600); // replay at least this fast so long ones don't drag
    const bar = (cls, color, ms, label, extra = '', i = 0) => `<div class="dot-row ${cls}" style="--c:${color}; --w:${(ms / longest) * 100}%; --t:${(ms / speed) / 1000}s; --i:${i}">
      <span class="who">${label}</span><span class="track"><i></i><em>${secs(ms)}s</em></span>${extra}</div>`;
    return bar('target', '#ffd23f', res.target * 1000, '🎯 The light') +
      rows.map(([id, h], i) => P[id] ? bar(h.best ? 'best' : '', P[id].color, h.ms, `${A.avatar(P[id])}<b>${A.escape(nameOf(id))}</b>`, `<span class="pts">+${h.points}</span>`, i + 1) : '').join('') +
      (rows.length ? '' : '<p class="dot-none">Nobody held on this one.</p>');
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) { local = { key: k, sent: [], played: -1, shown: -1, offPlayed: -1 }; }
    const revealed = A.state.phase !== 'playing';
    $('dotStage').hidden = revealed;
    $('dotResults').hidden = !revealed;
    if (revealed) return renderResults();
    if (d.q < 0) return;
    steps(d);
    const watching = d.stage === 'watch', holding = d.stage === 'hold', showing = d.stage === 'show';
    // Schedule the hum to match the light exactly, on every screen at once
    if (watching && local.played !== d.q && d.span) {
      local.played = d.q;
      const len = unhide(d.span) * 1000;
      if (hum) hum.stop();
      hum = startHum(220, atServer(d.onAt), 0.13);
      if (hum) hum.stop(atServer(d.onAt + len));
      setTimeout(() => A.sfx && A.sfx.play('tap'), Math.max(0, d.onAt - A.serverNow()));
      setTimeout(() => A.sfx && A.sfx.play('tap'), Math.max(0, d.onAt + len - A.serverNow()));
    }
    // The countdown would give away when the light goes off, so it only shows while you hold
    $('hudTimer').hidden = !holding;
    const mine = local.sent[d.q];
    $('dotHold').hidden = !holding || !canPlay() || mine != null;
    $('dotBars').hidden = !showing;
    const res = showing && d.results[d.q];
    if (res) {
      const html = bars(res);
      if ($('dotBars').dataset.h !== html) { $('dotBars').dataset.h = html; $('dotBars').innerHTML = html; }
      if (local.shown !== d.q) {
        local.shown = d.q;
        const me = res.holds[A.myId()];
        if (A.sfx) { A.sfx.roll(1.6, 16); setTimeout(() => A.sfx.play(me && me.err <= 0.05 ? 'great' : me && me.err <= 0.2 ? 'good' : me ? 'bad' : 'pop'), 1900); }
      }
    }
    const me = res && res.holds[A.myId()];
    $('dotMsg').innerHTML = holding ? (mine != null ? '✓ Locked in. Wait for the others…' : '')
      : showing ? (me ? `<b>${secs(me.ms)}s</b> against <b>${res.target.toFixed(2)}s</b> · ${A.escape(me.quip)}` : 'No hold from you this time.') : '';
    clearTimeout(local.redraw);
    if (watching) local.redraw = setTimeout(render, 200);
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('dotResults').innerHTML = A.resultCards(players, pts, p => d.results.map((r, i) => {
      const h = r.holds[p.id];
      if (!h) return `<span class="miss">Light ${i + 1}: —</span>`;
      if (h.err <= 0.03) return `<span class="pf-spot">Light ${i + 1}: <b>🎯 ON THE DOT</b></span>`;
      return `<span class="${h.best ? 'best' : ''}">Light ${i + 1}: ${(h.err * 100).toFixed(0)}% off</span>`;
    }));
  }

  // ---------- the arena: the light itself ----------
  // A glowing orb with rings rippling out while it's on; dim and still while it's off. While you
  // hold, it glows in your color instead (still with no numbers, so it's all feel).
  const cv = $('dotCanvas');
  let last = performance.now(), glow = 0, rip = [];
  (function frame() {
    requestAnimationFrame(frame);
    if (!active() || $('mode-clock').hidden) return;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const d = data(), t = A.serverNow();
    const len = d.span ? unhide(d.span) * 1000 : 0;
    const lightOn = d.stage === 'watch' && t >= d.onAt && t < d.onAt + len;
    const myHold = !!holdStart;
    const on = lightOn || myHold;
    glow += ((on ? 1 : 0) - glow) * Math.min(1, dt * (on ? 18 : 9));
    const me = A.me();
    const col = myHold && me ? me.color : '#ffcf6b';
    if (on && Math.random() < dt * 3.2) rip.push({ r: 0, a: 1 });
    rip = rip.filter(r => (r.r += dt * 120, r.a -= dt * 0.55) > 0);
    x.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.2;
    // the room light from the orb
    const halo = x.createRadialGradient(cx, cy, R * 0.3, cx, cy, Math.max(W, H) * 0.7);
    halo.addColorStop(0, hexA(col, 0.25 * glow)); halo.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = halo; x.fillRect(0, 0, W, H);
    // ripples
    for (const r of rip) { x.beginPath(); x.arc(cx, cy, R + r.r, 0, Math.PI * 2); x.strokeStyle = hexA(col, r.a * 0.5); x.lineWidth = 2; x.stroke(); }
    // the orb: a dark glass bulb that fills with light
    const g = x.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, glow > 0.05 ? hexA('#ffffff', 0.35 + 0.65 * glow) : '#3a3d4a');
    g.addColorStop(0.45, glow > 0.05 ? hexA(col, 0.2 + 0.8 * glow) : '#24262f');
    g.addColorStop(1, glow > 0.05 ? hexA(shade(col), 0.3 + 0.7 * glow) : '#15161c');
    // the glow around it: a soft gradient (much cheaper than a canvas blur)
    if (glow > 0.02) { const og = x.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 2.2); og.addColorStop(0, hexA(col, 0.55 * glow)); og.addColorStop(1, hexA(col, 0)); x.fillStyle = og; x.beginPath(); x.arc(cx, cy, R * 2.2, 0, Math.PI * 2); x.fill(); }
    x.beginPath(); x.arc(cx, cy, R * (1 + 0.03 * glow * Math.sin(now / 90)), 0, Math.PI * 2); x.fillStyle = g; x.fill();
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 2; x.stroke();
    // a glint
    x.beginPath(); x.ellipse(cx - R * 0.38, cy - R * 0.42, R * 0.22, R * 0.1, -0.6, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.22)'; x.fill();
    // the words under it
    let label = '';
    if (d.stage === 'watch') label = t < d.onAt ? `Watch the light… ${Math.max(1, Math.ceil((d.onAt - t) / 1000))}` : lightOn ? 'Remember this…' : '';
    else if (d.stage === 'hold') label = myHold ? 'Holding…' : local.sent && local.sent[d.q] != null ? 'Locked in' : 'Your turn';
    if ($('dotLabel').textContent !== label) $('dotLabel').textContent = label;
    $('dotArena').classList.toggle('lit', on);
  })();
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`; }
  function shade(hex) { const n = parseInt(hex.slice(1), 16); const f = v => Math.round(v * 0.45).toString(16).padStart(2, '0'); return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255); }

  A.modes.clock = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'watch') return '👀';
      if (d.stage === 'hold') return (d.locked || []).includes(p.id) ? '✓ held' : '<small>waiting…</small>';
      const h = d.stage === 'show' && d.results[d.q] && d.results[d.q].holds[p.id];
      return h ? `+${h.points}` : '';
    },
  };
})();
