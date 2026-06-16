# Game Design Document (GDD)

This document explains the **conceptual design** of Idle Guild — what each system is, why it
exists, and the player decisions that make it interesting. It deliberately keeps raw numbers
to a minimum; for exact formulas, rates, costs, and content tables see the
[Systems Reference](systems-reference.md). For what is planned beyond Phase 1, see the
[Roadmap](roadmap.md).

---

## 1. Overview

Idle Guild is a single-player, browser-based **idle gacha RPG** in the spirit of Summoners
War (collect/build rosters) crossed with Idle Planet Miner (respect-your-time idle pacing).
You run a guild: you **summon** champions, **assemble** parties, and send them on **timed
expeditions** that resolve on their own. There is no reflex play — you never control a
champion mid-fight. But combat is no longer an abstract dice roll: each expedition is a
**fully simulated, turn-based battle** that plays out deterministically, and you can **watch
the replay** afterwards. The fun is **optimization and collection**: building a roster,
exploiting elemental matchups and ability synergies, and spending the proceeds to unlock
harder content.

The game runs 100% in the browser with no backend; progress is saved to `localStorage` and
continues while you are away (offline progress). A later mobile build wraps the same web app
via Capacitor.

### Design pillars

These are the values every system is measured against. When in doubt, favour the pillar.

- **Optimization over reflexes.** Depth comes from planning teams and spending resources
  well, never from timing or twitch.
- **Respect the player's time.** Idle timers and offline progress mean the game plays even
  when the player does not. There should always be a reason to come back, never a punishment
  for leaving.
- **Content is data, not code.** New champions, regions/levels, and buildings are new objects
  in a data file, not new logic. (See `src/app/game/data/`.)
- **No art required.** The game is UI- and numbers-driven with emoji placeholders, by design
  — it fits a solo developer with no art pipeline.
- **Single-player and fair.** No real-money pressure, no predatory monetization. The economy
  is tuned to feel generous.

---

## 2. The Core Loop

The entire Phase 1 game is this loop. Everything else exists to feed it.

```
        ┌─────────────────────────────────────────────────────────┐
        │                                                         │
        ▼                                                         │
   1. SUMMON ──▶ 2. ASSEMBLE ──▶ 3. PICK A MAP LEVEL ──▶ 4. RUN (idle timer)
   champions      a party (size    on the world map;       battle is SIMULATED
   with scrolls   set by the       win-rate preview         up front; energy spent;
                  Barracks)        (31 real sim runs)       wait real time
                                                                    │
                                                                   ▼
                                                        5. RESOLVE + WATCH
                                                        win/loss from the sim;
                                                        gold + champion XP
                                                        + maybe scrolls; a win
                                                        marks the level CLEARED
                                                        (one-time scroll bonus);
                                                        replay the fight any time
                                                                 │
        ┌────────────────────────────────────────────────────────┘
        ▼
   6. SPEND ──▶ champions AUTO-LEVEL from XP (capped by star tier); duplicate
                pulls give SHARDS to ASCEND champions (only at the level cap);
                RELICS drop from runs — equip/level (gold + CORES) / reroll
                (ESSENCE) them for gear power; gold upgrades CASTLE buildings
                (the Keep gates everything; Barracks, Spires, Vault deepen it)
                ──▶ clear deeper regions ──▶ back to step 1
```

1. **Summon** champions with Mystic Scrolls (the gacha).
2. **Assemble** a party (up to the size your **Barracks** allows — starts at 3, grows to 5).
3. **Pick a map level** on the **world map** (expedition). Each region is an ordered run of
   levels ending in a boss. A pre-send **preview** estimates your odds from team power vs the
   level's recommended power and the elemental matchup — but it is only a hint. The actual
   fight is decided by simulation.
4. The expedition **runs on a real-time idle timer**, spends energy up front, and the
   turn-based battle is **simulated** when the timer completes (deterministic and seeded).
   Several expeditions can run at once (the **Barracks** sets how many).
5. On finish it **resolves** from the simulated outcome: gold, champion XP, and sometimes
   scrolls — plus, on a win, **Enhancement Cores and relic (gear) drops**. A win **marks the
   level cleared** (unlocking the next one and granting a one-time first-clear scroll bonus).
   The full fight is stored so you can **watch the replay** later.
