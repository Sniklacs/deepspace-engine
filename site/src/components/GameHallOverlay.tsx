// GAME HALL OVERLAY — the Hall as a shell-level sheet (owner, Oct 17
// 2026), following the Learn door's pattern exactly: the same Sheet
// primitive (bottom sheet on a phone, modal on a wide screen, Esc and a
// ≥44px header exit — the Exit Law — focus trapped while open). Mounted
// once at the play root so it covers every layout, the full-screen
// scenes included.
import { useId } from "react";
import { Sheet, SheetHeader } from "./Sheet";
import { useT } from "./i18n/I18n";
import { closeGameHall, useGameHall } from "../game/competitions-ui-store";
import GameHall from "./GameHall";

export default function GameHallOverlay() {
  const t = useT();
  const { hallOpen } = useGameHall();
  const id = useId();
  const title = t("hall.title", "The Game Hall");
  return (
    <Sheet open={hallOpen} onClose={closeGameHall} labelledBy={id} title={title}>
      <SheetHeader id={id} title={`🏆 ${title}`} onClose={closeGameHall} />
      <div className="sheet-body px-4 py-3 md:px-5">
        {hallOpen && <GameHall />}
      </div>
    </Sheet>
  );
}
