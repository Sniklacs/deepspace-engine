// BEACHHEAD FIGURES + LAYERS + TACTICAL GEOMETRY — the pure laws
// behind the wide picture's painted troops (owner, Nov 1 2026).
// Pins: satellite honesty (mine exact / chorus band / others
// presence-only), the 40-figure screen budget with allegiance-first
// allocation, the section strike (a sector = 1609.34 m), honest
// range geometry, the Aegis placement read, and the globe-pattern
// layer state.
import { describe, expect, test } from "bun:test";
import {
  FIGURE_SCREEN_CAP,
  MARCH_FIGURE_CAP,
  SCAN_FIGURES_ZOOM,
  chorusBandForPower,
  chorusFiguresForKinds,
  figureBudgetForZoom,
  figureHeightPx,
  marchDirForHeading,
  marchingFigures,
  markerKindsForCounts,
  musterOffsets,
  planFigures,
  repFiguresForCounts,
  type FigureSiteInput,
} from "./beachhead-figures";
import {
  BEACHHEAD_LAYERS,
  defaultLayerState,
  layerStateFromStored,
} from "./beachhead-layers";
import {
  coverageAtPoint,
  distanceM,
  gunCoversPoint,
  isArcingSiege,
  placementCoverage,
  rangeRadiiWu,
  sectionFrameOf,
  type GunSite,
} from "./beachhead-tactical";
import { seedFirstStripBeachhead } from "./beachheads";

const T0 = 1_700_000_000_000;
const bh2 = () => ({ sectors: [{ id: "s1" }, { id: "s2" }] });

describe("rep figures — a muster, not a census", () => {
  test("buckets: 1–9 one rep, 10–29 two, 30+ three, per kind present", () => {
    expect(repFiguresForCounts({ bulwark: 1 }, "front").length).toBe(1);
    expect(repFiguresForCounts({ bulwark: 9 }, "front").length).toBe(1);
    expect(repFiguresForCounts({ bulwark: 10 }, "front").length).toBe(2);
    expect(repFiguresForCounts({ bulwark: 30 }, "front").length).toBe(3);
    expect(repFiguresForCounts({ bulwark: 0, reaver: 4 }, "front").map((f) => f.kind)).toEqual(["reaver"]);
  });
  test("kind order is the roster order (shield, rifles, eyes, siege, wardens)", () => {
    const kinds = repFiguresForCounts({ warden: 1, bulwark: 1, thunder: 1 }, "front").map((f) => f.kind);
    expect(kinds).toEqual(["bulwark", "thunder", "warden"]);
  });
});

describe("chorus figures — kinds present, never counts", () => {
  test("one figure per kind regardless of the garrison's size", () => {
    const f = chorusFiguresForKinds({ bulwark: 60, longeye: 1 }, "front");
    expect(f.length).toBe(2);
  });
  test("bands strike against the seed: picket / garrison / strongpoint", () => {
    expect(chorusBandForPower(13, 13)).toBe("Picket");
    expect(chorusBandForPower(15, 13)).toBe("Garrison");
    expect(chorusBandForPower(40, 13)).toBe("Strongpoint");
  });
});

