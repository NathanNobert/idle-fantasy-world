// Deterministic, seeded turn-based combat simulator.
//
// simulate(party, waves, seed) runs a whole expedition (one or more enemy waves)
// and returns a CombatResult: the outcome plus an ordered event log the UI
// replays. Same inputs + same seed => same fight, every time. This is a pure
// module — no Angular, no Date.now/Math.random except via the seeded rng.

import {
  Ability,
  AbilityEffect,
  BaseStats,
  CombatEvent,
  CombatResult,
  CombatUnit,
  Element,
  Passive,
  StatusStat,
  TargetMode,
} from './models';
import { BASE_CRIT_CHANCE, CRIT_DAMAGE, DEF_K, elementMultiplier } from './combat';

const GAUGE_THRESHOLD = 1000;
const MAX_TURNS = 400;

export interface CombatantInput {
  id: string;
  name: string;
  emoji: string;
  image?: string; // optional portrait path (party units)
  element: Element;
  stats: BaseStats; // already level/star/relic/enemy scaled
  abilities: Ability[];
  passive: Passive;
  critChance?: number; // 0..1; defaults to BASE_CRIT_CHANCE
  critDamage?: number; // multiplier; defaults to CRIT_DAMAGE
  lifesteal?: number; // 0..1 fraction of damage dealt healed back
}

export interface WaveInput {
  enemies: CombatantInput[];
}

interface Status {
  stat: StatusStat;
  amount: number; // signed fraction
  turns: number;
}
interface Dot {
  dot: 'burn' | 'poison' | 'bleed';
  dmg: number;
  turns: number;
}

interface SimUnit {
  id: string;
  name: string;
  emoji: string;
  image?: string;
  element: Element;
  side: 'party' | 'enemy';
  stats: BaseStats;
  abilities: Ability[];
  passive: Passive;
  hp: number;
  hpMax: number;
  shield: number;
  gauge: number;
  cooldowns: Record<string, number>;
  statuses: Status[];
  dots: Dot[];
  rampStacks: number; // overgrowth
  critChance: number;
  critDamage: number;
  lifesteal: number;
  alive: boolean;
}

// ---------------------------------------------------------------- rng
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- helpers
function toUnit(c: CombatantInput, side: 'party' | 'enemy'): SimUnit {
  return {
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    image: c.image,
    element: c.element,
    side,
    stats: { ...c.stats },
    abilities: c.abilities,
    passive: c.passive,
    hp: Math.round(c.stats.hp),
    hpMax: Math.round(c.stats.hp),
    shield: 0,
    gauge: 0,
    cooldowns: {},
    statuses: [],
    dots: [],
    rampStacks: 0,
    critChance: c.critChance ?? BASE_CRIT_CHANCE,
    critDamage: c.critDamage ?? CRIT_DAMAGE,
    lifesteal: c.lifesteal ?? 0,
    alive: true,
  };
}

function snapshot(u: SimUnit): CombatUnit {
  return { id: u.id, name: u.name, emoji: u.emoji, image: u.image, element: u.element, side: u.side, hpMax: u.hpMax };
}

function statMult(u: SimUnit, stat: StatusStat): number {
  let m = 1;
  for (const s of u.statuses) if (s.stat === stat) m *= 1 + s.amount;
  return Math.max(0.1, m);
}
const curAtk = (u: SimUnit) => u.stats.atk * statMult(u, 'atk');
const curDef = (u: SimUnit) => u.stats.def * statMult(u, 'def');
const curSpd = (u: SimUnit) => u.stats.spd * statMult(u, 'spd');

