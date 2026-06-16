# Background & Idea Bank

This document is the project's reference and parking lot: it records *why* Idle Guild exists and what shape it took, and it holds a running list of unbuilt concepts and spin-offs to revisit later. It is meant to be read by the owner returning after a break and by any future collaborator who knows web development but is new to game development.

For what currently exists and how it works, see the [Systems Reference](systems-reference.md). For where the project is headed, see the [Roadmap](roadmap.md). (Sibling docs are referenced by relative path; create them as the docs folder grows.)

---

## What It Actually Takes to Make a Game

Software people often underestimate games because the *code* is the part they can see. In practice a game is several distinct disciplines stacked on top of each other, and most of them are not programming. Naming them up front explains a lot of the design decisions baked into Idle Guild.

### The disciplines

| Discipline | What it covers | Hard part |
| --- | --- | --- |
| **Design** | The rules, the economy, the progression curve, what the player is optimizing and why they come back | Balance and pacing; it is mostly numbers and feedback loops, not code |
| **Programming** | Game state, the update/tick loop, save/load, UI wiring | Real-time state that stays consistent across saves, offline gaps, and edge cases |
| **Art & Audio** | Sprites, icons, animation, music, sound effects | Volume and consistency; it is a craft most engineers do not have and cannot fake |
| **Game feel** | Moment-to-moment satisfaction: juice, timing, feedback, readability | Subjective, iterative, easy to get wrong, hard to measure |
| **Content** | The actual champions, dungeons, items, encounters that fill the systems | Sheer quantity; systems are reusable, content is not |

The trap for a developer building solo is assuming "I can program, therefore I can ship a game." Programming is one column of five. The other four are where most solo projects stall — usually on art (too much to produce) or design (the loop is not actually fun).

### How the owner's web-dev skills map onto an idle game

The owner is strong in Angular and TypeScript and is *not* a game developer or an artist. An idle game is an unusually good fit for that exact profile:

- **Design** is mostly spreadsheet-shaped: stat growth, costs, drop rates, success curves. This is comfortable, analytical work for a developer who likes optimization.
- **Programming** maps almost directly onto a single-page web app. A tick loop is a `setInterval`; game state is signals; derived stats are `computed()`; persistence is `localStorage`. There is no engine to learn — see `src/app/game/game-store.ts`.
- **Art & Audio** is *deliberately minimized*. The game is UI- and numbers-driven with emoji placeholders, so a developer with no art skills is not blocked. This is the single most important fit.
- **Game feel** in an idle game lives in UI polish, clear feedback, and a satisfying activity log — all front-end web work the owner already does well.
- **Content** is authored as plain data files (`src/app/game/data/`), so adding a champion or dungeon is editing an object, not writing logic.

In short: the genre was chosen so that the four non-programming disciplines either collapse into front-end web work or get designed away.

---

## Why Idle / Gacha Was Chosen

The owner's taste runs across RPG/MMOs (RuneScape, FFXIV), gacha collectors (Summoners War), base/economy builders (Clash of Clans), and idle games (Idle Planet Miner). The common thread is **optimization and collection**, not reflexes.

The decision came down to fit, not preference alone:

- **Engineering-heavy, art-light.** Idle games are systems and numbers first. That plays to the owner's strengths and around the owner's biggest gap (art).
- **No twitch skill required.** Combat is fully automatic — there is no battle screen. The fun is building rosters, optimizing teams, and watching numbers go up.
- **Respects the player's time.** Offline progress and idle timers mean the game does not demand constant attention, which also means it does not demand constant *content* the way an active game would.
- **Gacha drives collection.** A summon table gives a cheap, replayable reason to keep playing and a natural place for new content (champions) to slot in as data.
- **Client-only is viable for a long time.** The entire Phase 1 loop runs in the browser with no backend, so there is no server to build, host, or pay for until much later (async arena, Phase 3).

