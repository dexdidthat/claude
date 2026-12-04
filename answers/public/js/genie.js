// Daily game: The Genie. You think of someone; the genie asks yes/no questions (the server picks them,
// see genie-data.js) and guesses. Stump him for the most points. The genie himself is drawn by genie3d.js.
(() => {
  const { $ } = A;
  const round = () => A.state.round;
  const data = () => (round() && round().data) || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'genie';
  const ANS = { yes: 'Yes', prob: 'Probably', idk: "Don't know", probnot: 'Probably not', no: 'No' };
  let busy = false, thinkUntil = 0, lastSig = '';

  async function send(body) {
    if (busy || !active()) return;
    busy = true;
    try { await A.api('act', body); } catch (err) { A.toast(err.message); }
    busy = false;
    render();
  }
  function answer(a) {
    const d = data();
    if (d.stage !== 'ask' || busy) return;
    if (A.sfx) A.sfx.play('tap');
    thinkUntil = Date.now() + 650; // he strokes his chin for a moment
    pose();
    send({ type: 'answer', value: a });
  }
  $('gnAnswers').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) answer(b.dataset.a); });
  $('gnVerdict').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const right = b.dataset.v === '1';
    if (A.sfx) A.sfx.play(right ? 'great' : 'bad');
    send({ type: 'verdict', right });
  });
  $('gnBack').addEventListener('click', () => { if (A.sfx) A.sfx.play('slide'); send({ type: 'back' }); });
  $('gnNameForm').addEventListener('submit', e => { e.preventDefault(); const v = $('gnNameInput').value.trim(); if (v) send({ type: 'name', name: v }); });
  document.addEventListener('keydown', e => {
    if (!active() || e.target.closest('input, textarea')) return;
    const k = { 1: 'yes', 2: 'prob', 3: 'idk', 4: 'probnot', 5: 'no', y: 'yes', n: 'no' }[e.key.toLowerCase()];
    if (k && data().stage === 'ask') { e.preventDefault(); answer(k); }
  });

  function pose() {
    const d = data();
    const m = d.stage === 'won' ? 'win' : d.stage === 'stumped' || d.stage === 'named' ? 'lose' : d.stage === 'guess' ? 'guess' : Date.now() < thinkUntil ? 'think' : 'ask';
    if (A.genie3d) A.genie3d.mood(m);
  }

  function render() {
    const d = data();
    if (!round()) return;
    const revealed = A.state.phase !== 'playing';
    $('gnStage').hidden = revealed;
    $('gnResults').hidden = !revealed;
    if (revealed) return renderResults(d);
    if (A.genie3d && A.stage3d !== undefined) { const sc = $('gnScene'); if (!sc.querySelector('canvas')) A.genie3d.mount(sc); }
    $('gnScene').classList.toggle('has3d', !!A.genie3d);
    const n = d.n || 0, waiting = A.serverNow && A.serverNow() < (d.startAt || 0);
    $('gnCount').textContent = d.stage === 'ask' ? `Question ${n + 1}` : d.stage === 'guess' ? `After ${n} question${n === 1 ? '' : 's'}` : '';
    $('gnConf').style.width = (d.conf || 0) + '%';
    let bubble = '';
    if (waiting) bubble = 'Think of someone… anyone! A character or a real person. Got them? <b>Don\'t tell me.</b>';
    else if (d.stage === 'ask') bubble = A.escape(d.q || '');
    else if (d.stage === 'guess') bubble = `${d.wrong ? 'Hmm… then it must be…' : 'I see it… you are thinking of…'}<b class="gn-guess">${A.escape(d.guess)}</b>`;
    else if (d.stage === 'won') bubble = `Ha! The genie is never wrong! <b class="gn-guess">${A.escape(d.guess)}</b>`;
    else if (d.stage === 'stumped') bubble = 'Impossible! You have stumped the great genie. <b>Who was it?</b>';
    else if (d.stage === 'named') bubble = d.known ? `<b>${A.escape(d.named)}</b>! I knew them… your answers threw me off!` : `<b>${A.escape(d.named)}</b>? I'll remember that one…`;
    const sig = d.stage + ':' + n + ':' + (d.guess || '') + ':' + waiting;
    if (sig !== lastSig) {
      lastSig = sig;
      $('gnBubble').innerHTML = bubble;
      $('gnBubble').classList.remove('pop'); void $('gnBubble').offsetWidth; $('gnBubble').classList.add('pop');
      if (d.stage === 'guess' && A.sfx) A.sfx.play('pop');
      if (d.stage === 'won' && A.sfx) A.sfx.play('bad');
      if ((d.stage === 'stumped') && A.sfx) A.sfx.play('great');
      $('gnHistory').innerHTML = (d.history || []).slice().reverse().map(h => h.guess
        ? `<li class="g"><span>Was it ${A.escape(h.guess)}?</span><em class="no">No</em></li>`
        : `<li><span>${A.escape(h.q)}</span><em class="${h.a}">${ANS[h.a] || h.a}</em></li>`).join('');
    }
    $('gnAnswers').hidden = d.stage !== 'ask' || waiting;
    $('gnAnswers').classList.toggle('busy', busy);
    $('gnVerdict').hidden = d.stage !== 'guess';
    $('gnNameForm').hidden = d.stage !== 'stumped';
    $('gnBack').hidden = d.stage !== 'ask' || !n || waiting;
    if (d.stage === 'stumped' && document.activeElement !== $('gnNameInput')) setTimeout(() => $('gnNameInput').focus(), 50);
    pose();
  }

  function renderResults(d) {
    if (A.genie3d) A.genie3d.stop();
    const pts = round().points || {};
    const players = A.state.players.filter(p => p.playing);
    const line = d.stage === 'won' ? `<span>The genie got <b>${A.escape(d.guess)}</b></span><span>in ${d.n} question${d.n === 1 ? '' : 's'}${d.wrong ? ` and ${d.wrong + 1} guesses` : ''}</span>`
      : d.stage === 'named' ? `<span class="best">You stumped the genie!</span><span>with <b>${A.escape(d.named)}</b></span>`
        : d.stage === 'stumped' ? '<span class="best">You stumped the genie!</span>' : '<span class="miss">Out of time</span>';
    $('gnResults').innerHTML = A.resultCards(players, pts, () => [line]);
  }

  A.modes.genie = { render, sideStatus: () => `${data().n || 0} asked` };
  setInterval(() => { if (active()) pose(); }, 200);
})();
