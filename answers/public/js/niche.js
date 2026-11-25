// Mini-game: Niche, a rocket launch. Everyone's rocket waits on the pad while you answer; then they
// launch (niche3d.js): the rarer your answer, the higher your rocket flies.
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

  // A rocket on the pad in your color, your character in the porthole (it lights up once you've answered)
  function ufo(p, extra = '') {
    return `<div class="pad-rocket ${extra}" style="--c:${p.color}">
      <svg viewBox="0 0 40 90" aria-hidden="true"><path d="M20 2 C29 12 31 26 31 40 L31 70 L9 70 L9 40 C9 26 11 12 20 2Z" fill="#f2f3f5" stroke="#1b1e26" stroke-width="2"/>
      <path d="M9 52 L1 72 L9 70Z M31 52 L39 72 L31 70Z" fill="var(--c)" stroke="#1b1e26" stroke-width="2" stroke-linejoin="round"/>
      <rect x="9" y="28" width="22" height="5" fill="var(--c)"/><path d="M13 70 L15 78 L25 78 L27 70Z" fill="#30333c"/></svg>
      <div class="pad-port">${A.avatar(p)}</div><i class="pad-flame"></i>
    </div>`;
  }

  function steps(d) {
    $('nicheSteps').innerHTML = Array.from({ length: 3 }, (_, k) =>
      `<span class="${k < d.q || (k === d.q && d.stage !== 'answer') ? 'done' : k === d.q ? 'now' : ''}"></span>`).join('');
  }

  // The deep-space shaft: depth markers down the side, planets drifting past, stars
  function space(title, inner) {
    return `<div class="ns-sky"><div class="ns-stars a"></div><div class="ns-stars b"></div>
      <div class="ns-earth"></div>
      <div class="ns-planet moon" style="top:20%"></div><div class="ns-planet mars" style="top:40%"></div>
      <div class="ns-planet saturn" style="top:60%"></div><div class="ns-planet neptune" style="top:80%"></div>
      <div class="ns-galaxy"></div>
      ${MARKS.map(([k, e]) => `<div class="ns-mark" style="--k:${k}"><span>${e}</span></div>`).join('')}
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
          `<b>${top ? '👑 ' : ''}${A.escape(g.answer)}</b><small>+${g.points}${g.players.length > 1 ? ' · split' : ''}</small>`,
          (top ? 'best ' : '') + (g.players.length > 1 ? 'shared' : ''));
      }
      k++;
    }
    const answered = new Set(res.groups.flatMap(g => g.players));
    for (const p of A.state.players.filter(x => x.playing && !answered.has(x.id))) lanes += lane(p, 0, 0, '<small>no answer</small>', 'quiet');
    const deep = res.nobody.length ? `<div class="ns-signals">📡 ${res.nobody.map(a => A.escape(a)).join(' · ')}</div>` : '';
    return space(A.escape(res.prompt), lanes || '<p class="ns-empty">Nobody launched.</p>') .replace('<div class="ns-lanes">', deep + '<div class="ns-lanes">');
  }

  // Lanes for the 3D space race (niche3d.js)
  function lanes3d(res) {
    const order = res.groups.slice().sort((a, b) => a.obscurity - b.obscurity); // shallowest launches first
    const best = res.groups.length ? Math.max(...res.groups.map(g => g.obscurity)) : -1;
    const out = [];
    let k = 0;
    for (const g of order) {
      for (const id of g.players) {
        const p = player(id); if (!p) continue;
        out.push({ id, color: p.color, look: p.look || p.id, depth: g.obscurity, delay: k * 0.55,
          title: `${g.obscurity === best ? '👑 ' : ''}${A.escape(g.answer)}`, sub: `${A.escape(id === A.myId() ? 'You' : p.name)} · +${g.points}${g.players.length > 1 ? ' · split' : ''}` });
      }
      k++;
    }
    const answered = new Set(res.groups.flatMap(g => g.players));
    for (const p of A.state.players.filter(x => x.playing && !answered.has(x.id))) out.push({ id: p.id, color: p.color, look: p.look || p.id, depth: 0, delay: 0, quiet: true, title: A.escape(p.name), sub: 'no answer' });
    // Spread the lanes so the launch order isn't left-to-right: deepest in the middle looks best
    return out.sort((a, b) => a.depth - b.depth).reduce((acc, l, i) => (i % 2 ? acc.push(l) : acc.unshift(l), acc), []);
  }

  function renderPlay() {
    const d = data();
    if (!d.prompt) return;
    if (local.q !== d.q) { local.q = d.q; local.editing = true; local.rejected = null; $('nicheInput').value = ''; $('nicheShow').dataset.q = ''; }
    steps(d);
    const answering = d.stage === 'answer';
    // One screen for the whole question: the launch site stays up behind a small question card,
    // and when the answers are in the card slides away and the same rockets launch
    const key = `${A.state.code}:${round().number}:${d.q}`;
    $('nicheAsk').classList.toggle('gone', !answering);
    $('nicheShow').hidden = false;
    $('hudTimer').hidden = !answering;
    const players = A.state.players.filter(p => p.playing).map(p => ({ id: p.id, color: p.color, look: p.look || p.id, title: A.escape(p.id === A.myId() ? 'You' : p.name) }));
    const has3d = !!(A.niche3d && A.niche3d.waiting);
    $('nicheStage').classList.toggle('n3-on', has3d);
    $('nicheAsk').hidden = !has3d && !answering;
    if (!has3d) $('nicheShow').hidden = answering;
    if (answering) {
      const waiting = A.serverNow() < d.qStart;
      $('nichePrompt').textContent = d.prompt.text;
      $('nicheSub').textContent = waiting ? 'Decoding…' : '';
      const mine = local.answers[d.q];
      const editing = canPlay() && (local.editing || !mine);
      $('nicheForm').hidden = !editing;
      $('nicheInput').disabled = waiting;
      $('nicheLocked').hidden = editing || !mine;
      $('nicheMine').textContent = mine || '';
      $('nicheChange').hidden = !canPlay();
      $('nicheMsg').textContent = local.rejected ? `“${local.rejected}” isn't on our list. Try another.` : '';
      if (editing && !waiting && document.activeElement !== $('nicheInput')) $('nicheInput').focus();
      // The rockets wait on their pads; a rocket fires up its engine when its player locks in
      const locked = new Set(d.locked || []);
      if (has3d && A.niche3d.waiting($('nicheShow'), players, key)) A.niche3d.locked(locked);
      const html = A.state.players.filter(p => p.playing).map(p => `<div class="ns-pilot ${locked.has(p.id) ? 'in' : ''}">${ufo(p)}<span>${A.escape(p.id === A.myId() ? 'You' : p.name)}${locked.has(p.id) ? ' ✓' : ''}</span></div>`).join('');
      if ($('nicheWho').dataset.html !== html) { $('nicheWho').dataset.html = html; $('nicheWho').innerHTML = html; }
    } else if ($('nicheShow').dataset.q !== String(d.q) && d.results[d.q]) {
      $('nicheShow').dataset.q = d.q;
      const res = d.results[d.q];
      const foot = res.nobody.length ? `📡 Deep signals nobody picked up: ${res.nobody.map(a => A.escape(a)).join(' · ')}` : '';
      if (!(has3d && A.niche3d.launch($('nicheShow'), lanes3d(res), { title: A.escape(res.prompt), foot, key }))) $('nicheShow').innerHTML = showQuestion(res);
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
      return lane(p, depth, 0.5 + i * 0.9, `<b>${total === top && top > 0 ? '👑 ' : ''}${A.escape(p.id === A.myId() ? 'You' : p.name)}</b><small>${total}</small>`, total === top && top > 0 ? 'best' : '');
    }).join('');
    const l3 = players.map((p, i) => {
      const total = pts[p.id] || 0;
      return { id: p.id, color: p.color, look: p.look || p.id, depth: Math.min(1, total / Math.max(1, round().multiplier * 1000) / 0.85), delay: i * 0.6,
        title: `${total === top && top > 0 ? '👑 ' : ''}${A.escape(p.id === A.myId() ? 'You' : p.name)}`, sub: `${total} points` };
    }).reduce((acc, l, i) => (i % 2 ? acc.push(l) : acc.unshift(l), acc), []);
    $('nicheResults').innerHTML = '<div class="ns-space n3-host"></div>';
    if (!(A.niche3d && A.niche3d.play($('nicheResults').firstChild, l3, { title: 'Final altitude', final: true }))) $('nicheResults').innerHTML = `<div class="ns-space">${space('Final depth', lanes)}</div>`;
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
