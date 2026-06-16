// Pure relic logic: generation, leveling/rolling, and aggregation of equipped
// relics into combat modifiers. No Angular, no GameStore. Randomness is taken
// as an injected `rand` fn (the store passes Math.random) so this stays testable
// and keeps the deterministic combat simulator separate.

import { BaseStats, Element, GearSlot, GearStatId, Relic } from './models';
import { BASE_CRIT_CHANCE, CRIT_DAMAGE } from './combat';
import {
  BonusKey,
  RELIC_SETS,
  RELIC_SETS_BY_ID,
  RelicSetDef,
  SLOT_MAIN_OPTIONS,
  STAT_META,
  SUBSTAT_POOL,
  rarityFactor,
  startingSubCount,
} from './data/relics.data';

type Rand = () => number;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const randInt = (rand: Rand, min: number, max: number) =>
  min + Math.floor(rand() * (max - min + 1));
const pick = <T>(rand: Rand, arr: T[]): T => arr[Math.floor(rand() * arr.length)];

/** Main-stat value for a relic of the given rarity at the given level. */
export function mainStatValue(id: GearStatId, rarity: number, level: number): number {
  const m = STAT_META[id];
  const v = lerp(m.mainBase, m.mainMax, level / 15) * rarityFactor(rarity);
  return m.pct ? Math.round(v) : Math.round(v);
}

function rollSub(rand: Rand, id: GearStatId): number {
  const [lo, hi] = STAT_META[id].sub;
  return randInt(rand, lo, hi);
}

/** Pick a substat id not already used by the main or existing subs. */
function freeSubId(rand: Rand, mainId: GearStatId, subs: { id: GearStatId }[]): GearStatId | null {
  const used = new Set<GearStatId>([mainId, ...subs.map((s) => s.id)]);
  const avail = SUBSTAT_POOL.filter((id) => !used.has(id));
  return avail.length ? pick(rand, avail) : null;
}

export interface RelicGenOpts {
  slot?: GearSlot;
  setId?: string;
  element?: Element;
  rarity?: number;
}

/** Build a fresh level-0 relic. The store assigns id + equippedTo. */
export function generateRelic(opts: RelicGenOpts, rand: Rand): Omit<Relic, 'id' | 'equippedTo'> {
  const slot = (opts.slot ?? ((randInt(rand, 1, 6) as GearSlot))) as GearSlot;
  const setId = (opts.setId ?? pick(rand, RELIC_SETS).id) as Relic['setId'];
  const element = opts.element ?? pick(rand, ['fire', 'water', 'wood', 'light', 'dark'] as Element[]);
  const rarity = opts.rarity ?? 1;

  const mainId = pick(rand, SLOT_MAIN_OPTIONS[slot]);
  const main = { id: mainId, value: mainStatValue(mainId, rarity, 0) };

  const subs: { id: GearStatId; value: number }[] = [];
  const count = startingSubCount(rarity);
  for (let i = 0; i < count; i++) {
    const id = freeSubId(rand, mainId, subs);
    if (!id) break;
    subs.push({ id, value: rollSub(rand, id) });
  }

  return { slot, setId, element, rarity, level: 0, main, subs };
}

/** Level a relic by one. Every +3 either adds a new substat (until 4) or
 *  upgrades a random existing one. Returns a new relic (immutable). */
export function upgradeRelic(relic: Relic, rand: Rand): Relic {
  const level = relic.level + 1;
  const subs = relic.subs.map((s) => ({ ...s }));
  if (level % 3 === 0) {
    if (subs.length < 4) {
      const id = freeSubId(rand, relic.main.id, subs);
      if (id) subs.push({ id, value: rollSub(rand, id) });
      else {
        const t = Math.floor(rand() * subs.length);
        subs[t].value += rollSub(rand, subs[t].id);
      }
    } else {
      const t = Math.floor(rand() * subs.length);
      subs[t].value += rollSub(rand, subs[t].id);
    }
  }
  const main = { id: relic.main.id, value: mainStatValue(relic.main.id, relic.rarity, level) };
  return { ...relic, level, main, subs };
}

/** Reroll one substat into a fresh (possibly different) stat — the Essence gamble. */
export function rerollSub(relic: Relic, index: number, rand: Rand): Relic {
  if (index < 0 || index >= relic.subs.length) return relic;
  const subs = relic.subs.map((s) => ({ ...s }));
  const others = subs.filter((_, i) => i !== index);
  const id = freeSubId(rand, relic.main.id, others) ?? subs[index].id;
  subs[index] = { id, value: rollSub(rand, id) };
  return { ...relic, subs };
}

