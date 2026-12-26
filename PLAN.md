# Franc Boisson: plan

A browser-based, physics-driven 3D game set around a campfire at night, to be
played with friends.

Status key: **Decided**, **Leaning** (current preference, not committed), **Open**.

## Tone (Decided)

**The game is ridiculous and doesn't take itself seriously.** Every idea should be
weighed against this.

- When in doubt, go way too far. The start menu buries the camp in about 1,300 empty
  tallboys. That was far more than expected, and it stays exactly because of that.
- Don't tone a joke down to be tasteful or realistic.
- Play it straight around the joke. The scene looks good and the physics is fair, which
  makes the nonsense funnier.
- The joke never gets in the way of playing. The empties vanish on START, so the game
  begins with a clean camp.

## Setting (Decided)

Outside in the woods at night, at a cabin with friends, around a campfire, deep
in the Québec countryside.

- The fire is the main light source. It clearly lights the area around it.
- The surrounding tree line is readable as a silhouette, but too dark to show
  much detail. It is background, so it is low priority.
- Clear night sky with stars and a crescent moon.

Main play area:

1. The campfire itself.
2. Wood benches around the fire, where every player sits.
3. A big pile of firewood. Players pick logs from it, and each log has its own
   unique shape.

## Gameplay (Decided)

An alcohol-fuelled **reverse Jenga**. Players take turns adding a log to a tower
built on the campfire. Whoever makes it collapse loses points.

Core loop, and the heart of the game:

- It is physics-based. Picking the right log matters a lot, and so does how well
  it is placed. Logs are all different shapes for this reason.
- It is **first person**. Players walk around with WASD and look at logs up
  close to find the right shape.
- A turn opens with a short **grace period** in which the tower's physics is
  stopped or slowed, giving a chance to choose a log.
- Dawdling is punished. Once the grace period ends the fire burns the tower, so
  logs change shape and it will eventually shift by itself.

### Playing alone (Decided)

The game must be fun with a single player: stack the highest tower and make the
highest score before it crumbles. The best score is kept in the browser.

### Scoring (Decided)

Every log that comes to rest on the tower scores points:

**height × speed × drunkenness**

- **Height**: the higher the log lies, the more it's worth.
- **Speed**: the faster it was chosen and placed, the better.
- **Drunkenness**: the drunker the player, the more every log is worth.

Players and their scores always show in the top left corner. Scoring is a party: the
points pop out of the tower with a shout and a fountain of empty cans, then fly to
the scoreboard. The more points, the bigger the fuss. The shouts are listed in
`shouts.txt`: add one per line.

First guesses, to be tuned:

- 400 points per metre between the ground and the middle of the log.
- The speed bonus starts at ×3 and drops steadily to ×1 over 30 seconds. The grace
  period counts. Waiting for a log to settle doesn't.
- Drunkenness goes from ×1 when sober to ×2 when fully drunk.

### Points for a collapse (Built)

For multiplayer, on top of the scoring above. When a player makes the tower collapse:

- That player loses 1,000 points, or all they have if that's less.
- The player who went just before them gains 500, the one before that 250, and so on back
  through the turn order, half as much each time.
- The last of the other players in that order gains zero. With only two players, the other
  one gets the 500.
- Most points wins the fire, once everyone has paid. A tower that burns away counts too.

The amounts are in `COLLAPSE` in `src/timers.ts`. Leaving before the tower falls still avoids
the bill.

There are no rounds: everyone takes turns on one campfire (decided 25 December 2026).

### Prototype rules (first guesses, to be tuned)

- The tower stands on two charred base logs that never burn.
- The grace period lasts 5 seconds, and ends early if a log is brought to the
  fire. The tower is fully frozen during it.
- A turn is done when the new log has come to rest on the base or the tower.
  Logs lying on the coals don't count. They can be picked up again. If nothing
  has fallen five seconds after letting go, the placement stands.
