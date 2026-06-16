import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CombatEvent, CombatResult, CombatUnit } from '../game/models';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { formatNumber } from '../game/format';
import { UiState } from '../ui-state';
import { Portrait } from './portrait';

interface UnitView {
  unit: CombatUnit;
  hp: number;
  pct: number;
  dead: boolean;
  active: boolean;
}

interface LogLine {
  icon: string;
  text: string;
  tone: 'dmg' | 'heal' | 'shield' | 'status' | 'death' | 'info';
}

const SPEEDS = [
  { label: '1x', ms: 650 },
  { label: '2x', ms: 320 },
  { label: '4x', ms: 140 },
];

@Component({
  selector: 'app-combat-viewer',
  standalone: true,
  template: `
    @if (ui.combat(); as data) {
      <div
        class="fixed inset-0 z-[1000] grid place-items-center bg-black/70 p-4 animate-slide-in"
        (click)="ui.closeCombat()"
      >
        <div
          class="flex max-h-[85vh] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-edge bg-panel shadow-[0_24px_60px_rgba(0,0,0,0.6)] animate-pop"
          (click)="$event.stopPropagation()"
        >
          <!-- header -->
          <div class="flex items-center justify-between gap-3 border-b border-edge px-5 py-4">
            <div class="min-w-0">
              <div class="truncate text-lg font-semibold text-ink">{{ data.title }}</div>
              <div class="mt-0.5 text-[0.78rem] text-muted">
                Turn {{ data.result.turns }} · Event {{ step() }} / {{ totalEvents() }}
              </div>
            </div>
            @if (ended()) {
              @if (data.result.win) {
                <span
                  class="flex-none rounded-lg border border-[#3fbf6b] bg-[#3fbf6b]/15 px-3 py-1 text-sm font-bold uppercase tracking-wide text-[#5fd86b] animate-pop"
                  >Victory</span
                >
              } @else {
                <span
                  class="flex-none rounded-lg border border-[#ff5a5a] bg-[#ff5a5a]/15 px-3 py-1 text-sm font-bold uppercase tracking-wide text-[#ff7a6b] animate-pop"
                  >Defeat</span
                >
              }
            }
          </div>

          <!-- action banner -->
          <div class="grid h-9 place-items-center border-b border-edge bg-panel-2 px-4">
            @if (actionLabel(); as label) {
              <span class="truncate text-sm text-accent animate-pop">{{ label }}</span>
            } @else {
              <span class="text-sm text-muted">Battle replay</span>
            }
          </div>

          <!-- arena -->
          <div class="grid flex-auto grid-cols-2 gap-3 overflow-y-auto p-4">
            <!-- party -->
            <div class="flex flex-col gap-2">
              <div class="text-[0.72rem] font-semibold uppercase tracking-wide text-muted">Party</div>
              @for (u of partyViews(); track u.unit.id) {
                <ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{ u: u, party: true }" />
              }
            </div>
            <!-- enemies -->
            <div class="flex flex-col gap-2">
              <div class="text-[0.72rem] font-semibold uppercase tracking-wide text-muted">Enemies</div>
              @for (u of enemyViews(); track u.unit.id) {
                <ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{ u: u, party: false }" />
              } @empty {
                <div class="rounded-xl border border-edge bg-panel-2 p-3 text-sm text-muted">Waiting for wave…</div>
              }
            </div>
          </div>

          <!-- battle log -->
          <div class="border-t border-edge bg-panel-2 px-4 py-2">
            <div #logBox class="flex max-h-28 flex-col gap-0.5 overflow-y-auto text-[0.78rem] leading-5">
              @for (line of logLines(); track $index) {
                <div
                  [class.text-[#ff7a6b]]="line.tone === 'dmg' || line.tone === 'death'"
                  [class.text-[#5fd86b]]="line.tone === 'heal'"
                  [class.text-accent]="line.tone === 'shield'"
                  [class.text-gold]="line.tone === 'status'"
                  [class.text-muted]="line.tone === 'info'"
                >
                  {{ line.icon }} {{ line.text }}
                </div>
              } @empty {
                <div class="text-muted">No actions yet.</div>
              }
            </div>
          </div>

          <!-- controls -->
          <div class="flex flex-wrap items-center gap-2 border-t border-edge px-4 py-3">
            <button type="button" class="btn btn-primary" (click)="togglePlay()" [disabled]="ended()">
              {{ playing() ? '⏸ Pause' : '▶ Play' }}
            </button>
            <button type="button" class="btn btn-gold" (click)="cycleSpeed()">⏩ {{ speedLabel() }}</button>
            <button type="button" class="btn" (click)="skipToEnd()">⏭ Skip</button>
            <span class="flex-auto"></span>
            <button type="button" class="btn btn-danger" (click)="ui.closeCombat()">✕ Close</button>
          </div>
        </div>
      </div>
    }

    <!-- unit card template -->
    <ng-template #card let-u="u" let-party="party">
      <div
        class="relative flex items-center gap-2.5 rounded-xl border bg-panel-2 px-3 py-2 transition-all duration-150"
        [style.--elem]="elemColor(u.unit.element)"
        [class.border-[var(--elem)]]="!u.dead"
        [class.border-edge]="u.dead"
        [class.opacity-40]="u.dead"
        [class.grayscale]="u.dead"
        [class.ring-2]="u.active"
        [class.ring-accent]="u.active"
        [class.scale-[1.03]]="u.active"
      >
        <div
          class="grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-lg bg-panel-3 text-[1.4rem] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--elem)_45%,transparent)]"
        >
          <app-portrait [emoji]="u.unit.emoji" [image]="u.unit.image" [alt]="u.unit.name" />
        </div>
        <div class="min-w-0 flex-auto">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate text-sm font-semibold text-[var(--elem)]">{{ u.unit.name }}</span>
            <span class="flex-none text-[0.72rem] text-muted">{{ fmt(u.hp) }} / {{ fmt(u.unit.hpMax) }}</span>
          </div>
          <div class="mt-1 h-[6px] overflow-hidden rounded-full bg-panel-3">
            <div
              class="h-full rounded-full transition-[width] duration-200"
              [class.bg-[#3fbf6b]]="!u.dead && party"
              [class.bg-[#ff5a5a]]="!u.dead && !party"
              [class.bg-[#555]]="u.dead"
              [style.width.%]="u.pct"
            ></div>
          </div>
        </div>
      </div>
    </ng-template>
  `,
  imports: [NgTemplateOutlet, Portrait],
})
export class CombatViewer implements OnDestroy {
  protected ui = inject(UiState);

