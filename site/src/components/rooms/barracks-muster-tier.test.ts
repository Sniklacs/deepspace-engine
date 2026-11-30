// barracks-muster-tier.test.ts — wiring pins for the muster tier
// carve (owner, Nov 30 2026: he tapped the T2 stone on the Warden's
// muster page and the carved stats never moved). Source pins in the
// PlanetSheet.test.ts precedent: they guard the WIRING — the carve
// rows read the muster-tier composition — while the composition's
// math is proven in game/war/troop-xp.test.ts ("muster-tier
// composition — the carve moves with the tier stones").
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(HERE, "BarracksRoom.tsx"), "utf-8");

/** The cave carve block only (the wall stats the commander reads
 *  while the muster stones stand below them). */
const carve = src.slice(src.indexOf('data-testid="cave-carve"'), src.indexOf('data-testid="cave-bulge-stand"'));

describe("the muster carve moves with the tier stones", () => {
  test("the carve stands in the source the pins read", () => {
    expect(carve.length).toBeGreaterThan(0);
    expect(carve).toContain("<dt>Attack</dt>");
    expect(carve).toContain("<dt>Guard ÷</dt>");
    expect(carve).toContain("<dt>Health</dt>");
    expect(carve).toContain("<dt>Speed</dt>");
  });

  test("Attack reads the selected muster tier composed on the rank factor", () => {
    expect(carve).toContain("{fx(musterAttackMul(stage, mTier))}");
    expect(carve).not.toContain("{fx(rankAttackMul(stage))}");
  });

  test("Guard reads the selected muster tier composed on the rank divisor", () => {
    expect(carve).toContain("{fx(musterDefenseDivisor(stage, mTier))}");
    expect(carve).not.toContain("{fx(rankDefenseDivisor(stage))}");
  });

  test("Health and Speed stay rank-only — combat never tier-scales them, so the carve must not either", () => {
    expect(carve).toContain("{fx(rankHealthScale(stage))}");
    expect(carve).toContain("{fx(rankSpeedMul(stage))}");
  });

  test("the tier stones still set the one mTier the carve reads", () => {
    expect(src).toContain("tier power ×{tierPowerMult(mTier)}");
    expect(src).toContain("setMTier(tr)");
  });
});
