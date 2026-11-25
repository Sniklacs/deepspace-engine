// serve.ts — bench static server (bun). Serves the bench page + bundle
// from this dir, the game's public/ tree at / (art + audio paths resolve
// exactly as the game resolves them), and accepts result uploads:
//   POST /__shot?name=X   → bench-results/X.png   (worktree root)
//   POST /__result?name=X → bench-results/X.json

import { join } from "node:path";
import { mkdirSync } from "node:fs";

const benchDir = import.meta.dir;
const siteDir = join(benchDir, "..", "..");
const publicDir = join(siteDir, "public");
const resultsDir = join(benchDir, "..", "..", "..", "bench-results");
mkdirSync(resultsDir, { recursive: true });

const PORT = Number(process.env.BENCH_PORT || 8931);

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname);
    if (req.method === "POST" && (path === "/__shot" || path === "/__result")) {
      const name = (url.searchParams.get("name") || "unnamed").replace(/[^a-zA-Z0-9._-]/g, "_");
      const ext = path === "/__shot" ? "png" : "json";
      await Bun.write(join(resultsDir, `${name}.${ext}`), await req.arrayBuffer());
      return new Response("ok");
    }
    if (path.startsWith("/bench/spryte/")) {
      const f = Bun.file(join(benchDir, path.slice("/bench/spryte/".length)));
      if (await f.exists()) return new Response(f);
      return new Response("not found", { status: 404 });
    }
    const f = Bun.file(join(publicDir, path));
    if (await f.exists()) return new Response(f);
    return new Response("not found", { status: 404 });
  },
});
console.log(`spryte bench server on http://127.0.0.1:${PORT}/bench/spryte/index.html`);
