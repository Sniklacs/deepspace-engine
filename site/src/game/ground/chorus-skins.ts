// ============================================================================
// CHORUS BODY SKINS — the painted full-body art a Chorus construct
// WEARS on the ground (Chorus skins pass, Nov 1 2026; the ground-skins
// v2 round's honest remainder: the player's troops and heroes wore
// painted bodies while the enemy they fought was still the code-drawn
// canvas hull — two art standards in the same fight frame).
//
// THE GAP THIS CLOSES: before this registry, every Chorus body on the
// ground resolved to GroundView's chorusSkinCanvas — one procedural
// canvas per kind (flat fills + noise, enriched in v2 with seams,
// rivets and signature gear, but never painted, and never framed in a
// drive). Now a Chorus member resolves through the same door the
// troops use (troop-skins.ts): kind + facing → painted body art (full
// body, alpha cut, feet on the bottom edge, crown at the top — the
// billboard spec). The procedural canvas stays as the fallback for
// "art not loaded yet / failed to load" — never as the standard.
//
// A SKIN IS FRONT AND BACK (owner law, Oct 25 2026) — the seam picks
// by facing exactly as the troop seam does: a construct facing the
// camera wears its front; turned away, its back. The Chorus is one
// enemy across every world, so the registry keys on KIND alone (no
// race axis): the machine that became a virus (owner lore) wears the
// same corroded gunmetal on every shore — angular plate, rust seams,
// ONE red optic band where a face would be, a red heart-light in the
// chest, and each kind's signature gear readable at distance (the
// bulwark's shield plate, the reaver's blade arm, the longeye's long
// rifle, the warden's emitter mast, the thunder's twin cannons).
//
// SHIPPED: all five kinds the ground scene fields (bulwark / reaver /
// longeye / warden / thunder). The first fight's squad fields only
// bulwark / reaver / longeye (ground-fight.ts CHORUS_SQUAD); warden
// and thunder are painted and registered for the day the patrols
// field them — the renderer and FIGURE_METRICS already know them.
// ============================================================================

import type { TroopType } from "../war/troops";
import type { HeroBodySkin, HeroFacing } from "./hero-skins";

export type { HeroFacing as ChorusFacing } from "./hero-skins";

/** One Chorus kind's body art: both views of the same machine.
 *  `front` is typed optional only so a registration can be written
 *  down before its front is painted — the registry tests pin that
 *  every SHIPPED entry carries both (the front law); the seam treats
 *  a missing front as no art for that facing. */
export interface ChorusBodyArt {
  back: string;
  front?: string;
}

/** Kind → body art. One Chorus for every world: no race axis. */
export const CHORUS_BODY_ART: Readonly<
  Partial<Record<TroopType, ChorusBodyArt>>
> = {
  bulwark: {
    back: "/art/chorus/bodies/bulwark-back.webp",
    front: "/art/chorus/bodies/bulwark-front.webp",
  },
  reaver: {
    back: "/art/chorus/bodies/reaver-back.webp",
    front: "/art/chorus/bodies/reaver-front.webp",
  },
  longeye: {
    back: "/art/chorus/bodies/longeye-back.webp",
    front: "/art/chorus/bodies/longeye-front.webp",
  },
  warden: {
    back: "/art/chorus/bodies/warden-back.webp",
    front: "/art/chorus/bodies/warden-front.webp",
  },
  thunder: {
    back: "/art/chorus/bodies/thunder-back.webp",
    front: "/art/chorus/bodies/thunder-front.webp",
  },
};

/** The body art path for a Chorus kind + facing, or null when no art
 *  exists for that combination. Defaults to the back, the view the
 *  ground game has always worn. */
export function chorusBodyArtSrc(
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): string | null {
  if (!kind) return null;
  const art = CHORUS_BODY_ART[kind as TroopType];
  if (!art) return null;
  return facing === "front" ? (art.front ?? null) : art.back;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

/** Load a Chorus kind's painted body skin for one facing as a fresh
 *  canvas (the caller may weather it in place — texturizeFigure —
 *  without touching the cache). Resolves null when no art exists for
 *  that kind/facing or the art fails to load: the caller falls back
 *  to the procedural canvas. Never throws. */
export async function chorusBodySkin(
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = chorusBodyArtSrc(kind, facing);
  if (!src) return null;
  const img = await loadImage(src);
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.drawImage(img, 0, 0);
  return { canvas, aspect: canvas.width / canvas.height };
}
