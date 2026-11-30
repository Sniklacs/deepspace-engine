// SITE ARTWORK — THE GROUND SHOWS WHAT YOU DIG (owner 2026-10-25:
// "When I'm going to a fucking site I don't want to see a fucking Brown
// mound. I want to see embers sticking out of the ground glowing. I want
// to see chipsets that are like there — you know they're there, so that's
// where you dig.")
//
// Every world site has ONE face, and the face is its YIELD, painted in
// the ground: ember ground blazes with ember crystals jutting from
// cracked earth; chipset ground has boards and chips half-buried with
// their status lights still alive; race ground grows that race's own
// territory material as an outcrop; plasma ground vents violet fire;
// and the deepest ground of all seats a great core in alien rock.
//
// The spec is DERIVED FROM THE SAME TABLES THE ENGINE PAYS OUT WITH
// (zones.ts yields + map.ts ZONE_PROFILES, the tables game/site-yields.ts
// reads), so the picture can never promise loot the ground doesn't hold:
//   · race-owned ground → that race's material outcrop (the guaranteed
//     +1 territory material of game/site-yields.ts is the landmark);
//   · special ground with real plasma (atlas plasmaPerDay max ≥ 3) →
//     the plasma plate; other deep special ground → the chipset plate
//     (quantum-facility, deep-vaults — chipset is their headline roll);
//   · the dark-matter heart → the core plate, its own face;
//   · shared ground → the ember plate, in three richness tiers read off
//     the zone's own emberYield (thin / standard / rich — a rich site
//     LOOKS rich).
// Living Sites ids (`<slot>~<gen>`) resolve through their slot, so risen
// ground wears its slot's face — the same face on the globe sheet, the
// trip brief, the picker, the zone cards and the Circuit node sheet,
// because every surface renders through components/SiteArt.tsx + this
// one spec.

import type { RaceId, Zone } from "./types";
import { slotIdOf } from "./living-sites";
import { zoneProfile } from "./map";

export type SiteSignature = "ember" | "chipset" | "plasma" | "material" | "heart";
export type SiteRichness = "thin" | "standard" | "rich";

export interface SiteArtSpec {
  /** Plate stem under /art/sites/ (`<plate>.webp` banner, `<plate>-sm.webp` thumb). */
  plate: string;
  url: string;
  thumbUrl: string;
  signature: SiteSignature;
  /** How much yield the ground shows — drives glow strength + spark count. */
  richness: SiteRichness;
  /** The living-glow colour for this ground (ember orange, chipset cyan,
   *  plasma violet, the race material's own light, the core's white-violet). */
  glow: string;
}

const RACE_GLOW: Record<string, string> = {
  grays: "#e8f1ff",
  nephilim: "#bfe9f5",
  draconians: "#ff5a3c",
  anunnaki: "#ffd75e",
  ashtar: "#3fe8d8",
  watchers: "#7db4ff",
};

function richnessOf(zone: Zone): SiteRichness {
  if (zone.emberYield >= 50) return "rich";
  if (zone.emberYield >= 30) return "standard";
  return "thin";
}

function emberTierOf(zone: Zone): SiteRichness {
  if (zone.emberYield >= 40) return "rich";
  if (zone.emberYield >= 20) return "standard";
  return "thin";
}

export function siteArtSpec(zone: Zone): SiteArtSpec {
  const slot = slotIdOf(zone.id);
  const richness = richnessOf(zone);
  const make = (plate: string, signature: SiteSignature, glow: string, rich: SiteRichness = richness): SiteArtSpec => ({
    plate,
    url: `/art/sites/${plate}.webp`,
    thumbUrl: `/art/sites/${plate}-sm.webp`,
    signature,
    richness: rich,
    glow,
  });

  // The heart: the deepest ground in the world, a core seated in it.
  if (slot === "dark-matter-observatory") {
    return make("heart-core", "heart", "#c9b8ff", "rich");
  }
  // Race ground: the owner's territory material grows here — that
  // outcrop IS the landmark (embers burn in its cracks too).
  if (zone.owner !== "shared" && zone.owner !== "special") {
    return make(`material-${zone.owner}`, "material", RACE_GLOW[zone.owner] ?? "#ffb35e");
  }
  if (zone.owner === "special") {
    const plasma = zoneProfile(slot)?.plasmaPerDay;
    if (plasma && plasma[1] >= 3) {
      // Real plasma country (collider-ruins, null-engine, starfall-core).
      return make("plasma-deep", "plasma", "#b18cff", "rich");
    }
    // Deep special ground whose headline is the chipset roll
    // (quantum-facility, deep-vaults). Sub-deep special chipset ground,
    // if the atlas ever grows one, wears the mid plate.
    return zone.radiationLevel >= 35
      ? make("chipset-deep", "chipset", "#3fd9ec", "rich")
      : make("chipset-mid", "chipset", "#3fd9ec");
  }
  // Shared ground: embers are the yield, in the tier the yield earns.
  const tier = emberTierOf(zone);
  return make(`ember-${tier}`, "ember", "#ff9a3c", tier);
}

/** A whole Relic can be pulled only from FOREIGN race ground
 *  (game/site-yields.ts `relicEligible`, RELIC pull on expeditions) —
 *  the art marks that ground with a breathing relic glint, and only for
 *  a player who could actually pull one there. Same rule, same inputs. */
export function relicGroundEligible(zone: Zone, playerRace: RaceId | null | undefined): boolean {
  if (!playerRace) return false;
  return zone.owner !== "shared" && zone.owner !== "special" && zone.owner !== playerRace;
}

/** Deterministic 0..1 hash of a key — the spark field is seeded by the
 *  site's slot so the same ground breathes identically on every surface
 *  and every visit (the face is the site's, not the render's). */
export function siteSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

export interface SiteSpark {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  drift: string;
}

/** The rising-spark field for a plate: a handful of embers/sparks that
 *  lift off the ground and drift — count follows richness (thin ground
 *  breathes slower). Pure data; SiteArt renders it as transform/opacity
 *  CSS animation only, so a cheap phone composites it for free. */
export function sparkField(zone: Zone, signature: SiteSignature): SiteSpark[] {
  const spec = siteArtSpec(zone);
  const count = spec.richness === "rich" ? 8 : spec.richness === "standard" ? 6 : 4;
  const base = siteSeed(slotIdOf(zone.id) + ":" + signature);
  const out: SiteSpark[] = [];
  for (let i = 0; i < count; i++) {
    const a = siteSeed(`${slotIdOf(zone.id)}#${i}a`);
    const b = siteSeed(`${slotIdOf(zone.id)}#${i}b`);
    out.push({
      left: `${8 + Math.floor(a * 84)}%`,
      top: `${58 + Math.floor(b * 34)}%`,
      size: 3 + Math.floor(a * 3),
      delay: `${(base * 2 + i * 1.37).toFixed(2)}s`,
      duration: `${(4.2 + b * 3.4).toFixed(2)}s`,
      drift: `${Math.floor((a - 0.5) * 18)}px`,
    });
  }
  return out;
}
