// THE FORGE'S HEAT — the pins (Forge-proper, Nov 23 2026).
//
// The Lab Forge Hans approved ran on a working temperature; the
// integrated room shipped the needle without the heat. These pins
// hold the restored mechanic to the Lab's own numbers:
//   heat 60..1000, starts 170 · STOKE +70 · PUMP +46 · PRIME +120
//   (cold only) · band 540..860 · pace ×1.0 in band, ×1.12 above,
//   ×0.35 below · degrees = 90 + level × 1.15 · dissipation at the
//   Lab's own rate: drain/sec = 4 + (level−150)×0.006, +5.5 while a
//   burn runs (Hans struck the ×8 slowing, Nov 23 2026 23:02 EST —
//   "the dissipation — what you had there in the original was just
//   fine"). At that rate an untended furnace falls out of the band
//   in seconds: holding the band is work, and the tests tend it.
// And the scope line: heat paces FORGE BURNS (jobs fired from the
// Forge room) — desk jobs on the same line are never stretched.
import { describe, expect, test } from "bun:test";
import { newGame } from "./engine";
import type { GameState } from "./types";
import {
  FORGE_BAND_HI,
  FORGE_BAND_LO,
  FORGE_HEAT_START,
  ensureProduction,
  forgeHeatDecay,
  forgeHeatNow,
  forgeHeatRate,
  forgeTempOf,
  partCount,
  resolveProductionJobs,
  settleForgeHeat,
  startComponentJob,
  tendForge,
} from "./production";

const T0 = 1_700_000_000_000;
const MIN = 60_000;

function richState(): GameState {
  const s = newGame("HeatTest", "draconians", T0);
  s.resources.warplate = 500;
  s.resources.embers = 500;
  s.resources.chipsets = 500;
  s.resources.plasma = 500;
  s.resources.alloys = 500;
  s.resources.supplies = 5000;
  s.resources.mats.draconians = 500;
  return s;
}

describe("the Lab's numbers, verbatim", () => {
  test("degrees read 90 + level x 1.15", () => {
    expect(forgeTempOf(170)).toBe(286);
    expect(forgeTempOf(1000)).toBe(1240);
    expect(forgeTempOf(60)).toBe(159);
  });

  test("the band pays full pace, above it faster, below it a crawl", () => {
    expect(forgeHeatRate(FORGE_BAND_LO - 1)).toBe(0.35);
    expect(forgeHeatRate(FORGE_BAND_LO)).toBe(1);
    expect(forgeHeatRate(FORGE_BAND_HI)).toBe(1);
    expect(forgeHeatRate(FORGE_BAND_HI + 1)).toBe(1.12);
  });

  test("a fresh line stands at the Lab's cold start", () => {
    const s = richState();
    expect(ensureProduction(s).heat).toEqual({ level: FORGE_HEAT_START, at: 0 });
    expect(forgeHeatNow(s, T0)).toBe(FORGE_HEAT_START);
  });
});

