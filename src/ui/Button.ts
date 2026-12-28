import Phaser from "phaser";
export interface Button {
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

export function createButton(
  scene: Phaser.Scene,
  text: string,
  action: () => void,
  width: number,
  height: number,
  color: number
): Button {
  const background = scene.add.graphics();
  const label = scene.add
    .text(width / 2, height / 2 - 1, text, {
      fontFamily: "Arial, sans-serif",
      fontSize: height >= 40 ? "12px" : "11px",
      color: "#fffaf0",
      fontStyle: "bold",
      letterSpacing: 0.8,
      align: "center"
    })
    .setOrigin(0.5);
  const container = scene.add.container(0, 0, [background, label]);
  container.setSize(width, height);
  const hitZone = scene.add.zone(width / 2, height / 2, width, height);
  hitZone.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);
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
  const redraw = () => drawButton(button);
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

export function drawButton(button: Button): void {
  const { background, width, height, color, hovered, pressed } = button;
  background.clear();
  background.fillStyle(0x9c907d, 0.34);
  background.fillRoundedRect(1, 4, width - 2, height - 2, 12);
  background.fillStyle(pressed ? 0x344239 : color, 1);
  background.fillRoundedRect(0, 0, width, height - 4, 12);
  background.lineStyle(1, hovered ? 0xfff8ec : 0xffffff, hovered ? 0.85 : 0.35);
  background.strokeRoundedRect(1, 1, width - 2, height - 6, 11);
  background.fillStyle(0xffffff, hovered ? 0.13 : 0.04);
  background.fillRoundedRect(5, 4, width - 10, 7, 4);
  button.label.setY(height / 2 - 2 + (pressed ? 1 : 0));
}

export function positionButton(button: Button, x: number, y: number): void {
  button.container.setPosition(x, y);
  button.hitZone.setPosition(x + button.width / 2, y + button.height / 2);
}
