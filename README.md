# Franc Boisson (WIP prototype)

> [!WARNING]
> **This is a work in progress: an early prototype, not even an alpha.**
> You can already play with friends or alone, and get properly drunk doing it, but nobody
> wins or loses points when the tower falls yet. Expect bugs, placeholder visuals, and rules that change without
> notice. See [Status](#status) for what works today.

An alcohol-fuelled game of reverse Jenga, played with friends around a campfire
deep in the Québec countryside. In the browser, with real physics.

**[Play it here](https://dominiquejb.github.io/franc-boisson/)**, on a computer with
a keyboard and mouse.

![The words "Ça, c'est d'la bûche! +449" float over a tower of logs in a campfire, while
glowing empty beer cans of every colour fly in all directions. Orange light and smoke fill
the air, and mist creeps between the trees. Around the fire are benches and a woodpile, with
the lit windows of a cabin behind.](docs/screenshot.jpg)

*A log scoring in version 0.5.0. A sober one, supposedly.*

## The game

*This is the vision. You can already do most of it, but beer has no powers yet.*

Take turns adding a log to a tower built on the fire. Make it collapse and you
lose points, while the players who went just before you gain some.

- **Pick the right log.** Every log in the pile has its own shape. Walk up, look
  it over, and choose one that will sit well.
- **Place it well.** It's all physics, so a careless hand brings the tower down.
- **Don't dawdle.** Each turn starts with a short grace period while the tower
  holds still. After that the fire eats away at the logs, and the tower will
  shift all by itself.
- **Drink up, at your own risk.** Finishing a tallboy grants you powers, but
  blurs your vision and makes your hands sway.
- **Build your wizard staff.** Every empty can gets duct-taped to the last. The
  longer the staff, the more powerful you are.

## Playing with friends

Click **Invite**, on the start menu or the pause page, and send the link to up to five friends.
Whoever opens it is standing by your fire. No accounts, nothing to install.

![Three potato-headed lumberjacks around a campfire at night, with their names overhead.
Ginette is sober and unimpressed, Réjean grins with a staff of three taped beer cans, and Gaétan
holds a staff of seven with his tongue hanging out. The scoreboard says it's Réjean's turn.](docs/friends.jpg)

*The regulars, waiting for you to mess up.*

- **One tower, one turn each.** When it isn't your turn: drink, heckle, and above all, sit.
- **Everybody sits.** After your turn, find a bench and press E. The next turn waits for you, and
  so does everyone else, loudly.
- **The clock is ticking.** You get 15 seconds to sit and 60 to place a log. Miss it and you lose
  points, your turn, and what was left of your reputation.
- **Your name is your face.** Every name gives its own potato head, always the same one.
  Change it on the start menu, if you dare.
- **You look as drunk as you are.** Everybody can see it.
- **Leave and come back** with the same link, and your seat and points are waiting. If you go
  quiet for 12 seconds, your turn is skipped.
- **Heckle in writing**: Enter opens the chat. Nothing is kept, so say it now.
- **Talk on Discord** for now. Voice chat by the fire comes later.

## Drinking

*This part works today, except for the powers.*

![Seen through slightly blurry eyes: a campfire at night, with an open red can of Grosse
Rouge on the left and a staff of five taped-together cans on the right. The meter says
"Chaud", wizard level 5, logs worth ×1.6.](docs/drinking.jpg)

*Five beers in. Wizard level 5. Tower: not started.*

The cooler holds ten fine products, from Frette Pis Cheap (4%) to Noirceur Totale (12%).
Take one, crack it open, and hold the right mouse button to drink.

- **It takes a while to kick in**, and you don't sober up until the next game. Plan
  accordingly. You won't.
- **A bit drunk is good for you**: steady hands, a warm glow, and logs worth more.
- **Too drunk is worth even more**, up to double, but everything goes blurry, stretched
  and wobbly. In the end your legs say no to running.
- **Every empty joins your wizard staff** with a strip of duct tape, and raises your
  wizard level.

If the swaying makes you sick for real, turn it down in the settings.

## Scoring

*This part works today.*

Every log that comes to rest on the tower scores **height × speed**:

- **Height**: 4 points per centimetre, from the ground to the middle of the log.
- **Speed**: ×3 at the start of a turn, dropping to ×1 over 30 seconds.
- **Drunkenness**: multiplies the lot, by up to ×2 when you can barely see.

The bigger the score, the bigger the shouting, the music and the fountain of empty
tallboys. A log that lands on the coals or outside the fire scores nothing. The round
ends when the tower falls: press R to start again with a bare fire, a fresh pile of logs
and no points. Your best score is kept in your browser.

The shouts are listed in [shouts.txt](shouts.txt), sorted by score, with a section for
when the tower falls. To add one, open the
file, add a line, save.

## The setting

A clear night at a cabin in the woods, near the village of
Saint-Franc-de-Boisson. Owls, coyotes and crickets, the odd tuned car pulling
hard on a distant backroad, a Québec flag flying by the cabin, and somewhere among the
trees, a birch with "Beau bouleau" carved into it.

## Status

**Pre-alpha prototype, version 0.18.0.** You can stack logs, drink and chase your best
score with up to five friends. Or alone, which is less sad than it sounds. It also has a start menu.

![The start menu: a glowing "Franc-Boisson" title over the campsite at night, a box for
your name and an orange START button. Hundreds of empty beer cans cover the ground, the
benches and the cooler.](docs/start-menu.jpg)

*START cleans all of this up. If only.*

And this is what the evening does to your friends:

![The same potato-headed lumberjack five times, from sober to finished. He starts with a flat
mouth, then grins with a tooth missing, and ends up red-nosed and drooling with his tongue out
and his tuque over one eye. His staff of taped beer cans grows each time.](docs/characters.jpg)

*Same guy, same evening.*

| Playable now | Planned |
| --- | --- |
| Online multiplayer for up to six, joined by link | Voice chat by the fire |
| Walking, running and jumping around the camp, and hearing friends do it too | Easter eggs hidden around the camp |
| Turns, grace period, time limits and collapse | A slow-motion replay of the collapse |
| Points for height, speed and drunkenness, and a bill for whoever drops the tower | A health bar, and burns from the fire |
| 36 uniquely shaped logs per pile | Powers for every beer |
| Logs that catch fire, shrink and turn to ash | A campfire radio |
| A fire that grows and fades with its fuel | |
| A dark forest, a village sign, and one very beautiful birch | |
| Sound from all around, tuned cars on distant backroads included, with a volume for each kind | Phones and tablets |
| Ten beers to drink, a drunkenness meter, and blurry, wobbly consequences | |
| A wizard staff made of your empties | Northern lights by themselves, when things get weird |
| Firelight through the gaps in the tower, smoke, mist and other fancy visuals | |
| An outline that shows where your log would land | |
| Benches to sit on, as ordered | |
| Settings for the mouse, the sounds, the swaying and every visual effect | |

See [PLAN.md](PLAN.md) for the detailed rules, technology choices, milestones and
ideas.

## Controls

| Input | Action |
| --- | --- |
| Click | Pick up a log, let go of it, open the cooler, take a beer, resume after a pause |
| WASD or arrows | Walk |
| Shift | Run while held |
| Space | Jump |
| E | Sit down on a bench, or get up |
| Mouse | Look |
| Hold right mouse | Turn the held log, or open and drink your beer |
| Scroll | Move the held log closer or further |
| Enter | Chat with your friends |
| M | Mute |
| + and − | Volume |
| F | Show the frame rate and graphics card |
| R | Start again after a collapse |
| Esc | Pause and open the settings, or keep playing |

## Setup (Windows and macOS)

1. Install [Node.js](https://nodejs.org) 24 or later and [Rust](https://rustup.rs).
   On Windows, Rust also needs the Visual Studio C++ build tools. On macOS, run
   `xcode-select --install`.
2. Run `npm install`.
3. Run `npm run dev` and open <http://localhost:5173>.

The pinned Rust version and wasm target install themselves on first build.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the wasm quickly and starts the dev server |
| `npm run wasm:dev` | Rebuilds the wasm after a Rust change; the page reloads |
| `npm test` | Runs the simulation tests |
| `npm run test:wasm` | Runs them as wasm, like the published game; slower, but the same on every computer |
| `npm run build` | Optimised production build in `dist/` |

Every push to `main` runs the tests, then puts the game online with GitHub Pages
(`.github/workflows/publish.yml`).

## Versions

[CHANGELOG.md](CHANGELOG.md) lists what changed in each version. The number shown at
the bottom of the game comes from `package.json`.

## Layout

- `crates/core`: the simulation (physics, log shapes, layout). No browser code.
- `crates/wasm`: thin browser bindings for the core.
- `src`: Three.js rendering, input and sound.
- `shouts.txt`: what the game shouts when you score, drop the tower, or keep everybody waiting.
- `src/characters/named.ts`: names that turn you into a particular character. Add yours there.
- `src/timers.ts`: how long everybody gets for everything, and what being late costs.
- `src/distant-cars.ts`: how often cars go by in the distance, how far away, and how loud.
  Try them all at `/distant-cars.html`.
- `src/beers.ts`: the beers in the cooler, with their strength and colour.
- [SOUNDS.md](SOUNDS.md): where every sound comes from, and why.
- [ENGINES.md](ENGINES.md): what else could be driving around out there at night.
- [VISUALS.md](VISUALS.md): the visual effects, and ideas for more. Try them all at
  `/visuals.html`.
- `server`: the small server that friends meet through, on Cloudflare. Run it on
  your own computer with `npm run server`, next to `npm run dev`. See [MULTIPLAYER.md](MULTIPLAYER.md).
- `/car.html` and `/sounds.html`: every car up close, and every generated sound.
- The test pages are all published with the game, and linked under "Dev / debug" in its start menu.
  For a new one, add it to `vite.config.ts` and to that menu in `index.html`. They all stay, just for
  the lulz.
- `src/characters`: the players as others see them. Build one, and get them
  drunk, at `/characters.html`.

Built with [Three.js](https://threejs.org), Rust compiled to WebAssembly, and the
[Rapier](https://rapier.rs) physics engine.

## Credits

- Fire, footsteps, logs, cans, crickets, coyotes and owls: public domain recordings from
  [Freesound](https://freesound.org). [SOUNDS.md](SOUNDS.md) names everyone who made them.
- The proportions of the BMW 440i were measured from
  ["BMW M4 F82"](https://sketchfab.com/3d-models/bmw-m4-f82-d5ef4f7ef9de458fb2e0c8acf84d0231)
  by Sketchfab user [890244234](https://sketchfab.com/890244234), listed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model in the game
  was made from scratch.
