import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import SiteFooter from "~/components/shell/SiteFooter";

/**
 * THE FRONT DOOR IS ART (owner ruling, Oct 24/25 2026): "redo the whole
 * freaking front page… we don't have any artwork showing what the hell
 * this game is all about. We need to show a collage — make it nice and
 * bright, make it art." Full title: THE UNBOUND : SHATTERLANDS.
 *
 * A layered collage, edge to edge: the Shatterlands panorama behind
 * everything, the golden wordmark with its SHATTERLANDS subtitle line,
 * the six races' faces (tonight's painterly portrait set — the house
 * quality bar), a beachhead assault, the races standing over the burning
 * world, and the Forge's fire — the whole game in one screen, one line
 * of text, one door in.
 *
 * ANIMATION LAW (owner, same night): "things moving elegantly, not
 * fucking choppy — flowing like the wind." So the collage LIVES: a slow
 * drift across the panorama, a counter-drift on the tiles, embers rising
 * through the frame, the glow behind the title breathing, and a gentle
 * parallax between the layers under the visitor's pointer. Everything
 * is transform/opacity on a handful of layers — smooth on a cheap
 * phone — and all of it stills under prefers-reduced-motion.
 *
 * THE ROTATING SET (owner ruling, Oct 25/26 2026): the front door is a
 * SET of collages that rotate — the heart-approved original is #1, and
 * new variants join ONLY on the owner's grade. Each visit advances to
 * the next collage in the set (a per-device counter), so a returning
 * visitor meets a different moment of the same world. The wordmark,
 * the subtitle, the door and the six portrait faces (the quality bar)
 * are shared by every variant; what changes is the moment: the
 * panorama, the wide tiles, the strip, and which races stand forward.
 * ?collage=<n> pins a variant (owner grading / QA).
 */

type CollageVariant = {
  id: string;
  /** Held OUT of the live rotation until the owner approves this variant.
   *  Its definition and assets stay in the file; clearing this flag is
   *  the one-line admission when he does. */
  held?: boolean;
  hero: string;
  /** Portrait master for portrait screens (Wave 4 repaint, Nov 9 2026):
   *  the landscape plate object-cover-crops to a sliver on a phone held
   *  upright, so the portrait cut carries the same moment recomposed
   *  tall. Absent = the landscape plate serves every screen. */
  heroPortrait?: string;
  heroAlt: string;
  /** The six portraits, in the order this variant arrays them. */
  faces: readonly { src: string; name: string }[];
  tileA: { src: string; alt: string };
  tileB: { src: string; alt: string };
  strip: { src: string; alt: string };
};

const FACE = {
  gray: { src: "/art/landing/collage/face-gray.webp", name: "Gray" },
  nephilim: { src: "/art/landing/collage/face-nephilim.webp", name: "Nephilim" },
  draconian: { src: "/art/landing/collage/face-draconian.webp", name: "Draconian" },
  anunnaki: { src: "/art/landing/collage/face-anunnaki.webp", name: "Anunnaki" },
  ashtar: { src: "/art/landing/collage/face-ashtar.webp", name: "Ashtar" },
  watcher: { src: "/art/landing/collage/face-watcher.webp", name: "Watcher" },
} as const;

