// ops-board-wiring.test.ts — source pins for the OPERATIONS BOARD
// (owner, Nov 13 2026 22:31 + 22:41) and the multi-party raid desk.
// The behaviour is proven by flow-check/ops-board-drive.mjs; these
// pins guard the wiring against silent unwiring (the
// battles-window-wiring precedent): the board must stay the War
// Room's front, its doors must stay the standing doors (battle-entry,
// crossing-return, the CrossingStack), and the desk must keep
// holding every party.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const warRoom = read("BattleScene/WarRoom.tsx");
const board = read("BattleScene/OperationsBoard.tsx");
const arena = read("ArenaPanel.tsx");
const play = read("../routes/play.tsx");
const world = read("WorldMapView.tsx");
const en = read("../game/i18n/langs/en.ts");

describe("Operations board — the War Room's front", () => {
  test("the room takes an ops bundle and opens on the board when it stands", () => {
    expect(warRoom.includes("ops?: {")).toBe(true);
    expect(warRoom.includes('useState<Tab>(ops ? "Operations" : "Deploy")')).toBe(true);
    expect(warRoom.includes('(t !== "Operations" || ops)')).toBe(true);
    expect(warRoom.includes("<OperationsBoard")).toBe(true);
    expect(warRoom.includes("state={ops.state}")).toBe(true);
  });

  test("the board reads the one derivation and renders YOU, the count, and the sections", () => {
    expect(board.includes("opsBoard(state, Date.now())")).toBe(true);
    expect(board.includes('data-testid="warroom-ops-you"')).toBe(true);
    expect(board.includes('data-testid="warroom-ops-home"')).toBe(true);
    expect(board.includes('data-testid="warroom-ops-count"')).toBe(true);
    expect(board.includes('data-testid="warroom-ops-crossings"')).toBe(true);
    expect(board.includes('data-testid="warroom-ops-fights"')).toBe(true);
    expect(board.includes('data-testid="warroom-ops-battles"')).toBe(true);
  });

  test("crossings ride the transit line's own stack — tap is the manifest, never a second reader", () => {
    expect(board.includes("<CrossingStack")).toBe(true);
    expect(board.includes('idPrefix="opsboard"')).toBe(true);
  });

  test("boots abroad walk the crossing-return door; battles walk the host's battle door", () => {
    expect(board.includes('requestCrossingReturn({ kind: "raid", raidId: f.raidId })')).toBe(true);
    expect(board.includes("onEnterBattle?.(r.id)")).toBe(true);
  });

  test("the Arena hands the board its doors, and play walks battle-entry like the Battles window", () => {
    expect(arena.includes("onEnterBattle?: (battleId: string) => void;")).toBe(true);
    expect(arena.includes("ops={{")).toBe(true);
    expect(play.includes('onEnterBattle={(battleId) => { requestBattleEntry(battleId); switchTab("battles"); }}')).toBe(true);
  });

  test("the board's strings are in the English catalogue", () => {
    for (const k of ["opsboard.youHome", "opsboard.youCrossing", "opsboard.count", "opsboard.none", "opsboard.crossingsHead", "opsboard.bootsHead", "opsboard.battlesHead", "opsboard.homeDoor"]) {
      expect(en.includes(`"${k}"`)).toBe(true);
    }
  });
});

describe("Multi-party raid desk — the panel holds every party", () => {
  test("the desk keeps a managed-party pick, and a crossing-return selects the raid it names", () => {
    expect(world.includes("const [deskRaidId, setDeskRaidId] = useState<string | null>(null);")).toBe(true);
    expect(world.includes("if (req.raidId) setDeskRaidId(req.raidId);")).toBe(true);
    expect(world.includes("onSelectParty={(id) => setDeskRaidId(id)}")).toBe(true);
  });

  test("the managed resolution prefers the newest forming party over the oldest live one", () => {
    expect(world.includes('[...deskParties].reverse().find((r) => r.status === "preparing")')).toBe(true);
    expect(world.includes("parties={deskParties}")).toBe(true);
  });

  test("a party that appears while the desk stands takes the panel (the just-fielded party is the worked party)", () => {
    expect(world.includes('if (!prev.has(r.id) && r.status === "preparing") { setDeskRaidId(r.id); break; }')).toBe(true);
  });

  test("the panel renders the party strip: a chip per party and the form-another door", () => {
    expect(world.includes('data-testid="raid-party-strip"')).toBe(true);
    expect(world.includes("data-testid={`raid-party-chip-${p.id}`}")).toBe(true);
    expect(world.includes('data-testid="raid-form-another"')).toBe(true);
  });

  test("the desk strings are in the English catalogue", () => {
    for (const k of ["raid.parties", "raid.formAnother", "raid.partyNoTarget", "raid.stForming", "raid.stFlying", "raid.stFighting"]) {
      expect(en.includes(`"${k}"`)).toBe(true);
    }
  });
});
