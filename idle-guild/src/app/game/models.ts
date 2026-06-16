// Core domain models for the idle guild game.
// Data files (champions, dungeons, enemies, gacha) describe *definitions*; the
// player's save holds *instances* (a champion you own) and runtime state.

export type Element = 'fire' | 'water' | 'wood' | 'light' | 'dark';
export type Rarity = 1 | 2 | 3 | 4 | 5;

export interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

// ---------------------------------------------------------------- abilities
export type AbilityKind = 'attack' | 'skill' | 'ultimate';

/** Who an ability targets. The simulator resolves these to concrete units. */
export type TargetMode =
  | 'enemy' // a single living enemy (focus the front-most)
  | 'enemy-lowest' // living enemy with the lowest current HP (execute/finish)
  | 'all-enemies'
  | 'ally-lowest' // living ally with the lowest HP fraction (heals/shields)
  | 'all-allies'
  | 'self';

export type EffectType = 'damage' | 'heal' | 'shield' | 'buff' | 'debuff';
export type StatusStat = 'atk' | 'def' | 'spd';
export type DotKind = 'burn' | 'poison' | 'bleed';

export interface AbilityEffect {
  type: EffectType;
  /** damage/heal/shield: multiple of the caster's ATK (e.g. 1.8). */
  power?: number;
  /** buff/debuff: which stat it changes. */
  stat?: StatusStat;
  /** buff/debuff: signed fraction, e.g. +0.3 (buff) or -0.25 (debuff). */
  amount?: number;
  /** status / shield lifetime, in the caster's turns. */
  duration?: number;
  /** if set, a damage effect also applies this damage-over-time. */
  dot?: DotKind;
  /** dot: per-turn damage as a multiple of caster ATK. */
  dotPower?: number;
}

export interface Ability {
  id: string;
  name: string;
  kind: AbilityKind;
  target: TargetMode;
  cooldown: number; // in the caster's turns; a basic attack is 0
  canCrit: boolean;
  effects: AbilityEffect[];
  desc: string;
}

export type PassiveId =
  | 'cinderheart'
  | 'thornmail'
  | 'chainshot'
  | 'tidemend'
  | 'reap'
  | 'overgrowth'
  | 'dawnward'
  | 'dread'
  | 'none';

export interface Passive {
  id: PassiveId;
  name: string;
  desc: string;
}

// ---------------------------------------------------------------- champions
/** A champion as designed (shared template). Lives in data files. */
export interface ChampionDef {
  id: string;
  name: string;
  element: Element;
  rarity: Rarity;
  role: string;
  base: BaseStats;
  growth: number; // per-level stat growth fraction, e.g. 0.06
  emoji: string; // placeholder "art" — used when `image` is not set
  image?: string; // optional portrait served from /public (e.g. 'champions/mage.png'); falls back to emoji
  passive: Passive;
  abilities: Ability[]; // [attack, skill, ultimate]
}

/** A champion the player owns. One instance per champion; dupes feed `stars`. */
export interface ChampionInstance {
  uid: string;
  defId: string;
  level: number;
  xp: number;
  stars: number; // ascension tier; starts at the def's rarity, capped at MAX_STARS
}

// ---------------------------------------------------------------- enemies
export interface EnemyDef {
  id: string;
  name: string;
  emoji: string;
  element: Element;
  base: BaseStats;
  abilities: Ability[];
  passive?: Passive;
}

/** One wave of an expedition; enemies are fought together, waves in sequence. */
export interface EnemyWave {
  enemies: { defId: string; level: number }[];
}

// ---------------------------------------------------------------- world map
export interface LevelRewards {
  gold: [number, number]; // [min, max] before multipliers
  champXp: number; // granted to each participating champion
  scrollChance: number; // 0..1 chance to drop 1 scroll
  scrollBonus: number; // guaranteed scrolls
}

/** A single fightable node within a region. Levels are cleared in order; the
 *  final level of a region is its boss. */
export interface MapLevel {
  id: string;
  name: string;
  isBoss: boolean;
  recommendedPower: number; // rough team-power target, for the preview estimate
  durationMs: number;
  energyCost: number;
  rewards: LevelRewards;
  firstClearScrolls?: number; // one-time bonus the first time the level is cleared
  encounter: EnemyWave[];
}

/** A place on the world map: an ordered run of levels ending in a boss. */
export interface Region {
  id: string;
  name: string;
  description: string;
  element: Element; // dominant element, for the UI hint
  emoji: string;
  requiredKeepLevel: number; // Keep level needed before the region is visitable
  levels: MapLevel[];
}

