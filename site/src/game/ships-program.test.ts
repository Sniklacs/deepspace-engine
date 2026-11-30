// SHIPS-PROGRAM WAVE 1 — the pins (Nov 22 2026).
//
// The Tender on the spine, race-designed hulls, and the Chorus line.
// Every number pinned here is a PENCIL from the spec (Hans strikes,
// the pin moves) — the pins exist so a pencil never drifts silently.

import { describe, expect, test } from "bun:test";
import { SHIP_CLASSES, SHIP_COST, SHIP_BUILD_MS, shipArtUrl, shipName, shipNeedsAlliance } from "./worldmap";
import { SHIP_MASS, shipMassOf } from "./ship-mass";
import { JUMP_CHARGE_S } from "./jump-drive";
import { SHIP_FIREPOWER, SHIP_HULL, SHIP_LOOT_CAP, SHIP_TROOP_CAP } from "./raids";
import { classTurret } from "./turrets";
import { raceBendOf, raceHoldCapacity, raceHullOf } from "./race-hulls";
import { holdCapacity } from "./space-belts";
import { shipLoadoutRead } from "./ship-loadout-read";

describe("the Tender — seventh hull on the spine", () => {
  test("she stands in every spine table", () => {
    expect(SHIP_CLASSES).toContain("tender");
    expect(SHIP_MASS.tender).toBe(150); // PENCIL — between frigate and vanguard
    expect(JUMP_CHARGE_S.tender).toBe(9); // PENCIL
    expect(SHIP_TROOP_CAP.tender).toBe(400);
    expect(SHIP_LOOT_CAP.tender).toBe(10_000); // deep hold, under the fatcat
    expect(SHIP_FIREPOWER.tender).toBe(20); // light guns only
    expect(SHIP_HULL.tender).toBe(180);
    expect(SHIP_BUILD_MS.tender).toBe(5 * 3600_000);
  });

  test("race material in her cost is KEPT (the standing ruling)", () => {
    expect(SHIP_COST.tender).toEqual({ supplies: 1400, raceMaterial: 28, alloys: 3 });
  });

  test("she is an alliance build, like every warship but the scout", () => {
    expect(shipNeedsAlliance("tender")).toBe(true);
  });

  test("her signature mount is the Mend Array — a system, not a gun", () => {
    const m = classTurret("tender");
    expect(m.id).toBe("mend-array");
    expect(m.kind).toBe("system");
    expect(m.mods.damage).toBe(0);
  });

  test("every race names her own Tender (and the Unbound row stands ready)", () => {
    for (const race of ["grays", "draconians", "watchers", "ashtar", "anunnaki", "nephilim", "unbound"]) {
      expect(shipName(race, "tender")).not.toBe("tender");
    }
    expect(shipName("watchers", "tender")).toBe("Seraph Mercy");
    expect(shipName("nephilim", "tender")).toBe("Stone Bearer");
  });

  test("tender art is owed, never invented: the URL reads null", () => {
    for (const race of ["grays", "draconians", "watchers", "ashtar", "anunnaki", "nephilim"]) {
      expect(shipArtUrl(race, "tender")).toBeNull();
    }
  });
});

describe("race-designed hulls — one spine, six faces", () => {
  test("the bends are the spec's tilts (PENCIL ~10–15%)", () => {
    expect(raceBendOf("watchers").weaponRangeMult).toBe(1.15);
    expect(raceBendOf("watchers").sensorRangeMult).toBe(1.15);
    expect(raceBendOf("draconians").kineticDmgMult).toBe(1.15);
    expect(raceBendOf("draconians").soakMult).toBe(1.12);
    expect(raceBendOf("grays").massMult).toBe(0.88);
    expect(raceBendOf("grays").topSpeedMult).toBe(1.12);
    expect(raceBendOf("grays").signalMult).toBe(1.15);
    expect(raceBendOf("ashtar").regenMult).toBe(1.15);
    expect(raceBendOf("ashtar").soakMult).toBe(1.12);
    expect(raceBendOf("anunnaki").holdMult).toBe(1.15);
    expect(raceBendOf("nephilim").massMult).toBe(1.15);
    expect(raceBendOf("nephilim").soakMult).toBe(1.15);
  });

  test("an unknown race flies the spine untilted, never a crash", () => {
    expect(raceBendOf("bogus").massMult).toBe(1);
    expect(raceBendOf(null).holdMult).toBe(1);
    expect(raceHullOf("bogus", "frigate").mass).toBe(SHIP_MASS.frigate);
  });

  test("the read bends the spine's own numbers — no second table", () => {
    // Grays frigate: 120 × 0.88 = 105.6 → 106.
    expect(raceHullOf("grays", "frigate").mass).toBe(106);
    // Nephilim bulwark: 260 × 1.15 = 299 mass, 400 × 1.15 = 460 soak.
    expect(raceHullOf("nephilim", "bulwark").mass).toBe(299);
    expect(raceHullOf("nephilim", "bulwark").soak).toBe(460);
    // Annunaki fatcat: 25,000 × 1.15 = 28,750 hold.
    expect(raceHullOf("anunnaki", "fatcat").hold).toBe(28_750);
    // The Tender in two races' hands.
    expect(raceHullOf("grays", "tender").mass).toBe(132);
    expect(raceHullOf("anunnaki", "tender").hold).toBe(11_500);
    expect(raceHullOf("anunnaki", "tender").name).toBe("Golden Mercy");
  });

  test("the judged hold rides the bend (raceHoldCapacity)", () => {
    expect(raceHoldCapacity("anunnaki", "frigate", 0)).toBe(Math.floor(holdCapacity("frigate", 0) * 1.15));
    expect(raceHoldCapacity("grays", "frigate", 0)).toBe(holdCapacity("frigate", 0));
    expect(raceHoldCapacity(null, "tender", 0)).toBe(10_000);
  });

  test("the judged mass bends the HULL line only — cargo is just cargo", () => {
    const bent = shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, holdUnits: 500, buggyAboard: false, hullMult: 0.88 });
    expect(bent.hull).toBeCloseTo(35.2, 5);
    expect(bent.cargo).toBeCloseTo(10, 5); // 500 × 0.02 — unbent
    const spine = shipMassOf({ cls: "scout", fitGun: null, fitTier: 0, holdUnits: 500, buggyAboard: false });
    expect(spine.hull).toBe(40);
  });

  test("the loadout read carries her race: name, bend, bent mass and hold", () => {
    const holder = {
      worldMap: { shipyard: { ships: [{ class: "tender" as const }] } },
      race: "anunnaki",
      techsResearched: [] as string[],
      resources: { hazmat: 0, mechkit: 0, skmech: 0, armorkit: 0, supplies: 0 },
    };
    const read = shipLoadoutRead(holder);
    expect(read.cls).toBe("tender");
    expect(read.hullName).toBe("Golden Mercy");
    expect(read.bendLine).toContain("Capacity and balance");
    expect(read.holdCapacity).toBe(11_500);
    expect(read.mass.hull).toBe(150); // balance bend: mass untilted
    const grays = shipLoadoutRead({ ...holder, race: "grays" });
    expect(grays.hullName).toBe("Triage Array");
    expect(grays.mass.hull).toBeCloseTo(132, 5);
  });
});
