// SHIELDS — the pins (loadout-stage build, Nov 22 2026).
//
// Hans never ruled shields — the design was a pencil ("shield =
// equipment", spec §3) and pools at other scales. These tests pin
// the penciled truth this build stands on: a generator is a locker
// instance in its own fit seat, gated by class like a gun; its pool
// soaks BEFORE armor and hull in every machine judge; the kind tax
// prices pulse hardest and shrugs explosive; the Shear is only half
// eatable; the pool recharges out of combat and a collapsed pool
// stays down past the restart line; remnants raise half pool; the
// line builds generators whose recipes expand to their catalogue
// bills exactly; the fates carry a fitted generator off a wreck.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import {
  SHIELD_GENERATORS,
  SHIELD_KIND_TAX,
  shieldAbsorb,
  shieldClassAllowed,
  shieldGateLine,
  shieldGeneratorDef,
  shieldPoolMax,
  shieldSpend,
  shieldStep,
  type ShieldLiveState,
} from "./shields";
import { applyVehicleFit, ensureVehicleFits } from "./vehicle-loadouts";
import { buildWreck, ensureSalvage, grantSalvageGear, type ShipSalvageSnapshot } from "./salvage";
import { createBuggy, buggyTakeHit, BUGGY_HP_MAX } from "./ground/vehicles";
import { createShip, shipTakeHit, SHIP_HP_MAX } from "./ground/ship-flight";
import { applyBuggyFit, applyShipFit } from "./vehicle-loadouts";
import { SHIELD_RECIPES, billScale, expandParts, shieldRecipe, startShieldJob, resolveProductionJobs, buildBillForItem, ensureProduction } from "./production";
import { billSum } from "./production";
import { shipMassOf } from "./ship-mass";
import { shipLoadoutRead } from "./ship-loadout-read";
import { createFight, stepFight, turretShoot, type FightVehicle, type StepFightOpts } from "./ground/ground-fight";
import type { GroundScene, Pose } from "./ground/ground-model";
import { stageArtFor, stageLayersFor } from "./ship-stage";

const T0 = 1_700_000_000_000;
const MIN = 60_000;

function richState(): GameState {
  const s = newGame("ShieldTest", "draconians", T0);
  s.resources.warplate = 500;
  s.resources.embers = 500;
  s.resources.chipsets = 500;
  s.resources.plasma = 500;
  s.resources.alloys = 500;
  s.resources.supplies = 5000;
  return s;
}

function grantShield(s: GameState, ref: string, tier: number, remnant = false): string {
  return grantSalvageGear(s, { kind: "shield", ref, tier, qty: 1, remnant }).id;
}

describe("the catalogue", () => {
  test("three generators on the class grammar, pools on the soak scale", () => {
    expect(SHIELD_GENERATORS.map((g) => g.id)).toEqual(["shield-veil", "shield-aegis", "shield-bastion"]);
    expect(shieldGeneratorDef("shield-aegis")?.cls).toBe("medium");
    expect(shieldPoolMax("shield-aegis", 2)).toBe(300); // 150/tier — armor's soak scale
    expect(shieldPoolMax("shield-veil", 3)).toBe(300);
    expect(shieldPoolMax("shield-bastion", 1)).toBe(250);
    expect(shieldPoolMax("shield-aegis", 2, true)).toBe(150); // remnant: half pool
    expect(shieldPoolMax(null, 3)).toBe(0);
    expect(shieldPoolMax("shield-aegis", 0)).toBe(0);
  });

  test("class gates mirror the gun table", () => {
    expect(shieldClassAllowed("scout", "shield-veil")).toBe(true);
    expect(shieldClassAllowed("scout", "shield-aegis")).toBe(false);
    expect(shieldClassAllowed("bulwark", "shield-bastion")).toBe(true);
    expect(shieldClassAllowed("fatcat", "shield-bastion")).toBe(false);
    expect(shieldGateLine("ship", "scout", "shield-bastion")).toContain("LIGHT");
    expect(shieldGateLine("buggy", "scout", "shield-aegis")).toContain("LIGHT");
    expect(shieldGateLine("ship", "frigate", "shield-aegis")).toBeNull();
  });
});

