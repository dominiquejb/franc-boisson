# Sounds

Where every sound in the game comes from, and why. When a sound changes, change it here
too.

## The rules

- **Real recordings for anything people know by ear**: fire, footsteps, wood, cans and
  animals. We first generated everything but the animals, and the footsteps, the can and
  the fire sounded too synthetic.
- **Generated sounds for what isn't real anyway**, such as the scoring tune. They're
  original, and there's no file to download. The gulps, burps and duct tape are generated too, until
  there are recordings to replace them.
- **One sound per file.** The fire alone, the night alone, each animal alone. The game
  puts each one in its own place, so the fire comes from the fire. A recording of a
  whole campfire scene can't do that, however good it is.
- **Free to use, for certain.** Public domain (CC0) first, then CC BY with credit. No
  non-commercial or unclear licences, as the game is public.
- **Animals that live in Québec.**

## Recordings in the game

All from [Freesound](https://freesound.org) and in the public domain
([CC0](https://creativecommons.org/publicdomain/zero/1.0/)), according to their pages in
December 2026. No credit is required, but they deserve it.

> [!NOTE]
> The camp sounds are first guesses, chosen from measurements rather than by ear.
> They still have to be compared with the [other candidates](#other-candidates).

### The camp

In `src/sound/recordings/`. Any file added there as `<name>-<number>.mp3` becomes one
more take, picked at random.

| Sound | Files | What it is | By |
| --- | --- | --- | --- |
| Fire | `fire-*` | [A fireplace, crackling non-stop](https://freesound.org/s/414767/) | samarobryn |
| Single crackles | `firePop-*` | [Sticks burning, close up](https://freesound.org/s/588401/) | FunWithSound |
| Night | `night-*` | [Crickets in a New York State park](https://freesound.org/s/587907/) | timothyd4y |
| Walking, jumping | `walking-*` | [Walking on moss](https://freesound.org/s/770095/) | Vrymaa |
| Running, landing | `running-*` | Running on moss, from the same recording | Vrymaa |
| Log on log | `knock-*` | [Heavy logs falling on logs](https://freesound.org/s/734628/) | Vrymaa |
| Log on anything else | `thud-*` | [A big log landing on dirt](https://freesound.org/s/584891/) | KrystianPawlowski |
| START | `canOpening-*` | [A can cracked open](https://freesound.org/s/61392/) | gleepglop |
| Empties raining down | `emptyCan-1`, `-2` | [A can dropped](https://freesound.org/s/693515/) | JHo3000 |
| Empties raining down | `emptyCan-3` to `-5` | [Cans tumbling](https://freesound.org/s/432382/) | Fedor_Ogon |

### The animals

In `src/sound/nature/`. `src/sound/nature.ts` sets how often each is heard, and from how
far.

| Sound | Files | Recording | By | Where |
| --- | --- | --- | --- | --- |
| Coyotes | `coyotes-*` | [Coyotes howling](https://freesound.org/s/571098/) | TRP | Prince Edward County, Ontario |
| Barred owl | `barred-owl-*` | [Atlanta Barred Owl - Backyard](https://freesound.org/s/67206/) | HootOwl | Atlanta, Georgia |
| Great horned owl | `horned-owl-*` | [Great Horned Owl Hoot](https://freesound.org/s/479588/) | craigsmith | Unknown |

### The cars

In `src/sound/cars/`. They aren't recordings, but simulated engines, made by Dominique with their own
project, ice-sim. No samples are involved, so there's nobody to credit or ask. `src/sound/cars.ts` sets how
often each is heard, how loud, and from how far.

| File | Engine | From ice-sim's `out/` |
| --- | --- | --- |
| `honda-b18c5` | Honda 1.8 with VTEC, for the Civic crowd | `b18c5-drive` |
| `bmw-b58` | BMW 3.0 turbo, as in a later 440i | `b58-drive-flutter` |
| `bmw-s54` | BMW 3.2 from the E46 M3 | `s54-drive` |
| `toyota-2jz` | Tuned Supra, with turbo flutter | `2jz-drive-flutter` |
| `toyota-5vz` | Toyota 3.4 V6 with a supercharger, as in a 1998 Tacoma | `5vz-drive` |

Ideas for more are in [ENGINES.md](ENGINES.md).

- They're only made smaller here: mono and 64 kbps, as distance eats the rest anyway.
- **Don't use** its `*-reference-revving` and `compare-*-revving*` files. They're for comparison with
  keir.is/revving, which has no licence.
- They come from anywhere on the horizon, and sometimes a second car is chasing the first. How often,
  how far and how loud is all in `src/distant-cars.ts`. The further, the quieter: the volume halves with
  every third of the way to the other side of the valley. At 0.5 they're about as loud as the
  crickets, and closer than that they're louder.
- `playFar` makes them sound far away, as for the animals. They also fade in and out, move along the
  road, drop in pitch as they go by, and lose their deepest bass.
- Each player hears their own cars, like the animals.

### What we did to them

We started from Freesound's high-quality previews, cut them into single sounds, filtered
out the rumble and evened out the volume. The fire and the night were made to join up
with themselves, so they can play forever.

The game then changes the pitch and volume a little each time, and adds distance,
direction and echo. Animals also go through the "far away" effect (`playFar` in
`src/sound/speaker.ts`).

## Generated in the game

Our own, made by `src/sound/recipes.ts` when the page loads:

- Scoring: the wooden notes, the fanfare for big scores, and the cash register.
- A collapse: the crash and the sad trombone.
- Picking up a log.
- The cooler's lid. We found no good free recording, so a real one would be welcome.
- The echoes of the clearing and the valley.

It also still makes the fire, footsteps, logs and cans that the recordings replaced.
They play only if a recording fails to load, and can go once the recordings are settled.

## Friends

Friends make the same sounds as the player, from where they are, and in the same volume groups.
`src/sound/friends.ts` decides what is heard, how far it carries, and how much can play at once.

- **Steps, jumps, beers and benches** are worked out from where friends say they are and what they
  hold. Someone who just came in, or who was away for a while, starts out silent.
- **Logs** hit things on the computer of whoever's turn it is, which sends the loudest hits along with
  where the player stands. The others hear them a tenth of a second later, as that's when they see them.
- To check without ears, `heard` in the console of the dev server lists what played lately, when,
  from where, and whether it came from a friend.

## Other candidates

Also CC0 and from Freesound. Downloaded and compared, but not in the game.

| For | What it is | By |
| --- | --- | --- |
| Fire | [A campfire in Vermont](https://freesound.org/s/40699/) | Spandau |
| Night | [Katydids and crickets in Pennsylvania](https://freesound.org/s/532301/) | widgetstudios |
| Night | [A campfire in a forest at night, in Charlevoix](https://freesound.org/s/248303/) | Duophonic |
| Footsteps | [Boots in a forest](https://freesound.org/s/777605/) | YannSauvin |
| Footsteps | [Dirt and gravel](https://freesound.org/s/264469/) | aglinder |
| Can opening | [One with a long hiss](https://freesound.org/s/443017/) | cribbler |
| Log on log | [Logs thrown on a pile](https://freesound.org/s/575904/) | zeteny_zpx |

- **Charlevoix** was the night until we wanted the fire on its own: it has a campfire in
  it. It's the only one recorded in Québec, and is still in the repo as
  `src/sound/nature/forest.mp3`.
- **Rejected:** [a landing](https://freesound.org/s/819656/) by DeqstersLab. It's marked
  CC0, but was made from two other recordings whose licences we couldn't confirm.
  Landings use the running steps instead.

## Still to find

- A cooler lid.
- Music for the campfire radio (options in [PLAN.md](PLAN.md)).

## Listening to them

<https://dominiquejb.github.io/franc-boisson/sounds.html> plays the generated
sounds, the animals and the cars one by one, close up and far away.

<https://dominiquejb.github.io/franc-boisson/distant-cars.html> is only for the cars in the distance: any car from any
distance, races, a map of where they are, and sliders for everything in `src/distant-cars.ts`.

Both are also on the dev server, where they follow what you change.
