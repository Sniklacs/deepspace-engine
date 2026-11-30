// BEACHHEAD LAYERS — the wide picture's toggle menu (owner, Nov 1
// 2026: "Put a toggle menu there as well, just like we did in the
// world — you can click filters: your troops, other players'
// troops, enemy troops, bunkers… this is on the MAP… you can be all
// the way out and toggle that, because it could get a little
// crazy"). One instrument, two maps: this module mirrors
// game/globe-layers.ts — same shape (id / label / color / defaultOn
// / blurb), same persistence idea — so the beachhead and the globe
// read as one instrument with two lenses.
//
// WHAT RIDES WITH WHAT (the audit's call, reported to the owner):
//   • Turrets ride the BUNKERS switch — a gun stands on a bunker;
//     bunkers off, guns off, or the map would float turrets over
//     bare dirt. Nameplates and glance badges ride along too (they
//     are the bunker's own furniture).
//   • RANGE ARCS get their OWN switch (owner ruling, same night:
//     "we need those turret overlays") — coverage is a question a
//     commander asks on purpose, over any troop layer state.
//   • Marching columns are not a filter row: movement is satellite
//     truth and the march is the news. (Field-logged as a candidate
//     sixth switch for the owner's pen.)

export type BeachheadLayerId = "mine" | "others" | "enemy" | "bunkers" | "overlays";

export interface BeachheadLayerMeta {
  id: BeachheadLayerId;
  /** Menu label — the owner's words where he gave them. */
  label: string;
  /** Row colour chip. */
  color: string;
  /** On by default. */
  defaultOn: boolean;
  /** One-line menu blurb. */
  blurb: string;
}

/** Menu order = the owner's list, with the arcs he added last. */
export const BEACHHEAD_LAYERS: readonly BeachheadLayerMeta[] = [
  { id: "mine", label: "My troops", color: "#34d399", defaultOn: true, blurb: "Your garrisons and staged troops, painted" },
  { id: "others", label: "Other players' troops", color: "#fbbf24", defaultOn: true, blurb: "Presence at their bunkers — never their numbers" },
  { id: "enemy", label: "Enemy troops", color: "#fb7185", defaultOn: true, blurb: "The Chorus — presence and strength band, never a headcount" },
  { id: "bunkers", label: "Bunkers", color: "#e4e4e7", defaultOn: true, blurb: "Bunkers, their turrets, badges and nameplates" },
  { id: "overlays", label: "Range arcs", color: "#38bdf8", defaultOn: true, blurb: "Every gun's true reach — plant where the arcs tell you" },
];

export type BeachheadLayerState = Record<BeachheadLayerId, boolean>;

export function defaultLayerState(): BeachheadLayerState {
  const out = {} as BeachheadLayerState;
  for (const l of BEACHHEAD_LAYERS) out[l.id] = l.defaultOn;
  return out;
}

/** Parse a persisted layer state (localStorage JSON) over the
 *  defaults — a stale or partial record can never hide a layer the
 *  player never chose to hide. */
export function layerStateFromStored(raw: string | null): BeachheadLayerState {
  const out = defaultLayerState();
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    for (const l of BEACHHEAD_LAYERS) {
      if (typeof parsed[l.id] === "boolean") out[l.id] = parsed[l.id] as boolean;
    }
  } catch {
    /* a corrupt record reads as defaults */
  }
  return out;
}

export const BEACHHEAD_LAYER_STORE_KEY = "beachhead.layers.v1";
