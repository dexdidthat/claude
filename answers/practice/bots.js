// Practice mode: three computer players who join your room and play every game,
// each at a different skill level. They play through the real game rules.
(() => {
  const { engine, load } = window.PracticeEngine;
  const DATASETS = load('datasets'), PROMPTS = load('niche-prompts'), Split = load('public/js/shared/objects'), Looks = load('public/js/shared/looks');
  const BOTS = [['Robo Rita', 0.8], ['Beep Boop Bob', 0.55], ['Captain Byte', 0.3]]; // name, skill 0–1
  const rand = (a, b) => a + Math.random() * (b - a);
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let bots = [];
  let code = null;

  const act = (bot, body) => engine.actions.act({ code, playerId: bot.id, ...body });
  // Do something once, after a delay, for a given key (so each move is only planned once).
  function plan(bot, key, delayMs, fn) {
    if (bot.plans.has(key)) return;
    bot.plans.add(key);
    setTimeout(fn, Math.max(0, delayMs));
  }

  function addBots(room) {
    code = room.code;
    bots = BOTS.map(([name, skill]) => {
      const { playerId } = engine.actions.join({ code, name, look: Looks.random(Math.floor(Math.random() * 1e9)) });
      room.players.get(playerId).connections = 1; // "connected"
      return { id: playerId, name, skill, plans: new Set() };
    });
    engine.actions.look({ code, playerId: bots[0].id, look: {} }); // nudge everyone's screen
  }

  function tick() {
    if (!window.A || !A.session) return;
    const room = engine.rooms.get(A.session.code);
    if (!room) return;
    if (code !== room.code) addBots(room);
    const r = room.round;
    if (room.phase !== 'playing' || !r) return;
    const now = Date.now();
    for (const bot of bots) {
      if (!r.players.includes(bot.id)) continue;
      const k = r.number + ':' + r.mode + ':';
      const s = bot.skill;
      switch (r.mode) {
        case 'drawline': plan(bot, k, rand(6000, 20000), () => {
          const ds = DATASETS.find(d => d.id === r.datasetId), range = ds.yMax - ds.yMin;
          const drift = gauss() * (1 - s) * 0.15 * range;
          const values = ds.y.slice(ds.reveal).map((v, i) => v + drift * (i + 1) / (ds.y.length - ds.reveal) + gauss() * (1 - s) * 0.08 * range);
          act(bot, { values });
        }); break;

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
            // Better bots reach for deeper cuts
            const rank = Math.min(list.length - 1, Math.max(0, Math.floor((s * 0.8 + rand(-0.25, 0.25)) * list.length)));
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
          // Every 150ms or so: chase the puck, carry it at the net, shoot when close.
          if (!r.skaters || r.stage !== 'play') break;
          const me = r.skaters.get(bot.id), puck = r.puck;
          if (!me || now - (bot.hkAt || 0) < 150 + (1 - s) * 150) break;
          bot.hkAt = now;
          const goalX = me.team === 'red' ? 974 : 26;
          let tx = puck.x, ty = puck.y;
          if (puck.owner === bot.id) {
            tx = goalX; ty = 280 + rand(-60, 60);
            if (Math.abs(me.x - goalX) < 230 + s * 80 && Math.random() < 0.5 + s * 0.4) {
              // Aim for the side of the net the goalie isn't covering
              const gy = r.goalies[me.team === 'red' ? 'blue' : 'red'].y, aimY = gy > 280 ? 280 - 52 : 280 + 52;
              const ax = goalX - me.x, ay = aimY + rand(-25, 25) * (1 - s) - me.y, am = Math.hypot(ax, ay);
              act(bot, { type: 'move', x: ax / am, y: ay / am }); act(bot, { type: 'shoot' }); break;
            }
          } else if (puck.owner && r.skaters.get(puck.owner).team === me.team) {
            tx = (puck.x + goalX) / 2; ty = puck.y < 280 ? 400 : 160;
          } else if (puck.owner && Math.hypot(puck.x - me.x, puck.y - me.y) < 70 && Math.random() < 0.15 + s * 0.2) act(bot, { type: 'check' });
          const dx = tx - me.x + rand(-30, 30) * (1 - s), dy = ty - me.y + rand(-30, 30) * (1 - s), dd = Math.hypot(dx, dy) || 1;
          const sp = 0.7 + s * 0.3;
          act(bot, { type: 'move', x: dx / dd * sp, y: dy / dd * sp });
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

  setInterval(tick, 250);
})();
