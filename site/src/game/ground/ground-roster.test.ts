// GROUND ROSTER pins (ground-roster build, Nov 30 2026): the party on
// the ground IS the player's designed roster — createParty fields the
// SquadBook's designed squads (given names, designed kinds, the book's
// own radio numbers), and a book with nothing designed fields the
// escort pair byte-identically, so a new commander never faces an
// empty ground and the tactics trial's party never changes.
import { describe, expect, test } from "bun:test";
import type { GroundScene } from "./ground-model";
import {
  createParty, stepParty, orderCoverMe, giveOrder, hail, renameSquad,
  squadDisplayName, followSlot, setSquadTactic, type PartyState,
} from "./ground-party";
import {
  emptySquadBook, renameSquadInBook, type SquadBook,
} from "../war/squads";
import type { DeploymentPick } from "../war/deploy-loadout";
import type { ManeuverVector } from "../war/war-types";

const OPEN: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};
const heroAt = (s: GroundScene) => ({ ...s.spawn });
function run(p: PartyState, secs: number) {
  const hero = heroAt(OPEN);
  for (let t = 0; t < secs; t += 0.05) stepParty(p, 0.05, hero, OPEN, null);
}

function bookWith(
  edits: Partial<Record<ManeuverVector, { name?: string; picks?: DeploymentPick[] }>>,
): SquadBook {
  const book = emptySquadBook();
  for (const s of book.squads) {
    const e = edits[s.vector];
    if (!e) continue;
    if (e.name !== undefined) s.name = e.name;
    if (e.picks) s.picks = e.picks;
  }
  return book;
}

const shape = (p: PartyState) =>
  p.squads.map((q) => ({ n: q.n, vector: q.vector, name: q.name, kind: q.kind, tier: q.tier, x: q.x, z: q.z, members: q.members.length }));

describe("the fallback — no design, the escort pair, unchanged", () => {
  test("an empty book fields exactly the escort pair", () => {
    expect(shape(createParty(OPEN, emptySquadBook()))).toEqual(shape(createParty(OPEN)));
    expect(shape(createParty(OPEN, null))).toEqual(shape(createParty(OPEN)));
    const p = createParty(OPEN, emptySquadBook());
    expect(p.squads.length).toBe(2);
    expect(p.squads[0]).toMatchObject({ n: 1, kind: "bulwark", name: null, vector: null, tier: 1 });
    expect(p.squads[1]).toMatchObject({ n: 2, kind: "reaver", name: null, vector: null, tier: 1 });
  });
});

