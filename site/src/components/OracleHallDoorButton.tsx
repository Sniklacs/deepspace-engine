// THE ORACLE HALL DOOR (owner, Oct 22 2026: "we need Oracles [with] their
// own door, their own skin, their own Hall"). Mounted in the shell ribbon's
// pinned cluster beside the Learn door and the Game Hall door, so a player
// can check their Oracle standing from every shelled surface — standing is
// the overall goal, and its door is never buried.
//
// BUTTON LAW, by construction (same as the Game Hall door): raised,
// filled, bordered, ≥44px, a press dip — it reads as a door, not as data,
// and it carries its label (🔮 Oracle): an icon-only mystery button would
// be the camouflage the law exists to kill.
import { useT } from "./i18n/I18n";

export default function OracleHallDoorButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid="oracle-hall-door"
      aria-haspopup="dialog"
      aria-label={t("oracle.door", "The Oracle Hall — your standing with the Oracles")}
      onClick={onClick}
      className="inline-flex min-h-[44px] flex-none items-center justify-center gap-1.5 rounded-xl border border-fuchsia-300/40 bg-fuchsia-400/15 px-3 text-sm font-bold text-fuchsia-100 shadow-[0_2px_10px_rgba(232,121,249,0.25)] transition-all hover:bg-fuchsia-400/25 active:scale-[0.98] active:brightness-90"
    >
      <span aria-hidden="true">🔮</span>
      {t("oracle.doorShort", "Oracle")}
    </button>
  );
}
