// settings-beat.test.ts — the pins for the owner's Nov 8 2026 ruling:
// "make sure that people know what the settings area is — that they
// know that they can go and change things." The beat that tells a
// player his dials exist must serve ONCE, yield to everything, and
// never become a nag: these pins hold the store-side laws (the drive
// proves them standing up in the shell).
import { beforeEach, describe, expect, test } from "bun:test";
import {
  enterPlace,
  openSettingsBeat,
  settleSettingsBeat,
  settingsBeatSeen,
  tutorialSnapshot,
  walkExit,
} from "./ui-store";
import { placeWalked } from "./framework";
import {
  registerSettingsDoorHost,
  requestSettingsOpen,
  settingsDoorHostSnapshot,
  settingsOpenRequestsSnapshot,
} from "../settings-door";
import { CATALOGUES } from "../i18n/catalogues";
import { LANG_CODES } from "../i18n/languages";

const BEAT_KEY = "unbound-settings-beat-seen";

const store = new Map<string, string>();
const fakeWindow: { localStorage: unknown; location: { search: string } } = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  },
  location: { search: "" },
};
(globalThis as { window?: unknown }).window = fakeWindow;

beforeEach(() => {
  store.clear();
  settleSettingsBeat();
  store.clear(); // settle wrote the record; a fresh device starts unseen
});

describe("the settings beat (owner 2026-11-08)", () => {
  test("(a) it opens, and either exit settles it — seen for good", () => {
    expect(settingsBeatSeen()).toBe(false);
    openSettingsBeat();
    expect(tutorialSnapshot().settingsBeatOpen).toBe(true);
    expect(settingsBeatSeen()).toBe(false); // standing is not settling
    settleSettingsBeat();
    expect(tutorialSnapshot().settingsBeatOpen).toBe(false);
    expect(settingsBeatSeen()).toBe(true);
    expect(store.get(BEAT_KEY)).toBe("1");
    // settling twice is harmless
    settleSettingsBeat();
    expect(settingsBeatSeen()).toBe(true);
  });

  test("(b) while it stands, a first-visit walkthrough waits — unconsumed", () => {
    // The full suite shares this store across files, and the
    // walkthrough suite walks cradle/world/lab itself — so the pin
    // rides the first place the shared progress has NOT walked yet.
    // The veto lives in gateCtx, which is place-blind: any place
    // proves it, and a pre-walked one would prove nothing.
    if (tutorialSnapshot().walk) walkExit();
    const walked = tutorialSnapshot().progress.places;
    const place = (["exploration", "forge", "armory", "heroes", "loadout", "alliance", "beachhead", "battles", "storefront", "world", "lab", "cradle"] as const)
      .find((p) => !walked.includes(p));
    expect(place).toBeTruthy();
    if (!place) return;
    openSettingsBeat();
    enterPlace(place, { blocked: false });
    expect(tutorialSnapshot().walk).toBeNull(); // vetoed, and
    expect(placeWalked(tutorialSnapshot().progress, place)).toBe(false); // unconsumed
    settleSettingsBeat();
    enterPlace(place, { blocked: false });
    expect(tutorialSnapshot().walk?.placeId).toBe(place); // now it stands
    walkExit();
  });

  test("(c) a device that cannot remember reads as seen — never a nag", () => {
    const real = fakeWindow.localStorage;
    fakeWindow.localStorage = {
      getItem: () => {
        throw new Error("storage unavailable");
      },
      setItem: () => {
        throw new Error("storage unavailable");
      },
    };
    try {
      expect(settingsBeatSeen()).toBe(true);
      settleSettingsBeat(); // must not throw
    } finally {
      fakeWindow.localStorage = real;
    }
  });

  test("(d) the card's door: with no host the ask is honestly refused, and the beat still settles", () => {
    expect(settingsDoorHostSnapshot()).toBe(false);
    openSettingsBeat();
    settleSettingsBeat();
    expect(requestSettingsOpen()).toBe(false);
    expect(settingsBeatSeen()).toBe(true);
  });

  test("(d) with a host standing, the ask lands — the counter the host watches rises", () => {
    const release = registerSettingsDoorHost();
    try {
      const before = settingsOpenRequestsSnapshot();
      expect(requestSettingsOpen()).toBe(true);
      expect(settingsOpenRequestsSnapshot()).toBe(before + 1);
    } finally {
      release();
    }
    expect(settingsDoorHostSnapshot()).toBe(false);
  });
});

describe("the beat's words (i18n x5)", () => {
  const KEYS = [
    "settings.deviceSub",
    "settings.beat.title",
    "settings.beat.body",
    "settings.beat.open",
    "settings.beat.later",
    "settings.beat.close",
    "settings.beat.speaker",
    "settings.openSub",
    "settings.open",
  ];
  test("every catalogue carries every key, non-empty", () => {
    for (const lang of LANG_CODES) {
      const cat = CATALOGUES[lang] as Record<string, string>;
      for (const key of KEYS) {
        expect(typeof cat[key]).toBe("string");
        expect(cat[key].length).toBeGreaterThan(0);
      }
    }
  });
  test("the Cradle sheet's row no longer sells only language and graphics", () => {
    for (const lang of LANG_CODES) {
      const cat = CATALOGUES[lang] as Record<string, string>;
      expect(cat["settings.openSub"]).not.toBe("Language, text size and graphics quality");
    }
  });
});
