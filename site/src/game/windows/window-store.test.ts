// window-store.test.ts — the window manager's contracts.
//
// Owner 2026-10-01: windows stay open until HE closes them. These tests pin
// the behaviors that make that true: dedupe-by-kind+key, focus-not-duplicate,
// minimize parks (never closes), and close is the only dismissal.
import { describe, expect, test, beforeEach } from "bun:test";
import {
  openWindow,
  closeWindow,
  closeWindowsOfKind,
  minimizeWindow,
  minimizeWindowByKind,
  minimizeBattleWindows,
  restoreWindow,
  focusWindow,
  resizeWindow,
  resetWindowSize,
  moveWindow,
  resetWindowPos,
  setWindowOpacity,
  resetWindowOpacity,
  isWindowOpen,
  visibleWindows,
  minimizedWindows,
  noteShellSurface,
  resetWindows,
  windowSnapshot,
  WIN_MIN_W,
  WIN_MIN_H,
} from "./window-store";

beforeEach(() => {
  resetWindows();
});

describe("vehicle-panel — the Machines window (Nov 10 2026)", () => {
  test("opens under the Machines name, deduped to one instance", () => {
    const id = openWindow("vehicle-panel");
    expect(id).toBe("vehicle-panel::vehicle-panel");
    const win = windowSnapshot().windows.find((w) => w.id === id);
    expect(win?.titleKey).toBe("veh.title");
    expect(win?.titleFallback).toBe("Machines");
    openWindow("vehicle-panel");
    expect(windowSnapshot().windows).toHaveLength(1);
  });

  test("minimize parks it (never closes); the door's re-open restores it", () => {
    const id = openWindow("vehicle-panel");
    minimizeWindow(id);
    expect(isWindowOpen("vehicle-panel")).toBe(false);
    expect(minimizedWindows().map((w) => w.id)).toEqual([id]);
    openWindow("vehicle-panel");
    expect(isWindowOpen("vehicle-panel")).toBe(true);
  });

  test("the ground-entry sweep closes it wholesale, other kinds untouched", () => {
    openWindow("vehicle-panel");
    openWindow("chat");
    closeWindowsOfKind("vehicle-panel");
    expect(windowSnapshot().windows.map((w) => w.kind)).toEqual(["chat"]);
  });
});

describe("belt-stand — the belt window (Nov 11 2026)", () => {
  test("opens under the Asteroid belts name, deduped to one instance", () => {
    const id = openWindow("belt-stand");
    expect(id).toBe("belt-stand::belt-stand");
    const win = windowSnapshot().windows.find((w) => w.id === id);
    expect(win?.titleKey).toBe("belt.title");
    expect(win?.titleFallback).toBe("Asteroid belts");
    openWindow("belt-stand");
    expect(windowSnapshot().windows).toHaveLength(1);
  });

  test("minimize parks it (never closes); the door's re-open restores it", () => {
    const id = openWindow("belt-stand");
    minimizeWindow(id);
    expect(isWindowOpen("belt-stand")).toBe(false);
    expect(minimizedWindows().map((w) => w.id)).toEqual([id]);
    openWindow("belt-stand");
    expect(isWindowOpen("belt-stand")).toBe(true);
  });

  test("the orbit-stay sweep closes it wholesale, other kinds untouched", () => {
    openWindow("belt-stand");
    openWindow("vehicle-panel");
    closeWindowsOfKind("belt-stand");
    expect(windowSnapshot().windows.map((w) => w.kind)).toEqual(["vehicle-panel"]);
  });

  test("drag/resize/opacity memory rides the shared store verbs", () => {
    const id = openWindow("belt-stand");
    moveWindow(id, 120, 140);
    resizeWindow(id, 320, 300);
    setWindowOpacity(id, 0.6);
    const win = windowSnapshot().windows.find((w) => w.id === id);
    expect(win?.pos).toEqual({ x: 120, y: 140 });
    expect(win?.size).toEqual({ w: 320, h: 300 });
    expect(win?.opacity).toBe(0.6);
    // Reopen (after close) restores the remembered place and size.
    closeWindow(id);
    openWindow("belt-stand");
    const again = windowSnapshot().windows.find((w) => w.id === id);
    expect(again?.pos).toEqual({ x: 120, y: 140 });
    expect(again?.size).toEqual({ w: 320, h: 300 });
  });
});

