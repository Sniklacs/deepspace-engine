// THE HOLOGRAPHIC SCOPE (crosshair build, Nov 21 2026 — the owner's
// ruling: "the crosshairs on EVERYTHING are way too small, I can't see
// them" — bigger, and a holographic scope with a laser, not plain
// crosshairs).
//
// ONE reticle for every surface that aims, drawn by this single helper
// so the ground gun, the buggy cockpit, the ship helm, the turret
// goggle and the battle gunner cam all wear the same scope:
//
//   - an outer ring with four gaps and cardinal ticks, an inner ring,
//     and a centre dot — a projected scope, not lines on glass;
//   - every stroke is drawn TWICE: a dark contrast under-stroke, then
//     the lit stroke in currentColor over it, so the reticle reads
//     over bright lava at noon and over a night field alike, with no
//     blur filter (cheap: a static SVG the browser composites; the
//     only per-frame cost is the parent's color change);
//   - a wide, faint pass of the outer ring under everything gives the
//     holo glow.
//
// The PARENT owns the color (style.color): holo cyan while the gun
// bears, red when the crosshair holds a body — the ground's standing
// "it reddens on a body" law, kept. Size is the parent's too, and it
// is deliberately NOT scaled by the HUD text dials: an aiming aid is a
// critical instrument with its own size (the radar's law), and the
// owner's low dials must never shrink the thing he aims with.

export function HoloReticle({ size = 88 }: { size?: number }) {
  const dark = "rgba(3,14,18,0.55)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      {/* the holo glow — one wide, faint pass of the outer ring */}
      <circle cx="48" cy="48" r="34" stroke="currentColor" strokeWidth="8" opacity="0.22" />
      {/* outer ring: contrast pass, then the lit pass */}
      <circle cx="48" cy="48" r="34" stroke={dark} strokeWidth="5" />
      <circle cx="48" cy="48" r="34" stroke="currentColor" strokeWidth="2.4" />
      {/* cardinal ticks, crossing the ring's gaps of light */}
      {(
        [
          [48, 5, 48, 21],
          [48, 75, 48, 91],
          [5, 48, 21, 48],
          [75, 48, 91, 48],
        ] as const
      ).map(([x1, y1, x2, y2], i) => (
        <g key={i}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={dark} strokeWidth="5" strokeLinecap="round" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      ))}
      {/* inner ring */}
      <circle cx="48" cy="48" r="11" stroke={dark} strokeWidth="3.6" />
      <circle cx="48" cy="48" r="11" stroke="currentColor" strokeWidth="1.7" />
      {/* centre dot — dark-rimmed so it survives a bright sky */}
      <circle cx="48" cy="48" r="3" fill="currentColor" stroke={dark} strokeWidth="1.2" />
    </svg>
  );
}
