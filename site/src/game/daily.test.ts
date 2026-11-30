// daily.test.ts — THE DAILY DEVOTION ROLLOVER (V7 daily.ts).
//
// The module shipped with NO direct tests; the rollover was only ever
// exercised inside other systems' suites. The pins that matter, from
// the owner's live report of Nov 24 2026 ("my daily devotions are not
// resetting"):
//
//   • THE GAME DAY TURNS AT THE RESET HOUR (10:00 UTC = 05:00 EST),
//     not at UTC midnight (19:00 EST). An evening's play in Atlanta
//     belongs to the day that began that morning; the next morning's
//     first load MUST stand on a fresh list. (The pre-fix seam keyed
//     the day to UTC midnight, so a list completed at 21:00 EST was
//     still standing, finished, at 11:58 EST the next day.)
//   • SHAPE A — a completed yesterday rolls EXACTLY ONCE at the
//     boundary: fresh list, claim state cleared, unclaimed work banked
//     (TD3), streak counted once, no reward ever paid twice.
//   • SHAPE B — a completed TODAY survives reload / re-login /
//     same-day advances untouched, and its claim pays exactly once.
//   • SCARS — a stored day key in legacy dress (zero-padded, ISO
//     stamp) heals to its canonical spelling at the ensure and can
//     never re-roll its own day mid-day.
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { claimDaily } from "./daily";
import { gameDayStartMs, utcDayKey } from "./monetization";
import { debriefDayStartMs } from "./debrief";
import type { GameState } from "./types";

// Game day "2026-11-23" runs 10:00 UTC Nov 23 → 10:00 UTC Nov 24.
const G1 = Date.UTC(2026, 10, 23, 12, 0, 0); // Mon 07:00 EST
const G1_EVENING = Date.UTC(2026, 10, 24, 2, 0, 0); // Mon 21:00 EST — still game day Nov 23
const G2 = Date.UTC(2026, 10, 24, 16, 58, 0); // Tue 11:58 EST — game day Nov 24
const G2_EVENING = Date.UTC(2026, 10, 25, 2, 0, 0); // Tue 21:00 EST — still game day Nov 24

const rt = (s: GameState): GameState => JSON.parse(JSON.stringify(s)) as GameState;

function playedDay(now: number): GameState {
  let s = newGame("Daily", "watchers", now - 3600_000);
  s = advance(s, now);
  return s;
}
function completeTheDay(s: GameState): void {
  s.daily.completed = [...s.daily.list];
}

describe("the game-day key", () => {
  test("turns at 10:00 UTC, not at UTC midnight", () => {
    expect(utcDayKey(Date.UTC(2026, 10, 24, 9, 59))).toBe("2026-11-23");
    expect(utcDayKey(Date.UTC(2026, 10, 24, 10, 0))).toBe("2026-11-24");
    // UTC midnight (19:00 EST) is NOT a boundary any more.
    expect(utcDayKey(Date.UTC(2026, 10, 24, 0, 0))).toBe("2026-11-23");
    expect(utcDayKey(Date.UTC(2026, 10, 24, 23, 59))).toBe("2026-11-24");
  });

  test("an Atlanta evening belongs to the day that began that morning", () => {
    // 21:00 EST Monday = 02:00 UTC Tuesday — the SAME game day as
    // Monday 07:00 EST, and a DIFFERENT one from Tuesday 11:58 EST.
    expect(utcDayKey(G1_EVENING)).toBe(utcDayKey(G1));
    expect(utcDayKey(G2)).not.toBe(utcDayKey(G1));
    expect(utcDayKey(G2_EVENING)).toBe(utcDayKey(G2));
  });

  test("gameDayStartMs is the reset hour of the named day; the debrief agrees", () => {
    expect(gameDayStartMs("2026-11-24")).toBe(Date.UTC(2026, 10, 24, 10, 0, 0));
    expect(debriefDayStartMs("2026-11-24")).toBe(gameDayStartMs("2026-11-24"));
    for (const t of [G1, G1_EVENING, G2, G2_EVENING]) {
      const start = gameDayStartMs(utcDayKey(t));
      expect(start <= t).toBe(true);
      expect(t - start).toBeLessThan(86400_000);
    }
    expect(gameDayStartMs("not-a-day")).toBe(0);
  });
});

