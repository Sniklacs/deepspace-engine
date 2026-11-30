// ground-optics.test.ts — the Tactical Goggle + the God's Eye, pinned
// as the owner dictated it (Nov 2 2026): the rail holds exactly FOUR
// seats — Trebuchet, Thunder Turret, Thresher, God's Eye; one seat selected at
// a time; select + click = that gun's NEXT shot at that target — fired
// on the click when its countdown circle is complete, QUEUED at the
// clicked target while the circle runs; the Eye strikes only through
// the optics, once per 90 s, under the same commanded-shot law; the
// Supply Law gates every roster shot through its own bunker's depot.
import { describe, expect, test } from "bun:test";
import { TURRETS, type Beachhead, type Bunker } from "../war/beachheads";

// The trebuchet's cycle is whatever the ROSTER says (owner 2026-11-02:
// 60 s, "one time a minute") — these tests run the roster's real cycle
// by reading it, never by pinning a number of their own.
const TREB_CYCLE = TURRETS.trebuchet.cycleS;
import {
  createFight,
  turretShoot,
  type FightState,
} from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";
import {
  GODS_EYE_CYCLE_S,
  GODS_EYE_SEAT_ID,
  bearingWeapons,
  createOpticsState,
  designate,
  drainOpticsEvents,
  missingRailKinds,
  opticsSeat,
  resetOpticsCycles,
  seatCanAfford,
  seatReadyFraction,
  seatReadyIn,
  selectOpticsSeat,
  stepOptics,
  syncOpticsSeats,
} from "./ground-optics";

const ME = "me-colony";
const ctrl = (colonyId: string) => ({ colonyId, colonyName: colonyId, worldId: "w" });

function bunker(id: string, colonyId: string | null, depot: number): Bunker {
  return {
    id,
    sectorId: "sec",
    x: 0.5,
    y: 0.5,
    depth: "front",
    size: "bastion",
    controller: colonyId ? ctrl(colonyId) : null,
    emplaced: [],
    depot,
  } as unknown as Bunker;
}

function turretBox(id: string, kind: string, cx: number, cz: number, bunkerId: string): GroundBox {
  return { id, kind: "turret", cx, cz, hw: 0.85, hd: 0.85, height: 2, tex: 0, bunkerId, kitKind: kind };
}

const BOXES: GroundBox[] = [
  turretBox("gt-bk-mine-1-0", "trebuchet", -8, -20, "bk-mine-1"),
  turretBox("gt-bk-mine-1-1", "rocket-turret", 8, -20, "bk-mine-1"),
  turretBox("gt-bk-mine-2-0", "plasma-lance", -60, 0, "bk-mine-2"),
  turretBox("gt-bk-mine-2-1", "emp-turret", -52, 0, "bk-mine-2"),
  turretBox("gt-bk-chorus-0", "trebuchet", 60, -20, "bk-chorus"),
  turretBox("gt-bk-mine-3-0", "chaingun", 30, 10, "bk-mine-3"),
];

const SCENE: GroundScene = {
  boxes: BOXES,
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 4,
  turretCount: BOXES.length,
  rockCount: 0,
  demo: false,
};

const BEACHHEAD = {
  id: "bh-test",
  name: "Test",
  worldId: "w",
  sectors: [],
  columns: [],
  columnSeq: 0,
  createdAt: 0,
  lastAdvanceAt: 0,
  bunkers: [
    bunker("bk-mine-1", ME, 50),
    bunker("bk-mine-2", ME, 30),
    bunker("bk-chorus", "chorus", 50),
    bunker("bk-mine-3", ME, 0),
  ],
} as unknown as Beachhead;

function setup() {
  const state = createOpticsState(SCENE, BEACHHEAD, ME);
  state.on = true;
  const fight = createFight(SCENE, "optics-test");
  return { state, fight };
}

/** Park every member far away except the named ones at given spots. */
function isolate(f: FightState, spots: Record<string, { x: number; z: number }>) {
  for (const m of f.members) {
    const s = spots[m.id];
    if (s) {
      m.x = s.x;
      m.z = s.z;
    } else {
      m.x = 240;
      m.z = 140;
    }
  }
}

const member = (f: FightState, i: number) => f.members[i];

