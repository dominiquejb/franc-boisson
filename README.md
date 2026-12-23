# Franc Boisson

A physics-driven browser game around a campfire at night. See [PLAN.md](PLAN.md)
for the vision, technology choices and milestones.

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
| `npm run build` | Optimised production build in `dist/` |

## Controls

| Input | Action |
| --- | --- |
| Click | Start playing, pick up a log, let go of it |
| WASD or arrows | Walk |
| Mouse | Look |
| Hold right mouse | Turn the held log |
| Scroll | Move the held log closer or further |
| R | Rebuild after a collapse |
| Esc | Pause |

## Layout

- `crates/core`: the simulation (physics, log shapes, layout). No browser code.
- `crates/wasm`: thin browser bindings for the core.
- `src`: Three.js rendering and input.
