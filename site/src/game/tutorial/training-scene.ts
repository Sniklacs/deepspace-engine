// TRAINING SCENE — the guided first battle's muster. This is the game's own
// demo scene (battle-scene-model.buildDemoScene — the same synthetic battle
// the Arena's practice view runs on the real engine), re-mustered for
// teaching. Nothing here forks the engine: it is the demo scene object with
// its unit table adjusted, the way a drill instructor stacks a deck.
//
// Adjustments, and why:
//   · TROOPS MANUAL AT START (owner ruling 2026-11-05): the line squads
//     (MAIN / both FLANKs, both sides) start ON the field at their muster,
//     holding — "troops all the way back… let the player start moving."
//     Nothing advances on a timer; the player's first order is the first
//     movement this battle ever sees. The scene is also flagged `guided`,
//     which disarms the battle clock's teeth in the sim (no escalation
//     waves, no clock fail, no scripted attrition, no hustle comms).
//   · The REAR and the RESERVE stay embarked with enterAtS at NEVER: both
//     entry doors (the combat drop, the hot-drop) belong to the player's
//     hand, not the timer — an accepted order is the call-in, so they
//     answer the instant he gives one and never before.
//   · The defending garrison fights at half strength (hp01 × 0.5): the
//     brief is a FORGIVING battle — survivable first, always (the same
//     principle as the prologue's §12.3). The Chorus still shoots back;
//     lessons about flinch and commitment need real fire, just not an
//     execution.
import { buildDemoScene, WORLD_H, type SceneBattle } from "../war/battle-scene-model";
import type { ManeuverVector } from "../war/war-types";

/** Never, in any real sitting — a year of scene-seconds. Finite on
 *  purpose: the scene object must stay JSON-safe end to end. */
const NEVER_ENTER_S = 365 * 24 * 3600;

const LINE_VECTORS: readonly ManeuverVector[] = ["MAIN", "FLANK_LEFT", "FLANK_RIGHT"];

/** THE DOOR (spec D5): the whole defender line — its drop line and its
 *  hold — stands this much closer to the attacker's touchdown, so the
 *  lines close to first-contact distance in a short march instead of a
 *  long one when the player advances. The line's internal layering is
 *  preserved (the shift is uniform); nothing about the real demo scene
 *  changes. */
const DEFENDER_LINE_SHIFT = 0.12;

export function buildTrainingScene(nowMs: number): SceneBattle {
  const demo = buildDemoScene(nowMs);
  const units = demo.units.map((u) => {
    if (u.side === "defender") {
      const shifted = {
        ...u,
        hp01: Math.max(0.1, u.hp01 * 0.5),
        y: Math.min(WORLD_H - 0.04, u.y + DEFENDER_LINE_SHIFT),
        ty: Math.min(WORLD_H - 0.04, u.ty + DEFENDER_LINE_SHIFT),
      };
      // The defender's line holds its ground at its muster; its rear and
      // reserve never auto-enter either — the field is still until the
      // player makes it otherwise.
      return LINE_VECTORS.includes(u.vector)
        ? { ...shifted, state: "holding" as const, enterAtS: 0, tx: shifted.x, ty: shifted.y }
        : { ...shifted, enterAtS: NEVER_ENTER_S };
    }
    if (u.vector === "RESERVE") {
      return { ...u, enterAtS: NEVER_ENTER_S, onCall: true };
    }
    if (u.vector === "REAR") {
      return { ...u, enterAtS: NEVER_ENTER_S };
    }
    // Attacker line squads: on the field at the back, holding, orders
    // only. tx/ty = their own muster — there is nowhere they mean to be
    // until the commander says so.
    return LINE_VECTORS.includes(u.vector)
      ? { ...u, state: "holding" as const, enterAtS: 0, tx: u.x, ty: u.y }
      : u;
  });
  return {
    ...demo,
    id: "guided-first-battle",
    name: "Guided first battle — Muster Flats",
    tier: "Guided",
    guided: true,
    units,
    troops: { attacker: demo.troops.attacker, defender: Math.round(demo.troops.defender / 2) },
  };
}
