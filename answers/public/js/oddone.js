// Mini-game: Find Peeter. Everyone gets the same busy scene at the same moment; Peeter is hiding in it
// somewhere, among a crowd and a growing number of look-alikes who each get one thing wrong. A loupe
// (a round magnifier) follows the mouse, or your finger while you drag, so you can look closely.
// The first to click Peeter wins the round. 3 rounds, each one busier.
// The scenes are drawn here from the round's seed, so every screen gets the same one.
(() => {
  const { $ } = A;
  const MW = 2000, MH = 1250;       // the scene's size, in scene units (fitted to the screen)
  const FIG = 44;                   // a grown-up's height in scene units
  const FREEZE_MS = 1500;           // clicking the wrong person freezes you this long
  // Packed: hundreds of people, shoulder to shoulder
  const ROUNDS = [
    { people: 800, lookalikes: 8 },
    { people: 1050, lookalikes: 14 },
    { people: 1300, lookalikes: 22 },
  ];
  const THEME_NAMES = { beach: 'The Beach', park: 'The Park', plaza: 'The Plaza', snow: 'The Ski Slope', fair: 'The Fair' };

  // Peeter: an original character, the same in every scene.
  // What gives him away: a tall ginger quiff, round glasses, a lime-green shirt and purple trousers.
  const PEETER = {
    skin: '#f2c9a6', hair: 'quiff', hairC: '#e0601f', hat: 'none', glasses: 'round',
    shirt: '#9be22d', pattern: 'solid', pants: '#7a3fc4', shorts: false, shoes: '#ff8a1f',
    bw: 1.25, acc: 'none', pose: 'stand',
  };
  const KEY_TRAITS = ['hair', 'glasses', 'shirt', 'pants']; // a look-alike gets exactly one of these wrong

  let g = null; // local state for the current game

  // ---------- seeded random ----------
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
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const between = (r, a, b) => a + r() * (b - a);

  // ---------- the people ----------
  const SKINS = ['#f6d2b8', '#eebc94', '#d9a07a', '#b97a56', '#8d5a3b', '#5e3b27'];
  const HAIR_COLORS = ['#2b1d14', '#5a3a22', '#8b5a2b', '#d9a441', '#e0601f', '#9a9a9a', '#151515'];
  const HAIRS = ['bald', 'short', 'short', 'long', 'bun', 'curly', 'quiff', 'ponytail'];
  const SHIRTS = ['#ff5a5f', '#2ec4b6', '#4d8bff', '#ffb627', '#b56cff', '#ff7ac6', '#9be22d', '#ffffff', '#222a3a', '#ff8c42', '#00b4d8', '#e8e2cf', '#2f8f4e', '#c0392b'];
  const PANTS = ['#2d3a5a', '#1f1f24', '#6b4a2e', '#7a3fc4', '#c9b28f', '#3e6b3e', '#a8322d', '#5b6b80'];
  const SHOES = ['#1f1f24', '#ffffff', '#8b5a2b', '#ff8a1f', '#e23b3b', '#4d8bff'];
  const HAT_COLORS = ['#e23b3b', '#4d8bff', '#ffb627', '#2ec4b6', '#222a3a', '#ff7ac6', '#f4eedd', '#7a3fc4'];
  const ACC_COLORS = ['#ff5a5f', '#ffd23f', '#4de1ff', '#b56cff', '#5cd65c', '#ff7ac6'];
  // What people wear and carry in each place
  const DRESS = {
    beach: { hats: ['none', 'none', 'cap', 'sunhat', 'sunhat', 'bucket'], shorts: 0.75, accs: ['none', 'none', 'none', 'icecream', 'balloon', 'bag'] },
    park: { hats: ['none', 'none', 'none', 'cap', 'bucket', 'beanie'], shorts: 0.35, accs: ['none', 'none', 'backpack', 'balloon', 'bag', 'icecream'] },
    plaza: { hats: ['none', 'none', 'none', 'cap', 'beanie', 'bucket'], shorts: 0.2, accs: ['none', 'none', 'backpack', 'bag', 'bag', 'balloon'] },
    snow: { hats: ['beanie', 'beanie', 'beanie', 'none', 'cap'], shorts: 0, accs: ['none', 'none', 'backpack', 'backpack'] },
    fair: { hats: ['none', 'none', 'cap', 'bucket', 'sunhat'], shorts: 0.4, accs: ['none', 'balloon', 'balloon', 'icecream', 'bag'] },
  };

  function randomPerson(r, theme) {
    const d = DRESS[theme];
    const kid = r() < 0.12;
    const pattern = r() < 0.55 ? 'solid' : r() < 0.68 ? 'stripes' : 'dots';
    return {
      skin: pick(r, SKINS), hair: pick(r, HAIRS), hairC: pick(r, HAIR_COLORS),
      hat: pick(r, d.hats), hatC: pick(r, HAT_COLORS),
      glasses: r() < 0.68 ? 'none' : r() < 0.55 ? 'round' : 'shades',
      shirt: pick(r, SHIRTS), pattern, patC: pick(r, SHIRTS),
      pants: pick(r, PANTS), shorts: r() < d.shorts, shoes: pick(r, SHOES),
      bw: between(r, 0.82, 1.32), hs: kid ? between(r, 0.62, 0.74) : between(r, 0.9, 1.1),
      acc: pick(r, d.accs), accC: pick(r, ACC_COLORS),
      pose: r() < 0.55 ? 'stand' : r() < 0.8 ? 'walk' : 'wave', face: r() < 0.5 ? -1 : 1,
    };
  }
  // Does this person have everything Peeter has? (only Peeter may)
  const looksLikePeeter = p => p.hat === 'none' && p.hair === 'quiff' && p.hairC === PEETER.hairC && p.glasses === PEETER.glasses &&
    p.shirt === PEETER.shirt && p.pattern === 'solid' && p.pants === PEETER.pants && !p.shorts;
  function asPeeter(p) { return { ...p, ...PEETER, hs: Math.max(0.96, p.hs), face: p.face }; }
  // A look-alike: Peeter with exactly one giveaway changed
  function lookalike(r, p) {
    const q = asPeeter(p);
    q.pose = p.pose; q.acc = r() < 0.3 ? p.acc : 'none'; q.accC = p.accC; q.bw = between(r, 0.9, 1.3);
    const trait = pick(r, KEY_TRAITS);
    if (trait === 'hair') {
      if (r() < 0.5) q.hairC = pick(r, HAIR_COLORS.filter(c => c !== PEETER.hairC));
      else q.hair = pick(r, ['short', 'curly', 'bun', 'ponytail']);
    } else if (trait === 'glasses') q.glasses = r() < 0.6 ? 'none' : 'shades';
    else if (trait === 'shirt') { if (r() < 0.6) q.shirt = pick(r, SHIRTS.filter(c => c !== PEETER.shirt)); else { q.pattern = r() < 0.5 ? 'stripes' : 'dots'; q.patC = pick(r, ['#ffffff', '#7a3fc4', '#222a3a']); } }
    else if (r() < 0.6) q.pants = pick(r, PANTS.filter(c => c !== PEETER.pants)); else q.shorts = true;
    return q;
  }

  // ---------- the scenes ----------
  // Each scene: a ground layer (drawn first, never in the way) and standing things (props and people,
  // drawn back to front, so nearer things cover farther ones).
  function makeMap(seed, w) {
    const order = ['beach', 'park', 'plaza', 'snow', 'fair'];
    const ro = rng(seed * 31 + 7);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(ro() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const theme = order[w % order.length];
    const r = rng(seed * 7 + w * 1013 + 1);
    const map = { theme, ground: [], props: [], people: [], blocked: [], top: 0 };
    THEMES[theme](map, r);

    // Somewhere free to stand: inside the scene, off the blocked areas, not right on top of someone else.
    // People are kept in a grid of cells so checking the neighbours stays quick with a thousand of them.
    const CELL = 24, grid = new Map(), cellOf = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    const near = (x, y, gx, gy) => {
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of grid.get((cx + i) + ',' + (cy + j)) || []) {
        if (Math.abs(p.x - x) < (p.pose === 'lie' ? 36 : gx) && Math.abs(p.y - y) < (p.pose === 'lie' ? 14 : gy)) return true;
      }
      return false;
    };
    const free = (x, y, gx = 12, gy = 7) => {
      if (x < 14 || x > MW - 14 || y < map.top + 20 || y > MH - 4) return false;
      for (const b of map.blocked) if (b.e ? ((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 < 1 : x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return false;
      return !near(x, y, gx, gy);
    };
    const R = ROUNDS[w];
    // Little groups standing together, then everyone else scattered
    for (let tries = 0; map.people.length < R.people && tries < R.people * 60; tries++) {
      let x, y;
      if (map.people.length && r() < 0.2) { const o = map.people[Math.floor(r() * map.people.length)]; x = o.x + between(r, -30, 30); y = o.y + between(r, -14, 14); }
      else { x = between(r, 14, MW - 14); y = between(r, map.top + 20, MH - 4); }
      const p = randomPerson(r, theme);
      if (map.shore && y < map.shore) p.pose = 'swim';                       // in the sea
      else if (map.lie && r() < map.lie) { p.pose = 'lie'; p.towel = pick(r, ACC_COLORS); p.acc = 'none'; } // sunbathing
      if (!free(x, y, p.pose === 'lie' ? 36 : 12, p.pose === 'lie' ? 14 : 7)) continue;
      p.x = x; p.y = y;
      map.people.push(p);
      const k = cellOf(x, y); (grid.get(k) || grid.set(k, []).get(k)).push(p);
    }
    for (const p of map.people) if (looksLikePeeter(p)) p.pants = '#2d3a5a';

    // Peeter: on his feet, away from the edges and the water, never behind a prop. Anyone standing
    // right in front of his head steps aside, so he can always be seen.
    const behindProp = p => map.props.some(o => o.tall && o.y > p.y && o.y < p.y + o.tall * 0.9 && Math.abs(o.x - p.x) < o.half + 8);
    let pi = -1;
    for (let tries = 0; tries < 4000 && pi < 0; tries++) {
      const k = Math.floor(r() * map.people.length), p = map.people[k];
      if (p.pose === 'swim' || p.pose === 'lie' || p.x < 120 || p.x > MW - 120 || p.y < (map.shore || map.top) + 140 || p.y > MH - 40) continue;
      if (!behindProp(p)) pi = k;
    }
    if (pi < 0) pi = Math.floor(map.people.length / 2);
    const P0 = map.people[pi];
    map.people = map.people.filter(o => o === P0 || !(o.y > P0.y && o.y < P0.y + FIG * 0.8 && Math.abs(o.x - P0.x) < 13));
    pi = map.people.indexOf(P0);
    map.people[pi] = asPeeter(P0);
    if (map.people[pi].pose !== 'walk') map.people[pi].pose = 'stand';
    map.peeter = map.people[pi];
    // The look-alikes
    let made = 0;
    for (let tries = 0; made < R.lookalikes && tries < 600; tries++) {
      const k = Math.floor(r() * map.people.length);
      if (k === pi || map.people[k].la || map.people[k].pose === 'swim') continue;
      map.people[k] = { ...lookalike(r, map.people[k]), la: true };
      made++;
    }
    // Everything that stands up, back to front
    map.stand = [...map.props.map(o => ({ o, y: o.y })), ...map.people.map(p => ({ p, y: p.y }))].sort((a, b) => a.y - b.y);
    return map;
  }

  // Props: o = { kind, x, y (where it touches the ground), s (size), tall (height, if it can hide people), half (half width) }
  const prop = (map, o) => { map.props.push(o); return o; };
  const block = (map, x0, y0, x1, y1) => map.blocked.push({ x0, y0, x1, y1 });
  const blockE = (map, x, y, rx, ry) => map.blocked.push({ e: true, x, y, rx, ry });
  function scatter(map, r, n, minY, fn, gap = 120, maxY = MH - 40) {
    const placed = [];
    for (let t = 0; placed.length < n && t < n * 40; t++) {
      const x = between(r, 60, MW - 60), y = between(r, minY, maxY);
      if (placed.some(p => Math.hypot(p[0] - x, (p[1] - y) * 1.6) < gap)) continue;
      if (map.blocked.some(b => (b.e ? ((x - b.x) / (b.rx + 30)) ** 2 + ((y - b.y) / (b.ry + 30)) ** 2 < 1 : x > b.x0 - 30 && x < b.x1 + 30 && y > b.y0 - 30 && y < b.y1 + 30))) continue;
      placed.push([x, y]); fn(x, y);
    }
  }

  const THEMES = {
    beach(map, r) {
      // Sky and a far-off headland, the sea full of boats and swimmers, then a packed beach
      const HZ = 120, SH = 330;
      map.top = HZ + 30; map.shore = SH; map.lie = 0.22;
      map.ground.push({ kind: 'sky', y: HZ }, { kind: 'sea2', y0: HZ, y1: SH }, { kind: 'sand2', y: SH });
      for (let i = 0; i < 5; i++) prop(map, { kind: 'cloud', x: between(r, 60, MW - 60), y: between(r, 30, 95), s: between(r, 0.7, 1.4), tall: 0, half: 60 });
      scatter(map, r, 9, HZ + 14, (x, y) => prop(map, { kind: r() < 0.6 ? 'sail' : r() < 0.6 ? 'steamer' : 'raft', x, y, tall: 0, half: 40, c: pick(r, ACC_COLORS), c2: pick(r, ['#ffffff', '#ffd23f', '#ff7ac6']) }), 170, SH - 40);
      scatter(map, r, 10, SH + 30, (x, y) => { prop(map, { kind: 'hut', x, y, tall: 70, half: 22, c: pick(r, ['#e23b3b', '#4d8bff', '#2ec4b6', '#2f8f4e']) }); block(map, x - 22, y - 26, x + 22, y + 3); }, 130, SH + 110);
      scatter(map, r, 20, SH + 60, (x, y) => prop(map, { kind: 'umbrella', x, y, tall: 72, half: 34, c: pick(r, ACC_COLORS) }), 140);
      scatter(map, r, 14, SH + 60, (x, y) => prop(map, { kind: 'windbreak', x, y, tall: 20, half: 32, c: pick(r, ['#e23b3b', '#2ec4b6', '#4d8bff', '#2f8f4e']) }), 150);
      scatter(map, r, 10, SH + 40, (x, y) => prop(map, { kind: 'castle', x, y, tall: 0, half: 16 }), 140);
      scatter(map, r, 12, SH + 40, (x, y) => prop(map, { kind: 'ball', x, y, tall: 0, half: 6 }), 120);
    },
    park(map, r) {
      map.top = 0; map.lie = 0.1;
      map.ground.push({ kind: 'grass', c: '#7cc85a' });
      map.ground.push({ kind: 'path', pts: [[-50, between(r, 300, 500)], [700, between(r, 500, 900)], [1300, between(r, 300, 700)], [2050, between(r, 600, 1000)]] });
      const px = between(r, 400, 1600), py = between(r, 350, 900);
      map.ground.push({ kind: 'pond', x: px, y: py, rx: 200, ry: 95 }); blockE(map, px, py, 215, 110);
      scatter(map, r, 10, 60, (x, y) => map.ground.push({ kind: 'flowers', x, y, c: pick(r, ACC_COLORS) }), 160);
      scatter(map, r, 22, 60, (x, y) => { prop(map, { kind: 'tree', x, y, tall: 110, half: 42, c: pick(r, ['#3f9e48', '#4fae4a', '#2f8a43']) }); block(map, x - 10, y - 8, x + 10, y + 4); }, 170);
      scatter(map, r, 8, 60, (x, y) => { prop(map, { kind: 'bench', x, y, tall: 0, half: 26 }); block(map, x - 26, y - 6, x + 26, y + 3); }, 200);
      scatter(map, r, 12, 60, (x, y) => prop(map, { kind: 'bush', x, y, tall: 0, half: 20, c: '#3c8f3f' }), 150);
    },
    plaza(map, r) {
      map.top = 0;
      map.ground.push({ kind: 'tiles' });
      const fx = between(r, 700, 1300), fy = between(r, 450, 800);
      map.ground.push({ kind: 'fountain', x: fx, y: fy, rx: 150, ry: 80 }); blockE(map, fx, fy, 165, 92);
      scatter(map, r, 9, 90, (x, y) => { prop(map, { kind: 'stall', x, y, tall: 78, half: 52, c: pick(r, ['#e23b3b', '#4d8bff', '#2ec4b6', '#ffb627', '#b56cff']) }); block(map, x - 52, y - 30, x + 52, y + 4); }, 260);
      scatter(map, r, 14, 60, (x, y) => { prop(map, { kind: 'lamp', x, y, tall: 86, half: 6 }); block(map, x - 6, y - 5, x + 6, y + 3); }, 200);
      scatter(map, r, 20, 60, (x, y) => prop(map, { kind: 'pigeon', x, y, tall: 0, half: 4 }), 70);
      scatter(map, r, 8, 60, (x, y) => { prop(map, { kind: 'planter', x, y, tall: 0, half: 22 }); block(map, x - 22, y - 12, x + 22, y + 3); }, 200);
    },
    snow(map, r) {
      map.top = 0;
      map.ground.push({ kind: 'snow' });
      scatter(map, r, 14, 60, (x, y) => map.ground.push({ kind: 'track', x, y, a: between(r, -0.5, 0.5), l: between(r, 120, 260) }), 150);
      scatter(map, r, 26, 60, (x, y) => { prop(map, { kind: 'pine', x, y, tall: 100, half: 30, s: between(r, 0.8, 1.2) }); block(map, x - 9, y - 6, x + 9, y + 4); }, 150);
      scatter(map, r, 8, 60, (x, y) => { prop(map, { kind: 'snowman', x, y, tall: 50, half: 14, c: pick(r, HAT_COLORS) }); block(map, x - 14, y - 8, x + 14, y + 4); }, 200);
      scatter(map, r, 10, 60, (x, y) => prop(map, { kind: 'sled', x, y, tall: 0, half: 18, c: pick(r, ['#e23b3b', '#4d8bff', '#ffb627']) }), 160);
    },
    fair(map, r) {
      map.top = 0;
      map.ground.push({ kind: 'grass', c: '#a3c95e' }, { kind: 'dirt' });
      scatter(map, r, 5, 140, (x, y) => { prop(map, { kind: 'tent', x, y, tall: 120, half: 80, c: pick(r, ['#e23b3b', '#4d8bff', '#b56cff', '#2ec4b6']) }); block(map, x - 82, y - 60, x + 82, y + 4); }, 420);
      scatter(map, r, 9, 60, (x, y) => { prop(map, { kind: 'cart', x, y, tall: 80, half: 26 }); block(map, x - 24, y - 12, x + 24, y + 4); }, 200);
      scatter(map, r, 14, 60, (x, y) => { prop(map, { kind: 'hay', x, y, tall: 0, half: 20 }); block(map, x - 20, y - 12, x + 20, y + 3); }, 150);
      scatter(map, r, 40, 60, (x, y) => map.ground.push({ kind: 'confetti', x, y, c: pick(r, ACC_COLORS) }), 60);
    },
  };

  // ---------- drawing ----------
  const INK = '#3a2f3d';
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(Math.min(255, Math.max(0, v * f))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  const ell = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
  const rrect = (ctx, x, y, w, h, rad) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); };

  function drawGround(ctx, map, view) {
    for (const gr of map.ground) {
      switch (gr.kind) {
        case 'sand': {
          ctx.fillStyle = '#f1d9a0'; ctx.fillRect(0, 0, MW, MH);
          ctx.fillStyle = 'rgba(190,150,90,.18)';
          const r = rng(99); for (let i = 0; i < 500; i++) { ell(ctx, r() * MW, r() * MH, 3 + r() * 5, 1.4, 0); ctx.fill(); }
          break;
        }
        case 'sea': {
          const grd = ctx.createLinearGradient(0, 0, 0, gr.y);
          grd.addColorStop(0, '#2f86c9'); grd.addColorStop(1, '#55b9e3');
          ctx.fillStyle = grd; ctx.fillRect(0, 0, MW, gr.y);
          ctx.fillStyle = '#e9f7fb';
          ctx.beginPath(); ctx.moveTo(0, gr.y);
          for (let x = 0; x <= MW; x += 40) ctx.quadraticCurveTo(x + 20, gr.y - 14, x + 40, gr.y);
          ctx.lineTo(MW, gr.y + 22); ctx.lineTo(0, gr.y + 22); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#e2c98b'; ctx.fillRect(0, gr.y + 22, MW, 10);
          ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          const r = rng(7); for (let i = 0; i < 70; i++) { const x = r() * MW, y = r() * (gr.y - 30); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 9, y - 6, x + 18, y); ctx.stroke(); }
          break;
        }
        case 'grass': {
          ctx.fillStyle = gr.c; ctx.fillRect(0, 0, MW, MH);
          ctx.strokeStyle = shade(gr.c, 0.82); ctx.lineWidth = 1.6;
          const r = rng(5); for (let i = 0; i < 900; i++) { const x = r() * MW, y = r() * MH; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y - 5); ctx.moveTo(x + 3, y); ctx.lineTo(x + 3.5, y - 4); ctx.stroke(); }
          break;
        }
        case 'dirt': {
          ctx.fillStyle = '#d9b57e';
          ell(ctx, MW / 2, MH / 2 + 60, MW * 0.46, MH * 0.36); ctx.fill();
          break;
        }
        case 'path': {
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const [w, c] of [[96, '#c9a86d'], [84, '#e3c88f']]) {
            ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
            const p = gr.pts; ctx.moveTo(p[0][0], p[0][1]);
            for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
            ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); ctx.stroke();
          }
          break;
        }
        case 'pond': {
          ctx.fillStyle = '#5c8f4a'; ell(ctx, gr.x, gr.y + 6, gr.rx + 12, gr.ry + 10); ctx.fill();
          ctx.fillStyle = '#4aa7d8'; ell(ctx, gr.x, gr.y, gr.rx, gr.ry); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
          for (const [dx, dy] of [[-80, -20], [40, 10], [-10, 40], [90, -35]]) { ctx.beginPath(); ctx.moveTo(gr.x + dx, gr.y + dy); ctx.quadraticCurveTo(gr.x + dx + 12, gr.y + dy - 6, gr.x + dx + 24, gr.y + dy); ctx.stroke(); }
          for (const [dx, dy] of [[-120, 30], [70, -50]]) { ctx.fillStyle = '#ffffff'; ell(ctx, gr.x + dx, gr.y + dy, 9, 6); ctx.fill(); ctx.fillStyle = '#ffb627'; ell(ctx, gr.x + dx + 9, gr.y + dy - 3, 3, 2); ctx.fill(); }
          break;
        }
        case 'flowers': {
          const r = rng(gr.x * 13 + gr.y);
          ctx.fillStyle = '#6b4a2e'; ell(ctx, gr.x, gr.y, 44, 18); ctx.fill();
          for (let i = 0; i < 14; i++) { ctx.fillStyle = i % 3 ? gr.c : '#ffffff'; ell(ctx, gr.x + (r() - 0.5) * 70, gr.y + (r() - 0.5) * 24, 4, 4); ctx.fill(); }
          break;
        }
        case 'towel': {
          ctx.save(); ctx.translate(gr.x, gr.y); ctx.rotate(gr.a);
          ctx.fillStyle = gr.c; ctx.fillRect(-26, -12, 52, 24);
          ctx.fillStyle = gr.c2; for (let i = -20; i < 26; i += 12) ctx.fillRect(i, -12, 5, 24);
          ctx.restore();
          break;
        }
        case 'tiles': {
          ctx.fillStyle = '#d8d2c6'; ctx.fillRect(0, 0, MW, MH);
          ctx.strokeStyle = 'rgba(120,110,95,.35)'; ctx.lineWidth = 2;
          for (let x = 0; x <= MW; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, MH); ctx.stroke(); }
          for (let y = 0; y <= MH; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(MW, y); ctx.stroke(); }
          ctx.fillStyle = 'rgba(160,140,120,.25)';
          const r = rng(3); for (let i = 0; i < 160; i++) ctx.fillRect(Math.floor(r() * 34) * 60, Math.floor(r() * 32) * 40, 60, 40);
          break;
        }
        case 'fountain': {
          ctx.fillStyle = '#9d968a'; ell(ctx, gr.x, gr.y + 8, gr.rx + 14, gr.ry + 12); ctx.fill();
          ctx.fillStyle = '#bdb6a8'; ell(ctx, gr.x, gr.y, gr.rx + 10, gr.ry + 8); ctx.fill();
          ctx.fillStyle = '#5fb8e0'; ell(ctx, gr.x, gr.y, gr.rx, gr.ry); ctx.fill();
          ctx.fillStyle = '#bdb6a8'; ell(ctx, gr.x, gr.y, 22, 12); ctx.fill(); ctx.fillRect(gr.x - 7, gr.y - 50, 14, 50);
          ctx.fillStyle = 'rgba(220,245,255,.85)'; ell(ctx, gr.x, gr.y - 56, 26, 12); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(gr.x, gr.y - 56); ctx.quadraticCurveTo(gr.x + s * 50, gr.y - 70, gr.x + s * 70, gr.y - 10); ctx.stroke(); }
          break;
        }
        case 'snow': {
          ctx.fillStyle = '#f4f8fc'; ctx.fillRect(0, 0, MW, MH);
          ctx.fillStyle = 'rgba(160,190,225,.25)';
          const r = rng(11); for (let i = 0; i < 60; i++) { ell(ctx, r() * MW, r() * MH, 60 + r() * 90, 12 + r() * 16); ctx.fill(); }
          break;
        }
        case 'track': {
          ctx.save(); ctx.translate(gr.x, gr.y); ctx.rotate(gr.a);
          ctx.strokeStyle = 'rgba(140,170,210,.5)'; ctx.lineWidth = 3;
          for (const dy of [-5, 5]) { ctx.beginPath(); ctx.moveTo(-gr.l / 2, dy); ctx.lineTo(gr.l / 2, dy); ctx.stroke(); }
          ctx.restore();
          break;
        }
        case 'confetti': { ctx.fillStyle = gr.c; ctx.fillRect(gr.x, gr.y, 6, 3); break; }
        case 'sky': {
          const grd = ctx.createLinearGradient(0, 0, 0, gr.y);
          grd.addColorStop(0, '#bfe3f7'); grd.addColorStop(1, '#eef8fc');
          ctx.fillStyle = grd; ctx.fillRect(0, 0, MW, gr.y);
          // a low headland far away on each side
          ctx.fillStyle = '#9fc7a8';
          ctx.beginPath(); ctx.moveTo(0, gr.y); ctx.quadraticCurveTo(120, gr.y - 22, 330, gr.y - 6); ctx.lineTo(380, gr.y); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(MW, gr.y); ctx.quadraticCurveTo(MW - 160, gr.y - 18, MW - 420, gr.y - 4); ctx.lineTo(MW - 470, gr.y); ctx.closePath(); ctx.fill();
          break;
        }
        case 'sea2': {
          const grd = ctx.createLinearGradient(0, gr.y0, 0, gr.y1);
          grd.addColorStop(0, '#5fb3dc'); grd.addColorStop(1, '#8fd3ee');
          ctx.fillStyle = grd; ctx.fillRect(0, gr.y0, MW, gr.y1 - gr.y0);
          ctx.strokeStyle = 'rgba(40,90,140,.35)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
          const r = rng(17);
          for (let i = 0; i < 900; i++) { const x = r() * MW, y = gr.y0 + 4 + r() * (gr.y1 - gr.y0 - 8), l = 5 + r() * 9; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 2.5, x + l, y); ctx.stroke(); }
          break;
        }
        case 'sand2': {
          ctx.fillStyle = '#fbe9a0'; ctx.fillRect(0, gr.y, MW, MH - gr.y);
          // foam along the water's edge
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.moveTo(0, gr.y + 4);
          for (let x = 0; x <= MW; x += 30) ctx.quadraticCurveTo(x + 15, gr.y - 8, x + 30, gr.y + 4);
          ctx.lineTo(MW, gr.y + 12); ctx.lineTo(0, gr.y + 12); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#efd58a'; ctx.fillRect(0, gr.y + 12, MW, 16);
          const r = rng(23); ctx.fillStyle = 'rgba(200,160,80,.35)';
          for (let i = 0; i < 1600; i++) { ell(ctx, r() * MW, gr.y + 20 + r() * (MH - gr.y), 1 + r() * 1.6, 0.8); ctx.fill(); }
          break;
        }
      }
    }
  }

  function drawProp(ctx, o) {
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const { x, y } = o;
    switch (o.kind) {
      case 'umbrella': {
        ctx.fillStyle = 'rgba(0,0,0,.15)'; ell(ctx, x + 10, y + 2, 34, 9); ctx.fill();
        ctx.fillStyle = '#e8e2cf'; ctx.fillRect(x - 2, y - 66, 4, 66); ctx.strokeRect(x - 2, y - 66, 4, 66);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? '#ffffff' : o.c;
          ctx.beginPath(); ctx.moveTo(x, y - 76);
          ctx.lineTo(x - 36 + i * 12, y - 56); ctx.lineTo(x - 24 + i * 12, y - 56); ctx.closePath(); ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(x, y - 76); ctx.lineTo(x - 36, y - 56); ctx.lineTo(x + 36, y - 56); ctx.closePath(); ctx.stroke();
        break;
      }
      case 'palm': {
        ctx.fillStyle = 'rgba(0,0,0,.15)'; ell(ctx, x + 20, y + 2, 40, 10); ctx.fill();
        ctx.fillStyle = '#a0703f';
        ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.quadraticCurveTo(x - 2, y - 60, x + 8, y - 112); ctx.lineTo(x + 15, y - 110); ctx.quadraticCurveTo(x + 6, y - 60, x + 7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3d9e3d';
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + (i - 2.5) * 0.55;
          ctx.beginPath(); ctx.moveTo(x + 11, y - 112);
          ctx.quadraticCurveTo(x + 11 + Math.cos(a - 0.4) * 40, y - 112 + Math.sin(a - 0.4) * 40 - 10, x + 11 + Math.cos(a) * 56, y - 112 + Math.sin(a) * 30 + 18);
          ctx.quadraticCurveTo(x + 11 + Math.cos(a + 0.3) * 30, y - 112 + Math.sin(a + 0.3) * 20, x + 11, y - 112);
          ctx.fill(); ctx.stroke();
        }
        break;
      }
      case 'castle': {
        ctx.fillStyle = '#d9b46a';
        ctx.fillRect(x - 16, y - 14, 32, 14); ctx.strokeRect(x - 16, y - 14, 32, 14);
        for (const dx of [-16, 6]) { ctx.fillRect(x + dx, y - 24, 10, 10); ctx.strokeRect(x + dx, y - 24, 10, 10); }
        ctx.fillStyle = '#e23b3b'; ctx.beginPath(); ctx.moveTo(x + 11, y - 24); ctx.lineTo(x + 11, y - 34); ctx.lineTo(x + 18, y - 31); ctx.lineTo(x + 11, y - 28); ctx.fill();
        break;
      }
      case 'board': {
        ctx.fillStyle = o.c; ell(ctx, x, y - 23, 7, 24); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x, y - 2); ctx.stroke();
        break;
      }
      case 'tree': {
        ctx.fillStyle = 'rgba(0,0,0,.16)'; ell(ctx, x + 14, y + 2, 46, 12); ctx.fill();
        ctx.fillStyle = '#8b5a2b'; ctx.fillRect(x - 6, y - 46, 12, 46); ctx.strokeRect(x - 6, y - 46, 12, 46);
        const r = rng(Math.round(x * 3 + y));
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? o.c : shade(o.c, 1.15);
          ell(ctx, x + (r() - 0.5) * 50, y - 70 - r() * 34, 24 + r() * 10, 22 + r() * 8); ctx.fill(); ctx.stroke();
        }
        break;
      }
      case 'bush': {
        ctx.fillStyle = o.c;
        for (const [dx, dy, rr] of [[-12, -8, 12], [10, -9, 13], [0, -16, 13]]) { ell(ctx, x + dx, y + dy, rr, rr * 0.85); ctx.fill(); ctx.stroke(); }
        break;
      }
      case 'bench': {
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(x - 26, y - 14, 52, 5); ctx.strokeRect(x - 26, y - 14, 52, 5);
        ctx.fillRect(x - 26, y - 24, 52, 5); ctx.strokeRect(x - 26, y - 24, 52, 5);
        ctx.fillStyle = '#3a3a44'; for (const dx of [-22, 18]) ctx.fillRect(x + dx, y - 10, 4, 10);
        break;
      }
      case 'stall': {
        ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(x - 52, y - 4, 108, 8);
        ctx.fillStyle = '#c98f55'; ctx.fillRect(x - 48, y - 34, 96, 34); ctx.strokeRect(x - 48, y - 34, 96, 34);
        ctx.fillStyle = '#ffd23f'; for (let i = 0; i < 5; i++) { ell(ctx, x - 36 + i * 18, y - 38, 6, 5); ctx.fill(); }
        ctx.fillStyle = '#e8e2cf'; for (const dx of [-48, 44]) ctx.fillRect(x + dx, y - 74, 4, 40);
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : o.c; ctx.fillRect(x - 54 + i * 13.5, y - 82, 13.5, 16); }
        ctx.strokeRect(x - 54, y - 82, 108, 16);
        ctx.fillStyle = o.c; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(x - 47 + i * 13.5, y - 66, 6.7, 0, Math.PI); ctx.fill(); }
        break;
      }
      case 'lamp': {
        ctx.fillStyle = '#2a2f3a'; ctx.fillRect(x - 2.5, y - 80, 5, 80); ctx.fillRect(x - 7, y - 4, 14, 4);
        ctx.fillStyle = '#fff3b0'; ell(ctx, x, y - 84, 8, 8); ctx.fill(); ctx.stroke();
        break;
      }
      case 'pigeon': {
        ctx.fillStyle = '#8c8f9a'; ell(ctx, x, y - 4, 6, 4); ctx.fill();
        ctx.fillStyle = '#6b6e78'; ell(ctx, x + 5, y - 8, 3, 3); ctx.fill();
        break;
      }
      case 'planter': {
        ctx.fillStyle = '#9d968a'; ctx.fillRect(x - 22, y - 14, 44, 14); ctx.strokeRect(x - 22, y - 14, 44, 14);
        ctx.fillStyle = '#3c8f3f'; for (const dx of [-12, 0, 12]) { ell(ctx, x + dx, y - 20, 10, 9); ctx.fill(); }
        ctx.fillStyle = '#ff5a5f'; for (const dx of [-8, 6]) { ell(ctx, x + dx, y - 24, 3, 3); ctx.fill(); }
        break;
      }
      case 'pine': {
        const s = o.s || 1;
        ctx.fillStyle = 'rgba(40,70,110,.14)'; ell(ctx, x + 12, y + 2, 34 * s, 9); ctx.fill();
        ctx.fillStyle = '#6b4a2e'; ctx.fillRect(x - 4, y - 14 * s, 8, 14 * s);
        for (let i = 0; i < 3; i++) {
          const w = (34 - i * 8) * s, top = y - (40 + i * 26) * s, base = y - (10 + i * 22) * s;
          ctx.fillStyle = '#2f7a4a'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - w, base); ctx.lineTo(x + w, base); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - w * 0.35, top + (base - top) * 0.35); ctx.lineTo(x + w * 0.35, top + (base - top) * 0.35); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'snowman': {
        ctx.fillStyle = '#ffffff';
        for (const [dy, rr] of [[-12, 13], [-32, 10], [-47, 7.5]]) { ell(ctx, x, y + dy, rr, rr); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#ff8a1f'; ctx.beginPath(); ctx.moveTo(x, y - 47); ctx.lineTo(x + 9, y - 46); ctx.lineTo(x, y - 44); ctx.fill();
        ctx.fillStyle = o.c; ctx.fillRect(x - 9, y - 41, 18, 4);
        ctx.fillStyle = INK; for (const dx of [-3, 3]) { ell(ctx, x + dx, y - 49, 1.2, 1.2); ctx.fill(); }
        break;
      }
      case 'sled': {
        ctx.fillStyle = o.c; rrect(ctx, x - 18, y - 8, 36, 8, 3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#3a3a44'; ctx.beginPath(); ctx.moveTo(x - 20, y + 1); ctx.lineTo(x + 20, y + 1); ctx.quadraticCurveTo(x + 25, y + 1, x + 24, y - 4); ctx.stroke();
        break;
      }
      case 'tent': {
        ctx.fillStyle = 'rgba(0,0,0,.15)'; ell(ctx, x, y + 2, 86, 14); ctx.fill();
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 ? '#ffffff' : o.c;
          ctx.beginPath(); ctx.moveTo(x, y - 120); ctx.lineTo(x - 80 + i * 20, y); ctx.lineTo(x - 60 + i * 20, y); ctx.closePath(); ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(x, y - 120); ctx.lineTo(x - 80, y); ctx.lineTo(x + 80, y); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = '#2a2233'; ctx.beginPath(); ctx.moveTo(x, y - 40); ctx.lineTo(x - 16, y); ctx.lineTo(x + 16, y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(x, y - 120); ctx.lineTo(x, y - 140); ctx.lineTo(x + 16, y - 134); ctx.lineTo(x, y - 128); ctx.fill();
        break;
      }
      case 'cart': {
        ctx.fillStyle = '#e8e2cf'; ctx.fillRect(x - 22, y - 26, 44, 20); ctx.strokeRect(x - 22, y - 26, 44, 20);
        ctx.fillStyle = '#3a3a44'; for (const dx of [-14, 14]) { ell(ctx, x + dx, y - 4, 5, 5); ctx.fill(); }
        ctx.strokeStyle = 'rgba(40,40,50,.6)'; ctx.lineWidth = 1;
        const r = rng(Math.round(x + y * 7));
        for (let i = 0; i < 7; i++) {
          const bx = x + (r() - 0.5) * 44, by = y - 64 - r() * 20;
          ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(bx, by); ctx.stroke();
          ctx.fillStyle = pick(r, ACC_COLORS); ell(ctx, bx, by, 7, 8.5); ctx.fill();
        }
        break;
      }
      case 'cloud': {
        ctx.fillStyle = 'rgba(255,255,255,.95)'; const k = o.s;
        for (const [dx, dy, rr] of [[-40, 0, 22], [-12, -10, 28], [20, -4, 24], [44, 4, 18]]) { ell(ctx, x + dx * k, y + dy * k, rr * k, rr * 0.75 * k); ctx.fill(); }
        break;
      }
      case 'sail': {
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x - 28, y - 12); ctx.lineTo(x + 28, y - 12); ctx.lineTo(x + 20, y); ctx.lineTo(x - 22, y); ctx.closePath(); ctx.fillStyle = o.c; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x, y - 74); ctx.stroke();
        ctx.fillStyle = o.c2; ctx.beginPath(); ctx.moveTo(x + 2, y - 72); ctx.lineTo(x + 30, y - 16); ctx.lineTo(x + 2, y - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 2, y - 64); ctx.lineTo(x - 22, y - 16); ctx.lineTo(x - 2, y - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ell(ctx, x, y + 1, 32, 3); ctx.fill();
        break;
      }
      case 'steamer': {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.fillStyle = '#2a2f3a'; ctx.beginPath(); ctx.moveTo(x - 52, y - 16); ctx.lineTo(x + 56, y - 16); ctx.lineTo(x + 46, y); ctx.lineTo(x - 46, y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 34, y - 30, 60, 14); ctx.strokeRect(x - 34, y - 30, 60, 14);
        ctx.fillStyle = o.c; ctx.fillRect(x - 6, y - 48, 12, 18); ctx.strokeRect(x - 6, y - 48, 12, 18);
        ctx.fillStyle = '#2a2f3a'; ctx.fillRect(x - 6, y - 50, 12, 4);
        ctx.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 6; i++) { ell(ctx, x - 6 - i * 14, y - 58 - i * 7, 7 + i * 1.5, 5 + i); ctx.fill(); }
        ctx.fillStyle = INK; for (let i = 0; i < 5; i++) { ell(ctx, x - 26 + i * 11, y - 23, 1.8, 1.8); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ell(ctx, x, y + 1, 56, 3); ctx.fill();
        break;
      }
      case 'raft': {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.fillStyle = o.c; ell(ctx, x, y - 4, 26, 9); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8fd3ee'; ell(ctx, x, y - 5, 16, 4.5); ctx.fill(); ctx.stroke();
        break;
      }
      case 'hut': {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : o.c; ctx.fillRect(x - 21 + i * 7, y - 54, 7, 54); }
        ctx.strokeRect(x - 21, y - 54, 42, 54);
        ctx.fillStyle = o.c; ctx.beginPath(); ctx.moveTo(x - 25, y - 54); ctx.lineTo(x, y - 72); ctx.lineTo(x + 25, y - 54); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 7, y - 26, 14, 26);
        break;
      }
      case 'windbreak': {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : o.c; ctx.fillRect(x - 32 + i * 8, y - 18, 8, 16); }
        ctx.strokeRect(x - 32, y - 18, 64, 16);
        ctx.fillStyle = '#8b5a2b'; for (let i = 0; i <= 4; i++) ctx.fillRect(x - 33 + i * 16, y - 22, 2.4, 22);
        break;
      }
      case 'ball': {
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#e23b3b', '#ffffff', '#4d8bff', '#ffd23f'][i]; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.arc(x, y - 6, 6, i * Math.PI / 2, (i + 1) * Math.PI / 2); ctx.closePath(); ctx.fill(); }
        ell(ctx, x, y - 6, 6, 6); ctx.stroke();
        break;
      }
      case 'hay': {
        ctx.fillStyle = '#e2c25a'; rrect(ctx, x - 20, y - 18, 40, 18, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#b08a2e'; ctx.lineWidth = 1.5; for (const dx of [-8, 8]) { ctx.beginPath(); ctx.moveTo(x + dx, y - 18); ctx.lineTo(x + dx, y); ctx.stroke(); }
        break;
      }
    }
  }

  // A person, feet at (x, y). Drawn on a 40-unit-tall figure, then scaled.
  function drawPerson(ctx, p, x = p.x, y = p.y, scale = 1) {
    const u = (FIG / 40) * (p.hs || 1) * scale, bw = p.bw || 1, f = p.face || 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(u, u);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
    const lie = p.pose === 'lie', swim = p.pose === 'swim';
    if (lie) {
      // Sunbathing: a towel, and the person lying on it
      ctx.fillStyle = p.towel || '#ff7ac6'; ctx.fillRect(-25, -8, 50, 13);
      ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let i = -21; i < 25; i += 10) ctx.fillRect(i, -8, 4, 13);
      ctx.strokeRect(-25, -8, 50, 13);
      ctx.translate(-f * 19, -1.5); ctx.rotate(f * Math.PI / 2);
    }
    // In the sea: only the top half shows above the water
    if (swim) { ctx.save(); ctx.beginPath(); ctx.rect(-40, -90, 80, 67); ctx.clip(); }
    // Shadow
    if (!lie && !swim) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ell(ctx, 0, 0, 8.5 * bw, 2.4); ctx.fill(); }
    // Behind: backpack, long hair, ponytail
    if (p.acc === 'backpack') { ctx.fillStyle = p.accC; rrect(ctx, -f * 6.5 * bw - 4, -31, 8, 13, 2); ctx.fill(); ctx.stroke(); }
    if (p.hat === 'none' && p.hair === 'long') { ctx.fillStyle = p.hairC; rrect(ctx, -7.2, -41, 14.4, 15, 4); ctx.fill(); }
    if (p.hat === 'none' && p.hair === 'ponytail') { ctx.fillStyle = p.hairC; ell(ctx, -f * 7, -35, 2.8, 5.5, -f * 0.4); ctx.fill(); ctx.stroke(); }
    // Legs
    const swing = p.pose === 'walk' ? 0.32 : 0;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * (2.2 + bw * 0.7), -16); ctx.rotate(s * swing);
      ctx.fillStyle = p.shorts ? p.skin : p.pants; ctx.fillRect(-2, 0, 4, 15.5); ctx.strokeRect(-2, 0, 4, 15.5);
      if (p.shorts) { ctx.fillStyle = p.pants; ctx.fillRect(-2.3, -0.5, 4.6, 6.5); ctx.strokeRect(-2.3, -0.5, 4.6, 6.5); }
      ctx.fillStyle = p.shoes; ell(ctx, f * 1, 15.8, 3, 1.6); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // Arms (behind the body's outline, in front of the legs)
    const sx = 5.6 * bw, hands = [];
    for (const s of [-1, 1]) {
      let hx = s * (sx + 1.5), hy = -18;
      if (p.pose === 'walk') { hx = s * (sx + 0.5) + f * s * 3; hy = -19; }
      if (p.pose === 'wave' && s === f) { hx = s * (sx + 4); hy = -39; }
      ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(s * (sx - 1), -29); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = p.shirt; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(s * (sx - 1), -29); ctx.lineTo(s * (sx - 1) + (hx - s * (sx - 1)) * 0.55, -29 + (hy + 29) * 0.55); ctx.stroke();
      ctx.strokeStyle = p.skin; ctx.beginPath(); ctx.moveTo(s * (sx - 1) + (hx - s * (sx - 1)) * 0.55, -29 + (hy + 29) * 0.55); ctx.lineTo(hx, hy); ctx.stroke();
      hands.push([hx, hy]);
    }
    ctx.lineWidth = 0.9; ctx.strokeStyle = INK;
    // Body
    ctx.save();
    rrect(ctx, -6 * bw, -32, 12 * bw, 17.5, [4, 4, 2.5, 2.5]); ctx.fillStyle = p.shirt; ctx.fill();
    if (p.pattern !== 'solid') {
      ctx.clip(); ctx.fillStyle = p.patC;
      if (p.pattern === 'stripes') for (let yy = -30; yy < -15; yy += 4) ctx.fillRect(-8 * bw, yy, 16 * bw, 1.8);
      else for (const [dx, dy] of [[-3, -28], [2, -25], [-2, -20], [3.5, -18], [0, -30]]) { ell(ctx, dx * bw, dy, 1.1, 1.1); ctx.fill(); }
    }
    ctx.restore();
    rrect(ctx, -6 * bw, -32, 12 * bw, 17.5, [4, 4, 2.5, 2.5]); ctx.stroke();
    // Things in hand
    const h = hands[p.face === 1 ? 1 : 0];
    if (p.acc === 'balloon') {
      ctx.strokeStyle = 'rgba(40,40,50,.7)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(h[0] + 2, -56); ctx.stroke();
      ctx.lineWidth = 0.9; ctx.strokeStyle = INK; ctx.fillStyle = p.accC; ell(ctx, h[0] + 2, -61, 4.2, 5.2); ctx.fill(); ctx.stroke();
    } else if (p.acc === 'icecream') {
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.moveTo(h[0] - 1.6, h[1] - 2); ctx.lineTo(h[0] + 1.6, h[1] - 2); ctx.lineTo(h[0], h[1] + 2.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = p.accC; ell(ctx, h[0], h[1] - 3.2, 2, 1.8); ctx.fill();
    } else if (p.acc === 'bag') {
      ctx.fillStyle = p.accC; rrect(ctx, h[0] - 2.5, h[1] - 1, 5, 5, 1); ctx.fill(); ctx.stroke();
    }
    for (const [hx, hy] of hands) { ctx.fillStyle = p.skin; ell(ctx, hx, hy, 1.5, 1.5); ctx.fill(); }
    // Head
    ctx.fillStyle = p.skin; ell(ctx, 0, -37.5, 6.2, 6.4); ctx.fill(); ctx.stroke();
    // Hair
    ctx.fillStyle = p.hairC;
    if (p.hat === 'none') {
      if (p.hair !== 'bald') { ctx.beginPath(); ctx.ellipse(0, -38.5, 6.5, 5.6, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); }
      if (p.hair === 'bun') { ell(ctx, 0, -45.5, 2.8, 2.6); ctx.fill(); }
      if (p.hair === 'curly') for (let a = 0; a < 7; a++) { ell(ctx, Math.cos(Math.PI + a / 6 * Math.PI) * 6.2, -38.5 + Math.sin(Math.PI + a / 6 * Math.PI) * 5.4, 2.4, 2.4); ctx.fill(); }
      if (p.hair === 'quiff') {
        // Tall and swept forward: Peeter's thing (some other people have one too)
        ctx.beginPath(); ctx.moveTo(-5.8, -41); ctx.quadraticCurveTo(-4, -51.5, f * 4, -50.5); ctx.quadraticCurveTo(f * 8.6, -49.5, f * 6.6, -44.5); ctx.quadraticCurveTo(f * 3, -42.5, 5.8 * -f * -1, -41); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = shade(p.hairC, 0.7); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-2, -44); ctx.quadraticCurveTo(0, -49, f * 4.5, -48); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 0.9;
      }
      if (p.hair === 'long') { ctx.fillRect(-6.6, -39, 2.2, 7); ctx.fillRect(4.4, -39, 2.2, 7); }
    }
    // Face
    const ex = f * 1.1;
    ctx.fillStyle = INK; for (const s of [-1, 1]) { ell(ctx, ex + s * 2.2, -37, 0.75, 0.85); ctx.fill(); }
    ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(ex, -34.6, 1.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); ctx.lineWidth = 0.9;
    if (p.glasses === 'round') {
      ctx.lineWidth = 0.7; for (const s of [-1, 1]) { ell(ctx, ex + s * 2.3, -37, 1.9, 1.9); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(ex - 0.4, -37.2); ctx.lineTo(ex + 0.4, -37.2); ctx.stroke(); ctx.lineWidth = 0.9;
    } else if (p.glasses === 'shades') {
      ctx.fillStyle = '#15151c'; for (const s of [-1, 1]) { ell(ctx, ex + s * 2.3, -37, 2.2, 1.5); ctx.fill(); }
      ctx.fillRect(ex - 0.6, -37.6, 1.2, 0.6);
    }
    // Hats
    if (p.hat !== 'none') {
      ctx.fillStyle = p.hatC;
      if (p.hat === 'cap') { ctx.beginPath(); ctx.ellipse(0, -39.5, 6.6, 5.5, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ell(ctx, f * 6, -39.6, 4.2, 1.2); ctx.fill(); ctx.stroke(); }
      if (p.hat === 'beanie') { ctx.beginPath(); ctx.ellipse(0, -39, 6.6, 7, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-6.6, -40.5, 13.2, 2.4); ell(ctx, 0, -46.5, 2.2, 2.2); ctx.fill(); }
      if (p.hat === 'sunhat') { ell(ctx, 0, -41.5, 11, 2.6); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, -42, 5.6, 5.4, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      if (p.hat === 'bucket') { ctx.beginPath(); ctx.moveTo(-5, -47.5); ctx.lineTo(5, -47.5); ctx.lineTo(8, -40.5); ctx.lineTo(-8, -40.5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    if (swim) { ctx.restore(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ell(ctx, 0, -23, 10 * bw, 2.6); ctx.fill(); }
    ctx.restore();
  }

  // The whole scene, or the part of it inside `area` ([x0, y0, x1, y1], in scene units)
  function drawScene(ctx, map, area) {
    drawGround(ctx, map);
    const [x0, y0, x1, y1] = area || [-1e9, -1e9, 1e9, 1e9];
    for (const s of map.stand) {
      if (s.o) { const o = s.o; if (o.x + o.half + 60 < x0 || o.x - o.half - 60 > x1 || o.y + 10 < y0 || o.y - (o.tall || 30) - 40 > y1) continue; drawProp(ctx, o); }
      else { const p = s.p; if (p.x + 40 < x0 || p.x - 40 > x1 || p.y + 12 < y0 || p.y - 70 > y1) continue; drawPerson(ctx, p); }
    }
  }

  // ---------- local state ----------
  const round = () => A.state.round;
  const data = () => round().data || {};
  const huntT = () => (A.serverNow() - data().huntStart) / 1000;

  function ensureState() {
    const key = A.state.code + ':' + round().number;
    if (g && g.key === key) return;
    const seed = data().seed;
    g = { key, maps: [0, 1, 2].map(w => makeMap(seed, w)), frozenUntil: 0, miss: null, raf: null, claimed: -1, cache: {}, lens: null };
  }

  const playing = () => A.state && A.state.phase === 'playing' && round().mode === 'oddone';
  const canTap = () => { const m = A.me(); return playing() && m && m.playing && data().stage === 'hunt' && huntT() >= 0 && g.claimed !== data().current; };

  let view = { s: 1, left: 0, top: 0 };
  function fit() {
    const canvas = $('oddCanvas');
    const wrapEl = canvas.parentElement;
    const w = Math.max(280, wrapEl.clientWidth - 8), h = Math.max(200, wrapEl.clientHeight - 8);
    const s = Math.min(w / MW, h / MH);
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.round(MW * s), cssH = Math.round(MH * s);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    }
    const cr = canvas.getBoundingClientRect(), wr = wrapEl.getBoundingClientRect();
    view = { s, left: cr.left - wr.left, top: cr.top - wr.top };
    return { canvas, scale: s * dpr };
  }
  // The scene drawn once at the screen's size, then copied every frame
  function sceneImage(i, canvas, scale) {
    const k = i + ':' + canvas.width + 'x' + canvas.height;
    if (g.cache.k !== k) {
      const c = g.cache.c || document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0);
      drawScene(x, g.maps[i]);
      g.cache = { k, c };
    }
    return g.cache.c;
  }

  // ---------- the loupe ----------
  // A round magnifier. It redraws the scene up close (rather than enlarging the picture), so it stays sharp.
  const lens = { on: false, x: 0, y: 0, mx: 0, my: 0, touch: false, hideAt: 0 };
  function lensSize() {
    const wr = $('oddCanvas').parentElement.getBoundingClientRect();
    return Math.round(Math.max(150, Math.min(290, Math.min(wr.width, wr.height) * 0.4)));
  }
  // Magnified enough that a person is about 80px tall in the lens
  const lensZoom = () => Math.max(2, Math.min(9, 72 / (FIG * view.s)));
  function drawLens(i, parked) {
    const el = $('oddLoupe');
    if (!lens.on && !parked) { el.hidden = true; return; }
    const L = lensSize(), dpr = window.devicePixelRatio || 1;
    el.hidden = false;
    if (el.width !== L * dpr) { el.width = el.height = L * dpr; el.style.width = el.style.height = L + 'px'; }
    // On a touch screen the lens floats above your finger, so your finger doesn't cover it
    const lift = lens.touch && !parked ? L * 0.75 : 0;
    const cx = view.left + lens.mx * view.s, cy = view.top + lens.my * view.s - lift;
    el.style.left = (cx - L / 2) + 'px'; el.style.top = (cy - L / 2) + 'px';
    el.classList.toggle('found', !!parked);
    const zoom = lensZoom() * (parked ? 1.2 : 1), k = view.s * zoom * dpr;
    const ctx = el.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#20232c'; ctx.fillRect(0, 0, el.width, el.height);
    ctx.setTransform(k, 0, 0, k, el.width / 2 - lens.mx * k, el.height / 2 - lens.my * k);
    const half = L / 2 / (view.s * zoom);
    drawScene(ctx, g.maps[i], [lens.mx - half, lens.my - half, lens.mx + half, lens.my + half]);
    if (parked) drawPerson(ctx, g.maps[i].peeter); // on top of anyone in front of him, once he's found
    // A little crosshair in the middle
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The aim: a clear crosshair in the middle. Clicking puts your pick right there.
    if (!parked) {
      const c = L / 2, r = 13, gap = 5, arm = 11;
      const aim = () => { ctx.beginPath(); ctx.arc(c, c, r, 0, 7); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ax, ay]) => { ctx.moveTo(c + ax * (r - gap), c + ay * (r - gap)); ctx.lineTo(c + ax * (r + arm), c + ay * (r + arm)); }); ctx.stroke(); };
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 4.5; aim();
      ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2; aim();
      ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.arc(c, c, 1.8, 0, 7); ctx.fill();
    }
  }

  function overlay(html, cls) {
    const o = $('oddOverlay');
    if (!html) { o.hidden = true; return; }
    if (o.dataset.html !== html) { o.innerHTML = html; o.dataset.html = html; }
    o.className = 'odd-overlay ' + (cls || '');
    o.hidden = false;
    if (!/odd-found/.test(cls || '')) o.style.left = o.style.top = '';
  }
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? A.escape(p.name) : 'Someone'; };

  const CHECK = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27 l8 8 l15 -17"/></svg>';
  const CROSS = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M18 18 L34 34 M34 18 L18 34"/></svg>';
  // The badge sits above the lens parked on Peeter (or below it, near the top)
  function placeBadge(x, y) {
    const o = $('oddOverlay'), wr = $('oddCanvas').parentElement.getBoundingClientRect();
    const L = lensSize() * 1.0, px = view.left + x * view.s, py = view.top + y * view.s, above = py - L * 0.6 > 70;
    o.style.left = Math.max(170, Math.min(wr.width - 170, px)) + 'px';
    o.style.top = (above ? py - L * 0.6 - 10 : py + L * 0.6 + 10) + 'px';
    o.dataset.side = above ? 'above' : 'below';
  }
  function sparks(x, y) {
    const cols = ['#ffd23f', '#2ee59d', '#4de1ff', '#ff5d8f', '#ffffff', '#b88cff'];
    return Array.from({ length: 34 }, (_, k) => {
      const a = (k / 34) * Math.PI * 2 + Math.random() * 0.3, v = 220 + Math.random() * 300;
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, c: cols[k % cols.length], s: 5 + Math.random() * 6, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, strip: k % 3 === 0, delay: Math.random() * 0.08 };
    });
  }
  // A little rising chime (brighter when it's you who found him)
  function chime(mine) {
    try {
      const ac = chime.ac || (chime.ac = new (window.AudioContext || window.webkitAudioContext)());
      const vol = (A.master ? A.master() : 1) * (mine ? 0.22 : 0.12);
      if (!vol) return;
      const notes = mine ? [659.3, 830.6, 987.8, 1318.5] : [587.3, 740];
      notes.forEach((f, j) => {
        const o = ac.createOscillator(), gn = ac.createGain(), t0 = ac.currentTime + j * 0.075;
        o.type = 'triangle'; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.012); gn.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.55);
        o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 0.6);
      });
    } catch {}
  }

  // Peeter's middle (his chest), in scene units
  const peeterMid = map => [map.peeter.x, map.peeter.y - FIG * map.peeter.hs * 0.5];
  // Where Peeter is on the page right now (used by the automated tests)
  A.oddTarget = () => {
    if (!g || !playing()) return null;
    const M = g.maps[data().current]; if (!M) return null;
    const [x, y] = peeterMid(M), r = $('oddCanvas').getBoundingClientRect();
    return { x: r.left + x * view.s, y: r.top + y * view.s };
  };

  function frame() {
    if (!g) return;
    g.raf = null;
    if (!playing() || $('mode-oddone').hidden) { $('oddLoupe').hidden = true; return; }
    const d = data(), i = d.current;
    if (i < 0) return;
    const { canvas, scale } = fit();
    const ctx = canvas.getContext('2d');
    const M = g.maps[i];
    const hunt = d.hunts[i] || {};
    const now = Date.now();
    const intro = d.stage === 'hunt' && huntT() < 0;
    const found = d.stage === 'found';

    if (intro) {
      overlay(`<span class="pt-pic"></span><span class="pt-text">Round ${i + 1}: ${THEME_NAMES[M.theme]}<small>Find Peeter! Ginger quiff, round glasses, lime shirt, purple trousers. Look-alikes get one thing wrong. ${Math.ceil(-huntT())}…</small></span>`, 'odd-intro pt-intro');
      const slot = $('oddOverlay').querySelector('.pt-pic'); if (slot && !slot.firstChild) slot.append(portrait(90, 112));
    }
    else if (found) {
      const mine = hunt.winner === A.myId();
      overlay(`<span class="of-icon">${hunt.winner ? CHECK : CROSS}</span><span class="of-text"><b>${hunt.winner ? (mine ? 'You found Peeter' : nameOf(hunt.winner) + ' found Peeter') : 'Nobody found Peeter'}</b><small>${hunt.winner ? hunt.time.toFixed(1) + ' seconds' : 'Here he was'}</small></span>`,
        'odd-found ' + (hunt.winner ? (mine ? 'mine' : 'theirs') : 'none'));
    }
    else if (now < g.frozenUntil) overlay('🧊 Frozen!<small>That\'s not Peeter</small>', 'bad');
    else overlay(null);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // During the countdown the scene stays hidden, so nobody can start looking early
    if (intro) { ctx.fillStyle = '#1d1a2e'; ctx.fillRect(0, 0, canvas.width, canvas.height); $('oddLoupe').hidden = true; g.raf = requestAnimationFrame(frame); return; }
    ctx.drawImage(sceneImage(i, canvas, scale), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const [tx, ty] = peeterMid(M);
    if (found && g.foundKey !== i) {
      g.foundKey = i; g.foundAt = now; g.sparks = hunt.winner ? sparks(tx, ty) : [];
      if (hunt.winner) chime(hunt.winner === A.myId());
      placeBadge(tx, ty);
    }
    if (found) {
      // Everything but Peeter sinks into shadow, and the loupe parks on him
      const e = (now - g.foundAt) / 1000, fo = 1 - Math.pow(1 - Math.min(1, e / 0.65), 3);
      const R = lensSize() / view.s * 0.55;
      const vg = ctx.createRadialGradient(tx, ty, R * 0.95, tx, ty, R * 2.6);
      vg.addColorStop(0, 'rgba(8,6,18,0)'); vg.addColorStop(1, `rgba(8,6,18,${0.7 * fo})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, MW, MH);
      for (const p of g.sparks || []) {
        const tt = e - p.delay; if (tt <= 0 || tt > 1.6) continue;
        const drag = (1 - Math.exp(-2.4 * tt)) / 2.4;
        ctx.globalAlpha = Math.max(0, 1 - tt / 1.6); ctx.fillStyle = p.c;
        ctx.save(); ctx.translate(p.x + p.vx * drag, p.y + p.vy * drag + 160 * tt * tt); ctx.rotate(p.rot + p.spin * tt);
        if (p.strip) ctx.fillRect(-p.s, -p.s * 0.35, p.s * 2.4, p.s * 0.7);
        else { ctx.beginPath(); for (let j = 0; j < 8; j++) { const rad = j % 2 ? p.s * 0.4 : p.s * 1.2, a = j / 8 * 6.283; ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } ctx.fill(); }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      lens.mx = tx; lens.my = ty;
      drawLens(i, true);
      $('oddLoupe').classList.toggle('mine', hunt.winner === A.myId());
      $('oddLoupe').classList.toggle('none', !hunt.winner);
    } else {
      if (lens.on && lens.touch && lens.hideAt && now > lens.hideAt) lens.on = false;
      drawLens(i, false);
    }
    if (g.miss && now - g.miss.time < 600) {
      const [x, y] = g.miss.at, k = 14 / view.s;
      ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = 5 / view.s;
      ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke();
    }
    if (d.stage === 'hunt') $('oddClock').textContent = `⏱ ${Math.max(0, Math.ceil(d.hunt - huntT()))}s`;
    else $('oddClock').textContent = '';
    g.raf = requestAnimationFrame(frame);
  }

  // Peeter on a little card: who you're looking for
  function portrait(w = 84, h = 104, p = PEETER) {
    const c = document.createElement('canvas');
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px';
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    const s = (h * 0.86) / (FIG * 1.3);
    drawPerson(ctx, { ...p, hs: 1, face: 1, pose: 'wave' }, w / 2, h - 6, s);
    return c;
  }
  // A big picture of Peeter beside the map while you search, so you always know who you're after
  function renderPoster() {
    const el = $('oddPoster');
    const d = data(), show = playing() && d.current >= 0 && (d.stage === 'hunt' || d.stage === 'loading');
    el.hidden = !show;
    if (!show || el.dataset.made) return;
    el.dataset.made = '1';
    el.innerHTML = '<b class="op-title">WANTED</b>';
    const pic = document.createElement('div'); pic.className = 'op-pic'; pic.append(portrait(118, 168)); el.append(pic);
    const list = document.createElement('ul');
    list.innerHTML = [['#e0601f', 'Ginger quiff'], ['#222', 'Round glasses'], ['#9be22d', 'Lime shirt'], ['#7a3fc4', 'Purple trousers'], ['#ff8a1f', 'Orange shoes']]
      .map(([c, t]) => `<li><i style="background:${c}"></i>${t}</li>`).join('');
    el.append(list);
  }
  function renderHud() {
    renderPoster();
    const d = data(), i = d.current;
    $('oddWaves').innerHTML = [0, 1, 2].map(k => {
      const h = d.hunts[k];
      const done = h && (k < i || d.stage === 'found');
      const cls = done ? (h.winner === A.myId() ? 'ok' : 'miss') : k === i ? 'now' : '';
      return `<span class="${cls}">${done ? (h.winner === A.myId() ? '★' : '·') : k + 1}</span>`;
    }).join('');
    if (i >= 0 && $('oddWanted').dataset.w !== String(i)) {
      $('oddWanted').dataset.w = i;
      $('oddWanted').innerHTML = '';
      $('oddWanted').append(portrait(34, 42));
      const label = document.createElement('div');
      label.innerHTML = `<b>Round ${i + 1} of 3 · ${THEME_NAMES[g.maps[i].theme]}</b><span>Ginger quiff · round glasses · lime shirt · purple trousers</span>`;
      $('oddWanted').append(label);
    }
  }

  // ---------- input ----------
  const toScene = e => { const rect = $('oddCanvas').getBoundingClientRect(); return [(e.clientX - rect.left) / view.s, (e.clientY - rect.top) / view.s]; };
  // Who's under this point: the nearest-to-front person whose outline it's inside
  function personAt(M, px, py, slack) {
    for (let k = M.stand.length - 1; k >= 0; k--) {
      const p = M.stand[k].p; if (!p) continue;
      if (p.pose === 'lie') { if (Math.abs(px - p.x) < 22 * p.hs * slack && Math.abs(py - p.y + 2) < 7 * slack) return p; continue; }
      if (p.pose === 'swim' && py > p.y - FIG * p.hs * 0.55) continue;
      const h = FIG * p.hs, hw = 8 * (p.bw || 1) * p.hs * slack;
      if (px > p.x - hw && px < p.x + hw && py > p.y - h * 1.18 - 3 * slack && py < p.y + 2) return p;
    }
    return null;
  }
  async function choose(px, py, touch) {
    if (!g || !canTap()) return;
    const now = Date.now();
    if (now < g.frozenUntil) return;
    const d = data(), i = d.current, M = g.maps[i], P = M.peeter;
    // How far the click is from Peeter's outline (0 = on him, even where someone in front overlaps him)
    const h = FIG * P.hs, hw = 8 * P.bw * P.hs * 1.15;
    const dx = Math.max(P.x - hw - px, 0, px - (P.x + hw)), dy = Math.max(P.y - h * 1.3 - py, 0, py - (P.y + 3));
    const miss = Math.hypot(dx, dy) * view.s;  // in screen pixels
    const other = personAt(M, px, py, touch ? 1.2 : 1);
    // Forgiving: right on him, a few pixels off, or a near miss onto empty ground all count
    const near = touch ? 22 : 14;
    if (miss <= (touch ? 10 : 6) || (miss <= near && (!other || other === P))) {
      g.claimed = i;
      try { await A.api('act', { round: i }); } catch (err) { A.toast(err.message); if (g && g.claimed === i) g.claimed = -1; }
      return;
    }
    if (!other) return; // just ground: nothing happens
    g.frozenUntil = now + FREEZE_MS;
    g.miss = { at: [px, py], time: now };
    const wrapEl = document.querySelector('.odd-wrap');
    wrapEl.classList.remove('shake'); void wrapEl.offsetWidth; wrapEl.classList.add('shake');
  }
  const canvasEl = $('oddCanvas');
  let press = null;
  canvasEl.addEventListener('pointermove', e => {
    if (!g || !playing()) return;
    const [mx, my] = toScene(e);
    if (e.pointerType === 'mouse') { lens.on = true; lens.touch = false; lens.mx = mx; lens.my = my; return; }
    if (press) { lens.on = true; lens.touch = true; lens.mx = mx; lens.my = my; lens.hideAt = 0; if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press.moved = true; }
  });
  canvasEl.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') lens.on = false; });
  canvasEl.addEventListener('pointerdown', e => {
    if (!g || !playing()) return;
    const [mx, my] = toScene(e);
    if (e.pointerType === 'mouse') { lens.on = true; lens.mx = mx; lens.my = my; choose(mx, my, false); return; }
    // Touch: drag to look through the loupe; a quick tap picks
    press = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
    lens.on = true; lens.touch = true; lens.mx = mx; lens.my = my; lens.hideAt = 0;
    try { canvasEl.setPointerCapture(e.pointerId); } catch {}
  });
  canvasEl.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' || !press) return;
    const quick = !press.moved && Date.now() - press.t < 350;
    press = null;
    lens.hideAt = Date.now() + 1400;
    if (quick) { const [mx, my] = toScene(e); choose(mx, my, true); }
  });
  canvasEl.addEventListener('pointercancel', () => { press = null; lens.hideAt = Date.now() + 600; });
  window.addEventListener('resize', () => { if (g && !g.raf && playing()) frame(); });

  // ---------- results ----------
  // Each round's scene, small, with a ring round where Peeter was
  function miniMap(M, w) {
    const c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1, s = w / MW;
    c.width = w * dpr; c.height = Math.round(MH * s) * dpr; c.style.width = w + 'px'; c.style.height = Math.round(MH * s) + 'px';
    const x = c.getContext('2d'); x.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
    drawScene(x, M);
    const [px, py] = peeterMid(M);
    x.strokeStyle = '#2ee59d'; x.lineWidth = 12; x.beginPath(); x.arc(px, py, 70, 0, 7); x.stroke();
    x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.beginPath(); x.arc(px, py, 70, 0, 7); x.stroke();
    return c;
  }
  function renderResults() {
    const d = data(), pts = round().points || {};
    const maps = g.maps;
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    const box = $('oddResults');
    box.innerHTML = `
      <div class="odd-compare compare-row">${maps.map((M, i) => {
        const h = d.hunts[i] || {};
        return `<div class="cmp"><div class="cmp-title">Round ${i + 1} · ${THEME_NAMES[M.theme]}</div><div class="cmp-pics" data-w="${i}"></div>
          <div class="small">${h.winner ? `⚡ ${nameOf(h.winner)} · ${h.time.toFixed(1)}s` : 'nobody found him'}</div></div>`;
      }).join('')}</div>
      ${A.resultCards(players, pts, p => d.hunts.map(h => (h.winner === p.id ? `<span class="best">★ ${h.time.toFixed(1)}s</span>` : '<span class="muted">·</span>')))}`;
    box.querySelectorAll('.cmp-pics').forEach(el => el.append(miniMap(maps[Number(el.dataset.w)], 230)));
  }

  function render() {
    ensureState();
    const revealed = A.state.phase !== 'playing';
    document.querySelector('.odd-wrap').hidden = revealed;
    $('oddHud').hidden = revealed;
    $('oddResults').hidden = !revealed;
    if (revealed) { $('oddLoupe').hidden = true; $('oddPoster').hidden = true; renderResults(); return; }
    renderHud();
    if (!g.raf) frame();
  }

  A.modes.oddone = {
    render,
    sideStatus: () => '🔎 looking for Peeter',
    // For automated tests: where Peeter is on screen right now.
    targetPoint() {
      if (!g || !canTap()) return null;
      const d = data(), [x, y] = peeterMid(g.maps[d.current]);
      const rect = $('oddCanvas').getBoundingClientRect();
      return { x: rect.left + x * view.s, y: rect.top + y * view.s, round: d.current };
    },
  };
  // For the key art and checks
  A.findPeeter = { makeMap, drawScene, drawPerson, PEETER, MW, MH };
})();
