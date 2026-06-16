import { Component, computed, inject, input, output } from '@angular/core';
import { ChampionInstance } from '../game/models';
import { GameStore } from '../game/game-store';
import { levelCapForStars, xpToNext } from '../game/combat';
import { ELEMENT_COLORS } from '../game/data/champions.data';
import { formatNumber } from '../game/format';
import { Portrait } from './portrait';

@Component({
  selector: 'app-champion-card',
  standalone: true,
  imports: [Portrait],
  template: `
    <button
      type="button"
      class="relative flex w-full items-center gap-[0.7rem] overflow-hidden rounded-[14px] border border-[color-mix(in_srgb,var(--elem)_35%,transparent)] bg-[linear-gradient(135deg,color-mix(in_srgb,var(--elem)_12%,transparent),transparent_60%),var(--color-panel-2)] px-[0.8rem] py-[0.7rem] text-left font-[inherit] text-ink transition-[transform,box-shadow,border-color] duration-150"
      [class.cursor-pointer]="interactive()"
      [class.cursor-default]="!interactive()"
      [class.hover:-translate-y-0.5]="interactive()"
      [class.hover:shadow-[0_6px_18px_rgba(0,0,0,0.35)]]="interactive()"
      [class.hover:border-[var(--elem)]]="interactive()"
      [class.border-[var(--elem)]]="selected()"
      [class.shadow-[0_0_0_2px_var(--elem),0_0_18px_color-mix(in_srgb,var(--elem)_45%,transparent)]]="selected()"
      [class.opacity-50]="busy()"
      [class.grayscale-[0.4]]="busy()"
      [style.--elem]="color()"
      (click)="picked.emit(inst().uid)"
    >
      <div
        class="grid h-12 w-12 flex-none place-items-center overflow-hidden rounded-xl bg-[color-mix(in_srgb,var(--elem)_22%,var(--color-panel-3))] text-[1.7rem] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--elem)_40%,transparent)]"
      >
        <app-portrait [emoji]="def().emoji" [image]="def().image" [alt]="def().name" />
      </div>
      <div class="min-w-0 flex-auto">
        <div class="flex justify-between gap-2">
          <span class="overflow-hidden text-ellipsis whitespace-nowrap font-semibold">{{ def().name }}</span>
          <span class="flex-none text-[0.78rem] text-muted">Lv {{ inst().level }}<span class="opacity-60">/{{ cap() }}</span></span>
        </div>
        <div class="mt-[0.1rem] mb-[0.35rem] flex justify-between text-[0.78rem]">
          <span class="tracking-[1px] text-gold">{{ stars() }}</span>
          <span class="text-muted">{{ def().role }}</span>
        </div>
        <div class="mb-[0.35rem] text-[0.82rem] font-semibold text-[var(--elem)]">⚡ {{ power() }} power</div>
        @if (!atMax()) {
          <div class="h-[5px] overflow-hidden rounded-[3px] bg-panel-3" [title]="xpCur() + ' / ' + xpNeed() + ' xp'">
            <div
              class="h-full bg-[linear-gradient(90deg,#7c5cff,#c08bff)] transition-[width] duration-300"
              [style.width.%]="xpPct()"
            ></div>
          </div>
        } @else {
          <div class="h-[5px] overflow-hidden rounded-[3px] bg-panel-3">
            <div
              class="h-full bg-[linear-gradient(90deg,var(--color-gold),#ffe9a8)] transition-[width] duration-300"
              style="width:100%"
            ></div>
          </div>
        }
      </div>
      @if (busy()) {
        <div class="absolute right-2 top-1.5 text-[0.65rem] uppercase tracking-[0.5px] text-muted">On expedition</div>
      }
    </button>
  `,
})
export class ChampionCard {
  private store = inject(GameStore);

  inst = input.required<ChampionInstance>();
  selected = input(false);
  busy = input(false);
  interactive = input(false);
  picked = output<string>();

  def = computed(() => this.store.getDef(this.inst().defId));
  color = computed(() => ELEMENT_COLORS[this.def().element]);
  power = computed(() => formatNumber(this.store.powerOf(this.inst())));
  stars = computed(() => '★'.repeat(this.inst().stars));
  cap = computed(() => levelCapForStars(this.inst().stars));
  atMax = computed(() => this.inst().level >= this.cap());
  xpNeed = computed(() => xpToNext(this.inst().level));
  xpCur = computed(() => this.inst().xp);
  xpPct = computed(() => Math.min(100, (this.xpCur() / this.xpNeed()) * 100));
}
