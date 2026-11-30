// GROUND PANEL STORE (Nov 6 2026): the ground frame's geometry —
// per panel kind, clamped so a window can never be lost off-screen,
// persisted across reads (close/reopen and reload read the same book).
import { describe, expect, test } from "bun:test";
import {
  clampGroundPanelGeom,
  groundPanelGeom,
  resetGroundPanelCache,
  setGroundPanelGeom,
} from "./ground-panel-store";

describe("ground panel store", () => {
  test("clamps size to the minimums and keeps the bar reachable", () => {
    const g = clampGroundPanelGeom({ x: -500, y: -50, w: 40, h: 30 }, 412, 915);
    expect(g.w >= 224).toBe(true);
    expect(g.h >= 120).toBe(true);
    expect(g.x >= -g.w + 96).toBe(true);
    expect(g.y >= 0).toBe(true);
    const g2 = clampGroundPanelGeom({ x: 9999, y: 9999, w: 300, h: 300 }, 412, 915);
    expect(g2.x <= 412 - 96).toBe(true);
    expect(g2.y <= 915 - 44).toBe(true);
  });

  test("round-trips a placed geometry per kind", () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    try {
      resetGroundPanelCache();
      expect(groundPanelGeom("ground-radar-window", 412, 915)).toBeNull();
      setGroundPanelGeom("ground-radar-window", { x: 12, y: 60, w: 260, h: 300 });
      resetGroundPanelCache();
      expect(groundPanelGeom("ground-radar-window", 412, 915)).toEqual({ x: 12, y: 60, w: 260, h: 300 });
      expect(groundPanelGeom("ground-comms-window", 412, 915)).toBeNull();
    } finally {
      delete (globalThis as { localStorage?: unknown }).localStorage;
      resetGroundPanelCache();
    }
  });
});
