// The host's show setup, opened by "Start the show": the usual lineup, everything shuffled, a random
// pick of N games or a quick show, plus a grid to add or remove games and a preview of the running
// order (with the bonus-points games marked). Starting sends the order to the server, then starts.
(() => {
  const { $ } = A;
  const ICON = { drawline: '🎢', oddone: '🔍', niche: '🚀', ballpark: '⚾', clout: '📈', typerace: '⌨️', spell: '🐝', pitch: '🎵',
    clock: '⏱️', gavel: '🔨', who: '🏷️', kickoff: '🏈', slice: '🔪', faces: '🧬', tune: '🎧', hockey: '🏒' };
  const MINUTES = { drawline: 4, oddone: 2, niche: 4, ballpark: 4, clout: 3, typerace: 2, spell: 4, pitch: 3, clock: 3, gavel: 3, who: 3, kickoff: 4, slice: 3, faces: 4, tune: 3, poker: 5 };
  let order = [], finale = true, preset = 'classic', pick = 6;

  const games = () => A.state.lineup.filter(g => g.id !== 'poker');
  const nameOf = id => (A.state.lineup.find(g => g.id === id) || {}).name || id;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // The same bonus rule as the server: the last regular game pays ×3, the one before it ×1.5
  const mult = (k, n) => (n >= 3 && k === n - 2 ? 1.5 : k === n - 1 && n >= 2 ? (n >= 3 ? 3 : 2) : 1);

  function apply(p) {
    preset = p;
    const all = games().map(g => g.id);
    if (p === 'classic') order = LINEUP_ORDER.filter(id => all.includes(id));
    if (p === 'shuffle') order = shuffle(all);
    if (p === 'random') order = shuffle(all).slice(0, Math.min(pick, all.length));
    if (p === 'quick') order = shuffle(all).slice(0, 4);
    render();
  }
  let LINEUP_ORDER = [];

  function render() {
    document.querySelectorAll('#setupMenu [data-preset]').forEach(b => b.classList.toggle('on', b.dataset.preset === preset));
    $('smCount').textContent = pick;
    $('smGrid').innerHTML = games().map(g => `<button type="button" data-game="${g.id}" class="${order.includes(g.id) ? 'on' : ''}">
      <span>${ICON[g.id] || '🎮'}</span><b>${A.escape(g.name)}</b>${order.includes(g.id) ? `<i>${order.indexOf(g.id) + 1}</i>` : ''}</button>`).join('');
    $('smFinale').checked = finale;
    const n = order.length;
    const rows = order.map((id, k) => { const m = mult(k, n); return `<li style="--i:${k}"><span class="n">${k + 1}</span><span class="ic">${ICON[id] || '🎮'}</span><b>${A.escape(nameOf(id))}</b>${m > 1 ? `<em>×${m}</em>` : ''}</li>`; });
    if (finale) rows.push(`<li class="fin" style="--i:${n}"><span class="n">★</span><span class="ic">🗳️</span><b>Finale vote</b><em>🃏 or ⭐</em></li>`);
    $('smOrder').innerHTML = rows.join('') || '<li class="empty">Pick at least one game</li>';
    const mins = order.reduce((t, id) => t + (MINUTES[id] || 3), 0) + (finale ? 5 : 0);
    $('smTime').textContent = n ? `${n} game${n === 1 ? '' : 's'} · about ${mins} min` : '';
    $('smGo').disabled = !n;
    $('smReroll').disabled = preset === 'classic';
  }

  A.openSetup = () => {
    if (!A.isHost()) return;
    LINEUP_ORDER = ['drawline', 'oddone', 'niche', 'ballpark', 'gavel', 'clout', 'typerace', 'spell', 'who', 'pitch', 'clock', 'kickoff', 'slice', 'faces', 'tune'];
    // Start from whatever the lobby has now
    order = A.state.lineup.filter(g => g.on && g.id !== 'poker').map(g => g.id);
    finale = A.state.lineup.some(g => g.id === 'poker' && g.on);
    const usual = order.join() === LINEUP_ORDER.filter(id => order.includes(id)).join();
    preset = usual && order.length === games().length ? 'classic' : 'custom';
    $('setupMenu').hidden = false;
    document.body.classList.add('setup-open');
    render();
  };
  const close = () => { $('setupMenu').hidden = true; document.body.classList.remove('setup-open'); };
  $('smClose').onclick = close;
  $('setupMenu').addEventListener('click', e => { if (e.target.id === 'setupMenu') close(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('setupMenu').hidden) close(); });

  document.querySelector('#setupMenu .sm-presets').addEventListener('click', e => {
    const step = e.target.closest('[data-step]');
    if (step) { pick = Math.max(2, Math.min(games().length, pick + Number(step.dataset.step))); apply('random'); return; }
    const b = e.target.closest('[data-preset]');
    if (b) apply(b.dataset.preset);
  });
  $('smGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-game]');
    if (!b) return;
    const id = b.dataset.game;
    order = order.includes(id) ? order.filter(x => x !== id) : order.concat(id);
    preset = 'custom';
    render();
  });
  $('smFinale').onchange = () => { finale = $('smFinale').checked; render(); };
  $('smReroll').onclick = () => { if (preset === 'custom') { order = shuffle(order); render(); } else apply(preset); };
  $('smGo').onclick = async () => {
    if (!order.length) return;
    $('smGo').disabled = true;
    try {
      await A.api('setLineup', { games: order.concat(finale ? ['poker'] : []), ordered: true });
      await A.api('start');
      close();
    } catch (err) { A.toast(err.message); }
    $('smGo').disabled = false;
  };
})();