describe("planFigures — the thousand-player budget", () => {
  const mine = (id: string, n: number): FigureSiteInput => ({
    id, allegiance: "mine", counts: { bulwark: n }, dir: "front",
  });
  test("under budget: figures everywhere, mine badge is the exact total only on markers", () => {
    const plans = planFigures([mine("b-1", 5), mine("b-2", 5)]);
    expect(plans.get("b-1")?.mode).toBe("figures");
    expect(plans.get("b-1")?.figures.length).toBe(1);
  });
  test("past the cap, later sites collapse to markers — mine first by allegiance", () => {
    const sites: FigureSiteInput[] = [];
    for (let i = 0; i < 30; i++) sites.push(mine(`b-${i}`, 40)); // 3 reps each = 90 wanted
    const plans = planFigures(sites);
    const modes = [...plans.values()].map((p) => p.mode);
    expect(modes.filter((m) => m === "figures").length).toBe(13); // 13×3 = 39 ≤ 40
    expect(modes.filter((m) => m === "marker").length).toBe(17);
    const marker = [...plans.values()].find((p) => p.mode === "marker");
    expect(marker?.badge).toBe("40"); // mine: exact total on the badge
  });
  test("a chorus site over budget badges a BAND, never a number", () => {
    const sites: FigureSiteInput[] = [
      { id: "c-1", allegiance: "chorus", counts: { bulwark: 6, longeye: 3, thunder: 2, warden: 2 }, power: 13, seedPowerRef: 13, dir: "front" },
    ];
    // budget 2 < 4 kind-figures → marker
    const plans = planFigures(sites, 2);
    expect(plans.get("c-1")?.mode).toBe("marker");
    expect(plans.get("c-1")?.badge).toBe("Picket");
  });
  test("other players: marker, no badge, no figures — presence only", () => {
    const plans = planFigures([{ id: "o-1", allegiance: "other", counts: { bulwark: 99 }, dir: "front" }]);
    expect(plans.get("o-1")?.mode).toBe("marker");
    expect(plans.get("o-1")?.badge).toBeNull();
    expect(plans.get("o-1")?.figures.length).toBe(0);
  });
  test("empty site renders nothing; a lone hero still stands", () => {
    const plans = planFigures([
      { id: "e-1", allegiance: "mine", counts: {}, dir: "front" },
      { id: "h-1", allegiance: "mine", counts: {}, heroId: "ohya", dir: "front" },
    ]);
    expect(plans.get("e-1")?.mode).toBe("none");
    expect(plans.get("h-1")?.mode).toBe("figures");
    expect(plans.get("h-1")?.figures[0]).toMatchObject({ kind: "hero", heroId: "ohya" });
  });
  test("the cap is the pencil the owner strikes: 40", () => {
    expect(FIGURE_SCREEN_CAP).toBe(40);
  });
});

describe("figure scale — struck for the scan distance", () => {
  test("at fit a figure stands 24px (above the 14px glyph floor)", () => {
    expect(figureHeightPx(1)).toBe(24);
  });
  test("grows with √zoom, capped at 62", () => {
    expect(figureHeightPx(4)).toBe(48);
    expect(figureHeightPx(100)).toBe(62);
  });
  test("muster offsets centre the row", () => {
    expect(musterOffsets(1, 20)).toEqual([0]);
    const three = musterOffsets(3, 20);
    expect(three[1]).toBe(0);
    expect(three[0]).toBeCloseTo(-three[2]);
  });
});

describe("layers — the globe's pattern, the owner's list", () => {
  test("five switches: his four + range arcs, all on by default", () => {
    expect(BEACHHEAD_LAYERS.map((l) => l.id)).toEqual(["mine", "others", "enemy", "bunkers", "overlays"]);
    expect(Object.values(defaultLayerState()).every(Boolean)).toBe(true);
  });
  test("stored state parses over defaults; corrupt reads as defaults", () => {
    expect(layerStateFromStored('{"enemy":false}').enemy).toBe(false);
    expect(layerStateFromStored('{"enemy":false}').mine).toBe(true);
    expect(layerStateFromStored("not json").enemy).toBe(true);
    expect(layerStateFromStored(null).bunkers).toBe(true);
  });
});

describe("tactical geometry — the section strike", () => {
  test("a sector IS a section: frame width 1609.34 m, band from the sector", () => {
    const bh = seedFirstStripBeachhead({ id: "bh-t", name: "T", worldId: "w", now: T0 });
    const b = bh.bunkers[0];
    const frame = sectionFrameOf(bh, b);
    expect(frame?.sizeM).toBe(1609.34);
    expect(frame?.x0).toBe(0);
    expect(frame?.x1).toBe(0.5);
  });
  test("distance: one sector of front on a 2-sector strip = 1609.34 m", () => {
    expect(distanceM(bh2(), 0, 0.5, 0.5, 0.5)).toBeCloseTo(1609.34, 1);
    expect(distanceM(bh2(), 0.25, 0, 0.25, 1)).toBeCloseTo(1609.34, 1);
  });
  test("trebuchet radii: 4828 m = 3 sections across in x on a 2-sector strip (1.5 of width)", () => {
    const { rx, ry } = rangeRadiiWu(bh2(), 4828);
    expect(rx).toBeCloseTo(4828 / (2 * 1609.34), 4);
    expect(ry).toBeCloseTo(4828 / 1609.34, 4); // 3.0 — three sections deep
  });
});

