// grays-census-standin.mjs — the far world for the solo-flight
// drive (Nov 13 2026). A REAL second world would be a second full
// deployment; what the probe actually consumes cross-world is one
// answer: POST /api/world-census. This stand-in serves exactly
// that answer from the tree's own census builder (buildWorldCensus
// over zero saves — holderCount 0, no colonies, and the world's
// site list, which comes from the standing zone catalog, not from
// saves). WORLD_ID=grays-world is read by ownWorldId(), so the
// census answers AS the Grays' world. Auth: the drive's instance A
// sends the shared raid secret in the body like the real client;
// the stand-in accepts it the way the real handler does (present +
// equal to its own env secret).
import { buildWorldCensus } from "../src/game/census.ts";

const PORT = Number(process.env.GRAYS_CENSUS_PORT || 4817);
const HOST = process.env.FLOW_BIND_IP || "127.0.0.108";
const SECRET = process.env.RAID_SHARED_SECRET || "";

const server = Bun.serve({
  hostname: HOST,
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/api/world-census") {
      let secret = "";
      try { secret = (await req.json())?.secret ?? ""; } catch {}
      if (!SECRET || secret !== SECRET) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      // The wire shape the real handler answers and fetchWorldCensus
      // reads: { ok, census }.
      return Response.json({ ok: true, census: buildWorldCensus([], process.env.WORLD_ID || "grays-world", Date.now()) });
    }
    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, worldId: process.env.WORLD_ID || "grays-world", surface: "census-standin" });
    }
    return new Response("not found", { status: 404 });
  },
});
console.log(`[grays-census] answering as ${process.env.WORLD_ID || "grays-world"} on http://${HOST}:${server.port}`);
