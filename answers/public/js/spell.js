// Mini-game: Spelling Bee. One speller at a time in the spotlight while everyone watches their letters
// appear live. Hear the word, type it before the short clock runs out; one mistake and you're out.
(() => {
  const { $ } = A;
  let b = null;
  const round = () => A.state.round;
  const data = () => round().data || {};
  const unhide = s => { try { return [...atob(s)].reverse().join(''); } catch { return ''; } };
  const nameOf = id => { const p = A.state.players.find(x => x.id === id); return p ? p.name : '?'; };
  const playerOf = id => A.state.players.find(x => x.id === id);

  // Backup voice (only if a recording can't play): the clearest American voice this browser has.
  // Edge's "Natural" voices, Chrome's Google US English and macOS's Enhanced/Premium voices are best.
  let voice = null;
  function pickVoice() {
    const all = 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
    const score = v => {
      const n = v.name.toLowerCase(), us = /en[-_]us/i.test(v.lang);
      let s = us ? 100 : /^en/i.test(v.lang) ? 20 : -1000;
      if (/natural|neural|premium|enhanced|online/.test(n)) s += 80;
      if (/\b(aria|jenny|ava|samantha|allison|emma|michelle|google us english)\b/.test(n)) s += 40;
      if (/compact|espeak|eloquence|grandpa|bad news|bubbles|whisper|zarvox|trinoids|novelty/.test(n)) s -= 120;
      return s;
    };
    voice = all.slice().sort((a, x) => score(x) - score(a))[0] || null;
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }

  // The pronouncer says the word. "Use it in a sentence" and "Say it again" are on buttons.
  function say(parts, rate = 0.92) {
    if (!('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      if (!voice) pickVoice();
      for (const text of [].concat(parts)) {
        const u = new SpeechSynthesisUtterance(text);
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
        u.rate = rate; u.pitch = 1; u.volume = volume();
        speechSynthesis.speak(u);
      }
    } catch {}
  }

  // The pronouncer: real recordings made with a clear American voice (tools/make-bee-audio.py),
  // played one after another. If a clip is missing, the browser's own voice reads it instead.
  const hashWord = w => { let h = 0x811c9dc5; for (const c of w.toLowerCase()) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  // The practice page packs every clip into one file; unpack it once into in-memory sounds
  let pack = null;
  if (window.PRACTICE_MODULES) fetch(new URL('audio/bee-pack.json', document.baseURI).href).then(r => r.json()).then(j => {
    pack = {};
    for (const [k, b64] of Object.entries(j)) pack[k] = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'audio/mpeg' }));
  }).catch(() => {});
  const clipURL = name => (pack && pack[name]) || new URL('audio/bee/' + name + '.mp3', document.baseURI).href;
  let queue = [], current = null, seq = 0;
  function stopVoice() { seq++; queue = []; if (current) { current.pause(); current = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  // items: [{ clip, text, gap }] — play each clip (or speak its text), pausing `gap` ms after it
  function speak(items) {
    stopVoice();
    const my = seq;
    const next = () => {
      if (my !== seq || !items.length) return;
      const { clip, text, gap = 350 } = items.shift();
      const after = () => setTimeout(next, gap);
      const audio = new Audio(clipURL(clip));
      audio.volume = volume();
      current = audio;
      audio.onended = after;
      audio.onerror = () => { if (my === seq) { say(text); setTimeout(next, 600 + text.length * 70); } };
      // If the browser blocks sound until you've clicked or typed, play the recording on your next
      // click or keypress instead of falling back to the robot voice
      audio.play().catch(err => {
        if (err && err.name === 'NotAllowedError') {
          const retry = () => { removeEventListener('pointerdown', retry, true); removeEventListener('keydown', retry, true); if (my === seq) audio.play().catch(() => audio.onerror()); };
          addEventListener('pointerdown', retry, true); addEventListener('keydown', retry, true);
        } else audio.onerror();
      });
    };
    next();
  }
  const sayWord = (w, gap) => ({ clip: hashWord(w) + '-w', text: w + '.', gap });
  const saySentence = (w, sentence, gap) => ({ clip: hashWord(w) + '-s', text: sentence.replace('___', w), gap });

  // Voice volume, remembered on this computer
  const beeVol = () => { const v = Number(localStorage.getItem('answers-bee-volume')); return isFinite(v) && localStorage.getItem('answers-bee-volume') !== null ? v : 0.9; };
  const volume = () => beeVol() * (A.master ? A.master() : 1); // the corner volume scales everything
  $('beeVolume').value = Math.round(beeVol() * 100);
  const showVol = () => { $('beeVolIcon').textContent = beeVol() === 0 ? '🔇' : beeVol() < 0.5 ? '🔉' : '🔊'; };
  if (A.onMaster) A.onMaster(() => { if (current) current.volume = volume(); });
  showVol();
  $('beeVolume').addEventListener('input', () => {
    localStorage.setItem('answers-bee-volume', String($('beeVolume').value / 100));
    if (current) current.volume = volume();
    showVol();
  });
  $('beeVolIcon').onclick = () => { const v = beeVol() ? 0 : 0.9; localStorage.setItem('answers-bee-volume', String(v)); $('beeVolume').value = v * 100; if (current) current.volume = volume(); showVol(); };

  function ensure() {
    const key = A.state.code + ':' + round().number;
    if (b && b.key === key) return;
    b = { key, spoken: -1, turnShown: -1, sentAt: 0, judged: -1 };
  }

  const myTurn = () => { const t = data().turn; return t && t.player === A.myId() && data().stage === 'spell'; };

  function renderPlay() {
    const d = data(), t = d.turn;
    if (!t) { $('beeGrade').textContent = 'Warming up…'; return; }
    const now = A.serverNow(), mine = t.player === A.myId(), result = d.stage === 'result';
    const listening = !result && now < t.spellStart;
    const left = Math.max(0, t.spellStart + t.limit * 1000 - now);
    $('beeGrade').textContent = `${t.grade} · ⏱ ${t.limit}s`;
    $('hudTimer').hidden = true;

    // Up next
    $('beeQueue').innerHTML = (d.queue || []).length ? 'Up next: ' + d.queue.slice(0, 4).map(id => `<span style="--c:${(playerOf(id) || {}).color}">${A.escape(nameOf(id))}</span>`).join('') : '';

    // The speller, in the spotlight
    if (b.turnShown !== d.turnNo) {
      b.turnShown = d.turnNo;
      const p = playerOf(t.player);
      $('beeSpeller').innerHTML = p ? `<b>${mine ? 'Your turn!' : A.escape(p.name)}</b><span>is at the mic · ${t.limit} seconds</span>` : '';
      // A big banner across the top, in the speller's color, so everyone knows whose turn it is
      $('beeUp').style.setProperty('--c', p ? p.color : '#ffd23f');
      $('beeUp').innerHTML = p ? (mine ? '<small>🎤 Spell it!</small><b>YOUR TURN</b>' : `<small>🎤 Now spelling</small><b>${A.escape(p.name)}</b>`) : '';
      $('beeUp').classList.toggle('mine', !!mine);
      $('beeUp').classList.remove('pop'); void $('beeUp').offsetWidth; $('beeUp').classList.add('pop');
      $('beeInput').value = '';
      $('beeSpeller').classList.remove('pop'); void $('beeSpeller').offsetWidth; $('beeSpeller').classList.add('pop');
    }
    // Read the word aloud for everyone, once
    if (b.spoken !== d.turnNo) {
      b.spoken = d.turnNo;
      const w = unhide(t.say);
      setTimeout(() => { if (b.spoken === d.turnNo) speak([sayWord(w, 0)]); }, 700); // just the word; the sentence is on the button
    }

    // The judge rules on it
    if (result && b.ruled !== d.turnNo) {
      b.ruled = d.turnNo;
      const line = t.ok ? ['correct', 'That is correct.'] : (t.text || '').trim() ? ['wrong', "I'm sorry, that is incorrect."] : ['time', "I'm sorry, time is up."];
      speak([{ clip: line[0], text: line[1] }]);
    }

    $('beeDef').textContent = t.def;
    $('beeSentence').textContent = t.sentence.replace('___', '_____');

    // Letter tiles: what the speller has typed so far (or the answer, once judged)
    const text = result ? (t.text || '') : (mine ? $('beeInput').value : t.live);
    const slots = text.length; // only what's been typed: no empty slots that give away the length
    // Only redraw when the letters change, so each new tile pops in once
    const cursorAt = !result && !listening ? text.length : -1; // everyone sees a blinking cursor where the next letter goes
    const tilesKey = d.turnNo + ':' + result + ':' + slots + ':' + text + ':' + cursorAt;
    if (b.tilesKey !== tilesKey) {
      const prev = b.tilesKey && b.tilesKey.startsWith(d.turnNo + ':' + result + ':') ? b.tilesText.length : 0;
      let tiles = '';
      for (let k = 0; k < Math.max(slots, cursorAt + 1); k++) {
        const ch = text[k] || '';
        const cls = result ? (t.ok ? 'ok' : (ch && t.word && ch.toLowerCase() === (t.word[k] || '').toLowerCase() ? 'ok' : ch ? 'bad' : 'empty')) : ch ? 'typed' + (k >= prev ? ' new' : '') : 'empty';
        tiles += `<span class="${cls}${k === cursorAt ? ' cursor' : ''}">${A.escape(ch.toUpperCase())}</span>`;
      }
      $('beeTiles').innerHTML = tiles;
      b.tilesKey = tilesKey; b.tilesText = text;
      // A miss: the right spelling underneath, letter by letter, so everyone learns it
      const showRight = result && !t.ok && t.word;
      $('beeAnswer').hidden = !showRight;
      $('beeAnswer').innerHTML = showRight ? `<small>Correct spelling</small><div>${[...t.word].map((c, k) => `<span style="--k:${k}">${A.escape(c.toUpperCase())}</span>`).join('')}</div>` : '';
    }

    // Clock
    const frac = listening ? 1 : left / (t.limit * 1000);
    $('beeTimeFill').style.width = (result ? 0 : frac * 100) + '%';
    $('beeTimeFill').classList.toggle('urgent', !listening && left < 2000);
    let status;
    if (result) status = t.ok ? `✅ ${A.escape(nameOf(t.player))} got it!` : `❌ The word was <b>${A.escape(t.word)}</b>. ${A.escape(nameOf(t.player))} is out!`;
    else if (listening) status = mine ? '👂 Listen… get ready to type!' : `👂 Listen… ${A.escape(nameOf(t.player))} is up`;
    else status = mine ? `⌨️ GO! Type it, Enter locks it in · ${(left / 1000).toFixed(1)}s` : `⌨️ ${A.escape(nameOf(t.player))} is spelling… ${(left / 1000).toFixed(1)}s`;
    $('beeStatus').innerHTML = status;
    $('beeStatus').className = 'bee-status ' + (result ? (t.ok ? 'good' : 'bad') : '');

    // Only the speller gets the box, and only once the word has been read
    const showForm = mine && !result;
    $('beeForm').hidden = !showForm;
    // The box stays live (and focused) for the whole turn, even while the word is read out: switching it off
    // and back on dropped any letter typed right as it came back. Enter just can't lock in until it's time.
    $('beeInput').disabled = false;
    if (showForm && document.activeElement !== $('beeInput')) $('beeInput').focus();

    // Everyone, in or out
    const alive = new Set(d.alive || []);
    $('beeLine').innerHTML = A.state.players.filter(p => p.playing).map(p => {
      const out = !alive.has(p.id), up = p.id === t.player;
      return `<div class="bee-player ${out ? 'out' : ''} ${up ? 'up' : ''}" style="--c:${p.color}">${A.avatar(p)}<b>${A.escape(p.name)}</b><span>${out ? '❌ out' : up ? '🎤' : '🐝'}</span></div>`;
    }).join('');
  }

  // Send letters as they're typed so everyone can watch
  $('beeInput').addEventListener('input', () => {
    if (!myTurn()) return;
    const turn = data().turnNo;
    clearTimeout(b.typeTimer);
    const send = () => { b.sentAt = Date.now(); A.api('act', { type: 'typing', turn, text: $('beeInput').value }).catch(() => {}); };
    if (Date.now() - b.sentAt > 120) send(); else b.typeTimer = setTimeout(send, 120);
    renderPlay();
  });
  $('beeForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!myTurn()) return;
    const t = data().turn;
    if (t && A.serverNow() < t.spellStart) return; // still listening
    clearTimeout(b.typeTimer);
    A.api('act', { type: 'submit', turn: data().turnNo, text: $('beeInput').value }).catch(err => A.toast(err.message));
  });
  // Out of time: make sure the last letters reach the server
  setInterval(() => {
    if (!b || !A.state || A.state.phase !== 'playing' || A.state.round.mode !== 'spell') return;
    const t = data().turn;
    if (myTurn() && t && A.serverNow() > t.spellStart + t.limit * 1000 - 250 && b.judged !== data().turnNo) {
      b.judged = data().turnNo;
      A.api('act', { type: 'submit', turn: data().turnNo, text: $('beeInput').value }).catch(() => {});
    }
    renderPlay();
  }, 100);
  $('beeInput').addEventListener('paste', e => e.preventDefault());
  $('beeStage').addEventListener('click', e => { if (myTurn() && !e.target.closest('button')) $('beeInput').focus(); });
  $('beeHear').onclick = () => { const t = data().turn; if (t) speak([sayWord(unhide(t.say))]); };
  $('beeSentenceBtn').onclick = () => { const t = data().turn; if (t) speak([saySentence(unhide(t.say), t.sentence)]); };

  function renderResults() {
    const d = data(), pts = round().points || {};
    const players = A.state.players.filter(p => p.playing).sort((a, x) => (pts[x.id] || 0) - (pts[a.id] || 0));
    const lastWord = {};
    for (const h of d.history || []) lastWord[h.player] = h;
    $('beeResults').innerHTML = `
      <div class="bee-words">${(d.history || []).slice(-8).map(h => `<div class="bee-word ${h.ok ? '' : 'missed'}"><small>${A.escape(nameOf(h.player))} · ${A.escape(h.grade)}</small><b>${A.escape(h.word)}</b>${h.ok ? '' : `<em>${A.escape(h.text || '(nothing)')}</em>`}</div>`).join('')}</div>
      ${A.resultCards(players, pts, p => {
        const place = (d.places || {})[p.id] || 0;
        const medal = ['🥇', '🥈', '🥉'][place - 1] || '';
        const ord = place + (place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th');
        const h = lastWord[p.id];
        return [`<span class="${place === 1 ? 'best' : ''}">${medal} ${ord} place</span>`,
          (d.winners || []).includes(p.id) ? '<span class="best">🐝 champion</span>' : h ? `<span class="miss">out on “${A.escape(h.word)}”</span>` : ''];
      })}`;
  }

  function render() {
    ensure();
    const revealed = A.state.phase !== 'playing';
    $('beeStage').hidden = revealed;
    $('beeResults').hidden = !revealed;
    if (revealed) { stopVoice(); renderResults(); } else renderPlay();
  }

  A.modes.spell = {
    render,
    sideStatus: p => {
      const d = data();
      if (!(d.alive || []).includes(p.id)) return '❌ out';
      return d.turn && d.turn.player === p.id ? '🎤 spelling' : '👀 watching';
    },
  };
})();
