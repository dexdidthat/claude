// The door to B7: scan your badge at the reader, punch in your clock-in code, and the
// floor unlocks. The projects live encrypted in vault.json; the code is the only key.
const $ = (id) => document.getElementById(id);
const KEEP = 'b7.key';
const enc = new TextEncoder();
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64 = (u) => btoa(String.fromCharCode(...u));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const door = $('door'), badge = $('badge'), pad = $('pad'), reader = $('reader');
const form = $('codeForm'), input = $('code');
let vault = null;
let stage = 'badge'; // badge, scanning, code, verifying, open
let fails = 0, lockedUntil = 0;
try {
  fails = Number(sessionStorage.getItem('b7.fails')) || 0;
  lockedUntil = Number(sessionStorage.getItem('b7.lock')) || 0;
} catch (e) { /* storage may be unavailable */ }

/* ------------------------------------------------------------ the reader's display and sounds */

function lcd(a, b = ' ') {
  $('lcd1').textContent = a;
  $('lcd2').textContent = b;
}
function led(state) { $('led').dataset.state = state; }

let ac = null;
function audio() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) { try { ac = new AC(); } catch (e) { ac = null; } }
  return ac;
}
function tone(freq, dur, vol = 0.08, type = 'square', when = 0) {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
const beep = () => tone(1975, 0.09, 0.05);
const chirp = () => { tone(1568, 0.08, 0.05); tone(2093, 0.12, 0.05, 'square', 0.1); };
const grant = () => { tone(880, 0.25, 0.07, 'sine'); tone(1318.5, 0.5, 0.07, 'sine', 0.16); };
const deny = () => { tone(196, 0.16, 0.08); tone(196, 0.22, 0.08, 'square', 0.22); };

/* ------------------------------------------------------------ the vault */

fetch('vault.json')
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((v) => {
    vault = v;
    if (v.badge) {
      $('badgeName').textContent = v.badge.name || 'Staff';
      $('badgeRole').textContent = v.badge.role || '';
      $('badgeNo').textContent = v.badge.number || '';
    }
  })
  .catch(() => { lcd('READER OFFLINE', 'VAULT NOT FOUND'); led('deny'); });

async function deriveKey(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(vault.salt), iterations: vault.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['decrypt'],
  );
}
async function openVault(key) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
function savedKey() {
  try {
    const s = JSON.parse(localStorage.getItem(KEEP) || 'null');
    return s && vault && s.salt === vault.salt ? s.k : null;
  } catch (e) { return null; }
}

/* ------------------------------------------------------------ the badge */

