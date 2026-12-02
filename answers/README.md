# Party Night

Game night, every night. The home page is a neon "Party Night" sign hanging on chains from the top of the page (pink script "Party", cyan block "NIGHT" with an underline tube and a twinkling star, chasing marquee bulbs round a smoked-acrylic board, a transformer and power cable, and a little OPEN LATE tag hanging underneath). It swings like a slow pendulum (a wider swing when the page opens, settling down; the tag lags a beat behind), and every so often the whole sign or a single letter flickers a little, the dark glass tube showing through, hung on a brick wall over a wood floor. The room is split down the middle and you click either half: **Multiplayer** on the left (a crowd dancing on a light-up floor under a disco ball) and **Daily Games** on the right (your own character alone in a spotlight, the games circling them). Hovering a half turns its lights up and dims the other. The room is a live 3D scene (`public/js/home3d.js`).

**Multiplayer** is a live party game show for 2–12 players, like a quiz show where you actually play instead of pressing one of four buttons. One person hosts, everyone joins on their computer with a 4-letter code, and every show runs the same lineup of mini-games: Track Record, Odd One Out, Niche, Ballpark, Going Once, Clout, Keyboard Derby, Spelling Bee, Pitch Finder, On The Dot, TO DA HOUSE!, Fair Split, Face Mash and Earworm, and it always ends with **a finale the players vote on**: Final Hand (Texas Hold'em for the points you've made) or Bonus Stars (awards for everything you did all night, like the end of a party board game). In the lobby the host can tap games to skip them. **Start the show** opens a setup menu: play every game in the usual order, shuffle them all, pick a random handful (choose how many), or a 4-game quick show; tap games to add or remove them, re-roll, see the running order (with the bonus-points games marked and a rough length) and choose whether to end with the finale vote. The content changes every time.

## Emotes

In the lobby, between games and on the podium, press **Space** to jump, **Q** to spin or **E** to dance (or use the buttons at the bottom). Everyone sees it.

## Phones

Party Night is built for a PC screen, and a phone gets **exactly the PC layout, scaled down to fit** (like a zoomed-out desktop page), so there's no separate phone design to drift out of step. Turn the phone sideways (held upright it asks you to). Taps work everywhere a mouse does; TO DA HOUSE! gets an on-screen thumb-stick with SPIN and BURST buttons. Opened directly, the page tells the phone to lay out 1280 wide; inside another page's frame (like a shared Claude link), where phones ignore that, it loads itself in a 1280-wide inner frame shrunk to fit. All of this only switches on for phones (`html.phone`); PC is untouched.

## Daily Games (single player)

The right-hand door leads to every game on its own, as a daily: Track Record, Odd One Out, Niche, Ballpark, Going Once, Clout, Keyboard Derby, Spelling Bee, Pitch Finder, On The Dot, Fair Split, Face Mash and Earworm (TO DA HOUSE! and Final Hand need other people, so they're multiplayer only).

**Test mode** (the switch at the top of Daily Games, remembered on that computer): every play draws a fresh set of questions, topics, words or faces instead of the day's fixed set, so you can try a game over and over. Turn it off to go back to the daily set everyone shares.

- **The same game for everyone each day.** A daily room has its own random-number generator seeded from the date and the game, so everyone who plays Ballpark on November 18 gets the same four questions, and tomorrow's are new. (Every random pick a game makes goes through that generator; multiplayer rooms stay truly random.)
- **A showcase, not a grid of cards.** One game fills the top of the screen with a real in-game picture, its name, a couple of lines on how it plays, a Play button, and your streak, games played today and best score. It starts on today's pick (the next one you haven't played, from a different starting game each day). Underneath, all the games sit in one strip of in-game pictures, all visible at once, with your score on the ones you've played. **Clicking a game shows it up top** so you can read what it is first; Play (or clicking it again) starts it. The pictures are screenshots from the games themselves, in `public/img/daily/`.
- **No waiting on other people.** As soon as you've answered, the game moves to the next step (the reveal, the next question), instead of running down the clock.
- **Scoring alone:** each game's normal points, except the last-one-standing games: Spelling Bee gives 100 per word you spell right, Clout 100 per right call, until you miss.
- **After a game** it goes straight to a score card (no summary of the questions), showing today's score, today's best, your all-time best and your streak ("🏆 New all-time best!"), with Play again or More games.
- Scores are kept on each computer (in the browser). A shared daily leaderboard would need a database; that's a good next step.
- The logo in the top corner takes you home from a daily at any time.

## Run it

Needs Node.js 18 or newer. There are no packages to install.

```
cd answers
npm start
```

Open http://localhost:3000, type your name and press **Host**. Friends type their name and the room code and press **Join**. Set `PORT` to use another port.

It's a PC browser game: play it on a computer with a keyboard and mouse (windows at least 1100 pixels wide). Phones aren't supported.

Friends on the same Wi-Fi can join at `http://<your computer's local IP>:3000`. To play with people anywhere, deploy the folder to any Node host (Render, Railway, Fly.io and similar). Its start command is `npm start`.


### Play with friends from your Windows PC (easiest)

1. Download this branch as a ZIP from GitHub and unzip it.
2. Open the `answers` folder and double-click **START HERE.bat**. (If Windows says "Windows protected your PC", click **More info**, then **Run anyway**.)
3. The first time, it installs Node.js and downloads Cloudflare's free `cloudflared` link maker. Then it starts the game, opens it in your browser and copies a `https://….trycloudflare.com` link for you to send your friends.
4. Keep that window open while you play. You get a new link each time.

## The show

Every game has the same format:

1. **Title card**: the mini-game's name and a one-line how-to, with a countdown.
2. **Play.**
3. **Reveal**: what happened and everyone's points for that game.
4. **Standings**: animated scoreboard bars showing who moved up.
5. Next mini-game. Before the last slot everyone **votes on the finale**, and after it comes the **podium**.

Each game opens on a short title card (3 seconds) and a quick "get ready" beat, then play starts. The host's screen gets a button at the bottom to skip the intro, end a game early or move on.

### Scoring and comebacks

