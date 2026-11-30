// beta-signup.test.ts — the Early Access list's pins (owner 2026-10-25).
//
// Two halves, like the health contract's:
//   1. BEHAVIOR — the handler, driven through its store seam (the webhook
//      route's test shape): normalize, first signup, dedupe returning the
//      same success, invalid input, malformed JSON, and a store failure
//      that must surface as a 500 — never a faked success.
//   2. WIRING — the path literal cannot drift between the route module and
//      the three hosts (serve.ts, vite.config.ts, vercel-entry.ts), and
//      the landing panel must POST to the very same path.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BETA_SIGNUP_ALLOWED_ORIGINS,
  BETA_SIGNUP_PATH,
  betaSignupCorsHeaders,
  handleBetaSignupRequest,
  normalizeBetaEmail,
} from "./beta-signup-route";
import { BETA_SIGNUP_PATH_CLIENT, betaSignupProbeUrl, betaSignupTarget } from "./beta-signup-target";
import { PORTAL_ORIGIN, PRODUCTION_ORIGIN } from "./site-origin";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function memoryStore() {
  const rows = new Map<string, number>();
  return {
    rows,
    add: async (email: string, createdAt: number) => {
      if (rows.has(email)) return { added: false };
      rows.set(email, createdAt);
      return { added: true };
    },
  };
}

describe("beta signup handler", () => {
  test("the path is the one the ads and the panel promise", () => {
    expect(BETA_SIGNUP_PATH).toBe("/api/beta-signup");
  });

  test("normalize trims, lowercases, and rejects non-emails", () => {
    expect(normalizeBetaEmail("  Foo@Bar.COM ")).toBe("foo@bar.com");
    expect(normalizeBetaEmail("plain-words")).toBe(null);
    expect(normalizeBetaEmail("a@b.c")).toBe(null);
    expect(normalizeBetaEmail("two words@example.com")).toBe(null);
    expect(normalizeBetaEmail("")).toBe(null);
    expect(normalizeBetaEmail(42)).toBe(null);
    expect(normalizeBetaEmail(undefined)).toBe(null);
  });

  test("a first signup stores the normalized email with its timestamp", async () => {
    const store = memoryStore();
    const res = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "  Foo@Bar.com " }),
      now: 1234,
      add: store.add,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(store.rows.get("foo@bar.com")).toBe(1234);
    expect(store.rows.size).toBe(1);
  });

  test("a repeat signup returns the same success and changes nothing", async () => {
    const store = memoryStore();
    await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "foo@bar.com" }),
      now: 111,
      add: store.add,
    });
    const res = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "FOO@bar.com" }),
      now: 222,
      add: store.add,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, already: true });
    // The FIRST timestamp stands — a dupe is not a fresh signup.
    expect(store.rows.get("foo@bar.com")).toBe(111);
    expect(store.rows.size).toBe(1);
  });

  test("invalid email and malformed JSON are 400s", async () => {
    const store = memoryStore();
    const bad = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "not-an-email" }),
      add: store.add,
    });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ ok: false, error: "invalid_email" });
    const missing = await handleBetaSignupRequest({ rawBody: JSON.stringify({}), add: store.add });
    expect(missing.status).toBe(400);
    const malformed = await handleBetaSignupRequest({ rawBody: "{oops", add: store.add });
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ ok: false, error: "bad_json" });
    expect(store.rows.size).toBe(0);
  });

  test("a store failure is a 500, never a faked success", async () => {
    const res = await handleBetaSignupRequest({
      rawBody: JSON.stringify({ email: "a@b.co" }),
      add: async () => {
        throw new Error("db down");
      },
    });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: "store_failure" });
  });
});

