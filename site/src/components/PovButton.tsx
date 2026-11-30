// ============================================================================
// THE POV DOOR — a floating button on EVERY surface (owner, Nov 30
// 2026: "we need to be able to go to POV anytime in any fucking
// place. That's a floating button").
//
// The survey stand (the overland POV, owner Nov 26 2026) used to be
// reached only by walking to a built door on the ground, or through
// the Globe's own-colony tab — a tab that stood only when the home
// marker happened to be selected. Both doors were real; neither
// presented, and the owner kept arriving to find POV "not in".
// This button is the universal entrance the fork settled on:
//
//   · Mounted once by the shell (play.tsx) at the root, beside
//     ReturnToAvatar — over every tab, room, cockpit and the battle
//     board inside the same shell tree.
//   · It does NOT yield to ground mode (ReturnToAvatar does — while
//     he stands on his ground he is already at the avatar; but POV
//     is a different door, and on the ground this button is the
//     in-place crossing into the stand).
//   · One tap names the ground the avatar stands on (the presence
//     stand; the home ground when he is not in the field) and
//     raises the entry (game/pov-request.ts). The shell routes,
//     the ground's host opens the ground in the stand, and the
//     session remembers where he stood.
//   · While a session stands, the button wears the EXIT face —
//     "Step back" — and its tap asks the session's exit: the shell
//     returns him to exactly the surface he left (the Wire). No
//     dead end: the entrance and the exit are the same door.
//   · While a DOOR-CROSSED stand is up (no session — he walked to
//     a door on the ground and crossed), the button yields: that
//     stand's own step-back (the ground's camera toggle) stands,
//     and a second door into the same stand would be a redundancy.
//
// This root stands OUTSIDE .app-shell like ReturnToAvatar's, so it
// is named into the dial scope by its testid (app.css § "THE DIALS
// GO EVERYWHERE") and sized by THE COMPACT STANDARD (.btn-std).
// ============================================================================
import { useSyncExternalStore } from "react";
import type { GameState } from "../game/types";
import { resolvePresence } from "../game/presence";
import { homeGroundOf } from "../game/home-ground";
import {
  requestPovEntry,
  requestPovExit,
  subscribePovSession,
  povSessionSnapshot,
  povSessionServerSnapshot,
  subscribePovStand,
  povStandSnapshot,
  povStandServerSnapshot,
} from "../game/pov-request";
import { subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot } from "../game/ground-mode";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";

export default function PovButton({ state }: { state: GameState }) {
  const t = useT();
  const groundMode = useSyncExternalStore(subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot);
  const session = useSyncExternalStore(subscribePovSession, povSessionSnapshot, povSessionServerSnapshot);
  const standUp = useSyncExternalStore(subscribePovStand, povStandSnapshot, povStandServerSnapshot);

  // The exit face stands wherever the session stands — over the
  // ground, over the shell: the door he came in by is the door out.
  if (session) {
    return (
      <div
        data-testid="pov-float"
        className={`pointer-events-none fixed right-3 z-50 flex flex-col items-end ${
          groundMode
            ? "bottom-[76px]"
            : "bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+76px)]"
        }`}
      >
        <button
          type="button"
          data-testid="pov-exit"
          onClick={() => {
            sound.click();
            requestPovExit();
          }}
          className="btn-std pointer-events-auto flex items-center gap-2 rounded-lg border border-sky-300/50 bg-black/75 text-sm font-bold text-sky-100 shadow-lg backdrop-blur-sm"
        >
          <span aria-hidden="true">↩</span>
          {t("pov.exit", "Step back")}
        </button>
      </div>
    );
  }

  // A door-crossed stand is up: its own step-back stands (the
  // ground's camera toggle). Yield — no second door into it.
  if (standUp) return null;

  // The ground the stand will survey: where the avatar stands, or
  // the home ground when he is not in the field. No ground at all
  // (still founding) — no door.
  const view = resolvePresence({ presence: state.presence ?? null }, Date.now());
  const target = view.stand?.groundId ?? homeGroundOf(state)?.id ?? null;
  if (!target) return null;

  return (
    <div
      data-testid="pov-float"
      className={`pointer-events-none fixed right-3 z-50 flex flex-col items-end ${
        groundMode
          ? "bottom-[76px]"
          : "bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+76px)]"
      }`}
    >
      <button
        type="button"
        data-testid="pov-enter"
        onClick={() => {
          sound.click();
          requestPovEntry(target);
        }}
        className="btn-std pointer-events-auto flex items-center gap-2 rounded-lg border border-sky-300/50 bg-black/75 text-sm font-bold text-sky-100 shadow-lg backdrop-blur-sm"
      >
        <span aria-hidden="true">🔭</span>
        {t("pov.enter", "POV — survey your land")}
      </button>
    </div>
  );
}
