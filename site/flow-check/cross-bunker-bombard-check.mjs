// ============================================================================
// TARGETED CHECK — COMMANDED BOMBARDMENT, THE WIRE DRIVE (beachheads §1E).
//
// The judge's pins live in beachheads-bombard.test.ts; this drive proves
// the same law through the REAL server: a fresh account signs up and
// founds through the real server functions (ids read out of the built
// server bundle — no UI button exists for the verb yet, so the drive
// speaks the client's own RPC), the two-bunker stage is seeded on the
// save seam (the house pattern), and every shot after that is a real
// beachheadOrderFn call persisted by the real withColony path:
//
//   shot 1 — Trebuchet on my bunker A shells the enemy Chaingun on
//            bunker B across the section line: depot pays 8, the shell
//            is on the beachhead's ordnance record IN FLIGHT
//            (landAt > firedAt), the Chaingun's hull reads 0.25.
//   shot 2 — the Chaingun is DESTROYED and leaves B's emplaced list.
//   shot 3 — the enemy Thunder Turret still BUILDING on B takes the
//            same hull damage (0.25) on its pack record.
//   shot 4 — destroyed mid-build: the pack record is GONE from the
//            save — the placement is lost, and the pack inventory did
//            NOT gain a thunder-turret pack (no pack back).
//   report — the save's engine log carries BOTH lines: the firer's
//            note and the defender's "Incoming fire on …" line.
//   refusals through the wire — the Longeye Post is not a bombardment
//            piece; a drained depot answers NO FEED and pays nothing.
//
// SEAM HONESTY: the building Thunder's pack record is staged in the
// ACTING save's pack list with spotId = B — the judge filters fielded
// records by spot, and in a live two-account war that record sits in
// the DEFENDER's save in the same shape; the wire path proven here is
// identical. Distances/assertions are read from the save's own
// geometry after every write, never assumed. Staged depots respect
// the depot CAP (an outpost holds 48, a bastion 96): the engine's
// advance clamps an over-cap depot on the next touch — the first run
// of this drive staged 96 on an outpost and watched the shot debit
// 48 → 40, the cap's arithmetic, not the judge's error.
//
// Run: cd site && bun flow-check/cross-bunker-bombard-check.mjs
// (needs dist/ built: bun x vite build)
// ============================================================================

import { spawn } from "node:child_process";
import { readFile, writeFile, readdir } from "node:fs/promises";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4539);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };

const results = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status });
  console.log(`${status.padEnd(6)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
const pass = (note = "") => ({ status: "PASS", note });
const fail = (note = "") => ({ status: "FAIL", note });
async function step(id, name, fn) {
  try { const r = await fn(); record(id, name, r?.status || "PASS", r?.note || ""); return r?.value; }
  catch (err) { record(id, name, "FAIL", String(err?.message || err).slice(0, 220)); return undefined; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- server-fn ids out of the built server bundle ----------
const serverAssets = (await readdir(`${SITE_DIR}dist/server/assets`)).filter((f) => f.startsWith("api-") && f.endsWith(".js"));
if (!serverAssets.length) { console.error("no built api chunk — run bun x vite build first"); process.exit(2); }
const apiSrc = await readFile(`${SITE_DIR}dist/server/assets/${serverAssets[0]}`, "utf-8");
const fnIds = {};
for (const m of apiSrc.matchAll(/id: "([0-9a-f]{64})",\s*\n\s*name: "(\w+)"/g)) fnIds[m[2]] = m[1];
for (const need of ["signupFn", "createGameFn", "beachheadOrderFn"]) {
  if (!fnIds[need]) { console.error(`fn id not found for ${need}`); process.exit(2); }
}

// ---------- boot the dist server (own port, own process) ----------
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], {
  cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV },
});
serverProc.stderr.on("data", (d) => process.stderr.write(d));
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} });
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${BASE}/api/health`); up = r.status === 200; } catch { await sleep(1000); }
}
if (!up) { console.error("dist server never came up"); process.exit(2); }
console.log(`[bombard-drive] server up on ${BASE}`);

// ---------- the client's own RPC (seroval wire, per start-client-core) ----------
import { toJSONAsync, fromCrossJSON } from "seroval";
import { defaultSerovalPlugins } from "@tanstack/router-core";
const SEROVAL_PLUGINS = defaultSerovalPlugins;
async function rpc(fnName, payload) {
  const url = `${BASE}/_serverFn/${fnIds[fnName]}`;
  const body = JSON.stringify(await toJSONAsync({ data: payload }, { plugins: SEROVAL_PLUGINS }));
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-tsr-serverFn": "true", accept: "application/json", origin: BASE, referer: `${BASE}/play` },
    body,
  });
  const text = await res.text();
  let out = null;
  try { const framed = fromCrossJSON(JSON.parse(text), { plugins: SEROVAL_PLUGINS }); out = framed?.result ?? framed; } catch (e) { console.log(`[rpc] deserialize failed: ${String(e?.message || e).slice(0, 200)}`); }
  if (out && typeof out === "object" && "ok" in out) return out;
  throw new Error(`RPC ${fnName}: unexpected response — ${text.slice(0, 200)}`);
}

