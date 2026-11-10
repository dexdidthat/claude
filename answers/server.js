// Answers: a live party game show. Every game runs the same lineup of mini-games.
// Plain Node.js, no dependencies. Live updates use Server-Sent Events.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DATASETS = require('./datasets');
const PROMPTS = require('./niche-prompts');
const SplitObjects = require('./public/js/shared/objects');
const SONGS = require('./songs');
const PASSAGES = require('./passages');
const PEOPLE = require('./people');
const WORDS = require('./spelling-words');
const wiki = require('./wiki');
const itunes = require('./itunes');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
// Bright colors that read on both the dark and the light theme.
const Looks = require('./public/js/shared/looks');
const COLORS = Looks.COLORS;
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
          ...(revealed ? { link: ds.link, fact: ds.fact } : {}),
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
    howTo: 'Everyone hunts in the same crowd. One face is totally different: be the first to tap it and you win the round! Wrong taps freeze you.',
    rounds: 3, hunt: 25, show: 4, leadIn: 2500, max: [330, 330, 340],
    seconds: 25,
    setup(room, round) {
      round.seed = crypto.randomInt(1, 2 ** 31);
      round.hunts = [];   // per round: { winner, time }
      round.current = -1;
      round.stage = 'loading';
    },
    begin(room, round, ctx) {
      round.ctx = ctx;
      startHunt(room, round, 0);
    },
    publicData(round) {
      return {
        seed: round.seed, rounds: this.rounds, hunt: this.hunt,
        current: round.current, stage: round.stage, huntStart: round.huntStart || 0,
        hunts: round.hunts.map(h => ({ winner: h.winner, time: h.time })),
      };
    },
    act(round, player, body, room) {
      if (round.stage !== 'hunt' || body.round !== round.current) return { error: 'Too slow, somebody already found it!' };
      const t = (Date.now() - round.huntStart) / 1000;
      if (t < 0) return { error: 'Wait for GO!' };
      const h = round.hunts[round.current];
      h.winner = player.id;
      h.time = Math.round(Math.min(t, this.hunt) * 10) / 10;
      endHunt(room, round, round.current);
      return { ok: true, won: true };
    },
    skip(room, round) {
      if (round.stage === 'hunt') endHunt(room, round, round.current);
      else if (round.stage === 'found') nextHunt(room, round);
    },
    score(round) {
      for (const id of round.players) round.points.set(id, 0);
      round.hunts.forEach((h, i) => {
        if (h.winner && round.points.has(h.winner)) {
          round.points.set(h.winner, round.points.get(h.winner) + Math.round(this.max[i] * (1 - 0.4 * h.time / this.hunt)));
        }
      });
    },
  },
};

// Odd One Out rounds: everyone sees the same crowd, starting at the same moment.
function startHunt(room, round, i) {
  const M = MODES.oddone;
  round.current = i;
  round.stage = 'hunt';
  round.hunts[i] = { winner: null, time: null };
  round.huntStart = Date.now() + M.leadIn;
  round.deadline = round.huntStart + M.hunt * 1000;
  round.ctx.setTimer(room, M.leadIn + M.hunt * 1000 + 300, () => endHunt(room, round, i));
  round.ctx.broadcast(room);
}
function endHunt(room, round, i) {
  if (room.round !== round || round.current !== i || round.stage !== 'hunt') return;
  round.stage = 'found';
  round.deadline = Date.now() + MODES.oddone.show * 1000;
  round.ctx.broadcast(room);
  round.ctx.setTimer(room, MODES.oddone.show * 1000, () => nextHunt(room, round));
}
function nextHunt(room, round) {
  if (room.round !== round || round.stage !== 'found') return;
  if (round.current + 1 < MODES.oddone.rounds) startHunt(room, round, round.current + 1);
  else round.ctx.reveal(room);
}

// One question at a time: everyone answers, then we see who went the most niche, then the next.
const NICHE = { leadIn: 1800, answer: 30, show: 10 };

MODES.niche = {
  name: 'Niche',
  howTo: 'Three questions, one at a time. Name something that fits that nobody else will think of. The more obscure, the more points, and answers you share with someone get split.',
  seconds: 60,
  max: [330, 330, 340],
  setup(room, round) {
    let choices = PROMPTS.filter(p => !room.usedPrompts.has(p.id));
    if (choices.length < 3) { room.usedPrompts.clear(); choices = PROMPTS; }
    const picked = shuffle(choices).slice(0, 3);
    picked.forEach(p => room.usedPrompts.add(p.id));
    round.prompts = picked.map(p => p.id);
    round.answers = new Map(); // playerId → [answer or null] ×3
    round.q = -1;
    round.shown = []; // results for each question once it's done
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    startNicheQuestion(room, round, 0);
  },
  publicData(round, revealed) {
    const prompts = round.prompts.map(id => PROMPTS.find(p => p.id === id));
    const q = round.q;
    return {
      stage: round.stage,
      q,
      qStart: round.qStart || 0,
      prompt: q >= 0 ? { text: prompts[q].text, count: prompts[q].answers.length } : null,
      locked: q >= 0 ? [...round.answers].filter(([, a]) => a[q]).map(([id]) => id) : [],
      results: round.shown.slice(),
    };
  },
  act(round, player, body, room) {
    const i = Number(body.prompt);
    if (round.stage !== 'answer' || i !== round.q) return { error: 'Not taking answers right now.' };
    if (Date.now() < round.qStart - 200) return { error: 'Wait for it…' };
    const prompt = PROMPTS.find(p => p.id === round.prompts[i]);
    const answer = matchAnswer(prompt, body.text);
    if (!answer) return { ok: false, rejected: true };
    const list = round.answers.get(player.id) || [null, null, null];
    list[i] = answer;
    round.answers.set(player.id, list);
    // Everyone's in: no need to wait out the clock.
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !(round.answers.get(id) || [])[i]; });
    if (!waiting.length) round.ctx.setTimer(room, 1200, () => endNicheQuestion(room, round, i));
    return { ok: true, answer };
  },
  skip(room, round) {
    if (round.stage === 'answer') endNicheQuestion(room, round, round.q);
    else if (round.stage === 'show') nextNicheQuestion(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    round.prompts.forEach((pid, i) => {
      const res = round.shown[i] || nicheResults(round, PROMPTS.find(p => p.id === pid), i, this.max[i]);
      for (const g of res.groups) {
        for (const id of g.players) round.points.set(id, (round.points.get(id) || 0) + g.points);
      }
    });
  },
};

function startNicheQuestion(room, round, i) {
  round.q = i;
  round.stage = 'answer';
  round.qStart = Date.now() + NICHE.leadIn;
  round.deadline = round.qStart + NICHE.answer * 1000;
  round.ctx.setTimer(room, NICHE.leadIn + NICHE.answer * 1000, () => endNicheQuestion(room, round, i));
  round.ctx.broadcast(room);
}

function endNicheQuestion(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'answer') return;
  const prompt = PROMPTS.find(p => p.id === round.prompts[i]);
  round.shown[i] = nicheResults(round, prompt, i, MODES.niche.max[i]);
  nicheTally.record(prompt, round.shown[i].groups); // so the game learns what people actually say
  round.stage = 'show';
  round.deadline = Date.now() + NICHE.show * 1000;
  round.ctx.setTimer(room, NICHE.show * 1000, () => nextNicheQuestion(room, round));
  round.ctx.broadcast(room);
}