- Logs already in the tower can't be picked up.
- The tower has collapsed if any of its logs leaves the fire pit or drops
  by more than 25 cm during a turn, or if it all burns away.
- After a collapse, everything starts again: the fire goes back to its two base logs,
  the pile is refilled with new logs, and the score and turns go back to the start.
  Nothing carries over but the best score. It waits for the player to press R.
- The longer a turn goes on, the faster the tower burns.

## Technology (Decided)

| Piece | Choice | Why |
| --- | --- | --- |
| Rendering | Three.js, `WebGPURenderer` | Falls back to WebGL2; TSL shaders work on both |
| Simulation | Rust compiled to wasm | Game rules and physics in one module |
| Physics | `rapier3d` Rust crate (not the npm package) | No JS/wasm crossing per body |
| Wasm build | `wasm-pack --target web` | Vite needs no wasm or top-level-await plugins |
| App | Vite + TypeScript | Fast dev server, simple static build |
| Hosting | GitHub Pages | Free, and updates on every push to `main` |

Design rules:

- The Rust core knows nothing about the browser. A thin crate wraps it for wasm,
  so the core can be tested natively and could run on a server later.
- The simulation runs at a fixed 60 Hz. Rendering interpolates between steps.
- JS reads transforms as a view over wasm memory. The view must be recreated
  if that memory grows.
- Moving the simulation into a Web Worker is deferred until performance
  calls for it. Multiplayer didn't need it.

## Multiplayer (first version online)

[MULTIPLAYER.md](MULTIPLAYER.md) has everything we need, the options, the open decisions and
the order of building.

- Desired experience: click "Invite", send a link, and a friend who opens it is
  in. No accounts or installs.
- Decided: the player whose turn it is runs the physics and passes the tower on, through a
  small Cloudflare server (free plan) that keeps the room together. This replaces the earlier leaning,
  where the host's browser ran everything, as the others would place logs with a delay.
- Decided: up to 6 players, one campfire, and only the player whose turn it is touches logs.
- Avoid deterministic lockstep: one slow player can stall everyone.

## Working on Windows and macOS (Decided)

- Everything lives in git, with line endings normalised by `.gitattributes`.
- The Rust toolchain and wasm target are pinned in `rust-toolchain.toml`.
- npm scripts avoid shell-specific commands.

## Milestones

1. **Hello world** (done): the campfire scene in the browser, with a pile of
   physics-driven logs that can be picked up and dropped.
2. **Living fire** (done): logs catch, feed the flames, shrink and turn to ash.
3. **Tower building** (done): first-person movement, turns, grace period,
   collapse and scoring, played alone.
4. **Feel**: tuning, log handling, sound.
5. **Multiplayer** (in progress): taking turns with friends works. What's next is in
   [MULTIPLAYER.md](MULTIPLAYER.md).
6. **Drinking**: a first version comes before multiplayer (see Up next). The rest is in the ideas below.

## Up next (Decided)

In this order, from the triage of [IDEAS.md](IDEAS.md) on 25 December 2026:

1. **Turning tip** (done): a big hint while a log is held, until the player has turned one.
2. **Landing shadow** (done): a faint outline of where the held log will land.
3. **Settings page** (done, volumes still to be tuned by ear): mouse speed, and a volume for each kind of sound. Dominique uses the
   volumes to find the right level for everything, those become the new 100%, and the page
   stays for players. The overall volume starts at 30%, as it was too loud (decided 26 December 2026).
4. **Drinking**, sooner rather than later. Taking, opening and drinking a beer comes first
   (done), then the staff and the first powers. See Drinking below.
5. **Slow-motion replay of the collapse**, trombone included. Losing the tower should be a
   real end-of-game event, impossible to miss. Starting the next game stays quick and
   smooth: R at any moment, even during the replay, without going back to the start menu.

## Ideas for later

Not being built yet.

### "Beat my tower" link

A good idea to keep, but not now. After GAME OVER, a button copies a link and a boast:
"1,874 points, 55 cm. Fais mieux, champion." Whoever opens it plays with the same pile and
sees the score to beat. It's a taste of multiplayer with no server.

