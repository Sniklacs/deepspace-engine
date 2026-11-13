// answering-net.test.ts — THE ANSWERING PARTY'S PINS (Nov 13 2026).
// The owner's live report was silence: hails by name and by position
// answered by nobody. These pins hold the net's three new parties —
// the adjutant as net control, the crew stations, the squads hailed
// by name — plus the laws around them: differentiation asks which,
// orders are never stolen from their standing doors, and a line the
// net does not own passes through untouched.

import { describe, expect, test } from "bun:test";
import {
  routeNetAnswer,
  type NetFacts,
  type NetPending,
} from "./answering-net";

const FACTS: NetFacts = {
  adjutant: { id: "adjutant-sariel", name: "Sariel" },
  seats: {
    pilot: "Marcus Vane",
    engineer: null,
    gunner: null,
    logistics: "Ohya",
    driver: null,
  },
  squads: [{ name: "Squad 1 — Main" }, { name: "Tempest" }],
  heroNames: ["Sariel", "Marcus Vane", "Ohya", "Gadreel"],
};

describe("HAIL BY NAME — the adjutant answers as net control", () => {
  test("a bare name gets the adjutant's answer, in his own voice", () => {
    const r = routeNetAnswer("Sariel", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].speaker).toBe("Sariel");
    expect(r.lines[0].key).toBe("net.adjutantAnswer");
    expect(r.lines[0].heard).toBe(true);
  });

  test("name + hail words still reads as a hail", () => {
    const r = routeNetAnswer("Sariel, report", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("net.adjutantAnswer");
  });

  test("an ORDER addressed to the adjutant is NOT the net's — it passes to comms", () => {
    const r = routeNetAnswer("Sariel, advance the lab", FACTS, "en", null);
    expect(r.handled).toBe(false);
  });

  test("an unseated hero's name hail is NOT claimed (comms.ts owns it)", () => {
    const r = routeNetAnswer("Gadreel", FACTS, "en", null);
    expect(r.handled).toBe(false);
  });
});

describe("HAIL BY POSITION — the seated hero answers; the empty chair is never silence", () => {
  test("a filled station answers by position and name", () => {
    const r = routeNetAnswer("Pilot", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Marcus Vane");
    expect(r.lines[0].key).toBe("net.seatAnswer");
    expect(r.lines[0].params?.station).toBe("pilot's chair");
  });

  test("a station hail with report words still answers", () => {
    const r = routeNetAnswer("Logistics, report", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Ohya");
    expect(r.lines[0].key).toBe("net.seatAnswer");
  });

  test("an UNFILLED station is answered by the adjutant, who says it stands empty", () => {
    const r = routeNetAnswer("Gunner", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Sariel");
    expect(r.lines[0].key).toBe("net.seatEmpty");
    expect(r.lines[0].params?.station).toBe("gunner's chair");
  });

  test("an unfilled station with NO adjutant still answers — speakerless, honestly", () => {
    const noOfficer: NetFacts = { ...FACTS, adjutant: null };
    const r = routeNetAnswer("Engineer", noOfficer, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBeNull();
    expect(r.lines[0].key).toBe("net.seatEmptyNoOfficer");
  });

  test("the seated hero answers a hail by his own name, from his station", () => {
    const r = routeNetAnswer("Marcus", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Marcus Vane");
    expect(r.lines[0].key).toBe("net.seatAnswer");
    expect(r.lines[0].params?.station).toBe("pilot's chair");
  });

  test("a station word buried in an order is not an address", () => {
    const r = routeNetAnswer("Squad 1, cover the gunner", FACTS, "en", null);
    expect(r.handled).toBe(false);
  });
});

describe("HAIL BY NAME — a squad answers its own callsign", () => {
  test("a bare custom callsign gets the squad's go-ahead", () => {
    const r = routeNetAnswer("Tempest", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Tempest");
    expect(r.lines[0].key).toBe("net.squadAnswer");
  });

  test("'Squad 1' resolves to the roster squad and answers", () => {
    const r = routeNetAnswer("Squad 1", FACTS, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Squad 1 — Main");
    expect(r.lines[0].key).toBe("net.squadAnswer");
  });

  test("a squad ORDER is never claimed by the hail net", () => {
    expect(routeNetAnswer("Tempest, charge", FACTS, "en", null).handled).toBe(false);
    expect(routeNetAnswer("Squad 1, advance 20 paces", FACTS, "en", null).handled).toBe(false);
    expect(routeNetAnswer("Squad 1, weapons free", FACTS, "en", null).handled).toBe(false);
  });
});

describe("DIFFERENTIATION — one word, two seated heroes: ask which", () => {
  const twoMarcuses: NetFacts = {
    ...FACTS,
    seats: { ...FACTS.seats, pilot: "Marcus Vane", gunner: "Marcus Cole" },
  };

  test("the hail asks which, and the clarification stands", () => {
    const r = routeNetAnswer("Marcus", twoMarcuses, "en", null);
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.clarify.which");
    expect(r.netPending).not.toBeNull();
    expect(r.netPending?.kind).toBe("clarify-hero");
  });

  test("the pick completes the hail — that hero answers from his station", () => {
    const first = routeNetAnswer("Marcus", twoMarcuses, "en", null);
    const pending = first.netPending as NetPending;
    const r = routeNetAnswer("Marcus Cole", twoMarcuses, "en", pending);
    expect(r.handled).toBe(true);
    expect(r.lines[0].speaker).toBe("Marcus Cole");
    expect(r.lines[0].key).toBe("net.seatAnswer");
    expect(r.lines[0].params?.station).toBe("gunner's chair");
    expect(r.netPending).toBeNull();
  });

  test("a denial clears the hail politely and invents nothing", () => {
    const first = routeNetAnswer("Marcus", twoMarcuses, "en", null);
    const pending = first.netPending as NetPending;
    const r = routeNetAnswer("no", twoMarcuses, "en", pending);
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("comms.clarify.denied");
    expect(r.netPending).toBeNull();
  });

  test("new business clears the clarification and is judged fresh", () => {
    const first = routeNetAnswer("Marcus", twoMarcuses, "en", null);
    const pending = first.netPending as NetPending;
    const r = routeNetAnswer("Pilot", twoMarcuses, "en", pending);
    expect(r.handled).toBe(true);
    expect(r.lines[0].key).toBe("net.seatAnswer");
    expect(r.lines[0].speaker).toBe("Marcus Vane");
    expect(r.netPending).toBeNull();
  });
});

describe("NOT THE NET'S BUSINESS — passes through untouched", () => {
  test("unrelated speech is not claimed", () => {
    expect(routeNetAnswer("what is the weather today", FACTS, "en", null).handled).toBe(false);
    expect(routeNetAnswer("", FACTS, "en", null).handled).toBe(false);
  });

  test("a question-back shape from the router's world is not claimed", () => {
    expect(routeNetAnswer("yes", FACTS, "en", null).handled).toBe(false);
  });
});
