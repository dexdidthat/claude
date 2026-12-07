// Builds the one-device practice page (practice/dist): the real game plus three computer players,
// with the server running inside the page. Earworm is left out (a Claude page can't load outside audio).
// Face Mash uses this week's photos, built into the page. Run: node tools/build-practice.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'practice', 'dist');
const PUB = path.join(ROOT, 'public');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  const copy = (from, to = from) => {
    fs.mkdirSync(path.dirname(path.join(OUT, to)), { recursive: true });
    fs.copyFileSync(path.join(PUB, from), path.join(OUT, to));
  };
  for (const f of fs.readdirSync(path.join(PUB, 'js'))) if (f.endsWith('.js')) copy('js/' + f);
  for (const f of fs.readdirSync(path.join(PUB, 'js/shared'))) copy('js/shared/' + f);
  copy('style.css');
  copy('vendor/three.module.min.js');
  // The Spelling Bee pronouncer: all the clips packed into one file (a Claude page holds at most 512 files)
  fs.mkdirSync(path.join(OUT, 'audio'), { recursive: true });
  const pack = {};
  for (const f of fs.readdirSync(path.join(PUB, 'audio/bee'))) if (f.endsWith('.mp3')) pack[f.slice(0, -4)] = fs.readFileSync(path.join(PUB, 'audio/bee', f)).toString('base64');
  fs.writeFileSync(path.join(OUT, 'audio/bee-pack.json'), JSON.stringify(pack));
  fs.mkdirSync(path.join(OUT, 'img/daily'), { recursive: true });
  for (const f of fs.readdirSync(path.join(PUB, 'img/daily'))) if (f.endsWith('.jpg')) copy('img/daily/' + f); // the Daily Games pictures
  for (const f of fs.readdirSync(path.join(PUB, 'img/daily/small'))) copy('img/daily/small/' + f); // and their thumbnails
  // Claude pages can't serve .bin files, so the face detector's weights travel inside a .js file
  // and shim.js hands them out when the detector asks for them.
  const models = {};
  for (const f of fs.readdirSync(path.join(PUB, 'vendor/face-api'))) {
    if (f.endsWith('.bin')) models[f] = fs.readFileSync(path.join(PUB, 'vendor/face-api', f)).toString('base64');
    else if (f === 'LICENSE') copy('vendor/face-api/' + f, 'vendor/face-api/LICENSE.txt');
    else copy('vendor/face-api/' + f);
  }
  fs.writeFileSync(path.join(OUT, 'models.js'), `window.PRACTICE_MODELS = ${JSON.stringify(models)};\n`);
  fs.copyFileSync(path.join(ROOT, 'practice/shim.js'), path.join(OUT, 'shim.js'));
  fs.copyFileSync(path.join(ROOT, 'practice/bots.js'), path.join(OUT, 'bots.js'));

  // This week's Face Mash photos, as data: URIs
  process.env.ANSWERS_WEEK = process.env.ANSWERS_WEEK || '';
  const server = require(path.join(ROOT, 'server.js'));
  const PEOPLE = require(path.join(ROOT, 'people.js'));
  // Face Mash: the ready-made merges. The practice page takes the first 60 (plenty of games) and their faces.
  const merges = JSON.parse(fs.readFileSync(path.join(PUB, 'faces', 'merges.json'), 'utf8')).slice(0, 60);
  for (const m of merges) { copy('faces/merges/' + m.file); for (const p of m.people) if (!fs.existsSync(path.join(OUT, 'faces/people', p.face))) copy('faces/people/' + p.face); }
  const week = server.weekNumber();
  console.log('copied', merges.length, 'face merges');
  // Going Once: the car photos
  for (const f of ['cars.js', 'everyday-cars.js', 'lots.js']) { let list = []; try { list = require(path.join(ROOT, f)); } catch {} for (const c of list) if (fs.existsSync(path.join(PUB, 'cars', c.id + '.jpg'))) copy('cars/' + c.id + '.jpg'); }
  // Server modules, wrapped for the in-page loader. itunes and wiki are swapped for stand-ins.
  const mods = {};
  const wrap = src => `function (module, exports, require, process, setInterval) {\nconst __dirname = '.';\n${src}\n}`;
  for (const name of ['server', 'datasets', 'niche-prompts', 'niche-check', 'passages', 'people', 'songs', 'spelling-words', 'ballpark-questions', 'clout-data', 'cars', 'everyday-cars', 'lots', 'who-data', 'who-verbal', 'genie-data', 'bots-core']) {
    if (fs.existsSync(path.join(ROOT, name + '.js'))) mods[name] = fs.readFileSync(path.join(ROOT, name + '.js'), 'utf8'); // (optional lists may not be built yet)
  }
  mods['public/js/shared/objects'] = fs.readFileSync(path.join(PUB, 'js/shared/objects.js'), 'utf8');
  mods['public/js/shared/looks'] = fs.readFileSync(path.join(PUB, 'js/shared/looks.js'), 'utf8');
  mods['public/js/shared/poker'] = fs.readFileSync(path.join(PUB, 'js/shared/poker.js'), 'utf8');
  mods.itunes = 'module.exports = { find: async () => null, clip: async () => { throw new Error("no music in practice mode"); } };';
  mods.wiki = 'module.exports = { find: async () => null, photo: async () => ({}), ready: () => false, lookupAll: async () => {} };';
  const data = `window.PRACTICE_LINEUP = 'drawline,oddone,niche,ballpark,gavel,clout,typerace,spell,who,pitch,clock,kickoff,slice,faces,poker';
window.PRACTICE_MERGES = ${JSON.stringify(merges)};
window.PRACTICE_MODULES = {
${Object.entries(mods).map(([k, v]) => `  ${JSON.stringify(k)}: ${wrap(v)}`).join(',\n')}
};
`;
  fs.writeFileSync(path.join(OUT, 'practice-data.js'), data.replace('const Looks = require', 'const Looks = require'));
  // The practice page fixes the week so the baked photos always match
  fs.writeFileSync(path.join(OUT, 'practice-data.js'), fs.readFileSync(path.join(OUT, 'practice-data.js'), 'utf8')
    .replace("window.PRACTICE_LINEUP =", `window.PRACTICE_WEEK = ${week};\nwindow.PRACTICE_LINEUP =`));

  // The page: relative paths, the practice scripts, and a few practice-only touches
  let html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8')
    .replace(/(href|src)="\/(?!\/)/g, '$1="');
  html = html.replace('<script src="js/shared/looks.js"></script>',
    '<script src="practice-data.js"></script>\n  <script src="models.js"></script>\n  <script src="shim.js"></script>\n  <script src="js/shared/looks.js"></script>');
  html = html.replace('<script src="js/boot.js"></script>', '<script src="js/boot.js"></script>\n  <script src="bots.js"></script>');
  html = html.replace('</head>', `  <style>
    .splash-or, #codeInput, #joinBtn, #copyLink { display: none !important; }
    .practice-tag { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 50; font-family: 'Patrick Hand', sans-serif;
      font-size: 17px; background: #fff; color: #1d1a2e; border: 2px solid #1d1a2e; border-radius: 999px; padding: 2px 14px; box-shadow: 2px 2px 0 #1d1a2e; }
    body[data-screen="game"] .practice-tag { display: none; }
  </style>
</head>`);
  html = html.replace('<div id="toast"', '<div class="practice-tag">🤖 Practice mode: you vs 3 computer players · Earworm needs the real server</div>\n  <div id="toast"');
  html = html.replace('<button id="createBtn" class="btn host" type="button">Host</button>', '<button id="createBtn" class="btn host" type="button">Play</button>');
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  console.log('built', OUT);
  process.exit(0);
})();
