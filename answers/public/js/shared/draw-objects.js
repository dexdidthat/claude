// Drawing for Fair Split: the cutting mat, the objects (in sticker style) and the balance scale.
window.DrawObjects = (() => {
  const INK = '#1d1a2e';

  function path(ctx, poly) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  function bbox(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }

  // A green self-healing cutting mat with a measuring grid.
  function mat(ctx, w, h) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3e9b73'); g.addColorStop(1, '#2f7f5d');
    ctx.fillStyle = g;
    rr(ctx, 4, 4, w - 8, h - 8, 26);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    for (let x = 30; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 30; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5;
    for (let x = 150; x < w; x += 150) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 150; y < h; y += 150) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // Ruler ticks along the edges
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
    for (let x = 30; x < w; x += 30) { const l = x % 150 ? 8 : 16; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, 4 + l); ctx.moveTo(x, h - 4); ctx.lineTo(x, h - 4 - l); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    rr(ctx, 4, 4, w - 8, h - 8, 26);
    ctx.stroke();
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Patterns are drawn in the object's own coordinates, clipped to the part.
  function pattern(ctx, part, b, lw) {
    const st = part.style, pc = st.pc || 'rgba(0,0,0,.2)';
    const { x0, y0, x1, y1, w, h } = b;
    ctx.strokeStyle = pc; ctx.fillStyle = pc; ctx.lineWidth = 2 * lw;
    const line = (ax, ay, bx, by) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
    switch (st.pattern) {
      case 'diamond': {
        const s = 26, ext = w + h;
        for (let k = -ext; k <= ext; k += s) { line(x0 + k, y0, x0 + k + h, y1); line(x0 + k, y1, x0 + k + h, y0); }
        for (let i = x0; i < x1; i += s) for (let j = y0; j < y1; j += s) { ctx.beginPath(); ctx.ellipse(i + s / 2, j, 3, 2, 0, 0, 7); ctx.fill(); }
        break;
      }
      case 'ribs': { const n = Math.max(3, Math.round(w / 34)); for (let i = 1; i < n; i++) { const x = x0 + (w * i) / n; ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x0 + w / 2 + (x - x0 - w / 2) * 1.25, y0 + h / 2, x, y1); ctx.stroke(); } break; }
      case 'rings': for (let y = y0 + 18; y < y1; y += 22) line(x0, y + Math.sin(y) * 3, x1, y - Math.sin(y) * 3); break;
      case 'grain': for (let x = x0 + 5; x < x1; x += 9) { ctx.beginPath(); for (let y = y0; y <= y1; y += 12) ctx.lineTo(x + Math.sin(y / 30 + x) * 2.5, y); ctx.stroke(); } break;
      case 'speckle': for (let i = 0; i < (w * h) / 450; i++) { const x = x0 + ((i * 97) % 101) / 101 * w, y = y0 + ((i * 61) % 103) / 103 * h; ctx.beginPath(); ctx.arc(x, y, 1.8 * lw + 1, 0, 7); ctx.fill(); } break;
      case 'seeds': for (let x = x0 + 12; x < x1; x += 26) for (let y = y0 + 14; y < y1; y += 26) { ctx.beginPath(); ctx.ellipse(x + ((y / 26) % 2) * 13, y, 3.2, 5, 0.3, 0, 7); ctx.fill(); } break;
      case 'kernels': for (let x = x0 + 10; x < x1; x += 20) for (let y = y0 + 10; y < y1; y += 18) { ctx.beginPath(); ctx.ellipse(x + ((Math.round(y / 18)) % 2) * 10, y, 8, 7, 0, 0, 7); ctx.stroke(); } break;
      case 'spots': for (let i = 0; i < 9; i++) { const x = x0 + w * (0.12 + ((i * 37) % 76) / 100), y = y0 + h * (0.15 + ((i * 53) % 55) / 100); ctx.beginPath(); ctx.arc(x, y, 8 + (i % 3) * 6, 0, 7); ctx.fill(); } break;
      case 'florets': for (let x = x0 + 18; x < x1; x += 34) for (let y = y0 + 18; y < y1; y += 30) { ctx.beginPath(); ctx.arc(x + ((Math.round(y / 30)) % 2) * 17, y, 13, 0, 7); ctx.stroke(); } break;
      case 'vein': { const cx = x0 + w / 2, cy = y0 + h / 2; if (w > h) line(x0, cy, x1, cy); else line(cx, y0, cx, y1); break; }
      case 'swirl': { ctx.lineWidth = 6 * lw; ctx.beginPath(); const cx = x0 + w / 2, cy = y0 + h / 2, R = Math.min(w, h) / 2; for (let a = 0; a < 18; a += 0.15) { const rr2 = (a / 18) * R; ctx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } ctx.stroke(); break; }
      case 'shine': { ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.12); ctx.lineCap = 'round'; line(x0 + w * 0.22, y0 + h * 0.2, x0 + w * 0.22, y0 + h * 0.75); ctx.lineCap = 'butt'; break; }
      case 'net': for (let x = x0; x < x1; x += 16) line(x, y0, x, y1); for (let y = y0; y < y1; y += 16) line(x0, y, x1, y); break;
      case 'pinstripe': ctx.lineWidth = 10; { const y = y0 + h * 0.27; line(x0, y, x1, y); line(x0, y + 16, x1, y + 16); } break;
    }
  }

  // Draw an object (all parts, sticker outlines) using its local coordinates and transform.
  function drawObject(ctx, obj, opts = {}) {
    const [a, b, c, d, e, f] = obj.m;
    ctx.save();
    ctx.transform(a, b, c, d, e, f);
    const lw = 1 / obj.scale;
    // A soft shadow under the whole object
    if (!opts.noShadow) {
      ctx.save();
      ctx.translate(8 * lw, 10 * lw);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (const p of obj.parts) if (p.density > 0 && !p.style.see) { path(ctx, p.local); ctx.fill(); }
      ctx.restore();
    }
    for (const p of obj.parts) {
      const st = p.style;
      path(ctx, p.local);
      if (st.hole) {
        ctx.fillStyle = opts.holeColor || '#2f7f5d';
        ctx.fill();
        ctx.save(); ctx.clip();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 10 * lw; path(ctx, p.local); ctx.stroke();
        ctx.restore();
      } else {
        const b2 = bbox(p.local);
        const g = ctx.createLinearGradient(b2.x0, b2.y0, b2.x1, b2.y1);
        g.addColorStop(0, st.fill); g.addColorStop(1, st.fill2 || st.fill);
        ctx.fillStyle = g;
        ctx.fill();
        if (st.pattern && st.pattern !== 'none') { ctx.save(); ctx.clip(); pattern(ctx, p, b2, lw); ctx.restore(); }
      }
      path(ctx, p.local);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2 * lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // Everything on one side of the cut line, in world coordinates.
  function sideRegion(line, side) {
    const [x1, y1, x2, y2] = line;
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy * side, ny = ux * side, F = 5000;
    // side = 1 is the same side as SplitObjects.clip(..., 1)
    return [[x1 - ux * F, y1 - uy * F], [x2 + ux * F, y2 + uy * F], [x2 + ux * F + nx * F, y2 + uy * F + ny * F], [x1 - ux * F + nx * F, y1 - uy * F + ny * F]];
  }

  function drawHalf(ctx, obj, line, side, opts) {
    ctx.save();
    path(ctx, sideRegion(line, side));
    ctx.clip();
    drawObject(ctx, obj, opts);
    // The fresh cut edge
    ctx.restore();
  }

  // The balance scale. beam = tilt in radians (positive = right side down).
  function scale(ctx, cx, baseY, topY, beamLen, tilt, opts = {}) {
    ctx.save();
    ctx.lineJoin = 'round';
    // Base and post
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    rr(ctx, cx - 110, baseY - 26, 220, 34, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5d8f';
    rr(ctx, cx - 14, topY, 28, baseY - topY - 20, 10); ctx.fill(); ctx.stroke();
    // Beam
    ctx.save();
    ctx.translate(cx, topY);
    ctx.rotate(tilt);
    ctx.fillStyle = '#4d7cff';
    rr(ctx, -beamLen / 2 - 10, -11, beamLen + 20, 22, 11); ctx.fill(); ctx.stroke();
    ctx.restore();
    // Pivot cap
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(cx, topY, 20, 0, 7); ctx.fill(); ctx.stroke();
    // Needle
    ctx.save(); ctx.translate(cx, topY); ctx.rotate(tilt);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(0, -70); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Where the pans hang (drawn later, in front of whatever sits in them)
    const pans = [-1, 1].map(sd => {
      const ex = cx + Math.cos(tilt) * sd * beamLen / 2, ey = topY + Math.sin(tilt) * sd * beamLen / 2;
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex, ey, 7, 0, 7); ctx.fill();
      return { x: ex, y: ey + (opts.hang || 120), ex, ey };
    });
    ctx.restore();
    return pans;
  }

  // Strings and dishes, drawn after the halves so the halves sit inside the pans.
  function pans(ctx, list) {
    ctx.save();
    ctx.lineJoin = 'round';
    for (const { x, y, ex, ey } of list) {
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x - 112, y); ctx.moveTo(ex, ey); ctx.lineTo(x + 112, y); ctx.stroke();
      ctx.fillStyle = '#fff7e3'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 118, y); ctx.lineTo(x + 118, y); ctx.quadraticCurveTo(x + 100, y + 44, x, y + 46); ctx.quadraticCurveTo(x - 100, y + 44, x - 118, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(29,26,46,.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 90, y + 12); ctx.quadraticCurveTo(x, y + 24, x + 90, y + 12); ctx.stroke();
    }
    ctx.restore();
  }

  return { mat, drawObject, drawHalf, scale, pans, path, bbox, rr };
})();
