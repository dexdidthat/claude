// The Genie (daily): think of someone, the genie asks yes/no questions and guesses who.
// Each character is a name and the tags that are TRUE for them; anything not listed counts as "no".
// The genie's maths forgives the odd wrong answer (or wrong tag), so a tag only needs to be what
// most people would say. Group lists add their shared tags to every name in them.
// Check with: node -e "require('./genie-data').check()"

const QUESTIONS = [
  ['real', 'Is your character a real person?'],
  ['female', 'Is your character female?'],
  ['human', 'Is your character human?'],
  ['animal', 'Is your character an animal (or animal-like)?'],
  ['robot', 'Is your character a robot or machine?'],
  ['cat', 'Is your character a cat?'],
  ['dog', 'Is your character a dog?'],
  ['mouse', 'Is your character a mouse?'],
  ['game', 'Is your character from a video game?'],
  ['anime', 'Is your character from anime or manga?'],
  ['cartoon', 'Is your character from a cartoon or animated movie?'],
  ['comic', 'Did your character start in comic books or comic strips?'],
  ['book', 'Did your character start in a book?'],
  ['movie', 'Is your character known from live-action movies?'],
  ['tv', 'Is your character known from a live-action TV show?'],
  ['disney', 'Is your character from a Disney or Pixar movie?'],
  ['marvel', 'Is your character from Marvel?'],
  ['dc', 'Is your character from DC (Batman, Superman…)?'],
  ['nintendo', 'Is your character from a Nintendo game?'],
  ['pokemon', 'Is your character from Pokémon?'],
  ['starwars', 'Is your character from Star Wars?'],
  ['villain', 'Is your character a villain?'],
  ['powers', 'Does your character have superpowers or magic?'],
  ['flies', 'Can your character fly?'],
  ['royalty', 'Is your character royalty (a king, queen, prince or princess)?'],
  ['kid', 'Is your character a child?'],
  ['old', 'Is your character old?'],
  ['beard', 'Does your character have a beard or mustache?'],
  ['bald', 'Is your character bald?'],
  ['blonde', 'Does your character have blonde hair?'],
  ['hat', 'Does your character usually wear a hat, helmet or crown?'],
  ['glasses', 'Does your character wear glasses?'],
  ['mask', 'Does your character wear a mask?'],
  ['cape', 'Does your character wear a cape?'],
  ['weapon', 'Does your character carry a weapon?'],
  ['space', 'Is your character from outer space (or another planet)?'],
  ['sea', 'Does your character live in or around the sea?'],
  ['big', 'Is your character huge?'],
  ['tail', 'Does your character have a tail?'],
  ['toy', 'Is your character a toy, a doll or a puppet?'],
  ['vehicle', 'Is your character a vehicle?'],
  ['school', 'Does your character go to school?'],
  ['fighter', 'Is your character known for fighting (boxing, martial arts, wrestling)?'],
  ['sport', 'Is your character famous for a sport?'],
  ['ball', 'Does your character play basketball or soccer?'],
  ['ballsport', "Does your character's sport use a ball?"],
  ['team', 'Does your character play a team sport?'],
  ['music', 'Is your character famous for music?'],
  ['rapper', 'Is your character a rapper?'],
  ['band', 'Was your character in a band?'],
  ['country', 'Did your character start in country music?'],
  ['outfits', 'Is your character known for wild outfits?'],
  ['actor', 'Is your character famous mainly as an actor?'],
  ['leader', 'Is your character a politician or a ruler?'],
  ['business', 'Did your character start a big company?'],
  ['science', 'Is your character a scientist or inventor?'],
  ['artist', 'Is your character a painter or a writer?'],
  ['internet', 'Did your character get famous on the internet?'],
  ['dead', 'Is your character a real person who has died?'],
  ['old80s', 'Did your character get famous before 1990?'],
  ['old50s', 'Did your character get famous before 1950?'],
  ['american', 'Is your character American?'],
  ['british', 'Is your character British?'],
  ['red', 'Is red one of your character\'s main colors?'],
  ['blue', 'Is blue one of your character\'s main colors?'],
  ['green', 'Is green one of your character\'s main colors?'],
  ['yellow', 'Is yellow one of your character\'s main colors?'],
  ['pink', 'Is pink one of your character\'s main colors?'],
  ['purple', 'Is purple one of your character\'s main colors?'],
  ['orange', 'Is orange one of your character\'s main colors?'],
  ['black', 'Is black one of your character\'s main colors?'],
  ['white', 'Is white one of your character\'s main colors?'],
].map(([key, text]) => ({ key, text }));

