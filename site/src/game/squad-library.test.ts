import { describe, expect, test } from "bun:test";
import {
  distinctLibraryName,
  duplicateSavedSquad,
  removeSavedSquad,
  sanitizeSquadLibrary,
  saveSquadToLibrary,
  type SavedSquad,
} from "./squad-library";

function squad(partial: Partial<SavedSquad> = {}): SavedSquad {
  return {
    id: "squad-1",
    name: "Gate Watch",
    type: "reaver",
    count: 4,
    role: "MAIN",
    duties: [],
    customLists: [],
    savedAt: 1000,
    ...partial,
  };
}

describe("squad library (Hans, Nov 24 2026)", () => {
  test("saves a squad whole — category, duties and custom lists ride", () => {
    const lib = saveSquadToLibrary([], squad({
      category: "reserve",
      duties: ["hold"],
      customLists: [{ name: "Gate drill", actions: ["cover", "hold"] }],
    }));
    expect(lib).toHaveLength(1);
    expect(lib[0].category).toBe("reserve");
    expect(lib[0].duties).toEqual(["hold"]);
    expect(lib[0].customLists[0].name).toBe("Gate drill");
  });

  test("duplicate takes its rename at the duplication; the original is untouched", () => {
    const lib = saveSquadToLibrary([], squad({ duties: ["hold"] }));
    const next = duplicateSavedSquad(lib, "squad-1", "Gate Watch B", "squad-2", 2000);
    expect(next).toHaveLength(2);
    const copy = next.find((s) => s.id === "squad-2")!;
    expect(copy.name).toBe("Gate Watch B");
    expect(copy.duties).toEqual(["hold"]);
    copy.duties.push("charge");
    expect(next.find((s) => s.id === "squad-1")!.duties).toEqual(["hold"]);
  });

  test("names are never twins in the library", () => {
    expect(distinctLibraryName([squad()], "Gate Watch")).toBe("Gate Watch 2");
    const lib = saveSquadToLibrary([], squad());
    const lib2 = saveSquadToLibrary(lib, squad({ id: "squad-9" }));
    expect(lib2.map((s) => s.name)).toEqual(["Gate Watch", "Gate Watch 2"]);
  });

  test("strike removes; re-save under one id replaces in place", () => {
    let lib = saveSquadToLibrary([], squad());
    lib = saveSquadToLibrary(lib, squad({ count: 7 }));
    expect(lib).toHaveLength(1);
    expect(lib[0].count).toBe(7);
    lib = removeSavedSquad(lib, "squad-1");
    expect(lib).toHaveLength(0);
  });

  test("the sanitizer strikes unknown kinds, roles, actions and nameless lists", () => {
    const clean = sanitizeSquadLibrary([
      squad({ type: "dragon" as never }),
      squad({ id: "squad-2", role: "SIDEWAYS" as never }),
      squad({
        id: "squad-3",
        duties: ["hold", "dance" as never],
        customLists: [
          { name: "", actions: ["hold"] },
          { name: "Real", actions: ["dance" as never] },
          { name: "Kept", actions: ["cover"] },
        ],
      }),
    ]);
    expect(clean).toHaveLength(1);
    expect(clean[0].duties).toEqual(["hold"]);
    expect(clean[0].customLists).toEqual([{ name: "Kept", actions: ["cover"] }]);
  });
});
