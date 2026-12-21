export function applyAudioVolume(
  gain: Pick<GainNode, "gain">,
  context: Pick<AudioContext, "currentTime">,
  volume: number,
  peakGain = 1,
  rampSeconds = 0.05
): void {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(peakGain * clamped, now + rampSeconds);
}
