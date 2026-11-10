// Mini-game: Draw the Line. Players draw where a real chart goes, then see everyone's lines.
(() => {
  const { $ } = A;
  const SVGNS = 'http://www.w3.org/2000/svg';
  let W = 800, H = 460, M = { l: 70, r: 104, t: 24, b: 46 };
  const compact = () => W < 560;
  let draw = { key: null, guess: [], submitted: false, prev: null, drawing: false };
  let revealAt = { key: null, t: 0 };

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function fmt(c, v) {
    const abs = Math.abs(v);
    const num = abs >= 1000 ? Math.round(abs).toLocaleString() : abs.toFixed(c.decimals);
    return (v < 0 ? '−' : '') + c.prefix + num + c.suffix;
  }

  function tickLabel(c, v, step) {
    const abs = Math.abs(v);
    let num;
    if (abs >= 1000 && step >= 1000) num = (abs / 1000).toLocaleString() + 'k';
    else num = abs.toFixed(step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step))));
    return (v < -1e-9 ? '−' : '') + c.prefix + num + c.suffix;
  }

  function niceStep(range, count) {
    const raw = range / count;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  function scales(c) {
    const x0 = c.x[0], x1 = c.x[c.x.length - 1];
    return {
      sx: x => M.l + (x - x0) / (x1 - x0) * (W - M.l - M.r),
      sy: v => M.t + (c.yMax - v) / (c.yMax - c.yMin) * (H - M.t - M.b),
      ix: px => x0 + (px - M.l) / (W - M.l - M.r) * (x1 - x0),
      iy: py => c.yMax - (py - M.t) / (H - M.t - M.b) * (c.yMax - c.yMin),
    };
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

  const chart = () => A.state.round.data.chart;
  const revealed = () => A.state.phase !== 'playing';
  const canDraw = () => {
    const m = A.me();
    return A.state && A.state.phase === 'playing' && A.state.round.mode === 'drawline' && m && m.playing && !draw.submitted;
  };

  function render() {
    const s = A.state, r = s.round, c = chart();
    const key = s.code + ':' + r.number + ':' + c.id;
    if (draw.key !== key) {
      draw = { key, guess: new Array(c.x.length - c.reveal).fill(null), submitted: false, prev: null, drawing: false };
    }
    const mine = A.me();
    const playing = mine && mine.playing;
    if (mine && mine.done) draw.submitted = true;

    $('chartTitle').textContent = c.title;
    $('chartQuestion').textContent = c.question;
    $('chartUnit').textContent = c.unit;
    if (!revealed()) { $('chartSource').textContent = ''; $('chartFact').hidden = true; $('chartFact').dataset.key = ''; }
    $('drawHint').hidden = !canDraw() || draw.guess.some(v => v !== null);
    $('clearBtn').hidden = !canDraw();
    $('submitBtn').hidden = revealed() || !playing;
    $('submitBtn').disabled = !canDraw() || draw.guess.some(v => v === null);
    $('submitBtn').textContent = draw.submitted ? 'Locked in ✓' : 'Lock in my line';
    drawChart();
  }

  function drawChart() {
    const svg = $('chart');
    const r = A.state.round, c = chart();
    // Fill whatever room the screen gives the chart.
    W = Math.max(300, Math.round(svg.parentElement.clientWidth || 800));
    H = Math.max(260, Math.round(svg.parentElement.clientHeight || W * 0.5));
    M = compact() ? { l: 50, r: 64, t: 16, b: 34 } : { l: 74, r: 120, t: 18, b: 40 };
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

    // The part players have to guess
    const lastKnownX = sx(c.x[c.reveal - 1]);
    el('rect', { x: lastKnownX, y: M.t, width: W - M.r - lastKnownX, height: H - M.t - M.b, class: 'unknown' }, svg);
    for (let i = c.reveal; i < c.x.length; i++) {
      el('line', { x1: sx(c.x[i]), x2: sx(c.x[i]), y1: M.t, y2: H - M.b, class: 'guide' }, svg);
    }
    if (!revealed()) {
      el('text', { x: (lastKnownX + W - M.r) / 2, y: M.t + 28, class: 'unknown-label', 'text-anchor': 'middle' }, svg).textContent = '?';
    }

    // X labels, skipping some when crowded
    const xLabels = [];
    c.x.forEach((xv, i) => {
      const x = sx(xv);
      const isEnd = i === c.x.length - 1;
      const last = xLabels[xLabels.length - 1];
      if (last && x - last.x < 46) {
        if (!isEnd) return;
        xLabels.pop();
      }
      xLabels.push({ x, text: c.labels ? c.labels[i] : xv });
    });
    for (const l of xLabels) el('text', { x: l.x, y: H - M.b + 22, class: 'tick', 'text-anchor': 'middle' }, svg).textContent = l.text;

    // Known start of the line
    const known = c.y.slice(0, c.reveal).map((v, i) => [sx(c.x[i]), sy(v)]);
    el('path', { d: linePath(known), class: 'known' }, svg);
    known.forEach(p => el('circle', { cx: p[0], cy: p[1], r: 4, class: 'known-dot' }, svg));
    const anchor = known[known.length - 1];
    const myColor = (A.me() || {}).color || '#888';

    if (!revealed()) {
      const pts = [draw.guess[0] !== null ? anchor : null]
        .concat(draw.guess.map((v, i) => v === null ? null : [sx(c.x[c.reveal + i]), sy(v)]));
      el('path', { d: linePath(pts), class: 'guess mine', stroke: myColor }, svg);
      let last = -1;
      draw.guess.forEach((v, i) => {
        if (v === null) return;
        last = i;
        el('circle', { cx: sx(c.x[c.reveal + i]), cy: sy(v), r: 3.5, fill: myColor }, svg);
      });
      if (last >= 0 && !draw.submitted) {
        const x = sx(c.x[c.reveal + last]), y = sy(draw.guess[last]);
        el('text', { x: x + 8, y: y - 10, class: 'live-value' }, svg).textContent = fmt(c, draw.guess[last]);
      }
      return;
    }

    // Reveal, in order: the real line draws itself first, then everyone's guesses appear one at a time.
    // Times are measured from when the reveal started, so live updates don't restart the show.
    if (revealAt.key !== draw.key) revealAt = { key: draw.key, t: performance.now() };
    const since = (performance.now() - revealAt.t) / 1000;
    const TRUTH = 1.8, FIRST = 2.4, EACH = 0.7;
    const guesses = r.data.guesses || {};
    const endLabels = [];
    const players = A.state.players.filter(p => guesses[p.id]);
    // Everyone else first, your own line last
    players.sort((a, b) => (a.id === A.myId()) - (b.id === A.myId()));
    const guessLayer = el('g', {}, svg);
    players.forEach((p, k) => {
      const g = guesses[p.id];
      const pts = [anchor].concat(g.map((v, i) => [sx(c.x[c.reveal + i]), sy(v)]));
      const delay = FIRST + k * EACH - since;
      const style = `animation-delay: ${delay.toFixed(2)}s`;
      el('path', { d: linePath(pts), class: 'guess appear' + (p.id === A.myId() ? ' mine' : ''), stroke: p.color, style }, guessLayer);
      const end = pts[pts.length - 1];
      el('circle', { cx: end[0], cy: end[1], r: 5, fill: p.color, class: 'appear', style }, guessLayer);
      const name = compact() && p.name.length > 7 ? p.name.slice(0, 6) + '…' : p.name;
      endLabels.push({ y: end[1], text: name, color: p.color, cls: 'end-name appear', style });
    });

    const truth = c.y.map((v, i) => [sx(c.x[i]), sy(v)]).slice(c.reveal - 1);
    el('path', { d: linePath(truth), class: 'truth-glow appear', style: `animation-delay: ${(TRUTH - since).toFixed(2)}s` }, svg);
    const truthPath = el('path', { d: linePath(truth), class: 'truth' }, svg);
    if (since < TRUTH) {
      const len = truthPath.getTotalLength();
      truthPath.style.strokeDasharray = len;
      truthPath.style.strokeDashoffset = len * (1 - since / TRUTH);
      truthPath.getBoundingClientRect();
      truthPath.style.transition = `stroke-dashoffset ${(TRUTH - since).toFixed(2)}s ease-in-out`;
      truthPath.style.strokeDashoffset = 0;
    }
    truth.slice(1).forEach((p, i) => {
      const dot = el('circle', { cx: p[0], cy: p[1], r: 4.5, class: 'truth-dot appear', style: `animation-delay: ${(TRUTH * (i + 1) / truth.length - since).toFixed(2)}s` }, svg);
      el('title', {}, dot).textContent = `${c.labels ? c.labels[c.reveal + i] : c.x[c.reveal + i]}: ${fmt(c, c.y[c.reveal + i])}`;
    });
    endLabels.push({ y: truth[truth.length - 1][1], text: 'Real: ' + fmt(c, c.y[c.y.length - 1]), color: null, cls: 'truth-label appear', style: `animation-delay: ${(TRUTH - since).toFixed(2)}s` });
    placeLabels(svg, endLabels, sx(c.x[c.x.length - 1]) + 8);
    // Say what's happening while it plays out
    // The fact check: the real numbers, how much they changed, and where anyone can see the data
    $('chartSource').textContent = since < TRUTH ? 'Here\'s the real line…' : '';
    clearTimeout(drawChart.t);
    if (since < TRUTH) drawChart.t = setTimeout(() => { $('chartSource').textContent = ''; }, (TRUTH - since) * 1000);
    showFact(c, Math.max(0, TRUTH - since));
  }

  function factLine(c) {
    const i0 = c.reveal - 1, i1 = c.y.length - 1;
    const at = i => (c.labels ? c.labels[i] : c.x[i]);
    const v0 = c.y[i0], v1 = c.y[i1], diff = v1 - v0;
    const up = diff >= 0 ? 'up' : 'down';
    let change;
    if (c.suffix === '%') change = `${up} ${Math.abs(diff).toFixed(1)} percentage points`;
    else if (v0 <= 0 || c.suffix === '°C' || c.labels) change = `${up} ${fmt(c, Math.abs(diff))}`;
    else change = `${up} ${Math.abs(diff / v0 * 100).toFixed(0)}%`;
    return `<b>${A.escape(String(at(i0)))}:</b> ${A.escape(fmt(c, v0))} → <b>${A.escape(String(at(i1)))}:</b> ${A.escape(fmt(c, v1))} <span class="fact-change ${up}">${change}</span>`;
  }
  function showFact(c, delay) {
    const box = $('chartFact');
    const html = `<div class="fact-title">📎 Fact check</div>
      <div class="fact-line">${factLine(c)}</div>
      ${c.fact ? `<div class="fact-note">${A.escape(c.fact)}</div>` : ''}
      <div class="fact-source">Source: ${A.escape(c.source)}${c.link ? ` · <a href="${A.escape(c.link)}" target="_blank" rel="noopener">See the data ↗</a>` : ''}</div>`;
    if (box.dataset.key !== draw.key) {
      box.dataset.key = draw.key;
      box.innerHTML = html;
      box.hidden = false;
      box.style.animationDelay = delay.toFixed(2) + 's';
      box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    }
  }

  // Labels sit in the right margin, nudged apart so none overlap.
  function placeLabels(svg, labels, x) {
    const gap = compact() ? 13 : 15;
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + gap);
    const overflow = labels.length ? labels[labels.length - 1].y - (H - M.b) : 0;
    if (overflow > 0) labels.forEach(l => { l.y -= overflow; });
    for (let i = labels.length - 2; i >= 0; i--) labels[i].y = Math.min(labels[i].y, labels[i + 1].y - gap);
    for (const l of labels) el('text', { x, y: l.y + 4, class: l.cls, fill: l.color, style: l.style }, svg).textContent = l.text;
  }

  // ---------- drawing input ----------
  function pointerData(e) {
    const svg = $('chart');
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = chart();
    const { ix, iy } = scales(c);
    return { x: ix(p.x), y: Math.min(c.yMax, Math.max(c.yMin, iy(p.y))) };
  }

  function applyPoint(p) {
    const c = chart();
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
    render();
  }

  const svg = $('chart');
  svg.addEventListener('pointerdown', e => {
    if (!canDraw()) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    draw.drawing = true;
    draw.prev = null;
    applyPoint(pointerData(e));
  });
  svg.addEventListener('pointermove', e => {
    if (!draw.drawing || !canDraw()) return;
    e.preventDefault();
    applyPoint(pointerData(e));
  });
  const stop = () => { draw.drawing = false; draw.prev = null; };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  async function submit(values) {
    try {
      await A.api('act', { values });
      draw.submitted = true;
      render();
    } catch (err) { A.toast(err.message); }
  }

  $('clearBtn').onclick = () => {
    if (!canDraw()) return;
    draw.guess = draw.guess.map(() => null);
    render();
  };
  $('submitBtn').onclick = () => {
    if (canDraw() && draw.guess.every(v => v !== null)) submit(draw.guess);
  };

  window.addEventListener('resize', () => {
    if (A.state && A.state.round && A.state.round.mode === 'drawline' && !$('game').hidden) drawChart();
  });

  A.modes.drawline = {
    render,
    sideStatus: () => '✏️',
    // Out of time: send whatever has been drawn, filling gaps from the nearest point.
    tick(left) {
      if (left > 400 || !canDraw() || draw.autoSent || !draw.guess.some(v => v !== null)) return;
      draw.autoSent = true;
      const g = draw.guess.slice();
      for (let i = 1; i < g.length; i++) if (g[i] === null) g[i] = g[i - 1];
      for (let i = g.length - 2; i >= 0; i--) if (g[i] === null) g[i] = g[i + 1];
      submit(g);
    },
  };
})();
