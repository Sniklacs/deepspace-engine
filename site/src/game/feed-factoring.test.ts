// feed-factoring.test.ts — the owner's feed factoring (Hans, Oct 27 2026):
// per-shot feed follows per-shot DAMAGE (feed = round(damage × 3/4),
// floor 1 for damage-dealing kinds); true appetite is feed × cadence;
// a site fight's feed derives from the same per-shot grain (one ruler).
// EFFECT AMENDMENT (same morning, ~04:31 EDT): the five PREP guns —
// EMP, Graviton, Aegis, Flak, Longeye — can't kill by design ("they
// can't kill you, but they sure can prep you up for a chain gun"), so
// feed prices their EFFECT on the same scale: TURRET_SHOT_EFFECT,
// read from each kind's real resolution in war/beachheads.ts.
// These tests pin the tables to their sources — the combat specs and
// the effect resolutions — so a future damage, effect or cycle
// retune fails loudly here instead of silently repricing the guns.
import { describe, expect, test } from "bun:test";
import {
  BATTLE_EXCHANGE_TICK_S,
  EXPECTED_SHOTS_PER_SITE_FIGHT,
  TURRET_CADENCE_PER_SEC,
  TURRET_FEED_PER_SHOT,
  TURRET_SHOT_DAMAGE,
  TURRET_SHOT_EFFECT,
  feedForDamage,
  turretAppetitePerMinute,
  turretFeedPerFight,
  turretFeedPerShot,
  turretShotMagnitude,
  turretShotsPerMinute,
} from "./supply-runs";
import { BEACHHEAD_CONFIG, GRAVITON_TEAR_FRAC, TURRETS, TURRET_KINDS } from "./war/beachheads";
import { siegeFalloff } from "./war/battle-scene-model";
import { EXCHANGE_TICK_S } from "./ground/ground-fight";

const DAMAGE_KINDS = TURRET_KINDS.filter((k) => TURRETS[k].power > 0);
const ZERO_DAMAGE_KINDS = TURRET_KINDS.filter((k) => TURRETS[k].power <= 0);
const PREP_KINDS = ["emp-turret", "graviton-turret", "aegis-interceptor", "flak-turret", "longeye-post"];
const SERVICE_KINDS = ["supply-turret", "targeting-array", "radar-tower", "small-radar"];

describe("feed factoring — damage basis", () => {
  test("every kind's damage cites the combat spec's power, all 14 covered", () => {
    expect(Object.keys(TURRET_SHOT_DAMAGE).sort()).toEqual([...TURRET_KINDS].sort());
    for (const k of TURRET_KINDS) {
      expect(TURRET_SHOT_DAMAGE[k]).toBe(TURRETS[k].power);
    }
  });

  test("the roster splits as the book says: six guns deal damage, nine deal none", () => {
    expect([...DAMAGE_KINDS].sort()).toEqual(
      ["chaingun", "plasma-lance", "rocket-turret", "thunder-turret", "trebuchet", "beam-turret"].sort(),
    );
    expect([...ZERO_DAMAGE_KINDS].sort()).toEqual(
      [
        "aegis-interceptor",
        "emp-turret",
        "flak-turret",
        "graviton-turret",
        "longeye-post",
        "radar-tower",
        "small-radar",
        "supply-turret",
        "targeting-array",
      ].sort(),
    );
  });
});

