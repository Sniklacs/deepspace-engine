// ============================================================================
// ENEMY HEROES — PRESENCE, NOT PRECISION, WITH REVEAL-BY-ACTION
// (owner, Nov 8 2026): "Radar warns a hero is near without handing
// over a firing solution. Also he is going to reveal himself by the
// way he moves on the radar and how he fires as well. We'll go with
// the presence, not precision."
//
// THE LAW, as this module keeps it:
//   · An enemy HERO inside the tower's eye reads as a PRESENCE
//     WARNING — a nearness signal in his general bearing sector: a
//     bearing with a WIDE spread and a distance BAND, never a
//     plotted point. The reading type has no x/z in it — presence
//     is not precision BY CONSTRUCTION, not by politeness.
//   · His signal FIRMS with his own activity: firing is a shout
//     (a sharp firming), fast movement firms steadily, slow
//     movement barely. A still, quiet hero DECAYS back to vague
//     presence and then off the glass — stealth is silence + still-
//     ness, and it works.
//   · A hero SEATED IN A MACHINE reveals through the machine's
//     activity (owner, same day: "there's only one person
//     commanding it really") — the caller feeds the machine's speed
//     and firing as the hero's own observation; this module neither
//     knows nor cares whether the legs or the engine made the noise.
//   · Ordinary enemy TROOPS are not this module's business: they
//     keep their plain red presence dots (ground-radar's contacts).
//
// SOURCING SEAM (named, Nov 8 2026): today's ground fights field no
// hero-class enemy — the Chorus patrol is troops, and the Warmonger
// stands in the vehicle layer — so no caller feeds this tracker
// yet. The first hero-class enemy source (an enemy player's avatar
// on shared ground, a Warmonger hero, a hero commanding a machine)
// wires its tower-gated observations in HERE, unchanged, and its
// members must be kept OUT of the pinpoint contacts at the same
// seam (GroundView's disc tick splits on HERO_CONTACT_KINDS).
// ============================================================================

/** The contact kinds that are HEROES, split out of the pinpoint
 *  contacts at the caller's seam. EMPTY BY FACT today (Nov 8
 *  2026): no hero-class kind exists among the ground fight's
 *  troops, and the Warmonger stands in the vehicle layer — when a
 *  hero-class enemy kind lands, its name goes in this set and the
 *  whole presence wire lights up unchanged. Enemy TROOPS are
 *  never in here: they keep their red dots. */
export const HERO_CONTACT_KINDS: ReadonlySet<string> = new Set<string>();

/** One tower-gated observation of an enemy hero, in the hero's own
 *  frame: compass bearing + distance, plus his activity this tick.
 *  Deliberately NOT a position — a bearing and a range are all the
 *  radar honestly has on a hero who has not revealed himself. */
export interface HeroPresenceObservation {
  id: string;
  /** Compass bearing from the viewer (0 N · 90 E · 180 S · 270 W). */
  bearingDeg: number;
  /** Distance from the viewer, scene meters. */
  distM: number;
  /** His speed this tick, m/s — his own legs or his machine's. */
  speedMps: number;
  /** He fired since the last tick — his own gun or his machine's. */
  fired: boolean;
}

/** The warning the glass draws: a sector, never a point. */
export interface HeroPresenceReading {
  id: string;
  /** Compass bearing of the sector's center (smoothed). */
  bearingDeg: number;
  /** The band's center distance, scene meters (smoothed). */
  distM: number;
  /** 0 = a whisper of presence · 1 = he has revealed himself. */
  firmness: number;
  /** The sector's half-width in degrees: ~58° vague → ~8° firm. */
  halfWidthDeg: number;
  /** The distance band's ± spread as a fraction of distM:
   *  ~0.60 vague → ~0.08 firm. */
  distSpread: number;
}

// THE REVEAL DYNAMICS (pencils, tuned to the ruling's words — the
// owner's ears/eyes grade them like every pencil): a shot firms
// hard and at once; speed firms by the second; silence + stillness
// melt the signal back down.
export const PRESENCE_FIRE_FIRM = 0.4;
export const PRESENCE_FAST_MPS = 5;
export const PRESENCE_FAST_FIRM_PER_S = 0.3;
export const PRESENCE_SLOW_FIRM_PER_S = 0.08;
export const PRESENCE_DECAY_PER_S = 0.1;
/** A hero unseen this long falls off the glass entirely. */
export const PRESENCE_DROP_S = 6;