describe("the pool judge", () => {
  test("the tax: pulse hardest, explosive shrugged, shear half-eatable", () => {
    const mk = (): ShieldLiveState => ({ shieldPoolPts: 1000, shieldMaxPts: 1000 });
    // 100 pts of pulse costs 150 pool; 100 of explosive costs 75.
    expect(shieldAbsorb(mk(), "pulse", 100).spent).toBe(150);
    expect(shieldAbsorb(mk(), "explosive", 100).spent).toBe(75);
    expect(shieldAbsorb(mk(), "kinetic", 100).spent).toBe(100);
    expect(SHIELD_KIND_TAX.pulse).toBeGreaterThan(SHIELD_KIND_TAX.explosive);
    // The Shear: only half her damage can be eaten at all.
    const shear = shieldAbsorb(mk(), "unspoken", 100);
    expect(shear.through).toBe(50);
    expect(shear.spent).toBe(50);
  });

  test("a collapsed pool eats nothing until it climbs past the restart line", () => {
    const st: ShieldLiveState = { shieldPoolPts: 100, shieldMaxPts: 100 };
    const eat = shieldAbsorb(st, "kinetic", 100);
    shieldSpend(st, eat.spent);
    expect(st.shieldPoolPts).toBe(0);
    expect(st.shieldCollapsed).toBe(true);
    expect(shieldAbsorb(st, "kinetic", 10).spent).toBe(0);
    // Quiet: the wait burns, then she climbs — still down at 20%.
    shieldStep(st, 10);
    expect(st.shieldPoolPts).toBe(0);
    shieldStep(st, 12); // 12 s of climb = 20 pts of 100
    expect(st.shieldPoolPts).toBeCloseTo(20, 0);
    expect(st.shieldCollapsed).toBe(true);
    shieldStep(st, 6); // 30 pts — past the quarter line
    expect(st.shieldCollapsed).toBe(false);
  });

  test("recharge fills her in a minute of quiet; a hit re-arms the wait", () => {
    const st: ShieldLiveState = { shieldPoolPts: 0, shieldMaxPts: 600, shieldCollapsed: true, shieldRegenWaitS: 10 };
    shieldStep(st, 10);
    expect(st.shieldPoolPts).toBe(0); // the wait burns first
    shieldStep(st, 60);
    expect(st.shieldPoolPts).toBe(600);
    const st2: ShieldLiveState = { shieldPoolPts: 300, shieldMaxPts: 600 };
    shieldSpend(st2, 0); // a hit landed (ate nothing past the bubble's edge)
    expect(st2.shieldRegenWaitS).toBeGreaterThan(0);
  });
});

describe("the fit seat", () => {
  test("fit moves the piece locker → seat; unfit returns it; the stamp prices the pool", () => {
    const s = richState();
    const id = grantShield(s, "shield-veil", 2);
    const r = applyVehicleFit(s, "buggy", { type: "fit-shield", itemId: id }, { atBase: true });
    expect(r.ok).toBe(true);
    const fit = ensureVehicleFits(s).buggy;
    expect(fit.shieldInstance?.ref).toBe("shield-veil");
    expect(ensureSalvage(s).gear.find((g) => g.id === id)).toBeUndefined();
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, s);
    expect(b.shieldMaxPts).toBe(200);
    expect(b.shieldPoolPts).toBe(200);
    const off = applyVehicleFit(s, "buggy", { type: "fit-shield", itemId: null }, { atBase: true });
    expect(off.ok).toBe(true);
    expect(ensureVehicleFits(s).buggy.shieldInstance).toBeNull();
    expect(ensureSalvage(s).gear.find((g) => g.id === id)).toBeDefined();
    applyBuggyFit(b, s);
    expect(b.shieldMaxPts).toBe(0);
  });

  test("the buggy refuses a MEDIUM generator in plain words", () => {
    const s = richState();
    const id = grantShield(s, "shield-aegis", 1);
    const r = applyVehicleFit(s, "buggy", { type: "fit-shield", itemId: id }, { atBase: true });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("LIGHT");
  });

  test("a preset cannot be saved over a fitted generator", () => {
    const s = richState();
    const id = grantShield(s, "shield-veil", 1);
    expect(applyVehicleFit(s, "buggy", { type: "fit-shield", itemId: id }, { atBase: true }).ok).toBe(true);
    const r = applyVehicleFit(s, "buggy", { type: "save-preset", name: "Shielded" }, { atBase: true });
    expect(r.ok).toBe(false);
  });
});

