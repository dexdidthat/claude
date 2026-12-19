// Mini-game: Who Am I? Everyone sits around a table with a card stuck to their forehead and can see
// everyone's card but their own. All you know is the category. Ask yes/no questions (quick ones the game
// answers, or your own that the others answer), then type who you think you are. First right scores most.
// The table itself is drawn by who3d.js; without 3D, a row of sticky notes stands in.
(() => {
  const { $ } = A;
  const round = () => A.state.round;
  const data = () => (round() && round().data) || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'who';
  const me = () => A.myId();
  const player = id => A.state.players.find(p => p.id === id);
  const nameOf = id => id === me() ? 'You' : (player(id) || {}).name || '?';
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]);
  // "Are they from Nintendo?" reads better out of someone's mouth as "Am I from Nintendo?"
  const firstPerson = q => q.replace(/^Are they\b/, 'Am I').replace(/^Is it\b/, 'Am I').replace(/^Do they\b/, 'Do I').replace(/^Did they\b/, 'Did I').replace(/^Were they\b/, 'Was I').replace(/^Have they\b/, 'Have I').replace(/^Does it\b/, 'Do I').replace(/^Can it\b/, 'Can I').replace(/^Is there\b/, 'Is there').replace(/\btheir\b/g, 'my').replace(/\bits\b/g, 'my');
  let local = { key: null };
  // Only touch the page when something changed (it redraws every 0.7 s, and rebuilding buttons mid-click loses the click)
  const put = (id, html) => { const el = $(id); if (el._h !== html) { el.innerHTML = html; el._h = html; } };

  // ---------- talking to the server ----------
  async function view() { // everyone's card but mine (and mine once I've got it)
    try { const r = await A.api('act', { type: 'view' }); local.cards = r.cards || {}; render(); } catch {}
  }
  async function askQuick(key) {
    if (!canAsk()) return;
    try { const r = await A.api('act', { type: 'ask', key }); if (A.sfx) A.sfx.play(r.answer === 'yes' ? 'good' : 'pop'); render(); }
    catch (err) { A.toast(err.message); }
  }
  async function askOwn(text) {
    if (!canAsk() || !text.trim()) return;
    try { await A.api('act', { type: 'ask', text }); $('whoOwnInput').value = ''; if (A.sfx) A.sfx.play('slide'); } catch (err) { A.toast(err.message); }
  }
  async function guess(name) {
    if (!canAsk() || !name.trim()) return;
    const d = data();
    if (d.turnOrder && d.turn !== me()) return setNote('Wait for your turn to guess.', 'bad');
    try {
      const r = await A.api('act', { type: 'guess', name });
      $('whoGuessInput').value = '';
      if (r.right) { if (A.sfx) A.sfx.play('great'); view(); }
      else { if (A.sfx) A.sfx.play('bad'); setNote(data().turnOrder ? `Nope, you're not ${name.trim()}. That was your turn.` : `Nope, you're not ${name.trim()}. Wait a moment before guessing again.`, 'bad'); }
    } catch (err) { setNote(err.message, 'bad'); }
  }
  async function answer(ask, value) {
    local.answered.add(ask);
    if (A.sfx) A.sfx.play('tap');
    try { await A.api('act', { type: 'answer', ask, value }); } catch {}
    render();
  }
  const canAsk = () => { const d = data(), m = A.me(); return active() && m && m.playing && d.stage === 'play' && !(d.done || {})[me()] && A.serverNow() >= d.startAt && (!d.turnOrder || d.turn === me()); };
  function setNote(text, kind) { local.note = { text, kind, until: Date.now() + 4500 }; render(); }

  // ---------- controls ----------
  $('whoQs').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b && !b.disabled) askQuick(b.dataset.key); });
  $('whoOwn').addEventListener('submit', e => { e.preventDefault(); askOwn($('whoOwnInput').value); });
  $('whoGuessForm').addEventListener('submit', e => { e.preventDefault(); guess($('whoGuessInput').value); });
  async function endTurn() {
    const d = data();
    try { await A.api('act', { type: 'endTurn', turnNo: d.turnNo }); if (A.sfx) A.sfx.play('slide'); } catch (err) { A.toast(err.message); }
  }
  $('whoEndTurn').addEventListener('click', endTurn);
  $('whoAsk').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) answer(Number(b.dataset.ask), b.dataset.v); });

  // What each player at the table is doing right now: a speech bubble for a fresh question or guess,
  // cheering once they've got it, a slump just after a wrong guess
  function statusFor(d) {
    const now = A.serverNow(), out = {}, done = d.done || {};
    for (const p of A.state.players) out[p.id] = { got: !!done[p.id], place: done[p.id] ? ordinal(done[p.id].place) : '', asked: (d.asked || {})[p.id] || 0, tag: done[p.id] ? `✓ got it ${ordinal(done[p.id].place)}` : d.turnOrder ? `${(d.turns || {})[p.id] || 0} turns` : `${(d.asked || {})[p.id] || 0} asked` };
    const feed = d.feed || [];
    for (const f of feed) {
      const st = out[f.who]; if (!st) continue;
      if (f.kind === 'guess') { if (f.right) st.gotAt = f.at; else st.wrongAt = f.at; } // (for the table: confetti, a shake)
      const age = now - f.at;
      if (age < 4000) st.speaking = true;
      if (age > 6500) continue;
      st.hop = f.at;
      if (f.kind === 'guess') {
        st.bubble = f.right ? `Am I <b>${A.escape(f.guess)}</b>? 🎉 YES!` : `Am I <b>${A.escape(f.guess)}</b>? ❌`;
        st.bubbleKind = f.right ? 'right' : 'wrong';
        if (!f.right && age < 2600) st.slump = true;
      } else {
        const ans = f.a === 'yes' ? '<em class="y">YES</em>' : f.a === 'no' ? '<em class="n">NO</em>' : f.a === 'kinda' ? '<em class="k">SORT OF</em>' : f.a === 'split' ? '<em class="k">SPLIT</em>' : '<em class="k">?</em>';
        st.bubble = `${A.escape(f.kind === 'quick' ? firstPerson(f.q) : f.q)} ${ans}${f.tally ? ` <small>${f.tally.yes}✓ ${f.tally.no}✗</small>` : ''}`;
        st.bubbleKind = 'q';
      }
    }
    // Taking turns out loud: whoever's up gets a mic bubble (unless they've just guessed)
    if (d.turnOrder && d.turn && out[d.turn]) {
      const st = out[d.turn];
      st.speaking = true; st.turn = true;
      if (!st.bubble && d.turn !== me()) { st.bubble = `🎤 <b>${A.escape(nameOf(d.turn))}</b>'s turn`; st.bubbleKind = 'turn'; st.hop = 'turn' + d.turnNo; }
      st.tag = '🎤 their turn';
    }
    // Open questions players asked each other: the asker's bubble waits, and whoever's answered raises a hand
    for (const a of d.asks || []) {
      const st = out[a.from]; if (st) { st.bubble = `${A.escape(a.text)} <span class="dots">…</span>`; st.bubbleKind = 'q open'; st.hop = 'ask' + a.id; st.speaking = true; }
      for (const id of a.answered) if (out[id] && !out[id].bubble) { out[id].bubble = '✋'; out[id].bubbleKind = 'hand'; }
    }
    return out;
  }

  // ---------- screens ----------
  function render() {
    const d = data();
    if (!round()) return;
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) { local = { key: k, cards: {}, answered: new Set(), viewed: '', note: null }; }
    const revealed = A.state.phase !== 'playing';
    $('whoStage').hidden = revealed;
    $('whoResults').hidden = !revealed;
    if (revealed) { if (A.who3d) A.who3d.stop(); return renderResults(d); }
    if (!d.category) return;
    // Ask the server for the cards when the game starts and whenever someone gets theirs
    const sig = d.stage + ':' + Object.keys(d.done || {}).join(',');
    if (local.viewed !== sig) { local.viewed = sig; view(); }
    const done = d.done || {}, mineDone = done[me()], showing = d.stage === 'show';
    const cards = d.cards || local.cards || {};
    const ps = A.state.players.filter(p => p.playing);

    put('whoCat', `<span>${d.category.emoji}</span> ${A.escape(d.category.name)}`);
    // The table (or, without 3D, a row of sticky notes)
    const status = statusFor(d);
    const has3d = !!(A.who3d && A.stage3d);
    $('whoHeads').hidden = has3d;
    const turns = !!d.turnOrder;
    $('whoStage').classList.toggle('turns', turns);
    if (has3d) A.who3d.update($('whoTable'), { players: ps, me: me(), cards, category: d.category, status, over: showing, startAt: d.startAt, deadline: round().deadline || 0, wide: turns, turn: d.turn });
    else put('whoHeads', ps.map(p => {
      const mine = p.id === me(), dn = done[p.id], card = cards[p.id], st = status[p.id] || {};
      const note = mine && !dn && !showing ? '???' : card ? A.escape(card) : '…';
      return `<div class="who-head ${mine ? 'me' : ''} ${dn ? 'got' : ''}" style="--c:${p.color}">
        ${st.bubble ? `<div class="w3-bubble ${st.bubbleKind || ''}">${st.bubble}</div>` : ''}
        <div class="who-note ${mine && !dn && !showing ? 'secret' : ''}">${note}</div>${A.avatar(p)}<b>${A.escape(nameOf(p.id))}</b><em>${st.tag || ''}</em></div>`;
    }).join(''));

    // What I know so far: my answers, in my own words
    const mine = (d.feed || []).filter(f => f.who === me() && f.kind !== 'guess');
    put('whoKnow', mine.length ? mine.map(f => `<li class="${f.a === 'yes' ? 'y' : f.a === 'no' ? 'n' : 'k'}"><b>${f.a === 'yes' ? '✓' : f.a === 'no' ? '✗' : '~'}</b> ${A.escape(f.kind === 'quick' ? firstPerson(f.q) : f.q)}</li>`).join('')
      : `<li class="empty">${d.solo ? 'Ask a question to start working out who you are.' : 'Nothing yet. Ask the table!'}</li>`);
    // Quick questions not asked yet
    const asked = new Set(mine.filter(f => f.kind === 'quick').map(f => f.key));
    put('whoQs', d.category.questions.filter(q => !asked.has(q.key)).map(q => `<button type="button" class="who-q" data-key="${q.key}" ${canAsk() ? '' : 'disabled'}>${A.escape(firstPerson(q.text))}</button>`).join(''));
    $('whoOwn').hidden = d.solo;
    $('whoOwnInput').disabled = !canAsk();
    const quick = d.category.questions.length > 0, waitTurn = turns && d.turn !== me() && !mineDone && !showing;
    $('whoAskHead').textContent = quick ? 'Ask a quick question' : 'Ask the table';
    $('whoOwnInput').placeholder = waitTurn ? 'Wait for your turn…' : quick ? 'Or ask the table your own…' : 'Type a yes/no question…';
    // Turns: a big banner for whoever's up, End turn for them (or the host), and guessing only on your turn
    const started = A.serverNow() >= d.startAt, myTurn = turns && d.turn === me();
    $('whoTurn').hidden = !turns || showing || !started || !d.turn;
    $('whoTurnBar').hidden = $('whoTurn').hidden || !(myTurn || A.isHost());
    if (turns && d.turn) {
      const tp = player(d.turn) || {};
      put('whoTurnName', myTurn ? '🎤 YOUR TURN' : `🎤 ${A.escape(tp.name || '?')}'s turn`);
      $('whoTurn').style.setProperty('--c', tp.color || '#ff9f43');
      $('whoTurnHint').textContent = myTurn ? 'Ask one yes/no question, out loud or in the chat. Then guess (uses your turn) or press End turn.' : `They ask, everyone answers. Turn ${d.turnNo}`;
      $('whoEndTurn').textContent = myTurn ? 'End turn ⏭' : `End ${tp.name || 'their'} turn ⏭`;
      $('whoTurnBar').classList.toggle('mine', myTurn);
    }
    $('whoGuessForm').hidden = !!mineDone || showing || (turns && !myTurn);
    if (turns) $('whoGuessForm').querySelector('span').textContent = 'Uses your turn: I\'m…';
    $('whoGuessInput').disabled = !canAsk() || ((d.locked || {})[me()] || 0) > A.serverNow();
    $('whoAsked').textContent = d.solo ? `${(d.asked || {})[me()] || 0} asked · 5 free, then −50 each` : `${(d.asked || {})[me()] || 0} asked`;

    // The feed: everyone's questions and guesses
    put('whoFeed', (d.feed || []).slice().reverse().map(f => {
      const p = player(f.who) || { color: '#888' };
      const who = `<b style="color:${p.color}">${A.escape(nameOf(f.who))}</b>`;
      if (f.kind === 'guess') return `<li class="${f.right ? 'right' : 'wrong'}">${who} ${f.right ? 'got it! 🎉' : `guessed ${A.escape(f.guess)} ❌`}</li>`;
      const tag = f.a === 'yes' ? '<em class="y">YES</em>' : f.a === 'no' ? '<em class="n">NO</em>' : f.a === 'kinda' ? '<em class="k">SORT OF</em>' : f.a === 'split' ? '<em class="k">SPLIT</em>' : '<em class="k">NO ANSWER</em>';
      const votes = f.tally ? ` <small>${f.tally.yes}✓ ${f.tally.no}✗${f.tally.kinda ? ` ${f.tally.kinda}~` : ''}</small>` : '';
      return `<li>${who}: ${A.escape(f.kind === 'quick' ? firstPerson(f.q) : f.q)} ${tag}${votes}</li>`;
    }).join('') || '<li class="empty">Everyone\'s questions show up here.</li>');
    const myOpen = (d.asks || []).filter(a => a.from === me());
    $('whoWaiting').hidden = !myOpen.length;
    if (myOpen.length) $('whoWaiting').textContent = `Waiting for the table to answer “${myOpen[0].text}” (${myOpen[0].answered.length} in)…`;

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

    // The message over the table
    let msg = '', kind = '';
    if (A.serverNow() < d.startAt) { msg = 'Dealing the cards…'; clearTimeout(local.startTimer); local.startTimer = setTimeout(render, d.startAt - A.serverNow() + 60); }
    else if (showing) { msg = mineDone ? `You were ${cards[me()]}! Got it ${ordinal(mineDone.place)}.` : `Time's up! You were ${cards[me()] || '…'}.`; kind = mineDone ? 'good' : 'bad'; }
    else if (mineDone) { msg = d.solo ? `🎉 You got it: ${cards[me()]}!` : `🎉 You got it: ${cards[me()]}! Answer the others' questions while they work it out.`; kind = 'good'; }
    else if (local.note && local.note.until > Date.now()) { msg = local.note.text; kind = local.note.kind; }
    else msg = d.solo ? 'Who\'s on your head? Ask questions, then type your guess.' : turns ? 'Everyone can see your card but you. Take turns asking, out loud or in the chat.' : 'Everyone can see your card but you. Ask the table, then guess!';
    $('whoMsg').textContent = msg;
    $('whoMsg').className = 'who-msg ' + kind;
  }

  function renderResults(d) {
    const pts = round().points || {}, done = d.done || {}, cards = d.cards || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    put('whoResults', A.resultCards(players, pts, p => {
      const dn = done[p.id];
      return [`<span>Was <b>${A.escape(cards[p.id] || '?')}</b></span>`,
        dn ? `<span class="best">Got it ${ordinal(dn.place)} · ${dn.questions} ${d.turnOrder ? 'turn' : 'question'}${dn.questions === 1 ? '' : 's'}${dn.wrong ? ` · ${dn.wrong} wrong` : ''}</span>` : '<span class="miss">Never got it</span>'];
    }));
  }

  A.modes.who = {
    render,
    sideStatus: p => { const d = data(), dn = (d.done || {})[p.id]; return dn ? `✓ ${ordinal(dn.place)}` : d.turnOrder ? (d.turn === p.id ? '🎤 up now' : `${(d.turns || {})[p.id] || 0} turns`) : `${(d.asked || {})[p.id] || 0} asked`; },
  };
  // Bubbles fade and lockouts end with time, so refresh now and then
  setInterval(() => { if (active() && local.key) render(); }, 700);
})();
