// Relics — the gear system. A relic is one of 6 slotted pieces on a champion;
// it has a main stat (fixed by slot), up to 4 rolled substats, an element, a
// set (stacking bonuses), a rarity (how many substats it starts with) and a
// level 0..15 (every +3 rolls a substat). This file is pure DATA + ranges;
// generation/aggregation logic lives in gear.ts.

import { GearSlot, GearStatId, RelicSetId } from '../models';

export const GEAR_SLOTS: GearSlot[] = [1, 2, 3, 4, 5, 6];
export const MAX_RELIC_LEVEL = 15;
export const MAX_RELIC_RARITY = 5;

// ---- per-stat metadata ----
// `pct` stats (incl. crit) are stored as percentage points. mainBase/mainMax
// are the main-stat value at +0 and +15 for a 5★ relic (scaled by rarity);
// sub is the [min,max] of a single substat roll (applied at creation and each +3).
export interface StatMeta {
  label: string;
  short: string;
  pct: boolean;
  mainBase: number;
  mainMax: number;
  sub: [number, number];
}

export const STAT_META: Record<GearStatId, StatMeta> = {
  hpFlat: { label: 'HP', short: 'HP', pct: false, mainBase: 120, mainMax: 1800, sub: [60, 180] },
  atkFlat: { label: 'ATK', short: 'ATK', pct: false, mainBase: 12, mainMax: 160, sub: [6, 18] },
  defFlat: { label: 'DEF', short: 'DEF', pct: false, mainBase: 12, mainMax: 160, sub: [6, 18] },
  spdFlat: { label: 'SPD', short: 'SPD', pct: false, mainBase: 4, mainMax: 42, sub: [1, 6] },
  hpPct: { label: 'HP %', short: 'HP%', pct: true, mainBase: 5, mainMax: 63, sub: [3, 8] },
  atkPct: { label: 'ATK %', short: 'ATK%', pct: true, mainBase: 5, mainMax: 63, sub: [3, 8] },
  defPct: { label: 'DEF %', short: 'DEF%', pct: true, mainBase: 5, mainMax: 63, sub: [3, 8] },
  critRate: { label: 'Crit Rate', short: 'CR', pct: true, mainBase: 4, mainMax: 58, sub: [2, 6] },
  critDmg: { label: 'Crit Dmg', short: 'CD', pct: true, mainBase: 4, mainMax: 80, sub: [3, 7] },
};

// ---- which main stats each slot can roll ----
// Odd slots are fixed flat stats; even slots roll a % / crit main.
export const SLOT_MAIN_OPTIONS: Record<GearSlot, GearStatId[]> = {
  1: ['atkFlat'],
  2: ['atkPct', 'defPct', 'hpPct', 'critRate', 'critDmg', 'spdFlat'],
  3: ['defFlat'],
  4: ['atkPct', 'defPct', 'hpPct'],
  5: ['hpFlat'],
  6: ['atkPct', 'defPct', 'hpPct', 'spdFlat'],
};

export const SLOT_NAME: Record<GearSlot, string> = {
  1: 'Weapon',
  2: 'Gauntlet',
  3: 'Helm',
  4: 'Chestplate',
  5: 'Boots',
  6: 'Banner',
};

export const SLOT_EMOJI: Record<GearSlot, string> = {
  1: '🗡️',
  2: '🧤',
  3: '⛑️',
  4: '🛡️',
  5: '🥾',
  6: '🚩',
};

// ---- substat pool (everything except SPD% which doesn't exist as a stat) ----
export const SUBSTAT_POOL: GearStatId[] = [
  'hpFlat',
  'atkFlat',
  'defFlat',
  'spdFlat',
  'hpPct',
  'atkPct',
  'defPct',
  'critRate',
  'critDmg',
];

// ---- set definitions ----
// Bonus values are percentage points. lifesteal heals the attacker for that %
// of damage dealt. A set stacks: N matching pieces = floor(N / pieces) copies.
export type BonusKey = 'atkPct' | 'defPct' | 'hpPct' | 'spdPct' | 'critRate' | 'critDmg' | 'lifesteal';

export interface RelicSetDef {
  id: RelicSetId;
  name: string;
  pieces: 2 | 4;
  color: string; // hex for UI accents
  desc: string;
  bonus: Partial<Record<BonusKey, number>>;
}

export const RELIC_SETS: RelicSetDef[] = [
  { id: 'fury', name: 'Fury', pieces: 2, color: '#ff6b4a', desc: '+15% ATK', bonus: { atkPct: 15 } },
  { id: 'bulwark', name: 'Bulwark', pieces: 2, color: '#5fa8ff', desc: '+18% DEF', bonus: { defPct: 18 } },
  { id: 'vigor', name: 'Vigor', pieces: 2, color: '#5fd86b', desc: '+18% HP', bonus: { hpPct: 18 } },
  { id: 'tempest', name: 'Tempest', pieces: 2, color: '#8be0ff', desc: '+15% SPD', bonus: { spdPct: 15 } },
  { id: 'precision', name: 'Precision', pieces: 2, color: '#ffd24a', desc: '+12% Crit Rate', bonus: { critRate: 12 } },
  { id: 'savagery', name: 'Savagery', pieces: 2, color: '#ff8aa0', desc: '+30% Crit Dmg', bonus: { critDmg: 30 } },
  { id: 'ruin', name: 'Ruin', pieces: 4, color: '#ff4d4d', desc: '+35% ATK', bonus: { atkPct: 35 } },
  {
    id: 'bloodthirst',
    name: 'Bloodthirst',
    pieces: 4,
    color: '#c0436b',
    desc: 'Lifesteal: heal 25% of damage dealt',
    bonus: { lifesteal: 25 },
  },
  {
    id: 'bastion',
    name: 'Bastion',
    pieces: 4,
    color: '#6fb1ff',
    desc: '+25% DEF & +20% HP',
    bonus: { defPct: 25, hpPct: 20 },
  },
];

export const RELIC_SETS_BY_ID: Record<RelicSetId, RelicSetDef> = Object.fromEntries(
  RELIC_SETS.map((s) => [s.id, s]),
) as Record<RelicSetId, RelicSetDef>;

// ---- rarity → number of substats a relic STARTS with (leveling adds up to 4) ----
export function startingSubCount(rarity: number): number {
  return Math.max(0, Math.min(4, rarity - 1));
}

/** Scales a 5★ main-stat value down for lower rarities (5★ = 1.0, 1★ = 0.6). */
export function rarityFactor(rarity: number): number {
  return 0.5 + 0.1 * rarity;
}

// ---- economy ----
/** Gold + Cores to take a relic from `level` to `level + 1`. */
export function relicUpgradeCost(level: number, rarity: number): { gold: number; cores: number } {
  const gold = Math.floor((40 + level * 35) * rarityFactor(rarity) * (1 + level * 0.15));
  const cores = 1 + Math.floor(level / 3);
  return { gold, cores };
}

/** Essence gained by salvaging a relic. */
export function salvageEssence(rarity: number, level: number): number {
  return rarity * 2 + level;
}

/** Essence to reroll a single substat's value. */
export function rerollCost(rarity: number): number {
  return 6 + rarity * 3;
}

// ---- drop rarity weights (sum need not be 1; normalized at roll time) ----
// Normal levels lean low; bosses lean high. Index 0..4 => rarity 1..5.
export const NORMAL_RARITY_WEIGHTS = [40, 32, 18, 8, 2];
export const BOSS_RARITY_WEIGHTS = [8, 22, 34, 24, 12];
