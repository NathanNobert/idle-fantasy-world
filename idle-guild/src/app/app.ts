import { Component, inject, signal } from '@angular/core';
import { GameStore } from './game/game-store';
import { ResourceBar } from './components/resource-bar';
import { CastlePanel } from './components/castle-panel';
import { WorldMapPanel } from './components/world-map-panel';
import { RosterPanel } from './components/roster-panel';
import { RelicsPanel } from './components/relics-panel';
import { GachaPanel } from './components/gacha-panel';
import { AdminPanel } from './components/admin-panel';
import { CombatViewer } from './components/combat-viewer';
import { ChampionDetail } from './components/champion-detail';
import { RelicPicker } from './components/relic-picker';
import { RunSummary } from './components/run-summary';

type Tab = 'castle' | 'world' | 'roster' | 'relics' | 'summon' | 'admin';

@Component({
  selector: 'app-root',
  imports: [
    ResourceBar,
    CastlePanel,
    WorldMapPanel,
    RosterPanel,
    RelicsPanel,
    GachaPanel,
    AdminPanel,
    CombatViewer,
    ChampionDetail,
    RelicPicker,
    RunSummary,
  ],
  templateUrl: './app.html',
})
export class App {
  store = inject(GameStore);
  tab = signal<Tab>('world');

  readonly tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'castle', label: 'Castle', icon: '🏰' },
    { id: 'world', label: 'Expeditions', icon: '🗺️' },
    { id: 'roster', label: 'Champions', icon: '🛡️' },
    { id: 'relics', label: 'Relics', icon: '💎' },
    { id: 'summon', label: 'Summon', icon: '✨' },
    { id: 'admin', label: 'Dev', icon: '🛠️' },
  ];

  // Tab button classes (string-bound to avoid arbitrary-value [class.x] pitfalls).
  private readonly tabBase =
    'flex items-center gap-[0.45rem] px-[1.1rem] py-[0.6rem] rounded-xl border font-semibold cursor-pointer transition';
  readonly tabActive =
    this.tabBase +
    ' bg-accent/20 border-accent text-ink shadow-[0_0_14px_rgba(124,92,255,0.3)]';
  readonly tabIdle =
    this.tabBase + ' bg-panel-2 border-edge text-muted hover:text-ink hover:border-accent';
}
