// Tiny static server for the vehicle-loadout capture: serves the
// harness bundle from CAP_DIST and the game's painted art from
// SITE/public (the window/wheel fetch /art/... at absolute paths).
// Env: SITE, CAP_DIST, VITE_HOST, VITE_PORT.
import { existsSync, statSync } from "node:fs";
import path from "node:path";

const SITE = process.env.SITE;
const DIST = process.env.CAP_DIST;
const HOST = process.env.VITE_HOST || "127.0.0.3";
const PORT = Number(process.env.VITE_PORT || 4757);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png" };

Bun.serve({
  hostname: HOST,
  port: PORT,
  fetch(req) {
    const url = new URL(req.url);
    let file;
    if (url.pathname.startsWith("/art/")) file = path.join(SITE, "public", url.pathname);
    else if (url.pathname === "/") file = path.join(DIST, "flow-check", "vehicle-loadout-capture.html");
    else file = path.join(DIST, url.pathname);
    if (!existsSync(file) || !statSync(file).isFile()) return new Response("not found", { status: 404 });
    return new Response(Bun.file(file), { headers: { "content-type": TYPES[path.extname(file)] || "application/octet-stream" } });
  },
});
console.log(`vehicle capture server on http://${HOST}:${PORT} (dist ${DIST}, site ${SITE})`);
