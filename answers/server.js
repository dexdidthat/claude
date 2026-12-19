// Answers: a live party game show. Every game runs the same lineup of mini-games.
// Plain Node.js, no dependencies. Live updates use Server-Sent Events.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DATASETS = require('./datasets');
const PROMPTS = require('./niche-prompts');
const NicheCheck = require('./niche-check');
const promptIndex = new Map(); // each Niche question's answers by every way to type them (see indexFor) // is an answer that's not on the list really one? (asks Wikipedia)
const SplitObjects = require('./public/js/shared/objects');
const SONGS = require('./songs');
const PASSAGES = require('./passages');
const PEOPLE = require('./people');
const WORDS = require('./spelling-words');
const BALLPARK = require('./ballpark-questions');
let CARS = [];
try { CARS = require('./cars').filter(c => c.price >= 1e6); } catch { CARS = []; } // Going Once's auction lots (tools/fetch-cars.py)
let NEW_CARS = [];
try { NEW_CARS = require('./everyday-cars'); } catch { NEW_CARS = []; } // and everyday cars at their new price (tools/fetch-everyday-cars.py)
let LOTS = [];
try { LOTS = require('./lots'); } catch { LOTS = []; } // and famous non-car things sold at auction: paintings, fossils, jewels... (tools/fetch-lots.py)
const wiki = require('./wiki');
const itunes = require('./itunes');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
// Bright colors that read on both the dark and the light theme.
const Looks = require('./public/js/shared/looks');
const Poker = require('./public/js/shared/poker');
const Bots = require('./bots-core');
const COLORS = Looks.COLORS;
const MAX_PLAYERS = 12;
const MIN_SEATS = 4; // shows start with at least this many players; computer players fill the gap
const ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
// In a Daily Game there's nobody else to wait for: once you've answered, the next step comes right away
const quick = (room, ms) => (room.solo ? 150 : ms);
const INTRO_MS = 3000; // the game's title card: a glance, then straight in
const MAX_POINTS = 1000; // per mini-game
const WAVE_PAUSE_MS = 1400;

// ---------------- What everyone's seen lately ----------------
// A memory of recently used questions, charts, words and cards that outlives a room (and, in the
// practice page, a reload), so a new game doesn't open with the same things as the last one.
// Kept in .seen.json next to the server, or in the browser's storage on the practice page.
const Seen = (() => {
  const browser = typeof window !== 'undefined' && window.localStorage;
  const file = path.join(__dirname, '.seen.json');
  let mem = {};
  try { mem = JSON.parse(browser ? window.localStorage.getItem('pn-seen') || '{}' : fs.readFileSync(file, 'utf8')) || {}; } catch { mem = {}; }
  let saveT = null;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { const j = JSON.stringify(mem); if (browser) window.localStorage.setItem('pn-seen', j); else fs.writeFile(file, j, () => {}); } catch {} }, 500); };
  return {
    // ids seen lately for this kind, about the most recent `share` of the whole list
    recent(kind, size, share = 0.6) { return new Set((mem[kind] || []).slice(-Math.max(1, Math.floor(size * share)))); },
    mark(kind, ids, size) { const a = (mem[kind] = (mem[kind] || []).filter(x => !ids.includes(x)).concat(ids)); if (a.length > size) a.splice(0, a.length - size); save(); },
    // Pick n: not used in this room, and not seen lately anywhere, falling back as the pool runs dry
    pick(kind, list, idOf, n, roomUsed) {
      const recent = this.recent(kind, list.length);
      let c = list.filter(x => !(roomUsed && roomUsed.has(idOf(x))) && !recent.has(idOf(x)));
      if (c.length < n) c = list.filter(x => !(roomUsed && roomUsed.has(idOf(x))));
      if (c.length < n) { if (roomUsed) roomUsed.clear(); c = list; }
      const out = shuffle(c.slice()).slice(0, n);
      if (roomUsed) out.forEach(x => roomUsed.add(idOf(x)));
      this.mark(kind, out.map(idOf), list.length);
      return out;
    },
  };
})();

// ---------------- Mini-games ----------------
// Each mini-game gets a round object and fills in round.points (playerId → points).

const MODES = {
  // Track Record: each chart is a rollercoaster track. The start is built; you build the rest
  // by drawing it, bet on how sure you are, then ride the real track and see who was closest.
  drawline: {
    name: 'Track Record',
    howTo: 'Draw where the chart goes next, then bet on how close you are.',
    seconds: 40,
    rounds: 3, leadIn: 800, max: [180, 180, 200],
    setup(room, round) {
      round.charts = Seen.pick('charts', DATASETS, d => d.id, this.rounds, room.usedCharts).map(d => d.id);
      round.guesses = round.charts.map(() => new Map()); // per track: playerId → { values, bet }
      round.results = [];
      round.q = -1;
    },
    begin(room, round, ctx) {
      round.ctx = ctx;
      trackStart(room, round, 0);
    },
    publicData(round, revealed) {
      const q = round.q;
      const ds = q >= 0 ? DATASETS.find(d => d.id === round.charts[q]) : null;
      const riding = round.stage === 'ride' || revealed;
      return {
        q, count: round.charts.length, stage: round.stage, drawStart: round.drawStart || 0, rideStart: round.rideStart || 0, ride: TRACK_RIDE,
        chart: ds ? {
          id: ds.id, title: ds.title, question: ds.question, unit: ds.unit, source: ds.source,
          ...(riding ? { link: ds.link, fact: ds.fact } : {}),
          prefix: ds.prefix, suffix: ds.suffix, decimals: ds.decimals,
          x: ds.x, labels: ds.labels || null, reveal: ds.reveal, yMin: ds.yMin, yMax: ds.yMax,
          // The hidden part of the track is only sent for the ride.
          y: riding ? ds.y : ds.y.slice(0, ds.reveal),
        } : null,
        locked: q >= 0 ? [...round.guesses[q].keys()] : [],
        guesses: riding && q >= 0 ? Object.fromEntries(round.guesses[q]) : null,
        results: round.results.slice(),
      };
    },
    act(round, player, body, room) {
      const q = round.q;
      if (round.stage !== 'draw' || Number(body.q) !== q) return { error: 'Not building right now.' };
      if (round.guesses[q].has(player.id)) return { error: 'You already locked in.' };
      const ds = DATASETS.find(d => d.id === round.charts[q]);
      const need = ds.y.length - ds.reveal;
      const values = Array.isArray(body.values) ? body.values : [];
      if (values.length !== need || values.some(v => typeof v !== 'number' || !isFinite(v))) {
        return { error: 'Build the track all the way to the end first.' };
      }
      const bet = TRACK_BETS[body.bet] ? body.bet : 'safe';
      round.guesses[q].set(player.id, { values: values.map(v => Math.min(ds.yMax, Math.max(ds.yMin, v))), bet });
      const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !round.guesses[q].has(id); });
      if (!waiting.length) round.ctx.setTimer(room, quick(room, 900), () => trackRide(room, round, q));
      return { ok: true };
    },
    skip(room, round) {
      if (round.stage === 'draw') trackRide(room, round, round.q);
      else if (round.stage === 'ride') trackNext(room, round);
    },
    score(round) {
      for (const id of round.players) round.points.set(id, 0);
      for (const res of round.results) for (const [id, r] of Object.entries(res.players)) if (round.points.has(id)) round.points.set(id, round.points.get(id) + r.points);
    },
  },

  oddone: {
    name: 'Find Peeter',
    howTo: 'Peeter is hiding in the crowd: ginger quiff, round glasses, lime shirt, purple trousers. Use the loupe to look closely. Look-alikes get one thing wrong. First to click him wins.',
    rounds: 3, hunt: 50, show: 5, leadIn: 2600, max: [330, 330, 340],
    seconds: 50,
    setup(room, round) {
      round.seed = 1 + rndInt(2 ** 31 - 1);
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

// Find Peeter rounds: everyone sees the same scene, starting at the same moment.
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
const NICHE = { leadIn: 900, answer: 30, show: 17 }; // show: the rocket launch reveal (deep answers fly for ~8 s)
if (process.env.NICHE_SHOW) NICHE.show = Number(process.env.NICHE_SHOW); // longer reveals, for checking the animation in tests

MODES.niche = {
  name: 'Niche',
  howTo: 'Name something nobody else will. Rarer goes deeper. Answer well and fast for a ⚡ speed bonus.',
  seconds: 60,
  max: [330, 330, 340],
  setup(room, round) {
    const picked = Seen.pick('niche', PROMPTS, p => p.id, 3, room.usedPrompts);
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
    if (!answer) {
      // Not on the list: ask Wikipedia, so a right answer is never turned away just because the list missed it
      return nicheLookup(prompt, body.text).then(found => {
        if (found === undefined) return { ok: false, rejected: true, unchecked: true }; // couldn't reach Wikipedia
        if (!found) return { ok: false, rejected: true };
        if (round.stage !== 'answer' || round.q !== i || room.round !== round) return { error: 'Time is up.' };
        return MODES.niche.act(round, player, { prompt: i, text: found }, room);
      });
    }
    const list = round.answers.get(player.id) || [null, null, null];
    list[i] = answer;
    round.answers.set(player.id, list);
    // Everyone's in: no need to wait out the clock.
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !(round.answers.get(id) || [])[i]; });
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 1200), () => endNicheQuestion(room, round, i));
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

// What's niche? Every answer comes with how many people read its Wikipedia page each month
// (tools/build-niche.js). The handful of most-read answers count as fully obvious; from there, every
// time the views drop by the same factor the answer gets more niche, down to "nobody's heard of it".
// As people play, the server also keeps a tally of what players really say (in .niche-tally.json),
// and answers that keep coming up count as less niche over time.
function viewObscurity(prompt, answer) {
  if (!prompt.curve) {
    // The scale is set by the list as it shipped: the 3rd most-read answer is fully obvious, and an
    // answer as little-read as the one 30% of the way down the list is fully niche
    const v = (prompt.views || prompt.answers.map((_, i) => prompt.answers.length - i)).slice().sort((a, b) => b - a);
    const n = v.length;
    const top = Math.max(1, v[Math.min(2, n - 1)]), low = Math.max(1, v[Math.min(n - 1, Math.max(25, Math.floor(n * 0.3)))]);
    prompt.curve = { top, span: Math.log(top / low) || 1 };
    prompt.viewsOf = new Map(prompt.answers.map((a, i) => [a, prompt.views ? prompt.views[i] : n - i]));
  }
  const views = prompt.viewsOf.get(answer);
  if (views == null) return 1;
  // The curve bends a little so well-known answers stay low and the real deep cuts pull away
  return Math.pow(Math.max(0, Math.min(1, Math.log(prompt.curve.top / Math.max(views, 1)) / prompt.curve.span)), 1.3);
}

// ---- Answers the lists missed ----
// A typed answer that isn't on a question's list is checked against Wikipedia (niche-check.js): if its
// page is the right kind of thing, it counts, scored by its real page views like everything else, and
// it's added to the list for good (saved in .niche-learned.json). Wrong answers are remembered for a day.
const nicheLearned = (() => {
  const FILE = path.join(__dirname, '.niche-learned.json');
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  const add = (prompt, label, views) => {
    if (prompt.answers.includes(label)) return;
    viewObscurity(prompt, prompt.answers[0]); // fix the scale before the list grows
    prompt.answers.push(label);
    if (prompt.views) prompt.views.push(views);
    prompt.viewsOf.set(label, views);
    const map = promptIndex.get(prompt.id);
    if (map) { map.set(normalize(label), label); map.set(normalize(label).replace(/ /g, ''), label); }
  };
  for (const p of PROMPTS) for (const [label, views] of Object.entries(saved[p.id] || {})) add(p, label, views);
  let timer = null;
  return {
    remember(prompt, typed, label, views) {
      add(prompt, label, views);
      const map = indexFor(prompt);
      if (!map.has(normalize(typed))) map.set(normalize(typed), label); // the way it was typed finds it next time too
      (saved[prompt.id] = saved[prompt.id] || {})[label] = views;
      clearTimeout(timer);
      timer = setTimeout(() => { try { fs.writeFile(FILE, JSON.stringify(saved), () => {}); } catch {} }, 500);
    },
  };
})();
const nicheMisses = new Map(); // "prompt|typed" → time it was found to be wrong
const nicheAsking = new Map(); // the same question being asked by several players at once: ask once
// Wikipedia sometimes says "slow down": try twice more, quickly, before giving up
const wikiGet = async url => {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { headers: typeof window === 'undefined' ? { 'User-Agent': 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)' } : {}, signal: AbortSignal.timeout(5000) });
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) throw new Error('Wikipedia said ' + r.status);
      if (k >= 2) throw new Error('Wikipedia said ' + r.status);
    } catch (e) { if (k >= 2 || /said 4/.test(e.message)) throw e; }
    await new Promise(res => setTimeout(res, 700 * (k + 1)));
  }
};
function nicheLookup(prompt, text) {
  const typed = normalize(text).slice(0, 60);
  if (typed.length < 2) return Promise.resolve(null);
  const key = prompt.id + '|' + typed;
  if ((nicheMisses.get(key) || 0) > Date.now() - 24 * 3600e3) return Promise.resolve(null);
  if (nicheAsking.has(key)) return nicheAsking.get(key);
  const job = NicheCheck.check(prompt.id, text, wikiGet).then(found => {
    if (!found) { nicheMisses.set(key, Date.now()); return null; }
    // Already on the list under its page name ("Monster (manga)" is listed as "Monster")
    const listed = matchAnswer(prompt, found.label);
    if (listed) { indexFor(prompt).set(typed, listed); return listed; }
    nicheLearned.remember(prompt, text, found.label, found.views);
    console.log(`niche: learned "${found.label}" for ${prompt.id} (${found.views} views a month)`);
    return found.label;
  }).catch(e => { console.log('niche: couldn\'t check', JSON.stringify(text), '-', e.message); return undefined; })
    .finally(() => nicheAsking.delete(key));
  nicheAsking.set(key, job);
  return job;
}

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
      const base = viewObscurity(prompt, answer);
      const t = tally[prompt.id] || {};
      const total = Object.values(t).reduce((a, b) => a + b, 0);
      if (total < 20) return base;
      // Share of all answers given to this prompt: 10% or more of players saying it = obvious
      const said = 1 - Math.min(1, (t[answer] || 0) / total / 0.1);
      const w = Math.min(0.5, total / 400);
      return (1 - w) * base + w * Math.min(base + 0.3, said);
    },
  };
})();

MODES.slice = {
  name: 'Fair Split',
  howTo: 'Cut it so both halves weigh the same.',
  seconds: 55,
  max: [330, 330, 340],
  setup(room, round) {
    round.seed = 1 + rndInt(2 ** 31 - 1);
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

const MASH = { count: 5, look: 25, answer: 7, leadIn: 2100, weekly: 12 };
// The ready-made merges (tools/make-merges.py): [{ file, people: [{ index, face, credit }, …] }]
let MERGES = [];
try { MERGES = typeof window !== 'undefined' && window.PRACTICE_MERGES ? window.PRACTICE_MERGES : JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'faces', 'merges.json'), 'utf8')); } catch { MERGES = []; }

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
  howTo: 'Two famous faces, one picture. Name them.',
  seconds: MASH.look,
  setup(room, round) {
    // Pick merges this room hasn't seen yet
    room.usedMerges = room.usedMerges || new Set();
    let fresh = MERGES.map((_, i) => i).filter(i => !room.usedMerges.has(i));
    if (fresh.length < MASH.count) { room.usedMerges.clear(); fresh = MERGES.map((_, i) => i); }
    // Faces nobody in the room has seen before (on any night) come first; ones someone has seen only if we run out
    const seen = new Set(round.players.flatMap(id => [...((room.players.get(id) || {}).seenFaces || [])]));
    const pairKey = i => MERGES[i].people.map(p => p.face).sort().join('+'); // the two people, whatever the file is called
    const unseen = fresh.filter(i => !seen.has(pairKey(i)));
    if (unseen.length >= MASH.count) fresh = unseen;
    const picks = [], people = new Set();
    for (const i of shuffle(fresh)) {
      // Nobody shows up twice in one game
      const ids = MERGES[i].people.map(p => p.index);
      if (ids.some(x => people.has(x))) continue;
      ids.forEach(x => people.add(x)); picks.push(i);
      if (picks.length >= MASH.count) break;
    }
    picks.forEach(i => room.usedMerges.add(i));
    round.pairs = picks.map(i => MERGES[i].people.map(p => ({ ...PEOPLE[p.index], credit: p.credit, face: p.face, img: MERGES[i].file })));
    round.solves = round.pairs.map(() => [new Map(), new Map()]);
    round.current = -1;
    round.stage = 'loading';
    round.lastGuess = new Map();
    round.gaveUp = round.pairs.map(() => new Set()); // who gave up on each face
    round.ready = Promise.resolve();
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.deadline = Date.now() + 60000;
    const go = () => {
      if (room.round !== round || room.phase !== 'playing') return;
      if (!round.pairs.length) {
        round.error = 'No merged faces yet. Run tools/make-merges.py. Skipping this game.';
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
          img: pair[0].img,
          people: known ? pair.map(p => ({ name: p.name, credit: p.credit, face: p.face })) : null,
          solved: round.solves[i].map(m => [...m].map(([id, v]) => ({ id, ...v }))),
          ...(process.env.ANSWERS_DEBUG ? { debug: pair.map(p => p.name) } : {}),
        };
      }),
    };
  },
  act(round, player, body, room) {
    if (round.stage !== 'look' || body.pair !== round.current) return { error: 'Too late for that one!' };
    const doneWith = id => (round.solves[round.current][0].has(id) && round.solves[round.current][1].has(id)) || round.gaveUp[round.current].has(id);
    const allDone = () => {
      const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !doneWith(id); });
      if (!waiting.length) { const i = round.current; round.ctx.setTimer(room, quick(room, 1500), () => endPair(room, round, i)); }
    };
    // Give up on this face: no more guesses (and no points) for it, and nobody waits on you
    if (body.giveUp) { round.gaveUp[round.current].add(player.id); allDone(); return { ok: true, gaveUp: true }; }
    if (round.gaveUp[round.current].has(player.id)) return { error: 'You gave up on this one.' };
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
    allDone(); // everyone still here has named both (or given up): move on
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

