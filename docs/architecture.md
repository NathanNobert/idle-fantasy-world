# Technical Architecture

This document explains how Idle Guild is built and *why* — the stack choices, the central
state pattern, the data-driven content design, the save/offline model, and the build/deploy
story. It is written for a web developer who knows Angular but is new to game dev (including
the project owner returning months later). For game rules and balance numbers, see the
[Systems Reference](systems-reference.md); for the step-by-step of adding champions/regions/buildings/gacha
entries, see [Contributing](contributing.md) and the `idle-guild-content` skill.

> All paths below are relative to `idle-guild/` (the Angular project root). Source lives under
> `src/app/`.

---

## Overview

Idle Guild is a 100% client-side, browser-based idle gacha RPG. There is **no backend** in
Phase 1: all state lives in a single Angular service and is persisted to `localStorage`. The
game is deliberately UI- and numbers-driven (emoji placeholders instead of art).

The whole app is one Angular application:

- A **single root service** (`GameStore`) holds all game state as signals and owns a 250ms
  tick loop.
- **Standalone components** render reactive views of that state.
- **Content is data** in plain TypeScript files — adding a champion, map level/region, or
  castle building is a new object literal, not new logic.
- **Combat is pure** — both the math (`combat.ts`) and the turn-by-turn battle simulator
  (`combat-sim.ts`) are randomness-free-except-by-seed modules with no Angular, so they stay
  deterministic and testable.

---

## Tech stack and rationale

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | Angular 21, standalone components | Owner's strongest stack; standalone removes NgModule boilerplate |
| Change detection | **Zoneless** (`provideZonelessChangeDetection`) | A tick loop fires every 250ms; Zone.js would treat every timer as a global CD trigger. Signals give precise, opt-in updates instead. |
| State / reactivity | **Signals** (`signal`, `computed`) | Fine-grained reactivity: only views that read a changed signal re-render |
| Language | TypeScript (strict) | Domain modelled with discriminated/typed interfaces in `models.ts` |
| Styling | **Tailwind CSS v4** (utility classes in templates) | Single dark "guild hall" theme via CSS custom properties (e.g. `bg-panel`, `border-edge`, `text-ink`); no per-component `styles` arrays |
| Build | `@angular/build:application` (esbuild/Vite) | Modern Angular application builder; fast dev server |
| Tests | Vitest (`@angular/build:unit-test`) + jsdom | Pure combat math is the prime unit-test target |
| Persistence | `localStorage` | No backend needed; survives reloads and offline |

### Why zoneless + signals suits an idle game

An idle game's defining trait is **frequent, regular state updates** — here a `setInterval`
fires every 250ms (`TICK_MS`) to advance time, regen energy, and resolve finished expeditions.

Under the classic Zone.js model, every `setInterval` callback would patch into Zone and
schedule a full application change-detection pass, whether or not anything visible changed.
That is wasteful for a loop this hot.

Zoneless Angular flips the contract: **change detection runs only when a signal that a
template reads is written.** The bootstrap opts in:

```ts
// src/app/app.config.ts
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideZonelessChangeDetection()],
};
```

So the tick loop's cost is exactly the cost of the signal writes it performs. The most
important is the `now` signal:

```ts
// src/app/game/game-store.ts
/** Wall-clock, refreshed every tick — drives live countdowns/progress bars. */
readonly now = signal(Date.now());
```

Every 250ms the loop calls `this.now.set(now)`. Templates that bind to live countdowns and
progress bars read `store.now()`, so they (and only they) re-render on each tick. Components
on inactive tabs that don't read `now` cost nothing. This is the key reason the stack fits:
the engine's heartbeat maps cleanly onto one cheap signal write.

> Practical note: because there is no Zone, anything that should update the UI **must** flow
> through a signal write. Plain class fields (e.g. `lastEnergyUpdate`, `lastAutosave` in the
> store) are intentionally non-reactive bookkeeping and never drive rendering.

---

## The GameStore pattern

`src/app/game/game-store.ts` is the brain of the game — a single root-provided service
(`@Injectable({ providedIn: 'root' })`). Centralizing state here means there is exactly one
source of truth, one tick loop, and one save routine; components stay thin and just project it.

The store follows a consistent **signals = state, computed = derived, methods = actions**
shape:

### Signals are raw state

The persisted, authoritative values:

```ts
readonly gold = signal(0);
readonly scrolls = signal(0);
readonly energy = signal(0);            // kept as a float; display floored
readonly roster = signal<ChampionInstance[]>([]);
readonly shards = signal<Record<string, number>>({});   // defId -> ascension shards (from dupes)
readonly activeRuns = signal<ActiveRun[]>([]);
readonly recentResults = signal<CompletedRun[]>([]);     // last 6 finished runs, for replay
readonly clearedLevels = signal<string[]>([]);           // ids of beaten world-map levels
readonly buildings = signal<Record<BuildingId, number>>({ keep: 1, barracks: 1, spires: 1, vault: 1 });
readonly relics = signal<Relic[]>([]);  // every relic the player owns (equipped or in the vault)
readonly cores = signal(0);             // Enhancement Cores — spent to level relics
readonly essence = signal(0);           // Essence — spent to reroll relic substats
readonly pityCounter = signal(0);
readonly totalPulls = signal(0);
readonly log = signal<string[]>([]);
readonly now = signal(Date.now());      // wall-clock, not persisted
```

A champion's equipped loadout is **not** stored on the `ChampionInstance` — there is no `gear`
field. Equip is tracked the other way round: each `Relic` carries an `equippedTo` (a champion
uid or `null`), and a champion's loadout is *derived* by filtering `relics()` on that uid. This
keeps a relic single-source-of-truth about where it lives and makes "swap a slot" a one-relic
update.

The old single `guildLevel` signal is **gone** — the Castle's `buildings` record replaces it,
and the Keep's level (`buildings().keep`) inherits its role.

State is mutated immutably via `.set(...)` / `.update(...)` (e.g. `roster.update(list => [...list, inst])`)
so signal equality detects the change.

### Computed values are derived state

Anything that is a pure function of other signals is a `computed`, so it recalculates only when
its inputs change and never drifts out of sync:

```ts
readonly keepLevel        = computed(() => this.buildings().keep);
readonly maxEnergy        = computed(() => keepEnergyCap(this.keepLevel()));
readonly regenPerSec      = computed(() => keepRegenPerSec(this.keepLevel()));
readonly rewardMultiplier = computed(() => keepRewardMult(this.keepLevel()));
readonly partySize        = computed(() => partySizeFor(this.buildings().barracks));
readonly maxConcurrentRuns= computed(() => concurrentRunsFor(this.buildings().barracks));
readonly accountStatMult  = computed(() => spiresStatMult(this.buildings().spires));
readonly pityRemaining    = computed(() => PITY_THRESHOLD - this.pityCounter());
```

The Keep's three effects (energy cap, regen, reward multiplier) are exactly the old guild-level
formulas, now living as pure functions in `buildings.data.ts`. The Barracks drives `partySize`
(3→5) and `maxConcurrentRuns` (1→5); the Combat Spires drive `accountStatMult`, a flat
account-wide stat multiplier applied to every champion in `toCombatant`; the Vault feeds the
passive-gold accrual in `tick()`.

A nice illustration of composition: `busyUids` (private computed, the set of champion uids
currently on expeditions) feeds `availableChampions` (public computed, roster minus busy). The
party picker just reads `availableChampions()` and is always correct.

### Methods are actions

Public methods are the only way to mutate state, and most end by calling `save()`:

- Gacha: `pull()`, `pullMany(count)`
- Expeditions: `previewRun(...)` (returns `{ power, chance }` — `power` is an at-a-glance scalar from each champion's geared `combatStatsOf` (relics + Spires included); `chance` is the empirical win rate from running the real simulator across `PREVIEW_SAMPLES = 31` fixed seeds), `startRun(...)` (simulates the fight)
- Ascension: `ascend(uid)` (spends shards; requires the champion be at its level cap), plus the
  `canAscend`/`ascendCostOf`/`shardsOf`/`levelCapOf`/`isAtLevelCap` reads
- Castle: `upgradeBuilding(id)`, plus the `buildingLevel`/`buildingUpgradeCostOf`/
  `canUpgradeBuilding`/`isBuildingMaxed`/`isBuildingKeepLocked` reads. (The old
  `upgradeGuild()`/`guildUpgradeCost` are **gone**.)
- World map: `isLevelUnlocked(id)`/`isLevelCleared(id)`/`isRegionUnlocked(id)` reads
- Relics (gear): the read helpers `relicsOf(uid)` (a champion's equipped loadout),
  `unequippedRelics()`, `relicsForSlot(slot)`, `relicAggregateOf(inst)`, `combatStatsOf(inst)`
  (level + ascension + relics + Spires), and `critOf(inst)`; the actions `equipRelic(id, uid)`
  (swaps out whatever same-slot relic the champion already wears), `unequipRelic(id)`,
  `upgradeRelicById(id)` (spends gold + Cores), `salvageRelic(id)` (returns Essence and
  destroys it), and `rerollRelicSub(id, index)` (spends Essence); plus the cost/eligibility
  reads `relicUpgradeCostOf`/`canUpgradeRelic`/`rerollCostOf`.
- Lifecycle: `hardReset()` (dev convenience), plus the `dev*` admin helpers (now including
  `devUpgradeCastle`/`devUnlockWorld` and `devAddCores`/`devAddEssence`/`devGrantRelics(n)`)

Internal helpers (`resolveRun`, `grantXp`, `regenEnergy`, `accrueVault`, `addLog`, `save`,
`load`, `newGame`, and the `toCombatant`/`toEnemyCombatant` adapters that build simulator
inputs) are private.

### The 250ms tick loop

The constructor loads the save, runs one immediate `tick()` (which performs offline catch-up),
then schedules the loop and a tab-hide save:

```ts
constructor() {
  this.load();
  this.lastAutosave = Date.now();
  this.tick();                                   // immediate offline catch-up
  if (typeof window !== 'undefined') {
    setInterval(() => this.tick(), TICK_MS);     // TICK_MS = 250
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.save();
    });
  }
}
```

Each `tick()`:

1. Writes `now` to the current wall clock (`this.now.set(now)`).
2. Regenerates energy based on elapsed real time (see below).
3. Accrues passive **Vault** gold based on elapsed real time (`accrueVault`), with a fractional
   remainder carried between ticks so slow rates still pay out — also offline-safe.
4. Resolves any `activeRuns` whose `endTime` has passed — applying rewards from the
   already-simulated `run.result.win` (a win also grants **Cores** and rolls **relic drops** —
   see below), marking a first clear into `clearedLevels`, archiving each into `recentResults`,
   then removing them. `resolveRun` snapshots each member's level *before* granting XP, so the
   archived `CompletedRun` carries the per-champion `members` deltas and the run's
   `droppedRelics` (v6) for the run-summary overlay.
5. Saves at most every `AUTOSAVE_MS` (3000ms), independent of tick frequency.

Energy regen is time-based, not tick-based, so it stays accurate regardless of tick spacing or
gaps:

```ts
private regenEnergy(now: number): void {
  const elapsedSec = (now - this.lastEnergyUpdate) / 1000;
  this.lastEnergyUpdate = now;
  if (elapsedSec <= 0) return;
  const max = this.maxEnergy();
  if (this.energy() < max) {
    this.energy.set(Math.min(max, this.energy() + elapsedSec * this.regenPerSec()));
  }
}
```

> Extension point: new periodic systems (e.g. a Phase 2 raid timer or buff expiry) should hook
> into `tick()` and be driven by absolute timestamps the same way `activeRuns` are, so they
> survive offline gaps. Add new per-tick steps below the run-resolution block.

---

## Data-driven content design

Game **content is data, not code.** All champions, enemies, world-map regions/levels, castle
buildings, and gacha tuning live as plain object literals in `src/app/game/data/`; the logic in
`combat.ts`, `combat-sim.ts`, and `game-store.ts` operates generically over those objects. This
separation is the project's main scaling lever: adding content never touches game logic, so it
is low-risk and fast.

The split mirrors the domain types in `src/app/game/models.ts`:

- **Definitions** (`ChampionDef`, `EnemyDef`, `Region`/`MapLevel`, `BuildingDef`) are the
  shared, designed templates — they live in data files. A `ChampionDef`/`EnemyDef` carries
  combat behaviour too: a `passive` and an `abilities` array (`[attack, skill, ultimate]`) the
  simulator reads. The old flat `Dungeon`/`DungeonRewards` types are **gone**, replaced by the
  world-map model:
  - A `Region` (`{ id, name, description, element, emoji, requiredKeepLevel, levels }`) is a
    place on the map gated behind a Keep level; its `levels` are run in order and the last is a
    boss.
  - A `MapLevel` (`{ id, name, isBoss, recommendedPower, durationMs, energyCost, rewards,
    firstClearScrolls?, encounter }`) is one fightable node — its `encounter: EnemyWave[]` is
    the actual fight (sequential waves of `{ defId, level }`), `recommendedPower` is a cosmetic
    strength hint / badge only (it no longer feeds the preview), and `rewards: LevelRewards` is `{ gold: [min, max], champXp,
    scrollChance, scrollBonus }`.
  - A `BuildingDef` (`{ id, name, emoji, blurb, effect, maxLevel, baseCost, costGrowth }`)
    describes a castle building; its per-level *effect* math lives beside it as pure functions
    in `buildings.data.ts` (`keepEnergyCap`, `partySizeFor`, `spiresStatMult`, `vaultGoldPerSec`,
    `buildingUpgradeCost`, …).
- **Instances** (`ChampionInstance`, `ActiveRun`, `CompletedRun`) are per-player runtime/save
  state — they live in signals and the save blob. A `ChampionInstance` carries `stars` (its
  ascension tier); `ActiveRun`/`CompletedRun` reference a level by `levelId`/`levelName`
  (renamed from the old `dungeonId`/`dungeonName`).

A `ChampionInstance` references its template by `defId` rather than embedding stats, so saves
stay small and a balance tweak to a `ChampionDef` applies to every owned copy automatically.

#### Relics (the gear data model)

Relics are the one piece of "content" that is **generated, not hand-authored** — they drop at
runtime as random `Relic` instances rather than living in a `CHAMPIONS[]`-style array. What *is*
data are the ranges and tables they're rolled from, all in `src/app/game/data/relics.data.ts`:
`STAT_META` (per-stat label + main-stat `mainBase`/`mainMax` range + substat `[min,max]`),
`SLOT_MAIN_OPTIONS`, `SLOT_NAME`/`SLOT_EMOJI`, `SUBSTAT_POOL`, the `RELIC_SETS` (+ `RELIC_SETS_BY_ID`)
catalogue, the economy fns (`startingSubCount`, `rarityFactor`, `relicUpgradeCost`,
`salvageEssence`, `rerollCost`), the drop-rarity weights (`NORMAL_RARITY_WEIGHTS = [40,32,18,8,2]`,
`BOSS_RARITY_WEIGHTS = [8,22,34,24,12]`), and the constants `GEAR_SLOTS`, `MAX_RELIC_LEVEL = 15`,
`MAX_RELIC_RARITY = 5`. The pure logic that consumes those tables — `generateRelic`,
`upgradeRelic`, `rerollSub`, `aggregateRelics`, `gearedCombatStats`, `gearedCrit`,
`resonanceBonus`, and the `statLabel`/`statValueLabel`/`setName` display helpers — lives in
`src/app/game/gear.ts`, an Angular-free module that takes its randomness as an injected `rand`
fn (the store passes `Math.random`).

A `Relic` instance is `{ id, slot 1..6, setId, element, rarity 1..5, level 0..15, main,
subs (≤4), equippedTo }`. Anatomy:

- **Slot** fixes which **main** stat rolls (odd slots are flat ATK/DEF/HP, even slots roll a
  %/crit/SPD main). The main stat scales with rarity and level (`+0` → `+15`).
- **Rarity** sets how many substats it *starts* with (`startingSubCount`); each `+3` levels rolls
  a new substat (up to 4) or upgrades an existing one. Salvage returns Essence; reroll spends
  Essence to re-roll one substat.
- **Sets** stack by `floor(count / pieces)` matching pieces — e.g. four Ruin pieces = one
  4-piece activation. `Bloodthirst` grants lifesteal, the crit sets grant crit, etc.
- **Elemental Resonance** is the unique twist: the more equipped relics whose `element` matches
  the champion's element, the higher the resonance tier — an all-stat % bonus plus (at the top
  tier) bonus crit.

`combatStatsOf(inst)` folds a champion's equipped relics (via `aggregateRelics` →
`gearedCombatStats`) on top of `effectiveStats` and the Spires multiplier, and `critOf(inst)`
derives its crit chance / crit damage / lifesteal from the same aggregate.

