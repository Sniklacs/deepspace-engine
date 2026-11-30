import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

/**
 * THE XSOLLA WEBHOOK, ON THE DEV SERVER.
 *
 * `serve.ts` owns this route in the published build; the dev server is a
 * different HTTP server and would otherwise answer 404 for the URL we hand
 * Xsolla, which makes the one thing that must work in production the one thing
 * that cannot be tested before it does. This middleware gives the dev host the
 * same handler, so a delivery can be replayed against the local (or the
 * published -dev) host byte for byte.
 *
 * The path literal is repeated here because a Vite config cannot import app
 * modules at load time; `payments-tests` pins this string to
 * XSOLLA_WEBHOOK_PATH in webhook-route.ts, so the two cannot drift apart.
 *
 * The handler is loaded through `ssrLoadModule` (Vite's own server-side module
 * loader) rather than a static import: the app module imports the game store,
 * which is a runtime concern of the request, not of the config.
 */
const XSOLLA_WEBHOOK_PATH = "/api/dse-xsolla-webhook";
const XSOLLA_WEBHOOK_MODULE = "/src/game/payments/webhook-route.ts";

/**
 * THE EARLY ACCESS BETA SIGNUP, ON THE DEV SERVER (owner 2026-10-25).
 * Same reasoning as the webhook above: serve.ts owns this route in the
 * published build, so the dev host gets the same handler or the landing
 * panel's one POST can never be tested before it matters. The path literal
 * is repeated because the config cannot import app modules at load time;
 * `beta-signup.test.ts` pins it to BETA_SIGNUP_PATH in beta-signup-route.ts.
 */
const BETA_SIGNUP_PATH = "/api/beta-signup";
const BETA_SIGNUP_MODULE = "/src/game/beta-signup-route.ts";

/**
 * THE BETA UNSUBSCRIBE DOOR, ON THE DEV SERVER (Nov 29 2026). Same
 * reasoning as the signup above: serve.ts owns this route in the
 * published build, so the dev host gets the same handler or a mailed
 * unsubscribe link can never be tested before it matters. The path
 * literal is repeated for the same reason; `beta-mail.test.ts` pins it
 * to BETA_UNSUBSCRIBE_PATH in beta-unsubscribe-route.ts.
 */
const BETA_UNSUBSCRIBE_PATH = "/api/beta-unsubscribe";
const BETA_UNSUBSCRIBE_MODULE = "/src/game/beta-unsubscribe-route.ts";

/**
 * THE TRAFFIC COUNTER + OWNER READOUT, ON THE DEV SERVER (owner
 * 2026-10-26). Same reasoning as the signup above: serve.ts owns these
 * routes in the published build, so the dev host gets the same handlers.
 * The path literals are repeated because the config cannot import app
 * modules at load time; `hit-route.test.ts` / `owner-route.test.ts` pin
 * them to HIT_PATH / OWNER_PATH in their route modules.
 */
const HIT_PATH = "/api/hit";
const HIT_MODULE = "/src/game/hit-route.ts";
const OWNER_PATH = "/owner";
const OWNER_MODULE = "/src/game/owner-route.ts";

/**
 * ACCOUNT RECOVERY, ON THE DEV SERVER (Nov 6 2026). Same reasoning as
 * the readout above: serve.ts owns these routes in the published build,
 * so the dev host gets the same handlers. The path literals are
 * repeated because the config cannot import app modules at load time;
 * the recovery test suites pin them to RESET_PASSWORD_PATH /
 * OWNER_RECOVERY_PATH in their route modules.
 */
const RESET_PASSWORD_PATH = "/reset-password";
const RESET_PASSWORD_MODULE = "/src/game/reset-route.ts";
const OWNER_RECOVERY_PATH = "/owner-recover";
const OWNER_RECOVERY_MODULE = "/src/game/owner-recovery-route.ts";

