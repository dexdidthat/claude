// Renders the cover art for every game (keyart.js) into public/img/daily/<game>.jpg.
//   node tools/keyart/render.js [out folder] [game ids…]
// Needs Playwright (with a browser) installed. Starts its own copy of the game on a spare port.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const OUT = process.argv[2] || path.join(ROOT, 'public', 'img', 'daily');
const ONLY = process.argv.slice(3);
const PORT = 3000 + Math.floor(Math.random() * 900) + 400;

(async () => {
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const src = fs.readFileSync(path.join(__dirname, 'keyart.js'), 'utf8');
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => console.log('page error:', e.message));
    const open = async () => {
      await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.A && A.stage3d && A.stage3d.props && A.genie3d, null, { timeout: 30000 });
      await page.addScriptTag({ content: src });
    };
    await open();
    const ids = ONLY.length ? ONLY : await page.evaluate(() => keyartIds());
    fs.mkdirSync(OUT, { recursive: true });
    for (const id of ids) {
      await open(); // a fresh page each time: scenes borrow the game's props
      const url = await page.evaluate(id => keyart(id), id);
      if (!url) { console.log(id, 'has no scene'); continue; }
      fs.writeFileSync(path.join(OUT, id + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
      console.log(id, 'done');
    }
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
