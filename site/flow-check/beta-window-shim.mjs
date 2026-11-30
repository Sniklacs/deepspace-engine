// beta-window-shim.mjs — the beta-window drive's backend seam.
//
// WHY THIS EXISTS: POST /api/beta-signup is answered by the HOSTS
// (serve.ts, the vite dev middleware, vercel-entry.ts) — never by the
// app bundle, exactly like /api/health. The flow dist server therefore
// 404s it, and the panel's honest "Something went wrong" is all a dist
// drive can ever see. This shim sits between the TLS front and
// serve-dist: it answers /api/beta-signup by running the REAL handler
// (src/game/beta-signup-route.ts) through its documented store seam
// with an in-memory store — the same seam beta-signup.test.ts drives —
// and proxies every other request to the dist server untouched.
//
// Usage: bun flow-check/beta-window-shim.mjs [shimPort] [distPort]
import {
  BETA_SIGNUP_PATH,
  betaSignupCorsHeaders,
  betaSignupResponse,
  handleBetaSignupRequest,
} from "../src/game/beta-signup-route.ts";

const SHIM_PORT = Number(process.argv[2] || 4738);
const DIST_PORT = Number(process.argv[3] || 4737);

const rows = new Map();
const add = async (email, createdAt) => {
  if (rows.has(email)) return { added: false };
  rows.set(email, createdAt);
  return { added: true };
};

Bun.serve({
  port: SHIM_PORT,
  hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === BETA_SIGNUP_PATH) {
      const cors = betaSignupCorsHeaders(req.headers.get("origin"));
      if (req.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...cors, "cache-control": "no-store" } });
      }
      if (req.method === "POST") {
        const rawBody = await req.text();
        const result = await handleBetaSignupRequest({ rawBody, add });
        const res = betaSignupResponse(result);
        for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
        return res;
      }
      return new Response(null, { status: 405, headers: { "cache-control": "no-store" } });
    }
    // Everything else: the dist server, untouched.
    const target = `http://127.0.0.1:${DIST_PORT}${url.pathname}${url.search}`;
    const headers = new Headers(req.headers);
    headers.delete("host");
    const init = { method: req.method, headers, redirect: "manual" };
    if (req.method !== "GET" && req.method !== "HEAD") init.body = await req.arrayBuffer();
    const res = await fetch(target, init);
    return new Response(res.body, { status: res.status, headers: res.headers });
  },
});
console.log(`[beta-window-shim] :${SHIM_PORT} → dist :${DIST_PORT}, ${BETA_SIGNUP_PATH} via the real handler (in-memory store seam)`);
