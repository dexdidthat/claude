// Answers: a live party game show. Every game runs the same lineup of mini-games.
// Plain Node.js, no dependencies. Live updates use Server-Sent Events.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DATASETS = require('./datasets');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
// Bright colors that read on both the dark and the light theme.
const COLORS = ['#ff5a5f','#2ec4b6','#4d8bff','#ffb627','#b56cff','#ff7ac6','#5cd65c','#ff8c42','#00b4d8','#c9a227','#f15bb5','#8fd3a5'];
const MAX_PLAYERS = 12;
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
const INTRO_MS = 6000;
const MAX_POINTS = 1000; // per mini-game
const WAVE_PAUSE_MS = 1400;

// ---------------- Mini-games ----------------
// Each mini-game gets a round object and fills in round.points (playerId → points).

const MODES = {
  drawline: {
    name: 'Draw the Line',
    howTo: 'You get the start of a real chart. Draw where you think the line goes. The closer you are, the more points.',
    seconds: 45,
    setup(room, round) {
      const used = room.usedCharts;
      let choices = DATASETS.filter(d => !used.has(d.id));
      if (!choices.length) { used.clear(); choices = DATASETS; }
      const ds = choices[crypto.randomInt(choices.length)];
      used.add(ds.id);
      round.datasetId = ds.id;
      round.guesses = new Map();
    },
    publicData(round, revealed) {
      const ds = DATASETS.find(d => d.id === round.datasetId);
      return {
        chart: {
          id: ds.id, title: ds.title, question: ds.question, unit: ds.unit, source: ds.source,
          prefix: ds.prefix, suffix: ds.suffix, decimals: ds.decimals,
          x: ds.x, labels: ds.labels || null, reveal: ds.reveal, yMin: ds.yMin, yMax: ds.yMax,
          // The hidden part of the line is only sent at the reveal.
          y: revealed ? ds.y : ds.y.slice(0, ds.reveal),
        },
        guesses: revealed ? Object.fromEntries(round.guesses) : null,
      };
    },
    act(round, player, body) {
      if (round.guesses.has(player.id)) return { error: 'You already locked in.' };
      const ds = DATASETS.find(d => d.id === round.datasetId);
      const need = ds.y.length - ds.reveal;
      const values = Array.isArray(body.values) ? body.values : [];
      if (values.length !== need || values.some(v => typeof v !== 'number' || !isFinite(v))) {
        return { error: 'Draw the line all the way to the end first.' };
      }
      round.guesses.set(player.id, values.map(v => Math.min(ds.yMax, Math.max(ds.yMin, v))));
      round.done.add(player.id);
      return { ok: true };
    },
    score(round) {
      const ds = DATASETS.find(d => d.id === round.datasetId);
      for (const id of round.players) {
        const g = round.guesses.get(id);
        round.points.set(id, g ? drawlineScore(ds, g) : 0);
      }
    },
  },

  oddone: {
    name: 'Odd One Out',
    howTo: 'A crowd of look-alikes, and one of them is different. Tap it as fast as you can. Wrong taps freeze you!',
    // 3 waves, each with its own time limit. Players move through them at their own pace.
    waves: [
      { limit: 20, max: 330 },
      { limit: 20, max: 330 },
      { limit: 20, max: 340 },
    ],
    get seconds() { return this.waves.reduce((s, w) => s + w.limit, 0) + 6; },
    setup(room, round) {
      round.seed = crypto.randomInt(1, 2 ** 31);
      round.progress = new Map(); // playerId → { wave, waveStart, results: [{ found, time }] }
    },
    publicData(round, revealed) {
      return {
        seed: round.seed,
        waves: this.waves,
        progress: Object.fromEntries([...round.progress].map(([id, p]) => [id, revealed ? p.results : p.results.length])),
      };
    },
    act(round, player, body) {
      const now = Date.now();
      let p = round.progress.get(player.id);
      if (!p) { p = { waveStart: round.startedAt, results: [] }; round.progress.set(player.id, p); }
      const wave = p.results.length;
      if (wave >= this.waves.length) return { error: 'You already finished.' };
      if (body.wave !== wave) return { error: 'Out of sync.', wave };
      const { limit } = this.waves[wave];
      const elapsed = (now - p.waveStart) / 1000;
      if (body.found) {
        p.results.push(elapsed <= limit + 1.5 ? { found: true, time: Math.min(elapsed, limit) } : { found: false });
      } else {
        if (elapsed < limit - 1.5) return { error: 'There is still time left.' };
        p.results.push({ found: false });
      }
      // The next wave starts after a short "found it!" pause on the player's screen.
      p.waveStart = now + WAVE_PAUSE_MS;
      if (p.results.length >= this.waves.length) round.done.add(player.id);
      return { ok: true, result: p.results[p.results.length - 1] };
    },
    score(round) {
      for (const id of round.players) {
        const p = round.progress.get(id);
        let pts = 0;
        if (p) {
          p.results.forEach((r, i) => {
            const w = this.waves[i];
            if (r.found) pts += Math.round(w.max * (1 - 0.5 * r.time / w.limit));
          });
        }
        round.points.set(id, pts);
      }
    },
  },
};

