// flow-reds.test.ts — source pins for the first inside-the-game flow sweep
// (2026-10-19, build a539ed6): ten reds, audited one by one. The real ones
// are pinned here so the fixes can't silently regress:
//
//  6.3  the store's exits/controls meet the 44px floor (the SheetHeader
//       close already did; the notice dismisses and every Buy press now do).
//  8.2  the accessibility skip link's hidden box is a true 1×1 — its
//       padding/border live only in the :focus state (the tutorial's own
//       skip/leave controls were already 44px; see tutorial tests).
//  2.7  the globe carries a search bar (nav doctrine: every page gets
//       one) sharing the everything-index's query.
//  2.2  globe chrome at the 44px floor: legend toggle, tier chips,
//       altitude badge + menu, zoom stack, sheet/gate/banner exits.
//  2.8  globe markers take taps on a 44px disc (22px hit radius floor);
//       2026-10-22: the disc also covers the drawn glyph (arena/heart
//       sprites blit at 52–68px) and hit positions ride the canvas.
//  7.4  Settings holds the mute — one switch governs SFX + voice.
//  7.3  the mute is a device setting: it persists across reloads.
//  5.1  the Arena's battle-start buttons meet the 44px floor.
//
// (Assertions use .includes() + toBe per the PlanetSheet.test.ts precedent —
// bun:test's Matchers type in this tree has no toContain.)
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, rel), "utf-8");
const has = (src: string, needle: string) => src.includes(needle);
const count = (src: string, re: RegExp) => (src.match(re) ?? []).length;

describe("flow red 6.3 — the store's exits and spend controls meet the floor", () => {
  const src = read("./StorefrontOverlay.tsx");

  test("the two notice dismiss buttons are h-11 w-11 (were h-8 w-8)", () => {
    expect(has(src, "flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-red-300")).toBe(true);
    expect(has(src, "flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-text-3")).toBe(true);
    expect(has(src, "flex h-8 w-8 shrink-0")).toBe(false);
  });

  test("every Buy press carries the 44px floor", () => {
    expect(has(src, "min-h-[44px] w-full items-center justify-center")).toBe(true);
    expect(count(src, /min-h-\[44px\]/g) >= 6).toBe(true);
  });
});

describe("flow red 8.2 — the skip link's hidden box is a true 1×1", () => {
  const src = read("./shell/AppShell.tsx");

  test("padding/border apply only in the focus state", () => {
    expect(has(src, "focus:px-3")).toBe(true);
    expect(has(src, "focus:border-line")).toBe(true);
    expect(has(src, "sr-only rounded-xl border border-line bg-surf-2 px-3 py-2")).toBe(false);
  });

  test("the intro's own skip carries the floor too", () => {
    const intro = read("./IntroSequence.tsx");
    expect(has(intro, "flex min-h-[44px] items-center rounded-full border border-white/15 bg-white/5 px-5")).toBe(true);
  });
});

describe("flow reds 2.7 + 2.2 — the globe: search bar and 44px chrome", () => {
  const src = read("./WorldGlobe.tsx");

  test("a search input rides the globe and shares the index query", () => {
    expect(has(src, 'type="search"')).toBe(true);
    expect(has(src, "onQueryChange={setIndexQuery}")).toBe(true);
  });

  test("the everything-index takes the controlled query", () => {
    const idx = read("./GlobeIndex.tsx");
    expect(has(idx, "onQueryChange")).toBe(true);
    expect(has(idx, "top-[7rem]")).toBe(true);
  });

  test("zoom stack is h-11 w-11 — no h-10 w-10 left on the globe", () => {
    expect(has(src, "h-10 w-10")).toBe(false);
    expect(count(src, /h-11 w-11/g) >= 6).toBe(true);
  });

  test("legend toggle and altitude badge meet the floor", () => {
    expect(has(src, "min-h-[2.75rem] w-full items-center justify-between")).toBe(true);
    expect(has(src, "flex min-h-[44px] items-center rounded-full border border-white/15 bg-black/55 px-3 font-mono")).toBe(true);
  });

  test("the marker sheet's exit is h-11 w-11 (was h-8 w-8)", () => {
    expect(has(src, "absolute right-3 top-3 flex h-11 w-11")).toBe(true);
    expect(has(src, "absolute right-3 top-3 flex h-8 w-8")).toBe(false);
  });
});

describe("flow red E — no hydration mismatch on a session reload (React #418)", () => {
  // The server has no localStorage, so it renders /play signed out. When
  // PlayPage's initial useState read the persisted token, a returning
  // client's first render was "Waking the Cradle…" instead — a root text
  // mismatch, #418 on every reload with a live session (the crew counted
  // two per run, one per reload). The token is now read in a mount
  // effect; the first render is born signed-out, matching the server.
  test("play.tsx does not read the token during its first render", () => {
    const src = read("../routes/play.tsx");
    expect(has(src, "useState<string | null>(readToken)")).toBe(false);
    expect(has(src, "const persisted = readToken();")).toBe(true);
    expect(has(src, "useState<boolean | null>(false)")).toBe(true);
  });
});