Points add up across the whole show; the podium at the end shows the totals. To give players who are behind a chance to catch up, **the last two games are worth more**: the second-to-last pays **×1.5** and the last regular game pays **×3** (then the finale, Final Hand or Bonus Stars, isn't multiplied). The multiplier shows on the lineup in the lobby, on the game's intro card ("⚡ TRIPLE POINTS! ⚡"), at the top of the screen during play, on the standings ("next up… TRIPLE points!") and on each player's score bubble. It follows whatever games the host has switched on.

**Volume:** a small speaker in the bottom-left corner of every screen controls all game sound (the Spelling Bee voice, Earworm's songs, Pitch Finder's notes). Hover to get a slider, click the speaker to mute. It's remembered on each computer, and the per-game sliders still work on top of it.

### Game 1: Track Record (the rollercoaster chart game)

Every real-world chart is a rollercoaster at a theme park at night. Three tracks per game, one at a time.

- **Build it:** the start of the track is already built (the real data so far) on wooden supports. Everything after that is a fenced-off construction zone. Draw the rest of the track with your mouse; it lights up in neon in your color, with your current height shown as you go.
- **Bet on it:** before locking in, pick how sure you are. **Safe** pays ×1. **Confident** pays ×1.5, but a bad miss halves it. **All in** pays ×2, but a bad miss scores nothing.
- **Ride it:** a car full of riders (hands up) rides the real track as it builds itself. Everyone's tracks show faintly in their colors. At every checkpoint the car passes, a ★ pops up for anyone who nailed it and a ring for anyone close, and the scoreboard counts stars live. When the car pulls in, the closest builder gets the 🏆 banner and the fact check appears with the real numbers, the change and the source link.
- **Scoring per track:** 80% for how close your whole track was, 20% for stars, then the bet. Perfect safe tracks add up to about 560 for the game; going all in on all three perfect tracks is about 1,100.
- 23 charts in `datasets.js`, each with a checked source, link and fact: gas prices, CO₂, Bitcoin, Netflix subscribers, Tesla deliveries, Super Bowl ad prices, NBA scoring and three-pointers, smartphones sold, Spotify listeners, the vinyl comeback, the Olympic 100 meters, movie tickets, the minimum wage and more. Each room works through them without repeats.

### Game 2: Odd One Out

Everyone hunts in the **same crowd at the same moment**, and the first person to tap the odd one wins the round. 3 rounds:

1. **The Parade** (about 720 faces): 15 lanes drifting left and right
2. **The Swarm** (760 faces): everyone wandering, off one edge and back on the other
3. **The Whirlpool** (900 faces): rings orbiting the middle and in and out of the edges

The crowds are packed so tightly that faces pile on top of each other. The odd one sits in the middle of the pile, so other faces keep sliding over it and hiding it.

The odd one is a completely different face: different eyes, mouth and accessory. A small picture shows what everyone else looks like. The crowd only appears when the round starts, so nobody can scan it during the countdown. A wrong tap freezes you for 1.5 seconds. When someone finds it, everyone's crowd stops with a ring around the odd one and "Ava found it! 2.4s". If nobody finds it in 25 seconds, it shows where it was. The round winner gets up to 330 points (faster is more). The crowd is the same size on every screen, so everyone really is looking at the same board.

### Game 3: Niche (a rocket launch)

Three questions, **one at a time**, with lots of possible answers so there's room to go deep: "Name a game you can play on PS5, Xbox Series X|S or Switch", "Name a rapper", "Name a fast food or restaurant chain", "Name a horror movie", "Name an NFL player", "Name a Broadway musical", "Name a dinosaur", "Name a YouTuber" and 35 more (43 in all). The question arrives as an "incoming transmission" on a glowing console while everyone's UFO (your character in the glass dome, the saucer in your color) waits in orbit below, lighting its tractor beam when you lock in. When everyone has locked in (or 30 seconds run out), the UFOs dive into deep space one at a time, shallowest first: **the more niche your answer, the deeper you go**, past the Moon, Mars, Saturn and Neptune toward the edge of the galaxy. The deepest gets 👑, shared answers are split, and a few "deep signals" show good deep cuts nobody thought of. The final screen sends everyone diving to their total depth across all three missions.

**The whole question is one screen: a rocket launch** (`public/js/niche3d.js`). While you answer, the launch site is already up behind a small question card, with everyone's rocket waiting on its pad (it fires up once you've locked in). When the answers are in, the card slides away and, in the same scene, after a 3-2-1 countdown, the rockets lift off from their launch towers in clouds of smoke, most common answer first, and **the rarer your answer, the higher it climbs**. The sky darkens as the camera rides up: daylight blue, the deep blue of the upper atmosphere, then black space with stars, the Moon and finally a spiral galaxy. Each answer lands in a tier, and the tiers are far apart so each one is a different place: **BAD LAUNCH** (no answer or a very common one: the rocket blows up on or just off the pad), **LIFTOFF** (fairly common, blue sky), **RARE AIR** (rare, the thin upper atmosphere), **OVER THE MOON** (very rare, out past the Moon) and **ONE IN A MILKY WAY** (one in a million, all the way to the galaxy, with fireworks). A deep answer flies for about 8 seconds. With more than one player, a board at the end lists everyone's tier, answer and points. The final screen launches everyone to their total.
- Every valid answer earns 40% of the question's points, and the more niche it is the more it earns, up to 100%.
- Answers that more than one player gave are split between them.
- Answers are checked against big lists (thousands of games, every rapper with a Wikipedia page, and so on). Nicknames and short forms count ("GTA 5", "Breath of the Wild", "Kendrick", "Chick fil a"), and so do small typos. You can change your answer until time is up.
- **A right answer is never turned away.** An answer that isn't on the list ("Guilty Crown", "Banana Fish") is looked up on Wikipedia right then (`niche-check.js`, a second or two, "Checking…" shows meanwhile). If its page is the right kind of thing for the question, it counts, scored by its real page views like everything else, and it's added to the list for good (saved in `.niche-learned.json`). Each question has a rule for that: an anime's page must describe an anime, manga or light novel; a rapper's must say rapper or hip hop; a game's must be filed under PS5, Xbox Series or Switch games; a horror movie's must say horror film (or be filed under horror films). So "Goku" isn't an anime and "Spider-Man" isn't one either. A small typo still finds it. If Wikipedia can't be reached, you're asked to try again rather than told it doesn't count.

**Where the answers and "niche" come from:** `tools/niche-sources.js` says which Wikipedia categories and list pages each question uses (for games: Wikipedia's "PlayStation 5 games", "Xbox Series X and Series S games", "Nintendo Switch games" and "Nintendo Switch 2 games" categories). How niche an answer is comes from **how many people read its Wikipedia page in a month**: the few most-read answers (GTA V, Minecraft) count as fully obvious, and every time the views drop by the same factor, the answer counts as more niche, down to fully niche at the readership of the answer 30% of the way down the list. That's real data, free, and it covers everything on the list. The reveal shows each answer's readers ("Tokyo Ghoul · 28K reads/mo"), so everyone can see why one answer went deeper than another. As you play, the server also counts what players actually say (saved in `.niche-tally.json`); answers your group keeps giving slowly count as less niche.

To rebuild the lists (for example a few months later, so new games show up):
1. Download one month of English Wikipedia page views from Wikimedia (the free "pageview_complete" monthly "user" file, about 6 GB) and boil it down to one `Title<TAB>views` line per page:
   `curl -s https://dumps.wikimedia.org/other/pageview_complete/monthly/2026/2026-10/pageviews-202610-user.bz2 | lbzip2 -dc | awk '$1=="en.wikipedia" {v[$2]+=$5} END {for (t in v) if (v[t]>=20) print t "\t" v[t]}' > views.tsv`
   (The file is sorted, so it can also be summed as it streams, without holding millions of titles: see `tools/check-niche.js`.)
2. `NODE_USE_ENV_PROXY=1 node tools/build-niche.js .niche-cache views.tsv` rewrites `niche-prompts.js`. Wikipedia limits how fast you can ask for the lists, so the first run takes a while; everything it fetched is cached.
3. `node tools/check-niche.js <cache folder>` then checks every answer with the same rules as the live check, and `node tools/check-niche.js <cache folder> --write views.tsv` rewrites the lists: answers that aren't the right kind of thing come off (category lists pull in strays: Donald Trump under reality shows, William Shatner under rappers, episode titles under anime), and every answer gets the views of its own page (Death Note had been counted with a side page's 106 views; it has 65K). A short name that also names something else ("Thief", "Halloween") keeps the list's count instead of taking the other page's. Lists built from Wikipedia's own categories keep a listed person whose description just says "musician" (the live check is stricter).

