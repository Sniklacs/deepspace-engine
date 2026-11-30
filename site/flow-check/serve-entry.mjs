// Flow Crew entry server — serves the BUILT site through the REAL
// vercel-entry handler, so the transport intercepts that only live in the
// wrapper (/api/seed, /api/raid-incoming, /api/raid-result,
// /api/world-census) exist in the local drive exactly as deployed.
// serve-dist.mjs cannot be used for cross-world proof: it runs the app
// bundle alone and none of those routes exist there.
//
// dist/client statics are answered first (on Vercel the platform serves
// them; render.func never sees them), everything else goes to the entry
// handler untouched.
//
// Usage: bun flow-check/serve-entry.mjs [port]
// DATA ISOLATION: the store falls back to <cwd>/data when DATABASE_URL is
// unset — run each world from its OWN scratch cwd so two local worlds
// never share saves. World identity + registry come from env
// (WORLD_ID / WORLD_NAME / RACE_LOCK / WORLD_REGISTRY_JSON), exactly as
// on a deployment.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const SITE = new URL("..", import.meta.url).pathname;
const CLIENT = join(SITE, "dist", "client");
const PORT = Number(process.argv[2] || process.env.FLOW_PORT || 4611);

if (!existsSync(join(SITE, "dist", "server", "server.js"))) {
  console.error("[entry-serve] no dist build — run `bun x vite build` first");
  process.exit(2);
}
const handler = (await import(join(SITE, "vercel-entry.ts"))).default;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".txt": "text/plain; charset=utf-8",
};

const NOOP_SW = "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));\n";

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://127.0.0.1");
  if (pathname === "/sw.js") {
    res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" });
    res.end(NOOP_SW);
    return;
  }
  if (pathname !== "/") {
    const file = normalize(join(CLIENT, pathname));
    if (file.startsWith(CLIENT) && existsSync(file) && statSync(file).isFile()) {
      res.writeHead(200, {
        "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
        "cache-control": "no-cache",
      });
      res.end(readFileSync(file));
      return;
    }
  }
  handler(req, res);
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`[entry-serve] world=${process.env.WORLD_ID ?? "?"} on http://127.0.0.1:${PORT} cwd=${process.cwd()}`);
});