describe("openWindow", () => {
  test("opens a window with a stable id", () => {
    const id = openWindow("chat");
    expect(id).toBe("chat::chat");
    expect(isWindowOpen("chat")).toBe(true);
    expect(windowSnapshot().windows).toHaveLength(1);
  });

  test("opening the same kind+key focuses instead of duplicating", () => {
    openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    expect(windowSnapshot().windows).toHaveLength(1);
  });

  test("different keys are different windows", () => {
    openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    openWindow("satellite-research", { key: "rim-7", props: { nodeId: "rim-7" } });
    expect(windowSnapshot().windows).toHaveLength(2);
  });

  test("reopening a minimized window restores it", () => {
    const id = openWindow("chat");
    minimizeWindow(id);
    expect(isWindowOpen("chat")).toBe(false);
    openWindow("chat");
    expect(isWindowOpen("chat")).toBe(true);
    expect(minimizedWindows()).toHaveLength(0);
  });
});

describe("stacking", () => {
  test("later windows render above earlier ones; focus brings to front", () => {
    const a = openWindow("chat");
    const b = openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    let vis = visibleWindows();
    expect(vis[vis.length - 1].id).toBe(b);
    focusWindow(a);
    vis = visibleWindows();
    expect(vis[vis.length - 1].id).toBe(a);
  });
});

describe("minimize", () => {
  test("minimize parks the window — it is not closed", () => {
    const id = openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    minimizeWindow(id);
    expect(windowSnapshot().windows).toHaveLength(1); // still registered
    expect(isWindowOpen("satellite-research", "rim-3")).toBe(false); // not visible
    expect(minimizedWindows()).toHaveLength(1);
  });

  test("restore brings it back to the front, visible", () => {
    const id = openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    minimizeWindow(id);
    restoreWindow(id);
    expect(isWindowOpen("satellite-research", "rim-3")).toBe(true);
    expect(minimizedWindows()).toHaveLength(0);
  });

  test("minimizing twice is a no-op", () => {
    const id = openWindow("chat");
    minimizeWindow(id);
    minimizeWindow(id);
    expect(minimizedWindows()).toHaveLength(1);
  });
});

describe("close", () => {
  test("close removes the window", () => {
    const id = openWindow("chat");
    closeWindow(id);
    expect(windowSnapshot().windows).toHaveLength(0);
    expect(isWindowOpen("chat")).toBe(false);
  });

  test("closing an unknown id is a no-op", () => {
    closeWindow("chat::nope");
    expect(windowSnapshot().windows).toHaveLength(0);
  });

  test("closeWindowsOfKind closes every window of the kind", () => {
    openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    openWindow("satellite-research", { key: "rim-7", props: { nodeId: "rim-7" } });
    openWindow("chat");
    closeWindowsOfKind("satellite-research");
    expect(windowSnapshot().windows).toHaveLength(1);
    expect(isWindowOpen("chat")).toBe(true);
  });
});

describe("persistence across navigation", () => {
  test("windows survive a store read cycle — nothing auto-closes", () => {
    // Navigation unmounts the host; the store is the truth. Re-reading the
    // snapshot (what a remount does) must show the same windows.
    openWindow("chat");
    const id = openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    minimizeWindow(id);
    const before = windowSnapshot();
    // simulate remount: fresh reads, no writes
    const after = windowSnapshot();
    expect(after.windows).toHaveLength(before.windows.length);
    expect(after.windows.map((w) => w.id).sort()).toEqual(before.windows.map((w) => w.id).sort());
    expect(after.windows.find((w) => w.id === id)?.minimized).toBe(true);
  });
});