function resetPasswordDevRoute(): Plugin {
  return {
    name: "deepspace-reset-password",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== RESET_PASSWORD_PATH) return next();
        if (req.method !== "GET" && req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
          return;
        }
        try {
          let rawBody = "";
          if (req.method === "POST") {
            const chunks: Buffer[] = [];
            for await (const chunk of req) chunks.push(chunk as Buffer);
            rawBody = Buffer.concat(chunks).toString("utf8");
          }
          const mod = (await server.ssrLoadModule(RESET_PASSWORD_MODULE)) as {
            handleResetPasswordRequest: (input: {
              method: string;
              token?: string | null;
              rawBody?: string;
            }) => Promise<{ status: number; html: string | null }>;
            resetPasswordResponse: (result: { status: number; html: string | null }) => Response;
          };
          const result = await mod.handleResetPasswordRequest({
            method: req.method ?? "GET",
            token: url.searchParams.get("token"),
            rawBody,
          });
          const webRes = mod.resetPasswordResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev reset-password]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function ownerRecoveryDevRoute(): Plugin {
  return {
    name: "deepspace-owner-recovery",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== OWNER_RECOVERY_PATH) return next();
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
          return;
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const rawBody = Buffer.concat(chunks).toString("utf8");
          const mod = (await server.ssrLoadModule(OWNER_RECOVERY_MODULE)) as {
            handleOwnerRecoveryRequest: (input: {
              key: string | null;
              rawBody: string;
            }) => Promise<{ status: number; body: Record<string, unknown> | null }>;
            ownerRecoveryResponse: (result: {
              status: number;
              body: Record<string, unknown> | null;
            }) => Response;
          };
          const result = await mod.handleOwnerRecoveryRequest({
            key: url.searchParams.get("key"),
            rawBody,
          });
          const webRes = mod.ownerRecoveryResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev owner-recover]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function hitDevRoute(): Plugin {
  return {
    name: "deepspace-hit",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== HIT_PATH) return next();
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const rawBody = Buffer.concat(chunks).toString("utf8");
        try {
          const mod = (await server.ssrLoadModule(HIT_MODULE)) as {
            handleHitRequest: (input: { rawBody: string }) => Promise<{
              status: number;
              body: Record<string, unknown> | null;
            }>;
            hitResponse: (result: { status: number; body: Record<string, unknown> | null }) => Response;
          };
          const result = await mod.handleHitRequest({ rawBody });
          const webRes = mod.hitResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev hit]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function ownerDevRoute(): Plugin {
  return {
    name: "deepspace-owner",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== OWNER_PATH) return next();
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
          return;
        }
        try {
          const mod = (await server.ssrLoadModule(OWNER_MODULE)) as {
            handleOwnerRequest: (input: { key: string | null }) => Promise<{
              status: number;
              html: string | null;
            }>;
            ownerResponse: (result: { status: number; html: string | null }) => Response;
          };
          const result = await mod.handleOwnerRequest({ key: url.searchParams.get("key") });
          const webRes = mod.ownerResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev owner]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function betaSignupDevRoute(): Plugin {
  return {
    name: "deepspace-beta-signup",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== BETA_SIGNUP_PATH) return next();
        try {
          const mod = (await server.ssrLoadModule(BETA_SIGNUP_MODULE)) as {
            handleBetaSignupRequest: (input: { rawBody: string }) => Promise<{
              status: number;
              body: Record<string, unknown> | null;
            }>;
            betaSignupResponse: (result: { status: number; body: Record<string, unknown> | null }) => Response;
            betaSignupCorsHeaders: (origin: string | null | undefined) => Record<string, string>;
          };
          // The portal hub posts cross-origin (Nov 12 2026) — same
          // allowlisted CORS set as the production hosts.
          const cors = mod.betaSignupCorsHeaders(req.headers.origin);
          for (const [key, value] of Object.entries(cors)) res.setHeader(key, value);
          if (req.method === "OPTIONS") {
            res.statusCode = 204;
            res.end();
            return;
          }
          if (req.method !== "POST") {
            res.statusCode = 405;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
            return;
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const rawBody = Buffer.concat(chunks).toString("utf8");
          const result = await mod.handleBetaSignupRequest({ rawBody });
          const webRes = mod.betaSignupResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev beta-signup]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function betaUnsubscribeDevRoute(): Plugin {
  return {
    name: "deepspace-beta-unsubscribe",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== BETA_UNSUBSCRIBE_PATH) return next();
        try {
          const mod = (await server.ssrLoadModule(BETA_UNSUBSCRIBE_MODULE)) as {
            handleBetaUnsubscribeRequest: (input: { search: string }) => Promise<{
              status: number;
              html: string;
            }>;
            betaUnsubscribeResponse: (result: { status: number; html: string }) => Response;
          };
          if (req.method !== "GET") {
            res.statusCode = 405;
            res.setHeader("content-type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
            return;
          }
          const result = await mod.handleBetaUnsubscribeRequest({ search: url.search });
          const webRes = mod.betaUnsubscribeResponse(result);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await webRes.text());
        } catch (err) {
          console.error("[dev beta-unsubscribe]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

function xsollaWebhookDevRoute(): Plugin {
  return {
    name: "deepspace-xsolla-webhook",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname !== XSOLLA_WEBHOOK_PATH) return next();
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
          return;
        }
        // The RAW body, exactly as it arrived: the signature is over these bytes.
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const header = req.headers["authorization"];
        try {
          const mod = (await server.ssrLoadModule(XSOLLA_WEBHOOK_MODULE)) as {
            handleXsollaWebhookRequest: (input: { rawBody: string; signatureHeader: string | null }) => Promise<{
              status: number;
              body: Record<string, unknown> | null;
            }>;
          };
          const result = await mod.handleXsollaWebhookRequest({
            rawBody,
            signatureHeader: typeof header === "string" ? header : null,
          });
          res.statusCode = result.status;
          res.setHeader("cache-control", "no-store");
          if (result.body === null) {
            // Xsolla asks for an empty 204 on success/ignored.
            res.end();
            return;
          }
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify(result.body));
        } catch (err) {
          // A broken dev-time module must not look like an Xsolla problem.
          console.error("[dev xsolla-webhook]", err);
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: false, error: "dev_route_failure" }));
        }
      });
    },
  };
}