// Does the guess name this person by their full name or a nickname (small typos are fine)?
function fullNameMatch(person, g) {
  const padded = ' ' + g + ' ', gw = g.split(' ');
  for (const a of [person.name, ...person.aliases].map(normalize).filter(Boolean)) {
    if (padded.includes(' ' + a + ' ')) return true;
    const allowed = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    if (!allowed) continue;
    const n = a.split(' ').length; // compare against every run of the same number of words in the guess
    for (let k = 0; k + n <= gw.length; k++) {
      const chunk = gw.slice(k, k + n).join(' ');
      if (Math.abs(chunk.length - a.length) <= allowed && typoDistance(chunk, a) <= allowed) return true;
    }
  }
  return false;
}
// A guess names a person by their full name, a nickname or just their surname. A guess that fully
// names somebody else never counts ("Dwayne Johnson" is not Scarlett Johansson), and a surname on its
// own only gets a one-letter typo, so near-miss surnames don't cross over.
function personMatch(person, guess) {
  const g = normalize(guess).slice(0, 80);
  if (!g) return false;
  if (fullNameMatch(person, g)) return true;
  if (PEOPLE.some(o => o.name !== person.name && fullNameMatch(o, g))) return false;
  const words = normalize(person.name).split(' '), last = words[words.length - 1];
  if (words.length < 2 || last.length < 4) return false;
  const allowed = last.length >= 8 ? 1 : 0;
  return g.split(' ').some(w => w === last || (allowed && Math.abs(w.length - last.length) <= allowed && typoDistance(w, last) <= allowed));
}

// ---- Spelling Bee: one speller at a time, everyone watching; miss and you're out ----

// The words stay at one steady level (about 6th–7th grade); what gets harder is the clock. Round 1 is
// relaxed, then every round the time shrinks (×0.8), down to a floor that's a fast typist's pace.
const BEE = { listen: 2200, result: 3000, shrink: 0.8, maxRounds: 12 };
const GRADE_NAME = g => (typeof g === 'number' ? `Round ${g + 1}` : g);
const beeLimit = (word, r = 0) => Math.round(Math.max(1.0 + word.length * 0.22, (4 + word.length * 0.9) * Math.pow(BEE.shrink, r)) * 10) / 10;
const BEE_WORDS = WORDS.mid || [].concat(WORDS[5] || [], WORDS[6] || []);
// The word travels hidden (reversed base64) so it isn't sitting in plain view; the browser's voice reads it.
const hideWord = w => (typeof Buffer !== 'undefined' ? Buffer.from([...w].reverse().join('')).toString('base64') : btoa([...w].reverse().join('')));

