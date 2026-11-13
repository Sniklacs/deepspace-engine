// BattleHud — the on-field command layer (owner 2026-10-06, reworked
// 2026-10-11).
//
// Hans: the battle view stays CLEAN — just the battle. Every control the
// commander touches lives in EVE windows they place where they want:
//   • the SQUADS window — the vertical squad list with live casualties,
//     selection banner, stance toggles, siege aim, order receipts.
//   • the CONTROLS window — command, speed, turrets, siege panic, camera,
//     vectors, gunner cam.
// This HUD keeps only what is INFORMATION, never controls:
//   • comms bubbles (transient field reports — auto-close in ~1 s,
//     tap-transparent; owner Nov 8 2026)
//   • the radar widget (the whole field at a glance)
//   • a slim information strip — force strength + the AUTO/MANUAL mode
//     pill, plus the fullscreen toggle in the embedded battle view.
// ONE HOME PER CONTROL (owner 2026-10-25): the Squads / Controls /
// Enemy Forces windows open from the SIDE RAIL tabs and nowhere else —
// the launcher buttons that used to duplicate the rail at the field's
// bottom-right corner are gone.

import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
  setMoveArmedFor,
  setSelectedSquad,
  setRadarBig as setRadarBigStore,
  queueRadarMove,
} from "../../game/war/battle-scene-ui-store";
import {
  subscribeWindows,
  windowSnapshot,
  windowServerSnapshot,
  minimizeBattleWindows,
} from "../../game/windows/window-store";
import { battleSfx } from "../../game/war/battle-sfx";
import { useDeviceSettings } from "../i18n/I18n";
import { commsView, type CommsBubble } from "../../game/war/battle-comms";
import { BUBBLE_MAX_STANDING_TUTORIAL } from "../../game/war/bubble-lifetime";
import { TUTORIAL_DWELL_MS } from "../../game/tutorial/framework";
import { CommsBubbles } from "./CommsBubbles";
import { BattleSideRail } from "./BattleSideRail";
import { BattleRadar } from "./BattleRadar";
import {
  cockpitThemeById,
  cockpitAccentStyle,
} from "../../game/war/cockpit-theme";

const LAUNCHER =
  "pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-2 text-[11px] font-semibold text-zinc-200 backdrop-blur-md transition active:scale-[0.97]";