export default defineConfig({
  // Per-world identity baked at build time for the client bundle.
  // The server (SSR/functions) reads process.env at runtime; the client gets
  // these literals. Set WORLD_ID etc. in the build env.
  define: {
    __WORLD_ENV__: JSON.stringify({
      WORLD_ID: process.env.WORLD_ID,
      WORLD_NAME: process.env.WORLD_NAME,
      RACE_LOCK: process.env.RACE_LOCK,
      WORLD_TAGLINE: process.env.WORLD_TAGLINE,
      DEBUG_WORLD: process.env.DEBUG_WORLD,
      // Optional explicit origin override for the share head (og:url /
      // canonical — see src/game/site-origin.ts). Unset on every current
      // surface: the origin is derived from WORLD_ID there.
      SITE_ORIGIN: process.env.SITE_ORIGIN,
    }),
  },
  server: {
    port: 3000,
    host: true,
    // The site is reverse-proxied behind <label>.<PUBLIC_SITE_DOMAIN>; the proxy
    // masks the Host to localhost:3000, but accept any host so a dev server never
    // rejects a proxied request with "Blocked request".
    allowedHosts: true,
    // The dev server is reachable through the TLS proxy, so the HMR websocket
    // must dial back on 443, not the dev port. If the socket can't connect,
    // pages still serve — hot reload degrades, never breaks.
    hmr: { clientPort: 443 },
    // The dev server can serve source files; never let it serve local secrets,
    // and never let it serve anything outside the site dir. Gotchas this list
    // encodes: a custom `deny` REPLACES Vite's defaults (so .git must be
    // restated), patterns containing "/" match the ABSOLUTE path (so dir
    // patterns need a leading **/), and `allow` left to its default widens to
    // the nearest workspace root — a stray .git or workspaces package.json in
    // /home/team/shared would expose the whole shared dir.
    fs: {
      strict: true,
      allow: [import.meta.dirname],
      deny: [".env", ".env.*", "*.{crt,pem,key}", "**/.run/**", "**/.git/**"],
    },
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({
      projects: ["./tsconfig.json"],
    }),
    tanstackStart(),
    viteReact(),
    xsollaWebhookDevRoute(),
    betaSignupDevRoute(),
    betaUnsubscribeDevRoute(),
    hitDevRoute(),
    ownerDevRoute(),
    resetPasswordDevRoute(),
    ownerRecoveryDevRoute(),
  ],
});
