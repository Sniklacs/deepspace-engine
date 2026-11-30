// globe-view-store.test.ts — the globe's borrowed view state (owner
// 2026-10-24, the Origin Law's return leg): the store a remounted
// globe re-opens from must start exactly where a first-ever globe has
// always started, and hold the pose by identity so the frame loop's
// in-place mutations ARE the record.
import { describe, expect, test } from "bun:test";
import { GLOBE_DEFAULT_POSE, globeViewStore } from "./globe-view-store";

describe("globeViewStore", () => {
  test("the default pose is the pose a first mount has always opened at", () => {
    expect(GLOBE_DEFAULT_POSE).toEqual({ spin: 24, tilt: 14, scale: 1, targetScale: 1 });
    expect(globeViewStore.view).toEqual(GLOBE_DEFAULT_POSE);
  });

  test("nothing is selected and the legend stands open, as a first mount", () => {
    expect(globeViewStore.selectedId).toBe(null);
    expect(globeViewStore.selectedPlanetId).toBe(null);
    expect(globeViewStore.legendOpen).toBe(true);
    expect(globeViewStore.focusNonce).toBe(0);
  });

  test("the pose is one shared object — mutating it is the persistence", () => {
    const pose = globeViewStore.view;
    pose.spin = 121;
    expect(globeViewStore.view.spin).toBe(121);
    expect(globeViewStore.view).toBe(pose);
    pose.spin = GLOBE_DEFAULT_POSE.spin; // restore for any later reader
  });
});
