'use strict';

/* =========================================================================
   PPL Tracker — everything runs in the browser and saves to localStorage.
   ========================================================================= */

const STORE_KEY = 'ppl-tracker-v1';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TYPES = {
  push: { label: 'Push', muscles: 'Chest · Shoulders · Triceps' },
  pull: { label: 'Pull', muscles: 'Back · Rear delts · Biceps' },
  legs: { label: 'Legs', muscles: 'Quads · Hamstrings · Glutes · Calves' },
};
const ROTATIONS = {
  'push,pull,legs': 'Push → Pull → Legs',
  'pull,push,legs': 'Pull → Push → Legs',
  'legs,push,pull': 'Legs → Push → Pull',
};
const DAY_PRESETS = {
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
};

// Exercises in the same `group` are swap-in alternatives for each other.
const LIBRARY = [
  // push
  { name: 'Barbell Bench Press', day: 'push', group: 'chest-flat', compound: true },
  { name: 'Dumbbell Bench Press', day: 'push', group: 'chest-flat', compound: true },
  { name: 'Machine Chest Press', day: 'push', group: 'chest-flat', compound: true },
  { name: 'Incline Dumbbell Press', day: 'push', group: 'chest-incline', compound: true },
  { name: 'Incline Barbell Bench', day: 'push', group: 'chest-incline', compound: true },
  { name: 'Incline Smith Press', day: 'push', group: 'chest-incline', compound: true },
  { name: 'Overhead Press', day: 'push', group: 'shoulder-press', compound: true },
  { name: 'Seated DB Shoulder Press', day: 'push', group: 'shoulder-press', compound: true },
  { name: 'Machine Shoulder Press', day: 'push', group: 'shoulder-press', compound: true },
  { name: 'Lateral Raise', day: 'push', group: 'side-delt' },
  { name: 'Cable Lateral Raise', day: 'push', group: 'side-delt' },
  { name: 'Machine Lateral Raise', day: 'push', group: 'side-delt' },
  { name: 'Cable Fly', day: 'push', group: 'chest-fly' },
  { name: 'Pec Deck', day: 'push', group: 'chest-fly' },
  { name: 'Triceps Pushdown', day: 'push', group: 'triceps' },
  { name: 'Overhead Cable Extension', day: 'push', group: 'triceps' },
  { name: 'Skull Crushers', day: 'push', group: 'triceps' },
  { name: 'Dips', day: 'push', group: 'triceps', compound: true },
  // pull
  { name: 'Pull-Up', day: 'pull', group: 'vertical-pull', compound: true },
  { name: 'Lat Pulldown', day: 'pull', group: 'vertical-pull', compound: true },
  { name: 'Single-Arm Pulldown', day: 'pull', group: 'vertical-pull', compound: true },
  { name: 'Barbell Row', day: 'pull', group: 'horizontal-row', compound: true },
  { name: 'Chest-Supported Row', day: 'pull', group: 'horizontal-row', compound: true },
  { name: 'Seated Cable Row', day: 'pull', group: 'horizontal-row', compound: true },
  { name: 'One-Arm Dumbbell Row', day: 'pull', group: 'horizontal-row', compound: true },
  { name: 'Face Pull', day: 'pull', group: 'rear-delt' },
  { name: 'Reverse Pec Deck', day: 'pull', group: 'rear-delt' },
  { name: 'Barbell Curl', day: 'pull', group: 'biceps' },
  { name: 'Dumbbell Curl', day: 'pull', group: 'biceps' },
  { name: 'Cable Curl', day: 'pull', group: 'biceps' },
  { name: 'Hammer Curl', day: 'pull', group: 'brachialis' },
  { name: 'Preacher Curl', day: 'pull', group: 'brachialis' },
  // legs
  { name: 'Back Squat', day: 'legs', group: 'squat', compound: true, lower: true },
  { name: 'Hack Squat', day: 'legs', group: 'squat', compound: true, lower: true },
  { name: 'Front Squat', day: 'legs', group: 'squat', compound: true, lower: true },
  { name: 'Romanian Deadlift', day: 'legs', group: 'hinge', compound: true, lower: true },
  { name: 'Deadlift', day: 'legs', group: 'hinge', compound: true, lower: true },
  { name: 'Stiff-Leg Deadlift', day: 'legs', group: 'hinge', compound: true, lower: true },
  { name: 'Leg Press', day: 'legs', group: 'quad-2', compound: true, lower: true },
  { name: 'Bulgarian Split Squat', day: 'legs', group: 'quad-2', compound: true },
  { name: 'Walking Lunge', day: 'legs', group: 'quad-2', compound: true },
  { name: 'Lying Leg Curl', day: 'legs', group: 'hamstring' },
  { name: 'Seated Leg Curl', day: 'legs', group: 'hamstring' },
  { name: 'Leg Extension', day: 'legs', group: 'quad-iso' },
  { name: 'Standing Calf Raise', day: 'legs', group: 'calves' },
  { name: 'Seated Calf Raise', day: 'legs', group: 'calves' },
];

// [name, sets, repMin, repMax]
const DEFAULT_TEMPLATES = {
  push: [
    ['Barbell Bench Press', 3, 5, 8],
    ['Overhead Press', 3, 6, 10],
    ['Incline Dumbbell Press', 3, 8, 12],
    ['Lateral Raise', 3, 12, 15],
    ['Triceps Pushdown', 3, 10, 15],
  ],
  pull: [
    ['Pull-Up', 3, 5, 10],
    ['Barbell Row', 3, 6, 10],
    ['Lat Pulldown', 3, 8, 12],
    ['Face Pull', 3, 12, 15],
    ['Barbell Curl', 3, 8, 12],
    ['Hammer Curl', 2, 10, 12],
  ],
  legs: [
    ['Back Squat', 3, 5, 8],
    ['Romanian Deadlift', 3, 6, 10],
    ['Leg Press', 3, 10, 15],
    ['Lying Leg Curl', 3, 10, 15],
    ['Standing Calf Raise', 4, 10, 15],
  ],
};

/* ---------- helpers ---------- */