function nextNicheQuestion(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.q + 1 < round.prompts.length) startNicheQuestion(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// What's niche? Every prompt starts with a hand-made list, ordered from the answer most people
// would say first to the most obscure. As people play, the server keeps a tally of what players
// really say (in .niche-tally.json), and that tally takes over more of the score as it grows.
const nicheTally = (() => {
  const FILE = path.join(__dirname, '.niche-tally.json');
  let tally = {};
  try { tally = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  let timer = null;
  return {
    record(prompt, groups) {
      const t = tally[prompt.id] || (tally[prompt.id] = {});
      for (const g of groups) t[g.answer] = (t[g.answer] || 0) + g.players.length;
      clearTimeout(timer);
      timer = setTimeout(() => { try { fs.writeFile(FILE, JSON.stringify(tally), () => {}); } catch {} }, 500);
    },
    // 0 = everyone says it, 1 = nobody does
    obscurity(prompt, answer) {
      const n = prompt.answers.length;
      const listed = prompt.answers.indexOf(answer) / (n - 1);
      const t = tally[prompt.id] || {};
      const total = Object.values(t).reduce((a, b) => a + b, 0);
      if (total < 20) return listed;
      // Order by how often players really said it (ties keep the hand-made order)
      const order = prompt.answers.slice().sort((a, b) => (t[b] || 0) - (t[a] || 0) || prompt.answers.indexOf(a) - prompt.answers.indexOf(b));
      const seen = order.indexOf(answer) / (n - 1);
      const w = Math.min(0.7, total / 300);
      return (1 - w) * listed + w * seen;
    },
  };
})();

MODES.slice = {
  name: 'Fair Split',
  howTo: 'Swipe to cut each object into two halves that WEIGH the same. Heavy parts (a hammer\'s steel head) count more than light ones (a pineapple\'s leaves), so the middle is rarely right. Then watch the scale!',
  seconds: 55,
  max: [330, 330, 340],
  setup(room, round) {
    round.seed = crypto.randomInt(1, 2 ** 31);
    round.cuts = new Map(); // playerId → [{ line, small, diff }]
  },
  publicData(round, revealed) {
    return {
      seed: round.seed,
      max: this.max,
      cuts: revealed
        ? Object.fromEntries(round.cuts)
        : Object.fromEntries([...round.cuts].map(([id, c]) => [id, c.length])),
    };
  },
  act(round, player, body) {
    const list = round.cuts.get(player.id) || [];
    const i = list.length;
    if (i >= SplitObjects.CUTS) return { error: 'You already cut them all.' };
    if (body.cut !== i) return { error: 'Out of sync.', cut: i };
    const line = Array.isArray(body.line) ? body.line.map(Number) : [];
    if (line.length !== 4 || line.some(v => !isFinite(v))) return { error: 'Bad cut.' };
    if (Math.hypot(line[2] - line[0], line[3] - line[1]) < 20) return { error: 'Swipe further.' };
    const obj = SplitObjects.make(round.seed, i);
    const c = SplitObjects.cut(obj, ...line);
    const entry = { line, small: c.small, diff: c.diff, points: SplitObjects.points(c.diff, this.max[i]) };
    list.push(entry);
    round.cuts.set(player.id, list);
    if (list.length >= SplitObjects.CUTS) round.done.add(player.id);
    return { ok: true, ...entry };
  },
  score(round) {
    for (const id of round.players) {
      const list = round.cuts.get(id) || [];
      round.points.set(id, list.reduce((s, c) => s + c.points, 0));
    }
  },
};

// ---- Face Mash: two famous faces blended into one; name them both ----

const MASH = { count: 5, look: 25, answer: 6, leadIn: 900, weekly: 12 };

// This week's pairs: the whole list reshuffled every Monday, so the mashes keep changing.
function weekNumber(now = Date.now()) {
  if (process.env.ANSWERS_WEEK) return Number(process.env.ANSWERS_WEEK); // the practice page bakes in one week
  return Math.floor((now + 3 * 86400000) / (7 * 86400000));
}
function weeklyPairs(week = weekNumber()) {
  let a = (week * 2654435761) >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const order = PEOPLE.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const pairs = [];
  for (let i = 0; i + 1 < order.length; i += 2) pairs.push([order[i], order[i + 1]]);
  return pairs;
}
// Fetch this week's photos in the background so games never wait for them.
function prefetchFaces() {
  (async () => {
    await wiki.lookupAll(PEOPLE);
    for (const i of new Set(weeklyPairs().slice(0, MASH.weekly + 6).flat())) {
      const info = await wiki.find(PEOPLE[i]);
      if (info) await wiki.photo(info.url).catch(() => {});
    }
  })();
}

MODES.faces = {
  name: 'Face Mash',
  howTo: 'Two famous faces have been blended into one. Type who they are: you can name either one, or both! The picture gets sharper over time, and the first to name each person gets a bonus.',
  seconds: MASH.look,
  setup(room, round) {
    const week = weekNumber();
    if (room.facesWeek !== week) { room.facesWeek = week; room.usedPairs = new Set(); }
    const all = weeklyPairs(week);
    let fresh = all.slice(0, MASH.weekly).map((pair, i) => i).filter(i => !room.usedPairs.has(i));
    if (fresh.length < MASH.count) { room.usedPairs.clear(); fresh = all.slice(0, MASH.weekly).map((_, i) => i); }
    // Spares from further down this week's list, in case a photo won't load
    // Pairs whose photos are already downloaded go first, so the game starts right away.
    const isReady = k => all[k].every(i => wiki.ready(PEOPLE[i]));
    const mixed = shuffle(fresh);
    const picks = mixed.filter(isReady).concat(mixed.filter(k => !isReady(k)), all.map((_, i) => i).slice(MASH.weekly, MASH.weekly + 6));
    round.pairs = [];
    round.solves = [];
    round.current = -1;
    round.stage = 'loading';
    round.lastGuess = new Map();
    round.ready = (async () => {
      for (const k of picks) {
        if (round.pairs.length >= MASH.count) break;
        const people = all[k].map(i => PEOPLE[i]);
        const infos = await Promise.all(people.map(p => wiki.find(p)));
        if (infos.some(x => !x)) continue;
        try { await Promise.all(infos.map(x => wiki.photo(x.url))); } catch { continue; }
        if (k < MASH.weekly) room.usedPairs.add(k);
        round.pairs.push(people.map((p, j) => ({ ...p, ...infos[j] })));
        round.solves.push([new Map(), new Map()]);
      }
    })();
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.deadline = Date.now() + 60000;
    const go = () => {
      if (room.round !== round || room.phase !== 'playing') return;
      if (!round.pairs.length) {
        round.error = "Couldn't load the photos right now. Skipping this game.";
        ctx.broadcast(room);
        ctx.setTimer(room, 4000, () => ctx.reveal(room));
        return;
      }
      startPair(room, round, 0);
    };
    round.ready.then(go, go);
  },
  publicData(round, revealed) {
    return {
      count: round.pairs.length || MASH.count,
      look: MASH.look,
      current: round.current,
      stage: round.stage,
      pairStart: round.pairStart || 0,
      error: round.error || null,
      week: weekNumber(),
      pairs: round.pairs.map((pair, i) => {
        const known = revealed || i < round.current || (i === round.current && round.stage === 'answer');
        return {
          people: known ? pair.map(p => ({ name: p.name, credit: p.credit })) : null,
          solved: round.solves[i].map(m => [...m].map(([id, v]) => ({ id, ...v }))),
          ...(process.env.ANSWERS_DEBUG ? { debug: pair.map(p => p.name) } : {}),
        };
      }),
    };
  },
  act(round, player, body, room) {
    if (round.stage !== 'look' || body.pair !== round.current) return { error: 'Too late for that one!' };
    const now = Date.now();
    if (now - (round.lastGuess.get(player.id) || 0) < 400) return { ok: false, wrong: true, slow: true };
    round.lastGuess.set(player.id, now);
    const pair = round.pairs[round.current], solves = round.solves[round.current];
    const time = Math.max(0, (now - round.pairStart) / 1000);
    const got = [];
    pair.forEach((person, j) => {
      if (solves[j].has(player.id) || !personMatch(person, body.guess)) return;
      const first = solves[j].size === 0;
      const points = Math.round(75 * (1 - 0.5 * Math.min(time, MASH.look) / MASH.look)) + (first ? 25 : 0);
      solves[j].set(player.id, { time: Math.round(time * 10) / 10, points, first });
      got.push({ which: j, name: person.name, points, first });
    });
    if (!got.length) return { ok: false, wrong: true };
    // Everyone still here has named both: move on.
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !(solves[0].has(id) && solves[1].has(id)); });
    if (!waiting.length) { const i = round.current; round.ctx.setTimer(room, 1500, () => endPair(room, round, i)); }
    return { ok: true, got };
  },
  skip(room, round) {
    if (round.stage === 'look') endPair(room, round, round.current);
    else if (round.stage === 'answer') {
      const i = round.current;
      if (i + 1 < round.pairs.length) startPair(room, round, i + 1); else round.ctx.reveal(room);
    }
  },
  score(round) {
    for (const id of round.players) {
      let total = 0;
      for (const pair of round.solves) for (const m of pair) if (m.has(id)) total += m.get(id).points;
      round.points.set(id, total);
    }
  },
};

