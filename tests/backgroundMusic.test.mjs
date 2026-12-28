import { setTimeout } from "node:timers";
import assert from "node:assert/strict";
import test from "node:test";
import { BackgroundMusic } from "../src/audio/backgroundMusic.ts";
import { applyAudioVolume } from "../src/audio/audioVolume.ts";

class MockAudioParam {
  value = 1;
  events = [];

  cancelScheduledValues(time) {
    this.events.push(["cancel", time]);
  }

  setValueAtTime(value, time) {
    this.value = value;
    this.events.push(["set", value, time]);
  }

  linearRampToValueAtTime(value, time) {
    this.events.push(["ramp", value, time]);
  }
}

class MockSource {
  buffer;
  loop = false;
  onended;
  starts = [];
  stops = [];

  connect(gain) {
    this.connectedGain = gain.gain.value;
  }
  disconnect() {}
  start(...args) {
    this.starts.push(args);
  }
  stop(time) {
    this.stops.push(time);
  }
  finish() {
    this.onended?.();
  }
}

class MockAudioContext {
  currentTime = 0;
  state = "suspended";
  destination = {};
  sources = [];
  gains = [];
  resumeCount = 0;
  blockResume = false;

  createBufferSource() {
    const source = new MockSource();
    this.sources.push(source);
    return source;
  }

  createGain() {
    const gain = { gain: new MockAudioParam(), connect() {}, disconnect() {} };
    this.gains.push(gain);
    return gain;
  }

  decodeAudioData() {
    return Promise.resolve({ duration: 12 });
  }

  resume() {
    this.resumeCount += 1;
    if (this.blockResume) return Promise.reject(new Error("Autoplay is not permitted yet."));
    this.state = "running";
    return Promise.resolve();
  }
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

test("music starts once, loops, fades around pause/resume, and retains its offset", async () => {
  const context = new MockAudioContext();
  let fetchCount = 0;
  const music = new BackgroundMusic(
    () => context,
    "/assets/audio/test-theme.ogg",
    async () => {
      fetchCount += 1;
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) };
    },
    () => assert.fail("A valid test asset must not produce a warning.")
  );

  music.play();
  music.play();
  await nextTask();
  assert.equal(fetchCount, 1);
  assert.equal(context.sources.length, 1);
  assert.equal(context.resumeCount, 1);
  assert.equal(context.sources[0].loop, true);
  assert.deepEqual(context.sources[0].starts, [[0, 0]]);
  assert.equal(context.sources[0].connectedGain, 0);
  assert.deepEqual(context.gains[0].gain.events, [
    ["set", 0, 0],
    ["ramp", 0.08, 1.25]
  ]);

  context.currentTime = 2;
  music.pause();
  assert.equal(context.sources[0].stops.length, 1);
  assert.ok(context.gains[0].gain.events.some(([type, value]) => type === "ramp" && value === 0));
  music.resume();
  assert.equal(context.sources.length, 1);
  context.sources[0].finish();
  await nextTask();
  assert.equal(context.sources.length, 2);
  assert.deepEqual(context.sources[1].starts, [[2, 2]]);
  assert.equal(context.sources[1].connectedGain, 0);
  assert.deepEqual(context.gains[1].gain.events, [
    ["set", 0, 2],
    ["ramp", 0.08, 3.25]
  ]);
  music.stop();
  context.sources[1].finish();
  await nextTask();
  assert.equal(context.sources.length, 2);
});

test("muting prevents playback and missing music assets warn without crashing", async () => {
  const context = new MockAudioContext();
  const warnings = [];
  const music = new BackgroundMusic(
    () => context,
    "/assets/audio/missing-theme.ogg",
    async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }),
    (message) => warnings.push(message)
  );

  music.setMuted(true);
  music.play();
  await nextTask();
  assert.equal(context.sources.length, 0);
  assert.equal(warnings.length, 0);

  music.setMuted(false);
  await nextTask();
  assert.equal(context.sources.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /missing-theme\.ogg/);

  music.play();
  await nextTask();
  assert.equal(warnings.length, 1);
});

test("music volume updates immediately and mute preserves the selected volume", async () => {
  const context = new MockAudioContext();
  const music = new BackgroundMusic(
    () => context,
    "/assets/audio/test-theme.ogg",
    async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) }),
    () => assert.fail("A valid test asset must not produce a warning.")
  );
  music.play();
  await nextTask();
  music.setVolume(0.8);
  assert.ok(
    context.gains[0].gain.events.some(([type, value]) => type === "ramp" && Math.abs(value - 0.128) < 1e-12)
  );

  music.setMuted(true);
  music.setVolume(0.35);
  assert.equal(music.getVolume(), 0.35);
  context.sources[0].finish();
  music.setMuted(false);
  await nextTask();
  assert.equal(context.sources.length, 2);
  assert.ok(
    context.gains[1].gain.events.some(([type, value]) => type === "ramp" && Math.abs(value - 0.056) < 1e-12)
  );
});

test("the shared gain control supports independent live SFX volume and mute", () => {
  const context = new MockAudioContext();
  const musicGain = { gain: new MockAudioParam() };
  const sfxGain = { gain: new MockAudioParam() };

  applyAudioVolume(musicGain, context, 0.7, 0.16);
  applyAudioVolume(sfxGain, context, 0.3);
  assert.ok(Math.abs(musicGain.gain.events.at(-1)[1] - 0.112) < 1e-12);
  assert.ok(Math.abs(sfxGain.gain.events.at(-1)[1] - 0.3) < 1e-12);

  applyAudioVolume(sfxGain, context, 0);
  assert.equal(sfxGain.gain.events.at(-1)[1], 0);
  assert.ok(Math.abs(musicGain.gain.events.at(-1)[1] - 0.112) < 1e-12);
});

test("initial title playback retries after autoplay is blocked and does not duplicate", async () => {
  const context = new MockAudioContext();
  context.blockResume = true;
  const music = new BackgroundMusic(
    () => context,
    "/assets/audio/test-theme.ogg",
    async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) }),
    () => assert.fail("A browser autoplay denial should not be treated as an asset failure.")
  );

  music.setVolume(0.4);
  music.play();
  await nextTask();
  assert.equal(context.sources.length, 0);

  context.blockResume = false;
  music.resume();
  music.play();
  await nextTask();
  assert.equal(context.sources.length, 1);
  assert.equal(context.sources[0].loop, true);
  assert.ok(context.gains[0].gain.events.some(([type, value]) => type === "ramp" && value === 0.064));
});
