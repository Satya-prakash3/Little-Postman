import { StoryBook } from "../ui/StoryBook";
import { StoryBoards, canPlay, progress } from "../core/chapters";
import Phaser from "phaser";
import { drawBoard, drawCourier, drawPostcard } from "../rendering/board";
import { BoardEffects } from "../rendering/effects";
import { BOARD_SIZE, generateLevels, LEVEL_COUNT, type Level, type Cell } from "../core/levels";
import { countCollectedInks, countStamps, validateMove, getTile } from "../core/movement";
import { findCompletionRoute } from "../core/solver";
import {
  calculateLevelScore,
  type GameSave,
  recordRushResult,
  recordStoryCompletion
} from "../core/progression";
import { GridDragTracker } from "../input/dragControls";
import { handleKey, type Actions } from "../input/InputController";
import { AudioManager } from "../audio/AudioManager";
import { challengePreview, readProgress, persistSave } from "../services/SaveManager";
import { type Button, createButton, drawButton, positionButton } from "../ui/Button";
import {
  type VolumeSlider,
  createVolumeSlider,
  drawVolumeSlider,
  positionVolumeSlider
} from "../ui/VolumeSlider";
import { boardLayout, useSideLayout } from "../ui/layout";
import { timerLabel, updateHud } from "../ui/HUD";
import { GREEN, INK, PAPER, RUSH_DURATION_MS, type GameMode, type GameState } from "../config/constants";
export class GameScene extends Phaser.Scene {
  private backgroundGraphics!: Phaser.GameObjects.Graphics;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  private readonly dragTracker = new GridDragTracker();
  private logoImage!: Phaser.GameObjects.Image;
  private titleText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private movesText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private readonly inkTexts: Phaser.GameObjects.Text[] = [];
  private instructionText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private menuCopy!: Phaser.GameObjects.Text;
  private menuHint!: Phaser.GameObjects.Text;
  private storyButton!: Button;
  private sprintButton!: Button;
  private limitedButton!: Button;
  private undoButton!: Button;
  private restartButton!: Button;
  private homeButton!: Button;
  private nextButton!: Button;
  private hintButton!: Button;
  private pauseButton!: Button;
  private resumeButton!: Button;
  private audioButton!: Button;
  private musicButton!: Button;
  private sfxSlider!: VolumeSlider;
  private musicSlider!: VolumeSlider;
  private activeVolumeSlider: VolumeSlider | undefined;
  private activeVolumePointerId: number | undefined;
  private pausePanel!: Phaser.GameObjects.Graphics;
  private pauseText!: Phaser.GameObjects.Text;
  private state: GameState = "title";
  private gameMode: GameMode = "story";
  private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private effects!: BoardEffects;
  private courierGraphics!: Phaser.GameObjects.Graphics;
  private motionRoute: Cell[] = [];
  private motionElapsed = 0;
  private book!: StoryBook;
  private resumeAfterBook = false;
  private storyBoards!: StoryBoards;
  private levels!: Generator<Level>;
  private activeLevel!: Level;
  private saveData!: GameSave;
  private levelIndex = 0;
  private path: Cell[] = [];
  private message = "";
  private tileSize = 48;
  private boardLeft = 0;
  private boardTop = 0;
  private boardPixels = 0;
  private levelStartedAt = 0;
  private pausedAt = 0;
  private moveLengths: number[] = [];
  private sprintRemainingMs = RUSH_DURATION_MS;
  private totalScore = 0;
  private lastLevelScore = 0;
  private completedLevels = 0;
  private lastTimerLabel = "";
  private sprintSampleAt = 0;
  private hoveredCell: Cell | undefined;
  private hintTipShown = false;
  private hintCell: Cell | undefined;
  private audio!: AudioManager;
  private awaitingAudioGesture = true;
  private tutorialStep = 0;
  private previousState: GameState = "playing";

  constructor() {
    super("GameScene");
  }

  preload(): void {
    this.load.image("game-logo", "./logo.svg");
  }

