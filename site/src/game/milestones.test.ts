// milestones.test.ts — MILESTONE LADDERS (owner, Nov 6 2026).
// The proofs: a crossed rung pays exactly once through the rewards
// pipe (replays, reloads and double sweeps pay nothing twice); rung
// amounts ride the market scale and stay inside the owner's bands;
// counters read the game's own books (derived), the stamped events,
// and the visited-site set — never an estimate; a count that dips
// below a paid rung never claws back and never re-pays; the check-in
// day counters stamp at the accrual's own exactly-once point.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import {
  MILESTONE_LADDERS,
  MILESTONE_LADDER_BY_ID,
  ensureMilestones,
  milestoneCountOf,
  milestoneProgressOf,
  milestoneWallOf,
  noteMilestoneEvent,
  noteSiteVisited,
  sweepMilestones,
} from "./milestones";
import { accrueDailyCheckin } from "./rewards";
import { claimRewards } from "./rewards";
import type { GameState } from "./types";

const T0 = 1_900_000_000_000;
const DAY = 86_400_000;

function makePlayer(): GameState {
  return newGame("Ladder Tester", "draconians", T0);
}

describe("the catalogue — data the owner re-prices from one table", () => {
  test("every rung base sits inside the owner's bands (ordinary 2–200, major 200–10,000)", () => {
    for (const def of MILESTONE_LADDERS) {
      for (const rung of def.rungs) {
        expect(rung.embers).toBeGreaterThan(1);
        expect(rung.embers <= 10_000).toBe(true);
      }
    }
  });

  test("rungs climb strictly, thresholds and bases alike", () => {
    for (const def of MILESTONE_LADDERS) {
      for (let i = 1; i < def.rungs.length; i++) {
        expect(def.rungs[i].at).toBeGreaterThan(def.rungs[i - 1].at);
        expect(def.rungs[i].embers).toBeGreaterThan(def.rungs[i - 1].embers);
      }
    }
  });

  test("the owner's named families lead, with his example rungs present", () => {
    const ids = MILESTONE_LADDERS.map((l) => l.id);
    for (const id of ["relics", "turrets", "battles", "rallies", "raids", "defense", "sites", "extracted"]) {
      expect(ids.includes(id)).toBe(true);
    }
    // His examples, verbatim: 50 sites explored; 5,000 embers extracted; 20 relics.
    expect(MILESTONE_LADDER_BY_ID.sites.rungs.some((r) => r.at === 50)).toBe(true);
    expect(MILESTONE_LADDER_BY_ID.extracted.rungs.some((r) => r.at === 5000)).toBe(true);
    expect(MILESTONE_LADDER_BY_ID.relics.rungs.some((r) => r.at === 20)).toBe(true);
    // "Turret Master" — his title — crowns the turret ladder.
    const turretTop = MILESTONE_LADDER_BY_ID.turrets.rungs[MILESTONE_LADDER_BY_ID.turrets.rungs.length - 1];
    expect(turretTop.title).toBe("Turret Master");
    expect(MILESTONE_LADDERS.length).toBeGreaterThan(15);
  });
});

describe("counters — read from the game's own books", () => {
  test("derived counters read the lifetime books the Hall publishes", () => {
    const st = makePlayer();
    st.completedExpeditions = 26;
    st.totalEmbersLooted = 5200;
    st.techsResearched = ["a", "b", "c"];
    st.devotion = 420;
    st.weaponsBuilt = 7;
    st.battleReports = [{}, {}, {}] as GameState["battleReports"];
    expect(milestoneCountOf(st, "expeditions")).toBe(26);
    expect(milestoneCountOf(st, "extracted")).toBe(5200);
    expect(milestoneCountOf(st, "research")).toBe(3);
    expect(milestoneCountOf(st, "devotion")).toBe(420);
    expect(milestoneCountOf(st, "weapons")).toBe(7);
    expect(milestoneCountOf(st, "battles")).toBe(3);
  });

  test("event counters count only what noteMilestoneEvent stamped", () => {
    const st = makePlayer();
    expect(milestoneCountOf(st, "turrets")).toBe(0);
    noteMilestoneEvent(st, "turretsPlaced");
    noteMilestoneEvent(st, "turretsPlaced", 4);
    noteMilestoneEvent(st, "turretsPlaced", 0); // a non-deed stamps nothing
    expect(milestoneCountOf(st, "turrets")).toBe(5);
    expect(milestoneCountOf(st, "raids")).toBe(0);
  });

  test("visited sites count distinct zones, stamped once each", () => {
    const st = makePlayer();
    noteSiteVisited(st, "zone-a");
    noteSiteVisited(st, "zone-a");
    noteSiteVisited(st, "zone-b");
    noteSiteVisited(st, "");
    expect(milestoneCountOf(st, "sites")).toBe(2);
  });
});

