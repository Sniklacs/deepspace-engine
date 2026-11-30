// prologue-package.test.ts — the pins for the owner's Nov 6 2026 ruling:
// the prologue film is the player's to keep. A hard replay button that
// works whatever the record says, and a Settings toggle that governs
// AUTO-PLAY ONLY — never the button, and never by quietly marking the
// film seen. The drive (flow-check/prologue-package-check.mjs) proves
// the same laws standing up in the shell; these pins hold them in the
// store, where both presenters (DoorBattle, TutorialHost) read them.
// Nov 8 2026 addendum (owner's ruling): auto-play serves ONCE PER
// LOGIN — the lifetime seen record is written but never read as a
// gate; the per-login pins live in their own describe below.
import { beforeEach, describe, expect, test } from "bun:test";
import {
  PROLOGUE_SERVE_ABSENCE_MS,
  closePrologueReplay,
  doorPrologueAutoplay,
  doorPrologueSeen,
  markDoorPrologueSeen,
  markPrologueServedThisSession,
  prologueLoginServeDue,
  prologueServeAbsenceExpired,
  prologueServedThisSession,
  prologueShouldAutoplay,
  requestPrologueReplay,
  resetPrologueSessionServe,
  tutorialSnapshot,
} from "./ui-store";
import { setDebriefBootAbsenceForTest } from "../debrief-store";
import {
  deviceSnapshot,
  resetDeviceCache,
  setDevicePrologueAutoplay,
} from "../i18n/device";
import { CATALOGUES } from "../i18n/catalogues";
import { LANG_CODES, SOURCE_LANG } from "../i18n/languages";

const SEEN_KEY = "unbound-door-prologue-seen";

const store = new Map<string, string>();
const sessionStore = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  },
  sessionStorage: {
    getItem: (k: string) => sessionStore.get(k) ?? null,
    setItem: (k: string, v: string) => void sessionStore.set(k, v),
    removeItem: (k: string) => void sessionStore.delete(k),
  },
  location: { search: "" },
};

beforeEach(() => {
  store.clear();
  sessionStore.clear();
  resetPrologueSessionServe();
  resetDeviceCache();
  closePrologueReplay();
  setDebriefBootAbsenceForTest(null);
});

describe("the replay door (owner 2026-11-06)", () => {
  test("(a) replay opens with the seen flag already set — the once-only record is no wall", () => {
    markDoorPrologueSeen();
    expect(doorPrologueSeen()).toBe(true);
    requestPrologueReplay();
    expect(tutorialSnapshot().prologueReplayOpen).toBe(true);
    closePrologueReplay();
    expect(tutorialSnapshot().prologueReplayOpen).toBe(false);
  });

  test("(a) replay opens with the toggle OFF too — the switch governs auto-play, never the button", () => {
    setDevicePrologueAutoplay(false);
    requestPrologueReplay();
    expect(tutorialSnapshot().prologueReplayOpen).toBe(true);
  });

  test("(a) asking for a replay marks the film seen at the start — the record is still written", () => {
    expect(doorPrologueSeen()).toBe(false);
    requestPrologueReplay();
    expect(doorPrologueSeen()).toBe(true);
    // LEGITIMATE CHANGE (owner 2026-11-08): the seen record no longer
    // gates auto-play, so it can no longer be what stands behind a
    // replay. What stands behind it now is order: the login serve
    // fires at the session's first clear moment, before any replay
    // can be asked for, and the session guard (below) forbids a
    // second serving in that login.
    expect(prologueShouldAutoplay()).toBe(true);
  });

  test("(d) a replay touches nothing else in the store — the player lands back where he stood", () => {
    const before = tutorialSnapshot();
    requestPrologueReplay();
    const mid = tutorialSnapshot();
    expect(mid.run).toBe(before.run);
    expect(mid.battleOpen).toBe(before.battleOpen);
    expect(mid.cardOpen).toBe(before.cardOpen);
    expect(mid.learnOpen).toBe(before.learnOpen);
    expect(mid.walk).toBe(before.walk);
    expect(mid.progress).toBe(before.progress);
    closePrologueReplay();
    const after = tutorialSnapshot();
    expect(after.prologueReplayOpen).toBe(false);
    expect(after.run).toBe(before.run);
    expect(after.battleOpen).toBe(before.battleOpen);
    expect(after.progress).toBe(before.progress);
  });
});

