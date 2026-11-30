// TICK RIG DRIVE — the /api/tick route over real HTTP-shaped requests
// through serve.ts's own appFetch, against a real fs store on disk.
//
//   Run with the CWD set to a scratch dir (the store roots at
//   <cwd>/data):  cd /tmp/tick-rig && bun <site>/flow-check/tick-rig-drive.mjs
//
// Proves, at the route surface the coordinator's cron will hit:
//   1. unconfigured secret → 503, zero advances
//   2. wrong secret → 403, zero advances (the save file is untouched)
//   3. right secret → the away colony's strike FILES through one tick,
//      the outbox drains inside the persisted save, window intact
//   4. a second tick finds nothing due (advanced 0)
//   5. GET on the path → 405
// The sender stands down in the rig (no VAPID keys configured) — the
// drain discipline is what's proven here; delivery itself is the
// pipe's named closing proof on Hans's phone.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { newGame } from "../src/game/engine.ts";
import { colonyNodeId, setSatelliteStage } from "../src/game/satellites.ts";
import { addCohort, emptyTroopHome } from "../src/game/war/troops.ts";
import { standingChorusStrike } from "../src/game/chorus-strike.ts";

const RIG_SECRET = "tick-rig-throwaway-secret";
const ACCOUNT = "tickrig";
const savesDir = `${process.cwd()}/data/saves`;
mkdirSync(savesDir, { recursive: true });

// — Seed: a steeped stage-3 colony whose owner has been away. —
const now = Date.now();
const s = newGame("Tick Rig", "watchers", now - 30 * 24 * 3600_000);
if (!s.troops) s.troops = { home: emptyTroopHome(now), bands: [], history: [] };
s.gameId = "colony-tick-rig";
s.chorusAttention = 100; // + corruption 30 → pressure 130 ≥ 120
s.corruption = 30;
addCohort(s.troops.home.roster, "bulwark", 300, now - 1000);
setSatelliteStage(s, colonyNodeId(s), 3);
s.lastTick = now - 10 * 60_000; // untouched for 10 minutes
const savesPath = `${savesDir}/${ACCOUNT}.json`;
const seedJson = JSON.stringify({ version: 2, activeGameId: s.gameId, games: { [s.gameId]: s } });
writeFileSync(savesPath, seedJson);
console.log("seeded", savesPath);

const { appFetch } = await import("../serve.ts");
const post = (body, headers = {}) =>
  appFetch(
    new Request("http://rig.local/api/tick", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
let failures = 0;
const check = (label, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
};

// 1. Unconfigured → 503, and the save file is byte-identical after.
delete process.env.TICK_SECRET;
let res = await post({ secret: RIG_SECRET });
check("unconfigured secret → 503", res.status === 503, `got ${res.status}`);
check("unconfigured: save untouched", readFileSync(savesPath, "utf8") === seedJson);

// 2. Wrong secret → 403, save still untouched.
process.env.TICK_SECRET = RIG_SECRET;
res = await post({ secret: "wrong" });
check("wrong secret → 403", res.status === 403, `got ${res.status}`);
check("wrong secret: save untouched", readFileSync(savesPath, "utf8") === seedJson);

// 3. Right secret → the strike files; outbox drained in the persisted save.
res = await post({ secret: RIG_SECRET });
const body = await res.json();
check("right secret → 200", res.status === 200, `got ${res.status}`);
check("one save advanced", body.advanced === 1 && body.due === 1, JSON.stringify(body));
const after = JSON.parse(readFileSync(savesPath, "utf8")).games[s.gameId];
const strike = standingChorusStrike(after);
check("strike filed inbound", !!strike && strike.status === "inbound");
check(
  "warning window intact (30 min)",
  !!strike && strike.landsAt - strike.filedAt === 30 * 60_000,
  strike ? `landsAt-filedAt=${strike.landsAt - strike.filedAt}` : "no strike",
);
check(
  "outbox drained in the persisted save",
  !Array.isArray(after.pendingPushes) || after.pendingPushes.length === 0,
  `pendingPushes=${JSON.stringify(after.pendingPushes ?? null)}`,
);
check("alarm earned (klaxon data on the save)", !!after.raidAlarm, JSON.stringify(after.raidAlarm?.signature ?? null));

// 4. Second tick → nothing due.
res = await post({}, { authorization: `Bearer ${RIG_SECRET}` });
const body2 = await res.json();
check("second tick (Bearer) → advanced 0", res.status === 200 && body2.advanced === 0, JSON.stringify(body2));

// 5. GET → 405.
res = await appFetch(new Request("http://rig.local/api/tick", { method: "GET" }));
check("GET → 405", res.status === 405, `got ${res.status}`);

console.log(failures === 0 ? "TICK RIG: ALL PASS" : `TICK RIG: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
