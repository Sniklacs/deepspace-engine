// capstones.test.ts — THE WARMONGER CAPSTONES (owner Oct 22 2026):
// one bonus per kind at the ladder's top rung. The pure math lives in
// capstones.ts and the battle scene calls it at its seams (flush,
// umbrella tick, shell detonation, Longeye report loop); these tests
// compose the exact functions the scene runs, in the flush's own
// order, so what is proven here is what the scene does.
import { describe, expect, test } from "bun:test";
import {
  CAPSTONE_CONFIG,
  applySoak,
  bulwarkArmorDivisor,
  bulwarkSoakAtEntry,
  isWarmonger,
  livingWallFor,
  reaverIgnoresAegis,
  siegeFalloffFor,
  wardenRegenTick,
  type CapstoneUnit,
} from "./capstones";
import { aegisAbsorb, aegisEntryPool, rankHealthScale } from "./troop-xp";
import { WARMONGER_RANK, ELITE_RANK } from "./troop-ranks";
import { hasAllSeeingEye, hasLongeyeCover } from "./scene-orders";
import type { SceneUnit } from "./battle-scene-model";

let n = 0;
function cu(partial: Partial<CapstoneUnit> & { kind: string }): CapstoneUnit {
  return {
    side: "attacker",
    state: "holding",
    x: 0.5,
    y: 0.5,
    hp01: 1,
    entryHp01: 1,
    ...partial,
  } as CapstoneUnit;
}

const WM = WARMONGER_RANK; // 11
const ELITE = ELITE_RANK; // 10

describe("WARDEN — field regen", () => {
  test("wounds close over time near a Warmonger Warden — and don't away from him", () => {
    const warden = cu({ kind: "warden", rank: WM, x: 0.5, y: 0.5 });
    const near = cu({ kind: "reaver", rank: 0, x: 0.55, y: 0.5, hp01: 0.5 });
    const far = cu({ kind: "reaver", rank: 0, x: 0.95, y: 0.5, hp01: 0.5 });
    const units = [warden, near, far];
    for (let i = 0; i < 100; i++) wardenRegenTick(units);
    // 100 ticks × 0.004 = 0.4 mended — the near troop is nearly whole.
    expect(near.hp01).toBeCloseTo(0.9, 6);
    expect(far.hp01).toBe(0.5);
  });

  test("regen caps at ENTRY health — a wounded-entry troop mends to his entry, never past", () => {
    const warden = cu({ kind: "warden", rank: WM, x: 0.5, y: 0.5 });
    const hurt = cu({ kind: "bulwark", rank: 0, x: 0.52, y: 0.5, hp01: 0.3, entryHp01: 0.5 });
    const units = [warden, hurt];
    for (let i = 0; i < 200; i++) wardenRegenTick(units);
    expect(hurt.hp01).toBe(0.5);
  });

  test("the dead stay dead, enemies get nothing, a lesser Warden gives nothing", () => {
    const warden = cu({ kind: "warden", rank: WM, x: 0.5, y: 0.5 });
    const dead = cu({ kind: "reaver", rank: 0, x: 0.52, y: 0.5, hp01: 0, state: "dead", entryHp01: 1 });
    const enemy = cu({ kind: "reaver", rank: 0, side: "defender", x: 0.52, y: 0.5, hp01: 0.4 });
    const units = [warden, dead, enemy];
    expect(wardenRegenTick(units)).toBe(0);
    expect(dead.hp01).toBe(0);
    expect(enemy.hp01).toBe(0.4);
    // An Elite (not Warmonger) Warden projects shield, not regen.
    const lesser = cu({ kind: "warden", rank: ELITE, x: 0.5, y: 0.5 });
    const patient = cu({ kind: "reaver", rank: 0, x: 0.52, y: 0.5, hp01: 0.4 });
    expect(wardenRegenTick([lesser, patient])).toBe(0);
    expect(patient.hp01).toBe(0.4);
  });

  test("a Warden does not mend himself with his own aura", () => {
    const warden = cu({ kind: "warden", rank: WM, x: 0.5, y: 0.5, hp01: 0.4, entryHp01: 1 });
    expect(wardenRegenTick([warden])).toBe(0);
    expect(warden.hp01).toBe(0.4);
  });
});

