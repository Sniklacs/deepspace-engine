// warroom-laws.test.ts — regression pins for the War Room surface fixes
// (owner, Oct 21 2026), proven defective that morning by
// flow-check/warroom-check.mjs at 390×844:
//   1. The tab bar clipped: six tabs measure 516px; with no scroll
//      container, "🖍️ The Wall" and "🖍️ Learn" rendered off-screen on a
//      phone — untappable, invisible. The strip now scrolls sideways
//      (.tabstrip-scroll), tabs never shrink, every tab is ≥44px tall,
//      and the selected tab scrolls itself into view.
//   2. The Arena's War Room entry broke THE BUTTON IS ALWAYS THERE: an
//      empty roster DISABLED it, leaving only a title tooltip — nowhere
//      on a touch device. The button is always tappable now; the gate
//      explains itself in one line with a Go button to the Barracks.
// Source-pins follow the research-go-buttons.test.ts precedent.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const warRoom = read("BattleScene/WarRoom.tsx");
const arena = read("ArenaPanel.tsx");
const globeIndex = read("GlobeIndex.tsx");
const troops = read("TroopsTab.tsx");
const play = read("../routes/play.tsx");
const css = read("../styles/app.css");
const en = read("../game/i18n/langs/en.ts");

describe("War Room tab bar — all nine tabs reachable on a phone", () => {
  test("the tablist is a horizontal scroll strip", () => {
    expect(warRoom.includes('className="tabstrip-scroll flex gap-1 border-b border-white/10 px-3 pt-2" role="tablist"')).toBe(true);
    expect(css.includes(".tabstrip-scroll {")).toBe(true);
    expect(css.includes(".tabstrip-scroll::-webkit-scrollbar")).toBe(true);
  });

  test("tabs never shrink and meet the 44px floor", () => {
    expect(warRoom.includes("min-h-[44px] shrink-0")).toBe(true);
  });

  test("the selected tab scrolls itself into view on change", () => {
    expect(warRoom.includes("tabListRef")).toBe(true);
    expect(warRoom.includes(`querySelector<HTMLElement>('[aria-selected="true"]')`)).toBe(true);
    expect(warRoom.includes(`scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })`)).toBe(true);
  });

  test("all nine tabs still exist (Commands by the Nov 11 order, Rally by Nov 12, Operations the front board by Nov 13)", () => {
    expect(warRoom.includes('const TABS = ["Operations", "Deploy", "Playbook", "Formations", "Commands", "Rally", "Builder", "Wall", "Learn"] as const;')).toBe(true);
  });
});

describe("War Room entry — the Button Is Always There", () => {
  test("the entry button is never disabled and carries no tooltip-only gate", () => {
    expect(arena.includes('data-testid="arena-war-room"')).toBe(true);
    expect(arena.includes("disabled={!roster || rosterSize === 0}")).toBe(false);
    expect(arena.includes("disabled:opacity-40")).toBe(false);
    expect(arena.includes('title={!roster || rosterSize === 0 ? "Muster troops in the Barracks first" : undefined}')).toBe(false);
  });

  test("an empty-roster tap shows the one-line explanation and the Go", () => {
    expect(arena.includes('data-testid="arena-war-room-gate"')).toBe(true);
    expect(arena.includes('t("arena.warRoomGateHint", "Muster troops in the Barracks first.")')).toBe(true);
    expect(arena.includes('data-testid="arena-war-room-go-barracks"')).toBe(true);
    expect(arena.includes('t("arena.warRoomGoBarracks", "Go to the Barracks →")')).toBe(true);
  });

  test("play walks the Go to the Barracks (the troops tab)", () => {
    expect(arena.includes("onGoToBarracks?: () => void")).toBe(true);
    expect(play.includes('onGoToBarracks={() => switchTab("troops")}')).toBe(true);
  });

  test("the new strings are in the English catalogue", () => {
    expect(en.includes('"arena.warRoomGateHint"')).toBe(true);
    expect(en.includes('"arena.warRoomGoBarracks"')).toBe(true);
  });
});

describe("War Room doors — the locked room (owner, Oct 24 2026)", () => {
  test("the Arena door carries NO roster condition — it opens for everyone", () => {
    // Until Oct 24 2026 the press itself was roster-gated: an empty
    // roster answered with the gate line and the room never opened.
    const doorAt = arena.indexOf('data-testid="arena-war-room"');
    expect(doorAt).toBeGreaterThan(0);
    const doorBlock = arena.slice(Math.max(0, doorAt - 900), doorAt);
    expect(doorBlock.includes("rosterSize === 0")).toBe(false);
    expect(doorBlock.includes("setWarRoomGateHint(true)")).toBe(false);
  });

  test("the room mounts over an empty bench, never behind a roster check", () => {
    expect(arena.includes("{showWarRoom && roster &&")).toBe(false);
    expect(arena.includes("roster={effectiveRoster}")).toBe(true);
    expect(arena.includes("emptyRoster()")).toBe(true);
  });

  test("the room stands above the z-[120] corner floaters", () => {
    // The room's own first-visit tour card stood over its board
    // controls and ate their taps on first entry.
    expect(warRoom.includes("z-[125]")).toBe(true);
  });

  test("other doors file open requests the Arena host consumes", () => {
    expect(arena.includes("consumeWarRoomOpenRequest")).toBe(true);
    expect(play.includes("requestWarRoomOpen")).toBe(true);
  });

  test("the globe's search index carries a War Room row", () => {
    expect(globeIndex.includes('data-testid="globe-index-war-room-row"')).toBe(true);
    expect(globeIndex.includes("onOpenWarRoom")).toBe(true);
    expect(en.includes('"worldglobe.index.warRoomRow"')).toBe(true);
  });

  test("the Barracks carries a standing War Room door", () => {
    expect(troops.includes('data-testid="troops-war-room-door"')).toBe(true);
    expect(troops.includes("onOpenWarRoom")).toBe(true);
    expect(en.includes('"troops.warRoomDoor"')).toBe(true);
    expect(en.includes('"troops.warRoomDoorSub"')).toBe(true);
  });
});
