// GoThereDoor — THE GO THERE DOOR (owner, Nov 14 2026 ~00:06:
// every operation gets REPORT + JOIN + GO THERE). One component,
// every surface: the man himself crosses to the operation on the
// ruled 2:00 solo crossing and stands on the target colony's own
// section (game/solo-flight.ts resolves the destination from the
// operation's own record — this door names only WHICH operation).
//
// The Button Law rules here, on the ReportDoors pattern: the door
// STAYS VISIBLE, and a gated tap explains the gate in one plain
// line under it. The one gate this side can judge is the crossing
// already under way (soloFlightOf — the same read the fly door
// uses); every other judgement is the verb's, and its refusal
// rides the host's error channel (act / onAction), never silence.
import { useState } from "react";
import type { GameState } from "../game/types";
import { soloFlightOf } from "../game/solo-flight";
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";

/** Which operation the door flies to — an id, never a destination. */
export type GoThereDest =
  | { raidId: string }
  | { rallyId: string }
  | { colony: { worldId: string; colonyId: string } };

/** The soloFlightFn data fields a destination maps to — one mapper
 *  so every host posts the same shape. */
export function goThereFnArgs(dest: GoThereDest): {
  goToRaidId?: string;
  goToRallyId?: string;
  goToColonyWorldId?: string;
  goToColonyId?: string;
} {
  if ("raidId" in dest) return { goToRaidId: dest.raidId };
  if ("rallyId" in dest) return { goToRallyId: dest.rallyId };
  return { goToColonyWorldId: dest.colony.worldId, goToColonyId: dest.colony.colonyId };
}

export default function GoThereDoor({
  state,
  dest,
  idPrefix,
  onGoThere,
}: {
  state: GameState;
  dest: GoThereDest;
  /** testid stem, unique per surface. */
  idPrefix: string;
  /** The host's flight wire (its act/token plumbing). Absent = the
   *  door explains itself instead of flying (the Button Law). */
  onGoThere?: (dest: GoThereDest) => void;
}) {
  const t = useT();
  const [gate, setGate] = useState<"crossing" | "unwired" | null>(null);

  const tap = () => {
    sound.click();
    if (!onGoThere) return setGate("unwired");
    if (soloFlightOf(state)) return setGate("crossing");
    setGate(null);
    onGoThere(dest);
  };

  return (
    <span className="block">
      <button
        type="button"
        data-testid={`${idPrefix}-gothere-door`}
        onClick={tap}
        className="rounded-lg border border-emerald-300/50 bg-emerald-400/15 px-3 py-1.5 text-xs font-bold text-emerald-100 transition hover:bg-emerald-400/25 active:scale-95"
      >
        🚀 {t("gothere.door", "Go there")}
      </button>
      {gate && (
        <span data-testid={`${idPrefix}-gothere-gate`} className="mt-1 block text-[11px] text-amber-200/90">
          {gate === "crossing"
            ? t("gothere.gateCrossing", "A crossing is already under way — this door opens again when you land.")
            : t("gothere.unwired", "This door isn't wired on this surface yet.")}
        </span>
      )}
    </span>
  );
}
