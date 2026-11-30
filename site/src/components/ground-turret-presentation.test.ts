// ground-turret-presentation.test.ts — THE STANDING TURRET RULE
// (owner grade, 2026-11-02, TEST 4bbbcdf): Hans stood on the ground
// in front of his freshly emplaced Trebuchet and asked "is that
// supposed to be a turret?" What the ground view showed him was a
// scene BOX whose wall face had been re-faced with the kind's cutout
// composited onto a steel mounting plate — a flat grey panel with a
// painting pasted on it, drawn by the raycast wall pass.
//
// The rule these pins hold: in the ground view an emplaced turret is
// NOT a wall. Its box leaves the wall ray (no paint, no depth), and
// the machine stands on the figure seam — its approved cutout on a
// low mount, contact shadow at its feet, crown at the box's own
// height — in the ONE distance-sorted figure pass with every other
// standing body. The box itself stays in the model untouched:
// collision, camera, targeting and the optics seats read it exactly
// as before. Presentation changed; behavior did not.
//
// These pins follow the exit-law.test.ts precedent (source pins with
// .includes() + toBe; bun:test's Matchers here has no toContain).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(HERE, "GroundView.tsx"), "utf-8");
const model = readFileSync(join(HERE, "../game/ground/ground-model.ts"), "utf-8");
const has = (needle: string) => src.includes(needle);
const count = (needle: string) => src.split(needle).length - 1;

describe("ground turret presentation — the box no longer paints", () => {
  test("the wall ray walks past turret boxes", () => {
    expect(has('if (b.kind === "turret") continue;')).toBe(true);
  });

  test("the plate bake is retired — no turret face is composited onto a panel", () => {
    expect(has("paintTurretFace")).toBe(false);
  });

  test("the stand-in figure still comes from the baked wall slot until the cutout lands", () => {
    expect(has("fallbackTurretSkin")).toBe(true);
    expect(has("turretFallbackSkins")).toBe(true);
  });
});

describe("ground turret presentation — the machine stands on the figure seam", () => {
  test("every turret box with a kind collects a figure job", () => {
    expect(has('if (b.kind !== "turret" || !b.kitKind) continue;')).toBe(true);
    expect(has("run: () => drawTurretFigure(b)")).toBe(true);
  });

  test("the standing draw reads the figure spec — feet on the mount, crown at the box height", () => {
    expect(has("turretFigureSpec(box)")).toBe(true);
    expect(has("spec.baseH")).toBe(true);
    expect(has("spec.topH")).toBe(true);
  });

  test("the mount is drawn from the pedestal constants, not a painted panel", () => {
    expect(has("TURRET_PEDESTAL_BASE_HALF_M")).toBe(true);
    expect(has("TURRET_PEDESTAL_TOP_HALF_M")).toBe(true);
  });

  test("the machine wears its loaded approved cutout first, the stand-in second", () => {
    expect(has("turretSkinRef.current.get(box.kitKind) ?? fallbackTurretSkin(box.kitKind)")).toBe(true);
  });

  test("a still-building turret grows out of its mount (build clip honored)", () => {
    expect(has("turretBuildClip(box)")).toBe(true);
  });

  test("the skins load once at the component seam, one per wall-slot kind", () => {
    expect(has("turretBodySkin(kind)")).toBe(true);
    expect(has("Object.keys(TEX_TURRET_BY_KIND)")).toBe(true);
  });
});

describe("ground turret presentation — ONE figure order for every standing body", () => {
  test("the shared job list and its far-to-near sort exist", () => {
    expect(has("const figJobs: FigJob[] = [];")).toBe(true);
    expect(has("figJobs.sort((a, b) => b.d2 - a.d2);")).toBe(true);
  });

  test("the flush runs twice — ahead of the bolts in a fight, and after the fight block", () => {
    expect(count("flushFigures();")).toBe(2);
  });

  test("the Chorus no longer sorts alone — its members collect jobs like everyone else", () => {
    expect(has("const sorted = [...fight.members].sort(")).toBe(false);
    expect(has("figJobs.push({ d2: figDist2(m.x, m.z), run: () => {")).toBe(true);
  });

  test("trees, the hero's ring and the staged lines collect jobs too", () => {
    expect(has("run: () => drawFigure(skinC, fx, tr.z, tr.heightM)")).toBe(true);
    // The ring member's job body grew at the ground-troops merge: it
    // now also paints the member's muzzle flash inside the same job
    // (the flash belongs to the body's moment in the sorted pass).
    // The pin's intent stands — the member collects a figJob that
    // draws his figure — asserted on the merged shape.
    expect(has("figJobs.push({ d2: figDist2(wx, wz), run: () => {")).toBe(true);
    expect(has("const r = drawFigure(skinP, wx, wz, FIGURE_HEIGHT);")).toBe(true);
    expect(has("run: () => drawFigure(skinC, fx, c.z - 8.5, FIGURE_HEIGHT)")).toBe(true);
  });
});

describe("ground turret presentation — behavior is untouched (the model still owns the box)", () => {
  test("the scene still builds turret boxes with their kind at the same dims", () => {
    expect(model.includes('kind: "turret"')).toBe(true);
    expect(model.includes("kitKind: k.kind")).toBe(true);
    expect(model.includes("height: 2.0")).toBe(true);
  });
});
