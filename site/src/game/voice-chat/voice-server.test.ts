// voice-server.test.ts — VOICE COMMS server rules against the real
// filesystem store (the headless battery's backend): room resolution
// from the caller's own saves, membership as the gate, the heartbeat
// roster, leave, and the signaling mailbox.
//
// Two accounts in one alliance, one stranger outside it. The stranger
// must get exactly what a nonexistent room gives: nothing.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { promises as fs } from "node:fs";
import path from "node:path";
import { signup } from "../auth";
import { loadChatFile, saveAccountSaves, type AccountSaves } from "../store";
import type { GameState } from "../types";
import { applySyncAlliance, createAlliance } from "../war/alliances";
import { voiceLeave, voiceRooms, voiceSignal, voiceSync } from "./voice-server";
import { voiceRoomKey } from "./voice-room";

const RUN = Math.random().toString(36).slice(2, 8);
const A = `voicea${RUN}`;
const B = `voiceb${RUN}`;
const C = `voicec${RUN}`;
const PW = "Correct horse battery 42!"; // the signup door's policy: 12+, capital, number, special

const DATA_DIR = path.join(process.cwd(), "data");
const CHAT_PATH = path.join(DATA_DIR, "chat.json");

let tokenA = "";
let tokenB = "";
let tokenC = "";
let roomKey = "";

function gameWith(gameId: string, name: string): GameState {
  return {
    gameId,
    playerName: name,
    seasonId: "s1",
    resources: { supplies: 5000 },
    leaders: [],
    techsResearched: [],
    lastTick: Date.now(),
    log: [],
    battles: [],
    deployedDomains: {},
    studies: [],
    expeditions: [],
    researchJobs: [],
  } as unknown as GameState;
}

/**
 * The two colonies' saves, built the way production builds them: the
 * alliance is FOUNDED on A's save, B is added to its roster there,
 * and B's own save receives the alliance MIRROR (applySyncAlliance —
 * the same function the sync-alliance fx applies when it lands on a
 * member's account). A member's room rights ride on that mirror; a
 * roster entry on somebody else's save alone grants nothing.
 */
function savesPair(): { a: AccountSaves; b: AccountSaves } {
  const gA = gameWith(`col-a-${RUN}`, "Ay Colony");
  const r = createAlliance(gA, { id: `col-a-${RUN}`, name: "Ay Colony" }, 5, { name: `Band ${RUN}` }, Date.now());
  if (!r.ok) throw new Error(`alliance fixture failed: ${r.error}`);
  r.value.members.push({
    colonyId: `col-b-${RUN}`,
    colonyName: "Bee Colony",
    role: "member",
    joinedAt: Date.now(),
  });
  const gB = gameWith(`col-b-${RUN}`, "Bee Colony");
  if (!applySyncAlliance(gB, r.value)) throw new Error("mirror fixture failed");
  return { a: savesFor(gA), b: savesFor(gB) };
}

/**
 * One colony's saves envelope. The games record is BUILT, not written
 * as an inline computed-key literal: this tsconfig's inference widens
 * a computed property name's type, and both the key and activeGameId
 * inherit the widening (three guard errors taught this — the record
 * is assembled the way the store's own writers assemble it).
 */
function savesFor(game: GameState): AccountSaves {
  // GameState.gameId is OPTIONAL in the type (legacy saves predate
  // it) — but a fixture colony always carries one; gameWith stamps
  // it. Read it once, honestly narrowed, and key the record by it.
  const id = game.gameId;
  if (!id) throw new Error("fixture game carries no id");
  const games: Record<string, GameState> = {};
  games[id] = game;
  return { version: 2, activeGameId: id, games };
}

let chatBackup: string | null = null;

beforeAll(async () => {
  try {
    chatBackup = await fs.readFile(CHAT_PATH, "utf8");
  } catch {
    chatBackup = null;
  }
  const sa = await signup(A, PW);
  const sb = await signup(B, PW);
  const sc = await signup(C, PW);
  if (!sa.ok || !sb.ok || !sc.ok || !sa.token || !sb.token || !sc.token ||
      !sa.accountId || !sb.accountId || !sc.accountId) {
    throw new Error("signup fixture failed");
  }
  tokenA = sa.token;
  tokenB = sb.token;
  tokenC = sc.token;
  const pair = savesPair();
  await saveAccountSaves(sa.accountId, pair.a);
  await saveAccountSaves(sb.accountId, pair.b);
  await saveAccountSaves(sc.accountId, savesFor(gameWith(`col-c-${RUN}`, "Cee Colony")));
  const rooms = await voiceRooms({ token: tokenA });
  const allianceRoom = (rooms.rooms ?? []).find((r) => r.kind === "alliance");
  if (!allianceRoom) throw new Error("alliance room fixture missing");
  roomKey = voiceRoomKey(allianceRoom);
});

