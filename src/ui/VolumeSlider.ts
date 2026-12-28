import Phaser from "phaser";
import { PAPER } from "../config/constants";
export interface VolumeSlider {
  track: Phaser.GameObjects.Graphics;
  hitZone: Phaser.GameObjects.Zone;
  label: Phaser.GameObjects.Text;
  name: string;
  value: number;
  width: number;
}

export function createVolumeSlider(
  scene: Phaser.Scene,
  onStart: (slider: VolumeSlider, pointer: Phaser.Input.Pointer) => void,
  name: string,
  value: number
): VolumeSlider {
  const track = scene.add.graphics();
  const label = scene.add
    .text(0, 0, "", {
      fontFamily: "Arial, sans-serif",
      fontSize: "10px",
      color: "#344239",
      fontStyle: "bold"
    })
    .setOrigin(1, 0.5);
  const hitZone = scene.add.zone(0, 0, 120, 32);
  hitZone.setInteractive(new Phaser.Geom.Rectangle(0, 0, 120, 32), Phaser.Geom.Rectangle.Contains);
  for (const obj of [track, label, hitZone]) obj.setDepth(12);
  const slider = { track, hitZone, label, name, value, width: 120 };
  hitZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => onStart(slider, pointer));
  drawVolumeSlider(slider);
  return slider;
}

export function drawVolumeSlider(slider: VolumeSlider): void {
  const { track, width, value } = slider;
  track.clear();
  track.fillStyle(0xd8cebc, 1);
  track.fillRoundedRect(0, 11, width, 6, 3);
  track.fillStyle(0xa44830, 1);
  track.fillRoundedRect(0, 11, width * value, 6, 3);
  track.fillStyle(PAPER, 1);
  track.fillCircle(width * value, 14, 7);
  track.lineStyle(2, 0x344239, 1);
  track.strokeCircle(width * value, 14, 7);
  slider.label.setText(`${slider.name} ${Math.round(value * 100)}%`);
}

export function positionVolumeSlider(slider: VolumeSlider, left: number, top: number, width: number): void {
  slider.width = width;
  slider.track.setPosition(left, top);
  slider.label.setPosition(left - 8, top + 14);
  slider.hitZone.setPosition(left + width / 2, top + 14);
  slider.hitZone.setSize(width, 32);
  slider.hitZone.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, 32), Phaser.Geom.Rectangle.Contains);
  drawVolumeSlider(slider);
}