describe("BULWARK — the Living Wall", () => {
  test("the soak is sized off his entry health, Warmonger Bulwarks only", () => {
    expect(bulwarkSoakAtEntry("bulwark", WM, 1)).toBe(1);
    expect(bulwarkSoakAtEntry("bulwark", WM, 0.5)).toBe(0.5);
    expect(bulwarkSoakAtEntry("bulwark", ELITE, 1)).toBe(0);
    expect(bulwarkSoakAtEntry("reaver", WM, 1)).toBe(0);
  });

  test("doubled armor — his divisor is 2, everyone else's is 1", () => {
    expect(bulwarkArmorDivisor({ kind: "bulwark", rank: WM })).toBe(2);
    expect(bulwarkArmorDivisor({ kind: "bulwark", rank: ELITE })).toBe(1);
    expect(bulwarkArmorDivisor({ kind: "warden", rank: WM })).toBe(1);
  });

  test("he covers troops behind him — and only his own, only alive, only close", () => {
    const wall = cu({ kind: "bulwark", rank: WM, x: 0.5, y: 0.5 });
    const covered = cu({ kind: "longeye", rank: 0, x: 0.55, y: 0.52 });
    const far = cu({ kind: "longeye", rank: 0, x: 0.9, y: 0.5 });
    const enemyWall = cu({ kind: "bulwark", rank: WM, side: "defender", x: 0.51, y: 0.5 });
    expect(livingWallFor(covered, [wall, covered])).toBe(wall);
    expect(livingWallFor(far, [wall, far])).toBeNull();
    expect(livingWallFor(covered, [enemyWall, covered])).toBeNull();
    expect(livingWallFor(covered, [{ ...wall, state: "dead" }, covered])).toBeNull();
    // A Bulwark is his own wall: no intercept for a Bulwark target.
    const other = cu({ kind: "bulwark", rank: 0, x: 0.52, y: 0.5 });
    expect(livingWallFor(other, [wall, other])).toBeNull();
    // A lesser Bulwark is just a man: no cover.
    const lesser = cu({ kind: "bulwark", rank: ELITE, x: 0.5, y: 0.5 });
    expect(livingWallFor(covered, [lesser, covered])).toBeNull();
  });

  test("the soak burns on the covered troop's behalf, then it's gone", () => {
    const wall = cu({ kind: "bulwark", rank: WM, soak01: 1 });
    expect(applySoak(wall, 0.3)).toEqual({ soaked: 0.3, rest: 0 });
    expect(wall.soak01).toBeCloseTo(0.7, 9);
    expect(applySoak(wall, 1.5)).toEqual({ soaked: 0.7, rest: 0.8 });
    expect(wall.soak01).toBe(0);
  });

  test("THE FLUSH ORDER, composed: intercept → armor → soak → Aegis → hull", () => {
    // A Warmonger Bulwark at full entry: soak 1.0, Aegis 2.0 (2× his
    // HP), rank health scale 1.4, armor divisor 2. The covered troop
    // takes nothing while the wall stands.
    const wall = cu({
      kind: "bulwark",
      rank: WM,
      x: 0.5,
      y: 0.5,
      soak01: bulwarkSoakAtEntry("bulwark", WM, 1),
      aegis01: aegisEntryPool(WM, 1),
    });
    const covered = cu({ kind: "longeye", rank: 0, x: 0.55, y: 0.5 });
    const units = [wall, covered];
    // One ledger entry, paid exactly the way flushDamage pays it.
    const pay = (amt: number) => {
      const w = livingWallFor(covered, units);
      const u = w ?? covered;
      let hpDmg = amt / (1 * rankHealthScale(u.rank) * bulwarkArmorDivisor(u));
      if (w) hpDmg = applySoak(u, hpDmg).rest;
      const pool = u.aegis01 ?? 0;
      if (pool > 0 && hpDmg > 0) {
        const burn = aegisAbsorb(pool, hpDmg);
        u.aegis01 = burn.pool;
        hpDmg = burn.hpLoss;
      }
      if (hpDmg > 0) u.hp01 -= hpDmg;
    };
    pay(2.8); // hpDmg 2.8/(1.4×2) = 1.0 → the SOAK eats all of it
    expect(wall.soak01).toBe(0);
    expect(wall.aegis01).toBe(2);
    expect(wall.hp01).toBe(1);
    expect(covered.hp01).toBe(1);
    pay(2.8); // soak gone → the AEGIS eats the next 1.0
    expect(wall.aegis01).toBe(1);
    expect(wall.hp01).toBe(1);
    pay(5.6); // hpDmg 2.0 → Aegis eats 1.0, hull takes 1.0 — he falls covering her
    expect(wall.aegis01).toBe(0);
    expect(wall.hp01).toBe(0);
    expect(covered.hp01).toBe(1);
  });
});