MODES.spell = {
  name: 'Spelling Bee',
  howTo: "Hear the word, spell it before the clock runs out. Every round the clock gets shorter. One slip and you're out.",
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
      grade: GRADE_NAME(round.grade || 0), roundNo: (round.grade || 0) + 1, maxRounds: BEE.maxRounds,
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
    // Playing alone (a daily): 100 for every word you spelled right, so the score is how far you got
    if (round.players.length === 1) {
      const id = round.players[0];
      round.places = new Map([[id, 1]]);
      round.points.set(id, 100 * round.turns.filter(t => t.player === id && t.ok).length);
      return;
    }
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
  if (round.gradeIndex >= BEE.maxRounds) return finishBee(room, round); // still tied at the fastest clock: they share it
  round.grade = round.gradeIndex; // (the round number; the words don't change level)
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
  const recentWords = Seen.recent('bee', BEE_WORDS.length);
  let list = BEE_WORDS.filter(w => !round.used.has(w[0]) && !recentWords.has(w[0]));
  if (!list.length) list = BEE_WORDS.filter(w => !round.used.has(w[0]));
  if (!list.length) { BEE_WORDS.forEach(w => round.used.delete(w[0])); list = BEE_WORDS; }
  const [word, def, sentence] = list[rndInt(list.length)];
  round.used.add(word);
  Seen.mark('bee', [word], BEE_WORDS.length);
  const limit = beeLimit(word, round.grade);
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

const RACE = { countdown: 2000, limit: 90 };

MODES.typerace = {
  name: 'Keyboard Derby',
  howTo: 'Type the passage. Fastest fingers win.',
  seconds: RACE.limit,
  setup(room, round) {
    const i = Seen.pick('passages', PASSAGES.map((_, k) => k), k => k, 1, room.usedPassages)[0];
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
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 2500), () => round.ctx.reveal(room));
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

const TUNE = { count: 5, listen: 20, answer: 5, leadIn: 800 };

MODES.tune = {
  name: 'Earworm',
  howTo: 'Name the singer, the wrestler, the show or the movie. Fastest wins.',
  seconds: TUNE.listen,
  setup(room, round) {
    // A mix of categories, with a few spares in case a song won't load.
    const recentSongs = Seen.recent('songs', SONGS.length, 0.5);
    let fresh = SONGS.map((song, i) => ({ song, i })).filter(x => !room.usedSongs.has(x.i) && !recentSongs.has(x.i));
    if (fresh.length < TUNE.count + 3) fresh = SONGS.map((song, i) => ({ song, i })).filter(x => !room.usedSongs.has(x.i));
    const pool = fresh.length >= TUNE.count + 3 ? fresh : SONGS.map((song, i) => ({ song, i }));
    if (pool !== fresh) room.usedSongs.clear();
    const byCat = {};
    for (const x of shuffle(pool)) (byCat[x.song.category] = byCat[x.song.category] || []).push(x);
    const cats = shuffle(Object.keys(byCat));
    const candidates = [];
    for (let k = 0; candidates.length < TUNE.count + 8 && k < pool.length; k++) {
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
        // Never the same recording (or the same answer) twice in one game
        if (round.songs.some(s => s.info.previewUrl === info.previewUrl || s.answer === x.song.answer)) continue;
        // Fetch the clip ahead of time; if this server can't, players' browsers fetch it from Apple themselves
        try { await itunes.clip(info.previewUrl); } catch {}
        room.usedSongs.add(x.i); Seen.mark('songs', [x.i], SONGS.length);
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
          ...(known ? { answer: s.answer, track: s.info.track, artist: s.info.artist, artwork: tuneArtwork(s) } : {}),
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
    if (!waiting.length) { const i = round.current; round.ctx.setTimer(room, quick(room, 1500), () => endSong(room, round, i)); }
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

// A song's cover, unless it's a compilation: WWE soundtrack albums (RAW, WrestleMania, "The Music") put the
// same stars on every cover, so the answer card would show John Cena for half the wrestlers. Those get a
// drawn entrance card instead (the client shows one when there's no artwork).
function tuneArtwork(s) {
  const album = (s.info.album || '') + ' ' + (s.info.artwork || '');
  if (s.category === 'wwe' && /the music|raw|wrestlemania|anthology|volume|vol\.|greatest|wreckless intent|WM\d+/i.test(album)) return null;
  return s.info.artwork || null;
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
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');
}

function indexFor(prompt) {
  if (promptIndex.has(prompt.id)) return promptIndex.get(prompt.id);
  const map = new Map();
  for (const a of prompt.answers) {
    map.set(normalize(a), a);
    if (prompt.nicknames) map.set(normalize(a.split(' ').slice(-1)[0]), a);
  }
  for (const [alias, a] of Object.entries(prompt.aliases || {})) if (!map.has(normalize(alias))) map.set(normalize(alias), a); // an answer's own name always wins
  // "kitkat" and "kit kat" are the same answer
  for (const [k, a] of [...map]) { const squashed = k.replace(/ /g, ''); if (!map.has(squashed)) map.set(squashed, a); }
  promptIndex.set(prompt.id, map);
  return map;
}

function matchAnswer(prompt, text) {
  const map = indexFor(prompt);
  const n = normalize(text).slice(0, 60);
  if (!n) return null;
  const tries = [n, n.replace(/ies$/, 'y'), n.replace(/es$/, ''), n.replace(/s$/, ''), n.replace(/ /g, '')];
  if (prompt.lastWord) {
    const words = n.split(' ');
    for (let k = 1; k < words.length; k++) tries.push(words.slice(k).join(' '));
  }
  for (const t of tries) if (map.has(t)) return map.get(t);
  // Forgive small typos ("new yrok"), as long as only one answer is that close.
  // (Only for longer answers: on big lists a short word is one letter away from too many things.)
  if (n.length < 6) return null;
  const allowed = n.length >= 10 ? 2 : 1;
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
    viewObscurity(prompt, answer);
    const views = prompt.viewsOf.get(answer); // how many people read its Wikipedia page a month: what "niche" is measured by
    return { answer, players, obscurity, views: views == null ? null : views, points: Math.round(max * (0.4 + 0.6 * obscurity) / players.length) };
  }).sort((a, b) => b.points - a.points);
  // A few deep cuts nobody thought of, for the reveal.
  const said = new Set(byAnswer.keys());
  // Deep cuts worth knowing: niche, but not so obscure that nobody could have heard of them
  const deep = prompt.answers.filter(a => !said.has(a) && viewObscurity(prompt, a) >= 0.55 && viewObscurity(prompt, a) <= 0.8);
  const nobody = shuffle(deep).slice(0, 4);
  return { prompt: prompt.text, groups, nobody, total: n };
}

// ---- Randomness ----
// Normally truly random. A daily solo room has its own generator seeded from the date and the game,
// so everyone who plays that game on that day gets the same content. Every entry point for a room
// (round start, timers, actions) switches to that room's generator first: see enterRoom().
let ACTIVE_RNG = null;
const rnd = () => (ACTIVE_RNG ? ACTIVE_RNG() : crypto.randomInt(1e9) / 1e9);
const rndInt = n => Math.floor(rnd() * n);
function enterRoom(room) { ACTIVE_RNG = (room && room.rng) || null; }
function seededRng(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rndInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- Air Hockey: team game on an air table ----
// Everyone steers a mallet with the mouse on their team's half.
// The server runs the physics 120 times a second and sends positions 20 times a second.
const AIR = {
  w: 1000, h: 520, corner: 60, slot: 170, // the table, and how wide each goal slot is
  malletR: 30, puckR: 17,
  malletSpeed: 1700, cpuSpeed: 950, maxPuck: 1500,
  wallBounce: 0.9, hitBounce: 0.95, friction: 0.12,
  match: 90, faceoff: 1600, celebrate: 2200,
};

MODES.hockey = {
  name: 'Air Hockey',
  howTo: 'Move with your mouse. Score in their goal.',
  seconds: AIR.match,
  setup(room, round) {
    const ids = shuffle(round.players);
    const half = Math.ceil(ids.length / 2);
    round.teams = { red: ids.slice(0, half), blue: ids.slice(half) };
    // Uneven teams (or one player) get a computer mallet on the short side.
    round.cpus = [];
    if (round.teams.blue.length < round.teams.red.length) { round.cpus.push('cpu-blue'); round.teams.blue.push('cpu-blue'); }
    round.score = { red: 0, blue: 0 };
    round.goals = new Map(); // playerId → goals scored
    round.goalLog = [];
    round.mallets = new Map();
    for (const team of ['red', 'blue']) {
      const list = round.teams[team], n = list.length;
      list.forEach((id, i) => {
        const x = team === 'red' ? AIR.w * 0.14 + (i % 2) * 110 : AIR.w * 0.86 - (i % 2) * 110;
        const y = AIR.h * (i + 1) / (n + 1);
        round.mallets.set(id, { id, team, x, y, vx: 0, vy: 0, tx: x, ty: y, cpu: id.startsWith('cpu') });
      });
    }
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.matchEnd = Date.now() + AIR.faceoff + AIR.match * 1000;
    round.deadline = round.matchEnd;
    airServe(round, null);
    round.last = Date.now();
    let n = 0;
    round.loop = setInterval(() => {
      if (room.round !== round || room.phase !== 'playing') return clearInterval(round.loop);
      const now = Date.now();
      const dt = Math.min(0.05, (now - round.last) / 1000);
      round.last = now;
      // Two small steps per frame so a fast puck can't skip through a mallet
      airStep(room, round, dt / 2, now);
      if (round.stage !== 'goal') airStep(room, round, dt / 2, now);
      if (++n % 2 === 0) ctx.tick(room, airSnapshot(round)); // 30 updates a second
    }, 1000 / 60);
    ctx.setTimer(room, AIR.faceoff + AIR.match * 1000, () => { round.stage = 'done'; clearInterval(round.loop); ctx.reveal(room); });
  },
  publicData(round) {
    return {
      teams: round.teams, cpus: round.cpus, score: round.score, stage: round.stage, stageUntil: round.stageUntil || 0,
      lastGoal: round.goalLog[round.goalLog.length - 1] || null, goalLog: round.goalLog,
      goals: Object.fromEntries(round.goals || []), matchEnd: round.matchEnd || 0,
      table: { w: AIR.w, h: AIR.h, corner: AIR.corner, slot: AIR.slot, malletR: AIR.malletR, puckR: AIR.puckR, speed: AIR.malletSpeed },
      snap: round.puck ? airSnapshot(round) : null,
    };
  },
  act(round, player, body) {
    const m = round.mallets && round.mallets.get(player.id);
    if (!m) return { error: 'You are not at the table.' };
    const x = Number(body.x), y = Number(body.y);
    if (!isFinite(x) || !isFinite(y)) return { error: 'Bad move.' };
    m.tx = x; m.ty = y;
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

// Put the puck down: in the middle to start, or on the side of the team that just got scored on.
function airServe(round, toTeam) {
  const x = toTeam === 'red' ? AIR.w * 0.3 : toTeam === 'blue' ? AIR.w * 0.7 : AIR.w / 2;
  // A center serve drifts slowly toward a random side so it never sits on the line
  const drift = toTeam ? 0 : (Math.random() < 0.5 ? -1 : 1) * 110;
  round.puck = { x, y: AIR.h / 2, vx: drift, vy: toTeam ? 0 : (Math.random() - 0.5) * 90, lastHit: null };
  round.stage = 'faceoff';
  round.stageUntil = Date.now() + AIR.faceoff;
}

function airSnapshot(round) {
  const r1 = v => Math.round(v);
  return {
    t: Date.now(),
    s: [...round.mallets.values()].map(m => [m.id, r1(m.x), r1(m.y)]),
    p: [r1(round.puck.x), r1(round.puck.y), Math.round(Math.hypot(round.puck.vx, round.puck.vy))],
  };
}

// Keep a mallet on its own half of the table.
function airClampMallet(m) {
  const r = AIR.malletR;
  const minX = m.team === 'red' ? r : AIR.w / 2 + r, maxX = m.team === 'red' ? AIR.w / 2 - r : AIR.w - r;
  m.x = Math.max(minX, Math.min(maxX, m.x));
  m.y = Math.max(r, Math.min(AIR.h - r, m.y));
}

function airStep(room, round, dt, now) {
  const A_ = AIR, puck = round.puck;
  if (round.stage === 'goal') {
    if (now >= round.stageUntil) { airServe(round, round.goalLog[round.goalLog.length - 1].team === 'red' ? 'blue' : 'red'); round.ctx.broadcast(room); }
    return;
  }
  if (round.stage === 'faceoff' && now >= round.stageUntil) { round.stage = 'play'; round.ctx.broadcast(room); }
  const live = round.stage === 'play';
  const mallets = [...round.mallets.values()];

  // Mallets glide toward where their player is pointing, up to a top speed
  for (const m of mallets) {
    if (m.cpu) airCpu(round, m);
    const ox = m.x, oy = m.y;
    const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
    const step = (m.cpu ? A_.cpuSpeed : A_.malletSpeed) * dt;
    if (d > 0) { const k = Math.min(1, step / d); m.x += dx * k; m.y += dy * k; }
    airClampMallet(m);
    m.vx = (m.x - ox) / dt; m.vy = (m.y - oy) / dt;
  }
  // Teammates' mallets push each other apart
  for (let i = 0; i < mallets.length; i++) for (let j = i + 1; j < mallets.length; j++) {
    const a = mallets[i], b = mallets[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = A_.malletR * 2;
    if (d < min) { const push = (min - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push; airClampMallet(a); airClampMallet(b); }
  }

  if (!live) return; // the puck waits for the face-off
  puck.x += puck.vx * dt; puck.y += puck.vy * dt;
  const f = Math.max(0, 1 - A_.friction * dt);
  puck.vx *= f; puck.vy *= f;

  // Mallet hits: bounce off the mallet as if it were a moving wall
  for (const m of mallets) {
    const dx = puck.x - m.x, dy = puck.y - m.y, d = Math.hypot(dx, dy) || 1, min = A_.malletR + A_.puckR;
    if (d >= min) continue;
    const nx = dx / d, ny = dy / d;
    puck.x = m.x + nx * min; puck.y = m.y + ny * min;
    const rvx = puck.vx - m.vx, rvy = puck.vy - m.vy, dot = rvx * nx + rvy * ny;
    if (dot < 0) { puck.vx -= (1 + A_.hitBounce) * dot * nx; puck.vy -= (1 + A_.hitBounce) * dot * ny; }
    puck.lastHit = m.id;
  }
  const sp = Math.hypot(puck.vx, puck.vy);
  if (sp > A_.maxPuck) { puck.vx *= A_.maxPuck / sp; puck.vy *= A_.maxPuck / sp; }
  // A puck that has sat still for 5 seconds (nobody near it) goes back to the middle
  if (sp > 25) round.stillSince = now; else if (now - (round.stillSince || now) > 5000) { round.stillSince = now; airServe(round, null); round.ctx.broadcast(room); return; }

  // Goal? Through a slot in the end wall.
  const inSlot = Math.abs(puck.y - A_.h / 2) < A_.slot / 2 - A_.puckR * 0.4;
  if (inSlot && (puck.x < -A_.puckR || puck.x > A_.w + A_.puckR)) {
    const scored = puck.x < 0 ? 'blue' : 'red';
    round.score[scored]++;
    const by = puck.lastHit && round.mallets.get(puck.lastHit);
    const scorer = by && by.team === scored && !by.cpu ? by.id : null;
    if (scorer) round.goals.set(scorer, (round.goals.get(scorer) || 0) + 1);
    round.goalLog.push({ team: scored, by: by && by.team === scored ? by.id : null, own: !!(by && by.team !== scored), at: now });
    puck.vx = puck.vy = 0;
    round.stage = 'goal';
    round.stageUntil = now + A_.celebrate;
    round.ctx.broadcast(room);
    return;
  }
  airWalls(puck, inSlot);
}

// Bounce the puck off the rails (rounded corners), except through a goal slot.
function airWalls(o, inSlot) {
  const A_ = AIR, r = A_.puckR, c = A_.corner, b = A_.wallBounce;
  if (!inSlot) {
    if (o.x < r) { o.x = r; o.vx = Math.abs(o.vx) * b; }
    if (o.x > A_.w - r) { o.x = A_.w - r; o.vx = -Math.abs(o.vx) * b; }
  }
  if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy) * b; }
  if (o.y > A_.h - r) { o.y = A_.h - r; o.vy = -Math.abs(o.vy) * b; }
  const cx = o.x < c ? c : o.x > A_.w - c ? A_.w - c : null, cy = o.y < c ? c : o.y > A_.h - c ? A_.h - c : null;
  if (cx != null && cy != null) {
    const dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy), max = c - r;
    if (d > max) {
      const nx = dx / d, ny = dy / d;
      o.x = cx + nx * max; o.y = cy + ny * max;
      const dot = o.vx * nx + o.vy * ny;
      if (dot > 0) { o.vx -= (1 + b) * dot * nx; o.vy -= (1 + b) * dot * ny; }
    }
  }
}

// The computer mallet: guard the slot, and attack the puck when it's on our side.
function airCpu(round, m) {
  const A_ = AIR, puck = round.puck;
  const home = m.team === 'red' ? 70 : A_.w - 70, theirs = m.team === 'red' ? A_.w + 40 : -40;
  const ourSide = m.team === 'red' ? puck.x < A_.w / 2 : puck.x > A_.w / 2;
  if (ourSide && round.stage === 'play') {
    // Come from behind the puck, through it, toward their slot
    const gx = theirs - puck.x, gy = A_.h / 2 - puck.y, gd = Math.hypot(gx, gy) || 1;
    const behind = Math.hypot(m.x - puck.x, m.y - puck.y) < A_.malletR + A_.puckR + 14;
    m.tx = puck.x - gx / gd * (behind ? -40 : A_.malletR + 6);
    m.ty = puck.y - gy / gd * (behind ? -40 : A_.malletR + 6);
  } else {
    m.tx = home; m.ty = A_.h / 2 + Math.max(-A_.slot / 2, Math.min(A_.slot / 2, puck.y - A_.h / 2));
  }
}

// ---- TO DA HOUSE!: a retro kick return, one returner against everyone else ----
// Everyone gets one turn to catch the kick and run it back while the rest try to tackle them.
// The field is 120 yards long (1 yard = 10 units): end zones from 0–100 and 1100–1200.
const KR = {
  w: 1200, h: 760, goal: [100, 1100], r: 21, // 120 yards long and a wide field, so there's room to juke
  retSpeed: 255, defSpeed: 220, cpuSpeed: 195, accel: 2000,
  spinMs: 520, spinEvery: 2000, burstMs: 800, burstEvery: 900, burstMul: 1.5, // bursts are counted: see krBoosts
  diveMs: 380, diveMul: 1.9, stunMs: 900, broken: 750,
  ready: 2800, flight: 2600, runMax: 16000, down: 2800, tackle: 38, minDefenders: 3,
};

MODES.kickoff = {
  name: 'TO DA HOUSE!',
  howTo: 'WASD to run · Space to spin · Shift to boost (more tacklers, more boosts). Everyone else tackles.',
  seconds: 60,
  setup(room, round) {
    round.order = shuffle(round.players);
    round.turn = -1;
    round.results = []; // { player, yard, td, by }
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.last = Date.now();
    let n = 0;
    round.loop = setInterval(() => {
      if (room.round !== round || room.phase !== 'playing') return clearInterval(round.loop);
      const now = Date.now(), dt = Math.min(0.05, (now - round.last) / 1000);
      round.last = now;
      krStep(room, round, dt, now);
      if (round.ents && ++n % 2 === 0) ctx.tick(room, krSnapshot(round, now));
    }, 1000 / 60);
    krStartTurn(room, round, 0);
  },
  publicData(round) {
    return {
      order: round.order, turn: round.turn, stage: round.stage, stageUntil: round.stageUntil || 0,
      returner: round.returner || null, defenders: round.defenders || [], kick: round.kick || null, boosts: round.boosts ?? 0, boostsMax: round.defenders ? krBoosts(round.defenders.length) : 0,
      results: round.results, field: { w: KR.w, h: KR.h, goal: KR.goal, r: KR.r },
      snap: round.ents ? krSnapshot(round, Date.now()) : null,
    };
  },
  act(round, player, body) {
    const e = round.ents && round.ents.get(player.id);
    if (!e) return { error: 'Not in this play.' };
    if (body.type === 'move') {
      let x = Number(body.x) || 0, y = Number(body.y) || 0;
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      e.in = { x, y };
    } else if (body.type === 'spin') e.wantSpin = true;
    else if (body.type === 'burst') e.wantBurst = true;
    return { ok: true, quiet: true };
  },
  skip(room, round) {
    if (round.stage === 'down') krNextTurn(room, round);
    else krEndPlay(room, round, round.ents && round.ents.get(round.returner) ? krYard(round.ents.get(round.returner).x) : 0, null, 'Whistle!');
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    const add = (id, p) => { if (round.points.has(id)) round.points.set(id, round.points.get(id) + p); };
    const others = Math.max(1, round.order.length - 1);
    for (const r of round.results) {
      // The returner: a touchdown is worth 700, otherwise 5 points a yard
      add(r.player, r.td ? 700 : Math.round(r.yard * 5));
      // The defense: shares the yards they saved, plus a bonus for whoever made the tackle
      for (const id of round.order) if (id !== r.player) add(id, Math.round((100 - r.yard) * 3 / others));
      if (r.by) add(r.by, 100);
    }
  },
};

const krYard = x => Math.max(0, Math.min(100, Math.round((x - KR.goal[0]) / 10)));

// The returner's boosts for the play: one for every two tacklers (3 tacklers → 2, 6 → 3, 9 → 5)
const krBoosts = n => Math.max(2, Math.ceil(n / 2));

function krStartTurn(room, round, i) {
  round.turn = i;
  const ret = round.order[i];
  round.returner = ret;
  const humans = round.order.filter(id => id !== ret && (room.players.get(id) || {}).connections);
  const cpus = [];
  for (let k = humans.length; k < KR.minDefenders; k++) cpus.push('cpu-' + (k + 1));
  round.defenders = humans.concat(cpus);
  round.boosts = krBoosts(round.defenders.length);
  round.ents = new Map();
  const H = KR.h;
  round.ents.set(ret, { id: ret, role: 'ret', x: 60, y: H / 2, vx: 0, vy: 0, fx: 1, fy: 0, in: { x: 0, y: 0 }, spinAt: -1e9, burstAt: -1e9, stunUntil: 0 });
  round.defenders.forEach((id, k) => {
    // The coverage team lines up back near the far end zone
    const y = H * (k + 1) / (round.defenders.length + 1);
    round.ents.set(id, { id, role: 'def', cpu: id.startsWith('cpu'), x: 980 + (k % 2) * 30, y, vx: 0, vy: 0, fx: -1, fy: 0, in: { x: 0, y: 0 }, spinAt: -1e9, burstAt: -1e9, stunUntil: 0 });
  });
  const now = Date.now();
  round.kick = { from: [1000, H / 2], to: [55 + Math.random() * 70, H / 2 + (Math.random() - 0.5) * 320], at: now + KR.ready, flight: KR.flight };
  round.caught = false;
  round.stage = 'ready';
  round.stageUntil = round.kick.at;
  round.deadline = now + KR.ready + KR.flight + KR.runMax;
  round.ctx.broadcast(room);
}

function krNextTurn(room, round) {
  if (round.turn + 1 < round.order.length) krStartTurn(room, round, round.turn + 1);
  else { round.stage = 'done'; clearInterval(round.loop); round.ctx.reveal(room); }
}

function krEndPlay(room, round, yard, by, why) {
  if (round.stage === 'down' || round.stage === 'done') return;
  const td = yard >= 100;
  round.results.push({ player: round.returner, yard, td, by: by && !by.startsWith('cpu') ? by : null, tackler: by, why });
  round.stage = 'down';
  round.stageUntil = Date.now() + KR.down;
  round.deadline = round.stageUntil;
  round.ctx.broadcast(room);
}

function krSnapshot(round, now) {
  const r1 = v => Math.round(v);
  const flags = e => (now - e.spinAt < KR.spinMs ? 1 : 0) | (now - e.burstAt < (e.role === 'ret' ? KR.burstMs : KR.diveMs) ? 2 : 0) | (now < e.stunUntil ? 4 : 0);
  let ball;
  const k = round.kick, ret = round.ents.get(round.returner);
  if (round.caught && ret) ball = [r1(ret.x + ret.fx * 10), r1(ret.y + ret.fy * 10), 0, 1];
  else if (k) {
    const t = Math.max(0, Math.min(1, (now - k.at) / k.flight));
    ball = [r1(k.from[0] + (k.to[0] - k.from[0]) * t), r1(k.from[1] + (k.to[1] - k.from[1]) * t), r1(Math.sin(t * Math.PI) * 160), 0];
  }
  return { t: now, s: [...round.ents.values()].map(e => [e.id, r1(e.x), r1(e.y), Math.round(e.fx * 100) / 100, Math.round(e.fy * 100) / 100, flags(e)]), b: ball };
}

function krStep(room, round, dt, now) {
  if (!round.ents) return;
  if (round.stage === 'ready' && now >= round.stageUntil) { round.stage = 'kick'; round.ctx.broadcast(room); }
  if (round.stage === 'down') { if (now >= round.stageUntil) krNextTurn(room, round); return; }
  if (round.stage !== 'kick' && round.stage !== 'run') return;
  const ret = round.ents.get(round.returner);
  const ents = [...round.ents.values()];
  for (const e of ents) {
    if (e.cpu) krCpu(round, e, ret, now);
    const stunned = now < e.stunUntil;
    // The coverage team is held at their line until the ball is caught: the returner gets a head start
    const held = e.role === 'def' && !round.caught;
    const inp = stunned || held ? { x: 0, y: 0 } : e.in;
    if (inp.x || inp.y) { const m = Math.hypot(inp.x, inp.y); e.fx = inp.x / m; e.fy = inp.y / m; }
    // Moves: the returner spins and bursts; tacklers dive
    if (e.wantSpin && !stunned && !held) {
      if (e.role === 'ret' && now - e.spinAt > KR.spinEvery) e.spinAt = now;
      if (e.role === 'def' && now - e.burstAt > 1500) { e.burstAt = now; e.vx = e.fx * KR.defSpeed * KR.diveMul; e.vy = e.fy * KR.defSpeed * KR.diveMul; }
    }
    if (e.wantBurst && e.role === 'ret' && round.caught && round.boosts > 0 && now - e.burstAt > KR.burstEvery) { e.burstAt = now; round.boosts--; round.ctx.broadcast(room); }
    e.wantSpin = e.wantBurst = false;
    const diving = e.role === 'def' && now - e.burstAt < KR.diveMs;
    if (diving) {
      if (now - e.burstAt + dt * 1000 >= KR.diveMs) e.stunUntil = now + 450; // you hit the turf after a dive
    } else {
      let max = e.role === 'ret' ? KR.retSpeed : e.cpu ? KR.cpuSpeed : KR.defSpeed;
      if (e.role === 'ret' && now - e.burstAt < KR.burstMs) max *= KR.burstMul;
      if (e.role === 'ret' && now - e.spinAt < KR.spinMs) max *= 0.85;
      // Grippy turf: steer toward the direction you're pressing
      const tx = inp.x * max, ty = inp.y * max, k = Math.min(1, (KR.accel / max) * dt);
      e.vx += (tx - e.vx) * k; e.vy += (ty - e.vy) * k;
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
    e.x = Math.max(KR.r, Math.min(KR.w - KR.r, e.x));
    e.y = Math.max(KR.r, Math.min(KR.h - KR.r, e.y));
  }
  // Tacklers don't stack on top of each other
  const defs = ents.filter(e => e.role === 'def');
  for (let i = 0; i < defs.length; i++) for (let j = i + 1; j < defs.length; j++) {
    const a = defs[i], b = defs[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = KR.r * 2;
    if (d < min) { const p = (min - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; }
  }
  if (!ret) return;

  // The catch
  if (!round.caught) {
    const k = round.kick, t = (now - k.at) / k.flight;
    if (t >= 0.85 && Math.hypot(ret.x - k.to[0], ret.y - k.to[1]) < (t >= 1 ? 26 : 34)) {
      round.caught = true; round.stage = 'run'; round.runStart = now;
      round.deadline = now + KR.runMax;
      round.ctx.broadcast(room);
    } else if (t >= 1 && now - k.at - k.flight > 3500) {
      return krEndPlay(room, round, 0, null, 'Never picked it up');
    }
  }
  // Tackles (a defender can't bring you down before you catch it either: that's fair-catch rules for a party)
  if (round.stage === 'run') {
    for (const d of defs) {
      if (now < d.stunUntil && now - d.burstAt >= KR.diveMs) continue;
      const reach = KR.tackle + (now - d.burstAt < KR.diveMs ? 8 : 0);
      if (Math.hypot(d.x - ret.x, d.y - ret.y) > reach) continue;
      if (now - ret.spinAt < KR.spinMs || now - (ret.brokeAt || 0) < 250) {
        // Spun right out of it: the tackler goes flying
        d.stunUntil = now + KR.stunMs; ret.brokeAt = now;
        const dx = d.x - ret.x, dy = d.y - ret.y, dd = Math.hypot(dx, dy) || 1;
        d.vx = dx / dd * 260; d.vy = dy / dd * 260;
        round.brokenTackles = (round.brokenTackles || 0) + 1;
        continue;
      }
      return krEndPlay(room, round, krYard(ret.x), d.id, 'Tackled');
    }
    if (ret.x >= KR.goal[1]) return krEndPlay(room, round, 100, null, 'Touchdown');
    if (now - round.runStart > KR.runMax) return krEndPlay(room, round, krYard(ret.x), null, 'Time');
  }
}

// Computer tacklers: run at where the returner is going to be, and dive when close.
function krCpu(round, e, ret, now) {
  if (!ret) return;
  const lead = round.caught ? 0.35 : 0;
  const tx = (round.caught ? ret.x + ret.vx * lead : round.kick.to[0] + 120), ty = round.caught ? ret.y + ret.vy * lead : round.kick.to[1];
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  e.in = { x: dx / d, y: dy / d };
  if (round.caught && d < 60 && Math.random() < 0.04) e.wantSpin = true;
}

// ---- Pitch Finder: hear a note, then find it on the meter ----
const PITCH = { count: 3, shh: 1600, tone: 5000, answer: 16000, show: 6500, lo: 100, hi: 1000, max: [330, 330, 340],
  // It gets harder note by note: a short clean note, then a quick blip on a different-sounding instrument,
  // then a note followed by three decoys you have to block out
  notes: [
    { kind: 'pure', tone: 2200, label: 'Note 1' },
    { kind: 'buzz', tone: 850, label: 'Quick note' },
    { kind: 'pure', tone: 1300, decoys: 3, label: 'Decoys!' },
  ],
  decoyGap: 650, decoyMs: 420 };
const pitchListenMs = n => n.tone + (n.decoys ? PITCH.decoyGap + n.decoys * (PITCH.decoyMs + 160) : 0);

MODES.pitch = {
  name: 'Pitch Finder',
  howTo: 'Listen, then match the note. Answer well and fast for a ⚡ speed bonus.',
  seconds: 30,
  setup(room, round) {
    // Somewhere between about D3 and G5, never two too close together
    round.pitches = [];
    while (round.pitches.length < PITCH.count) {
      const hz = Math.round(140 * Math.pow(780 / 140, rnd()) * 10) / 10;
      if (round.pitches.every(p => Math.abs(12 * Math.log2(p / hz)) > 3)) round.pitches.push(hz);
    }
    // Decoys: a few semitones either side of the real note (close enough to muddle your memory)
    round.decoys = PITCH.notes.map((n, i) => Array.from({ length: n.decoys || 0 }, () => {
      const st = (2 + rnd() * 5) * (rnd() < 0.5 ? -1 : 1);
      return Math.round(Math.min(900, Math.max(115, round.pitches[i] * Math.pow(2, st / 12))) * 10) / 10;
    }));
    round.guesses = new Map(); // playerId → [hz or null] ×3
    round.shown = [];
    round.q = -1;
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    pitchStart(room, round, 0);
  },
  publicData(round) {
    const q = round.q;
    return {
      stage: round.stage, q, count: PITCH.count, lo: PITCH.lo, hi: PITCH.hi,
      toneAt: round.toneAt || 0, toneMs: q >= 0 ? PITCH.notes[q].tone : 0, answerUntil: round.answerUntil || 0,
      kind: q >= 0 ? PITCH.notes[q].kind : 'pure', decoys: q >= 0 && round.stage === 'listen' ? round.decoys[q] : [],
      decoyGap: PITCH.decoyGap, decoyMs: PITCH.decoyMs, labels: PITCH.notes.map(n => n.label),
      tone: q >= 0 && round.stage !== 'show' ? hideWord(String(round.pitches[q])) : null,
      locked: q >= 0 ? [...round.guesses].filter(([, g]) => g[q] != null).map(([id]) => id) : [],
      results: round.shown.slice(),
    };
  },
  act(round, player, body, room) {
    const i = Number(body.pitch);
    if (round.stage !== 'answer' || i !== round.q) return { error: 'Not taking answers right now.' };
    const hz = Number(body.hz);
    if (!(hz >= PITCH.lo && hz <= PITCH.hi)) return { error: 'Out of range.' };
    const list = round.guesses.get(player.id) || [null, null, null];
    list[i] = Math.round(hz * 10) / 10;
    round.guesses.set(player.id, list);
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && (round.guesses.get(id) || [])[i] == null; });
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 1200), () => pitchEnd(room, round, i));
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'listen') pitchAnswer(room, round, round.q);
    else if (round.stage === 'answer') pitchEnd(room, round, round.q);
    else if (round.stage === 'show') pitchNext(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    round.shown.forEach(res => { for (const [id, g] of Object.entries(res.guesses)) if (round.points.has(id)) round.points.set(id, round.points.get(id) + g.points); });
  },
};

// Points for a guess: full marks within 15 cents (a sixth of a semitone), nothing past 3½ semitones off.
function pitchPoints(target, guess, max) {
  const off = Math.abs(12 * Math.log2(guess / target));
  return Math.round(max * Math.pow(Math.max(0, 1 - Math.max(0, off - 0.15) / 3.35), 1.5));
}

function pitchStart(room, round, i) {
  round.q = i;
  round.stage = 'listen';
  round.toneAt = Date.now() + PITCH.shh;
  const ms = pitchListenMs(PITCH.notes[i]);
  round.deadline = round.toneAt + ms;
  round.ctx.setTimer(room, PITCH.shh + ms + 300, () => pitchAnswer(room, round, i));
  round.ctx.broadcast(room);
}

function pitchAnswer(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'listen') return;
  round.stage = 'answer';
  round.answerUntil = round.deadline = Date.now() + PITCH.answer;
  round.ctx.setTimer(room, PITCH.answer, () => pitchEnd(room, round, i));
  round.ctx.broadcast(room);
}

function pitchEnd(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'answer') return;
  const hz = round.pitches[i], guesses = {};
  for (const [id, g] of round.guesses) {
    if (g[i] == null || !round.players.includes(id)) continue;
    guesses[id] = { hz: g[i], off: Math.round(1200 * Math.log2(g[i] / hz)), points: pitchPoints(hz, g[i], PITCH.max[i]) };
  }
  round.shown[i] = { hz, guesses };
  round.stage = 'show';
  round.deadline = Date.now() + PITCH.show;
  round.ctx.setTimer(room, PITCH.show, () => pitchNext(room, round));
  round.ctx.broadcast(room);
}

function pitchNext(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.q + 1 < PITCH.count) pitchStart(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- Ballpark: guess the number, closest wins ----
const BALL = { rounds: 4, leadIn: 800, answer: 25, show: 12, max: 260, closest: 40, money: 100 }; // money: bonus for landing within 1%
if (process.env.BALL_SHOW) BALL.show = Number(process.env.BALL_SHOW); // longer reveals, for checking the animation in tests

MODES.ballpark = {
  name: 'Ballpark',
  howTo: 'Guess the number. The closer you are, the more points. Answer well and fast for a ⚡ speed bonus.',
  seconds: 60,
  setup(room, round) {
    room.usedBallpark = room.usedBallpark || new Set();
    round.questions = Seen.pick('ballpark', BALLPARK, q => q.id, BALL.rounds, room.usedBallpark);
    round.guesses = new Map(); // playerId → [number or null] per question
    round.shown = [];
    round.q = -1;
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    ballStart(room, round, 0);
  },
  publicData(round) {
    const q = round.q, Q = q >= 0 ? round.questions[q] : null;
    return {
      stage: round.stage, q, count: round.questions.length, qStart: round.qStart || 0,
      prompt: Q ? { text: Q.text, unit: Q.unit, money: !!Q.money } : null,
      locked: q >= 0 ? [...round.guesses].filter(([, g]) => g[q] != null).map(([id]) => id) : [],
      results: round.shown.slice(),
    };
  },
  act(round, player, body, room) {
    const i = Number(body.q);
    if (round.stage !== 'answer' || i !== round.q) return { error: 'Not taking guesses right now.' };
    const n = Number(body.value);
    if (!(n > 0 && n < 1e16)) return { error: 'Type a number bigger than zero.' };
    const list = round.guesses.get(player.id) || [];
    list[i] = n;
    round.guesses.set(player.id, list);
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && (round.guesses.get(id) || [])[i] == null; });
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 1200), () => ballEnd(room, round, i));
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'answer') ballEnd(room, round, round.q);
    else if (round.stage === 'show') ballNext(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    for (const res of round.shown) for (const [id, g] of Object.entries(res.guesses)) if (round.points.has(id)) round.points.set(id, round.points.get(id) + g.points);
  },
};