describe("effect pricing — the prep guns (owner amendment, Oct 27 2026)", () => {
  test("exactly the five prep kinds carry a priced effect — no more, no fewer", () => {
    expect(Object.keys(TURRET_SHOT_EFFECT).sort()).toEqual([...PREP_KINDS].sort());
    for (const k of TURRET_KINDS) {
      if (!PREP_KINDS.includes(k)) expect(TURRET_SHOT_EFFECT[k] ?? 0).toBe(0);
    }
  });

  test("EMP: priced on its SLOW — the energy cut on the canonical shielded strike", () => {
    // resolveEmpField: energyCut = empEnergySlowFrac × the strike's
    // energy-cycling power; the canonical strike's warden arm is 6.
    expect(TURRET_SHOT_EFFECT["emp-turret"]).toBe(
      BEACHHEAD_CONFIG.empEnergySlowFrac * 6,
    );
    expect(TURRET_SHOT_EFFECT["emp-turret"]).toBe(3);
  });

  test("Graviton: priced on the tear — the soak the torn pool denies", () => {
    // §2.12: pool × tear never stands; over the shield's recharge
    // cycles that is soak denied. Pool on the canonical strike: 3.
    expect(TURRET_SHOT_EFFECT["graviton-turret"]).toBe(
      GRAVITON_TEAR_FRAC * (6 * BEACHHEAD_CONFIG.wardenShieldPerTroop) * BEACHHEAD_CONFIG.shieldRechargeCycles,
    );
    expect(TURRET_SHOT_EFFECT["graviton-turret"]).toBe(3);
  });

  test("Aegis: priced on shells destroyed per answered volley, under the governor cap", () => {
    // resolveAegis: min(siege × interceptFrac, governorCap); the
    // canonical siege arm is 4 thunder troops × weight 2 = 8.
    expect(TURRET_SHOT_EFFECT["aegis-interceptor"]).toBe(
      Math.min(8 * BEACHHEAD_CONFIG.aegisInterceptFrac, BEACHHEAD_CONFIG.aegisGovernorCap),
    );
    expect(TURRET_SHOT_EFFECT["aegis-interceptor"]).toBe(4);
  });

  test("Flak: the prevention pencil — one cycle answers one beat of falling power", () => {
    // §2.5 seam: air is unpriced in the judge. The pencil prices one
    // 1 s cycle at the heaviest single dropped body — power 2.
    expect(TURRET_SHOT_EFFECT["flak-turret"]).toBe(2);
  });

  test("Longeye: the paint pencil — effective power added to one painted Thunder volley", () => {
    // siegePainted: siege lands at 2 m (falloff 1) instead of blind
    // at the bastion threshold (half-width 9.5 m). The paint's worth
    // is the falloff it buys back on the spotter rule's own gun.
    const blind = siegeFalloff(BEACHHEAD_CONFIG.bunkerWidthMBySize.bastion / 2);
    expect(blind).toBeCloseTo(0.52, 6);
    expect(TURRET_SHOT_EFFECT["longeye-post"]).toBe(TURRETS["thunder-turret"].power * (1 - blind));
    expect(TURRET_SHOT_EFFECT["longeye-post"]).toBeCloseTo(4.8, 6);
  });

  test("a kind's magnitude is its damage when it deals any, else its effect", () => {
    for (const k of TURRET_KINDS) {
      const expected = TURRET_SHOT_DAMAGE[k] > 0 ? TURRET_SHOT_DAMAGE[k] : (TURRET_SHOT_EFFECT[k] ?? 0);
      expect(turretShotMagnitude(k)).toBe(expected);
    }
  });

  test("no prep kind out-eats the Trebuchet per cycle — the prep serves the kill", () => {
    for (const k of PREP_KINDS) {
      expect(TURRET_FEED_PER_SHOT[k] < TURRET_FEED_PER_SHOT["trebuchet"]).toBe(true);
    }
  });
});

