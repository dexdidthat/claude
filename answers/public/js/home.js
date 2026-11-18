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

  // ---------- the title: letters that bob, catching the light ----------
  // The neon sign: "Party" in pink script tubing, "NIGHT" in cyan block letters. Now and then a
  // letter flickers like a real sign.
  const title = el => {
    el.innerHTML = `<span class="neon-party">${[...'Party'].map((c, i) => `<span>${c}</span>`).join('')}</span><span class="neon-night">${[...'NIGHT'].map((c, i) => `<span>${c}</span>`).join('')}</span>`;
    const letters = [...el.querySelectorAll('.neon-party span, .neon-night span')];
    const flick = () => { const l = letters[Math.floor(Math.random() * letters.length)]; l.classList.remove('flicker'); void l.offsetWidth; l.classList.add('flicker'); setTimeout(flick, 2500 + Math.random() * 5000); };
    setTimeout(flick, 1800 + Math.random() * 2000);
  };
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
