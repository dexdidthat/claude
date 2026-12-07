// The lock on B7. Every project lives encrypted in vault.json (AES-256-GCM); the clock-in
// code, stretched with PBKDF2, is the only key. Nothing about the projects is in the page.
const KEEP = 'b7.key';
const enc = new TextEncoder();
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64 = (u) => btoa(String.fromCharCode(...u));

let vault = null;
export const ready = fetch('vault.json')
  .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
  .then((v) => { vault = v; return v; });

export const badge = () => (vault && vault.badge) || { name: 'Staff', number: '', role: '' };
export const cryptoOk = () => !!(window.crypto && crypto.subtle);

async function deriveKey(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(vault.salt), iterations: vault.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['decrypt'],
  );
}
async function open(key) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

// throws if the code is wrong
let lastKey = null;
export async function unlock(code) {
  const key = await deriveKey(code);
  const data = await open(key);
  lastKey = key;
  return data;
}

// this device was told to remember: the badge alone opens the door
export function hasSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(KEEP) || 'null');
    return !!(s && vault && s.salt === vault.salt);
  } catch (e) { return false; }
}
export async function unlockSaved() {
  const s = JSON.parse(localStorage.getItem(KEEP));
  try {
    const key = await crypto.subtle.importKey('raw', unb64(s.k), 'AES-GCM', false, ['decrypt']);
    return await open(key);
  } catch (e) {
    forget();
    throw e;
  }
}
export async function remember() {
  if (!lastKey) return;
  try {
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', lastKey));
    localStorage.setItem(KEEP, JSON.stringify({ salt: vault.salt, k: b64(raw) }));
  } catch (e) { /* storage may be off */ }
}
export function forget() {
  try { localStorage.removeItem(KEEP); } catch (e) { /* ignore */ }
}

// three wrong codes lock the reader; each lockout after that doubles (kept for this tab)
const S = sessionStorage;
export const attempts = {
  get fails() { try { return Number(S.getItem('b7.fails')) || 0; } catch (e) { return 0; } },
  get lockedUntil() { try { return Number(S.getItem('b7.lock')) || 0; } catch (e) { return 0; } },
  fail() {
    const f = this.fails + 1;
    const until = f >= 3 ? Date.now() + Math.min(300, 5 * 2 ** (f - 3)) * 1000 : 0;
    try { S.setItem('b7.fails', String(f)); S.setItem('b7.lock', String(until)); } catch (e) { /* ignore */ }
    return { fails: f, left: Math.max(0, 3 - f), until };
  },
  clear() { try { S.removeItem('b7.fails'); S.removeItem('b7.lock'); } catch (e) { /* ignore */ } },
};
