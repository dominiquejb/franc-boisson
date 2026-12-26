import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import init, { Game } from './wasm/game';
import { Benches } from './benches';
import { Clock } from './clock';
import { Controls } from './controls';
import { Drinking } from './drinking';
import { Hud, Phase } from './hud';
import { Menu } from './menu';
import { Mirror } from './mirror';
import { Multiplayer } from './multiplayer';
import { Resolution } from './resolution';
import { CanBurst } from './scene/can-burst';
import { Scoring } from './scoring';
import { Sounds } from './sound/sounds';
import { settings } from './settings';
import { SettingsPage } from './settings-page';
import { Stats } from './stats';
import { COLLAPSE, PENALTIES, TIMERS } from './timers';
import { Updates } from './updates';
import { CanInHand } from './scene/can-in-hand';
import { Cooler } from './scene/cooler';
import { DrunkView } from './scene/drunk-view';
import { Fire } from './scene/fire';
import { Landing } from './scene/landing';
import { Logs } from './scene/logs';
import { Party } from './scene/party';
import { createProps } from './scene/props';
import { Staff } from './scene/staff';
import { createSky } from './scene/sky';
import { createSurroundings } from './scene/surroundings';
import { type Amounts, GAME_EFFECTS, NAMES } from './visuals/effects';
import { ScreenEffects } from './visuals/screen';
import { createCoreLight, WorldEffects } from './visuals/world';

/** How fast the fire moves while the tower is frozen. */
const GRACE_SPEED = 0.2;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

const message = document.querySelector<HTMLElement>('#message')!;

