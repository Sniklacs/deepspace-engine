// RAID DELIVERY — server-to-server HTTP for cross-server raids (owner 2026-10-03).
//
// The attacker's server notifies the defender's server at two points:
//   1. Launch → POST /api/raid-incoming (defender gets warned)
//   2. Battle resolves → POST /api/raid-result (defender gets battle report)
//
// These run in the api.ts server-function layer (not the pure engine),
// because they need network access. Failures are logged, not fatal —
// the raid proceeds locally even if the defender's server is unreachable.
//
// SAME-WORLD (owner 2026-11-03): when the target colony lives on THIS
// world, the defender's save is in this server's own database — the
// message is filed locally via raid-inbox, with no HTTP round-trip and
// NO dependence on the shared secret. Cross-server sends REQUIRE the
// configured RAID_SHARED_SECRET: unconfigured means refuse to send
// (fail closed) — there is no fallback secret.

import { serverUrlFor, raidSharedSecret } from "./server-registry";
import { WORLD_CONFIG } from "./world-config";
import { fileIncomingRaid, fileRaidResult } from "./raid-inbox";
import type { DefenderGroundingCard, IncomingRaidPayload, RaidResultPayload } from "./raid-protocol";
import type { RaidLoot } from "./raids";
import { censusIsClean, isWorldCensus, type WorldCensus } from "./census";

/**
 * Ask a world "who is here?" — POST /api/world-census (census.ts).
 * Called by the probing server when a scout probe is collected: the
 * answer IS the probe's report, and its colonies become the prober's
 * discovered targets. Unlike raid delivery this is NOT fire-and-forget:
 * no answer (unknown world, network failure, bad secret, malformed or
 * dirty payload) means no report — the probe stays uncollected rather
 * than filing invented numbers. A dirty answer (stores/headcounts in
 * the payload — censusIsClean) is treated as no answer: fail closed.
 */
export async function fetchWorldCensus(
  targetWorldId: string,
): Promise<{ ok: boolean; census?: WorldCensus; error?: string }> {
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — census not fetched`);
    return { ok: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — world-census to ${targetWorldId} refused (fail closed)`);
    return { ok: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/world-census`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret }),
    });
    if (!res.ok) {
      console.warn(`[raid-delivery] world-census failed: ${res.status}`);
      return { ok: false, error: `http_${res.status}` };
    }
    const body: any = await res.json().catch(() => null);
    const census = body?.census;
    if (!isWorldCensus(census) || census.worldId !== targetWorldId || !censusIsClean(census)) {
      console.warn(`[raid-delivery] world-census answer from ${targetWorldId} was malformed or dirty — refused`);
      return { ok: false, error: "bad_census" };
    }
    return { ok: true, census };
  } catch (e: any) {
    console.warn(`[raid-delivery] world-census network error:`, e?.message || e);
    return { ok: false, error: "network_error" };
  }
}

/** POST a raid-incoming warning to the defender's server. */
export async function deliverRaidWarning(
  targetWorldId: string,
  payload: IncomingRaidPayload,
): Promise<{ ok: boolean; error?: string }> {
  // Same world: file locally — the defender is in our own database.
  if (targetWorldId === WORLD_CONFIG.worldId) {
    try {
      await fileIncomingRaid(payload);
      return { ok: true };
    } catch (e: any) {
      console.warn(`[raid-delivery] local raid-incoming filing failed:`, e?.message || e);
      return { ok: false, error: "local_delivery_failed" };
    }
  }
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — warning not delivered`);
    return { ok: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — raid-incoming to ${targetWorldId} refused (fail closed)`);
    return { ok: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/raid-incoming`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, raid: payload }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn(`[raid-delivery] raid-incoming failed: ${res.status} ${text}`);
      return { ok: false, error: `http_${res.status}` };
    }
    return { ok: true };
  } catch (e: any) {
    console.warn(`[raid-delivery] raid-incoming network error:`, e?.message || e);
    return { ok: false, error: "network_error" };
  }
}

