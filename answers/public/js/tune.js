// Mini-game: Earworm. A song plays; type who it belongs to before everyone else.
// Songs stream from our own server (/api/audio), so nothing on screen gives the answer away.
(() => {
  const { $ } = A;
  let t = null; // local state for the current round
  let actx = null, analyser = null, freq = null;
  const CAT = {
    wwe: { label: 'Entrance theme', color: '#ff5d8f' },
    pop: { label: 'Pop hit', color: '#4d7cff' },
    tv: { label: 'TV theme', color: '#2ec4b6' },
    movie: { label: 'Movie theme', color: '#f2c14e' },
  };

  const round = () => A.state.round;
  const data = () => round().data || {};

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (t && t.key === key) return;
    stopAll();
    t = { key, audios: [], solved: {}, playingIndex: -1, startTimer: null, rafOn: false, lastSong: -1 };
  }

  // ---------- sound ----------
  // Your own volume (songs come in loud), remembered on this computer. Starts at half.
  const vol = () => { const v = localStorage.getItem('answers-tune-volume'); return v !== null && isFinite(Number(v)) ? Number(v) : 0.5; };
  const showVol = () => { $('tuneVolIcon').textContent = vol() === 0 ? '🔇' : vol() < 0.5 ? '🔉' : '🔊'; };
  const applyVol = () => { const d = data(); t && t.audios.forEach(a => { if (a) a.volume = vol() * (A.master ? A.master() : 1) * (d.stage === 'answer' ? 0.35 : 1); }); showVol(); };
  if (A.onMaster) A.onMaster(() => { if (t && round() && round().mode === 'tune') applyVol(); });
  $('tuneVolume').value = Math.round(vol() * 100);
  $('tuneVolume').addEventListener('input', () => { localStorage.setItem('answers-tune-volume', String($('tuneVolume').value / 100)); applyVol(); });
  $('tuneVolIcon').onclick = () => { const v = vol() ? 0 : 0.5; localStorage.setItem('answers-tune-volume', String(v)); $('tuneVolume').value = v * 100; applyVol(); };
  showVol();
  function audioFor(i) {
    if (!t.audios[i]) {
      const a = new Audio(`/api/audio?code=${A.state.code}&r=${round().number}&n=${i}`);
      a.preload = 'auto';
      a.crossOrigin = 'anonymous';
      t.audios[i] = a;
      connect(a);
    }
    return t.audios[i];
  }

  // The visualizer needs an AudioContext, which browsers only allow after a click or key press.
  function connect(a) {
    if (!actx || a._connected) return;
    try {
      const src = actx.createMediaElementSource(a);
      src.connect(analyser);
      a._connected = true;
    } catch {}
  }
  function unlock() {
    if (!actx) {
      try {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = actx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.75;
        analyser.connect(actx.destination);
        freq = new Uint8Array(analyser.frequencyBinCount);
        if (t) t.audios.forEach(a => a && connect(a));
      } catch { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });

  function stopAll() {
    if (!t) return;
    clearTimeout(t.startTimer);
    t.audios.forEach(a => { if (a) { a.pause(); } });
    t.playingIndex = -1;
  }

  function syncAudio() {
    const d = data();
    // Warm up every song of the round so they start instantly.
    (d.songs || []).forEach((_, i) => audioFor(i));
    if (A.state.phase !== 'playing' || d.current < 0) { stopAll(); return; }
    const i = d.current;
    t.audios.forEach((a, k) => { if (a && k !== i && !a.paused) a.pause(); });
    const a = audioFor(i);
    a.volume = vol() * (A.master ? A.master() : 1) * (d.stage === 'answer' ? 0.35 : 1);
    if (t.playingIndex === i) {
      // Keep everyone roughly in sync.
      const want = (A.serverNow() - d.songStart) / 1000;
      if (want > 0 && Math.abs(a.currentTime - want) > 1.2 && d.stage === 'listen') a.currentTime = want;
      return;
    }
    if (d.stage !== 'listen') return;
    t.playingIndex = i;
    clearTimeout(t.startTimer);
    const start = () => {
      const want = Math.max(0, (A.serverNow() - d.songStart) / 1000);
      try { a.currentTime = want; } catch {}
      const p = a.play();
      if (p && p.catch) p.then(() => { $('tuneSound').hidden = true; }, () => { $('tuneSound').hidden = false; });
    };
    const wait = d.songStart - A.serverNow();
    if (wait > 0) t.startTimer = setTimeout(start, wait); else start();
  }

  $('tuneSound').onclick = () => {
    unlock();
    $('tuneSound').hidden = true;
    if (t) { t.playingIndex = -1; syncAudio(); }
  };

  // ---------- visualizer ----------
  function viz() {
    const cv = $('tuneViz');
    if (!t || A.state.phase !== 'playing' || round().mode !== 'tune') { t && (t.rafOn = false); return; }
    requestAnimationFrame(viz);
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const bars = 32;
    const d = data();
    const playing = d.stage === 'listen' && t.audios[d.current] && !t.audios[d.current].paused;
    if (analyser && playing) analyser.getByteFrequencyData(freq);
    const now = performance.now() / 1000;
    const color = (CAT[(d.songs && d.songs[d.current] || {}).category] || CAT.pop).color;
    const bw = w / bars;
    for (let k = 0; k < bars; k++) {
      let v;
      if (analyser && playing) v = freq[Math.floor(k * freq.length / bars * 0.8)] / 255;
      else v = playing ? 0.3 + 0.3 * Math.abs(Math.sin(now * 3 + k * 0.6)) : 0.06;
      const bh = Math.max(6, v * h * 0.95);
      const x = k * bw + bw * 0.15, y = h - bh;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#1d1a2e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x, y, bw * 0.7, bh, 6);
      ctx.fill();
      ctx.stroke();
    }
  }

  // ---------- guessing ----------
  $('tuneForm').addEventListener('submit', async e => {
    e.preventDefault();
    const d = data();
    const input = $('tuneInput');
    const guess = input.value.trim();
    if (!guess || d.stage !== 'listen' || t.solved[d.current]) return;
    const song = d.current;
    try {
      const res = await A.api('act', { song, guess });
      if (res.wrong) {
        if (res.slow) return;
        $('tuneMsg').textContent = `Nope, it's not ${guess}. Keep guessing!`;
        $('tuneMsg').className = 'tune-msg bad';
        input.value = '';
        const f = $('tuneForm');
        f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
      } else {
        t.solved[song] = res;
        $('tuneMsg').textContent = '';
        render();
      }
    } catch (err) {
      $('tuneMsg').textContent = err.message;
      $('tuneMsg').className = 'tune-msg';
    }
  });

  // ---------- drawing ----------
  function renderDots(d) {
    const html = Array.from({ length: d.count || 5 }, (_, i) => {
      const s = (d.songs || [])[i];
      const mine = s && s.solved.find(x => x.id === A.myId());
      const past = i < d.current || (i === d.current && d.stage === 'answer');
      const cls = mine ? 'ok' : past ? 'miss' : i === d.current ? 'now' : '';
      return `<span class="${cls}">${mine ? '✓' : past ? '✗' : '♪'}</span>`;
    }).join('');
    if ($('tuneDots').innerHTML !== html) $('tuneDots').innerHTML = html;
  }

  function playerById(id) { return A.state.players.find(p => p.id === id); }

  function renderPlay() {
    const d = data();
    const i = d.current;
    const s = (d.songs || [])[i];
    const me = A.me();
    const canPlay = me && me.playing;
    renderDots(d);
    $('hudTimer').hidden = d.stage !== 'listen';
    $('tuneCount').textContent = i >= 0 ? `Song ${i + 1} of ${d.count}` : '';

    if (d.error) {
      $('tunePrompt').textContent = d.error;
      $('tuneForm').hidden = true;
      return;
    }
    if (i < 0) {
      $('tunePrompt').textContent = 'Cueing up the records…';
      $('tuneCat').textContent = '';
      $('tuneForm').hidden = true;
      $('tuneVinyl').className = 'vinyl slow';
      $('tuneFeed').innerHTML = '';
      return;
    }
    const cat = CAT[s.category] || CAT.pop;
    $('tuneStage').style.setProperty('--cat', cat.color);
    $('tuneCat').textContent = cat.label;
    $('tunePrompt').textContent = s.prompt;
    const answered = d.stage === 'answer';
    $('tuneVinyl').className = 'vinyl' + (answered ? ' out' : ' spin');
    $('tuneArtWrap').classList.toggle('show', answered);
    // The cover, or (no cover, e.g. a WWE compilation) a drawn card with the answer. Keyed by song, so a
    // new song never shows the last one's picture while it loads.
    const artKey = i + '|' + (s.artwork || '');
    if (answered && $('tuneArtWrap').dataset.key !== artKey) {
      $('tuneArtWrap').dataset.key = artKey;
      const card = $('tuneArtWrap').querySelector('.art-card');
      if (s.artwork) {
        $('tuneArt').hidden = false; if (card) card.remove();
        $('tuneArt').removeAttribute('src'); $('tuneArt').src = s.artwork;
      } else {
        $('tuneArt').hidden = true; $('tuneArt').removeAttribute('src');
        const c = card || document.createElement('div'); c.className = 'art-card cat-' + s.category;
        c.innerHTML = `<span>${{ wwe: '🤼', tv: '📺', movie: '🎬', pop: '🎤' }[s.category] || '🎵'}</span><b>${A.escape(s.answer)}</b><small>${A.escape(s.track || '')}</small>`;
        if (!card) $('tuneArtWrap').appendChild(c);
      }
    }
    $('tuneAnswer').hidden = !answered;
    if (answered) {
      $('tuneAnswerName').textContent = s.answer;
      $('tuneAnswerSong').textContent = `${s.track} · ${s.artist}`;
    }

    // Guess box
    if (t.lastSong !== i) {
      t.lastSong = i;
      $('tuneInput').value = '';
      $('tuneMsg').textContent = '';
      if (canPlay) setTimeout(() => $('tuneInput').focus(), 30);
    }
    const mine = t.solved[i] || s.solved.find(x => x.id === A.myId());
    $('tuneForm').hidden = answered || !canPlay || !!mine;
    $('tuneGot').hidden = !mine;
    if (mine) $('tuneGot').innerHTML = `✓ You got it! <b>+${mine.points}</b>${mine.first ? ' <span>⚡ first!</span>' : ''}`;
    if (!canPlay) $('tuneMsg').textContent = "You joined mid-game. Listen along, you'll play the next one!";
    if (answered && !mine && canPlay) { $('tuneMsg').textContent = ''; }

    // Who got it so far
    const feed = s.solved.slice().sort((a, b) => a.time - b.time).map(x => {
      const p = playerById(x.id);
      if (!p) return '';
      return `<div class="feed-item ${x.first ? 'first' : ''}" style="--c:${p.color}">${A.avatar(p)}<b>${A.escape(p.name)}</b><span>${x.time.toFixed(1)}s${x.first ? ' ⚡' : ''}</span></div>`;
    }).join('');
    const nobody = answered && !s.solved.length ? '<p class="feed-none">Nobody got that one 😬</p>' : '';
    const html = feed + nobody;
    if ($('tuneFeed').innerHTML !== html) $('tuneFeed').innerHTML = html;
  }

  function renderResults() {
    const d = data();
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (round().points[b.id] || 0) - (round().points[a.id] || 0));
    $('tuneResults').innerHTML = `
      <div class="compare-row tune-albums">${(d.songs || []).map((s, i) => {
        const first = s.solved.find(x => x.first);
        const p = first && playerById(first.id);
        return `<div class="album" style="--i:${i}; --cat:${(CAT[s.category] || CAT.pop).color}">
          ${s.artwork ? `<img src="${A.escape(s.artwork)}" alt="">` : `<div class="album-card">${{ wwe: '🤼', tv: '📺', movie: '🎬', pop: '🎤' }[s.category] || '🎵'}</div>`}
          <b>${A.escape(s.answer || '')}</b>
          <span>${A.escape(s.track || '')}</span>
          <em>${p ? `⚡ ${A.escape(p.name)} ${first.time.toFixed(1)}s` : 'nobody got it'}</em>
        </div>`;
      }).join('')}</div>
      ${A.resultCards(players, round().points, p => (d.songs || []).map(s => {
        const x = s.solved.find(v => v.id === p.id);
        return x ? `<span class="${x.first ? 'best' : ''}">${x.time.toFixed(1)}s</span>` : '<span class="miss">✗</span>';
      }))}`;
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('tuneStage').hidden = revealed;
    $('tuneResults').hidden = !revealed;
    syncAudio();
    if (revealed) { $('tuneSound').hidden = true; renderResults(); return; }
    renderPlay();
    if (!t.rafOn) { t.rafOn = true; requestAnimationFrame(viz); }
  }

  // Stop the music if the show moves on to another screen.
  const baseRender = A.render;
  A.render = prev => {
    baseRender(prev);
    if (t && (!A.state || A.state.phase !== 'playing' || A.state.round.mode !== 'tune')) stopAll();
  };

  A.modes.tune = {
    render,
    sideStatus: p => {
      const d = data();
      const s = (d.songs || [])[d.current];
      if (!s) return '🎧';
      return s.solved.find(x => x.id === p.id) ? '✓ got it!' : '🎧 listening';
    },
  };
})();
