// Mini-game: Spelling Bee. Everyone still standing spells the same word; it gets a grade harder each time.
// The browser's own voice reads the word aloud.
(() => {
  const { $ } = A;
  let b = null;
  const round = () => A.state.round;
  const data = () => round().data || {};
  const unhide = s => { try { return [...atob(s)].reverse().join(''); } catch { return ''; } };

  function say(text, rate = 0.85) {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = rate;
      u.lang = 'en-US';
      speechSynthesis.speak(u);
    } catch {}
  }
  const current = () => (data().words || [])[data().current];

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (b && b.key === key) return;
    b = { key, spoken: -1, lastWord: -1 };
  }

  function renderPlay() {
    const d = data(), w = current(), i = d.current;
    const me = A.me();
    const alive = new Set(d.alive || []);
    const inGame = me && me.playing;
    const stillIn = inGame && alive.has(A.myId());
    $('hudTimer').hidden = d.stage !== 'spell';
    if (!w) { $('beeGrade').textContent = 'Warming up…'; $('beeForm').hidden = true; return; }

    $('beeGrade').textContent = w.grade;
    $('beeLevel').innerHTML = (d.words || []).map((x, k) => `<span class="${k === i ? 'now' : k < i ? 'ok' : ''}">${x.grade.replace(' grade', '').replace('Champion', '🏆')}</span>`).join('');
    $('beeDef').textContent = w.def;
    $('beeSentence').textContent = w.sentence.replace('___', '_'.repeat(Math.min(12, w.len)));
    $('beeLen').textContent = `${w.len} letters`;

    // Read it out once when it appears, then on request
    if (d.stage === 'spell' && b.spoken !== i && A.serverNow() >= d.wordStart - 200) {
      b.spoken = i;
      const word = unhide(w.say);
      say(`${word}. ${w.sentence.replace('___', word)}. ${word}.`);
    }

    const answered = w.answered.includes(A.myId());
    if (b.lastWord !== i) {
      b.lastWord = i;
      $('beeInput').value = '';
      $('beeMsg').textContent = '';
      if (stillIn) setTimeout(() => $('beeInput').focus(), 30);
    }
    const result = d.stage === 'result';
    $('beeForm').hidden = result || !stillIn || answered;
    $('beeWait').hidden = !(stillIn && answered && !result);
    $('beeOutNote').hidden = !(inGame && !stillIn) || result;

    // The answer
    $('beeAnswer').hidden = !result;
    if (result) {
      const mine = w.results && w.results[A.myId()];
      $('beeAnswerWord').textContent = w.word;
      $('beeAnswerNote').textContent = !inGame ? '' : mine ? (mine.ok ? '✓ You spelled it right!' : `✗ You wrote “${mine.text}”`) : (alive.has(A.myId()) || (d.out || {})[A.myId()] === i) ? '⏰ Out of time' : '';
      $('beeAnswerNote').className = 'bee-note ' + (mine && mine.ok ? 'good' : 'bad');
    }

    // Everyone, in or out
    const players = A.state.players.filter(p => p.playing);
    $('beeLine').innerHTML = players.map(p => {
      const out = !alive.has(p.id);
      const r = w.results && w.results[p.id];
      const tag = result ? (r ? (r.ok ? '✓' : '✗') : (out && (d.out || {})[p.id] !== i ? '' : '⏰')) : (w.answered.includes(p.id) ? '✍️' : out ? '' : '…');
      return `<div class="bee-player ${out ? 'out' : ''} ${result && r && r.ok ? 'got' : ''}" style="--c:${p.color}">
        ${A.avatar(p)}<b>${A.escape(p.name)}</b><span>${out ? 'out' : tag}</span>${result && r && !r.ok ? `<em>${A.escape(r.text)}</em>` : ''}</div>`;
    }).join('');
  }

  $('beeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const text = $('beeInput').value.trim();
    if (!text) return;
    try { await A.api('act', { word: data().current, text }); renderPlay(); }
    catch (err) { $('beeMsg').textContent = err.message; }
  });
  $('beeInput').addEventListener('paste', e => e.preventDefault());
  $('beeHear').onclick = () => { const w = current(); if (w) say(unhide(w.say), 0.75); };
  $('beeSlow').onclick = () => { const w = current(); if (w) say([...unhide(w.say)].join(' '), 0.6); };
  $('beeSentenceBtn').onclick = () => { const w = current(); if (w) say(w.sentence.replace('___', unhide(w.say))); };

  function renderResults() {
    const d = data(), pts = round().points || {};
    const winners = new Set(d.winners || []);
    const players = A.state.players.filter(p => p.playing).sort((a, x) => (pts[x.id] || 0) - (pts[a.id] || 0));
    $('beeResults').innerHTML = `
      <div class="bee-words">${(d.words || []).map(w => `<div class="bee-word"><small>${A.escape(w.grade)}</small><b>${A.escape(w.word || '')}</b></div>`).join('')}</div>
      ${A.resultCards(players, pts, p => {
        const place = (d.places || {})[p.id] || 0;
        const medal = ['🥇', '🥈', '🥉'][place - 1] || '';
        const ord = place + (place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th');
        return [`<span class="${place === 1 ? 'best' : ''}">${medal} ${ord} place</span>`,
          winners.has(p.id) ? '<span class="best">🐝 champion</span>'
            : `<span class="miss">out on “${A.escape((d.words[(d.out || {})[p.id]] || {}).word || '?')}”</span>`];
      })}`;
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('beeStage').hidden = revealed;
    $('beeResults').hidden = !revealed;
    if (revealed) { if ('speechSynthesis' in window) speechSynthesis.cancel(); renderResults(); } else renderPlay();
  }
  // Keep checking, so the word is read the moment its countdown ends
  setInterval(() => { if (A.state && A.state.phase === 'playing' && A.state.round.mode === 'spell') renderPlay(); }, 400);

  A.modes.spell = {
    render,
    sideStatus: p => {
      const d = data(), w = current();
      if (!(d.alive || []).includes(p.id)) return '🚫 out';
      return w && w.answered.includes(p.id) ? '✍️ spelled' : '🐝 thinking';
    },
  };
})();
