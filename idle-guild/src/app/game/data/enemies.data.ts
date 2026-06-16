// Enemy definitions. Enemies have stats + abilities just like champions, so
// they take real turns and hit back in the simulator. Tune freely.

import { Ability, EnemyDef } from '../models';

const attack = (id: string, name: string, power: number): Ability => ({
  id,
  name,
  kind: 'attack',
  target: 'enemy',
  cooldown: 0,
  canCrit: true,
  effects: [{ type: 'damage', power }],
  desc: '',
});

const aoeSkill = (id: string, name: string, power: number, cd: number): Ability => ({
  id,
  name,
  kind: 'skill',
  target: 'all-enemies',
  cooldown: cd,
  canCrit: true,
  effects: [{ type: 'damage', power }],
  desc: '',
});

const heavySkill = (id: string, name: string, power: number, cd: number): Ability => ({
  id,
  name,
  kind: 'skill',
  target: 'enemy',
  cooldown: cd,
  canCrit: true,
  effects: [{ type: 'damage', power }],
  desc: '',
});

export const ENEMIES: EnemyDef[] = [
  // ---- Goblin Warren (wood) ----
  {
    id: 'goblin-grunt',
    name: 'Goblin Grunt',
    emoji: '👺',
    element: 'wood',
    base: { hp: 900, atk: 90, def: 60, spd: 95 },
    abilities: [attack('gg-a', 'Claw', 1.0)],
  },
  {
    id: 'goblin-archer',
    name: 'Goblin Archer',
    emoji: '🏹',
    element: 'wood',
    base: { hp: 700, atk: 120, def: 45, spd: 110 },
    abilities: [attack('ga-a', 'Crooked Shot', 1.1)],
  },
  {
    id: 'goblin-brute',
    name: 'Goblin Brute',
    emoji: '👹',
    element: 'wood',
    base: { hp: 3400, atk: 150, def: 130, spd: 80 },
    abilities: [attack('gb-a', 'Smash', 1.2), aoeSkill('gb-s', 'Cleave', 1.0, 3)],
  },

  // ---- Sunken Ruins (water) ----
  {
    id: 'drowned',
    name: 'Drowned Husk',
    emoji: '🧟',
    element: 'water',
    base: { hp: 1300, atk: 130, def: 80, spd: 90 },
    abilities: [attack('dr-a', 'Grasp', 1.0)],
  },
  {
    id: 'naiad',
    name: 'Naiad',
    emoji: '🧜',
    element: 'water',
    base: { hp: 1100, atk: 160, def: 70, spd: 120 },
    abilities: [attack('na-a', 'Splash', 1.0), heavySkill('na-s', 'Tide Lance', 1.6, 2)],
  },
  {
    id: 'tide-warden',
    name: 'Tide Warden',
    emoji: '🦑',
    element: 'water',
    base: { hp: 6000, atk: 235, def: 175, spd: 95 },
    abilities: [attack('tw-a', 'Crush', 1.2), aoeSkill('tw-s', 'Maelstrom', 1.3, 3)],
  },

  // ---- Emberforge Depths (fire) ----
  {
    id: 'magma-hound',
    name: 'Magma Hound',
    emoji: '🐺',
    element: 'fire',
    base: { hp: 1500, atk: 180, def: 90, spd: 115 },
    abilities: [attack('mh-a', 'Searing Bite', 1.1)],
  },
  {
    id: 'ember-mage',
    name: 'Ember Mage',
    emoji: '🧙',
    element: 'fire',
    base: { hp: 1300, atk: 230, def: 80, spd: 105 },
    abilities: [
      attack('em-a', 'Spark', 1.0),
      {
        id: 'em-s',
        name: 'Fireball',
        kind: 'skill',
        target: 'enemy',
        cooldown: 2,
        canCrit: true,
        effects: [{ type: 'damage', power: 2.0, dot: 'burn', dotPower: 0.25, duration: 2 }],
        desc: '',
      },
    ],
  },
  {
    id: 'forge-colossus',
    name: 'Forge Colossus',
    emoji: '🗿',
    element: 'fire',
    base: { hp: 13000, atk: 370, def: 255, spd: 85 },
    abilities: [
      attack('fc-a', 'Hammerfall', 1.3),
      aoeSkill('fc-s', 'Molten Slam', 1.4, 3),
      { id: 'fc-u', name: 'Eruption', kind: 'ultimate', target: 'all-enemies', cooldown: 5, canCrit: true, effects: [{ type: 'damage', power: 2.0 }], desc: '' },
    ],
  },
];

export const ENEMIES_BY_ID: Record<string, EnemyDef> = Object.fromEntries(
  ENEMIES.map((e) => [e.id, e]),
);