const $ = (sel) => document.querySelector(sel);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const libFor = (name) => LIBRARY.find((l) => l.name.toLowerCase() === String(name).toLowerCase());
const keyOf = (name) => String(name).trim().toLowerCase();

function dateStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function parseDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function prettyDate(s) {
  return parseDate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
function fmtW(w, p) {
  if (!w) return 'BW';
  return `${+w.toFixed(1)} ${p.units}`;
}
function roundTo(x, step) { return Math.round(x / step) * step; }
const e1rm = (w, r) => (r <= 1 ? w : w * (1 + r / 30)); // Epley

/* ---------- state ---------- */

let state = load();
const ui = { tab: 'today', planDay: 'push', progEx: null, swap: null, summary: null, theme: state.theme || 'auto' };

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* storage unavailable or corrupt — start fresh */ }
  return { profiles: {}, activeId: null, theme: 'auto' };
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { toast('Could not save — storage is full or blocked'); }
}
const P = () => state.profiles[state.activeId];

function defaultInc(units, lib) {
  if (lib && lib.lower) return units === 'kg' ? 5 : 10;
  return units === 'kg' ? 2.5 : 5;
}
function makeExercise(name, sets, repMin, repMax, units) {
  return { id: uid(), name, sets, repMin, repMax, inc: defaultInc(units, libFor(name)) };
}
function newProfile(name, units, daysPerWeek) {
  const templates = {};
  for (const t of Object.keys(DEFAULT_TEMPLATES)) {
    templates[t] = DEFAULT_TEMPLATES[t].map(([n, s, a, b]) => makeExercise(n, s, a, b, units));
  }
  const days = [false, false, false, false, false, false, false];
  for (const d of DAY_PRESETS[daysPerWeek] || DAY_PRESETS[6]) days[d] = true;
  return {
    id: uid(),
    name,
    units,
    restSec: 120,
    schedule: { days, rotation: ['push', 'pull', 'legs'] },
    templates,
    logs: [],
    session: null,
    body: { sex: 'm', age: '', heightCm: '', weight: '', goal: 'maintain' },
    food: {},
  };
}

/* =========================================================================
   Progression engine
   Double progression: work inside a rep range; once every set hits the top
   of the range, add weight. If you've sat at one weight for 3+ sessions,
   it nudges you to go for the next weight — or to deload if you're stuck.
   ========================================================================= */

function history(p, name) {
  const k = keyOf(name);
  const out = [];
  for (const log of [...p.logs].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of log.entries) {
      if (keyOf(e.name) === k && e.sets.length) out.push({ date: log.date, sets: e.sets });
    }
  }
  return out;
}
const topWeight = (sets) => Math.max(...sets.map((s) => s.w));

function suggest(p, ex) {
  const h = history(p, ex.name);
  const step = p.units === 'kg' ? 2.5 : 5;
  const inc = ex.inc || step;
  const repsFor = (n) => Array.from({ length: ex.sets }, () => n);

  if (!h.length) {
    return {
      action: 'start', weight: null, reps: repsFor(ex.repMax),
      title: 'First time',
      note: `Pick a weight you could do for about ${ex.repMax + 2} reps with clean form. Log it and I'll take it from there.`,
    };
  }

  const last = h[h.length - 1];
  const top = topWeight(last.sets);
  const work = last.sets.filter((s) => s.w === top);
  const minReps = Math.min(...work.map((s) => s.r));
  let streak = 0;
  for (let i = h.length - 1; i >= 0 && topWeight(h[i].sets) === top; i--) streak++;
  const lastReps = work.map((s) => s.r).join(', ');

  if (work.length >= ex.sets && minReps >= ex.repMax) {
    return {
      action: 'increase', weight: top + inc, reps: repsFor(ex.repMin),
      title: `Go for ${fmtW(top + inc, p)}`,
      note: `You hit ${ex.repMax}+ reps on every set at ${fmtW(top, p)} (${lastReps}). Add weight and aim for ${ex.repMin}+ reps.`,
    };
  }
  if (streak >= 3 && minReps >= ex.repMin) {
    return {
      action: 'push', weight: top + inc, reps: repsFor(ex.repMin),
      title: `Time to try ${fmtW(top + inc, p)}`,
      note: `You've been at ${fmtW(top, p)} for ${streak} sessions. You're strong enough — go for the next weight this week, even if it's only ${ex.repMin} reps.`,
    };
  }
  if (streak >= 3) {
    const lighter = Math.max(0, roundTo(top * 0.9, step));
    return {
      action: 'deload', weight: lighter, reps: repsFor(Math.min(ex.repMax, ex.repMin + 2)),
      title: `Reset to ${fmtW(lighter, p)}`,
      note: `Stuck at ${fmtW(top, p)} for ${streak} sessions. Drop ~10%, build back up with good reps and you'll pass it. Swapping to a variation (Plan tab) also works.`,
    };
  }
  const targets = Array.from({ length: ex.sets }, (_, i) => clamp((work[i] ? work[i].r : minReps) + 1, ex.repMin, ex.repMax));
  return {
    action: 'build', weight: top, reps: targets,
    title: `Stay at ${fmtW(top, p)}, beat your reps`,
    note: `Last time: ${lastReps}. Aim for ${targets.join(', ')} — once every set hits ${ex.repMax}, you move up.`,
  };
}

function bestE1rm(p, name) {
  let best = 0;
  for (const s of history(p, name)) for (const set of s.sets) best = Math.max(best, e1rm(set.w, set.r));
  return best;
}

/* ---------- schedule ---------- */

function sortedLogs(p) { return [...p.logs].sort((a, b) => a.date.localeCompare(b.date)); }
function nextType(p) {
  const rot = p.schedule.rotation;
  const logs = sortedLogs(p);
  if (!logs.length) return rot[0];
  const i = rot.indexOf(logs[logs.length - 1].type);
  return rot[(i + 1) % rot.length];
}
function weekPlan(p) {
  const rot = p.schedule.rotation;
  const today = dateStr();
  const doneToday = p.logs.find((l) => l.date === today);
  let idx = rot.indexOf(nextType(p));
  const out = [];
  for (let d = 0; d < 7; d++) {
    const date = new Date();
    date.setDate(date.getDate() + d);
    const item = { date: dateStr(date), dow: date.getDay(), today: d === 0 };
    if (d === 0 && doneToday) {
      item.type = doneToday.type;
      item.done = true;
    } else if (p.schedule.days[item.dow]) {
      item.type = rot[idx % rot.length];
      idx++;
    }
    out.push(item);
  }
  return out;
}

