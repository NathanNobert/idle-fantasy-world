import { Component, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { GachaPull } from '../game/models';
import { GACHA_TABLE, PITY_THRESHOLD } from '../game/data/gacha.data';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { Portrait } from './portrait';

@Component({
  selector: 'app-gacha-panel',
  standalone: true,
  imports: [Portrait],
  template: `
    <section class="grid gap-5">
      <div
        class="rounded-2xl border border-edge p-6 text-center bg-[radial-gradient(120%_120%_at_50%_0%,rgba(124,92,255,0.18),transparent_55%),var(--color-panel)]"
      >
        <h2 class="mb-1">✨ Summoning Altar</h2>
        <p class="mb-4 text-sm text-muted">
          Spend Mystic Scrolls to summon heroes. Every pull builds toward a guaranteed 5★.
        </p>

        <div class="mb-4 flex flex-wrap justify-center gap-4 text-[0.85rem]">
          @for (row of table; track row.rarity) {
            <span [style.color]="row.rarity === 5 ? 'var(--gold)' : 'var(--muted)'">
              {{ stars(row.rarity) }} {{ pct(row.weight) }}
            </span>
          }
        </div>

        <div class="mx-auto mb-5 max-w-[360px]">
          <div class="h-[7px] overflow-hidden rounded bg-panel-3">
            <div
              class="h-full bg-[linear-gradient(90deg,#7c5cff,var(--color-gold))] transition-[width] duration-300 ease-in-out"
              [style.width.%]="pityPct()"
            ></div>
          </div>
          <span class="mt-1.5 block text-[0.78rem] text-muted"
            >Pity: {{ store.pityRemaining() }} pulls to guaranteed ★★★★★</span
          >
        </div>

        <div class="flex flex-wrap justify-center gap-3">
          <button class="btn btn-primary" [disabled]="store.scrolls() < 1" (click)="summon(1)">
            Summon ×1 · 📜 1
          </button>
          <button
            class="btn btn-primary btn-lg"
            [disabled]="store.scrolls() < 10"
            (click)="summon(10)"
          >
            Summon ×10 · 📜 10
          </button>
        </div>
      </div>

      @if (lastPulls().length) {
        <div>
          <h3 class="mb-3 text-[0.95rem] text-muted">Latest summons</h3>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5">
            @for (p of lastPulls(); track $index) {
              <div
                class="relative flex animate-pop flex-col items-center gap-0.5 rounded-xl border px-2 py-3.5 border-[color-mix(in_srgb,var(--elem)_45%,transparent)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--elem)_20%,transparent),var(--color-panel-2))]"
                [style.--elem]="color(p.def.element)"
                [class.border-gold]="p.def.rarity === 5"
                [class.shadow-[0_0_22px_color-mix(in_srgb,var(--color-gold)_45%,transparent)]]="
                  p.def.rarity === 5
                "
              >
                <span class="overflow-hidden text-[2rem]"><app-portrait [emoji]="p.def.emoji" [image]="p.def.image" [alt]="p.def.name" /></span>
                <span class="text-center text-[0.8rem] font-semibold">{{ p.def.name }}</span>
                <span class="text-[0.75rem] text-gold">{{ stars(p.def.rarity) }}</span>
                <span
                  class="text-[0.6rem] uppercase tracking-[0.5px]"
                  [class.text-[#5fd86b]]="p.isNew"
                  [class.font-bold]="p.isNew"
                  [class.text-accent]="!p.isNew"
                  >{{ p.isNew ? 'NEW!' : '+' + p.shardsGained + ' 🔹' }}</span
                >
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class GachaPanel {
  store = inject(GameStore);
  table = GACHA_TABLE;
  lastPulls = signal<GachaPull[]>([]);

  summon(count: number): void {
    const results = this.store.pullMany(count);
    if (results.length) this.lastPulls.set(results);
  }

  pityPct(): number {
    return ((PITY_THRESHOLD - this.store.pityRemaining()) / PITY_THRESHOLD) * 100;
  }

  stars(n: number): string {
    return '★'.repeat(n);
  }
  pct(weight: number): string {
    return `${(weight * 100).toFixed(0)}%`;
  }
  color(element: string): string {
    return ELEMENT_COLORS[element];
  }
}
