// THE CHORUS LINE — the pins (ships-program wave 1, Nov 22 2026).
//
// Her hulls are bodies, not a grade constant: the pocket's defense
// composes from them, their wrecks feed salvage at the Chorus fate
// table, and no player system can ever hold one — the ids are not
// ShipClass, by type and by pin.

import { describe, expect, test } from "bun:test";
import { CHORUS_HULL_IDS, CHORUS_HULLS, chorusHullOf, chorusWreckSnapshot, isChorusHullId, pocketDefenseFor } from "./chorus-ships";
import { SHIP_BUILD_MS, SHIP_CLASSES, SHIP_COST } from "./worldmap";
import { SHIP_FIREPOWER, SHIP_HULL } from "./raids";
import { classTurret } from "./turrets";
import { buildChorusWreck } from "./salvage";
import { chorusScanContacts } from "./ground/sector-scan";
import { POCKET_CHORUS_GRADE } from "./wormhole";

describe("the Chorus line — Verse / Chant / Requiem / the Cantor", () => {
  test("four grades stand, anchored to the player hull of the same weight", () => {
    expect(CHORUS_HULL_IDS).toEqual(["verse", "chant", "requiem", "cantor"]);
    expect(CHORUS_HULLS.verse.mass).toBe(40); // a scout's weight
    expect(CHORUS_HULLS.chant.mass).toBe(120); // a frigate's weight
    expect(CHORUS_HULLS.cantor.mass).toBe(320); // a fatcat's weight
  });

  test("the Cantor is the strongest Chorus in the game", () => {
    const fittedVanguard = SHIP_FIREPOWER.vanguard + (classTurret("vanguard").mods.damage ?? 0);
    expect(CHORUS_HULLS.cantor.firepower).toBeGreaterThan(fittedVanguard);
    expect(CHORUS_HULLS.cantor.soak).toBeGreaterThan(SHIP_HULL.bulwark);
    expect(CHORUS_HULLS.cantor.firepower).toBeGreaterThan(CHORUS_HULLS.requiem.firepower);
    expect(CHORUS_HULLS.requiem.firepower).toBeGreaterThan(CHORUS_HULLS.chant.firepower);
    expect(CHORUS_HULLS.chant.firepower).toBeGreaterThan(CHORUS_HULLS.verse.firepower);
  });

  test("no crew, no retreat, never flyable — in the record itself", () => {
    for (const id of CHORUS_HULL_IDS) {
      const h = chorusHullOf(id);
      expect(h.crew).toBe(0);
      expect(h.retreats).toBe(false);
      expect(h.playerFlyable).toBe(false);
    }
  });

  test("her ids are NOT ship classes — no yard, bench, or helm can hold one", () => {
    for (const id of CHORUS_HULL_IDS) {
      expect(isChorusHullId(id)).toBe(true);
      expect((SHIP_CLASSES as string[]).includes(id)).toBe(false);
      expect(id in SHIP_COST).toBe(false); // no production path
      expect(id in SHIP_BUILD_MS).toBe(false); // grown, not built
    }
    expect(isChorusHullId("frigate")).toBe(false);
    expect(isChorusHullId("tender")).toBe(false);
  });
});

describe("the pocket's defense — bodies, not a constant", () => {
  test("the grade anchor still stands at the top grade", () => {
    expect(POCKET_CHORUS_GRADE).toBe(5);
  });

  test("the guard composes at full grade: 6 Verse, 3 Chant, 2 Requiem, 1 Cantor", () => {
    const stands = pocketDefenseFor("world-test");
    const count = (id: string) => stands.filter((s) => s.hullId === id).length;
    expect(count("verse")).toBe(6);
    expect(count("chant")).toBe(3);
    expect(count("requiem")).toBe(2);
    expect(count("cantor")).toBe(1);
    const cantor = stands.find((s) => s.hullId === "cantor")!;
    expect(cantor.name).toBe("The Cantor");
    // She holds the throat: innermost ring of the field.
    const cantorR = Math.hypot(cantor.x, cantor.z);
    expect(cantorR <= 700).toBe(true);
  });

  test("every reader derives the same guard (deterministic in the world id)", () => {
    expect(pocketDefenseFor("world-test")).toEqual(pocketDefenseFor("world-test"));
    expect(pocketDefenseFor("world-other")).not.toEqual(pocketDefenseFor("world-test"));
  });

  test("the pocket scan reads them as named enemy contacts", () => {
    const contacts = chorusScanContacts("world-test");
    expect(contacts).toHaveLength(12);
    for (const c of contacts) {
      expect(c.cls).toBe("chorus");
      expect(c.standing).toBe("enemy");
    }
    expect(contacts.some((c) => c.name === "The Cantor")).toBe(true);
    expect(contacts.find((c) => c.name === "The Cantor")!.classLine).toBe("Chorus · The Cantor");
  });
});

describe("her wrecks feed salvage — intact more often", () => {
  test("a dead Cantor becomes a Chorus wreck through the standing seam", () => {
    const wreck = buildChorusWreck("wreck-cantor-1", chorusWreckSnapshot("cantor"), { frame: "pocket", beltIndex: null, x: 100, z: -50 }, 1_000_000);
    expect(wreck.chorus).toBe(true);
    expect(wreck.cls).toBe("The Cantor");
    expect(wreck.ownerId).toBeNull();
    // Her manifest rolled the fates on everything she carried: her gun,
    // her tier-3 plating, two exotic packs, her modifier part, her hold,
    // and her hull scrap — items standing + destroyed counts for all.
    expect(wreck.items.length + wreck.destroyedCount >= 7).toBe(true);
  });

  test("the snapshot carries the exotic shelf for the Cantor, plain gear for a Verse", () => {
    const cantor = chorusWreckSnapshot("cantor");
    expect(cantor.rack.map((r) => r.id)).toEqual(["graviton-turret", "thunder-turret"]);
    expect(cantor.modifierLines).toEqual([["mod-chaff-choir", "mod-long-glass"]]);
    const verse = chorusWreckSnapshot("verse");
    expect(verse.rack).toHaveLength(0);
    expect(verse.gunKind).toBe("needle-battery");
  });
});
