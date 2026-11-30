// AdjutantAppointment — the appointment card and the FLOAT YIELD
// (owner law, Nov 2 2026: floats never cover controls). The card's
// words and its offer gate are untouched by the yield; these pins
// hold the PLACEMENT contract:
//   · in the shell (no control surface registered) the card stands
//     full-size at its anchor, exactly as before;
//   · while a control-owning surface is registered (the wide view /
//     ground view / battle scene) the card folds to its badge chip —
//     the full card, and above all its BUTTONS, are not in the tree,
//     so nothing of it can sit on the stick's home, the bunker card's
//     action row, or the Defenses stack;
//   · when the surface leaves, the card stands again;
//   · not due is still not due — no card, no chip.
//
// The tutorial UI store is mocked with the Cradle already walked:
// the REAL store's place record is permanent by design ("never teach
// twice"), so driving it here would poison walkthroughs.test.ts's
// own whole-life pin in the shared suite process. The stub below is
// a COMPLETE pass-through of the real module with only the hook's
// reported progress changed — the gate's A/B proves no other file
// feels it.
// Style follows the house guard-clean pattern: renderToString +
// includes()/toBe only.
import { describe, expect, test } from "bun:test";
import * as bunTest from "bun:test";

// Bun's runtime has mock.module (this suite proves it); the bundled
// bun:test TYPES lag behind it and declare no `mock` export — and
// the typecheck guard counts an undeclared named import as a new
// error. Reach it through this narrow typed view instead.
const mockModule = (
  bunTest as unknown as {
    mock: { module: (path: string, factory: () => Record<string, unknown>) => void };
  }
).mock.module;
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { newGame } from "../../game/engine";
import { grantAdjutantPosting } from "../../game/hero-earn";
import { freshProgress, markPlaceWalked } from "../../game/tutorial/framework";
import {
  registerControlSurface,
  resetControlSurfaces,
} from "../../game/windows/float-yield";
import type { GameState } from "../../game/types";

// The mock must be COMPLETE: bun's mock.module binds process-wide,
// so every other export passes through to the real module untouched —
// only the hook's answer differs, and only in what it reports (a
// walked Cradle, no walk/run standing). The suite A/B gate proves no
// other file feels even that.
const realUiStore = await import("../../game/tutorial/ui-store");
mockModule("../../game/tutorial/ui-store", () => ({
  ...realUiStore,
  useTutorial: () => ({
    ...realUiStore.tutorialSnapshot(),
    progress: markPlaceWalked(freshProgress(), "cradle"),
    walk: null,
    run: null,
  }),
}));

// Imported AFTER the mock is registered — the component must bind
// the stub above, never the real store.
const { default: AdjutantAppointment } = await import("./AdjutantAppointment");

const NOW = 1_700_000_000_000;
const noop = () => {};

/** A state where the appointment is genuinely DUE: Vaskar posted,
 *  no Helm assignment, no deferral (the walked-Cradle gate is the
 *  mocked store's part). */
function dueState(): GameState {
  const state = newGame("Float Yield Cradle", "draconians", NOW);
  grantAdjutantPosting(state, NOW);
  return state;
}

function render(state: GameState): string {
  return renderToString(
    createElement(AdjutantAppointment, { state, onAssign: noop, onDefer: noop }),
  );
}

describe("the appointment card's yield", () => {
  test("not due: neither card nor chip", () => {
    resetControlSurfaces();
    const fresh = newGame("Float Yield Cradle", "draconians", NOW);
    const html = render(fresh);
    expect(html.includes("adjutant-appointment-float")).toBe(false);
    expect(html.includes("adjutant-appointment-chip")).toBe(false);
  });

  test("due in the shell: the full card stands, buttons and all", () => {
    resetControlSurfaces();
    const html = render(dueState());
    expect(html.includes('data-testid="adjutant-appointment-float"')).toBe(true);
    expect(html.includes('data-testid="adjutant-appointment"')).toBe(true);
    expect(html.includes('data-testid="adjutant-appoint"')).toBe(true);
    expect(html.includes('data-testid="adjutant-appoint-later"')).toBe(true);
    expect(html.includes("adjutant-appointment-chip")).toBe(false);
  });

  test("due over a control surface: the chip stands, the card is GONE", () => {
    resetControlSurfaces();
    const release = registerControlSurface("ground");
    const html = render(dueState());
    release();
    expect(html.includes('data-testid="adjutant-appointment-chip"')).toBe(true);
    // The card and its buttons are not merely moved — they are not
    // in the tree, so no part of them can cover a control.
    expect(html.includes("adjutant-appointment-float")).toBe(false);
    expect(html.includes('data-testid="adjutant-appoint"')).toBe(false);
    expect(html.includes('data-testid="adjutant-appoint-later"')).toBe(false);
    // The badge itself can never eat a tap.
    expect(html.includes("pointer-events-none")).toBe(true);
  });

  test("the card returns when the surface leaves", () => {
    resetControlSurfaces();
    const release = registerControlSurface("beachhead-page");
    const yielded = render(dueState());
    release();
    const back = render(dueState());
    expect(yielded.includes("adjutant-appointment-chip")).toBe(true);
    expect(back.includes('data-testid="adjutant-appointment-float"')).toBe(true);
    expect(back.includes("adjutant-appointment-chip")).toBe(false);
  });
});
