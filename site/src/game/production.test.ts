// THE PRODUCTION LINE — the pins (wave 3, Nov 22 2026).
//
// The load-bearing invariant: every weapon recipe on the line EXPANDS
// (components at their §4 bills + the raw remainder) to its wave-2
// catalogue bill EXACTLY — the line can never drift from the bills
// Hans approved. Around it: the refine rate, the job lifecycle
// (charge at start, land on the clock, resolve-on-read), the output
// routing (pack kinds → the pack pool, the rest → locker instances),
// the hull landing, and REMNANT REPAIR at 40% of the build bill.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import { WEAPONS, weaponDef } from "./weapons";
import { ensureSalvage, grantSalvageGear } from "./salvage";
import { turretPackStateOf } from "./turret-packs";
import { ensureRelics } from "./relics";
import {
  COMPONENT_DEFS,
  HULL_RECIPES,
  MODULE_RECIPES,
  PRODUCTION_SLOTS,
  REFINE_ALLOYS_PER_WARPLATE,
  WEAPON_RECIPES,
  armorRecipe,
  buildableWeapons,
  ensureProduction,
  firstShortLine,
  materialCount,
  partCount,
  productionLedger,
  productionRead,
  refineAlloys,
  repairBillForItem,
  resolveProductionJobs,
  startArmorJob,
  startComponentJob,
  startHullJob,
  startModuleJob,
  startRepairJob,
  startWeaponJob,
} from "./production";

const T0 = 1_700_000_000_000;
const MIN = 60_000;

function richState(): GameState {
  const s = newGame("LineTest", "draconians", T0);
  s.resources.warplate = 500;
  s.resources.embers = 500;
  s.resources.chipsets = 500;
  s.resources.plasma = 500;
  s.resources.alloys = 500;
  s.resources.supplies = 5000;
  s.resources.mats.draconians = 500;
  ensureRelics(s).dust = 50;
  return s;
}

describe("the bills never drift (wave-2 verbatim)", () => {
  test("every catalogue weapon but the hero's gun has a line recipe", () => {
    for (const w of WEAPONS) {
      if (w.id === "hero-gun") {
        expect(WEAPON_RECIPES[w.id]).toBeUndefined();
        continue;
      }
      expect(WEAPON_RECIPES[w.id]).toBeDefined();
    }
    expect(buildableWeapons().length).toBe(WEAPONS.length - 1);
  });

  test("every weapon recipe expands to its catalogue bill exactly", () => {
    for (const [id, rec] of Object.entries(WEAPON_RECIPES)) {
      const bill = weaponDef(id)?.bill;
      expect(bill).toBeDefined();
      expect(rec.total).toEqual(bill!);
    }
  });

  test("module recipes expand to their spec totals", () => {
    expect(MODULE_RECIPES.mining.total).toEqual({ warplate: 5, embers: 4, chipsets: 2 });
    expect(MODULE_RECIPES.salvage.total).toEqual({ warplate: 5, chipsets: 4, plasma: 1 });
    expect(MODULE_RECIPES.extractor.total).toEqual({ warplate: 7, embers: 6, chipsets: 1 });
  });

  test("the frigate's hull recipe is the spec's worked example, verbatim", () => {
    expect(HULL_RECIPES.frigate.total).toEqual({ warplate: 36, embers: 20, chipsets: 8, plasma: 2 });
  });

  test("component bills are spec §4 verbatim", () => {
    expect(COMPONENT_DEFS["hull-frame"].bill).toEqual({ warplate: 6, embers: 2 });
    expect(COMPONENT_DEFS["power-cell"].bill).toEqual({ embers: 4, chipsets: 1 });
    expect(COMPONENT_DEFS["weapon-mount"].bill).toEqual({ warplate: 3, chipsets: 1 });
    expect(COMPONENT_DEFS["sensor-core"].bill).toEqual({ chipsets: 3, plasma: 1 });
    expect(COMPONENT_DEFS["drive-coil"].bill).toEqual({ warplate: 2, chipsets: 2, plasma: 1 });
  });
});

describe("refine — alloys to warplate", () => {
  test("2 alloys refine into 1 warplate, instantly", () => {
    const s = richState();
    const before = s.resources.warplate;
    const res = refineAlloys(s, 10);
    expect(res.ok).toBe(true);
    expect(s.resources.alloys).toBe(500 - 10 * REFINE_ALLOYS_PER_WARPLATE);
    expect(s.resources.warplate).toBe(before + 10);
  });

  test("a short store refuses in one line and moves nothing", () => {
    const s = richState();
    s.resources.alloys = 3;
    const res = refineAlloys(s, 2);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Short 1 alloys");
    expect(s.resources.alloys).toBe(3);
  });
});