describe("noteShellSurface — fold on surface change (owner 2026-11-13)", () => {
  test("the first note only records — a fresh mount folds nothing", () => {
    openWindow("battles");
    noteShellSurface("colony|shell");
    expect(isWindowOpen("battles")).toBe(true);
    expect(minimizedWindows()).toHaveLength(0);
  });

  test("a surface change folds every standing window to its tray button — parked, never closed", () => {
    noteShellSurface("colony|shell");
    const battles = openWindow("battles");
    const commands = openWindow("commands");
    noteShellSurface("world|shell");
    expect(visibleWindows()).toHaveLength(0);
    expect(minimizedWindows().map((w) => w.id).sort()).toEqual([battles, commands].sort());
    // Folded is not closed: the tray button restores it exactly.
    restoreWindow(battles);
    expect(isWindowOpen("battles")).toBe(true);
  });

  test("re-noting the SAME surface is a no-op — a window stands as left on its own surface", () => {
    noteShellSurface("colony|shell");
    noteShellSurface("world|shell");
    openWindow("battles");
    noteShellSurface("world|shell");
    expect(isWindowOpen("battles")).toBe(true);
  });

  test("chat folds to its dock: its window goes, like its own minimize rule", () => {
    noteShellSurface("colony|shell");
    openWindow("chat");
    noteShellSurface("world|shell");
    expect(windowSnapshot().windows.find((w) => w.kind === "chat")).toBeUndefined();
  });

  test("already-parked windows and the ground-hosted kinds are untouched", () => {
    noteShellSurface("colony|shell");
    const parked = openWindow("commands");
    minimizeWindow(parked);
    const machines = openWindow("vehicle-panel");
    const belt = openWindow("belt-stand");
    noteShellSurface("colony|ground");
    expect(windowSnapshot().windows.find((w) => w.id === parked)?.minimized).toBe(true);
    expect(windowSnapshot().windows.find((w) => w.id === machines)?.minimized).toBe(false);
    expect(windowSnapshot().windows.find((w) => w.id === belt)?.minimized).toBe(false);
  });
});

describe("resize", () => {
  test("resizeWindow sets an explicit size", () => {
    const id = openWindow("chat");
    resizeWindow(id, 500, 400);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.size).toEqual({ w: 500, h: 400 });
  });

  test("resize clamps to the minimum size", () => {
    const id = openWindow("chat");
    resizeWindow(id, 10, 10);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.size).toEqual({ w: WIN_MIN_W, h: WIN_MIN_H });
  });

  test("resizing an unknown id is a no-op", () => {
    resizeWindow("chat::nope", 500, 400);
    expect(windowSnapshot().windows).toHaveLength(0);
  });

  test("size is remembered per kind and restored on reopen", () => {
    const id = openWindow("chat");
    resizeWindow(id, 520, 430);
    closeWindow(id);
    openWindow("chat");
    expect(isWindowOpen("chat")).toBe(true);
    expect(windowSnapshot().windows[0]?.size).toEqual({ w: 520, h: 430 });
  });

  test("sizes are per-kind: satellite keeps its own", () => {
    const chat = openWindow("chat");
    resizeWindow(chat, 520, 430);
    const sat = openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    resizeWindow(sat, 700, 600);
    closeWindow(chat);
    closeWindow(sat);
    openWindow("chat");
    openWindow("satellite-research", { key: "rim-3", props: { nodeId: "rim-3" } });
    const wins = windowSnapshot().windows;
    expect(wins.find((w) => w.kind === "chat")?.size).toEqual({ w: 520, h: 430 });
    expect(wins.find((w) => w.kind === "satellite-research")?.size).toEqual({ w: 700, h: 600 });
  });

  test("resetWindowSize forgets the custom size", () => {
    const id = openWindow("chat");
    resizeWindow(id, 520, 430);
    resetWindowSize(id);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.size).toBeNull();
    closeWindow(id);
    openWindow("chat");
    expect(windowSnapshot().windows[0]?.size).toBeNull();
  });

  test("resetWindows clears remembered sizes (test isolation)", () => {
    const id = openWindow("chat");
    resizeWindow(id, 520, 430);
    closeWindow(id);
    resetWindows();
    openWindow("chat");
    expect(windowSnapshot().windows[0]?.size).toBeNull();
  });
});