describe("the rail's seats", () => {
  test("seats the player's own rail turrets in family order, the Eye last", () => {
    const { state } = setup();
    expect(state.seats.map((s) => s.kind)).toEqual([
      "trebuchet",
      "rocket-turret",
      "gods-eye",
    ]);
    // The Chorus trebuchet and my own Chaingun (not an optics family)
    // never take a seat.
    expect(state.seats.some((s) => s.id === "gt-bk-chorus-0")).toBe(false);
    expect(state.seats.some((s) => s.kind === "chaingun")).toBe(false);
    expect(missingRailKinds(state)).toEqual(["thunder-turret"]);
  });

  test("line-of-sight and radius turrets take no seat (owner, Nov 2 2026)", () => {
    // Re-struck: the first build seated the Plasma Lance and the EMP
    // as a non-commandable field piece. The owner overruled — "the
    // rail only holds the four"; the plasma shoots on its own eyes
    // like a Longeye, and the EMP/Graviton are radius fields. Both
    // turrets STAND on my own bunkers in this scene (bk-mine-2) and
    // still get no chair.
    const { state } = setup();
    expect(state.seats.some((s) => s.kind === "plasma-lance")).toBe(false);
    expect(state.seats.some((s) => s.kind === "emp-turret")).toBe(false);
    expect(state.seats.some((s) => s.kind === "graviton-turret")).toBe(false);
    expect(missingRailKinds(state)).not.toContain("plasma-lance");
    expect(missingRailKinds(state)).not.toContain("emp-turret");
  });

  test("the off-rail set is FOUR kinds — the (Double) Chaingun included (owner, Nov 2 2026)", () => {
    // The owner's completed off-rail set: Plasma Lance, EMP,
    // Gravitron, AND the Chaingun Turret. A Chaingun STANDS on my
    // own bunker in this scene (bk-mine-3) — owned, standing, and
    // still: no seat, and no present-but-unavailable chair either.
    // The rail's whole chair set (seated + missing) is exactly the
    // four: Trebuchet, Thunder Turret, Thresher, God's Eye.
    const { state } = setup();
    expect(state.seats.some((s) => s.kind === "chaingun")).toBe(false);
    expect(missingRailKinds(state)).not.toContain("chaingun");
    const chairs = [
      ...state.seats.map((s) => s.kind),
      ...missingRailKinds(state),
    ].sort();
    expect(chairs).toEqual(["gods-eye", "rocket-turret", "thunder-turret", "trebuchet"]);
  });

  test("a fielded pack (gp- box) seats as the player's own", () => {
    const scene: GroundScene = {
      ...SCENE,
      boxes: [...BOXES, turretBox("gp-fielded-1", "thunder-turret", 0, -30, "bk-chorus")],
    };
    const state = createOpticsState(scene, BEACHHEAD, ME);
    const thunder = state.seats.find((s) => s.kind === "thunder-turret");
    expect(thunder?.id).toBe("gp-fielded-1");
    expect(missingRailKinds(state)).toEqual([]);
  });
});

