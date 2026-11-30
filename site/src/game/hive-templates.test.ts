// Tests for hive templates (game/hive-templates.ts) — Wave 5,
// owner-approved answers Q2A/Q4B/Q5/Q6B/Q8B/Q9A/Q10A (Nov 9 2026).
// The pins: diagonals count in the ring, twin cores (Bastion + Hive
// City 4B), officers stamp / members refused, loadouts scale per
// member level (10A), the 6B chaingun stands in the flak slot, and a
// template NEVER forces a placement (advice-only reads).
// Run: bun test site/src/game/hive-templates.test.ts
import { describe, expect, test } from "bun:test";
import {
  AIR_MATTERS,
  HIVE_JOBS,
  formationById,
  formationForHeadcount,
  formationSections,
  hiveReadFor,
  jobLoadoutForLevel,
  jobLoadoutGap,
  stampHiveTemplate,
  type HiveStanding,
} from "./hive-templates";
import { sectionsAdjacent } from "./world-grid";
import type { Alliance } from "./war/alliances";

const NOW = 1_700_000_000_000;

function band(): Alliance {
  return {
    id: "band-1",
    name: "Test Band",
    banner: "⚔️",
    motto: "",
    members: [
      { colonyId: "lead", colonyName: "Leader", role: "leader", joinedAt: NOW },
      { colonyId: "officer-1", colonyName: "Officer", role: "officer", joinedAt: NOW },
      { colonyId: "member-1", colonyName: "Member", role: "member", joinedAt: NOW },
    ],
    applications: [],
    invites: [],
    foundedAt: NOW,
    founderId: "lead",
    homeServerId: "home",
    version: 1,
    activity: [],
  } as unknown as Alliance;
}

describe("formation geometry — the sheet's grids", () => {
  test("The Ring: 8 Ramparts around 1 Heart; the diagonal slot is IN the ring (Q2A)", () => {
    const ring = formationById("ring")!;
    const slots = formationSections(ring, { col: 10, row: 10 });
    expect(slots.length).toBe(9);
    expect(slots.filter((s) => s.job === "CORE").length).toBe(1);
    expect(slots.filter((s) => s.job === "OUTER").length).toBe(8);
    const core = slots.find((s) => s.job === "CORE")!;
    expect(core.section).toEqual({ col: 11, row: 11 });
    // the NW rampart at the anchor stands DIAGONAL to the core — and
    // a diagonal neighbour is adjacent (2,276 m < Thresher 2,414 m)
    expect(sectionsAdjacent({ col: 10, row: 10 }, core.section)).toBe(true);
  });

  test("The Bastion flies TWIN CORES on the diagonal, with a Hearthguard pair", () => {
    const bastion = formationById("bastion")!;
    const slots = formationSections(bastion, { col: 0, row: 0 });
    expect(slots.length).toBe(16);
    const cores = slots.filter((s) => s.job === "CORE").map((s) => s.section);
    expect(cores).toEqual([
      { col: 1, row: 1 },
      { col: 2, row: 2 },
    ]);
    expect(slots.filter((s) => s.job === "INNER").length).toBe(2);
    expect(slots.filter((s) => s.job === "OUTER").length).toBe(12);
  });

  test("Hive City (Q4B): the twin-core standard — 16 Ramparts, 5 Hearthguards, 2 Reserves, 2 Hearts", () => {
    const city = formationById("hive-city")!;
    const slots = formationSections(city, { col: 0, row: 0 });
    expect(slots.length).toBe(25);
    expect(slots.filter((s) => s.job === "OUTER").length).toBe(16);
    expect(slots.filter((s) => s.job === "INNER").length).toBe(5);
    expect(slots.filter((s) => s.job === "RESERVE").length).toBe(2);
    expect(slots.filter((s) => s.job === "CORE").length).toBe(2);
  });

  test("the headcount ladder picks the sheet's formations", () => {
    expect(formationForHeadcount(4).id).toBe("block");
    expect(formationForHeadcount(8).id).toBe("ring");
    expect(formationForHeadcount(15).id).toBe("bastion");
    expect(formationForHeadcount(30).id).toBe("hive-city");
  });

  test("rotation turns the grid: a quarter turn maps +x to +y", () => {
    const ring = formationById("ring")!;
    const core0 = formationSections(ring, { col: 10, row: 10 }, 0).find((s) => s.job === "CORE")!;
    const core1 = formationSections(ring, { col: 10, row: 10 }, 1).find((s) => s.job === "CORE")!;
    expect(core0.section).toEqual({ col: 11, row: 11 });
    expect(core1.section).toEqual({ col: 9, row: 11 });
  });
});

describe("jobs — true loadouts, scaled per member (Q10A), the 6B swap", () => {
  test("the INNER job's air slot stands a third Chaingun while air doesn't matter (Q6B)", () => {
    expect(AIR_MATTERS).toBe(false);
    expect(HIVE_JOBS.INNER.loadout).toEqual(["chaingun", "plasma-lance", "chaingun"]);
  });

  test("an L1 Rampart fields only the Chaingun — and the gap is NAMED, not hidden", () => {
    expect(jobLoadoutForLevel(HIVE_JOBS.OUTER, 1)).toEqual(["chaingun"]);
    expect(jobLoadoutGap(HIVE_JOBS.OUTER, 1)).toEqual(["rocket-turret", "longeye-post"]);
  });

  test("an L2 Rampart fields the sheet's scaled battery in full", () => {
    expect(jobLoadoutForLevel(HIVE_JOBS.OUTER, 2)).toEqual([
      "rocket-turret",
      "chaingun",
      "longeye-post",
    ]);
    expect(jobLoadoutGap(HIVE_JOBS.OUTER, 2)).toEqual([]);
  });

  test("the Heart's field turrets wait for their levels (L4) — no pretending", () => {
    expect(jobLoadoutForLevel(HIVE_JOBS.CORE, 3)).toEqual(["emp-turret"]);
    expect(jobLoadoutForLevel(HIVE_JOBS.CORE, 4)).toEqual([
      "emp-turret",
      "graviton-turret",
      "aegis-interceptor",
    ]);
  });
});

