// FIRST-VISIT WALKTHROUGHS + THE LEARN DOOR — the contract (owner,
// Oct 17 2026). A place introduces itself ONCE (purpose first, 2–4
// cards), never into a fight or over another lesson, never twice — and
// the door to the whole school is one tap from the shell's chrome. The
// pure gate + data are audited here like doctrine; the store's behavior
// is driven end-to-end; the UI seams are source-pinned (the house style:
// exit-law.test.ts, PlanetSheet.test.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  decodeProgress,
  encodeProgress,
  freshProgress,
  markPlaceWalked,
  placeWalked,
} from "./framework";
import { TUT_ACTS } from "./acts";
import {
  PLACES,
  PLACE_FOR_TAB,
  placeById,
  shouldStartWalkthrough,
  walkCardCount,
  type WalkGateContext,
} from "./walkthroughs";
import {
  closeLearn,
  enterPlace,
  markPrologueServedThisSession,
  openLearn,
  prologueLoginServeDue,
  replayWalkthrough,
  resetPrologueSessionServe,
  setDebriefStanding,
  setStoryOpen,
  tutorialSnapshot,
  walkExit,
  walkFullLessons,
  walkNext,
} from "./ui-store";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);

const CLEAR: WalkGateContext = {
  runActive: false,
  battleOpen: false,
  walkOpen: false,
  learnOpen: false,
  blocked: false,
};

describe("progress — the places record", () => {
  test("codec round-trips walked places; a legacy blob reads as none walked", () => {
    let p = freshProgress();
    p = markPlaceWalked(p, "cradle");
    p = markPlaceWalked(p, "world");
    const back = decodeProgress(encodeProgress(p));
    expect(back.places).toEqual(["cradle", "world"]);
    // a pre-walkthrough blob (no `places` key at all) decodes clean
    const legacy = decodeProgress('{"acts":{},"offerDismissed":false,"coach":[]}');
    expect(legacy.places).toEqual([]);
    expect(decodeProgress("not json").places).toEqual([]);
  });

  test("markPlaceWalked is idempotent — same object when already recorded", () => {
    const p = markPlaceWalked(freshProgress(), "lab");
    expect(placeWalked(p, "lab")).toBe(true);
    expect(placeWalked(p, "forge")).toBe(false);
    expect(markPlaceWalked(p, "lab")).toBe(p);
  });
});

describe("walkthrough data — the comprehensibility audit, enforced", () => {
  test("every place states its purpose first and runs 2–4 cards", () => {
    const ids = new Set<string>();
    for (const place of PLACES) {
      expect(ids.has(place.id)).toBe(false);
      ids.add(place.id);
      expect(place.name.length).toBeGreaterThan(2);
      expect(place.purpose.length).toBeGreaterThan(60);
      const total = walkCardCount(place);
      expect(total).toBeGreaterThan(1);
      expect(total).toBeLessThan(5);
      const cardIds = new Set<string>();
      for (const card of place.cards) {
        expect(cardIds.has(card.id)).toBe(false);
        cardIds.add(card.id);
        expect(card.title.length).toBeGreaterThan(3);
        expect(card.body.length).toBeGreaterThan(40);
      }
      // the full-lessons deep link must land on a real act
      if (place.actId) {
        expect(TUT_ACTS.some((a) => a.id === place.actId)).toBe(true);
      }
    }
  });

  test("the required places all exist, and every tab mapping lands on one", () => {
    for (const want of [
      "cradle", "world", "exploration", "lab", "forge", "armory", "barracks",
      "heroes", "loadout", "alliance", "beachhead", "battles", "storefront",
    ]) {
      expect(placeById(want)?.id).toBe(want);
    }
    for (const placeId of Object.values(PLACE_FOR_TAB)) {
      expect(placeById(placeId)?.id).toBe(placeId);
    }
    // the tabs a player lives on map to their places
    expect(PLACE_FOR_TAB["colony"]).toBe("cradle");
    expect(PLACE_FOR_TAB["world"]).toBe("world");
    expect(PLACE_FOR_TAB["expeditions"]).toBe("exploration");
    expect(PLACE_FOR_TAB["battles"]).toBe("battles");
    expect(PLACE_FOR_TAB["formations"]).toBe("loadout");
  });
});