describe("selection + the commanded shot", () => {
  test("one seat at a time: selecting B ends A's assignment", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    const thresher = state.seats.find((s) => s.kind === "rocket-turret")!;
    selectOpticsSeat(state, treb.id);
    selectOpticsSeat(state, thresher.id);
    expect(state.selectedId).toBe(thresher.id);
    // The click now belongs to the Thresher alone: the reaver it
    // counters takes the designated salvo: 4 rockets × 0.15 = 0.60
    // (owner, Nov 2 2026); the trebuchet never fires.
    const reaver = member(fight, 2);
    isolate(fight, { [reaver.id]: { x: 8, z: -200 } }); // 180 m from the Thresher seat — outside its 150 m dead zone (owner, Nov 12 2026)
    const r = designate(state, fight, SCENE.boxes, { memberId: reaver.id, x: reaver.x, z: reaver.z });
    expect(r.status).toBe("fired");
    expect(reaver.hp01).toBeCloseTo(0.4, 5);
    expect(state.cycles.get(treb.id)!.readyAt).toBe(0);
  });

  test("ready fires on the click; the circle runs the roster's real cycle", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const bulwark = member(fight, 0);
    isolate(fight, { [bulwark.id]: { x: -8, z: -900 } }); // 880 m from the Trebuchet seat — outside its 800 m dead zone (owner, Nov 12 2026)
    const r = designate(state, fight, SCENE.boxes, { memberId: bulwark.id, x: bulwark.x, z: bulwark.z });
    expect(r.status).toBe("fired");
    // Trebuchet at the impact point: the DESIGNATED center damage
    // (owner, Nov 2 2026) — 0.75, leaving a full-health troop at 25.
    expect(bulwark.hp01).toBeCloseTo(0.25, 5);
    expect(state.cycles.get(treb.id)!.readyAt).toBe(TREB_CYCLE);
    expect(seatReadyIn(state, treb, TREB_CYCLE / 2)).toBe(TREB_CYCLE / 2);
    expect(seatReadyFraction(state, treb, TREB_CYCLE / 2)).toBeCloseTo(0.5, 5);
    expect(seatReadyFraction(state, treb, TREB_CYCLE)).toBe(1);
    // The depot paid the per-shot price (trebuchet 9): 50 → 41.
    expect(state.supply.get("bk-mine-1")!.ledger.frontStockpile).toBe(41);
  });

  test("a click while circling QUEUES — the shot fires at that target when ready", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const first = member(fight, 0);
    const second = member(fight, 1);
    isolate(fight, { [first.id]: { x: -8, z: -900 }, [second.id]: { x: -40, z: -900 } }); // ~880 m out — outside the Trebuchet's 800 m dead zone
    designate(state, fight, SCENE.boxes, { memberId: first.id, x: first.x, z: first.z });
    const r = designate(state, fight, SCENE.boxes, { memberId: second.id, x: second.x, z: second.z });
    expect(r.status).toBe("queued");
    fight.t = 10;
    stepOptics(state, fight, SCENE.boxes);
    expect(second.hp01).toBe(1); // the circle still runs — nothing fired
    fight.t = TREB_CYCLE;
    stepOptics(state, fight, SCENE.boxes);
    expect(second.hp01).toBeCloseTo(0.25, 5); // fired at the clicked target
    expect(state.cycles.get(treb.id)!.queued).toBeNull();
    expect(state.cycles.get(treb.id)!.readyAt).toBe(2 * TREB_CYCLE);
  });

  test("a queued shot tracks its body while the body lives", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const first = member(fight, 0);
    const second = member(fight, 1);
    isolate(fight, { [first.id]: { x: -8, z: -900 }, [second.id]: { x: -40, z: -900 } }); // ~880 m out — outside the Trebuchet's 800 m dead zone
    designate(state, fight, SCENE.boxes, { memberId: first.id, x: first.x, z: first.z });
    designate(state, fight, SCENE.boxes, { memberId: second.id, x: second.x, z: second.z });
    second.x += 6; // the body moves before the circle completes
    fight.t = TREB_CYCLE;
    stepOptics(state, fight, SCENE.boxes);
    // Full price at the body's new position (falloff 1) — not the
    // 0.7 ring the stale point would have paid.
    expect(second.hp01).toBeCloseTo(0.25, 5);
  });

  test("a second click replaces the seat's standing order", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const a = member(fight, 0);
    const b = member(fight, 1);
    const c = member(fight, 2);
    isolate(fight, { [a.id]: { x: -8, z: -900 }, [b.id]: { x: -40, z: -900 }, [c.id]: { x: 30, z: -920 } }); // all ~880-900 m out — outside the Trebuchet's 800 m dead zone
    designate(state, fight, SCENE.boxes, { memberId: a.id, x: a.x, z: a.z });
    designate(state, fight, SCENE.boxes, { memberId: b.id, x: b.x, z: b.z });
    designate(state, fight, SCENE.boxes, { memberId: c.id, x: c.x, z: c.z });
    fight.t = TREB_CYCLE;
    stepOptics(state, fight, SCENE.boxes);
    expect(b.hp01).toBe(1); // replaced before it ever fired
    expect(c.hp01).toBeLessThan(1); // the last click is the order that stands
  });

  test("splash rides the house falloff ladder", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const a = member(fight, 0);
    const b = member(fight, 1);
    isolate(fight, { [a.id]: { x: -8, z: -900 }, [b.id]: { x: -3, z: -900 } }); // 5 m apart, 880 m out — outside the dead zone
    designate(state, fight, SCENE.boxes, { memberId: a.id, x: a.x, z: a.z });
    expect(a.hp01).toBeCloseTo(0.25, 5);
    expect(b.hp01).toBeCloseTo(1 - 0.75 * 0.7, 5); // designated center 0.75 x falloff(5) = 0.7
  });
});