describe("the stamp (Q5) — officers advise, members don't, nobody is forced", () => {
  test("a member's stamp is refused in words; the record stays clean", () => {
    const a = band();
    const r = stampHiveTemplate(a, "member-1", { formationId: "ring", anchor: { col: 10, row: 10 } }, NOW);
    expect(r.ok).toBe(false);
    expect(r.error ?? "").toMatch(/leader and officers/);
    expect(a.hiveStamp ?? null).toBeNull();
  });

  test("an officer stamps; the stamp rides the record and bumps its version", () => {
    const a = band();
    const before = a.version;
    const r = stampHiveTemplate(a, "officer-1", { formationId: "ring", anchor: { col: 10, row: 10 }, rotation: 1 }, NOW);
    expect(r.ok).toBe(true);
    expect(a.hiveStamp?.formationId).toBe("ring");
    expect(a.hiveStamp?.anchorCol).toBe(10);
    expect(a.hiveStamp?.rotation).toBe(1);
    expect(a.hiveStamp?.stampedBy).toBe("officer-1");
    expect(a.version).toBeGreaterThan(before);
  });

  test("an unknown formation refuses; clearing works", () => {
    const a = band();
    expect(stampHiveTemplate(a, "lead", { formationId: "nope", anchor: { col: 0, row: 0 } }, NOW).ok).toBe(false);
    stampHiveTemplate(a, "lead", { formationId: "block", anchor: { col: 0, row: 0 } }, NOW);
    expect(stampHiveTemplate(a, "lead", null, NOW).ok).toBe(true);
    expect(a.hiveStamp).toBeNull();
  });
});

describe("the hive read — who stands where the geometry wants", () => {
  function stampedBand(): Alliance {
    const a = band();
    stampHiveTemplate(a, "lead", { formationId: "ring", anchor: { col: 10, row: 10 } }, NOW);
    return a;
  }

  test("no stamp = no read (no advice invented)", () => {
    expect(hiveReadFor(band(), [])).toBeNull();
  });

  test("a member on a slot fills it; their loadout scales to THEIR level", () => {
    const standings: HiveStanding[] = [
      { colonyId: "member-1", ownerName: "Member", section: { col: 10, row: 10 }, defenseLevel: 1 },
      { colonyId: "lead", ownerName: "Leader", section: { col: 11, row: 11 }, defenseLevel: 5 },
    ];
    const read = hiveReadFor(stampedBand(), standings)!;
    const memberSlot = read.slots.find((s) => s.section.col === 10 && s.section.row === 10)!;
    expect(memberSlot.standing?.colonyId).toBe("member-1");
    expect(memberSlot.job).toBe("OUTER");
    const m = read.members.find((x) => x.colonyId === "member-1")!;
    expect(m.loadout).toEqual(["chaingun"]); // L1 — scaled (Q10A)
    expect(m.loadoutGap).toEqual(["rocket-turret", "longeye-post"]);
    const core = read.slots.find((s) => s.job === "CORE")!;
    expect(core.standing?.colonyId).toBe("lead");
    // empty slots are invitations — standing null, never a claim
    expect(read.slots.filter((s) => s.standing === null).length).toBe(7);
  });

  test("a sub-colony can fill its owner's slot presence (Q8B)", () => {
    const standings: HiveStanding[] = [
      { colonyId: "sub-of-member", ownerName: "Member", section: { col: 12, row: 11 }, defenseLevel: 3, isSubColony: true },
    ];
    const read = hiveReadFor(stampedBand(), standings)!;
    const slot = read.slots.find((s) => s.section.col === 12 && s.section.row === 11)!;
    expect(slot.standing?.isSubColony).toBe(true);
  });

  test("a member outside the geometry is named OUTSIDE — legal, never an error (Q1)", () => {
    const standings: HiveStanding[] = [
      { colonyId: "member-1", ownerName: "Member", section: { col: 40, row: 40 }, defenseLevel: 2 },
    ];
    const read = hiveReadFor(stampedBand(), standings)!;
    expect(read.members.length).toBe(0);
    expect(read.outside.length).toBe(1);
    expect(read.outside[0].slot).toBeNull();
  });

  test("an unknown level scales NOTHING and says so — never a guessed loadout (Wave 5 wiring)", () => {
    const standings: HiveStanding[] = [
      { colonyId: "member-1", ownerName: "Member", section: { col: 10, row: 10 }, defenseLevel: null },
      { colonyId: "lead", ownerName: "Leader", section: { col: 11, row: 11 }, defenseLevel: 5 },
    ];
    const read = hiveReadFor(stampedBand(), standings)!;
    const m = read.members.find((x) => x.colonyId === "member-1")!;
    expect(m.levelUnknown).toBe(true);
    expect(m.loadout).toEqual([]);
    expect(m.loadoutGap).toEqual([]);
    // a known level on the same read is untouched by the unknown one
    const lead = read.members.find((x) => x.colonyId === "lead")!;
    expect(lead.levelUnknown).toBe(false);
    expect(lead.loadout.length).toBeGreaterThan(0);
  });

  test("a 2-colony band on a Ring stamp reads short-handed", () => {
    const standings: HiveStanding[] = [
      { colonyId: "lead", ownerName: "Leader", section: { col: 11, row: 11 }, defenseLevel: 5 },
    ];
    expect(hiveReadFor(stampedBand(), standings)!.shortHanded).toBe(true);
  });
});
