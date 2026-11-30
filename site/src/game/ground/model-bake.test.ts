import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  HERO_MODEL_3D,
  TROOP_MODEL_3D,
  TROOP_MODEL_UNBAKED,
  heroModelArtSrc,
  troopModelArtSrc,
} from "./model-bake";
import { HERO_DEFS } from "../heroes-data";

const publicFile = (src: string) =>
  fileURLToPath(new URL(`../../../public${src}`, import.meta.url));

describe("troop model registry (the ground bake)", () => {
  test("every race carries every troop kind — the Cave's full set", () => {
    for (const race of ["watchers", "grays", "nephilim", "anunnaki", "ashtar", "draconians"]) {
      for (const kind of ["warden", "bulwark", "longeye", "reaver", "thunder"] as const) {
        expect(TROOP_MODEL_3D[race]?.[kind], `${race}/${kind}`).toBeTruthy();
      }
    }
  });

  test("every registered model file exists in public/", () => {
    for (const [race, kinds] of Object.entries(TROOP_MODEL_3D)) {
      for (const [kind, src] of Object.entries(kinds)) {
        expect(existsSync(publicFile(src!)), `${race}/${kind} → ${src}`).toBe(true);
      }
    }
  });

  test("the four unpainted thunders resolve null — never baked, never a wrong skin", () => {
    for (const key of TROOP_MODEL_UNBAKED) {
      const [race, kind] = key.split(":");
      expect(troopModelArtSrc(race, kind), key).toBeNull();
    }
    // …and they are exactly the four the thunder audit convicted.
    expect([...TROOP_MODEL_UNBAKED].sort()).toEqual([
      "anunnaki:thunder",
      "ashtar:thunder",
      "nephilim:thunder",
      "watchers:thunder",
    ]);
  });

  test("painted thunders (grays, draconians) DO resolve — re-cook / painted humanoid", () => {
    expect(troopModelArtSrc("grays", "thunder")).toBe("/art/troops/grays-thunder-holo.glb");
    expect(troopModelArtSrc("draconians", "thunder")).toBe("/art/troops/draconians-thunder-holo.glb");
  });

  test("missing race or kind resolves null", () => {
    expect(troopModelArtSrc(null, "warden")).toBeNull();
    expect(troopModelArtSrc("grays", null)).toBeNull();
    expect(troopModelArtSrc("chorus", "warden")).toBeNull();
  });
});

describe("hero model registry (the ground bake)", () => {
  test("every HERO_DEFS hero carries a model", () => {
    for (const h of HERO_DEFS) {
      expect(HERO_MODEL_3D[h.id], h.id).toBeTruthy();
    }
  });

  test("every registered hero model file exists in public/", () => {
    for (const [id, src] of Object.entries(HERO_MODEL_3D)) {
      expect(existsSync(publicFile(src)), `${id} → ${src}`).toBe(true);
    }
  });

  test("the adjutant's office id resolves to Vaskar's model", () => {
    expect(heroModelArtSrc("adjutant-vaskar")).toBe("/art/heroes/models/vaskar.glb");
  });

  test("an unknown hero resolves null — the procedural figure stands", () => {
    expect(heroModelArtSrc("no-such-hero")).toBeNull();
    expect(heroModelArtSrc(null)).toBeNull();
  });
});
