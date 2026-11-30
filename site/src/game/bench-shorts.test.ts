// THE BENCH SHORTFALLS + THE PREPARE WALK (owner 2026-10-24): the
// Circuit node sheet's launch pad sent "Go Back & Prepare" into a text
// note that named nothing and walked nowhere, and its refusals offered
// no door at all. The fix computes the shortfall ONCE
// (expeditionBenchShorts) and every surface reads it: the pad's remedy
// rows, the modal's Prepare walk, the hangar's flash. These tests pin
// the computation to the engine's own gates — the list a player is sent
// to the bench with must be exactly what the gates refused him for —
// and source-lock the walk's wiring so the dead end cannot regrow.
// Run: bun test site/src/game/bench-shorts.test.ts
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchExpedition, lossPct, newGame, protectionIndex } from "./engine";
import { expeditionBenchShorts, expeditionEligibility } from "./client-utils";
import { getZone } from "./zones";
import type { GameState } from "./types";

const NOW = 1_760_000_000_000;
const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

/** The owner's convicted shape (the flow drive's seed, engine-checked):
 *  stepped out and stocked, but alloys 1 of the 3 the Observatory needs. */
function ownerShape(): GameState {
  const s = newGame("Bench Test", "draconians", NOW);
  Object.assign(s.resources, {
    supplies: 500000, embers: 100000, gas: 40, battery: 40, skmech: 10,
    medkit: 2, mechkit: 2, armorkit: 2, hazmat: 4, shots: 4, alloys: 1,
  });
  s.scientists = 3;
  return s;
}

describe("expeditionBenchShorts — the one shortfall computation", () => {
  test("the owner's shape: exactly one shortfall — alloy ×2", () => {
    const zone = getZone("dark-matter-observatory");
    const shorts = expeditionBenchShorts(ownerShape(), zone, 1);
    expect(shorts.length).toBe(1);
    expect(shorts[0]!.kind).toBe("alloy");
    expect(shorts[0]!.short).toBe(2);
  });

  test("a fully stocked colony is short of nothing the bench makes", () => {
    const s = ownerShape();
    s.resources.alloys = 3;
    const zone = getZone("dark-matter-observatory");
    expect(expeditionBenchShorts(s, zone, 1).length).toBe(0);
  });

  test("missing step-out kits lead the list (they gate every team)", () => {
    const s = ownerShape();
    s.resources.medkit = 0;
    s.resources.armorkit = 0;
    const zone = getZone("dark-matter-observatory");
    const shorts = expeditionBenchShorts(s, zone, 1);
    expect(shorts[0]!.kind).toBe("medkit");
    expect(shorts[1]!.kind).toBe("armorkit");
    // and eligibility agrees the step-out gate is the refusal here
    expect(expeditionEligibility(s, zone).reason).toBe("stepOut");
  });

  test("convoy shortfalls ride the same computation (fuel for the far sites)", () => {
    const s = ownerShape();
    s.resources.alloys = 3;
    s.resources.gas = 0;
    const zone = getZone("dark-matter-observatory");
    const shorts = expeditionBenchShorts(s, zone, 1);
    expect(shorts.length).toBe(1);
    expect(shorts[0]!.kind).toBe("gas");
    expect(shorts[0]!.short).toBe(3);
    expect(expeditionEligibility(s, zone).reason).toBe("fuel");
  });

  test("supplies, embers and energy are never bench shorts (not bench-made)", () => {
    const s = ownerShape();
    s.resources.supplies = 0;
    s.resources.embers = 0;
    s.energy = 0;
    const zone = getZone("dark-matter-observatory");
    const kinds = expeditionBenchShorts(s, zone, 1).map((x) => x.kind);
    expect(kinds.includes("alloy")).toBe(true);
    expect(kinds.length).toBe(1);
  });
});

describe("the Prepare walk — source locks", () => {
  test("the pad wires Prepare + both remedies; the modal's numbers are one ledger", () => {
    const pad = src("components/SiteLaunchPad.tsx");
    expect(pad.includes("onPrepare")).toBe(true);
    expect(pad.includes("onBuySupplies")).toBe(true);
    expect(pad.includes("pad.remedySupplies")).toBe(true);
    expect(pad.includes("pad.remedyBench")).toBe(true);
    expect(pad.includes("pad.prepareHintShort")).toBe(true);
    const modal = src("components/RiskModal.tsx");
    expect(modal.includes("play.risk.attritionTitle")).toBe(true);
    expect(modal.includes("play.risk.coverPct")).toBe(false);
    expect(modal.includes("play.risk.cleanReturn")).toBe(false);
  });

  test("play hosts the walk: bench request, sheet return, both pad doors", () => {
    const play = src("routes/play.tsx");
    expect(play.includes("goPrepareAtBench")).toBe(true);
    expect(play.includes("setCircuitSheetZoneId")).toBe(true);
    expect(play.includes("benchRequest")).toBe(true);
    expect(play.includes("onPrepareExpedition={goPrepareAtBench}")).toBe(true);
    expect(play.includes("onPrepareSite={goPrepareAtBench}")).toBe(true);
    const circuit = src("components/CircuitPage.tsx");
    expect(circuit.includes("sheetZoneId")).toBe(true);
    expect(circuit.includes("onPrepare={onPrepareExpedition")).toBe(true);
    const shelf = src("components/WorkshopShelf.tsx");
    expect(shelf.includes("workshop-row-${kind}")).toBe(true);
  });
});

describe("commit honesty — the engine rolls the number the sheet showed", () => {
  // Convicted by the verify drive (2026-10-24): launchExpedition burned
  // the gear FIRST and snapshotted lossPct on the emptied hold, so the
  // owner's accepted 29% resolved at 43% — and a fully-geared run
  // promised 0% rolled 43% too. The snapshot must read the gear the
  // team CARRIES, exactly as the pre-launch pop-up computed it.
  test("the owner's shape: shown 29% is the snapshotted 29%", () => {
    const zone = getZone("dark-matter-observatory");
    const s = ownerShape();
    const shown = lossPct(s, zone, 1);
    expect(shown).toBe(29);
    const res = launchExpedition(s, zone.id, 1, NOW);
    expect(res.ok).toBe(true);
    const exp = s.expeditions[s.expeditions.length - 1];
    expect(exp.lossPct).toBe(shown);
  });

  test("fully geared: shown 0% is the snapshotted 0%", () => {
    const zone = getZone("dark-matter-observatory");
    const s = ownerShape();
    s.resources.alloys = 3;
    expect(lossPct(s, zone, 1)).toBe(0);
    const carriedProt = Math.round(protectionIndex(structuredClone(s), zone, 1) * 100) / 100;
    const res = launchExpedition(s, zone.id, 1, NOW);
    expect(res.ok).toBe(true);
    const exp = s.expeditions[s.expeditions.length - 1];
    expect(exp.lossPct).toBe(0);
    // The protection snapshot reads the carried gear too, not the burn.
    expect(exp.protection).toBe(carriedProt);
  });
});
