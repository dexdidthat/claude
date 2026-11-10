// Mini-game: Pitch Finder. Shhh… a note plays for 5 seconds on everyone's device at once.
// Then slide the meter until it sounds the same. Three notes; closer is more points.
(() => {
  const { $ } = A;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'pitch';
  const unhide = s => { try { return Number([...atob(s)].reverse().join('')); } catch { return 0; } };
  const canPlay = () => { const m = A.me(); return active() && m && m.playing; };

  // ---------- sound ----------
  let ac = null;
  const audio = () => {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  // Browsers only allow sound after a click or key press, so warm it up on the first one
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => audio(), { once: false, passive: true });

  // A soft, clear tone: a sine with a touch of its octave, faded in and out so it doesn't click
  function tone(hz, startAt, seconds, vol = 0.22) {
    const c = audio();
    if (!c) return null;
    const t0 = Math.max(c.currentTime, startAt), g = c.createGain(), o1 = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain();
    o1.type = 'sine'; o2.type = 'sine';
    o1.frequency.value = hz; o2.frequency.value = hz * 2; g2.gain.value = 0.12;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.12);
    // Ease out over the last part of the note (up to 2 seconds) so it never cuts off harshly
    if (seconds) { const fade = Math.min(2, seconds * 0.45); g.gain.setValueAtTime(vol, t0 + seconds - fade); g.gain.exponentialRampToValueAtTime(0.0008, t0 + seconds); }
    o1.start(t0); o2.start(t0);
    if (seconds) { o1.stop(t0 + seconds + 0.05); o2.stop(t0 + seconds + 0.05); }
    return { set: f => { o1.frequency.setTargetAtTime(f, c.currentTime, 0.015); o2.frequency.setTargetAtTime(f * 2, c.currentTime, 0.015); },
      stop: () => { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.35); o1.stop(t + 0.4); o2.stop(t + 0.4); } };
  }
  // A whispered "shhh": soft filtered noise that fades away
  function shush() {
    const c = audio();
    if (!c) return;
    const len = 1.4, buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 3800; bp.Q.value = 0.9;
    const t = c.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t);
  }
  // Play a sound at a moment on the server's clock, so every device starts together
  const atServer = ms => { const c = audio(); return c ? c.currentTime + Math.max(0, (ms - A.serverNow()) / 1000) : 0; };

  // ---------- the meter ----------
  const posToHz = p => { const d = data(); return d.lo * Math.pow(d.hi / d.lo, p); };
  const hzToPos = hz => { const d = data(); return Math.log(hz / d.lo) / Math.log(d.hi / d.lo); };
  let live = null;
  function setPos(p, sound) {
    local.pos = Math.max(0, Math.min(1, p));
    $('pfKnob').style.left = (local.pos * 100) + '%';
    $('pfFill').style.width = (local.pos * 100) + '%';
    if (sound) { if (!live) live = tone(posToHz(local.pos), 0, 0, 0.2); else live.set(posToHz(local.pos)); }
  }
  const stopLive = () => { if (live) { live.stop(); live = null; } };
  const meter = $('pfMeter');
  const fromEvent = e => { const r = meter.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
  meter.addEventListener('pointerdown', e => {
    if (!canPlay() || data().stage !== 'answer') return;
    meter.setPointerCapture(e.pointerId); local.dragging = true; local.touched = true;
    setPos(fromEvent(e), true); e.preventDefault();
  });
  meter.addEventListener('pointermove', e => { if (local.dragging) setPos(fromEvent(e), true); });
  const endDrag = () => { local.dragging = false; stopLive(); };
  meter.addEventListener('pointerup', endDrag);
  meter.addEventListener('pointercancel', endDrag);
  window.addEventListener('keydown', e => {
    if (!active() || data().stage !== 'answer' || !canPlay() || e.target.matches('input, textarea')) return;
    const step = e.shiftKey ? 0.002 : 0.01;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault(); local.touched = true;
      setPos(local.pos + (e.code === 'ArrowRight' ? step : -step), true);
      clearTimeout(local.keyStop); local.keyStop = setTimeout(stopLive, 500);
    } else if (e.code === 'Enter') { e.preventDefault(); lock(); }
  });
  $('pfHear').onclick = () => { stopLive(); const t = tone(posToHz(local.pos), 0, 1.6); local.touched = true; return t; };
  $('pfLock').onclick = () => lock();
  async function lock() {
    const d = data();
    if (!canPlay() || d.stage !== 'answer') return;
    stopLive();
    try { await A.api('act', { pitch: d.q, hz: posToHz(local.pos) }); local.locked[d.q] = posToHz(local.pos); render(); } catch (err) { A.toast(err.message); }
  }

  // ---------- screens ----------
  function steps(d) {
    $('pfSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && d.stage === 'show') ? 'done' : k === d.q ? 'now' : ''}">Note ${k + 1}</span>`).join('');
  }

  function pins(res) {
    // Everyone's guess as a pin on the meter, and the real note as a gold line
    const P = Object.fromEntries(A.state.players.map(p => [p.id, p]));
    const entries = Object.entries(res.guesses).sort((a, b) => Math.abs(a[1].off) - Math.abs(b[1].off));
    return `<div class="pf-truth" style="left:${hzToPos(res.hz) * 100}%"><span>The note</span></div>` +
      entries.map(([id, g], i) => P[id] ? `<div class="pf-pin ${i === 0 ? 'best' : ''}" style="left:${hzToPos(g.hz) * 100}%; --c:${P[id].color}; --row:${i % 3}">${A.avatar(P[id])}<b>${A.escape(id === A.myId() ? 'You' : P[id].name)}</b><small>+${g.points}</small></div>` : '').join('');
  }

  function offText(c) {
    const st = Math.abs(c) / 100;
    if (st < 0.25) return 'spot on';
    return `${st.toFixed(st < 2 ? 1 : 0)} semitone${st >= 1.05 ? 's' : ''} ${c > 0 ? 'high' : 'low'}`;
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) { local = { key: k, locked: [], pos: 0.5, played: -1, shown: -1, q: -1 }; setPos(0.5); }
    const revealed = A.state.phase !== 'playing';
    $('pfStage').hidden = revealed;
    $('pfResults').hidden = !revealed;
    if (revealed) { stopLive(); return renderResults(); }
    if (d.q < 0) return;
    steps(d);
    if (local.q !== d.q) { local.q = d.q; local.touched = false; setPos(0.5); }
    const now = A.serverNow();
    // Schedule the note once per question, timed on the server clock
    if (d.stage === 'listen' && local.played !== d.q && d.tone) {
      local.played = d.q;
      if (d.toneAt - now > 1500) shush();
      tone(unhide(d.tone), atServer(d.toneAt), d.toneMs / 1000, 0.25);
    }
    const listening = d.stage === 'listen', answering = d.stage === 'answer', showing = d.stage === 'show';
    $('pfShh').hidden = !listening;
    $('pfMeterWrap').classList.toggle('show', showing);
    $('pfMeterWrap').hidden = listening;
    $('pfControls').hidden = !answering || !canPlay();
    $('hudTimer').hidden = !answering;
    if (listening) {
      const before = now < d.toneAt;
      $('pfShh').className = 'pf-shh ' + (before ? '' : 'playing');
      $('pfShhBig').textContent = before ? '🤫 Shhh…' : '🔊 Listen';
      $('pfShhSub').textContent = before ? `Note ${d.q + 1} in ${Math.max(1, Math.ceil((d.toneAt - now) / 1000))}` : 'Remember this note';
    }
    const mine = local.locked[d.q];
    $('pfLock').textContent = mine ? 'Change my answer' : 'Lock it in';
    $('pfMsg').textContent = answering ? (mine ? '✓ Locked in. You can still slide and change it.' : 'Drag along the meter (or use ← →) to hear each pitch. Find the one you heard.') : '';
    $('pfPins').innerHTML = showing && d.results[d.q] ? pins(d.results[d.q]) : '';
    if (showing && d.results[d.q] && local.shown !== d.q) {
      local.shown = d.q; stopLive();
      tone(d.results[d.q].hz, 0, 1.4, 0.2); // hear the real note again
    }
    const res = showing && d.results[d.q], g = res && res.guesses[A.myId()];
    $('pfVerdict').innerHTML = showing ? (g ? `You were <b>${offText(g.off)}</b> · +${g.points}` : 'No answer this time') : '';
    const locked = new Set(d.locked || []);
    $('pfWho').innerHTML = answering ? A.state.players.filter(p => p.playing).map(p => `<span class="${locked.has(p.id) ? 'in' : ''}" style="--c:${p.color}">${A.escape(p.name)}</span>`).join('') : '';
    clearTimeout(local.redraw);
    if (listening) local.redraw = setTimeout(render, 250);
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('pfResults').innerHTML = A.resultCards(players, pts, p => d.results.map((r, i) => {
      const g = r.guesses[p.id];
      return `<span class="${g && Math.abs(g.off) < 50 ? 'best' : g ? '' : 'miss'}">Note ${i + 1}: ${g ? offText(g.off) : '—'}</span>`;
    }));
  }

  A.modes.pitch = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'listen') return '🤫';
      if (d.stage === 'answer') return (d.locked || []).includes(p.id) ? '✓ locked in' : '<small>tuning…</small>';
      const g = d.stage === 'show' && d.results[d.q] && d.results[d.q].guesses[p.id];
      return g ? `+${g.points}` : '';
    },
  };
})();
