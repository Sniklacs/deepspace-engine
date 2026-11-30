// ground-turret-auto.test.ts — THE GUNS SHOOT FOR THEMSELVES
// (owner, Nov 3 2026), pinned: the player's own standing turrets in
// the ground view engage the fight on their own clocks — roster
// range and rate, the fight's own turretShoot for the shot, the
// Supply Law gate on their own bunker's depot. Fed fires and
// damages; unfed never fires; range and line of sight are honest;
// clocks are sporadic, never a shared volley; the one depot book is
// shared with the goggle's commanded fire.
import { describe, expect, test } from "bun:test";
import { TURRETS, type Beachhead, type Bunker } from "../war/beachheads";
import { turretFeedPerShot, turretFeedState } from "../supply-runs";
import { createFight, turretShoot, type FightState } from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";
import {
  createOpticsState,
  designate,
  selectOpticsSeat,
  type OpticsState,
} from "./ground-optics";
import {
  autoTurretCycleS,
  createTurretAutoState,
  drainTurretAutoEvents,
  isAutoGunKind,
  stepTurretAuto,
  syncTurretAuto,
  type TurretAutoEvent,
  type TurretAutoState,
} from "./ground-turret-auto";
import type { FightTurretSupply } from "./ground-fight";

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

function turretBox(
  id: string,
  kind: string,
  cx: number,
  cz: number,
  bunkerId: string,
  buildProgress?: number,
): GroundBox {
  return {
    id, kind: "turret", cx, cz, hw: 0.85, hd: 0.85, height: 2, tex: 0, bunkerId, kitKind: kind,
    ...(buildProgress !== undefined ? { buildProgress } : {}),
  };
}

function sceneOf(boxes: GroundBox[]): GroundScene {
  return {
    boxes,
    spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
    door: { x: 0, z: 125 },
    bunkerCount: 1,
    turretCount: boxes.length,
    rockCount: 0,
    demo: false,
  };
}

function beachheadOf(bunkers: Bunker[]): Beachhead {
  return {
    id: "bh-auto", name: "Auto", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers,
  } as unknown as Beachhead;
}

interface Rig {
  auto: TurretAutoState;
  supply: Map<string, FightTurretSupply>;
  fight: FightState;
  scene: GroundScene;
}

function rig(boxes: GroundBox[], bunkers: Bunker[]): Rig {
  const scene = sceneOf(boxes);
  const bh = beachheadOf(bunkers);
  const supply = new Map<string, FightTurretSupply>();
  const auto = createTurretAutoState(scene, bh, ME, supply);
  const fight = createFight(scene, "auto-test");
  return { auto, supply, fight, scene };
}

/** Keep only member `keep` alive, standing at (x, z); the rest fall. */
function onlyMember(f: FightState, keep: number, x: number, z: number) {
  f.members.forEach((m, i) => {
    if (i === keep) {
      m.x = x;
      m.z = z;
    } else {
      m.state = "dead";
      m.hp01 = 0;
    }
  });
  return f.members[keep];
}

/** Step the fight clock in 0.05 s grains, collecting fired/silent
 *  events with the fight time at which each landed. */
function run(
  r: Rig,
  seconds: number,
  stopWhen?: (evs: Array<TurretAutoEvent & { at: number }>) => boolean,
): Array<TurretAutoEvent & { at: number }> {
  const out: Array<TurretAutoEvent & { at: number }> = [];
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    r.fight.t += 0.05;
    stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes);
    for (const ev of drainTurretAutoEvents(r.auto)) out.push({ ...ev, at: r.fight.t });
    if (stopWhen && stopWhen(out)) break;
  }
  return out;
}

const firedBy = <E extends TurretAutoEvent>(evs: readonly E[], id: string): Array<Extract<E, { type: "fired" }>> =>
  evs.filter((e): e is Extract<E, { type: "fired" }> => e.type === "fired" && e.turretId === id);

