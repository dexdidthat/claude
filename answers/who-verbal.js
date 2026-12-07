// Who Am I? with friends (played out loud). No quick questions here, so a card is just a name; the
// lists are long and mix the obvious with the "oh, THAT guy" so nobody can just run down the top four.
// "Name|another way to type it|..." — any of them counts as a right guess.
const V = (id, name, emoji, list) => ({ id, name, emoji, verbal: true, questions: [],
  cards: (() => { const seen = new Set(), key = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');
    return list.trim().split(/\s*\n\s*|\s*;\s*/).filter(Boolean).map(s => { const [n, ...aka] = s.split('|').map(t => t.trim()); return { name: n, tags: [], aka }; })
      .filter(c => { const ks = [c.name, ...c.aka].map(key); if (ks.some(k => seen.has(k))) return false; ks.forEach(k => seen.add(k)); return true; }); })() });

const VERBAL = [
  V('vgames', 'Video game characters', '🎮', `
    Mario; Luigi; Princess Peach|peach; Bowser; Yoshi; Wario; Waluigi; Toad; Donkey Kong|dk; Diddy Kong; King Dedede; Kirby; Meta Knight;
    Link; Zelda|princess zelda; Ganondorf|ganon; Samus|samus aran; Fox McCloud|fox; Captain Falcon; Ness; Isabelle; Tom Nook; Pikachu; Jigglypuff;
    Mewtwo; Sonic; Tails; Knuckles; Shadow|shadow the hedgehog; Dr. Eggman|eggman|robotnik; Pac-Man|pacman; Mega Man|megaman; Master Chief;
    Kratos; Lara Croft; Nathan Drake; Ellie; Joel; Arthur Morgan; John Marston; CJ|carl johnson; Trevor|trevor philips; Niko Bellic;
    Steve|minecraft steve; Creeper; Enderman; Crash Bandicoot|crash; Spyro; Ratchet; Sackboy; Cloud|cloud strife; Sephiroth; Solid Snake|snake;
    Ryu; Chun-Li|chun li; Scorpion; Sub-Zero|sub zero; Geralt; Doomguy|doom guy|doom slayer; Gordon Freeman; GLaDOS; Agent 47; Sly Cooper;
    Rayman; Banjo; Cuphead; The Knight|hollow knight; Isaac; Freddy Fazbear|freddy; Pyramid Head; Leon Kennedy|leon; Jill Valentine;
    Ezio; Sam Fisher; Marcus Fenix; Tracer; Mercy; Jett; Peely; Jonesy; Among Us crewmate|crewmate; Tom Nook; Villager; Little Mac; Olimar`),
  V('vheroes', 'Superheroes & villains', '🦸', `
    Spider-Man|spiderman; Batman; Superman; Wonder Woman; Iron Man; Captain America; Thor; Hulk; Black Widow; Hawkeye; Black Panther;
    Doctor Strange; Scarlet Witch|wanda; Vision; Ant-Man|antman; Wasp; Captain Marvel; Falcon; Winter Soldier|bucky; Star-Lord|starlord;
    Gamora; Groot; Rocket|rocket raccoon; Drax; Nebula; Thanos; Loki; Ultron; Red Skull; Green Goblin; Doctor Octopus|doc ock; Venom;
    Carnage; Mysterio; Vulture; Electro; Sandman; Kraven; Miles Morales|miles; Spider-Gwen|gwen stacy; Deadpool; Wolverine; Cyclops;
    Storm; Jean Grey; Professor X; Magneto; Mystique; Rogue; Gambit; Beast; Nightcrawler; Daredevil; Punisher; Moon Knight; Ghost Rider;
    Blade; Silver Surfer; Galactus; Kang; Shang-Chi|shang chi; She-Hulk|she hulk; Ms. Marvel|ms marvel; Robin; Nightwing; Batgirl; Alfred;
    Joker; Harley Quinn; Penguin; Riddler; Catwoman; Two-Face|two face; Bane; Poison Ivy; Scarecrow; Mr. Freeze|mr freeze; Lex Luthor;
    Darkseid; Doomsday; Flash|the flash; Aquaman; Green Lantern; Cyborg; Shazam; Supergirl; Martian Manhunter; Homelander; Invincible;
    Omni-Man|omni man; Hellboy; Spawn; Static Shock|static`),
  V('vanimals', 'Animals', '🐾', `
    Dog; Cat; Lion; Tiger; Elephant; Giraffe; Zebra; Hippo; Rhino; Gorilla; Chimpanzee; Orangutan; Sloth; Koala; Kangaroo; Panda;
    Polar bear; Grizzly bear; Raccoon; Skunk; Squirrel; Beaver; Porcupine; Hedgehog; Armadillo; Opossum; Bat; Mole; Hamster; Guinea pig;
    Rabbit; Fox; Wolf; Coyote; Hyena; Cheetah; Leopard; Jaguar; Camel; Llama; Alpaca; Moose; Deer; Reindeer; Horse; Donkey; Cow; Pig;
    Goat; Sheep; Chicken; Turkey; Duck; Goose; Swan; Flamingo; Penguin; Ostrich; Peacock; Owl; Eagle; Parrot; Toucan; Pelican; Pigeon;
    Hummingbird; Shark; Dolphin; Whale; Orca; Octopus; Squid; Jellyfish; Starfish; Crab; Lobster; Shrimp; Seahorse; Sea turtle; Seal;
    Walrus; Otter; Platypus; Axolotl; Frog; Snake; Crocodile; Alligator; Chameleon; Komodo dragon; Tortoise; Bee; Ant; Spider; Scorpion;
    Butterfly; Ladybug; Mosquito; Cockroach; Snail; Worm; Narwhal; Capybara; Meerkat; Honey badger; Pufferfish; Goldfish; Clownfish`),
  V('vcountries', 'Countries', '🌍', `
    United States|usa|america; Canada; Mexico; Brazil; Argentina; Chile; Peru; Colombia; Venezuela; Cuba; Jamaica; Haiti; Puerto Rico;
    Dominican Republic; Costa Rica; Panama; United Kingdom|uk|england|britain; Ireland; Scotland; France; Spain; Portugal; Italy; Germany;
    Netherlands|holland; Belgium; Switzerland; Austria; Sweden; Norway; Denmark; Finland; Iceland; Poland; Ukraine; Russia; Greece;
    Turkey; Egypt; Morocco; Nigeria; Ghana; Kenya; Ethiopia; South Africa; Madagascar; Saudi Arabia; Israel; Iran; Iraq; United Arab Emirates|uae;
    India; Pakistan; Nepal; China; Japan; South Korea; North Korea; Vietnam; Thailand; Philippines; Indonesia; Malaysia; Singapore;
    Australia; New Zealand; Fiji; Mongolia; Afghanistan; Czech Republic|czechia; Hungary; Croatia; Serbia; Romania; Vatican City|vatican;
    Monaco; Bahamas; Greenland; Antarctica`),
  V('vfood', 'Food', '🍔', `
    Pizza; Hamburger|burger; Hot dog; Taco; Burrito; Quesadilla; Nachos; Sushi; Ramen; Fried rice; Dumpling; Egg roll; Pad thai; Curry;
    Spaghetti; Lasagna; Mac and cheese; Grilled cheese; Chicken nuggets|nuggets; Fried chicken; Chicken wings|wings; French fries|fries;
    Onion rings; Mozzarella sticks; Corn dog; Pretzel; Popcorn; Nachos; Pancakes; Waffles; French toast; Bacon; Scrambled eggs|eggs;
    Cereal; Oatmeal; Bagel; Croissant; Donut|doughnut; Muffin; Cupcake; Cheesecake; Brownie; Cookie; Ice cream; Popsicle; Churro;
    Cotton candy; Apple pie; S'mores|smores; Gummy bears; Candy corn; Chocolate bar; Peanut butter and jelly|pb&j|pbj; Ramen noodles;
    Hot Pocket; Lunchable; Pop-Tart|poptart; Cup noodles; Avocado toast; Caesar salad|salad; Watermelon; Banana; Pineapple; Mango;
    Strawberry; Coconut; Lemon; Corn on the cob; Broccoli; Pickle; Jalapeño|jalapeno; Garlic; Steak; Meatloaf; Turkey; Ham; Philly cheesesteak|cheesesteak;
    Lobster; Crab legs; Shrimp; Fish sticks; Clam chowder; Chili; Gumbo; Biscuits and gravy; Cornbread; Pho; Kimchi; Hummus; Falafel; Gyro; Kebab`),
  V('vmusic', 'Music stars', '🎤', `
    Taylor Swift; Beyoncé|beyonce; Rihanna; Drake; Kendrick Lamar|kendrick; J. Cole|j cole; Travis Scott; Kanye West|kanye|ye; Jay-Z|jay z;
    Eminem; Snoop Dogg|snoop; Dr. Dre|dr dre; 50 Cent; Lil Wayne; Nicki Minaj; Cardi B; Megan Thee Stallion|megan; Doja Cat; SZA;
    Ice Spice; Lil Baby; Future; Young Thug; Gunna; 21 Savage; Lil Uzi Vert|uzi; Playboi Carti|carti; Tyler, the Creator|tyler the creator;
    Childish Gambino|donald glover; Post Malone|posty; The Weeknd|weeknd; Bruno Mars; Ed Sheeran; Justin Bieber|bieber; Harry Styles;
    Billie Eilish; Olivia Rodrigo; Ariana Grande; Selena Gomez; Dua Lipa; Lady Gaga; Katy Perry; Miley Cyrus; Sabrina Carpenter;
    Chappell Roan; Bad Bunny; Shakira; J Balvin; Karol G; Peso Pluma; Morgan Wallen; Luke Combs; Zach Bryan; Dolly Parton; Shania Twain;
    Elvis Presley|elvis; Michael Jackson; Prince; Madonna; Whitney Houston; Mariah Carey; Britney Spears; Usher; Chris Brown; Frank Ocean;
    Tupac|2pac; Biggie|notorious big|notorious b.i.g.; Ice Cube; Pitbull; Lizzo; Adele; Sam Smith; Elton John; Freddie Mercury;
    Paul McCartney; Bob Marley; Stevie Wonder; Ozzy Osbourne; Kurt Cobain; Billie Joe Armstrong; Doechii; Metro Boomin; DJ Khaled; Pharrell`),
  V('athletes', 'Athletes', '🏆', `
    LeBron James|lebron; Michael Jordan|jordan; Kobe Bryant|kobe; Stephen Curry|steph curry|curry; Kevin Durant|kd; Shaquille O'Neal|shaq;
    Giannis Antetokounmpo|giannis; Luka Dončić|luka|luka doncic; Nikola Jokić|jokic; Victor Wembanyama|wemby; Anthony Edwards|ant edwards;
    Ja Morant; Kyrie Irving|kyrie; Zion Williamson|zion; Allen Iverson|iverson; Dennis Rodman|rodman; Caitlin Clark; Tom Brady|brady;
    Patrick Mahomes|mahomes; Travis Kelce|kelce; Josh Allen; Lamar Jackson; Aaron Rodgers; Peyton Manning; Odell Beckham Jr.|obj;
    Saquon Barkley; Jerry Rice; Deion Sanders|prime time|coach prime; Shohei Ohtani|ohtani; Aaron Judge; Derek Jeter|jeter; Babe Ruth;
    Lionel Messi|messi; Cristiano Ronaldo|ronaldo|cr7; Neymar; Kylian Mbappé|mbappe; Erling Haaland|haaland; David Beckham|beckham; Pelé|pele;
    Serena Williams|serena; Roger Federer|federer; Novak Djokovic|djokovic; Rafael Nadal|nadal; Tiger Woods|tiger; Usain Bolt|bolt;
    Michael Phelps|phelps; Simone Biles; Muhammad Ali|ali; Mike Tyson|tyson; Floyd Mayweather|mayweather; Conor McGregor|mcgregor;
    Jake Paul; Wayne Gretzky|gretzky; Tony Hawk; Shaun White; Lewis Hamilton; Max Verstappen; Dale Earnhardt Jr.|dale jr;
    John Cena|cena; The Rock|dwayne johnson; Hulk Hogan; Stone Cold Steve Austin|stone cold; The Undertaker|undertaker; Rey Mysterio`),
  V('cartoons', 'Cartoon characters', '📺', `
    SpongeBob|spongebob squarepants; Patrick Star|patrick; Squidward; Mr. Krabs|mr krabs; Plankton; Sandy Cheeks|sandy; Gary;
    Homer Simpson|homer; Bart Simpson|bart; Lisa Simpson|lisa; Marge Simpson|marge; Mr. Burns|mr burns; Peter Griffin|peter; Stewie; Brian Griffin|brian;
    Eric Cartman|cartman; Kenny; Rick Sanchez|rick; Morty; Bob Belcher|bob; Tina Belcher|tina; Bender; Hank Hill|hank; Stan Smith; Roger;
    Mickey Mouse|mickey; Donald Duck; Goofy; Bugs Bunny; Daffy Duck; Porky Pig; Tweety; Sylvester; Road Runner; Wile E. Coyote|wile e coyote;
    Tom; Jerry; Scooby-Doo|scooby doo|scooby; Shaggy; Fred Flintstone|fred; Popeye; Garfield; Snoopy; Charlie Brown; Pink Panther;
    Courage; Johnny Bravo; Dexter; Ed, Edd n Eddy|ed edd n eddy; Blossom; Buttercup; Mojo Jojo; Finn; Jake the Dog|jake; Ice King;
    Gumball; Steven Universe; Mordecai; Rigby; Ben 10|ben tennyson; Aang; Zuko; Toph; Timmy Turner; Jimmy Neutron; Danny Phantom;
    Arnold; Helga; Tommy Pickles; Angelica; Phineas; Ferb; Perry the Platypus|perry; Dora; Bluey; Peppa Pig; Shrek; Donkey;
    Velma; Tinker Bell; Kim Possible; Invader Zim|zim; Goku; Vegeta; Naruto; Luffy; Pikachu`),
  V('movievillains', 'Movie villains & monsters', '😈', `
    Darth Vader|vader; Emperor Palpatine|palpatine; Kylo Ren; Voldemort; Bellatrix; Dolores Umbridge|umbridge; Draco Malfoy|draco;
    The Joker|joker; Thanos; Loki; Hannibal Lecter|hannibal; Freddy Krueger|freddy; Jason Voorhees|jason; Michael Myers; Chucky;
    Pennywise; Ghostface; Leatherface; Jigsaw; Annabelle; Pinhead; Candyman; The Terminator|terminator; Agent Smith; Darth Maul;
    Sauron; Gollum; Saruman; Scar; Jafar; Ursula; Maleficent; Cruella de Vil|cruella; Hades; Captain Hook; Gaston; Mother Gothel;
    Lord Farquaad|farquaad; Syndrome; Lotso; Randall; Shere Khan; Frollo; Dr. Evil|dr evil; Gru; Megamind; Plankton; Bowser;
    The Grinch|grinch; Hans Gruber; Anton Chigurh; Nurse Ratched; Annie Wilkes; Norman Bates; Jack Torrance; Patrick Bateman; Pennywise;
    King Kong; Godzilla; Jaws|the shark; The Predator|predator; Xenomorph|alien; Dracula; Frankenstein's monster|frankenstein; The Wicked Witch|wicked witch;
    Cruella; Biff Tannen|biff; Regina George; Tai Lung; Lord Shen; Vecna; Megan|m3gan; Art the Clown|art; The Nun; Samara|the ring girl; Pearl`),
  V('disney', 'Disney & Pixar', '🏰', `
    Woody; Buzz Lightyear|buzz; Jessie; Mr. Potato Head|potato head; Rex; Slinky; Forky; Lightning McQueen|mcqueen; Mater|tow mater;
    Nemo; Dory; Marlin; Sulley; Mike Wazowski|mike; Boo; WALL-E|wall e; EVE; Remy; Mr. Incredible; Elastigirl; Dash; Violet; Jack-Jack;
    Frozone; Edna Mode|edna; Carl Fredricksen|carl; Russell; Dug; Joy; Sadness; Anger; Disgust; Fear; Anxiety; Bing Bong; Miguel;
    Héctor|hector; Merida; Luca; Turning Red panda|mei; Simba; Mufasa; Timon; Pumbaa; Rafiki; Nala; Aladdin; Genie; Jasmine; Abu; Iago;
    Ariel; Sebastian; Flounder; Belle; Beast; Lumière|lumiere; Cinderella; Snow White; Aurora|sleeping beauty; Mulan; Mushu; Pocahontas;
    Moana; Maui; Hei Hei; Elsa; Anna; Olaf; Kristoff; Sven; Rapunzel; Flynn Rider|flynn; Pascal; Tiana; Stitch; Lilo; Baymax; Ralph|wreck it ralph;
    Vanellope; Judy Hopps|judy; Nick Wilde|nick; Flash the sloth|flash; Mirabel; Bruno; Asha; Tarzan; Hercules; Pinocchio; Dumbo; Bambi;
    Thumper; Winnie the Pooh|pooh; Tigger; Eeyore; Piglet; Peter Pan; Tinker Bell; Captain Jack Sparrow|jack sparrow`),
  V('tvchars', 'TV show characters', '📡', `
    Michael Scott; Dwight Schrute|dwight; Jim Halpert|jim; Pam; Kevin Malone|kevin; Creed; Ron Swanson|ron; Leslie Knope|leslie; Andy Dwyer;
    April Ludgate; Jake Peralta|jake; Captain Holt|holt; Ross; Rachel; Monica; Chandler; Joey; Phoebe; Sheldon Cooper|sheldon; Barney Stinson|barney;
    Walter White|heisenberg; Jesse Pinkman|jesse; Saul Goodman|saul; Gus Fring|gus; Tony Soprano|tony; Don Draper; Tyrion Lannister|tyrion;
    Jon Snow; Daenerys|khaleesi; Cersei; Joffrey; Arya Stark|arya; Eleven; Steve Harrington|steve; Dustin; Hopper; Vecna; Wednesday Addams|wednesday;
    Rick Grimes|rick; Daryl Dixon|daryl; Negan; Carmy; The Mandalorian|mando; Grogu|baby yoda; Kendall Roy|kendall; Logan Roy; Ted Lasso;
    Joel Miller|joel; Ellie Williams|ellie; Homelander; Butcher; Squid Game guard|pink guard; Player 456|gi-hun; Tommy Shelby;
    Kenny Powers; Larry David; Dexter Morgan|dexter; Spencer Hastings; Blair Waldorf; Serena van der Woodsen; Carrie Bradshaw; SpongeBob;
    Hannah Montana; Lizzie McGuire; Zack Morris; Steve Urkel|urkel; Carlton; Will Smith|fresh prince; Kenan; Kel; Drake Parker; Josh Nichols;
    Carly Shay; Spencer Shay; Sam Puckett; Raven Baxter|raven; Zack Martin; Cody Martin; London Tipton; Mr. Moseby|moseby; Al Bundy; Fonzie; Kramer; Seinfeld|jerry seinfeld; George Costanza|george`),
  V('internet', 'Internet famous', '📱', `
    MrBeast; PewDiePie; Markiplier; Jacksepticeye; KSI; Logan Paul; Jake Paul; IShowSpeed|speed; Kai Cenat; xQc; Ninja; Pokimane;
    DrDisrespect|dr disrespect; Valkyrae; Dream; Technoblade; Sidemen; Dude Perfect; Ryan's World|ryan kaji; Smosh; Jenna Marbles; Shane Dawson;
    David Dobrik; Emma Chamberlain; Charli D'Amelio|charli; Addison Rae; Bella Poarch; Khaby Lame; Zach King; Mark Rober; Marques Brownlee|mkbhd;
    Casey Neistat; Unspeakable; Preston; SSSniperwolf; Corpse Husband; Ludwig; Hasan; Adin Ross; Duke Dennis; Druski; Kevin Hart; Hasbulla;
    Salt Bae; Gordon Ramsay; Bob Ross; Keith Lee; Mr. Krabs meme|krabs; Grumpy Cat; Doge; Rickroll|rick astley; Distracted boyfriend;
    Trollface; Pepe; Big Chungus; Shrek; Elon Musk; Mark Zuckerberg|zuck; Tom from MySpace|myspace tom; Kim Kardashian; Kylie Jenner;
    Tana Mongeau; James Charles; Jeffree Star; Danny Gonzalez; Drew Gooden; Jidion; Sketch; Caseoh; Jynxzi; Fanum; Duke; Plaqueboymax`),
  V('brands', 'Brands & logos', '🏷️', `
    Nike; Adidas; Puma; Under Armour; Jordan; Supreme; Gucci; Louis Vuitton; Chanel; Rolex; Apple; Samsung; Google; Microsoft; Amazon;
    Netflix; Disney; Spotify; YouTube; TikTok; Instagram; Snapchat; Discord; Twitch; Xbox; PlayStation; Nintendo; Tesla; Ferrari; Lamborghini;
    Toyota; Ford; Chevy|chevrolet; Jeep; BMW; Mercedes; Harley-Davidson|harley; Uber; DoorDash; Airbnb; McDonald's|mcdonalds; Burger King;
    Wendy's|wendys; Taco Bell; Chick-fil-A|chick fil a; KFC; Popeyes; Subway; Chipotle; Domino's|dominos; Pizza Hut; Starbucks; Dunkin';
    Krispy Kreme; Coca-Cola|coke; Pepsi; Red Bull; Monster; Gatorade; Sprite; Dr Pepper; Mountain Dew; Doritos; Cheetos; Takis; Oreo; Skittles;
    M&M's|m&ms; Hershey's|hersheys; Pringles; Lay's|lays; Walmart; Target; Costco; IKEA; Home Depot; 7-Eleven|7 eleven; LEGO; Barbie;
    Hot Wheels; Nerf; Crocs; Vans; Converse; Monopoly; Pokémon|pokemon; Marvel; Hello Kitty; Michelin Man; Mr. Peanut; Tony the Tiger;
    Ronald McDonald; Colonel Sanders; Geico Gecko|gecko; Energizer Bunny; Kool-Aid Man|kool aid man; Pillsbury Doughboy; Trix Rabbit`),
  V('history', 'Famous people in history', '📜', `
    George Washington; Abraham Lincoln|lincoln; Thomas Jefferson; Benjamin Franklin|ben franklin; Alexander Hamilton|hamilton; Theodore Roosevelt|teddy roosevelt;
    JFK|john f kennedy; Barack Obama|obama; Donald Trump|trump; Martin Luther King Jr.|mlk; Rosa Parks; Harriet Tubman; Malcolm X; Frederick Douglass;
    Albert Einstein|einstein; Isaac Newton|newton; Thomas Edison|edison; Nikola Tesla; Marie Curie; Charles Darwin|darwin; Galileo; Stephen Hawking;
    Leonardo da Vinci|da vinci; Michelangelo; Pablo Picasso|picasso; Vincent van Gogh|van gogh; William Shakespeare|shakespeare; Mozart; Beethoven;
    Cleopatra; Julius Caesar; Napoleon; Alexander the Great; Genghis Khan; King Tut|tutankhamun; Joan of Arc; Queen Elizabeth II|queen elizabeth;
    Henry VIII; Christopher Columbus|columbus; Marco Polo; Neil Armstrong; Amelia Earhart; The Wright Brothers|wright brothers; Steve Jobs; Bill Gates;
    Walt Disney; Henry Ford; Princess Diana|diana; Gandhi; Nelson Mandela|mandela; Winston Churchill|churchill; Mother Teresa; Helen Keller;
    Anne Frank; Paul Revere; Davy Crockett; Billy the Kid; Al Capone; Houdini|harry houdini; Charlie Chaplin; Marilyn Monroe; Bruce Lee;
    Pocahontas; Sacagawea; Confucius; Socrates; Aristotle; Buddha; Moses; Noah; Santa Claus|saint nick; Tutankhamun`),
  V('actors', 'Actors', '🎬', `
    Dwayne Johnson|the rock; Kevin Hart; Will Smith; Denzel Washington|denzel; Leonardo DiCaprio|leo|dicaprio; Brad Pitt; Tom Cruise;
    Tom Hanks; Keanu Reeves|keanu; Ryan Reynolds; Ryan Gosling; Chris Hemsworth; Chris Evans; Chris Pratt; Robert Downey Jr.|rdj;
    Scarlett Johansson; Zendaya; Tom Holland; Timothée Chalamet|timothee chalamet|timmy; Jenna Ortega; Margot Robbie; Florence Pugh;
    Sydney Sweeney; Pedro Pascal; Austin Butler; Jacob Elordi; Glen Powell; Anya Taylor-Joy; Jennifer Lawrence; Emma Stone; Anne Hathaway;
    Meryl Streep; Morgan Freeman; Samuel L. Jackson|samuel jackson; Jack Black; Adam Sandler; Will Ferrell; Jim Carrey; Eddie Murphy;
    Jackie Chan; Jason Statham; Vin Diesel; Arnold Schwarzenegger|arnold; Sylvester Stallone|stallone; Bruce Willis; Nicolas Cage;
    Johnny Depp; Harrison Ford; Al Pacino; Robert De Niro|de niro; Christian Bale; Heath Ledger; Joaquin Phoenix; Matthew McConaughey;
    Owen Wilson; Seth Rogen; Jonah Hill; Michael Cera; Danny DeVito|devito; Steve Carell; Zac Efron; Channing Tatum; Mark Wahlberg;
    Idris Elba; Michael B. Jordan; Daniel Kaluuya; Viola Davis; Halle Berry; Angelina Jolie; Sandra Bullock; Julia Roberts; Jennifer Aniston;
    Nicole Kidman; Melissa McCarthy; Rebel Wilson; Awkwafina; Pete Davidson; John Krasinski; Benedict Cumberbatch; Daniel Radcliffe; Emma Watson`),
  V('anime', 'Anime characters', '🍥', `
    Goku; Vegeta; Gohan; Piccolo; Frieza; Cell; Majin Buu|buu; Naruto; Sasuke; Sakura; Kakashi; Itachi; Madara; Gaara; Jiraiya; Hinata;
    Luffy; Zoro; Nami; Sanji; Usopp; Chopper; Shanks; Ichigo; Rukia; Aizen; Light Yagami|light; L; Ryuk; Eren Yeager|eren; Mikasa; Levi; Armin;
    Saitama; Genos; Tanjiro; Nezuko; Zenitsu; Inosuke; Rengoku; Muzan; Gojo|satoru gojo; Itadori|yuji; Sukuna; Megumi; Deku|izuku midoriya;
    All Might; Bakugo; Todoroki; Edward Elric|edward; Alphonse Elric|alphonse; Gon; Killua; Hisoka; Spike Spiegel|spike; Vash; Denji; Power;
    Makima; Anya Forger|anya; Loid Forger|loid; Yor Forger|yor; Sailor Moon; Ash Ketchum|ash; Pikachu; Totoro; No-Face|no face; Kiki;
    Jotaro; Dio; Giorno; Asta; Yugi; Kaneki; Mob; Jinwoo|sung jinwoo; Frieren; Kirito; Rem; Inuyasha; Kenshin; Astro Boy; Speed Racer`),
  V('objects', 'Everyday things', '🧺', `
    Toothbrush; Toilet paper; Microwave; Refrigerator|fridge; Toaster; Blender; Coffee maker; Vacuum; Washing machine; Dishwasher; Lamp;
    Couch; Bed; Pillow; Blanket; Mirror; Clock; Alarm clock; Remote control|remote; TV; Phone charger|charger; Headphones; AirPods; Laptop;
    Keyboard; Mouse; Video game controller|controller; Smartphone|phone; Backpack; Umbrella; Sunglasses; Wallet; Keys; Watch; Shoe; Sock;
    Hoodie; Baseball cap|hat; Scissors; Tape; Stapler; Pencil; Eraser; Sticky note; Calculator; Ruler; Glue stick; Trash can; Plunger;
    Shower; Bathtub; Soap; Shampoo; Hairbrush; Hair dryer; Razor; Band-Aid|bandaid; Thermometer; Candle; Lighter; Flashlight; Battery;
    Light bulb; Fan; Air conditioner; Ladder; Hammer; Screwdriver; Duct tape; Bicycle|bike; Skateboard; Scooter; Basketball; Football;
    Frisbee; Yo-yo|yoyo; Rubik's Cube|rubiks cube; Fidget spinner; Teddy bear; Balloon; Piñata|pinata; Fork; Spoon; Chopsticks; Frying pan;
    Spatula; Pizza cutter; Mug; Water bottle; Ice cube; Ketchup bottle|ketchup; Lunchbox; Shopping cart; Mailbox; Traffic cone; Stop sign`),
  V('jobs', 'Jobs', '👷', `
    Teacher; Doctor; Nurse; Dentist; Firefighter; Police officer|cop; Lawyer; Judge; Chef; Waiter; Barista; Bartender; Pilot; Flight attendant;
    Astronaut; Scientist; Engineer; Architect; Plumber; Electrician; Carpenter; Mechanic; Construction worker; Farmer; Fisherman; Lifeguard;
    Mail carrier|mailman; Delivery driver; Uber driver; Truck driver; Bus driver; Taxi driver; Garbage collector; Janitor; Security guard;
    Soldier; Spy; Detective; Firefighter; Paramedic; Veterinarian|vet; Zookeeper; Librarian; Cashier; Barber; Hairstylist; Tattoo artist;
    Photographer; Actor; Singer; Rapper; DJ; Dancer; Comedian; Magician; Clown; Mime; Streamer; YouTuber; Influencer; Pro gamer; Athlete;
    Referee; Coach; Personal trainer; Priest; President; Mayor; King; Queen; Pirate; Cowboy; Knight; Ninja; Wizard; Santa Claus; Tooth Fairy;
    Life coach; Real estate agent; Accountant; Banker; Stockbroker; Car salesman; Telemarketer; Babysitter; Nanny; Butler; Mall Santa; Weatherman`),
  V('movies', 'Movies', '🍿', `
    Titanic; Avatar; Star Wars; The Avengers|avengers; Avengers: Endgame|endgame; Spider-Man: No Way Home|no way home; Black Panther; The Dark Knight|dark knight;
    Joker; Barbie; Oppenheimer; Jurassic Park; Jaws; E.T.|et; Back to the Future; Home Alone; Toy Story; Finding Nemo; The Lion King|lion king;
    Frozen; Shrek; Cars; Up; Coco; Inside Out; Moana; Encanto; Minions; Despicable Me; Kung Fu Panda; Madagascar; Ice Age; Harry Potter;
    The Lord of the Rings|lord of the rings; The Hunger Games|hunger games; Twilight; Pirates of the Caribbean; Fast & Furious|fast and furious;
    Mission: Impossible|mission impossible; John Wick; The Matrix|matrix; Top Gun; Rocky; Creed; Space Jam; Elf; The Grinch; Mean Girls;
    Superbad; The Hangover|hangover; Step Brothers; Napoleon Dynamite; Friday; Bad Boys; Rush Hour; Men in Black; Ghostbusters; Gremlins;
    The Godfather|godfather; Scarface; Goodfellas; Pulp Fiction; Forrest Gump; The Shawshank Redemption|shawshank; Fight Club; Inception;
    Interstellar; Dune; Get Out; Us; Nope; It; Scream; Halloween; Saw; The Conjuring; Five Nights at Freddy's|fnaf; Wicked; Mufasa; Sinners;
    Spider-Verse|into the spider-verse; The Super Mario Bros. Movie|mario movie; Minecraft Movie|a minecraft movie; Gladiator; 300; Grown Ups; Click`),
  V('places', 'Famous places', '🗺️', `
    Eiffel Tower; Statue of Liberty; Great Wall of China|great wall; Pyramids of Giza|pyramids; Grand Canyon; Mount Everest|everest;
    Niagara Falls; Hollywood Sign; Times Square; Central Park; Empire State Building; White House; Golden Gate Bridge; Las Vegas Strip|vegas;
    Disney World; Disneyland; Area 51; Alcatraz; Mount Rushmore; Yellowstone; Big Ben; Buckingham Palace; Stonehenge; Colosseum; Leaning Tower of Pisa|tower of pisa;
    Vatican; Venice; Machu Picchu; Christ the Redeemer; Amazon rainforest|amazon; Sahara Desert|sahara; Taj Mahal; Mount Fuji; Tokyo Tower;
    Sydney Opera House; Great Barrier Reef; Burj Khalifa; Dubai; Bermuda Triangle; North Pole; South Pole; The Moon|moon; Mars; Hawaii;
    Miami Beach; Hogwarts; Atlantis; Gotham City|gotham; Bikini Bottom; Springfield; Hogsmeade; Narnia; Middle-earth|middle earth; Wakanda;
    Krusty Krab; Area 51; The Louvre|louvre; Mona Lisa; Kremlin; Chernobyl; Pompeii; Titanic wreck|titanic; Antarctica; Death Valley;
    Mall of America; Madison Square Garden; Wrigley Field; Graceland; Route 66; Walk of Fame; Pentagon; Fort Knox; Hoover Dam; Space Needle; Gateway Arch`),
  V('mascots', 'Mascots & characters from ads', '🐯', `
    Ronald McDonald; Grimace; Hamburglar; Wendy; Burger King|the king; Colonel Sanders|colonel; Jack in the Box|jack; Taco Bell chihuahua|chihuahua;
    Tony the Tiger; Toucan Sam; Trix Rabbit; Lucky the Leprechaun|lucky; Cap'n Crunch|capn crunch; Snap, Crackle and Pop|snap crackle pop; Count Chocula;
    Frosted Flakes tiger|tony; Chester Cheetah; Mr. Peanut; Pillsbury Doughboy|doughboy; Kool-Aid Man|kool aid man; M&M's Red|red m&m; M&M's Green|green m&m;
    Geico Gecko; Flo from Progressive|flo; Jake from State Farm|jake; Mayhem|allstate mayhem; Energizer Bunny; Michelin Man; Mr. Clean; Brawny Man;
    Jolly Green Giant; Chuck E. Cheese|chuck e cheese; Mr. Monopoly|rich uncle pennybags; Duolingo owl|duo; Twitter bird; Android robot;
    Clippy; Mr. Whipple; Aflac Duck; Charmin bears; Snuggle bear; Pringles man|julius pringles; Quaker Oats man; Uncle Sam; Smokey Bear;
    McGruff the Crime Dog|mcgruff; Spuds MacKenzie; Budweiser Clydesdales|clydesdales; Old Spice guy; The Most Interesting Man in the World|most interesting man;
    Jimmy Dean; Little Caesar|little caesars; Domino's Noid|noid; Mr. Met; Phillie Phanatic; Gritty; Benny the Bull; Stanford Tree; Big Red;
    Pokémon Pikachu|pikachu; Hello Kitty; Sonic; Mario; Sesame Street Elmo|elmo; Cookie Monster; Big Bird; Barney; Teletubbies; Blue (Blue's Clues)|blue`),
];

module.exports = { VERBAL };
