# Systems Reference (as built)

The authoritative source of truth for every gameplay value and formula the code
currently implements. This is the file you update whenever you change balance.

> **If a number here and the code disagree, the code wins — update this doc.**

Scope: Phase 1 only (the built loop). Anything not yet implemented is labelled
**Planned** or **Future**. Related docs live alongside this one in `docs/`.

---

## How to use this document

- Each section names the **source file** it is transcribed from. When you tune a
  value, edit the data/code file first, then mirror the change here.
- Tables are designed to extend: add a new row, keep the columns. Where growth is
  expected, look for an **Extension point** note.
- Formulas are quoted verbatim from the code so this doc can be diffed against it.

---

## Constants

From `src/app/game/combat.ts`:

| Constant           | Value | Meaning                                              |
| ------------------ | ----- | ---------------------------------------------------- |
| `MAX_LEVEL`        | 60    | Absolute highest level a champion can reach (a 6★).  |
| `PARTY_SIZE`       | 3     | Default party size (the Barracks raises the real cap to 5). |
| `MAX_STARS`        | 6     | Highest ascension star tier a champion can reach.    |
| `BASE_CRIT_CHANCE` | 0.15  | Base per-hit crit probability (relic `critRate` adds to it). |
| `CRIT_DAMAGE`      | 1.6   | Base crit damage multiplier (relic `critDmg` adds to it). |
| `DEF_K`            | 600   | Mitigation softening constant; higher = DEF matters less. |

From `src/app/game/data/relics.data.ts`:

| Constant            | Value | Meaning                                          |
| ------------------- | ----- | ------------------------------------------------ |
| `MAX_RELIC_LEVEL`   | 15    | Highest level a relic can reach (+0 → +15).      |
| `MAX_RELIC_RARITY`  | 5     | Highest relic rarity (sets starting substat count). |

