# Working on the Project

A practical guide to running, building, and changing the Idle Guild codebase: prerequisites, commands, repo layout, the conventions that keep the project maintainable, and where to go (skills + sibling docs) when adding content versus building a new system.

This doc is the entry point for hands-on work. For *what the game is* and *why it's built this way*, see [Game Design](game-design.md) and [Vision & Pillars](vision.md). For *how the mechanics compute*, see the [Systems Reference](systems-reference.md).

---

## Prerequisites

You only need a standard Angular web toolchain. There is no backend, database, or native build step (the Capacitor mobile wrap is [Planned](#future-work) and not yet set up).

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 20 LTS or newer | Required by Angular 21. |
| npm | 11.x | Pinned via `packageManager` in `idle-guild/package.json` (`npm@11.12.1`). |
| Angular CLI | 21.x | Installed as a dev dependency, so a global install is optional. Use `npx ng …` if you don't have a global CLI. |

The app is Angular 21, **zoneless** (`provideZonelessChangeDetection()` in `src/app/app.config.ts`), standalone components, and signal-driven. There is no Zone.js — change detection is driven entirely by signal writes.

---

## Run and build

All commands run from the app directory, `idle-guild/` (not the repo root).

```bash
cd idle-guild
npm install          # first time only — installs Angular 21 + tooling
npm start            # dev server with live reload at http://localhost:4200
npm run build        # production build into idle-guild/dist/
```

Other scripts defined in `package.json`:

```bash
npm run watch        # ng build --watch (development config)
npm test             # ng test (Vitest)
npm run ng -- <args> # raw Angular CLI passthrough, e.g. npm run ng -- version
```

There is no separate lint script yet. Formatting is enforced by Prettier (see [Conventions](#conventions)).

### Local preview / launch

A ready-made launch profile lives at `idle-guild/.claude/launch.json`. It runs `npm start` and serves on port **4200**, which is what tooling (and the editor "Run" action) uses to open a local preview:

```jsonc
// idle-guild/.claude/launch.json
{
  "configurations": [
    { "name": "idle-guild", "runtimeExecutable": "npm", "runtimeArgs": ["start"], "port": 4200 }
  ]
}
```

In short: launching the project = `npm start` → open `http://localhost:4200`. The save lives in `localStorage` under the key `idle-guild-save-v1`, so your progress persists across reloads on the same browser profile.

---

## Repository layout

The repo (`C:\Web\code\Games`) holds the app, this documentation set, and Claude skills side by side.

| Path | Purpose |
|------|---------|
| `idle-guild/` | The Angular application (everything below `src/` is the game). |
| `idle-guild/.claude/launch.json` | Local run/preview profile (`npm start`, port 4200). |
| `docs/` | This documentation set (you are here). All docs live together so links are flat, e.g. `[Systems Reference](systems-reference.md)`. |
| `.claude/skills/` | Claude skills that automate the common change types (see [Adding content vs. adding a system](#adding-content-vs-adding-a-system)). |

### Inside the app (`idle-guild/src/app/`)

| Path | Role |
|------|------|
| `game/models.ts` | Domain types: `Element`, `Rarity`, `ChampionDef`, `ChampionInstance`, `Region`, `MapLevel`, `BuildingDef`, `ActiveRun`, … |
| `game/combat.ts` | Pure, deterministic math: `powerFromStats`, `championPower`, `elementMultiplier`, `teamPower`, `xpToNext`, `statsAtLevel`. No randomness lives here. |
| `game/combat-sim.ts` | The deterministic, watchable turn-based combat simulation: resolves a fight turn by turn against enemy encounter waves (champion passive + 3 abilities, plus per-unit crit + lifesteal), producing the step log the viewer replays. |
| `game/gear.ts` | Pure relic logic (no Angular): `generateRelic`, `upgradeRelic`, `rerollSub`, `aggregateRelics`, `gearedCombatStats`, `gearedCrit`, `resonanceBonus`, and display helpers. Randomness is injected, so it stays testable. |
| `game/format.ts` | Display helpers: `formatNumber` (K/M/B/T…), `formatDuration`, `formatPercent`. |
| `game/game-store.ts` | The brain. Root service holding signal state + computed derivations, gacha (shards + ascension), relic equip/upgrade/salvage/reroll + geared combat stats, run resolution (incl. Cores + relic drops), the 250 ms tick loop, and save/load. |
| `game/data/champions.data.ts` | `CHAMPIONS[]`, `CHAMPIONS_BY_ID`, `STARTER_DEF_ID`, `ELEMENT_COLORS` — including each champion's passive and 3 abilities. |
| `game/data/world.data.ts` | `REGIONS[]`, `LEVELS_BY_ID`, `WORLD_LEVELS` — the world map: each region is an ordered run of levels (last is a boss) with its encounter waves. Replaced the old `dungeons.data.ts`. |
| `game/data/buildings.data.ts` | `BUILDINGS[]` + the Keep/Barracks/Spires/Vault effect formulas — the castle meta-progression. |
| `game/data/enemies.data.ts` | Enemy definitions the level encounter waves are built from. |
| `game/data/gacha.data.ts` | `GACHA_TABLE`, `PITY_THRESHOLD`, dupe shard values. |
| `game/data/relics.data.ts` | Relic DATA + ranges: stat metadata/ranges, slot main-stat options, the relic-set catalogue, substat pool, upgrade/salvage/reroll/drop math, and the rarity drop weights. (Relics are *generated*, not hand-authored; this file holds the tables they roll from.) |
| `ui-state.ts` | Transient UI state (selections, active viewer/detail/relic-picker panel) kept out of the persisted game state. |
| `components/*.ts` | Standalone UI panels: `resource-bar`, `castle-panel`, `world-map-panel`, `roster-panel`, `relics-panel`, `gacha-panel`, `champion-card`, `champion-detail`, `combat-viewer`, `relic-picker`, `run-summary`. |
| `app.ts` / `app.html` | Shell: tab signal (Castle / Expeditions / Champions / Relics / Summon / Dev) + activity log. |
| `styles.css` | Global dark "guild hall" theme — Tailwind CSS v4 `@theme` tokens + shared `btn*` classes. |

> Extension point: as new feature files land, add their rows to the tables above so this stays the canonical map. The gear system landed this way — `game/data/relics.data.ts` (data) + `game/gear.ts` (pure logic) + the `relics-panel`/`relic-picker` components.

> Recent UI: clicking a Recent Results row opens the new `run-summary` overlay (rewards, a per-champion XP + level breakdown, the relics that dropped, and a "Watch the battle" button), driven by `UiState.runSummary`. Sending a party from the world map now **keeps it selected** so it's one click from re-sending — the picker shows the full roster with busy champs grayed out.

---

## Conventions

These are the rules that keep the project easy to return to. Treat them as load-bearing.

### Content is data, not code

All champions (with their passive and abilities), world-map regions/levels (with their encounter waves), enemies, castle buildings, and gacha values live as plain TypeScript objects under `src/app/game/data/`. Adding a champion, enemy, level, region, or building is a **new object in a data file** — no logic changes. Combat and the store read this data generically; they never hard-code a specific champion, enemy, or level. If you find yourself writing an `if (champion.id === '…')` branch, stop: that belongs in data or in a generic rule.

### Signals for state

State lives in the single root service `GameStore` (`src/app/game/game-store.ts`): `signal()` for raw state, `computed()` for derived values. The app is zoneless, so **signal writes are what drive change detection** — there is no `NgZone` fallback. Mutate state by writing signals (`.set()` / `.update()`), not by mutating objects in place, and expose derived values as `computed()` rather than recomputing in templates.

### Never break save compatibility without bumping `SAVE_VERSION`

Persistence is `localStorage` key `idle-guild-save-v1`, with `SAVE_VERSION = 6` (`src/app/game/game-store.ts`). Offline progress depends on persisted fields: runs store an absolute `endTime`, energy regen is recomputed from a saved `savedAt` timestamp, and Vault gold accrues from the same stamp. Autosave runs every 3 s and on tab hide.

Rules when you change the shape of saved state:

- Bump `SAVE_VERSION`.
- Add migration so existing saves load cleanly.

`load()` does a **partial migration** for old saves (`version < 4`): it preserves currencies, roster, and shards, seeds the Keep level from the old `guildLevel`, and resets the restructured world progress + in-flight runs — rather than wiping everything. The later **v5** (gear/relics) bump shows the preferred shape for additive changes: it just added `relics`/`cores`/`essence` and defaults them in **both** the migration branch and the main load branch (`data.relics ?? []`, `data.cores ?? 0`, `data.essence ?? 0`), so no save is wiped. **v6** is the same story at an even smaller scale: it added only the optional `CompletedRun.members` / `CompletedRun.droppedRelics` fields — no top-level save change — and the UI guards old entries with `?? []`. Genuinely corrupt JSON still falls back to `newGame()`. Prefer extending this ladder with defaulted new fields over a hard reset whenever a change is player-facing.

### Keep balance numbers in data files

Tuning numbers (rates, costs, rewards, recommended power, durations) belong in `src/app/game/data/`, not scattered through components or the store. The building cost/effect formulas live in `buildings.data.ts`, the world-map levels in `world.data.ts`, and the relic stat ranges / set bonuses / upgrade-salvage-reroll-drop math in `relics.data.ts`; the economy derivations (energy cap, regen, reward multiplier — all from the Keep level) live in `game-store.ts`, and the combat curves in `combat.ts` — change those deliberately and document the reasoning in the [Balancing Guide](balancing.md). Level durations are intentionally short right now for playtesting; lengthen them toward minutes/hours for a real idle cadence.

### Prettier formatting

Formatting is Prettier (config in `idle-guild/.prettierrc`): `printWidth: 100`, `singleQuote: true`, and the `angular` parser for `*.html`. Run it before committing:

```bash
npx prettier --write .
```

`.editorconfig` covers whitespace defaults so non-VS-Code editors stay consistent.

---

## Adding content vs. adding a system

Two very different kinds of change. Match the task to the right skill and doc.

### Adding content (data only)

A new champion (with its passive and abilities), a new enemy, a new world-map level or region (with its encounter waves), or a gacha tweak. This touches only `src/app/game/data/` — no new logic, no type changes. This is the most common change and should stay a five-minute edit.

- **Skill:** `idle-guild-content` — scaffolds a new data entry with the right fields and IDs.
- **For balance values on that content:** `idle-guild-balance` — picks numbers (stats, growth, power req, rewards) that fit the existing curves.
- **Docs:** [Systems Reference](systems-reference.md) for the field-by-field data shapes; [Balancing Guide](balancing.md) for what good numbers look like.

Quick orientation on the data files:

```text
src/app/game/data/champions.data.ts   # CHAMPIONS[], CHAMPIONS_BY_ID, STARTER_DEF_ID, ELEMENT_COLORS (passive + 3 abilities each)
src/app/game/data/world.data.ts         # REGIONS[], LEVELS_BY_ID, WORLD_LEVELS (regions -> ordered levels, last = boss)
src/app/game/data/buildings.data.ts     # BUILDINGS[] + Keep/Barracks/Spires/Vault effect formulas
src/app/game/data/enemies.data.ts       # enemy definitions used by level encounter waves
src/app/game/data/gacha.data.ts         # GACHA_TABLE, PITY_THRESHOLD, shard values
src/app/game/data/relics.data.ts        # relic stat ranges, slot main-stats, set catalogue, substat pool, drop weights (relics drop generated, not hand-authored)
```

### Adding a system (logic)

A new mechanic — skill trees, multi-stage raids, the remaining castle buildings, etc. (the Gear/Relics system was the most recent such addition: it added `Relic`/gear types in `models.ts`, the pure `gear.ts` module, the `relics.data.ts` tables, store equip/upgrade/salvage/reroll logic, the v5 save bump, and the `relics-panel`/`relic-picker` components). This kind of change adds types in `models.ts`, math in `combat.ts`/a new pure module, state + resolution in `game-store.ts`, and usually new components. Because it changes persisted state, it almost always means a `SAVE_VERSION` bump and migration (see [Conventions](#never-break-save-compatibility-without-bumping-save_version)).

- **Skill:** `idle-guild-systems` — the workflow for wiring a new mechanic through models → combat → store → UI without breaking the data-not-code rule.
- **For the "should this exist / how should it feel" question:** `idle-guild-design` — checks a proposed feature against the design pillars before you build it.
- **Docs:** [Systems Reference](systems-reference.md) for how existing systems compute and where to hook in; [Vision & Pillars](vision.md) for the pillars (optimization over reflexes, respect the player's time, content is data, no art required, fair single-player).

> Rule of thumb: if you only changed a `data/*.ts` file, it's content. If you touched `models.ts`, `combat.ts`, or `game-store.ts` logic, it's a system — expect a save-version conversation.

---

## Future work

Items called out above as not-yet-built, gathered here so they're easy to find:

- **Save migrations.** Replace the "version mismatch → new game" fallback with real per-version migration before there are any real players to protect.
- **Capacitor mobile wrap.** The web build wraps unchanged; add "expedition complete" push notifications. No native tooling is in the repo yet.
- **Lint script.** Only Prettier formatting is wired up today; add an explicit lint step if the project grows.

See the [Roadmap](roadmap.md) for the full Phase 2 / Phase 3 picture.