6. Champions **auto-level** from XP up to their star-tier cap; duplicate pulls grant **shards**
   that **ascend** a champion once it is *at* that cap; **relics** that drop get equipped and
   leveled (gold + Cores) or rerolled (Essence) to sculpt a champion's stats; gold buys
   **Castle** upgrades — the **Keep** is the master building that paces the whole game and
   unlocks new regions. Repeat.

The loop is intentionally tight: every run produces resources that make the next run (or the
next summon) better.

---

## 3. Champions & Elements

Champions are the collectible heart of the game. You acquire them by summoning, level them by
sending them on expeditions, and combine them into parties.

### Collection & rarity

Champions come in three **natural** rarities — **3★, 4★, 5★** — which broadly map to power: a
5★ is worth far more than a 3★ at the same level. Rarity is the **collection chase**: higher
stars are rarer from the gacha and stronger in the field. (A champion's star tier can later
climb past its natural rarity through **ascension** — see Acquisition below.) Every champion
also has a **role** label (Tank, Healer, Ranged DPS, Bruiser, and so on); roles are now
expressed concretely through each champion's **abilities and passive** rather than being pure
flavour. The starting roster is defined in `src/app/game/data/champions.data.ts`.

### Stats & power

Each champion has four base stats — **HP, ATK, DEF, SPD** — plus a per-champion **growth**
rate. Stats scale linearly with level, and ascension stars layer a further multiplier on top.
All four stats matter in their own right: **HP** is how much punishment a champion soaks
before dying, **ATK** drives ability damage and healing, **DEF** mitigates incoming hits, and
**SPD** sets how often a champion acts (turn order). The single scalar **power** rating still
exists, but it is now only an at-a-glance summary and the basis of the pre-send preview — it
no longer decides fights. The real outcome comes from the full stat-by-stat **simulation**
(see Combat below). Exact stat weights, the level curve, and the ascension multiplier live in
the [Systems Reference](systems-reference.md) and in `src/app/game/combat.ts`.

### Abilities & passives

Every champion has a **passive** plus **three active abilities** — a basic **attack** (always
available), a **skill** (short cooldown), and an **ultimate** (long cooldown). Abilities carry
damage multiples of the caster's ATK, can **crit**, and apply **effects**: direct damage,
heals, shields, stat **buffs/debuffs**, and **damage-over-time** (burn/poison/bleed). Each
also has a **target mode** (single enemy, the lowest-HP foe, all enemies, the most-wounded
ally, the whole party, or self), which is what makes a healer a healer and an AoE nuker a
nuker.

Passives are the signature twist that gives each champion identity — for example Pyra's
**Cinderheart** spreads Burn on crits, Brackthorn's **Thornmail** reflects damage back at
attackers, Kaelen's **Chainshot** ricochets crits to a second foe, Sirelle's **Tidemend**
heals the most-wounded ally each turn, Vespera's **Reap** hits harder against low-HP targets,
Sylvaine's **Overgrowth** ramps her damage every turn, Aurelian's **Dawnward** shields the
weakest ally when he casts, and Morvath's **Dread** saps enemy ATK and DEF. Building a party
is now as much about **ability synergy** (who shields, who heals, who debuffs, who finishes)
as it is about raw power and elements.

### Elements & the matchup triangle

Every champion (and every enemy on the world map) has one of five **elements**. They form a
rock-paper-scissors triangle plus a light/dark pair:

| Element | Strong against | (and is weak to)        |
| ------- | -------------- | ----------------------- |
| Fire    | Wood           | Water                   |
| Wood    | Water          | Fire                    |
| Water   | Fire           | Wood                    |
| Light   | Dark           | Dark                    |
| Dark    | Light          | Light                   |

A champion attacking the element it is strong against gets a **bonus**; attacking the element
it is weak to gets a **penalty**; otherwise it is neutral. The multiplier is applied **per
hit** inside the simulation — every individual attack is scaled by the attacker's element vs.
the defender's — so a well-matched party hits harder and takes less in return, turn after
turn. (The same multiplier also feeds the rough pre-send power preview.) Exact multipliers are
in the [Systems Reference](systems-reference.md).

### Player decisions (where the depth is)

This is the single richest decision space in Phase 1:

