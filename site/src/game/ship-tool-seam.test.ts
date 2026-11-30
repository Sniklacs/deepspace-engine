import { describe, expect, test as it } from "bun:test";
import { shipToolOf } from "./ship-tool-seam";
import { shipLoadoutRead } from "./ship-loadout-read";

// THE TOOL SEAM (Hans's ruling, Nov 21 2026): the seat stands in the
// taxonomy and in the read, honestly empty until the belt build
// lands the mining module's verb. These tests pin the emptiness so
// no tree can quietly fake a fitted tool.
describe("ship tool seam", () => {
  it("the seat stands empty in this tree", () => {
    expect(shipToolOf({} as never)).toBeNull();
  });

  it("the as-fitted read carries the empty tool seat", () => {
    const read = shipLoadoutRead({ race: "watchers" } as never);
    expect(read.toolKind).toBeNull();
  });
});