Each data file also exports `*_BY_ID` lookup maps built once via `Object.fromEntries`. The
world map flattens its nested regions into a single ordered spine for unlock checks:

```ts
// src/app/game/data/world.data.ts
export const WORLD_LEVELS: MapLevel[] = REGIONS.flatMap((r) => r.levels);
export const LEVELS_BY_ID:   Record<string, MapLevel> = Object.fromEntries(WORLD_LEVELS.map((l) => [l.id, l]));
export const REGION_OF_LEVEL: Record<string, Region>  = Object.fromEntries(REGIONS.flatMap((r) => r.levels.map((l) => [l.id, r])));
export const LEVEL_ORDER:    Record<string, number>   = Object.fromEntries(WORLD_LEVELS.map((l, i) => [l.id, i]));
```

The store reads through these maps (`CHAMPIONS_BY_ID`, `LEVELS_BY_ID`, `BUILDINGS_BY_ID`, …) so
it never hard-codes a specific champion, level, or building.

### World-map unlock model

Progression is a single ordered ladder. `isLevelUnlocked(id)` is true when the level's region
gate is met (`keepLevel() >= region.requiredKeepLevel`) **and** the previous level in
`WORLD_LEVELS` order is cleared (the first level of the world is always open).
`isRegionUnlocked(id)` is just "first level unlocked". A win marks the level into the
`clearedLevels` signal and grants the one-time `firstClearScrolls`. Clearing a region's boss
unlocks the next level — i.e. the next region's first level, subject to its Keep gate.

### Why this matters for scaling

Adding a champion = appending one object to `CHAMPIONS[]`. Adding a map level = appending one to
a region's `levels[]` (or a whole new `Region` to `REGIONS[]`). Adding a building = appending
to `BUILDINGS[]`. No new components, no store changes. The roster, summon, world-map, and castle
UIs iterate the arrays and render whatever is there. The combat formulas consume `base`,
`growth`, `element`, and `rarity` generically.