function ballStart(room, round, i) {
  round.q = i;
  round.stage = 'answer';
  round.qStart = Date.now() + BALL.leadIn;
  round.deadline = round.qStart + BALL.answer * 1000;
  round.ctx.setTimer(room, BALL.leadIn + BALL.answer * 1000, () => ballEnd(room, round, i));
  round.ctx.broadcast(room);
}

// Closeness is measured by ratio, so guessing 2 billion when it's 3 billion
// counts the same as guessing 200 when it's 300.
function ballEnd(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'answer') return;
  const Q = round.questions[i], guesses = {};
  const off = v => Math.abs(Math.log10(v / Q.answer));
  let best = Infinity;
  for (const [id, g] of round.guesses) if (g[i] != null && round.players.includes(id)) best = Math.min(best, off(g[i]));
  for (const [id, g] of round.guesses) {
    if (g[i] == null || !round.players.includes(id)) continue;
    const o = off(g[i]), win = o - best < 1e-9;
    // Points follow how close you were (exact = 260, 10× off = 0), plus a small bonus for the closest,
    // so two guesses that are nearly the same get nearly the same points.
    const money = o <= 0.0043; // within 1%: on the money
    guesses[id] = { value: g[i], win, money, points: Math.round(BALL.max * Math.max(0, 1 - o)) + (win ? BALL.closest : 0) + (money ? BALL.money : 0) };
  }
  round.shown[i] = { text: Q.text, unit: Q.unit, money: !!Q.money, answer: Q.answer, asOf: Q.asOf || null, source: Q.source, link: Q.link || null, guesses };
  round.stage = 'show';
  // Everyone bats at once in the 3D reveal; a little longer with more players for the results to read
  const showMs = Math.min(Math.max(30, BALL.show), BALL.show - 1 + 0.4 * Object.keys(guesses).length) * 1000;
  round.deadline = Date.now() + showMs;
  round.ctx.setTimer(room, showMs, () => ballNext(room, round));
  round.ctx.broadcast(room);
}

function ballNext(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.q + 1 < round.questions.length) ballStart(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- On The Dot: watch a light stay on, then hold to match how long it was ----
// Five rounds. A light comes on for a while (no clock, no numbers) and goes off; then everyone holds
// a button for what feels like the same time. Closest to the real length scores the most.
const DOT = { rounds: 5, leadIn: 1500, gap: 900, hold: 14, show: 7, max: 220, bonus: 40 };
// Each round's length: short ones first, longer and harder later
// One light from each band, short to long, then shuffled so there's no rhythm to catch: never three in a
// row going the same way, and back to back they're at least 0.6 s apart. The wait before each light varies too.
const DOT_RANGES = [[0.7, 1.6], [1.6, 2.8], [2.8, 4.2], [4.2, 5.8], [5.8, 8.0]];
function dotDurations() {
  const base = DOT_RANGES.map(([a, b]) => Math.round((a + rnd() * (b - a)) * 100) / 100);
  for (let tries = 0; ; tries++) {
    const d = shuffle(base);
    const steady = d.some((x, i) => i >= 2 && Math.sign(d[i - 1] - d[i - 2]) === Math.sign(x - d[i - 1]));
    const close = d.some((x, i) => i && Math.abs(x - d[i - 1]) < 0.6);
    if ((!steady && !close) || tries > 200) return d;
  }
}
const DOT_QUIPS = [
  [0.02, 'Right on the dot.'], [0.05, 'Basically a metronome.'], [0.1, 'Tight. Very tight.'], [0.18, 'Close enough to brag about.'],
  [0.3, 'In the neighbourhood.'], [0.5, 'Your inner clock needs a battery.'], [Infinity, 'Were you even watching?'],
];
function dotPoints(target, ms) {
  const err = Math.abs(ms / 1000 - target) / target;
  return { err, points: Math.round(DOT.max * Math.pow(Math.max(0, 1 - err / 0.6), 1.6)) + (err <= 0.03 ? DOT.bonus : 0) };
}

MODES.clock = {
  name: 'On The Dot',
  howTo: 'Watch how long the light stays on. Then hold the button for the same time.',
  seconds: 60,
  setup(room, round) {
    round.durs = dotDurations();
    round.leads = round.durs.map(() => 900 + rndInt(2100)); // how long before each light comes on
    round.holds = new Map(); // playerId → [ms or null] per round
    round.shown = [];
    round.q = -1;
  },
  begin(room, round, ctx) { round.ctx = ctx; dotStart(room, round, 0); },
  publicData(round) {
    const q = round.q;
    return {
      stage: round.stage, q, count: round.durs.length,
      // While the light is on, the client is told when it starts; its length only once it's over
      // The light's length goes out lightly scrambled (like Pitch Finder's note) so every screen can switch
      // it off at the same moment without the number sitting in plain sight
      onAt: round.onAt || 0, span: q >= 0 ? hideWord(String(round.durs[q])) : null, holdUntil: round.holdUntil || 0,
      locked: q >= 0 ? [...round.holds].filter(([, h]) => h[q] != null).map(([id]) => id) : [],
      results: round.shown.slice(),
    };
  },
  act(round, player, body, room) {
    const i = Number(body.r), ms = Number(body.ms);
    if (round.stage !== 'hold' || i !== round.q) return { error: 'Not now: wait for the light.' };
    if (!(ms >= 50 && ms <= 30000)) return { error: 'Hold it a bit longer.' };
    const list = round.holds.get(player.id) || [];
    if (list[i] != null) return { error: 'One try per round.' };
    list[i] = Math.round(ms);
    round.holds.set(player.id, list);
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && (round.holds.get(id) || [])[i] == null; });
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 700), () => dotEnd(room, round, i));
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'watch') dotHold(room, round, round.q);
    else if (round.stage === 'hold') dotEnd(room, round, round.q);
    else if (round.stage === 'show') dotNext(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    for (const res of round.shown) for (const [id, g] of Object.entries(res.holds)) if (round.points.has(id)) round.points.set(id, round.points.get(id) + g.points);
  },
};

