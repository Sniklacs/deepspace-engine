import { describe, expect, test } from "bun:test";
import {
  TURRETS,
  TURRET_KINDS,
  TREBUCHET_SHELL_DAMAGE,
  TREBUCHET_SPLASH_R_M,
  THUNDER_TURRET_SHELL_DAMAGE,
  THRESHER_DAMAGE_PER_ROCKET,
  THRESHER_ROCKETS_PER_SALVO,
  GRAVITON_TEAR_FRAC,
  TARGETING_ARRAY_SHARPEN,
  type TurretKind,
} from "./beachheads";
import { turretInfo, turretClassOf, TURRET_CLASS_RING_COLOR } from "./turret-info";
import { ringModeFor } from "./beachhead-tactical";

// TURRET INFO CARD (owner, Nov 2 2026): the card a tap on a bunker
// turret raises. DATA LAW: the card must read the SAME constants
// the sim reads — these pins compare the card's numbers against
// the roster and the designation constants themselves, so a
// re-typed (stale) number can never ship: change a constant and
// this test follows it; hard-code a wrong one and it fails.

const row = (kind: TurretKind, label: string): string | undefined =>
  turretInfo(kind).rows.find((r) => r.label === label)?.value;

describe("turret info — every kind carries a full card", () => {
  test("all 14 kinds: class, blurb, optimum, and a range story", () => {
    for (const kind of TURRET_KINDS) {
      const info = turretInfo(kind);
      expect(info.classLabel.length).toBeGreaterThan(0);
      expect(info.blurb.length).toBeGreaterThan(10);
      expect(info.optimum.length).toBeGreaterThan(10);
      expect(row(kind, "CLASS")).toBe(info.classLabel);
      // Every kind either reaches in meters or works on its bunker.
      expect((row(kind, "RANGE") ?? row(kind, "SEES OUT TO") ?? row(kind, "WORKS ON")) !== undefined).toBe(true);
    }
  });
});

describe("turret info — class comes from the roster's sight ledger", () => {
  test("arcing reads ARTILLERY, direct reads LINE OF SIGHT, field reads RADIUS, none reads SUPPORT", () => {
    for (const kind of TURRET_KINDS) {
      const spec = TURRETS[kind];
      const label = turretClassOf(spec).label;
      if (spec.sight === "arcing") expect(label).toBe("ARTILLERY");
      else if (spec.sight === "direct") expect(label).toBe("LINE OF SIGHT");
      else if (spec.sight === "field" && kind !== "radar-tower" && kind !== "small-radar") expect(label).toBe("RADIUS");
      else if (spec.sight === null) expect(label).toBe("SUPPORT");
    }
  });
  test("the owner's named anchors: Thunder + Trebuchet are ARTILLERY, Plasma is LINE OF SIGHT, EMP + Graviton are RADIUS", () => {
    expect(turretInfo("thunder-turret").classLabel).toBe("ARTILLERY");
    expect(turretInfo("trebuchet").classLabel).toBe("ARTILLERY");
    expect(turretInfo("plasma-lance").classLabel).toBe("LINE OF SIGHT");
    expect(turretInfo("emp-turret").classLabel).toBe("RADIUS");
    expect(turretInfo("graviton-turret").classLabel).toBe("RADIUS");
  });
  test("the Thresher arcs like the Thunder (siege falloff) — ARTILLERY, not line of sight", () => {
    expect(turretInfo("rocket-turret").classLabel).toBe("ARTILLERY");
  });
  test("the Radar Tower is detection, not a weapon radius", () => {
    expect(turretInfo("radar-tower").classLabel).toBe("FIELD — DETECTION");
    expect(row("radar-tower", "SEES OUT TO") !== undefined).toBe(true);
    expect(row("radar-tower", "RANGE") === undefined).toBe(true);
  });
});

