// Computer players for real (online) rooms. When a show starts with fewer than four people, bots fill the
// empty seats and play every game through the same rules as everyone else, each at its own skill level.
// (Practice mode has its own copy in practice/bots.js; these only drive the bots they made: player.bot.)
const DATASETS = require('./datasets');
const PROMPTS = require('./niche-prompts');
const Split = require('./public/js/shared/objects');
const Looks = require('./public/js/shared/looks');
const Poker = require('./public/js/shared/poker');

const ROSTER = [['Robo Rita', 0.8], ['Beep Boop Bob', 0.55], ['Captain Byte', 0.35], ['Sir Clanks', 0.65], ['Dot Matrix', 0.45]];
const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

let rooms = null, actions = null;
const state = new Map(); // room code → [{ id, name, skill, plans }]

function plan(bot, key, delayMs, fn) {
  if (bot.plans.has(key)) return;
  bot.plans.add(key);
  if (bot.plans.size > 4000) bot.plans = new Set([key]);
  setTimeout(() => { try { fn(); } catch (e) { /* a bot slip never breaks the room */ } }, Math.max(0, delayMs));
}

// Before a show: top the room up to `min` players, or send bots home if enough people are here now.
function fill(room, min = 4) {
  if (room.solo) return;
  const humans = [...room.players.values()].filter(p => !p.bot && p.connections > 0).length;
  const want = Math.max(0, min - humans);
  let mine = (state.get(room.code) || []).filter(b => room.players.has(b.id));
  while (mine.length > want) { const b = mine.pop(); room.players.delete(b.id); }
  const used = new Set([...room.players.values()].map(p => p.name));
  for (const [name, skill] of ROSTER) {
    if (mine.length >= want) break;
    if (used.has(name)) continue;
    const { playerId, error } = actions.join({ code: room.code, name, look: Looks.random(Math.floor(Math.random() * 1e9)) });
    if (error) break;
    const p = room.players.get(playerId);
    p.connections = 1; // always "here"
    p.bot = true;
    mine.push({ id: playerId, name, skill, plans: new Set() });
  }
  if (mine.length) state.set(room.code, mine); else state.delete(room.code);
}