describe("REAVER — shield ignore", () => {
  test("only a Warmonger Reaver's fire ignores the Aegis", () => {
    expect(reaverIgnoresAegis("reaver", true)).toBe(true);
    expect(reaverIgnoresAegis("reaver", false)).toBe(false);
    expect(reaverIgnoresAegis("bulwark", true)).toBe(false);
    expect(reaverIgnoresAegis(undefined, undefined)).toBe(false);
  });

  test("a troop can die with his Aegis still unspent (flush composition)", () => {
    // Warmonger target: Aegis 2.0, rank health scale 1.4.
    const pay = (target: CapstoneUnit, amt: number, srcKind?: string, srcWarmonger?: boolean) => {
      let hpDmg = amt / (1 * rankHealthScale(target.rank) * bulwarkArmorDivisor(target));
      const pool = reaverIgnoresAegis(srcKind, srcWarmonger) ? 0 : (target.aegis01 ?? 0);
      if (pool > 0 && hpDmg > 0) {
        const burn = aegisAbsorb(pool, hpDmg);
        target.aegis01 = burn.pool;
        hpDmg = burn.hpLoss;
      }
      if (hpDmg > 0) target.hp01 -= hpDmg;
    };
    const vsBulwark = cu({ kind: "warden", rank: WM, aegis01: aegisEntryPool(WM, 1) });
    pay(vsBulwark, 1.4, "bulwark", true); // hpDmg 1.0 — the Aegis eats it
    expect(vsBulwark.aegis01).toBe(1);
    expect(vsBulwark.hp01).toBe(1);
    const vsReaver = cu({ kind: "warden", rank: WM, aegis01: aegisEntryPool(WM, 1) });
    pay(vsReaver, 1.4, "reaver", true); // same hit — the Aegis never sees it
    expect(vsReaver.aegis01).toBe(2);
    expect(vsReaver.hp01).toBe(0); // dead, shield unspent
  });
});

describe("THUNDER — radius incineration", () => {
  test("full damage across the whole radius, nothing outside it", () => {
    expect(siegeFalloffFor(true, 2)).toBe(1);
    expect(siegeFalloffFor(true, 15)).toBe(1);
    expect(siegeFalloffFor(true, 20)).toBe(1);
    expect(siegeFalloffFor(true, 20.5)).toBe(0);
    // A normal Thunder still falls off by ring.
    expect(siegeFalloffFor(false, 2)).toBe(1);
    expect(siegeFalloffFor(false, 15)).toBe(0.3);
    expect(siegeFalloffFor(false, 20)).toBe(0.1);
    expect(siegeFalloffFor(false, 21)).toBe(0);
  });
});

describe("LONGEYE — the All-Seeing Eye (scene-orders seam)", () => {
  function su(partial: Partial<SceneUnit> & { kind: SceneUnit["kind"] }): SceneUnit {
    return {
      id: `s${n++}`,
      side: "attacker",
      tier: 1,
      vector: "MAIN",
      squadId: "A0",
      x: 0.3,
      y: 0.5,
      tx: 0.4,
      ty: 0.5,
      hp01: 1,
      state: "holding",
      enterAtS: 30,
      ...partial,
    };
  }

  test("sector-bound eyes report only their own vector — the Warmonger eye reports all", () => {
    // Plain Longeye on FLANK_LEFT (squad A1): covers FLANK_LEFT only.
    const plain = su({ kind: "longeye", rank: ELITE, squadId: "A1", vector: "FLANK_LEFT" });
    const units = [plain];
    expect(hasLongeyeCover(units, "FLANK_LEFT")).toBe(true);
    expect(hasLongeyeCover(units, "MAIN")).toBe(false);
    expect(hasAllSeeingEye(units)).toBe(false);
    // The report loop's condition, as the scene evaluates it:
    const reported = (v: "MAIN" | "FLANK_LEFT" | "REAR") => hasLongeyeCover(units, v) || hasAllSeeingEye(units);
    expect(reported("MAIN")).toBe(false);
    expect(reported("FLANK_LEFT")).toBe(true);
    // Raise her to Warmonger: every vector reports.
    const eye = su({ kind: "longeye", rank: WM, squadId: "A1", vector: "FLANK_LEFT" });
    const units2 = [eye];
    expect(hasAllSeeingEye(units2)).toBe(true);
    const reported2 = (v: "MAIN" | "FLANK_LEFT" | "REAR") => hasLongeyeCover(units2, v) || hasAllSeeingEye(units2);
    expect(reported2("MAIN")).toBe(true);
    expect(reported2("REAR")).toBe(true);
    // Dead eyes see nothing; enemy eyes are not ours.
    expect(hasAllSeeingEye([su({ kind: "longeye", rank: WM, state: "dead" })])).toBe(false);
    expect(hasAllSeeingEye([su({ kind: "longeye", rank: WM, side: "defender", squadId: "D" })])).toBe(false);
    // isWarmonger is the gate the scene stamps shells/reavers with.
    expect(isWarmonger({ rank: WM })).toBe(true);
    expect(isWarmonger({ rank: ELITE })).toBe(false);
    expect(CAPSTONE_CONFIG.wardenRegenPerTick01).toBeGreaterThan(0);
  });
});
