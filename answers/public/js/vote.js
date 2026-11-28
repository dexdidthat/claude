// The finale vote (Final Hand or Bonus Stars) and the Bonus Stars awards show.
(() => {
  const { $ } = A;
  const player = id => A.state.players.find(p => p.id === id);
  const nameOf = id => (id === A.myId() ? 'You' : ((player(id) || {}).name || '?'));
  const fmt = n => Math.round(n).toLocaleString('en-US');

  // ---------- the vote ----------
  let myPick = null, voteKey = null;
  document.querySelectorAll('#vote .vote-card').forEach(b => {
    b.onclick = async () => {
      const v = A.state && A.state.vote;
      if (!v || v.stage !== 'voting') return;
      myPick = b.dataset.pick;
      A.renderVote();
      try { await A.api('vote', { pick: myPick }); } catch (err) { A.toast(err.message); }
    };
  });
  window.addEventListener('keydown', e => {
    if (!A.state || A.state.phase !== 'vote' || e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowLeft' || e.key === '1') $('votePoker').click();
    if (e.key === 'ArrowRight' || e.key === '2') $('voteBonus').click();
  });

  A.renderVote = () => {
    const s = A.state, v = s.vote;
    if (!v) return;
    A.showScreen('vote');
    const key = s.code + ':' + (s.round ? s.round.number : 0);
    if (voteKey !== key) { voteKey = key; myPick = null; }
    const votes = v.votes || {};
    if (votes[A.myId()]) myPick = votes[A.myId()];
    const who = pick => s.players.filter(p => votes[p.id] === pick).map(p => `<span class="vc-av" style="--c:${p.color}">${A.avatar(p)}<small>${A.escape(nameOf(p.id))}</small></span>`).join('');
    for (const [pick, el] of [['poker', 'Poker'], ['bonus', 'Bonus']]) {
      const n = Object.values(votes).filter(x => x === pick).length;
      $('vote' + el + 'N').textContent = n;
      const html = who(pick);
      if ($('vote' + el + 'Who').dataset.h !== html) { $('vote' + el + 'Who').dataset.h = html; $('vote' + el + 'Who').innerHTML = html; }
      const card = $('vote' + el);
      card.classList.toggle('mine', myPick === pick);
      card.classList.toggle('won', v.stage === 'result' && v.result === pick);
      card.classList.toggle('lost', v.stage === 'result' && v.result !== pick);
      card.disabled = v.stage !== 'voting';
    }
    const waiting = s.players.filter(p => p.connected && !votes[p.id]).length;
    $('voteStatus').textContent = v.stage !== 'voting' ? '' : !myPick ? 'Tap one (or press ← / →). You can change your mind until time runs out.'
      : waiting ? `You picked ${v.options[myPick].name}. Waiting on ${waiting} more…` : 'Everyone\'s in!';
    const res = $('voteResult');
    res.hidden = v.stage !== 'result';
    if (v.stage === 'result') {
      const html = `${v.coin ? '<div class="vr-coin">🪙 It\'s a tie! Flipping for it…</div>' : ''}<div class="vr-name ${v.coin ? 'late' : ''}">${v.options[v.result].icon} ${A.escape(v.options[v.result].name)}!</div>`;
      if (res.dataset.h !== html) { res.dataset.h = html; res.innerHTML = html; }
    }
    document.getElementById('vote').dataset.stage = v.stage;
  };
  setInterval(() => {
    const s = A.state;
    if (!s || s.phase !== 'vote' || !s.vote) return;
    $('voteClock').textContent = s.vote.stage === 'voting' ? Math.max(0, Math.ceil((s.vote.deadline - A.serverNow()) / 1000)) : '✓';
  }, 200);

  // ---------- sounds: a snare drumroll while we wait, a bright chord for the winner ----------
  let actx = null;
  const ctx = () => { try { actx = actx || new AudioContext(); if (actx.state === 'suspended') actx.resume(); } catch {} return actx; };
  function drumroll(secs) {
    const c = ctx(); if (!c) return;
    const vol = (A.master ? A.master() : 0.8) * 0.25;
    const len = Math.floor(c.sampleRate * 0.05), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    for (let t = 0; t < secs; t += 0.055) {
      const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1400;
      src.buffer = buf; g.gain.value = vol * (0.35 + 0.65 * t / secs);
      src.connect(f).connect(g).connect(c.destination); src.start(c.currentTime + t);
    }
  }
  function fanfare() {
    const c = ctx(); if (!c) return;
    const vol = (A.master ? A.master() : 0.8) * 0.18, now = c.currentTime;
    [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]].forEach(([hz, at]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = hz;
      g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(vol, now + at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, now + at + 1.2);
      o.connect(g).connect(c.destination); o.start(now + at); o.stop(now + at + 1.3);
    });
  }

  // ---------- Bonus Stars ----------
  const data = () => (A.state.round && A.state.round.data) || {};
  let shownKey = null;
  function render() {
    const s = A.state, d = data();
    const revealed = s.phase !== 'playing';
    document.querySelector('#mode-bonus .bs-stage').hidden = revealed;
    $('bsResults').hidden = !revealed;
    $('hudTimer').hidden = true;
    if (revealed) return renderResults();
    const a = d.award;
    if (!a) return;
    $('bsCount').textContent = `Award ${d.i + 1} of ${d.count} · worth ${fmt(a.worth)} points`;
    const key = `${d.i}:${d.stage}`;
    if (shownKey === key) return;
    const fresh = !shownKey || !shownKey.startsWith(d.i + ':');
    shownKey = key;
    const card = $('bsCard');
    if (fresh) { card.classList.remove('in'); void card.offsetWidth; card.classList.add('in'); }
    card.classList.toggle('reveal', d.stage === 'winner');
    $('bsIcon').textContent = a.icon;
    $('bsTitle').textContent = a.title;
    $('bsDesc').textContent = a.desc;
    // Everyone's number for this award as a bar; the winner's lights up once it's revealed
    const players = s.players.filter(p => p.playing);
    if (a.values) {
      const vals = players.map(p => (a.values[p.id] || { n: 0 }).n);
      const lo = Math.min(0, ...vals), hi = Math.max(...vals);
      const sorted = players.slice().sort((x, y) => (a.values[y.id] || { n: 0 }).n - (a.values[x.id] || { n: 0 }).n);
      $('bsBars').innerHTML = sorted.map((p, i) => {
        const v = a.values[p.id] || { n: 0, text: '' };
        const w = hi === lo ? 100 : 12 + 88 * (v.n - lo) / (hi - lo);
        const win = a.winners && a.winners.includes(p.id);
        return `<li class="${win ? 'win' : ''}" style="--c:${p.color}; --w:${w}%; --i:${i}">${A.avatar(p)}<b>${A.escape(nameOf(p.id))}</b><span class="bar"><i></i></span><em>${A.escape(v.text)}</em></li>`;
      }).join('');
    } else {
      // The Lucky Star: a roulette of faces
      $('bsBars').innerHTML = `<li class="bs-roulette">${players.map((p, i) => `<span class="${a.winners && a.winners.includes(p.id) ? 'win' : ''}" style="--i:${i}; --n:${players.length}">${A.avatar(p)}</span>`).join('')}</li>`;
    }
    $('bsBars').classList.toggle('lucky', !a.values);
    const w = a.winners ? a.winners.map(nameOf) : null;
    $('bsWinner').innerHTML = d.stage === 'winner' && w
      ? `<div class="bs-star">★</div><b>${A.escape(w.join(' & '))}</b><span>+${fmt(a.worth)} points${w.length > 1 ? ' each' : ''}</span>`
      : '<div class="bs-drum">🥁 And the star goes to…</div>';
    if (d.stage === 'winner') fanfare(); else drumroll(3.6);
    // The awards so far
    $('bsDone').innerHTML = (d.done || []).map(x => `<li><span>${x.icon}</span><b>${A.escape(x.title)}</b><em>${A.escape(x.winners.map(nameOf).join(' & '))}</em></li>`).join('');
  }
  function renderResults() {
    const d = data(), pts = A.state.round.points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('bsResults').innerHTML = A.resultCards(players, pts, p => (d.done || []).filter(x => x.winners.includes(p.id)).map(x => `<span class="best">${x.icon} ${A.escape(x.title)}</span>`).concat((d.done || []).some(x => x.winners.includes(p.id)) ? [] : ['<span>No stars this time</span>']));
  }
  A.modes.bonus = {
    render,
    sideStatus: p => { const n = (data().done || []).filter(x => x.winners.includes(p.id)).length; return n ? '★'.repeat(n) : '<small>hoping…</small>'; },
  };
})();
