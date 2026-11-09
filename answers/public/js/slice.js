// Mini-game: Fair Split. Cut each object into two halves that WEIGH the same,
// then watch both halves land on a balance scale.
(() => {
  const { $ } = A;
  const O = window.SplitObjects, D = window.DrawObjects;
  const { FW, FH, CUTS } = O;
  const SCALE = { cx: FW / 2, topY: 215, baseY: FH - 14, beam: 540, hang: 140 };
  const SHOW_MS = 3900; // how long each weigh-in stays up before the next object

  let s = null; // local state for the current round
  const round = () => A.state.round;

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (s && s.key === key) return;
    const done = (round().data.cuts || {})[A.myId()];
    s = {
      key, seed: round().data.seed, max: round().data.max,
      objects: Array.from({ length: CUTS }, (_, i) => O.make(round().data.seed, i)),
      index: typeof done === 'number' ? done : 0,
      results: [], drag: null, anim: null, raf: null, sending: false,
    };
  }

  const canCut = () => {
    const m = A.me();
    return A.state.phase === 'playing' && round().mode === 'slice' && m && m.playing && s && s.index < CUTS && !s.anim && !s.sending;
  };

  // ---------- helpers ----------
  const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const lerp = (a, b, t) => a + (b - a) * t;

  function label(ctx, x, y, text, size = 32, color = '#fff', font = 'Lilita One') {
    ctx.font = `${size}px "${font}", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.22;
    ctx.strokeStyle = '#1d1a2e';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function fit(canvas, maxW) {
    const w = maxW || Math.max(280, canvas.parentElement.clientWidth - 12);
    const maxH = maxW ? Infinity : Math.max(260, canvas.parentElement.clientHeight - 12);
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

  // Extend the swipe to a line across the whole mat.
  function fullLine([x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const k = 2000 / len;
    return [x1 - dx * k, y1 - dy * k, x2 + dx * k, y2 + dy * k];
  }

  // Where each half sits: its bounding box, centre and heaviness.
  function halves(obj, line) {
    const c = O.cut(obj, ...line);
    const sides = [1, -1].map(side => {
      const pts = [];
      for (const p of obj.parts) if (p.density > 0) pts.push(...O.clip(p.world, ...line, side));
      if (pts.length < 3) return null;
      const b = D.bbox(pts);
      return { side, b, cx: (b.x0 + b.x1) / 2, grams: side === 1 ? c.leftGrams : c.rightGrams, share: side === 1 ? c.leftShare : c.rightShare };
    }).filter(Boolean);
    sides.sort((a, b) => a.cx - b.cx); // the one further left goes on the left pan
    return { c, sides };
  }

  // ---------- the weigh-in animation ----------
  function drawWeighIn(ctx, now) {
    const a = s.anim, obj = s.objects[a.index];
    const t = now - a.start;
    const { c, sides } = a.h;
    const [x1, y1, x2, y2] = a.line;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;

    // Fade the mat to paper so the scale stands out
    const fade = ease((t - 350) / 500);
    if (fade > 0) { ctx.fillStyle = `rgba(255, 243, 223, ${0.88 * fade})`; D.rr(ctx, 4, 4, FW - 8, FH - 8, 26); ctx.fill(); }

    if (sides.length < 2) {
      // Missed: the object just sits there
      D.drawObject(ctx, obj);
      label(ctx, FW / 2, 60, 'Missed it! +0', 40, '#ff8a8a');
      return;
    }

    // Beam tilt: heavier side goes down, with a wobble as it settles
    const L = sides[0].grams, R = sides[1].grams;
    const target = Math.max(-0.32, Math.min(0.32, ((R - L) / (L + R)) * 2.2));
    const tt = Math.max(0, (t - 1100) / 1000);
    const tilt = t < 1100 ? 0 : target * (1 - Math.exp(-3.2 * tt) * Math.cos(9 * tt));
    const rise = ease((t - 350) / 650);
    ctx.save();
    ctx.translate(0, (1 - rise) * (FH + 100));
    const pans = D.scale(ctx, SCALE.cx, SCALE.baseY, SCALE.topY, SCALE.beam, tilt, { hang: SCALE.hang });
    ctx.restore();
    const lift = (1 - rise) * (FH + 100);
    const shown = pans.map(p => ({ ...p, y: p.y + lift, ey: p.ey + lift }));

    sides.forEach((h, k) => {
      const split = 28 * ease(t / 350);
      const fly = ease((t - 450) / 650);
      const sc = Math.min(1, 190 / h.b.w, 150 / h.b.h);
      const dirx = nx * h.side, diry = ny * h.side;
      // Start: where it was cut, pushed apart. End: sitting in its pan.
      const sx = split * dirx, sy = split * diry;
      const pan = shown[k];
      const panY = pan.y;
      const ex = pan.x - h.cx, ey = panY + 30 - h.b.y1; // nestled into the dish
      const ox = lerp(sx, ex, fly), oy = lerp(sy, ey, fly);
      const k2 = lerp(1, sc, fly);
      ctx.save();
      // scale around the half's bottom-centre so it lands neatly in the pan
      const px = h.cx + ox, py = h.b.y1 + oy;
      ctx.translate(px, py);
      ctx.scale(k2, k2);
      ctx.translate(-px, -py);
      ctx.translate(ox, oy);
      D.drawHalf(ctx, obj, a.line, h.side, { holeColor: fade > 0.5 ? '#fff3df' : '#2f7f5d' });
      ctx.restore();

      if (k === sides.length - 1) D.pans(ctx, shown);
      if (t > 1500) {
        const o = ease((t - 1500) / 300);
        ctx.globalAlpha = o;
        label(ctx, pan.x, pan.y + 78, `${Math.round(h.grams)} g`, 34);
        label(ctx, pan.x, pan.y + 112, `${(h.share * 100).toFixed(1)}%`, 24, '#ffd23f');
        ctx.globalAlpha = 1;
      }
    });

    if (t > 1800) {
      const pts = a.points != null ? a.points : O.points(c.diff, s.max[a.index]);
      const grade = c.diff < 0.01 ? 'Perfect balance!' : c.diff < 0.04 ? 'So close!' : c.diff < 0.1 ? 'Not bad!' : 'Way off!';
      ctx.save();
      const pop = ease((t - 1800) / 300);
      ctx.translate(FW / 2, 70);
      ctx.scale(pop, pop);
      label(ctx, 0, 0, `${grade}  +${pts}`, 42, c.diff < 0.04 ? '#7dffb8' : '#ffd23f');
      ctx.restore();
    }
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
    D.mat(ctx, FW, FH);
    renderHud();
    const now = performance.now();

    if (s.index >= CUTS && !s.anim) {
      ctx.fillStyle = 'rgba(255, 243, 223, 0.85)';
      D.rr(ctx, 4, 4, FW - 8, FH - 8, 26); ctx.fill();
      label(ctx, FW / 2, FH / 2 - 20, '⚖️ All weighed!', 48);
      label(ctx, FW / 2, FH / 2 + 30, 'Waiting for everyone else…', 26, '#fff', 'Patrick Hand');
      return;
    }

    if (s.anim) {
      drawWeighIn(ctx, now);
      if (now - s.anim.start > SHOW_MS && !s.sending) { s.anim = null; s.index++; }
    } else {
      const obj = s.objects[s.index];
      D.drawObject(ctx, obj);
      if (!s.drag && s.index === 0 && !s.results.length) label(ctx, FW / 2, FH - 36, 'Swipe across to cut ✂️', 30);
    }

    // Knife trail while swiping, with the cut line extended across the mat
    if (s.drag && s.drag.pts.length > 1) {
      const pts = s.drag.pts, a = pts[0], b = pts[pts.length - 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 30) {
        const [x1, y1, x2, y2] = fullLine([...a, ...b]);
        ctx.setLineDash([10, 10]);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 16;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    }
    s.raf = requestAnimationFrame(frame);
  }

  function renderHud() {
    const i = Math.min(s.index, CUTS - 1);
    const obj = s.objects[i];
    const title = s.index >= CUTS ? 'All weighed!' : `Split the ${obj.name.toLowerCase()} ${obj.emoji}`;
    if ($('sliceTitle').textContent !== title) {
      $('sliceTitle').textContent = title;
      $('sliceSub').textContent = s.index >= CUTS ? '' : `It weighs ${obj.grams} g. Make both halves weigh the same: heavy parts count more than light ones.`;
    }
    const html = Array.from({ length: CUTS }, (_, k) => {
      const r = s.results[k];
      const cls = r ? (r.diff < 0.04 ? 'ok' : 'meh') : k === s.index ? 'now' : '';
      return `<span class="${cls}" title="${r ? (r.small * 100).toFixed(1) + '% / ' + (100 - r.small * 100).toFixed(1) + '%' : ''}">${r ? Math.round(r.small * 100) + '%' : s.objects[k].emoji}</span>`;
    }).join('');
    if ($('sliceCuts').innerHTML !== html) $('sliceCuts').innerHTML = html;
  }

  // ---------- input ----------
  function toField(e) {
    const rect = $('sliceCanvas').getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width * FW, (e.clientY - rect.top) / rect.height * FH];
  }
  // Swipes can start anywhere around the mat, like a real slice that begins off the board.
  const area = $('mode-slice');
  area.addEventListener('pointerdown', e => {
    if (!canCut()) return;
    e.preventDefault();
    area.setPointerCapture(e.pointerId);
    s.drag = { pts: [toField(e)] };
  });
  area.addEventListener('pointermove', e => { if (s && s.drag) s.drag.pts.push(toField(e)); });
  area.addEventListener('pointerup', async () => {
    if (!s || !s.drag) return;
    const pts = s.drag.pts;
    s.drag = null;
    if (!canCut() || pts.length < 2) return;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) { A.toast('Swipe all the way across'); return; }
    const line = fullLine([...a, ...b]);
    const index = s.index, key = s.key;
    s.anim = { index, line, start: performance.now(), points: null, h: halves(s.objects[index], line) };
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
  });
  area.addEventListener('pointercancel', () => { if (s) s.drag = null; });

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
    const objs = Array.from({ length: CUTS }, (_, i) => O.make(r.data.seed, i));
    $('sliceResults').innerHTML = `<div class="slice-boards compare-row">${objs.map((o, i) => `
      <div class="slice-board"><canvas data-i="${i}"></canvas><div class="muted small center">${o.emoji} ${A.escape(o.name)} · ${o.grams} g</div></div>`).join('')}</div>
      ${A.resultCards(players.slice().sort((a, b) => (r.points[b.id] || 0) - (r.points[a.id] || 0)), r.points, p =>
        Array.from({ length: CUTS }, (_, i) => {
          const c = (cuts[p.id] || [])[i];
          if (!c) return '<span class="muted">—</span>';
          const pct = (c.small * 100).toFixed(1);
          return `<span class="${best[i] === p.id ? 'best' : ''}" title="${pct}% / ${(100 - c.small * 100).toFixed(1)}%">${pct}%${best[i] === p.id ? '⚖️' : ''}</span>`;
        }))}`;
    $('sliceResults').querySelectorAll('canvas').forEach(cv => {
      const i = Number(cv.dataset.i), o = objs[i];
      const { sc, dpr } = fit(cv, 340);
      const ctx = cv.getContext('2d');
      ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
      D.mat(ctx, FW, FH);
      D.drawObject(ctx, o);
      // Everyone's cut, clipped to the object
      ctx.save();
      ctx.beginPath();
      for (const p of o.parts) if (p.density > 0) { p.world.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
      ctx.clip('nonzero');
      for (const p of players) {
        const c = (cuts[p.id] || [])[i];
        if (!c) continue;
        ctx.strokeStyle = '#1d1a2e'; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(c.line[0], c.line[1]); ctx.lineTo(c.line[2], c.line[3]); ctx.stroke();
        ctx.strokeStyle = p.color; ctx.lineWidth = 6;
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
    // For automated tests: the current object and its fair cut through the middle, in screen pixels.
    fruitBox() {
      if (!s || s.index >= CUTS || s.anim) return null;
      const o = s.objects[s.index];
      const rect = $('sliceCanvas').getBoundingClientRect();
      const k = rect.width / FW;
      const pts = o.parts.filter(p => p.density > 0).flatMap(p => p.world);
      const b = D.bbox(pts);
      return { x: rect.left + (b.x0 + b.w / 2) * k, y: rect.top + (b.y0 + b.h / 2) * k, w: b.w * k, h: b.h * k, index: s.index, name: o.name };
    },
  };
})();
