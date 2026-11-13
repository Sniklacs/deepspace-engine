// THE SETTINGS DOOR (owner, Nov 8 2026): "make sure that people know
// what the settings area is — that they know that they can go and
// change things. That's very important."
//
// Until this button, the word "Settings" stood NOWHERE on the shell:
// the only path ran through the ribbon's unlabeled avatar tile, into
// the Cradle sheet, down a scroll to a row in Commands. A player who
// didn't already know never found the dials — and Total
// Customization is a pillar of this game, so the dials being
// findable is not polish, it is the feature.
//
// BUTTON LAW, by construction (the Learn door's pattern): raised,
// filled, bordered, ≥44px, a press dip — and it carries its WORD
// (⚙ Settings), never an icon-only gear lost in a cluster. The same
// button stands in the ribbon's FIXED zone (it never scrolls away
// with the pinned cluster) and in the Circuit header's own cluster:
// one door, the same face, on every surface that frames a player.
import { Icon } from "../icons";
import { useT } from "../i18n/I18n";

export default function SettingsDoorButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid="settings-door"
      aria-haspopup="dialog"
      aria-label={t("settings.open", "Settings")}
      onClick={onClick}
      className="inline-flex min-h-[44px] flex-none items-center justify-center gap-1.5 rounded-xl border border-line bg-surf-2 px-3 text-sm font-bold text-text-1 shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition-all hover:bg-surf-3 active:scale-[0.98] active:brightness-90"
    >
      <Icon name="gear" size={16} aria-hidden="true" className="text-ember-soft" />
      {t("settings.open", "Settings")}
    </button>
  );
}