describe("battle-controls kind (owner 2026-10-05)", () => {
  test("opens with the battle-controls title and a stable id", () => {
    const id = openWindow("battle-controls");
    expect(id).toBe("battle-controls::battle-controls");
    expect(isWindowOpen("battle-controls")).toBe(true);
    const w = windowSnapshot().windows.find((x) => x.id === id);
    expect(w?.titleFallback).toBe("Battle controls");
  });

  test("closeWindowsOfKind dismisses the floating deck", () => {
    openWindow("battle-controls");
    closeWindowsOfKind("battle-controls");
    expect(isWindowOpen("battle-controls")).toBe(false);
  });
});

describe("moveWindow (owner 2026-10-05: EVE-style float)", () => {
  test("new windows start at the default CSS placement", () => {
    const id = openWindow("battle-controls");
    expect(windowSnapshot().windows.find((w) => w.id === id)?.pos).toBeNull();
  });

  test("moveWindow records the dragged position", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, 120, 200);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.pos).toEqual({ x: 120, y: 200 });
  });

  test("moveWindow clamps so a grab-handle stays on screen", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, -99999, -99999);
    const pos = windowSnapshot().windows.find((w) => w.id === id)?.pos;
    expect(pos).not.toBeNull();
    expect(pos!.y).toBe(0);
  });

  test("resetWindowPos forgets the dragged position", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, 120, 200);
    resetWindowPos(id);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.pos).toBeNull();
  });

  test("resetWindows clears remembered positions (test isolation)", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, 120, 200);
    closeWindow(id);
    resetWindows();
    openWindow("battle-controls");
    expect(windowSnapshot().windows[0]?.pos).toBeNull();
  });

  // THE PHONE-WIDE CLAMP (machines-window build, Nov 10 2026): with
  // no DOM the store reads the 1280 fallback viewport. A frame nearly
  // that wide may not drag its title-bar chrome off the right edge;
  // a narrow frame keeps the generic overhang clamp untouched.
  test("a nearly-viewport-wide frame keeps its whole title bar on the glass", () => {
    const id = openWindow("vehicle-panel");
    resizeWindow(id, 1240, 600);
    moveWindow(id, 900, 100);
    const win = windowSnapshot().windows.find((w) => w.id === id)!;
    expect(win.pos!.x <= 1280 - 1240).toBe(true);
    expect(win.pos!.y).toBe(100); // vertical travel untouched
  });

  test("a narrow frame keeps the EVE overhang clamp", () => {
    const id = openWindow("vehicle-panel");
    resizeWindow(id, 300, 200);
    moveWindow(id, 5000, 0);
    const win = windowSnapshot().windows.find((w) => w.id === id)!;
    expect(win.pos!.x).toBe(1280 - 96);
  });
});

describe("snap-to-grid (owner 2026-10-11)", () => {
  test("moveWindow snaps to the 20px grid", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, 127, 213);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.pos).toEqual({ x: 120, y: 220 });
  });

  test("on-grid positions are untouched", () => {
    const id = openWindow("battle-controls");
    moveWindow(id, 120, 200);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.pos).toEqual({ x: 120, y: 200 });
  });

  test("snapped positions are remembered across reopen", () => {
    const id = openWindow("battle-squads");
    moveWindow(id, 133, 187);
    closeWindow(id);
    openWindow("battle-squads");
    expect(windowSnapshot().windows[0]?.pos).toEqual({ x: 140, y: 180 });
  });
});

