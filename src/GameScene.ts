import Phaser from "phaser";
import { BOARD_SIZE, Cell, createLevels, LEVEL_COUNT, Level } from "./levels";
import {
  calculateLevelScore,
  countCollectedInks,
  createDefaultSave,
  findCompletionRoute,
  GameSave,
  loadSave,
  recordRushResult,
  recordStoryCompletion,
  saveGame,
  validateMove
} from "./gameCore";
import { GridDragTracker } from "./dragControls";
import { BackgroundMusic } from "./backgroundMusic";
import { applyAudioVolume } from "./audioVolume";

const INK = 0x344239;
const PAPER = 0xf4efe4;
const TILE = 0xfaf7ef;
const VISITED_TILE = 0xd8cebc;
const WALL = 0x89958a;
const GREEN = 0x607a63;
const SLIPPERY = 0xa8e6cf; // Light blue-ish for ice/slippery
const STAMP = 0xd4af37; // Gold color for stamps

type GameMode = "story" | "sprint" | "limited";
type GameState = "title" | "playing" | "paused" | "complete" | "finished" | "timeout";

interface Button {
  container: Phaser.GameObjects.Container;
  hitZone: Phaser.GameObjects.Zone;
  background: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  width: number;
  height: number;
  color: number;
  hovered: boolean;
  pressed: boolean;
}

interface VolumeSlider {
  track: Phaser.GameObjects.Graphics;
  hitZone: Phaser.GameObjects.Zone;
  label: Phaser.GameObjects.Text;
  name: string;
  value: number;
  width: number;
}

const MODE_NAMES: Record<GameMode, string> = {
  story: "STORY MODE",
  sprint: "RUSH POST",
  limited: "INK-SAVER CHALLENGE"
};

export class GameScene extends Phaser.Scene {
  private backgroundGraphics!: Phaser.GameObjects.Graphics;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private readonly zones: Phaser.GameObjects.Zone[] = [];
  private readonly dragTracker = new GridDragTracker();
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
  private levels: Level[] = [];
  private saveData: GameSave = createDefaultSave();
  private levelIndex = 0;
  private path: Cell[] = [];
  private message = "";
  private tileSize = 48;
  private boardLeft = 0;
  private boardTop = 0;
  private boardPixels = 0;
  private levelStartedAt = 0;
  private sprintRemainingMs = 180_000;
  private totalScore = 0;
  private lastLevelScore = 0;
  private completedLevels = 0;
  private lastHudSecond = -1;
  private hoveredCell: Cell | undefined;
  private hintCell: Cell | undefined;
  private audioContext: AudioContext | undefined;
  private sfxMasterGain: GainNode | undefined;
  private backgroundMusic!: BackgroundMusic;
  private tutorialStep = 0;
  private previousState: GameState = "playing";

  constructor() {
    super("GameScene");
  }

