// DEVOTION DOORS — where a tap on a Today's Devotion task lands (owner
// ruling, Nov 3 2026, from his annotated Great Hall screenshot: the open
// tasks circled, "Click to Go"). The Devotion list is doors, not a poster:
// tap the task, land where it's done — the Wizard Philosophy ("if you want
// something it should be right there because you're right there where
// you're needing it"), travelled by the game's own doors only.
//
// THE TABLE IS STRUCK FROM THE COMPLETION EVIDENCE, not from the labels:
// every item completes through exactly one engine action (the noteDailyEvent
// funnel in daily.ts §4.2), and each action has exactly one player surface.
//   · launch family + clean_recovery — launchExpedition / its return
//     resolution (engine.ts) — live on the Exploration page.
//   · craft_item / refuel_convoy — craftItem (engine.ts) — the Workshop
//     bench INSIDE the Exploration page, landed via PlayPage's benchRequest
//     (kind null = the bench itself; "gas" = the refuel row, since gas and
//     battery are the two crafts that tick refuel_convoy).
//   · study_ember / study_chipset — the Lab's Study section (view "deploy",
//     #lab-study); "Decode a Chipset" IS the Lab's Study Chipset card.
//   · research_complete — the Lab's Research Tree (view "research").
//   · visit_cradle / cleanse_taint — the Cradle itself: the works at the top
//     of the Great Hall page, and the Purify button on that same page — the
//     door is a scroll, because the player is already home.
import type { CraftKind } from "./engine";
import type { DailyItemId } from "./daily";

export type DevotionDoor =
  /** a plain tab door (the launch pad / returns surface) */
  | { tab: "expeditions" }
  /** the Workshop bench inside the Exploration page */
  | { tab: "expeditions"; bench: CraftKind | null }
  /** a Lab view (landed via PlayPage's labViewRequest) */
  | { tab: "lab"; view: "deploy" | "research" }
  /** already home — scroll the Cradle page to the works / the Purify button */
  | { tab: "colony"; anchor: "works" | "purify" };

export const DEVOTION_DOORS: Record<DailyItemId, DevotionDoor> = {
  visit_cradle: { tab: "colony", anchor: "works" },
  launch_any: { tab: "expeditions" },
  launch_mid: { tab: "expeditions" },
  launch_deep: { tab: "expeditions" },
  clean_recovery: { tab: "expeditions" },
  study_ember: { tab: "lab", view: "deploy" },
  study_chipset: { tab: "lab", view: "deploy" },
  research_complete: { tab: "lab", view: "research" },
  craft_item: { tab: "expeditions", bench: null },
  refuel_convoy: { tab: "expeditions", bench: "gas" },
  cleanse_taint: { tab: "colony", anchor: "purify" },
};

/** The door for a daily item id, or null for an id the pool doesn't know. */
export function devotionDoor(id: string): DevotionDoor | null {
  return (DEVOTION_DOORS as Record<string, DevotionDoor>)[id] ?? null;
}
