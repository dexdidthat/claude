// Draw the Line: a multiplayer guess-the-chart party game.
// Plain Node.js, no dependencies. Live updates use Server-Sent Events.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DATASETS = require('./datasets');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const COLORS = ['#e6194b','#3cb44b','#4363d8','#f58231','#911eb4','#42d4f4','#f032e6','#9a6324','#808000','#000075','#ff69b4','#469990'];
const MAX_PLAYERS = 12;
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;

const rooms = new Map();

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
}

function addPlayer(room, name) {
  const used = new Set([...room.players.values()].map(p => p.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[room.players.size % COLORS.length];
  const id = crypto.randomUUID();
  room.players.set(id, { id, name: cleanName(name), color, total: 0, lastScore: null, connections: 0, joinedAt: Date.now() });
  return id;
}

// Score 0–100: average distance from the real line, as a share of the chart's height.
// Off by 5% of the chart on average → 88, off by 40% or more → 0.
function score(ds, guess) {
  const hidden = ds.y.slice(ds.reveal);
  const range = ds.yMax - ds.yMin;
  let err = 0;
  hidden.forEach((v, i) => { err += Math.abs(guess[i] - v) / range; });
  err /= hidden.length;
  return Math.max(0, Math.round(100 * (1 - 2.5 * err)));
}

function chartFor(ds, full) {
  return {
    id: ds.id, title: ds.title, question: ds.question, unit: ds.unit, source: ds.source,
    prefix: ds.prefix, suffix: ds.suffix, decimals: ds.decimals,
    x: ds.x, labels: ds.labels || null, reveal: ds.reveal, yMin: ds.yMin, yMax: ds.yMax,
    // Only the visible part of the line is sent until the round is revealed.
    y: full ? ds.y : ds.y.slice(0, ds.reveal),
  };
}

function publicState(room) {
  const ds = room.round ? DATASETS.find(d => d.id === room.round.datasetId) : null;
  const revealed = room.phase === 'reveal' || room.phase === 'final';
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    serverNow: Date.now(),
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, total: p.total, lastScore: p.lastScore,
      connected: p.connections > 0,
      playing: room.round ? room.round.players.includes(p.id) : false,
      submitted: room.round ? room.round.guesses.has(p.id) : false,
    })),
    round: room.round && ds ? {
      number: room.round.number,
      of: room.settings.rounds,
      deadline: room.round.deadline,
      chart: chartFor(ds, revealed),
      guesses: revealed ? Object.fromEntries(room.round.guesses) : null,
      scores: revealed ? Object.fromEntries(room.round.scores) : null,
    } : null,
  };
}

function broadcast(room) {
  room.touched = Date.now();
  const data = `data: ${JSON.stringify(publicState(room))}\n\n`;
  for (const res of room.streams) res.write(data);
}

function startRound(room) {
  const datasetId = room.queue.shift();
  const number = room.round ? room.round.number + 1 : 1;
  const players = [...room.players.values()].filter(p => p.connections > 0).map(p => p.id);
  clearTimeout(room.timer);
  room.phase = 'drawing';
  room.round = {
    number, datasetId, players,
    deadline: Date.now() + room.settings.seconds * 1000,
    guesses: new Map(), scores: new Map(),
  };
  room.timer = setTimeout(() => reveal(room), room.settings.seconds * 1000 + 1500);
  broadcast(room);
}

function reveal(room) {
  if (room.phase !== 'drawing') return;
  clearTimeout(room.timer);
  const ds = DATASETS.find(d => d.id === room.round.datasetId);
  for (const id of room.round.players) {
    const p = room.players.get(id);
    if (!p) continue;
    const guess = room.round.guesses.get(id);
    const s = guess ? score(ds, guess) : 0;
    room.round.scores.set(id, s);
    p.lastScore = s;
    p.total += s;
  }
  room.phase = room.round.number >= room.settings.rounds ? 'final' : 'reveal';
  broadcast(room);
}

function maybeRevealEarly(room) {
  if (room.phase !== 'drawing') return;
  const waiting = room.round.players.filter(id => {
    const p = room.players.get(id);
    return p && p.connections > 0 && !room.round.guesses.has(id);
  });
  if (waiting.length === 0) reveal(room);
}

function pickHost(room) {
  const host = room.players.get(room.hostId);
  if (host && host.connections > 0) return;
  const next = [...room.players.values()].find(p => p.connections > 0);
  if (next) room.hostId = next.id;
}

// ---- HTTP ----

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
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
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

const actions = {
  create(body) {
    const code = newCode();
    const room = {
      code, phase: 'lobby', hostId: null, players: new Map(), streams: new Set(),
      settings: { rounds: 5, seconds: 45 }, round: null, queue: [], timer: null, touched: Date.now(),
    };
    rooms.set(code, room);
    const playerId = addPlayer(room, body.name);
    room.hostId = playerId;
    return { code, playerId };
  },

  join(body) {
    const room = rooms.get(String(body.code || '').toUpperCase());
    if (!room) return { error: 'No room with that code. Check the letters and try again.' };
    if (body.playerId && room.players.has(body.playerId)) return { code: room.code, playerId: body.playerId };
    if (room.players.size >= MAX_PLAYERS) return { error: 'That room is full.' };
    const playerId = addPlayer(room, body.name);
    broadcast(room);
    return { code: room.code, playerId };
  },

  start(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (room.hostId !== player.id) return { error: 'Only the host can start.' };
    if (room.phase !== 'lobby' && room.phase !== 'final') return { error: 'The game already started.' };
    const rounds = Math.min(DATASETS.length, Math.max(1, Math.round(Number(body.rounds) || 5)));
    const seconds = Math.min(120, Math.max(15, Math.round(Number(body.seconds) || 45)));
    room.settings = { rounds, seconds };
    room.queue = shuffle(DATASETS.map(d => d.id)).slice(0, rounds);
    room.round = null;
    for (const p of room.players.values()) { p.total = 0; p.lastScore = null; }
    startRound(room);
    return { ok: true };
  },

  submit(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (room.phase !== 'drawing') return { error: 'Drawing time is over.' };
    if (!room.round.players.includes(player.id)) return { error: 'You join in from the next round.' };
    const ds = DATASETS.find(d => d.id === room.round.datasetId);
    const need = ds.y.length - ds.reveal;
    const values = Array.isArray(body.values) ? body.values : [];
    if (values.length !== need || values.some(v => typeof v !== 'number' || !isFinite(v))) {
      return { error: 'Draw the line all the way to the end first.' };
    }
    room.round.guesses.set(player.id, values.map(v => Math.min(ds.yMax, Math.max(ds.yMin, v))));
    broadcast(room);
    maybeRevealEarly(room);
    return { ok: true };
  },

  next(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (room.hostId !== player.id) return { error: 'Only the host can move on.' };
    if (room.phase === 'drawing') { reveal(room); return { ok: true }; }
    if (room.phase !== 'reveal') return { error: 'Nothing to move on to.' };
    startRound(room);
    return { ok: true };
  },

  lobby(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (room.hostId !== player.id) return { error: 'Only the host can do that.' };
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
  server.listen(PORT, () => console.log(`Draw the Line is running at http://localhost:${PORT}`));
}

module.exports = { server, score };
