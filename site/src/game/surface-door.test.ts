// SURFACE DOOR — the pins (ONE DOOR, owner Nov 12 2026).
// A scene whose own door serves the avatar's ground claims the
// return; the claim is a signal only, released only by its holder.
import { describe, expect, test } from "bun:test";
import {
  claimSurfaceDoor,
  releaseSurfaceDoor,
  subscribeSurfaceDoor,
  surfaceDoorSnapshot,
} from "./surface-door";

describe("the surface-door claim", () => {
  test("starts unclaimed; a claim reads back", () => {
    expect(surfaceDoorSnapshot()).toBeNull();
    claimSurfaceDoor("bh-home");
    expect(surfaceDoorSnapshot()).toBe("bh-home");
    releaseSurfaceDoor("bh-home");
    expect(surfaceDoorSnapshot()).toBeNull();
  });

  test("a release by anyone but the holder is ignored", () => {
    claimSurfaceDoor("bh-home");
    releaseSurfaceDoor("bh-other");
    expect(surfaceDoorSnapshot()).toBe("bh-home");
    releaseSurfaceDoor("bh-home");
    expect(surfaceDoorSnapshot()).toBeNull();
  });

  test("a successor's claim replaces; the stale release cannot erase it", () => {
    claimSurfaceDoor("bh-home");
    claimSurfaceDoor("bh-beach-1");
    releaseSurfaceDoor("bh-home");
    expect(surfaceDoorSnapshot()).toBe("bh-beach-1");
    releaseSurfaceDoor("bh-beach-1");
    expect(surfaceDoorSnapshot()).toBeNull();
  });

  test("subscribers hear claims and releases; a repeat claim is silent", () => {
    const seen: (string | null)[] = [];
    const off = subscribeSurfaceDoor(() => seen.push(surfaceDoorSnapshot()));
    claimSurfaceDoor("bh-home");
    claimSurfaceDoor("bh-home");
    releaseSurfaceDoor("bh-home");
    off();
    claimSurfaceDoor("bh-late");
    expect(seen).toEqual(["bh-home", null]);
    releaseSurfaceDoor("bh-late");
    expect(surfaceDoorSnapshot()).toBeNull();
  });
});
