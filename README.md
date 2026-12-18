# makefun-lanternfall-duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/gavinyu1031-eng/makefun-lanternfall-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/gavinyu1031-eng/makefun-lanternfall-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Lanternfall Duel** — a card duel on a lantern-lit harbour against the Keeper. Spend oil, summon harbour spirits to three piers, and snuff the Keeper's 20 lantern-life before he snuffs yours. Four sigil families (Flame teardrop, Wave crescent, Leaf diamond, Star) told apart by colour *and* shape; six abilities — Spark, Guard, Tide, Surge, Draw, Swift — that combine in more than one way; and a Keeper who telegraphs his intent every round so you can counter him. Calm and Storm difficulties, synthesized harbour chimes, no assets and no network: plain HTML/CSS/JS under `game/`.

## How to play

1. **Play** — click a card in your hand, then a glowing pier. Oil refills and grows +1 each round (max 6). A spirit lit this round wakes next round, unless it is **Swift**.
2. **Fight** — click a ready (glowing) spirit, then its target: any enemy spirit, or the Keeper's lanterns when the pier opposite stands empty. A **Guard** must be fought first. Creatures strike back.
3. **Combine** — **Surge** spirits gain +2 attack beside a same-sigil ally; **Spark** singes the foe for 1, **Tide** restores 2 life, **Draw** refills your hand. Read the Keeper's intent line at the top and plan against it.

**Controls:** mouse, or keyboard — `1`–`5` select a hand card, `Enter` end turn, `Esc` cancel.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser — it plays fully offline. `main.ts` is the make.fun entry point: it copies `game/` and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.

Source layout: `game/src/cards.js` (pool + sigils), `state.js` (pure rules), `ai.js` (the Keeper), `render.js` (DOM + effects), `audio.js` (WebAudio chimes), `main.js` (turn flow + input).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