const COLLAGE_VARIANTS: readonly CollageVariant[] = [
  {
    // #1 — THE SHATTERED WORLD (owner heart-approved, Oct 25 2026).
    id: "shattered-world",
    hero: "/art/landing/hero-shatterlands.webp",
    heroPortrait: "/art/landing/hero-shatterlands-portrait.webp",
    heroAlt: "",
    faces: [FACE.gray, FACE.nephilim, FACE.draconian, FACE.anunnaki, FACE.ashtar, FACE.watcher],
    tileA: { src: "/art/landing/collage/tile-battle.webp", alt: "A beachhead assault — troops storm a burning wall under dropships" },
    tileB: { src: "/art/landing/collage/tile-races.webp", alt: "A Draconian, a Gray and a Watcher stand over the burning world" },
    strip: { src: "/art/landing/collage/tile-forge.webp", alt: "The Forge Hall — a furnace heart pouring fire" },
  },
  {
    // #2 — THE FLEET ASCENDANT: the war from orbit — the fleet, the
    // star map a commander picks a world from, the yards that build it.
    // APPROVED Oct 26 2026 (~23:58) after its star-map globe was
    // repainted: the first tile read as Earth, and Earth never appears
    // in this game's art — the shipped tile carries invented
    // landmasses (broken polar ring continent, fractured archipelagos).
    id: "fleet-ascendant",
    hero: "/art/landing/collage-v2/hero-fleet.webp",
    heroAlt: "",
    faces: [FACE.watcher, FACE.ashtar, FACE.gray, FACE.draconian, FACE.nephilim, FACE.anunnaki],
    tileA: { src: "/art/landing/collage-v2/tile-fleetbattle.webp", alt: "Capital ships trade broadsides before a burning jump gate and a shattered moon" },
    tileB: { src: "/art/landing/collage-v2/tile-starmap.webp", alt: "A holographic globe and its sister worlds turning on the war-room table" },
    strip: { src: "/art/landing/collage-v2/strip-shipyard.webp", alt: "An orbital shipyard — a capital ship abuilding over a golden-teal world" },
  },
  {
    // #3 — FIRST BOOTS: the beachhead at dawn, from the satellite's
    // eye down to the heroes standing in the sand before the door.
    id: "first-boots",
    hero: "/art/landing/collage-v3/hero-beachhead.webp",
    heroAlt: "",
    faces: [FACE.draconian, FACE.anunnaki, FACE.nephilim, FACE.watcher, FACE.gray, FACE.ashtar],
    tileA: { src: "/art/landing/collage-v3/tile-assault.webp", alt: "A spear-hero leads the charge between chaingun turrets at dawn" },
    tileB: { src: "/art/landing/collage-v3/tile-heroes.webp", alt: "A Draconian, a Gray and a winged Ashtar stand before the command door and a landed hauler" },
    strip: { src: "/art/landing/collage-v3/strip-forwardbase.webp", alt: "A forward base at dawn — domes, haulers and the great door of the command center" },
  },
] as const;

/**
 * THE ACTIVE ROTATION — the variants a visitor can actually meet.
 * COLLAGE_VARIANTS above is the full catalogue (definitions + assets
 * for every built variant); a variant marked `held` is NOT in the
 * rotation and no pin or counter step can land on it. Admitting a
 * held variant later = clearing its `held` flag. One line.
 * Current state (Oct 26 2026): all three variants are owner-approved
 * and active — nothing is held.
 */
const ROTATION_VARIANTS: readonly CollageVariant[] = COLLAGE_VARIANTS.filter((v) => !v.held);

/**
 * Rotation: each landing visit advances one step through the ACTIVE
 * set (per-device counter in localStorage). ?collage=<1-based n> pins
 * a variant of the active set for the owner's grade and QA; anything
 * unreadable (or beyond the active set) falls back to the rotation —
 * #1, the approved original, is always a safe door.
 */
function pickVariantIndex(): number {
  try {
    const pin = new URLSearchParams(window.location.search).get("collage");
    if (pin) {
      const n = Number.parseInt(pin, 10);
      if (Number.isFinite(n) && n >= 1 && n <= ROTATION_VARIANTS.length) return n - 1;
    }
    const seen = Number.parseInt(localStorage.getItem("unbound.collageSeen") || "0", 10) || 0;
    localStorage.setItem("unbound.collageSeen", String(seen + 1));
    return seen % ROTATION_VARIANTS.length;
  } catch {
    return 0;
  }
}

/** Embers: x (% across), size (px), rise duration (s), delay (s), sway (px). */
const EMBERS = [
  { x: 6, s: 5, d: 11, delay: 0, sway: 26 },
  { x: 14, s: 3, d: 14, delay: 3.5, sway: -18 },
  { x: 23, s: 6, d: 12, delay: 6, sway: 20 },
  { x: 34, s: 3, d: 15, delay: 1.5, sway: -24 },
  { x: 44, s: 4, d: 10.5, delay: 5, sway: 16 },
  { x: 53, s: 3, d: 13.5, delay: 8, sway: -14 },
  { x: 61, s: 5, d: 11.5, delay: 2.5, sway: 22 },
  { x: 70, s: 3, d: 14.5, delay: 7, sway: -20 },
  { x: 79, s: 4, d: 10, delay: 4, sway: 15 },
  { x: 87, s: 6, d: 12.5, delay: 9, sway: -26 },
  { x: 93, s: 3, d: 13, delay: 5.5, sway: 18 },
  { x: 48, s: 2.5, d: 16, delay: 10, sway: -12 },
] as const;

