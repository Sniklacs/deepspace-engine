// HiveStampSection.test.tsx — THE ALLIANCE PAGE'S HIVE STAMP DOOR
// (Wave 5 wiring, Nov 9 2026): stampHiveTemplateFn + Alliance.hiveStamp
// + hiveReadFor stood since Wave 5 with no page surface; this section
// is that surface. Server markup pins what markup can pin:
//   · every member sees the standing stamp + the read (formation,
//     anchor, who stamped it, their own slot + level-scaled gap);
//   · the stamp FORM stands only for leader/officers — a member gets
//     the words instead of a door the judge would refuse;
//   · members the viewer's map cannot place are named unmapped —
//     the read guesses nothing about them.
// The tap → verb path rides stampHiveTemplateFn (api); the stamp
// judge itself is pinned in game/hive-templates.test.ts.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HiveStampSection } from "./HiveStampSection";
import type { GameState } from "../../game/types";
import type { Alliance } from "../../game/war/alliances";
import { stampHiveTemplate } from "../../game/hive-templates";
import { emptyWorldMap } from "../../game/worldmap";
import { homeSectionOf } from "../../game/hive-relocation";

const NOW = 1_700_000_000_000;

function stateFor(gameId: string, playerName: string, techs: string[] = []): GameState {
  return {
    gameId,
    playerName,
    race: "draconians",
    createdAt: NOW - 90 * 24 * 3600_000,
    resources: { supplies: 1000, gas: 100 },
    techsResearched: techs,
    turretPacks: { packs: {}, building: [], fielded: [] },
    worldMap: emptyWorldMap(NOW),
  } as unknown as GameState;
}

function band(): Alliance {
  return {
    id: "band-1",
    name: "Test Band",
    banner: "⚔️",
    motto: "",
    members: [
      { colonyId: "lead", colonyName: "Leader", role: "leader", joinedAt: NOW },
      { colonyId: "officer-1", colonyName: "Officer", role: "officer", joinedAt: NOW },
      { colonyId: "member-1", colonyName: "Member", role: "member", joinedAt: NOW },
    ],
    applications: [],
    invites: [],
    foundedAt: NOW,
    founderId: "lead",
    homeServerId: "home",
    version: 1,
    activity: [],
  } as unknown as Alliance;
}

describe("HiveStampSection — the Alliance page's stamp door", () => {
  test("the leader sees the standing stamp, their scaled slot read, and the stamp form", () => {
    const state = stateFor("lead", "Leader", ["defense_1"]);
    const alliance = band();
    const home = homeSectionOf(state);
    const r = stampHiveTemplate(alliance, "lead", { formationId: "ring", anchor: home }, NOW);
    expect(r.ok).toBe(true);
    const html = renderToStaticMarkup(
      createElement(HiveStampSection, { state, alliance, me: "lead", token: "tok", onAction: () => {} }),
    );
    expect(html).toContain("Hive template");
    expect(html).toContain("The Ring");
    expect(html).toContain("stamped by Leader");
    // the leader stands on the anchor slot (Rampart); L1 scales the
    // job to the Chaingun and names the rest as the gap (Q10A)
    expect(html).toContain("Your slot: Rampart");
    expect(html).toContain("Your job fields: Chaingun");
    expect(html).toContain("Still to unlock: Thresher, Longeye Post");
    // officers' door stands
    expect(html).toContain("hive-stamp-button");
    expect(html).toContain("hive-stamp-clear");
    // bandmates this map cannot place are named, not guessed about
    expect(html).toContain("Not on your map yet");
    expect(html).toContain("Officer");
  });

  test("a member sees the stamp + read but NO form — the refusal is words, not a dead door", () => {
    const leadState = stateFor("lead", "Leader");
    const alliance = band();
    stampHiveTemplate(alliance, "lead", { formationId: "ring", anchor: homeSectionOf(leadState) }, NOW);
    const memberState = stateFor("member-1", "Member");
    const html = renderToStaticMarkup(
      createElement(HiveStampSection, { state: memberState, alliance, me: "member-1", token: "tok", onAction: () => {} }),
    );
    expect(html).toContain("The Ring");
    expect(html).toContain("Your leader and officers stamp the band&#x27;s template");
    expect(html).not.toContain("hive-stamp-button");
    expect(html).not.toContain("hive-formation-select");
  });

  test("no stamp: the section says so plainly, and an officer still gets the door", () => {
    const state = stateFor("lead", "Leader");
    const alliance = band();
    const html = renderToStaticMarkup(
      createElement(HiveStampSection, { state, alliance, me: "lead", token: "tok", onAction: () => {} }),
    );
    expect(html).toContain("No template is stamped");
    expect(html).toContain("hive-stamp-button");
    expect(html).toContain("Stamp the template");
  });
});
