// ORACLE HALL OVERLAY — the Hall as a shell-level sheet (owner, Oct 22
// 2026), following the mailbox sheet's mount pattern: the same Sheet
// primitive (bottom sheet on a phone, modal on a wide screen, Esc and a
// ≥44px header exit — the Exit Law — focus trapped while open). Mounted
// at the play root so it covers every layout, full-screen scenes
// included, exactly like the Game Hall and Learn overlays.
import { useId } from "react";
import { Sheet, SheetHeader } from "./Sheet";
import { useT } from "./i18n/I18n";
import type { GameState } from "../game/types";
import type { GameResult } from "../game/api";
import type { Tab } from "../game/nav-slots";
import type { AudienceResult } from "../game/oracles";
import type { ElevationResult } from "../game/oracle-ascension";
import OracleHall from "./OracleHall";

type Act = (fn: () => Promise<GameResult & { audience?: AudienceResult; elevation?: ElevationResult }>, label: string) => Promise<(GameResult & { audience?: AudienceResult; elevation?: ElevationResult }) | undefined>;

export default function OracleHallOverlay({
  state,
  now,
  token,
  onAction,
  onClose,
  onGoTo,
}: {
  state: GameState;
  now: number;
  token?: string;
  onAction: Act;
  onClose: () => void;
  onGoTo: (tab: Tab) => void;
}) {
  const t = useT();
  const id = useId();
  const title = t("oracle.title", "The Oracle Hall");
  return (
    <Sheet open onClose={onClose} labelledBy={id} title={title}>
      <SheetHeader id={id} title={`🔮 ${title}`} subtitle={t("oracle.sub", "Her standing is the ground everything is weighed on.")} onClose={onClose} />
      <div className="sheet-body px-4 py-3 md:px-5">
        <OracleHall state={state} now={now} token={token} onAction={onAction} onGoTo={onGoTo} />
      </div>
    </Sheet>
  );
}
