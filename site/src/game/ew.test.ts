// EW — jamming + the sweep (Part D): the jam bends exactly three
// numbers on a presence reading and nothing else; the sweep firms
// standing tracks and conjures none.

import { describe, expect, test } from "bun:test";
import { JAM_DURATION_MS, applyJamToReading, jamActiveAt, placeJam, type JamRecord } from "./ew";
import { logisticsBendsOf } from "./logistics-skills";
import { createHeroPresence, type HeroPresenceReading } from "./ground/ground-hero-presence";

const NOW = 500_000;
const neutral = logisticsBendsOf(null, null);
const reading = (over: Partial<HeroPresenceReading> = {}): HeroPresenceReading => ({
  id: "hero-x",
  bearingDeg: 90,
  distM: 300,
  firmness: 0.8,
  halfWidthDeg: 18,
  distSpread: 0.18,
  ...over,
});

describe("the jam — a state on a hero, judged by its clock", () => {
  test("laying, living, expiring; a fresh jam refreshes the same hero's mark", () => {
    const book: JamRecord[] = [];
    const jam = placeJam(book, { heroId: "hero-x", laidByColonyId: "me", now: NOW, bends: neutral });
    expect(jam.expiresAt - jam.placedAt).toBe(JAM_DURATION_MS);
    expect(jamActiveAt(book, "hero-x", NOW + 1)).toBe(true);
    expect(jamActiveAt(book, "hero-x", NOW + JAM_DURATION_MS)).toBe(false);
    expect(jamActiveAt(book, "hero-y", NOW + 1)).toBe(false);
    placeJam(book, { heroId: "hero-x", laidByColonyId: "me", now: NOW + 5000, bends: neutral });
    expect(book.length).toBe(1);
    expect(book[0].placedAt).toBe(NOW + 5000);
  });

  test("the officer's jam bend stretches the mark's life", () => {
    const bends = logisticsBendsOf({ logisticsSkills: { off: { xp: 2450 } } }, "off"); // L7 → jam ×1.3
    const book: JamRecord[] = [];
    const jam = placeJam(book, { heroId: "hero-x", laidByColonyId: "me", now: NOW, bends });
    expect(jam.expiresAt - jam.placedAt).toBeCloseTo(JAM_DURATION_MS * 1.3, 6);
  });
});

describe("the read transform — exactly three numbers bend", () => {
  test("firmness halves; sector and band double toward the vaguest caps; position never moves", () => {
    const r = applyJamToReading(reading(), true);
    expect(r.firmness).toBeCloseTo(0.4, 10);
    expect(r.halfWidthDeg).toBe(36);
    expect(r.distSpread).toBeCloseTo(0.36, 10);
    expect(r.bearingDeg).toBe(90);
    expect(r.distM).toBe(300);
    const vague = applyJamToReading(reading({ firmness: 0.1, halfWidthDeg: 50, distSpread: 0.5 }), true);
    expect(vague.halfWidthDeg).toBe(58); // capped at the tracker's vaguest
    expect(vague.distSpread).toBe(0.6);
  });

  test("an unjammed reading passes through untouched — by identity", () => {
    const r = reading();
    expect(applyJamToReading(r, false)).toBe(r);
  });
});

describe("the sweep — firms what stands, conjures nothing", () => {
  test("a swept track firms and holds its unseen clock; unborn tracks stay unborn", () => {
    const obs = [{ id: "h1", bearingDeg: 45, distM: 200, speedMps: 0, fired: false }];
    const plain = createHeroPresence();
    const swept = createHeroPresence();
    plain.tick(0.25, obs);
    swept.tick(0.25, obs);
    swept.sweep(0.35);
    const a = plain.tick(0.25, obs)[0];
    const b = swept.tick(0.25, obs)[0];
    // Identical ticks; the sweep is the only difference — and it is exactly 0.35.
    expect(b.firmness - a.firmness).toBeCloseTo(0.35, 6);
    // A hero never observed is not conjured by the pulse.
    const empty = createHeroPresence();
    empty.sweep(0.35);
    expect(empty.tick(0.25, [])).toEqual([]);
  });
});