describe("feed factoring — the per-shot table follows magnitude", () => {
  test("feed = round(magnitude × 3/4), floored at 1 for kinds with a real magnitude", () => {
    expect(Object.keys(TURRET_FEED_PER_SHOT).sort()).toEqual([...TURRET_KINDS].sort());
    for (const k of TURRET_KINDS) {
      expect(TURRET_FEED_PER_SHOT[k]).toBe(feedForDamage(turretShotMagnitude(k)));
      expect(turretFeedPerShot(k)).toBe(TURRET_FEED_PER_SHOT[k]);
    }
  });

  test("the factoring rule itself: 0 magnitude eats 0, any magnitude eats at least 1", () => {
    expect(feedForDamage(0)).toBe(0);
    expect(feedForDamage(-5)).toBe(0);
    expect(feedForDamage(1)).toBe(1);
    expect(feedForDamage(2)).toBe(2); // round(1.5) = 2
    expect(feedForDamage(12)).toBe(9); // the Trebuchet's own shot
  });

  test("the prep guns eat their effect prices — never 0", () => {
    expect(TURRET_FEED_PER_SHOT["emp-turret"]).toBe(2);
    expect(TURRET_FEED_PER_SHOT["graviton-turret"]).toBe(2);
    expect(TURRET_FEED_PER_SHOT["aegis-interceptor"]).toBe(3);
    expect(TURRET_FEED_PER_SHOT["flak-turret"]).toBe(2);
    expect(TURRET_FEED_PER_SHOT["longeye-post"]).toBe(4);
    for (const k of PREP_KINDS) {
      expect(TURRET_FEED_PER_SHOT[k]).toBeGreaterThan(0);
    }
  });

  test("only the service kinds eat 0 per shot — supply, array, radars", () => {
    for (const k of SERVICE_KINDS) {
      expect(TURRET_FEED_PER_SHOT[k]).toBe(0);
    }
    for (const k of TURRET_KINDS) {
      if (!SERVICE_KINDS.includes(k)) expect(TURRET_FEED_PER_SHOT[k]).toBeGreaterThan(0);
    }
  });

  test("feed follows magnitude order: out-magnituding never eats less (ties allowed)", () => {
    for (const a of TURRET_KINDS) {
      for (const b of TURRET_KINDS) {
        if (turretShotMagnitude(a) > turretShotMagnitude(b)) {
          expect(TURRET_FEED_PER_SHOT[a] >= TURRET_FEED_PER_SHOT[b]).toBe(true);
        }
      }
    }
    // The five guns separate cleanly, weakest to heaviest:
    expect(TURRET_FEED_PER_SHOT["chaingun"]).toBe(5);
    expect(TURRET_FEED_PER_SHOT["rocket-turret"]).toBe(6);
    expect(TURRET_FEED_PER_SHOT["plasma-lance"]).toBe(7);
    expect(TURRET_FEED_PER_SHOT["thunder-turret"]).toBe(8);
    expect(TURRET_FEED_PER_SHOT["trebuchet"]).toBe(9);
    // The Beam Turret (Nov 23 2026) prices by the same rule off its
    // own magnitude: power 9 → round(9 × 3/4) = 7, the Lance's tier.
    expect(TURRET_FEED_PER_SHOT["beam-turret"]).toBe(7);
  });

  test("economy: the amended table sums to 55 with the Beam Turret in; the five prep guns carry 13, as the draft did", () => {
    const total = TURRET_KINDS.reduce((n, k) => n + TURRET_FEED_PER_SHOT[k], 0);
    // 48 for the thirteen + the Beam Turret's 7 (Nov 23 2026).
    expect(total).toBe(55);
    const prep = PREP_KINDS.reduce((n, k) => n + TURRET_FEED_PER_SHOT[k], 0);
    expect(prep).toBe(13); // the coordinator draft's five-kind subtotal, redistributed by effect
  });
});

