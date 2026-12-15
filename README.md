# Twinlight Atelier — Spot the Difference

[![make.fun bounty](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/CarmyLevi/makefun-best-spot-the-difference-game/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/CarmyLevi/makefun-best-spot-the-difference-game/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)

**8 scenes · 48 levels · 8 diff types · 7 modes · Blink Compare · 2P duel · scene sound**

Every night, the twin canvases in the painter-clockmaker's atelier shift: a pigment jar vanishes, the wall clock jumps an hour, a brush goes missing from its jar, a plant leans the other way. You are the keeper of the twins. Compare the original and the shifted twin side by side, and click every difference before the night wins — alone against the clock, or shoulder-to-shoulder in a two-player duel. In v4 the keeper's rounds reach the Twin Harbor, a **Blink Compare** tool flickers the twins so differences pop, an **Expert** mode hunts without hints against a tight clock, and found differences carry colorblind-safe shape markers.

Entered in the make.fun bounty [best-spot-the-difference-game-20261215-0400](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400).

## How to play

- Two near-identical pictures sit side by side. Click (or tap) a difference in **either** picture — a gold ring springs in with a burst of light on both, and the big counter shows how many remain. Each level opens with a short title-card transition naming the scene.
- **8 kinds of difference**: removed, added, recoloured, resized, flipped, moved, swapped with a neighbour, and detail-changed (wall-clock hands jump, brush counts change, palette paint colours rotate, easel paintings swap subject, clock hands, star counts, patterns).
- **Score breakdown**: every finished level itemises its score — finds ×100, streak bonus, misses ×−25, hints ×−40 — with time, accuracy, and exactly why the star count landed where it did. The album also tracks your **accuracy per scene**, so you can see where your eye is sharpest.
- **Scene sound**: each scene has its own WebAudio ambience (Atelier chimes, Library hush, Observatory bells…) synthesized offline — no audio files. A find chime climbs the scene's scale as your streak grows; misses and hints have their own scene notes. Sound starts only after your first click or keypress, the ambience rests under reduced motion, and Mute silences everything.
- **Blink Compare**: the pro technique — the right panel alternates between the original and the shifted twin in the same frame, so every difference visibly flickers. Toggle it with the Blink button, or **hold B** to pin the original and release to blink back. Under reduced motion the auto-flicker rests and the B hold still works.
- **Expert mode**: 9 differences, a 75-second clock, **no hints at all** (not even pity hints), misses cost 8 seconds, and every find pays a +25 Expert bonus itemised in the score breakdown. Your best Expert score is kept on the menu.
- **Colorblind-safe markers**: a found difference is never marked by colour alone — each find gets a white badge with a distinct shape (diamond, triangle, square, cross…) and its find number, readable under every colour-vision type. Toggle between shape+number and plain gold rings.
- **Keyboard finder**: arrow keys move the crosshair (Shift = fast), Tab switches picture, Enter or Space marks, H asks for a hint, M toggles the magnifier, hold B for the Blink peek. Wheel or the Zoom button zooms both pictures together; drag to pan.
- **Hints** come in two stages — first the quadrant glows, then the object is ringed. A free pity hint arrives after 6 misses or 45 seconds stuck. Hints never point at the last remaining difference.
- **Stars**: 3★ needs at most one miss and no hints. Stars restore the workshop (lamp, twin frames, pigment shelves, gear wall, gilded easels) and unlock permanent tools: +1 hint slot, a wider magnifier, a quadrant compass.

## Modes

| Mode | What it is |
|---|---|
| Campaign | 48 levels across 8 scenes and 6 tiers on a winding map — one column per scene with its own star progress bar, padlocked nodes ahead, the next level ringed in cyan; 1–3 stars each |
| Expert | 9 differences in 75 seconds, no hints, misses −8s, +25 per find. The keeper's final exam |
| Timed Blitz | 120 seconds; every miss costs 5 more. Top scores enter the local top-10 leaderboard under your 3-letter initials |
| Zen | No timer, no penalties — just looking |
| Daily | One twin per UTC day, the same seed for every player, with a streak calendar and a shareable result grid. The daily changes character **each week**: Classic Twin, **Photo of the Day** (warm sepia print grade with a dated frame, 8 differences), **Detail Day** (only subtle detail/colour/flip/size shifts), and **Rush Twin** (6 differences against a 90-second clock) |
| Endless | Fresh pairs that escalate until the clock wins |
| 2P Duel | Pass-and-play for two: a find scores 100 + streak bonus and keeps the turn; a miss costs 25 and passes it. Both scoreboards stay on screen |
| Mastery | Replay a scene against a brand-new mutation set (no memorising) |

Eight procedurally generated scenes: the Twinlight Atelier, the Candlelit Library, the Midnight Kitchen, the Glass Garden, Last Train Station, the Lantern Market, the Clockmaker's Observatory, and the Twin Harbor — each furnished with 60–100 drawn objects (28 kinds: paint palettes, brush jars, wall clocks, easels, paint tubes, sketches, telescopes, orreries, hourglasses, moon-phase dials, lighthouses, sailboats, anchors, buoys, clocks, pigment jars, gears, keys, plants, lanterns…), no external art, fully offline. The observatory's instruments carry their own detail shifts (planet arms swing, sand falls, the moon advances a phase), and so does the harbor: lighthouse beams swing, sail stripes rotate, anchor rope coils multiply, buoy bells tilt.

## Fair by construction — and tested

Scenes are generated from a seeded RNG and differences are controlled mutations of a data model, so fairness is provable, not promised. `node --test` asserts, over hundreds of generated levels:

- every level has **exactly N** registered differences, and a programmatic solver finds all of them;
- **no two differences overlap** — centres stay at least 72px apart;
- differences **spread across all four quadrants**, with at least one near the frame edge;
- a **minimum-size floor of 24px** holds even on the hardest tier;
- the hit radius is generous: **max(26px, 55% of the object's larger side)**;
- a **moved or swapped object is clickable at both homes**;
- generation is deterministic — the same seed produces a byte-identical level, and the dossier build is byte-identical across runs;
- the v2 systems are pure and tested too: the six atelier props stay in bounds and above the size floor with real, solver-found detail mutations; the score breakdown sums exactly to the HUD score; duel turn/scoring rules (find keeps turn, miss passes it, draws) hold; the Blitz leaderboard stays sorted, capped at 10, with sanitised initials;
- the v3 systems: the four observatory instruments stay in bounds with solver-found detail mutations; every scene's sound profile is distinct with a streak-climbing find chime and a deterministic ambience walk; the weekly daily variants rotate on a pure date function and every variant (including Detail Day's subtle-only mutation pool) builds a fair, solvable level; per-scene accuracy aggregation is pure and exact;
- and the v4 systems: the four harbor objects stay in bounds with solver-found detail mutations; Blink Compare alternates on an exact schedule, a hold always pins the original, and reduced motion never auto-flickers; Expert's no-hints rule, 75-second clock and +25/find bonus are exact and its 9-difference tier-4 levels are fair on all eight scenes; the campaign map's nodes, locks, next level and per-scene star totals are computed purely; the first eight finds carry eight different marker shapes with exact numbers; the keyboard finder clamps, switches and marks purely, and can walk onto a real difference and mark it through the hit test.

## Run it

```sh
node serve.ts        # play locally at http://localhost:8080
node --test          # fairness self-tests
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the make.fun dossier
```

Static files only (`game/`), no build step, no network requests, no libraries. Sound is synthesised with WebAudio — per-scene ambience and chimes, starting only after the first user gesture; progress, stars, daily streaks, per-scene accuracy statistics, the Blitz leaderboard and your best Expert score persist in `localStorage` (v4 save, migrating v3 → v2 → v1). Accessibility: high-contrast toggle, reduced-motion toggle (transitions, ring bursts, the ambience loop and Blink auto-flicker switch off; the hold-B Blink peek remains), colorblind-safe shape+number found markers, full keyboard play (arrows + Enter/Space, Tab, H, M, hold B), and screen-reader announcements of every find, daily variant, Expert rule and duel turn change.

## Screenshots

1. `screenshots/1-cover.jpg` — an Expert hunt on the new Twin Harbor: lighthouses, sailboats, anchors and buoys, shape+number markers on five finds, the Expert badge, Blink Compare showing the original, and the big remaining counter.
2. `screenshots/2-gameplay.jpg` — a 2P duel on a hard Library level with Blink Compare active: both scoreboards, the turn indicator, synced zoom, magnifier, a quadrant hint glow and the keyboard finder.
3. `screenshots/3-atelier.jpg` — the 48-level campaign map: eight scene columns with star progress bars, the winding dashed path, padlocked nodes, the cyan next-level ring, and the workshop your stars restore.
4. `screenshots/4-daily.jpg` — a Photo of the Day daily result, share grid, streak calendar, the eight-scene album with per-scene campaign progress and accuracy, and the Blitz leaderboard.

MIT licensed. Built for the [make.fun bounty](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400).

## Repository layout

- `game/index.html` — the page; `game/src/model.js` — seeded scene/difference generation, fairness rules, scoring, Blink/Expert/campaign-map/marker/keyboard rules (pure, DOM-free, unit-tested); `game/src/render.js` — canvas drawing of every scene and object from primitives, plus the shape+number marker badges; `game/src/main.js` — modes (incl. Expert), Blink Compare, input, hints, zoom/magnifier, sound, persistence, screenshot staging (`?shot=cover|gameplay|atelier|daily`).
- `tests/game.test.mjs` — the deterministic fairness suite described above.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the output and writes `dossier.json` with the vendored make.fun library.
- `shots.json` — the four screenshot scenes, all real renders of the game's own code at 1280×800.