interface Track {
  bearingDeg: number;
  distM: number;
  firmness: number;
  unseenS: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Shortest-arc blend of two compass bearings (deg). */
function blendBearing(a: number, b: number, t: number): number {
  let d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
}

export interface HeroPresenceTracker {
  /** Advance the world by dtS with this tick's observations
   *  (tower-gated by the caller — this module trusts its gate,
   *  exactly as the disc trusts radarRead's). Returns the current
   *  readings, nearest first. */
  tick: (dtS: number, observations: readonly HeroPresenceObservation[]) => HeroPresenceReading[];
  /** THE SWEEP (crew-lines build, Nov 9 2026 — the Logistics
   *  spoke's active pulse): firm every standing track at once by
   *  boost01 and reset its unseen clock — the doctrine's firming,
   *  triggered by the commander's hand instead of the target's own
   *  noise. Tracks not yet born (never observed) stay unborn: a
   *  sweep sharpens a picture, it does not conjure one. */
  sweep: (boost01: number) => void;
}

export function createHeroPresence(): HeroPresenceTracker {
  const tracks = new Map<string, Track>();
  return {
    tick(dtS, observations) {
      const seen = new Set<string>();
      for (const o of observations) {
        seen.add(o.id);
        const prev = tracks.get(o.id);
        if (!prev) {
          // First whisper: vague by birth — a sector, a band, and
          // no more, however close he stands.
          tracks.set(o.id, { bearingDeg: o.bearingDeg, distM: o.distM, firmness: 0.3, unseenS: 0 });
          continue;
        }
        prev.unseenS = 0;
        // Activity firms him: fire first (a shot is a shout), then
        // movement — fast movement firms steadily, a creep barely.
        if (o.fired) prev.firmness = clamp01(prev.firmness + PRESENCE_FIRE_FIRM);
        if (o.speedMps >= PRESENCE_FAST_MPS) prev.firmness = clamp01(prev.firmness + PRESENCE_FAST_FIRM_PER_S * dtS);
        else if (o.speedMps >= 1.5) prev.firmness = clamp01(prev.firmness + PRESENCE_SLOW_FIRM_PER_S * dtS);
        else if (o.speedMps < 0.5 && !o.fired) prev.firmness = clamp01(prev.firmness - PRESENCE_DECAY_PER_S * dtS);
        // His sector sharpens toward the truth as he firms: vague
        // readings wander (a lazy blend), firm readings track.
        const blend = 0.25 + 0.65 * prev.firmness;
        prev.bearingDeg = blendBearing(prev.bearingDeg, o.bearingDeg, blend);
        prev.distM = prev.distM + (o.distM - prev.distM) * blend;
      }
      // Unseen heroes melt: silence off the glass is the quiet
      // hero's reward — and a departed hero's warning must not
      // haunt the glass forever.
      for (const [id, tr] of tracks) {
        if (seen.has(id)) continue;
        tr.unseenS += dtS;
        tr.firmness = clamp01(tr.firmness - PRESENCE_DECAY_PER_S * dtS);
        if (tr.unseenS > PRESENCE_DROP_S || tr.firmness <= 0.01) tracks.delete(id);
      }
      const out: HeroPresenceReading[] = [];
      for (const [id, tr] of tracks) {
        out.push({
          id,
          bearingDeg: tr.bearingDeg,
          distM: tr.distM,
          firmness: tr.firmness,
          halfWidthDeg: 58 - 50 * tr.firmness,
          distSpread: 0.6 - 0.52 * tr.firmness,
        });
      }
      out.sort((a, b) => a.distM - b.distM);
      return out;
    },
    sweep(boost01: number) {
      const boost = Math.max(0, Math.min(1, Number.isFinite(boost01) ? boost01 : 0));
      if (boost <= 0) return;
      for (const tr of tracks.values()) {
        tr.firmness = clamp01(tr.firmness + boost);
        tr.unseenS = 0;
      }
    },
  };
}
