# Little Postman

A little journey, one letter at a time.

A storybook route-planning puzzle made with Phaser 3, TypeScript, Vite, and the HTML5 Canvas renderer.

## Run locally

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
```

## Modes and scoring

Choose a delivery style from the title screen:

- **Story Mode** — complete all 100 levels at your own pace.
- **Rush Post** — deliver as many levels as possible before the three-minute timer runs out.
- **Ink-Saver Challenge** — finish each route within its tile budget; the extra ink shrinks as you progress.

Every run is generated from a reproducible seed. Levels include branching paths and loops, three differently colored stamp inks, and a post-office exit that only accepts a complete delivery. The generator verifies at least two valid no-revisit routes before showing a level. Story Mode resumes at the next unlocked delivery and keeps its seed, best level scores, stars, achievements, sound preferences, and tutorial status in local storage.

Difficulty grows across the 100 Story Mode deliveries through longer routes, more junctions, and tighter Ink-Saver budgets. Retry a non-Story run for a fresh layout. Each level shows a target move count (par). Scores reward route efficiency and speed:

`max(100, 500 + max(0, par - moves) * 45 + max(0, round(300 - seconds * 5)))`

One, two, or three stars are awarded for beating par by 0, 1, or 4 moves; a perfect delivery additionally requires three stars and a completion time of 30 seconds or less.

Use **Hint** to highlight a safe next tile, **Undo** to rewind one move, **Reset** to restart the current delivery, and **Pause** to freeze the game and access audio controls. Short synthesized sound effects are generated locally.

Background music is enabled by default and has a separate **Music On/Off** control (also available with **M**). The original soft-piano and gentle-acoustic-guitar track is not included yet. To enable it, add a properly licensed, seamless-looping Ogg Vorbis recording at `public/assets/audio/little-postman-theme.ogg`. Aim for 75–90 BPM with no vocals or aggressive percussion. Until that asset is added, gameplay and sound effects continue normally and the missing track is reported without stopping the game. Music and sound-effect mute preferences are saved independently.

## Controls

- **Mouse:** hover to preview a neighboring tile and click to move.
- **Keyboard:** Arrow keys or **WASD** to move; **H** for a hint; **Z** or **Backspace** to undo; **R** to restart; **P** or **Esc** to pause or resume.
- **Touch:** drag from the courier across neighboring tiles, or tap a neighboring tile.
- On the title screen, use the buttons or press **1**, **2**, or **3** to start a mode.

Run the focused gameplay and persistence tests with `npm test`, and check TypeScript with `npm run typecheck`.

## CrazyGames publishing plan

1. Finish playtesting all 100 randomized levels, verify difficulty progression, scoring and mode behavior, then run the production build and test at common desktop and mobile viewport sizes.
2. Prepare the store description and controls, three original cover images (landscape 1920x1080, portrait 800x1200, square 800x800), and the required preview video.
3. Submit through the CrazyGames Developer Portal and use its preview/QA tool to check the uploaded build and metadata.
4. For a **Basic Launch**, the SDK is optional and CrazyGames monetization is disabled. Keep the game free of external ads. Current technical limits include a 50 MB initial download, 250 MB total files, and 1,500 files; the mobile-homepage initial download limit is 20 MB.
5. If invited to **Full Launch**, integrate and test the CrazyGames SDK, including gameplay start/stop events and the platform mute setting. Serve ads only through its SDK and re-run QA.

See the [CrazyGames requirements](https://docs.crazygames.com/requirements/intro/), [technical requirements](https://docs.crazygames.com/requirements/technical/), and [cover image guidance](https://docs.crazygames.com/requirements/game-covers/).
