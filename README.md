# FIVE. Walking Arena

A big-screen display that turns a walking-pad workout into a game. It connects to the treadmill over Bluetooth, drives the belt speed, and throws sprints, voice coaching, kaiju and a living stadium track at you so you keep walking.

Built for a daily goal of a set distance (2.5–10 mi) plus a calorie target. It's designed for a large screen, and adapts to laptops, tablet-size windows and narrow windows.

## What it does

- **Live treadmill data and speed control.** It uses the standard Bluetooth Fitness Machine Service (FTMS), read through Web Bluetooth. It's been tested with a Urevo walking pad (`URTM059`). Treadmills without speed control run in "coach mode", where the app tells you what speed to set.
- **Workout modes:** Manual, Cruise, Spicy and Chaos. Each one drifts the speed and fires sprint events (Surge, Max Blast, Pyramid, Strobe, Mystery Box, Bounty) with combos and XP.
- **Finishing kick.** The last 0.3 mi of every mile is run at top speed.
- **SLOW button.** It drops the belt to 1.5 mph for 60 seconds.
- **Voice coach and narrator.** Motivational quotes are read aloud. Between them, a narrator gives live stats, hype lines and passages from Marcus Aurelius' *Meditations*.
- **Hype engine (Three.js).** 25 workout animations, plus the **Kaiju Squad**: 10 original kaiju that smash QUIT, LAZY, FEAR, EXCUSES and other enemies every few minutes.
- **Living stadium track:**
  - a camera that keeps changing shots: wide, chase, orbit, low, top-down and dolly;
  - **lava** during sprints;
  - **snow** in slow portions;
  - **gold** on the Golden Mile;
  - **cosmic** overtime after the goal.
- **Progress tracking:** XP, levels, badges, daily quests, mile splits, a personal-best ghost pacer, a streak calendar and a 6-month "don't break the chain" view.
- **Journey map.** Your lifetime miles walk you along the Camino de Santiago, about 537 miles from the French Pyrenees to the Atlantic, with 38 towns and 18 illustrated postcards to collect. The next town is always on screen and in the end-of-workout summary. Focus Walk miles count too; towns reached there are announced the next time you open the arena.
- **Calories** come from the ACSM walking equations plus a Mifflin-St Jeor BMR. Set your own body profile in Settings.

## Requirements

- macOS (the scripts use zsh, `open` and Homebrew paths)
- Google Chrome, for Web Bluetooth
- Node.js 20.12 or later
- MySQL server (`brew install mysql`). The app runs its **own** instance with a private data folder on port 3307, so it never touches other MySQL data on the machine.

## Getting started

```sh
git clone https://github.com/srdzdv/five.git
cd five
./start.sh
```

On the first run, `start.sh` does the following:

1. Runs `setup-db.sh`. This creates `./mysql-data`, starts MySQL on `127.0.0.1:3307`, and writes random database passwords to `.env`.
2. Installs the npm dependencies.
3. Starts the server on <http://localhost:8765> and opens it in Chrome.

After that, `./start.sh` only starts whatever isn't running yet.

In the app, click **CONNECT TREADMILL** and pick your treadmill from Chrome's device list. Or click **DEMO** to try the simulator: it has 1×, 10× and 60× speeds.

### One-click Mac launcher (optional)

```sh
./mac/build-app.sh
```

This builds `~/Desktop/FIVE.app`. The launcher expects the project at `~/Research/five-arena`; set `FIVE_DIR` to use another location.

## Focus Walk (pomodoro)

Open <http://localhost:8765/focus> for a calm work mode: 25 minutes walking at a slow, steady speed while you type and read, then a 5-minute rest. After every 4 completed pomodoros the rest is 15 minutes (a pomodoro cut short with "Rest now" doesn't count as completed).

