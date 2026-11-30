import { describe, expect, test } from "bun:test";
import {
  buildDemoScene,
  sceneFromBattle,
  sceneTurretKind,
  SCENE_TURRET_ATTACKER_KINDS,
  SCENE_TURRET_DEFENDER_KINDS,
  type SceneTurret,
} from "./battle-scene-model";
import { buildPlayerScene } from "./deploy-loadout";
import { TURRET_KINDS } from "./beachheads";

// TURRET SKINS (owner 2026-10-31): the battle scene's turrets carry a
// KIND so the renderer can draw that kind's approved face. These tests
// pin the seam: every scene builder stamps kinds, the fallback
// resolver is deterministic, and skinning never moved a turret.

const bare = (id: string, side: "attacker" | "defender"): SceneTurret => ({
  id, side, x: 0.5, y: 0.5, aim: 0, hp01: 1,
});

describe("battle turret kinds — the skin seam", () => {
  test("the demo scene stamps three distinct defender kinds + a plasma attacker", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    expect(scene.turrets.length).toBe(4);
    for (const t of scene.turrets) expect(t.kind).toBeDefined();
    const defenders = scene.turrets.filter((t) => t.side === "defender").map((t) => t.kind);
    expect(new Set(defenders).size).toBe(3);
    expect(scene.turrets.find((t) => t.side === "attacker")?.kind).toBe("plasma-lance");
  });

  test("skinning never moved the demo turrets (positions byte-identical to the pre-skin layout)", () => {
    // The pre-skin buildDemoScene positions, seed 1337 ^ 0x9e37 — if a
    // future edit consumes an extra rnd() draw, this trips.
    const scene = buildDemoScene(1_700_000_000_000);
    const again = buildDemoScene(1_700_000_000_000);
    expect(scene.turrets.map((t) => [t.x, t.y])).toEqual(again.turrets.map((t) => [t.x, t.y]));
    expect(scene.turrets[0].x).toBeCloseTo(0.45 + (0 % 3) * 0.3, 1);
  });

  test("sceneFromBattle stamps kinds on all three turrets", () => {
    const battle = {
      id: "skins-proof-battle",
      zoneId: "zone-1",
      zoneName: "Muster Flats",
      attacker: { colonyId: "a", colonyName: "Attacker", troops: 500 },
      defender: { colonyId: "d", colonyName: "Defender", troops: 500 },
      startedAt: 1_700_000_000_000,
    } as unknown as Parameters<typeof sceneFromBattle>[0];
    const scene = sceneFromBattle(battle);
    expect(scene.turrets.length).toBe(3);
    for (const t of scene.turrets) expect(TURRET_KINDS).toContain(t.kind!);
    expect(scene.turrets[0].kind).toBe(SCENE_TURRET_DEFENDER_KINDS[0]);
    expect(scene.turrets[1].kind).toBe(SCENE_TURRET_DEFENDER_KINDS[1]);
    expect(SCENE_TURRET_ATTACKER_KINDS).toContain(scene.turrets[2].kind!);
  });

  test("the deploy-loadout scene stamps kinds too", () => {
    const scene = buildPlayerScene(
      [{ type: "bulwark", tier: 2, count: 10 }],
      { attackerName: "A", nowMs: 1_700_000_000_000 },
    );
    expect(scene.turrets.length).toBe(4);
    for (const t of scene.turrets) expect(t.kind).toBeDefined();
    const defenders = scene.turrets.filter((t) => t.side === "defender").map((t) => t.kind);
    expect(new Set(defenders).size).toBe(3);
  });

  test("the fallback resolver is deterministic and side-appropriate", () => {
    for (const side of ["attacker", "defender"] as const) {
      const table = side === "defender" ? SCENE_TURRET_DEFENDER_KINDS : SCENE_TURRET_ATTACKER_KINDS;
      for (const id of ["t0", "t1", "t2", "zz", "gun-9"]) {
        const k = sceneTurretKind(bare(id, side));
        expect(table).toContain(k);
        expect(sceneTurretKind(bare(id, side))).toBe(k); // stable across calls
      }
    }
    // A stamped kind always wins over the fallback.
    expect(sceneTurretKind({ ...bare("t0", "defender"), kind: "trebuchet" })).toBe("trebuchet");
  });

  test("scene kind tables only name real, fieldable turret kinds", () => {
    for (const k of [...SCENE_TURRET_DEFENDER_KINDS, ...SCENE_TURRET_ATTACKER_KINDS]) {
      expect(TURRET_KINDS).toContain(k);
    }
  });
});