const CHARACTERS = [];
// group(shared tags, [[name, tags, also known as…], …])
function group(base, list) {
  for (const [name, tags, aka = []] of list) {
    const t = new Set((base + ' ' + tags).split(' ').filter(Boolean));
    if (t.has('real')) t.add('human');
    if (t.has('dead')) t.add('real');
    if (t.has('old50s')) t.add('old80s');
    if (t.has('pokemon')) t.add('nintendo');
    if (t.has('rapper')) t.add('music');
    if (t.has('band')) t.add('music');
    if (t.has('ball')) { t.add('sport'); t.add('ballsport'); t.add('team'); }
    CHARACTERS.push({ name, tags: [...t], aka });
  }
}

// ---------- video games ----------
group('game', [
  ['Mario', 'nintendo human beard hat red blue old80s', ['super mario']],
  ['Luigi', 'nintendo human beard hat green blue old80s'],
  ['Princess Peach', 'nintendo human female royalty hat pink blonde old80s', ['peach']],
  ['Bowser', 'nintendo animal villain big tail royalty green orange old80s', ['king koopa']],
  ['Yoshi', 'nintendo animal tail green white'],
  ['Donkey Kong', 'nintendo animal big old80s', ['dk']],
  ['Wario', 'nintendo human villain beard hat yellow purple'],
  ['Toad', 'nintendo hat red white', ['toad mario']],
  ['Link', 'nintendo human hat weapon green old80s', ['zelda link']],
  ['Princess Zelda', 'nintendo human female royalty powers blonde old80s', ['zelda']],
  ['Ganondorf', 'nintendo human villain powers beard weapon black', ['ganon']],
  ['Kirby', 'nintendo flies powers pink'],
  ['Samus Aran', 'nintendo human female hat weapon space orange red old80s', ['samus']],
  ['Pikachu', 'pokemon anime animal powers tail yellow'],
  ['Charizard', 'pokemon anime animal powers flies tail orange'],
  ['Jigglypuff', 'pokemon anime animal pink'],
  ['Mewtwo', 'pokemon anime animal powers flies tail villain purple white'],
  ['Eevee', 'pokemon anime animal tail'],
  ['Sonic the Hedgehog', 'animal blue', ['sonic']],
  ['Tails', 'animal flies tail orange', ['miles prower']],
  ['Knuckles', 'animal red fighter'],
  ['Shadow the Hedgehog', 'animal powers black red', ['shadow']],
  ['Dr. Eggman', 'human villain beard glasses red', ['eggman', 'robotnik', 'dr robotnik']],
  ['Pac-Man', 'yellow old80s', ['pacman']],
  ['Master Chief', 'human hat mask weapon space green', ['halo']],
  ['Kratos', 'human bald beard weapon powers white red', ['god of war']],
  ['Lara Croft', 'human female weapon british', ['tomb raider']],
  ['Steve', 'human blue', ['minecraft steve']],
  ['Creeper', 'villain green', ['minecraft creeper']],
  ['Crash Bandicoot', 'animal orange', ['crash']],
  ['Spyro', 'animal flies tail purple', ['spyro the dragon']],
  ['Mega Man', 'robot hat weapon blue old80s', ['megaman']],
  ['Cloud Strife', 'human weapon blonde', ['cloud']],
  ['Ryu', 'human fighter white', ['street fighter ryu']],
  ['Chun-Li', 'human female fighter blue', ['chun li']],
  ['Scorpion', 'human mask fighter powers weapon yellow', ['mortal kombat scorpion']],
  ['Geralt of Rivia', 'human weapon powers', ['geralt', 'the witcher']],
  ['Among Us Crewmate', 'space red', ['among us', 'crewmate', 'impostor']],
  ['Sans', 'villain white blue', ['undertale sans']],
  ['Solid Snake', 'human weapon', ['snake', 'metal gear']],
  ['GLaDOS', 'robot villain female white', ['portal']],
  ['Sackboy', 'toy'],
]);

