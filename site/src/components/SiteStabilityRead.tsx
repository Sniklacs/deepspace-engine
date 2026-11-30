// SITE STABILITY READ (Living Sites — owner Oct 24 2026,
// design/living-sites.md): where a player LOOKS at a site — the
// destination header, the launch pad, the Circuit node — the site
// states its stability in WORDS: Sound / Thinning / Fading / Critical /
// Spent. Never a countdown, never the exact capacity (spec: the exact
// expiry is never shown — a fading site begs to be finished, that is
// all a player is told). Ledger style, one short line. Picker rows do
// NOT carry this (owner's clean-picker ruling) — it belongs to the
// look, not the list.
//
// No ecology attached (older saves, first paint) = no line at all:
// the read never invents a state it doesn't know.
import type { GameState } from "../game/types";
import { lifeFor, stabilityBand, type StabilityBand } from "../game/living-sites";
import { useT } from "./i18n/I18n";

const BAND_WORD: Record<StabilityBand, { key: string; en: string }> = {
  sound: { key: "sites.stabilitySound", en: "Sound" },
  thinning: { key: "sites.stabilityThinning", en: "Thinning" },
  fading: { key: "sites.stabilityFading", en: "Fading" },
  critical: { key: "sites.stabilityCritical", en: "Critical" },
  spent: { key: "sites.stabilitySpent", en: "Spent" },
};

const BAND_CLASS: Record<StabilityBand, string> = {
  sound: "text-emerald-300",
  thinning: "text-lime-300",
  fading: "text-amber-300",
  critical: "text-red-300",
  spent: "text-gray-400",
};

export default function SiteStabilityRead({
  state,
  zoneId,
  className = "",
}: {
  state: GameState;
  zoneId: string;
  className?: string;
}) {
  const t = useT();
  const life = lifeFor(state.siteEcology, zoneId);
  if (!life) return null;
  const band = stabilityBand(life);
  const word = BAND_WORD[band];
  return (
    <div className={`text-[12px] leading-snug ${className}`} data-testid="site-stability-read" data-band={band}>
      <p>
        <span className="text-gray-400">{t("sites.stability", "Stability")}</span>{" "}
        <span className={`font-semibold ${BAND_CLASS[band]}`}>{t(word.key, word.en)}</span>
      </p>
      {band === "spent" && (
        <p className="text-gray-400">{t("sites.spentNote", "Spent — this ground has retired. New ground rises on its slot.")}</p>
      )}
    </div>
  );
}
