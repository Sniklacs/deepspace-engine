import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TROOP_TYPES } from "../war/troops";
import { CHORUS_BODY_ART, chorusBodyArtSrc } from "./chorus-skins";

describe("chorus body skin registry", () => {
  test("EVERY kind the ground scene fields carries painted art — no kind left in the procedural hull", () => {
    for (const kind of TROOP_TYPES) {
      expect(chorusBodyArtSrc(kind, "back")).not.toBeNull();
      expect(chorusBodyArtSrc(kind, "front")).not.toBeNull();
    }
  });
  test("every registered kind carries BOTH views — a skin is front and back (owner law)", () => {
    for (const art of Object.values(CHORUS_BODY_ART)) {
      if (!art) continue;
      expect(typeof art.back).toBe("string");
      expect(art.back.length).toBeGreaterThan(0);
      expect(typeof art.front).toBe("string");
      expect((art.front ?? "").length).toBeGreaterThan(0);
      expect(art.front).not.toBe(art.back);
    }
  });
  test("every registered path lives in the chorus body-art home and the file exists", () => {
    for (const [kind, art] of Object.entries(CHORUS_BODY_ART)) {
      if (!art) continue;
      for (const src of [art.back, art.front]) {
        if (src === undefined) continue;
        expect(src).toBe(`/art/chorus/bodies/${kind}-${src === art.back ? "back" : "front"}.webp`);
        // Anchor to THIS file, never the process cwd — other suites
        // chdir, and a cwd-relative path made the troop registry test
        // fail only in full-suite runs (field-logged 2026-11-01).
        expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
      }
    }
  });
  test("the back is the default facing — the view the ground has always worn", () => {
    expect(chorusBodyArtSrc("bulwark")).toBe("/art/chorus/bodies/bulwark-back.webp");
    expect(chorusBodyArtSrc("bulwark", "front")).toBe("/art/chorus/bodies/bulwark-front.webp");
  });
  test("unknown or missing kinds resolve null — the procedural hull stands, never a wrong body", () => {
    expect(chorusBodyArtSrc("no-such-kind")).toBeNull();
    expect(chorusBodyArtSrc(null)).toBeNull();
    expect(chorusBodyArtSrc(undefined)).toBeNull();
    expect(chorusBodyArtSrc("")).toBeNull();
    expect(chorusBodyArtSrc("", "front")).toBeNull();
  });
});
