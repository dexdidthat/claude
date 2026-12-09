# Sublevel B7

A 3D home for all the projects, seen in first person. You open on the badge reader beside the elevator with your badge in front of you. Drag the badge to the reader, type your code, and the doors open and take you down to B7: an office floor where every project has a desk and a worker. Sit down at a desk to read the project's file, or talk to the worker and give them an order: they go and do it in Claude Code.

It is built for a computer. On a phone, hold it sideways; held upright it asks you to turn it.

## Clocking in

Drag your badge onto the reader's pad and let go (or click the reader, or press Space). It reads the badge and its screen asks for your clock-in code. Type it and press Enter: the dots appear on the reader's own screen. Get it right and the light turns green, it prints the time you clocked in, and it asks **Stay clocked in here? YES / NO**. Then you turn to the elevator, the doors open, and you glide in and ride down. Three wrong codes lock the reader for a while, and the lockout doubles each time after that. Esc at the code takes you back to the badge.

The code is not a check in the page that someone could skip. Every project, link and screenshot is sealed in `vault.json` with AES-256, and the code is the key (PBKDF2-SHA256, 600,000 rounds). Until the code is right, the page holds no project names, no links and no pictures, and the office floor is not even built. The code ignores capital letters and spaces at the ends.

- **YES** at the reader saves the key in this browser, so after that your badge alone opens the door. Say NO on any computer that isn't yours.
- **Clocking out**: on B7 there is a second reader beside the elevator. Scan your badge there and choose YES: it forgets this device and sends you back up to the lobby.
- Use a long code (four or more random words). Anyone can download `vault.json` and guess at it offline, so a short code can be found.

### After you change a project, or to change the code

`projects.js` and `shots/` are the source; the site only reads `vault.json`. After editing them, seal it again:

```
B7_CODE='your clock-in code' node office/tools/seal.mjs
```

Give a new code here to change it. Everyone, including you on other devices, then needs the new code once.

Never host `projects.js` or `shots/` with the site: they are the unsealed copy. The hosted site needs only `index.html`, `style.css`, `main.js`, `vault.js`, `staff.js`, `textures.js` and `vault.json`.

## Add a project

Add an entry to `projects.js` (with a `worker` name, a `look` and a `brief`), then seal it again (above). A new worker sits down at the next desk with your colour on their tie, your project's name on the desk plaque and your project's lines scrolling on their monitor. There is always at least one empty desk; when the last one fills, a new pod of four appears, and the directory on the wall lists it with its number key.

Entries marked `draft: true` show a note that the text is still a placeholder. The YouTube Shorts Maker and plug.dj entries are still drafts: write their real descriptions and add links (plug.dj also needs to say where its code lives, in its `brief`).

### Real screenshots on the monitors

Put screenshots of a project in `shots/` and list them in that project's `shots`. The worker's monitor flips between the screenshots and the typing, and when you sit at the desk the file on the monitor shows them beside the description, one after another. Phone screenshots (tall) and wide game shots both fit. The first link in `links` is the project's open button, so point it at the live project (for example its claude.ai artifact link).

What's there now: Muscle Man's Home, Workouts and live-workout screens (taken from the current app) and six Party Night minigame cards (taken from the Party Night artifact).

## The workers, and giving them orders

Every project has a person at its desk: Gus (Muscle Man), Petra (Party Night), Lyle (the betting bot), Wendell (the Shorts Maker), Ines (this office) and Rosa (plug.dj). Each one is a **scheduled task in Claude Code** named `B7 · <Name> …`, holding that worker's standing instructions (the `brief` in `projects.js`): which branch and folder their project lives in, to check their work in a browser, never to touch saved data, to push only to the project's branch and never to main.

Look at the worker and press **E** (or click them): they swivel round in their chair and you talk face to face. What they say appears in a speech bubble over their head, what you say in a green bubble at the bottom right, and the text box sits at the bottom of the screen (at the top on a phone held sideways). **Walk away** or Esc ends the chat. The tag above the bubble says whether they are on shift, with **Watch the shift ↗** and the night shift switch. The same conversation is on the monitor's TALK tab when you sit at the desk (click the chair or the monitor, then **T**). Type and press Enter: the worker answers in character, through Claude. You can ask them anything, not just about their project: what they're working on, what the other desks are, or any ordinary question. They know the whole floor, so a friend who has never seen it can walk up to anyone and ask what's going on. Only the owner's orders get put to work. Ask about the project, or tell them what to change. When you ask for a change they write it up as an order card (in the bubble, or on the screen at the desk); **PUT TO WORK (Y)** sends it, **NOT YET (N)** drops it. You can also just type an order when Claude can't chat from where you are.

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
- Phone, sideways: drag the left side of the screen to walk, drag the right side to look, tap things to use them. Tap twice to skip the ride.

## Running it

No build step. Serve the folder (`python3 -m http.server` from the repo root, then open `/office/`). Three.js r160 and its post-processing add-ons load from jsDelivr. If the frame rate drops, the floor turns off ambient occlusion first, then lowers the resolution, then turns off bloom. All sound (elevator hum, doors, ding, keyboards) is made in the browser with Web Audio, so there are no audio files.

## Files

- `index.html`: the page: the 3D view, the title screen, and the hidden field your code is typed into
- `vault.js`: opens the vault (the code, the saved key, the lockout)
- `staff.js`: the workers' line to Claude: chat, orders, hiring and night shifts through the Claude Code Remote connector
- `vault.json`: the sealed projects (what the site reads)
- `tools/seal.mjs`: seals `projects.js` and `shots/` into `vault.json`
- `style.css`: the interface
- `main.js`: the lobby, the readers and your badge, the elevator, the office, workers, monitors, the directory, sound, controls and the post-processing (ambient occlusion, bloom, film grade)
- `textures.js`: every surface texture (carpet tiles, plaster, ceiling tiles, laminate, cubicle fabric, CRT plastic, brushed steel, rubber, marble, walnut, cloth, hair), made from noise in the browser
- `shots/`: screenshots of the projects
- `projects.js`: the list of projects and your badge (edit this, then seal)
