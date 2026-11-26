// ============================================================================
// THE SPOKE MODEL — the universal wheel's verb tables (owner law, Hans,
// Nov 8 2026: "Incorporate the wheel spoke on EVERYTHING — it's so much
// cleaner... clickable in the radar, clickable in the field, and the spoke
// opens instead of having all those controls on the board all the time").
//
// Doctrine this file pins, in the owner's terms:
//   · ONE wheel serves every meaningful thing: tap a radar mark OR the
//     thing itself in the field (squad, target, machine, avatar) and ITS
//     spokes open with ITS verbs — commands for a squad, fire for a
//     target, loadout for a machine (the vehicle wheel was the first
//     citizen; its table is recorded here for parity).
//   · EVERY wheel carries a COMMS spoke — tapping it speaks DIRECTLY to
//     the clicked entity. The channel follows the click.
//   · The BUTTON LAW rides the wheel: a spoke whose verb cannot run
//     (out of range, no feed, no such channel) STANDS anyway and, when
//     tapped, names what is missing. Nothing silently vanishes.
//   · Standing controls retreat behind spokes (screen economy): these
//     tables are where the tucked-away verbs LIVE.
//
// This module is pure and DOM-free: it declares the TABLES (which verbs,
// in which ring, under which i18n key) and resolves them into items when
// a host supplies translations and per-verb outcomes. The host (today:
// GroundView) owns the verbs' effects; the wheel component owns the
// paint; the radar crew's designation seam owns target identity. The
// seam between them is the SpokeItem: a label, a glyph, and either an
// action or the honest reason it cannot run.
// ============================================================================

export type SpokeClass = "squad" | "target" | "machine" | "avatar" | "logistics";

/** One verb in a class table. `ring` groups spokes: ring 0 stands on the
 *  first wheel; deeper rings sit behind the wheel's own MORE spoke. */
export interface SpokeVerbDef {
  id: string;
  labelKey: string;
  labelFallback: string;
  icon: string;
  ring: number;
}

/** A resolved spoke, ready for the wheel to paint. When `hint` is set
 *  the spoke stands but refuses: tapping it shows the hint (Button Law)
 *  and the wheel stays open. When `action` is set the tap runs it. A
 *  spoke may carry both (an action that reports its own refusal), but
 *  never neither — a dead spoke is a law violation, pinned by tests. */
export interface SpokeItem {
  verbId: string;
  label: string;
  icon: string;
  hint?: string;
  action?: () => void;
}

/** The host's per-verb verdict when resolving a table into items. */
export interface SpokeResolution {
  hint?: string;
  action?: () => void;
}

export type SpokeTranslate = (key: string, fallback: string) => string;

// ---------------------------------------------------------------------------
// THE TABLES
// ---------------------------------------------------------------------------

const comms = (ring: number): SpokeVerbDef => ({
  id: "comms", labelKey: "spoke.comms", labelFallback: "Comms", icon: "📻", ring,
});

const order = (name: string, fallback: string, icon: string, ring: number): SpokeVerbDef => ({
  id: `order.${name}`, labelKey: `ground.comms.ord.${name}`, labelFallback: fallback, icon, ring,
});

/** SQUAD — the command wheel (owner, Nov 8 2026: squads are commanded
 *  from their marker, by name, one click). Ring 0 carries the standing
 *  battle set; ring 1 the rest of the order book, the rename, behind
 *  MORE. Every GroundOrderName in ground-party is reachable here —
 *  the suite pins that the wheel never strands an order. */
export const SQUAD_SPOKES: readonly SpokeVerbDef[] = [
  order("follow", "Follow me", "🚶", 0),
  order("engage", "Engage", "⚔", 0),
  order("hold-position", "Hold position", "✋", 0),
  order("hold-fire", "Hold fire", "🤫", 0),
  order("attack", "Attack my target", "🎯", 0),
  { id: "cover-me", labelKey: "ground.comms.coverMe", labelFallback: "Cover me", icon: "🛡", ring: 0 },
  comms(0),
  order("return-bunker", "Return to bunker", "🏠", 1),
  order("patrol-ew", "Patrol east–west", "↔", 1),
  order("patrol-ns", "Patrol north–south", "↕", 1),
  // THE PATROL CLIP (owner, Nov 26 2026): not a radio order — the
  // spoke opens the route clip (waypoints placed on the radar, a
  // waiting EXECUTE); the host resolves it like "comms"/"rename".
  { id: "patrol-route", labelKey: "ground.comms.patrolRoute", labelFallback: "Patrol — set a route", icon: "🗺", ring: 1 },
  order("occupy", "Occupy", "🚩", 1),
  order("extract", "Extract", "🚁", 1),
  order("report-hostile", "Report hostile", "👀", 1),
  order("report-status", "Report status", "📋", 1),
  { id: "rename", labelKey: "spoke.rename", labelFallback: "Rename squad", icon: "✎", ring: 1 },
];

/** TARGET — the fire wheel (owner, Nov 8 2026: "once I click on that
 *  target I should be able to fire — designator, or fire God's Eye, or
 *  fire Trebuchet — have that fucking spoke again when I click on it").
 *  The long guns are the optics rail's four seats minus none: the
 *  designator's own fire, God's Eye, Trebuchet, Thunder, Thresher. A
 *  gun that cannot bear stands with its reason (range / feed /
 *  cooldown) — the host resolves that per target. */