describe("the sweep — exactly-once rung payment", () => {
  test("a legacy book (no milestone block) pays every crossed rung on first sweep", () => {
    const st = makePlayer();
    st.completedExpeditions = 26; // crosses rungs 1, 5, 10, 25
    const paid = sweepMilestones(st, 1, T0);
    const mine = paid.filter((p) => p.ladderId === "expeditions");
    expect(mine.map((p) => p.rung)).toEqual([1, 2, 3, 4]);
    expect(mine.reduce((a, p) => a + p.embers, 0)).toBe(15 + 35 + 60 + 110);
    expect(st.unclaimedRewards).toBe(15 + 35 + 60 + 110);
    // The paper trail names the ladder as the reason.
    expect(st.rewardLog?.every((e) => e.reason === "milestone.expeditions")).toBe(true);
    expect(ensureMilestones(st).claimed.expeditions).toBe(4);
  });

  test("a second sweep — and a third — pays nothing (reload-safe)", () => {
    const st = makePlayer();
    st.completedExpeditions = 26;
    sweepMilestones(st, 1, T0);
    const before = st.unclaimedRewards;
    expect(sweepMilestones(st, 1, T0 + 1000)).toEqual([]);
    expect(sweepMilestones(st, 2.5, T0 + 2000)).toEqual([]); // even at a new scale
    expect(st.unclaimedRewards).toBe(before);
  });

  test("crossing one more rung pays exactly that rung", () => {
    const st = makePlayer();
    st.completedExpeditions = 25;
    sweepMilestones(st, 1, T0);
    st.completedExpeditions = 50;
    const paid = sweepMilestones(st, 1, T0 + 1000).filter((p) => p.ladderId === "expeditions");
    expect(paid.map((p) => p.rung)).toEqual([5]);
    expect(paid[0].embers).toBe(200);
  });

  test("rung payments ride the scale and stay inside the floating bands", () => {
    const st = makePlayer();
    st.totalEmbersLooted = 50_000; // crosses the whole extracted ladder
    const paid = sweepMilestones(st, 3, T0).filter((p) => p.ladderId === "extracted");
    // Bases 20..2000 at scale 3: ordinary rungs pay base×3 (≤ 200×3),
    // major rungs pay base×3 inside 200×3..10000×3.
    expect(paid.length).toBe(8);
    expect(paid[0].embers).toBe(60); // 20 × 3
    expect(paid[paid.length - 1].embers).toBe(6000); // 2000 × 3
    for (const p of paid) {
      const base = MILESTONE_LADDER_BY_ID.extracted.rungs[p.rung - 1].embers;
      const band = base >= 200 ? { min: 200, max: 10_000 } : { min: 2, max: 200 };
      expect(p.embers >= band.min * 3).toBe(true);
      expect(p.embers <= band.max * 3).toBe(true);
    }
  });

  test("a count that dips below a paid rung never re-pays on the re-climb", () => {
    const st = makePlayer();
    // Relics HELD is a live count: it can fall (theft, the Chorus).
    st.relics = { relics: [{}, {}, {}] as never[], dust: 0, pullSeq: 3, incubation: null, lastReveal: null };
    const first = sweepMilestones(st, 1, T0).filter((p) => p.ladderId === "relics");
    expect(first.map((p) => p.rung)).toEqual([1, 2, 3]);
    st.relics.relics = [{}] as never[]; // two are lost
    expect(sweepMilestones(st, 1, T0 + 1000)).toEqual([]);
    st.relics.relics = [{}, {}, {}] as never[]; // re-gained
    expect(sweepMilestones(st, 1, T0 + 2000)).toEqual([]); // the stamp holds
    st.relics.relics = [{}, {}, {}, {}, {}] as never[]; // a NEW rung (5)
    const paid = sweepMilestones(st, 1, T0 + 3000).filter((p) => p.ladderId === "relics");
    expect(paid.map((p) => p.rung)).toEqual([4]);
  });

  test("rungs pay into the one balance, claimed at the Post like all rewards", () => {
    const st = makePlayer();
    st.completedExpeditions = 1;
    sweepMilestones(st, 1, T0);
    const waiting = st.unclaimedRewards ?? 0;
    expect(waiting).toBe(15);
    const before = st.resources.embers;
    expect(claimRewards(st).claimed).toBe(waiting);
    expect(st.resources.embers).toBe(before + waiting);
    expect(claimRewards(st).claimed).toBe(0);
  });

  test("an untouched colony sweeps clean — nothing pays at zero", () => {
    const st = makePlayer();
    expect(sweepMilestones(st, 1, T0)).toEqual([]);
    expect(st.unclaimedRewards ?? 0).toBe(0);
  });
});

