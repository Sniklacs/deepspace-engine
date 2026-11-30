// PUSH STRIKE HOOKS — the integration legs, driven through the REAL
// engine.advance (the exact code the server runs on every touch).
//
// These are the audit's conscience legs, replayed against the
// Stage-1 strike drives:
//   WATCHED (stage 3): exactly ONE warning push, stage-3 copy,
//     exactly ONE landing push at touchdown, then exactly ONE
//     settlement push — across replayed ticks too.
//   BLIND (stage 0): ZERO warning pushes ever — the approach stays
//     silent — but exactly ONE landing push at the hit and exactly
//     ONE settlement push. The landing is an EVENT on the colony's
//     own ground, not intel (Hans's strike, Nov 24 2026: two
//     warnings, to EVERYBODY, playing or not). If the warning side
//     of this leg fails, the build fails: a blind node that hears
//     the approach has broken the intel law.
//   STAGE 1: the warning carries signature + node + ETA and NOTHING
//     else — no Chorus, no count, no grade, no origin. The landing
//     carries the node name only; its title names the Chorus
//     because the EVENT is the Chorus at the gates.
//
// The assertions read state.pendingPushes — the outbox the api.ts
// handlers drain. Delivery itself is push-send.test.ts's ground;
// real delivery to a real phone is not provable in this rig at all
// (see the checkpoint's named gap).
//
// Run: bun test src/game/push-strike-hooks.test.ts
import { describe, expect, test } from "bun:test";
import { advance, newGame } from "./engine";
import { standingChorusStrike } from "./chorus-strike";
import { colonyNodeId, coveredNodeName, setSatelliteStage } from "./satellites";
import { addCohort, emptyTroopHome } from "./war/troops";
import type { GameState } from "./types";
import type { PendingPush } from "./push-outbox";

const T0 = 1_800_000_000_000;
const HOUR = 3600_000;

/** A founded colony with a real garrison and Chorus pressure over
 *  the trigger line (the chorus-strike.test.ts colony pattern). */
function colony(pressure = 130, garrison = 300): GameState {
  const s = newGame("Strike Vet", "watchers", T0 - 30 * 24 * HOUR);
  if (!s.troops) s.troops = { home: emptyTroopHome(T0), bands: [], history: [] };
  s.gameId = "colony-push-hooks-test";
  s.chorusAttention = Math.min(100, pressure);
  s.corruption = Math.max(0, pressure - s.chorusAttention);
  if (garrison > 0) addCohort(s.troops!.home.roster, "bulwark", garrison, T0 - 1000);
  s.resources.supplies = 10_000;
  s.resources.embers = 400;
  return s;
}

function pushes(s: GameState): PendingPush[] {
  return s.pendingPushes ?? [];
}
function warnings(s: GameState): PendingPush[] {
  return pushes(s).filter((p) => p.kind === "strike-warning");
}
function landings(s: GameState): PendingPush[] {
  return pushes(s).filter((p) => p.kind === "strike-landed");
}
function settlements(s: GameState): PendingPush[] {
  return pushes(s).filter((p) => p.kind === "strike-settled");
}

