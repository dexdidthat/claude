'use strict';

/* =========================================================================
   Muscle Man: everything runs in the browser and saves to localStorage.
   ========================================================================= */

const BUILD = '47';
const STORE_KEY = 'ppl-tracker-v1';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Show unexpected errors instead of failing silently, so a stuck button says
// why. Registered first so even a problem while starting up gets reported;
// errors from before the account connects are sent once it does.
const earlyErrors = [];
function reportError(e, where = '') {
  const msg = `${where}${e && e.message || e} ${(e && e.stack || '').slice(0, 200)}`;
  try { toast(`Something went wrong: ${e && e.message || e}`); } catch (x) { /* page not ready yet */ }
  try { diag(msg); } catch (x) { earlyErrors.push(msg); }
}
window.addEventListener('error', (ev) => {
  if (!ev.message || ev.message === 'Script error.') return;
  reportError(ev.error || ev.message, `@${ev.lineno}:${ev.colno} `);
});
window.addEventListener('unhandledrejection', (ev) => { if (ev.reason && ev.reason.message) reportError(ev.reason, 'promise: '); });

// A passcode to keep strangers who find the link out. Only its hash lives
// here; each phone remembers once it has been entered. It keeps casual
// visitors out, it is not real security.
const PASS_HASH = '1d8d4e9d68a65d7a8690697b9d609818087c4923ea3ac518e71ca4c53b845f90'; // sha256('muscle-man:' + code)
const PASS_KEY = 'mm-pass';
function unlocked() {
  if (window.claude) return true; // inside Claude everyone is already signed in, and storage there forgets
  try { if (localStorage.getItem(PASS_KEY) === PASS_HASH || sessionStorage.getItem(PASS_KEY) === PASS_HASH) return true; } catch (e) { /* storage blocked */ }
  return !!window.__mmUnlocked;
}
async function tryPasscode(code) {
  const bytes = new TextEncoder().encode(`muscle-man:${code.trim()}`);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== PASS_HASH) return false;
  window.__mmUnlocked = true;
  try { localStorage.setItem(PASS_KEY, hash); } catch (e) { try { sessionStorage.setItem(PASS_KEY, hash); } catch (x) { /* remembered for this visit only */ } }
  return true;
}
function viewGate() {
  return `
  <section class="sb-home gate">
    <h1 class="sb-title l hot">MUSCLE MAN</h1>
    <p class="sb-sub">Enter the code to get in. This phone will remember it.</p>
    <p class="sb-note">Version ${BUILD}</p>
    <form novalidate data-form="gate">
      <input type="password" inputmode="numeric" autocomplete="off" name="code" placeholder="••••" aria-label="Passcode" class="gate-input">
      <div class="sb-actions"><button class="sb-btn" type="submit">UNLOCK</button></div>
    </form>
  </section>`;
}

const STRICT_PULLUPS = 5; // fewer strict pull-ups than this: the plan uses the assisted machine
const BLOCK_DAYS = 14; // the coach rotates accessory exercises every 2 weeks by default
const blockDays = (p) => (p.blockDays === 7 ? 7 : BLOCK_DAYS); // or every week, if the person picks that
const AI_MODEL = 'claude-opus-5-5';

// Training splits. Each day lists its main lifts (kept for progression) and
// accessory slots (rotated by the coach every block).
const SPLITS = {
  ppl: {
    label: 'Push / Pull / Legs', short: 'PPL', blurb: 'Chest, shoulders & triceps → back & biceps → legs. Great at 3 or 6 days.',
    days: ['push', 'pull', 'legs'], presets: { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] },
  },
  upperlower: {
    label: 'Upper / Lower', short: 'U/L', blurb: 'Alternate upper body and lower body. Best at 4 days.',
    days: ['upper', 'lower'], presets: { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] },
  },
  fullbody: {
    label: 'Full Body', short: 'Full', blurb: 'Everything, every session. Ideal for 2–3 busy days a week.',
    days: ['fullA', 'fullB'], presets: { 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5] },
  },
  arnold: {
    label: 'Arnold Split', short: 'Arnold', blurb: 'Chest & back → shoulders & arms → legs.',
    days: ['chestback', 'shoulderarms', 'legs'], presets: { 3: [1, 3, 5], 6: [1, 2, 3, 4, 5, 6] },
  },
  bro: {
    label: 'Body-Part Split', short: 'Bro', blurb: 'One muscle group per day, five days a week.',
    days: ['chest', 'back', 'shoulders', 'arms', 'legs'], presets: { 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] },
  },
};
const DAY_INFO = {
  push: { label: 'Push', focus: 'Chest · Shoulders · Triceps' },
  pull: { label: 'Pull', focus: 'Back · Rear delts · Biceps' },
  legs: { label: 'Legs', focus: 'Quads · Hamstrings · Glutes · Calves' },
  upper: { label: 'Upper', focus: 'Chest · Back · Shoulders · Arms' },
  lower: { label: 'Lower', focus: 'Quads · Hamstrings · Glutes · Calves · Core' },
  fullA: { label: 'Full Body A', focus: 'Squat · Bench · Row' },
  fullB: { label: 'Full Body B', focus: 'Hinge · Press · Pull-up' },
  chestback: { label: 'Chest & Back', focus: 'Chest · Lats · Upper back' },
  shoulderarms: { label: 'Shoulders & Arms', focus: 'Delts · Biceps · Triceps' },
  chest: { label: 'Chest', focus: 'Chest · Triceps' },
  back: { label: 'Back', focus: 'Lats · Upper back · Traps' },
  shoulders: { label: 'Shoulders', focus: 'Front · Side · Rear delts' },
  arms: { label: 'Arms', focus: 'Biceps · Triceps · Forearms' },
};
const dayLabel = (id) => (DAY_INFO[id] ? DAY_INFO[id].label : id);
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // show weeks Monday first
const QUICK_DAYS = { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
function daysNote(set) {
  const n = set.filter(Boolean).length;
  const rest = WEEK_ORDER.filter((i) => !set[i]).map((i) => DAYS[i]);
  if (!n) return 'Pick at least one day.';
  return `${n} training day${n === 1 ? '' : 's'} · ${rest.length ? `Rest: ${rest.join(', ')}` : 'No rest days (make sure you recover!)'}. Miss a day and the app just picks up the next workout.`;
}
function weekdayToggles(p) {
  return `<div class="weekday-toggle">${WEEK_ORDER.map((i) => `<button class="${p.schedule.days[i] ? 'on' : ''}" data-action="toggle-day" data-i="${i}" aria-pressed="${p.schedule.days[i]}">${DAYS[i]}</button>`).join('')}</div>
    <p class="tiny muted" style="margin:6px 0 0">${daysNote(p.schedule.days)}</p>`;
}

// [role, group, exercise, sets, repMin, repMax]
const TEMPLATES = {
  push: [
    ['main', 'chest-flat', 'Barbell Bench Press', 3, 5, 8],
    ['main', 'shoulder-press', 'Overhead Press', 3, 6, 10],
    ['accessory', 'chest-incline', 'Incline Dumbbell Press', 3, 8, 12],
    ['accessory', 'side-delt', 'Lateral Raise', 3, 12, 15],
    ['accessory', 'chest-fly', 'Cable Fly', 2, 10, 15],
    ['accessory', 'triceps', 'Triceps Pushdown', 3, 10, 15],
  ],
  pull: [
    ['main', 'vertical-pull', 'Pull-Up', 3, 5, 10],
    ['main', 'horizontal-row', 'Barbell Row', 3, 6, 10],
    ['accessory', 'vertical-pull', 'Lat Pulldown', 3, 8, 12],
    ['accessory', 'rear-delt', 'Face Pull', 3, 12, 15],
    ['accessory', 'biceps', 'Dumbbell Curl', 3, 8, 12],
    ['accessory', 'brachialis', 'Hammer Curl', 2, 10, 12],
  ],
  legs: [
    ['main', 'squat', 'Back Squat', 3, 5, 8],
    ['main', 'hinge', 'Romanian Deadlift', 3, 6, 10],
    ['accessory', 'quad-2', 'Leg Press', 3, 10, 15],
    ['accessory', 'hamstring', 'Lying Leg Curl', 3, 10, 15],
    ['accessory', 'calves', 'Standing Calf Raise', 4, 10, 15],
    ['accessory', 'core', 'Cable Crunch', 3, 10, 15],
  ],
  upper: [
    ['main', 'chest-flat', 'Barbell Bench Press', 3, 5, 8],
    ['main', 'horizontal-row', 'Barbell Row', 3, 6, 10],
    ['accessory', 'shoulder-press', 'Seated DB Shoulder Press', 3, 8, 12],
    ['accessory', 'vertical-pull', 'Lat Pulldown', 3, 8, 12],
    ['accessory', 'side-delt', 'Lateral Raise', 3, 12, 15],
    ['accessory', 'biceps', 'Dumbbell Curl', 2, 8, 12],
    ['accessory', 'triceps', 'Triceps Pushdown', 2, 10, 15],
  ],
  lower: [
    ['main', 'squat', 'Back Squat', 3, 5, 8],
    ['main', 'hinge', 'Romanian Deadlift', 3, 6, 10],
    ['accessory', 'quad-2', 'Bulgarian Split Squat', 3, 8, 12],
    ['accessory', 'hamstring', 'Seated Leg Curl', 3, 10, 15],
    ['accessory', 'quad-iso', 'Leg Extension', 2, 12, 15],
    ['accessory', 'calves', 'Standing Calf Raise', 3, 10, 15],
    ['accessory', 'core', 'Hanging Leg Raise', 3, 8, 15],
  ],
  fullA: [
    ['main', 'squat', 'Back Squat', 3, 5, 8],
    ['main', 'chest-flat', 'Barbell Bench Press', 3, 5, 8],
    ['main', 'horizontal-row', 'Barbell Row', 3, 6, 10],
    ['accessory', 'side-delt', 'Lateral Raise', 2, 12, 15],
    ['accessory', 'biceps', 'Dumbbell Curl', 2, 8, 12],
    ['accessory', 'core', 'Cable Crunch', 2, 10, 15],
  ],
  fullB: [
    ['main', 'hinge', 'Romanian Deadlift', 3, 6, 10],
    ['main', 'shoulder-press', 'Overhead Press', 3, 6, 10],
    ['main', 'vertical-pull', 'Pull-Up', 3, 5, 10],
    ['accessory', 'quad-2', 'Leg Press', 2, 10, 15],
    ['accessory', 'triceps', 'Overhead Cable Extension', 2, 10, 15],
    ['accessory', 'calves', 'Seated Calf Raise', 2, 12, 15],
  ],
  chestback: [
    ['main', 'chest-flat', 'Barbell Bench Press', 3, 5, 8],
    ['main', 'horizontal-row', 'Barbell Row', 3, 6, 10],
    ['accessory', 'chest-incline', 'Incline Dumbbell Press', 3, 8, 12],
    ['accessory', 'vertical-pull', 'Lat Pulldown', 3, 8, 12],
    ['accessory', 'chest-fly', 'Pec Deck', 2, 10, 15],
    ['accessory', 'horizontal-row', 'Seated Cable Row', 2, 10, 12],
  ],
  shoulderarms: [
    ['main', 'shoulder-press', 'Overhead Press', 3, 6, 10],
    ['accessory', 'side-delt', 'Lateral Raise', 3, 12, 15],
    ['accessory', 'rear-delt', 'Reverse Pec Deck', 3, 12, 15],
    ['accessory', 'biceps', 'Barbell Curl', 3, 8, 12],
    ['accessory', 'triceps', 'Skull Crushers', 3, 8, 12],
    ['accessory', 'brachialis', 'Hammer Curl', 2, 10, 12],
  ],
  chest: [
    ['main', 'chest-flat', 'Barbell Bench Press', 4, 5, 8],
    ['main', 'chest-incline', 'Incline Barbell Bench', 3, 6, 10],
    ['accessory', 'chest-fly', 'Cable Fly', 3, 10, 15],
    ['accessory', 'chest-flat', 'Machine Chest Press', 2, 8, 12],
    ['accessory', 'triceps', 'Dips', 3, 8, 12],
  ],
  back: [
    ['main', 'vertical-pull', 'Pull-Up', 4, 5, 10],
    ['main', 'horizontal-row', 'Barbell Row', 3, 6, 10],
    ['accessory', 'horizontal-row', 'Chest-Supported Row', 3, 8, 12],
    ['accessory', 'vertical-pull', 'Single-Arm Pulldown', 2, 10, 12],
    ['accessory', 'shrug', 'Dumbbell Shrug', 3, 10, 15],
  ],
  shoulders: [
    ['main', 'shoulder-press', 'Overhead Press', 4, 5, 8],
    ['accessory', 'shoulder-press', 'Arnold Press', 3, 8, 12],
    ['accessory', 'side-delt', 'Lateral Raise', 4, 12, 15],
    ['accessory', 'side-delt', 'Cable Lateral Raise', 2, 12, 15],
    ['accessory', 'rear-delt', 'Face Pull', 3, 12, 15],
  ],
  arms: [
    ['main', 'biceps', 'Barbell Curl', 3, 6, 10],
    ['main', 'triceps', 'Close-Grip Bench Press', 3, 6, 10],
    ['accessory', 'biceps', 'Incline Dumbbell Curl', 3, 8, 12],
    ['accessory', 'triceps', 'Overhead Cable Extension', 3, 10, 15],
    ['accessory', 'brachialis', 'Hammer Curl', 3, 10, 12],
    ['accessory', 'triceps', 'Rope Pushdown', 2, 12, 15],
  ],
};

// Exercises in the same `group` are swap-in alternatives for each other.
// `cat` is only for the "add an exercise" picker.
const G = (group, cat, names, extra = {}) => names.map((name) => ({ name, group, cat, ...extra }));
const LIBRARY = [
  ...G('chest-flat', 'Chest', ['Barbell Bench Press', 'Dumbbell Bench Press', 'Machine Chest Press', 'Smith Machine Bench Press'], { compound: true }),
  ...G('chest-incline', 'Chest', ['Incline Dumbbell Press', 'Incline Barbell Bench', 'Incline Smith Press', 'Incline Machine Press'], { compound: true }),
  ...G('chest-fly', 'Chest', ['Cable Fly', 'Pec Deck', 'Dumbbell Fly', 'Low-to-High Cable Fly']),
  ...G('shoulder-press', 'Shoulders', ['Overhead Press', 'Seated DB Shoulder Press', 'Machine Shoulder Press', 'Arnold Press'], { compound: true }),
  ...G('side-delt', 'Shoulders', ['Lateral Raise', 'Cable Lateral Raise', 'Machine Lateral Raise', 'Lean-Away Lateral Raise']),
  ...G('rear-delt', 'Shoulders', ['Face Pull', 'Reverse Pec Deck', 'Rear Delt Fly', 'Cable Rear Delt Fly']),
  ...G('triceps', 'Triceps', ['Triceps Pushdown', 'Rope Pushdown', 'Overhead Cable Extension', 'Skull Crushers', 'Single-Arm Cable Extension']),
  ...G('triceps', 'Triceps', ['Dips', 'Close-Grip Bench Press'], { compound: true }),
  ...G('vertical-pull', 'Back', ['Pull-Up', 'Chin-Up', 'Assisted Pull-Up', 'Lat Pulldown', 'Neutral-Grip Pulldown', 'Single-Arm Pulldown'], { compound: true }),
  ...G('horizontal-row', 'Back', ['Barbell Row', 'Chest-Supported Row', 'Seated Cable Row', 'One-Arm Dumbbell Row', 'T-Bar Row', 'Machine Row'], { compound: true }),
  ...G('shrug', 'Back', ['Barbell Shrug', 'Dumbbell Shrug', 'Cable Shrug']),
  ...G('biceps', 'Biceps', ['Barbell Curl', 'Dumbbell Curl', 'Cable Curl', 'Incline Dumbbell Curl', 'EZ-Bar Curl']),
  ...G('brachialis', 'Biceps', ['Hammer Curl', 'Preacher Curl', 'Cross-Body Hammer Curl', 'Reverse Curl']),
  ...G('squat', 'Legs', ['Back Squat', 'Hack Squat', 'Front Squat', 'Smith Machine Squat'], { compound: true, lower: true }),
  ...G('hinge', 'Legs', ['Romanian Deadlift', 'Deadlift', 'Stiff-Leg Deadlift', 'Dumbbell RDL', 'Smith Machine RDL', 'Cable Pull-Through'], { compound: true, lower: true }),
  ...G('glute', 'Legs', ['Hip Thrust', 'Glute Bridge', 'Cable Kickback'], { lower: true }),
  ...G('quad-2', 'Legs', ['Leg Press', 'Bulgarian Split Squat', 'Walking Lunge', 'Step-Up', 'Goblet Squat'], { compound: true, lower: true }),
  ...G('hamstring', 'Legs', ['Lying Leg Curl', 'Seated Leg Curl', 'Nordic Curl']),
  ...G('quad-iso', 'Legs', ['Leg Extension', 'Single-Leg Extension', 'Sissy Squat']),
  ...G('adductor', 'Legs', ['Adductor Machine', 'Copenhagen Plank']),
  ...G('calves', 'Legs', ['Standing Calf Raise', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Single-Leg Calf Raise']),
  ...G('core', 'Core', ['Cable Crunch', 'Hanging Leg Raise', 'Ab Wheel Rollout', 'Decline Crunch', 'Cable Woodchop', 'Pallof Press']),
];

// Starting-weight estimates for exercises you haven't logged yet:
// [equipment, anchor lift, ratio of the anchor's estimated max]. Dumbbell
// ratios are per hand. Bodyweight exercises progress by reps.
const BASE_LIFTS = ['Barbell Bench Press', 'Overhead Press', 'Barbell Row', 'Back Squat', 'Romanian Deadlift'];
const ESTIMATES = {
  'Barbell Bench Press': ['barbell', 'Barbell Bench Press', 1], 'Dumbbell Bench Press': ['db', 'Barbell Bench Press', 0.38],
  'Machine Chest Press': ['machine', 'Barbell Bench Press', 0.85], 'Smith Machine Bench Press': ['machine', 'Barbell Bench Press', 0.9],
  'Incline Dumbbell Press': ['db', 'Barbell Bench Press', 0.32], 'Incline Barbell Bench': ['barbell', 'Barbell Bench Press', 0.8],
  'Incline Smith Press': ['machine', 'Barbell Bench Press', 0.78], 'Incline Machine Press': ['machine', 'Barbell Bench Press', 0.72],
  'Cable Fly': ['cable', 'Barbell Bench Press', 0.14], 'Pec Deck': ['machine', 'Barbell Bench Press', 0.45],
  'Dumbbell Fly': ['db', 'Barbell Bench Press', 0.16], 'Low-to-High Cable Fly': ['cable', 'Barbell Bench Press', 0.12],
  'Overhead Press': ['barbell', 'Overhead Press', 1], 'Seated DB Shoulder Press': ['db', 'Overhead Press', 0.4],
  'Machine Shoulder Press': ['machine', 'Overhead Press', 0.9], 'Arnold Press': ['db', 'Overhead Press', 0.34],
  'Lateral Raise': ['db', 'Overhead Press', 0.16], 'Cable Lateral Raise': ['cable', 'Overhead Press', 0.1],
  'Machine Lateral Raise': ['machine', 'Overhead Press', 0.3], 'Lean-Away Lateral Raise': ['db', 'Overhead Press', 0.12],
  'Face Pull': ['cable', 'Barbell Row', 0.3], 'Reverse Pec Deck': ['machine', 'Barbell Row', 0.32],
  'Rear Delt Fly': ['db', 'Barbell Row', 0.09], 'Cable Rear Delt Fly': ['cable', 'Barbell Row', 0.08],
  'Triceps Pushdown': ['cable', 'Barbell Bench Press', 0.33], 'Rope Pushdown': ['cable', 'Barbell Bench Press', 0.28],
  'Overhead Cable Extension': ['cable', 'Barbell Bench Press', 0.28], 'Skull Crushers': ['barbell', 'Barbell Bench Press', 0.32],
  'Single-Arm Cable Extension': ['cable', 'Barbell Bench Press', 0.1], 'Close-Grip Bench Press': ['barbell', 'Barbell Bench Press', 0.85],
  Dips: ['bw'], 'Pull-Up': ['bw'], 'Chin-Up': ['bw'], 'Assisted Pull-Up': ['assist'],
  'Lat Pulldown': ['cable', 'Barbell Row', 0.9], 'Neutral-Grip Pulldown': ['cable', 'Barbell Row', 0.9], 'Single-Arm Pulldown': ['cable', 'Barbell Row', 0.42],
  'Barbell Row': ['barbell', 'Barbell Row', 1], 'Chest-Supported Row': ['machine', 'Barbell Row', 0.85], 'Seated Cable Row': ['cable', 'Barbell Row', 0.9],
  'One-Arm Dumbbell Row': ['db', 'Barbell Row', 0.45], 'T-Bar Row': ['machine', 'Barbell Row', 0.9], 'Machine Row': ['machine', 'Barbell Row', 0.9],
  'Barbell Shrug': ['barbell', 'Romanian Deadlift', 0.9], 'Dumbbell Shrug': ['db', 'Romanian Deadlift', 0.38], 'Cable Shrug': ['cable', 'Romanian Deadlift', 0.6],
  'Barbell Curl': ['barbell', 'Barbell Row', 0.42], 'Dumbbell Curl': ['db', 'Barbell Row', 0.19], 'Cable Curl': ['cable', 'Barbell Row', 0.38],
  'Incline Dumbbell Curl': ['db', 'Barbell Row', 0.15], 'EZ-Bar Curl': ['barbell', 'Barbell Row', 0.42],
  'Hammer Curl': ['db', 'Barbell Row', 0.21], 'Preacher Curl': ['machine', 'Barbell Row', 0.33], 'Cross-Body Hammer Curl': ['db', 'Barbell Row', 0.19], 'Reverse Curl': ['barbell', 'Barbell Row', 0.3],
  'Back Squat': ['barbell', 'Back Squat', 1], 'Hack Squat': ['machine', 'Back Squat', 1.05], 'Front Squat': ['barbell', 'Back Squat', 0.8], 'Smith Machine Squat': ['machine', 'Back Squat', 0.95],
  'Romanian Deadlift': ['barbell', 'Romanian Deadlift', 1], Deadlift: ['barbell', 'Romanian Deadlift', 1.2], 'Stiff-Leg Deadlift': ['barbell', 'Romanian Deadlift', 0.95], 'Dumbbell RDL': ['db', 'Romanian Deadlift', 0.4], 'Smith Machine RDL': ['machine', 'Romanian Deadlift', 0.9], 'Cable Pull-Through': ['cable', 'Romanian Deadlift', 0.35],
  'Hip Thrust': ['barbell', 'Back Squat', 1.1], 'Glute Bridge': ['barbell', 'Back Squat', 0.9], 'Cable Kickback': ['cable', 'Back Squat', 0.1],
  'Leg Press': ['machine', 'Back Squat', 1.8], 'Bulgarian Split Squat': ['db', 'Back Squat', 0.22], 'Walking Lunge': ['db', 'Back Squat', 0.22],
  'Step-Up': ['db', 'Back Squat', 0.2], 'Goblet Squat': ['db', 'Back Squat', 0.35],
  'Lying Leg Curl': ['machine', 'Romanian Deadlift', 0.35], 'Seated Leg Curl': ['machine', 'Romanian Deadlift', 0.4], 'Nordic Curl': ['bw'],
  'Leg Extension': ['machine', 'Back Squat', 0.5], 'Single-Leg Extension': ['machine', 'Back Squat', 0.24], 'Sissy Squat': ['bw'],
  'Adductor Machine': ['machine', 'Back Squat', 0.6], 'Copenhagen Plank': ['bw'],
  'Standing Calf Raise': ['machine', 'Back Squat', 0.9], 'Seated Calf Raise': ['machine', 'Back Squat', 0.5],
  'Leg Press Calf Raise': ['machine', 'Back Squat', 1.3], 'Single-Leg Calf Raise': ['db', 'Back Squat', 0.12],
  'Cable Crunch': ['cable', 'Barbell Row', 0.45], 'Hanging Leg Raise': ['bw'], 'Ab Wheel Rollout': ['bw'], 'Decline Crunch': ['bw'],
  'Cable Woodchop': ['cable', 'Barbell Row', 0.22], 'Pallof Press': ['cable', 'Barbell Row', 0.15],
};
// When there's nothing to go on, start light enough for anyone and calibrate.
const DEFAULT_START = { barbell: [65, 30], db: [20, 8], cable: [40, 20], machine: [50, 25], bw: [0, 0], assist: [60, 25] };
const equipmentOf = (name) => (ESTIMATES[libFor(name) ? libFor(name).name : name] || ['machine'])[0];
const isBodyweight = (name) => equipmentOf(name) === 'bw';
// The machine takes some of your weight: the number is help, so less is harder.
const isAssisted = (name) => equipmentOf(name) === 'assist';
const wText = (name, w, p) => (isAssisted(name) && w ? `${fmtW(w, p)} assist` : fmtW(w, p));

// Muscle groups on the body scan. Must match MUSCLE_IDS in body3d.js.
const MUSCLES = {
  chest: { label: 'Chest', region: 'Chest & shoulders' },
  frontDelts: { label: 'Front delts', region: 'Chest & shoulders' },
  sideDelts: { label: 'Side delts', region: 'Chest & shoulders' },
  rearDelts: { label: 'Rear delts', region: 'Chest & shoulders' },
  lats: { label: 'Lats', region: 'Back' },
  upperBack: { label: 'Upper back', region: 'Back' },
  traps: { label: 'Traps', region: 'Back' },
  lowerBack: { label: 'Lower back', region: 'Back' },
  biceps: { label: 'Biceps', region: 'Arms' },
  triceps: { label: 'Triceps', region: 'Arms' },
  forearms: { label: 'Forearms', region: 'Arms' },
  quads: { label: 'Quads', region: 'Legs' },
  hamstrings: { label: 'Hamstrings', region: 'Legs' },
  glutes: { label: 'Glutes', region: 'Legs' },
  adductors: { label: 'Adductors', region: 'Legs' },
  calves: { label: 'Calves', region: 'Legs' },
  abs: { label: 'Abs', region: 'Core' },
  obliques: { label: 'Obliques', region: 'Core' },
};
const REGIONS = ['Chest & shoulders', 'Back', 'Arms', 'Legs', 'Core'];

// How hard each exercise group works each muscle: 1 = main mover, 0.5 = helper.
const GROUP_MUSCLES = {
  'chest-flat': { chest: 1, frontDelts: 0.5, triceps: 0.5 },
  'chest-incline': { chest: 1, frontDelts: 0.5, triceps: 0.5 },
  'chest-fly': { chest: 1 },
  'shoulder-press': { frontDelts: 1, sideDelts: 0.5, triceps: 0.5 },
  'side-delt': { sideDelts: 1 },
  'rear-delt': { rearDelts: 1, upperBack: 0.5 },
  triceps: { triceps: 1 },
  'vertical-pull': { lats: 1, biceps: 0.5, upperBack: 0.5 },
  'horizontal-row': { upperBack: 1, lats: 0.5, rearDelts: 0.5, biceps: 0.5 },
  shrug: { traps: 1, forearms: 0.5 },
  biceps: { biceps: 1, forearms: 0.5 },
  brachialis: { biceps: 1, forearms: 1 },
  squat: { quads: 1, glutes: 0.5, adductors: 0.5 },
  hinge: { hamstrings: 1, glutes: 1, lowerBack: 0.5 },
  glute: { glutes: 1, hamstrings: 0.5 },
  'quad-2': { quads: 1, glutes: 1, adductors: 0.5 },
  hamstring: { hamstrings: 1 },
  'quad-iso': { quads: 1 },
  adductor: { adductors: 1 },
  calves: { calves: 1 },
  core: { abs: 1, obliques: 0.5 },
};
const NAME_MUSCLES = {
  Dips: { triceps: 1, chest: 0.5, frontDelts: 0.5 },
  'Close-Grip Bench Press': { triceps: 1, chest: 0.5, frontDelts: 0.5 },
  Deadlift: { hamstrings: 1, glutes: 1, lowerBack: 1, traps: 0.5, forearms: 0.5 },
  'Face Pull': { rearDelts: 1, upperBack: 0.5, traps: 0.5 },
  'Cable Woodchop': { obliques: 1, abs: 0.5 },
  'Pallof Press': { obliques: 1, abs: 0.5 },
};
// Best guess for custom exercises, checked in order.
const KEYWORD_MUSCLES = [
  [/calf/, { calves: 1 }],
  [/leg ext/, { quads: 1 }],
  [/leg curl|hamstring|nordic/, { hamstrings: 1 }],
  [/squat|leg press|lunge|step.?up/, { quads: 1, glutes: 0.5 }],
  [/deadlift|rdl|hip thrust|glute|good morning/, { glutes: 1, hamstrings: 1 }],
  [/adduct/, { adductors: 1 }],
  [/oblique|twist|woodchop|side plank/, { obliques: 1, abs: 0.5 }],
  [/crunch|ab |abs|plank|sit.?up|leg raise|core/, { abs: 1, obliques: 0.5 }],
  [/shrug/, { traps: 1 }],
  [/face pull|rear delt|reverse fly/, { rearDelts: 1 }],
  [/pull.?up|chin.?up|pulldown|lat /, { lats: 1, biceps: 0.5 }],
  [/row/, { upperBack: 1, lats: 0.5 }],
  [/curl/, { biceps: 1 }],
  [/tricep|pushdown|skull|extension|dip/, { triceps: 1 }],
  [/lateral|side raise/, { sideDelts: 1 }],
  [/shoulder|overhead|military|ohp|arnold/, { frontDelts: 1, sideDelts: 0.5 }],
  [/bench|chest|fly|push.?up|press/, { chest: 1, triceps: 0.5 }],
];

const GOALS = {
  muscle: { label: 'Build muscle', rate: 'Aim to gain about 0.25–0.5% of your body weight a week.', dir: 1 },
  strength: { label: 'Get stronger', rate: 'Keep your weight steady or creeping up slowly.', dir: 0.5 },
  fat: { label: 'Lose fat', rate: 'Aim to lose about 0.5–1% of your body weight a week.', dir: -1 },
  maintain: { label: 'Maintain', rate: 'Keep your weekly average within about 1% of where it is.', dir: 0 },
};

/* ---------- helpers ---------- */

const $ = (sel) => document.querySelector(sel);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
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
function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); }
function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
function prettyDate(s) { return parseDate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
function shortDate(s) { return parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
function fmtW(w, p) { return w ? `${+w.toFixed(1)} ${p.units}` : 'BW'; }
function roundTo(x, step) { return Math.round(x / step) * step; }
const e1rm = (w, r) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30)); // Epley
const initials = (name) => String(name).trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
};
const icon = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

