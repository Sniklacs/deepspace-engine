// capture.test.ts — the local capture + meter lane, driven with
// fakes end to end (no real microphone in the harness):
//   · RMS maths on known sample sets;
//   · the proof facts follow the TRACK, not a flag — a track that
//     ends or mutes drops trackLive the moment it happens;
//   · real input stamps lastInputAt; silence never does.
import { describe, expect, test } from "bun:test";
import { createMicCapture, rmsOf, type CaptureStreamLike, type CaptureTrackLike } from "./capture";

describe("rmsOf", () => {
  test("silence is zero, a half-scale sine reads ~0.35", () => {
    expect(rmsOf(new Float32Array(64))).toBe(0);
    const sine = new Float32Array(512);
    for (let i = 0; i < sine.length; i++) sine[i] = 0.5 * Math.sin((i / 16) * Math.PI * 2);
    expect(rmsOf(sine)).toBeGreaterThan(0.33);
    expect(rmsOf(sine)).toBeLessThan(0.38);
    expect(rmsOf([])).toBe(0);
  });
});

function fakeTrack(): CaptureTrackLike & { stopped: boolean } {
  return {
    readyState: "live",
    muted: false,
    stopped: false,
    stop() {
      this.stopped = true;
      this.readyState = "ended";
    },
  };
}

describe("the capture proof lane", () => {
  test("start → speak → facts prove; track death drops the proof", async () => {
    let now = 1_000_000;
    const track = fakeTrack();
    const stream: CaptureStreamLike = { getAudioTracks: () => [track] };
    let fill = 0; // the analyser's current amplitude
    const capture = createMicCapture({
      getUserMedia: async () => stream,
      makeAnalyser: () => ({
        fftSize: 128,
        getFloatTimeDomainData: (arr: Float32Array) => arr.fill(fill),
      }),
      permission: async () => "granted",
      now: () => now,
    });

    expect(capture.running()).toBe(false);
    expect(await capture.start()).toBe(true);
    expect(capture.running()).toBe(true);

    // Silence: the meter runs, the proof's third leg never stamps.
    fill = 0;
    capture.level();
    let facts = capture.facts();
    expect(facts.trackLive).toBe(true);
    expect(facts.lastInputAt).toBeNull();

    // Real input (constant 0.3 = RMS 0.3, well over the floor).
    fill = 0.3;
    capture.level();
    facts = capture.facts();
    expect(facts.lastInputAt).toBe(now);

    // The track dies (headset pulled): the proof must fall with it.
    track.readyState = "ended";
    facts = capture.facts();
    expect(facts.trackLive).toBe(false);

    // Stop releases the device.
    capture.stop();
    expect(track.stopped).toBe(true);
    expect(capture.running()).toBe(false);
    expect(capture.facts().trackLive).toBe(false);
  });

  test("a refused ask starts nothing and says so by its facts", async () => {
    const capture = createMicCapture({
      getUserMedia: async () => {
        throw new Error("denied");
      },
      permission: async () => "denied",
      now: () => 5_000,
    });
    expect(await capture.start()).toBe(false);
    expect(capture.running()).toBe(false);
    const facts = capture.facts();
    expect(facts.trackLive).toBe(false);
    expect(facts.lastInputAt).toBeNull();
  });

  test("no getUserMedia seam = no capture, honestly", async () => {
    const capture = createMicCapture({ getUserMedia: null, permission: async () => "unknown" });
    expect(await capture.start()).toBe(false);
  });
});
