// rally-board-store.test.ts — the open-rally directory the JOIN card
// reads: only mustering rallies are joinable at the muster door, and
// the published snapshot stays stable while nothing changed.
import { describe, expect, test } from "bun:test";
import {
  buildOpenRallies,
  publishOpenRallies,
  rallyBoardSnapshot,
  subscribeRallyBoard,
} from "./rally-board-store";
import type { GameState } from "../types";
import type { Rally } from "./rallies";

function rally(over: Partial<Rally>): Rally {
  return {
    id: "r1",
    name: "Dawn Raid",
    callerId: "col-a",
    callerName: "Alpha",
    allianceId: "al1",
    state: "open",
    launchAt: 5000,
    pledges: [{ colonyId: "col-a" }],
    muster: {
      kind: "standard",
      side: "invader",
      capacity: 5,
      phase: "mustering",
      muster: { groundId: "home", groundLabel: "Alpha", x: 0, z: 0, label: "Alpha" },
      targetPoint: { groundId: "home", groundLabel: "Alpha", x: 9, z: 9, label: "East Field" },
    },
    ...over,
  } as unknown as Rally;
}

function stateWith(rallies: Rally[]): GameState {
  const map: Record<string, Rally> = {};
  for (const r of rallies) map[r.id] = r;
  return { rallies: map } as unknown as GameState;
}

describe("buildOpenRallies", () => {
  test("lists mustering rallies with their seats and route; skips the rest", () => {
    const refs = buildOpenRallies(stateWith([
      rally({}),
      rally({ id: "r2", state: "launched" }),
      rally({ id: "r3", muster: { ...rally({}).muster!, phase: "transit" } }),
      rally({ id: "r4", muster: undefined }),
    ]));
    expect(refs.map((r) => r.id)).toEqual(["r1"]);
    expect(refs[0].name).toBe("Dawn Raid");
    expect(refs[0].taken).toBe(1);
    expect(refs[0].seats).toBe(5);
    expect(refs[0].targetLabel).toBe("East Field");
    expect(refs[0].worldName).toBeNull();
  });

  test("a cross-planet rally names its far world", () => {
    const refs = buildOpenRallies(stateWith([
      rally({ muster: { ...rally({}).muster!, crossWorld: { worldId: "grays-world", worldName: "Grays world", kind: "blind" } } }),
    ]));
    expect(refs[0].worldName).toBe("Grays world");
  });
});

describe("publish/snapshot", () => {
  test("the snapshot is stable until the directory actually changes", () => {
    let heard = 0;
    const off = subscribeRallyBoard(() => { heard += 1; });
    publishOpenRallies(buildOpenRallies(stateWith([rally({})])));
    const first = rallyBoardSnapshot();
    expect(first.length).toBe(1);
    expect(heard).toBe(1);
    publishOpenRallies(buildOpenRallies(stateWith([rally({})])));
    expect(rallyBoardSnapshot()).toBe(first);
    expect(heard).toBe(1);
    publishOpenRallies([]);
    expect(rallyBoardSnapshot().length).toBe(0);
    expect(heard).toBe(2);
    off();
  });
});