/* ---------- state ---------- */

let state = load();
const ui = { draft: {}, folds: {}, tab: 'today', planDay: null, progEx: null, swap: null, summary: null, muscle: null, coachBusy: false };

function load() {
  let s = null;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) s = JSON.parse(raw);
  } catch (e) { /* storage unavailable or corrupt: start fresh */ }
  s = s || { profiles: {}, activeId: null };
  for (const p of Object.values(s.profiles)) {
    try { migrate(p); } catch (e) { reportError(e); } // one bad upgrade step must never blank the app
  }
  return s;
}
function save() {
  state.savedAt = Date.now();
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { if (!cloud.ready) toast('Could not save: storage is full or blocked'); }
  schedulePush();
}

/* =========================================================================
   Account sync. Inside the Claude viewer the page gets a private store on
   the signed-in person's account (the `db` capability). Browser storage
   stays as a fast local copy; the account copy is what survives reloads,
   republishes and switching devices. Workouts are stored one document per
   profile per month so no document gets near the size limit. The AI key
   never leaves the device.
   ========================================================================= */

const cloud = { db: null, uid: null, ready: false, status: 'local', timer: null, busy: false, again: false, last: {} };

function cloudDocs(st) {
  const docs = {};
  const profiles = {};
  for (const [id, p] of Object.entries(st.profiles)) {
    const { logs, meals, ...rest } = p;
    profiles[id] = rest;
    for (const l of logs || []) {
      const key = `logs~${id}~${l.date.slice(0, 7)}`;
      (docs[key] = docs[key] || { logs: [] }).logs.push(l);
    }
    for (const m of meals || []) {
      const key = `meals~${id}~${m.date.slice(0, 7)}`;
      (docs[key] = docs[key] || { meals: [] }).meals.push(m);
    }
  }
  docs.state = { v: 2, savedAt: st.savedAt || Date.now(), activeId: st.activeId, aiOn: st.aiOn !== false, profiles, ...(st.resetAt ? { resetAt: st.resetAt } : {}) };
  return docs;
}

function stateFromCloud(docs) {
  const meta = docs.state;
  const st = { profiles: {}, activeId: meta.activeId, aiOn: meta.aiOn, savedAt: meta.savedAt, ...(meta.resetAt ? { resetAt: meta.resetAt } : {}) };
  for (const [id, p] of Object.entries(meta.profiles || {})) st.profiles[id] = { ...p, logs: [], meals: [] };
  for (const [key, d] of Object.entries(docs)) {
    const [kind, pid] = key.split('~');
    if (kind === 'logs' && st.profiles[pid]) st.profiles[pid].logs.push(...(d.logs || []));
    if (kind === 'meals' && st.profiles[pid]) st.profiles[pid].meals.push(...(d.meals || []));
  }
  for (const p of Object.values(st.profiles)) migrate(p);
  if (!st.profiles[st.activeId]) st.activeId = Object.keys(st.profiles)[0] || null;
  return st;
}

// A short private log of errors on the person's own account, so problems
// that only happen inside their viewer can be looked at. Never shared.
const diagLog = [];
function diag(msg) {
  diagLog.push({ t: new Date().toISOString(), v: BUILD, msg: String(msg).slice(0, 400) });
  if (diagLog.length > 30) diagLog.shift();
  if (cloud.ready) cloud.db.collection(`data/users/${cloud.uid}`).doc('diag').set({ ua: navigator.userAgent.slice(0, 200), log: diagLog }).catch(() => {});
}

function schedulePush() {
  if (!cloud.ready) return;
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(pushCloud, 1200);
}

async function pushCloud() {
  if (!cloud.ready) return;
  if (cloud.busy) { cloud.again = true; return; }
  cloud.busy = true;
  try {
    const docs = cloudDocs(state);
    const col = cloud.db.collection(`data/users/${cloud.uid}`);
    for (const [id, body] of Object.entries(docs)) {
      const json = JSON.stringify(body);
      if (cloud.last[id] === json) continue;
      await col.doc(id).set(body); // one write at a time
      cloud.last[id] = json;
    }
    for (const id of Object.keys(cloud.last)) {
      if (!docs[id]) { await col.doc(id).delete(); delete cloud.last[id]; }
    }
    if (cloud.status !== 'cloud') { cloud.status = 'cloud'; refreshSyncLine(); }
  } catch (e) {
    const code = e && e.code;
    diag(`sync: ${code || ''} ${e && e.message}`);
    cloud.status = code === 'invalid_argument' ? 'readonly' : code === 'quota_exceeded' ? 'full' : 'error';
    refreshSyncLine();
    if (code === 'invalid_argument' || code === 'quota_exceeded' || code === 'revoked') cloud.ready = code !== 'revoked' && code !== 'invalid_argument';
  } finally {
    cloud.busy = false;
    if (cloud.again) { cloud.again = false; schedulePush(); }
  }
}

async function cloudInit() {
  if (!window.claude || typeof window.claude.use !== 'function') return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const uid = await user.id();
    if (!uid) return;
    cloud.db = db;
    cloud.uid = uid;
    const snap = await db.collection(`data/users/${uid}`).get();
    const docs = {};
    // the account hands back read-only objects: copy them so the app can edit its state
    for (const d of snap.docs) if (d.exists) docs[d.id] = JSON.parse(JSON.stringify(d.data()));
    if (docs.diag && Array.isArray(docs.diag.log)) diagLog.push(...docs.diag.log.slice(-20));
    delete docs.diag; // not part of the app's data
    for (const [id, body] of Object.entries(docs)) cloud.last[id] = JSON.stringify(body);
    cloud.ready = true;
    cloud.status = 'cloud';
    earlyErrors.splice(0).forEach((m) => diag(m));
    const local = Object.keys(state.profiles).length;
    // a "start over" from any device wins over older copies, even ones this device saved since
    const resetHere = docs.state && docs.state.resetAt && docs.state.resetAt !== state.resetAt;
    if (docs.state && (resetHere || (docs.state.savedAt || 0) >= (state.savedAt || 0))) {
      // the account copy is newer: use it (keeping this device's AI key)
      const aiKey = state.aiKey;
      state = stateFromCloud(docs);
      if (aiKey) state.aiKey = aiKey;
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* the account copy is enough */ }
      for (const [id, body] of Object.entries(cloudDocs(state))) cloud.last[id] = JSON.stringify(body);
      if (!local && Object.keys(state.profiles).length) toast('Welcome back! Restored from your Claude account');
      render();
    } else if (local) {
      schedulePush(); // first visit with the account store: upload what this device has
    }
    refreshSyncLine();
  } catch (e) {
    cloud.status = 'error';
    diag(`account load: ${e && e.code || ''} ${e && e.message}`);
    refreshSyncLine();
  }
}

function syncLine() {
  return {
    cloud: '✅ Saved to your Claude account. It stays when you reload and follows you to other devices where you\'re signed in.',
    local: '📱 Saved on this device only. Open the app inside Claude while signed in to keep it on your account.',
    readonly: '⚠️ This link is view-only for you, so your progress is only saved on this device. Ask the owner to give you Contributor access.',
    full: '⚠️ Your account storage for this app is full. Delete old workouts or profiles to keep saving.',
    error: '⚠️ Couldn\'t reach your account just now. Your progress is saved on this device and will sync when it can.',
  }[cloud.status];
}
function refreshSyncLine() { const el = document.getElementById('syncLine'); if (el) el.textContent = syncLine(); }
const P = () => state.profiles[state.activeId];

function defaultInc(units, lib) {
  if (lib && lib.lower && lib.compound) return units === 'kg' ? 5 : 10;
  return units === 'kg' ? 2.5 : 5;
}
function makeSlot(role, group, name, sets, repMin, repMax, units) {
  return { id: uid(), role, group, name, sets, repMin, repMax, baseSets: sets, baseMin: repMin, baseMax: repMax, inc: defaultInc(units, libFor(name)), locked: false };
}
function ensureTemplates(p) {
  for (const d of SPLITS[p.split].days) {
    if (!p.templates[d]) p.templates[d] = TEMPLATES[d].map(([r, g, n, s, a, b]) => makeSlot(r, g, n, s, a, b, p.units));
  }
}
function newProfile({ name, units, split, days, goal }) {
  const set = days.slice(); // which weekdays (Sun..Sat) they train
  const p = {
    id: uid(), name, units, split, restSec: 120, createdAt: dateStr(),
    schedule: { days: set }, templates: {}, logs: [], session: null,
    body: { goal, heightCm: '', birthYear: '', goalWeight: '' }, weights: [],
    block: null, rotationHistory: {},
  };
  migrate(p); // fills in every field a saved profile has (baselines, notes, …)
  fitVolume(p);
  return p;
}

// Bring profiles saved by older versions of the app up to date.
function migrate(p) {
  if (!p.split) {
    p.split = 'ppl';
    for (const [day, list] of Object.entries(p.templates || {})) {
      p.templates[day] = list.map((ex, i) => {
        const lib = libFor(ex.name);
        return {
          ...ex, role: ex.role || (i < 2 ? 'main' : 'accessory'), group: ex.group || (lib ? lib.group : 'custom'),
          baseSets: ex.baseSets || ex.sets, baseMin: ex.baseMin || ex.repMin, baseMax: ex.baseMax || ex.repMax, locked: !!ex.locked,
        };
      });
    }
  }
  p.templates = p.templates || {};
  p.createdAt = p.createdAt || (p.logs && p.logs.length ? [...p.logs].sort((a, b) => a.date.localeCompare(b.date))[0].date : dateStr());
  p.body = { goal: 'muscle', heightCm: '', birthYear: '', goalWeight: '', ...(p.body || {}) };
  if (!GOALS[p.body.goal]) p.body.goal = 'muscle';
  p.weights = p.weights || [];
  p.rotationHistory = p.rotationHistory || {};
  p.exerciseNotes = p.exerciseNotes || {};
  p.baselines = p.baselines || {};
  p.cardio = p.cardio || [];
  p.block = p.block || null;
  delete p.food;
  p.meals = p.meals || [];
  ensureTemplates(p);
  try { fitPullUps(p); } catch (e) { reportError(e); }
}

// Under 5 strict pull-ups, a couple of reps a set is too little work to build
// them. Full sets of 6-10 on the assisted machine build them faster, so the plan
// uses that until the help is nearly gone. Decided once (and again whenever the
// starting pull-up number changes), so a manual swap afterwards is respected.
function strictPullBest(p) {
  const b = p.baselines && p.baselines['pull-up'];
  let best = b ? b.r : null;
  for (const n of ['Pull-Up', 'Chin-Up']) for (const x of history(p, n)) for (const set of x.sets) best = Math.max(best || 0, set.r);
  return best;
}
function fitPullUps(p, recheck = false) {
  if (p.pullPlan && !recheck) return;
  const best = strictPullBest(p);
  const assisted = best === null ? p.body.experience !== 'exp' : best < STRICT_PULLUPS;
  p.pullPlan = assisted ? 'assisted' : 'strict';
  const from = assisted ? ['Pull-Up', 'Chin-Up'] : ['Assisted Pull-Up'];
  const to = assisted ? 'Assisted Pull-Up' : 'Pull-Up';
  const range = assisted ? [6, 10] : [5, 10];
  for (const t of Object.values(p.templates)) for (const slot of t) {
    if (slot.locked || !from.includes(slot.name)) continue;
    Object.assign(slot, { name: to, repMin: range[0], repMax: range[1], baseMin: range[0], baseMax: range[1], inc: defaultInc(p.units, libFor(to)) });
  }
  // a workout already open switches too, as long as no pull-up set is logged yet
  const s = p.session;
  if (s && !s.editing) {
    s.entries.forEach((e, i) => {
      if (!from.includes(e.name) || e.sets.some((x) => x.done)) return;
      const slot = Object.values(p.templates).flat().find((x) => x.id === e.exId);
      if (slot) s.entries[i] = { ...makeEntry(p, slot), planNote: e.planNote };
    });
  }
}

/* =========================================================================
   Progression engine
   Double progression: work inside a rep range; once every set hits the top
   of the range, add weight. If you've sat at one weight for 3+ sessions,
   it nudges you to go for the next weight, or to deload if you're stuck.
   ========================================================================= */

function sortedLogs(p) { return [...p.logs].sort((a, b) => a.date.localeCompare(b.date)); }
function history(p, name) {
  const k = keyOf(name);
  const out = [];
  for (const log of sortedLogs(p)) for (const e of log.entries) if (keyOf(e.name) === k && e.sets.length) out.push({ date: log.date, sets: e.sets, feel: e.feel, pain: e.pain, est: e.est, logId: log.id });
  return out;
}
const topWeight = (sets) => Math.max(...sets.map((s) => s.w));
// The weight most sets were done at (heavier wins a tie), so one failed
// heavy attempt followed by lighter sets is judged on the lighter sets.
function workingWeight(sets) {
  const count = {};
  for (const x of sets) if (x.r > 0) count[x.w] = (count[x.w] || 0) + 1;
  const ws = Object.keys(count).map(Number);
  if (!ws.length) return topWeight(sets);
  return ws.sort((a, b) => count[b] - count[a] || b - a)[0];
}

const plateStep = (p, name) => (p.units === 'kg' ? (equipmentOf(name) === 'db' ? 2 : 2.5) : 5);
const floorTo = (x, step) => Math.floor(x / step + 1e-9) * step;

// When someone doesn't know a lift, estimate its max from body weight and
// experience, on the low side; the first set's "too light / heavy" fixes it.
const BW_RATIOS = { 'Barbell Bench Press': 0.75, 'Overhead Press': 0.5, 'Barbell Row': 0.7, 'Back Squat': 1.0, 'Romanian Deadlift': 1.0 }; // a recreational lifter's max as a share of body weight, before the experience factor
const EXPERIENCE = {
  new: { label: 'New to lifting', f: 0.65, reps: 2 },
  some: { label: 'Some experience', f: 0.85, reps: 5 },
  exp: { label: 'Experienced', f: 1.05, reps: 9 },
};
const experienceOf = (p) => EXPERIENCE[p.body.experience] || EXPERIENCE.some;
function bodyWeight(p) { const st = weightStats(p); return st ? st.last.w : 0; }
function maxInfo(p, name) {
  const real = knownMax(p, name);
  if (real) return { max: real };
  const bw = bodyWeight(p);
  if (BW_RATIOS[name] && bw) return { max: bw * BW_RATIOS[name] * experienceOf(p).f, estimated: true };
  return { max: 0 };
}

// Best known max for a lift: logged history first, then the starting bests.
function knownMax(p, name) {
  const logged = bestE1rm(p, name);
  if (logged) return logged;
  const b = p.baselines && p.baselines[keyOf(name)];
  return b && b.w ? e1rm(b.w, b.r) : 0;
}

// A safe first weight for an exercise you've never logged: ~88% of what your
// estimated max says you could do for these reps, so a couple of reps stay in the tank.
function estimateStart(p, ex, reps) {
  const eq = equipmentOf(ex.name);
  const step = plateStep(p, ex.name);
  const est = ESTIMATES[libFor(ex.name) ? libFor(ex.name).name : ex.name];
  const bar = p.units === 'kg' ? 20 : 45;
  const floor = (w) => (eq === 'barbell' ? Math.max(bar, w) : w); // never below an empty bar
  if (est && est[1]) {
    const info = maxInfo(p, est[1]);
    const max = info.max * est[2];
    if (max > 0) return { weight: floor(Math.max(step, floorTo((max / (1 + reps / 30)) * 0.88, step))), source: info.estimated ? 'body weight' : est[1], estimated: !!info.estimated };
  }
  const d = DEFAULT_START[eq] || DEFAULT_START.machine;
  return { weight: d[p.units === 'kg' ? 1 : 0], source: null, estimated: true };
}

// Many hard or failed exercises in the last week means it's time to back off.
function needsRecovery(p) {
  const feels = sortedLogs(p).filter((l) => l.date >= addDays(dateStr(), -7)).flatMap((l) => l.entries.map((e) => e.feel).filter(Boolean));
  const rough = feels.filter((f) => f === 'hard' || f === 'fail').length;
  return feels.length >= 4 && rough / feels.length >= 0.5;
}

function suggest(p, ex) {
  if (isAssisted(ex.name)) return suggestAssisted(p, ex);
  return suggestCore(p, ex, history(p, ex.name), (w) => fmtW(w, p));
}

// Assisted pull-ups: progression runs on the weight you actually pull (body
// weight minus the help), so going up means less help and a reset means more.
function suggestAssisted(p, ex) {
  const bw = bodyWeight(p) || (p.units === 'kg' ? 80 : 180);
  const step = plateStep(p, ex.name);
  const cap = floorTo(bw * 0.75, step);
  const toAssist = (load) => clamp(Math.ceil((bw - load) / step - 1e-9) * step, 0, cap);
  const repsFor = (n) => Array.from({ length: ex.sets }, () => n);
  const h = history(p, ex.name);
  if (!h.length) {
    const b = p.baselines && p.baselines['pull-up'];
    const best = b ? b.r : Math.min(4, experienceOf(p).reps);
    const a = clamp(Math.ceil((bw * clamp(0.6 - 0.08 * best, 0.2, 0.6)) / step) * step, step, cap);
    const r = Math.round((ex.repMin + ex.repMax) / 2);
    return {
      action: 'start', weight: a, reps: repsFor(r), calibrate: true, estimated: true, title: `Start with ${fmtW(a, p)} assist`,
      note: `Set the machine to ${fmtW(a, p)} and do full, controlled reps, all the way down. Too easy or too hard? Mark it EASY or SHORT at the end. Less help over time means you're getting stronger.`,
    };
  }
  const loads = h.map((x) => ({ ...x, sets: x.sets.map((y) => ({ ...y, w: Math.max(0, bw - y.w) })) }));
  const r = suggestCore(p, { ...ex, inc: step }, loads, (load) => `${fmtW(toAssist(load), p)} assist`);
  const note = (r.note || '').replace('Add weight', 'Take some help off').replace('Drop about 10%', 'Add a little help');
  const a = toAssist(r.weight);
  if (a === 0) {
    return { ...r, weight: 0, action: 'graduate', title: 'Ready for strict pull-ups', note: "You're barely using any help now. Tap ⋯ → Swap and pick Pull-Up: strict sets are the next stage." };
  }
  return { ...r, weight: a, note };
}

function suggestCore(p, ex, h, W) {
  const step = plateStep(p, ex.name);
  const inc = ex.inc || step;
  const bw = isBodyweight(ex.name);
  const repsFor = (n) => Array.from({ length: ex.sets }, () => n);
  const mid = Math.round((ex.repMin + ex.repMax) / 2);

  if (!h.length) {
    if (bw) {
      const b = p.baselines && p.baselines[keyOf(ex.name)];
      const pull = /pull-up|chin-up/i.test(ex.name);
      if (b && b.r === 0 && pull) {
        return {
          action: 'swap', weight: 0, reps: repsFor(1), title: 'Swap for Lat Pulldown?',
          note: "You said you can't do one yet. Tap ⋯ → Swap and pick Lat Pulldown to build up to it, or try 1 slow rep a set (jump up, lower yourself down).",
        };
      }
      const best = b ? b.r : experienceOf(p).reps;
      const r = clamp(Math.round(best * 0.75), 1, ex.repMax + 5);
      return {
        action: 'start', weight: 0, reps: repsFor(r), calibrate: true, title: `Bodyweight × ${r}`,
        note: b ? `About 75% of your best (${b.r} reps), so every set stays clean.` : `A safe guess for your experience. Do ${r} clean reps a set and I'll adjust from there.`,
      };
    }
    const st = estimateStart(p, ex, mid);
    return {
      action: 'start', weight: st.weight, reps: repsFor(mid), calibrate: true, estimated: st.estimated,
      title: `Start at ${W(st.weight)}`,
      note: st.source === 'body weight'
        ? 'A safe guess from your body weight and experience. Too light or too heavy? Mark it EASY or SHORT at the end and next time adjusts.'
        : st.source
          ? keyOf(st.source) === keyOf(ex.name)
            ? 'From your best on this lift, with a couple of reps left in the tank. Too light or too heavy? Mark it EASY or SHORT at the end.'
            : `A safe first guess for this exercise, scaled from your ${st.source.toLowerCase()} strength. Too light or too heavy? Mark it EASY or SHORT at the end and next time adjusts.`
          : 'A light, safe starting weight. Too light or too heavy? Mark it EASY or SHORT at the end and next time adjusts.',
    };
  }

  const last = h[h.length - 1];
  const top = workingWeight(last.sets);
  const work = last.sets.filter((s) => s.w === top);
  const minReps = Math.min(...work.map((s) => s.r));
  let streak = 0;
  for (let i = h.length - 1; i >= 0 && workingWeight(h[i].sets) === top; i--) streak++;
  const lastReps = work.map((s) => s.r).join(', ');
  const feel = last.feel; // how the person said it felt last time
  const gap = daysBetween(last.date, dateStr());
  const pains = h.slice(-3).filter((x) => x.pain).length;

  // 1. Safety first: pain, then time off.
  if (last.pain) {
    const w = bw ? 0 : floorTo(top * (pains >= 2 ? 0.7 : 0.8), step);
    const r = repsFor(Math.max(ex.repMin, Math.min(ex.repMax, minReps)));
    return pains >= 2
      ? { action: 'swap', weight: w, reps: r, title: 'Swap this or go very light', note: 'This hurt in 2 of your last 3 sessions. Tap ⋯ → Swap to change it, or keep it very light. If the pain keeps coming back, get it checked by a physio or doctor.' }
      : { action: 'caution', weight: w, reps: r, title: bw ? 'Easy reps only' : `Go lighter: ${W(w)}`, note: 'It hurt last time. Lighter, slow and controlled today. Stop the moment it hurts again.' };
  }
  if (gap > 14 && !bw) {
    const f = gap > 28 ? 0.8 : 0.9;
    const w = floorTo(top * f, step);
    return {
      action: 'return', weight: w, reps: repsFor(mid), title: `Ease back in: ${W(w)}`,
      note: `It's been ${Math.round(gap / 7)} weeks since you did this. ${Math.round(f * 100)}% of your last weight so your joints catch up; you'll be back up fast.`,
    };
  }

  // 2. Normal progression (double progression, tuned by how it felt).
  let s;
  if (bw) {
    const targets = Array.from({ length: ex.sets }, (_, i) => (work[i] ? work[i].r : minReps) + (feel === 'hard' || feel === 'fail' ? 0 : 1));
    s = {
      action: 'build', weight: 0, reps: targets, title: 'Beat your reps',
      note: `Last time: ${lastReps}. ${feel === 'hard' || feel === 'fail' ? 'Match those reps with cleaner form.' : `Aim for ${targets.join(', ')}.`}${minReps >= ex.repMax + 5 ? ' You could start adding weight with a belt.' : ''}`,
    };
  } else if (work.length >= ex.sets && minReps >= ex.repMax && feel !== 'hard' && feel !== 'fail') {
    s = { action: 'increase', weight: top + inc, reps: repsFor(ex.repMin), title: `Go for ${W(top + inc)}`, note: `You hit ${ex.repMax}+ reps on every set at ${W(top)} (${lastReps}). Add weight and aim for ${ex.repMin}+ reps.` };
  } else if (feel === 'easy' && work.length >= ex.sets && minReps >= ex.repMin) {
    // the first weight was a guess from body weight, so "easy" moves it further
    const jump = last.est && h.length === 1 ? inc * 2 : inc;
    s = { action: 'increase', weight: top + jump, reps: repsFor(ex.repMin), title: `Go for ${W(top + jump)}`, note: `You said ${W(top)} felt easy (${lastReps}). Move up now and aim for ${ex.repMin}+ reps.` };
  } else if (feel === 'hard' && last.est && h.length === 1) {
    const lighter = Math.max(step, floorTo(top * 0.9, step));
    s = { action: 'build', weight: lighter, reps: repsFor(ex.repMin + 1), title: `Settle in at ${W(lighter)}`, note: `${W(top)} was a first guess and came up short, so this starts about 10% lighter. Build from here.` };
  } else if ((feel === 'hard' || feel === 'fail') && minReps >= ex.repMin) {
    s = { action: 'build', weight: top, reps: Array.from({ length: ex.sets }, (_, i) => clamp(work[i] ? work[i].r : minReps, ex.repMin, ex.repMax)), title: `Own ${W(top)} first`, note: `Last time felt ${feel === 'fail' ? 'like a grind' : 'hard'} (${lastReps}). Same weight, match those reps with cleaner form, then build from there.` };
  } else if (streak >= 3 && minReps >= ex.repMin) {
    s = { action: 'push', weight: top + inc, reps: repsFor(ex.repMin), title: `Time to try ${W(top + inc)}`, note: `You've been at ${W(top)} for ${streak} sessions. You're strong enough. Go for the next weight, even if it's only ${ex.repMin} reps.` };
  } else if (streak >= 3 || (feel === 'fail' && streak >= 2)) {
    const lighter = Math.max(0, floorTo(top * 0.9, step));
    s = { action: 'deload', weight: lighter, reps: repsFor(Math.min(ex.repMax, ex.repMin + 2)), title: `Reset to ${W(lighter)}`, note: `Stuck at ${W(top)} for ${streak} sessions. Drop about 10%, build back up with good reps and you'll pass it.` };
  } else {
    const targets = Array.from({ length: ex.sets }, (_, i) => clamp((work[i] ? work[i].r : minReps) + 1, ex.repMin, ex.repMax));
    s = { action: 'build', weight: top, reps: targets, title: `Stay at ${W(top)}, beat your reps`, note: `Last time: ${lastReps}. Aim for ${targets.join(', ')}. Once every set hits ${ex.repMax}, you move up.` };
  }

  // 3. Scheduled recovery week, then whole-body fatigue: back everything off.
  if (isRecoveryWeek(p) && !bw && ['increase', 'push', 'build'].includes(s.action)) {
    const w = floorTo(Math.min(s.weight, top) * 0.9, step);
    return { action: 'recovery', weight: w, reps: repsFor(mid), title: `Recovery week: ${W(w)}`, note: `Every ${recoveryEvery(p)} weeks at ${trainingDays(p)} days a week you get a lighter week so joints and muscles catch up. You'll come back stronger next week.` };
  }
  if (needsRecovery(p) && !bw && ['increase', 'push', 'build'].includes(s.action)) {
    const w = floorTo(Math.min(s.weight, top) * 0.9, step);
    return { action: 'recovery', weight: w, reps: repsFor(mid), title: `Recovery day: ${W(w)}`, note: 'A lot of your sets this week felt hard. 10% lighter today so you recover, then you push again next session.' };
  }
  return s;
}

function bestE1rm(p, name, excludeLogId = null) {
  let best = 0;
  for (const s of history(p, name)) if (s.logId !== excludeLogId) for (const set of s.sets) best = Math.max(best, e1rm(set.w, set.r));
  return best;
}

/* ---------- schedule ---------- */

const rotation = (p) => SPLITS[p.split].days;
function nextType(p) {
  const rot = rotation(p);
  if (p.nextOverride && rot.includes(p.nextOverride)) return p.nextOverride; // picked on Home for today
  const logs = sortedLogs(p).filter((l) => rot.includes(l.type));
  if (!logs.length) return rot[0];
  return rot[(rot.indexOf(logs[logs.length - 1].type) + 1) % rot.length];
}
function weekPlan(p) {
  const rot = rotation(p);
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
const trainingDays = (p) => p.schedule.days.filter(Boolean).length;

/* ---------- muscles ---------- */

function musclesFor(name) {
  const lib = libFor(name);
  if (lib) return NAME_MUSCLES[lib.name] || GROUP_MUSCLES[lib.group] || {};
  const n = ` ${String(name).toLowerCase()} `;
  for (const [re, m] of KEYWORD_MUSCLES) if (re.test(n)) return m;
  return {};
}

// How many sessions a week each muscle should get, from this person's own
// split and training days. 6-day PPL hits chest twice; 4-day upper/lower
// twice; a 5-day body-part split once.
function weeklyGoals(p) {
  const rot = rotation(p);
  const perDay = trainingDays(p) / rot.length;
  const goals = {};
  for (const id of Object.keys(MUSCLES)) {
    const main = rot.filter((d) => p.templates[d].some((ex) => (musclesFor(ex.name)[id] || 0) >= 1)).length;
    const any = rot.filter((d) => p.templates[d].some((ex) => musclesFor(ex.name)[id])).length;
    goals[id] = Math.max(1, Math.round(perDay * (main || any)));
  }
  return goals;
}

function weekStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // weeks start on Monday
  return d;
}

function scanRange(p, from, to) {
  const logs = p.logs.filter((l) => l.date >= from && l.date <= to);
  const muscles = {};
  for (const [id, m] of Object.entries(MUSCLES)) muscles[id] = { ...m, id, hits: 0, sets: 0, exercises: [] };
  for (const log of logs) {
    const best = {};
    for (const e of log.entries) {
      for (const [id, w] of Object.entries(musclesFor(e.name))) {
        best[id] = Math.max(best[id] || 0, w);
        muscles[id].sets += e.sets.length * w;
        if (!muscles[id].exercises.includes(e.name)) muscles[id].exercises.push(e.name);
      }
    }
    for (const [id, w] of Object.entries(best)) muscles[id].hits += w;
  }
  return { logs, muscles };
}

function weekScan(p) {
  const start = weekStart();
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const { logs, muscles } = scanRange(p, dateStr(start), dateStr(end));
  const goals = weeklyGoals(p);
  for (const m of Object.values(muscles)) { m.goal = goals[m.id]; m.coverage = Math.min(1, m.hits / m.goal); }
  return { start, end, workouts: logs.length, days: trainingDays(p), muscles };
}

