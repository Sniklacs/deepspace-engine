// beam-turret.test.ts — THE BEAM TURRET (owner, Nov 23 2026:
// "put the beam turret in — we didn't draw it just to bank it —
// write it in"). Pins: the kind's registration (roster, unlock,
// pack, catalogue word, art); the mechanic's truth — a CONTINUOUS
// held ray, no projectile, that burns deeper the longer it holds
// and starts cold when the hold breaks; the Supply Law (one debit
// per lock, silence on a dry depot); and the ablative counter (the
// burn's word is "beam", and an ablative pool eats it first).
import { describe, expect, test } from "bun:test";
import {
  BEAM_BURN_PER_SEC,
  BEAM_HOLD_FACTOR,
  BEAM_RAMP_FULL_S,
  BEAM_RAMP_MAX,
  TURRETS,
  beamRampFactor,
  resolveTurretFire,
  type Beachhead,
  type Bunker,
} from "../war/beachheads";
import type { TroopType } from "../war/troops";
import { turretKindUnlocked } from "../defense-systems";
import { turretPackSpec } from "../turret-packs";
import { damageKindOf } from "../weapons";
import { turretWeaponKindFor } from "../war/field-effects";
import { turretInfo } from "../war/turret-info";
import { createFight, beamBurn, type FightTurretSupply, type FightVehicle } from "./ground-fight";
import type { GroundBox, GroundScene } from "./ground-model";
import {
  createTurretAutoState,
  drainTurretAutoEvents,
  isAutoGunKind,
  stepTurretAuto,
  type TurretAutoEvent,
} from "./ground-turret-auto";
import { turretFeedState } from "../supply-runs";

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
    id: "bh-beam", name: "Beam", worldId: "w", sectors: [], columns: [], columnSeq: 0,
    createdAt: 0, lastAdvanceAt: 0, bunkers,
  } as unknown as Beachhead;
}

describe("beam turret — the kind stands registered", () => {
  test("roster shape: a direct continuous weapon, the Lance's heavy sibling", () => {
    const spec = TURRETS["beam-turret"];
    expect(spec.weapon).toBe(true);
    expect(spec.sight).toBe("direct");
    expect(spec.cycleS).toBe(0); // continuous — no cycle, a hold
    expect(spec.power).toBe(9);
    expect(spec.minSize).toBe("bastion");
    expect(isAutoGunKind("beam-turret")).toBe(true);
  });

  test("unlock + pack + catalogue + info all carry the kind", () => {
    expect(turretKindUnlocked("beam-turret", 4)).toBe(false);
    expect(turretKindUnlocked("beam-turret", 5)).toBe(true);
    const pack = turretPackSpec("beam-turret");
    expect(pack).not.toBeNull();
    expect(pack!.name).toBe("Beam Turret");
    expect(pack!.buildMs).toBe(10 * 60_000);
    // The damage word is "beam" — the ablative counter's seam.
    expect(damageKindOf("beam-turret")).toBe("beam");
    expect(turretWeaponKindFor("beam-turret")).toBe("energy");
    const info = turretInfo("beam-turret");
    expect(info.classLabel).toBe("LINE OF SIGHT");
    expect(info.rows.some((r) => r.label === "BURNS")).toBe(true);
  });

  test("the ramp curve: cold at contact, full depth at BEAM_RAMP_FULL_S, flat past it", () => {
    expect(beamRampFactor(0)).toBe(1);
    expect(beamRampFactor(BEAM_RAMP_FULL_S)).toBe(BEAM_RAMP_MAX);
    expect(beamRampFactor(BEAM_RAMP_FULL_S * 10)).toBe(BEAM_RAMP_MAX);
    expect(beamRampFactor(BEAM_RAMP_FULL_S / 2)).toBeCloseTo(1 + (BEAM_RAMP_MAX - 1) / 2, 10);
  });
});

describe("beam turret — the assault judge prices the held ray", () => {
  const counts = (p: Partial<Record<TroopType, number>>): Record<TroopType, number> => ({
    bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0, ...p,
  });

  test("a fed beam contributes power × prey × BEAM_HOLD_FACTOR and eats its feed", () => {
    const b = bunker("bk", ME, 20);
    b.emplaced = [{ kind: "beam-turret", name: "Beam Turret" }];
    const fire = resolveTurretFire(b, counts({ bulwark: 4 }));
    expect(fire.beamFired).toBe(1);
    expect(fire.power).toBeCloseTo(9 * 1 * BEAM_HOLD_FACTOR, 10);
    expect(fire.debit).toBe(TURRETS["beam-turret"].feedPerFight);
    expect(fire.fired).toContain("Beam Turret");
  });

  test("a dry depot silences the lens — named, like every gun", () => {
    const b = bunker("bk", ME, 0);
    b.emplaced = [{ kind: "beam-turret", name: "Beam Turret" }];
    const fire = resolveTurretFire(b, counts({ bulwark: 4 }));
    expect(fire.beamFired).toBe(0);
    expect(fire.power).toBe(0);
    expect(fire.silent).toContain("Beam Turret");
  });
});

