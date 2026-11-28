// Mini-game: Fair Split. One straight cut: make both halves WEIGH the same.
// Flat and minimal: each object sits inside a ring as a solid silhouette (faded parts are light,
// like a pineapple's leaves; holes weigh nothing). Drag a line across, a blade runs along it,
// the halves slide apart and the split shows big, like 48:52.
(() => {
  const { $ } = A;
  const O = window.SplitObjects;
  const { FW, FH, CUTS, RING } = O;
  const SHOW_MS = 2700; // how long each result stays up before the next object
  const BG = '#121214', GREY = '#7a7a80', GREY_LINE = '#d9d9de';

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
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  const BGc = hex(BG);

  function fit(canvas, maxW) {
    const w = maxW || Math.max(280, canvas.parentElement.clientWidth - 12);
    const maxH = maxW ? Infinity : Math.max(260, canvas.parentElement.clientHeight - 12);
    const sc = Math.min(w / FW, maxH / FH);
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(FW * sc), ch = Math.round(FH * sc);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    }
    return { sc, dpr };
  }

  // Where a line through two points meets the ring
  function ringLine([x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const fx = x1 - RING.x, fy = y1 - RING.y;
    const b = fx * ux + fy * uy, c = fx * fx + fy * fy - RING.r * RING.r, disc = b * b - c;
    if (disc <= 0) return null;
    const t0 = -b - Math.sqrt(disc), t1 = -b + Math.sqrt(disc);
    return [x1 + ux * t0, y1 + uy * t0, x1 + ux * t1, y1 + uy * t1];
  }
  const fullLine = ([x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, k = 2000 / (Math.hypot(dx, dy) || 1); return [x1 - dx * k, y1 - dy * k, x2 + dx * k, y2 + dy * k]; };

  // ---------- drawing ----------
  function ring(ctx) {
    ctx.beginPath(); ctx.arc(RING.x, RING.y, RING.r, 0, Math.PI * 2);
    ctx.strokeStyle = '#3d3d44'; ctx.lineWidth = 7; ctx.stroke();
  }

  // Flat silhouette: each part in its own colour; light parts fade toward the background,
  // holes are cut out. grey = the "other half" after a cut.
  function drawFlat(ctx, obj, grey) {
    const dmax = Math.max(...obj.parts.map(p => p.density));
    for (const p of obj.parts) {
      ctx.beginPath();
      p.world.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      // A negative layer with its own colour isn't a hole, just a lighter material on top (watermelon flesh)
      const d = p.density > 0 ? p.density : p.style.hole ? 0 : dmax + p.density;
      if (d <= 0) { ctx.fillStyle = BG; ctx.fill(); ctx.strokeStyle = grey ? '#55555b' : 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.stroke(); continue; }
      const base = grey ? hex(GREY) : (hex(p.style.fill) || [200, 200, 210]);
      // how solid it looks = how heavy it is
      const solid = 0.35 + 0.65 * Math.min(1, d / dmax);
      ctx.fillStyle = mix(BGc, base, solid * (p.style.see ? 0.55 : 1));
      ctx.fill();
      ctx.strokeStyle = grey ? GREY_LINE : mix(base, [255, 255, 255], 0.45);
      ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  // One side of a cut: clip to the half-plane, nudged apart along the normal
  function drawHalf(ctx, obj, line, side, push, grey) {
    const [x1, y1, x2, y2] = line;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len, ux = (x2 - x1) / len, uy = (y2 - y1) / len, K = 3000;
    ctx.save();
    ctx.translate(nx * side * push, ny * side * push);
    ctx.beginPath();
    ctx.moveTo(x1 - ux * K, y1 - uy * K); ctx.lineTo(x1 + ux * K, y1 + uy * K);
    ctx.lineTo(x1 + ux * K + nx * side * K, y1 + uy * K + ny * side * K); ctx.lineTo(x1 - ux * K + nx * side * K, y1 - uy * K + ny * side * K);
    ctx.closePath(); ctx.clip();
    drawFlat(ctx, obj, grey);
    ctx.restore();
  }

  function dashed(ctx, seg, alpha = 0.8) {
    ctx.save();
    ctx.setLineDash([12, 10]); ctx.strokeStyle = `rgba(235,235,240,${alpha})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(seg[0], seg[1]); ctx.lineTo(seg[2], seg[3]); ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of [[seg[0], seg[1]], [seg[2], seg[3]]]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fillStyle = '#2a2a30'; ctx.fill(); ctx.strokeStyle = `rgba(235,235,240,${alpha})`; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.restore();
  }

  // A little blade that runs along the cut
  function blade(ctx, x, y, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(9, 0, 0, 22); ctx.quadraticCurveTo(-5, 0, 0, -22); ctx.closePath();
    ctx.fillStyle = '#f2f2f5'; ctx.shadowColor = 'rgba(255,255,255,.8)'; ctx.shadowBlur = 14; ctx.fill();
    ctx.restore();
  }

  // ---------- the cut animation ----------
  function drawCut(ctx, now) {
    const a = s.anim, obj = s.objects[a.index], t = now - a.start;
    const seg = a.seg || a.line;
    const [x1, y1, x2, y2] = seg;
    const c = a.c;
    const run = ease(t / 380);
    if (c.small < 0.001) {
      // Missed the object entirely: it shakes, nothing happens
      ctx.save(); ctx.translate(Math.sin(t / 25) * 6 * Math.max(0, 1 - t / 500), 0); drawFlat(ctx, obj); ctx.restore();
      if (t < 380) dashed(ctx, seg, 1 - run);
      return;
    }
    const push = 26 * ease((t - 330) / 450);
    if (t < 330) drawFlat(ctx, obj);
    else {
      // The heavier half stays in colour, the lighter one goes grey
      const heavy = c.leftShare >= c.rightShare ? 1 : -1;
      drawHalf(ctx, obj, a.line, -heavy, push, true);
      drawHalf(ctx, obj, a.line, heavy, push, false);
    }
    if (t < 420) {
      dashed(ctx, seg, 1 - ease((t - 250) / 170));
      blade(ctx, x1 + (x2 - x1) * run, y1 + (y2 - y1) * run, Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2);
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
    ring(ctx);
    const now = performance.now();
    renderHud(now);

    if (s.index >= CUTS && !s.anim) { s.raf = requestAnimationFrame(frame); return; }
    if (s.anim) {
      drawCut(ctx, now);
      if (now - s.anim.start > SHOW_MS && !s.sending) { s.anim = null; s.index++; }
    } else drawFlat(ctx, s.objects[s.index]);

    // The cut line while dragging, running edge to edge of the ring
    if (s.pending && !canCut()) s.pending = null;
    const showConfirm = !!(s.pending && canCut());
    if ($('sliceConfirm').hidden === showConfirm) $('sliceConfirm').hidden = !showConfirm;
    const line = (s.drag && s.drag.b) ? s.drag : s.pending;
    if (line && line.b) {
      const seg = ringLine([...line.a, ...line.b]);
      if (seg && Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]) > 20) dashed(ctx, seg);
    }
    s.raf = requestAnimationFrame(frame);
  }

  // The words under the ring: what to do, then the split, big
  function renderHud(now) {
    const i = Math.min(s.index, CUTS - 1), obj = s.objects[i];
    let html;
    if (s.anim && now - s.anim.start > 650) {
      const c = s.anim.c, r = s.results[s.anim.index];
      if (c.small < 0.001) html = `<div class="fs-ratio miss">Missed it</div><div class="fs-note">+0</div>`;
      else {
        const L = Math.round(Math.min(c.leftShare, c.rightShare) * 100), H = 100 - L;
        const grade = c.diff < 0.01 ? 'Perfect!' : c.diff < 0.03 ? 'So close' : c.diff < 0.08 ? 'Not bad' : 'Way off';
        html = `<div class="fs-ratio"><b>${H}</b><i>:</i><span>${L}</span></div><div class="fs-note">${grade}${r ? ` · +${r.points}` : ''}</div>`;
      }
    } else if (s.index >= CUTS) html = `<div class="fs-ask">All cut. Waiting for everyone else…</div>`;
    else html = `<div class="fs-ask">Cut the <b>${A.escape(obj.name.toLowerCase())}</b> so both sides weigh the same</div><div class="fs-note">Faded parts are lighter · holes weigh nothing</div>`;
    if ($('sliceSay').dataset.html !== html) { $('sliceSay').dataset.html = html; $('sliceSay').innerHTML = html; }
    const dots = Array.from({ length: CUTS }, (_, k) => {
      const r = s.results[k];
      return `<span class="${r ? (r.diff < 0.03 ? 'ok' : 'meh') : k === s.index ? 'now' : ''}">${r ? Math.round(50 + r.diff * 50) + ':' + Math.round(50 - r.diff * 50) : ''}</span>`;
    }).join('');
    if ($('sliceCuts').innerHTML !== dots) $('sliceCuts').innerHTML = dots;
  }

  // ---------- input: press, drag across, let go ----------
  function toField(e) {
    const rect = $('sliceCanvas').getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width * FW, (e.clientY - rect.top) / rect.height * FH];
  }
  const area = $('mode-slice');
  // Drag a line; letting go leaves it on the object so you can check it. Cut ✂ (or Enter) cuts;
  // Redo, or just dragging a new line, replaces it.
  area.addEventListener('pointerdown', e => {
    if (!canCut() || e.target.closest('button')) return;
    e.preventDefault();
    area.setPointerCapture(e.pointerId);
    s.drag = { a: toField(e), b: null };
  });
  area.addEventListener('pointermove', e => { if (s && s.drag) s.drag.b = toField(e); });
  area.addEventListener('pointerup', () => {
    if (!s || !s.drag) return;
    const { a, b } = s.drag;
    s.drag = null;
    if (!canCut() || !b) return;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 40) { A.toast('Drag a line across the shape'); return; }
    s.pending = { a, b };
    pendingUi();
  });
  function pendingUi() { $('sliceConfirm').hidden = !(s && s.pending && canCut()); }
  async function commitCut() {
    if (!s || !s.pending || !canCut()) return;
    const { a, b } = s.pending;
    s.pending = null; pendingUi();
    const line = fullLine([...a, ...b]);
    const index = s.index, key = s.key;
    s.anim = { index, line, seg: ringLine([...a, ...b]), start: performance.now(), c: O.cut(s.objects[index], ...line) };
    s.sending = true;
    try {
      const res = await A.api('act', { cut: index, line });
      if (s.key !== key) return;
      s.results[index] = res;
    } catch (err) {
      if (err.data && typeof err.data.cut === 'number') { s.index = err.data.cut; s.anim = null; }
      A.toast(err.message);
    } finally {
      if (s.key === key) s.sending = false;
    }
  }
  $('sliceCut').addEventListener('click', commitCut);
  $('sliceRedo').addEventListener('click', () => { if (s) { s.pending = null; pendingUi(); } });
  window.addEventListener('keydown', e => {
    if ($('mode-slice').hidden || !s) return;
    if (e.key === 'Enter' && s.pending) { e.preventDefault(); commitCut(); }
    else if ((e.key === 'Escape' || e.key === 'r' || e.key === 'R') && s.pending) { s.pending = null; pendingUi(); }
  });
  area.addEventListener('pointercancel', () => { if (s) s.drag = null; });

  // ---------- reveal: every object with everyone's cut ----------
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
      <div class="slice-board fs-board"><canvas data-i="${i}"></canvas><div class="muted small center">${A.escape(o.name)}</div></div>`).join('')}</div>
      ${A.resultCards(players.slice().sort((a, b) => (r.points[b.id] || 0) - (r.points[a.id] || 0)), r.points, p =>
        Array.from({ length: CUTS }, (_, i) => {
          const c = (cuts[p.id] || [])[i];
          if (!c) return '<span class="muted">—</span>';
          const pct = Math.round(c.small * 100);
          return `<span class="${best[i] === p.id ? 'best' : ''}">${100 - pct}:${pct}${best[i] === p.id ? ' 👑' : ''}</span>`;
        }))}`;
    $('sliceResults').querySelectorAll('canvas').forEach(cv => {
      const i = Number(cv.dataset.i), o = objs[i];
      const { sc, dpr } = fit(cv, 360);
      const ctx = cv.getContext('2d');
      ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
      ctx.fillStyle = BG; ctx.fillRect(0, 0, FW, FH);
      ring(ctx);
      drawFlat(ctx, o);
      for (const p of players) {
        const c = (cuts[p.id] || [])[i];
        const seg = c && ringLine(c.line);
        if (!seg) continue;
        ctx.strokeStyle = p.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(seg[0], seg[1]); ctx.lineTo(seg[2], seg[3]); ctx.stroke();
      }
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
    // For automated tests: the current object's box in screen pixels.
    fruitBox() {
      if (!s || s.index >= CUTS || s.anim) return null;
      const o = s.objects[s.index];
      const rect = $('sliceCanvas').getBoundingClientRect();
      const k = rect.width / FW;
      const pts = o.parts.filter(p => p.density > 0).flatMap(p => p.world);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      return { x: rect.left + (x0 + x1) / 2 * k, y: rect.top + (y0 + y1) / 2 * k, w: (x1 - x0) * k, h: (y1 - y0) * k, index: s.index, name: o.name };
    },
  };
})();
