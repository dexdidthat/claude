// Mini-game: Pitch Finder. Shhh… a note plays on everyone's device at once (shorter, stranger and with decoys as it goes).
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
  // A different instrument for the "quick note": a buzzy, reedy blip (harder to match against the smooth meter tone)
  function buzz(hz, startAt, seconds, vol = 0.16) {
    const c = audio();
    if (!c) return;
    const t0 = Math.max(c.currentTime, startAt), g = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = hz; o2.frequency.value = hz; o2.detune.value = 6;
    lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, hz * 6); lp.Q.value = 2;
    const g2 = c.createGain(); g2.gain.value = 0.35;
    o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out(c));
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.03);
    g.gain.setValueAtTime(vol, t0 + seconds * 0.6); g.gain.exponentialRampToValueAtTime(0.0008, t0 + seconds);
    o.start(t0); o2.start(t0); o.stop(t0 + seconds + 0.05); o2.stop(t0 + seconds + 0.05);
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
  // The rail up the right side of the scope: a tick for every semitone, note names on the Cs and As
  function ruler() {
    const d = data();
    if (!d.lo || local.ruler === d.lo + ':' + d.hi) return;
    local.ruler = d.lo + ':' + d.hi;
    let html = '';
    for (let m = Math.ceil(69 + 12 * Math.log2(d.lo / 440)); m <= 69 + 12 * Math.log2(d.hi / 440); m++) {
      const hz = 440 * Math.pow(2, (m - 69) / 12), pos = hzToPos(hz) * 100, n = noteOf(hz), big = n.name[0] === 'C' && !n.name.includes('♯'), a = n.name.startsWith('A') && !n.name.includes('♯');
      html += `<i class="${big ? 'big' : a ? 'mid' : n.name.includes('♯') ? 'sharp' : ''}" style="bottom:${pos}%">${big || a ? `<em>${n.name}</em>` : ''}</i>`;
    }
    $('pfTicks').innerHTML = html;
  }
  // Where the wave sits: low notes at the bottom of the scope, high at the top
  const PAD = 0.1; // keep the wave off the very top and bottom edges
  const yOfPos = (p, H) => H * (1 - PAD - p * (1 - 2 * PAD));
  function setPos(p, sound) {
    local.pos = Math.max(0, Math.min(1, p));
    const pct = (PAD + local.pos * (1 - 2 * PAD)) * 100;
    $('pfKnob').style.bottom = pct + '%';
    if (data().lo) { const hz = posToHz(local.pos), n = noteOf(hz); $('pfRead').innerHTML = `<b>${n.name}</b>`; $('pfRead').style.bottom = pct + '%'; }
    if (sound) { if (!live) live = tone(posToHz(local.pos), 0, 0, 0.2); else live.set(posToHz(local.pos)); }
  }
  const stopLive = () => { if (live) { live.stop(); live = null; } };
  const meter = $('pfMeter');
  const fromEvent = e => { const r = meter.getBoundingClientRect(); return ((1 - PAD) - (e.clientY - r.top) / r.height) / (1 - 2 * PAD); };
  meter.addEventListener('pointerdown', e => {
    if (!canPlay() || data().stage !== 'answer') return;
    meter.setPointerCapture(e.pointerId); local.dragging = true; local.touched = true; $('pfHint').hidden = true;
    setPos(fromEvent(e), true); e.preventDefault();
  });
  meter.addEventListener('pointermove', e => { if (local.dragging) setPos(fromEvent(e), true); });
  const endDrag = () => { local.dragging = false; stopLive(); };
  meter.addEventListener('pointerup', endDrag);
  meter.addEventListener('pointercancel', endDrag);
  // The mouse wheel nudges it too, a little at a time
  meter.addEventListener('wheel', e => {
    if (!canPlay() || data().stage !== 'answer') return;
    e.preventDefault(); local.touched = true;
    setPos(local.pos - Math.sign(e.deltaY) * (e.shiftKey ? 0.002 : 0.008), true);
    clearTimeout(local.keyStop); local.keyStop = setTimeout(stopLive, 500);
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (!active() || data().stage !== 'answer' || !canPlay() || e.target.matches('input, textarea')) return;
    const step = e.shiftKey ? 0.002 : 0.01;
    const up = e.code === 'ArrowUp' || e.code === 'ArrowRight', down = e.code === 'ArrowDown' || e.code === 'ArrowLeft';
    if (up || down) {
      e.preventDefault(); local.touched = true;
      setPos(local.pos + (up ? step : -step), true);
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
    $('pfSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && d.stage === 'show') ? 'done' : k === d.q ? 'now' : ''}">${(d.labels || [])[k] || `Note ${k + 1}`}</span>`).join('');
  }

  // At the reveal everyone's wave is drawn on the scope with the real note's gold wave; these are the
  // name tags at the left end of each wave (nudged apart so they never cover each other)
  function pins(res, H) {
    const P = Object.fromEntries(A.state.players.map(p => [p.id, p]));
    const entries = Object.entries(res.guesses).filter(([id]) => P[id]).sort((a, b) => Math.abs(a[1].off) - Math.abs(b[1].off));
    const tags = entries.map(([id, g], i) => ({ id, g, i, y: yOfPos(hzToPos(g.hz), H) }));
    tags.sort((a, b) => a.y - b.y);
    for (let k = 1; k < tags.length; k++) if (tags[k].y - tags[k - 1].y < 30) tags[k].y = tags[k - 1].y + 30;
    const over = tags.length ? Math.max(0, tags[tags.length - 1].y - (H - 16)) : 0;
    return `<div class="pf-truth" style="top:${yOfPos(hzToPos(res.hz), H)}px"><span>🎯 The note · ${noteOf(res.hz).name}</span></div>` +
      tags.map(t => `<div class="pf-pin ${t.i === 0 ? 'best' : ''}" style="top:${t.y - over}px; --c:${P[t.id].color}">${A.avatar(P[t.id])}<b>${A.escape(t.id === A.myId() ? 'You' : P[t.id].name)}</b><small>${Math.abs(t.g.off) < 25 ? '🎯 ' : ''}+${t.g.points}</small></div>`).join('');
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
      const at = atServer(d.toneAt), secs = d.toneMs / 1000;
      if (d.kind === 'buzz') buzz(unhide(d.tone), at, secs); else tone(unhide(d.tone), at, secs, 0.25);
      // then the decoys: other notes, quick, to knock the real one out of your head
      (d.decoys || []).forEach((hz, k) => tone(hz, at + secs + d.decoyGap / 1000 + k * (d.decoyMs + 160) / 1000, d.decoyMs / 1000, 0.22));
    }
    const listening = d.stage === 'listen', answering = d.stage === 'answer', showing = d.stage === 'show';
    $('pfShh').hidden = !listening;
    $('pfMeterWrap').classList.toggle('show', showing);
    $('pfMeterWrap').classList.toggle('listen', listening);
    $('pfHint').hidden = !answering || !canPlay() || local.touched;
    $('pfControls').hidden = !answering || !canPlay();
    $('hudTimer').hidden = !answering;
    if (listening) {
      const before = now < d.toneAt;
      $('pfShh').className = 'pf-shh ' + (before ? '' : 'playing');
      $('pfShhBig').textContent = before ? '🤫 Shhh…' : '🔊 Listen…';
      const decoying = (d.decoys || []).length && now > d.toneAt + d.toneMs + d.decoyGap - 100;
      const label = (d.labels || [])[d.q] || `Note ${d.q + 1}`;
      if (decoying) $('pfShhBig').textContent = '🙉 Decoys!';
      $('pfShhSub').textContent = before ? `${label} in ${Math.max(1, Math.ceil((d.toneAt - now) / 1000))}${d.kind === 'buzz' ? ' · it\'s quick, and a different sound' : (d.decoys || []).length ? ' · remember the FIRST note' : ''}`
        : decoying ? 'Ignore these. Match the first note.' : 'Remember this note';
    }
    const mine = local.locked[d.q];
    $('pfLock').textContent = mine ? 'Change my answer' : 'Lock it in';
    $('pfMsg').textContent = answering ? (mine ? '✓ Locked in. You can still slide and change it.' : 'Drag the wave up or down (or use ↑ ↓) to change its pitch. Match the note you heard.') : '';
    const pinsHtml = showing && d.results[d.q] ? pins(d.results[d.q], meter.clientHeight || 360) : '';
    if ($('pfPins').dataset.h !== pinsHtml) { $('pfPins').dataset.h = pinsHtml; $('pfPins').innerHTML = pinsHtml; }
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
      // Spot on (within 15 cents) gets its own gold, glowing style
      if (g && Math.abs(g.off) <= 15) return `<span class="pf-spot">Note ${i + 1}: <b>🎯 SPOT ON</b></span>`;
      return `<span class="${g && Math.abs(g.off) < 40 ? 'best' : g ? '' : 'miss'}">Note ${i + 1}: ${g ? offText(g.off) : '—'}</span>`;
    }));
  }

  // ---------- the scope: a sound wave you steer ----------
  // Your note is a glowing wave across the screen. Drag it up and it climbs, tightens and turns from
  // warm red to icy violet; drag it down and it stretches out, deep and slow. It's quiet and lazy until
  // you touch it, then it swells and throws sparks off its peaks. While the note plays everyone sees the
  // same scrambled static pulsing to the beat of the sound (no peeking at the answer), and at the reveal
  // the real note comes in as a gold wave with everybody's wave in their own color beside it.
  const wave = $('pfWave');
  const sizeCanvas = (cv, cssW, cssH) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return x;
  };
  const hueOf = p => 8 + p * 262; // red at the bottom, through gold and green, to violet at the top
  let energy = 0, phase = 0, lastT = performance.now(), shownY = null, sparks = [], showT = 0, showQ = -1;
  const levelBuf = new Uint8Array(1024);
  // One wave: centred on y, `cycles` across the screen, swelling where `focus` is
  function drawWave(x, W, H, y, cycles, ph, amp, color, width, glow, alpha = 1, focus = null) {
    const k = (cycles * Math.PI * 2) / W;
    for (const [lw, a, blur] of [[width * 4.5, 0.12, 0], [width * 2, 0.35, 0], [width, 1, glow]]) {
      x.beginPath();
      for (let px = 0; px <= W; px += 2) {
        const env = focus == null ? 1 : 0.35 + 0.65 * Math.exp(-Math.pow((px - focus) / (W * 0.33), 2));
        const yy = y + Math.sin(px * k - ph) * amp * env * Math.min(1, px / 40, (W - px) / 40);
        px ? x.lineTo(px, yy) : x.moveTo(px, yy);
      }
      x.globalAlpha = a * alpha; x.strokeStyle = color; x.lineWidth = lw; x.shadowColor = color; x.shadowBlur = blur;
      x.stroke();
    }
    x.globalAlpha = 1; x.shadowBlur = 0;
  }
  (function animate() {
    requestAnimationFrame(animate);
    if (!active() || $('mode-pitch').hidden || !data().lo) return;
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const W = meter.clientWidth, H = meter.clientHeight;
    if (!W) return;
    const d = data(), x = sizeCanvas(wave, W, H);
    x.clearRect(0, 0, W, H);
    // The scope's grid
    x.strokeStyle = 'rgba(120,200,255,.07)'; x.lineWidth = 1;
    for (let gx = 0; gx <= W; gx += W / 16) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy <= H; gy += H / 8) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
    x.strokeStyle = 'rgba(120,200,255,.14)'; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();

    if (d.stage === 'listen') {
      // Static that pulses with how loud the note is right now: you can feel it, but not read it
      let lvl = 0;
      if (analyser) { analyser.getByteTimeDomainData(levelBuf); for (const v of levelBuf) lvl = Math.max(lvl, Math.abs(v - 128) / 128); }
      x.beginPath();
      for (let px = 0; px <= W; px += 3) { const yy = H / 2 + (Math.random() * 2 - 1) * (4 + lvl * H * 0.6) * Math.sin(px / W * Math.PI); px ? x.lineTo(px, yy) : x.moveTo(px, yy); }
      x.strokeStyle = 'rgba(160,220,255,.75)'; x.lineWidth = 1.6; x.shadowColor = '#7fd4ff'; x.shadowBlur = 10; x.stroke(); x.shadowBlur = 0;
      return;
    }
    const lo = d.lo, hi = d.hi, cyc = p => 2.2 + p * 15; // more waves across the screen the higher it goes
    if (d.stage === 'show' && d.results[d.q]) {
      // The reveal: the real note in gold, everyone else's wave in their color, the closest drawn last
      if (showQ !== d.q) { showQ = d.q; showT = now; }
      const k = Math.min(1, (now - showT) / 900), res = d.results[d.q];
      phase += dt * 2.4;
      const P = Object.fromEntries(A.state.players.map(p => [p.id, p]));
      const entries = Object.entries(res.guesses).filter(([id]) => P[id]).sort((a, b) => Math.abs(b[1].off) - Math.abs(a[1].off));
      for (const [id, g] of entries) {
        const p = hzToPos(g.hz);
        drawWave(x, W, H, yOfPos(p, H), cyc(p), phase, H * 0.05, P[id].color, id === A.myId() ? 2.6 : 1.8, 8, 0.85);
      }
      const tp = hzToPos(res.hz), ty = yOfPos(tp, H);
      // The gold wave sweeps in from the left
      x.save(); x.beginPath(); x.rect(0, 0, W * k, H); x.clip();
      drawWave(x, W, H, ty, cyc(tp), phase, H * 0.075, '#ffd23f', 3.4, 22);
      x.restore();
      return;
    }
    // Answering: your wave
    const p = local.pos, playing = !!live || local.dragging;
    energy += ((playing ? 1 : 0.3) - energy) * Math.min(1, dt * 5);
    const hz = posToHz(p);
    phase += dt * (1.5 + hz / 70) * (0.4 + 0.6 * energy);
    const ty = yOfPos(p, H);
    shownY = shownY == null ? ty : shownY + (ty - shownY) * Math.min(1, dt * 18);
    const hue = hueOf(p), col = `hsl(${hue}, 95%, 64%)`;
    const amp = H * (0.05 + 0.1 * energy);
    // A soft band of light along the wave
    const band = x.createLinearGradient(0, shownY - amp * 2.2, 0, shownY + amp * 2.2);
    band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(0.5, `hsla(${hue}, 95%, 60%, ${0.08 + 0.1 * energy})`); band.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = band; x.fillRect(0, shownY - amp * 2.2, W, amp * 4.4);
    drawWave(x, W, H, shownY, cyc(p), phase, amp, col, 2.6, 18, 1, W * 0.62);
    // A fainter echo a beat behind
    drawWave(x, W, H, shownY, cyc(p), phase - 0.9, amp * 0.55, col, 1.2, 0, 0.35, W * 0.62);
    // Sparks fly off the peaks while you're playing
    if (playing && Math.random() < 0.7) {
      const kk = (cyc(p) * Math.PI * 2) / W, n = Math.floor(Math.random() * cyc(p)), px = ((n + 0.25) * Math.PI * 2 + phase) / kk % W;
      sparks.push({ x: px, y: shownY - amp, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 80, life: 0.7, hue });
    }
    sparks = sparks.filter(s => (s.life -= dt) > 0);
    for (const s of sparks) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 160 * dt;
      x.fillStyle = `hsla(${s.hue}, 100%, 75%, ${s.life / 0.7})`; x.beginPath(); x.arc(s.x, s.y, 1.8, 0, Math.PI * 2); x.fill();
    }
    $('pfKnob').style.setProperty('--c', col);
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