  create(): void {
    const fallbackSeed = Math.floor(Math.random() * 0x100000000);
    try {
      this.saveData = loadSave(window.localStorage, fallbackSeed);
    } catch (error) {
      console.warn("Little Postman could not access saved progress.", error);
      this.saveData = createDefaultSave(fallbackSeed);
    }
    this.backgroundMusic = new BackgroundMusic(() => this.getAudioContext());
    this.backgroundMusic.setVolume(this.saveData.musicVolume);
    this.backgroundMusic.setMuted(this.saveData.musicMuted);

    this.backgroundGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.pausePanel = this.add.graphics().setDepth(10);
    this.titleText = this.add.text(0, 0, "LITTLE POSTMAN", {
      fontFamily: "Georgia, serif",
      fontSize: "30px",
      color: "#344239",
      fontStyle: "bold",
      letterSpacing: 2
    }).setOrigin(0.5);
    this.levelText = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#607a63"
    }).setOrigin(0.5);
    this.movesText = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "12px",
      color: "#657064",
      align: "center"
    }).setOrigin(0.5);
    this.timerText = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#344239",
      fontStyle: "bold"
    }).setOrigin(0.5);
    this.instructionText = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "12px",
      color: "#657064",
      align: "center"
    }).setOrigin(0.5);
    this.statusText = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#344239",
      fontStyle: "bold",
      align: "center"
    }).setOrigin(0.5);
    this.menuCopy = this.add.text(0, 0, "A little journey, one letter at a time.", {
      fontFamily: "Georgia, serif",
      fontSize: "20px",
      color: "#344239",
      align: "center",
      wordWrap: { width: 440 }
    }).setOrigin(0.5);
    this.menuHint = this.add.text(0, 0, "Collect three different ink colors and reach the post. Routes, ink palettes, and side paths are randomized each run.", {
      fontFamily: "Arial, sans-serif",
      fontSize: "14px",
      color: "#657064",
      align: "center",
      wordWrap: { width: 440 }
    }).setOrigin(0.5);

    this.storyButton = this.createButton("STORY MODE", () => this.startRun("story"), 250, 46, GREEN);
    this.sprintButton = this.createButton("RUSH POST · 3 MIN", () => this.startRun("sprint"), 250, 46, 0xc47659);
    this.limitedButton = this.createButton("INK-SAVER CHALLENGE", () => this.startRun("limited"), 250, 46, INK);
    this.undoButton = this.createButton("UNDO", () => this.undo(), 54, 42, GREEN);
    this.hintButton = this.createButton("HINT", () => this.showHint(), 54, 42, 0x74884f);
    this.pauseButton = this.createButton("PAUSE", () => this.pause(), 58, 42, 0x8b806f);
    this.restartButton = this.createButton("RESET", () => this.startLevel(), 58, 42, 0x8b806f);
    this.homeButton = this.createButton("MENU", () => this.showTitle(), 54, 42, 0x8b806f);
    this.nextButton = this.createButton("NEXT DELIVERY", () => this.advance(), 148, 42, GREEN);
    this.resumeButton = this.createButton("RESUME DELIVERY", () => this.resume(), 190, 46, GREEN);
    this.audioButton = this.createButton("SFX ON", () => this.toggleAudio(), 84, 36, 0x74884f);
    this.musicButton = this.createButton("MUSIC ON", () => this.toggleMusic(), 84, 36, 0xc47659);
    this.sfxSlider = this.createVolumeSlider("SFX", this.saveData.sfxVolume);
    this.musicSlider = this.createVolumeSlider("MUSIC", this.saveData.musicVolume);
    this.resumeButton.container.setDepth(12);
    this.resumeButton.hitZone.setDepth(12);
    this.audioButton.container.setDepth(12);
    this.audioButton.hitZone.setDepth(12);
    this.musicButton.container.setDepth(12);
    this.musicButton.hitZone.setDepth(12);
    this.homeButton.container.setDepth(12);
    this.homeButton.hitZone.setDepth(12);
    this.pauseText = this.add.text(0, 0, "Delivery paused", {
      fontFamily: "Georgia, serif",
      fontSize: "23px",
      color: "#344239",
      align: "center",
      wordWrap: { width: 280 }
    }).setOrigin(0.5).setDepth(11);
    for (let index = 0; index < 3; index += 1) {
      this.inkTexts.push(this.add.text(0, 0, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "11px",
        color: "#344239",
        fontStyle: "bold"
      }).setOrigin(0.5));
    }

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const zone = this.add.zone(0, 0, 64, 64);
        zone.setInteractive(
          new Phaser.Geom.Rectangle(0, 0, 64, 64),
          Phaser.Geom.Rectangle.Contains
        );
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
      this.backgroundMusic.stop();
      const audioContext = this.audioContext;
      this.audioContext = undefined;
      this.sfxMasterGain = undefined;
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch((error: unknown) => {
          console.warn("Little Postman audio context could not close cleanly.", error);
        });
      }
    });

    this.layout();
    this.updateView();
    this.backgroundMusic.play();
  }

  update(_time: number, delta: number): void {
    if (
      this.state === "title" ||
      this.state === "paused" ||
      this.state === "finished" ||
      this.state === "timeout"
    ) return;

    if (this.gameMode === "sprint") {
      this.sprintRemainingMs = Math.max(0, this.sprintRemainingMs - delta);
      if (this.sprintRemainingMs === 0) {
        this.state = "timeout";
        this.message = `Time's up. You delivered ${this.completedLevels} level${this.completedLevels === 1 ? "" : "s"} and scored ${this.totalScore.toLocaleString()}.`;
        this.saveData = recordRushResult(this.saveData, this.totalScore, this.completedLevels);
        this.persistSave();
        this.updateView();
        return;
      }
    }

    if (this.state !== "playing" && this.gameMode !== "sprint") return;

    const shownSecond = Math.floor(
      (this.gameMode === "sprint"
        ? this.sprintRemainingMs
        : this.time.now - this.levelStartedAt) / 1000
    );
    if (shownSecond !== this.lastHudSecond) {
      this.lastHudSecond = shownSecond;
      this.updateHud();
    }
  }

  private createButton(
    text: string,
    action: () => void,
    width: number,
    height: number,
    color: number
  ): Button {
    const background = this.add.graphics();
    const label = this.add.text(width / 2, height / 2 - 1, text, {
      fontFamily: "Arial, sans-serif",
      fontSize: height >= 40 ? "12px" : "11px",
      color: "#fffaf0",
      fontStyle: "bold",
      letterSpacing: 0.8,
      align: "center"
    }).setOrigin(0.5);
    const container = this.add.container(0, 0, [background, label]);
    container.setSize(width, height);
    const hitZone = this.add.zone(width / 2, height / 2, width, height);
    hitZone.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, width, height),
      Phaser.Geom.Rectangle.Contains
    );
    hitZone.input!.cursor = "pointer";

    const button: Button = {
      container,
      hitZone,
      background,
      label,
      width,
      height,
      color,
      hovered: false,
      pressed: false
    };
    const redraw = () => this.drawButton(button);
    hitZone.on("pointerover", () => {
      button.hovered = true;
      redraw();
    });
    hitZone.on("pointerout", () => {
      button.hovered = false;
      button.pressed = false;
      container.setScale(1);
      redraw();
    });
    hitZone.on("pointerdown", () => {
      button.pressed = true;
      container.setScale(0.97);
      redraw();
    });
    hitZone.on("pointerup", () => {
      const wasPressed = button.pressed;
      button.pressed = false;
      container.setScale(1);
      redraw();
      if (wasPressed) action();
    });
    hitZone.on("pointerupoutside", () => {
      button.pressed = false;
      container.setScale(1);
      redraw();
    });
    redraw();
    return button;
  }

  private createVolumeSlider(name: string, value: number): VolumeSlider {
    const track = this.add.graphics();
    const label = this.add.text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "10px",
      color: "#344239",
      fontStyle: "bold"
    }).setOrigin(1, 0.5);
    const hitZone = this.add.zone(0, 0, 120, 32);
    hitZone.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, 120, 32),
      Phaser.Geom.Rectangle.Contains
    );
    const slider = { track, hitZone, label, name, value, width: 120 };
    hitZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.activeVolumeSlider = slider;
      this.activeVolumePointerId = pointer.id;
      this.updateVolumeFromPointer(slider, pointer.x);
    });
    this.drawVolumeSlider(slider);
    return slider;
  }

  private drawVolumeSlider(slider: VolumeSlider): void {
    const { track, width, value } = slider;
    track.clear();
    track.fillStyle(0xd8cebc, 1);
    track.fillRoundedRect(0, 11, width, 6, 3);
    track.fillStyle(0xc47659, 1);
    track.fillRoundedRect(0, 11, width * value, 6, 3);
    track.fillStyle(PAPER, 1);
    track.fillCircle(width * value, 14, 7);
    track.lineStyle(2, 0x344239, 1);
    track.strokeCircle(width * value, 14, 7);
    slider.label.setText(`${slider.name} ${Math.round(value * 100)}%`);
  }

  private positionVolumeSlider(
    slider: VolumeSlider,
    left: number,
    top: number,
    width: number
  ): void {
    slider.width = width;
    slider.track.setPosition(left, top);
    slider.label.setPosition(left - 8, top + 14);
    slider.hitZone.setPosition(left + width / 2, top + 14);
    slider.hitZone.setSize(width, 32);
    slider.hitZone.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, width, 32),
      Phaser.Geom.Rectangle.Contains
    );
    this.drawVolumeSlider(slider);
  }

  private layoutAudioSettings(width: number, height: number, paused: boolean): void {
    const rowWidth = Math.min(paused ? 292 : 340, width - 24);
    const left = (width - rowWidth) / 2;
    const trackWidth = Math.max(72, rowWidth - 174);
    const top = paused
      ? [height / 2 - 60, height / 2 - 14]
      : [height - 93, height - 51];
    this.positionVolumeSlider(this.musicSlider, left + 82, top[0]!, trackWidth);
    this.positionButton(this.musicButton, left + rowWidth - this.musicButton.width, top[0]! - 3);
    this.positionVolumeSlider(this.sfxSlider, left + 82, top[1]!, trackWidth);
    this.positionButton(this.audioButton, left + rowWidth - this.audioButton.width, top[1]! - 3);
  }

  private updateVolumeFromPointer(slider: VolumeSlider, pointerX: number): void {
    const volume = Math.round(
      Math.max(0, Math.min(1, (pointerX - slider.track.x) / slider.width)) * 100
    ) / 100;
    slider.value = volume;
    this.drawVolumeSlider(slider);

    if (slider === this.musicSlider) {
      this.saveData.musicVolume = volume;
      this.backgroundMusic.setVolume(volume);
    } else {
      this.saveData.sfxVolume = volume;
      this.applySfxVolume();
    }
    this.persistSave();
  }

  private drawButton(button: Button): void {
    const { background, width, height, color, hovered, pressed } = button;
    background.clear();
    background.fillStyle(0x9c907d, 0.34);
    background.fillRoundedRect(1, 4, width - 2, height - 2, 12);
    background.fillStyle(pressed ? 0x344239 : color, 1);
    background.fillRoundedRect(0, 0, width, height - 4, 12);
    background.lineStyle(1, hovered ? 0xfff8ec : 0xffffff, hovered ? 0.85 : 0.35);
    background.strokeRoundedRect(1, 1, width - 2, height - 6, 11);
    background.fillStyle(0xffffff, hovered ? 0.13 : 0.08);
    background.fillRoundedRect(5, 4, width - 10, 7, 4);
    button.label.setY(height / 2 - 2 + (pressed ? 1 : 0));
  }

  private positionButton(button: Button, x: number, y: number): void {
    button.container.setPosition(x, y);
    button.hitZone.setPosition(x + button.width / 2, y + button.height / 2);
  }

  private layout(): void {
    this.dragTracker.cancel();
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = height < 620;
    const tiny = height < 400;
    const availableWidth = Math.max(140, width - 36);
    const availableHeight = Math.max(tiny ? 126 : 84, height - (tiny ? 194 : compact ? 220 : 250));
    this.tileSize = Math.floor(Math.min(64, availableWidth / BOARD_SIZE, availableHeight / BOARD_SIZE));
    this.boardPixels = this.tileSize * BOARD_SIZE;
    this.boardLeft = Math.round((width - this.boardPixels) / 2);
    this.boardTop = compact
      ? tiny ? 132 : 164
      : Math.max(178, Math.min(Math.round((height - this.boardPixels - 100) / 2), height - this.boardPixels - 100));
    const textWidth = Math.max(180, width - 36);

    this.titleText.setFontSize(tiny ? 22 : 30);
    this.levelText.setFontSize(tiny ? 12 : 14);
    this.movesText.setFontSize(tiny ? 10 : 12);
    this.timerText.setFontSize(tiny ? 12 : 14);
    this.instructionText.setFontSize(tiny ? 10 : 12);
    this.statusText.setFontSize(tiny ? 11 : 14);
    this.titleText.setPosition(width / 2, tiny ? 14 : compact ? 22 : 26);
    this.levelText.setPosition(width / 2, tiny ? 34 : compact ? 41 : 56);
    this.movesText.setPosition(width / 2, tiny ? 50 : compact ? 61 : 78);
    this.timerText.setPosition(width / 2, tiny ? 66 : compact ? 81 : 99);
    this.instructionText.setPosition(width / 2, tiny ? 81 : compact ? 101 : 119);
    this.inkTexts.forEach((text, index) => {
      const gap = Math.min(110, (width - 40) / 3);
      text.setFontSize(tiny ? 9 : 11);
      text.setPosition(width / 2 + (index - 1) * gap, tiny ? 99 : compact ? 124 : 143);
      text.setWordWrapWidth(gap - 4);
    });
    this.statusText.setPosition(width / 2, this.boardTop - (tiny ? 16 : 18));
    this.menuCopy.setPosition(width / 2, height * (compact ? 0.29 : 0.37));
    this.menuHint.setPosition(width / 2, height * (compact ? 0.42 : 0.47));
    this.menuCopy.setWordWrapWidth(textWidth);
    this.menuHint.setWordWrapWidth(textWidth);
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
      const modeTop = compact ? height * 0.51 + index * 48 : height * (0.57 + index * 0.09);
      this.positionButton(button, modeLeft, modeTop);
      this.drawButton(button);
    });
    this.layoutAudioSettings(width, height, this.state === "paused");
    this.pauseText.setPosition(width / 2, height / 2 - 95);
    this.positionButton(this.resumeButton, width / 2 - this.resumeButton.width / 2, height / 2 - 60);

    const controlWidth = 54 + 54 + 58 + 58 + 54 + 24;
    const controlLeft = (width - controlWidth) / 2;
    const buttonY = Math.min(height - 54, this.boardTop + this.boardPixels + 20);
    this.positionButton(this.undoButton, controlLeft, buttonY);
    this.positionButton(this.hintButton, controlLeft + 60, buttonY);
    this.positionButton(this.pauseButton, controlLeft + 120, buttonY);
    this.positionButton(this.restartButton, controlLeft + 184, buttonY);
    this.positionButton(this.homeButton, controlLeft + 248, buttonY);
    this.positionButton(
      this.nextButton,
      this.state === "title" ? width / 2 - this.nextButton.width / 2 : (width - 240) / 2,
      buttonY
    );
    if (this.state !== "playing" && this.state !== "title") {
      this.positionButton(this.homeButton, width / 2 + 40, buttonY);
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

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.repeat) return;
    this.backgroundMusic.resume();
    const key = event.key.toLowerCase();

    if (key === "m") {
      this.toggleMusic();
      return;
    }

    if (this.state === "title") {
      if (key === "1") this.startRun("story");
      if (key === "2") this.startRun("sprint");
      if (key === "3") this.startRun("limited");
      return;
    }

    if (this.state === "complete") {
      if (key === "enter" || key === " ") this.advance();
      return;
    }
    if (this.state === "finished" || this.state === "timeout") {
      if (key === "enter" || key === " ") this.startRun(this.gameMode);
      return;
    }

    if (key === "escape") {
      if (this.state === "paused") this.resume();
      else this.pause();
      return;
    }
    if (key === "p") {
      if (this.state === "paused") this.resume();
      else this.pause();
      return;
    }
    if (key === "h") {
      this.showHint();
      return;
    }
    if (key === "r") {
      this.startLevel();
      return;
    }
    if (key === "z" || key === "backspace") {
      event.preventDefault();
      this.undo();
      return;
    }

    const current = this.path[this.path.length - 1];
    if (!current) return;
    const directions: Record<string, Cell> = {
      arrowup: { col: 0, row: -1 },
      w: { col: 0, row: -1 },
      arrowdown: { col: 0, row: 1 },
      s: { col: 0, row: 1 },
      arrowleft: { col: -1, row: 0 },
      a: { col: -1, row: 0 },
      arrowright: { col: 1, row: 0 },
      d: { col: 1, row: 0 }
    };
    const direction = directions[key];
    if (direction) this.tryMove(current.col + direction.col, current.row + direction.row);
  }

  private handleBoardPointerDown(pointer: Phaser.Input.Pointer, cell: Cell): void {
    if (this.state !== "playing" || this.dragTracker.isActive) return;
    const courierCell = this.path.at(-1);
    if (courierCell && this.dragTracker.begin(
      pointer.id,
      { x: pointer.x, y: pointer.y },
      cell,
      courierCell
    )) return;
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
        return this.path.length > previousLength && this.state === "playing";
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
    this.backgroundMusic.resume();
  }

  private cancelDrag(): void {
    this.dragTracker.cancel();
  }

  private startRun(mode: GameMode): void {
    this.gameMode = mode;
    if (mode === "story") {
      this.levels = createLevels(this.saveData.storySeed);
      this.levelIndex = Math.min(this.saveData.unlockedLevel, LEVEL_COUNT - 1);
      this.persistSave();
    } else {
      this.levels = createLevels(Math.floor(Math.random() * 0x100000000));
      this.levelIndex = 0;
    }
    this.totalScore = 0;
    this.completedLevels = 0;
    this.sprintRemainingMs = 180_000;
    this.startLevel();
    this.backgroundMusic.play();
  }

  private startLevel(): void {
    const start = this.findCell("S");
    if (!start) throw new Error(`Level "${this.currentLevel.name}" is missing a start tile.`);
    this.path = [start];
    this.levelStartedAt = this.time.now;
    this.lastHudSecond = -1;
    this.hoveredCell = undefined;
    this.hintCell = undefined;
    this.state = "playing";
    this.tutorialStep = this.gameMode === "story" && !this.saveData.tutorialSeen ? 1 : 0;
    this.message = this.tutorialStep === 1
      ? "Tutorial: choose a neighboring tile. You cannot retrace your ink."
      : "Collect all three ink colors, then reach the post.";
    this.layout();
  }

  private showTitle(): void {
    this.backgroundMusic.stop();
    this.state = "title";
    this.path = [];
    this.hoveredCell = undefined;
    this.hintCell = undefined;
    this.layout();
  }

  private pause(): void {
    if (this.state !== "playing") return;
    this.backgroundMusic.pause();
    this.previousState = this.state;
    this.state = "paused";
    this.updateView();
  }

  private resume(): void {
    if (this.state !== "paused") return;
    this.backgroundMusic.resume();
    this.state = this.previousState;
    this.layout();
  }

  private showHint(): void {
    if (this.state !== "playing") return;
    const route = findCompletionRoute(this.currentLevel, this.path);
    const next = route?.[this.path.length];
    if (!next) {
      this.message = "No hint found from this route. Undo a step or restart for a fresh map.";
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
    this.applySfxVolume();
    this.audioButton.label.setText(this.saveData.sfxMuted ? "SFX OFF" : "SFX ON");
    this.persistSave();
    if (!this.saveData.sfxMuted) this.playTone("collect");
  }

  private toggleMusic(): void {
    this.saveData.musicMuted = !this.saveData.musicMuted;
    this.musicButton.label.setText(this.saveData.musicMuted ? "MUSIC OFF" : "MUSIC ON");
    this.backgroundMusic.setMuted(this.saveData.musicMuted);
    this.persistSave();
  }

  private getAudioContext(): AudioContext {
    if (!("AudioContext" in window)) throw new Error("Web Audio is not available in this browser.");
    this.audioContext ??= new window.AudioContext();
    return this.audioContext;
  }

  private applySfxVolume(): void {
    if (!this.sfxMasterGain) return;
    const context = this.getAudioContext();
    applyAudioVolume(
      this.sfxMasterGain,
      context,
      this.saveData.sfxMuted ? 0 : this.saveData.sfxVolume
    );
  }

  private getSfxMasterGain(): GainNode {
    if (!this.sfxMasterGain) {
      const context = this.getAudioContext();
      this.sfxMasterGain = context.createGain();
      this.sfxMasterGain.gain.value = this.saveData.sfxMuted ? 0 : this.saveData.sfxVolume;
      this.sfxMasterGain.connect(context.destination);
    }
    return this.sfxMasterGain;
  }

  private playTone(kind: "move" | "collect" | "deliver" | "undo"): void {
    if (this.saveData.sfxMuted) return;
    try {
      const context = this.getAudioContext();
      if (context.state === "suspended") {
        void context.resume().catch((error: unknown) => {
          console.warn("Little Postman audio could not resume.", error);
        });
      }
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const frequencies = { move: 240, collect: 640, deliver: 820, undo: 180 };
      const durations = { move: 0.045, collect: 0.12, deliver: 0.24, undo: 0.07 };
      const now = context.currentTime;
      oscillator.type = kind === "undo" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequencies[kind], now);
      if (kind === "deliver") {
        oscillator.frequency.exponentialRampToValueAtTime(1100, now + durations[kind]);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durations[kind]);
      oscillator.connect(gain);
      gain.connect(this.getSfxMasterGain());
      oscillator.start(now);
      oscillator.stop(now + durations[kind]);
    } catch (error) {
      console.warn("Little Postman could not play an audio cue.", error);
    }
  }

  private persistSave(): void {
    try {
      if (!saveGame(window.localStorage, this.saveData)) {
        console.warn("Little Postman progress could not be saved in this browser.");
      }
    } catch (error) {
      console.warn("Little Postman progress could not be saved in this browser.", error);
    }
  }

  private tryMove(col: number, row: number): void {
    if (this.state !== "playing") return;
    const current = this.path[this.path.length - 1];
    if (!current) return;
    const next = { col, row };
    const tile = this.tileAt(col, row);
    const moveResult = validateMove(
      this.currentLevel,
      this.path,
      next,
      this.gameMode === "limited" ? this.moveBudget : undefined
    );
    if (!moveResult.ok) {
      const messages = {
        "not-adjacent": "Choose a neighboring square.",
        blocked: "That part of the map is blocked.",
        visited: "The ink is still wet — you can't cross that square twice.",
        "missing-inks": `The post is waiting for ${3 - this.collectedInks} more ink color${this.collectedInks === 2 ? "" : "s"}.`,
        "ink-limit": "Ink limit reached. Undo a tile or restart this delivery."
      } satisfies Record<NonNullable<typeof moveResult.error>, string>;
      this.rejectMove(messages[moveResult.error ?? "blocked"]);
      return;
    }

    // Handle sliding on "~" tiles
    if (moveResult.pathSegments && moveResult.pathSegments.length > 1) {
      // The player slides. Add all path segments except the first (already in path)
      const newSegments = moveResult.pathSegments.slice(1);

      // Check for delivery during slide (hitting E immediately completes)
      const firstSlideSegment = newSegments[0];
      if (this.tileAt(firstSlideSegment.col, firstSlideSegment.row) === "E") {
        this.path.push(...newSegments);
        this.playTone("deliver");
        this.cameras.main.flash(220, 236, 215, 164, false);
        this.completeLevel(0);
        return;
      }

      // Add segments to path
      this.path.push(...newSegments);

      // Check ink and stamp collection for HUD update
      let collectedInk = false;
      let collectedStamp = false;
      for (const segment of newSegments) {
        if (this.isInk(this.tileAt(segment.col, segment.row))) {
          collectedInk = true;
        }
        if (this.tileAt(segment.col, segment.row) === "S") {
          collectedStamp = true;
        }
      }
      if (collectedInk) {
        this.playTone("collect");
      }
      if (collectedStamp) {
        this.playTone("collect");
        this.message = "Stamp collected!";
      }

      this.lastHudSecond = -1;
      this.updateView();
    } else {
      // Normal single-tile move (existing logic)
      this.path.push(next);
      this.hoveredCell = undefined;
      this.hintCell = undefined;
      this.playTone("move");
      if (this.isInk(tile)) {
        this.showInkEffect(col, row, tile);
        this.playTone("collect");
      }
      if (this.tileAt(col, row) === "S") {
        this.playTone("collect");
        this.message = "Stamp collected!";
      }

      if (moveResult.delivered) {
        this.playTone("deliver");
        this.cameras.main.flash(220, 236, 215, 164, false);
        this.completeLevel(0);
      } else if (this.isInk(tile)) {
        const ink = this.currentLevel.inks[Number(tile) - 1];
        this.message = `${ink?.name ?? "Ink"} ink collected (${this.collectedInks} of 3).`;
      } else if (this.tileAt(col, row) === "S") {
        this.message = "Stamp collected!";
      } else if (this.tutorialStep === 1) {
        this.tutorialStep = 2;
        this.message = "Good! Collect each colored ink. Undo rewinds one step.";
      } else if (!this.hasAvailableMove()) {
        this.message = "Dead end. Undo a step or start this route over.";
      } else {
        const remaining = 3 - this.collectedInks;
        this.message = `${remaining} ink color${remaining === 1 ? "" : "s"} left to find.`;
      }
      this.lastHudSecond = -1;
      this.updateView();
    }
  }

  private rejectMove(message: string): void {
    this.message = message;
    this.cameras.main.shake(90, 0.001);
    this.updateView();
  }

  private showInkEffect(col: number, row: number, tile: string): void {
    const x = this.boardLeft + col * this.tileSize + this.tileSize / 2;
    const y = this.boardTop + row * this.tileSize + this.tileSize / 2;
    const ink = this.currentLevel.inks[Number(tile) - 1];
    const popup = this.add.text(x, y, `+ ${ink?.name.toUpperCase() ?? "INK"}`, {
      fontFamily: "Arial, sans-serif",
      fontSize: "12px",
      color: `#${(ink?.color ?? GREEN).toString(16).padStart(6, "0")}`,
      fontStyle: "bold",
      stroke: "#fff8ec",
      strokeThickness: 3
    }).setOrigin(0.5);
    this.tweens.add({
      targets: popup,
      y: y - 28,
      alpha: 0,
      duration: 650,
      onComplete: () => popup.destroy()
    });
  }

  private completeLevel(): void {
    const elapsedSeconds = Math.max(0, (this.time.now - this.levelStartedAt) / 1000);
    const result = calculateLevelScore(this.currentLevel.targetMoves, this.moveCount, elapsedSeconds);
    this.lastLevelScore = result.score;
    this.totalScore += this.lastLevelScore;
    this.completedLevels += 1;
    if (this.gameMode === "story") {
      this.saveData = recordStoryCompletion(this.saveData, this.levelIndex, result);
      this.saveData.tutorialSeen = true;
      const completedStoryLevels = Object.values(this.saveData.completedLevels)
        .filter((record) => record.completed).length;
      if (completedStoryLevels >= 10 && !this.saveData.achievements.includes("ten-deliveries")) {
        this.saveData.achievements.push("ten-deliveries");
      }
      this.persistSave();
    } else if (this.gameMode === "sprint") {
      this.saveData = recordRushResult(this.saveData, this.totalScore, this.completedLevels);
      this.persistSave();
    }
    if (result.perfect && !this.saveData.achievements.includes("perfect-delivery")) {
      this.saveData.achievements.push("perfect-delivery");
      this.persistSave();
    }
    const isFinalLevel = this.levelIndex === LEVEL_COUNT - 1;
    this.state = isFinalLevel ? "finished" : "complete";
    if (isFinalLevel && this.gameMode === "story") {
      this.saveData.achievements = [...new Set([...this.saveData.achievements, "story-finished"])];
      this.saveData.unlockedLevel = LEVEL_COUNT;
      this.persistSave();
    }
    const stars = "★".repeat(result.stars) + "☆".repeat(3 - result.stars);
    const deliveryResult = `${stars}  ${this.moveCount} tiles in ${elapsedSeconds.toFixed(1)}s (par ${this.currentLevel.targetMoves}).`;
    this.message = isFinalLevel
      ? `All ${LEVEL_COUNT} deliveries complete! ${deliveryResult} Final score: ${this.totalScore.toLocaleString()}.`
      : `Delivery complete! +${this.lastLevelScore.toLocaleString()} points. ${deliveryResult}`;
    if (this.tutorialStep > 0) this.tutorialStep = 0;
    this.updateView();
  }

  private undo(): void {
    if (this.state !== "playing" || this.path.length <= 1) return;
    this.path.pop();
    this.hintCell = undefined;
    this.message = "One step erased. Try another route.";
    this.playTone("undo");
    this.lastHudSecond = -1;
    this.updateView();
  }

  private advance(): void {
    if (this.state === "complete") {
      this.levelIndex += 1;
      this.startLevel();
    } else if (this.state === "finished" || this.state === "timeout") {
      this.startRun(this.gameMode);
    }
  }

  private get currentLevel(): Level {
    const level = this.levels[this.levelIndex];
    if (!level) throw new Error(`Unknown level index: ${this.levelIndex}`);
    return level;
  }

  private get moveCount(): number {
    return Math.max(0, this.path.length - 1);
  }

  private get moveBudget(): number {
    return this.currentLevel.targetMoves + this.currentLevel.inkBonus;
  }

  private tileAt(col: number, row: number): string {
    return this.currentLevel.map[row]?.[col] ?? "#";
  }

  private isWalkable(col: number, row: number): boolean {
    return col >= 0 && col < BOARD_SIZE && row >= 0 && row < BOARD_SIZE && this.tileAt(col, row) !== "#";
  }

  private findCell(symbol: string): Cell | undefined {
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        if (this.tileAt(col, row) === symbol) return { col, row };
      }
    }
    return undefined;
  }

  private isInk(tile: string): boolean {
    return tile === "1" || tile === "2" || tile === "3";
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
    ].some(({ col, row }) =>
      this.isWalkable(col, row) &&
      !this.path.some((cell) => cell.col === col && cell.row === row)
    );
  }

  private formatTime(milliseconds: number): string {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
    const seconds = (totalSeconds % 60).toString().padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  private updateHud(): void {
    if (this.state === "title") return;
    const width = this.scale.width;
    const elapsed = this.time.now - this.levelStartedAt;
    const inkCount = this.collectedInks;
    const budget = this.gameMode === "limited"
      ? `/${this.moveBudget}`
      : `/par ${this.currentLevel.targetMoves}`;
    this.levelText.setText(
      width < 480
        ? `${this.gameMode === "story" ? "STORY" : MODE_NAMES[this.gameMode]}  ·  ${this.levelIndex + 1}/${LEVEL_COUNT}`
        : `${MODE_NAMES[this.gameMode]}  ·  DELIVERY ${this.levelIndex + 1} / ${LEVEL_COUNT}  ·  ${this.currentLevel.name}`
    );
    if (this.gameMode === "story") {
      const saved = this.saveData.completedLevels[String(this.levelIndex)];
      const best = saved ? `   ·   Best ${saved.bestScore} ${"★".repeat(saved.stars)}` : "";
      // Get stamp count for this level
      const levelStamps = this.saveData.collectedStamps[String(this.levelIndex)] ?? 0;
      this.movesText.setText(
        `Tiles ${this.moveCount}${budget}   ·   Inks ${inkCount}/3   ·   Score ${this.totalScore.toLocaleString()}   ·   Stamps ${levelStamps}${best}`
      );
    } else {
      // For sprint mode, show total stamps collected
      const totalStamps = Object.values(this.saveData.collectedStamps).reduce((sum, count) => sum + count, 0);
      this.movesText.setText(
        `Tiles ${this.moveCount}${budget}   ·   Inks ${inkCount}/3   ·   Score ${this.totalScore.toLocaleString()}   ·   Total Stamps ${totalStamps}`
      );
    }
    const visited = new Set(this.path.map(({ col, row }) => `${col},${row}`));
    for (let inkIndex = 0; inkIndex < this.currentLevel.inks.length; inkIndex += 1) {
      const ink = this.currentLevel.inks[inkIndex];
      const inkCell = this.findCell(String(inkIndex + 1));
      const collected = inkCell !== undefined && visited.has(`${inkCell.col},${inkCell.row}`);
      const text = this.inkTexts[inkIndex];
      if (text) {
        text.setText(`${collected ? "✓" : "●"} ${ink.name}`);
        text.setColor("#344239");
      }
    }
    this.timerText.setText(
      this.gameMode === "sprint"
        ? `TIME LEFT  ${this.formatTime(this.sprintRemainingMs)}`
        : `LEVEL TIME  ${this.formatTime(elapsed)}`
    );
    this.instructionText.setText(
      width < 480
        ? "Tap a neighbor to move."
        : "Click a neighbor · Arrows / WASD move · H hint · Z undo · P/Esc pause"
    );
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
    this.instructionText.setVisible(!isTitle && height >= 400);
    this.inkTexts.forEach((text) => text.setVisible(!isTitle));
    this.statusText.setVisible(!isTitle && !isPaused);
    this.menuCopy.setVisible(isTitle);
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
    this.nextButton.container.setVisible(isResult);
    this.resumeButton.container.setVisible(isPaused);
    const showAudioSettings = isPaused || (isTitle && height >= 450);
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
      this.storyButton.label.setText(
        this.saveData.unlockedLevel >= LEVEL_COUNT
          ? "STORY · REPLAY FINAL"
          : this.saveData.unlockedLevel > 0
          ? `STORY · CONTINUE ${this.saveData.unlockedLevel + 1}/${LEVEL_COUNT}`
          : "STORY MODE"
      );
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
      this.pausePanel.lineStyle(2, 0xc47659, 0.8);
      this.pausePanel.strokeRoundedRect(width / 2 - 150, height / 2 - 140, 300, 280, 14);
      this.pauseText.setPosition(width / 2, height / 2 - 112);
      this.pauseText.setText("Delivery paused");
      this.audioButton.label.setText(this.saveData.sfxMuted ? "SFX OFF" : "SFX ON");
      this.musicButton.label.setText(this.saveData.musicMuted ? "MUSIC OFF" : "MUSIC ON");
      this.layoutAudioSettings(width, height, true);
      this.positionButton(this.resumeButton, width / 2 - this.resumeButton.width / 2, height / 2 + 36);
      this.positionButton(this.homeButton, width / 2 - this.homeButton.width / 2, height / 2 + 88);
      this.renderBoard();
      return;
    }

    if (isResult) {
      const resultLeft = (width - 240) / 2;
      const resultY = Math.min(height - 54, this.boardTop + this.boardPixels + 43);
      this.positionButton(this.nextButton, resultLeft, resultY);
      this.positionButton(this.homeButton, resultLeft + 160, resultY);
    }

    const tiny = height < 400;
    const statusMessage = tiny && this.tutorialStep === 1
      ? "Tutorial: choose a neighboring tile."
      : tiny && this.state === "complete"
      ? `Delivery complete! +${this.lastLevelScore.toLocaleString()} points.`
      : tiny && this.state === "finished"
      ? `All deliveries complete! Score ${this.totalScore.toLocaleString()}.`
      : tiny && this.state === "timeout"
      ? `Time's up! ${this.completedLevels} deliveries.`
      : this.message;
    this.statusText.setText(statusMessage);
    if (this.state === "complete") this.nextButton.label.setText("NEXT DELIVERY");
    else if (this.state === "finished") this.nextButton.label.setText("PLAY AGAIN");
    else if (this.state === "timeout") this.nextButton.label.setText("TRY AGAIN");
    this.updateHud();
    this.renderBoard();
  }

  private renderBoard(): void {
    this.boardGraphics.clear();
    if (this.state === "title") return;

    const visited = new Set(this.path.map(({ col, row }) => `${col},${row}`));
    this.boardGraphics.fillStyle(0xd8cebc, 0.8);
    this.boardGraphics.fillRoundedRect(
      this.boardLeft - 4,
      this.boardTop - 4,
      this.boardPixels + 8,
      this.boardPixels + 8,
      5
    );

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const x = this.boardLeft + col * this.tileSize;
        const y = this.boardTop + row * this.tileSize;
        const tile = this.tileAt(col, row);
        const key = `${col},${row}`;
        const isVisited = visited.has(key);
        const isHovered = this.hoveredCell?.col === col && this.hoveredCell.row === row;

        if (tile === "#") {
          this.boardGraphics.fillStyle(WALL, 1);
          this.boardGraphics.fillRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
          this.boardGraphics.lineStyle(1, 0x758277, 0.75);
          this.boardGraphics.lineBetween(x + 7, y + this.tileSize - 8, x + this.tileSize - 7, y + 8);
          continue;
        }

        // Compute hover state once for this tile
        const current = this.path[this.path.length - 1];
        const isNeighbor = current !== undefined &&
          Math.abs(current.col - col) + Math.abs(current.row - row) === 1;
        const canMoveHere = isNeighbor && !isVisited;

        // Highlight slippery tiles
        if (tile === "~") {
          this.boardGraphics.fillStyle(SLIPPERY, 0.6);
          this.boardGraphics.fillRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
          // Add diagonal lines to indicate slipperiness
          this.boardGraphics.lineStyle(2, 0x7da381, 0.8);
          this.boardGraphics.lineBetween(x + 7, y + 7, x + this.tileSize - 7, y + this.tileSize - 7);
          this.boardGraphics.lineBetween(x + this.tileSize - 7, y + 7, x + 7, y + this.tileSize - 7);
        } else {
          this.boardGraphics.fillStyle(
              isVisited ? VISITED_TILE : this.hintCell?.col === col && this.hintCell.row === row
                ? 0xd9e6c9
                : isHovered && canMoveHere ? 0xdce7d7 : TILE,
            1
          );
        }
        this.boardGraphics.fillRect(x + 2, y + 2, this.tileSize - 4, this.tileSize - 4);
        this.boardGraphics.lineStyle(1, 0xe4ddcf, 1);
        this.boardGraphics.strokeRect(x + 2.5, y + 2.5, this.tileSize - 5, this.tileSize - 5);
        if (this.hintCell?.col === col && this.hintCell.row === row) {
          this.boardGraphics.lineStyle(3, 0x74884f, 1);
          this.boardGraphics.strokeRoundedRect(x + 5, y + 5, this.tileSize - 10, this.tileSize - 10, 5);
        } else if (isHovered && canMoveHere) {
          this.boardGraphics.lineStyle(2, GREEN, 0.9);
          this.boardGraphics.strokeRoundedRect(x + 5, y + 5, this.tileSize - 10, this.tileSize - 10, 5);
        }
      }
    }

    if (this.path.length > 1) {
      this.boardGraphics.lineStyle(Math.max(2, this.tileSize * 0.08), INK, 0.45);
      this.boardGraphics.beginPath();
      this.path.forEach((cell, index) => {
        const centerX = this.boardLeft + cell.col * this.tileSize + this.tileSize / 2;
        const centerY = this.boardTop + cell.row * this.tileSize + this.tileSize / 2;
        if (index === 0) this.boardGraphics.moveTo(centerX, centerY);
        else this.boardGraphics.lineTo(centerX, centerY);
      });
      this.boardGraphics.strokePath();
    }

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const tile = this.tileAt(col, row);
        const key = `${col},${row}`;
        const centerX = this.boardLeft + col * this.tileSize + this.tileSize / 2;
        const centerY = this.boardTop + row * this.tileSize + this.tileSize / 2;

        if (this.isInk(tile)) {
          const ink = this.currentLevel.inks[Number(tile) - 1];
          const inkColor = ink?.color ?? GREEN;
          const collected = visited.has(key);
          // If on a slippery tile, make the ink slightly transparent or outline it
          if (tile === "~") {
            this.boardGraphics.fillStyle(0x52798f, 0.4); // dimmer color for slippery
            this.boardGraphics.fillRoundedRect(
              centerX - this.tileSize * 0.3,
              centerY - this.tileSize * 0.3,
              this.tileSize * 0.6,
              this.tileSize * 0.6,
              Math.max(2, this.tileSize * 0.08)
            );
            // Draw border in the actual ink color
            this.boardGraphics.fillStyle(inkColor, 1);
            this.boardGraphics.strokeRoundedRect(
              centerX - this.tileSize * 0.3,
              centerY - this.tileSize * 0.3,
              this.tileSize * 0.6,
              this.tileSize * 0.6,
              Math.max(2, this.tileSize * 0.08)
            );
          } else {
            this.boardGraphics.fillStyle(collected ? 0xaaa18f : inkColor, 1);
            this.boardGraphics.fillRoundedRect(
              centerX - this.tileSize * 0.3,
              centerY - this.tileSize * 0.3,
              this.tileSize * 0.6,
              this.tileSize * 0.6,
              Math.max(2, this.tileSize * 0.08)
            );
            this.boardGraphics.fillStyle(0xfff8ec, 1);
            this.boardGraphics.fillRoundedRect(
              centerX - this.tileSize * 0.2,
              centerY - this.tileSize * 0.2,
              this.tileSize * 0.4,
              this.tileSize * 0.4,
              Math.max(1, this.tileSize * 0.05)
            );
            this.boardGraphics.lineStyle(1, collected ? 0xaaa18f : inkColor, 1);
            this.boardGraphics.strokeRoundedRect(
              centerX - this.tileSize * 0.17,
              centerY - this.tileSize * 0.17,
              this.tileSize * 0.34,
              this.tileSize * 0.34,
              Math.max(1, this.tileSize * 0.04)
            );
          }
          this.boardGraphics.fillStyle(collected ? 0xaaa18f : inkColor, 1);
          this.boardGraphics.fillCircle(centerX, centerY, this.tileSize * 0.06);
        } else if (tile === "E") {
          this.boardGraphics.fillStyle(0xc47659, 1);
          this.boardGraphics.fillRoundedRect(
            centerX - this.tileSize * 0.25,
            centerY - this.tileSize * 0.2,
            this.tileSize * 0.5,
            this.tileSize * 0.46,
            4
          );
          this.boardGraphics.fillStyle(0xc47659, 1);
          this.boardGraphics.fillTriangle(
            centerX - this.tileSize * 0.32,
            centerY - this.tileSize * 0.15,
            centerX,
            centerY - this.tileSize * 0.4,
            centerX + this.tileSize * 0.32,
            centerY - this.tileSize * 0.15
          );
          this.boardGraphics.fillStyle(0xfff8ec, 1);
          this.boardGraphics.fillRect(
            centerX - this.tileSize * 0.055,
            centerY + this.tileSize * 0.02,
            this.tileSize * 0.11,
            this.tileSize * 0.24
          );
        } else if (tile === "S") {
          // Render collectible stamp
          this.boardGraphics.fillStyle(STAMP, 1);
          this.boardGraphics.fillRoundedRect(
            centerX - this.tileSize * 0.3,
            centerY - this.tileSize * 0.3,
            this.tileSize * 0.6,
            this.tileSize * 0.6,
            Math.max(2, this.tileSize * 0.08)
          );
          this.boardGraphics.fillStyle(0x344239, 1);
          this.boardGraphics.fillText("☺", centerX - this.tileSize * 0.1, centerY + this.tileSize * 0.05);
        }
      }
    }

    const courier = this.path[this.path.length - 1];
    if (courier) {
      const centerX = this.boardLeft + courier.col * this.tileSize + this.tileSize / 2;
      const centerY = this.boardTop + courier.row * this.tileSize + this.tileSize / 2;
      this.boardGraphics.fillStyle(0xc47659, 1);
      this.boardGraphics.fillRoundedRect(
        centerX - this.tileSize * 0.2,
        centerY - this.tileSize * 0.04,
        this.tileSize * 0.4,
        this.tileSize * 0.3,
        Math.max(2, this.tileSize * 0.08)
      );
      this.boardGraphics.fillStyle(INK, 1);
      this.boardGraphics.fillCircle(centerX, centerY - this.tileSize * 0.13, this.tileSize * 0.16);
      this.boardGraphics.fillStyle(0xfff8ec, 1);
      this.boardGraphics.fillCircle(centerX, centerY - this.tileSize * 0.13, this.tileSize * 0.065);
    }
  }
}
