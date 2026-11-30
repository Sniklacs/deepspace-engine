// THE SPOKE MODEL — doctrine pins (owner law, Nov 8 2026):
// the universal wheel's tables. Every wheel carries a comms spoke;
// the squad wheel strands no order in the book; the target wheel is
// the fire chain (designator + the rail's long guns); and no spoke
// ever resolves dead — an action or an honest reason, always.
import { describe, expect, test } from "bun:test";
import {
  SPOKE_TABLES, spokeVerbsFor, spokeRings, resolveSpokes,
  type SpokeClass,
} from "./spokes";
import { CANONICAL_HAIL } from "./ground/ground-party";

const CLASSES: SpokeClass[] = ["squad", "target", "machine", "avatar"];
const t = (_key: string, fallback: string) => fallback;

describe("the spoke tables", () => {
  test("every class carries a comms spoke — the channel follows the click", () => {
    for (const cls of CLASSES) {
      const ids = spokeVerbsFor(cls).map((v) => v.id);
      expect(ids.includes("comms")).toBe(true);
    }
  });

  test("verb ids are unique inside each table", () => {
    for (const cls of CLASSES) {
      const ids = spokeVerbsFor(cls).map((v) => v.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test("the squad wheel reaches the whole order book — no order stranded", () => {
    const ids = new Set(spokeVerbsFor("squad").map((v) => v.id));
    for (const name of Object.keys(CANONICAL_HAIL)) {
      expect(ids.has(`order.${name}`)).toBe(true);
    }
    expect(ids.has("cover-me")).toBe(true);
    expect(ids.has("rename")).toBe(true);
  });

  test("the squad wheel opens on the standing battle set", () => {
    const ring0 = spokeRings(spokeVerbsFor("squad"))[0].map((v) => v.id);
    expect(ring0.includes("order.follow")).toBe(true);
    expect(ring0.includes("order.engage")).toBe(true);
    expect(ring0.includes("order.attack")).toBe(true);
    expect(ring0.includes("cover-me")).toBe(true);
    expect(ring0.includes("comms")).toBe(true);
    // a phone ring stays thumb-sized — deeper verbs live behind MORE
    expect(ring0.length <= 8).toBe(true);
  });

  test("the target wheel is the fire chain — designator + the four seats", () => {
    const ids = spokeVerbsFor("target").map((v) => v.id);
    expect(ids).toEqual([
      "fire.designator", "fire.gods-eye", "fire.trebuchet",
      "fire.thunder", "fire.thresher", "comms",
    ]);
  });

  test("rings compact — a table declaring only ring 1 still opens at ring 0", () => {
    const rings = spokeRings([
      { id: "a", labelKey: "k", labelFallback: "A", icon: "·", ring: 3 },
      { id: "b", labelKey: "k", labelFallback: "B", icon: "·", ring: 3 },
    ]);
    expect(rings.length).toBe(1);
    expect(rings[0].map((v) => v.id)).toEqual(["a", "b"]);
  });
});

describe("resolveSpokes — the Button Law at the wheel", () => {
  test("an unresolved verb stands with the honest hint, never dead air", () => {
    const rings = resolveSpokes("target", t, () => ({}), "Not wired yet");
    for (const ring of rings) {
      for (const item of ring) {
        expect(item.hint).toBe("Not wired yet");
        expect(item.action).toBeUndefined();
      }
    }
  });

  test("a resolved verb carries its action; labels ride the table", () => {
    let fired = 0;
    const rings = resolveSpokes("target", t, (verb) =>
      verb.id === "fire.gods-eye" ? { action: () => { fired += 1; } } : {},
      "Not wired yet",
    );
    const godsEye = rings[0].find((i) => i.verbId === "fire.gods-eye")!;
    expect(godsEye.label).toBe("God's Eye");
    godsEye.action!();
    expect(fired).toBe(1);
    // every item, resolved or not, has an action or a hint — never neither
    for (const ring of rings) {
      for (const item of ring) {
        expect(!!item.action || !!item.hint).toBe(true);
      }
    }
  });

  test("an action may still carry a hint (a verb that reports its own refusal)", () => {
    const rings = resolveSpokes("squad", t, (verb) =>
      verb.id === "comms" ? { action: () => {}, hint: "No channel yet" } : {},
      "Not wired yet",
    );
    const comms = rings.flat().find((i) => i.verbId === "comms")!;
    expect(comms.action).toBeDefined();
    expect(comms.hint).toBe("No channel yet");
  });

  test("the tables export is the same tables the helpers read", () => {
    for (const cls of CLASSES) {
      expect(spokeVerbsFor(cls)).toBe(SPOKE_TABLES[cls]);
    }
  });
});
