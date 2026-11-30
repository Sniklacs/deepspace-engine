import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HUB_STATIONS, RACE_WARDEN_MODELS, TROOP_BAND, raceCarpetSrc, raceFigureSrc } from "./race-pick";

const PUBLIC = join(import.meta.dir, "..", "..", "public");
const path = (src: string) => join(PUBLIC, src.replace(/^\//, ""));

describe("race-pick art — the layered family ships whole", () => {
  test("every hub race has a carpet and a full troop band of cut-outs", () => {
    const races = [...HUB_STATIONS.map((s) => s.race), "unbound" as const];
    for (const race of races) {
      expect(existsSync(path(raceCarpetSrc(race)))).toBe(true);
      for (const { unit } of TROOP_BAND) {
        expect(existsSync(path(raceFigureSrc(race, unit)))).toBe(true);
      }
      // the details spin turns through the drawn facings — except where a
      // true 3D Warden stands (RACE_WARDEN_MODELS): there the model turns
      // and only the front cut is owed (the hologram's fallback face).
      // KNOWN GAP (field-logged Nov 26 2026): the Draconian Warden has no
      // side cut — his band is front/back only outside the model.
      const facings = RACE_WARDEN_MODELS[race as keyof typeof RACE_WARDEN_MODELS]
        ? ["front"]
        : ["front", "side", "back"];
      for (const facing of facings) {
        expect(existsSync(join(PUBLIC, `art/battle/units/${race}/warden-${facing}.webp`))).toBe(true);
      }
    }
  });

  test("the carpets are webp with an alpha fade (RIFF/WEBP + VP8L/ALPHA)", () => {
    for (const race of [...HUB_STATIONS.map((s) => s.race), "unbound" as const]) {
      const buf = readFileSync(path(raceCarpetSrc(race)));
      expect(buf.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WEBP");
      // alpha rides either as VP8L (lossless, always alpha) or as the
      // VP8X flags byte's alpha bit (0x10 at offset 20)
      const chunk = buf.subarray(12, 16).toString("ascii");
      const hasAlpha = chunk === "VP8L" || (chunk === "VP8X" && (buf[20] & 0x10) !== 0);
      expect(hasAlpha).toBe(true);
    }
  });

  test("the 3D Wardens the details page promises are in the build", () => {
    for (const [race, url] of Object.entries(RACE_WARDEN_MODELS)) {
      expect(existsSync(path(url!))).toBe(true);
      const buf = readFileSync(path(url!));
      expect(buf.subarray(0, 4).toString("ascii")).toBe("glTF");
      expect(race.length).toBeGreaterThan(0);
    }
  });
});