const COLLAGE_CSS = `
  @keyframes collage-drift-a {
    from { transform: translate3d(-1.6%, -0.7%, 0) scale(1.11); }
    to   { transform: translate3d(1.6%, 0.9%, 0) scale(1.15); }
  }
  @keyframes collage-drift-b {
    from { transform: translate3d(0.5%, 0.3%, 0); }
    to   { transform: translate3d(-0.5%, -0.3%, 0); }
  }
  @keyframes collage-breathe {
    from { transform: scale(1.01); }
    to   { transform: scale(1.07); }
  }
  @keyframes collage-glow {
    from { opacity: 0.5; transform: scale(1); }
    to   { opacity: 0.9; transform: scale(1.07); }
  }
  @keyframes collage-ember {
    0%   { transform: translate3d(0, 0, 0); opacity: 0; }
    10%  { opacity: 0.95; }
    82%  { opacity: 0.65; }
    100% { transform: translate3d(var(--sway, 16px), -110vh, 0); opacity: 0; }
  }
  @keyframes collage-rise {
    from { opacity: 0; transform: translateY(16px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes collage-enter {
    0%, 100% { box-shadow: 0 0 30px rgba(245, 158, 11, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
    50%      { box-shadow: 0 0 52px rgba(245, 158, 11, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
  }
  .collage-drift-a { animation: collage-drift-a 30s ease-in-out infinite alternate; }
  .collage-drift-b { animation: collage-drift-b 36s ease-in-out infinite alternate; }
  .collage-breathe { animation: collage-breathe 19s ease-in-out infinite alternate; }
  .collage-glow { animation: collage-glow 7s ease-in-out infinite alternate; }
  .collage-ember {
    background: radial-gradient(circle, rgba(255, 222, 150, 0.95) 0%, rgba(245, 158, 11, 0.4) 55%, rgba(245, 158, 11, 0) 72%);
    animation-name: collage-ember;
    animation-timing-function: ease-in-out;
    animation-iteration-count: infinite;
    will-change: transform, opacity;
  }
  .collage-rise { animation: collage-rise 0.9s cubic-bezier(0.22, 0.8, 0.32, 1) both; }
  .collage-enter { animation: collage-enter 3.2s ease-in-out infinite; }
  .collage-px { transition: transform 0.45s cubic-bezier(0.22, 0.8, 0.32, 1); will-change: transform; }
  @media (prefers-reduced-motion: reduce) {
    .collage-drift-a, .collage-drift-b, .collage-breathe, .collage-glow,
    .collage-ember, .collage-rise, .collage-enter { animation: none !important; }
  }
`;

