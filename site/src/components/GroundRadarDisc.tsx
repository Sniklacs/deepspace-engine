// ============================================================================
// THE GROUND RADAR DISC — the glass itself (owner, Nov 2 2026: "some
// kind of a radar or something so I can see where I am on a map
// overall"). The model (game/ground/ground-radar-disc.ts) owns every
// number; this file only draws it:
//
//   · the hero at the center, his heading cone on his facing, N up;
//   · the beachhead's own rectangle, so the picture reads as a map;
//   · bunkers by holder color — presence, never a count;
//   · his own assets as PICTOGRAMS — a picture of the thing itself
//     (THE PICTOGRAM LAW, owner, Nov 8 2026: a gun for a turret, a
//     hull for the ship, a vehicle, three soldiers, a house);
//   · tower-gated contacts as anonymous RED presence dots — the
//     enemy never gets a picture, a kind, or a count;
//   · with a gun selected in the Optics, its range ring around its
//     stand and every enemy presence inside the reach lit with a halo.
//
// WINDOW LAW: the glass shrinks to a chip (the chip restores it) and
// closes with a real ✕ — the Radar rail tab brings it back. THE TAP:
// pressing the glass asks for the WAY HOME — GroundView lights the
// door's beacon and the edge arrow. It never leaves the ground:
// since the NO DEATH-DODGE ruling (owner, Nov 6 2026) there is no
// tap-to-leave anywhere in the game; the only way off a ground is
// the command center's door, walked to. The door itself stands on
// this glass as its own glyph (▯), plotted exact like his own
// assets — the one mark that is also his way out.
// ============================================================================

import { useEffect, useId, useRef, useState } from "react";
import { useDeviceSettings, useT } from "./i18n/I18n";
import { RADAR_SCALE_MAX, RADAR_SCALE_MIN, setDeviceRadarScale } from "../game/i18n";
import type { AvatarRelation, RadarDiscModel } from "../game/ground/ground-radar-disc";
import type { HolderKind } from "../game/ground/ground-model";

/** THE RADAR'S OWN GEOMETRY (owner, Nov 15 2026 — "Make the radar
 *  sizable by itself"): the ground disc's design stand is 9.5rem
 *  (152px) at factor 1, priced by the device record's radarScale
 *  ALONE — the HUD scale dial no longer touches any radar, so a
 *  player who runs his dials down for small buttons keeps the
 *  radar at the size HE set for the radar. The band lives in
 *  game/i18n/device.ts (RADAR_SCALE_MIN/MAX, pencils). */
export const RADAR_BASE_PX = 152;
/** The mini disc's design stand (5.25rem) — the same factor,
 *  clamped to stay a mini: [64px, 120px]. */
export const RADAR_MINI_BASE_PX = 84;
/** THE HIT-AREA FLOOR (owner amendment, Nov 15 2026 — "let alone
 *  target something"): a mark's tap target never shrinks below a
 *  fingertip, whatever the disc's size — the hit circle may stand
 *  larger than the picture it names. 44px diameter, the standing
 *  thumb-honest target. */
export const RADAR_HIT_MIN_DIAMETER_PX = 44;

// THE COLOR LAW (owner, Nov 8 2026 — the palette completed the
// same morning): own assets read emerald, the enemy (the Chorus)
// reads RED, NEUTRALS read BLUE — "these are neutral bunkers,
// these are neutral players, 'cause we're going to start putting
// in alliance pacts soon" — and ALIGNED reads PURPLE. The pacts
// landed with the diplomacy build (Nov 9 2026): holderOf resolves
// the HolderKind union from the stance book, and "other" (neutral
// blue) now stands beside "aligned" (purple) and "enemy" (war
// status, red) — the split this palette always promised. Unclaimed
// ground (none) is nobody's holding: the dim empty.
const HOLDER_FILL: Record<HolderKind, string> = {
  mine: "#34d399", // emerald — his ground
  chorus: "#f87171", // red — the Chorus, the enemy
  other: "#60a5fa", // BLUE — a neutral commander's ground (was amber)
  none: "rgba(255,255,255,0.35)", // dim — unclaimed
  aligned: "#c084fc", // PURPLE — an alliance pact (diplomacy, Nov 9 2026)
  enemy: "#ef4444", // RED — a declared war status (diplomacy, Nov 9 2026)
};

/** ALIGNED = PURPLE (owner, Nov 8 2026). Stood dormant in the legend
 *  until the diplomacy build (Nov 9 2026) wired the pact states:
 *  holderOf now resolves "aligned" / "enemy" from the stance book,
 *  and this is the colour they paint. */
export const ALIGNED_FILL = "#c084fc";

/** An avatar's colour IS its relationship (THE COLOR LAW): his own
 *  people emerald, ALIGNED purple, NEUTRAL blue. No red entry
 *  exists — an enemy avatar is a presence dot, never an avatar. */
const AVATAR_FILL: Record<AvatarRelation, string> = {
  mine: "#34d399",
  aligned: ALIGNED_FILL,
  neutral: "#60a5fa",
};

/** A meter read a man can parse at a glance: rounded, thousands
 *  separated (19,006 — not 19006). The on-plot range labels and the
 *  caption speak this one shape. */
export function fmtMeters(m: number): string {
  return `${Math.round(m).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")} m`;
}

function conePoints(headingDeg: number, halfDeg: number, r: number): string {
  const pts: string[] = ["0,0"];
  for (const s of [-1, 1]) {
    const b = ((headingDeg + s * halfDeg) * Math.PI) / 180;
    pts.push(`${(Math.sin(b) * r).toFixed(3)},${(-Math.cos(b) * r).toFixed(3)}`);
  }
  return pts.join(" ");
}