- **Counter-pick the region.** A weaker champion of the right element can out-perform a
  stronger one of the wrong element, because the multiplier hits each member individually.
  Each region has a dominant element the flavour even hints at (the fire-heavy Emberforge
  region tells you to "bring water").
- **Avoid feeding the enemy.** Putting a champion that is *weak* to the region's element into
  the party actively drags team power down — sometimes a smaller party beats a fuller one.
- **Specialise vs. generalise the roster.** Because there are five elements and you can only
  build so many champions, you constantly choose between deepening a few favourites and
  spreading coverage so you always have an answer to the next region.
- **Compose for synergy, not just power.** With abilities and passives now driving fights, a
  balanced party — say a frontline that reflects and shields, a damage dealer, and a healer —
  can outlast a higher-power but fragile all-DPS party, especially across multi-wave levels.

> **Extension point:** New champions are added purely as data objects in
> `src/app/game/data/champions.data.ts`. Add new entries below the existing ones; no logic
> changes are required. Document new champions in the roster table of the
> [Systems Reference](systems-reference.md).

---

## 4. Summoning / Gacha

Summoning is how new champions enter the roster, and it is the game's primary **chase**
mechanic — the dopamine of a rare pull.

### How it works

You spend **Mystic Scrolls** to summon, one scroll per pull, with x1 and x10 convenience
buttons. Each pull rolls a rarity from a weighted table (most pulls are 3★; 4★ is uncommon; 5★
is rare), then a random champion of that rarity. Configuration lives in
`src/app/game/data/gacha.data.ts`.

### Pity — protecting against bad luck

A **pity counter** increments on every pull and resets whenever you hit a 5★. If you reach the
pity threshold without seeing a 5★, the next pull is **forced to 5★**. This is a deliberate
anti-frustration system: it guarantees the chase eventually pays off and bounds worst-case bad
luck, which matters for a fair, single-player economy.

### Duplicates → shards

You own **one instance of each champion**. Pulling a champion you already own does **not** give
you a second copy — instead it grants a batch of **shards** for that champion. Shards are the
currency of **ascension**: spend them to raise a champion's star tier, making each champion you
already own stronger (see Acquisition & Ascension below). This turns "another dupe" from a
near-waste into steady, targeted progress on the champions you actually field — a better
dopamine loop than a pile of redundant copies.

### Player decisions

- **Save vs. spend scrolls.** Scrolls are both your gacha currency and a sometimes-reward from
  expeditions, so every scroll spent summoning is a scroll not banked toward a guaranteed 5★
  via pity.
- **Chase the 5★, or build what you have.** Early on, leveling an existing champion through
  expeditions is often a better use of time than gambling for a new one.

> **Extension point:** Rates, the pity threshold, and the duplicate **shard grant** are all
> single constants in `gacha.data.ts` and are tabulated in the
> [Systems Reference](systems-reference.md). Tune there.

---

## 5. Acquisition & Ascension

Getting a champion is only the start; **ascension** is how an owned champion grows beyond its
natural rarity, and it is the long-tail reason to keep pulling once your roster is broad.

### One instance per champion

The roster holds **a single instance of each champion**. There is no fusion of duplicate
copies and no clutter of redundant heroes to manage — what you build is what you keep
improving.

### Shards from duplicates

When the gacha rolls a champion you already own, it grants a fixed batch of **shards** tied to
that specific champion instead of a second copy. Shards accumulate per champion, so even a
"bad luck" streak of dupes is steadily banking real progress on whoever it lands on.

### Ascension (stars)

Spend a champion's shards to **ascend** it, raising its star tier and applying a flat stat
boost across the board. A champion can climb several tiers above its natural rarity, up to a
hard cap, with each tier costing progressively more shards. Because ascension multiplies **all
four stats**, it strengthens a champion everywhere at once — more HP to survive waves, more ATK
behind abilities, more DEF and SPD in the turn order.

This reframes the chase: the gacha now feeds **two** tracks at once — pulling **new** champions
to widen your options, and re-pulling **owned** ones to deepen the champions you actually
field. Ascension is one build-depth layer; **relics** (gear — see Relics below) are the deeper,
RNG-driven one layered on top of it.

### Player decisions

- **Breadth vs. depth.** Keep summoning for new elements and roles, or lean into the dupes
  you're getting and ascend a core team to punch above its rarity?
- **Who to ascend.** Shards are champion-specific, so the gacha partly chooses for you — but
  spending them is still a bet on which champions earn a permanent slot in your party.

