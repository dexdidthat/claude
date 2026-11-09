// Drawing for Fair Split: the cutting mat, realistic-looking objects and the balance scale.
// Each object is painted once (materials, lighting, soft shadow) into an image and reused,
// so all the detail costs nothing while the halves fly around.
window.DrawObjects = (() => {
  const LIGHT = (() => { const x = -0.5, y = -0.86, l = Math.hypot(x, y); return [x / l, y / l]; })(); // from the top-left

  function path(ctx, poly) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  function bbox(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // ---------- the cutting mat ----------
  function mat(ctx, w, h) {
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3f9a74'); g.addColorStop(1, '#2c7a5a');
    ctx.fillStyle = g;
    rr(ctx, 4, 4, w - 8, h - 8, 26);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 1;
    for (let x = 30; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 30; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5;
    for (let x = 150; x < w; x += 150) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 150; y < h; y += 150) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2;
    for (let x = 30; x < w; x += 30) { const l = x % 150 ? 8 : 16; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, 4 + l); ctx.moveTo(x, h - 4); ctx.lineTo(x, h - 4 - l); ctx.stroke(); }
    // A soft overhead light
    const v = ctx.createRadialGradient(w * 0.35, h * 0.25, 50, w / 2, h / 2, w * 0.75);
    v.addColorStop(0, 'rgba(255,255,255,.08)'); v.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = '#1d1a2e'; ctx.lineWidth = 4;
    rr(ctx, 4, 4, w - 8, h - 8, 26);
    ctx.stroke();
  }

  // ---------- lighting helpers (all in the part's own coordinates, already clipped) ----------
  // Light direction in the object's own coordinates, so a tilted object is still lit from the top-left.
  function localLight(obj) {
    const [a, b, c, d] = obj.m, det = a * d - b * c;
    const x = (d * LIGHT[0] - c * LIGHT[1]) / det, y = (-b * LIGHT[0] + a * LIGHT[1]) / det, l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  }
  // Round things get a spherical shade, long things a cylindrical one.
  function volume(ctx, b, L, hl = 0.32, dk = 0.5) {
    const long = Math.max(b.w, b.h) / Math.max(1, Math.min(b.w, b.h));
    let g;
    if (long > 1.8) {
      const alongX = b.w > b.h;
      const s = alongX ? (L[1] < 0 ? 1 : -1) : (L[0] < 0 ? 1 : -1);
      g = alongX
        ? (s > 0 ? ctx.createLinearGradient(0, b.y0, 0, b.y1) : ctx.createLinearGradient(0, b.y1, 0, b.y0))
        : (s > 0 ? ctx.createLinearGradient(b.x0, 0, b.x1, 0) : ctx.createLinearGradient(b.x1, 0, b.x0, 0));
      g.addColorStop(0, `rgba(0,0,0,${dk * 0.5})`);
      g.addColorStop(0.12, `rgba(255,255,255,${hl * 0.4})`);
      g.addColorStop(0.3, `rgba(255,255,255,${hl})`);
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(0.82, `rgba(0,0,0,${dk * 0.55})`);
      g.addColorStop(1, `rgba(0,0,0,${dk})`);
    } else {
      const R = Math.max(b.w, b.h) * 0.72;
      g = ctx.createRadialGradient(b.cx + L[0] * b.w * 0.3, b.cy + L[1] * b.h * 0.3, R * 0.04, b.cx, b.cy, R);
      g.addColorStop(0, `rgba(255,255,255,${hl})`);
      g.addColorStop(0.35, `rgba(255,255,255,${hl * 0.15})`);
      g.addColorStop(0.65, 'rgba(0,0,0,0.05)');
      g.addColorStop(1, `rgba(0,0,0,${dk})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(b.x0 - 10, b.y0 - 10, b.w + 20, b.h + 20);
  }
  function specular(ctx, b, L, size = 0.18, alpha = 0.8) {
    const long = Math.max(b.w, b.h) / Math.max(1, Math.min(b.w, b.h));
    const x = b.cx + L[0] * b.w * (long > 1.8 && b.h > b.w ? 0.28 : 0.3), y = b.cy + L[1] * b.h * (long > 1.8 && b.w > b.h ? 0.28 : 0.3);
    const rx = (long > 1.8 && b.h > b.w ? b.w * 0.12 : Math.min(b.w, b.h) * size), ry = (long > 1.8 && b.w > b.h ? b.h * 0.12 : Math.min(b.w, b.h) * size);
    const sx = long > 1.8 && b.h > b.w ? 1 : long > 1.8 ? b.w / b.h * 0.6 : 1.2;
    const sy = long > 1.8 && b.h > b.w ? b.h / b.w * 0.6 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.4, `rgba(255,255,255,${alpha * 0.35})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(rx, ry), 0, 7); ctx.fill();
    ctx.restore();
  }
  // Darken just inside the edge, like light falling off a rounded surface.
  function rim(ctx, poly, b, alpha = 0.22) {
    const m = Math.min(b.w, b.h);
    path(ctx, poly);
    ctx.strokeStyle = `rgba(0,0,0,${alpha * 0.6})`; ctx.lineWidth = m * 0.16; ctx.stroke();
    ctx.strokeStyle = `rgba(0,0,0,${alpha})`; ctx.lineWidth = m * 0.06; ctx.stroke();
  }
  function line(ctx, ax, ay, bx, by) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
  function dot(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

  // ---------- materials ----------
  // Each paints texture on top of the base colour and says how shiny the surface is.
  const M = {
    pineapple(ctx, p, b, L, R) {
      // Individual scales in a diagonal grid, each with its own shading and a spiky tip
      const s = Math.max(30, b.w / 5.2);
      for (let j = b.y0 - s; j < b.y1 + s; j += s * 0.62) {
        const row = Math.round((j - b.y0) / (s * 0.62));
        for (let i = b.x0 - s; i < b.x1 + s; i += s) {
          const x = i + (row % 2) * s / 2, y = j;
          const t = (y - b.y0) / b.h;
          const g = ctx.createLinearGradient(x - s / 2, y - s * 0.4, x + s / 2, y + s * 0.4);
          const top = t < 0.25 ? '#c9b54c' : '#f2c25e';
          g.addColorStop(0, top); g.addColorStop(0.55, t < 0.3 ? '#a8902e' : '#dda040'); g.addColorStop(1, '#8a5718');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(x, y - s * 0.42); ctx.lineTo(x + s * 0.52, y); ctx.lineTo(x, y + s * 0.42); ctx.lineTo(x - s * 0.52, y); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(90,50,10,.65)'; ctx.lineWidth = s * 0.07; ctx.stroke();
          ctx.fillStyle = 'rgba(70,40,10,.85)';
          ctx.beginPath(); ctx.moveTo(x - s * 0.08, y - s * 0.12); ctx.lineTo(x, y - s * 0.34); ctx.lineTo(x + s * 0.08, y - s * 0.12); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(120,160,60,.35)'; dot(ctx, x, y + s * 0.05, s * 0.1);
        }
      }
      return { hl: 0.22, dk: 0.55 };
    },
    leaf(ctx, p, b, L) {
      const vertical = b.h > b.w;
      ctx.strokeStyle = 'rgba(230,255,200,.45)'; ctx.lineWidth = Math.min(b.w, b.h) * 0.08;
      if (vertical) line(ctx, b.cx, b.y0, b.cx, b.y1); else line(ctx, b.x0, b.cy, b.x1, b.cy);
      ctx.strokeStyle = 'rgba(20,60,15,.3)'; ctx.lineWidth = Math.min(b.w, b.h) * 0.03;
      const n = 8;
      for (let k = 1; k < n; k++) {
        if (vertical) { const y = b.y0 + (b.h * k) / n; line(ctx, b.cx, y, b.x0, y - b.w * 0.5); line(ctx, b.cx, y, b.x1, y - b.w * 0.5); }
        else { const x = b.x0 + (b.w * k) / n; line(ctx, x, b.cy, x - b.h * 0.5, b.y0); line(ctx, x, b.cy, x - b.h * 0.5, b.y1); }
      }
      return { hl: 0.25, dk: 0.4, gloss: 0.3 };
    },
    stem(ctx, p, b) {
      ctx.strokeStyle = 'rgba(40,25,10,.35)'; ctx.lineWidth = 1.2;
      for (let x = b.x0 + 2; x < b.x1; x += 4) line(ctx, x, b.y0, x + (Math.sin(x) * 3), b.y1);
      return { hl: 0.2, dk: 0.5 };
    },
    pumpkin(ctx, p, b, L) {
      // Deep grooves between the lobes, with lit ridges
      const n = 6;
      for (let k = 0; k <= n; k++) {
        const x = b.x0 + (b.w * k) / n, bulge = (x - b.cx) * 0.18;
        ctx.strokeStyle = 'rgba(120,45,0,.3)'; ctx.lineWidth = b.w * 0.03;
        ctx.beginPath(); ctx.moveTo(b.cx + (x - b.cx) * 0.55, b.y0); ctx.quadraticCurveTo(x + bulge, b.cy, b.cx + (x - b.cx) * 0.55, b.y1); ctx.stroke();
        if (k < n) {
          const xm = x + b.w / n / 2;
          ctx.strokeStyle = 'rgba(255,210,140,.22)'; ctx.lineWidth = b.w * 0.035;
          ctx.beginPath(); ctx.moveTo(b.cx + (xm - b.cx) * 0.6, b.y0 + b.h * 0.1); ctx.quadraticCurveTo(xm + (xm - b.cx) * 0.15, b.cy, b.cx + (xm - b.cx) * 0.6, b.y1 - b.h * 0.1); ctx.stroke();
        }
      }
      return { hl: 0.3, dk: 0.5, gloss: 0.12 };
    },
    carrot(ctx, p, b, L, R) {
      ctx.strokeStyle = 'rgba(140,60,5,.45)'; ctx.lineWidth = 1.6;
      const vertical = b.h > b.w;
      for (let k = 0; k < 26; k++) {
        const t = R(), u = R();
        if (vertical) { const y = b.y0 + t * b.h, x = b.x0 + u * b.w; line(ctx, x - 8, y, x + 8, y + 2); }
        else { const x = b.x0 + t * b.w, y = b.y0 + u * b.h; line(ctx, x, y - 8, x + 2, y + 8); }
      }
      return { hl: 0.28, dk: 0.45, gloss: 0.15 };
    },
    apple(ctx, p, b, L, R) {
      // Yellow streaks running from the stem, little pale dots
      for (let k = 0; k < 28; k++) {
        const a = -Math.PI / 2 + (R() - 0.5) * 2.6, len = b.h * (0.3 + R() * 0.5);
        ctx.strokeStyle = `rgba(${R() < 0.4 ? '235,150,60' : '110,8,18'},${0.05 + R() * 0.07})`;
        ctx.lineWidth = 6 + R() * 10;
        const x0 = b.cx + (R() - 0.5) * b.w * 0.3, y0 = b.y0 + b.h * 0.08;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + Math.cos(a + Math.PI / 2) * 30, y0 + len * 0.5, x0 + Math.cos(a + Math.PI / 2) * b.w * 0.45, y0 + len); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,235,190,.5)';
      for (let k = 0; k < 60; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 1.3);
      return { hl: 0.35, dk: 0.55, gloss: 0.22 };
    },
    pear(ctx, p, b, L, R) {
      ctx.fillStyle = 'rgba(230,120,60,.18)';
      ctx.beginPath(); ctx.ellipse(b.cx + b.w * 0.15, b.cy + b.h * 0.15, b.w * 0.35, b.h * 0.25, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(110,80,30,.45)';
      for (let k = 0; k < 90; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 1 + R());
      return { hl: 0.3, dk: 0.5, gloss: 0.12 };
    },
    strawberry(ctx, p, b, L) {
      for (let y = b.y0 + 14; y < b.y1; y += 22) for (let x = b.x0 + 10 + ((Math.round(y / 22)) % 2) * 11; x < b.x1; x += 22) {
        ctx.fillStyle = 'rgba(110,0,15,.45)'; ctx.beginPath(); ctx.ellipse(x, y, 4.5, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#f2d36b'; ctx.beginPath(); ctx.ellipse(x, y + 0.5, 2.3, 3.6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; dot(ctx, x - 1.5, y - 2.5, 1.2);
      }
      return { hl: 0.35, dk: 0.55, gloss: 0.25 };
    },
    eggplant() { return { hl: 0.3, dk: 0.6, gloss: 0.5 }; },
    banana(ctx, p, b, L, R) {
      ctx.strokeStyle = 'rgba(170,120,20,.35)'; ctx.lineWidth = 2;
      const k = b.w > b.h ? 1 : 0;
      for (let i = 1; i < 4; i++) { if (k) line(ctx, b.x0, b.y0 + b.h * i / 4, b.x1, b.y0 + b.h * i / 4); else line(ctx, b.x0 + b.w * i / 4, b.y0, b.x0 + b.w * i / 4, b.y1); }
      ctx.fillStyle = 'rgba(110,70,20,.5)';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(b.x0 + R() * b.w, b.y0 + R() * b.h, 2 + R() * 4, 1.5 + R() * 3, R() * 3, 0, 7); ctx.fill(); }
      return { hl: 0.3, dk: 0.45, gloss: 0.12 };
    },
    tip() { return { hl: 0.1, dk: 0.4 }; },
    broccoli(ctx, p, b, L, R) {
      // Clusters of tiny buds, each lit from the same side
      for (let k = 0; k < (b.w * b.h) / 120; k++) {
        const x = b.x0 + R() * b.w, y = b.y0 + R() * b.h, r = 6 + R() * 9;
        const g = ctx.createRadialGradient(x + L[0] * r * 0.4, y + L[1] * r * 0.4, 0, x, y, r);
        g.addColorStop(0, R() < 0.3 ? '#8fbf5a' : '#5f9a45'); g.addColorStop(0.7, '#2f6b2a'); g.addColorStop(1, 'rgba(20,50,15,.9)');
        ctx.fillStyle = g; dot(ctx, x, y, r);
      }
      return { hl: 0.15, dk: 0.55 };
    },
    stalk(ctx, p, b) {
      ctx.strokeStyle = 'rgba(80,120,40,.3)'; ctx.lineWidth = 2;
      for (let x = b.x0 + 6; x < b.x1; x += 9) line(ctx, x, b.y0, x + 2, b.y1);
      return { hl: 0.3, dk: 0.45 };
    },
    mushcap(ctx, p, b, L, R) {
      for (let k = 0; k < 10; k++) {
        const x = b.x0 + b.w * (0.12 + R() * 0.76), y = b.y0 + b.h * (0.12 + R() * 0.55), r = 7 + R() * 12;
        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
        g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#e6dccb');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, R(), 0, 7); ctx.fill();
      }
      return { hl: 0.35, dk: 0.5, gloss: 0.35 };
    },
    mushstem(ctx, p, b) {
      ctx.strokeStyle = 'rgba(150,130,90,.25)'; ctx.lineWidth = 1.5;
      for (let x = b.x0 + 5; x < b.x1; x += 7) line(ctx, x, b.y0, x + 3, b.y1);
      return { hl: 0.25, dk: 0.4 };
    },
    cone(ctx, p, b) {
      const s = 24;
      for (let k = -b.h; k < b.w + b.h; k += s) {
        ctx.strokeStyle = 'rgba(120,70,20,.55)'; ctx.lineWidth = 4;
        line(ctx, b.x0 + k, b.y0, b.x0 + k + b.h, b.y1); line(ctx, b.x0 + k, b.y1, b.x0 + k + b.h, b.y0);
        ctx.strokeStyle = 'rgba(255,230,180,.35)'; ctx.lineWidth = 1.5;
        line(ctx, b.x0 + k + 3, b.y0, b.x0 + k + 3 + b.h, b.y1);
      }
      return { hl: 0.2, dk: 0.45 };
    },
    icecream(ctx, p, b, L, R) {
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      for (let k = 0; k < 40; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 2 + R() * 3);
      ctx.fillStyle = 'rgba(0,0,0,.07)';
      for (let k = 0; k < 30; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 2 + R() * 4);
      return { hl: 0.3, dk: 0.4, gloss: 0.18 };
    },
    wood(ctx, p, b, L, R) {
      const vertical = b.h > b.w;
      for (let k = 0; k < 26; k++) {
        ctx.strokeStyle = `rgba(${R() < 0.5 ? '90,50,20' : '230,190,130'},${0.15 + R() * 0.2})`;
        ctx.lineWidth = 1 + R() * 2.5;
        const off = R(), wav = 2 + R() * 4, ph = R() * 6;
        ctx.beginPath();
        if (vertical) for (let y = b.y0; y <= b.y1; y += 8) ctx.lineTo(b.x0 + off * b.w + Math.sin(y / 40 + ph) * wav, y);
        else for (let x = b.x0; x <= b.x1; x += 8) ctx.lineTo(x, b.y0 + off * b.h + Math.sin(x / 40 + ph) * wav);
        ctx.stroke();
      }
      return { hl: 0.25, dk: 0.45, gloss: 0.08 };
    },
    steel: metal(['#f5f7fa', '#9aa5b2', '#e4e9ef', '#6d7784', '#c3cbd4']),
    darksteel: metal(['#c4ccd6', '#4f5863', '#9aa4b0', '#353b44', '#7d8794']),
    gold: metal(['#fff1b8', '#c9932a', '#f7d675', '#94661a', '#e3b54a']),
    lid: metal(['#f3dc93', '#a8802a', '#e8c35a', '#7d5a14', '#d4a944']),
    screw(ctx, p, b) {
      metal(['#eef1f4', '#8d97a3', '#d5dbe1', '#646d78', '#b9c1ca'])(ctx, p, b);
      ctx.strokeStyle = 'rgba(40,45,55,.55)'; ctx.lineWidth = 4;
      for (let y = b.y0 + 10; y < b.y1; y += 14) line(ctx, b.x0, y, b.x1, y + 5);
      return { noVolume: true };
    },
    rubber(ctx, p, b) {
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 2;
      const vertical = b.h > b.w;
      for (let k = 6; k < (vertical ? b.h : b.w); k += 7) vertical ? line(ctx, b.x0, b.y0 + k, b.x1, b.y0 + k) : line(ctx, b.x0 + k, b.y0, b.x0 + k, b.y1);
      return { hl: 0.12, dk: 0.4 };
    },
    strings(ctx, p, b) {
      ctx.strokeStyle = 'rgba(240,235,215,.85)'; ctx.lineWidth = 1.6;
      for (let x = b.x0; x < b.x1; x += 13) line(ctx, x, b.y0, x, b.y1);
      for (let y = b.y0; y < b.y1; y += 13) line(ctx, b.x0, y, b.x1, y);
      return { noVolume: true, noRim: true };
    },
    guitar(ctx, p, b, L, R) { M.wood(ctx, p, b, L, R); return { hl: 0.35, dk: 0.45, gloss: 0.35 }; },
    candy(ctx, p, b) {
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.min(b.w, b.h) * 0.07;
      ctx.beginPath();
      for (let a = 0; a < 22; a += 0.12) { const r2 = (a / 22) * Math.min(b.w, b.h) / 2; ctx.lineTo(b.cx + Math.cos(a) * r2, b.cy + Math.sin(a) * r2); }
      ctx.stroke();
      return { hl: 0.35, dk: 0.45, gloss: 0.6 };
    },
    stick() { return { hl: 0.25, dk: 0.35 }; },
    meat(ctx, p, b, L, R) {
      // Roasted, crackly skin
      for (let k = 0; k < 120; k++) {
        ctx.fillStyle = R() < 0.5 ? `rgba(90,35,5,${0.15 + R() * 0.25})` : `rgba(255,200,120,${0.1 + R() * 0.2})`;
        ctx.beginPath(); ctx.ellipse(b.x0 + R() * b.w, b.y0 + R() * b.h, 3 + R() * 9, 2 + R() * 5, R() * 3, 0, 7); ctx.fill();
      }
      return { hl: 0.3, dk: 0.5, gloss: 0.3 };
    },
    bone() { return { hl: 0.35, dk: 0.4 }; },
    wrapper(ctx, p, b) {
      const n = Math.round(b.w / 16);
      for (let k = 0; k <= n; k++) {
        const x = b.x0 + (b.w * k) / n;
        ctx.strokeStyle = k % 2 ? 'rgba(255,255,255,.35)' : 'rgba(20,70,100,.3)'; ctx.lineWidth = 6;
        line(ctx, x, b.y0, b.cx + (x - b.cx) * 0.78, b.y1);
      }
      return { hl: 0.2, dk: 0.4 };
    },
    frosting(ctx, p, b) {
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(b.cx, b.cy - b.h * 0.1, b.w * 0.38, b.h * 0.22, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.strokeStyle = 'rgba(180,80,110,.25)';
      ctx.beginPath(); ctx.ellipse(b.cx, b.cy + b.h * 0.15, b.w * 0.42, b.h * 0.25, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
      return { hl: 0.35, dk: 0.4, gloss: 0.3 };
    },
    cherry() { return { hl: 0.3, dk: 0.6, gloss: 0.85 }; },
    glass(ctx, p, b) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.min(b.w, b.h) * 0.05;
      path(ctx, p.local); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(b.x0 + b.w * 0.18, b.y0 + b.h * 0.08, b.w * 0.08, b.h * 0.8);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(b.x0 + b.w * 0.7, b.y0 + b.h * 0.1, b.w * 0.04, b.h * 0.75);
      return { noVolume: true, noRim: true };
    },
    wine(ctx, p, b) { liquidTop(ctx, b, 'rgba(160,40,70,.8)'); return { hl: 0.15, dk: 0.55 }; },
    honey(ctx, p, b) { liquidTop(ctx, b, 'rgba(255,220,120,.85)'); return { hl: 0.35, dk: 0.45, gloss: 0.3 }; },
    coffee(ctx, p, b) { liquidTop(ctx, b, 'rgba(160,110,70,.7)'); return { hl: 0.1, dk: 0.4 }; },
    cork(ctx, p, b, L, R) {
      for (let k = 0; k < 50; k++) { ctx.fillStyle = `rgba(${R() < 0.5 ? '90,55,25' : '235,205,160'},.45)`; dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 1 + R() * 2); }
      return { hl: 0.2, dk: 0.4 };
    },
    rind(ctx, p, b) {
      // Dark and light green stripes on the outside
      ctx.strokeStyle = 'rgba(160,210,110,.4)'; ctx.lineWidth = 10;
      for (let k = 0; k < 12; k++) { const a = -Math.PI / 2 - 0.6 + k * 0.1; line(ctx, b.cx, b.y1, b.cx + Math.cos(a) * b.h * 1.3, b.y1 + Math.sin(a) * b.h * 1.3); }
      return { hl: 0.2, dk: 0.45, gloss: 0.15 };
    },
    melon(ctx, p, b, L, R) {
      // Pale band next to the rind, juicy red inside, black seeds
      const g = ctx.createRadialGradient(b.cx, b.y1, b.h * 0.2, b.cx, b.y1, b.h * 1.02);
      g.addColorStop(0, 'rgba(200,30,50,.25)'); g.addColorStop(0.55, 'rgba(255,90,100,0)'); g.addColorStop(0.84, 'rgba(255,170,160,0)'); g.addColorStop(0.93, 'rgba(255,225,205,.9)'); g.addColorStop(1, 'rgba(235,248,215,1)');
      ctx.fillStyle = g; ctx.fillRect(b.x0, b.y0, b.w, b.h);
      for (let k = 0; k < 18; k++) {
        const a = -Math.PI / 2 + (R() - 0.5) * 0.9, d = b.h * (0.35 + R() * 0.45);
        const x = b.cx + Math.cos(a) * d, y = b.y1 + Math.sin(a) * d;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = '#1b120e'; ctx.beginPath(); ctx.ellipse(0, 0, 4, 7, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; dot(ctx, -1, -2.5, 1.2);
        ctx.restore();
      }
      return { hl: 0.2, dk: 0.3, gloss: 0.15 };
    },
    cheese(ctx, p, b, L, R) {
      ctx.fillStyle = 'rgba(200,140,30,.12)';
      for (let k = 0; k < 40; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 2 + R() * 5);
      return { hl: 0.25, dk: 0.35 };
    },
    corn(ctx, p, b, L) {
      const vertical = b.h > b.w, kw = 15, kh = 13;
      for (let i = vertical ? b.x0 : b.y0; i < (vertical ? b.x1 : b.y1); i += kw) {
        for (let j = vertical ? b.y0 : b.x0; j < (vertical ? b.y1 : b.x1); j += kh) {
          const x = vertical ? i : j, y = vertical ? j : i;
          const g = ctx.createRadialGradient(x + kw * 0.3 + L[0] * 3, y + kh * 0.3 + L[1] * 3, 1, x + kw / 2, y + kh / 2, kw * 0.7);
          g.addColorStop(0, '#fff3b0'); g.addColorStop(0.6, '#f0c442'); g.addColorStop(1, '#b8851a');
          ctx.fillStyle = g;
          rr(ctx, x + 1, y + 1, (vertical ? kw : kh) - 2, (vertical ? kh : kw) - 2, 4); ctx.fill();
        }
      }
      return { hl: 0.15, dk: 0.5 };
    },
    husk(ctx, p, b) {
      ctx.strokeStyle = 'rgba(110,130,60,.35)'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 14; k++) line(ctx, b.x0 + (b.w * k) / 14, b.y0, b.x0 + (b.w * (k + 1)) / 14, b.y1);
      return { hl: 0.25, dk: 0.4 };
    },
    leekwhite(ctx, p, b) {
      ctx.strokeStyle = 'rgba(140,160,100,.3)'; ctx.lineWidth = 1.5;
      for (let x = b.x0 + 4; x < b.x1; x += 6) line(ctx, x, b.y0, x, b.y1);
      return { hl: 0.3, dk: 0.35 };
    },
    root() { return { hl: 0.2, dk: 0.3, noRim: true }; },
    radish(ctx, p, b) {
      const g = ctx.createLinearGradient(0, b.y0, 0, b.y1);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.8, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,240,245,.8)');
      ctx.fillStyle = g; ctx.fillRect(b.x0, b.y0, b.w, b.h);
      return { hl: 0.35, dk: 0.5, gloss: 0.5 };
    },
    pin(ctx, p, b) {
      ctx.fillStyle = '#c8202c';
      ctx.fillRect(b.x0, b.y0 + b.h * 0.25, b.w, b.h * 0.025);
      ctx.fillRect(b.x0, b.y0 + b.h * 0.29, b.w, b.h * 0.025);
      return { hl: 0.4, dk: 0.4, gloss: 0.7 };
    },
    marble(ctx, p, b, L, R) {
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) { ctx.beginPath(); let x = b.x0 + R() * b.w, y = b.y0; ctx.moveTo(x, y); for (let i = 0; i < 8; i++) { x += (R() - 0.5) * 30; y += b.h / 8; ctx.lineTo(x, y); } ctx.stroke(); }
      return { hl: 0.25, dk: 0.4, gloss: 0.4 };
    },
    rocket(ctx, p, b) {
      metal(['#ffffff', '#b5bec9', '#eef1f5', '#8d97a3', '#d8dee5'])(ctx, p, b);
      ctx.strokeStyle = 'rgba(60,70,85,.4)'; ctx.lineWidth = 2;
      for (let y = b.y0 + b.h * 0.35; y < b.y1; y += b.h * 0.18) line(ctx, b.x0, y, b.x1, y);
      ctx.fillStyle = 'rgba(60,70,85,.5)';
      for (let y = b.y0 + b.h * 0.35; y < b.y1; y += b.h * 0.18) for (let x = b.x0 + 8; x < b.x1; x += 14) dot(ctx, x, y + 5, 1.5);
      return { noVolume: true };
    },
    fin() { return { hl: 0.3, dk: 0.45, gloss: 0.4 }; },
    nose() { return { hl: 0.35, dk: 0.5, gloss: 0.6 }; },
    brush() { return { hl: 0.35, dk: 0.45, gloss: 0.6 }; },
    bristle(ctx, p, b) {
      ctx.strokeStyle = 'rgba(80,150,200,.4)'; ctx.lineWidth = 1.2;
      for (let x = b.x0 + 2; x < b.x1; x += 3) line(ctx, x, b.y0, x, b.y1);
      return { hl: 0.2, dk: 0.3 };
    },
    avoskin(ctx, p, b, L, R) {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      for (let k = 0; k < 120; k++) dot(ctx, b.x0 + R() * b.w, b.y0 + R() * b.h, 1 + R() * 2);
      return { hl: 0.25, dk: 0.55 };
    },
    avoflesh(ctx, p, b) {
      const g = ctx.createRadialGradient(b.cx, b.cy + b.h * 0.15, 0, b.cx, b.cy, Math.max(b.w, b.h) * 0.6);
      g.addColorStop(0, 'rgba(250,245,170,.85)'); g.addColorStop(0.6, 'rgba(220,230,130,.25)'); g.addColorStop(1, 'rgba(120,170,50,.6)');
      ctx.fillStyle = g; ctx.fillRect(b.x0, b.y0, b.w, b.h);
      return { hl: 0.15, dk: 0.25, noRim: false };
    },
    pit() { return { hl: 0.35, dk: 0.6, gloss: 0.6 }; },
    bulb(ctx, p, b) {
      M.glass(ctx, p, b);
      ctx.strokeStyle = 'rgba(120,100,60,.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.cx - 18, b.y1 - 10); ctx.lineTo(b.cx - 10, b.cy); ctx.lineTo(b.cx - 4, b.cy - 8); ctx.lineTo(b.cx + 4, b.cy); ctx.lineTo(b.cx + 10, b.cy - 8); ctx.lineTo(b.cx + 18, b.y1 - 10); ctx.stroke();
      return { noVolume: true, noRim: true };
    },
    mug(ctx, p, b, L, R) { return { hl: 0.4, dk: 0.4, gloss: 0.5 }; },
    darkleaf(ctx, p, b, L, R) { return M.leaf(ctx, p, b, L, R); },
  };
  // Polished metal: sharp reflection bands across the short side.
  function metal(stops) {
    return (ctx, p, b) => {
      const alongX = b.w > b.h;
      const g = alongX ? ctx.createLinearGradient(0, b.y0, 0, b.y1) : ctx.createLinearGradient(b.x0, 0, b.x1, 0);
      g.addColorStop(0, stops[3]); g.addColorStop(0.18, stops[0]); g.addColorStop(0.32, stops[4]); g.addColorStop(0.52, stops[1]);
      g.addColorStop(0.7, stops[2]); g.addColorStop(0.88, stops[1]); g.addColorStop(1, stops[3]);
      ctx.fillStyle = g; ctx.fillRect(b.x0 - 2, b.y0 - 2, b.w + 4, b.h + 4);
      // Fine brushed lines
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1;
      for (let k = 0; k < (alongX ? b.w : b.h); k += 3) alongX ? line(ctx, b.x0 + k, b.y0, b.x0 + k, b.y1) : line(ctx, b.x0, b.y0 + k, b.x1, b.y0 + k);
      return { noVolume: true, gloss: 0.2 };
    };
  }
  function liquidTop(ctx, b, color) {
    ctx.strokeStyle = color; ctx.lineWidth = 5;
    line(ctx, b.x0, b.y0 + 2, b.x1, b.y0 + 2);
  }

  // ---------- painting one object ----------
  function paintHole(ctx, p, b, L, lw) {
    const kind = p.style.hole;
    if (kind === 'through') {
      // Cut right through: whatever is underneath shows
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      path(ctx, p.local); ctx.fill();
      ctx.restore();
      path(ctx, p.local); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2.5 * lw; ctx.stroke();
      return;
    }
    path(ctx, p.local);
    if (kind === 'glow') {
      // A candle glowing inside the pumpkin
      const g = ctx.createRadialGradient(b.cx, b.cy + b.h * 0.2, 0, b.cx, b.cy, Math.max(b.w, b.h) * 0.8);
      g.addColorStop(0, '#fff6b0'); g.addColorStop(0.45, '#ffc23a'); g.addColorStop(1, '#a8400a');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = '#c9952e';
    }
    ctx.fill();
    ctx.save(); path(ctx, p.local); ctx.clip();
    // The inner wall on the light's side is in shadow
    const g2 = ctx.createLinearGradient(b.cx + L[0] * b.w / 2, b.cy + L[1] * b.h / 2, b.cx - L[0] * b.w / 2, b.cy - L[1] * b.h / 2);
    g2.addColorStop(0, kind === 'glow' ? 'rgba(120,40,0,.6)' : 'rgba(110,60,0,.75)'); g2.addColorStop(0.55, 'rgba(0,0,0,0)'); g2.addColorStop(1, kind === 'glow' ? 'rgba(255,240,200,.25)' : 'rgba(255,240,180,.55)');
    ctx.fillStyle = g2; ctx.fillRect(b.x0, b.y0, b.w, b.h);
    ctx.restore();
    path(ctx, p.local); ctx.strokeStyle = 'rgba(90,50,0,.5)'; ctx.lineWidth = 2 * lw; ctx.stroke();
  }

  function paint(ctx, obj) {
    const L = localLight(obj), lw = 1 / obj.scale;
    obj.parts.forEach((p, i) => {
      const b = bbox(p.local);
      if (p.style.hole) { paintHole(ctx, p, b, L, lw); return; }
      const R = rng(i * 7919 + Math.round(p.local[0][0] * 13) + 101);
      // Base colour, lighter toward the light
      path(ctx, p.local);
      const g = ctx.createLinearGradient(b.cx + L[0] * b.w / 2, b.cy + L[1] * b.h / 2, b.cx - L[0] * b.w / 2, b.cy - L[1] * b.h / 2);
      g.addColorStop(0, p.style.fill); g.addColorStop(1, p.style.fill2 || p.style.fill);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      path(ctx, p.local); ctx.clip();
      const fx = M[p.style.m];
      const o = (fx && fx(ctx, p, b, L, R, lw)) || {};
      if (!o.noVolume) volume(ctx, b, L, o.hl ?? 0.3, o.dk ?? 0.45);
      if (o.gloss) specular(ctx, b, L, 0.16, o.gloss);
      if (!o.noRim && !p.style.see) rim(ctx, p.local, b, 0.16);
      ctx.restore();
      path(ctx, p.local);
      ctx.strokeStyle = p.style.see ? 'rgba(255,255,255,.6)' : 'rgba(30,18,8,.55)';
      ctx.lineWidth = 1.4 * lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
  }

  // ---------- cached pictures ----------
  const RES = [0.5, 0.75, 1, 1.5, 2, 3];
  function sprite(obj, res, shadow = true) {
    obj._sprites = obj._sprites || {};
    const key = res + (shadow ? 's' : '');
    if (obj._sprites[key]) return obj._sprites[key];
    const all = obj.parts.filter(p => p.density > 0).flatMap(p => p.world);
    const b = bbox(all), pad = 40;
    const x0 = b.x0 - pad, y0 = b.y0 - pad, w = b.w + pad * 2, h = b.h + pad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const ctx = c.getContext('2d');
    ctx.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
    // Soft contact shadow on the mat
    if (shadow) {
    ctx.save();
    if ('filter' in ctx) ctx.filter = `blur(${Math.max(2, 9 * res)}px)`;
    ctx.translate(9, 13);
    ctx.fillStyle = 'rgba(0,20,10,.38)';
    for (const p of obj.parts) if (p.density > 0 && !p.style.see) { path(ctx, p.world); ctx.fill(); }
    ctx.restore();
    if ('filter' in ctx) ctx.filter = 'none';
    // Cut shadow holes too, so light shows through them
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.translate(9, 13);
    for (const p of obj.parts) if (p.style.hole === 'through') { path(ctx, p.world); ctx.fill(); }
    ctx.restore();
    }
    ctx.save();
    ctx.transform(...obj.m);
    paint(ctx, obj);
    ctx.restore();
    return (obj._sprites[key] = { canvas: c, x0, y0, w, h });
  }

  function drawObject(ctx, obj, shadow = true) {
    const t = ctx.getTransform(), now = Math.hypot(t.a, t.b);
    const res = RES.find(r => r >= now * 0.95) || RES[RES.length - 1];
    const sp = sprite(obj, res, shadow);
    ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
  }

  // Everything on one side of the cut line, in world coordinates.
  function sideRegion(line2, side) {
    const [x1, y1, x2, y2] = line2;
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy * side, ny = ux * side, F = 5000;
    return [[x1 - ux * F, y1 - uy * F], [x2 + ux * F, y2 + uy * F], [x2 + ux * F + nx * F, y2 + uy * F + ny * F], [x1 - ux * F + nx * F, y1 - uy * F + ny * F]];
  }
  function drawHalf(ctx, obj, line2, side) {
    ctx.save();
    path(ctx, sideRegion(line2, side));
    ctx.clip();
    drawObject(ctx, obj, false); // no mat shadow once it's off the mat
    ctx.restore();
  }

  // ---------- the balance scale (brass and chrome) ----------
  function brass(ctx, x0, x1, vertical) {
    const g = vertical ? ctx.createLinearGradient(x0, 0, x1, 0) : ctx.createLinearGradient(0, x0, 0, x1);
    g.addColorStop(0, '#7a5414'); g.addColorStop(0.2, '#f6dc8a'); g.addColorStop(0.45, '#c9962e'); g.addColorStop(0.7, '#ffe9a8'); g.addColorStop(1, '#8a6118');
    return g;
  }
  function scale(ctx, cx, baseY, topY, beamLen, tilt, opts = {}) {
    ctx.save();
    ctx.lineJoin = 'round';
    // Wooden base
    const wb = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 6);
    wb.addColorStop(0, '#8a5a2b'); wb.addColorStop(0.3, '#b9874c'); wb.addColorStop(1, '#5a3a1a');
    ctx.fillStyle = wb; ctx.strokeStyle = 'rgba(30,18,8,.6)'; ctx.lineWidth = 2;
    rr(ctx, cx - 120, baseY - 30, 240, 36, 10); ctx.fill(); ctx.stroke();
    // Brass column
    ctx.fillStyle = brass(ctx, cx - 13, cx + 13, true);
    rr(ctx, cx - 13, topY, 26, baseY - topY - 28, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = brass(ctx, cx - 30, cx + 30, true);
    rr(ctx, cx - 30, baseY - 46, 60, 18, 6); ctx.fill(); ctx.stroke();
    // Beam
    ctx.save();
    ctx.translate(cx, topY);
    ctx.rotate(tilt);
    ctx.fillStyle = brass(ctx, -9, 9, false);
    rr(ctx, -beamLen / 2 - 8, -9, beamLen + 16, 18, 9); ctx.fill(); ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = brass(ctx, -12, 12, false);
      ctx.beginPath(); ctx.arc(s * beamLen / 2, 0, 12, 0, 7); ctx.fill(); ctx.stroke();
    }
    // Pointer
    ctx.fillStyle = '#2b2b30'; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.lineTo(0, -72); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Dial behind the pointer tip
    ctx.fillStyle = brass(ctx, -22, 22, false);
    ctx.save(); ctx.translate(cx, topY);
    const pg = ctx.createRadialGradient(-6, -6, 2, 0, 0, 22);
    pg.addColorStop(0, '#fff3c2'); pg.addColorStop(0.5, '#d9a63c'); pg.addColorStop(1, '#7a5414');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
    const pans = [-1, 1].map(sd => {
      const ex = cx + Math.cos(tilt) * sd * beamLen / 2, ey = topY + Math.sin(tilt) * sd * beamLen / 2;
      return { x: ex, y: ey + (opts.hang || 120), ex, ey };
    });
    ctx.restore();
    return pans;
  }
  // Chains and polished pans, drawn after the halves so the halves sit inside them.
  function pans(ctx, list) {
    ctx.save();
    for (const { x, y, ex, ey } of list) {
      for (const d of [-112, 112]) {
        ctx.strokeStyle = 'rgba(60,45,20,.9)'; ctx.lineWidth = 3.5; ctx.setLineDash([5, 3]);
        line(ctx, ex, ey, x + d, y);
        ctx.strokeStyle = 'rgba(255,230,160,.6)'; ctx.lineWidth = 1.2;
        line(ctx, ex - 0.5, ey, x + d - 0.5, y);
      }
      ctx.setLineDash([]);
      const g = ctx.createLinearGradient(x - 118, y, x + 118, y + 40);
      g.addColorStop(0, '#9aa5b2'); g.addColorStop(0.3, '#f5f7fa'); g.addColorStop(0.55, '#b9c2cc'); g.addColorStop(0.8, '#eef1f5'); g.addColorStop(1, '#7d8794');
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(30,35,45,.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 118, y); ctx.lineTo(x + 118, y); ctx.quadraticCurveTo(x + 100, y + 44, x, y + 46); ctx.quadraticCurveTo(x - 100, y + 44, x - 118, y); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 112, 5, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  return { mat, drawObject, drawHalf, scale, pans, path, bbox, rr };
})();
