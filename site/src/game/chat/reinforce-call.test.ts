// reinforce-call.test.ts — THE JOIN MARKER (owner 2026-11-11): a call
// for reinforcements rides inside an ordinary chat body as a strict
// marker; the renderer recognizes it and hangs the JOIN card under the
// headline. Anything malformed reads as plain chat, never a card.
// Run: bun test site/src/game/chat/reinforce-call.test.ts

import { describe, expect, test } from "bun:test";
import { buildReinforceBody, parseReinforceCall } from "./reinforce-call";

describe("the marker", () => {
  test("build → parse round-trips place and fight", () => {
    const body = buildReinforceBody("🆘 Sniklacs calls for reinforcements at Kestrel Ridge!", {
      place: "Kestrel Ridge",
      fight: "Beachhead assault",
    });
    const parsed = parseReinforceCall(body);
    expect(parsed).not.toBeNull();
    expect(parsed!.headline).toContain("Kestrel Ridge");
    expect(parsed!.place).toBe("Kestrel Ridge");
    expect(parsed!.fight).toBe("Beachhead assault");
    expect(parsed!.lat).toBeUndefined();
  });

  test("coordinates ride when the caller knows them", () => {
    const parsed = parseReinforceCall(buildReinforceBody("help", {
      place: "P",
      fight: "F",
      lat: 12.5,
      lon: -3.25,
    }));
    expect(parsed!.lat).toBe(12.5);
    expect(parsed!.lon).toBe(-3.25);
  });

  test("plain chat is not a call", () => {
    expect(parseReinforceCall("anyone got spare fuel?")).toBeNull();
    expect(parseReinforceCall("")).toBeNull();
  });

  test("a mangled marker reads as plain chat, never a card", () => {
    expect(parseReinforceCall("help ⟦rf1|only-one-part⟧")).toBeNull();
    expect(parseReinforceCall("⟦rf1|a|b|not-coords⟧")).toBeNull();
    expect(parseReinforceCall("⟦rf2|a|b⟧ later version")).toBeNull();
  });

  test("pipes in the place name can't smuggle extra fields", () => {
    const body = buildReinforceBody("h", { place: "A|B", fight: "F" });
    const parsed = parseReinforceCall(body);
    expect(parsed!.place).toBe("A B");
  });
});
