import { describe, expect, test } from "bun:test";
import {
  publishGlobeDescent,
  readGlobeDescent,
  readGlobeDescentMode,
  setGlobeDescentMode,
  subscribeGlobeDescent,
  takeGlobeDescent,
} from "./globe-descent-store";
import {
  clearGlobeWaypoint,
  markGlobeWaypointExecuted,
  readGlobeWaypoint,
  requestGlobeWaypointOpen,
  setGlobeWaypoint,
  subscribeGlobeWaypoint,
  subscribeGlobeWaypointSet,
  takeGlobeWaypoint,
  takeGlobeWaypointOpen,
} from "./globe-waypoint-store";
import { FOOT_MODE } from "./world/descent";

describe("globe-descent-store — the door the crossing reads", () => {
  test("publish → read → take, with subscribers told at each step", () => {
    let calls = 0;
    const unsub = subscribeGlobeDescent(() => calls++);
    publishGlobeDescent({
      destination: { id: "battle-7", kind: "battle", lat: 12, lon: 40, mode: FOOT_MODE },
      stage: "low-orbit",
      nonce: 1,
    });
    expect(readGlobeDescent()?.stage).toBe("low-orbit");
    publishGlobeDescent({
      destination: { id: "battle-7", kind: "battle", lat: 12, lon: 40, mode: FOOT_MODE },
      stage: "door",
      nonce: 1,
    });
    const taken = takeGlobeDescent();
    expect(taken?.stage).toBe("door");
    expect(taken?.destination.mode).toEqual(FOOT_MODE);
    expect(readGlobeDescent()).toBeNull();
    expect(calls).toBe(3);
    unsub();
  });

  test("the descent mode seam: foot until a ship surface says otherwise", () => {
    expect(readGlobeDescentMode()).toEqual(FOOT_MODE);
    setGlobeDescentMode({ kind: "ship", shipId: "ship-9" });
    expect(readGlobeDescentMode()).toEqual({ kind: "ship", shipId: "ship-9" });
    setGlobeDescentMode(FOOT_MODE);
    publishGlobeDescent(null);
  });
});

describe("globe-waypoint-store — the wire and the modes", () => {
  test("the open request is a one-shot: taken once, gone", () => {
    let heard = 0;
    const unsub = subscribeGlobeWaypointSet(() => heard++);
    requestGlobeWaypointOpen();
    expect(takeGlobeWaypointOpen()).toBe(true);
    expect(takeGlobeWaypointOpen()).toBe(false);
    expect(heard).toBe(0); // an open request is not a set
    unsub();
  });

  test("go-now is born executed, carries the X/Y pair, and fires the set wire", () => {
    let setHeard = 0;
    let standingHeard = 0;
    const unsubSet = subscribeGlobeWaypointSet(() => setHeard++);
    const unsub = subscribeGlobeWaypoint(() => standingHeard++);
    const wp = setGlobeWaypoint({ lat: 12, lon: 40, siteId: "site-3", mode: "go-now" });
    expect(wp.coords).toEqual({ x: 220, y: 78 }); // coordsOf(12, 40) — the ONE mapping
    expect(wp.executed).toBe(true);
    expect(wp.siteId).toBe("site-3");
    expect(readGlobeWaypoint()).toBe(wp);
    expect(setHeard).toBe(1);
    expect(standingHeard).toBe(1);
    unsubSet();
    unsub();
    clearGlobeWaypoint();
  });

  test("on-command stands pending until the go flips it — once", () => {
    setGlobeWaypoint({ lat: 0, lon: 0, mode: "on-command" });
    expect(readGlobeWaypoint()?.executed).toBe(false);
    const flipped = markGlobeWaypointExecuted();
    expect(flipped?.executed).toBe(true);
    expect(readGlobeWaypoint()?.executed).toBe(true);
    expect(markGlobeWaypointExecuted()).toBeNull(); // already gone — no double-go
    const taken = takeGlobeWaypoint();
    expect(taken?.mode).toBe("on-command");
    expect(readGlobeWaypoint()).toBeNull();
    expect(markGlobeWaypointExecuted()).toBeNull(); // nothing stands
  });

  test("come-to-me is born executed — the vehicle comes now", () => {
    const wp = setGlobeWaypoint({ lat: -20, lon: 100, mode: "come-to-me" });
    expect(wp.executed).toBe(true);
    clearGlobeWaypoint();
    expect(readGlobeWaypoint()).toBeNull();
  });
});