describe("the machine judges eat shield first", () => {
  test("buggy: the pool spends, the hull stands, until the pool dies", () => {
    const s = richState();
    const id = grantShield(s, "shield-veil", 1); // 100 pts
    applyVehicleFit(s, "buggy", { type: "fit-shield", itemId: id }, { atBase: true });
    const b = createBuggy(0, 0, 0);
    applyBuggyFit(b, s);
    const hull0 = b.hull01 ?? 1;
    buggyTakeHit(b, 50 / BUGGY_HP_MAX, "kinetic");
    expect(b.shieldPoolPts).toBe(50);
    expect(b.hull01).toBe(hull0);
    buggyTakeHit(b, 200 / BUGGY_HP_MAX, "kinetic");
    expect(b.shieldPoolPts).toBe(0);
    expect(b.hull01).toBeLessThan(hull0); // the overflow reached her
  });

  test("ship: pulse taxes the pool harder than the same kinetic hit", () => {
    const s = richState();
    const id = grantShield(s, "shield-veil", 3); // 300 pts — LIGHT rides the scout
    applyVehicleFit(s, "ship", { type: "fit-shield", itemId: id }, { atBase: true });
    const ship = createShip(0, 0, 0, "pilot-1");
    applyShipFit(ship, s);
    expect(ship.shieldMaxPts).toBe(300);
    ship.mode = "flying";
    ship.altitudeM = 0;
    const hull0 = ship.hull01;
    shipTakeHit(ship, 100 / SHIP_HP_MAX, "pulse");
    expect(ship.shieldPoolPts).toBe(150); // 100 dmg × 1.5 tax
    expect(ship.hull01).toBe(hull0);
  });

  test("an unshielded machine prices exactly as before", () => {
    const b = createBuggy(0, 0, 0);
    const hull0 = b.hull01 ?? 1;
    buggyTakeHit(b, 30 / BUGGY_HP_MAX, "kinetic");
    expect(b.hull01).toBeLessThan(hull0);
    expect(b.shieldMaxPts ?? 0).toBe(0);
  });
});

describe("the line builds her", () => {
  test("every shield recipe expands to its catalogue bill exactly", () => {
    for (const gen of SHIELD_GENERATORS) {
      const rec = SHIELD_RECIPES[gen.id];
      expect(rec).toBeDefined();
      expect(billSum(expandParts(rec.components), rec.raw)).toEqual(gen.bill);
      expect(rec.total).toEqual(gen.bill);
      const t2 = shieldRecipe(gen.id, 2)!;
      expect(t2.total).toEqual(billScale(gen.bill, 2));
    }
  });

  test("a built generator lands in the gear locker, tier and all", () => {
    const s = richState();
    ensureProduction(s).parts["power-cell"] = 5; // the recipe's components stand in stock
    const r = startShieldJob(s, "shield-veil", 2, T0);
    expect(r.ok).toBe(true);
    const landed = resolveProductionJobs(s, T0 + 12 * MIN + 1);
    expect(landed.length).toBe(1);
    const gear = ensureSalvage(s).gear.filter((g) => g.kind === "shield");
    expect(gear.length).toBe(1);
    expect(gear[0].tier).toBe(2);
    // and a remnant of her repairs at 40% of her build bill
    expect(buildBillForItem({ id: "x", kind: "shield", ref: "shield-veil", tier: 1, qty: 1, remnant: true })).toEqual(
      shieldGeneratorDef("shield-veil")!.bill,
    );
  });
});