describe("components — the middle of the chain", () => {
  test("a component job charges its bill at start and lands a part on its clock", () => {
    const s = richState();
    const res = startComponentJob(s, "weapon-mount", T0);
    expect(res.ok).toBe(true);
    expect(s.resources.warplate).toBe(500 - 3);
    expect(s.resources.chipsets).toBe(500 - 1);
    expect(partCount(s, "weapon-mount")).toBe(0);
    resolveProductionJobs(s, T0 + 4 * MIN - 1);
    expect(partCount(s, "weapon-mount")).toBe(0);
    const landed = resolveProductionJobs(s, T0 + 4 * MIN);
    expect(landed).toEqual(["Weapon Mount"]);
    expect(partCount(s, "weapon-mount")).toBe(1);
  });

  test("the slots cap refuses a third standing job", () => {
    const s = richState();
    expect(startComponentJob(s, "power-cell", T0).ok).toBe(true);
    expect(startComponentJob(s, "power-cell", T0).ok).toBe(true);
    const third = startComponentJob(s, "power-cell", T0);
    expect(third.ok).toBe(false);
    expect(third.error).toContain("slots are full");
    expect(PRODUCTION_SLOTS).toBe(2);
  });

  test("a short store refuses with the short line and charges nothing", () => {
    const s = richState();
    s.resources.plasma = 0;
    const res = startComponentJob(s, "sensor-core", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Short 1 plasma");
    expect(s.resources.chipsets).toBe(500);
    expect(ensureProduction(s).jobs.length).toBe(0);
  });
});

describe("build — weapons, armor, modules", () => {
  test("a pack-kind weapon lands in the pack pool", () => {
    const s = richState();
    startComponentJob(s, "weapon-mount", T0);
    resolveProductionJobs(s, T0 + 4 * MIN);
    const res = startWeaponJob(s, "chaingun", T0 + 4 * MIN);
    expect(res.ok).toBe(true);
    expect(partCount(s, "weapon-mount")).toBe(0);
    expect(s.resources.warplate).toBe(500 - 3 - 1);
    resolveProductionJobs(s, T0 + 6 * MIN);
    expect(turretPackStateOf(s).packs["chaingun"]).toBe(1);
  });

  test("a weapon job refuses when its component is missing — the chain is real", () => {
    const s = richState();
    const res = startWeaponJob(s, "chaingun", T0);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("weapon mount");
  });

  test("an exotic lands as a locker instance, and dust is spent from the relic stock", () => {
    const s = richState();
    // stock the parts the kiln needs: mount + cell
    startComponentJob(s, "weapon-mount", T0);
    startComponentJob(s, "power-cell", T0);
    resolveProductionJobs(s, T0 + 4 * MIN);
    const dustBefore = materialCount(s, "dust");
    const res = startWeaponJob(s, "kiln", T0 + 4 * MIN);
    expect(res.ok).toBe(true);
    expect(materialCount(s, "dust")).toBe(dustBefore - 1);
    resolveProductionJobs(s, T0 + 12 * MIN);
    const gear = ensureSalvage(s).gear;
    expect(gear.some((g) => g.kind === "gun" && g.ref === "kiln" && !g.remnant)).toBe(true);
  });

  test("produced plating lands as a locker instance carrying its kind", () => {
    const s = richState();
    const res = startArmorJob(s, "ablative", 2, T0);
    expect(res.ok).toBe(true);
    expect(armorRecipe("ablative", 2).total).toEqual({ warplate: 6, embers: 4 });
    resolveProductionJobs(s, T0 + 6 * MIN);
    const piece = ensureSalvage(s).gear.find((g) => g.kind === "armor");
    expect(piece?.tier).toBe(2);
    expect(piece?.armorKind).toBe("ablative");
    expect(piece?.remnant).toBe(false);
  });

  test("a built mining module lands in the locker as a tool instance", () => {
    const s = richState();
    startComponentJob(s, "weapon-mount", T0);
    startComponentJob(s, "power-cell", T0);
    resolveProductionJobs(s, T0 + 4 * MIN);
    expect(startModuleJob(s, "mining", T0 + 4 * MIN).ok).toBe(true);
    resolveProductionJobs(s, T0 + 10 * MIN);
    expect(ensureSalvage(s).gear.some((g) => g.kind === "tool" && g.ref === "mining")).toBe(true);
  });

  test("a built extractor pack lands in the pack pool under its own kind", () => {
    const s = richState();
    startComponentJob(s, "hull-frame", T0);
    startComponentJob(s, "power-cell", T0);
    resolveProductionJobs(s, T0 + 6 * MIN);
    expect(startModuleJob(s, "extractor", T0 + 6 * MIN).ok).toBe(true);
    resolveProductionJobs(s, T0 + 12 * MIN);
    expect(turretPackStateOf(s).packs["extractor"]).toBe(1);
  });
});

describe("build — hulls", () => {
  test("a hull job charges parts + raw + race material and lands a roster ship", () => {
    const s = richState();
    // stock the scout's parts: frame x2, cell x2, core x1 (two slots at a time)
    startComponentJob(s, "hull-frame", T0);
    startComponentJob(s, "hull-frame", T0);
    resolveProductionJobs(s, T0 + 6 * MIN);
    startComponentJob(s, "power-cell", T0 + 6 * MIN);
    startComponentJob(s, "power-cell", T0 + 6 * MIN);
    resolveProductionJobs(s, T0 + 9 * MIN);
    startComponentJob(s, "sensor-core", T0 + 9 * MIN);
    resolveProductionJobs(s, T0 + 14 * MIN);
    const matsBefore = s.resources.mats.draconians;
    const res = startHullJob(s, "scout", T0 + 14 * MIN);
    expect(res.ok).toBe(true);
    expect(s.resources.mats.draconians).toBe(matsBefore - 10);
    const rosterBefore = s.worldMap?.shipyard?.ships.length ?? 0;
    resolveProductionJobs(s, T0 + 14 * MIN + 2 * 3600_000);
    const ships = s.worldMap?.shipyard?.ships ?? [];
    expect(ships.length).toBe(rosterBefore + 1);
    expect(ships[ships.length - 1].class).toBe("scout");
  });
});

describe("remnant repair — 40% of the build bill", () => {
  test("the repair bill is 40% of the build bill, rounded up per material", () => {
    // chaingun bill W4 C1 → repair W2 C1
    expect(repairBillForItem({ id: "x", kind: "gun", ref: "chaingun", qty: 1, remnant: true })).toEqual({
      warplate: 2,
      chipsets: 1,
    });
    // tier 2 ablative: bill W6 E4 → repair W3 E2
    expect(
      repairBillForItem({ id: "x", kind: "armor", ref: "plating", tier: 2, armorKind: "ablative", qty: 1, remnant: true }),
    ).toEqual({ warplate: 3, embers: 2 });
    // a modifier part carries no build bill
    expect(repairBillForItem({ id: "x", kind: "modifier", ref: "", lines: ["mod-x"], qty: 1, remnant: true })).toBeNull();
  });

  test("a remnant leaves the locker at bench start and returns whole on the clock", () => {
    const s = richState();
    const piece = grantSalvageGear(s, { kind: "gun", ref: "chaingun", qty: 1, remnant: true });
    const res = startRepairJob(s, piece.id, T0);
    expect(res.ok).toBe(true);
    expect(ensureSalvage(s).gear.find((g) => g.id === piece.id)).toBeUndefined();
    expect(s.resources.warplate).toBe(500 - 2);
    resolveProductionJobs(s, T0 + 1 * MIN);
    const back = ensureSalvage(s).gear.find((g) => g.id === piece.id);
    expect(back).toBeDefined();
    expect(back?.remnant).toBe(false);
  });

  test("a whole piece refuses the bench; a missing piece names the loadout road", () => {
    const s = richState();
    const whole = grantSalvageGear(s, { kind: "gun", ref: "chaingun", qty: 1, remnant: false });
    expect(startRepairJob(s, whole.id, T0).error).toContain("whole");
    expect(startRepairJob(s, "no-such-piece", T0).error).toContain("loadout");
  });
});

describe("the ledger — NEED / HAVE / LEFT, one fact per line", () => {
  test("lines carry need, have and left for parts and materials alike", () => {
    const s = richState();
    const lines = productionLedger(s, {
      bill: { warplate: 1 },
      parts: { "weapon-mount": 1 },
      raceMat: 0,
    });
    const part = lines.find((l) => l.key === "part:weapon-mount");
    expect(part?.need).toBe(1);
    expect(part?.have).toBe(0);
    expect(part?.left).toBe(-1);
    expect(firstShortLine(s, { bill: { warplate: 1 }, parts: { "weapon-mount": 1 }, raceMat: 0 })).toContain(
      "Short 1 weapon mount",
    );
    const mat = lines.find((l) => l.key === "mat:warplate");
    expect(mat?.need).toBe(1);
    expect(mat?.have).toBe(500);
    expect(mat?.left).toBe(499);
  });

  test("the read resolves and reports the standing queue", () => {
    const s = richState();
    startComponentJob(s, "power-cell", T0);
    const read = productionRead(s, T0);
    expect(read.slotsUsed).toBe(1);
    expect(read.jobs[0].name).toBe("Power Cell");
    const later = productionRead(s, T0 + 3 * MIN);
    expect(later.slotsUsed).toBe(0);
    expect(later.parts.find((p) => p.id === "power-cell")?.count).toBe(1);
  });
});
