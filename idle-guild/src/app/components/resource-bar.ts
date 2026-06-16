import { Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { formatNumber } from '../game/format';

@Component({
  selector: 'app-resource-bar',
  standalone: true,
  template: `
    <header
      class="flex flex-wrap items-center gap-4 px-4 py-[0.7rem] bg-panel border-b border-edge shadow-[0_2px_12px_rgba(0,0,0,0.3)]"
    >
      <div class="flex items-center gap-2 font-bold">
        <span class="text-2xl">🏰</span>
        <span class="bg-gradient-to-r from-gold to-[#fff2cf] bg-clip-text text-transparent tracking-[0.5px]">Idle Guild</span>
      </div>

      <div class="flex flex-wrap gap-[0.6rem] flex-auto">
        <div
          class="flex items-center gap-[0.4rem] px-[0.7rem] py-[0.4rem] rounded-lg bg-panel-2 border border-edge tabular-nums"
          title="Gold"
        >
          <span class="text-[1.1rem]">🪙</span><span class="font-semibold">{{ gold() }}</span>
        </div>
        <div
          class="flex items-center gap-[0.4rem] px-[0.7rem] py-[0.4rem] rounded-lg bg-panel-2 border border-edge tabular-nums"
          title="Mystic Scrolls — summon currency"
        >
          <span class="text-[1.1rem]">📜</span><span class="font-semibold">{{ scrolls() }}</span>
        </div>
        <div
          class="flex items-center gap-[0.4rem] px-[0.7rem] py-[0.4rem] rounded-lg bg-panel-2 border border-edge tabular-nums"
          title="Enhancement Cores — level up relics"
        >
          <span class="text-[1.1rem]">🔩</span><span class="font-semibold">{{ cores() }}</span>
        </div>
        <div
          class="flex items-center gap-[0.4rem] px-[0.7rem] py-[0.4rem] rounded-lg bg-panel-2 border border-edge tabular-nums"
          title="Essence — reroll relic substats"
        >
          <span class="text-[1.1rem]">🟣</span><span class="font-semibold">{{ essence() }}</span>
        </div>
        <div
          class="relative flex flex-col items-start gap-[0.15rem] min-w-[150px] px-[0.7rem] py-[0.4rem] rounded-lg bg-panel-2 border border-edge tabular-nums"
          title="Energy — spent on expeditions, regenerates over time"
        >
          <span class="absolute left-[0.7rem] top-[0.4rem] text-[1.1rem]">⚡</span>
          <span class="flex items-baseline pl-[1.6rem] font-semibold"
            >{{ energy() }}<span class="text-muted font-normal text-[0.85em]">/{{ maxEnergy() }}</span></span
          >
          <div class="w-full pl-[1.6rem] h-1 rounded-sm bg-panel-3 overflow-hidden">
            <div
              class="h-full bg-gradient-to-r from-[#ffd24a] to-[#ffe9a8] transition-[width] duration-[250ms] ease-linear"
              [style.width.%]="energyPct()"
            ></div>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-[0.6rem]">
        <div class="flex flex-col items-end text-[0.78rem]">
          <span class="font-semibold">🏰 Keep Lv {{ keepLevel() }}</span>
          <span class="text-gold">+{{ rewardBonus() }}% rewards</span>
        </div>
        @if (keepMaxed()) {
          <span class="text-[0.78rem] font-semibold text-gold">MAX</span>
        } @else {
          <button
            class="btn btn-gold"
            [disabled]="!store.canUpgradeBuilding('keep')"
            (click)="store.upgradeBuilding('keep')"
            [title]="'Boosts energy cap, regen & rewards, and unlocks new regions'"
          >
            Upgrade Keep · 🪙 {{ upgradeCostLabel() }}
          </button>
        }
      </div>
    </header>
  `,
})
export class ResourceBar {
  store = inject(GameStore);

  gold = computed(() => formatNumber(this.store.gold()));
  scrolls = computed(() => this.store.scrolls());
  cores = computed(() => formatNumber(this.store.cores()));
  essence = computed(() => formatNumber(this.store.essence()));
  energy = computed(() => Math.floor(this.store.energy()));
  maxEnergy = this.store.maxEnergy;
  energyPct = computed(() => (this.store.energy() / this.store.maxEnergy()) * 100);
  keepLevel = this.store.keepLevel;
  keepMaxed = computed(() => this.store.isBuildingMaxed('keep'));
  upgradeCostLabel = computed(() => formatNumber(this.store.buildingUpgradeCostOf('keep')));
  rewardBonus = computed(() => Math.round((this.store.rewardMultiplier() - 1) * 100));
}