// The show always runs in this order.
const LINEUP = ['drawline', 'oddone'];

// Average distance from the real line as a share of the chart's height.
// Off by 5% on average → 875 points, off by 40% or more → 0.
function drawlineScore(ds, guess) {
  const hidden = ds.y.slice(ds.reveal);
  const range = ds.yMax - ds.yMin;
  let err = 0;
  hidden.forEach((v, i) => { err += Math.abs(guess[i] - v) / range; });
  err /= hidden.length;
  return Math.max(0, Math.round(MAX_POINTS * (1 - 2.5 * err)));
}

// ---------------- Rooms ----------------

const rooms = new Map();

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
}

function addPlayer(room, name) {
  const used = new Set([...room.players.values()].map(p => p.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[room.players.size % COLORS.length];
  const id = crypto.randomUUID();
  room.players.set(id, { id, name: cleanName(name), color, total: 0, prevTotal: 0, connections: 0 });
  return id;
}

function connectedIds(room) {
  return [...room.players.values()].filter(p => p.connections > 0).map(p => p.id);
}

function publicState(room) {
  const r = room.round;
  const revealed = ['reveal', 'standings', 'final'].includes(room.phase);
  const mode = r && MODES[r.mode];
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    serverNow: Date.now(),
    lineup: LINEUP.map(id => ({ id, name: MODES[id].name })),
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, total: p.total, prevTotal: p.prevTotal,
      connected: p.connections > 0,
      playing: r ? r.players.includes(p.id) : false,
      done: r ? r.done.has(p.id) : false,
    })),
    round: r ? {
      number: r.number,
      of: LINEUP.length,
      mode: r.mode,
      name: mode.name,
      howTo: mode.howTo,
      deadline: r.deadline,
      seconds: mode.seconds,
      points: revealed ? Object.fromEntries(r.points) : null,
      data: room.phase === 'intro' ? null : mode.publicData(r, revealed),
    } : null,
  };
}

function broadcast(room) {
  room.touched = Date.now();
  const data = `data: ${JSON.stringify(publicState(room))}\n\n`;
  for (const res of room.streams) res.write(data);
}

function setTimer(room, ms, fn) {
  clearTimeout(room.timer);
  room.timer = setTimeout(fn, ms);
}

function startRound(room, number) {
  const modeId = LINEUP[number - 1];
  const round = {
    number, mode: modeId, players: connectedIds(room),
    done: new Set(), points: new Map(), deadline: Date.now() + INTRO_MS,
  };
  MODES[modeId].setup(room, round);
  room.round = round;
  room.phase = 'intro';
  setTimer(room, INTRO_MS, () => beginPlay(room));
  broadcast(room);
}

function beginPlay(room) {
  const r = room.round;
  const seconds = MODES[r.mode].seconds;
  r.startedAt = Date.now();
  r.deadline = r.startedAt + seconds * 1000;
  room.phase = 'playing';
  // A little grace so answers sent right at the buzzer still count.
  setTimer(room, seconds * 1000 + 1500, () => reveal(room));
  broadcast(room);
}

function reveal(room) {
  if (room.phase !== 'playing') return;
  clearTimeout(room.timer);
  const r = room.round;
  MODES[r.mode].score(r);
  for (const [id, pts] of r.points) {
    const p = room.players.get(id);
    if (!p) continue;
    p.prevTotal = p.total;
    p.total += pts;
  }
  room.phase = 'reveal';
  broadcast(room);
}

function maybeRevealEarly(room) {
  if (room.phase !== 'playing') return;
  const r = room.round;
  const waiting = r.players.filter(id => {
    const p = room.players.get(id);
    return p && p.connections > 0 && !r.done.has(id);
  });
  if (waiting.length === 0) setTimer(room, 1200, () => reveal(room));
}

