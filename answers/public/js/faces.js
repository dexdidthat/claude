// Mini-game: Face Mash. Two famous faces blended into one; name them before anyone else.
// The merges are made ahead of time with real face morphing (tools/make-merges.py);
// a lab machine cooks each one up before it appears and slowly sharpens.
(() => {
  const { $ } = A;
  const SIZE = 512;
  // Where the left eye, right eye and mouth land in the blended picture
  const SPOT = [[196, 232], [316, 232], [256, 352]];
  let f = null;
  let api = null;
  const round = () => A.state.round;
  const data = () => round().data || {};

  // ---------- the pictures ----------
  // The merges are made ahead of time (tools/make-merges.py) and served from faces/
  const url = path => new URL('faces/' + path, document.baseURI).href;
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  function prepare(n) {
    if (f.pairs[n]) return f.pairs[n];
    const p = (data().pairs || [])[n];
    if (!p) return Promise.reject(new Error('no pair'));
    const pr = loadImg(url('merges/' + p.img)).then(img => ({ mash: img }));
    pr.then(v => { pr.value = v; if (!f.raf) drawMash(); }, () => { if (f.pairs[n] === pr) f.pairs[n] = null; });
    f.pairs[n] = pr;
    return pr;
  }

  // ---------- local round state ----------
  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (f && f.key === key) return;
    f = { key, pairs: [], got: {}, lastPair: -1, raf: null };
  }

  // ---------- drawing ----------
  const STATUS = ['LOADING SUBJECTS…', 'EXTRACTING FACES…', 'MIXING DNA…', 'SHAKING…', 'COOKING…', 'ALMOST DONE…'];
  function drawMash() {
    if (!f) return;
    f.raf = null;
    const d = data();
    if (A.state.phase !== 'playing' || round().mode !== 'faces' || d.current < 0) return;
    const lab = $('mashLab'), now = A.serverNow();
    const cooking = d.stage === 'look' && now < d.pairStart;
    lab.classList.toggle('cooking', cooking);
    lab.classList.toggle('done', !cooking);
    if (cooking) {
      const total = 4200, k = 1 - Math.max(0, d.pairStart - now) / total;
      lab.style.setProperty('--k', Math.max(0, Math.min(1, k)).toFixed(3));
      $('mashStatus').textContent = STATUS[Math.min(STATUS.length - 1, Math.floor(k * STATUS.length))];
    } else {
      lab.style.setProperty('--k', '1');
      $('mashStatus').textContent = d.stage === 'answer' ? 'SUBJECTS IDENTIFIED' : 'WHO IS THIS?';
      if (f.dinged !== d.current) { f.dinged = d.current; setTimeout(() => { renderPlay(); if (!$('mashForm').hidden) $('mashInput').focus(); }, 0); lab.classList.remove('ding'); void lab.offsetWidth; lab.classList.add('ding'); }
    }
    const cv = $('mashCanvas'), ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1, px = Math.round(cv.clientWidth * dpr);
    if (px && cv.width !== px) { cv.width = cv.height = px; }
    const pending = f.pairs[d.current], done = pending && pending.value;
    if (done && !cooking) {
      // Starts blocky and sharpens over the first 5 seconds; clear once the answer is shown
      const t = Math.max(0, (now - d.pairStart) / 1000);
      const block = d.stage === 'answer' ? 1 : Math.max(1, Math.round(28 * Math.pow(1 - Math.min(1, t / 5), 2)));
      const size = done.mash.naturalWidth || 448, small = document.createElement('canvas');
      small.width = small.height = Math.max(8, Math.round(size / block));
      small.getContext('2d').drawImage(done.mash, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = block <= 1;
      ctx.drawImage(small, 0, 0, cv.width, cv.height);
    } else ctx.clearRect(0, 0, cv.width, cv.height);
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
    if (i < 0) { $('mashPrompt').textContent = 'Warming up the machine…'; $('mashForm').hidden = true; $('mashReveal').hidden = true; return; }

    // Get every pair ready in the background
    for (let k = 0; k < (d.pairs || []).length; k++) prepare(k);

    const answered = d.stage === 'answer';
    const cookingNow = d.stage === 'look' && A.serverNow() < d.pairStart;
    $('mashPrompt').textContent = answered ? 'It was…' : cookingNow ? 'The machine is cooking…' : 'Who\'s in this face?';
    if (f.lastPair !== i) {
      f.lastPair = i;
      $('mashInput').value = '';
      $('mashMsg').textContent = '';

    }
    const mineBoth = p.solved.every(list => list.some(x => x.id === A.myId()));
    const gaveUp = f.gaveUp === i;
    $('mashForm').hidden = answered || !canPlay || mineBoth || cookingNow || gaveUp;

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
      A.sawFace && A.sawFace(p.people.map(x => x.face).sort().join('+')); // don't serve this pair to this browser again
      $('mashReveal').innerHTML = '';
      $('mashReveal').innerHTML = [0, 1].map(j => `<figure><img src="${url('people/' + p.people[j].face)}" alt="">
        <figcaption><b>${A.escape(p.people[j].name)}</b><small>Photo: ${A.escape(p.people[j].credit)}</small></figcaption></figure>`).join('');
    }
    if (!f.raf) drawMash();
  }

  // Give up on this face: stop guessing and wait for the reveal
  $('mashGiveUp').addEventListener('click', async () => {
    const d = data();
    if (d.stage !== 'look') return;
    try { await A.api('act', { pair: d.current, giveUp: true }); f.gaveUp = d.current; $('mashMsg').textContent = 'You gave up on this one. Wait for the reveal…'; $('mashMsg').className = 'tune-msg'; renderPlay(); } catch (err) { $('mashMsg').textContent = err.message; }
  });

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
        <div class="mash-card" style="--i:${i}"><img src="${url('merges/' + p.img)}" alt="">
        <b>${p.people ? p.people.map(x => A.escape(x.name)).join(' + ') : ''}</b></div>`).join('')}</div>
      ${A.resultCards(players, pts, pl => (d.pairs || []).map(p => {
        const n = p.solved.reduce((s, list) => s + (list.some(x => x.id === pl.id) ? 1 : 0), 0);
        return `<span class="${n === 2 ? 'best' : n ? '' : 'miss'}">${n}/2</span>`;
      }))}`;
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