  create(): void {
    this.state = "title";
    this.lastTimerLabel = "";
    this.saveData = readProgress();
    this.storyBoards = new StoryBoards(this.saveData, challengePreview);
    this.book = new StoryBook(
      this.storyBoards,
      (index) => {
        if (this.state === "complete" && index === this.levelIndex + 1) this.advance();
        else this.startRun("story", index);
      },
      (menu) => {
        const resume = this.resumeAfterBook;
        this.resumeAfterBook = false;
        this.input.enabled = true;
        if (menu && this.state !== "title") this.showTitle();
        else if (resume) this.resume();
      }
    );
    this.awaitingAudioGesture = true;
    this.audio = new AudioManager(() => this.saveData);
    this.audio.music.setVolume(this.saveData.musicVolume);
    this.audio.music.setMuted(this.saveData.musicMuted);

    this.backgroundGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.courierGraphics = this.add.graphics().setDepth(2);
    this.effects = new BoardEffects(this);
    this.pausePanel = this.add.graphics().setDepth(10);
    this.logoImage = this.add.image(0, 0, "game-logo").setDepth(1).setVisible(false);
    this.titleText = this.add
      .text(0, 0, "LITTLE POSTMAN", {
        fontFamily: "Georgia, serif",
        fontSize: "30px",
        color: "#344239",
        fontStyle: "bold",
        letterSpacing: 2
      })
      .setOrigin(0.5);
    this.levelText = this.add
      .text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        color: "#607a63"
      })
      .setOrigin(0.5);
    this.movesText = this.add
      .text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "12px",
        color: "#46574b",
        align: "center"
      })
      .setOrigin(0.5);
    this.timerText = this.add
      .text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        color: "#344239",
        fontStyle: "bold"
      })
      .setOrigin(0.5);
    this.instructionText = this.add
      .text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "12px",
        color: "#46574b",
        align: "center"
      })
      .setOrigin(0.5);
    this.statusText = this.add
      .text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        color: "#344239",
        fontStyle: "bold",
        align: "center"
      })
      .setOrigin(0.5);
    this.menuCopy = this.add
      .text(0, 0, "A little journey, one letter at a time.", {
        fontFamily: "Georgia, serif",
        fontSize: "20px",
        color: "#344239",
        align: "center",
        wordWrap: { width: 440 }
      })
      .setOrigin(0.5);
    this.menuHint = this.add
      .text(0, 0, "Collect 3 inks and reach the post office.\nYou can’t cross your own trail.", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        color: "#46574b",
        align: "center",
        wordWrap: { width: 440 }
      })
      .setOrigin(0.5);

    this.storyButton = createButton(this, "STORY MODE", () => this.openBook(), 250, 46, GREEN);
    this.sprintButton = createButton(
      this,
      "RUSH POST · 3 MIN",
      () => this.startRun("sprint"),
      250,
      46,
      0xa44830
    );
    this.limitedButton = createButton(
      this,
      "INK-SAVER CHALLENGE",
      () => this.startRun("limited"),
      250,
      46,
      INK
    );
    this.undoButton = createButton(this, "UNDO", () => this.undo(), 54, 42, GREEN);
    this.hintButton = createButton(this, "HINT", () => this.showHint(), 54, 42, 0x526b32);
    this.pauseButton = createButton(this, "PAUSE", () => this.pause(), 58, 42, 0x6b6153);
    this.restartButton = createButton(this, "RESET", () => this.startLevel(), 58, 42, 0x6b6153);
    this.homeButton = createButton(
      this,
      "MENU",
      () => (this.gameMode === "story" ? this.openBook() : this.showTitle()),
      54,
      42,
      0x6b6153
    );
    this.nextButton = createButton(this, "NEXT DELIVERY", () => this.advance(), 148, 42, GREEN);
    this.resumeButton = createButton(this, "RESUME DELIVERY", () => this.resume(), 190, 46, GREEN);
    this.audioButton = createButton(this, "SFX ON", () => this.toggleAudio(), 84, 36, 0x526b32);
    this.musicButton = createButton(this, "MUSIC ON", () => this.toggleMusic(), 84, 36, 0xa44830);
    const startSlider = (slider: VolumeSlider, pointer: Phaser.Input.Pointer) => {
      this.activeVolumeSlider = slider;
      this.activeVolumePointerId = pointer.id;
      this.updateVolumeFromPointer(slider, pointer.x);
    };
    this.sfxSlider = createVolumeSlider(this, startSlider, "SFX", this.saveData.sfxVolume);
    this.musicSlider = createVolumeSlider(this, startSlider, "MUSIC", this.saveData.musicVolume);
    this.resumeButton.container.setDepth(12);
    this.resumeButton.hitZone.setDepth(12);
    this.audioButton.container.setDepth(12);
    this.audioButton.hitZone.setDepth(12);
    this.musicButton.container.setDepth(12);
    this.musicButton.hitZone.setDepth(12);
    this.homeButton.container.setDepth(12);
    this.homeButton.hitZone.setDepth(12);
    this.pauseText = this.add
      .text(0, 0, "Delivery paused", {
        fontFamily: "Georgia, serif",
        fontSize: "23px",
        color: "#344239",
        align: "center",
        wordWrap: { width: 280 }
      })
      .setOrigin(0.5)
      .setDepth(11);
    for (let index = 0; index < 3; index += 1) {
      this.inkTexts.push(
        this.add
          .text(0, 0, "", {
            fontFamily: "Arial, sans-serif",
            fontSize: "11px",
            color: "#344239",
            fontStyle: "bold"
          })
          .setOrigin(0.5)
      );
    }

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const zone = this.add.zone(0, 0, 64, 64);
        zone.setInteractive(new Phaser.Geom.Rectangle(0, 0, 64, 64), Phaser.Geom.Rectangle.Contains);
        zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          this.handleBoardPointerDown(pointer, { col, row });
        });
        zone.on("pointerover", () => {
          this.hoveredCell = { col, row };
          if (this.state === "playing") this.renderBoard();
        });
        zone.on("pointerout", () => {
          if (this.hoveredCell?.col === col && this.hoveredCell.row === row) {
            this.hoveredCell = undefined;
            if (this.state === "playing") this.renderBoard();
          }
        });
        this.zones.push(zone);
      }
    }

    this.input.on("pointerdown", this.handleAudioGesture, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerRelease, this);
    this.input.on("pointerupoutside", this.handlePointerRelease, this);
    this.input.on("gameout", this.cancelDrag, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.scale.on("resize", this.layout, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.pause, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.off("pointerdown", this.handleAudioGesture, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerRelease, this);
      this.input.off("pointerupoutside", this.handlePointerRelease, this);
      this.input.off("gameout", this.cancelDrag, this);
      this.dragTracker.cancel();
      this.activeVolumeSlider = undefined;
      this.activeVolumePointerId = undefined;
      this.scale.off("resize", this.layout, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.pause, this);
      this.effects.clear();
      this.book.destroy();
      this.audio.dispose();
      this.inkTexts.length = 0;
      this.zones.length = 0;
    });

    this.layout();
    this.updateView();
  }

  update(_time: number, delta: number): void {
    if (this.motionRoute.length && this.state !== "paused") {
      this.motionElapsed += delta;
      this.renderCourier();
    }
    if (
      this.state === "title" ||
      this.state === "paused" ||
      this.state === "complete" ||
      this.state === "finished" ||
      this.state === "timeout"
    )
      return;

    if (!this.expireSprint()) this.updateTimer();
  }

  private expireSprint(): boolean {
    if (this.gameMode !== "sprint") return false;
    const now = performance.now();
    this.sprintRemainingMs = Math.max(0, this.sprintRemainingMs - (now - this.sprintSampleAt));
    this.sprintSampleAt = now;
    if (this.sprintRemainingMs > 0) return false;
    this.state = "timeout";
    this.message = `Time's up. You delivered ${this.completedLevels} level${this.completedLevels === 1 ? "" : "s"} and scored ${this.totalScore.toLocaleString()}.`;
    this.saveData = recordRushResult(this.saveData, this.totalScore, this.completedLevels);
    persistSave(this.saveData);
    this.updateView();
    return true;
  }

  private updateTimer() {
    const elapsed = (this.state === "paused" ? this.pausedAt : this.time.now) - this.levelStartedAt;
    const label = timerLabel(this.gameMode, this.gameMode === "sprint" ? this.sprintRemainingMs : elapsed);
    if (label === this.lastTimerLabel) return;
    this.lastTimerLabel = label;
    this.timerText.setText(label);
  }

  private layoutAudioSettings(width: number, height: number, paused: boolean): void {
    const rowWidth = Math.min(paused ? 292 : 340, width - 24);
    const left = (width - rowWidth) / 2;
    const trackWidth = Math.max(72, rowWidth - 174);
    const top = paused ? [height / 2 - 60, height / 2 - 14] : [height - 93, height - 51];
    positionVolumeSlider(this.musicSlider, left + 82, top[0]!, trackWidth);
    positionButton(this.musicButton, left + rowWidth - this.musicButton.width, top[0]! - 3);
    positionVolumeSlider(this.sfxSlider, left + 82, top[1]!, trackWidth);
    positionButton(this.audioButton, left + rowWidth - this.audioButton.width, top[1]! - 3);
  }

  private updateVolumeFromPointer(slider: VolumeSlider, pointerX: number): void {
    const volume =
      Math.round(Math.max(0, Math.min(1, (pointerX - slider.track.x) / slider.width)) * 100) / 100;
    slider.value = volume;
    drawVolumeSlider(slider);

    if (slider === this.musicSlider) {
      this.saveData.musicVolume = volume;
      this.audio.music.setVolume(volume);
    } else {
      this.saveData.sfxVolume = volume;
      this.audio.applySfxVolume();
    }
    persistSave(this.saveData);
  }

  private get sideLayout() {
    return useSideLayout(this.scale.width, this.scale.height, this.state === "title");
  }

  private layout(): void {
    this.effects.clear();
    this.motionRoute = [];
    this.dragTracker.cancel();
    const width = this.scale.width;
    const height = this.scale.height;
    const side = this.sideLayout;
    const geometry = boardLayout(width, height, side);
    const { compact, tiny } = geometry;
    this.tileSize = geometry.tileSize;
    this.boardLeft = geometry.boardLeft;
    this.boardTop = geometry.boardTop;
    this.boardPixels = geometry.boardPixels;
    const textWidth = Math.max(180, width - 36);

    this.titleText
      .setWordWrapWidth(width + 100)
      .setFontSize(tiny ? 22 : Math.min(30, Math.floor(width / 12)));
    this.logoImage.setVisible(this.state === "title");
    this.titleText.setVisible(this.state !== "title");
    this.levelText.setFontSize(tiny ? 12 : 14);
    this.movesText.setFontSize(tiny ? 11 : 13);
    this.timerText.setFontSize(tiny ? 12 : 14);
    this.instructionText.setFontSize(tiny ? 11 : 13);
    this.statusText.setFontSize(tiny ? 11 : 14);
    this.titleText.setPosition(width / 2, tiny ? 14 : compact ? 22 : 26);
    this.levelText.setPosition(width / 2, tiny ? 34 : compact ? 41 : 56);
    this.movesText.setPosition(width / 2, tiny ? 50 : compact ? 61 : 78);
    this.timerText.setPosition(width / 2, tiny ? 66 : compact ? 81 : 99);
    this.instructionText.setPosition(width / 2, tiny ? 81 : compact ? 101 : 119);
    this.inkTexts.forEach((text, index) => {
      const gap = Math.min(110, (width - 40) / 3);
      text.setFontSize(tiny ? 10 : 13);
      text.setPosition(width / 2 + (index - 1) * gap, tiny ? 99 : compact ? 124 : 143);
      text.setWordWrapWidth(gap - 4);
    });
    this.statusText.setPosition(width / 2, this.boardTop - (tiny ? 16 : 19));
    const menuHeight = Math.min(660, height - (height >= 500 ? 106 : 0));
    const menuTop = Math.max(0, (height - (height >= 500 ? 106 : 0) - menuHeight) / 2);
    const firstButton = menuTop + Math.min(menuHeight * 0.61, menuHeight - 157);
    if (this.state === "title") {
      const logoWidth = Math.min(width * 0.78, menuHeight < 390 ? 250 : 330);
      this.logoImage
        .setPosition(width / 2, menuTop + menuHeight * 0.1 + (menuHeight < 390 ? 12 : 22))
        .setDisplaySize(logoWidth, logoWidth * (160 / 520));
    }
    this.menuCopy.setFontSize(Math.min(20, Math.floor(width / 21)));
    this.menuCopy.setVisible(menuHeight >= 320).setPosition(width / 2, firstButton - 77);
    this.menuHint.setPosition(width / 2, firstButton - 39);
    this.menuCopy.setWordWrapWidth(textWidth);
    this.menuHint.setFontSize(width < 350 ? 12 : 14).setWordWrapWidth(textWidth);
    this.levelText.setWordWrapWidth(textWidth);
    this.movesText.setWordWrapWidth(textWidth);
    this.instructionText.setWordWrapWidth(textWidth);
    this.statusText.setWordWrapWidth(textWidth);

    const modeWidth = Math.min(250, width - 40);
    const modeLeft = (width - modeWidth) / 2;
    [this.storyButton, this.sprintButton, this.limitedButton].forEach((button, index) => {
      button.width = modeWidth;
      button.container.setSize(modeWidth, 46);
      button.hitZone.setSize(modeWidth, 46);
      button.hitZone.setInteractive(
        new Phaser.Geom.Rectangle(0, 0, modeWidth, 46),
        Phaser.Geom.Rectangle.Contains
      );
      const modeTop = firstButton + index * Math.min(60, (menuTop + menuHeight - firstButton - 50) / 2);
      positionButton(button, modeLeft, modeTop);
      drawButton(button);
    });
    this.layoutAudioSettings(width, height, this.state === "paused");
    this.pauseText.setPosition(width / 2, height / 2 - 95);
    positionButton(this.resumeButton, width / 2 - this.resumeButton.width / 2, height / 2 - 60);

    const controlWidth = 54 + 54 + 58 + 58 + 54 + 24;
    const controlLeft = (width - controlWidth) / 2;
    const buttonY = Math.min(height - 54, this.boardTop + this.boardPixels + 20);
    positionButton(this.undoButton, controlLeft, buttonY);
    positionButton(this.hintButton, controlLeft + 60, buttonY);
    positionButton(this.pauseButton, controlLeft + 120, buttonY);
    positionButton(this.restartButton, controlLeft + 184, buttonY);
    positionButton(this.homeButton, controlLeft + 248, buttonY);
    positionButton(
      this.nextButton,
      this.state === "title" ? width / 2 - this.nextButton.width / 2 : (width - 240) / 2,
      buttonY
    );
    if (this.state !== "playing" && this.state !== "title") {
      positionButton(this.homeButton, width / 2 + 40, buttonY);
    }

    this.zones.forEach((zone, index) => {
      const row = Math.floor(index / BOARD_SIZE);
      const col = index % BOARD_SIZE;
      zone.setPosition(
        this.boardLeft + col * this.tileSize + this.tileSize / 2,
        this.boardTop + row * this.tileSize + this.tileSize / 2
      );
      zone.setScale(this.tileSize / 64);
      zone.setVisible(this.state === "playing");
    });

    this.drawBackground(width, height);
    if (this.state === "title" && menuHeight >= 390) {
      drawPostcard(
        this.backgroundGraphics,
        width / 2,
        menuTop + menuHeight * 0.16,
        Math.min(350, width - 38, (firstButton - menuTop - menuHeight * 0.16 - 102) * 2.7)
      );
    }
    if (side) {
      const cx = width / 2 + this.boardPixels / 2 + 5;
      const top = height / 2 - 136;
      [
        this.titleText,
        this.levelText,
        this.movesText,
        this.timerText,
        this.instructionText,
        this.statusText
      ].forEach((label, i) => {
        label
          .setPosition(cx, top + [14, 49, 77, 106, 135, 202][i])
          .setWordWrapWidth(314)
          .setFontSize([24, 13, 13, 16, 13, 14][i]);
      });
      this.inkTexts.forEach((t, i) => t.setPosition(cx + (i - 1) * 101, top + 164).setFontSize(13));
      [this.undoButton, this.hintButton, this.pauseButton, this.restartButton, this.homeButton].forEach(
        (b, i) => positionButton(b, cx - 151 + [0, 60, 120, 184, 248][i], top + 239)
      );
    }
    this.updateView();
  }

  private drawBackground(width: number, height: number): void {
    this.backgroundGraphics.clear();
    this.backgroundGraphics.fillStyle(PAPER, 1);
    this.backgroundGraphics.fillRect(0, 0, width, height);
    this.backgroundGraphics.lineStyle(1, 0xe9e1d2, 0.8);
    for (let y = 16; y < height; y += 26) {
      this.backgroundGraphics.lineBetween(0, y, width, y);
    }
    this.backgroundGraphics.lineStyle(2, 0xd9cdb9, 0.65);
    this.backgroundGraphics.lineBetween(22, 0, 22, height);
  }

  private readonly keyActions: Actions = {
    startRun: (mode) => this.startRun(mode),
    tryMove: (col, row) => this.tryMove(col, row),
    advance: () => this.advance(),
    toggleMusic: () => this.toggleMusic(),
    resume: () => this.resume(),
    pause: () => this.pause(),
    showHint: () => this.showHint(),
    startLevel: () => this.startLevel(),
    undo: () => this.undo()
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.repeat || this.book.open) return;
    this.handleAudioGesture();
    if (event.key.toLowerCase() === "b" && (this.state === "title" || this.gameMode === "story")) {
      this.openBook();
      return;
    }
    handleKey(event, this.state, this.gameMode, this.path[this.path.length - 1], this.keyActions);
  }
  private handleBoardPointerDown(pointer: Phaser.Input.Pointer, cell: Cell): void {
    if (this.state !== "playing" || this.dragTracker.isActive) return;
    const courierCell = this.path[this.path.length - 1];
    if (courierCell && this.dragTracker.begin(pointer.id, { x: pointer.x, y: pointer.y }, cell, courierCell))
      return;
    this.tryMove(cell.col, cell.row);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.activeVolumeSlider) {
      if (pointer.id === this.activeVolumePointerId && pointer.isDown) {
        this.updateVolumeFromPointer(this.activeVolumeSlider, pointer.x);
      }
      return;
    }
    if (!this.dragTracker.isActive) return;
    if (this.state !== "playing") {
      this.dragTracker.cancel();
      return;
    }

    this.dragTracker.move(
      pointer.id,
      { x: pointer.x, y: pointer.y },
      {
        left: this.boardLeft,
        top: this.boardTop,
        tileSize: this.tileSize,
        columns: BOARD_SIZE,
        rows: BOARD_SIZE
      },
      (cell) => {
        const previousLength = this.path.length;
        this.tryMove(cell.col, cell.row);
        if (this.path.length === previousLength || this.state !== "playing") return false;
        return this.path.length === previousLength + 1 ? true : this.path.slice(previousLength + 1);
      }
    );
  }

  private handlePointerRelease(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.activeVolumePointerId) {
      this.activeVolumeSlider = undefined;
      this.activeVolumePointerId = undefined;
    }
    if (pointer.wasCanceled) this.dragTracker.cancel();
    else this.dragTracker.end(pointer.id);
  }

  private handleAudioGesture(): void {
    if (this.state === "paused") return;
    if (this.awaitingAudioGesture) {
      this.awaitingAudioGesture = false;
      this.audio.music.play();
    } else this.audio.music.resume();
  }

  private cancelDrag(): void {
    this.dragTracker.cancel();
  }

  private openBook(celebrate = false) {
    this.resumeAfterBook = this.state === "playing";
    if (this.resumeAfterBook) this.pause();
    this.input.enabled = false;
    this.book.show(
      this.saveData,
      this.state === "title" ? this.saveData.unlockedLevel : this.levelIndex,
      celebrate
    );
  }

  private startRun(
    mode: GameMode,
    index = Math.min(this.saveData.unlockedLevel, this.storyBoards.count - 1)
  ): void {
    if (mode === "story" && !canPlay(this.saveData, index, this.storyBoards.count)) return;
    this.gameMode = mode;
    if (mode === "story") {
      this.levelIndex = index;
      this.activeLevel = this.storyBoards.get(index);
      persistSave(this.saveData);
    } else {
      this.levels = generateLevels(Math.floor(Math.random() * 0x100000000));
      this.levelIndex = 0;
      this.activeLevel = this.levels.next().value;
    }
    this.totalScore = 0;
    this.completedLevels = 0;
    this.sprintRemainingMs = RUSH_DURATION_MS;
    this.sprintSampleAt = performance.now();
    this.startLevel();
    this.awaitingAudioGesture = false;
    this.audio.music.play();
  }

  private startLevel(): void {
    if (this.state === "playing" && this.expireSprint()) return;
    this.sprintSampleAt = performance.now();
    const start = this.findCell("S");
    if (!start) throw new Error(`Level "${this.currentLevel.name}" is missing a start tile.`);
    this.path = [start];
    this.moveLengths = [];
    this.levelStartedAt = this.time.now;
    this.hoveredCell = undefined;
    this.hintCell = undefined;
    this.hintTipShown = false;
    this.state = "playing";
    this.tutorialStep = this.gameMode === "story" && !this.saveData.tutorialSeen ? 1 : 0;
    this.message =
      this.tutorialStep === 1
        ? "Move one square. Never cross your trail."
        : "Collect 3 inks, then reach the post office.";
    this.layout();
  }

  private showTitle(): void {
    this.audio.music.stop();
    this.state = "title";
    this.path = [];
    this.hoveredCell = undefined;
    this.hintCell = undefined;
    this.hintTipShown = false;
    this.layout();
  }

  private pause(): void {
    if (this.state !== "playing" || this.expireSprint()) return;
    this.dragTracker.cancel();
    this.effects.clear();
    this.pausedAt = this.time.now;
    this.audio.music.pause();
    this.previousState = this.state;
    this.state = "paused";
    this.updateView();
  }

  private resume(): void {
    if (this.state !== "paused") return;
    this.audio.music.resume();
    this.levelStartedAt += this.time.now - this.pausedAt;
    this.sprintSampleAt = performance.now();
    this.state = this.previousState;
    this.layout();
  }

  private showHint(): void {
    if (this.state !== "playing") return;
    const level = this.currentLevel;
    const route =
      [level.guaranteedRoute, level.verifiedRoute, level.alternateRoute].find(
        (candidate) =>
          candidate.length - 1 <= (this.budget ?? Infinity) &&
          this.path.every(({ col, row }, i) => candidate[i]?.col === col && candidate[i]?.row === row)
      ) ?? findCompletionRoute(level, this.path, 60000, this.budget);
    const next = route?.[this.path.length];
    if (!next) {
      this.message = "No route found. Undo or reset.";
      this.updateView();
      return;
    }
    if (challengePreview && this.gameMode === "story" && !this.hintTipShown) {
      const nextInk = route
        .slice(this.path.length)
        .map(({ col, row }) => getTile(level, col, row))
        .find((tile) => "123".includes(tile));
      this.hintTipShown = true;
      this.message = nextInk
        ? `Try reaching ink ${nextInk} next. Use Hint again for the next tile.`
        : "All inks are ready. Use Hint again for the next tile.";
      this.updateView();
      return;
    }
    this.hintCell = next;
    this.message = "A possible safe next tile is highlighted.";
    this.updateView();
  }

  private toggleAudio(): void {
    this.saveData.sfxMuted = !this.saveData.sfxMuted;
    this.saveData.muted = this.saveData.sfxMuted;
    this.audio.applySfxVolume();
    this.audioButton.label.setText(this.saveData.sfxMuted ? "SFX OFF" : "SFX ON");
    persistSave(this.saveData);
    if (!this.saveData.sfxMuted) this.audio.playTone("collect");
  }

  private toggleMusic(): void {
    this.saveData.musicMuted = !this.saveData.musicMuted;
    this.musicButton.label.setText(this.saveData.musicMuted ? "MUSIC OFF" : "MUSIC ON");
    this.audio.music.setMuted(this.saveData.musicMuted);
    persistSave(this.saveData);
  }

  private tryMove(col: number, row: number): void {
    if (this.state !== "playing" || this.expireSprint()) return;
    const current = this.path[this.path.length - 1];
    if (!current) return;
    const next = { col, row };
    const moveResult = validateMove(
      this.currentLevel,
      this.path,
      next,
      this.gameMode === "limited" ? this.moveBudget : undefined
    );
    if (!moveResult.ok) {
      const messages = {
        "wrong-way": "Enter the marked tile in the direction of its arrow.",
        "mix-first": "Collect inks 1 and 2 before ink 3.",
        "not-adjacent": "Choose a neighboring square.",
        blocked: "That part of the map is blocked.",
        visited: "Already visited. Try another square.",
        "missing-inks": `The post is waiting for ${3 - this.collectedInks} more ink color${this.collectedInks === 2 ? "" : "s"}.`,
        "ink-limit": "Ink limit reached. Undo a tile or restart this delivery."
      } satisfies Record<NonNullable<typeof moveResult.error>, string>;
      this.rejectMove(messages[moveResult.error ?? "blocked"]);
      return;
    }

    const segments = moveResult.pathSegments!;
    this.moveLengths.push(segments.length);
    this.motionRoute = this.motion.matches ? [] : [current, ...segments];
    this.motionElapsed = 0;
    this.path.push(...segments);
    this.hoveredCell = this.hintCell = undefined;
    this.hintTipShown = false;
    const end = segments.at(-1)!;
    const landing = getTile(this.currentLevel, end.col, end.row);
    if (moveResult.delivered) {
      this.audio.playTone("deliver");

      this.completeLevel();
      return;
    }
    const ink = moveResult.inkCollected;
    this.audio.playTone(ink || landing === "T" ? "collect" : "move");
    if (!this.motion.matches && (ink || landing === "T")) {
      const mixed = this.currentLevel.requiresMixing && ink !== 3 && this.collectedInks === 2;
      const label = mixed
        ? this.currentLevel.mixedInk + " mixed"
        : ink
          ? this.currentLevel.inks[ink - 1].name
          : "Stamp +150";
      const color = ink ? this.currentLevel.inks[ink - 1].color : 0xc48c24;
      this.effects.collect(this.boardPoint(end), label, color, mixed);
    }
    if (this.tutorialStep === 1) this.tutorialStep = 2;
    const remaining = 3 - this.collectedInks;
    this.message = !this.hasAvailableMove()
      ? "Dead end. Undo to try another path."
      : landing === "T"
        ? "Stamp collected! Deliver for +150."
        : !remaining
          ? "All inks ready! Reach the post office."
          : this.currentLevel.requiresMixing && remaining === 1
            ? this.currentLevel.mixedInk + " mixed! Find ink 3."
            : ink
              ? this.currentLevel.inks[ink - 1].name + " collected · " + remaining + " left"
              : segments.length > 1
                ? "Ice slide! Undo rewinds the whole slide."
                : "Collect all three inks without crossing your trail.";
    this.updateView();
  }

  private rejectMove(message: string): void {
    this.message = message;
    if (!this.motion.matches) this.cameras.main.shake(90, 0.001);
    this.updateView();
  }

  private completeLevel(): void {
    const elapsedSeconds = Math.max(0, (this.time.now - this.levelStartedAt) / 1000);
    const stamps = countStamps(this.currentLevel, this.path);
    const result = calculateLevelScore(this.currentLevel.targetMoves, this.moveCount, elapsedSeconds, stamps);
    this.lastLevelScore = result.score;
    this.totalScore += this.lastLevelScore;
    this.completedLevels += 1;
    const firstClear =
      this.gameMode === "story" && !this.saveData.completedLevels[this.levelIndex]?.completed;
    if (this.gameMode === "story") {
      this.saveData = recordStoryCompletion(this.saveData, this.levelIndex, result, stamps);
      this.saveData.tutorialSeen = true;
      const completedStoryLevels = Object.values(this.saveData.completedLevels).filter(
        (record) => record.completed
      ).length;
      if (completedStoryLevels >= 10 && !this.saveData.achievements.includes("ten-deliveries")) {
        this.saveData.achievements.push("ten-deliveries");
      }
      persistSave(this.saveData);
    } else if (this.gameMode === "sprint") {
      this.saveData = recordRushResult(this.saveData, this.totalScore, this.completedLevels, stamps);
      persistSave(this.saveData);
    }
    if (result.perfect && !this.saveData.achievements.includes("perfect-delivery")) {
      this.saveData.achievements.push("perfect-delivery");
      persistSave(this.saveData);
    }
    const count = this.gameMode === "story" ? this.storyBoards.count : LEVEL_COUNT;
    const chapterSize = this.storyBoards.chapterSize;
    const isFinalLevel = this.levelIndex === count - 1;
    this.state = isFinalLevel ? "finished" : "complete";
    if (isFinalLevel && this.gameMode === "story") {
      this.saveData.achievements = [...new Set([...this.saveData.achievements, "story-finished"])];
      this.saveData.unlockedLevel = count;
      persistSave(this.saveData);
    }
    const stars = "★".repeat(result.stars) + "☆".repeat(3 - result.stars);
    const deliveryResult = `${stars}  ·  ${this.moveCount} tiles  ·  ${elapsedSeconds.toFixed(1)}s`;
    this.message = isFinalLevel
      ? `All ${count} deliveries complete! ${deliveryResult} Final score: ${this.totalScore.toLocaleString()}.`
      : `${deliveryResult}  ·  +${this.lastLevelScore.toLocaleString()} points`;
    if (this.tutorialStep > 0) this.tutorialStep = 0;
    this.updateView();
    if (!this.motion.matches)
      this.effects.deliver(this.boardPoint(this.path.at(-1)!), this.tileSize, result.stars);
    if (
      firstClear &&
      (this.levelIndex + 1) % chapterSize === 0 &&
      progress(this.saveData, Math.floor(this.levelIndex / chapterSize), count, chapterSize).done ===
        chapterSize
    )
      this.openBook(true);
  }

  private undo(): void {
    if (this.state !== "playing" || this.path.length <= 1) return;
    this.motionRoute = [];
    this.effects.clear();
    this.path.splice(-this.moveLengths.pop()!);
    this.hintCell = undefined;
    this.hintTipShown = false;
    this.message = "One step erased. Try another route.";
    this.audio.playTone("undo");
    this.updateView();
  }

  private advance(): void {
    if (this.state === "complete") {
      this.levelIndex += 1;
      this.activeLevel =
        this.gameMode === "story" ? this.storyBoards.get(this.levelIndex) : this.levels.next().value;
      this.startLevel();
    } else if (this.state === "finished" || this.state === "timeout") {
      this.startRun(this.gameMode);
    }
  }

  private get currentLevel(): Level {
    return this.activeLevel;
  }

  private get moveCount(): number {
    return Math.max(0, this.path.length - 1);
  }

  private get budget() {
    return this.gameMode === "limited" ? this.moveBudget : undefined;
  }

  private get moveBudget(): number {
    return this.currentLevel.targetMoves + this.currentLevel.inkBonus;
  }

  private findCell(symbol: string): Cell | undefined {
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        if (getTile(this.currentLevel, col, row) === symbol) return { col, row };
      }
    }
    return undefined;
  }

  private get collectedInks(): number {
    return countCollectedInks(this.currentLevel, this.path);
  }

  private hasAvailableMove(): boolean {
    const current = this.path[this.path.length - 1];
    if (!current) return false;
    return [
      { col: current.col + 1, row: current.row },
      { col: current.col - 1, row: current.row },
      { col: current.col, row: current.row + 1 },
      { col: current.col, row: current.row - 1 }
    ].some((cell) => validateMove(this.currentLevel, this.path, cell, this.budget).ok);
  }

  private updateHud(): void {
    if (this.state === "title") return;
    this.updateTimer();
    updateHud({
      width: this.scale.width,
      levelText: this.levelText,
      movesText: this.movesText,
      instructionText: this.instructionText,
      inkTexts: this.inkTexts,
      gameMode: this.gameMode,
      state: this.state,
      currentLevel: this.currentLevel,
      levelIndex: this.levelIndex,
      preview: this.gameMode === "story" && challengePreview,
      moveCount: this.moveCount,
      moveBudget: this.moveBudget,
      totalScore: this.totalScore,
      sideLayout: this.sideLayout,
      path: this.path,
      saveData: this.saveData
    });
  }
  private updateView(): void {
    const isTitle = this.state === "title";
    const isPaused = this.state === "paused";
    const isPlaying = this.state === "playing";
    const isResult = this.state === "complete" || this.state === "finished" || this.state === "timeout";
    const width = this.scale.width;
    const height = this.scale.height;

    this.levelText.setVisible(!isTitle);
    this.movesText.setVisible(!isTitle);
    this.timerText.setVisible(!isTitle);
    this.instructionText.setVisible(
      !isTitle && (height >= 400 || this.sideLayout || this.currentLevel.requiresMixing)
    );
    this.inkTexts.forEach((text) => text.setVisible(!isTitle));
    this.statusText.setVisible(!isTitle && !isPaused);
    this.menuCopy.setVisible(isTitle && height >= 320);
    this.menuHint.setVisible(isTitle);
    this.boardGraphics.setVisible(!isTitle);
    this.zones.forEach((zone) => {
      zone.setVisible(isPlaying);
      if (zone.input) zone.input.enabled = isPlaying;
    });

    this.storyButton.container.setVisible(isTitle);
    this.sprintButton.container.setVisible(isTitle);
    this.limitedButton.container.setVisible(isTitle);
    this.undoButton.container.setVisible(isPlaying);
    this.hintButton.container.setVisible(isPlaying);
    this.pauseButton.container.setVisible(isPlaying);
    this.restartButton.container.setVisible(isPlaying);
    this.homeButton.container.setVisible(!isTitle);
    const storyNavigation = !isTitle && this.gameMode === "story";
    this.homeButton.label.setText(storyNavigation ? "BOOK" : "MENU");
    this.nextButton.container.setVisible(isResult);
    this.resumeButton.container.setVisible(isPaused);
    const showAudioSettings = isPaused || (isTitle && height >= 500);
    this.audioButton.container.setVisible(showAudioSettings);
    this.musicButton.container.setVisible(showAudioSettings);
    [this.musicSlider, this.sfxSlider].forEach((slider) => {
      slider.track.setVisible(showAudioSettings);
      slider.label.setVisible(showAudioSettings);
      slider.hitZone.setVisible(showAudioSettings);
      if (slider.hitZone.input) slider.hitZone.input.enabled = showAudioSettings;
    });
    this.pausePanel.setVisible(isPaused);
    this.pauseText.setVisible(isPaused);
    [this.storyButton, this.sprintButton, this.limitedButton].forEach((button) => {
      button.hitZone.setVisible(isTitle);
      if (button.hitZone.input) button.hitZone.input.enabled = isTitle;
    });
    [
      this.undoButton,
      this.hintButton,
      this.pauseButton,
      this.restartButton,
      this.homeButton,
      this.nextButton,
      this.resumeButton,
      this.audioButton,
      this.musicButton
    ].forEach((button) => {
      const visible = button.container.visible;
      button.hitZone.setVisible(visible);
      if (button.hitZone.input) button.hitZone.input.enabled = visible;
    });

    if (isTitle) {
      this.storyButton.label.setText(challengePreview ? "CHALLENGE PREVIEW" : "STORY · CHAPTERS");
      this.audioButton.label.setText(this.saveData.sfxMuted ? "SFX OFF" : "SFX ON");
      this.musicButton.label.setText(this.saveData.musicMuted ? "MUSIC OFF" : "MUSIC ON");
      this.statusText.setVisible(false);
      this.pausePanel.clear();
      this.renderBoard();
      return;
    }
    if (isPaused) {
      this.pausePanel.clear();
      this.pausePanel.fillStyle(INK, 0.52);
      this.pausePanel.fillRect(0, 0, width, height);
      this.pausePanel.fillStyle(PAPER, 1);
      this.pausePanel.fillRoundedRect(width / 2 - 150, height / 2 - 140, 300, 280, 14);
      this.pausePanel.lineStyle(2, 0xa44830, 0.8);
      this.pausePanel.strokeRoundedRect(width / 2 - 150, height / 2 - 140, 300, 280, 14);
      this.pauseText.setPosition(width / 2, height / 2 - 112);
      this.pauseText.setText("Delivery paused");
      this.audioButton.label.setText(this.saveData.sfxMuted ? "SFX OFF" : "SFX ON");
      this.musicButton.label.setText(this.saveData.musicMuted ? "MUSIC OFF" : "MUSIC ON");
      this.layoutAudioSettings(width, height, true);
      positionButton(this.resumeButton, width / 2 - this.resumeButton.width / 2, height / 2 + 36);
      positionButton(this.homeButton, width / 2 - this.homeButton.width / 2, height / 2 + 88);
      this.renderBoard();
      return;
    }

    if (isResult) {
      const resultLeft = this.sideLayout ? this.titleText.x - 108 : (width - 216) / 2;
      const resultY = this.sideLayout
        ? height / 2 + 103
        : Math.min(height - 54, this.boardTop + this.boardPixels + 43);
      positionButton(this.nextButton, resultLeft, resultY);
      positionButton(this.homeButton, resultLeft + 160, resultY);
    }

    const tiny = !this.sideLayout && (height < 400 || width < 620);
    const statusMessage =
      tiny && this.tutorialStep === 1
        ? "Tutorial: choose a neighboring tile."
        : tiny && this.state === "finished"
          ? `All deliveries complete! Score ${this.totalScore.toLocaleString()}.`
          : tiny && this.state === "timeout"
            ? `Time's up! ${this.completedLevels} deliveries.`
            : this.message;
    this.statusText.setWordWrapWidth(this.sideLayout ? 314 : width * 2).setText(statusMessage);
    if (!this.sideLayout) {
      this.statusText.setScale(
        Math.min(
          1,
          (width - 18) / Math.max(1, this.statusText.width),
          (height < 400 ? 14 : 20) / Math.max(1, this.statusText.height)
        )
      );
    } else this.statusText.setScale(1);
    if (this.state === "complete") this.nextButton.label.setText("NEXT DELIVERY");
    else if (this.state === "finished")
      this.nextButton.label.setText(this.gameMode === "story" ? "REPLAY FINAL" : "PLAY AGAIN");
    else if (this.state === "timeout") this.nextButton.label.setText("TRY AGAIN");
    this.updateHud();
    this.renderBoard();
  }

  private renderBoard(): void {
    this.renderCourier();
    this.boardGraphics.clear();
    if (this.state === "title") return;

    drawBoard(
      this.boardGraphics,
      this.currentLevel,
      this.path,
      this.boardLeft,
      this.boardTop,
      this.tileSize,
      this.hoveredCell,
      this.hintCell,
      this.budget,
      false
    );
  }
  private boardPoint(cell: Cell) {
    return {
      x: this.boardLeft + (cell.col + 0.5) * this.tileSize,
      y: this.boardTop + (cell.row + 0.5) * this.tileSize
    };
  }

  private renderCourier() {
    const g = this.courierGraphics;
    g.clear();
    g.setVisible(this.state !== "title");
    const head = this.path.at(-1);
    if (!head) return;
    const destination = this.boardPoint(head);
    const last = this.motionRoute.length - 1;
    const progress = this.motionElapsed / (last > 1 ? 42 : 105);
    if (last < 1 || progress >= last || this.motion.matches) {
      this.motionRoute = [];
      drawCourier(g, destination.x, destination.y, this.tileSize);
      return;
    }
    const segment = Math.floor(progress);
    const from = this.boardPoint(this.motionRoute[segment]);
    const to = this.boardPoint(this.motionRoute[segment + 1]);
    const t = progress - segment;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    g.lineStyle(Math.max(2, this.tileSize * 0.065), 0xaad4ae, 0.7);
    g.lineBetween(from.x, from.y, x, y);
    if (last === 1) {
      const stride = Math.sin(t * Math.PI * 2) * this.tileSize * 0.08;
      g.fillStyle(0x344239).fillEllipse(
        x - this.tileSize * 0.1,
        y + this.tileSize * 0.32 + stride,
        this.tileSize * 0.12,
        this.tileSize * 0.13
      );
      g.fillEllipse(
        x + this.tileSize * 0.1,
        y + this.tileSize * 0.32 - stride,
        this.tileSize * 0.12,
        this.tileSize * 0.13
      );
    }
    drawCourier(g, x, y - (last === 1 ? Math.sin(Math.PI * t) * this.tileSize * 0.08 : 0), this.tileSize);
  }
}