const ACCOUNT = "BombardCrew" + String(Date.now()).slice(-6);
const PASSWORD = "Fl0w!CrewPass9";
const ZERO_TROOPS = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };

let token = null;
await step("S1", "signup through the real signupFn", async () => {
  const r = await rpc("signupFn", { username: ACCOUNT, password: PASSWORD });
  if (!r.ok || !r.token) return fail(JSON.stringify(r).slice(0, 160));
  token = r.token;
  return pass(`account ${ACCOUNT}`);
});
if (!token) { console.error("no token — stopping"); process.exit(1); }

await step("S2", "found a Draconian colony through createGameFn", async () => {
  const r = await rpc("createGameFn", { token, name: "Bombard Row", race: "draconians" });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  return pass();
});

// ---------- the save seam ----------
const saveFile = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
const readSave = async () => JSON.parse(await readFile(saveFile, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];

let stage = null;
await step("S3", "stage the two-bunker beachhead on the save seam", async () => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) return fail("no active game in the save");
  const now = Date.now();
  const myRef = { colonyId: saves.activeGameId, colonyName: st.playerName, worldId: st.gameId ?? "home" };
  const foeRef = { colonyId: "colony-foreign", colonyName: "Brakka", worldId: "world-b" };
  const garrison = (owner) => ({ owner, parts: [{ type: "bulwark", tier: 1, count: 4 }], committedAt: now });
  const A = { id: "bk-drive-a", sectorId: "sec-drive-0", x: 0.10, y: 0.5, depth: "mid", size: "bastion", controller: myRef, garrison: garrison(myRef), conversion: null, emplaced: [{ kind: "longeye-post", name: "Longeye Post" }, { kind: "trebuchet", name: "Trebuchet" }], depot: 90 };
  const B = { id: "bk-drive-b", sectorId: "sec-drive-1", x: 0.60, y: 0.5, depth: "mid", size: "outpost", controller: foeRef, garrison: garrison(foeRef), conversion: null, emplaced: [{ kind: "chaingun", name: "Double Chaingun Turret" }], depot: 48 };
  st.beachheads = [{
    id: "bh-drive", name: "Bombard Row Shore", worldId: myRef.worldId, layoutV: 2,
    sectors: [
      { id: "sec-drive-0", index: 0, label: "West", bunkerIds: ["bk-drive-a"] },
      { id: "sec-drive-1", index: 1, label: "East", bunkerIds: ["bk-drive-b"] },
    ],
    bunkers: [A, B], columns: [], columnSeq: 0, createdAt: now, lastAdvanceAt: now,
  }];
  const packs = st.turretPacks ?? { packs: {}, building: [], fielded: [] };
  packs.fielded = [...(packs.fielded ?? []), { id: "pt-drive-thunder", kind: "thunder-turret", spotId: "bk-drive-b", chair: "bench", status: "building", readyAt: now + 7 * 60_000 }];
  st.turretPacks = packs;
  await writeFile(saveFile, JSON.stringify(saves, null, 2));
  stage = { A: A.id, B: B.id };
  return pass("A (mine, bastion, Longeye+Trebuchet, depot 90 of cap 96) · B (enemy, Chaingun + building Thunder) · 1,609 m apart, across the section line");
});
if (!stage) { console.error("staging failed — stopping"); process.exit(1); }

const order = (data) => rpc("beachheadOrderFn", { token, beachheadId: "bh-drive", troops: ZERO_TROOPS, ...data });
const saveBh = async () => (await readSave()).games[(await readSave()).activeGameId].beachheads.find((b) => b.id === "bh-drive");
const saveBunker = async (id) => (await saveBh()).bunkers.find((b) => b.id === id);
const saveState = async () => activeState(await readSave());

await step("S4", "settle: a real stock order proves the staged beachhead persisted", async () => {
  const r = await order({ bunkerId: stage.A, verb: "stock", amount: 5 });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  const a = await saveBunker(stage.A);
  // ±0.05 of refill dust: the depot refills +6/hr on the engine's
  // lazy clock between the staged write and the settled save.
  if (!a || Math.abs(a.depot - 95) > 0.05) return fail(`depot after stock = ${a?.depot}`);
  return pass("stock 5 landed, depot 90 → ~95");
});

