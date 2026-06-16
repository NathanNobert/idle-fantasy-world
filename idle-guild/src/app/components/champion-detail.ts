import { Component, computed, inject } from '@angular/core';
import { UiState } from '../ui-state';
import { GameStore } from '../game/game-store';
import { levelCapForStars, MAX_STARS } from '../game/combat';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import {
  GEAR_SLOTS,
  RELIC_SETS_BY_ID,
  SLOT_EMOJI,
  SLOT_NAME,
} from '../game/data/relics.data';
import { setName, statValueLabel } from '../game/gear';
import { Ability, AbilityEffect, GearSlot, Relic } from '../game/models';
import { Portrait } from './portrait';

@Component({
  selector: 'app-champion-detail',
  standalone: true,
  imports: [Portrait],
  template: `
    @if (inst(); as ci) {
      <div
        class="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
        (click)="ui.closeChampion()"
      >
        <div
          class="animate-pop w-full max-w-[520px] overflow-hidden rounded-2xl border border-edge bg-panel text-ink shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
          [style.--elem]="color()"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="relative flex items-center gap-4 border-b border-edge p-4">
            <button
              type="button"
              class="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-panel-3 hover:text-ink"
              aria-label="Close"
              (click)="ui.closeChampion()"
            >
              ✕
            </button>
            <div
              class="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-2xl bg-[color-mix(in_srgb,var(--elem)_22%,var(--color-panel-3))] text-[2.4rem] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--elem)_40%,transparent)]"
            >
              <app-portrait [emoji]="def().emoji" [image]="def().image" [alt]="def().name" />
            </div>
            <div class="min-w-0 flex-auto pr-8">
              <div class="truncate text-xl font-bold">{{ def().name }}</div>
              <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8rem]">
                <span class="font-semibold text-[var(--elem)]">{{ def().element }}</span>
                <span class="text-muted">·</span>
                <span class="text-muted">{{ def().role }}</span>
                <span class="text-muted">·</span>
                <span class="text-muted">Lv {{ ci.level }}/{{ levelCap() }}</span>
              </div>
              <div class="mt-1 flex items-center gap-2">
                <span class="tracking-[2px] text-[0.95rem]">
                  @for (s of starSlots(); track $index) {
                    <span [class.text-gold]="s" [class.text-muted]="!s">{{ s ? '★' : '☆' }}</span>
                  }
                </span>
                <span class="text-[0.8rem] font-semibold text-accent">⚡ {{ power() }}</span>
              </div>
            </div>
          </div>

          <!-- Stats grid -->
          <div class="grid grid-cols-4 gap-2 p-4">
            @for (t of statTiles(); track t.label) {
              <div class="rounded-xl border border-edge bg-panel-2 p-2 text-center">
                <div class="text-[0.65rem] uppercase tracking-[1px] text-muted">{{ t.label }}</div>
                <div class="mt-0.5 font-semibold">{{ t.value }}</div>
              </div>
            }
          </div>

          <!-- Passive -->
          <div class="mx-4 mb-3 rounded-xl border border-edge bg-panel-2 p-3">
            <div class="text-[0.7rem] uppercase tracking-[1px] text-muted">Passive</div>
            <div class="mt-0.5 font-semibold text-gold">{{ def().passive.name }}</div>
            <div class="mt-0.5 text-[0.82rem] text-muted">{{ def().passive.desc }}</div>
          </div>

          <!-- Abilities -->
          <div class="mx-4 mb-3 space-y-2">
            <div class="text-[0.7rem] uppercase tracking-[1px] text-muted">Abilities</div>
            @for (ab of def().abilities; track ab.id) {
              <div class="rounded-xl border border-edge bg-panel-2 p-3">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold">{{ ab.name }}</span>
                  <span
                    class="rounded-full px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.5px]"
                    [class.bg-panel-3]="ab.kind === 'attack'"
                    [class.text-muted]="ab.kind === 'attack'"
                    [class.bg-[color-mix(in_srgb,var(--color-accent)_25%,transparent)]]="ab.kind === 'skill'"
                    [class.text-accent]="ab.kind === 'skill'"
                    [class.bg-[color-mix(in_srgb,var(--color-gold)_25%,transparent)]]="ab.kind === 'ultimate'"
                    [class.text-gold]="ab.kind === 'ultimate'"
                  >
                    {{ ab.kind }}
                  </span>
                  <span class="ml-auto text-[0.7rem] text-muted">{{ cdLabel(ab) }}</span>
                </div>
                <div class="mt-1 text-[0.82rem] text-muted">{{ ab.desc }}</div>
                @if (effectSummary(ab); as sum) {
                  <div class="mt-1 text-[0.78rem] font-semibold text-[var(--elem)]">{{ sum }}</div>
                }
              </div>
            }
          </div>

          <!-- Relics -->
          <div class="mx-4 mb-3 rounded-xl border border-edge bg-panel-2 p-3">
            <div class="text-[0.7rem] uppercase tracking-[1px] text-muted">Relics</div>
            <div class="mt-2 grid grid-cols-3 gap-2">
              @for (slot of GEAR_SLOTS; track slot) {
                @let r = relicInSlot(slot);
                <button
                  type="button"
                  class="rounded-xl border p-2 text-left transition-colors"
                  [class.border-edge]="!r"
                  [class.bg-panel-3]="r"
                  [class.border-dashed]="!r"
                  [style.--elem]="r ? elementColor(r.element) : null"
                  [style.borderColor]="r ? 'color-mix(in srgb, var(--elem) 50%, var(--color-edge))' : null"
                  (click)="ui.openRelicPicker(ci.uid, slot)"
                >
                  @if (r; as relic) {
                    <div class="flex items-center gap-1">
                      <span>{{ SLOT_EMOJI[slot] }}</span>
                      <span
                        class="h-1.5 w-1.5 flex-none rounded-full"
                        [style.background]="rarityColor(relic.rarity)"
                      ></span>
                      <span class="ml-auto text-[0.62rem] font-semibold text-gold">
                        +{{ relic.level }}
                      </span>
                    </div>
                    <div
                      class="mt-1 truncate text-[0.72rem] font-semibold"
                      [style.color]="setColor(relic.setId)"
                    >
                      {{ setName(relic.setId) }}
                    </div>
                    <div class="text-[0.68rem] font-semibold text-ink">
                      {{ statValueLabel(relic.main) }}
                    </div>
                  } @else {
                    <div class="text-[0.9rem] text-muted">{{ SLOT_EMOJI[slot] }}</div>
                    <div class="mt-0.5 truncate text-[0.7rem] text-muted">{{ SLOT_NAME[slot] }}</div>
                    <div class="text-[0.62rem] text-muted">+ equip</div>
                  }
                </button>
              }
            </div>

            <!-- Set & resonance summary -->
            @if (agg(); as a) {
              <div class="mt-3 flex flex-wrap gap-1.5">
                @for (s of a.sets; track s.def.name) {
                  @if (s.activations > 0) {
                    <span
                      class="rounded-full px-2 py-0.5 text-[0.62rem] font-semibold"
                      [style.color]="s.def.color"
                      [style.background]="'color-mix(in srgb, ' + s.def.color + ' 18%, transparent)'"
                    >
                      {{ s.def.name }} ×{{ s.activations }} — {{ s.def.desc }}
                    </span>
                  }
                }
              </div>
              @if (a.resonance.tier > 0) {
                <div class="mt-2 text-[0.72rem] font-semibold text-accent">
                  🔮 Resonance {{ a.resonance.match }}/6 — +{{ a.resonance.allPct }}% all stats@if (a.resonance.critRate > 0) {<span>, +{{ a.resonance.critRate }}% crit</span>}
                </div>
              }
            }

            <!-- Crit / lifesteal readout -->
            @if (crit(); as c) {
              <div class="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.7rem] text-muted">
                <span>Crit Rate <span class="font-semibold text-ink">{{ pctLabel(c.critChance) }}</span></span>
                <span>Crit Dmg <span class="font-semibold text-ink">{{ pctLabel(c.critDamage) }}</span></span>
                @if (c.lifesteal > 0) {
                  <span>Lifesteal <span class="font-semibold text-ink">{{ pctLabel(c.lifesteal) }}</span></span>
                }
              </div>
            }
          </div>

          <!-- Ascension -->
          <div class="m-4 mt-0 rounded-xl border border-edge bg-panel-2 p-3">
            <div class="flex items-center justify-between">
              <div class="text-[0.7rem] uppercase tracking-[1px] text-muted">Ascension</div>
              <div class="text-[0.8rem]">
                <span class="text-muted">Shards:</span>
                <span class="ml-1 font-semibold text-gold">{{ store.shardsOf(def().id) }}</span>
              </div>
            </div>
            @if (ci.stars < MAX_STARS) {
              <p class="mt-1 text-[0.78rem] text-muted">
                Ascending raises the star tier (+12% to all stats per star) and lifts the level cap
                to {{ nextLevelCap() }}.
              </p>
              @if (!atCap()) {
                <p class="mt-1 text-[0.78rem] font-semibold text-[#ff8aa0]">
                  Reach level {{ levelCap() }} to ascend.
                </p>
              }
              <button
                type="button"
                class="btn btn-gold btn-lg mt-2 w-full disabled:cursor-not-allowed disabled:opacity-50"
                [disabled]="!store.canAscend(ci)"
                (click)="store.ascend(ci.uid)"
              >
                Ascend ⭐ ({{ store.shardsOf(def().id) }}/{{ store.ascendCostOf(ci) }} shards)
              </button>
            } @else {
              <div class="mt-2 text-center font-semibold text-gold">Fully ascended ⭐</div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class ChampionDetail {
  protected ui = inject(UiState);
  store = inject(GameStore);

  readonly MAX_STARS = MAX_STARS;
  readonly GEAR_SLOTS = GEAR_SLOTS;
  readonly SLOT_NAME = SLOT_NAME;
  readonly SLOT_EMOJI = SLOT_EMOJI;
  readonly statValueLabel = statValueLabel;
  readonly setName = setName;

  inst = computed(() => this.store.roster().find((c) => c.uid === this.ui.championUid()) ?? null);
  def = computed(() => this.store.getDef(this.inst()!.defId));
  color = computed(() => ELEMENT_COLORS[this.def().element]);
  power = computed(() => this.store.powerOf(this.inst()!));
  levelCap = computed(() => levelCapForStars(this.inst()!.stars));
  nextLevelCap = computed(() => levelCapForStars(this.inst()!.stars + 1));
  atCap = computed(() => this.inst()!.level >= this.levelCap());

  starSlots = computed(() => {
    const stars = this.inst()!.stars;
    return Array.from({ length: MAX_STARS }, (_, i) => i < stars);
  });

  statTiles = computed(() => {
    const s = this.store.combatStatsOf(this.inst()!);
    return [
      { label: 'HP', value: Math.round(s.hp) },
      { label: 'ATK', value: Math.round(s.atk) },
      { label: 'DEF', value: Math.round(s.def) },
      { label: 'SPD', value: Math.round(s.spd) },
    ];
  });

  agg = computed(() => this.store.relicAggregateOf(this.inst()!));
  crit = computed(() => this.store.critOf(this.inst()!));

  relicInSlot(slot: GearSlot): Relic | undefined {
    return this.store.relicsOf(this.inst()!.uid).find((r) => r.slot === slot);
  }

  pctLabel(frac: number): string {
    return `${Math.round(frac * 100)}%`;
  }

  setColor(setId: Relic['setId']): string {
    return RELIC_SETS_BY_ID[setId]?.color ?? 'var(--color-ink)';
  }

  elementColor(e: string): string {
    return ELEMENT_COLORS[e] ?? 'var(--color-accent)';
  }

  rarityColor(rarity: number): string {
    return ['#8a94a8', '#8a94a8', '#5fd86b', '#5fa8ff', '#b07cff', '#ffce5c'][rarity] ?? '#8a94a8';
  }

  cdLabel(ab: Ability): string {
    return ab.cooldown === 0 ? 'Basic' : `CD ${ab.cooldown}`;
  }

  effectSummary(ab: Ability): string {
    const parts: string[] = [];
    let dot: string | null = null;
    for (const e of ab.effects) {
      parts.push(this.effectPart(e));
      if (e.dot) dot = e.dot;
    }
    let out = parts.filter((p) => p).join(' · ');
    if (dot) out = (out ? out + ' ' : '') + `+ ${this.cap(dot)}`;
    return out;
  }

  private effectPart(e: AbilityEffect): string {
    const pct = (n: number | undefined) => `${Math.round((n ?? 0) * 100)}%`;
    switch (e.type) {
      case 'damage':
        return `Deals ${pct(e.power)} ATK`;
      case 'heal':
        return `Heals ${pct(e.power)} ATK`;
      case 'shield':
        return `Shield ${pct(e.power)} ATK`;
      case 'buff':
      case 'debuff': {
        const amt = e.amount ?? 0;
        const sign = amt > 0 ? '+' : '';
        const dur = e.duration != null ? ` for ${e.duration}t` : '';
        return `${e.stat ?? ''} ${sign}${Math.round(amt * 100)}%${dur}`.trim();
      }
      default:
        return '';
    }
  }

  private cap(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}