> **Extension point:** The shard grant per duplicate, ascension cost curve, star cap, and
> per-star stat boost are constants in `gacha.data.ts` / `combat.ts`, tabulated in the
> [Systems Reference](systems-reference.md).

---

## 6. Combat — the watchable simulation

Combat is the biggest change from the original abstract model. An expedition is no longer a
single success roll: it is a **full turn-based battle simulation** that you can watch unfold.

### Deterministic, seeded simulation

When an expedition starts, the engine **simulates the entire fight** from the party and the
map level's enemies, using a **seeded** random generator. The same party against the same
level with the same seed always produces the exact same battle — outcome and blow-by-blow.
This determinism is what lets the result be computed once, stored, and **replayed** faithfully
later, and it keeps the game fair and debuggable. The simulator is a pure module
(`src/app/game/combat-sim.ts`) with no UI or wall-clock dependencies.

### Turn order (ATB)

Turns are driven by an **active-time-battle** gauge: every tick, each living combatant fills a
gauge by its **SPD**, and whoever crosses the threshold acts next. Faster champions and enemies
simply take more turns — SPD is now a first-class combat stat, not just a power-rating
ingredient.

### What happens on a turn (ability AI)

On its turn, a combatant follows a simple priority: cast its **ultimate** if off cooldown,
otherwise its **skill** if ready, otherwise its basic **attack**. The chosen ability resolves
against its targets — rolling damage with **crits** (a base crit chance, crit hits multiply
damage), applying **±10% damage variance** so no two hits are identical, scaling by the
**elemental matchup**, and mitigating by the target's **DEF** (more DEF means a bigger
reduction, with diminishing returns). Healing, shields, buffs, debuffs, and damage-over-time
effects resolve the same turn, and each champion's **passive** fires as scripted.

### Enemies fight back

Crucially, **enemies are full combatants too** — they take their own ATB turns and hit your
party. A fight is a genuine attrition contest: your champions can die, your healer's uptime
matters, and a party that out-powers the recommended number on paper can still lose if it gets
worn down. Enemies and their stats live in `src/app/game/data/enemies.data.ts`.

### Multi-wave levels

A map level is a **sequence of enemy waves** fought in order, and a region's final level is a
**boss**. Critically, your party's **HP carries between waves** — there is no free heal between
encounters — so endurance across the whole level matters, not just winning the first clash.
This is what makes sustain (healers, shields, damage reflection) and SPD advantages compound
over a run, and it rewards parties built to last rather than to spike.

### The preview is only a hint

The pre-send **preview** still shows an estimated success chance, computed from your **team
power** versus the level's **recommended power** (a UI hint, not a gate). It is there
to set expectations before you commit energy — but it **does not decide the fight**. Two
parties with identical power can win or lose differently depending on abilities, turn order,
and the elemental matchup, all of which only the simulation captures. (Because the fight is
simulated at *send time*, the win/loss is already fixed when the timer starts — the timer only
gates *when* you collect.)

### Watching & replays

Because every fight is simulated up front and stored as an ordered **event log**, the game
ships a **combat replay viewer**: animated HP bars, crit and elemental-advantage tags, a
scrolling battle log, and **play / pause / speed / skip** controls, ending on a clear
**Victory** or **Defeat** screen. Completed runs are kept under **Recent Results** so you can
rewatch any expedition. A **champion-detail modal** complements this by showing a champion's
abilities and ascension progress, so the "why did I win/lose?" loop is fully inspectable.

### Player decisions

- **Build to survive the whole level, not just round one.** Carry-over HP across waves
  rewards sustain and turn-order advantage over glass-cannon burst.
- **Trust the fight, not the number.** A favourable preview is encouragement, not a guarantee;
  watching a loss tells you whether you lacked healing, got out-sped, or hit the wrong element.

> **Extension point:** Crit chance/damage, DEF mitigation, variance, and elemental multipliers
> are constants in `combat.ts`; the simulator logic is `combat-sim.ts`. Exact values are in the
> [Systems Reference](systems-reference.md).

---

## 7. Expeditions & the World Map

Expeditions are the **engine of the loop** — the thing that actually generates resources, and
the place where the idle pacing lives. They are organised onto a **world map**.

### Regions, levels, and bosses

