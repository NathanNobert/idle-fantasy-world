import { Injectable, signal } from '@angular/core';
import { CombatResult, CompletedRun, GearSlot } from './game/models';

/** Lightweight UI-only state for the overlay modals, kept out of GameStore. */
@Injectable({ providedIn: 'root' })
export class UiState {
  /** When set, the combat replay viewer is open for this result. */
  readonly combat = signal<{ result: CombatResult; title: string } | null>(null);
  /** When set, the champion detail/ascension modal is open for this instance uid. */
  readonly championUid = signal<string | null>(null);
  /** When set, the relic equip picker is open for this champion + slot. */
  readonly relicPicker = signal<{ uid: string; slot: GearSlot } | null>(null);
  /** When set, the run-summary overlay is open for this completed run. */
  readonly runSummary = signal<CompletedRun | null>(null);
  /** The currently-picked expedition party (champion uids). Lives here so it
   *  survives tab switches that destroy/recreate the world-map panel — letting
   *  the same party be re-sent without re-selecting. */
  readonly partySelection = signal<string[]>([]);

  watchCombat(result: CombatResult, title: string): void {
    this.combat.set({ result, title });
  }
  closeCombat(): void {
    this.combat.set(null);
  }
  openChampion(uid: string): void {
    this.championUid.set(uid);
  }
  closeChampion(): void {
    this.championUid.set(null);
  }
  openRelicPicker(uid: string, slot: GearSlot): void {
    this.relicPicker.set({ uid, slot });
  }
  closeRelicPicker(): void {
    this.relicPicker.set(null);
  }
  openRunSummary(run: CompletedRun): void {
    this.runSummary.set(run);
  }
  closeRunSummary(): void {
    this.runSummary.set(null);
  }
}
