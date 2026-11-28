// Mini-game: Keyboard Derby. Type the passage; your blob races down the track as you go.
(() => {
  const { $ } = A;
  let t = null;
  const round = () => A.state.round;
  const data = () => round().data || {};

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (t && t.key === key) return;
    const passage = data().passage || '';
    const words = passage.split(' ').map((w, i, all) => (i < all.length - 1 ? w + ' ' : w));
    t = { key, passage, words, wi: 0, base: 0, errors: 0, lastLen: 0, finished: false, place: null, wpm: null, lastSend: 0, countdownShown: null, raf: null };
  }

  const started = () => A.serverNow() >= data().raceStart;
  const canType = () => {
    const m = A.me();
    return A.state.phase === 'playing' && round().mode === 'typerace' && m && m.playing && started() && t && !t.finished;
  };

  // ---------- sending progress ----------
  async function send(pos) {
    t.lastSend = Date.now();
    try {
      const res = await A.api('act', { pos, errors: t.errors });
      if (res.place) { t.place = res.place; t.wpm = res.wpm; render(); }
    } catch (err) {
      if (err.data && typeof err.data.pos === 'number') {
        // Server disagrees: snap back to the last word it accepted.
        let base = 0, wi = 0;
        while (wi < t.words.length && base + t.words[wi].length <= err.data.pos) { base += t.words[wi].length; wi++; }
        t.base = base; t.wi = wi; $('raceInput').value = '';
        render();
      }
    }
  }

  // ---------- typing ----------
  const input = $('raceInput');
  input.addEventListener('paste', e => { e.preventDefault(); A.toast('No pasting! Type it out 😄'); });
  input.addEventListener('input', () => {
    if (!canType()) { input.value = ''; return; }
    const target = t.words[t.wi];
    const val = input.value;
    const ok = target.startsWith(val);
    if (!ok && val.length > t.lastLen) {
      t.errors++;
      const f = $('raceTypeBox');
      f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    }
    t.lastLen = val.length;
    if (val === target) {
      // Word done
      t.base += target.length;
      t.wi++;
      input.value = '';
      t.lastLen = 0;
      if (t.wi >= t.words.length) { t.finished = true; send(t.passage.length); }
      else send(t.base);
      renderTrack();
    }
    renderText();
    renderMyStats();
  });
  // Typing anywhere on the race screen goes into the box.
  $('mode-typerace').addEventListener('pointerdown', () => { if (canType()) setTimeout(() => input.focus(), 0); });

  // ---------- drawing ----------
  function renderText() {
    if (!t) return;
    const p = t.passage, val = input.value;
    const target = t.words[t.wi] || '';
    let good = 0;
    while (good < val.length && val[good] === target[good]) good++;
    const bad = Math.max(0, Math.min(target.length, val.length) - good);
    const at = t.base;
    const esc = A.escape;
    const html = t.finished
      ? `<span class="done">${esc(p)}</span>`
      : `<span class="done">${esc(p.slice(0, at))}</span>` +
        `<span class="word"><span class="ok">${esc(target.slice(0, good))}</span>` +
        `<span class="bad">${esc(target.slice(good, good + bad))}</span>` +
        `<span class="cursor"></span>` +
        `${esc(target.slice(good + bad))}</span>` +
        `<span class="todo">${esc(p.slice(at + target.length))}</span>`;
    $('racePassage').innerHTML = html;
    fitPassage();
    const w = $('racePassage').querySelector('.word'); if (w && w.scrollIntoView) w.scrollIntoView({ block: 'nearest' });
    $('raceTypeBox').classList.toggle('wrong', bad > 0 || val.length > target.length);
  }
  // Whatever the window size or browser zoom, the whole passage fits: the text shrinks until it does
  let fitKey = '';
  function fitPassage(force) {
    const el = $('racePassage');
    const key = el.textContent.length + ':' + el.clientWidth + 'x' + innerHeight;
    if (!force && key === fitKey) return;
    fitKey = key;
    // Shrink the text until the whole typing panel fits on screen (no cut-off lines at any zoom)
    const board = el.closest('.race-board');
    let size = Math.min(36, Math.max(18, el.clientWidth / 26));
    el.style.fontSize = size + 'px';
    const over = () => el.scrollHeight > el.clientHeight + 2 || board.scrollHeight > board.clientHeight + 2 || board.getBoundingClientRect().bottom > innerHeight - 4;
    while (over() && size > 13) { size -= 1; el.style.fontSize = size + 'px'; }
  }
  addEventListener('resize', () => { if (!$('mode-typerace').hidden) fitPassage(true); });

  function renderMyStats() {
    const d = data();
    const me = (d.progress || {})[A.myId()];
    const secs = Math.max(1, (A.serverNow() - d.raceStart) / 1000);
    const pos = t.finished ? t.passage.length : t.base + (t.words[t.wi] && t.words[t.wi].startsWith(input.value) ? input.value.length : 0);
    const wpm = t.wpm || (started() ? Math.round((pos / 5) / (secs / 60)) : 0);
    const acc = Math.round(100 * pos / Math.max(1, pos + t.errors));
    $('raceWpm').textContent = wpm;
    $('raceAcc').textContent = acc + '%';
    const place = t.place || (me && me.place) || livePlace(pos);
    $('racePlace').textContent = ordinal(place);
  }

  function livePlace(pos) {
    const d = data();
    let ahead = 0;
    for (const [id, r] of Object.entries(d.progress || {})) if (id !== A.myId() && (r.place || r.pos > pos)) ahead++;
    return ahead + 1;
  }
  const ordinal = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

  function renderTrack() {
    const d = data();
    const players = A.state.players.filter(p => p.playing);
    const len = d.length || 1;
    const box = $('raceTrack');
    const ids = players.map(p => p.id).join(',');
    if (box.dataset.ids !== ids) {
      // Build the lanes once; later updates just move the racers so they glide.
      box.dataset.ids = ids;
      box.innerHTML = players.map((p, i) => `<div class="lane ${p.id === A.myId() ? 'me' : ''}" data-id="${p.id}" style="--c:${p.color}; --i:${i}">
        <span class="lane-name">${A.escape(p.name)}</span>
        <div class="lane-track"><div class="racer">${A.avatar(p)}<span class="racer-tag"></span></div></div>
      </div>`).join('');
    }
    for (const lane of box.children) {
      const id = lane.dataset.id;
      const r = (d.progress || {})[id] || { pos: 0, wpm: 0 };
      const mine = id === A.myId();
      const pos = mine && t ? (t.finished ? len : t.base) : r.pos;
      const pct = (Math.min(1, pos / len) * 100).toFixed(2);
      const racer = lane.querySelector('.racer');
      racer.style.left = pct + '%';
      racer.style.transform = `translateX(-${pct}%)`;
      const medal = r.place ? (['🥇', '🥈', '🥉'][r.place - 1] || '🏁') + ' ' : '';
      lane.querySelector('.racer-tag').textContent = `${medal}${r.wpm || 0} wpm`;
      lane.classList.toggle('finished', !!r.place);
    }
  }

  function countdown() {
    if (!t) return;
    t.raf = null;
    if (A.state.phase !== 'playing' || round().mode !== 'typerace') return;
    const left = data().raceStart - A.serverNow();
    const el = $('raceCount');
    if (left > 0) {
      const n = Math.ceil(left / 1000);
      const txt = n > 3 ? 'Ready…' : String(n);
      if (t.countdownShown !== txt) { t.countdownShown = txt; el.textContent = txt; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
      el.hidden = false;
      input.disabled = true;
      $('raceStage').classList.add('race-wait');
    } else if (left > -700) {
      if (t.countdownShown !== 'GO!') {
        t.countdownShown = 'GO!'; el.textContent = 'GO!'; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
        input.disabled = false;
        $('raceStage').classList.remove('race-wait');
        if (A.me() && A.me().playing) input.focus();
      }
      el.hidden = false;
    } else {
      el.hidden = true;
      $('raceStage').classList.remove('race-wait');
      input.disabled = !canType();
    }
    if (started()) renderMyStats();
    t.raf = requestAnimationFrame(countdown);
  }

  function renderResults() {
    const d = data();
    const pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => {
      const ra = (d.progress || {})[a.id] || {}, rb = (d.progress || {})[b.id] || {};
      if (ra.place && rb.place) return ra.place - rb.place;
      if (ra.place || rb.place) return ra.place ? -1 : 1;
      return (rb.pos || 0) - (ra.pos || 0);
    });
    $('raceResults').innerHTML = `
      <p class="race-quote">“${A.escape(d.passage || '')}”</p>
      ${A.resultCards(players, pts, p => {
        const r = (d.progress || {})[p.id];
        if (!r) return ['<span class="muted">didn\'t start</span>'];
        const place = r.place ? `<span class="best">${['🥇', '🥈', '🥉'][r.place - 1] || '🏁'} ${ordinal(r.place)}</span>` : `<span class="miss">${Math.round(100 * r.pos / (d.length || 1))}% done</span>`;
        return [place, `<span>${r.wpm} wpm</span>`, `<span>${r.acc}% acc</span>`];
      })}`;
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('raceStage').hidden = revealed;
    $('raceResults').hidden = !revealed;
    if (revealed) { renderResults(); return; }
    const me = (data().progress || {})[A.myId()];
    if (me && me.place) { t.finished = true; t.place = me.place; t.wpm = me.wpm; }
    renderTrack();
    renderText();
    $('raceTypeBox').hidden = t.finished || !(A.me() && A.me().playing);
    $('raceDone').hidden = !t.finished;
    if (t.finished) $('raceDone').innerHTML = `🏁 You finished <b>${ordinal(t.place || 1)}</b> at <b>${t.wpm || 0} wpm</b>!`;
    if (!t.raf) countdown();
  }

  A.modes.typerace = {
    render,
    sideStatus: p => {
      const r = (data().progress || {})[p.id];
      if (!r) return '<small>on the line</small>';
      return r.place ? `🏁 ${ordinal(r.place)}` : `<small>${r.wpm} wpm</small>`;
    },
  };
})();