> **Crit & lifesteal are no longer simulator-only defaults.** `BASE_CRIT_CHANCE` /
> `CRIT_DAMAGE` are now the *base* values that equipped relics add to via the `critRate`,
> `critDmg`, and lifesteal stats/sets. A champion with no relics still uses the base
> 0.15 / 1.6 / 0 — see [Relics (gear)](#relics-gear) and [Combat model](#combat-model).

`MAX_LEVEL` is an *absolute* ceiling. The level a champion can actually reach is
gated by its star tier (`levelCapForStars`); only a 6★ can reach 60:

```ts
// levelCapForStars(stars)
levelCapForStars(stars) = min(60, max(1, stars) * 10)
// 3★ → 30, 4★ → 40, 5★ → 50, 6★ → 60
```

A champion must be **at its current cap** before it can ascend; ascending +1 star
raises the cap by 10. See [Ascension & shards](#ascension--shards).

---

## Champion roster

Source: `src/app/game/data/champions.data.ts` (array `CHAMPIONS`).

There are **8** champions — a deliberately small, named cast where each is a distinct
identity (role + element + a passive theme) meant to be invested in, not gacha fodder.
`rarity` is the star tier. `base` stats are the values at level 1; `growth` is the
per-level multiplier fed into `statsAtLevel` (see [Formulas](#formulas)). The starter
every new player gets is `pyra` (`STARTER_DEF_ID`).

| Name         | id           | Element | Rarity | Role       | HP   | ATK | DEF | SPD | Growth | Passive theme |
| ------------ | ------------ | ------- | ------ | ---------- | ---- | --- | --- | --- | ------ | ------------- |
| Pyra ★       | `pyra`       | fire    | 3      | Bruiser    | 1500 | 135 | 100 | 100 | 0.06   | Cinderheart — attacks apply Burn; crits spread it |
| Brackthorn   | `brackthorn` | wood    | 3      | Tank       | 2000 | 85  | 155 | 86  | 0.06   | Thornmail — reflects part of damage taken |
| Kaelen       | `kaelen`     | water   | 3      | Ranged DPS | 1150 | 175 | 72  | 118 | 0.06   | Chainshot — crits strike a second target |
| Sirelle      | `sirelle`    | water   | 4      | Healer     | 1900 | 150 | 140 | 120 | 0.065  | Tidemend — end-of-turn heal to weakest ally |
| Vespera      | `vespera`    | dark    | 4      | Assassin   | 1500 | 270 | 95  | 135 | 0.065  | Reap — bonus/execute damage vs low-HP foes |
| Sylvaine     | `sylvaine`   | wood    | 4      | Burst Mage | 1500 | 265 | 90  | 108 | 0.065  | Overgrowth — AoE that ramps each turn |
| Aurelian     | `aurelian`   | light   | 5      | Paladin    | 2900 | 240 | 200 | 115 | 0.07   | Dawnward — shields an ally when casting |
| Morvath      | `morvath`    | dark    | 5      | Debuffer   | 2600 | 300 | 175 | 122 | 0.07   | Dread — lowers enemy ATK & DEF |

★ = starter (`pyra`). Each champion now has a real **passive + 3 abilities** that the
simulator executes (see [Abilities & passives](#abilities--passives)). The role and
passive-theme columns describe them. See [Roadmap](roadmap.md) for skill trees.

Approximate **power at level 1, no ascension** (per the `championPower` formula, which
now reads `effectiveStats`): 3★ ≈ 700–800, 4★ ≈ 1200, 5★ ≈ 1500. `recommendedPower` on
each world-map level is sized against parties built from these — but it is only a UI hint;
the real outcome comes from the simulator.

> **Extension point.** Add new champions as new rows above and as new objects in
> `CHAMPIONS`. No logic change is needed — content is data, not code. Keep `id`
> unique (it is the key in `CHAMPIONS_BY_ID`). New champions are automatically
> eligible for the gacha pool of their `rarity`.

### Element colours

For UI display only, from the same file (`ELEMENT_COLORS`):

| Element | Hex       |
| ------- | --------- |
| fire    | `#ff6b4a` |
| water   | `#4aa8ff` |
| wood    | `#5fd86b` |
| light   | `#ffd24a` |
| dark    | `#b06bff` |

---

## Abilities & passives

Source: `src/app/game/models.ts` (schema), `src/app/game/data/champions.data.ts`
(champion kits), and `src/app/game/combat-sim.ts` (passive behaviour, special-cased
by `passive.id`).

### Schema

```ts
type AbilityKind = 'attack' | 'skill' | 'ultimate';

type TargetMode =
  | 'enemy'        // single living enemy (front-most)
  | 'enemy-lowest' // living enemy with the lowest current HP (execute)
  | 'all-enemies'
  | 'ally-lowest'  // living ally with the lowest HP fraction (heals/shields)
  | 'all-allies'
  | 'self';

type EffectType = 'damage' | 'heal' | 'shield' | 'buff' | 'debuff';
type StatusStat = 'atk' | 'def' | 'spd';
type DotKind    = 'burn' | 'poison' | 'bleed';

interface AbilityEffect {
  type: EffectType;
  power?: number;     // damage/heal/shield: multiple of caster ATK
  stat?: StatusStat;  // buff/debuff: which stat
  amount?: number;    // buff/debuff: signed fraction, e.g. +0.3 / -0.25
  duration?: number;  // status / shield lifetime, in caster turns
  dot?: DotKind;      // damage effect also applies this DoT
  dotPower?: number;  // DoT per-turn damage as a multiple of caster ATK
}

interface Ability {
  id: string;
  name: string;
  kind: AbilityKind;
  target: TargetMode;
  cooldown: number;   // in the caster's turns; a basic attack is 0
  canCrit: boolean;
  effects: AbilityEffect[];
  desc: string;
}
```

`power` for `damage`/`heal`/`shield` is always a **multiple of the caster's current
ATK** (the simulator multiplies `curAtk(actor) * power`). Each champion's kit is
`[attack, skill, ultimate]`. Buff/debuff `amount` defaults to `+0.25` / `-0.25` if
omitted; `duration` defaults to 2 turns.

### Per-champion kits

Power = ATK multiple, CD = cooldown in caster turns.

| Champion | Passive | Ability (kind) | Target | Power | CD | Effects |
| -------- | ------- | -------------- | ------ | ----- | -- | ------- |
| **Pyra** | Cinderheart — attacks apply Burn; crits spread Burn to a 2nd foe | Ember Strike (attack) | enemy | 1.0 | 0 | damage |
| | | Flame Slash (skill) | enemy | 1.9 | 2 | damage + Burn DoT (0.3 ATK, 2 turns) |
| | | Inferno (ultimate) | all-enemies | 1.6 | 4 | damage |
| **Brackthorn** | Thornmail — reflects 20% of damage taken to the attacker | Bash (attack) | enemy | 0.9 | 0 | damage |
| | | Rallying Guard (skill) | all-allies | — | 3 | DEF buff +0.4, 3 turns |
| | | Bramble Wall (ultimate) | self | 2.2 | 4 | shield (2.2 ATK) + DEF buff +0.3, 3 turns |
| **Kaelen** | Chainshot — crits ricochet to a 2nd foe for 50% damage | Quick Shot (attack) | enemy | 1.0 | 0 | damage |
| | | Piercing Arrow (skill) | enemy | 2.1 | 2 | damage |
| | | Arrow Storm (ultimate) | all-enemies | 1.3 | 4 | damage |
| **Sirelle** | Tidemend — end of turn, heals the most wounded ally (0.5 ATK) | Water Jet (attack) | enemy | 0.8 | 0 | damage |
| | | Healing Tide (skill) | ally-lowest | 1.5 | 2 | heal |
| | | Rejuvenate (ultimate) | all-allies | 1.1 | 5 | heal + ATK buff +0.2, 3 turns |
| **Vespera** | Reap — +50% damage to foes below half HP | Shadow Cut (attack) | enemy | 1.1 | 0 | damage |
| | | Assassinate (skill) | enemy-lowest | 2.6 | 3 | damage |
| | | Death Mark (ultimate) | enemy | 3.2 | 4 | damage |
| **Sylvaine** | Overgrowth — damage grows +10% per turn she has acted | Thorn Bolt (attack) | enemy | 1.0 | 0 | damage |
| | | Bramble Burst (skill) | all-enemies | 1.4 | 2 | damage |
| | | Wildgrowth (ultimate) | all-enemies | 1.9 | 4 | damage |
| **Aurelian** | Dawnward — on any skill/ult cast, shields the most wounded ally (0.5 ATK) | Smite (attack) | enemy | 1.0 | 0 | damage |
| | | Consecrate (skill) | all-enemies | 1.2 | 3 | damage |
| | | Aegis of Dawn (ultimate) | all-allies | 1.2 | 5 | shield (1.2 ATK) + ATK buff +0.25, 3 turns |
| **Morvath** | Dread — attacks sap target ATK and DEF (−0.15 each, 2 turns) | Hex Bolt (attack) | enemy | 1.0 | 0 | damage |
| | | Curse (skill) | enemy | 1.7 | 2 | damage + SPD debuff −0.3, 2 turns |
| | | Doom (ultimate) | all-enemies | 1.5 | 4 | damage + ATK debuff −0.25, 3 turns |

Passive mechanics (exact values, from `combat-sim.ts`):

- **Cinderheart** (`pyra`): every damaging hit adds a Burn DoT of `0.18 * ATK` for 2
  turns; on a crit, a second random foe also gets the same Burn.
- **Thornmail** (`brackthorn`): on taking damage, reflects `max(1, round(0.2 * dealt))`
  back to the attacker (can kill the attacker).
- **Chainshot** (`kaelen`): on a crit, fires a follow-up at a random second foe at
  `0.5 *` the ability's power (the follow-up cannot itself crit).
- **Tidemend** (`sirelle`): at the end of her turn, heals the lowest-HP-fraction ally
  for `0.5 * ATK` (only if wounded).
- **Reap** (`vespera`): damage base ×1.5 vs a target below 50% HP.
- **Overgrowth** (`sylvaine`): damage base × `1 + 0.1 * rampStacks`; she gains one
  stack at the end of each of her turns.
- **Dawnward** (`aurelian`): whenever he casts a non-attack ability, shields the
  lowest-HP-fraction ally for `0.5 * ATK`.
- **Dread** (`morvath`): each damaging hit applies −0.15 ATK and −0.15 DEF to the
  target for 2 turns.

---

## World map

Source: `src/app/game/data/world.data.ts` (array `REGIONS`; this replaced the old
`dungeons.data.ts` / `DUNGEONS`).

The world is a set of **regions**, each an ordered run of **levels** you clear in
sequence. The last level of every region `isBoss` (waves culminating in a tough boss
enemy) and gates the next region. Normal levels are cheap/short → gold + champ XP; boss
levels cost more energy, run longer, and pay far more gold/scrolls/xp.

A `Region` is `{ id, name, description, element, emoji, requiredKeepLevel, levels }`.
A `MapLevel` is `{ id, name, isBoss, recommendedPower, durationMs, energyCost, rewards,
firstClearScrolls?, encounter }`. `rewards` is a `LevelRewards`:
`{ gold:[min,max], champXp, scrollChance, scrollBonus }` — the same reward shape the old
dungeons used. `durationMs` is the real-time idle timer; `energyCost` is spent up front.
`scrollBonus` is guaranteed scrolls on a win; `scrollChance` is the probability of
**one** extra scroll on a win. `firstClearScrolls` is a one-time scroll bonus the **first
time** that level is cleared (bosses give the most). See
[Run resolution](#run-resolution-reward-math) for how these combine.

`recommendedPower` is a **rough UI hint only** — a cosmetic strength hint / badge. It no
longer feeds the preview's success chance (which is now the empirical win rate of the real
simulator). The actual win/loss comes from simulating the encounter waves, not from
comparing power to this number.

### Regions & levels

Regions unlock at a `requiredKeepLevel` (Keep building level); within a region, levels
clear in order. `firstClear` = the one-time scroll bonus.

| Region | id | Element | Keep req. | Level | id | Boss | recPower | Duration | Energy | Gold (min–max) | champXp | scrollChance | scrollBonus | firstClear |
| ------ | -- | ------- | --------- | ----- | -- | ---- | -------- | -------- | ------ | -------------- | ------- | ------------ | ----------- | ---------- |
| Verdant Reaches | `verdant-reaches` | wood 🌲 | 1 | Goblin Outskirts | `vr-1` | — | 600 | 15 s | 5 | 40 – 80 | 140 | 0.10 | 0 | 1 |
| | | | | Warren Tunnels | `vr-2` | — | 1100 | 22 s | 7 | 70 – 120 | 260 | 0.15 | 0 | 1 |
| | | | | Raider Camp | `vr-3` | — | 1900 | 30 s | 9 | 110 – 180 | 420 | 0.20 | 0 | 1 |
| | | | | Brute's Stockade | `vr-boss` | ✅ | 3200 | 45 s | 14 | 280 – 460 | 800 | 0.50 | 1 | 5 |
| Drowned Coast | `drowned-coast` | water 🌊 | 3 | Tidal Shallows | `dc-1` | — | 6000 | 25 s | 8 | 170 – 260 | 750 | 0.15 | 0 | 2 |
| | | | | Flooded Halls | `dc-2` | — | 8000 | 32 s | 11 | 230 – 350 | 1050 | 0.20 | 0 | 2 |
| | | | | Coral Labyrinth | `dc-3` | — | 10500 | 40 s | 13 | 310 – 470 | 1450 | 0.25 | 0 | 2 |
| | | | | Warden's Deep | `dc-boss` | ✅ | 14000 | 60 s | 18 | 720 – 1120 | 2600 | 0.60 | 1 | 8 |
| Emberforge | `emberforge` | fire 🌋 | 6 | Cinder Path | `ef-1` | — | 18000 | 35 s | 12 | 440 – 660 | 2000 | 0.20 | 0 | 3 |
| | | | | Smelting Floor | `ef-2` | — | 24000 | 45 s | 15 | 580 – 840 | 2700 | 0.25 | 0 | 3 |
| | | | | Mage Sanctum | `ef-3` | — | 30000 | 55 s | 18 | 780 – 1100 | 3600 | 0.30 | 1 | 3 |
| | | | | Colossus Forge | `ef-boss` | ✅ | 42000 | 90 s | 24 | 1700 – 2500 | 6500 | 0.75 | 2 | 12 |

### Unlock gating

Source: `GameStore` (`clearedLevels`, `isLevelUnlocked`, `isRegionUnlocked`).

- `clearedLevels` is the set of beaten level ids. A win marks the level cleared **the
  first time only** and grants its `firstClearScrolls`.
- `WORLD_LEVELS` is the flat, ordered list of every level across all regions (the unlock
  spine); `LEVEL_ORDER` is each level's 0-based position in it.
- **`isLevelUnlocked(levelId)`** = the region's `requiredKeepLevel` is met **AND** the
  previous level in the global order is cleared. The very first level (`order === 0`) is
  unlocked as soon as its region's Keep gate is met.
- **`isRegionUnlocked`** = its first level is unlocked.

### Encounters (waves)

Each level's `encounter` is an ordered list of waves; waves are fought in sequence and
**party HP carries between waves** (enemy gauges reset fresh per wave). Enemy stats scale
with `1 + 0.075 * (level - 1)` (`ENEMY_GROWTH`), where `level` is the per-instance enemy
level. Enemy levels climb through the world in widened bands: region 1 ≈ 1–10, region 2 ≈
12–22, region 3 ≈ 22–36. `ENEMY_GROWTH` (0.075) intentionally **exceeds** champion growth
(~6%/level), so out-leveling content alone no longer trivializes it — gear (relics) and
ascension matter, and bosses/deeper regions bite harder.

| Level | Wave 1 | Wave 2 |
| ----- | ------ | ------ |
| `vr-1` | Goblin Grunt ×2 (L1) | — |
| `vr-2` | Goblin Grunt + Goblin Archer (L3) | Goblin Grunt ×2 (L4) |
| `vr-3` | Goblin Archer ×2 (L6) + Goblin Grunt (L7) | — |
| `vr-boss` | Goblin Archer (L8) + Goblin Grunt ×2 (L8) | Goblin Brute (L10) + Goblin Archer (L10) |
| `dc-1` | Drowned Husk ×2 (L12) | — |
| `dc-2` | Drowned Husk + Naiad (L14) | Drowned Husk ×2 (L15) |
| `dc-3` | Naiad ×2 (L16) + Drowned Husk (L17) | — |
| `dc-boss` | Naiad (L18) + Drowned Husk ×2 (L18) | Tide Warden (L22) + Naiad (L22) |
| `ef-1` | Magma Hound ×2 (L22) | — |
| `ef-2` | Magma Hound + Ember Mage (L24) | Magma Hound ×2 (L26) |
| `ef-3` | Ember Mage ×2 (L28) + Magma Hound (L30) | — |
| `ef-boss` | Ember Mage (L32) + Magma Hound ×2 (L32) | Forge Colossus (L36) + Ember Mage (L36) |

> **Durations are deliberately short for playtesting.** For a real idle cadence,
> bump `durationMs` toward minutes/hours.

> **Extension point.** Add new levels to a region's `levels` array (and new regions to
> `REGIONS`); they auto-register in `LEVELS_BY_ID` / `REGION_BY_ID` and join the
> `WORLD_LEVELS` unlock spine in array order. Keep level `id`s unique. Choose each
> region's `element` deliberately — it drives the elemental matchup (see
> [Formulas](#formulas)). Build each `encounter` from the enemy ids in
> [Enemies](#enemies), and gate the region with `requiredKeepLevel`.

---

## Enemies

Source: `src/app/game/data/enemies.data.ts` (array `ENEMIES`). Enemies have stats +
abilities just like champions, so they take real ATB turns and hit back in the
simulator. None have a passive (the store substitutes a no-op `'none'` passive). Stats
are at level 1; abilities follow the same schema as champion abilities
(power = ATK multiple).

| Enemy | id | Element | HP | ATK | DEF | SPD | Abilities (kind, power, CD) |
| ----- | -- | ------- | -- | --- | --- | --- | --------------------------- |
| Goblin Grunt | `goblin-grunt` | wood | 900 | 90 | 60 | 95 | Claw (attack, 1.0) |
| Goblin Archer | `goblin-archer` | wood | 700 | 120 | 45 | 110 | Crooked Shot (attack, 1.1) |
| Goblin Brute | `goblin-brute` | wood | 3400 | 150 | 130 | 80 | Smash (attack, 1.2); Cleave (skill all-enemies, 1.0, cd 3) |
| Drowned Husk | `drowned` | water | 1300 | 130 | 80 | 90 | Grasp (attack, 1.0) |
| Naiad | `naiad` | water | 1100 | 160 | 70 | 120 | Splash (attack, 1.0); Tide Lance (skill, 1.6, cd 2) |
| Tide Warden | `tide-warden` | water | 6000 | 235 | 175 | 95 | Crush (attack, 1.2); Maelstrom (skill all-enemies, 1.3, cd 3) |
| Magma Hound | `magma-hound` | fire | 1500 | 180 | 90 | 115 | Searing Bite (attack, 1.1) |
| Ember Mage | `ember-mage` | fire | 1300 | 230 | 80 | 105 | Spark (attack, 1.0); Fireball (skill, 2.0, cd 2, + Burn DoT 0.25 ATK / 2 turns) |
| Forge Colossus | `forge-colossus` | fire | 13000 | 370 | 255 | 85 | Hammerfall (attack, 1.3); Molten Slam (skill all-enemies, 1.4, cd 3); Eruption (ultimate all-enemies, 2.0, cd 5) |

> **Extension point.** Add enemies as rows above and as objects in `ENEMIES` (keyed by
> `id` in `ENEMIES_BY_ID`), then reference them from a world-map level's `encounter`.

---

## Gacha

Source: `src/app/game/data/gacha.data.ts`, with pull/dupe logic in
`src/app/game/game-store.ts`.

### Cost

- **1 scroll per pull** (`SCROLL_COST_PER_PULL = 1`). Both the x1 and x10 buttons
  use this; x10 is just ten single pulls.

### Rates

From `GACHA_TABLE` (weights are probabilities and sum to 1):

| Rarity | Weight (probability) |
| ------ | -------------------- |
| 3★     | 0.75                 |
| 4★     | 0.20                 |
| 5★     | 0.05                 |

Within a rolled rarity, a champion of that rarity is chosen uniformly at random.

### Pity

- `PITY_THRESHOLD = 30`.
- A counter increments on every pull and **resets to 0 on any 5★** (whether earned
  by rate or by pity).
- If a pull would be the 30th without a 5★, it is **forced to 5★**.

### Duplicates

- Only **one instance per champion** is ever owned (the roster is keyed by `defId`).
- Pulling a champion you already own grants **`DUPE_SHARDS = 12` ascension shards** for
  that champion instead of a second copy — no gold, no scroll refund. Shards are stored
  per `defId` in the `shards` record and spent to ascend (star-up). See
  [Ascension & shards](#ascension--shards).
- The returned `GachaPull` reports `shardsGained` (> 0 for a dupe) and `isNew: false`.

---

## Formulas

All transcribed verbatim from `src/app/game/combat.ts`. These are authoritative.

### Stats at level

```ts
// statsAtLevel(def, level)
mult = 1 + def.growth * (level - 1)
hp  = def.base.hp  * mult
atk = def.base.atk * mult
def = def.base.def * mult
spd = def.base.spd * mult
```

Each base stat scales linearly with level via the champion's `growth`.

### Effective stats (level + ascension)

```ts
// ascensionMultiplier(stars, rarity)
mult = 1 + max(0, stars - rarity) * 0.12   // +12% per star above natural rarity

// effectiveStats(def, inst) — the single source of truth for real combat numbers
s = statsAtLevel(def, inst.level)
a = ascensionMultiplier(inst.stars ?? def.rarity, def.rarity)
{ hp: s.hp*a, atk: s.atk*a, def: s.def*a, spd: s.spd*a }
```

`effectiveStats` layers ascension (stars) on top of level growth. The store feeds these
into the simulator (`toCombatant`) and into `championPower`.

### Champion power

```ts
// championPower(def, inst) — now uses effectiveStats (level AND stars)
s = effectiveStats(def, inst)
power = round(s.atk * 2 + s.def * 1.6 + s.hp * 0.12 + s.spd * 1.5)
```

A single at-a-glance scalar rating. It is **not** what decides fights — the simulator
does. Power is purely an at-a-glance estimate shown in the UI (the pre-send success % is
now the empirical simulator win rate, not derived from this scalar).

### Elemental matchup

```ts
// STRONG_AGAINST (element -> the element it beats)
fire  -> wood
wood  -> water
water -> fire
light -> dark
dark  -> light

// elementMultiplier(champ, enemy)
strong  (champ beats enemy)  = 1.4
weak    (enemy beats champ)  = 0.7
neutral (anything else)      = 1.0
```

Matchup chart (rows attack columns):

| Attacker ↓ / Enemy → | fire | water | wood | light | dark |
| -------------------- | ---- | ----- | ---- | ----- | ---- |
| fire                 | 1.0  | 0.7   | 1.4  | 1.0   | 1.0  |
| water                | 1.4  | 1.0   | 0.7  | 1.0   | 1.0  |
| wood                 | 0.7  | 1.4   | 1.0  | 1.0   | 1.0  |
| light                | 1.0  | 1.0   | 1.0  | 1.0   | 1.4  |
| dark                 | 1.0  | 1.0   | 1.0  | 1.4   | 1.0  |

Note: fire/water/wood form a triangle; light/dark counter each other; the two
groups are neutral to each other.

### Team power

```ts
// previewRun(levelId, teamUids) — the preview's "party power"
sum over members of: powerFromStats(combatStatsOf(inst)) * elementMultiplier(member.element, region.element)
```

`combatStatsOf` is each champion's **real** combat stat block — level + ascension **plus equipped
relics plus the Combat Spires account buff** — so the preview reflects gear, exactly like the
actual fight. (The multiplier is applied per champion against the region's `element`.) The pure
`teamPower(members, enemy)` helper in `combat.ts` still uses bare `championPower` and is no longer
used by the store's preview.

### Success chance (empirical win rate)

```ts
// previewRun(levelId, teamUids).chance
// build party + encounter waves once, then run the REAL simulator across
// GameStore.PREVIEW_SAMPLES = 31 fixed, level-derived seeds:
wins = count of simulate(party, waves, seed) that win, over the 31 seeds
chance = wins / 31
```

> **This is the empirical win rate of the real combat simulator, not a heuristic.** The
> preview runs the **same engine** as the actual fight across 31 fixed, level-derived seeds
> (stable, no flicker), so the displayed % literally IS the fraction of simulated fights
> that win — it can no longer disagree with the outcome. It is shown before/while a run is
> in flight (`previewRun`, and stored on the run as `successChance` — the win rate captured
> at send time). The actual win/loss is decided by the same **seeded combat simulator** when
> the run starts — see [Combat model](#combat-model). `recommendedPower` no longer feeds this
> number; it is only a cosmetic strength hint / badge.

### XP to next level

```ts
// xpToNext(level)
floor(50 * level^1.8)
```

Steeper than the old `60 * level^1.5` curve, so the climb to a 60-cap champion is a
genuine long-term grind. XP is granted by run resolution and auto-levels champions, but
only up to each champion's **per-star level cap** (`levelCapForStars`), not straight to
`MAX_LEVEL` — see [Run resolution](#run-resolution-reward-math) and
[Ascension & shards](#ascension--shards).

---

## Combat model

Source: `src/app/game/combat-sim.ts` (the simulator) and `src/app/game/combat.ts`
(shared constants/math). This is the system that actually decides a run's outcome.

> **The fight is fully SIMULATED — deterministic and seeded.** When a run starts, the
> store rolls a `seed` and calls `simulate(party, waves, seed)`. Same party + same waves
> + same seed ⇒ exactly the same fight, every time. The result (win/loss + an ordered
> event log) is stored on the run and replayed by the UI. `successChance` is the **empirical
> win rate** measured by running this same simulator over 31 fixed seeds before send — it
> predicts the result rather than deciding it.

### Turn order (ATB)

- Every living unit has a `gauge`. Each simulator step adds `curSpd(unit)` (SPD after
  buffs/debuffs) to each living unit's gauge until at least one reaches
  `GAUGE_THRESHOLD = 1000`.
- Among units at/over the threshold, the **highest gauge** acts; acting subtracts 1000
  from its gauge (overflow carries). Faster units therefore act more often.
- A new wave **resets every living unit's gauge to 0** so the wave starts fair.
- Hard stop at `MAX_TURNS = 400` turns.

### Ability-selection AI

`chooseAbility` is strict priority, first ready wins:

1. **Ultimate** if off cooldown, else
2. **Skill** if off cooldown, else
3. the **basic attack** (cooldown 0).

Casting puts the ability on `cooldown` (counted in that unit's own turns; ticked down at
the start of each of its turns).

### Per-turn sequence

On a unit's turn: tick its cooldowns → resolve its DoTs (burn/poison/bleed, start of
turn; can kill it) → expire statuses → pick & cast an ability → apply on-cast/end-of-turn
passives.

### Damage formula

```ts
base = curAtk(attacker) * ability.power
// passive pre-multipliers:
if (passive == reap && target.hp/target.hpMax < 0.5) base *= 1.5
if (passive == overgrowth) base *= 1 + 0.1 * rampStacks

adv      = elementMultiplier(attacker.element, target.element)  // 1.4 / 0.7 / 1.0
crit     = canCrit && rng() < attacker.critChance              // base 0.15 + relic critRate
variance = 0.9 + rng() * 0.2                                    // 0.9 .. 1.1

raw       = base * adv * (crit ? attacker.critDamage : 1) * variance  // base 1.6 + relic critDmg
mitigated = raw * (1 - curDef(target) / (curDef(target) + DEF_K))   // DEF_K = 600
final     = max(1, round(mitigated))                           // damage is never < 1
```

- **Crit:** each `canCrit` hit rolls against the **attacker's** `critChance` (base 0.15,
  plus relic `critRate`, clamped to `[0.01, 1]`); a crit multiplies by the attacker's
  `critDamage` (base 1.6, plus relic `critDmg`). Champions feed these in from
  [`critOf`](#relics-gear); units with no relics use the base 0.15 / 1.6.
- **Lifesteal:** after dealing damage to a foe, the attacker heals `max(1, round(damage ×
  lifesteal))` (its `lifesteal` fraction, from the Bloodthirst 4-piece set) if it is alive
  and below max HP. (`dealDamage`.)
- **Mitigation:** `DEF / (DEF + 600)` is the fraction reduced — DEF has diminishing
  returns and never fully blocks.
- **Shields** absorb damage before HP; the `'damage'` event still logs the pre-shield
  amount.
- Healing and shield amounts are `round(curAtk(actor) * power)`. DoT per-turn damage is
  `max(1, round(curAtk(actor) * dotPower))`.

Passive hooks (full values in [Abilities & passives](#abilities--passives)): Thornmail
reflects 20% to the attacker after damage; Cinderheart/Chainshot/Dread fire on a hit;
Dawnward fires on a non-attack cast; Tidemend heals at end of turn; Overgrowth adds a
ramp stack at end of turn.

### Multi-wave rules

- A level's `encounter` waves are fought in order. When all enemies in the current
  wave are dead, the next wave spawns (or the party wins if it was the last wave).
- **Party HP, shields, cooldowns, statuses, and DoTs carry between waves**; only gauges
  reset. The party never heals between waves except via its own kit.
- The party loses the instant all party units are dead.

### Timeout fallback

If the fight hits `MAX_TURNS = 400` without resolving, the winner is whichever side has
the higher **total current-HP fraction** (`party >= enemy` ⇒ party wins).

---

## Ascension & shards

Source: `src/app/game/combat.ts` (`ascensionCost`, `ascensionMultiplier`,
`effectiveStats`), `src/app/game/data/gacha.data.ts` (`DUPE_SHARDS`), and
`src/app/game/game-store.ts` (`shards`, `ascend`, `canAscend`).

- A `ChampionInstance` has a `stars` field. A newly summoned champion **starts at its
  natural `rarity`** (`newInstance` sets `stars = def.rarity`) and is capped at
  `MAX_STARS = 6`.
- **Shards** are the ascension currency, tracked per champion in a `Record<defId, number>`.
  The only source is **duplicate pulls**, each granting `DUPE_SHARDS = 12` shards.
- **Ascending** spends shards to raise `stars` by 1. `canAscend` requires **all** of:
  `stars < MAX_STARS`, the champion is **at its current level cap**
  (`levelCapForStars(stars)` — see [Constants](#constants)), and you have enough shards.
  Each star above the champion's natural rarity grants **+12% to all stats** via
  `effectiveStats`. Ascending +1 star also raises the level cap by 10, opening 10 more
  levels to grind.

```ts
// ascensionCost(stars) — shards to go from `stars` to stars+1
cost = 40 + (stars - 3) * 20

// ascensionMultiplier(stars, rarity) — applied in effectiveStats
mult = 1 + max(0, stars - rarity) * 0.12
```

| From → to | Shard cost | Stat bonus at the *target* tier (vs natural rarity) |
| --------- | ---------- | --------------------------------------------------- |
| 3★ → 4★   | 40         | +12% (for a 3★-rarity champion)                     |
| 4★ → 5★   | 60         | +12% per star over rarity                           |
| 5★ → 6★   | 80         | +12% per star over rarity                           |

> A 3★ champion taken to the 6★ cap is 3 stars over its rarity = **+36%** to all stats
> (and costs 40 + 60 + 80 = 180 shards = 15 dupes). A natural 5★ at 6★ is +12%.

---

## Relics (gear)

Source: `src/app/game/data/relics.data.ts` (data tables + economy), `src/app/game/gear.ts`
(pure generation/leveling/aggregation logic), `src/app/game/models.ts` (schema), and
`GameStore` (ownership, equip, upgrade/salvage/reroll, drops, combat integration).

A **relic** is one of **6 equip slots** on a champion. The roster owns a flat list of
relics; each is either equipped to a champion (`equippedTo = uid`) or sitting unequipped
in the vault (`equippedTo = null`). Relics drop from combat and are managed in the **Relics
tab** (💎) — they are not yet tied to any castle building.

### Schema

```ts
type GearSlot   = 1 | 2 | 3 | 4 | 5 | 6;
type GearStatId =
  | 'hpFlat' | 'atkFlat' | 'defFlat' | 'spdFlat'   // flat: raw points
  | 'hpPct'  | 'atkPct'  | 'defPct'                // percent: stored as POINTS (8 = +8%)
  | 'critRate' | 'critDmg';                        // crit: also stored as percentage POINTS
type RelicSetId = 'fury' | 'bulwark' | 'vigor' | 'tempest' | 'precision'
                | 'savagery' | 'ruin' | 'bloodthirst' | 'bastion';

interface RelicStat { id: GearStatId; value: number; }

interface Relic {
  id: string;
  slot: GearSlot;          // 1..6
  setId: RelicSetId;
  element: Element;        // fire | water | wood | light | dark (drives Resonance)
  rarity: number;          // 1..5 — sets how many substats it STARTS with
  level: number;           // 0..15 — every +3 rolls a substat
  main: RelicStat;         // fixed by slot (see below)
  subs: RelicStat[];       // up to 4
  equippedTo: string | null; // champion uid, or null if unequipped
}
```

> **`*Pct` and crit stats are stored as percentage POINTS** — a value of `8` means
> `+8%`. This is true for both main stats and substats, and for set/resonance bonuses.

### Slots & main stats

`SLOT_MAIN_OPTIONS` — odd slots have a **fixed** flat main stat; even slots roll one main
stat from a set of options at creation:

| Slot | Name | Emoji | Main-stat options |
| ---- | ---- | ----- | ----------------- |
| 1 | Weapon | 🗡️ | `atkFlat` (fixed) |
| 2 | Gauntlet | 🧤 | `atkPct` / `defPct` / `hpPct` / `critRate` / `critDmg` / `spdFlat` |
| 3 | Helm | ⛑️ | `defFlat` (fixed) |
| 4 | Chestplate | 🛡️ | `atkPct` / `defPct` / `hpPct` |
| 5 | Boots | 🥾 | `hpFlat` (fixed) |
| 6 | Banner | 🚩 | `atkPct` / `defPct` / `hpPct` / `spdFlat` |

### Substats

- A relic **starts with** `startingSubCount(rarity) = clamp(rarity − 1, 0, 4)` substats
  (1★ → 0, 2★ → 1, 3★ → 2, 4★ → 3, 5★ → 4), each a distinct stat (never the main, never a
  dup), rolled from `SUBSTAT_POOL` (every `GearStatId`).
- **Leveling** a relic by one: at every `+3` (levels 3, 6, 9, 12, 15) it either **adds a
  new substat** (if it has fewer than 4) or **upgrades a random existing substat** by a
  fresh roll added to its current value. Levels that are not multiples of 3 only re-scale
  the main stat. (`upgradeRelic` in `gear.ts`.)

### Stat values

```ts
// mainStatValue(id, rarity, level)  — gear.ts
value = round( lerp(mainBase, mainMax, level / 15) * rarityFactor(rarity) )

// rarityFactor(rarity)  — relics.data.ts
rarityFactor = 0.5 + 0.1 * rarity      // 1★ = 0.6, 5★ = 1.0
```

`mainBase` / `mainMax` are the main-stat value at `+0` / `+15` **for a 5★** relic
(`rarityFactor` scales it for lower rarities). `sub` is the `[min, max]` of a single
substat roll, applied at creation and on each `+3` upgrade. From `STAT_META`:

| Stat (`GearStatId`) | mainBase (+0, 5★) | mainMax (+15, 5★) | substat roll `[min, max]` |
| ------------------- | ----------------- | ----------------- | ------------------------- |
| `hpFlat`            | 120               | 1800              | `[60, 180]`               |
| `atkFlat`           | 12                | 160               | `[6, 18]`                 |
| `defFlat`           | 12                | 160               | `[6, 18]`                 |
| `spdFlat`           | 4                 | 42                | `[1, 6]`                  |
| `hpPct`             | 5                 | 63                | `[3, 8]`                  |
| `atkPct`            | 5                 | 63                | `[3, 8]`                  |
| `defPct`            | 5                 | 63                | `[3, 8]`                  |
| `critRate`          | 4                 | 58                | `[2, 6]`                  |
| `critDmg`           | 4                 | 80                | `[3, 7]`                  |

### Sets

Equipping **N pieces of the same set** activates its bonus, and a set **stacks** as
`floor(N / pieces)` copies (so 4 Fury pieces = two 2-piece activations = +30% ATK). Bonus
values are percentage points; lifesteal heals the attacker for that % of damage dealt.
From `RELIC_SETS`:

| Set | Pieces | Bonus |
| --- | ------ | ----- |
| Fury | 2 | +15% ATK |
| Bulwark | 2 | +18% DEF |
| Vigor | 2 | +18% HP |
| Tempest | 2 | +15% SPD |
| Precision | 2 | +12% crit rate |
| Savagery | 2 | +30% crit dmg |
| Ruin | 4 | +35% ATK |
| Bloodthirst | 4 | Lifesteal — heal 25% of damage dealt |
| Bastion | 4 | +25% DEF & +20% HP |

### Elemental Resonance

The game's signature gear twist. `match` = how many equipped relics share the champion's
**own element**. Tiers (from `resonanceBonus`):

| Match | Bonus |
| ----- | ----- |
| ≥ 2 | +4% to all stats (HP/ATK/DEF/SPD) |
| ≥ 4 | +9% to all stats |
| 6   | +15% to all stats **and** +6% crit rate |

Resonance rewards building a champion with on-element relics, in tension with chasing set
bonuses (which ignore element).

### Aggregation & combat integration

`aggregateRelics(relics, championElement)` (in `gear.ts`) sums everything an equipped set
of relics contributes: flat stats, percent stats (hp/atk/def/spd), `critRate`, `critDmg`,
`lifesteal`, the active **set** bonuses (× activations), and **resonance**. The store then
layers it onto the champion:

```ts
// gearedCombatStats(base, agg)  — gear.ts  (base = effectiveStats: level + ascension)
hp  = base.hp  * (1 + agg.pct.hp  / 100) + agg.flat.hp
atk = base.atk * (1 + agg.pct.atk / 100) + agg.flat.atk
def = base.def * (1 + agg.pct.def / 100) + agg.flat.def
spd = base.spd * (1 + agg.pct.spd / 100) + agg.flat.spd

// store.combatStatsOf(inst)  — the real combat numbers
combatStats = gearedCombatStats(effectiveStats(def, inst), aggregate) × accountStatMult
//                                                                       (Combat Spires)

// store.critOf(inst)  — gearedCrit(agg)
critChance = clamp(BASE_CRIT_CHANCE + agg.critRate / 100, 0.01, 1)
critDamage = CRIT_DAMAGE + agg.critDmg / 100
lifesteal  = agg.lifesteal / 100
```

So the order of operations is **level → ascension → relics (pct then flat) → Combat
Spires**. The single-scalar `powerOf` and the champion-detail stat tiles now read
`combatStatsOf` (gear + Spires included). The champion-detail panel also shows a 6-slot
gear grid plus an active-set / resonance / crit summary.

The **simulator** was extended for this: `CombatantInput` / `SimUnit` gained
`critChance` / `critDamage` / `lifesteal` (defaulting to `BASE_CRIT_CHANCE` / `CRIT_DAMAGE`
/ `0` when omitted). `damageRoll` uses the attacker's own `critChance` / `critDamage`, and
`dealDamage` heals the attacker by `lifesteal × damage` when it hits a foe (and is below
max HP). See [Combat model](#combat-model).

### Economy (Cores, Essence, gold)

Relics consume two **new resources** plus gold:

- **Enhancement Cores** (🔩) — spent (with gold) to **level up** a relic.
- **Essence** (🟣) — spent to **reroll** a single substat's value (and possibly its stat).

Both show in the resource bar. From `relics.data.ts`:

```ts
// relicUpgradeCost(level, rarity) — to go from `level` to level+1
gold  = floor((40 + level * 35) * rarityFactor(rarity) * (1 + level * 0.15))
cores = 1 + floor(level / 3)

// salvageEssence(rarity, level) — Essence gained by salvaging a relic
essence = rarity * 2 + level

// rerollCost(rarity) — Essence to reroll one substat
essence = 6 + rarity * 3
```

Store actions: `equipRelic` / `unequipRelic`, `upgradeRelic` (spends gold + cores),
`salvageRelic` (destroys a relic, refunds Essence), `rerollSub` (spends Essence to reroll a
chosen substat). `canUpgradeRelic` / `canAffordReroll` gate affordability.

### Drops

Relics and Cores drop from `resolveRun`, **only on a win**:

- **Cores:** `boss ? 8 : 2`.
- **Relics:**
  - **Boss** levels drop **1 guaranteed** relic plus a **50%** chance of a 2nd. Rarity is
    rolled from `BOSS_RARITY_WEIGHTS = [8, 22, 34, 24, 12]` (rarity 1..5).
  - **Normal** levels drop **1 relic with 35%** chance, rarity from
    `NORMAL_RARITY_WEIGHTS = [40, 32, 18, 8, 2]`.
  - A dropped relic's **element = the region's element** (`dropRelic(region.element, …)`);
    its slot and set are random.

`RunOutcome` gained optional `cores` / `relics` counts so the activity log and results show
what dropped.

> **Extension point.** New stats need a `GearStatId` + a `STAT_META` row; new sets need a
> `RelicSetId` + a `RELIC_SETS` entry (and, for a new `BonusKey`, a branch in
> `aggregateRelics`). Slot main-stat pools live in `SLOT_MAIN_OPTIONS`. Drop generosity is
> the `cores` constants and the two rarity-weight arrays. Frenzy/Vengeance-style sets (extra
> turn, counterattack) are **not yet built** — see [Not yet built](#not-yet-built).

---

## Castle buildings

Source: `src/app/game/data/buildings.data.ts` (array `BUILDINGS`, effect functions) and
`GameStore` (the `buildings` signal + derived effects). This system **replaced** the old
single "guild level" / `guildUpgradeCost` / `upgradeGuild()`.

The castle has four buildings. **All start at level 1** and are upgraded with **gold
only** (no new resource types). The upgrade cost grows geometrically:

```ts
// buildingUpgradeCost(def, level) — gold to go from `level` to level+1
floor(def.baseCost * def.costGrowth^(level - 1))
```

| Building | id | maxLevel | baseCost | costGrowth | Effect |
| -------- | -- | -------- | -------- | ---------- | ------ |
| The Keep | `keep` | 20 | 200 | 1.85 | Energy cap, regen, reward multiplier; gates building tiers & regions |
| Barracks | `barracks` | 12 | 500 | 1.70 | Party size and concurrent expeditions |
| Combat Spires | `spires` | 25 | 800 | 1.60 | Account-wide stat multiplier on every champion |
| Vault | `vault` | 20 | 400 | 1.70 | Passive gold per second (with offline catch-up) |

### The Keep is the master gate

The Keep is the deliberate pacing spine (the Clash-of-Clans Town-Hall pattern). **No
non-Keep building may exceed the Keep's current level** (`isBuildingKeepLocked`:
`buildingCap(id) = min(def.maxLevel, keepLevel)` for non-Keep buildings), and world
regions unlock at Keep-level thresholds (`requiredKeepLevel`). The Keep also absorbs the
**old guild-level role** — energy cap, regen, and the reward multiplier all derive from
it:

```ts
keepEnergyCap(k)   = 80 + (k - 1) * 15      // maxEnergy
keepRegenPerSec(k) = 0.15 + (k - 1) * 0.03  // energy per second
keepRewardMult(k)  = 1 + (k - 1) * 0.08     // global gold/champXp multiplier
```

| Keep level | maxEnergy | regenPerSec | rewardMult | Cost to next (gold) |
| ---------- | --------- | ----------- | ---------- | ------------------- |
| 1          | 80        | 0.15        | 1.00       | 200                 |
| 2          | 95        | 0.18        | 1.08       | 370                 |
| 3          | 110       | 0.21        | 1.16       | 684                 |
| 4          | 125       | 0.24        | 1.24       | 1266                |
| 5          | 140       | 0.27        | 1.32       | 2343                |

> Cost column = `floor(200 * 1.85^(level-1))`. Recompute if you change `baseCost` or
> `costGrowth`.

### Barracks

```ts
partySizeFor(b)       = min(5, 3 + floor((b - 1) / 3))   // 3 → 5
concurrentRunsFor(b)  = min(5, 1 + floor((b - 1) / 2))   // 1 → 5
```

Party size grows from 3 to 5 (+1 every 3 levels); the number of expeditions you can run
simultaneously grows from 1 to 5 (+1 every 2 levels). `startRun` enforces both
(`party size 1..partySize()`, `activeRuns < maxConcurrentRuns`).

### Combat Spires

```ts
spiresStatMult(level) = 1 + 0.02 * level   // +2% per level
```

Applied **account-wide to every champion's ATK/DEF/HP/SPD at combat time**
(`GameStore.toCombatant` multiplies the effective stats by this before building the
combatant). **Note:** this boost is combat-time only — it is **not** yet reflected in the
champion stat-display UI.

### Vault

```ts
vaultGoldPerSec(level) = 0.5 * level
```

Passive gold that accrues every tick (`accrueVault`, with a fractional remainder carried
between ticks) and is caught up offline from the saved timestamp.

> **Extension point.** New buildings need a `BuildingId` in `models.ts`, an entry in
> `BUILDINGS`, an effect function here, and wiring in `GameStore`. The Keep-cap rule
> applies automatically to any non-Keep building. Trader/Blacksmith/Armory/etc. are
> **not yet built** — see [Not yet built](#not-yet-built).

---

## Economy formulas

Source: `src/app/game/game-store.ts` (constants and `computed` signals). The energy and
reward levers now derive from the **Keep** building level (see
[Castle buildings](#castle-buildings)) — there is no longer a standalone "guild level".

```ts
// Derived (computed signals), keepLevel >= 1
maxEnergy        = 80 + (keepLevel - 1) * 15
regenPerSec      = 0.15 + (keepLevel - 1) * 0.03   // energy per second
rewardMultiplier = 1 + (keepLevel - 1) * 0.08      // global multiplier on rewards
```

- **Energy** is the gate on starting expeditions; it regenerates continuously and
  is restored offline from a saved timestamp.
- **The Keep** raises the energy cap, regen rate, and a global `rewardMultiplier`
  applied to gold and champion XP. Upgrade costs live in [Castle buildings](#castle-buildings).
- **The Vault** adds a separate passive gold income stream (`vaultGoldPerSec`).

---

## New-game starting state

Source: `src/app/game/game-store.ts` (`newGame`, `STARTING_SCROLLS`).

| Field          | Starting value                       |
| -------------- | ------------------------------------ |
| Scrolls        | 2 (`STARTING_SCROLLS`)               |
| Gold           | 0                                    |
| Buildings      | all at level 1 (`keep`, `barracks`, `spires`, `vault`) |
| Energy         | Full (= `maxEnergy` at Keep level 1 = 80) |
| Roster         | 1 champion: `pyra`, Level 1, 3★ (stars = rarity) |
| Shards         | none (`{}`)                          |
| Relics         | none (`[]`)                          |
| Cores          | 0                                    |
| Essence        | 0                                    |
| Cleared levels | none (`[]`)                          |

---

## Run resolution (reward math)

Source: `src/app/game/game-store.ts` (`startRun`, `resolveRun`). `mult` below is
`rewardMultiplier` at the current Keep level.

**Win/loss is decided at run START, not at resolution.** `startRun` simulates the whole
encounter with a stored `seed` and keeps the `CombatResult` on the run. `resolveRun`
runs when the real-time timer finishes and simply reads `run.result.win` — the only
randomness left at resolution is the gold roll and the scroll-chance roll.

```ts
mult      = rewardMultiplier()
win       = run.result.win                       // decided by the simulator at start
firstClear = win && !isLevelCleared(run.levelId) // first time this level is beaten

// Gold (always paid; a loss pays 30%)
[gMin, gMax] = level.rewards.gold
gold = floor((gMin + random() * (gMax - gMin)) * (win ? 1 : 0.3) * mult)

if (win) {
  scrolls = level.rewards.scrollBonus + (random() < level.rewards.scrollChance ? 1 : 0)
  if (firstClear) scrolls += level.firstClearScrolls ?? 0   // one-time bonus
  champXp = floor(level.rewards.champXp * mult)
} else {
  scrolls = 0
  champXp = floor(level.rewards.champXp * 0.3 * mult)   // 30% consolation XP
}
// On a firstClear, the level id is added to clearedLevels (unlocking the next).
```

Summary:

| Outcome  | Gold                                | Scrolls                                      | Champion XP                                  |
| -------- | ----------------------------------- | -------------------------------------------- | -------------------------------------------- |
| **Win**  | `floor(roll * mult)`                | `scrollBonus` + 1 if `random < scrollChance` (+ `firstClearScrolls` on first clear) | `floor(champXp * mult)` to every member      |
| **Loss** | `floor(roll * 0.3 * mult)` (30%)    | none                                         | `floor(champXp * 0.3 * mult)` (30% consolation) |

- `champXp` is granted to **every** party member (`grantXp`), who then auto-level
  using [`xpToNext`](#xp-to-next-level) up to **their per-star level cap**
  (`levelCapForStars(stars)`), not straight to `MAX_LEVEL`. At the cap, XP is zeroed
  until the champion ascends to raise the cap.
- Each resolved run is pushed onto `recentResults` (kept to the last
  `RECENT_RESULTS_CAP = 6`) with its full `CombatResult`, so finished fights remain
  **replayable** in the UI. As of **v6**, `resolveRun` also snapshots each member's level
  *before* granting XP and records it on the `CompletedRun` as the optional
  `members: RunMember[]` (a per-champion XP + level-before/after breakdown) plus the run's
  `droppedRelics: Relic[]` — feeding the run-summary overlay (clicking a Recent Results row).

---

## Persistence (reference)

Source: `src/app/game/game-store.ts`.

| Item          | Value                          |
| ------------- | ------------------------------ |
| Save key      | `idle-guild-save-v1`           |
| Save version  | `6` (`SAVE_VERSION`)           |
| Tick interval | 250 ms (`TICK_MS`)             |
| Autosave      | Every 3 s (`AUTOSAVE_MS`) + on tab hide |

`SaveData` now also stores `relics: Relic[]`, `cores: number`, and `essence: number`,
alongside `buildings: Record<BuildingId, number>`, `clearedLevels: string[]`, `gold`,
`scrolls`, `energy`, `roster`, `shards`, `activeRuns`, `recentResults`, `pityCounter`,
`totalPulls`, and `savedAt`. `SAVE_VERSION = 6` adds the optional per-run
`CompletedRun.members` (a per-champion XP/level breakdown, `RunMember`) and
`CompletedRun.droppedRelics` (the relics that dropped that run) on top of the v5 relics/Cores/
Essence state and the v4 castle/world-map state.

**Migration from v5 → v6 is graceful — no wipe and no new top-level fields.** The two new
fields are optional and live inside `CompletedRun`; older `recentResults` entries simply lack
them and the UI guards with `?? []`.

**Migration from v4 → v5 was graceful — no wipe.** Existing fields load unchanged and the
three new fields default in (`relics ?? []`, `cores ?? 0`, `essence ?? 0`) for any save
without them, so a v4 save keeps all progress and simply starts with no relics and zero
Cores/Essence.

**Migration from v<4** still applies: it preserves
`gold`/`scrolls`/`energy`/`roster`/`shards`/`pityCounter`/`totalPulls`, **seeds
`buildings.keep` from the old `guildLevel`** (clamped to the Keep's max level; other
buildings default to 1), resets `clearedLevels` and all in-flight/recent runs (old runs
referenced removed dungeon ids), and starts relics/cores/essence empty. A pre-v4 save with
a missing `roster` falls back to a fresh `newGame()`.

Offline progress works because runs store an absolute `endTime` (and the result is
already fixed at start), energy regen is recomputed from a saved timestamp, and Vault
gold is caught up the same way.

> **Note.** Bumping `SAVE_VERSION` again requires either a migration branch (as above)
> or accepting that existing saves reset to `newGame`. Add migration logic before
> changing it in a shipped build.

---

## Not yet built

Clearly out of scope for this reference until implemented:

- **Advanced relic sets** — extra-turn (Frenzy) and counterattack (Vengeance) sets. Only
  the nine sets in [Relics (gear)](#relics-gear) are built.
- **Tying relics to buildings** — relics currently **drop from combat** and are managed in
  the **Relics tab**; they are not yet linked to a Blacksmith / Armory / Enchanter
  building (crafting, forging, or enchanting relics from a building).
- **Skill trees** and an **encyclopedia**.
- **More castle buildings** — Trader, Blacksmith, Armory, Enchanter, Training Ring. Only
  the Keep, Barracks, Combat Spires, and Vault are built (see
  [Castle buildings](#castle-buildings)).
- **Sub-areas nested inside regions** (regions are currently a flat run of levels).
- **Multi-stage raids**, async **arena / leaderboards** (first feature needing a
  backend), and a **mobile** Capacitor wrap + "expedition complete" push notifications.

(Champion ascension/stars, the castle/world-map systems, and the **relics (gear)** system
with its Cores/Essence resources are now built — see their sections above.) When the rest
land, document their values here and link out as needed.