describe("the wreck keeps her", () => {
  test("a fitted generator rides the scuttle snapshot into the manifest", () => {
    const snap: ShipSalvageSnapshot = {
      shipName: "Test",
      cls: "scout",
      chorus: false,
      mass: 40,
      gunKind: null,
      tier: 0,
      toolKind: null,
      rack: [],
      modifierLines: [],
      holdEmbers: 0,
      holdAlloys: 0,
      holdPlasma: 0,
      shieldInstance: { ref: "shield-aegis", tier: 2, remnant: false },
    };
    // The fates roll per death — across a spread of wrecks the
    // generator survives into SOME manifest, always as itself
    // (kind + tier intact), never as scrap or silence.
    let survivals = 0;
    for (let i = 0; i < 40; i++) {
      const wreck = buildWreck(`wreck-pin-${i}`, snap, { frame: "planet", beltIndex: null, x: 0, z: 0, ownerId: "o" }, T0);
      const shield = wreck.items.find((it) => it.kind === "shield");
      if (shield) {
        survivals += 1;
        expect(shield.ref).toBe("shield-aegis");
        expect(shield.tier).toBe(2);
      }
    }
    expect(survivals).toBeGreaterThan(5); // ~60% survive the 40/40/20 roll
  });
});

describe("the ground fight — a shield is a shield everywhere", () => {
  const SCENE: GroundScene = {
    boxes: [],
    spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
    door: { x: 0, z: 125 },
    bunkerCount: 0,
    turretCount: 0,
    rockCount: 0,
    demo: true,
  };

  test("turret fire prices the shield before the hull (strikeVehicle)", () => {
    const buggy: FightVehicle = {
      id: "buggy", kind: "buggy", x: 1000, z: 0, vx: 0, vz: 0,
      hullUnits: 3.0, holder: "enemy",
      shieldPoolUnits: 1.0, shieldMaxUnits: 1.0, shieldCollapsed: false,
    };
    const f = createFight(SCENE, "shield-fight", 0, [], [buggy]);
    for (const m of f.members) { m.x = 4000; m.z = 4000; }
    const gun = { x: 0, z: 0, kind: "trebuchet" as const }; // 75 a hit
    turretShoot(f, gun, null, 1000, 0, []);
    // Turret fire names no damage word on this path (the standing
    // convention — the armor pools price the same way), so the hit
    // prices at the kinetic standard: 75 damage costs 75 pool points.
    expect(buggy.hullUnits).toBe(3.0);
    expect(buggy.shieldPoolUnits).toBeCloseTo(0.25, 4);
    const hit = f.events.find((e) => e.type === "vehicle-hit");
    expect(hit?.shieldAbsorbedUnits).toBeCloseTo(0.75, 4);
    turretShoot(f, gun, null, 1000, 0, []);
    // The pool's last 25 points eat 25 damage; the rest reaches her.
    expect(buggy.shieldPoolUnits).toBe(0);
    expect(buggy.hullUnits).toBeCloseTo(2.5, 4);
  });

  test("the seated exchange spends the shield before the hull pool", () => {
    const HERO: Pose = { x: 0, z: 40, yaw: Math.PI, pitch: 0 };
    const f = createFight(SCENE, "shield-exchange");
    f.members.forEach((m, i) => { m.x = (i - 2) * 3; m.z = HERO.z - 20; });
    let shield: number | null = 1.0;
    let pool: number | null = 3.0;
    const dt = 1 / 30;
    let shieldSpentFirst = false;
    for (let t = 0; t < 60 && shield !== null && shield > 0.001; t += dt) {
      const opts: StepFightOpts = { heroVehicleHullUnits: pool, heroVehicleShieldUnits: shield };
      const evs = stepFight(f, dt, HERO, [], undefined, opts);
      for (const ev of evs) {
        if (ev.type === "vehicle-hit") {
          if (ev.shieldAbsorbedUnits) {
            shieldSpentFirst = true;
            shield = Math.max(0, (shield ?? 0) - ev.shieldAbsorbedUnits);
          }
          // THE ORDER: the hull verdict moves only in a tick where
          // the shield is already gone (the tick that kills the
          // shield may carry both spends — its overflow is the
          // hull's, never the other way round).
          if ((ev.vehicleHullUnits ?? 3.0) < 3.0 - 1e-9) {
            expect(shield <= 0.001).toBe(true);
          }
          pool = ev.vehicleHullUnits ?? pool;
        }
      }
    }
    expect(shieldSpentFirst).toBe(true);
    expect(shield <= 0.001).toBe(true); // the shield died before the hull bled
    expect(f.heroHp01).toBe(1); // the man was never priced
  });
});

