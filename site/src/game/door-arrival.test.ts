// door-arrival.test.ts — the crossing pins (funnel fix, Nov 25 2026).
//
// A claim made on the portal (or a sibling world) rides the URL to the
// claimed world's /play — ?door= carries the claim across the origin hop
// (sessionStorage cannot cross), ?lang= is the device store's own pin
// carrying the gate-picked language. These tests pin the builder, the
// stash's arrival fallback, and the landing (consume) step.
import { describe, expect, test } from "bun:test";
import {
  buildDoorArrivalUrl,
  consumeDoorArrival,
  readDoorStash,
  writeDoorStash,
} from "./door-stash";
import { KNOWN_SERVERS } from "./servers";

const byId = (id: string) => KNOWN_SERVERS.find((s) => s.id === id)!;

function fakeWindow(search: string) {
  const session = new Map<string, string>();
  const replaced: string[] = [];
  (globalThis as { window?: unknown }).window = {
    sessionStorage: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
      removeItem: (k: string) => void session.delete(k),
    },
    location: { search, pathname: "/play", hash: "" },
    history: {
      replaceState: (_s: unknown, _t: string, url: string) => void replaced.push(url),
    },
  };
  return { session, replaced };
}

function dropWindow(): void {
  delete (globalThis as { window?: unknown }).window;
}

describe("buildDoorArrivalUrl", () => {
  test("an away claim goes to the world's /play, carrying claim + language", () => {
    expect(buildDoorArrivalUrl(byId("grays-world"), "en")).toBe(
      "https://grays.theunboundgame.com/play?door=grays-world&lang=en",
    );
    expect(buildDoorArrivalUrl(byId("nephilim-world"), "es")).toBe(
      "https://nephilim.theunboundgame.com/play?door=nephilim-world&lang=es",
    );
  });

  test("the TEST world's door names its own origin and /play", () => {
    expect(buildDoorArrivalUrl(byId("draconians-world"), "en")).toBe(
      "https://the-unbound-draconians.vercel.app/play?door=draconians-world&lang=en",
    );
  });
});

describe("readDoorStash — the crossing fallback", () => {
  test("a claim that rode in on ?door= is adopted and written through", () => {
    const { session } = fakeWindow("?door=grays-world&lang=en");
    expect(readDoorStash()).toEqual({ world: "grays-world", door: "battle" });
    expect(JSON.parse(session.get("unbound-door-world")!)).toEqual({
      world: "grays-world",
      door: "battle",
    });
    dropWindow();
  });

  test("a stash already on this origin wins over the URL param", () => {
    fakeWindow("?door=grays-world&lang=en");
    writeDoorStash("watchers-beta");
    expect(readDoorStash()).toEqual({ world: "watchers-beta", door: "battle" });
    dropWindow();
  });

  test("a direct arrival (no params, no stash) reads null — normal entry path", () => {
    fakeWindow("");
    expect(readDoorStash()).toBeNull();
    dropWindow();
  });
});

describe("consumeDoorArrival", () => {
  test("lands the claim, strips ?door=, and leaves the ?lang= pin standing", () => {
    const { session, replaced } = fakeWindow("?door=nephilim-world&lang=es");
    consumeDoorArrival();
    expect(JSON.parse(session.get("unbound-door-world")!)).toEqual({
      world: "nephilim-world",
      door: "battle",
    });
    expect(replaced).toEqual(["/play?lang=es"]);
    dropWindow();
  });

  test("no ?door= — nothing is written, the address bar is untouched", () => {
    const { session, replaced } = fakeWindow("?lang=es");
    consumeDoorArrival();
    expect(session.size).toBe(0);
    expect(replaced).toEqual([]);
    dropWindow();
  });
});
