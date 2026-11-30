// THE LOGISTICS WHEEL — pins (crew-lines build, Nov 9 2026).
// The table (spokes.ts) and the resolution law (spoke-logistics.ts):
// six spokes, comms among them by the Spoke Law, every verb standing
// with an action or an honest hint — never dead air (Button Law).
import { describe, expect, test } from "bun:test";
import { LOGISTICS_SPOKES, spokeVerbsFor } from "./spokes";
import { buildLogisticsWheelRings, type LogisticsWheelHost } from "./spoke-logistics";

const t = (key: string, fallback: string, params?: Record<string, string>) =>
  (fallback ?? key).replace(/\{(\w+)\}/g, (_, k) => params?.[k] ?? `{${k}}`);

function host(over: Partial<LogisticsWheelHost> = {}): LogisticsWheelHost {
  return {
    t,
    paintTarget: { id: "mark-1", x: 120, z: -40 },
    paintHint: "Designate a mark on the radar first.",
    paint: () => {},
    jamHeroId: "hero-foe",
    jamHint: "Designate an enemy hero's presence to jam him.",
    jam: () => {},
    sweepReadyInS: 0,
    sweep: () => {},
    supplyAction: () => {},
    courseAction: () => {},
    comms: () => {},
    unwiredHint: "Not wired yet",
    ...over,
  };
}

const flat = (h: LogisticsWheelHost) => buildLogisticsWheelRings(h).flat();
const byId = (h: LogisticsWheelHost, id: string) => flat(h).find((i) => i.verbId === id)!;

describe("the logistics table", () => {
  test("the six spokes stand in the owner's order, comms among them", () => {
    expect(LOGISTICS_SPOKES.map((v) => v.id)).toEqual([
      "logi.paint", "logi.jam", "logi.sweep", "logi.supply", "logi.course", "comms",
    ]);
    expect(spokeVerbsFor("logistics")).toBe(LOGISTICS_SPOKES);
  });
});

describe("the logistics wheel resolution — Button Law at every spoke", () => {
  test("every verb resolves to an action or a standing hint — never neither", () => {
    for (const item of flat(host({
      paintTarget: null, jamHeroId: null, sweepReadyInS: 7,
      supplyAction: undefined, supplyHint: "Afield — her tanks ride what she carries.",
      courseAction: undefined, courseHint: "The jump door stands on the ship's panel.",
    }))) {
      expect(Boolean(item.action) || Boolean(item.hint)).toBe(true);
    }
  });

  test("paint fires on a designated true position; a presence cannot be painted", () => {
    let painted: unknown = null;
    const ready = byId(host({ paint: (tg) => { painted = tg; } }), "logi.paint");
    ready.action!();
    expect(painted).toEqual({ id: "mark-1", x: 120, z: -40 });
    const presence = byId(host({ paintTarget: null }), "logi.paint");
    expect(presence.action).toBeUndefined();
    expect(presence.hint).toContain("Designate");
  });

  test("jam needs the designated hero; the sweep cools in words", () => {
    let jammed = "";
    const j = byId(host({ jam: (id) => { jammed = id; } }), "logi.jam");
    j.action!();
    expect(jammed).toBe("hero-foe");
    const noHero = byId(host({ jamHeroId: null }), "logi.jam");
    expect(noHero.action).toBeUndefined();
    const cooling = byId(host({ sweepReadyInS: 12 }), "logi.sweep");
    expect(cooling.action).toBeUndefined();
    expect(cooling.hint).toContain("12");
    const readySweep = byId(host({}), "logi.sweep");
    expect(typeof readySweep.action).toBe("function");
  });

  test("supply and course stand with the host's words when their doors cannot open", () => {
    const s = byId(host({ supplyAction: undefined, supplyHint: "Afield." }), "logi.supply");
    expect(s.hint).toBe("Afield.");
    const c = byId(host({ courseAction: undefined, courseHint: "Stands elsewhere." }), "logi.course");
    expect(c.hint).toBe("Stands elsewhere.");
    const bare = byId(host({ supplyAction: undefined, supplyHint: undefined }), "logi.supply");
    expect(bare.hint).toBe("Not wired yet");
  });
});