export const TARGET_SPOKES: readonly SpokeVerbDef[] = [
  { id: "fire.designator", labelKey: "spoke.fire.designator", labelFallback: "Designator", icon: "🎯", ring: 0 },
  { id: "fire.gods-eye", labelKey: "spoke.fire.godsEye", labelFallback: "God's Eye", icon: "👁", ring: 0 },
  { id: "fire.trebuchet", labelKey: "spoke.fire.trebuchet", labelFallback: "Trebuchet", icon: "🏰", ring: 0 },
  { id: "fire.thunder", labelKey: "spoke.fire.thunder", labelFallback: "Thunder", icon: "⚡", ring: 0 },
  { id: "fire.thresher", labelKey: "spoke.fire.thresher", labelFallback: "Thresher", icon: "🚀", ring: 0 },
  comms(0),
];

/** MACHINE — recorded for parity: the vehicle wheel (VehicleRadialWheel)
 *  is the pattern's first citizen and already speaks these verbs; the
 *  universal component serves it when that wheel next changes. */
export const MACHINE_SPOKES: readonly SpokeVerbDef[] = [
  { id: "fit.gun", labelKey: "vehicle.spoke.loadout", labelFallback: "Loadout", icon: "🔫", ring: 0 },
  { id: "fit.armor", labelKey: "vehicle.spoke.armor", labelFallback: "Armor", icon: "🛡", ring: 0 },
  { id: "fit.rack", labelKey: "vehicle.spoke.rack", labelFallback: "Rack", icon: "🎒", ring: 0 },
  { id: "fit.crew", labelKey: "vehicle.spoke.pilot", labelFallback: "Pilot", icon: "🧑‍✈️", ring: 0 },
  { id: "fit.keeper", labelKey: "vehicle.spoke.keeper", labelFallback: "Keeper", icon: "🧰", ring: 0 },
  comms(0),
];

/** AVATAR — a player avatar on the field (the poke's home surface).
 *  Comms is real today (the chat window, addressed); the poke rides
 *  the presence build — the host resolves it as a hint until then,
 *  standing per the Button Law rather than absent. */
export const AVATAR_SPOKES: readonly SpokeVerbDef[] = [
  comms(0),
  { id: "poke", labelKey: "spoke.poke", labelFallback: "Poke", icon: "👉", ring: 0 },
];

/** LOGISTICS — the command ship's brain wheel (owner, Nov 9 2026
 *  ~20:42 EST: "that's a whole different control... a little button
 *  that says Logistics, pop it open, it's a spoke wheel. I've got
 *  target painting, I've got radar jamming. And I've got — what
 *  else?"). The six, in his order of thought: PAINT (the star verb —
 *  friendly turrets in range engage the paint), JAM (the dark side
 *  of the radar), SWEEP (an active pulse that firms the picture),
 *  SUPPLY (the ship's ledgers + the refuel verb), COURSE (the
 *  cockpit's course read, set from the radar's designation) + JUMP
 *  (the piloted jump door), and COMMS by the standing law that
 *  every wheel carries one. The host (GroundView, seated in the
 *  ship) resolves each verb against the live truth; the seated
 *  LOGISTICS OFFICER's bends (logistics-skills' logisticsBendsOf)
 *  stretch paint and jam. An empty officer's seat never locks the
 *  wheel — the commander runs it himself at the plain numbers. */
export const LOGISTICS_SPOKES: readonly SpokeVerbDef[] = [
  { id: "logi.paint", labelKey: "logi.spoke.paint", labelFallback: "Target Painting", icon: "🎯", ring: 0 },
  { id: "logi.jam", labelKey: "logi.spoke.jam", labelFallback: "Radar Jamming", icon: "📡", ring: 0 },
  { id: "logi.sweep", labelKey: "logi.spoke.sweep", labelFallback: "Sweep", icon: "🌊", ring: 0 },
  { id: "logi.supply", labelKey: "logi.spoke.supply", labelFallback: "Supply", icon: "⛽", ring: 0 },
  { id: "logi.course", labelKey: "logi.spoke.course", labelFallback: "Course & Jump", icon: "🧭", ring: 0 },
  comms(0),
];

export const SPOKE_TABLES: Record<SpokeClass, readonly SpokeVerbDef[]> = {
  squad: SQUAD_SPOKES,
  target: TARGET_SPOKES,
  machine: MACHINE_SPOKES,
  avatar: AVATAR_SPOKES,
  logistics: LOGISTICS_SPOKES,
};

export function spokeVerbsFor(cls: SpokeClass): readonly SpokeVerbDef[] {
  return SPOKE_TABLES[cls];
}

/** Group a table's verbs into rings, in table order. Ring indices are
 *  compacted (a table that only declares ring 1 still opens on ring 0). */
export function spokeRings(verbs: readonly SpokeVerbDef[]): SpokeVerbDef[][] {
  const byRing = new Map<number, SpokeVerbDef[]>();
  for (const v of verbs) {
    const arr = byRing.get(v.ring) ?? [];
    arr.push(v);
    byRing.set(v.ring, arr);
  }
  return [...byRing.entries()].sort((a, b) => a[0] - b[0]).map(([, arr]) => arr);
}

/** Resolve a class table into paintable rings of items. The host's
 *  resolver answers per verb id with an action and/or the honest hint;
 *  a verb the resolver never mentions resolves as a hinted spoke
 *  carrying `unresolvedHint` — present, named, never dead air. */
export function resolveSpokes(
  cls: SpokeClass,
  t: SpokeTranslate,
  resolve: (verb: SpokeVerbDef) => SpokeResolution,
  unresolvedHint: string,
): SpokeItem[][] {
  return spokeRings(spokeVerbsFor(cls)).map((ring) =>
    ring.map((verb) => {
      const r = resolve(verb) ?? {};
      const hint = r.action ? r.hint : (r.hint ?? unresolvedHint);
      return {
        verbId: verb.id,
        label: t(verb.labelKey, verb.labelFallback),
        icon: verb.icon,
        ...(hint ? { hint } : {}),
        ...(r.action ? { action: r.action } : {}),
      };
    }),
  );
}
