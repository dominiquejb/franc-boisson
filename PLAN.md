# Franc Boisson: plan

A browser-based, physics-driven 3D game set around a campfire at night, to be
played with friends.

Status key: **Decided**, **Leaning** (current preference, not committed), **Open**.

## Setting (Decided)

Outside in the woods at night, at a cabin with friends, around a campfire.

- The fire is the main light source. It clearly lights the area around it.
- The surrounding tree line is readable as a silhouette, but too dark to show
  much detail. It is background, so it is low priority.
- Clear night sky with stars and a crescent moon.

Main play area:

1. The campfire itself.
2. Wood benches around the fire, where every player sits.
3. A big pile of firewood. Players pick logs from it, and each log has its own
   unique shape.

## Gameplay (Open)

Physics-based and centred on taking logs from the pile and doing something with
them at the fire. The goal, rules and failure states are not designed yet. We
will find them by iterating on the single-player prototype.

In the prototype so far (all numbers are first guesses, in `crates/core/src/fire.rs`
and `lib.rs`):

- A log in the fire catches after a few seconds, burns for roughly 30 to 70
  seconds depending on its size, shrinks, and crumbles to ash.
- Each burning log makes the fire bigger, up to a limit. Landing and catching
  both cause a brief flare with sparks.
- Unfed, the fire sinks to glowing coals within about 90 seconds. It never goes
  out completely, so it can always be revived.
- A burning log can be carried like a torch. Away from the fire it goes out
  after about 8 seconds.
- The pile is finite: 36 logs, with no way to get more yet.

## Technology (Decided)

| Piece | Choice | Why |
| --- | --- | --- |
| Rendering | Three.js, `WebGPURenderer` | Falls back to WebGL2; TSL shaders work on both |
| Simulation | Rust compiled to wasm | Game rules and physics in one module |
| Physics | `rapier3d` Rust crate (not the npm package) | No JS/wasm crossing per body |
| Wasm build | `wasm-pack --target web` | Vite needs no wasm or top-level-await plugins |
| App | Vite + TypeScript | Fast dev server, simple static build |

Design rules:

- The Rust core knows nothing about the browser. A thin crate wraps it for wasm,
  so the core can be tested natively and could run on a server later.
- The simulation runs at a fixed 60 Hz. Rendering interpolates between steps.
- JS reads transforms as a view over wasm memory. The view must be recreated
  if that memory grows.
- Moving the simulation into a Web Worker is deferred until multiplayer or
  performance calls for it.

## Multiplayer (deferred, decide later)

Not being built now. The notes below are a starting point, not a decision.

- Desired experience: click "Invite", send a link, and a friend who opens it is
  in. No accounts or installs.
- Leaning: WebRTC between browsers, with a small Cloudflare Worker and Durable
  Object for lobbies and signalling, plus a TURN relay for strict networks.
- Leaning: the host's browser runs the simulation. Others send inputs and
  receive snapshots.
- Tradeoff: the game ends if the host leaves, and the host could cheat. That is
  fine for friends, not for public competitive play.
- Alternative: a dedicated server running the same Rust core.
- Avoid deterministic lockstep: one slow player can stall everyone.
- Open: number of players.

## Working on Windows and macOS (Decided)

- Everything lives in git, with line endings normalised by `.gitattributes`.
- The Rust toolchain and wasm target are pinned in `rust-toolchain.toml`.
- npm scripts avoid shell-specific commands.

## Milestones

1. **Hello world** (done): the campfire scene in the browser, with a pile of
   physics-driven logs that can be picked up and dropped.
2. **Feel** (in progress): fire reacting to logs (done), better log handling,
   sound.
3. **Game**: find the goal and rules through iteration.
4. **Multiplayer**: revisit the section above and decide.
