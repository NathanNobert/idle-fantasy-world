import { Injectable, computed, signal } from '@angular/core';
import {
  ActiveRun,
  BuildingId,
  ChampionDef,
  ChampionInstance,
  CompletedRun,
  Element,
  GachaPull,
  GearSlot,
  Relic,
  RunMember,
  RunOutcome,
} from './models';
import { CHAMPIONS, CHAMPIONS_BY_ID, STARTER_DEF_ID } from './data/champions.data';
import { LEVELS_BY_ID, REGIONS, REGION_OF_LEVEL, LEVEL_ORDER, WORLD_LEVELS } from './data/world.data';
import { ENEMIES_BY_ID } from './data/enemies.data';
import {
  BUILDINGS,
  BUILDINGS_BY_ID,
  buildingUpgradeCost,
  concurrentRunsFor,
  keepEnergyCap,
  keepRegenPerSec,
  keepRewardMult,
  partySizeFor,
  spiresStatMult,
  vaultGoldPerSec,
} from './data/buildings.data';
import { DUPE_SHARDS, GACHA_TABLE, PITY_THRESHOLD, SCROLL_COST_PER_PULL } from './data/gacha.data';
import {
  MAX_STARS,
  ascensionCost,
  effectiveStats,
  elementMultiplier,
  levelCapForStars,
  powerFromStats,
  xpToNext,
} from './combat';
import { CombatantInput, WaveInput, simulate } from './combat-sim';
import {
  aggregateRelics,
  gearedCombatStats,
  gearedCrit,
  generateRelic,
  rerollSub,
  upgradeRelic,
} from './gear';
import {
  BOSS_RARITY_WEIGHTS,
  MAX_RELIC_LEVEL,
  NORMAL_RARITY_WEIGHTS,
  relicUpgradeCost,
  rerollCost,
  salvageEssence,
} from './data/relics.data';

const SAVE_KEY = 'idle-guild-save-v1';
// v4: castle buildings replace the single guild level; the world map (regions +
// levels + bosses) replaces flat dungeons; champions have per-star level caps.
// v5: relics (gear) + Enhancement Cores + Essence resources.
// v6: completed runs carry a per-champion XP/level breakdown + dropped-relic
// snapshot (additive/optional — old recentResults just lack them).
const SAVE_VERSION = 6;
const TICK_MS = 250;
const AUTOSAVE_MS = 3000;

const STARTING_SCROLLS = 2;
const RECENT_RESULTS_CAP = 6;
// Enemies grow faster than champions (champs ~6%/level) so that simply
// out-leveling content can't trivialize it — bosses and new regions force you
// to gear/ascend, not just grind levels. Tune this single knob to dial overall
// difficulty: higher = harder, especially deeper into the world.
const ENEMY_GROWTH = 0.075;

type BuildingLevels = Record<BuildingId, number>;
const DEFAULT_BUILDINGS: BuildingLevels = { keep: 1, barracks: 1, spires: 1, vault: 1 };

interface SaveData {
  version: number;
  gold: number;
  scrolls: number;
  energy: number;
  roster: ChampionInstance[];
  shards: Record<string, number>;
  activeRuns: ActiveRun[];
  recentResults: CompletedRun[];
  clearedLevels: string[];
  buildings: BuildingLevels;
  relics: Relic[];
  cores: number;
  essence: number;
  pityCounter: number;
  totalPulls: number;
  savedAt: number;
}

@Injectable({ providedIn: 'root' })
export class GameStore {
  // ---- core state ----
  readonly gold = signal(0);
  readonly scrolls = signal(0);
  readonly energy = signal(0); // float; display floored
  readonly roster = signal<ChampionInstance[]>([]);
  readonly shards = signal<Record<string, number>>({}); // defId -> ascension shards
  readonly activeRuns = signal<ActiveRun[]>([]);
  readonly recentResults = signal<CompletedRun[]>([]);
  readonly clearedLevels = signal<string[]>([]); // ids of beaten world levels
  readonly buildings = signal<BuildingLevels>({ ...DEFAULT_BUILDINGS });
  readonly relics = signal<Relic[]>([]); // every relic the player owns
  readonly cores = signal(0); // Enhancement Cores — level up relics
  readonly essence = signal(0); // Essence — reroll relic substats
  readonly pityCounter = signal(0);
  readonly totalPulls = signal(0);
  readonly log = signal<string[]>([]);
  readonly now = signal(Date.now());

