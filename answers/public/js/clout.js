// Mini-game: Clout. Higher or lower, last one standing, laid out like the Higher Lower game: the
// screen splits in two, each half a photo of its topic. The left shows how many monthly searches
// it gets; on the right everyone calls whether the new one gets Higher or Lower. Then the number
// counts up, the VS circle turns ✓ or ✗, everyone's faces show which way they called (anyone who
// missed is out, unless they have a lifeline), and the right half slides over to become the left.
(() => {
  const { $ } = A;
  let local = { key: null };
  const round = () => A.state.round;
  const data = () => round().data || {};
  const player = id => A.state.players.find(p => p.id === id);
  const active = () => A.state && A.state.phase === 'playing' && round() && round().mode === 'clout';

  const big = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n);
  // Only touch an element when its contents change, so pop-in animations play once
  const put = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };
  const full = n => Math.round(n).toLocaleString('en-US');

  // A photo for each topic, from its Wikipedia page (fetched once, in the background)
  const photos = new Map();
  function photo(t) {
    if (!t || !t.wiki) return null;
    if (photos.has(t.wiki)) return photos.get(t.wiki);
    photos.set(t.wiki, null);
    fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.wiki))
      .then(r => r.json()).then(j => {
        const src = (j.thumbnail && j.thumbnail.source || '').replace(/\/\d+px-/, '/800px-') || (j.originalimage && j.originalimage.source);
        if (!src) return;
        photos.set(t.wiki, src);
        document.querySelectorAll(`.hl-bg[data-wiki="${CSS.escape(t.wiki)}"]`).forEach(el => { el.style.backgroundImage = `url("${src}")`; el.classList.add('in'); });
      }).catch(() => {});
    return null;
  }
  // One half of the screen: the topic's photo (or a big emoji until it loads), its name, and either
  // its number or, for the new topic, the Higher / Lower call
  function card(el, t, mode, champ) {
    if (!t) { el.innerHTML = ''; return; }
    const src = photo(t);
    el.innerHTML = `<div class="hl-bg ${src ? 'in' : ''}" data-wiki="${A.escape(t.wiki || '')}" style="${src ? `background-image:url('${src}')` : ''}"></div><div class="hl-emoji">${t.emoji}</div>
      <div class="hl-inner">
        <div class="hl-name">“${A.escape(t.label)}”</div>
        <div class="hl-has">has</div>
        ${mode === 'ask' ? '<div class="hl-slot"></div>' : `<div class="hl-num cl-num">${mode === 'rolling' ? '0' : full(t.views)}</div>`}
        <div class="hl-unit">${mode === 'ask' ? `monthly searches than “${A.escape(champ.label)}”` : 'monthly searches'}</div>
      </div>`;
    if (mode === 'ask') el.querySelector('.hl-slot').appendChild($('clButtons'));
  }

  // Count the hidden number up, then show the verdict
  function roll(t0, target) {
    const el = document.querySelector('#clRight .cl-num');
    if (!el) return;
    const dur = 1500;
    const step = () => {
      if (local.rollKey !== t0) return;
      const k = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = full(target * e);
      if (k < 1) requestAnimationFrame(step);
      else document.getElementById('clStage').classList.add('landed');
    };
    requestAnimationFrame(step);
  }

  function crowd(d, revealed) {
    const alive = new Set(d.alive), last = revealed ? d.last : null;
    const pick = id => (last ? last.picks[id] : (id === A.myId() && local.pick) ? local.pick : (d.picks || {})[id] || null);
    const face = (p, cls = '') => `<span class="cl-face ${cls}" style="--c:${p.color}" title="${A.escape(p.name)}">${A.avatar(p)}<i>${A.escape(p.id === A.myId() ? 'You' : p.name)}</i>${(d.lifeline || []).includes(p.id) ? '<em title="Lifeline left">🛟</em>' : ''}</span>`;
    const everyone = A.state.players.filter(p => p.playing);
    const inPlay = everyone.filter(p => alive.has(p.id) || (last && last.outs.includes(p.id)));
    const side = s => inPlay.filter(p => pick(p.id) === s).map(p => {
      const cls = last ? (last.outs.includes(p.id) ? 'out' : last.saved.includes(p.id) ? 'saved' : last.answer === s ? 'right' : last.everyone ? 'saved' : '') : '';
      return face(p, cls);
    }).join('');
    // Everyone's face sits on the side they picked, as soon as they pick it
    put($('clHigherCrowd'), side('higher'));
    put($('clLowerCrowd'), side('lower'));
    // The survivors' row along the top: who's still standing, who has a lifeline left
    put($('clSurvivors'), `<b>${alive.size}</b> still standing` + everyone.map(p => face(p, alive.has(p.id) ? ((d.locked || []).includes(p.id) && !revealed ? 'locked' : '') : 'gone')).join(''));
    const noPick = revealed && last ? inPlay.filter(p => !last.picks[p.id]).map(p => A.escape(p.name)) : [];
    return noPick;
  }

  function render() {
    const d = data();
    const k = A.state.code + ':' + round().number;
    if (local.key !== k) local = { key: k, n: -1 };
    const revealed = A.state.phase !== 'playing';
    $('clStage').hidden = revealed;
    $('clResults').hidden = !revealed;
    if (revealed) { $('clArena').appendChild($('clButtons')); return renderResults(); }
    if (d.error) { $('clStatus').textContent = d.error; return; }
    if (!d.champ) return;
    if (local.n !== d.n) {
      // A new round: the right half slides over to become the left, and a new topic comes in
      if (local.n >= 0) { const ar = $('clArena'); ar.classList.remove('slide'); void ar.offsetWidth; ar.classList.add('slide'); }
      local.n = d.n; local.pick = null; document.getElementById('clStage').classList.remove('landed');
    }
    const showing = d.stage === 'reveal';
    const now = A.serverNow(), waiting = d.stage === 'pick' && now < d.pickStart;
    const stage = document.getElementById('clStage');
    stage.classList.toggle('showing', showing);
    $('clRound').textContent = `Round ${d.n + 1}`;
    $('clHeat').innerHTML = d.n < 4 ? 'Warm-up' : d.n < 9 ? '🌶️ Spicy' : d.n < 14 ? '🌶️🌶️ Hot' : '🔥🔥🔥 Too close to call';
    if (local.leftKey !== d.n) { local.leftKey = d.n; card($('clLeft'), d.champ, 'known'); }
    if (local.cardKey !== d.n + ':' + showing) {
      local.cardKey = d.n + ':' + showing;
      $('clArena').appendChild($('clButtons'));
      card($('clRight'), d.challenger, showing ? 'rolling' : 'ask', d.champ);
      if (showing) { local.rollKey = performance.now(); roll(local.rollKey, d.challenger.views); }
    }
    // The VS circle: ✓ or ✗ for you once the number has landed
    const L0 = showing ? d.last : null, landedNow = stage.classList.contains('landed');
    const myCall = L0 ? L0.picks[A.myId()] : null;
    const vs = !L0 || !landedNow ? 'VS' : !myCall ? (L0.answer === 'higher' ? '▲' : '▼') : myCall === L0.answer ? '✓' : '✗';
    const vsCls = 'hl-vs' + (L0 && landedNow ? (myCall ? (myCall === L0.answer ? ' good' : ' bad') : ' done') : '');
    if ($('clVs').className !== vsCls) $('clVs').className = vsCls;
    put($('clVs'), `<span>${vs}</span>`);
    const me = A.me(), alive = (d.alive || []).includes(A.myId());
    const canPick = d.stage === 'pick' && !waiting && me && me.playing && alive;
    for (const b of ['clHigher', 'clLower']) {
      const el = $(b), s = b === 'clHigher' ? 'higher' : 'lower';
      el.disabled = !canPick;
      // Like the Higher Lower game: you're judging the new topic (right) against the known one (left)
      const html = `${s === 'higher' ? 'Higher <i>▲</i>' : 'Lower <i>▼</i>'}`;
      if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
      el.classList.toggle('on', local.pick === s);
      el.classList.toggle('hide', showing);
    }
    const noPick = crowd(d, showing);
    // The verdict
    let status = '';
    if (waiting) status = `Round ${d.n + 1}… get ready`;
    else if (d.stage === 'pick') {
      const lockedN = (d.locked || []).length, aliveN = (d.alive || []).length;
      status = (!me || !me.playing ? 'Watching' : !alive ? '💀 You\'re out. Watch them sweat.' : local.pick ? `You called <b>${local.pick === 'higher' ? 'Higher ▲' : 'Lower ▼'}</b>. You can still switch.` : 'Higher or lower? Use the buttons or ↑ / ↓')
        + (aliveN > 1 ? ` · ${lockedN} of ${aliveN} called it` : '');
    }
    else if (showing && d.last && stage.classList.contains('landed')) {
      const L = d.last, ratio = Math.max(L.challenger.views, L.champ.views) / Math.min(L.challenger.views, L.champ.views);
      const outNames = L.outs.map(id => A.escape((player(id) || {}).name || '?')), savedNames = L.saved.map(id => A.escape((player(id) || {}).name || '?'));
      const rightNames = Object.entries(L.picks).filter(([, k]) => k === L.answer).map(([id]) => (id === A.myId() ? 'You' : A.escape((player(id) || {}).name || '?')));
      status = `It was <span class="cl-verdict">${L.answer === 'higher' ? '▲ HIGHER' : '▼ LOWER'}</span> by ${ratio < 1.5 ? Math.round((ratio - 1) * 100) + '%' : ratio.toFixed(1) + '×'}` +
        (rightNames.length ? ` · ✓ ${rightNames.join(', ')} called it` : '') +
        (L.everyone ? ' · Everyone missed, so nobody goes out!' : '') +
        (outNames.length ? ` · 💀 ${outNames.join(', ')} ${outNames.length > 1 ? 'are' : 'is'} out` : '') +
        (savedNames.length ? ` · 🛟 ${savedNames.join(', ')} used ${savedNames.length > 1 ? 'their' : 'a'} lifeline` : '');
    }
    put($('clStatus'), status);
    const left = Math.max(0, d.pickStart + round().seconds * 1000 - now);
    $('clTime').style.width = d.stage === 'pick' && !waiting ? (left / (round().seconds * 1000) * 100) + '%' : '0%';
    $('clTime').classList.toggle('urgent', left < 3000);
    $('hudTimer').hidden = true;
    $('clSource').textContent = d.source ? `Monthly ${d.source.name.toLowerCase()}, ${d.source.period}` : '';
  }

  async function pick(s) {
    const d = data();
    if (!active() || d.stage !== 'pick' || !(d.alive || []).includes(A.myId())) return;
    local.pick = s; render();
    try { await A.api('act', { n: d.n, pick: s }); } catch (err) { A.toast(err.message); }
  }
  $('clHigher').onclick = () => pick('higher');
  $('clLower').onclick = () => pick('lower');
  window.addEventListener('keydown', e => {
    if (!active() || e.target.matches('input, textarea')) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); pick('higher'); }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); pick('lower'); }
  });
  setInterval(() => { if (active()) render(); }, 150);

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0));
    const streak = id => d.out && d.out[id] != null ? d.out[id] : (d.history || []).length;
    $('clResults').innerHTML = A.resultCards(players, pts, p => {
      const place = (d.places || {})[p.id] || 0;
      return [(d.winners || []).includes(p.id) ? '<span class="best">👑 last one standing</span>' : `<span>out in round ${streak(p.id) + 1}</span>`, `<span>${place}${['st', 'nd', 'rd'][place - 1] || 'th'} place</span>`];
    }) + `<div class="cl-chain">${(d.history || []).slice(-10).map(h => `<span>${h.champ.emoji} ${A.escape(h.champ.label)} <b>${h.answer === 'higher' ? '<' : '>'}</b> ${h.challenger.emoji} ${A.escape(h.challenger.label)}</span>`).join('')}</div>`;
  }

  A.modes.clout = {
    render,
    sideStatus: p => {
      const d = data();
      if (!(d.alive || []).includes(p.id)) return '💀 out';
      if (d.stage === 'pick') return (d.locked || []).includes(p.id) ? '✓ called it' : '<small>thinking…</small>';
      return (d.lifeline || []).includes(p.id) ? '🛟 alive' : 'alive';
    },
  };
})();