  protected step = signal(0);
  protected playing = signal(false);
  protected speedIdx = signal(0);

  private timer: ReturnType<typeof setInterval> | null = null;

  /** id -> CombatUnit, from party + every wave. Recomputed per result. */
  private registry = computed<Map<string, CombatUnit>>(() => {
    const data = this.ui.combat();
    const map = new Map<string, CombatUnit>();
    if (!data) return map;
    for (const u of data.result.party) map.set(u.id, u);
    for (const e of data.result.events) {
      if (e.type === 'wave') for (const u of e.units) map.set(u.id, u);
    }
    return map;
  });

  protected totalEvents = computed(() => this.ui.combat()?.result.events.length ?? 0);

  /** events applied so far. */
  private applied = computed<CombatEvent[]>(() => {
    const data = this.ui.combat();
    if (!data) return [];
    return data.result.events.slice(0, this.step());
  });

  /** current hp per unit id after replaying applied events. */
  private hp = computed<Map<string, number>>(() => {
    const reg = this.registry();
    const map = new Map<string, number>();
    for (const [id, u] of reg) map.set(id, u.hpMax);
    for (const e of this.applied()) {
      switch (e.type) {
        case 'damage':
        case 'dot': {
          const cur = map.get(e.unitId) ?? 0;
          map.set(e.unitId, Math.max(0, cur - e.amount));
          break;
        }
        case 'heal': {
          const u = reg.get(e.unitId);
          const cur = map.get(e.unitId) ?? 0;
          const max = u ? u.hpMax : cur;
          map.set(e.unitId, Math.min(max, cur + e.amount));
          break;
        }
        case 'death':
          map.set(e.unitId, 0);
          break;
      }
    }
    return map;
  });

  /** id of the most recent caster within applied range. */
  private activeId = computed<string | null>(() => {
    const ev = this.applied();
    for (let i = ev.length - 1; i >= 0; i--) {
      const e = ev[i];
      if (e.type === 'cast') return e.unitId;
    }
    return null;
  });

  protected actionLabel = computed<string | null>(() => {
    const ev = this.applied();
    for (let i = ev.length - 1; i >= 0; i--) {
      const e = ev[i];
      if (e.type === 'cast') {
        const u = this.registry().get(e.unitId);
        return `${u?.name ?? 'Unit'} used ${e.ability}`;
      }
    }
    return null;
  });

  protected ended = computed(() => this.applied().some((e) => e.type === 'end'));