describe("the set and the rates", () => {
  test("the ruled cycle table: roster numbers, chaingun on the exchange tick", () => {
    // The owner's designations (Nov 2 2026) — the ONE place they live
    // is the roster; the ground reads them, never re-strikes them.
    expect(TURRETS.trebuchet.cycleS).toBe(60);
    expect(TURRETS["thunder-turret"].cycleS).toBe(52);
    expect(TURRETS["rocket-turret"].cycleS).toBe(45);
    expect(TURRETS["plasma-lance"].cycleS).toBe(4);
    expect(autoTurretCycleS("trebuchet")).toBe(60);
    expect(autoTurretCycleS("thunder-turret")).toBe(52);
    expect(autoTurretCycleS("rocket-turret")).toBe(45);
    expect(autoTurretCycleS("plasma-lance")).toBe(4);
    expect(autoTurretCycleS("chaingun")).toBeCloseTo(0.28, 10);
  });

  test("auto guns are the real guns; fields, service pieces and the sky gun stand down", () => {
    for (const k of ["chaingun", "plasma-lance", "thunder-turret", "rocket-turret", "trebuchet"] as const) {
      expect(isAutoGunKind(k)).toBe(true);
    }
    for (const k of ["flak-turret", "emp-turret", "graviton-turret", "longeye-post", "supply-turret", "targeting-array", "radar-tower", "aegis-interceptor"] as const) {
      expect(isAutoGunKind(k)).toBe(false);
    }
  });

  test("the state seats only the player's own guns — enemy kit and builders stand silent", () => {
    const boxes = [
      turretBox("gt-bk1-0", "chaingun", 0, 0, "bk-1"),
      turretBox("gt-bk2-0", "trebuchet", 60, -20, "bk-2"), // enemy bunker
      turretBox("gt-bk1-1", "emp-turret", 4, 0, "bk-1"), // field piece — no gun
      turretBox("gt-bk1-2", "thunder-turret", -4, 0, "bk-1", 0.5), // still building
    ];
    const r = rig(boxes, [bunker("bk-1", ME, 40), bunker("bk-2", "chorus", 40)]);
    const ids = r.auto.turrets.map((t) => t.id);
    expect(ids.includes("gt-bk1-0")).toBe(true);
    expect(ids.includes("gt-bk2-0")).toBe(false);
    expect(ids.includes("gt-bk1-1")).toBe(false);
    const building = r.auto.turrets.find((t) => t.id === "gt-bk1-2");
    expect(building?.building).toBe(true);
    // The building gun never fires, even with prey in reach.
    onlyMember(r.fight, 0, 0, -30);
    const evs = run(r, 130);
    expect(firedBy(evs, "gt-bk1-2").length).toBe(0);
    expect(firedBy(evs, "gt-bk1-0").length).toBeGreaterThan(0); // the chaingun worked meanwhile
  });
});

