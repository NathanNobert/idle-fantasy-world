# Roadmap

This document is the single source of truth for **what Idle Guild is**, **what's been built**, and **what comes next**. It's written for the solo owner returning after a break (and any future collaborator): every system is tagged with a status, unbuilt work is clearly labelled, and each forward-looking section is a design sketch — intent and shape, not a commitment to exact numbers.

> Idle Guild is a browser-based, art-light idle gacha RPG (Summoners-War-meets-Idle-Planet-Miner). The fun is **optimization and collection**, not reflexes. Combat is fully automatic; the player summons champions, builds parties, sends them on idle expeditions, and reinvests the rewards.

Sibling docs (all live in this `docs/` folder):
- [Systems Reference](systems-reference.md) — the authoritative formulas, economy numbers, and data-file layout.
- [Architecture](architecture.md) — Angular zoneless + signals design, `GameStore`, the tick loop, and persistence.
- [Contributing](contributing.md) — how to add champions/regions/buildings/gacha entries as pure data (and the matching `idle-guild-content` skill).

---

## Status Legend

| Status | Meaning |
| --- | --- |
| ✅ **Done** | Built, wired into the game loop, and verified working. |
| 🔜 **Next** | The committed next milestone. Designed in sketch form here; not yet built. |
| 📋 **Planned** | On the roadmap, after "Next". Direction is agreed; details deliberately loose. |
| 💡 **Idea** | Parking lot. Captured so it isn't forgotten. No commitment, may never ship. |

A status word in a heading applies to that whole section unless a sub-item overrides it.

---

## Design Pillars

These are the load-bearing constraints. When a future feature conflicts with a pillar, the pillar wins.

- **Optimization over reflexes.** Depth comes from team-building, gear tuning, and number-go-up — never from twitch input. Combat stays automatic: the player never inputs actions. A combat is simulated deterministically and can be *watched* in a replay viewer, but the outcome is decided by the build, not by reflexes.
- **Respect the player's time.** Idle by design: expeditions run on real-time timers, offline progress is honoured (runs store an absolute `endTime`; energy regen is computed from a saved timestamp). There is always a reason to come back, never an obligation to babysit.
- **Content is data, not code.** Champions, regions/levels, buildings, and gacha tables are plain TypeScript objects under `src/app/game/data/`. Adding content must never require touching game logic.
- **No art required.** Emoji placeholders and a UI/numbers-driven presentation are a deliberate fit for a solo dev with no art pipeline. Visual polish comes from layout and typography, not illustration.
- **Single-player and fair.** No predatory monetization, no FOMO pressure. Gacha exists for the collection dopamine, not to extract money.

---

## Phase 1 — Core Loop ✅ Done

The full optimization loop is shipped and verified. This is the foundation everything else extends.

**The loop:** Summon → Assemble a party → Pick a map level → Idle timer resolves → Spend rewards on castle upgrades → Take on harder content → repeat.

### Shipped features

