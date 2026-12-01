// Who Am I? Each category has its cards and the quick yes/no questions anyone can ask, answered by the
// game from each card's tags (a tag = "yes"). Only questions with a clear answer for every card are here,
// so the game's answers are never arguable; anything else, players ask each other.
// Check with: node -e "require('./who-data').check()"
const C = (id, name, emoji, questions, cards) => ({ id, name, emoji, questions: questions.map(([key, text]) => ({ key, text })), cards: cards.map(([name, tags, aka = []]) => ({ name, tags: tags.split(' ').filter(Boolean), aka })) });

const CATEGORIES = [
  C('games', 'Video game characters', '🎮', [
    ['nintendo', 'Are they from a Nintendo series?'], ['sega', 'Are they from a Sega series?'], ['human', 'Are they human?'],
    ['female', 'Are they female?'], ['villain', 'Are they a villain?'], ['animal', 'Are they an animal (or animal-like)?'],
    ['old', 'Did they first appear before 1995?'], ['beard', 'Do they have a mustache or beard?'], ['helmet', 'Do they wear a cap or helmet?'],
    ['gun', 'Do they fight with a gun or blaster?'], ['fighter', 'Are they from Street Fighter, Mortal Kombat or Tekken?'],
    ['red', 'Is red one of their main colors?'], ['blue', 'Is blue one of their main colors?'], ['green', 'Is green one of their main colors?'],
    ['pink', 'Is pink one of their main colors?'], ['orange', 'Is orange one of their main colors?'], ['yellow', 'Is yellow one of their main colors?'],
  ], [
    ['Mario', 'nintendo human old beard helmet red blue'], ['Luigi', 'nintendo human old beard helmet blue green'],
    ['Princess Peach', 'nintendo human female old pink', ['peach']], ['Bowser', 'nintendo villain animal old green'],
    ['Yoshi', 'nintendo animal old green'], ['Donkey Kong', 'nintendo animal old', ['dk']],
    ['Link', 'nintendo human old helmet green'], ['Princess Zelda', 'nintendo human female old', ['zelda']],
    ['Samus Aran', 'nintendo human female old helmet gun red', ['samus']], ['Kirby', 'nintendo old pink'],
    ['Pikachu', 'nintendo animal yellow'], ['Sonic', 'sega animal old blue', ['sonic the hedgehog']],
    ['Tails', 'sega animal old orange'], ['Knuckles', 'sega animal old red'],
    ['Dr. Eggman', 'sega human villain old beard red', ['eggman', 'robotnik', 'dr robotnik']], ['Pac-Man', 'old yellow', ['pacman']],
    ['Master Chief', 'human helmet gun green'], ['Kratos', 'human beard'],
    ['Lara Croft', 'human female gun'], ['Steve', 'human blue', ['minecraft steve']],
    ['Crash Bandicoot', 'animal orange', ['crash']], ['Ryu', 'human fighter old'],
    ['Chun-Li', 'human female fighter old blue', ['chun li']], ['Mega Man', 'old helmet gun blue', ['megaman']],
    ['Cloud Strife', 'human', ['cloud']], ['Spyro', 'animal', ['spyro the dragon']],
  ]),
  C('heroes', 'Superheroes & villains', '🦸', [
    ['marvel', 'Are they from Marvel?'], ['dc', 'Are they from DC?'], ['villain', 'Are they a villain?'], ['female', 'Are they female?'],
    ['cape', 'Do they wear a cape or cloak?'], ['mask', 'Do they wear a mask or helmet?'], ['powers', 'Do they have superpowers?'],
    ['alien', 'Are they from another planet or realm?'], ['red', 'Is red one of their main colors?'], ['blue', 'Is blue one of their main colors?'],
    ['green', 'Is green one of their main colors?'], ['black', 'Is black one of their main colors?'], ['shield', 'Do they carry a shield?'],
  ], [
    ['Spider-Man', 'marvel mask powers red blue', ['spiderman', 'peter parker']], ['Iron Man', 'marvel mask red', ['tony stark', 'ironman']],
    ['Captain America', 'marvel mask powers red blue shield', ['cap', 'steve rogers']], ['Thor', 'marvel cape powers alien red'],
    ['Hulk', 'marvel powers green', ['the hulk', 'bruce banner']], ['Black Widow', 'marvel female black', ['natasha romanoff']],
    ['Black Panther', 'marvel mask powers black', ['tchalla', "t'challa"]], ['Doctor Strange', 'marvel cape powers red blue', ['dr strange']],
    ['Deadpool', 'marvel mask powers red'], ['Thanos', 'marvel villain powers alien'],
    ['Loki', 'marvel villain powers alien green'], ['Captain Marvel', 'marvel female powers red blue', ['carol danvers']],
    ['Scarlet Witch', 'marvel female powers red', ['wanda', 'wanda maximoff']], ['Batman', 'dc cape mask black', ['bruce wayne']],
    ['Superman', 'dc cape powers alien red blue', ['clark kent']], ['Wonder Woman', 'dc female powers red blue shield', ['diana']],
    ['The Flash', 'dc mask powers red', ['flash', 'barry allen']], ['Aquaman', 'dc powers green', ['arthur curry']],
    ['Green Lantern', 'dc mask powers green', ['hal jordan']], ['Joker', 'dc villain green', ['the joker']],
    ['Harley Quinn', 'dc female villain red', ['harley']], ['Lex Luthor', 'dc villain', ['lex']],
    ['Robin', 'dc cape mask red green'],
  ]),
  C('animals', 'Animals', '🐾', [
    ['mammal', 'Is it a mammal?'], ['bird', 'Is it a bird?'], ['fish', 'Is it a fish?'], ['sea', 'Does it live in the sea?'],
    ['flies', 'Can it fly?'], ['pet', 'Is it a common pet?'], ['africa', 'Does it live in the wild in Africa?'],
    ['meat', 'Does it eat meat?'], ['pattern', 'Does it have stripes or spots?'], ['horns', 'Does it have horns, antlers or tusks?'],
    ['farm', 'Is it a farm animal?'], ['bw', 'Is it mostly black and white?'], ['pink', 'Is it pink?'], ['hops', 'Does it get around by hopping?'],
    ['barks', 'Does it bark?'], ['ape', 'Is it an ape or monkey?'], ['trunk', 'Does it have a trunk?'], ['night', 'Is it most active at night?'],
  ], [
    ['Dog', 'mammal pet meat barks', ['puppy']], ['Cat', 'mammal pet meat', ['kitten']], ['Horse', 'mammal farm'], ['Pig', 'mammal farm pink'],
    ['Goat', 'mammal farm horns'], ['Lion', 'mammal africa meat'], ['Tiger', 'mammal meat pattern'], ['Leopard', 'mammal africa meat pattern'],
    ['Elephant', 'mammal africa horns trunk'], ['Giraffe', 'mammal africa pattern horns'], ['Zebra', 'mammal africa pattern bw'],
    ['Gorilla', 'mammal africa ape'], ['Hippo', 'mammal africa', ['hippopotamus']], ['Rhino', 'mammal africa horns', ['rhinoceros']],
    ['Kangaroo', 'mammal hops'], ['Panda', 'mammal bw', ['giant panda']], ['Polar bear', 'mammal meat'], ['Deer', 'mammal horns'],
    ['Rabbit', 'mammal pet hops', ['bunny']], ['Hamster', 'mammal pet night'], ['Eagle', 'bird flies meat'], ['Owl', 'bird flies meat night'],
    ['Parrot', 'bird flies pet'], ['Flamingo', 'bird flies pink'], ['Shark', 'fish sea meat'], ['Dolphin', 'mammal sea meat'],
    ['Octopus', 'sea meat'], ['Goldfish', 'fish pet'], ['Frog', 'meat hops'],
  ]),
  C('countries', 'Countries', '🌍', [
    ['europe', 'Is it in Europe?'], ['asia', 'Is it in Asia?'], ['africa', 'Is it in Africa?'], ['americas', 'Is it in North or South America?'],
    ['island', 'Is it an island country?'], ['landlocked', 'Is it landlocked (no coast)?'], ['english', 'Is English an official language?'],
    ['big', 'Does it have over 100 million people?'], ['red', 'Is there red on its flag?'], ['star', 'Is there a star on its flag?'],
    ['monarchy', 'Does it have a king, queen or emperor?'], ['blueflag', 'Is there blue on its flag?'], ['greenflag', 'Is there green on its flag?'],
    ['huge', 'Is it bigger than India by land area?'],
  ], [
    ['United States', 'americas english big red star blueflag huge', ['usa', 'us', 'america', 'united states of america']], ['Canada', 'americas english red monarchy huge'],
    ['Mexico', 'americas big red greenflag'], ['Brazil', 'americas big star blueflag greenflag huge'], ['Argentina', 'americas blueflag'], ['Cuba', 'americas island red star blueflag'],
    ['Jamaica', 'americas island english monarchy greenflag'], ['Bolivia', 'americas landlocked red greenflag'],
    ['United Kingdom', 'europe island english red monarchy blueflag', ['uk', 'britain', 'great britain', 'england']], ['Ireland', 'europe island english greenflag'],
    ['France', 'europe red blueflag'], ['Germany', 'europe red'], ['Italy', 'europe red greenflag'], ['Spain', 'europe red monarchy'],
    ['Switzerland', 'europe landlocked red'], ['Sweden', 'europe monarchy blueflag'], ['Greece', 'europe blueflag'],
    ['China', 'asia big red star huge'], ['Japan', 'asia island big red monarchy'], ['India', 'asia english big greenflag'], ['South Korea', 'asia red blueflag', ['korea']],
    ['Philippines', 'asia island english big red star blueflag'], ['Mongolia', 'asia landlocked red blueflag'], ['Saudi Arabia', 'asia monarchy greenflag'],
    ['Egypt', 'africa big red'], ['Nigeria', 'africa english big greenflag'], ['South Africa', 'africa english red blueflag greenflag'], ['Ethiopia', 'africa landlocked big red star blueflag greenflag'],
    ['Australia', 'island english red star monarchy blueflag huge'], ['New Zealand', 'island english red star monarchy blueflag', ['nz']],
  ]),
  C('food', 'Food', '🍔', [
    ['sweet', 'Is it sweet?'], ['fruit', 'Is it a fruit?'], ['veg', 'Is it a vegetable?'], ['meat', 'Does it usually have meat or fish in it?'],
    ['hot', 'Is it usually eaten hot?'], ['cheese', 'Does it usually have cheese?'], ['fried', 'Is it fried?'], ['hands', 'Do you usually eat it with your hands?'],
    ['breakfast', 'Is it a breakfast food?'], ['italian', 'Is it Italian?'], ['mexican', 'Is it Mexican?'], ['bun', 'Does it come in a bun?'],
    ['baked', 'Is it baked in an oven?'], ['frozen', 'Is it frozen?'], ['red', 'Is it red?'], ['green', 'Is it green?'], ['sausage', 'Is there a sausage in it?'],
  ], [
    ['Pizza', 'hot cheese hands italian baked'], ['Burger', 'meat hot hands bun', ['hamburger', 'cheeseburger']], ['Hot dog', 'meat hot hands bun sausage', ['hotdog']],
    ['Taco', 'meat hot hands mexican', ['tacos']], ['Sushi', 'meat'], ['Spaghetti', 'hot italian', ['pasta']],
    ['Mac and cheese', 'hot cheese baked', ['mac n cheese', 'macaroni and cheese']], ['Grilled cheese', 'hot cheese hands', ['grilled cheese sandwich']],
    ['Pancakes', 'sweet hot breakfast', ['pancake']], ['Bacon', 'meat hot fried breakfast'], ['Eggs', 'hot breakfast', ['egg', 'scrambled eggs']],
    ['Donut', 'sweet fried hands', ['doughnut', 'donuts']], ['Ice cream', 'sweet frozen'], ['Chocolate cake', 'sweet baked', ['cake']],
    ['French fries', 'hot fried hands', ['fries', 'chips']], ['Fried chicken', 'meat hot fried hands', ['chicken']],
    ['Strawberry', 'sweet fruit hands red', ['strawberries']], ['Banana', 'sweet fruit hands'], ['Watermelon', 'sweet fruit red'],
    ['Broccoli', 'veg green'], ['Carrot', 'veg', ['carrots']],
  ]),
  C('music', 'Music stars', '🎤', [
    ['rapper', 'Are they a rapper?'], ['female', 'Are they female?'], ['american', 'Are they American?'], ['british', 'Are they British?'],
    ['canadian', 'Are they Canadian?'], ['young', 'Were they born in 1990 or later?'], ['older', 'Were they born before 1980?'],
    ['spanish', 'Do they mostly sing in Spanish?'], ['disney', 'Did they act on Disney Channel?'], ['nick', 'Did they act on Nickelodeon?'],
    ['newest', 'Were they born in 2000 or later?'], ['superbowl', 'Have they headlined a Super Bowl halftime show?'], ['band', 'Were they in a band or group first?'],
    ['nyc', 'Are they from New York?'], ['california', 'Are they from California?'], ['country', 'Did they start out in country music?'],
  ], [
    ['Taylor Swift', 'female american country', ['taylor']], ['Beyoncé', 'female american superbowl band', ['beyonce']], ['Rihanna', 'female superbowl'],
    ['Drake', 'rapper canadian'], ['Kanye West', 'rapper american older', ['kanye', 'ye']], ['Eminem', 'rapper american older superbowl'],
    ['Kendrick Lamar', 'rapper american superbowl california', ['kendrick']], ['Nicki Minaj', 'rapper female american nyc', ['nicki']], ['Cardi B', 'rapper female american young nyc'],
    ['Travis Scott', 'rapper american young'], ['Snoop Dogg', 'rapper american older superbowl california', ['snoop']], ['Jay-Z', 'rapper american older nyc', ['jay z', 'jayz']],
    ['Ariana Grande', 'female american young nick', ['ariana']], ['Billie Eilish', 'female american young newest california', ['billie']],
    ['Olivia Rodrigo', 'female american young disney newest', ['olivia']], ['Sabrina Carpenter', 'female american young disney', ['sabrina']],
    ['SZA', 'female american'], ['Lady Gaga', 'female american superbowl nyc', ['gaga']], ['Bruno Mars', 'american superbowl', ['bruno']],
    ['Ed Sheeran', 'british young', ['ed']], ['Adele', 'female british'], ['Harry Styles', 'british young band', ['harry']],
    ['Dua Lipa', 'female british young', ['dua']], ['Justin Bieber', 'canadian young', ['bieber', 'justin']],
    ['The Weeknd', 'canadian young superbowl', ['weeknd', 'the weekend']], ['Bad Bunny', 'young spanish superbowl'],
  ]),
];

// Every card in a category must differ from every other on at least one question, or nobody could tell them apart
function check() {
  let ok = true;
  for (const c of CATEGORIES) {
    const keys = new Set(c.questions.map(q => q.key));
    const seen = new Map();
    for (const card of c.cards) {
      for (const t of card.tags) if (!keys.has(t)) { console.log(`${c.id}: ${card.name} has unknown tag ${t}`); ok = false; }
      const sig = c.questions.map(q => card.tags.includes(q.key) ? 1 : 0).join('');
      if (seen.has(sig)) { console.log(`${c.id}: ${card.name} and ${seen.get(sig)} answer every question the same`); ok = false; }
      seen.set(sig, card.name);
    }
    console.log(`${c.id}: ${c.cards.length} cards, ${c.questions.length} questions`);
  }
  return ok;
}

module.exports = { CATEGORIES, check };