describe("flow red 2.8 — globe markers take taps on a 44px disc", () => {
  const src = read("./WorldGlobe.tsx");

  test("the generic marker hit radius floors at 22px", () => {
    expect(has(src, "Math.max(22, base + 8)")).toBe(true);
    expect(has(src, "Math.max(20, base + 8)")).toBe(false);
  });

  // 2026-10-22 wave: the floor alone left the big glyphs (arena / Chorus
  // heart blit at 52–68px) with dead outer halves — the disc now also
  // covers the drawn sprite, and the live hit positions ride the canvas
  // (StarMap __planets precedent) so driven checks can aim like an eye.
  test("the hit disc covers the drawn glyph, not just the floor", () => {
    expect(has(src, "iconSize / 2 + 4")).toBe(true);
    expect(has(src, "const hitR = Math.max(floorR, iconSize / 2 + 4, isBeachhead ? 32 : 0)")).toBe(true);
  });

  test("marker hit positions are exposed for aimed taps", () => {
    expect(has(src, "__markers")).toBe(true);
  });
});

describe("flow reds 7.4 + 7.3 — the mute lives in Settings and persists", () => {
  test("SettingsSheet renders the Sound section wired to the shell toggle", () => {
    const src = read("./shell/SettingsSheet.tsx");
    expect(has(src, 'data-testid="settings-sound"')).toBe(true);
    expect(has(src, "onToggleMute")).toBe(true);
  });

  test("play.tsx passes the toggle to SettingsSheet and is born from the persisted state", () => {
    const src = read("../routes/play.tsx");
    expect(count(src, /onToggleMute=\{toggleMute\}/g) >= 3).toBe(true);
    expect(has(src, "useState(() => sound.muted)")).toBe(true);
    expect(has(src, "voiceEngine.setMuted(sound.muted)")).toBe(true);
  });

  test("the sound manager persists the mute on the device", () => {
    const src = read("../game/sound.ts");
    expect(has(src, "unbound.muted.v1")).toBe(true);
    expect(has(src, "persistMute(this.muted)")).toBe(true);
    expect(has(src, "muted = readPersistedMute()")).toBe(true);
  });
});

describe("flow red 5.1 — the Arena's start buttons meet the floor", () => {
  const src = read("./ArenaPanel.tsx");

  test("watch / war room / guided buttons are all ≥44px", () => {
    expect(has(src, 'data-testid="arena-watch-scene"')).toBe(true);
    expect(has(src, 'data-testid="arena-war-room"')).toBe(true);
    expect(has(src, 'data-testid="arena-guided-battle"')).toBe(true);
    expect(count(src, /min-h-\[44px\]/g) >= 4).toBe(true);
  });
});

describe("flow red 6.1 — a locked press answers in BOTH channels (Click Law)", () => {
  // The crew's own press died on the CradleSheet (probe artifact), but the
  // audit's landed press on the Forge's locked roll button exposed the
  // real gap: ActionButton's locked refusal was sound-only. These pins
  // hold the visual half in place.
  const src = read("./ui/ActionButton.tsx");

  test("a locked press knocks visually as well as audibly", () => {
    expect(has(src, "btn-knock")).toBe(true);
    expect(has(src, 'data-refused={knocked || undefined}')).toBe(true);
    expect(has(src, 'if (locked && !busy) playAction("error")')).toBe(true);
    expect(has(src, "if (locked && !busy) knock()")).toBe(true);
  });

  test("the knock animation exists in the stylesheet", () => {
    const css = read("../styles/app.css");
    expect(has(css, "@keyframes btnKnock")).toBe(true);
    expect(has(css, ".btn-knock")).toBe(true);
  });

  test("a locked press still never executes (the press gate holds)", () => {
    expect(has(src, "if (!locked) onClick?.()")).toBe(true);
  });
});

describe("flow red 2.2 — the ribbon's resource pills are real tap targets", () => {
  test("ResourcePill carries the tap height (was the 26px capsule)", () => {
    const src = read("./ui/ResourcePill.tsx");
    expect(has(src, "pill h-tap")).toBe(true);
  });
});

describe("button law — the globe sheet's action buttons meet the 44px floor", () => {
  // Noted (not red) by the Oct 22 fix wave, ruled by the owner the same
  // day: the sheet ActionButton rendered 80×39.5px — the site sheet's
  // "Explore" fell 4.5px under the Button Law floor.
  const src = read("./WorldGlobe.tsx");
  test("the sheet ActionButton carries min-h-[44px] with centered content", () => {
    expect(has(src, "flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-[13px] font-bold")).toBe(true);
  });
  test("the Explore action still rides the sheet ActionButton", () => {
    expect(has(src, 'label={t("worldglobe.explore", "Explore")}')).toBe(true);
  });
});

describe("store diagnostic defect 6 — the Cradle sheet's Stores section opens both counters", () => {
  // Store diagnostic (Nov 8 2026): the sheet itemized what a player HOLDS
  // and dead-ended — no door to either shop. Both doors now stand at the
  // head of the Stores section (overlay-queue ff6ca60).
  const sheet = read("./shell/CradleSheet.tsx");
  const play = read("../routes/play.tsx");
  test("both doors stand in the sheet with their testids", () => {
    expect(has(sheet, 'testid="cradle-sheet-open-ledger"')).toBe(true);
    expect(has(sheet, 'testid="cradle-sheet-open-market"')).toBe(true);
  });
  test("play.tsx wires each door to close the sheet and land on its counter in one tap", () => {
    expect(has(play, "onOpenLedger={() => { setCradleOpen(false); setLedgerOpen(true); sound.click(); }}")).toBe(true);
    expect(has(play, "onOpenTradingPost={() => { setCradleOpen(false); switchTab(\"market\"); sound.click(); }}")).toBe(true);
  });
});
