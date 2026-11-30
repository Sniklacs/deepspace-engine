// BattleReportDoor — THE DOOR EVERY BATTLEFIELD REPORT CARRIES into
// its battle (owner, Nov 29 2026: the report is linked to the upgraded
// new battle design, so it can be read that way).
//
// One door, rendered by every report surface — the after-action
// shelf, the mail face, the Battles tab's log and its resolved card —
// so a report means the same thing everywhere it stands (the
// ReportDoors precedent). The tap resolves the battle's read
// (game/battle-report-link.ts: captured replay → the battle's own
// record → the filed ledger) and hands the origin to the host, which
// stacks the battle view in place above the surface; Back walks the
// exact path home.
//
// The Button Law rules here: when NO trace of the battle survives
// (a filing older than every record), the door STAYS VISIBLE and its
// tap explains the gate in one plain line — never a dead button,
// never a fake replay.
import { useState } from "react";
import type { GameState } from "../game/types";
import {
  resolveBattleRead,
  type BattleReportOrigin,
} from "../game/battle-report-link";
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";

export default function BattleReportDoor({
  state,
  battleId,
  origin,
  onOpen,
  idPrefix,
  tone = "dark",
}: {
  state: GameState;
  battleId: string;
  /** Where this door stands — the back path's memory. The battleId
   *  inside is filled from the prop, so callers pass their surface. */
  origin: Omit<BattleReportOrigin, "battleId">;
  /** The host stacks BattleReportBattleView for this origin. */
  onOpen: (origin: BattleReportOrigin) => void;
  /** testid stem, per surface ("aar", "mail", "battlelog", "resolved"). */
  idPrefix: string;
  /** "cream" for the mail face's paper palette; dark everywhere else. */
  tone?: "dark" | "cream";
}) {
  const t = useT();
  const [gate, setGate] = useState(false);

  const tap = () => {
    sound.click();
    if (!resolveBattleRead(state, battleId)) {
      return setGate(true);
    }
    setGate(false);
    onOpen({ ...origin, battleId });
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        data-testid={`${idPrefix}-battle-door`}
        onClick={tap}
        className={
          tone === "cream"
            ? "rounded-lg border border-[#7c2d2d]/60 bg-[#7c2d2d]/10 px-3 py-1.5 text-xs font-bold text-[#7c2d2d] transition hover:bg-[#7c2d2d]/20 active:scale-95"
            : "rounded-lg border border-red-300/50 bg-red-400/15 px-3 py-1.5 text-xs font-bold text-red-100 transition hover:bg-red-400/25 active:scale-95"
        }
      >
        🎬 {t("brbattle.door", "See the battle")}
      </button>
      {gate && (
        <span
          data-testid={`${idPrefix}-battle-door-gate`}
          className={tone === "cream" ? "text-[11px] font-semibold text-[#7c2d2d]" : "text-[11px] text-amber-200/90"}
        >
          {t(
            "brbattle.noRecord",
            "That battle left no field record — only the filed facts in its report stand.",
          )}
        </span>
      )}
    </span>
  );
}