describe("per-window opacity (owner 2026-10-11)", () => {
  test("new windows are fully opaque by default", () => {
    const id = openWindow("battle-squads");
    expect(windowSnapshot().windows.find((w) => w.id === id)?.opacity).toBeNull();
  });

  test("setWindowOpacity clamps to 0.3–1", () => {
    const id = openWindow("battle-squads");
    setWindowOpacity(id, 0.1);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.opacity).toBe(0.3);
    setWindowOpacity(id, 5);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.opacity).toBe(1);
  });

  test("opacity is remembered per kind across reopen", () => {
    const id = openWindow("battle-squads");
    setWindowOpacity(id, 0.55);
    closeWindow(id);
    openWindow("battle-squads");
    expect(windowSnapshot().windows[0]?.opacity).toBe(0.55);
  });

  test("resetWindowOpacity restores solid", () => {
    const id = openWindow("battle-squads");
    setWindowOpacity(id, 0.5);
    resetWindowOpacity(id);
    expect(windowSnapshot().windows.find((w) => w.id === id)?.opacity).toBeNull();
  });

  test("resetWindows clears remembered opacities (test isolation)", () => {
    const id = openWindow("battle-squads");
    setWindowOpacity(id, 0.5);
    closeWindow(id);
    resetWindows();
    openWindow("battle-squads");
    expect(windowSnapshot().windows[0]?.opacity).toBeNull();
  });

  test("battle-squads is a first-class window kind", () => {
    const id = openWindow("battle-squads");
    expect(id).toBe("battle-squads::battle-squads");
    expect(isWindowOpen("battle-squads")).toBe(true);
  });
});

// Battle windows (owner 2026-10-13): on phone geometry every battle window
// spawns at the same near-full-screen rect, so two visible battle windows
// stack — the buried one is invisible and untappable, and its controls read
// as dead (the quick-pick / cover / reserve outage). One battle window in
// the foreground at a time; the rest park in the tray.
describe("battle windows — one command surface at a time", () => {
  test("opening a battle window parks the battle window behind it", () => {
    openWindow("battle-squads");
    openWindow("battle-enemy-forces");
    expect(isWindowOpen("battle-enemy-forces")).toBe(true);
    expect(isWindowOpen("battle-squads")).toBe(false); // parked, not closed
    expect(minimizedWindows().map((w) => w.kind)).toEqual(["battle-squads"]);
  });

  test("re-focusing a parked battle window swaps the foreground back", () => {
    openWindow("battle-squads");
    openWindow("battle-controls");
    openWindow("battle-squads");
    expect(isWindowOpen("battle-squads")).toBe(true);
    expect(isWindowOpen("battle-controls")).toBe(false);
    expect(visibleWindows().filter((w) => w.kind.startsWith("battle-"))).toHaveLength(1);
  });

  test("restoring a battle window from the tray parks the current one", () => {
    const squads = openWindow("battle-squads");
    openWindow("battle-enemy-forces");
    restoreWindow(squads);
    expect(isWindowOpen("battle-squads")).toBe(true);
    expect(isWindowOpen("battle-enemy-forces")).toBe(false);
  });

  test("non-battle windows are never parked by battle windows", () => {
    openWindow("chat");
    openWindow("battle-squads");
    openWindow("battle-controls");
    expect(isWindowOpen("chat")).toBe(true);
    expect(isWindowOpen("battle-controls")).toBe(true);
    expect(isWindowOpen("battle-squads")).toBe(false);
  });

  test("background open creates the window parked — it never steals the screen", () => {
    openWindow("battle-squads");
    const id = openWindow("battle-enemy-forces", { background: true });
    expect(id).toBe("battle-enemy-forces::battle-enemy-forces");
    expect(isWindowOpen("battle-enemy-forces")).toBe(false); // in the tray
    expect(isWindowOpen("battle-squads")).toBe(true); // untouched
    expect(minimizedWindows().map((w) => w.kind).includes("battle-enemy-forces")).toBe(true);
  });

  test("background open of an already-visible window leaves it alone", () => {
    openWindow("battle-enemy-forces");
    openWindow("battle-enemy-forces", { background: true });
    expect(isWindowOpen("battle-enemy-forces")).toBe(true);
  });

  test("minimizeBattleWindows parks every visible battle window", () => {
    openWindow("battle-squads");
    openWindow("chat");
    minimizeBattleWindows();
    expect(isWindowOpen("battle-squads")).toBe(false);
    expect(isWindowOpen("chat")).toBe(true); // not a battle window
  });

  test("minimizeWindowByKind parks just that kind", () => {
    openWindow("battle-squads");
    minimizeWindowByKind("battle-squads");
    expect(isWindowOpen("battle-squads")).toBe(false);
    minimizeWindowByKind("battle-squads"); // already parked — no-op
    expect(windowSnapshot().windows).toHaveLength(1);
  });
});