  // ---- derived: castle ----
  readonly keepLevel = computed(() => this.buildings().keep);
  readonly maxEnergy = computed(() => keepEnergyCap(this.keepLevel()));
  readonly regenPerSec = computed(() => keepRegenPerSec(this.keepLevel()));
  readonly rewardMultiplier = computed(() => keepRewardMult(this.keepLevel()));
  readonly partySize = computed(() => partySizeFor(this.buildings().barracks));
  readonly maxConcurrentRuns = computed(() => concurrentRunsFor(this.buildings().barracks));
  readonly accountStatMult = computed(() => spiresStatMult(this.buildings().spires));

  // ---- derived: gacha / world ----
  readonly pityRemaining = computed(() => PITY_THRESHOLD - this.pityCounter());
  private readonly clearedSet = computed(() => new Set(this.clearedLevels()));

  private readonly busyUids = computed(() => {
    const set = new Set<string>();
    for (const run of this.activeRuns()) for (const uid of run.teamUids) set.add(uid);
    return set;
  });
  readonly availableChampions = computed(() =>
    this.roster().filter((c) => !this.busyUids().has(c.uid)),
  );

  private lastEnergyUpdate = 0;
  private lastVaultUpdate = 0;
  private vaultRemainder = 0;
  private lastAutosave = 0;

