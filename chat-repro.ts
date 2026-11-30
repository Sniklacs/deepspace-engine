// DIAGNOSTIC — chatSync throw hunt (Nov 23 2026, owner: World channel dead).
// Calls the REAL chat-server functions against the fs store, one account per
// saves shape. Run: env -u DATABASE_URL bun run chat-repro.ts  (from anywhere;
// the script chdirs to a scratch dir BEFORE importing site modules, because
// the store resolves process.cwd()/data at import time.)
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";

const scratch = mkdtempSync(path.join(tmpdir(), "chat-repro-"));
process.chdir(scratch);

const SITE = "/home/hatch/workspace/chat-channel-wt/site";
const store = await import(`${SITE}/src/game/store.ts`);
const S = await import(`${SITE}/src/game/chat/chat-server.ts`);
const T = await import(`${SITE}/src/game/chat/chat-types.ts`);

const NOV13 = new Date("2026-11-13T22:28:00").getTime();

// The owner's channel shape: a couple of old lines, nothing since.
await store.appendChatMessage({
  id: "old-1", channel: T.WORLD_CHANNEL, accountId: "prime", colonyName: "Prime Colony",
  lang: "en", body: "Yep I really think about it", createdAt: NOV13,
});
await store.appendChatMessage({
  id: "old-2", channel: T.WORLD_CHANNEL, accountId: "prime", colonyName: "Prime Colony",
  lang: "en", body: "For the love of God help me", createdAt: NOV13 + 67 * 60_000,
});

interface Shape { name: string; games: Record<string, unknown>; }
const G = (extra: Record<string, unknown>) => ({ gameId: "g1", playerName: "Prime Colony", race: "watchers", createdAt: 1, ...extra });
const shapes: Shape[] = [
  { name: "A baseline — no alliances key", games: { g1: G({}) } },
  { name: "B healthy alliance, self is a member", games: { g1: G({ alliances: { a1: { id: "a1", name: "Band", members: [{ colonyId: "g1" }] } } }) } },
  { name: "C alliance record WITHOUT members", games: { g1: G({ alliances: { a1: { id: "a1", name: "Band" } } }) } },
  { name: "D alliance record is null", games: { g1: G({ alliances: { a1: null } }) } },
  { name: "E alliance members is null", games: { g1: G({ alliances: { a1: { id: "a1", name: "Band", members: null } } }) } },
  { name: "F a member entry is null", games: { g1: G({ alliances: { a1: { id: "a1", name: "Band", members: [null] } } }) } },
  { name: "G alliances stored as an ARRAY", games: { g1: G({ alliances: [{ id: "a1", name: "Band", members: [{ colonyId: "g1" }] }] }) } },
  {
    name: "H second game carries the bad alliance (active game healthy)",
    games: {
      g1: G({ alliances: { a1: { id: "a1", name: "Band", members: [{ colonyId: "g1" }] } } }),
      g2: { gameId: "g2", playerName: "Second", race: "grays", createdAt: 2, alliances: { a9: { id: "a9", name: "Old Band" } } },
    },
  },
  { name: "I a game entry is null", games: { g1: null as unknown as object } },
  { name: "J alliances is a string", games: { g1: G({ alliances: "leftover" }) } },
];

const sessions: Record<string, { accountId: string; createdAt: number }> = {};
for (let i = 0; i < shapes.length; i++) {
  const accountId = `shape${i}`;
  sessions[`tok${i}`] = { accountId, createdAt: Date.now() };
  await store.saveAccountSaves(accountId, {
    version: 2, activeGameId: "g1", games: shapes[i].games,
  } as never);
}
await store.saveSessions(sessions as never);

for (let i = 0; i < shapes.length; i++) {
  const token = `tok${i}`;
  let syncLine: string;
  try {
    const res = await S.chatSync({ token });
    syncLine = `ok=${res.ok} signedOut=${!!res.signedOut} msgs=${res.messages?.length ?? "-"} covenant=${res.covenant ? res.covenant.name : "null"}`;
  } catch (e) {
    syncLine = `THREW: ${e instanceof Error ? `${e.constructor.name}: ${e.message}` : String(e)}`;
  }
  let feedLine: string;
  try {
    const res = await S.worldFeed({ token });
    feedLine = `ok=${res.ok} msgs=${res.messages?.length ?? "-"}`;
  } catch (e) {
    feedLine = `THREW: ${e instanceof Error ? `${e.constructor.name}: ${e.message}` : String(e)}`;
  }
  console.log(`${shapes[i].name}\n  chatSync:  ${syncLine}\n  worldFeed: ${feedLine}`);
}
console.log(`\nscratch data dir: ${scratch}`);