// ---------------------------------------------------------------- castle
export type BuildingId = 'keep' | 'barracks' | 'spires' | 'vault';

/** A castle building the player upgrades. Levels drive game-wide effects. */
export interface BuildingDef {
  id: BuildingId;
  name: string;
  emoji: string;
  blurb: string; // one-line identity
  effect: string; // human-readable description of what leveling does
  maxLevel: number;
  baseCost: number; // gold cost of the first upgrade
  costGrowth: number; // multiplicative cost growth per level
}

// ---------------------------------------------------------------- combat log
/** Snapshot of a unit at the moment it enters the fight (drives the viewer). */
export interface CombatUnit {
  id: string; // unique within this fight
  name: string;
  emoji: string;
  image?: string; // optional portrait path (party units); falls back to emoji
  element: Element;
  side: 'party' | 'enemy';
  hpMax: number;
}

/** Replay events, in order. The viewer reconstructs HP bars by applying them. */
export type CombatEvent =
  | { type: 'wave'; index: number; total: number; units: CombatUnit[] }
  | { type: 'cast'; unitId: string; ability: string; kind: AbilityKind; targetIds: string[] }
  | { type: 'damage'; unitId: string; amount: number; crit: boolean; advantage: number }
  | { type: 'heal'; unitId: string; amount: number }
  | { type: 'shield'; unitId: string; amount: number }
  | { type: 'status'; unitId: string; label: string; good: boolean }
  | { type: 'dot'; unitId: string; amount: number; dot: DotKind }
  | { type: 'passive'; unitId: string; label: string }
  | { type: 'death'; unitId: string }
  | { type: 'end'; win: boolean };

export interface CombatResult {
  win: boolean;
  turns: number;
  party: CombatUnit[]; // initial party units
  events: CombatEvent[];
}

// ---------------------------------------------------------------- runs
/** An in-progress expedition. The combat is simulated (seeded) when the run
 *  starts, so the outcome is fixed and watchable; rewards apply at endTime. */
export interface ActiveRun {
  id: string;
  levelId: string;
  teamUids: string[];
  startTime: number;
  endTime: number;
  successChance: number; // empirical win rate (preview Monte-Carlo) at send time
  seed: number;
  result: CombatResult;
}

export interface RunOutcome {
  gold: number;
  scrolls: number;
  champXp: number;
  cores?: number; // Enhancement Cores earned
  relics?: number; // number of relics dropped
}

/** Per-champion XP/level breakdown for a finished run's summary. */
export interface RunMember {
  defId: string;
  name: string;
  emoji: string;
  image?: string; // optional portrait path; falls back to emoji
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
  cap: number; // level cap at the champion's star tier
}

/** A finished expedition kept for replay/review. */
export interface CompletedRun {
  id: string;
  levelId: string;
  levelName: string;
  emoji: string;
  win: boolean;
  finishedAt: number;
  result: CombatResult;
  rewards: RunOutcome;
  members?: RunMember[]; // per-champion XP/level breakdown (added v6)
  droppedRelics?: Relic[]; // relics this run dropped, snapshot at drop time (v6)
}

// ---------------------------------------------------------------- relics (gear)
/** Every stat a relic can grant. Flat stats add raw points; `*Pct` and crit
 *  stats are stored as percentage POINTS (e.g. 8 = +8%). */
export type GearStatId =
  | 'hpFlat'
  | 'atkFlat'
  | 'defFlat'
  | 'spdFlat'
  | 'hpPct'
  | 'atkPct'
  | 'defPct'
  | 'critRate'
  | 'critDmg';

/** Six equip slots per champion (Summoners-War layout). */
export type GearSlot = 1 | 2 | 3 | 4 | 5 | 6;

export type RelicSetId =
  | 'fury'
  | 'bulwark'
  | 'vigor'
  | 'tempest'
  | 'precision'
  | 'savagery'
  | 'ruin'
  | 'bloodthirst'
  | 'bastion';

export interface RelicStat {
  id: GearStatId;
  value: number;
}

/** A single equippable relic the player owns. */
export interface Relic {
  id: string;
  slot: GearSlot;
  setId: RelicSetId;
  element: Element;
  rarity: number; // 1..5 — sets how many substats it starts with
  level: number; // 0..15 — every +3 rolls a substat
  main: RelicStat;
  subs: RelicStat[];
  equippedTo: string | null; // champion uid, or null if in the vault
}

// ---------------------------------------------------------------- gacha
export interface GachaPull {
  def: ChampionDef;
  isNew: boolean; // first copy of this def (a brand-new champion)
  fromPity: boolean;
  shardsGained: number; // >0 when it was a duplicate
}
