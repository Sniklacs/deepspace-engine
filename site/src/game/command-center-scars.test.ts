// ===========================================================================
// COMMAND CENTER SCARS — the null hunt pins (Nov 24 2026).
//
// Hans walked the Command Center and met raw NULLs on the glass and an
// error that surfaced. The convicted family, reproduced on glass by
// flow-check/command-center-scar-drive.mjs before this fix:
//   · a known colony whose ownerName never landed printed
//     "null's Colony" (colonyMarkerName interpolated the raw value);
//   · a null incoming-raid entry threw inside buildGlobeMarkers
//     (reading 'resolved'), and a raid with attackerNames null threw
//     on .join — on the pre-boundary build the throw unmounted the
//     whole app (the room's #root stood empty);
//   · ensureWorldMap checked only that the containers were arrays —
//     the ENTRIES were never repaired, so the read path sailed the
//     scars straight into the room.
//
// The cure is two walls, both pinned here: heal at the owning ensure
// (ensureWorldMap), and a derivation that reads scarred records as
// honest unknowns instead of throwing or printing raw values.
// ===========================================================================
import { describe, expect, test } from "bun:test";
import { buildGlobeMarkers } from "./globe-layers";
import { colonyMarkerName, ensureWorldMap, type WorldMapState } from "./worldmap";

const NOW = 1_800_000_000_000;

function scarredWorldMap(): WorldMapState {
  return {
    known: {
      "w:col-a": { id: "col-a", serverId: "w", ownerName: "Kaaroth", race: "draconians", status: "active", lastScouted: NOW },
      "w:col-scar": { id: "col-scar", serverId: "w", ownerName: null, race: "draconians", status: "active", lastScouted: NOW },
      "w:col-null": null,
    },
    raids: [],
    raidWarnings: [],
    incomingRaids: [
      null,
      { raidId: "r-scar", attackerNames: null, landsAt: NOW + 60_000, resolved: false },
      { raidId: "r-ok", attackerNames: ["Vey"], landsAt: NOW + 60_000, resolved: false },
    ],
    reportArchive: [],
    shipArrivals: [],
    visitingShips: [],
  } as unknown as WorldMapState;
}

function stateOver(wm: WorldMapState) {
  return {
    gameId: "g1",
    playerName: "Hans",
    worldMap: wm,
    memorials: [],
  } as unknown as Parameters<typeof buildGlobeMarkers>[0];
}

describe("colonyMarkerName — the print seam", () => {
  test("a real name keeps its possessive", () => {
    expect(colonyMarkerName("Hans")).toBe("Hans's Colony");
  });
  test("a null name reads as an unknown colony, never a raw null", () => {
    expect(colonyMarkerName(null as unknown as string)).toBe("Unknown colony");
    expect(colonyMarkerName(undefined as unknown as string)).toBe("Unknown colony");
    expect(colonyMarkerName("")).toBe("Unknown colony");
  });
});

describe("ensureWorldMap — the heal at the owning ensure", () => {
  test("strikes non-record known entries and heals an unreadable owner name", () => {
    const wm = scarredWorldMap();
    ensureWorldMap({ worldMap: wm }, NOW);
    expect(Object.keys(wm.known).sort()).toEqual(["w:col-a", "w:col-scar"]);
    expect(wm.known["w:col-scar"].ownerName).toBe("Unknown");
    expect(wm.known["w:col-a"].ownerName).toBe("Kaaroth");
  });
  test("strikes non-record raid entries and coerces attackerNames to strings", () => {
    const wm = scarredWorldMap();
    ensureWorldMap({ worldMap: wm }, NOW);
    expect(wm.incomingRaids.map((r) => r.raidId)).toEqual(["r-scar", "r-ok"]);
    expect(wm.incomingRaids[0].attackerNames).toEqual([]);
    expect(wm.incomingRaids[1].attackerNames).toEqual(["Vey"]);
  });
});

describe("buildGlobeMarkers — the derivation's second wall", () => {
  test("raw scarred records (no ensure) neither throw nor print raw nulls", () => {
    const ms = buildGlobeMarkers(stateOver(scarredWorldMap()), NOW);
    const raid = ms.find((m) => m.id === "raid:r-scar");
    expect(raid?.label).toBe("Unknown raiders");
    const scar = ms.find((m) => m.id === "colony:w:col-scar");
    expect(scar?.label).toBe("Unknown colony");
    for (const m of ms) {
      expect(`${m.label} ${m.sublabel}`).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    }
  });
  test("after the ensure, the same records read healed", () => {
    const wm = scarredWorldMap();
    ensureWorldMap({ worldMap: wm }, NOW);
    const ms = buildGlobeMarkers(stateOver(wm), NOW);
    expect(ms.find((m) => m.id === "colony:w:col-scar")?.label).toBe("Unknown's Colony");
    expect(ms.find((m) => m.id === "raid:r-scar")?.label).toBe("Unknown raiders");
    expect(ms.some((m) => m.id === "colony:w:col-null")).toBe(false);
  });
});