describe("the auto-play toggle (owner 2026-11-06)", () => {
  test("(c) default is ON — the shipped door, unchanged", () => {
    expect(deviceSnapshot().prologueAutoplay).toBe(true);
    expect(doorPrologueAutoplay()).toBe(true);
  });

  test("(c) ON serves at every login — the seen record is no gate (owner 2026-11-08)", () => {
    // LEGITIMATE CHANGE: this pin used to read "an unserved player is
    // served, a served one is not" — the Nov 6 once-only law. Hans
    // reversed it on Nov 8 2026: seen or not, the toggle alone decides.
    expect(prologueShouldAutoplay()).toBe(true);
    markDoorPrologueSeen();
    expect(prologueShouldAutoplay()).toBe(true);
  });

  test("(b) OFF suppresses auto-play at the door even for a player who has never seen the film", () => {
    setDevicePrologueAutoplay(false);
    expect(doorPrologueAutoplay()).toBe(false);
    expect(prologueShouldAutoplay()).toBe(false);
  });

  test("(b) OFF does NOT mark the film seen — switching back ON serves the unserved player as before", () => {
    setDevicePrologueAutoplay(false);
    expect(prologueShouldAutoplay()).toBe(false);
    expect(store.has(SEEN_KEY)).toBe(false);
    expect(doorPrologueSeen()).toBe(false);
    setDevicePrologueAutoplay(true);
    expect(prologueShouldAutoplay()).toBe(true);
  });

  test("the choice persists on the device record, not just the session snapshot", () => {
    setDevicePrologueAutoplay(false);
    resetDeviceCache();
    expect(deviceSnapshot().prologueAutoplay).toBe(false);
    setDevicePrologueAutoplay(true);
    resetDeviceCache();
    expect(deviceSnapshot().prologueAutoplay).toBe(true);
  });
});

describe("once per login (owner 2026-11-08)", () => {
  test("the login serve is due for an established, fully-seen player — that was Hans's case", () => {
    markDoorPrologueSeen();
    expect(doorPrologueSeen()).toBe(true);
    expect(prologueLoginServeDue()).toBe(true);
  });

  test("a serving marks the session, and the session stands down for the rest of that login", () => {
    expect(prologueServedThisSession()).toBe(false);
    markPrologueServedThisSession();
    expect(prologueServedThisSession()).toBe(true);
    expect(prologueLoginServeDue()).toBe(false);
    // Not even clearing the lifetime record re-arms it mid-login.
    store.delete(SEEN_KEY);
    expect(prologueLoginServeDue()).toBe(false);
  });

  test("sign-out resets the serve: the next login is owed the film again", () => {
    markPrologueServedThisSession();
    expect(prologueLoginServeDue()).toBe(false);
    resetPrologueSessionServe();
    expect(prologueServedThisSession()).toBe(false);
    expect(prologueLoginServeDue()).toBe(true);
  });

  test("the login serve is exactly the autoplay predicate AND the unserved session — no third gate", () => {
    // The toggle half of the predicate is pinned by the block above
    // (a)/(b)/(c): OFF makes prologueShouldAutoplay false, and the
    // login serve reads that same predicate — so OFF means no
    // serving, however new the login. What THIS pin adds is the
    // composition: due === autoplay && !served, across every state
    // of the session marker, with the lifetime seen flag set the
    // whole time. (No device setter is called here on purpose: in
    // the full-suite worker a sibling file can leave the DOM
    // half-torn-down and the setter's applyToDocument throws — the
    // standing (b) red in the pristine pool is that same trap.)
    markDoorPrologueSeen();
    resetPrologueSessionServe();
    expect(prologueLoginServeDue()).toBe(prologueShouldAutoplay() && !prologueServedThisSession());
    expect(prologueLoginServeDue()).toBe(true);
    markPrologueServedThisSession();
    expect(prologueLoginServeDue()).toBe(prologueShouldAutoplay() && !prologueServedThisSession());
    expect(prologueLoginServeDue()).toBe(false);
    resetPrologueSessionServe();
    expect(prologueLoginServeDue()).toBe(true);
  });

  test("a door serving and the shell's login serve share the one session marker — no double serve", () => {
    // DoorBattle marks the session served when the door film starts;
    // the shell asks the same record after signup.
    markPrologueServedThisSession();
    expect(prologueLoginServeDue()).toBe(false);
  });
});