describe("turret info — numbers are the living constants, re-derived", () => {
  test("range rows equal TURRETS rangeM, formatted, for every reaching kind", () => {
    for (const kind of TURRET_KINDS) {
      const spec = TURRETS[kind];
      if (spec.rangeM > 0) {
        const label = kind === "radar-tower" || kind === "small-radar" ? "SEES OUT TO" : "RANGE";
        expect(row(kind, label)).toBe(`${spec.rangeM.toLocaleString("en-US")} m`);
      } else {
        expect(row(kind, "WORKS ON")).toBe("This bunker only");
      }
    }
  });
  test("feed rows equal feedPerFight; the Supply Turret shows its depot gifts instead", () => {
    for (const kind of TURRET_KINDS) {
      const spec = TURRETS[kind];
      if (kind === "supply-turret") {
        expect(row(kind, "DEPOT ROOM")).toBe(`+${Math.round(spec.capBonusFrac * 100)}% in this depot`);
        expect((row(kind, "REFILL") ?? "").includes(`×${spec.refillMultOwn}`)).toBe(true);
        expect((row(kind, "REFILL") ?? "").includes(`×${spec.refillMultLinked}`)).toBe(true);
      } else if (spec.feedPerFight > 0) {
        expect(row(kind, "FEED")).toBe(`${spec.feedPerFight} a fight — from this bunker's depot`);
      } else {
        expect(row(kind, "FEED") === undefined).toBe(true);
      }
    }
  });
  test("the designated damage: Trebuchet, Thunder, Thresher read their own constants", () => {
    expect((row("trebuchet", "DAMAGE") ?? "").includes(`${Math.round(TREBUCHET_SHELL_DAMAGE * 100)} at the center`)).toBe(true);
    expect((row("trebuchet", "DAMAGE") ?? "").includes(`${TREBUCHET_SPLASH_R_M} m`)).toBe(true);
    expect((row("thunder-turret", "DAMAGE") ?? "").includes(`${Math.round(THUNDER_TURRET_SHELL_DAMAGE * 100)} at the center`)).toBe(true);
    expect((row("rocket-turret", "DAMAGE") ?? "").includes(`${Math.round(THRESHER_DAMAGE_PER_ROCKET * 100)} a rocket`)).toBe(true);
    expect((row("rocket-turret", "DAMAGE") ?? "").includes(`${THRESHER_ROCKETS_PER_SALVO} rockets a salvo`)).toBe(true);
  });
  test("effect percentages read their constants (Graviton tear, Array sharpen)", () => {
    expect((row("graviton-turret", "TEARS DOWN") ?? "").includes(`${Math.round(GRAVITON_TEAR_FRAC * 100)}%`)).toBe(true);
    expect((row("targeting-array", "SHARPENS") ?? "").includes(`+${Math.round((TARGETING_ARRAY_SHARPEN - 1) * 100)}%`)).toBe(true);
  });
  test("no undesignated kind wears a DAMAGE row (a pencil never dresses as a designation)", () => {
    for (const kind of TURRET_KINDS) {
      if (kind === "trebuchet" || kind === "thunder-turret" || kind === "rocket-turret") continue;
      expect(row(kind, "DAMAGE") === undefined).toBe(true);
    }
    // The undesignated guns show roster power, named as power.
    expect((row("chaingun", "FIGHT POWER") ?? "").includes(`${TURRETS.chaingun.power}`)).toBe(true);
    expect((row("plasma-lance", "FIGHT POWER") ?? "").includes(`${TURRETS["plasma-lance"].power}`)).toBe(true);
  });
  test("rates read cycleS: Trebuchet one a minute, Thunder and Thresher on their struck seconds", () => {
    expect(row("trebuchet", "FIRES")).toBe("One shot a minute");
    expect(row("thunder-turret", "FIRES")).toBe(`Every ${TURRETS["thunder-turret"].cycleS} seconds`);
    expect(row("rocket-turret", "FIRES")).toBe(`Every ${TURRETS["rocket-turret"].cycleS} seconds`);
    expect(row("chaingun", "FIRES")).toBe("Non-stop, while fed");
    // Non-weapons never claim a rate of fire.
    expect(row("emp-turret", "FIRES") === undefined).toBe(true);
    expect(row("supply-turret", "FIRES") === undefined).toBe(true);
  });
});

// RANGE RINGS (owner, Nov 2 2026, the expansion): class ids drive
// Martian's ring slate; the focus mode is a pure truth table.
describe("turret info — ring slate + focus modes", () => {
  test("every kind carries a class id, and the slate splits the three fighting classes", () => {
    const id = (k: TurretKind) => turretClassOf(TURRETS[k]).id;
    expect(id("trebuchet")).toBe("artillery");
    expect(id("thunder-turret")).toBe("artillery");
    expect(id("rocket-turret")).toBe("artillery"); // rockets arc — the siege judge's own sight ledger
    expect(id("chaingun")).toBe("line-of-sight");
    expect(id("plasma-lance")).toBe("line-of-sight");
    expect(id("emp-turret")).toBe("radius");
    expect(id("graviton-turret")).toBe("radius");
    expect(id("aegis-interceptor")).toBe("radius");
    expect(id("radar-tower")).toBe("field-detection");
    expect(id("supply-turret")).toBe("support");
    const c = TURRET_CLASS_RING_COLOR;
    // artillery blue, radius red, standard green — three distinct reads.
    expect(c.artillery).toBe("#38bdf8");
    expect(c.radius).toBe("#f87171");
    expect(c["line-of-sight"]).toBe("#4ade80");
    expect(new Set([c.artillery, c.radius, c["line-of-sight"]]).size).toBe(3);
    // The detection sweep reads as a standard ring (information, not a footprint).
    expect(c["field-detection"]).toBe(c["line-of-sight"]);
  });

  test("feed rows are marked — the depot is the holder's alone", () => {
    for (const k of TURRET_KINDS) {
      for (const r of turretInfo(k).rows) {
        if (r.label === "FEED" || r.label === "DEPOT ROOM" || r.label === "REFILL") {
          expect(r.feed === true).toBe(true);
        }
      }
    }
    expect((turretInfo("trebuchet").rows.find((r) => r.label === "FEED")?.feed) === true).toBe(true);
  });

  test("ringModeFor: focus full, others ghost or hidden, no focus = the layer switch rules", () => {
    expect(ringModeFor(true, true, true)).toBe("full");
    expect(ringModeFor(false, true, true)).toBe("full"); // the asked-for ring draws even with arcs off
    expect(ringModeFor(true, true, false)).toBe("ghost");
    expect(ringModeFor(false, true, false)).toBe("hidden");
    expect(ringModeFor(true, false, false)).toBe("normal");
    expect(ringModeFor(false, false, false)).toBe("hidden");
  });
});