/** What the defender's server answered to a result delivery. When it
 *  confirms (`delivered`), it also returns the verdict it APPLIED to its
 *  own real state — the exact loot amounts deducted — and the attacker's
 *  server settles its credit on those amounts (symmetric transfer). */
export interface RaidResultDelivery {
  ok: boolean;
  delivered: boolean;
  appliedLoot?: RaidLoot;
  defenderLossesApplied?: number;
  error?: string;
}

/** POST a battle result to the defender's server. */
export async function deliverRaidResult(
  targetWorldId: string,
  payload: RaidResultPayload,
): Promise<RaidResultDelivery> {
  // Same world: file locally — the defender is in our own database.
  if (targetWorldId === WORLD_CONFIG.worldId) {
    try {
      const filed = await fileRaidResult(payload);
      return { ok: true, delivered: filed.delivered };
    } catch (e: any) {
      console.warn(`[raid-delivery] local raid-result filing failed:`, e?.message || e);
      return { ok: false, delivered: false, error: "local_delivery_failed" };
    }
  }
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — result not delivered`);
    return { ok: false, delivered: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — raid-result to ${targetWorldId} refused (fail closed)`);
    return { ok: false, delivered: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/raid-result`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, result: payload }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn(`[raid-delivery] raid-result failed: ${res.status} ${text}`);
      return { ok: false, delivered: false, error: `http_${res.status}` };
    }
    const body = (await res.json().catch(() => null)) as
      | { delivered?: boolean; appliedLoot?: RaidLoot; defenderLossesApplied?: number }
      | null;
    return {
      ok: true,
      delivered: body?.delivered === true,
      appliedLoot: body?.appliedLoot,
      defenderLossesApplied: body?.defenderLossesApplied,
    };
  } catch (e: any) {
    console.warn(`[raid-delivery] raid-result network error:`, e?.message || e);
    return { ok: false, delivered: false, error: "network_error" };
  }
}

/** The defender's answer to a grounding request. `refused` is a DEFINITIVE
 *  no from the defender's server (no such colony / no raid on file) — the
 *  raid stands down on it. A transient failure (network, HTTP, unknown
 *  world) carries only `error`: the grounding is retried on a later load,
 *  never refused on a hiccup. */
export interface RaidGroundingAnswer {
  ok: boolean;
  card?: DefenderGroundingCard;
  refused?: "target_not_found" | "no_raid_on_file";
  error?: string;
}

/** Ask the defender's server for the raid's grounding card: the real
 *  garrison + real stores the battle will be judged against. The
 *  defender answers only for a raid it holds a filed warning for. */
export async function requestDefenderGrounding(
  targetWorldId: string,
  req: { raidId: string; targetColonyId: string },
): Promise<RaidGroundingAnswer> {
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — grounding not requested`);
    return { ok: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    // Fail closed like every other cross-server send (train rebase
    // 2026-11-04). Classed as a transient `error`, NOT a definitive
    // refusal: the raid retries grounding later, never stands down on it.
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — raid-grounding to ${targetWorldId} refused (fail closed)`);
    return { ok: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/raid-grounding`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, raidId: req.raidId, targetColonyId: req.targetColonyId }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn(`[raid-delivery] raid-grounding failed: ${res.status} ${text}`);
      return { ok: false, error: `http_${res.status}` };
    }
    const body = (await res.json().catch(() => null)) as
      | { delivered?: boolean; card?: DefenderGroundingCard; error?: string }
      | null;
    if (body?.card) return { ok: true, card: body.card };
    if (body?.error === "target_not_found" || body?.error === "no_raid_on_file") {
      return { ok: false, refused: body.error };
    }
    return { ok: false, error: body?.error ?? "bad_response" };
  } catch (e: any) {
    console.warn(`[raid-delivery] raid-grounding network error:`, e?.message || e);
    return { ok: false, error: "network_error" };
  }
}

/** What the berth world's server answered to a ship-jump delivery.
 *  `delivered` is the only success: the hull departs the origin
 *  solely on it. A refusal carries the receiver's reason
 *  (no_berth / not_your_colony) so the launch door can say it
 *  plainly; transport failures carry `error` and also refuse. */
