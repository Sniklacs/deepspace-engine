// CHAT SYNC ROBUSTNESS — REGRESSION GATE (Nov 23 2026).
//
// Run:  env -u DATABASE_URL bun run chat-tests/chat-sync-verify.ts
//
// THE INCIDENT THIS LOCKS SHUT. The owner's World channel sat on "The channel
// did not load." while the channel's data was perfectly healthy: `chatSync`
// ends by resolving the player's Covenant from their own saves, and the
// resolver walked those saves unguarded — one scarred record (an alliance
// with no member list, a null game entry, a half-migrated blob) threw a
// TypeError that rejected EVERY sync for that account, forever. worldFeed,
// which never resolves a covenant, kept working — the contrast is the
// fingerprint, and it is asserted here as the control.
//
// THE RULE THE GATE ENFORCES: resolving who a player is (their covenant,
// their colony name) may degrade — to "no Covenant", to a fallback name —
// but it may NEVER refuse the feed. Every shape below is a saves blob a
// real account could plausibly carry after months of builds and migrations.
//
// Everything is called against the REAL functions the handlers call, on the
// filesystem store, in a scratch data dir — the chat-verify.ts pattern.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";

const scratch = mkdtempSync(path.join(tmpdir(), "chat-sync-"));
process.chdir(scratch);

const SITE = path.join(import.meta.dir, "..", "site");
const store = await import(`${SITE}/src/game/store.ts`);
const S = await import(`${SITE}/src/game/chat/chat-server.ts`);
const T = await import(`${SITE}/src/game/chat/chat-types.ts`);

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name} ${extra}`);
  }
}

// The channel itself: two old lines, exactly the owner's shape.
await store.appendChatMessage({
  id: "old-1", channel: T.WORLD_CHANNEL, accountId: "prime", colonyName: "Prime Colony",
  lang: "en", body: "Yep I really think about it", createdAt: new Date("2026-11-13T22:28:00").getTime(),
});

const sessions: Record<string, { accountId: string; createdAt: number }> = {};
async function seed(accountId: string, saves: unknown) {
  sessions[`tok-${accountId}`] = { accountId, createdAt: Date.now() };
  await store.saveAccountSaves(accountId, saves as never);
}
const G = (extra: Record<string, unknown>) => ({
  gameId: "g1", playerName: "Prime Colony", race: "watchers", createdAt: 1, ...extra,
});
const wrap = (games: Record<string, unknown>, activeGameId = "g1") => ({ version: 2, activeGameId, games });

const scarred: Array<[string, unknown]> = [
  ["an alliance record with no member list", wrap({ g1: G({ alliances: { a1: { id: "a1", name: "Band" } } }) })],
  ["a null alliance record", wrap({ g1: G({ alliances: { a1: null } }) })],
  ["a null member list", wrap({ g1: G({ alliances: { a1: { id: "a1", name: "Band", members: null } } }) })],
  ["a null member entry", wrap({ g1: G({ alliances: { a1: { id: "a1", name: "Band", members: [null] } } }) })],
  ["a null game entry", wrap({ g1: null })],
  ["alliances stored as a string", wrap({ g1: G({ alliances: "leftover" }) })],
  ["the ACTIVE game entry is null", wrap({ g1: { gameId: "g1", playerName: "Main", race: "watchers", createdAt: 1 }, g2: null }, "g2")],
  ["a bad alliance in a second game, unclaimed by the first", wrap({
    g1: { gameId: "g1", playerName: "One", race: "watchers", createdAt: 1, alliances: { a1: { id: "a1", name: "Theirs", members: [{ colonyId: "someone-else" }] } } },
    g2: { gameId: "g2", playerName: "Two", race: "grays", createdAt: 2, alliances: { a9: { id: "a9", name: "Old Band" } } },
  })],
];
for (const [i, [name, saves]] of scarred.entries()) {
  const accountId = `scar${i}`;
  await seed(accountId, saves);
}
await store.saveSessions(sessions as never);

for (const [i, [name]] of scarred.entries()) {
  const token = `tok-scar${i}`;
  let sync: Awaited<ReturnType<typeof S.chatSync>> | null = null;
  let threw = "";
  try {
    sync = await S.chatSync({ token });
  } catch (e) {
    threw = e instanceof Error ? e.message : String(e);
  }
  check(`chatSync ANSWERS with ${name}`, !!sync && sync.ok === true && !threw, threw);
  check(`…and the feed is in the answer (${name})`, (sync?.messages?.length ?? 0) === 1 && sync?.messages?.[0]?.body === "Yep I really think about it");
  let lists: Awaited<ReturnType<typeof S.chatLists>> | null = null;
  try {
    lists = await S.chatLists({ token });
  } catch {
    lists = null;
  }
  check(`chatLists answers too (${name})`, !!lists && lists.ok === true);
}

// The control: the covenant feature still WORKS for a healthy save — the
// hardening degrades scarred records, it does not neuter the lookup.
await seed("healthy", wrap({ g1: G({ alliances: { a1: { id: "a1", name: "Band", members: [{ colonyId: "g1" }] } } }) }));
await store.saveSessions({ ...sessions, "tok-healthy": { accountId: "healthy", createdAt: Date.now() } } as never);
const healthy = await S.chatSync({ token: "tok-healthy" });
check("a healthy alliance still resolves as the Covenant", healthy.ok && healthy.covenant?.name === "Band" && healthy.covenant?.channel === T.covenantChannel("a1"));

// Sending from a scarred save: the name resolution on the send path walks
// the same blobs (colonyNameIn) and must not throw either.
let sent: Awaited<ReturnType<typeof S.sendWorldMessage>> | null = null;
try {
  sent = await S.sendWorldMessage({ token: "tok-scar0", body: "speaking from a scarred save", lang: "en" });
} catch {
  sent = null;
}
check("sendWorldMessage answers from a scarred save", !!sent && typeof sent.ok === "boolean");

// The fingerprint control: worldFeed never touches the resolver.
const feed = await S.worldFeed({ token: "tok-scar0" });
check("worldFeed (the control) answers for the same account", feed.ok === true && (feed.messages?.length ?? 0) >= 1);

console.log(`\n${pass}/${pass + fail} checks passed${fail ? ` — ${fail} FAILED` : ""}`);
process.exit(fail ? 1 : 0);
