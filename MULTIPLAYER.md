# Multiplayer: the map

**Status: planning. Only the first characters are built, on a test page. Only what's marked
"Decided" is decided.**
Looked up on 25 December 2026. Effort is a rough guess: S, M or L.

The goal, from the start: click "Invite", send a link, and a friend who opens it is standing
by the fire. No accounts, nothing to install.

## What we need for sure

Whatever you decide below, these have to exist.

| Piece | What it is | Effort |
|---|---|---|
| **A game for several players** | Today the simulation has one player, one held log, one score and one drunkenness. Each becomes one per player, plus whose turn it is | M |
| **Saving and loading the tower** | Every log's place, heat and size, the fire and the turn, packed up and sent. Also lets someone join halfway, or reconnect | M |
| **A meeting place** | A small server that knows who is in which room. GitHub Pages only serves files, so it can't do this | M |
| **Invites** | An Invite button that copies a link such as `…/franc-boisson/#grosse-buche-4823`. Opening it asks for a name and drops you in | S |
| **A lobby** | Who's here, who's ready, and the turn order. The start menu with friends standing around in it would do | S to M |
| **Characters** | A body others can see: walking, running, jumping, looking around, carrying a log, drinking, holding the staff, staggering, being thrown by an explosion later | L |
| **Name tags and turn signs** | Who is who, and a very obvious "IT'S YOUR TURN" | S |
| **Smooth movement** | Others' positions arrive some 10 times a second and are blended in between | S |
| **Sounds from others** | Footsteps, burps and logs from where they stand. Our 3D sound already does the hard part | S |
| **Points for a collapse** | Already decided in PLAN.md, except for the amounts | S |
| **When things go wrong** | Someone leaves, loses the connection, falls asleep, or hides the tab during their turn | M |
| **Same version for everyone** | Someone with yesterday's version still open gets asked to reload | S |
| **A pause that isn't** | Esc opens the menu, but the world goes on | S |

Things in our favour:

- The rules are in Rust, apart from the drawing, and are tested.
- Everyone can make the same logs from one shared number (the seed), so shapes never need sending.
- 36 logs is little data: about 1 KB for all of their places, and only a few move at a time.
- Turns mean that only one person touches the tower at a time.

## The big question: whose computer runs the physics?

This decides how placing a log *feels*, and that is the whole game.

| Option | Feel | Good | Bad |
|---|---|---|---|
| **A. Whoever's turn it is** (decided) | Placing a log is as direct as playing alone, for everyone | The tower is already frozen when a turn starts, which is the perfect moment to hand it over. If someone leaves, the others still have the tower | Others see it slightly late. A cheater could cheat, but they're your friends |
| **B. The player who created the room** (the earlier leaning) | Perfect for them. Everyone else moves logs with a delay | A common, well-known setup | The delay hits the most delicate moment. If they leave or hide the tab, the game stops for everybody |
| **C. A server** | A delay for everyone | No cheating. Survives anyone leaving | The most work, and a server that computes all the time costs money |

## How the computers talk