function dotStart(room, round, i) {
  round.q = i;
  round.stage = 'watch';
  round.onAt = Date.now() + (round.leads ? round.leads[i] : DOT.leadIn);
  round.offAt = round.onAt + round.durs[i] * 1000;
  round.deadline = round.offAt;
  round.ctx.setTimer(room, round.offAt - Date.now() + DOT.gap, () => dotHold(room, round, i));
  round.ctx.broadcast(room);
}
function dotHold(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'watch') return;
  round.stage = 'hold';
  round.holdUntil = round.deadline = Date.now() + DOT.hold * 1000 + round.durs[i] * 1000;
  round.ctx.setTimer(room, round.holdUntil - Date.now(), () => dotEnd(room, round, i));
  round.ctx.broadcast(room);
}
function dotEnd(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'hold') return;
  const target = round.durs[i], holds = {};
  for (const [id, h] of round.holds) {
    if (h[i] == null || !round.players.includes(id)) continue;
    const { err, points } = dotPoints(target, h[i]);
    holds[id] = { ms: h[i], err: Math.round(err * 1000) / 1000, points, quip: DOT_QUIPS.find(([e]) => err <= e)[1] };
  }
  const best = Math.min(Infinity, ...Object.values(holds).map(h => h.err));
  for (const h of Object.values(holds)) h.best = h.err === best;
  round.shown[i] = { target, holds };
  round.stage = 'show';
  round.deadline = Date.now() + DOT.show * 1000;
  round.ctx.setTimer(room, DOT.show * 1000, () => dotNext(room, round));
  round.ctx.broadcast(room);
}
function dotNext(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.q + 1 < round.durs.length) dotStart(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- Going Once: guess what a real car sold for at auction ----
// Five lots. Each is a real sale (photo, year, model, auction house); everyone bids what they think it
// went for. Closeness is a ratio, like Ballpark; within 2% is "on the money".
const GAV = { rounds: 5, leadIn: 900, answer: 25, show: 9, max: 240, closest: 40, money: 80, lo: 10000, hi: 500000000, everyday: 2, items: 2 };
MODES.gavel = {
  name: 'Going Once',
  howTo: 'Guess the price: a new car, a legend sold at auction, or something wild like a painting or a dinosaur. Closer scores more. Answer well and fast for a ⚡ speed bonus.',
  seconds: 60,
  setup(room, round) {
    room.usedCars = room.usedCars || new Set();
    // Mostly everyday cars (what a new one costs), plus a couple of record-breaking auction legends
    // Skip cars this room has had, and cars any room on this server showed lately (a new room after a
    // show used to start fresh, so the same car could come up two games running)
    const pick = (list, n) => {
      const kind = list === NEW_CARS ? 'cars-new' : list === LOTS ? 'lots' : 'cars-legend', recent = Seen.recent(kind, list.length);
      let c = list.filter(x => !room.usedCars.has(x.id) && !recent.has(x.id));
      if (c.length < n) c = list.filter(x => !room.usedCars.has(x.id));
      if (c.length < n) { list.forEach(x => room.usedCars.delete(x.id)); c = list; }
      const out = shuffle(c.slice()).slice(0, n);
      Seen.mark(kind, out.map(x => x.id), list.length);
      return out;
    };
    // Cars still lead (two everyday, a legend or so), with a couple of famous non-car lots mixed in:
    // a painting, a dinosaur, a stamp, a jewel...
    const items = pick(LOTS, Math.min(LOTS.length, GAV.items));
    const everyday = pick(NEW_CARS, Math.min(NEW_CARS.length, CARS.length ? GAV.everyday : GAV.rounds - items.length));
    round.lots = shuffle(everyday.concat(items, pick(CARS, GAV.rounds - everyday.length - items.length)));
    round.lots.forEach(c => room.usedCars.add(c.id));
    round.bids = new Map(); // playerId → [dollars or null] per lot
    round.shown = [];
    round.q = -1;
  },
  begin(room, round, ctx) { round.ctx = ctx; gavStart(room, round, 0); },
  publicData(round) {
    const q = round.q, c = q >= 0 ? round.lots[q] : null;
    return {
      stage: round.stage, q, count: round.lots.length, qStart: round.qStart || 0, lo: GAV.lo, hi: GAV.hi,
      lot: c ? { id: c.id, kind: c.kind || 'auction', type: c.type, name: c.name, year: c.year, sold: c.sold, auction: c.auction, where: c.where, credit: c.credit } : null,
      locked: q >= 0 ? [...round.bids].filter(([, b]) => b[q] != null).map(([id]) => id) : [],
      results: round.shown.slice(),
    };
  },
  act(round, player, body, room) {
    const i = Number(body.q), v = Number(body.value);
    if (round.stage !== 'bid' || i !== round.q) return { error: 'Bidding is closed.' };
    if (!(v >= 1000 && v <= 1e10)) return { error: 'Bid a real amount.' };
    const list = round.bids.get(player.id) || [];
    list[i] = Math.round(v);
    round.bids.set(player.id, list);
    const waiting = round.players.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && (round.bids.get(id) || [])[i] == null; });
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 900), () => gavEnd(room, round, i));
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'bid') gavEnd(room, round, round.q);
    else if (round.stage === 'show') gavNext(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    for (const res of round.shown) for (const [id, b] of Object.entries(res.bids)) if (round.points.has(id)) round.points.set(id, round.points.get(id) + b.points);
  },
};
function gavStart(room, round, i) {
  round.q = i;
  round.stage = 'bid';
  round.qStart = Date.now() + GAV.leadIn;
  round.deadline = round.qStart + GAV.answer * 1000;
  round.ctx.setTimer(room, GAV.leadIn + GAV.answer * 1000, () => gavEnd(room, round, i));
  round.ctx.broadcast(room);
}
function gavEnd(room, round, i) {
  if (room.round !== round || round.q !== i || round.stage !== 'bid') return;
  const c = round.lots[i], bids = {};
  const off = v => Math.abs(Math.log10(v / c.price));
  let best = Infinity;
  for (const [id, b] of round.bids) if (b[i] != null && round.players.includes(id)) best = Math.min(best, off(b[i]));
  for (const [id, b] of round.bids) {
    if (b[i] == null || !round.players.includes(id)) continue;
    const o = off(b[i]), win = o - best < 1e-9, money = o <= 0.0086; // within 2%
    // Full marks for the exact price, nothing at 5× off either way
    bids[id] = { value: b[i], pct: Math.round((b[i] / c.price - 1) * 1000) / 10, win, money, points: Math.round(GAV.max * Math.max(0, 1 - o / 0.7)) + (win ? GAV.closest : 0) + (money ? GAV.money : 0) };
  }
  round.shown[i] = { id: c.id, kind: c.kind || 'auction', name: c.name, year: c.year, price: c.price, sold: c.sold, auction: c.auction, bids };
  round.stage = 'show';
  round.deadline = Date.now() + GAV.show * 1000;
  round.ctx.setTimer(room, GAV.show * 1000, () => gavNext(room, round));
  round.ctx.broadcast(room);
}
function gavNext(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.q + 1 < round.lots.length) gavStart(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- Who Am I? ----
// Everyone gets a secret card from the same category and can see everyone's card but their own. All you
// know is the category: there's no list of who it could be. Ask yes/no questions to work out who you are: quick questions the game
// answers from each card's facts, or your own questions that pop up for the others to answer. First to
// guess right scores most. In a daily, it's just you: fewer questions, more points.
let WHO = []; try { WHO = require('./who-data').CATEGORIES; } catch { WHO = []; }
// With friends (out loud) the cards come from the long lists; solo keeps the tagged ones the game can answer for
let WHO_VERBAL = []; try { WHO_VERBAL = require('./who-verbal').VERBAL; } catch { WHO_VERBAL = []; }

const GENIE = require('./genie-data');
const WHOC = { time: 180, soloTime: 180, leadIn: 1500, show: 9, askGap: 1800, lock: 5000, askOpen: 12000,
  places: [1000, 750, 550, 400, 300, 220, 160, 120, 90, 60, 40, 20], solo: { max: 1000, free: 5, perQ: 50, wrong: 100, floor: 150 } };
MODES.who = {
  name: 'Who Am I?',
  ownEnd: true,
  howTo: "Everyone can see who you are but you. Ask yes/no questions, then guess who's on your head.",
  seconds: 180,
  setup(room, round) {
    room.usedWhoCats = room.usedWhoCats || new Set();
    const pool = !room.solo && WHO_VERBAL.length ? WHO_VERBAL : WHO;
    const cat = Seen.pick(room.solo ? 'whocat-solo' : 'whocat', pool, c => c.id, 1, room.usedWhoCats)[0];
    round.cat = cat;
    round.cards = new Map();   // playerId → their card's name
    round.done = new Map();    // playerId → { place, at, questions, wrong }
    round.asked = new Map();   // playerId → number of questions asked
    round.wrong = new Map();   // playerId → wrong guesses
    round.lockUntil = new Map();
    round.lastAsk = new Map();
    round.feed = [];           // what everyone asked and what the answer was, newest last
    round.asks = new Map();    // open questions players asked each other
    round.nextAsk = 1;
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    // Each player gets a different card from the category
    // (names dealt lately go to the bottom of the deck)
    const names = round.cat.cards.map(c => c.name), recent = Seen.recent('who:' + round.cat.id, names.length);
    const deck = shuffle(names.filter(n => !recent.has(n))).concat(shuffle(names.filter(n => recent.has(n))));
    round.players.forEach((id, k) => round.cards.set(id, deck[k % deck.length]));
    Seen.mark('who:' + round.cat.id, [...round.cards.values()], names.length);
    round.solo = !!room.solo;
    round.stage = 'play';
    round.startAt = Date.now() + WHOC.leadIn;
    // With friends it's played out loud, one turn at a time: on your turn you ask the table a yes/no
    // question (by voice), then either guess (that ends your turn, right or wrong) or press End turn.
    if (!round.solo) {
      round.turnOrder = shuffle(round.players.slice());
      round.turnIdx = 0; round.turnNo = 1; round.turnAt = round.startAt;
      round.turns = new Map(); // playerId → turns taken
    }
    // No clock: play until everyone has guessed (the host can still move on). A quiet half-hour backstop
    // only so a forgotten room doesn't sit open forever.
    round.deadline = 0;
    ctx.setTimer(room, WHOC.leadIn + 30 * 60 * 1000, () => whoEnd(room, round));
    ctx.broadcast(room);
  },
  publicData(round) {
    const shown = round.stage === 'show' || round.stage === 'done';
    return {
      stage: round.stage, startAt: round.startAt || 0, solo: round.solo,
      category: round.cat ? { id: round.cat.id, name: round.cat.name, emoji: round.cat.emoji, questions: round.cat.questions } : null,
      feed: round.feed.slice(-40),
      asks: [...round.asks.values()].filter(a => !a.closed).map(a => ({ id: a.id, from: a.from, text: a.text, answered: [...a.answers.keys()] })),
      done: Object.fromEntries([...round.done].map(([id, d]) => [id, { place: d.place, questions: d.questions, wrong: d.wrong, card: round.cards.get(id) }])),
      asked: Object.fromEntries(round.asked),
      locked: Object.fromEntries([...round.lockUntil].filter(([, t]) => t > Date.now())),
      cards: shown ? Object.fromEntries(round.cards) : null,
      turn: round.turnOrder && round.stage === 'play' ? round.turnOrder[round.turnIdx] : null,
      turnNo: round.turnNo || 0, turnAt: round.turnAt || 0, turnOrder: round.turnOrder || null,
      turns: round.turns ? Object.fromEntries(round.turns) : {},
    };
  },
  act(round, player, body, room) {
    const id = player.id, now = Date.now();
    // Everyone's card but your own (yours once you've guessed it), sent only to you
    if (body.type === 'view') {
      const cards = {};
      for (const [pid, c] of round.cards) if (pid !== id || round.done.has(pid) || round.stage !== 'play') cards[pid] = c;
      return { ok: true, quiet: true, cards };
    }
    if (body.type === 'answer') { // answering someone else's question about themselves
      const a = round.asks.get(Number(body.ask));
      if (!a || a.closed || a.from === id) return { ok: true, quiet: true };
      const v = ['yes', 'no', 'kinda'].includes(body.value) ? body.value : 'kinda';
      a.answers.set(id, v);
      const others = round.players.filter(p => p !== a.from && (room.players.get(p) || {}).connections > 0);
      if (others.every(p => a.answers.has(p))) whoCloseAsk(room, round, a);
      return { ok: true };
    }
    if (round.stage !== 'play' || now < round.startAt) return { error: 'Not yet.' };
    // End the turn: the player whose turn it is, or the host (someone went quiet or left)
    if (body.type === 'endTurn') {
      if (!round.turnOrder) return { error: 'No turns in this game.' };
      const cur = round.turnOrder[round.turnIdx];
      if (id !== cur && id !== room.hostId) return { error: "It's not your turn." };
      if (body.turnNo != null && Number(body.turnNo) !== round.turnNo) return { ok: true, quiet: true }; // (a double tap)
      whoNextTurn(room, round);
      return { ok: true };
    }
    if (round.done.has(id)) return { error: 'You already got it!' };
    if (body.type === 'ask') {
      if (round.turnOrder && round.turnOrder[round.turnIdx] !== id) return { error: 'Wait for your turn to ask.' };
      if (now - (round.lastAsk.get(id) || 0) < WHOC.askGap) return { error: 'One question at a time.' };
      const mine = round.cat.cards.find(c => c.name === round.cards.get(id));
      if (body.key) { // a quick question: the game answers it from the card
        const q = round.cat.questions.find(x => x.key === body.key);
        if (!q) return { error: 'Unknown question.' };
        const yes = mine.tags.includes(q.key);
        round.lastAsk.set(id, now);
        round.asked.set(id, (round.asked.get(id) || 0) + 1);
        round.feed.push({ at: now, who: id, q: q.text, key: q.key, a: yes ? 'yes' : 'no', kind: 'quick' });
        return { ok: true, answer: yes ? 'yes' : 'no' };
      }
      // Your own question: everyone else answers it
      const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      if (text.length < 3) return { error: 'Type a question.' };
      const others = round.players.filter(p => p !== id && (room.players.get(p) || {}).connections > 0);
      if (!others.length) return { error: 'Nobody else is here to answer. Use the quick questions.' };
      round.lastAsk.set(id, now);
      round.asked.set(id, (round.asked.get(id) || 0) + 1);
      const a = { id: round.nextAsk++, from: id, text: text.endsWith('?') ? text : text + '?', answers: new Map(), closed: false, at: now };
      round.asks.set(a.id, a);
      // (its own timer: the room's one timer is the round clock)
      setTimeout(() => { enterRoom(room); whoCloseAsk(room, round, a); }, WHOC.askOpen);
      return { ok: true, ask: a.id };
    }
    if (body.type === 'guess') {
      const turns = !!round.turnOrder;
      if (turns && round.turnOrder[round.turnIdx] !== id) return { error: "Wait for your turn to guess." };
      if (turns && round.turnBusy) return { ok: true, quiet: true };
      if (!turns && (round.lockUntil.get(id) || 0) > now) return { error: 'Wait a moment before guessing again.' };
      const name = whoMatch(round, body.name);
      if (!name) return { error: `That's not one of our ${round.cat.name.toLowerCase()}. Check the spelling, or try another.` };
      const right = name === round.cards.get(id);
      round.feed.push({ at: now, who: id, guess: name, right, kind: 'guess' });
      if (!right) {
        round.wrong.set(id, (round.wrong.get(id) || 0) + 1);
        if (turns) { round.turnBusy = true; round.ctx.setTimer(room, 1800, () => { if (round.turnOrder[round.turnIdx] === id) whoNextTurn(room, round); }); return { ok: true, right: false }; } // (a moment to see the ❌, then the next turn)
        round.lockUntil.set(id, now + WHOC.lock);
        return { ok: true, right: false };
      }
      round.done.set(id, { place: round.done.size + 1, at: now, questions: turns ? (round.turns.get(id) || 0) + 1 : round.asked.get(id) || 0, wrong: round.wrong.get(id) || 0 });
      const left = round.players.filter(p => !round.done.has(p) && (room.players.get(p) || {}).connections > 0);
      if (!left.length) round.ctx.setTimer(room, round.solo ? 2800 : 1800, () => whoEnd(room, round)); // (time to see the card come down)
      else if (turns) round.turnBusy = true, round.ctx.setTimer(room, 2200, () => { if (round.turnOrder[round.turnIdx] === id) whoNextTurn(room, round); });
      return { ok: true, right: true, place: round.done.size };
    }
    return { error: 'Unknown move.' };
  },
  skip(room, round) {
    if (round.stage === 'play') whoEnd(room, round);
    else if (round.stage === 'show') { round.stage = 'done'; round.ctx.reveal(room); }
  },
  score(round) {
    for (const id of round.players) {
      const d = round.done.get(id);
      let pts = 0;
      if (d && round.solo) { const S = WHOC.solo; pts = Math.max(S.floor, S.max - S.perQ * Math.max(0, d.questions - S.free) - S.wrong * d.wrong); }
      else if (d) pts = WHOC.places[d.place - 1] || 10;
      round.points.set(id, pts);
    }
  },
};
// ---- The Genie (daily only): think of someone; the genie asks yes/no questions and guesses ----
// Stump it for the most points; otherwise the longer it took, the more you score.
const GEN = { secs: 600, leadIn: 1200, stump: 1000, perQ: 35, perWrong: 120, cap: 850, floor: 100 };
MODES.genie = {
  name: 'The Genie',
  ownEnd: true,
  howTo: 'Think of anyone: a character from a game, cartoon or film, or a famous real person. Answer the genie\'s questions honestly. Stump it to win big.',
  seconds: GEN.secs,
  setup(room, round) {
    round.g = { answers: [], rejected: [], stage: 'ask', named: null, known: null, history: [] };
    genieNext(round);
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    round.startAt = Date.now() + GEN.leadIn;
    round.deadline = round.startAt + GEN.secs * 1000;
    ctx.setTimer(room, GEN.leadIn + GEN.secs * 1000, () => genieEnd(room, round));
    ctx.broadcast(room);
  },
  publicData(round) {
    const g = round.g;
    return { solo: true, stage: g.stage, startAt: round.startAt || 0, q: g.q ? g.q.text : null, n: g.answers.length,
      guess: g.guess || null, conf: Math.round((g.conf || 0) * 100), wrong: g.rejected.length, rejected: g.rejected,
      history: g.history.slice(-40), named: g.named, known: g.known };
  },
  act(round, player, body, room) {
    const g = round.g;
    if (Date.now() < (round.startAt || 0)) return { error: 'Not yet.' };
    if (body.type === 'answer' && g.stage === 'ask') {
      const a = GENIE.ANSWERS.includes(body.value) ? body.value : null;
      if (!a || !g.q) return { error: 'Pick an answer.' };
      g.answers.push([g.q.key, a]); g.history.push({ q: g.q.text, a });
      genieNext(round);
      return { ok: true };
    }
    if (body.type === 'back' && g.stage === 'ask' && g.answers.length) {
      g.answers.pop(); g.history.pop();
      genieNext(round);
      return { ok: true };
    }
    if (body.type === 'verdict' && g.stage === 'guess') {
      if (body.right) { g.stage = 'won'; round.ctx.setTimer(room, 3200, () => genieEnd(room, round)); }
      else { g.rejected.push(g.guess); g.history.push({ guess: g.guess, a: 'no' }); genieNext(round); }
      return { ok: true };
    }
    if (body.type === 'name' && g.stage === 'stumped') {
      const text = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!text) return { error: 'Type who it was.' };
      const c = GENIE.findCharacter(text);
      g.named = c ? c.name : text; g.known = !!c; g.stage = 'named';
      console.log('[genie] stumped by', JSON.stringify(text), c ? '(known)' : '(new)', JSON.stringify(g.answers));
      round.ctx.setTimer(room, 4200, () => genieEnd(room, round));
      return { ok: true };
    }
    return { error: 'Not now.' };
  },
  skip(room, round) { genieEnd(room, round); },
  score(round) {
    const g = round.g, id = round.players[0];
    let pts = 0;
    if (g.stage === 'won') pts = Math.max(GEN.floor, Math.min(GEN.cap, GEN.perQ * g.answers.length + GEN.perWrong * g.rejected.length));
    else if (g.stage === 'named' || g.stage === 'stumped') pts = GEN.stump;
    round.points.set(id, pts);
  },
};
function genieNext(round) {
  const g = round.g, t = GENIE.think(g.answers, g.rejected);
  g.conf = t.confidence; g.q = null; g.guess = null;
  if (t.stumped) g.stage = 'stumped';
  else if (t.guess) { g.stage = 'guess'; g.guess = t.guess; }
  else { g.stage = 'ask'; g.q = t.ask; }
}
function genieEnd(room, round) {
  if (room.round !== round || round.ended) return;
  round.ended = true;
  round.ctx.reveal(room);
}

function whoMatch(round, text) {
  const n = normalize(text);
  if (!n) return null;
  const cards = round.cat.cards;
  for (const c of cards) if (normalize(c.name) === n || c.aka.some(a => normalize(a) === n) || normalize(c.name).replace(/ /g, '') === n.replace(/ /g, '')) return c.name;
  if (n.length < 4) return null;
  let best = null, bestD = Infinity, tie = false;
  for (const c of cards) { const d = typoDistance(n, normalize(c.name)); if (d < bestD) { best = c.name; bestD = d; tie = false; } else if (d === bestD) tie = true; }
  return bestD <= (n.length >= 9 ? 2 : 1) && !tie ? best : null;
}
function whoCloseAsk(room, round, a) {
  if (a.closed || room.round !== round) return;
  a.closed = true;
  const tally = { yes: 0, no: 0, kinda: 0 };
  for (const v of a.answers.values()) tally[v]++;
  const top = Object.entries(tally).sort((x, y) => y[1] - x[1]);
  const answer = !a.answers.size ? 'none' : top[0][1] === top[1][1] ? 'split' : top[0][0];
  round.feed.push({ at: Date.now(), who: a.from, q: a.text, a: answer, tally, kind: 'own' });
  round.ctx.broadcast(room);
}
// Pass the turn to the next player who's still guessing (and still here)
function whoNextTurn(room, round) {
  if (room.round !== round || round.stage !== 'play' || !round.turnOrder) return;
  const cur = round.turnOrder[round.turnIdx];
  round.turns.set(cur, (round.turns.get(cur) || 0) + 1);
  const n = round.turnOrder.length;
  for (let k = 1; k <= n; k++) {
    const i = (round.turnIdx + k) % n, id = round.turnOrder[i];
    if (!round.done.has(id) && (room.players.get(id) || {}).connections > 0) {
      round.turnIdx = i; round.turnNo++; round.turnAt = Date.now(); round.turnBusy = false;
      // The backstop timer is the room's one timer; turns never time out on their own
      round.ctx.setTimer(room, 30 * 60 * 1000, () => whoEnd(room, round));
      round.ctx.broadcast(room);
      return;
    }
  }
  whoEnd(room, round);
}