function tickRoom(room, bots) {
  const code = room.code;
  const act = (bot, body) => Promise.resolve(actions.act({ code, playerId: bot.id, ...body })).catch(() => {});
  const r = room.round;
  if (room.phase === 'vote' && room.vote && room.vote.stage === 'voting') {
    for (const bot of bots) plan(bot, 'vote:' + room.vote.number + ':' + room.vote.deadline, rand(1500, 7000), () => {
      if (room.phase === 'vote') actions.vote({ code, playerId: bot.id, pick: Math.random() < 0.55 ? 'poker' : 'bonus' });
    });
    return;
  }
  if (room.phase !== 'playing' || !r) return;
  const now = Date.now();
  for (const bot of bots) {
    if (!r.players.includes(bot.id)) continue;
    const k = r.number + ':' + r.mode + ':';
    const s = bot.skill;
      switch (r.mode) {
        case 'drawline': {
          // Build each track: sharper bots stay closer to the real line, and bet bigger when they're good
          if (r.stage !== 'draw' || r.q < 0) break;
          const q = r.q;
          plan(bot, k + 't' + q, (r.drawStart - now) + rand(6000, 22000), () => {
            if (room.round !== r || r.q !== q || r.stage !== 'draw') return;
            const ds = DATASETS.find(d => d.id === r.charts[q]), range = ds.yMax - ds.yMin;
            const drift = gauss() * (1 - s) * 0.15 * range;
            const values = ds.y.slice(ds.reveal).map((v, i) => v + drift * (i + 1) / (ds.y.length - ds.reveal) + gauss() * (1 - s) * 0.08 * range);
            const bet = Math.random() < s * 0.5 ? 'allin' : Math.random() < 0.5 ? 'sure' : 'safe';
            act(bot, { q, values, bet });
          });
          break;
        }

        case 'oddone': {
          // Shared rounds: each bot spots it after a while; whoever is fastest wins the round
          if (r.stage !== 'hunt' || r.current < 0) break;
          const i = r.current;
          const finds = Math.random() < 0.4 + s * 0.5;
          if (finds) plan(bot, k + i, (r.huntStart - now) + rand(4000, 9000 + (1 - s) * 14000), () => {
            if (room.round === r && r.current === i && r.stage === 'hunt') act(bot, { round: i });
          });
          break;
        }

        case 'niche': {
          if (r.stage !== 'answer' || r.q < 0) break;
          const i = r.q, pid = r.prompts[i];
          plan(bot, k + 'n' + i, (r.qStart - now) + rand(3000, 14000 + (1 - s) * 10000), () => {
            if (room.round !== r || r.q !== i || r.stage !== 'answer') return;
            const list = PROMPTS.find(p => p.id === pid).answers;
            // Like people: mostly well-known answers, better bots reach a little deeper
            const rank = Math.min(list.length - 1, Math.floor(Math.pow(Math.random(), 2.2 - s) * Math.min(list.length, 60 + s * 340)));
            act(bot, { prompt: i, text: list[rank] });
          });
          break;
        }

        case 'typerace': {
          if (!r.raceStart || now < r.raceStart) break;
          const racer = r.racers.get(bot.id);
          if (racer && racer.finishTime != null) break;
          const text = r.passage, cps = (28 + s * 55) * 5 / 60;
          const target = Math.min(text.length, Math.floor(((now - r.raceStart) / 1000) * cps));
          let pos = target >= text.length ? text.length : text.lastIndexOf(' ', target) + 1;
          if (pos > ((racer && racer.pos) || 0)) act(bot, { pos, errors: Math.round((1 - s) * pos / 25) });
          break;
        }

        case 'slice': {
          const i = (r.cuts.get(bot.id) || []).length;
          if (i >= Split.CUTS) break;
          plan(bot, k + i, rand(4000, 9000), () => act(bot, { cut: i, line: botCut(Split.make(r.seed, i), s) }));
          break;
        }

        case 'spell': {
          // Turn-based: only the bot in the spotlight types, letter by letter, so you can watch.
          const i = r.turns.length - 1, t = r.turns[i];
          if (r.stage !== 'spell' || !t || t.player !== bot.id) break;
          const g = Math.max(0, ['3', '4', '5', '6', '7', '8'].indexOf(t.grade)) + (t.grade === 'champion' ? 6 : 0);
          const right = Math.random() < s + 0.5 - g * 0.09; // harder grades trip up the weaker spellers
          const w = t.word;
          const text = right ? w : w.length > 4 ? w.slice(0, 2) + w[3] + w[2] + w.slice(4) : w + 'e';
          const perKey = rand(110, 190) + (1 - s) * 120;
          const start = (t.spellStart - now) + rand(250, 900);
          const still = () => room.round === r && r.turns.length - 1 === i && r.stage === 'spell';
          for (let n = 1; n <= text.length; n++) {
            plan(bot, k + 'bee' + i + ':' + n, start + n * perKey, () => { if (still()) act(bot, { type: 'typing', turn: i, text: text.slice(0, n) }); });
          }
          plan(bot, k + 'bee' + i + ':go', start + text.length * perKey + rand(200, 500), () => { if (still()) act(bot, { type: 'submit', turn: i, text }); });
          break;
        }

        case 'hockey': {
          // Air hockey: guard the slot, and when the puck is on our side, come from behind it and smack it.
          if (!r.mallets || r.stage !== 'play') break;
          const me = r.mallets.get(bot.id), puck = r.puck;
          if (!me || now - (bot.hkAt || 0) < 60 + (1 - s) * 120) break;
          bot.hkAt = now;
          const W = 1000, Hh = 520, red = me.team === 'red';
          const ourSide = red ? puck.x < W / 2 : puck.x > W / 2;
          let tx, ty;
          if (ourSide) {
            const theirX = red ? W + 40 : -40, gy = Hh / 2 + rand(-60, 60);
            const gx = theirX - puck.x, gyy = gy - puck.y, gd = Math.hypot(gx, gyy) || 1;
            const close = Math.hypot(me.x - puck.x, me.y - puck.y) < 60;
            const k = close ? -60 : 36;
            tx = puck.x - gx / gd * k + puck.vx * 0.05; ty = puck.y - gyy / gd * k + puck.vy * 0.05;
          } else {
            tx = red ? 90 + s * 60 : W - 90 - s * 60; ty = Hh / 2 + Math.max(-85, Math.min(85, puck.y - Hh / 2));
          }
          act(bot, { x: tx + rand(-20, 20) * (1 - s), y: ty + rand(-20, 20) * (1 - s) });
          break;
        }

        case 'kickoff': {
          if (!r.ents || (r.stage !== 'kick' && r.stage !== 'run')) break;
          const me = r.ents.get(bot.id);
          if (!me || now - (bot.krAt || 0) < 90 + (1 - s) * 140) break;
          bot.krAt = now;
          const ret = r.ents.get(r.returner);
          let tx, ty;
          if (me.role === 'ret') {
            if (!r.caught) { tx = r.kick.to[0]; ty = r.kick.to[1]; }
            else {
              // Run for the end zone, cutting away from the nearest tackler and spinning when one gets close
              const near = [...r.ents.values()].filter(e => e.role === 'def').sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
              tx = me.x + 200; ty = me.y;
              if (near) {
                const dx = near.x - me.x, dy = near.y - me.y, d = Math.hypot(dx, dy);
                if (d < 220 && dx > -30) ty = me.y - Math.sign(dy || 1) * 160 * s + rand(-40, 40);
                if (d < 55 && Math.random() < 0.3 + s * 0.5) act(bot, { type: 'spin' });
                if (d < 160 && Math.random() < 0.05 + s * 0.1) act(bot, { type: 'burst' });
              }
              ty = Math.max(40, Math.min(720, ty));
            }
          } else {
            const lead = r.caught ? 0.2 + s * 0.3 : 0;
            tx = r.caught ? ret.x + ret.vx * lead : r.kick.to[0] + 150; ty = r.caught ? ret.y + ret.vy * lead : r.kick.to[1];
            if (r.caught && Math.hypot(ret.x - me.x, ret.y - me.y) < 70 && Math.random() < 0.08 + s * 0.12) act(bot, { type: 'spin' });
          }
          const dx = tx - me.x, dy = ty - me.y, dd = Math.hypot(dx, dy) || 1;
          act(bot, { type: 'move', x: dx / dd, y: dy / dd });
          break;
        }

        case 'pitch': {
          if (r.stage !== 'answer') break;
          const i = r.q, hz = r.pitches[i];
          plan(bot, k + 'p' + i, rand(3000, 11000), () => {
            if (room.round !== r || r.q !== i || r.stage !== 'answer') return;
            const off = gauss() * (0.6 + (1 - s) * 2.6) * [1, 1.4, 1.7][i]; // semitones off (the later notes are harder)
            act(bot, { pitch: i, hz: Math.max(100, Math.min(1000, hz * Math.pow(2, off / 12))) });
          });
          break;
        }

        case 'ballpark': {
          if (r.stage !== 'answer') break;
          const i = r.q, answer = r.questions[i].answer;
          plan(bot, k + 'b' + i, (r.qStart - now) + rand(4000, 15000), () => {
            if (room.round !== r || r.q !== i || r.stage !== 'answer') return;
            // Off by a random factor: sharper bots are usually within 2×, weaker ones can be 10× off
            const guess = answer * Math.pow(10, gauss() * (0.15 + (1 - s) * 0.5));
            const tidy = Number(guess.toPrecision(guess > 1000 ? 2 : 3));
            act(bot, { q: i, value: Math.max(1, tidy) });
          });
          break;
        }

        case 'poker': {
          // Hold'em: bet on how strong two cards plus the board are (sharper bots bet bolder), the odd bluff,
          // and call a raise when the hand is worth it or the price is small
          const hand = r.hand, h = r.h;
          if (!hand || h == null || h < 0 || hand.folded.has(bot.id)) break;
          const hole = hand.hole.get(bot.id), board = hand.board.slice(0, [0, 3, 4][hand.street] ?? 5);
          const strength = () => {
            if (!board.length) {
              const [a, b] = hole.map(Poker.rank);
              return a === b ? 0.55 + a / 40 : (Math.max(a, b) + Math.min(a, b) / 2) / 30 + (hole[0][1] === hole[1][1] ? 0.08 : 0);
            }
            const e = Poker.best(hole.concat(board));
            const usesMine = e.cards.some(c => hole.includes(c)), boardOnly = Poker.best(board.length >= 5 ? board : board).cat;
            return Math.min(1, [0.15, 0.45, 0.65, 0.78, 0.85, 0.88, 0.94, 0.98, 1, 1][e.cat] - (usesMine && e.cat > boardOnly ? 0 : 0.2));
          };
          const left = (hand.stack.get(bot.id) || 0) - (hand.put.get(bot.id) || 0);
          if (r.stage === 'bet' && hand.acting.includes(bot.id) && !hand.choice.has(bot.id)) plan(bot, k + 'pb' + h + hand.street, (r.stageStart - now) + rand(2000, 9000), () => {
            if (room.round !== r || r.h !== h || r.stage !== 'bet' || hand.choice.has(bot.id)) return;
            const st = strength() * (0.8 + s * 0.4) * rand(0.75, 1.2);
            const bluff = Math.random() < 0.1;
            const share = bluff ? 0.25 : st > 0.9 ? rand(0.4, 1) : st > 0.7 ? rand(0.12, 0.35) : st > 0.5 ? rand(0, 0.12) : 0;
            act(bot, { type: 'bet', h, amount: Math.round(left * share / 5) * 5 });
          });
          if (r.stage === 'call' && hand.toCall.includes(bot.id) && !hand.choice.has(bot.id)) plan(bot, k + 'pc' + h + hand.street, (r.stageStart - now) + rand(1500, 6000), () => {
            if (room.round !== r || r.h !== h || r.stage !== 'call' || hand.choice.has(bot.id)) return;
            const owe = hand.price - (hand.streetPut.get(bot.id) || 0), cost = owe / Math.max(1, left + owe);
            act(bot, { type: 'bet', h, move: strength() * rand(0.8, 1.3) > cost + 0.25 || cost < 0.08 ? 'call' : 'fold' });
          });
          break;
        }
        case 'clout': {
          // Sharper bots usually know which is bigger; everyone gets shakier as the gaps close
          if (r.stage !== 'pick' || !r.alive.has(bot.id)) break;
          const n = r.n;
          plan(bot, k + 'c' + n, (r.pickStart - now) + rand(1500, 6500), () => {
            if (room.round !== r || r.n !== n || r.stage !== 'pick') return;
            const truth = r.challenger.views > r.champ.views ? 'higher' : 'lower';
            const gap = Math.abs(Math.log10(r.challenger.views / r.champ.views));
            const right = Math.random() < 0.5 + Math.min(0.45, gap * (0.6 + s * 0.6));
            act(bot, { n, pick: right ? truth : truth === 'higher' ? 'lower' : 'higher' });
          });
          break;
        }

        case 'who': {
          if (r.stage !== 'play' || now < r.startAt) break;
          const cat = r.cat, facts = Object.fromEntries(cat.cards.map(c => [c.name, c.tags]));
          // Answer other players' own questions: match the words to a quick question about their card
          for (const a of r.asks.values()) {
            if (a.closed || a.from === bot.id || a.answers.has(bot.id)) continue;
            plan(bot, k + 'ans' + a.id, rand(1500, 5000), () => {
              if (a.closed) return;
              const words = s2 => new Set(s2.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length > 3 && !['they', 'their', 'from', 'with', 'have', 'does', 'were', 'what', 'this', 'that', 'main', 'colors', 'usually'].includes(w)));
              const asked = words(a.text);
              let best = null, bestN = 0;
              for (const q of cat.questions) { const n = [...words(q.text)].filter(w => asked.has(w) || asked.has(w.replace(/s$/, ''))).length; if (n > bestN) { best = q; bestN = n; } }
              const card = facts[r.cards.get(a.from)] || [];
              act(bot, { type: 'answer', ask: a.id, value: best ? (card.includes(best.key) ? 'yes' : 'no') : 'kinda' });
            });
          }
          if (r.done.has(bot.id)) break;
          // Ask the question that splits what's left best (weaker bots pick worse ones), then guess
          // Taking turns (with friends): only on our turn; ask one question, then guess or pass
          const turns = !!r.turnOrder;
          if (turns && r.turnOrder[r.turnIdx] !== bot.id) break;
          // The long out-loud lists have nothing for a bot to reason with: it "listens", then either works it out or passes
          if (cat.verbal) {
            plan(bot, k + 'turn' + r.turnNo, rand(3000, 5500), () => {
              if (room.round !== r || r.turnOrder[r.turnIdx] !== bot.id) return;
              const taken = (r.turns.get(bot.id) || 0) + 1;
              if (Math.random() < Math.min(0.85, taken * 0.07 * (0.6 + s))) act(bot, { type: 'guess', name: r.cards.get(bot.id) });
              else act(bot, { type: 'endTurn', turnNo: r.turnNo });
            });
            break;
          }
          const n = r.asked.get(bot.id) || 0, wrong = r.wrong.get(bot.id) || 0;
          plan(bot, turns ? k + 'turn' + r.turnNo : k + 'q' + n + ':' + wrong, turns ? rand(2500, 4500) : rand(2600, 6500) / (0.6 + s), () => {
            if (turns && (room.round !== r || r.turnOrder[r.turnIdx] !== bot.id)) return;
            const turnNo = r.turnNo, pass = () => setTimeout(() => { if (room.round === r && r.turnNo === turnNo) act(bot, { type: 'endTurn', turnNo }); }, rand(2500, 4500));
            if (room.round !== r || r.stage !== 'play' || r.done.has(bot.id)) return;
            const mine = r.feed.filter(f => f.who === bot.id);
            const answers = Object.fromEntries(mine.filter(f => f.kind === 'quick').map(f => [f.key, f.a]));
            const tried = new Set(mine.filter(f => f.kind === 'guess').map(f => f.guess));
            const left = cat.cards.map(c => c.name).filter(nm => !tried.has(nm) && Object.entries(answers).every(([key, v]) => (v === 'yes') === facts[nm].includes(key)));
            if (left.length <= 1 || (left.length === 2 && Math.random() < 0.5) || (left.length <= 3 && Math.random() < 0.25 * (1 - s))) {
              act(bot, { type: 'guess', name: left[Math.floor(Math.random() * left.length)] || cat.cards[0].name });
              return;
            }
            if (turns && !cat.questions.some(q => !(q.key in answers))) return pass();
            const open = cat.questions.filter(q => !(q.key in answers));
            const split = q => Math.abs(left.filter(nm => facts[nm].includes(q.key)).length - left.length / 2);
            const ranked = open.slice().sort((a, b) => split(a) - split(b));
            const q = ranked[Math.random() < s ? 0 : Math.floor(Math.random() * Math.min(ranked.length, 4))];
            if (q) act(bot, { type: 'ask', key: q.key });
            if (turns) pass();
          });
          break;
        }

        case 'faces': {
          if (r.stage !== 'look' || r.current < 0) break;
          const i = r.current, pair = r.pairs[i];
          pair.forEach((person, j) => {
            const knows = Math.random() < 0.3 + s * 0.6;
            plan(bot, k + i + ':' + j, (r.pairStart - now) + rand(3000, 6000 + (1 - s) * 16000), () => {
              if (knows && room.round === r && r.current === i && r.stage === 'look') act(bot, { pair: i, guess: person.name });
            });
          });
          break;
        }
        case 'clock': {
          // Hold for about as long as the light was on: sharper bots have a better inner clock
          if (r.stage !== 'hold' || r.q < 0) break;
          const i = r.q, target = r.durs[i] * 1000;
          const ms = Math.max(60, target * (1 + gauss() * (0.04 + (1 - s) * 0.16)));
          plan(bot, k + 'd' + i, rand(400, 1500) + ms, () => {
            if (room.round === r && r.q === i && r.stage === 'hold') act(bot, { r: i, ms });
          });
          break;
        }

        case 'gavel': {
          if (r.stage !== 'bid' || r.q < 0) break;
          const i = r.q, price = r.lots[i].price;
          plan(bot, k + 'g' + i, ((r.qStart || now) - now) + rand(4000, 16000), () => {
            if (room.round !== r || r.q !== i || r.stage !== 'bid') return;
            const guess = price * Math.pow(10, gauss() * (0.08 + (1 - s) * 0.3));
            act(bot, { q: i, value: Math.max(1000, Number(guess.toPrecision(2))) });
          });
          break;
        }

        case 'tune': {
          // Some songs they know, some they don't; the ones they know they shout out after a few seconds
          if (r.stage !== 'listen' || r.current < 0 || !r.songs[r.current]) break;
          const i = r.current, song = r.songs[i];
          if (Math.random() < 0.3 + s * 0.5) plan(bot, k + 's' + i, ((r.songStart || now) - now) + rand(2500, 6000 + (1 - s) * 14000), () => {
            if (room.round === r && r.current === i && r.stage === 'listen') act(bot, { song: i, guess: song.answer });
          });
          else plan(bot, k + 's' + i, 0, () => {});
          break;
        }
      }
    }
  }