function startPair(room, round, i) {
  round.current = i;
  round.stage = 'look';
  round.pairStart = Date.now() + MASH.leadIn;
  round.deadline = round.pairStart + MASH.look * 1000;
  round.ctx.setTimer(room, MASH.leadIn + MASH.look * 1000, () => endPair(room, round, i));
  round.ctx.broadcast(room);
}

function endPair(room, round, i) {
  if (room.round !== round || round.current !== i || round.stage !== 'look') return;
  round.stage = 'answer';
  round.deadline = Date.now() + MASH.answer * 1000;
  round.ctx.broadcast(room);
  round.ctx.setTimer(room, MASH.answer * 1000, () => {
    if (i + 1 < round.pairs.length) startPair(room, round, i + 1);
    else round.ctx.reveal(room);
  });
}

// A guess names a person if it contains their name, a nickname or their surname (small typos are fine).
function personMatch(person, guess) {
  const g = normalize(guess).slice(0, 80);
  if (!g) return false;
  const words = normalize(person.name).split(' ');
  const answers = [person.name, ...person.aliases].map(normalize).filter(Boolean);
  const last = words[words.length - 1];
  if (words.length > 1 && last.length >= 4) answers.push(last);
  const padded = ' ' + g + ' ';
  for (const a of answers) {
    if (padded.includes(' ' + a + ' ')) return true;
    const allowed = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    if (!allowed) continue;
    // Compare against every run of the same number of words in the guess
    const gw = g.split(' '), n = a.split(' ').length;
    for (let k = 0; k + n <= gw.length; k++) {
      const chunk = gw.slice(k, k + n).join(' ');
      if (Math.abs(chunk.length - a.length) <= allowed && typoDistance(chunk, a) <= allowed) return true;
    }
  }
  return false;
}

// ---- Spelling Bee: one speller at a time, everyone watching; miss and you're out ----

const BEE = { listen: 2200, result: 2600, grades: ['3', '4', '5', '6', '7', '8'], championRounds: 2 };
const GRADE_NAME = g => (g === 'champion' ? 'Champion' : g + (g === '3' ? 'rd' : 'th') + ' grade');
// About 5 seconds for a short word, a little more for long ones: part spelling test, part typing race.
const beeLimit = word => Math.round(Math.max(5, 2.8 + word.length * 0.42) * 10) / 10;
// The word travels hidden (reversed base64) so it isn't sitting in plain view; the browser's voice reads it.
const hideWord = w => (typeof Buffer !== 'undefined' ? Buffer.from([...w].reverse().join('')).toString('base64') : btoa([...w].reverse().join('')));

MODES.spell = {
  name: 'Spelling Bee',
  howTo: 'One at a time, in the spotlight, with everyone watching. Hear the word, then type it before the clock runs out (about 5 seconds!). It starts at 3rd grade and gets harder every round. One mistake and you\'re out!',
  seconds: 10,
  setup(room, round) {
    round.alive = new Set(round.players);
    round.order = round.players.slice();
    round.out = new Map();      // playerId → turn number they went out on
    round.turns = [];           // { player, grade, word, def, sentence, limit, text, ok }
    round.gradeIndex = 0;
    round.queue = [];
    round.roundMisses = [];
    round.stage = 'loading';
    round.used = room.usedWords || (room.usedWords = new Set());
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    startBeeRound(room, round);
  },
  publicData(round, revealed) {
    const t = round.turns[round.turns.length - 1];
    const done = turn => turn !== t || round.stage === 'result' || revealed;
    return {
      stage: round.stage,
      turnNo: round.turns.length - 1,
      grade: GRADE_NAME(round.grade || '3'),
      alive: [...round.alive],
      out: Object.fromEntries(round.out),
      queue: round.queue.slice(),
      places: round.places ? Object.fromEntries(round.places) : null,
      winners: round.winners || null,
      turn: t ? {
        player: t.player, grade: GRADE_NAME(t.grade), def: t.def, sentence: t.sentence, len: t.word.length,
        say: hideWord(t.word), limit: t.limit, spellStart: t.spellStart, live: t.live || '',
        word: done(t) ? t.word : null, text: done(t) ? t.text : null, ok: done(t) ? t.ok : null,
      } : null,
      history: round.turns.filter(done).map(x => ({ player: x.player, grade: GRADE_NAME(x.grade), word: x.word, text: x.text, ok: x.ok })),
    };
  },
  act(round, player, body, room) {
    const t = round.turns[round.turns.length - 1];
    if (!t || round.stage !== 'spell' || body.turn !== round.turns.length - 1) return { error: 'Not your turn right now.' };
    if (t.player !== player.id) return { error: 'Wait for your turn!' };
    const text = String(body.text || '').slice(0, 40);
    if (body.type === 'typing') {
      // Everyone watches the letters appear
      if (text !== t.live) { t.live = text; round.ctx.broadcast(room); }
      return { ok: true };
    }
    t.live = text;
    judgeTurn(room, round);
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'spell' || round.stage === 'listen') judgeTurn(room, round);
    else if (round.stage === 'result') nextTurn(room, round);
  },
  score(round) {
    // Points by finishing place: last one standing is 1st; whoever went out last is 2nd, and so on.
    const PLACE_POINTS = [1000, 750, 550, 400, 300, 220, 160, 120, 90, 70, 50, 40];
    const lasted = id => (round.out.has(id) ? round.out.get(id) : Infinity);
    round.places = new Map();
    for (const id of round.players) {
      const place = 1 + round.players.filter(o => lasted(o) > lasted(id)).length;
      round.places.set(id, place);
      round.points.set(id, PLACE_POINTS[Math.min(place, PLACE_POINTS.length) - 1]);
    }
  },
};

// A bee round: everyone still in spells one word at this grade, in turn.
function startBeeRound(room, round) {
  const champs = round.gradeIndex - BEE.grades.length;
  if (champs >= BEE.championRounds) return finishBee(room, round);
  round.grade = round.gradeIndex < BEE.grades.length ? BEE.grades[round.gradeIndex] : 'champion';
  round.queue = round.order.filter(id => round.alive.has(id));
  round.roundMisses = [];
  nextTurn(room, round);
}