// ---------- cartoons & animation ----------
group('cartoon', [
  ['Mickey Mouse', 'disney mouse animal tail black red old50s', ['mickey']],
  ['Minnie Mouse', 'disney mouse animal female tail black red pink old50s', ['minnie']],
  ['Donald Duck', 'disney animal hat blue white old50s', ['donald']],
  ['Goofy', 'disney dog animal hat old50s'],
  ['Bugs Bunny', 'animal white old50s', ['bugs']],
  ['Daffy Duck', 'animal black old50s', ['daffy']],
  ['Tweety', 'animal flies yellow old50s', ['tweety bird', 'tweety pie']],
  ['Scooby-Doo', 'dog animal tail old80s', ['scooby', 'scooby doo']],
  ['Shaggy', 'human beard green old80s', ['shaggy rogers']],
  ['SpongeBob SquarePants', 'sea yellow', ['spongebob']],
  ['Patrick Star', 'sea pink', ['patrick']],
  ['Squidward', 'sea animal', ['squidward tentacles']],
  ['Homer Simpson', 'human bald beard american white old80s', ['homer']],
  ['Bart Simpson', 'human kid school american red', ['bart']],
  ['Marge Simpson', 'human female blue american green', ['marge']],
  ['Lisa Simpson', 'human female kid school american red', ['lisa']],
  ['Peter Griffin', 'human glasses american white green', ['peter griffin family guy']],
  ['Stewie Griffin', 'human kid villain british', ['stewie']],
  ['Rick Sanchez', 'human old space white blue', ['rick']],
  ['Morty Smith', 'human kid school yellow', ['morty']],
  ['Eric Cartman', 'human kid school hat american red', ['cartman']],
  ['Bender', 'robot space', ['bender rodriguez']],
  ['Shrek', 'big green', []],
  ['Donkey', 'animal', ['donkey shrek']],
  ['Elsa', 'disney human female royalty powers blonde blue', ['frozen elsa']],
  ['Olaf', 'disney white', ['frozen olaf']],
  ['Simba', 'disney animal royalty tail', ['lion king']],
  ['Woody', 'disney toy hat', ['sheriff woody']],
  ['Buzz Lightyear', 'disney toy space flies white green purple', ['buzz']],
  ['Nemo', 'disney animal sea kid orange', ['finding nemo']],
  ['Dory', 'disney animal sea female blue'],
  ['Lightning McQueen', 'disney vehicle red', ['mcqueen', 'cars']],
  ['Stitch', 'disney animal space blue', ['lilo and stitch']],
  ['Moana', 'disney human female sea royalty'],
  ['Ariel', 'disney female sea royalty powers red green', ['little mermaid']],
  ['Cinderella', 'disney human female royalty blonde blue old50s'],
  ['Winnie the Pooh', 'disney book animal yellow red old50s british', ['pooh', 'pooh bear']],
  ['Garfield', 'comic cat animal tail orange old80s'],
  ['Snoopy', 'comic dog animal white black old50s'],
  ['Charlie Brown', 'comic human kid school yellow old50s'],
  ['Tom', 'cat animal tail old50s', ['tom cat', 'tom and jerry']],
  ['Jerry', 'mouse animal tail old50s', ['jerry mouse']],
  ['Peppa Pig', 'animal female kid pink red british', ['peppa']],
  ['Bluey', 'dog animal female kid tail blue'],
  ['Dora the Explorer', 'human female kid', ['dora']],
  ['Popeye', 'human sea hat old50s', ['popeye the sailor']],
  ['Fred Flintstone', 'human old80s orange', ['fred']],
  ['Optimus Prime', 'robot vehicle space red blue old80s', ['optimus']],
  ['Papa Smurf', 'beard hat old red blue old80s', ['smurf']],
  ['The Grinch', 'book villain green old50s', ['grinch']],
  ['Kermit the Frog', 'animal toy tv green old80s', ['kermit']],
  ['Elmo', 'toy tv kid red old80s'],
  ['Cookie Monster', 'toy tv blue old80s'],
  ['Hello Kitty', 'cat animal female white pink red old80s'],
]);
group('anime', [
  ['Goku', 'human powers flies fighter orange blue', ['son goku', 'dragon ball']],
  ['Naruto', 'human powers fighter blonde orange', ['naruto uzumaki']],
  ['Monkey D. Luffy', 'human powers sea hat red', ['luffy', 'one piece']],
  ['Sailor Moon', 'human female powers blonde', ['usagi']],
  ['Totoro', 'animal big', ['my neighbor totoro']],
  ['Ash Ketchum', 'pokemon human kid hat red blue', ['ash']],
  ['Light Yagami', 'human villain school', ['light', 'death note']],
  ['Eren Yeager', 'human powers fighter', ['eren', 'attack on titan']],
]);

