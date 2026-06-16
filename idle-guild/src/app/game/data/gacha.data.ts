// Gacha configuration. Rates sum to 1. Pity guarantees a 5★ if you go
// PITY_THRESHOLD pulls without one (counter resets on any 5★).

import { Rarity } from '../models';

export const SCROLL_COST_PER_PULL = 1;
export const PITY_THRESHOLD = 30;

export interface RarityOdds {
  rarity: Rarity;
  weight: number; // probability, must sum to 1 across the table
}

export const GACHA_TABLE: RarityOdds[] = [
  { rarity: 3, weight: 0.75 },
  { rarity: 4, weight: 0.2 },
  { rarity: 5, weight: 0.05 },
];

/** A duplicate champion grants this many ascension shards for that champion
 *  instead of a throwaway second copy. Shards ascend the champion (star-up). */
export const DUPE_SHARDS = 12;