| Option | Good | Bad |
|---|---|---|
| **1. Through a small server** (decided, on the free plan): Cloudflare Durable Objects, over WebSockets | Works on nearly every network, as it's an ordinary connection. One place that knows the turn, the scores and the latest tower | One account to create. Everything takes a detour through the server |
| **2. Directly between browsers** (WebRTC) | The shortest route. Needed for voice anyway | Some networks block it, and then a relay is needed. We found no recent, reliable figure for how often: old or anecdotal ones hover around 20 to 30% |
| **3. Directly, with a ready-made library** such as [Trystero](https://github.com/dmotz/trystero) | No server of our own. It finds the others through public networks, and carries voice | Same blocked networks, and we depend on strangers' relays. Nobody holds the game's state |

With option A for the physics, the detour in 1 hardly matters: the one placing a log doesn't
wait for anyone.

**What it costs.** [Cloudflare's free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
allows 100,000 requests a day, where 20 incoming messages count as one, and outgoing ones are
free. Our estimate for four players is 50 messages a second, or 9,000 requests an hour, so
about **11 hours of play a day for free**, all rooms together. Past that it stops until the
next day, or costs from $5 a month.

**Voice** is Discord for now. Later it's proximity chat in the game (decided): you hear people
from where they stand. It goes directly between browsers, with the same server to
introduce them. Relaying it where needed costs
[nothing for the first 1,000 GB a month](https://developers.cloudflare.com/realtime/sfu/pricing/).

## Characters

| Option | Good | Bad |
|---|---|---|
| **1. Our own, built and moved by code** (decided) | Fits the cars and the camp. Drunk wobbling comes straight from the drunkenness, so nobody staggers the same way. Original, as the game is public | We have to make them funny ourselves, and it takes some tries |
| **2. Free ready-made ones** | Quick, and professionally animated. [Quaternius](https://quaternius.com/packs/universalanimationlibrary.html) has over 120 animations, partly free, and [KayKit](https://kaylousberg.itch.io/kaykit-character-animations) 133, both free of rights (CC0) | Looks like other games. No drunk lumberjacks with duct-taped staffs, as far as we saw |
| **3. A mix**: our own bodies on a ready-made skeleton | Good walking, our own look | The most technical |

Mixamo is the other well-known source. Its terms couldn't be read, so check them before using it.

The Têtes à claques idea fits option 1 very well: a big potato head, tiny body, huge mouth
that moves with your voice. "Inspired by" and not copied, since the game is public.

**First version built**: `/characters.html` on the dev server shows one with a slider from sober to
finished, or all five stages in a row. `src/characters/stages.ts` holds what the face does at
each stage. Everything about someone's looks comes from one number, so that's all that has to
be sent to the others.

Still to do before they join the game: walking, running and jumping, carrying a log, drinking,
and drawing one in fewer goes (about 85 now, shadows included, which is a lot times six).

Decided: they have to look silly, stupid and goofy, and **the drunker you are, the drunker you
look**. What changes along the way:

- Eyelids droop, one lower than the other, and the eyes stop agreeing on a direction.
- The nose and cheeks go red, then the whole potato.
- The mouth hangs open, the grin goes crooked, and the tongue comes out.
- The head gets too heavy for the neck, and the body sways to catch up with it.
- Hiccups travel through the whole body. The tuque slides down over one eye.
- The shirt creeps up the belly, the beer tips over, and in the end they fall asleep on their
  feet and wake up with a start.

## What you need to decide

**Before building anything** (all decided on 25 December 2026):

| # | Question | Decided |
|---|---|---|
| 1 | Who runs the physics? | Whoever's turn it is |
| 2 | How do computers talk? | Small Cloudflare server, on the free plan. Dominique creates the account |
| 3 | How many players? | Up to 6. With more, you wait too long for your turn |
| 4 | Can you touch logs when it isn't your turn? | No. Walk, drink, heckle. Sabotage comes from powers |

**Before the first real match:**

| # | Question | Recommendation |
|---|---|---|
| 5 | How does a match end? | **Decided: there are no rounds, just one campfire that everyone takes turns adding logs to.** Still open is who wins. Recommended: the collapse ends the game, as it does alone, and most points wins once the culprit has paid. Anyone can then start a new fire |
| 6 | What does a collapse cost, and what do the others get? | The culprit loses 1,000. The one before gains 500, then 250, and so on, down to zero for the last |
| 7 | What if someone takes forever? | After 90 seconds their log is dropped where it is and the turn passes. The fire usually gets there first |
| 8 | Someone leaves or loses the connection? | Their character falls asleep on a bench and is skipped. They can come back with the same link |
| 9 | Can people join halfway? | Yes, at the end of the turn order, with zero points |

**Can wait:**

| # | Question | Recommendation |
|---|---|---|
| 10 | What do characters look like? | **Decided: our own**, in the spirit of Têtes à claques, as goofy as possible. Simple shapes with a name on them until they're ready |
| 11 | Voice chat from the start? | **Decided: Discord for now**, proximity voice chat in the game eventually |
| 12 | Do players bump into each other? | Later, and only as a joke or a power |
| 13 | Is the drunkenness of others visible? | **Decided: yes**, in the face most of all, see Characters. The staff's length tells the rest |
| 14 | Strangers and public rooms? | No. Links between friends only, so no moderation needed |

## Order of building

Each step can be tried on its own, and playing alone keeps working all along.

1. **Several players in the simulation**, and saving and loading the tower. Nothing changes on screen.
2. **Hello, friend**: the server, the invite link, and simple shapes with names walking around the
   same camp. The first thing to try with a real friend.
3. **Taking turns**: one shared tower, passed on each turn. *From here on it's a game.*
4. **A whole game**: lobby, points for a collapse, an ending, leaving and coming back.
5. **Real characters**, designed on their own test page. The page and
   the drunk faces need nothing from the other steps, so they can come first.
6. **Proximity voice chat**, with moving mouths.
7. **Mayhem**: powers against others, the firewood run, health, falling over.

## Unknown until we try

- How late others see things, for real, between two homes.
- Whether two or three seconds of settling logs look right to the watchers.
- How six characters weigh on slow computers, now that the effects do too.
- What happens when the player whose turn it is hides the tab: browsers stop drawing then, and
  our simulation with it. The server has to notice and pass the turn.
- How long one fire lasts with six players. The pile has 36 logs, so six turns each, and then
  someone has to go on the firewood run (see PLAN.md).
- Whether waiting for your turn is fun. If not, this matters more than all the rest.