describe("the gate — once only, and only into clear air", () => {
  test("a fresh place in clear air starts; a walked place never re-fires", () => {
    const fresh = freshProgress();
    expect(shouldStartWalkthrough(fresh, "cradle", CLEAR)).toBe(true);
    const walked = markPlaceWalked(fresh, "cradle");
    expect(shouldStartWalkthrough(walked, "cradle", CLEAR)).toBe(false);
    // …unless the player explicitly asks for the replay in Learn
    expect(shouldStartWalkthrough(walked, "cradle", CLEAR, { replay: true })).toBe(true);
  });

  test("every suppression vetoes — a lesson, the battle, the overlay, a block", () => {
    const fresh = freshProgress();
    expect(shouldStartWalkthrough(fresh, "world", { ...CLEAR, runActive: true })).toBe(false);
    expect(shouldStartWalkthrough(fresh, "world", { ...CLEAR, battleOpen: true })).toBe(false);
    expect(shouldStartWalkthrough(fresh, "world", { ...CLEAR, walkOpen: true })).toBe(false);
    expect(shouldStartWalkthrough(fresh, "world", { ...CLEAR, learnOpen: true })).toBe(false);
    // the live-battle / caller veto — and it vetoes replays too
    expect(shouldStartWalkthrough(fresh, "battles", { ...CLEAR, blocked: true })).toBe(false);
    expect(shouldStartWalkthrough(fresh, "battles", { ...CLEAR, blocked: true }, { replay: true })).toBe(false);
    expect(shouldStartWalkthrough(fresh, "nowhere", CLEAR)).toBe(false);
  });
});

describe("the store — enter, walk, exit, replay", () => {
  test("the whole life of a walkthrough, in order", () => {
    // first entry fires the introduction
    enterPlace("cradle");
    expect(tutorialSnapshot().walk?.placeId).toBe("cradle");
    expect(tutorialSnapshot().walk?.card).toBe(0);
    // one at a time: a second place cannot pile on
    enterPlace("world");
    expect(tutorialSnapshot().walk?.placeId).toBe("cradle");
    // walk it to the end — stepping past the last card finishes + records
    const cradleCards = walkCardCount(placeById("cradle")!);
    for (let i = 0; i < cradleCards; i++) walkNext();
    expect(tutorialSnapshot().walk).toBeNull();
    expect(tutorialSnapshot().progress.places.includes("cradle")).toBe(true);
    // second entry does NOT fire again
    enterPlace("cradle");
    expect(tutorialSnapshot().walk).toBeNull();
    // the Learn replay re-arms it manually
    replayWalkthrough("cradle");
    expect(tutorialSnapshot().walk?.placeId).toBe("cradle");
    expect(tutorialSnapshot().walk?.replay).toBe(true);
    // the ✕ leaves in one tap — and counts as seen
    walkExit();
    expect(tutorialSnapshot().walk).toBeNull();
    // the Learn door suppresses introductions while it is open…
    openLearn();
    expect(tutorialSnapshot().learnOpen).toBe(true);
    enterPlace("lab");
    expect(tutorialSnapshot().walk).toBeNull();
    closeLearn();
    // …and the full-lessons exit deep-links to the place's act
    enterPlace("world");
    expect(tutorialSnapshot().walk?.placeId).toBe("world");
    walkFullLessons();
    expect(tutorialSnapshot().walk).toBeNull();
    expect(tutorialSnapshot().learnOpen).toBe(true);
    expect(tutorialSnapshot().learnFocusAct).toBe("globe");
    expect(tutorialSnapshot().progress.places.includes("world")).toBe(true);
    closeLearn();
  });

  test("a blocked first visit is not consumed — the next clear entry fires", () => {
    enterPlace("lab", { blocked: true });
    expect(tutorialSnapshot().walk).toBeNull();
    expect(tutorialSnapshot().progress.places.includes("lab")).toBe(false);
    enterPlace("lab");
    expect(tutorialSnapshot().walk?.placeId).toBe("lab");
    walkExit();
  });

  test("a standing debrief holds the first visit — vetoed, never consumed (overlay queue)", () => {
    // the Debrief's window stands: the walk gate folds its claim into
    // the blocked veto, so no card starts over it…
    setDebriefStanding(true);
    enterPlace("storefront");
    expect(tutorialSnapshot().walk).toBeNull();
    // …and the veto consumes nothing: the place is still unintroduced
    expect(tutorialSnapshot().progress.places.includes("storefront")).toBe(false);
    // the claim releases — the place introduces itself on the next entry
    setDebriefStanding(false);
    enterPlace("storefront");
    expect(tutorialSnapshot().walk?.placeId).toBe("storefront");
    walkExit();
    expect(tutorialSnapshot().walk).toBeNull();
  });
});