describe("the refusals answer plainly", () => {
  test("no optics, no designation — and the Eye never fires", () => {
    const { state, fight } = setup();
    state.on = false;
    selectOpticsSeat(state, GODS_EYE_SEAT_ID);
    const m = member(fight, 0);
    const r = designate(state, fight, SCENE.boxes, { memberId: m.id, x: m.x, z: m.z });
    expect(r).toEqual({ status: "refused", reason: "optics-off" });
    expect(m.hp01).toBe(1);
  });

  test("an unseated turret takes no commanded shot — there is nothing to select", () => {
    // Re-struck with the four-seat ruling: the EMP stands on my own
    // bunker but holds no seat, so selecting its box selects nothing
    // and the click answers with the plain no-selection refusal.
    const { state, fight } = setup();
    selectOpticsSeat(state, "gt-bk-mine-2-1"); // the EMP's standing box
    expect(state.selectedId).toBeNull();
    const m = member(fight, 0);
    const r = designate(state, fight, SCENE.boxes, { memberId: m.id, x: m.x, z: m.z });
    expect(r).toEqual({ status: "refused", reason: "no-selection" });
  });

  test("an unfed depot refuses the designation — no queue on a silent gun", () => {
    const poor = {
      ...BEACHHEAD,
      bunkers: BEACHHEAD.bunkers.map((b) => (b.id === "bk-mine-1" ? { ...b, depot: 5 } : b)),
    } as unknown as Beachhead;
    const state = createOpticsState(SCENE, poor, ME);
    state.on = true;
    const fight = createFight(SCENE, "optics-poor");
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    expect(seatCanAfford(state, treb)).toBe(false); // 5 < 9 per shot
    selectOpticsSeat(state, treb.id);
    const m = member(fight, 0);
    const r = designate(state, fight, SCENE.boxes, { memberId: m.id, x: m.x, z: m.z });
    expect(r).toEqual({ status: "refused", reason: "no-feed" });
    expect(m.hp01).toBe(1);
  });

  test("a queued shot whose depot runs dry fires silent and keeps its circle", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const a = member(fight, 0);
    const b = member(fight, 1);
    isolate(fight, { [a.id]: { x: -8, z: -45 }, [b.id]: { x: -40, z: -45 } });
    designate(state, fight, SCENE.boxes, { memberId: a.id, x: a.x, z: a.z });
    designate(state, fight, SCENE.boxes, { memberId: b.id, x: b.x, z: b.z });
    state.supply.get("bk-mine-1")!.ledger.frontStockpile = 0; // the depot runs dry mid-circle
    fight.t = TREB_CYCLE;
    stepOptics(state, fight, SCENE.boxes);
    const evs = drainOpticsEvents(state);
    expect(evs.some((e) => e.type === "silent" && e.seatId === treb.id)).toBe(true);
    expect(b.hp01).toBe(1);
    expect(state.cycles.get(treb.id)!.readyAt).toBe(TREB_CYCLE); // it never fired — the circle stands ready
    expect(state.cycles.get(treb.id)!.queued).toBeNull();
  });
});

