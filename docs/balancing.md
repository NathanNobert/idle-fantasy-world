# Balancing & Tuning Guide

How to change Idle Guild's numbers without breaking the game. This document explains the balancing philosophy, every tuning lever and the direction it pushes difficulty and pacing, how to slot in a new world-map level or region, the math behind the progression curves, and a pre-change checklist. For the authoritative description of *what each system does* (signals, tick loop, save format, formulas, the combat simulator, castle buildings, world map), see the [Systems Reference](systems-reference.md).

> **Combat is a deterministic, turn-based simulation, not a dice roll.** A fight is run by `src/app/game/combat-sim.ts`: the party and the level's enemy waves take real turns (ATB speed gauges, abilities on cooldown, crits, DoTs, buffs/debuffs, element advantage, DEF mitigation), seeded so the same inputs always produce the same fight. There is **no single "success chance" number to tune** any more. You balance a fight by tuning the things the simulator *consumes* — stats, abilities, elements, and encounter composition (see "How to balance a fight" below). `recommendedPower` is only a UI estimate; it does not decide the outcome.

> **Progression now runs through the castle and the world map.** The single "guild level" is gone: energy, regen, and the reward multiplier derive from **the Keep** building, and the Keep also gates the other three buildings (Barracks, Combat Spires, Vault) and unlocks **world-map regions** at level thresholds. Flat dungeons were replaced by ordered **regions of levels** ending in bosses. See *Castle buildings* and *World-map levels* below.

> **All current values are a starting point — tune freely.** Nothing below is sacred. The formulas and constants were chosen to make the loop *visible during playtesting*, not to be a finished economy. Change them, play, observe, repeat.

---

## Philosophy

Idle Guild is a single-player, no-backend, no-monetization game. That frees us from the constraints most gacha economies are built around (whaling, daily-active-user pressure, FOMO timers). Balance here serves **the player's enjoyment of optimization**, nothing else. Keep these pillars in mind whenever you touch a number.

### Meaningful choices over forced grind
The fun is deciding *which* champions to summon, *who* to put in a party, and *which* level to risk. A change is good if it makes those decisions more interesting and bad if it makes one option strictly dominant or makes the "right" answer obvious. Elemental matchups (1.4× / 0.7× / 1.0×) exist precisely to create these decisions — a weaker on-element team can beat a stronger off-element one in the simulation. Abilities and passives add a second axis: a healer, a shielder, a debuffer, or an AoE nuker can swing a fight that raw power says you should lose. Preserve both tensions.

### Smooth progression curves, no walls
The player should almost always have a *next* affordable goal: a level they can newly attempt, a building (especially the Keep) they can nearly afford, a pity counter ticking toward a guaranteed 5★. A "grind wall" is when the next step costs (in time or resources) far more than the previous one without a matching jump in reward. Watch the *ratios* between tiers, not the absolute numbers.

### Respect idle pacing and the player's time
This is an idle game. Progress should continue while the player is away (offline energy regen + absolute `endTime` on runs), and active play should be optimization, not babysitting. Short level durations are fine for testing; for a shipped idle cadence they should climb toward minutes and hours so a session is "set up several runs, come back later." Tuning that forces constant check-ins fights the genre.

### No predatory pressure
There is no real money, no energy-refill purchase, no limited-time banner. Energy is a soft pacing tool, not a paywall. Pity guarantees a 5★ so summoning never feels hopeless. Dupes refund resources so a pull is never fully wasted. If a change would feel manipulative in a free-to-play game, it has no place here.

