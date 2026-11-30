// ============================================================================
// TROOP FIGURE — the ONE troop-figure resolution every room and the
// camp stand on (Race-Fit interim, Nov 24 2026).
//
// The rooms used to render ROOM_TROOP_CUTS unconditionally: the Lab's
// Draconian figures standing in every race's rooms. The tabs already
// knew better — TroopsTab / FormationBuilder resolve a per-race
// portrait, /art/troops/{race}-{kind}.webp, with a try-race-then-
// fall-back contract. This component carries that exact contract
// into the rooms, from one source (game/rooms-art):
//
//   · Draconians (and the no-race case) → the Lab room cut stands,
//     byte-for-byte the figure the rooms have always worn.
//   · Any other race → its own portrait. A missing file swaps to
//     the generic portrait on error, exactly as the tabs swap —
//     today that is ONE file of thirty: nephilim-reaver.webp, not
//     yet drawn; a Nephilim Reaver stands on the generic portrait
//     until it is, the same treatment TroopsTab gives him.
//
// The portraits are paintings, not cut-outs — they stand as portrait
// figures at the rooms' figure sizes until per-race cut sets are
// drawn (the art-owed road, one race at a time). No other race's
// figure is ever served as a race's own.
// ============================================================================
import { useEffect, useState } from "react";
import type { CSSProperties, Ref } from "react";
import {
  ROOM_TROOP_CUTS,
  TROOP_PORTRAITS_GENERIC,
  troopPortraitUrl,
  type RoomTroopKind,
} from "../game/rooms-art";

export default function TroopFigure({
  kind,
  raceId,
  draconianSrc,
  srcOverride,
  className,
  style,
  alt = "",
  testId,
  ref,
}: {
  kind: RoomTroopKind;
  raceId?: string | null;
  /** The cut that stands where no portrait applies, when it is not
   *  the shared room cut (the Barracks cave fronts, the camp's
   *  Barracks-door warden). Defaults to ROOM_TROOP_CUTS[kind]. */
  draconianSrc?: string;
  /** A verbatim src that outranks the resolution (the Cave Warden's
   *  true back cut, which only the Lab set carries). */
  srcOverride?: string;
  className?: string;
  style?: CSSProperties;
  alt?: string;
  testId?: string;
  /** React 19 ref-as-prop — the Formation flight figure drives its
   *  img's left/top directly for the scuttle animation. */
  ref?: Ref<HTMLImageElement>;
}) {
  const cut = draconianSrc ?? ROOM_TROOP_CUTS[kind];
  const portrait = troopPortraitUrl(kind, raceId);
  const generic = TROOP_PORTRAITS_GENERIC[kind];
  const [src, setSrc] = useState(srcOverride ?? portrait ?? cut);
  // Re-arm when the race (or the standing cut) changes.
  useEffect(() => {
    setSrc(srcOverride ?? portrait ?? cut);
  }, [srcOverride, portrait, cut]);
  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      data-testid={testId}
      className={className}
      style={style}
      onError={() => {
        // The tabs' fallback, exactly: a missing race portrait
        // swaps to the generic portrait — never to another race's.
        if (portrait && src === portrait) setSrc(generic);
      }}
    />
  );
}
