import { Component, computed, inject } from '@angular/core';
import { UiState } from '../ui-state';
import { GameStore } from '../game/game-store';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { RELIC_SETS_BY_ID, SLOT_EMOJI, SLOT_NAME } from '../game/data/relics.data';
import { setName, statValueLabel } from '../game/gear';
import { Relic } from '../game/models';

@Component({
  selector: 'app-relic-picker',
  standalone: true,
  template: `
    @if (ui.relicPicker(); as pick) {
      <div
        class="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
        (click)="ui.closeRelicPicker()"
      >
        <div
          class="animate-pop flex max-h-[88vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-edge bg-panel text-ink shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="relative flex items-center gap-3 border-b border-edge p-4">
            <button
              type="button"
              class="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-panel-3 hover:text-ink"
              aria-label="Close"
              (click)="ui.closeRelicPicker()"
            >
              ✕
            </button>
            <div class="text-lg font-bold">
              Equip {{ SLOT_NAME[pick.slot] }} {{ SLOT_EMOJI[pick.slot] }}
            </div>
          </div>

          <div class="min-h-0 flex-auto space-y-3 overflow-y-auto p-4">
            <!-- Currently equipped -->
            @if (equipped(); as eq) {
              <div
                class="rounded-xl border border-edge bg-panel-2 p-3"
                [style.--elem]="elementColor(eq.element)"
                [style.borderColor]="'color-mix(in srgb, var(--elem) 45%, var(--color-edge))'"
              >
                <div class="text-[0.65rem] uppercase tracking-[1px] text-muted">Equipped</div>
                <div class="mt-1 flex items-center gap-2">
                  <span class="font-semibold" [style.color]="setColor(eq.setId)">
                    {{ setName(eq.setId) }}
                  </span>
                  <span class="text-[0.72rem] font-semibold text-[var(--elem)]">{{ eq.element }}</span>
                  <span
                    class="h-2 w-2 flex-none rounded-full"
                    [style.background]="rarityColor(eq.rarity)"
                  ></span>
                  <span class="text-[0.72rem] text-muted">{{ eq.rarity }}★</span>
                  <span class="text-[0.72rem] font-semibold text-gold">+{{ eq.level }}</span>
                  <span class="ml-auto text-[0.78rem] font-semibold">{{ mainLabel(eq) }}</span>
                </div>
                <div class="mt-1 text-[0.72rem] text-muted">{{ subSummary(eq) }}</div>
                <button
                  type="button"
                  class="btn btn-danger mt-2 w-full"
                  (click)="store.unequipRelic(eq.id)"
                >
                  Unequip
                </button>
              </div>
            }

            <!-- Available -->
            <div class="text-[0.7rem] uppercase tracking-[1px] text-muted">Available</div>
            @if (available().length === 0) {
              <div class="rounded-xl border border-dashed border-edge bg-panel-2 p-4 text-center text-[0.82rem] text-muted">
                No spare relics for this slot — find or unequip some.
              </div>
            } @else {
              @for (r of available(); track r.id) {
                <button
                  type="button"
                  class="block w-full rounded-xl border border-edge bg-panel-2 p-3 text-left transition-colors hover:bg-panel-3"
                  [style.--elem]="elementColor(r.element)"
                  [style.borderColor]="'color-mix(in srgb, var(--elem) 35%, var(--color-edge))'"
                  (click)="pickRelic(r, pick.uid)"
                >
                  <div class="flex items-center gap-2">
                    <span class="font-semibold" [style.color]="setColor(r.setId)">
                      {{ setName(r.setId) }}
                    </span>
                    <span class="text-[0.72rem] font-semibold text-[var(--elem)]">{{ r.element }}</span>
                    <span
                      class="h-2 w-2 flex-none rounded-full"
                      [style.background]="rarityColor(r.rarity)"
                    ></span>
                    <span class="text-[0.72rem] text-muted">{{ r.rarity }}★</span>
                    <span class="text-[0.72rem] font-semibold text-gold">+{{ r.level }}</span>
                    <span class="ml-auto text-[0.78rem] font-semibold">{{ mainLabel(r) }}</span>
                  </div>
                  <div class="mt-1 text-[0.72rem] text-muted">{{ subSummary(r) }}</div>
                </button>
              }
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class RelicPicker {
  protected ui = inject(UiState);
  store = inject(GameStore);

  readonly SLOT_NAME = SLOT_NAME;
  readonly SLOT_EMOJI = SLOT_EMOJI;
  readonly setName = setName;

  equipped = computed<Relic | undefined>(() => {
    const pick = this.ui.relicPicker();
    if (!pick) return undefined;
    return this.store.relicsOf(pick.uid).find((r) => r.slot === pick.slot);
  });

  available = computed<Relic[]>(() => {
    const pick = this.ui.relicPicker();
    if (!pick) return [];
    return this.store.relicsForSlot(pick.slot);
  });

  pickRelic(relic: Relic, uid: string): void {
    this.store.equipRelic(relic.id, uid);
    this.ui.closeRelicPicker();
  }

  mainLabel(r: Relic): string {
    return statValueLabel(r.main);
  }

  subSummary(r: Relic): string {
    if (r.subs.length === 0) return 'No substats';
    return r.subs.map((s) => statValueLabel(s)).join(' · ');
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
}
