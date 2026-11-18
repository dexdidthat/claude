// Party Night's front door: the neon sign up top, the room split down the middle. Click the left
// half for Multiplayer, the right half for Daily Games. Daily Games is every game on its own, with the same content for everyone that day (the
// server seeds it from the date) and your scores kept on this computer: today's best, all-time
// best and a day streak.
(() => {
  const { $ } = A;
  const GAMES = [
    { id: 'drawline', name: 'Track Record', desc: 'Draw the rest of the chart, then ride it.', color: '#ff5c7a' },
    { id: 'oddone', name: 'Odd One Out', desc: 'Find the one face that doesn\'t match.', color: '#ff9fbd' },
    { id: 'niche', name: 'Niche', desc: 'Name the thing nobody else would.', color: '#4de1ff' },
    { id: 'ballpark', name: 'Ballpark', desc: 'Guess the number. Hit it out of the park.', color: '#f2c14e' },
    { id: 'clout', name: 'Clout', desc: 'Higher or lower? How long can you last?', color: '#ff2e88' },
    { id: 'typerace', name: 'Keyboard Derby', desc: 'Type the passage as fast as you can.', color: '#ff8c42' },
    { id: 'spell', name: 'Spelling Bee', desc: 'Hear the word. Spell it. Don\'t slip.', color: '#ffd23f' },
    { id: 'pitch', name: 'Pitch Finder', desc: 'Hear a note, then find it again.', color: '#2ec4b6' },
    { id: 'slice', name: 'Fair Split', desc: 'Cut it so both sides weigh the same.', color: '#ffb627' },
    { id: 'faces', name: 'Face Mash', desc: 'Two famous faces in one. Who are they?', color: '#ff7ac6' },
    { id: 'tune', name: 'Earworm', desc: 'Name the song from a few seconds.', color: '#b88cff', server: true },
  ].filter(g => !(g.server && window.ANSWERS_PRACTICE)); // Earworm needs the real server for its songs

  // ---------- your scores (this computer) ----------
  const KEY = 'partynight-scores';
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const saveScores = s => localStorage.setItem(KEY, JSON.stringify(s));
  function record(game, day, score) {
    const s = load(), g = s[game] || (s[game] = { best: null, days: {} });
    const was = { today: g.days[day], best: g.best };
    g.days[day] = Math.max(g.days[day] ?? -Infinity, score);
    g.best = Math.max(g.best ?? -Infinity, score);
    saveScores(s);
    return was;
  }
  // Days in a row you've played at least one daily, counting back from today (or yesterday)
  function streak() {
    const s = load(), played = new Set(Object.values(s).flatMap(g => Object.keys(g.days || {})));
    const d = new Date(); let n = 0;
    const key = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (!played.has(key(d))) d.setDate(d.getDate() - 1);
    while (played.has(key(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const fmt = n => (n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('en-US'));

  // ---------- the neon sign ----------
  // "Party" in pink script tubing, "NIGHT" in cyan block letters, a yellow star. Each letter is a
  // glass tube (dim, always there) with the lit gas inside it, so when a letter flickers you can
  // see the dark tube for a moment, like a real sign.
  const tubes = (word, cls) => `<span class="${cls}">${[...word].map(c => `<span class="l" data-c="${c}"><b>${c}</b></span>`).join('')}</span>`;
  const STAR = '<span class="neon-star" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M20 3 L24.5 15 L37 15.5 L27 23.5 L30.5 36 L20 28.8 L9.5 36 L13 23.5 L3 15.5 L15.5 15 Z"/></svg></span>';
  const title = el => {
    el.innerHTML = tubes('Party', 'neon-party') + `<span class="neon-row">${tubes('NIGHT', 'neon-night')}${STAR}</span>`;
    const letters = [...el.querySelectorAll('.l')];
    // Now and then one letter stutters (rare, and only a little)
    const flick = () => {
      if (!el.offsetParent) return setTimeout(flick, 3000);
      const l = letters[Math.floor(Math.random() * letters.length)];
      l.classList.remove('flicker'); void l.offsetWidth; l.classList.add('flicker');
      setTimeout(flick, 7000 + Math.random() * 9000);
    };
    setTimeout(flick, 4000 + Math.random() * 4000);
  };
  // Marquee bulbs around the board's edge, spaced evenly whatever size the board is
  function bulbs(board) {
    const host = board.querySelector('.neon-bulbs');
    if (!host || !board.offsetWidth) return;
    const W = board.offsetWidth, H = board.offsetHeight, gap = 30, inset = 9;
    if (host.dataset.size === W + 'x' + H) return;
    host.dataset.size = W + 'x' + H;
    const pts = [], nx = Math.max(2, Math.round((W - 2 * inset) / gap)), ny = Math.max(1, Math.round((H - 2 * inset) / gap));
    for (let i = 0; i < nx; i++) pts.push([inset + (W - 2 * inset) * i / nx, inset]);
    for (let i = 0; i < ny; i++) pts.push([W - inset, inset + (H - 2 * inset) * i / ny]);
    for (let i = 0; i < nx; i++) pts.push([W - inset - (W - 2 * inset) * i / nx, H - inset]);
    for (let i = 0; i < ny; i++) pts.push([inset, H - inset - (H - 2 * inset) * i / ny]);
    host.innerHTML = pts.map(([x, y], i) => `<i style="left:${x}px; top:${y}px; --k:${i % 3}"></i>`).join('');
  }
  // The swing: a slow pendulum, smooth and never quite the same twice. When the page opens the sign
  // has just been nudged, so it swings a bit wider and settles. The little OPEN LATE tag hanging
  // underneath lags behind it. Every so often the whole sign flickers, just a little.
  const hangs = () => [...document.querySelectorAll('.neon-hang')].filter(h => h.offsetParent);
  let t0 = performance.now(), lastShown = null;
  function swing(now) {
    requestAnimationFrame(swing);
    const shown = hangs();
    if (!shown.length) { lastShown = null; return; }
    if (lastShown !== shown[0]) { lastShown = shown[0]; t0 = now; }
    const t = (now - t0) / 1000;
    const w = Math.PI * 2 / 6.8;
    const amp = 1.05 + 0.35 * Math.sin(t * 0.11) + 2.6 * Math.exp(-t / 3.2);
    const a = amp * Math.sin(w * t) + 0.15 * Math.sin(t * 0.37);
    const v = Math.cos(w * t); // swing speed, for the tag's lag and the shadow
    const tag = amp * 1.6 * Math.sin(w * t - 0.9) - a;
    for (const h of shown) {
      h.style.transform = `rotate(${a.toFixed(3)}deg)`;
      h.style.setProperty('--tag', `${tag.toFixed(3)}deg`);
      h.style.setProperty('--sx', `${(-a * 6 - v * 2).toFixed(1)}px`);
    }
  }
  requestAnimationFrame(swing);
  (function signFlicker() {
    setTimeout(() => {
      hangs().forEach(h => { h.classList.remove('flick'); void h.offsetWidth; h.classList.add('flick'); });
      signFlicker();
    }, 6000 + Math.random() * 10000);
  })();
  // Re-space the bulbs whenever a board changes size (the window, or the fonts arriving)
  const ro = new ResizeObserver(es => es.forEach(e => bulbs(e.target)));
  document.querySelectorAll('.neon-board').forEach(b => ro.observe(b));
  title($('homeTitle')); title($('multiTitle'));

  // ---------- home ----------
  A.goHome = () => {
    if (A.state) A.leave();
    A.showScreen('home');
    const d = new Date();
    $('homeMonth').textContent = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    $('homeDay').textContent = d.getDate();
    const st = streak();
    $('homeStreak').textContent = st ? `· 🔥 ${st}-day streak` : '';
    show3d();
  };
  A.homeGames = GAMES;
  // The 3D room behind the two halves (home3d.js); it may load after this runs
  const show3d = () => { if (A.home3d && !$('home').hidden) A.home3d.start($('home')); };
  A.onHome3d = show3d;
  A.onStage3d = () => { show3d(); if (!$('soloHub').hidden) renderHub(); };
  ['homeMulti', 'homeSolo'].forEach(id => {
    $(id).addEventListener('mouseenter', () => A.home3d && A.home3d.hover(id === 'homeMulti' ? 'left' : 'right'));
    $(id).addEventListener('mouseleave', () => A.home3d && A.home3d.hover(null));
  });
  $('homeMulti').onclick = () => { A.showScreen('splash'); A.homeError(''); };
  $('homeSolo').onclick = () => openHub();
  $('multiBack').onclick = () => A.goHome();
  $('hubBack').onclick = () => A.goHome();
  $('homeTheme').onclick = e => { e.stopPropagation(); A.toggleTheme(); };

  // ---------- Daily Games ----------
  function openHub() { if (A.state) A.leave(); A.showScreen('soloHub'); renderHub(); }
  function renderHub() {
    const s = load(), day = today();
    $('hubDate').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ' · new games every day';
    $('hubStreak').textContent = streak();
    $('hubPlayed').textContent = `${GAMES.filter(g => s[g.id] && s[g.id].days[day] != null).length}/${GAMES.length}`;
    $('hubName').value = localStorage.getItem('answers-name') || '';
    $('hubGrid').innerHTML = GAMES.map((g, i) => {
      const rec = s[g.id] || {}, t = rec.days ? rec.days[day] : null, pic = A.propShot ? A.propShot(g.id) : null;
      return `<button type="button" class="hub-card ${t != null ? 'played' : ''}" data-game="${g.id}" style="--c:${g.color}; --i:${i}">
        <div class="hub-pic">${pic ? `<img src="${pic}" alt="">` : ''}${t != null ? '<span class="hub-done">✓ Played today</span>' : '<span class="hub-new">Today\'s is ready</span>'}</div>
        <div class="hub-body"><b>${g.name}</b><p>${g.desc}</p>
          <div class="hub-scores"><span>Today <b>${fmt(t)}</b></span><span>Best <b>${fmt(rec.best)}</b></span></div></div>
        <span class="hub-play">${t != null ? 'Play again' : 'Play'} →</span>
      </button>`;
    }).join('');
  }
  $('hubName').addEventListener('change', () => { const n = $('hubName').value.trim(); if (n) localStorage.setItem('answers-name', n); });
  $('hubGrid').addEventListener('click', e => { const c = e.target.closest('[data-game]'); if (c) startDaily(c.dataset.game); });

  async function startDaily(game) {
    const name = ($('hubName').value.trim() || localStorage.getItem('answers-name') || 'Player').slice(0, 16);
    localStorage.setItem('answers-name', name);
    try {
      A.save(await A.api('solo', { name, game, day: today(), ...A.savedLook() }));
      A.connect();
    } catch (err) { A.toast(err.message); }
  }

  // ---------- after a daily: the score card ----------
  let lastSolo = null;
  A.soloFinished = (state) => {
    const me = state.players.find(p => p.id === A.myId());
    const score = me ? me.total : 0, game = state.solo.game, day = state.solo.day;
    const key = state.code;
    if (lastSolo !== key) { lastSolo = key; A.soloResult = { score, was: record(game, day, score) }; }
    const r = A.soloResult, g = GAMES.find(x => x.id === game) || { name: game, color: '#f2c14e' };
    const s = load()[game];
    A.showScreen('soloDone');
    document.querySelector('#soloDone .sd-card').style.setProperty('--c', g.color);
    $('sdPic').innerHTML = A.propShot && A.propShot(game) ? `<img src="${A.propShot(game)}" alt="">` : '';
    $('sdGame').textContent = `${g.name} · ${new Date(day + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
    $('sdScore').textContent = fmt(r.score);
    $('sdNote').textContent = r.was.best == null ? 'Your first score. Come back tomorrow for a new one!'
      : r.score > r.was.best ? '🏆 New all-time best!'
        : r.was.today != null && r.score > r.was.today ? 'Better than this morning!'
          : r.was.today != null ? `Today's best is still ${fmt(r.was.today)}.` : 'Same game for everyone today. New one tomorrow.';
    $('sdToday').textContent = fmt(s.days[day]);
    $('sdBest').textContent = fmt(s.best);
    $('sdStreak').textContent = streak();
    $('sdAgain').onclick = () => { A.leave(); startDaily(game); };
    $('sdHub').onclick = () => openHub();
  };
})();
