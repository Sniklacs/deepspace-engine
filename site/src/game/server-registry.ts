// SERVER REGISTRY — cross-server raid protocol (owner 2026-10-03).
//
// The worlds are separate Vercel deployments with separate databases.
// For cross-server raids to work, the attacker's server must notify the
// defender's server via HTTP. This registry maps worldId → server URL.
//
// Every live world is baked in below (owner 2026-11-03: cross-world raids
// are the point — every world addressable). WORLD_REGISTRY_JSON env stays
// available as an override: entries in it replace built-ins with the same
// worldId and may add new worlds, but it no longer has to carry the whole
// list for a world to be reachable.

export interface ServerEntry {
  worldId: string;
  url: string;
  raceLock: string;
}

/** Built-in registry: all seven live projects' worlds. */
const BUILTIN_REGISTRY: ServerEntry[] = [
  {
    worldId: "watchers-world",
    url: "https://the-unbound-chi.vercel.app",
    raceLock: "watchers",
  },
  {
    worldId: "watchers-beta",
    url: "https://the-unbound-chi.vercel.app",
    raceLock: "watchers",
  },
  {
    worldId: "draconians-world",
    url: "https://the-unbound-draconians.vercel.app",
    raceLock: "draconians",
  },
  {
    worldId: "grays-world",
    url: "https://the-unbound-grays.vercel.app",
    raceLock: "grays",
  },
  {
    worldId: "nephilim-world",
    url: "https://the-unbound-nephilim.vercel.app",
    raceLock: "nephilim",
  },
  {
    worldId: "anunnaki-world",
    url: "https://the-unbound-anunnaki.vercel.app",
    raceLock: "anunnaki",
  },
  {
    worldId: "ashtar-world",
    url: "https://the-unbound-ashtar.vercel.app",
    raceLock: "ashtar",
  },
];

function loadRegistry(): ServerEntry[] {
  const byId = new Map<string, ServerEntry>(
    BUILTIN_REGISTRY.map((e) => [e.worldId, e]),
  );
  // Env override (for deployments): per-world replace / add.
  if (typeof process !== "undefined" && process.env?.WORLD_REGISTRY_JSON) {
    try {
      const parsed = JSON.parse(process.env.WORLD_REGISTRY_JSON);
      if (Array.isArray(parsed)) {
        for (const e of parsed as ServerEntry[]) {
          if (e && typeof e.worldId === "string" && typeof e.url === "string") {
            byId.set(e.worldId, e);
          }
        }
      }
    } catch {}
  }
  return [...byId.values()];
}

let _registry: ServerEntry[] | null = null;

export function serverRegistry(): ServerEntry[] {
  if (!_registry) _registry = loadRegistry();
  return _registry;
}

/** Test hook: forget the cached registry (env is read when it loads). */
export function resetServerRegistryCache(): void {
  _registry = null;
}

/** Get the server URL for a worldId, or null if unknown. */
export function serverUrlFor(worldId: string): string | null {
  const entry = serverRegistry().find((s) => s.worldId === worldId);
  return entry?.url ?? null;
}

/**
 * Shared secret for server-to-server raid calls. Must match on both ends.
 *
 * FAIL CLOSED (owner 2026-11-03): there is NO built-in fallback — the old
 * test default was printed in the shipped source, so anyone could forge a
 * raid post. When RAID_SHARED_SECRET is not configured this returns null:
 * the sender refuses to send and the receiver refuses to accept. Same-world
 * play never consults this secret (it files locally, see raid-delivery).
 */
export function raidSharedSecret(): string | null {
  if (typeof process !== "undefined" && process.env?.RAID_SHARED_SECRET) {
    return process.env.RAID_SHARED_SECRET;
  }
  return null;
}
