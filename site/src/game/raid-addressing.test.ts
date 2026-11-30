// Cross-world addressing + shared-key pins — owner 2026-11-03.
// Infrastructure steps 1–2: every world addressable, and cross-server
// raid auth that FAILS CLOSED without a configured RAID_SHARED_SECRET
// (the printed test default is gone). Same-world delivery must not
// depend on the secret at all.

import { describe, test, expect, beforeEach } from "bun:test";
import { EMPTY_RAID_LOOT } from "./raids";
import {
  serverRegistry,
  serverUrlFor,
  raidSharedSecret,
  resetServerRegistryCache,
} from "./server-registry";
import { deliverRaidWarning, deliverRaidResult, fetchWorldCensus } from "./raid-delivery";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fileIncomingRaid, fileRaidResult } from "./raid-inbox";
import { WORLD_CONFIG } from "./world-config";
import type { IncomingRaidPayload, RaidResultPayload } from "./raid-protocol";

const EXPECTED: Record<string, string> = {
  "watchers-world": "https://the-unbound-chi.vercel.app",
  "watchers-beta": "https://the-unbound-chi.vercel.app",
  "draconians-world": "https://the-unbound-draconians.vercel.app",
  "grays-world": "https://the-unbound-grays.vercel.app",
  "nephilim-world": "https://the-unbound-nephilim.vercel.app",
  "anunnaki-world": "https://the-unbound-anunnaki.vercel.app",
  "ashtar-world": "https://the-unbound-ashtar.vercel.app",
};

const ENV_KEYS = ["WORLD_REGISTRY_JSON", "RAID_SHARED_SECRET"];
const ORIGINAL_ENV: Record<string, string | undefined> = {};
for (const k of ENV_KEYS) ORIGINAL_ENV[k] = process.env[k];

/** Restore the process env to what it was before this file ran, and drop
 *  the registry cache so the next read re-reads env. (The bundled bun:test
 *  types lack afterEach; env hygiene is done via beforeEach + finally.) */
function restoreEnv() {
  for (const k of ENV_KEYS) {
    if (ORIGINAL_ENV[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL_ENV[k];
  }
  resetServerRegistryCache();
}

beforeEach(() => {
  restoreEnv();
  for (const k of ENV_KEYS) delete process.env[k];
  resetServerRegistryCache();
});

function warningPayload(targetColonyId = "colony-nowhere"): IncomingRaidPayload {
  return {
    raidId: "raid-pin-1",
    attackerWorldId: "draconians-world",
    attackerWorldName: "The Ashen Wastes",
    attackerNames: ["Pin Tester"],
    targetColonyId,
    targetOwnerName: "Nobody",
    shipCount: 1,
    shipClasses: [],
    troopCount: 10,
    landsAt: Date.now() + 60_000,
    launchedAt: Date.now(),
  };
}

function resultPayload(targetColonyId = "colony-nowhere"): RaidResultPayload {
  return {
    raidId: "raid-pin-1",
    attackerWorldId: "draconians-world",
    attackerNames: ["Pin Tester"],
    targetColonyId,
    won: false,
    attackerLosses: 0,
    defenderLosses: 0,
    lootTaken: { ...EMPTY_RAID_LOOT },
    resolvedAt: Date.now(),
  };
}

/** Replace global fetch with a recorder; returns the calls + restore fn. */
function stubFetch(status = 200) {
  const calls: Array<{ url: string; body: any }> = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init?.body ?? "{}") });
    return new Response(JSON.stringify({ ok: true, delivered: true }), { status });
  }) as any;
  return { calls, restore: () => { globalThis.fetch = orig; } };
}

describe("server registry — every world addressable", () => {
  test("all seven worlds resolve to their real deployment URLs", () => {
    for (const [worldId, url] of Object.entries(EXPECTED)) {
      expect(serverUrlFor(worldId)).toBe(url);
    }
    expect(serverRegistry().length).toBeGreaterThan(6);
  });

  test("an unknown world still resolves to null (no invented address)", () => {
    expect(serverUrlFor("atlantis-world")).toBeNull();
  });

  test("WORLD_REGISTRY_JSON overrides one world and keeps the built-ins", () => {
    process.env.WORLD_REGISTRY_JSON = JSON.stringify([
      { worldId: "grays-world", url: "https://example.invalid", raceLock: "grays" },
    ]);
    resetServerRegistryCache();
    try {
      expect(serverUrlFor("grays-world")).toBe("https://example.invalid");
      // The rest of the built-in registry survives the override.
      expect(serverUrlFor("ashtar-world")).toBe(EXPECTED["ashtar-world"]);
      expect(serverUrlFor("draconians-world")).toBe(EXPECTED["draconians-world"]);
    } finally {
      restoreEnv();
    }
  });
});