> Extension point: keep all balance numbers in the data files (the comment headers in
> `champions.data.ts`, `world.data.ts`, `buildings.data.ts`, and `relics.data.ts` note the
> intended power/duration/cost/roll ranges). The gear system landed as `relics.data.ts` (rolled
> ranges + sets + drop weights) plus the pure `gear.ts` logic — the same data/logic split the
> rest of the game follows. See [Contributing](contributing.md).

---

## Combat (two pure modules)

Combat is split across two randomness-isolated modules. Neither imports Angular, so both are
prime unit-test targets and can run anywhere.

### `combat.ts` — the math

`src/app/game/combat.ts` holds the deterministic stat/scaling math and the gameplay constants:
`MAX_LEVEL = 60` (raised from 40), `PARTY_SIZE = 3` (the Barracks-1 default; the Barracks raises
the real cap), `MAX_STARS = 6`, plus the simulator's combat tuning (`BASE_CRIT_CHANCE`,
`CRIT_DAMAGE`, `DEF_K`). It contains **no randomness at all**.

Exposed functions: `statsAtLevel`, `effectiveStats` (level growth **and** ascension stars — the
champion's combat numbers *before* gear), `ascensionMultiplier`, `ascensionCost`,
`levelCapForStars`, `powerFromStats`, `championPower`, `elementMultiplier`, `teamPower`,
`xpToNext`. (The old `successChance` heuristic has been **deleted** — the pre-send success %
is now the empirical win rate of the real simulator; see below.) The "power" scalar is now computed by the exported
`powerFromStats(stats)` helper; `championPower` simply delegates to it (`powerFromStats(effectiveStats(...))`),
and the store's per-champion power read does the same over the *geared* stats
(`powerFromStats(combatStatsOf(inst))`) so equipped relics show up in displayed power.

`levelCapForStars(stars)` returns `min(MAX_LEVEL, stars * 10)` — the per-star level cap
(3★→30, 4★→40, 5★→50, 6★→60). The store's `grantXp` clamps leveling to this cap, and `canAscend`
requires a champion be *at* it before spending shards, so the two progression tracks interlock.
`xpToNext(level) = floor(50 * level^1.8)` is a steeper curve than before, making the climb to a
60-cap champion a genuine long-term grind.

Note the deliberate role split: `championPower`/`teamPower` produce only a rough scalar "power"
estimate for the **pre-send preview** — they do not decide the fight. The pre-send success % is
no longer a heuristic at all: `previewRun` runs the actual simulator over 31 fixed seeds and
reports `wins / 31`, so the preview and the real outcome come from the same engine below.

### `combat-sim.ts` — the battle simulator

`src/app/game/combat-sim.ts` is the new turn-based fight engine. Its one entry point is pure and
seeded:

```ts
simulate(party: CombatantInput[], waves: WaveInput[], seed: number): CombatResult
// CombatResult = { win, turns, party: CombatUnit[], events: CombatEvent[] }
```

- **Deterministic & seeded.** All randomness flows through a `mulberry32(seed)` PRNG — crit
  rolls, damage variance, secondary-target picks. Same party + same waves + same seed ⇒ the
  exact same fight, every time. This is what makes a fight *storable and replayable* (below).
- **ATB turn order.** Each unit accrues a gauge by its (status-modified) SPD; when it crosses
  `GAUGE_THRESHOLD` it acts. Faster units act more often. A `MAX_TURNS` cap with an HP%-fraction
  tiebreak prevents infinite stalls.
- **Reads the data verbatim.** Units carry the `abilities` and `passive` straight off the
  champion/enemy defs; the AI picks ultimate → skill → attack by cooldown. Passives
  (Thornmail, Cinderheart, Chainshot, Dawnward, Tidemend, Dread, Reap, Overgrowth) are
  hard-coded behaviours keyed by `passive.id`.
- **Per-unit crit & lifesteal (from gear).** `CombatantInput`/`SimUnit` carry optional
  `critChance` / `critDamage` / `lifesteal` (defaulting to `BASE_CRIT_CHANCE` / `CRIT_DAMAGE` /
  `0`). The damage roll uses the *attacker's own* crit chance/damage, and on a hit against a foe
  `dealDamage` heals the attacker by `lifesteal × damage`. The store fills these in per champion
  from `critOf(inst)`, so a champion's relics (crit substats, the crit sets, resonance, and the
  Bloodthirst lifesteal set) flow straight into the fight. Everything stays seeded and
  deterministic.
- **Emits an ordered event log — the replay contract.** As it resolves the fight it appends
  `CombatEvent`s in order: `wave` / `cast` / `damage` / `heal` / `shield` / `status` / `dot` /
  `passive` / `death` / `end`. A `CombatUnit` snapshot (id, name, emoji, element, side, hpMax) is
  captured when each unit enters. The UI never re-runs combat math; it just replays this log to
  reconstruct HP bars and a scrolling battle log (see the combat viewer below).

The exact formulas and tuning live in the [Systems Reference](systems-reference.md).

### Combat resolution flow (why fights are simulated at *start*)

The old model rolled the outcome at the *end* (`Math.random() < successChance`, a heuristic since deleted) and discarded
everything else. The new model fixes the outcome at the *start* and keeps the whole fight:

