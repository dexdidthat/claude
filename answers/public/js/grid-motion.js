// GridMotion from React Bits (https://reactbits.dev), JS-CSS variant, ported from the React component to
// plain JavaScript: the same layout maths, drift, parallax and spotlight, without React.
// A tilted wall of tiles whose rows drift sideways, past each other.
//   const wall = GridMotion(container, { items, rows, aspectRatio, gap, radius, angle, tilt, speed, ... })
//   wall.update({ ...newOptions })   wall.destroy()
// items: image URLs/paths (photos), other strings (text tiles), { src, alt }, or DOM nodes (cloned into each
// tile that shows them; items repeat to fill the wall). interactive: true leaves the tiles in the
// accessibility tree, for walls you click on (the React version always hides them from screen readers).
// cycle: true (an addition to the original) makes every row hold every item once per lap, each row starting
// further along the list, so all the items stay in view; the original gives each row a slice of the list.
// Styles: .grid-motion and friends in style.css.
(function () {
const THEMES = {
  dark: {
    tile: '#1b1922',
    text: 'rgba(255, 255, 255, 0.78)',
    border: 'rgba(255, 255, 255, 0.07)'
  },
  light: {
    tile: '#f4f4f5',
    text: '#3f3f46',
    border: 'rgba(24, 24, 27, 0.08)'
  }
};

const DIRECTIONS = ['alternate', 'left', 'right'];
const IMAGE = /^(https?:\/\/|\/\/|\/|\.\.?\/|data:image\/|blob:)|\.(avif|gif|jpe?g|png|svg|webp)(\?.*)?$/i;
const INERTIA = [0.42, 0.32, 0.26, 0.22];
const PACE = [1, 0.86, 1.12, 0.94];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value, total) => ((value % total) + total) % total;
const smoothstep = (edge0, edge1, value) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const feather = (side, zone) => {
  const stops = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const alpha = t * t * t * (t * (t * 6 - 15) + 10);
    stops.push(`rgba(0, 0, 0, ${alpha.toFixed(4)}) ${(t * zone).toFixed(2)}%`);
  }
  const mirrored = stops.map((_, i) => {
    const t = (12 - i) / 12;
    const alpha = t * t * t * (t * (t * 6 - 15) + 10);
    return `rgba(0, 0, 0, ${alpha.toFixed(4)}) ${(100 - t * zone).toFixed(2)}%`;
  });
  return `linear-gradient(${side}, ${stops.join(', ')}, ${mirrored.join(', ')})`;
};

const toTile = item => {
  if (item === null || item === undefined || item === false) return { kind: 'empty' };
  if (item instanceof Node) return { kind: 'node', node: item };
  if (typeof item === 'object' && 'src' in item && typeof item.src === 'string') {
    return { kind: 'image', src: item.src, alt: item.alt ?? '' };
  }
  const text = String(item).trim();
  return IMAGE.test(text) ? { kind: 'image', src: text, alt: '' } : { kind: 'text', text };
};

const EMPTY = { kind: 'empty' };

const makeTile = tile => {
  const el = document.createElement('div');
  el.className = 'grid-motion__tile';
  if (tile.kind === 'image') {
    const img = document.createElement('img');
    img.src = tile.src;
    img.alt = tile.alt;
    img.draggable = false;
    img.decoding = 'async';
    el.appendChild(img);
  } else if (tile.kind === 'text') {
    const span = document.createElement('span');
    span.className = 'grid-motion__text';
    span.textContent = tile.text;
    el.appendChild(span);
  } else if (tile.kind === 'node') {
    el.appendChild(tile.node.cloneNode(true));
  }
  return el;
};

const DEFAULTS = {
  items: [],
  rows: 4,
  aspectRatio: 1.33,
  gap: 16,
  radius: 14,
  angle: -12,
  tilt: 0,
  speed: 24,
  direction: 'alternate',
  parallax: 0.5,
  spotlight: 0.6,
  dim: 0.35,
  grayscale: false,
  fade: 0.5,
  tileColor: undefined,
  textColor: undefined,
  theme: 'dark',
  className: '',
  interactive: false,
  cycle: false
};

const toSettings = o => ({
  rows: clamp(Math.round(o.rows), 1, 12),
  aspect: clamp(o.aspectRatio, 0.3, 4),
  gap: Math.max(0, o.gap),
  angle: o.angle,
  tilt: clamp(o.tilt, 0, 75),
  speed: o.speed,
  direction: DIRECTIONS.includes(o.direction) ? o.direction : 'alternate',
  parallax: clamp(o.parallax, 0, 1),
  spotlight: clamp(o.spotlight, 0, 1),
  dim: clamp(o.dim, 0, 1),
  fade: clamp(o.fade, 0, 1)
});