describe("THE BEARING READ (radar keystone, Nov 8 2026 — the spoke wheel's data seam)", () => {
  test("every seat answers in rail order; a fed, ready gun bears; the read fires NOTHING", () => {
    const { state, fight } = setup();
    const m = member(fight, 0);
    const rim = bearingWeapons(state, fight);
    expect(rim.map((b) => b.seatId)).toEqual(state.seats.map((s) => s.id));
    const treb = rim.find((b) => b.kind === "trebuchet")!;
    expect(treb.canBear).toBe(true);
    expect(treb.readyNow).toBe(true);
    expect(treb.reason).toBeNull();
    expect(m.hp01).toBe(1); // the read is a read: nobody fired
  });

  test("the read speaks designate()'s own reasons: goggle down → optics-off everywhere; starved depot → no-feed on the fed guns only", () => {
    const { state, fight } = setup();
    state.on = false;
    for (const b of bearingWeapons(state, fight)) {
      expect(b.canBear).toBe(false);
      expect(b.reason).toBe("optics-off");
    }
    state.on = true;
    const poor = {
      ...BEACHHEAD,
      bunkers: BEACHHEAD.bunkers.map((b) => (b.id === "bk-mine-1" ? { ...b, depot: 5 } : b)),
    } as unknown as Beachhead;
    const poorState = createOpticsState(SCENE, poor, ME);
    poorState.on = true;
    const rim = bearingWeapons(poorState, fight);
    expect(rim.find((b) => b.kind === "trebuchet")!.reason).toBe("no-feed");
    // the Eye is not depot-fed: it bears even over a starved depot
    expect(rim.find((b) => b.kind === "gods-eye")!.canBear).toBe(true);
  });
});

describe("the God's Eye", () => {
  test("strikes the designated body dead, then circles a full 90 s", () => {
    const { state, fight } = setup();
    selectOpticsSeat(state, GODS_EYE_SEAT_ID);
    const m = member(fight, 0);
    const far = member(fight, 1);
    isolate(fight, { [m.id]: { x: 10, z: 10 }, [far.id]: { x: 40, z: 10 } });
    const r = designate(state, fight, SCENE.boxes, { memberId: m.id, x: m.x, z: m.z });
    expect(r.status).toBe("fired");
    expect(m.state).toBe("dead");
    // SPLASH RULED (owner, Nov 2 2026): the strike is a 40 m bomb
    // now, not the 2.5 m lance of the first build — `far` stands
    // 30 m off and catches the falloff's 0.3 step: 2.50 x 0.3 = 0.75.
    expect(far.hp01).toBeCloseTo(0.25, 5);
    expect(state.cycles.get(GODS_EYE_SEAT_ID)!.readyAt).toBe(GODS_EYE_CYCLE_S);
    // A click inside the window queues; nothing strikes early.
    fight.t = 30;
    const r2 = designate(state, fight, SCENE.boxes, { memberId: far.id, x: far.x, z: far.z });
    expect(r2.status).toBe("queued");
    fight.t = 89.9;
    stepOptics(state, fight, SCENE.boxes);
    expect(far.hp01).toBeCloseTo(0.25, 5); // unstruck still — only splashed
    fight.t = 90;
    stepOptics(state, fight, SCENE.boxes);
    expect(far.state).toBe("dead");
  });

  test("a queued strike holds while the goggle is off — no optics, no fire, ever", () => {
    const { state, fight } = setup();
    selectOpticsSeat(state, GODS_EYE_SEAT_ID);
    const a = member(fight, 0);
    const b = member(fight, 1);
    isolate(fight, { [a.id]: { x: 10, z: 10 }, [b.id]: { x: 40, z: 10 } });
    designate(state, fight, SCENE.boxes, { memberId: a.id, x: a.x, z: a.z });
    fight.t = 30;
    designate(state, fight, SCENE.boxes, { memberId: b.id, x: b.x, z: b.z }); // queued
    state.on = false; // the goggle comes off before the circle completes
    fight.t = 90;
    stepOptics(state, fight, SCENE.boxes);
    // b already caught a's splash (30 m off: 2.50 x 0.3) when the
    // first strike landed; the QUEUED strike is what must not fire
    // in the dark — b's health stands exactly where the splash left it.
    expect(b.hp01).toBeCloseTo(0.25, 5); // the order stands, unspent — nothing fired in the dark
    state.on = true;
    stepOptics(state, fight, SCENE.boxes);
    expect(b.state).toBe("dead"); // and it executes with the lens back on
  });

  test("the Eye fires only when IT is the selected seat", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const m = member(fight, 0);
    designate(state, fight, SCENE.boxes, { memberId: m.id, x: m.x, z: m.z });
    const evs = drainOpticsEvents(state);
    expect(evs.some((e) => e.type === "eye-fired")).toBe(false);
    expect(state.cycles.get(GODS_EYE_SEAT_ID)!.readyAt).toBe(0);
  });

  test("the strike can be designated on a bare point", () => {
    const { state, fight } = setup();
    selectOpticsSeat(state, GODS_EYE_SEAT_ID);
    const m = member(fight, 0);
    isolate(fight, { [m.id]: { x: 12, z: 12 } });
    const r = designate(state, fight, SCENE.boxes, { memberId: null, x: 11, z: 11 });
    expect(r.status).toBe("fired");
    expect(m.state).toBe("dead"); // inside the beam's 2.5 m throat
  });
});

