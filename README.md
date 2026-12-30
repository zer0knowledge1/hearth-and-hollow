# Hearth & Hollow

A dark-fantasy mobile game combining **RimWorld**-style autonomous colony survival with **Baldur's Gate 3**-style turn-based d20 tactical combat and branching narrative encounters. Built with **Expo / React Native + TypeScript** for iOS and Android.

## Features

- **RimWorld Colony Simulation (`src/engine/colonySim.ts`)**
  - Autonomous colonists with Hunger, Rest, Mood, Mental Breaks (`Despair` / `Berserk`), and toggleable Work Priorities (`Build`, `Chop`, `Mine`, `Forage`, `Heal`).
  - 8 buildable structures (`Hearthfire`, `Timber Palisade`, `Ironbound Gate`, `Camp Bunk`, `Forager's Plot`, `Runeforge`, `Watchtower`, `Shrine of Echoes`) that carry straight into tactical combat.
  - Dawn → Day → Dusk → Blood Moon cycle with daily garden harvests and shrine Inspiration.
- **Baldur's Gate 3 Tactical Combat (`src/engine/combatSim.ts`, `src/engine/dice.ts`)**
  - Seamless switch from colony management into turn-based combat on the exact same map.
  - Initiative order (`1d20 + DEX`), Movement / Action / Bonus Action economy, High Ground (+2 attack), Cover (+2 AC), Advantage/Disadvantage, Nat 20 Critical Hits, AoE fire hazards (`Ignis Nova`), and Shield Shove knockback.
  - 4 starting classes: **Vanguard**, **Shadowblade**, **Pyromancer**, and **Grave Cleric**.
- **Branching Narrative Events (`src/engine/events.ts`)**
  - Dark-fantasy Storyteller encounters with d20 skill checks (`Persuasion`, `Intimidation`, `Medicine`, `Arcana`, `Deception`, `Religion`, `Investigation`, `Insight`), recruitment, and **Inspiration Rerolls**.
- **Mobile-First Experience**
  - Touch pan/zoom tilemap, thumb-zone Colony/Combat dock, animated d20 dice roller modal, native haptics (`expo-haptics`), and local save/load (`AsyncStorage`).

## Getting Started

```bash
npm install
npm start
```

Scan the QR code with **Expo Go** on Android or iOS, or run:

```bash
npm run android
npm run ios
```

## Checks & Tests

```bash
npm run typecheck
npm test
```
