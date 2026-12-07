// Locks the floor: encrypts projects.js and every screenshot it lists into vault.json.
// Without the clock-in code, vault.json is unreadable noise, so the published site can't
// show any project to someone who doesn't have the code.
//
//   B7_CODE='your code here' node office/tools/seal.mjs
//
// Codes ignore capital letters and extra spaces at the ends. Change the code by running this
// again with a new one; anyone kept clocked in on a device has to enter the new code once.
// Never commit the code itself.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webcrypto as crypto } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const office = join(here, '..');
const code = process.env.B7_CODE;
if (!code || code.trim().length < 12) {
  console.error('Set B7_CODE to the clock-in code (at least 12 characters), e.g. B7_CODE=\'...\' node office/tools/seal.mjs');
  process.exit(1);
}

const { PROJECTS, BADGE } = await import(pathToFileURL(join(office, 'projects.js')).href);
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const projects = [];
for (const p of PROJECTS) {
  const shots = [];
  for (const s of p.shots || []) {
    const bytes = await readFile(join(office, s));
    shots.push(`data:${MIME[extname(s).toLowerCase()] || 'image/jpeg'};base64,${bytes.toString('base64')}`);
  }
  projects.push({ ...p, shots });
}

const ITER = 600000;
const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(code.trim().toLowerCase()), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ projects })));
const b64 = (u) => Buffer.from(u).toString('base64');

const vault = {
  v: 1,
  kdf: 'PBKDF2-SHA256',
  iter: ITER,
  cipher: 'AES-256-GCM',
  // the badge is printed on the card before you clock in, so it is not secret
  badge: BADGE,
  salt: b64(salt),
  iv: b64(iv),
  data: b64(new Uint8Array(data)),
};
await writeFile(join(office, 'vault.json'), JSON.stringify(vault));
console.log(`Sealed ${projects.length} projects (${Math.round(vault.data.length / 1024)} KB) into office/vault.json`);