describe("tending — the player's hands", () => {
  test("stoke raises the heat by 70, capped at 1000", () => {
    const s = richState();
    settleForgeHeat(s, T0);
    const r = tendForge(s, T0, "stoke");
    expect(r.level).toBe(FORGE_HEAT_START + 70);
    for (let i = 0; i < 20; i++) tendForge(s, T0, "stoke");
    expect(ensureProduction(s).heat!.level).toBe(1000);
  });

  test("pump raises the heat by 46", () => {
    const s = richState();
    settleForgeHeat(s, T0);
    expect(tendForge(s, T0, "pump").level).toBe(FORGE_HEAT_START + 46);
  });

  test("prime banks a cold furnace up 120 — and refuses at the band", () => {
    const s = richState();
    settleForgeHeat(s, T0);
    expect(tendForge(s, T0, "prime").level).toBe(FORGE_HEAT_START + 120);
    const hot = richState();
    settleForgeHeat(hot, T0);
    ensureProduction(hot).heat!.level = 700;
    expect(tendForge(hot, T0, "prime").level).toBe(700);
  });

  test("the furnace always cools — at the Lab's own rate, never below the floor", () => {
    // The Lab tick's drain at 800 with a burn running is 13.4 a second
    // and compounding: one second costs ~13, a minute costs ~675 and
    // lands at ~125 (the Lab's own frame loop reads 124). The struck
    // ×8 slowing read ~702 after that minute — these pins convict it.
    expect(forgeHeatDecay(800, 1_000, true)).toBeCloseTo(786.6, 0);
    expect(forgeHeatDecay(800, 60_000, true)).toBeLessThan(200);
    expect(forgeHeatDecay(800, 60_000, true)).toBeGreaterThan(100);
    expect(forgeHeatDecay(170, 60 * MIN, false)).toBe(60);
    const s = richState();
    settleForgeHeat(s, T0);
    tendForge(s, T0, "stoke");
    const later = forgeHeatNow(s, T0 + 10 * MIN);
    expect(later).toBeLessThan(FORGE_HEAT_START + 70);
    expect(later).toBeGreaterThan(59);
  });
});

describe("the heat governs the burn", () => {
  test("a cold burn crawls: its readyAt stretches on settle", () => {
    const s = richState();
    settleForgeHeat(s, T0); // heat record live at 170 — below the band
    const res = startComponentJob(s, "power-cell", T0, true); // 3 min burn
    expect(res.ok).toBe(true);
    const job = ensureProduction(s).jobs[0];
    expect(job.forgeBurn).toBe(true);
    expect(job.readyAt).toBe(T0 + 3 * MIN);
    // one minute of cold passes: 0.35 pace -> readyAt pushed out 0.65 min
    settleForgeHeat(s, T0 + MIN);
    expect(job.readyAt).toBe(T0 + 3 * MIN + Math.round(MIN * 0.65));
    // and it does NOT land on its unstretched clock
    resolveProductionJobs(s, T0 + 3 * MIN);
    expect(partCount(s, "power-cell")).toBe(0);
  });

  test("a burn held in the band lands on its clock", () => {
    const s = richState();
    settleForgeHeat(s, T0);
    ensureProduction(s).heat!.level = 700; // in the band
    const res = startComponentJob(s, "power-cell", T0, true);
    expect(res.ok).toBe(true);
    // THE TENDING HAND: at the Lab's dissipation an untended furnace
    // falls out of the band in seconds, so holding the band is work —
    // settle in 5-second steps and stoke whenever the heat sags under
    // 780, exactly what the room asks of the player. Every span STARTS
    // in the band (pace read at span start), so no span stretches the
    // clock — the burn lands on its own time because it was tended.
    for (let t = 5_000; t <= 3 * MIN; t += 5_000) {
      settleForgeHeat(s, T0 + t);
      if (forgeHeatNow(s, T0 + t) < 780) tendForge(s, T0 + t, "stoke");
    }
    const job = ensureProduction(s).jobs[0];
    expect(job.readyAt).toBe(T0 + 3 * MIN);
    const landed = resolveProductionJobs(s, T0 + 3 * MIN);
    expect(landed).toContain("Power Cell");
    expect(partCount(s, "power-cell")).toBe(1);
  });

  test("a desk job is never paced by the heat", () => {
    const s = richState();
    settleForgeHeat(s, T0); // cold — would crawl a burn
    const res = startComponentJob(s, "power-cell", T0); // no forge flag
    expect(res.ok).toBe(true);
    const job = ensureProduction(s).jobs[0];
    expect(job.forgeBurn).toBeUndefined();
    settleForgeHeat(s, T0 + MIN);
    expect(job.readyAt).toBe(T0 + 3 * MIN);
    resolveProductionJobs(s, T0 + 3 * MIN);
    expect(partCount(s, "power-cell")).toBe(1);
  });
});
