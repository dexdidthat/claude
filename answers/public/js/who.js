// Mini-game: Who Am I? Everyone has a secret card stuck on their head and can see everyone's card but
// their own. Ask yes/no questions (quick ones the game answers, or your own that the others answer),
// rule cards out on the board, then guess who you are. First right scores most.
(() => {
  const { $ } = A;
  const round = () => A.state.round;
  const data = () => (round() && round().data) || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'who';
  const me = () => A.myId();
  const player = id => A.state.players.find(p => p.id === id);
  const nameOf = id => id === me() ? 'You' : (player(id) || {}).name || '?';
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]);
  let local = { key: null };

  // ---------- talking to the server ----------
  async function view() { // everyone's card but mine (and mine once I've got it)
    try { const r = await A.api('act', { type: 'view' }); local.cards = r.cards || {}; render(); } catch {}
  }
  async function askQuick(key) {
    const d = data();
    if (!canAsk()) return;
    try {
      const r = await A.api('act', { type: 'ask', key });
      local.answers[key] = r.answer;
      if (A.sfx) A.sfx.play(r.answer === 'yes' ? 'good' : 'pop');
      render();
    } catch (err) { A.toast(err.message); }
  }
  async function askOwn(text) {
    if (!canAsk() || !text.trim()) return;
    try { await A.api('act', { type: 'ask', text }); $('whoOwnInput').value = ''; if (A.sfx) A.sfx.play('slide'); } catch (err) { A.toast(err.message); }
  }
  async function guess(name) {
    if (!canAsk()) return;
    try {
      const r = await A.api('act', { type: 'guess', name });
      if (r.right) { if (A.sfx) A.sfx.play('great'); local.pick = null; view(); }
      else { if (A.sfx) A.sfx.play('bad'); local.out.add(name); local.pick = null; A.toast(`Not ${name}! Wait a moment before guessing again.`); render(); }
    } catch (err) { A.toast(err.message); }
  }
  async function answer(ask, value) {
    local.answered.add(ask);
    if (A.sfx) A.sfx.play('tap');
    try { await A.api('act', { type: 'answer', ask, value }); } catch {}
    render();
  }
  const canAsk = () => { const d = data(), m = A.me(); return active() && m && m.playing && d.stage === 'play' && !(d.done || {})[me()] && A.serverNow() >= d.startAt; };

  // ---------- controls ----------
  $('whoQs').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b && !b.disabled) askQuick(b.dataset.key); });
  $('whoOwn').addEventListener('submit', e => { e.preventDefault(); askOwn($('whoOwnInput').value); });
  $('whoBoard').addEventListener('click', e => {
    const t = e.target.closest('[data-name]'); if (!t) return;
    const n = t.dataset.name;
    local.pick = local.pick === n ? null : n;
    if (A.sfx) A.sfx.play('tap');
    render();
  });
  $('whoBoard').addEventListener('contextmenu', e => { // right-click: cross it out yourself
    const t = e.target.closest('[data-name]'); if (!t) return;
    e.preventDefault(); const n = t.dataset.name;
    local.out.has(n) ? local.out.delete(n) : local.out.add(n); render();
  });
  $('whoGuess').onclick = () => local.pick && guess(local.pick);
  $('whoCross').onclick = () => { if (!local.pick) return; const n = local.pick; local.out.has(n) ? local.out.delete(n) : local.out.add(n); local.pick = null; render(); };
  $('whoAsk').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) answer(Number(b.dataset.ask), b.dataset.v); });

  // A card is ruled out if one of my quick answers says so (or I crossed it out)
  const ruledOut = (d, name) => {
    if (local.out.has(name)) return true;
    const tags = (d.facts || {})[name] || [];
    return Object.entries(local.answers).some(([k, a]) => (a === 'yes') !== tags.includes(k));
  };

  // ---------- screens ----------
  function render() {
    const d = data();
    if (!round()) return;
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) { local = { key: k, cards: {}, answers: {}, out: new Set(), answered: new Set(), pick: null, viewed: '' }; }
    const revealed = A.state.phase !== 'playing';
    $('whoStage').hidden = revealed;
    $('whoResults').hidden = !revealed;
    if (revealed) return renderResults(d);
    if (!d.category) return;
    // Ask the server for the cards when the game starts and whenever someone gets theirs
    const sig = d.stage + ':' + Object.keys(d.done || {}).join(',');
    if (local.viewed !== sig) { local.viewed = sig; view(); }
    // My answers from the feed (so a refresh doesn't lose them)
    for (const f of d.feed || []) if (f.who === me() && f.kind === 'quick') local.answers[f.key] = f.a;
    const done = d.done || {}, mineDone = done[me()], showing = d.stage === 'show';
    const cards = d.cards || local.cards || {};

    $('whoCat').innerHTML = `<span>${d.category.emoji}</span> ${A.escape(d.category.name)}`;
    $('whoHint').textContent = d.solo ? 'Ask questions to rule cards out, then guess. The fewer questions, the more points.'
      : 'Everyone can see who you are but you. Ask, rule them out, then guess!';

    // The heads: everyone's card on a sticky note over their head; yours is ???
    const ps = A.state.players.filter(p => p.playing);
    $('whoHeads').innerHTML = ps.map(p => {
      const mine = p.id === me(), dn = done[p.id], card = cards[p.id];
      const note = mine && !dn && !showing ? '???' : card ? A.escape(card) : '…';
      const status = dn ? `<em class="got">✓ ${ordinal(dn.place)}${d.solo ? '' : ''}</em>` : (d.locked || {})[p.id] ? '<em class="wait">❌ wrong</em>' : `<em>${(d.asked || {})[p.id] || 0} asked</em>`;
      return `<div class="who-head ${mine ? 'me' : ''} ${dn ? 'got' : ''}" style="--c:${p.color}">
        <div class="who-note ${mine && !dn && !showing ? 'secret' : ''}">${note}</div>
        ${A.avatar(p)}<b>${A.escape(nameOf(p.id))}</b>${status}</div>`;
    }).join('');

    // The board
    const playing = d.stage === 'play';
    $('whoBoard').innerHTML = d.board.map(n => {
      const out = !mineDone && ruledOut(d, n), mineCard = cards[me()] === n && (mineDone || showing);
      const taken = Object.entries(cards).filter(([id, c]) => c === n && id !== me()).map(([id]) => player(id)).filter(Boolean);
      return `<button type="button" class="who-tile ${out ? 'out' : ''} ${local.pick === n ? 'pick' : ''} ${mineCard ? 'mine' : ''}" data-name="${A.escape(n)}">
        <span>${A.escape(n)}</span>${taken.map(p => `<i style="--c:${p.color}" title="${A.escape(p.name)}"></i>`).join('')}</button>`;
    }).join('');
    const left = d.board.filter(n => !ruledOut(d, n)).length;
    $('whoGuessBar').hidden = !playing || !!mineDone;
    $('whoPick').innerHTML = local.pick ? `Is it <b>${A.escape(local.pick)}</b>?` : `${left} left · tap a card to guess`;
    $('whoGuess').disabled = !local.pick || ((d.locked || {})[me()] || 0) > A.serverNow();
    $('whoCross').hidden = !local.pick;
    $('whoCross').textContent = local.pick && local.out.has(local.pick) ? 'Bring back' : 'Cross out';

    // Quick questions: asked ones show their answer
    $('whoQs').innerHTML = d.category.questions.map(q => {
      const a = local.answers[q.key];
      return `<button type="button" class="who-q ${a ? 'a-' + a : ''}" data-key="${q.key}" ${a || !canAsk() ? 'disabled' : ''}>${A.escape(q.text)}${a ? `<b>${a === 'yes' ? 'YES' : 'NO'}</b>` : ''}</button>`;
    }).join('');
    $('whoOwn').hidden = d.solo;
    $('whoOwnInput').disabled = !canAsk();
    $('whoAsked').textContent = d.solo ? `${(d.asked || {})[me()] || 0} questions asked · first 3 are free, then each costs 60` : `You've asked ${(d.asked || {})[me()] || 0}`;

    // The feed: everyone's questions and guesses
    $('whoFeed').innerHTML = (d.feed || []).slice().reverse().map(f => {
      const p = player(f.who) || { color: '#888' };
      const who = `<b style="color:${p.color}">${A.escape(nameOf(f.who))}</b>`;
      if (f.kind === 'guess') return `<li class="${f.right ? 'right' : 'wrong'}">${who} ${f.right ? 'got it! 🎉' : `guessed ${A.escape(f.guess)} ❌`}</li>`;
      const tag = f.a === 'yes' ? '<em class="y">YES</em>' : f.a === 'no' ? '<em class="n">NO</em>' : f.a === 'kinda' ? '<em class="k">SORT OF</em>' : f.a === 'split' ? '<em class="k">SPLIT</em>' : '<em class="k">NO ANSWER</em>';
      const votes = f.tally ? ` <small>${f.tally.yes}✓ ${f.tally.no}✗${f.tally.kinda ? ` ${f.tally.kinda}~` : ''}</small>` : '';
      return `<li>${who}: ${A.escape(f.q)} ${tag}${votes}</li>`;
    }).join('') || '<li class="empty">Questions show up here.</li>';
    // My own question still waiting for answers
    const myOpen = (d.asks || []).filter(a => a.from === me());
    $('whoWaiting').hidden = !myOpen.length;
    if (myOpen.length) $('whoWaiting').textContent = `Waiting for answers to “${myOpen[0].text}” (${myOpen[0].answered.length} in)`;

    // Someone else's question for me to answer: I can see their card
    const ask = (d.asks || []).find(a => a.from !== me() && !a.answered.includes(me()) && !local.answered.has(a.id));
    $('whoAsk').hidden = !ask;
    if (ask && local.popup !== ask.id) {
      local.popup = ask.id;
      const p = player(ask.from) || {};
      $('whoAsk').innerHTML = `<div class="who-ask-q"><b style="color:${p.color}">${A.escape(p.name || '?')}</b> asks: “${A.escape(ask.text)}”</div>
        <div class="who-ask-card">They're <b>${A.escape(cards[ask.from] || '…')}</b></div>
        <div class="who-ask-btns"><button type="button" class="btn y" data-ask="${ask.id}" data-v="yes">Yes</button><button type="button" class="btn n" data-ask="${ask.id}" data-v="no">No</button><button type="button" class="btn k" data-ask="${ask.id}" data-v="kinda">Sort of</button></div>`;
      if (A.sfx) A.sfx.play('pop');
    }

    // Messages
    let msg = '';
    if (A.serverNow() < d.startAt) { msg = 'Getting your card…'; clearTimeout(local.startTimer); local.startTimer = setTimeout(render, d.startAt - A.serverNow() + 60); }
    else if (showing) msg = mineDone ? `You were ${cards[me()]}! Got it ${ordinal(mineDone.place)}.` : `Time's up! You were ${cards[me()] || '…'}.`;
    else if (mineDone) msg = d.solo ? `You got it: ${cards[me()]}!` : `You got it: ${cards[me()]}! Help the others by answering their questions.`;
    $('whoMsg').textContent = msg;
  }

  function renderResults(d) {
    const pts = round().points || {}, done = d.done || {}, cards = d.cards || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('whoResults').innerHTML = A.resultCards(players, pts, p => {
      const dn = done[p.id];
      return [`<span>Was <b>${A.escape(cards[p.id] || '?')}</b></span>`,
        dn ? `<span class="best">Got it ${ordinal(dn.place)} · ${dn.questions} question${dn.questions === 1 ? '' : 's'}${dn.wrong ? ` · ${dn.wrong} wrong` : ''}</span>` : '<span class="miss">Never got it</span>'];
    });
  }

  A.modes.who = {
    render,
    sideStatus: p => { const dn = (data().done || {})[p.id]; return dn ? `✓ ${ordinal(dn.place)}` : `${(data().asked || {})[p.id] || 0} asked`; },
  };
  // the round clock ticks: keep the guess button's lockout fresh
  setInterval(() => { if (active()) { const d = data(); if (((d.locked || {})[me()] || 0) > 0) render(); } }, 1000);
})();
