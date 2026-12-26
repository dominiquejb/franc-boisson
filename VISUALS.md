# Visuals: making low poly look expensive

**Status: twelve effects are in the game since 0.5.0**, all on by default, each with a
switch in the settings: fire beams, smoke, ground mist, heat shimmer, haze, glowing cracks,
contact shadows, rim light, colour grading, dark corners, film grain and wind. The other
ideas here are undecided. Try everything at `/visuals.html` on the dev server. Costs in the
tables are estimates from before anything was built; the measurements are further down.

## What we're after

Simple shapes, flat colours, clean look. Then light, air and effects on top that
no computer could have done 20 years ago. The logs stay blocky. The *night* gets fancy.

### What to call it

There is no single official name. Useful search terms:

- **Stylized rendering**: the broad term for "not trying to look real, on purpose".
- **Low poly with modern lighting** (or "with post-processing"): the most literal one.
- **"Low fidelity met with high fidelity"**: how a
  [Game Developer article](https://gamedeveloper.com/design/how-to-make-low-poly-look-good) puts it.
- **HD-2D**: a cousin. Old-school pixel characters in a world with modern light and blur.
- **Post-processing**: effects applied to the finished picture (glow, blur, colour).
- **Volumetrics**: light you can see in the air (smoke, mist, beams).

### What Valheim does

- Low-resolution textures and few polygons, combined with modern lighting and effects.
- Players mostly credit the lighting and fog. Its graphics menu includes bloom, sun
  shafts and SSAO (soft shading in corners).
- The developers say the simple style was a
  [necessity of how they made the game](https://www.pockettactics.com/valheim/interview),
  not a grand artistic vision. Very relatable.
- We found no technical breakdown by the developers, so the exact recipe is unknown.

## What we had before 0.5.0

Glow (bloom), film-like brightness (ACES), distance fog, moving shadows from the fire,
shader flames and coals, embers, sparks, and the drunk blur.

What was missing: **air**. No smoke, no mist, no visible beams. Objects also had no soft
shading where they touch, so they could look like they float. And nothing moved in the wind.

## The options

"Built in" means three.js, our 3D engine, already ships the effect.
Cost is the expected load on a slow computer.

### A. Light and air

| Idea | What you'd see | Cost | Effort |
|---|---|---|---|
| **Fire beams** (god rays) | Firelight shining through the gaps in the tower, with dark streaks behind each log. They shift as the tower does | High | Medium, built in (`GodraysNode`; needs a shadow-casting point light, which our fire is) |
| **Smoke** | A soft column rising from the fire, orange below and blue in the moonlight, leaning with the wind | Medium | Medium |
| **Ground mist** | Thin fog between the trees and around the car | Low if faked with soft flat layers, high if real | Small to medium |
| **Heat shimmer** | The air wobbles above the flames | Low | Small |
| **Lit-up haze** | A faint warm halo around the fire, lantern and cabin windows, faked with soft gradients | Low | Small |

### B. Grounding and light quality

| Idea | What you'd see | Cost | Effort |
|---|---|---|---|
| **Ambient occlusion** | Soft darkness between logs, under the cooler, under the car. The tower gets much easier to read | Medium to high | Medium, built in (`GTAONode`) |
| **Moon shadows** | Trees and cabin cast long blue shadows. Could be drawn once, since they don't move | Low to medium | Small to medium |
| **Rim light** | A thin bright edge on logs and cans, so shapes stand out from the dark | Low | Small |
| **Light bouncing off things** (SSGI) | Firelight tints whatever is near it | Very high | Medium, built in (`SSGINode`) |

### C. The camera and the film

| Idea | What you'd see | Cost | Effort |
|---|---|---|---|
| **Colour grading** | One deliberate palette: hot orange against deep blue | Low | Small, built in (`Lut3DNode`) |
| **Dark corners and film grain** | A bit of cinema. Grain also hides banding in the night sky | Low | Small |
| **Background blur** (depth of field) | The world looks like a tiny model. Best for the menu and the collapse replay; annoying while aiming | Medium to high | Medium, built in |
| **Drunk extras** | Colours split at the edges, lights smear and leave trails | Low to medium | Small, parts built in |

### D. A living world

| Idea | What you'd see | Cost | Effort |
|---|---|---|---|
| **Wind** | Trees and grass sway, together with the smoke and embers | Low | Small to medium |
| **Better sky** | Milky Way, shooting stars, northern lights when things get weird | Low to medium | Small to medium |
| **Charring logs** | Logs blacken, crack and glow from the inside as they burn | Low | Medium |
| **Shiny things** | Firelight glinting off cans, car paint and wet ground | Low for cans and car, high for true reflections | Small to large |

### E. A different art style

These change the game's identity, so they are an either/or choice, not a layer.

| Idea | What you'd see | Verdict |
|---|---|---|
| **Pixelated textures**, the Valheim way | Chunky pixel bark and wood grain on the same shapes | Worth one test on the logs. Moves away from "clean" |
| **Whole screen pixelated / PS1 look** | Wobbly 1997 nightmare (`PixelationPassNode`, `RetroPassNode`) | No as a style. Excellent as a blackout effect |
| **Cartoon outlines** | Comic-book edges | No. Fights with the soft firelight, and the landing outline already uses lines to mean something |

## Recommendation

One idea to hold it all together: **the fire is the star, and everything else is there
to show off the fire.**

1. **Cheap mood pack**: colour grading, dark corners, grain, heat shimmer, haze and
   wind. Low cost on every computer.
2. **Smoke and ground mist**: fills the biggest gap.
3. **Ambient occlusion**: also helps play, because you can see how logs sit on each other.
4. **Fire beams**: the likely showstopper, and the riskiest for speed.
5. **Charring logs**: ties the look to the game itself.

Skip light bouncing (SSGI): too heavy for the computers our friends own.

## Traps

- **Speed.** A friend on Windows already felt lag. Every effect needs an on/off switch, and
  the heavy ones need a Low / Medium / High setting. Our automatic resolution would
  otherwise hide the cost by quietly making the picture blurrier.
- **Too many lights.** Unity's
  [guide to atmosphere](https://unity.com/en/blog/how-to-create-atmospheric-environments-on-a-budget)
  warns that adding lights can flatten a scene, and that volumetrics are never cheap.
- **Too much of everything.** The tower must stay readable. If you can't see
  the log you're about to regret, the effect goes.
- **Stacking with being drunk.** The drunk view already blurs and stretches the picture, so
  each new effect has to be checked at every level of drunkenness.
- **Older browsers.** Without WebGPU, the game falls back to WebGL 2. Each effect must be
  tried there too.

## The test page

`/visuals.html` shows the real campsite, with a tower of eight logs over the fire and the
game standing still. The page isn't published. Its effects are the
game's own, in `src/visuals/`, plus a few that aren't in the game.

- A switch and a strength for each of 20 effects, and a few presets. Choices are
  remembered, and "Copy my choices" puts them on the clipboard.
- Hold **B** to see it without effects. **H** hides the panel. **1** to **5** change the view.
- "How drunk" lays the drunk view over everything.
- "Measure each effect" shows what each one costs the graphics card.
- Add `?webgl` to the address to see it as browsers without WebGPU do.

### First findings (Dominique's Mac, 1440 × 757)

- Without effects, a frame takes roughly 3 ms on the graphics card. The recommended set
  brings that to about 6 ms. 60 frames per second leaves room for 16.
- **Most expensive**: fire beams, ground mist, contact shadows and background blur, at about
  1 to 2 ms each. The rest is mostly too cheap to measure well: single results wander by
  about half a millisecond.
- **three.js's own light beams don't suit us.** They light up the whole forest evenly, so the
  test page has its own version that fades with distance from the fire.
- **Burning logs cast no shadow in the game**, on purpose, which also means no beams. The
  beams therefore get their own shadows, from the middle of the tower.
- All effects run in WebGL 2 as well. How close they look to WebGPU hasn't been compared in detail.
- Not tested yet: a slow Windows computer, and a tower that is moving or collapsing.

### Browsers

Zen and Firefox are pickier than Chrome about WebGPU shaders. A `smoothstep` of only fixed numbers
makes them refuse the whole material, which once turned the sky black. Work such numbers out in
TypeScript instead, and try new effects in one of them too.

### Next

- Measure on the slow Windows computer. In the game itself, all twelve effects take a frame
  from about 1.5 to 5.5 ms on Dominique's Mac (1600 × 900), so a weak graphics card will feel it.
- If it's too slow there, let the game turn off the heavy ones by itself, before it lowers
  the resolution.
- Northern lights by themselves, when things get weird. Until then they're an option in the game's
  settings, off by default.
- The 1997 look, for blackouts.

## Sources

- [How to make low poly look good](https://gamedeveloper.com/design/how-to-make-low-poly-look-good), Game Developer
- [Valheim interview](https://www.pockettactics.com/valheim/interview), Pocket Tactics
- [Valheim's lighting and low-resolution textures](https://screenrant.com/valheim-good-graphics-lighting-low-resolution-textures/), Screen Rant (seen as a search result, not read in full)
- [Valheim graphics settings](https://www.pcgamer.com/valheim-recommended-graphics-settings), PC Gamer (seen as a search result, not read in full)
- [Atmospheric environments on a budget](https://unity.com/en/blog/how-to-create-atmospheric-environments-on-a-budget), Unity
- [three.js ambient occlusion example](https://threejs.org/examples/webgpu_postprocessing_ao)
