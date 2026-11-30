// SPIDER TOWERS (Nov 23 2026) — the black-slab structures, drawn in.
// The pins that matter:
//   · every race wears its OWN tower (signatures spread across races
//     and across holders — the Race-Fit Law and the holder color law);
//   · the Chorus body overrides the race (an enemy tower is the
//     enemy's, on any world);
//   · THE ANTI-SLAB PIN: every facade carries its own light — a floor
//     of lit pixels, a ceiling on near-black, a floor on mean light.
//     A face that can render as a black slab fails this suite, which
//     is the whole point of the build (field log: the pure-black
//     Chorus bunker; the Home Ground door monolith);
//   · the bakes are deterministic — the same holder + race paints the
//     same tower on every device, every entry.
import { describe, expect, test } from "bun:test";
import {
  bakeSpiderCommandDoorTexture,
  bakeSpiderCommandTexture,
  bakeSpiderTowerTexture,
  isTowerRace,
  type TowerRace,
} from "./ground-art";
import type { BakedPixels, HolderKind } from "./ground-model";

const RACES: TowerRace[] = ["draconians", "watchers", "grays", "nephilim", "anunnaki", "ashtar"];
const HOLDERS: HolderKind[] = ["mine", "chorus", "other", "none", "aligned", "enemy"];

function sig(b: BakedPixels): string {
  let h = 2166136261;
  for (let i = 0; i < b.data.length; i += 7) {
    h ^= b.data[i];
    h = Math.imul(h, 16777619);
  }
  return `${b.size}:${(h >>> 0).toString(16)}`;
}

function lightStats(b: BakedPixels): { lit: number; black: number; mean: number } {
  let lit = 0, black = 0, sum = 0;
  const n = b.size * b.size;
  for (let i = 0; i < b.data.length; i += 4) {
    const m = Math.max(b.data[i], b.data[i + 1], b.data[i + 2]);
    if (m > 110) lit++;
    if (m < 12) black++;
    sum += m;
  }
  return { lit: lit / n, black: black / n, mean: sum / n };
}

describe("spider towers — the race seam", () => {
  test("recognizes exactly the six race ids", () => {
    for (const r of RACES) expect(isTowerRace(r)).toBe(true);
    expect(isTowerRace("chorus")).toBe(false);
    expect(isTowerRace(null)).toBe(false);
    expect(isTowerRace(undefined)).toBe(false);
    expect(isTowerRace("watchers-beta")).toBe(false);
  });
});

describe("spider towers — every race its own tower", () => {
  test("paints six distinct bunker facades for one holder", () => {
    const sigs = new Set(RACES.map((r) => sig(bakeSpiderTowerTexture("mine", r))));
    expect(sigs.size).toBe(RACES.length);
  });

  test("paints six distinct command towers", () => {
    const sigs = new Set(RACES.map((r) => sig(bakeSpiderCommandTexture(r))));
    expect(sigs.size).toBe(RACES.length);
  });

  test("keeps the holder color law: one race, six holders, six faces", () => {
    const sigs = new Set(HOLDERS.map((h) => sig(bakeSpiderTowerTexture(h, "draconians"))));
    expect(sigs.size).toBe(HOLDERS.length);
  });

  test("the Chorus body overrides the world's race", () => {
    const a = sig(bakeSpiderTowerTexture("chorus", "draconians"));
    const b = sig(bakeSpiderTowerTexture("chorus", "ashtar"));
    expect(a).toBe(b);
    expect(a).not.toBe(sig(bakeSpiderTowerTexture("mine", "draconians")));
  });

  test("the command tower is not the bunker facade, and the door is neither", () => {
    const bunker = sig(bakeSpiderTowerTexture("mine", "grays"));
    const command = sig(bakeSpiderCommandTexture("grays"));
    const door = sig(bakeSpiderCommandDoorTexture("grays"));
    expect(command).not.toBe(bunker);
    expect(door).not.toBe(command);
    expect(door).not.toBe(bunker);
  });

  test("is deterministic — same holder + race, same tower", () => {
    expect(sig(bakeSpiderTowerTexture("aligned", "nephilim"))).toBe(sig(bakeSpiderTowerTexture("aligned", "nephilim")));
    expect(sig(bakeSpiderCommandTexture("anunnaki"))).toBe(sig(bakeSpiderCommandTexture("anunnaki")));
    expect(sig(bakeSpiderCommandDoorTexture("watchers"))).toBe(sig(bakeSpiderCommandDoorTexture("watchers")));
  });
});

describe("spider towers — the anti-slab pins", () => {
  // Measured on the shipped bakes: the darkest facade (Chorus) runs
  // lit 5.4% / black 20.7% / mean 32; Draconians lit 9.0%. The floors
  // below sit well under the measurements and far above a dead face.
  test("every bunker facade carries its own light", () => {
    for (const race of RACES) {
      for (const holder of HOLDERS) {
        const st = lightStats(bakeSpiderTowerTexture(holder, race));
        expect(st.lit).toBeGreaterThan(0.035);
        expect(st.black).toBeLessThan(0.3);
        expect(st.mean).toBeGreaterThan(25);
      }
    }
  });

  test("every command tower and command door carries its own light", () => {
    for (const race of RACES) {
      const c = lightStats(bakeSpiderCommandTexture(race));
      expect(c.lit).toBeGreaterThan(0.035);
      expect(c.black).toBeLessThan(0.3);
      expect(c.mean).toBeGreaterThan(25);
      const d = lightStats(bakeSpiderCommandDoorTexture(race));
      expect(d.lit).toBeGreaterThan(0.035);
      expect(d.black).toBeLessThan(0.3);
      expect(d.mean).toBeGreaterThan(25);
    }
  });
});
