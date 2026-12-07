// Mini-game: Going Once. A real car that sold at auction slides in; everyone bids what they think
// it went for (a slider that clicks through the money, a notch at a time). Then the hammer price rolls
// up digit by digit, the gavel comes down (SOLD!) and everyone's bid lines up against it.
(() => {
  const { $ } = A;
  const round = () => A.state.round;
  const data = () => (round() && round().data) || {};
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'gavel';
  const canPlay = () => { const m = A.me(); return active() && m && m.playing; };
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? (p.id === A.myId() ? 'You' : p.name) : '?'; };
  const url = f => new URL(f, document.baseURI).href; // works on the practice page too
  let local = { key: null };

  // ---------- money ----------
  const money = v => '$' + Math.round(v).toLocaleString('en-US');
  const short = v => v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.0+$/, '')}M` : `$${Math.round(v / 1e3)}K`;
  // The slider runs on a log scale and snaps to round numbers, so every notch is a sensible bid
  const NICE = [1, 1.1, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 1.8, 2, 2.2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5];
  const nice = v => { const e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e; return NICE.reduce((b, n) => (Math.abs(n - m) < Math.abs(b - m) ? n : b), 10) * e; };
  const posToVal = p => { const d = data(); return nice(d.lo * Math.pow(d.hi / d.lo, p / 1000)); };
  const valToPos = v => { const d = data(); return Math.round(1000 * Math.log(v / d.lo) / Math.log(d.hi / d.lo)); };

  // ---------- bidding ----------
  const slider = $('gvSlider');
  function setBid(v, sound) {
    const before = local.bid;
    local.bid = v;
    slider.value = valToPos(v);
    $('gvAmount').textContent = money(v);
    slider.style.setProperty('--p', (slider.value / 10) + '%');
    if (sound && before !== v && A.sfx) A.sfx.play('tick', 0.012);
  }
  slider.addEventListener('input', () => { local.touched = true; setBid(posToVal(Number(slider.value)), true); });
  document.querySelector('#mode-gavel .gv-nudge').addEventListener('click', e => {
    const b = e.target.closest('[data-nudge]'); if (!b) return;
    local.touched = true;
    // one notch of the nice-number ladder up or down
    const v = local.bid, e10 = Math.pow(10, Math.floor(Math.log10(v))), m = v / e10;
    let i = NICE.findIndex(n => Math.abs(n - m) < 1e-9); if (i < 0) i = 0;
    i += Number(b.dataset.nudge);
    const nv = i >= NICE.length ? e10 * 10 : i < 0 ? e10 * NICE[NICE.length - 1] / 10 : e10 * NICE[i];
    setBid(Math.max(data().lo, Math.min(data().hi, nv)), true);
  });
  window.addEventListener('keydown', e => {
    if (!active() || data().stage !== 'bid' || e.target.matches('input[type="text"], textarea')) return;
    if (e.key === 'Enter') { e.preventDefault(); bid(); }
  });
  $('gvBid').onclick = () => bid();
  async function bid() {
    const d = data();
    if (!canPlay() || d.stage !== 'bid') return;
    try { await A.api('act', { q: d.q, value: local.bid }); local.locked[d.q] = local.bid; if (A.sfx) A.sfx.play('gavel'); render(); } catch (err) { A.toast(err.message); }
  }

  // ---------- screens ----------
  function steps(d) {
    $('gvSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && d.stage === 'show') ? 'done' : k === d.q ? 'now' : ''}">Lot ${k + 1}</span>`).join('');
  }
  // The hammer price rolls up like a split-flap board: every digit spins and lands left to right
  function rollPrice(el, price) {
    const s = money(price);
    el.innerHTML = [...s].map((ch, i) => /\d/.test(ch) ? `<span class="gv-digit" style="--i:${i}"><i>${'0123456789'.split('').concat(ch).join('<br>')}</i></span>` : `<span class="gv-sep">${ch}</span>`).join('');
    if (A.sfx) A.sfx.roll(1.4, 22);
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) local = { key: k, locked: [], q: -1, shown: -1, bid: 0 };
    const revealed = A.state.phase !== 'playing';
    $('gvStage').hidden = revealed;
    $('gvResults').hidden = !revealed;
    if (revealed) return renderResults();
    if (d.q < 0 || !d.lot && d.stage !== 'show') return;
    steps(d);
    const bidding = d.stage === 'bid', showing = d.stage === 'show';
    // A new lot: the card slides in, the slider starts in the middle
    if (local.q !== d.q) {
      local.q = d.q; local.touched = false;
      const lot = d.lot;
      $('gvImg').src = url('cars/' + lot.id + '.jpg');
      $('gvLotNo').textContent = `LOT ${d.q + 1}`;
      const isNew = lot.kind === 'new', isItem = lot.kind === 'item';
      const ICON = { painting: '🖼️', fossil: '🦖', book: '📜', document: '📜', 'movie prop': '🎬', coin: '🪙', stamp: '✉️', jewel: '💎', gadget: '💾', fashion: '👜', guitar: '🎸', artifact: '🏺', car: '🚗', sports: '⚾', drink: '🥃' };
      $('gvName').textContent = isNew || isItem ? lot.name : `${lot.year} ${lot.name}`;
      $('gvSale').textContent = isNew ? '🆕 Brand new · starting price (US, 2025)' : isItem ? `${ICON[lot.type] || '🔨'} ${lot.year ? lot.year + ' · ' : ''}sold at ${lot.auction} in ${lot.sold}` : `🔨 Sold at auction · ${lot.auction}${lot.where ? ' · ' + lot.where : ''} · ${lot.sold}`;
      $('gvLabelTop').textContent = isNew ? 'What does a new one cost?' : 'What did it sell for?';
      $('gvCredit').textContent = 'Photo: ' + lot.credit + (isItem ? '' : ' · a car of this model, not always the one sold');
      $('gvImg').classList.toggle('item', isItem);
      const card = $('gvCard'); card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
      if (A.sfx) A.sfx.play('slide');
      $('gvStamp').hidden = true;
      setBid(posToVal(500), false);
    }
    const mine = local.locked[d.q];
    $('gvBidBox').hidden = !bidding || !canPlay();
    $('gvBid').textContent = mine != null ? 'Change my bid 🔨' : 'Place bid 🔨';
    $('gvReveal').hidden = !showing;
    const res = showing && d.results[d.q];
    if (res && local.shown !== d.q) {
      local.shown = d.q;
      const rows = Object.entries(res.bids).sort((a, b) => Math.abs(Math.log(1 + a[1].pct / 100)) - Math.abs(Math.log(1 + b[1].pct / 100)));
      const P = Object.fromEntries(A.state.players.map(p => [p.id, p]));
      $('gvReveal').innerHTML = `<div class="gv-label">${res.kind === 'new' ? 'Starting price' : 'Hammer price'}</div><div class="gv-price" id="gvPrice"></div>
        <ol class="gv-bids">${rows.map(([id, b], i) => P[id] ? `<li class="${b.win ? 'win' : ''} ${b.money ? 'money' : ''}" style="--c:${P[id].color}; --i:${i}">${A.avatar(P[id])}<b>${A.escape(nameOf(id))}</b><span>${short(b.value)}</span><em>${b.money ? '🎯 on the money' : `${b.pct > 0 ? '+' : ''}${b.pct}%`}</em><strong>+${b.points}</strong></li>` : '').join('')}</ol>
        ${rows.length ? '' : '<p class="gv-none">No bids on this one.</p>'}`;
      rollPrice($('gvPrice'), res.price);
      // The gavel comes down once the price has landed
      setTimeout(() => {
        if (local.shown !== d.q) return;
        $('gvStamp').textContent = res.kind === 'new' ? 'PRICED' : 'SOLD';
        $('gvStamp').hidden = false;
        const me = res.bids[A.myId()];
        if (A.sfx) { A.sfx.play(res.kind === 'new' ? 'great' : 'sold'); setTimeout(() => A.sfx.play(me && me.money ? 'great' : me && me.win ? 'good' : me ? 'pop' : 'pop'), 600); }
      }, 1500);
    }
    const me = res && res.bids[A.myId()];
    $('gvMsg').textContent = bidding ? (mine != null ? `✓ Bid in at ${short(mine)}. You can still change it.` : canPlay() ? 'Drag the slider (or tap − / +) to set your bid, then place it.' : '')
      : showing ? (me ? (me.money ? 'Spot on. You could run an auction house.' : `You bid ${short(me.value)}: ${me.pct > 0 ? me.pct + '% too high' : -me.pct + '% too low'}.`) : 'No bid from you on this lot.') : '';
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('gvResults').innerHTML = A.resultCards(players, pts, p => d.results.map((r, i) => {
      const b = r.bids[p.id];
      if (!b) return `<span class="miss">Lot ${i + 1}: —</span>`;
      if (b.money) return `<span class="pf-spot">Lot ${i + 1}: <b>🎯 ON THE MONEY</b></span>`;
      return `<span class="${b.win ? 'best' : ''}">Lot ${i + 1}: ${b.pct > 0 ? '+' : ''}${Math.round(b.pct)}%</span>`;
    }));
  }

  A.modes.gavel = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'bid') return (d.locked || []).includes(p.id) ? '🔨 bid in' : '<small>thinking…</small>';
      const b = d.stage === 'show' && d.results[d.q] && d.results[d.q].bids[p.id];
      return b ? `+${b.points}` : '';
    },
  };
})();
