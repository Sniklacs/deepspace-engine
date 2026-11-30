// ============================================================================
// BEACHHEAD PAGE — the wide war on its own full-screen stage
// (design/beachhead-layout-2026-10-15.md §6, Slice 1).
//
// One module, one page (owner doctrine): the beachhead used to live as a
// 440px card buried in the Battles tab, and the WorldGlobe's beachhead
// marker was a dead end. Slice 1 gives it a place of its own — a
// full-screen stage on the CircuitPage pattern (100dvh, its own slim
// chrome, ◀ Return to the Cradle) — hosting the existing BeachheadView
// wide view at stage size. No mechanics change here: same camera, same
// garrison/assault/relieve orders, same model. The field, presence, and
// shared-state work are later slices of the same layout.
//
// EXIT LAW: the header's Return is a visible ≥44px exit back to the
// Cradle, always on screen; the view's own panel ✕ rides along inside.
// NO DEATH-DODGE (owner, Nov 6 2026): while the hero stands on the
// beachhead's GROUND (the overlay the view raises), this Return does
// not close the page — it asks the ground for the way home and the
// ground answers (the door's beacon lights). The wide view itself is
// a commander's map, not a ground the hero stands on, so away from
// the ground overlay the Return closes as it always did.
// ============================================================================
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import { assignedEscortId, escortCandidates } from "../game/escort";
import { requestDoorGuide } from "../game/ground-mode";
import BeachheadView from "./BeachheadView";
import LearnDoorButton from "./tutorial/LearnDoorButton";
import { useT } from "./i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

export default function BeachheadPage({
  state,
  now,
  token,
  onAction,
  onClose,
}: {
  state: GameState;
  now: number;
  token?: string;
  onAction?: Act;
  /** ◀ Return — play.tsx switches back to the Cradle tab (and restores
   *  focus to the Beachhead nav button, the CircuitPage pattern). */
  onClose: () => void;
}) {
  const t = useT();
  // THE COMMANDER (sixth escort field, owner Oct 23 2026): the hero
  // posted to the Beachhead, read from the one registry — named in
  // the stage chrome when posted, the vacant post named when not,
  // so a player standing on the front sees who commands the landing.
  const keeperId = assignedEscortId(state, "beachhead");
  const beachheadKeeper = keeperId
    ? (escortCandidates(state).find((c) => c.id === keeperId) ?? null)
    : null;
  return (
    <div
      className="flex h-screen flex-col bg-surf-0 text-gray-200"
      style={{ height: "100dvh" }}
      data-testid="beachhead-page"
    >
      {/* slim stage chrome — 56px, surf-1, always on screen (Exit Law) */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button
          type="button"
          onClick={() => {
            // While a ground stands under this stage, the tap
            // answers with the way home (see the header note);
            // otherwise the stage door closes as it always did.
            if (!requestDoorGuide()) onClose();
          }}
          aria-label={t("beachhead.returnToCradle", "Return to the Cradle")}
          title={t("beachhead.returnToCradle", "Return to the Cradle")}
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-lg px-2 text-text-2 hover:bg-white/10"
        >
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">
            {t("beachhead.returnToCradleShort", "Return to Cradle")}
          </span>
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">
            {t("beachhead.pageTitle", "THE BEACHHEAD")}
          </h1>
          <p className="truncate text-sm leading-tight text-text-3">
            {t("beachhead.pageSub", "The wide war — the whole front, on its own stage")}
          </p>
        </div>
        {/* the commander chip — the Beachhead's keeper line, riding
            the chrome beside the title (the stage below stays pure
            field, Window Law) */}
        <div className="ms-auto flex-none" data-testid="beachhead-keeper">
          {beachheadKeeper ? (
            <span className="block max-w-[38vw] truncate rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-xs font-medium text-amber-200">
              {t("beachhead.keeperChip", "⚔ {name} commands the landing", { name: beachheadKeeper.name })}
            </span>
          ) : (
            <span
              className="block max-w-[38vw] truncate rounded-full border border-white/10 px-2.5 py-1 text-xs text-text-3"
              data-testid="beachhead-keeper-vacant"
            >
              {t("beachhead.keeperVacant", "No hero posted to the Beachhead")}
            </span>
          )}
        </div>
        {/* THE LEARN DOOR (owner 2026-10-17): full-screen scenes carry
            their own chrome, so the door rides here too — one tap to the
            same Learn home the shell's ribbon opens. */}
        <div className="flex-none">
          <LearnDoorButton />
        </div>
      </header>

      {/* the stage: THE WINDOW LAW (owner, Oct 20 2026) — the field
          fills the whole stage, edge to edge, and information floats
          over it in windows. No scroll column, no max-width squeeze:
          the scene never shrinks to make room for text. */}
      <div className="relative flex min-h-0 w-full flex-1 flex-col">
        <BeachheadView state={state} now={now} token={token} onAction={onAction} variant="page" />
      </div>
    </div>
  );
}