1. **`startRun(...)`** builds the party and enemy waves (via the `toCombatant` /
   `toEnemyCombatant` adapters — the party adapter applies `combatStatsOf` (level + ascension +
   relics + the Combat Spires' `accountStatMult`) and `critOf`, while the enemy adapter applies
   level scaling), generates a `seed`, calls `simulate(...)`, and stores **both** the
   `seed` and the full `CombatResult` on the `ActiveRun`. Energy is spent here. It also enforces
   the gates: the level must be unlocked, the party within `partySize`, and `activeRuns` below
   `maxConcurrentRuns`. The fight is already decided — it just isn't *shown* yet.
2. The run still finishes by absolute `endTime` (offline-safe, see persistence). When `tick()`
   resolves it, **rewards apply from the stored `result.win`** — no new roll. Win/lose was
   determined back at send time.
3. The finished run becomes a **`CompletedRun`** (level name + region emoji, win, rewards, and
   the same `result`) pushed onto `store.recentResults`, capped at the last 6. A win that is a
   first clear is also recorded into `clearedLevels` (granting `firstClearScrolls`). That recent
   list is the backlog the player can re-watch.

`successChance` survives only as the **empirical win rate** shown in the pre-send preview
(`previewRun` runs the real simulator over 31 fixed seeds and reports `wins / 31`) and stored on
the run for display — it predicts the outcome rather than being the arbiter of the fight.

> Why store the result instead of just the seed? The seed alone would reproduce the fight, but
> only if the *inputs* (champion stats, enemy defs, balance constants) never changed. Storing the
> resolved `CombatResult` makes a saved/replayed fight immune to later balance tweaks and keeps
> replay a pure render with zero recompute.

### Ascension (dupes → stars)

Pulling a champion you already own no longer wastes the pull: it grants **shards**
(`store.shards`, a `Record<defId, number>`, `DUPE_SHARDS` each). `ascend(uid)` spends
`ascensionCost(stars)` shards to raise a `ChampionInstance.stars` (capped at `MAX_STARS`), and
`effectiveStats` folds the `ascensionMultiplier` into every combat stat. Champions start at a
star tier equal to their natural rarity.

Ascension is now **gated at the level cap**: `canAscend` (and `ascend`) require
`isAtLevelCap(inst)` — i.e. `inst.level >= levelCapForStars(inst.stars)` — as well as the shard
cost. A champion must be levelled to its current star-tier ceiling before it can ascend to raise
that ceiling, so leveling and ascension interlock rather than running independently.

---

## Component structure and reactive data flow

The UI is a thin reactive layer over `GameStore`. The shell (`src/app/app.ts`) is a standalone
component with a single `tab` signal switching between the main panels, plus an always-visible
resource bar — and it hosts two full-screen overlays at the bottom of `app.html`:

```ts
// src/app/app.ts
type Tab = 'castle' | 'world' | 'roster' | 'relics' | 'summon' | 'admin';
export class App {
  store = inject(GameStore);
  tab = signal<Tab>('world');
}
```

```html
<!-- src/app/app.html (tail) — overlays sit above the tab content -->
<app-combat-viewer />
<app-champion-detail />
<app-relic-picker />
<app-run-summary />
```

| Component | File | Role |
| --- | --- | --- |
| `App` (shell) | `src/app/app.ts` / `app.html` | Tab signal (Castle 🏰 / Expeditions 🗺️ / Champions 🛡️ / Relics 💎 / Summon ✨ / Dev 🛠️) + activity log; hosts the overlays |
| `ResourceBar` | `src/app/components/resource-bar.ts` | Gold, scrolls, energy bar (cap/regen from the Keep), plus 🔩 Cores and 🟣 Essence |
| `CastlePanel` | `src/app/components/castle-panel.ts` | The four buildings (Keep/Barracks/Spires/Vault): levels, effects, gold upgrades, Keep-lock/max state |
| `WorldMapPanel` | `src/app/components/world-map-panel.ts` | Regions & levels, lock/clear state, party picker, expedition list, live in-progress runs |
| `RosterPanel` | `src/app/components/roster-panel.ts` | Owned champions, levels/XP |
| `RelicsPanel` | `src/app/components/relics-panel.ts` | Relics inventory tab — browse/filter owned relics, upgrade (gold + Cores), salvage (→ Essence), reroll subs (Essence) |
| `GachaPanel` | `src/app/components/gacha-panel.ts` | Summon x1 / x10, rates, pity |
| `ChampionCard` | `src/app/components/champion-card.ts` | Reusable champion tile (used by roster + party picker) |
| `AdminPanel` | `src/app/components/admin-panel.ts` | Dev tab — calls the store's `dev*` helpers (grant gold/scrolls/shards/champions/cores/essence/relics, refill energy) |
| `CombatViewer` | `src/app/components/combat-viewer.ts` | Overlay that **replays a `CombatResult`'s event log** into HP bars + a battle log, with play/pause/speed/skip |
| `ChampionDetail` | `src/app/components/champion-detail.ts` | Overlay to inspect a champion (its equipped relic loadout + stats) and ascend it (spend shards → stars) |
| `RelicPicker` | `src/app/components/relic-picker.ts` | Overlay to equip a relic into a `{uid, slot}` — opened from a champion's empty/filled slot |
| `RunSummary` | `src/app/components/run-summary.ts` | Overlay opened from a Recent Results row: rewards, per-champion XP + level breakdown, the relics that dropped that run, and a "Watch the battle" button |

### How data flows

1. Every panel does `private store = inject(GameStore)` and reads store signals directly in its
   template (or via thin wrapper methods).
2. Reads happen *inside* the template/getters, so they register as reactive dependencies. When
   the relevant signal changes, only that view updates.
3. User actions call store methods (`store.startRun(...)`, `store.pull()`,
   `store.upgradeBuilding(id)`), which mutate signals and trigger re-render.

Local-only UI state stays in the component as its own signal — e.g. `WorldMapPanel` holds the
currently selected party in `selected = signal<string[]>([])`, while everything authoritative
(`availableChampions`, `activeRuns`, `now`) is read from the store. `send()` deliberately does
**not** clear `selected`, so the same party stays picked and is one click from re-sending when a
run returns. The picker renders the full roster (busy champs shown grayed/"On expedition" but
still highlighted if selected); `canSend()`/`sendLabel()` guard on `partyOut()` so the button
reads "Party is on an expedition" and disables while any selected champ is busy.

The live countdown demonstrates the `now` pattern end to end:

```ts
// src/app/components/world-map-panel.ts
progress(r: ActiveRun): number {
  const total = r.endTime - r.startTime;
  return Math.min(100, ((this.store.now() - r.startTime) / total) * 100);
}
remaining(r: ActiveRun): string {
  return formatDuration(r.endTime - this.store.now());
}
```

Because these read `store.now()`, the progress bars and timers re-render every tick — and
nothing else does.

### The `UiState` overlay pattern

The overlays (combat viewer, champion detail, relic picker, run summary) are global and can be
opened from anywhere (an expedition card, a recent-results list, a roster tile, a champion's
gear slot).
Routing that through `GameStore`
would mix view concerns into the game's source of truth, so it lives in its own tiny
root-provided signals service, `src/app/ui-state.ts`:

```ts
// src/app/ui-state.ts
@Injectable({ providedIn: 'root' })
export class UiState {
  readonly combat = signal<{ result: CombatResult; title: string } | null>(null);
  readonly championUid = signal<string | null>(null);
  readonly relicPicker = signal<{ uid: string; slot: GearSlot } | null>(null);
  readonly runSummary = signal<CompletedRun | null>(null);

  watchCombat(result, title) { this.combat.set({ result, title }); }
  closeCombat()              { this.combat.set(null); }
  openChampion(uid)          { this.championUid.set(uid); }
  closeChampion()            { this.championUid.set(null); }
  openRelicPicker(uid, slot) { this.relicPicker.set({ uid, slot }); }
  closeRelicPicker()         { this.relicPicker.set(null); }
  openRunSummary(run)        { this.runSummary.set(run); }
  closeRunSummary()          { this.runSummary.set(null); }
}
```

The pattern is "open state is a signal; the overlay is `@if`'d on it." `CombatViewer`'s template
is wrapped in `@if (ui.combat(); as data)`, `ChampionDetail` in `@if (ui.championUid())`,
`RelicPicker` in `@if (ui.relicPicker(); as pick)`, and `RunSummary` in
`@if (ui.runSummary(); as run)` (each hosted once in `app.html`), so each
renders nothing until something calls the matching `watch*`/`open*` method, and a click on the
backdrop calls `close*`. Any component can `inject(UiState)` and trigger an overlay without
prop-drilling — e.g. a map-level card calls `ui.watchCombat(run.result, level.name)`. This keeps
`GameStore` purely about game state and `UiState` purely about what's on screen.

> Extension point: add a new panel by creating a standalone component under
> `src/app/components/`, importing it in `App`, and adding a `Tab` entry. New cross-cutting
> *view* state (another modal, a toast) belongs in `UiState`; new *game* state belongs in
> `GameStore`; transient single-component state stays local.

---

## Save / persistence model

Persistence is `localStorage`-only and lives entirely in `GameStore`.

| Constant | Value | Meaning |
| --- | --- | --- |
| `SAVE_KEY` | `'idle-guild-save-v1'` | localStorage key (unchanged — only the schema version moved) |
| `SAVE_VERSION` | `6` | Schema version stamped into every save |
| `AUTOSAVE_MS` | `3000` | Max time between autosaves |

The save blob (`SaveData` interface) serializes the core signals plus a `version` and a
`savedAt` timestamp:

```ts
interface SaveData {
  version: number;
  gold: number; scrolls: number; energy: number;
  roster: ChampionInstance[];          // includes per-champion `stars`
  shards: Record<string, number>;      // dupe shards for ascension
  activeRuns: ActiveRun[];             // each carries `seed` + the simulated `result`
  recentResults: CompletedRun[];       // last 6 finished runs, for replay
                                       // v6: each CompletedRun may carry optional
                                       // `members: RunMember[]` + `droppedRelics: Relic[]`
  clearedLevels: string[];             // v4: ids of beaten world-map levels
  buildings: Record<BuildingId, number>;  // v4: replaces the single `guildLevel`
  relics: Relic[];                     // v5: every owned relic (carries equippedTo)
  cores: number;                       // v5: Enhancement Cores
  essence: number;                     // v5: Essence
  pityCounter: number; totalPulls: number;
  savedAt: number;
}
```

**`SAVE_VERSION` is now `6`.** v6 is purely additive and optional: `CompletedRun` gained two
optional fields — `members?: RunMember[]` (a per-champion XP + level-before/after breakdown,
where `RunMember = { defId, name, emoji, xpGained, levelBefore, levelAfter, cap }` in
`models.ts`) and `droppedRelics?: Relic[]` (the relics that dropped that run). No new top-level
save fields; older `recentResults` entries simply lack these and the UI guards with `?? []`.
(v5 added the relic/gear fields — `relics` (the owned `Relic[]`, each carrying its own
`equippedTo`), and the two new resource counters `cores` and `essence`. v4 swapped the single
`guildLevel` number for a `buildings` record and added `clearedLevels`; v3 had earlier added the
`shards` map, `recentResults`, the per-run `seed`/`result`, and `ChampionInstance.stars`.) The
v5 change is purely additive and default-safe — there is **no wipe**. On `load`, the new fields read defensively in both the migration branch and the main
load branch (`data.relics ?? []`, `data.cores ?? 0`, `data.essence ?? 0`), alongside the
existing `data.clearedLevels ?? []` and `{ ...DEFAULT_BUILDINGS, ...(data.buildings ?? {}) }`.

**When it saves:** after most actions (`pull`, `startRun`, `upgradeBuilding`, run resolution), on
the `AUTOSAVE_MS` cadence inside `tick()`, and on `visibilitychange` -> hidden (so closing the
tab persists). `save()` is wrapped in try/catch and no-ops when `localStorage` is unavailable
(SSR/prerender) or full.

### Version migrations

`load()` reads the key; if it is missing or `JSON.parse` throws, it starts a fresh game
(`newGame()`). It then checks the version and, for any save older than v4, runs a **partial
migration** rather than discarding everything:

```ts
const data = JSON.parse(raw) as Partial<SaveData> & { guildLevel?: number };
if ((data.version ?? 0) < 4) {
  if (data.roster == null) return this.newGame();   // truly unreadable
  // carry over currencies, roster, shards…
  this.activeRuns.set([]);      // old runs referenced removed dungeon ids
  this.recentResults.set([]);
  this.clearedLevels.set([]);   // world was restructured — reset progress
  const keep = Math.min(BUILDINGS_BY_ID.keep.maxLevel, Math.max(1, data.guildLevel ?? 1));
  this.buildings.set({ ...DEFAULT_BUILDINGS, keep });   // seed the Keep from old guildLevel
  this.relics.set([]); this.cores.set(0); this.essence.set(0);   // v5 fields default
  // …pity/pulls/energy, then save() and return
}
```

So a returning player keeps their **currencies, roster, and shards**; the old `guildLevel`
seeds the new **Keep** level; and the now-restructured **world progress and in-flight runs are
reset** (old runs referenced removed dungeon ids). The v5 relic/resource fields default in
**both** paths — the v<4 migration branch (above) and the main load branch (`data.relics ?? []`,
`data.cores ?? 0`, `data.essence ?? 0`) — so a v4 save simply gains an empty relic vault and zero
Cores/Essence with no wipe. A save with no readable `roster`, or one that fails `JSON.parse`,
still falls back to `newGame()`.

> Extension point: when the save schema changes again, bump `SAVE_VERSION` and extend this into
> a full migration ladder — sequentially transform `v4 -> v5 -> ...` to fill defaults for new
> fields, only falling back to `newGame()` for truly unreadable saves. The v4→v5 gear bump is
> the model to follow: additive, default-safe fields (`relics`/`cores`/`essence`) that need no
> structural migration, just a defaulted read.

### Offline catch-up (how it actually works)

The game must feel like it kept running while closed. Two mechanisms make that work, both
based on **absolute timestamps** rather than counting ticks:

**1. Expeditions resolve by absolute `endTime`.** When a run starts, the store records the wall
clock and stamps the finish time:

```ts
// src/app/game/game-store.ts (startRun) — fight is already simulated above
const now = Date.now();
const run: ActiveRun = {
  id: crypto.randomUUID(),
  levelId, teamUids: [...teamUids],
  startTime: now,
  endTime: now + level.durationMs,     // absolute finish time, persisted
  successChance: chance,               // empirical win rate (wins/31), captured at send time
  seed,                                // the rng seed the fight was simulated with
  result,                              // the full, already-decided CombatResult
};
```

`endTime` is saved. On reload, the constructor calls `tick()` immediately; the loop resolves
**any** run where `now >= endTime` regardless of how long the game was closed. A run that
finished while the tab was shut is granted on the very next load — and because the outcome was
fixed at start, the offline result is identical whether you watched it live or not. (Note: each
in-flight run is resolved once on its `endTime` — there is no stacked/repeat-run accrual; the
loop resolves the runs that are in progress, not N back-to-back runs. Several runs can be in
flight at once, capped by `maxConcurrentRuns` from the Barracks.)

**2. Energy regen — and Vault gold — are computed from `savedAt`.** Energy is stored as a float. On save, `savedAt`
records when. On load, `lastEnergyUpdate` is seeded from `savedAt` (not from "now"):

```ts
// load()
this.energy.set(data.energy);
// Offline catch-up: energy accrues from when we saved.
this.lastEnergyUpdate = data.savedAt;
```

The immediate `tick()` then calls `regenEnergy(now)`, which adds
`(now - lastEnergyUpdate) / 1000 * regenPerSec` and clamps to `maxEnergy`. So all the energy
that *would* have regenerated while the game was closed is credited in one step, capped at the
maximum. The Vault's passive gold works the same way: `lastVaultUpdate` is also seeded from
`savedAt`, so `accrueVault(now)` credits all the gold that accumulated offline in one step
(carrying a sub-1-gold remainder so slow rates aren't lost to flooring). No timer-counting, no
drift.

> The pattern to preserve for any future offline system: **store an absolute target/origin
> timestamp, and reconcile against `Date.now()` on load** — never accumulate by counting ticks,
> which stops while the tab is closed.

---

## Number formatting and the break_infinity note

`src/app/game/format.ts` provides display helpers:

- `formatNumber(n)` — abbreviates with K/M/B/T/Qa/Qi suffixes, with sensible decimal places,
  and returns `∞` for non-finite values.
- `formatDuration(ms)` — `"ss s"` under a minute, `"m:ss"` above.
- `formatPercent(fraction)` — rounds to a whole-percent string.

Native JS `number` is deliberate. As the header comment in `format.ts` records, gacha/RPG
values stay in the millions, not the `1e300` range that pure incremental games reach, so
doubles are fine and avoid a dependency.

> Future note (already flagged in code): if a Phase 2+ **prestige** system makes numbers
> explode past `Number.MAX_SAFE_INTEGER`, swap in `break_infinity.js`. The contained blast
> radius is `format.ts` (display) plus the arithmetic in `combat.ts` and `game-store.ts` — keep
> that math centralized so the swap stays localized.

---

## Build and deploy

The project uses the modern Angular **application builder** (`@angular/build:application`,
esbuild-based) configured in `angular.json`. Bootstrap is standalone via
`bootstrapApplication(App, appConfig)` in `src/main.ts`.

| Task | Command | Notes |
| --- | --- | --- |
| Dev server | `npm start` (`ng serve`) | `@angular/build:dev-server`, dev config (source maps, no optimization) |
| Production build | `npm run build` (`ng build`) | Default config is **production**; output hashing + bundle budgets |
| Watch build | `npm run watch` | Development config, rebuild on change |
| Unit tests | `npm test` (`ng test`) | `@angular/build:unit-test` (Vitest + jsdom) |

Production budgets in `angular.json`: initial bundle warns at 500kB / errors at 1MB; per
component-style warns at 4kB / errors at 8kB (effectively unused — components style with
Tailwind utility classes in their templates, not `styles` arrays). Static assets are served from
`public/`; the global theme and Tailwind v4 setup live in `src/styles.css`.

The production build is a static bundle of HTML/JS/CSS with no server dependency, so it can be
hosted on any static host or CDN.

### Planned: mobile via Capacitor

Mobile deployment is **planned, not built**. The intent is to wrap the unchanged web build with
[Capacitor](https://capacitorjs.com/): the static `dist/` output becomes the Capacitor web
asset directory, producing iOS/Android shells with no game-code changes. Because all state is
local (`localStorage`) and offline progress already works via absolute timestamps, the wrap
should be straightforward.

A follow-on mobile feature, also **planned**, is "expedition complete" push notifications —
fired locally when an `activeRun.endTime` is reached while the app is backgrounded.

---

## Module map

| Module / file | Responsibility |
| --- | --- |
| `src/main.ts` | Bootstraps `App` with `appConfig` |
| `src/app/app.config.ts` | App providers — **zoneless** change detection, global error listeners |
| `src/app/app.ts` / `app.html` | Shell: tab signal (Castle / Expeditions / Champions / Relics / Summon / Dev) + activity log; hosts the combat/champion/relic-picker overlays |
| `src/styles.css` | Global dark "guild hall" theme — Tailwind v4 + CSS custom properties |
| `src/app/ui-state.ts` | `UiState` — injectable signals service for the overlays (`combat`, `championUid`, `relicPicker`, `runSummary` + `watch/close/open` actions), plus `partySelection` (the expedition party uids, kept here so they survive the tab `@switch` recreating the world-map panel) |
| `src/app/game/models.ts` | Domain types: `Element`, `Rarity`, `BaseStats`, `Ability`/`AbilityEffect`/`Passive`, `ChampionDef`, `ChampionInstance`, `EnemyDef`, `EnemyWave`, `LevelRewards`, `MapLevel`, `Region`, `BuildingId`, `BuildingDef`, `ActiveRun`, `CompletedRun` (+ optional `members: RunMember[]`/`droppedRelics: Relic[]`), `RunMember`, `RunOutcome` (+ optional `cores`/`relics`), `Relic`/`RelicStat`/`GearStatId`/`GearSlot`/`RelicSetId`, `CombatUnit`, `CombatEvent`, `CombatResult`, `GachaPull` |
| `src/app/game/combat.ts` | Pure math: `statsAtLevel`, `effectiveStats`, `ascensionMultiplier`/`ascensionCost`, `levelCapForStars`, `powerFromStats`, `championPower`, `elementMultiplier`, `teamPower`, `xpToNext`; constants `MAX_LEVEL` (60), `PARTY_SIZE`, `MAX_STARS`, `BASE_CRIT_CHANCE`, `CRIT_DAMAGE`, `DEF_K` |
| `src/app/game/combat-sim.ts` | Pure seeded battle simulator: `simulate(party, waves, seed) → CombatResult`; ATB order, abilities/passives, per-unit crit + lifesteal, ordered event log |
| `src/app/game/gear.ts` | Pure relic logic (no Angular): `generateRelic`, `upgradeRelic`, `rerollSub`, `aggregateRelics`, `gearedCombatStats`, `gearedCrit`, `resonanceBonus`, `statLabel`/`statValueLabel`/`setName`; takes `rand` injected |
| `src/app/game/format.ts` | `formatNumber`, `formatDuration`, `formatPercent` (+ break_infinity note) |
| `src/app/game/game-store.ts` | The brain: state signals, computeds, gacha, ascension (cap-gated), castle upgrades, world-map unlocks, relic equip/upgrade/salvage/reroll + geared combat stats, run start (simulate) / resolution (apply + Cores/relic drops + clear + archive, snapshotting per-champion level deltas + dropped relics into the `CompletedRun`), tick loop, energy regen + Vault accrual, save/load/migrate, offline catch-up |
| `src/app/game/data/champions.data.ts` | `CHAMPIONS[]` (with passives + abilities), `CHAMPIONS_BY_ID`, `STARTER_DEF_ID`, `ELEMENT_COLORS` |
| `src/app/game/data/enemies.data.ts` | `ENEMIES[]` (`EnemyDef` + abilities), `ENEMIES_BY_ID` |
| `src/app/game/data/world.data.ts` | `REGIONS[]` (each an ordered run of `MapLevel`s ending in a boss) + flattened spine: `WORLD_LEVELS`, `LEVELS_BY_ID`, `REGION_BY_ID`, `REGION_OF_LEVEL`, `LEVEL_ORDER` |
| `src/app/game/data/buildings.data.ts` | `BUILDINGS[]`, `BUILDINGS_BY_ID`, and the per-building effect math (`keepEnergyCap`/`keepRegenPerSec`/`keepRewardMult`, `partySizeFor`/`concurrentRunsFor`, `spiresStatMult`, `vaultGoldPerSec`, `buildingUpgradeCost`) |
| `src/app/game/data/gacha.data.ts` | `GACHA_TABLE`, `PITY_THRESHOLD`, `SCROLL_COST_PER_PULL`, `DUPE_SHARDS` |
| `src/app/game/data/relics.data.ts` | Relic DATA + ranges: `STAT_META`, `SLOT_MAIN_OPTIONS`, `SLOT_NAME`/`SLOT_EMOJI`, `SUBSTAT_POOL`, `RELIC_SETS` (+ `RELIC_SETS_BY_ID`), `startingSubCount`/`rarityFactor`/`relicUpgradeCost`/`salvageEssence`/`rerollCost`, `NORMAL`/`BOSS_RARITY_WEIGHTS`, `GEAR_SLOTS`, `MAX_RELIC_LEVEL` (15), `MAX_RELIC_RARITY` (5) |
| `src/app/components/resource-bar.ts` | Gold / scrolls / energy / 🔩 Cores / 🟣 Essence |
| `src/app/components/castle-panel.ts` | The four castle buildings: levels, effects, gold upgrades |
| `src/app/components/world-map-panel.ts` | World map (regions/levels) + party picker + expeditions + live runs |
| `src/app/components/roster-panel.ts` | Owned champions |
| `src/app/components/relics-panel.ts` | Relics inventory tab — browse/filter, upgrade (gold + Cores), salvage (→ Essence), reroll subs (Essence) |
| `src/app/components/gacha-panel.ts` | Summon UI (x1 / x10), rates, pity |
| `src/app/components/champion-card.ts` | Reusable champion tile |
| `src/app/components/admin-panel.ts` | Dev tab — store `dev*` helpers |
| `src/app/components/combat-viewer.ts` | Overlay: replays a `CombatResult` event log (play/pause/speed/skip) |
| `src/app/components/champion-detail.ts` | Overlay: inspect champion (relic loadout + stats) + ascension |
| `src/app/components/relic-picker.ts` | Overlay: equip a relic into a `{uid, slot}` |
| `src/app/components/run-summary.ts` | Overlay: per-run summary (rewards + per-champion XP/level breakdown + dropped relics + "Watch the battle") |

> Add new modules below their section's row (new data files under the `data/` rows, new
> components under the components rows).

---

## Related docs

- [Systems Reference](systems-reference.md) — formulas, economy numbers, gacha rates, region/level
  and building tables.
- [Contributing](contributing.md) — how to run/build and the step-by-step for adding content
  and systems (plus the matching `idle-guild-*` Claude skills).
- [Roadmap](roadmap.md) — gear/relics (shipped), then the remaining castle buildings, skill trees, encyclopedia, raids; Phase 3 (arena/backend); mobile.
