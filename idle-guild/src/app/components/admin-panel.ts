import { Component, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { CHAMPIONS, ELEMENT_COLORS } from '../game/data/champions.data';
import { formatNumber } from '../game/format';

@Component({
  selector: 'app-admin-panel',
  standalone: true,
  template: `
    <section class="grid gap-5">
      <div class="rounded-xl border border-[#e0556b]/40 bg-[#e0556b]/10 px-4 py-3 text-sm text-muted">
        🛠️ <span class="font-semibold text-ink">Dev tools</span> — for testing only. These mimic
        what a future shop/store might grant. Not part of normal play.
      </div>

      <!-- Live state -->
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div class="rounded-xl border border-edge bg-panel-2 p-3">
          <div class="text-[0.7rem] uppercase tracking-wide text-muted">Gold</div>
          <div class="text-lg font-semibold">🪙 {{ gold() }}</div>
        </div>
        <div class="rounded-xl border border-edge bg-panel-2 p-3">
          <div class="text-[0.7rem] uppercase tracking-wide text-muted">Scrolls</div>
          <div class="text-lg font-semibold">📜 {{ store.scrolls() }}</div>
        </div>
        <div class="rounded-xl border border-edge bg-panel-2 p-3">
          <div class="text-[0.7rem] uppercase tracking-wide text-muted">Energy</div>
          <div class="text-lg font-semibold">⚡ {{ energy() }}/{{ store.maxEnergy() }}</div>
        </div>
        <div class="rounded-xl border border-edge bg-panel-2 p-3">
          <div class="text-[0.7rem] uppercase tracking-wide text-muted">Champions</div>
          <div class="text-lg font-semibold">🛡️ {{ store.roster().length }}</div>
        </div>
      </div>

      <!-- Currency / resources -->
      <div class="grid gap-2">
        <h3 class="m-0 text-[0.95rem]">Resources</h3>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" (click)="store.devAddScrolls(10)">+10 📜</button>
          <button class="btn btn-primary" (click)="store.devAddScrolls(100)">+100 📜</button>
          <button class="btn btn-gold" (click)="store.devAddGold(10000)">+10k 🪙</button>
          <button class="btn btn-gold" (click)="store.devAddGold(1000000)">+1M 🪙</button>
          <button class="btn" (click)="store.devRefillEnergy()">Refill ⚡</button>
        </div>
      </div>

      <!-- Castle / World -->
      <div class="grid gap-2">
        <h3 class="m-0 text-[0.95rem]">Castle & World</h3>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" (click)="store.devUpgradeCastle()">
            +1 all buildings (Keep Lv {{ store.keepLevel() }})
          </button>
          <button class="btn" (click)="store.devUnlockWorld()">Unlock all regions</button>
        </div>
      </div>

      <!-- Relics -->
      <div class="grid gap-2">
        <h3 class="m-0 text-[0.95rem]">Relics</h3>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" (click)="store.devGrantRelics(6)">+6 random relics</button>
          <button class="btn btn-primary" (click)="store.devGrantRelics(30)">+30 random relics</button>
          <button class="btn" (click)="store.devAddCores(100)">+100 🔩 cores</button>
          <button class="btn" (click)="store.devAddEssence(100)">+100 🟣 essence</button>
        </div>
      </div>

      <!-- Champions -->
      <div class="grid gap-2">
        <h3 class="m-0 text-[0.95rem]">Champions</h3>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-primary" (click)="store.devGrantAllChampions()">
            Grant all champions
          </button>
          <button class="btn" (click)="store.devAddXpToRoster(5000)">+5,000 XP to all</button>
          <button class="btn" (click)="store.devAddXpToRoster(50000)">+50,000 XP to all</button>
          <button class="btn" (click)="store.devAddShardsAll(50)">+50 🔹 shards (all)</button>
        </div>
        <div class="mt-1 flex flex-wrap gap-2">
          @for (c of champions; track c.id) {
            <button
              class="btn !px-3 !py-1.5 text-[0.8rem]"
              [style.--elem]="color(c.element)"
              [style.borderColor]="'color-mix(in srgb, var(--elem) 45%, transparent)'"
              (click)="store.devGrantChampion(c.id)"
              [title]="'Grant ' + c.name"
            >
              {{ c.emoji }} {{ c.name }}
            </button>
          }
        </div>
      </div>

      <!-- Danger zone -->
      <div class="grid gap-2">
        <h3 class="m-0 text-[0.95rem] text-[#ff8aa0]">Danger zone</h3>
        @if (!armed()) {
          <div>
            <button class="btn btn-danger" (click)="armed.set(true)">Wipe save & restart</button>
          </div>
        } @else {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm text-muted">Erase all progress and start a fresh game?</span>
            <button class="btn btn-danger" (click)="wipe()">Yes, wipe everything</button>
            <button class="btn" (click)="armed.set(false)">Cancel</button>
          </div>
        }
      </div>
    </section>
  `,
})
export class AdminPanel {
  store = inject(GameStore);
  champions = CHAMPIONS;
  armed = signal(false);

  gold = () => formatNumber(this.store.gold());
  energy = () => Math.floor(this.store.energy());
  color = (e: string) => ELEMENT_COLORS[e];

  wipe(): void {
    this.store.hardReset();
    this.armed.set(false);
  }
}
