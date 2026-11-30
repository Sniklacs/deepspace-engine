// SITE ARTWORK — the site's one face, everywhere (owner 2026-10-25).
//
// Renders the painted ground plate for a world site — the plate whose
// ground SHOWS the site's yield (game/site-art.ts derives it from the
// same tables the engine pays out with) — plus the light animation
// layer the Animation Law demands: the glow breathes, sparks lift and
// drift, chipset status lights think, and foreign relic ground carries
// a breathing relic glint. All motion is CSS transform/opacity over
// baked light (styles/app.css .site-*), smooth on a cheap phone or it
// would have been cut.
//
// The same component serves the globe detail sheet, the Explore trip
// brief, the site picker, the zone cards and the Circuit node sheet —
// the same site shows the same face everywhere. `variant` only picks
// the plate resolution and how much of the living layer a surface of
// that size can carry: thumbs get the breathing glow alone; banners
// and the sheet plate get sparks, LEDs and the glint.
import type { RaceId, Zone } from "../game/types";
import { relicGroundEligible, siteArtSpec, siteSeed, sparkField } from "../game/site-art";
import { slotIdOf } from "../game/living-sites";

export default function SiteArt({
  zone,
  playerRace,
  variant = "banner",
  spent = false,
  className = "",
}: {
  zone: Zone;
  playerRace?: RaceId | null;
  variant?: "banner" | "thumb" | "sheet";
  /** Retired ground (Living Sites): the same face, dead — greyed, dim,
   *  and still. The ground remembers what it was. */
  spent?: boolean;
  className?: string;
}) {
  const spec = siteArtSpec(zone);
  const src = variant === "banner" ? spec.url : spec.thumbUrl;
  const full = variant !== "thumb" && !spent;
  const sparks = full ? sparkField(zone, spec.signature) : [];
  const seed = siteSeed(slotIdOf(zone.id));
  const relic = full && relicGroundEligible(zone, playerRace);
  return (
    <div
      className={`relative overflow-hidden bg-[#0b0e16] ${className}`}
      data-testid={`site-art-${slotIdOf(zone.id)}`}
      data-plate={spec.plate}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`absolute inset-0 h-full w-full object-cover ${spent ? "opacity-70 saturate-[0.25] brightness-[0.72]" : ""}`}
      />
      {!spent && (
        <>
          {/* the breathing glow — baked light, made alive */}
          <div
            className="site-glow pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 72% 58% at 50% 80%, ${spec.glow}59, transparent 70%)`,
              mixBlendMode: "screen",
            }}
          />
          {/* sparks lift off the dig ground and drift */}
          {sparks.map((s, i) => (
            <span
              key={i}
              className="site-spark pointer-events-none absolute rounded-full"
              style={{
                left: s.left,
                top: s.top,
                width: s.size,
                height: s.size,
                background: spec.glow,
                boxShadow: `0 0 ${s.size * 2.5}px ${spec.glow}`,
                animationDelay: s.delay,
                ["--site-dur" as string]: s.duration,
                ["--site-drift" as string]: s.drift,
              }}
            />
          ))}
          {/* chipset ground: status lights, thinking like real hardware */}
          {full && spec.signature === "chipset" &&
            [0, 1, 2].map((i) => (
              <span
                key={`led-${i}`}
                className="site-led pointer-events-none absolute rounded-full"
                style={{
                  left: `${22 + ((seed * 47 + i * 23) % 52)}%`,
                  top: `${62 + ((seed * 31 + i * 11) % 22)}%`,
                  width: 4,
                  height: 4,
                  background: "#a5f3fc",
                  boxShadow: "0 0 7px #22d3ee",
                  animationDelay: `${(i * 1.13).toFixed(2)}s`,
                }}
              />
            ))}
          {/* the heart's core, breathing at the seat of the ground */}
          {full && spec.signature === "heart" && (
            <span
              className="site-core pointer-events-none absolute rounded-full"
              style={{
                left: "46%",
                top: "52%",
                width: 34,
                height: 34,
                background: "radial-gradient(circle, #ffffff 0%, #c9b8ff 42%, transparent 72%)",
                mixBlendMode: "screen",
              }}
            />
          )}
          {/* foreign relic ground: something priceless sleeps here */}
          {relic && (
            <span
              className="site-core pointer-events-none absolute rounded-full"
              style={{
                left: `${64 + Math.floor(seed * 22)}%`,
                top: "66%",
                width: 15,
                height: 15,
                background: "radial-gradient(circle, #ffffff 0%, #d8b4fe 45%, transparent 72%)",
                boxShadow: "0 0 14px 3px rgba(216,180,254,0.55)",
                mixBlendMode: "screen",
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
