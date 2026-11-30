// FORMATION-LOAD FIX (Nov 24 2026) — Hans, live on production:
// "I can only load Reavers for some reason on my ship — I don't have a
// choice for any others."
//
// Convicted family: every troop-count derivation trusted each cohort
// record's kind string verbatim. A cohort an older build wrote with a
// legacy `kind` field, a capitalized type, or a string count counted
// toward NO kind — on the filtered loading surfaces (raid panel,
// dropship, battle builder) the kind vanished outright; on the
// formation loader it stood at "0 home" with the Stage verb dead. A
// null cohort entry threw in rosterByTier and killed the read.
//
// These tests pin the scar shapes: derivations read through
// cohortType/cohortCount, and the ensure pass (backfillTiers, called
// by ensureTroops on every read) repairs the stored records.
// Run: bun test site/src/game/war/formation-load.test.ts
import { describe, expect, test } from "bun:test";
import {
  backfillTiers,
  cohortCount,
  cohortType,
  normalizeTroopType,
  repairCohortKinds,
  rosterByTier,
  rosterByType,
  type TroopCohort,
  type TroopRoster,
} from "./troops";
import { countsByType, totalHeads } from "../site-dropship";

const rosterOf = (cohorts: unknown[]): TroopRoster =>
  ({ cohorts, committedWeight: 0, seq: cohorts.length }) as unknown as TroopRoster;

// The scarred home roster: Reavers written clean by the current build;
// the other kinds carrying the shapes older builds left behind.
const scarredCohorts = (): unknown[] => [
  { id: "c1", type: "reaver", tier: 1, count: 52 },
  { id: "c2", kind: "bulwark", tier: 1, count: 30 }, // legacy kind field, no type
  { id: "c3", type: "Warden", tier: 2, count: 25 }, // capitalized type
  { id: "c4", type: " longeye ", tier: 1, count: 12 }, // padded type
  { id: "c5", type: "thunder", tier: 1, count: "6" }, // string count
  null, // the proven production scar: a null entry in the container
  { id: "c6", type: "reaver", tier: 1, count: 3 },
];

describe("normalizeTroopType / cohortType / cohortCount", () => {
  test("canonical kinds pass through; case and padding fold", () => {
    expect(normalizeTroopType("reaver")).toBe("reaver");
    expect(normalizeTroopType("Warden")).toBe("warden");
    expect(normalizeTroopType(" longeye ")).toBe("longeye");
  });
  test("unknown kinds and non-strings read null", () => {
    expect(normalizeTroopType("dragoon")).toBeNull();
    expect(normalizeTroopType(undefined)).toBeNull();
    expect(normalizeTroopType(7)).toBeNull();
  });
  test("cohortType falls back to the legacy kind field", () => {
    expect(cohortType({ kind: "bulwark", count: 30 })).toBe("bulwark");
    expect(cohortType({ type: "thunder", kind: "bulwark" })).toBe("thunder");
    expect(cohortType(null)).toBeNull();
    expect(cohortType("reaver")).toBeNull();
  });
  test("cohortCount reads numeric strings, floors junk to 0", () => {
    expect(cohortCount({ count: "6" })).toBe(6);
    expect(cohortCount({ count: 25 })).toBe(25);
    expect(cohortCount({ count: "many" })).toBe(0);
    expect(cohortCount(null)).toBe(0);
    expect(cohortCount({})).toBe(0);
  });
});

describe("derivations over the scarred roster", () => {
  test("rosterByType counts every standing kind — the picker's read", () => {
    expect(rosterByType(rosterOf(scarredCohorts()))).toEqual({
      bulwark: 30,
      reaver: 55,
      longeye: 12,
      thunder: 6,
      warden: 25,
    });
  });
  test("rosterByTier does not throw on scarred records", () => {
    const byTier = rosterByTier(rosterOf(scarredCohorts()));
    expect(byTier.warden[2]).toBe(25);
    expect(byTier.bulwark[1]).toBe(30);
    expect(byTier.thunder[1]).toBe(6);
  });
  test("countsByType (the dropship read) agrees with rosterByType", () => {
    const cohorts = scarredCohorts() as TroopCohort[];
    expect(countsByType(cohorts)).toEqual({
      bulwark: 30,
      reaver: 55,
      longeye: 12,
      thunder: 6,
      warden: 25,
    });
    expect(totalHeads(cohorts)).toBe(128);
  });
  test("a missing roster reads as all zeros, never a throw", () => {
    expect(rosterByType(undefined as unknown as TroopRoster)).toEqual({
      bulwark: 0,
      reaver: 0,
      longeye: 0,
      thunder: 0,
      warden: 0,
    });
  });
});

describe("repairCohortKinds / the ensure pass", () => {
  test("repair rewrites scarred records to the canonical shape", () => {
    const cohorts = scarredCohorts();
    repairCohortKinds(cohorts);
    const byId = new Map(
      cohorts.filter((c): c is Record<string, unknown> => !!c && typeof c === "object").map((c) => [c.id, c]),
    );
    expect(byId.get("c2")?.type).toBe("bulwark");
    expect(byId.get("c3")?.type).toBe("warden");
    expect(byId.get("c4")?.type).toBe("longeye");
    expect(byId.get("c5")?.count).toBe(6);
    expect(byId.get("c1")?.type).toBe("reaver");
  });
  test("backfillTiers (the ensureTroops pass) repairs kinds and tiers together", () => {
    const cohorts = scarredCohorts() as TroopCohort[];
    const roster = rosterOf(cohorts);
    backfillTiers(roster);
    const c2 = cohorts.find((c) => (c as unknown as Record<string, unknown>)?.id === "c2") as unknown as Record<string, unknown>;
    expect(c2?.type).toBe("bulwark");
    // And the derivations over the repaired roster stay the true counts.
    expect(rosterByType(roster).warden).toBe(25);
  });
  test("the ensure pass strikes non-record entries — they carry no troops", () => {
    const cohorts = scarredCohorts() as TroopCohort[];
    const roster = rosterOf(cohorts);
    backfillTiers(roster);
    expect(roster.cohorts.every((c) => !!c && typeof c === "object")).toBe(true);
    expect(roster.cohorts.length).toBe(6);
    // Totals unchanged by the strike.
    expect(rosterByType(roster)).toEqual({
      bulwark: 30,
      reaver: 55,
      longeye: 12,
      thunder: 6,
      warden: 25,
    });
  });
  test("a record naming no known kind is left standing, not folded into another kind", () => {
    const cohorts: unknown[] = [{ id: "cx", type: "dragoon", tier: 1, count: 9 }];
    repairCohortKinds(cohorts);
    expect((cohorts[0] as Record<string, unknown>).type).toBe("dragoon");
    expect(rosterByType(rosterOf(cohorts))).toEqual({
      bulwark: 0,
      reaver: 0,
      longeye: 0,
      thunder: 0,
      warden: 0,
    });
  });
});
