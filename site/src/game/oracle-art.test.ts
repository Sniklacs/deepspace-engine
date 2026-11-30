import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ORACLES } from "./oracles";
import { ORACLE_PORTRAITS, ORACLE_PORTRAIT_RACES, oraclePortraitSrc } from "./oracle-art";

const PUBLIC = join(import.meta.dir, "..", "..", "public");

describe("portraits wave — the six race Oracles have faces", () => {
  test("every race Oracle resolves at the standard name and ships", () => {
    expect(ORACLE_PORTRAIT_RACES.length).toBe(6);
    for (const race of ORACLE_PORTRAIT_RACES) {
      expect(ORACLE_PORTRAITS[race]).toBe(`/art/oracles/oracle-${race}.webp`);
      expect(oraclePortraitSrc(race)).toBe(`/art/oracles/oracle-${race}.webp`);
      expect(existsSync(join(PUBLIC, `/art/oracles/oracle-${race}.webp`))).toBe(true);
    }
    // Every ORACLES entry except the Unbound's own is a painted race.
    for (const def of ORACLES) {
      if (def.id === "unbound") continue;
      expect(oraclePortraitSrc(def.id)).toBe(`/art/oracles/oracle-${def.id}.webp`);
    }
  });

  test("the Unbound's Oracle stays faceless — Dawn is held", () => {
    expect(oraclePortraitSrc("unbound")).toBeNull();
    expect(existsSync(join(PUBLIC, "art/oracles/oracle-unbound.webp"))).toBe(false);
  });

  test("unknown ids get no face", () => {
    expect(oraclePortraitSrc("not-an-oracle")).toBeNull();
    expect(oraclePortraitSrc(null)).toBeNull();
    expect(oraclePortraitSrc(undefined)).toBeNull();
  });
});
