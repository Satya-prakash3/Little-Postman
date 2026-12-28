import type Phaser from "phaser";

interface Point {
  x: number;
  y: number;
}

export class BoardEffects {
  private readonly active = new Set<Phaser.GameObjects.Graphics | Phaser.GameObjects.Text>();
  constructor(private readonly scene: Phaser.Scene) {}

  clear() {
    for (const object of this.active) {
      this.scene.tweens.killTweensOf(object);
      object.destroy();
    }
    this.active.clear();
  }

  private animate(
    object: Phaser.GameObjects.Graphics | Phaser.GameObjects.Text,
    tween: Omit<Phaser.Types.Tweens.TweenBuilderConfig, "targets">
  ) {
    object.setDepth(5);
    this.active.add(object);
    this.scene.tweens.add({
      ...tween,
      targets: object,
      onComplete: () => {
        this.active.delete(object);
        object.destroy();
      }
    });
  }

  collect({ x, y }: Point, label: string, color: number, mixed: boolean) {
    const popup = this.scene.add
      .text(x, y, label, {
        fontFamily: "Arial, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#344239",
        stroke: "#fff8ec",
        strokeThickness: 4
      })
      .setOrigin(0.5);
    this.animate(popup, { y: y - 24, alpha: 0, duration: 650, ease: "Quad.easeOut" });
    const palette = mixed ? [0xb65371, 0x4c88a0, 0xd7a845] : [color];
    for (let i = 0; i < 9; i++) {
      const angle = (i * Math.PI * 2) / 9;
      const dot = this.scene.add.graphics({ x, y });
      dot.fillStyle(palette[i % palette.length]).fillCircle(0, 0, 2 + (i % 3));
      this.animate(dot, {
        x: x + Math.cos(angle) * 23,
        y: y + Math.sin(angle) * 23,
        alpha: 0,
        scale: 0.3,
        duration: 350 + i * 15
      });
    }
  }

  deliver({ x, y }: Point, size: number, stars: number) {
    const envelope = this.scene.add.graphics({ x, y });
    const width = Math.min(size * 0.62, 33);
    envelope.fillStyle(0xfff3d2).fillRoundedRect(-width / 2, -width / 3, width, (width * 2) / 3, 3);
    envelope.lineStyle(1.5, 0xa44830);
    envelope.lineBetween(-width / 2, -width / 3, 0, 0);
    envelope.lineBetween(width / 2, -width / 3, 0, 0);
    this.animate(envelope, {
      delay: 100,
      y: y - size * 0.9,
      angle: -12,
      alpha: 0,
      duration: 410,
      ease: "Quad.easeIn"
    });
    for (let i = 0; i < stars; i++) {
      const star = this.scene.add
        .text(x + (i - (stars - 1) / 2) * 20, y - 9, "★", {
          fontFamily: "Georgia, serif",
          fontSize: "22px",
          color: "#ac620c",
          stroke: "#fff8ec",
          strokeThickness: 3
        })
        .setOrigin(0.5)
        .setAlpha(0);
      this.animate(star, {
        delay: 240 + i * 105,
        y: y - 29,
        alpha: 1,
        yoyo: true,
        hold: 250,
        duration: 170,
        ease: "Quad.easeOut"
      });
    }
  }
}
