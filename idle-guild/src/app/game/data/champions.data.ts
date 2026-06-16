// Champion roster definitions. All balance numbers live here — tune freely.
// Each champion has base stats + growth, a passive (special-cased by id in
// combat-sim.ts), and 3 abilities: a basic attack (cd 0), a skill, and an
// ultimate. Ability power = multiple of the caster's ATK.

import { ChampionDef } from '../models';

export const CHAMPIONS: ChampionDef[] = [
  // ---------------------------------------------------------------- 3★
  {
    id: 'pyra',
    name: 'Pyra',
    element: 'fire',
    rarity: 3,
    role: 'Bruiser',
    base: { hp: 1500, atk: 135, def: 100, spd: 100 },
    growth: 0.06,
    emoji: '🔥',
    passive: {
      id: 'cinderheart',
      name: 'Cinderheart',
      desc: 'Pyra’s attacks set foes ablaze (Burn). Critical hits spread Burn to a second enemy.',
    },
    abilities: [
      { id: 'pyra-a', name: 'Ember Strike', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.0 }], desc: 'A burning slash.' },
      { id: 'pyra-s', name: 'Flame Slash', kind: 'skill', target: 'enemy', cooldown: 2, canCrit: true, effects: [{ type: 'damage', power: 1.9, dot: 'burn', dotPower: 0.3, duration: 2 }], desc: 'Heavy strike that leaves a lasting Burn.' },
      { id: 'pyra-u', name: 'Inferno', kind: 'ultimate', target: 'all-enemies', cooldown: 4, canCrit: true, effects: [{ type: 'damage', power: 1.6 }], desc: 'Engulfs all enemies in flame.' },
    ],
  },
  {
    id: 'brackthorn',
    name: 'Brackthorn',
    element: 'wood',
    rarity: 3,
    role: 'Tank',
    base: { hp: 2000, atk: 85, def: 155, spd: 86 },
    growth: 0.06,
    emoji: '🛡️',
    passive: {
      id: 'thornmail',
      name: 'Thornmail',
      desc: 'Reflects 20% of damage taken back to the attacker.',
    },
    abilities: [
      { id: 'brk-a', name: 'Bash', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 0.9 }], desc: 'A shield bash.' },
      { id: 'brk-s', name: 'Rallying Guard', kind: 'skill', target: 'all-allies', cooldown: 3, canCrit: false, effects: [{ type: 'buff', stat: 'def', amount: 0.4, duration: 3 }], desc: 'Raises the whole party’s DEF.' },
      { id: 'brk-u', name: 'Bramble Wall', kind: 'ultimate', target: 'self', cooldown: 4, canCrit: false, effects: [{ type: 'shield', power: 2.2, duration: 3 }, { type: 'buff', stat: 'def', amount: 0.3, duration: 3 }], desc: 'Encases himself in a thorny shield.' },
    ],
  },
  {
    id: 'kaelen',
    name: 'Kaelen',
    element: 'water',
    rarity: 3,
    role: 'Ranged DPS',
    base: { hp: 1150, atk: 175, def: 72, spd: 118 },
    growth: 0.06,
    emoji: '🏹',
    passive: {
      id: 'chainshot',
      name: 'Chainshot',
      desc: 'Critical hits ricochet to a second enemy for 50% damage.',
    },
    abilities: [
      { id: 'kae-a', name: 'Quick Shot', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.0 }], desc: 'A fast arrow.' },
      { id: 'kae-s', name: 'Piercing Arrow', kind: 'skill', target: 'enemy', cooldown: 2, canCrit: true, effects: [{ type: 'damage', power: 2.1 }], desc: 'A powerful focused shot.' },
      { id: 'kae-u', name: 'Arrow Storm', kind: 'ultimate', target: 'all-enemies', cooldown: 4, canCrit: true, effects: [{ type: 'damage', power: 1.3 }], desc: 'Rains arrows on every enemy.' },
    ],
  },

  // ---------------------------------------------------------------- 4★
  {
    id: 'sirelle',
    name: 'Sirelle',
    element: 'water',
    rarity: 4,
    role: 'Healer',
    base: { hp: 1900, atk: 150, def: 140, spd: 120 },
    growth: 0.065,
    emoji: '💧',
    passive: {
      id: 'tidemend',
      name: 'Tidemend',
      desc: 'At the end of her turn, heals the most wounded ally.',
    },
    abilities: [
      { id: 'sir-a', name: 'Water Jet', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 0.8 }], desc: 'A jet of pressurized water.' },
      { id: 'sir-s', name: 'Healing Tide', kind: 'skill', target: 'ally-lowest', cooldown: 2, canCrit: false, effects: [{ type: 'heal', power: 1.5 }], desc: 'Restores a large chunk of an ally’s HP.' },
      { id: 'sir-u', name: 'Rejuvenate', kind: 'ultimate', target: 'all-allies', cooldown: 5, canCrit: false, effects: [{ type: 'heal', power: 1.1 }, { type: 'buff', stat: 'atk', amount: 0.2, duration: 3 }], desc: 'Heals and empowers the whole party.' },
    ],
  },
  {
    id: 'vespera',
    name: 'Vespera',
    element: 'dark',
    rarity: 4,
    role: 'Assassin',
    base: { hp: 1500, atk: 270, def: 95, spd: 135 },
    growth: 0.065,
    emoji: '🗡️',
    passive: {
      id: 'reap',
      name: 'Reap',
      desc: 'Deals 50% more damage to enemies below half HP.',
    },
    abilities: [
      { id: 'ves-a', name: 'Shadow Cut', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.1 }], desc: 'A swift dark slash.' },
      { id: 'ves-s', name: 'Assassinate', kind: 'skill', target: 'enemy-lowest', cooldown: 3, canCrit: true, effects: [{ type: 'damage', power: 2.6 }], desc: 'Strikes the weakest enemy for massive damage.' },
      { id: 'ves-u', name: 'Death Mark', kind: 'ultimate', target: 'enemy', cooldown: 4, canCrit: true, effects: [{ type: 'damage', power: 3.2 }], desc: 'A devastating single-target execution.' },
    ],
  },
  {
    id: 'sylvaine',
    name: 'Sylvaine',
    element: 'wood',
    rarity: 4,
    role: 'Burst Mage',
    base: { hp: 1500, atk: 265, def: 90, spd: 108 },
    growth: 0.065,
    emoji: '🌿',
    image: 'champions/mage.png',
    passive: {
      id: 'overgrowth',
      name: 'Overgrowth',
      desc: 'Her damage grows +10% each turn as the battle drags on.',
    },
    abilities: [
      { id: 'syl-a', name: 'Thorn Bolt', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.0 }], desc: 'A bolt of living thorns.' },
      { id: 'syl-s', name: 'Bramble Burst', kind: 'skill', target: 'all-enemies', cooldown: 2, canCrit: true, effects: [{ type: 'damage', power: 1.4 }], desc: 'Thorns erupt beneath all enemies.' },
      { id: 'syl-u', name: 'Wildgrowth', kind: 'ultimate', target: 'all-enemies', cooldown: 4, canCrit: true, effects: [{ type: 'damage', power: 1.9 }], desc: 'A surge of wild growth ravages the field.' },
    ],
  },

  // ---------------------------------------------------------------- 5★
  {
    id: 'aurelian',
    name: 'Aurelian',
    element: 'light',
    rarity: 5,
    role: 'Paladin',
    base: { hp: 2900, atk: 240, def: 200, spd: 115 },
    growth: 0.07,
    emoji: '✨',
    passive: {
      id: 'dawnward',
      name: 'Dawnward',
      desc: 'Whenever he casts a skill or ultimate, shields the most wounded ally.',
    },
    abilities: [
      { id: 'aur-a', name: 'Smite', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.0 }], desc: 'A radiant strike.' },
      { id: 'aur-s', name: 'Consecrate', kind: 'skill', target: 'all-enemies', cooldown: 3, canCrit: true, effects: [{ type: 'damage', power: 1.2 }], desc: 'Holy light scorches all enemies (and shields an ally).' },
      { id: 'aur-u', name: 'Aegis of Dawn', kind: 'ultimate', target: 'all-allies', cooldown: 5, canCrit: false, effects: [{ type: 'shield', power: 1.2, duration: 3 }, { type: 'buff', stat: 'atk', amount: 0.25, duration: 3 }], desc: 'Shields and empowers the whole party.' },
    ],
  },
  {
    id: 'morvath',
    name: 'Morvath',
    element: 'dark',
    rarity: 5,
    role: 'Debuffer',
    base: { hp: 2600, atk: 300, def: 175, spd: 122 },
    growth: 0.07,
    emoji: '💀',
    passive: {
      id: 'dread',
      name: 'Dread',
      desc: 'His attacks sap the target’s ATK and DEF.',
    },
    abilities: [
      { id: 'mor-a', name: 'Hex Bolt', kind: 'attack', target: 'enemy', cooldown: 0, canCrit: true, effects: [{ type: 'damage', power: 1.0 }], desc: 'A cursed bolt.' },
      { id: 'mor-s', name: 'Curse', kind: 'skill', target: 'enemy', cooldown: 2, canCrit: true, effects: [{ type: 'damage', power: 1.7 }, { type: 'debuff', stat: 'spd', amount: -0.3, duration: 2 }], desc: 'Damages and slows a foe.' },
      { id: 'mor-u', name: 'Doom', kind: 'ultimate', target: 'all-enemies', cooldown: 4, canCrit: true, effects: [{ type: 'damage', power: 1.5 }, { type: 'debuff', stat: 'atk', amount: -0.25, duration: 3 }], desc: 'Dooms all enemies, weakening their attacks.' },
    ],
  },
];

export const CHAMPIONS_BY_ID: Record<string, ChampionDef> = Object.fromEntries(
  CHAMPIONS.map((c) => [c.id, c]),
);

/** The champion every new player starts with. */
export const STARTER_DEF_ID = 'pyra';

export const ELEMENT_COLORS: Record<string, string> = {
  fire: '#ff6b4a',
  water: '#4aa8ff',
  wood: '#5fd86b',
  light: '#ffd24a',
  dark: '#b06bff',
};
