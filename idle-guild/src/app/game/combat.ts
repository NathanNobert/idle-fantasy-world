// Pure, deterministic combat math shared by the store, the preview, and the
// turn-based simulator (combat-sim.ts). No randomness lives here.

import { BaseStats, ChampionDef, ChampionInstance, Element, Rarity } from './models';

/** Absolute max level (a 6★ champion). Per-star caps gate the rest. */
export const MAX_LEVEL = 60;
/** Default party size at Barracks level 1; the Barracks raises the real cap. */
export const PARTY_SIZE = 3;
export const MAX_STARS = 6;

/** Level cap for a given star tier: 3★→30, 4★→40, 5★→50, 6★→60.
 *  A champion must reach its cap before it can ascend. */
export function levelCapForStars(stars: number): number {
  return Math.min(MAX_LEVEL, Math.max(1, stars) * 10);
}

// Combat tuning (used by the simulator).
export const BASE_CRIT_CHANCE = 0.15;
export const CRIT_DAMAGE = 1.6;
export const DEF_K = 600; // higher = DEF matters less

/** element -> the element it is strong against. */
const STRONG_AGAINST: Record<Element, Element> = {
  fire: 'wood',
  wood: 'water',
  water: 'fire',
  light: 'dark',
  dark: 'light',
};

/** Each star above the champion's natural rarity grants +12% to all stats. */
export function ascensionMultiplier(stars: number, rarity: Rarity): number {
  return 1 + Math.max(0, stars - rarity) * 0.12;
}

/** Shards needed to ascend from the given star tier to the next. */
export function ascensionCost(stars: number): number {
  return 40 + (stars - 3) * 20; // 3->4: 40, 4->5: 60, 5->6: 80
}

export function statsAtLevel(def: ChampionDef, level: number): BaseStats {
  const mult = 1 + def.growth * (level - 1);
  return {
    hp: def.base.hp * mult,
    atk: def.base.atk * mult,
    def: def.base.def * mult,
    spd: def.base.spd * mult,
  };
}

/** Stats including level growth AND ascension (stars). The single source of
 *  truth for a champion's real combat numbers. */
export function effectiveStats(def: ChampionDef, inst: ChampionInstance): BaseStats {
  const s = statsAtLevel(def, inst.level);
  const a = ascensionMultiplier(inst.stars ?? def.rarity, def.rarity);
  return { hp: s.hp * a, atk: s.atk * a, def: s.def * a, spd: s.spd * a };
}

/** A single scalar "power" rating from a stat block. */
export function powerFromStats(s: BaseStats): number {
  return Math.round(s.atk * 2 + s.def * 1.6 + s.hp * 0.12 + s.spd * 1.5);
}

/** A single scalar "power" rating — a rough at-a-glance strength estimate.
 *  Actual fight outcomes come from the simulator, not this number. */
export function championPower(def: ChampionDef, inst: ChampionInstance): number {
  return powerFromStats(effectiveStats(def, inst));
}

/** Elemental matchup. attacker strong -> 1.4, weak -> 0.7, neutral -> 1.0. */
export function elementMultiplier(attacker: Element, target: Element): number {
  if (STRONG_AGAINST[attacker] === target) return 1.4;
  if (STRONG_AGAINST[target] === attacker) return 0.7;
  return 1;
}

export function teamPower(
  members: { def: ChampionDef; inst: ChampionInstance }[],
  enemy: Element,
): number {
  return members.reduce(
    (sum, m) => sum + championPower(m.def, m.inst) * elementMultiplier(m.def.element, enemy),
    0,
  );
}

// NOTE: the old `successChance(power, recommended)` heuristic was removed. The
// pre-send odds are now the EMPIRICAL win rate of the real simulator across many
// seeds (see GameStore.previewRun), so the displayed % can't disagree with the
// outcome. `recommendedPower` survives only as a cosmetic strength hint.

/** XP required to advance from `level` to `level + 1`. Steeper than a linear
 *  curve so the climb to a 60-cap champion is a genuine long-term grind. */
export function xpToNext(level: number): number {
  return Math.floor(50 * Math.pow(level, 1.8));
}