export function BattleHud({
  comms,
  onDismissComms,
  variant,
  onRequestFullscreen,
  battleId,
  guided,
}: {
  comms: CommsBubble[];
  onDismissComms: (id: number) => void;
  /** embedded: rides the canvas wrap; fullscreen: rides the viewport */
  variant: "embedded" | "fullscreen";
  /** embedded only: jump this battle to the fullscreen scene */
  onRequestFullscreen?: () => void;
  /** Windows opened from here are pinned to this battle (owner 2026-10-14). */
  battleId?: string;
  /** THE GUIDED SCENE (the school's drill): the comms bubbles carry
   *  teaching lines here, so they dwell by the tutorial's clock
   *  (TUTORIAL_DWELL_MS, owner Nov 13 2026) instead of the live-fire
   *  second. Absent/false = a real battle, auto-close law untouched. */
  guided?: boolean;
}) {
  // Scene store for nothing here directly — the windows own the controls.
  // (Kept subscribed so the launcher strip re-renders with battle state.)
  useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);
  const fs = variant === "fullscreen";
  // Below the slim header overlay in fullscreen; top of the wrap embedded.
  const commsStyle = fs
    ? { top: "calc(env(safe-area-inset-top) + 6.75rem)" }
    : undefined;

  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  // THE DISPLAY DIALS ON THE BOARD (owner, Nov 8 2026): the HUD's own
  // standing pieces answer to the same dials as the ground's — HUD
  // scale re-prices the radar and the strip's padding, HUD text size
  // their words — read live off the device record, so a change made in
  // the sheet (which now opens over this very board) lands here in the
  // same session, the moment the slider moves.
  const device = useDeviceSettings();
  const pillFont = { fontSize: Math.round(11 * device.hudText) };
  const pillPad = {
    paddingLeft: Math.round(12 * device.hudScale),
    paddingRight: Math.round(12 * device.hudScale),
    paddingTop: Math.round(8 * device.hudScale),
    paddingBottom: Math.round(8 * device.hudScale),
  };
  // The cockpit's bottom deck is GONE (owner Nov 2 2026 — the bottom bar
  // duplicated the side rail): nothing owns the bottom edge anymore, so
  // the strip and radar sit at the plain offsets the folded cockpit
  // used to leave.
  const stripBottom = fs ? "calc(env(safe-area-inset-bottom) + 4.25rem)" : "0.5rem";
  // The expanded-radar state lives in the scene UI store (Window Law) —
  // the ⤢ button, the move-arm auto-open below, and the VOICE HELM
  // ("expand radar") all drive the same window (owner 2026-10-22).
  const radarBig = ui.radarBig;
  const setRadarBig = setRadarBigStore;
  const moveArmed = ui.moveArmedFor !== null;
  const armedSquad = ui.squads.find((s) => s.id === ui.moveArmedFor) ?? null;
  // Hans 2026-10-13: the radar commands with a squad SELECTED, not only
  // with a move pre-armed in the panel — selected is enough: the tap IS
  // the order. (Armed still wins when both are set.)
  const selectedSquad = ui.squads.find((s) => s.id === ui.selectedSquadId) ?? null;
  const commandSquad = armedSquad ?? selectedSquad;

  // Hans 2026-10-12: the radar is the movement instrument — when a squad's
  // MOVE is armed, the radar OPENS LARGE on its own so the destination tap
  // is a fat-finger target, not a 148px guess.
  // Hans 2026-10-13: arming a move (or the siege aim) also parks the battle
  // windows in the tray — the arming tap happens INSIDE a window that
  // otherwise covers the whole field, and the follow-up tap (map or radar)
  // could never land. The windows wait in the tray; the receipt lands on
  // the field.
  const prevArmedRef = useRef<string | null>(null);
  useEffect(() => {
    if (ui.moveArmedFor && !prevArmedRef.current) {
      minimizeBattleWindows();
      setRadarBig(true);
    }
    prevArmedRef.current = ui.moveArmedFor;
  }, [ui.moveArmedFor]);
  const prevSiegeRef = useRef(false);
  useEffect(() => {
    if (ui.siegeAimArmed && !prevSiegeRef.current) minimizeBattleWindows();
    prevSiegeRef.current = ui.siegeAimArmed;
  }, [ui.siegeAimArmed]);

  // Small radar tap while armed: enlarge — precision lives in the overlay.
  const onRadarTap = () => {
    battleSfx.uiClick();
    setRadarBig(true);
  };

  // Overlay tap: the destination. Queue it through the store — the scene
  // routes it through the order judge, and the receipt (order ping + log +
  // the judge's toast on a refusal) lands on the field as the panel closes.
  // Works for an armed squad AND for a merely-selected one (owner
  // 2026-10-13: "when I open up the radar I can't move troops there" —
  // opening the radar with a squad selected must be enough to command).
  const onOverlayRadarTap = (x: number, y: number) => {
    if (!commandSquad) return;
    battleSfx.uiClick();
    queueRadarMove(commandSquad.id, x, y);
    setRadarBig(false);
  };

  // Overlay blip tap with nothing selected/armed: select that squad, stay
  // open — the next tap is its destination.
  const onOverlaySquadTap = (squadId: string) => {
    battleSfx.uiClick();
    setSelectedSquad(squadId);
  };

  const bigRadarSize =
    typeof window !== "undefined"
      ? Math.max(250, Math.min(430, Math.floor(Math.min(window.innerWidth * 0.84, window.innerHeight * 0.56))))
      : 320;

  return (
    <>
      {/* comms — auto-closing bubbles (Nov 8 2026 law: ~1 s, no stack,
          tap-transparent). The stack's home is the side rail's column
          now (owner 2026-10-24): docked against the right edge, under
          the rail tab that opens the channel answering them. */}
      <CommsBubbles
        comms={comms}
        onDismiss={onDismissComms}
        className={fs ? "" : "top-2"}
        style={commsStyle}
        ttlMs={guided ? TUTORIAL_DWELL_MS : undefined}
        maxStanding={guided ? BUBBLE_MAX_STANDING_TUTORIAL : undefined}
      />

      {/* THE SIDE RAIL (owner 2026-10-24): comms + the three battle
          windows park as tabs down the right edge — tap to slide open,
          minimize back to the tab. The launcher strip below remains as
          the second face of the same doors (redundancy law). */}
      <BattleSideRail battleId={battleId} commsUnread={commsView(comms).unread} />

      {/* radar — bottom-left, above the Legend chip. The whole field in one
          glance: friend/foe dots, turret diamonds, event pings, scale bar.
          (owner 2026-10-11). Hans 2026-10-12: the radar is a command surface —
          when a squad's MOVE is armed, tap it for the destination; the ⤢
          button opens it large. */}
      <div
        className="absolute left-2 z-30"
        style={{
          bottom: `calc(${stripBottom} + 3rem)`,
          ...cockpitAccentStyle(cockpitThemeById(ui.cockpitThemeId)),
        }}
        data-testid="battle-hud-radar"
      >
        <div className={`relative ${moveArmed ? "pointer-events-auto" : "pointer-events-none"}`}>
          <BattleRadar
            interactive={moveArmed}
            onTapWorld={onRadarTap}
            selectedSquadId={ui.selectedSquadId}
            size={Math.round(148 * device.hudScale)}
          />
          {moveArmed && armedSquad && (
            <p className="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded border border-[var(--cmd-accent)] bg-[#0b0f16] px-1.5 py-0.5 text-[8px] font-bold text-[var(--cmd-accent)]">
              📍 {armedSquad.name}: tap radar to aim
            </p>
          )}
          <button
            type="button"
            onClick={() => { battleSfx.uiClick(); setRadarBig(true); }}
            data-testid="hud-radar-expand"
            aria-pressed={radarBig}
            aria-label="Enlarge the radar"
            className="pointer-events-auto absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(255,255,255,0.2)] bg-[#0b0f16] text-[10px] text-[#eef1f6] active:scale-95"
          >
            ⤢
          </button>
          {moveArmed && (
            <button
              type="button"
              onClick={() => { battleSfx.uiClick(); setMoveArmedFor(null); }}
              data-testid="hud-radar-cancel-move"
              aria-label="Cancel the armed move"
              className="pointer-events-auto absolute -bottom-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(255,255,255,0.2)] bg-[#0b0f16] text-[10px] text-[#eef1f6] active:scale-95"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* EXPANDED RADAR (Hans 2026-10-12): the radar opens LARGE — an
          EVE-style panel over the field. A tap on the big field IS the
          destination for the commanding squad (MOVE armed, or simply
          selected — owner 2026-10-13): it queues through the order judge
          and the receipt lands on the field as this panel closes. With
          nothing selected, tapping one of your squads' blips selects it.
          Works the same in POV and Map — the radar is the movement
          instrument when the view itself can't be tapped for ground
          positions. This overlay is the seed of the wide-picture
          battlefield screen: it commands through the same world-coord /
          squad-id model a full-screen panning view will use. */}
      {radarBig && (
        <div
          className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
          data-testid="battle-radar-overlay"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setRadarBig(false);
          }}
        >
          <div
            className="rounded-xl border border-[rgba(255,255,255,0.18)] bg-[#0b0f16] p-3 shadow-2xl"
            style={cockpitAccentStyle(cockpitThemeById(ui.cockpitThemeId))}
            role="dialog"
            aria-modal="true"
            aria-label="Expanded battle radar"
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#eef1f6]">
                📡 Radar
                {commandSquad ? (
                  <span className="ml-2 normal-case tracking-normal text-[var(--cmd-accent)]">
                    {commandSquad.name} — tap the destination
                  </span>
                ) : (
                  <span className="ml-2 normal-case tracking-normal text-zinc-400">
                    tap one of your squads to select it
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => { battleSfx.uiClick(); setRadarBig(false); }}
                data-testid="hud-radar-close"
                aria-label="Close the expanded radar"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[rgba(255,255,255,0.2)] bg-black/40 text-[10px] text-[#eef1f6] active:scale-95"
              >
                ✕
              </button>
            </div>
            <BattleRadar
              interactive={commandSquad !== null}
              onTapWorld={onOverlayRadarTap}
              onTapSquad={commandSquad ? undefined : onOverlaySquadTap}
              selectedSquadId={ui.selectedSquadId ?? ui.moveArmedFor}
              size={bigRadarSize}
              pannable
            />
            {moveArmed && (
              <button
                type="button"
                onClick={() => { battleSfx.uiClick(); setMoveArmedFor(null); setRadarBig(false); }}
                data-testid="hud-radar-overlay-cancel-move"
                className="mt-2 w-full rounded border border-[rgba(255,255,255,0.16)] bg-black/40 px-2 py-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-300 active:scale-[0.98]"
              >
                Cancel move
              </button>
            )}
          </div>
        </div>
      )}

      {/* information strip — read-only pills (strength, mode) plus the
          embedded variant's fullscreen jump. The battle WINDOWS have
          exactly one launcher home: the side rail (owner 2026-10-25). */}
      <div
        className="pointer-events-none absolute right-2 z-30 flex flex-col items-end gap-1.5"
        style={{ bottom: stripBottom }}
        data-testid="battle-hud-launchers"
      >
        {/* WIDE PICTURE strength read (owner 2026-10-24, battle crew):
            both sides' living / committed strength, readable at ANY
            zoom — zoomed all the way out, unit dots and type labels stop
            carrying the fight, and the commander still has to know who
            is winning. The enemy side stays UNSCOUTED until the scout
            reveals them (the intel gate). Read-only, like the mode pill
            below; labels follow this file's hardcoded-HUD convention. */}
        <p
          data-testid="hud-force-strength"
          aria-live="off"
          style={{ ...pillFont, ...pillPad }}
          className="pointer-events-none rounded-full border border-white/15 bg-black/55 px-3 py-2 text-[11px] font-bold tabular-nums text-zinc-100 backdrop-blur-md"
        >
          <span className="text-teal-300">US {ui.forceStrength.attacker.alive}/{ui.forceStrength.attacker.total}</span>
          <span aria-hidden="true" className="mx-1.5 text-zinc-500">·</span>
          {ui.forceStrength.defender
            ? <span className="text-red-300">THEM {ui.forceStrength.defender.alive}/{ui.forceStrength.defender.total}</span>
            : <span className="text-zinc-400">THEM — UNSCOUTED</span>}
        </p>
        {/* MODE, ALWAYS VISIBLE (owner 2026-10-14: "if I'm under AUTO it
            should tell me"). The Manual/Auto toggle lived only inside the
            Controls window — a battle could run under AUTO with nothing
            on the field saying so. This pill never hides: it renders
            above the launchers whether the windows are open or not, in
            both variants, and names not just the mode but what it means
            for the next order. Read-only — the toggle itself stays in
            Controls, per the HUD's information-only rule. */}
        <p
          data-testid="hud-mode-pill"
          data-mode={ui.manual ? "manual" : "auto"}
          data-escort={ui.escort?.name ?? ""}
          aria-live="polite"
          style={{ ...pillFont, ...pillPad }}
          className={`rounded-full border px-3 py-2 text-[11px] font-bold backdrop-blur-md ${
            ui.manual
              ? "border-red-300/50 bg-red-950/70 text-red-200"
              : "border-lime-300/40 bg-lime-950/60 text-lime-200"
          }`}
        >
          {ui.manual
            ? "🎛 MANUAL — you have the helm"
            : ui.escort
              ? `🤖 AUTO — ${ui.escort.name} has the helm`
              : "🤖 AUTO — the plan is driving"}
        </p>
        {/* The Squads / Controls / Enemy Forces launchers that used to
            stack here are REMOVED (owner 2026-10-25): they duplicated
            the side rail tab for tab. The rail carries the same gates —
            Enemy Forces still refuses with a "…" until the scout returns
            (BattleSideRail) — so no function is lost, only the second
            home. */}
        {!fs && onRequestFullscreen && (
          <button
            type="button"
            onClick={() => { battleSfx.uiClick(); onRequestFullscreen(); }}
            data-testid="hud-fullscreen-toggle"
            aria-label="Watch this battle fullscreen"
            style={{ ...pillFont, ...pillPad }}
            className={LAUNCHER}
          >
            ⤢ Fullscreen
          </button>
        )}
      </div>
    </>
  );
}