describe("feed factoring — cadence and true appetite", () => {
  test("the cited exchange tick matches the ground fight's own constant", () => {
    expect(BATTLE_EXCHANGE_TICK_S).toBe(EXCHANGE_TICK_S);
  });

  test("cycled kinds price cadence off TurretSpec.cycleS; the Chaingun prices off the tick", () => {
    expect(Object.keys(TURRET_CADENCE_PER_SEC).sort()).toEqual([...TURRET_KINDS].sort());
    for (const k of TURRET_KINDS) {
      if (TURRETS[k].cycleS > 0) {
        expect(TURRET_CADENCE_PER_SEC[k]).toBe(1 / TURRETS[k].cycleS);
      } else if (k === "chaingun") {
        expect(TURRET_CADENCE_PER_SEC[k]).toBe(1 / EXCHANGE_TICK_S);
      } else {
        expect(TURRET_CADENCE_PER_SEC[k]).toBe(0);
      }
    }
  });

  test("appetite per minute == per-shot feed × cadence × 60, for every kind", () => {
    for (const k of TURRET_KINDS) {
      const expected = turretFeedPerShot(k) * TURRET_CADENCE_PER_SEC[k] * 60;
      expect(Math.abs(turretAppetitePerMinute(k) - expected) < 1e-9).toBe(true);
      expect(Math.abs(turretShotsPerMinute(k) - TURRET_CADENCE_PER_SEC[k] * 60) < 1e-9).toBe(true);
    }
  });

  test("the Chaingun lesson, pinned: the 'cheap' gun is the firehose", () => {
    expect(turretAppetitePerMinute("plasma-lance")).toBe(105); // 7/shot × 15/min
    // Cycles re-struck to the owner's struck rates (Nov 2 2026):
    // Thunder Turret every 52 s, Thresher every 45 s, Trebuchet 60 s.
    expect(Math.abs(turretAppetitePerMinute("thunder-turret") - (8 * 60) / 52) < 1e-9).toBe(true); // 8/shot × 60/52 per min
    expect(Math.abs(turretAppetitePerMinute("rocket-turret") - (6 * 60) / 45) < 1e-9).toBe(true); // 6/shot × 60/45 per min
    expect(turretAppetitePerMinute("trebuchet")).toBe(9); // 9/shot × 1/min
    // Sustained, the Chaingun out-eats the Lance ten times over.
    expect(turretAppetitePerMinute("chaingun") > 10 * turretAppetitePerMinute("plasma-lance")).toBe(true);
  });

  test("the Flak is the second firehose; the field kinds carry no per-minute appetite", () => {
    expect(turretAppetitePerMinute("flak-turret")).toBe(120); // 2/shot × 60 cycles/min — a volume sky gun
    expect(turretAppetitePerMinute("flak-turret") > turretAppetitePerMinute("plasma-lance")).toBe(true);
    expect(turretAppetitePerMinute("flak-turret") < turretAppetitePerMinute("chaingun")).toBe(true);
    // cycleS 0: a continuous field fires no shots — its appetite is
    // its per-activation charge (the per-fight grain, below).
    for (const k of ["emp-turret", "graviton-turret", "aegis-interceptor", "longeye-post", ...SERVICE_KINDS]) {
      expect(turretAppetitePerMinute(k)).toBe(0);
    }
  });
});

describe("feed factoring — one grain: the site-fight deriver", () => {
  test("expected shots: weapons 1 volley, prep kinds 1 cycle, service kinds 0", () => {
    expect(Object.keys(EXPECTED_SHOTS_PER_SITE_FIGHT).sort()).toEqual([...TURRET_KINDS].sort());
    for (const k of TURRET_KINDS) {
      const expected = TURRETS[k].weapon || PREP_KINDS.includes(k) ? 1 : 0;
      expect(EXPECTED_SHOTS_PER_SITE_FIGHT[k]).toBe(expected);
    }
  });

  test("feedPerFight = round(feedPerShot × expectedShots), for every kind", () => {
    for (const k of TURRET_KINDS) {
      expect(turretFeedPerFight(k)).toBe(
        Math.round(turretFeedPerShot(k) * EXPECTED_SHOTS_PER_SITE_FIGHT[k]),
      );
    }
  });

  test("the section battery's charges: the guns, the prep guns, silence for service", () => {
    expect(turretFeedPerFight("chaingun")).toBe(5);
    expect(turretFeedPerFight("plasma-lance")).toBe(7);
    expect(turretFeedPerFight("thunder-turret")).toBe(8);
    expect(turretFeedPerFight("rocket-turret")).toBe(6);
    expect(turretFeedPerFight("trebuchet")).toBe(9);
    // A section battery eats for its prep guns too (owner amendment):
    expect(turretFeedPerFight("emp-turret")).toBe(2);
    expect(turretFeedPerFight("graviton-turret")).toBe(2);
    expect(turretFeedPerFight("aegis-interceptor")).toBe(3);
    expect(turretFeedPerFight("flak-turret")).toBe(2);
    expect(turretFeedPerFight("longeye-post")).toBe(4);
    for (const k of SERVICE_KINDS) {
      expect(turretFeedPerFight(k)).toBe(0);
    }
  });
});