describe("beam turret — the ground burn", () => {
  function rig(depot = 100) {
    const boxes = [turretBox("beam-1", "beam-turret", 0, 0, "bk")];
    const scene = sceneOf(boxes);
    const bh = beachheadOf([bunker("bk", ME, depot)]);
    const supply = new Map<string, FightTurretSupply>();
    const auto = createTurretAutoState(scene, bh, ME, supply);
    const fight = createFight(scene, "beam-test");
    // One member stands in the open, 30 m out; the rest fall.
    const m = fight.members[0];
    fight.members.forEach((mm, i) => {
      if (i > 0) {
        mm.state = "dead";
        mm.hp01 = 0;
      }
    });
    m.x = 30;
    m.z = 0;
    m.vx = 0;
    m.vz = 0;
    // A deep test hull: the burn's ramp needs a target that lives
    // through a full 8 s hold (hp01 is a plain number to the judge).
    m.hp01 = 100;
    return { auto, supply, fight, scene, m };
  }

  function step(r: ReturnType<typeof rig>, seconds: number): TurretAutoEvent[] {
    const out: TurretAutoEvent[] = [];
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 0; i < steps; i++) {
      r.fight.t += 0.05;
      stepTurretAuto(r.auto, r.supply, r.fight, r.scene.boxes);
      out.push(...drainTurretAutoEvents(r.auto));
    }
    return out;
  }

  test("the auto layer fields the beam in its own pass, not the cycle set", () => {
    const r = rig();
    expect(r.auto.turrets).toHaveLength(0);
    expect(r.auto.beams).toHaveLength(1);
    expect(r.auto.beams[0].kind).toBe("beam-turret");
  });

  test("it locks and burns every step — and the burn deepens as the hold ages", () => {
    const r = rig();
    const early = step(r, 0.2).filter((e) => e.type === "beam");
    expect(early.length).toBeGreaterThan(0);
    const hpAfterEarly = r.m.hp01;
    expect(hpAfterEarly).toBeLessThan(100);
    // Hold for the full ramp, then compare a late tick's price
    // against an early tick's: same dt, deeper burn.
    const late = step(r, BEAM_RAMP_FULL_S).filter((e) => e.type === "beam");
    const earlyTick = early[0];
    const lateTick = late[late.length - 1];
    if (earlyTick.type !== "beam" || lateTick.type !== "beam") throw new Error("beam events expected");
    expect(lateTick.holdS).toBeGreaterThan(earlyTick.holdS);
    expect(lateTick.dmg).toBeGreaterThan(earlyTick.dmg * 2);
  });

  test("one lock = one feed debit, however long the ray holds", () => {
    const r = rig();
    step(r, 2);
    const book = r.supply.get("bk")!.book;
    expect(turretFeedState(book, "beam-1", "beam-turret").shotsFired).toBe(1);
  });

  test("the hold breaks when the target leaves the band — the next lock starts cold", () => {
    const r = rig();
    step(r, 1);
    expect(r.auto.beams[0].lock).not.toBeNull();
    r.m.x = 5000; // far past the beam's 1,609 m line
    const evs = step(r, 0.2).filter((e) => e.type === "beam");
    expect(evs).toHaveLength(0);
    expect(r.auto.beams[0].lock).toBeNull();
    expect(r.auto.beams[0].holdS).toBe(0);
  });

  test("a dry depot leaves the lens dark and says so once", () => {
    const r = rig(0);
    const evs = step(r, 0.5);
    expect(evs.filter((e) => e.type === "beam")).toHaveLength(0);
    expect(evs.filter((e) => e.type === "silent")).toHaveLength(1);
    expect(r.m.hp01).toBe(100);
  });

  test("beamBurn prices a tick directly: ramp × prey × dt, no projectile anywhere", () => {
    const r = rig();
    const cold = beamBurn(r.fight, { x: 0, z: 0, kind: "beam-turret", bunkerId: "bk" }, r.m, r.scene.boxes, null, 0, 0.1);
    expect(cold).toBeCloseTo(BEAM_BURN_PER_SEC * 1 * (TURRETS["beam-turret"].prey[r.m.kind] ?? 0) * 0.1, 10);
    const deep = beamBurn(r.fight, { x: 0, z: 0, kind: "beam-turret", bunkerId: "bk" }, r.m, r.scene.boxes, null, BEAM_RAMP_FULL_S, 0.1);
    expect(deep).toBeCloseTo(cold * BEAM_RAMP_MAX, 10);
  });

  test("ablative armor eats the burn first — the pool spends before the hull", () => {
    const r = rig();
    const veh: FightVehicle = {
      id: "buggy-1",
      kind: "buggy",
      x: 30,
      z: 0,
      vx: 0,
      vz: 0,
      hullUnits: 3,
      holder: "chorus",
      armorKind: "ablative",
      armorPoolUnits: 1, // 100 points of beam soak
    } as FightVehicle;
    r.fight.vehicles = [veh];
    // A full-ramp second of burn: 0.12 × 4 × 1 s = 0.48 units = 48
    // points — the pool (100) eats all of it; the hull never moves.
    const dealt = beamBurn(r.fight, { x: 0, z: 0, kind: "beam-turret", bunkerId: "bk" }, null, r.scene.boxes, veh, BEAM_RAMP_FULL_S, 1);
    expect(veh.hullUnits).toBe(3);
    expect(veh.armorPoolUnits).toBeLessThan(1);
    expect(dealt).toBe(0); // nothing reached the hull — the pool drank it
    // Burn the pool dry and keep holding: now the hull pays.
    veh.armorPoolUnits = 0.05;
    beamBurn(r.fight, { x: 0, z: 0, kind: "beam-turret", bunkerId: "bk" }, null, r.scene.boxes, veh, BEAM_RAMP_FULL_S, 1);
    expect(veh.hullUnits).toBeLessThan(3);
  });
});