// ---------------------------------------------------------------- aggregation
export interface RelicAggregate {
  flat: BaseStats;
  pct: { hp: number; atk: number; def: number; spd: number }; // percentage points
  critRate: number; // percentage points (added to base crit)
  critDmg: number; // percentage points (added to base crit damage)
  lifesteal: number; // percentage points
  sets: { def: RelicSetDef; count: number; activations: number }[];
  resonance: { match: number; tier: number; allPct: number; critRate: number };
}

/** Elemental Resonance — equipping pieces matching the champion's element. */
export function resonanceBonus(match: number): { tier: number; allPct: number; critRate: number } {
  if (match >= 6) return { tier: 3, allPct: 15, critRate: 6 };
  if (match >= 4) return { tier: 2, allPct: 9, critRate: 0 };
  if (match >= 2) return { tier: 1, allPct: 4, critRate: 0 };
  return { tier: 0, allPct: 0, critRate: 0 };
}

export function aggregateRelics(relics: Relic[], championElement: Element): RelicAggregate {
  const flat: BaseStats = { hp: 0, atk: 0, def: 0, spd: 0 };
  const pct = { hp: 0, atk: 0, def: 0, spd: 0 };
  let critRate = 0;
  let critDmg = 0;
  let lifesteal = 0;

  const addStat = (id: GearStatId, value: number) => {
    switch (id) {
      case 'hpFlat': flat.hp += value; break;
      case 'atkFlat': flat.atk += value; break;
      case 'defFlat': flat.def += value; break;
      case 'spdFlat': flat.spd += value; break;
      case 'hpPct': pct.hp += value; break;
      case 'atkPct': pct.atk += value; break;
      case 'defPct': pct.def += value; break;
      case 'critRate': critRate += value; break;
      case 'critDmg': critDmg += value; break;
    }
  };

  const addBonus = (key: BonusKey, value: number) => {
    switch (key) {
      case 'atkPct': pct.atk += value; break;
      case 'defPct': pct.def += value; break;
      case 'hpPct': pct.hp += value; break;
      case 'spdPct': pct.spd += value; break;
      case 'critRate': critRate += value; break;
      case 'critDmg': critDmg += value; break;
      case 'lifesteal': lifesteal += value; break;
    }
  };

  const setCounts: Record<string, number> = {};
  for (const r of relics) {
    addStat(r.main.id, r.main.value);
    for (const s of r.subs) addStat(s.id, s.value);
    setCounts[r.setId] = (setCounts[r.setId] ?? 0) + 1;
  }

  const sets: RelicAggregate['sets'] = [];
  for (const def of RELIC_SETS) {
    const count = setCounts[def.id] ?? 0;
    if (count <= 0) continue;
    const activations = Math.floor(count / def.pieces);
    if (activations > 0) {
      for (const [key, val] of Object.entries(def.bonus)) addBonus(key as BonusKey, val * activations);
    }
    sets.push({ def, count, activations });
  }

  const match = relics.filter((r) => r.element === championElement).length;
  const res = resonanceBonus(match);
  pct.hp += res.allPct;
  pct.atk += res.allPct;
  pct.def += res.allPct;
  pct.spd += res.allPct;
  critRate += res.critRate;

  return {
    flat,
    pct,
    critRate,
    critDmg,
    lifesteal,
    sets,
    resonance: { match, tier: res.tier, allPct: res.allPct, critRate: res.critRate },
  };
}

/** Apply a relic aggregate to a champion's base stats. */
export function gearedCombatStats(base: BaseStats, agg: RelicAggregate): BaseStats {
  return {
    hp: base.hp * (1 + agg.pct.hp / 100) + agg.flat.hp,
    atk: base.atk * (1 + agg.pct.atk / 100) + agg.flat.atk,
    def: base.def * (1 + agg.pct.def / 100) + agg.flat.def,
    spd: base.spd * (1 + agg.pct.spd / 100) + agg.flat.spd,
  };
}

export interface GearedCrit {
  critChance: number;
  critDamage: number;
  lifesteal: number;
}
export function gearedCrit(agg: RelicAggregate): GearedCrit {
  return {
    critChance: Math.max(0.01, Math.min(1, BASE_CRIT_CHANCE + agg.critRate / 100)),
    critDamage: CRIT_DAMAGE + agg.critDmg / 100,
    lifesteal: agg.lifesteal / 100,
  };
}

// ---------------------------------------------------------------- display
export function statLabel(id: GearStatId): string {
  return STAT_META[id].label;
}

/** e.g. "+8%" or "+120" depending on the stat. */
export function statValueLabel(stat: { id: GearStatId; value: number }): string {
  return STAT_META[stat.id].pct ? `+${stat.value}%` : `+${stat.value}`;
}

export function setName(setId: string): string {
  return RELIC_SETS_BY_ID[setId as Relic['setId']]?.name ?? setId;
}