describe("the designed roster fields", () => {
  test("a named squad stands under its given name, at its book number", () => {
    const p = createParty(OPEN, bookWith({ MAIN: { name: "Dream Squad" } }));
    expect(p.squads.length).toBe(1);
    const sq = p.squads[0];
    expect(sq.name).toBe("Dream Squad");
    expect(squadDisplayName(sq)).toBe("Dream Squad");
    expect(sq.n).toBe(1);
    expect(sq.vector).toBe("MAIN");
    expect(sq.kind).toBe("bulwark"); // named, no picks: MAIN's default — the shield
    expect(sq.members.length).toBe(3);
  });

  test("radio numbers are the BOOK's numbers — a lone RESERVE is Squad 5", () => {
    const p = createParty(OPEN, bookWith({ RESERVE: { name: "Last Word" } }));
    expect(p.squads.length).toBe(1);
    expect(p.squads[0].n).toBe(5);
    expect(p.squads[0].vector).toBe("RESERVE");
  });

  test("picks design the kind: dominant kind by bodies, its tier rides", () => {
    const p = createParty(OPEN, bookWith({
      FLANK_RIGHT: { picks: [
        { type: "bulwark", tier: 1, count: 4 },
        { type: "reaver", tier: 2, count: 10 },
      ] },
    }));
    const sq = p.squads[0];
    expect(sq.n).toBe(3);
    expect(sq.kind).toBe("reaver");
    expect(sq.tier).toBe(2);
    expect(sq.name).toBeNull();
    expect(squadDisplayName(sq)).toBe("Squad 3");
  });

  test("a dominant-kind tie keeps the earlier pick; an unknown kind falls to the vector default", () => {
    const p = createParty(OPEN, bookWith({
      REAR: { picks: [
        { type: "bulwark", tier: 1, count: 5 },
        { type: "reaver", tier: 1, count: 5 },
      ] },
      RESERVE: { picks: [{ type: "hovercraft", tier: 3, count: 9 }] },
    }));
    expect(p.squads[0].kind).toBe("bulwark");
    expect(p.squads[1].kind).toBe("reaver"); // not "hovercraft" — the default rules
    expect(p.squads[1].tier).toBe(1);
  });

  test("a full book fields all five, in book order, fanned across the apron", () => {
    const p = createParty(OPEN, bookWith({
      MAIN: { name: "One" }, FLANK_LEFT: { name: "Two" }, FLANK_RIGHT: { name: "Three" },
      REAR: { name: "Four" }, RESERVE: { name: "Five" },
    }));
    expect(p.squads.map((q) => q.n)).toEqual([1, 2, 3, 4, 5]);
    expect(p.squads.map((q) => q.vector)).toEqual(["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR", "RESERVE"]);
    const xs = p.squads.map((q) => q.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs); // west → east fan
  });

  test("the follow formation holds for five designed squads", () => {
    const p = createParty(OPEN, bookWith({
      MAIN: { name: "One" }, FLANK_LEFT: { name: "Two" }, FLANK_RIGHT: { name: "Three" },
      REAR: { name: "Four" }, RESERVE: { name: "Five" },
    }));
    run(p, 16);
    const hero = heroAt(OPEN);
    p.squads.forEach((sq, i) => {
      const slot = followSlot(hero, i, p.squads.length);
      expect(Math.hypot(sq.x - slot.x, sq.z - slot.z)).toBeLessThan(0.6);
    });
  });
});

describe("the order book runs on the designed party — no pair assumed", () => {
  const fullParty = () => createParty(OPEN, bookWith({
    MAIN: { name: "One" }, FLANK_LEFT: { name: "Two" }, FLANK_RIGHT: { name: "Three" },
    REAR: { name: "Four" }, RESERVE: { name: "Five" },
  }));

  test("a hail reaches Squad 5 by number", () => {
    const p = fullParty();
    const r = hail(p, OPEN, null, heroAt(OPEN), "Squad 5 — hold position");
    expect(r.kind).toBe("ack");
    if (r.kind === "ack") expect(r.squad).toBe(5);
    expect(p.squads[4].order).toBe("hold-position");
  });

  test("orders and tactics address the fourth squad as readily as the first", () => {
    const p = fullParty();
    giveOrder(p, OPEN, null, 4, "patrol-ew");
    expect(p.squads[3].order).toBe("patrol");
    setSquadTactic(p, 5, "evasive-offense");
    expect(p.squads[4].tactic).toBe("evasive-offense");
  });

  test("COVER ME: the nearest shields, every other designed squad lays covering fire", () => {
    const p = fullParty();
    orderCoverMe(p, heroAt(OPEN));
    const shields = p.squads.filter((q) => q.order === "cover-shield");
    const fire = p.squads.filter((q) => q.order === "cover-fire");
    expect(shields.length).toBe(1);
    expect(fire.length).toBe(4);
  });
});

describe("identity — the party IS the roster", () => {
  test("a rename in the book is the name on the ground at next formation", () => {
    const book = bookWith({ MAIN: { name: "Dream Squad" } });
    expect(createParty(OPEN, book).squads[0].name).toBe("Dream Squad");
    const renamed = renameSquadInBook(book, "MAIN", "Wolf Pack");
    expect(renamed.ok).toBe(true);
    if (renamed.ok) {
      const p = createParty(OPEN, renamed.book);
      expect(p.squads[0].name).toBe("Wolf Pack");
      expect(p.squads[0].vector).toBe("MAIN"); // the write-through link the rename spoke rides
    }
  });

  test("the ground rename spoke still names a designed squad locally", () => {
    const p = createParty(OPEN, bookWith({ MAIN: { name: "Dream Squad" } }));
    expect(renameSquad(p, 1, "Night Owls")).toBe(true);
    expect(squadDisplayName(p.squads[0])).toBe("Night Owls");
  });
});
