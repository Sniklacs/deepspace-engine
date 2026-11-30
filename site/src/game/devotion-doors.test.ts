// DEVOTION DOORS — pins. The table must cover the whole item pool (a task
// without a door is a poster row — the exact defect the owner ruled on),
// and each family's landing must match the surface its completing engine
// action lives on (see the evidence table in devotion-doors.ts).
import { describe, expect, test } from "bun:test";
import { DAILY_ITEM_POOL } from "./daily";
import { DEVOTION_DOORS, devotionDoor } from "./devotion-doors";
import { NAV_IDS } from "./nav-slots";

describe("devotion doors", () => {
  test("every item in the pool has exactly one door", () => {
    for (const def of DAILY_ITEM_POOL) {
      expect(devotionDoor(def.id) === null).toBe(false);
    }
    expect(Object.keys(DEVOTION_DOORS).length).toBe(DAILY_ITEM_POOL.length);
  });

  test("every door names a real nav tab", () => {
    for (const def of DAILY_ITEM_POOL) {
      const door = DEVOTION_DOORS[def.id];
      expect((NAV_IDS as readonly string[]).includes(door.tab)).toBe(true);
    }
  });

  test("an unknown id has no door (the row stays a plain row)", () => {
    expect(devotionDoor("not_a_task")).toBe(null);
  });

  test("the launch family and the archive's return land on Exploration", () => {
    for (const id of ["launch_any", "launch_mid", "launch_deep", "clean_recovery"] as const) {
      const door = DEVOTION_DOORS[id];
      expect(door.tab).toBe("expeditions");
      expect("bench" in door).toBe(false);
      expect("view" in door).toBe(false);
    }
  });

  test("the crafts land on the Workshop bench inside Exploration", () => {
    const craft = DEVOTION_DOORS.craft_item;
    expect(craft.tab).toBe("expeditions");
    expect("bench" in craft && craft.bench === null).toBe(true);
    const refuel = DEVOTION_DOORS.refuel_convoy;
    expect(refuel.tab).toBe("expeditions");
    // gas (and battery) are the crafts that tick refuel_convoy in the engine;
    // the door lands on the gas row of the bench.
    expect("bench" in refuel && refuel.bench === "gas").toBe(true);
  });

  test("studies land on the Lab's study view; research on the Research Tree", () => {
    for (const id of ["study_ember", "study_chipset"] as const) {
      const door = DEVOTION_DOORS[id];
      expect(door.tab).toBe("lab");
      expect("view" in door && door.view === "deploy").toBe(true);
    }
    const research = DEVOTION_DOORS.research_complete;
    expect(research.tab).toBe("lab");
    expect("view" in research && research.view === "research").toBe(true);
  });

  test("the Cradle's own tasks stay home and scroll", () => {
    const visit = DEVOTION_DOORS.visit_cradle;
    expect(visit.tab).toBe("colony");
    expect("anchor" in visit && visit.anchor === "works").toBe(true);
    const cleanse = DEVOTION_DOORS.cleanse_taint;
    expect(cleanse.tab).toBe("colony");
    expect("anchor" in cleanse && cleanse.anchor === "purify").toBe(true);
  });
});