describe("the direct gun (Plasma Lance) — off the rail, on its own eyes", () => {
  test("prices its prey: heavy on armor, light on the swarm", () => {
    // The lance takes no designation (four-seat ruling), so its prey
    // math is priced through the gun itself — turretShoot, the same
    // seam its autonomous fire runs: the roster's prey table, applied
    // by the gun, unchanged by the rail's ruling.
    const { fight } = setup();
    const lanceSeat = { x: -60, z: 0, kind: "plasma-lance" as const };
    const bulwark = member(fight, 0);
    isolate(fight, { [bulwark.id]: { x: -60, z: -30 } });
    turretShoot(fight, lanceSeat, bulwark, bulwark.x, bulwark.z, []);
    expect(bulwark.hp01).toBeCloseTo(1 - 9 * 0.08 * 1, 5); // prey 1 vs bulwark
  });

  test("concrete between the GUN and the target prices the shot at zero", () => {
    const fight = createFight(SCENE, "optics-los");
    const lanceSeat = { x: -60, z: 0, kind: "plasma-lance" as const };
    const target = member(fight, 0);
    isolate(fight, { [target.id]: { x: -60, z: -30 } });
    const wall: GroundBox = { id: "w", kind: "bunker", cx: -60, cz: -15, hw: 5, hd: 3, height: 4, tex: 0 };
    const open = turretShoot(fight, lanceSeat, target, target.x, target.z, []);
    expect(open).toBeGreaterThan(0);
    target.hp01 = 1;
    target.state = "advance";
    const blocked = turretShoot(fight, lanceSeat, target, target.x, target.z, [wall]);
    expect(blocked).toBe(0);
    expect(target.hp01).toBe(1);
  });
});

describe("fresh fights", () => {
  test("resetOpticsCycles starts every circle full and clears queues", () => {
    const { state, fight } = setup();
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(state, treb.id);
    const a = member(fight, 0);
    const b = member(fight, 1);
    isolate(fight, { [a.id]: { x: -8, z: -45 }, [b.id]: { x: -40, z: -45 } });
    designate(state, fight, SCENE.boxes, { memberId: a.id, x: a.x, z: a.z });
    designate(state, fight, SCENE.boxes, { memberId: b.id, x: b.x, z: b.z });
    resetOpticsCycles(state);
    const cyc = state.cycles.get(treb.id)!;
    expect(cyc.readyAt).toBe(0);
    expect(cyc.queued).toBeNull();
    expect(seatReadyFraction(state, treb, 0)).toBe(1);
    expect(opticsSeat(state, treb.id)?.kind).toBe("trebuchet");
  });
});