describe("the Learn door — shell seams (source pins)", () => {
  test("the door button is a real Button-Law button with a label", () => {
    const src = read("../../components/tutorial/LearnDoorButton.tsx");
    expect(has(src, 'data-testid="learn-door"')).toBe(true);
    // RE-PINNED Nov 12 2026 (small-buttons pass, geometry only): the
    // door's fixed 44px became the compact standard's .btn-std (36px
    // at dial 1, dial-priced) by the owner's small-screen order.
    expect(has(src, "btn-std")).toBe(true);
    expect(has(src, "active:scale-[0.98]")).toBe(true);
    expect(has(src, "Learn")).toBe(true);
  });

  test("the door rides the ribbon cluster and both full-screen headers", () => {
    const ribbon = read("../../components/shell/Ribbon.tsx");
    expect(has(ribbon, "LearnDoorButton")).toBe(true);
    expect(has(ribbon, "onLearn")).toBe(true);
    expect(has(read("../../components/BeachheadPage.tsx"), "LearnDoorButton")).toBe(true);
    expect(has(read("../../components/CircuitPage.tsx"), "LearnDoorButton")).toBe(true);
    const play = read("../../routes/play.tsx");
    expect(has(play, "onLearn={() => { openLearn(); sound.click(); }}")).toBe(true);
  });

  test("the Learn home carries the acts AND the place replays", () => {
    const home = read("../../components/tutorial/LearnHome.tsx");
    expect(has(home, "replayWalkthrough")).toBe(true);
    expect(has(home, "learn-replay-")).toBe(true);
    expect(has(home, "focusActId")).toBe(true);
    const overlay = read("../../components/tutorial/LearnOverlay.tsx");
    expect(has(overlay, "<LearnHome")).toBe(true);
    expect(has(overlay, "Sheet")).toBe(true);
  });
});

describe("walkthrough card — Exit Law + triggers (source pins)", () => {
  test("every card carries a ≥44px exit; next/back/full-lessons are real buttons", () => {
    const src = read("../../components/tutorial/WalkthroughCard.tsx");
    expect(has(src, 'data-testid="walkthrough-card"')).toBe(true);
    expect(has(src, 'data-testid="walk-exit"')).toBe(true);
    expect(has(src, "min-h-[44px] min-w-[44px]")).toBe(true);
    expect(has(src, 'data-testid="walk-next"')).toBe(true);
    expect(has(src, 'data-testid="walk-back"')).toBe(true);
    expect(has(src, 'data-testid="walk-full-lessons"')).toBe(true);
  });

  test("entries are wired: tabs, the storefront, the forge door, the War Room", () => {
    const play = read("../../routes/play.tsx");
    expect(has(play, "PLACE_FOR_TAB")).toBe(true);
    // The veto set grew a fourth member Nov 2 2026 (prologue catch-up):
    // while the door story presents from the shell, no walkthrough may
    // stack on it. The pin follows the wiring, as it did each time before.
    expect(has(play, "enterPlace(place, { blocked: storyOwnsScreen || liveBattleUp || doorWaits || doorStoryUp })")).toBe(true);
    expect(has(play, 'enterPlace("storefront"')).toBe(true);
    expect(has(read("../../components/screens/CradleScreen.tsx"), 'enterPlace("forge"')).toBe(true);
    expect(has(read("../../components/ArenaPanel.tsx"), 'enterPlace("battles")')).toBe(true);
    const host = read("../../components/tutorial/TutorialHost.tsx");
    expect(has(host, "WalkthroughCard")).toBe(true);
    expect(has(host, "LearnOverlay")).toBe(true);
  });
});