const updates = new Updates();

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    // For laptops with two graphics cards.
    powerPreference: 'high-performance',
  });
  const [{ memory }] = await Promise.all([init(), renderer.init()]);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const game = new Game(randomSeed());
  game.set_rules(TIMERS.frozenTower, TIMERS.placeLog, TIMERS.sitDown, PENALTIES.placeLog, PENALTIES.sitDown, COLLAPSE.penalty, COLLAPSE.reward);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c1630, 14, 60);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 200);

  const moonlight = new THREE.DirectionalLight(0x8fa8e0, 0.22);
  moonlight.position.set(-3, 5, -8);
  const fire = new Fire();
  const logs = new Logs(game, memory, fire.flameMaterial);
  const landing = new Landing(game, logs);
  const cooler = new Cooler();
  const cans = new CanBurst();
  const party = new Party(game.props());
  const sky = createSky();
  const surroundings = createSurroundings();
  const core = createCoreLight();
  scene.add(
    new THREE.HemisphereLight(0x3a4f86, 0x3a2415, 1.1),
    moonlight,
    core,
    sky,
    surroundings,
    createProps(game.props(), cooler),
    logs,
    landing,
    fire,
    party,
    cans,
  );

  // A faint glow around the player, so a log held up against the fire is more
  // than a silhouette.
  const lantern = new THREE.PointLight(0xffd2a0, 3, 4, 1.5);
  lantern.position.set(-0.35, 0.3, 0.1);
  camera.add(lantern);
  const can = new CanInHand();
  const staff = new Staff();
  camera.add(can, staff);
  scene.add(camera);

  const drunkView = new DrunkView();
  const amounts = Object.fromEntries(NAMES.map((name) => [name, uniform(1)])) as Amounts;
  // The player stands in the middle of these, so they look stronger than on the test page.
  amounts.beams.value = 0.55;
  amounts.haze.value = 0.8;
  const world = new WorldEffects(scene, moonlight, surroundings, sky, logs, core, amounts);
  const screen = new ScreenEffects(renderer, scene, camera, fire.light, core, drunkView, amounts);
  let shown: string | undefined;
  const showEffects = () => {
    const on = GAME_EFFECTS.filter((name) => settings.values.effects[name]);
    // Other settings change too, and putting the picture together again takes a moment.
    if (on.join() === shown) return;
    shown = on.join();
    world.apply(new Set(on));
    screen.build(new Set(on), true);
  };
  settings.onChange(showEffects);
  showEffects();

  const resize = () => {
    const { innerWidth, innerHeight } = window;
    renderer.setPixelRatio(resolution.pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  const resolution = new Resolution(resize);
  window.addEventListener('resize', resize);
  resize();

  // Handy for poking at the simulation from the console.
  if (import.meta.env.DEV) Object.assign(window, { game, renderer, scene, camera });

  const sounds = new Sounds(game);
  const scoring = new Scoring(game, cans, sounds, (seat) =>
    multiplayer.hasCompany && seat !== game.my_seat() ? multiplayer.nameOf(seat) : undefined,
  );
  const drinking = new Drinking(game, can, staff, sounds);
  cooler.onTake = (kind) => drinking.take(kind);
  const hud = new Hud(game, scoring, (seat) => multiplayer.nameOf(seat));
  const clock = new Clock(game, hud, sounds, (seat) => multiplayer.nameOf(seat));
  const benches = new Benches(game, camera);
  const showNewFire = () => {
    logs.rebuild();
    cooler.restock();
    scoring.catchUp();
    clock.catchUp();
    // The best moment to find out about a new version is when nothing is built yet.
    updates.check();
  };
  const multiplayer = new Multiplayer(game, logs, cooler, benches, scene, showNewFire, () => hud.announce('À ton tour!', game.phase() === Phase.Waiting ? 'As soon as everybody sits down.' : 'Everybody is watching.'), () => updates.check(), () => controls.active);
  multiplayer.sounds = sounds.friends;
  const controls = new Controls(canvas, camera, game, logs, cooler, benches, () => {
    // With friends, everyone has to start over together.
    if (multiplayer.restart()) return;
    game.restart(randomSeed());
    showNewFire();
  });
  const menu = new Menu(() => {
    sounds.start();
    controls.start();
    multiplayer.start(menu.playerName, mirror.chosen);
    mirror.leave();
  });
  const mirror = new Mirror(scene, lantern);
  const settingsPage = new SettingsPage(
    (group) => sounds.preview(group),
    () => controls.start(),
  );
  const tip = document.querySelector('#tip')!;
  const stats = new Stats(renderer);
  const timer = new THREE.Timer();
  let fireSpeed = 1;
  await renderer.setAnimationLoop((now: number) => {
    timer.update(now);
    const hasTower = game.tower_size() > 0 || game.phase() === Phase.Collapsed;
    updates.update(menu.isOpen || multiplayer.isLeftBehind || !hasTower, () => menu.keepName());
    resolution.update(now);
    stats.update(now);
    // A long stall shouldn't become a leap.
    const delta = Math.min(timer.getDelta(), 0.1);
    if (menu.isOpen) {
      menu.frame(camera, timer.getElapsed(), () => mirror.frame(camera, delta));
      mirror.update(delta, camera);
    } else {
      controls.update(delta);
      menu.arrive(camera, delta);
      party.tidy(delta);
    }
    drinking.update(delta, controls);
    drunkView.update(delta, controls.drunkenness, camera);
    // The game waits while the player is in a menu or another tab. Friends don't.
    const isRunning = multiplayer.isOn ? !multiplayer.isWaiting : controls.active;
    if (isRunning) game.advance(delta);

    // On the first turn there is no tower to freeze yet, so the fire burns normally.
    const isFrozen = (game.phase() === Phase.Grace || game.phase() === Phase.Waiting) && game.turn() > 1;
    const targetSpeed = isFrozen ? GRACE_SPEED : 1;
    fireSpeed = THREE.MathUtils.damp(fireSpeed, targetSpeed, 5, delta);
    const hasFreeHands = controls.active && game.held_log() === undefined;
    cooler.update(delta, camera, hasFreeHands, game.beer_left() !== undefined);
    logs.update(timer.getElapsed(), camera);
    multiplayer.update(delta, camera, controls, drinking);
    landing.update();
    fire.update(delta * fireSpeed, game.fire_level(), game.fire_flare(), camera);
    scoring.update(delta, camera, multiplayer.myName ?? menu.playerName);
    cans.update(delta);
    sounds.update(delta, camera, controls, cooler, fireSpeed);
    const nearby = cooler.prompt ?? benches.prompt ?? (controls.isTooDrunkToRun ? 'Your legs say no' : undefined);
    hud.update(controls.active, nearby, multiplayer.otherPlayer, multiplayer.hasCompany, multiplayer.standing);
    clock.update();
    tip.classList.toggle('shown', controls.needsTurningTip);
    settingsPage.update(menu.isOpen, !controls.active && game.phase() !== Phase.Collapsed);
    world.update(delta * fireSpeed, game.fire_level());
    screen.update(delta);
    screen.render();
  });
}

start().catch((error: unknown) => {
  console.error(error);
  // Phones can't play anyway, and the menu says so.
  if (matchMedia('(pointer: coarse)').matches) return;
  document.querySelector('#menu')!.remove();
  message.textContent = 'The game could not start. Try an up-to-date browser with hardware acceleration on.';
});