/* =========================================================================
   Rendering
   ========================================================================= */

function render() {
  if (ui.theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = ui.theme;
  const p = P();
  $('#tabbar').hidden = !p;
  $('#profileChip').hidden = !p;
  if (!p) { $('#app').innerHTML = viewOnboarding(); return; }
  $('#profileChip').textContent = `👤 ${p.name}`;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const views = { today: viewToday, plan: viewPlan, progress: viewProgress, diet: viewDiet, profile: viewProfile };
  $('#app').innerHTML = (p.session && ui.tab === 'today') ? viewSession(p) : views[ui.tab](p);
}

function viewOnboarding() {
  return `
  <h1>Train smarter, not just harder.</h1>
  <p class="muted">Track your push / pull / legs days, and get told exactly when it's time to go for a new weight.</p>
  <form class="card stack" data-form="onboard">
    <label class="field"><span>Your name</span><input type="text" name="name" required maxlength="30" placeholder="e.g. Alex" autocomplete="given-name"></label>
    <div>
      <label class="field"><span>Units</span></label>
      <div class="seg" data-seg="units">
        <button type="button" class="on" data-val="lb">Pounds (lb)</button>
        <button type="button" data-val="kg">Kilograms (kg)</button>
      </div>
    </div>
    <div>
      <label class="field"><span>How many days a week can you usually train?</span></label>
      <div class="seg" data-seg="days">
        <button type="button" data-val="3">3</button>
        <button type="button" data-val="4">4</button>
        <button type="button" data-val="5">5</button>
        <button type="button" class="on" data-val="6">6</button>
      </div>
      <p class="tiny muted" style="margin-top:6px">Don't stress — your schedule can change any week. The app just picks up the next day in the rotation.</p>
    </div>
    <button class="btn primary block" type="submit">Let's go</button>
  </form>
  ${Object.keys(state.profiles).length ? '' : `<p class="small muted">Sharing a phone or laptop with friends? Everyone can make their own profile from the <b>Me</b> tab.</p>`}`;
}

function viewToday(p) {
  const plan = weekPlan(p);
  const today = plan[0];
  const next = nextType(p);
  const upcoming = plan.find((d) => d.type && !d.done);
  let hero;

  if (ui.summary) {
    const s = ui.summary;
    hero = `
    <section class="card hero ${s.type}">
      <span class="tag ${s.type}">${TYPES[s.type].label} done</span>
      <h1>Nice work 💪</h1>
      <p class="muted">${s.sets} sets · ${Math.round(s.volume).toLocaleString()} ${p.units} total volume</p>
      ${s.prs.length ? `<div class="advice increase"><strong>🏆 New PR${s.prs.length > 1 ? 's' : ''}!</strong>${s.prs.map(esc).join('<br>')}</div>` : ''}
      <button class="btn block" data-action="dismiss-summary">Done</button>
    </section>`;
  } else if (today.done) {
    hero = `
    <section class="card hero ${today.type}">
      <span class="tag ${today.type}">Done today</span>
      <h1>${TYPES[today.type].label} day is in the books.</h1>
      <p class="muted">Rest, eat, sleep. ${upcoming ? `Next up: <b>${TYPES[upcoming.type].label}</b> ${upcoming.today ? 'today' : 'on ' + DAYS[upcoming.dow]}.` : ''}</p>
    </section>`;
  } else if (today.type) {
    hero = `
    <section class="card hero ${today.type}">
      <span class="tag ${today.type}">Today</span>
      <h1>${TYPES[today.type].label} day</h1>
      <p class="muted">${TYPES[today.type].muscles} · ${p.templates[today.type].length} exercises</p>
      <button class="btn ${today.type} block" data-action="start" data-type="${today.type}">Start ${TYPES[today.type].label} workout</button>
    </section>`;
  } else {
    hero = `
    <section class="card hero">
      <span class="tag">Rest day</span>
      <h1>Recover today.</h1>
      <p class="muted">${upcoming ? `Next up: <b>${TYPES[upcoming.type].label}</b> on ${DAYS[upcoming.dow]}.` : 'No training days scheduled — set them in the Plan tab.'} Schedule changed? Train anyway:</p>
      <button class="btn ${next} block" data-action="start" data-type="${next}">Start ${TYPES[next].label} workout</button>
    </section>`;
  }

  const others = Object.keys(TYPES).filter((t) => t !== (today.type || next));
  const goals = weeklyGoals(p);

  return `
  ${hero}
  ${!ui.summary && !today.done ? `<div class="row wrap small muted" style="margin:-4px 0 10px">Doing something else today?
    ${others.map((t) => `<button class="btn sm ghost" data-action="start" data-type="${t}">${TYPES[t].label}</button>`).join('')}</div>` : ''}

  <section class="card">
    <h2>This week</h2>
    <div class="week">
      ${plan.map((d) => `<div class="day ${d.type || ''} ${d.today ? 'today' : ''} ${d.done ? 'done' : ''}">
        <b>${DAYS[d.dow]}</b>${d.type ? TYPES[d.type].label : 'Rest'}<i class="dot"></i></div>`).join('')}
    </div>
  </section>

  <section class="card">
    <h2>🎯 Go for it this week</h2>
    ${goals.length ? `<ul class="goal-list">${goals.map((g) => `
      <li><span><span class="tag ${g.type}">${TYPES[g.type].label}</span> ${esc(g.name)}<br><span class="tiny muted">${esc(g.why)}</span></span>
      <span class="target">${fmtW(g.weight, p)}</span></li>`).join('')}</ul>`
    : `<p class="muted small">No weight jumps due yet. Log a few workouts and I'll tell you when it's time to go heavier.</p>`}
  </section>

  ${streakCard(p)}`;
}

function weeklyGoals(p) {
  const out = [];
  for (const t of Object.keys(TYPES)) {
    for (const ex of p.templates[t]) {
      const s = suggest(p, ex);
      if (s.action === 'increase' || s.action === 'push') {
        out.push({ type: t, name: ex.name, weight: s.weight, why: s.action === 'push' ? 'Been at the same weight a while' : 'Hit the top of your rep range' });
      }
    }
  }
  return out;
}

function streakCard(p) {
  if (!p.logs.length) return '';
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const thisWeek = p.logs.filter((l) => l.date >= dateStr(weekAgo)).length;
  const planned = p.schedule.days.filter(Boolean).length;
  return `
  <section class="card">
    <div class="grid3">
      <div class="stat"><b>${thisWeek}/${planned}</b><span>Workouts, last 7 days</span></div>
      <div class="stat"><b>${p.logs.length}</b><span>Total workouts</span></div>
      <div class="stat"><b>${countPRs(p)}</b><span>PRs set</span></div>
    </div>
  </section>`;
}
function countPRs(p) { return p.logs.reduce((n, l) => n + (l.prs ? l.prs.length : 0), 0); }

/* ---------- active workout ---------- */

function startSession(p, type) {
  p.session = {
    id: uid(),
    type,
    date: dateStr(),
    entries: p.templates[type].map((ex) => {
      const s = suggest(p, ex);
      return {
        exId: ex.id, name: ex.name, repMin: ex.repMin, repMax: ex.repMax, advice: s,
        sets: Array.from({ length: ex.sets }, (_, i) => ({ w: s.weight ?? '', r: '', target: s.reps[i], done: false })),
      };
    }),
  };
  ui.summary = null;
  save();
}

function viewSession(p) {
  const s = p.session;
  return `
  <section class="card hero ${s.type}">
    <div class="row between"><span class="tag ${s.type}">${TYPES[s.type].label} day</span><span class="small muted">${prettyDate(s.date)}</span></div>
    <h1>Let's work.</h1>
    <p class="muted small">Weights are pre-filled with today's target. Enter your reps and tap ✓ after each set to start the rest timer.</p>
  </section>
  ${s.entries.map((e, ei) => `
  <section class="card">
    <div class="ex-head">
      <div><h3>${esc(e.name)}</h3><span class="small muted">${e.sets.length} sets · ${e.repMin}–${e.repMax} reps</span></div>
      <button class="icon-btn" title="Remove from today" aria-label="Remove ${esc(e.name)} from today" data-action="rm-entry" data-ei="${ei}">✕</button>
    </div>
    <div class="advice ${e.advice.action}"><strong>${esc(e.advice.title)}</strong>${esc(e.advice.note)}</div>
    <table class="sets">
      <thead><tr><th></th><th>Weight (${p.units})</th><th>Reps</th><th></th></tr></thead>
      <tbody>
      ${e.sets.map((set, si) => `
        <tr class="${set.done ? 'done' : ''}">
          <td>${si + 1}</td>
          <td><input type="number" inputmode="decimal" min="0" step="any" value="${esc(set.w)}" placeholder="0" data-ei="${ei}" data-si="${si}" data-k="w" aria-label="Set ${si + 1} weight"></td>
          <td><input type="number" inputmode="numeric" min="0" step="1" value="${esc(set.r)}" placeholder="${set.target}" data-ei="${ei}" data-si="${si}" data-k="r" aria-label="Set ${si + 1} reps"></td>
          <td><button class="set-done" data-action="set-done" data-ei="${ei}" data-si="${si}" aria-label="Mark set ${si + 1} done">✓</button></td>
        </tr>`).join('')}
      </tbody>
    </table>
    <div class="row"><button class="btn sm ghost" data-action="add-set" data-ei="${ei}">+ Add set</button>
    ${e.sets.length > 1 ? `<button class="btn sm ghost" data-action="rm-set" data-ei="${ei}">− Remove set</button>` : ''}</div>
  </section>`).join('')}
  <div class="sticky-actions">
    <button class="btn" data-action="cancel-session">Discard</button>
    <button class="btn primary" data-action="finish-session">Finish workout</button>
  </div>`;
}

function finishSession(p) {
  const s = p.session;
  const entries = [];
  const prs = [];
  for (const e of s.entries) {
    const sets = e.sets
      .filter((x) => x.done || num(x.r))
      .map((x) => ({ w: num(x.w) || 0, r: Math.round(num(x.r) ?? x.target) }))
      .filter((x) => x.r > 0);
    if (!sets.length) continue;
    const before = bestE1rm(p, e.name);
    const best = Math.max(...sets.map((x) => e1rm(x.w, x.r)));
    if (before > 0 && best > before + 0.01) {
      const top = sets.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
      prs.push(`${e.name}: ${fmtW(top.w, p)} × ${top.r} (est. max ${Math.round(best)} ${p.units})`);
    }
    entries.push({ exId: e.exId, name: e.name, sets });
  }
  if (!entries.length) { toast('Log at least one set first'); return; }
  p.logs.push({ id: s.id, date: s.date, type: s.type, entries, prs });
  const allSets = entries.flatMap((e) => e.sets);
  ui.summary = { type: s.type, prs, sets: allSets.length, volume: allSets.reduce((v, x) => v + x.w * x.r, 0) };
  p.session = null;
  stopRest();
  save();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- plan ---------- */

function viewPlan(p) {
  const t = ui.planDay;
  const rotKey = p.schedule.rotation.join(',');
  const used = new Set(p.templates[t].map((e) => keyOf(e.name)));
  const addable = LIBRARY.filter((l) => l.day === t && !used.has(keyOf(l.name)));
  return `
  <h1>Your plan</h1>
  <p class="muted">Pick the days you can train. If life gets in the way, skip it — the rotation just continues next time you train.</p>

  <section class="card stack">
    <h2>Training days</h2>
    <div class="weekday-toggle">
      ${DAYS.map((d, i) => `<button class="${p.schedule.days[i] ? 'on' : ''}" data-action="toggle-day" data-i="${i}" aria-pressed="${p.schedule.days[i]}">${d}</button>`).join('')}
    </div>
    <label class="field"><span>Rotation order</span>
      <select data-field="rotation">
        ${Object.entries(ROTATIONS).map(([k, v]) => `<option value="${k}" ${k === rotKey ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
    </label>
    <p class="small muted">${p.schedule.days.filter(Boolean).length} days a week — each muscle group gets hit about ${(p.schedule.days.filter(Boolean).length / 3).toFixed(1).replace('.0', '')}× a week.</p>
  </section>

  <section class="card">
    <div class="seg" style="margin-bottom:12px">
      ${Object.keys(TYPES).map((k) => `<button class="${k === t ? 'on' : ''}" data-action="plan-day" data-type="${k}">${TYPES[k].label}</button>`).join('')}
    </div>
    <p class="small muted">${TYPES[t].muscles}. "Jump" is how much weight gets added when you level up.</p>
    ${p.templates[t].map((ex, i) => `
    <div class="ex-edit">
      <div class="row between">
        <h3>${esc(ex.name)}</h3>
        <div class="row" style="gap:6px">
          <button class="icon-btn" data-action="move-ex" data-i="${i}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon-btn" data-action="move-ex" data-i="${i}" data-dir="1" aria-label="Move down" ${i === p.templates[t].length - 1 ? 'disabled' : ''}>↓</button>
          <button class="icon-btn" data-action="swap-ex" data-i="${i}" title="Swap exercise" aria-label="Swap exercise">⇄</button>
          <button class="icon-btn" data-action="rm-ex" data-i="${i}" title="Remove" aria-label="Remove exercise">✕</button>
        </div>
      </div>
      <div class="nums">
        <label><span>Sets</span><input type="number" min="1" max="10" value="${ex.sets}" data-plan="${i}" data-k="sets"></label>
        <label><span>Min reps</span><input type="number" min="1" max="50" value="${ex.repMin}" data-plan="${i}" data-k="repMin"></label>
        <label><span>Max reps</span><input type="number" min="1" max="50" value="${ex.repMax}" data-plan="${i}" data-k="repMax"></label>
        <label><span>Jump (${p.units})</span><input type="number" min="0.5" step="0.5" value="${ex.inc}" data-plan="${i}" data-k="inc"></label>
      </div>
      ${ui.swap === ex.id ? swapPicker(ex, t, i) : ''}
    </div>`).join('')}
    <form class="stack" data-form="add-ex" style="margin-top:14px">
      <label class="field"><span>Add an exercise</span>
        <select name="lib">
          <option value="">Choose from the list…</option>
          ${addable.map((l) => `<option>${esc(l.name)}</option>`).join('')}
        </select>
      </label>
      <div class="row"><input type="text" name="custom" maxlength="40" placeholder="…or type your own"><button class="btn primary" type="submit">Add</button></div>
    </form>
  </section>`;
}

function swapPicker(ex, t, i) {
  const lib = libFor(ex.name);
  const alts = LIBRARY.filter((l) => l.day === t && keyOf(l.name) !== keyOf(ex.name) && (!lib || l.group === lib.group));
  const rest = LIBRARY.filter((l) => l.day === t && !alts.includes(l) && keyOf(l.name) !== keyOf(ex.name));
  return `
  <div class="advice" style="margin-top:10px">
    <strong>Swap ${esc(ex.name)} for…</strong>
    ${alts.length ? `<p class="tiny muted" style="margin:4px 0 8px">Same muscles, different movement — great for breaking a plateau.</p><div class="chips">${alts.map((a) => `<button class="chip" data-action="do-swap" data-i="${i}" data-name="${esc(a.name)}">${esc(a.name)}</button>`).join('')}</div>` : ''}
    <details style="margin-top:8px"><summary class="small">Other ${TYPES[t].label.toLowerCase()} exercises</summary>
      <div class="chips" style="margin-top:8px">${rest.map((a) => `<button class="chip" data-action="do-swap" data-i="${i}" data-name="${esc(a.name)}">${esc(a.name)}</button>`).join('')}</div>
    </details>
  </div>`;
}

/* ---------- progress ---------- */

function viewProgress(p) {
  const names = [];
  const seen = new Set();
  for (const l of sortedLogs(p).reverse()) for (const e of l.entries) if (!seen.has(keyOf(e.name))) { seen.add(keyOf(e.name)); names.push(e.name); }
  if (!names.length) {
    return `<h1>Progress</h1><section class="card"><p class="muted">Finish your first workout and your lifts, charts and PRs will show up here.</p></section>`;
  }
  if (!ui.progEx || !seen.has(keyOf(ui.progEx))) ui.progEx = names[0];
  const h = history(p, ui.progEx);
  const points = h.map((s) => ({ date: s.date, v: Math.max(...s.sets.map((x) => e1rm(x.w, x.r))), top: topWeight(s.sets) }));
  const best = points.reduce((a, b) => (b.v > a.v ? b : a), points[0]);
  const first = points[0];
  const gain = points[points.length - 1].v - first.v;

  const board = names.map((n) => ({ n, v: bestE1rm(p, n) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 8);

  return `
  <h1>Progress</h1>
  <section class="card stack">
    <select data-field="progEx">${names.map((n) => `<option ${n === ui.progEx ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="grid3">
      <div class="stat"><b>${best.v ? Math.round(best.v) : '—'}</b><span>Best est. 1-rep max (${p.units})</span></div>
      <div class="stat"><b>${fmtW(points[points.length - 1].top, p)}</b><span>Current working weight</span></div>
      <div class="stat"><b>${gain > 0 ? '+' : ''}${Math.round(gain)}</b><span>Since first log (${p.units})</span></div>
    </div>
    ${points.length > 1 ? chart(points) : '<p class="small muted">Log this lift again to see a trend line.</p>'}
    <p class="tiny muted">Estimated max uses the Epley formula from your best set each session — no need to actually test a 1-rep max.</p>
  </section>

  ${board.length ? `<section class="card"><h2>🏆 Your top lifts</h2><ul class="goal-list">
    ${board.map((b) => `<li><span>${esc(b.n)}</span><span class="target">${Math.round(b.v)} ${p.units}</span></li>`).join('')}</ul></section>` : ''}

  <section class="card">
    <h2>History</h2>
    ${sortedLogs(p).reverse().slice(0, 30).map((l) => `
    <details class="log-item">
      <summary><span><span class="tag ${l.type}">${TYPES[l.type].label}</span> ${prettyDate(l.date)}</span><span class="small muted">${l.entries.length} exercise${l.entries.length === 1 ? '' : 's'}${l.prs && l.prs.length ? ' · 🏆' : ''}</span></summary>
      <ul>${l.entries.map((e) => `<li><b>${esc(e.name)}</b>: ${e.sets.map((s) => `${s.w ? +s.w.toFixed(1) : 'BW'}×${s.r}`).join(', ')}</li>`).join('')}</ul>
      <button class="btn sm ghost danger" data-action="rm-log" data-id="${l.id}" style="margin-top:8px">Delete workout</button>
    </details>`).join('')}
  </section>`;
}

function chart(points) {
  const W = 600, H = 200, pad = { l: 40, r: 12, t: 14, b: 28 };
  const vals = points.map((p) => p.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 5; hi += 5; }
  const span = hi - lo;
  lo -= span * 0.1; hi += span * 0.1;
  const x = (i) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - pad.b} L${x(0).toFixed(1)},${H - pad.b} Z`;
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  const labelEvery = Math.ceil(points.length / 5);
  return `
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated max over time">
    ${ticks.map((t) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`).join('')}
    <path class="area" d="${area}"/>
    <path class="line" d="${line}"/>
    ${points.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.v)}" r="4"><title>${prettyDate(p.date)}: ${Math.round(p.v)}</title></circle>`).join('')}
    ${points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${parseDate(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>` : '').join('')}
  </svg>`;
}

/* ---------- diet ---------- */

function nutrition(p) {
  const b = p.body;
  const w = num(b.weight), age = num(b.age), h = num(b.heightCm);
  if (!w || !age || !h) return null;
  const kg = p.units === 'lb' ? w * 0.4536 : w;
  const bmr = 10 * kg + 6.25 * h - 5 * age + (b.sex === 'f' ? -161 : 5); // Mifflin-St Jeor
  const days = p.schedule.days.filter(Boolean).length;
  const mult = days <= 1 ? 1.2 : days <= 3 ? 1.375 : days <= 5 ? 1.55 : 1.725;
  const tdee = bmr * mult;
  const adj = { cut: -500, maintain: 0, bulk: 300 }[b.goal];
  const kcal = Math.max(b.sex === 'f' ? 1200 : 1500, Math.round((tdee + adj) / 10) * 10);
  const protein = Math.round(kg * (b.goal === 'cut' ? 2.2 : 1.8));
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { tdee: Math.round(tdee), kcal, protein, fat, carbs, water: Math.round(kg * 0.035 * 10) / 10 };
}

function viewDiet(p) {
  const b = p.body;
  const n = nutrition(p);
  const today = p.food[dateStr()] || { kcal: 0, protein: 0 };
  const ft = b.heightCm ? Math.floor(b.heightCm / 2.54 / 12) : '';
  const inch = b.heightCm ? Math.round(b.heightCm / 2.54 - ft * 12) : '';
  const pct = (a, t) => clamp(Math.round((a / t) * 100), 0, 100);

  return `
  <h1>Diet</h1>
  <p class="muted">Lifting builds the muscle — food is what lets it grow. Here's a solid starting point.</p>

  <section class="card stack">
    <h2>About you</h2>
    <div class="seg">
      ${[['cut', 'Lose fat'], ['maintain', 'Maintain'], ['bulk', 'Build muscle']].map(([k, v]) => `<button class="${b.goal === k ? 'on' : ''}" data-action="goal" data-val="${k}">${v}</button>`).join('')}
    </div>
    <div class="grid2">
      <label class="field"><span>Sex (for the calorie formula)</span>
        <select data-body="sex"><option value="m" ${b.sex === 'm' ? 'selected' : ''}>Male</option><option value="f" ${b.sex === 'f' ? 'selected' : ''}>Female</option></select></label>
      <label class="field"><span>Age</span><input type="number" inputmode="numeric" min="13" max="100" value="${esc(b.age)}" data-body="age"></label>
      <label class="field"><span>Body weight (${p.units})</span><input type="number" inputmode="decimal" min="0" step="any" value="${esc(b.weight)}" data-body="weight"></label>
      ${p.units === 'lb'
        ? `<label class="field"><span>Height (ft / in)</span><div class="row"><input type="number" inputmode="numeric" min="3" max="8" value="${ft}" data-body="ft" aria-label="Feet"><input type="number" inputmode="numeric" min="0" max="11" value="${inch}" data-body="in" aria-label="Inches"></div></label>`
        : `<label class="field"><span>Height (cm)</span><input type="number" inputmode="numeric" min="100" max="250" value="${esc(b.heightCm ? Math.round(b.heightCm) : '')}" data-body="heightCm"></label>`}
    </div>
  </section>

  ${n ? `
  <section class="card">
    <h2>Your daily targets</h2>
    <div class="grid2">
      <div class="stat"><b>${n.kcal.toLocaleString()}</b><span>Calories (maintenance ≈ ${n.tdee.toLocaleString()})</span></div>
      <div class="stat"><b>${n.protein} g</b><span>Protein</span></div>
      <div class="stat"><b>${n.carbs} g</b><span>Carbs</span></div>
      <div class="stat"><b>${n.fat} g</b><span>Fat</span></div>
    </div>
    <p class="small muted" style="margin-top:10px">Drink about <b>${n.water} L</b> of water a day, more on training days. Weigh in weekly: if the scale isn't moving the way you want after 2–3 weeks, adjust by ~200 calories.</p>
  </section>

  <section class="card">
    <h2>Today's tracker</h2>
    <div class="macro">
      <div class="row between small"><b>Protein</b><span>${today.protein} / ${n.protein} g</span></div>
      <div class="bar protein ${today.protein >= n.protein ? 'done' : ''}"><i style="width:${pct(today.protein, n.protein)}%"></i></div>
      <div class="chips" style="margin-top:8px">${[10, 20, 30, 40].map((g) => `<button class="chip" data-action="food" data-k="protein" data-v="${g}">+${g} g</button>`).join('')}</div>
    </div>
    <div class="macro">
      <div class="row between small"><b>Calories</b><span>${today.kcal.toLocaleString()} / ${n.kcal.toLocaleString()}</span></div>
      <div class="bar ${today.kcal >= n.kcal ? 'done' : ''}"><i style="width:${pct(today.kcal, n.kcal)}%"></i></div>
      <div class="chips" style="margin-top:8px">${[100, 250, 500, 800].map((k) => `<button class="chip" data-action="food" data-k="kcal" data-v="${k}">+${k}</button>`).join('')}</div>
    </div>
    <button class="btn sm ghost" data-action="food-reset">Reset today</button>
  </section>` : `<section class="card"><p class="muted">Fill in your age, weight and height to get calorie and protein targets.</p></section>`}

  <section class="card">
    <h2>Easy protein wins</h2>
    <ul class="goal-list small">
      <li><span>Chicken breast (4 oz / 113 g)</span><span class="target">~35 g</span></li>
      <li><span>Greek yogurt (1 cup)</span><span class="target">~20 g</span></li>
      <li><span>Whey protein (1 scoop)</span><span class="target">~25 g</span></li>
      <li><span>3 eggs</span><span class="target">~18 g</span></li>
      <li><span>Canned tuna (1 can)</span><span class="target">~25 g</span></li>
      <li><span>Cottage cheese (1 cup)</span><span class="target">~25 g</span></li>
      <li><span>Lean ground beef (4 oz / 113 g)</span><span class="target">~22 g</span></li>
      <li><span>Tofu, firm (½ block)</span><span class="target">~20 g</span></li>
    </ul>
    <p class="tiny muted" style="margin-top:10px">These are general estimates, not medical advice. If you have a health condition or are under 18, check with a doctor or dietitian first.</p>
  </section>`;
}

/* ---------- profile ---------- */

function viewProfile(p) {
  const others = Object.values(state.profiles).filter((x) => x.id !== p.id);
  return `
  <h1>Me</h1>
  <section class="card stack">
    <label class="field"><span>Name</span><input type="text" maxlength="30" value="${esc(p.name)}" data-field="name"></label>
    <div><label class="field"><span>Units</span></label>
      <div class="seg">${['lb', 'kg'].map((u) => `<button class="${p.units === u ? 'on' : ''}" data-action="units" data-val="${u}">${u === 'lb' ? 'Pounds' : 'Kilograms'}</button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:6px">Switching converts all your logged weights.</p></div>
    <label class="field"><span>Rest timer (seconds)</span><input type="number" min="15" max="600" step="15" value="${p.restSec}" data-field="restSec"></label>
    <div><label class="field"><span>Theme</span></label>
      <div class="seg">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, v]) => `<button class="${ui.theme === k ? 'on' : ''}" data-action="theme" data-val="${k}">${v}</button>`).join('')}</div></div>
  </section>

  <section class="card stack">
    <h2>Profiles on this device</h2>
    <p class="small muted">Train with friends? Each person gets their own profile, plan and history.</p>
    ${others.length ? `<div class="chips">${others.map((o) => `<button class="chip" data-action="switch" data-id="${o.id}">Switch to ${esc(o.name)}</button>`).join('')}</div>` : ''}
    <button class="btn block" data-action="add-profile">+ Add a profile</button>
  </section>

  <section class="card stack">
    <h2>Backup & move devices</h2>
    <p class="small muted">Your data lives in this browser only. Export a backup file to keep it safe or move it to another phone.</p>
    <div class="grid2">
      <button class="btn" data-action="export">Export backup</button>
      <label class="btn" style="cursor:pointer">Import backup<input type="file" accept="application/json,.json" data-field="import" hidden></label>
    </div>
  </section>

  <button class="btn ghost danger block" data-action="rm-profile">Delete ${esc(p.name)}'s profile</button>`;
}

/* =========================================================================
   Events
   ========================================================================= */

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

let rest = { end: 0, timer: null };
function startRest(sec) {
  rest.end = Date.now() + sec * 1000;
  clearInterval(rest.timer);
  rest.timer = setInterval(tickRest, 250);
  tickRest();
}
function tickRest() {
  const left = Math.max(0, Math.round((rest.end - Date.now()) / 1000));
  $('#restTimer').hidden = false;
  $('#restTime').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  if (left === 0) {
    stopRest();
    toast('Rest over — next set!');
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
}
function stopRest() { clearInterval(rest.timer); $('#restTimer').hidden = true; }

function convertUnits(p, to) {
  if (p.units === to) return;
  const f = to === 'kg' ? 0.4536 : 1 / 0.4536;
  const step = to === 'kg' ? 0.5 : 1;
  const cv = (w) => (w ? roundTo(w * f, step) : w);
  for (const l of p.logs) for (const e of l.entries) for (const s of e.sets) s.w = cv(s.w);
  for (const t of Object.keys(p.templates)) for (const ex of p.templates[t]) ex.inc = defaultInc(to, libFor(ex.name));
  if (num(p.body.weight)) p.body.weight = Math.round(num(p.body.weight) * f);
  if (p.session) for (const e of p.session.entries) for (const s of e.sets) s.w = num(s.w) ? cv(num(s.w)) : s.w;
  p.units = to;
}

document.addEventListener('click', (ev) => {
  const segBtn = ev.target.closest('[data-seg] button');
  if (segBtn) {
    segBtn.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === segBtn));
    return;
  }
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const p = P();
  const d = el.dataset;
  const tpl = p ? p.templates[ui.planDay] : null;

  switch (a) {
    case 'tab': ui.tab = d.tab; ui.swap = null; window.scrollTo(0, 0); break;
    case 'start':
      if (p.session) { toast('Finish or discard your current workout first'); ui.tab = 'today'; break; }
      startSession(p, d.type); window.scrollTo(0, 0); break;
    case 'dismiss-summary': ui.summary = null; break;
    case 'set-done': {
      const set = p.session.entries[d.ei].sets[d.si];
      set.done = !set.done;
      if (set.done && !num(set.r)) set.r = set.target;
      if (set.done) startRest(p.restSec);
      save(); break;
    }
    case 'add-set': {
      const e = p.session.entries[d.ei];
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ w: last ? last.w : '', r: '', target: last ? last.target : e.repMin, done: false });
      save(); break;
    }
    case 'rm-set': p.session.entries[d.ei].sets.pop(); save(); break;
    case 'rm-entry': p.session.entries.splice(d.ei, 1); save(); break;
    case 'finish-session': finishSession(p); break;
    case 'cancel-session':
      if (!confirm('Discard this workout? Nothing will be saved.')) return;
      p.session = null; stopRest(); save(); break;
    case 'rest-add': rest.end += 30000; tickRest(); return;
    case 'rest-stop': stopRest(); return;

    case 'toggle-day': p.schedule.days[d.i] = !p.schedule.days[d.i]; save(); break;
    case 'plan-day': ui.planDay = d.type; ui.swap = null; break;
    case 'move-ex': {
      const i = +d.i, j = i + +d.dir;
      [tpl[i], tpl[j]] = [tpl[j], tpl[i]]; save(); break;
    }
    case 'swap-ex': ui.swap = ui.swap === tpl[d.i].id ? null : tpl[d.i].id; break;
    case 'do-swap': {
      const ex = tpl[d.i];
      ex.name = d.name;
      ex.inc = defaultInc(p.units, libFor(d.name));
      ui.swap = null; save(); toast(`Swapped in ${d.name}`); break;
    }
    case 'rm-ex':
      if (!confirm(`Remove ${tpl[d.i].name} from ${TYPES[ui.planDay].label} day? Your history is kept.`)) return;
      tpl.splice(d.i, 1); save(); break;

    case 'rm-log':
      if (!confirm('Delete this workout from your history?')) return;
      p.logs = p.logs.filter((l) => l.id !== d.id); save(); break;

    case 'goal': p.body.goal = d.val; save(); break;
    case 'food': {
      const k = dateStr();
      p.food[k] = p.food[k] || { kcal: 0, protein: 0 };
      p.food[k][d.k] += +d.v; save(); break;
    }
    case 'food-reset': delete p.food[dateStr()]; save(); break;

    case 'units': convertUnits(p, d.val); save(); break;
    case 'theme': ui.theme = d.val; state.theme = d.val; save(); break;
    case 'switch': state.activeId = d.id; ui.tab = 'today'; ui.summary = null; save(); stopRest(); break;
    case 'add-profile': state.activeId = null; ui.summary = null; break;
    case 'rm-profile':
      if (!confirm(`Delete ${p.name}'s profile and all their workouts? This can't be undone.`)) return;
      delete state.profiles[p.id];
      state.activeId = Object.keys(state.profiles)[0] || null;
      ui.tab = 'today'; save(); break;
    case 'export': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: `ppl-backup-${dateStr()}.json` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    default: return;
  }
  render();
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  const p = P();
  if (!p) return;
  if (el.dataset.k && el.dataset.ei !== undefined && p.session) {
    // Update the live workout without re-rendering so typing stays smooth.
    p.session.entries[el.dataset.ei].sets[el.dataset.si][el.dataset.k] = el.value;
    save();
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  const p = P();
  if (!p) return;

  if (el.dataset.plan !== undefined) {
    const ex = p.templates[ui.planDay][el.dataset.plan];
    const v = num(el.value);
    if (v === null || v <= 0) { render(); return; }
    ex[el.dataset.k] = el.dataset.k === 'inc' ? v : Math.round(v);
    if (ex.repMin > ex.repMax) [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin];
    save(); render(); return;
  }
  if (el.dataset.body) {
    const k = el.dataset.body;
    if (k === 'ft' || k === 'in') {
      const ft = num(document.querySelector('[data-body="ft"]').value) || 0;
      const inch = num(document.querySelector('[data-body="in"]').value) || 0;
      p.body.heightCm = ft || inch ? Math.round((ft * 12 + inch) * 2.54 * 10) / 10 : '';
    } else {
      p.body[k] = el.value;
    }
    save(); render(); return;
  }
  switch (el.dataset.field) {
    case 'rotation': p.schedule.rotation = el.value.split(','); break;
    case 'progEx': ui.progEx = el.value; break;
    case 'name': if (el.value.trim()) p.name = el.value.trim(); break;
    case 'restSec': p.restSec = clamp(Math.round(num(el.value) || 120), 15, 600); break;
    case 'import': importBackup(el.files[0]); return;
    default: return;
  }
  save(); render();
});

document.addEventListener('submit', (ev) => {
  const form = ev.target;
  ev.preventDefault();
  if (form.dataset.form === 'onboard') {
    const name = form.elements.name.value.trim();
    if (!name) return;
    const units = form.querySelector('[data-seg="units"] .on').dataset.val;
    const days = +form.querySelector('[data-seg="days"] .on').dataset.val;
    const p = newProfile(name, units, days);
    state.profiles[p.id] = p;
    state.activeId = p.id;
    ui.tab = 'today';
    save(); render();
    toast(`Welcome, ${name}!`);
  } else if (form.dataset.form === 'add-ex') {
    const p = P();
    const name = (form.elements.custom.value.trim() || form.elements.lib.value).slice(0, 40);
    if (!name) { toast('Pick or type an exercise'); return; }
    const tpl = p.templates[ui.planDay];
    if (tpl.some((e) => keyOf(e.name) === keyOf(name))) { toast(`${name} is already on this day`); return; }
    const lib = libFor(name);
    tpl.push(makeExercise(lib ? lib.name : name, 3, lib && !lib.compound ? 10 : 6, lib && !lib.compound ? 15 : 10, p.units));
    save(); render();
    toast(`Added ${name}`);
  }
});

function importBackup(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data.profiles !== 'object') throw new Error('bad file');
      let added = 0;
      for (const prof of Object.values(data.profiles)) {
        if (!prof || !prof.id || !prof.templates || !Array.isArray(prof.logs)) continue;
        state.profiles[prof.id] = prof;
        added++;
      }
      if (!added) throw new Error('no profiles');
      if (!state.activeId || !state.profiles[state.activeId]) state.activeId = Object.keys(state.profiles)[0];
      save(); render();
      toast(`Imported ${added} profile${added > 1 ? 's' : ''}`);
    } catch (e) {
      toast("That file doesn't look like a PPL Tracker backup");
    }
  };
  reader.readAsText(file);
}

render();
