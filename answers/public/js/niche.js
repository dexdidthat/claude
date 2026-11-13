// Mini-game: Niche, in space. Everyone's UFO waits in orbit above Earth while you answer.
// Then the UFOs dive one at a time: the more niche your answer, the deeper into space you go.
// Three questions; the final screen sends everyone diving to their total depth.
(() => {
  const { $ } = A;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const player = id => A.state.players.find(p => p.id === id);
  const canPlay = () => { const m = A.me(); return A.state.phase === 'playing' && m && m.playing; };

  // Landmarks on the way down, from Earth's orbit to the edge of the galaxy
  const MARKS = [[0, '🛰️', 'Low orbit'], [0.2, '🌕', 'The Moon'], [0.4, '🔴', 'Mars'], [0.6, '🪐', 'Saturn'], [0.8, '🔵', 'Neptune'], [1, '🌌', 'Edge of the galaxy']];
  const placeName = k => MARKS.reduce((best, m) => (k >= m[0] - 0.08 ? m : best), MARKS[0])[2];
  // depth 0..1 maps to the markers; keep in step with the CSS (9% + depth × 64%)

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (local.key !== key) local = { key, answers: [null, null, null], editing: true, rejected: null, q: -1 };
  }

  // A UFO: your character in the glass dome, a saucer in your color, blinking lights
  function ufo(p, extra = '') {
    return `<div class="ufo ${extra}" style="--c:${p.color}">
      <div class="ufo-dome">${A.avatar(p)}</div>
      <div class="ufo-saucer"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="ufo-beam"></div>
    </div>`;
  }

  function steps(d) {
    $('nicheSteps').innerHTML = Array.from({ length: 3 }, (_, k) =>
      `<span class="${k < d.q || (k === d.q && d.stage !== 'answer') ? 'done' : k === d.q ? 'now' : ''}"><b>${['🌍', '🪐', '🌌'][k]}</b>Mission ${k + 1}</span>`).join('<i></i>');
  }

  // The deep-space shaft: depth markers down the side, planets drifting past, stars
  function space(title, inner) {
    return `<div class="ns-sky"><div class="ns-stars a"></div><div class="ns-stars b"></div>
      <div class="ns-earth"></div>
      <div class="ns-planet moon" style="top:20%"></div><div class="ns-planet mars" style="top:40%"></div>
      <div class="ns-planet saturn" style="top:60%"></div><div class="ns-planet neptune" style="top:80%"></div>
      <div class="ns-galaxy"></div>
      ${MARKS.map(([k, e, n]) => `<div class="ns-mark" style="--k:${k}"><span>${e} ${n}</span></div>`).join('')}
      <div class="ns-title">${title}</div>
      <div class="ns-lanes">${inner}</div>
    </div>`;
  }

  // One lane per player: the UFO starts in orbit and dives to its depth after a delay
  function lane(p, depth, delay, label, cls = '') {
    return `<div class="ns-lane ${cls}" style="--depth:${depth.toFixed(3)}; --delay:${delay.toFixed(2)}s">
      <div class="ns-trail"></div>
      <div class="ns-ship">${ufo(p, cls.includes('best') ? 'best' : '')}<div class="ns-tag">${label}</div></div>
    </div>`;
  }

  function showQuestion(res) {
    const order = res.groups.slice().sort((a, b) => a.obscurity - b.obscurity); // shallowest dives first, the deepest last
    let k = 0, lanes = '';
    const best = res.groups.length ? Math.max(...res.groups.map(g => g.obscurity)) : -1;
    for (const g of order) {
      const top = g.obscurity === best;
      for (const id of g.players) {
        const p = player(id);
        if (!p) continue;
        lanes += lane(p, g.obscurity, 0.6 + k * 0.85,
          `<b>${A.escape(g.answer)}</b><small>${placeName(g.obscurity)} · +${g.points}${g.players.length > 1 ? ` · split ${g.players.length} ways` : ''}</small>${top ? '<em>👑 Most niche</em>' : ''}`,
          (top ? 'best ' : '') + (g.players.length > 1 ? 'shared' : ''));
      }
      k++;
    }
    const answered = new Set(res.groups.flatMap(g => g.players));
    for (const p of A.state.players.filter(x => x.playing && !answered.has(x.id))) lanes += lane(p, 0, 0, '<b>No signal</b><small>stuck in orbit</small>', 'quiet');
    const deep = res.nobody.length ? `<div class="ns-signals"><span>📡 Deep signals nobody picked up:</span>${res.nobody.map(a => `<i>${A.escape(a)}</i>`).join('')}</div>` : '';
    return space(A.escape(res.prompt), lanes || '<p class="ns-empty">Nobody launched.</p>') .replace('<div class="ns-lanes">', deep + '<div class="ns-lanes">');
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
      $('nicheSub').textContent = waiting ? 'Decoding…' : `${d.prompt.count} possible answers. The more niche, the deeper you go.`;
      const mine = local.answers[d.q];
      const editing = canPlay() && (local.editing || !mine);
      $('nicheForm').hidden = !editing;
      $('nicheInput').disabled = waiting;
      $('nicheLocked').hidden = editing || !mine;
      $('nicheMine').textContent = mine || '';
      $('nicheChange').hidden = !canPlay();
      $('nicheMsg').textContent = local.rejected ? `“${local.rejected}” isn't on our list. Try another.` : '';
      if (editing && !waiting && document.activeElement !== $('nicheInput')) $('nicheInput').focus();
      // The fleet in orbit: a UFO lights its beam when its pilot locks in
      const locked = new Set(d.locked || []);
      const html = A.state.players.filter(p => p.playing).map(p => `<div class="ns-pilot ${locked.has(p.id) ? 'in' : ''}">${ufo(p)}<span>${A.escape(p.id === A.myId() ? 'You' : p.name)}${locked.has(p.id) ? ' ✓' : ''}</span></div>`).join('');
      if ($('nicheWho').dataset.html !== html) { $('nicheWho').dataset.html = html; $('nicheWho').innerHTML = html; }
    } else if ($('nicheShow').dataset.q !== String(d.q) && d.results[d.q]) {
      $('nicheShow').dataset.q = d.q;
      $('nicheShow').innerHTML = showQuestion(d.results[d.q]);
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
        document.querySelector('.ns-console').classList.remove('shake'); void document.querySelector('.ns-console').offsetWidth; document.querySelector('.ns-console').classList.add('shake');
      } else { local.answers[d.q] = res.answer; local.rejected = null; local.editing = false; }
      renderPlay();
    } catch (err) { A.toast(err.message); }
  });
  $('nicheChange').onclick = () => { local.editing = true; renderPlay(); $('nicheInput').focus(); $('nicheInput').select(); };
  setInterval(() => { if (local.key && A.state && A.state.phase === 'playing' && round().mode === 'niche' && data().stage === 'answer') renderPlay(); }, 250);

  // The finale: everyone dives to their total depth across all three missions
  function renderResults() {
    const d = data(), pts = round().points || {};
    if ($('nicheResults').dataset.key === local.key) return;
    $('nicheResults').dataset.key = local.key;
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[a.id] || 0) - (pts[b.id] || 0));
    const top = players.length ? pts[players[players.length - 1].id] || 0 : 0;
    const lanes = players.map((p, i) => {
      const total = pts[p.id] || 0, depth = Math.min(1, total / Math.max(1, round().multiplier * 1000) / 0.85);
      const said = (d.results || []).map(r => (r.groups.find(g => g.players.includes(p.id)) || {}).answer).filter(Boolean);
      return lane(p, depth, 0.5 + i * 0.9, `<b>${A.escape(p.id === A.myId() ? 'You' : p.name)} · ${total}</b><small>${said.map(A.escape).join(' · ') || 'no answers'}</small>${total === top && top > 0 ? '<em>👑 Deepest dive</em>' : ''}`, total === top && top > 0 ? 'best' : '');
    }).join('');
    $('nicheResults').innerHTML = `<div class="ns-space">${space('Final depth', lanes)}</div>`;
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('nicheStage').hidden = revealed;
    $('nicheResults').hidden = !revealed;
    if (revealed) renderResults(); else { $('nicheResults').dataset.key = ''; renderPlay(); }
  }

  A.modes.niche = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage !== 'answer') return '<small>diving</small>';
      return (d.locked || []).includes(p.id) ? '✓ locked in' : '<small>thinking…</small>';
    },
  };
})();
