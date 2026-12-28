import { applyAudioVolume } from "./audioVolume.ts";

export const LITTLE_POSTMAN_MUSIC_URL = "./assets/audio/little-postman-theme.ogg";

type AudioContextProvider = () => AudioContext;
type MusicFetcher = (url: string) => Promise<Response>;
type WarningHandler = (message: string, error: unknown) => void;

const MUSIC_PEAK_GAIN = 0.16;
const FADE_IN_SECONDS = 1.25;
const FADE_OUT_SECONDS = 0.35;

export class BackgroundMusic {
  private buffer: AudioBuffer | undefined;
  private loadPromise: Promise<AudioBuffer | undefined> | undefined;
  private source: AudioBufferSourceNode | undefined;
  private gain: GainNode | undefined;
  private playOffset = 0;
  private startedAt = 0;
  private generation = 0;
  private requested = false;
  private paused = false;
  private muted = false;
  private stopping = false;
  private warned = false;
  private volume = 0.5;
  private readonly getContext: AudioContextProvider;
  private readonly assetUrl: string;
  private readonly fetchAsset: MusicFetcher;
  private readonly warn: WarningHandler;

  constructor(
    getContext: AudioContextProvider,
    assetUrl = LITTLE_POSTMAN_MUSIC_URL,
    fetchAsset: MusicFetcher = (url) => fetch(url),
    warn: WarningHandler = (message, error) => console.warn(message, error)
  ) {
    this.getContext = getContext;
    this.assetUrl = assetUrl;
    this.fetchAsset = fetchAsset;
    this.warn = warn;
  }

  play(): void {
    this.requested = true;
    this.paused = false;
    this.ensurePlaying();
  }

  pause(): void {
    this.paused = true;
    this.fadeAndStop(false);
  }

  resume(): void {
    if (!this.requested) return;
    this.paused = false;
    this.ensurePlaying();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.fadeAndStop(false);
    else this.ensurePlaying();
  }

  setVolume(volume: number): void {
    this.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.5;
    if (this.gain && !this.stopping) {
      applyAudioVolume(this.gain, this.getContext(), this.volume, MUSIC_PEAK_GAIN);
    }
  }

  getVolume(): number {
    return this.volume;
  }

  stop(): void {
    this.requested = false;
    this.paused = false;
    this.generation += 1;
    this.playOffset = 0;
    this.fadeAndStop(true);
  }

  private ensurePlaying(): void {
    if (!this.requested || this.paused || this.muted || this.source) return;

    let context: AudioContext;
    try {
      context = this.getContext();
      if (context.state === "suspended") {
        void context.resume().catch(() => undefined);
      }
    } catch (error) {
      this.warnOnce("Little Postman background music could not start.", error);
      return;
    }

    const generation = this.generation;
    void this.loadBuffer(context)
      .then(async (buffer) => {
        if (
          !buffer ||
          generation !== this.generation ||
          !this.requested ||
          this.paused ||
          this.muted ||
          this.source
        )
          return;

        if (context.state === "suspended") {
          try {
            await context.resume();
          } catch {
            return;
          }
        }
        if (generation !== this.generation || !this.requested || this.paused || this.muted || this.source)
          return;

        const source = context.createBufferSource();
        const gain = context.createGain();
        const now = context.currentTime;
        try {
          source.buffer = buffer;
          source.loop = true;
          // GainNode defaults to unity. Set its initial value before connecting it.
          gain.gain.value = 0;
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(MUSIC_PEAK_GAIN * this.volume, now + FADE_IN_SECONDS);
          source.connect(gain);
          gain.connect(context.destination);
          source.onended = () => this.handleEnded(source, gain);
          source.start(now, this.playOffset);
          this.source = source;
          this.gain = gain;
          this.stopping = false;
          this.startedAt = now;
        } catch (error) {
          source.disconnect();
          gain.disconnect();
          throw error;
        }
      })
      .catch((error: unknown) => {
        this.warnOnce("Little Postman background music could not start.", error);
      });
  }

  private loadBuffer(context: AudioContext): Promise<AudioBuffer | undefined> {
    if (this.buffer) return Promise.resolve(this.buffer);
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      try {
        const response = await this.fetchAsset(this.assetUrl);
        if (!response.ok) {
          throw new Error(`Music asset request failed with HTTP ${response.status}.`);
        }
        const encodedAudio = await response.arrayBuffer();
        const decoded = await context.decodeAudioData(encodedAudio);
        if (decoded.duration <= 0) throw new Error("Music asset has no playable duration.");
        this.buffer = decoded;
        return decoded;
      } catch (error) {
        this.warnOnce(
          `Background music is unavailable. Add ${this.assetUrl} as a licensed Ogg Vorbis track.`,
          error
        );
        return undefined;
      }
    })();

    return this.loadPromise;
  }

  private fadeAndStop(resetPosition: boolean): void {
    if (resetPosition) this.playOffset = 0;
    const source = this.source;
    const gain = this.gain;
    if (!source || !gain || this.stopping) return;

    try {
      const context = this.getContext();
      const bufferDuration = this.buffer?.duration ?? 0;
      if (!resetPosition && bufferDuration > 0) {
        this.playOffset = (this.playOffset + context.currentTime - this.startedAt) % bufferDuration;
      }

      const now = context.currentTime;
      const stopAt = now + FADE_OUT_SECONDS;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, stopAt);
      this.stopping = true;
      source.stop(stopAt);
    } catch (error) {
      this.warnOnce("Little Postman background music could not fade out cleanly.", error);
      this.source = undefined;
      this.gain = undefined;
      this.stopping = false;
      source.disconnect();
      gain.disconnect();
    }
  }

  private handleEnded(source: AudioBufferSourceNode, gain: GainNode): void {
    source.disconnect();
    gain.disconnect();
    if (this.source === source) {
      this.source = undefined;
      this.gain = undefined;
      this.stopping = false;
    }
    this.ensurePlaying();
  }

  private warnOnce(message: string, error: unknown): void {
    if (this.warned) return;
    this.warned = true;
    this.warn(message, error);
  }
}