describe("coverage — honest arcs, the Aegis read", () => {
  const thresherAt = (x: number, y: number): GunSite => ({ x, y, kind: "rocket-turret", allegiance: "chorus", spotId: "c-1" });
  test("the Thresher (2414 m) covers a bunker 322 m away and not one 2 sections off", () => {
    const g = thresherAt(0.3, 0.5);
    expect(gunCoversPoint(bh2(), g, 0.4, 0.5)).toBe(true); // ~322 m
    expect(gunCoversPoint(bh2(), g, 0.3, 0.5)).toBe(true);
    // Just past 2414 m of world-x on this strip (3218.68 m wide): outside.
    expect(coverageAtPoint(bh2(), [g], 0.3 + 2414 / 3218.68 + 0.01, 0.5).length).toBe(0);
  });
  test("arcing siege = thunder / thresher / trebuchet; direct fire is not", () => {
    expect(isArcingSiege("rocket-turret")).toBe(true);
    expect(isArcingSiege("trebuchet")).toBe(true);
    expect(isArcingSiege("thunder-turret")).toBe(true);
    expect(isArcingSiege("chaingun")).toBe(false);
  });
  test("the canonical plant: Aegis under a Thresher's arc answers it", () => {
    const cov = placementCoverage(bh2(), [thresherAt(0.3, 0.5)], 0.4, 0.5, "aegis-interceptor");
    expect(cov.incoming.length).toBe(1);
    expect(cov.incomingArcing.length).toBe(1);
    expect(cov.aegisAnswersHere).toBe(true);
    const notAegis = placementCoverage(bh2(), [thresherAt(0.3, 0.5)], 0.4, 0.5, "chaingun");
    expect(notAegis.aegisAnswersHere).toBe(false);
  });
});

describe("altitude law — scan aggregates, descent resolves (Nov 3 2026)", () => {
  test("the budget is shut at scan and open at sector height", () => {
    expect(figureBudgetForZoom(1)).toBe(0);
    expect(figureBudgetForZoom(SCAN_FIGURES_ZOOM - 0.01)).toBe(0);
    expect(figureBudgetForZoom(SCAN_FIGURES_ZOOM)).toBe(FIGURE_SCREEN_CAP);
    expect(figureBudgetForZoom(30)).toBe(FIGURE_SCREEN_CAP);
    expect(figureBudgetForZoom(3, 7)).toBe(7);
  });
  test("a zero budget plans every site as its group marker — honesty intact", () => {
    const sites: FigureSiteInput[] = [
      { id: "bk-1", allegiance: "mine", counts: { bulwark: 12, reaver: 3 }, dir: "front" },
      { id: "bk-2", allegiance: "chorus", counts: { bulwark: 40 }, power: 30, seedPowerRef: 13, dir: "front" },
      { id: "bk-3", allegiance: "other", dir: "front" },
    ];
    const plans = planFigures(sites, figureBudgetForZoom(1));
    expect(plans.get("bk-1")?.mode).toBe("marker");
    expect(plans.get("bk-1")?.badge).toBe("15");
    expect(plans.get("bk-2")?.mode).toBe("marker");
    expect(plans.get("bk-2")?.badge).toBe("Garrison");
    expect(plans.get("bk-3")?.mode).toBe("marker");
    expect(plans.get("bk-3")?.badge).toBeNull();
  });
  test("marker minis are distinct kinds present, roster order, capped", () => {
    expect(markerKindsForCounts({ warden: 2, bulwark: 1, thunder: 9, reaver: 1 })).toEqual([
      "bulwark",
      "reaver",
      "thunder",
    ]);
    expect(markerKindsForCounts({})).toEqual([]);
    expect(markerKindsForCounts({ longeye: 1 }, 3)).toEqual(["longeye"]);
  });
});

describe("marching figures — my columns wear their real parts (Nov 3 2026)", () => {
  test("facing follows the travel heading: away = back, toward = front", () => {
    expect(marchDirForHeading(-Math.PI / 2)).toBe("back"); // due north, away
    expect(marchDirForHeading(Math.PI / 2)).toBe("front"); // due south, toward
    expect(marchDirForHeading(0)).toBe("front"); // due east, across the front
    expect(marchDirForHeading(Math.PI)).toBe("front"); // due west
    expect(marchDirForHeading(-Math.PI / 4)).toBe("back"); // north-east, away
  });
  test("the file is the rep buckets of the column's own counts, under the cap", () => {
    const figs = marchingFigures({ bulwark: 35, reaver: 12 }, -Math.PI / 2);
    expect(figs.map((f) => f.kind)).toEqual(["bulwark", "bulwark", "bulwark", "reaver", "reaver"]);
    expect(figs.every((f) => f.dir === "back")).toBe(true);
    const big = marchingFigures({ bulwark: 99, reaver: 99, longeye: 99, thunder: 99, warden: 99 }, 0);
    expect(big.length <= MARCH_FIGURE_CAP).toBe(true);
    expect(marchingFigures({}, 0)).toEqual([]);
  });
});