The world is a set of **regions** — themed areas, each with a dominant element. A region is an
**ordered run of levels** you clear in sequence; its **final level is a boss** that gates the
next region and hands out the richest rewards. Normal levels are cheap, fast farming for gold
and champion XP; boss levels are the prestige runs. Three regions ship today — **Verdant
Reaches** (wood), **Drowned Coast** (water), and **Emberforge** (fire) — each three normal
levels plus a boss.

### Unlocking the world

A level becomes playable once two conditions are met: its **region is open** (which the
**Keep** — see Castle below — gates behind a required Keep level) **and the previous level in
the world is cleared**. Clearing a region's boss opens the next region (subject to its Keep
gate), so progress is a single ordered ladder paced by both castle growth and your roster's
strength. The first clear of any level grants a **one-time scroll bonus** on top of its normal
rewards.

### Idle timers

Starting a level begins a **real-time timer**. The run resolves on its own when the timer
elapses, including while the tab is hidden or closed (the run stores an absolute end time, so
offline time counts). This is the core "respect the player's time" pillar: you set up good
runs and walk away. Current durations are intentionally **short** (tens of seconds up to a
minute and a half for the deepest boss) so the loop is visible during playtesting; a shipping
idle cadence would push them longer. How **many** expeditions you can run at once is set by the
**Barracks**.

### Energy as the pacing gate

Each expedition costs **energy** up front. Energy has a cap and regenerates slowly over real
time (and offline) — both scale with the **Keep**. Energy is the **rate limiter** of the whole
game: it is what stops a player from grinding infinitely in one sitting and is the main reason
to come back later. It is *not* a paywall — there is no way to buy energy — it is purely a
pacing tool.

### Recommended power & the encounter

Each level defines an **encounter** — its sequence of enemy waves — plus a **recommended
power** value. Recommended power is purely a cosmetic **UI hint / badge**; it no longer feeds
the pre-send preview (now the empirical win rate from 31 real simulator runs) and does not gate
entry or decide outcomes. The true difficulty lives in the actual enemies and
their abilities, resolved by the simulation (see Combat above). A region's flavour still hints
at the matchup (Emberforge tells you to "bring water"), nudging you toward the right elements.

### Risk / reward

Because the outcome is a real fight, **under-leveled runs are a gamble, not a wall** — you can
attempt any unlocked level, you just might lose. On a **win** you get the full reward (gold,
champion XP, a chance at scrolls, and the one-time first-clear bonus), and the level is marked
**cleared**. On a **loss** you still get a small consolation of gold and a little XP but **no
scroll rewards and no clear**. So reaching for a too-hard level is a genuine bet: a clutch win
can leapfrog your progression, while a loss burns energy and time for a fraction of the payout
— and now you can **watch the replay** to learn exactly why it went the way it did.

### Player decisions

- **Which level to farm.** Deeper levels cost more energy and take longer but pay far more per
  run and have much better scroll odds. The optimal farm depends on your current roster.
- **Safe farm vs. risky reach.** Grind a level you reliably clear, or gamble energy on the
  boss for a chance at a big jump (and the next region)?
- **Team composition for the matchup.** As in Champions above — the right element can turn a
  coin-flip into a near-sure thing.

> **Extension point:** Regions and their levels are data objects in
> `src/app/game/data/world.data.ts`. Add new levels/regions below the existing ones; the
> run/resolution logic does not change. Keep the full stat table in the
> [Systems Reference](systems-reference.md) in sync.

---

## 8. Relics — gear & the endgame farm

**Relics** are the deep optimization layer that ascension only hinted at: equippable gear
that drops from expeditions and lets you sculpt each champion's stats piece by piece. Where
leveling and ascension raise a champion along fixed rails, relics are the open-ended,
RNG-driven **endgame farm** — there is always a slightly better piece to chase, roll, and
fine-tune. This is the system players sink the most hours into once a champion is built.

### Six slots per champion

Every champion has **six equip slots**, each a different relic type — **Weapon 🗡️,
Gauntlet 🧤, Helm ⛑️, Chestplate 🛡️, Boots 🥾, Banner 🚩**. Odd slots have a **fixed**
main stat (Weapon → flat ATK, Helm → flat DEF, Boots → flat HP); the even slots roll their
main stat from a menu (percentages, crit, or speed), so *where* a stat can appear is part of
the puzzle. You manage relics in a dedicated **Relics tab** and equip them per champion from
the champion-detail screen, which shows the six-slot grid and a live summary of the
champion's active sets, resonance, and crit.

