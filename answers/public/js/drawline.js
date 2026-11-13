// Mini-game: Track Record. Each real chart is a rollercoaster at a theme park at night.
// The start of the track is built (the real data so far); you build the rest by drawing it,
// bet on how sure you are, then a car rides the real track and checkpoints hand out stars.
(() => {
  const { $ } = A;
  const SVGNS = 'http://www.w3.org/2000/svg';
  let W = 800, H = 460, M = { l: 74, r: 120, t: 18, b: 40 };
  let draw = { key: null };
  let ride = { key: null };

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  const round = () => A.state.round;
  const data = () => round().data || {};
  const chart = () => data().chart;
  const player = id => A.state.players.find(p => p.id === id);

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
    const raw = range / count, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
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
  // A smooth curve through the points (so tracks look like real coaster track, not a zigzag)
  function smooth(pts) {
    if (pts.length < 2) return pts.length ? `M${pts[0][0]} ${pts[0][1]}` : '';
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }
  // A seeded random, so every screen draws the same stars and skyline for a chart
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = s => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);

  const stage = () => data().stage;
  const canDraw = () => {
    const m = A.me();
    return A.state && A.state.phase === 'playing' && round().mode === 'drawline' && stage() === 'draw' && m && m.playing && !draw.submitted && A.serverNow() >= data().drawStart - 300;
  };

  // ---------- the scene ----------
  function scenery(svg, c) {
    const defs = el('defs', {}, svg);
    const sky = el('linearGradient', { id: 'trSky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    [['0', '#090c1d'], ['.6', '#161538'], ['1', '#3a1a46']].forEach(([o, col]) => el('stop', { offset: o, 'stop-color': col }, sky));
    const glow = el('filter', { id: 'trGlow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    el('feGaussianBlur', { stdDeviation: 4, result: 'b' }, glow);
    const merge = el('feMerge', {}, glow); el('feMergeNode', { in: 'b' }, merge); el('feMergeNode', { in: 'SourceGraphic' }, merge);
    const bp = el('pattern', { id: 'trBlueprint', width: 18, height: 18, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M18 0H0V18', fill: 'none', stroke: 'rgba(110,180,255,.14)', 'stroke-width': 1 }, bp);
    const stripes = el('pattern', { id: 'trStripes', width: 16, height: 16, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 8, height: 16, fill: '#f2c14e' }, stripes); el('rect', { x: 8, width: 8, height: 16, fill: '#16181f' }, stripes);

    el('rect', { x: 0, y: 0, width: W, height: H, rx: 16, fill: 'url(#trSky)' }, svg);
    const r = rng(hash(c.id));
    for (let i = 0; i < 70; i++) el('circle', { cx: r() * W, cy: r() * (H * 0.6), r: r() < 0.15 ? 1.6 : 0.9, fill: '#fff', opacity: 0.25 + r() * 0.5, class: r() < 0.3 ? 'tr-twinkle' : null }, svg);
    el('circle', { cx: W * 0.86, cy: H * 0.14, r: 22, fill: '#f4ecd2', opacity: 0.85 }, svg);
    // A far-off theme park on the horizon: a Ferris wheel and tent tops with little lights
    const gy = H - M.b;
    const park = el('g', { opacity: 0.2 }, svg);
    const fx = W * 0.62 + r() * W * 0.1, fr = Math.min(H * 0.22, 110), fcy = gy - fr - 8;
    el('circle', { cx: fx, cy: fcy, r: fr, fill: 'none', stroke: '#8f7bd6', 'stroke-width': 3 }, park);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      el('line', { x1: fx, y1: fcy, x2: fx + Math.cos(a) * fr, y2: fcy + Math.sin(a) * fr, stroke: '#8f7bd6', 'stroke-width': 1.2 }, park);
      el('circle', { cx: fx + Math.cos(a) * fr, cy: fcy + Math.sin(a) * fr, r: 3, fill: k % 2 ? '#f2c14e' : '#ff5c7a' }, park);
    }
    el('path', { d: `M${fx - 30} ${gy}L${fx} ${fcy}L${fx + 30} ${gy}`, fill: 'none', stroke: '#8f7bd6', 'stroke-width': 3 }, park);
    for (let k = 0; k < 4; k++) {
      const tx = W * (0.42 + k * 0.12) + r() * 30, tw = 40 + r() * 30, th = 30 + r() * 25;
      el('path', { d: `M${tx - tw / 2} ${gy}L${tx} ${gy - th}L${tx + tw / 2} ${gy}Z`, fill: k % 2 ? '#5b3a7a' : '#7a3a5a' }, park);
      el('circle', { cx: tx, cy: gy - th - 4, r: 2.5, fill: '#f2c14e' }, park);
    }
    // The ground
    el('rect', { x: 0, y: gy, width: W, height: H - gy, fill: '#120f1c' }, svg);
    el('line', { x1: 0, x2: W, y1: gy, y2: gy, stroke: '#2c2440', 'stroke-width': 2 }, svg);
  }

  // A coaster track: crossties, then two silver rails with a dark bed between them
  function track(svg, pts, { color = '#dfe6ee', bed = '#2a2e3a', ties = '#6b4a33', width = 1, glow = false, cls = '', style } = {}) {
    const g = el('g', { class: cls, style, filter: glow ? 'url(#trGlow)' : null }, svg);
    const d = smooth(pts);
    el('path', { d, fill: 'none', stroke: ties, 'stroke-width': 13 * width, 'stroke-dasharray': '3 8', 'stroke-linecap': 'butt' }, g);
    el('path', { d, fill: 'none', stroke: color, 'stroke-width': 8 * width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    el('path', { d, fill: 'none', stroke: bed, 'stroke-width': 4 * width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    return g;
  }
  // Wooden supports from the track down to the ground, with cross-bracing
  function supports(svg, pts, color = '#7a5236', opacity = 1) {
    const g = el('g', { opacity }, svg), gy = H - M.b;
    pts.forEach((p, i) => {
      el('line', { x1: p[0], y1: p[1] + 4, x2: p[0], y2: gy, stroke: color, 'stroke-width': 3 }, g);
      const q = pts[i + 1];
      if (q && gy - Math.max(p[1], q[1]) > 24) {
        const mid = Math.max(p[1], q[1]) + (gy - Math.max(p[1], q[1])) * 0.5;
        el('line', { x1: p[0], y1: mid, x2: q[0], y2: gy - 2, stroke: color, 'stroke-width': 1.6, opacity: 0.7 }, g);
        el('line', { x1: q[0], y1: mid, x2: p[0], y2: gy - 2, stroke: color, 'stroke-width': 1.6, opacity: 0.7 }, g);
      }
    });
  }

  // ---------- render ----------
  function render() {
    const s = A.state, d = data(), c = d.chart;
    const revealedAll = s.phase !== 'playing';
    $('trResults').hidden = !revealedAll;
    document.querySelector('#mode-drawline .chart-wrap').hidden = revealedAll;
    document.querySelector('#mode-drawline .dl-foot').hidden = revealedAll;
    document.querySelector('#mode-drawline .tr-top').hidden = revealedAll;
    if (revealedAll) return renderResults();
    if (!c) return;
    const key = s.code + ':' + round().number + ':' + d.q;
    if (draw.key !== key) {
      draw = { key, guess: new Array(c.x.length - c.reveal).fill(null), submitted: false, prev: null, drawing: false, bet: 'safe' };
      document.querySelectorAll('.tr-bet').forEach(b => b.classList.toggle('on', b.dataset.bet === 'safe'));
    }
    const mine = A.me(), playing = mine && mine.playing;
    if ((d.locked || []).includes(A.myId())) draw.submitted = true;
    const drawing = d.stage === 'draw';

    $('trSteps').innerHTML = Array.from({ length: d.count }, (_, k) => `<span class="${k < d.q || (k === d.q && !drawing) ? 'done' : k === d.q ? 'now' : ''}">Track ${k + 1}</span>`).join('');
    $('chartTitle').textContent = c.title;
    $('chartQuestion').textContent = c.question;
    $('chartUnit').textContent = 'Height = ' + c.unit;
    $('hudTimer').hidden = !drawing;
    const waiting = drawing && A.serverNow() < d.drawStart;
    $('drawHint').hidden = !canDraw() || draw.guess.some(v => v !== null);
    $('trBets').hidden = !drawing || !playing || draw.submitted;
    $('clearBtn').hidden = !drawing || !canDraw();
    $('submitBtn').hidden = !drawing || !playing;
    $('submitBtn').disabled = !canDraw() || draw.guess.some(v => v === null);
    $('submitBtn').textContent = draw.submitted ? 'Locked in ✓' : 'Lock it in';
    if (drawing) { $('chartFact').hidden = true; $('chartFact').dataset.key = ''; $('chartSource').textContent = ''; }
    banner(waiting ? `Track ${d.q + 1} of ${d.count}` : '');
    renderBoard();
    drawScene();
  }

  function banner(text) {
    const b = $('trBanner');
    b.classList.toggle('tr-at-top', data().stage === 'ride');
    if (b.dataset.text === text) return;
    b.dataset.text = text; b.textContent = text; b.hidden = !text;
  }

  function renderBoard() {
    const d = data();
    if (d.stage === 'draw') {
      const locked = new Set(d.locked || []);
      $('trBoard').innerHTML = A.state.players.filter(p => p.playing).map(p => `<span class="${locked.has(p.id) ? 'in' : ''}" style="--c:${p.color}">${locked.has(p.id) ? '✓ ' : ''}${A.escape(p.id === A.myId() ? 'You' : p.name)}</span>`).join('');
    }
  }

  function drawScene() {
    const svg = $('chart'), d = data(), c = d.chart;
    W = Math.max(300, Math.round(svg.parentElement.clientWidth || 800));
    H = Math.max(260, Math.round(svg.parentElement.clientHeight || W * 0.5));
    M = { l: 74, r: 120, t: 26, b: 40 };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const { sx, sy } = scales(c);
    svg.innerHTML = '';
    scenery(svg, c);

    // Height marks on the left, like the "you must be this tall" board
    const step = niceStep(c.yMax - c.yMin, 5);
    for (let v = Math.ceil(c.yMin / step) * step; v <= c.yMax + 1e-9; v += step) {
      const y = sy(v);
      el('line', { x1: M.l, x2: W - M.r, y1: y, y2: y, class: 'tr-grid' }, svg);
      el('text', { x: M.l - 10, y: y + 5, class: 'tr-tick', 'text-anchor': 'end' }, svg).textContent = tickLabel(c, v, step);
    }
    // Years along the ground
    const xl = [];
    c.x.forEach((xv, i) => {
      const x = sx(xv), last = xl[xl.length - 1];
      if (last && x - last.x < 46) { if (i !== c.x.length - 1) return; xl.pop(); } // the last year always shows
      xl.push({ x, text: c.labels ? c.labels[i] : xv });
    });
    for (const l of xl) el('text', { x: l.x, y: H - M.b + 24, class: 'tr-tick', 'text-anchor': 'middle' }, svg).textContent = l.text;

    // The part still to build: a fenced-off construction zone
    const lastKnownX = sx(c.x[c.reveal - 1]), gy = H - M.b;
    const riding = d.stage === 'ride';
    if (!riding) {
      el('rect', { x: lastKnownX, y: M.t, width: W - M.r - lastKnownX, height: gy - M.t, fill: 'url(#trBlueprint)' }, svg);
      for (let i = c.reveal; i < c.x.length; i++) el('line', { x1: sx(c.x[i]), x2: sx(c.x[i]), y1: M.t, y2: gy, class: 'tr-guide' }, svg);
      el('rect', { x: lastKnownX, y: gy - 7, width: W - M.r - lastKnownX, height: 7, fill: 'url(#trStripes)', opacity: 0.85 }, svg);
      const sign = el('g', { transform: `translate(${(lastKnownX + W - M.r) / 2}, ${M.t + 26})` }, svg);
      el('rect', { x: -96, y: -16, width: 192, height: 30, rx: 6, fill: '#f2c14e', stroke: '#16181f', 'stroke-width': 2 }, sign);
      el('text', { y: 5, 'text-anchor': 'middle', class: 'tr-sign' }, sign).textContent = '🚧 UNDER CONSTRUCTION';
    }

    // The built part of the track
    const known = c.y.slice(0, c.reveal).map((v, i) => [sx(c.x[i]), sy(v)]);
    supports(svg, known);
    track(svg, known);
    const anchor = known[known.length - 1];
    // The station at the start, where the cars wait
    el('rect', { x: known[0][0] + 2, y: known[0][1] - 40, width: 44, height: 20, rx: 4, fill: '#5b3a7a', stroke: '#f2c14e', 'stroke-width': 1.5 }, svg);
    el('text', { x: known[0][0] + 24, y: known[0][1] - 26, 'text-anchor': 'middle', class: 'tr-station' }, svg).textContent = 'START';

    if (!riding) {
      // Your track, in neon, as you build it
      const me = A.me() || {}, col = me.color || '#f2c14e';
      const pts = [anchor].concat(draw.guess.map((v, i) => (v === null ? null : [sx(c.x[c.reveal + i]), sy(v)])));
      // Draw each continuous stretch you've built
      let run = [];
      const flush = () => { if (run.length > 1) { supports(svg, run.slice(1), col, 0.35); track(svg, run, { color: col, bed: '#14121f', ties: col, width: 0.9, glow: true }); } run = []; };
      pts.forEach(p => { if (p) run.push(p); else flush(); });
      flush();
      let last = -1;
      draw.guess.forEach((v, i) => { if (v !== null) last = i; });
      if (last >= 0 && !draw.submitted) {
        const x = sx(c.x[c.reveal + last]), y = sy(draw.guess[last]);
        const tag = el('g', { transform: `translate(${x + 10}, ${y - 16})` }, svg);
        const label = fmt(c, draw.guess[last]);
        el('rect', { x: 0, y: -14, width: label.length * 9 + 14, height: 22, rx: 6, fill: '#16181f', stroke: col, 'stroke-width': 1.5 }, tag);
        el('text', { x: 7, y: 2, class: 'tr-live' }, tag).textContent = label;
      }
      return;
    }
    drawRide(svg, c, anchor, sx, sy);
  }

  // ---------- the ride ----------
  function drawRide(svg, c, anchor, sx, sy) {
    const d = data(), res = d.results[d.q] || { players: {} }, guesses = d.guesses || {};
    const timing = d.ride || { start: 1200, perPoint: 450, after: 4200 };
    const t = A.serverNow() - d.rideStart;
    const hidden = c.y.length - c.reveal;
    const passed = Math.max(0, Math.min(hidden, Math.floor((t - timing.start) / timing.perPoint) + 1)); // checkpoints the car has reached
    const done = t > timing.start + hidden * timing.perPoint;

    // Everyone's tracks, faint, in their colors
    const order = A.state.players.filter(p => guesses[p.id]).sort((a, b) => (a.id === A.myId()) - (b.id === A.myId()));
    for (const p of order) {
      const pts = [anchor].concat(guesses[p.id].values.map((v, i) => [sx(c.x[c.reveal + i]), sy(v)]));
      track(svg, pts, { color: p.color, bed: '#14121f', ties: 'transparent', width: p.id === A.myId() ? 0.7 : 0.5, cls: 'tr-ghost' });
    }
    // The real track builds itself as the car rides along it
    const truth = c.y.map((v, i) => [sx(c.x[i]), sy(v)]).slice(c.reveal - 1);
    const progress = Math.max(0, Math.min(1, (t - timing.start) / (hidden * timing.perPoint)));
    const f = progress * (truth.length - 1), k = Math.min(truth.length - 2, Math.floor(f)), u = f - k;
    const head = [truth[k][0] + (truth[k + 1][0] - truth[k][0]) * u, truth[k][1] + (truth[k + 1][1] - truth[k][1]) * u];
    const built = truth.slice(0, k + 1).concat([head]);
    supports(svg, truth.slice(1, passed + 1));
    track(svg, built, { color: '#ffe9a8', bed: '#2a2e3a', ties: '#8a6a3a', glow: true });

    // Checkpoint marks: a star where someone nailed it, a ring where they were close
    for (let i = 0; i < passed; i++) {
      for (const p of order) {
        const r = res.players[p.id];
        if (!r) continue;
        const mark = r.marks[i], gx = sx(c.x[c.reveal + i]), gyv = sy(guesses[p.id].values[i]);
        if (mark === 2) el('text', { x: gx, y: gyv + 6, 'text-anchor': 'middle', class: 'tr-star' }, svg).textContent = '★';
        else if (mark === 1) el('circle', { cx: gx, cy: gyv, r: 6, fill: 'none', stroke: p.color, 'stroke-width': 2 }, svg);
      }
      el('circle', { cx: sx(c.x[c.reveal + i]), cy: sy(c.y[c.reveal + i]), r: 4.5, fill: '#ffe9a8', stroke: '#16181f', 'stroke-width': 1.5 }, svg);
    }

    // The car, riding at the head of the track, tilted to match the slope
    const prev = built.length > 1 ? built[built.length - 2] : truth[0];
    const ang = Math.atan2(head[1] - prev[1], head[0] - prev[0] || 0.001) * 180 / Math.PI;
    const car = el('g', { transform: `translate(${head[0]}, ${head[1]}) rotate(${ang})` }, svg);
    el('rect', { x: -22, y: -22, width: 44, height: 18, rx: 6, fill: '#ff5c7a', stroke: '#16181f', 'stroke-width': 2 }, car);
    el('rect', { x: -18, y: -18, width: 36, height: 5, rx: 2, fill: '#f2c14e' }, car);
    for (const hx of [-10, 3]) el('circle', { cx: hx, cy: -28, r: 6, fill: '#f4d7b8', stroke: '#16181f', 'stroke-width': 1.5 }, car);
    el('path', { d: 'M-15 -33 L-13 -42 M8 -33 L11 -42', stroke: '#f4d7b8', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, car); // hands up!
    for (const wx of [-14, 14]) el('circle', { cx: wx, cy: -3, r: 3.5, fill: '#16181f' }, car);

    // Live scoreboard: stars so far, then points once the car is home
    rideBoard(res, passed, done);
    if (done) {
      showFact(c);
      const best = res.best && player(res.best);
      banner(best ? `🏆 ${best.id === A.myId() ? 'You' : best.name} built the closest track` : '');
    } else banner('');
    if (!drawRide.raf) drawRide.raf = requestAnimationFrame(() => { drawRide.raf = null; if (A.state && A.state.phase === 'playing' && round().mode === 'drawline' && data().stage === 'ride') drawScene(); });
  }

  const BET = { safe: '🙂', sure: '😎', allin: '🔥' };
  function rideBoard(res, passed, done) {
    const rows = Object.entries(res.players).map(([id, r]) => {
      const stars = r.marks.slice(0, passed).filter(m => m === 2).length;
      return { id, r, stars };
    }).sort((a, b) => done ? b.r.points - a.r.points : b.stars - a.stars);
    $('trBoard').innerHTML = rows.map(({ id, r, stars }) => {
      const p = player(id);
      if (!p) return '';
      return `<span class="row ${done && r.busted ? 'bust' : ''}" style="--c:${p.color}">${BET[r.bet]} <b>${A.escape(id === A.myId() ? 'You' : p.name)}</b> <i>★${stars}</i>${done ? ` <em>${r.busted ? 'BUST ' : ''}+${r.points}</em>` : ''}</span>`;
    }).join('') || '<span>Nobody built a track</span>';
  }

  function factLine(c) {
    const i0 = c.reveal - 1, i1 = c.y.length - 1;
    const at = i => (c.labels ? c.labels[i] : c.x[i]);
    const v0 = c.y[i0], v1 = c.y[i1], diff = v1 - v0, up = diff >= 0 ? 'up' : 'down';
    let change;
    if (c.suffix === '%') change = `${up} ${Math.abs(diff).toFixed(1)} percentage points`;
    else if (v0 <= 0 || c.suffix === '°C' || c.labels) change = `${up} ${fmt(c, Math.abs(diff))}`;
    else change = `${up} ${Math.abs(diff / v0 * 100).toFixed(0)}%`;
    return `<b>${A.escape(String(at(i0)))}:</b> ${A.escape(fmt(c, v0))} → <b>${A.escape(String(at(i1)))}:</b> ${A.escape(fmt(c, v1))} <span class="fact-change ${up}">${change}</span>`;
  }
  function showFact(c) {
    const box = $('chartFact');
    if (box.dataset.key === draw.key) return;
    box.dataset.key = draw.key;
    box.innerHTML = `<div class="fact-line">${factLine(c)}</div>${c.fact ? `<div class="fact-note">${A.escape(c.fact)}</div>` : ''}
      <div class="fact-source">Source: ${A.escape(c.source)}${c.link ? ` · <a href="${A.escape(c.link)}" target="_blank" rel="noopener">See the data ↗</a>` : ''}</div>`;
    box.hidden = false;
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  }

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('trResults').innerHTML = A.resultCards(players, pts, p => {
      const rs = d.results.map(r => r.players[p.id]).filter(Boolean);
      const stars = rs.reduce((n, r) => n + r.stars, 0), busts = rs.filter(r => r.busted).length, wins = d.results.filter(r => r.best === p.id).length;
      return [`<span class="${stars ? 'best' : ''}">★ ${stars} star${stars === 1 ? '' : 's'}</span>`, wins ? `<span class="best">🏆 closest ${wins}×</span>` : '', busts ? `<span class="miss">💥 busted ${busts}×</span>` : ''];
    }) + `<div class="bp-recap">${d.results.map(r => `<div><small>Track</small><b>${A.escape(r.title)}</b></div>`).join('')}</div>`;
  }

  // ---------- building the track ----------
  function pointerData(e) {
    const svg = $('chart'), pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = chart(), { ix, iy } = scales(c);
    return { x: ix(p.x), y: Math.min(c.yMax, Math.max(c.yMin, iy(p.y))) };
  }
  function applyPoint(p) {
    const c = chart(), prev = draw.prev || p;
    const lo = Math.min(prev.x, p.x), hi = Math.max(prev.x, p.x);
    for (let i = c.reveal; i < c.x.length; i++) {
      const xv = c.x[i];
      if (xv >= lo && xv <= hi) { const t = hi === lo ? 1 : (xv - prev.x) / (p.x - prev.x); draw.guess[i - c.reveal] = prev.y + (p.y - prev.y) * t; }
    }
    let best = -1, bestDist = Infinity;
    for (let i = c.reveal; i < c.x.length; i++) { const dd = Math.abs(c.x[i] - p.x); if (dd < bestDist) { bestDist = dd; best = i; } }
    const span = (c.x[c.x.length - 1] - c.x[0]) / (c.x.length - 1);
    if (best >= 0 && bestDist <= span * 0.6) draw.guess[best - c.reveal] = p.y;
    draw.prev = p;
    render();
  }
  const svg = $('chart');
  svg.addEventListener('pointerdown', e => {
    if (!canDraw()) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId);
    draw.drawing = true; draw.prev = null;
    applyPoint(pointerData(e));
  });
  svg.addEventListener('pointermove', e => { if (draw.drawing && canDraw()) { e.preventDefault(); applyPoint(pointerData(e)); } });
  const stop = () => { draw.drawing = false; draw.prev = null; };
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);

  document.querySelectorAll('.tr-bet').forEach(b => b.addEventListener('click', () => {
    draw.bet = b.dataset.bet;
    document.querySelectorAll('.tr-bet').forEach(x => x.classList.toggle('on', x === b));
  }));
  async function submit(values) {
    try { await A.api('act', { q: data().q, values, bet: draw.bet || 'safe' }); draw.submitted = true; render(); } catch (err) { A.toast(err.message); }
  }
  $('clearBtn').onclick = () => { if (canDraw()) { draw.guess = draw.guess.map(() => null); render(); } };
  $('submitBtn').onclick = () => { if (canDraw() && draw.guess.every(v => v !== null)) submit(draw.guess); };
  window.addEventListener('resize', () => { if (A.state && A.state.round && round().mode === 'drawline' && !$('game').hidden && chart()) drawScene(); });
  // Keep the "Track 2 of 3" banner and lock-ins fresh during the lead-in
  setInterval(() => { if (A.state && A.state.phase === 'playing' && round().mode === 'drawline' && data().stage === 'draw' && !draw.drawing) render(); }, 500);

  A.modes.drawline = {
    render,
    sideStatus: p => {
      const d = data();
      if (d.stage === 'draw') return (d.locked || []).includes(p.id) ? '✓ built' : '🚧 building';
      const r = d.results && d.results[d.q] && d.results[d.q].players[p.id];
      return r ? `★${r.stars}` : '';
    },
    // Out of time: send whatever has been built, filling gaps from the nearest point.
    tick(left) {
      if (data().stage !== 'draw' || left > 400 || !canDraw() || draw.autoSent || !draw.guess.some(v => v !== null)) return;
      draw.autoSent = true;
      const g = draw.guess.slice();
      for (let i = 1; i < g.length; i++) if (g[i] === null) g[i] = g[i - 1];
      for (let i = g.length - 2; i >= 0; i--) if (g[i] === null) g[i] = g[i + 1];
      submit(g);
    },
  };
})();
