// ROOMS ART — the skin resolution pins (cockpit-wiring, Nov 30 2026).
// A race with its own graded painting for a room stands on that
// painting (source "race-painting", no holding-skin plate); every
// other race keeps the race-family holding skin it stands on today;
// Draconians keep the Lab painting. These pins fail if the Grays
// cockpit paintings are ever unwired, or if a holding skin is
// silently replaced for a race whose painting is still owed.
import { describe, expect, test } from "bun:test";
import { ROOM_RACE_SKINS, roomSkinResolution } from "./rooms-art";

describe("the buggy cockpit — Grays stand in their own cockpit painting", () => {
  test("grays resolve to the graded Grays cockpit painting, a true skin", () => {
    const skin = roomSkinResolution("buggy-cockpit", "grays");
    expect(skin.url).toBe("/art/rooms/buggy-cockpit/grays-cockpit.webp");
    expect(skin.source).toBe("race-painting");
  });

  test("the registry names the same file the room serves", () => {
    expect(ROOM_RACE_SKINS["buggy-cockpit"]?.grays).toBe("/art/rooms/buggy-cockpit/grays-cockpit.webp");
  });

  test("another race keeps today's holding skin — the cradle stands in", () => {
    const skin = roomSkinResolution("buggy-cockpit", "watchers");
    expect(skin.url).toBe("/art/cradle/watchers-skin.webp");
    expect(skin.source).toBe("race-family");
  });

  test("draconians keep the Lab cockpit painting", () => {
    const skin = roomSkinResolution("buggy-cockpit", "draconians");
    expect(skin.url).toBe("/art/rooms/buggy-cockpit/cockpit-skin.webp");
    expect(skin.source).toBe("lab-painting");
  });
});

describe("the ship cockpit — Grays stand in their own cockpit painting", () => {
  test("grays resolve to the graded Grays ship cockpit painting, a true skin", () => {
    const skin = roomSkinResolution("ship-cockpit", "grays");
    expect(skin.url).toBe("/art/rooms/ship-cockpit/grays-cockpit.webp");
    expect(skin.source).toBe("race-painting");
  });

  test("the registry names the same file the room serves", () => {
    expect(ROOM_RACE_SKINS["ship-cockpit"]?.grays).toBe("/art/rooms/ship-cockpit/grays-cockpit.webp");
  });

  test("another race keeps today's holding skin — the cradle stands in", () => {
    const skin = roomSkinResolution("ship-cockpit", "nephilim");
    expect(skin.url).toBe("/art/cradle/nephilim-skin.webp");
    expect(skin.source).toBe("race-family");
  });

  test("draconians keep the Lab ship painting", () => {
    const skin = roomSkinResolution("ship-cockpit", "draconians");
    expect(skin.url).toBe("/art/rooms/ship-cockpit/ship-skin.webp");
    expect(skin.source).toBe("lab-painting");
  });
});
