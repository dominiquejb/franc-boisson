# Engine sounds

Ideas for what else could be tearing around Saint-Franc-de-Boisson at night. We never see any of these:
they only have to be recognisable from two villages away. The game isn't about cars, but the countryside is.

The engines come from ice-sim, Dominique's own engine simulator, so this is also a wish list for that project.
How distant cars work today is in [SOUNDS.md](SOUNDS.md).

> [!NOTE]
> A brainstorm from 26 December 2026. Nothing here is decided. What each one needs is our estimate from
> reading ice-sim's code, and none of it has been tried.

## In the game now

| Engine | Who's driving |
| --- | --- |
| Honda B18C5, with VTEC | The Civic's cousin |
| BMW B58, turbo with flutter | Someone who just finished paying for it |
| BMW S54 | Someone who will never finish paying for it |
| Toyota 2JZ, one big turbo | A man with one topic of conversation |
| Toyota 5VZ-FE, supercharged | The Tacoma's evil twin |

ice-sim also makes a Ferrari F136. A Ferrari on a gravel road in the woods is funny exactly once, so it would
make a good rare event.

## What makes one worth adding

Distance eats the high notes, so from the campfire you mostly hear the rhythm and how the pitch moves.

- **Good:** an odd rhythm (V-twin, boxer, V8), a pitch that does something strange (snowmobile), or a clear
  story (someone missing a gear).
- **Wasted:** anything whose charm is a whistle, a hiss or a slightly different six-cylinder. The 2JZ and the
  B58 are already hard to tell apart out there.

## The candidates

**Effort**, for ice-sim: **S** is a new description of an engine and a car, with the code as it is.
**M** is a new part of the simulation. **L** is a different kind of engine.

### Tuned cars

| Engine | Why it belongs here | What you'd hear | Effort |
| --- | --- | --- | --- |
| **Tired Civic with a fart can** (Honda D16) | Every village has one. It is the law | A loud, flat drone that takes forever to go anywhere. All noise, no arrival | S: small single-cam four, long pipe, a big can that silences nothing |
| **Subaru WRX** (EJ turbo boxer) | Dirt roads, snow, and a driver who thinks this is a rally | The off-beat boxer rumble. The easiest of all to name from afar | S: its rumble comes from headers of unequal length, which ice-sim can describe already |
| **Volkswagen VR6** | There's always one Golf person | A hoarse, warbly howl | S: uneven pipe lengths again |
| **Mustang or old Camaro** (cross-plane V8) | Saint-Jean weekend, all summer long | Lumpy burble, then a roar | M: the uneven beat within each bank, and an exhaust for each. Already on ice-sim's own list |
| **Evo with anti-lag** | The WRX driver's sworn enemy | Gunshots between gears, echoing off the hills. The owls resign | M: fuel burning in the exhaust. Also on its list |
| **Mazda RX-7** (rotary) | Rare, loud, and probably about to break down | Brap brap brap at idle, then an angry bee | L: no pistons at all |

### Trucks and the working countryside

| Engine | Why it belongs here | What you'd hear | Effort |
| --- | --- | --- | --- |
| **Straight-piped V8 pickup** | Doesn't haul anything. Never has | Like the Mustang, but slower and prouder | M: the same V8, with a truck's gearbox |
| **Minivan with a hole in the muffler** (Dodge Caravan V6) | The true car of the people. Someone's mom, late for bingo | A farting V6 at perfectly legal speeds | S: the V6 is there, so cut the exhaust short |
| **Logging truck, engine-braking** | It's the forest, and they do drive at night | A deep machine gun rolling down the hill for 20 seconds | L: a diesel, and valves that open at the wrong time on purpose |
| **Cummins pickup** | Rolling coal at nobody, in the dark | A clattering growl and a big lazy turbo | L: a diesel. Much less once the logging truck works |
| **Old farm tractor** | Haying at 11 p.m., because rain is coming | Putt, putt, putt, for a very long time | L: a diesel, but a slow and simple one |

### Things that shouldn't be on the road

| Engine | Why it belongs here | What you'd hear | Effort |
| --- | --- | --- | --- |
| **Snowmobile** (two-stroke twin) | Ski-Doo was born in Valcourt. There is no snow. That won't stop anyone | A frantic ring-ding whose pitch stays put while the speed climbs | L: a two-stroke, and a belt drive instead of gears |
| **Quad or dirt bike** (big single) | The real public transit | One big thump at a time, stopping, starting, getting stuck | S: one cylinder, short gears |
| **Harley** (45° V-twin) | Uncle Réjean's second youth | Po-ta-to, po-ta-to, then a lot of noise for very little speed | S: two cylinders with uneven firing |
| **Sport bike** (1,000 cc inline four) | Goes from one end of the valley to the other in one breath | A scream that climbs forever | S: like the Honda, up to 14,000 rpm |
| **50 cc scooter** | Lost his licence, not his thirst. On his way to the dépanneur | A mosquito giving its all, for a full minute | L: a two-stroke. Free once the snowmobile works |
| **Chainsaw** | Someone else's log pile is running out too | Rips, pauses, rips. Then a tree falls | L: also a two-stroke |
| **Float plane** (nine-cylinder radial) | There's a lake somewhere. Nobody should fly at night, and yet | A slow drone crossing the whole sky | M: the engine is easy, the propeller is new |

## Scenes, not only pulls

Who's driving matters as much as the engine. ice-sim already takes drives as text, so some of these are free.

| Scene | Needs |
| --- | --- |
| Second to fifth along the whole valley, fading out for good | Nothing new, only a longer drive |
| The full rev limiter solo at a stop sign, for nobody | Nothing new |
| A missed gear: revs, silence, shame, second attempt | A drive step for it |
| A race where the second car clearly loses | Nothing new: the game plays two at once already |
| A pull, a tire squeal, a long silence. Then a door slams | Tires, from the game's side |
| It won't start. It won't start. It starts! Everybody cheers | A starter motor and idling |
| A race, then 20 seconds later, a very distant siren | A siren made in the game |
| A car horn answered by the coyotes | Only the game: a horn, and their existing calls |

They could also follow the evening: tuned cars early, stranger things as people get drunk, and the logging truck
when nobody has spoken for a while.

## Suggested order

1. **Four cheap ones with a clear rhythm:** the fart-can Civic, the WRX, the Harley and the holey minivan. All
   S, and none sounds like what we have.
2. **The cross-plane V8.** One change gives us the Mustang and the pickup.
3. **The two-stroke.** The snowmobile is the most Québécois sound on this page, and it brings the scooter and the
   chainsaw with it.
4. **The diesel**, for the logging truck. Then the Cummins and the tractor.
5. The rotary, the plane and anti-lag, for the love of it.

## From files to engines made in the game

Today each engine is one MP3 of 55 to 85 KB, so we hear the same drive every time. Both projects lean towards
making them in the game instead: a few new ones in the background each time it loads, with a random engine,
drive and start. An engine is then a few hundred bytes, so a long list like this costs almost nothing to download.

By ice-sim's own measurements, one clip takes about 5 seconds to make on a fast Mac, and about 1 second at a
quarter of its precision. That lower quality hasn't been judged by ear, but distance hides exactly what it loses.
It has to happen in the background, so nothing stutters. The clips should come out clean and close up, as the
game adds the distance.