| Feature | What it does |
| --- | --- |
| **Gacha / summoning** | Spend Mystic Scrolls (1 per pull, x1 and x10) to roll champions. Rarity rates 3★/4★/5★, a pity counter that forces a 5★, and dupe handling so no pull is wasted (dupes now grant shards — see Phase 1.5). |
| **Roster & parties** | Own a collection of champions and assemble a party (3 at first). (Dupe handling later moved to one-instance-per-champion + shards — see Phase 1.5; party size later became Barracks-driven, 3→5 — see Phase 1.6.) |
| **Expeditions (dungeons)** | Pick a dungeon, pay its energy cost, run a real-time idle timer, then auto-resolve. Three dungeons of escalating difficulty. (Flat dungeons were later replaced by the **world map** — regions of ordered levels ending in bosses; see Phase 1.6.) |
| **Combat math** | Pure, deterministic functions: champion power, elemental matchup multipliers, team power, and a success-chance curve vs. the dungeon's power requirement. (The success roll was later superseded by the turn-based simulation — see Phase 1.5 — and "power requirement" became a UI-only `recommendedPower`.) |
| **Economy** | Gold, scrolls, and energy (cap + regen). Run rewards scale by a global reward multiplier. |
| **Guild Hall upgrades** | Spend gold to raise guild level — more energy cap, faster regen, higher reward multiplier — to afford harder dungeons. (The single guild level was later absorbed into the **Castle's Keep**, joined by three more buildings; see Phase 1.6.) |
| **Auto-leveling** | Champions gain XP from expeditions and level up automatically. No manual stat allocation. (The flat `MAX_LEVEL` was later rescaled to 60 with per-star level caps; see Phase 1.6.) |
| **Save + offline progress** | `localStorage` save (`idle-guild-save-v1`), autosave every 3s and on tab hide. Offline gains computed on load from saved timestamps. (Save schema is now v4 with a migration ladder; see Phase 1.6.) |
| **Polished UI** | Standalone Angular components (resource bar, dungeons, roster, gacha, champion cards), a tabbed shell, and an activity log, on a dark "guild hall" theme. (Tabs are now Castle / Expeditions / Champions / Summon / Dev; see Phase 1.6.) |

> The authoritative formulas and economy constants for all of the above live in the [Systems Reference](systems-reference.md). Don't duplicate numbers here — link to them.

**One known content lever:** map-level durations are intentionally short (tens of seconds, up to 90s for the deepest boss) for playtesting. For a real idle cadence they should grow toward minutes/hours. See [Systems Reference](systems-reference.md).

---

## Phase 1.5 — Combat & Collection Depth ✅ Done

Built on top of the core loop: combat became something you can *watch* and reason about, and champion acquisition gained a long-term progression spine. Everything below is shipped, wired into the game loop, and verified.

### Shipped features

| Feature | What it does |
| --- | --- |
| **Turn-based combat simulation** | Combat resolves as a deterministic turn-by-turn simulation with **abilities** (a passive plus 3 active abilities per champion) and **enemies that hit back**, replacing the single success-chance roll for combat encounters. |
| **Multi-wave encounters** | Encounters can chain multiple waves of enemies within a single run, raising the bar from "powerful enough" to "built to survive the whole fight." |
| **Combat replay viewer** | A watchable, step-through replay of a simulated combat. Past runs can be re-watched from **Recent Results**, so a player can review exactly how a fight played out. |
| **Shards + Ascension acquisition** | One champion instance per champion (no more dupe instances); **duplicate pulls grant shards**, and shards are spent to **ascend** a champion for extra stars and a stat bump. This is the dupe-purpose progression sink. |
| **Champion detail / ascension modal** | A per-champion detail view where the player inspects stats and abilities and performs ascension. |
| **8-named-champion cast** | The roster is a curated set of 8 named champions (each with its own abilities). |
| **Tailwind migration** | The UI styling layer migrated to Tailwind. |
| **Dev tab** | An in-app developer tab for testing and tuning during development. |

> Authoritative formulas, ability data shapes, the shard/ascension economy, and the combat-simulation model belong in the [Systems Reference](systems-reference.md) — link, don't duplicate.

---

## Phase 1.6 — Progression, Castle & World Map ✅ Done

Built **together** (the owner chose to ship A + B + C as one slice): a progression rescale, a proper home base, and a navigable world map. This reshapes the long-game pacing the earlier phases only sketched. Everything below is shipped, wired into the game loop, and verified.

### A — Progression rescale ✅ Done

| Feature | What it does |
| --- | --- |
| **Per-star level caps** | A champion's max level is gated by its star tier — 3★→30, 4★→40, 5★→50, 6★→60 (`MAX_LEVEL = 60`). XP past the current cap is held until the champion ascends. |
| **Ascend-at-cap** | A champion can only ascend once it is **at** its current level cap (`canAscend` checks both the cap and the shard cost). Stars become an earned step, not a shortcut past the climb. |
| **Steeper XP curve** | The level-up cost curve was steepened so reaching a 60-cap champion is a genuine long-term grind. |

### B — The Castle (home base) ✅ Done

The single "guild level" became a **Castle** of four independently upgraded, gold-only buildings, each existing from level 1.

| Building | What leveling it does |
| --- | --- |
| **The Keep 🏰** | The **master gate**: absorbs the old guild-level role (energy cap, regen, reward multiplier) **and** paces everything — no other building may exceed the Keep's level, and world-map regions unlock at Keep thresholds. |
| **Barracks ⚔️** | Raises **party size** (3 → up to 5) and the number of **concurrent expeditions** (up to 5). |
| **Combat Spires 🗼** | A permanent **account-wide** boost to every champion's ATK/DEF/HP/SPD. |
| **Vault 🪙** | **Passive gold** over time, with offline catch-up. |

### C — World map with boss areas ✅ Done

| Feature | What it does |
| --- | --- |
| **Regions & levels** | Flat dungeons became a **world map** of regions, each an ordered run of levels. Three regions ship: Verdant Reaches (wood), Drowned Coast (water), Emberforge (fire) — each three normal levels plus a **boss**. |
| **Boss-gated progression** | A level unlocks once its region's Keep gate is met **and** the previous level (in global order) is cleared; clearing a region's boss opens the next region. First clears grant a one-time scroll bonus. |
| **Concurrent expeditions** | Multiple runs can be in flight at once, limited by the Barracks. |
| **Save v4 + migration** | `SAVE_VERSION` bumped to 4; the save swaps `guildLevel` for a `buildings` record and adds `clearedLevels`. Older saves migrate — currencies, roster, and shards carry over, the Keep is seeded from the old guild level, and world progress + in-flight runs reset. |

> Authoritative formulas (level caps, building cost/effect math, region/level tables) and the v4 save shape belong in the [Systems Reference](systems-reference.md) and [Architecture](architecture.md) — link, don't duplicate.

---

## Phase 1.7 — Gear / Relics ✅ Done

The headline optimization system and the **intended endgame farm** — shipped, wired into the game loop, and verified. Relics turn a flat roster into a deep optimization sandbox: the "spend an hour re-rolling sub-stats" loop that defines the genre. It's a Summoners-War-rune-style but **unique** system, built as a full vertical slice (six slots, sets, rolling, salvage/reroll, resonance, drops, and its own resources).

### Shipped features

| Feature | What it does |
| --- | --- |
| **Six relic slots** | Each champion equips up to **6 relics** (Weapon / Gauntlet / Helm / Chestplate / Boots / Banner). Odd slots roll a fixed flat main stat; even slots roll a %/crit/SPD main. Equip is tracked **on the relic** (`equippedTo`) — a champion's loadout is derived, not stored. |
| **Rarity + rolled substats** | Every relic has a rarity (1–5) and up to **4 substats rolled from value ranges**. Rarity sets how many substats it starts with; leveling adds/upgrades them. Substat variance is the core chase. |
| **Upgrade (enhance)** | Relics level **0 → 15** with gold + **Cores**; every +3 rolls a new substat (until 4) or pumps an existing one. |
| **Salvage → reroll** | Unwanted relics **salvage** into **Essence**; Essence **rerolls** a single substat, so even bad drops feed the loop. |
| **Relic sets** | Sets stack by `floor(matching / pieces)` — 2-piece (Fury/Bulwark/Vigor/Tempest/Precision/Savagery) and 4-piece (Ruin/Bloodthirst/Bastion) bonuses, including **lifesteal** (Bloodthirst) and crit sets. |
| **Elemental resonance** | The unique twist: equipping relics whose element matches the champion's element grants a tiered all-stat % bonus (plus crit at the top tier), reusing the existing five-element system. |
| **Crit + lifesteal in combat** | The simulator gained per-unit crit chance/damage and lifesteal; a champion's relics (crit substats, crit sets, resonance, Bloodthirst) flow straight into the deterministic fight. |
| **Drops** | Wins drop relics (element = region's element): bosses guarantee 1 + a 50% second (high-rarity weights), normal levels 35% for 1 (low-rarity weights). |
| **Two new resources** | **Cores** (level relics) and **Essence** (reroll substats) — the first currencies beyond gold/scrolls/energy/shards. Shown in the resource bar. |
| **Relics tab + equip picker** | A Relics inventory tab (browse/filter, upgrade, salvage, reroll) plus an equip-picker overlay opened from a champion's gear slot. |
| **Save v5** | `SAVE_VERSION` bumped to 5; the save gained `relics`, `cores`, `essence`. Additive and default-safe — older saves migrate with no wipe (empty vault, zero Cores/Essence). |

> Authoritative relic formulas (stat ranges, set bonuses, resonance tiers, upgrade/salvage/reroll/drop math) and the v5 save shape belong in the [Systems Reference](systems-reference.md) and [Architecture](architecture.md) — link, don't duplicate.

**Still deferred (relic features not in v1):** two set archetypes that need new combat mechanics — **extra-turn (Frenzy)** and **counterattack (Vengeance)** — are intentionally held back until the simulator gains those hooks.

---

## Phase 2 — Optimization Depth 🔜 Next

Phase 2 is where Idle Guild earns its genre. Phase 1 gives you champions and teams; Phase 1.6 gave you a castle and a world to climb; **Phase 1.7 shipped the headline Gear/Relics system**. The rest of Phase 2 keeps deepening the optimization sandbox. Everything below is a **design sketch** — intent and shape, not final numbers or committed APIs.

> **Build order note:** the **GEAR system (Relics)** shipped first as the intended endgame farm (see Phase 1.7). Next, in order: the **remaining castle buildings** (the natural home for relic crafting/upgrading), then per-champion **skill trees**, then the in-game **encyclopedia**, then **Raids**. One headline system at a time, each a vertical slice first (see [Scope & Risk](#scope--risk-finishing-discipline)).

### Remaining Castle Buildings 🔜 Next

**Why:** Phase 1.6 shipped the four foundational buildings (Keep, Barracks, Spires, Vault), and Phase 1.7 shipped relics with their Cores/Essence economy. Several more buildings are planned to give gold (and the relic economy) more sinks and the castle more identity — and to give the relic upgrade/salvage/reroll loop a dedicated home in the UI.

**Design sketch (Planned / Future, not built):**

- **Training Ring** — a combat sandbox for testing parties against chosen encounters without spending energy.
- **Blacksmith / Armory / Enchanter's Table** — the relic-economy buildings (crafting, storage, and substat work — exact split TBD), the natural home for the **already-shipped** upgrade (Cores) / salvage (Essence) / reroll (Essence) loop, plus any future relic crafting.
- **Trader's Post** — a resource-exchange building (e.g. converting between gold, Cores, and Essence).
- **Data, not code.** New buildings are new entries in `buildings.data.ts` with their effect math beside them, exactly like the existing four. The Keep stays the master cap.

> **Extension point:** when these land, document each building's effect math in the [Systems Reference](systems-reference.md).

### Per-champion Skill Trees 📋 Planned

**Why:** Now that champions have abilities and an ascension spine, skill trees are a further strategy layer — they let the player shape *how* a champion fights without new art or new content, deepening the optimization loop that the combat simulation already rewards. Follows gear and the gear buildings.

**Design sketch (Planned / Future, not built):**

- **Per-champion trees.** Each champion has its own tree of unlockable nodes, so investment is champion-specific (pairs naturally with the shards/ascension model that already makes specific champions worth investing in).
- **Node types.** Nodes tune combat-relevant levers — e.g. **crit**, **ability damage**, **cooldown** reduction, and **loot** bonuses — turning the ability/combat system into something the player actively builds toward.
- **Data, not code.** Tree definitions and node effects live in new data files under `src/app/game/data/`, mirroring how champions/regions are authored today. Combat math reads node effects rather than branching on them.

> **Extension point:** when this lands, document the node catalogue and effect math in the [Systems Reference](systems-reference.md) and the authoring steps in [Contributing](contributing.md).

### In-game Encyclopedia / Great Library 📋 Planned

**Why:** As champions, abilities, regions, and gear pile up, the player needs an in-game reference — a "Great Library" that documents the cast, enemies, elements, and systems without leaving the game.

**Design sketch (Planned / Future, not built):**

- A browsable, read-only reference assembled from the existing data files (champions, enemies, regions) plus the new gear data — no new game logic, just a view over content that already exists.

### Champion Shards / Ascension ✅ Done

**Why:** A progression sink for *specific* champions you've invested in — distinct from leveling (which is automatic) and gear (which is swappable).

**Shipped (see Phase 1.5, refined in Phase 1.6):**

- One instance per champion. **Duplicate pulls grant shards** instead of new instances, giving dupes a clear purpose beyond a refund.
- **Ascension** spends shards to raise a champion's star tier and stats, permanently upgrading it beyond its base ceiling.
- **Gated at the level cap (Phase 1.6):** a champion must be at its current per-star level cap before it can ascend, and each star raises that cap by ten levels.
- Ascension is performed in the per-champion detail modal.

> **Extension point:** ascension costs and per-tier effects live as data; document the exact tables and stat math in the [Systems Reference](systems-reference.md).

### Multi-stage Raids 📋 Planned

**Why:** Expeditions are single-resolve. Raids add longer, structured encounters — the natural home for gear farming and for content that demands a *built* roster, not just a powerful one.

**Design sketch (Planned / Future, not built):**

- **Multiple stages** resolved in sequence (or over a longer idle timer), with bigger/rarer rewards (a major gear faucet).
- May reward or require deeper team composition than the current Barracks-set party size single-team model — TBD whether raids reuse parties or introduce a wider format.
- Reuses the existing pure combat math and data-driven world-map pattern wherever possible; a raid is conceptually "a region/level with stages and a richer loot table."

> **Extension point:** raids should extend the region/level data shape rather than fork it. Add raid entries alongside the world map in data files.

---

## Phase 3 — Competitive & Social 📋 Planned

The first features that **cannot be purely client-side**. Up to here, everything runs in the browser with no backend. Phase 3 changes that — call this out loudly, because it's the biggest architectural shift in the project.

### Async Arena / Leaderboards 📋 Planned

**Why:** Give the optimization a competitive outlet. Async (you fight a snapshot of another player's defense team; nobody has to be online) keeps it idle-friendly and avoids real-time matchmaking.

**Design sketch (Planned / Future, not built):**

- Players set a **defense team**; the server runs deterministic auto-combat between attacker and a stored defense snapshot.
- A **leaderboard** ranks players. This is the first feature that needs shared, server-held state.

### Backend implications ⚠️ (first non-client-side feature)

Everything before Phase 3 trusts the client because it's single-player and offline. Arena breaks that assumption. Plan for:

- **Authentication / accounts.** Players need a stable identity to own a leaderboard slot and a defense team. Today there are no accounts — saves are anonymous `localStorage`.
- **Server-authoritative state.** Anything that affects another player (ranking, defense rosters, rewards) must live on the server. The client can no longer be the source of truth for competitive data.
- **Anti-cheat.** A purely client-side game is trivially editable (it's `localStorage` + JS). For Arena, the server must validate or re-simulate outcomes; never trust client-reported results. This is a fundamental mindset shift from Phase 1/2, where cheating only hurts the cheater.

> **Migration note:** the existing local save model stays for single-player progression. Phase 3 likely means a hybrid — local save for PvE, server account for competitive features. Document the boundary clearly when designing it.

---

## Mobile — Capacitor Wrap 📋 Planned

**Why:** The game is built browser-first specifically so the web build can wrap unchanged.

**Design sketch (Planned / Future, not built):**

- **Capacitor wrap.** Package the existing web build as a native app with no logic changes. Because the game is 100% client-side and stores everything in `localStorage`, this should be a packaging exercise, not a rewrite.
- **Push notifications.** "Expedition complete" pushes so players know when to return — a natural fit for the idle loop and the "always a reason to come back" pillar. Requires platform notification setup (and, if scheduled server-side, ties into any Phase 3 backend).

> **Sequencing:** the wrap can happen any time after Phase 1 since the web build is self-contained. Push notifications are more valuable once content/cadence justify them.

---

## Backlog / Idea Parking Lot 💡 Idea

Captured so they aren't lost. None are committed; most need a pillar check before promotion. **Add new ideas below.**

| Idea | Sketch | Notes |
| --- | --- | --- |
| **Daily quests** | Rotating objectives ("run 5 expeditions", "summon 3 champions") for bonus rewards. | Classic retention hook; fits "reason to come back." Must stay optional, never a chore. |
| **Limited-time events** | Themed dungeons/banners for a window, with event currency. | Watch the pillar: no FOMO pressure. Single-player-fair means events should feel like bonuses, not pressure. |
| **Rate-up banners** | Gacha banners that boost specific champions' pull rates. | Natural once the roster grows past the current 8-champion cast. Pairs with new champion drops. |
| **Prestige / reset** | A late-game soft reset that trades progress for a permanent multiplier. | The one feature that could make numbers explode — this is the trigger to swap in `break_infinity.js` (see `src/app/game/format.ts`). Don't add prestige and big-number math separately. |
| **Champion fusion / merge** | Combine dupes into something better. | Largely superseded by the shipped Shards/Ascension model, which already gives dupes a purpose. Only revisit if it adds something ascension doesn't. |
| **Auto-repeat expeditions** | Re-queue the same map level automatically while energy lasts. | Strong idle-QoL. Cheap to add, high comfort payoff. |
| **More regions / champions** | Pure content growth. | Already supported by the data-driven design — add entries to the data files, no logic changes. |
| **Achievements / collection log** | Track milestones and roster completion. | Feeds the "collection" half of the core fantasy. |

---

## Scope & Risk: Finishing Discipline

A solo project dies by widening, not by depth. The rules that keep Idle Guild shippable:

- **Build vertical slices, prove fun before widening.** For each Phase 2 system, build the thinnest end-to-end version first and actually play it before widening. (The Gear/Relics slice in Phase 1.7 is the model: it shipped the full loop — slots, sets, rolling, salvage/reroll, resonance, drops — but deliberately held back the Frenzy/Vengeance sets that need new combat hooks.) A half-built system that's fun beats a fully-specced one that isn't.
- **One headline system at a time.** Gear/Relics (✅ Phase 1.7) → remaining castle buildings → skill trees → encyclopedia → Raids (Phase 1.6's progression/castle/world map and Shards/Ascension already shipped). Don't interleave; half-finished parallel systems are how scope creep wins.
- **Respect the pillars as a filter.** Before promoting any 💡 Idea to 📋 Planned, check it against the [Design Pillars](#design-pillars). If it adds reflex pressure, demands art, or introduces monetization pressure, it's probably out.
- **Defer the backend as long as possible.** Phase 3 is deliberately last. Everything that can be client-side should stay client-side — it's simpler, cheaper, and keeps the project fully under one developer's control. Don't reach for a server until Arena genuinely forces it.
- **Keep content as data.** Every time a feature tempts you to branch in code where a data entry would do, stop. The data-not-code pillar is what lets one person keep adding content forever.

---

> **Maintaining this doc:** update a feature's status the moment it ships (move from 🔜/📋 to ✅ and link its formulas into the [Systems Reference](systems-reference.md)). Promote 💡 Ideas to 📋 Planned only after a pillar check. Keep design sketches honest — if it isn't built, it stays labelled Planned/Future.
