// Tests for the own-colony tab judge (game/world/colony-tab.ts) —
// Hans, Nov 29 2026: when the Globe centers on the player's own
// colony, the tab offers ENTER COLONY · GO TO POV · GO TO GROUND.
// Run: bun test site/src/game/world/colony-tab.test.ts
import { describe, expect, test } from "bun:test";
import { colonyTabFor } from "./colony-tab";

describe("colonyTabFor", () => {
  test("stands when the home marker is selected, naming the home ground", () => {
    expect(
      colonyTabFor({ selectedId: "home", inSystem: false, homeGroundId: "bh-home" }),
    ).toEqual({ groundId: "bh-home" });
  });

  test("still stands while founding — the ground doors carry a null ground", () => {
    expect(
      colonyTabFor({ selectedId: "home", inSystem: false, homeGroundId: null }),
    ).toEqual({ groundId: null });
  });

  test("no tab for any other selection", () => {
    for (const selectedId of ["colony-ally", "site-3", "raid-9", "hive-candidate", null]) {
      expect(
        colonyTabFor({ selectedId, inSystem: false, homeGroundId: "bh-home" }),
      ).toBeNull();
    }
  });

  test("the hive candidate is not the colony — its home ref kind stands no tab", () => {
    expect(
      colonyTabFor({ selectedId: "hive-candidate", inSystem: false, homeGroundId: "bh-home" }),
    ).toBeNull();
  });

  test("no tab in the system view, even with home selected", () => {
    expect(
      colonyTabFor({ selectedId: "home", inSystem: true, homeGroundId: "bh-home" }),
    ).toBeNull();
  });
});