// A cut that splits the weight about evenly, with some wobble depending on skill.
function botCut(obj, skill) {
  const ang = Math.random() * Math.PI, dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  const pts = obj.parts.filter(p => p.density > 0).flatMap(p => p.world);
  const proj = pts.map(([x, y]) => x * nx + y * ny);
  let lo = Math.min(...proj), hi = Math.max(...proj);
  const lineAt = o => [nx * o - dx * 2000, ny * o - dy * 2000, nx * o + dx * 2000, ny * o + dy * 2000];
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2, c = Split.cut(obj, ...lineAt(mid));
    // leftShare grows as the line moves one way; steer toward 50/50
    const probe = Split.cut(obj, ...lineAt(mid + 1));
    const rising = probe.leftShare > c.leftShare;
    if ((c.leftShare < 0.5) === rising) lo = mid; else hi = mid;
  }
  const spread = Math.max(...proj) - Math.min(...proj);
  return lineAt((lo + hi) / 2 + gauss() * (1 - skill) * 0.12 * spread);
}


function tick() {
  for (const [code, bots] of state) {
    const room = rooms.get(code);
    if (!room) { state.delete(code); continue; }
    try { tickRoom(room, bots.filter(b => room.players.has(b.id))); } catch (e) { /* keep going */ }
  }
}

function attach(engine) {
  rooms = engine.rooms; actions = engine.actions;
  const t = setInterval(tick, 250);
  if (t.unref) t.unref();
}

module.exports = { attach, fill };