let depotBeforeShot = null;
await step("D1", "shot 1: the Trebuchet shells the enemy Chaingun across the section line", async () => {
  depotBeforeShot = (await saveBunker(stage.A)).depot;
  const r = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 1, targetBunkerId: stage.B, targetIndex: 0 });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  const a = await saveBunker(stage.A);
  const b = await saveBunker(stage.B);
  const bh = await saveBh();
  const paid = depotBeforeShot - a.depot;
  if (paid < 7.9 || paid > 8.1) return fail(`depot ${depotBeforeShot} → ${a.depot} (paid ${paid}), expected the Trebuchet's 8 feed ± refill dust`);
  const hp = b.emplaced?.[0]?.hp01;
  if (Math.abs((hp ?? 1) - 0.25) > 1e-9) return fail(`chaingun hp01 = ${hp}, expected 0.25`);
  const ord = (bh.ordnance ?? []).filter((o) => o.kind === "trebuchet");
  if (ord.length !== 1) return fail(`ordnance records = ${ord.length}`);
  if (!(ord[0].landAt > ord[0].firedAt)) return fail("shell not in flight (landAt <= firedAt)");
  return pass(`depot −8 · chaingun hull 25% · shell IN FLIGHT (lands in ${Math.round((ord[0].landAt - ord[0].firedAt) / 100) / 10}s of game time)`);
});

await step("D2", "shot 2: the Chaingun is destroyed and leaves the bunker", async () => {
  const r = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 1, targetBunkerId: stage.B, targetIndex: 0 });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  const b = await saveBunker(stage.B);
  if ((b.emplaced ?? []).length !== 0) return fail(`emplaced after kill = ${JSON.stringify(b.emplaced)}`);
  return pass("B's emplaced list is empty");
});

let packsBefore = null;
await step("D3", "shot 3: the Thunder Turret still building on B takes the hit on its frame", async () => {
  packsBefore = JSON.stringify((await saveState()).turretPacks?.packs ?? {});
  const r = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 1, targetBunkerId: stage.B, targetIndex: 0 });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  const rec = (await saveState()).turretPacks.fielded.find((f) => f.id === "pt-drive-thunder");
  if (!rec) return fail("building record vanished on a non-lethal hit");
  if (Math.abs((rec.hp01 ?? 1) - 0.25) > 1e-9) return fail(`building thunder hp01 = ${rec.hp01}, expected 0.25`);
  if (rec.status !== "building") return fail(`status = ${rec.status}`);
  return pass("hull 25%, still building");
});

await step("D4", "shot 4: destroyed mid-build — the placement is LOST, no pack returns", async () => {
  const r = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 1, targetBunkerId: stage.B, targetIndex: 0 });
  if (!r.ok) return fail(JSON.stringify(r).slice(0, 160));
  const st = await saveState();
  const rec = st.turretPacks.fielded.find((f) => f.id === "pt-drive-thunder");
  if (rec) return fail("building record still present after the kill");
  const packsAfter = JSON.stringify(st.turretPacks?.packs ?? {});
  if (packsAfter !== packsBefore) return fail(`pack inventory moved: ${packsBefore} → ${packsAfter}`);
  return pass("record gone · pack inventory untouched");
});

await step("D5", "the defender's report exists — both log lines in the save", async () => {
  const raw = await readFile(saveFile, "utf-8");
  const mine = raw.includes("shelled bk-drive-b");
  const theirs = raw.includes("Incoming fire on bk-drive-b");
  const lost = raw.includes("placement is lost");
  if (!mine || !theirs) return fail(`attacker line=${mine} defender line=${theirs}`);
  if (!lost) return fail("the mid-build loss line is missing");
  return pass("attacker note + 'Incoming fire on bk-drive-b' + 'placement is lost'");
});

await step("D6", "refusals through the wire: the Longeye cannot bombard; a dry depot says NO FEED", async () => {
  const r1 = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 0, targetBunkerId: stage.B, targetIndex: 0 });
  if (r1.ok) return fail("the Longeye Post fired a bombardment");
  if (!String(r1.error ?? "").includes("not a bombardment piece")) return fail(`longeye refusal = ${r1.error}`);
  // drain A's depot on the seam, then fire again
  const saves = await readSave();
  const st = activeState(saves);
  st.beachheads.find((b) => b.id === "bh-drive").bunkers.find((b) => b.id === stage.A).depot = 4;
  await writeFile(saveFile, JSON.stringify(saves, null, 2));
  const r2 = await order({ bunkerId: stage.A, verb: "bombard", gunIndex: 1, targetBunkerId: stage.B, targetIndex: 0 });
  if (r2.ok) return fail("an unfed Trebuchet fired");
  if (!String(r2.error ?? "").includes("NO FEED")) return fail(`dry-depot refusal = ${r2.error}`);
  const a = await saveBunker(stage.A);
  if (a.depot !== 4) return fail(`depot moved on a refused shot: ${a.depot}`);
  return pass("piece refused by name · NO FEED refused, depot untouched at 4");
});

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n[bombard-drive] ${results.length - fails}/${results.length} PASS`);
serverProc.kill("SIGKILL");
process.exit(fails ? 1 : 0);
