// ============================================================================
// TURRET INFO — the tap-a-turret card's words and numbers (owner,
// Nov 2 2026): "can we bring up the description when we click on
// these so we know what we're looking at — whether they're
// artillery versus line of sight versus the range, what they need
// to use at their optimum — just brought up right there."
//
// DATA LAW (the P1 lesson, same day): every NUMBER below is READ
// from the living roster — TURRETS and the designation constants
// in beachheads.ts — never re-typed. The only literals in this
// file are WORDS: the class gloss, the one-line description, the
// optimum line (design/turrets.md §2, in plain language). If the
// roster moves, this card moves with it; a test pins the join.
//
// CLASS comes from the roster's own sight ledger (§2):
//   arcing → ARTILLERY        (shells arc over ground; no lane)
//   direct → LINE OF SIGHT    (needs a clear, straight lane)
//   field  → RADIUS           (the field covers its ground;
//                              walls and hills do not block it)
//   none   → SUPPORT          (no weapon — works for its bunker)
// The Radar Tower is the one specialization: the book (§2.11)
// classes it FIELD (detection only) — a sweep, not a sightline —
// so its card reads FIELD — DETECTION, and its range row is what
// it SEES, not what it hits.
// ============================================================================

import {
  TURRETS,
  TREBUCHET_SHELL_DAMAGE,
  TREBUCHET_SPLASH_R_M,
  THUNDER_TURRET_SHELL_DAMAGE,
  THRESHER_DAMAGE_PER_ROCKET,
  THRESHER_ROCKETS_PER_SALVO,
  GRAVITON_TEAR_FRAC,
  TARGETING_ARRAY_SHARPEN,
  BEAM_BURN_PER_SEC,
  BEAM_RAMP_MAX,
  BEAM_RAMP_FULL_S,
  type TurretKind,
  type TurretSpec,
} from "./beachheads";

export interface TurretInfoRow {
  label: string;
  value: string;
  /** Feed truth is the HOLDER'S alone (satellite law): rows that
   *  carry it are marked so a card opened on another holder's gun
   *  can leave them off. */
  feed?: boolean;
}

/** The class as an id — the range-ring slate keys off it. */
export type TurretClassId = "artillery" | "line-of-sight" | "radius" | "field-detection" | "support";

/** RANGE-RING COLORS (owner, Nov 2 2026 — the slate from Martian's
 *  system, studied the same night): when rings show together, class
 *  reads before identity — ARTILLERY blue, RADIUS red, standard
 *  (line-of-sight) green. The Radar's detection sweep reads as a
 *  standard ring: it is information, not a weapon's footprint. */
export const TURRET_CLASS_RING_COLOR: Record<TurretClassId, string> = {
  artillery: "#38bdf8",
  radius: "#f87171",
  "line-of-sight": "#4ade80",
  "field-detection": "#4ade80",
  support: "#a1a1aa",
};

export interface TurretInfo {
  kind: TurretKind;
  /** ARTILLERY · LINE OF SIGHT · RADIUS · SUPPORT · FIELD — DETECTION */
  classLabel: string;
  /** What the class means, in one plain line. */
  classGloss: string;
  /** What the thing IS, in one plain line. */
  blurb: string;
  /** Labelled facts, one per line — every number derived. */
  rows: TurretInfoRow[];
  /** What it needs to be at its best — one line (§2 mechanics). */
  optimum: string;
}

const fmtM = (m: number): string => `${m.toLocaleString("en-US")} m`;
/** Damage lives on the troop scale: 1.00 = a full troop's 100. */
const dmgPts = (d: number): number => Math.round(d * 100);

export function turretClassOf(spec: TurretSpec): { id: TurretClassId; label: string; gloss: string } {
  switch (spec.sight) {
    case "arcing":
      return { id: "artillery", label: "ARTILLERY", gloss: "Shells arc over hills — no clear lane needed." };
    case "direct":
      return { id: "line-of-sight", label: "LINE OF SIGHT", gloss: "Needs a clear, straight lane to the target." };
    case "field":
      if (spec.kind === "radar-tower" || spec.kind === "small-radar") {
        return { id: "field-detection", label: "FIELD — DETECTION", gloss: "A sweep, not a sightline — it aims nothing, it announces." };
      }
      return { id: "radius", label: "RADIUS", gloss: "Its field covers everything inside it — walls and hills do not block it." };
    default:
      return { id: "support", label: "SUPPORT", gloss: "No weapon — it works for this bunker." };
  }
}

