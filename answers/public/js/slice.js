// Mini-game: Pineapple. Swipe to cut each pineapple exactly in half.
(() => {
  const { $ } = A;
  const P = window.Pineapple;
  const { FW, FH, CUTS } = P;
  const SPLIT_MS = 1700; // how long the halves stay apart before the next fruit

  let s = null; // local state for the current round
  const round = () => A.state.round;

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (s && s.key === key) return;
    const done = (round().data.cuts || {})[A.myId()];
    s = {
      key, seed: round().data.seed, max: round().data.max,
      fruits: Array.from({ length: CUTS }, (_, i) => P.make(round().data.seed, i)),
      index: typeof done === 'number' ? done : 0,
      results: [], drag: null, anim: null, raf: null, sending: false,
    };
  }

  const canCut = () => {
    const m = A.me();
    return A.state.phase === 'playing' && round().mode === 'slice' && m && m.playing && s && s.index < CUTS && !s.anim && !s.sending;
  };

  // ---------- drawing ----------
  function board(ctx, w, h) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c98d55');
    grad.addColorStop(1, '#a8703f');
    ctx.fillStyle = grad;
    roundRect(ctx, 6, 6, w - 12, h - 12, 28);
    ctx.fill();
    // Wood grain
    ctx.save();
    roundRect(ctx, 6, 6, w - 12, h - 12, 28);
    ctx.clip();
    ctx.strokeStyle = 'rgba(90, 50, 20, 0.13)';
    ctx.lineWidth = 2;
    for (let y = 20; y < h; y += 26) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 30) ctx.lineTo(x, y + Math.sin(x / 90 + y / 40) * 6);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(70, 35, 10, 0.35)';
    ctx.lineWidth = 4;
    roundRect(ctx, 6, 6, w - 12, h - 12, 28);
    ctx.stroke();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function polyPath(ctx, poly) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  function crown(ctx, f) {
    const [tx, ty] = f.top, [ux, uy] = f.up;
    const base = Math.atan2(uy, ux);
    const leaves = [[-0.9, 0.55], [0.9, 0.55], [-0.6, 0.8], [0.6, 0.8], [-0.3, 1], [0.3, 1], [0, 1.15]];
    for (const [da, len] of leaves) {
      const a = base + da;
      const L = f.a * 0.95 * len;
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L;
      const nx = -Math.sin(a), ny = Math.cos(a);
      const w = f.a * 0.13;
      const g = ctx.createLinearGradient(tx, ty, ex, ey);
      g.addColorStop(0, '#2f7d3a');
      g.addColorStop(1, '#7cc95a');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#1f5a28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx + nx * w, ty + ny * w);
      ctx.quadraticCurveTo(tx + (ex - tx) * 0.5 + nx * w * 1.2, ty + (ey - ty) * 0.5 + ny * w * 1.2, ex, ey);
      ctx.quadraticCurveTo(tx + (ex - tx) * 0.5 - nx * w * 1.2, ty + (ey - ty) * 0.5 - ny * w * 1.2, tx - nx * w, ty - ny * w);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // The fruit body: golden gradient with the diamond pattern, clipped to `shape`.
  function body(ctx, f, shape) {
    ctx.save();
    polyPath(ctx, shape);
    ctx.clip();
    const g = ctx.createRadialGradient(f.cx - f.a * 0.4, f.cy - f.b * 0.4, f.a * 0.1, f.cx, f.cy, f.b * 1.2);
    g.addColorStop(0, '#ffe07a');
    g.addColorStop(0.55, '#f2b33a');
    g.addColorStop(1, '#c9781b');
    ctx.fillStyle = g;
    ctx.fillRect(f.cx - f.b * 1.6, f.cy - f.b * 1.6, f.b * 3.2, f.b * 3.2);
    // Diamond pattern following the fruit's tilt
    ctx.translate(f.cx, f.cy);
    ctx.rotate(f.angle);
    const step = f.a * 0.32, ext = f.b * 1.6;
    ctx.strokeStyle = 'rgba(140, 80, 10, 0.55)';
    ctx.lineWidth = 2.2;
    for (let k = -ext; k <= ext; k += step) {
      ctx.beginPath(); ctx.moveTo(k - ext, -ext); ctx.lineTo(k + ext, ext); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k + ext, -ext); ctx.lineTo(k - ext, ext); ctx.stroke();
    }
    // Little "eyes" in each diamond
    ctx.fillStyle = 'rgba(110, 60, 10, 0.7)';
    for (let i = -ext; i <= ext; i += step) {
      for (let j = -ext; j <= ext; j += step) {
        ctx.beginPath(); ctx.ellipse(i + step / 2, j, 2.6, 1.6, 0, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }

  function fruit(ctx, f) {
    crown(ctx, f);
    body(ctx, f, f.poly);
    polyPath(ctx, f.poly);
    ctx.strokeStyle = '#8a4f0f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // One half, pushed `off` units away from the cut along the normal.
  function half(ctx, f, poly, nx, ny, off, withCrown) {
    ctx.save();
    ctx.translate(nx * off, ny * off);
    if (withCrown) crown(ctx, f);
    body(ctx, f, poly);
    polyPath(ctx, poly);
    ctx.strokeStyle = '#8a4f0f';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function centroid(poly) {
    let x = 0, y = 0;
    for (const p of poly) { x += p[0]; y += p[1]; }
    return [x / poly.length, y / poly.length];
  }

  function label(ctx, x, y, text, color) {
    ctx.font = '32px "Lilita One", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(30, 15, 5, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color || '#fff';
    ctx.fillText(text, x, y);
  }

  function fit(canvas, maxW) {
    const w = Math.min(maxW || canvas.parentElement.clientWidth, canvas.parentElement.clientWidth);
    const maxH = maxW ? Infinity : Math.max(300, window.innerHeight - 340);
    const sc = Math.min(w / FW, maxH / FH);
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(FW * sc), ch = Math.round(FH * sc);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
    }
    return { sc, dpr };
  }

  // Extend the swipe to a line across the whole board.
  function fullLine([x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const k = 2000 / len;
    return [x1 - dx * k, y1 - dy * k, x2 + dx * k, y2 + dy * k];
  }

  function frame() {
    if (!s) return;
    s.raf = null;
    if (A.state.phase !== 'playing' || round().mode !== 'slice' || $('mode-slice').hidden) return;
    const canvas = $('sliceCanvas');
    const { sc, dpr } = fit(canvas);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
    ctx.clearRect(0, 0, FW, FH);
    board(ctx, FW, FH);
    renderHud();

    if (s.index >= CUTS && !s.anim) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, FW, FH);
      label(ctx, FW / 2, FH / 2 - 14, '🍍 All cut!');
      ctx.font = '22px "Patrick Hand", system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText('Waiting for everyone else…', FW / 2, FH / 2 + 26);
      return;
    }

    if (s.anim) {
      // The two halves slide apart and show their share.
      const a = s.anim, f = s.fruits[a.index];
      const t = Math.min(1, (performance.now() - a.start) / 450);
      const off = 26 * (1 - Math.pow(1 - t, 3));
      const [x1, y1, x2, y2] = a.line;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len, ny = (x2 - x1) / len; // points to the "left" half
      const c = P.cut(f, x1, y1, x2, y2);
      const topSide = (x2 - x1) * (f.top[1] - y1) - (y2 - y1) * (f.top[0] - x1) >= 0;
      if (c.left.length > 2) half(ctx, f, c.left, nx, ny, off, topSide);
      if (c.right.length > 2) half(ctx, f, c.right, -nx, -ny, off, !topSide);
      if (c.left.length < 3 || c.right.length < 3) {
        label(ctx, FW / 2, 60, 'Missed the fruit!', '#ff8a8a');
      } else if (t >= 1) {
        const [lx, ly] = centroid(c.left), [rx, ry] = centroid(c.right);
        label(ctx, lx + nx * off, ly + ny * off, (c.leftShare * 100).toFixed(1) + '%');
        label(ctx, rx - nx * off, ry - ny * off, (c.rightShare * 100).toFixed(1) + '%');
        const pts = a.points != null ? a.points : P.points(c.diff, s.max[a.index]);
        const grade = c.diff < 0.01 ? 'Perfect!' : c.diff < 0.04 ? 'So close!' : c.diff < 0.1 ? 'Not bad' : 'Oof';
        label(ctx, FW / 2, 50, `${grade}  +${pts}`, c.diff < 0.04 ? '#7dffb8' : '#fff');
      }
      if (performance.now() - a.start > SPLIT_MS && !s.sending) {
        s.anim = null;
        s.index = a.index + 1;
      }
    } else {
      fruit(ctx, s.fruits[s.index]);
      if (!s.drag && s.index === 0 && !s.results.length) label(ctx, FW / 2, FH - 40, 'Swipe across to cut ✂️');
    }

    // The knife trail while swiping
    if (s.drag && s.drag.pts.length > 1) {
      const pts = s.drag.pts;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 14;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.lineTo(...pts[pts.length - 1]); ctx.stroke();
    }
    s.raf = requestAnimationFrame(frame);
  }

  function renderHud() {
    const html = Array.from({ length: CUTS }, (_, i) => {
      const r = s.results[i];
      const cls = r ? (r.diff < 0.04 ? 'ok' : 'meh') : i === s.index ? 'now' : '';
      return `<span class="${cls}" title="${r ? (r.small * 100).toFixed(1) + '% / ' + (100 - r.small * 100).toFixed(1) + '%' : ''}">${r ? Math.round(r.small * 100) : '🍍'}</span>`;
    }).join('');
    if ($('sliceCuts').innerHTML !== html) $('sliceCuts').innerHTML = html;
  }

  // ---------- input ----------
  function toField(e) {
    const rect = $('sliceCanvas').getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width * FW, (e.clientY - rect.top) / rect.height * FH];
  }
  const canvas = $('sliceCanvas');
  canvas.addEventListener('pointerdown', e => {
    if (!canCut()) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    s.drag = { pts: [toField(e)] };
  });
  canvas.addEventListener('pointermove', e => {
    if (!s || !s.drag) return;
    s.drag.pts.push(toField(e));
  });
  const end = async e => {
    if (!s || !s.drag) return;
    const pts = s.drag.pts;
    s.drag = null;
    if (!canCut() || pts.length < 2) return;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) { A.toast('Swipe all the way across the pineapple'); return; }
    const line = fullLine([...a, ...b]);
    const index = s.index, key = s.key;
    s.anim = { index, line, start: performance.now(), points: null };
    s.sending = true;
    try {
      const res = await A.api('act', { cut: index, line });
      if (s.key !== key) return;
      s.results[index] = res;
      s.anim.points = res.points;
    } catch (err) {
      if (err.data && typeof err.data.cut === 'number') { s.index = err.data.cut; s.anim = null; }
      A.toast(err.message);
    } finally {
      if (s.key === key) s.sending = false;
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => { if (s) s.drag = null; });

  // ---------- reveal ----------
  function renderResults() {
    const r = round();
    const cuts = r.data.cuts || {};
    const players = A.state.players.filter(p => p.playing);
    const best = Array.from({ length: CUTS }, (_, i) => {
      let id = null, d = Infinity;
      for (const p of players) { const c = (cuts[p.id] || [])[i]; if (c && c.diff < d) { d = c.diff; id = p.id; } }
      return id;
    });
    const box = $('sliceResults');
    box.innerHTML = `<div class="slice-boards">${Array.from({ length: CUTS }, (_, i) => `
      <div class="slice-board"><canvas data-i="${i}"></canvas><div class="muted small center">Pineapple ${i + 1}</div></div>`).join('')}</div>
      <table class="odd-table">
        <thead><tr><th>Player</th>${Array.from({ length: CUTS }, (_, i) => `<th>Pineapple ${i + 1}</th>`).join('')}<th>Points</th></tr></thead>
        <tbody>${players.slice().sort((a, b) => (r.points[b.id] || 0) - (r.points[a.id] || 0)).map(p => `<tr>
          <td><span class="dot" style="background:${p.color}"></span>${A.escape(p.name)}</td>
          ${Array.from({ length: CUTS }, (_, i) => {
            const c = (cuts[p.id] || [])[i];
            if (!c) return '<td class="muted">—</td>';
            const a = (c.small * 100).toFixed(1), b = (100 - c.small * 100).toFixed(1);
            return `<td class="${best[i] === p.id ? 'best' : ''}">${a} / ${b}${best[i] === p.id ? ' 🔪' : ''}</td>`;
          }).join('')}
          <td><b>+${r.points[p.id] || 0}</b></td></tr>`).join('')}
        </tbody>
      </table>`;
    box.querySelectorAll('canvas').forEach(cv => {
      const i = Number(cv.dataset.i);
      const f = P.make(r.data.seed, i);
      const { sc, dpr } = fit(cv, 340);
      const ctx = cv.getContext('2d');
      ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
      board(ctx, FW, FH);
      fruit(ctx, f);
      // Everyone's cut, drawn across the fruit
      ctx.save();
      polyPath(ctx, f.poly);
      ctx.clip();
      for (const p of players) {
        const c = (cuts[p.id] || [])[i];
        if (!c) continue;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(c.line[0], c.line[1]); ctx.lineTo(c.line[2], c.line[3]); ctx.stroke();
      }
      ctx.restore();
    });
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('sliceStage').hidden = revealed;
    $('sliceResults').hidden = !revealed;
    if (revealed) { renderResults(); return; }
    if (!s.raf) frame();
  }

  window.addEventListener('resize', () => { if (s && !s.raf && A.state && A.state.phase === 'playing') frame(); });

  A.modes.slice = {
    render,
    sideStatus: p => {
      const c = (round().data.cuts || {})[p.id];
      return `<small>${typeof c === 'number' ? c : 0}/${CUTS} cut</small>`;
    },
    // For automated tests: the current fruit's middle and size, in screen pixels.
    fruitBox() {
      if (!s || s.index >= CUTS || s.anim) return null;
      const f = s.fruits[s.index];
      const rect = $('sliceCanvas').getBoundingClientRect();
      const k = rect.width / FW;
      return { x: rect.left + f.cx * k, y: rect.top + f.cy * k, a: f.a * k, b: f.b * k, angle: f.angle, index: s.index };
    },
  };
})();
