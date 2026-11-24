// CIRCUIT DETAILS BUTTON (owner 2026-10-24): "make it a nice little button
// right there — when they click 'circuit map' just make it a nice little
// button and you just go right to it." Every site entry OUTSIDE the Circuit
// Map itself carries this small button: the full descriptions of sites live
// on the Circuit Map (doctrine: knowledge is earned by traveling), so the
// hall/picker/globe state the site's true yields and point the way — they
// do not copy the descriptions. One tap routes straight to the Circuit Map
// with the site's identity carried along (play.tsx owns the navigation and
// the return origin); on arrival the Circuit centers and highlights that
// site's node. Small in footprint, never cramped to tap: the Button Law's
// 44px height holds.
import { useT } from "./i18n/I18n";
import { sound } from "../game/sound";

export default function CircuitDetailsButton({
  zoneId,
  onOpen,
  className,
}: {
  zoneId: string;
  /** The route to the Circuit Map, carrying this site's id. Owned by the
   *  parent surface (play.tsx / the World page) — this button adds no
   *  second navigation path. */
  onOpen: (zoneId: string) => void;
  className?: string;
}) {
  const t = useT();
  return (
    <button
      type="button"
      data-testid={`circuit-details-${zoneId}`}
      onClick={(e) => {
        // Site cards select on click (mild rows) — the button is a door,
        // not a selection: never let the tap double as picking the site.
        e.stopPropagation();
        sound.click();
        onOpen(zoneId);
      }}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-400/20 ${className ?? ""}`}
    >
      {t("play.zones.circuitDetails", "More details in the Circuit Map")}
      <span aria-hidden="true">→</span>
    </button>
  );
}
