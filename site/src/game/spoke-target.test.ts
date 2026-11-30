// THE TARGET WHEEL — pins against the radar crew's designation
// record (ground-fix2's RadarDesignation / SeatBearing shapes):
// presence never becomes a firing solution; a bearing seat fires; a
// refused seat stands with its reason; the designator names a living
// member or honestly stands down.
import { describe, expect, test } from "bun:test";
import {
  buildTargetWheelRings, isPresenceDesignation,
  type RadarDesignationLike, type SeatBearingLike,
} from "./spoke-target";
import type { OpticsSeatKind } from "./ground/ground-optics";

const t = (_key: string, fallback: string) => fallback;

function bearing(kind: OpticsSeatKind, over: Partial<SeatBearingLike> = {}): SeatBearingLike {
  return { seatId: `seat-${kind}`, kind, canBear: true, readyNow: true, reason: null, ...over };
}

function contact(over: Partial<RadarDesignationLike> = {}): RadarDesignationLike {
  return {
    entityKind: "contact", entityId: "m1", memberId: "m1", presenceId: null,
    x: 10, z: -4,
    weapons: [bearing("gods-eye"), bearing("trebuchet"), bearing("thunder-turret"), bearing("rocket-turret")],
    ...over,
  };
}

function host() {
  const calls: string[] = [];
  return {
    calls,
    t,
    fireDesignator: () => { calls.push("designator"); },
    fireSeat: (seatId: string) => { calls.push(seatId); },
    seatHint: (b: SeatBearingLike) => `cannot bear: ${b.reason}`,
    comms: { hint: "No channel — the Chorus does not answer." },
    presenceHint: "Presence only — no firing solution until he reveals himself.",
    unresolvedHint: "Not standing on this ground.",
  };
}

function flat(rings: ReturnType<typeof buildTargetWheelRings>) {
  return rings.flat();
}

describe("the target wheel on a designation record", () => {
  test("a bearing seat's spoke fires that seat; the designator fires the mark", () => {
    const h = host();
    const items = flat(buildTargetWheelRings(contact(), h));
    items.find((i) => i.verbId === "fire.trebuchet")!.action!();
    items.find((i) => i.verbId === "fire.designator")!.action!();
    expect(h.calls).toEqual(["seat-trebuchet", "designator"]);
  });

  test("a refused seat stands with its reason — never vanishes", () => {
    const h = host();
    const d = contact({
      weapons: [bearing("gods-eye"), bearing("trebuchet", { canBear: false, readyNow: false, reason: "no-feed" }), bearing("thunder-turret"), bearing("rocket-turret")],
    });
    const treb = flat(buildTargetWheelRings(d, h)).find((i) => i.verbId === "fire.trebuchet")!;
    expect(treb.action).toBeUndefined();
    expect(treb.hint).toBe("cannot bear: no-feed");
  });

  test("a circling seat (can bear, not ready) still fires — queued", () => {
    const h = host();
    const d = contact({
      weapons: [bearing("gods-eye"), bearing("trebuchet"), bearing("thunder-turret", { canBear: true, readyNow: false }), bearing("rocket-turret")],
    });
    const thunder = flat(buildTargetWheelRings(d, h)).find((i) => i.verbId === "fire.thunder")!;
    expect(thunder.action).toBeDefined();
    thunder.action!();
    expect(h.calls).toEqual(["seat-thunder-turret"]);
  });

  test("a seat absent from the rail stands with the unresolved word", () => {
    const h = host();
    const d = contact({ weapons: [bearing("gods-eye")] });
    const items = flat(buildTargetWheelRings(d, h));
    const thresher = items.find((i) => i.verbId === "fire.thresher")!;
    expect(thresher.action).toBeUndefined();
    expect(thresher.hint).toBe("Not standing on this ground.");
  });

  test("PRESENCE: no firing solution — every fire spoke carries the presence word", () => {
    const h = host();
    const d: RadarDesignationLike = {
      entityKind: "presence", entityId: "hero-7", memberId: null, presenceId: "hero-7",
      x: 0, z: 0, weapons: [],
    };
    expect(isPresenceDesignation(d)).toBe(true);
    const items = flat(buildTargetWheelRings(d, h));
    for (const item of items) {
      expect(item.action).toBeUndefined();
      expect(typeof item.hint).toBe("string");
    }
    expect(items.find((i) => i.verbId === "fire.gods-eye")!.hint!.includes("Presence only")).toBe(true);
    // comms is the host's own resolution, untouched by the presence rule
    expect(items.find((i) => i.verbId === "comms")!.hint).toBe("No channel — the Chorus does not answer.");
    expect(h.calls).toEqual([]);
  });

  test("a ground-point designation (no member) stands the designator down honestly", () => {
    const h = host();
    const d = contact({ memberId: null });
    const des = flat(buildTargetWheelRings(d, h)).find((i) => i.verbId === "fire.designator")!;
    expect(des.action).toBeUndefined();
    expect(des.hint).toBe("Not standing on this ground.");
  });
});
