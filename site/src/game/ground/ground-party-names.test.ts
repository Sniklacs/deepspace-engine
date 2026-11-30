// SQUAD NAMES — doctrine pins (owner law, Nov 8 2026: squads are
// known by the name given in the formations, never only by number —
// "if it's called Dream Squad, boom, we already know"). A squad is
// unnamed at forming (the number answers), a name rides once given,
// an empty rename hands the number back, and the cap holds.
import { describe, expect, test } from "bun:test";
import {
  createParty, renameSquad, squadDisplayName, SQUAD_NAME_MAX,
} from "./ground-party";
import type { GroundScene } from "./ground-model";

const scene = { spawn: { x: 0, z: 0 }, boxes: [] } as unknown as GroundScene;

describe("squad names", () => {
  test("a fresh party stands unnamed — the number is the fallback", () => {
    const p = createParty(scene);
    expect(p.squads.map((s) => s.name)).toEqual([null, null]);
    expect(squadDisplayName(p.squads[0])).toBe("Squad 1");
    expect(squadDisplayName(p.squads[1])).toBe("Squad 2");
  });

  test("a given name rides every surface's read", () => {
    const p = createParty(scene);
    expect(renameSquad(p, 2, "Dream Squad")).toBe(true);
    expect(squadDisplayName(p.squads[1])).toBe("Dream Squad");
    expect(squadDisplayName(p.squads[0])).toBe("Squad 1");
  });

  test("whitespace collapses and the cap holds", () => {
    const p = createParty(scene);
    renameSquad(p, 1, "  The   Long  Night  Watch  Of  The  North  ");
    const name = p.squads[0].name!;
    expect(name.length <= SQUAD_NAME_MAX).toBe(true);
    expect(name.includes("  ")).toBe(false);
  });

  test("an empty rename hands the number back", () => {
    const p = createParty(scene);
    renameSquad(p, 1, "Dream Squad");
    renameSquad(p, 1, "   ");
    expect(p.squads[0].name).toBeNull();
    expect(squadDisplayName(p.squads[0])).toBe("Squad 1");
  });

  test("renaming a squad that does not stand answers false", () => {
    const p = createParty(scene);
    expect(renameSquad(p, 9, "Ghosts")).toBe(false);
  });
});