The final reveal shows all three questions side by side with everyone's answers and a few deep cuts nobody said. Some popular titles that Wikipedia's lists miss (big anime like Tokyo Ghoul, for one) were added by hand in `niche-prompts.js` with common short names (aot, hxh, jjk); anything else the lists miss is picked up by the live check.

### Ballpark

Four questions with a number for an answer, one at a time, like "How many iPhones has Apple sold since 2007?" or "How many McDonald's are there in the world?". Everyone types a guess (25 seconds), then the reveal plays. The box understands "3 billion", "3b", "43k" or "$2,077,618,725" and shows the number it read underneath, so nobody is off by a zero.

**The whole question is one screen: a night game at a 3D ballpark** (`public/js/ballpark3d.js`). While you guess, the stadium is already up behind a small question card, with everyone's character waiting by the first-base line (hopping once they've locked in). When the guesses are in, the card slides away and the at-bats start in the same stadium: a stadium with mowed grass, an infield, an outfield wall marked HOME RUN ZONE, stands full of fans with camera flashes, and light towers. The scoreboard in center field flips to the real answer, then **everyone bats at once**: the players' characters stand side by side at the plate with bats, the pitches come in together, they all swing, and **CRACK**: a flash at the plate, a camera shake, a split-second freeze and the crack of the bat. The ball flies as far as the guess was close: a wild guess dribbles a few feet, and within about 10% clears the wall for a **home run**, which goes into slow motion over the wall, lands in the stands and sets off fireworks and a crowd roar. The camera rides behind the big hits, then the batter pops up where their ball came down, and at the end it rises over the whole field while the closest cheers. In a **Daily Game** the ball is a real-looking baseball (white leather, red stitching); in **multiplayer** each player's ball is their own color. The reveal runs about 11 seconds, a little longer with more players.

- **💰 On the money:** guess within 1% and your ball turns gold, flies in slow motion with a gold trail, lands deep in the stands and sets off a huge fireworks show, a fanfare and a double crowd roar, with a giant "ON THE MONEY!" banner and the scoreboard flashing. It's worth +100 points on top.
- **Points follow how close you were:** a perfect guess gets 260, and it slides down smoothly to 0 at 10× off, so two nearly identical guesses get nearly identical points. The closest guess gets a 40-point bonus on top (ties share it).
- Closeness is measured by ratio, so guessing 2 billion for 3 billion counts the same as 200 for 300.
- **🧮 Calculator:** the guess box does sums ("12*3+4", "330m/12", brackets, k/m/b/t), showing "= result" underneath, and the 🧮 button opens a keypad with a **Use** button that puts the result in your guess.
- The on-the-money moment is a full celebration: a freeze-frame and gold flash at contact, a spark trail, a giant burst and 18 fireworks, coins and bills raining down, a strobe and a letter-by-letter "ON THE MONEY" banner.
- The reveal shows the real answer on the scoreboard, where it comes from (with a link where there is one), and each player's guess with the points it earned. There's no "how far off" or distance markers: players learn the scale by playing.
- 127 questions in `ballpark-questions.js` (sports records, space, the human body, buildings, games, money and more), each with a source and an "as of" date for numbers that change. Each room avoids repeats.

### Clout (higher or lower, last one standing)

Two cards face off: the **defending** topic shows how many people look it up each month, the **challenger's** number is hidden. Everyone calls ▲ HIGHER or ▼ LOWER at the same time (buttons or the ↑/↓ keys, 9 seconds, you can switch). Then the hidden number rolls up like a slot machine, the two "clout meters" fill, and everyone's face drops onto the side they picked.

**It's laid out like the Higher Lower game**: the screen splits in two, each half a photo of its topic (from its Wikipedia page, with the topic's emoji until it loads). The left says how many monthly searches it gets; the right asks whether the new topic gets **Higher** or **Lower** monthly searches than the left, with two big buttons (or ↑/↓). Then the number counts up, the VS circle in the middle turns into a green ✓ or red ✗ for you, everyone's faces show which way they called (anyone who missed is out unless they have a lifeline 🛟), and the right half slides over to become the next left. The survivors' row stays along the top.

- Miss and you're out (💀), but everyone gets **one lifeline** (🛟) that saves them the first time. If everyone still in misses, nobody goes out.
- The revealed topic then defends against the next challenger. Matchups start far apart (8× or more) and get closer every round: Warm-up, 🌶️ Spicy, 🌶️🌶️ Hot, then 🔥🔥🔥 Too close to call.
- **Your call shows on its side:** while everyone picks, each player's face moves to the ▲ HIGHER or ▼ LOWER side they chose, live, so it's obvious who picked what.
- **The verdict doesn't take sides:** the reveal says which way it went ("It was ▼ LOWER by 7.7×") and names who called it ("✓ Ava, Leo called it"), and each right player's face gets a ✓ badge, so anyone watching (or already out) sees at a glance who got it right.
- Points by finishing place, like the Spelling Bee: last one standing 1000, then 750, 550 and so on.
- **The numbers** are free for now: monthly English Wikipedia page views (average day over the last 60 days, ×30), for about 780 topics in music, sports, movies and TV, people, food, animals, tech and games, places and random stuff. The list is in `tools/clout-topics.js`; `tools/fetch-clout.js` refreshes the numbers into `clout-data.js`. Later this can switch to real Google search volumes from a paid keyword service by changing only how `fetch-clout.js` looks numbers up.

### Keyboard Derby (typing race)

Everyone types the same short, silly passage at once, and each player's blob races down their own lane toward a checkered finish line.

