// Pineapple shapes and cut maths, shared by the browser (drawing) and the server (scoring),
// so a cut always scores the same as what the player saw.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Pineapple = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FW = 900, FH = 600; // field size in game units
  const CUTS = 3;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A lumpy, tilted, slightly pear-shaped pineapple body, so the middle isn't obvious.
  function make(seed, i) {
    const r = rng(seed * 13 + i * 7919 + 5);
    const a = 95 + r() * 25;                // half width
    const b = a * (1.3 + r() * 0.25);       // half height
    const angle = (r() - 0.5) * 1.3;        // tilt, about ±37°
    const bulge = 0.10 + r() * 0.12, bulgeDir = Math.PI / 2 + (r() - 0.5) * 1.6;
    const wob = 0.03 + r() * 0.04, wobPhase = r() * Math.PI * 2;
    const cx = FW / 2 + (r() - 0.5) * 160, cy = FH / 2 + 50 + (r() - 0.5) * 30;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const N = 96, poly = [];
    for (let k = 0; k < N; k++) {
      const t = (k / N) * Math.PI * 2;
      const rr = 1 + bulge * Math.cos(t - bulgeDir) + wob * Math.cos(3 * t + wobPhase);
      const lx = a * Math.cos(t) * rr, ly = b * Math.sin(t) * rr;
      poly.push([cx + lx * cos - ly * sin, cy + lx * sin + ly * cos]);
    }
    // The top of the fruit (local -y), where the leaves grow.
    const top = poly[Math.round(N * 0.75)];
    return { poly, cx, cy, a, b, angle, top, up: [sin, -cos] };
  }

  function area(poly) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      s += x1 * y2 - x2 * y1;
    }
    return Math.abs(s) / 2;
  }

  // Keep the part of the polygon on one side of the line through p1→p2 (side = 1 or -1).
  function clip(poly, x1, y1, x2, y2, side) {
    const f = ([x, y]) => side * ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1));
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p);
      if ((fp >= 0) !== (fq >= 0)) {
        const t = fp / (fp - fq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    return out;
  }

  // The cut is the straight line through the swipe's start and end.
  // Returns both halves and their share of the fruit (smaller first).
  function cut(fruit, x1, y1, x2, y2) {
    const left = clip(fruit.poly, x1, y1, x2, y2, 1);
    const right = clip(fruit.poly, x1, y1, x2, y2, -1);
    const al = left.length > 2 ? area(left) : 0, ar = right.length > 2 ? area(right) : 0;
    const total = al + ar || 1;
    const small = Math.min(al, ar) / total;
    return { left, right, leftShare: al / total, rightShare: ar / total, small, diff: Math.abs(al - ar) / total };
  }

  // 50/50 = full points, 45/55 = 70%, 40/60 = 40%, a third or worse (or a miss) = 0.
  function points(diff, max) {
    return Math.round(max * Math.max(0, 1 - 3 * diff));
  }

  return { FW, FH, CUTS, make, cut, points, clip };
});
