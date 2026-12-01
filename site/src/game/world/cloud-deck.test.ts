import { describe, expect, test } from "bun:test";
import {
  CLOUD_BLOBS,
  CLOUD_DECK_BOTTOM_SCALE,
  CLOUD_DECK_TOP_SCALE,
  CLOUD_WASH_MAX,
  cloudCoverAt,
  cloudDeckAlpha,
  cloudPassWash,
  WATCHED_CLEARING_DEG,
} from "./cloud-deck";
import { LOW_ORBIT_SCALE } from "./descent";

describe("cloudPassWash — the mask", () => {
  test("zero at every resting state: low orbit above the deck, the ground under it", () => {
    expect(cloudPassWash(LOW_ORBIT_SCALE)).toBe(0);
    expect(cloudPassWash(1)).toBe(0);
    expect(cloudPassWash(CLOUD_DECK_BOTTOM_SCALE)).toBe(0);
    expect(cloudPassWash(18)).toBe(0); // the door framing
    expect(cloudPassWash(24)).toBe(0);
  });

  test("near-full at the band's heart — the handoff happens inside the fog", () => {
    const mid = Math.sqrt(CLOUD_DECK_TOP_SCALE * CLOUD_DECK_BOTTOM_SCALE); // octave midpoint
    expect(cloudPassWash(mid)).toBeGreaterThan(CLOUD_WASH_MAX * 0.95);
    expect(cloudPassWash(mid)).toBeLessThanOrEqual(CLOUD_WASH_MAX);
  });

  test("monotonic in, monotonic out — no flicker across the pass", () => {
    let prev = 0;
    for (let s = CLOUD_DECK_TOP_SCALE; s <= 11.5; s += 0.1) {
      const w = cloudPassWash(s);
      expect(w).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = w;
    }
    prev = CLOUD_WASH_MAX;
    for (let s = 11.55; s <= CLOUD_DECK_BOTTOM_SCALE; s += 0.1) {
      const w = cloudPassWash(s);
      expect(w).toBeLessThanOrEqual(prev + 1e-9);
      prev = w;
    }
  });
});

describe("cloudDeckAlpha — the deck layer by altitude", () => {
  test("absent in the system view and under the deck; present at orbit and altitude", () => {
    expect(cloudDeckAlpha(0.3)).toBe(0);
    expect(cloudDeckAlpha(14)).toBe(0);
    expect(cloudDeckAlpha(20)).toBe(0);
    expect(cloudDeckAlpha(1)).toBeGreaterThan(0.4);
    expect(cloudDeckAlpha(3)).toBeGreaterThan(0.75);
    expect(cloudDeckAlpha(9)).toBeGreaterThan(0.9);
  });
});

describe("cloudCoverAt — the fog-of-war law", () => {
  test("the field is real: some of the world stands under real cover", () => {
    let maxCover = 0;
    for (const b of CLOUD_BLOBS) {
      maxCover = Math.max(maxCover, cloudCoverAt(b.lat, b.lon, []));
    }
    expect(maxCover).toBeGreaterThan(0.3);
    expect(CLOUD_BLOBS.length).toBeGreaterThan(100);
  });

  test("watched ground reads clear — at the watched point, cover is zero", () => {
    const b = CLOUD_BLOBS[0];
    const watched = [{ lat: b.lat, lon: b.lon, rDeg: WATCHED_CLEARING_DEG }];
    expect(cloudCoverAt(b.lat, b.lon, watched)).toBe(0);
    // And the parting feathers: halfway to the rim, cover is cut, not whole.
    const rim = { lat: b.lat + WATCHED_CLEARING_DEG / 2, lon: b.lon, rDeg: WATCHED_CLEARING_DEG };
    const bare = cloudCoverAt(rim.lat, rim.lon, []);
    const parted = cloudCoverAt(rim.lat, rim.lon, [rim]);
    expect(parted).toBeLessThanOrEqual(bare);
  });

  test("cover is a probability: always inside 0..1", () => {
    for (let lat = -80; lat <= 80; lat += 20) {
      for (let lon = -180; lon < 180; lon += 20) {
        const c = cloudCoverAt(lat, lon, []);
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(1);
      }
    }
  });
});