const computeLayout = (size, settings) => {
  const { width, height } = size;
  if (!width || !height) return null;
  const turn = (settings.angle * Math.PI) / 180;
  const lean = (settings.tilt * Math.PI) / 180;
  const cos = Math.abs(Math.cos(turn));
  const sin = Math.abs(Math.sin(turn));
  const planeHeight = ((width * sin + height * cos) / Math.max(0.3, Math.cos(lean))) * 1.12;
  const planeWidth = (width * cos + height * sin) * (1 + Math.sin(lean) * 0.9) * 1.12;
  const tileHeight = Math.max(16, (planeHeight - settings.gap * (settings.rows - 1)) / settings.rows);
  const tileWidth = tileHeight * settings.aspect;
  const step = tileWidth + settings.gap;
  const perRow = Math.ceil(planeWidth / step) + 1;
  const period = perRow * step;
  return {
    planeWidth,
    planeHeight,
    tileWidth,
    tileHeight,
    step,
    perRow,
    period,
    copies: Math.ceil(planeWidth / period) + 2,
    top: (planeHeight - settings.rows * tileHeight - (settings.rows - 1) * settings.gap) / 2,
    perspective: Math.max(width, height) * 1.5
  };
};

function GridMotion(host, options = {}) {
  let opts = { ...DEFAULTS, ...options };
  const root = document.createElement('div');
  host.appendChild(root);

  const motion = { offsets: [], shifts: [], intro: 0, pointer: { x: 0, y: 0, active: false } };
  const settingsRef = { current: toSettings(opts) };
  let size = { width: 0, height: 0 };
  let tiles = opts.items.map(toTile);
  let layout = null;
  let layoutKey = '';
  let plane = null;
  let stopLoop = null;

  // The root's classes and inline styles (the React component's className and style props)
  const styleRoot = () => {
    const s = settingsRef.current;
    const palette = THEMES[opts.theme] ?? THEMES.dark;
    root.className = `grid-motion${opts.grayscale ? ' grid-motion--gray' : ''}${opts.className ? ` ${opts.className}` : ''}`;
    root.style.setProperty('--gm-tile', opts.tileColor ?? palette.tile);
    root.style.setProperty('--gm-text', opts.textColor ?? palette.text);
    root.style.setProperty('--gm-border', palette.border);
    root.style.setProperty('--gm-radius', `${Math.max(0, opts.radius)}px`);
    root.style.setProperty('--gm-dim', String(s.dim));
    root.style.perspective = layout && s.tilt > 0 ? `${layout.perspective}px` : '';
    const mask = s.fade > 0 ? `${feather('to right', s.fade * 34)}, ${feather('to bottom', s.fade * 44)}` : '';
    root.style.maskImage = mask;
    root.style.webkitMaskImage = mask;
    root.style.maskComposite = mask ? 'intersect' : '';
    root.style.webkitMaskComposite = mask ? 'source-in' : '';
  };

  // Rebuild the wall's tiles (React re-rendered them whenever the layout or the items changed)
  const render = () => {
    const s = settingsRef.current;
    layout = computeLayout(size, s);
    if (layout && opts.cycle && tiles.length) {
      // Round each row up to whole laps of the list (the period and copies follow from perRow)
      layout.perRow = Math.ceil(layout.perRow / tiles.length) * tiles.length;
      layout.period = layout.perRow * layout.step;
      layout.copies = Math.ceil(layout.planeWidth / layout.period) + 2;
    }
    styleRoot();
    if (stopLoop) stopLoop();
    stopLoop = null;
    if (plane) plane.remove();
    plane = null;
    if (!layout) return;
    plane = document.createElement('div');
    plane.className = 'grid-motion__plane';
    if (!opts.interactive) plane.setAttribute('aria-hidden', 'true');
    Object.assign(plane.style, {
      width: `${layout.planeWidth}px`,
      height: `${layout.planeHeight}px`,
      transform: `translate(-50%, -50%) rotateX(${s.tilt}deg) rotateZ(${s.angle}deg)`
    });
    plane.style.setProperty('--gm-gap', `${s.gap}px`);
    plane.style.setProperty('--gm-tile-w', `${layout.tileWidth}px`);
    plane.style.setProperty('--gm-tile-h', `${layout.tileHeight}px`);
    plane.style.setProperty('--gm-font', `${clamp(layout.tileHeight * 0.12, 12, 32)}px`);
    for (let r = 0; r < s.rows; r++) {
      const lead = opts.cycle ? Math.round(tiles.length * 0.38) * r : r * layout.perRow;
      const sequence = Array.from({ length: layout.perRow }, (_, j) =>
        tiles.length ? tiles[(lead + j) % tiles.length] : EMPTY
      );
      const row = document.createElement('div');
      row.className = 'grid-motion__row';
      row.style.top = `${layout.top + r * (layout.tileHeight + s.gap)}px`;
      for (let k = 0; k < layout.copies * layout.perRow; k++) row.appendChild(makeTile(sequence[k % layout.perRow]));
      plane.appendChild(row);
    }
    root.appendChild(plane);
    stopLoop = animate(plane, layout);
  };

  const relayout = () => {
    const s = settingsRef.current;
    const key = [size.width, size.height, s.angle, s.tilt, s.rows, s.gap, s.aspect].join();
    if (key !== layoutKey) {
      layoutKey = key;
      render();
    } else styleRoot();
  };

  // The animation loop (the React component's second effect)
  const animate = (plane, layout) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const rowEls = Array.from(plane.children);
    const tileEls = rowEls.map(row => Array.from(row.children));
    const spots = tileEls.map(list => new Float32Array(list.length));
    const written = tileEls.map(list => new Float32Array(list.length));
    let raf = 0;
    let last = performance.now();
    let visible = true;
    let alive = true;
    if (motion.intro >= 1) plane.style.opacity = '1';

    const frame = now => {
      raf = 0;
      if (!alive) return;
      const s = settingsRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (motion.intro < 1) {
        motion.intro = Math.min(1, motion.intro + dt / 0.9);
        plane.style.opacity = String(1 - (1 - motion.intro) ** 3);
      }

      const rect = root.getBoundingClientRect();
      const scale = rect.width ? root.clientWidth / rect.width : 1;
      const halfWidth = root.clientWidth / 2 || 1;
      const halfHeight = root.clientHeight / 2 || 1;
      const px = (motion.pointer.x - rect.left) * scale - halfWidth;
      const py = (motion.pointer.y - rect.top) * scale - halfHeight;
      const inside = motion.pointer.active && Math.abs(px) <= halfWidth && Math.abs(py) <= halfHeight;
      const lean = (s.tilt * Math.PI) / 180;
      const turn = (s.angle * Math.PI) / 180;
      const depth = layout.perspective;
      let flatY = py;
      let flatX = px;
      if (lean > 0.0001) {
        flatY = (py * depth) / (depth * Math.cos(lean) + py * Math.sin(lean));
        flatX = (px * (depth - flatY * Math.sin(lean))) / depth;
      }
      const planeX = flatX * Math.cos(turn) + flatY * Math.sin(turn);
      const planeY = -flatX * Math.sin(turn) + flatY * Math.cos(turn);
      const nudge = motion.pointer.active ? clamp(px / halfWidth, -1, 1) : 0;
      const reach = (0.6 + 2.2 * s.spotlight) * Math.max(layout.tileWidth, layout.tileHeight);
      const settle = 1 - Math.exp(-dt / 0.22);

      rowEls.forEach((row, r) => {
        const drift = s.direction === 'left' ? -1 : s.direction === 'right' ? 1 : r % 2 ? 1 : -1;
        if (motion.offsets[r] === undefined) {
          motion.offsets[r] = r * layout.step * 0.37;
          motion.shifts[r] = 0;
        }
        if (!reduce) motion.offsets[r] += s.speed * drift * PACE[r % PACE.length] * dt;
        const target = reduce ? 0 : s.parallax * layout.tileWidth * 1.2 * nudge * (r % 2 ? -1 : 1);
        motion.shifts[r] += (target - motion.shifts[r]) * (1 - Math.exp(-dt / INERTIA[r % INERTIA.length]));
        const x = -layout.period + wrap(motion.offsets[r] + motion.shifts[r], layout.period);
        row.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;

        const rowY = layout.top + r * (layout.tileHeight + s.gap) + layout.tileHeight / 2 - layout.planeHeight / 2;
        const left = x - layout.planeWidth / 2 + layout.tileWidth / 2;
        const list = tileEls[r];
        const values = spots[r];
        const marks = written[r];
        for (let k = 0; k < list.length; k++) {
          let wanted = 0;
          if (inside && s.spotlight > 0) {
            const distance = Math.hypot(left + k * layout.step - planeX, rowY - planeY) / reach;
            wanted = 1 - smoothstep(0.25, 1, distance);
          }
          values[k] += (wanted - values[k]) * settle;
          if (Math.abs(values[k] - marks[k]) > 0.004 || (wanted === 0 && values[k] < 0.004 && marks[k] !== 0)) {
            marks[k] = values[k] < 0.004 ? 0 : values[k];
            list[k].style.setProperty('--spot', marks[k].toFixed(3));
          }
        }
      });

      if (visible) raf = requestAnimationFrame(frame);
    };

    const visibility = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    visibility.observe(root);
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      visibility.disconnect();
    };
  };

  // Size and pointer tracking (the React component's first effect)
  const observer = new ResizeObserver(() => {
    const width = Math.round(root.clientWidth);
    const height = Math.round(root.clientHeight);
    if (size.width !== width || size.height !== height) {
      size = { width, height };
      relayout();
    }
  });
  observer.observe(root);
  const onMove = event => {
    motion.pointer.x = event.clientX;
    motion.pointer.y = event.clientY;
    motion.pointer.active = true;
  };
  const onUp = event => {
    if (event.pointerType === 'touch') motion.pointer.active = false;
  };
  const onLeave = () => {
    motion.pointer.active = false;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('blur', onLeave);
  document.documentElement.addEventListener('pointerleave', onLeave);

  styleRoot();

  return {
    element: root,
    update(next = {}) {
      const itemsChanged = 'items' in next && next.items !== opts.items;
      opts = { ...opts, ...next };
      settingsRef.current = toSettings(opts);
      if (itemsChanged) {
        tiles = opts.items.map(toTile);
        layoutKey = '';
      }
      relayout();
    },
    destroy() {
      if (stopLoop) stopLoop();
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('blur', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      root.remove();
    }
  };
}

window.GridMotion = GridMotion;
})();
