// Mini-game: Niche. Three questions, one at a time. Everyone answers, then we see who went
// the most obscure, then on to the next one.
(() => {
  const { $ } = A;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const players = () => Object.fromEntries(A.state.players.map(p => [p.id, p]));

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (local.key !== key) local = { key, answers: [null, null, null], editing: true, rejected: null, q: -1 };
  }
  const canPlay = () => { const m = A.me(); return A.state.phase === 'playing' && m && m.playing; };

  function steps(d) {
    $('nicheSteps').innerHTML = [0, 1, 2].map(k => `<span class="${k < d.q || (k === d.q && d.stage !== 'answer') ? 'done' : k === d.q ? 'now' : ''}">Question ${k + 1}</span>`).join('');
  }

  // One question's answers, from the most common to the most niche.
  function answerList(res, { stagger } = {}) {
    const P = players();
    if (!res.groups.length) return '<p class="niche-none">Nobody answered this one.</p>';
    const rows = res.groups.slice().reverse(); // least points first, the winner last
    return `<ol class="niche-list">${rows.map((g, k) => {
      const best = k === rows.length - 1;
      return `<li class="${best ? 'best' : ''} ${g.players.length > 1 ? 'shared' : ''}" style="${stagger ? `animation-delay:${0.4 + k * 0.7}s` : ''}">
        <div class="nl-answer"><b>${A.escape(g.answer)}</b>${best ? '<span class="nl-tag">Most niche</span>' : ''}${g.players.length > 1 ? `<span class="nl-tag split">Split ${g.players.length} ways</span>` : ''}</div>
        <div class="nl-meter" title="How obscure"><div style="width:${Math.round(g.obscurity * 100)}%"></div></div>
        <div class="nl-who">${g.players.map(id => P[id] ? `<span style="--c:${P[id].color}">${A.escape(P[id].name)}</span>` : '').join('')}</div>
        <div class="nl-pts">+${g.points}</div>
      </li>`;
    }).join('')}</ol>
    ${res.nobody.length ? `<p class="niche-deep">Deep cuts nobody said: ${res.nobody.map(A.escape).join(', ')}</p>` : ''}`;
  }

  function renderPlay() {
    const d = data();
    if (!d.prompt) return;
    if (local.q !== d.q) { local.q = d.q; local.editing = true; local.rejected = null; $('nicheInput').value = ''; $('nicheShow').dataset.q = ''; }
    steps(d);
    const answering = d.stage === 'answer';
    $('nicheAsk').hidden = !answering;
    $('nicheShow').hidden = answering;
    $('hudTimer').hidden = !answering;

    if (answering) {
      const waiting = A.serverNow() < d.qStart;
      $('nichePrompt').textContent = d.prompt.text;
      $('nicheSub').textContent = waiting ? 'Get ready…' : `${d.prompt.count} possible answers. The deeper the cut, the more it's worth.`;
      const mine = local.answers[d.q];
      const editing = canPlay() && (local.editing || !mine);
      $('nicheForm').hidden = !editing;
      $('nicheInput').disabled = waiting;
      $('nicheLocked').hidden = editing || !mine;
      $('nicheMine').textContent = mine || '';
      $('nicheChange').hidden = !canPlay();
      $('nicheMsg').textContent = local.rejected ? `“${local.rejected}” isn't on our list. Try another.` : '';
      if (editing && !waiting && document.activeElement !== $('nicheInput')) $('nicheInput').focus();
      const locked = new Set(d.locked || []);
      $('nicheWho').innerHTML = A.state.players.filter(p => p.playing).map(p =>
        `<span class="${locked.has(p.id) ? 'in' : ''}" style="--c:${p.color}">${A.escape(p.name)}</span>`).join('');
    } else if ($('nicheShow').dataset.q !== String(d.q)) {
      // Build once so the rows animate in one at a time
      $('nicheShow').dataset.q = d.q;
      const res = d.results[d.q];
      $('nicheShow').innerHTML = `<h2>${A.escape(res.prompt)}</h2>${answerList(res, { stagger: true })}`;
    }
  }

  $('nicheForm').addEventListener('submit', async e => {
    e.preventDefault();
    const d = data(), text = $('nicheInput').value;
    if (!text.trim() || !canPlay()) return;
    try {
      const res = await A.api('act', { prompt: d.q, text });
      if (res.rejected) {
        local.rejected = text.trim();
        $('nicheAsk').classList.remove('shake'); void $('nicheAsk').offsetWidth; $('nicheAsk').classList.add('shake');
      } else {
        local.answers[d.q] = res.answer; local.rejected = null; local.editing = false;
      }
      renderPlay();
    } catch (err) { A.toast(err.message); }
  });
  $('nicheChange').onclick = () => { local.editing = true; renderPlay(); $('nicheInput').focus(); $('nicheInput').select(); };
  setInterval(() => { if (local.key && A.state && A.state.phase === 'playing' && round().mode === 'niche' && data().stage === 'answer') renderPlay(); }, 250);

  function renderResults() {
    $('nicheResults').innerHTML = (data().results || []).map((res, i) => `
      <div class="niche-col"><small>Question ${i + 1}</small><h3>${A.escape(res.prompt)}</h3>${answerList(res)}</div>`).join('');
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('nicheStage').hidden = revealed;
    $('nicheResults').hidden = !revealed;
    if (revealed) renderResults(); else renderPlay();
  }

  A.modes.niche = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage !== 'answer') return '<small>watching</small>';
      return (d.locked || []).includes(p.id) ? '✓ locked in' : '<small>thinking…</small>';
    },
  };
})();
