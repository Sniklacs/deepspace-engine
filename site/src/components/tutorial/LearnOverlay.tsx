// LEARN OVERLAY — the school's front door, as a shell-level sheet
// (owner, Oct 17 2026). The Learn home used to exist only as a tab inside
// the War Room; the door (LearnDoorButton, in the shell chrome) opens THIS
// — the same LearnHome, acts and place walkthroughs both, in the shared
// Sheet primitive: bottom sheet on a phone, modal on a wide screen, Esc
// and a ≥44px header exit (the Exit Law), focus trapped while open.
// Mounted once at the play root so it covers every layout, the
// full-screen scenes (Circuit, Beachhead) included.
import { useId } from "react";
import { Sheet, SheetHeader } from "../Sheet";
import { useT } from "../i18n/I18n";
import { closeLearn, useTutorial } from "../../game/tutorial/ui-store";
import LearnHome from "./LearnHome";

export default function LearnOverlay() {
  const t = useT();
  const { learnOpen, learnFocusAct } = useTutorial();
  const id = useId();
  const title = t("tut.ui.learnTitle", "Learn — the school of the Wall");
  return (
    <Sheet open={learnOpen} onClose={closeLearn} labelledBy={id} title={title}>
      <SheetHeader id={id} title={`🖍️ ${title}`} onClose={closeLearn} />
      <div className="sheet-body px-4 py-3 md:px-5" data-testid="learn-overlay-body">
        {learnOpen && <LearnHome focusActId={learnFocusAct} />}
      </div>
    </Sheet>
  );
}
