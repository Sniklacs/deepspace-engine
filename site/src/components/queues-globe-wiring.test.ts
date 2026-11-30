// queues-globe-wiring.test.ts — pins for the EXPLORATION QUEUE ON THE GLOBE
// (Hans, Nov 26 2026; gap found Nov 29 2026): the WorldGlobe SiteLaunchPad
// mount passed no queue props, so the queue block never rendered on the
// Globe's pad even though the CircuitPage mount was fully wired. These
// source pins follow the circuit-signpost.test.ts precedent: every layer
// of the chain play.tsx → WorldMapView → WorldGlobe (outer) → sheet →
// SiteLaunchPad must declare and forward the three queue props.
// Assertions use .includes() only — never toContain-family matchers.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const play = read("../routes/play.tsx");
const worldMap = read("WorldMapView.tsx");
const globe = read("WorldGlobe.tsx");
const circuit = read("CircuitPage.tsx");
const pad = read("SiteLaunchPad.tsx");
const count = (src: string, needle: string) => src.split(needle).length - 1;

const ADD = 'queuesFn({ data: { token: token!, queue: "exploration", op: "add", zoneId: z, scientists: s } })';
const DROP = 'queuesFn({ data: { token: token!, queue: "exploration", op: "drop", itemId } })';
const CLEAR = 'queuesFn({ data: { token: token!, queue: "exploration", op: "clear" } })';

describe("play.tsx posts the exploration queue handlers at both mounts", () => {
  test("each queuesFn exploration handler body appears at least twice (CircuitPage + WorldMapView mounts)", () => {
    expect(count(play, ADD) >= 2).toBe(true);
    expect(count(play, DROP) >= 2).toBe(true);
    expect(count(play, CLEAR) >= 2).toBe(true);
  });
});

describe("WorldMapView declares and forwards the three queue props", () => {
  test("declares the prop types", () => {
    expect(worldMap.includes("onQueueExpedition?: (zoneId: string, scientists: number) => void;")).toBe(true);
    expect(worldMap.includes("onDropQueuedRun?: (itemId: string) => void;")).toBe(true);
    expect(worldMap.includes("onClearExplorationQueue?: () => void;")).toBe(true);
  });
  test("forwards them at the WorldGlobe mount", () => {
    expect(worldMap.includes("onQueueExpedition={onQueueExpedition}")).toBe(true);
    expect(worldMap.includes("onDropQueuedRun={onDropQueuedRun}")).toBe(true);
    expect(worldMap.includes("onClearExplorationQueue={onClearExplorationQueue}")).toBe(true);
  });
});

describe("WorldGlobe declares the three queue props and its pad mount passes them", () => {
  test("declares the prop types at both layers (outer + sheet)", () => {
    expect(count(globe, "onQueueExpedition?: (zoneId: string, scientists: number) => void;") >= 2).toBe(true);
    expect(count(globe, "onDropQueuedRun?: (itemId: string) => void;") >= 2).toBe(true);
    expect(count(globe, "onClearExplorationQueue?: () => void;") >= 2).toBe(true);
  });
  test("the pad mount passes onQueueRun={onQueueExpedition} etc.", () => {
    expect(globe.includes("onQueueRun={onQueueExpedition}")).toBe(true);
    expect(globe.includes("onDropQueuedRun={onDropQueuedRun}")).toBe(true);
    expect(globe.includes("onClearExplorationQueue={onClearExplorationQueue}")).toBe(true);
  });
});

describe("regressions", () => {
  test("the CircuitPage NodeSheet mount still passes onQueueRun", () => {
    expect(circuit.includes("onQueueRun={onQueueExpedition}")).toBe(true);
  });
  test("SiteLaunchPad gates the queue block on onQueueRun", () => {
    expect(pad.includes("{onQueueRun && (")).toBe(true);
  });
});