function nextTurn(room, round) {
  if (room.round !== round) return;
  // Skip anyone who left the game
  while (round.queue.length && !(room.players.get(round.queue[0]) || {}).connections) {
    const id = round.queue.shift();
    round.alive.delete(id); round.out.set(id, round.turns.length);
  }
  if (!round.queue.length) return endBeeRound(room, round);
  const player = round.queue.shift();
  let list = WORDS[round.grade].filter(w => !round.used.has(w[0]));
  if (!list.length) { WORDS[round.grade].forEach(w => round.used.delete(w[0])); list = WORDS[round.grade]; }
  const [word, def, sentence] = list[crypto.randomInt(list.length)];
  round.used.add(word);
  const limit = beeLimit(word);
  const t = { player, grade: round.grade, word, def, sentence, limit, live: '', spellStart: Date.now() + BEE.listen };
  round.turns.push(t);
  round.stage = 'spell';
  round.deadline = t.spellStart + limit * 1000;
  round.ctx.setTimer(room, BEE.listen + limit * 1000 + 400, () => judgeTurn(room, round));
  round.ctx.broadcast(room);
}

function judgeTurn(room, round) {
  if (room.round !== round || round.stage !== 'spell') return;
  const t = round.turns[round.turns.length - 1];
  t.text = (t.live || '').trim();
  t.ok = t.text.toLowerCase() === t.word.toLowerCase();
  if (!t.ok) {
    round.alive.delete(t.player);
    round.out.set(t.player, round.turns.length - 1);
    round.roundMisses.push(t.player);
  }
  round.stage = 'result';
  round.deadline = Date.now() + BEE.result;
  round.ctx.broadcast(room);
  round.ctx.setTimer(room, BEE.result, () => nextTurn(room, round));
}

function endBeeRound(room, round) {
  // Everyone left missed this round: nobody goes out, like a real bee.
  if (!round.alive.size && round.roundMisses.length) {
    for (const id of round.roundMisses) { round.alive.add(id); round.out.delete(id); }
  }
  const solo = round.players.length === 1;
  if ((!solo && round.alive.size <= 1) || !round.alive.size) return finishBee(room, round);
  round.gradeIndex++;
  startBeeRound(room, round);
}

function finishBee(room, round) {
  round.stage = 'done';
  round.winners = [...round.alive];
  round.ctx.reveal(room);
}

// ---- Keyboard Derby: a typing race ----

const RACE = { countdown: 3600, limit: 90 };

MODES.typerace = {
  name: 'Keyboard Derby',
  howTo: 'Everyone types the same passage. Your blob races down the track as you type: first across the finish line wins the most points!',
  seconds: RACE.limit,
  setup(room, round) {
    let choices = PASSAGES.map((text, i) => i).filter(i => !room.usedPassages.has(i));
    if (!choices.length) { room.usedPassages.clear(); choices = PASSAGES.map((_, i) => i); }
    const i = choices[crypto.randomInt(choices.length)];
    room.usedPassages.add(i);
    round.passage = PASSAGES[i];
    round.racers = new Map(); // playerId → { pos, errors, at, finishTime, place, wpm }
    round.finishers = 0;
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.raceStart = Date.now() + RACE.countdown;
    round.deadline = round.raceStart + RACE.limit * 1000;
    ctx.setTimer(room, RACE.countdown + RACE.limit * 1000 + 800, () => ctx.reveal(room));
  },
  publicData(round, revealed) {
    const now = Date.now(), len = round.passage.length;
    const progress = {};
    for (const [id, r] of round.racers) {
      const secs = Math.max(1, (r.finishTime != null ? r.finishTime * 1000 : r.at - round.raceStart) / 1000); // speed as of their last keystroke
      progress[id] = {
        pos: r.pos,
        wpm: r.wpm != null ? r.wpm : Math.round((r.pos / 5) / (secs / 60)),
        acc: Math.round(100 * r.pos / Math.max(1, r.pos + r.errors)),
        place: r.place || null,
        time: r.finishTime != null ? Math.round(r.finishTime * 10) / 10 : null,
      };
    }
    return { passage: round.passage, length: len, raceStart: round.raceStart || 0, limit: RACE.limit, progress };
  },
  act(round, player, body, room) {
    const now = Date.now();
    if (!round.raceStart || now < round.raceStart - 300) return { error: 'Wait for GO!' };
    const len = round.passage.length;
    const r = round.racers.get(player.id) || { pos: 0, errors: 0, at: round.raceStart };
    if (r.finishTime != null) return { error: 'You already finished!' };
    const pos = Math.floor(Number(body.pos));
    const errors = Math.max(0, Math.floor(Number(body.errors) || 0));
    if (!(pos >= r.pos && pos <= len)) return { error: 'Out of sync.', pos: r.pos };
    // Nobody types faster than ~35 characters a second (420 wpm), so ignore impossible jumps.
    const maxGain = ((now - r.at) / 1000) * 35 + 12;
    if (pos - r.pos > maxGain) return { error: 'Slow down there, robot.', pos: r.pos };
    r.pos = pos;
    r.errors = Math.max(r.errors, errors);
    r.at = now;
    if (pos === len) {
      r.finishTime = (now - round.raceStart) / 1000;
      r.wpm = Math.round((len / 5) / (r.finishTime / 60));
      r.place = ++round.finishers;
      round.done.add(player.id);
    }
    round.racers.set(player.id, r);
    // Everyone still connected has crossed the line: wrap up.
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !round.done.has(id); });
    if (!waiting.length) round.ctx.setTimer(room, 2500, () => round.ctx.reveal(room));
    return { ok: true, place: r.place || null, wpm: r.wpm || null };
  },
  score(round) {
    const len = round.passage.length;
    for (const id of round.players) {
      const r = round.racers.get(id);
      let pts = 0;
      if (r && r.place) pts = Math.max(500, 1000 - 100 * (r.place - 1));
      else if (r) pts = Math.round(450 * r.pos / len);
      round.points.set(id, pts);
    }
  },
};

// ---- Earworm: name the song's singer, wrestler or show ----

const TUNE = { count: 5, listen: 20, answer: 5, leadIn: 1200 };