afterAll(async () => {
  // The voice rows this run wrote leave with it — the shared chat.json
  // goes back to exactly what it was.
  void loadChatFile;
  if (chatBackup === null) {
    await fs.rm(CHAT_PATH, { force: true });
  } else {
    await fs.writeFile(CHAT_PATH, chatBackup);
  }
});

describe("voice rooms resolve from the caller's own saves", () => {
  test("the founder sees the alliance room; the roster member sees it too", async () => {
    const ra = await voiceRooms({ token: tokenA });
    expect(ra.ok).toBe(true);
    expect((ra.rooms ?? []).some((r) => r.kind === "alliance")).toBe(true);
    const rb = await voiceRooms({ token: tokenB });
    expect((rb.rooms ?? []).some((r) => voiceRoomKey(r) === roomKey)).toBe(true);
  });

  test("the stranger sees no rooms at all", async () => {
    const rc = await voiceRooms({ token: tokenC });
    expect(rc.ok).toBe(true);
    expect(rc.rooms ?? []).toHaveLength(0);
  });

  test("a bad token is signed out, not served", async () => {
    const r = await voiceRooms({ token: "not-a-token" });
    expect(r.ok).toBe(false);
    expect(r.signedOut).toBe(true);
  });
});

describe("the heartbeat roster", () => {
  test("two members sync in and see each other, proof reads riding", async () => {
    const sa = await voiceSync({ token: tokenA, roomKey, open: true, trackLive: true });
    expect(sa.ok).toBe(true);
    expect((sa.members ?? []).map((m) => m.colonyName)).toContain("Ay Colony");
    const sb = await voiceSync({ token: tokenB, roomKey, open: false, trackLive: true });
    expect(sb.ok).toBe(true);
    const members = sb.members ?? [];
    expect(members).toHaveLength(2);
    expect(members.find((m) => m.colonyName === "Ay Colony")?.open).toBe(true);
    expect(members.find((m) => m.colonyName === "Bee Colony")?.open).toBe(false);
  });

  test("the stranger's sync is refused like a room that does not exist", async () => {
    const sc = await voiceSync({ token: tokenC, roomKey, open: true, trackLive: true });
    expect(sc.ok).toBe(false);
    expect(sc.members).toBeUndefined();
  });

  test("leave removes the heartbeat at once", async () => {
    await voiceLeave({ token: tokenB, roomKey });
    const sa = await voiceSync({ token: tokenA, roomKey, open: true, trackLive: true });
    expect((sa.members ?? []).map((m) => m.colonyName)).not.toContain("Bee Colony");
  });
});

describe("the signaling mailbox", () => {
  test("an offer lands in the addressee's next sync, once", async () => {
    await voiceSync({ token: tokenB, roomKey, open: true, trackLive: true });
    const sent = await voiceSignal({
      token: tokenA,
      roomKey,
      toAccount: (await voiceRooms({ token: tokenB })).me!,
      kind: "offer",
      payload: JSON.stringify({ type: "offer", sdp: "v=0 fixture" }),
    });
    expect(sent.ok).toBe(true);
    const first = await voiceSync({ token: tokenB, roomKey, open: true, trackLive: true });
    expect((first.signals ?? []).length).toBe(1);
    expect(first.signals![0].kind).toBe("offer");
    const second = await voiceSync({ token: tokenB, roomKey, open: true, trackLive: true });
    expect(second.signals ?? []).toHaveLength(0);
  });

  test("a signal to a member who is not in the room is refused", async () => {
    await voiceLeave({ token: tokenB, roomKey });
    const sent = await voiceSignal({
      token: tokenA,
      roomKey,
      toAccount: (await voiceRooms({ token: tokenB })).me!,
      kind: "ice",
      payload: "{}",
    });
    expect(sent.ok).toBe(false);
  });

  test("the stranger cannot signal into the room", async () => {
    const sent = await voiceSignal({
      token: tokenC,
      roomKey,
      toAccount: (await voiceRooms({ token: tokenA })).me!,
      kind: "offer",
      payload: "{}",
    });
    expect(sent.ok).toBe(false);
  });

  test("an oversized payload is refused", async () => {
    await voiceSync({ token: tokenB, roomKey, open: true, trackLive: true });
    const sent = await voiceSignal({
      token: tokenA,
      roomKey,
      toAccount: (await voiceRooms({ token: tokenB })).me!,
      kind: "offer",
      payload: "x".repeat(70_000),
    });
    expect(sent.ok).toBe(false);
  });
});
