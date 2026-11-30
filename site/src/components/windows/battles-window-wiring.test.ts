// battles-window-wiring.test.ts — source pins for the FLOATING
// BATTLES BUTTON build (owner 2026-11-11/12), following the
// battle-selection-carry precedent: UI wiring a pure-logic suite
// can't mount gets pinned at the source, and the behavior itself is
// proven by the driven check (flow-check/battles-btn-check.mjs).
//
// The build's shape, pinned:
//  1. Battles is OFF the bottom nav — no slot renders it.
//  2. The floating button stands in the shell, opens the window, and
//     wears its live state from the shared derivation.
//  3. The window is a real window kind with a body in the host, and
//     its Join walks the battle-entry door into the Battles tab.
//  4. The ground carries its own Battles door (hot-switch chrome),
//     fed by the host-passed live count in all five ground hosts.
//  5. The battle board's rail carries the Battles tab.
//  6. The comms button flashes on the incoming predicate.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

describe("Battles is off the bottom nav", () => {
  const nav = read("../shell/BottomNav.tsx");

  test("the nav renders no war slot and no battles target", () => {
    expect(has(nav, "NAV.filter((n) => !n.war)")).toBe(true);
    expect(has(nav, "nav-battles")).toBe(false);
    expect(has(nav, "battlesSlotVisible")).toBe(false);
  });
});

describe("the floating Battles button (AppShell)", () => {
  const shell = read("../shell/AppShell.tsx");

  test("it stands with its testid, opens the battles window, and is not stood down on the world tab", () => {
    expect(has(shell, 'data-testid="battles-fab"')).toBe(true);
    expect(has(shell, 'openWindow("battles")')).toBe(true);
    expect(has(shell, "data-live={battlesGoing ? \"yes\" : \"no\"}")).toBe(true);
  });

  test("its skin derives from the shared battle-going truth", () => {
    expect(has(shell, "battleGoing(state, tut.battleOpen)")).toBe(true);
    expect(has(shell, "liveFights(state)")).toBe(true);
  });

  test("the comms button flashes on the incoming predicate and acks by looking", () => {
    expect(has(shell, "commsIncoming({")).toBe(true);
    expect(has(shell, 'data-incoming={incoming.any ? "yes" : "no"}')).toBe(true);
    expect(has(shell, "ackReinforceCalls(latestCallAt)")).toBe(true);
  });
});

describe("the Battles window + the entry door", () => {
  const host = read("WindowHost.tsx");
  const body = read("BattlesWindowBody.tsx");
  const play = read("../../routes/play.tsx");
  const tab = read("../BattlesTab.tsx");

  test("the host renders the battles body and the door ctx carries the join", () => {
    expect(has(host, 'case "battles":')).toBe(true);
    expect(has(host, "<BattlesWindowBody windowId={win.id} ctx={ctx} />")).toBe(true);
    expect(has(host, "onEnterBattle?: (battleId: string) => void;")).toBe(true);
    expect(has(play, "onEnterBattle: (battleId) => { requestBattleEntry(battleId); switchTab(\"battles\"); }")).toBe(true);
  });

  test("the body lists by the shared derivation and joins through the door", () => {
    expect(has(body, "battlesWindowRows(ctx.state, ctx.now)")).toBe(true);
    expect(has(body, "ctx?.onEnterBattle?.(battleId)")).toBe(true);
    expect(has(body, 'data-testid="battles-window-guided"')).toBe(true);
    expect(has(body, 'data-testid="battles-window-offer"')).toBe(true);
    expect(has(body, 'data-testid="battles-window-empty"')).toBe(true);
  });

  test("the Battles tab consumes the entry into scene + fullscreen", () => {
    expect(has(tab, "useSyncExternalStore(subscribeBattleEntry, battleEntrySnapshot, battleEntryServerSnapshot)")).toBe(true);
    expect(has(tab, "setSceneFullscreen({ scene: sceneFromBattle(target), battle: target })")).toBe(true);
    expect(has(tab, "clearBattleEntry(entry.battleId, entry.seq)")).toBe(true);
  });
});

describe("the ground's Battles door", () => {
  const ground = read("../GroundView.tsx");

  test("it stands as hot-switch chrome and opens the window", () => {
    expect(has(ground, 'data-testid="ground-battles-open"')).toBe(true);
    expect(has(ground, 'onClick={() => { sound.click(); openWindow("battles"); }}')).toBe(true);
    expect(has(ground, "battlesLive?: number;")).toBe(true);
  });

  test("every ground host passes its state's live count", () => {
    for (const host of ["HomeGroundPage", "BeachheadView", "RockGroundPage", "SiteGroundPage", "SubColonySectionPage"]) {
      const src = read(`../${host}.tsx`);
      expect(has(src, "battlesLive={liveFights(state)}")).toBe(true);
    }
  });
});

describe("the battle board's Battles rail tab", () => {
  const rail = read("../BattleScene/BattleSideRail.tsx");

  test("the tab toggles the unpinned battles window", () => {
    expect(has(rail, 'testid="rail-tab-battles"')).toBe(true);
    expect(has(rail, 'if (isWindowOpen("battles")) minimizeWindowByKind("battles");')).toBe(true);
    expect(has(rail, 'else openWindow("battles");')).toBe(true);
  });
});
