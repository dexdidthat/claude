// Mini-game: Clout. Higher or lower, last one standing.
// Two cards face off; the challenger's number is hidden. Everyone calls it at once, then the
// number rolls up like a slot machine and everyone's face lands on the side they picked.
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

  function card(el, t, hidden, rolling) {
    if (!t) { el.innerHTML = ''; return; }
    el.innerHTML = `
      <div class="cl-emoji">${t.emoji}</div>
      <div class="cl-name">${A.escape(t.label)}</div>
      <div class="cl-views">${hidden ? '<b class="cl-q">? ? ?</b>' : `<b class="cl-num">${rolling ? '' : full(t.views)}</b>`}<span>looks a month</span></div>`;
  }

  // Count the hidden number up with a slot-machine ease, and fill both meters
  function roll(t0, target, champViews) {
    const el = document.querySelector('#clRight .cl-num');
    if (!el) return;
    const dur = 1600, maxV = Math.max(target, champViews);
    const step = () => {
      if (local.rollKey !== t0) return;
      const k = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = full(target * e);
      $('clMeterR').style.height = (Math.sqrt(target * e / maxV) * 100) + '%';
      if (k < 1) requestAnimationFrame(step);
      else document.getElementById('clStage').classList.add('landed');
    };
    $('clMeterL').style.height = (Math.sqrt(champViews / maxV) * 100) + '%';
    requestAnimationFrame(step);
  }

  function crowd(d, revealed) {
    const alive = new Set(d.alive), last = revealed ? d.last : null;
    const pick = id => (last ? last.picks[id] : (id === A.myId() ? local.pick : null));
    const face = (p, cls = '') => `<span class="cl-face ${cls}" style="--c:${p.color}" title="${A.escape(p.name)}">${A.avatar(p)}<i>${A.escape(p.id === A.myId() ? 'You' : p.name)}</i>${(d.lifeline || []).includes(p.id) ? '<em title="Lifeline left">🛟</em>' : ''}</span>`;
    const everyone = A.state.players.filter(p => p.playing);
    const inPlay = everyone.filter(p => alive.has(p.id) || (last && last.outs.includes(p.id)));
    const side = s => inPlay.filter(p => pick(p.id) === s).map(p => {
      const cls = last ? (last.outs.includes(p.id) ? 'out' : last.saved.includes(p.id) ? 'saved' : last.answer === s ? 'right' : last.everyone ? 'saved' : '') : '';
      return face(p, cls);
    }).join('');
    put($('clHigherCrowd'), revealed ? side('higher') : '');
    put($('clLowerCrowd'), revealed ? side('lower') : '');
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
    if (revealed) { if (A.clout3d) A.clout3d.stop(); document.getElementById('clStage').classList.remove('c3on'); const b = document.querySelector('#mode-clout .cl-buttons'), side = document.querySelectorAll('#mode-clout .cl-side')[1]; if (b && side && b.parentElement !== side) side.appendChild(b); return renderResults(); }
    if (d.error) { $('clStatus').textContent = d.error; return; }
    if (!d.champ) return;
    if (local.n !== d.n) { local.n = d.n; local.pick = null; document.getElementById('clStage').classList.remove('landed'); }
    const showing = d.stage === 'reveal';
    const now = A.serverNow(), waiting = d.stage === 'pick' && now < d.pickStart;
    const stage = document.getElementById('clStage');
    stage.classList.toggle('showing', showing);
    $('clRound').textContent = `Round ${d.n + 1}`;
    $('clHeat').innerHTML = d.n < 4 ? 'Warm-up' : d.n < 9 ? '🌶️ Spicy' : d.n < 14 ? '🌶️🌶️ Hot' : '🔥🔥🔥 Too close to call';
    card($('clLeft'), d.champ, false, false);
    if (local.cardKey !== d.n + ':' + showing) {
      local.cardKey = d.n + ':' + showing;
      card($('clRight'), d.challenger, !showing, showing);
      $('clRight').classList.remove('enter'); void $('clRight').offsetWidth; $('clRight').classList.add('enter');
      $('clMeterL').style.height = '0%'; $('clMeterR').style.height = '0%';
      if (showing) { local.rollKey = performance.now(); roll(local.rollKey, d.challenger.views, d.champ.views); }
    }
    const me = A.me(), alive = (d.alive || []).includes(A.myId());
    const canPick = d.stage === 'pick' && !waiting && me && me.playing && alive;
    for (const b of ['clHigher', 'clLower']) {
      const el = $(b), s = b === 'clHigher' ? 'higher' : 'lower';
      el.disabled = !canPick;
      el.classList.toggle('on', local.pick === s);
      el.classList.toggle('hide', showing);
    }
    const noPick = crowd(d, showing);
    // The verdict
    let status = '';
    if (waiting) status = `Round ${d.n + 1}… get ready`;
    else if (d.stage === 'pick') status = !me || !me.playing ? 'Watching' : !alive ? '💀 You\'re out. Watch them sweat.' : local.pick ? `Locked in: ${local.pick.toUpperCase()}. You can still switch.` : `Does <b>${A.escape(d.challenger.label)}</b> get looked up more or less than <b>${A.escape(d.champ.label)}</b>?`;
    else if (showing && d.last && stage.classList.contains('landed')) {
      const L = d.last, ratio = Math.max(L.challenger.views, L.champ.views) / Math.min(L.challenger.views, L.champ.views);
      const outNames = L.outs.map(id => A.escape((player(id) || {}).name || '?')), savedNames = L.saved.map(id => A.escape((player(id) || {}).name || '?'));
      status = `<span class="cl-verdict ${L.answer}">${L.answer === 'higher' ? '▲ HIGHER' : '▼ LOWER'}</span> by ${ratio < 1.5 ? Math.round((ratio - 1) * 100) + '%' : ratio.toFixed(1) + '×'}` +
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
    render3d(d, showing);
  }

  // The 3D game-show set (clout3d.js). The buttons, status and survivors row stay on top of it.
  function render3d(d, showing) {
    if (!A.clout3d) return;
    const L = showing ? d.last : null, alive = new Set(d.alive || []), locked = new Set(d.locked || []);
    const players = A.state.players.filter(p => p.playing).map(p => {
      const pick = L ? L.picks[p.id] || null : (p.id === A.myId() ? local.pick : null);
      const fate = L ? (L.outs.includes(p.id) ? 'out' : L.saved.includes(p.id) ? 'saved' : pick && pick === L.answer ? 'right' : null) : null;
      return { id: p.id, color: p.color, look: p.look || p.id, name: p.id === A.myId() ? 'You' : p.name, alive: alive.has(p.id), locked: locked.has(p.id), pick, fate, lifeline: (d.lifeline || []).includes(p.id) };
    });
    const ok = A.clout3d.update($('cl3dHost'), { key: local.key, n: d.n, stage: d.stage, champ: d.champ, challenger: d.challenger, answer: L && L.answer, everyone: L && L.everyone, players, revealT0: local.rollKey || performance.now() });
    const st = document.getElementById('clStage');
    if (ok && !st.classList.contains('c3on')) { st.classList.add('c3on'); const ui = A.clout3d.ui(); if (ui) ui.appendChild(document.querySelector('#mode-clout .cl-buttons')); }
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