// ---- MID-SESSION SEAT SYNC (Nov 14 2026 — the turret-deploy fix) ----
// The owner deployed a Thunder on his home ground and Optics read it
// NOT HERE: the rail's seats were derived once, at entry, from a
// scene the mid-session deploy never joined. syncOpticsSeats is the
// rail's half of the seam fix: seats reconcile BY ID against the
// live scene, so a late-joining gun seats in the same session and a
// standing gun's cycle survives the sync.
describe("mid-session seat sync (Nov 14 2026)", () => {
  const gpThunder = (): GroundBox => ({
    id: "gp-pt-thunder", kind: "turret", cx: 4, cz: -9.5, hw: 0.85, hd: 0.85,
    height: 2, tex: 0, bunkerId: "bk-mine-1", kitKind: "thunder-turret",
  });
  const localScene = (extra: GroundBox[] = []): GroundScene => ({ ...SCENE, boxes: [...BOXES, ...extra] });

  test("a thunder fielded mid-session gains its seat; the missing card clears", () => {
    const scene = localScene();
    const state = createOpticsState(scene, BEACHHEAD, ME);
    expect(missingRailKinds(state)).toContain("thunder-turret");
    scene.boxes.push(gpThunder());
    expect(syncOpticsSeats(state, scene, BEACHHEAD, ME)).toBe(true);
    const seat = opticsSeat(state, "gp-pt-thunder");
    expect(seat?.kind).toBe("thunder-turret");
    expect(missingRailKinds(state)).not.toContain("thunder-turret");
    expect(state.cycles.has("gp-pt-thunder")).toBe(true);
    expect(state.supply.has("bk-mine-1")).toBe(true);
  });

  test("a standing seat keeps its object and its cycle across a sync", () => {
    const scene = localScene();
    const state = createOpticsState(scene, BEACHHEAD, ME);
    const treb = state.seats.find((s) => s.kind === "trebuchet")!;
    state.cycles.get(treb.id)!.readyAt = 42;
    scene.boxes.push(gpThunder());
    syncOpticsSeats(state, scene, BEACHHEAD, ME);
    expect(state.seats.find((s) => s.id === treb.id)).toBe(treb);
    expect(state.cycles.get(treb.id)?.readyAt).toBe(42);
    expect(syncOpticsSeats(state, scene, BEACHHEAD, ME)).toBe(false);
  });

  test("a taken-off turret loses its seat, its cycle, and the selection; the Eye never moves", () => {
    const scene = localScene([gpThunder()]);
    const state = createOpticsState(scene, BEACHHEAD, ME);
    state.selectedId = "gp-pt-thunder";
    scene.boxes = scene.boxes.filter((b) => b.id !== "gp-pt-thunder");
    expect(syncOpticsSeats(state, scene, BEACHHEAD, ME)).toBe(true);
    expect(opticsSeat(state, "gp-pt-thunder")).toBeNull();
    expect(state.cycles.has("gp-pt-thunder")).toBe(false);
    expect(state.selectedId).toBeNull();
    expect(missingRailKinds(state)).toContain("thunder-turret");
    expect(state.seats[state.seats.length - 1]?.id).toBe(GODS_EYE_SEAT_ID);
  });

  test("a building gun's seat stands down when its build completes", () => {
    const building = { ...gpThunder(), buildProgress: 0.4 };
    const scene = localScene([building]);
    const state = createOpticsState(scene, BEACHHEAD, ME);
    expect(opticsSeat(state, "gp-pt-thunder")?.building).toBe(true);
    const doneScene = localScene([{ ...gpThunder() }]);
    expect(syncOpticsSeats(state, doneScene, BEACHHEAD, ME)).toBe(true);
    expect(opticsSeat(state, "gp-pt-thunder")?.building).toBe(false);
  });
});

// THE OPTICS STRIKE TOPS UP TOO (turret-fire, Nov 18 2026): the rail
// and the auto layer share one supply map; a rail gun fed from a
// hauled store stocked after fielding gains the growth on sync —
// and a bunker depot, struck from the bunker's own book, never does.
describe("the optics feed strike tops up from a stocked store", () => {
  const KEY = "st:supply-1";
  const feedScene = (): GroundScene => ({
    boxes: [turretBox("gp-rail-1", "trebuchet", 5, 5, KEY)],
    spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
    door: { x: 0, z: 125 },
    bunkerCount: 4,
    turretCount: 1,
    rockCount: 0,
    demo: false,
  });
  test("a trebuchet on a supply key: struck 0 at fielding, 500 after the stock sync", () => {
    const scene = feedScene();
    const state = createOpticsState(scene, BEACHHEAD, ME, new Map([[KEY, 0]]));
    expect(state.supply.get(KEY)?.ledger.frontStockpile).toBe(0);
    syncOpticsSeats(state, scene, BEACHHEAD, ME, new Map([[KEY, 500]]));
    expect(state.supply.get(KEY)?.ledger.frontStockpile).toBe(500);
  });
  test("a bunker depot keeps its entry strike — no top-up machinery touches it", () => {
    const state = createOpticsState(SCENE, BEACHHEAD, ME);
    const before = state.supply.get("bk-mine-1")?.ledger.frontStockpile;
    syncOpticsSeats(state, SCENE, BEACHHEAD, ME, new Map([["bk-mine-1", 9999]]));
    expect(state.supply.get("bk-mine-1")?.ledger.frontStockpile).toBe(before);
  });
});
