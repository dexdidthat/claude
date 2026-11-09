// Wires up buttons and decides what to show when the page opens.
(() => {
  const { $ } = A;

  A.setTheme(document.documentElement.dataset.theme || 'dark');
  $('themeBtn').onclick = A.toggleTheme;
  $('splashTheme').onclick = e => { e.stopPropagation(); A.toggleTheme(); };

  // Title screen → menu
  const toMenu = () => {
    A.showScreen('home');
    if (!$('nameInput').value) $('nameInput').focus();
  };
  $('splashStart').onclick = toMenu;
  $('splash').addEventListener('click', e => { if (e.target === $('splash') || e.target.closest('.splash-inner')) toMenu(); });
  $('logoBtn').onclick = () => { if (!A.state) A.showScreen('splash'); };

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
      A.save(await A.api('create', { name }));
      A.homeError('');
      A.connect();
    } catch (err) { A.homeError(err.message); }
  };

  const join = async () => {
    const name = getName(); if (!name) return;
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length !== 4) return A.homeError('Room codes are 4 letters.');
    try {
      A.save(await A.api('join', { name, code }));
      A.homeError('');
      A.connect();
    } catch (err) { A.homeError(err.message); }
  };
  $('joinBtn').onclick = join;
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') ($('codeInput').value.length === 4 ? join : $('createBtn').onclick)(); });
  $('codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

  // Lobby and host controls
  $('copyLink').onclick = async () => {
    const link = location.origin + '/' + A.state.code;
    try { await navigator.clipboard.writeText(link); A.toast('Invite link copied!'); }
    catch { A.toast(link); }
  };
  const hostAction = action => () => A.api(action).catch(err => A.toast(err.message));
  $('startBtn').onclick = hostAction('start');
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
    if (validPath) $('codeInput').value = pathCode;
    A.showScreen('splash');
  }
})();