// ---------- comics: heroes & villains ----------
group('comic powers movie', [
  ['Spider-Man', 'marvel human mask red blue old80s', ['spiderman', 'peter parker']],
  ['Iron Man', 'marvel human flies beard red yellow old80s', ['tony stark']],
  ['Captain America', 'marvel human weapon blue red old50s', ['steve rogers', 'cap']],
  ['Thor', 'marvel weapon cape royalty space beard blonde flies red', ['thor odinson']],
  ['Hulk', 'marvel human big green purple', ['the hulk', 'bruce banner', 'incredible hulk']],
  ['Black Panther', 'marvel human mask royalty black', ["t'challa", 'tchalla']],
  ['Wolverine', 'marvel human weapon yellow blue', ['logan']],
  ['Deadpool', 'marvel human mask weapon red black'],
  ['Thanos', 'marvel villain big space purple'],
  ['Loki', 'marvel villain royalty space green'],
  ['Black Widow', 'marvel human female weapon black', ['natasha romanoff']],
  ['Groot', 'marvel space', ['i am groot']],
  ['Doctor Strange', 'marvel human cape beard red blue', ['dr strange', 'stephen strange']],
  ['Venom', 'marvel villain black white'],
  ['Batman', 'dc human mask cape black old50s', ['bruce wayne']],
  ['Superman', 'dc flies cape space red blue old50s', ['clark kent']],
  ['Wonder Woman', 'dc female royalty weapon red blue old50s', ['diana']],
  ['The Joker', 'dc human villain green purple old50s', ['joker']],
  ['Harley Quinn', 'dc human female villain weapon blonde red black', ['harley']],
  ['The Flash', 'dc human mask red yellow old50s', ['flash', 'barry allen']],
  ['Aquaman', 'dc royalty sea beard orange green', ['arthur curry']],
  ['Catwoman', 'dc human female villain mask black old50s', ['selina kyle']],
  ['Green Lantern', 'dc human mask flies space green black', ['hal jordan']],
  ['Robin', 'dc human kid mask cape red green yellow old50s'],
]);