describe("beta signup wiring (the three hosts cannot drift)", () => {
  const read = (rel: string) => readFileSync(join(SITE_ROOT, rel), "utf-8");

  test("vite.config.ts repeats the literal and routes it in dev", () => {
    const vite = read("vite.config.ts");
    expect(vite.includes('const BETA_SIGNUP_PATH = "/api/beta-signup"')).toBe(true);
    expect(vite.includes("betaSignupDevRoute()")).toBe(true);
    expect(vite.includes('"/src/game/beta-signup-route.ts"')).toBe(true);
  });

  test("serve.ts answers on the shared constant", () => {
    const serve = read("serve.ts");
    expect(serve.includes("BETA_SIGNUP_PATH")).toBe(true);
    expect(serve.includes("handleBetaSignupRequest")).toBe(true);
    expect(serve.includes('from "./src/game/beta-signup-route"')).toBe(true);
  });

  test("vercel-entry.ts answers on the shared constant", () => {
    const entry = read("vercel-entry.ts");
    expect(entry.includes("BETA_SIGNUP_PATH")).toBe(true);
    expect(entry.includes("handleBetaSignupRequest")).toBe(true);
    expect(entry.includes('from "./src/game/beta-signup-route"')).toBe(true);
  });

  test("the landing panel POSTs through the target resolver", () => {
    const panel = read("src/components/BetaSignupPanel.tsx");
    expect(panel.includes("betaSignupTarget(IS_PORTAL_BUILD)")).toBe(true);
    expect(panel.includes('data-testid="beta-signup-panel"')).toBe(true);
    expect(panel.includes('data-testid="beta-signup-done"')).toBe(true);
    expect(panel.includes('data-testid="beta-signup-reconnecting"')).toBe(true);
  });
});

describe("the portal hub's cross-origin door (Nov 12 2026)", () => {
  test("the client-safe path copy cannot drift from the route's", () => {
    expect(BETA_SIGNUP_PATH_CLIENT).toBe(BETA_SIGNUP_PATH);
  });

  test("world builds post same-origin; the portal posts to production", () => {
    expect(betaSignupTarget(false)).toBe("/api/beta-signup");
    expect(betaSignupTarget(true)).toBe(`${PRODUCTION_ORIGIN}/api/beta-signup`);
    expect(betaSignupTarget(true)).toBe("https://theunboundgame.com/api/beta-signup");
  });

  test("only the portal build probes, and it probes production's health", () => {
    expect(betaSignupProbeUrl(false)).toBeNull();
    expect(betaSignupProbeUrl(true)).toBe("https://theunboundgame.com/api/health");
  });

  test("the allowlist is exactly the portal origin — never a wildcard", () => {
    expect(BETA_SIGNUP_ALLOWED_ORIGINS).toEqual([PORTAL_ORIGIN]);
    expect(BETA_SIGNUP_ALLOWED_ORIGINS).not.toContain("*");
  });

  test("the portal origin gets the full CORS set; everyone else gets none", () => {
    const headers = betaSignupCorsHeaders(PORTAL_ORIGIN);
    expect(headers["access-control-allow-origin"]).toBe(PORTAL_ORIGIN);
    expect(headers["access-control-allow-methods"]).toContain("POST");
    expect(headers["access-control-allow-methods"]).toContain("OPTIONS");
    expect(headers["access-control-allow-headers"]).toContain("content-type");
    expect(betaSignupCorsHeaders("https://evil.example.com")).toEqual({});
    expect(betaSignupCorsHeaders("https://theunboundgame.com")).toEqual({});
    expect(betaSignupCorsHeaders(null)).toEqual({});
    expect(betaSignupCorsHeaders(undefined)).toEqual({});
  });

  test("all three hosts answer the preflight with the shared CORS helper", () => {
    const read = (rel: string) => readFileSync(join(SITE_ROOT, rel), "utf-8");
    for (const host of ["vercel-entry.ts", "serve.ts", "vite.config.ts"]) {
      const src = read(host);
      expect(src.includes("betaSignupCorsHeaders")).toBe(true);
      expect(src.includes('"OPTIONS"')).toBe(true);
    }
  });
});
