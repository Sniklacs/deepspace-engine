// BattleSideRail.settings.test.tsx — THE SETTINGS TAB ON THE BATTLE
// BOARD (owner, Nov 8 2026 ~22:55 EST: "Can I get settings on the board
// so I can readjust sizes of shit like we talked about — I talked about
// a settings icon").
//
// The Settings door stood on the shell ribbon and the ground rail, but
// the battle board had no road to the dials. The tab itself is
// host-gated (settings-door.ts): it renders only while play.tsx's host
// stands. Server markup always reads the door's server snapshot (no
// host), so the tab's standing + the tap → sheet over a live battle
// are proven ON GLASS by flow-check/battle-settings-door-check.mjs,
// and the request seam by game/settings-door.test.ts. What markup CAN
// pin, it pins here:
//   · the gate's closed side: no host in the snapshot → no tab (the
//     Button Law: a door that cannot be answered is never shown);
//   · the dials' reach onto the board: every rail tab's box is priced
//     by the device record's HUD scale and its words by the HUD text
//     size — the settings tab rides this same RailTab path.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BattleSideRail } from "./BattleSideRail";
import {
  DEVICE_KEY,
  deviceSnapshot,
  resetDeviceCache,
  setDeviceHudScale,
} from "../../game/i18n/device";

/** The device record lives in window.localStorage — the test env has
 *  no window, so install the minimal shim the store's own guards read
 *  (hasWindow checks window + window.localStorage; urlLang reads
 *  window.location.search; applyToDocument stands down without a
 *  document). Restored/cleaned by withDials around every dial move. */
function installWindowShim() {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    },
    location: { search: "" },
  };
  resetDeviceCache();
}
function dropWindowShim() {
  delete (globalThis as { window?: unknown }).window;
  resetDeviceCache();
}
/** (railAtDials stood here in the first draft; server markup cannot
 *  show live pricing — see the NOTE in the suite below.) */

const rail = () =>
  renderToStaticMarkup(createElement(BattleSideRail, { battleId: "b1", commsUnread: 0 }));

/** The markup segment of one rail tab, from a bit before its testid. */
const tabSegment = (html: string, testid: string) => {
  const start = html.indexOf(`data-testid="${testid}"`);
  expect(start >= 0).toBe(true);
  return html.slice(Math.max(0, start - 200), start + 600);
};

describe("the settings door's gate and the dials on the battle rail", () => {
  test("no host in the snapshot: the settings tab is not rendered", () => {
    const html = rail();
    expect(html.includes('data-testid="battle-side-rail"')).toBe(true);
    expect(html.includes('data-testid="rail-tab-settings"')).toBe(false);
  });

  test("at the default dials the tabs stand at the design size", () => {
    const seg = tabSegment(rail(), "rail-tab-comms");
    expect(seg.includes("width:48px")).toBe(true);
    expect(seg.includes("min-height:52px")).toBe(true);
    expect(seg.includes("font-size:15px")).toBe(true);
  });

  // NOTE (honest scope): server markup reads the device store's SERVER
  // snapshot (the design defaults) — live dial pricing on the tabs is
  // priced in the browser off deviceSnapshot() and is proven on glass
  // by the drive (computed tab width 48 -> 72 at HUD scale 1.5, floor
  // 44 at 0.5). What markup pins is that the pricing HOOK stands in the
  // tab (the inline style the dial drives) — the default-dial test
  // above — and the store half below: the record resolves the dials
  // the sheet writes.

  test("the seeded record is the one the store resolves (shim sanity)", () => {
    installWindowShim();
    try {
      setDeviceHudScale(1.5);
      expect(deviceSnapshot().hudScale).toBe(1.5);
      const raw = (globalThis as { window: { localStorage: { getItem(k: string): string | null } } }).window.localStorage.getItem(DEVICE_KEY);
      expect((JSON.parse(raw || "{}") as { hudScale?: number }).hudScale).toBe(1.5);
    } finally {
      dropWindowShim();
    }
  });
});
