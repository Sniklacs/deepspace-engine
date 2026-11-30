// nav-origin.test.ts — THE ORIGIN LAW (owner 2026-10-24): everything
// remembers where it came from; Back walks to the previous surface,
// one step at a time; a return never resets the origin.
//
// (Assertions use .includes()/toBe/toEqual per the house precedent —
// bun:test's Matchers type in this tree has no toContain family.)
import { describe, expect, test } from "bun:test";
import {
  ORIGIN_FALLBACK,
  ORIGIN_MAX_DEPTH,
  consumeOriginBack,
  hasOriginBack,
  originBackTarget,
  recordOrigin,
} from "./nav-origin";
import type { Tab } from "./nav-slots";

describe("recordOrigin", () => {
  test("a switch records where the traveller came from", () => {
    expect(recordOrigin([], "world", "expeditions")).toEqual(["world"]);
    expect(recordOrigin(["world"], "expeditions", "lab")).toEqual(["world", "expeditions"]);
  });

  test("switching to the tab already stood on records nothing", () => {
    expect(recordOrigin(["world"], "expeditions", "expeditions")).toEqual(["world"]);
  });

  test("consecutive duplicates collapse", () => {
    expect(recordOrigin(["world"], "world", "lab")).toEqual(["world"]);
  });

  test("the trail is capped — older steps fall off", () => {
    const walk: Tab[] = ["colony", "lab", "armory", "troops", "heroes", "loadout", "formations", "arena", "alliance", "battles", "beachhead", "circuit", "world", "sanctuary"];
    let stack: Tab[] = [];
    for (let i = 0; i + 1 < walk.length; i++) stack = recordOrigin(stack, walk[i], walk[i + 1]);
    expect(stack.length).toBe(ORIGIN_MAX_DEPTH);
    expect(stack[0]).toBe("lab"); // "colony", the oldest step, fell off
    expect(stack[stack.length - 1]).toBe("world");
  });

  test("the input stack is never mutated", () => {
    const before: Tab[] = ["world"];
    recordOrigin(before, "expeditions", "lab");
    expect(before).toEqual(["world"]);
  });
});

describe("the owner's walk — Globe → Exploration → back", () => {
  test("back from Exploration lands on the Globe, and the step is spent", () => {
    const stack = recordOrigin([], "world", "expeditions");
    expect(originBackTarget(stack, "expeditions")).toBe("world");
    expect(hasOriginBack(stack, "expeditions")).toBe(true);
    const step = consumeOriginBack(stack, "expeditions");
    expect(step.target).toBe("world");
    expect(step.stack).toEqual([]);
  });

  test("a longer walk unwinds one named step at a time", () => {
    let stack = recordOrigin([], "world", "expeditions");
    stack = recordOrigin(stack, "expeditions", "lab");
    const first = consumeOriginBack(stack, "lab");
    expect(first.target).toBe("expeditions");
    const second = consumeOriginBack(first.stack, "expeditions");
    expect(second.target).toBe("world");
    expect(second.stack).toEqual([]);
  });

  test("walking out and back by hand still leaves an honest trail", () => {
    // Globe → Exploration (recorded) → Globe by the bottom nav (recorded):
    // standing on the Globe, Back offers Exploration — where he just was.
    let stack = recordOrigin([], "world", "expeditions");
    stack = recordOrigin(stack, "expeditions", "world");
    expect(originBackTarget(stack, "world")).toBe("expeditions");
    const step = consumeOriginBack(stack, "world");
    expect(step.target).toBe("expeditions");
    expect(step.stack).toEqual(["world"]);
  });
});

describe("the fallback — no origin recorded", () => {
  test("back with an empty trail lands on the World/Globe", () => {
    expect(ORIGIN_FALLBACK).toBe("world");
    expect(originBackTarget([], "lab")).toBe("world");
    expect(consumeOriginBack([], "lab")).toEqual({ target: "world", stack: [] });
  });

  test("standing on the Globe with no trail, there is no back to offer", () => {
    expect(hasOriginBack([], "world")).toBe(false);
  });

  test("self-entries on the trail are skipped, never landed on", () => {
    expect(originBackTarget(["world", "lab"], "lab")).toBe("world");
    expect(consumeOriginBack(["world", "lab"], "lab")).toEqual({ target: "world", stack: [] });
    expect(hasOriginBack(["lab"], "lab")).toBe(true); // falls back to the World
    expect(consumeOriginBack(["lab"], "lab").target).toBe("world");
  });
});