/* =========================================================================
   Coach: every 2 weeks the main lifts stay put (so you keep progressing on
   them) and the accessory exercises around them rotate to fresh variations.
   It favours movements you haven't done lately, adds a set for muscles that
   got missed, and alternates heavier and higher-rep blocks.
   ========================================================================= */

function blockInfo(p) {
  const b = p.block;
  const day = daysBetween(b.start, dateStr());
  const len = blockDays(p);
  return { ...b, week: Math.min(len / 7, Math.floor(day / 7) + 1), next: addDays(b.start, len), daysLeft: Math.max(0, len - day) };
}
const blockStyle = (n) => (n % 2 === 0 ? { label: 'Volume', note: 'Lighter weight, higher reps on accessories' } : { label: 'Strength', note: 'Heavier accessories in your normal rep ranges' });

function recentCoverage(p) {
  const to = dateStr();
  const { muscles } = scanRange(p, addDays(to, -13), to);
  const goals = weeklyGoals(p);
  const out = {};
  for (const [id, m] of Object.entries(muscles)) out[id] = Math.min(1, m.hits / (goals[id] * 2));
  return out;
}

// Hard-to-learn moves only rotate in for people who said they have a lot of experience.
const ADVANCED = new Set(['nordic curl', 'sissy squat', 'copenhagen plank']);
function candidatesFor(p, day, slot) {
  const taken = new Set(p.templates[day].filter((s) => s !== slot).map((s) => keyOf(s.name)));
  const pro = p.body && p.body.experience === 'exp';
  const missing = new Set(p.unavailable || []);
  return LIBRARY.filter((l) => l.group === slot.group && !taken.has(keyOf(l.name)) && !missing.has(keyOf(l.name)) && (pro || !ADVANCED.has(keyOf(l.name))));
}

function primaryMuscle(slot) {
  const m = GROUP_MUSCLES[slot.group] || {};
  return Object.keys(m).find((k) => m[k] >= 1);
}

/* ---------- fitting training to the person's schedule ---------- */

// Weekly working sets per muscle (main mover = 1 set, helper = half), given
// how often each workout day comes round with this person's training days.
const SMALL_MUSCLES = new Set(['calves', 'abs', 'obliques', 'forearms', 'adductors', 'lowerBack', 'traps', 'rearDelts']);
const setRange = (m) => (SMALL_MUSCLES.has(m) ? [6, 14] : [10, 20]);
function weeklySets(p) {
  const rot = rotation(p);
  const perDay = trainingDays(p) / rot.length;
  const out = {};
  for (const d of rot) for (const slot of p.templates[d]) for (const [m, w] of Object.entries(musclesFor(slot.name))) out[m] = (out[m] || 0) + slot.sets * w * perDay;
  return out;
}

// Nudge accessory sets so each muscle lands in a sensible weekly range: fewer
// training days means more sets per session, more days means fewer.
function fitVolume(p) {
  const perDay = trainingDays(p) / rotation(p).length;
  if (!perDay) return 0;
  let changed = 0;
  for (let pass = 0; pass < 3; pass++) {
    const ws = weeklySets(p);
    for (const d of rotation(p)) {
      for (const slot of p.templates[d]) {
        if (slot.role !== 'accessory' || slot.locked) continue;
        const pm = primaryMuscle(slot) || Object.keys(musclesFor(slot.name)).find((k) => musclesFor(slot.name)[k] >= 1);
        if (!pm) continue;
        const [lo, hi] = setRange(pm);
        if ((ws[pm] || 0) < lo && slot.sets < 5) { slot.sets++; ws[pm] = (ws[pm] || 0) + perDay; changed++; }
        else if (ws[pm] > hi && slot.sets > 2) { slot.sets--; ws[pm] -= perDay; changed++; }
        else continue;
        slot.baseSets = slot.sets;
      }
    }
  }
  return changed;
}

// A lighter recovery week comes round more often the fewer rest days you take.
const recoveryEvery = (p) => (trainingDays(p) >= 6 ? 5 : trainingDays(p) >= 4 ? 6 : 8);
function ensureRecoveryWeek(p) {
  if (!p.logs.length) return;
  const wk = weekKey(dateStr());
  const from = p.lastRecoveryWeek || weekKey(sortedLogs(p)[0].date);
  if (wk !== from && daysBetween(from, wk) / 7 >= recoveryEvery(p)) { p.lastRecoveryWeek = wk; save(); }
}
const isRecoveryWeek = (p) => p.lastRecoveryWeek === weekKey(dateStr()) && p.skipRecovery !== weekKey(dateStr());

function applyRepScheme(slot, n) {
  const lib = libFor(slot.name);
  const volume = n % 2 === 0 && !(lib && lib.compound && lib.lower);
  slot.repMin = volume ? slot.baseMin + 3 : slot.baseMin;
  slot.repMax = volume ? slot.baseMax + 3 : slot.baseMax;
}

// The built-in coach: deterministic rules, no network needed.
function localPlan(p, n) {
  const cov = recentCoverage(p);
  // only judge "missed" muscles once there are two full weeks of workouts to look at
  const first = sortedLogs(p)[0];
  const enoughHistory = first && daysBetween(first.date, dateStr()) >= 13;
  const picks = [];
  for (const day of rotation(p)) {
    for (const slot of p.templates[day]) {
      if (slot.role !== 'accessory' || slot.locked || slot.group === 'custom') continue;
      const seen = p.rotationHistory[slot.id] || [];
      const cands = candidatesFor(p, day, slot).filter((c) => keyOf(c.name) !== keyOf(slot.name));
      if (!cands.length) continue;
      const scored = cands.map((c) => {
        const ago = seen.lastIndexOf(c.name);
        const fresh = ago < 0 ? 2 : (seen.length - ago) * 0.4; // longer since used = better
        const familiar = history(p, c.name).length ? 0.4 : 0; // can resume its progression
        return { c, score: fresh + familiar + Math.random() * 0.8 };
      }).sort((a, b) => b.score - a.score);
      const pm = primaryMuscle(slot);
      const missed = enoughHistory && pm && cov[pm] < 0.5;
      const sets = missed ? Math.min(5, slot.baseSets + 1) : slot.baseSets;
      picks.push({
        slot_id: slot.id, exercise: scored[0].c.name, sets,
        why: missed ? `${MUSCLES[pm].label} got less work than planned the last 2 weeks, so it gets an extra set.` : 'Fresh angle on the same muscles.',
      });
    }
  }
  const style = blockStyle(n);
  return { focus: `${style.label} block`, note: `${style.note}, with fresh variations on the same muscles.`, picks };
}

function findSlot(p, id) {
  for (const day of rotation(p)) {
    const slot = p.templates[day].find((s) => s.id === id);
    if (slot) return { day, slot };
  }
  return null;
}

function applyPlan(p, plan, source) {
  const n = p.block ? p.block.n + 1 : 1;
  const changes = [];
  for (const pick of plan.picks || []) {
    const hit = findSlot(p, pick.slot_id);
    if (!hit || hit.slot.role !== 'accessory' || hit.slot.locked) continue;
    const { day, slot } = hit;
    const valid = candidatesFor(p, day, slot).some((c) => c.name === pick.exercise) || pick.exercise === slot.name;
    if (!valid) continue;
    const from = slot.name;
    const hist = p.rotationHistory[slot.id] || [];
    p.rotationHistory[slot.id] = [...hist, from].slice(-8);
    slot.name = pick.exercise;
    slot.inc = defaultInc(p.units, libFor(slot.name));
    slot.sets = clamp(Math.round(pick.sets || slot.baseSets), 1, 6);
    if (source === 'ai' && pick.rep_min && pick.rep_max && pick.rep_min <= pick.rep_max) {
      slot.repMin = clamp(Math.round(pick.rep_min), 3, 30);
      slot.repMax = clamp(Math.round(pick.rep_max), slot.repMin, 30);
    } else {
      applyRepScheme(slot, n);
    }
    if (from !== slot.name || slot.sets !== slot.baseSets) changes.push({ day, from, to: slot.name, sets: slot.sets, why: pick.why || '' });
  }
  p.block = { n, start: dateStr(), source, focus: plan.focus || blockStyle(n).label, note: plan.note || '', changes };
  return changes.length;
}

// The optional AI coach: Claude plans the block using the person's own key.
async function aiPlan(p, n) {
  const key = state.aiKey;
  if (!key) throw new Error('no key');
  const { default: Anthropic } = await import('./vendor/anthropic-sdk.min.mjs');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });

  const cov = recentCoverage(p);
  const days = rotation(p).map((day) => ({
    day: dayLabel(day),
    exercises: p.templates[day].map((s) => ({
      slot_id: s.id,
      role: s.role === 'main' ? 'main lift (stays)' : s.locked ? 'accessory (locked by user, stays)' : 'accessory (rotate)',
      current: s.name, sets: s.baseSets, rep_range: `${s.baseMin}-${s.baseMax}`,
      ...(s.role === 'accessory' && !s.locked && s.group !== 'custom'
        ? { choose_from: candidatesFor(p, day, s).map((c) => c.name), recently_used: p.rotationHistory[s.id] || [] }
        : {}),
    })),
  }));
  const context = {
    goal: GOALS[p.body.goal].label,
    split: SPLITS[p.split].label,
    training_days_per_week: trainingDays(p),
    block_number: n,
    workouts_last_2_weeks: p.logs.filter((l) => l.date >= addDays(dateStr(), -13)).length,
    muscle_coverage_last_2_weeks: Object.fromEntries(Object.entries(cov).map(([k, v]) => [MUSCLES[k].label, Math.round(v * 100) + '%'])),
    days,
  };
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['focus', 'note', 'picks'],
    properties: {
      focus: { type: 'string' },
      note: { type: 'string' },
      picks: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['slot_id', 'exercise', 'sets', 'rep_min', 'rep_max', 'why'],
          properties: {
            slot_id: { type: 'string' },
            exercise: { type: 'string' },
            sets: { type: 'integer' },
            rep_min: { type: 'integer' },
            rep_max: { type: 'integer' },
            why: { type: 'string' },
          },
        },
      },
    },
  };
  const res = await client.beta.messages.create({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    system: 'You are a strength coach planning the next 2-week training block in a workout app. '
      + 'Main lifts and locked accessories stay exactly as they are; do not include them. '
      + 'For every accessory marked "rotate", pick one exercise from its choose_from list (copy the name exactly), '
      + 'preferring ones not in recently_used, so the person gets variety while training the same muscles. '
      + 'Give extra sets (max 5) to muscles with low recent coverage, and choose rep ranges that suit the goal. '
      + 'focus is a 2-4 word block theme. note is one or two plain, encouraging sentences to the lifter. '
      + 'why is one short sentence per pick.',
    messages: [{ role: 'user', content: JSON.stringify(context) }],
  });
  if (res.stop_reason === 'refusal') throw new Error('refused');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

async function rotateBlock(p, reason) {
  const n = p.block ? p.block.n + 1 : 1;
  let plan = null, source = 'coach';
  if (state.aiKey && state.aiOn !== false) {
    ui.coachBusy = true;
    render();
    try {
      plan = await aiPlan(p, n);
      source = 'ai';
    } catch (e) {
      toast("AI coach couldn't be reached, so the built-in coach planned this block");
    }
    ui.coachBusy = false;
  }
  if (!plan) plan = localPlan(p, n);
  const changed = applyPlan(p, plan, source);
  fitVolume(p);
  save();
  if (reason !== 'first') toast(`Fresh exercises: ${changed} swapped in`);
  render();
}

function ensureBlock(p) {
  ensureRecoveryWeek(p);
  if (!p.block) {
    p.block = { n: 1, start: dateStr(), source: 'coach', focus: 'Strength block', note: 'Your first block. Learn the movements and log every set.', changes: [] };
    save();
    return;
  }
  if (!p.session && !ui.coachBusy && !ui.rotating && daysBetween(p.block.start, dateStr()) >= blockDays(p)) {
    ui.rotating = true; // run after this render finishes
    setTimeout(() => rotateBlock(p, 'auto').finally(() => { ui.rotating = false; }));
  }
}

/* =========================================================================
   Body weight
   ========================================================================= */

function weightSeries(p) { return [...p.weights].sort((a, b) => a.date.localeCompare(b.date)); }
function weightStats(p) {
  const s = weightSeries(p);
  if (!s.length) return null;
  const last = s[s.length - 1];
  const since = (days) => {
    const cut = addDays(dateStr(), -days);
    const older = s.filter((x) => x.date <= cut);
    return older.length ? last.w - older[older.length - 1].w : null;
  };
  // weekly rate: least-squares slope over the last 4 weeks
  const recent = s.filter((x) => x.date >= addDays(dateStr(), -28));
  let rate = null;
  if (recent.length >= 3) {
    const xs = recent.map((x) => daysBetween(recent[0].date, x.date));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = recent.reduce((a, b) => a + b.w, 0) / recent.length;
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    if (den > 0) rate = (xs.reduce((a, x, i) => a + (x - mx) * (recent[i].w - my), 0) / den) * 7;
  }
  const week = s.filter((x) => x.date >= addDays(dateStr(), -6));
  const avg7 = week.length ? week.reduce((a, b) => a + b.w, 0) / week.length : null;
  return { last, change30: since(30), rate, avg7, count: s.length };
}

function trendVerdict(p, st) {
  if (!st || st.rate === null) return 'Weigh in 3+ times over the next couple of weeks and I’ll show your trend.';
  const pct = (st.rate / st.last.w) * 100;
  const g = p.body.goal;
  const r = `${st.rate > 0 ? '+' : ''}${st.rate.toFixed(1)} ${p.units}/week`;
  if (g === 'muscle') return pct < 0.1 ? `${r}. A little low for building muscle. Try adding a snack a day.` : pct > 0.75 ? `${r}. Faster than needed; some of that is likely fat.` : `${r}. Right on track for building muscle.`;
  if (g === 'fat') return pct > -0.25 ? `${r}. Slower than planned. Tighten up food a bit.` : pct < -1.2 ? `${r}. That's fast; make sure you keep your strength up.` : `${r}. Steady fat loss, nice.`;
  if (g === 'strength') return pct < -0.3 ? `${r}. Losing weight can stall strength; eat a bit more.` : `${r}. Good for strength.`;
  return Math.abs(pct) <= 0.25 ? `${r}. Holding steady.` : `${r}. Drifting ${pct > 0 ? 'up' : 'down'} a little.`;
}

/* =========================================================================
   Rendering
   ========================================================================= */

function render() {
  const p = P();
  if (!unlocked()) { $('#tabbar').hidden = true; $('#app').innerHTML = viewGate(); afterRender(null); return; }
  $('#tabbar').hidden = !p;
  // mid-workout the screen belongs to the workout: no tab bar over the list
  document.body.classList.toggle('in-workout', !!(p && p.session && !p.session.editing && ui.tab === 'today'));
  $('#profileChip').hidden = true; // the Profile tab already does this
  if (!p) { $('#app').innerHTML = viewOnboarding(); renderSheet(); afterRender(p); return; }
  if (!ui.planDay || !rotation(p).includes(ui.planDay)) ui.planDay = rotation(p)[0];
  ensureBlock(p);
  $('#profileChip').innerHTML = avatarHtml(p);
  $('#profileChip').setAttribute('aria-label', `${p.name}'s profile`);
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const views = { today: viewToday, fuel: sbFuel, progress: sbProgress, plan: viewWorkouts, profile: viewProfile };
  if (!views[ui.tab]) ui.tab = 'today';
  // the plan screens are reached from You and Progress; with none open, go back there
  if (ui.tab === 'plan' && !ui.wview && !(p.session && p.session.editing)) ui.tab = ui.backTab || 'profile';
  $('#app').innerHTML = views[ui.tab](p);
  if (ui.tab === 'today') mountScan();
  if (window.StickDemo) document.querySelectorAll('[data-demo]').forEach(StickDemo.mount);
  renderSheet();
  afterRender(p);
}

/* ---------- feel: small bits of motion when you tap ---------- */

const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let lastScreen = '';
function screenKey(p) {
  if (!p) return 'signup';
  const s = p.session;
  const home = s && !s.editing ? (ui.reviewing ? 'review' : 'live') : ui.summary ? 'done' : 'home';
  return `${ui.tab}|${ui.tab === 'today' ? home : ui.wview || ''}`;
}
// A new screen slides in and counts its numbers up; the button just tapped,
// redrawn fresh, gets a little bounce.
function afterRender(p) {
  const app = $('#app');
  const key = screenKey(p);
  if (key !== lastScreen && !calm()) {
    app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
    clearTimeout(afterRender.t);
    afterRender.t = setTimeout(() => app.classList.remove('enter'), 700);
    app.querySelectorAll('[data-count]').forEach(countUp);
  }
  lastScreen = key;
  if (ui.pop && !calm()) {
    const el = document.querySelector(ui.pop);
    if (el) { el.classList.remove('popped'); void el.offsetWidth; el.classList.add('popped'); }
  }
}
function countUp(el) {
  const to = +el.dataset.count, pre = el.dataset.prefix || '';
  if (!Number.isFinite(to) || !to) return;
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 600);
    el.textContent = pre + Math.round(to * (1 - (1 - k) ** 3)).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const keys = ['action', 'ei', 'val', 'tab', 'type', 'v', 'id', 'seg'].filter((k) => b.dataset[k] !== undefined);
  ui.pop = keys.length ? `button${keys.map((k) => `[data-${k}="${CSS.escape(b.dataset[k])}"]`).join('')}` : null;
  if (!calm()) { b.classList.remove('popped'); void b.offsetWidth; b.classList.add('popped'); } // buttons that aren't redrawn
  setTimeout(() => { ui.pop = null; }, 0);
  if (b.classList.contains('sb-btn')) { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no haptics here */ } }
}, true);

// Sign-up is one screen: body weight, days a week, experience. Everything
// else has a default (plan from the number of days, weights from body
// weight) and can be changed later in You.
function viewOnboarding() {
  const opt = (seg, vals, on) => `<div class="sb-seg" data-seg="${seg}">${vals.map(([v, l]) => `<button type="button" class="${v === on ? 'on' : ''}" data-val="${v}">${l}</button>`).join('')}</div>`;
  return `
  <section class="sb-home onboard2">
    <h1 class="sb-title l hot">LET'S LIFT</h1>
    <p class="sb-sub">Three quick answers. We pick every weight; you just lift.</p>
    <form novalidate data-form="onboard">
      <div class="sb-label">Your body weight</div>
      <div class="ob-bw">
        <input type="text" inputmode="decimal" autocomplete="off" name="bw" placeholder="180" aria-label="Your body weight">
        ${opt('units', [['lb', 'LB'], ['kg', 'KG']], 'lb')}
      </div>
      <div class="sb-label">Days a week</div>
      ${opt('days', [['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], '4')}
      <div class="sb-label">Lifting experience</div>
      ${opt('exp', [['new', 'New'], ['some', 'Some'], ['exp', 'A lot']], 'some')}
      <div class="sb-actions"><button class="sb-btn" type="submit">START TRAINING</button>
        <button type="button" class="sb-btn quiet" data-action="paste-backup">HAVE A BACKUP? PASTE IT</button></div>
      <p class="sb-note center">Your plan, rest days and name can be changed any time in You. Version ${BUILD}</p>
    </form>
  </section>`;
}

/* ---------- home ---------- */

// A progress ring: how much of this week's goal a muscle has had.
function ring(cov, label) {
  const r = 30, c = 2 * Math.PI * r;
  return `
    <svg class="ring" viewBox="0 0 72 72" role="img" aria-label="${Math.round(cov * 100)}% of weekly goal">
      <circle class="ring-bg" cx="36" cy="36" r="${r}"/>
      <circle class="ring-fg ${cov >= 1 ? 'full' : ''}" cx="36" cy="36" r="${r}" stroke-dasharray="${(c * cov).toFixed(1)} ${c.toFixed(1)}"/>
      <text x="36" y="41" text-anchor="middle">${label}</text>
    </svg>`;
}

function muscleDetail(p, m) {
  const types = rotation(p).filter((t) => p.templates[t].some((ex) => musclesFor(ex.name)[m.id]));
  const next = weekPlan(p).find((d) => d.type && !d.done && types.includes(d.type));
  const status = m.coverage >= 1 ? 'Fully trained this week' : m.hits ? 'Needs another session' : 'Not hit yet this week';
  return `
    <div class="muscle-detail">
      ${ring(m.coverage, `${+m.hits.toFixed(1)}/${m.goal}`)}
      <div>
        <span class="eyebrow">${esc(m.region)}</span>
        <h2 class="big" style="margin:2px 0">${esc(m.label)}</h2>
        <p class="small ${m.coverage >= 1 ? 'good' : 'muted'}" style="margin:0">${status}</p>
      </div>
    </div>
    <p class="small muted" style="margin:10px 0 0">${m.hits ? `${Math.round(m.sets)} working sets from ${m.exercises.map(esc).join(', ')}.` : ''}
      ${m.coverage < 1 && next ? ` Next chance: <b>${esc(dayLabel(next.type))}</b> ${next.today ? 'today' : 'on ' + DAYS[next.dow]}.` : ''}
      ${!types.length ? ' None of your workout days train this. Add an exercise in Workouts.' : ''}</p>`;
}

// In the muscle sheet: what today's workout does for this muscle, and the button to begin.
function todayForMuscle(p, m) {
  const t = todayInfo(p);
  if (!['train', 'live'].includes(t.state) || !t.muscles.includes(m.id)) return '';
  // the exercises that mainly work it (helpers only if nothing works it directly)
  const all = t.state === 'live' ? p.session.entries : p.templates[t.type];
  const main = all.filter((x) => (musclesFor(x.name)[m.id] || 0) >= 1);
  const pick = main.length ? main : all.filter((x) => (musclesFor(x.name)[m.id] || 0) >= 0.5);
  const list = t.state === 'live'
    ? pick.map((e) => `<li><span>${esc(e.name)}</span><span class="muted">${e.sets.filter((x) => x.done).length}/${e.sets.length} sets</span></li>`)
    : pick.map((ex) => { const g = suggest(p, ex); return `<li><span>${esc(ex.name)}</span><span class="muted">${ex.sets} × ${g.weight ? wText(ex.name, g.weight, p) + ' × ' : ''}${g.reps[0]}</span></li>`; });
  return `
    <div class="today-muscle">
      <span class="eyebrow">Today for your ${esc(m.label.toLowerCase())}</span>
      <ul class="preview">${list.join('')}</ul>
      ${t.state === 'live'
        ? '<button class="btn primary xl block" data-action="tab" data-tab="plan">Resume workout</button>'
        : `<button class="btn primary xl block" data-action="start" data-type="${t.type}">Start ${esc(dayLabel(t.type))}</button>`}
    </div>`;
}

function viewSheet(p, scan) {
  const m = ui.muscle && scan.muscles[ui.muscle];
  return `
  <div class="sheet-backdrop" data-action="sheet-close"></div>
  <section class="sheet ${ui.sheetEnter ? 'enter' : ''}" role="dialog" aria-modal="true" aria-label="Muscle coverage">
    <div class="sheet-grab" aria-hidden="true"></div>
    <div>
      <span class="eyebrow">Muscle coverage</span><div class="tiny muted">Goals set by your ${esc(SPLITS[p.split].short)} split · ${scan.days} days a week · swipe down to close</div>
    </div>
    ${m ? todayForMuscle(p, m) + muscleDetail(p, m) : ''}
    ${REGIONS.map((r) => `
      <div class="cov-region">${r}</div>
      <div class="coverage">${Object.values(scan.muscles).filter((x) => x.region === r).map((x) => `
        <button class="cov ${ui.muscle === x.id ? 'on' : ''}" data-action="muscle" data-id="${x.id}" aria-pressed="${ui.muscle === x.id}">
          <span>${esc(x.label)}</span><small>${+x.hits.toFixed(1)}/${x.goal}</small><i style="--w:${Math.round(x.coverage * 100)}%"></i>
        </button>`).join('')}</div>`).join('')}
  </section>`;
}

function renderSheet() {
  const el = $('#sheet');
  const p = P();
  const show = !!(p && ui.sheet && ui.tab === 'today');
  el.hidden = !show;
  document.body.classList.toggle('sheet-open', show);
  el.innerHTML = show ? viewSheet(p, weekScan(p)) : '';
  ui.sheetEnter = false;
  mountScan(); // keep the selected muscle pulsing on the body
}

function openSheet(id) {
  if (id) ui.muscle = id;
  if (!ui.sheet) ui.sheetEnter = true;
  ui.sheet = true;
  renderSheet();
}
function closeSheet() {
  ui.sheet = false;
  ui.muscle = null;
  renderSheet();
}

// Swipe the muscle sheet down to close it. A drag only starts when the sheet
// is scrolled to the top, so scrolling the list still works.
(function sheetSwipe() {
  const host = $('#sheet');
  let drag = null;
  host.addEventListener('touchstart', (ev) => {
    const sheet = ev.target.closest('.sheet');
    if (!sheet || ev.touches.length !== 1) return;
    drag = { sheet, y0: ev.touches[0].clientY, t0: Date.now(), dy: 0, on: false, top: sheet.scrollTop <= 0 };
  }, { passive: true });
  host.addEventListener('touchmove', (ev) => {
    if (!drag) return;
    const dy = ev.touches[0].clientY - drag.y0;
    if (!drag.on) {
      if (!drag.top || dy < 8) { if (dy < -4 || !drag.top) drag = null; return; }
      drag.on = true;
      drag.sheet.style.transition = 'none';
    }
    ev.preventDefault(); // the sheet follows the finger instead of the page scrolling
    drag.dy = Math.max(0, dy);
    drag.sheet.style.transform = `translate(-50%, ${drag.dy}px)`;
    const bd = host.querySelector('.sheet-backdrop');
    if (bd) bd.style.opacity = String(Math.max(0, 1 - drag.dy / 300));
  }, { passive: false });
  const end = () => {
    if (!drag) return;
    const { sheet, dy, t0, on } = drag;
    drag = null;
    if (!on) return;
    const fast = dy / Math.max(1, Date.now() - t0) > 0.35;
    sheet.style.transition = 'transform .22s ease';
    if (dy > 90 || (fast && dy > 30)) {
      sheet.style.transform = 'translate(-50%, 100%)';
      setTimeout(closeSheet, 200);
    } else {
      sheet.style.transform = '';
      const bd = host.querySelector('.sheet-backdrop');
      if (bd) bd.style.opacity = '';
    }
  };
  host.addEventListener('touchend', end);
  host.addEventListener('touchcancel', end);
})();

function viewScan(p, t = todayInfo(p)) {
  const scan = weekScan(p);
  const fmt = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const focused = t.muscles.length > 0;
  return `
  <section class="scan ${focused ? 'focused' : ''}">
    <div class="scan-head">
      ${focused
        ? `<div><span class="eyebrow">${t.state === 'done' ? 'Trained today' : 'Today’s focus'}</span><div class="scan-range">${esc((DAY_INFO[t.type] || {}).focus || dayLabel(t.type))}</div></div>`
        : `<div><span class="eyebrow">Weekly body scan</span><div class="scan-range">${fmt(scan.start)} – ${fmt(scan.end)}</div></div>
           <div class="scan-count"><b>${scan.workouts}</b><span>/ ${scan.days}</span><small>workouts</small></div>`}
    </div>
    <div class="scan-stage-wrap">
      <div class="scan-stage" id="bodyMount"><p class="scan-fallback">Loading scan…</p></div>
      <p class="scan-hint tiny">${focused ? (t.state === 'done' ? 'Tap a muscle for this week’s progress' : 'Tap a glowing muscle to see today’s exercises') : 'Tap the ring for muscle progress'}</p>
    </div>
    ${focused ? '' : '<div class="scan-legend"><span><i class="swatch hit"></i>Trained</span><span><i class="swatch part"></i>Needs more</span><span><i class="swatch"></i>Not hit</span></div>'}
  </section>`;
}

function mountScan() {
  const el = document.getElementById('bodyMount');
  const p = P();
  if (!el || !p || !window.Body3D) return;
  window.Body3D.mount(el, weekScan(p).muscles, ui.muscle, (id, where = {}) => {
    if (id) openSheet(id);
    else if (where.platform) { if (ui.sheet) closeSheet(); else openSheet(); }
    else if (ui.sheet) closeSheet();
  }, { focus: todayInfo(p).muscles });
}
window.addEventListener('body3d-ready', mountScan);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function summaryCard(p) {
  const s = ui.summary;
  return `
    <section class="panel hero">
      <span class="tag">${s.practice ? 'Practice run' : `${esc(dayLabel(s.type))} done`}</span>
      <h2 class="big">${s.practice ? 'That’s how it works' : 'Nice work 💪'}</h2>
      ${s.practice ? '<p class="small muted" style="margin:4px 0 0">Nothing was saved: no workout, no PRs, and your next weights are unchanged.</p>' : ''}
      <div class="stats inner" style="margin:10px 0">
        <div class="stat"><b>${s.duration ? Math.max(1, Math.round(s.duration / 60)) : '—'}</b><span>Min</span></div>
        <div class="stat"><b>${s.sets}</b><span>Sets</span></div>
        <div class="stat"><b>${Math.round(s.volume).toLocaleString()}</b><span>Volume (${p.units})</span></div>
      </div>
      ${s.prevVolume ? `<p class="small" style="margin:0 0 8px">${s.volume >= s.prevVolume ? '📈' : '📉'} ${Math.abs(Math.round(((s.volume - s.prevVolume) / s.prevVolume) * 100))}% ${s.volume >= s.prevVolume ? 'more' : 'less'} volume than your last ${esc(dayLabel(s.type))}.</p>` : ''}
      ${s.muscles && s.muscles.length ? `<div class="chips" style="margin:6px 0 10px">${s.muscles.map((m) => `<span class="chip on">${esc(MUSCLES[m].label)}</span>`).join('')}</div>` : ''}
      ${s.cardio && s.cardio.length ? `<p class="small" style="margin:0 0 8px">${s.cardio.join(' · ')}</p>` : ''}
      ${s.prs.length && !s.practice ? `<div class="advice increase"><strong>🏆 New PR${s.prs.length > 1 ? 's' : ''}!</strong>${s.prs.map(esc).join('<br>')}</div>` : ''}
      ${s.next && s.next.length ? `<div class="advice"><strong>Next time</strong>${s.next.slice(0, 6).join('<br>')}</div>` : ''}
      ${ui.aiPlanning ? `<p class="tiny muted">${icon('spark')} AI coach is planning your next workout…</p>` : ''}
      <button class="btn block" data-action="dismiss-summary">Done</button>
    </section>`;
}

