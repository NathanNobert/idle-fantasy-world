import { Component, computed, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { Relic } from '../game/models';
import { statLabel, statValueLabel, setName } from '../game/gear';
import {
  SLOT_NAME,
  SLOT_EMOJI,
  RELIC_SETS_BY_ID,
  MAX_RELIC_LEVEL,
  salvageEssence,
} from '../game/data/relics.data';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { formatNumber } from '../game/format';

const RARITY: Record<number, { label: string; color: string }> = {
  1: { label: 'Common', color: '#8a94a8' },
  2: { label: 'Uncommon', color: '#5fd86b' },
  3: { label: 'Rare', color: '#5fa8ff' },
  4: { label: 'Epic', color: '#b07cff' },
  5: { label: 'Legendary', color: '#ffce5c' },
};

@Component({
  selector: 'app-relics-panel',
  standalone: true,
  template: `
    <section class="grid gap-4">
      <!-- Header / counts -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 class="m-0 text-lg font-semibold text-gold">Relics</h2>
          <span class="text-sm text-muted">{{ store.relics().length }} owned</span>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <span
            class="rounded-lg border border-edge bg-panel-2 px-3 py-1.5"
            title="Enhancement Cores — used to level up relics"
          >
            🔩 <span class="font-semibold text-ink">{{ formatNumber(store.cores()) }}</span>
            <span class="text-muted">cores</span>
          </span>
          <span
            class="rounded-lg border border-edge bg-panel-2 px-3 py-1.5"
            title="Essence — used to reroll substats"
          >
            🟣 <span class="font-semibold text-ink">{{ formatNumber(store.essence()) }}</span>
            <span class="text-muted">essence</span>
          </span>
        </div>
      </div>

      <!-- Slot filter chips -->
      <div class="flex flex-wrap gap-2">
        <button
          class="btn !px-3 !py-1.5 text-[0.8rem]"
          [class.btn-primary]="slotFilter() === null"
          (click)="slotFilter.set(null)"
        >
          All
        </button>
        @for (s of slots; track s) {
          <button
            class="btn !px-3 !py-1.5 text-[0.8rem]"
            [class.btn-primary]="slotFilter() === s"
            (click)="slotFilter.set(s)"
            [title]="slotName(s)"
          >
            {{ slotEmoji(s) }} {{ slotName(s) }}
          </button>
        }
      </div>

      <!-- Grid -->
      @if (filtered().length === 0) {
        <div
          class="rounded-xl border border-edge bg-panel-2 px-4 py-10 text-center text-sm text-muted"
        >
          @if (store.relics().length === 0) {
            No relics yet — defeat region bosses to find them.
          } @else {
            No relics in this slot.
          }
        </div>
      } @else {
        <div class="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
          @for (relic of filtered(); track relic.id) {
            <article
              class="animate-pop flex flex-col gap-3 rounded-xl border bg-panel-2 p-3"
              [style.--elem]="elementColor(relic.element)"
              [style.borderColor]="'color-mix(in srgb, var(--elem) 40%, transparent)'"
            >
              <!-- Top row: slot + rarity -->
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-2xl leading-none">{{ slotEmoji(relic.slot) }}</span>
                  <div class="grid">
                    <span class="text-sm font-semibold text-ink">{{ slotName(relic.slot) }}</span>
                    <span
                      class="text-xs font-medium"
                      [style.color]="setColor(relic.setId)"
                      >{{ setName(relic.setId) }}</span
                    >
                  </div>
                </div>
                <span
                  class="rounded-md px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide"
                  [style.color]="rarityColor(relic.rarity)"
                  [style.backgroundColor]="
                    'color-mix(in srgb, ' + rarityColor(relic.rarity) + ' 16%, transparent)'
                  "
                >
                  {{ rarityLabel(relic.rarity) }}
                </span>
              </div>

              <!-- Element + level + equipped -->
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span class="flex items-center gap-1.5">
                  <span
                    class="inline-block h-2.5 w-2.5 rounded-full"
                    [style.backgroundColor]="elementColor(relic.element)"
                  ></span>
                  <span class="capitalize text-[var(--elem)]">{{ relic.element }}</span>
                </span>
                <span class="font-semibold text-gold">+{{ relic.level }}</span>
                @if (equippedName(relic); as cn) {
                  <span class="rounded bg-panel-3 px-1.5 py-0.5 text-[0.7rem] text-accent">
                    ⚔ {{ cn }}
                  </span>
                }
              </div>

              <!-- Main stat -->
              <div class="rounded-lg border border-edge bg-panel-3 px-3 py-2">
                <div class="flex items-baseline justify-between">
                  <span class="text-xs uppercase tracking-wide text-muted">{{
                    statLabel(relic.main.id)
                  }}</span>
                  <span class="text-sm font-semibold text-ink">{{
                    statValueLabel(relic.main)
                  }}</span>
                </div>
              </div>

              <!-- Substats -->
              @if (relic.subs.length) {
                <div class="grid gap-1">
                  @for (sub of relic.subs; track $index) {
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="text-muted">{{ statLabel(sub.id) }}</span>
                      <span class="flex items-center gap-1.5">
                        <span class="font-medium text-ink">{{ statValueLabel(sub) }}</span>
                        <button
                          class="btn !px-1.5 !py-0.5 text-[0.7rem]"
                          [disabled]="store.essence() < store.rerollCostOf(relic)"
                          [title]="'Reroll — ' + store.rerollCostOf(relic) + ' essence'"
                          (click)="store.rerollRelicSub(relic.id, $index)"
                        >
                          🎲 {{ store.rerollCostOf(relic) }}
                        </button>
                      </span>
                    </div>
                  }
                </div>
              }

              <!-- Actions -->
              <div class="mt-auto grid gap-2 pt-1">
                @if (relic.level >= maxLevel) {
                  <button class="btn btn-gold" disabled>MAX +{{ maxLevel }}</button>
                } @else {
                  <button
                    class="btn btn-primary"
                    [disabled]="!store.canUpgradeRelic(relic)"
                    (click)="store.upgradeRelicById(relic.id)"
                  >
                    Level up — 🪙 {{ formatNumber(upCost(relic).gold) }} · 🔩
                    {{ upCost(relic).cores }}
                  </button>
                }

                @if (armed() === relic.id) {
                  <div class="flex items-center gap-2">
                    <button class="btn btn-danger flex-1" (click)="confirmSalvage(relic)">
                      Confirm salvage
                    </button>
                    <button class="btn" (click)="armed.set(null)">Cancel</button>
                  </div>
                } @else {
                  <button class="btn btn-danger" (click)="armed.set(relic.id)">
                    Salvage — 🟣 +{{ salvageGain(relic) }}
                  </button>
                }
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
})
export class RelicsPanel {
  store = inject(GameStore);

  readonly slots: (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];
  readonly maxLevel = MAX_RELIC_LEVEL;

  readonly slotFilter = signal<number | null>(null);
  readonly armed = signal<string | null>(null);

  // helpers exposed to template
  statLabel = statLabel;
  statValueLabel = statValueLabel;
  setName = setName;
  formatNumber = formatNumber;

  slotName = (slot: 1 | 2 | 3 | 4 | 5 | 6): string => SLOT_NAME[slot];
  slotEmoji = (slot: 1 | 2 | 3 | 4 | 5 | 6): string => SLOT_EMOJI[slot];
  elementColor = (el: string): string => ELEMENT_COLORS[el] ?? '#8a94a8';
  setColor = (setId: string): string => RELIC_SETS_BY_ID[setId as Relic['setId']]?.color ?? '#8a94a8';
  rarityColor = (r: number): string => RARITY[r]?.color ?? '#8a94a8';
  rarityLabel = (r: number): string => RARITY[r]?.label ?? 'Common';

  upCost = (relic: Relic) => this.store.relicUpgradeCostOf(relic);
  salvageGain = (relic: Relic): number => salvageEssence(relic.rarity, relic.level);

  equippedName(relic: Relic): string | null {
    if (!relic.equippedTo) return null;
    const inst = this.store.roster().find((c) => c.uid === relic.equippedTo);
    return inst ? this.store.getDef(inst.defId)?.name ?? null : null;
  }

  readonly filtered = computed<Relic[]>(() => {
    const slot = this.slotFilter();
    let list = this.store.relics();
    if (slot !== null) list = list.filter((r) => r.slot === slot);
    return [...list].sort((a, b) => b.rarity - a.rarity || b.level - a.level);
  });

  confirmSalvage(relic: Relic): void {
    this.store.salvageRelic(relic.id);
    this.armed.set(null);
  }
}