// ============================================================================
// THE PICTOGRAMS (owner, Nov 8 2026 — THE PICTOGRAM LAW: "Make the
// command ship look like a ship. I want it to look like something
// that people recognize right off the bat — they don't have to
// memorize a fucking legend everywhere they go.") Every radar mark
// is a PICTURE of the thing itself, drawn in this glass's vector
// idiom at disc scale, centered on the blip's (0,0):
//   · turret — an artillery gun in profile: base block, breech, and
//     the barrel angled up off it (the ■ square is STRUCK — too
//     easily confused);
//   · ship — the PENTAGON ⬟ (owner refinement, Nov 8 2026: the
//     same morning's top-down hull is superseded for ships —
//     ordinary ships wear the pentagon plain; the COMMAND SHIP
//     wears it crowned with a halo or a dot, his pick pending —
//     the crown slot rides the model as the commandShip flag);
//   · buggy — a vehicle in profile: body, cabin, two wheels
//     (the ▲ triangle is struck);
//   · squad — three soldiers on foot: heads, bodies, legs
//     (the ✚ plus is struck);
//   · base — a house: roof, walls, a door (the ◆ diamond is
//     struck);
//   · door — the doorway that already stood (frame + leaf seam)
//     reads as a door; it stands untouched.
//   · avatar — a PERSON: head, shoulders, legs — heroes and player
//     avatars marked as individuals (owner, Nov 8 2026), colored
//     by the relationship law: own emerald, ALIGNED purple,
//     NEUTRAL blue. An enemy hero is never drawn as an avatar —
//     he is a plain red presence dot like every enemy.
// The legend below draws THE SAME pictures small — backup text,
// never a code to memorize. BattleRadar and the beachhead
// miniature draw canvas twins of the gun and the doorway so every
// radar in the game speaks this one language.
// ============================================================================

export type RadarMarkKind = "turret" | "ship" | "buggy" | "squad" | "base" | "avatar" | "waypoint";

export function RadarMarkGlyph({ kind, tone, commandShip }: { kind: RadarMarkKind; tone?: string; commandShip?: boolean }) {
  switch (kind) {
    case "avatar": {
      // A PERSON — head, shoulders, legs — in the relationship
      // colour (tone). One figure, drawn larger than a squad's
      // little soldiers: an individual is the finer truth.
      const c = tone ?? "#34d399";
      return (
        <g fill={c}>
          <circle cx={0} cy={-0.032} r={0.0205} />
          <path d="M -0.031,0.054 C -0.031,0.006 -0.02,-0.006 0,-0.006 C 0.02,-0.006 0.031,0.006 0.031,0.054 Z" />
          <rect x={-0.021} y={0.054} width={0.016} height={0.02} rx={0.005} />
          <rect x={0.005} y={0.054} width={0.016} height={0.02} rx={0.005} />
        </g>
      );
    }
    case "turret":
      return (
        <g>
          <rect x={-0.032} y={-0.004} width={0.034} height={0.034} fill="#7dd3fc" />
          <line x1={-0.012} y1={0.028} x2={0.084} y2={-0.054} stroke="#7dd3fc" strokeWidth={0.021} strokeLinecap="round" />
          <rect x={-0.064} y={0.026} width={0.128} height={0.026} fill="#7dd3fc" />
          <circle cx={-0.04} cy={0.058} r={0.0145} fill="#7dd3fc" />
          <circle cx={0.04} cy={0.058} r={0.0145} fill="#7dd3fc" />
        </g>
      );
    case "ship":
      // SHIPS ARE PENTAGONS (owner refinement, Nov 8 2026 — this
      // supersedes the same morning's top-down hull for ships
      // only): every ship wears the pentagon ⬟; the COMMAND SHIP
      // wears it crowned. THE CROWN IS RULED (owner, Nov 9 2026):
      // the pentagon with THE DOT — a small dot above the pentagon.
      // The halo is struck. The hull drawing is retired.
      return (
        <g>
          <polygon
            points="0,-0.085 0.081,-0.026 0.05,0.069 -0.05,0.069 -0.081,-0.026"
            fill="#f59e0b"
            stroke="#fff7ed"
            strokeWidth={0.011}
          />
          {commandShip && (
            <circle
              data-testid="command-ship-dot"
              cx={0}
              cy={-0.128}
              r={0.027}
              fill="#f59e0b"
              stroke="#fff7ed"
              strokeWidth={0.009}
            />
          )}
        </g>
      );
    case "buggy":
      return (
        <g fill="#fbbf24">
          <rect x={-0.07} y={0.002} width={0.142} height={0.025} rx={0.006} />
          <rect x={-0.031} y={-0.021} width={0.05} height={0.024} rx={0.005} />
          <circle cx={-0.041} cy={0.039} r={0.0175} fill="#111827" stroke="#fbbf24" strokeWidth={0.008} />
          <circle cx={0.043} cy={0.039} r={0.0175} fill="#111827" stroke="#fbbf24" strokeWidth={0.008} />
        </g>
      );
    case "squad":
      return (
        <g stroke="#34d399" strokeWidth={0.0135} strokeLinecap="round" fill="none">
          {[-0.049, 0, 0.049].map((fx) => (
            <g key={fx}>
              <circle cx={fx} cy={-0.031} r={0.0125} />
              <line x1={fx} y1={-0.017} x2={fx} y2={0.017} />
              <line x1={fx} y1={0.017} x2={fx - 0.0115} y2={0.049} />
              <line x1={fx} y1={0.017} x2={fx + 0.0115} y2={0.049} />
            </g>
          ))}
        </g>
      );
    case "base":
      return (
        <g>
          <polygon points="-0.068,0.002 0,-0.06 0.068,0.002" fill="none" stroke="#34d399" strokeWidth={0.016} strokeLinejoin="round" />
          <rect x={-0.05} y={0.002} width={0.1} height={0.056} fill="rgba(2,10,18,0.6)" stroke="#34d399" strokeWidth={0.015} />
          <rect x={-0.011} y={0.02} width={0.022} height={0.038} fill="none" stroke="#34d399" strokeWidth={0.009} />
        </g>
      );
    case "waypoint": {
      // A WAYPOINT — a planted FLAG (owner, Nov 9 2026: the
      // player's own navigation marks): a pole and a pennant, in
      // the tone the caller sets (the active mark amber, the
      // standing marks sky). A flag reads as "go here" at a
      // glance on any glass — the aerial-navigation beacon.
      const c = tone ?? "#7dd3fc";
      return (
        <g>
          <line x1={-0.012} y1={0.07} x2={-0.012} y2={-0.062} stroke={c} strokeWidth={0.016} strokeLinecap="round" />
          <polygon points="-0.012,-0.062 0.062,-0.038 -0.012,-0.014" fill={c} />
          <ellipse cx={-0.012} cy={0.072} rx={0.032} ry={0.01} fill={c} opacity={0.55} />
        </g>
      );
    }
  }
}

