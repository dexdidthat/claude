# Sublevel B7

A 3D home for all the projects, seen in first person. You open on the badge reader beside a round bank-vault door with your badge in front of you. Drag the badge to the reader, dial the vault's combination, pull the wheel, and the door swings open on the elevator that takes you down to B7: an office floor where every project has a desk and a worker. Sit down at a desk to read the project's file, or talk to the worker and give them an order: they go and do it in Claude Code.

It is built for a computer, and works on a phone held either way: the view widens on a tall screen, and the vault's dial always fits, with its plate and the line of help.

## Clocking in

Drag your badge onto the reader's pad and let go (or click the reader, or press Space). It reads the badge, and you turn to the vault door over the elevator: the dial fills your view, with an engraved plate and a lamp for each step under it, and the wheel beside it.

Dial it like a real safe. Turning left (counter-clockwise) brings bigger numbers to the index at the top; the magnifier over the index shows the exact number.

1. **Turn left** to the first number and stop.
2. **Turn right**: let the second number pass the index once, then stop on it the second time it comes round.
3. **Turn left** to the third number and stop the first time you reach it.
4. **Pull the wheel.**

Every change of direction ends a step, so overshooting means starting again: turn left and the lamps reset to step 1. Its lamp blinks while you turn; on step 2 it stops blinking once you've gone a full turn, which is when your number can come round the second time. Each full turn makes a soft clunk as the lock picks up a wheel.

Turn the dial by dragging around it (anywhere on the screen), with ← and → for one number (Shift for five), or with the mouse wheel. Enter, E or Space pulls the wheel, or click it; once the dial is set a **Pull the wheel** button appears too (on a phone the wheel can be off the side of the screen). Esc steps back to the badge.

Get it right and the wheel spins, seven chrome bolts draw back one after another, and the reader beside the door prints your clock-in time and asks **Stay clocked in here? YES / NO**. Then the door swings open on its hinge, the elevator behind it dings and opens, and you ride down. A wrong combination stops the wheel dead. Three wrong ones put the vault on a time lock for a while, and the lockout doubles each time after that.

The combination is not a check in the page that someone could skip. Every project, link and screenshot is sealed in `vault.json` with AES-256, and the combination is the key (PBKDF2-SHA256, 600,000 rounds). Until it is right, the page holds no project names, no links and no pictures, and the office floor is not even built. The page can't even tell which number is wrong: it only tries all three together as the key.

- **YES** at the reader saves the key in this browser. After that your badge alone opens the vault: the dial spins itself and the door opens. Say NO on any computer that isn't yours.
- **Clocking out**: on B7 there is a second reader beside the elevator. Scan your badge there and choose YES: it forgets this device and sends you back up to the lobby.
- **How strong it is:** three numbers from 0 to 99 make a million combinations. That is plenty against someone at the door, but `vault.json` can be downloaded and guessed at offline, and a fast computer with a good graphics card could try all million in well under a day. So keep the artifact private (it is, unless you share it). Before sharing it, add more numbers to the dial (each one makes it 100 times harder).

### After you change a project, or to change the combination

`projects.js` and `shots/` are the source; the site only reads `vault.json`. After editing them, seal it again:

```
B7_CODE='dial 12-34-56' node office/tools/seal.mjs
```

That is the combination 12, 34, 56, written exactly like that (`dial`, a space, three two-digit numbers joined with dashes). Give a new combination here to change it. Everyone, including you on other devices, then needs the new one once. Never commit the combination.

Never host `projects.js` or `shots/` with the site: they are the unsealed copy. The hosted site needs only `index.html`, `style.css`, `main.js`, `vault.js`, `staff.js`, `textures.js` and `vault.json`.

## Add a project

Add an entry to `projects.js` (with a `worker` name, a `look` and a `brief`), then seal it again (above). A new worker sits down at the next desk with your colour on their tie, your project's name on the desk plaque and your project's lines scrolling on their monitor. There is always at least one empty desk; when the last one fills, a new pod of four appears, and the directory on the wall lists it with its number key.

Entries marked `draft: true` show a note that the text is still a placeholder. The YouTube Shorts Maker and plug.dj entries are still drafts: write their real descriptions and add links (plug.dj also needs to say where its code lives, in its `brief`).

### Real screenshots on the monitors

Put screenshots of a project in `shots/` and list them in that project's `shots`. The worker's monitor flips between the screenshots and the typing, and when you sit at the desk the file on the monitor shows them beside the description, one after another. Phone screenshots (tall) and wide game shots both fit. The first link in `links` is the project's open button, so point it at the live project (for example its claude.ai artifact link).

