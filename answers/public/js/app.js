// Core of the Answers client: connection, screens, lobby, intros, standings and podium.
// Each mini-game lives in its own file and registers itself in A.modes.
window.A = (() => {
  const $ = id => document.getElementById(id);
  const A = { $, modes: {}, state: null, clockOffset: 0 };

  A.session = JSON.parse(sessionStorage.getItem('answers') || 'null'); // { code, playerId }
  let source = null;

  // ---------- helpers ----------
  // Face Mash pictures this browser has already shown, so future games pick ones you haven't seen
  A.seenFaces = () => { try { return JSON.parse(localStorage.getItem('partynight-seen-faces') || '[]'); } catch { return []; } };
  A.sawFace = file => { const s = A.seenFaces().filter(f => f !== file); s.push(file); localStorage.setItem('partynight-seen-faces', JSON.stringify(s.slice(-600))); };
  A.api = async (action, body = {}) => {
    const res = await fetch('/api/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: A.session && A.session.code, playerId: A.session && A.session.playerId, ...(/^(create|join|solo)$/.test(action) ? { seenFaces: A.seenFaces() } : {}), ...body }),
    });
    const data = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    if (!res.ok || data.error) {
      const err = new Error(data.error || 'Something went wrong.');
      err.data = data;
      throw err;
    }
    return data;
  };

  A.toast = msg => {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(A.toast.t);
    A.toast.t = setTimeout(() => { t.hidden = true; }, 2600);
  };

  A.escape = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  A.myId = () => A.session && A.session.playerId;
  A.me = () => A.state && A.state.players.find(p => p.id === A.myId());
  A.isHost = () => A.state && A.state.hostId === A.myId();
  A.serverNow = () => Date.now() + A.clockOffset;
  const offsets = [];
  // A player's 3D blob as a picture (falls back to a colored dot without 3D).
  A.avatar = (p, cls = '') => {
    const url = A.avatarURL && A.avatarURL(p);
    return url
      ? `<img class="av ${cls}" src="${url}" alt="" style="--c:${p.color}">`
      : `<span class="av av-dot ${cls}" style="background:${p.color}"></span>`;
  };
  // Results as a row of player cards: avatar, name, a few result chips, points.
  const speedOf = p => { const r = A.state && A.state.round, sp = r && r.speed; return sp && sp[p.id] ? Math.round(sp[p.id] * (r.multiplier || 1)) : 0; };
  A.resultCards = (players, points, cells) => `<div class="result-cards">${players.map((p, i) => `
    <div class="rcard ${i === 0 && points[p.id] > 0 ? 'first' : ''}" style="--i:${i}">
      ${A.avatar(p)}
      <div class="rname">${A.escape(p.name)}${p.id === A.myId() ? ' <em>(you)</em>' : ''}</div>
      <div class="rcells">${cells(p).join('')}</div>
      <div class="rpts">+${points[p.id] || 0}${speedOf(p) ? `<small class="rspeed" title="Speed bonus: quick right answers">⚡ +${speedOf(p)} speed</small>` : ''}</div>
    </div>`).join('')}</div>`;
  // Name tags over 3D characters: place each one (anchored at its bottom centre, x/y in pixels) and nudge
  // any that would overlap upward, so two people standing close together never hide each other's names.
  // items: [{ el, x, y }] with el already showing; the tags' sizes are measured once and cached.
  A.placeTags = items => {
    const live = items.filter(it => it.el.style.display !== 'none' && it.el.style.opacity !== '0' && it.el.style.visibility !== 'hidden');
    for (const it of live) {
      const key = it.el.className + it.el.innerHTML;
      if (!it.el._tw || it.el._tt !== key) { it.el._tt = key; it.el._tw = it.el.offsetWidth; it.el._th = it.el.offsetHeight; }
      it.w = it.el._tw; it.h = it.el._th; it.top = it.below ? it.y : it.y - it.h;
    }
    live.sort((a, b) => b.y - a.y); // lowest on screen first: those keep their spot, the ones behind move up
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let j = 0; j < i; j++) {
          const b = live[j];
          if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && a.top + a.h > b.top - 3 && a.top < b.top + b.h) { a.top = b.top - a.h - 3; moved = true; }
        }
        if (!moved) break;
      }
    }
    for (const it of items) if (it.top != null) it.top = Math.max(4, it.top); // never pushed off the top of the screen
    for (const it of items) if (it.top != null) it.el.style.transform = `translate(${it.x}px, ${it.top}px) translate(-50%, 0)`;
  };
  // ---------- graphics quality ----------
  // Some computers draw 3D without the graphics card (hardware acceleration off, or no GPU driver). On those,
  // every 3D scene switches to a light mode: fewer pixels, no edge smoothing, no shadows. It's picked from what
  // the browser reports, and also turned on if the frame rate stays low for a few seconds.
  A.gfx = (() => {
    const g = { low: false, software: false, listeners: [] };
    try {
      const c = document.createElement('canvas');
      g.software = !c.getContext('webgl', { failIfMajorPerformanceCaveat: true }) && !!c.getContext('webgl');
      const gl = c.getContext('webgl');
      const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(name)) g.software = true;
    } catch {}
    const pref = localStorage.getItem('partynight-gfx');
    g.low = pref === 'low' || (pref !== 'high' && g.software);
    g.ratio = max => (g.low ? 0.85 : Math.min(max || 2, window.devicePixelRatio || 1));
    g.aa = () => !g.low;
    g.onChange = fn => g.listeners.push(fn);
    g.set = low => { if (g.low === low) return; g.low = low; g.listeners.forEach(fn => { try { fn(low); } catch {} }); };
    // Watch the frame rate while 3D is on screen: under ~22 fps for 4 seconds switches to light mode
    let frames = 0, since = performance.now(), slow = 0;
    (function watch(now) {
      requestAnimationFrame(watch);
      frames++;
      if (now - since >= 1000) {
        const fps = frames * 1000 / (now - since); frames = 0; since = now;
        const busy = document.visibilityState === 'visible' && document.body.classList.contains('has3d-scene') || document.querySelector('.b3, .n3, .p3, .c3');
        slow = busy && fps < 22 ? slow + 1 : 0;
        if (slow >= 4 && !g.low && localStorage.getItem('partynight-gfx') !== 'high') { g.set(true); tip(); }
      }
    })(performance.now());
    let tipped = false;
    function tip() {
      if (tipped || sessionStorage.getItem('gfx-tip')) return;
      tipped = true; sessionStorage.setItem('gfx-tip', '1');
      setTimeout(() => A.toast && A.toast('Running slow? Turn on hardware acceleration in your browser settings (Settings → System) for smooth 3D. Light mode is on for now.'), 1500);
    }
    if (g.software) tip();
    return g;
  })();
  A.cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // ---------- theme ----------
  A.setTheme = theme => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('answers-theme', theme);
    const icon = theme === 'dark' ? '☀️' : '🌙';
    $('themeBtn').textContent = icon;
    $('splashTheme').textContent = icon;
    document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#0d0f14' : '#eeece8';
    A.render();
  };
  A.toggleTheme = () => A.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  // ---------- connection ----------
  A.save = s => {
    A.session = s;
    if (s) sessionStorage.setItem('answers', JSON.stringify(s));
    else sessionStorage.removeItem('answers');
  };

  // Leave the room you're in (back to the menus)
  A.leave = () => {
    if (source) source.close();
    source = null;
    A.save(null);
    A.state = null;
    if (!window.ANSWERS_PRACTICE) history.replaceState(null, '', '/');
    if (A.stage3d) A.stage3d.sync(null, null);
  };

  A.connect = () => {
    if (source) source.close();
    source = new EventSource(`/api/events?code=${A.session.code}&playerId=${A.session.playerId}`);
    source.onmessage = e => {
      const msg = JSON.parse(e.data);
      // Live action games stream positions separately; those skip the full redraw.
      if (msg.tick) { if (A.onTick) A.onTick(msg.tick); return; }
      const prev = A.state;
      A.state = msg;
      // The server's clock: a message that arrives late makes the server look behind, which would make
      // the timer show more time than is really left. So keep the best (least delayed) reading of the last
      // twenty, letting old ones expire in case either clock drifts.
      offsets.push(A.state.serverNow - Date.now()); if (offsets.length > 20) offsets.shift();
      A.clockOffset = Math.max(...offsets);
      if (!window.ANSWERS_PRACTICE && location.pathname !== '/' + A.state.code) history.replaceState(null, '', '/' + A.state.code);
      A.render(prev);
    };
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        A.save(null);
        A.state = null;
        A.showScreen(A.goHome ? 'home' : 'splash');
        A.homeError('That room has closed. Host a new game!');
      }
    };
  };

  // ---------- screens ----------
  // The join screen's backdrop: three slow rows of game covers drifting past
  (() => {
    const wall = $('splashWall'); if (!wall) return;
    const ids = ['drawline', 'oddone', 'niche', 'ballpark', 'clout', 'clock', 'gavel', 'typerace', 'spell', 'who', 'pitch', 'slice', 'faces', 'tune', 'hockey', 'kickoff', 'poker', 'bonus'];
    for (let r = 0; r < 3; r++) {
      const row = ids.slice(r * 6).concat(ids.slice(0, r * 6)), half = row.map(id => `<img src="img/daily/small/${id}.jpg" alt="" loading="lazy">`).join('');
      wall.insertAdjacentHTML('beforeend', `<div class="sw-row" style="--d:${r % 2 ? 'reverse' : 'normal'};--t:${150 + r * 30}s">${half}${half}</div>`);
    }
  })();
  const SCREENS = ['home', 'soloHub', 'soloDone', 'splash', 'lobby', 'intro', 'game', 'standings', 'vote', 'final'];
  A.showScreen = name => {
    for (const s of SCREENS) $(s).hidden = s !== name;
    $('topBar').hidden = ['home', 'splash', 'soloHub', 'soloDone'].includes(name);
    $('roomBadge').hidden = !A.state;
    if (A.state) $('roomBadge').textContent = 'Room ' + A.state.code;
    if (document.body.dataset.screen !== name) window.scrollTo(0, 0);
    document.body.dataset.screen = name;
    document.body.classList.toggle('solo-game', !!(A.state && A.state.solo));
  };

  A.homeError = msg => {
    $('homeError').textContent = msg || '';
    $('homeError').hidden = !msg;
  };

  // Emotes: in the lobby, between games and on the podium, jump / spin / dance for everyone to see
  const emotePhase = () => A.state && !A.state.solo && ['lobby', 'standings', 'final'].includes(A.state.phase);
  A.emote = kind => { if (emotePhase()) A.api('emote', { kind }).catch(() => {}); };
  $('emoteBar').addEventListener('click', e => { const b = e.target.closest('[data-emote]'); if (b) A.emote(b.dataset.emote); });
  window.addEventListener('keydown', e => {
    if (!emotePhase() || e.repeat || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const kind = e.code === 'Space' ? 'jump' : e.code === 'KeyQ' ? 'spin' : e.code === 'KeyE' ? 'dance' : null;
    if (kind) { e.preventDefault(); A.emote(kind); }
  });
  A.render = prev => {
    const s = A.state;
    if (!s) return;
    $('emoteBar').hidden = !emotePhase();
    switch (s.phase) {
      case 'lobby': if (!s.solo) renderLobby(); break; // a daily starts by itself
      case 'intro': renderIntro(); break;
      case 'playing': renderGame(prev); break;
      case 'reveal':
        // A daily skips the end-of-game summary and goes straight to the score card
        if (s.solo) { if (A.soloSkipped !== s.code) { A.soloSkipped = s.code; A.api('next').catch(() => {}); } break; }
        renderGame(prev); break;
      case 'standings': renderStandings(prev); break;
      case 'vote': if (A.renderVote) A.renderVote(prev); break;
      case 'final': renderFinal(prev); break;
    }
    renderHostBar();
    if (A.stage3d) A.stage3d.sync(s, prev);
  };

  function chip(p) {
    return `<li class="${p.connected ? '' : 'away'}"><span class="dot" style="background:${p.color}"></span>${A.escape(p.name)}${p.id === A.myId() ? ' <em>(you)</em>' : ''}${p.id === A.state.hostId ? ' 👑' : ''}</li>`;
  }

  function renderLobby() {
    const s = A.state;
    A.showScreen('lobby');
    $('lobbyCode').textContent = s.code;
    // The host can tap games to turn them on or off; everyone else sees what's on.
    const games = A.isHost() ? s.lineup : s.lineup.filter(g => g.on);
    $('lineupList').classList.toggle('pickable', A.isHost());
    $('lineupHint').hidden = !A.isHost();
    $('lineupList').innerHTML = games.map(g => `<li data-game="${g.id}" class="${g.on ? 'on' : 'off'}">${A.escape(g.name)}${g.on && g.multiplier > 1 ? `<span class="mult">×${g.multiplier}</span>` : ''}</li>`).join('');
    const present = s.players.filter(p => p.connected);
    $('playerCount').textContent = `${present.length} ${present.length === 1 ? 'player' : 'players'}`;
    $('lobbyPlayers').innerHTML = present.map(chip).join('');
    $('startBtn').hidden = !A.isHost();
    // Computer players: off unless the host asks for them (they only fill seats up to four)
    const humans = present.filter(p => !p.bot).length;
    $('botsBtn').hidden = !A.isHost() || (!s.botsOn && humans >= 4);
    $('botsBtn').textContent = s.botsOn ? '🤖 Remove bots' : '🤖 Add bots';
    $('botsBtn').classList.toggle('on', !!s.botsOn);
    $('waitHost').hidden = A.isHost();
  }

  // Each game's colour (the Daily Games list has most of them)
  const EXTRA_COLORS = { hockey: '#4d8bff', kickoff: '#3fbf5a', poker: '#e0b04a', bonus: '#ffd23f' };
  A.gameColor = mode => ((A.homeGames || []).find(g => g.id === mode) || {}).color || EXTRA_COLORS[mode] || '#f2c14e';

  function renderIntro() {
    const r = A.state.round;
    A.showScreen('intro');
    $('introNumber').textContent = `Game ${r.number} of ${r.of}`;
    $('introName').textContent = r.name;
    $('introBonus').hidden = !(r.multiplier > 1);
    $('introBonus').textContent = r.multiplier >= 3 ? '⚡ TRIPLE POINTS! ⚡' : r.multiplier >= 2 ? '⚡ DOUBLE POINTS! ⚡' : `⚡ ${r.multiplier}× POINTS ⚡`;
    $('introHow').textContent = r.howTo;
    const intro = document.getElementById('intro');
    if (intro.dataset.mode !== r.mode || intro.dataset.n !== String(r.number)) {
      intro.dataset.mode = r.mode; intro.dataset.n = r.number;
      intro.style.setProperty('--c', A.gameColor(r.mode));
      const art = $('introArt');
      art.parentElement.classList.remove('in'); art.parentElement.hidden = false;
      art.onload = () => { void art.offsetWidth; art.parentElement.classList.add('in'); };
      art.onerror = () => { art.parentElement.hidden = true; };
      art.src = `img/daily/${r.mode}.jpg`;
    }
    tick();
  }

  function renderGame(prev) {
    const s = A.state, r = s.round;
    A.showScreen('game');
    for (const id of Object.keys(A.modes)) $('mode-' + id).hidden = id !== r.mode;
    $('roundNum').textContent = `${r.number}/${r.of}` + (r.multiplier > 1 ? ` · ×${r.multiplier}` : '');
    $('roundLabel').textContent = r.name;
    const revealed = s.phase === 'reveal';
    $('hudTimer').hidden = revealed;
    $('game').dataset.mode = r.mode;
    document.body.dataset.mode = r.mode;
    $('game').classList.toggle('revealed', revealed);

    const mode = A.modes[r.mode];
    let msg = '';
    const mine = A.me();
    if (!revealed && mine && !mine.playing) msg = "You joined mid-game. You'll play from the next one.";
    else if (!revealed && mine && mine.done) {
      const waiting = s.players.filter(p => p.playing && p.connected && !p.done).length;
      msg = waiting ? `Waiting for ${waiting} more ${waiting === 1 ? 'player' : 'players'}…` : 'Everyone is in!';
    } else if (revealed && !A.isHost()) msg = 'Waiting for the host…';
    $('gameMsg').textContent = msg;

    renderTray(mode, prev);
    mode.render(prev);
    tick();
  }

  // The row of player avatars along the bottom of the game screen.
  function renderTray(mode, prev) {
    const s = A.state;
    const revealed = s.phase === 'reveal';
    const pts = s.round.points || {};
    let players = s.players.filter(p => p.playing || p.connected);
    if (revealed) players = players.slice().sort((a, b) => (pts[b.id] ?? -1) - (pts[a.id] ?? -1));
    const html = players.map((p, i) => {
      let bubble = '', cls = '';
      if (revealed) {
        if (p.id in pts) { bubble = `+${pts[p.id]}` + (s.round.multiplier > 1 ? ` <small>×${s.round.multiplier}</small>` : ''); cls = i === 0 && pts[p.id] > 0 ? 'leader' : 'score'; }
      } else if (!p.playing) bubble = 'next game';
      else if (p.done) { bubble = '✓ done'; cls = 'done'; }
      else if (!p.connected) bubble = 'away';
      else { bubble = (mode.sideStatus && mode.sideStatus(p)) || 'thinking…'; cls = 'busy'; }
      return `<div class="token ${p.connected ? '' : 'away'} ${p.id === A.myId() ? 'me' : ''} ${cls}" style="--c:${p.color}; --i:${i}">
        <div class="bubble">${bubble}</div>
        ${A.avatar(p)}
        <div class="tname">${A.escape(p.name)}</div>
        <div class="ttotal">${p.total}</div>
      </div>`;
    }).join('');
    if ($('playerTray').innerHTML !== html) $('playerTray').innerHTML = html;
  }

  function ranked() {
    return A.state.players.filter(p => p.total > 0 || p.connected).sort((a, b) => b.total - a.total);
  }

  function renderStandings(prev) {
    const s = A.state, r = s.round;
    const fresh = !prev || prev.phase !== 'standings';
    A.showScreen('standings');
    const upNext = s.lineup.filter(g => g.on)[r.number];
    $('standingsSub').textContent = `After game ${r.number} of ${r.of} · next up: ${upNext.name}` + (upNext.multiplier >= 3 ? ' (TRIPLE points!)' : upNext.multiplier >= 2 ? ' (double points!)' : upNext.multiplier > 1 ? ` (${upNext.multiplier}× points!)` : '');
    const list = ranked();
    const before = list.slice().sort((a, b) => b.prevTotal - a.prevTotal).map(p => p.id);
    const max = Math.max(1, ...list.map(p => p.total));
    $('standingsList').innerHTML = list.map((p, i) => {
      const moved = before.indexOf(p.id) - i;
      const arrow = moved > 0 ? `<span class="up">▲${moved}</span>` : moved < 0 ? `<span class="down">▼${-moved}</span>` : '';
      const gain = p.total - p.prevTotal;
      return `<li style="--c:${p.color}">
        <span class="rank">${i + 1}</span>
        <div class="bar-wrap">
          <div class="bar-label"><b>${A.escape(p.name)}</b>${p.id === A.myId() ? ' <em>(you)</em>' : ''} ${arrow}</div>
          <div class="bar"><div class="fill" data-from="${(p.prevTotal / max) * 100}" data-to="${(p.total / max) * 100}"></div></div>
        </div>
        <span class="total">${p.total}${gain ? `<small>+${gain}</small>` : ''}</span>
      </li>`;
    }).join('');
    standingsCall(list, before, r, fresh);
    const fills = [...document.querySelectorAll('#standingsList .fill')];
    fills.forEach(f => { f.style.width = (fresh ? f.dataset.from : f.dataset.to) + '%'; });
    if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => fills.forEach(f => { f.style.width = f.dataset.to + '%'; })));
  }

  // The headline after each game: the biggest story first (a new leader, a big climb, a drop to last, the
  // leader holding on), then a line just for you. It lands once everyone has swapped places (~3 s in).
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]);
  function standingsCall(list, before, r, fresh) {
    const box = $('standingsCall');
    if (list.length < 2) { box.hidden = true; return; }
    const name = p => p.id === A.myId() ? 'You' : A.escape(p.name);
    const moved = p => before.indexOf(p.id) - list.indexOf(p);
    const lead = list[0], wasLead = before[0], last = list[list.length - 1];
    const climber = list.slice().sort((a, b) => moved(b) - moved(a))[0];
    const gap = lead.total - list[1].total;
    let head, tone = 'great';
    if (r.number === 1) head = `👑 ${name(lead)} ${lead.id === A.myId() ? 'take' : 'takes'} an early lead`;
    else if (lead.id !== wasLead) head = `👑 ${name(lead)} ${lead.id === A.myId() ? 'take' : 'takes'} the lead!`;
    else if (moved(climber) > 0) head = `🚀 ${name(climber)} ${climber.id === A.myId() ? 'climb' : 'climbs'} ${moved(climber) > 1 ? moved(climber) + ' spots' : 'a spot'} to ${ordinal(list.indexOf(climber) + 1)}`;
    else if (list.length >= 3 && before[before.length - 1] !== last.id) { head = `📉 ${name(last)} ${last.id === A.myId() ? 'drop' : 'drops'} to last`; tone = 'bad'; }
    else { head = `👑 ${name(lead)} ${lead.id === A.myId() ? 'hold' : 'holds'} on to the lead`; tone = 'good'; }
    if (r.number > 1 && gap <= Math.max(20, lead.total * 0.03)) head += ` · it's neck and neck`;
    else if (r.number > 1) head += ` · ${gap} ahead`;
    // Your own line, unless the headline is already about you
    const me = list.find(p => p.id === A.myId());
    let mine = '';
    if (me && !head.includes('You')) {
      const m = moved(me), place = ordinal(list.indexOf(me) + 1);
      mine = r.number === 1 ? `You're ${place}` : m > 0 ? `You climbed to ${place} ▲${m}` : m < 0 ? `You dropped to ${place} ▼${-m}` : `You're still ${place}`;
    }
    $('standingsHead').innerHTML = head;
    $('standingsMe').textContent = mine;
    $('standingsMe').hidden = !mine;
    box.hidden = false;
    if (fresh) {
      box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
      clearTimeout(standingsCall.t1); clearTimeout(standingsCall.t2);
      if (list.some(p => moved(p))) standingsCall.t1 = setTimeout(() => A.sfx && A.sfx.play('slide'), 2000);
      standingsCall.t2 = setTimeout(() => A.sfx && A.sfx.play(tone), 3200);
    }
  }

  function renderFinal(prev) {
    if (A.state.solo && A.soloFinished) return A.soloFinished(A.state, prev); // a daily game: your score card
    A.showScreen('final');
    const list = ranked();
    const order = [1, 0, 2]; // 2nd, 1st, 3rd
    $('podium').innerHTML = order.map(i => {
      const p = list[i];
      if (!p) return '<div class="step empty"></div>';
      return `<div class="step place-${i + 1}" style="--c:${p.color}">
        <div class="who"><span class="dot big" style="background:${p.color}"></span><b>${A.escape(p.name)}</b><span>${p.total}</span></div>
        <div class="block">${['🥇', '🥈', '🥉'][i]}</div>
      </div>`;
    }).join('');
    $('finalRest').innerHTML = list.slice(3).map((p, i) =>
      `<li style="--c:${p.color}"><span class="rank">${i + 4}</span><div class="bar-wrap"><div class="bar-label"><b>${A.escape(p.name)}</b></div></div><span class="total">${p.total}</span></li>`).join('');
    $('againBtn').hidden = !A.isHost();
    $('lobbyBtn').hidden = !A.isHost();
    $('finalWait').hidden = A.isHost();
    if ((!prev || prev.phase !== 'final') && !A.stage3d) confetti();
  }

  function confetti() {
    const colors = A.state.players.map(p => p.color);
    for (let i = 0; i < 80; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = colors[i % colors.length] || '#ffb627';
      c.style.animationDelay = Math.random() * 1.2 + 's';
      c.style.animationDuration = 2.5 + Math.random() * 2 + 's';
      c.style.setProperty('--spin', (Math.random() * 720 - 360) + 'deg');
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 5500);
    }
  }

  function renderHostBar() {
    const s = A.state;
    const labels = {
      intro: 'Skip intro', playing: s.round && s.round.mode === 'tune' ? 'Skip song ⏭' : s.round && s.round.mode === 'bonus' ? 'Next award →' : 'Reveal now',
      reveal: s.solo ? 'See my score →' : s.round && s.round.number >= s.round.of ? 'Final results 🏆' : 'Show standings →',
      standings: 'Next game →',
      vote: s.vote && s.vote.stage === 'voting' ? 'Close the vote' : 'Start the finale →',
    };
    const label = labels[s.phase];
    $('hostBar').hidden = !A.isHost() || !label;
    $('hostNext').textContent = label || '';
    $('hostNext').classList.toggle('ghost', s.phase === 'playing' || s.phase === 'intro');
  }

  // ---------- clock ----------
  function tick() {
    const s = A.state;
    if (!s || !s.round) return;
    const left = Math.max(0, s.round.deadline - A.serverNow());
    if (s.phase === 'intro') {
      $('introCount').textContent = Math.ceil(left / 1000) || 'Go!';
    } else if (s.phase === 'playing') {
      const secs = Math.ceil(left / 1000);
      $('timer').textContent = secs;
      $('hudTimer').classList.toggle('urgent', secs <= 10);
      const frac = Math.min(1, left / (s.round.seconds * 1000));
      $('timeRing').style.strokeDashoffset = (2 * Math.PI * 42 * (1 - frac)).toFixed(1);
      const mode = A.modes[s.round.mode];
      if (mode.tick) mode.tick(left);
    }
  }
  setInterval(tick, 200);

  // ---------- master volume: one speaker in the corner for every sound in the game ----------
  // (the spelling-bee voice, Earworm's songs, Pitch Finder's notes). Remembered on this computer.
  const volKey = 'answers-volume';
  const volListeners = [];
  A.master = () => { const v = localStorage.getItem(volKey); return v !== null && isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : 0.8; };
  A.onMaster = fn => volListeners.push(fn);
  (() => {
    const box = document.createElement('div');
    box.id = 'masterVol';
    box.className = 'master-vol';
    box.innerHTML = '<button type="button" aria-label="Mute"></button><input type="range" min="0" max="100" step="5" aria-label="Volume"><span></span>';
    document.body.appendChild(box);
    const [btn, range, pct] = [box.querySelector('button'), box.querySelector('input'), box.querySelector('span')];
    let before = 0.8;
    const show = () => { const v = A.master(); btn.textContent = v === 0 ? '🔇' : v < 0.4 ? '🔈' : v < 0.75 ? '🔉' : '🔊'; range.value = Math.round(v * 100); pct.textContent = Math.round(v * 100) + '%'; };
    const set = v => { localStorage.setItem(volKey, String(v)); show(); volListeners.forEach(fn => { try { fn(v); } catch {} }); };
    range.addEventListener('input', () => set(range.value / 100));
    btn.onclick = () => { const v = A.master(); if (v) { before = v; set(0); } else set(before || 0.8); };
    show();
  })();

  return A;
})();
