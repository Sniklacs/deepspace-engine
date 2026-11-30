// CREW LINES — gunner + logistics (owner, Nov 9 2026): the split
// pays only a manned crew; the logistics bends are level first,
// aptitude on top, and an empty seat reads plain.

import { describe, expect, test } from "bun:test";
import { applyBuggyGunnerKillShare, applyGunnerKillShare, awardGunnerXp, gunnerLevelOf, GUNNER_KILL_SHARE_CAP, type GunnerSkillHolder } from "./gunner-skills";
import { awardLogisticsXp, logisticsBendsOf, logisticsLevelOf, type LogisticsSkillHolder } from "./logistics-skills";
import { xpForLevel } from "./leader-xp";

describe("the XP split (Part F) — doubled pool, even shares", () => {
  test("both stations manned: the gunner banks a full share (8 per kill) beside the pilot's", () => {
    const h: GunnerSkillHolder = {};
    const res = applyGunnerKillShare(h, { pilotId: "pilot-a", gunnerId: "gunner-b" }, [
      { source: "shipKill", times: 3 },
      { source: "flightMinute", times: 10 },
      { source: "touchdown", times: 1 },
    ]);
    expect(res.paid).toBe(3);
    expect(res.xp).toBe(24); // 3 kills × 8 — the doubled pool's gunner half
    expect(gunnerLevelOf(h, "gunner-b")).toBe(1); // 24 xp on the spine — paid, not yet seasoned
  });

  test("pilot alone: no doubling — the split pays nothing", () => {
    const h: GunnerSkillHolder = {};
    expect(applyGunnerKillShare(h, { pilotId: "pilot-a", gunnerId: null }, [{ source: "shipKill", times: 2 }]).paid).toBe(0);
    expect(applyGunnerKillShare(h, { pilotId: null, gunnerId: "gunner-b" }, [{ source: "shipKill", times: 2 }]).paid).toBe(0);
    expect(h.gunnerSkills).toBeUndefined();
  });

  test("one hero cannot crew two stations: same id in both seats pays nothing", () => {
    const h: GunnerSkillHolder = {};
    expect(applyGunnerKillShare(h, { pilotId: "same", gunnerId: "same" }, [{ source: "shipKill", times: 2 }]).paid).toBe(0);
  });

  test("flight minutes and touchdowns never split — kills only", () => {
    const h: GunnerSkillHolder = {};
    const res = applyGunnerKillShare(h, { pilotId: "p", gunnerId: "g" }, [
      { source: "flightMinute", times: 30 },
      { source: "touchdown", times: 5 },
    ]);
    expect(res.paid).toBe(0);
  });

  test("the gunner line climbs the shared Leader spine", () => {
    const h: GunnerSkillHolder = {};
    awardGunnerXp(h, "g", "shipKill", 25); // 200 xp — the spine's L2 threshold (the pilot line's own mark)
    expect(gunnerLevelOf(h, "g")).toBe(2);
    awardGunnerXp(h, "g", "shipKill", 1000);
    expect(gunnerLevelOf(h, "g")).toBe(10); // capped at the spine's ceiling
    expect(xpForLevel(2)).toBeGreaterThan(0);
  });
});

describe("the buggy gunner's share (owner, Nov 26 2026) — the ship's law, one deck down", () => {
  test("both seats manned: the buggy gunner banks his share (8 per kill) off the driver's deeds", () => {
    const h: GunnerSkillHolder = {};
    const res = applyBuggyGunnerKillShare(h, { driverId: "driver-a", gunnerId: "gunner-b" }, [
      { source: "buggyKill", times: 3 },
      { source: "shipKill", times: 5 }, // the ship's deeds never reach the buggy's share
    ]);
    expect(res.paid).toBe(3);
    expect(res.xp).toBe(24);
    expect(gunnerLevelOf(h, "gunner-b")).toBe(1);
  });

  test("driver alone: no doubling — the share pays nothing", () => {
    const h: GunnerSkillHolder = {};
    expect(applyBuggyGunnerKillShare(h, { driverId: "driver-a", gunnerId: null }, [{ source: "buggyKill", times: 2 }]).paid).toBe(0);
    expect(applyBuggyGunnerKillShare(h, { driverId: null, gunnerId: "gunner-b" }, [{ source: "buggyKill", times: 2 }]).paid).toBe(0);
    expect(h.gunnerSkills).toBeUndefined();
  });

  test("one hero cannot hold both buggy seats: same id pays nothing", () => {
    const h: GunnerSkillHolder = {};
    expect(applyBuggyGunnerKillShare(h, { driverId: "same", gunnerId: "same" }, [{ source: "buggyKill", times: 2 }]).paid).toBe(0);
  });

  test("the share clamps to the ship's own per-call cap", () => {
    const h: GunnerSkillHolder = {};
    const res = applyBuggyGunnerKillShare(h, { driverId: "d", gunnerId: "g" }, [{ source: "buggyKill", times: GUNNER_KILL_SHARE_CAP + 50 }]);
    expect(res.paid).toBe(GUNNER_KILL_SHARE_CAP);
  });
});

describe("logistics bends — level first, aptitude on top", () => {
  test("an empty seat reads the neutral bends: every mul exactly 1", () => {
    const b = logisticsBendsOf({}, null);
    expect(b.paintDurationMul).toBe(1);
    expect(b.paintRangeMul).toBe(1);
    expect(b.jamDurationMul).toBe(1);
    expect(logisticsBendsOf(null, "anyone").paintDurationMul).toBe(1);
  });

  test("a seasoned officer's bends exceed the plain line; a gifted one exceeds a plain one at the same level", () => {
    const plain: LogisticsSkillHolder = { logisticsSkills: { off: { xp: 2450 } } }; // L7 on the spine
    const gifted: LogisticsSkillHolder = {
      logisticsSkills: { off: { xp: 2450 } },
      earnedHeroes: [{ id: "off", attributes: { power: 0, guard: 0, craft: 4, presence: 8 } }],
      leaders: [{ id: "off", specialty: "logistician", attributes: { research: 0, economy: 0, combat: 0, engineering: 0 } }],
    };
    const bp = logisticsBendsOf(plain, "off");
    const bg = logisticsBendsOf(gifted, "off");
    expect(bp.level).toBe(7);
    expect(bp.paintDurationMul).toBeCloseTo(1.3, 10); // 1 + 0.05 × 6, no aptitude
    expect(bg.aptitude).toBeGreaterThan(1);
    expect(bg.paintDurationMul).toBeGreaterThan(bp.paintDurationMul);
    expect(bg.jamDurationMul).toBeGreaterThan(bp.jamDurationMul);
  });

  test("logistics XP seasons the line off its own deeds", () => {
    const h: LogisticsSkillHolder = {};
    awardLogisticsXp(h, "off", "paintPlaced", 5); // 20 xp
    expect(logisticsLevelOf(h, "off")).toBe(1);
    awardLogisticsXp(h, "off", "paintPlaced", 100);
    expect(logisticsLevelOf(h, "off")).toBeGreaterThan(1);
  });
});
