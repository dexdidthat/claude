// Every desk on the floor comes from this list. Add a project and a new worker sits down.
// There is always at least one empty desk waiting for the next one.
//
// Fields
//   id          short name used in the link (office/#muscle-man)
//   code        the badge on the desk
//   name        project name
//   tagline     one line under the name
//   status      Active, Building, Shipped, Paused or Idea
//   color       the worker's tie, the desk glow and the screen accent
//   screen      what the monitor shows between screenshots: code, ticker, grid or video
//   shots       real screenshots of the project (files in office/shots/). The worker's monitor
//               flips through them, and they show at the top of the project's file.
//   description a few sentences
//   highlights  bullet points
//   stack       tools and languages
//   links       [{ label, url }]; the first one is also the "Open" button on the monitor
//   draft       true while the text is a placeholder you still need to write
//   lines       what the worker types on screen
//
// This file and shots/ are the private source. The site never loads them: after any change,
// lock them into vault.json with  B7_CODE='your code' node office/tools/seal.mjs

// printed on your badge at the door (visible before you clock in)
export const BADGE = { name: 'Dex', number: 'B7-0001', role: 'Ongoing Projects' };

export const PROJECTS = [
  {
    id: 'muscle-man',
    code: 'MM-01',
    name: 'Muscle Man',
    tagline: 'Workout tracker with a 3D body scan and a coach.',
    status: 'Active',
    color: '#3cf08f',
    screen: 'grid',
    shots: ['shots/muscle-home.jpg', 'shots/muscle-workouts.jpg', 'shots/muscle-workout.jpg'],
    description:
      'A phone-first workout tracker. A 3D body lights up the muscles you train today, a coach rotates your accessory lifts every two weeks, and the progression rules tell you when to go for a new max and when to back off.',
    highlights: [
      'Any split on the weekdays you pick: PPL, Upper/Lower, Full Body and more',
      'Tap-only sets: Got it or Missed, no typing mid-workout',
      'Optional AI coach plans each 2-week block with Claude',
      'Profile with ranks, streaks, PR trophy case and body-weight trend',
    ],
    stack: ['JavaScript', 'Three.js', 'Claude API', 'No build step'],
    links: [
      { label: 'Open Muscle Man', url: 'https://claude.ai/artifact/Tu7hj5vjN7w6sJXtRHoemP' },
      { label: 'Code on GitHub', url: 'https://github.com/dexdidthat/claude' },
    ],
    lines: [
      'bench.next = round(e1rm * 0.82, 2.5)',
      'if (reps >= top) weight += step',
      'streak.weeks++  // week finished',
      'scan.highlight(["lats","biceps"])',
      'coach.block(2).rotate(accessories)',
      'pullups < 5 ? assisted : strict',
    ],
  },
  {
    id: 'party-night',
    code: 'PN-02',
    name: 'Party Night',
    tagline: 'Party games with friends, plus new daily games every day.',
    status: 'Building',
    color: '#ff4fa3',
    screen: 'grid',
    shots: [
      'shots/party-poker.jpg', 'shots/party-hockey.jpg', 'shots/party-typerace.jpg',
      'shots/party-gavel.jpg', 'shots/party-ballpark.jpg', 'shots/party-who.jpg',
    ],
    description:
      'A party game that runs in the browser. Host a party or join with a code and play minigames together as little 3D characters, or play the Daily Games on your own: new puzzles every day, with a day streak and your best scores.',
    highlights: [
      'Multiplayer: host a party or join with a code',
      'Daily Games: new puzzles every day, with streaks',
      'Minigames like poker, air hockey, a type race, an auction and a guess-how-many jar',
      'A practice version with bots, so you can play alone',
    ],
    stack: ['JavaScript', 'Three.js', 'Web Audio'],
    links: [{ label: 'Play the practice version', url: 'https://claude.ai/artifact/LHFoMRSF51tZUeDtM9C46p' }],
    lines: [
      'room = host()  // share the code',
      'daily = gamesFor(today)',
      'streak = playedYesterday ? +1 : 1',
      'gavel.bid(player, 12)',
      'jar.guess(1000)',
      'typerace.finish(wpm)',
    ],
  },
  {
    id: 'betting-bot',
    code: 'BB-03',
    name: 'Basketball Betting Bot',
    tagline: 'An automated basketball betting system for Kalshi.',
    status: 'Paused',
    color: '#ff8a2a',
    screen: 'ticker',
    description:
      'An automated basketball betting system. It reads the crowd consensus, builds parlays and runs bets in paper mode automatically; real-money bets are placed by hand in the Kalshi app.',
    highlights: [
      'Crowd consensus and parlay logic',
      'Paper mode runs on its own',
      'Real money placed manually in the Kalshi app',
      'Automatic placement waits on network access to Kalshi',
    ],
    stack: ['Kalshi'],
    links: [],
    lines: [
      'edge = consensus - market_price',
      'parlay = pick_legs(games, n=3)',
      'mode = "paper"',
      'log(bet, odds, stake)',
      'if edge > min_edge: queue(bet)',
    ],
  },
  {
    id: 'shorts-maker',
    code: 'YT-04',
    name: 'YouTube Shorts Maker',
    tagline: 'From idea to finished vertical video.',
    status: 'Building',
    color: '#ff3b5c',
    screen: 'video',
    description:
      'Turns a topic into a finished Short: script, voiceover, captions and cuts, rendered in 9:16.',
    highlights: ['Script and hook writing', 'Voiceover and burned-in captions', 'Renders 9:16 video'],
    stack: ['Python', 'FFmpeg', 'Claude API'],
    links: [],
    draft: true,
    lines: [
      'hook = write_hook(topic)',
      'vo = tts(script)',
      'captions.burn(words, style="pop")',
      'render(1080, 1920, fps=30)',
      'cut.every(1.8s)',
    ],
  },
  {
    id: 'the-office',
    code: 'HQ-05',
    name: 'Sublevel B7',
    tagline: 'This floor. The place all the projects live.',
    status: 'Active',
    color: '#5aa9e6',
    screen: 'code',
    description:
      'The site you are standing in. Clock in with your badge at the reader, ride the elevator down, and walk the floor in first person. Every project has a desk and a worker who never stops typing; sit down and they roll aside so you can read their screen.',
    highlights: [
      'Badge and clock-in code at a reader on the wall; the projects are encrypted until then',
      'First person: WASD to walk, the mouse to look, E to use',
      'Elevator ride with sound, all made in the browser',
      'Monitors flip through real screenshots of each project',
    ],
    stack: ['Three.js', 'Web Audio', 'No build step'],
    links: [{ label: 'Code on GitHub', url: 'https://github.com/dexdidthat/claude' }],
    lines: [
      'elevator.descend("B7")',
      'doors.open()',
      'for (p of PROJECTS) seat(worker(p))',
      'worker.type(forever)',
    ],
  },
];