MODES.tune = {
  name: 'Earworm',
  howTo: 'A song starts playing. Type who it belongs to (the wrestler, the singer or the show) as fast as you can. First correct answer gets a bonus!',
  seconds: TUNE.listen,
  setup(room, round) {
    // A mix of categories, with a few spares in case a song won't load.
    const fresh = SONGS.map((song, i) => ({ song, i })).filter(x => !room.usedSongs.has(x.i));
    const pool = fresh.length >= TUNE.count + 3 ? fresh : SONGS.map((song, i) => ({ song, i }));
    if (pool !== fresh) room.usedSongs.clear();
    const byCat = {};
    for (const x of shuffle(pool)) (byCat[x.song.category] = byCat[x.song.category] || []).push(x);
    const cats = shuffle(Object.keys(byCat));
    const candidates = [];
    for (let k = 0; candidates.length < TUNE.count + 4 && k < pool.length; k++) {
      const list = byCat[cats[k % cats.length]];
      if (list && list.length) candidates.push(list.shift());
    }
    round.songs = [];
    round.solves = [];
    round.current = -1;
    round.stage = 'loading';
    round.lastGuess = new Map();
    round.ready = (async () => {
      for (const x of candidates) {
        if (round.songs.length >= TUNE.count) break;
        const info = await itunes.find(x.song);
        if (!info) continue;
        try { await itunes.clip(info.previewUrl); } catch { continue; }
        room.usedSongs.add(x.i);
        round.songs.push({ ...x.song, info });
        round.solves.push(new Map());
      }
    })();
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.deadline = Date.now() + 60000;
    const go = () => {
      if (room.round !== round || room.phase !== 'playing') return;
      if (!round.songs.length) {
        round.error = "Couldn't load any music right now. Skipping this game.";
        ctx.broadcast(room);
        ctx.setTimer(room, 4000, () => ctx.reveal(room));
        return;
      }
      startSong(room, round, 0);
    };
    round.ready.then(go, go);
  },
  publicData(round, revealed) {
    return {
      count: round.songs.length || TUNE.count,
      listen: TUNE.listen,
      current: round.current,
      stage: round.stage,
      songStart: round.songStart || 0,
      error: round.error || null,
      songs: round.songs.map((s, i) => {
        const known = revealed || i < round.current || (i === round.current && round.stage === 'answer');
        return {
          prompt: s.prompt,
          category: s.category,
          ...(known ? { answer: s.answer, track: s.info.track, artist: s.info.artist, artwork: s.info.artwork } : {}),
          solved: [...(round.solves[i] || [])].map(([id, v]) => ({ id, ...v })),
          ...(process.env.ANSWERS_DEBUG ? { debugAnswer: s.answer } : {}), // automated tests only
        };
      }),
    };
  },
  act(round, player, body, room) {
    if (round.stage !== 'listen' || body.song !== round.current) return { error: 'Too late for that one!' };
    const solves = round.solves[round.current];
    if (solves.has(player.id)) return { error: 'You already got it.' };
    const now = Date.now();
    if (now - (round.lastGuess.get(player.id) || 0) < 500) return { ok: false, wrong: true, slow: true };
    round.lastGuess.set(player.id, now);
    const song = round.songs[round.current];
    if (!tuneMatch(song, body.guess)) return { ok: false, wrong: true };
    const time = Math.max(0, (now - round.songStart) / 1000);
    const first = solves.size === 0;
    const points = Math.round(150 * (1 - 0.5 * Math.min(time, TUNE.listen) / TUNE.listen)) + (first ? 50 : 0);
    solves.set(player.id, { time: Math.round(time * 10) / 10, points, first });
    // Everyone still here got it: move on.
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !solves.has(id); });
    if (!waiting.length) { const i = round.current; round.ctx.setTimer(room, 1500, () => endSong(room, round, i)); }
    return { ok: true, points, first, answer: song.answer };
  },
  // The host's button skips just the current song.
  skip(room, round) {
    if (round.stage === 'listen') endSong(room, round, round.current);
    else if (round.stage === 'answer') {
      const i = round.current;
      if (i + 1 < round.songs.length) startSong(room, round, i + 1); else round.ctx.reveal(room);
    }
  },
  score(round) {
    for (const id of round.players) {
      let total = 0;
      for (const m of round.solves) if (m.has(id)) total += m.get(id).points;
      round.points.set(id, total);
    }
  },
};

function startSong(room, round, i) {
  round.current = i;
  round.stage = 'listen';
  round.songStart = Date.now() + TUNE.leadIn; // a moment for everyone's audio to start together
  round.deadline = round.songStart + TUNE.listen * 1000;
  round.ctx.setTimer(room, TUNE.leadIn + TUNE.listen * 1000, () => endSong(room, round, i));
  round.ctx.broadcast(room);
}

function endSong(room, round, i) {
  if (room.round !== round || round.current !== i || round.stage !== 'listen') return;
  round.stage = 'answer';
  round.deadline = Date.now() + TUNE.answer * 1000;
  round.ctx.broadcast(room);
  round.ctx.setTimer(room, TUNE.answer * 1000, () => {
    if (i + 1 < round.songs.length) startSong(room, round, i + 1);
    else round.ctx.reveal(room);
  });
}

function tuneMatch(song, guess) {
  const g = normalize(guess).slice(0, 60);
  if (!g) return false;
  const answers = [song.answer, ...song.aliases].map(normalize).filter(Boolean);
  for (const a of answers) {
    if (g === a) return true;
    // "it's the big show" still counts
    if (a.length >= 4 && (' ' + g + ' ').includes(' ' + a + ' ')) return true;
    const allowed = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    if (allowed && Math.abs(a.length - g.length) <= allowed && typoDistance(g, a) <= allowed) return true;
  }
  return false;
}

// ---- Niche answer matching and scoring ----

function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');
}

const promptIndex = new Map();
function indexFor(prompt) {
  if (promptIndex.has(prompt.id)) return promptIndex.get(prompt.id);
  const map = new Map();
  for (const a of prompt.answers) {
    map.set(normalize(a), a);
    if (prompt.nicknames) map.set(normalize(a.split(' ').slice(-1)[0]), a);
  }
  for (const [alias, a] of Object.entries(prompt.aliases || {})) map.set(normalize(alias), a);
  promptIndex.set(prompt.id, map);
  return map;
}

function matchAnswer(prompt, text) {
  const map = indexFor(prompt);
  const n = normalize(text).slice(0, 60);
  if (!n) return null;
  const tries = [n, n.replace(/ies$/, 'y'), n.replace(/es$/, ''), n.replace(/s$/, '')];
  if (prompt.lastWord) {
    const words = n.split(' ');
    for (let k = 1; k < words.length; k++) tries.push(words.slice(k).join(' '));
  }
  for (const t of tries) if (map.has(t)) return map.get(t);
  // Forgive small typos ("new yrok"), as long as only one answer is that close.
  if (n.length < 5) return null;
  const allowed = n.length >= 9 ? 2 : 1;
  let best = null, bestD = Infinity, tie = false;
  for (const [key, a] of map) {
    if (Math.abs(key.length - n.length) > allowed) continue;
    const d = typoDistance(n, key);
    if (d < bestD) { best = a; bestD = d; tie = false; } else if (d === bestD && a !== best) tie = true;
  }
  return bestD <= allowed && !tie ? best : null;
}