describe("the absence amendment (owner 2026-11-08, later)", () => {
  // THE CONVICTION (the replication's, Nov 8 2026): the session
  // marker lives in sessionStorage, and a phone webview keeps
  // sessionStorage alive across the app closes a player counts as
  // leaving — so a marker set by one early serve silently ate every
  // later "login" that day. The amendment: a marker INHERITED from
  // before a real absence (>= the pencil window, read at page load
  // off the debrief clock) expires before the shell asks, and the
  // return is served. The inherited marker is seeded straight into
  // sessionStorage below — exactly how a surviving webview session
  // presents it: storage set, memory flag cold.
  const SESSION_KEY = "unbound-prologue-served-session";
  const MIN = 60_000;
  const seedInheritedMarker = () => sessionStore.set(SESSION_KEY, "1");
  // (The boot-absence override is reset by the file's beforeEach.)

  test("the window is the owner's pencil: 30 minutes, one named constant", () => {
    expect(PROLOGUE_SERVE_ABSENCE_MS).toBe(30 * MIN);
  });

  test("the boundary: 29 minutes of absence does not expire the marker; 30 and 31 do", () => {
    expect(prologueServeAbsenceExpired(29 * MIN)).toBe(false);
    expect(prologueServeAbsenceExpired(30 * MIN)).toBe(true);
    expect(prologueServeAbsenceExpired(31 * MIN)).toBe(true);
  });

  test("a return after 31 minutes away is a new login: the inherited marker is cleared and the serve is due", () => {
    setDebriefBootAbsenceForTest(31 * MIN);
    seedInheritedMarker();
    expect(prologueServedThisSession()).toBe(false);
    expect(sessionStore.has(SESSION_KEY)).toBe(false);
    expect(prologueLoginServeDue()).toBe(true);
  });

  test("a return after 5 minutes away is the same sitting: the marker stands", () => {
    setDebriefBootAbsenceForTest(5 * MIN);
    seedInheritedMarker();
    expect(prologueServedThisSession()).toBe(true);
    expect(sessionStore.has(SESSION_KEY)).toBe(true);
    expect(prologueLoginServeDue()).toBe(false);
  });

  test("29 minutes away: still the same sitting, just under the line", () => {
    setDebriefBootAbsenceForTest(29 * MIN);
    seedInheritedMarker();
    expect(prologueServedThisSession()).toBe(true);
    expect(prologueLoginServeDue()).toBe(false);
  });

  test("a serving in THIS page load is never expired — the door's mark survives the shell's question", () => {
    setDebriefBootAbsenceForTest(31 * MIN);
    markPrologueServedThisSession();
    expect(prologueServedThisSession()).toBe(true);
    expect(prologueLoginServeDue()).toBe(false);
  });

  test("no absence on the clock: the marker is judged exactly as before the amendment", () => {
    setDebriefBootAbsenceForTest(0);
    seedInheritedMarker();
    expect(prologueServedThisSession()).toBe(true);
    expect(prologueLoginServeDue()).toBe(false);
  });
});

describe("the package's strings are real catalogue keys (owner 2026-11-06)", () => {
  const KEYS = [
    "prologue.watch",
    "prologue.watchSub",
    "prologue.begin",
    "prologue.playing",
    "intro.skip",
    "settings.prologue",
    "settings.prologueSub",
    "settings.prologueAutoplay",
    "settings.prologueAutoplaySub",
  ];

  test("(e) every key exists in every shipped language — no English-only fallback carries them", () => {
    for (const code of LANG_CODES) {
      const cat = CATALOGUES[code];
      expect(cat).toBeDefined();
      for (const key of KEYS) {
        expect(typeof cat[key]).toBe("string");
        expect(cat[key].length).toBeGreaterThan(0);
      }
    }
  });

  test("(e) the prose lines are genuinely translated, not English copies wearing a catalogue key", () => {
    const en = CATALOGUES[SOURCE_LANG];
    for (const code of LANG_CODES) {
      if (code === SOURCE_LANG) continue;
      const cat = CATALOGUES[code];
      expect(cat["settings.prologueSub"]).not.toBe(en["settings.prologueSub"]);
      expect(cat["settings.prologueAutoplaySub"]).not.toBe(en["settings.prologueAutoplaySub"]);
      expect(cat["prologue.watchSub"]).not.toBe(en["prologue.watchSub"]);
    }
  });
});