### Everybody sits down (Built)

- E sits you on the nearest free bench, and gets you up again. While someone builds, everyone else
  sits. It's never automatic: after your turn, you walk over and sit down yourself.
- **The next turn only starts once everybody but the next player is sitting**, and the game says
  so: who has to build, who has to sit, and who everyone is waiting for. The tower is frozen
  meanwhile. A new fire waits for everybody too.
- Once the turn has begun, you may get up again, for a beer for example. Only the start of a turn
  waits. Not decided, just the simplest: say so if it should be stricter.
- From a bench you can't take logs, walk or jump, but you can drink. Two people fit on each.

### A timer for everything (Built)

**Nobody ever waits long for a player.** Whatever the game waits for has a time limit, and so
will whatever comes later.

- **All the times and penalties are in `src/timers.ts`.** They're first guesses, to tune while
  playing.
- The timer is on the screen from the start, for everybody. **For the last 5 seconds it's IN YOUR
  FACE** with a cowbell, if you're the one who's late. The others see a smaller one.
- Sitting down: 15 seconds. Then the turn starts anyway, and whoever still stands loses 50 points.
- Placing a log: 60 seconds, not counting the time the tower takes to settle. Then the log drops
  beside the fire, you lose 100 points, and the turn passes on. Nobody goes below zero.
- Alone there's no limit, as nobody is waiting.
- An idea for later: losing points is the obvious punishment, but this game can do better. Being
  forced to down a beer, for example.

### The smoke break

An idea from Dominique, for later. Instead of placing a log, light a cigarette or a cigar and
**skip your turn**.

- You score nothing, but you can't make the tower collapse either.
- Never two turns in a row.
- Maybe you only have a few for the whole game. Some beers could give you more, as one of their
  powers (see Drinking).
- Open: how many you start with, and whether a cigar does more than a cigarette. Suggestions: two
  cigarettes per game to start with. The cigar is a rare find, given by a beer, and takes longer to
  smoke, so the next player inherits a tower that has burned more.
- Open: whether the fire keeps burning while you smoke. It probably should: the tower is frozen at
  the start of every turn, so if everybody smoked, nothing would ever happen. Then a tower that
  falls during your smoke break needs a culprit. Suggestion: the smoker.

### Logs stay around the fire (Left for now)

Meant to keep things simple, by not needing collisions with everything around the camp. The
cabin and the cars turned out to be easy, so there's no need. If there ever is, it's an invisible
wall around the fire and the pile for whoever carries a log, with an exception for the firewood run.

If the cabin or a car ever moves or changes size, its outline has to follow: `SOLIDS` in
`crates/core/src/layout.rs`.

### The firewood run

An idea from Dominique, for later. When the log pile runs out, someone has to take the
**wheelbarrow** and fetch more. It's a quest of its own.

- The huge pile of firewood is out in the forest, where it's absolutely dark.
- The trip has its dangers. Being drunk is one: see "Falling over drunk" below. The creatures
  from the easter eggs live out there too.
- The wheelbarrow itself is physics: load it badly or take a corner too fast, and it tips.
- Today a pile has 36 logs and nothing happens when it's empty.
- Open: who goes (the loser, a volunteer, the most sober?), what the others do meanwhile,
  whether the fire keeps burning, what light you get, and how it works alone.
- Needs: a map beyond the camp, health, and a way to carry many logs at once.

### Drinking

**The core mechanic (Decided).** Everyone should drink a lot of beer. Every beer finished
makes you more powerful, and drunker, so also worse at everything. The powers have to be
worth it.

**One beer**

- Pick one from the cooler, open it (with the sound), and drink it by holding a button.
- You see how much is left, and how drunk you are.
- Any beer can be picked, as each has its own strength. The stronger it is, the drunker it
  makes you.