This is the design philosophy the rest of the project is built on. See [Design Pillars](#design-pillars) below.

---

## The Five Original Idle Concepts

Five idle concepts were brainstormed before settling on one. All five share the "optimization over reflexes, art-light, client-side" filter. The chosen one is listed first.

### 1. Idle Guild Master — CHOSEN (now "Idle Guild")

> **Pitch:** Run a fantasy adventurers' guild — summon champions via gacha, send parties on idle expeditions, and optimize rosters and the guild economy.

**Why it won:** Best fit across every axis. The gacha satisfies the collection itch (Summoners War), idle expeditions respect player time (Idle Planet Miner), the guild economy gives the base-builder loop (Clash of Clans), and the whole thing is numbers- and UI-driven so no art is required. It also has obvious, well-understood expansion paths (gear, awakening, raids, arena) that can be added as data and systems without rethinking the core. This is the built game; see the [Systems Reference](systems-reference.md).

### 2. Asteroid Cartel — idle mining + living market

> **Pitch:** Mine asteroids on idle timers and sell ore into a simulated, fluctuating commodity market.

**Why it fit:** Strong optimization hook (when to mine vs. when to sell), and a living market is a satisfying pure-systems problem. **Why not (yet):** A believable market simulation is a meaty design problem on its own, and without collection (no roster, no gacha) it leans harder on that single mechanic being fun. Higher design risk for less obvious replay variety. Parked, not rejected.

### 3. Arena Idle — autobattler gacha

> **Pitch:** Collect units via gacha and watch them auto-battle other players' teams in an arena.

**Why it fit:** Closest to Summoners War's competitive end-game and very collection-forward. **Why not:** The interesting version is player-vs-player, which needs a backend and matchmaking from day one — exactly the thing the owner wanted to defer. Note that this concept survives as **Phase 3 (async arena)** of Idle Guild rather than as its own game, which is the more incremental path.

### 4. Empire Tycoon — production chains, no backend

> **Pitch:** Build and optimize branching production chains (raw goods to refined products) entirely client-side.

**Why it fit:** Deep optimization, fully offline-capable, no art needed beyond icons. **Why not:** Production-chain games live or die on UI for visualizing the chains, which is a lot of bespoke front-end work, and they lack the collection/gacha pull that keeps players returning. Engaging but narrower; the return-to-play hook is weaker than a gacha loop.

### 5. Idle Trading Company — arbitrage

> **Pitch:** Buy low and sell high across a network of trade routes and markets, optimizing logistics on idle timers.

**Why it fit:** Pure arbitrage optimization, very analytical, naturally idle. **Why not:** Closely related to both Asteroid Cartel and Empire Tycoon (it is fundamentally a market/logistics sim), so it shared their weaknesses — heavy bespoke UI, simulation-design risk, and no collection hook. Strongest as a possible later mode or a source of mechanics rather than a standalone game.

### Why Idle Guild beat the field

Three of the four runners-up (Asteroid Cartel, Empire Tycoon, Idle Trading Company) are market/logistics simulations: high design risk and heavy bespoke UI, with no collection hook to bring players back. Arena Idle had the collection hook but required a backend immediately. Idle Guild was the only concept that delivered collection, an idle economy, *and* a long client-only runway at once — and its most appealing rival (Arena Idle) folds neatly into its roadmap.

---

## Design Pillars

These are the implicit rules every future decision should be checked against. If a proposed feature violates one, it needs a very good reason.

- **Optimization over reflexes.** The fun is building, comparing, and tuning — never timing or aim. Combat stays automatic.
- **Respect the player's time.** Idle timers and offline progress are core, not a convenience. There is always meaningful progress without active play.
- **Content is data, not code.** New champions, dungeons, and (later) gear are objects in `src/app/game/data/` files, not new logic. Protect this; it is what makes the game expandable solo.
- **No art required.** Emoji placeholders and a clean UI carry the visuals. Never design a feature that *depends* on art the owner cannot produce.
- **There is always a reason to come back.** Gacha pulls, finishing expeditions, the next guild upgrade — the loop should always dangle a next step.
- **Single-player and fair.** No predatory monetization, no manipulative pressure. This is a personal project meant to be enjoyable, not extractive.

---

## Future Ideas / Spin-off Parking Lot

A running list of unbuilt ideas — spin-off concepts, mechanics to steal from the parked games, and "wouldn't it be cool if" notes. Nothing here is committed or scheduled; treat it as raw material. For *committed* future work with sequencing, see the [Roadmap](roadmap.md).

**This section is meant to grow. Add new entries below; keep each one short (a pitch plus a sentence on why it might fit).**

### Spin-off game concepts (revisit later)

- **Asteroid Cartel** and **Idle Trading Company** could be revisited if a satisfying, low-risk market simulation design emerges — possibly first as a *mode* inside Idle Guild (e.g. a guild trading post) rather than a separate game.
- **Empire Tycoon**'s production chains could inspire a crafting system (raw drops to refined gear) once gear exists.

### Mechanics worth stealing

- **Living market** (from Asteroid Cartel): a fluctuating price for selling surplus scrolls or materials, to add an economic decision on top of the combat loop.
- **Arbitrage / trade routes** (from Idle Trading Company): a logistics-style side activity for players who have maxed the combat content.

### "Wouldn't it be cool if" (unvetted)

- Champion synergies / team composition bonuses (element or role-based) to deepen the optimization without new art.
- Seasonal or rotating dungeons / limited-time summon banners as a content-as-data way to create return reasons.
- A prestige/reset layer — note this is the trigger that would justify swapping native numbers for `break_infinity.js` (see `src/app/game/format.ts`).

### Add new entries below

*(Drop new ideas here as they come up. Keep the format: bold pitch, one line on fit. Promote anything that graduates to committed work into the [Roadmap](roadmap.md).)*
