// Topics for Clout, the higher-or-lower game: [what players see, Wikipedia article title, emoji].
// tools/fetch-clout.js looks up how often each one is viewed and writes clout-data.js.
// (Later this list can feed a Google search-volume service instead; the game only reads clout-data.js.)
module.exports = [
  // Music
  ['Taylor Swift', 'Taylor_Swift', '🎤'], ['Drake', 'Drake_(musician)', '🎤'], ['Beyoncé', 'Beyoncé', '🎤'], ['Kanye West', 'Kanye_West', '🎤'],
  ['Bad Bunny', 'Bad_Bunny', '🎤'], ['Eminem', 'Eminem', '🎤'], ['Billie Eilish', 'Billie_Eilish', '🎤'], ['The Beatles', 'The_Beatles', '🎸'],
  ['Elvis Presley', 'Elvis_Presley', '🎸'], ['Michael Jackson', 'Michael_Jackson', '🕺'], ['Kendrick Lamar', 'Kendrick_Lamar', '🎤'],
  ['Morgan Wallen', 'Morgan_Wallen', '🤠'], ['Dolly Parton', 'Dolly_Parton', '🤠'], ['Nirvana', 'Nirvana_(band)', '🎸'], ['ABBA', 'ABBA', '🪩'],
  ['Snoop Dogg', 'Snoop_Dogg', '🎤'], ['Freddie Mercury', 'Freddie_Mercury', '🎸'], ['BTS', 'BTS', '🎤'],
  // Sports
  ['LeBron James', 'LeBron_James', '🏀'], ['Michael Jordan', 'Michael_Jordan', '🏀'], ['Stephen Curry', 'Stephen_Curry', '🏀'],
  ['Tom Brady', 'Tom_Brady', '🏈'], ['Patrick Mahomes', 'Patrick_Mahomes', '🏈'], ['Travis Kelce', 'Travis_Kelce', '🏈'],
  ['Lionel Messi', 'Lionel_Messi', '⚽'], ['Cristiano Ronaldo', 'Cristiano_Ronaldo', '⚽'], ['Serena Williams', 'Serena_Williams', '🎾'],
  ['Tiger Woods', 'Tiger_Woods', '⛳'], ['Usain Bolt', 'Usain_Bolt', '🏃'], ['Muhammad Ali', 'Muhammad_Ali', '🥊'], ['Mike Tyson', 'Mike_Tyson', '🥊'],
  ['Shaquille O\'Neal', 'Shaquille_O\'Neal', '🏀'], ['Super Bowl', 'Super_Bowl', '🏈'], ['FIFA World Cup', 'FIFA_World_Cup', '⚽'],
  ['Dallas Cowboys', 'Dallas_Cowboys', '🏈'], ['New York Yankees', 'New_York_Yankees', '⚾'], ['WWE', 'WWE', '🤼'], ['The Rock', 'Dwayne_Johnson', '💪'],
  ['John Cena', 'John_Cena', '🤼'], ['UFC', 'Ultimate_Fighting_Championship', '🥊'], ['Formula One', 'Formula_One', '🏎️'], ['NASCAR', 'NASCAR', '🏁'],
  // Movies and TV
  ['Star Wars', 'Star_Wars', '🌌'], ['Harry Potter', 'Harry_Potter', '⚡'], ['Breaking Bad', 'Breaking_Bad', '🧪'], ['The Office', 'The_Office_(American_TV_series)', '📎'],
  ['Friends', 'Friends', '☕'], ['Game of Thrones', 'Game_of_Thrones', '🐉'], ['Stranger Things', 'Stranger_Things', '🚲'], ['The Simpsons', 'The_Simpsons', '🍩'],
  ['SpongeBob SquarePants', 'SpongeBob_SquarePants', '🧽'], ['Shrek', 'Shrek', '🧅'], ['Titanic (the movie)', 'Titanic_(1997_film)', '🚢'],
  ['The Godfather', 'The_Godfather', '🌹'], ['Barbie (the movie)', 'Barbie_(film)', '💅'], ['Oppenheimer (the movie)', 'Oppenheimer_(film)', '💥'],
  ['Squid Game', 'Squid_Game', '🦑'], ['Seinfeld', 'Seinfeld', '🥨'], ['Pokémon', 'Pokémon', '⚡'], ['Spider-Man', 'Spider-Man', '🕷️'],
  ['Batman', 'Batman', '🦇'], ['Superman', 'Superman', '🦸'], ['Mickey Mouse', 'Mickey_Mouse', '🐭'], ['Scooby-Doo', 'Scooby-Doo', '🐶'],
  ['Keanu Reeves', 'Keanu_Reeves', '🕶️'], ['Tom Cruise', 'Tom_Cruise', '🛩️'], ['Leonardo DiCaprio', 'Leonardo_DiCaprio', '🎬'], ['Zendaya', 'Zendaya', '🎬'],
  ['Margot Robbie', 'Margot_Robbie', '🎬'], ['Morgan Freeman', 'Morgan_Freeman', '🎬'], ['Jennifer Aniston', 'Jennifer_Aniston', '🎬'], ['Kim Kardashian', 'Kim_Kardashian', '💄'],
  ['Oprah Winfrey', 'Oprah_Winfrey', '📺'], ['MrBeast', 'MrBeast', '💸'], ['Gordon Ramsay', 'Gordon_Ramsay', '🍳'], ['Martha Stewart', 'Martha_Stewart', '🥧'],
  // Food and drink
  ['Pizza', 'Pizza', '🍕'], ['Hamburger', 'Hamburger', '🍔'], ['Taco', 'Taco', '🌮'], ['Sushi', 'Sushi', '🍣'], ['Hot dog', 'Hot_dog', '🌭'],
  ['Pancake', 'Pancake', '🥞'], ['Bacon', 'Bacon', '🥓'], ['Chocolate', 'Chocolate', '🍫'], ['Coffee', 'Coffee', '☕'], ['Tea', 'Tea', '🍵'],
  ['Beer', 'Beer', '🍺'], ['Wine', 'Wine', '🍷'], ['Tequila', 'Tequila', '🥃'], ['Whisky', 'Whisky', '🥃'], ['Coca-Cola', 'Coca-Cola', '🥤'],
  ['Pepsi', 'Pepsi', '🥤'], ['McDonald\'s', 'McDonald\'s', '🍟'], ['Chick-fil-A', 'Chick-fil-A', '🐔'], ['Taco Bell', 'Taco_Bell', '🔔'],
  ['Starbucks', 'Starbucks', '☕'], ['Avocado', 'Avocado', '🥑'], ['Banana', 'Banana', '🍌'], ['Ranch dressing', 'Ranch_dressing', '🥗'],
  ['Mac and cheese', 'Macaroni_and_cheese', '🧀'], ['Ice cream', 'Ice_cream', '🍦'], ['Doritos', 'Doritos', '🔺'], ['Red Bull', 'Red_Bull', '🐂'],
  // Animals
  ['Dog', 'Dog', '🐕'], ['Cat', 'Cat', '🐈'], ['Shark', 'Shark', '🦈'], ['Lion', 'Lion', '🦁'], ['Tiger', 'Tiger', '🐅'], ['Elephant', 'Elephant', '🐘'],
  ['Octopus', 'Octopus', '🐙'], ['Penguin', 'Penguin', '🐧'], ['Capybara', 'Capybara', '🦫'], ['Axolotl', 'Axolotl', '🦎'], ['Raccoon', 'Raccoon', '🦝'],
  ['Platypus', 'Platypus', '🦆'], ['Golden Retriever', 'Golden_Retriever', '🐕'], ['Chihuahua', 'Chihuahua_(dog_breed)', '🐕'], ['Pit bull', 'Pit_bull', '🐕'],
  ['Tyrannosaurus', 'Tyrannosaurus', '🦖'], ['Bald eagle', 'Bald_eagle', '🦅'], ['Goat', 'Goat', '🐐'],
  // Tech and internet
  ['iPhone', 'IPhone', '📱'], ['Google', 'Google', '🔍'], ['Facebook', 'Facebook', '👍'], ['Instagram', 'Instagram', '📸'], ['TikTok', 'TikTok', '🎵'],
  ['YouTube', 'YouTube', '▶️'], ['Netflix', 'Netflix', '🍿'], ['Amazon', 'Amazon_(company)', '📦'], ['Tesla', 'Tesla,_Inc.', '🚗'],
  ['Elon Musk', 'Elon_Musk', '🚀'], ['Bitcoin', 'Bitcoin', '₿'], ['ChatGPT', 'ChatGPT', '🤖'], ['Minecraft', 'Minecraft', '⛏️'],
  ['Fortnite', 'Fortnite', '🪂'], ['Grand Theft Auto V', 'Grand_Theft_Auto_V', '🚓'], ['Call of Duty', 'Call_of_Duty', '🎖️'], ['Roblox', 'Roblox', '🧱'],
  ['Super Mario', 'Mario', '🍄'], ['PlayStation 5', 'PlayStation_5', '🎮'], ['Nintendo Switch', 'Nintendo_Switch', '🎮'], ['Wi-Fi', 'Wi-Fi', '📶'],
  ['Emoji', 'Emoji', '😂'], ['Rickrolling', 'Rickrolling', '🕺'], ['Bluetooth', 'Bluetooth', '🦷'],
  // Places
  ['Las Vegas', 'Las_Vegas', '🎰'], ['New York City', 'New_York_City', '🗽'], ['Paris', 'Paris', '🗼'], ['Tokyo', 'Tokyo', '🗾'], ['Dubai', 'Dubai', '🏙️'],
  ['Hawaii', 'Hawaii', '🌺'], ['Texas', 'Texas', '🤠'], ['Florida', 'Florida', '🐊'], ['Disneyland', 'Disneyland', '🏰'], ['Mount Everest', 'Mount_Everest', '🏔️'],
  ['Grand Canyon', 'Grand_Canyon', '🏜️'], ['Area 51', 'Area_51', '👽'], ['Bermuda Triangle', 'Bermuda_Triangle', '🔺'], ['Antarctica', 'Antarctica', '🧊'],
  ['Australia', 'Australia', '🦘'], ['Canada', 'Canada', '🍁'], ['Mexico', 'Mexico', '🌮'], ['Iceland', 'Iceland', '🌋'], ['Ohio', 'Ohio', '🌽'],
  // Stuff
  ['Titanic (the ship)', 'Titanic', '🧊'], ['Moon landing', 'Apollo_11', '🌕'], ['Bigfoot', 'Bigfoot', '👣'], ['Loch Ness Monster', 'Loch_Ness_Monster', '🦕'],
  ['Black hole', 'Black_hole', '🕳️'], ['Mars', 'Mars', '🔴'], ['The Sun', 'Sun', '☀️'], ['Daylight saving time', 'Daylight_saving_time', '⏰'],
  ['Halloween', 'Halloween', '🎃'], ['Christmas', 'Christmas', '🎄'], ['Thanksgiving', 'Thanksgiving', '🦃'], ['Valentine\'s Day', 'Valentine\'s_Day', '💘'],
  ['Lego', 'Lego', '🧱'], ['Barbie (the doll)', 'Barbie', '👱‍♀️'], ['Rubik\'s Cube', 'Rubik\'s_Cube', '🧊'], ['Monopoly', 'Monopoly_(game)', '🎩'],
  ['Chess', 'Chess', '♟️'], ['Poker', 'Poker', '🃏'], ['Tattoo', 'Tattoo', '🖋️'], ['Yoga', 'Yoga', '🧘'], ['Karaoke', 'Karaoke', '🎤'],
  ['Hangover', 'Hangover', '🤕'], ['Hiccup', 'Hiccup', '😮'], ['Sleep paralysis', 'Sleep_paralysis', '😱'], ['Déjà vu', 'Déjà_vu', '🔁'],
  ['Mullet', 'Mullet_(haircut)', '💇'], ['Crocs', 'Crocs', '🐊'], ['Air Jordan', 'Air_Jordan', '👟'], ['Duct tape', 'Duct_tape', '🩶'],
  ['WD-40', 'WD-40', '🛢️'], ['Bubble wrap', 'Bubble_wrap', '🫧'], ['Spam (food)', 'Spam_(food)', '🥫'], ['Waffle House', 'Waffle_House', '🧇'],
];
