// ReportDoors.test.ts — wiring pins for the report doors (owner, Nov
// 13 2026). Source pins in the PlanetSheet.test.ts precedent: they
// guard the WIRING (each surface renders the doors, the panel
// consumes the preset) — the behavior itself is proven by the flow
// drive (flow-check/report-doors-drive.mjs), never by these strings.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(HERE, f), "utf-8");

describe("the doors stand on every report surface", () => {
  test("ReportDoors renders all three doors with their gate lines", () => {
    const src = read("ReportDoors.tsx");
    expect(src).toContain("-fly-door");
    expect(src).toContain("-raid-door");
    expect(src).toContain("-rally-door");
    expect(src).toContain("reports.flyGateCrossing");
    expect(src).toContain("reports.raidGateNoColonies");
    expect(src).toContain("reports.raidGateNoneRaidable");
    expect(src).toContain("reports.rallyGateNoAlliance");
  });

  test("the planet sheet's live report carries the doors (fly = its FLY THERE section)", () => {
    const src = read("PlanetSheet.tsx");
    expect(src).toContain("<ReportDoors");
    expect(src).toContain('idPrefix="planet"');
    expect(src).toContain("includeFly={false}");
  });

  test("the shelf re-opens archived reports with the full site list and the doors", () => {
    const src = read("ProbeReportsShelf.tsx");
    expect(src).toContain('data-testid="probe-reports-shelf"');
    expect(src).toContain('data-testid="archive-report-view"');
    expect(src).toContain('data-testid="archive-charted-sites"');
    expect(src).toContain('idPrefix="archive"');
    // The FULL filed list — never the sheet's first-six slice.
    expect(src).not.toContain("slice(0, 6)");
  });

  test("the desk renders the shelf and the raid door's focus banner", () => {
    const src = read("WorldMapView.tsx");
    expect(src).toContain("<ProbeReportsShelf");
    expect(src).toContain('data-testid="report-raid-focus"');
    expect(src).toContain("reports.raidFocusLine");
    expect(src).toContain("requestRallyPreset");
  });

  test("the muster board consumes the rally preset and ACKs it by seq", () => {
    const src = read("RallyMusterPanel.tsx");
    expect(src).toContain("rallyPresetSnapshot");
    expect(src).toContain("clearRallyPreset(rallyPreset.worldId, rallyPreset.seq)");
    expect(src).toContain("setXwWorld(rallyPreset.worldId)");
  });
});
