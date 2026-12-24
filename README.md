# Franc Boisson (WIP prototype)

> [!WARNING]
> **This is a work in progress: an early prototype, not even an alpha.**
> Most of the game described below doesn't exist yet. There is no multiplayer,
> no drinking and no sound. Expect bugs, placeholder visuals, and
> rules that change without notice. See [Status](#status) for what works today.

An alcohol-fuelled game of reverse Jenga, played with friends around a campfire
deep in the Québec countryside. In the browser, with real physics.

**[Play it here](https://dominiquejb.github.io/franc-boisson/)**, on a computer with
a keyboard and mouse.

![A campfire at night with a small tower of logs burning in it, surrounded by
wooden benches. A woodpile stands to the right. Behind, a cabin with lit windows
and a Québec flag on its wall sits next to three parked cars, in front of a dark
tree line under a crescent moon.](docs/screenshot.jpg)

*The current prototype. Everything you see is a placeholder.*

## The game

*This is the vision, not what's playable today.*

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

## The setting

*Also the vision. Most of these details aren't in yet.*

A clear night at a cabin in the woods, near the village of
Saint-Franc-de-Boisson. Owls, coyotes and crickets, the odd tuned car pulling
hard on a distant backroad, a Québec flag flying by the cabin, and somewhere among the
trees, a birch with "Beau bouleau" carved into it.

## Status

**Pre-alpha prototype.** You can stack logs alone and chase your best score, and that's about it.

| Playable now | Planned |
| --- | --- |
| First-person movement | Online multiplayer, joined by link |
| Turns, grace period and collapse | Points lost and won when the tower falls |
| Points for height and speed, and a best score | Points for being drunk |
| 36 uniquely shaped logs per pile | Beers, powers and the wizard staff |
| Logs that catch fire, shrink and turn to ash | Sound, forest ambience and a campfire radio |
| A fire that grows and fades with its fuel | Québec trees, road sign and the birch |

See [PLAN.md](PLAN.md) for the detailed rules, technology choices, milestones and
ideas.

## Controls

| Input | Action |
| --- | --- |
| Click | Pick up a log, let go of it, open the cooler, resume after a pause |
| WASD or arrows | Walk |
| Shift | Run while held |
| Space | Jump |
| Mouse | Look |
| Hold right mouse | Turn the held log |
| Scroll | Move the held log closer or further |
| R | Rebuild after a collapse |
| Esc | Pause |

## Adding shouts

The game shouts something each time a log scores. The whole list is in
[shouts.txt](shouts.txt): open it, add a line, save.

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
- `src`: Three.js rendering and input.

Built with [Three.js](https://threejs.org), Rust compiled to WebAssembly, and the
[Rapier](https://rapier.rs) physics engine.

## Credits

- The proportions of the BMW 440i were measured from
  ["BMW M4 F82"](https://sketchfab.com/3d-models/bmw-m4-f82-d5ef4f7ef9de458fb2e0c8acf84d0231)
  by Sketchfab user [890244234](https://sketchfab.com/890244234), listed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model in the game
  was made from scratch.
