import { Component, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { BuildingId } from '../game/models';
import {
  BUILDINGS,
  concurrentRunsFor,
  keepEnergyCap,
  keepRegenPerSec,
  keepRewardMult,
  partySizeFor,
  spiresStatMult,
  vaultGoldPerSec,
} from '../game/data/buildings.data';
import { formatNumber } from '../game/format';

@Component({
  selector: 'app-castle-panel',
  standalone: true,
  template: `
    <section class="grid gap-5">
      <div class="flex items-center gap-3">
        <span class="text-[2.2rem]">🏰</span>
        <div>
          <h2 class="m-0">Your Castle</h2>
          <p class="m-0 text-[0.85rem] text-muted">
            Your home base. Upgrade buildings to grow stronger — the Keep gates everything else, so
            raise it to unlock higher tiers and new regions.
          </p>
        </div>
      </div>

      <div class="grid [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))] gap-3">
        @for (b of buildings; track b.id) {
          <div class="grid gap-2 rounded-2xl border border-edge bg-panel p-4">
            <div class="flex items-center gap-3">
              <span class="text-[1.9rem]">{{ b.emoji }}</span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold">{{ b.name }}</span>
                  <span class="text-[0.8rem] font-semibold text-gold">Lv {{ level(b.id) }}</span>
                </div>
                <div class="text-[0.76rem] text-muted">{{ b.blurb }}</div>
              </div>
            </div>

            <p class="m-0 text-[0.8rem] text-muted">{{ b.effect }}</p>

            <div class="rounded-xl border border-edge bg-panel-2 px-3 py-2 text-[0.82rem]">
              <div class="font-semibold text-[var(--color-accent)]">{{ effect(b.id, level(b.id)) }}</div>
              @if (!store.isBuildingMaxed(b.id)) {
                <div class="text-[0.74rem] text-muted">
                  Next: {{ effect(b.id, level(b.id) + 1) }}
                </div>
              }
            </div>

            @if (store.isBuildingMaxed(b.id)) {
              <div class="text-center text-[0.85rem] font-semibold text-gold">Fully upgraded ⭐</div>
            } @else if (store.isBuildingKeepLocked(b.id)) {
              <button class="btn w-full" disabled>🔒 Raise the Keep to level {{ level(b.id) + 1 }}</button>
            } @else {
              <button
                class="btn btn-gold w-full disabled:cursor-not-allowed disabled:opacity-50"
                [disabled]="!store.canUpgradeBuilding(b.id)"
                (click)="store.upgradeBuilding(b.id)"
              >
                Upgrade · 🪙 {{ cost(b.id) }}
              </button>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class CastlePanel {
  store = inject(GameStore);
  buildings = BUILDINGS;

  level(id: BuildingId): number {
    return this.store.buildingLevel(id);
  }
  cost(id: BuildingId): string {
    return formatNumber(this.store.buildingUpgradeCostOf(id));
  }

  /** Human-readable effect of a building at a given level. */
  effect(id: BuildingId, lvl: number): string {
    switch (id) {
      case 'keep':
        return `⚡ cap ${keepEnergyCap(lvl)} · +${Math.round((keepRewardMult(lvl) - 1) * 100)}% rewards`;
      case 'barracks':
        return `Party of ${partySizeFor(lvl)} · ${concurrentRunsFor(lvl)} expedition${concurrentRunsFor(lvl) > 1 ? 's' : ''} at once`;
      case 'spires':
        return `+${Math.round((spiresStatMult(lvl) - 1) * 100)}% ATK / DEF / HP / SPD to all champions`;
      case 'vault':
        return `${vaultGoldPerSec(lvl)} 🪙 / sec passively`;
      default:
        return '';
    }
  }
}
