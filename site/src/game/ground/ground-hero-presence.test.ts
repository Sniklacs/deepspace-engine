// ground-hero-presence.test.ts — PRESENCE, NOT PRECISION, pinned
// (owner, Nov 8 2026): an enemy hero warns as a sector and a band,
// never a point; his own movement and fire firm the warning; a
// still, quiet hero melts back to vague and then off the glass.
import { describe, expect, test } from "bun:test";
import { createHeroPresence, PRESENCE_DROP_S, type HeroPresenceObservation } from "./ground-hero-presence";

function obs(partial: Partial<HeroPresenceObservation> = {}): HeroPresenceObservation {
  return { id: "foe-hero", bearingDeg: 90, distM: 120, speedMps: 0, fired: false, ...partial };
}

describe("PRESENCE, NOT PRECISION (owner, Nov 8 2026)", () => {
  test("a first sighting is a WARNING, not a position: vague sector, wide band, and no point exists in the reading", () => {
    const t = createHeroPresence();
    const r = t.tick(0.25, [obs()]);
    expect(r.length).toBe(1);
    expect(r[0].firmness).toBeCloseTo(0.3, 6);
    expect(r[0].halfWidthDeg).toBeGreaterThan(40); // ~43° — a sector, not a bearing
    expect(r[0].distSpread).toBeGreaterThan(0.4); // ±44% — a band, not a range
    // the type carries no position: no x, no z, no plotted point
    expect(Object.keys(r[0]).sort()).toEqual(["bearingDeg", "distM", "distSpread", "firmness", "halfWidthDeg", "id"]);
  });

  test("REVEAL BY ACTION — firing is a shout: one shot firms the warning hard", () => {
    const t = createHeroPresence();
    t.tick(0.25, [obs()]);
    const r = t.tick(0.25, [obs({ fired: true })]);
    expect(r[0].firmness >= 0.65).toBe(true);
    expect(r[0].halfWidthDeg).toBeLessThan(58 - 50 * 0.65 + 0.01);
  });

  test("REVEAL BY ACTION — fast movement firms steadily; a creep barely firms", () => {
    const fast = createHeroPresence();
    fast.tick(0.25, [obs()]);
    let r = fast.tick(1, [obs({ speedMps: 9 })]);
    r = fast.tick(1, [obs({ speedMps: 9 })]);
    expect(r[0].firmness >= 0.85).toBe(true);

    const slow = createHeroPresence();
    slow.tick(0.25, [obs()]);
    r = slow.tick(1, [obs({ speedMps: 2 })]);
    r = slow.tick(1, [obs({ speedMps: 2 })]);
    expect(r[0].firmness).toBeLessThan(0.5);
  });

  test("a still, quiet hero DECAYS back to vague — stealth is silence and stillness", () => {
    const t = createHeroPresence();
    t.tick(0.25, [obs()]);
    t.tick(0.25, [obs({ fired: true })]); // revealed: firm
    let r = t.tick(1, [obs()]);
    const firmAfterShot = r[0].firmness;
    r = t.tick(3, [obs()]);
    expect(r[0].firmness).toBeLessThan(firmAfterShot);
    expect(r[0].halfWidthDeg).toBeGreaterThan(58 - 50 * firmAfterShot);
  });

  test("an unseen hero melts off the glass — the warning does not haunt", () => {
    const t = createHeroPresence();
    t.tick(0.25, [obs()]);
    const r = t.tick(PRESENCE_DROP_S + 1, []);
    expect(r).toEqual([]);
  });

  test("his sector tracks toward the truth as he firms — vague wanders, firm follows", () => {
    const t = createHeroPresence();
    t.tick(0.25, [obs({ bearingDeg: 0 })]);
    // still vague: a swing of bearing only partly moves the sector
    const vague = t.tick(0.25, [obs({ bearingDeg: 60 })]);
    expect(vague[0].bearingDeg).toBeLessThan(45);
    // revealed by fire: the sector snaps close to his true bearing
    const firm = t.tick(0.25, [obs({ bearingDeg: 60, fired: true })]);
    expect(firm[0].bearingDeg).toBeGreaterThan(vague[0].bearingDeg);
  });
});
