// portal-doors.test.ts — the hub law pins (Nov 12 2026).
//
// On the portal build every world door leads AWAY to that world's own
// origin — the hub never enters a local game. On a world build only the
// world you stand on is local. TEST's door names the TEST origin exactly.
import { describe, expect, test } from "bun:test";
import { KNOWN_SERVERS, TEST_SERVER_ID, isTestServer } from "./servers";
import { PORTAL_ORIGIN } from "./site-origin";
import { resolveDoorTarget } from "./portal-doors";

const byId = (id: string) => KNOWN_SERVERS.find((s) => s.id === id)!;

describe("resolveDoorTarget", () => {
  test("on the portal build, every door is away to the world's own origin", () => {
    for (const server of KNOWN_SERVERS) {
      expect(resolveDoorTarget(server, PORTAL_ORIGIN, true)).toEqual({
        kind: "away",
        url: server.url,
      });
    }
  });

  test("the TEST door names the test world's own origin, labelled by its id", () => {
    const test = byId("draconians-world");
    expect(resolveDoorTarget(test, PORTAL_ORIGIN, true)).toEqual({
      kind: "away",
      url: "https://the-unbound-draconians.vercel.app",
    });
  });

  test("on the production build, the Watchers door is local and the rest are away", () => {
    expect(resolveDoorTarget(byId("watchers-beta"), "https://theunboundgame.com", false)).toEqual({
      kind: "local",
    });
    expect(resolveDoorTarget(byId("grays-world"), "https://theunboundgame.com", false)).toEqual({
      kind: "away",
      url: "https://grays.theunboundgame.com",
    });
    expect(resolveDoorTarget(byId("draconians-world"), "https://theunboundgame.com", false)).toEqual({
      kind: "away",
      url: "https://the-unbound-draconians.vercel.app",
    });
  });

  test("exactly one door is the TEST world, and it is labelled by id", () => {
    expect(TEST_SERVER_ID).toBe("draconians-world");
    expect(KNOWN_SERVERS.filter(isTestServer).map((s) => s.id)).toEqual(["draconians-world"]);
  });

  test("on the TEST build, the TEST door is local", () => {
    expect(
      resolveDoorTarget(byId("draconians-world"), "https://the-unbound-draconians.vercel.app", false),
    ).toEqual({ kind: "local" });
  });
});