function whoEnd(room, round) {
  if (room.round !== round || round.stage !== 'play') return;
  for (const a of round.asks.values()) if (!a.closed) whoCloseAsk(room, round, a);
  round.stage = 'show';
  const show = (round.solo ? 3 : WHOC.show) * 1000;
  round.deadline = Date.now() + show;
  round.ctx.setTimer(room, show, () => { if (room.round === round && round.stage === 'show') { round.stage = 'done'; round.ctx.reveal(room); } });
  round.ctx.broadcast(room);
}

// ---- Track Record helpers ----
// Bets: a sure thing pays more, but a bad miss costs you.
const TRACK_BETS = {
  safe: { mult: 1, bust: 0, label: 'Safe' },
  sure: { mult: 1.5, bust: 0.4, bustMult: 0.5, label: 'Confident' },
  allin: { mult: 2, bust: 0.6, bustMult: 0, label: 'All in' },
};
const TRACK_RIDE = { start: 1200, perPoint: 450, after: 4200 };

function trackStart(room, round, q) {
  round.q = q;
  round.stage = 'draw';
  round.drawStart = Date.now() + MODES.drawline.leadIn;
  round.deadline = round.drawStart + MODES.drawline.seconds * 1000;
  round.ctx.setTimer(room, MODES.drawline.leadIn + MODES.drawline.seconds * 1000 + 1200, () => trackRide(room, round, q));
  round.ctx.broadcast(room);
}

// Score one track: how close the whole line was, plus a star for every checkpoint you nailed.
function trackScore(ds, values, max) {
  const hidden = ds.y.slice(ds.reveal), range = ds.yMax - ds.yMin;
  let err = 0, stars = 0;
  const marks = hidden.map((v, i) => {
    const off = Math.abs(values[i] - v) / range;
    err += off;
    if (off <= 0.04) { stars++; return 2; } // a star
    return off <= 0.1 ? 1 : 0;              // close
  });
  err /= hidden.length;
  const raw = max * 0.8 * Math.max(0, 1 - 2.5 * err) + max * 0.2 * (stars / hidden.length);
  return { raw: Math.round(raw), stars, marks };
}

function trackRide(room, round, q) {
  if (room.round !== round || round.q !== q || round.stage !== 'draw') return;
  const ds = DATASETS.find(d => d.id === round.charts[q]), max = MODES.drawline.max[q];
  const players = {};
  for (const [id, g] of round.guesses[q]) {
    if (!round.players.includes(id)) continue;
    const s = trackScore(ds, g.values, max), bet = TRACK_BETS[g.bet];
    const busted = bet.bust && s.raw < max * bet.bust;
    const points = Math.round(s.raw * (busted ? bet.bustMult : bet.mult));
    players[id] = { raw: s.raw, stars: s.stars, marks: s.marks, bet: g.bet, busted: !!busted, points };
  }
  const best = Object.entries(players).sort((a, b) => b[1].raw - a[1].raw)[0];
  round.results[q] = { chart: ds.id, title: ds.title, players, best: best ? best[0] : null };
  round.stage = 'ride';
  round.rideStart = Date.now();
  const len = TRACK_RIDE.start + (ds.y.length - ds.reveal) * TRACK_RIDE.perPoint + TRACK_RIDE.after;
  round.deadline = round.rideStart + len;
  round.ctx.setTimer(room, len, () => trackNext(room, round));
  round.ctx.broadcast(room);
}

