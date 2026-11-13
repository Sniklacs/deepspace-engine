// ============================================================================
// RETURN TO AVATAR — the floating door back to the body (owner,
// Nov 8 2026: body and attention are separate; "a floating button
// on EVERY scene" takes him back to the avatar standing in the
// field, and the Return carries his field state in one short line).
//
// Mounted once by the shell (play.tsx) above every tab and module
// page; the battle board and the cockpit live inside the same shell
// tree, so the button stands there too. It YIELDS while a ground
// view stands (ground mode owns the screen — and while he stands
// on his ground he is already at the avatar). What it renders:
//   · the button itself — a control, so it wears a frame;
//   · ONE state line, bare text on the scene (TEXT, NOT BOXES,
//     Nov 9 2026): where the avatar stands, how long unattended,
//     or how much of the ghost is left;
//   · POKE NOTICES, bare text likewise: who poked him, and where
//     his avatar stands — they reach him wherever his attention is,
//     which is the poke's whole point.
// The tap raises the return request (game/presence-return.ts);
// play.tsx routes the tab, the ground's host opens the ground, and
// the ground seeds from the server stand — this component carries
// no navigation of its own.
//
// ONE DOOR (owner, Nov 12 2026): when the scene on screen stands
// its OWN door onto the ground the avatar stands on — the Cradle's
// "Step onto the home ground", the beachhead page's "Take the
// ground" — that door IS this return, and the scene claims it
// (game/surface-door.ts). While claimed, this component keeps ONLY
// its alerts (the fell line, the poke notices — they reach him
// wherever his attention is) and drops the state line and the
// button: the scene's door area carries both. Two doors saying the
// same thing, rendered on top of each other, is the redundancy the
// owner ordered cleaned up.
// ============================================================================
import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameState } from "../game/types";
import { resolvePresence, presenceStandLine } from "../game/presence";
import { requestReturnToAvatar } from "../game/presence-return";
import { presencePokesSeenFn } from "../game/api";
import { subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot } from "../game/ground-mode";
import { subscribeSurfaceDoor, surfaceDoorSnapshot, surfaceDoorServerSnapshot } from "../game/surface-door";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";

export default function ReturnToAvatar({ state, token }: { state: GameState; token?: string }) {
  const t = useT();
  // The ground owns the screen while it stands: the button yields
  // with the rest of the shell's floats (ground-mode law).
  const groundMode = useSyncExternalStore(subscribeGroundMode, groundModeSnapshot, groundModeServerSnapshot);
  // ONE DOOR: the ground whose return the on-screen scene's own
  // door has claimed, if any (game/surface-door.ts).
  const claimedDoor = useSyncExternalStore(subscribeSurfaceDoor, surfaceDoorSnapshot, surfaceDoorServerSnapshot);
  // A 1 s local tick — DISPLAY only: the ghost's truth is the
  // server's stamps in state.presence; this just re-reads them so
  // the countdown moves.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  // Pokes dismissed on this device while the server's seen-mark is
  // still in flight (the next state refresh confirms it for good).
  const [dismissedAt, setDismissedAt] = useState(0);

  if (groundMode) return null;
  // Resolve through a throwaway holder: ensurePresence sanitizes
  // into a fresh record, and React state is never the thing mutated.
  const view = resolvePresence({ presence: state.presence ?? null }, Date.now());
  if (!view.stand) return null;
  const stand = view.stand;
  const unseen = view.pokes.filter((p) => !p.seen && p.at > dismissedAt);

  // Claimed: the scene's own door is this return (see header). The
  // alerts still stand here; the line and the button stand there.
  const claimed = claimedDoor !== null && claimedDoor === stand.groundId;
  if (claimed && !view.fell && unseen.length === 0) return null;

  const stateLine = presenceStandLine(view, t);

  return (
    <div className="pointer-events-none fixed right-3 bottom-[calc(var(--spacing-nav)+var(--dock-h,0px)+env(safe-area-inset-bottom)+12px)] z-50 flex max-w-[min(92vw,340px)] flex-col items-end gap-1.5">
      {view.fell && (
        <p className="text-right text-sm font-bold text-red-300 [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.8)]">
          {t("presence.fell", "Your avatar fell while you were gone.")}
        </p>
      )}
      {unseen.map((p) => (
        <p
          key={`${p.fromGameId}-${p.at}`}
          className="text-right text-sm font-semibold text-amber-200 [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.8)]"
        >
          {t("presence.poked", "⚡ {name} poked you — your avatar stands on {ground}", {
            name: p.fromName,
            ground: p.groundLabel || stand.groundLabel,
          })}
        </p>
      ))}
      {unseen.length > 0 && (
        <button
          type="button"
          data-testid="presence-pokes-dismiss"
          onClick={() => {
            sound.click();
            setDismissedAt(Date.now());
            if (token) presencePokesSeenFn({ data: { token } }).catch(() => {});
          }}
          className="pointer-events-auto min-h-[36px] rounded-md px-2 text-xs font-semibold text-white/85 [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]"
        >
          {t("presence.pokesDismiss", "Got it")}
        </button>
      )}
      {!claimed && stateLine && (
        <p className="text-right text-xs font-medium text-white/85 [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.8)]">
          {stateLine}
        </p>
      )}
      {!claimed && (
        <button
          type="button"
          data-testid="return-to-avatar"
          onClick={() => {
            sound.click();
            requestReturnToAvatar(stand.groundId);
          }}
          className="pointer-events-auto flex min-h-[48px] items-center gap-2 rounded-lg border border-amber-300/50 bg-black/75 px-3 text-sm font-bold text-amber-100 shadow-lg backdrop-blur-sm"
        >
          <span aria-hidden="true">🧍</span>
          {t("presence.return", "Return to your avatar")}
        </button>
      )}
    </div>
  );
}