export function simulate(party: CombatantInput[], waves: WaveInput[], seed: number): CombatResult {
  const rng = mulberry32(seed || 1);
  const events: CombatEvent[] = [];
  const units: SimUnit[] = party.map((c) => toUnit(c, 'party'));
  const partySnapshots = units.map(snapshot);

  let waveIndex = -1;
  const spawnWave = (i: number) => {
    waveIndex = i;
    const fresh = waves[i].enemies.map((c) => toUnit(c, 'enemy'));
    units.push(...fresh);
    events.push({ type: 'wave', index: i, total: waves.length, units: fresh.map(snapshot) });
    // reset gauges so a new wave starts fair
    for (const u of units) if (u.alive) u.gauge = 0;
  };

  const allies = (u: SimUnit) => units.filter((x) => x.alive && x.side === u.side);
  const foes = (u: SimUnit) => units.filter((x) => x.alive && x.side !== u.side);

  const pickTargets = (actor: SimUnit, mode: TargetMode): SimUnit[] => {
    const enemies = foes(actor);
    const friends = allies(actor);
    switch (mode) {
      case 'enemy':
        return enemies.length ? [enemies[0]] : [];
      case 'enemy-lowest':
        return enemies.length ? [enemies.reduce((a, b) => (b.hp < a.hp ? b : a))] : [];
      case 'all-enemies':
        return enemies;
      case 'ally-lowest':
        return friends.length
          ? [friends.reduce((a, b) => (b.hp / b.hpMax < a.hp / a.hpMax ? b : a))]
          : [];
      case 'all-allies':
        return friends;
      case 'self':
        return [actor];
    }
  };

  const die = (u: SimUnit) => {
    if (!u.alive) return;
    u.alive = false;
    u.hp = 0;
    events.push({ type: 'death', unitId: u.id });
  };

  const dealDamage = (attacker: SimUnit, target: SimUnit, amount: number, crit: boolean, adv: number) => {
    if (!target.alive) return;
    let dmg = amount;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, dmg);
      target.shield -= absorbed;
      dmg -= absorbed;
    }
    target.hp -= dmg;
    events.push({ type: 'damage', unitId: target.id, amount: Math.round(amount), crit, advantage: adv });
    // Bloodthirst (lifesteal): the attacker heals for a fraction of damage dealt
    if (attacker.lifesteal > 0 && attacker.alive && attacker.side !== target.side && attacker.hp < attacker.hpMax) {
      const healed = Math.max(1, Math.round(amount * attacker.lifesteal));
      attacker.hp = Math.min(attacker.hpMax, attacker.hp + healed);
      events.push({ type: 'heal', unitId: attacker.id, amount: healed });
    }
    // Thornmail: reflect a slice of damage back to the attacker
    if (target.alive && target.passive.id === 'thornmail' && attacker.id !== target.id) {
      const reflect = Math.max(1, Math.round(amount * 0.2));
      attacker.hp -= reflect;
      events.push({ type: 'passive', unitId: target.id, label: 'Thornmail' });
      events.push({ type: 'damage', unitId: attacker.id, amount: reflect, crit: false, advantage: 0 });
      if (attacker.hp <= 0) die(attacker);
    }
    if (target.hp <= 0) die(target);
  };

  const damageRoll = (attacker: SimUnit, target: SimUnit, power: number, canCrit: boolean) => {
    let base = curAtk(attacker) * power;
    if (attacker.passive.id === 'reap' && target.hp / target.hpMax < 0.5) base *= 1.5;
    if (attacker.passive.id === 'overgrowth') base *= 1 + 0.1 * attacker.rampStacks;
    const adv = elementMultiplier(attacker.element, target.element);
    const crit = canCrit && rng() < attacker.critChance;
    const variance = 0.9 + rng() * 0.2;
    const raw = base * adv * (crit ? attacker.critDamage : 1) * variance;
    const mitigated = raw * (1 - curDef(target) / (curDef(target) + DEF_K));
    return {
      final: Math.max(1, Math.round(mitigated)),
      crit,
      advFlag: adv > 1 ? 1 : adv < 1 ? -1 : 0,
    };
  };

  const applyEffect = (actor: SimUnit, targets: SimUnit[], eff: AbilityEffect, canCrit: boolean) => {
    for (const t of targets) {
      if (!t.alive && eff.type !== 'heal') continue;
      switch (eff.type) {
        case 'damage': {
          const { final, crit, advFlag } = damageRoll(actor, t, eff.power ?? 1, canCrit);
          dealDamage(actor, t, final, crit, advFlag);
          if (t.alive && eff.dot) {
            t.dots.push({
              dot: eff.dot,
              dmg: Math.max(1, Math.round(curAtk(actor) * (eff.dotPower ?? 0.2))),
              turns: eff.duration ?? 2,
            });
            events.push({ type: 'status', unitId: t.id, label: eff.dot, good: false });
          }
          // Cinderheart: Pyra's hits apply Burn; crits burn a second foe too
          if (actor.passive.id === 'cinderheart' && t.alive) {
            t.dots.push({ dot: 'burn', dmg: Math.max(1, Math.round(curAtk(actor) * 0.18)), turns: 2 });
            if (crit) {
              const others = foes(actor).filter((f) => f.id !== t.id);
              if (others.length) {
                const extra = others[Math.floor(rng() * others.length)];
                extra.dots.push({ dot: 'burn', dmg: Math.max(1, Math.round(curAtk(actor) * 0.18)), turns: 2 });
                events.push({ type: 'passive', unitId: actor.id, label: 'Cinderheart' });
              }
            }
          }
          // Chainshot: Kaelen's crits strike a second random foe
          if (actor.passive.id === 'chainshot' && crit) {
            const others = foes(actor).filter((f) => f.id !== t.id);
            if (others.length) {
              const extra = others[Math.floor(rng() * others.length)];
              const r = damageRoll(actor, extra, (eff.power ?? 1) * 0.5, false);
              events.push({ type: 'passive', unitId: actor.id, label: 'Chainshot' });
              dealDamage(actor, extra, r.final, false, r.advFlag);
            }
          }
          // Dread: Morvath's hits sap ATK & DEF
          if (actor.passive.id === 'dread' && t.alive) {
            t.statuses.push({ stat: 'atk', amount: -0.15, turns: 2 });
            t.statuses.push({ stat: 'def', amount: -0.15, turns: 2 });
            events.push({ type: 'status', unitId: t.id, label: 'Dread', good: false });
          }
          break;
        }
        case 'heal': {
          if (!t.alive) break;
          const amt = Math.round(curAtk(actor) * (eff.power ?? 1));
          t.hp = Math.min(t.hpMax, t.hp + amt);
          events.push({ type: 'heal', unitId: t.id, amount: amt });
          break;
        }
        case 'shield': {
          const amt = Math.round(curAtk(actor) * (eff.power ?? 1));
          t.shield += amt;
          events.push({ type: 'shield', unitId: t.id, amount: amt });
          break;
        }
        case 'buff':
        case 'debuff': {
          t.statuses.push({
            stat: eff.stat ?? 'atk',
            amount: eff.amount ?? (eff.type === 'buff' ? 0.25 : -0.25),
            turns: eff.duration ?? 2,
          });
          events.push({
            type: 'status',
            unitId: t.id,
            label: `${eff.stat ?? 'atk'} ${eff.type === 'buff' ? '↑' : '↓'}`,
            good: eff.type === 'buff',
          });
          break;
        }
      }
    }
  };

  const chooseAbility = (u: SimUnit): Ability => {
    const ready = (a: Ability) => (u.cooldowns[a.id] ?? 0) <= 0;
    const ult = u.abilities.find((a) => a.kind === 'ultimate' && ready(a));
    if (ult) return ult;
    const skill = u.abilities.find((a) => a.kind === 'skill' && ready(a));
    if (skill) return skill;
    return u.abilities.find((a) => a.kind === 'attack') ?? u.abilities[0];
  };

  const takeTurn = (actor: SimUnit) => {
    // tick down this unit's cooldowns
    for (const id of Object.keys(actor.cooldowns)) {
      if (actor.cooldowns[id] > 0) actor.cooldowns[id]--;
    }
    // dots resolve at the start of the unit's turn
    for (const d of actor.dots) {
      actor.hp -= d.dmg;
      events.push({ type: 'dot', unitId: actor.id, amount: d.dmg, dot: d.dot });
      d.turns--;
    }
    actor.dots = actor.dots.filter((d) => d.turns > 0);
    if (actor.hp <= 0) {
      die(actor);
      return;
    }
    // expire statuses
    for (const s of actor.statuses) s.turns--;
    actor.statuses = actor.statuses.filter((s) => s.turns > 0);

    const ability = chooseAbility(actor);
    const targets = pickTargets(actor, ability.target);
    if (!targets.length) return;
    actor.cooldowns[ability.id] = ability.cooldown;
    events.push({
      type: 'cast',
      unitId: actor.id,
      ability: ability.name,
      kind: ability.kind,
      targetIds: targets.map((t) => t.id),
    });
    // Dawnward: Aurelian shields the weakest ally whenever he casts a skill/ult
    if (actor.passive.id === 'dawnward' && ability.kind !== 'attack') {
      const ally = pickTargets(actor, 'ally-lowest')[0];
      if (ally) {
        const amt = Math.round(curAtk(actor) * 0.5);
        ally.shield += amt;
        events.push({ type: 'passive', unitId: actor.id, label: 'Dawnward' });
        events.push({ type: 'shield', unitId: ally.id, amount: amt });
      }
    }
    for (const eff of ability.effects) applyEffect(actor, targets, eff, ability.canCrit);

    // end-of-turn passives
    if (actor.passive.id === 'tidemend') {
      const ally = pickTargets(actor, 'ally-lowest')[0];
      if (ally && ally.hp < ally.hpMax) {
        const amt = Math.round(curAtk(actor) * 0.5);
        ally.hp = Math.min(ally.hpMax, ally.hp + amt);
        events.push({ type: 'passive', unitId: actor.id, label: 'Tidemend' });
        events.push({ type: 'heal', unitId: ally.id, amount: amt });
      }
    }
    if (actor.passive.id === 'overgrowth') actor.rampStacks++;
  };

  // ---- run the fight ----
  spawnWave(0);
  let turns = 0;
  let win = false;
  while (turns < MAX_TURNS) {
    if (!foes({ side: 'party' } as SimUnit).length) {
      // all enemies down — next wave or victory
      if (waveIndex < waves.length - 1) {
        spawnWave(waveIndex + 1);
      } else {
        win = true;
        break;
      }
    }
    if (!units.some((u) => u.alive && u.side === 'party')) {
      win = false;
      break;
    }
    // advance ATB gauges until someone is ready
    let guard = 0;
    while (!units.some((u) => u.alive && u.gauge >= GAUGE_THRESHOLD) && guard < 100000) {
      for (const u of units) if (u.alive) u.gauge += curSpd(u);
      guard++;
    }
    const ready = units
      .filter((u) => u.alive && u.gauge >= GAUGE_THRESHOLD)
      .sort((a, b) => b.gauge - a.gauge);
    const actor = ready[0];
    if (!actor) break;
    actor.gauge -= GAUGE_THRESHOLD;
    takeTurn(actor);
    turns++;
  }

  // timeout fallback: whoever has more total HP% wins
  if (turns >= MAX_TURNS) {
    const frac = (side: 'party' | 'enemy') => {
      const us = units.filter((u) => u.side === side);
      const cur = us.reduce((s, u) => s + Math.max(0, u.hp), 0);
      const max = us.reduce((s, u) => s + u.hpMax, 0) || 1;
      return cur / max;
    };
    win = frac('party') >= frac('enemy');
  }

  events.push({ type: 'end', win });
  return { win, turns, party: partySnapshots, events };
}
