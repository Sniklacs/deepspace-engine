// help-guide.test.ts — THE COMPLETENESS AUDIT (owner, Nov 22 2026).
//
// Hans's bar for the helm officer: he knows the game "just like you
// should know how to play the game better than anybody." These pins
// hold the destination index to the game's REAL surface list: every
// shell tab must be a destination he can direct to, every required
// tool of the current game must be in the index, every show-through
// step must be a short line (ledgers, not paragraphs), and every
// gate a step names must point at a destination that exists.

import { describe, expect, test } from "bun:test";
import { HELP_DESTINATIONS, helpDestination, searchHelpDestinations } from "./help-guide";
import { NAV_IDS } from "./nav-slots";

describe("the destination index covers the game's real surfaces", () => {
  test("every shell tab is a destination he can direct to", () => {
    // RETIRED DESTINATIONS (owner Nov 23 2026): two tab ids are exempt
    // BY NAME — "circuit" (the Circuit lives inside Operations now; the
    // tab remains only as the site-ground HOST, reached through ground
    // doors and returns, never directed to as a browsing destination)
    // and "room-satellite" (the Satellite Room folded into Operations;
    // switchTab aliases the id to room-operations). Every other shell
    // tab must carry a destination, as before.
    const RETIRED = new Set(["circuit", "room-satellite"]);
    for (const navId of NAV_IDS) {
      if (RETIRED.has(navId)) continue;
      const dest = HELP_DESTINATIONS.find((d) => d.go.kind === "tab" && d.go.tab === navId);
      expect(dest != null).toBe(true);
    }
  });

  test("the current game's tools are all in the index", () => {
    for (const id of [
      "ship-loadout", // the fitting surface (Nov 21)
      "recovery", // Call a refuel ship (Nov 22)
      "salvage", // wreck working (Nov 21)
      "sector-scan", // the ship's plot (Nov 21)
      "production", // the benches / production line
      "store", // the store
      "rallies", // the rally board (Nov 20)
      "comms", // voice + orders
      "settings", // the dials — and his own switch
      "course", // the queue he keeps
      "learn", // walkthrough replays
    ]) {
      expect(helpDestination(id) != null).toBe(true);
    }
  });

  test("every destination has a name, a blurb, search words, and a show-through", () => {
    for (const d of HELP_DESTINATIONS) {
      expect(d.name.length).toBeGreaterThan(0);
      expect(d.blurb.length).toBeGreaterThan(0);
      expect(d.aka.length).toBeGreaterThan(0);
      expect(d.showThrough.length).toBeGreaterThan(0);
    }
  });

  test("show-through lines stay ledger-short (dyslexia law)", () => {
    for (const d of HELP_DESTINATIONS) {
      for (const step of d.showThrough) {
        expect(step.line.split(/\s+/).length <= 20).toBe(true);
      }
    }
  });

  test("every gate a step names points at a real destination", () => {
    for (const d of HELP_DESTINATIONS) {
      for (const step of d.showThrough) {
        if (step.gate) {
          expect(helpDestination(step.gate.goDest) != null).toBe(true);
          expect(step.gate.line.length).toBeGreaterThan(0);
        }
      }
    }
  });

  test("tab destinations carry an arrival anchor; the sector scan explains itself instead", () => {
    for (const d of HELP_DESTINATIONS) {
      if (d.go.kind === "tab" || d.go.kind === "window") {
        expect(!!d.anchor).toBe(true);
      }
    }
  });
});

describe("search reads the way a player types", () => {
  test("plain words find their place", () => {
    expect(searchHelpDestinations("refuel")[0]?.id).toBe("recovery");
    expect(searchHelpDestinations("stranded")[0]?.id).toBe("recovery");
    expect(searchHelpDestinations("research")[0]?.id).toBe("lab");
    expect(searchHelpDestinations("wormhole")[0]?.id).toBe("sector-scan");
    expect(searchHelpDestinations("queue")[0]?.id).toBe("course");
  });

  test("an empty query returns the whole index", () => {
    expect(searchHelpDestinations("").length).toBe(HELP_DESTINATIONS.length);
    expect(searchHelpDestinations("   ").length).toBe(HELP_DESTINATIONS.length);
  });

  test("nonsense finds nothing rather than something wrong", () => {
    expect(searchHelpDestinations("zzqqx").length).toBe(0);
  });
});