### Main stat, substats, rarity & leveling

Each relic has one **main stat** (fixed by slot) and up to **four substats** rolled from
the full stat pool. A relic's **rarity (1–5★)** decides how many substats it *starts* with
(a 5★ starts with all four; a 1★ starts with none), so high-rarity drops are the chase.
**Leveling** a relic (0 → +15) grows its main stat smoothly and, at every third level,
either **adds a new substat** (until it has four) or **upgrades an existing one** — so a
relic improves both predictably (main stat) and through happy RNG (which substat grows). A
champion fully kitted in high-rarity, maxed relics is dramatically stronger than its bare
stat line, which is exactly why gear is the long-tail goal.

### Sets — commit slots for a payoff

Relics belong to **sets**, and equipping enough matching pieces grants a bonus that
**stacks**. Two-piece sets are focused stat boosts (Fury → ATK, Bulwark → DEF, Vigor → HP,
Tempest → SPD, Precision → crit rate, Savagery → crit damage); four-piece sets are
build-defining: **Ruin** (a big raw-ATK spike), **Bloodthirst** (lifesteal — the champion
heals for a share of the damage it deals, turning a damage dealer into its own sustain), and
**Bastion** (heavy DEF + HP for a frontline wall). Choosing *which* set to commit slots to —
and whether to run two 2-piece sets or one 4-piece — is a core build decision.

### Elemental Resonance — the signature twist

The unique mechanic that ties relics back to the game's elements: **Resonance** rewards
equipping relics whose element **matches the champion's own**. Match two, four, or all six,
and the champion gains escalating **all-stat** bonuses (the full six-match also adds crit
rate). This creates a deliberate tension with set bonuses — chasing a powerful 4-piece set
pulls you toward mixed elements, while going all-on-element trades that flexibility for a
broad, every-stat lift. There is no single "correct" answer, which is the point.

### How relics reach the fight

Relics feed the **same deterministic simulation** as everything else (see Combat above):
their flat and percentage stats, crit rate, crit damage, and lifesteal are folded into a
champion's real combat stats *before* the fight is simulated, stacking on top of level,
ascension, and the Combat Spires buff. The simulator honors per-champion crit and lifesteal,
so a crit-built or lifesteal-built champion genuinely plays differently in the replay. The
at-a-glance **power** rating and the champion-detail stat tiles now reflect equipped gear, so
the effect of a new relic is immediately visible.

### Player decisions (where the depth is)

- **Which set, and how many pieces.** Two themed 2-piece sets for flexibility, or commit
  four slots to a build-defining bonus like Bloodthirst or Bastion?
- **Sets vs. Resonance.** Maximize a set, or go on-element for the all-stat Resonance lift?
- **Where to spend Cores and Essence.** Level the relics on your core team first, salvage
  the rest, and reroll substats only on pieces worth perfecting (below).
- **What to farm.** Bosses drop guaranteed, higher-rarity relics of the region's element —
  so *which* region you farm shapes both the elements and the quality of gear you pull.

> **Extension point:** Relic stats, sets, rarity scaling, drop weights, and the Cores/Essence
> economy are all data in `src/app/game/data/relics.data.ts`; the pure generation/leveling/
> aggregation logic is `src/app/game/gear.ts`. Exact values live in the
> [Systems Reference](systems-reference.md). Extra-turn (Frenzy) and counterattack (Vengeance)
> sets, and tying relics to a Blacksmith/Armory/Enchanter building, are still on the
> [Roadmap](roadmap.md).

---

## 9. Economy & Resources

Resources drive everything. Each has a distinct job, and the tension between them is
where economic decisions come from.

