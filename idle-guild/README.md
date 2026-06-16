# 🏰 Idle Guild

A Summoners-War-style **idle gacha RPG**. Summon champions, assemble parties, and send
them on expeditions that resolve on real-time idle timers for gold, XP, and more scrolls.
Built with **Angular 21 (zoneless + signals)** — no backend, runs 100% in the browser.

## Run it

```bash
npm install      # first time only
npm start        # dev server at http://localhost:4200
npm run build    # production build into dist/
```

Your save lives in `localStorage` (key `idle-guild-save-v1`) and includes offline progress
— energy regenerates and in-flight expeditions resolve based on wall-clock time.

## How the game loop works

1. **Summon** champions with Mystic Scrolls (gacha with pity + duplicate refunds).
2. **Assemble a party** (up to 3) and pick an expedition.
3. Power vs. the dungeon's requirement sets a **success chance**; elemental matchups
   (fire→wood→water→fire, light↔dark) swing it ±.
4. The expedition runs on an **idle timer**, then resolves: gold, champion XP, scrolls.
5. Champions **auto-level**; spend gold on **Guild Hall** upgrades (more energy, regen,
   and a global reward multiplier) to unlock harder dungeons.

## Project layout

| Path | What |
|------|------|
| `src/app/game/models.ts` | Core domain types |
| `src/app/game/combat.ts` | Power, elemental, success-chance & XP math (pure functions) |
| `src/app/game/data/*.ts` | **All balance/content** — champions, dungeons, gacha rates. Edit these to add content. |
| `src/app/game/game-store.ts` | The brain: signal state, gacha, run resolution, tick loop, save/load |
| `src/app/components/*.ts` | Standalone UI panels (resource bar, dungeons, roster, gacha, champion card) |

Adding a champion or dungeon is just a new entry in a `data/` file — no logic changes.

## Roadmap

- **Phase 2 (next):** gear / weapons / augments (equip slots, main + sub stats, set
  bonuses), champion awakening/ascension, multi-stage raids.
- **Phase 3:** async arena / leaderboards (first feature needing a server).
- **Mobile:** wrap the web build with [Capacitor](https://capacitorjs.com/) for iOS/Android
  — game code unchanged; add push notifications for "expedition complete".
