// Final Hand: Texas Hold'em for the points you've made. Your two cards come privately from the server
// (an action only you get the answer to); everything else (stacks, the board, moves once they flip,
// the showdown) is public. Everyone moves at the same time in secret, then calls or folds.
// The 3D table is drawn by poker3d.js.
(() => {
  const { $ } = A;
  const P = window.Poker;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'poker';
  const me = () => A.me();
  const canPlay = () => { const m = me(); return active() && m && m.playing; };
  const player = id => A.state.players.find(p => p.id === id);
  const nameOf = id => (id === A.myId() ? 'You' : ((player(id) || {}).name || '?'));
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' }, RANK = r => (r === 'T' ? '10' : r);

  function cardHtml(c, i, opts = {}) {
    if (!c) return `<div class="pk-card back ${opts.empty ? 'empty' : ''}"></div>`;
    const red = c[1] === 'h' || c[1] === 'd';
    return `<div class="pk-card ${red ? 'red' : ''} ${opts.lit ? 'lit' : ''} ${opts.dim ? 'dim' : ''}" style="--d:${(opts.delay ?? i * 0.08)}s">
      <span class="tl">${RANK(c[0])}<i>${SUIT[c[1]]}</i></span><span class="mid">${SUIT[c[1]]}</span><span class="br">${RANK(c[0])}<i>${SUIT[c[1]]}</i></span></div>`;
  }
  const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };

  // Peeking at your cards: press and hold them (or hold the P key)
  const peekOn = e => { if (e) e.preventDefault(); if (!local.peek) { local.peek = true; render(); } };
  const peekOff = () => { if (local.peek) { local.peek = false; render(); } };
  $('pkCards').addEventListener('pointerdown', e => { $('pkCards').setPointerCapture(e.pointerId); peekOn(e); });
  $('pkCards').addEventListener('pointerup', peekOff);
  $('pkCards').addEventListener('pointercancel', peekOff);
  window.addEventListener('keydown', e => { if ((e.key === 'p' || e.key === 'P') && !e.repeat && A.state && A.state.round && A.state.round.mode === 'poker' && !e.target.matches('input')) peekOn(); });
  window.addEventListener('keyup', e => { if (e.key === 'p' || e.key === 'P') peekOff(); });
  window.addEventListener('blur', peekOff);

  // Ask the server for my two cards (once per hand)
  async function fetchHand(h) {
    if (local.fetching === h) return;
    local.fetching = h;
    try { const r = await A.api('act', { type: 'hand', h }); if (r.h === h) { local.cards = r.cards; render(); } } catch {}
    local.fetching = null;
  }

  const left = () => { const d = data(), id = A.myId(); return Math.max(0, ((d.stack || {})[id] || 0) - ((d.put || {})[id] || 0)); };
  function setAmount(v) {
    local.amount = Math.max(0, Math.min(left(), Math.round(v / 5) * 5));
    if (v >= left()) local.amount = left();
    $('pkAmount').textContent = fmt(local.amount);
    $('pkSlider').max = left(); $('pkSlider').value = local.amount;
    $('pkLock').textContent = !local.amount ? 'Check' : local.amount >= left() ? `ALL IN ${fmt(local.amount)}` : `Bet ${fmt(local.amount)}`;
    $('pkLock').classList.toggle('allin', local.amount > 0 && local.amount >= left());
  }
  $('pkSlider').addEventListener('input', () => setAmount(Number($('pkSlider').value)));
  const step = () => Math.max(5, Math.round(left() / 20 / 5) * 5);
  $('pkMinus').onclick = () => setAmount(local.amount - step());
  $('pkPlus').onclick = () => setAmount(local.amount + step());
  document.querySelectorAll('#pkWager .pk-chips button').forEach(b => {
    b.onclick = () => setAmount(b.dataset.p ? (data().pot || 0) * Number(b.dataset.p) : left() * Number(b.dataset.f));
  });
  async function move(body) {
    const d = data();
    if (!canPlay()) return;
    try { await A.api('act', Object.assign({ type: 'bet', h: d.h }, body)); local.moved = `${d.h}:${d.street}:${d.stage}`; render(); } catch (err) { A.toast(err.message); }
  }
  $('pkLock').onclick = () => data().stage === 'bet' && move({ amount: local.amount });
  $('pkFold').onclick = () => data().stage === 'bet' && move({ move: 'fold' });
  $('pkCallBtn').onclick = () => data().stage === 'call' && move({ move: 'call' });
  $('pkCallFold').onclick = () => data().stage === 'call' && move({ move: 'fold' });

  // A big word across the table: ALL IN, SHOWDOWN, who took the pot
  function banner(key, html, kind = '') {
    if (local.banner === key) return;
    local.banner = key;
    const b = $('pkBanner');
    b.className = 'pk-banner'; void b.offsetWidth;
    b.innerHTML = html; b.className = `pk-banner show ${kind}`;
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) local = { key: k, h: -1, cards: null, amount: 0, moved: '' };
    const revealed = A.state.phase !== 'playing';
    $('pkStage').hidden = revealed;
    $('pkResults').hidden = !revealed;
    if (revealed) { if (A.poker3d) A.poker3d.stop(); return renderResults(); }
    if (d.h == null || d.h < 0 || !d.stack) return;
    if (local.h !== d.h) { local.h = d.h; local.cards = null; setAmount(0); }
    if (!local.cards && canPlay()) fetchHand(d.h);
    const now = A.serverNow(), id = A.myId();
    const res = d.stage === 'show' ? d.results[d.h] : null;
    const since = (now - d.stageStart) / 1000;
    const folded = (d.folded || []).includes(id), allIn = (d.allIn || []).includes(id);
    const moveKey = `${d.h}:${d.street}:${d.stage}`;
    const myTurn = canPlay() && !folded && now >= d.stageStart && local.moved !== moveKey && !(d.locked || []).includes(id);
    // The board: during the showdown the rest of it drops one card at a time
    const shownBoard = res ? res.board.slice(0, res.shownBefore + Math.max(0, Math.floor((since - 3.4) / 1.5) + 1)) : d.board || [];
    const runDone = !res || shownBoard.length >= res.board.length;
    $('pkHandNo').textContent = `Hand ${d.h + 1} of ${d.count}${d.h === 1 ? ' · double antes' : ''}`;
    $('pkStreet').textContent = res ? 'Showdown' : d.streetName || '';
    $('pkPot').innerHTML = `Pot <b>${fmt(res ? res.pot : d.pot || 0)}</b>`;
    $('pkBank').textContent = fmt(left());
    // Controls
    if (d.stage === 'bet' && $('pkWager').hidden && myTurn && !allIn) setAmount(0);
    $('pkWager').hidden = !(d.stage === 'bet' && myTurn && !allIn);
    const owe = Math.max(0, (d.price || 0) - ((d.streetPut || {})[id] || 0));
    const mustCall = d.stage === 'call' && (d.toCall || []).includes(id) && myTurn;
    $('pkCall').hidden = !mustCall;
    if (mustCall) {
      const top = Object.entries(d.streetPut || {}).filter(([pid]) => !(d.folded || []).includes(pid)).sort((a, b) => b[1] - a[1])[0];
      const short = owe >= left();
      $('pkCallText').innerHTML = `${A.escape(nameOf(top[0]))} bet <b>${fmt(d.price)}</b>.`;
      $('pkCallBtn').textContent = short ? `Call ALL IN ${fmt(left())}` : `Call ${fmt(owe)}`;
    }
    $('hudTimer').hidden = d.stage === 'show';
    // What's going on
    const waitingOn = d.stage === 'call' ? (d.toCall || []).filter(p => !(d.locked || []).includes(p)).length
      : A.state.players.filter(p => p.playing && !(d.folded || []).includes(p.id) && !(d.allIn || []).includes(p.id) && !(d.locked || []).includes(p.id)).length;
    const acts = d.actions || {};
    const moves = Object.entries(acts).map(([pid, a]) => `${nameOf(pid)}: ${a}`).join(' · ');
    let status = '';
    if (!canPlay()) status = 'Watching this one. You\'ll play from the next show.';
    else if (d.stage === 'bet') {
      if (now < d.stageStart) status = d.street === 0 ? `Dealing… everyone antes ${fmt((d.ante || {})[id] || 0)}` : moves ? `${moves}` : `Here comes ${d.streetName.toLowerCase()}…`;
      else if (folded) status = 'You folded. Watch them fight it out.';
      else if (allIn) status = 'You\'re ALL IN. Nothing to do but pray.';
      else if (myTurn) status = 'Secret move: fold, check, or bet. Nobody sees it until everyone\'s in.';
      else status = `Your move's in. Waiting for ${waitingOn} more…`;
    } else if (d.stage === 'call') {
      if (now < d.stageStart) status = `Moves flip! ${moves}`;
      else if (mustCall) status = `Somebody raised you. Call ${fmt(owe)} more or fold.`;
      else status = `${moves} · Waiting for ${waitingOn} to call or fold…`;
    } else if (res) {
      if (res.uncontested) status = `Everyone else folded. ${nameOf(res.winners[0])} take${res.winners[0] === id ? '' : 's'} the pot!`;
      else if (!runDone) status = 'Cards up! Here comes the rest of the board…';
      else {
        const w = res.winners.map(nameOf);
        status = `${w.join(' & ')} win${w.length === 1 && w[0] !== 'You' ? 's' : ''} with ${(res.top || 'the best hand').toLowerCase()}!`;
      }
      const mine = res.players[id];
      if (mine && runDone && mine.net) status += ` · You ${mine.net > 0 ? 'won' : 'lost'} ${fmt(Math.abs(mine.net))}`;
    }
    if ($('pkStatus').dataset.t !== status) { $('pkStatus').dataset.t = status; $('pkStatus').textContent = status; }
    // Big moments
    if ((d.stage === 'call' || d.stage === 'bet') && d.actionsStreet === d.street - (d.stage === 'bet' ? 1 : 0) && Object.values(acts).some(a => a.startsWith('all in'))) {
      const who = Object.entries(acts).filter(([, a]) => a.startsWith('all in')).map(([pid]) => nameOf(pid));
      banner(`ai${d.h}:${d.actionsStreet}`, `ALL IN<small>${A.escape(who.join(' & '))}</small>`, 'allin');
    }
    if (res && !res.uncontested) banner(`sd${d.h}`, `SHOWDOWN${(d.allIn || []).length ? '<small>All in! Cards up, odds on</small>' : ''}`, 'showdown');
    if (res && runDone && since > (res.uncontested ? 0.5 : 3.6 + (res.board.length - res.shownBefore) * 1.5)) {
      const m = res.players[res.winners[0]];
      banner(`w${d.h}`, `${A.escape(res.winners.map(nameOf).join(' & '))} <small>+${fmt(m ? m.won - m.put : 0)}${res.top && !res.uncontested ? ` · ${A.escape(res.top)}` : ''}</small>`, 'win');
    }
    // My cards and the board
    const cards = local.cards || [];
    const best = res && res.players[id] && res.players[id].best;
    // Your cards stay face down unless you're holding them to peek (or it's the showdown), so nobody
    // looking at your screen, or watching you stream it, can read them
    const peek = local.peek || (d.stage === 'show' && runDone);
    $('pkCards').classList.toggle('peeking', !!local.peek);
    setHtml($('pkCards'), cards.length && peek ? cards.map((c, i) => cardHtml(c, i, { lit: best && runDone && best.includes(c), dim: folded, delay: 0 })).join('') : cardHtml(null) + cardHtml(null));
    setHtml($('pkBoard'), [0, 1, 2, 3, 4].map(i => (shownBoard[i] ? cardHtml(shownBoard[i], i, { delay: 0, lit: best && runDone && best.includes(shownBoard[i]) }) : cardHtml(null, i, { empty: true }))).join(''));
    $('pkMyHand').textContent = folded ? 'Folded' : cards.length && peek ? P.best(cards.concat(shownBoard)).name : cards.length ? '👁 Hold your cards to peek' : '';
    $('pkPotBig').innerHTML = `<small>POT</small><b>${fmt(res ? res.pot : d.pot || 0)}</b>`;
    // The 3D table
    if (A.poker3d) {
      A.poker3d.update($('pkTable'), {
        key: local.key, h: d.h, stage: d.stage, street: d.street, stageStart: d.stageStart, me: A.myId(), board: shownBoard,
        players: A.state.players.filter(p => p.playing).map(p => ({ id: p.id, name: p.id === A.myId() ? 'You' : p.name, color: p.color, look: p.look || p.id,
          stack: Math.max(0, ((d.stack || {})[p.id] || 0) - ((d.put || {})[p.id] || 0)), put: (d.put || {})[p.id] || 0,
          folded: (d.folded || []).includes(p.id), allIn: (d.allIn || []).includes(p.id), locked: (d.locked || []).includes(p.id),
          toCall: (d.toCall || []).includes(p.id), action: acts[p.id] || null })),
        result: res, runDone, pot: res ? res.pot : d.pot,
      });
    }
  }
  setInterval(() => { if (active()) render(); }, 250);

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('pkResults').innerHTML = A.resultCards(players, pts, p => (d.results || []).map((r, i) => {
      const m = r && r.players[p.id];
      if (!m) return '';
      const how = m.folded ? 'folded' : r.uncontested ? (r.winners.includes(p.id) ? 'everyone folded' : '') : m.hand;
      return `<span class="${m.net > 0 ? 'best' : ''}">Hand ${i + 1}: ${m.net ? `${m.net > 0 ? '+' : '−'}${fmt(Math.abs(m.net))}` : 'even'} <small>${A.escape(how || '')}</small></span>`;
    }));
  }

  A.modes.poker = {
    render,
    sideStatus: p => {
      const d = data();
      if ((d.folded || []).includes(p.id)) return '<small>folded</small>';
      if (d.stage === 'bet' || d.stage === 'call') {
        if ((d.allIn || []).includes(p.id)) return 'ALL IN';
        return (d.locked || []).includes(p.id) ? '✓ moved' : d.stage === 'call' && !(d.toCall || []).includes(p.id) ? '' : '<small>thinking…</small>';
      }
      const r = d.results && d.results[d.h], m = r && r.players[p.id];
      return m && m.net ? `${m.net > 0 ? '+' : '−'}${fmt(Math.abs(m.net))}` : '';
    },
  };
})();
