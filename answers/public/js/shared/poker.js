// Poker hands (best five out of up to seven cards), shared by the server (who wins) and the browser (naming your own hand).
// Cards are two-character strings: rank + suit, like "As", "Td", "9h", "2c".
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Poker = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const RANKS = '23456789TJQKA', SUITS = 'shdc';
  const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
  const WORD = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };
  const ONE = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };

  function deck(rand = Math.random) {
    const d = [];
    for (const r of RANKS) for (const s of SUITS) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  const rank = c => RANKS.indexOf(c[0]) + 2;

  // Score a 5-card hand: { cat 0..9, name, tiebreak [numbers…] }; compare() orders them.
  function evaluate(cards) {
    const rs = cards.map(rank).sort((a, b) => b - a);
    const flush = cards.length === 5 && cards.every(c => c[1] === cards[0][1]);
    const uniq = [...new Set(rs)];
    let straightHigh = 0;
    if (uniq.length === 5) {
      if (rs[0] - rs[4] === 4) straightHigh = rs[0];
      else if (rs.join() === '14,5,4,3,2') straightHigh = 5; // A-2-3-4-5, the wheel
    }
    const counts = {}; for (const r of rs) counts[r] = (counts[r] || 0) + 1;
    // Groups sorted by size, then by rank: e.g. full house [[3, K], [2, 4]]
    const groups = Object.entries(counts).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const by = groups.map(g => g[1]);
    groups.push([0, 0]); // so hands under five cards (pre-flop, the bots) still score
    let cat, name;
    if (straightHigh && flush) { cat = straightHigh === 14 ? 9 : 8; name = cat === 9 ? 'Royal flush' : `Straight flush, ${ONE[straightHigh]} high`; return { cat, name, tiebreak: [straightHigh] }; }
    if (groups[0][0] === 4) { cat = 7; name = `Four ${WORD[by[0]]}`; }
    else if (groups[0][0] === 3 && groups[1][0] === 2) { cat = 6; name = `Full house, ${WORD[by[0]]} over ${WORD[by[1]]}`; }
    else if (flush) { cat = 5; name = `Flush, ${ONE[rs[0]]} high`; return { cat, name, tiebreak: rs }; }
    else if (straightHigh) { cat = 4; name = `Straight, ${ONE[straightHigh]} high`; return { cat, name, tiebreak: [straightHigh] }; }
    else if (groups[0][0] === 3) { cat = 3; name = `Three ${WORD[by[0]]}`; }
    else if (groups[0][0] === 2 && groups[1][0] === 2) { cat = 2; name = `Two pair, ${WORD[by[0]]} and ${WORD[by[1]]}`; }
    else if (groups[0][0] === 2) { cat = 1; name = `Pair of ${WORD[by[0]]}`; }
    else { cat = 0; name = `${ONE[rs[0]]} high`; return { cat, name, tiebreak: rs }; }
    return { cat, name, tiebreak: by };
  }
  // > 0 when a beats b
  function compare(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
      const d = (a.tiebreak[i] || 0) - (b.tiebreak[i] || 0);
      if (d) return d;
    }
    return 0;
  }
  // Best five-card hand out of 5, 6 or 7 cards (Texas Hold'em: your two plus the board)
  function best(cards) {
    if (cards.length <= 5) return Object.assign(evaluate(cards), { cards: cards.slice() });
    let top = null;
    const n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      // Leave out cards a and b (7 cards) or just a (6 cards)
      if (n === 6 && b !== a + 1) continue;
      const five = cards.filter((c, i) => i !== a && (n === 6 || i !== b));
      if (five.length !== 5) continue;
      const e = evaluate(five);
      if (!top || compare(e, top) > 0) top = Object.assign(e, { cards: five });
    }
    return top;
  }
  // Each player's chance to win from here (ties split), by dealing out the rest of the board many times.
  // holes: { id: [c, c] }, board: cards shown so far, dead: other cards out of the deck (folded hands)
  function equity(holes, board, dead = [], samples = 1500, rand = Math.random) {
    const ids = Object.keys(holes), used = new Set([...board, ...dead, ...ids.flatMap(id => holes[id])]);
    const rest = deck(rand).filter(c => !used.has(c)), need = 5 - board.length;
    const wins = Object.fromEntries(ids.map(id => [id, 0]));
    const runs = need === 0 ? 1 : need === 1 ? rest.length : samples;
    for (let s = 0; s < runs; s++) {
      let extra;
      if (need === 0) extra = [];
      else if (need === 1) extra = [rest[s]];
      else { const pick = rest.slice(); extra = []; for (let k = 0; k < need; k++) { const j = k + Math.floor(rand() * (pick.length - k)); [pick[k], pick[j]] = [pick[j], pick[k]]; extra.push(pick[k]); } }
      const full = board.concat(extra);
      let top = [], topE = null;
      for (const id of ids) { const e = best(holes[id].concat(full)); const c = topE ? compare(e, topE) : 1; if (c > 0) { top = [id]; topE = e; } else if (c === 0) top.push(id); }
      for (const id of top) wins[id] += 1 / top.length;
    }
    return Object.fromEntries(ids.map(id => [id, Math.round(wins[id] / runs * 100)]));
  }
  // Which cards a sensible player keeps: anything that's part of a pair or better, a 4-card flush or straight
  function suggestKeep(cards) {
    const e = evaluate(cards);
    if (e.cat >= 4) return [0, 1, 2, 3, 4];
    const rs = cards.map(rank), counts = {};
    rs.forEach(r => counts[r] = (counts[r] || 0) + 1);
    const paired = cards.map((c, i) => (counts[rs[i]] > 1 ? i : -1)).filter(i => i >= 0);
    if (paired.length) return paired;
    for (const s of SUITS) { const idx = cards.map((c, i) => (c[1] === s ? i : -1)).filter(i => i >= 0); if (idx.length === 4) return idx; }
    // Otherwise keep the two highest cards
    return rs.map((r, i) => [r, i]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
  }
  return { deck, evaluate, best, equity, compare, suggestKeep, NAMES, rank };
});
