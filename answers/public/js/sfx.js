// Little interface sounds, all made on the spot with Web Audio (no sound files): a soft tap for every
// button, a satisfying "thock" when you lock something in, ticks for notches and rolling numbers, a
// whoosh when a card slides in, and small chimes for good and bad results. They follow the master
// volume (and go quiet when it's at zero) and sit well under the game's own music and effects.
(() => {
  let ctx = null, out = null, noiseBuf = null;
  const LEVEL = 0.55; // interface sounds sit under everything else
  const ready = () => {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createGain(); out.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch { return null; }
    out.gain.value = (A.master ? A.master() : 0.8) * LEVEL;
    return out.gain.value > 0 ? ctx : null;
  };

  // ---- building blocks ----
  function tone(c, { f = 440, f2 = null, type = 'sine', at = 0, dur = 0.12, vol = 0.3, attack = 0.004 }) {
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(c, { at = 0, dur = 0.05, vol = 0.2, type = 'bandpass', f = 2000, f2 = null, q = 1.2 }) {
    const t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  const SOUNDS = {
    // A soft, round click: a tiny woody body and a crisp edge
    tap: c => { tone(c, { f: 1250, f2: 900, type: 'triangle', dur: 0.045, vol: 0.16 }); noise(c, { dur: 0.012, vol: 0.12, f: 4200, q: 0.8 }); },
    // Flipping a switch: two quick blips, up for on and down for off
    on: c => { tone(c, { f: 660, dur: 0.06, vol: 0.14 }); tone(c, { f: 990, at: 0.05, dur: 0.08, vol: 0.14 }); },
    off: c => { tone(c, { f: 880, dur: 0.06, vol: 0.12 }); tone(c, { f: 590, at: 0.05, dur: 0.08, vol: 0.12 }); },
    // Locking in an answer: a deep, satisfying thock with a click on top
    lock: c => { tone(c, { f: 210, f2: 95, dur: 0.16, vol: 0.5, type: 'sine' }); tone(c, { f: 1600, f2: 1100, type: 'triangle', dur: 0.035, vol: 0.12 }); noise(c, { dur: 0.03, vol: 0.18, f: 1800, q: 0.7 }); },
    // One notch of a dial or slider; one digit of a rolling number
    tick: c => { tone(c, { f: 2600 + Math.random() * 300, type: 'square', dur: 0.012, vol: 0.035, attack: 0.001 }); noise(c, { dur: 0.008, vol: 0.06, f: 5000, q: 2 }); },
    // Keys while typing an answer: barely there
    key: c => { noise(c, { dur: 0.018, vol: 0.05, f: 2600 + Math.random() * 1200, q: 1.5 }); },
    // A card sliding in
    slide: c => { noise(c, { dur: 0.26, vol: 0.13, f: 500, f2: 2600, q: 0.9 }); tone(c, { f: 320, f2: 520, at: 0.02, dur: 0.18, vol: 0.05 }); },
    // Something appearing
    pop: c => { tone(c, { f: 520, f2: 1250, dur: 0.07, vol: 0.18 }); },
    // Results: a warm two-note chime, a bright three-note sparkle for a great one, a soft bonk for a miss
    good: c => { tone(c, { f: 784, dur: 0.35, vol: 0.16 }); tone(c, { f: 988, at: 0.08, dur: 0.45, vol: 0.14 }); },
    great: c => { [1047, 1319, 1568, 2093].forEach((f, i) => tone(c, { f, at: i * 0.065, dur: 0.5, vol: 0.12, type: i === 3 ? 'triangle' : 'sine' })); noise(c, { at: 0.2, dur: 0.5, vol: 0.05, type: 'highpass', f: 7000 }); },
    bad: c => { tone(c, { f: 220, f2: 180, dur: 0.18, vol: 0.22, type: 'triangle' }); tone(c, { f: 165, f2: 130, at: 0.12, dur: 0.24, vol: 0.2, type: 'triangle' }); },
    // An auctioneer's gavel: a hard wooden knock with a low thump
    gavel: c => { noise(c, { dur: 0.09, vol: 0.5, f: 900, q: 1.4 }); tone(c, { f: 150, f2: 70, dur: 0.18, vol: 0.55 }); tone(c, { f: 1400, f2: 700, type: 'triangle', dur: 0.05, vol: 0.15 }); },
    // A big moment (SOLD!, a record): gavel plus a little fanfare
    sold: c => { SOUNDS.gavel(c); [784, 988, 1175, 1568].forEach((f, i) => tone(c, { f, at: 0.12 + i * 0.08, dur: 0.55, vol: 0.12, type: 'triangle' })); },
  };

  let lastAt = {};
  const play = (name, gap = 0.025) => {
    const c = ready(); if (!c || !SOUNDS[name]) return;
    const now = c.currentTime;
    if (lastAt[name] && now - lastAt[name] < gap) return; // don't machine-gun
    lastAt[name] = now;
    try { SOUNDS[name](c); } catch {}
  };
  // A rolling number: ticks that start fast and slow down, over `secs`
  const roll = (secs = 1.2, n = 18) => {
    const c = ready(); if (!c) return;
    let t = 0;
    for (let i = 0; i < n; i++) { const k = i / n; t += secs * (0.4 + 1.6 * k * k) / n * 0.9; setTimeout(() => play('tick', 0), t * 1000); }
  };
  A.sfx = { play, roll };

  // ---- everywhere, automatically ----
  // Taps on anything clickable (buttons, game cards, chips), switches on and off, and lock-ins
  const CLICKABLE = 'button, [role="button"], .btn, [data-game], [data-preset], .vote-card, .hub-tile, summary, a.btn';
  document.addEventListener('pointerdown', e => {
    if (e.button && e.button !== 0) return;
    const el = e.target.closest && e.target.closest(CLICKABLE + ', input[type="checkbox"], label');
    if (!el || el.disabled) return;
    if (el.matches('label')) { const cb = el.querySelector('input[type="checkbox"]'); if (cb) play(cb.checked ? 'off' : 'on'); return; }
    if (el.matches('input[type="checkbox"]')) return;
    if (el.matches('.primary, .hub-cta, [type="submit"]') || /lock|launch|go|start|cut/i.test(el.textContent || '')) play('lock');
    else play('tap');
  }, { capture: true, passive: true });
  // Typing answers: a light key tick; Enter locks it in
  document.addEventListener('keydown', e => {
    const t = e.target;
    if (!t || !t.matches || !t.matches('input[type="text"], input:not([type]), input[inputmode], textarea')) return;
    if (e.key === 'Enter') play('lock');
    else if (e.key.length === 1 || e.key === 'Backspace') play('key', 0.02);
  }, { capture: true, passive: true });
  // Toasts pop in
  if (A.toast) { const t = A.toast; A.toast = msg => { play('pop'); return t(msg); }; }
  // Moments in the show: someone joins the lobby (pop); a game's results come in (a sparkle if you won
  // it, a chime if you scored)
  if (A.render) {
    const r = A.render;
    A.render = prev => {
      const out = r(prev), st = A.state;
      try {
        if (st && prev) {
          if (st.phase === 'lobby' && prev.phase === 'lobby' && st.players.length > prev.players.length) play('pop');
          if (st.phase === 'reveal' && prev.phase !== 'reveal' && !st.solo && st.round) {
            const pts = st.round.points || {}, mine = pts[A.myId()] || 0, top = Math.max(0, ...Object.values(pts));
            setTimeout(() => play(mine > 0 && mine === top ? 'great' : mine > 0 ? 'good' : 'pop'), 350);
          }
        }
      } catch {}
      return out;
    };
  }
  // Screens slide in
  if (A.showScreen) {
    const s = A.showScreen; let cur = null;
    A.showScreen = name => { if (name !== cur && cur) play('slide', 0.3); cur = name; return s(name); };
  }
})();
