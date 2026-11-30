/**
 * TURRET ART — the canonical kind → artwork map for the 14 Defense
 * Systems turret kinds (turret art wave, Oct 27 2026, Hans's order:
 * "Go get the turret wave going"; the Beam Turret's kind written in
 * Nov 23 2026 so its stamped drawing has its slot).
 *
 * Before this module, a placed turret had no face of its own: the
 * bench and build panels named kinds in text only, and the beachhead
 * map drew one procedural stand-in per kind. Now every kind carries:
 *
 *   · PAINTING — a full painted portrait of the machine (public/art/
 *     turrets/<kind>.webp), shown in the bench, the ground build
 *     panel, and the store's pack cards. Each painting READS its
 *     function (Hans's site-art law): Rocket shows its tubes, the
 *     Longeye is a sensor mast, the Aegis umbrellas a sky.
 *   · SPRITE — a clean-alpha cutout derived from the painting
 *     (public/art/turrets/sprites/<kind>.webp), drawn on the
 *     beachhead wide view where a placed turret stands.
 *
 * Provenance of the set (coordinator-graded against the Chaingun
 * painting + the troop portraits, the house bar):
 *   · Chaingun kept its portrait-bar battery painting.
 *   · Trebuchet took the giant siege-cannon painting (the audit's
 *     probable match, confirmed by eye — muzzle-on siege gun).
 *   · Thunder took the heavy twin-cannon dome painting that had been
 *     mis-filed under the Aegis name (it shows guns, not a shield).
 *   · Flak took the twin skyward AA barrels; Plasma Lance the twin
 *     needle spires; Radar Tower the dish mast.
 *   · Aegis was REPAINTED as what it is — an interceptor/shield grid —
 *     and Rocket, Longeye Post, Supply, EMP, Targeting Array and
 *     Graviton were painted new in the same family.
 *
 * WRECKS (Oct 31 2026, Hans's order: "turrets are obviously going to
 * get destroyed — I want to see a wrecked one so I know that it's
 * actually wrecked"): every kind ALSO carries a destroyed face,
 * derived from its own approved painting — the same machine with
 * kind-true ruin (the Lance's spires snapped and its rings dead, the
 * Thresher's tubes crushed, the Trebuchet's arm broken, the Radar's
 * dish torn), scorched and slumped. Naming: a `wrecks/` subfolder
 * beside the intact art, `-wreck` suffix on the kind stem —
 *   · WRECK PAINTING — public/art/turrets/wrecks/<kind>-wreck.webp
 *   · WRECK SPRITE   — public/art/turrets/wrecks/sprites/<kind>-wreck.webp
 * A renderer draws the wreck face wherever its sim's destroyed
 * verdict holds (battle scene: hp01 <= 0) and the wreck PERSISTS as a
 * husk — it never vanishes and never fires again.
 *
 * This module is data + pure helpers only — no state, no UI.
 */
import type { TurretKind } from "./war/beachheads";
import { TURRET_KINDS } from "./war/beachheads";

/** Kind → its dedicated painting (public path). */
export const TURRET_PAINTINGS: Record<TurretKind, string> = {
  "chaingun": "/art/turrets/chaingun.webp",
  "rocket-turret": "/art/turrets/rocket-turret.webp",
  "longeye-post": "/art/turrets/longeye-post.webp",
  "supply-turret": "/art/turrets/supply-turret.webp",
  "plasma-lance": "/art/turrets/plasma-lance.webp",
  "emp-turret": "/art/turrets/emp-turret.webp",
  "flak-turret": "/art/turrets/flak-turret.webp",
  "thunder-turret": "/art/turrets/thunder-turret.webp",
  "targeting-array": "/art/turrets/targeting-array.webp",
  "aegis-interceptor": "/art/turrets/aegis-interceptor.webp",
  "radar-tower": "/art/turrets/radar-tower.webp",
  // ART GAP (Hans, Nov 26 2026): the Small Radar wears the tower's art family until its own painting is drawn.
  "small-radar": "/art/turrets/small-radar.webp", // the tower's painting, copied — its own face is owed (art gap, checkpoint)
  "graviton-turret": "/art/turrets/graviton-turret.webp",
  "trebuchet": "/art/turrets/trebuchet.webp",
  "beam-turret": "/art/turrets/beam-turret.webp",
};

/** Kind → its clean-alpha ground/battle sprite (public path). */
export const TURRET_SPRITES: Record<TurretKind, string> = {
  "chaingun": "/art/turrets/sprites/chaingun.webp",
  "rocket-turret": "/art/turrets/sprites/rocket-turret.webp",
  "longeye-post": "/art/turrets/sprites/longeye-post.webp",
  "supply-turret": "/art/turrets/sprites/supply-turret.webp",
  "plasma-lance": "/art/turrets/sprites/plasma-lance.webp",
  "emp-turret": "/art/turrets/sprites/emp-turret.webp",
  "flak-turret": "/art/turrets/sprites/flak-turret.webp",
  "thunder-turret": "/art/turrets/sprites/thunder-turret.webp",
  "targeting-array": "/art/turrets/sprites/targeting-array.webp",
  "aegis-interceptor": "/art/turrets/sprites/aegis-interceptor.webp",
  "radar-tower": "/art/turrets/sprites/radar-tower.webp",
  "small-radar": "/art/turrets/sprites/small-radar.webp",
  "graviton-turret": "/art/turrets/sprites/graviton-turret.webp",
  "trebuchet": "/art/turrets/sprites/trebuchet.webp",
  "beam-turret": "/art/turrets/sprites/beam-turret.webp",
};

