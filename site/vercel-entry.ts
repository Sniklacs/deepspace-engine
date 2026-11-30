// Vercel Build Output API function entry.
//
// The Build Output Node launcher invokes the default export as a classic Node
// `(req, res)` handler — NOT a web handler. TanStack Start emits a portable web
// fetch handler (dist/server/server.js), so we adapt: Node IncomingMessage → web
// Request, run the fetch handler, stream the web Response back onto ServerResponse.
// Node 22 has global Request/Response/Headers/ReadableStream.
//
// Bundled (with its deps + the SSR handler's dynamic ./assets chunks) into
// .vercel/output/functions/render.func/index.mjs by build-vercel.sh.
import type { IncomingMessage, ServerResponse } from "node:http";

import handler from "./dist/server/server.js";
import {
  XSOLLA_WEBHOOK_PATH,
  handleXsollaWebhookRequest,
  webhookResponse,
} from "./src/game/payments/webhook-route";
import {
  BETA_SIGNUP_PATH,
  betaSignupCorsHeaders,
  handleBetaSignupRequest,
  betaSignupResponse,
} from "./src/game/beta-signup-route";
import {
  BETA_UNSUBSCRIBE_PATH,
  handleBetaUnsubscribeRequest,
  betaUnsubscribeResponse,
} from "./src/game/beta-unsubscribe-route";
import { HIT_PATH, handleHitRequest, hitResponse } from "./src/game/hit-route";
import { TICK_PATH, handleTickRequest, tickResponse } from "./src/game/tick-route";
import { isPortalWorldId } from "./src/game/site-origin";
import { OWNER_PATH, handleOwnerRequest, ownerResponse } from "./src/game/owner-route";
import { RESET_PASSWORD_PATH, handleResetPasswordRequest, resetPasswordResponse } from "./src/game/reset-route";
import { OWNER_RECOVERY_PATH, handleOwnerRecoveryRequest, ownerRecoveryResponse } from "./src/game/owner-recovery-route";

const fetchHandler = handler as {
  fetch: (request: Request) => Response | Promise<Response>;
};

// Build SHA inlined into the SERVER bundle at deploy time (build-vercel.sh
// exports SERVER_BUILD_SHA and passes --env=SERVER_BUILD_* so bun inlines it;
// unset at build time → "dev"). The client ships in a separate bundle and the
// two can drift — e.g. a deploy that rebuilds the client but not render.func
// leaves server fixes undeployed (bit us 2026-10-04: the alliance-join fix was
// live in the client bundle but not on the server). Surfaced via /api/health
// as `serverBuild` so a stale server bundle is caught in seconds: compare it
// to the commit you meant to deploy.
export function serverBuildSha(): string {
  const sha = typeof process !== "undefined" ? process.env.SERVER_BUILD_SHA : undefined;
  return typeof sha === "string" && sha.length > 0 ? sha : "dev";
}

