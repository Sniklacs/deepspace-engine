// THE CROSSHAIR RANGEFINDER (owner, Nov 12 2026 — the raid kit
// law): every surface that carries a crosshair shows a live distance
// readout in meters — to the designated/aimed target when there is
// one, otherwise to the terrain point under the crosshair. The ask,
// in the owner's shape: he stood with a Trebuchet that reaches
// 4,828 m and troops he could only read at 1,000 m and had to walk
// the difference under fire to learn it. The number stands at the
// crosshair now, before the walk.
//
// The readout is PLAIN TEXT — bare words with a shadow, no box that
// blocks the field (the bare-text report style). This module owns
// the two pure reads every surface shares: the words themselves,
// and the terrain strike of a view ray.

/** The readout's words: whole meters, plainly. ("128 m") */
export function rangefinderText(distM: number): string {
  if (!Number.isFinite(distM) || distM < 0) return "";
  return `${Math.round(distM)} m`;
}

/** March a view ray to the terrain point under the crosshair.
 *
 *  The caller supplies its own camera truth: the eye's ground
 *  position (x, z) and ABSOLUTE height, the view's ground direction
 *  (dirX, dirZ — unit), and the ray's height slope (absolute height
 *  gained per meter of forward travel — GroundView's projection
 *  reads it straight off its pitch term, so the strike is the point
 *  the glyph actually covers). `heightAt` is the caller's terrain
 *  read. Returns the distance ALONG THE RAY (meters) to the first
 *  strike, or null when the ray holds sky out to maxM. */
export function terrainRangeM(
  heightAt: (x: number, z: number) => number,
  eyeX: number,
  eyeZ: number,
  eyeH: number,
  dirX: number,
  dirZ: number,
  slopePerM: number,
  maxM: number,
): number | null {
  const STEP_M = 1;
  let prevT = 0;
  let prevGap = eyeH - heightAt(eyeX, eyeZ);
  if (prevGap <= 0) return 0;
  for (let t = STEP_M; t <= maxM; t += STEP_M) {
    const x = eyeX + dirX * t;
    const z = eyeZ + dirZ * t;
    const gap = eyeH + slopePerM * t - heightAt(x, z);
    if (gap <= 0) {
      // Refine inside the final step by the gap's own crossing.
      const k = prevGap / (prevGap - gap);
      return prevT + (t - prevT) * k;
    }
    prevT = t;
    prevGap = gap;
  }
  return null;
}
