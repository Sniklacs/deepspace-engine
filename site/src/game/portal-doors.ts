// portal-doors.ts — where a world pick on the landing actually goes.
//
// THE HUB LAW (Nov 12 2026 portal rebuild): the portal is not a seventh
// world. On a world build, picking the world you already stand on enters
// the local game (/play); picking any other world carries you to that
// world's own origin. On the PORTAL build there is no local game at all —
// EVERY door is away, to the world's own origin, even if a registry entry
// someday named the portal's own host. Pure and pinned; IntroSequence's
// pick handler is a thin shell over this.

import type { KnownServer } from "./servers";

export type DoorTarget = { kind: "local" } | { kind: "away"; url: string };

export function resolveDoorTarget(
  server: KnownServer,
  currentOrigin: string,
  isPortalBuild: boolean,
): DoorTarget {
  if (isPortalBuild) return { kind: "away", url: server.url };
  try {
    if (new URL(server.url).origin === currentOrigin) return { kind: "local" };
  } catch {
    /* an unparseable registry url is never treated as home */
  }
  return { kind: "away", url: server.url };
}
