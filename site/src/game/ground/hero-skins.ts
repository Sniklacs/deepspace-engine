// ============================================================================
// HERO BODY SKINS — the painted full-body art a hero WEARS on the ground
// (hero skin proof, Oct 25 2026; design/hero-skin-proof.md).
//
// THE SEAM: GroundView's figure resolves through figureSkinCanvas() —
// one procedural figure for every hero. This registry is the door the
// seam was built for: hero id → painted body art (full body, alpha cut,
// feet on the bottom edge, crown at the top — the billboard spec from
// ground-model.ts). A hero with no entry here keeps the procedural
// figure, unchanged. A hero WITH art wears it in the ground game in
// both the unarmed and armed states — the painted combat skin carries
// its own weapon in the art.
//
// A SKIN IS FRONT AND BACK (owner law, Oct 25 2026): "you won't see
// it from the front ever, but another player staring him in the eye is
// going to be staring straight at him." Every registered hero carries
// BOTH views — the back (the third-person view of your own hero) and
// the front (the opponent's view). The seam picks by facing: a hero
// rendered facing the camera wears the front; facing away, the back.
// A missing facing resolves null here and the seam falls back to the
// procedural figure — a back-only skin is half a skin, and half a skin
// never pretends to be whole by wearing its back to someone's face.
//
// Art lives at public/art/heroes/bodies/ (the body-art home; the card
// portraits in public/art/heroes/ are a different thing — scenery
// portraits that cannot stand on a field).
// ============================================================================

/** Which face of a skin a render wears: the figure's back (seen from
 *  behind — your own hero in third person) or its front (seen face-on
 *  — the opponent staring at him). */
export type HeroFacing = "back" | "front";

/** One hero's body art: both views of the same kit. `front` is typed
 *  optional only so a registration can be written down before its
 *  front is painted — the registry tests pin that every SHIPPED entry
 *  carries both (the front law); the seam treats a missing front as
 *  no art for that facing, never as permission to wear the back. */
export interface HeroBodyArt {
  back: string;
  front?: string;
}

/** A resolved body skin: one canvas + its width/height aspect — the
 *  same shape the GroundView figure seam consumes. */
export interface HeroBodySkin {
  canvas: HTMLCanvasElement;
  aspect: number;
}

/** Hero id → body art (front + back). The beachhead three today:
 *  Ohya (the proof) + Vesper + Mahaway (owner ruling, Oct 26 2026).
 *  Every future skin is one entry here plus its two WebPs beside
 *  these. */
export const HERO_BODY_ART: Readonly<Record<string, HeroBodyArt>> = {
  ohya: {
    back: "/art/heroes/bodies/hero-ohya-body.webp",
    front: "/art/heroes/bodies/hero-ohya-front.webp",
  },
  "vesper-syllabus": {
    back: "/art/heroes/bodies/hero-vesper-syllabus-body.webp",
    front: "/art/heroes/bodies/hero-vesper-syllabus-front.webp",
  },
  mahaway: {
    back: "/art/heroes/bodies/hero-mahaway-body.webp",
    front: "/art/heroes/bodies/hero-mahaway-front.webp",
  },
};

/** The body art path for a hero's facing, or null when the hero has
 *  no art for that facing (the common case — the procedural figure is
 *  the default skin). Defaults to the back, the view the ground game
 *  has always worn. */
export function heroBodyArtSrc(
  heroId: string | null | undefined,
  facing: HeroFacing = "back",
): string | null {
  if (!heroId) return null;
  const art = HERO_BODY_ART[heroId];
  if (!art) return null;
  return facing === "front" ? (art.front ?? null) : art.back;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImageOnce(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src);
  if (!p) {
    p = (async () => {
      const first = await loadImageOnce(src);
      if (first) return first;
      // One retry after a breath — a transient delivery hiccup
      // must not cost the hero his skin.
      await new Promise((r) => setTimeout(r, 1200));
      const second = await loadImageOnce(src);
      if (!second) {
        // FAILURE IS NOT CACHED (hud fix, Nov 22 2026): the old
        // cache kept the failed promise for the whole session —
        // one dropped load on a faltering launch poisoned the
        // facing forever, and the seam's both-facings gate then
        // dropped the WHOLE skin: the hero stood in the procedural
        // figure while his painted art stood ready in the
        // registry. Evict the failure, so the next mount (the
        // next ground, the seam's own retry) tries the wire again.
        imageCache.delete(src);
      }
      return second;
    })();
    imageCache.set(src, p);
  }
  return p;
}

/** Load a hero's painted body skin for one facing as a fresh canvas
 *  (the caller may weather it in place — texturizeFigure — without
 *  touching the cache). Resolves null when the hero has no art for
 *  that facing or the art fails to load: the caller falls back to the
 *  procedural figure, exactly the fallback bakeHeroFigure documents.
 *  Never throws. */
export async function heroBodySkin(
  heroId: string | null | undefined,
  facing: HeroFacing = "back",
): Promise<HeroBodySkin | null> {
  const src = heroBodyArtSrc(heroId, facing);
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
