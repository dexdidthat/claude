// Famous people for Face Mash. `wiki` is the exact English Wikipedia page title; their lead photo
// (freely licensed, from Wikimedia Commons) is what gets blended. `aliases` are other answers that count.
// Every week the list is reshuffled into new pairs, so the mashes change every Monday.
const p = (name, wiki, aliases = []) => ({ name, wiki: wiki || name.replace(/ /g, '_'), aliases });

module.exports = [
  // Music
  p('Taylor Swift'), p('Beyoncé', null, ['beyonce']), p('Drake', 'Drake_(musician)'), p('Rihanna'),
  p('Ed Sheeran'), p('Ariana Grande'), p('Bruno Mars'), p('Lady Gaga', null, ['gaga']),
  p('Snoop Dogg', null, ['snoop']), p('Billie Eilish'), p('Post Malone'), p('Dolly Parton'),
  p('Elton John'), p('Harry Styles'), p('Dua Lipa'), p('Bad Bunny'), p('Shakira'),
  p('Justin Bieber', null, ['bieber']), p('Kendrick Lamar', null, ['kendrick']), p('Olivia Rodrigo'),
  p('Paul McCartney', null, ['mccartney']), p('Mick Jagger', null, ['jagger']), p('Cher'),
  // Film and TV
  p('Dwayne Johnson', null, ['the rock', 'rock']), p('Tom Hanks'), p('Keanu Reeves'), p('Zendaya'),
  p('Will Smith'), p('Morgan Freeman'), p('Leonardo DiCaprio', null, ['dicaprio', 'leo dicaprio']),
  p('Jennifer Lopez', null, ['j lo', 'jlo', 'jennifer lopez']), p('Ryan Reynolds'), p('Margot Robbie'),
  p('Tom Cruise'), p('Oprah Winfrey', null, ['oprah']), p('Samuel L. Jackson', null, ['samuel jackson', 'sam jackson']),
  p('Jennifer Aniston'), p('Brad Pitt'), p('Scarlett Johansson'), p('Jackie Chan'),
  p('Danny DeVito', null, ['devito']), p('Jack Black'), p('Pedro Pascal'), p('Timothée Chalamet', null, ['timothee chalamet', 'chalamet']),
  p('Jason Momoa', null, ['momoa']), p('Kevin Hart'), p('Gordon Ramsay', null, ['ramsay']),
  p('Danny Trejo', null, ['trejo']), p('Arnold Schwarzenegger', null, ['arnold', 'schwarzenegger']),
  p('Sylvester Stallone', null, ['stallone', 'sly']), p('Nicolas Cage', null, ['nic cage']),
  p('Steve Carell', null, ['carell']), p('Jim Carrey', null, ['carrey']), p('Adam Sandler', null, ['sandler']),
  // Sports
  p('LeBron James', null, ['lebron']), p('Serena Williams', null, ['serena']), p('Lionel Messi', null, ['messi']),
  p('Cristiano Ronaldo', null, ['ronaldo', 'cr7']), p('Usain Bolt'), p('Shaquille O\'Neal', null, ['shaq', 'shaquille oneal']),
  p('Tom Brady'), p('Simone Biles'), p('Stephen Curry', null, ['steph curry', 'curry']), p('Mike Tyson'),
  p('Michael Jordan'), p('Tiger Woods'), p('Travis Kelce', null, ['kelce']), p('Patrick Mahomes', null, ['mahomes']),
  p('Conor McGregor', null, ['mcgregor']), p('John Cena', null, ['cena']),
  // Internet and everything else
  p('MrBeast', null, ['mr beast', 'jimmy donaldson']), p('Kim Kardashian', null, ['kim k']), p('Elon Musk', null, ['musk']),
  p('Martha Stewart'), p('Bill Nye', null, ['bill nye the science guy']), p('Guy Fieri', null, ['fieri']),
];
