// THE SEND BRIEFING (Hans, Nov 24 2026) — the exploration RiskModal's
// honesty standard at the formation call-in: before she goes out, the
// player sees what she's SHORT on (NEED / HAVE / SHORT, from the
// records), her true FILL, and chooses SEND or STAND DOWN. Summoned
// by the player's own call only (Window Law); it stays until he
// chooses — no backdrop dismiss, the RiskModal posture.
//
// NO FABRICATED RISK: a deploy has no target yet, so no engine math
// can price the fight's attrition — the briefing says exactly that
// and carries the numbers that ARE true. (The missing computation —
// a target-priced risk for the call — is named in the click-truth
// checkpoint as a graded gap.)
import { useState } from "react";
import type { Formation } from "../game/formations";
import { formationShortages, formationTroopCount } from "../game/formations";
import { label } from "../game/war/troops";
import { ackBriefing } from "../game/briefing-acks";

export default function FormationSendBriefing({ formation, onSend, onStandDown }: {
  formation: Formation;
  onSend: () => void;
  onStandDown: () => void;
}) {
  // DON'T STOP ME AGAIN THIS LOGIN (Hans, Nov 24 2026): checked, the
  // send goes through and no briefing of this kind stops him again
  // until the next login. The record of the send stands regardless.
  const [dontStop, setDontStop] = useState(false);
  const send = () => {
    if (dontStop) ackBriefing("formation-send");
    onSend();
  };
  const ledger = formationShortages(formation);
  const needTotal = ledger.reduce((n, s) => n + s.need, 0);
  const haveTotal = ledger.reduce((n, s) => n + Math.min(s.have, s.need), 0);
  const fillPct = needTotal > 0 ? Math.round((100 * haveTotal) / needTotal) : null;
  const shortRows = ledger.filter((s) => s.need > 0);
  const troopsOut = formationTroopCount(formation);
  return (
    <div className="fixed inset-0 z-[90] modal-wrap bg-black/75">
      <div data-testid="formation-send-briefing" className="my-auto w-full max-w-lg rounded-2xl border border-amber-400/40 bg-[#0b0e16] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-lg font-bold text-amber-200">⚔ Send briefing — {formation.name}</h3>
          <button type="button" onClick={onStandDown} aria-label="Stand down" data-testid="briefing-close"
            className="flex min-h-11 min-w-11 flex-none items-center justify-center rounded border border-white/15 px-2.5 py-2 text-sm text-gray-400 hover:bg-white/10">✕</button>
        </div>
        <p className="mt-2 text-sm text-gray-300">
          Led by {formation.heroName || formation.heroId} · {formation.ships.length} ship{formation.ships.length === 1 ? "" : "s"} · {troopsOut} troops aboard
          {formation.supplies > 0 ? ` · 📦 ${formation.supplies.toLocaleString()} supplies` : ""}
        </p>

        <div className={`mt-4 rounded-lg border p-3 text-center ${fillPct === null || fillPct >= 100 ? "border-emerald-400/30 bg-emerald-400/5" : "border-amber-400/30 bg-amber-400/5"}`}>
          <div className={`text-3xl font-bold ${fillPct === null || fillPct >= 100 ? "text-emerald-300" : "text-amber-300"}`} data-testid="briefing-fill">
            {fillPct === null ? "No design filed" : `Fill: ${fillPct}% of her design`}
          </div>
          <p className="mt-1 text-xs text-gray-400">
            {fillPct === null
              ? "No plan is filed for her — she goes out exactly as loaded."
              : fillPct >= 100
                ? "Every squad her design calls for stands aboard."
                : "She goes out short, by your call — the ledger below is the whole truth of it."}
          </p>
        </div>

        {shortRows.length > 0 && (
          <div className="mt-4 space-y-1 font-mono text-[13px]" data-testid="briefing-ledger">
            {shortRows.map((s) => (
              <p key={s.type} className={s.short > 0 ? "text-amber-200" : "text-gray-300"}>
                {label(s.type)} — NEED {s.need} · HAVE {s.have} · SHORT {s.short}
              </p>
            ))}
          </div>
        )}

        <p className="mt-4 text-xs leading-snug text-gray-400">
          Risk: no honest number stands until she&apos;s aimed at ground — a fight&apos;s attrition rides on what she meets
          there, and she has no target yet. What stands true is her fill above and the ledger. The game informs; the call is yours.
        </p>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[13px] text-gray-200">
          <input type="checkbox" data-testid="briefing-ack" checked={dontStop} onChange={(e) => setDontStop(e.target.checked)}
            className="h-5 w-5 flex-none accent-amber-400" />
          Don&apos;t stop me again this login — I&apos;ve seen the numbers; send when I say send.
        </label>

        <div className="mt-4 flex gap-2">
          <button type="button" data-testid="briefing-send" onClick={send}
            className="btn-primary min-h-[48px] flex-1">
            Send her out{fillPct !== null && fillPct < 100 ? " — short" : ""}
          </button>
          <button type="button" data-testid="briefing-stand-down" onClick={onStandDown}
            className="min-h-[48px] flex-1 rounded border border-white/20 px-3 text-sm text-gray-200 hover:bg-white/10">
            Stand down
          </button>
        </div>
      </div>
    </div>
  );
}