  private toView = (u: CombatUnit): UnitView => {
    const hp = this.hp().get(u.id) ?? u.hpMax;
    return {
      unit: u,
      hp,
      pct: u.hpMax > 0 ? Math.max(0, Math.min(100, (hp / u.hpMax) * 100)) : 0,
      dead: hp <= 0,
      active: this.activeId() === u.id,
    };
  };

  protected partyViews = computed<UnitView[]>(() => {
    const data = this.ui.combat();
    if (!data) return [];
    return data.result.party.map(this.toView);
  });

  /** current enemy wave = units of the last wave event with index <= applied. */
  protected enemyViews = computed<UnitView[]>(() => {
    let units: CombatUnit[] = [];
    for (const e of this.applied()) {
      if (e.type === 'wave') units = e.units;
    }
    return units.map(this.toView);
  });

  protected logLines = computed<LogLine[]>(() => {
    const reg = this.registry();
    const name = (id: string) => reg.get(id)?.name ?? 'Unit';
    const lines: LogLine[] = [];
    for (const e of this.applied()) {
      switch (e.type) {
        case 'wave':
          lines.push({ icon: '⚔️', text: `Wave ${e.index + 1} of ${e.total}`, tone: 'info' });
          break;
        case 'cast':
          lines.push({ icon: '✦', text: `${name(e.unitId)} casts ${e.ability}`, tone: 'info' });
          break;
        case 'damage':
          lines.push({
            icon: '💥',
            text: `${name(e.unitId)} takes ${formatNumber(e.amount)}${e.crit ? ' (CRIT)' : ''}${
              e.advantage > 0 ? ' [strong]' : e.advantage < 0 ? ' [weak]' : ''
            }`,
            tone: 'dmg',
          });
          break;
        case 'dot':
          lines.push({ icon: '🔥', text: `${name(e.unitId)} suffers ${formatNumber(e.amount)} ${e.dot}`, tone: 'dmg' });
          break;
        case 'heal':
          lines.push({ icon: '✨', text: `${name(e.unitId)} heals ${formatNumber(e.amount)}`, tone: 'heal' });
          break;
        case 'shield':
          lines.push({ icon: '🛡️', text: `${name(e.unitId)} shielded ${formatNumber(e.amount)}`, tone: 'shield' });
          break;
        case 'status':
          lines.push({ icon: e.good ? '⬆️' : '⬇️', text: `${name(e.unitId)} — ${e.label}`, tone: 'status' });
          break;
        case 'passive':
          lines.push({ icon: '🌟', text: `${name(e.unitId)} — ${e.label}`, tone: 'status' });
          break;
        case 'death':
          lines.push({ icon: '☠️', text: `${name(e.unitId)} falls`, tone: 'death' });
          break;
        case 'end':
          lines.push({ icon: e.win ? '🏆' : '💀', text: e.win ? 'Victory!' : 'Defeat…', tone: 'info' });
          break;
      }
    }
    return lines.slice(-40);
  });

  protected speedLabel = computed(() => SPEEDS[this.speedIdx()].label);

  private logBox = viewChild<ElementRef<HTMLDivElement>>('logBox');

  constructor() {
    // Reset & autoplay whenever a new combat result opens.
    effect(() => {
      const data = this.ui.combat();
      this.stopTimer();
      if (data) {
        this.step.set(0);
        this.playing.set(true);
        this.startTimer();
      } else {
        this.playing.set(false);
      }
    });

    // Keep the battle log pinned to the latest line as events stream in.
    afterRenderEffect(() => {
      this.logLines(); // track: re-run after each new log line renders
      const el = this.logBox()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  protected elemColor(el: string): string {
    return ELEMENT_COLORS[el] ?? '#888';
  }

  protected fmt(n: number): string {
    return formatNumber(n);
  }

  protected togglePlay(): void {
    if (this.ended()) return;
    if (this.playing()) {
      this.playing.set(false);
      this.stopTimer();
    } else {
      this.playing.set(true);
      this.startTimer();
    }
  }

  protected cycleSpeed(): void {
    this.speedIdx.update((i) => (i + 1) % SPEEDS.length);
    if (this.playing()) this.startTimer();
  }

  protected skipToEnd(): void {
    this.playing.set(false);
    this.stopTimer();
    this.step.set(this.totalEvents());
  }

  private startTimer(): void {
    this.stopTimer();
    const ms = SPEEDS[this.speedIdx()].ms;
    this.timer = setInterval(() => {
      const total = this.totalEvents();
      if (this.step() >= total) {
        this.playing.set(false);
        this.stopTimer();
        return;
      }
      this.step.update((s) => Math.min(total, s + 1));
    }, ms);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }
}
