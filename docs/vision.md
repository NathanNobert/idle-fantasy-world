# Vision & Design Pillars

This document is the north star for **Idle Guild**. It explains the player fantasy, what the
game is and is not, why this genre fits this developer, the inspirations we borrow from, the
explicit design pillars, and what success looks like. Read this first; it is the "why" behind
every other doc.

> Sibling docs (all in this `docs/` folder): [Systems Reference](systems-reference.md),
> [Architecture](architecture.md), [Roadmap](roadmap.md). If a link is dead, the doc simply
> hasn't been written yet — add it when it is.

---

## The North Star

You are a **Guild Master**. You don't swing the sword — you *recruit* the heroes who do, then
send them on expeditions, study what worked, and optimize. The fun is in **collection** (build
a roster of champions across elements and rarities) and **optimization** (assemble the right
party, exploit elemental matchups, upgrade your guild, push into harder dungeons). The game
plays itself in real time; you make the decisions that matter.

The core promise: **number-go-up, earned by good decisions, respectful of your time.** You can
glance at it for two minutes between meetings or sit and min-max for an hour, and both are
valid ways to play.

---

## What This Game Is — and Is Not

| It IS | It is NOT |
|---|---|
| An **idle gacha RPG**: summon heroes, send parties on timed expeditions, optimize. | A real-time action game. Combat is a **watchable auto-battler** — fights resolve as a deterministic, turn-based simulation you can watch, but never control. |
| **Optimization- and collection-driven**: the depth is in numbers, team-building, and matchups. | A reflex/skill game. There is nothing to dodge, aim, or time. |
| **Single-player and fair**: no monetization pressure, no pay-to-win, no dark patterns. | A live-service revenue product. There is no store, no real money, no FOMO mechanics. |
| **UI- and numbers-first**, with emoji placeholders standing in for art. | An art showcase. Visual fidelity is deliberately not a goal. |
| **Client-only** today (runs 100% in the browser, no backend). | A networked/multiplayer game (today). Async features come later and are explicitly scoped as needing a backend. |

These boundaries are intentional. They keep the project shippable by one developer and keep the
fun in the place the owner actually enjoys.

---

## Why Idle/Gacha, For This Developer

This project is built solo by a **web/software developer** (strong in Angular and TypeScript),
**not a game developer**, with **no art skills**. The genre was chosen because it plays directly
to those strengths:

- **Engineering-heavy.** The hard parts are systems, state, economy tuning, and persistence —
  exactly the kind of work a web dev is good at. The combat "engine" is pure math
  (`src/app/game/combat.ts`), not physics or rendering.
- **Art-light.** Champions and dungeons are represented with emoji and CSS. The game can look
  finished and feel polished without a single drawn asset. The dark "guild hall" theme lives in
  CSS variables (`src/styles.scss`).
- **Optimization is the fun.** The owner's enjoyment comes from building rosters and optimizing
  teams, not from reflexes — so combat that resolves itself as a watchable auto-battler (you
  watch the fight, you don't play it) is a feature, not a compromise.
- **Idle respects the maker too.** Short feedback loops, data-driven content, and offline
  progress mean the project can grow in small, satisfying increments.

The deeper architectural rationale (zoneless Angular, signals, the 250ms tick loop, localStorage
persistence) lives in [Architecture](architecture.md).

---

## Inspirations — and Exactly What We Borrow

We are not cloning any one game. We take a specific, named thing from each:

| Inspiration | What we borrow |
|---|---|
| **Summoners War** | The gacha **collection** loop (summon heroes of varied element/rarity), planned **gear depth** (equip slots, main/sub stats, set bonuses — Phase 2), and planned **arena** (async PvP — Phase 3). |
| **Idle Planet Miner** | **Idle automation + economy**: expeditions run on real-time timers and resolve themselves; progress accrues offline; the loop is "set it, optimize it, come back to more." |
| **Clash of Clans** | **Base/economy progression**: a central upgrade track (the Guild Hall) that gates how far you can push — spend earnings to raise caps and multipliers, which unlocks harder content. |
| **RuneScape / FFXIV** | The feel of a **long-term grind** and a **living economy** — there's always a next milestone, and resources flow through interlocking systems rather than a single linear bar. |

> **Extension point:** new inspirations belong in this table. Add a row with the *specific*
> mechanic borrowed, not just the game name — vague homage isn't useful.

---

## Design Pillars

These are the load-bearing principles. When a feature decision is unclear, it should be resolved
in favor of these.

### 1. Optimization over reflexes
The challenge is *thinking*, not *clicking*. Depth comes from team-building, elemental matchups,
and economy decisions — never from timing or dexterity.

### 2. Respect the player's time
Idle by design: expeditions run while you're away, offline progress is honored, and there is no
mandatory grind cadence. Checking in is rewarding; being absent is not punishing.

### 3. Content is data, not code
All champions, dungeons, and gacha values are plain TypeScript data
(`src/app/game/data/`). Adding content is adding an object to an array — no logic changes,
no new components. This keeps content cheap to author and the codebase stable.

### 4. No art required
Emoji and a clean dark UI carry the entire presentation. The game must always look and feel
complete without commissioned or drawn assets.

### 5. There's always a reason to come back
Layered timers, accumulating currency, an upgrade track, and a collection that's never quite
complete mean the next goal is always visible. The loop pulls forward.

### 6. Single-player and fair
No real-money monetization, no predatory pressure, no artificial scarcity. Even "wasted" gacha
pulls are softened — a duplicate refunds resources rather than feeling like a loss. The player
is the only stakeholder we're optimizing for.

> **Extension point:** pillars should change rarely. If you add one, add it here with a single
> crisp sentence and make sure it doesn't contradict the others.

---

## Target Audience, Platform & Tone

### Audience
Players who enjoy **collection and optimization** over action: gacha collectors, idle-game
fans, and number-go-up min-maxers who like building and tuning systems. Also, candidly, the
**owner** — this is a personal project built to be the kind of game its author wants to play.

### Platform
- **Web first.** Runs entirely in the browser with no backend (Angular 21, zoneless, signals;
  state persisted to `localStorage`).
- **Mobile later (Planned).** Wrap the unchanged web build with **Capacitor**; add
  "expedition complete" push notifications. No rewrite — the web build is the app.
- **Backend (Future, Phase 3 only).** The first feature that *requires* a server is async
  arena/leaderboards. Everything before it stays purely client-side by design.

### Tone
A cozy-but-numbers-deep **guild hall**. Dark, readable, slightly playful (emoji heroes), and
matter-of-fact about its systems. It takes its *mechanics* seriously and its *presentation*
lightly. No grimdark, no marketing gloss — just a satisfying machine to optimize.

---

## What Success Looks Like

For a solo, art-light, personal project, success is defined modestly and concretely:

- **The loop is genuinely fun to optimize** — the owner wants to come back to it, not just to
  having built it. (Phase 1 loop is built and verified working.)
- **Content scales without code.** Adding champions and dungeons stays a data-only edit.
- **It ships and runs reliably**, including offline progress and saves that survive a refresh.
- **It grows in clean phases** (see [Roadmap](roadmap.md)): gear/awakening/raids next, then
  async arena — each landing without destabilizing the data-driven core.
- **It reaches the phone** via Capacitor with the web build essentially unchanged.

Success is *not* downloads, revenue, or audience size. This is a craftsmanship and enjoyment
project; it succeeds when it is a well-built thing its maker likes to play and can keep
extending.