- The belt holds one speed for the whole focus block (1.6 mph by default; ←/→ or ↓/↑ change it by 0.1; 1, 2 or 3 jump straight to that mph, Q to 1.5 and W to 2.5). No sprints, no voice; the only animation is a celebration when you finish a mile.
- When focus ends, a soft chime plays and the belt drops to a 0.6 mph crawl while you step off. The treadmill turns off Bluetooth and sleeps about 20 seconds after a full stop, so crawling keeps it connected for the next focus. Settings also offers a 1.0 mph stroll, or a full stop.
- If the treadmill does fall asleep, the page keeps reconnecting (press any button on the treadmill to wake it). A focus that was due starts by itself once it's back, after a 10-second heads-up. A quieter chime comes 1 minute before, so you can finish your thought.
- When the rest ends, the next focus starts by itself. If the belt was stopped, you get a 10-second countdown to step on (Space waits instead, then ↵ when you're ready). Otherwise the belt never starts without a 3-second countdown.
- A grid of 8 pomodoros per day fills in as you go (the one in progress fills like a clock); a second row appears after 8.
- If you stop the belt with the remote, the focus clock holds until it moves again.
- The tab title shows the time left, and a desktop notification appears at each change if the window isn't in front.
- Under the timer: today's distance, steps (estimated from the treadmill's distance and your height, not counted during breaks), walking time, calories, current mile lap, and the time and calories a full mile takes at the current speed, plus a mini track (one lap = one mile, with the projected time for the current mile) and the daily-goal bar. Calories use the body profile from the arena's Settings.
- Two tiles show the time of day you'll finish the current mile and the time left in it. Both include any breaks that come before the mile is done.
- Every mile of the day sets off confetti; mile 5 (and 10, 15…) gets a much bigger one with fireworks. If the tab is hidden, the celebration waits until you look at it. It is skipped when the system asks for reduced motion.
- **Focus walks count in the arena.** Each focus block (focus plus the rest after it) is saved to the workout history in MySQL, updated every minute while you walk. If the server is down, blocks wait in the browser and are saved later. A day's walks add up: arena workouts and focus blocks together count toward the distance and calorie goals, and so toward the streak. Focus blocks give no XP.
- Keys: ↵ start, Space pause (stops the belt), N skip, Esc end. During a pomodoro, ↵ and Esc ask before stopping anything: E ends, P pauses, any other key keeps going.

## Sessions on your phone (Firebase + Vercel, optional)

`web/` is a small public page, made for an iPhone, with today's miles, miles and calories per day (7, 30 or 90 days) and the session history. When a session ends (FINISH in the arena, or the end of a Focus Walk block), the server saves it to MySQL and then uploads it to Cloud Firestore. Without internet, sessions wait in MySQL and go up later; the first run uploads your existing history.

1. In the [Firebase console](https://console.firebase.google.com), create a project, then a **Firestore Database** in production mode, with the default database ID.
2. In the database's **Rules** tab, paste `firestore.rules` and publish. Anyone can read sessions; nobody can write from the web.
3. In **Project settings > Service accounts**, generate a new private key. Save it in this folder as `firebase-service-account.json` and never commit it. Add this line to `.env`, then restart the server:
   ```
   FIREBASE_SERVICE_ACCOUNT=firebase-service-account.json
   ```
4. In **Project settings > General**, add a web app and copy its `projectId` and `apiKey` into `web/config.js`. These two are public by design.
5. In Vercel, import the repository and set **Root Directory** to `web` and the framework preset to **Other**. There is no build step.
6. Open the site in Safari on the iPhone, then Share > **Add to Home Screen**.

The page is public: anyone with the address can see the dates, times, distances and calories of your walks. The body profile is never uploaded. Resetting progress in the arena doesn't delete what is already in Firebase.

To see the page with sample data, run `python3 -m http.server 8377 -d web` and open <http://localhost:8377/?demo>.

## Keyboard shortcuts

| Key | Action |
|---|---|
| ↵ | Start the belt / resume |
| Space | Stop the belt |
| P | Pause / resume the workout |
| ↑ / ↓ | Cruise speed ±0.2 mph |
| S | Trigger a sprint event |
| X | Skip the current event |
| L | Slow minute (1.5 mph for 60 s) |
| K | Summon a kaiju |
| M | Cycle workout mode |
| Q | Show a quote |
| H | Replay a random unlocked hype animation |
| J | 6-month chain view |
| C | Journey map |
| T | Trophies, Hype Dex and history |
| F | Fullscreen |

## How it's built

| File | Role |
|---|---|
| `index.html` | The whole app: UI, FTMS Bluetooth, workout engine, stadium renderer, voice |
| `hype.js` | Three.js hype animations and the Kaiju Squad (ES module) |
| `server.mjs` | Local Node server (127.0.0.1 only): serves the page and a small JSON API backed by MySQL |
| `cloud.mjs` | Uploads finished sessions from MySQL to Firestore |
| `web/` | The public phone page (static, deployed to Vercel) |
| `firestore.rules` | Firestore access rules: public read, no web writes |
| `setup-db.sh`, `start.sh` | Database setup and startup |
| `mac/` | Source for the Mac launcher app |

Progress is stored in MySQL (profile + workouts). The browser keeps an offline copy in `localStorage` and syncs it when the server is available. **Settings** can export and import all progress as JSON.

## Safety notes

- You can always stop the belt with **Space** (also while a window such as Settings or the map is open) or the STOP button, and with the treadmill's own remote.
- Animations avoid strobing: full-screen flashes are faint and rate-limited. Animations can be turned off in Settings.
- Speed changes are announced with a countdown before they happen.