function trackNext(room, round) {
  if (room.round !== round || round.stage !== 'ride') return;
  if (round.q + 1 < round.charts.length) trackStart(room, round, round.q + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- Clout: higher or lower, last one standing ----
// Two topics: one shows how many people look it up each month, the other is hidden.
// Everyone calls HIGHER or LOWER at once. Miss and you're out (everyone gets one lifeline).
// The revealed topic then defends against the next challenger, and the gaps get closer every round.
const CL = { leadIn: 700, pick: 9, reveal: 4600, maxRounds: 25 };
let CLOUT = null;
try { CLOUT = require('./clout-data'); } catch { CLOUT = null; }

MODES.clout = {
  name: 'Clout',
  howTo: "Does the new one get higher or lower monthly searches than the last? Miss and you're out. Answer well and fast for a ⚡ speed bonus.",
  seconds: CL.pick,
  setup(room, round) {
    const topics = (CLOUT && CLOUT.topics) || [];
    round.pool = shuffle(topics.slice());
    round.alive = new Set(round.players);
    round.out = new Map();       // id → round they went out on
    round.lifeline = new Set(); // one life: a miss and you're out (no lifelines)
    round.history = [];          // { champ, challenger, answer, picks: {id: pick}, outs: [], saved: [] }
    round.n = -1;
    if (round.pool.length < 10) round.error = 'Clout needs its topic numbers. Run tools/fetch-clout.js first.';
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    if (round.error) { round.stage = 'done'; ctx.setTimer(room, 3000, () => ctx.reveal(room)); return; }
    round.champ = round.pool.pop();
    cloutNext(room, round);
  },
  publicData(round, revealed) {
    const showing = round.stage === 'reveal' || round.stage === 'done' || revealed;
    const pub = t => t && { label: t.label, emoji: t.emoji, wiki: t.wiki };
    return {
      stage: round.stage, n: round.n, error: round.error || null, pickStart: round.pickStart || 0, revealAt: round.revealAt || 0,
      champ: round.champ ? { ...pub(round.champ), views: round.champ.views } : null,
      challenger: round.challenger ? { ...pub(round.challenger), views: showing ? round.challenger.views : null } : null,
      ...(process.env.ANSWERS_DEBUG && round.challenger && round.champ ? { debugAnswer: round.challenger.views > round.champ.views ? 'higher' : 'lower' } : {}), // automated tests only
      alive: [...round.alive], out: Object.fromEntries(round.out), lifeline: [...round.lifeline],
      locked: round.stage === 'pick' ? [...round.picks.keys()] : [],
      picks: round.stage === 'pick' ? Object.fromEntries(round.picks) : {}, // shown live: everyone sees who went which way
      last: showing ? round.history[round.history.length - 1] || null : null,
      history: round.history.map(h => ({ champ: h.champ, challenger: h.challenger, answer: h.answer })),
      places: round.places ? Object.fromEntries(round.places) : null, winners: round.winners || null,
      source: CLOUT ? { name: CLOUT.source, period: CLOUT.period } : null,
    };
  },
  act(round, player, body, room) {
    if (round.stage !== 'pick' || Number(body.n) !== round.n) return { error: 'Too late!' };
    if (!round.alive.has(player.id)) return { error: 'You\'re out. Cheer them on!' };
    if (body.pick !== 'higher' && body.pick !== 'lower') return { error: 'Pick higher or lower.' };
    round.picks.set(player.id, body.pick);
    const waiting = [...round.alive].filter(id => (room.players.get(id) || {}).connections && !round.picks.has(id));
    if (!waiting.length) round.ctx.setTimer(room, quick(room, 700), () => cloutReveal(room, round));
    return { ok: true };
  },
  skip(room, round) {
    if (round.stage === 'pick') cloutReveal(room, round);
    else if (round.stage === 'reveal') cloutAfter(room, round);
  },
  score(round) {
    // Playing alone (a daily): 100 for every right call before you miss
    if (round.players.length === 1) {
      const id = round.players[0];
      round.places = new Map([[id, 1]]);
      round.points.set(id, round.error ? 0 : 100 * round.history.filter(h => h.picks && h.picks[id] === h.answer).length);
      return;
    }
    const PLACE_POINTS = [1000, 750, 550, 400, 300, 220, 160, 120, 90, 70, 50, 40];
    const lasted = id => (round.out.has(id) ? round.out.get(id) : Infinity);
    round.places = new Map();
    for (const id of round.players) {
      const place = 1 + round.players.filter(o => lasted(o) > lasted(id)).length;
      round.places.set(id, place);
      round.points.set(id, round.error ? 0 : PLACE_POINTS[Math.min(place, PLACE_POINTS.length) - 1]);
    }
  },
};

// Pick the next challenger: far apart early on, closer and closer as the rounds go.
function cloutPickChallenger(round) {
  const champ = round.champ, k = Math.min(1, round.n / 14);
  const want = 0.9 - 0.78 * k; // the gap we aim for, in powers of ten (0.9 ≈ 8× apart, 0.12 ≈ 1.3× apart)
  let best = -1, bestErr = Infinity;
  round.pool.forEach((t, i) => {
    if (t.views === champ.views) return;
    const gap = Math.abs(Math.log10(t.views / champ.views)), err = Math.abs(gap - want) + rnd() * 0.12;
    if (err < bestErr) { bestErr = err; best = i; }
  });
  return best < 0 ? null : round.pool.splice(best, 1)[0];
}

function cloutNext(room, round) {
  if (room.round !== round) return;
  round.n++;
  const solo = round.players.length === 1;
  if (round.n >= CL.maxRounds || (!solo && round.alive.size <= 1) || !round.alive.size) return cloutFinish(room, round);
  round.challenger = cloutPickChallenger(round);
  if (!round.challenger) return cloutFinish(room, round);
  round.picks = new Map();
  round.stage = 'pick';
  round.pickStart = Date.now() + CL.leadIn;
  round.deadline = round.pickStart + CL.pick * 1000;
  round.ctx.setTimer(room, CL.leadIn + CL.pick * 1000 + 300, () => cloutReveal(room, round));
  round.ctx.broadcast(room);
}

function cloutReveal(room, round) {
  if (room.round !== round || round.stage !== 'pick') return;
  const answer = round.challenger.views > round.champ.views ? 'higher' : 'lower';
  const wrong = [...round.alive].filter(id => round.picks.get(id) !== answer);
  const everyone = wrong.length === round.alive.size && round.alive.size > 1; // all missed: nobody goes out
  const outs = [], saved = [];
  if (!everyone) for (const id of wrong) {
    if (round.lifeline.has(id)) { round.lifeline.delete(id); saved.push(id); }
    else { round.alive.delete(id); round.out.set(id, round.n); outs.push(id); }
  }
  round.history.push({
    champ: { label: round.champ.label, emoji: round.champ.emoji, views: round.champ.views },
    challenger: { label: round.challenger.label, emoji: round.challenger.emoji, views: round.challenger.views },
    answer, picks: Object.fromEntries(round.picks), outs, saved, everyone,
  });
  round.stage = 'reveal';
  round.revealAt = Date.now();
  round.deadline = round.revealAt + CL.reveal;
  round.ctx.setTimer(room, CL.reveal, () => cloutAfter(room, round));
  round.ctx.broadcast(room);
}

function cloutAfter(room, round) {
  if (room.round !== round || round.stage !== 'reveal') return;
  round.champ = round.challenger; // the revealed one defends against the next challenger
  round.challenger = null;
  cloutNext(room, round);
}

function cloutFinish(room, round) {
  round.stage = 'done';
  round.winners = [...round.alive];
  round.ctx.reveal(room);
}

// ---- Final Hand: Texas Hold'em for the points you've made ----
// Always the last game. Two hands, the second for double antes. You get two secret cards; five shared
// cards come out on the board (flop, turn, river). Betting is a party twist on poker: on each street
// everyone picks Fold, Check or Bet at the same time, in secret, and all the bets flip over at once.
// If somebody bet more than you, you then Call or Fold. Last one standing takes the pot, or the best
// five cards win the showdown, where everyone's cards turn over with their odds before the river drops.
// Side pots keep it fair (you can only win from each player what you put in yourself), and players
// with fewer than 100 points play with 100 (the house covers it: a loss never takes you below zero).
const POKER = { hands: 2, deal: 1600, bet: 16, call: 11, slide: 1900, floor: 100, ante: 0.05 };
const STREETS = ['Pre-flop', 'The flop', 'The turn'];
const BOARD_AT = [0, 3, 4]; // board cards showing while each street is bet

MODES.poker = {
  name: 'Final Hand',
  howTo: 'Texas Hold\'em for your points. Everyone bets in secret at the same time, then calls or folds. Best five cards win.',
  seconds: 30,
  setup(room, round) {
    round.bank = new Map(round.players.map(id => [id, Math.max(0, Math.round((room.players.get(id) || {}).total || 0))]));
    round.start = new Map(round.bank);
    round.h = -1;
    round.shown = [];
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    pokerDeal(room, round, 0);
  },
  publicData(round) {
    const stage = round.stage, hand = round.hand;
    if (!hand) return { stage, h: round.h, count: POKER.hands, results: round.shown.slice(), bank: Object.fromEntries(round.bank) };
    const res = stage === 'show' ? round.shown[round.h] : null;
    return {
      stage, h: round.h, count: POKER.hands, street: hand.street, streetName: STREETS[hand.street] || 'Showdown',
      deadline: round.deadline || 0, stageStart: round.stageStart || 0, floor: POKER.floor,
      bank: Object.fromEntries(round.bank),
      stack: Object.fromEntries(hand.stack), put: Object.fromEntries(hand.put), streetPut: Object.fromEntries(hand.streetPut),
      ante: hand.ante, folded: [...hand.folded], allIn: pokerLive(hand).filter(id => pokerLeft(hand, id) <= 0),
      board: res ? res.board : hand.board.slice(0, BOARD_AT[hand.street] ?? 5),
      locked: [...hand.choice.keys()],
      toCall: stage === 'call' ? hand.toCall.slice() : [], price: hand.price,
      actions: Object.fromEntries(hand.actions), actionsStreet: hand.actionsStreet ?? -1, pot: pokerPot(hand),
      results: round.shown.slice(),
    };
  },
  // Your two cards come back only to you
  act(round, player, body, room) {
    if (!round.players.includes(player.id)) return { error: 'You\'ll play from the next show.' };
    const hand = round.hand;
    if (body.type === 'hand') return { ok: true, quiet: true, h: round.h, cards: hand ? hand.hole.get(player.id) || [] : [] };
    if (!hand || Number(body.h) !== round.h) return { error: 'That hand is over.' };
    const id = player.id;
    if (hand.folded.has(id)) return { error: 'You folded this hand.' };
    if (round.stage === 'bet') {
      if (pokerLeft(hand, id) <= 0) return { error: 'You\'re all in.' };
      if (hand.choice.has(id)) return { error: 'Your move is in.' };
      let move;
      if (body.move === 'fold') move = { fold: true };
      else {
        const amount = Math.max(0, Math.min(pokerLeft(hand, id), Math.round(Number(body.amount) || 0)));
        move = { amount };
      }
      hand.choice.set(id, move);
      if (!pokerWaiting(room, round, hand, hand.acting).length) round.ctx.setTimer(room, quick(room, 900), () => pokerResolve(room, round, round.h, hand.street));
      return { ok: true };
    }
    if (round.stage === 'call') {
      if (!hand.toCall.includes(id)) return { error: 'Nothing to call.' };
      if (hand.choice.has(id)) return { error: 'Your move is in.' };
      hand.choice.set(id, body.move === 'fold' ? { fold: true } : { call: true });
      if (!pokerWaiting(room, round, hand, hand.toCall).length) round.ctx.setTimer(room, quick(room, 700), () => pokerCalled(room, round, round.h, hand.street));
      return { ok: true };
    }
    return { error: 'Not your move right now.' };
  },
  skip(room, round) {
    const hand = round.hand;
    if (round.stage === 'bet') pokerResolve(room, round, round.h, hand.street);
    else if (round.stage === 'call') pokerCalled(room, round, round.h, hand.street);
    else if (round.stage === 'show') pokerNext(room, round);
  },
  // Your result for the whole game is how much your stack grew or shrank
  score(round) {
    for (const id of round.players) round.points.set(id, (round.bank.get(id) || 0) - (round.start.get(id) || 0));
  },
};

const pokerLive = hand => hand.order.filter(id => !hand.folded.has(id));
const pokerLeft = (hand, id) => (hand.stack.get(id) || 0) - (hand.put.get(id) || 0);
const pokerPot = hand => [...hand.put.values()].reduce((a, b) => a + b, 0);
const pokerWaiting = (room, round, hand, ids) => ids.filter(id => { const p = room.players.get(id); return p && p.connections > 0 && !hand.choice.has(id); });
function pokerAdd(hand, id, n) {
  n = Math.max(0, Math.min(n, pokerLeft(hand, id)));
  hand.put.set(id, (hand.put.get(id) || 0) + n);
  hand.streetPut.set(id, (hand.streetPut.get(id) || 0) + n);
  return n;
}

function pokerDeal(room, round, h) {
  round.h = h;
  const deck = Poker.deck(rnd);
  const order = round.players.slice();
  // Your stack for this hand: your points, or 100 if you're short (the house covers the difference)
  const stack = new Map(order.map(id => [id, Math.max(round.bank.get(id) || 0, POKER.floor)]));
  const hand = round.hand = {
    order, stack, hole: new Map(order.map(id => [id, [deck.pop(), deck.pop()]])), board: [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()],
    put: new Map(order.map(id => [id, 0])), streetPut: new Map(), folded: new Set(), choice: new Map(), actions: new Map(),
    street: 0, toCall: [], acting: [], price: 0, ante: {},
  };
  // Antes: 5% of your stack (10% on the second hand), so there's always something to fight for
  for (const id of order) {
    const a = Math.min(stack.get(id), Math.max(10, Math.min(250, Math.round(stack.get(id) * POKER.ante * (h + 1) / 5) * 5)));
    pokerAdd(hand, id, a);
    hand.ante[id] = a;
  }
  pokerStreet(room, round, 0, POKER.deal);
}

// Start a betting street (or run the board out when nobody can bet any more)
function pokerStreet(room, round, street, delay) {
  const hand = round.hand, h = round.h;
  hand.street = street;
  hand.streetPut = new Map();
  hand.choice = new Map();
  hand.toCall = []; hand.price = 0;
  const live = pokerLive(hand);
  if (live.length <= 1) return pokerShowdown(room, round, delay);
  hand.acting = live.filter(id => pokerLeft(hand, id) > 0);
  if (street >= STREETS.length || hand.acting.length <= 1) return pokerShowdown(room, round, delay);
  round.stage = 'bet';
  round.stageStart = Date.now() + delay;
  round.deadline = round.stageStart + POKER.bet * 1000;
  round.ctx.setTimer(room, delay + POKER.bet * 1000 + 400, () => pokerResolve(room, round, h, street));
  round.ctx.broadcast(room);
}

// Everyone's secret moves flip over at once
function pokerResolve(room, round, h, street) {
  const hand = round.hand;
  if (room.round !== round || round.h !== h || round.stage !== 'bet' || hand.street !== street) return;
  hand.actions = new Map();
  hand.actionsStreet = street;
  for (const id of hand.acting) {
    const m = hand.choice.get(id) || { amount: 0 }; // no move = check
    if (m.fold) { hand.folded.add(id); hand.actions.set(id, 'fold'); continue; }
    const n = pokerAdd(hand, id, m.amount);
    hand.actions.set(id, !n ? 'check' : pokerLeft(hand, id) <= 0 ? `all in ${n}` : `bet ${n}`);
  }
  const live = pokerLive(hand);
  hand.price = Math.max(0, ...live.map(id => hand.streetPut.get(id) || 0));
  // Anyone who put in less than the top bet (and still has chips) has to call or fold
  hand.toCall = live.filter(id => (hand.streetPut.get(id) || 0) < hand.price && pokerLeft(hand, id) > 0);
  hand.choice = new Map();
  if (live.length > 1 && hand.toCall.length) {
    round.stage = 'call';
    round.stageStart = Date.now() + POKER.slide;
    round.deadline = round.stageStart + POKER.call * 1000;
    round.ctx.setTimer(room, POKER.slide + POKER.call * 1000 + 400, () => pokerCalled(room, round, h, street));
    round.ctx.broadcast(room);
  } else pokerAfterStreet(room, round);
}

function pokerCalled(room, round, h, street) {
  const hand = round.hand;
  if (room.round !== round || round.h !== h || round.stage !== 'call' || hand.street !== street) return;
  for (const id of hand.toCall) {
    const m = hand.choice.get(id) || { fold: true }; // no answer = fold
    if (m.fold) { hand.folded.add(id); hand.actions.set(id, 'fold'); continue; }
    const n = pokerAdd(hand, id, hand.price - (hand.streetPut.get(id) || 0));
    hand.actions.set(id, pokerLeft(hand, id) <= 0 ? `all in ${hand.put.get(id)}` : `call ${n}`);
  }
  hand.toCall = [];
  pokerAfterStreet(room, round);
}

// Give back the part of a bet nobody matched (not even someone who later folded), then deal the next street
function pokerAfterStreet(room, round) {
  const hand = round.hand;
  const puts = hand.order.map(id => [id, hand.put.get(id)]).sort((x, y) => y[1] - x[1]);
  if (puts.length > 1 && puts[0][1] > puts[1][1]) {
    const [id, v] = puts[0], over = v - puts[1][1];
    hand.put.set(id, v - over);
    hand.streetPut.set(id, Math.max(0, (hand.streetPut.get(id) || 0) - over));
  }
  pokerStreet(room, round, hand.street + 1, POKER.slide);
}

function pokerShowdown(room, round, delay) {
  const hand = round.hand, h = round.h, live = pokerLive(hand);
  const shownBefore = hand.street === 0 ? 0 : BOARD_AT[hand.street - 1]; // what the last betting street saw
  const uncontested = live.length <= 1;
  const board = uncontested ? hand.board.slice(0, shownBefore) : hand.board;
  const hands = Object.fromEntries(live.map(id => [id, Poker.best(hand.hole.get(id).concat(board))]));
  // Odds before the rest of the board comes out: the TV moment
  const equity = !uncontested && shownBefore < 5 ? Poker.equity(Object.fromEntries(live.map(id => [id, hand.hole.get(id)])), hand.board.slice(0, shownBefore),
    hand.order.filter(id => hand.folded.has(id)).flatMap(id => hand.hole.get(id)), 700, rnd) : null;
  // Side pots, layer by layer: chips from everyone (folded or not) up to each level go to the best hand still in that deep
  const put = Object.fromEntries(hand.put);
  const won = Object.fromEntries(hand.order.map(id => [id, 0]));
  const levels = [...new Set(Object.values(put).filter(w => w > 0))].sort((a, b) => a - b);
  let prev = 0;
  const bestOf = ids => ids.reduce((b, id) => (!b.length || Poker.compare(hands[id], hands[b[0]]) > 0 ? [id] : Poker.compare(hands[id], hands[b[0]]) === 0 ? b.concat(id) : b), []);
  for (const level of levels) {
    const slice = hand.order.reduce((s, id) => s + Math.max(0, Math.min(put[id], level) - prev), 0);
    let eligible = live.filter(id => put[id] >= level);
    if (!eligible.length) eligible = live;
    const top = uncontested ? live : bestOf(eligible);
    top.forEach((id, i) => { won[id] += Math.floor(slice / top.length) + (i < slice % top.length ? 1 : 0); });
    prev = level;
  }
  const players = {};
  for (const id of hand.order) {
    // If you were short and played the house's 100, a loss can't take you below zero
    const before = round.bank.get(id) || 0, after = Math.max(0, before + won[id] - put[id]);
    round.bank.set(id, after);
    const folded = hand.folded.has(id);
    players[id] = {
      hole: folded || uncontested ? null : hand.hole.get(id), folded, put: put[id], won: won[id], net: after - before,
      hand: hands[id] && !uncontested ? hands[id].name : folded ? 'Folded' : '', best: hands[id] && !uncontested ? hands[id].cards : null,
      odds: equity ? equity[id] : null,
    };
  }
  const winners = uncontested ? live : bestOf(live);
  const pot = Object.values(put).reduce((a, b) => a + b, 0);
  const runout = board.length - shownBefore;
  round.shown[h] = { pot, players, winners, board, shownBefore, uncontested, top: winners[0] && hands[winners[0]] && !uncontested ? hands[winners[0]].name : null };
  hand.street = STREETS.length;
  round.stage = 'show';
  round.stageStart = Date.now() + delay;
  const show = delay + (uncontested ? 6500 : 3400 + runout * 1500 + 7000);
  round.deadline = Date.now() + show;
  round.ctx.setTimer(room, show, () => pokerNext(room, round));
  round.ctx.broadcast(room);
}

function pokerNext(room, round) {
  if (room.round !== round || round.stage !== 'show') return;
  if (round.h + 1 < POKER.hands) pokerDeal(room, round, round.h + 1);
  else { round.stage = 'done'; round.ctx.reveal(room); }
}

// ---- The finale vote and Bonus Stars ----
// The last slot of the show is up for a vote: everyone picks Final Hand (Hold'em for your points) or
// Bonus Stars (like the end of a party board game: awards for what you did all show, worth real points).

// What each game says about you, saved when it's scored (for Bonus Stars)
function gameStats(r) {
  const s = {}; // statKey → { playerId: number }
  const add = (key, id, n = 1) => { if (!id) return; (s[key] = s[key] || {})[id] = (s[key][id] || 0) + n; };
  try {
    if (r.mode === 'oddone') for (const h of r.hunts || []) add('finds', h.winner);
    if (r.mode === 'ballpark') for (const q of r.shown || []) for (const [id, g] of Object.entries((q && q.guesses) || {})) { if (g.win) add('closest', id); if (g.money) add('money', id); }
    if (r.mode === 'faces') for (const pair of r.solves || []) for (const m of pair) for (const [id, v] of m) if (v.first) add('firsts', id);
    if (r.mode === 'tune') for (const m of r.solves || []) for (const [id, v] of m) if (v.first) add('firsts', id);
    if ((r.mode === 'spell' || r.mode === 'clout') && r.places) for (const [id, place] of r.places) if (place === 1) add('survivor', id);
    if (r.mode === 'typerace') for (const [id, x] of r.racers || []) if (x.wpm) add('wpm', id, x.wpm);
    if (r.mode === 'kickoff') for (const x of r.results || []) { if (x.td) add('td', x.player); if (x.by) add('tackles', x.by); }
    if (r.mode === 'pitch') for (const q of r.shown || []) for (const [id, g] of Object.entries((q && q.guesses) || {})) if (Math.abs(g.off) < 25) add('spoton', id);
    if (r.mode === 'drawline') for (const q of r.results || []) if (q && q.best) add('tracks', q.best);
    if (r.mode === 'clock') for (const q of r.shown || []) for (const [id, h] of Object.entries((q && q.holds) || {})) { if (h.best) add('dots', id); if (h.err <= 0.03) add('dots', id); }
    if (r.mode === 'gavel') for (const q of r.shown || []) for (const [id, b] of Object.entries((q && q.bids) || {})) { if (b.win) add('bids', id); if (b.money) add('bids', id, 2); }
  } catch {}
  return s;
}

const QUIZ_GAMES = ['niche', 'ballpark', 'gavel', 'who', 'clout', 'spell', 'faces', 'tune', 'drawline'];
const ACTION_GAMES = ['oddone', 'typerace', 'pitch', 'clock', 'kickoff', 'slice', 'hockey'];
// Every award: how it's measured (one number per player, highest wins) and how it reads on screen
const AWARDS = [
  { id: 'champ', icon: '🏆', title: 'Minigame Star', desc: 'Won the most games', unit: n => `${n} game${n === 1 ? '' : 's'} won`,
    value: (h, ids) => count(h, ids, g => rankOf(g, 1)) },
  { id: 'silver', icon: '🥈', title: 'So Close', desc: 'Finished second the most times', unit: n => `${n}× second`,
    value: (h, ids) => count(h, ids, g => rankOf(g, 2)) },
  { id: 'bigone', icon: '💥', title: 'Big Game Hunter', desc: 'The biggest score in a single game', unit: n => `${n.toLocaleString('en-US')} in one game`,
    value: (h, ids) => Object.fromEntries(ids.map(id => [id, Math.max(0, ...h.map(g => g.base[id] || 0))])) },
  { id: 'steady', icon: '🧱', title: 'Steady Eddie', desc: 'Beat the room average in the most games', unit: n => `${n} games above average`,
    value: (h, ids) => count(h, ids, g => { const v = Object.values(g.base); const avg = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length); return Object.keys(g.base).filter(id => g.base[id] > avg); }) },
  { id: 'climber', icon: '📈', title: 'Comeback Kid', desc: 'Climbed the most places since halfway', unit: n => `up ${n} place${n === 1 ? '' : 's'}`,
    value: (h, ids) => { const mid = Math.floor(h.length / 2); const totalAt = k => Object.fromEntries(ids.map(id => [id, h.slice(0, k).reduce((a, g) => a + (g.points[id] || 0), 0)])); const place = t => Object.fromEntries(ids.map(id => [id, 1 + ids.filter(o => t[o] > t[id]).length])); const a = place(totalAt(mid)), b = place(totalAt(h.length)); return Object.fromEntries(ids.map(id => [id, Math.max(0, a[id] - b[id])])); } },
  { id: 'underdog', icon: '🐢', title: 'Underdog', desc: 'The fewest points all show (a little help to catch up)', unit: n => `${(-n).toLocaleString('en-US')} points`,
    value: (h, ids) => Object.fromEntries(ids.map(id => [id, -h.reduce((a, g) => a + (g.points[id] || 0), 0)])) },
  { id: 'brain', icon: '🧠', title: 'Big Brain', desc: 'The most points in the quiz games', unit: n => `${n.toLocaleString('en-US')} quiz points`, needs: QUIZ_GAMES,
    value: (h, ids) => sumBy(h.filter(g => QUIZ_GAMES.includes(g.mode)), ids) },
  { id: 'reflex', icon: '⚡', title: 'Quick Hands', desc: 'The most points in the action games', unit: n => `${n.toLocaleString('en-US')} action points`, needs: ACTION_GAMES,
    value: (h, ids) => sumBy(h.filter(g => ACTION_GAMES.includes(g.mode)), ids) },
  { id: 'eagle', icon: '👁️', title: 'Eagle Eye', desc: 'Found the most odd ones out', unit: n => `${n} found`, stat: 'finds' },
  { id: 'money', icon: '💰', title: 'Money Ball', desc: 'The most closest guesses in Ballpark (on the money counts double)', unit: n => `${n} point${n === 1 ? '' : 's'}`,
    value: (h, ids) => Object.fromEntries(ids.map(id => [id, stat(h, 'closest', id) + 2 * stat(h, 'money', id)])) },
  { id: 'metronome', icon: '⏱️', title: 'Human Metronome', desc: 'The most rounds won in On The Dot (dead on counts double)', unit: n => `${n} point${n === 1 ? '' : 's'}`, stat: 'dots' },
  { id: 'auctioneer', icon: '🔨', title: 'The Auctioneer', desc: 'The most closest bids in Going Once (on the money counts triple)', unit: n => `${n} point${n === 1 ? '' : 's'}`, stat: 'bids' },
  { id: 'buzzer', icon: '🔔', title: 'Buzzer Beater', desc: 'The most first answers in Earworm and Face Mash', unit: n => `${n} first${n === 1 ? '' : 's'}`, stat: 'firsts' },
  { id: 'survivor', icon: '🛟', title: 'Last One Standing', desc: 'Outlasted everyone in Spelling Bee or Clout', unit: n => `${n} win${n === 1 ? '' : 's'}`, stat: 'survivor' },
  { id: 'keys', icon: '⌨️', title: 'Fastest Fingers', desc: 'The top typing speed in Keyboard Derby', unit: n => `${n} words a minute`, stat: 'wpm' },
  { id: 'td', icon: '🏈', title: 'Touchdown Machine', desc: 'The most touchdowns in TO DA HOUSE!', unit: n => `${n} TD${n === 1 ? '' : 's'}`, stat: 'td' },
  { id: 'wall', icon: '🛡️', title: 'Brick Wall', desc: 'The most tackles in TO DA HOUSE!', unit: n => `${n} tackle${n === 1 ? '' : 's'}`, stat: 'tackles' },
  { id: 'ears', icon: '🎯', title: 'Perfect Pitch', desc: 'Hit the most notes spot on', unit: n => `${n} spot on`, stat: 'spoton' },
  { id: 'oracle', icon: '🔮', title: 'Fortune Teller', desc: 'Drew the closest track the most times', unit: n => `${n} track${n === 1 ? '' : 's'}`, stat: 'tracks' },
  { id: 'lucky', icon: '🍀', title: 'Lucky Star', desc: 'Picked completely at random. Sorry, everyone else!', unit: () => 'pure luck', lucky: true },
];
function rankOf(g, place) { const e = Object.entries(g.points).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); const vals = [...new Set(e.map(x => x[1]))]; const v = vals[place - 1]; return v == null ? [] : e.filter(x => x[1] === v).map(x => x[0]); }
function count(h, ids, pick) { const out = Object.fromEntries(ids.map(id => [id, 0])); for (const g of h) for (const id of pick(g)) if (id in out) out[id]++; return out; }
function sumBy(h, ids) { return Object.fromEntries(ids.map(id => [id, h.reduce((a, g) => a + (g.base[id] || 0), 0)])); }
function stat(h, key, id) { return h.reduce((a, g) => a + ((g.stats[key] || {})[id] || 0), 0); }

// Pick the awards for this show: only ones somebody clearly won, five of them, each worth the same
function pickAwards(room, ids) {
  const h = room.history || [];
  const totals = ids.map(id => (room.players.get(id) || {}).total || 0);
  const avg = totals.reduce((a, b) => a + b, 0) / Math.max(1, totals.length);
  const worth = Math.max(150, Math.min(800, Math.round(avg * 0.12 / 50) * 50));
  const out = [];
  for (const a of shuffle(AWARDS.slice())) {
    if (out.length >= 5) break;
    if (a.lucky) { if (ids.length > 1 && rnd() < 0.6) out.push({ ...a, values: null, winners: [ids[rndInt(ids.length)]] }); continue; }
    if (a.needs && !h.some(g => a.needs.includes(g.mode))) continue;
    const values = a.stat ? Object.fromEntries(ids.map(id => [id, stat(h, a.stat, id)])) : a.value(h, ids);
    const best = Math.max(...ids.map(id => values[id]));
    const winners = ids.filter(id => values[id] === best);
    // Somebody has to have earned it, and it can't be everybody
    if ((!(best > 0) && a.id !== 'underdog') || winners.length === ids.length || ids.length < 2) continue;
    out.push({ ...a, values, winners });
  }
  // The Lucky Star always comes last if it's in, for drama
  out.sort((x, y) => (x.lucky ? 1 : 0) - (y.lucky ? 1 : 0));
  return out.map(a => ({ id: a.id, icon: a.icon, title: a.title, desc: a.desc, worth, winners: a.winners,
    values: a.values ? Object.fromEntries(Object.entries(a.values).map(([id, v]) => [id, { n: v, text: a.unit(v) }])) : null }));
}