| Resource          | Earned from                                  | Spent on                                  | Role in the loop                                    |
| ----------------- | -------------------------------------------- | ----------------------------------------- | --------------------------------------------------- |
| **Gold**          | Expeditions; the Vault's passive trickle     | Castle upgrades; leveling relics          | The power-progression currency (the "treadmill").   |
| **Mystic Scrolls**| Starting stock; expedition rewards           | Summoning champions                       | The collection currency (the gacha chase).          |
| **Shards**        | Duplicate pulls (per champion)               | Ascending that champion                   | The build-depth currency; champion-specific.        |
| **Enhancement Cores 🔩** | Expedition wins (more from bosses)    | Leveling up relics (with gold)            | The gear-progression currency; the relic treadmill. |
| **Essence 🟣**    | Salvaging unwanted relics                    | Rerolling a relic's substats              | The gear-refinement currency; fuels min-maxing.     |
| **Energy**        | Regenerates over time (and offline)          | Starting an expedition                    | The pacing gate / rate limiter; not spendable elsewhere. |

The key economic tension: **expeditions are the only meaningful source of scrolls, Cores, and
relics, and the main source of gold** (the Vault adds a slow passive gold trickle), and
expeditions are gated by energy. So energy budgets *all* progress, gold flows into castle
power and relic levels, scrolls flow into the roster, and Cores flow into gear. A player
constantly weighs "more roster" (scrolls → summon) against "more power" (gold → castle, gold +
Cores → relics), while energy decides how fast any of it can happen.

The two **gear resources** form their own small loop: **Cores** (from wins, especially bosses)
level relics up, while **Essence** is created by **salvaging** relics you don't want and spent
to **reroll** substats on the ones you do — so the flood of junk drops from farming becomes the
fuel for perfecting your keepers.

The game starts the player with a stock of scrolls, no gold, a single starter champion, and
full energy, so the very first action available is to summon. Exact starting values and
formulas are in the [Systems Reference](systems-reference.md).

---

## 10. Progression & the Castle

Progression has two intertwined tracks: champions get stronger, and the **Castle** — your home
base — gets stronger.

### Champion auto-leveling and per-star caps

Champions gain XP from every expedition they were part of (full XP on a win, a fraction on a
loss) and **auto-level** when they cross the XP threshold. There is no manual "level up" button
and no XP items to manage — leveling is a passive consequence of playing the loop.

Crucially, **a champion's max level is set by its star tier**: each star unlocks ten more
levels (3★ → 30, 4★ → 40, 5★ → 50, 6★ → 60). XP that would push a champion past its current cap
is held back — to climb higher you must **ascend** (below). This ties the two progression
tracks together: leveling alone plateaus, and you advance past the wall by spending shards. The
XP curve is deliberately steep, so reaching a 60-cap champion is a genuine long-term grind.

### Ascension gated at the level cap

