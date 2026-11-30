// ===========================================================================
// WAVING BANNER — the DOM face of a flying banner (skin-show build,
// Nov 15 2026; owner condition Nov 13 2026: a banner must actually
// wave, smoothly, or it does not ship).
//
// The banner painting is drawn as vertical slices; each slice rides
// the travelling wave from game/ground/flag-wave.ts (the same motion
// the ground renderer's canvas flags fly), phase-stepped slice by
// slice so the ripple runs from the hoist to the fly end. The motion
// is CSS transform-only (styles/app.css .flag-slice) — compositor
// work, no per-frame JS, no layout cost — and the game's global
// reduced-motion cap stills it for players who ask for stillness.
// ===========================================================================
import { FLAG_STRIPES } from "../game/ground/flag-wave";

export function WavingBanner({
  art,
  className = "",
  slices = FLAG_STRIPES,
  testId,
}: {
  /** The banner painting's URL (game/cosmetic-art.ts is the seam). */
  art: string;
  className?: string;
  slices?: number;
  testId?: string;
}) {
  return (
    <div
      className={`flex overflow-hidden ${className}`}
      data-testid={testId}
      // Decorative: the banner's name line stands beside every use, so
      // the cloth itself stays out of the a11y tree (and no hard-coded
      // English label leaks past the five languages).
      aria-hidden="true"
    >
      {Array.from({ length: slices }, (_, i) => (
        <div
          key={i}
          className="flag-slice h-full min-w-0 flex-1"
          style={{
            backgroundImage: `url(${art})`,
            backgroundSize: `${slices * 100}% 100%`,
            backgroundPosition: `${slices === 1 ? 0 : (i / (slices - 1)) * 100}% 0`,
            // The travelling phase: slice i lags the hoist by the same
            // proportion the canvas wave's phase lags along the cloth.
            animationDelay: `${(-i * 0.21).toFixed(2)}s`,
          }}
        />
      ))}
    </div>
  );
}
