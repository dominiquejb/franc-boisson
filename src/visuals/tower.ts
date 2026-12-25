import type { Game } from '../wasm/game';

type Vector = [x: number, y: number, z: number];

/** Plays the first turns by itself, stacking crossed pairs as the tests in crates/core do. */
export function buildTower(game: Game, memory: WebAssembly.Memory, count: number) {
  const stride = game.log_stride();
  const poseOf = (log: number) => [...new Float32Array(memory.buffer, game.log_state_ptr() + log * stride * 4, 7)];
  const heightOf = (log: number) => poseOf(log)[1];
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.advance(1 / 60);
  };
  const move = ([x, y, z]: Vector, turn: number) =>
    game.move_held(x, y, z, 0, Math.sin(turn / 2), 0, Math.cos(turn / 2));

  // Split logs lie flat on their cut side.
  const logs = Array.from({ length: game.log_count() }, (_, log) => log)
    .filter((log) => game.log_surfaces(log).includes(1))
    .sort((a, b) => heightOf(b) - heightOf(a))
    .slice(0, count);
  logs.forEach((log, i) => {
    const side = i % 2 ? 0.14 : -0.14;
    const isAcross = Math.floor(i / 2) % 2 === 1;
    const [x, z, turn] = isAcross ? [0, side, Math.PI / 2] : [side, 0, 0];
    const [fromX, , fromZ, qx, qy, qz, qw] = poseOf(log);
    game.grab(log);
    game.move_held(fromX, 1.8, fromZ, qx, qy, qz, qw);
    run(0.7);
    move([1.2, 1.8, 0], turn);
    run(1);
    move([x, 1.8, z], turn);
    run(1);
    for (let y = 1.8; y > 0.1 && heightOf(log) - y < 0.03; y -= 0.01) {
      move([x, y, z], turn);
      run(0.05);
    }
    const before = game.turn();
    game.release();
    for (let wait = 0; wait < 60 && game.turn() === before && game.phase() !== 2; wait++) run(0.1);
  });
}