- A 3-2-1-GO countdown starts everyone together. The passage stays blurred until GO so nobody can read ahead.
- Type one word at a time: correct letters turn green, a typo turns red and shakes the box, and a word only counts once it's right. Pasting is blocked.
- Your place, words per minute and accuracy update live. Everyone's lane shows their live WPM, and finishers get a medal.
- Scoring: 1st place gets 1000, each later finisher gets 100 less (down to 500), and anyone who doesn't finish in 90 seconds gets up to 450 for how far they got. The server ignores impossibly fast progress.

Passages are in `passages.js`: 52 original ones, plain keyboard characters only. Each room goes through them without repeats.

### Pitch Finder

Three notes, one at a time. Everyone goes quiet ("Shhh…" with a soft shushing sound and a countdown), then a note plays on every device at the same moment for 5 seconds, while the screen shows only static pulsing to the sound. Then your note appears as a glowing sound wave across a big scope: drag it up or down (or use ↑ ↓ or the mouse wheel) and you hear the pitch as you move. Find the note you heard and lock it in (16 seconds, and you can change your mind). The reveal sweeps in the real note as a gold wave next to everyone's wave in their own color, with their names, and plays the note again.

- **A sound wave you steer:** the higher you drag it, the tighter the wave gets and the more its color shifts from warm red to violet; it swells and throws sparks while you play. A rail up the side marks the notes (C3, A4…), and a readout by your wave shows the note, how many cents sharp or flat, and the frequency ("G♯4 +7¢ · 417 Hz"). Nothing on screen ever shows the note you heard.

- **🎯 Spot on:** on the results, any note you hit within a quarter of a semitone gets its own gold, glowing "SPOT ON" badge in the display font, so it's obvious.
- Points by how close you got, measured in musical semitones: a quarter of a semitone or closer is full marks (330), and it drops off to nothing at 5 semitones away.
- Notes are random, between about D3 and G5, and never close to each other in one game. The scope runs from 100 Hz to 1000 Hz, so you have to use your ears.
- Sound is made in the browser (Web Audio), so there's nothing to download. Browsers only allow sound after you've clicked something, which everyone has done by joining.

### On The Dot (how long was that?)

A light comes on, glows and hums for a while, and goes off. No clock, no numbers. Then everyone presses and holds a big button (or the space bar) for what feels like the same length of time. Five rounds: one short light (under two seconds), one long one (up to eight) and three in between, in a shuffled order. Never three in a row getting longer or shorter, back-to-back lights at least 0.6 s apart, and the wait before each light comes on changes too (1 to 3 seconds), so there's no rhythm to catch. At the reveal everyone's hold replays as a bar racing the real light's gold bar, so you see who stopped right on the dot, with a line about how you did ("Basically a metronome", "Were you even watching?").

- Points follow how close you were as a share of the real length (exact = 220, 60% off or worse = 0), plus 40 for being within 3%.
- The light's length is sent to every screen at the start, lightly scrambled, so it switches off at the same moment everywhere. Your hold is timed on your own device.

### Going Once (car auction)

Five cars, mostly everyday ones: three are brand-new cars at their US starting price (a Corolla, a Tacoma, a Cybertruck, an Escalade…, labelled "🆕 Brand new · starting price") and two are record-breaking auction legends (with the auction house, place and year). Each lot slides in with a photo. Everyone bids on a slider that clicks through round amounts from $10K to $200M (or nudge it a step at a time). Then the hammer price rolls up digit by digit, the gavel comes down (SOLD!) and everyone's bid lines up against it.

- Points follow how close your bid was as a ratio, like Ballpark (exact = 240, 5× off = 0), plus 40 for the closest bid and 80 for being within 2% ("on the money").
- The lots come from Wikipedia's "List of most expensive cars sold at auction" (prices include the buyer's premium), one sale per model. The photo is a freely licensed picture of that model from its Wikipedia article, credited on screen, so it isn't always the exact car that sold. `tools/fetch-cars.py` rebuilds `cars.js` and `public/cars/`.
- The everyday cars are in `everyday-cars.js` (18 models with each one's 2025 starting price, rounded to $500, and a freely licensed photo of the model). `tools/fetch-everyday-cars.py` rebuilds it; Wikimedia often refuses quick downloads from cloud servers, so models whose photo didn't download are left out, and running it again later picks them up.

### Who Am I?

Everyone sits around a round table in a cosy game-night living room (`public/js/who3d.js`), drawn in the same cartoon style as the characters (toon shading, ink outlines): plank floor and a patterned rug, wallpaper over wood panelling, a window with the moon and curtains, string lights, pictures, a shelf of board games and a bookcase. On the table: popcorn, chips, a cup with a straw in each player's colour, a name card at every seat, a deck of cards and an hourglass whose sand runs down with the round. Each player wears a headband with a playing card clipped to the front saying who they are; their arms rest on the table, and everyone turns to look at whoever's talking. You see it **from your own seat**: your gloves on the table in front of you, the bottom of your own card peeking down from the top of the screen (only ever its back) and everyone across the table, with the view leaning toward whoever's talking. **All you know is the category**: there's no list of who it could be. Ask yes/no questions, then type who you think you are. First right scores 1000, then 750, 550 and so on (3 minutes).

- **Quick questions** ("Am I from a Nintendo series?", "Is there a star on my flag?") are answered by the game instantly from each card's facts (`who-data.js`). Only questions with a clear answer for every card are there, and every card differs from every other on at least one (`node -e "require('./who-data').check()"`).
- **Your own questions** ("Am I a plumber?") pop up on everyone else's screen, showing them who you are, with Yes / No / Sort of. The majority answer comes back with the vote count.
- **At the table:** whoever asks gets a speech bubble with their question and the answer; whoever's answered a question raises a hand (✋); a guess shows as "Am I Mario? ❌" or "🎉 YES!". Get it right and your card comes down in front of you and flips over to show who you were, with confetti (everyone else's turns green and they cheer); a wrong guess shakes your card, pops a red ✗ and locks you out for 5 seconds.
- **What you know** lists your answers so far, and **the feed** shows everyone's questions and guesses, so you can learn from theirs too.
- **Guessing:** type a name (nicknames and small typos are fine). A name that isn't in the category at all doesn't count as a guess.
- Your own card is never sent to your screen until you've guessed it (or time's up): the others' cards come to you privately.
- **Daily:** you alone at the table, seen from across it with the ? on your head (it flips to show you when you get it), the same card for everyone that day, quick questions only. The first 5 questions are free, then each costs 50, and a wrong guess 100 (1000 at best, 150 at worst if you get it).
- Without 3D, a row of sticky notes over everyone's avatars stands in for the table.
- In practice mode the computer players ask the question that splits what's left best (the weaker ones less so), guess when they're down to one or two, and answer your own questions by matching them to a quick question.

### Sounds

Everything you touch makes a small, satisfying sound, made on the spot in the browser (no sound files): a soft tap on buttons, a deep "thock" when you lock in an answer, a light tick on each key while typing, ticks as sliders move and numbers roll, a whoosh as screens and cards slide in, a pop when someone joins the lobby, and a chime (or a sparkle if you won) when a game's results come in. They follow the volume control and stay under the games' own sounds (`public/js/sfx.js`).