/** A pictogram standing at a disc point, wrapped with the blip's
 *  test hooks (the drives read kind + disc position off the group). */
function DiscMark({
  kind,
  at,
  testid,
  tone,
  commandShip,
  onTap,
  hitR,
}: {
  kind: RadarMarkKind;
  at: { x: number; y: number };
  testid: string;
  tone?: string;
  commandShip?: boolean;
  onTap?: () => void;
  /** the tap target's radius, in disc units — floored by the
   *  glass at RADAR_HIT_MIN_DIAMETER_PX of real screen, so a mark
   *  stays tappable even when the disc stands small. */
  hitR: number;
}) {
  return (
    <g
      data-testid={testid}
      data-kind={kind}
      data-disc-x={at.x.toFixed(3)}
      data-disc-y={at.y.toFixed(3)}
      data-command-ship={commandShip ? "1" : undefined}
      transform={`translate(${at.x} ${at.y})`}
    >
      <RadarMarkGlyph kind={kind} tone={tone} commandShip={commandShip} />
      {/* THE HIT AREA (the keystone): a thumb-honest circle over
          the picture — its radius is the reach the glass's tap
          field resolves against (NEAREST MARK WINS, below), and
          its measured size is what the size proofs read. It takes
          no pointer events itself; the tap field over the whole
          glass does the answering. */}
      {onTap && (
        <circle
          data-testid={`${testid}-hit`}
          cx={0}
          cy={0}
          r={hitR}
          fill="transparent"
          pointerEvents="none"
        />
      )}
    </g>
  );
}

/** An annular sector path in disc polar coords (0° = up, clockwise)
 *  — the shape of an enemy hero's presence warning. */
