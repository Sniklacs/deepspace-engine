// ============================================================================
// TROOP BODY SKINS — the painted full-body art a ground troop WEARS on
// the beachhead (ground skins v2, Oct 31 2026; Hans's walk verdict the
// same night: the ground troops showed him no improved skins at all).
//
// THE GAP THIS CLOSES: before this registry, every player figure on the
// ground — every party member, every staged troop — resolved to ONE
// procedural canvas (GroundView's figureSkinCanvas): the same cloaked
// figure repeated, no kind, no race, no facing. The Chorus (the enemy)
// had per-kind canvases; the player's own troops had nothing. Now a
// troop resolves through the same door the heroes use (hero-skins.ts):
// race + kind + facing → painted body art (full body, alpha cut, feet
// on the bottom edge, crown at the top — the billboard spec).
//
// A SKIN IS FRONT AND BACK (owner law, Oct 25 2026) — the seam picks by
// facing exactly as the hero seam does: facing the camera wears the
// front; facing away, the back. A race/kind with no entry resolves
// null and the figure keeps the procedural canvas — never a wrong
// race's skin, never a back worn to someone's face.
//
// SHIPPED: draconians, all five kinds (bulwark / reaver / longeye /
// thunder / warden), painted in the race's soul — black basalt plate,
// ember lava-crack seams, horned helms, wings and tails — kind kit
// readable at gameplay distance (the bulwark's tower shield, the
// longeye's long rifle, the warden's dome-emitter rig, the thunder's
// twin siege cannons). Other races arrive as art-only additions here.
// ============================================================================

import type { TroopType } from "../war/troops";
import type { HeroBodySkin, HeroFacing } from "./hero-skins";

export type { HeroFacing as TroopFacing } from "./hero-skins";

/** One troop kind's body art: both views of the same kit. `front` is
 *  typed optional only so a registration can be written down before
 *  its front is painted — the registry tests pin that every SHIPPED
 *  entry carries both (the front law); the seam treats a missing
 *  front as no art for that facing. */
export interface TroopBodyArt {
  back: string;
  front?: string;
}

/** Race id → kind → body art. The race ids are the world's raceLock
 *  values (draconians / watchers / grays / ashtar / anunnaki /
 *  nephilim), the same ids the unit-sprite library uses. */
export const TROOP_BODY_ART: Readonly<
  Record<string, Partial<Record<TroopType, TroopBodyArt>>>
> = {
  draconians: {
    bulwark: {
      back: "/art/troops/bodies/draconians/bulwark-back.webp",
      front: "/art/troops/bodies/draconians/bulwark-front.webp",
    },
    reaver: {
      back: "/art/troops/bodies/draconians/reaver-back.webp",
      front: "/art/troops/bodies/draconians/reaver-front.webp",
    },
    longeye: {
      back: "/art/troops/bodies/draconians/longeye-back.webp",
      front: "/art/troops/bodies/draconians/longeye-front.webp",
    },
    thunder: {
      back: "/art/troops/bodies/draconians/thunder-back.webp",
      front: "/art/troops/bodies/draconians/thunder-front.webp",
    },
    warden: {
      back: "/art/troops/bodies/draconians/warden-back.webp",
      front: "/art/troops/bodies/draconians/warden-front.webp",
    },
  },
};

/** The body art path for a troop's race + kind + facing, or null when
 *  no art exists for that combination (the common case for unshipped
 *  races — the procedural figure is the default skin). Defaults to
 *  the back, the view the ground game has always worn. */
export function troopBodyArtSrc(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): string | null {
  if (!race || !kind) return null;
  const art = TROOP_BODY_ART[race]?.[kind as TroopType];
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

/** Load a troop's painted body skin for one facing as a fresh canvas
 *  (the caller may weather it in place — texturizeFigure — without
 *  touching the cache). Resolves null when no art exists for that
 *  race/kind/facing or the art fails to load: the caller falls back
 *  to the procedural figure. Never throws. */
export async function troopBodySkin(
  race: string | null | undefined,
  kind: TroopType | string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = troopBodyArtSrc(race, kind, facing);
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
