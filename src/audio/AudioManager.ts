import { BackgroundMusic } from "./backgroundMusic";
import { applyAudioVolume } from "./audioVolume";
import type { GameSave } from "../core/progression";
export class AudioManager {
  readonly music = new BackgroundMusic(() => this.getAudioContext());
  private readonly settings: () => Pick<GameSave, "sfxMuted" | "sfxVolume">;
  constructor(settings: AudioManager["settings"]) {
    this.settings = settings;
  }
  private get volume() {
    const { sfxMuted, sfxVolume } = this.settings();
    return sfxMuted ? 0 : sfxVolume;
  }
  private audioContext: AudioContext | undefined;
  private sfxMasterGain: GainNode | undefined;
  private getAudioContext(): AudioContext {
    if (!("AudioContext" in window)) throw new Error("Web Audio is not available in this browser.");
    this.audioContext ??= new window.AudioContext();
    return this.audioContext;
  }

  applySfxVolume(): void {
    if (!this.sfxMasterGain) return;
    const context = this.getAudioContext();
    applyAudioVolume(this.sfxMasterGain, context, this.volume);
  }

  private getSfxMasterGain(): GainNode {
    if (!this.sfxMasterGain) {
      const context = this.getAudioContext();
      this.sfxMasterGain = context.createGain();
      this.sfxMasterGain.gain.value = this.volume;
      this.sfxMasterGain.connect(context.destination);
    }
    return this.sfxMasterGain;
  }

  playTone(kind: "move" | "collect" | "deliver" | "undo"): void {
    if (this.settings().sfxMuted) return;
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

  dispose() {
    this.music.stop();
    const audioContext = this.audioContext;
    this.audioContext = undefined;
    this.sfxMasterGain = undefined;
    if (audioContext && audioContext.state !== "closed") {
      void audioContext.close().catch((error: unknown) => {
        console.warn("Little Postman audio context could not close cleanly.", error);
      });
    }
  }
}