### Air Hockey (team game, currently out of the lineup)

Removed from the show for now; the code is still here if it comes back.


The room splits into two teams, Red and Blue (1v1, 2v2, 3v3 and up), around one air hockey table for 90 seconds. Every mallet is in your team's color with your face on the knob.

- **Controls:** move your mouse and your mallet slides after it, anywhere on your team's half. Swing through the puck to smack it. The harder you swing, the faster it flies, and it bounces off the rails.
- Score by knocking the puck through the other team's slot in the end rail. After a goal, the team that got scored on gets the puck on their side, like a real table.
- **Uneven numbers:** the short team gets a computer mallet (CPU). With 3 players it's 2 against 1 + CPU, and one player alone plays the CPU.
- A puck that sits still for 5 seconds goes back to the middle.
- Points: the winning team gets 700 each, a tie 450, the losing team 200, plus 100 for every goal you score (up to 1000).
- The server runs the physics 120 times a second and streams positions 20 times a second. Each screen smooths between updates, and your own mallet is drawn from the newest one so it keeps up with your hand.

### TO DA HOUSE! (one against everyone)

Everybody gets a turn as the **returner**, alone against everyone else. The ball is kicked from deep, and the coverage team lines up near the far end zone and isn't released until you catch it, so you get a head start. The field is extra wide for juking, and the screen shows its whole length while sliding up and down with the ball carrier. Get under the gold circle to catch it, then run it back while the others try to tackle you. It plays inside an arcade cabinet: a glowing "TO DA HOUSE!" marquee with blinking bulbs, a CRT screen with scanlines, a control panel with a joystick and SPACE/SHIFT buttons, and an arcade high-score table beside it. The field and players are true pixel art (drawn at 1/4 size and blown up with sharp pixels): every player is a little football player with a helmet in their own character's color and their own face, shrunk to a few pixels, behind the facemask. The returner wears gold, tacklers wear red, and legs and arms swing as you run. WASD (or the arrow keys) for everyone.

- **The returner has the edge:** about 16% faster than the tacklers, plus a **spin** (Space) that breaks any tackle that hits you mid-spin and sends the tackler flying (every 2 seconds), and a **burst** of speed (Shift, every 3 seconds).
- **Tacklers** can **dive** (Space): a fast lunge with a longer reach, but miss and you're on the turf for a moment.
- If there are fewer than 3 people to tackle, computer tacklers (CPU) fill in, so even 2 players get a real return.
- The play ends on a tackle, a touchdown, or after 14 seconds. The sideboard shows everyone's return.
- Points: a touchdown is 700, otherwise 5 points a yard. Tacklers share points for every yard they saved, and whoever makes the tackle gets 100 more.

### Game 4: Fair Split

One straight cut: make both sides **weigh** the same. A flat, dark, minimal screen: each object sits inside a big ring as a solid silhouette.

Letting go of a line doesn't cut straight away: the line stays on the object so you can check it, then **Cut ✂** (or Enter) cuts and **Redo** (or just drawing a new line) replaces it.

- **Weight, not size:** every object is made of parts that weigh different amounts, and you can see it: heavy parts are drawn solid, light parts are faded (a pineapple's leaves, an avocado's flesh around the pit), and holes (a jack-o'-lantern's face, Swiss cheese) are cut out.
- **Nothing is symmetrical:** every object is warped a little at random (one side fatter, one end taller, a gentle bend and a lump), so there's never a mirror line that gives a free perfect cut. Still recognizable, never the same twice. 50 kinds: fruit and veg, tools, sports gear, food, a trophy, a rocket, a sword, a skateboard, a kettlebell, a slice of pizza, a glass of wine, a donut and more. Everyone gets the same three objects in a round.
- **The cut:** press and drag a line across. A dashed line runs edge to edge across the ring while you aim. Let go and a blade runs along it, the halves slide apart (the heavier one stays in color, the lighter one turns grey) and the split shows big underneath, like **52:48**, with a verdict and your points. Three objects; your splits stay at the top.
- **Scoring rewards precision:** 50:50 gets full points, 51:49 about 82%, 52:48 about 67%, 55:45 about a third, and 58:42 or worse gets nothing. The server works out every cut itself from your line, using the same shapes the browser draws, so scores can't be faked. The results show each object with everyone's cut lines in their colors.

Objects live in `public/js/shared/objects.js`: each one is a short function that builds its parts (shapes with a density and a material). The screen is drawn in `public/js/slice.js`.

### Spelling Bee

A real spelling bee on the theater stage from the lobby. Everyone still in stands in a row at the back of the stage. When it's your turn you walk up to the old-time microphone at the front, into the spotlight, while the others turn to watch. Get one wrong and you walk off into the wings.

