// THE UNBOUND PAGE DOOR (owner, Nov 26 2026: the hub family serves the
// Unbound Page in play). Mounted in the shell ribbon's pinned cluster
// beside the Oracle door: the pick's hub, standing in play with the
// player's real standing — the six trusts, her influence with each
// Oracle, and the book filling in. Standing is the overall goal; its
// second door stands beside the first.
//
// BUTTON LAW, by construction (same as the Oracle door): raised, filled,
// bordered, ≥44px, a press dip — it reads as a door, not as data, and it
// carries its label (⬟ Unbound).
import { useT } from "./i18n/I18n";

export default function UnboundDoorButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid="unbound-page-door"
      aria-haspopup="dialog"
      aria-label={t("unbound.door", "The Unbound — your six trusts and the book filling in")}
      onClick={onClick}
      className="btn-std inline-flex flex-none items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 text-sm font-bold text-amber-100 shadow-[0_2px_10px_rgba(212,175,55,0.25)] transition-all hover:bg-amber-400/25 active:scale-[0.98] active:brightness-90"
    >
      <span aria-hidden="true">⬟</span>
      {t("unbound.doorShort", "Unbound")}
    </button>
  );
}