/* ---------- cardio: logged by taps, any day, kept apart from lifting ---------- */

const CARDIO = { walk: ['🚶', 'Incline walk'], run: ['🏃', 'Run'], bike: ['🚴', 'Bike'], stairs: ['🪜', 'Stairs'], elliptical: ['⭕', 'Elliptical'], row: ['🚣', 'Rower'], other: ['❤️', 'Other'] };
const CARDIO_MIN = [10, 15, 20, 30, 45, 60];
const cardioOn = (p, date) => p.cardio.filter((c) => c.date === date);
const cardioLabel = (c) => `${c.min} min ${CARDIO[c.kind][1].toLowerCase()}`;

function cardioWeekMin(p) {
  const start = dateStr(weekStart());
  return p.cardio.filter((c) => c.date >= start).reduce((m, c) => m + c.min, 0);
}

// Days in a row with cardio, counting today only once it's logged.
function cardioStreak(p) {
  const days = new Set(p.cardio.map((c) => c.date));
  let d = days.has(dateStr()) ? dateStr() : addDays(dateStr(), -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

function bestCardioStreak(p) {
  const days = [...new Set(p.cardio.map((c) => c.date))].sort();
  let best = 0, run = 0;
  days.forEach((d, i) => { run = i && addDays(days[i - 1], 1) === d ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

function cardioPanel(p, date) {
  const list = cardioOn(p, date);
  const last = p.cardio[p.cardio.length - 1];
  const kind = ui.cardioKind || (last && CARDIO[last.kind] ? last.kind : 'walk');
  const min = ui.cardioMin || (last ? last.min : 20);
  const streak = cardioStreak(p);
  const when = date === dateStr() ? 'today' : `on ${DAYS[parseDate(date).getDay()]}`;
  return `
  <section class="panel cardio">
    <div class="row between"><h2>Cardio ${when}</h2><span class="tiny muted">${streak ? `${streak}-day streak · ` : ''}${cardioWeekMin(p)} min this week</span></div>
    ${list.length ? `<ul class="preview">${list.map((c) => `<li><span>${cardioLabel(c)}</span><button class="link tiny" data-action="cardio-del" data-id="${c.id}" aria-label="Remove ${esc(CARDIO[c.kind][1])}">Remove</button></li>`).join('')}</ul>` : ''}
    ${ui.cardioEdit ? `<div class="chips cardio-kinds">${Object.entries(CARDIO).map(([k, [, label]]) => `<button type="button" class="chip ${k === kind ? 'on' : ''}" data-action="cardio-kind" data-val="${k}">${label}</button>`).join('')}</div>
    <div class="seg" style="margin:10px 0">${CARDIO_MIN.map((m) => `<button type="button" class="${m === min ? 'on' : ''}" data-action="cardio-min" data-val="${m}">${m}</button>`).join('')}</div>` : ''}
    <button class="btn block" data-action="cardio-add" data-date="${date}" data-kind="${kind}" data-min="${min}">${list.length ? 'Add' : 'Log'} ${min} min ${esc(CARDIO[kind][1].toLowerCase())}</button>
    ${ui.cardioEdit ? '' : '<div class="quiet-links"><button class="link" data-action="cardio-edit">Change type or time</button></div>'}
  </section>`;
}

// Home is where a workout starts: the body zooms in on what today trains,
// with one button underneath. Rest days show the week and a one-tap cardio log.
function viewToday(p) {
  const s = p.session;
  if (s && !s.editing) return ui.reviewing ? sbReview(p) : sbLive(p);
  if (ui.summary) return sbDone(p);
  return sbHome(p);
}

function viewTodayOld(p) {
  const t = todayInfo(p);
  return `
  <div class="hello"><h1>${greeting()}, ${esc(p.name.split(' ')[0])}</h1></div>
  ${viewScan(p, t)}
  ${homeAction(p, t)}
  ${weekStrip(p)}`;
}

// What today is about: a workout to start, one under way, one done, or rest.
function todayInfo(p) {
  const s = p.session && !p.session.editing ? p.session : null;
  const done = sortedLogs(p).filter((l) => l.date === dateStr()).slice(-1)[0];
  if (s) return { state: 'live', type: s.type, muscles: dayMuscles(s.entries.map((e) => e.name)) };
  if (done) return { state: 'done', type: done.type, muscles: dayMuscles(done.entries.map((e) => e.name)) };
  const today = weekPlan(p)[0];
  if (today.type) return { state: 'train', type: today.type, muscles: dayMuscles(p.templates[today.type].map((e) => e.name)) };
  return { state: 'rest', type: nextType(p), muscles: [] };
}

// The muscles a list of exercises works directly (helpers left out).
function dayMuscles(names) {
  const out = new Set();
  for (const n of names) for (const [m, w] of Object.entries(musclesFor(n))) if (w >= 1 && m !== 'forearms') out.add(m);
  return [...out];
}

function nextTrainingDay(p) {
  const d = weekPlan(p).slice(1).find((x) => x.type);
  if (!d) return '';
  return `${dayLabel(d.type)} ${addDays(dateStr(), 1) === d.date ? 'tomorrow' : `on ${DAYS[d.dow]}`}`;
}

function homeAction(p, t) {
  const label = esc(dayLabel(t.type));
  const cardio = cardioOn(p, dateStr());
  const last = p.cardio[p.cardio.length - 1] || { kind: 'walk', min: 20 };
  const cardioBit = (primary) => (cardio.length
    ? `<p class="small muted home-note">✓ Cardio done: ${cardio.map(cardioLabel).join(', ')}</p>`
    : `<button class="btn ${primary ? 'primary xl' : ''} block" data-action="cardio-add" data-date="${dateStr()}" data-kind="${last.kind}" data-min="${last.min}">Log ${cardioLabel(last)}</button>`);
  if (t.state === 'live') {
    const practice = p.session.practice;
    return ctaCard(practice ? 'Practice run' : 'In progress', label, `${setsDone(p.session)} of ${setsTotal(p.session)} sets done`,
      `<button class="btn primary xl block" data-action="tab" data-tab="plan">${practice ? 'Back to practice' : 'Resume workout'}</button>
      ${practice ? '<div class="quiet-links"><button class="link" data-action="end-practice">End practice</button></div>' : ''}`);
  }
  if (t.state === 'train') {
    return ctaCard('Today', label, `${p.templates[t.type].length} exercises · ~${estMinutes(p, t.type)} min`,
      `<button class="btn primary xl block" data-action="start" data-type="${t.type}">Start ${label}</button>
      <div class="quiet-links"><button class="link" data-action="practice" data-type="${t.type}">Practice run (nothing saves)</button></div>`);
  }
  const next = nextTrainingDay(p);
  if (t.state === 'done') {
    return ctaCard('✓ Done', `${label} finished`, next ? `Next: ${esc(next)}` : 'Nice work today.',
      `${cardioBit(false)}<div class="quiet-links"><button class="link" data-action="practice" data-type="${nextType(p)}">Practice run (nothing saves)</button></div>`, 'done');
  }
  return ctaCard('Rest day', 'Recover', next ? `Next: ${esc(next)}` : 'Enjoy the day off.',
    `${cardioBit(true)}<div class="quiet-links"><button class="link" data-action="start" data-type="${t.type}">Train anyway: ${label}</button><button class="link" data-action="practice" data-type="${t.type}">Practice run</button></div>`);
}

function ctaCard(tag, title, sub, actions, cls = '') {
  return `<section class="home-cta ${cls}">
    <div class="hc-row"><div><span class="eyebrow">${tag}</span><h2>${title}</h2></div><span class="small muted">${sub}</span></div>
    ${actions}</section>`;
}

function weekStrip(p) {
  return `
  <section class="panel">
    <h2 style="margin-bottom:10px">This week</h2>
    <div class="week">
      ${weekDays(p).map((d) => {
        const cardio = cardioOn(p, d.date).length > 0;
        const label = d.type ? esc(dayLabel(d.type)) : d.state === 'missed' ? 'Skipped' : d.state === 'pre' ? '—' : 'Rest';
        return `<div class="day ${d.state} ${d.today ? 'today' : ''}" aria-label="${DAYS[d.dow]}: ${label}${d.state === 'done' ? ', done' : ''}">
        <b>${DAYS[d.dow]}</b><span>${label}</span>${d.state === 'done' ? '<i class="check">✓</i>' : '<i class="dot"></i>'}${cardio ? '<i class="cardio-dot" title="Cardio logged">❤</i>' : ''}</div>`;
      }).join('')}
    </div>
  </section>`;
}

function weekKey(s) { const d = parseDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dateStr(d); }
// A week only counts once it's over (Monday to Sunday) and had a workout in it.
function weekStreak(p) {
  const weeks = new Set(p.logs.map((l) => weekKey(l.date)));
  let k = addDays(weekKey(dateStr()), -7); // this week isn't over yet
  let n = 0;
  while (weeks.has(k)) { n++; k = addDays(k, -7); }
  return n;
}
function streakLine(p) {
  const n = weekStreak(p);
  if (n) return `${n}-week streak`;
  return p.logs.some((l) => weekKey(l.date) === weekKey(dateStr())) ? 'Finish this week to start your streak' : 'Train this week to start a streak';
}
const countPRs = (p) => p.logs.reduce((n, l) => n + (l.prs ? l.prs.length : 0), 0);

/* ---------- active workout ---------- */

const FEELS = {
  easy: { label: 'Easy', emoji: '😎', note: 'Had more in the tank' },
  good: { label: 'Good', emoji: '💪', note: 'Tough but solid' },
  hard: { label: 'Hard', emoji: '🥵', note: 'Barely got it' },
  fail: { label: 'Missed reps', emoji: '😵', note: "Couldn't finish" },
};

const restFor = (p, e) => p.restSec + (e && e.role === 'main' ? 60 : 0); // main lifts get a longer rest

function makeEntry(p, ex, ai = null) {
  const s = aiAdvice(p, ex, suggest(p, ex), ai);
  const last = history(p, ex.name).slice(-1)[0];
  return {
    exId: ex.id, name: ex.name, role: ex.role || 'accessory', group: ex.group || (libFor(ex.name) || {}).group || 'custom',
    repMin: ex.repMin, repMax: ex.repMax, inc: ex.inc || defaultInc(p.units, libFor(ex.name)), advice: s,
    best: bestE1rm(p, ex.name),
    prev: last ? { date: last.date, sets: last.sets } : null,
    sets: Array.from({ length: ex.sets }, (_, i) => ({ w: s.weight ?? '', r: '', target: s.reps[i], done: false })),
    feel: null,
    calibrate: !!s.calibrate,
    estimated: !!s.estimated,
  };
}

// Why an exercise has more or fewer sets than the standard plan, so a planned
// change never looks like a leftover from something you tapped.
function setsNote(type, ex) {
  const std = (TEMPLATES[type] || []).find((t) => t[1] === ex.group);
  if (!std || std[3] === ex.sets) return null;
  const m = primaryMuscle(ex);
  const muscle = m && MUSCLES[m] ? MUSCLES[m].label.toLowerCase() : 'this muscle';
  const many = muscle.endsWith('s');
  return ex.sets > std[3]
    ? `${ex.sets} sets this block instead of ${std[3]}: your ${muscle} need${many ? '' : 's'} more work across the week. Tap − Set if today calls for fewer.`
    : `${ex.sets} sets this block instead of ${std[3]}: your ${muscle} already get${many ? '' : 's'} plenty from your other lifts.`;
}

function startSession(p, type, date = dateStr()) {
  const ai = freshAI(p, type);
  p.session = { id: uid(), type, date, startedAt: Date.now(), open: 0, entries: p.templates[type].map((ex) => ({ ...makeEntry(p, ex, ai), planNote: setsNote(type, ex) })) };
  ui.summary = null;
  save();
  keepAwake(true);
}

// Load a logged workout back into the editor.
function editLog(p, id) {
  const log = p.logs.find((l) => l.id === id);
  if (!log) return;
  p.session = {
    id: log.id, editing: true, type: log.type, date: log.date, startedAt: Date.now() - (log.duration || 0) * 1000, open: -1,
    entries: log.entries.map((e) => {
      const lib = libFor(e.name);
      return {
        exId: e.exId, name: e.name, role: 'accessory', group: lib ? lib.group : 'custom', repMin: 1, repMax: 30,
        inc: defaultInc(p.units, lib), advice: null, best: bestE1rm(p, e.name, log.id), prev: null, feel: e.feel || null,
        sets: e.sets.map((x) => ({ w: x.w, r: x.r, target: x.r, done: true })),
      };
    }),
  };
  ui.tab = 'plan';
  save();
}

// Simple warm-up ramp for main lifts: roughly 40% / 60% / 80% of the working weight.
function warmups(p, e) {
  const w = num(e.sets[0] && e.sets[0].w);
  const bar = p.units === 'kg' ? 20 : 45;
  const step = p.units === 'kg' ? 2.5 : 5;
  if (e.role !== 'main' || !w || w < bar * 1.8 || isAssisted(e.name)) return [];
  return [[0.4, 8], [0.6, 5], [0.8, 3]].map(([f, r]) => [Math.max(bar, roundTo(w * f, step)), r]).filter(([x], i, a) => i === 0 || x > a[i - 1][0]);
}

const entryDone = (e) => e.sets.length > 0 && e.sets.every((s) => s.done);
const setsDone = (s) => s.entries.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
const setsTotal = (s) => s.entries.reduce((n, e) => n + e.sets.length, 0);
const elapsed = (s) => {
  const t = Math.max(0, Math.floor((Date.now() - s.startedAt) / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
const isPR = (e, set) => set.done && !isAssisted(e.name) && e.best > 0 && num(set.w) > 0 && e1rm(num(set.w), num(set.r) || 0) > e.best + 0.01;

function setRow(p, e, ei, set, si, nextSet) {
  const prev = e.prev && e.prev.sets[si];
  const last = prev ? `Last time ${prev.w ? +prev.w.toFixed(1) : 'BW'} × ${prev.r}` : '';
  const w = num(set.w) || 0;
  if (set.done) {
    return `
    <div class="set-row done">
      <span class="set-badge">✓</span>
      <span class="set-main"><b>${wText(e.name, w, p)} × ${set.r}</b>${isPR(e, set) ? ' <span class="pr">PR</span>' : ''}${set.pain ? ' <small class="feel-tag">Hurt</small>' : ''}<small>${last}</small></span>
      <button class="chip sm" data-action="more-rep" data-ei="${ei}" data-si="${si}" aria-label="I did one more rep">+1 rep</button>
      <button class="icon-btn" data-action="undo-set" data-ei="${ei}" data-si="${si}" aria-label="Undo set ${si + 1}">↺</button>
    </div>`;
  }
  if (si !== nextSet) {
    return `
    <div class="set-row later">
      <span class="set-badge">${si + 1}</span>
      <span class="set-main"><b>${wText(e.name, w, p)} × ${set.target}</b><small>${last}</small></span>
    </div>`;
  }
  if (ui.miss && ui.miss.ei === ei && ui.miss.si === si) {
    return `
    <div class="set-row active">
      <span class="set-main"><b>How many reps did you get?</b><small>Target was ${set.target}</small></span>
      <div class="rep-pick">${Array.from({ length: set.target }, (_, n) => `<button class="chip" data-action="miss-reps" data-ei="${ei}" data-si="${si}" data-n="${n}">${n}</button>`).reverse().join('')}</div>
      <div class="row between" style="width:100%">
        <button class="chip warn" data-action="hurt" data-ei="${ei}" data-si="${si}">😣 Something hurt</button>
        <button class="link" data-action="miss-cancel">Back</button>
      </div>
    </div>`;
  }
  const adjusting = ui.adjust === ei;
  return `
    <div class="set-row active">
      <span class="set-badge">${si + 1}</span>
      <span class="set-main"><small>Set ${si + 1} of ${e.sets.length}</small><b class="target">${wText(e.name, w, p)} × ${set.target}</b><small>${last}</small></span>
      <div class="set-actions">
        <button class="btn primary" data-action="set-hit" data-ei="${ei}" data-si="${si}">✓ Got it</button>
        <button class="btn" data-action="set-miss" data-ei="${ei}" data-si="${si}">✗ Missed</button>
      </div>
      ${isBodyweight(e.name) ? '' : adjusting ? `
      <div class="stepper wide">
        <button data-action="step" data-ei="${ei}" data-si="${si}" data-k="w" data-d="-1" aria-label="Less weight">−</button>
        <span>${wText(e.name, w, p)}</span>
        <button data-action="step" data-ei="${ei}" data-si="${si}" data-k="w" data-d="1" aria-label="More weight">+</button>
      </div>` : `<button class="link tiny" data-action="adjust" data-ei="${ei}">Change weight</button>`}
    </div>`;
}

function entryCard(p, e, ei, open) {
  const done = e.sets.filter((x) => x.done);
  const top = done.length ? Math.max(...done.map((x) => num(x.w) || 0)) : 0;
  const note = p.exerciseNotes && p.exerciseNotes[keyOf(e.name)];
  const hasPR = e.sets.some((x) => isPR(e, x));
  if (!open) {
    return `
    <section class="panel ex-card closed ${entryDone(e) ? 'complete' : ''}">
      <button class="ex-toggle" data-action="open-entry" data-ei="${ei}">
        <span class="ex-check">${entryDone(e) ? '✓' : done.length ? `${done.length}/${e.sets.length}` : ei + 1}</span>
        <span class="ex-sum"><b>${esc(e.name)}</b>
          <span class="tiny muted">${done.length ? `${done.length} of ${e.sets.length} sets · ${wText(e.name, top, p)} · ${done.map((x) => x.r).join(', ')} reps` : `${e.sets.length} × ${e.sets[0] ? `${wText(e.name, num(e.sets[0].w) || 0, p)} × ${e.sets[0].target}` : ''}`}${entryDone(e) && (e.feel || inferFeel(e)) ? ` · ${FEELS[e.feel || inferFeel(e)].label}` : ''}${e.pain ? ' · Hurt' : ''}</span></span>
        ${hasPR ? '<span class="pr">PR</span>' : ''}
      </button>
      ${entryDone(e) && !p.session.editing ? `<button class="chip sm one-more" data-action="add-set" data-ei="${ei}" aria-label="One more set of ${esc(e.name)}">+ Set</button>` : ''}
    </section>`;
  }
  const nextSet = e.sets.findIndex((x) => !x.done);
  const warm = warmups(p, e);
  const swaps = ui.swapEntry === ei ? LIBRARY.filter((l) => l.group === e.group && keyOf(l.name) !== keyOf(e.name)) : [];
  const calibrate = e.calibrate && done.length >= 1 && nextSet >= 0 && !isBodyweight(e.name);
  const prev = p.session.justDone !== undefined && p.session.justDone !== ei && !done.length ? p.session.entries[p.session.justDone] : null;
  return `
  <section class="panel ex-card open" id="entry-${ei}">
    ${prev ? `<div class="one-more-bar"><span class="small">✓ ${esc(prev.name)} done</span><button class="chip sm" data-action="add-set" data-ei="${p.session.justDone}">+ One more set</button></div>` : ''}
    <div class="ex-head">
      <div><h3>${esc(e.name)} ${e.role === 'main' ? '<span class="pill">Main lift</span>' : ''}</h3>
        <span class="small muted">${e.sets.length} sets · ${e.repMin}–${e.repMax} reps · rest ${Math.round(restFor(p, e) / 60 * 10) / 10} min</span>
        ${e.planNote ? `<span class="tiny plan-note">${icon('spark')} ${esc(e.planNote)}</span>` : ''}</div>
      <button class="icon-btn more ${ui.entryMenu === ei ? 'on' : ''}" data-action="entry-menu" data-ei="${ei}" aria-label="More for ${esc(e.name)}" aria-expanded="${ui.entryMenu === ei}">⋯</button>
    </div>
    ${ui.entryMenu === ei ? `<div class="chips entry-menu">
      ${e.group !== 'custom' ? `<button class="chip" data-action="swap-entry" data-ei="${ei}">Swap for today</button>` : ''}
      <button class="chip" data-action="note-entry" data-ei="${ei}">${note ? 'Edit note' : 'Add note'}</button>
      <button class="chip warn" data-action="rm-entry" data-ei="${ei}">Remove</button>
    </div>` : ''}
    ${swaps.length ? `<div class="advice"><strong>Machine taken? Swap for today</strong><div class="chips" style="margin-top:8px">${swaps.map((l) => `<button class="chip" data-action="do-swap-entry" data-ei="${ei}" data-name="${esc(l.name)}">${esc(l.name)}</button>`).join('')}</div><p class="tiny muted" style="margin:8px 0 0">Your plan stays the same. Change it for good in Edit plan.</p></div>` : ''}
    ${e.advice ? `<div class="advice ${e.advice.action}">${e.advice.source === 'ai' ? `<span class="eyebrow">${icon('spark')} AI coach</span>` : ''}<strong>${esc(e.advice.title)}</strong>${esc(e.advice.note)}</div>` : ''}
    ${note ? `<p class="ex-note small">📝 ${esc(note)}</p>` : ''}
    ${warm.length && !done.length ? `<p class="tiny muted warm">Warm up first: ${warm.map(([w, r]) => `${fmtW(w, p)} × ${r}`).join(' · ')}</p>` : ''}
    ${calibrate ? `
      <div class="calib">
        <span class="small"><b>How did ${wText(e.name, num(e.sets[0].w) || 0, p)} feel?</b> I’ll fix the rest of your sets.</span>
        <div class="feel-row three">
          <button data-action="calib" data-ei="${ei}" data-val="light"><span>🪶</span>Too light</button>
          <button data-action="calib" data-ei="${ei}" data-val="right"><span>👌</span>Just right</button>
          <button data-action="calib" data-ei="${ei}" data-val="heavy"><span>🧱</span>Too heavy</button>
        </div>
      </div>` : ''}
    <div class="set-list">${e.sets.map((set, si) => setRow(p, e, ei, set, si, nextSet)).join('')}</div>
    <div class="row wrap" style="margin-top:6px">
      <button class="btn sm ghost" data-action="add-set" data-ei="${ei}">+ Set</button>
      ${e.sets.length > 1 && nextSet >= 0 ? `<button class="btn sm ghost" data-action="rm-set" data-ei="${ei}">− Set</button>` : ''}
    </div>
  </section>`;
}

// The whole-workout answer nudges each exercise's own result.
function effectiveFeel(e) {
  if (e.feelPick) return e.feelPick;
  const auto = inferFeel(e);
  if (!auto) return null;
  if (ui.dayFeel === 'easy' && auto === 'good') return 'easy';
  if (ui.dayFeel === 'hard' && (auto === 'good' || auto === 'easy')) return 'hard';
  return auto;
}

function viewFinish(p) {
  const s = p.session;
  const left = setsTotal(s) - setsDone(s);
  const logged = s.entries.filter((e) => e.sets.some((x) => x.done));
  const opts = [['easy', '😎', 'Too easy'], ['right', '💪', 'About right'], ['hard', '🥵', 'Too hard']];
  return `
  <section class="panel hero finish">
    <span class="eyebrow">Last step</span>
    <h2 class="big">How was today?</h2>
    <p class="small muted">One tap tunes next time's weights for the whole workout.</p>
    <div class="feel-row three big">${opts.map(([k, em, label]) => `<button class="${ui.dayFeel === k ? 'on' : ''}" data-action="day-feel" data-val="${k}"><span>${em}</span>${label}</button>`).join('')}</div>
    ${left ? `<p class="tiny muted" style="margin:10px 0 0">${left} set${left === 1 ? '' : 's'} not done. They just won't count.</p>` : ''}
    ${logged.length ? `<details class="changes"><summary class="small">One exercise felt different? Tap to change it</summary>
      <ul class="ex-feels">${s.entries.map((e, ei) => {
        if (!e.sets.some((x) => x.done)) return '';
        const f = effectiveFeel(e);
        return `<li><span>${esc(e.name)}</span><span class="chips">${['easy', 'good', 'hard'].map((k) => `<button class="chip sm ${f === k || (k === 'hard' && f === 'fail') ? 'on' : ''}" data-action="ex-feel" data-ei="${ei}" data-val="${k}" aria-label="${esc(e.name)}: ${FEELS[k].label}">${FEELS[k].label}</button>`).join('')}</span></li>`;
      }).join('')}</ul></details>` : ''}
    <button class="btn primary block finish-cta" data-action="confirm-finish">Save workout</button>
    <button class="btn ghost block" data-action="finish-back" style="margin-top:6px">Back to workout</button>
  </section>`;
}

function viewSession(p) {
  const s = p.session;
  if (ui.finishing && !s.editing) return viewFinish(p);
  const total = setsTotal(s), done = setsDone(s);
  const cats = [...new Set(LIBRARY.map((l) => l.cat))];
  const used = new Set(s.entries.map((e) => keyOf(e.name)));
  return `
  ${s.practice ? `<div class="practice-banner"><span><b>Practice run</b> · nothing will be saved</span><button class="link" data-action="end-practice">End</button></div>` : ''}
  <div class="session-bar">
    <div>
      <span class="eyebrow">${s.editing ? 'Editing' : s.practice ? 'Practice' : 'Live'} · ${esc(dayLabel(s.type))}</span>
      <div class="session-meta"><b id="sessionClock">${s.editing ? prettyDate(s.date) : elapsed(s)}</b><span class="tiny muted">${done}/${total} sets</span></div>
    </div>
    <button class="btn primary sm" data-action="finish-session">${s.editing ? 'Save' : 'Finish'}</button>
    <div class="session-progress"><i style="--w:${total ? Math.round((done / total) * 100) : 0}%"></i></div>
  </div>

  ${s.entries.map((e, ei) => entryCard(p, e, ei, s.open === ei || s.open === -1)).join('')}

  ${s.practice ? '' : cardioPanel(p, s.date)}

  <section class="panel">
    <form novalidate class="stack" data-form="add-entry">
      <label class="field"><span>Add an exercise to today</span>
        <select name="lib">
          <option value="">Choose from the list…</option>
          ${cats.map((c) => `<optgroup label="${c}">${LIBRARY.filter((l) => l.cat === c && !used.has(keyOf(l.name))).map((l) => `<option>${esc(l.name)}</option>`).join('')}</optgroup>`).join('')}
        </select>
      </label>
      <div class="row"><input type="text" name="custom" maxlength="40" placeholder="…or type your own"><button class="btn" type="submit">Add</button></div>
    </form>
  </section>

  ${s.practice ? `<section class="panel"><button class="btn ghost block" data-action="end-practice">End practice run</button></section>` : `
  <section class="panel stack">
    <label class="field"><span>Workout date</span><input type="date" value="${s.date}" max="${dateStr()}" data-field="sessionDate"></label>
    <p class="tiny muted" style="margin:0">Forgot to log a workout? Change the date and fill it in.</p>
    <button class="btn ghost danger block" data-action="cancel-session">${s.editing ? 'Cancel editing' : 'Discard workout'}</button>
  </section>`}`;
}

// A practice run goes all the way to the summary, then throws everything away:
// no workout logged, no PRs, nothing that changes the next weights.
function finishPractice(p, entries, prs) {
  const s = p.session;
  const allSets = entries.flatMap((e) => e.sets);
  const volume = entries.filter((e) => !isAssisted(e.name)).flatMap((e) => e.sets).reduce((v, x) => v + x.w * x.r, 0);
  const muscles = {};
  for (const e of entries) for (const [m, w] of Object.entries(musclesFor(e.name))) if (w >= 1) muscles[m] = true;
  ui.summary = { practice: true, type: s.type, prs, sets: allSets.length, volume, prevVolume: 0, duration: Math.round((Date.now() - s.startedAt) / 1000), muscles: Object.keys(muscles), next: [] };
  p.session = null;
  stopRest();
  keepAwake(false);
  save();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function finishSession(p, force = false) {
  const s = p.session;
  const left = setsTotal(s) - setsDone(s);
  if (!s.editing && left > 0 && !force) { ui.finishing = true; return; }
  const entries = [];
  const prs = [];
  for (const e of s.entries) {
    const sets = e.sets
      .filter((x) => x.done || num(x.r))
      .map((x) => ({ w: num(x.w) || 0, r: Math.round(num(x.r) ?? x.target), ...(x.pain ? { pain: true } : {}) }))
      .filter((x) => x.r > 0 || x.pain); // keep a set that hurt so next time can be lighter
    if (!sets.length) continue;
    const before = bestE1rm(p, e.name, s.editing ? s.id : null);
    const best = Math.max(...sets.map((x) => e1rm(x.w, x.r)));
    if (before > 0 && best > before + 0.01 && !isAssisted(e.name)) {
      const top = sets.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) ? b : a));
      prs.push(`${e.name}: ${fmtW(top.w, p)} × ${top.r} (est. max ${Math.round(best)} ${p.units})`);
    }
    entries.push({ exId: e.exId, name: e.name, sets, ...(e.feel ? { feel: e.feel } : {}), ...(e.pain ? { pain: true } : {}), ...(e.estimated ? { est: true } : {}) });
  }
  if (!entries.length) { toast('Log at least one set first'); return; }
  if (s.practice) return finishPractice(p, entries, prs);
  const duration = s.editing ? (p.logs.find((l) => l.id === s.id) || {}).duration : Math.round((Date.now() - s.startedAt) / 1000);
  const log = { id: s.id, date: s.date, type: s.type, entries, prs, ...(duration ? { duration } : {}) };
  const prevSame = sortedLogs(p).filter((l) => l.type === s.type && l.id !== s.id && l.date <= s.date).slice(-1)[0];
  p.logs = p.logs.filter((l) => l.id !== s.id).concat(log);
  if (!s.editing) delete p.nextOverride; // the rotation carries on from what was actually done
  if (log.date < p.createdAt) p.createdAt = log.date; // a backdated workout moves the start date back
  const allSets = entries.flatMap((e) => e.sets);
  const volume = entries.filter((e) => !isAssisted(e.name)).flatMap((e) => e.sets).reduce((v, x) => v + x.w * x.r, 0);
  const prevVolume = prevSame ? prevSame.entries.flatMap((e) => e.sets).reduce((v, x) => v + x.w * x.r, 0) : 0;
  const muscles = {};
  for (const e of entries) for (const [m, w] of Object.entries(musclesFor(e.name))) if (w >= 1) muscles[m] = true;
  // what goes up next time, so the progression is visible
  const next = [];
  for (const e of entries) {
    const slot = (p.templates[s.type] || []).find((x) => x.id === e.exId) || { name: e.name, sets: e.sets.length, repMin: 6, repMax: 10, inc: defaultInc(p.units, libFor(e.name)) };
    const g = suggest(p, slot);
    const top = workingWeight(e.sets);
    if (isAssisted(e.name) ? g.weight < top : g.weight > top) next.push(`${e.name}: ${wText(e.name, top, p)} → <b>${wText(e.name, g.weight, p)}</b>`);
    else if (g.action === 'build' && g.weight === top) next.push(`${e.name}: same weight, ${g.reps.join('/')} reps`);
  }
  ui.summary = s.editing ? null : { type: s.type, prs, sets: allSets.length, volume, prevVolume, duration, muscles: Object.keys(muscles), next, cardio: cardioOn(p, s.date).map(cardioLabel) };
  if (s.editing) toast('Workout updated');
  p.session = null;
  stopRest();
  keepAwake(false);
  save();
  if (!s.editing) aiPlanNext(p);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Keep the phone screen on during a workout where the browser allows it.
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  const p = P();
  if (document.visibilityState === 'visible' && p && p.session && !p.session.editing) { wakeLock = null; keepAwake(true); }
});

// Tick the workout clock without re-rendering the page.
setInterval(() => {
  const p = P();
  const el = document.getElementById('sessionClock');
  if (el && p && p.session && !p.session.editing) el.textContent = elapsed(p.session);
}, 1000);



/* ---------- orbit: the week as a ring of days ---------- */

// Monday→Sunday of this week, each with what happened or what's planned.
function weekDays(p) {
  const start = dateStr(weekStart());
  const today = dateStr();
  const ahead = Object.fromEntries(weekPlan(p).map((d) => [d.date, d]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const dow = parseDate(date).getDay();
    const logs = p.logs.filter((l) => l.date === date);
    const planned = p.schedule.days[dow];
    const d = { date, dow, today: date === today, past: date < today, logs };
    if (logs.length) return { ...d, state: 'done', type: logs[0].type, prs: logs.reduce((n, l) => n + (l.prs ? l.prs.length : 0), 0) };
    if (date < today) return { ...d, state: date < p.createdAt ? 'pre' : planned ? 'missed' : 'rest' };
    const a = ahead[date];
    return { ...d, state: a && a.type ? 'planned' : 'rest', type: a && a.type };
  });
}

const estMinutes = (p, type) => Math.round(p.templates[type].reduce((m, ex) => m + ex.sets * (restFor(p, ex) + 45), 0) / 60 / 5) * 5;

function viewOrbit(p) {
  const days = weekDays(p);
  const sel = days.find((d) => d.date === ui.orbitDay) || days.find((d) => d.today);
  const C = 220, R = 130;
  const pos = (i, r = R) => {
    const a = (-90 + (i * 360) / 7) * (Math.PI / 180);
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  };
  const todayIdx = days.findIndex((d) => d.today);
  const done = days.filter((d) => d.state === 'done').length;
  const planned = days.filter((d) => !['rest', 'pre'].includes(d.state)).length;
  // arc from Monday to today: how far through the week you are
  const circ = 2 * Math.PI * R;
  const through = ((todayIdx + 0.5) / 7) * circ;

  const nodes = days.map((d, i) => {
    const [x, y] = pos(i);
    const [lx, ly0] = pos(i, R + 44);
    const ly = ly0 + (ly0 > C ? 6 : -4); // keep labels clear of the node
    const anchor = 'middle';
    const r = d.today ? 27 : d.state === 'rest' ? 16 : 21;
    const inner = d.state === 'done' ? (d.prs ? '🏆' : '✓') : d.state === 'missed' ? '!' : DAYS[d.dow].slice(0, 2);
    const label = d.type ? dayLabel(d.type) : d.state === 'missed' ? 'Skipped' : d.state === 'pre' ? '—' : 'Rest';
    return `
      <g class="node ${d.state} ${d.today ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-action="orbit-day" data-date="${d.date}" role="button" tabindex="0" aria-label="${DAYS[d.dow]}: ${esc(label)}, ${d.state}">
        ${d.today ? `<circle class="pulse" cx="${x}" cy="${y}" r="${r + 6}"/>` : ''}
        ${d === sel ? `<circle class="sel-ring" cx="${x}" cy="${y}" r="${r + 7}"/>` : ''}
        <circle class="hit" cx="${x}" cy="${y}" r="${r + 14}"/>
        <circle class="dot" cx="${x}" cy="${y}" r="${r}"/>
        <text class="in" x="${x}" y="${y + 4.5}" text-anchor="middle">${inner}</text>
        <text class="lab" x="${lx}" y="${ly - 2}" text-anchor="${anchor}">${DAYS[d.dow]}${d.today ? ' · Today' : ''}</text>
        <text class="lab2" x="${lx}" y="${ly + 13}" text-anchor="${anchor}">${esc(label)}</text>
      </g>`;
  }).join('');

  // what the middle of the orbit says about the selected day
  let center;
  if (sel.state === 'done') {
    const l = sel.logs[0];
    const sets = l.entries.reduce((n, e) => n + e.sets.length, 0);
    center = `<span class="eyebrow">✓ Done</span><b>${esc(dayLabel(sel.type))}</b><small>${sets} sets${l.duration ? ` · ${Math.round(l.duration / 60)} min` : ''}${sel.prs ? ` · ${sel.prs} PR${sel.prs > 1 ? 's' : ''}` : ''}</small>`;
  } else if (sel.state === 'missed') {
    center = `<span class="eyebrow warn">Missed</span><b>${DAYS[sel.dow]}</b><small>No stress. The rotation moved on.</small>`;
  } else if (sel.state === 'pre') {
    center = `<span class="eyebrow">${DAYS[sel.dow]}</span><b>Before you started</b><small>Your week counts from the day you joined</small>`;
  } else if (sel.state === 'rest') {
    center = `<span class="eyebrow">Rest</span><b>Recover</b><small>${sel.today ? 'Today is a rest day' : `${DAYS[sel.dow]} is a rest day`}</small>`;
  } else {
    center = `<span class="eyebrow">${sel.today ? 'Today' : DAYS[sel.dow]}</span><b>${esc(dayLabel(sel.type))}</b><small>${p.templates[sel.type].length} exercises · ~${estMinutes(p, sel.type)} min</small>`;
  }

  return `
  <section class="orbit-wrap">
    <div class="orbit">
      <svg viewBox="0 0 440 440" aria-label="This week">
        <defs><radialGradient id="orbitGlow"><stop offset="0" stop-color="rgba(61,255,143,.16)"/><stop offset="1" stop-color="rgba(61,255,143,0)"/></radialGradient></defs>
        <circle cx="${C}" cy="${C}" r="${R + 24}" fill="url(#orbitGlow)"/>
        <circle class="orbit-dash" cx="${C}" cy="${C}" r="${R + 20}"/>
        <circle class="orbit-track" cx="${C}" cy="${C}" r="${R}"/>
        <circle class="orbit-arc" cx="${C}" cy="${C}" r="${R}" stroke-dasharray="${through.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${C} ${C})"/>
        ${nodes}
      </svg>
      <div class="orbit-center">${center}
        <span class="orbit-count"><b>${done}</b>/${planned} this week</span>
      </div>
    </div>
    <div class="orbit-stats">
      <span>🔥 ${streakLine(p)}</span>
      <span>${trainingDays(p)} training · ${7 - trainingDays(p)} rest</span>
    </div>
    ${isRecoveryWeek(p) ? `<div class="advice recovery"><strong>Recovery week</strong>Every ${recoveryEvery(p)} weeks at ${trainingDays(p)} days a week, weights drop about 10% so your body catches up. <button class="link" data-action="skip-recovery">Skip it this time</button></div>` : ''}
  </section>
  ${orbitDetail(p, sel)}`;
}

function orbitDetail(p, d) {
  if (d.state === 'done') {
    return d.logs.map((l) => `
    <section class="panel">
      <div class="row between"><h2>${esc(dayLabel(l.type))} · ${prettyDate(l.date)}</h2><button class="btn sm" data-action="edit-log" data-id="${l.id}">Edit</button></div>
      <ul class="preview">${l.entries.map((e) => `<li><span>${esc(e.name)}${e.feel || e.pain ? `<small class="feel-tag">${e.feel ? FEELS[e.feel].label : ''}${e.feel && e.pain ? ' · ' : ''}${e.pain ? 'Hurt' : ''}</small>` : ''}</span><span class="muted">${e.sets.map((x) => `${x.w ? +x.w.toFixed(1) : 'BW'}×${x.r}`).join(', ')}</span></li>`).join('')}</ul>
      ${l.prs && l.prs.length ? `<div class="advice increase"><strong>🏆 PRs</strong>${l.prs.map(esc).join('<br>')}</div>` : ''}
    </section>`).join('');
  }
  if (d.state === 'missed') {
    const type = nextType(p);
    return `
    <section class="panel">
      <h2>Missed ${DAYS[d.dow]}</h2>
      <p class="small muted">Nothing lost: your next workout is still <b>${esc(dayLabel(type))}</b>. If you did train and forgot to log it, add it now.</p>
      <button class="btn block" data-action="start-on" data-type="${type}" data-date="${d.date}">Log ${esc(dayLabel(type))} for ${DAYS[d.dow]}</button>
    </section>`;
  }
  if (d.state === 'pre') return '';
  if (d.state === 'rest') {
    const type = nextType(p);
    return `
    <section class="panel">
      <h2>Rest day</h2>
      <ul class="preview">
        <li><span>😴 Sleep 7–9 hours</span><span class="muted">Muscle grows while you sleep</span></li>
        <li><span>🍗 Hit your protein</span><span class="muted">Around 0.8 g per lb of body weight</span></li>
        <li><span>🚶 Light walk or stretch</span><span class="muted">Helps soreness</span></li>
      </ul>
      ${d.today ? `<button class="btn block" data-action="start" data-type="${type}">Train anyway: ${esc(dayLabel(type))}</button>` : ''}
      <button class="btn ghost block" data-action="set-train" data-dow="${d.dow}" style="margin-top:6px">Train on ${DAYS[d.dow]}days instead</button>
    </section>`;
  }
  const type = d.type;
  const ai = freshAI(p, type);
  return `
    <section class="panel hero">
      <div class="row between"><span class="tag">${d.today ? 'Today' : DAYS[d.dow]}</span><span class="tiny muted">~${estMinutes(p, type)} min</span></div>
      <h2 class="big">${esc(dayLabel(type))}</h2>
      <p class="muted small">${esc(DAY_INFO[type].focus)}</p>
      ${ai && ai.note ? `<div class="advice ai"><span class="eyebrow">${icon('spark')} AI coach</span>${esc(ai.note)}</div>` : ''}
      <ul class="preview">${p.templates[type].map((ex) => { const g = suggest(p, ex); return `<li><span>${esc(ex.name)}${ex.role === 'main' ? ' <span class="pill">Main</span>' : ''}</span><span class="muted">${ex.sets} × ${g.weight ? wText(ex.name, g.weight, p) + ' × ' : ''}${g.reps[0]}</span></li>`; }).join('')}</ul>
      ${d.today ? `<p class="tiny muted" style="margin:0 0 4px">Start it from the Home screen.</p>` : ''}
      <div class="quiet-links left">
        <button class="link" data-action="set-rest" data-dow="${d.dow}">Make ${DAYS[d.dow]}days a rest day</button>
        ${d.today && rotation(p).length > 1 ? rotation(p).filter((t) => t !== type).map((t) => `<button class="link" data-action="start" data-type="${t}">Do ${esc(dayLabel(t))} instead</button>`).join('') : ''}
      </div>
    </section>`;
}

/* ---------- workouts tab ---------- */

function viewWorkouts(p) {
  if (p.session) return viewSession(p);
  if (ui.wview === 'baseline') return viewBaseline(p);
  if (ui.wview === 'edit') return `<button class="link back" data-action="back">‹ Back</button>${viewPlan(p)}`;
  if (ui.wview === 'progress') return `<button class="link back" data-action="back">‹ Back</button>${viewProgress(p)}`;
  const needBase = !Object.keys(p.baselines).length && !p.baselineDone && !p.logs.length;
  return `
  <h1>Workouts</h1>
  ${ui.summary ? summaryCard(p) : ''}
  ${needBase ? `
  <section class="panel hero">
    <span class="eyebrow">${icon('spark')} 1-minute setup</span>
    <h2 class="big">Tell me your bests</h2>
    <p class="small muted">Tell me what you know (or just your body weight). From then on every weight is picked for you and you just tap ✓ or ✗.</p>
    <button class="btn primary block" data-action="wview" data-v="baseline">Set my starting strength</button>
  </section>` : ''}
  ${viewOrbit(p)}
  ${cardioPanel(p, ui.orbitDay && ui.orbitDay <= dateStr() && ui.orbitDay >= dateStr(weekStart()) ? ui.orbitDay : dateStr())}
  ${coachCard(p)}
  <nav class="quiet-links" aria-label="More">
    <button class="link" data-action="wview" data-v="progress">History</button>
    <button class="link" data-action="wview" data-v="edit">Edit plan</button>
    <button class="link" data-action="wview" data-v="baseline">Starting strength</button>
  </nav>`;
}

// One-time setup: the person's current bests on a few key lifts. Everything
// else is estimated from these, then calibrated with taps in the first session.
function viewBaseline(p) {
  const repOpts = [1, 3, 5, 8, 10, 12];
  const dr = ui.draft; // what's been typed or tapped so far survives a re-draw
  const has = (k) => Object.prototype.hasOwnProperty.call(dr, k);
  const pull = has('seg:pull') ? (dr['seg:pull'] === '?' ? null : { r: +dr['seg:pull'] }) : p.baselines['pull-up'];
  const bw = has('bw') ? dr.bw : bodyWeight(p);
  const exp = dr['seg:exp'] || p.body.experience || 'some';
  return `
  <button class="link back" data-action="back">‹ Back</button>
  <h1>Starting strength</h1>
  <p class="small muted">Enter your best recent set for each lift. Don't do one or don't know it? Tap <b>Not sure</b> and it's estimated from your body weight and experience, on the safe side; your first set fixes it.</p>
  <form novalidate class="stack" data-form="baseline">
    <section class="panel base-lift">
      <h3>About you</h3>
      <div class="row" style="margin-top:10px">
        <input type="text" inputmode="decimal" autocomplete="off" name="bw" value="${esc(bw || '')}" placeholder="Body weight (${p.units})" aria-label="Body weight">
        <span class="muted small">${p.units}</span>
      </div>
      <div class="seg wrap" data-seg="exp" style="margin-top:10px">${Object.entries(EXPERIENCE).map(([k, x]) => `<button type="button" class="${exp === k ? 'on' : ''}" data-val="${k}">${x.label}</button>`).join('')}</div>
    </section>
    ${BASE_LIFTS.map((name, i) => {
      const b = p.baselines[keyOf(name)];
      // entering a weight is the default; Not sure stays on only for lifts it was picked for
      const unsure = has(`unsure${i}`) ? dr[`unsure${i}`] : !b && (p.unsureLifts || []).includes(keyOf(name));
      const w = has(`w${i}`) ? dr[`w${i}`] : b ? b.w : '';
      const reps = has(`seg:r${i}`) ? +dr[`seg:r${i}`] : b ? b.r : 5;
      return `
      <section class="panel base-lift ${unsure ? 'unsure' : ''}" data-lift="${i}">
        <div class="row between"><h3>${esc(name)}</h3>
          <button type="button" class="chip sm ${unsure ? 'on' : ''}" data-unsure="${i}" aria-pressed="${unsure}">Not sure</button></div>
        <p class="tiny muted bl-guess">We'll estimate this one from your body weight. Tap <b>Not sure</b> again to enter a weight instead.</p>
        <div class="bl-known">
          <div class="row" style="margin-top:10px">
            <input type="text" inputmode="decimal" autocomplete="off" name="w${i}" value="${esc(w)}" placeholder="Weight (${p.units})" aria-label="${esc(name)} weight">
            <span class="muted small">for</span>
          </div>
          <div class="seg" data-seg="r${i}" style="margin-top:8px">${repOpts.map((r) => `<button type="button" class="${reps === r ? 'on' : ''}" data-val="${r}">${r}</button>`).join('')}</div>
          <p class="tiny muted" style="margin:6px 0 0">reps, your best recent set</p>
        </div>
      </section>`;
    }).join('')}
    <section class="panel base-lift">
      <h3>Pull-ups</h3>
      <p class="tiny muted" style="margin:2px 0 8px">Most strict reps in one go</p>
      <div class="seg wrap" data-seg="pull">${['?', 0, 1, 3, 5, 8, 10, 12, 15, 20].map((r) => `<button type="button" class="${String(pull ? pull.r : '?') === String(r) ? 'on' : ''}" data-val="${r}">${r === '?' ? 'Not sure' : r === 0 ? "Can't yet" : r}</button>`).join('')}</div>
    </section>
    <button class="btn primary block" type="submit">Save and ${ui.pendingStart ? 'start my workout' : 'continue'}</button>
    ${ui.pendingStart ? `<button type="button" class="btn ghost block" data-action="skip-baseline">Skip, start light</button>` : ''}
  </form>`;
}

/* ---------- AI: plan the next workout in the background ---------- */

// The most a lift may go up in one session: one weight jump over the
// heaviest you've actually done, and never above the rules on a caution day.
function safeCap(p, ex, rule) {
  if (['caution', 'swap', 'return', 'recovery', 'start'].includes(rule.action)) return rule.weight || 0;
  const h = history(p, ex.name);
  const top = h.length ? topWeight(h[h.length - 1].sets) : 0;
  return Math.max(rule.weight || 0, top + (ex.inc || plateStep(p, ex.name)));
}

function freshAI(p, type) {
  const a = p.aiNext;
  if (!a || a.type !== type || !state.aiKey || state.aiOn === false) return null;
  const last = sortedLogs(p).slice(-1)[0];
  return a.after === (last ? last.id : null) ? a : null;
}

// Blend the AI's plan with the rules, clamped to safe limits.
function aiAdvice(p, ex, rule, ai) {
  const t = ai && ai.targets[keyOf(ex.name)];
  if (!t || isAssisted(ex.name) || isBodyweight(ex.name) && !t.reps) return rule;
  const step = plateStep(p, ex.name);
  const cap = safeCap(p, ex, rule);
  const w = isBodyweight(ex.name) ? 0 : clamp(floorTo(t.weight, step), Math.max(step, floorTo((rule.weight || 0) * 0.7, step)), cap);
  const r = clamp(Math.round(t.reps), Math.max(1, ex.repMin - 2), ex.repMax + 3);
  return { ...rule, source: 'ai', weight: w, reps: Array.from({ length: ex.sets }, () => r), title: `${fmtW(w, p)} × ${r}`, note: t.why || rule.note };
}

async function aiPlanNext(p) {
  if (!state.aiKey || state.aiOn === false) return;
  const type = nextType(p);
  const last = sortedLogs(p).slice(-1)[0];
  const exercises = p.templates[type].map((ex) => {
    const rule = suggest(p, ex);
    return {
      exercise: ex.name, role: ex.role, equipment: equipmentOf(ex.name), sets: ex.sets, rep_range: `${ex.repMin}-${ex.repMax}`,
      recent_sessions: history(p, ex.name).slice(-4).map((x) => ({ date: x.date, sets: x.sets.map((y) => `${y.w}x${y.r}`).join(', '), felt: x.feel || null, pain: !!x.pain })),
      rule_suggestion: { weight: rule.weight, reps: rule.reps[0], why: rule.title },
      max_safe_weight: safeCap(p, ex, rule),
    };
  });
  const context = {
    goal: GOALS[p.body.goal].label, units: p.units, training_days_per_week: trainingDays(p),
    next_workout: dayLabel(type), recovery_needed: needsRecovery(p) || isRecoveryWeek(p),
    schedule: { training_days: DAYS.filter((_, i) => p.schedule.days[i]), rest_days_per_week: 7 - trainingDays(p), rotation: rotation(p).map(dayLabel) },
    weekly_sets_per_muscle: Object.fromEntries(Object.entries(weeklySets(p)).map(([k, v]) => [MUSCLES[k].label, Math.round(v)])),
    days_since_trained: Object.fromEntries(Object.keys(MUSCLES).map((m) => {
      const l = sortedLogs(p).reverse().find((x) => x.entries.some((e) => (musclesFor(e.name)[m] || 0) >= 1));
      return [MUSCLES[m].label, l ? daysBetween(l.date, dateStr()) : null];
    })),
    starting_bests: Object.fromEntries(Object.entries(p.baselines).map(([k, v]) => [k, `${v.w}x${v.r}`])),
    exercises,
  };
  const schema = {
    type: 'object', additionalProperties: false, required: ['note', 'targets'],
    properties: {
      note: { type: 'string' },
      targets: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['exercise', 'weight', 'reps', 'why'],
        properties: { exercise: { type: 'string' }, weight: { type: 'number' }, reps: { type: 'integer' }, why: { type: 'string' } } } },
    },
  };
  ui.aiPlanning = true;
  try {
    const { default: Anthropic } = await import('./vendor/anthropic-sdk.min.mjs');
    const client = new Anthropic({ apiKey: state.aiKey, dangerouslyAllowBrowser: true });
    const res = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system: 'You are a careful strength coach setting the weights for someone’s next workout in a tracking app. '
        + 'Your job is steady progress without injury. For each exercise give one working weight and a rep target for all sets. '
        + 'Never exceed max_safe_weight. Prefer adding reps before weight, hold or lower weight after sessions that felt hard, failed or hurt, '
        + 'and go easier across the board when recovery_needed is true. Use the rule_suggestion as a sensible default and only deviate with a reason. '
        + 'Fit the plan to this person’s schedule: with few rest days, be more conservative on muscles trained in the last 48 hours; with more rest days, sessions can push a little harder. '
        + 'Weights must be achievable with normal plates or dumbbells in the given units. '
        + 'why is one short, plain sentence to the lifter. note is one or two encouraging sentences about the whole workout.',
      messages: [{ role: 'user', content: JSON.stringify(context) }],
    });
    if (res.stop_reason === 'refusal') throw new Error('refused');
    const plan = JSON.parse(res.content.filter((x) => x.type === 'text').map((x) => x.text).join(''));
    const targets = {};
    for (const t of plan.targets || []) if (t && t.exercise) targets[keyOf(t.exercise)] = t;
    p.aiNext = { type, after: last ? last.id : null, created: dateStr(), note: plan.note || '', targets };
    save();
  } catch (e) {
    /* the rules already cover the next workout */
  } finally {
    ui.aiPlanning = false;
    render();
  }
}

/* ---------- workouts (plan) ---------- */

function coachCard(p) {
  const b = blockInfo(p);
  return `
  <details class="panel coach fold ${ui.coachBusy ? 'busy' : ''}" data-fold="coach" ${ui.folds.coach ? 'open' : ''}>
    <summary>
      <span><span class="eyebrow">${icon('spark')} ${b.source === 'ai' ? 'AI coach' : 'Coach'} · Block ${b.n} · week ${b.week} of 2</span>
      <b class="coach-line">${ui.coachBusy ? 'Planning your next block…' : esc(b.focus)}</b></span>
      <span class="tiny muted">New exercises ${shortDate(b.next)}</span>
    </summary>
    <p class="small muted">${esc(b.note)}</p>
    <div class="block-bar"><i style="--w:${Math.round(((blockDays(p) - b.daysLeft) / blockDays(p)) * 100)}%"></i></div>
    <p class="tiny muted">Main lifts stay the same so you keep adding weight. The exercises around them change on <b>${shortDate(b.next)}</b>${b.daysLeft ? ` (${b.daysLeft} day${b.daysLeft === 1 ? '' : 's'})` : ''}. Lock any you want to keep.</p>
    ${b.changes && b.changes.length ? `<details class="changes"><summary class="small">What changed this block (${b.changes.length})</summary><ul>
      ${b.changes.map((c) => `<li><span class="tiny muted">${esc(dayLabel(c.day))}</span> ${c.from !== c.to ? `${esc(c.from)} → <b>${esc(c.to)}</b>` : `<b>${esc(c.to)}</b>`} · ${c.sets} sets${c.why ? `<br><span class="tiny muted">${esc(c.why)}</span>` : ''}</li>`).join('')}
    </ul></details>` : ''}
    <div class="row wrap">
      <button class="btn sm" data-action="rotate-now" ${ui.coachBusy || p.session ? 'disabled' : ''}>${icon('shuffle')} New block now</button>
      ${state.aiKey ? '' : `<button class="link small" data-action="tab" data-tab="profile">Turn on the AI coach</button>`}
    </div>
  </details>`;
}

function viewPlan(p) {
  const t = ui.planDay;
  const used = new Set(p.templates[t].map((e) => keyOf(e.name)));
  const cats = [...new Set(LIBRARY.map((l) => l.cat))];
  return `
  <h1>Edit plan</h1>
  <p class="small muted">Your split, training days and the exercises on each day.</p>

  <section class="panel stack">
    <h2>Your split</h2>
    <div class="chips">${Object.entries(SPLITS).map(([k, s]) => `<button class="chip ${p.split === k ? 'on' : ''}" data-action="split" data-val="${k}">${s.label}</button>`).join('')}</div>
    <p class="small muted" style="margin:0">${esc(SPLITS[p.split].blurb)}</p>
    ${weekdayToggles(p)}
    <p class="small muted" style="margin:0">Rotating ${rotation(p).map(dayLabel).join(' → ')} on your training days.</p>
  </section>

  <section class="panel">
    <div class="seg scroll" style="margin-bottom:12px">
      ${rotation(p).map((k) => `<button class="${k === t ? 'on' : ''}" data-action="plan-day" data-type="${k}">${esc(dayLabel(k))}</button>`).join('')}
    </div>
    <p class="small muted">${esc(DAY_INFO[t].focus)}. "Jump" is how much weight gets added when you level up.</p>
    ${p.templates[t].map((ex, i) => `
    <div class="ex-edit">
      <div class="row between">
        <div class="ex-title"><h3>${esc(ex.name)}</h3>
          <span class="pill ${ex.role === 'main' ? '' : ex.locked ? 'locked' : 'rot'}">${ex.role === 'main' ? 'Main lift' : ex.locked ? 'Locked' : ex.group === 'custom' ? 'Custom' : 'Rotates'}</span></div>
        <div class="ex-tools">
          ${ex.role === 'accessory' && ex.group !== 'custom' ? `<button class="icon-btn ${ex.locked ? 'on' : ''}" data-action="lock-ex" data-i="${i}" title="${ex.locked ? 'Unlock' : 'Lock: keep this exercise next block'}" aria-label="${ex.locked ? 'Unlock' : 'Lock'} ${esc(ex.name)}">${icon(ex.locked ? 'lock' : 'unlock')}</button>` : ''}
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
    <form novalidate class="stack" data-form="add-ex" style="margin-top:14px">
      <label class="field"><span>Add an exercise</span>
        <select name="lib">
          <option value="">Choose from the list…</option>
          ${cats.map((c) => `<optgroup label="${c}">${LIBRARY.filter((l) => l.cat === c && !used.has(keyOf(l.name))).map((l) => `<option>${esc(l.name)}</option>`).join('')}</optgroup>`).join('')}
        </select>
      </label>
      <div class="row"><input type="text" name="custom" maxlength="40" placeholder="…or type your own"><button class="btn primary" type="submit">Add</button></div>
    </form>
  </section>`;
}

function swapPicker(ex, t, i) {
  const lib = libFor(ex.name);
  const alts = LIBRARY.filter((l) => keyOf(l.name) !== keyOf(ex.name) && lib && l.group === lib.group);
  const rest = LIBRARY.filter((l) => !alts.includes(l) && keyOf(l.name) !== keyOf(ex.name) && (!lib || l.cat === lib.cat));
  return `
  <div class="advice" style="margin-top:10px">
    <strong>Swap ${esc(ex.name)} for…</strong>
    ${alts.length ? `<p class="tiny muted" style="margin:4px 0 8px">Same muscles, different movement.</p><div class="chips">${alts.map((a) => `<button class="chip" data-action="do-swap" data-i="${i}" data-name="${esc(a.name)}">${esc(a.name)}</button>`).join('')}</div>` : ''}
    <details style="margin-top:8px"><summary class="small">More ${lib ? esc(lib.cat.toLowerCase()) : ''} exercises</summary>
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
    return `<h1>History & charts</h1><section class="panel"><p class="muted">Finish your first workout and your lifts, charts and PRs will show up here.</p></section>`;
  }
  if (!ui.progEx || !seen.has(keyOf(ui.progEx))) ui.progEx = names[0];
  const h = history(p, ui.progEx);
  const points = h.map((s) => ({ date: s.date, v: Math.max(...s.sets.map((x) => e1rm(x.w, x.r))), top: topWeight(s.sets) }));
  const best = points.reduce((a, b) => (b.v > a.v ? b : a), points[0]);
  const gain = points[points.length - 1].v - points[0].v;
  const board = names.map((n) => ({ n, v: bestE1rm(p, n) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 8);

  return `
  <h1>History & charts</h1>
  <section class="panel stack">
    <select data-field="progEx">${names.map((n) => `<option ${n === ui.progEx ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div class="stats inner">
      <div class="stat"><b>${best.v ? Math.round(best.v) : '—'}</b><span>Best est. max (${p.units})</span></div>
      <div class="stat"><b>${fmtW(points[points.length - 1].top, p)}</b><span>Working weight</span></div>
      <div class="stat"><b>${gain > 0 ? '+' : ''}${Math.round(gain)}</b><span>Since first log</span></div>
    </div>
    ${points.length > 1 ? chart(points, 'Estimated max over time') : '<p class="small muted">Log this lift again to see a trend line.</p>'}
    <p class="tiny muted">Estimated max uses the Epley formula from your best set each session, so there's no need to test a real 1-rep max.</p>
  </section>

  ${board.length ? `<section class="panel"><h2>🏆 Your top lifts</h2><ul class="goal-list">
    ${board.map((x) => `<li><span>${esc(x.n)}</span><span class="target">${Math.round(x.v)} ${p.units}</span></li>`).join('')}</ul></section>` : ''}

  <section class="panel">
    <div class="row between"><h2>History</h2><button class="link" data-action="start" data-type="${nextType(p)}">+ Log a workout</button></div>
    ${sortedLogs(p).reverse().slice(0, 30).map((l) => `
    <details class="log-item">
      <summary><span><span class="tag">${esc(dayLabel(l.type))}</span> ${prettyDate(l.date)}</span><span class="small muted">${l.entries.length} exercise${l.entries.length === 1 ? '' : 's'}${l.prs && l.prs.length ? ' · 🏆' : ''}</span></summary>
      <ul>${l.entries.map((e) => `<li><b>${esc(e.name)}</b>: ${e.sets.map((s) => `${s.w ? +s.w.toFixed(1) : 'BW'}×${s.r}`).join(', ')}${e.feel ? ` <small class="feel-tag">${FEELS[e.feel].label}</small>` : ''}</li>`).join('')}</ul>
      ${l.duration ? `<p class="tiny muted" style="margin:6px 0 0">${Math.round(l.duration / 60)} min</p>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-action="edit-log" data-id="${l.id}">Edit</button>
      <button class="btn sm ghost danger" data-action="rm-log" data-id="${l.id}">Delete</button></div>
    </details>`).join('')}
  </section>`;
}

function chart(points, label, goal = null) {
  const W = 600, H = 200, pad = { l: 44, r: 12, t: 14, b: 28 };
  const vals = points.map((p) => p.v).concat(goal ? [goal] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 2; hi += 2; }
  const span = hi - lo;
  lo -= span * 0.12; hi += span * 0.12;
  const t0 = parseDate(points[0].date), t1 = parseDate(points[points.length - 1].date);
  const tspan = Math.max(1, t1 - t0);
  const x = (p) => pad.l + ((parseDate(p.date) - t0) / tspan) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points[points.length - 1]).toFixed(1)},${H - pad.b} L${x(points[0]).toFixed(1)},${H - pad.b} Z`;
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  const labelEvery = Math.ceil(points.length / 5);
  return `
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${ticks.map((t) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`).join('')}
    ${goal ? `<line class="goal" x1="${pad.l}" x2="${W - pad.r}" y1="${y(goal)}" y2="${y(goal)}"/><text class="goal-label" x="${W - pad.r}" y="${y(goal) - 6}" text-anchor="end">Goal ${+goal.toFixed(1)}</text>` : ''}
    <path class="area" d="${area}"/>
    <path class="line" d="${line}"/>
    ${points.map((p) => `<circle class="pt" cx="${x(p)}" cy="${y(p.v)}" r="${points.length > 40 ? 2.5 : 4}"><title>${prettyDate(p.date)}: ${+p.v.toFixed(1)}</title></circle>`).join('')}
    ${points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1) ? `<text x="${x(p)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${shortDate(p.date)}</text>` : '').join('')}
  </svg>`;
}

/* ---------- profile stats: levels, streaks, trophies, badges ---------- */

const RANKS = [[1, 'Rookie', '#87958d'], [5, 'Iron', '#b0bec5'], [10, 'Bronze', '#d08b5b'], [15, 'Silver', '#cfd8dc'], [22, 'Gold', '#ffd54f'], [30, 'Platinum', '#80deea'], [40, 'Diamond', '#b388ff'], [55, 'Legend', '#3dff8f']];
const xpForLevel = (L) => 150 * (L - 1) * L; // total XP needed to reach level L

function bestWeekStreak(p) {
  const now = weekKey(dateStr());
  const weeks = [...new Set(p.logs.map((l) => weekKey(l.date)))].filter((w) => w < now).sort();
  let best = 0, run = 0, prev = null;
  for (const w of weeks) { run = prev && daysBetween(prev, w) === 7 ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  return best;
}

function lifetimeVolume(p) { return p.logs.reduce((v, l) => v + l.entries.reduce((a, e) => a + (isAssisted(e.name) ? 0 : e.sets.reduce((b, x) => b + x.w * x.r, 0)), 0), 0); }
const totalSets = (p) => p.logs.reduce((n, l) => n + l.entries.reduce((a, e) => a + e.sets.length, 0), 0);

function playerLevel(p) {
  const xp = p.logs.length * 100 + totalSets(p) * 4 + countPRs(p) * 60 + bestWeekStreak(p) * 40;
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const rank = [...RANKS].reverse().find(([l]) => level >= l);
  const from = xpForLevel(level), to = xpForLevel(level + 1);
  return { xp, level, rank: rank[1], color: rank[2], into: xp - from, need: to - from, nextRank: RANKS.find(([l]) => l > level) };
}

// "You've lifted about 3 elephants."
function volumeFun(p, vol) {
  const lb = p.units === 'kg' ? vol * 2.2046 : vol;
  const things = [['golden retrievers', 65], ['grand pianos', 1000], ['cars', 4000], ['elephants', 13000], ['school buses', 25000], ['blue whales', 300000]];
  const pick = [...things].reverse().find(([, w]) => lb >= w * 2) || things[0];
  const n = lb / pick[1];
  return n < 1 ? '' : `≈ ${n >= 10 ? Math.round(n) : n.toFixed(1)} ${pick[0]}`;
}
const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : Math.round(n).toLocaleString());

function big3(p) {
  const dl = bestE1rm(p, 'Deadlift') ? 'Deadlift' : 'Romanian Deadlift';
  const lifts = ['Barbell Bench Press', 'Back Squat', dl];
  const vals = lifts.map((n) => knownMax(p, n));
  return { total: vals.reduce((a, b) => a + b, 0), parts: lifts.map((n, i) => [n, vals[i]]), complete: vals.every((v) => v > 0) };
}

function trophies(p) {
  const names = [...new Set(p.logs.flatMap((l) => l.entries.map((e) => e.name)))].filter((n) => !isBodyweight(n) && !isAssisted(n));
  return names.map((name) => {
    const h = history(p, name);
    let best = { v: 0 };
    for (const sess of h) for (const x of sess.sets) { const v = e1rm(x.w, x.r); if (v > best.v) best = { v, w: x.w, r: x.r, date: sess.date }; }
    const first = Math.max(...h[0].sets.map((x) => e1rm(x.w, x.r)));
    return { name, ...best, gain: best.v - first, sessions: h.length };
  }).filter((t) => t.v > 0).sort((a, b) => b.v - a.v);
}

function weeksWithLogs(p) {
  const byWeek = {};
  for (const l of p.logs) (byWeek[weekKey(l.date)] = byWeek[weekKey(l.date)] || []).push(l);
  return byWeek;
}

function badges(p) {
  const n = p.logs.length, prs = countPRs(p), streak = bestWeekStreak(p), vol = lifetimeVolume(p);
  const unit = p.units === 'kg' ? 1 / 2.2046 : 1;
  const b3 = big3(p);
  const weeks = weeksWithLogs(p);
  const bestWeek = Math.max(0, ...Object.values(weeks).map((w) => w.length));
  const fullScan = Object.entries(weeks).some(([wk]) => {
    const { muscles } = scanRange(p, wk, addDays(wk, 6));
    const goals = weeklyGoals(p);
    return Object.values(muscles).every((m) => m.hits >= goals[m.id]);
  });
  const logs = sortedLogs(p);
  const comeback = logs.some((l, i) => i > 0 && daysBetween(logs[i - 1].date, l.date) >= 14);
  const prog = (v, goal) => ({ done: v >= goal, progress: Math.min(1, v / goal), label: `${Math.min(Math.round(v), goal).toLocaleString()}/${goal.toLocaleString()}` });
  return [
    { icon: '🎬', title: 'First rep', desc: 'Log your first workout', ...prog(n, 1) },
    { icon: '🔟', title: 'Double digits', desc: '10 workouts', ...prog(n, 10) },
    { icon: '💯', title: 'Centurion', desc: '100 workouts', ...prog(n, 100) },
    { icon: '🔥', title: 'On fire', desc: '4-week streak', ...prog(streak, 4) },
    { icon: '☄️', title: 'Unstoppable', desc: '12-week streak', ...prog(streak, 12) },
    { icon: '🏆', title: 'First PR', desc: 'Beat a personal best', ...prog(prs, 1) },
    { icon: '👑', title: 'PR machine', desc: '25 PRs', ...prog(prs, 25) },
    { icon: '✅', title: 'Perfect week', desc: `All ${trainingDays(p)} workouts in a week`, ...prog(bestWeek, trainingDays(p)) },
    { icon: '🧬', title: 'Full scan', desc: 'Every muscle fully trained in one week', done: fullScan, progress: fullScan ? 1 : 0, label: fullScan ? 'Done' : 'Not yet' },
    { icon: '🏗️', title: 'Heavy lifter', desc: `Lift ${compact(100000 * unit)} ${p.units} total`, ...prog(vol, Math.round(100000 * unit)) },
    { icon: '🏋️', title: `${p.units === 'kg' ? '450 kg' : '1000-lb'} club`, desc: 'Bench + squat + deadlift', ...prog(b3.total, p.units === 'kg' ? 450 : 1000) },
    { icon: '🔁', title: 'Comeback', desc: 'Return after 2+ weeks off', done: comeback, progress: comeback ? 1 : 0, label: comeback ? 'Done' : '—' },
  ];
}

function heatGrid(p) {
  const start = addDays(weekKey(dateStr()), -7 * 11);
  const sets = {};
  for (const l of p.logs) if (l.date >= start) sets[l.date] = (sets[l.date] || 0) + l.entries.reduce((n, e) => n + e.sets.length, 0);
  const lvl = (n) => (!n ? 0 : n <= 10 ? 1 : n <= 18 ? 2 : n <= 25 ? 3 : 4);
  const today = dateStr();
  let cells = '';
  for (let d = 0; d < 7; d++) {
    cells += `<span class="hl">${d % 2 === 0 ? 'MTWTFSS'[d] : ''}</span>`;
    for (let w = 0; w < 12; w++) {
      const date = addDays(start, w * 7 + d);
      cells += `<span class="hc h${lvl(sets[date])} ${date === today ? 'now' : ''} ${date > today ? 'future' : ''}" title="${prettyDate(date)}${sets[date] ? `: ${sets[date]} sets` : ''}"></span>`;
    }
  }
  return `<div class="heat">${cells}</div>`;
}

/* ---------- avatars: goofy gym characters (or your own photo) ---------- */

// [name, body colour, shape, eyes, mouth, extra]
const CHARS = [
  ['Swole', '#3dff8f', 'round', 'big', 'grin', 'headband'],
  ['Chalk', '#e8efea', 'square', 'dot', 'flat', 'mustache'],
  ['Pump', '#ff7a59', 'round', 'angry', 'teeth', 'mohawk'],
  ['Noodle', '#ffd166', 'tall', 'sleepy', 'o', 'beanie'],
  ['Tank', '#64b5f6', 'square', 'shades', 'smile', 'cap'],
  ['Rep', '#b39ddb', 'round', 'wink', 'tongue', 'antenna'],
  ['Beast', '#f2777a', 'square', 'angry', 'teeth', 'horns'],
  ['Zen', '#81c784', 'round', 'sleepy', 'smile', 'none'],
  ['Spot', '#4dd0e1', 'tall', 'big', 'o', 'sweat'],
  ['Flex', '#ffb74d', 'round', 'shades', 'grin', 'crown'],
  ['Bulk', '#a1887f', 'square', 'dot', 'grin', 'headband'],
  ['Shred', '#e57373', 'tall', 'wink', 'smile', 'mohawk'],
];

function charSvg(i) {
  const [, color, shape, eyes, mouth, extra] = CHARS[i % CHARS.length];
  const dark = '#06110b';
  const body = shape === 'square'
    ? `<rect x="18" y="24" width="64" height="62" rx="18" fill="${color}"/>`
    : shape === 'tall'
      ? `<rect x="24" y="16" width="52" height="72" rx="26" fill="${color}"/>`
      : `<circle cx="50" cy="55" r="33" fill="${color}"/>`;
  const ey = shape === 'tall' ? 46 : 50;
  const eyesSvg = {
    dot: `<circle cx="39" cy="${ey}" r="4" fill="${dark}"/><circle cx="61" cy="${ey}" r="4" fill="${dark}"/>`,
    big: `<circle cx="38" cy="${ey}" r="9" fill="#fff"/><circle cx="62" cy="${ey}" r="9" fill="#fff"/><circle cx="40" cy="${ey + 1}" r="4.5" fill="${dark}"/><circle cx="60" cy="${ey + 1}" r="4.5" fill="${dark}"/>`,
    sleepy: `<path d="M31 ${ey} q7 5 14 0 M55 ${ey} q7 5 14 0" stroke="${dark}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
    angry: `<circle cx="39" cy="${ey + 2}" r="4.5" fill="${dark}"/><circle cx="61" cy="${ey + 2}" r="4.5" fill="${dark}"/><path d="M30 ${ey - 8} l14 5 M70 ${ey - 8} l-14 5" stroke="${dark}" stroke-width="3.5" stroke-linecap="round"/>`,
    shades: `<rect x="27" y="${ey - 6}" width="20" height="11" rx="4" fill="${dark}"/><rect x="53" y="${ey - 6}" width="20" height="11" rx="4" fill="${dark}"/><path d="M47 ${ey - 1} h6" stroke="${dark}" stroke-width="3"/>`,
    wink: `<circle cx="39" cy="${ey}" r="4.5" fill="${dark}"/><path d="M55 ${ey} h12" stroke="${dark}" stroke-width="3.5" stroke-linecap="round"/>`,
  }[eyes];
  const my = shape === 'tall' ? 66 : 69;
  const mouthSvg = {
    smile: `<path d="M40 ${my} q10 9 20 0" stroke="${dark}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
    grin: `<path d="M36 ${my - 2} q14 16 28 0 z" fill="${dark}"/><path d="M40 ${my} q10 5 20 0" fill="#ff8fa3"/>`,
    o: `<ellipse cx="50" cy="${my}" rx="5" ry="6" fill="${dark}"/>`,
    teeth: `<rect x="37" y="${my - 5}" width="26" height="10" rx="3" fill="#fff" stroke="${dark}" stroke-width="2.5"/><path d="M45.5 ${my - 5} v10 M54.5 ${my - 5} v10" stroke="${dark}" stroke-width="2"/>`,
    flat: `<path d="M40 ${my} h20" stroke="${dark}" stroke-width="3.5" stroke-linecap="round"/>`,
    tongue: `<path d="M38 ${my - 2} q12 12 24 0 z" fill="${dark}"/><path d="M48 ${my + 2} q4 9 8 0" fill="#ff6b81"/>`,
  }[mouth];
  const top = shape === 'tall' ? 16 : shape === 'square' ? 24 : 22;
  const extraSvg = {
    headband: `<rect x="${shape === 'tall' ? 24 : 18}" y="${top + 8}" width="${shape === 'tall' ? 52 : 64}" height="8" fill="#f2777a"/><path d="M${shape === 'tall' ? 76 : 82} ${top + 12} l9 -4 l-2 10 z" fill="#f2777a"/>`,
    mustache: `<path d="M36 ${my - 7} q7 -6 14 0 q7 -6 14 0 q-7 6 -14 2 q-7 4 -14 -2z" fill="#5d4037"/>`,
    mohawk: `<path d="M42 ${top + 2} l4 -16 l4 12 l4 -14 l4 16 z" fill="#ff2e63"/>`,
    beanie: `<path d="M${shape === 'tall' ? 22 : 20} ${top + 14} q28 -32 58 0 z" fill="#3949ab"/><circle cx="50" cy="${top - 8}" r="5" fill="#fff"/><rect x="${shape === 'tall' ? 22 : 20}" y="${top + 10}" width="${shape === 'tall' ? 56 : 60}" height="7" rx="3" fill="#5c6bc0"/>`,
    cap: `<path d="M20 ${top + 14} q30 -34 60 0 z" fill="#263238"/><rect x="50" y="${top + 9}" width="38" height="6" rx="3" fill="#263238"/>`,
    antenna: `<path d="M50 ${top} v-14" stroke="${dark}" stroke-width="3"/><circle cx="50" cy="${top - 16}" r="5" fill="#3dff8f"/>`,
    horns: `<path d="M26 ${top + 8} l-6 -16 l14 10z M74 ${top + 8} l6 -16 l-14 10z" fill="#fff3e0"/>`,
    sweat: `<path d="M76 ${ey - 14} q5 8 0 12 q-5 -4 0 -12z" fill="#81d4fa"/>`,
    crown: `<path d="M34 ${top + 4} l4 -16 l8 10 l4 -14 l4 14 l8 -10 l4 16 z" fill="#ffd54f" stroke="#c49000" stroke-width="1.5"/>`,
    none: '',
  }[extra];
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#0f1a14"/>${body}${extraSvg}${eyesSvg}${mouthSvg}</svg>`;
}

const defaultChar = (p) => [...p.id].reduce((n, c) => n + c.charCodeAt(0), 0) % CHARS.length;
function avatarHtml(p, cls = '') {
  const a = p.avatar || { type: 'char', id: defaultChar(p) };
  return `<span class="av ${cls}">${a.type === 'photo' ? `<img src="${a.data}" alt="">` : charSvg(a.id)}</span>`;
}

// Shrink an uploaded photo to a small square so it fits in browser storage.
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

/* ---------- profile ---------- */

function viewProfile(p) {
  const others = Object.values(state.profiles).filter((x) => x.id !== p.id);
  const b = p.body;
  const ft = b.heightCm ? Math.floor(b.heightCm / 2.54 / 12) : '';
  const inch = b.heightCm ? Math.round(b.heightCm / 2.54 - ft * 12) : '';
  const age = b.birthYear ? new Date().getFullYear() - b.birthYear : null;

  const lv = playerLevel(p);

  return `
  <section class="player" style="--rank:${lv.color}">
    <button class="player-av" data-action="avatar-pick" aria-label="Change profile picture">${avatarHtml(p)}<span class="av-edit">✎</span></button>
    <h1>${esc(p.name)}</h1>
    <div class="rank-chip">Lv ${lv.level} · ${lv.rank}</div>
    <p class="small muted" style="margin:6px 0 10px">${esc(GOALS[b.goal].label)} · ${esc(SPLITS[p.split].label)} · ${trainingDays(p)} days/week</p>
    <div class="xp"><i style="--w:${Math.round((lv.into / lv.need) * 100)}%"></i></div>
    <p class="tiny muted" style="margin:6px 0 0">${lv.into.toLocaleString()} / ${lv.need.toLocaleString()} XP to level ${lv.level + 1}${lv.nextRank ? ` · ${lv.nextRank[1]} at level ${lv.nextRank[0]}` : ''}</p>
  </section>

  ${ui.avatarPick ? `
  <section class="panel avatar-pick">
    <div class="row between"><h2>Pick your look</h2><button class="icon-btn" data-action="avatar-pick" aria-label="Close">✕</button></div>
    <div class="av-grid">
      ${CHARS.map(([name], k) => `<button class="${p.avatar && p.avatar.type === 'char' && p.avatar.id === k || !p.avatar && defaultChar(p) === k ? 'on' : ''}" data-action="avatar-char" data-id="${k}">${charSvg(k)}<span>${name}</span></button>`).join('')}
    </div>
    <label class="btn block" style="margin-top:12px;cursor:pointer">📷 Use my own photo<input type="file" accept="image/*" data-field="avatarFile" hidden></label>
  </section>` : ''}

  <nav class="sb-menu" aria-label="Your plan">
    <button data-action="goto" data-tab="plan" data-v="edit"><span>Edit plan</span><small>${esc(SPLITS[p.split].label)} · ${trainingDays(p)} days a week</small></button>
    <button data-action="goto" data-tab="plan" data-v="baseline"><span>Your bests (optional)</span><small>Know your maxes? Add them for sharper first weights</small></button>
  </nav>

  <section class="sb-fresh-set">
    <div class="sb-label" style="margin-top:0">Fresh exercises</div>
    <p class="sb-note" style="margin:0 0 10px">The exercises around your main lifts swap to new variations so training never gets stale. Main lifts stay so you keep adding weight.</p>
    <div class="sb-seg">${[[7, 'EVERY WEEK'], [14, 'EVERY 2 WEEKS']].map(([n, l]) => `<button type="button" class="${blockDays(p) === n ? 'on' : ''}" data-action="block-days" data-val="${n}">${l}</button>`).join('')}</div>
    <p class="sb-note">Next swap ${shortDate(blockInfo(p).next)}. <button class="link" data-action="rotate-now" ${p.session ? 'disabled' : ''}>Swap them now</button></p>
  </section>

  <details class="panel fold" data-fold="about"${ui.folds['about'] ? ' open' : ''}><summary>About you</summary><div class="stack fold-body">
    <div><label class="field"><span>Main goal</span></label>
      <div class="seg wrap">${Object.entries(GOALS).map(([k, g]) => `<button class="${b.goal === k ? 'on' : ''}" data-action="goal" data-val="${k}">${g.label}</button>`).join('')}</div></div>
    <div><label class="field"><span>Training days (tap to switch training / rest)</span></label>${weekdayToggles(p)}</div>
    <div class="grid2">
      <label class="field"><span>Name</span><input type="text" maxlength="30" value="${esc(p.name)}" data-field="name"></label>
      <label class="field"><span>Birth year${age ? ` (age ${age})` : ''}</span><input type="number" inputmode="numeric" min="1920" max="${new Date().getFullYear() - 10}" value="${esc(b.birthYear)}" data-body="birthYear"></label>
      ${p.units === 'lb'
        ? `<label class="field"><span>Height (ft / in)</span><div class="row"><input type="number" inputmode="numeric" min="3" max="8" value="${ft}" data-body="ft" aria-label="Feet"><input type="number" inputmode="numeric" min="0" max="11" value="${inch}" data-body="in" aria-label="Inches"></div></label>`
        : `<label class="field"><span>Height (cm)</span><input type="number" inputmode="numeric" min="100" max="250" value="${esc(b.heightCm ? Math.round(b.heightCm) : '')}" data-body="heightCm"></label>`}
      <label class="field"><span>Goal weight (${p.units})</span><input type="number" inputmode="decimal" step="any" value="${esc(b.goalWeight)}" data-body="goalWeight" placeholder="Optional"></label>
      <label class="field"><span>Daily calories</span><input type="number" inputmode="numeric" value="${esc(b.calTarget || '')}" data-body="calTarget" placeholder="Auto: ${fuelTargets(p).cal}"></label>
      <label class="field"><span>Daily protein (g)</span><input type="number" inputmode="numeric" value="${esc(b.proteinTarget || '')}" data-body="proteinTarget" placeholder="Auto: ${fuelTargets(p).protein}"></label>
    </div>
  </div></details>

  <details class="panel fold" data-fold="ai"${ui.folds['ai'] ? ' open' : ''}><summary>${icon('spark')} AI coach</summary><div class="stack fold-body">
    <p class="small muted" style="margin:0">By default the built-in coach picks your weights and swaps exercises every 2 weeks, on your device, for free. Add your own Anthropic API key and Claude plans each next workout and each block instead, within the same safety limits (a few cents a workout).</p>
    ${state.aiKey ? `
      <div class="row between"><span class="small">Key saved on this device <span class="muted">(…${esc(state.aiKey.slice(-4))})</span></span>
        <label class="switch"><input type="checkbox" data-field="aiOn" ${state.aiOn !== false ? 'checked' : ''}><span>Use AI coach</span></label></div>
      <button class="btn sm ghost danger" data-action="ai-forget">Remove key</button>`
    : `<form novalidate class="row" data-form="ai-key"><input type="password" name="key" placeholder="sk-ant-…" autocomplete="off" aria-label="Anthropic API key"><button class="btn primary" type="submit">Save</button></form>`}
    <p class="tiny muted" style="margin:0">The key is stored only in this browser and is sent only to Anthropic. It's never included in backups. Anyone who uses this device can use it.</p>
  </div></details>

  <details class="panel fold" data-fold="settings"${ui.folds['settings'] ? ' open' : ''}><summary>Settings</summary><div class="stack fold-body">
    <div><label class="field"><span>Units</span></label>
      <div class="seg">${['lb', 'kg'].map((u) => `<button class="${p.units === u ? 'on' : ''}" data-action="units" data-val="${u}">${u === 'lb' ? 'Pounds' : 'Kilograms'}</button>`).join('')}</div>
      <p class="tiny muted" style="margin-top:6px">Switching converts all your logged weights.</p></div>
    <div><label class="field"><span>Rest days (tap a day to make it a rest day or a training day)</span></label>${weekdayToggles(p)}</div>
    <label class="field"><span>Rest timer (seconds, main lifts get 60 more)</span><input type="number" min="15" max="600" step="15" value="${p.restSec}" data-field="restSec"></label>
  </div></details>

  <details class="panel fold" data-fold="profiles"${ui.folds['profiles'] ? ' open' : ''}><summary>Profiles on this device</summary><div class="stack fold-body">
    <p class="small muted" style="margin:0">Train with friends? Each person gets their own profile, plan and history.</p>
    ${others.length ? `<div class="chips">${others.map((o) => `<button class="chip" data-action="switch" data-id="${o.id}">Switch to ${esc(o.name)}</button>`).join('')}</div>` : ''}
    <button class="btn block" data-action="add-profile">+ Add a profile</button>
  </div></details>

  <p class="tiny muted sync-line" id="syncLine">${syncLine()}</p>
  <p class="tiny muted">Version ${BUILD}</p>
  <details class="panel fold" data-fold="backup"${ui.folds['backup'] ? ' open' : ''}><summary>Backup & move devices</summary><div class="stack fold-body">
    <p class="small muted" style="margin:0">A backup copy is handy for moving your data to another app or phone.</p>
    <div class="grid2">
      <button class="btn" data-action="export">Back up my data</button>
      <button class="btn" data-action="paste-backup">Paste a backup</button>
    </div>
    <label class="link small" style="cursor:pointer">Or import a backup file<input type="file" accept="application/json,.json" data-field="import" hidden></label>
  </div></details>

  <button class="btn ghost danger block" data-action="rm-profile">Delete ${esc(p.name)}'s profile</button>
  <button class="link danger block" data-action="start-over" style="margin-top:8px">Start over as a new user</button>`;
}

/* =========================================================================
   Scoreboard UI: Home holds the whole workout. Nothing to tap between sets;
   one check at the end (everything starts as HIT) feeds the progression.
   ========================================================================= */

const RESULTS = { hit: 'HIT', easy: 'EASY', short: 'SHORT', skip: 'SKIP' };
const NEXT_RESULT = { hit: 'easy', easy: 'short', short: 'skip', skip: 'hit' };

// Big words shrink so long day names still fit on one line.
const titleSize = (t) => (t.length <= 5 ? 'xl' : t.length <= 9 ? 'l' : 'm');

function weekNumber(p) { return Math.max(1, Math.floor(daysBetween(weekKey(p.createdAt), weekKey(dateStr())) / 7) + 1); }

// The lift in today's plan closest to a new best: what to chase.
function prChase(p, type) {
  let pick = null;
  for (const ex of (p.templates[type] || [])) {
    if (isBodyweight(ex.name) || isAssisted(ex.name)) continue;
    const best = bestE1rm(p, ex.name);
    const g = suggest(p, ex);
    if (!best || !g.weight) continue;
    const pct = e1rm(g.weight, Math.max(...g.reps)) / best;
    if (!pick || pct > pick.pct) pick = { name: ex.name, w: g.weight, r: Math.max(...g.reps), pct };
  }
  return pick;
}

// Exercises swapped in at the start of this block, by day.
function freshNames(p) {
  const ch = (p.block && p.block.changes) || [];
  return new Set(ch.filter((c) => c.from !== c.to).map((c) => keyOf(c.to)));
}
function freshLine(p) {
  if (!p.block) return '';
  const b = blockInfo(p);
  const fresh = [...freshNames(p)];
  const recent = daysBetween(b.start, dateStr()) < 7 && fresh.length;
  return `<div class="sb-fresh"><span class="sb-tag ${recent ? 'hit' : 'skip'}">${recent ? 'NEW' : 'FRESH'}</span><span>${recent
    ? `${fresh.length} new exercise${fresh.length === 1 ? '' : 's'} this ${blockDays(p) === 7 ? 'week' : 'block'}`
    : `New exercises ${b.daysLeft <= 1 ? 'tomorrow' : `in ${b.daysLeft} days`}. Main lifts stay so you keep adding weight`}</span></div>`;
}

function sbWeek(p) {
  return `<div class="sb-week">${weekDays(p).map((d) => `<div class="sb-day ${d.state} ${d.today ? 'today' : ''}" aria-label="${DAYS[d.dow]}: ${d.type ? esc(dayLabel(d.type)) : 'rest'}${d.state === 'done' ? ', done' : ''}"><b>${DAYS[d.dow][0]}</b><i></i></div>`).join('')}</div>`;
}

// A workout's full list before it starts: no guessing what's coming.
function sbPreview(p, type) {
  const fresh = p.block && daysBetween(p.block.start, dateStr()) < blockDays(p) ? freshNames(p) : new Set();
  return `<ol class="sb-preview">${(p.templates[type] || []).map((ex) => {
    const g = suggest(p, ex);
    const load = g.weight ? `${+(+g.weight).toFixed(1)}×${g.reps[0]}` : `BW×${g.reps[0]}`;
    return `<li><span class="sb-name"><b>${esc(ex.name)}${fresh.has(keyOf(ex.name)) ? ' <span class="sb-new">NEW</span>' : ''}</b><small>${ex.sets} sets${isAssisted(ex.name) && g.weight ? ` · ${p.units} of help` : ''}</small></span><span class="sb-load"><b>${esc(load)}</b>${g.weight ? `<small>${p.units}</small>` : ''}</span></li>`;
  }).join('')}</ol>`;
}

// The next training day after today, with its type and when it is.
function nextUp(p) {
  const d = weekPlan(p).slice(1).find((x) => x.type);
  if (!d) return null;
  return { type: d.type, when: addDays(dateStr(), 1) === d.date ? 'Tomorrow' : DAYS[d.dow] };
}

function sbHome(p) {
  const t = todayInfo(p);
  const lv = playerLevel(p);
  const next = nextTrainingDay(p);
  const big = t.state === 'rest' ? 'REST' : t.state === 'done' ? 'DONE' : dayLabel(t.type).toUpperCase();
  const sub = t.state === 'train' ? `${p.templates[t.type].length} exercises · about ${estMinutes(p, t.type)} min`
    : t.state === 'done' ? `${dayLabel(t.type)} finished${next ? ` · next: ${next}` : ''}`
    : next ? `Next: ${next}` : 'Enjoy the day off';
  const chase = prChase(p, t.state === 'train' ? t.type : nextType(p));
  const cardio = cardioOn(p, dateStr());
  const last = p.cardio[p.cardio.length - 1] || { kind: 'walk', min: 20 };
  const nu = nextUp(p);
  return `
  <section class="sb-home">
    <div class="sb-kicker"><span>Week ${weekNumber(p)}</span><span>Streak ${weekStreak(p)}</span></div>
    <h1 class="sb-title ${titleSize(big)} ${t.state === 'train' ? 'hot' : ''}">${esc(big)}</h1>
    <p class="sb-sub">${esc(sub)}</p>

    ${t.state === 'train' ? `
    <div class="sb-actions tight"><button class="sb-btn" data-action="start" data-type="${t.type}">START</button></div>
    <div class="sb-label">Today's workout</div>
    ${sbPreview(p, t.type)}`
    : nu ? `
    <div class="sb-label">${esc(nu.when)} · ${esc(dayLabel(nu.type))}</div>
    ${sbPreview(p, nu.type)}` : ''}

    ${chase ? `
    <div class="sb-label">${t.state === 'train' ? 'PR to chase' : 'Next PR to chase'}</div>
    <div class="sb-chase"><b>${+chase.w.toFixed(1)}</b><span>${p.units} × ${chase.r} ${esc(chase.name.toLowerCase())}</span></div>
    <div class="sb-bar"><i style="--w:${Math.min(100, Math.round(chase.pct * 100))}%"></i></div>
    <p class="sb-note">${chase.pct >= 1 ? 'Hit this and it’s a new personal best' : `${Math.round(chase.pct * 100)}% of the way to a new best`}</p>`
    : `<div class="sb-label">Records</div><p class="sb-note">${p.logs.length ? `No records yet for ${esc(dayLabel(t.state === 'train' ? t.type : nextType(p)))}. This one sets them, and next time you chase them.` : 'Your first workout sets your records. Then you chase them.'}</p>`}

    ${freshLine(p)}
    <div class="sb-grid3">
      <div class="sb-tile"><b>${countPRs(p)}</b><span>PRs</span></div>
      <div class="sb-tile"><b>${p.logs.length}</b><span>Workouts</span></div>
      <div class="sb-tile"><b>LV ${lv.level}</b><span>${esc(lv.rank)}</span></div>
    </div>
    ${sbWeek(p)}

    ${t.state === 'train' && nu ? `
    <div class="sb-label">${esc(nu.when)} · ${esc(dayLabel(nu.type))}</div>
    ${sbPreview(p, nu.type)}` : ''}

    <div class="sb-actions">
      ${t.state === 'rest' ? `<button class="sb-btn ghost" data-action="start" data-type="${t.type}">TRAIN ANYWAY: ${esc(dayLabel(t.type).toUpperCase())}</button>` : ''}
      ${cardio.length
        ? `<p class="sb-note center">Cardio done: ${esc(cardio.map(cardioLabel).join(', '))}</p>`
        : `<button class="sb-btn ${t.state === 'train' ? 'quiet' : ''}" data-action="cardio-add" data-date="${dateStr()}" data-kind="${last.kind}" data-min="${last.min}">LOG ${esc(cardioLabel(last).toUpperCase())}</button>`}
      ${t.state === 'train' && rotation(p).length > 1 ? `<div class="sb-switch"><span>Not doing ${esc(dayLabel(t.type))} today?</span>${rotation(p).filter((x) => x !== t.type).map((x) => `<button class="sb-chip" data-action="switch-day" data-type="${x}">${esc(dayLabel(x).toUpperCase())}</button>`).join('')}</div>` : ''}
      ${t.state === 'train' ? `<button class="link sb-link" data-action="practice" data-type="${t.type}">Practice run (nothing saves)</button>` : ''}
    </div>
  </section>`;
}

function sbLoad(e, p) {
  const w = num(e.sets[0] && e.sets[0].w) || 0;
  const r = e.sets[0] ? e.sets[0].target : '';
  if (!w) return { big: `BW×${r}`, small: '' };
  return { big: `${+w.toFixed(1)}×${r}`, small: isAssisted(e.name) ? `${p.units} assist` : p.units };
}

function sbLive(p) {
  const s = p.session;
  const fresh = daysBetween(p.block ? p.block.start : dateStr(), dateStr()) < blockDays(p) ? freshNames(p) : new Set();
  return `
  <section class="sb-live">
    ${s.practice ? '<div class="practice-banner"><span><b>Practice run</b> · nothing will be saved</span><button class="link" data-action="end-practice">End</button></div>' : ''}
    <div class="sb-livehead"><span class="sb-day-name">${esc(dayLabel(s.type).toUpperCase())}</span><b id="sessionClock">${elapsed(s)}</b></div>
    <p class="sb-note">Nothing to tap. Tap an exercise to see how it’s done, swap it or change its sets.</p>
    <ol class="sb-list">
      ${s.entries.map((e, ei) => {
        const l = sbLoad(e, p);
        const open = ui.entryMenu === ei;
        const swaps = ui.swapEntry === ei ? LIBRARY.filter((x) => x.group === e.group && keyOf(x.name) !== keyOf(e.name) && !(p.unavailable || []).includes(keyOf(x.name))) : [];
        return `<li class="${open ? 'open' : ''}">
          <button class="sb-row" data-action="entry-menu" data-ei="${ei}" aria-expanded="${open}">
            <span class="sb-num">${ei + 1}</span>
            <span class="sb-name"><b>${esc(e.name)}${fresh.has(keyOf(e.name)) ? ' <span class="sb-new">NEW</span>' : ''}</b><small>${e.sets.length} sets · rest ${Math.round(restFor(p, e) / 60 * 10) / 10} min</small></span>
            <span class="sb-load"><b>${esc(l.big)}</b>${l.small ? `<small>${esc(l.small)}</small>` : ''}</span>
          </button>
          ${open ? `<div class="sb-more">
            ${window.StickDemo ? `<div class="demo" data-demo="${esc(e.name)}">
              <div class="demo-head"><b>${esc(e.name)}</b><button class="demo-x" data-action="entry-menu" data-ei="${ei}" aria-label="Close the ${esc(e.name)} demo">✕</button></div>
              <svg viewBox="-10 0 220 196" role="img" aria-label="Stick figure doing ${esc(e.name)}"></svg>
              <p class="demo-cue">${esc(StickDemo.cue(e.name))}</p>
            </div>` : ''}
            ${e.advice ? `<p><b>${esc(e.advice.title)}</b> ${esc(e.advice.note)}</p>` : ''}
            ${e.planNote ? `<p>${esc(e.planNote)}</p>` : ''}
            <div class="sb-chips">
              ${e.group !== 'custom' ? `<button class="sb-chip" data-action="swap-entry" data-ei="${ei}">Swap for today</button>` : ''}
              <button class="sb-chip" data-action="add-set" data-ei="${ei}">+ Set</button>
              ${e.sets.length > 1 ? `<button class="sb-chip" data-action="rm-set" data-ei="${ei}">− Set</button>` : ''}
            </div>
            ${swaps.length ? `<div class="sb-swap">
              <button class="sb-check ${ui.swapKeep ? 'on' : ''}" data-action="swap-keep" aria-pressed="${!!ui.swapKeep}"><i></i>My gym doesn't have ${esc(e.name)}. Replace it in my plan</button>
              <p>${ui.swapKeep ? 'Pick what to use from now on:' : 'Pick a replacement for today:'}</p>
              <div class="sb-chips">${swaps.map((x) => `<button class="sb-chip pick" data-action="do-swap-entry" data-ei="${ei}" data-name="${esc(x.name)}">${esc(x.name)}</button>`).join('')}</div>
            </div>` : ''}
          </div>` : ''}
        </li>`;
      }).join('')}
    </ol>
    <div class="sb-actions">
      <button class="sb-btn ghost" data-action="review">FINISH</button>
      <button class="link sb-link" data-action="${s.practice ? 'end-practice' : 'cancel-session'}">${s.practice ? 'End practice' : 'Discard workout'}</button>
    </div>
  </section>`;
}

function sbReview(p) {
  const s = p.session;
  return `
  <section class="sb-live">
    <h1 class="sb-title m">ANY MISSES?</h1>
    <p class="sb-note">Everything is marked HIT. Tap one to change it: <b>EASY</b> goes heavier next time, <b>SHORT</b> holds the weight, <b>SKIP</b> means you didn't do it.</p>
    <div class="sb-review">
      ${s.entries.map((e, ei) => {
        const r = e.result || 'hit';
        const l = sbLoad(e, p);
        return `<button class="sb-rrow" data-action="result" data-ei="${ei}" aria-label="${esc(e.name)}: ${RESULTS[r]}. Tap to change.">
          <span class="sb-name"><b>${esc(e.name)}</b><small>${e.sets.length} × ${esc(l.big)}${l.small ? ` ${esc(l.small)}` : ''}</small></span>
          <span class="sb-tag ${r} ${ui.flipEi === ei ? 'flip' : ''}">${RESULTS[r]}</span>
        </button>`;
      }).join('')}
    </div>
    <div class="sb-actions">
      <button class="sb-btn" data-action="save-review">SAVE</button>
      <button class="link sb-link" data-action="review-back">Back to the workout</button>
    </div>
  </section>`;
}

// The end-of-workout check becomes the sets the progression engine reads.
function saveReview(p) {
  const s = p.session;
  for (const e of s.entries) {
    const r = e.result || 'hit';
    if (r === 'skip') { e.sets = []; continue; }
    e.sets.forEach((x) => { x.done = true; x.r = x.target; });
    if (r === 'short' && e.sets.length) { const x = e.sets[e.sets.length - 1]; x.r = Math.max(1, x.target - 3); }
    e.feel = r === 'easy' ? 'easy' : r === 'short' ? 'hard' : 'good';
  }
  if (!s.entries.some((e) => e.sets.length)) { toast('Mark at least one exercise as done'); return; }
  const before = playerLevel(p);
  ui.reviewing = false;
  finishSession(p, true);
  if (ui.summary) ui.summary.xp = playerLevel(p).xp - before.xp;
}

function sbDone(p) {
  const s = ui.summary;
  const lv = playerLevel(p);
  const pr = s.prs && s.prs.length && !s.practice;
  return `
  <section class="sb-home">
    <div class="sb-label">${s.practice ? 'Practice run · nothing saved' : 'Final score'}</div>
    <h1 class="sb-title slam ${pr ? 'l hot' : 'xl'}">${pr ? 'NEW PR' : s.practice ? 'PRACTICE' : 'DONE'}</h1>
    ${pr ? `<div class="sb-prs">${s.prs.map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : `<p class="sb-sub">${esc(dayLabel(s.type))} finished</p>`}
    <div class="sb-grid2">
      <div class="sb-tile"><b data-count="${s.sets}">${s.sets}</b><span>Sets</span></div>
      <div class="sb-tile"><b>${s.duration ? Math.max(1, Math.round(s.duration / 60)) : '—'}</b><span>Minutes</span></div>
      ${s.practice ? '' : `<div class="sb-tile"><b data-count="${s.xp || 0}" data-prefix="+">+${s.xp || 0}</b><span>XP</span></div>
      <div class="sb-tile"><b>LV ${lv.level}</b><span>${esc(lv.rank)}</span></div>`}
    </div>
    ${s.next && s.next.length ? `<div class="sb-label">Next ${esc(dayLabel(s.type))}</div><ul class="sb-nextlist">${s.next.slice(0, 6).map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
    <div class="sb-actions"><button class="sb-btn light" data-action="dismiss-summary">DONE</button></div>
  </section>`;
}

/* ---------- Fuel tab: calories and protein, tap-first ---------- */

// Common foods in normal portions: [name, portion, calories, protein g]
const FOODS = [
  ['Chicken breast', '6 oz', 280, 52], ['Eggs', '2 large', 140, 12], ['White rice', '1 cup', 205, 4], ['Protein shake', '1 scoop', 120, 24],
  ['Greek yogurt', '1 cup', 130, 22], ['Oatmeal', '1 cup', 160, 6], ['Banana', '1', 105, 1], ['Peanut butter', '2 tbsp', 190, 8],
  ['Ground beef', '4 oz', 240, 22], ['Salmon', '6 oz', 350, 34], ['Pasta', '1 cup', 220, 8], ['Bread', '2 slices', 160, 8],
  ['Milk', '1 cup', 150, 8], ['Apple', '1', 95, 0], ['Protein bar', '1', 200, 20], ['Potatoes', '1 cup', 160, 4],
];

// Daily targets from body weight and goal; either can be set by hand in You.
function fuelTargets(p) {
  const bw = bodyWeight(p) || (p.units === 'kg' ? 80 : 180);
  const lb = p.units === 'kg' ? bw * 2.2046 : bw;
  const adjust = { muscle: 300, strength: 200, fat: -500, maintain: 0 }[p.body.goal] || 0;
  const cal = Math.round((lb * 15 + adjust) / 50) * 50; // about 15 kcal per lb keeps an active lifter steady
  const protein = Math.round(lb * (p.body.goal === 'fat' ? 1 : 0.8) / 5) * 5;
  return { cal: num(p.body.calTarget) || cal, protein: num(p.body.proteinTarget) || protein, auto: !num(p.body.calTarget) };
}

const mealsOn = (p, date) => p.meals.filter((m) => m.date === date);
const sumOf = (list) => list.reduce((a, m) => ({ cal: a.cal + m.cal, p: a.p + m.p }), { cal: 0, p: 0 });

function proteinStreak(p) {
  const goal = fuelTargets(p).protein;
  let d = sumOf(mealsOn(p, dateStr())).p >= goal ? dateStr() : addDays(dateStr(), -1);
  let n = 0;
  while (sumOf(mealsOn(p, d)).p >= goal) { n++; d = addDays(d, -1); }
  return n;
}

// The person's own foods, most used first: they become one-tap chips.
function recentFoods(p) {
  const seen = new Map();
  for (const m of [...p.meals].reverse()) {
    if (!m.custom) continue;
    const k = keyOf(m.name);
    if (!seen.has(k)) seen.set(k, { name: m.name, cal: m.cal, p: m.p, n: 0 });
    seen.get(k).n++;
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 8);
}

function sbFuel(p) {
  const t = fuelTargets(p);
  const today = mealsOn(p, dateStr());
  const sum = sumOf(today);
  const left = t.cal - sum.cal;
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(dateStr(), i - 6); return { d, ...sumOf(mealsOn(p, d)) }; });
  const recent = recentFoods(p);
  const pct = (v, of) => Math.min(100, Math.round((v / of) * 100));
  return `
  <section class="sb-home">
    <h1 class="sb-title m">FUEL</h1>
    <div class="sb-fuel">
      <div class="sb-kicker"><span>Calories</span><span>${left >= 0 ? `${left.toLocaleString()} left` : `${(-left).toLocaleString()} over`}</span></div>
      <div class="sb-chase"><b data-count="${sum.cal}">${sum.cal.toLocaleString()}</b><span>/ ${t.cal.toLocaleString()}</span></div>
      <div class="sb-bar"><i style="--w:${pct(sum.cal, t.cal)}%"></i></div>
      <div class="sb-kicker" style="margin-top:16px"><span>Protein</span><span>${Math.max(0, t.protein - sum.p)} g to go</span></div>
      <div class="sb-chase small"><b data-count="${sum.p}">${sum.p}</b><span>/ ${t.protein} g</span></div>
      <div class="sb-bar protein"><i style="--w:${pct(sum.p, t.protein)}%"></i></div>
    </div>

    <div class="sb-label">Tap to add</div>
    ${recent.length ? `<div class="sb-foods">${recent.map((f, i) => `<button class="sb-food mine" data-action="meal-recent" data-i="${i}"><b>${esc(f.name)}</b><small>${f.cal} cal · ${f.p} g</small></button>`).join('')}</div>` : ''}
    <div class="sb-foods">${FOODS.map(([name, size, cal, pr], i) => `<button class="sb-food" data-action="meal-add" data-i="${i}"><b>${esc(name)}</b><small>${esc(size)} · ${cal} cal · ${pr} g</small></button>`).join('')}</div>

    <div class="sb-label">Something else</div>
    <form novalidate class="sb-quick" data-form="meal">
      <input type="text" name="name" maxlength="30" autocomplete="off" placeholder="Name (optional)" aria-label="Food name">
      <input type="text" inputmode="numeric" autocomplete="off" name="cal" placeholder="Calories" aria-label="Calories">
      <input type="text" inputmode="numeric" autocomplete="off" name="p" placeholder="Protein g" aria-label="Protein in grams">
      <button class="sb-btn small" type="submit">ADD</button>
    </form>

    <div class="sb-label">Today</div>
    ${today.length ? `<ul class="sb-meals">${[...today].reverse().map((m) => `<li><span class="sb-name"><b>${esc(m.name)}</b><small>${m.cal} cal · ${m.p} g protein</small></span><button class="link" data-action="meal-del" data-id="${m.id}" aria-label="Remove ${esc(m.name)}">✕</button></li>`).join('')}</ul>`
    : '<p class="sb-note">Nothing yet. Tap a food above to log it.</p>'}

    <div class="sb-label">Last 7 days</div>
    <div class="sb-week7">${week.map((w) => `<div class="${w.d === dateStr() ? 'today' : ''}"><i style="--h:${Math.min(100, Math.round((w.cal / t.cal) * 100))}%" class="${w.cal > t.cal * 1.1 ? 'over' : ''}"></i><b>${DAYS[parseDate(w.d).getDay()][0]}</b></div>`).join('')}</div>
    <div class="sb-grid2">
      <div class="sb-tile"><b>${proteinStreak(p)}</b><span>Day protein streak</span></div>
      <div class="sb-tile"><b>${Math.round(sumOf(week.flatMap((w) => mealsOn(p, w.d))).cal / Math.max(1, week.filter((w) => w.cal).length)).toLocaleString()}</b><span>Avg calories (days logged)</span></div>
    </div>
    <p class="sb-note">Targets: ${t.cal.toLocaleString()} cal and ${t.protein} g protein${t.auto ? `, from your body weight and goal (${esc(GOALS[p.body.goal].label.toLowerCase())})` : ', set by you'}. Change them in You → About you.</p>
  </section>`;
}

function addMeal(p, m) {
  p.meals.push({ id: uid(), date: dateStr(), ...m });
  if (p.meals.length > 3000) p.meals = p.meals.slice(-3000);
  save(); render();
  toast(`Added ${m.name}: ${m.cal} cal`);
}

/* ---------- Progress tab: the trackers ---------- */

function sbProgress(p) {
  const lv = playerLevel(p);
  const vol = lifetimeVolume(p);
  const tro = trophies(p);
  const cur = weekStreak(p), best = bestWeekStreak(p);
  const st = weightStats(p);
  const series = weightSeries(p).filter((x) => x.date >= addDays(dateStr(), -120));
  const goalW = num(p.body.goalWeight);
  const bdg = badges(p).sort((x, y) => (y.done - x.done) || (y.progress - x.progress));
  const latestPR = sortedLogs(p).reverse().find((l) => l.prs && l.prs.length);
  return `
  <section class="sb-home">
    <h1 class="sb-title m">PROGRESS</h1>
    <div class="sb-level">
      <div class="sb-kicker"><span>Level ${lv.level} · ${esc(lv.rank)}</span><span>${lv.into.toLocaleString()} / ${lv.need.toLocaleString()} XP</span></div>
      <div class="sb-bar"><i style="--w:${Math.round((lv.into / lv.need) * 100)}%"></i></div>
      <p class="sb-note">${lv.nextRank ? `${esc(lv.nextRank[1])} at level ${lv.nextRank[0]}` : 'Top rank'}. XP comes from workouts, sets, PRs and streaks.</p>
    </div>
    <div class="sb-grid2">
      <div class="sb-tile"><b>${cur}</b><span>Week streak · best ${best}</span></div>
      <div class="sb-tile"><b>${countPRs(p)}</b><span>PRs</span></div>
      <div class="sb-tile"><b>${p.logs.length}</b><span>Workouts</span></div>
      <div class="sb-tile"><b>${compact(vol)}</b><span>${p.units} lifted</span></div>
    </div>

    <div class="sb-label">Records</div>
    ${latestPR ? `<p class="sb-note">Latest: ${esc(latestPR.prs[0])} · ${shortDate(latestPR.date)}</p>` : ''}
    ${tro.length ? `<ol class="sb-records">${tro.slice(0, 10).map((x, k) => `
      <li><span class="sb-num ${k < 3 ? 'top' : ''}">${k + 1}</span>
        <span class="sb-name"><b>${esc(x.name)}</b><small>Best set ${fmtW(x.w, p)} × ${x.r}${x.gain > 0.5 ? ` · up ${Math.round(x.gain)} ${p.units}` : ''}</small></span>
        <span class="sb-load"><b>${Math.round(x.v)}</b><small>est. max</small></span></li>`).join('')}</ol>`
    : '<p class="sb-note">Finish a workout and your best lifts show up here.</p>'}

    <div class="sb-label">Consistency · last 12 weeks</div>
    ${heatGrid(p)}

    <div class="sb-label">Badges · ${bdg.filter((x) => x.done).length} of ${bdg.length}</div>
    <div class="sb-badges">${bdg.map((x) => `
      <div class="sb-badge ${x.done ? 'got' : ''}"><b>${esc(x.title)}</b><small>${esc(x.desc)}</small>
        ${x.done ? '<span class="sb-tag hit">EARNED</span>' : `<div class="sb-bar thin"><i style="--w:${Math.round(x.progress * 100)}%"></i></div><small>${esc(x.label)}</small>`}</div>`).join('')}</div>

    <div class="sb-label">Cardio</div>
    <div class="sb-grid2">
      <div class="sb-tile"><b>${cardioStreak(p)}</b><span>Day streak · best ${bestCardioStreak(p)}</span></div>
      <div class="sb-tile"><b>${cardioWeekMin(p)}</b><span>Minutes this week</span></div>
    </div>

    <div class="sb-label">Body weight</div>
    <div class="sb-grid2">
      <div class="sb-tile"><b>${st ? +st.last.w.toFixed(1) : '—'}</b><span>Now (${p.units})</span></div>
      <div class="sb-tile"><b>${st && st.change30 !== null ? (st.change30 > 0 ? '+' : '') + st.change30.toFixed(1) : '—'}</b><span>30-day change</span></div>
    </div>
    ${series.length > 1 ? chart(series.map((x) => ({ date: x.date, v: x.w })), 'Body weight over time', goalW) : ''}
    <p class="sb-note">${esc(trendVerdict(p, st))}</p>
    <form novalidate class="weigh-form" data-form="weigh">
      <input type="text" inputmode="decimal" autocomplete="off" name="w" placeholder="Today's weight (${p.units})" aria-label="Today's weight in ${p.units}">
      <button class="sb-btn small" type="submit">LOG</button>
    </form>

    <div class="sb-label">Recent workouts</div>
    ${p.logs.length ? `<div class="sb-history">${sortedLogs(p).reverse().slice(0, 12).map((l) => `
      <details><summary><span class="sb-name"><b>${esc(dayLabel(l.type))}</b><small>${prettyDate(l.date)} · ${l.entries.length} exercises${l.prs && l.prs.length ? ' · PR' : ''}</small></span></summary>
        <ul>${l.entries.map((e) => `<li><span>${esc(e.name)}</span><span>${e.sets.map((x) => `${x.w ? +x.w.toFixed(1) : 'BW'}×${x.r}`).join(', ')}</span></li>`).join('')}</ul>
        <button class="link sb-link" data-action="rm-log" data-id="${l.id}">Delete this workout</button>
      </details>`).join('')}</div>`
    : '<p class="sb-note">Your workouts show up here once you finish one.</p>'}
  </section>`;
}

/* =========================================================================
   Events
   ========================================================================= */

function confirmThen(opts, action) {
  ask({ cancel: 'Cancel', ...opts }).then((ok) => { if (ok) { action(); render(); } });
}

// How an exercise went, read from the taps: beat every target = easy,
// hit every target = good, one short set = hard, more = missed reps.
function inferFeel(e) {
  const done = e.sets.filter((x) => x.done);
  if (!done.length) return null;
  if (e.pain) return 'fail';
  const short = done.filter((x) => (num(x.r) || 0) < x.target).length;
  if (short >= 2) return 'fail';
  if (short === 1) return 'hard';
  return done.every((x) => (num(x.r) || 0) > x.target) ? 'easy' : 'good';
}

function markDone(p, ei, si, reps) {
  const s = p.session;
  const e = s.entries[ei];
  const set = e.sets[si];
  set.done = true;
  set.r = reps;
  if (isPR(e, set)) toast(s.practice ? `That would be a PR on ${e.name} (practice, not saved)` : `🏆 New PR on ${e.name}!`);
  // 3+ reps short: take one weight step off the rest of this exercise so the remaining sets stay clean
  if (!isBodyweight(e.name) && reps <= set.target - 3 && e.sets.some((x) => !x.done)) {
    const step = plateStep(p, e.name);
    const help = isAssisted(e.name); // easier means more help on the machine
    for (const x of e.sets) if (!x.done && (help || num(x.w) > step)) x.w = num(x.w) + (help ? step : -step);
    const nx = e.sets.find((x) => !x.done);
    toast(`${help ? 'Added help: the rest of your' : 'Dropped the rest of your'} ${e.name} sets ${help ? 'are at' : 'to'} ${wText(e.name, num(nx.w), p)} so you can hit your reps`);
  }
  const nxt = e.sets.findIndex((x) => !x.done);
  if (nxt < 0 && !s.editing && s.open !== -1) {
    // exercise finished: move straight on to the next one
    const ne = s.entries.findIndex((x) => !entryDone(x));
    s.open = ne >= 0 ? ne : null;
    s.justDone = ei; // offers "one more set" for it at the top of the next card
  } else if (s.justDone !== undefined && s.justDone !== ei) {
    delete s.justDone; // started the next exercise
  }
  let label = '';
  if (nxt >= 0) label = `Next: set ${nxt + 1} · ${wText(e.name, num(e.sets[nxt].w) || 0, p)} × ${e.sets[nxt].target}`;
  else {
    const ne = s.entries.findIndex((x, k) => k > ei && !entryDone(x));
    if (ne >= 0) label = `Next: ${s.entries[ne].name}`;
  }
  if (!s.editing && label) startRest(restFor(p, e), label);
  save();
}

// keep the next set's buttons in the middle of the screen, clear of the rest timer
function focusNextSet() {
  // just moved on to a new exercise: show its top, with the "one more set" offer
  const bar = document.querySelector('.ex-card.open .one-more-bar');
  if (bar) { bar.closest('.ex-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const el = document.querySelector('.calib') || document.querySelector('.set-row.active') || document.querySelector('.finish-cta');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// In-page dialog (the browser's confirm/prompt boxes don't work everywhere this
// app runs). Resolves true/false, or the typed text / null when `input` is given.
function ask({ title, body = '', ok = 'OK', cancel = 'Cancel', danger = false, input = null, max = 0, extra = '' }) {
  return new Promise((resolve) => {
    const el = $('#dialog');
    const typed = input !== null;
    el.innerHTML = `
      <div class="dlg-backdrop" data-dlg="cancel"></div>
      <div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">
        <h2 id="dlgTitle">${esc(title)}</h2>
        ${body ? `<p class="small muted">${esc(body)}</p>` : ''}
        ${typed ? `<textarea id="dlgInput" rows="3"${max ? ` maxlength="${max}"` : ''}>${esc(input)}</textarea>` : ''}
        ${extra}
        <div class="dlg-actions">
          ${cancel ? `<button class="btn" data-dlg="cancel">${esc(cancel)}</button>` : ''}
          <button class="btn ${danger ? 'danger-fill' : 'primary'}" data-dlg="ok">${esc(ok)}</button>
        </div>
      </div>`;
    el.hidden = false;
    const done = (v) => {
      el.hidden = true;
      el.innerHTML = '';
      el.onclick = null;
      document.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onKey = (e) => { if (e.key === 'Escape') done(typed ? null : false); };
    document.addEventListener('keydown', onKey);
    el.onclick = (e) => {
      const b = e.target.closest('[data-dlg]');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.dlg === 'ok') done(typed ? $('#dlgInput').value : true);
      else if (b.dataset.dlg === 'cancel') done(typed ? null : false);
    };
    setTimeout(() => (typed ? $('#dlgInput') : el.querySelector('[data-dlg=ok]')).focus());
  });
}

// Show the backup so it can be copied (downloads are blocked in some places
// this app runs), with a download button for everywhere else.
function showBackup() {
  const { aiKey, ...safe } = state; // never put the API key in a backup file
  const json = JSON.stringify(safe);
  ask({
    title: 'Your backup',
    body: 'Copy this and keep it somewhere safe (notes app, email to yourself). Paste it into "Paste a backup" on another device to move your data.',
    ok: 'Copy', cancel: 'Close',
    extra: `<textarea id="backupText" rows="5" readonly>${esc(json)}</textarea>
      <button class="btn sm ghost" data-dlg="download" style="margin-top:6px">Download as a file instead</button>`,
  }).then((ok) => {
    if (!ok) return;
    navigator.clipboard.writeText(json).then(() => toast('Backup copied')).catch(() => {
      showBackup();
      setTimeout(() => { const t = $('#backupText'); if (t) { t.focus(); t.select(); } toast('Select all and copy'); }, 50);
    });
  });
  // the download button lives inside the dialog
  setTimeout(() => {
    const btn = document.querySelector('[data-dlg=download]');
    if (!btn) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = URL.createObjectURL(new Blob([JSON.stringify(safe, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: `muscle-man-backup-${dateStr()}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  });
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

let rest = { end: 0, timer: null };
function startRest(sec, next = '') {
  rest.end = Date.now() + sec * 1000;
  $('#restNext').textContent = next;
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
    toast('Rest over, next set!');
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
  for (const x of p.weights) x.w = Math.round(x.w * f * 10) / 10;
  if (num(p.body.goalWeight)) p.body.goalWeight = Math.round(num(p.body.goalWeight) * f * 10) / 10;
  if (p.session) for (const e of p.session.entries) for (const s of e.sets) s.w = num(s.w) ? cv(num(s.w)) : s.w;
  p.units = to;
}

function changeSplit(p, split) {
  if (p.split === split) return;
  p.split = split;
  ensureTemplates(p); // training days stay exactly as the person set them
  ui.planDay = SPLITS[split].days[0];
  fitVolume(p);
}

document.addEventListener('click', (ev) => {
  // starting strength: "Not sure" toggles in place so typed values survive
  const unsure = ev.target.closest('[data-unsure]');
  if (unsure) {
    const on = !unsure.classList.contains('on');
    unsure.classList.toggle('on', on);
    unsure.setAttribute('aria-pressed', on);
    unsure.closest('.base-lift').classList.toggle('unsure', on);
    ui.draft[`unsure${unsure.dataset.unsure}`] = on;
    if (!on) unsure.closest('.base-lift').querySelector('input')?.focus();
    return;
  }
  // sign-up day picker: update in place so the rest of the form keeps what was typed
  const ob = ev.target.closest('[data-obday], [data-obpreset]');
  if (ob) {
    const btns = [...document.querySelectorAll('[data-obday]')];
    if (ob.dataset.obpreset) btns.forEach((b) => b.classList.toggle('on', QUICK_DAYS[ob.dataset.obpreset].includes(+b.dataset.obday)));
    else ob.classList.toggle('on');
    btns.forEach((b) => b.setAttribute('aria-pressed', b.classList.contains('on')));
    const set = [0, 1, 2, 3, 4, 5, 6].map((i) => btns.some((b) => +b.dataset.obday === i && b.classList.contains('on')));
    $('#obDaysNote').textContent = daysNote(set);
    return;
  }
  const segBtn = ev.target.closest('[data-seg] button');
  if (segBtn) {
    segBtn.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === segBtn));
    if (segBtn.closest('[data-form=baseline]')) ui.draft[`seg:${segBtn.parentElement.dataset.seg}`] = segBtn.dataset.val;
    return;
  }
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action;
  const p = P();
  const d = el.dataset;
  const tpl = p ? p.templates[ui.planDay] : null;

  switch (a) {
    case 'tab':
      if (d.tab === 'plan' && ui.tab === 'plan' && !p.session) ui.wview = ''; // tapping Workouts again goes back to its main screen
      ui.tab = d.tab; ui.swap = null; ui.sheet = false; ui.muscle = null; window.scrollTo(0, 0); break;
    case 'start':
      ui.tab = 'today'; ui.reviewing = false; ui.sheet = false; ui.muscle = null; ui.entryMenu = null;
      if (p.session) { toast('Finish or discard your current workout first'); break; }
      if (!Object.keys(p.baselines).length && !p.baselineDone && !p.logs.length && !ui.skippedBaseline) { ui.tab = 'plan'; ui.backTab = 'today'; ui.pendingStart = d.type; ui.draft = {}; ui.wview = 'baseline'; window.scrollTo(0, 0); break; }
      ui.wview = '';
      startSession(p, d.type); window.scrollTo(0, 0); break;
    case 'practice':
      if (p.session) { toast('Finish or discard your current workout first'); break; }
      ui.tab = 'today'; ui.reviewing = false; ui.sheet = false; ui.muscle = null; ui.entryMenu = null; ui.wview = '';
      startSession(p, d.type);
      p.session.practice = true;
      save(); window.scrollTo(0, 0);
      toast('Practice run: try anything, nothing will be saved');
      break;
    case 'meal-add': { const [name, size, cal, pr] = FOODS[+d.i]; addMeal(p, { name: `${name} (${size})`, cal, p: pr }); return; }
    case 'meal-recent': { const f = recentFoods(p)[+d.i]; if (f) addMeal(p, { name: f.name, cal: f.cal, p: f.p, custom: true }); return; }
    case 'meal-del': p.meals = p.meals.filter((m) => m.id !== d.id); save(); break;
    case 'switch-day': p.nextOverride = d.type; save(); toast(`Today is ${dayLabel(d.type)}. The rotation carries on from there.`); break;
    case 'review': ui.reviewing = true; ui.entryMenu = null; stopRest(); window.scrollTo(0, 0); break;
    case 'review-back': ui.reviewing = false; break;
    case 'result': { const e = p.session.entries[d.ei]; e.result = NEXT_RESULT[e.result || 'hit']; ui.flipEi = +d.ei; setTimeout(() => { ui.flipEi = null; }, 0); save(); break; }
    case 'save-review': saveReview(p); window.scrollTo(0, 0); break;
    case 'goto': ui.backTab = ui.tab; ui.tab = d.tab; ui.wview = d.v || ''; window.scrollTo(0, 0); break;
    case 'back': ui.wview = ''; ui.tab = ui.backTab || 'profile'; window.scrollTo(0, 0); break;
    case 'end-practice':
      p.session = null; ui.finishing = false; ui.reviewing = false; stopRest(); keepAwake(false); save();
      ui.tab = 'today';
      toast('Practice over. Nothing was saved');
      break;
    case 'cardio-edit': ui.cardioEdit = true; break;
    case 'cardio-kind': ui.cardioKind = d.val; break;
    case 'cardio-min': ui.cardioMin = +d.val; break;
    case 'cardio-add': {
      const c = { id: uid(), date: d.date, kind: d.kind, min: +d.min };
      p.cardio = p.cardio.concat(c).slice(-500); // over a year of daily cardio
      ui.cardioEdit = false;
      save(); render();
      toast(`Logged ${cardioLabel(c)}`);
      return;
    }
    case 'cardio-del': p.cardio = p.cardio.filter((c) => c.id !== d.id); toast('Cardio removed'); break;
    case 'wview': if (d.v === 'baseline') ui.draft = {}; ui.wview = d.v; ui.swap = null; window.scrollTo(0, 0); break;
    case 'orbit-day': ui.orbitDay = d.date; break;
    case 'set-rest':
    case 'set-train': {
      const on = a === 'set-train';
      if (!on && trainingDays(p) <= 1) { toast('You need at least one training day'); return; }
      p.schedule.days[+d.dow] = on;
      fitVolume(p);
      save();
      toast(on ? `${DAYS[+d.dow]}days are training days now` : `${DAYS[+d.dow]}days are rest days now. The cycle picks up the next day`);
      break;
    }
    case 'avatar-pick': ui.avatarPick = !ui.avatarPick; break;
    case 'avatar-char': p.avatar = { type: 'char', id: +d.id }; ui.avatarPick = false; save(); toast(`You're ${CHARS[+d.id][0]} now`); break;
    case 'skip-recovery': p.skipRecovery = weekKey(dateStr()); save(); toast('Recovery week skipped. Back to normal weights'); break;
    case 'start-on':
      if (p.session) { toast('Finish or discard your current workout first'); break; }
      startSession(p, d.type, d.date); window.scrollTo(0, 0); break;
    case 'skip-baseline': {
      ui.skippedBaseline = true; ui.wview = '';
      const t = ui.pendingStart; ui.pendingStart = null;
      if (t) startSession(p, t);
      window.scrollTo(0, 0); break;
    }
    case 'dismiss-summary': ui.summary = null; break;
    case 'muscle': ui.muscle = ui.muscle === d.id ? null : d.id; renderSheet(); return;
    case 'sheet-open': openSheet(); return;
    case 'sheet-close': closeSheet(); return;
    case 'set-hit': markDone(p, +d.ei, +d.si, p.session.entries[d.ei].sets[d.si].target); render(); focusNextSet(); return;
    case 'set-miss': ui.miss = { ei: +d.ei, si: +d.si }; break;
    case 'miss-cancel': ui.miss = null; break;
    case 'miss-reps': ui.miss = null; markDone(p, +d.ei, +d.si, +d.n); render(); focusNextSet(); return;
    case 'hurt': {
      const e = p.session.entries[d.ei];
      e.pain = true;
      e.sets[d.si].pain = true;
      ui.miss = null;
      ask({ title: `Stop ${e.name} for today?`, body: "That's the safe call. Next time it will be lighter, and if it keeps hurting I'll suggest swapping it.", ok: 'Stop this exercise', cancel: 'Keep going lighter' })
        .then((stop) => {
          if (stop) {
            e.sets = e.sets.filter((x, k) => x.done || k === +d.si);
            Object.assign(e.sets[e.sets.length - 1], { done: true, r: 0 });
            e.feel = e.feel || 'fail';
            const s = p.session;
            const ne = s.entries.findIndex((x) => !entryDone(x));
            if (s.open !== -1) s.open = ne >= 0 ? ne : null;
          } else {
            markDone(p, +d.ei, +d.si, Math.max(0, e.sets[d.si].target - 2));
          }
          save(); render();
        });
      save(); break;
    }
    case 'more-rep': p.session.entries[d.ei].sets[d.si].r = (num(p.session.entries[d.ei].sets[d.si].r) || 0) + 1; save(); break;
    case 'undo-set': p.session.entries[d.ei].sets[d.si].done = false; save(); break;
    case 'adjust': ui.adjust = ui.adjust === +d.ei ? null : +d.ei; break;
    case 'calib': {
      const e = p.session.entries[d.ei];
      const step = plateStep(p, e.name);
      if (d.val !== 'right') {
        for (const x of e.sets) if (!x.done) {
          const cur = num(x.w) || 0;
          // known lifts: up ~8% (max two plate steps), down ~12%.
          // estimated lifts are only a guess, so they can move further: up ~20% (max four steps), down ~15%.
          const up = e.estimated ? [0.2, 4] : [0.08, 2];
          // on an assisted machine "too light" means take help off, so the number goes down
          const addWeight = (d.val === 'light') !== isAssisted(e.name);
          x.w = addWeight
            ? cur + clamp(floorTo(cur * up[0], step), step, step * up[1])
            : Math.max(step, Math.min(cur - step, floorTo(cur * (e.estimated ? 0.85 : 0.88), step)));
        }
        toast(isAssisted(e.name) ? (d.val === 'light' ? 'Took some help off the rest of your sets' : 'Added help to the rest of your sets') : d.val === 'light' ? 'Bumped the rest of your sets up' : 'Lightened the rest of your sets');
      }
      e.calibrate = false;
      save(); break;
    }
    case 'step': {
      // change the weight for this set and every set after it that isn't done yet
      const e = p.session.entries[d.ei];
      const step = plateStep(p, e.name);
      const cur = num(e.sets[d.si].w) || 0;
      const next = Math.max(0, cur + +d.d * step);
      e.sets.forEach((x, k) => { if (!x.done && k >= +d.si) x.w = next; });
      e.calibrate = false;
      save(); break;
    }
    case 'open-entry': p.session.open = p.session.open === +d.ei ? null : +d.ei; ui.swapEntry = null; save(); break;
    case 'entry-menu': ui.entryMenu = ui.entryMenu === +d.ei ? null : +d.ei; ui.swapEntry = null; break;
    case 'swap-entry': ui.swapEntry = ui.swapEntry === +d.ei ? null : +d.ei; ui.entryMenu = +d.ei; ui.swapKeep = false; break;
    case 'swap-keep': ui.swapKeep = !ui.swapKeep; break;
    case 'do-swap-entry': {
      const s = p.session;
      const old = s.entries[d.ei];
      const lib = libFor(d.name);
      const fresh = makeEntry(p, { id: old.exId, name: d.name, role: old.role, group: lib ? lib.group : old.group, sets: old.sets.length, repMin: old.repMin, repMax: old.repMax, inc: defaultInc(p.units, lib) });
      fresh.sets.forEach((x, i) => { if (old.sets[i] && old.sets[i].done) Object.assign(x, old.sets[i]); });
      s.entries[d.ei] = fresh;
      if (ui.swapKeep) {
        // the gym doesn't have it: change the plan too, and never rotate it back in
        p.unavailable = [...new Set([...(p.unavailable || []), keyOf(old.name)])];
        for (const t of Object.values(p.templates)) for (const slot of t) {
          if (keyOf(slot.name) === keyOf(old.name)) Object.assign(slot, { name: d.name, group: lib ? lib.group : slot.group, inc: defaultInc(p.units, lib) });
        }
      }
      toast(ui.swapKeep ? `${d.name} replaces ${old.name} in your plan` : `Swapped in ${d.name} for today`);
      ui.swapEntry = null; ui.entryMenu = null; ui.swapKeep = false;
      save(); break;
    }
    case 'note-entry': {
      if (p.session.practice) { ui.entryMenu = null; toast('Notes are off in a practice run'); break; }
      const e = p.session.entries[d.ei];
      const k = keyOf(e.name);
      ask({ title: `Note for ${e.name}`, body: 'Seat height, grip, anything. It shows every time you do this exercise.', input: p.exerciseNotes[k] || '', max: 140, ok: 'Save note' })
        .then((txt) => {
          if (txt === null) return;
          if (txt.trim()) p.exerciseNotes[k] = txt.trim().slice(0, 140); else delete p.exerciseNotes[k];
          save(); render();
        });
      return;
    }
    case 'add-set': {
      const e = p.session.entries[d.ei];
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ w: last ? last.w : '', r: '', target: last ? last.target : e.repMin, done: false });
      const s = p.session;
      delete s.justDone;
      if (s.open !== -1 && s.open !== +d.ei) {
        // the extra set belongs to this exercise: bring it back up
        s.open = +d.ei;
        save(); render();
        document.getElementById(`entry-${d.ei}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else { save(); render(); }
      toast(`Extra set added to ${e.name}. Just today`);
      return;
    }
    case 'rm-set': p.session.entries[d.ei].sets.pop(); save(); break;
    case 'rm-entry': {
      const s = p.session;
      confirmThen({ title: `Remove ${s.entries[d.ei].name}?`, body: 'Only from this workout. Your plan stays the same.', ok: 'Remove', danger: true }, () => { s.entries.splice(d.ei, 1); if (s.open !== -1) s.open = Math.max(0, s.entries.findIndex((x) => !entryDone(x))); save(); });
      return;
    }
    case 'finish-session':
      if (p.session.editing) { finishSession(p, true); break; }
      ui.finishing = true; ui.dayFeel = 'right'; stopRest(); window.scrollTo(0, 0); break;
    case 'finish-back': ui.finishing = false; break;
    case 'day-feel': ui.dayFeel = d.val; break;
    case 'ex-feel': p.session.entries[d.ei].feelPick = d.val; save(); break;
    case 'confirm-finish': {
      for (const e of p.session.entries) e.feel = effectiveFeel(e);
      ui.finishing = false;
      finishSession(p, true); break;
    }
    case 'cancel-session':
      confirmThen({ title: p.session.editing ? 'Stop editing?' : 'Discard this workout?', body: p.session.editing ? 'Your changes won’t be saved.' : 'Nothing from this workout will be saved.', ok: p.session.editing ? 'Stop editing' : 'Discard', danger: true }, () => { p.session = null; stopRest(); keepAwake(false); save(); });
      return;
    case 'edit-log':
      if (p.session) { toast('Finish or discard your current workout first'); return; }
      editLog(p, d.id); ui.tab = 'plan'; window.scrollTo(0, 0); break;
    case 'rest-add': rest.end += 30000; tickRest(); return;
    case 'rest-stop': stopRest(); return;

    case 'split':
      if (p.session) { toast('Finish your current workout first'); return; }
      changeSplit(p, d.val); save(); toast(`Switched to ${SPLITS[d.val].label}. Your history is kept.`); break;
    case 'toggle-day': {
      if (p.schedule.days[d.i] && trainingDays(p) <= 1) { toast('You need at least one training day'); return; }
      p.schedule.days[d.i] = !p.schedule.days[d.i];
      const n = fitVolume(p);
      save();
      if (n) toast(`Adjusted ${n} set${n === 1 ? '' : 's'} to fit ${trainingDays(p)} days a week`);
      break;
    }
    case 'plan-day': ui.planDay = d.type; ui.swap = null; break;
    case 'move-ex': {
      const i = +d.i, j = i + +d.dir;
      [tpl[i], tpl[j]] = [tpl[j], tpl[i]]; save(); break;
    }
    case 'lock-ex': tpl[d.i].locked = !tpl[d.i].locked; save(); toast(tpl[d.i].locked ? `${tpl[d.i].name} stays next block` : `${tpl[d.i].name} will rotate`); break;
    case 'swap-ex': ui.swap = ui.swap === tpl[d.i].id ? null : tpl[d.i].id; break;
    case 'do-swap': {
      const ex = tpl[d.i];
      const lib = libFor(d.name);
      ex.name = d.name;
      ex.group = lib ? lib.group : 'custom';
      ex.inc = defaultInc(p.units, lib);
      ui.swap = null; save(); toast(`Swapped in ${d.name}`); break;
    }
    case 'rm-ex':
      confirmThen({ title: `Remove ${tpl[d.i].name}?`, body: `It comes off ${dayLabel(ui.planDay)}. Your history for it is kept.`, ok: 'Remove', danger: true }, () => { tpl.splice(d.i, 1); save(); });
      return;
    case 'block-days': p.blockDays = +d.val; save(); toast(+d.val === 7 ? 'New exercises every week' : 'New exercises every 2 weeks'); break;
    case 'rotate-now':
      ask({ title: 'Swap in fresh exercises now?', body: 'The exercises around your main lifts change to new variations. Main lifts and locked exercises stay.', ok: 'Swap them' })
        .then((ok) => { if (ok) rotateBlock(p, 'manual'); });
      return;

    case 'rm-log':
      confirmThen({ title: 'Delete this workout?', body: 'It will be removed from your history and stats.', ok: 'Delete', danger: true }, () => { p.logs = p.logs.filter((l) => l.id !== d.id); save(); });
      return;
    case 'rm-weight': p.weights = p.weights.filter((x) => x.date !== d.date); save(); break;

    case 'goal': p.body.goal = d.val; save(); break;
    case 'units': convertUnits(p, d.val); save(); break;
    case 'ai-forget':
      confirmThen({ title: 'Remove your API key?', body: 'The built-in coach takes over again.', ok: 'Remove key', danger: true }, () => { delete state.aiKey; save(); });
      return;
    case 'switch': state.activeId = d.id; ui.tab = 'today'; ui.summary = null; ui.muscle = null; save(); stopRest(); break;
    case 'add-profile': state.activeId = null; ui.summary = null; break;
    case 'start-over':
      confirmThen({ title: 'Start over as a new user?', body: 'Every profile, workout, PR and weigh-in is erased here and on your Claude account. This can’t be undone.', ok: 'Erase everything', danger: true }, () => {
        const aiKey = state.aiKey;
        state = { profiles: {}, activeId: null, resetAt: Date.now(), ...(aiKey ? { aiKey } : {}) };
        ui.tab = 'today'; ui.summary = null; ui.reviewing = false;
        save();
      });
      return;
    case 'rm-profile':
      confirmThen({ title: `Delete ${p.name}'s profile?`, body: 'All their workouts and stats go too. This can’t be undone.', ok: 'Delete profile', danger: true }, () => { delete state.profiles[p.id]; state.activeId = Object.keys(state.profiles)[0] || null; ui.tab = 'today'; save(); });
      return;
    case 'export': showBackup(); return;
    case 'paste-backup':
      ask({ title: 'Paste a backup', body: 'Paste the backup text you copied from another device.', input: '', ok: 'Import' })
        .then((txt) => { if (txt) importText(txt); });
      return;
    default: return;
  }
  render();
});

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.form && el.form.dataset.form === 'baseline' && el.name) ui.draft[el.name] = el.value;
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
    const k = el.dataset.k;
    ex[k] = k === 'inc' ? v : Math.round(v);
    if (ex.repMin > ex.repMax) [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin];
    // your own edits become the new baseline the coach works from
    if (k === 'sets') ex.baseSets = ex.sets;
    if (k === 'repMin' || k === 'repMax') { ex.baseMin = ex.repMin; ex.baseMax = ex.repMax; }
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
    case 'progEx': ui.progEx = el.value; break;
    case 'sessionDate':
      if (p.session && el.value && el.value <= dateStr()) p.session.date = el.value;
      break;
    case 'name': if (el.value.trim()) p.name = el.value.trim(); break;
    case 'restSec': p.restSec = clamp(Math.round(num(el.value) || 120), 15, 600); break;
    case 'aiOn': state.aiOn = el.checked; break;
    case 'import': importBackup(el.files[0]); return;
    case 'avatarFile':
      if (!el.files[0]) return;
      loadPhoto(el.files[0]).then((data) => {
        p.avatar = { type: 'photo', data };
        ui.avatarPick = false;
        save(); render(); toast('Looking good');
      }).catch(() => toast("Couldn't read that picture"));
      return;
    default: return;
  }
  save(); render();
});

// The Claude viewer sandboxes the page without form submission, so a real
// submit never fires there. Submit buttons and Enter hand the form to the
// submit handler below directly.
function sendForm(form) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('button');
  if (!btn || btn.type !== 'submit' || !btn.form || !btn.form.dataset.form) return;
  ev.preventDefault();
  sendForm(btn.form);
}, true);
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || ev.isComposing || ev.target.tagName !== 'INPUT') return;
  const form = ev.target.form;
  if (!form || !form.dataset.form) return;
  ev.preventDefault();
  sendForm(form);
});

document.addEventListener('submit', (ev) => {
  const form = ev.target;
  ev.preventDefault();
  const p = P();
  const pick = (name) => (form.querySelector(`[data-seg="${name}"] .on`) || form.querySelector(`[data-seg="${name}"] button`)).dataset.val;
  switch (form.dataset.form) {
    case 'meal': {
      const cal = Math.round(num(form.elements.cal.value) || 0);
      const pr = Math.round(num(form.elements.p.value) || 0);
      if (cal <= 0 || cal > 5000 || pr < 0 || pr > 400) { toast('Enter the calories (and protein if you know it)'); form.elements.cal.focus(); return; }
      addMeal(p, { name: form.elements.name.value.trim().slice(0, 30) || 'Food', cal, p: pr, custom: true });
      return;
    }
    case 'gate': {
      const input = form.elements.code;
      tryPasscode(input.value).then((ok) => {
        if (ok) { render(); return; }
        input.value = ''; input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
        toast('Wrong code');
      }).catch(() => toast('This browser can’t check the code'));
      return;
    }
    case 'onboard': {
      const units = pick('units');
      const bw = num(form.elements.bw.value);
      const range = units === 'kg' ? [30, 320] : [70, 700];
      if (!bw || bw < range[0] || bw > range[1]) { toast(`Enter your body weight in ${units}`); form.elements.bw.focus(); return; }
      const n = +pick('days');
      const days = [0, 1, 2, 3, 4, 5, 6].map((i) => QUICK_DAYS[n].includes(i));
      const split = n <= 3 ? 'fullbody' : n === 4 ? 'upperlower' : 'ppl';
      const prof = newProfile({ name: 'Lifter', units, split, days, goal: 'muscle' });
      prof.body.experience = pick('exp');
      prof.weights.push({ date: dateStr(), w: bw });
      prof.baselineDone = true; // starting weights come from body weight; first workouts tune them
      fitPullUps(prof, true);
      state.profiles[prof.id] = prof;
      state.activeId = prof.id;
      ui.tab = 'today';
      save(); render();
      window.scrollTo(0, 0);
      return;
    }
    case 'add-ex': {
      const name = (form.elements.custom.value.trim() || form.elements.lib.value).slice(0, 40);
      if (!name) { toast('Pick or type an exercise'); return; }
      const tpl = p.templates[ui.planDay];
      if (tpl.some((e) => keyOf(e.name) === keyOf(name))) { toast(`${name} is already on this day`); return; }
      const lib = libFor(name);
      const iso = lib && !lib.compound;
      tpl.push(makeSlot('accessory', lib ? lib.group : 'custom', lib ? lib.name : name, 3, iso ? 10 : 6, iso ? 15 : 10, p.units));
      save(); render();
      toast(`Added ${name}`);
      return;
    }
    case 'baseline': {
      diag(`baseline save: bw="${form.elements.bw.value}" ${BASE_LIFTS.map((n, i) => `w${i}="${form.elements[`w${i}`].value}"${form.querySelector(`[data-unsure="${i}"]`).classList.contains('on') ? '(not sure)' : ''}`).join(' ')}`);
      p.unsureLifts = [];
      BASE_LIFTS.forEach((name, i) => {
        const unsure = form.querySelector(`[data-unsure="${i}"]`).classList.contains('on');
        if (unsure) p.unsureLifts.push(keyOf(name));
        const w = num(form.elements[`w${i}`].value);
        const r = +pick(`r${i}`);
        if (!unsure && w && w > 0) p.baselines[keyOf(name)] = { w, r, date: dateStr() };
        else delete p.baselines[keyOf(name)];
      });
      p.body.experience = pick('exp');
      const pr = pick('pull');
      for (const k of ['pull-up', 'chin-up']) {
        if (pr === '?') delete p.baselines[k];
        else p.baselines[k] = { w: 0, r: +pr, date: dateStr() };
      }
      p.baselineDone = true;
      fitPullUps(p, true);
      const bw = num(form.elements.bw.value);
      if (bw && (bw < 40 || bw > 900)) toast(`Body weight skipped: enter it in ${p.units}`);
      else if (bw) p.weights = p.weights.filter((x) => x.date !== dateStr()).concat({ date: dateStr(), w: bw });
      ui.wview = ''; ui.draft = {};
      const t = ui.pendingStart; ui.pendingStart = null;
      if (t) { startSession(p, t); ui.tab = 'today'; ui.reviewing = false; }
      save(); render(); window.scrollTo(0, 0);
      toast(t ? 'Weights set. Just tap ✓ or ✗ as you go' : 'Starting strength saved');
      return;
    }
    case 'add-entry': {
      const s = p.session;
      const name = (form.elements.custom.value.trim() || form.elements.lib.value).slice(0, 40);
      if (!name) { toast('Pick or type an exercise'); return; }
      if (s.entries.some((e) => keyOf(e.name) === keyOf(name))) { toast(`${name} is already in this workout`); return; }
      const lib = libFor(name);
      const iso = lib && !lib.compound;
      s.entries.push(makeEntry(p, makeSlot('accessory', lib ? lib.group : 'custom', lib ? lib.name : name, 3, iso ? 10 : 6, iso ? 15 : 10, p.units)));
      if (s.open !== -1) s.open = s.entries.length - 1;
      save(); render();
      document.getElementById(`entry-${s.entries.length - 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast(`Added ${name}`);
      return;
    }
    case 'weigh': {
      const w = num(form.elements.w.value);
      if (!w || w < 40 || w > 900) { toast(`Enter your weight in ${p.units}`); return; }
      const today = dateStr();
      p.weights = p.weights.filter((x) => x.date !== today).concat({ date: today, w });
      save(); render();
      toast(`Logged ${w} ${p.units}`);
      return;
    }
    case 'ai-key': {
      const key = form.elements.key.value.trim();
      if (!/^sk-ant-/.test(key)) { toast('That doesn’t look like an Anthropic API key (starts with sk-ant-)'); return; }
      state.aiKey = key;
      state.aiOn = true;
      save(); render();
      toast('AI coach is on. It will plan your next block.');
      return;
    }
    default:
  }
});

function importBackup(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => importText(reader.result);
  reader.readAsText(file);
}
function importText(text) {
  {
    try {
      const data = JSON.parse(text);
      if (!data || typeof data.profiles !== 'object') throw new Error('bad file');
      let added = 0, first = null;
      const incoming = Object.values(data.profiles).filter((prof) => prof && prof.id && prof.templates && Array.isArray(prof.logs));
      // an empty profile made on this device just now gives way to the imported one
      if (incoming.length) for (const [id, prof] of Object.entries(state.profiles)) if (!prof.logs.length && !prof.session) delete state.profiles[id];
      for (const prof of incoming) {
        migrate(prof);
        state.profiles[prof.id] = prof;
        added++;
        first = first || prof.id;
      }
      if (!added) throw new Error('no profiles');
      state.activeId = first;
      ui.tab = 'today';
      save(); render();
      toast(`Imported ${added} profile${added > 1 ? 's' : ''}`);
    } catch (e) {
      toast("That doesn't look like a Muscle Man backup");
    }
  }
}

// remember which collapsible sections are open so re-drawing the page keeps them open
document.addEventListener('toggle', (ev) => {
  const el = ev.target;
  if (el.dataset && el.dataset.fold) ui.folds[el.dataset.fold] = el.open;
}, true);

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && ui.sheet) closeSheet();
  // SVG day nodes in the orbit act like buttons
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('g[data-action]')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});


// Installed on a home screen: keep working with no signal. (Not inside
// Claude, where pages can't register a service worker.)
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ }); });
}

try { render(); } catch (e) {
  // never leave a blank page: say so, and keep the account sync running so a fix can load
  reportError(e, 'start: ');
  $('#app').innerHTML = `<section class="panel"><h2>Something went wrong</h2><p class="small muted">Muscle Man hit an error while opening. Your data is safe. Close and reopen the page; if it keeps happening, tell us: ${esc(e && e.message || String(e))}</p></section>`;
}
cloudInit();