describe("fed guns fire — and the depot pays", () => {
  test("plasma lance: fires on its 4 s cycle, prices by the roster pencil, debits its own depot", () => {
    const boxes = [turretBox("gt-bk2-0", "plasma-lance", -60, 0, "bk-2")];
    const r = rig(boxes, [bunker("bk-2", ME, 30)]);
    const m = onlyMember(r.fight, 0, -30, 0); // a bulwark, 30 m out, clear line
    const evs = run(r, 12);
    const shots = firedBy(evs, "gt-bk2-0");
    expect(shots.length).toBeGreaterThan(1);
    // First shot inside its first cycle; the gap rides the jittered cycle.
    expect(shots[0].at).toBeLessThan(4 + 0.05); // ≤ first cycle + one step grain (declared matchers only — see graphics-quality.test.ts)
    const gap = shots[1].at - shots[0].at;
    expect(gap).toBeGreaterThan(4 * 0.9 - 0.05);
    expect(gap).toBeLessThan(4 * 1.1 + 0.05);
    // The pencil: power 9 × 0.08 × prey(bulwark) 1.0 = 0.72 per hit.
    expect(shots[0].dmg).toBeCloseTo(0.72, 10);
    expect(m.hp01).toBeCloseTo(Math.max(0, 1 - 0.72 * shots.length), 6);
    // The depot paid the per-shot price for every shot — and only those.
    const ledger = r.supply.get("bk-2")!.ledger;
    expect(ledger.frontStockpile).toBe(30 - turretFeedPerShot("plasma-lance") * shots.length);
  });

  test("chaingun: exchange-tick cadence, jittered, eating 5 a shot", () => {
    const boxes = [turretBox("gt-bk4-0", "chaingun", 60, 40, "bk-4")];
    const r = rig(boxes, [bunker("bk-4", ME, 500)]);
    onlyMember(r.fight, 0, 60, 10); // bulwark 30 m out (prey 0.15 — it lives through the window)
    const evs = run(r, 3.2);
    const shots = firedBy(evs, "gt-bk4-0");
    expect(shots.length).toBeGreaterThan(7);
    for (let i = 1; i < shots.length; i++) {
      const gap = shots[i].at - shots[i - 1].at;
      expect(gap).toBeGreaterThan(0.28 * 0.68); // jittered cycle, 0.05 s step grain
      expect(gap).toBeLessThan(0.28 * 1.32 + 0.01);
    }
    expect(r.supply.get("bk-4")!.ledger.frontStockpile).toBe(500 - 5 * shots.length);
  });

  test("thresher: one event, one salvo — four rockets of designated damage", () => {
    const boxes = [turretBox("gt-bk5-0", "rocket-turret", -30, 60, "bk-5")];
    const r = rig(boxes, [bunker("bk-5", ME, 60)]);
    const m = onlyMember(r.fight, 2, -30, -120); // a reaver, dead center of the aim, 180 m out — outside the Thresher's 150 m dead zone (owner, Nov 12 2026)
    const evs = run(r, 50, (e) => firedBy(e, "gt-bk5-0").length >= 1);
    const shots = firedBy(evs, "gt-bk5-0");
    expect(shots.length).toBe(1); // ONE bank event — the salvo is one shot
    expect(shots[0].dmg).toBeCloseTo(4 * 0.15, 10); // 4 rockets × 15, on the falloff's center
    expect(m.hp01).toBeCloseTo(1 - 0.6, 10);
  });
});

