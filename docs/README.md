# Idle Guild — Documentation Index

Welcome to the `docs/` folder for **Idle Guild**, a browser-based, art-light **idle gacha
RPG** (Summoners-War-meets-Idle-Planet-Miner) built solo in Angular 21. This folder is the
written knowledge base for the project: the "why" behind the design, the "what" of every
system, the authoritative numbers, and the day-to-day guides for running and extending the
game.

## How to navigate

Not sure where to start? Use this rough reading order:

- **New here / returning after a break?** Start with [vision.md](vision.md) (the north star),
  then [game-design.md](game-design.md) (what each system is and why it's fun).
- **Going to write code?** Read [contributing.md](contributing.md) (how to run/build/change
  the project) and [architecture.md](architecture.md) (the zoneless-signals design).
- **Touching gameplay numbers?** [systems-reference.md](systems-reference.md) is the
  authoritative formula/value list; [balancing.md](balancing.md) explains how to tune them
  safely.
- **Wondering what's next or why the project exists?** See [roadmap.md](roadmap.md) and
  [ideas-and-background.md](ideas-and-background.md).

The structure is flat: every doc lives directly in this folder, so cross-links are simple
relative names like `[Systems Reference](systems-reference.md)`. When you add a new doc, give
it a clear filename and link it from the table below so it stays discoverable.

## Documentation files

| Doc | What it covers |
| --- | --- |
| [vision.md](vision.md) | The north star: player fantasy, what the game is and is not, why this genre fits a solo web dev, inspirations, the design pillars, and what success looks like. Read this first. |
| [game-design.md](game-design.md) | The Game Design Document (GDD): conceptual design of each system (champions, gacha, expeditions, economy, guild), the core loop, the player decisions that make it interesting, and Phase 1 scope/non-goals. |
| [systems-reference.md](systems-reference.md) | **Authoritative** source of truth for every gameplay value and formula as built — constants, champion roster, the world map (regions/levels/bosses), castle buildings, gacha rates/pity, combat formulas, economy math, persistence. Update this whenever balance changes. |
| [balancing.md](balancing.md) | Balancing & tuning guide: the balancing philosophy, every tuning lever and the direction it pushes, how to add a new world-map level or region, the math behind the curves, and a pre-change checklist. |
| [architecture.md](architecture.md) | Technical architecture: the Angular 21 zoneless + signals stack and rationale, the `GameStore` pattern, the 250ms tick loop, data-driven content design, the save/offline-catch-up model, and build/deploy. |
| [contributing.md](contributing.md) | Hands-on working guide: prerequisites, run/build commands, repo layout, the conventions that keep the project maintainable, and content-vs-system change guidance (with which skill/doc to use). |
| [roadmap.md](roadmap.md) | What's built and what comes next, tagged by status: Phase 1 + the Gear/Relics system (done), the rest of Phase 2 (remaining castle buildings, skill trees, encyclopedia, raids), Phase 3 (async arena/backend), the Capacitor mobile wrap, and the idea parking lot. |
| [ideas-and-background.md](ideas-and-background.md) | Background & idea bank: why Idle Guild exists, the five original idle concepts and why this one won, the disciplines of game-making, and a parking lot of unbuilt spin-off ideas. |

## Claude skills

Four project-specific Claude skills live under [`.claude/skills/`](../.claude/skills/) (one
folder per skill, each with a `SKILL.md`). They are **auto-discovered** by Claude when working
inside this repository — no manual setup needed; Claude picks the right one based on the task.

| Skill | When it triggers |
| --- | --- |
| `idle-guild-content` | Adding or editing **content** (champions, world-map regions/levels, gacha rates/pity, roster entries, relic sets/stat-ranges/drop-weights) — the data-only changes that touch `src/app/game/data/` and require no logic. |
| `idle-guild-balance` | **Tuning** the economy, difficulty, and progression math — drop rates, costs, gold/XP income, power/XP curves, energy/regen, castle (Keep/building) costs, reward multipliers, re-tiering world-map levels, or when the game feels "too slow/fast/easy/hard". |
| `idle-guild-systems` | Adding or modifying **systems and UI** within the zoneless-Angular-signals architecture — a new component/tab, a new resource/currency, state/persistence changes, tick-loop changes, or refactoring `GameStore`. |
| `idle-guild-design` | Game-**design** decisions made **before** writing code — designing a feature/system, deciding what to build next, working out how something should work, or planning the gear/augment/awakening/raid/arena systems against the pillars. |

> Rough rule of thumb: `idle-guild-design` decides *what* to build, then `idle-guild-content`
> (data), `idle-guild-balance` (numbers), or `idle-guild-systems` (logic/UI) does the building.

## Keeping docs up to date

- **The code is the source of truth for behavior; the docs follow it.** When a doc and the
  code disagree, **the code wins** — fix the doc as part of the change.
- **The source of truth for balance values is [systems-reference.md](systems-reference.md)
  plus the `data/` files** (`src/app/game/data/champions.data.ts`, `world.data.ts`,
  `buildings.data.ts`, `gacha.data.ts`, `relics.data.ts`) and the economy
  constants/formulas in `combat.ts`, `gear.ts`, and `game-store.ts`. When you tune a value,
  edit the code/data file first, then mirror the change in `systems-reference.md` so the two
  stay in sync. (Relics themselves are *generated* random drops, not hand-authored content — but
  their stat ranges, sets, slots, and drop weights are data in `relics.data.ts`.)
- **Update statuses as work ships.** When a roadmap feature lands, move it to Done in
  [roadmap.md](roadmap.md) and document its formulas/values in
  [systems-reference.md](systems-reference.md).
- **Don't duplicate numbers across docs.** Conceptual docs (vision, game-design, roadmap)
  should link to `systems-reference.md` for exact values rather than restating them, so there
  is only one place to update.

## Growing this folder

The layout is intentionally flat and meant to **grow**. Add new docs as siblings here and link
them from the table above. If the repository ever hosts **more than one game**, this structure
can split into per-game subfolders (e.g. `docs/idle-guild/`, `docs/<next-game>/`) with a
top-level index that points into each — keep links relative so a move stays cheap.
