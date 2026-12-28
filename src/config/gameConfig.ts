import Phaser from "phaser";
import { GameScene } from "../scenes/GameScene";

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.CANVAS,
  parent: "game",
  backgroundColor: "#f4efe4",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 640
  },
  input: {
    activePointers: 3
  },
  render: {
    antialias: true,
    roundPixels: true
  },
  scene: [GameScene]
};
