// DIAGNOSTIC 2 — the remaining shapes: bad alliance reached only when the
// healthy one does NOT claim the account first, and the send path's name
// resolution against a null game entry.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";

const scratch = mkdtempSync(path.join(tmpdir(), "chat-repro2-"));
process.chdir(scratch);

const SITE = "/home/hatch/workspace/chat-channel-wt/site";
const store = await import(`${SITE}/src/game/store.ts`);
const S = await import(`${SITE}/src/game/chat/chat-server.ts`);

async function seed(accountId: string, saves: unknown) {
  await store.saveSessions({ [`tok-${accountId}`]: { accountId, createdAt: Date.now() } } as never);
  await store.saveAccountSaves(accountId, saves as never);
}
const wrap = (games: Record<string, unknown>) => ({ version: 2, activeGameId: "g1", games });

// H2: healthy alliance in g1 but the account is NOT its member; bad alliance in g2.
await seed("h2", wrap({
  g1: { gameId: "g1", playerName: "One", race: "watchers", createdAt: 1, alliances: { a1: { id: "a1", name: "Theirs", members: [{ colonyId: "someone-else" }] } } },
  g2: { gameId: "g2", playerName: "Two", race: "grays", createdAt: 2, alliances: { a9: { id: "a9", name: "Old Band" } } },
}));
try {
  const r = await S.chatSync({ token: "tok-h2" });
  console.log(`H2 (bad alliance in 2nd game, not claimed by 1st): ok=${r.ok} covenant=${r.covenant?.name ?? "null"}`);
} catch (e) {
  console.log(`H2 (bad alliance in 2nd game, not claimed by 1st): THREW ${e instanceof Error ? e.message : e}`);
}

// SEND path with a null game entry in the saves (colonyNameIn fallback scan).
await seed("nullgame", wrap({
  g1: { gameId: "g1", playerName: "Main", race: "watchers", createdAt: 1 },
  g2: null,
}));
try {
  const r = await S.sendWorldMessage({ token: "tok-nullgame", body: "hello from a scarred save", lang: "en" });
  console.log(`SEND with a null game entry: ok=${r.ok} error=${r.error ?? "-"}`);
} catch (e) {
  console.log(`SEND with a null game entry: THREW ${e instanceof Error ? e.message : e}`);
}
// …and with activeGameId pointing at the null entry (colonyNameIn + covenantFor both walk it).
await seed("nullactive", { version: 2, activeGameId: "g2", games: { g1: { gameId: "g1", playerName: "Main", race: "watchers", createdAt: 1 }, g2: null } });
try {
  const r = await S.chatSync({ token: "tok-nullactive" });
  console.log(`SYNC with active game null: ok=${r.ok}`);
} catch (e) {
  console.log(`SYNC with active game null: THREW ${e instanceof Error ? e.message : e}`);
}
console.log(`scratch: ${scratch}`);
