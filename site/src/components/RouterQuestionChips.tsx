// RouterQuestionChips — the tappable half of a standing router
// question (owner doctrine, Nov 11–12 2026: the question is TEXT on
// the comms rail; the answer must also be one tap away, never
// covered, never stacked). Voice and typing answer through the same
// fast lane (comms-router-store.answerPendingQuestion); a chip tap
// calls answerPendingDirect — one resolution path, three pens.
//
// Renders only for the answerable kinds: confirm (Yes / No) and
// choice (one chip per field, labeled by its place). A free question
// (the rally ride-on) takes a spoken/typed answer and shows no
// chips — its caller's prompt already stands on the rail.

import { useSyncExternalStore } from "react";
import {
  routerServerSnapshot,
  routerSnapshot,
  subscribeRouter,
  answerPendingDirect,
} from "../game/war/comms-router-store";
import { useLang, useT } from "./i18n/I18n";
import { sound } from "../game/sound";

export function RouterQuestionChips() {
  const t = useT();
  const lang = useLang();
  const router = useSyncExternalStore(subscribeRouter, routerSnapshot, routerServerSnapshot);
  const q = router.question;
  if (!q || q.kind === "free") return null;
  const chipCls =
    "min-h-[44px] rounded-lg border border-amber-300/50 bg-amber-950/60 px-3 text-[12px] font-bold text-amber-100 active:scale-[0.97]";
  return (
    <div className="mt-1.5" data-testid="router-chips">
      <div className="flex flex-wrap gap-1.5">
        {q.kind === "confirm" && (
          <>
            <button
              type="button"
              data-testid="router-chip-yes"
              onClick={() => {
                sound.click();
                answerPendingDirect({ type: "yes" }, lang);
              }}
              className={chipCls}
            >
              ✓ {t("router.yes", "Yes")}
            </button>
            <button
              type="button"
              data-testid="router-chip-no"
              onClick={() => {
                sound.click();
                answerPendingDirect({ type: "no" }, lang);
              }}
              className={chipCls}
            >
              ✕ {t("router.no", "No")}
            </button>
          </>
        )}
        {q.kind === "choice" &&
          q.choices.map((c) => (
            <button
              key={c.battleId}
              type="button"
              data-testid="router-chip-choice"
              data-battle-id={c.battleId}
              onClick={() => {
                sound.click();
                answerPendingDirect({ type: "choice", battleId: c.battleId }, lang);
              }}
              className={chipCls}
            >
              ⚔ {c.place}
            </button>
          ))}
      </div>
    </div>
  );
}