describe("SHAPE A — yesterday's completed devotions roll exactly once", () => {
  test("next-day advance: fresh list, cleared claim state, streak counted once", () => {
    let s = playedDay(G1);
    completeTheDay(s);
    const listDay1 = [...s.daily.list];
    const claim = claimDaily(s, G1);
    expect(claim.granted?.scrip).toBe(200);

    s = advance(rt(s), G2);
    expect(s.daily.dayKey).toBe("2026-11-24");
    expect(s.daily.list).not.toEqual(listDay1);
    expect(s.daily.completed).toEqual(["visit_cradle"]); // the free tick only
    expect(s.daily.claimed).toEqual([]);
    expect(s.daily.bonusClaimed).toBe(false);
    expect(s.devotionStreak).toBe(1);

    // A second same-day load rolls nothing and counts nothing again.
    const before = JSON.stringify(s.daily);
    s = advance(rt(s), G2 + 3600_000);
    expect(JSON.stringify(s.daily)).toBe(before);
    expect(s.devotionStreak).toBe(1);
  });

  test("unclaimed work banks at the roll and pays exactly once, never twice", () => {
    let s = playedDay(G1);
    completeTheDay(s);
    // No claim on day 1 — the whole day's work is unclaimed at the roll.
    s = advance(rt(s), G2);
    expect(Object.keys(s.daily.banked ?? {})).toEqual(["2026-11-23"]);

    // The day-2 claim pays the banked day in full (4 items + bonus)
    // plus day 2's own auto-ticked visit_cradle: 230 scrip, 8 devotion,
    // 2250 supplies, 6 token claims of each size.
    const claim = claimDaily(s, G2);
    expect(claim.granted?.scrip).toBe(230);
    expect(claim.granted?.devotion).toBe(8);
    expect(claim.granted?.supplies).toBe(2250);
    expect(claim.granted?.timeTokens).toEqual({ "1m": 6, "5m": 6 });
    expect(s.daily.banked).toEqual({});

    const again = claimDaily(s, G2);
    expect(again.granted?.scrip).toBe(0);
    expect(again.granted?.devotion).toBe(0);
    expect(again.granted?.supplies).toBe(0);
  });
});

describe("THE OWNER'S SHAPE — the evening session and the next morning", () => {
  test("a list completed at 21:00 EST stands RESET at 11:58 EST the next day", () => {
    let s = playedDay(G1_EVENING);
    expect(s.daily.dayKey).toBe("2026-11-23");
    completeTheDay(s);
    s = advance(rt(s), G1_EVENING + 1800_000);
    expect(s.daily.completed.length).toBe(s.daily.list.length); // still done that night

    s = advance(rt(s), G2); // Tue 11:58 EST — the report moment
    expect(s.daily.dayKey).toBe("2026-11-24");
    expect(s.daily.completed).toEqual(["visit_cradle"]);
    expect(s.daily.list.length).toBeGreaterThan(0);
  });
});

describe("SHAPE B — today's completion survives the day", () => {
  test("reloads and same-day advances never clear it; the claim pays once", () => {
    let s = playedDay(G1);
    completeTheDay(s);
    const done = [...s.daily.completed];

    s = advance(rt(s), G1 + 3600_000); // reload an hour later
    expect(s.daily.completed).toEqual(done);
    s = advance(rt(s), G1_EVENING); // the evening of the same game day
    expect(s.daily.completed).toEqual(done);
    expect(s.daily.dayKey).toBe("2026-11-23");

    const first = claimDaily(s, G1_EVENING);
    expect(first.granted?.scrip).toBe(200);
    expect(first.granted?.devotion).toBe(7);
    const second = claimDaily(s, G1_EVENING);
    expect(second.granted?.scrip).toBe(0);
    expect(second.granted?.supplies).toBe(0);
    expect(second.granted?.timeTokens).toEqual({});
  });
});

describe("SCARS — legacy day keys heal at the ensure", () => {
  test("a zero-padded key for TODAY does not re-roll its own day", () => {
    let s = playedDay(Date.UTC(2026, 10, 9, 12, 0, 0)); // game day "2026-11-9"
    completeTheDay(s);
    const done = [...s.daily.completed];
    (s.daily as { dayKey: string }).dayKey = "2026-11-09"; // legacy padded dress
    const streakBefore = s.devotionStreak;

    s = advance(rt(s), Date.UTC(2026, 10, 9, 18, 0, 0)); // same real day
    expect(s.daily.dayKey).toBe("2026-11-9"); // healed to canonical
    expect(s.daily.completed).toEqual(done); // nothing wiped
    expect(s.devotionStreak).toBe(streakBefore); // no phantom boundary

    s.daily.completed = [...s.daily.list];
    s = advance(rt(s), Date.UTC(2026, 10, 10, 12, 0, 0)); // the next day
    expect(s.daily.dayKey).toBe("2026-11-10");
    expect(s.daily.completed).toEqual(["visit_cradle"]); // rolls once, cleanly
  });

  test("an ISO-stamped key for YESTERDAY rolls exactly once to today", () => {
    let s = playedDay(G1);
    completeTheDay(s);
    (s.daily as { dayKey: string }).dayKey = "2026-11-23T08:00:00.000Z";
    s = advance(rt(s), G2);
    expect(s.daily.dayKey).toBe("2026-11-24");
    expect(s.daily.completed).toEqual(["visit_cradle"]);
    const before = JSON.stringify(s.daily);
    s = advance(rt(s), G2 + 3600_000);
    expect(JSON.stringify(s.daily)).toBe(before);
  });
});