// ---------- books, movies & TV ----------
group('book movie', [
  ['Harry Potter', 'human kid school powers glasses british', ['harry']],
  ['Hermione Granger', 'human female kid school powers british', ['hermione']],
  ['Lord Voldemort', 'villain powers bald british', ['voldemort', 'he who must not be named']],
  ['Albus Dumbledore', 'human powers beard old british', ['dumbledore']],
  ['Gandalf', 'human powers beard old hat weapon', ['gandalf the grey', 'gandalf the white']],
  ['Frodo Baggins', 'weapon', ['frodo']],
  ['Gollum', 'villain', ['smeagol']],
  ['Sherlock Holmes', 'human hat british old50s', ['sherlock']],
  ['Dracula', 'villain powers flies cape old50s', ['count dracula']],
  ["Frankenstein's monster", 'big green old50s', ['frankenstein']],
  ['Willy Wonka', 'human hat purple', ['wonka']],
  ['James Bond', 'human weapon british old80s', ['bond', '007']],
  ['Katniss Everdeen', 'human female weapon', ['katniss', 'hunger games']],
]);
group('movie', [
  ['Darth Vader', 'starwars human villain mask cape weapon powers space black old80s', ['vader', 'anakin skywalker']],
  ['Luke Skywalker', 'starwars human weapon powers space old80s', ['luke']],
  ['Yoda', 'starwars powers space old green old80s'],
  ['Princess Leia', 'starwars human female royalty space weapon white old80s', ['leia']],
  ['Chewbacca', 'starwars animal space weapon big old80s', ['chewie']],
  ['R2-D2', 'starwars robot space blue white old80s', ['r2d2', 'r2']],
  ['Grogu', 'starwars tv kid powers space green', ['baby yoda']],
  ['Indiana Jones', 'human hat weapon american old80s', ['indy']],
  ['Captain Jack Sparrow', 'human sea hat weapon beard', ['jack sparrow']],
  ['The Terminator', 'robot weapon villain old80s', ['terminator', 't-800']],
  ['Forrest Gump', 'human american sport'],
  ['Rocky Balboa', 'human american fighter sport old80s', ['rocky']],
  ['E.T.', 'space old80s', ['et', 'e.t. the extra-terrestrial']],
  ['King Kong', 'animal big old50s', ['kong']],
  ['Godzilla', 'animal big villain tail green old50s'],
  ['Hannibal Lecter', 'human villain old80s', ['hannibal']],
  ['Barbie', 'toy human female pink blonde old80s'],
  ['Santa Claus', 'human beard hat old flies red white old50s', ['santa', 'father christmas']],
  ['Ronald McDonald', 'human red yellow old80s', ['ronald']],
]);
group('tv', [
  ['Mr. Bean', 'human british', ['mr bean']],
  ['Walter White', 'human villain bald glasses beard american', ['heisenberg']],
  ['Eleven', 'human female kid powers school', ['stranger things']],
  ['Michael Scott', 'human american', ['the office']],
  ['Wednesday Addams', 'human female kid school black', ['wednesday']],
  ['Jon Snow', 'human weapon beard', ['game of thrones']],
]);