**The wizard staff.** From the drinking game
[Wizard Staff](https://www.wizardstaffgame.com/wizardstaffrules/), also called Wisest Wizard.

- Every finished tallboy is duct-taped to the ones before, so the staff gets longer.
- The number of beers is your **wizard level**, which is also how many powers you have.

**Drunkenness**

- The first half of the meter is good for you: steady hands and a warm glow (done).
- The second half is bad: the view gets blurry, stretched and wobbly, walking goes
  sideways, and from three quarters on you can't run (done).
- Every log scores more all along, up to double (done). Being very drunk gives **fire resistance**:
  too drunk to feel the burn.

**Health and fire damage**

- Every player has a health bar.
- Standing close to the fire and taking a long time to place a log burns you.
- Open: what happens at zero, and what gives health back.

**Powers.** One for every beer finished, roguelike style. Ideas:

- *Slow time*: time slows down for longer at each of your turns.
- *Pétard*: logs you placed may throw a big spark during the next player's turn, a small
  explosion that can make the tower unstable. Alone, there's no next player, so it needs
  another use there.
- Open: whether a beer always gives the same power, or you choose one of three each time.
  The older idea was a power per beer, stronger with its alcohol, with **legendary** beers.

**Falling over drunk** (idea, for later). Walk around drunk, and you may trip and **sprain an
ankle**, which costs health. The drunker you are, the likelier. The dark forest of the
firewood run below is the perfect place for it.

- Open: whether running, slopes, roots or a full wheelbarrow make it likelier, whether a
  sprained ankle also makes you limp and for how long, and whether you drop what you carry.

**More from the drinking game** (ideas, not decided)

- *Boss fights* every 3 or 5 levels: a dare to complete before you can level up again.
- *Level 10*: a promotion from mage to wizard, after a challenge.
- *Staff duels* between high levels. The staff that breaks drops its owner to the level of
  the longest piece left.
- *A broken staff*: fall or get blown up, and lose cans.
- *Commanding voice*: high levels can boss the low ones around.

**Inspired by Kingdom Come: Deliverance 2** (looked up on 25 December 2026; 1 to 3 are built, 4 and 5 are proposals)

What that game does:

- Drunkenness has two halves. Up to the middle you get *better*, past it the penalties start
  and grow ([wiki](https://kingdom-come-deliverance.fandom.com/wiki/Drunkenness/KCD2)).
- Many of its [drinking perks](https://www.gameleap.com/articles/kingdom-come-deliverance-2-all-drinking-perks)
  only work, or work better, while drunk.
- Players on Steam report no sprinting while drunk, and passing out once the meter is full.
  We only saw excerpts, so take the details loosely.
- We found no good description of how its screen and camera behave. Dominique has played it,
  so what feels great about it should come from him.

Worth borrowing, easiest first:

1. **A sweet spot.** The first half of the meter helps: steadier hands and a warmer picture,
   no blur yet. The second half
   brings the blur, the sway and the staggering. The points keep going up all along, so
   pushing past the middle is a gamble. The meter shows where the middle is.
2. **It creeps up on you.** A beer takes about 20 seconds to kick in fully, so the one too
   many is only noticed too late.
3. **No running** when very drunk. You stagger instead.
4. **Blackout.** Keep drinking with a full meter and the screen goes dark for a few seconds.
   You wake up somewhere silly, such as on the hood of the 440i, with the tower still burning.
5. **Powers that need you drunk**, from its perks: the good half starts sooner, the bad half
   is milder, falls and burns hurt less, or every beer gives back some health.

Left out, as too much for a game this short: hangovers, addiction and a drinking skill.

For the feel, from developers and players of other games:

- [Slow, loose swaying](https://answers.unrealengine.com/t/drunk-effect/320054) works better
  than heavy filters, which made some players on itch.io feel ill. More
  beer should make the sway bigger, not faster. Ours already works that way.
- [Stretching and skewing the view](https://devforum.roblox.com/t/intoxicationalcohol-effect/3100013)
  in slow pulses looks better than only turning it (done).
- No sharpening. The first Kingdom Come did that, and
  [mods exist to remove it](https://www.nexusmods.com/kingdomcomedeliverance/mods/1225).
- A slider on the settings page tones it down, for those who get motion sick (done). Some of
  the swaying always stays, as less of it makes the game easier.

**Order of building**

1. Take, open and drink a beer, with both meters, the blur and the wobble (done).
2. The feel: the sweet spot, the slow kick-in, no running and the stretched view (done).
3. The staff in the right hand, longer with every beer (done). It's tucked under the arm
   while holding a log, and the beer being drunk is in the left hand.
4. First powers, starting with slow time as it also works alone.
5. Health bar, fire damage and fire resistance.
6. Sparks, blackouts, bosses and the rest.

**Beer names.** The beers are listed in `src/beers.ts`, with made-up names for now. Real
ones (La Fin du Monde, Labatt 50, Messorem, Auval) were fine for a private game, but it's
public on the web. Final names to be decided.

First guesses, to be tuned: a beer takes 6 seconds to drink, a 5% one adds an eighth of the
way to fully drunk, and nobody sobers up before the next game.

### Sound

The goal is a camp you could recognise with your eyes closed.

Done: the engine, the action sounds, the fire, the forest with its owls and coyotes, and
the "far away" effect (`playFar` in `src/sound/speaker.ts`). A can being
opened plays on START until beers can be taken out. A collapse earns a sad trombone.

**Ambience**

- A forest bed deep in the Québec countryside: wind in the trees, crickets.
- Owls and coyotes now and then, each from its own direction.
- Once in a while, a tuned car doing pulls on a backroad, very far away (done). The game isn't
  about cars, but the Québec countryside loves them, and loves tuning them even more.

**Actions**

- Scoring points, with a bigger sound for a bigger score, to match the shouts and cans.
- Footsteps, running and jumping, including the landing.
- Opening a tallboy: the crack and the fizz. The cooler's lid too.
- Wood: picking up a log, logs knocking together (louder when they hit harder), and the
  tower coming down.
- The fire: a steady crackle that follows its size, and pops with the sparks.

**Positions (3D)**

- A sound comes from its place in the world, gets quieter with distance, and shifts
  as the player turns. It doesn't need to be perfect.
- The fire, logs and cooler sound from where they are. Animals and cars get a random
  direction each time, and it should be obvious which.

**Making things sound far away**

Done, in `playFar`. The car files are clean and close up, so the game changes them as they play:

- Muffled: distance eats the high notes first.
- Echoey: mostly reverb and faint, late echoes off the hills, with little of the
  direct sound.
- Quiet, swelling and fading as if the wind carried it.
- Moving slowly along the road, with the pitch dropping a little as it passes.
- A bit different every time: direction, distance and speed.

**Idea for later: engines made in the game.** Dominique's own ice-sim project simulates the sound
of an engine, in Rust and without dependencies, and also builds for WebAssembly. We could use it as a
library and make new pulls while the game or the lobby loads, so no two are ever the same. It could
then take over from the files we have now. Look at its `docs/size-and-speed.md` first, and make the
sounds away from the main thread so nothing stutters.

**Ideas for more engines**: a fart-can Civic, a WRX, a Harley, a minivan with a hole in its muffler, a V8 pickup, a
snowmobile without snow, a logging truck engine-braking down the hill. All of them, and what ice-sim needs
for each, are in [ENGINES.md](ENGINES.md).

Owls and coyotes can use the same effect, set less far.

**Where sounds come from**

[SOUNDS.md](SOUNDS.md) has the rules for choosing sounds, and the source of each one.

**How**

- The browser's own Web Audio does all of this: 3D positions, filters, echo and
  generated sounds. No library needed to start.
- Browsers block sound until the first click, so it begins with START.
- A volume control and a mute key come with the first sounds.
- Keep files small and few, so that the game still loads fast.

### Visuals (first twelve effects done in 0.5.0)

Keep the simple low-poly shapes, and put modern light, air and effects on top, like
Valheim does. [VISUALS.md](VISUALS.md) has what's in, what's left and what it costs.
Try them all at `/visuals.html` on the dev server.

### Campfire music

A radio or Bluetooth speaker sits near the benches, playing a playlist.

- **Goal**: a player connects their Spotify to choose the playlist, and the others
  join in through a Spotify Jam. Otherwise, use an existing web radio.
- **Constraint**: no songs that would cause licensing issues shipped with the game.

What we found (December 2026):

- **Spotify can't be built into the game.** Its
  [developer policy](https://developer.spotify.com/policy) forbids using the
  platform to make games, and forbids mixing its music with other audio. In-app
  playback also needs Premium. We found no mention of a public API for Jams.
- **Web radios need permission too.** SomaFM, for example, asks sites
  [not to link to it](https://somafm.com/linktous/) because of royalty costs, and
  has closed its API to third parties.

Options, to be decided:

1. **Shared Jam link.** The host pastes a Jam invite link into the radio, and
   clicking the radio opens it. Music plays in everyone's own Spotify app, next to
   the game. Simple, and it stays closest to the original idea, but the sound
   can't come from the radio in the scene.
2. **A radio station that agrees.** Ask a Québec campus or community station for
   permission to play its stream. The sound could then come from the radio itself.
   For effects such as distance, the station's server must also allow it (CORS).
3. **Openly licensed music.** Ship a small playlist of Creative Commons tracks,
   with each licence and credit noted in the repo. Works for everyone, offline too.

### Forest

- The forest is one kind of conifer in many sizes. We tried six native species, and Dominique
  preferred the simple conifers (26 December 2026). The six are still in git, in commit `9ec36f1`.
- No sky shows between the trunks: `src/scene/deep-woods.ts` puts a ring of dark outlines behind them.
- One unique birch has "Beau bouleau" carved into it with a knife. The Opinel
  penknife is still stuck in the trunk beside the writing (done). Logs pass through it, as
  one more solid there changes how every pile settles.

### Québec references

- A Québec flag flies on an angled pole on the dark side of the cabin (done).
- There is a road nearby, with a somewhat visible road sign bearing a classic,
  punny village name in the style of "Saint-Something-de-Something". Starting
  with **Saint-Franc-de-Boisson** (done, in `src/scene/road-sign.ts`).

### Car models

Replace the placeholder cars with better ones: more detailed than now, but much
simpler than a realistic model.

- **Style**: blocky, with large flat faces and sharper angles than the real car, but
  obviously that car. The proportions stay true.
- **BMW 440i (F32)**: done, in `src/scene/bmw-440i.ts`. About 6,000 triangles, written as
  code, so no model file is needed. Only the proportions come from
  [this Sketchfab model](https://sketchfab.com/3d-models/bmw-m4-f82-d5ef4f7ef9de458fb2e0c8acf84d0231)
  by user `890244234`; none of its mesh is in the repo.
- **Wheels**: a separate model in `src/scene/arc8.ts`, styled after the Apex ARC-8, so
  other cars can use it too.
- **Stance**: the 440i's wheels poke out of the arches by about 1.5 cm. It's a tuned sports
  car, after all.
- **Why not reuse its mesh**: it's listed as CC BY 4.0, but its internal part names
  (such as `Meshesf82chassis…`) suggest that it was taken from a game or a mod. If
  so, that licence isn't valid.
- **The other two**, chosen by Dominique: a 1992–95 Honda Civic hatch (`src/scene/civic.ts`) and
  a Toyota Tacoma Xtracab from around 1998 (`src/scene/tacoma.ts`). They share the parts in
  `src/scene/car-parts.ts`. The Tacoma's bed has a cover, as logs would float in an open one.
- **Badges** only look somewhat like the real ones, and never copy them: a few plain shapes, no lettering
  of a brand's name.
- **Method**: measure a reference, then place named points along the car's real
  creases and list the faces between them, with `src/scene/low-poly.ts`. Sink
  windows, lights and grilles into the body. Aim for 2,000 to 5,000 triangles,
  plain colours, dark windows and no interior. Check it at `/car.html`.
- Downloaded references go in `reference/`, which git ignores.

### Characters

Decided on 25 December 2026: our own, in this spirit, and the drunker the player, the drunker
the face. A first version is in the game, and on a test page. See Characters in [MULTIPLAYER.md](MULTIPLAYER.md).

- Players look like characters from **Têtes à claques**, the Québec web series.
- Their mouths are animated by **proximity voice chat**: you hear the others from
  where they stand, and see their mouths move as they talk.
- Voice comes later. Until then, friends talk on Discord.
- As with the beers, borrowing the look is fine for a private game among friends.
  If the game ever goes public, make the style our own.

**Named characters** (the system is built): type a special name, and you are that character, made by
hand. They're listed in `src/characters/named.ts`, with one placeholder for now. Dominique adds the
real ones over time.

- **Any other name is a seed** (decided and built 26 December 2026): it always gives the same
  character, on every computer. Capitals, accents and spaces don't matter. Without a name, you look
  like "Player 1", "Player 2" and so on.
- Nobody can change a named character, not even whoever has the name.
- Two friends with the same name are twins.
- Whoever types "Placeholder" gets the placeholder, until it's replaced.
- Suggestion, not decided: tell nobody which names exist, so friends find them by accident.

**Two character builders** (both built 26 December 2026):

- **For players**, on the start menu: "Change my face" (`src/mirror.ts`). It starts from the face
  that comes with the name. The browser keeps the changes for that name, and friends get to see
  them. Sliders go past normal, but not so far that parts come loose (`LIMITS` in
  `src/characters/looks.ts`).
- **For ourselves**, at `/characters.html` on the dev server. It also has everything the face and
  body do when drunk (`src/characters/stages.ts`), and goes as far as it likes. It copies a character
  as text for `named.ts`, and the address of the page holds the character too, so a link brings
  them back.
- Next: Dominique plays with it, and lists what to add or fix on the characters.
- Not adjustable yet: body size and shape, jeans, boots, ears, where the eyes and the mouth sit,
  eyebrow thickness, and the shirt's pattern.

### Easter eggs

Random events where cultural references briefly pop up around the map. Easy to
miss, and never announced.

- The **chasse-galerie**, the flying canoe of the legend, crosses the night sky.
- **Khn and Klek** from Angine de poitrine hide behind the cars for a short while,
  peeping out.
- The **Bonhomme Sept Heures**, the bogeyman who carries off children still up
  after seven. Look: a hunched old man with a huge grinning face, glowing yellow
  eyes, a battered top hat, a tattered coat over a red waistcoat, a cane, and a
  child struggling to get out of his burlap sack.
- The **loup-garou**, the werewolf of French-Canadian folklore.
- The **wendigo**, from the stories of Algonquian peoples. It's part of living
  cultures, so read up on it before designing it.
- More to come.

In multiplayer, everyone should get the same event at the same time, so that
"did you see that?" works.

### Performance

**Goal**: super smooth on any computer, old laptops included.

First report (December 2026, v0.1.0): a lot of input lag when looking around, in
Chrome on Windows. **Still to be confirmed as fixed on that computer.** Ask for a
screenshot after pressing F, which shows the frame rate, resolution and graphics card.
If the card is called SwiftShader or "Basic Render", Chrome isn't using the real one.

Done in 0.2.2, measured on a Mac:

- 76 draws per frame instead of 273. Fixed scenery is merged (`src/scene/merge.ts`), and
  all logs are one mesh that the graphics card moves (`src/scene/logs.ts`). With the
  processor slowed down 6 times, a frame went from about 13 ms to 7.
- The resolution drops by itself on slow graphics cards, and only if that helps
  (`src/resolution.ts`). Resolution was by far the biggest cost there.
- The player's ears move only when the player does. Updating them in every frame cost
  more than any other code of ours.
- Four times fewer triangles behind the start menu.
- Unused sounds are no longer generated, which froze the page at first.

Left, if that isn't enough:

- The fire's shadows, about a quarter of the graphics card's time. They could update every
  other frame.
- The glow over the whole screen.
- Seven lights on every surface.
- **The characters** (done in 0.7.1). Each one is a single mesh now, whose parts are moved by the
  graphics card (`src/characters/fused.ts`), plus one for all their cans. A friend takes about 8
  draws instead of 78, shadows included. All of them share one material, so nobody has to wait
  for it to be prepared when somebody joins.
- The twelve visual effects of 0.5.0, which more than triple the graphics card's work. Each can
  be turned off in the settings. The game could do that by itself on slow computers.

### To do

- [ ] **Next**: the rest of [Up next](#up-next-decided), starting with drinking.
- [x] A timer for everything, in your face for the last 5 seconds (see above).
- [ ] Tune the times and penalties in `src/timers.ts` after a few evenings.
- [x] Everybody sits down between turns (see above).
- [ ] The smoke break (see above).
- [ ] Tune the volumes by ear on the settings page, press "Copy levels" (dev server only)
      and make the result the new 100%.
- [ ] Confirm that it runs smoothly on slower computers (see Performance above).
- [x] Make the characters lighter to draw (see Performance above).
- [ ] Mobile support: touch controls for walking, looking, and picking up, turning and
      placing logs, and a layout that fits. It replaces the message phones get now.
      Needs the performance work first.
- [x] Scoring for each log, and a best score.
- [x] Points for a collapse.
- [ ] Tune the scoring by playing.
- [ ] Sound (see Sound above), in this order:
  - [x] Sound engine: 3D positions, volume and mute, starting with START.
  - [x] Generated action sounds: scoring, footsteps, jumping, wood, cooler, collapse.
  - [x] Fire crackle, from the fire itself.
  - [x] Forest ambience, owls and coyotes.
  - [x] "Far away" effect.
  - [x] Real recordings of the fire, footsteps, logs, cans and crickets.
  - [ ] Pick the best recordings by ear, then delete the generated ones they replace.
  - [ ] A real recording of a cooler lid.
  - [ ] Distant car pulls: moving along the road, with the pitch dropping as they pass
        (waiting on files from Dominique).
  - [x] Opening a beer can.
- [ ] Radio near the benches: pick a music source (options above), then model it.
- [x] The "Beau bouleau" birch with the Opinel, hidden among the trees.
- [x] Québec flag, on an angled pole on the dark side of the cabin.
- [x] Detailed BMW 440i in the driveway.
- [x] BMW 440i: more aggressive wheel offset, slightly out of the arches.
- [x] Detailed models for the hatchback (Honda Civic) and the pickup (Toyota Tacoma).
- [x] Road and Saint-Franc-de-Boisson sign, where the driveway ends.
- [x] Player characters: goofy looks, drunk faces, walking and carrying.
- [ ] Named characters: replace the placeholder with real ones, over time.
- [x] Character builder prototype, for ourselves.
- [x] Every name its own look, and a character builder for players.
- [x] Text chat, as minimal as possible.
- [ ] Proximity voice chat, with mouths that move.
- [x] Friends' sounds: footsteps, beers and logs, heard from where they are.
- [x] Tuned cars on distant backroads, from ready-made files.
- [ ] Engine sounds made in the game with ice-sim, instead of those files (see Sound above).
- [ ] More distant engines and scenes: pick from [ENGINES.md](ENGINES.md).
- [ ] Easter eggs: a random event system, then the ones listed above.
- [ ] Beer list: powers, alcohol content and rarity for each.
- [x] Wizard staff.
- [ ] Carried burning logs should light their surroundings.
- [ ] Decide what happens when the pile runs out.
- [ ] Decide whether building outwards or low on the base is too safe, now that
      height is rewarded.