/** One plain line on what the thing IS (§2, compressed). */
const BLURB: Record<TurretKind, string> = {
  chaingun: "Twin rotary guns on a mount. Pours fire at anything that comes close.",
  "plasma-lance": "A beam of plasma on a fixed mount. Burns through armor.",
  "thunder-turret": "A siege gun. Lobs heavy shells in a high arc onto dug-in ground.",
  "emp-turret": "No gun — a pulse field on a mount. A weapon against systems, not hulls.",
  "flak-turret": "A sky gun. It watches up so the ground guns don't have to.",
  "aegis-interceptor": "A small, fast gun that shoots shells, not soldiers.",
  "longeye-post": "A sensor mast — eyes, not a gun. It kills blindness.",
  "supply-turret": "Not a gun — pumps, cranes and feed arms for this bunker's depot.",
  "rocket-turret": "A rack of rockets. Not a marksman — the rack empties onto a patch of ground.",
  "targeting-array": "A fire-control node. It aims nothing itself — it sharpens everything it touches.",
  "radar-tower": "The beachhead's own early-warning ear. It kills surprise.",
  "small-radar": "A sensor-core on a post — the young colony's first ear. Half the tower's reach, all of its honesty.",
  "graviton-turret": "A field projector that pulls protection apart. It has never killed anything.",
  trebuchet: "The longest gun on the roster — one huge shell, three miles out.",
  "beam-turret": "Coils and a glowing lens — a held ray of light that burns deeper the longer it holds.",
};

/** One plain line on what it needs to be at its best (§2/§3). */
const OPTIMUM: Record<TurretKind, string> = {
  chaingun: "Watch a choke point — it shreds infantry and light troops in the open; armor barely feels it, and siege outranges it.",
  "plasma-lance": "Give it a long, clear lane — it melts armor and Wardens; fast light troops swarm under it.",
  "thunder-turret": "Keep it fed and painted — its shells are the dearest feed on the line, and a fed Longeye Post makes them land on the mark.",
  "emp-turret": "Stand it where a shielded push must bunch up — inside its field their shields stop healing and their energy guns slow. Plain bullets walk through.",
  "flak-turret": "Roof it under open sky — it answers dropships and aircraft; troops at its feet are its blind spot.",
  "aegis-interceptor": "Park it over the ground you cannot lose — it knocks a share of incoming siege shells out of the sky; a flood of shells leaks past it.",
  "longeye-post": "Feed it and stand it with your artillery — its paint is what makes siege guns honest. It is glass: anything that reaches it, kills it.",
  "supply-turret": "Put it on the bunker you fight from most — a deeper, faster depot keeps every gun fed longer. Raiders will hunt it first.",
  "rocket-turret": "Aim it at ground troops must cross — rockets reap movement and crowds in the open. Dug-in armor is the Thunder's job, and it cannot drop rockets on its own doorstep.",
  "targeting-array": "Stand it on your biggest gun line and keep it fed — every other gun here hits harder; unfed, the whole line goes clumsy.",
  "radar-tower": "Stand it high on ground your side holds — it reads movement five miles out, but hills blind it, and it is the first thing raiders kill.",
  "small-radar": "Stand it on ground your side holds, early — it reads movement two and a half miles out. When the tower comes, the tower's eye takes over.",
  "graviton-turret": "Throw it at a shielded, armored push — it tears their protection down so the guns behind it feast on bare men.",
  trebuchet: "Feed it, paint for it, and be patient — one shell a minute means the Longeye's paint and a full depot decide what it kills.",
  "beam-turret": "Give it one target and an unbroken line — the ray deepens the longer it holds, and anything that breaks the hold starts it cold. Ablative armor eats the burn first; keep it on bare hulls.",
};

/** The effect row for pieces whose fight is an effect, not a
 *  number on the designation table — read from living constants
 *  where the code carries one. Null = no effect row. */