Ascension (spending a champion's shards to add a star) now requires the champion to be **at its
current level cap**. You can't ascend a freshly summoned champion to skip the climb — you level
it to the wall, then ascend to raise the wall and resume leveling. This makes each star a
deliberate, earned step rather than a shortcut. (The shard economy itself is unchanged; see
Acquisition & Ascension above.)

### The Castle treadmill

Gold is spent on **Castle buildings**. Every building exists from the start at level 1 and is
upgraded with gold; cost grows geometrically per level. There are four:

- **The Keep 🏰 — the master building.** It absorbs the old single "guild level" role: each
  Keep level raises the **energy cap**, **energy regen rate**, and a **global reward
  multiplier** (every expedition payout scales up). It is also the **pacing spine** of the
  whole game: **no other building may exceed the Keep's level**, and **world-map regions unlock
  at Keep thresholds**. The Keep is the single dial that paces an intentionally years-long
  game.
- **Barracks ⚔️.** Raises your **party size** (3 up to 5) and how many **expeditions you can
  run at once** (up to 5).
- **Combat Spires 🗼.** A permanent **account-wide stat boost** — every champion's ATK, DEF,
  HP, and SPD scales up per Spires level, applied to every fight.
- **Vault 🪙.** Generates **passive gold** over time, with offline catch-up — a slow trickle
  that rewards just owning the building.

Because the Keep caps the others, you can't rush one building ahead; you pace the Keep, then
fill in the rest behind it. The reward multiplier in particular compounds with champion
leveling — stronger champions clear deeper regions, the multiplier inflates those richer
payouts, and both tracks accelerate together. Exact costs and per-level values are in the
[Systems Reference](systems-reference.md).

### Player decisions

- **Which building next.** Gold is finite per session — push the Keep (more energy, richer
  payouts, the next region) or invest behind it in Barracks (more/wider runs), Spires (raw
  power), or Vault (passive income)?
- **Roster vs. castle.** Gold only buys buildings, but scrolls (which build the roster) drop
  from the same expeditions — so prioritising harder levels (better scroll odds) vs. cheaper
  levels (more runs per energy) shapes both tracks.
- **When to push.** Bank gold for the next Keep level (and the region it unlocks), or spend now
  to clear a level you are currently failing?

---

## 11. MVP — Scope & Non-Goals

### In scope (built and verified working)

- Gacha summoning with weighted rates, **pity**, and **duplicate → shard** grants.
- Roster of champions with elements, rarities, roles, stats, growth, a **passive**, and
  **3 abilities** each.
- **Ascension**: spend per-champion shards to raise star tiers and stats (capped), gated behind
  reaching the champion's current per-star **level cap**.
- Party assembly (size set by the **Barracks**, 3→5) and **timed, idle expeditions** across a
  **world map** of regions and multi-wave levels ending in bosses, with several runs at once.
- A **deterministic, seeded turn-based combat simulator** (ATB turn order, crits, DEF
  mitigation, elemental matchups, DoTs/buffs/debuffs/shields/heals, enemies that fight back,
  HP carrying between waves), with a pre-send power-vs-recommended **preview** estimate.
- A **combat replay viewer** (HP bars, crit/elemental tags, battle log, play/pause/speed/skip,
  Victory/Defeat) plus **Recent Results** and a champion-detail modal (abilities + ascension).
- Run resolution from the simulated outcome: gold, **auto-leveling** champion XP, scroll rewards,
  and **relic + Enhancement Core drops** (more, higher-rarity from bosses).
- A **relics (gear)** system — six equip slots per champion, main + up to four substats, rarity
  (1–5★), leveling (+0→+15 with substat rolls), nine **sets** (incl. lifesteal/tank 4-piece sets),
  and **Elemental Resonance**; relic stats/crit/lifesteal feed the same combat simulator.
- Economy of **gold, scrolls, shards, Enhancement Cores, Essence, energy** with energy regen and
  a passive gold Vault. Cores level relics (with gold); Essence (from salvaging) rerolls substats.
- **Castle** home base — four buildings (Keep, Barracks, Combat Spires, Vault) on a gold
  treadmill, with the Keep as the master gate that paces regions and caps the others.
- **Save/load** to `localStorage` (save version 5, adding relics/Cores/Essence with a graceful
  no-wipe migration from older saves) with **offline progress**, autosave, and save-on-hide.
- A polished, emoji-driven dark "guild hall" UI (Tailwind) with tabs (Castle / Expeditions /
  Champions / Relics / Summon / Dev) and an activity log.

### Deliberate non-goals (for now)

These are intentionally **out of the current MVP** to keep it focused — not oversights:

- **No advanced relic sets or gear-from-buildings (yet).** The relics (gear) system ships now,
  but extra-turn (Frenzy) / counterattack (Vengeance) sets, and crafting/forging relics from a
  Blacksmith/Armory/Enchanter building, are deferred — relics currently drop from combat and are
  managed in the Relics tab.
- **No champion merge/fusion.** Duplicates convert to shards rather than stacking copies.
- **No manual mid-fight control.** Combat is fully simulated and watchable, but you never
  directly control a champion's actions — the priority-based ability AI does.
- **No multiplayer / arena / leaderboards.** Everything is single-player and client-side; the
  first feature needing a backend is deferred to a later phase.
- **No real-money monetization.** By pillar, the economy is fair and generous.
- **No big-number library.** Native JS numbers are sufficient until a prestige system (if ever)
  makes them explode.

---

## 12. What's Next

The conceptual designs for upcoming systems — **advanced relic sets** (extra-turn Frenzy,
counterattack Vengeance) and tying relics to **gear-crafting buildings**, the **remaining castle
buildings**, per-champion **skill trees**, an in-game **encyclopedia**, **multi-stage raids**,
and later an async **arena** plus the **mobile/Capacitor** build with expedition-complete
notifications — live in the [Roadmap](roadmap.md). The core **gear/relics** system (the intended
endgame farm) is now built — see Relics above. When a planned system is built, move its design
detail into this document under the appropriate section above.

---

## Related documents

- [Systems Reference](systems-reference.md) — exact formulas, rates, costs, and content tables.
- [Roadmap](roadmap.md) — Phase 2/3 plans and the mobile build.