function pickHost(room) {
  const host = room.players.get(room.hostId);
  if (host && host.connections > 0) return;
  const next = [...room.players.values()].find(p => p.connections > 0);
  if (next) room.hostId = next.id;
}

// ---------------- HTTP ----------------

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 100000) { reject(new Error('too large')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); }
    });
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

function serveStatic(req, res, pathname) {
  const file = path.normalize(path.join(PUBLIC, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 404, { error: 'Not found' });
  fs.readFile(file, (err, buf) => {
    if (err) {
      // Room links like /ABCD load the app.
      if (/^\/[A-Za-z]{4}$/.test(pathname)) return serveStatic(req, res, '/');
      return send(res, 404, { error: 'Not found' });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

function getRoomAndPlayer(body) {
  const room = rooms.get(String(body.code || '').toUpperCase());
  if (!room) return { error: 'That room does not exist.' };
  const player = room.players.get(body.playerId);
  if (!player) return { error: 'You are not in this room.' };
  return { room, player };
}

function hostOnly(body) {
  const ctx = getRoomAndPlayer(body);
  if (!ctx.error && ctx.room.hostId !== ctx.player.id) return { error: 'Only the host can do that.' };
  return ctx;
}

const actions = {
  create(body) {
    const code = newCode();
    const room = {
      code, phase: 'lobby', hostId: null, players: new Map(), streams: new Set(),
      round: null, timer: null, touched: Date.now(), usedCharts: new Set(),
    };
    rooms.set(code, room);
    const playerId = addPlayer(room, body.name);
    room.hostId = playerId;
    return { code, playerId };
  },

  join(body) {
    const room = rooms.get(String(body.code || '').toUpperCase());
    if (!room) return { error: 'No room with that code. Check the letters and try again.' };
    if (room.players.size >= MAX_PLAYERS) return { error: 'That room is full.' };
    const playerId = addPlayer(room, body.name);
    broadcast(room);
    return { code: room.code, playerId };
  },

  start(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    if (room.phase !== 'lobby' && room.phase !== 'final') return { error: 'The game already started.' };
    for (const p of room.players.values()) { p.total = 0; p.prevTotal = 0; }
    startRound(room, 1);
    return { ok: true };
  },

  act(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    const r = room.round;
    if (room.phase !== 'playing') return { error: 'Time is up.' };
    if (!r.players.includes(player.id)) return { error: 'You join in from the next game.' };
    const result = MODES[r.mode].act(r, player, body);
    if (!result.error) {
      broadcast(room);
      maybeRevealEarly(room);
    }
    return result;
  },

  next(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    const r = room.round;
    if (room.phase === 'intro') { beginPlay(room); return { ok: true }; }
    if (room.phase === 'playing') { reveal(room); return { ok: true }; }
    if (room.phase === 'reveal') {
      room.phase = r.number >= LINEUP.length ? 'final' : 'standings';
      broadcast(room);
      return { ok: true };
    }
    if (room.phase === 'standings') { startRound(room, r.number + 1); return { ok: true }; }
    return { error: 'Nothing to move on to.' };
  },

  lobby(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    clearTimeout(room.timer);
    room.phase = 'lobby';
    room.round = null;
    broadcast(room);
    return { ok: true };
  },
};

function openStream(req, res, url) {
  const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
  const player = room && room.players.get(url.searchParams.get('playerId'));
  if (!player) return send(res, 404, { error: 'Room or player not found.' });
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  room.streams.add(res);
  player.connections++;
  pickHost(room);
  broadcast(room);
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(ping);
    room.streams.delete(res);
    player.connections = Math.max(0, player.connections - 1);
    if (player.connections === 0) {
      pickHost(room);
      maybeRevealEarly(room);
    }
    broadcast(room);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/api/events') return openStream(req, res, url);
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    const action = actions[url.pathname.slice(5)];
    if (!action) return send(res, 404, { error: 'Unknown action' });
    try {
      const result = action(await readBody(req));
      return send(res, result.error ? 400 : 200, result);
    } catch (e) {
      return send(res, 400, { error: 'Bad request' });
    }
  }
  if (req.method === 'GET') return serveStatic(req, res, url.pathname);
  send(res, 405, { error: 'Method not allowed' });
});

// Forget rooms nobody has used for a while.
setInterval(() => {
  const cutoff = Date.now() - ROOM_IDLE_MS;
  for (const [code, room] of rooms) {
    if (room.touched < cutoff && room.streams.size === 0) {
      clearTimeout(room.timer);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log(`Answers is running at http://localhost:${PORT}`));
}

module.exports = { server, drawlineScore, MODES, LINEUP };