describe("the Supply Law", () => {
  test("an unfed gun never fires: no damage, one silence told, the book counts it", () => {
    const boxes = [turretBox("gt-bk3-0", "chaingun", 30, 10, "bk-3")];
    const r = rig(boxes, [bunker("bk-3", ME, 0)]); // dry depot
    const m = onlyMember(r.fight, 2, 30, -10); // a reaver 20 m away, in the open
    const evs = run(r, 30);
    expect(firedBy(evs, "gt-bk3-0").length).toBe(0);
    expect(m.hp01).toBe(1);
    expect(evs.filter((e) => e.type === "silent" && e.turretId === "gt-bk3-0").length).toBe(1);
    const book = r.supply.get("bk-3")!.book;
    const st = turretFeedState(book, "gt-bk3-0", "chaingun");
    expect(st.shotsFired).toBe(0);
    expect(st.shotsSilenced).toBeGreaterThan(0);
  });

  test("drain the depot and the gun falls silent mid-fight", () => {
    const boxes = [turretBox("gt-bk6-0", "chaingun", 120, -60, "bk-6")];
    const r = rig(boxes, [bunker("bk-6", ME, 12)]); // 12 units: two 5-feed shots, then dry
    const m = onlyMember(r.fight, 0, 120, -30); // bulwark — survives both hits
    const evs = run(r, 20);
    const shots = firedBy(evs, "gt-bk6-0");
    expect(shots.length).toBe(2);
    expect(r.supply.get("bk-6")!.ledger.frontStockpile).toBe(2);
    expect(evs.filter((e) => e.type === "silent").length).toBe(1);
    expect(m.hp01).toBeCloseTo(1 - 2 * 6 * 0.08 * 0.15, 6); // exactly two shots of damage, no more
  });

  test("one book per bunker: commanded and autonomous fire draw the same depot", () => {
    const boxes = [
      turretBox("gt-bk1-0", "trebuchet", 8, -20, "bk-1"),
      turretBox("gt-bk1-1", "thunder-turret", -8, -20, "bk-1"),
    ];
    const scene = sceneOf(boxes);
    const bh = beachheadOf([bunker("bk-1", ME, 50)]);
    const optics: OpticsState = createOpticsState(scene, bh, ME);
    optics.on = true;
    const supply = optics.supply;
    const auto = createTurretAutoState(scene, bh, ME, supply);
    const fight = createFight(scene, "auto-shared");
    // A cluster under both guns, ~980 m out — outside the
    // Trebuchet's 800 m and the Thunder's 400 m DEAD ZONES (owner,
    // Nov 12 2026), inside both ranges. Kills never end the phase
    // mid-test.
    fight.members.forEach((m, i) => {
      m.x = i * 4 - 8;
      m.z = -1000;
    });
    const m = fight.members[2];
    // The commanded trebuchet shot (the goggle) pays 9 from bk-1.
    const seat = optics.seats.find((s) => s.kind === "trebuchet")!;
    selectOpticsSeat(optics, seat.id);
    const res = designate(optics, fight, scene.boxes, { memberId: m.id, x: m.x, z: m.z });
    expect(res.status).toBe("fired");
    expect(supply.get("bk-1")!.ledger.frontStockpile).toBe(50 - turretFeedPerShot("trebuchet"));
    // The autonomous thunder fires from the SAME book (the auto
    // trebuchet may also speak in the window — the identity below
    // counts every shot the one book paid for, from both layers).
    const r: Rig = { auto, supply, fight, scene };
    run(r, 60, (e) => firedBy(e, "gt-bk1-1").length >= 1);
    const book = supply.get("bk-1")!.book;
    const trebShots = turretFeedState(book, "gt-bk1-0", "trebuchet").shotsFired;
    const thunderShots = turretFeedState(book, "gt-bk1-1", "thunder-turret").shotsFired;
    expect(trebShots).toBeGreaterThan(0); // the commanded shot is in this book
    expect(thunderShots).toBe(1);
    expect(supply.get("bk-1")!.ledger.frontStockpile).toBe(
      50 - turretFeedPerShot("trebuchet") * trebShots - turretFeedPerShot("thunder-turret") * thunderShots,
    );
  });
});