let drag = null;
function badgeOverPad() {
  const b = badge.getBoundingClientRect(), p = pad.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height * 0.25;
  return x > p.left - 40 && x < p.right + 40 && y > p.top - 50 && y < p.bottom + 50;
}
let bx = 0, by = 0;
function placeBadge(dx, dy, rot = 0) {
  bx = dx; by = dy;
  badge.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px) rotate(${rot}deg)`;
}
badge.addEventListener('pointerdown', (e) => {
  if (stage !== 'badge') return;
  audio();
  badge.setPointerCapture(e.pointerId);
  badge.classList.add('held');
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
});
badge.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) drag.moved = true;
  placeBadge(dx, dy, dx * 0.03);
  pad.classList.toggle('hot', badgeOverPad());
});
function release(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = drag.moved;
  drag = null;
  badge.classList.remove('held');
  if (badgeOverPad() || !moved) scan();
  else { pad.classList.remove('hot'); placeBadge(0, 0); }
}
badge.addEventListener('pointerup', release);
badge.addEventListener('pointercancel', release);
badge.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); scan(); } });
pad.addEventListener('click', () => scan());

async function scan() {
  if (stage !== 'badge') return;
  audio();
  stage = 'scanning';
  // fly the badge onto the pad
  const b = badge.getBoundingClientRect(), p = pad.getBoundingClientRect();
  badge.classList.add('to-pad');
  placeBadge(bx + p.left + p.width / 2 - (b.left + b.width / 2), by + p.top + p.height / 2 - (b.top + b.height * 0.3), -4);
  pad.classList.add('hot', 'reading');
  led('busy');
  lcd('READING BADGE', '· · ·');
  beep();
  await wait(reduced ? 200 : 1100);
  pad.classList.remove('reading', 'hot');
  if (!vault) { stage = 'badge'; badge.classList.remove('to-pad'); placeBadge(0, 0); return; }
  const name = (vault.badge && vault.badge.name) || 'STAFF';
  const no = (vault.badge && vault.badge.number) || '';
  chirp();
  // kept clocked in on this device: the badge alone opens the door
  const k = savedKey();
  if (k) {
    lcd(`${name.toUpperCase()} · ${no}`, 'VERIFYING');
    try {
      const key = await crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['decrypt']);
      return enter(await openVault(key), name);
    } catch (e) {
      try { localStorage.removeItem(KEEP); } catch (er) { /* ignore */ }
    }
  }
  stage = 'code';
  lcd(`${name.toUpperCase()} · ${no}`, 'ENTER CLOCK-IN CODE');
  led('wait');
  badge.classList.add('stowed');
  placeBadge(0, Math.round(innerHeight * 0.62), 10);
  door.classList.add('coding');
  form.hidden = false;
  input.focus();
  $('doorHint').textContent = 'Type your clock-in code';
}

/* ------------------------------------------------------------ the code */

let lockTimer = 0;
function showLock() {
  clearInterval(lockTimer);
  const tick = () => {
    const s = Math.ceil((lockedUntil - Date.now()) / 1000);
    if (s <= 0) { clearInterval(lockTimer); $('clockIn').disabled = false; lcd('ACCESS DENIED', 'TRY AGAIN'); led('wait'); return; }
    $('clockIn').disabled = true;
    lcd('READER LOCKED', `WAIT ${s}S`);
  };
  tick();
  lockTimer = setInterval(tick, 500);
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (stage !== 'code' || !input.value.trim()) return;
  if (Date.now() < lockedUntil) { showLock(); return; }
  if (!crypto.subtle) { lcd('READER ERROR', 'NEEDS HTTPS'); return; }
  stage = 'verifying';
  $('clockIn').disabled = true;
  led('busy');
  let n = 0;
  const dots = setInterval(() => lcd('VERIFYING', '·'.repeat((n++ % 4) + 1)), 180);
  try {
    const key = await deriveKey(input.value);
    const data = await openVault(key);
    clearInterval(dots);
    if ($('keep').checked) {
      try {
        const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
        localStorage.setItem(KEEP, JSON.stringify({ salt: vault.salt, k: b64(raw) }));
      } catch (er) { /* storage may be unavailable */ }
    }
    fails = 0;
    try { sessionStorage.removeItem('b7.fails'); sessionStorage.removeItem('b7.lock'); } catch (er) { /* ignore */ }
    enter(data, (vault.badge && vault.badge.name) || 'staff');
  } catch (err) {
    clearInterval(dots);
    stage = 'code';
    fails++;
    deny();
    led('deny');
    reader.classList.remove('shake');
    void reader.offsetWidth;
    reader.classList.add('shake');
    input.select();
    if (fails >= 3) {
      lockedUntil = Date.now() + Math.min(300, 5 * 2 ** (fails - 3)) * 1000;
      showLock();
    } else {
      lcd('ACCESS DENIED', `${3 - fails} TR${3 - fails === 1 ? 'Y' : 'IES'} LEFT`);
      $('clockIn').disabled = false;
    }
    try { sessionStorage.setItem('b7.fails', String(fails)); sessionStorage.setItem('b7.lock', String(lockedUntil)); } catch (er) { /* ignore */ }
  }
});

/* ------------------------------------------------------------ through the door */

async function enter(data, name) {
  stage = 'open';
  const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  led('ok');
  grant();
  lcd(`WELCOME BACK, ${name.toUpperCase()}`, `CLOCKED IN ${time.toUpperCase()}`);
  form.hidden = true;
  input.value = '';
  window.__B7 = { projects: data.projects, badge: vault.badge };
  $('clockedIn').textContent = `Clocked in at ${time}.`;
  // build the floor while the door opens
  const [world] = await Promise.all([import('./main.js'), wait(reduced ? 300 : 1500)]);
  void world;
  $('gate').hidden = false;
  door.classList.add('open');
  setTimeout(() => { door.hidden = true; }, reduced ? 50 : 1100);
}

if (!window.crypto || !crypto.subtle) { lcd('READER ERROR', 'OPEN OVER HTTPS'); led('deny'); }
else led('idle');
