# Multiplayer: the map

**Status: online since 0.7.0. Friends join by link and build one tower together. Only what's marked "Decided" is
decided.**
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
- 36 logs is little data: about 2 kB for all of their places, and only a few move at a time.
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
finished, or all five stages in a row, and is a character builder now (see PLAN.md). `src/characters/stages.ts` holds what the face does at
each stage. Someone's looks come from their name, so
there's nothing to send. Only a look that the player changed goes along, as a short text (`look` in
`src/net/protocol.ts`).

They walk, run, jump, carry logs and drink in the game now, and are light enough for six.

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
| 2 | How do computers talk? | Small Cloudflare server, on the free plan. Dominique has the account |
| 3 | How many players? | Up to 6. With more, you wait too long for your turn |
| 4 | Can you touch logs when it isn't your turn? | No. Walk, drink, heckle. Sabotage comes from powers |

**Before the first real match:**

| # | Question | Recommendation |
|---|---|---|
| 5 | How does a match end? | **Decided: there are no rounds, just one campfire that everyone takes turns adding logs to.** Still open is who wins. Recommended: the collapse ends the game, as it does alone, and most points wins once the culprit has paid. Anyone can then start a new fire |
| 6 | What does a collapse cost, and what do the others get? | The culprit loses 1,000. The one before gains 500, then 250, and so on, down to zero for the last |
| 7 | What if someone takes forever? | **Decided: everything has a timer**, in your face for the last 5 seconds, and being late is punished. **Built**: 60 seconds for a turn and 15 to sit down, all in `src/timers.ts`. Whoever is next runs the wait for the benches, going by where the others say they're sitting |
| 8 | Someone leaves or loses the connection? | **Built**: they're skipped, and get their seat and points back with the same link. Later, their character could fall asleep on a bench instead of vanishing |
| 9 | Can people join halfway? | **Built**: yes, with zero points |

**Can wait:**

| # | Question | Recommendation |
|---|---|---|
| 10 | What do characters look like? | **Decided: our own**, in the spirit of Têtes à claques, as goofy as possible. They're in the game. Some names get a character made by hand, see PLAN.md |
| 11 | Voice chat from the start? | **Decided: Discord for now**, proximity voice chat in the game eventually |
| 12 | Do players bump into each other? | Later, and only as a joke or a power |
| 13 | Is the drunkenness of others visible? | **Decided: yes**, in the face most of all, see Characters. The staff's length tells the rest |
| 14 | Strangers and public rooms? | No. Links between friends only, so no moderation needed |

## Order of building

Each step can be tried on its own, and playing alone keeps working all along.

1. **Several players in the simulation** (done), and saving and loading the tower. Nothing changes
   on screen. How it works:
   - Everyone's computer has the whole game, but only the current player's moves logs and burns
     the fire (`crates/core/src/seats.rs`). The others show what they receive.
   - `save` packs the campfire into about 2 kB: every log's exact place, speed, heat, burn and
     size, the fire, the turn and the points (`crates/core/src/save.rs`). The same bytes hand
     over a turn, let the others watch, and let someone join halfway.
   - The tower and the pile arrive exactly as they were. The pile then holds still until someone
     takes a log, or some logs would slip by themselves.
   - Where you stand and how drunk you are stays with your own computer.
   - Whoever leaves is skipped, and gets their points back if they return.
   - A save only loads in the same version of the game.
2. **Hello, friend** (done): the server, the invite link, and friends walking
   around the same camp, with their real faces instead of the simple shapes we had planned.
   - `npm run server` runs the server on this computer, next to `npm run dev`. The code is in
     `server/room.ts`, and `npm run test:server` tests it.
   - `npm run server:publish` puts it online. Do it before pushing a game that needs the
     change. Its address is in `.env.production`. Without one, the game hides the invites.
   - The server knows who has which seat, passes messages on, and keeps the latest campfire. It
     doesn't know the rules of the game.
   - A tab that says nothing for 12 seconds, such as a hidden one, loses its turn. It gets its
     seat and points back when it returns. So does a reloaded page.
   - Anyone can start a new fire with R after a collapse, and everybody gets the same one.
   - If the server can't be reached, you play alone.
   - There's a text chat (Enter), as simple as can be, by decision: the server passes each line on
     and keeps nothing, so whoever comes later doesn't see it (`src/chat.ts`).
   - The cooler is shared too: an open lid, and the beers that are gone.
   - Everyone needs the same version of the game, so it keeps itself up to date (`src/updates.ts`).
     Every build writes `version.txt`, with only the version from `package.json`. Open games read it
     at the start, every two minutes, when their tab comes back and at every new fire. If it says
     something else, they refresh as soon as there's no tower to lose.
   - So **every push that changes the game needs a new version number**, or open games won't notice.
   - Someone with a newer version than their friends keeps knocking until those start a new fire.
     Versions before 0.7.3 don't check, so those need one last reload by hand.
   - To try it by yourself, open the invite link in **two windows side by side**. Two tabs won't do,
     as the hidden one falls asleep. Paste the link rather than duplicating the tab, which would
     copy your seat. Esc frees the mouse to switch windows.
3. **Taking turns** (done with step 2): one shared tower, passed on each turn. *From here on it's
   a game.*
4. **A whole game**: timers and sitting down between turns (both done), points for a collapse, an
   ending, and friends' sounds.
5. **Real characters** (first version done), designed on their own test page.
6. **Proximity voice chat**, with moving mouths.
7. **Mayhem**: powers against others, the firewood run, health, falling over.

## Unknown until we try

The first real game with a friend was in December 2026, on 0.7.1. Verdict: "works pretty great".
It brought the shared cooler, logs that bump into the cabin and cars, and a lower volume (0.7.2).

- Whether two or three seconds of settling logs look right to the watchers.
- How six characters weigh on slow computers, now that the effects do too.
- Whether losing your turn after 12 seconds in another tab is too harsh.
- How long one fire lasts with six players. The pile has 36 logs, so six turns each, and then
  someone has to go on the firewood run (see PLAN.md).
- Whether waiting for your turn is fun. If not, this matters more than all the rest.
