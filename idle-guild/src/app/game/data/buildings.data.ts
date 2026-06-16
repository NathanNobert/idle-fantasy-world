// Castle buildings — the meta-progression spine. Every building exists from
// the start at level 1 and is upgraded with gold. The Keep is the master
// building: no other building may exceed the Keep's level, and regions on the
// world map unlock at Keep thresholds. This is the lever that paces the whole
// (intentionally years-long) game, so costs grow geometrically.
//
// Effect math lives here as pure functions so the store stays orchestration.

import { BuildingDef, BuildingId } from '../models';

export const BUILDINGS: BuildingDef[] = [
  {
    id: 'keep',
    name: 'The Keep',
    emoji: '🏰',
    blurb: 'The heart of your castle.',
    effect: 'Raises energy cap & regen, boosts all expedition rewards, and unlocks higher building tiers and new regions.',
    maxLevel: 20,
    baseCost: 200,
    costGrowth: 1.85,
  },
  {
    id: 'barracks',
    name: 'Barracks',
    emoji: '⚔️',
    blurb: 'Where your champions muster.',
    effect: 'Increases party size (up to 5) and the number of expeditions you can run at once.',
    maxLevel: 12,
    baseCost: 500,
    costGrowth: 2.9,
  },
  {
    id: 'spires',
    name: 'Combat Spires',
    emoji: '🗼',
    blurb: 'Monuments that empower every hero.',
    effect: 'Grants a permanent account-wide boost to all champions’ ATK, DEF, HP & SPD.',
    maxLevel: 25,
    baseCost: 800,
    costGrowth: 3.3,
  },
  {
    id: 'vault',
    name: 'Vault',
    emoji: '🪙',
    blurb: 'Your treasury works while you sleep.',
    effect: 'Passively generates gold over time, even while you are away.',
    maxLevel: 20,
    baseCost: 400,
    costGrowth: 1.7,
  },
];

export const BUILDINGS_BY_ID: Record<BuildingId, BuildingDef> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
) as Record<BuildingId, BuildingDef>;

/** Gold cost to upgrade a building from `level` to `level + 1`. */
export function buildingUpgradeCost(def: BuildingDef, level: number): number {
  return Math.floor(def.baseCost * Math.pow(def.costGrowth, level - 1));
}

// ---- Keep effects (absorb the old "guild level" role) ----
export const keepEnergyCap = (keep: number) => 80 + (keep - 1) * 15;
export const keepRegenPerSec = (keep: number) => 0.15 + (keep - 1) * 0.03;
export const keepRewardMult = (keep: number) => 1 + (keep - 1) * 0.08;

// ---- Barracks effects ----
/** Party size: 3 at L1, +1 every 3 levels, hard cap 5. */
export const partySizeFor = (barracks: number) => Math.min(5, 3 + Math.floor((barracks - 1) / 3));
/** Concurrent expeditions: 1 at L1, +1 every 2 levels, capped at 5. */
export const concurrentRunsFor = (barracks: number) =>
  Math.min(5, 1 + Math.floor((barracks - 1) / 2));

// ---- Combat Spires effect ----
/** Account-wide stat multiplier: +2% per Spires level. */
export const spiresStatMult = (spires: number) => 1 + spires * 0.02;

// ---- Vault effect ----
/** Passive gold per second: 0.5 × Vault level. */
export const vaultGoldPerSec = (vault: number) => vault * 0.5;
