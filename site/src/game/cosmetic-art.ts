// ===========================================================================
// COSMETIC ART — the ONE table every show surface reads (skin-show build,
// Nov 15 2026; owner order Nov 13 2026 23:03: Chronicle cosmetics were
// SOLD in the store but rendered NOWHERE in the game).
//
// Before this module the only picture seam was a local, EMPTY table in
// StorefrontOverlay — and even that only fed the store's own rows. This
// module is the shared seam: the store shelf, the colony public face,
// the Cradle's facade band, the arena showroom, and the ground (flagpole
// + buggy whip banner) all read art from HERE, keyed by cosmetic id, so
// a piece can never show in one place and vanish in another.
//
// An id absent from the table has NO art yet — surfaces fall back to
// their standing presentation (slot icon, race art, no flag) and never
// fake a picture. The art files live under public/art/cosmetics/.
// ===========================================================================

import type { CosmeticSlot, EntitlementsState } from "./types";

/** Cosmetic id → art path. Filled by the cosmetic art batch (Nov 15
 *  2026): wave-1 surface pieces first (the ones buyable / deed-earnable
 *  today), then the season banners. Slots with no surface in this build
 *  (sigil frames, shrine motifs, palettes) carry no art yet — named in
 *  the crew report, never silently implied. */
export const COSMETIC_ART: Record<string, string> = {
  // ---- banners (flagpole · whip antenna · public face · showroom) ----
  "the-long-vigil": "/art/cosmetics/the-long-vigil.webp",
  "star-atlas-cloth": "/art/cosmetics/star-atlas-cloth.webp",
  "frontier-banner": "/art/cosmetics/frontier-banner.webp",
  "s0-banner-shatterline": "/art/cosmetics/s0-banner-shatterline.webp",
  "s0-banner-ashenveil": "/art/cosmetics/s0-banner-ashenveil.webp",
  "s0-banner-longlight": "/art/cosmetics/s0-banner-longlight.webp",
  "s0-banner-archive": "/art/cosmetics/s0-banner-archive.webp",
  "s0-banner-sunderedfield": "/art/cosmetics/s0-banner-sunderedfield.webp",
  "s0-banner-shatterlands": "/art/cosmetics/s0-banner-shatterlands.webp",
  // ---- cradle facades (Cradle band · public face · showroom) ----
  "the-observatory-hull": "/art/cosmetics/the-observatory-hull.webp",
  "basalt-citadel": "/art/cosmetics/basalt-citadel.webp",
  "scaffold-bastion": "/art/cosmetics/scaffold-bastion.webp",
  "cleansed-hull": "/art/cosmetics/cleansed-hull.webp",
  // ---- leader garb (showroom stand · public face · showcase) ----
  "the-archivists-duster": "/art/cosmetics/the-archivists-duster.webp",
  "the-visionarys-robes": "/art/cosmetics/the-visionarys-robes.webp",
  // ---- vehicle trim (showroom · showcase; the ground reads the
  //      palette below, the art is the shelf/showroom face) ----
  "emberline": "/art/cosmetics/emberline.webp",
  "wardens-livery": "/art/cosmetics/wardens-livery.webp",
};

/** The art path for a cosmetic id, or null when no art exists yet. */
export function cosmeticArtUrl(id: string | null | undefined): string | null {
  if (!id) return null;
  return COSMETIC_ART[id] ?? null;
}

/** The cosmetic id equipped in a slot, or null. Reads the server's own
 *  truth (entitlements.equips) — ownership + equips are server state;
 *  this is only the read. */
export function equippedCosmeticId(
  entitlements: Pick<EntitlementsState, "equips"> | null | undefined,
  slot: CosmeticSlot,
): string | null {
  const id = entitlements?.equips?.[slot];
  return typeof id === "string" && id.length > 0 ? id : null;
}

/** The ART for the cosmetic equipped in a slot, or null when the slot
 *  is empty or its piece has no art yet. */
export function equippedCosmeticArt(
  entitlements: Pick<EntitlementsState, "equips"> | null | undefined,
  slot: CosmeticSlot,
): string | null {
  return cosmeticArtUrl(equippedCosmeticId(entitlements, slot));
}

/** What of a colony's dress crosses the wire on the census: the three
 *  SHOWCASE slots a visitor can see — facade, banner, leader garb — as
 *  cosmetic IDS only. Looks, never numbers: no store, no strength, no
 *  headcount (satellite honesty). Absent slots are omitted, never
 *  nulled, so an older reader sees exactly the fields it knows. */
export interface ColonyShowcase {
  facade?: string;
  banner?: string;
  garb?: string;
}

export function showcaseOf(
  entitlements: Pick<EntitlementsState, "equips"> | null | undefined,
): ColonyShowcase | undefined {
  const facade = equippedCosmeticId(entitlements, "cradleFacade");
  const banner = equippedCosmeticId(entitlements, "banner");
  const garb = equippedCosmeticId(entitlements, "leaderGarb");
  if (!facade && !banner && !garb) return undefined;
  const out: ColonyShowcase = {};
  if (facade) out.facade = facade;
  if (banner) out.banner = banner;
  if (garb) out.garb = garb;
  return out;
}

/** Vehicle trim as the GROUND reads it: a palette, not a picture. The
 *  trim's accent stripe + lamp colour painted onto the standing vehicle
 *  figure — the colours ARE the trim (the catalogue's own words:
 *  "Ember-orange racing trim + lamp pattern"). A trim with no palette
 *  here paints nothing on the ground; its art still shows in the
 *  showroom and the showcase. */
export interface TrimPalette {
  stripe: string;
  lamp: string;
}

export const TRIM_PALETTES: Record<string, TrimPalette> = {
  "emberline": { stripe: "#ff7a26", lamp: "#ffb066" },
  "wardens-livery": { stripe: "#c8b280", lamp: "#ffe9b0" },
  "s0-trim-chorusglass": { stripe: "#7fe7d2", lamp: "#bafff1" },
  "s0-trim-lanternline": { stripe: "#ffd166", lamp: "#fff0b3" },
  "s0-trim-dustfall": { stripe: "#b08954", lamp: "#e8c890" },
};

export function trimPalette(id: string | null | undefined): TrimPalette | null {
  if (!id) return null;
  return TRIM_PALETTES[id] ?? null;
}
