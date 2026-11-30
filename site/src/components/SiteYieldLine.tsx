// SITE YIELD LINE — the compact per-site yield statement (owner
// 2026-10-24) rendered wherever a player sizes up a site: the
// Exploration Hall's site rows and destination, and the shared
// SiteLaunchPad (WorldGlobe + Circuit site sheets). The numbers come
// from game/site-yields.ts, which reads the engine's own loot tables —
// this component only styles them.
import type { GameState, Zone } from "../game/types";
import { siteYieldLines } from "../game/site-yields";
import { useT } from "./i18n/I18n";

export default function SiteYieldLine({
  state,
  zone,
  scientists,
  className = "",
}: {
  state: GameState;
  zone: Zone;
  scientists: number;
  className?: string;
}) {
  const t = useT();
  const lines = siteYieldLines(t, state, zone, scientists);
  return (
    <div className={`text-[11px] leading-snug ${className}`} data-testid="site-yield-line">
      <p className="text-gray-300">{lines.guaranteed}</p>
      {lines.chance && <p className="text-gray-400">{lines.chance}</p>}
    </div>
  );
}
