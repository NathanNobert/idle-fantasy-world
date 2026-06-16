import { Component, computed, inject } from '@angular/core';
import { UiState } from '../ui-state';
import { CompletedRun, Relic, RunMember } from '../game/models';
import { setName, statValueLabel } from '../game/gear';
import { SLOT_EMOJI, SLOT_NAME } from '../game/data/relics.data';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { formatNumber } from '../game/format';
import { Portrait } from './portrait';

const RARITY_COLORS = ['#8a94a8', '#8a94a8', '#5fd86b', '#5fa8ff', '#b07cff', '#ffce5c'];

@Component({
  selector: 'app-run-summary',
  standalone: true,
  imports: [Portrait],
  template: `
    @if (run(); as r) {
      <div class="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" (click)="ui.closeRunSummary()">
        <div
          class="animate-pop flex max-h-[88vh] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-edge bg-panel text-ink shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="relative flex items-center gap-3 border-b border-edge p-4">
            <button
              type="button"
              class="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-panel-3 hover:text-ink"
              aria-label="Close"
              (click)="ui.closeRunSummary()"
            >
              ✕
            </button>
            <span class="text-[2rem]">{{ r.emoji }}</span>
            <div class="min-w-0 pr-8">
              <div class="truncate text-lg font-bold">{{ r.levelName }}</div>
              <div
                class="text-[0.8rem] font-bold"
                [class.text-[#5fd86b]]="r.win"
                [class.text-[#ff6b6b]]="!r.win"
              >
                {{ r.win ? 'VICTORY' : 'DEFEAT' }}
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-4 overflow-y-auto p-4">
            <!-- Rewards -->
            <div>
              <div class="mb-1 text-[0.7rem] uppercase tracking-[1px] text-muted">Rewards</div>
              <div class="flex flex-wrap gap-2 text-[0.85rem]">
                <span class="rounded-lg border border-edge bg-panel-2 px-2.5 py-1 font-semibold">🪙 {{ fmt(r.rewards.gold) }}</span>
                @if (r.rewards.scrolls) {
                  <span class="rounded-lg border border-edge bg-panel-2 px-2.5 py-1 font-semibold">📜 {{ r.rewards.scrolls }}</span>
                }
                @if (r.rewards.cores) {
                  <span class="rounded-lg border border-edge bg-panel-2 px-2.5 py-1 font-semibold">🔩 {{ r.rewards.cores }}</span>
                }
                <span class="rounded-lg border border-edge bg-panel-2 px-2.5 py-1 font-semibold text-accent">✨ {{ r.rewards.champXp }} XP each</span>
              </div>
            </div>

            <!-- Per-champion XP / levels -->
            @if (members().length) {
              <div>
                <div class="mb-1 text-[0.7rem] uppercase tracking-[1px] text-muted">Champions</div>
                <div class="grid gap-1.5">
                  @for (m of members(); track $index) {
                    <div class="flex items-center gap-2.5 rounded-xl border border-edge bg-panel-2 px-3 py-2">
                      <span class="overflow-hidden text-[1.4rem]"><app-portrait [emoji]="m.emoji" [image]="m.image" [alt]="m.name" /></span>
                      <span class="min-w-0 flex-1 truncate font-semibold">{{ m.name }}</span>
                      <span class="text-[0.78rem] text-accent">+{{ fmt(m.xpGained) }} XP</span>
                      <span class="text-[0.82rem] font-semibold tabular-nums">
                        Lv {{ m.levelBefore }}
                        @if (m.levelAfter > m.levelBefore) {
                          <span class="text-[#5fd86b]">→ {{ m.levelAfter }}</span>
                        }
                        @if (m.levelAfter >= m.cap) {
                          <span class="ml-1 text-[0.66rem] text-gold">MAX</span>
                        }
                      </span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Dropped relics -->
            @if (relics().length) {
              <div>
                <div class="mb-1 text-[0.7rem] uppercase tracking-[1px] text-muted">Relics found</div>
                <div class="grid gap-1.5">
                  @for (rel of relics(); track $index) {
                    <div
                      class="flex items-center gap-2 rounded-xl border bg-panel-2 px-3 py-2 text-[0.82rem]"
                      [style.borderColor]="'color-mix(in srgb, ' + elementColor(rel.element) + ' 45%, transparent)'"
                    >
                      <span>{{ slotEmoji(rel.slot) }}</span>
                      <span class="font-semibold" [style.color]="rarityColor(rel.rarity)">{{ setName(rel.setId) }}</span>
                      <span class="text-muted">{{ slotName(rel.slot) }}</span>
                      <span class="ml-auto" [style.color]="elementColor(rel.element)">{{ rel.element }}</span>
                      <span class="font-semibold">{{ mainLabel(rel) }}</span>
                    </div>
                  }
                </div>
              </div>
            } @else if (r.win) {
              <div class="text-[0.8rem] text-muted">No relics dropped this run.</div>
            }

            <button class="btn btn-primary" (click)="replay(r)">▶ Watch the battle</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class RunSummary {
  protected ui = inject(UiState);
  run = computed(() => this.ui.runSummary());
  members = computed<RunMember[]>(() => this.run()?.members ?? []);
  relics = computed<Relic[]>(() => this.run()?.droppedRelics ?? []);

  fmt = formatNumber;
  setName = setName;
  slotName = (s: number) => SLOT_NAME[s as 1];
  slotEmoji = (s: number) => SLOT_EMOJI[s as 1];
  elementColor = (e: string) => ELEMENT_COLORS[e];
  rarityColor = (r: number) => RARITY_COLORS[r] ?? RARITY_COLORS[1];
  mainLabel = (rel: Relic) => statValueLabel(rel.main);

  replay(r: CompletedRun): void {
    this.ui.watchCombat(r.result, r.levelName);
    this.ui.closeRunSummary();
  }
}