- **The pronouncer** is a clear, natural American voice, recorded ahead of time (not the browser's robot voice): it says the word, then you can tap "Use it in a sentence" to hear it in a sentence, or "Say it again" to hear the word again. The judge then says "That is correct," "I'm sorry, that is incorrect," or "I'm sorry, time is up."
- 244 words across eight levels (3rd grade up to champion words like "otorhinolaryngologist"), in `spelling-words.js`. The recordings are in `public/audio/bee/` (491 small MP3s: each word, its sentence, and the judge's three lines). They were made with Kokoro, a free open-source text-to-speech model, in its clear American "Heart" voice, read a little slower than normal so every sound comes through (`tools/make-bee-audio.py`). A voice saying one lone word tends to slur a junk sound onto the front ("often" came out as "I'm often"), so each word is said after a lead-in ("The word is... often."), cut out in the pause, and checked by a speech recognizer exactly as saved; anything it can't make out is re-recorded with another phrasing or voice. If the browser blocks the clip from playing, it plays on your next tap or key press instead of switching to a robot voice.
- One speller at a time, with plenty of time: 10 seconds for a short word, about a second a letter for long ones. A big banner in the speller's color says whose turn it is ("YOUR TURN" when it's you). Letters appear on everyone's screen as they're typed.
- **One life:** points go by finishing place: last one standing is 1st (1000), whoever went out last is 2nd (750), then 550, 400, 300, 220 and so on. If everyone still in misses in the same round, nobody goes out.

### Face Mash

Two famous people merged into one face. Each round the **MASH-O-MATIC 3000** lab machine cooks it up: two glowing test tubes drain into it, the brew swirls in its round window, the needles jump, steam puffs, the lights chase and the whole machine rattles harder and harder for about 4 seconds. Then it flashes and the merged face appears in the window, starting blocky and sharp within about 4 seconds. Name either person (or both); first to name each gets a bonus. The reveal shows both original photos with their credits.

Type either name (full name, nickname or just the surname). A guess that fully names somebody else never counts for a different person ("Dwayne Johnson" isn't Scarlett Johansson), and a surname alone only gets a one-letter typo. Stuck? **Give up** skips the face for you, and nobody waits on you.

- **The merges are made ahead of time, in two steps:**
  1. `tools/make-merges.py` does a real face morph: about 480 points are found on each face (MediaPipe Face Landmarker), both faces are warped into the shape halfway between them, skin tones are matched and the result is blended into one head. Heads turned opposite ways are mirrored to match, and pairs that won't merge cleanly are skipped.
  2. `tools/make-ai-merges.py` makes **one photoreal person who is genuinely half of each star**. It starts from a real-photo morph (one star's hair, lighting and backdrop, the face blended 50/50) and repaints it lightly at full quality, so the result keeps real skin texture. A face-recognition model (InsightFace) reads each star's face as an "identity" and a photoreal image model (Stable Diffusion 1.5, Realistic Vision, with IP-Adapter FaceID) repaints the blend toward a mix of the two. Free models, CPU only, about 2 minutes a face. (`LCM=1` is a faster mode, but it makes faces look airbrushed.)
     **`STYLE=studio` (used for the current set)** repaints the whole picture instead (`STRENGTH=0.72`) as a fresh studio portrait: a new pose, plain backdrop, lighting and clothes. That way no merge carries over the hair, background or framing of either star's well-known photo, so the face alone has to give them away. The prompt always describes the pair's skin tone, so darker pairs stay true to it. About 5–10 minutes a face.
- **`tools/make-mash-set.py` builds the whole set**, with two rules so friends can actually spot both people:
  - **Same complexion only.** Every person has a complexion rating from 1 to 6 (`tools/merge-skin.json`), and only people within one step of each other are paired. Mixing very different skin tones never looks like a real person, and the AI always drifted to one of them.
  - **The balance gate.** The face-recognition model scores how much the painted face looks like each star. Both scores must be strong (0.22 or more) and within 0.08 of each other. The picture starting from one star's head pulls toward that star, so the AI's identity mix starts leaning the other way, and every try steers it toward whoever is missing. If it still leans after four tries, it starts again from the other star's head; if that fails too, the pair is dropped.
  - People used least are paired first, so everyone turns up about as often, and no pair repeats. Work is saved as it goes in `public/faces/next/` (`MASH_NEXT=studio` uses `public/faces/studio/`; neither is committed), so the job can be stopped and resumed; the finished set replaces `public/faces/merges/` in one go.
- 118 studio-style merges are in `public/faces/` (`tools/make-mash-set.py <models> <photos>` with `STYLE=studio STRENGTH=0.72 TARGET=120 MASH_NEXT=studio`): every pair the same or a neighbouring complexion and within the balance gate. The builder made 120; two were taken out by eye (a side profile and a face cropped too tight). Each room works through them without repeats.
- **Faces you've seen aren't shown again:** your browser remembers every pair you've been shown (`partynight-seen-faces` in local storage) and sends the list when you create, join or start a daily. The server picks pairs nobody in the room has seen first, and only repeats once the room has seen them all.
- Photos are each person's lead Wikipedia photo (freely licensed). `tools/merge-skip.json` lists people whose photo doesn't merge well (sunglasses, a microphone, a hand, a turned head); give them a better photo to bring them back.

### The finale vote

After the standings before the last slot, everyone votes on how the night ends: **🃏 Final Hand** or **⭐ Bonus Stars**. Two big cards split the screen; tap one (or press ← / →) and your character drops in under it for everyone to see. You can switch until the 15 seconds run out (or everyone has voted). The winning card lights up gold and the other fades out; a tie is settled with a coin flip. The host can close the vote early.

### Bonus Stars (finale option)

Like the end of a party board game: awards for what everyone did all night, each worth real points, so whoever's behind can still steal it. Five awards are handed out one at a time. Each one shows everyone's number for it as a bar (with a drumroll), then the star goes to the winner with a fanfare.

- **Awards come from the whole show:** Minigame Star (most games won), So Close (most second places), Big Game Hunter (best single game), Steady Eddie (above the room average the most), Comeback Kid (most places climbed since halfway), Underdog (fewest points), Big Brain (quiz games), Quick Hands (action games), Eagle Eye (most Odd One Out finds), Money Ball (closest Ballpark guesses), Buzzer Beater (most first answers in Earworm and Face Mash), Last One Standing (won Spelling Bee or Clout), Fastest Fingers (Keyboard Derby speed), Touchdown Machine and Brick Wall (TO DA HOUSE! touchdowns and tackles), Perfect Pitch (spot-on notes), Fortune Teller (best tracks in Track Record) and the Lucky Star (completely random).
- Only awards somebody clearly earned are picked (not ones everyone tied on), five per show, chosen at random so every finale is different. Ties share the star.
- Each award is worth the same: about 12% of the average score (between 150 and 800 points).

### Final Hand (finale option): Texas Hold'em for your points

The poker finale: you play Texas Hold'em against each other with the points you've made.

- **Two hands.** Everyone sits around a 3D felt table under a hanging lamp, with a chip stack as tall as their chips. Each hand starts with an ante (5% of your stack; **double antes** on the second hand), and you're dealt two cards only you can see (they come privately from the server). Five shared cards come out in the middle: the flop (3), the turn and the river.
- **Everyone moves at once, in secret.** On each street (pre-flop, the flop, the turn) you pick **Fold, Check or Bet** (any amount: slider, ½ pot, pot or **All in**), 16 seconds. Nobody sees your move until everyone's in, then all the moves flip over at once. If somebody bet more than you, you get 11 seconds to **Call** or **Fold**. Anything nobody matched comes back.
- **Big moments:** a red **ALL IN** banner when someone shoves; when it comes down to a showdown, the **SHOWDOWN** banner drops, everyone's cards flip over on the table **with their odds of winning** over their heads (like poker on TV), then the rest of the board comes out one card at a time. The winning five cards light up gold, the pot slides over to the winner and they cheer. If everyone else folds, the last one standing takes it without showing.
- **Fair for everyone:** side pots mean you can only win from each player what you put in yourself, and ties split. Short on points? You play with 100: the house covers it, so you can win with it but a loss never takes you below zero.
- What you won or lost is added to your final score, so the leader can blow it and someone behind can steal the win. In practice mode the bots bet on how strong their hand is, bluff now and then, and call when the price is right.

- **Keep your cards to yourself:** your two cards sit face down; hold them (or the P key) to peek, so a friend looking at your screen (or a screen share) can't read your hand. The pot is shown big in the middle of the screen, and everyone's seat faces the table.

Hands are scored by `public/js/shared/poker.js` (best five of seven, plus the odds), shared by the server and the browser; the table is `public/js/poker3d.js`.

### Game 5: Earworm

A song starts playing for everyone at the same moment, and you type who it belongs to as fast as you can:

- **Volume slider** at the top (songs come in loud): it starts at half and is remembered on your computer.

**219 songs** in four categories, all popular picks:

- **WWE entrance themes (33):** "Whose entrance theme is this?" (Stone Cold, The Undertaker, John Cena, The Rock, Seth Rollins, Becky Lynch, Rhea Ripley, Cody Rhodes, The New Day, Ric Flair and more)
- **Pop, rock and hip-hop hits (135):** "Who sings this?" (The Weeknd, Taylor Swift, Beyoncé, Michael Jackson, Drake, Billie Eilish, Bruno Mars, Queen, Eminem, Harry Styles, Doja Cat and more)
- **TV themes (27):** "What show is this theme from?" (Friends, Fresh Prince, SpongeBob, Stranger Things, Seinfeld, Cheers, Breaking Bad, Rick and Morty, Dragon Ball Z and more)
- **Movie themes (24):** "What movie is this from?" (Star Wars, Harry Potter, Jurassic Park, Titanic, Rocky, Ghostbusters, Top Gun, Frozen, James Bond, Jaws and more)

Each show plays 5 songs, mixed across categories, never the same song (or two versions of one) twice in a show, and a room doesn't repeat songs until it has gone through them all, for up to 20 seconds each. A correct guess scores up to 150 points (faster scores more), and the first correct player gets a +50 bonus. Nicknames, full names and small typos count ("big show", "Paul Wight", "the undertaker", "jon cena"). Wrong guesses just say "Nope" and you can keep trying. When everyone has it, or time runs out, the record flips to the album art and the answer. The host's button skips the current song.

**Where the music comes from:** each song is a free 30-second preview from Apple's iTunes catalog, the same previews music stores play. The server finds the song, downloads the preview and streams it to players from its own address, so no title, link or video ever shows on screen. Apple allows about 20 searches a minute, so the server keeps spare songs in reserve, skips any that won't load, and remembers lookups in `.song-cache.json` (not committed).

The server needs to reach `itunes.apple.com`, `audio-ssl.itunes.apple.com` and the album-art host `is*-ssl.mzstatic.com`. Normal hosting allows that. Behind a corporate proxy, start Node with `NODE_USE_ENV_PROXY=1`. **It doesn't depend on Apple answering searches:** Apple blocks song searches from most cloud servers, so `song-index.json` ships every song's preview link already looked up, and the server only fetches the audio. If a clip still won't download, it tries again once and then hands the browser Apple's preview link directly. Songs are listed in `songs.js`: add one with its category, the answer, a search term and a bit of text that must appear in the right recording's artist or title.

## Look and feel


The lobby is a theater stage: velvet curtains, a gold-trimmed valance, slowly sweeping spotlights and the odd camera flash from the dark audience. The cast stands in the open gap between the two side panels (measured on screen, so nobody is covered at any window size), and the join code, invite link, player count and Start button share one bar along the bottom. Each game's announcement has three bands that never overlap: the title, a 3D picture sized to fit, and the countdown with how to play.
The site uses the **After Hours** style, built for a night in with friends: dark by default (there's still a light theme), calm surfaces with thin borders and soft shadows, one gold accent, and no tilted stickers. Titles and buttons use **Bricolage Grotesque** and everything else uses **Inter**. Both load from Google Fonts. The 3D lobby stage is dark with a gold rim and marquee bulbs.

**The podium** is a full awards ceremony on the theater stage: gold, silver and bronze pedestals with medals (the gold one in a laurel wreath) and gold nameplates, a light-bulb marquee over the stage that names the champion with chasing bulbs, a red carpet with brass posts and velvet ropes, two big spinning gold trophies, flower bouquets, balloons in everyone's colors drifting up, fireworks bursting on both sides, gold sparkles swirling around the winner, spotlights and confetti. The top three walk on and hop onto their pedestals; everyone else stands beside them.

If a Spelling Bee recording is ever missing, the announcer falls back to the clearest American voice the browser has: Microsoft Edge's "Natural" voices (Aria, Jenny, Ava) first, then macOS's Samantha, then Chrome's "Google US English".

### 3D characters you design yourself

Every player is a **Noodle**: a tall rubber-hose cartoon character with noodle arms, white gloves and skinny legs, drawn with Three.js (`public/vendor/`, MIT license) in a toon style with ink outlines.

**Make it yours:** while everyone waits in the lobby, a panel on the left lets each player customise their blob. Every option button shows a picture of *your* blob wearing it, with face options shown close up:

- 🎨 **Color**: 12 colours, one per player (taken colours are greyed out)
- 🫧 **Build**: round (regular), tall (lanky), squishy (short and stocky), bean (curvy)
- 👀 **Eyes**: big, dots, happy, sleepy, angry, wink, googly, cyclops, hearts, stars
- 👄 **Mouth**: smile, grin, open, shocked, smirk, tongue out, meh
- 🦷 **Teeth**: none, buck teeth, gap tooth, braces, gold tooth, fangs, snaggle tooth
- 🎩 **Hat**: party hat, cap, crown, top hat, beanie, cowboy, chef, viking, propeller (it spins), headphones, halo (it floats), flower, antenna, bow, horns, leaf
- 🕶️ **Face**: specs, shades, star glasses, monocle, eyepatch, mustache, big blush (on a cyclops, glasses become one centered lens)
- 👟 **Shoes**: bare feet, sneakers, boots

**How the characters move:** each leg has a hip and a bending knee with its own shoe, so characters really walk: one foot in front of the other, knees bending, arms swinging opposite the legs and a gentle bob, with the step timed to the distance covered so feet don't slide. Walkers steer around each other and curve in front of the row instead of walking through people. In Niche each pilot sits in a seat in the cockpit (knees bent, hands on knees) inside the glass dome. In the lobby people now and then wander a step or two toward the audience (only to a free spot) and stroll back. At the finale the top three walk on from the wings (third, second, then the winner jogging in) and hop up onto their pedestals while everyone else walks in beside them. Moods: the biggest scorer of a round and the overall winner cheer with happy bounces, and whoever is in last place slumps, head hung and arms dangling.

There's also a 🎲 "Surprise me" button. Changes show up on the 3D stage for everyone instantly, and your Noodle does a little hop each time. Noodles sway, wave now and then, and throw both arms up when they jump or win. Your Noodle gets a pink ring on the stage and the camera leans toward it. Your look and colour are saved in your browser and come with you to the next game. They appear everywhere: the player tray, the race track, standings and the podium. The server only accepts real options (`public/js/shared/looks.js` lists them all).

**Other 3D scenes:**

- **Lobby:** everyone stands on a round stage with chasing lights, bobs, blinks and follows your mouse; click a character to make it jump and spin.
- **Game intros:** a 3D prop for each game: a pencil drawing a chart, a crowd of blobs with one odd one, a spinning gem, a keyboard with a checkered flag, a rocking balance scale, and a spinning record.
- **Standings:** after every game the standings are a moment, not a chart. Everyone starts in last game's order on a column as tall as their old score; the columns grow to the new totals, then whoever moved **swaps places** (climbers hop across in front, fallers behind), their rank badge flips and a big **▲2** or **▼1** pops up. Then a headline lands with a sound, picking the biggest story: **"👑 Ava takes the lead!"**, **"🚀 Leo climbs 2 spots to 2nd"**, **"📉 Mia drops to last"** or the leader holding on, with how far ahead they are (or "it's neck and neck"), plus a line just for you ("You dropped to 3rd ▼1"). Climbers cheer; fallers slump.
- **Final:** an awards ceremony on the theater stage: round, fluted pedestals in gold, silver and bronze with gold trim and a medal (with ribbon) on the front of each, a spotlight beam on each of the top three, the sweeping theater lights and camera flashes, the winner bouncing and 3D confetti.

If a browser can't do 3D, those screens fall back to flat versions. **No hardware acceleration?** The game notices a software renderer (or a low frame rate) and switches every 3D scene to a light mode: lower resolution, no antialiasing and no shadows, with a tip to turn hardware acceleration on in the browser settings.

**Timers stay fair:** each browser measures its clock against the server's several times and keeps the most reliable reading, so a slow connection can't eat into anyone's answer time.

**Detail:** every hat and extra is built with real construction and painted textures: a knitted beanie with a ribbed cuff and a fluffy pom-pom, a stitched six-panel cap with a button and a star patch, a gold crown with faceted gems over a velvet cap, a felt top hat with a satin band and bow, a leather cowboy hat with a pinched crown and studded band, a riveted viking helmet with a nose guard and ridged horns, a spring antenna with a glowing bulb, a glowing halo with sparkles, padded headphones, and more. Teeth are rounded and shiny (braces have brackets on a wire, the gold tooth sparkles, fangs curve), glasses have frames, lens glare and arms that run back to the ears, the monocle has a chain, the mustache is a curled handlebar. Eyes have coloured irises and two catchlights, gloves have stitched fingers, sneakers have laces and treads, boots have laces. Shading is a crisper four-band toon with a rim light, and heads and bodies have a soft glossy highlight.

### Full-screen games

During play there are no boxes. Each game fills the screen under a small floating heads-up display (the game name and a countdown ring), and a tray along the bottom shows every player's avatar with a speech bubble: what they're doing, ✓ when they're done, and their points at the reveal. Niche shows one big question at a time, Odd One Out's field takes the shape of your window, and results show as player cards instead of tables.

It opens in the light style, and the sun/moon button switches to a dark version that remembers your choice. The other two title screen ideas are still at `/prototypes/`.

## Adding to it

- **Charts** for Track Record live in `datasets.js`. Each has a `source`, a `link` to the data and a checked `fact`; check any new chart against its source before adding it.
- **Mini-games**: each one is an entry in `MODES` in `server.js` (setup, what players see, what they send, scoring) plus a file in `public/js/` that registers in `A.modes`. The order of the show is `LINEUP` in `server.js`.

## Practice mode (one device, computer players)

`node tools/build-practice.js` builds `practice/dist`: the same game with its server running inside the page, so it works as a plain static page (for example a Claude artifact). You play against three computer players (Robo Rita, Beep Boop Bob and Captain Byte, from sharp to sloppy) who play every game through the real rules.

- Games: Track Record, Odd One Out, Niche, Ballpark, Clout, Keyboard Derby, Spelling Bee, Pitch Finder, TO DA HOUSE!, Fair Split and Face Mash. Earworm is left out because a static page can't fetch the song previews.
- Face Mash uses the photos of the week the page was built, built into the page. Rebuild to get the next week's faces.
- Files: `practice/shim.js` (the in-page server and request handling), `practice/bots.js` (the computer players), `tools/build-practice.js` (the build).
- The Spelling Bee clips are packed into one file (`audio/bee-pack.json`) for the practice page, which can hold at most 512 files; the page unpacks them when it loads.


## Settings for testing

- `ANSWERS_LINEUP=tune` (or any comma-separated list of `drawline,oddone,niche,ballpark,clout,typerace,spell,pitch,hockey,kickoff,slice,faces,tune`) runs only those games.
- `ANSWERS_FINALE=poker` or `ANSWERS_FINALE=bonus` skips the finale vote and plays that one.
- `ANSWERS_DEBUG=1` puts Earworm and Face Mash answers into the live data so automated tests can type them. Never use it for a real game.

## Files

- `server.js`: rooms, the show's flow, timers, mini-game rules and scoring, using Server-Sent Events for live updates
- `datasets.js`: charts for Track Record
- `public/index.html`, `public/style.css`: all screens and both themes
- `public/js/app.js`: connection, lobby, intros, standings and podium
- `public/js/drawline.js`, `public/js/oddone.js`, `public/js/niche.js`, `public/js/slice.js`: the mini-games
- `public/js/shared/objects.js`: Fair Split's objects and weighing maths, used by both the browser and the server
- `public/js/shared/draw-objects.js`: drawing the objects, the cutting mat and the balance scale
- `niche-prompts.js`: Niche questions, answers and page views (made by `tools/build-niche.js` from `tools/niche-sources.js`)
- `songs.js`, `itunes.js`: Earworm's songs, and finding and streaming their previews
- `public/js/tune.js`: Earworm's screen, audio and visualizer
- `passages.js`, `public/js/typerace.js`: Keyboard Derby's passages and race screen
- `spelling-words.js`, `public/js/spell.js`: the Spelling Bee's words and screen
- `ballpark-questions.js`, `public/js/ballpark.js`: Ballpark's questions (with sources) and screen
- `clout-data.js`, `tools/clout-topics.js`, `tools/fetch-clout.js`, `public/js/clout.js`: Clout's numbers, topics, the refresh script and the screen
- `public/js/vote.js`: the finale vote and the Bonus Stars awards (the awards themselves are picked in `server.js`)
- `public/js/poker.js`, `public/js/poker3d.js`, `public/js/shared/poker.js`: Final Hand's screen, 3D table and hand scoring
- `public/js/pitch.js`: Pitch Finder's meter and sound
- `public/js/kickoff.js`: TO DA HOUSE!'s field, players and keyboard controls (the play runs in `server.js`)
- `public/js/hockey.js`: Air Hockey's table, smoothing and mouse controls (the physics lives in `server.js`)
- `people.js`, `wiki.js`, `public/js/faces.js`: Face Mash's people, photo fetching and the face blending
- `public/prototypes/`: title screen prototypes
- `public/js/boot.js`: title screen, menu and buttons
- `public/js/stage3d.js`: the 3D characters and scenes (lobby, intros, standings, podium)
- `public/js/customize.js`, `public/js/shared/looks.js`: the lobby's "Make it yours" panel and the list of every character option
