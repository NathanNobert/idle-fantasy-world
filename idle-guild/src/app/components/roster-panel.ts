import { Component, computed, inject } from '@angular/core';
import { GameStore } from '../game/game-store';
import { UiState } from '../ui-state';
import { ChampionCard } from './champion-card';

@Component({
  selector: 'app-roster-panel',
  standalone: true,
  imports: [ChampionCard],
  template: `
    <section class="grid gap-4">
      <div class="flex items-baseline justify-between">
        <h2 class="m-0">🛡️ Your Champions</h2>
        <span class="text-[0.85rem] text-muted">{{ sorted().length }} heroes · tap to inspect</span>
      </div>

      @if (sorted().length) {
        <div class="grid [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))] gap-[0.7rem]">
          @for (c of sorted(); track c.uid) {
            <app-champion-card
              [inst]="c"
              [busy]="isBusy(c.uid)"
              [interactive]="true"
              (picked)="ui.openChampion($event)"
            />
          }
        </div>
      } @else {
        <p class="p-8 text-center text-muted">No champions yet — head to the Summon altar!</p>
      }
    </section>
  `,
})
export class RosterPanel {
  private store = inject(GameStore);
  ui = inject(UiState);

  private busy = computed(() => {
    const set = new Set<string>();
    for (const r of this.store.activeRuns()) for (const uid of r.teamUids) set.add(uid);
    return set;
  });

  sorted = computed(() =>
    [...this.store.roster()].sort((a, b) => {
      const da = this.store.getDef(a.defId);
      const db = this.store.getDef(b.defId);
      if (db.rarity !== da.rarity) return db.rarity - da.rarity;
      return this.store.powerOf(b) - this.store.powerOf(a);
    }),
  );

  isBusy(uid: string): boolean {
    return this.busy().has(uid);
  }
}