describe("replay from inside the Learn overlay (owner report, Oct 19 2026)", () => {
  test("Walk me through again works while the Learn door is open", () => {
    if (tutorialSnapshot().walk) walkExit();
    closeLearn();
    openLearn();
    expect(tutorialSnapshot().learnOpen).toBe(true);
    replayWalkthrough("cradle");
    expect(tutorialSnapshot().walk?.placeId).toBe("cradle");
    expect(tutorialSnapshot().walk?.replay).toBe(true);
    expect(tutorialSnapshot().learnOpen).toBe(false);
    walkExit();
  });
});

describe("the missed prologue — shell delivery (owner's grade, Nov 2 2026)", () => {
  test("storyOpen raises, lowers, and is idempotent in the store", () => {
    setStoryOpen(false);
    expect(tutorialSnapshot().storyOpen).toBe(false);
    setStoryOpen(true);
    expect(tutorialSnapshot().storyOpen).toBe(true);
    setStoryOpen(true);
    expect(tutorialSnapshot().storyOpen).toBe(true);
    setStoryOpen(false);
    expect(tutorialSnapshot().storyOpen).toBe(false);
  });

  test("the login serve is due without storage, and the memory guard stands it down after one serving", () => {
    // LEGITIMATE CHANGE (owner 2026-11-08): this pin used to hold the
    // Nov 2 catch-up (storyCatchUpDue — doorDone && never served,
    // failing CLOSED without storage). The catch-up is retired: the
    // film serves once per LOGIN. This suite runs storageless, so the
    // session guard rides its memory fallback: due at the login,
    // stood down the moment the serving is marked, owed again after
    // a sign-out reset.
    resetPrologueSessionServe();
    expect(prologueLoginServeDue()).toBe(true);
    markPrologueServedThisSession();
    expect(prologueLoginServeDue()).toBe(false);
    resetPrologueSessionServe();
    expect(prologueLoginServeDue()).toBe(true);
    resetPrologueSessionServe();
  });

  test("the shell presenter is wired: the one login seam, both records written at the start", () => {
    const host = read("../../components/tutorial/TutorialHost.tsx");
    // LEGITIMATE CHANGE (owner 2026-11-08): the Nov 2 seams — A (the
    // catch-up) and B/C (the battle's edges) — retire into ONE login
    // seam: the film serves at the shell's first clear moment of
    // every login, gated by prologueLoginServeDue (the toggle + the
    // per-login session marker — never the lifetime seen record).
    expect(has(host, "prologueLoginServeDue()")).toBe(true); // seam L — the login serve
    expect(has(host, "markPrologueServedThisSession()")).toBe(true); // this login's serving, recorded at the start
    expect(has(host, "markDoorPrologueSeen()")).toBe(true); // the lifetime record, still written at the start
    expect(has(host, "<DoorPrologue")).toBe(true);
    expect(has(host, "<AdjutantMeet")).toBe(true);
    // LEGITIMATE CHANGE (prologue package, owner 2026-11-06): a
    // player-asked replay owns the screen by the same law as the
    // story, so storyOpen tracks the phase OR the replay flag; and
    // the login serve flows through beginStory, which asks the one
    // per-login question before serving.
    expect(has(host, "setStoryOpen(storyPhase !== null || prologueReplayOpen)")).toBe(true);
    expect(has(host, "!prologueLoginServeDue()")).toBe(true);
    expect(has(host, "closePrologueReplay")).toBe(true);
  });

  test("nothing stacks on the prologue: the debrief stands down while storyOpen", () => {
    const debrief = read("../../components/DebriefWindow.tsx");
    expect(has(debrief, "const { storyOpen, walk } = useTutorial();")).toBe(true);
    expect(has(debrief, "if (phase !== \"hidden\" || !record || storyOpen || walk) return;")).toBe(true);
    expect(has(debrief, "!debriefUnlocked() || storyOpen")).toBe(true);
    expect(has(debrief, "if (storyOpen) return null;")).toBe(true);
  });

  test("the debrief claims the queue while it stands, and yields to a standing card (overlay queue)", () => {
    const debrief = read("../../components/DebriefWindow.tsx");
    // the claim: raised on every phase but hidden, released on unmount
    expect(has(debrief, "setDebriefStanding(phase !== \"hidden\")")).toBe(true);
    expect(has(debrief, "() => setDebriefStanding(false)")).toBe(true);
    // the yield: the standing chip door hides while a walk stands
    expect(has(debrief, "|| walk) return null;")).toBe(true);
  });
});
