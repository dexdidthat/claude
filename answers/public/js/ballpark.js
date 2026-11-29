// Mini-game: Ballpark. A question with a number for an answer; closest guess wins the round.
(() => {
  const { $ } = A;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const canPlay = () => { const m = A.me(); return A.state.phase === 'playing' && m && m.playing; };
  const player = id => A.state.players.find(p => p.id === id);

  // "3 billion", "3b", "43k", "$2,077,618,725", "1.5 million" → a number
  // A guess can be a plain number ("2500", "43k", "3 billion") or a sum worked out right in the box
  // ("365*24", "3.2 billion / 4", "(12+8)*1.5k"): + − × ÷ and brackets, with k / m / b / t on any number.
  const MULT = { k: 1e3, thousand: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, bil: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 };
  function calc(text) {
    const src = String(text).toLowerCase().replace(/[$,\s]/g, '').replace(/dollars?/g, '').replace(/[×x]/g, '*').replace(/[÷]/g, '/').replace(/[−–]/g, '-');
    let i = 0;
    const num = () => {
      const m = /^(\d*\.?\d+)(thousand|million|billion|trillion|mil|bil|k|m|b|t)?/.exec(src.slice(i));
      if (!m) throw 0;
      i += m[0].length;
      return parseFloat(m[1]) * (MULT[m[2]] || 1);
    };
    const atom = () => {
      if (src[i] === '(') { i++; const v = sum(); if (src[i++] !== ')') throw 0; return v; }
      if (src[i] === '-') { i++; return -atom(); }
      return num();
    };
    const product = () => { let v = atom(); while (src[i] === '*' || src[i] === '/') { const op = src[i++], w = atom(); v = op === '*' ? v * w : v / w; } return v; };
    const sum = () => { let v = product(); while (src[i] === '+' || src[i] === '-') { const op = src[i++], w = product(); v = op === '+' ? v + w : v - w; } return v; };
    try { const v = sum(); return i === src.length ? v : null; } catch { return null; }
  }
  function parse(text) {
    const n = calc(text);
    return n > 0 && isFinite(n) ? n : null;
  }
  A.calc = calc;
  const commas = n => Math.round(n).toLocaleString('en-US');
  function words(n) {
    for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (n >= v) return `${+(n / v).toFixed(n / v < 10 ? 2 : 1)} ${w}`;
    return n >= 1e4 ? `${+(n / 1e3).toFixed(1)} thousand` : commas(n);
  }
  const money = (n, isMoney) => (isMoney ? '$' : '') + commas(n);
  function howFar(v, answer) {
    const r = v / answer;
    if (Math.abs(r - 1) < 0.005) return 'dead on!';
    if (r > 1) return r < 2 ? `${Math.round((r - 1) * 100)}% too high` : `${r < 10 ? r.toFixed(1) : commas(r)}× too high`;
    return r > 0.5 ? `${Math.round((1 - r) * 100)}% too low` : `${(1 / r) < 10 ? (1 / r).toFixed(1) : commas(1 / r)}× too low`;
  }

  function steps(d) {
    $('bpSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && d.stage === 'show') ? 'done' : k === d.q ? 'now' : ''}">Question ${k + 1}</span>`).join('');
  }

  // The guesses on a number line (spaced by ratio, so "twice too high" looks as far as "half")
  function line(res) {
    const vals = Object.values(res.guesses).map(g => g.value).concat(res.answer);
    let lo = Math.log10(Math.min(...vals)), hi = Math.log10(Math.max(...vals));
    const pad = Math.max(0.15, (hi - lo) * 0.08); lo -= pad; hi += pad;
    const pos = v => ((Math.log10(v) - lo) / (hi - lo)) * 100;
    const entries = Object.entries(res.guesses).sort((a, b) => a[1].value - b[1].value);
    return `<div class="bp-line"><div class="bp-answer" style="left:${pos(res.answer)}%"><span>${money(res.answer, res.money)}</span></div>
      ${entries.map(([id, g], i) => { const p = player(id); return p ? `<div class="bp-pin ${g.win ? 'win' : ''}" style="left:${pos(g.value)}%; --c:${p.color}; --row:${i % 3}">${A.avatar(p)}<b>${A.escape(id === A.myId() ? 'You' : p.name)}</b></div>` : ''; }).join('')}
    </div>`;
  }

  function reveal(res, stagger) {
    const rows = Object.entries(res.guesses).sort((a, b) => Math.abs(Math.log(a[1].value / res.answer)) - Math.abs(Math.log(b[1].value / res.answer)));
    return `
      <p class="bp-q">${A.escape(res.text)}</p>
      <div class="bp-big"><b>${money(res.answer, res.money)}</b><span>${A.escape(res.unit)}${res.answer >= 1e6 ? ` · ${words(res.answer)}` : ''}</span></div>
      <p class="bp-source">Source: ${res.link ? `<a href="${A.escape(res.link)}" target="_blank" rel="noopener">${A.escape(res.source)} ↗</a>` : A.escape(res.source)}${res.asOf ? ` · ${A.escape(res.asOf)}` : ''}</p>
      ${rows.length ? line(res) : ''}
      <ol class="bp-list">${rows.map(([id, g], i) => { const p = player(id); return p ? `<li class="${g.win ? 'win' : ''}" style="${stagger ? `animation-delay:${0.3 + i * 0.25}s` : ''}">${A.avatar(p)}<b>${A.escape(id === A.myId() ? 'You' : p.name)}</b><span>${money(g.value, res.money)}</span><em>${howFar(g.value, res.answer)}</em><strong>${g.win ? '🎯 ' : ''}+${g.points}</strong></li>` : ''; }).join('') || '<li class="none">Nobody guessed.</li>'}</ol>`;
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) local = { key: k, locked: [], q: -1, shown: -1 };
    const revealed = A.state.phase !== 'playing';
    $('bpStage').hidden = revealed;
    $('bpResults').hidden = !revealed;
    if (revealed) { if (A.ballpark3d) A.ballpark3d.stop(); return renderResults(); }
    if (d.q < 0 || !d.prompt) return;
    steps(d);
    if (local.q !== d.q) { local.q = d.q; local.editing = true; $('bpInput').value = ''; preview(); }
    const answering = d.stage === 'answer';
    // One screen for the whole question: the stadium stays up behind a small question card, and when
    // the guesses are in the card slides away and the at-bats start in the same stadium
    const key = `${A.state.code}:${round().number}:${d.q}`;
    const has3d = !!(A.ballpark3d && A.ballpark3d.waiting);
    $('bpStage').classList.toggle('bp-one', has3d);
    $('bpAsk').classList.toggle('gone', has3d && !answering);
    $('bpAsk').hidden = !has3d && !answering;
    $('bpShow').hidden = !has3d && answering;
    $('hudTimer').hidden = !answering;
    if (answering && has3d) {
      const players = A.state.players.filter(p => p.playing).map(p => ({ id: p.id, color: p.color, look: p.look || p.id, name: A.escape(p.id === A.myId() ? 'You' : p.name) }));
      if (A.ballpark3d.waiting($('bpShow'), players, key)) A.ballpark3d.locked(new Set(d.locked || []));
    }
    if (answering) {
      $('bpPrompt').textContent = d.prompt.text;
      $('bpUnit').textContent = d.prompt.unit;
      $('bpDollar').hidden = !d.prompt.money;
      const mine = local.locked[d.q], editing = canPlay() && (local.editing || mine == null);
      $('bpForm').hidden = !editing;
      $('bpLocked').hidden = editing || mine == null;
      $('bpMine').textContent = mine != null ? money(mine, d.prompt.money) : '';
      if (editing && document.activeElement !== $('bpInput')) $('bpInput').focus();
      const locked = new Set(d.locked || []);
      $('bpWho').innerHTML = A.state.players.filter(p => p.playing).map(p => `<span class="${locked.has(p.id) ? 'in' : ''}" style="--c:${p.color}">${A.escape(p.name)}</span>`).join('');
    } else if (local.shown !== d.q && d.results[d.q]) {
      local.shown = d.q;
      const res = d.results[d.q];
      const guesses = Object.entries(res.guesses).map(([id, g]) => { const p = player(id); return p && { id, color: p.color, look: p.look || p.id, value: g.value, win: g.win,
        name: A.escape(id === A.myId() ? 'You' : p.name), text: money(g.value, res.money), sub: `${g.win ? '🎯 ' : ''}+${g.points} points` }; }).filter(Boolean);
      const q3 = { answer: res.answer, guesses, questionHtml: A.escape(res.text),
        answerText: money(res.answer, res.money), unitText: A.escape(res.unit) + (res.answer >= 1e6 ? ` · ${words(res.answer)}` : ''),
        answerPlain: money(res.answer, res.money), unitPlain: res.unit + (res.answer >= 1e6 ? ` · ${words(res.answer)}` : ''),
        footHtml: `Source: ${res.link ? `<a href="${A.escape(res.link)}" target="_blank" rel="noopener">${A.escape(res.source)} ↗</a>` : A.escape(res.source)}${res.asOf ? ` · ${A.escape(res.asOf)}` : ''}` };
      if (!(guesses.length && has3d && A.ballpark3d.reveal($('bpShow'), q3, key))) { if (A.ballpark3d) A.ballpark3d.stop(); $('bpShow').innerHTML = reveal(res, true); }
    }
  }

  function preview() {
    const n = parse($('bpInput').value);
    const sum = /[-+*/×x÷()]/.test($('bpInput').value.replace(/^\s*-/, ''));
    $('bpPreview').textContent = $('bpInput').value.trim() ? (n ? `${sum ? '= ' : ''}${commas(n)}${n >= 1e6 ? ` (${words(n)})` : ''}` : 'Type a number (2500, 43k, 3 billion) or a sum (365*24)') : '';
    $('bpPreview').classList.toggle('bad', !!$('bpInput').value.trim() && !n);
  }
  $('bpInput').addEventListener('input', preview);
  // The calculator: a keypad that works out a sum and drops the answer into your guess
  let calcText = '';
  const showCalc = () => {
    const v = A.calc(calcText);
    $('bpCalcShow').querySelector('span').textContent = calcText.replace(/\*/g, '×').replace(/\//g, '÷') || ' ';
    $('bpCalcShow').querySelector('b').textContent = calcText ? (v != null && isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '…') : '0';
  };
  $('bpCalcBtn').onclick = () => {
    const open = $('bpCalc').hidden;
    $('bpCalc').hidden = !open;
    $('bpCalcBtn').classList.toggle('on', open);
    if (open) { calcText = $('bpInput').value.trim(); showCalc(); }
  };
  $('bpCalc').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'C') calcText = '';
    else if (k === 'del') calcText = calcText.slice(0, -1);
    else if (k === 'use') {
      const v = A.calc(calcText);
      if (v > 0 && isFinite(v)) { $('bpInput').value = String(Math.round(v * 1000) / 1000); preview(); $('bpCalc').hidden = true; $('bpCalcBtn').classList.remove('on'); $('bpInput').focus(); }
      else { $('bpCalcShow').classList.remove('shake'); void $('bpCalcShow').offsetWidth; $('bpCalcShow').classList.add('shake'); }
      return;
    } else calcText += k;
    showCalc();
  });
  $('bpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const d = data(), n = parse($('bpInput').value);
    if (!n || !canPlay()) { preview(); return; }
    try { await A.api('act', { q: d.q, value: n }); local.locked[d.q] = n; local.editing = false; render(); } catch (err) { A.toast(err.message); }
  });
  $('bpChange').onclick = () => { local.editing = true; render(); $('bpInput').select(); };

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('bpResults').innerHTML = A.resultCards(players, pts, p => {
      const wins = d.results.filter(r => r.guesses[p.id] && r.guesses[p.id].win).length;
      return [wins ? `<span class="best">🎯 closest ${wins}×</span>` : '<span>never closest</span>'];
    });
  }

  A.modes.ballpark = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'answer') return (d.locked || []).includes(p.id) ? '✓ locked in' : '<small>thinking…</small>';
      const g = d.stage === 'show' && d.results[d.q] && d.results[d.q].guesses[p.id];
      return g ? `${g.win ? '🎯 ' : ''}+${g.points}` : '';
    },
  };
})();
