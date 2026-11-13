// THE LEARN DOOR (owner, Oct 17 2026): "go ahead and do that learn door —
// it'll help people." The school used to hide behind the War Room's Learn
// tab; a player who never opened the War Room never found it. This button
// is the front door, mounted in the shell's chrome (the ribbon's pinned
// cluster, and the full-screen scenes' own headers) so the lessons are
// ONE tap from every main surface.
//
// BUTTON LAW, by construction: raised, filled, bordered, ≥44px, a press
// dip — it reads as a door, not as data. It carries its label (📚 Learn):
// an icon-only mystery button would be the camouflage the law exists to
// kill. The click defaults to the tutorial store's openLearn; a host that
// owns the sound (the shell) passes its own handler, same as the Ledger.
import { useT } from "../i18n/I18n";
import { openLearn } from "../../game/tutorial/ui-store";

export default function LearnDoorButton({ onClick }: { onClick?: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid="learn-door"
      aria-haspopup="dialog"
      aria-label={t("tut.ui.learnDoor", "Learn — the game's lessons")}
      onClick={onClick ?? (() => openLearn())}
      className="inline-flex min-h-[44px] flex-none items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 shadow-[0_2px_10px_rgba(245,176,77,0.25)] transition-all hover:bg-amber-400/25 active:scale-[0.98] active:brightness-90"
    >
      <span aria-hidden="true">📚</span>
      {t("tut.ui.learnDoorShort", "Learn")}
    </button>
  );
}