describe("raid shared secret — fail closed", () => {
  test("no env → null (the printed test default is gone)", () => {
    expect(raidSharedSecret()).toBeNull();
  });

  test("env set → the configured value", () => {
    process.env.RAID_SHARED_SECRET = "pin-test-secret";
    try {
      expect(raidSharedSecret()).toBe("pin-test-secret");
    } finally {
      restoreEnv();
    }
  });

  test("cross-server warning refuses to send without a secret", async () => {
    const { calls, restore } = stubFetch();
    try {
      const res = await deliverRaidWarning("grays-world", warningPayload());
      expect(res.ok).toBe(false);
      expect(res.error).toBe("secret_not_configured");
      expect(calls.length).toBe(0); // nothing left this server
    } finally {
      restore();
    }
  });

  test("cross-server result refuses to send without a secret", async () => {
    const { calls, restore } = stubFetch();
    try {
      const res = await deliverRaidResult("grays-world", resultPayload());
      expect(res.ok).toBe(false);
      expect(res.error).toBe("secret_not_configured");
      expect(calls.length).toBe(0);
    } finally {
      restore();
    }
  });

  test("cross-server warning sends with the configured secret", async () => {
    process.env.RAID_SHARED_SECRET = "pin-test-secret";
    const { calls, restore } = stubFetch();
    try {
      const res = await deliverRaidWarning("grays-world", warningPayload());
      expect(res.ok).toBe(true);
      expect(calls.length).toBe(1);
      expect(calls[0].url).toBe("https://the-unbound-grays.vercel.app/api/raid-incoming");
      expect(calls[0].body.secret).toBe("pin-test-secret");
      expect(calls[0].body.raid.raidId).toBe("raid-pin-1");
    } finally {
      restore();
      restoreEnv();
    }
  });

  test("cross-server result posts to the right world with the secret", async () => {
    process.env.RAID_SHARED_SECRET = "pin-test-secret";
    const { calls, restore } = stubFetch();
    try {
      const res = await deliverRaidResult("nephilim-world", resultPayload());
      expect(res.ok).toBe(true);
      expect(calls[0].url).toBe("https://the-unbound-nephilim.vercel.app/api/raid-result");
      expect(calls[0].body.secret).toBe("pin-test-secret");
    } finally {
      restore();
      restoreEnv();
    }
  });
});

describe("same-world delivery — no secret, no HTTP", () => {
  test("warning files locally with NO secret configured and no fetch", async () => {
    const { calls, restore } = stubFetch();
    try {
      // Target colony does not exist in this (empty) test store: the inbox
      // scans and reports no delivery, but the delivery itself succeeds —
      // exactly the HTTP 200 semantics, without any secret or network.
      const res = await deliverRaidWarning(WORLD_CONFIG.worldId, warningPayload());
      expect(res.ok).toBe(true);
      expect(calls.length).toBe(0);
    } finally {
      restore();
    }
  });

  test("result files locally with NO secret configured and no fetch", async () => {
    const { calls, restore } = stubFetch();
    try {
      const res = await deliverRaidResult(WORLD_CONFIG.worldId, resultPayload());
      expect(res.ok).toBe(true);
      expect(calls.length).toBe(0);
    } finally {
      restore();
    }
  });

  test("inbox reports delivered:false for an unknown colony (no invention)", async () => {
    expect((await fileIncomingRaid(warningPayload())).delivered).toBe(false);
    expect((await fileRaidResult(resultPayload())).delivered).toBe(false);
  });
});

describe("world census — fail closed (named check, train rebase 2026-11-04)", () => {
  test("outbound census refuses to send without a secret", async () => {
    const { calls, restore } = stubFetch();
    try {
      const res = await fetchWorldCensus("grays-world");
      expect(res.ok).toBe(false);
      expect(res.error).toBe("secret_not_configured");
      expect(calls.length).toBe(0); // nothing left this server
    } finally {
      restore();
    }
  });

  test("outbound census sends the configured secret to the census endpoint", async () => {
    process.env.RAID_SHARED_SECRET = "pin-test-secret";
    const calls: Array<{ url: string; body: any }> = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init?.body ?? "{}") });
      return new Response(
        JSON.stringify({
          ok: true,
          census: { worldId: "grays-world", takenAt: 1, holderCount: 0, colonies: [] },
        }),
        { status: 200 },
      );
    }) as any;
    try {
      const res = await fetchWorldCensus("grays-world");
      expect(res.ok).toBe(true);
      expect(calls.length).toBe(1);
      expect(calls[0].url).toBe("https://the-unbound-grays.vercel.app/api/world-census");
      expect(calls[0].body.secret).toBe("pin-test-secret");
    } finally {
      globalThis.fetch = orig;
      restoreEnv();
    }
  });

  test("the /api/world-census endpoint fails closed in the entry (503 unset, 403 mismatch, no fallback)", () => {
    // Resolved from THIS file's URL, not cwd: sibling suites chdir into
    // scratch dirs (password-policy) and do not restore.
    const entry = readFileSync(fileURLToPath(new URL("../../vercel-entry.ts", import.meta.url)), "utf8");
    // No printed-default fallback anywhere in the shipped entry.
    expect(entry.includes("unbound-raid-test-2026")).toBe(false);
    const start = entry.indexOf('pathname === "/api/world-census"');
    expect(start).toBeGreaterThan(-1);
    const block = entry.slice(start, start + 2600);
    // Unset → 503 secret_not_configured, and that branch comes BEFORE
    // the mismatch → 403 invalid_secret comparison.
    const i503 = block.indexOf("secret_not_configured");
    const i403 = block.indexOf("invalid_secret");
    expect(block.includes("503")).toBe(true);
    expect(i503).toBeGreaterThan(-1);
    expect(i403).toBeGreaterThan(i503);
    expect(block.includes("if (!expectedSecret)")).toBe(true);
  });
});
