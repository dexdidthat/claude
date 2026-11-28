// Final Hand: five-card draw for the points you've made. Your cards come privately from the server
// (an action only you get the answer to); everything else (stacks, wagers once they're in, the
// showdown) is public. The 3D table is drawn by poker3d.js.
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
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' }, RANK = r => (r === 'T' ? '10' : r);

  function cardHtml(c, i, opts = {}) {
    if (!c) return '<div class="pk-card back"></div>';
    const red = c[1] === 'h' || c[1] === 'd';
    return `<button type="button" class="pk-card ${red ? 'red' : ''} ${opts.out ? 'out' : ''} ${opts.fresh ? 'fresh' : ''}" data-i="${i}" ${opts.clickable ? '' : 'disabled'} style="--d:${i * 0.08}s">
      <span class="tl">${RANK(c[0])}<i>${SUIT[c[1]]}</i></span><span class="mid">${SUIT[c[1]]}</span><span class="br">${RANK(c[0])}<i>${SUIT[c[1]]}</i></span>${opts.out ? '<em>SWAP</em>' : ''}</button>`;
  }

  // Ask the server for my cards (once per hand, and again after drawing)
  async function fetchHand(h) {
    if (local.fetching === h) return;
    local.fetching = h;
    try { const r = await A.api('act', { type: 'hand', h }); if (r.h === h) { local.cards = r.cards; local.fresh = []; renderMe(); } } catch {}
    local.fetching = null;
  }

  const limit = () => { const d = data(), bank = (d.bank || {})[A.myId()] || 0; return Math.max(bank, d.floor || 100); };
  function setAmount(v) {
    local.amount = Math.max(0, Math.min(limit(), Math.round(v / 5) * 5));
    $('pkAmount').textContent = fmt(local.amount);
    $('pkSlider').max = limit(); $('pkSlider').value = local.amount;
    $('pkLock').textContent = local.amount ? `Bet ${fmt(local.amount)}` : 'Check (bet nothing)';
  }
  $('pkSlider').addEventListener('input', () => setAmount(Number($('pkSlider').value)));
  $('pkMinus').onclick = () => setAmount(local.amount - Math.max(5, Math.round(limit() / 20 / 5) * 5));
  $('pkPlus').onclick = () => setAmount(local.amount + Math.max(5, Math.round(limit() / 20 / 5) * 5));
  document.querySelectorAll('#pkWager .pk-chips button').forEach(b => { b.onclick = () => setAmount(limit() * Number(b.dataset.f)); });
  $('pkLock').onclick = async () => {
    const d = data();
    if (!canPlay() || d.stage !== 'wager') return;
    try { await A.api('act', { type: 'wager', h: d.h, amount: local.amount }); local.wagered = d.h; render(); } catch (err) { A.toast(err.message); }
  };
  $('pkCards').addEventListener('click', e => {
    const b = e.target.closest('.pk-card'); const d = data();
    if (!b || d.stage !== 'draw' || local.drew === d.h || !canPlay()) return;
    const i = Number(b.dataset.i), set = local.discard;
    if (set.has(i)) set.delete(i); else if (set.size < (d.maxDiscard || 3)) set.add(i); else A.toast(`You can swap up to ${d.maxDiscard || 3} cards`);
    renderMe();
  });
  $('pkSwap').onclick = async () => {
    const d = data();
    if (!canPlay() || d.stage !== 'draw' || local.drew === d.h) return;
    const discard = [...local.discard];
    try {
      const r = await A.api('act', { type: 'draw', h: d.h, discard });
      local.drew = d.h; local.fresh = discard; local.cards = r.cards || local.cards; local.discard = new Set();
      renderMe(); render();
    } catch (err) { A.toast(err.message); }
  };

  function renderMe() {
    const d = data(), cards = local.cards || [];
    const drawing = d.stage === 'draw' && local.drew !== d.h && canPlay();
    const html = cards.length ? cards.map((c, i) => cardHtml(c, i, { clickable: drawing, out: drawing && local.discard.has(i), fresh: (local.fresh || []).includes(i) })).join('') : Array.from({ length: 5 }, () => cardHtml(null)).join('');
    // Only touch the cards when something changed, so clicks land and the deal animation plays once
    if ($('pkCards').dataset.html !== html) {
      const firstShow = !$('pkCards').dataset.html || !cards.length || $('pkCards').dataset.cards !== cards.join();
      $('pkCards').dataset.html = html; $('pkCards').dataset.cards = cards.join();
      $('pkCards').innerHTML = html;
      $('pkCards').classList.toggle('settled', !firstShow);
    }
    $('pkMyHand').textContent = cards.length === 5 ? P.evaluate(cards).name : '';
    const n = local.discard ? local.discard.size : 0;
    $('pkSwap').textContent = n ? `Swap ${n} card${n > 1 ? 's' : ''}` : 'Keep all 5';
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) { local = { key: k, h: -1, cards: null, discard: new Set(), amount: 0, wagered: -1, drew: -1 }; }
    const revealed = A.state.phase !== 'playing';
    $('pkStage').hidden = revealed;
    $('pkResults').hidden = !revealed;
    if (revealed) { if (A.poker3d) A.poker3d.stop(); return renderResults(); }
    if (d.h == null || d.h < 0) return;
    if (local.h !== d.h) { local.h = d.h; local.cards = null; local.discard = new Set(); local.fresh = []; setAmount(0); }
    if (!local.cards && canPlay()) fetchHand(d.h);
    const res = d.stage === 'show' ? d.results[d.h] : null;
    $('pkHandNo').textContent = d.count > 1 ? `Hand ${d.h + 1} of ${d.count}` : 'One hand. Make it count.';
    $('pkPot').innerHTML = d.pot != null ? `Pot <b>${fmt(d.pot)}</b>` : 'Wagers are secret';
    const myBank = (d.bank || {})[A.myId()] || 0;
    $('pkBank').innerHTML = fmt(myBank) + (myBank < (d.floor || 100) ? `<em>House covers you up to ${d.floor || 100}</em>` : '');
    const wagering = d.stage === 'wager' && canPlay() && local.wagered !== d.h;
    $('pkWager').hidden = !wagering;
    $('pkDraw').hidden = !(d.stage === 'draw' && canPlay() && local.drew !== d.h);
    $('hudTimer').hidden = d.stage === 'show';
    // What's going on
    const waitingOn = A.state.players.filter(p => p.playing && !(d.locked || []).includes(p.id)).length;
    let status = '';
    if (!canPlay()) status = 'Watching this one. You\'ll play from the next show.';
    else if (d.stage === 'wager') status = A.serverNow() < d.stageStart ? 'Dealing…' : wagering ? 'Look at your cards and bet some of your points. Nobody sees your bet until everyone\'s in.' : `Bet's in. Waiting for ${waitingOn} more…`;
    else if (d.stage === 'draw') status = A.serverNow() < d.stageStart ? 'Bets are in! Chips to the pot…' : local.drew !== d.h ? `Tap up to ${d.maxDiscard} cards to swap, or keep them all.` : `Waiting for ${waitingOn} more to draw…`;
    else if (res) {
      const w = res.winners.map(id => (id === A.myId() ? 'You' : (player(id) || {}).name)).filter(Boolean);
      const top = res.winners[0] && res.players[res.winners[0]];
      status = res.pot ? `${w.join(' & ')} take${w.length === 1 && w[0] !== 'You' ? 's' : ''} the pot with ${top ? top.hand.toLowerCase() : 'the best hand'}!` : 'Nobody bet. On to the next hand.';
      const mine = res.players[A.myId()];
      if (mine && mine.wager) status += ` · You ${mine.net >= 0 ? 'won' : 'lost'} ${fmt(Math.abs(mine.net))}`;
    }
    if ($('pkStatus').dataset.t !== status) { $('pkStatus').dataset.t = status; $('pkStatus').textContent = status; }
    renderMe();
    // The 3D table
    if (A.poker3d) {
      A.poker3d.update($('pkTable'), {
        key: local.key, h: d.h, stage: d.stage, stageStart: d.stageStart, me: A.myId(),
        players: A.state.players.filter(p => p.playing).map(p => ({ id: p.id, name: p.id === A.myId() ? 'You' : p.name, color: p.color, look: p.look || p.id,
          bank: (d.bank || {})[p.id] || 0, locked: (d.locked || []).includes(p.id), wager: d.wagers ? d.wagers[p.id] || 0 : null, swapped: d.swapped ? d.swapped[p.id] : null })),
        result: res, pot: d.pot,
      });
    }
  }
  setInterval(() => { if (active()) render(); }, 300);

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('pkResults').innerHTML = A.resultCards(players, pts, p => (d.results || []).map((r, i) => {
      const m = r && r.players[p.id];
      if (!m) return '';
      return `<span class="${m.net > 0 ? 'best' : ''}">Hand ${i + 1}: ${m.wager ? `${m.net >= 0 ? '+' : '−'}${fmt(Math.abs(m.net))}` : 'checked'} <small>${A.escape(m.hand)}</small></span>`;
    }));
  }

  A.modes.poker = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'wager') return (d.locked || []).includes(p.id) ? '✓ bet in' : '<small>thinking…</small>';
      if (d.stage === 'draw') return (d.locked || []).includes(p.id) ? `drew ${d.swapped && d.swapped[p.id] != null ? d.swapped[p.id] : ''}` : '<small>drawing…</small>';
      const r = d.results && d.results[d.h], m = r && r.players[p.id];
      return m && m.wager ? `${m.net >= 0 ? '+' : '−'}${fmt(Math.abs(m.net))}` : '';
    },
  };
})();