// ---------- real people ----------
group('real music', [
  ['Taylor Swift', 'country female american blonde', ['taylor']],
  ['Beyoncé', 'band female american', ['beyonce']],
  ['Rihanna', 'female'],
  ['Lady Gaga', 'outfits female american blonde'],
  ['Ariana Grande', 'tv female american'],
  ['Billie Eilish', 'internet female american'],
  ['Adele', 'female british blonde'],
  ['Madonna', 'female american blonde old80s'],
  ['Dolly Parton', 'country female outfits american blonde old old80s'],
  ['Michael Jackson', 'dead american old80s', ['mj']],
  ['Elvis Presley', 'dead american old50s', ['elvis']],
  ['Freddie Mercury', 'outfits dead band beard british old80s', ['freddie']],
  ['John Lennon', 'dead band glasses british old80s', ['lennon']],
  ['Bob Marley', 'dead beard old80s'],
  ['Elton John', 'outfits glasses british old old80s'],
  ['Ed Sheeran', 'british beard'],
  ['Justin Bieber', '', ['bieber']],
  ['Harry Styles', 'band british'],
  ['Bad Bunny', 'beard'],
  ['Drake', 'rapper beard'],
  ['Eminem', 'rapper american blonde', ['slim shady', 'marshall mathers']],
  ['Snoop Dogg', 'rapper american beard', ['snoop']],
  ['Kanye West', 'business rapper american beard', ['kanye', 'ye']],
  ['Wolfgang Amadeus Mozart', 'dead old50s', ['mozart']],
  ['Ludwig van Beethoven', 'dead old old50s', ['beethoven']],
]);
group('real sport', [
  ['Michael Jordan', 'ball bald american old80s', ['jordan', 'mj']],
  ['LeBron James', 'ball beard american', ['lebron']],
  ['Shaquille O\'Neal', 'ball bald big american', ['shaq']],
  ['Cristiano Ronaldo', 'ball', ['ronaldo', 'cr7']],
  ['Lionel Messi', 'ball beard', ['messi']],
  ['Pelé', 'ball dead old80s', ['pele']],
  ['Serena Williams', 'ballsport female american', ['serena']],
  ['Simone Biles', 'female american'],
  ['Usain Bolt', '', ['bolt']],
  ['Tom Brady', 'ballsport team american'],
  ['Tiger Woods', 'ballsport american'],
  ['Muhammad Ali', 'fighter dead american old80s', ['ali', 'cassius clay']],
  ['Mike Tyson', 'fighter bald american old80s', ['tyson']],
]);
group('real actor', [
  ['Dwayne Johnson', 'bald big fighter american', ['the rock', 'dwayne the rock johnson']],
  ['Tom Cruise', 'american old80s'],
  ['Will Smith', 'american music old80s'],
  ['Leonardo DiCaprio', 'american', ['leo', 'dicaprio']],
  ['Keanu Reeves', 'beard', ['keanu']],
  ['Tom Hanks', 'american old old80s'],
  ['Morgan Freeman', 'american old beard old80s'],
  ['Jackie Chan', 'fighter old80s'],
  ['Arnold Schwarzenegger', 'big leader old80s', ['arnold', 'schwarzenegger']],
  ['Zendaya', 'female american'],
  ['Marilyn Monroe', 'female dead blonde american old50s', ['marilyn']],
  ['Charlie Chaplin', 'dead beard hat british old50s', ['chaplin']],
]);
group('real', [
  ['Albert Einstein', 'dead science beard old old50s', ['einstein']],
  ['Isaac Newton', 'dead science british old50s', ['newton']],
  ['Marie Curie', 'female dead science old50s', ['curie']],
  ['Thomas Edison', 'dead science business american old50s', ['edison']],
  ['Leonardo da Vinci', 'dead artist science beard old old50s', ['da vinci', 'leonardo']],
  ['Vincent van Gogh', 'dead artist beard old50s', ['van gogh']],
  ['Pablo Picasso', 'dead artist bald old old50s', ['picasso']],
  ['Frida Kahlo', 'female dead artist old50s', ['frida']],
  ['William Shakespeare', 'dead artist beard british old50s', ['shakespeare']],
  ['Abraham Lincoln', 'dead leader beard hat american old50s', ['lincoln', 'abe lincoln']],
  ['George Washington', 'dead leader american old50s', ['washington']],
  ['Napoleon Bonaparte', 'dead leader royalty hat old50s', ['napoleon']],
  ['Cleopatra', 'female dead leader royalty old50s'],
  ['Julius Caesar', 'dead leader old50s', ['caesar']],
  ['Queen Elizabeth II', 'female dead leader royalty hat old british old50s', ['the queen', 'elizabeth', 'queen elizabeth']],
  ['Mahatma Gandhi', 'dead leader bald glasses old old50s', ['gandhi']],
  ['Martin Luther King Jr.', 'dead leader american old80s', ['mlk', 'martin luther king']],
  ['Barack Obama', 'leader american', ['obama']],
  ['Donald Trump', 'leader business old blonde american old80s', ['trump']],
  ['Neil Armstrong', 'dead science space american old80s', ['armstrong']],
  ['Elon Musk', 'business science space', ['musk', 'elon']],
  ['Bill Gates', 'business glasses american old80s', ['gates']],
  ['Steve Jobs', 'dead business glasses beard american old80s', ['jobs']],
  ['Mark Zuckerberg', 'business american', ['zuckerberg', 'zuck']],
  ['MrBeast', 'internet beard american', ['mr beast', 'jimmy donaldson']],
  ['PewDiePie', 'internet beard', ['pewdiepie', 'felix']],
]);

