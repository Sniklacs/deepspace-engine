// skin-show.test.ts — SKIN SHOW SURFACES (owner order Nov 13 2026
// 23:03; built Nov 15 2026): the wire + verb pins. The conviction:
// cosmetics were owned in the save and rendered NOWHERE, and the
// equip verb that shipped with the entitlement service had no door.
// These pins hold:
//   · the census carries a colony's equipped showcase (ids only) and
//     the payload still reads CLEAN (no store/headcount ever rides);
//   · a probe writes the showcase into the visitor's KnownColony, and
//     a later probe reporting NO showcase takes the dress back off;
//   · equip/unequip verbs judge ownership + slot fit server-side.
import { describe, expect, test } from "bun:test";
import { censusColonyOf, censusIsClean } from "./census";
import { learnColoniesFromCensus, type WorldMapState } from "./worldmap";
import { equipCosmetic, grantEntitlement, unequipCosmetic } from "./monetization";
import type { GameState } from "./types";

const NOW = 1_700_000_000_000;
const DAY = 24 * 3600_000;

function fakeState(over: Record<string, unknown> = {}): GameState {
  return {
    gameId: "col-1",
    playerName: "Ashkar the Render",
    race: "draconians",
    createdAt: NOW - 60 * DAY,
    lastTick: NOW,
    resources: {
      supplies: 999999, embers: 5000, chipsets: 500, alloys: 1000,
      hazmat: 3, shots: 4, medkit: 5, mechkit: 6, armorkit: 7,
      skmech: 0, gas: 800, battery: 900, plasma: 2, warplate: 1,
      mats: { grays: 1, nephilim: 1, draconians: 1, anunnaki: 1, ashtar: 1, watchers: 1 },
    },
    worldMap: { lastActive: NOW },
    turretPacks: { packs: {}, building: [], fielded: [] },
    beachheads: [],
    ...over,
  } as unknown as GameState;
}

describe("the census showcase", () => {
  test("an equipped colony reports its showcase; the payload stays clean", () => {
    const st = fakeState();
    grantEntitlement(st, "frontier-banner", "deed", "t-banner", NOW);
    grantEntitlement(st, "basalt-citadel", "purchase", "t-facade", NOW);
    expect(equipCosmetic(st, "frontier-banner", "banner").ok).toBe(true);
    expect(equipCosmetic(st, "basalt-citadel", "cradleFacade").ok).toBe(true);
    const entry = censusColonyOf("col-1", st, NOW);
    expect(entry?.showcase).toEqual({ facade: "basalt-citadel", banner: "frontier-banner" });
    expect(censusIsClean(entry)).toBe(true);
    expect(censusIsClean({ colonies: [entry] })).toBe(true);
  });

  test("a colony with nothing equipped reports no showcase field dress", () => {
    const entry = censusColonyOf("col-1", fakeState(), NOW);
    expect(entry?.showcase).toBeUndefined();
  });
});

describe("the probe writes the showcase — and can take it off", () => {
  const wm = (): WorldMapState =>
    ({ known: {}, reportArchive: [] }) as unknown as WorldMapState;
  const censusWith = (showcase?: { banner?: string }) => ({
    worldId: "grays-world",
    takenAt: NOW,
    holderCount: 1,
    colonies: [
      {
        gameId: "col-9",
        colonyName: "Vexnal",
        race: "grays" as const,
        status: "active" as const,
        position: { lat: 10, lon: 20 },
        defenses: { turrets: [], turretTotal: 0, bunkersHeld: 0, bunkerKit: [] },
        defenseLevel: 0,
        showcase,
      },
    ],
  });

  test("learnColoniesFromCensus dresses the KnownColony", () => {
    const m = wm();
    learnColoniesFromCensus(m, censusWith({ banner: "the-long-vigil" }), NOW, "me");
    const entry = Object.values(m.known)[0];
    expect(entry?.showcase).toEqual({ banner: "the-long-vigil" });
  });

  test("a later probe with no showcase strips the old dress", () => {
    const m = wm();
    learnColoniesFromCensus(m, censusWith({ banner: "the-long-vigil" }), NOW, "me");
    learnColoniesFromCensus(m, censusWith(undefined), NOW + 1000, "me");
    const entry = Object.values(m.known)[0];
    expect(entry?.showcase).toBeUndefined();
  });
});

describe("equip / unequip verbs", () => {
  test("equip refuses what the colony does not own, and the wrong slot", () => {
    const st = fakeState();
    expect(equipCosmetic(st, "the-long-vigil", "banner").ok).toBe(false);
    grantEntitlement(st, "the-long-vigil", "purchase", "t-1", NOW);
    expect(equipCosmetic(st, "the-long-vigil", "cradleFacade").ok).toBe(false);
    expect(equipCosmetic(st, "the-long-vigil", "banner").ok).toBe(true);
    expect(st.entitlements.equips.banner).toBe("the-long-vigil");
  });

  test("unequip clears the slot and is idempotent on an empty slot", () => {
    const st = fakeState();
    grantEntitlement(st, "the-long-vigil", "purchase", "t-2", NOW);
    equipCosmetic(st, "the-long-vigil", "banner");
    expect(unequipCosmetic(st, "banner").ok).toBe(true);
    expect(st.entitlements.equips.banner).toBeUndefined();
    const again = unequipCosmetic(st, "banner");
    expect(again.ok).toBe(true);
    expect(again.idempotent).toBe(true);
  });
});
