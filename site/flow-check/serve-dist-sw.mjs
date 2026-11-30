// LOAD-STABILITY VARIANT of serve-dist.mjs — identical transport, ONE
// change of intent: /sw.js is answered with the REAL worker from the built
// dist (public/sw.js), its @@BUILD@@ token stamped with FLOW_SW_BUILD
// (default "loadstab1"), because this crew's whole question is how the
// production shell behaves across repeated launches on a weak phone —
// the stock serve-dist's no-op worker would hide exactly that. Flip
// FLOW_SW_BUILD between campaigns to simulate a fresh deploy landing
// mid-sequence (a new worker, a wholesale asset-cache eviction).
//
// Flow Crew dist server — serves the BUILT site (dist/) on the flow port.
// Why not serve.ts: that file owns port 3000 (the published preview) and
// frees the port by killing whoever holds it. The flow crew never touches
// another crew's server. This is the same static-first + SSR-fallback
// transport, on our own port.
// Usage: bun flow-check/serve-dist.mjs [port]   (default FLOW_PORT or 4517)
//
// /api/health: on a real deployment this route lives in the Vercel
// wrapper (vercel-entry.ts), NOT in the app bundle this server runs — so
// without help, the game's own portal monitor pings this server, gets
// the SSR 404, and reports the world DOWN (the founding stall's second
// lock). Below is the wrapper route's contract mirrored for the local
// deployment: identity from the same env the deployment build exports
// (WORLD_ID / WORLD_NAME / RACE_LOCK), status "up" because this server
// is the deployment and it is answering, counts omitted rather than
// invented (the portal parser tolerates their absence).
import { existsSync } from "node:fs";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const SITE = new URL("..", import.meta.url).pathname;
// FLOW_CHDIR_SITE (belt-window drive, Nov 11 2026): the game store
// resolves its data dir from process.cwd(); a harness that spawns
// this server from another cwd would strand every save outside the
// site tree. Opt-in: drives that need the seed's file floor set it.
if (process.env.FLOW_CHDIR_SITE === "1") process.chdir(SITE);
// FLOW_API_LOG (belt-window drive, Nov 11 2026): append one line per
// API write request so a drive can prove WHICH store verbs reached
// the server and which files the store landed — the seed step's
// file floor is only honest if the account/save verbs visibly fired.
const API_LOG = process.env.FLOW_API_LOG || "";
function apiLog(line) {
  if (!API_LOG) return;
  try { fs.appendFileSync(API_LOG, line + "\n"); } catch {}
}
const CLIENT = `${SITE}dist/client`;
const PORT = Number(process.argv[2] || process.env.FLOW_PORT || 4517);

if (!existsSync(`${SITE}dist/server/server.js`)) {
  console.error("[flow-serve] no dist build — run `bun x vite build` first");
  process.exit(2);
}
const handler = (await import(`${SITE}dist/server/server.js`)).default;

const REAL_SW = (() => {
  try {
    const raw = fs.readFileSync(CLIENT + "/sw.js", "utf8");
    return raw.split("@@BUILD@@").join(process.env.FLOW_SW_BUILD || "loadstab1");
  } catch {
    return "";
  }
})();

const HEALTH = (() => {
  let serverBuild = "local";
  try { serverBuild = execSync("git rev-parse --short HEAD", { cwd: SITE }).toString().trim(); } catch {}
  return {
    status: "up",
    // `surface` mirrors the wrapper contract exactly (Nov 12 2026 portal
    // rebuild): the portal build answers "portal", world builds "world".
    surface: process.env.WORLD_ID === "portal" ? "portal" : "world",
    worldId: process.env.WORLD_ID || "watchers-beta",
    worldName: process.env.WORLD_NAME || "The Shattered Academies",
    raceLock: process.env.RACE_LOCK || "watchers",
    accepting: process.env.WORLD_ACCEPTING !== "0",
    serverBuild,
  };
})();

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  // LOAD-STABILITY: the stock 10 s idle timeout severs a throttled weak-
  // phone download mid-file — a rig artifact production (Vercel) does not
  // have. 240 s lets a 200 KB/s client finish the biggest chunk.
  idleTimeout: 240,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/sw.js") {
      return new Response(REAL_SW, { headers: { "content-type": "application/javascript", "cache-control": "no-cache" } });
    }
    if (pathname === "/api/health") {
      const headers = {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Max-Age": "86400",
      };
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
      return new Response(JSON.stringify({ ...HEALTH, timestamp: new Date().toISOString() }), { headers });
    }
    if (pathname !== "/") {
      const file = Bun.file(CLIENT + pathname);
      if (await file.exists()) {
        // Mirror production's cacheHeaders (serve.ts): fingerprinted build
        // output is immutable for a year; art/audio/icons ride a 1-hour HTTP
        // cache. serve-dist's flat no-cache would make this rig harsher
        // than the phone's reality on every repeat launch.
        const cc = pathname.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : "public, max-age=3600";
        return new Response(file, { headers: { "cache-control": cc } });
      }
    }
    if (API_LOG && req.method !== "GET" && req.method !== "OPTIONS" && (pathname.startsWith("/api/") || pathname.startsWith("/_serverFn/"))) {
      const verb = pathname.startsWith("/_serverFn/") ? "_serverFn" : (pathname.split("/").filter(Boolean).slice(-1)[0] || pathname);
      const before = (() => { try { return fs.readdirSync(path.join(SITE, "data", "saves")).length; } catch { return -1; } })();
      const res = await handler.fetch(req);
      const after = (() => { try { return fs.readdirSync(path.join(SITE, "data", "saves")).length; } catch { return -1; } })();
      apiLog(`${req.method} ${verb} -> ${res.status} · saves ${before}->${after} · cwd=${process.cwd()}`);
      return res;
    }
    return handler.fetch(req);
  },
});
console.log(`[flow-serve] dist on http://127.0.0.1:${PORT}`);