// Edit distance where swapping two neighbouring letters counts as one typo.
function typoDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// Points for an answer: up to 40% for being valid, plus up to 60% for being obscure,
// then split between everyone who gave the same answer.
function nicheResults(round, prompt, i, max) {
  const byAnswer = new Map();
  for (const [id, list] of round.answers) {
    if (!round.players.includes(id) || !list[i]) continue;
    if (!byAnswer.has(list[i])) byAnswer.set(list[i], []);
    byAnswer.get(list[i]).push(id);
  }
  const n = prompt.answers.length;
  const groups = [...byAnswer].map(([answer, players]) => {
    const obscurity = nicheTally.obscurity(prompt, answer);
    return { answer, players, obscurity, points: Math.round(max * (0.4 + 0.6 * obscurity) / players.length) };
  }).sort((a, b) => b.points - a.points);
  // A few deep cuts nobody thought of, for the reveal.
  const said = new Set(byAnswer.keys());
  const deep = prompt.answers.slice(Math.floor(n * 0.6)).filter(a => !said.has(a));
  const nobody = shuffle(deep).slice(0, 4);
  return { prompt: prompt.text, groups, nobody, total: n };
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- Hockey: team game on the ice ----
// The server runs the physics 60 times a second and sends positions 20 times a second.
const HOCKEY = {
  w: 1000, h: 560, corner: 90, mouth: 140, // the rink, and how wide each goal is
  skaterR: 22, puckR: 9, goalieR: 26,
  accel: 1500, maxSpeed: 330, drag: 1.1,
  shot: 880, dash: 300, dashEvery: 1300,
  match: 100, faceoff: 1800, celebrate: 2600,
};
HOCKEY.goalX = [26, HOCKEY.w - 26]; // goal lines: red defends the left, blue the right

MODES.hockey = {
  name: 'Hockey',
  howTo: 'Two teams on the ice. Skate with WASD or the arrow keys, Space to shoot or pass, Shift to body-check someone off the puck. Most goals wins!',
  seconds: HOCKEY.match,
  setup(room, round) {
    const ids = shuffle(round.players);
    const half = Math.ceil(ids.length / 2);
    round.teams = { red: ids.slice(0, half), blue: ids.slice(half) };
    // Uneven teams (or one player) get a computer skater on the short side.
    round.cpus = [];
    if (round.teams.blue.length < round.teams.red.length) { round.cpus.push('cpu-blue'); round.teams.blue.push('cpu-blue'); }
    round.score = { red: 0, blue: 0 };
    round.goals = new Map(); // playerId → goals scored
    round.goalLog = [];
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.matchEnd = Date.now() + HOCKEY.faceoff + HOCKEY.match * 1000;
    round.deadline = round.matchEnd;
    hockeyFaceoff(round);
    round.last = Date.now();
    let n = 0;
    round.loop = setInterval(() => {
      if (room.round !== round || room.phase !== 'playing') return clearInterval(round.loop);
      const now = Date.now();
      const dt = Math.min(0.05, (now - round.last) / 1000);
      round.last = now;
      hockeyStep(room, round, dt, now);
      if (++n % 3 === 0) ctx.tick(room, hockeySnapshot(round));
    }, 1000 / 60);
    ctx.setTimer(room, HOCKEY.faceoff + HOCKEY.match * 1000, () => { round.stage = 'done'; clearInterval(round.loop); ctx.reveal(room); });
  },
  publicData(round) {
    return {
      teams: round.teams, cpus: round.cpus, score: round.score, stage: round.stage, stageUntil: round.stageUntil || 0,
      lastGoal: round.goalLog[round.goalLog.length - 1] || null, goalLog: round.goalLog,
      goals: Object.fromEntries(round.goals || []), matchEnd: round.matchEnd || 0,
      rink: { w: HOCKEY.w, h: HOCKEY.h, corner: HOCKEY.corner, mouth: HOCKEY.mouth, goalX: HOCKEY.goalX, skaterR: HOCKEY.skaterR, puckR: HOCKEY.puckR, goalieR: HOCKEY.goalieR },
      snap: round.skaters ? hockeySnapshot(round) : null,
    };
  },
  act(round, player, body) {
    const sk = round.skaters && round.skaters.get(player.id);
    if (!sk) return { error: 'You are not on the ice.' };
    if (body.type === 'move') {
      let x = Number(body.x) || 0, y = Number(body.y) || 0;
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      sk.in = { x, y };
    } else if (body.type === 'shoot') sk.wantShoot = true;
    else if (body.type === 'check') sk.wantDash = true;
    return { ok: true, quiet: true };
  },
  score(round) {
    const { red, blue } = round.score;
    for (const id of round.players) {
      const team = round.teams.red.includes(id) ? 'red' : 'blue';
      const mine = round.score[team], theirs = round.score[team === 'red' ? 'blue' : 'red'];
      const base = red === blue ? 450 : mine > theirs ? 700 : 200;
      round.points.set(id, Math.min(1000, base + 100 * (round.goals.get(id) || 0)));
    }
  },
};

function hockeyFaceoff(round) {
  const H = HOCKEY;
  const old = round.skaters;
  round.skaters = new Map();
  for (const team of ['red', 'blue']) {
    const list = round.teams[team], side = team === 'red' ? -1 : 1;
    list.forEach((id, i) => {
      // Spread out on your own half, the first skater closest to the dot
      const row = Math.floor(i / 3), col = i % 3;
      const x = H.w / 2 + side * (70 + row * 120 + (col === 0 ? 0 : 60));
      const y = H.h / 2 + (col === 0 ? 0 : col === 1 ? -130 : 130);
      const prev = old && old.get(id);
      round.skaters.set(id, { id, team, x, y, vx: 0, vy: 0, fx: -side, fy: 0, in: prev ? prev.in : { x: 0, y: 0 }, dashAt: 0, noPickup: 0, cpu: id.startsWith('cpu') });
    });
  }
  round.goalies = { red: { y: H.h / 2 }, blue: { y: H.h / 2 } };
  round.puck = { x: H.w / 2, y: H.h / 2, vx: 0, vy: 0, owner: null, ownedAt: 0, lastTouch: null };
  round.stage = 'faceoff';
  round.stageUntil = Date.now() + H.faceoff;
}

function hockeySnapshot(round) {
  const r1 = v => Math.round(v);
  return {
    t: Date.now(),
    s: [...round.skaters.values()].map(k => [k.id, r1(k.x), r1(k.y), Math.round(k.fx * 100) / 100, Math.round(k.fy * 100) / 100, Date.now() - k.dashAt < 250 ? 1 : 0]),
    p: [r1(round.puck.x), r1(round.puck.y), round.puck.owner],
    g: [r1(round.goalies.red.y), r1(round.goalies.blue.y)],
  };
}

function hockeyStep(room, round, dt, now) {
  const H = HOCKEY, puck = round.puck;
  if (round.stage === 'faceoff' && now >= round.stageUntil) { round.stage = 'play'; round.ctx.broadcast(room); }
  if (round.stage === 'goal' && now >= round.stageUntil) { hockeyFaceoff(round); round.ctx.broadcast(room); return; }
  const live = round.stage === 'play';
  const skaters = [...round.skaters.values()];

  for (const k of skaters) {
    if (k.cpu && live) hockeyCpu(round, k);
    const inp = live ? k.in : { x: 0, y: 0 };
    if (inp.x || inp.y) { const m = Math.hypot(inp.x, inp.y); k.fx = inp.x / m; k.fy = inp.y / m; }
    k.vx += inp.x * H.accel * dt; k.vy += inp.y * H.accel * dt;
    const drag = Math.max(0, 1 - H.drag * dt * (inp.x || inp.y ? 1 : 0.6)); // ice: you glide when you let go
    k.vx *= drag; k.vy *= drag;
    const sp = Math.hypot(k.vx, k.vy), max = H.maxSpeed * (now - k.dashAt < 250 ? 1.8 : 1);
    if (sp > max) { k.vx *= max / sp; k.vy *= max / sp; }
    // Body check: a burst of speed. Hitting the puck carrier knocks it loose.
    if (k.wantDash) {
      k.wantDash = false;
      if (live && now - k.dashAt > H.dashEvery) { k.dashAt = now; k.vx += k.fx * H.dash; k.vy += k.fy * H.dash; }
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    hockeyWalls(k, H.skaterR, 0.4);
  }
  // Skaters bump off each other
  for (let i = 0; i < skaters.length; i++) for (let j = i + 1; j < skaters.length; j++) {
    const a = skaters[i], b = skaters[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = H.skaterR * 2;
    if (d >= min) continue;
    const nx = dx / d, ny = dy / d, push = (min - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) { a.vx += rel * nx; a.vy += rel * ny; b.vx -= rel * nx; b.vy -= rel * ny; }
    // A check knocks the puck loose from whoever has it
    for (const [hitter, victim] of [[a, b], [b, a]]) {
      if (puck.owner === victim.id && now - hitter.dashAt < 300 && hitter.team !== victim.team) {
        puck.owner = null; puck.vx = victim.vx + (Math.random() - 0.5) * 300; puck.vy = victim.vy + (Math.random() - 0.5) * 300;
        victim.noPickup = now + 600;
      }
    }
  }

  // Goalies slide across their crease after the puck, and skaters can't run through them
  for (const team of ['red', 'blue']) {
    const gx = team === 'red' ? H.goalX[0] + 14 : H.goalX[1] - 14;
    for (const k of skaters) {
      const dx = k.x - gx, dy = k.y - round.goalies[team].y, d = Math.hypot(dx, dy) || 1, min = H.goalieR + H.skaterR;
      if (d < min) { k.x = gx + dx / d * min; k.y = round.goalies[team].y + dy / d * min; }
    }
    const gk = round.goalies[team], want = Math.max(H.h / 2 - H.mouth / 2 + 6, Math.min(H.h / 2 + H.mouth / 2 - 6, puck.y));
    const speed = 210 * dt;
    gk.y += Math.max(-speed, Math.min(speed, want - gk.y));
  }

  // The puck
  const owner = puck.owner && round.skaters.get(puck.owner);
  if (owner) {
    puck.x = owner.x + owner.fx * (H.skaterR + H.puckR + 3);
    puck.y = owner.y + owner.fy * (H.skaterR + H.puckR + 3);
    puck.vx = owner.vx; puck.vy = owner.vy;
    if (owner.wantShoot && live) {
      puck.owner = null;
      puck.vx = owner.fx * H.shot + owner.vx * 0.35; puck.vy = owner.fy * H.shot + owner.vy * 0.35;
      owner.noPickup = now + 280;
    }
  } else {
    puck.x += puck.vx * dt; puck.y += puck.vy * dt;
    const f = Math.max(0, 1 - 0.55 * dt);
    puck.vx *= f; puck.vy *= f;
  }
  for (const k of skaters) k.wantShoot = false;

  // Goal? The puck crossed a goal line between the posts.
  if (live) {
    const inMouth = Math.abs(puck.y - H.h / 2) < H.mouth / 2;
    const scored = puck.x < H.goalX[0] - 4 && inMouth ? 'blue' : puck.x > H.goalX[1] + 4 && inMouth ? 'red' : null;
    if (scored) {
      round.score[scored]++;
      const by = puck.lastTouch && round.skaters.get(puck.lastTouch);
      const scorer = by && by.team === scored ? by.id : null; // own goals count for the team only
      if (scorer && !scorer.startsWith('cpu')) round.goals.set(scorer, (round.goals.get(scorer) || 0) + 1);
      round.goalLog.push({ team: scored, by: scorer, own: !!(by && by.team !== scored), at: now });
      puck.owner = null;
      round.stage = 'goal';
      round.stageUntil = now + H.celebrate;
      round.ctx.broadcast(room);
      return;
    }
  }
  if (!puck.owner) {
    // Bounce off goalies
    for (const team of ['red', 'blue']) {
      const gx = team === 'red' ? H.goalX[0] + 14 : H.goalX[1] - 14, gy = round.goalies[team].y;
      const dx = puck.x - gx, dy = puck.y - gy, d = Math.hypot(dx, dy) || 1, min = H.goalieR + H.puckR;
      if (d < min) {
        const nx = dx / d, ny = dy / d;
        puck.x = gx + nx * min; puck.y = gy + ny * min;
        const dot = puck.vx * nx + puck.vy * ny;
        if (dot < 0) { puck.vx -= 1.7 * dot * nx; puck.vy -= 1.7 * dot * ny; }
        // A slow puck gets cleared out of the crease
        if (Math.hypot(puck.vx, puck.vy) < 160) { puck.vx = (team === 'red' ? 1 : -1) * 380; puck.vy = ny * 200; }
        puck.lastTouch = null;
      }
    }
    // Pick it up
    let best = null, bestD = Infinity;
    for (const k of skaters) {
      if (!live || now < k.noPickup) continue;
      const d = Math.hypot(puck.x - k.x, puck.y - k.y);
      if (d < H.skaterR + H.puckR + 6 && d < bestD) { best = k; bestD = d; }
    }
    if (best && live) { puck.owner = best.id; puck.ownedAt = now; puck.lastTouch = best.id; }
    hockeyWalls(puck, H.puckR, 0.75, true);
  } else {
    // Steal: an opponent who gets their stick on the puck takes it
    for (const k of skaters) {
      if (k.id === puck.owner || k.team === round.skaters.get(puck.owner).team || now < k.noPickup || now - puck.ownedAt < 350) continue;
      if (Math.hypot(puck.x - k.x, puck.y - k.y) < H.skaterR + H.puckR + 2) {
        round.skaters.get(puck.owner).noPickup = now + 500;
        puck.owner = k.id; puck.ownedAt = now; puck.lastTouch = k.id;
        break;
      }
    }
  }
}

// Keep something inside the rink (rounded corners), bouncing it off the boards.
// The puck may slip into a goal mouth.
function hockeyWalls(o, r, bounce, isPuck) {
  const H = HOCKEY, c = H.corner;
  const inMouth = isPuck && Math.abs(o.y - H.h / 2) < H.mouth / 2 - r;
  const minX = inMouth ? -20 : r, maxX = inMouth ? H.w + 20 : H.w - r;
  if (o.x < minX) { o.x = minX; o.vx = Math.abs(o.vx) * bounce; }
  if (o.x > maxX) { o.x = maxX; o.vx = -Math.abs(o.vx) * bounce; }
  if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy) * bounce; }
  if (o.y > H.h - r) { o.y = H.h - r; o.vy = -Math.abs(o.vy) * bounce; }
  // Rounded corners
  const cx = o.x < c ? c : o.x > H.w - c ? H.w - c : null, cy = o.y < c ? c : o.y > H.h - c ? H.h - c : null;
  if (cx != null && cy != null) {
    const dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy), max = c - r;
    if (d > max) {
      const nx = dx / d, ny = dy / d;
      o.x = cx + nx * max; o.y = cy + ny * max;
      const dot = o.vx * nx + o.vy * ny;
      if (dot > 0) { o.vx -= (1 + bounce) * dot * nx; o.vy -= (1 + bounce) * dot * ny; }
    }
  }
}

