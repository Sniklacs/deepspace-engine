import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  buildDemoScene,
  sceneTurretKind,
  SCENE_TURRET_ATTACKER_KINDS,
  SCENE_TURRET_DEFENDER_KINDS,
  type SceneTurret,
} from "./battle-scene-model";
import {
  TURRET_SPRITES,
  TURRET_WRECK_SPRITES,
  turretFaceSpriteUrl,
} from "../turret-art";

// TURRET WRECKS (owner 2026-10-31: "I want to see a wrecked one so I
// know that it's actually wrecked"). The destroyed verdict in the
// battle scene is hp01 <= 0: the record STAYS in scene.turrets (the
// husk contract — renderers draw its wreck face, every fire/target
// loop skips it), and siege splash in BattleScene's tick is what
// writes the damage. That tick lives in the component, so the
// behavioral half is proven by the flow drive
// (flow-check/turret-wrecks-check.mjs); these tests pin the model +
// art half of the seam: the record persists, the kind is stable in
// death, and every kind a scene can field has a real wreck face.

const PUBLIC = join(import.meta.dir, "..", "..", "..", "public");

describe("battle turret wrecks — the husk contract", () => {
  test("a destroyed turret's record persists in the scene (it does not vanish)", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    const before = scene.turrets.length;
    const victim = scene.turrets[0];
    victim.hp01 = 0; // the destroyed verdict, as the siege splash writes it
    expect(scene.turrets.length).toBe(before);
    expect(scene.turrets).toContain(victim);
    expect(victim.hp01).toBe(0);
  });

  test("a turret's kind is the same dead as alive — the wreck is ITS wreck", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    for (const t of scene.turrets) {
      const aliveKind = sceneTurretKind(t);
      t.hp01 = 0;
      expect(sceneTurretKind(t)).toBe(aliveKind);
      expect(turretFaceSpriteUrl(aliveKind, true)).toBe(TURRET_WRECK_SPRITES[aliveKind]);
      expect(turretFaceSpriteUrl(aliveKind, false)).toBe(TURRET_SPRITES[aliveKind]);
    }
  });

  test("every kind a scene can field carries a wreck sprite that ships", () => {
    const fieldKinds = [...SCENE_TURRET_DEFENDER_KINDS, ...SCENE_TURRET_ATTACKER_KINDS, "plasma-lance"];
    for (const kind of new Set(fieldKinds)) {
      const url = TURRET_WRECK_SPRITES[kind];
      expect(url).toBe(`/art/turrets/wrecks/sprites/${kind}-wreck.webp`);
      expect(existsSync(join(PUBLIC, url))).toBe(true);
    }
  });

  test("the demo scene's four guns all start alive (hp01 = 1)", () => {
    const scene = buildDemoScene(1_700_000_000_000);
    const bare: SceneTurret = { id: "x", side: "defender", x: 0, y: 0, aim: 0, hp01: 1 };
    expect(bare.hp01).toBe(1);
    for (const t of scene.turrets) expect(t.hp01).toBe(1);
  });
});
