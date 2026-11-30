// commands-builder-mounts.test.ts — THE BUILDER'S TWO DOORS (owner
// 2026-11-11, the Dialect Law): the "Your Commands" builder is ONE
// shared component standing on BOTH pages the owner named — the
// Formations page and the War Room page — plus the tutorial's guided
// battle panel. Source pins in the warroom-laws style; the component's
// behavior is proven by command-book.test.ts and the flow drive.
// Run: bun test site/src/components/commands-builder-mounts.test.ts

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const formations = read("./FormationsTab.tsx");
const commandOverview = read("./CommandOverview.tsx");
const warRoom = read("./BattleScene/WarRoom.tsx");
const arena = read("./ArenaPanel.tsx");
const guided = read("./tutorial/GuidedBattle.tsx");
const windowHost = read("./windows/WindowHost.tsx");
const voiceConsole = read("./BattleScene/VoiceConsole.tsx");

describe("the builder stands on both named pages", () => {
  test("Formations mounts it, wired to the real rename door", () => {
    expect(formations.includes('data-testid="formations-your-commands"')).toBe(true);
    expect(formations.includes("<YourCommandsPanel")).toBe(true);
    expect(formations.includes("renameSquadFn")).toBe(true);
  });

  test("the War Room's Commands tab mounts it, rename threaded from ArenaPanel", () => {
    expect(warRoom.includes('data-testid="warroom-commands"')).toBe(true);
    expect(warRoom.includes("<YourCommandsPanel")).toBe(true);
    expect(arena.includes("onRenameSquad")).toBe(true);
  });

  test("the Command Center mounts it too (owner, Nov 30 2026 — Command Center or Formations)", () => {
    expect(commandOverview.includes('data-testid="command-center-your-commands"')).toBe(true);
    expect(commandOverview.includes("<YourCommandsPanel")).toBe(true);
    expect(commandOverview.includes("sanitizeSquadBook(state.squads)")).toBe(true);
  });

  test("the tutorial gate mounts the same panel in the guided battle", () => {
    expect(guided.includes('data-testid="tutorial-config-panel"')).toBe(true);
    expect(guided.includes("<YourCommandsPanel")).toBe(true);
    expect(guided.includes("onConfigured={markVoiceConfigured}")).toBe(true);
  });
});

describe("the Commands window has its doors", () => {
  test("WindowHost renders the commands kind, with or without shell ctx", () => {
    expect(windowHost.includes("CommandsWindowBody")).toBe(true);
    expect(windowHost.includes('"commands"')).toBe(true);
  });

  test("the battle comms surface carries the Commands button", () => {
    expect(voiceConsole.includes('data-testid="voice-commands-list"')).toBe(true);
    expect(voiceConsole.includes('openWindow("commands")')).toBe(true);
  });
});