describe("progress — the NOW → NEXT reading", () => {
  test("count, paid rungs, next rung and distance read true", () => {
    const st = makePlayer();
    st.completedExpeditions = 26;
    sweepMilestones(st, 1, T0);
    const p = milestoneProgressOf(st, MILESTONE_LADDER_BY_ID.expeditions);
    expect(p.count).toBe(26);
    expect(p.rungsPaid).toBe(4);
    expect(p.nextRungAt).toBe(50);
    expect(p.nextRungEmbers).toBe(200);
    expect(p.toNext).toBe(24);
  });

  test("titles: held title shows, the next title names its rung", () => {
    const st = makePlayer();
    noteMilestoneEvent(st, "turretsPlaced", 35); // crosses Gun Layer (10) + Rampart Warden (35)
    sweepMilestones(st, 1, T0);
    const p = milestoneProgressOf(st, MILESTONE_LADDER_BY_ID.turrets);
    expect(p.title).toBe("Rampart Warden");
    expect(p.titleKey).toBe("milestone.title.turrets.35");
    expect(p.nextTitle).toBe("Turret Master");
    expect(p.nextTitleAt).toBe(75);
  });

  test("the wall carries every ladder in catalogue order", () => {
    const st = makePlayer();
    const wall = milestoneWallOf(st);
    expect(wall.map((w) => w.ladderId)).toEqual(MILESTONE_LADDERS.map((l) => l.id));
  });
});

describe("check-in day counters (rewards.ts stamps)", () => {
  test("total days accrue once per day; the streak needs yesterday", () => {
    const st = makePlayer();
    expect(accrueDailyCheckin(st, T0, 1)).toBe(true);
    expect(st.totalCheckinDays).toBe(1);
    expect(st.checkinStreakDays).toBe(1);
    expect(accrueDailyCheckin(st, T0 + 1000, 1)).toBe(false); // same day: no re-stamp
    expect(st.totalCheckinDays).toBe(1);
    expect(accrueDailyCheckin(st, T0 + DAY, 1)).toBe(true); // yesterday followed: streak grows
    expect(st.totalCheckinDays).toBe(2);
    expect(st.checkinStreakDays).toBe(2);
    expect(milestoneCountOf(st, "checkins")).toBe(2);
    expect(accrueDailyCheckin(st, T0 + 3 * DAY, 1)).toBe(true); // a skipped day breaks the streak
    expect(st.totalCheckinDays).toBe(3);
    expect(st.checkinStreakDays).toBe(1);
  });
});