function presenceSectorPath(midDeg: number, halfDeg: number, rIn: number, rOut: number): string {
  const P = (deg: number, r: number): string => {
    const a = (deg * Math.PI) / 180;
    return `${(r * Math.sin(a)).toFixed(3)},${(-r * Math.cos(a)).toFixed(3)}`;
  };
  const a0 = midDeg - halfDeg;
  const a1 = midDeg + halfDeg;
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${P(a0, rIn)} L ${P(a0, rOut)} A ${rOut.toFixed(3)} ${rOut.toFixed(3)} 0 ${large} 1 ${P(a1, rOut)} L ${P(a1, rIn)} A ${rIn.toFixed(3)} ${rIn.toFixed(3)} 0 ${large} 0 ${P(a0, rIn)} Z`;
}

/** THE GLASS ITSELF — the one shared disc renderer (owner,
 *  Nov 8 2026: ONE mark language on every radar in the game). The
 *  standing disc below wears it with its Window-Law chrome; the
 *  COCKPIT's dash binnacle (components/CockpitDash.tsx) wears the
 *  very same glass set into the dash — same marks, same colours,
 *  same tap-to-designate seam, so a player never learns two radars.
 *  Marks are tappable exactly when a resolver is handed in (the
 *  mini's dress passes none — its tap is the way back, below). */
export function RadarDiscGlass({
  model,
  onMarkTap,
}: {
  model: RadarDiscModel;
  onMarkTap?: (mark: { kind: string; id: string }) => void;
}) {
  const clipId = useId();
  const ring = model.ring;
  const tappable = typeof onMarkTap === "function";
  const tap = (kind: string, id: string) => (tappable ? () => onMarkTap!({ kind, id }) : undefined);
  // THE HIT-AREA FLOOR, measured (owner amendment, Nov 15 2026):
  // the glass watches its own rendered size and prices every
  // mark's tap target in REAL pixels — the radius in disc units
  // grows as the disc shrinks, so the target never falls below
  // RADAR_HIT_MIN_DIAMETER_PX of fingertip. Capped at 0.65 units:
  // past that the targets would swallow the whole glass (at the
  // smallest stand the cap, not the floor, prices the target —
  // ≈42px on a 71px disc). An unmeasured glass (first paint, a
  // test rig) keeps the shipped 0.15 — the pre-amendment truth
  // at design size.
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [pxPerUnit, setPxPerUnit] = useState(0);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => setPxPerUnit(el.getBoundingClientRect().width / 2.18);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const hitR =
    pxPerUnit > 0
      ? Math.min(0.65, Math.max(0.15, RADAR_HIT_MIN_DIAMETER_PX / 2 / pxPerUnit))
      : 0.15;

  // NEAREST MARK WINS (Nov 15 2026 — the sizing amendment: "I can't
  // see anything on that small thing let alone target something").
  // Where fingertip halos overlap — the spawn cluster: the hero, his
  // ship and his buggy inside twenty meters of each other — paint
  // order used to decide which mark a tap designated, and the mark
  // the player AIMED at lost to whichever halo painted last. Now one
  // tap field covers the glass and a tap designates the mark whose
  // CENTER stands nearest the tap, inside the same hit radius the
  // halos promise. The per-mark halo circles stay in the tree (they
  // carry the testids and the measured target size) but take no
  // pointer events. A tap with no point mark in reach falls to the
  // enemy-presence sectors (a containing sector answers, as it did
  // when its own path took the tap), and a tap on truly empty glass
  // bubbles on to the disc's own press handling, exactly as before.
  const tapCandidates: { x: number; y: number; kind: string; id: string }[] = [];
  if (tappable) {
    for (const b of model.bunkers) tapCandidates.push({ x: b.at.x, y: b.at.y, kind: "bunker", id: b.id });
    for (const t of model.turrets) tapCandidates.push({ x: t.at.x, y: t.at.y, kind: "turret", id: t.id });
    for (const v of model.vehicles) tapCandidates.push({ x: v.at.x, y: v.at.y, kind: v.kind === "ship" ? "ship" : "buggy", id: v.id });
    for (const s of model.troops) tapCandidates.push({ x: s.at.x, y: s.at.y, kind: "squad", id: s.id });
    for (const a of model.avatars) tapCandidates.push({ x: a.at.x, y: a.at.y, kind: "avatar", id: a.id });
    for (const b of model.bases) tapCandidates.push({ x: b.at.x, y: b.at.y, kind: "base", id: b.id });
    for (const w of model.waypoints) tapCandidates.push({ x: w.at.x, y: w.at.y, kind: "waypoint", id: w.id });
    for (const c of model.contacts) tapCandidates.push({ x: c.at.x, y: c.at.y, kind: "contact", id: c.id });
    // THE DOOR (hud fix, Nov 22 2026): the doorway glyph stood on
    // the glass like every mark but was never in the tap field —
    // a visible mark that answered nothing (EVERYTHING IS
    // CLICKABLE). It designates like his own assets do.
    if (model.door) tapCandidates.push({ x: model.door.x, y: model.door.y, kind: "door", id: "door" });
  }
  const tapPoint = (e: { clientX: number; clientY: number }): { x: number; y: number } | null => {
    const el = svgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * 2.18 - 1.09,
      y: ((e.clientY - rect.top) / rect.height) * 2.18 - 1.09,
    };
  };
  const nearestTapMark = (e: { clientX: number; clientY: number }): { kind: string; id: string } | null => {
    const p = tapPoint(e);
    if (!p) return null;
    let best: { kind: string; id: string } | null = null;
    let bestD = hitR;
    for (const c of tapCandidates) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d <= bestD) { bestD = d; best = c; }
    }
    if (best) return best;
    // No point mark in reach — a containing presence sector answers
    // (polar test in the sector path's own convention: 0° = up,
    // clockwise; x = r·sin(a), y = −r·cos(a)).
    const r = Math.hypot(p.x, p.y);
    if (r > 0) {
      let bearing = (Math.atan2(p.x, -p.y) * 180) / Math.PI;
      if (bearing < 0) bearing += 360;
      for (const s of model.heroPresence) {
        if (r < s.rIn || r > s.rOut) continue;
        let diff = Math.abs(bearing - s.midDeg) % 360;
        if (diff > 180) diff = 360 - diff;
        if (diff <= s.halfWidthDeg) return { kind: "presence", id: s.id };
      }
    }
    return null;
  };

  return (
    <svg ref={svgRef} viewBox="-1.09 -1.09 2.18 2.18" className="h-full w-full">
      <defs>
        <clipPath id={clipId}>
          <circle cx={0} cy={0} r={1} />
        </clipPath>
      </defs>
      <circle cx={0} cy={0} r={1} fill="rgba(2,10,18,0.72)" stroke="rgba(186,230,253,0.45)" strokeWidth={0.014} />
      <g clipPath={`url(#${clipId})`}>
        {/* the front's own rectangle */}
        <polygon
          points={model.frame.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(" ")}
          fill="rgba(125,211,252,0.05)"
          stroke="rgba(186,230,253,0.28)"
          strokeWidth={0.01}
        />
        {/* the half-rim ring — under range compression (sqrt), half
            the rim's distance plots at sqrt(0.5) of the radius */}
        <circle cx={0} cy={0} r={0.707} fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth={0.008} strokeDasharray="0.04 0.03" />
        {/* THE RANGE, ON THE PLOT (hud fix, Nov 22 2026 — the owner:
            he saw a contact's number on the glass but the rim's own
            range stood only in the caption under it, where a man in
            a fight never looks). The rim's distance stands AT the
            rim, and the half-rim ring carries its own — both inside
            the glass, both in the glass's own units, readable at a
            glance without leaving the plot. */}
        <text
          data-testid="ground-radar-rim-label"
          x={0}
          y={0.94}
          textAnchor="middle"
          fontSize={0.088}
          fontWeight={700}
          fill="rgba(226,244,255,0.85)"
          stroke="rgba(2,10,18,0.9)"
          strokeWidth={0.022}
          style={{ paintOrder: "stroke" }}
          pointerEvents="none"
        >
          {fmtMeters(model.rimM)}
        </text>
        <text
          data-testid="ground-radar-halfrim-label"
          x={-0.5}
          y={-0.53}
          textAnchor="middle"
          fontSize={0.07}
          fontWeight={600}
          fill="rgba(226,244,255,0.55)"
          stroke="rgba(2,10,18,0.9)"
          strokeWidth={0.02}
          style={{ paintOrder: "stroke" }}
          pointerEvents="none"
        >
          {fmtMeters(model.rimM / 2)}
        </text>
        {/* the selected gun's reach — true meters, clipped by the glass */}
        {ring && (
          <circle
            data-testid="ground-radar-ring"
            data-kind={ring.kind}
            cx={ring.cx}
            cy={ring.cy}
            r={ring.r}
            fill="rgba(252,211,77,0.08)"
            stroke="rgba(252,211,77,0.85)"
            strokeWidth={0.014}
          />
        )}
        {/* ENEMY HERO PRESENCE — a soft red SECTOR, never a point
            (owner, Nov 8 2026: presence, not precision): a vague
            hero is a wide, pulsing wash in his bearing sector; as
            his own movement and fire reveal him, the sector narrows
            and firms. The sector itself is tappable — designated
            AS A MARK, which hands no gun a firing solution. */}
        {model.heroPresence.map((p) => (
          <g key={p.id} data-testid={`ground-radar-presence-${p.id}`} data-firmness={p.firmness.toFixed(2)}>
            <path
              d={presenceSectorPath(p.midDeg, p.halfWidthDeg, p.rIn, p.rOut)}
              fill="#ef4444"
              opacity={0.1 + 0.3 * p.firmness}
              className={p.firmness < 0.5 ? "animate-pulse" : undefined}
              pointerEvents="none"
            />
          </g>
        ))}
        {/* BUNKER HIT AREAS (Nov 15 2026): the bunkers' fingertip
            halos, in the tree beside their glyphs below — like
            every mark's halo they carry the testid and the measured
            target size, and take no pointer events; the tap field
            resolves the nearest center, bunkers included. */}
        {tappable && model.bunkers.map((b) => (
          <circle
            key={`bhit-${b.id}`}
            data-testid={`ground-radar-bunker-${b.id}-hit`}
            cx={b.at.x}
            cy={b.at.y}
            r={hitR}
            fill="transparent"
            pointerEvents="none"
          />
        ))}
        {/* his turrets — ARTILLERY GUNS (owner, Nov 8 2026: the
            ■ square is struck — "make it look more like a gun, like
            an artillery gun"): a base block and a barrel angled up
            off it, a picture of the thing itself. */}
        {model.turrets.map((b) => (
          <DiscMark key={b.id} kind="turret" at={b.at} testid={`ground-radar-turret-${b.id}`} onTap={tap("turret", b.id)} hitR={hitR} />
        ))}
        {/* his machines — PICTURES, not badges (THE PICTOGRAM LAW,
            owner, Nov 8 2026): the buggy is a vehicle in profile —
            body, cabin, wheels (the ▲ is struck); ships wear the
            PENTAGON (owner refinement the same day: the top-down
            hull is superseded for ships — the command ship's crown
            rides the blip's commandShip flag: THE DOT, ruled by the
            owner Nov 9 2026). */}
        {model.vehicles.map((v) => (
          <DiscMark
            key={v.id}
            kind={v.kind === "ship" ? "ship" : "buggy"}
            at={v.at}
            commandShip={v.commandShip}
            testid={`ground-radar-vehicle-${v.id}`}
            onTap={tap(v.kind === "ship" ? "ship" : "buggy", v.id)}
            hitR={hitR}
          />
        ))}
        {/* his squads — THREE SOLDIERS on foot (the ✚ plus is
            struck): heads, bodies, legs — people, read at a glance. */}
        {model.troops.map((s) => (
          <DiscMark key={s.id} kind="squad" at={s.at} testid={`ground-radar-troop-${s.id}`} onTap={tap("squad", s.id)} hitR={hitR} />
        ))}
        {/* AVATARS — a PERSON each (owner, Nov 8 2026: heroes on
            the radar, marked): his own people standing individually
            draw as individual figures in the relationship colour.
            An enemy individual NEVER stands here — he is a red
            contact dot above, anonymous, by law. */}
        {model.avatars.map((a) => (
          <DiscMark
            key={a.id}
            kind="avatar"
            at={a.at}
            tone={AVATAR_FILL[a.relation]}
            testid={`ground-radar-avatar-${a.id}`}
            onTap={tap("avatar", a.id)}
            hitR={hitR}
          />
        ))}
        {/* his forward bases — HOUSES (the ◆ diamond is struck):
            a roof over walls with a door in it — home, at a glance. */}
        {model.bases.map((b) => (
          <DiscMark key={b.id} kind="base" at={b.at} testid={`ground-radar-base-${b.id}`} onTap={tap("base", b.id)} hitR={hitR} />
        ))}
        {/* THE DOOR — a doorway: frame + the leaf's seam. The only
            way off the ground, drawn exact like his own assets, in
            the guidance's own sky color so the eye learns one hue
            for "home". Shape first: a tall rectangle reads as a
            door at any size, mini included. */}
        {model.door && (
          <g data-testid="ground-radar-door" data-disc-x={model.door.x.toFixed(3)} data-disc-y={model.door.y.toFixed(3)}>
            <rect
              x={model.door.x - 0.052}
              y={model.door.y - 0.068}
              width={0.104}
              height={0.136}
              fill="rgba(2,10,18,0.85)"
              stroke="rgba(0,0,0,0.65)"
              strokeWidth={0.026}
            />
            <rect
              x={model.door.x - 0.052}
              y={model.door.y - 0.068}
              width={0.104}
              height={0.136}
              fill="none"
              stroke="#7dd3fc"
              strokeWidth={0.017}
            />
            <line
              x1={model.door.x}
              y1={model.door.y - 0.068}
              x2={model.door.x}
              y2={model.door.y + 0.068}
              stroke="#7dd3fc"
              strokeWidth={0.011}
            />
          </g>
        )}
        {/* bunkers — presence in holder color, never a count */}
        {model.bunkers.map((b) => (
          <g key={b.id}>
            {b.inRange && (
              <circle cx={b.at.x} cy={b.at.y} r={0.095} fill="none" stroke="#fca5a5" strokeWidth={0.02} className="animate-pulse" pointerEvents="none" />
            )}
            <circle
              data-testid={`ground-radar-bunker-${b.id}`}
              data-holder={b.holder}
              data-in-range={b.inRange ? "1" : undefined}
              cx={b.at.x}
              cy={b.at.y}
              r={0.046}
              fill={HOLDER_FILL[b.holder]}
              stroke="rgba(0,0,0,0.55)"
              strokeWidth={0.01}
              pointerEvents="none"
            />
          </g>
        ))}
        {/* tower-gated contacts — anonymous RED presence dots
            (THE COLOR LAW: the enemy gets no pictogram, no kind,
            no count — a plain red dot. It drew rose #fda4af until
            this pass; plain red #ef4444 is the law.) */}
        {model.contacts.map((c) => (
          <g key={c.id}>
            {c.inRange && (
              <circle cx={c.at.x} cy={c.at.y} r={0.07} fill="none" stroke="#fca5a5" strokeWidth={0.018} className="animate-pulse" />
            )}
            <circle
              data-testid={`ground-radar-contact-${c.id}`}
              data-in-range={c.inRange ? "1" : undefined}
              cx={c.at.x}
              cy={c.at.y}
              r={0.027}
              fill="#ef4444"
            />
            {/* FULL-NAV RANGE (owner, Nov 9 2026 — the scope reads
                like a fighter jet's): how far away it is, in true
                meters, under the dot. Contacts are tower-gated
                exact places, so the number is lawful here. Enemy
                HERO presence never gets one — its sector above
                carries no rangeM field at all. */}
            {typeof c.rangeM === "number" && (
              <text
                data-testid={`ground-radar-contact-${c.id}-range`}
                x={c.at.x}
                y={c.at.y + 0.105}
                textAnchor="middle"
                fontSize={0.082}
                fontWeight={600}
                fill="rgba(255,255,255,0.78)"
              >
                {c.rangeM}
              </text>
            )}
            {/* THE KEYSTONE TAP: the dot is small; the TARGET is
                thumb-sized. Tapping the enemy names him to the
                designator (GroundView resolves it — squads attack
                the mark, a selected gun takes it too). */}
            {tappable && (
              <circle
                data-testid={`ground-radar-contact-${c.id}-hit`}
                cx={c.at.x}
                cy={c.at.y}
                r={hitR}
                fill="transparent"
                pointerEvents="none"
              />
            )}
          </g>
        ))}
        {/* HIS WAYPOINTS — planted FLAGS (owner, Nov 9 2026):
            his own navigation marks, exact like his assets. The
            ACTIVE mark wears amber and a standing ring; the rest
            wear sky. The name rides above the flag and, in
            full-nav, its true-meter range below — the aerial
            beacon read. Tapping a flag designates the mark (the
            course seam), never a firing solution. */}
        {model.waypoints.map((w) => (
          <g key={w.id}>
            {w.active && (
              <circle cx={w.at.x} cy={w.at.y} r={0.085} fill="none" stroke="#fbbf24" strokeWidth={0.016} className="animate-pulse" />
            )}
            <DiscMark
              kind="waypoint"
              at={w.at}
              tone={w.active ? "#fbbf24" : "#7dd3fc"}
              testid={`ground-radar-waypoint-${w.id}`}
              onTap={tap("waypoint", w.id)}
              hitR={hitR}
            />
            <text
              x={w.at.x}
              y={w.at.y - 0.095}
              textAnchor="middle"
              fontSize={0.078}
              fontWeight={700}
              fill={w.active ? "rgba(253,230,138,0.95)" : "rgba(186,230,253,0.85)"}
            >
              {w.name}
            </text>
            {typeof w.rangeM === "number" && (
              <text
                data-testid={`ground-radar-waypoint-${w.id}-range`}
                x={w.at.x}
                y={w.at.y + 0.135}
                textAnchor="middle"
                fontSize={0.082}
                fontWeight={600}
                fill="rgba(255,255,255,0.78)"
              >
                {w.rangeM}
              </text>
            )}
          </g>
        ))}
        {/* the heading cone + the hero at the center of his war */}
        <polygon
          data-testid="ground-radar-cone"
          data-heading={Math.round(model.headingDeg)}
          points={conePoints(model.headingDeg, 17, 0.3)}
          fill="rgba(255,255,255,0.28)"
        />
        <circle cx={0} cy={0} r={0.037} fill="#ffffff" stroke="rgba(0,0,0,0.7)" strokeWidth={0.012} />
      </g>
      <text x={0} y={-0.885} textAnchor="middle" fontSize={0.115} fontWeight={700} fill="rgba(254,243,199,0.95)">
        N
      </text>
      {/* THE TAP FIELD (Nov 15 2026): one transparent field over the
          whole glass — the only pointer surface the marks have. A
          press that starts within a mark's reach belongs to that
          mark (it never arms the empty-ground long-press, the same
          law the halo circles kept); a click in a mark's reach
          designates the NEAREST mark; anything else passes through
          to the disc's own handling untouched. */}
      {tappable && (
        <rect
          data-testid="ground-radar-tapfield"
          x={-1.09}
          y={-1.09}
          width={2.18}
          height={2.18}
          fill="transparent"
          pointerEvents="all"
          onPointerDown={(e) => {
            if (nearestTapMark(e)) e.stopPropagation();
          }}
          onClick={(e) => {
            const mark = nearestTapMark(e);
            if (mark) {
              e.stopPropagation();
              onMarkTap!({ kind: mark.kind, id: mark.id });
            }
          }}
        />
      )}
    </svg>
  );
}

