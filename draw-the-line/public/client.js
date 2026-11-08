(() => {
  const $ = id => document.getElementById(id);
  const SVGNS = 'http://www.w3.org/2000/svg';
  let W = 800, H = 460, M = { l: 70, r: 96, t: 24, b: 46 };
  const compact = () => W < 560;

  let session = JSON.parse(sessionStorage.getItem('dtl') || 'null'); // { code, playerId }
  let state = null;
  let clockOffset = 0;
  let source = null;
  let draw = { key: null, guess: [], submitted: false, prev: null, drawing: false };
  let showFinal = false;
  let animatedKey = null;

  // ---------- helpers ----------
  async function api(action, body) {
    const res = await fetch('/api/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    if (!res.ok || data.error) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function fmt(c, v) {
    const abs = Math.abs(v);
    const num = abs >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(c.decimals);
    return (v < 0 ? '−' : '') + c.prefix + num.replace('-', '') + c.suffix;
  }

  function tickLabel(c, v, step) {
    const abs = Math.abs(v);
    let num;
    if (abs >= 1000 && step >= 1000) num = (abs / 1000).toLocaleString() + 'k';
    else {
      const d = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
      num = abs.toFixed(d);
    }
    return (v < 0 ? '−' : '') + c.prefix + num + c.suffix;
  }

  function niceStep(range, count) {
    const raw = range / count;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  const myId = () => session && session.playerId;
  const me = () => state && state.players.find(p => p.id === myId());
  const isHost = () => state && state.hostId === myId();
  const escapeHtml = s => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // ---------- connection ----------
  function save(s) {
    session = s;
    if (s) sessionStorage.setItem('dtl', JSON.stringify(s));
    else sessionStorage.removeItem('dtl');
  }

  function connect() {
    if (source) source.close();
    source = new EventSource(`/api/events?code=${session.code}&playerId=${session.playerId}`);
    source.onmessage = e => {
      state = JSON.parse(e.data);
      clockOffset = state.serverNow - Date.now();
      history.replaceState(null, '', '/' + state.code);
      render();
    };
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        save(null);
        state = null;
        showScreen('home');
        showHomeError('That room has closed. Start a new one!');
      }
    };
  }

  // ---------- screens ----------
  function showScreen(name) {
    for (const s of ['home', 'lobby', 'game', 'final']) $(s).hidden = s !== name;
    const badge = $('roomBadge');
    badge.hidden = name === 'home';
    if (state) badge.textContent = 'Room ' + state.code;
  }

  function showHomeError(msg) {
    $('homeError').textContent = msg;
    $('homeError').hidden = !msg;
  }

  function render() {
    if (!state) return showScreen('home');
    if (state.phase !== 'final') showFinal = false;
    if (state.phase === 'lobby') return renderLobby();
    if (state.phase === 'final' && showFinal) return renderFinal();
    renderGame();
  }

  function playerItems(list, players, extra) {
    list.innerHTML = '';
    for (const p of players) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="dot" style="background:${p.color}"></span>
        <span class="pname">${escapeHtml(p.name)}${p.id === myId() ? ' <em>(you)</em>' : ''}${p.id === state.hostId ? ' 👑' : ''}</span>
        <span class="pextra">${extra(p)}</span>`;
      if (!p.connected) li.classList.add('away');
      list.appendChild(li);
    }
  }

  function renderLobby() {
    showScreen('lobby');
    $('lobbyCode').textContent = state.code;
    playerItems($('lobbyPlayers'), state.players, p => (p.connected ? '' : 'away'));
    $('hostSettings').hidden = !isHost();
    $('waitHost').hidden = isHost();
    const sel = $('roundsSelect');
    if (!sel.options.length) {
      for (const n of [3, 5, 8, 10]) sel.add(new Option(`${n} charts`, n, n === 5, n === 5));
    }
  }

  function renderFinal() {
    showScreen('final');
    const ranked = state.players.filter(p => p.total > 0 || p.connected).sort((a, b) => b.total - a.total);
    const list = $('podium');
    list.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    ranked.forEach((p, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="medal">${medals[i] || i + 1}</span>
        <span class="dot" style="background:${p.color}"></span>
        <span class="pname">${escapeHtml(p.name)}</span>
        <span class="ptotal">${p.total}</span>`;
      list.appendChild(li);
    });
    $('againBtn').hidden = !isHost();
    $('lobbyBtn').hidden = !isHost();
    $('finalWait').hidden = isHost();
  }

  function renderGame() {
    showScreen('game');
    const r = state.round;
    const c = r.chart;
    const key = state.code + ':' + r.number + ':' + c.id;
    if (draw.key !== key) {
      draw = { key, guess: new Array(c.x.length - c.reveal).fill(null), submitted: false, prev: null, drawing: false };
    }
    const mine = me();
    const playing = mine && mine.playing;
    if (mine && mine.submitted) draw.submitted = true;
    const revealed = state.phase !== 'drawing';

    $('roundLabel').textContent = `Chart ${r.number} of ${r.of}`;
    $('chartTitle').textContent = c.title;
    $('chartQuestion').textContent = c.question;
    $('chartUnit').textContent = c.unit;
    $('chartSource').textContent = revealed ? 'Source: ' + c.source : '';

    const canDraw = !revealed && playing && !draw.submitted;
    $('drawHint').hidden = !canDraw || draw.guess.some(v => v !== null);
    $('clearBtn').hidden = !canDraw;
    $('submitBtn').hidden = revealed || !playing;
    $('submitBtn').disabled = !canDraw || draw.guess.some(v => v === null);
    $('submitBtn').textContent = draw.submitted ? 'Locked in ✓' : 'Lock in my line';
    $('skipBtn').hidden = revealed || !isHost();
    $('nextBtn').hidden = !revealed || (state.phase === 'reveal' && !isHost());
    $('nextBtn').textContent = state.phase === 'final' ? 'See final scores →' : 'Next chart →';

    let msg = '';
    if (!revealed) {
      if (!playing) msg = 'You joined mid-round. You\'ll play from the next chart.';
      else if (draw.submitted) {
        const waiting = state.players.filter(p => p.playing && p.connected && !p.submitted).length;
        msg = waiting ? `Waiting for ${waiting} more ${waiting === 1 ? 'player' : 'players'}…` : '';
      }
    } else if (state.phase === 'reveal' && !isHost()) msg = 'Waiting for the host to go to the next chart…';
    $('gameMsg').textContent = msg;

    renderSide(revealed);
    drawChart();
    tickTimer();
  }

  function renderSide(revealed) {
    const list = $('scoreList');
    $('sideTitle').textContent = revealed ? 'This chart' : 'Players';
    let players = state.players.filter(p => p.playing || p.connected);
    if (revealed) {
      const s = state.round.scores || {};
      players = players.slice().sort((a, b) => (s[b.id] ?? -1) - (s[a.id] ?? -1) || b.total - a.total);
      playerItems(list, players, p => p.id in s
        ? `<b>+${s[p.id]}</b><small>${p.total} total</small>`
        : `<small>${p.total} total</small>`);
    } else {
      players = players.slice().sort((a, b) => b.total - a.total);
      playerItems(list, players, p => !p.playing ? '<small>next round</small>'
        : p.submitted ? '✅' : (p.connected ? '✏️' : '<small>away</small>'));
    }
  }

  // ---------- chart ----------
  function scales(c) {
    const x0 = c.x[0], x1 = c.x[c.x.length - 1];
    const sx = x => M.l + (x - x0) / (x1 - x0) * (W - M.l - M.r);
    const sy = v => M.t + (c.yMax - v) / (c.yMax - c.yMin) * (H - M.t - M.b);
    const ix = px => x0 + (px - M.l) / (W - M.l - M.r) * (x1 - x0);
    const iy = py => c.yMax - (py - M.t) / (H - M.t - M.b) * (c.yMax - c.yMin);
    return { sx, sy, ix, iy };
  }

  function linePath(pts) {
    let d = '', pen = false;
    for (const p of pts) {
      if (!p) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      pen = true;
    }
    return d;
  }

  function drawChart() {
    const svg = $('chart');
    const r = state.round, c = r.chart;
    const revealed = state.phase !== 'drawing';
    // Size the chart to its real width so text stays readable on phones.
    W = Math.max(300, Math.round(svg.parentElement.clientWidth || 800));
    H = Math.round(Math.min(480, Math.max(300, W * 0.58)));
    M = compact() ? { l: 50, r: 64, t: 20, b: 40 } : { l: 70, r: 104, t: 24, b: 46 };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const { sx, sy } = scales(c);
    svg.innerHTML = '';

    // Grid and y-axis
    const step = niceStep(c.yMax - c.yMin, 5);
    for (let v = Math.ceil(c.yMin / step) * step; v <= c.yMax + 1e-9; v += step) {
      const y = sy(v);
      el('line', { x1: M.l, x2: W - M.r, y1: y, y2: y, class: Math.abs(v) < 1e-9 ? 'axis' : 'grid' }, svg);
      el('text', { x: M.l - 10, y: y + 4, class: 'tick', 'text-anchor': 'end' }, svg).textContent = tickLabel(c, v, step);
    }

    // Unknown area
    const lastKnownX = sx(c.x[c.reveal - 1]);
    el('rect', { x: lastKnownX, y: M.t, width: W - M.r - lastKnownX, height: H - M.t - M.b, class: 'unknown' }, svg);
    for (let i = c.reveal; i < c.x.length; i++) {
      el('line', { x1: sx(c.x[i]), x2: sx(c.x[i]), y1: M.t, y2: H - M.b, class: 'guide' }, svg);
    }
    if (!revealed) {
      el('text', { x: (lastKnownX + W - M.r) / 2, y: M.t + 22, class: 'unknown-label', 'text-anchor': 'middle' }, svg).textContent = '?';
    }

    // X labels, skipping some if crowded
    let lastLabelX = -Infinity;
    c.x.forEach((xv, i) => {
      const x = sx(xv);
      const isEnd = i === c.x.length - 1;
      if (x - lastLabelX < 46 && !isEnd) return;
      if (isEnd && x - lastLabelX < 46) {
        // Make room for the last label by dropping the previous one.
        const prev = svg.querySelector('text.xtick:last-of-type');
        if (prev) prev.remove();
      }
      el('text', { x, y: H - M.b + 22, class: 'tick xtick', 'text-anchor': 'middle' }, svg).textContent = c.labels ? c.labels[i] : xv;
      lastLabelX = x;
    });

    // Known part of the line
    const known = c.y.slice(0, c.reveal).map((v, i) => [sx(c.x[i]), sy(v)]);
    el('path', { d: linePath(known), class: 'known' }, svg);
    known.forEach(p => el('circle', { cx: p[0], cy: p[1], r: 4, class: 'known-dot' }, svg));

    const anchor = known[known.length - 1];
    const myColor = (me() || {}).color || '#333';

    if (!revealed) {
      const pts = [draw.guess[0] !== null ? anchor : null]
        .concat(draw.guess.map((v, i) => v === null ? null : [sx(c.x[c.reveal + i]), sy(v)]));
      el('path', { d: linePath(pts), class: 'guess mine', stroke: myColor }, svg);
      draw.guess.forEach((v, i) => {
        if (v !== null) el('circle', { cx: sx(c.x[c.reveal + i]), cy: sy(v), r: 3.5, fill: myColor }, svg);
      });
      // Live value next to the last drawn point
      let last = -1;
      draw.guess.forEach((v, i) => { if (v !== null) last = i; });
      if (last >= 0 && !draw.submitted) {
        const x = sx(c.x[c.reveal + last]), y = sy(draw.guess[last]);
        const t = el('text', { x: x + 8, y: y - 10, class: 'live-value' }, svg);
        t.textContent = fmt(c, draw.guess[last]);
      }
      return;
    }

    // Reveal: everyone's lines, then the real answer drawn over them.
    const guesses = r.guesses || {};
    const endLabels = [];
    const players = state.players.slice().sort((a, b) => (a.id === myId()) - (b.id === myId()));
    for (const p of players) {
      const g = guesses[p.id];
      if (!g) continue;
      const pts = [anchor].concat(g.map((v, i) => [sx(c.x[c.reveal + i]), sy(v)]));
      el('path', { d: linePath(pts), class: 'guess' + (p.id === myId() ? ' mine' : ''), stroke: p.color }, svg);
      const name = compact() && p.name.length > 7 ? p.name.slice(0, 6) + '…' : p.name;
      endLabels.push({ y: pts[pts.length - 1][1], text: name, color: p.color, cls: 'end-name' });
    }

    const truth = c.y.map((v, i) => [sx(c.x[i]), sy(v)]).slice(c.reveal - 1);
    const truthPath = el('path', { d: linePath(truth), class: 'truth' }, svg);
    if (animatedKey !== draw.key) {
      animatedKey = draw.key;
      const len = truthPath.getTotalLength();
      truthPath.style.strokeDasharray = len;
      truthPath.style.strokeDashoffset = len;
      truthPath.getBoundingClientRect();
      truthPath.style.transition = 'stroke-dashoffset 1.6s ease-in-out';
      truthPath.style.strokeDashoffset = 0;
    }
    truth.slice(1).forEach((p, i) => {
      const dot = el('circle', { cx: p[0], cy: p[1], r: 4.5, class: 'truth-dot' }, svg);
      const val = c.y[c.reveal + i];
      el('title', {}, dot).textContent = `${c.labels ? c.labels[c.reveal + i] : c.x[c.reveal + i]}: ${fmt(c, val)}`;
    });
    endLabels.push({ y: truth[truth.length - 1][1], text: fmt(c, c.y[c.y.length - 1]), color: '#1d1d1f', cls: 'truth-label' });
    placeLabels(svg, endLabels, sx(c.x[c.x.length - 1]) + 8);
  }

  // Put labels in the right margin, nudging them apart so none overlap.
  function placeLabels(svg, labels, x) {
    const gap = compact() ? 13 : 15;
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + gap);
    const overflow = labels.length ? labels[labels.length - 1].y - (H - M.b) : 0;
    if (overflow > 0) labels.forEach(l => { l.y -= overflow; });
    for (let i = labels.length - 2; i >= 0; i--) labels[i].y = Math.min(labels[i].y, labels[i + 1].y - gap);
    for (const l of labels) {
      el('text', { x, y: l.y + 4, class: l.cls, fill: l.color }, svg).textContent = l.text;
    }
  }

  // ---------- drawing input ----------
  function pointerData(e) {
    const svg = $('chart');
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = state.round.chart;
    const { ix, iy } = scales(c);
    return { x: ix(p.x), y: Math.min(c.yMax, Math.max(c.yMin, iy(p.y))) };
  }

  function canDrawNow() {
    const m = me();
    return state && state.phase === 'drawing' && m && m.playing && !draw.submitted;
  }

  function applyPoint(p) {
    const c = state.round.chart;
    const prev = draw.prev || p;
    const lo = Math.min(prev.x, p.x), hi = Math.max(prev.x, p.x);
    for (let i = c.reveal; i < c.x.length; i++) {
      const xv = c.x[i];
      if (xv >= lo && xv <= hi) {
        const t = hi === lo ? 1 : (xv - prev.x) / (p.x - prev.x);
        draw.guess[i - c.reveal] = prev.y + (p.y - prev.y) * t;
      }
    }
    // Also set the nearest point so taps and slow drags register.
    let best = -1, bestDist = Infinity;
    for (let i = c.reveal; i < c.x.length; i++) {
      const d = Math.abs(c.x[i] - p.x);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    const span = (c.x[c.x.length - 1] - c.x[0]) / (c.x.length - 1);
    if (best >= 0 && bestDist <= span * 0.6) draw.guess[best - c.reveal] = p.y;
    draw.prev = p;
    renderGame();
  }

  const svg = $('chart');
  svg.addEventListener('pointerdown', e => {
    if (!canDrawNow()) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    draw.drawing = true;
    draw.prev = null;
    applyPoint(pointerData(e));
  });
  svg.addEventListener('pointermove', e => {
    if (!draw.drawing || !canDrawNow()) return;
    e.preventDefault();
    applyPoint(pointerData(e));
  });
  const stop = () => { draw.drawing = false; draw.prev = null; };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  // ---------- timer ----------
  function tickTimer() {
    const t = $('timer');
    if (!state || state.phase !== 'drawing' || !state.round) { t.textContent = ''; return; }
    const left = Math.max(0, state.round.deadline - (Date.now() + clockOffset));
    const s = Math.ceil(left / 1000);
    t.textContent = '⏱ ' + s + 's';
    t.classList.toggle('urgent', s <= 10);
    // Out of time: send whatever has been drawn, filling gaps from the nearest point.
    if (left < 400 && canDrawNow() && !draw.autoSent && draw.guess.some(v => v !== null)) {
      draw.autoSent = true;
      const g = draw.guess.slice();
      for (let i = 0; i < g.length; i++) if (g[i] === null) g[i] = i > 0 ? g[i - 1] : null;
      for (let i = g.length - 1; i >= 0; i--) if (g[i] === null) g[i] = g[i + 1];
      submit(g);
    }
  }
  setInterval(tickTimer, 250);
  window.addEventListener('resize', () => { if (state && state.round && !$('game').hidden) drawChart(); });

  async function submit(values) {
    try {
      await api('submit', { code: session.code, playerId: session.playerId, values });
      draw.submitted = true;
      renderGame();
    } catch (err) { toast(err.message); }
  }

  // ---------- buttons ----------
  const nameInput = $('nameInput');
  nameInput.value = localStorage.getItem('dtl-name') || '';
  const getName = () => {
    const n = nameInput.value.trim();
    if (!n) { showHomeError('Type your name first.'); nameInput.focus(); return null; }
    localStorage.setItem('dtl-name', n);
    return n;
  };

  $('createBtn').onclick = async () => {
    const name = getName(); if (!name) return;
    try {
      save(await api('create', { name }));
      showHomeError('');
      connect();
    } catch (err) { showHomeError(err.message); }
  };

  const join = async () => {
    const name = getName(); if (!name) return;
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length !== 4) return showHomeError('Room codes are 4 letters.');
    try {
      save(await api('join', { name, code }));
      showHomeError('');
      connect();
    } catch (err) { showHomeError(err.message); }
  };
  $('joinBtn').onclick = join;
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  $('codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

  $('copyLink').onclick = async () => {
    const link = location.origin + '/' + state.code;
    try { await navigator.clipboard.writeText(link); toast('Link copied!'); }
    catch { toast(link); }
  };

  $('startBtn').onclick = () => api('start', {
    code: session.code, playerId: session.playerId,
    rounds: Number($('roundsSelect').value), seconds: Number($('secondsSelect').value),
  }).catch(err => toast(err.message));

  $('clearBtn').onclick = () => {
    if (!canDrawNow()) return;
    draw.guess = draw.guess.map(() => null);
    renderGame();
  };
  $('submitBtn').onclick = () => {
    if (canDrawNow() && draw.guess.every(v => v !== null)) submit(draw.guess);
  };
  $('skipBtn').onclick = () => api('next', { code: session.code, playerId: session.playerId }).catch(err => toast(err.message));
  $('nextBtn').onclick = () => {
    if (state.phase === 'final') { showFinal = true; render(); return; }
    api('next', { code: session.code, playerId: session.playerId }).catch(err => toast(err.message));
  };
  $('againBtn').onclick = () => {
    showFinal = false;
    api('start', {
      code: session.code, playerId: session.playerId,
      rounds: state.settings.rounds, seconds: state.settings.seconds,
    }).catch(err => toast(err.message));
  };
  $('lobbyBtn').onclick = () => api('lobby', { code: session.code, playerId: session.playerId }).catch(err => toast(err.message));

  // ---------- start ----------
  const pathCode = location.pathname.slice(1).toUpperCase();
  if (session && (!/^[A-Z]{4}$/.test(pathCode) || pathCode === session.code)) {
    connect();
  } else {
    save(null);
    if (/^[A-Z]{4}$/.test(pathCode)) $('codeInput').value = pathCode;
    showScreen('home');
  }
})();
