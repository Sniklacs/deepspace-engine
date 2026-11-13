// THE GAME HALL DOOR (owner, Oct 17 2026; built with the Hall, Oct 19).
// The Hall used to exist only on paper; a player who never heard of the
// competitions would never find it. This button is a front door, mounted
// in the shell's pinned cluster beside the Learn door, and the Arena
// carries its own door besides — one Hall behind every door, redundancy
// by design.
//
// BUTTON LAW, by construction: raised, filled, bordered, ≥44px, a press
// dip — it reads as a door, not as data. It carries its label (🏆 Hall):
// an icon-only mystery button would be the camouflage the law exists to
// kill. The click defaults to the hall store's openGameHall; a host that
// owns the sound (the shell) passes its own handler, same as Learn.
import { useT } from "./i18n/I18n";
import { openGameHall } from "../game/competitions-ui-store";

export default function GameHallDoorButton({ onClick }: { onClick?: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid="game-hall-door"
      aria-haspopup="dialog"
      aria-label={t("hall.door", "The Game Hall — the season's games, banners, and Book")}
      onClick={onClick ?? (() => openGameHall())}
      className="inline-flex min-h-[44px] flex-none items-center justify-center gap-1.5 rounded-xl border border-violet-300/40 bg-violet-400/15 px-3 text-sm font-bold text-violet-100 shadow-[0_2px_10px_rgba(167,139,250,0.25)] transition-all hover:bg-violet-400/25 active:scale-[0.98] active:brightness-90"
    >
      <span aria-hidden="true">🏆</span>
      {t("hall.doorShort", "Hall")}
    </button>
  );
}