export interface ShipJumpDelivery {
  ok: boolean;
  delivered: boolean;
  error?: string;
}

/** POST a piloted ship jump to the berth world (follow-ons F3) —
 *  the raid wire's posture, line for line: same-world files
 *  locally with no secret dependence; cross-world requires the
 *  shared secret, fail closed. */
export async function deliverShipJump(
  targetWorldId: string,
  jump: import("./ship-jump").ShipJumpPayload,
): Promise<ShipJumpDelivery> {
  if (targetWorldId === WORLD_CONFIG.worldId) {
    try {
      const { fileShipJump } = await import("./raid-inbox");
      const filed = await fileShipJump(jump);
      return { ok: filed.delivered, delivered: filed.delivered, error: filed.error };
    } catch (e: any) {
      console.warn(`[raid-delivery] local ship-jump filing failed:`, e?.message || e);
      return { ok: false, delivered: false, error: "local_delivery_failed" };
    }
  }
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — ship jump not delivered`);
    return { ok: false, delivered: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — ship-jump to ${targetWorldId} refused (fail closed)`);
    return { ok: false, delivered: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/ship-jump`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, jump }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.warn(`[raid-delivery] ship-jump failed: ${res.status} ${text}`);
      return { ok: false, delivered: false, error: `http_${res.status}` };
    }
    const body = (await res.json().catch(() => null)) as { delivered?: boolean; error?: string } | null;
    return { ok: body?.delivered === true, delivered: body?.delivered === true, error: body?.error };
  } catch (e: any) {
    console.warn(`[raid-delivery] ship-jump network error:`, e?.message || e);
    return { ok: false, delivered: false, error: "network_error" };
  }
}

/**
 * Ask a world for ONE account's Oracle standing on THAT world —
 * POST /api/oracle-standing (oracle-standing-wire.ts, unbound-
 * ascension.md §2). Like the census fetch this is NOT fire-and-forget:
 * no answer, a malformed answer, or a DIRTY answer (anything beyond
 * standing in the envelope) means no read — the Hall shows the world
 * as unread rather than filing invented standing. The answer is
 * display-only on this side; it never writes local favor.
 * Same-world reads never touch the wire: the caller reads its own
 * ledger directly.
 */
export async function fetchOracleStanding(
  targetWorldId: string,
  accountId: string,
): Promise<{ ok: boolean; standing?: import("./oracle-standing-wire").OracleStandingEnvelope; error?: string }> {
  const url = serverUrlFor(targetWorldId);
  if (!url) {
    console.warn(`[raid-delivery] no server URL for world ${targetWorldId} — oracle standing not fetched`);
    return { ok: false, error: "unknown_world" };
  }
  const secret = raidSharedSecret();
  if (!secret) {
    console.warn(`[raid-delivery] RAID_SHARED_SECRET not configured — oracle-standing to ${targetWorldId} refused (fail closed)`);
    return { ok: false, error: "secret_not_configured" };
  }
  try {
    const res = await fetch(`${url}/api/oracle-standing`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, accountId }),
    });
    if (!res.ok) {
      console.warn(`[raid-delivery] oracle-standing failed: ${res.status}`);
      return { ok: false, error: `http_${res.status}` };
    }
    const body: any = await res.json().catch(() => null);
    if (body?.error === "no_colony_here") return { ok: false, error: "no_colony_here" };
    const { sanitizeOracleStanding } = await import("./oracle-standing-wire");
    const standing = sanitizeOracleStanding(body?.standing, targetWorldId);
    if (!standing || standing.accountId !== accountId) {
      console.warn(`[raid-delivery] oracle-standing answer from ${targetWorldId} was malformed or dirty — refused`);
      return { ok: false, error: "bad_standing" };
    }
    return { ok: true, standing };
  } catch (e: any) {
    console.warn(`[raid-delivery] oracle-standing network error:`, e?.message || e);
    return { ok: false, error: "network_error" };
  }
}