What's there now: Muscle Man's Home, Workouts and live-workout screens (taken from the current app) and six Party Night minigame cards (taken from the Party Night artifact).

## The workers, and giving them orders

Every project has a person at its desk: Gus (Muscle Man), Petra (Party Night), Lyle (the betting bot), Wendell (the Shorts Maker), Ines (this office) and Rosa (plug.dj). Each one is a **scheduled task in Claude Code** named `B7 · <Name> …`, holding that worker's standing instructions (the `brief` in `projects.js`): which branch and folder their project lives in, to check their work in a browser, never to touch saved data, to push only to the project's branch and never to main.

Look at the worker and press **E** (or click them): you sit down at their desk with the chat open. At a desk you can also press **T**, or click **TALK TO …** on the monitor. Type and press Enter: the worker answers in character, through Claude. Ask about the project, or tell them what to change. When you ask for a change they write it up as an order card on the screen; **PUT TO WORK (Y)** sends it, **NOT YET (N)** drops it. You can also just type an order when Claude can't chat from where you are.

Sending an order runs the worker's scheduled task once with your order added, which starts a fresh Claude Code cloud session. It checks out the project's branch, does the work, tests it and pushes. While that runs the worker types faster and their monitor says **ON SHIFT** with the order. **WATCH THE SHIFT ↗** on the TALK tab opens the session. A worker without a task yet is hired by your first order (it creates the task).

**NIGHT SHIFT** turns on a second, nightly task for that worker: one small, safe improvement every night between about 2 and 7 am UTC, building on their `WORKLOG.md`. Turn it off the same way.

All of this only works when the office is open inside Claude (the artifact), with the **Claude Code Remote** connector: Claude asks you once to allow the page to use it and to ask Claude. Anywhere else the TALK tab says the phone lines are down, and the rest of the office works as before. Things to know:

- The sessions push to the project branches. They have no connectors, so they can't republish a live artifact (Muscle Man, the Party Night practice link): ask in a normal Claude chat to publish what a worker pushed.
- Every shift is a full cloud session and counts toward your usage. Night shifts run every night until you turn them off.
- The conversation at each desk is kept in this browser only.

## Getting around

- **WASD** (or the arrow keys) to walk, the **mouse** to look, **Shift** to hurry.
- **E** or a **click** uses what the dot in the middle is on: the reader, or a desk (you sit down).
- At a desk the monitor shows that project's file. Point at its buttons and click: open the project, the previous or next screenshot (or ← →), the previous or next desk, stand up. The mouse wheel scrolls long text. **E** stands you up. **T** switches to talking to the worker (Esc or Tab switches back).
- **1–9** takes you straight to that project's desk. The directory on the wall left of the elevator lists them, with a map.
- **M** turns the sound off and on. **Esc** pauses (it steps you back out of a desk or the reader first).
- **Space** skips the elevator ride.
- Link to a desk with its id: `office/#party-night` sits you at that desk once you've clocked in.
- Movement keys can't stick: held keys are forgotten whenever the window, tab or mouse capture changes, and when the keyboard stops repeating.
- If the page isn't allowed to capture the mouse (some embedded views), hold the button and drag to look instead, and click things directly.
- Phone: drag the left side of the screen to walk, drag the right side to look, tap things to use them. Tap twice to skip the ride.

## Running it

No build step. Serve the folder (`python3 -m http.server` from the repo root, then open `/office/`). Three.js r160 and its post-processing add-ons load from jsDelivr. If the frame rate drops, the floor turns off ambient occlusion first, then lowers the resolution, then turns off bloom. All sound (the dial's ticks, the bolts, the vault door, elevator hum, doors, ding, keyboards) is made in the browser with Web Audio, so there are no audio files.

## Files

- `index.html`: the page: the 3D view, the title screen, and the line of help under the dial
- `vault.js`: opens the vault (the combination, the saved key, the lockout)
- `staff.js`: the workers' line to Claude: chat, orders, hiring and night shifts through the Claude Code Remote connector
- `vault.json`: the sealed projects (what the site reads)
- `tools/seal.mjs`: seals `projects.js` and `shots/` into `vault.json`
- `style.css`: the interface
- `main.js`: the lobby, the vault door and its dial, the readers and your badge, the elevator, the office, workers, monitors, the directory, sound, controls and the post-processing (ambient occlusion, bloom, film grade)
- `textures.js`: every surface texture (carpet tiles, plaster, ceiling tiles, laminate, cubicle fabric, CRT plastic, brushed steel, rubber, marble, walnut, cloth, hair), made from noise in the browser
- `shots/`: screenshots of the projects
- `projects.js`: the list of projects and your badge (edit this, then seal)