describe("range and line of sight are honest", () => {
  test("out of range is untouched — the chaingun's 400 m ends where the roster says", () => {
    const boxes = [turretBox("gt-bk4-0", "chaingun", 60, 40, "bk-4")];
    const r = rig(boxes, [bunker("bk-4", ME, 500)]);
    const m = onlyMember(r.fight, 0, 560, 40); // 500 m out — beyond 400
    const evs = run(r, 10);
    expect(firedBy(evs, "gt-bk4-0").length).toBe(0);
    expect(m.hp01).toBe(1);
    expect(r.supply.get("bk-4")!.ledger.frontStockpile).toBe(500); // nothing spent on air
  });

  test("the trebuchet reaches 4,828 m — and not a meter past it", () => {
    const boxes = [turretBox("gt-bk7-0", "trebuchet", 8, -20, "bk-7")];
    const r = rig(boxes, [bunker("bk-7", ME, 100)]);
    const m = onlyMember(r.fight, 0, 8 + 4800, -20); // 4,800 m — inside the ruled reach
    const evs = run(r, 70, (e) => firedBy(e, "gt-bk7-0").length >= 1);
    expect(firedBy(evs, "gt-bk7-0").length).toBe(1);
    // The designated shell: 75 at center — a plain troop stands at 25.
    expect(m.hp01).toBeCloseTo(0.25, 10);

    const r2 = rig(boxes, [bunker("bk-7", ME, 100)]);
    const m2 = onlyMember(r2.fight, 0, 8 + 4900, -20); // 4,900 m — past it
    const evs2 = run(r2, 130);
    expect(firedBy(evs2, "gt-bk7-0").length).toBe(0);
    expect(m2.hp01).toBe(1);
  });

  test("a direct gun holds its fire behind concrete; an arcing gun fires over it", () => {
    const wall: GroundBox = {
      id: "gb-wall", kind: "bunker", cx: -450, cz: 0, hw: 3, hd: 3, height: 3.2, tex: 0, bunkerId: "bk-x",
    };
    const boxes = [
      turretBox("gt-bk2-0", "plasma-lance", -600, 0, "bk-2"),
      turretBox("gt-bk8-0", "thunder-turret", -600, 300, "bk-8"),
      wall,
    ];
    const r = rig(boxes, [bunker("bk-2", ME, 200), bunker("bk-8", ME, 200)]);
    // Bulwark behind the wall from the lance (line crosses the wall,
    // 300 m out), 424 m from the thunder — outside its 400 m DEAD
    // ZONE (owner, Nov 12 2026), in plain reach of its arc.
    onlyMember(r.fight, 0, -300, 0);
    const evs = run(r, 60, (e) => firedBy(e, "gt-bk8-0").length >= 1);
    expect(firedBy(evs, "gt-bk2-0").length).toBe(0); // the lance never spent feed on concrete
    expect(firedBy(evs, "gt-bk8-0").length).toBe(1); // the thunder fired on the position
    expect(r.supply.get("bk-2")!.ledger.frontStockpile).toBe(200);
  });

  test("a gun fires OVER its own bunker — the mount never blocks its own muzzle (live-measured regression)", () => {
    // The scene's true geometry (traced from a live drive, Nov 4
    // 2026): emplaced kit stands on the bunker's apron, a step OFF
    // the bunker's footprint — here the chaingun at (0, 0), its own
    // bunker box centered (11.1, 10.6), hw 13.5 × hd 8.5, 5.6 m
    // tall: the gun point is outside the box (z face at 2.1), and
    // every lane to the field crosses the bunker. A containment-
    // only LOS rule left this gun silent for a whole live fight.
    const ownBunker: GroundBox = {
      id: "gb-bk-3", kind: "bunker", cx: 11.1, cz: 10.6, hw: 13.5, hd: 8.5, height: 5.6, tex: 0, bunkerId: "bk-3",
    };
    const boxes = [turretBox("gt-bk-3-0", "chaingun", 0, 0, "bk-3"), ownBunker];
    const r = rig(boxes, [bunker("bk-3", ME, 500)]);
    // ~155 m out, lane over the bunker's roof — staged east of the
    // original (60, 190) spot (train marriage, Nov 4 2026): the
    // height truth for this fight's key crests the northern lane
    // (a seeded hill at (0, 60) stands over the muzzle line), and
    // the terrain law now prices that honestly. The bunker
    // crossing — the pin's whole point — is unchanged.
    const m = onlyMember(r.fight, 0, 150, 40);
    const evs = run(r, 3.2);
    const shots = firedBy(evs, "gt-bk-3-0");
    expect(shots.length).toBeGreaterThan(3);
    expect(m.hp01).toBeLessThan(1);
    expect(r.supply.get("bk-3")!.ledger.frontStockpile).toBe(500 - 5 * shots.length);
  });

  test("an ENEMY bunker between the gun and the field still blocks — only the mount is spared", () => {
    const enemyBunker: GroundBox = {
      id: "gb-bk-9", kind: "bunker", cx: 11.1, cz: 10.6, hw: 13.5, hd: 8.5, height: 5.6, tex: 0, bunkerId: "bk-9",
    };
    const boxes = [turretBox("gt-bk-3-0", "chaingun", 0, 0, "bk-3"), enemyBunker];
    const r = rig(boxes, [bunker("bk-3", ME, 500), bunker("bk-9", "chorus", 0)]);
    const m = onlyMember(r.fight, 0, 60, 190);
    const evs = run(r, 3.2);
    expect(firedBy(evs, "gt-bk-3-0").length).toBe(0);
    expect(m.hp01).toBe(1);
    expect(r.supply.get("bk-3")!.ledger.frontStockpile).toBe(500);
  });

  test("the judge's contract: turretShoot honors the mount with a bunkerId, blocks without it", () => {
    const ownBunker: GroundBox = {
      id: "gb-bk-3", kind: "bunker", cx: 11.1, cz: 10.6, hw: 13.5, hd: 8.5, height: 5.6, tex: 0, bunkerId: "bk-3",
    };
    const boxes = [turretBox("gt-bk-3-0", "chaingun", 0, 0, "bk-3"), ownBunker];
    const r = rig(boxes, [bunker("bk-3", ME, 500)]);
    const m = onlyMember(r.fight, 0, 150, 40); // the land-open lane (see the regression pin above)
    const withMount = turretShoot(r.fight, { x: 0, z: 0, kind: "chaingun", bunkerId: "bk-3" }, m, m.x, m.z, boxes);
    expect(withMount).toBeGreaterThan(0);
    const hpAfter = m.hp01;
    const noMount = turretShoot(r.fight, { x: 0, z: 0, kind: "chaingun" }, m, m.x, m.z, boxes);
    expect(noMount).toBe(0);
    expect(m.hp01).toBe(hpAfter);
  });
});