// ---------- the genie's mind ----------
// Every character has a weight; each answer multiplies it by how likely that answer is for them.
// A wrong answer (or a tag we got wrong) costs a lot but never rules anyone out completely.
const ANSWERS = ['yes', 'prob', 'idk', 'probnot', 'no'];
const LIK = { yes: [0.80, 0.04], prob: [0.12, 0.06], idk: [0.05, 0.10], probnot: [0.02, 0.18], no: [0.01, 0.62] }; // [if true, if false]
const QBY = Object.fromEntries(QUESTIONS.map(q => [q.key, q]));
const TAGS = CHARACTERS.map(c => new Set(c.tags));
function weights(answers, rejected = []) {
  const lw = CHARACTERS.map((c, i) => {
    if (rejected.includes(c.name)) return -Infinity;
    let l = 0;
    for (const [key, a] of answers) { const L = LIK[a]; if (L) l += Math.log(L[TAGS[i].has(key) ? 0 : 1]); }
    return l;
  });
  const m = Math.max(...lw);
  const w = lw.map(l => (l === -Infinity ? 0 : Math.exp(l - m)));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  return w.map(x => x / sum);
}
const entropy = w => { let h = 0; for (const x of w) if (x > 1e-12) h -= x * Math.log(x); return h; };
function bestQuestion(w, asked) {
  let best = null, bestH = Infinity;
  for (const q of QUESTIONS) {
    if (asked.includes(q.key)) continue;
    let h = 0, pYes = 0;
    for (const a of ANSWERS) {
      const L = LIK[a], post = w.map((x, i) => x * L[TAGS[i].has(q.key) ? 0 : 1]);
      const pa = post.reduce((s2, x) => s2 + x, 0);
      if (a === 'yes') pYes = pa;
      if (pa > 0) h += pa * entropy(post.map(x => x / pa));
    }
    if (pYes < 0.045 || pYes > 0.955) h += 0.5; // a question nobody's likely to say yes (or no) to tells us little
    if (h < bestH - 1e-9) { bestH = h; best = q; }
  }
  return best;
}
// What the genie does next: { ask: question } or { guess: name, confidence } or { stumped: true }
function think(answers, rejected = []) {
  const w = weights(answers, rejected), n = answers.length;
  let top = 0; w.forEach((x, i) => { if (x > w[top]) top = i; });
  const conf = w[top];
  if (rejected.length >= 3 || n >= 40 || conf === 0) return { stumped: true, confidence: conf };
  const q = bestQuestion(w, answers.map(a => a[0]));
  if (!q || conf >= 0.9 || (n >= 12 && conf >= 0.6) || (n >= 22 && conf >= 0.3) || n >= 32) return { guess: CHARACTERS[top].name, confidence: conf };
  return { ask: q, confidence: conf };
}
const normalizeName = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function findCharacter(text) {
  const n = normalizeName(text);
  if (!n) return null;
  return CHARACTERS.find(c => normalizeName(c.name) === n || c.aka.some(a => normalizeName(a) === n)) || null;
}

function check() {
  const keys = new Set(QUESTIONS.map(q => q.key)), seen = new Set();
  for (const c of CHARACTERS) {
    for (const t of c.tags) if (!keys.has(t)) console.log('unknown tag', t, 'on', c.name);
    if (seen.has(c.name)) console.log('twice:', c.name);
    seen.add(c.name);
  }
  // Pairs the questions can't tell apart
  const sig = new Map();
  for (const c of CHARACTERS) { const s = QUESTIONS.map(q => c.tags.includes(q.key) ? 1 : 0).join(''); if (sig.has(s)) console.log('same answers:', sig.get(s), '/', c.name); else sig.set(s, c.name); }
  console.log(CHARACTERS.length, 'characters,', QUESTIONS.length, 'questions');
}

module.exports = { QUESTIONS, CHARACTERS, ANSWERS, QBY, think, weights, findCharacter, check };
