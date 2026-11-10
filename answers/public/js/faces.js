// Mini-game: Face Mash. Two famous faces blended into one; name them before anyone else.
// Each photo's eyes and mouth are found with a small face detector (vendor/face-api, MIT),
// then both faces are warped so their eyes and mouths line up exactly, and mixed 50/50.
(() => {
  const { $ } = A;
  const SIZE = 512;
  // Where the left eye, right eye and mouth land in the blended picture
  const SPOT = [[196, 232], [316, 232], [256, 352]];
  let f = null;
  let api = null;
  const round = () => A.state.round;
  const data = () => round().data || {};

  // ---------- face detection ----------
  function loadApi() {
    if (!api) {
      // Relative to the page, so it works on the game server and in the practice page alike
      const dir = new URL('vendor/face-api/', document.baseURI).href;
      api = import(dir + 'face-api.esm.js').then(async m => {
        const faceapi = m.default || m;
        await faceapi.nets.tinyFaceDetector.loadFromUri(dir);
        await faceapi.nets.faceLandmark68Net.loadFromUri(dir);
        return faceapi;
      }).catch(err => { console.warn('Face detector unavailable', err); return null; });
    }
    return api;
  }

  const avg = pts => [pts.reduce((s, p) => s + p.x, 0) / pts.length, pts.reduce((s, p) => s + p.y, 0) / pts.length];
  async function landmarks(img) {
    const faceapi = await loadApi();
    if (faceapi) {
      try {
        const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 });
        const all = await faceapi.detectAllFaces(img, opts).withFaceLandmarks();
        if (all.length) {
          const best = all.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
          const p = best.landmarks.positions;
          return [avg(p.slice(36, 42)), avg(p.slice(42, 48)), avg(p.slice(48, 68))];
        }
      } catch (err) { console.warn('Face detection failed', err); }
    }
    // No face found: guess a head in the upper middle of the photo
    const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h);
    return [[w / 2 - s * 0.12, h * 0.3], [w / 2 + s * 0.12, h * 0.3], [w / 2, h * 0.3 + s * 0.24]];
  }

  // The transform that sends three source points to three destination points.
  function affine(src, dst) {
    const [[x0, y0], [x1, y1], [x2, y2]] = src;
    const det = x0 * (y1 - y2) - x1 * (y0 - y2) + x2 * (y0 - y1);
    const solve = k => {
      const [a, b, c] = dst.map(d => d[k]);
      return [
        (a * (y1 - y2) - b * (y0 - y2) + c * (y0 - y1)) / det,
        (x0 * (b - c) - x1 * (a - c) + x2 * (a - b)) / det,
        (x0 * (y1 * c - y2 * b) - x1 * (y0 * c - y2 * a) + x2 * (y0 * b - y1 * a)) / det,
      ];
    };
    const [a, c, e] = solve(0), [b, d, ff] = solve(1);
    return [a, b, c, d, e, ff];
  }

  function aligned(img, marks) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d8d0c4';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.setTransform(...affine(marks, SPOT));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0);
    return c;
  }

  function blend(a, b) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.drawImage(a, 0, 0);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(b, 0, 0);
    ctx.globalAlpha = 1;
    // Soft vignette so the eye goes to the face, not the mismatched backgrounds
    const g = ctx.createRadialGradient(SIZE / 2, SIZE * 0.52, SIZE * 0.26, SIZE / 2, SIZE * 0.52, SIZE * 0.62);
    g.addColorStop(0, 'rgba(255,243,223,0)');
    g.addColorStop(1, 'rgba(255,243,223,0.92)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    return c;
  }

  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

  async function prepare(n) {
    if (f.pairs[n]) return f.pairs[n];
    const pr = (async () => {
      const urls = [0, 1].map(w => (A.faceSrc ? A.faceSrc(n, w) : `/api/face?code=${A.state.code}&r=${round().number}&n=${n}&w=${w}`));
      const imgs = await Promise.all(urls.map(loadImg));
      const marks = await Promise.all(imgs.map(landmarks));
      const sides = imgs.map((img, k) => aligned(img, marks[k]));
      return { sides, mash: blend(sides[0], sides[1]) };
    })();
    pr.then(v => { pr.value = v; if (!f.raf) drawMash(); }, () => { if (f.pairs[n] === pr) f.pairs[n] = null; });
    f.pairs[n] = pr;
    return pr;
  }

  // ---------- local round state ----------
  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (f && f.key === key) return;
    f = { key, pairs: [], got: {}, lastPair: -1, raf: null };
    loadApi();
  }

  // ---------- drawing ----------
  function drawMash() {
    if (!f) return;
    f.raf = null;
    const d = data();
    if (A.state.phase !== 'playing' || round().mode !== 'faces' || d.current < 0) return;
    const cv = $('mashCanvas'), ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1, px = Math.round(cv.clientWidth * dpr);
    if (cv.width !== px) { cv.width = cv.height = px; }
    const pending = f.pairs[d.current];
    const done = pending && pending.value;
    if (!done) {
      ctx.fillStyle = '#efe6d6'; ctx.fillRect(0, 0, cv.width, cv.height);
      return; // drawn as soon as the faces are ready
    }
    // Starts blocky, sharpens over the first 15 seconds; clear once the answer is shown
    const t = Math.max(0, (A.serverNow() - d.pairStart) / 1000);
    const block = d.stage === 'answer' ? 1 : Math.max(1, Math.round(28 * Math.pow(1 - Math.min(1, t / 15), 1.6)));
    const small = document.createElement('canvas');
    small.width = small.height = Math.max(8, Math.round(SIZE / block));
    small.getContext('2d').drawImage(done.mash, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = block <= 1;
    ctx.drawImage(small, 0, 0, cv.width, cv.height);
    if (d.stage === 'look') f.raf = requestAnimationFrame(drawMash);
  }

  function renderPlay() {
    const d = data();
    const i = d.current;
    const p = (d.pairs || [])[i];
    const me = A.me();
    const canPlay = me && me.playing;
    $('mashCount').textContent = i >= 0 ? `Mash ${i + 1} of ${d.count}` : '';
    $('hudTimer').hidden = d.stage !== 'look';
    $('mashDots').innerHTML = Array.from({ length: d.count || 5 }, (_, k) => {
      const q = (d.pairs || [])[k];
      const mine = q ? q.solved.reduce((n, list) => n + (list.some(x => x.id === A.myId()) ? 1 : 0), 0) : 0;
      const past = k < i || (k === i && d.stage === 'answer');
      return `<span class="${mine === 2 ? 'ok' : mine === 1 ? 'meh' : past ? 'miss' : k === i ? 'now' : ''}">${mine ? mine + '/2' : '?'}</span>`;
    }).join('');
    if (d.error) { $('mashPrompt').textContent = d.error; $('mashForm').hidden = true; return; }
    if (i < 0) { $('mashPrompt').textContent = 'Mixing the faces…'; $('mashForm').hidden = true; $('mashReveal').hidden = true; return; }

    // Get every pair ready in the background
    for (let k = 0; k < (d.pairs || []).length; k++) prepare(k);

    const answered = d.stage === 'answer';
    $('mashPrompt').textContent = answered ? 'It was…' : 'Who\'s in this face?';
    if (f.lastPair !== i) {
      f.lastPair = i;
      $('mashInput').value = '';
      $('mashMsg').textContent = '';
      if (canPlay) setTimeout(() => $('mashInput').focus(), 30);
    }
    const mineBoth = p.solved.every(list => list.some(x => x.id === A.myId()));
    $('mashForm').hidden = answered || !canPlay || mineBoth;

    // Who has named whom so far
    const players = Object.fromEntries(A.state.players.map(q => [q.id, q]));
    $('mashSlots').innerHTML = [0, 1].map(j => {
      const list = p.solved[j].slice().sort((a, b) => a.time - b.time);
      const mine = list.find(x => x.id === A.myId());
      const name = p.people ? p.people[j].name : mine ? (f.got[i + ':' + j] || '???') : '???';
      return `<div class="mash-slot ${mine ? 'got' : ''} ${p.people ? 'shown' : ''}">
        <b>${A.escape(name)}</b>
        <div class="mash-who">${list.map(x => players[x.id] ? `<span class="tag" style="--c:${players[x.id].color}">${x.first ? '⚡ ' : ''}${A.escape(players[x.id].name)} ${x.time.toFixed(1)}s</span>` : '').join('') || '<em>nobody yet</em>'}</div>
      </div>`;
    }).join('<span class="mash-plus">+</span>');

    // The answer: both original faces, with their photo credits
    $('mashReveal').hidden = !answered;
    if (answered && p.people && $('mashReveal').dataset.i !== String(i)) {
      $('mashReveal').dataset.i = i;
      $('mashReveal').innerHTML = '';
      prepare(i).then(v => {
        if (f.lastPair !== i) return;
        $('mashReveal').innerHTML = [0, 1].map(j => `<figure><canvas data-j="${j}" width="${SIZE}" height="${SIZE}"></canvas>
          <figcaption><b>${A.escape(p.people[j].name)}</b><small>Photo: ${A.escape(p.people[j].credit)}</small></figcaption></figure>`).join('');
        $('mashReveal').querySelectorAll('canvas').forEach(c => c.getContext('2d').drawImage(v.sides[Number(c.dataset.j)], 0, 0));
      }).catch(() => {});
    }
    if (!f.raf) drawMash();
  }

  $('mashForm').addEventListener('submit', async e => {
    e.preventDefault();
    const d = data(), input = $('mashInput'), guess = input.value.trim();
    if (!guess || d.stage !== 'look') return;
    const pair = d.current;
    try {
      const res = await A.api('act', { pair, guess });
      if (res.wrong) {
        if (res.slow) return;
        $('mashMsg').textContent = `Nope, not ${guess}. Keep guessing!`;
        $('mashMsg').className = 'tune-msg bad';
        const form = $('mashForm');
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      } else {
        for (const g of res.got) f.got[pair + ':' + g.which] = g.name;
        $('mashMsg').textContent = res.got.map(g => `✓ ${g.name}! +${g.points}${g.first ? ' ⚡ first!' : ''}`).join('   ');
        $('mashMsg').className = 'tune-msg good';
      }
      input.value = '';
      renderPlay();
    } catch (err) { $('mashMsg').textContent = err.message; }
  });

  function renderResults() {
    const d = data();
    const pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    $('mashResults').innerHTML = `<div class="compare-row mash-gallery">${(d.pairs || []).map((p, i) => `
        <div class="mash-card" style="--i:${i}"><canvas data-i="${i}" width="${SIZE}" height="${SIZE}"></canvas>
        <b>${p.people ? p.people.map(x => A.escape(x.name)).join(' + ') : ''}</b></div>`).join('')}</div>
      ${A.resultCards(players, pts, pl => (d.pairs || []).map(p => {
        const n = p.solved.reduce((s, list) => s + (list.some(x => x.id === pl.id) ? 1 : 0), 0);
        return `<span class="${n === 2 ? 'best' : n ? '' : 'miss'}">${n}/2</span>`;
      }))}`;
    $('mashResults').querySelectorAll('canvas').forEach(c => {
      prepare(Number(c.dataset.i)).then(v => c.getContext('2d').drawImage(v.mash, 0, 0)).catch(() => {});
    });
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('mashStage').hidden = revealed;
    $('mashResults').hidden = !revealed;
    if (revealed) renderResults(); else renderPlay();
  }

  A.modes.faces = {
    render,
    sideStatus: p => {
      const d = data(), q = (d.pairs || [])[d.current];
      if (!q) return '🤔';
      const n = q.solved.reduce((s, list) => s + (list.some(x => x.id === p.id) ? 1 : 0), 0);
      return n === 2 ? '✓ both!' : n ? '1 of 2' : '🤔 thinking';
    },
  };
})();
