// adjutant-watch.test.ts — pins for THE WATCH (owner ruling,
// Nov 13 2026: the adjutant pops up when a player is stuck). The
// machine is pure + clock-injected, so every trigger, reset, and
// snooze is proven here without a DOM.

import { describe, expect, test } from "bun:test";
import {
  ADJUTANT_DWELL_MS,
  ADJUTANT_FUTILE_TAPS,
  ADJUTANT_FUTILE_WINDOW_MS,
  ADJUTANT_I18N_KEYS,
  ADJUTANT_LINE_FALLBACKS,
  ADJUTANT_SNOOZE_MS,
  ADJUTANT_WANDER_SURFACES,
  ADJUTANT_WANDER_WINDOW_MS,
  createAdjutantWatch,
  observationKey,
  openerKeys,
  pickWatchPattern,
  raidWalkStartStep,
  walkForPattern,
  type WatchContext,
} from "./adjutant-watch";

describe("dwell", () => {
  test("fires once after the dwell window of unactioned standing", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    expect(w.tick(ADJUTANT_DWELL_MS - 1)).toBeNull();
    const offer = w.tick(ADJUTANT_DWELL_MS);
    expect(offer?.trigger).toBe("dwell");
    expect(offer?.surface).toBe("world");
    // an offer stands until resolved — the machine never double-fires
    expect(w.tick(ADJUTANT_DWELL_MS + 60_000)).toBeNull();
  });

  test("a completed action restarts the stretch", () => {
    const w = createAdjutantWatch();
    w.noteSurface("cradle", 0);
    w.noteProgress(ADJUTANT_DWELL_MS - 5);
    expect(w.tick(ADJUTANT_DWELL_MS + 10)).toBeNull();
    expect(w.tick(ADJUTANT_DWELL_MS - 5 + ADJUTANT_DWELL_MS)?.trigger).toBe("dwell");
  });

  test("changing surface restarts the stretch", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    w.noteSurface("cradle", ADJUTANT_DWELL_MS - 1);
    expect(w.tick(ADJUTANT_DWELL_MS + 10)).toBeNull();
  });
});

describe("futile repeats", () => {
  test("three taps on one dead control fire, and name the control", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    w.noteTap("load-troops", 100);
    w.noteTap("load-troops", 200);
    expect(w.tick(250)).toBeNull();
    w.noteTap("load-troops", 300);
    const offer = w.tick(301);
    expect(offer?.trigger).toBe("futile");
    expect(offer?.controlKey).toBe("load-troops");
  });

  test("taps spread past the window are thinking, not mashing", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    for (let i = 0; i < ADJUTANT_FUTILE_TAPS; i++) w.noteTap("x", i * (ADJUTANT_FUTILE_WINDOW_MS + 1));
    // tick just after the last tap (before dwell can ripen): only ONE
    // tap is inside the futile window, so no futile verdict stands
    expect(w.tick(2 * (ADJUTANT_FUTILE_WINDOW_MS + 1) + 1)).toBeNull();
  });

  test("a landed action between taps clears the count", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    w.noteTap("load", 0);
    w.noteTap("load", 10);
    w.noteProgress(20);
    w.noteTap("load", 30);
    w.noteTap("load", 40);
    expect(w.tick(50)).toBeNull();
  });

  test("different controls do not add up", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    w.noteTap("a", 0);
    w.noteTap("b", 10);
    w.noteTap("c", 20);
    expect(w.tick(30)).toBeNull();
  });

  test("futile outranks dwell when both are ripe", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    const t0 = ADJUTANT_DWELL_MS + 1000;
    w.noteTap("dead", t0);
    w.noteTap("dead", t0 + 10);
    w.noteTap("dead", t0 + 20);
    expect(w.tick(t0 + 30)?.trigger).toBe("futile");
  });
});

describe("wandering", () => {
  test("five doors inside the window fire on the surface he lands on", () => {
    const w = createAdjutantWatch();
    const step = ADJUTANT_WANDER_WINDOW_MS / ADJUTANT_WANDER_SURFACES;
    ["a", "b", "c", "d", "e"].forEach((s, i) => w.noteSurface(s, i * step));
    const offer = w.tick(ADJUTANT_WANDER_SURFACES * step);
    expect(offer?.trigger).toBe("wander");
    expect(offer?.surface).toBe("e");
  });

  test("a landed action clears the trail — touring after doing is fine", () => {
    const w = createAdjutantWatch();
    ["a", "b", "c", "d"].forEach((s, i) => w.noteSurface(s, i * 100));
    w.noteProgress(450);
    w.noteSurface("e", 500);
    expect(w.tick(600)).toBeNull();
  });

  test("slow touring never fires", () => {
    const w = createAdjutantWatch();
    const step = ADJUTANT_WANDER_WINDOW_MS + 1000;
    for (let i = 0; i < ADJUTANT_WANDER_SURFACES + 2; i++) w.noteSurface(`s${i}`, i * step);
    // dwell may fire on the last surface — wander must not be the verdict
    expect(w.tick(ADJUTANT_WANDER_SURFACES * step + 100)?.trigger).not.toBe("wander");
  });
});

