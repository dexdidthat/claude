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
//   screen      what the monitor shows: code, ticker, grid or video
//   description a few sentences
//   highlights  bullet points
//   stack       tools and languages
//   links       [{ label, url }]
//   draft       true while the text is a placeholder you still need to write
//   lines       what the worker types on screen

export const PROJECTS = [
  {
    id: 'muscle-man',
    code: 'MM-01',
    name: 'Muscle Man',
    tagline: 'Workout tracker with a 3D body scan and a coach.',
    status: 'Active',
    color: '#e8553d',
    screen: 'grid',
    description:
      'A phone-first workout tracker. A 3D body lights up the muscles you train today, a coach rotates your accessory lifts every two weeks, and the progression rules tell you when to go for a new max and when to back off.',
    highlights: [
      'Any split on the weekdays you pick: PPL, Upper/Lower, Full Body and more',
      'Tap-only sets: Got it or Missed, no typing mid-workout',
      'Optional AI coach plans each 2-week block with Claude',
      'Profile with ranks, streaks, PR trophy case and body-weight trend',
    ],
    stack: ['JavaScript', 'Three.js', 'Claude API', 'No build step'],
    links: [{ label: 'Code on GitHub', url: 'https://github.com/dexdidthat/claude' }],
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
    id: 'daily-game',
    code: 'DG-02',
    name: 'The Daily Game',
    tagline: 'One new puzzle every day.',
    status: 'Building',
    color: '#f2c14e',
    screen: 'grid',
    description:
      'A daily puzzle that everyone plays on the same day, with a streak and a result you can share.',
    highlights: ['New puzzle every day', 'Streaks and shareable results'],
    stack: ['JavaScript'],
    links: [],
    draft: true,
    lines: [
      'seed = hash(today)',
      'puzzle = generate(seed)',
      'share = grid.map(toEmoji)',
      'streak = played.yesterday ? +1 : 1',
      'check(guess, answer)',
    ],
  },
  {
    id: 'trading-bots',
    code: 'TB-03',
    name: 'Trading Bots',
    tagline: 'Automated strategies, backtested before they trade.',
    status: 'Active',
    color: '#3fbf7f',
    screen: 'ticker',
    description:
      'A set of trading bots: each strategy is backtested on history, then watched on live data with position limits.',
    highlights: ['Backtesting on historical data', 'Position and loss limits', 'Live signal log'],
    stack: ['Python'],
    links: [],
    draft: true,
    lines: [
      'signal = ema(9) > ema(21)',
      'risk = equity * 0.01',
      'backtest(strategy, "2y")',
      'if drawdown > max_dd: halt()',
      'order.limit(px, qty)',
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
      'The site you are standing in. You ride the elevator down, the doors open, and every project has a desk and a worker who never stops typing. Add a project to office/projects.js and a new worker sits down.',
    highlights: [
      'Elevator ride with sound, made in the browser',
      'Walk the floor: drag to look, WASD or tap the floor',
      'Click a desk to read its file; link straight to one with #project-id',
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