describe("WATCHED — stage 3: one warning, one landing, one settlement", () => {
  test("the whole journey queues exactly three pushes, one of each kind", () => {
    const s = colony();
    const node = colonyNodeId(s);
    setSatelliteStage(s, node, 3);

    advance(s, T0);
    const strike = standingChorusStrike(s);
    expect(strike).not.toBeNull();
    expect(warnings(s)).toHaveLength(1);
    expect(landings(s)).toHaveLength(0);
    expect(settlements(s)).toHaveLength(0);
    const w = warnings(s)[0];
    expect(w.title).toBe("The Chorus");
    expect(w.body.includes(coveredNodeName(node))).toBe(true);
    expect(w.body.includes(`~${strike!.force.troops} troops`)).toBe(true);
    expect(w.body.includes("G3")).toBe(false);
    expect(w.tag).toBe(`strike-warning:${strike!.raidId}`);

    // A replayed tick at the same moment queues nothing new — the
    // alarm's fired stamp, not luck, is the exactly-once mechanism.
    advance(s, T0);
    expect(warnings(s)).toHaveLength(1);

    // The moment of touchdown: exactly ONE landing push joins — the
    // event word, node name only, no count even at stage 3.
    advance(s, strike!.landsAt + 1);
    expect(strike!.status).toBe("landed");
    expect(landings(s)).toHaveLength(1);
    expect(settlements(s)).toHaveLength(0);
    const l = landings(s)[0];
    expect(l.title).toBe("The Chorus has come");
    expect(l.body).toBe(`${coveredNodeName(node)} — the strike has landed. The garrison stands.`);
    expect(l.body.includes("troops")).toBe(false);
    expect(l.tag).toBe(`strike-landed-${strike!.id}`);

    // A replayed tick past touchdown lands nothing twice — the
    // inbound → landed flip, not luck, is the mechanism.
    advance(s, strike!.landsAt + 2);
    expect(landings(s)).toHaveLength(1);

    // Hours past touchdown: the battle resolves and settles inside
    // the catch-up advance; exactly one settlement push joins.
    advance(s, strike!.landsAt + 6 * HOUR);
    expect(settlements(s)).toHaveLength(1);
    expect(warnings(s)).toHaveLength(1);
    expect(landings(s)).toHaveLength(1);
    expect(settlements(s)[0].tag).toBe(`strike-settled:${strike!.id}`);

    // And a later tick settles nothing twice.
    advance(s, strike!.landsAt + 12 * HOUR);
    expect(settlements(s)).toHaveLength(1);
    expect(pushes(s)).toHaveLength(3);
  });
});

describe("BLIND — stage 0: the approach silent, the hit heard", () => {
  test("zero at filing, no warning ever, ONE landing at the hit, one at settlement", () => {
    const s = colony();
    setSatelliteStage(s, colonyNodeId(s), 0);

    advance(s, T0);
    const strike = standingChorusStrike(s);
    expect(strike).not.toBeNull(); // the strike files — blindness is not safety
    expect(pushes(s)).toHaveLength(0); // and the phone says NOTHING

    // Touchdown: the blind colony hears the HIT — an event on its
    // own ground, spoken to everyone — and still never the warning.
    advance(s, strike!.landsAt + 1);
    expect(warnings(s)).toHaveLength(0);
    expect(landings(s)).toHaveLength(1);
    expect(settlements(s)).toHaveLength(0);

    advance(s, strike!.landsAt + 6 * HOUR);
    expect(warnings(s)).toHaveLength(0);
    expect(landings(s)).toHaveLength(1);
    expect(settlements(s)).toHaveLength(1);
    expect(pushes(s)).toHaveLength(2);
  });
});

describe("STAGE 1 — presence only reaches the phone", () => {
  test("signature + node + ETA; no Chorus, no count, no grade, no origin", () => {
    const s = colony();
    const node = colonyNodeId(s);
    setSatelliteStage(s, node, 1);

    advance(s, T0);
    const strike = standingChorusStrike(s);
    expect(strike).not.toBeNull();
    expect(warnings(s)).toHaveLength(1);
    const w = warnings(s)[0];
    expect(w.title).toBe("Unidentified signature");
    expect(w.body.includes(coveredNodeName(node))).toBe(true);
    expect(w.body.includes("Chorus")).toBe(false);
    expect(w.body.includes(String(strike!.force.troops))).toBe(false);
    expect(w.body.includes("G3")).toBe(false);
    // The origin site's name never stands in a warning.
    expect(w.body.includes("Academies")).toBe(false);

    // At touchdown the landing sounds even at stage 1 — an event,
    // not intel. Its TITLE names the Chorus (the event IS the
    // Chorus at the gates, as the in-game landing line names them);
    // its BODY carries the node name and nothing else: no count,
    // no grade, no origin.
    advance(s, strike!.landsAt + 1);
    expect(landings(s)).toHaveLength(1);
    const l = landings(s)[0];
    expect(l.title).toBe("The Chorus has come");
    expect(l.body).toBe(`${coveredNodeName(node)} — the strike has landed. The garrison stands.`);
    expect(l.body.includes("Chorus")).toBe(false);
    expect(l.body.includes(String(strike!.force.troops))).toBe(false);
    expect(l.body.includes("G3")).toBe(false);
    expect(l.body.includes("Academies")).toBe(false);
  });
});