// The computer skater: chase the puck, carry it at the net, shoot when close.
function hockeyCpu(round, k) {
  const H = HOCKEY, puck = round.puck;
  const goalX = k.team === 'red' ? H.goalX[1] : H.goalX[0];
  let tx = puck.x, ty = puck.y;
  if (puck.owner === k.id) {
    tx = goalX; ty = H.h / 2 + Math.sin(Date.now() / 600) * 40;
    if (Math.abs(k.x - goalX) < 260) {
      // Shoot for the side of the net the goalie isn't covering
      const gy = round.goalies[k.team === 'red' ? 'blue' : 'red'].y, aimY = H.h / 2 + (gy > H.h / 2 ? -1 : 1) * (H.mouth / 2 - 18);
      const ax = goalX - k.x, ay = aimY - k.y, am = Math.hypot(ax, ay);
      k.fx = ax / am; k.fy = ay / am; k.wantShoot = true;
    }
  } else if (puck.owner && round.skaters.get(puck.owner).team === k.team) {
    tx = (puck.x + goalX) / 2; ty = puck.y < H.h / 2 ? H.h * 0.72 : H.h * 0.28; // get open for a pass
  }
  const dx = tx - k.x, dy = ty - k.y, d = Math.hypot(dx, dy) || 1;
  k.in = { x: dx / d * 0.85, y: dy / d * 0.85 }; // a touch slower than a person flat out
}