const toWebRequest = (req: IncomingMessage): Request => {
  const host = req.headers.host ?? "localhost";
  const proto = (req.headers["x-forwarded-proto"] as string | undefined) ?? "https";
  const url = `${proto}://${host}${req.url ?? "/"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else if (value != null) headers.set(key, value);
  }
  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";
  return new Request(url, {
    method,
    headers,
    ...(hasBody ? { body: req as unknown as ReadableStream, duplex: "half" } : {}),
  } as RequestInit);
};

/** Read and parse a JSON request body from an IncomingMessage. */
async function readJsonBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf-8");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/**
 * Seed the test server with a day-60 raid-testing scenario.
 * Creates test accounts, game states, real inter-known colonies, and test alliance.
 */
async function runSeed(): Promise<Record<string, any>> {
  const { neon } = await import("@neondatabase/serverless");
  const crypto = await import("node:crypto");
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) throw new Error("no database");
  const sql = neon(dbUrl);

  // Ensure tables exist (mirrors store.ts schema)
  await sql`CREATE TABLE IF NOT EXISTS accounts (
    account_id TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    notice_dismissed BOOLEAN
  )`;
  await sql`CREATE TABLE IF NOT EXISTS saves (
    account_id TEXT PRIMARY KEY,
    data JSONB NOT NULL
  )`;
  await sql`CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`;

  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const day60 = now - 60 * DAY;

  const results: Record<string, any> = {
    accounts: [],
    colonies: 0,
    alliance: null,
  };

  // ── Test accounts ──
  const testPlayers = [
    { name: "testwarlord1", display: "TestWarlord1" },
    { name: "testwarlord2", display: "TestWarlord2" },
    { name: "testwarlord3", display: "TestWarlord3" },
    { name: "testwarlord4", display: "TestWarlord4" },
    { name: "testwarlord5", display: "TestWarlord5" },
  ];
  const password = "test1234";

  for (const tp of testPlayers) {
    const uname = tp.name.toLowerCase();
    // Check if exists
    const existing = await sql`SELECT account_id FROM accounts WHERE account_id = ${uname}`;
    if (existing.length === 0) {
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = crypto.scryptSync(password, salt, 64).toString("hex");
      await sql`INSERT INTO accounts (account_id, password_hash, salt, created_at, notice_dismissed)
        VALUES (${uname}, ${hash}, ${salt}, ${day60}, false)`;
      results.accounts.push(uname);
    }
  }

  // ── Game states (day-60) ──
  // We create minimal GameState objects; the engine's ensure/migration
  // functions will fill in missing fields on first advance.
  const { newGame } = await import("./src/game/engine.js");
  const { emptyWorldMap } = await import("./src/game/worldmap.js");

  // (The colonies each warlord's world map starts with are planted in
  // the second pass below, built from the REAL game states — see
  // "World maps + saves". This seed used to invent 20 mock colonies
  // here (mock-active-N and kin); the census (census.ts) ended that.)

  // Create game states for each test player (world maps + saves are
  // written in the second pass below, once every real state exists).
  const createdGames: { uname: string; game: any }[] = [];
  for (const tp of testPlayers) {
    const uname = tp.name.toLowerCase();
    const game = newGame(tp.display, "draconians", day60);
    // Day-60 modifications
    game.createdAt = day60;
    game.lastTick = now;
    // T4 techs (unlocked at day 38)
    game.techsResearched = [
      "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
      "scout_probe", "muster_1", "muster_2", "muster_3",
    ];
    // Stockpiled resources (generous test amounts — Hans tests everything)
    game.resources.supplies = 500000;
    game.resources.embers = 5000;
    game.resources.chipsets = 500;
    game.resources.alloys = 1000;
    game.resources.mats = { grays: 500, nephilim: 500, draconians: 1000, anunnaki: 500, ashtar: 500, watchers: 500 };
    (game as any).codices = 100;
    // Pre-mustered troops for raid testing (owner 2026-10-03)
    const { addCohort } = await import("./src/game/war/troops.js");
    const { ensureTroops } = await import("./src/game/engine.js");
    ensureTroops(game as any, now);
    for (const t of ["bulwark", "reaver", "longeye", "thunder", "warden"] as const) {
      addCohort((game as any).troops.home.roster, t, 1000, now);
    }
    // Mark as test account
    (game as any).isTestAccount = true;
    // Unique colony ID per test account (prevents "0" collision across accounts)
    (game as any).gameId = uname;
    createdGames.push({ uname, game });
  }

  // ── World maps + saves (second pass) ──
  // Each warlord's map starts knowing the OTHER FOUR real colonies on
  // this world — the exact entries a real probe's census would write
  // (built by censusColonyOf from the real states), under their REAL
  // gameIds, so every planted target is a real save that can actually
  // be raided. The invented abandoned/husk fixtures are NOT replaced:
  // no real abandoned colony exists in this scenario, and faking one
  // is what the census exists to end.
  const { censusColonyOf } = await import("./src/game/census.js");
  const seedWorldId = process.env.WORLD_ID || "draconians-world";
  for (const { uname, game } of createdGames) {
    const wm = emptyWorldMap(now);
    wm.scoutTechResearched = true;
    wm.probes = 5;
    for (const other of createdGames) {
      if (other.uname === uname) continue;
      const c = censusColonyOf(other.uname, other.game, now);
      if (!c) continue;
      wm.known[`${seedWorldId}:${c.gameId}`] = {
        id: c.gameId,
        serverId: seedWorldId,
        ownerName: c.colonyName,
        race: c.race,
        status: c.status,
        lastScouted: now,
        defenses: c.defenses,
      };
    }
    (game as any).worldMap = wm;
    const saves = {
      version: 2,
      activeGameId: uname,
      games: { [uname]: game },
    };
    await sql`INSERT INTO saves (account_id, data)
      VALUES (${uname}, ${JSON.stringify(saves)}::jsonb)
      ON CONFLICT (account_id) DO UPDATE SET data = ${JSON.stringify(saves)}::jsonb`;
  }
  results.colonies = createdGames.length;

  // ── Test alliance with ships ──
  const allianceId = "ashen-vanguard";
  const shipClasses = ["scout", "frigate", "bulwark", "vanguard", "fatcat", "herald"];
  const ships: any[] = [];
  let shipSeq = 1;
  for (const sc of shipClasses) {
    for (let i = 0; i < 10; i++) {
      ships.push({
        id: `ship-${shipSeq++}`,
        class: sc,
        raceId: "draconians",
        name: `${sc}-${i + 1}`,
        builtAt: now - Math.floor(Math.random() * 30 * DAY),
        builtBy: "testwarlord1",
        status: "ready",
      });
    }
  }
  const alliance = {
    id: allianceId,
    name: "Ashen Vanguard",
    banner: "🔥",
    motto: "From ash, victory.",
    members: testPlayers.map((tp, i) => ({
      colonyId: tp.name.toLowerCase(),
      colonyName: tp.display,
      role: i === 0 ? "leader" : "member",
      joinedAt: day60,
    })),
    applications: [],
    invites: [],
    foundedAt: day60,
    founderId: "testwarlord1",
    homeServerId: "draconians-world",
    version: 1,
    joinPolicy: "open",
    shipyard: {
      level: 5,
      queue: [],
      ships: ships,
      seq: shipSeq,
    },
  };
  // Store alliance in testwarlord1's game state
  const tp1Saves = await sql`SELECT data FROM saves WHERE account_id = 'testwarlord1'`;
  if (tp1Saves.length > 0) {
    const data = tp1Saves[0].data;
    const tp1GameKey = data.activeGameId || "testwarlord1";
    if (data.games && data.games[tp1GameKey]) {
      data.games[tp1GameKey].alliances = { [allianceId]: alliance };
      await sql`UPDATE saves SET data = ${JSON.stringify(data)}::jsonb WHERE account_id = 'testwarlord1'`;
    }
  }
  results.alliance = { id: allianceId, name: "Ashen Vanguard", ships: ships.length };

  return results;
}

/**
 * Seed a single disposable QA/sparring account (testwarlord6-10) — NOT in any
 * alliance. Idempotent; never touches the other accounts or the Ashen Vanguard
 * alliance.
 */
async function runSeedWarlord(uname: string): Promise<Record<string, any>> {
  const { neon } = await import("@neondatabase/serverless");
  const crypto = await import("node:crypto");
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) throw new Error("no database");
  const sql = neon(dbUrl);

  await sql`CREATE TABLE IF NOT EXISTS accounts (
    account_id TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    notice_dismissed BOOLEAN
  )`;
  await sql`CREATE TABLE IF NOT EXISTS saves (
    account_id TEXT PRIMARY KEY,
    data JSONB NOT NULL
  )`;

  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const day60 = now - 60 * DAY;
  const results: Record<string, any> = { account: uname, created: false, stateCreated: false };

  const existing = await sql`SELECT account_id FROM accounts WHERE account_id = ${uname}`;
  if (existing.length === 0) {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync("test1234", salt, 64).toString("hex");
    await sql`INSERT INTO accounts (account_id, password_hash, salt, created_at, notice_dismissed)
      VALUES (${uname}, ${hash}, ${salt}, ${day60}, false)`;
    results.created = true;
  }

  // testwarlord6 is a disposable QA account: always (re)build its game state so
  // re-running the seed repairs or resets it. The account row itself is only
  // created once.
  {
    const { newGame } = await import("./src/game/engine.js");
    const { emptyWorldMap } = await import("./src/game/worldmap.js");
    const display = uname.charAt(0).toUpperCase() + uname.slice(1);
    const game = newGame(display, "draconians", day60);
    game.createdAt = day60;
    game.lastTick = now;
    game.techsResearched = [
      "t1_unlock", "t2_unlock", "t3_unlock", "t4_unlock",
      "scout_probe", "muster_1", "muster_2", "muster_3",
    ];
    game.resources.supplies = 500000;
    game.resources.embers = 5000;
    game.resources.chipsets = 500;
    game.resources.alloys = 1000;
    game.resources.mats = { grays: 500, nephilim: 500, draconians: 1000, anunnaki: 500, ashtar: 500, watchers: 500 };
    (game as any).codices = 100;
    // Pre-mustered troops for raid testing
    const { addCohort: addCohort6 } = await import("./src/game/war/troops.js");
    const { ensureTroops: ensureTroops6 } = await import("./src/game/engine.js");
    ensureTroops6(game as any, now);
    for (const t of ["bulwark", "reaver", "longeye", "thunder", "warden"] as const) {
      addCohort6((game as any).troops.home.roster, t, 1000, now);
    }
    // Stage-1 satellite for raid alarm testing (owner 2026-10-03)
    const { setSatelliteStage: setSat6, colonyNodeId: nodeId6 } = await import("./src/game/satellites.js");
    setSat6(game as any, nodeId6(game as any), 1);
    const wm = emptyWorldMap(now);
    wm.scoutTechResearched = true;
    wm.probes = 5;
    // The world map starts EMPTY — on purpose. This seed used to plant
    // the same 20 invented colonies as the main seed "so the world map
    // isn't empty"; those were fake targets with fake loot. Discovery
    // is real now (census.ts): this account carries 5 probes, and a
    // probe of its own world charts the real colonies on it.
    (game as any).worldMap = wm;
    (game as any).isTestAccount = true;
    (game as any).gameId = uname;
    // NOTE: no alliances field — testwarlord6 is NOT in any alliance.
    const saves = { version: 2, activeGameId: uname, games: { [uname]: game } };
    await sql`INSERT INTO saves (account_id, data)
      VALUES (${uname}, ${JSON.stringify(saves)}::jsonb)
      ON CONFLICT (account_id) DO UPDATE SET data = EXCLUDED.data`;
    results.stateCreated = true;
  }

  return results;
}

/* ------------------------------------------------------------------ */
/* PORTAL HEALTH AGGREGATE (owner architecture, Oct 13 2026)            */
/*                                                                      */
/* The landing page is a standalone portal that pings every world's     */
/* /api/health ~every 10s. Two of its fields need a look across this    */
/* world's saves:                                                     */
/*   • reverb — the world's total fielded force-power: Σ over every   */
/*     colony's saved formations of formationReverb (ships + troops;  */
/*     the battle engine's own scale — formations.ts). Hero gear is    */
/*     not folded in (it lives on hero records, not formations).       */
/*   • war — unresolved incoming raids written by /api/raid-incoming: */
/*     this world is under attack, by whom, how many, next landing.   */
/* The scan is memoized ~20s so a crowd of portals polling every 10s   */
/* doesn't rescan the saves table per hit. Best-effort: any failure    */
/* degrades to reverb 0 / war null and NEVER breaks the health core    */
/* (DB ping + account count), which is computed separately.             */
/* ------------------------------------------------------------------ */
interface HealthAggregate {
  reverb: number;
  war: { attackers: string[]; raids: number; nextLandingAt?: number } | null;
  /** Public diplomatic facts (Hans, Nov 26 2026): declared wars +
   *  standing pacts + alliance names, aggregated from the same saves
   *  scan (game/portal-relations.ts). Null = the world stands quiet. */
  relations: import("./src/game/portal-relations").PortalRelations | null;
}

const HEALTH_AGG_TTL_MS = 20_000;
let healthAggCache: { at: number; agg: HealthAggregate } | null = null;

async function healthAggregate(now: number): Promise<HealthAggregate> {
  if (healthAggCache && now - healthAggCache.at < HEALTH_AGG_TTL_MS) {
    return healthAggCache.agg;
  }
  let agg: HealthAggregate = { reverb: 0, war: null, relations: null };
  try {
    const [{ loadAllSaves }, { formationReverb }] = await Promise.all([
      import("./src/game/store"),
      import("./src/game/formations.js"),
    ]);
    const all = await loadAllSaves();
    let reverb = 0;
    let raids = 0;
    let nextLandingAt: number | undefined;
    const attackers = new Set<string>();
    const scannedGames: unknown[] = [];
    for (const { saves } of all) {
      const games = (saves as { games?: Record<string, unknown> })?.games ?? {};
      for (const game of Object.values(games)) {
        scannedGames.push(game);
        const g = game as {
          formations?: { formations?: unknown[] };
          worldMap?: { incomingRaids?: unknown[] };
        } | null;
        if (!g || typeof g !== "object") continue;
        const forms = g.formations?.formations;
        if (Array.isArray(forms)) {
          for (const f of forms) {
            try {
              reverb += formationReverb(f as Parameters<typeof formationReverb>[0]);
            } catch { /* one malformed formation never sinks the aggregate */ }
          }
        }
        const incoming = g.worldMap?.incomingRaids;
        if (Array.isArray(incoming)) {
          for (const r of incoming) {
            const raid = r as { resolved?: boolean; attackerWorldId?: unknown; landsAt?: unknown } | null;
            if (!raid || typeof raid !== "object" || raid.resolved) continue;
            raids++;
            if (typeof raid.attackerWorldId === "string" && raid.attackerWorldId) {
              attackers.add(raid.attackerWorldId);
            }
            if (typeof raid.landsAt === "number" && raid.landsAt > now) {
              if (nextLandingAt === undefined || raid.landsAt < nextLandingAt) {
                nextLandingAt = raid.landsAt;
              }
            }
          }
        }
      }
    }
    // The relations feed is its own best-effort: a failure here leaves
    // relations null and never sinks reverb/war with it.
    let relations: HealthAggregate["relations"] = null;
    try {
      const { relationsFromSaves } = await import("./src/game/portal-relations");
      relations = relationsFromSaves(scannedGames);
    } catch { /* quiet world on failure — the page just omits the line */ }
    agg = {
      reverb: Math.round(reverb),
      war: raids > 0
        ? { attackers: [...attackers], raids, ...(nextLandingAt !== undefined ? { nextLandingAt } : {}) }
        : null,
      relations,
    };
  } catch {
    // Aggregate is decorative next to the health core — stay quiet, stay up.
  }
  healthAggCache = { at: now, agg };
  return agg;
}

export default async function vercelHandler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const pathname = new URL(
      req.url ?? "/",
      `https://${req.headers.host ?? "localhost"}`
    ).pathname;
    // Seed endpoint for test server population.
    // POST /api/seed?key=YOUR_SEED_KEY
    // Creates test accounts, day-60 game states, real inter-known colonies, and test alliance.
    // POST /api/seed?key=YOUR_SEED_KEY&only=testwarlord6
    // Creates ONLY testwarlord6 (not in any alliance) for join-flow testing.
    // POST /api/seed?key=YOUR_SEED_KEY&only=testwarlord7 (7-10)
    // Creates a stocked sparring account (same QA package, no alliance).
    if (pathname === "/api/seed" && req.method === "POST") {
      const url = new URL(req.url ?? "/", `https://${req.headers.host ?? "localhost"}`);
      const key = url.searchParams.get("key");
      const only = url.searchParams.get("only");
      const expectedKey = process.env.SEED_KEY || "draconian-test-seed-2026";
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      if (key !== expectedKey) {
        res.statusCode = 403;
        res.end(JSON.stringify({ ok: false, error: "invalid_key" }));
        return;
      }
      try {
        const result = only === "testwarlord6" ? await runSeedWarlord("testwarlord6")
          : only && /^testwarlord(7|8|9|10)$/.test(only) ? await runSeedWarlord(only)
          : await runSeed();
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch (e: any) {
        console.error("[seed] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "seed_failed" }));
      }
      return;
    }
    // Health check endpoint — the PORTAL's ping target (owner, Oct 13 2026).
    // The landing/solar-system page belongs to no server: it polls every
    // world's /api/health cross-origin ~every 10s and renders real status.
    // This payload is PUBLIC status data by design, so CORS is wide open
    // on this endpoint only. Returns { status: "up", … } if DB reachable,
    // 503 { status: "down" } if not.
    if (pathname === "/api/health") {
      const worldId = process.env.WORLD_ID || "watchers-beta";
      const worldName = process.env.WORLD_NAME || "The Shattered Academies";
      const raceLock = process.env.RACE_LOCK || "watchers";
      const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Max-Age", "86400");
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }
      // THE PORTAL HUB (Nov 12 2026 rebuild): the hub owns no database —
      // its liveness is its own. A portal build answers UP under the
      // portal identity (PORTAL_WORLD_ID, game/site-origin.ts) with
      // surface "portal": never as a world, and never "down" over a
      // database it does not have. The coordinator's post-pour stamp
      // reads worldId + surface + serverBuild from this payload.
      if (isPortalWorldId(worldId)) {
        res.statusCode = 200;
        res.end(JSON.stringify({
          status: "up",
          surface: "portal",
          worldId,
          worldName,
          serverBuild: serverBuildSha(),
          timestamp: new Date().toISOString(),
        }));
        return;
      }
      if (!dbUrl) {
        res.statusCode = 503;
        res.end(JSON.stringify({
          status: "down",
          reason: "database_not_configured",
          worldId,
          serverBuild: serverBuildSha(),
          timestamp: new Date().toISOString(),
        }));
        return;
      }
      try {
        const { neon } = await import("@neondatabase/serverless");
        const sql = neon(dbUrl);
        await sql`select 1`;
        let playerCount = 0;
        try {
          const rows = await sql`SELECT COUNT(*) as count FROM accounts`;
          playerCount = Number((rows as any)[0]?.count ?? 0);
        } catch {}
        // Portal contract (Oct 13 2026): `accepting` is the balance lever —
        // an operator kill-switch (WORLD_ACCEPTING=0) or the world's player
        // cap (WORLD_MAX_PLAYERS, default 1000) closes the gate; no cap is
        // configured today, so every live world accepts. `reverb`/`war`
        // come from the memoized saves aggregate (see healthAggregate).
        // PROBE LAW (owner, Nov 26 2026): the account count above stays
        // SERVER-SIDE — it feeds the cap verdict and nothing else. Player
        // totals are probe information, never public: the count is NOT
        // published in this payload (it was, until this fix).
        const maxPlayers = Number(process.env.WORLD_MAX_PLAYERS) || 1000;
        const accepting = process.env.WORLD_ACCEPTING !== "0" && playerCount < maxPlayers;
        const agg = await healthAggregate(Date.now());
        res.statusCode = 200;
        res.end(JSON.stringify({
          status: "up",
          surface: "world",
          worldId,
          worldName,
          raceLock,
          reverb: agg.reverb,
          accepting,
          war: agg.war,
          relations: agg.relations,
          serverBuild: serverBuildSha(),
          timestamp: new Date().toISOString(),
        }));
      } catch {
        res.statusCode = 503;
        res.end(JSON.stringify({
          status: "down",
          reason: "database",
          worldId,
          serverBuild: serverBuildSha(),
          timestamp: new Date().toISOString(),
        }));
      }
      return;
    }
    // Cross-server raid warnings (owner 2026-10-03).
    // POST /api/raid-incoming { secret, raid: IncomingRaidPayload }
    // Called by the attacker's server when a raid launches. We find the
    // defender's account by colonyId and file the raid data. NOTE (owner
    // 2026-10-03): NO mailbox warning. Detection is satellite-only — if the
    // defender has no satellite covering the arrival node, they get nothing.
    // Satellites check worldMap.incomingRaids and raise the alarm.
    if (pathname === "/api/raid-incoming" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03): no configured secret, no service.
        // There is no fallback — the old test default was printed in source.
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        const raid = body.raid;
        if (!raid?.targetColonyId || !raid?.raidId) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "bad_payload" }));
          return;
        }
        const { findSaveByGameId, findSaveBySubColonyId, saveAccountSaves } = await import("./src/game/store");
        const { checkRaidAlarm, colonyNodeId } = await import("./src/game/satellites.js");
        const { allianceOf } = await import("./src/game/war/alliances.js");
        // Indexed lookup (Nov 3 2026): the defender's save directly by
        // colonyId — no world-wide scan on the raid hot path. A SUB
        // COLONY target's id is the husk's, not the owner's gameId —
        // the sub-colony owner scan answers those (Nov 4 2026).
        const found =
          (await findSaveByGameId(raid.targetColonyId)) ??
          (await findSaveBySubColonyId(raid.targetColonyId));
        let delivered = false;
        if (found) {
          const saves = found.saves;
          const state = saves.games[found.gameId] as any;
          // File the incoming raid alert.
          if (!state.worldMap) state.worldMap = { incomingRaids: [] };
          if (!Array.isArray(state.worldMap.incomingRaids)) state.worldMap.incomingRaids = [];
          // Dedupe by raidId.
          if (!state.worldMap.incomingRaids.some((r: any) => r.raidId === raid.raidId)) {
            state.worldMap.incomingRaids.push({
              raidId: raid.raidId,
              attackerWorldId: raid.attackerWorldId,
              attackerWorldName: raid.attackerWorldName || raid.attackerWorldId,
              attackerNames: raid.attackerNames || [],
              targetColonyId: raid.targetColonyId,
              targetOwnerName: raid.targetOwnerName || "",
              shipCount: raid.shipCount || 0,
              shipClasses: Array.isArray(raid.shipClasses) ? raid.shipClasses : [],
              troopCount: raid.troopCount || 0,
              landsAt: raid.landsAt,
              launchedAt: raid.launchedAt,
              seen: false,
            });
          }
          // NO mailbox warning (owner 2026-10-03). Detection is satellite-only.
          // Satellite klaxon: if the defender's node satellite (stage >= 1)
          // sees the raid, fire the alarm on the defender's state AND every
          // alliance member's state. Blind (stage 0) = nothing.
          colonyNodeId(state);
          const rec = state.worldMap.incomingRaids.find((r: any) => r.raidId === raid.raidId);
          const alarm = rec ? checkRaidAlarm(state, rec, Date.now()) : null;
          if (alarm) {
            state.raidAlarm = alarm;
            rec.alarmFired = true;
            // Alliance-wide: the whole war band hears the klaxon.
            const alliance = allianceOf(state, raid.targetColonyId);
            const memberIds = new Set((alliance?.members ?? []).map((m: any) => m.colonyId));
            memberIds.delete(raid.targetColonyId);
            for (const cid of [...memberIds]) {
              const mf = await findSaveByGameId(cid);
              if (!mf) continue;
              const ms = mf.saves.games[mf.gameId] as any;
              if (!ms.raidAlarm) {
                ms.raidAlarm = JSON.parse(JSON.stringify(alarm));
              }
              // Mark their copy of the raid alarmed too (if they hold one).
              const mrec = ms.worldMap?.incomingRaids?.find((r: any) => r.raidId === raid.raidId);
              if (mrec) mrec.alarmFired = true;
              await saveAccountSaves(mf.accountId, mf.saves);
            }
          }
          await saveAccountSaves(found.accountId, saves);
          delivered = true;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, delivered }));
      } catch (e: any) {
        console.error("[raid-incoming] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }

    // Cross-server raid battle results (owner 2026-10-03).
    // POST /api/raid-result { secret, result: RaidResultPayload }
    // Called by the attacker's server when the battle resolves.
    if (pathname === "/api/raid-result" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03): no configured secret, no service.
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        const result = body.result;
        if (!result?.targetColonyId || !result?.raidId) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "bad_payload" }));
          return;
        }
        const { findSaveByGameId, findSaveBySubColonyId, saveAccountSaves } = await import("./src/game/store");
        const { applyRaidResultToDefender } = await import("./src/game/raid-resolution.js");
        const { allianceOf } = await import("./src/game/war/alliances.js");
        // Indexed lookup (Nov 3 2026): the defender's save directly.
        // Sub-colony targets resolve to their OWNER's save (Nov 4 2026).
        const found =
          (await findSaveByGameId(result.targetColonyId)) ??
          (await findSaveBySubColonyId(result.targetColonyId));
        let delivered = false;
        let appliedLoot: unknown = undefined;
        let defenderLossesApplied: number | undefined = undefined;
        if (found) {
          const saves = found.saves;
          const state = saves.games[found.gameId] as any;
          // Apply the verdict to the defender's REAL state — real garrison
          // bleed, a symmetric loot deduction capped at what the colony
          // holds, the transaction record, and the mailbox report, all on
          // the applied numbers (defender-judged resolution, Nov 3 2026).
          // Idempotent: a re-delivered result returns the stored record.
          const applied = applyRaidResultToDefender(state, result, Date.now());
          appliedLoot = applied.appliedLoot;
          defenderLossesApplied = applied.defenderLossesApplied;
          // The fight is over — stand down the klaxon (defender + allies).
          if (state.raidAlarm?.raidId === result.raidId) state.raidAlarm = null;
          await saveAccountSaves(found.accountId, saves);
          const alliance = allianceOf(state, result.targetColonyId);
          const allyIds = new Set((alliance?.members ?? []).map((m: any) => m.colonyId));
          allyIds.delete(result.targetColonyId);
          for (const cid of [...allyIds]) {
            const mf = await findSaveByGameId(cid);
            if (!mf) continue;
            const ms = mf.saves.games[mf.gameId] as any;
            let changed = false;
            if (ms.raidAlarm?.raidId === result.raidId) { ms.raidAlarm = null; changed = true; }
            const ar = ms.worldMap?.incomingRaids?.find((r: any) => r.raidId === result.raidId);
            if (ar && !ar.resolved) { ar.resolved = true; changed = true; }
            if (changed) await saveAccountSaves(mf.accountId, mf.saves);
          }
          delivered = true;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, delivered, appliedLoot, defenderLossesApplied }));
      } catch (e: any) {
        console.error("[raid-result] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }
    // POST /api/ship-jump { secret, jump: ShipJumpPayload }
    // A piloted hull arriving from another world (space follow-ons
    // F3). The berth law is judged in raid-inbox's fileShipJump:
    // the named colony must exist here AND belong to the pilot's
    // own account — anything else is a clean delivered:false.
    if (pathname === "/api/ship-jump" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03): no configured secret, no service.
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        const { sanitizeShipJump } = await import("./src/game/ship-jump");
        const jump = sanitizeShipJump(body.jump);
        if (!jump) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "bad_payload" }));
          return;
        }
        const { fileShipJump } = await import("./src/game/raid-inbox");
        const filed = await fileShipJump(jump);
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, delivered: filed.delivered, error: filed.error }));
      } catch (e: any) {
        console.error("[ship-jump] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }
    // POST /api/oracle-standing { secret, accountId }
    // Six-server standing (unbound-ascension.md §2, oracle-standing-
    // wire.ts): a world asks "what is THIS account's Oracle standing
    // on YOUR soil?" and we answer about OURSELVES, from our own
    // store — the standing envelope and nothing else (met / favor /
    // level per Oracle, the title's state, the contribution score).
    // An account with no active colony here answers no_colony_here,
    // honestly. The answer is display-only on the asking side; it
    // never writes favor anywhere.
    if (pathname === "/api/oracle-standing" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03, uniform with every raid-wire
        // door): no configured secret, no service.
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        if (typeof body.accountId !== "string" || body.accountId.length === 0 || body.accountId.length > 128) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "bad_payload" }));
          return;
        }
        const { loadAccountSaves, saveAccountSaves } = await import("./src/game/store");
        const { oracleStandingAnswerFor } = await import("./src/game/oracle-standing-wire");
        const engine = await import("./src/game/engine");
        const saves = await loadAccountSaves(body.accountId);
        if (!saves || !saves.activeGameId || !saves.games[saves.activeGameId]) {
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, error: "no_colony_here" }));
          return;
        }
        // Read as the game itself reads: advance first (the Fall's
        // sweep and the season reconcile judge there), persist the
        // judged record, then answer from it.
        const active = saves.games[saves.activeGameId];
        engine.advance(active, Date.now());
        await saveAccountSaves(body.accountId, saves);
        const standing = oracleStandingAnswerFor(saves, body.accountId, Date.now());
        if (!standing) {
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, error: "no_colony_here" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, standing }));
      } catch (e: any) {
        console.error("[oracle-standing] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }
    // Cross-server world census (census.ts — raid infrastructure step 3:
    // target discovery, owner Nov 3 2026).
    // POST /api/world-census { secret }
    // A probing world asks "who is here?" and we answer about OURSELVES:
    // our real colonies at probe grade (presence, position, public
    // defenses). NEVER stores/depot, NEVER troop headcounts — the census
    // builder carries neither, and the answer is re-checked clean before
    // it leaves. The prober's probe report and map discovery are built
    // from this answer (api.ts collectProbeFn).
    if (pathname === "/api/world-census" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03, uniform with /api/raid-incoming
        // and /api/raid-result): no configured secret, no service. The
        // printed test default this endpoint was drafted against is GONE
        // — the addressing sweep deleted it; never reintroduce a fallback.
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        const { loadAllSaves } = await import("./src/game/store");
        const { buildWorldCensus, ownWorldId, censusIsClean } = await import("./src/game/census");
        const all = await loadAllSaves();
        const census = buildWorldCensus(all, ownWorldId(), Date.now());
        // Belt and braces: clean by construction, verified on the way
        // out — a dirty census must never leave this server.
        if (!censusIsClean(census)) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: "census_dirty" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, census }));
      } catch (e: any) {
        console.error("[world-census] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }
    // Cross-server raid grounding (defender-judged resolution, Nov 3 2026).
    // POST /api/raid-grounding { secret, raidId, targetColonyId }
    // Called by the attacker's server after touchdown, before the battle:
    // the DEFENDER's server answers with the fight's real inputs — its
    // own garrison and stores, read from its own save. It answers ONLY
    // for a raid it holds a filed, unresolved warning for (the launch
    // warning is the entitlement — no warning on file, no card), and it
    // changes nothing: the card is a read of real state, not a mutation.
    if (pathname === "/api/raid-grounding" && req.method === "POST") {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      try {
        const body = await readJsonBody(req);
        // FAIL CLOSED (owner 2026-11-03, uniform with its siblings —
        // rewired at the train rebase 2026-11-04: the grounding draft
        // still carried the printed test default; it is GONE).
        const expectedSecret = process.env.RAID_SHARED_SECRET;
        if (!expectedSecret) {
          res.statusCode = 503;
          res.end(JSON.stringify({ ok: false, error: "secret_not_configured" }));
          return;
        }
        if (body.secret !== expectedSecret) {
          res.statusCode = 403;
          res.end(JSON.stringify({ ok: false, error: "invalid_secret" }));
          return;
        }
        const { raidId, targetColonyId } = body as { raidId?: string; targetColonyId?: string };
        if (!raidId || !targetColonyId) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: "bad_payload" }));
          return;
        }
        const { findSaveByGameId, findSaveBySubColonyId } = await import("./src/game/store");
        const { buildDefenderCardForTarget } = await import("./src/game/raid-resolution.js");
        const found =
          (await findSaveByGameId(targetColonyId)) ??
          (await findSaveBySubColonyId(targetColonyId));
        if (!found) {
          // Definitive: no colony by that name answers on this world.
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, delivered: false, error: "target_not_found" }));
          return;
        }
        const state = found.saves.games[found.gameId] as any;
        const alert = (state.worldMap?.incomingRaids ?? []).find((r: any) => r.raidId === raidId);
        if (!alert || alert.resolved) {
          // Definitive: this world was never warned of that raid (or it
          // already resolved) — there is nothing to ground.
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, delivered: false, error: "no_raid_on_file" }));
          return;
        }
        const card = buildDefenderCardForTarget(state, targetColonyId, Date.now());
        if (!card) {
          // The save answered, but nothing real there answers the
          // target id (the place fell or changed hands since the
          // warning) — a definitive no, same as a missing colony.
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, delivered: false, error: "target_not_found" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, delivered: true, card }));
      } catch (e: any) {
        console.error("[raid-grounding] failed", e);
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: e?.message || "failed" }));
      }
      return;
    }
    // The Early Access beta signup (owner 2026-10-25) — the landing panel's
    // one POST, intercepted at the transport layer exactly like serve.ts.
    if (pathname === BETA_SIGNUP_PATH) {
      res.setHeader("cache-control", "no-store");
      // The portal hub's form posts here cross-origin (Nov 12 2026): the
      // CORS set is allowlisted to the portal origin only — every other
      // origin gets no headers and the browser blocks it, as before.
      const cors = betaSignupCorsHeaders(req.headers.origin);
      for (const [key, value] of Object.entries(cors)) res.setHeader(key, value);
      if (req.method === "OPTIONS") {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const webRes = betaSignupResponse(await handleBetaSignupRequest({ rawBody }));
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // The beta unsubscribe door (Nov 29 2026) — the mailed link's
    // landing, intercepted at the transport layer exactly like serve.ts.
    if (pathname === BETA_UNSUBSCRIBE_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "GET");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const search = new URL(req.url ?? "/", `https://${req.headers.host ?? "localhost"}`).search;
      const webRes = betaUnsubscribeResponse(await handleBetaUnsubscribeRequest({ search }));
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // The traffic counter (owner 2026-10-26) — the landing page's beacon,
    // intercepted at the transport layer exactly like serve.ts.
    if (pathname === HIT_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const webRes = hitResponse(await handleHitRequest({ rawBody }));
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // The server ticker (Nov 24 2026) — the clock for away saves.
    // POST /api/tick { secret } runs one strikes-only sweep of this
    // world's saves (game/ticker.ts). The handler owns the fail-closed
    // secret gate (503 unconfigured / 403 mismatch, the raid
    // endpoints' shape); this host only hands it the body + the
    // Authorization header, exactly like serve.ts.
    if (pathname === TICK_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const webRes = tickResponse(
        await handleTickRequest({
          rawBody,
          authorization: typeof req.headers.authorization === "string" ? req.headers.authorization : null,
        }),
      );
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // The owner readout (owner 2026-10-26) — traffic + the beta list. The
    // handler answers 404 without the OWNER_VIEW_KEY key; this host only
    // hands it the query param, exactly like serve.ts.
    if (pathname === OWNER_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "GET");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const url = new URL(req.url ?? "/", `https://${req.headers.host ?? "localhost"}`);
      const webRes = ownerResponse(await handleOwnerRequest({ key: url.searchParams.get("key") }));
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // Account recovery (Nov 6 2026) — the reset page a mailed link lands
    // on, and the owner's keyed recovery path, intercepted at the
    // transport layer exactly like serve.ts.
    if (pathname === RESET_PASSWORD_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "GET" && req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "GET, POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const url = new URL(req.url ?? "/", `https://${req.headers.host ?? "localhost"}`);
      let rawBody = "";
      if (req.method === "POST") {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        rawBody = Buffer.concat(chunks).toString("utf-8");
      }
      const webRes = resetPasswordResponse(
        await handleResetPasswordRequest({
          method: req.method,
          token: url.searchParams.get("token"),
          rawBody,
        })
      );
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    if (pathname === OWNER_RECOVERY_PATH) {
      res.setHeader("cache-control", "no-store");
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("allow", "POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const url = new URL(req.url ?? "/", `https://${req.headers.host ?? "localhost"}`);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const webRes = ownerRecoveryResponse(
        await handleOwnerRecoveryRequest({ key: url.searchParams.get("key"), rawBody })
      );
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    // The Xsolla webhook is intercepted at the transport layer, exactly like
    // serve.ts does: TanStack Start route files are not the seam for a route
    // that must read the UNPARSED body (the signature is over the exact bytes)
    // and answer with status codes rather than a page.
    if (pathname === XSOLLA_WEBHOOK_PATH) {
      if (req.method !== "POST") {
        res.statusCode = 405;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.setHeader("allow", "POST");
        res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const signatureHeader =
        typeof req.headers.authorization === "string"
          ? req.headers.authorization
          : null;
      const webRes = webhookResponse(
        await handleXsollaWebhookRequest({ rawBody, signatureHeader })
      );
      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(await webRes.text());
      return;
    }
    const webRes = await fetchHandler.fetch(toWebRequest(req));
    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => res.setHeader(key, value));
    if (webRes.body) {
      const reader = webRes.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
      }
    }
    res.end();
  } catch (error) {
    // Log the detail server-side (captured by the host's function logs); never
    // return a stack trace to the public visitor of the site.
    console.error("[team-site] SSR request failed", error);
    res.statusCode = 500;
    res.setHeader("content-type", "text/plain");
    res.end("Internal Server Error");
  }
}
