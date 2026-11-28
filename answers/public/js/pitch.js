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
  // Everything plays through one bus with an analyser on it, so the level meter can show the loudness
  let bus = null, analyser = null;
  const out = c => {
    if (!bus) { bus = c.createGain(); bus.gain.value = A.master ? A.master() : 1; analyser = c.createAnalyser(); analyser.fftSize = 2048; bus.connect(analyser); analyser.connect(c.destination); }
    return bus;
  };
  if (A.onMaster) A.onMaster(v => { if (bus) bus.gain.setTargetAtTime(v, bus.context.currentTime, 0.05); });
  // Browsers only allow sound after a click or key press, so warm it up on the first one
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => audio(), { once: false, passive: true });

  // A soft, clear tone: a sine with a touch of its octave, faded in and out so it doesn't click
  function tone(hz, startAt, seconds, vol = 0.22) {
    const c = audio();
    if (!c) return null;
    const t0 = Math.max(c.currentTime, startAt), g = c.createGain(), o1 = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain();
    o1.type = 'sine'; o2.type = 'sine';
    o1.frequency.value = hz; o2.frequency.value = hz * 2; g2.gain.value = 0.12;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(out(c));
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
    src.connect(bp); bp.connect(g); g.connect(out(c)); src.start(t);
  }
  // Play a sound at a moment on the server's clock, so every device starts together
  const atServer = ms => { const c = audio(); return c ? c.currentTime + Math.max(0, (ms - A.serverNow()) / 1000) : 0; };

  // ---------- the meter ----------
  const posToHz = p => { const d = data(); return d.lo * Math.pow(d.hi / d.lo, p); };
  const hzToPos = hz => { const d = data(); return Math.log(hz / d.lo) / Math.log(d.hi / d.lo); };
  let live = null;
  // Note names: A4 = 440 Hz, 100 cents to a semitone
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  function noteOf(hz) {
    const m = 69 + 12 * Math.log2(hz / 440), r = Math.round(m);
    return { name: NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1), cents: Math.round((m - r) * 100), midi: r };
  }
  // The ruler under the meter: a tick for every semitone, note names on the Cs and As, Hz marks
  function ruler() {
    const d = data();
    if (!d.lo || local.ruler === d.lo + ':' + d.hi) return;
    local.ruler = d.lo + ':' + d.hi;
    let html = '';
    for (let m = Math.ceil(69 + 12 * Math.log2(d.lo / 440)); m <= 69 + 12 * Math.log2(d.hi / 440); m++) {
      const hz = 440 * Math.pow(2, (m - 69) / 12), pos = hzToPos(hz) * 100, n = noteOf(hz), big = n.name[0] === 'C' && !n.name.includes('♯'), a = n.name.startsWith('A') && !n.name.includes('♯');
      html += `<i class="${big ? 'big' : a ? 'mid' : n.name.includes('♯') ? 'sharp' : ''}" style="left:${pos}%">${big || a ? `<em>${n.name}</em>` : ''}</i>`;
    }
    $('pfTicks').innerHTML = html;
    $('pfHz').innerHTML = [100, 150, 200, 300, 400, 500, 700, 1000].filter(h => h >= d.lo && h <= d.hi).map(h => `<span style="left:${hzToPos(h) * 100}%">${h} Hz</span>`).join('');
  }
  function setPos(p, sound) {
    local.pos = Math.max(0, Math.min(1, p));
    $('pfKnob').style.left = (local.pos * 100) + '%';
    $('pfFill').style.width = (local.pos * 100) + '%';
    if (data().lo) { const hz = posToHz(local.pos), n = noteOf(hz); $('pfRead').innerHTML = `<b>${n.name}</b><span>${n.cents >= 0 ? '+' : ''}${n.cents}¢</span><small>${Math.round(hz)} Hz</small>`; $('pfRead').style.left = (local.pos * 100) + '%'; }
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
    ruler();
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
      // Spot on (within a quarter of a semitone) gets its own gold, glowing style
      if (g && Math.abs(g.off) < 25) return `<span class="pf-spot">Note ${i + 1}: <b>🎯 SPOT ON</b></span>`;
      return `<span class="${g && Math.abs(g.off) < 50 ? 'best' : g ? '' : 'miss'}">Note ${i + 1}: ${g ? offText(g.off) : '—'}</span>`;
    }));
  }

  // ---------- the bar comes alive: a glowing wave and a piano under it ----------
  // The wave only ever shows YOUR slider's pitch (never the note you heard): it tightens as you go
  // higher, and swells around the knob while you're playing. The key under the knob lights up.
  const wave = $('pfWave'), keys = $('pfKeys');
  const sizeCanvas = (cv, cssW, cssH) => {
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return x;
  };
  let energy = 0, phase = 0, lastT = performance.now();
  (function animate() {
    requestAnimationFrame(animate);
    if (!active() || $('mode-pitch').hidden || $('pfMeterWrap').hidden || !data().lo) return;
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const W = meter.clientWidth, H = meter.clientHeight;
    if (!W) return;
    const playing = !!live || local.dragging;
    energy += ((playing ? 1 : 0.18) - energy) * Math.min(1, dt * 6);
    const hz = posToHz(local.pos), kx = local.pos * W;
    phase += dt * (2 + hz / 60);
    // The wave
    const x = sizeCanvas(wave, W, H);
    x.clearRect(0, 0, W, H);
    const cycles = 3 + (Math.log(hz / data().lo) / Math.log(data().hi / data().lo)) * 26; // more waves higher up
    const k = (cycles * Math.PI * 2) / W;
    for (const [lw, alpha, blur] of [[7, 0.18, 0], [3.2, 0.5, 0], [1.6, 1, 8]]) {
      x.beginPath();
      for (let px = 0; px <= W; px += 2) {
        const env = 0.12 + 0.88 * Math.exp(-Math.pow((px - kx) / (W * 0.18), 2));
        const y = H / 2 + Math.sin(px * k - phase) * (H * 0.36) * env * (0.25 + 0.75 * energy);
        px ? x.lineTo(px, y) : x.moveTo(px, y);
      }
      x.strokeStyle = `rgba(255,255,255,${alpha * (0.45 + 0.55 * energy)})`; x.lineWidth = lw; x.shadowColor = 'rgba(255,255,255,.9)'; x.shadowBlur = blur;
      x.stroke();
    }
    x.shadowBlur = 0;
    // Glow around the knob while playing
    const g = x.createRadialGradient(kx, H / 2, 0, kx, H / 2, H * 1.2);
    g.addColorStop(0, `rgba(255,255,255,${0.35 * energy})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // The piano
    const KH = 46, y = sizeCanvas(keys, W, KH), d = data();
    y.clearRect(0, 0, W, KH);
    const m0 = Math.ceil(69 + 12 * Math.log2(d.lo / 440)), m1 = Math.floor(69 + 12 * Math.log2(d.hi / 440));
    const xOf = m => hzToPos(440 * Math.pow(2, (m - 69) / 12)) * W;
    const black = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
    const near = noteOf(hz).midi;
    // White keys reach halfway to the next white key on each side
    const whites = []; for (let m = m0 - 1; m <= m1 + 1; m++) if (!black(m)) whites.push(m);
    for (let i = 1; i < whites.length - 1; i++) {
      const m = whites[i], l = (xOf(whites[i - 1]) + xOf(m)) / 2, r = (xOf(m) + xOf(whites[i + 1])) / 2;
      const lit = m === near;
      const gr = y.createLinearGradient(0, 0, 0, KH);
      gr.addColorStop(0, lit ? '#ffe9a8' : '#f4f4f6'); gr.addColorStop(1, lit ? '#f2c14e' : '#cfd2da');
      y.fillStyle = gr; y.fillRect(l + 0.5, 0, r - l - 1, KH - 2);
      if (lit) { y.shadowColor = '#f2c14e'; y.shadowBlur = 14; y.fillRect(l + 0.5, 0, r - l - 1, KH - 2); y.shadowBlur = 0; }
      y.fillStyle = 'rgba(0,0,0,.25)'; y.fillRect(l + 0.5, KH - 6, r - l - 1, 4);
      const nm = noteOf(440 * Math.pow(2, (m - 69) / 12)).name;
      if (nm.startsWith('C') || lit) { y.fillStyle = lit ? '#5a3a00' : '#6b6f7a'; y.font = '600 10px system-ui, sans-serif'; y.textAlign = 'center'; y.fillText(nm, (l + r) / 2, KH - 10); }
    }
    for (let m = m0; m <= m1; m++) if (black(m)) {
      const cx = xOf(m), bw = Math.max(5, (xOf(m + 1) - xOf(m - 1)) * 0.32), lit = m === near;
      y.fillStyle = lit ? '#f2c14e' : '#1b1d24'; y.fillRect(cx - bw / 2, 0, bw, KH * 0.6);
      y.fillStyle = 'rgba(255,255,255,.12)'; y.fillRect(cx - bw / 2 + 1, 1, bw - 2, 3);
    }
  })();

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
