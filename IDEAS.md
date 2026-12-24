# Claude's ideas, to triage

Suggestions from Claude (24 December 2026), kept apart from [PLAN.md](PLAN.md), which holds
Dominique's. Nothing here is decided. Move what you like to the plan and delete the rest.

Size: **S** is one sitting, **M** a few, **L** a project of its own.

## If you only read five

1. **Drink the beer** (M). It's the name of the game, the scoring already has a slot for it,
   and the cooler already opens. Start with a single beer and no powers: click a can,
   drink it, the view sways, and every log is worth more. See if that's fun before
   designing twenty beers.
2. **"Beat my tower" link** (S). After GAME OVER, a button copies a link and a boast:
   "1,874 points, 55 cm. Fais mieux, champion." Whoever opens it plays with the same pile
   and sees the score to beat. It's a taste of multiplayer with no server.
3. **Instant replay of the collapse** (M). The last 4 seconds again in slow motion from a
   dramatic angle, trombone included. Dropping the tower should be the best part.
4. **Pass the keyboard** (S). Two to six names typed in the menu, one computer, turns in
   order. It allows points for a collapse, and playing with real friends and real beer,
   long before online multiplayer.
5. **A first-turn helper** (S). New players don't know that a held log can be turned with
   the right mouse button. Show it once, big, the first time they hold one.

## Playing

- **Shadow where the log will land** (S). A faint outline under the held log. Depth is hard
  to judge at night, and losing because of that feels unfair.
- **Pile of the day** (S). Everyone gets the same logs each day, with a separate best score.
- **Weird logs** (S to M). One or two per pile: a frozen one that won't burn for a minute, a
  huge one worth double, a hockey stick, a canoe paddle, a 2×4 with a nail in it.
- **Combos** (S). Several logs placed within 10 seconds of each other raise a multiplier.
  It rewards greed, which brings the tower down.
- **Wobble warning** (S). The tower creaks and the music tightens when it's about to go.
- **Medals for stupid things** (S). "Threw a log at the 440i." "Opened the cooler ten times
  without drinking." "Built for eight minutes."
- **Someone to play against** (L). Mononcle Réjean, who builds badly and gloats in joual.

## Going way too far

- **Things react to logs** (S). Hit the 440i and its alarm goes off. Hit the cabin and a
  light goes on: "Y'a-tu du monde qui essaye de dormir?"
- **A raccoon steals logs** (M) if a turn drags on, walking off with the best one.
- **Cans pile up** (M). Each game leaves a few empties behind, until the camp looks like the
  start menu again.
- **Northern lights** (S) for a score over 3,000.
- **Snow mode** (M) from December to March: tuques on the stakes, a snowbank for a cooler,
  and Caribou instead of beer.
- **Saint-Jean mode** (S) on 24 June: fireworks for each log, flags everywhere.
- **Moustiques** (S). A whine in one ear that comes closer the longer you dawdle.

## Look and feel

- **Smoke** (S). There's a fire without any, and it would drift nicely in the firelight.
- **Logs crumble** (M) into glowing chunks at the end, rather than shrink away.
- **A small jolt** (S) of the camera when a log lands hard, more for a collapse. With an
  off switch.
- **Hands** (M). Two blocky mitts on the held log. They'd need to exist for drinking anyway.
- **Raw mouse input** (S). Skips Windows' mouse acceleration, which shooters do too. It
  changes how aiming feels, so it should be tried rather than assumed.

## Settings people will ask for

- **Mouse speed, and inverted up and down** (S).
- **Remappable keys** (S). WASD already works by position on other keyboards.
- **French** (S). The shouts are in Québécois and the rest is in English. That's funny as it
  is, but a French version could be funnier.

## To decide

- **Beer brands.** The plan says real names are fine for a private game. It's public on the
  web now, so choose the parody names before drinking is built. Same question for the
  Têtes à claques look.
- **A licence for the code.** The repo has none, which legally means nobody may reuse it.
  That may be what you want.
- **Knowing if anyone plays.** A simple visitor counter without cookies would tell. Not
  added, since it sends data about players somewhere.

## Under the hood

- **Smaller recordings** (S). They're about half of the download. Once you've picked the
  sounds, the long loops can be shortened and saved smaller, checked by ear.
- **A test in a real browser** (M) before each publish: press START, place a log, no
  errors. Today only the physics is tested automatically.
- **Physics in its own thread** (M). Not needed: it takes well under a millisecond.
- **A smaller physics file** (tried, not worth it). Built for size it's 30% smaller, about
  0.2 MB, but up to three times slower while logs tumble.