  constructor() {
    this.load();
    const now = Date.now();
    this.lastAutosave = now;
    this.tick();
    if (typeof window !== 'undefined') {
      setInterval(() => this.tick(), TICK_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.save();
      });
    }
  }

  getDef(defId: string): ChampionDef {
    return CHAMPIONS_BY_ID[defId];
  }
  powerOf(inst: ChampionInstance): number {
    return powerFromStats(this.combatStatsOf(inst));
  }
  isBusy(uid: string): boolean {
    return this.busyUids().has(uid);
  }

  // ---- relics & real combat stats ----
  relicsOf(uid: string): Relic[] {
    return this.relics().filter((r) => r.equippedTo === uid);
  }
  relicAggregateOf(inst: ChampionInstance) {
    return aggregateRelics(this.relicsOf(inst.uid), this.getDef(inst.defId).element);
  }
  /** Real combat stats: level + ascension + relics + Combat Spires. */
  combatStatsOf(inst: ChampionInstance) {
    const def = this.getDef(inst.defId);
    const geared = gearedCombatStats(effectiveStats(def, inst), this.relicAggregateOf(inst));
    const m = this.accountStatMult();
    return { hp: geared.hp * m, atk: geared.atk * m, def: geared.def * m, spd: geared.spd * m };
  }
  critOf(inst: ChampionInstance) {
    return gearedCrit(this.relicAggregateOf(inst));
  }
  /** Level cap for an instance, from its current star tier. */
  levelCapOf(inst: ChampionInstance): number {
    return levelCapForStars(inst.stars);
  }
  isAtLevelCap(inst: ChampionInstance): boolean {
    return inst.level >= this.levelCapOf(inst);
  }

  // ---- ascension helpers ----
  shardsOf(defId: string): number {
    return this.shards()[defId] ?? 0;
  }
  ascendCostOf(inst: ChampionInstance): number {
    return ascensionCost(inst.stars);
  }
  canAscend(inst: ChampionInstance): boolean {
    return (
      inst.stars < MAX_STARS &&
      this.isAtLevelCap(inst) &&
      this.shardsOf(inst.defId) >= this.ascendCostOf(inst)
    );
  }

  ascend(uid: string): boolean {
    const inst = this.roster().find((c) => c.uid === uid);
    if (!inst || inst.stars >= MAX_STARS) return false;
    if (!this.isAtLevelCap(inst)) return false; // must be max level for its tier
    const cost = this.ascendCostOf(inst);
    if (this.shardsOf(inst.defId) < cost) return false;
    this.shards.update((s) => ({ ...s, [inst.defId]: (s[inst.defId] ?? 0) - cost }));
    this.roster.update((list) =>
      list.map((c) => (c.uid === uid ? { ...c, stars: c.stars + 1 } : c)),
    );
    this.addLog(`⭐ ${this.getDef(inst.defId).name} ascended to ${inst.stars + 1}★`);
    this.save();
    return true;
  }

  // ---------------------------------------------------------------- castle
  buildingLevel(id: BuildingId): number {
    return this.buildings()[id] ?? 1;
  }
  /** Max level a non-Keep building may reach right now (gated by the Keep). */
  buildingCap(id: BuildingId): number {
    const def = BUILDINGS_BY_ID[id];
    if (id === 'keep') return def.maxLevel;
    return Math.min(def.maxLevel, this.keepLevel());
  }
  buildingUpgradeCostOf(id: BuildingId): number {
    return buildingUpgradeCost(BUILDINGS_BY_ID[id], this.buildingLevel(id));
  }
  isBuildingMaxed(id: BuildingId): boolean {
    return this.buildingLevel(id) >= BUILDINGS_BY_ID[id].maxLevel;
  }
  /** Non-Keep buildings are blocked when they have caught up to the Keep. */
  isBuildingKeepLocked(id: BuildingId): boolean {
    return id !== 'keep' && this.buildingLevel(id) >= this.keepLevel();
  }
  canUpgradeBuilding(id: BuildingId): boolean {
    if (this.isBuildingMaxed(id) || this.isBuildingKeepLocked(id)) return false;
    return this.gold() >= this.buildingUpgradeCostOf(id);
  }
  upgradeBuilding(id: BuildingId): boolean {
    if (!this.canUpgradeBuilding(id)) return false;
    const cost = this.buildingUpgradeCostOf(id);
    this.gold.update((g) => g - cost);
    this.buildings.update((b) => ({ ...b, [id]: (b[id] ?? 1) + 1 }));
    const def = BUILDINGS_BY_ID[id];
    this.addLog(`${def.emoji} ${def.name} upgraded to level ${this.buildingLevel(id)}`);
    this.save();
    return true;
  }

  // ---------------------------------------------------------------- world map
  isLevelCleared(levelId: string): boolean {
    return this.clearedSet().has(levelId);
  }
  isLevelUnlocked(levelId: string): boolean {
    const region = REGION_OF_LEVEL[levelId];
    if (!region) return false;
    if (this.keepLevel() < region.requiredKeepLevel) return false;
    const order = LEVEL_ORDER[levelId];
    if (order === 0) return true; // the very first level of the world
    return this.isLevelCleared(WORLD_LEVELS[order - 1].id); // previous level beaten
  }
  isRegionUnlocked(regionId: string): boolean {
    const region = REGIONS.find((r) => r.id === regionId);
    return !!region && this.isLevelUnlocked(region.levels[0].id);
  }

  // ---------------------------------------------------------------- relics
  unequippedRelics(): Relic[] {
    return this.relics().filter((r) => !r.equippedTo);
  }
  /** Unequipped relics that fit a given slot (for the equip picker). */
  relicsForSlot(slot: GearSlot): Relic[] {
    return this.relics().filter((r) => r.slot === slot && !r.equippedTo);
  }
  equipRelic(relicId: string, uid: string): void {
    const relic = this.relics().find((r) => r.id === relicId);
    if (!relic) return;
    this.relics.update((list) =>
      list.map((r) => {
        if (r.id === relicId) return { ...r, equippedTo: uid };
        // swap out whatever this champion already had in that slot
        if (r.equippedTo === uid && r.slot === relic.slot) return { ...r, equippedTo: null };
        return r;
      }),
    );
    this.save();
  }
  unequipRelic(relicId: string): void {
    this.relics.update((list) => list.map((r) => (r.id === relicId ? { ...r, equippedTo: null } : r)));
    this.save();
  }
  relicUpgradeCostOf(relic: Relic) {
    return relicUpgradeCost(relic.level, relic.rarity);
  }
  canUpgradeRelic(relic: Relic): boolean {
    if (relic.level >= MAX_RELIC_LEVEL) return false;
    const c = relicUpgradeCost(relic.level, relic.rarity);
    return this.gold() >= c.gold && this.cores() >= c.cores;
  }
  upgradeRelicById(relicId: string): boolean {
    const relic = this.relics().find((r) => r.id === relicId);
    if (!relic || !this.canUpgradeRelic(relic)) return false;
    const c = relicUpgradeCost(relic.level, relic.rarity);
    this.gold.update((g) => g - c.gold);
    this.cores.update((x) => x - c.cores);
    const upgraded = upgradeRelic(relic, Math.random);
    this.relics.update((list) => list.map((r) => (r.id === relicId ? upgraded : r)));
    this.save();
    return true;
  }
  salvageRelic(relicId: string): boolean {
    const relic = this.relics().find((r) => r.id === relicId);
    if (!relic) return false;
    this.essence.update((e) => e + salvageEssence(relic.rarity, relic.level));
    this.relics.update((list) => list.filter((r) => r.id !== relicId));
    this.save();
    return true;
  }
  rerollCostOf(relic: Relic): number {
    return rerollCost(relic.rarity);
  }
  rerollRelicSub(relicId: string, index: number): boolean {
    const relic = this.relics().find((r) => r.id === relicId);
    if (!relic || this.essence() < rerollCost(relic.rarity)) return false;
    this.essence.update((e) => e - rerollCost(relic.rarity));
    const next = rerollSub(relic, index, Math.random);
    this.relics.update((list) => list.map((r) => (r.id === relicId ? next : r)));
    this.save();
    return true;
  }
  private weightedRarity(weights: number[]): number {
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      if (roll < weights[i]) return i + 1;
      roll -= weights[i];
    }
    return 1;
  }
  private dropRelic(element: Element, boss: boolean): Relic {
    const rarity = this.weightedRarity(boss ? BOSS_RARITY_WEIGHTS : NORMAL_RARITY_WEIGHTS);
    return {
      ...generateRelic({ element, rarity }, Math.random),
      id: crypto.randomUUID(),
      equippedTo: null,
    };
  }

  // ---------------------------------------------------------------- gacha
  pull(): GachaPull | null {
    if (this.scrolls() < SCROLL_COST_PER_PULL) return null;
    this.scrolls.update((s) => s - SCROLL_COST_PER_PULL);

    const forcedPity = this.pityCounter() + 1 >= PITY_THRESHOLD;
    const rarity = forcedPity ? 5 : this.rollRarity();
    const def = this.pickRandomOfRarity(rarity);
    const owned = this.roster().some((c) => c.defId === def.id);

    let shardsGained = 0;
    if (owned) {
      shardsGained = DUPE_SHARDS;
      this.shards.update((s) => ({ ...s, [def.id]: (s[def.id] ?? 0) + DUPE_SHARDS }));
    } else {
      this.roster.update((list) => [...list, this.newInstance(def.id)]);
    }

    if (rarity === 5) this.pityCounter.set(0);
    else this.pityCounter.update((p) => p + 1);
    this.totalPulls.update((t) => t + 1);

    this.addLog(
      `${'★'.repeat(rarity)} ${def.emoji} ${def.name} — ` +
        (owned ? `+${DUPE_SHARDS} shards` : 'NEW!') +
        (forcedPity ? ' (pity)' : ''),
    );
    this.save();
    return { def, isNew: !owned, fromPity: forcedPity, shardsGained };
  }

  pullMany(count: number): GachaPull[] {
    const results: GachaPull[] = [];
    for (let i = 0; i < count; i++) {
      const r = this.pull();
      if (!r) break;
      results.push(r);
    }
    return results;
  }

  private rollRarity(): 3 | 4 | 5 {
    let roll = Math.random();
    for (const entry of GACHA_TABLE) {
      if (roll < entry.weight) return entry.rarity as 3 | 4 | 5;
      roll -= entry.weight;
    }
    return 3;
  }
  private pickRandomOfRarity(rarity: number): ChampionDef {
    const pool = CHAMPIONS.filter((c) => c.rarity === rarity);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  private newInstance(defId: string): ChampionInstance {
    return { uid: crypto.randomUUID(), defId, level: 1, xp: 0, stars: this.getDef(defId).rarity };
  }

  // ---------------------------------------------------------------- runs
  /** How many seeds the preview simulates to estimate the win rate. */
  private static readonly PREVIEW_SAMPLES = 31;

  /**
   * Honest pre-send estimate. The displayed `chance` is the EMPIRICAL win rate
   * of the real combat simulator across many fixed seeds — not a heuristic — so
   * it actually predicts the outcome instead of disagreeing with it. `power`
   * stays a rough scalar (level + ascension + relics + Spires, element-weighted)
   * purely for the at-a-glance strength number.
   */
  previewRun(levelId: string, teamUids: string[]) {
    const level = LEVELS_BY_ID[levelId];
    const region = REGION_OF_LEVEL[levelId];
    const members = this.resolveMembers(teamUids);
    const power = members.reduce(
      (sum, m) =>
        sum + powerFromStats(this.combatStatsOf(m.inst)) * elementMultiplier(m.def.element, region.element),
      0,
    );
    if (!members.length || !level) return { power, chance: 0 };

    // Build the fight once, then replay it across many seeds. Crit/variance/RNG
    // differ per seed, so the win fraction is a genuine probability.
    const party = members.map((m) => this.toCombatant(m.inst));
    const waves: WaveInput[] = level.encounter.map((w, wi) => ({
      enemies: w.enemies.map((en, ei) => this.toEnemyCombatant(en.defId, en.level, `${wi}-${ei}`)),
    }));
    const N = GameStore.PREVIEW_SAMPLES;
    let wins = 0;
    for (let i = 0; i < N; i++) {
      // Fixed, level-derived seeds so the preview is stable (no flicker) yet varied.
      const seed = (Math.imul(i + 1, 2654435761) ^ Math.imul(levelId.length + 1, 40503) ^ (i * 0x9e3779b1)) >>> 0;
      if (simulate(party, waves, seed || 1).win) wins++;
    }
    return { power, chance: wins / N };
  }

  startRun(levelId: string, teamUids: string[]): ActiveRun | null {
    const level = LEVELS_BY_ID[levelId];
    if (!level) return null;
    if (!this.isLevelUnlocked(levelId)) return null;
    if (teamUids.length < 1 || teamUids.length > this.partySize()) return null;
    if (this.activeRuns().length >= this.maxConcurrentRuns()) return null;
    if (teamUids.some((uid) => this.busyUids().has(uid))) return null;
    if (this.energy() < level.energyCost) return null;

    const party = this.resolveMembers(teamUids).map((m) => this.toCombatant(m.inst));
    const waves: WaveInput[] = level.encounter.map((wave, wi) => ({
      enemies: wave.enemies.map((e, ei) => this.toEnemyCombatant(e.defId, e.level, `${wi}-${ei}`)),
    }));
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    const result = simulate(party, waves, seed);

    const { chance } = this.previewRun(levelId, teamUids);
    this.energy.update((e) => e - level.energyCost);

    const now = Date.now();
    const run: ActiveRun = {
      id: crypto.randomUUID(),
      levelId,
      teamUids: [...teamUids],
      startTime: now,
      endTime: now + level.durationMs,
      successChance: chance,
      seed,
      result,
    };
    this.activeRuns.update((runs) => [...runs, run]);
    this.save();
    return run;
  }

  private resolveMembers(teamUids: string[]) {
    const roster = this.roster();
    return teamUids
      .map((uid) => roster.find((c) => c.uid === uid))
      .filter((c): c is ChampionInstance => !!c)
      .map((inst) => ({ def: this.getDef(inst.defId), inst }));
  }

  private toCombatant(inst: ChampionInstance): CombatantInput {
    const def = this.getDef(inst.defId);
    const crit = this.critOf(inst);
    return {
      id: inst.uid,
      name: def.name,
      emoji: def.emoji,
      image: def.image,
      element: def.element,
      stats: this.combatStatsOf(inst), // level + ascension + relics + Spires
      abilities: def.abilities,
      passive: def.passive,
      critChance: crit.critChance,
      critDamage: crit.critDamage,
      lifesteal: crit.lifesteal,
    };
  }

  private toEnemyCombatant(defId: string, level: number, suffix: string): CombatantInput {
    const e = ENEMIES_BY_ID[defId];
    const mult = 1 + ENEMY_GROWTH * (level - 1);
    return {
      id: `enemy-${suffix}-${defId}`,
      name: e.name,
      emoji: e.emoji,
      element: e.element,
      stats: { hp: e.base.hp * mult, atk: e.base.atk * mult, def: e.base.def * mult, spd: e.base.spd * mult },
      abilities: e.abilities,
      passive: e.passive ?? { id: 'none', name: '', desc: '' },
    };
  }

  private resolveRun(run: ActiveRun): void {
    const level = LEVELS_BY_ID[run.levelId];
    const region = REGION_OF_LEVEL[run.levelId];
    const mult = this.rewardMultiplier();
    const win = run.result.win;
    const firstClear = win && !this.isLevelCleared(run.levelId);

    const [gMin, gMax] = level.rewards.gold;
    const gold = Math.floor((gMin + Math.random() * (gMax - gMin)) * (win ? 1 : 0.3) * mult);
    let scrolls = 0;
    let champXp: number;
    if (win) {
      scrolls = level.rewards.scrollBonus + (Math.random() < level.rewards.scrollChance ? 1 : 0);
      if (firstClear) scrolls += level.firstClearScrolls ?? 0;
      champXp = Math.floor(level.rewards.champXp * mult);
    } else {
      champXp = Math.floor(level.rewards.champXp * 0.3 * mult); // consolation XP
    }

    // Cores + relic drops (only on a win). Bosses give more and better.
    let coresGained = 0;
    const drops: Relic[] = [];
    if (win) {
      coresGained = level.isBoss ? 8 : 2;
      if (level.isBoss) {
        drops.push(this.dropRelic(region.element, true));
        if (Math.random() < 0.5) drops.push(this.dropRelic(region.element, true));
      } else if (Math.random() < 0.35) {
        drops.push(this.dropRelic(region.element, false));
      }
      if (drops.length) this.relics.update((list) => [...list, ...drops]);
    }
    const relicsDropped = drops.length;

    this.gold.update((g) => g + gold);
    if (scrolls) this.scrolls.update((s) => s + scrolls);
    if (coresGained) this.cores.update((c) => c + coresGained);

    // Snapshot member levels, grant XP, then capture per-champion deltas.
    const levelBefore = new Map<string, number>();
    for (const uid of run.teamUids) {
      const inst = this.roster().find((c) => c.uid === uid);
      if (inst) levelBefore.set(uid, inst.level);
    }
    if (champXp) this.grantXp(run.teamUids, champXp);
    const members: RunMember[] = run.teamUids.map((uid) => {
      const inst = this.roster().find((c) => c.uid === uid);
      const def = inst ? this.getDef(inst.defId) : undefined;
      return {
        defId: inst?.defId ?? '',
        name: def?.name ?? '—',
        emoji: def?.emoji ?? '',
        image: def?.image,
        xpGained: champXp,
        levelBefore: levelBefore.get(uid) ?? inst?.level ?? 1,
        levelAfter: inst?.level ?? 1,
        cap: inst ? levelCapForStars(inst.stars) : 0,
      };
    });
    if (firstClear) {
      this.clearedLevels.update((list) => [...list, run.levelId]);
      this.addLog(`🗺️ Cleared ${level.name}${level.isBoss ? ' — region advanced!' : ''}`);
    }

    const rewards: RunOutcome = { gold, scrolls, champXp, cores: coresGained, relics: relicsDropped };
    const completed: CompletedRun = {
      id: run.id,
      levelId: run.levelId,
      levelName: level.name,
      emoji: region.emoji,
      win,
      finishedAt: Date.now(),
      result: run.result,
      rewards,
      members,
      droppedRelics: drops,
    };
    this.recentResults.update((list) => [completed, ...list].slice(0, RECENT_RESULTS_CAP));

    this.addLog(
      `${win ? '✅' : '❌'} ${level.name}: +${gold}g` +
        (scrolls ? ` +${scrolls}📜` : '') +
        (champXp ? ` +${champXp}xp` : '') +
        (coresGained ? ` +${coresGained}🔩` : '') +
        (relicsDropped ? ` +${relicsDropped}💎` : ''),
    );
  }

  private grantXp(uids: string[], amount: number): void {
    const targets = new Set(uids);
    this.roster.update((list) =>
      list.map((c) => {
        if (!targets.has(c.uid)) return c;
        const cap = levelCapForStars(c.stars);
        let { level, xp } = c;
        xp += amount;
        while (level < cap && xp >= xpToNext(level)) {
          xp -= xpToNext(level);
          level++;
        }
        if (level >= cap) xp = 0; // capped for this star tier; ascend to raise it
        return { ...c, level, xp };
      }),
    );
  }

  // ---------------------------------------------------------------- loop
  private tick(): void {
    const now = Date.now();
    this.now.set(now);
    this.regenEnergy(now);
    this.accrueVault(now);

    const ready = this.activeRuns().filter((r) => now >= r.endTime);
    if (ready.length) {
      for (const run of ready) this.resolveRun(run);
      const readyIds = new Set(ready.map((r) => r.id));
      this.activeRuns.update((runs) => runs.filter((r) => !readyIds.has(r.id)));
      this.save();
    }

    if (now - this.lastAutosave >= AUTOSAVE_MS) {
      this.lastAutosave = now;
      this.save();
    }
  }

  private regenEnergy(now: number): void {
    const elapsedSec = (now - this.lastEnergyUpdate) / 1000;
    this.lastEnergyUpdate = now;
    if (elapsedSec <= 0) return;
    const max = this.maxEnergy();
    if (this.energy() < max) {
      this.energy.set(Math.min(max, this.energy() + elapsedSec * this.regenPerSec()));
    }
  }

  private accrueVault(now: number): void {
    const rate = vaultGoldPerSec(this.buildings().vault);
    const elapsedSec = (now - this.lastVaultUpdate) / 1000;
    this.lastVaultUpdate = now;
    if (rate <= 0 || elapsedSec <= 0) return;
    this.vaultRemainder += elapsedSec * rate;
    const whole = Math.floor(this.vaultRemainder);
    if (whole > 0) {
      this.vaultRemainder -= whole;
      this.gold.update((g) => g + whole);
    }
  }

  private addLog(msg: string): void {
    this.log.update((entries) => [msg, ...entries].slice(0, 12));
  }

  // ---------------------------------------------------------------- save
  private save(): void {
    if (typeof localStorage === 'undefined') return;
    const data: SaveData = {
      version: SAVE_VERSION,
      gold: this.gold(),
      scrolls: this.scrolls(),
      energy: this.energy(),
      roster: this.roster(),
      shards: this.shards(),
      activeRuns: this.activeRuns(),
      recentResults: this.recentResults(),
      clearedLevels: this.clearedLevels(),
      buildings: this.buildings(),
      relics: this.relics(),
      cores: this.cores(),
      essence: this.essence(),
      pityCounter: this.pityCounter(),
      totalPulls: this.totalPulls(),
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* storage full / unavailable — ignore */
    }
  }

  private load(): void {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SAVE_KEY) : null;
    if (!raw) return this.newGame();
    try {
      const data = JSON.parse(raw) as Partial<SaveData> & { guildLevel?: number };
      // Older saves (v3 and below) used a single guildLevel + flat dungeons.
      // Migrate what we safely can: carry over progression and currencies,
      // seed the Keep from the old guild level, and reset the now-restructured
      // world progress + in-flight runs.
      if ((data.version ?? 0) < 4) {
        if (data.roster == null) return this.newGame();
        this.gold.set(data.gold ?? 0);
        this.scrolls.set(data.scrolls ?? 0);
        this.energy.set(data.energy ?? 0);
        this.roster.set(data.roster);
        this.shards.set(data.shards ?? {});
        this.activeRuns.set([]); // old runs referenced removed dungeon ids
        this.recentResults.set([]);
        this.clearedLevels.set([]);
        const keep = Math.min(BUILDINGS_BY_ID.keep.maxLevel, Math.max(1, data.guildLevel ?? 1));
        this.buildings.set({ ...DEFAULT_BUILDINGS, keep });
        this.relics.set([]);
        this.cores.set(0);
        this.essence.set(0);
        this.pityCounter.set(data.pityCounter ?? 0);
        this.totalPulls.set(data.totalPulls ?? 0);
        const stamp = data.savedAt ?? Date.now();
        this.lastEnergyUpdate = stamp;
        this.lastVaultUpdate = stamp;
        this.addLog('🏰 Your guild hall has become a Castle — explore the new world map!');
        this.save();
        return;
      }
      this.gold.set(data.gold ?? 0);
      this.scrolls.set(data.scrolls ?? 0);
      this.energy.set(data.energy ?? 0);
      this.roster.set(data.roster ?? []);
      this.shards.set(data.shards ?? {});
      this.activeRuns.set(data.activeRuns ?? []);
      this.recentResults.set(data.recentResults ?? []);
      this.clearedLevels.set(data.clearedLevels ?? []);
      this.buildings.set({ ...DEFAULT_BUILDINGS, ...(data.buildings ?? {}) });
      this.relics.set(data.relics ?? []);
      this.cores.set(data.cores ?? 0);
      this.essence.set(data.essence ?? 0);
      this.pityCounter.set(data.pityCounter ?? 0);
      this.totalPulls.set(data.totalPulls ?? 0);
      const stamp = data.savedAt ?? Date.now();
      this.lastEnergyUpdate = stamp;
      this.lastVaultUpdate = stamp;
    } catch {
      this.newGame();
    }
  }

  private newGame(): void {
    this.buildings.set({ ...DEFAULT_BUILDINGS });
    this.gold.set(0);
    this.scrolls.set(STARTING_SCROLLS);
    this.pityCounter.set(0);
    this.totalPulls.set(0);
    this.activeRuns.set([]);
    this.recentResults.set([]);
    this.clearedLevels.set([]);
    this.relics.set([]);
    this.cores.set(0);
    this.essence.set(0);
    this.shards.set({});
    this.roster.set([this.newInstance(STARTER_DEF_ID)]);
    this.energy.set(this.maxEnergy());
    const now = Date.now();
    this.lastEnergyUpdate = now;
    this.lastVaultUpdate = now;
    this.addLog('🎉 Welcome, Guild Master! Build your castle and explore the world map.');
  }

  // ---------------------------------------------------------------- dev / admin
  devAddScrolls(n: number): void {
    this.scrolls.update((s) => s + n);
    this.save();
  }
  devAddGold(n: number): void {
    this.gold.update((g) => g + n);
    this.save();
  }
  devRefillEnergy(): void {
    this.energy.set(this.maxEnergy());
    this.save();
  }
  devAddXpToRoster(amount: number): void {
    this.grantXp(
      this.roster().map((c) => c.uid),
      amount,
    );
    this.save();
  }
  devAddShardsAll(n: number): void {
    this.shards.update((s) => {
      const next = { ...s };
      for (const c of CHAMPIONS) next[c.id] = (next[c.id] ?? 0) + n;
      return next;
    });
    this.save();
  }
  devAddCores(n: number): void {
    this.cores.update((c) => c + n);
    this.save();
  }
  devAddEssence(n: number): void {
    this.essence.update((e) => e + n);
    this.save();
  }
  /** Dev: drop a batch of random relics (boss-tier rarity odds). */
  devGrantRelics(count: number): void {
    const elements: Element[] = ['fire', 'water', 'wood', 'light', 'dark'];
    const fresh: Relic[] = [];
    for (let i = 0; i < count; i++) {
      const el = elements[Math.floor(Math.random() * elements.length)];
      fresh.push(this.dropRelic(el, true));
    }
    this.relics.update((list) => [...list, ...fresh]);
    this.save();
  }
  devGrantChampion(defId: string): void {
    if (!CHAMPIONS_BY_ID[defId]) return;
    if (this.roster().some((c) => c.defId === defId)) {
      this.shards.update((s) => ({ ...s, [defId]: (s[defId] ?? 0) + DUPE_SHARDS }));
    } else {
      this.roster.update((list) => [...list, this.newInstance(defId)]);
    }
    this.save();
  }
  devGrantAllChampions(): void {
    const owned = new Set(this.roster().map((c) => c.defId));
    const missing = CHAMPIONS.filter((c) => !owned.has(c.id));
    if (!missing.length) return;
    this.roster.update((list) => [...list, ...missing.map((c) => this.newInstance(c.id))]);
    this.save();
  }
  /** Dev: bump every building (Keep first so the others aren't Keep-locked). */
  devUpgradeCastle(): void {
    this.buildings.update((b) => {
      const next: BuildingLevels = { ...b };
      for (const def of BUILDINGS) {
        next[def.id] = Math.min(def.maxLevel, (next[def.id] ?? 1) + 1);
      }
      return next;
    });
    this.save();
  }
  /** Dev: clear the whole world map so every region/level is open. */
  devUnlockWorld(): void {
    this.clearedLevels.set(WORLD_LEVELS.map((l) => l.id));
    this.save();
  }

  hardReset(): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_KEY);
    this.log.set([]);
    this.vaultRemainder = 0;
    this.newGame();
  }
}
