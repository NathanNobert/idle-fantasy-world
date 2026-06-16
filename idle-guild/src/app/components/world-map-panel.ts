import { Component, computed, inject, signal } from '@angular/core';
import { GameStore } from '../game/game-store';
import { ChampionCard } from './champion-card';
import { REGIONS } from '../game/data/world.data';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { ActiveRun, CompletedRun, MapLevel, Region } from '../game/models';
import { LEVELS_BY_ID } from '../game/data/world.data';
import { formatDuration, formatNumber, formatPercent } from '../game/format';
import { UiState } from '../ui-state';

@Component({
  selector: 'app-world-map-panel',
  standalone: true,
  imports: [ChampionCard],
  template: `
    <section class="grid gap-6">
      <!-- Party picker -->
      <div class="grid gap-[0.8rem]">
        <div class="flex items-baseline justify-between">
          <h2 class="m-0">⚔️ Assemble a Party</h2>
          <span class="text-muted text-[0.85rem]"
            >{{ selected().length }}/{{ store.partySize() }} selected ·
            {{ store.activeRuns().length }}/{{ store.maxConcurrentRuns() }} expeditions out</span
          >
        </div>
        <div class="grid [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))] gap-[0.7rem]">
          @for (c of roster(); track c.uid) {
            <app-champion-card
              [inst]="c"
              [interactive]="true"
              [selected]="isSelected(c.uid)"
              [busy]="store.isBusy(c.uid)"
              (picked)="toggle($event)"
            />
          }
        </div>
        <p class="text-muted text-[0.78rem]">
          Your party stays selected after you send it — when the champions return, just hit send again.
        </p>
      </div>

      <!-- Region selector -->
      <div class="grid gap-[0.8rem]">
        <h2 class="m-0">🗺️ World Map</h2>
        <div class="flex flex-wrap gap-2">
          @for (r of regions; track r.id) {
            <button
              type="button"
              class="flex items-center gap-2 rounded-xl border px-3 py-2 font-semibold transition"
              [style.--elem]="color(r.element)"
              [class.cursor-pointer]="store.isRegionUnlocked(r.id)"
              [class.border-[var(--elem)]]="r.id === regionId()"
              [class.bg-[color-mix(in_srgb,var(--elem)_18%,transparent)]]="r.id === regionId()"
              [class.border-edge]="r.id !== regionId()"
              [class.bg-panel-2]="r.id !== regionId()"
              [class.opacity-55]="!store.isRegionUnlocked(r.id)"
              (click)="regionId.set(r.id)"
            >
              <span class="text-[1.2rem]">{{ store.isRegionUnlocked(r.id) ? r.emoji : '🔒' }}</span>
              <span>{{ r.name }}</span>
            </button>
          }
        </div>

        @if (region(); as r) {
          <div
            class="rounded-2xl border p-4 grid gap-3"
            [style.--elem]="color(r.element)"
            [class.border-[color-mix(in_srgb,var(--elem)_35%,transparent)]]="true"
          >
            <div class="flex items-center gap-3">
              <span class="text-[2rem]">{{ r.emoji }}</span>
              <div>
                <div class="font-bold text-[1.1rem]">{{ r.name }}</div>
                <div class="text-[0.8rem] text-[var(--elem)] capitalize">{{ r.element }} region</div>
              </div>
            </div>
            <p class="m-0 text-[0.85rem] text-muted">{{ r.description }}</p>

            @if (!store.isRegionUnlocked(r.id)) {
              <div class="rounded-xl border border-edge bg-panel-2 px-3 py-2 text-[0.85rem] text-muted">
                🔒 {{ lockReason(r) }}
              </div>
            } @else {
              <div class="grid gap-2">
                @for (l of r.levels; track l.id) {
                  <div
                    class="rounded-xl border px-[0.9rem] py-[0.7rem]"
                    [class.border-edge]="!l.isBoss"
                    [class.bg-panel-2]="!l.isBoss"
                    [class.border-[color-mix(in_srgb,var(--color-gold)_45%,transparent)]]="l.isBoss"
                    [class.bg-[color-mix(in_srgb,var(--color-gold)_8%,var(--color-panel-2))]]="l.isBoss"
                    [class.opacity-55]="!store.isLevelUnlocked(l.id)"
                  >
                    <div class="flex items-center gap-2">
                      <span class="font-semibold">{{ l.name }}</span>
                      @if (l.isBoss) {
                        <span class="rounded-full bg-[color-mix(in_srgb,var(--color-gold)_25%,transparent)] px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.5px] text-gold">Boss</span>
                      }
                      @if (store.isLevelCleared(l.id)) {
                        <span class="text-[0.72rem] font-semibold text-[#5fd86b]">✓ cleared</span>
                      }
                      @if (!store.isLevelUnlocked(l.id)) {
                        <span class="ml-auto text-[0.72rem] text-muted">🔒 clear the previous level</span>
                      }
                    </div>

                    @if (store.isLevelUnlocked(l.id)) {
                      <div class="mt-1 flex flex-wrap gap-x-[0.9rem] gap-y-1 text-[0.78rem] [font-variant-numeric:tabular-nums] text-muted">
                        <span title="Recommended power">🛡️ {{ format(l.recommendedPower) }}</span>
                        <span title="Duration">⏱️ {{ duration(l.durationMs) }}</span>
                        <span title="Energy cost">⚡ {{ l.energyCost }}</span>
                        <span>🪙 {{ l.rewards.gold[0] }}–{{ l.rewards.gold[1] }}</span>
                        <span>✨ {{ l.rewards.champXp }}xp</span>
                        @if (!store.isLevelCleared(l.id) && l.firstClearScrolls) {
                          <span class="text-gold">first clear +{{ l.firstClearScrolls }}📜</span>
                        }
                      </div>

                      @if (selected().length) {
                        <div class="mt-1 text-[0.82rem] font-semibold" [style.color]="chanceColor(l)">
                          Success: {{ chanceLabel(l) }}
                          <span class="text-muted font-normal text-[0.76rem]">(power {{ powerLabel(l) }})</span>
                        </div>
                      }

                      <button
                        class="btn btn-primary mt-2 w-full"
                        [disabled]="!canSend(l)"
                        (click)="send(l)"
                      >
                        {{ sendLabel(l) }}
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>

      <!-- Active expeditions -->
      @if (runs().length) {
        <div class="grid gap-[0.8rem]">
          <h2 class="m-0">⏳ In Progress</h2>
          <div class="grid gap-[0.7rem]">
            @for (r of runs(); track r.id) {
              <div class="py-[0.7rem] px-[0.9rem] rounded-xl bg-panel-2 border border-edge">
                <div class="flex justify-between gap-2 items-center mb-[0.4rem]">
                  <span class="font-semibold">{{ levelName(r) }}</span>
                  <span class="flex-1 text-center tracking-[2px]">{{ teamEmojis(r) }}</span>
                  <span class="[font-variant-numeric:tabular-nums] text-gold text-[0.85rem]">{{ remaining(r) }}</span>
                </div>
                <div class="h-2 rounded [border-radius:4px] bg-panel-3 overflow-hidden">
                  <div
                    class="h-full bg-[linear-gradient(90deg,#5fd86b,#a8f0b0)] transition-[width] duration-[250ms] ease-linear"
                    [style.width.%]="progress(r)"
                  ></div>
                </div>
                <div class="mt-[0.4rem] flex items-center justify-between">
                  <span class="text-[0.72rem] text-muted">odds {{ pct(r.successChance) }}</span>
                  <button class="btn !px-3 !py-1 text-[0.78rem]" (click)="watch(r)">▶ Watch</button>
                </div>
              </div>
            }
          </div>
        </div>
      }

      <!-- Recent results -->
      @if (recent().length) {
        <div class="grid gap-[0.8rem]">
          <h2 class="m-0">📜 Recent Results</h2>
          <div class="grid gap-[0.5rem]">
            @for (cr of recent(); track cr.id) {
              <div
                class="flex cursor-pointer items-center gap-3 rounded-xl border border-edge bg-panel-2 px-[0.9rem] py-[0.6rem] transition-colors hover:border-accent"
                (click)="openSummary(cr)"
                title="View reward summary"
              >
                <span class="text-[1.3rem]">{{ cr.emoji }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 font-semibold">
                    {{ cr.levelName }}
                    <span
                      class="text-[0.7rem] font-bold"
                      [class.text-[#5fd86b]]="cr.win"
                      [class.text-[#ff6b6b]]="!cr.win"
                      >{{ cr.win ? 'VICTORY' : 'DEFEAT' }}</span
                    >
                  </div>
                  <div class="text-[0.72rem] text-muted">
                    🪙 {{ cr.rewards.gold }}{{ cr.rewards.scrolls ? ' · 📜 ' + cr.rewards.scrolls : '' }}{{
                      cr.rewards.champXp ? ' · ✨ ' + cr.rewards.champXp : ''
                    }}{{ cr.rewards.cores ? ' · 🔩 ' + cr.rewards.cores : ''
                    }}{{ cr.rewards.relics ? ' · 💎 ' + cr.rewards.relics : '' }}
                  </div>
                </div>
                <button
                  class="btn !px-3 !py-1 text-[0.78rem]"
                  (click)="replay(cr); $event.stopPropagation()"
                >
                  ▶ Replay
                </button>
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class WorldMapPanel {
  store = inject(GameStore);
  ui = inject(UiState);

  regions = REGIONS;
  regionId = signal<string>(REGIONS[0].id);
  // Party selection lives in UiState so it survives tab switches (the panel is
  // destroyed/recreated by the tab @switch) — re-send the same party anytime.
  selected = this.ui.partySelection;

  roster = this.store.roster;
  runs = this.store.activeRuns;
  recent = this.store.recentResults;

  region = computed(() => REGIONS.find((r) => r.id === this.regionId()) ?? null);

  watch(r: ActiveRun): void {
    this.ui.watchCombat(r.result, this.levelName(r));
  }
  replay(cr: CompletedRun): void {
    this.ui.watchCombat(cr.result, cr.levelName);
  }

  isSelected(uid: string): boolean {
    return this.selected().includes(uid);
  }
  toggle(uid: string): void {
    this.selected.update((cur) => {
      if (cur.includes(uid)) return cur.filter((u) => u !== uid);
      if (cur.length >= this.store.partySize()) return cur;
      return [...cur, uid];
    });
  }

  lockReason(r: Region): string {
    if (this.store.keepLevel() < r.requiredKeepLevel) {
      return `Requires Keep level ${r.requiredKeepLevel} — upgrade your castle.`;
    }
    return 'Clear the previous region’s boss to open this region.';
  }

  private partyOut(): boolean {
    return this.selected().some((uid) => this.store.isBusy(uid));
  }
  canSend(l: MapLevel): boolean {
    return (
      this.selected().length > 0 &&
      !this.partyOut() &&
      this.store.isLevelUnlocked(l.id) &&
      this.store.energy() >= l.energyCost &&
      this.store.activeRuns().length < this.store.maxConcurrentRuns()
    );
  }
  /** Keeps the selection so the same party can be re-sent the moment it returns. */
  send(l: MapLevel): void {
    this.store.startRun(l.id, this.selected());
  }
  sendLabel(l: MapLevel): string {
    if (this.selected().length === 0) return 'Select a party';
    if (this.partyOut()) return 'Party is on an expedition';
    if (this.store.activeRuns().length >= this.store.maxConcurrentRuns()) return 'All parties busy';
    if (this.store.energy() < l.energyCost) return `Need ⚡ ${l.energyCost}`;
    return `Send party · ⚡ ${l.energyCost}`;
  }
  openSummary(cr: CompletedRun): void {
    this.ui.openRunSummary(cr);
  }

  // --- odds preview ---
  // Memoized so the Monte-Carlo win-rate sim runs only when the party/region
  // (or gear) changes — NOT every tick. It deliberately does not read now().
  private previews = computed(() => {
    const r = this.region();
    const party = this.selected();
    const map = new Map<string, { power: number; chance: number }>();
    if (r) for (const l of r.levels) map.set(l.id, this.store.previewRun(l.id, party));
    return map;
  });
  private preview(l: MapLevel) {
    return this.previews().get(l.id) ?? { power: 0, chance: 0 };
  }
  chanceLabel(l: MapLevel): string {
    return formatPercent(this.preview(l).chance);
  }
  powerLabel(l: MapLevel): string {
    return formatNumber(this.preview(l).power);
  }
  chanceColor(l: MapLevel): string {
    const c = this.preview(l).chance;
    return c >= 0.8 ? '#5fd86b' : c >= 0.5 ? 'var(--gold)' : '#ff6b6b';
  }

  // --- active run helpers ---
  levelName(r: ActiveRun): string {
    return LEVELS_BY_ID[r.levelId]?.name ?? 'Expedition';
  }
  teamEmojis(r: ActiveRun): string {
    const roster = this.store.roster();
    return r.teamUids
      .map((uid) => roster.find((c) => c.uid === uid))
      .filter(Boolean)
      .map((c) => this.store.getDef(c!.defId).emoji)
      .join(' ');
  }
  progress(r: ActiveRun): number {
    const total = r.endTime - r.startTime;
    return Math.min(100, ((this.store.now() - r.startTime) / total) * 100);
  }
  remaining(r: ActiveRun): string {
    return formatDuration(r.endTime - this.store.now());
  }

  format = formatNumber;
  duration = formatDuration;
  pct = (n: number) => formatPercent(n);
  color = (e: string) => ELEMENT_COLORS[e];
}