/** Kind → its WRECKED painting (public path) — the same machine, dead. */
export const TURRET_WRECK_PAINTINGS: Record<TurretKind, string> = {
  "chaingun": "/art/turrets/wrecks/chaingun-wreck.webp",
  "rocket-turret": "/art/turrets/wrecks/rocket-turret-wreck.webp",
  "longeye-post": "/art/turrets/wrecks/longeye-post-wreck.webp",
  "supply-turret": "/art/turrets/wrecks/supply-turret-wreck.webp",
  "plasma-lance": "/art/turrets/wrecks/plasma-lance-wreck.webp",
  "emp-turret": "/art/turrets/wrecks/emp-turret-wreck.webp",
  "flak-turret": "/art/turrets/wrecks/flak-turret-wreck.webp",
  "thunder-turret": "/art/turrets/wrecks/thunder-turret-wreck.webp",
  "targeting-array": "/art/turrets/wrecks/targeting-array-wreck.webp",
  "aegis-interceptor": "/art/turrets/wrecks/aegis-interceptor-wreck.webp",
  "radar-tower": "/art/turrets/wrecks/radar-tower-wreck.webp",
  "small-radar": "/art/turrets/wrecks/small-radar-wreck.webp",
  "graviton-turret": "/art/turrets/wrecks/graviton-turret-wreck.webp",
  "trebuchet": "/art/turrets/wrecks/trebuchet-wreck.webp",
  "beam-turret": "/art/turrets/wrecks/beam-turret-wreck.webp",
};

/** Kind → its WRECKED clean-alpha sprite (public path). */
export const TURRET_WRECK_SPRITES: Record<TurretKind, string> = {
  "chaingun": "/art/turrets/wrecks/sprites/chaingun-wreck.webp",
  "rocket-turret": "/art/turrets/wrecks/sprites/rocket-turret-wreck.webp",
  "longeye-post": "/art/turrets/wrecks/sprites/longeye-post-wreck.webp",
  "supply-turret": "/art/turrets/wrecks/sprites/supply-turret-wreck.webp",
  "plasma-lance": "/art/turrets/wrecks/sprites/plasma-lance-wreck.webp",
  "emp-turret": "/art/turrets/wrecks/sprites/emp-turret-wreck.webp",
  "flak-turret": "/art/turrets/wrecks/sprites/flak-turret-wreck.webp",
  "thunder-turret": "/art/turrets/wrecks/sprites/thunder-turret-wreck.webp",
  "targeting-array": "/art/turrets/wrecks/sprites/targeting-array-wreck.webp",
  "aegis-interceptor": "/art/turrets/wrecks/sprites/aegis-interceptor-wreck.webp",
  "radar-tower": "/art/turrets/wrecks/sprites/radar-tower-wreck.webp",
  "small-radar": "/art/turrets/wrecks/sprites/small-radar-wreck.webp",
  "graviton-turret": "/art/turrets/wrecks/sprites/graviton-turret-wreck.webp",
  "trebuchet": "/art/turrets/wrecks/sprites/trebuchet-wreck.webp",
  "beam-turret": "/art/turrets/wrecks/sprites/beam-turret-wreck.webp",
};

/** The painting for a kind id; unknown ids fall back to the Chaingun. */
export function turretPaintingUrl(kind: string): string {
  return (TURRET_PAINTINGS as Record<string, string>)[kind] ?? TURRET_PAINTINGS.chaingun;
}

/** The sprite for a kind id; unknown ids fall back to the Chaingun. */
export function turretSpriteUrl(kind: string): string {
  return (TURRET_SPRITES as Record<string, string>)[kind] ?? TURRET_SPRITES.chaingun;
}

/** The WRECK painting for a kind id; unknown ids fall back to the Chaingun wreck. */
export function turretWreckPaintingUrl(kind: string): string {
  return (TURRET_WRECK_PAINTINGS as Record<string, string>)[kind] ?? TURRET_WRECK_PAINTINGS.chaingun;
}

/** The WRECK sprite for a kind id; unknown ids fall back to the Chaingun wreck. */
export function turretWreckSpriteUrl(kind: string): string {
  return (TURRET_WRECK_SPRITES as Record<string, string>)[kind] ?? TURRET_WRECK_SPRITES.chaingun;
}

/**
 * The face a renderer should draw for a turret whose destroyed
 * verdict is `destroyed` (battle scene: hp01 <= 0): the wreck sprite
 * when dead, the intact sprite while it lives. The one seam every
 * surface reads, so a dead turret reads dead everywhere it stands.
 */
export function turretFaceSpriteUrl(kind: string, destroyed: boolean): string {
  return destroyed ? turretWreckSpriteUrl(kind) : turretSpriteUrl(kind);
}

/** Every fieldable kind carries both a painting and a sprite. */
export function turretArtComplete(): boolean {
  return TURRET_KINDS.every((k) => !!TURRET_PAINTINGS[k] && !!TURRET_SPRITES[k]);
}

/** Every fieldable kind carries both a wreck painting and a wreck sprite. */
export function turretWreckArtComplete(): boolean {
  return TURRET_KINDS.every((k) => !!TURRET_WRECK_PAINTINGS[k] && !!TURRET_WRECK_SPRITES[k]);
}
