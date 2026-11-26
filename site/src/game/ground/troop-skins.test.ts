import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TROOP_TYPES } from "../war/troops";
import { TROOP_BODY_ART, troopBodyArtSrc } from "./troop-skins";

describe("troop body skin registry", () => {
  test("every shipped race carries EVERY troop kind — no kind left in the procedural figure", () => {
    for (const race of Object.keys(TROOP_BODY_ART)) {
      for (const kind of TROOP_TYPES) {
        expect(troopBodyArtSrc(race, kind, "back")).not.toBeNull();
        expect(troopBodyArtSrc(race, kind, "front")).not.toBeNull();
      }
    }
  });
  test("every registered kind carries BOTH views — a skin is front and back (owner law)", () => {
    for (const kinds of Object.values(TROOP_BODY_ART)) {
      for (const art of Object.values(kinds)) {
        if (!art) continue;
        expect(typeof art.back).toBe("string");
        expect(art.back.length).toBeGreaterThan(0);
        expect(typeof art.front).toBe("string");
        expect((art.front ?? "").length).toBeGreaterThan(0);
        expect(art.front).not.toBe(art.back);
      }
    }
  });
  test("every registered path lives in the troop body-art home and the file exists", () => {
    for (const [race, kinds] of Object.entries(TROOP_BODY_ART)) {
      for (const [kind, art] of Object.entries(kinds)) {
        if (!art) continue;
        for (const src of [art.back, art.front]) {
          if (src === undefined) continue;
          expect(src).toBe(`/art/troops/bodies/${race}/${kind}-${src === art.back ? "back" : "front"}.webp`);
          // Anchor to THIS file, never the process cwd — other suites
          // chdir, and a cwd-relative path made this test fail only in
          // full-suite runs (field-logged 2026-11-01).
          expect(existsSync(fileURLToPath(new URL(`../../../public${src}`, import.meta.url)))).toBe(true);
        }
      }
    }
  });
  test("the back is the default facing — the view the ground has always worn", () => {
    expect(troopBodyArtSrc("draconians", "bulwark")).toBe("/art/troops/bodies/draconians/bulwark-back.webp");
    expect(troopBodyArtSrc("draconians", "bulwark", "front")).toBe("/art/troops/bodies/draconians/bulwark-front.webp");
  });
  test("races without shipped art resolve null — the procedural figure stands, never a wrong race", () => {
    expect(troopBodyArtSrc("watchers", "bulwark")).toBeNull();
    expect(troopBodyArtSrc("grays", "reaver", "front")).toBeNull();
    expect(troopBodyArtSrc("no-such-race", "bulwark")).toBeNull();
  });
  test("missing race or kind resolves null", () => {
    expect(troopBodyArtSrc(null, "bulwark")).toBeNull();
    expect(troopBodyArtSrc(undefined, "bulwark")).toBeNull();
    expect(troopBodyArtSrc("draconians", null)).toBeNull();
    expect(troopBodyArtSrc("draconians", "")).toBeNull();
    expect(troopBodyArtSrc("", "")).toBeNull();
  });
});
