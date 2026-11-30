// CockpitFrame — the command-ship cockpit (owner 2026-10-12).
//
// Hans's battle-view redesign: the battle is watched FIRST-PERSON from
// the hovering command ship. This frame is the ship's CANOPY: a brow and
// hull pillars around the viewport, lit in the player's cockpit theme
// color (--cmd-accent), with the brow readout naming the view (Scene
// Headers law: the header stays).
//
// THE BOTTOM BAR IS GONE (owner ruling, Nov 2 2026): the instrument deck
// that rode the bottom edge — adjutant station, officers strip, POV/Map
// + pace instruments, readouts, fold button — duplicated the side rail,
// and the owner struck it: "the buttons on the bottom are just
// redundant." Parity was inventoried before removal (Exit Law — nothing
// stranded):
//   • adjutant appointment → the SQUADS window (rail 🪖 tab), top
//     section — it was the deck's only unique function;
//   • POV/Map toggle → the BATTLE CONTROLS window (rail ⚙ tab), Camera
//     section — kept as navigation per the camera rulings;
//   • battle pace → already in the Controls window (Battle speed);
//   • clock / kills / zoom-% readouts → information already carried by
//     the header BattleClock and the HUD strength/mode pills (and the
//     zoom % was an altitude widget — struck by the fingers-only
//     ruling besides);
//   • officers strip → presence display; the same crew/squad strength
//     reads live in the Squads window and the HUD pills;
//   • the fold button folded the deck itself — it went with the deck.
// What remains is pure frame: canopy art + the brow label, pointer-
// transparent everywhere. The bottom edge of the battle is clean field.

import { useSyncExternalStore } from "react";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
} from "../../game/war/battle-scene-ui-store";
import {
  cockpitThemeById,
  cockpitAccentStyle,
} from "../../game/war/cockpit-theme";
import { CMD_THEME } from "./command-console";

export function CockpitFrame({
  variant,
  commanderName,
}: {
  /** embedded: rides the canvas wrap; fullscreen: rides the viewport */
  variant: "embedded" | "fullscreen";
  /** force name for the no-heroes fallback (the commander stands alone) */
  commanderName: string;
}) {
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  const theme = cockpitThemeById(ui.cockpitThemeId);
  // Header label (Scene Headers law: the header stays — location/mode,
  // tier, clock live on it). The altitude readout is GONE (owner ruling,
  // Nov 2 2026): no "HOVER 140 FT", no altitude widgets anywhere on the
  // camera surface — the camera is fingers only now.
  const camLabel =
    ui.cameraMode === "command"
      ? "COMMAND SHIP"
      : ui.cameraMode === "ground"
        ? "GROUND CAM"
        : "HOLOMAP — TACTICAL";

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-20 ${CMD_THEME}`}
      style={cockpitAccentStyle(theme)}
      data-testid="cockpit-frame"
      data-camera={ui.cameraMode}
      data-variant={variant}
      aria-label={`Command ship cockpit — ${commanderName}`}
    >
      {/* ---- canopy: brow, pillars, corner wedges — the ship around you -- */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="ck-hull-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d1119" />
            <stop offset="100%" stopColor="#05070b" />
          </linearGradient>
          <linearGradient id="ck-hull-side" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#05070b" />
            <stop offset="100%" stopColor="#0d1119" />
          </linearGradient>
        </defs>
        {/* brow — thick at the corners, dipping thin over the center glass */}
        <path
          d="M0,0 H1000 V20 L886,40 L668,54 L332,54 L114,40 L0,20 Z"
          fill="url(#ck-hull-top)"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1"
        />
        {/* pillars — tapered hull struts at the viewport edges */}
        <path d="M0,0 L58,0 L34,1000 L0,1000 Z" fill="url(#ck-hull-side)" stroke="rgba(255,255,255,0.08)" />
        <path d="M1000,0 L942,0 L966,1000 L1000,1000 Z" fill="url(#ck-hull-side)" stroke="rgba(255,255,255,0.08)" />
        {/* bottom corner wedges — the hull shoulders (art, not controls) */}
        <path d="M0,1000 V946 L150,922 L196,1000 Z" fill="#05070b" stroke="rgba(255,255,255,0.08)" />
        <path d="M1000,1000 V946 L850,922 L804,1000 Z" fill="#05070b" stroke="rgba(255,255,255,0.08)" />
        {/* accent light strips — the cockpit lighting, in the theme color */}
        <polyline
          points="0,22 114,42 332,56 668,56 886,42 1000,22"
          fill="none"
          stroke="var(--cmd-accent)"
          strokeWidth="2.5"
          opacity="0.85"
          style={{ filter: "drop-shadow(0 0 5px var(--cmd-accent))" }}
        />
        <polyline
          points="0,948 150,924"
          fill="none"
          stroke="var(--cmd-accent)"
          strokeWidth="2"
          opacity="0.6"
          style={{ filter: "drop-shadow(0 0 4px var(--cmd-accent))" }}
        />
        <polyline
          points="850,924 1000,948"
          fill="none"
          stroke="var(--cmd-accent)"
          strokeWidth="2"
          opacity="0.6"
          style={{ filter: "drop-shadow(0 0 4px var(--cmd-accent))" }}
        />
        {/* panel seams + rivets — hull texture, kept whisper-quiet */}
        <g stroke="rgba(255,255,255,0.05)" strokeWidth="1">
          <line x1="180" y1="0" x2="238" y2="50" />
          <line x1="820" y1="0" x2="762" y2="50" />
          <line x1="30" y1="300" x2="44" y2="302" />
          <line x1="970" y1="300" x2="956" y2="302" />
          <line x1="26" y1="620" x2="40" y2="622" />
          <line x1="974" y1="620" x2="960" y2="622" />
        </g>
        <g fill="rgba(255,255,255,0.16)">
          <circle cx="20" cy="180" r="2" />
          <circle cx="16" cy="470" r="2" />
          <circle cx="13" cy="760" r="2" />
          <circle cx="980" cy="180" r="2" />
          <circle cx="984" cy="470" r="2" />
          <circle cx="987" cy="760" r="2" />
        </g>
      </svg>

      {/* glass: a breath of reflection + edge vignette for depth */}
      <div
        className="absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "linear-gradient(115deg, rgba(255,255,255,0.045) 0%, transparent 26%)," +
            "radial-gradient(ellipse 120% 90% at 50% 42%, transparent 58%, rgba(0,0,0,0.40) 100%)",
        }}
      />

      {/* brow readout — what ship, what view (tiny, centered on the brow) */}
      <div className="absolute inset-x-0 top-0 flex justify-center" aria-hidden="true">
        <p
          className="mt-[3px] text-[8px] font-bold uppercase tracking-[0.3em] text-[var(--cmd-faint)]"
          data-testid="cockpit-cam-label"
        >
          <span className="text-[var(--cmd-accent)] [text-shadow:var(--cmd-accent-glow)]">●</span>{" "}
          {camLabel}
        </p>
      </div>
    </div>
  );
}