describe("sporadic — never a shared volley clock", () => {
  test("two thunder turrets stagger their first shots and keep their own gaps", () => {
    const boxes = [
      turretBox("gt-bk1-0", "thunder-turret", -8, -20, "bk-1"),
      turretBox("gt-bk9-0", "thunder-turret", 8, -20, "bk-9"),
    ];
    const r = rig(boxes, [bunker("bk-1", ME, 300), bunker("bk-9", ME, 300)]);
    // A cluster in reach of both guns — ~500 m out, outside the
    // Thunder's 400 m DEAD ZONE, spread so splash alone never ends
    // the fight. Enough bodies to keep the fight alive.
    r.fight.members.forEach((m, i) => {
      m.x = (i - 2) * 12;
      m.z = -520;
    });
    const evs = run(r, 130);
    const a = firedBy(evs, "gt-bk1-0");
    const b = firedBy(evs, "gt-bk9-0");
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(0);
    expect(a[0].at).not.toBe(b[0].at); // no unison first volley
    for (const shots of [a, b]) {
      for (let i = 1; i < shots.length; i++) {
        const gap = shots[i].at - shots[i - 1].at;
        expect(gap).toBeGreaterThan(52 * 0.9 - 0.05);
        expect(gap).toBeLessThan(52 * 1.1 + 0.05);
      }
    }
  });

  test("a finished fight silences the ground: no fire after the win", () => {
    const boxes = [turretBox("gt-bk4-0", "chaingun", 60, 40, "bk-4")];
    const r = rig(boxes, [bunker("bk-4", ME, 500)]);
    onlyMember(r.fight, 0, 60, 10);
    r.fight.phase = "won";
    const evs = run(r, 5);
    expect(evs.length).toBe(0);
    expect(r.supply.get("bk-4")!.ledger.frontStockpile).toBe(500);
  });
});

