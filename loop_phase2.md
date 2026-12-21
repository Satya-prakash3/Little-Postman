# Phase 2: Advanced Ink Mechanics

## Overview
Adding color mixing mechanics and collectible stamps to deepen the puzzle strategy.

## 1. Ink Mixing (Color Synthesis)

### Concept
Introduce secondary colors that require collecting two primary colors. The player must collect both in a specific order (or any order) to "mix" them before reaching the exit.

### Ink Palette Updates (`levels.ts`)
- Add secondary colors to the palette:
  - Orange = Red + Yellow
  - Purple = Red + Blue  
  - Green = Blue + Yellow
- Modify level generation to sometimes require mixing

### Game Logic (`gameCore.ts`)
- Track collected primary colors as a bitmask
- When `E` is reached, check if required inks are collected
- If mixing required: display which colors were mixed

### UI Updates (`GameScene.ts`)
- Show "Mixing" indicator when all required inks collected
- Display mixed color at exit

## 2. Collectible Stamps

### Concept
Optional high-risk items on dangerous side-paths. Not required for completion but provide massive score bonuses and unlock "Stamps" in the postcard gallery.

### Implementation
- `Level` interface: add `stamps` count and `stampPositions`
- Level generator: occasionally place stamp tiles (different visual, e.g., star or postage symbol)
- Stamp collection: adds to `GameSave.achievements` and score multiplier
- Visual: distinct icon (gold star with postage symbol)

### UI Updates
- Stamp count in HUD
- Postcard gallery: stamps shown as unlocked icons

## Technical Details

### `Level` interface changes:
```typescript
interface Level {
  // ... existing fields
  stampCount: number;
  stampPositions: Cell[];
  requiresMixing: boolean;
  mixedInk: string; // e.g. "Purple", "Orange", "Green"
}
```

### `GameSave` changes:
- Stamps collected tracked per level
- Score multiplier when stamps collected

### Visual design:
- Stamp tile: gold color with small postage symbol
- Mixed ink: overlay of the two primary colors
- HUD stamp indicator: small star icons