describe("snooze + resolve", () => {
  test("after an answer he holds his peace for the snooze, then may offer again", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    expect(w.tick(ADJUTANT_DWELL_MS)?.trigger).toBe("dwell");
    w.resolve("world", ADJUTANT_DWELL_MS);
    expect(w.tick(ADJUTANT_DWELL_MS + ADJUTANT_SNOOZE_MS - 1)).toBeNull();
    // the stretch restarted at resolve, so a full dwell must pass again
    expect(w.tick(ADJUTANT_DWELL_MS + ADJUTANT_SNOOZE_MS + ADJUTANT_DWELL_MS)?.trigger).toBe("dwell");
  });

  test("a snooze is per-surface — another surface can still call him", () => {
    const w = createAdjutantWatch();
    w.noteSurface("world", 0);
    w.tick(ADJUTANT_DWELL_MS);
    w.resolve("world", ADJUTANT_DWELL_MS);
    w.noteSurface("cradle", ADJUTANT_DWELL_MS + 1000);
    expect(w.tick(ADJUTANT_DWELL_MS + 1000 + ADJUTANT_DWELL_MS)?.surface).toBe("cradle");
  });
});

describe("pattern picking", () => {
  const raid = (patch: Partial<WatchContext["raid"]>): WatchContext => ({
    surface: "world",
    raid: { preparing: true, targetSet: true, shipsAssigned: 2, troopsLoaded: 10, troopCapacity: 50, ...patch } as WatchContext["raid"],
  });

  test("the raid wall, in outranking order", () => {
    expect(pickWatchPattern(raid({ targetSet: false, shipsAssigned: 0, troopsLoaded: 0 }))).toBe("raid-no-target");
    expect(pickWatchPattern(raid({ shipsAssigned: 0, troopsLoaded: 0 }))).toBe("raid-no-ships");
    expect(pickWatchPattern(raid({ troopsLoaded: 0 }))).toBe("raid-nothing-loaded");
    expect(pickWatchPattern(raid({}))).toBeNull();
  });

  test("no forming raid on the world desk = the no-target dwell pattern", () => {
    expect(pickWatchPattern({ surface: "world", raid: null })).toBe("world-no-target");
    expect(pickWatchPattern({ surface: "world", raid: { preparing: false, targetSet: false, shipsAssigned: 0, troopsLoaded: 0, troopCapacity: 0 } })).toBe("world-no-target");
  });

  test("off the world desk there are no specific patterns yet", () => {
    expect(pickWatchPattern({ surface: "cradle", raid: null })).toBeNull();
    expect(pickWatchPattern({ surface: "ground", raid: null })).toBeNull();
  });

  test("walks + entry steps", () => {
    expect(walkForPattern("raid-no-ships")).toBe("raid");
    expect(walkForPattern("world-no-target")).toBe("generic");
    expect(walkForPattern(null)).toBe("generic");
    expect(raidWalkStartStep("raid-no-target")).toBe(0);
    expect(raidWalkStartStep("raid-no-ships")).toBe(1);
    expect(raidWalkStartStep("raid-nothing-loaded")).toBe(2);
  });
});

describe("the lines table", () => {
  test("every opener/observation the code can name exists in the fallbacks", () => {
    for (const trigger of ["dwell", "futile", "wander"] as const) {
      for (const k of openerKeys(trigger)) {
        expect(typeof ADJUTANT_LINE_FALLBACKS[k]).toBe("string");
        expect((ADJUTANT_LINE_FALLBACKS[k] ?? "").length).toBeGreaterThan(0);
      }
    }
    for (const p of ["raid-no-ships", "raid-no-target", "raid-nothing-loaded", "world-no-target"] as const) {
      const key = observationKey(p)!;
      expect(typeof ADJUTANT_LINE_FALLBACKS[key]).toBe("string");
      expect((ADJUTANT_LINE_FALLBACKS[key] ?? "").length).toBeGreaterThan(0);
    }
    expect(ADJUTANT_I18N_KEYS.length).toBeGreaterThan(20);
  });
});
