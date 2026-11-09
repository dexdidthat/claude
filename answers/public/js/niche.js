// Mini-game: Niche. Name something that fits the prompt that nobody else will say.
(() => {
  const { $ } = A;
  let local = { key: null, answers: [null, null, null], editing: [true, true, true], busy: false };

  const round = () => A.state.round;

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (local.key !== key) local = { key, answers: [null, null, null], editing: [true, true, true], rejected: [null, null, null] };
  }

  function canPlay() {
    const m = A.me();
    return A.state.phase === 'playing' && m && m.playing;
  }

  function renderPlay() {
    const prompts = round().data.prompts;
    const box = $('nichePrompts');
    // Build the cards once per round so typing isn't interrupted by live updates.
    if (box.dataset.key !== local.key) {
      box.dataset.key = local.key;
      box.innerHTML = prompts.map((p, i) => `
        <div class="niche-card" data-i="${i}">
          <div class="niche-num">${i + 1}</div>
          <h3>${A.escape(p.text)}</h3>
          <p class="muted small">${p.count} possible answers. The deeper the cut, the better.</p>
          <form class="niche-form">
            <input maxlength="60" autocomplete="off" spellcheck="false" placeholder="Something nobody else will say…">
            <button class="btn primary" type="submit">Lock</button>
          </form>
          <div class="niche-locked" hidden>
            <span class="niche-answer"></span>
            <button class="btn small ghost niche-change" type="button">Change</button>
          </div>
          <p class="niche-msg"></p>
        </div>`).join('');
      box.querySelectorAll('.niche-card').forEach(card => {
        const i = Number(card.dataset.i);
        const input = card.querySelector('input');
        card.querySelector('form').addEventListener('submit', e => { e.preventDefault(); submit(i, input.value); });
        card.querySelector('.niche-change').onclick = () => {
          local.editing[i] = true;
          renderPlay();
          input.focus();
          input.select();
        };
      });
      const first = box.querySelector('input');
      if (first && canPlay()) setTimeout(() => first.focus(), 50);
    }
    box.querySelectorAll('.niche-card').forEach(card => {
      const i = Number(card.dataset.i);
      const editing = local.editing[i] && canPlay();
      card.classList.toggle('locked', !!local.answers[i] && !local.editing[i]);
      card.querySelector('form').hidden = !editing;
      card.querySelector('input').disabled = !canPlay();
      card.querySelector('.niche-locked').hidden = editing || !local.answers[i];
      card.querySelector('.niche-answer').textContent = local.answers[i] || '';
      card.querySelector('.niche-change').hidden = !canPlay();
      const msg = card.querySelector('.niche-msg');
      msg.textContent = local.rejected[i] ? `“${local.rejected[i]}” isn't on our list. Try another!` : '';
      msg.className = 'niche-msg' + (local.rejected[i] ? ' bad' : '');
    });
  }

  async function submit(i, text) {
    if (!text.trim() || !canPlay()) return;
    try {
      const res = await A.api('act', { prompt: i, text });
      if (res.rejected) {
        local.rejected[i] = text.trim();
        const card = document.querySelector(`.niche-card[data-i="${i}"]`);
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      } else {
        local.answers[i] = res.answer;
        local.rejected[i] = null;
        local.editing[i] = false;
        // Jump to the next empty prompt.
        const next = local.answers.findIndex((a, k) => !a && k !== i);
        if (next >= 0) setTimeout(() => { const inp = document.querySelector(`.niche-card[data-i="${next}"] input`); if (inp) inp.focus(); }, 30);
      }
      renderPlay();
    } catch (err) { A.toast(err.message); }
  }

  function renderResults() {
    const r = round();
    const players = Object.fromEntries(A.state.players.map(p => [p.id, p]));
    $('nicheResults').innerHTML = r.data.results.map((res, i) => `
      <div class="niche-col">
        <div class="niche-num">${i + 1}</div>
        <h3>${A.escape(res.prompt)}</h3>
        ${res.groups.length ? res.groups.map(g => `
          <div class="niche-group ${g.players.length === 1 ? 'solo' : 'shared'}">
            <div class="ng-top">
              <b>${A.escape(g.answer)}</b>
              <span class="ng-points">+${g.points}${g.players.length > 1 ? `<small> each</small>` : ''}</span>
            </div>
            <div class="ng-meter" title="How obscure"><div style="width:${Math.round(g.obscurity * 100)}%"></div></div>
            <div class="ng-who">${g.players.map(id => players[id] ? `<span class="tag" style="--c:${players[id].color}">${A.escape(players[id].name)}</span>` : '').join('')}
              ${g.players.length === 1 ? '<span class="ng-badge">only one!</span>' : `<span class="ng-badge split">split ${g.players.length} ways</span>`}</div>
          </div>`).join('') : '<p class="muted">Nobody answered this one.</p>'}
        ${res.nobody.length ? `<p class="ng-nobody"><span class="muted">Deep cuts nobody said:</span> ${res.nobody.map(A.escape).join(', ')}</p>` : ''}
      </div>`).join('');
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('nichePrompts').hidden = revealed;
    $('nicheResults').hidden = !revealed;
    $('nicheIntro').hidden = revealed;
    if (revealed) renderResults(); else renderPlay();
  }

  A.modes.niche = {
    render,
    sideStatus: p => {
      const n = (round().data.answered || {})[p.id] || 0;
      return `<small>${n}/3 answered</small>`;
    },
  };
})();
