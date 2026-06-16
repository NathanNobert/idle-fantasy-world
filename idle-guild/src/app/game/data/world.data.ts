// The world map. Each Region is a place you navigate to; it holds an ordered
// run of levels you clear in sequence. The last level of every region is a
// BOSS (multiple foes culminating in a tough boss enemy) that gates the next
// region and hands out the richest rewards. Normal levels are cheap, fast
// farming for gold + champion XP; boss levels are the prestige runs.
//
// DIFFICULTY: enemy `level` numbers climb steeply through the world (enemies
// grow ~7.5%/level — see ENEMY_GROWTH in the store — FASTER than champions'
// ~6%/level, so out-leveling alone won't carry you; gear + ascension matter).
// Because levels throw 2–3 foes per wave, you generally need a small party
// around the enemy level — or to out-level the content — so the loop is:
// farm low levels → level champions + collect basic relics → take the boss.
// Region gates (requiredKeepLevel) advance the home base alongside the map.
// `recommendedPower` is only a rough UI hint — the real outcome is simulated.

import { EnemyWave, MapLevel, Region } from '../models';

const wave = (...enemies: { defId: string; level: number }[]): EnemyWave => ({ enemies });
const e = (defId: string, level: number) => ({ defId, level });

export const REGIONS: Region[] = [
  // ------------------------------------------------------------ Verdant Reaches
  {
    id: 'verdant-reaches',
    name: 'Verdant Reaches',
    description: 'Overgrown borderlands crawling with goblin raiders. Where every guild master cuts their teeth.',
    element: 'wood',
    emoji: '🌲',
    requiredKeepLevel: 1,
    levels: [
      {
        id: 'vr-1',
        name: 'Goblin Outskirts',
        isBoss: false,
        recommendedPower: 600,
        durationMs: 15_000,
        energyCost: 5,
        rewards: { gold: [40, 80], champXp: 140, scrollChance: 0.1, scrollBonus: 0 },
        firstClearScrolls: 1,
        encounter: [wave(e('goblin-grunt', 1), e('goblin-grunt', 1))],
      },
      {
        id: 'vr-2',
        name: 'Warren Tunnels',
        isBoss: false,
        recommendedPower: 1100,
        durationMs: 22_000,
        energyCost: 7,
        rewards: { gold: [70, 120], champXp: 260, scrollChance: 0.15, scrollBonus: 0 },
        firstClearScrolls: 1,
        encounter: [
          wave(e('goblin-grunt', 3), e('goblin-archer', 3)),
          wave(e('goblin-grunt', 4), e('goblin-grunt', 4)),
        ],
      },
      {
        id: 'vr-3',
        name: 'Raider Camp',
        isBoss: false,
        recommendedPower: 1900,
        durationMs: 30_000,
        energyCost: 9,
        rewards: { gold: [110, 180], champXp: 420, scrollChance: 0.2, scrollBonus: 0 },
        firstClearScrolls: 1,
        encounter: [wave(e('goblin-archer', 6), e('goblin-archer', 6), e('goblin-grunt', 7))],
      },
      {
        id: 'vr-boss',
        name: "Brute's Stockade",
        isBoss: true,
        recommendedPower: 3200,
        durationMs: 45_000,
        energyCost: 14,
        rewards: { gold: [280, 460], champXp: 800, scrollChance: 0.5, scrollBonus: 1 },
        firstClearScrolls: 5,
        encounter: [
          wave(e('goblin-archer', 8), e('goblin-grunt', 8), e('goblin-grunt', 8)),
          wave(e('goblin-brute', 10), e('goblin-archer', 10)),
        ],
      },
    ],
  },

  // ------------------------------------------------------------ Drowned Coast
  {
    id: 'drowned-coast',
    name: 'Drowned Coast',
    description: 'Flooded ruins patrolled by water elementals and the husks of the lost. Fire champions excel here.',
    element: 'water',
    emoji: '🌊',
    requiredKeepLevel: 3,
    levels: [
      {
        id: 'dc-1',
        name: 'Tidal Shallows',
        isBoss: false,
        recommendedPower: 6000,
        durationMs: 25_000,
        energyCost: 8,
        rewards: { gold: [170, 260], champXp: 750, scrollChance: 0.15, scrollBonus: 0 },
        firstClearScrolls: 2,
        encounter: [wave(e('drowned', 12), e('drowned', 12))],
      },
      {
        id: 'dc-2',
        name: 'Flooded Halls',
        isBoss: false,
        recommendedPower: 8000,
        durationMs: 32_000,
        energyCost: 11,
        rewards: { gold: [230, 350], champXp: 1050, scrollChance: 0.2, scrollBonus: 0 },
        firstClearScrolls: 2,
        encounter: [
          wave(e('drowned', 14), e('naiad', 14)),
          wave(e('drowned', 15), e('drowned', 15)),
        ],
      },
      {
        id: 'dc-3',
        name: 'Coral Labyrinth',
        isBoss: false,
        recommendedPower: 10500,
        durationMs: 40_000,
        energyCost: 13,
        rewards: { gold: [310, 470], champXp: 1450, scrollChance: 0.25, scrollBonus: 0 },
        firstClearScrolls: 2,
        encounter: [wave(e('naiad', 16), e('naiad', 16), e('drowned', 17))],
      },
      {
        id: 'dc-boss',
        name: "Warden's Deep",
        isBoss: true,
        recommendedPower: 14000,
        durationMs: 60_000,
        energyCost: 18,
        rewards: { gold: [720, 1120], champXp: 2600, scrollChance: 0.6, scrollBonus: 1 },
        firstClearScrolls: 8,
        encounter: [
          wave(e('naiad', 18), e('drowned', 18), e('drowned', 18)),
          wave(e('tide-warden', 22), e('naiad', 22)),
        ],
      },
    ],
  },

  // ------------------------------------------------------------ Emberforge
  {
    id: 'emberforge',
    name: 'Emberforge',
    description: 'A volcanic foundry-stronghold of living flame. The deepest, richest expeditions yet — bring water, and ascended champions.',
    element: 'fire',
    emoji: '🌋',
    requiredKeepLevel: 6,
    levels: [
      {
        id: 'ef-1',
        name: 'Cinder Path',
        isBoss: false,
        recommendedPower: 18000,
        durationMs: 35_000,
        energyCost: 12,
        rewards: { gold: [440, 660], champXp: 2000, scrollChance: 0.2, scrollBonus: 0 },
        firstClearScrolls: 3,
        encounter: [wave(e('magma-hound', 22), e('magma-hound', 22))],
      },
      {
        id: 'ef-2',
        name: 'Smelting Floor',
        isBoss: false,
        recommendedPower: 24000,
        durationMs: 45_000,
        energyCost: 15,
        rewards: { gold: [580, 840], champXp: 2700, scrollChance: 0.25, scrollBonus: 0 },
        firstClearScrolls: 3,
        encounter: [
          wave(e('magma-hound', 24), e('ember-mage', 24)),
          wave(e('magma-hound', 26), e('magma-hound', 26)),
        ],
      },
      {
        id: 'ef-3',
        name: 'Mage Sanctum',
        isBoss: false,
        recommendedPower: 30000,
        durationMs: 55_000,
        energyCost: 18,
        rewards: { gold: [780, 1100], champXp: 3600, scrollChance: 0.3, scrollBonus: 1 },
        firstClearScrolls: 3,
        encounter: [wave(e('ember-mage', 28), e('ember-mage', 28), e('magma-hound', 30))],
      },
      {
        id: 'ef-boss',
        name: 'Colossus Forge',
        isBoss: true,
        recommendedPower: 42000,
        durationMs: 90_000,
        energyCost: 24,
        rewards: { gold: [1700, 2500], champXp: 6500, scrollChance: 0.75, scrollBonus: 2 },
        firstClearScrolls: 12,
        encounter: [
          wave(e('ember-mage', 32), e('magma-hound', 32), e('magma-hound', 32)),
          wave(e('forge-colossus', 36), e('ember-mage', 36)),
        ],
      },
    ],
  },
];

/** Flat, ordered list of every level across all regions — the unlock spine. */
export const WORLD_LEVELS: MapLevel[] = REGIONS.flatMap((r) => r.levels);

export const LEVELS_BY_ID: Record<string, MapLevel> = Object.fromEntries(
  WORLD_LEVELS.map((l) => [l.id, l]),
);

export const REGION_BY_ID: Record<string, Region> = Object.fromEntries(
  REGIONS.map((r) => [r.id, r]),
);

/** Region id that owns a given level id (for UI hints + unlock checks). */
export const REGION_OF_LEVEL: Record<string, Region> = Object.fromEntries(
  REGIONS.flatMap((r) => r.levels.map((l) => [l.id, r])),
);

/** The position of each level in the global clear order (0-based). */
export const LEVEL_ORDER: Record<string, number> = Object.fromEntries(
  WORLD_LEVELS.map((l, i) => [l.id, i]),
);