function effectRow(spec: TurretSpec): TurretInfoRow | null {
  switch (spec.kind) {
    case "trebuchet":
      return {
        label: "DAMAGE",
        value: `${dmgPts(TREBUCHET_SHELL_DAMAGE)} at the center — splash out to ${TREBUCHET_SPLASH_R_M} m, weaker at the edge`,
      };
    case "thunder-turret":
      return {
        label: "DAMAGE",
        value: `${dmgPts(THUNDER_TURRET_SHELL_DAMAGE)} at the center — weaker the farther out it lands`,
      };
    case "rocket-turret":
      return {
        label: "DAMAGE",
        value: `${dmgPts(THRESHER_DAMAGE_PER_ROCKET)} a rocket — ${THRESHER_ROCKETS_PER_SALVO} rockets a salvo`,
      };
    case "graviton-turret":
      return {
        label: "TEARS DOWN",
        value: `${Math.round(GRAVITON_TEAR_FRAC * 100)}% of an enemy shield pool, before your guns fire`,
      };
    case "beam-turret":
      return {
        label: "BURNS",
        value: `${dmgPts(BEAM_BURN_PER_SEC)} a second as the ray lands — deepening to ×${BEAM_RAMP_MAX} over ${BEAM_RAMP_FULL_S} s of unbroken hold. Ablative armor eats the burn first`,
      };
    case "emp-turret":
      return {
        label: "FIELD DOES",
        value: "Enemy Warden shields stop recharging; enemy energy weapons cycle slow",
      };
    case "aegis-interceptor":
      return {
        label: "STOPS",
        value: "A share of the siege shells aimed at this bunker — never all of them",
      };
    case "targeting-array":
      return {
        label: "SHARPENS",
        value: `Every other gun on this bunker: +${Math.round((TARGETING_ARRAY_SHARPEN - 1) * 100)}% power, while it is fed`,
      };
    case "longeye-post":
      return {
        label: "PAINTS",
        value: "Fed, it paints targets — your Thunder and Trebuchet hit the spot, not a guess",
      };
    case "radar-tower":
      return {
        label: "READS",
        value: "Presence, heading, and a true count of numbers — a satellite never counts",
      };
    case "small-radar":
      return {
        label: "READS",
        value: "Presence, heading, and a true count — inside half the tower's eye",
      };
    case "flak-turret":
      return {
        label: "SHOOTS AT",
        value: "Aircraft and dropships only — it cannot aim down at troops at its feet",
      };
    default:
      return null;
  }
}

export function turretInfo(kind: TurretKind): TurretInfo {
  const spec = TURRETS[kind];
  const cls = turretClassOf(spec);
  const rows: TurretInfoRow[] = [{ label: "CLASS", value: cls.label }];

  // RANGE — what it reaches. Support pieces with no reach work on
  // their own bunker; the Radar's reach is what it SEES.
  if (spec.rangeM > 0) {
    rows.push({
      label: kind === "radar-tower" || kind === "small-radar" ? "SEES OUT TO" : "RANGE",
      value: fmtM(spec.rangeM),
    });
  } else {
    rows.push({ label: "WORKS ON", value: "This bunker only" });
  }

  // RATE — weapons only. cycleS 0 on a weapon = continuous fire.
  if (spec.weapon) {
    rows.push({
      label: "FIRES",
      value:
        spec.cycleS === 0
          ? "Non-stop, while fed"
          : spec.cycleS === 60
            ? "One shot a minute"
            : spec.cycleS === 1
              ? "Every second"
              : `Every ${spec.cycleS} seconds`,
    });
  }

  // DAMAGE / effect — designated numbers where the owner struck
  // them; effect lines for the field pieces; roster fight power
  // for the undesignated guns (named as power, never as damage).
  const eff = effectRow(spec);
  if (eff) rows.push(eff);
  else if (spec.power > 0) {
    // Undesignated guns: the roster's fight power, named as power.
    const gloss =
      kind === "chaingun"
        ? "shreds infantry, glances off armor"
        : kind === "plasma-lance"
          ? "burns armor hardest"
          : "";
    rows.push({ label: "FIGHT POWER", value: gloss ? `${spec.power} — ${gloss}` : `${spec.power}` });
  }

  // FEED — the Supply Law line: drawn from THIS bunker's depot.
  if (spec.kind === "supply-turret") {
    rows.push({ label: "DEPOT ROOM", value: `+${Math.round(spec.capBonusFrac * 100)}% in this depot`, feed: true });
    rows.push({
      label: "REFILL",
      value: `×${spec.refillMultOwn} here · ×${spec.refillMultLinked} to a linked neighbour`,
      feed: true,
    });
  } else if (spec.feedPerFight > 0) {
    rows.push({ label: "FEED", value: `${spec.feedPerFight} a fight — from this bunker's depot`, feed: true });
  }

  // MOUNT — the smallest bunker that takes it, when there is one.
  if (spec.minSize) {
    rows.push({
      label: "MOUNTS ON",
      value: spec.minSize === "fortress" ? "A Fortress only" : "A Bastion or a Fortress",
    });
  }

  return { kind, classLabel: cls.label, classGloss: cls.gloss, blurb: BLURB[kind], rows, optimum: OPTIMUM[kind] };
}
