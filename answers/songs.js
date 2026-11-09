// Songs for the music game. Each one is found in Apple's iTunes catalog by `term`,
// and `pick` (text that must appear in the artist + track name) makes sure it's the right recording.
// Players guess `answer`; `aliases` are other answers that count.

const wwe = (answer, term, pick, aliases = []) => ({ category: 'wwe', prompt: 'Whose entrance theme is this?', answer, term, pick, aliases });
const pop = (answer, term, pick, aliases = []) => ({ category: 'pop', prompt: 'Who sings this?', answer, term, pick, aliases });
const tv = (answer, term, pick, aliases = []) => ({ category: 'tv', prompt: 'What show is this theme from?', answer, term, pick, aliases });

module.exports = [
  // Wrestlers
  wwe('Big Show', 'crank it up big show', 'crank it up', ['the big show', 'paul wight']),
  wwe('The Undertaker', 'rest in peace undertaker wwe', 'undertaker', ['undertaker', 'taker', 'deadman', 'the deadman']),
  wwe('John Cena', 'the time is now john cena', 'time is now', ['cena']),
  wwe('Stone Cold Steve Austin', 'stone cold steve austin glass shatters', 'stone cold', ['stone cold', 'steve austin', 'austin']),
  wwe('The Rock', 'the rock wwe electrifying', 'rock', ['rock', 'dwayne johnson', 'the people s champ']),
  wwe('Triple H', 'the game triple h motorhead', 'the game', ['hhh', 'triple h', 'hunter hearst helmsley']),
  wwe('Randy Orton', 'voices randy orton rev theory', 'voices', ['orton', 'rko']),
  wwe('Edge', 'metalingus edge', 'metalingus', ['adam copeland']),
  wwe('Rey Mysterio', 'booyaka 619 rey mysterio', '619', ['mysterio', 'rey']),
  wwe('CM Punk', 'cult of personality living colour', 'cult of personality', ['punk', 'cm punk']),
  wwe('Batista', 'i walk alone saliva batista', 'i walk alone', ['dave batista', 'the animal']),
  wwe('Jeff Hardy', 'no more words endeverafter', 'endeverafter', ['hardy', 'jeff hardy']),
  wwe('Kane', 'kane wwe theme burned', 'kane', ['the big red machine', 'big red machine']),
  wwe('Shawn Michaels', 'sexy boy shawn michaels', 'sexy boy', ['hbk', 'michaels', 'heartbreak kid']),
  wwe('Brock Lesnar', 'next big thing brock lesnar', 'next big thing', ['lesnar', 'brock']),
  wwe('Roman Reigns', 'the truth reigns roman reigns', 'truth reigns', ['reigns', 'roman']),
  wwe('Hulk Hogan', 'real american rick derringer', 'real american', ['hogan', 'hulk']),

  // Pop and hip-hop
  pop('The Weeknd', 'blinding lights the weeknd', 'blinding lights', ['weeknd', 'the weekend', 'weekend']),
  pop('Taylor Swift', 'shake it off taylor swift', 'shake it off', ['taylor', 'swift']),
  pop('Billie Eilish', 'bad guy billie eilish', 'bad guy', ['billie']),
  pop('Bruno Mars', 'uptown funk mark ronson bruno mars', 'uptown funk', ['mark ronson', 'bruno']),
  pop('Adele', 'rolling in the deep adele', 'rolling in the deep'),
  pop('OutKast', 'hey ya outkast', 'hey ya', ['out kast', 'andre 3000', 'andre']),
  pop('Beyoncé', 'crazy in love beyonce', 'crazy in love', ['beyonce', 'jay z', 'jay-z']),
  pop('Britney Spears', 'toxic britney spears', 'toxic', ['britney']),
  pop('Michael Jackson', 'billie jean michael jackson', 'billie jean', ['mj', 'jackson']),
  pop('The Killers', 'mr brightside the killers', 'brightside', ['killers']),
  pop('Lil Nas X', 'old town road lil nas x', 'old town road', ['lil nas', 'billy ray cyrus']),
  pop('Shakira', 'hips dont lie shakira', "hips don", ['wyclef jean']),
  pop('Dua Lipa', 'levitating dua lipa', 'levitating', ['dua']),
  pop('Olivia Rodrigo', 'drivers license olivia rodrigo', 'drivers license', ['olivia', 'rodrigo']),
  pop('PSY', 'gangnam style psy', 'gangnam style'),
  pop('Kendrick Lamar', 'humble kendrick lamar', 'humble', ['kendrick', 'k dot']),
  pop('Miley Cyrus', 'flowers miley cyrus', 'flowers', ['miley']),
  pop('Sabrina Carpenter', 'espresso sabrina carpenter', 'espresso', ['sabrina']),
  pop('Drake', "god's plan drake", "god's plan"),
  pop('Pharrell Williams', 'happy pharrell williams', 'happy', ['pharrell']),
  pop('Kelly Clarkson', 'since u been gone kelly clarkson', 'since u been gone', ['kelly']),
  pop('Travis Scott', 'sicko mode travis scott', 'sicko mode', ['travis']),

  // TV themes
  tv('Friends', "i'll be there for you rembrandts", "there for you", ['friends theme']),
  tv('The Fresh Prince of Bel-Air', 'fresh prince of bel air theme', 'fresh prince', ['fresh prince', 'the fresh prince']),
  tv('SpongeBob SquarePants', 'spongebob squarepants theme song', 'spongebob', ['spongebob', 'sponge bob']),
  tv('Game of Thrones', 'game of thrones main title ramin djawadi', 'game of thrones', ['got']),
  tv('Stranger Things', 'stranger things kyle dixon michael stein', 'stranger things'),
  tv('Pokémon', 'pokemon theme jason paige', 'pok', ['pokemon', 'gotta catch em all']),
  tv('The Simpsons', 'the simpsons theme danny elfman', 'danny elfman', ['simpsons']),
  tv('Succession', 'succession main title theme nicholas britell', 'succession'),
];
