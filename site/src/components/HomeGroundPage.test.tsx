// HomeGroundPage.test.tsx — THE GROUND-WALL PIN (Nov 30 2026).
// The defect: GroundView's CROSSING OFFER effect (overland-pov commit
// 44775a7e, poured Nov 29 19:15 EST in e9750afe) registered
// useEffect(..., [camMode, scene]) — the deps array is evaluated
// DURING render, but `const scene` is declared far below in the same
// component, so every GroundView render threw a temporal-dead-zone
// ReferenceError ("Cannot access 'scene' before initialization").
// The StageBoundary caught it and showed "a record it couldn't
// read" — the home ground AND the buggy GET IN (which rides
// boardIntent into this same page) were both walled by one deps
// line, while the colony record itself was well-formed all along.
// The fix: deps name the beachhead prop the scene is built from —
// [camMode, beachhead] — and the effect callback still reads the
// render's `scene` closure (safe: effects run after render).
//
// This pin renders the page the way a FRESH FOUNDED colony meets
// it: the state is built exactly as createGameFn builds it
// (newGame -> gameId -> advance -> publicState) and wire-round-
// tripped, so the seeded homeGround record is the real one. On the
// old deps line the SSR render throws the TDZ ReferenceError and
// this test fails; on the fix the ground view stands. The second
// test pins the page's render derivations against the same state,
// so a future wall is localized instead of boundary-swallowed.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HomeGroundPage from "./HomeGroundPage";
import { newGame, advance, cradleTier } from "../game/engine";
import { publicState } from "../game/api";
import { homeGroundOf } from "../game/home-ground";
import { buildGroundScene } from "../game/ground/ground-model";
import { homeSectionOf } from "../game/hive-relocation";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import { stagingPostStateOf, stagingPostsOnGround } from "../game/staging-post";
import { equippedCosmeticArt } from "../game/cosmetic-art";
import { assignedEscortId } from "../game/escort";
import { homeWaypointRead } from "../game/solo-flight";
import { musterCheckInFor } from "../game/war/rally-muster";
import { defenseSystemsLevelOf, turretPackStateOf } from "../game/turret-packs";
import { pilotLevelOf } from "../game/pilot-skills";
import { gravimetricLevel, orbitalLevel } from "../game/research";
import { mechLevelOf } from "../game/mech-skills";
import { relationToward } from "../game/diplomacy";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import type { GameState } from "../game/types";

const NOW = 1_760_000_000_000;

/** A fresh founded colony's state, exactly as the fixed
 *  createGameFn answers it — advance before answering, so the
 *  homeGround record is seeded — then wire-round-tripped the way
 *  the client receives it. */
function freshWireState(): GameState {
  const st = newGame("QA Groundcheck", "grays" as never, NOW);
  st.gameId = "gqa123test";
  const adv = advance(st, NOW);
  const pub = publicState(adv);
  return JSON.parse(JSON.stringify(pub)) as GameState;
}

describe("HomeGroundPage — a fresh founded colony steps onto its ground", () => {
  test("the ground view renders without throwing (the Nov 30 2026 TDZ pin)", () => {
    const state = freshWireState();
    // On the old [camMode, scene] deps this render throws
    // ReferenceError: Cannot access 'scene' before initialization.
    const html = renderToStaticMarkup(
      createElement(HomeGroundPage, { state, onClose: () => {} }),
    );
    expect(html.length).toBeGreaterThan(0);
  });

  test("the record and every page derivation stand on the same state", () => {
    const state = freshWireState();
    const hg = homeGroundOf(state);
    expect(hg).not.toBeNull();
    const failures: string[] = [];
    const run = (name: string, fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        failures.push(`${name}: ${(e as Error)?.stack ?? e}`);
      }
    };
    run("cradleTier", () => cradleTier(state));
    run("liveFights", () => liveFights(state));
    run("standingRallyCount", () => standingRallyCount(state));
    run("rallyBeingCalled", () => rallyBeingCalled(state, NOW));
    run("homeSectionOf", () => homeSectionOf(state));
    run("turretPackStateOf", () => turretPackStateOf(state));
    run("defenseSystemsLevelOf", () => defenseSystemsLevelOf(state));
    run("stagingPostsOnGround", () => stagingPostsOnGround(stagingPostStateOf(state), hg!.id));
    run("homeWaypointRead", () => homeWaypointRead(state, hg!.id));
    run("musterCheckInFor", () => musterCheckInFor(state, hg!.id, NOW));
    run("pilotLevelOf", () => pilotLevelOf(state, assignedEscortId(state, "helm") ?? ""));
    run("mechLevelOf", () => mechLevelOf(state, state.vehicleFits?.ship?.engineerId ?? ""));
    run("orbitalLevel", () => orbitalLevel(state.techsResearched ?? []));
    run("gravimetricLevel", () => gravimetricLevel(state.techsResearched ?? []));
    run("equippedCosmeticArt", () => equippedCosmeticArt(state.entitlements, "banner"));
    run("entitlements.equips", () => state.entitlements.equips.vehicleTrim);
    run("relationToward", () => relationToward(state, WORLD_CONFIG_PUBLIC.worldId, "someone"));
    run("buildGroundScene", () => buildGroundScene(hg!, state.gameId ?? ""));
    expect(failures).toEqual([]);
  });
});