describe("the stage art resolution", () => {
  test("the scout turns on five real angles; the tender names her debt", () => {
    const scout = stageArtFor("watchers", "scout");
    expect(Object.keys(scout.angles).length).toBe(5);
    expect(scout.noArt).toBe(false);
    const side = stageLayersFor(90, scout);
    expect(side[0].src).toContain("ship-scout-side");
    const far = stageLayersFor(270, scout);
    expect(far[0].flip).toBe(true); // the mirrored master on the far flank
    const tender = stageArtFor("watchers", "tender");
    expect(tender.noArt).toBe(true);
    expect(stageLayersFor(40, tender)).toEqual([]);
    const frigate = stageArtFor("grays", "frigate");
    expect(Object.keys(frigate.angles)).toEqual(["side"]); // side cutout + generic card
    expect(frigate.noArt).toBe(false);
  });
});

describe("mass + the read", () => {
  test("a fitted generator weighs on the one mass source", () => {
    const bare = shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, holdUnits: 0, buggyAboard: false });
    const shielded = shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, shieldTier: 2, holdUnits: 0, buggyAboard: false });
    expect(bare.shield).toBe(0);
    expect(shielded.shield).toBe(8);
    expect(shielded.total - bare.total).toBe(8);
  });

  test("the loadout read names the shield only when one stands", () => {
    const s = richState();
    expect(shipLoadoutRead(s).shieldPoolMax).toBe(0);
    expect(shipLoadoutRead(s).shieldName).toBeNull();
    const id = grantShield(s, "shield-veil", 1);
    applyVehicleFit(s, "ship", { type: "fit-shield", itemId: id }, { atBase: true });
    const read = shipLoadoutRead(s);
    expect(read.shieldName).toBe("Veil Generator");
    expect(read.shieldPoolMax).toBe(100);
    expect(read.mass.shield).toBe(4);
  });
});

describe("the wire schema (glass-drive conviction, Nov 22 2026)", () => {
  // The loadout-stage glass drive proved the fit-shield change was
  // judged fine by the client dry-run and silently dropped at the
  // server door: the zod discriminated union had no fit-shield
  // variant, so the POST never validated. Every fit change type the
  // dispatcher accepts must be a citizen of the wire schema.
  test("fit-shield crosses the wire, fitted and lifted", async () => {
    const { vehicleFitChangeSchema } = await import("./api");
    expect(vehicleFitChangeSchema.parse({ type: "fit-shield", itemId: "x" })).toEqual({ type: "fit-shield", itemId: "x" });
    expect(vehicleFitChangeSchema.parse({ type: "fit-shield", itemId: null })).toEqual({ type: "fit-shield", itemId: null });
  });
});
