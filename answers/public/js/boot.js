// Wires up buttons and decides what to show when the page opens.
(() => {
  const { $ } = A;

  A.setTheme(document.documentElement.dataset.theme || 'dark');
  $('themeBtn').onclick = A.toggleTheme;
  $('splashTheme').onclick = e => { e.stopPropagation(); A.toggleTheme(); };

  $('logoBtn').onclick = () => { if (!A.state || A.state.solo) A.goHome(); }; // in a daily, the logo takes you home

  // Menu
  const nameInput = $('nameInput');
  nameInput.value = localStorage.getItem('answers-name') || '';
  const getName = () => {
    const n = nameInput.value.trim();
    if (!n) { A.homeError('Type your name first.'); nameInput.focus(); return null; }
    localStorage.setItem('answers-name', n);
    return n;
  };

  $('createBtn').onclick = async () => {
    const name = getName(); if (!name) return;
    try {
      A.save(await A.api('create', { name, ...A.savedLook() }));
      A.homeError('');
      A.connect();
    } catch (err) { A.homeError(err.message); }
  };

  const join = async () => {
    const name = getName(); if (!name) return;
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length !== 4) return A.homeError('Room codes are 4 letters.');
    try {
      A.save(await A.api('join', { name, code, ...A.savedLook() }));
      A.homeError('');
      A.connect();
    } catch (err) { A.homeError(err.message); }
  };
  // Enter (or Join) joins when there's a code, otherwise it hosts.
  $('homeForm').addEventListener('submit', e => {
    e.preventDefault();
    if ($('codeInput').value.trim()) join(); else $('createBtn').onclick();
  });
  $('codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

  // Host: tap a game in the lineup to turn it on or off
  $('lineupList').addEventListener('click', e => {
    const li = e.target.closest('[data-game]');
    if (!li || !A.isHost()) return;
    // Keep the current (maybe shuffled) order: drop the game, or add it back before the finale
    let on = A.state.lineup.filter(g => g.on).map(g => g.id);
    const id = li.dataset.game;
    on = on.includes(id) ? on.filter(g => g !== id) : on.concat(id);
    A.api('setLineup', { games: on, ordered: true }).catch(err => A.toast(err.message));
  });

  // Lobby and host controls
  $('copyLink').onclick = async () => {
    const link = location.origin + '/' + A.state.code;
    try { await navigator.clipboard.writeText(link); A.toast('Invite link copied!'); }
    catch { A.toast(link); }
  };
  const hostAction = action => () => A.api(action).catch(err => A.toast(err.message));
  $('botsBtn').onclick = async () => { try { await A.api('bots', { on: !A.state.botsOn }); if (A.sfx) A.sfx.play('pop'); } catch (err) { A.toast(err.message); } };
  $('startBtn').onclick = () => (A.openSetup ? A.openSetup() : hostAction('start')());
  $('hostNext').onclick = hostAction('next');
  $('againBtn').onclick = hostAction('start');
  $('lobbyBtn').onclick = hostAction('lobby');

  // Start: rejoin a game in progress, or show the title screen.
  const pathCode = location.pathname.slice(1).toUpperCase();
  const validPath = /^[A-Z]{4}$/.test(pathCode);
  if (A.session && (!validPath || pathCode === A.session.code)) {
    A.connect();
  } else {
    A.save(null);
    if (validPath) { $('codeInput').value = pathCode; A.showScreen('splash'); } // an invite link goes straight to joining
    else A.goHome();
  }
})();