export default function LandingCollage({
  t,
  onEnter,
}: {
  t: (k: string, d: string) => string;
  onEnter: () => void;
}) {
  // The gate is server-rendered (no window, no localStorage there), so
  // the rotation pick resolves on the client at mount: first paint is
  // always #1 — the approved original — and the picked variant's art
  // swaps in as it loads, before the visitor has taken anything in.
  const [variantIdx, setVariantIdx] = useState(0);
  useEffect(() => {
    setVariantIdx(pickVariantIndex());
  }, []);
  const variant = ROTATION_VARIANTS[variantIdx];
  const heroPx = useRef<HTMLDivElement | null>(null);
  const midPx = useRef<HTMLDivElement | null>(null);
  const topPx = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef(0);

  // Gentle parallax: the layers lean a few px toward the pointer, each at
  // its own depth — rAF-throttled, written straight to the DOM (no React
  // re-render), and eased by the .collage-px transition.
  const lean = (nx: number, ny: number) => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (heroPx.current) heroPx.current.style.transform = `translate3d(${nx * -6}px, ${ny * -4}px, 0)`;
      if (midPx.current) midPx.current.style.transform = `translate3d(${nx * 7}px, ${ny * 5}px, 0)`;
      if (topPx.current) topPx.current.style.transform = `translate3d(${nx * 11}px, ${ny * 7}px, 0)`;
    });
  };

  // SHRINK-TO-FIT (owner ruling, Nov 13 2026): the landing is KEPT —
  // and the WHOLE composition must fit any screen. The column's natural
  // height (~840px at the desktop layout) overflows a short viewport
  // (his HP laptop at ~640px usable): the root clips overflow and never
  // scrolls, so the Enter door sat off-screen, unreachable. The fix is
  // a measured, uniform scale on the content column ONLY: when the
  // natural height exceeds the screen, the column scales down about
  // its top-center until it fits — the art is never squashed or
  // re-cropped, the hero/embers/footer stay full-bleed, and wherever
  // the composition already fits the scale is 1 and the approved
  // design stands bit-for-bit. (Transforms do not affect scrollHeight,
  // so the measure stays the true natural height across refits.)
  const rootRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const fitRafRef = useRef(0);
  const fitToScreen = useCallback(() => {
    cancelAnimationFrame(fitRafRef.current);
    fitRafRef.current = requestAnimationFrame(() => {
      const root = rootRef.current;
      const content = contentRef.current;
      if (!root || !content) return;
      const avail = root.clientHeight;
      const natural = content.scrollHeight;
      if (!avail || !natural) return;
      const s = natural > avail ? avail / natural : 1;
      content.style.transformOrigin = "50% 0";
      content.style.transform = s < 1 ? `scale(${s})` : "";
    });
  }, []);
  useEffect(() => {
    fitToScreen();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fitToScreen) : null;
    if (ro && rootRef.current) ro.observe(rootRef.current);
    window.addEventListener("resize", fitToScreen);
    window.addEventListener("load", fitToScreen);
    document.fonts?.ready.then(fitToScreen).catch(() => {});
    return () => {
      cancelAnimationFrame(fitRafRef.current);
      ro?.disconnect();
      window.removeEventListener("resize", fitToScreen);
      window.removeEventListener("load", fitToScreen);
    };
  }, [fitToScreen, variantIdx]);

  return (
    <div
      ref={rootRef}
      data-testid="landing-collage"
      data-variant={variant.id}
      className="fixed inset-0 z-50 overflow-hidden bg-[#0a0616] text-zinc-100"
      onPointerMove={(e) => {
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        lean((e.clientX / w) * 2 - 1, (e.clientY / h) * 2 - 1);
      }}
      onPointerLeave={() => lean(0, 0)}
    >
      <style>{COLLAGE_CSS}</style>

      {/* LAYER 0 — this variant's panorama, drifting like weather. */}
      <div ref={heroPx} className="collage-px absolute -inset-3">
        <div data-testid="landing-hero" className="absolute inset-0 overflow-hidden">
          {variant.heroPortrait ? (
            <picture>
              <source media="(orientation: portrait)" srcSet={variant.heroPortrait} />
              <img
                src={variant.hero}
                alt={variant.heroAlt}
                draggable={false}
                className="collage-drift-a h-full w-full object-cover"
              />
            </picture>
          ) : (
            <img
              src={variant.hero}
              alt={variant.heroAlt}
              draggable={false}
              className="collage-drift-a h-full w-full object-cover"
            />
          )}
        </div>
        {/* legibility scrims — the art stays, the type stays readable */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#150a2c]/60 via-transparent to-[#07040f]/90" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_42%_at_50%_16%,rgba(10,4,24,0.42),transparent_70%)]" />
      </div>

      {/* EMBERS — fire on the wind, over the art, under the type. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            className="collage-ember absolute -bottom-[4vh] rounded-full"
            style={
              {
                left: `${e.x}%`,
                width: `${e.s}px`,
                height: `${e.s}px`,
                animationDuration: `${e.d}s`,
                animationDelay: `${e.delay}s`,
                "--sway": `${e.sway}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* CONTENT — the lockup, the faces, the war, the forge, the door. */}
      <div ref={contentRef} className="relative z-10 mx-auto flex h-full w-full max-w-3xl flex-col items-center px-3 pb-12 pt-4 sm:pt-7">
        {/* THE NAME — the full title: The Unbound, large; Shatterlands, its line. */}
        <div ref={topPx} className="collage-px relative flex flex-col items-center">
          <div
            aria-hidden="true"
            className="collage-glow absolute left-1/2 top-1/2 h-[130%] w-[115%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.34),rgba(251,191,36,0.07)_55%,transparent_72%)]"
          />
          <button
            type="button"
            onClick={onEnter}
            aria-label={t("intro.enter", "Enter The Unbound")}
            className="collage-rise relative block min-h-[44px]"
          >
            <img
              src="/art/landing/collage/title-alpha.webp"
              alt="The Unbound"
              draggable={false}
              onLoad={fitToScreen}
              className="w-[86vw] max-w-[540px] drop-shadow-[0_0_28px_rgba(251,191,36,0.35)]"
            />
          </button>
          <p
            data-testid="landing-subtitle"
            className="collage-rise bg-gradient-to-b from-amber-100 via-amber-300 to-amber-600 bg-clip-text pl-[0.42em] text-[clamp(19px,5.6vw,32px)] font-black uppercase leading-none tracking-[0.42em] text-transparent drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]"
            style={{ animationDelay: "120ms" }}
          >
            {t("intro.subtitle", "Shatterlands")}
          </p>
          <p
            data-testid="landing-kicker"
            className="collage-rise mt-2.5 text-[11px] font-semibold uppercase tracking-[0.38em] text-amber-100/85"
            style={{ animationDelay: "200ms" }}
          >
            {t("intro.kicker", "A saga that feeds itself")}
          </p>
        </div>

        {/* THE SIX RACES — the portrait set, the house quality bar. */}
        <div ref={midPx} className="collage-px relative z-10 mt-4 w-full sm:mt-6">
          <div className="collage-drift-b">
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2">
              {variant.faces.map((f, i) => (
                <figure
                  key={f.name}
                  data-testid="landing-race-tile"
                  className="collage-rise relative overflow-hidden rounded-lg border border-amber-100/30 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
                  style={{ animationDelay: `${260 + i * 70}ms` }}
                >
                  <img
                    src={f.src}
                    alt={f.name}
                    draggable={false}
                    className="collage-breathe aspect-square w-full object-cover"
                    style={{ animationDuration: `${17 + i * 2.3}s`, animationDelay: `${i * 1.15}s` }}
                  />
                </figure>
              ))}
            </div>

            {/* THE TWO WIDE TILES — this variant's moments of the war. */}
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:mt-2 sm:gap-2">
              <figure
                data-testid="landing-wide-tile"
                className="collage-rise relative overflow-hidden rounded-lg border border-amber-100/30 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
                style={{ animationDelay: "720ms" }}
              >
                <img
                  src={variant.tileA.src}
                  alt={variant.tileA.alt}
                  draggable={false}
                  className="collage-breathe aspect-[16/10] w-full object-cover"
                  style={{ animationDuration: "21s" }}
                />
              </figure>
              <figure
                data-testid="landing-wide-tile"
                className="collage-rise relative overflow-hidden rounded-lg border border-amber-100/30 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
                style={{ animationDelay: "790ms" }}
              >
                <img
                  src={variant.tileB.src}
                  alt={variant.tileB.alt}
                  draggable={false}
                  className="collage-breathe aspect-[16/10] w-full object-cover"
                  style={{ animationDuration: "24s", animationDelay: "1.4s" }}
                />
              </figure>
            </div>

            {/* THE STRIP — the wide world-band under the tiles. */}
            <figure
              data-testid="landing-wide-tile"
              className="collage-rise relative mt-1.5 overflow-hidden rounded-lg border border-amber-100/30 shadow-[0_12px_32px_rgba(0,0,0,0.6)] sm:mt-2"
              style={{ animationDelay: "860ms" }}
            >
              <img
                src={variant.strip.src}
                alt={variant.strip.alt}
                draggable={false}
                className="collage-breathe h-14 w-full object-cover sm:h-[4.5rem]"
                style={{ animationDuration: "26s", animationDelay: "0.7s" }}
              />
            </figure>
          </div>
        </div>

        {/* THE DOOR IN. */}
        <div className="collage-rise relative z-10 mt-auto flex w-full flex-col items-center pt-3" style={{ animationDelay: "950ms" }}>
          <button
            type="button"
            data-testid="landing-enter"
            onClick={onEnter}
            className="collage-enter flex min-h-[56px] w-full max-w-md items-center justify-center rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 px-8 text-base font-black uppercase tracking-[0.3em] text-[#241100]"
          >
            {t("intro.tapToEnter", "Tap to enter")}
          </button>
        </div>
      </div>

      {/* The quiet bottom line — © rides the scene's bottom edge. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 to-transparent">
        <SiteFooter className="pointer-events-none text-zinc-400" />
      </div>
    </div>
  );
}