/** The glass's long-press beat — the game's standing long-press
 *  vocabulary (the comms long-press is the same 520 ms), long
 *  enough to never fire on a tap, short enough to feel owned. */
export const GLASS_LONG_PRESS_MS = 520;

export default function GroundRadarDisc({
  model,
  mode,
  gunName,
  onMinimize,
  onRestore,
  onClose,
  onGuide,
  onGlassLongPress,
  onGlassTap,
  mini,
  onMiniTap,
  onMarkTap,
  markRead,
}: {
  model: RadarDiscModel;
  mode: "full" | "chip";
  /** The selected optics gun's display name (ring caption). */
  gunName: string | null;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
  /** The glass's tap: ask for the way home (the door's guidance) —
   *  never a leave. GroundView owns the guidance. */
  onGuide: () => void;
  /** THE EMPTY-GROUND LONG-PRESS (owner, Nov 9 2026 — waypoints):
   *  holding a press on EMPTY glass (never on a mark — marks stop
   *  the press at their own hit areas) offers a waypoint at that
   *  spot. The point arrives in disc coords (rim = 1); GroundView
   *  inverts it to the ground. Standing full disc only — the mini
   *  and the chip carry no such door. */
  onGlassLongPress?: (pt: { x: number; y: number }) => void;
  /** THE GLASS TAP, POINTED (patrol clip, Nov 26 2026): while the
   *  host is collecting points on the glass (a patrol draft), a tap
   *  on empty glass reports its disc point here INSTEAD of asking
   *  for the way home — the host owns the tap for the draft's life,
   *  and the guide returns the moment this is no longer handed in.
   *  Marks still take their own taps first (onMarkTap). */
  onGlassTap?: (pt: { x: number; y: number }) => void;
  /** THE HOT SWITCH'S SURVIVOR (owner, Nov 6 2026): the mini disc —
   *  small in the corner, still live, and its tap restores the HUD
   *  (it never opens the map in this dress). */
  mini?: boolean;
  onMiniTap?: () => void;
  /** THE KEYSTONE (owner, Nov 8 2026): a tap on a MARK names it —
   *  "I want to be able to click on these on the screen, because
   *  if I want to use my designator I need to be able to click on
   *  a target." GroundView resolves the named mark into a
   *  designation (the wheel's seam). Full disc only: the mini's
   *  tap is the way back (restore), and its size cannot honestly
   *  carry a thumb target — named, not faked. */
  onMarkTap?: (mark: { kind: string; id: string }) => void;
  /** THE MARK READOUT (hud fix, Nov 22 2026): the tapped mark's
   *  answer, standing as the caption stack's first line — his own
   *  marks named with their exact distance, enemies presence-grade
   *  (class, bearing, distance band — never a number). GroundView
   *  composes it from the standing designation on the disc's own
   *  tick, so the distance stays live as he walks. Absent = no mark
   *  tapped (or its designation cleared); the line simply isn't
   *  there, like every honest caption here. */
  markRead?: string | null;
}) {
  const t = useT();
  const ring = model.ring;
  // THE RADAR'S OWN SIZE (owner, Nov 15 2026): the stored factor
  // prices this frame — NOT the HUD dial. While the corner handle
  // is dragged, a live local factor stands in; letting go writes
  // the number to the device record and the local one steps aside.
  const device = useDeviceSettings();
  const [dragScale, setDragScale] = useState<number | null>(null);
  const effScale = dragScale ?? device.radarScale;
  // THE CORNER DRAG (owner, Nov 15 2026): the scale is read off
  // the pointer's distance from the glass's left edge — the frame
  // is anchored at the left and grows rightward, so the edge the
  // finger holds IS the width it names. Captured at drag start;
  // the anchor never moves mid-drag.
  const glassWrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; left: number } | null>(null);
  const scaleAt = (clientX: number): number => {
    const left = dragRef.current?.left ?? 0;
    return Math.min(RADAR_SCALE_MAX, Math.max(RADAR_SCALE_MIN, (clientX - left) / RADAR_BASE_PX));
  };
  const glass = <RadarDiscGlass model={model} onMarkTap={mini ? undefined : onMarkTap} />;
  // The empty-glass long-press (waypoints): a press held on the
  // glass itself arms a timer; a tap, a drift, or a release
  // disarms it, and a press that started on a mark never reaches
  // here at all (the marks stop the press). When the timer lands,
  // the click that follows is the press's own echo — swallowed,
  // so the way-home tap never fires on the back of an offer.
  const pressRef = useRef<{ x: number; y: number; timer: number } | null>(null);
  const swallowClickRef = useRef(false);
  const glassPointOf = (e: React.PointerEvent | React.MouseEvent): { x: number; y: number } => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2.18 - 1.09,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * 2.18 - 1.09,
    };
  };
  const disarmPress = () => {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };

  if (mini) {
    return (
      <div className="absolute left-2 top-[4.25rem] z-30" data-testid="ground-radar-mini-frame">
        <button
          type="button"
          data-testid="ground-radar-mini"
          aria-label={t("ground.radarDisc.restoreHud", "Bring the HUD back")}
          onClick={onMiniTap}
          className="relative block rounded-full"
          style={{
            // the mini wears the same factor, clamped to stay a
            // mini — [64px, 120px] around its 84px design stand.
            width: Math.min(120, Math.max(64, Math.round(RADAR_MINI_BASE_PX * device.radarScale))),
            height: Math.min(120, Math.max(64, Math.round(RADAR_MINI_BASE_PX * device.radarScale))),
          }}
        >
          {glass}
        </button>
      </div>
    );
  }

  if (mode === "chip") {
    return (
      <div className="absolute left-2 top-[4.25rem] z-20">
        <button
          type="button"
          data-testid="ground-radar-chip"
          onClick={onRestore}
          className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-sky-200/40 bg-sky-950/80 px-3 text-xs font-semibold text-sky-100 shadow-lg"
        >
          <span aria-hidden="true">📡</span> {t("ground.radarDisc.chip", "Radar")}
        </button>
      </div>
    );
  }

  return (
    <div
      className="absolute left-2 top-[4.25rem] z-20 flex flex-col"
      style={{
        width: Math.round(RADAR_BASE_PX * effScale),
        maxWidth: "calc(100vw - 1rem)",
      }}
      data-testid="ground-radar-disc-frame"
      data-radar-scale={effScale.toFixed(2)}
    >
      {/* the chrome row — the Window Law's handles, clear of the glass */}
      <div className="flex items-center justify-between">
        <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-sky-100/90">
          📡 {t("ground.radarDisc.title", "RADAR")}
        </span>
        <span className="flex">
          <button
            type="button"
            data-testid="ground-radar-min"
            aria-label={t("ground.radarDisc.min", "Shrink the radar")}
            onClick={onMinimize}
            className="grid min-h-10 min-w-10 place-items-center text-base text-white/85"
          >
            —
          </button>
          <button
            type="button"
            data-testid="ground-radar-close"
            aria-label={t("ground.radarDisc.close", "Close the radar")}
            onClick={onClose}
            className="grid min-h-10 min-w-10 place-items-center text-base text-white/85"
          >
            ✕
          </button>
        </span>
      </div>
      {/* THE GLASS — one press: the way home lights up (the door's
          beacon + the edge arrow). It is not an exit; there is no
          tap-to-leave. The door on the glass is walked to. */}
      <div className="relative" ref={glassWrapRef}>
      <button
        type="button"
        data-testid="ground-radar-disc"
        aria-label={t("ground.radarDisc.showWayHome", "Show the way home — the door")}
        onClick={(e) => {
          if (swallowClickRef.current) {
            swallowClickRef.current = false;
            return;
          }
          if (onGlassTap) {
            onGlassTap(glassPointOf(e));
            return;
          }
          onGuide();
        }}
        onPointerDown={
          onGlassLongPress
            ? (e) => {
                const pt = glassPointOf(e);
                disarmPress();
                pressRef.current = {
                  ...pt,
                  timer: window.setTimeout(() => {
                    pressRef.current = null;
                    swallowClickRef.current = true;
                    onGlassLongPress(pt);
                  }, GLASS_LONG_PRESS_MS),
                };
              }
            : undefined
        }
        onPointerMove={
          onGlassLongPress
            ? (e) => {
                const armed = pressRef.current;
                if (!armed) return;
                const pt = glassPointOf(e);
                if (Math.hypot(pt.x - armed.x, pt.y - armed.y) > 0.12) disarmPress();
              }
            : undefined
        }
        onPointerUp={onGlassLongPress ? disarmPress : undefined}
        onPointerLeave={onGlassLongPress ? disarmPress : undefined}
        onPointerCancel={onGlassLongPress ? disarmPress : undefined}
        onContextMenu={onGlassLongPress ? (e) => { e.preventDefault(); } : undefined}
        className="relative block w-full rounded-full"
        style={{ aspectRatio: "1" }}
      >
        {glass}
      </button>
      {/* THE SIZE HANDLE (owner, Nov 15 2026 — "sizable by
          itself", where he stands): drag the corner and the glass
          grows or shrinks under the finger, live — letting go
          writes his number to the device record. A fixed 40px
          hand, priced by NO dial, so it stays grabbable at the
          smallest glass and the lowest settings. Arrow keys step
          it too, and commit on the spot. */}
      <button
        type="button"
        data-testid="ground-radar-resize"
        aria-label={t("ground.radarDisc.resize", "Drag to size the radar")}
        className="absolute -bottom-1 -right-1 z-10 grid h-10 w-10 cursor-nwse-resize touch-none select-none place-items-center rounded-full border border-sky-200/50 bg-sky-950/85 text-sm text-sky-100 shadow-lg"
        onPointerDown={(e) => {
          e.stopPropagation();
          const wrap = glassWrapRef.current;
          if (!wrap) return;
          dragRef.current = { pointerId: e.pointerId, left: wrap.getBoundingClientRect().left };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          setDragScale(scaleAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (dragRef.current && e.pointerId === dragRef.current.pointerId) {
            setDragScale(scaleAt(e.clientX));
          }
        }}
        onPointerUp={(e) => {
          if (!dragRef.current) return;
          const final = scaleAt(e.clientX);
          dragRef.current = null;
          setDragScale(null);
          setDeviceRadarScale(final);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragScale(null);
        }}
        onKeyDown={(e) => {
          const step =
            e.key === "ArrowRight" || e.key === "ArrowUp"
              ? 0.05
              : e.key === "ArrowLeft" || e.key === "ArrowDown"
                ? -0.05
                : 0;
          if (step !== 0) {
            e.preventDefault();
            setDeviceRadarScale(device.radarScale + step);
          }
        }}
      >
        <span aria-hidden="true">⤡</span>
      </button>
      </div>
      {/* the captions — one fact per line, nothing to decode */}
      <div className="pointer-events-none mt-0.5 flex flex-col items-start gap-0.5">
        {markRead ? (
          <span
            data-testid="ground-radar-markread"
            className="rounded border border-amber-200/40 bg-black/70 px-1.5 py-0.5 text-[11px] font-bold text-amber-100"
          >
            {markRead}
          </span>
        ) : null}
        <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">
          {t("ground.radarDisc.rim", "Rim {m} m — the whole front", { m: Math.round(model.rimM) })}
        </span>
        {ring && (
          <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
            {t("ground.radarDisc.ring", "{name} reach {m} m", { name: gunName ?? ring.kind, m: ring.rangeM })}
          </span>
        )}
        {/* THE COLOR LAW as a caption: a dot in the class's own
            color beside its word — yours, enemy, NEUTRAL (blue),
            empty. */}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white/70">
          {(
            [
              ["#34d399", t("ground.radarDisc.classYours", "yours")],
              ["#ef4444", t("ground.radarDisc.classEnemy", "enemy")],
              ["#60a5fa", t("ground.radarDisc.classNeutral", "neutral")],
              [ALIGNED_FILL, t("ground.radarDisc.classAligned", "aligned")],
              ["rgba(255,255,255,0.35)", t("ground.radarDisc.classEmpty", "empty")],
            ] as [string, string][]
          ).map(([color, word]) => (
            <span key={word} className="flex items-center gap-1">
              <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
              {word}
            </span>
          ))}
        </span>
        {/* THE LEGEND (THE PICTOGRAM LAW): the marks are pictures
            that need no legend; this row is backup text only — the
            SAME pictures, small, each with its word. */}
        <span className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white/70">
          {(
            [
              ["avatar", t("ground.radarDisc.kindAvatar", "avatar")],
              ["buggy", t("ground.radarDisc.kindVehicle", "vehicle")],
              ["ship", t("ground.radarDisc.kindShipPlain", "ship")],
              ["turret", t("ground.radarDisc.kindTurret", "turret")],
              ["squad", t("ground.radarDisc.kindSquad", "squad")],
              ["base", t("ground.radarDisc.kindBase", "base")],
              ["waypoint", t("ground.radarDisc.kindWaypoint", "waypoint")],
            ] as [RadarMarkKind, string][]
          ).map(([kind, word]) => (
            <span key={kind} className="flex items-center gap-1">
              <svg viewBox="-0.1 -0.1 0.2 0.2" className="h-3.5 w-3.5" aria-hidden="true">
                <RadarMarkGlyph kind={kind} />
              </svg>
              {word}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <svg viewBox="-0.1 -0.17 0.2 0.27" className="h-3.5 w-3.5" aria-hidden="true">
              <RadarMarkGlyph kind="ship" commandShip />
            </svg>
            {t("ground.radarDisc.kindShip", "command ship")}
          </span>
          <span className="flex items-center gap-1">
            <svg viewBox="-0.1 -0.1 0.2 0.2" className="h-3.5 w-3.5" aria-hidden="true">
              <rect x={-0.052} y={-0.068} width={0.104} height={0.136} fill="none" stroke="#7dd3fc" strokeWidth={0.02} />
              <line x1={0} y1={-0.068} x2={0} y2={0.068} stroke="#7dd3fc" strokeWidth={0.013} />
            </svg>
            {t("ground.radarDisc.kindDoor", "door")}
          </span>
        </span>
      </div>
    </div>
  );
}
