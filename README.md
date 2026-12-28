# Little Postman

A storybook route puzzle about planning a path, collecting three inks, and delivering every letter without crossing your trail.

Built with TypeScript, Phaser 3, and Vite. Runs in modern desktop and mobile browsers.

## Play

Start with **Story · Chapters** to explore 100 deliveries across ten illustrated chapters. Replay a delivery to improve its stars or collect a missed stamp.

- **Story** — deliver at your own pace and unlock the next board.
- **Rush Post** — complete as many deliveries as possible before the three-minute timer ends.
- **Ink-Saver** — complete each route within a tile budget.
- **Challenge Preview** — an optional, separate 12-delivery set with more involved routes, ice, ink mixing, and one-way entrances. Open the chapter book and choose **Try the 12-level Challenge Preview**. It uses its own local save.

## Controls

- **Mouse** — click a neighboring tile to move.
- **Keyboard** — Arrow keys or WASD to move, H for a hint, Z or Backspace to undo, R to reset, P or Esc to pause, M to toggle music.
- **Touch** — tap a neighboring tile or drag from the courier along the route.
- **Story book** — press B during Story or on the title screen. Use left/right arrows to change chapters, Tab and Enter to select, and Esc to close.

Collect all three inks before reaching the post office. Routes cannot cross themselves. Blue ice slides the courier forward, and every tile in a slide counts. On mixing boards, collect inks one and two before ink three. Gold stamps are optional detours worth 150 points.

## Run locally

Requires Node.js 22.13 or later.

```sh
npm ci
npm run dev
```

## Build and checks

```sh
npm run build
npm test
npm run lint
npm run format:check
npm run check
```

The production build is written to `dist/`.

## Project structure

- `src/main.ts` creates the Phaser game.
- `src/scenes/` contains the main game scene.
- `src/core/` contains board generation, movement, route solving, scoring, chapters, and save data.
- `src/input/` handles keyboard and pointer input.
- `src/rendering/` draws boards and game effects.
- `src/ui/` contains the HUD, buttons, and chapter book.
- `src/audio/` manages music, sound effects, and volume.
- `tests/` contains Node.js tests.

## License

The repository does not currently include a single license granting rights to all game code and assets. The Phaser engine is distributed under its own license. The bundled soundtrack is third-party content under the Pixabay Content License. Review each asset’s terms before redistributing or reusing it.