const BONUS = { tease: 4200, show: 4300 };
MODES.bonus = {
  name: 'Bonus Stars',
  howTo: 'Awards for everything you did tonight. Each one is worth real points. Who gets the edge?',
  seconds: 60,
  setup(room, round) {
    round.awards = pickAwards(room, round.players);
    round.i = -1;
  },
  begin(room, round, ctx) {
    round.ctx = ctx;
    bonusNext(room, round);
  },
  publicData(round, revealed) {
    const i = round.i, shown = revealed ? round.awards.length : round.stage === 'winner' ? i + 1 : i;
    return {
      i, count: round.awards.length, stage: round.stage, stageStart: round.stageStart || 0,
      award: i >= 0 && i < round.awards.length ? { ...round.awards[i], winners: round.stage === 'winner' || revealed ? round.awards[i].winners : null } : null,
      done: round.awards.slice(0, Math.max(0, shown)).map(a => ({ id: a.id, icon: a.icon, title: a.title, worth: a.worth, winners: a.winners })),
    };
  },
  act() { return { error: 'Sit back and watch!' }; },
  skip(room, round) {
    if (round.stage === 'tease') bonusWinner(room, round, round.i);
    else bonusNext(room, round);
  },
  score(round) {
    for (const id of round.players) round.points.set(id, 0);
    for (const a of round.awards) for (const id of a.winners) if (round.points.has(id)) round.points.set(id, round.points.get(id) + a.worth);
  },
};
function bonusNext(room, round) {
  if (room.round !== round) return;
  const i = round.i + 1;
  if (i >= round.awards.length) return round.ctx.reveal(room);
  round.i = i;
  round.stage = 'tease';
  round.stageStart = Date.now();
  round.deadline = Date.now() + BONUS.tease + BONUS.show;
  round.ctx.setTimer(room, quick(room, BONUS.tease), () => bonusWinner(room, round, i));
  round.ctx.broadcast(room);
}
function bonusWinner(room, round, i) {
  if (room.round !== round || round.i !== i || round.stage !== 'tease') return;
  round.stage = 'winner';
  round.stageStart = Date.now();
  round.ctx.setTimer(room, quick(room, BONUS.show), () => bonusNext(room, round));
  round.ctx.broadcast(room);
}

// The vote itself: 15 seconds, live, everyone's character moves to the side they picked
const VOTE = { seconds: 15, result: 4200 };
const FINALES = { poker: { name: 'Final Hand', icon: '🃏' }, bonus: { name: 'Bonus Stars', icon: '⭐' } };
function startVote(room, number) {
  room.vote = { number, votes: new Map(), stage: 'voting', deadline: Date.now() + VOTE.seconds * 1000, result: null, coin: false };
  room.phase = 'vote';
  setTimer(room, VOTE.seconds * 1000, () => endVote(room));
  broadcast(room);
}
function endVote(room) {
  const v = room.vote;
  if (room.phase !== 'vote' || !v || v.stage !== 'voting') return;
  const n = { poker: 0, bonus: 0 };
  for (const c of v.votes.values()) n[c]++;
  v.coin = n.poker === n.bonus; // a tie: flip for it
  v.result = n.poker > n.bonus ? 'poker' : n.bonus > n.poker ? 'bonus' : rnd() < 0.5 ? 'poker' : 'bonus';
  v.stage = 'result';
  v.deadline = Date.now() + VOTE.result + (v.coin ? 1500 : 0);
  setTimer(room, VOTE.result + (v.coin ? 1500 : 0), () => { if (room.phase === 'vote') startRound(room, v.number, v.result); });
  broadcast(room);
}
function votePublic(room) {
  const v = room.vote;
  if (!v || room.phase !== 'vote') return null;
  return { stage: v.stage, deadline: v.deadline, seconds: VOTE.seconds, votes: Object.fromEntries(v.votes), result: v.result, coin: v.coin, options: FINALES };
}

// Games you can play alone as a daily (the others need people to play against)
const SOLO_GAMES = ['drawline', 'oddone', 'niche', 'ballpark', 'clout', 'typerace', 'spell', 'pitch', 'slice', 'faces', 'tune', 'clock', 'gavel', 'who', 'genie'];

// The show always runs in this order.
const LINEUP = process.env.ANSWERS_LINEUP
  ? process.env.ANSWERS_LINEUP.split(',').filter(id => MODES[id]) // for testing one game at a time
  : ['drawline', 'oddone', 'niche', 'ballpark', 'gavel', 'clout', 'typerace', 'spell', 'who', 'pitch', 'clock', 'kickoff', 'slice', 'faces', 'tune', 'poker'];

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
  } while (rooms.has(code) || RUDE.test(code));
  return code;
}
// Room codes are read out loud and shown on stream: never a rude word (or one inside it)
const RUDE = /ANUS|ANAL|ARSE|ASS|BUTT|BOOB|COCK|CUM|CUNT|DICK|DAMN|DUMB|FAG|FART|FUCK|FUK|FCK|GAY|GOD|HELL|HOE|JEW|JIZZ|KKK|KILL|NAZI|NIG|NUT|PEE|PENIS|PISS|POO|PORN|PUBE|PUSS|RAPE|SEX|SHAG|SHIT|SLUT|SUCK|TIT|TWAT|WANK|WTF|XXX|DIE|DED|FUC|CUCK|NUDE|SPERM|HORNY|PUTA|PUTO|MUFF|DYKE|HOMO|LSD|THC|DRUG|METH|GUN|FAT|UGLY|STD|FUX/;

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
  // seenFaces: Face Mash pictures this person has already had (their browser remembers), so games skip them
  const seenFaces = Array.isArray(prefs.seenFaces) ? prefs.seenFaces.filter(f => typeof f === 'string' && /^[0-9a-f]{10}\.jpg\+[0-9a-f]{10}\.jpg$/.test(f)).slice(-600) : [];
  room.players.set(id, { id, name: cleanName(name), color, look, total: 0, prevTotal: 0, connections: 0, seenFaces: new Set(seenFaces) });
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
    solo: room.solo || null,
    vote: votePublic(room),
    hostId: room.hostId, botsOn: !!room.botsOn,
    serverNow: Date.now(),
    lineup: [...room.lineup, ...LINEUP.filter(id => !room.lineup.includes(id))].map(id => ({ id, name: id === 'poker' && !room.solo ? 'Finale: Final Hand or Bonus Stars (you vote)' : MODES[id].name, on: room.lineup.includes(id), multiplier: room.lineup.includes(id) ? multiplierFor(room.lineup, room.lineup.indexOf(id) + 1) : 1 })),
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, look: p.look, total: p.total, prevTotal: p.prevTotal,
      emote: p.emote || null, bot: !!p.bot,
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
      speed: revealed && r.speedBonus ? Object.fromEntries(r.speedBonus) : null, // ⚡ extra points for quick right answers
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
  room.timer = setTimeout(() => { enterRoom(room); fn(); }, ms);
}

function startRound(room, number, finale) {
  enterRoom(room);
  let modeId = room.lineup[number - 1];
  // The last slot is the finale: the room votes on it (unless it's forced for testing)
  if (modeId === 'poker' && !room.solo) {
    const forced = process.env.ANSWERS_FINALE;
    if (!finale && forced && MODES[forced]) finale = forced;
    if (!finale) return startVote(room, number);
    modeId = finale;
  }
  const round = {
    number, mode: modeId, players: connectedIds(room),
    done: new Set(), points: new Map(), deadline: Date.now() + INTRO_MS,
  };
  round.multiplier = multiplierFor(room.lineup, number);
  MODES[modeId].setup(room, round);
  room.round = round;
  room.vote = null;
  room.phase = 'intro';
  setTimer(room, INTRO_MS, () => beginPlay(room));
  broadcast(room);
}

function beginPlay(room) {
  enterRoom(room);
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

// ---- Speed bonus ----
// In the question-at-a-time games, a right (scoring) answer earns up to SPEED.max extra points, more the
// sooner it's locked in. Only the first answer to each question counts for timing.
const SPEED = { max: 40, clout: 12 }; // Clout has many quick picks, so each is worth less
const SPEED_GAMES = {
  niche: r => r.stage === 'answer' && r.q >= 0 && [r.q, r.qStart, NICHE.answer * 1000],
  ballpark: r => r.stage === 'answer' && r.q >= 0 && [r.q, r.qStart, BALL.answer * 1000],
  gavel: r => r.stage === 'bid' && r.q >= 0 && [r.q, r.qStart, GAV.answer * 1000],
  pitch: r => r.stage === 'answer' && r.q >= 0 && [r.q, r.answerUntil - PITCH.answer, PITCH.answer],
  clout: r => r.stage === 'pick' && r.n >= 0 && [r.n, r.pickStart, CL.pick * 1000],
};
// Did this player's answer to question k score anything?
const SPEED_SCORED = {
  niche: (r, k, id) => { const res = r.shown && r.shown[k]; return !!(res && res.groups && res.groups.some(g => g.points > 0 && g.players.includes(id))); },
  ballpark: (r, k, id) => { const g = r.shown[k] && r.shown[k].guesses[id]; return !!(g && g.points > 0); },
  gavel: (r, k, id) => { const b = r.shown[k] && r.shown[k].bids[id]; return !!(b && b.points > 0); },
  pitch: (r, k, id) => { const g = r.shown[k] && r.shown[k].guesses[id]; return !!(g && g.points > 0); },
  clout: (r, k, id) => { const h = r.history[k]; return !!(h && h.picks && h.picks[id] === h.answer); },
};
function noteSpeed(r, id) {
  const f = SPEED_GAMES[r.mode], at = f && f(r);
  if (!at) return;
  const [k, start, win] = at;
  r.speed = r.speed || new Map();
  const m = r.speed.get(k) || new Map();
  if (m.has(id)) return;
  m.set(id, Math.max(0, Math.min(1, 1 - (Date.now() - start) / win)));
  r.speed.set(k, m);
}
function speedBonus(r) {
  const out = new Map();
  if (!r.speed || !SPEED_SCORED[r.mode]) return out;
  for (const [k, m] of r.speed) for (const [id, frac] of m) {
    let ok = false; try { ok = SPEED_SCORED[r.mode](r, k, id); } catch {}
    if (ok && r.points.has(id)) out.set(id, (out.get(id) || 0) + Math.round((SPEED[r.mode] || SPEED.max) * frac));
  }
  return out;
}

// Comeback rounds: the last game is worth TRIPLE and the one before it 1.5×,
// so players who are behind can still catch up at the end.
// Final Hand (poker) is always last and isn't multiplied: you wager your own points there.
function multiplierFor(lineup, number) {
  if (lineup[number - 1] === 'poker') return 1; // the finale (Final Hand or Bonus Stars)
  const count = lineup.filter(id => id !== 'poker').length;
  if (count >= 3 && number === count - 1) return 1.5;
  if (count >= 2 && number === count) return count >= 3 ? 3 : 2;
  return 1;
}

function reveal(room) {
  if (room.phase !== 'playing') return;
  clearTimeout(room.timer);
  const r = room.round;
  MODES[r.mode].score(r);
  r.speedBonus = speedBonus(r);
  for (const [id, b] of r.speedBonus) r.points.set(id, r.points.get(id) + b);
  r.base = new Map(r.points);
  for (const [id, pts] of r.points) r.points.set(id, Math.round(pts * r.multiplier));
  // Remember how everyone did, for the Bonus Stars finale
  if (!room.solo) (room.history = room.history || []).push({ mode: r.mode, base: Object.fromEntries(r.base), points: Object.fromEntries(r.points), stats: gameStats(r) });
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
  if (MODES[r.mode].ownEnd) return; // (this game ends itself, with its own moment first)
  const waiting = r.players.filter(id => {
    const p = room.players.get(id);
    return p && p.connections > 0 && !r.done.has(id);
  });
  if (waiting.length === 0) setTimer(room, quick(room, 1200), () => reveal(room));
}

function pickHost(room) {
  const host = room.players.get(room.hostId);
  if (host && host.connections > 0) return;
  const next = [...room.players.values()].find(p => p.connections > 0 && !p.bot); // bots never host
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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg' };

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

  // Daily solo: one player, one game, the same content for everyone that day
  solo(body) {
    const game = String(body.game || '');
    if (!SOLO_GAMES.includes(game) || !MODES[game]) return { error: 'That game isn\'t a daily yet.' };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(body.day)) ? String(body.day) : new Date().toISOString().slice(0, 10);
    const made = actions.create(body);
    const room = rooms.get(made.code);
    room.solo = { game, day };
    room.lineup = [game];
    // Test mode (fresh): a new random set every play; otherwise everyone gets the same set that day
    room.rng = seededRng(body.fresh ? `test:${game}:${Date.now()}:${Math.random()}` : `daily:${day}:${game}`);
    return made;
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
    if (room.botsOn) Bots.fill(room, MIN_SEATS); // bots on and fewer than four people? computer players take the empty seats
    for (const p of room.players.values()) { p.total = 0; p.prevTotal = 0; }
    room.history = [];
    startRound(room, 1);
    return { ok: true };
  },

  async act(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    enterRoom(room);
    const r = room.round;
    if (room.phase !== 'playing') return { error: 'Time is up.' };
    if (!r.players.includes(player.id)) return { error: 'You join in from the next game.' };
    const was = { k: SPEED_GAMES[r.mode] && SPEED_GAMES[r.mode](r) };
    let result = MODES[r.mode].act(r, player, body, room);
    if (was.k && result && !result.error && typeof result.then !== 'function') noteSpeed(r, player.id);
    if (result && typeof result.then === 'function') { result = await result; enterRoom(room); if (was.k && result && !result.error) noteSpeed(r, player.id); } // a Niche answer being checked
    if (room.round !== r || room.phase !== 'playing') return result.error ? result : { error: 'Time is up.' };
    if (!result.error && !result.quiet) {
      broadcast(room);
      maybeRevealEarly(room);
    }
    return result;
  },

  next(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    enterRoom(room);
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
    if (room.phase === 'vote') { if (room.vote.stage === 'voting') endVote(room); else startRound(room, room.vote.number, room.vote.result); return { ok: true }; }
    return { error: 'Nothing to move on to.' };
  },

  // The host turns computer players on or off in the lobby. On: they fill the room up to four seats right away.
  bots(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    if (room.solo) return { error: 'Daily games are just you.' };
    if (room.phase !== 'lobby' && room.phase !== 'final') return { error: 'Change that between shows.' };
    room.botsOn = !!body.on;
    Bots.fill(room, room.botsOn ? MIN_SEATS : 0);
    broadcast(room);
    return { ok: true, on: room.botsOn };
  },

  // Vote for the finale
  vote(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    const v = room.vote;
    if (room.phase !== 'vote' || !v || v.stage !== 'voting') return { error: 'Voting is closed.' };
    if (!FINALES[body.pick]) return { error: 'Pick one of the two.' };
    v.votes.set(player.id, body.pick);
    const waiting = connectedIds(room).filter(id => !v.votes.has(id));
    if (!waiting.length) setTimer(room, quick(room, 1200), () => endVote(room));
    broadcast(room);
    return { ok: true };
  },

  // The host turns games on or off in the lobby (the order stays the same).
  setLineup(body) {
    const { room, error } = hostOnly(body);
    if (error) return { error };
    if (room.phase !== 'lobby' && room.phase !== 'final') return { error: 'Change games between shows.' };
    const asked = Array.isArray(body.games) ? body.games.filter(id => LINEUP.includes(id)) : [];
    // ordered: play the games in the order given (a shuffled show); otherwise the usual order.
    // The finale (poker slot) always comes last.
    let lineup = body.ordered ? [...new Set(asked)] : LINEUP.filter(id => asked.includes(id));
    if (lineup.includes('poker')) lineup = lineup.filter(id => id !== 'poker').concat('poker');
    if (!lineup.length) return { error: 'Pick at least one game!' };
    room.lineup = lineup;
    broadcast(room);
    return { ok: true };
  },

  // Change your character: any time, but mostly while waiting in the lobby.
  // Emotes: jump, spin or dance in the lobby, between games and on the podium; everyone sees them
  emote(body) {
    const { room, player, error } = getRoomAndPlayer(body);
    if (error) return { error };
    if (!['jump', 'spin', 'dance'].includes(body.kind)) return { error: 'Unknown emote.' };
    const now = Date.now();
    if (player.emote && now - player.emote.at < 250) return { ok: true };
    player.emote = { kind: body.kind, at: now };
    broadcast(room);
    return { ok: true };
  },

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
  try { buf = await itunes.clip(r.songs[n].info.previewUrl); } catch { res.writeHead(302, { Location: r.songs[n].info.previewUrl, 'Cache-Control': 'no-store' }); return res.end(); } // the browser gets it straight from Apple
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
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  room.streams.add(res);
  player.connections++;
  pickHost(room);
  // A daily solo game starts as soon as its one player is connected
  if (room.solo && room.phase === 'lobby') startRound(room, 1);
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
      const result = await action(await readBody(req));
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
  // Face Mash uses ready-made merges now (public/faces), so no photos are fetched while running
}

Bots.attach({ rooms, actions });

module.exports = { server, rooms, actions, drawlineScore, MODES, LINEUP, matchAnswer, tuneMatch, personMatch, weeklyPairs, weekNumber };