// The show always runs in this order.
const LINEUP = process.env.ANSWERS_LINEUP
  ? process.env.ANSWERS_LINEUP.split(',').filter(id => MODES[id]) // for testing one game at a time
  : ['drawline', 'oddone', 'niche', 'typerace', 'spell', 'hockey', 'slice', 'faces', 'tune'];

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

function addPlayer(room, name, prefs = {}) {
  const used = new Set([...room.players.values()].map(p => p.color));
  // Keep the player's favourite colour if nobody has it yet.
  const color = COLORS.includes(prefs.color) && !used.has(prefs.color) ? prefs.color
    : COLORS.find(c => !used.has(c)) || COLORS[room.players.size % COLORS.length];
  const id = crypto.randomUUID();
  const look = Looks.clean(prefs.look, id);
  room.players.set(id, { id, name: cleanName(name), color, look, total: 0, prevTotal: 0, connections: 0 });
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
    lineup: LINEUP.map(id => ({ id, name: MODES[id].name, on: room.lineup.includes(id), multiplier: room.lineup.includes(id) ? multiplierFor(room.lineup.length, room.lineup.indexOf(id) + 1) : 1 })),
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, look: p.look, total: p.total, prevTotal: p.prevTotal,
      connected: p.connections > 0,
      playing: r ? r.players.includes(p.id) : false,
      done: r ? r.done.has(p.id) : false,
    })),
    round: r ? {
      number: r.number,
      of: room.lineup.length,
      mode: r.mode,
      name: mode.name,
      howTo: mode.howTo,
      deadline: r.deadline,
      seconds: mode.seconds,
      multiplier: r.multiplier,
      points: revealed ? Object.fromEntries(r.points) : null,
      data: room.phase === 'intro' ? null : mode.publicData(r, revealed),
    } : null,
  };
}

// Fast position updates for live action games, without the whole room state.
function tick(room, payload) {
  const data = `data: ${JSON.stringify({ tick: payload })}\n\n`;
  for (const res of room.streams) res.write(data);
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
  const modeId = room.lineup[number - 1];
  const round = {
    number, mode: modeId, players: connectedIds(room),
    done: new Set(), points: new Map(), deadline: Date.now() + INTRO_MS,
  };
  round.multiplier = multiplierFor(room.lineup.length, number);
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
  if (MODES[r.mode].begin) {
    // This game runs its own clock.
    clearTimeout(room.timer);
    MODES[r.mode].begin(room, r, { broadcast, reveal, setTimer, tick });
  } else {
    // A little grace so answers sent right at the buzzer still count.
    setTimer(room, seconds * 1000 + 1500, () => reveal(room));
  }
  broadcast(room);
}

// Comeback rounds: the last game is worth double and the one before it 1.5×,
// so players who are behind can still catch up at the end.
function multiplierFor(count, number) {
  if (count >= 3 && number === count - 1) return 1.5;
  if (count >= 2 && number === count) return count >= 3 ? 2 : 1.5;
  return 1;
}

function reveal(room) {
  if (room.phase !== 'playing') return;
  clearTimeout(room.timer);
  const r = room.round;
  MODES[r.mode].score(r);
  r.base = new Map(r.points);
  for (const [id, pts] of r.points) r.points.set(id, Math.round(pts * r.multiplier));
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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png' };

function serveStatic(req, res, pathname) {
  const file = path.normalize(path.join(PUBLIC, pathname.endsWith('/') ? pathname + 'index.html' : pathname));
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
      round: null, timer: null, touched: Date.now(), usedCharts: new Set(), usedPrompts: new Set(), usedSongs: new Set(), usedPassages: new Set(), lineup: LINEUP.slice(),
    };
    rooms.set(code, room);
    const playerId = addPlayer(room, body.name, body);
    room.hostId = playerId;
    return { code, playerId };
  },

  join(body) {
    const room = rooms.get(String(body.code || '').toUpperCase());
    if (!room) return { error: 'No room with that code. Check the letters and try again.' };
    if (room.players.size >= MAX_PLAYERS) return { error: 'That room is full.' };
    const playerId = addPlayer(room, body.name, body);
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
    const result = MODES[r.mode].act(r, player, body, room);
    if (!result.error && !result.quiet) {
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
    if (room.phase === 'playing' && MODES[r.mode].skip) { MODES[r.mode].skip(room, r); return { ok: true }; }
    if (room.phase === 'playing') { reveal(room); return { ok: true }; }
    if (room.phase === 'reveal') {
      room.phase = r.number >= room.lineup.length ? 'final' : 'standings';
      broadcast(room);
      return { ok: true };
    }
    if (room.phase === 'standings') { startRound(room, r.number + 1); return { ok: true }; }
    return { error: 'Nothing to move on to.' };
  },

  // The host turns games on or off in the lobby (the order stays the same).
  setLineup(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    if (room.phase !== 'lobby' && room.phase !== 'final') return { error: 'Change games between shows.' };
    const want = new Set(Array.isArray(body.games) ? body.games : []);
    const lineup = LINEUP.filter(id => want.has(id));
    if (!lineup.length) return { error: 'Pick at least one game!' };
    room.lineup = lineup;
    broadcast(room);
    return { ok: true };
  },

  // Change your character: any time, but mostly while waiting in the lobby.
  look(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (body.color && body.color !== player.color) {
      if (!COLORS.includes(body.color)) return { error: 'Unknown colour.' };
      if ([...room.players.values()].some(p => p.id !== player.id && p.color === body.color)) return { error: 'Someone already has that colour!' };
      player.color = body.color;
    }
    if (body.look) player.look = Looks.clean({ ...player.look, ...body.look }, player.id);
    broadcast(room);
    return { ok: true, look: player.look, color: player.color };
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

// A Face Mash photo, served from our own address so its file name never gives the answer away.
async function serveFace(req, res, url) {
  const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
  const r = room && room.round;
  const n = Number(url.searchParams.get('n')), w = Number(url.searchParams.get('w'));
  const person = r && r.mode === 'faces' && String(r.number) === url.searchParams.get('r') && r.pairs && r.pairs[n] && r.pairs[n][w];
  if (!person) return send(res, 404, { error: 'No such photo.' });
  try {
    const { buf, type } = await wiki.photo(person.url);
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=600' });
    res.end(buf);
  } catch { send(res, 502, { error: 'Could not load the photo.' }); }
}

// Streams an Earworm song to players without revealing what it is.
async function serveAudio(req, res, url) {
  const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
  const r = room && room.round;
  const n = Number(url.searchParams.get('n'));
  if (!r || r.mode !== 'tune' || String(r.number) !== url.searchParams.get('r') || !r.songs || !r.songs[n]) {
    return send(res, 404, { error: 'No such song.' });
  }
  let buf;
  try { buf = await itunes.clip(r.songs[n].info.previewUrl); } catch { return send(res, 502, { error: 'Could not load the song.' }); }
  const headers = { 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=600' };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), buf.length - 1) : buf.length - 1;
    if (start >= buf.length || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${buf.length}` }); return res.end(); }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${buf.length}`, 'Content-Length': end - start + 1 });
    return res.end(buf.subarray(start, end + 1));
  }
  res.writeHead(200, { ...headers, 'Content-Length': buf.length });
  res.end(buf);
}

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
  if (req.method === 'GET' && url.pathname === '/api/audio') return serveAudio(req, res, url);
  if (req.method === 'GET' && url.pathname === '/api/face') return serveFace(req, res, url);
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
  prefetchFaces();
  setInterval(prefetchFaces, 6 * 60 * 60 * 1000).unref(); // picks up next week's people
}

module.exports = { server, rooms, actions, drawlineScore, MODES, LINEUP, matchAnswer, tuneMatch, personMatch, weeklyPairs, weekNumber };