// ---- MID-SESSION AUTO SYNC (Nov 14 2026 — the turret-deploy fix) ----
// The auto layer's other half of the seam fix: gun sets reconcile BY
// ID against the live scene, so a pack turret fielded while the
// player stands on the ground joins the layer in the same session,
// and a standing gun's clock/dry state survives the sync.
describe("mid-session auto sync (Nov 14 2026)", () => {
  function manual(boxes: GroundBox[]) {
    const bh = beachheadOf([bunker("bk-mine-1", ME, 50)]);
    const scene = sceneOf(boxes);
    const supply = new Map<string, FightTurretSupply>();
    const auto = createTurretAutoState(scene, bh, ME, supply);
    return { bh, scene, supply, auto };
  }

  test("a chaingun fielded mid-session joins the layer; its bunker's ledger is struck", () => {
    const { bh, scene, supply, auto } = manual([]);
    expect(auto.turrets.length).toBe(0);
    scene.boxes.push(turretBox("gp-pt-chaingun", "chaingun", 4, -9.5, "bk-mine-1"));
    expect(syncTurretAuto(auto, scene, bh, ME, supply)).toBe(true);
    expect(auto.turrets.map((t) => t.id)).toContain("gp-pt-chaingun");
    expect(supply.has("bk-mine-1")).toBe(true);
  });

  test("a standing gun keeps its object, shot count and dry state across a sync", () => {
    const { bh, scene, supply, auto } = manual([turretBox("gt-bk1-0", "chaingun", 0, 0, "bk-mine-1")]);
    const gun = auto.turrets[0];
    gun.shots = 3;
    gun.dry = true;
    scene.boxes.push(turretBox("gp-pt-rocket", "rocket-turret", 6, -9.5, "bk-mine-1"));
    expect(syncTurretAuto(auto, scene, bh, ME, supply)).toBe(true);
    expect(auto.turrets.find((t) => t.id === "gt-bk1-0")).toBe(gun);
    expect(gun.shots).toBe(3);
    expect(gun.dry).toBe(true);
    expect(syncTurretAuto(auto, scene, bh, ME, supply)).toBe(false);
  });

  test("a taken-off gun is struck from the layer", () => {
    const { bh, scene, supply, auto } = manual([turretBox("gp-pt-chaingun", "chaingun", 4, -9.5, "bk-mine-1")]);
    expect(auto.turrets.length).toBe(1);
    scene.boxes = [];
    expect(syncTurretAuto(auto, scene, bh, ME, supply)).toBe(true);
    expect(auto.turrets.length).toBe(0);
  });
});

// THE FEED STRIKE TOPS UP (turret-fire, Nov 18 2026): a gun fielded
// beside a supply turret is struck from the store AS IT STANDS at
// fielding — usually 0, because the player stocks AFTER planting.
// Stocking through the turret's card fills the save's store; the
// live depot must grow by the same amount in the same session, or
// the gun stands silent while its card reads FEEDING (Hans's Nov 15
// arrival-ground fight: the card said fed, nothing ever fired).
describe("the feed strike tops up when the store is stocked after fielding", () => {
  const KEY = "st:supply-1";
  function feedRig(store: number) {
    const scene = sceneOf([turretBox("gp-1", "chaingun", 0, 0, KEY)]);
    const bh = beachheadOf([]);
    const supply = new Map<string, FightTurretSupply>();
    const auto = createTurretAutoState(scene, bh, ME, supply, new Map([[KEY, store]]));
    return { scene, bh, supply, auto };
  }
  test("struck at the fielding count, then the card's stock lands in the same session", () => {
    const { scene, bh, supply, auto } = feedRig(0);
    expect(supply.get(KEY)?.ledger.frontStockpile).toBe(0);
    syncTurretAuto(auto, scene, bh, ME, supply, new Map([[KEY, 500]]));
    expect(supply.get(KEY)?.ledger.frontStockpile).toBe(500);
  });
  test("the top-up adds only the growth — spent shots are never refunded", () => {
    const { scene, bh, supply, auto } = feedRig(100);
    supply.get(KEY)!.ledger.frontStockpile = 40; // 60 spent in the fight
    syncTurretAuto(auto, scene, bh, ME, supply, new Map([[KEY, 300]]));
    expect(supply.get(KEY)?.ledger.frontStockpile).toBe(240);
  });
  test("a shrinking store never claws a live ledger back; a repeat sync is a no-op", () => {
    const { scene, bh, supply, auto } = feedRig(500);
    syncTurretAuto(auto, scene, bh, ME, supply, new Map([[KEY, 200]]));
    expect(supply.get(KEY)?.ledger.frontStockpile).toBe(500);
    syncTurretAuto(auto, scene, bh, ME, supply, new Map([[KEY, 500]]));
    expect(supply.get(KEY)?.ledger.frontStockpile).toBe(500);
  });
});