### Number-go-up should *feel* earned
Multiplicative growth (champion stats, the Keep's reward multiplier, ascension, the Combat Spires buff) makes later numbers large and satisfying. That is intentional — but it means small percentage changes compound hard. Treat growth-rate and multiplier knobs as high-sensitivity.

---

## The Tuning Levers

Each lever below lists **what it controls**, **which way to push it**, and **where it lives**. "Push up" / "push down" describe the *direction*, not a recommendation.

### Quick reference

| Lever | File | Constant / field | Pushing it **up** … |
| --- | --- | --- | --- |
| Gacha drop rates | `gacha.data.ts` | `GACHA_TABLE` weights | More high-rarity champions, faster power growth |
| Pity threshold | `gacha.data.ts` | `PITY_THRESHOLD` | Longer dry streaks before a guaranteed 5★ |
| Scroll cost per pull | `gacha.data.ts` | `SCROLL_COST_PER_PULL` | Fewer pulls per scroll income |
| Dupe shards | `gacha.data.ts` | `DUPE_SHARDS` (12) | Dupes ascend faster; stars come quicker |
| Gold per level | `world.data.ts` | `rewards.gold[min,max]` | Faster castle upgrades |
| Champion XP per level | `world.data.ts` | `rewards.champXp` | Faster auto-leveling → faster power |
| Scroll drops | `world.data.ts` | `rewards.scrollChance`, `scrollBonus` | More pulls from expeditions |
| First-clear scrolls | `world.data.ts` | `firstClearScrolls` | Bigger one-time reward for opening a level |
| Level duration | `world.data.ts` | `durationMs` | Slower per-run cadence (more idle) |
| Energy cost | `world.data.ts` | `energyCost` | Fewer runs per energy bar |
| Encounter composition | `world.data.ts` | `encounter` (waves × enemies) | More/tankier enemies → harder fight |
| Enemy level | `world.data.ts` | `encounter[].enemies[].level` | Scales enemy stats up (see scaling) |
| Region gate | `world.data.ts` | `requiredKeepLevel` | Pushes a region later behind Keep progress |
| Recommended power (UI only) | `world.data.ts` | `recommendedPower` | Higher displayed hint — **does not change the fight** |
| Enemy base stats & boss HP | `enemies.data.ts` | `base.{hp,atk,def,spd}` | Tougher enemies; bosses are the high-HP entries |
| Enemy abilities | `enemies.data.ts` | `abilities[].power` / `cooldown` | Enemies hit harder / more often |
| Champion base stats | `champions.data.ts` | `base.{hp,atk,def,spd}` | Higher starting power |
| Champion growth | `champions.data.ts` | `growth` | Steeper per-level power gain |
| Champion abilities | `champions.data.ts` | `abilities[].power` / `cooldown` / `effects` | Stronger / more frequent skills & ults |
| Element multipliers | `combat.ts` | `elementMultiplier` (1.4 / 0.7 / 1.0) | Matchup matters more |
| Crit | `combat.ts` | `BASE_CRIT_CHANCE` (0.15), `CRIT_DAMAGE` (1.6) | More / bigger crit spikes |
| DEF mitigation curve | `combat.ts` | `DEF_K` (600) | DEF matters **less** (raise) / more (lower) |
| Power formula weights | `combat.ts` | `championPower` coefficients | Reweights the at-a-glance power estimate |
| Success-chance preview | `game-store.ts` | `previewRun` / `PREVIEW_SAMPLES` (31) | Empirical win rate from 31 real sim runs — same engine as the fight |
| Damage variance | `combat-sim.ts` | `0.9 + rng()*0.2` (±10%) | Wider per-hit swing |
| XP curve | `combat.ts` | `xpToNext` (`50 * level^1.8`) | (see below — shape) |
| Max level & per-star cap | `combat.ts` | `MAX_LEVEL` (60), `levelCapForStars` (stars×10) | Higher ceiling; caps gate leveling per star |
| Party size | `combat.ts` | `PARTY_SIZE` (3 default; Barracks raises it) | Bigger teams |
| Ascension stars | `combat.ts` | `MAX_STARS` (6), `ascensionMultiplier` (+12%/star), `ascensionCost` | Higher star ceiling / stronger per star / cheaper |
| Building costs & effects | `buildings.data.ts` | `baseCost`, `costGrowth`, `maxLevel`, effect fns | Pace the whole castle (Keep, Barracks, Spires, Vault) |
| Enemy level scaling | `game-store.ts` | `ENEMY_GROWTH` (0.075) | Each enemy level adds more stats — faster than champion growth (the global difficulty knob) |
| Keep upgrade cost | `buildings.data.ts` | Keep `baseCost` 200 / `costGrowth` 1.85 | Slower meta progression (gates regions & buildings) |
| Keep reward multiplier | `buildings.data.ts` | `keepRewardMult` (`1 + (keep-1)*0.08`) | All gold/xp scale up faster |
| Energy cap & regen | `buildings.data.ts` | `keepEnergyCap`, `keepRegenPerSec` | More runs available, faster |
| Party / concurrent runs | `buildings.data.ts` | `partySizeFor`, `concurrentRunsFor` | Bigger teams / more simultaneous expeditions |
| Account-wide stat buff | `buildings.data.ts` | `spiresStatMult` (`1 + 0.02*level`) | Every champion hits harder/tankier |
| Passive gold income | `buildings.data.ts` | `vaultGoldPerSec` (`0.5*level`) | Idle gold faucet |
| Loss reward fraction | `game-store.ts` | `0.3` gold & champXp on loss | Losing stings less |
| Starting resources | `game-store.ts` | `STARTING_SCROLLS`, `newGame()` | Stronger / weaker opening |
| Relic main/sub stat values | `relics.data.ts` | `STAT_META` (`mainBase`/`mainMax`/`sub`) | Bigger gear stat budget |
| Relic rarity scaling | `relics.data.ts` | `rarityFactor` (`0.5 + 0.1×rarity`) | High-rarity relics worth more |
| Substat count by rarity | `relics.data.ts` | `startingSubCount` (`clamp(rarity−1,0,4)`) | More substats sooner |
| Relic set bonuses | `relics.data.ts` | `RELIC_SETS[].bonus` | Sets hit harder |
| Elemental Resonance | `gear.ts` | `resonanceBonus` (tiers 4/9/15% + 6% CR) | On-element gear matters more |
| Relic upgrade cost | `relics.data.ts` | `relicUpgradeCost` (gold + cores) | Slower relic leveling |
| Relic salvage / reroll | `relics.data.ts` | `salvageEssence`, `rerollCost` | Essence faucet / reroll price |
| Relic drop generosity | `relics.data.ts` + `game-store.ts` | rarity weights + drop chances + cores | More / better gear from runs |

All paths are under `src/app/game/`. Data files live in `src/app/game/data/`.

### Gacha drop rates — `src/app/game/data/gacha.data.ts`

```ts
export const GACHA_TABLE: RarityOdds[] = [
  { rarity: 3, weight: 0.75 },
  { rarity: 4, weight: 0.2 },
  { rarity: 5, weight: 0.05 },
];
```

`weight` is the raw probability for that rarity; **the weights must sum to 1**. Raising the 4★/5★ weights gives the player a stronger roster faster, which lets them clear higher levels sooner — it accelerates the *whole* economy, not just the collection. Lowering them makes the chase longer and pity more relevant. The roller (`rollRarity` in `game-store.ts`) walks the table top-to-bottom, so order does not matter as long as the weights are correct.

> **Extension point:** if you add rarities or pity tiers, keep the sum at exactly 1 — a sum below 1 silently falls through to the `return 3` default in `rollRarity`.

### Pity — `src/app/game/data/gacha.data.ts`

```ts
export const PITY_THRESHOLD = 30;
```

A counter increments every pull and resets on any 5★. The pull that *would be* the `PITY_THRESHOLD`-th without a 5★ is forced to 5★. Raising it lengthens worst-case dry streaks (more grind, more anticipation); lowering it makes 5★s feel cheaper and floods the roster faster. The UI shows `pityRemaining` (`PITY_THRESHOLD - pityCounter`), so this number is player-visible — changing it changes a number on screen.

### Scroll cost & dupe shards — `src/app/game/data/gacha.data.ts`

```ts
export const SCROLL_COST_PER_PULL = 1;
export const DUPE_SHARDS = 12;
```

Scrolls are the gacha currency; they come from starting stock and dungeon drops. Raising `SCROLL_COST_PER_PULL` makes every pull more expensive relative to scroll income — a strong brake on collection speed. Note the x1 and x10 buttons both charge per-pull, so cost scales linearly.

A duplicate champion now grants **`DUPE_SHARDS` (12) ascension shards** for that champion instead of a throwaway second copy. Shards feed the ascension/star system (see *Ascension & shard pacing* below): so a dupe is never wasted — it is progress toward a star-up. Pushing `DUPE_SHARDS` up makes ascension faster relative to pulls (dupes become more valuable, the chase shifts from breadth toward depth); pushing it down makes stars a longer grind. This shard count and the `ascensionCost(stars)` curve in `combat.ts` are two halves of one knob — tune them together (see below).

### World-map levels: rewards, cost & gating — `src/app/game/data/world.data.ts`

The flat `dungeons.data.ts` is gone. The world is now `REGIONS`, each an ordered run of `MapLevel`s; the last level of a region `isBoss` and gates the next region. Each level is one object. Current values (boss levels marked ★):

| Region (Keep req.) | Level | recommendedPower | durationMs | energyCost | gold | champXp | scrollChance | scrollBonus | firstClear | encounter (waves) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Verdant Reaches (1) | vr-1 | 600 | 15 000 | 5 | 40–80 | 140 | 0.10 | 0 | 1 | 2× grunt |
| | vr-2 | 1100 | 22 000 | 7 | 70–120 | 260 | 0.15 | 0 | 1 | grunt+archer → 2× grunt |
| | vr-3 | 1900 | 30 000 | 9 | 110–180 | 420 | 0.20 | 0 | 1 | 2× archer + grunt |
| | vr-boss ★ | 3200 | 45 000 | 14 | 280–460 | 800 | 0.50 | 1 | 5 | archer+2× grunt → brute+archer |
| Drowned Coast (3) | dc-1 | 6000 | 25 000 | 8 | 170–260 | 750 | 0.15 | 0 | 2 | 2× drowned |
| | dc-2 | 8000 | 32 000 | 11 | 230–350 | 1050 | 0.20 | 0 | 2 | drowned+naiad → 2× drowned |
| | dc-3 | 10500 | 40 000 | 13 | 310–470 | 1450 | 0.25 | 0 | 2 | 2× naiad + drowned |
| | dc-boss ★ | 14000 | 60 000 | 18 | 720–1120 | 2600 | 0.60 | 1 | 8 | naiad+2× drowned → tide-warden+naiad |
| Emberforge (6) | ef-1 | 18000 | 35 000 | 12 | 440–660 | 2000 | 0.20 | 0 | 3 | 2× magma-hound |
| | ef-2 | 24000 | 45 000 | 15 | 580–840 | 2700 | 0.25 | 0 | 3 | hound+mage → 2× hound |
| | ef-3 | 30000 | 55 000 | 18 | 780–1100 | 3600 | 0.30 | 1 | 3 | 2× mage + hound |
| | ef-boss ★ | 42000 | 90 000 | 24 | 1700–2500 | 6500 | 0.75 | 2 | 12 | mage+2× hound → forge-colossus+mage |

- **`requiredKeepLevel`** (per region) — the Keep building level needed before the region is visitable (1 / 3 / 6). This is how castle progression paces world access; raise it to push a region later. Within a region, levels also unlock in order (the previous level must be cleared — `clearedLevels`).
- **`gold: [min, max]`** — a uniform roll between the two, then multiplied by `rewardMultiplier` (now the **Keep** reward multiplier) and the enemy-level scaling, then floored. On a **loss** the player still gets **30%** of the rolled gold (consolation so a lost run is not a total loss). Push up for faster castle progression.
- **`champXp`** — on a **win**, granted (×`rewardMultiplier`) to **every** party member, who auto-level up to their **per-star level cap** (not straight to 60). On a **loss**, the party gets **30%** of it (consolation XP) and **no scrolls**. This is the main power-growth tap: more XP → faster auto-leveling → higher power → harder levels clear. High-leverage knob.
- **`scrollChance` / `scrollBonus`** — **only on a win**: the player gets `scrollBonus` scrolls plus one more with probability `scrollChance`. Expected scrolls per win = `scrollBonus + scrollChance`. This is the in-game faucet for more pulls; raising it ties summoning progress to expeditions.
- **`firstClearScrolls`** — a **one-time** scroll bonus the first time a level is cleared (added on top of the win scrolls). Bosses give the most (5 / 8 / 12); normal levels give 1–3. This is the reward for *opening* new content rather than farming it.
- **`durationMs`** — real-time length of the run (independent of how long the simulated fight "takes" in turns). The single biggest lever on overall pacing. Short values (the current 15–90s) are for *watching the loop work*; a shipped idle cadence wants minutes-to-hours.
- **`energyCost`** — gates how many runs the player can launch from a full energy bar. Higher cost = fewer back-to-back runs and more waiting on regen.
- **`encounter`** — the heart of difficulty now. An array of **waves**; each wave is `{ enemies: [{ defId, level }, …] }`. Waves are fought in order and **party HP carries between waves** (no heal between waves), so adding waves or front-loading tanky enemies grinds the party down before the boss. More enemies per wave = more incoming damage per turn and more targets to clear. The last enemy in the boss level's last wave is the "boss" — give it a high-HP `enemies.data.ts` entry. To raise difficulty: add a wave, add enemies, bump enemy `level`, or swap in a tankier/harder-hitting enemy def.
- **`encounter[].enemies[].level`** — scales that enemy's stats by `1 + ENEMY_GROWTH × (level − 1)` (`ENEMY_GROWTH = 0.06` in `game-store.ts`), the same shape as champion growth. Enemy levels climb through the world in widened bands (region 1 ≈ 1–10, region 2 ≈ 12–22, region 3 ≈ 22–36); raise them to make a tier harder without editing base stats. **High-leverage:** like champion growth, it compounds. Since `ENEMY_GROWTH` (0.06) equals champion growth, an enemy's `level` is roughly the champion level you need to bring.
- **`recommendedPower`** — **UI estimate only**. It is a cosmetic strength hint / "recommended" badge; it no longer feeds the success-chance preview (now the empirical sim win rate) and does **not** gate the level or change the simulated outcome. Size it to roughly match the team that should be clearing the level so the hint is honest, but the real difficulty lives in `encounter` + enemy stats/abilities.

> **Extension point:** add new `MapLevel`s to a region's `levels` array, or new `Region`s to `REGIONS` (they auto-register in `LEVELS_BY_ID` / `REGION_BY_ID` and extend the `WORLD_LEVELS` unlock spine in array order). Add levels in ascending difficulty; set each region's `requiredKeepLevel` and `element`. New enemy defs go in `enemies.data.ts`.

#### The difficulty curve: grind before the boss

The world was deliberately steepened (the game was too easy) so that progress requires *leveling a party*, not just walking through levels. The intent of the current numbers:

- **A fresh L1 starter beats `vr-1` solo but loses Brute's Stockade.** The first level is a soft tutorial; the region-1 boss is a wall. Between them you **farm the trash levels** (gold + champ XP + basic relic drops) to level a small party to ~L10–14 before clearing `vr-boss`. That farm-then-boss loop is the core pacing beat of every region.
- **Enemy level bands are widened per region** (R1 ≈ L1–10, R2 ≈ L12–22, R3 ≈ L22–36) so each region demands real leveling rather than a couple of upgrades. Because `ENEMY_GROWTH` (0.075) now **exceeds** champion growth (~6%/level), an enemy's `level` is a touch *above* the champion level you need to field — out-leveling alone won't carry you, so gear and ascension matter. Region 3 (enemies to L36) effectively requires **ascended 4★/5★ champions** — recall the per-star caps (3★→30, 4★→40, 5★→50, 6★→60), so an un-ascended 3★ (capped at L30) cannot keep up there.
- **Bosses are multi-enemy "walls"** (boss + escort in the final wave) rather than a lone high-HP sack, so they can't be cheesed 3-on-1 by focus-firing a single target — the escort splits the party's damage and adds incoming pressure.
- **Trash XP was raised ~1.7×** so this extra leveling is *paced, not punishing*: you out-grind the wall in a reasonable number of runs rather than slamming into it. The starting-scroll cut (10 → 2) is the matching opening brake — early roster depth is earned from expeditions, not handed out.

### Champion stats, growth & abilities — `src/app/game/data/champions.data.ts`

Each champion has `base: { hp, atk, def, spd }`, a per-level `growth` rate, a `passive`, and three `abilities` (a cd-0 basic attack, a skill, and an ultimate).

- **`base` stats** set L1 power and the unit's raw numbers in the simulator. The simulator uses `effectiveStats` (base × level growth × ascension), so changing base stats ripples into every fight, not a single odds number.
- **`growth`** is the multiplicative per-level gain (see *Why growth is multiplicative* below). Current values: 0.06 for 3★, 0.065 for 4★, 0.07 for 5★. Tiny on paper, large over a 60-level climb — at `growth = 0.07`, level 60 stats are `1 + 0.07*59 ≈ 5.13×` the base (a 5★ only reaches level 60 once ascended to 6★, since `levelCapForStars` caps a natural 5★ at level 50). **High-sensitivity knob:** a 0.005 change noticeably reshapes the endgame power ceiling. The rarity ordering (5★ growth > 4★ > 3★) is what makes rarer champions pull further ahead as they level — keep that ordering unless you deliberately want flatter rarity.
- **`abilities`** are a major tuning surface in the simulator era. Each effect's **`power`** is a multiple of the caster's current ATK (`damage`, `heal`, and `shield` amounts are all `curAtk × power`); **`cooldown`** is in the caster's *turns* (0 = always available; the AI casts the highest-priority ready ability: ultimate → skill → attack). Raising a skill's `power` or lowering its `cooldown` makes that champion swingier. Effects also carry DoTs (`dot`, `dotPower`, `duration`), buffs/debuffs (`stat`, `amount`, `duration`), and a `target` mode (`enemy`, `enemy-lowest`, `all-enemies`, `ally-lowest`, `all-allies`, `self`). `canCrit` decides whether crit can roll on that ability.
- **`passive`** is special-cased by `id` in `combat-sim.ts` (e.g. `cinderheart` burn-spread, `thornmail` 20% reflect, `reap` +50% vs. sub-50% HP, `overgrowth` +10%/turn ramp, `tidemend`/`dawnward` sustain). Adding a new passive id requires a code branch in the simulator — it is not pure data.

> **Extension point:** add new champion objects to `CHAMPIONS`; they auto-register in `CHAMPIONS_BY_ID` and join the gacha pool for their rarity automatically. Add new entries below the existing ones, grouped by rarity. Keep L1 power-by-rarity bands roughly consistent so the gacha tiers stay meaningful, and lean on abilities/passives (not just raw stats) to differentiate roles.

### Enemy stats & abilities — `src/app/game/data/enemies.data.ts`

Enemies are defined just like champions — `base` stats + `abilities` (and an optional passive) — because in the simulator they take real turns and hit back. This file is now a primary difficulty knob.

- **`base.{hp,atk,def,spd}`** set how tanky and threatening each enemy is. **Boss-tier enemies are simply the high-HP entries** (e.g. Tide Warden 6000 HP, Forge Colossus 13 000 HP) — there is no separate "boss HP" field; raise the boss enemy's `base.hp`/`atk` to make the final wave harder. The dungeon's `encounter` then references these defs and applies per-instance `level` scaling on top.
- **`abilities`** mirror champion abilities (`power` × ATK, `cooldown` in turns, AoE via `all-enemies`, DoTs like Ember Mage's Fireball burn, ultimates like Forge Colossus's Eruption). Bump an enemy's ability `power` or drop its `cooldown` to make it punish the party harder without touching base stats.
- Enemy DEF interacts with the **DEF mitigation curve** (`DEF_K`, below) exactly like champion DEF, and enemy element feeds the **element multiplier** — so an off-element party genuinely struggles in the sim.

> **Extension point:** add enemy objects to `ENEMIES` (auto-register in `ENEMIES_BY_ID`), then reference their `id` from a dungeon's `encounter`.

### Combat math — `src/app/game/combat.ts`

These are the **authoritative formulas**. Changing them affects every champion and dungeon at once, so treat this file as high-blast-radius.

`combat.ts` holds the pure math shared by the store, the preview, and the simulator. The per-hit randomness (crit roll, variance) lives in `combat-sim.ts`.

```ts
export const BASE_CRIT_CHANCE = 0.15;
export const CRIT_DAMAGE = 1.6;
export const DEF_K = 600; // higher = DEF matters less
```

- **Crit** — `BASE_CRIT_CHANCE` (0.15) and `CRIT_DAMAGE` (1.6) are now the **base** crit values that **relics add to** (a champion's per-hit crit is `BASE_CRIT_CHANCE + relic critRate`, clamped `[0.01,1]`; crit damage is `CRIT_DAMAGE + relic critDmg`). Enemies and ungeared champions use the bare base. Raising the base makes *every* unit spikier (it lifts the floor under geared champions too) and rewards burst/crit-synergy passives (Chainshot, Cinderheart) — tune it together with the relic `critRate`/`critDmg` budget and the Precision/Savagery sets so crit doesn't double-dip out of control.
- **DEF mitigation curve** — incoming damage is multiplied by `1 − DEF/(DEF + DEF_K)` with `DEF_K = 600`. At DEF = 600 a target takes 50% damage; the curve has diminishing returns so DEF never reaches full immunity. **Raise `DEF_K` to make DEF matter *less*** (more damage gets through, fights end faster); **lower it to make DEF matter *more*** (tanks become much stronger). High blast radius — it reshapes every fight at once.
- **Damage variance (`combat-sim.ts`)** — each hit is multiplied by `0.9 + rng()*0.2`, i.e. **±10%**. Widening it adds swing/luck to outcomes; narrowing it makes the deterministic sim feel more deterministic. It lives inline in `damageRoll`.
- **`elementMultiplier`** — strong = 1.4, weak = 0.7, neutral = 1.0, applied per attacker vs. defender element on every hit in the sim. Widening the gap (e.g. 1.5 / 0.6) makes matchups decisive; narrowing it makes raw stats dominate. The `STRONG_AGAINST` cycle (fire→wood→water→fire, light↔dark) is the matchup chart — change it only if you are redesigning elements.
- **`championPower`** (`atk*2 + def*1.6 + hp*0.12 + spd*1.5`, over `effectiveStats`) is now **only the at-a-glance "power" estimate** shown in the UI. It does *not* decide fights and no longer feeds the success %. Reweighting it changes what the UI calls "strong," not who wins — still a useful design signal, but tune it to *track* sim outcomes, not to balance them.
- **Success-chance preview (`previewRun` / `PREVIEW_SAMPLES` = 31)** — the pre-send % is now the **empirical win rate of the real simulator**, not a heuristic: it builds the party + waves once and runs `simulate()` across 31 fixed, level-derived seeds, returning `wins / 31`. Same engine as the actual fight, so the number predicts the outcome and can't disagree with it. This is **not** a balance lever — it just reports difficulty you set elsewhere (encounters, enemy `level`, `ENEMY_GROWTH`).
- **`MAX_LEVEL` (60)** is the absolute ceiling, but a champion's reachable level is gated by **`levelCapForStars(stars)` = `min(60, stars*10)`** (3★→30, 4★→40, 5★→50, 6★→60). A champion must be **at its cap** to ascend, and ascending raises the cap by 10 — so leveling and ascension are interlocked, not independent. Raising `MAX_LEVEL` (or the cap formula) extends the curve and the power ceiling. **`PARTY_SIZE` (3)** is the default party size; the Barracks building raises the real cap to 5 (see *Economy & castle* below). Bigger parties put more champions in every fight and must be matched by tougher encounters.

### Ascension & stars — `src/app/game/combat.ts`

```ts
export const MAX_STARS = 6;
export function ascensionMultiplier(stars, rarity) {
  return 1 + Math.max(0, stars - rarity) * 0.12; // +12% all stats per star above natural rarity
}
export function ascensionCost(stars) {
  return 40 + (stars - 3) * 20; // 3→4: 40, 4→5: 60, 5→6: 80 shards
}
```

Ascension is the long-tail power system layered on top of leveling. A champion's natural rarity is its starting star count; each star **above** that grants **+12% to all stats** (`ascensionMultiplier`), folded into `effectiveStats` alongside level growth, so it flows straight into the simulator. The ceiling is `MAX_STARS = 6`.

- **`ascensionMultiplier`** (+12%/star) is the *reward* side. Raising the 0.12 makes each star a bigger jump (and makes high-star units pull further ahead — a depth-over-breadth push). Compounds with level growth.
- **`ascensionCost(stars)`** is the *price* side, in **shards**: `40 + (stars−3)*20`, i.e. 40 → 60 → 80 for the three steps up to 6★. Since a dupe yields `DUPE_SHARDS = 12` shards, a 3★→4★ ascension costs ~4 dupes, and 4★→5★→6★ ~5 then ~7. Lower the base/step to make stars cheaper; raise it to stretch the late-game chase. Tune **`DUPE_SHARDS`, `ascensionCost`, and `ascensionMultiplier` as one system** — they set how fast and how impactful star progression is.

### Relics (gear) — `src/app/game/data/relics.data.ts` + `src/app/game/gear.ts`

Relics are the second build-depth layer alongside ascension: six equip slots per champion,
each with a main stat (fixed by slot), up to four rolled substats, a set, an element (for
Resonance), a rarity (1–5, sets starting substat count), and a level (0–15, every +3 rolls
a substat). They drop from combat, are managed in the **Relics tab**, and feed the
simulator through `combatStatsOf`/`critOf`. The numbers below are all data — pure logic
(generation, leveling, aggregation) is in `gear.ts` and rarely needs tuning.

#### Stat budget — `STAT_META`

```ts
// mainStatValue = round( lerp(mainBase, mainMax, level/15) × rarityFactor(rarity) )
// rarityFactor(rarity) = 0.5 + 0.1×rarity     // 1★ = 0.6 … 5★ = 1.0
```

`mainBase`/`mainMax` are the 5★ main-stat value at +0/+15; `sub` is one substat roll's
`[min,max]` (applied at creation and each +3). Current values:

| Stat | mainBase (+0, 5★) | mainMax (+15, 5★) | sub `[min,max]` |
| --- | --- | --- | --- |
| `hpFlat` | 120 | 1800 | 60–180 |
| `atkFlat` | 12 | 160 | 6–18 |
| `defFlat` | 12 | 160 | 6–18 |
| `spdFlat` | 4 | 42 | 1–6 |
| `hpPct` / `atkPct` / `defPct` | 5 | 63 | 3–8 |
| `critRate` | 4 | 58 | 2–6 |
| `critDmg` | 4 | 80 | 3–7 |

- **`mainBase`/`mainMax`** set how much raw power a relic's main stat contributes; raising
  them inflates the whole gear power budget (it stacks multiplicatively for `*Pct`/crit on
  top of base stats — high-sensitivity, same as champion growth). **`*Pct` and crit values
  are percentage points** (`8` = +8%).
- **`sub`** ranges set substat value (and variance — wide ranges make rolls swingier, the
  "gear RNG" thrill). Note crit substats are deliberately small so a single relic can't
  trivialize the 0.15 base crit chance.
- **`rarityFactor`** (`0.5 + 0.1×rarity`) is the rarity power dial: a 1★ main stat is 60%
  of a 5★, a 5★ is 100%. Steepen it to make rarity matter more.
- **`startingSubCount(rarity) = clamp(rarity−1, 0, 4)`** — 1★ starts with 0 substats, 5★
  with 4. Leveling fills the rest up to 4, then upgrades existing ones. This is what makes
  high-rarity relics the chase even before leveling.

#### Set bonuses — `RELIC_SETS`

A set activates per `pieces` matched and **stacks** as `floor(count / pieces)`. Bonus
values are percentage points.

| Set | Pieces | Bonus |
| --- | --- | --- |
| Fury | 2 | +15% ATK |
| Bulwark | 2 | +18% DEF |
| Vigor | 2 | +18% HP |
| Tempest | 2 | +15% SPD |
| Precision | 2 | +12% crit rate |
| Savagery | 2 | +30% crit dmg |
| Ruin | 4 | +35% ATK |
| Bloodthirst | 4 | Lifesteal 25% of damage dealt |
| Bastion | 4 | +25% DEF & +20% HP |

Tune `bonus` values to shift which sets are worth committing 2 or 4 slots to. The 4-piece
sets are the build-defining payoffs — Ruin (raw ATK), Bloodthirst (sustain via lifesteal,
feeds the simulator's `dealDamage` heal), Bastion (tankiness). A new set needs a
`RelicSetId` + a `RELIC_SETS` entry; a *new bonus kind* (`BonusKey`) also needs a branch in
`aggregateRelics` (gear.ts) — not pure data. Frenzy (extra turn) / Vengeance (counter) are
**not built**.

#### Elemental Resonance — `resonanceBonus` (`gear.ts`)

`match` = equipped relics whose `element` matches the champion's element. Tiers: **≥2 →
+4% all stats**, **≥4 → +9%**, **6 → +15% all stats + 6% crit rate**. This is the unique
twist that competes with set-chasing — going all-on-element trades set flexibility for a
flat all-stat boost. Push the tier percentages up to make element-matched gear dominant,
down to make sets the priority. It compounds with everything (multiplicative `*Pct`).

#### Relic economy — costs, salvage, reroll

```ts
relicUpgradeCost(level, rarity) = {
  gold:  floor((40 + level×35) × rarityFactor(rarity) × (1 + level×0.15)),
  cores: 1 + floor(level/3),
}
salvageEssence(rarity, level) = rarity×2 + level   // Essence refunded on salvage
rerollCost(rarity)            = 6 + rarity×3        // Essence to reroll one substat
```

- **`relicUpgradeCost`** spends **gold + Enhancement Cores (🔩)**. Cost rises with level
  (the `1 + level×0.15` term curves it up toward +15) and with rarity (`rarityFactor`), so
  maxing a 5★ is a real sink. Cores are the bottleneck resource — they only drop from
  combat (below), so the Cores cost is the true pacing knob on relic leveling; gold is
  usually abundant from the Vault/runs.
- **`salvageEssence`** is the **Essence (🟣)** faucet: destroy a relic for `rarity×2 +
  level` Essence. Higher = salvaging unwanted drops funds more rerolls.
- **`rerollCost`** is the Essence price to reroll one substat into a fresh roll (and
  possibly a different stat). This is the substat-optimization gamble; raise it to make
  rerolls precious, lower it to let players fish for ideal substats freely.
- Tune the **two resources as one system**: Essence in (salvage) must roughly fund Essence
  out (rerolls), and Cores in (drops) must fund the leveling players actually want.

#### Relic drops — `game-store.ts` `resolveRun` + rarity weights

Relics and Cores drop **only on a win**:

- **Cores:** `boss ? 8 : 2`.
- **Relics:** a **boss** drops 1 guaranteed + a **50%** chance of a 2nd; a **normal** level
  drops 1 with **35%** chance. A dropped relic's **element = the region's element**.
- **Rarity weights** (index 0..4 → rarity 1..5; normalized at roll time, sum need not be 1):
  - `NORMAL_RARITY_WEIGHTS = [40, 32, 18, 8, 2]` — normal levels lean low-rarity.
  - `BOSS_RARITY_WEIGHTS = [8, 22, 34, 24, 12]` — bosses lean high (peak at 3–4★).

These are the gear faucet. Push the drop chances / counts up for a faster gear treadmill;
reshape the weight arrays to change how often high-rarity (more-substat) relics appear —
the headline grind for a fully-built champion. Because boss drops are guaranteed and
higher-rarity, bosses stay the efficient gear farm, mirroring the gold/XP/scroll premium.

> **Tie-in:** relic power flows into the **same simulator** as everything else — gear
> `*Pct`/flat stats land in `combatStatsOf`, and `critRate`/`critDmg`/lifesteal in
> `critOf`. So balancing a fight (below) must account for how geared the intended team is,
> not just level + ascension. A heavily-geared champion can punch well above its
> `recommendedPower`; size encounters against the gear you expect players to have.

### Castle buildings — `src/app/game/data/buildings.data.ts`

The single "guild level" is gone. There are now **four castle buildings**, each starting at level 1 and upgraded with **gold only** (no new resource types). The Keep absorbs the old guild-level role *and* acts as the master gate — no other building may exceed the Keep's level, and world regions unlock at Keep thresholds. This is the deliberate pacing spine (the Clash-of-Clans Town-Hall pattern), so its cost grows the steepest.

```ts
// Upgrade cost (all buildings): floor(baseCost * costGrowth^(level-1))
keep:     maxLevel 20, baseCost 200, costGrowth 1.85   // master gate
barracks: maxLevel 12, baseCost 500, costGrowth 1.70
spires:   maxLevel 25, baseCost 800, costGrowth 1.60
vault:    maxLevel 20, baseCost 400, costGrowth 1.70
```

- **The Keep** — the master building. Effects (the old guild-level levers): `keepEnergyCap(k) = 80 + (k-1)*15`, `keepRegenPerSec(k) = 0.15 + (k-1)*0.03`, `keepRewardMult(k) = 1 + (k-1)*0.08`. It also gates building tiers (`buildingCap = min(def.maxLevel, keepLevel)` for non-Keep buildings) and regions (`requiredKeepLevel`). Raising `costGrowth`/`baseCost` slows the *whole* game; this is the highest-blast-radius pacing knob there is.
- **Barracks** — `partySizeFor(b) = min(5, 3 + floor((b-1)/3))` (party 3→5) and `concurrentRunsFor(b) = min(5, 1 + floor((b-1)/2))` (simultaneous expeditions 1→5). More concurrent runs multiplies throughput, so it pairs with energy/regen — watch that the player can actually *fuel* the runs the Barracks unlocks.
- **Combat Spires** — `spiresStatMult(level) = 1 + 0.02*level`, applied **account-wide to every champion's ATK/DEF/HP/SPD at combat time** (in `toCombatant`). A global power dial that lifts every fight at once. (Note: it is combat-time only and **not** shown in the champion stat-display UI yet.)
- **Vault** — `vaultGoldPerSec(level) = 0.5*level`, a passive gold faucet that accrues every tick with offline catch-up. It is the idle income stream independent of running expeditions.

### Economy & starting state — `src/app/game/game-store.ts`

```ts
const STARTING_SCROLLS = 2;
const ENEMY_GROWTH = 0.075;
```

- **Energy cap / regen / `rewardMultiplier`** all derive from the **Keep** level (see above) via the `keep*` effect functions — they are no longer standalone economy constants. Energy is computed live and across offline gaps from `savedAt`. Raise the Keep effects (or lower its upgrade cost) to loosen pacing; tighten the other way. Regen is a *rate* — small changes compound over a long idle session.
- **`rewardMultiplier`** (= `keepRewardMult`, `1 + (keep-1)*0.08`) multiplies **all** run gold and champXp. This is the global "number-go-up" engine and pairs with the rising Keep cost: each Keep level makes everything 8% more rewarding but the next level costs more (and unlocks more world/buildings). Raising the 0.08 makes upgrades feel more impactful (and the economy snowball faster).
- **`ENEMY_GROWTH` (0.075)** scales every enemy's stats by `1 + 0.075 * (level - 1)`. It is the single global difficulty knob (higher = harder, biting hardest in deeper regions). At 7.5%/level it intentionally **exceeds** champion growth (~6%/level), so out-leveling content alone no longer trivializes it — gear (relics) and ascension have to carry, and bosses/new regions bite harder.
- **`STARTING_SCROLLS` (2)** and the rest of `newGame()` (0 gold, all buildings at level 1, full energy, no cleared levels, one `STARTER_DEF_ID` champion at L1 3★) define the opening experience. More starting scrolls = a stronger, faster opening roster. It was cut from 10 to 2 in the difficulty pass so the player can't roll a strong opening bench off the bat — early pulls are now earned from expeditions.

> **Note:** these economy constants are plain module-level `const`s and `computed()` getters in `game-store.ts`, not data files. They are still "balance numbers" — they just live with the brain rather than in `data/`.

---

## How to Balance a Fight or Encounter

There is no single difficulty number to set any more — a fight's outcome **emerges** from the simulation of party stats + abilities + passives + elements against the encounter's waves and enemy stats/abilities. So balancing is empirical:

1. **Decide the intended team** for the level (which rarities, roughly what level/stars, what elements).
2. **Shape the encounter** in `world.data.ts` — number of waves, enemies per wave, which enemy defs, and their `level`. Remember party HP carries between waves, so more/earlier waves wear the party down before the boss.
3. **Tune the enemies** in `enemies.data.ts` — `base` stats (the boss level's last enemy HP is the "boss" knob), ability `power`/`cooldown`. Pull the cross-cutting levers in `combat.ts` (`DEF_K`, crit, element multipliers) only when you want the change to hit *every* fight.
4. **Watch a replay to debug.** The simulator emits an ordered event log; the in-game combat viewer (`src/app/components/combat-viewer.ts`) replays it turn by turn. When a level feels off, run it and *watch* — is the healer out-sustaining your damage? Is an AoE wiping the party on wave 2? Is an off-element matchup the real problem? The replay tells you *why* a fight was won or lost in a way a single odds number never could. Because the sim is seeded and deterministic, the same setup reproduces the same fight every time.
5. **Set `recommendedPower` last**, to roughly match the team that clears the level, so the UI hint is honest. It is cosmetic — it does not change step 4's result.

> The fastest loop: tweak one enemy/encounter value → re-run the level → watch the replay → repeat. Change one thing at a time so you can attribute the effect.

## Adding a New Level or Region

The goal is for new content to slot *onto* the existing curve, not beside it — the player should reach it naturally after the previous level. Add a `MapLevel` to a region's `levels` array (or a new `Region` to `REGIONS`) in `src/app/game/data/world.data.ts`, in ascending order, and size its fields with these rules of thumb. Remember levels unlock in `WORLD_LEVELS` order, and regions behind their `requiredKeepLevel`.

### 1. Build the encounter for a target party
First decide *who* should be clearing this level (which rarities, roughly what level/stars, what elements). Then assemble the `encounter` — waves and enemy defs (and their per-instance `level`) — so that the intended team wins on a watched replay but an under-built one loses. The existing ladder runs `recommendedPower` 600 → 3200 (region 1) → 6000 → 14 000 (region 2) → 18 000 → 42 000 (region 3), with each boss roughly a **2.3–4.7× jump** over the prior region's start; keep your new level's enemy totals (HP × count, ability output) climbing in that ballpark so the curve stays smooth, then **set `recommendedPower` to match the team that clears it** (UI hint only — it does not gate the fight). Verify by replay, not by the number.

### 2. Scale rewards with the difficulty, not arbitrarily
Rewards should grow in step with the encounter's real difficulty so harder content pays proportionally more. Across the current ladder, gold, champXp, scroll generosity, and `firstClearScrolls` all climb together, with bosses paying a clear premium. As a rule of thumb, scale `gold` and `champXp` by a similar factor to the difficulty jump, and let `scrollChance`/`scrollBonus`/`firstClearScrolls` creep up so the gacha faucet keeps pace. Avoid a level that is much harder but pays only slightly more — that is exactly a grind wall.

### 3. Set duration and energy for the intended cadence
Later levels run longer and cost more energy (region 1 ~15–45s / 5–14 energy; the final boss is 90s / 24). Longer duration = more reward-per-run but fewer runs per session, which suits late-game idle pacing. Keep **reward-per-energy** and **reward-per-second** trending *upward* through the world so the newest level is the efficient choice for a strong team — otherwise players just farm an old one.

### 4. Choose a region element and Keep gate deliberately
A region's `element` (and each enemy def's own element) decides which champions get the 1.4× / 0.7× treatment in the sim. Vary it across regions so different roster investments pay off and players are nudged to collect breadth, not just one element. Set `requiredKeepLevel` so the region opens at the point in castle progression where the intended team is realistic.

### Sanity table (current region bosses, for slope reference)

The three region bosses anchor the difficulty ladder; normal levels fill the gaps between them.

| Boss level | recommendedPower | ×prev boss | gold (mid) | champXp | firstClear | duration | energy | encounter |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `vr-boss` (Verdant) | 3200 | — | ~370 | 800 | 5 | 45s | 14 | 3 then 2 (Goblin Brute, base 3400 HP, ×L10 scaling, + archer escort) |
| `dc-boss` (Drowned) | 14 000 | 4.4× | ~920 | 2600 | 8 | 60s | 18 | 3 then 2 (Tide Warden, base 6000 HP, ×L22 scaling, + naiad escort) |
| `ef-boss` (Emberforge) | 42 000 | 3.0× | ~2100 | 6500 | 12 | 90s | 24 | 3 then 2 (Forge Colossus, base 13 000 HP, ×L36 scaling, + mage escort) |

> **Extension point:** a fourth region would gate behind a higher `requiredKeepLevel`, with a boss around `recommendedPower` ~95 000–120 000, gold mid ~4500–5500, champXp ~14 000, `firstClearScrolls` ~16, ~3 min duration, ~32 energy, and a tougher/longer encounter (more waves or a higher base-HP boss at a higher enemy `level`) — then playtest by replay and adjust. These are illustrative, not prescriptive.

---

## The Math Intuition Behind the Curves

### Why champion growth is multiplicative
`statsAtLevel` uses `base × (1 + growth × (level - 1))` — every stat scales off the *base*, so a champion with higher base stats also gains *more absolute stat per level*. This is what keeps rarity meaningful at high levels: a 5★ doesn't just start higher, it pulls *further* ahead as both champions level (and its higher `growth` rate widens the gap on top of that). Additive-per-level growth would let cheap champions catch up; multiplicative growth preserves the collection chase. The trade-off is that late-game numbers get large fast, which is why growth rates are high-sensitivity knobs.

### Why XP uses a power curve
`xpToNext(level) = floor(50 * level^1.8)` makes each level cost progressively more XP — the 1.8 exponent (steeper than the old 1.5) sits between linear (too fast at the top) and quadratic (a wall), and is intentionally aggressive so the climb to a 60-cap champion is a genuine long-term grind. Combined with flat-ish per-run `champXp`, early levels fly by (instant gratification, the loop "feels alive") and later levels take much longer. When you raise `champXp` on a level, remember the XP *cost* curve is fixed in `combat.ts` — leveling speed is the ratio of the two. The `grantXp` loop in `game-store.ts` rolls over multiple levels in one award and zeroes XP at the champion's **per-star cap** (`levelCapForStars`), not at `MAX_LEVEL` — so a champion stalls at its cap until ascended, and dumping a huge XP reward can multi-level it up to that cap in a single run.

### Why the Keep cost is a power curve and reward is linear
The Keep's `buildingUpgradeCost = 200 * 1.85^(level-1)` rises *geometrically*, far faster than the linear `keepRewardMult = 1 + (keep-1)*0.08`. That gap is intentional, and even more so than the old guild curve: the Keep is the master gate (it caps every other building and unlocks regions), so it must stay a *steady, deliberate* sink rather than a runaway loop — the player always has a meaningful (but never trivial) next Keep level to save toward. If you make reward growth out-pace cost growth, the economy snowballs and trivializes itself; if cost vastly out-paces reward, you create a wall. The other buildings (`costGrowth` 1.6–1.7) ramp similarly. Tune cost growth and the reward/effect coefficients *together* and watch the ratio.

### Why the DEF mitigation curve is a ratio, not flat subtraction
`1 − DEF/(DEF + DEF_K)` gives diminishing returns: the first points of DEF help a lot, but DEF can never reach 100% mitigation (it asymptotes). At `DEF = DEF_K = 600` you take exactly half damage. This keeps tanks valuable without ever making them invulnerable, and lets a single constant (`DEF_K`) tune how much DEF is worth across the whole game. Flat subtraction would let a high enough DEF zero out small hits and break down at scale; the ratio form stays sane at any stat level.

### Why ascension is multiplicative and the cost ramps
Each star is **+12% to all stats** (`ascensionMultiplier`), stacking *multiplicatively* with level growth — so a star is worth more on an already-strong champion, mirroring why growth itself is multiplicative and keeping high-investment units ahead. The cost ramp `40 + (stars−3)*20` (40 → 60 → 80 shards) means later stars cost more, so ascension is a *steady* long-tail sink rather than a quick top-off — the same shape as the Keep-cost curve, for the same reason. (Ascension is also gated by the per-star level cap: a champion must hit `levelCapForStars(stars)` before it can star up, so leveling and ascension alternate rather than one running ahead of the other.)

### Why the success-chance preview now IS the outcome
The pre-send % is no longer a heuristic. `previewRun` builds the party + encounter waves once and runs the **same simulator** the real fight uses across `PREVIEW_SAMPLES = 31` fixed, level-derived seeds (stable, no flicker), then reports `wins / 31`. Because it's the real engine — abilities, healing, element advantage, crit swings and all — the displayed % literally IS the fraction of simulated fights that win, so it can't disagree with the actual result. It reports difficulty; it does not set it. (The old `0.95 * ratio²` heuristic and the `successChance` function have been deleted.)

---

## Pre-Change Checklist

Before committing a balance change, walk through this:

- [ ] **One lever at a time.** Change a single knob (or one level/building) per playtest so you can attribute the effect. Many of these interact.
- [ ] **Did you edit the right place?** Content numbers live in `src/app/game/data/` (world levels in `world.data.ts`, building costs/effects in `buildings.data.ts`); combat/ascension formulas, level caps, and global ceilings live in `src/app/game/combat.ts`; the per-hit sim (crit roll, variance, passives) lives in `src/app/game/combat-sim.ts`; remaining economy constants live in `src/app/game/game-store.ts`. (Content is data, not code — prefer the data files when possible.)
- [ ] **Watched a replay.** For any difficulty change, run the level and watch the combat viewer — confirm the fight is won/lost for the *reason* you intended, not by accident.
- [ ] **Gacha weights still sum to exactly 1** (`GACHA_TABLE`). A sum < 1 silently degrades to all-3★.
- [ ] **Ascension stays coherent** — `DUPE_SHARDS`, `ascensionCost`, and `ascensionMultiplier` were tuned together; stars are neither free nor an endless wall, and a dupe is always meaningful progress. The per-star level cap means ascension also paces leveling — confirm a champion can realistically *reach* its cap before the shard cost to star up is affordable.
- [ ] **The Keep stays the master gate** — no other building's `maxLevel`/cost should let it run away from the Keep, and region `requiredKeepLevel`s should stay reachable on the Keep's (geometric) cost curve. The Keep is the spine that paces the whole game.
- [ ] **New level's difficulty fits the ~2.5–3× per-region-boss slope** (encounter + enemy stats, not just `recommendedPower`) with rewards (incl. `firstClearScrolls`) scaled to match (no big-jump / small-pay walls).
- [ ] **Reward-per-energy and reward-per-second trend upward through the world** so the newest content is the efficient farm for a strong team.
- [ ] **Checked the compounding levers carefully** — champion `growth`, enemy `ENEMY_GROWTH`, `ascensionMultiplier`, `spiresStatMult`, `rewardMultiplier`, and regen rates all compound; small changes have large long-run effects.
- [ ] **Played from a fresh start** (`hardReset()` in `game-store.ts` wipes the save) to feel the early game, *and* loaded an existing save to feel the mid/late game.
- [ ] **Verified offline progress** still behaves — energy regen, Vault gold, and run resolution are computed from `savedAt`/`endTime`, so big duration/regen/Vault changes interact with the catch-up logic.
- [ ] **No `SAVE_VERSION` bump needed?** (Currently `5` — adds `relics`/`cores`/`essence`; v4→v5 migrates gracefully with no wipe.) Pure number changes are save-compatible. Only changes to the *shape* of save data require bumping `SAVE_VERSION` (prefer an additive migration branch with field defaults, as v5 does, over resetting saves). Renaming or removing a champion `id`, level `id`, `BuildingId`, `RelicSetId`, or `GearStatId` referenced by a save can orphan a roster entry, relic, cleared-level, or active run — handle migrations deliberately.
- [ ] **The change serves a design pillar** (more meaningful choice, smoother curve, better idle pacing) — not just "bigger number."

---

## Where Each Lever Lives (file map)

| File | Owns |
| --- | --- |
| `src/app/game/data/gacha.data.ts` | Drop rates, pity, scroll cost, dupe shards (`DUPE_SHARDS`) |
| `src/app/game/data/relics.data.ts` | Relic stat budget (`STAT_META`), `rarityFactor`, `startingSubCount`, set bonuses (`RELIC_SETS`), economy (`relicUpgradeCost`, `salvageEssence`, `rerollCost`), drop rarity weights (`NORMAL_/BOSS_RARITY_WEIGHTS`) |
| `src/app/game/gear.ts` | Pure relic logic: generation, leveling/roll rules, Resonance (`resonanceBonus`), aggregation into combat stats/crit/lifesteal |
| `src/app/game/data/world.data.ts` | Regions & levels: `requiredKeepLevel`, per-level `recommendedPower` (UI hint), duration, energy cost, all rewards (incl. `firstClearScrolls`), `isBoss`, `encounter` (waves & enemies + levels). Replaces the old `dungeons.data.ts`. |
| `src/app/game/data/buildings.data.ts` | Per-building: `baseCost`, `costGrowth`, `maxLevel`, and effect functions (`keep*`, `partySizeFor`, `concurrentRunsFor`, `spiresStatMult`, `vaultGoldPerSec`) |
| `src/app/game/data/champions.data.ts` | Per-champion: base stats, growth, rarity, element, passive, abilities, starter id |
| `src/app/game/data/enemies.data.ts` | Per-enemy: base stats (incl. boss HP), abilities, passive, element |
| `src/app/game/combat.ts` | Element multipliers, crit (`BASE_CRIT_CHANCE`, `CRIT_DAMAGE`), DEF curve (`DEF_K`), `championPower` estimate, XP curve (`xpToNext`), ascension (`MAX_STARS`, `ascensionMultiplier`, `ascensionCost`), `MAX_LEVEL`, `levelCapForStars`, `PARTY_SIZE` |
| `src/app/game/combat-sim.ts` | The turn-based simulator: ATB turns, damage variance (±10%), passive behaviors, the replay event log |
| `src/app/game/game-store.ts` | Derived Keep/Barracks/Spires/Vault effects, enemy level scaling (`ENEMY_GROWTH`), building upgrades & world-unlock gating (`clearedLevels`, `isLevelUnlocked`), run resolution (win = full, loss = 30% gold/champXp & no scrolls; first-clear scroll bonus), starting resources, save/version + v<4 migration |

---

## Related Docs

- [Systems Reference](systems-reference.md) — what each system *does* and the authoritative formula/constant definitions.

> **Reminder:** every current value here is a *starting point* chosen to make the loop visible during playtesting. Tune freely, observe, iterate.
