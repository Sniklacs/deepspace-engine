// COMMAND CENTER — operation 1 (Rooms Integration, Nov 23 2026;
// re-carried against the Lab original, Nov 24 2026).
// The chair. The Lab room Hans graded stands here whole:
//
//   GLOBE face (the room opens on it) — THE GLOBE IS THE
//     ADMINISTRATION: a great holo globe standing OVER the painted
//     table on its projection beam, drawn the Lab's way — dark
//     basalt landmasses with ember-lit seams turning with the globe,
//     graticule, the allied ground-glow, anomaly pulses, the cold
//     blue limb. Holdings are the REAL globe markers
//     (game/globe-layers buildGlobeMarkers — colonies, sites,
//     chorus, satellites, raids, beachheads) standing as labelled
//     marks on the sphere, coloured by the radar colour law
//     (purple allied, blue neutral, red hostile, amber anomaly).
//     Drag turns it (touch-spin — the standing gesture; a short
//     vertical drag tilts), release carries momentum, left alone it
//     turns slowly. Tap a holding and THE PLATE under the globe
//     answers: its name, its record, and its OPERATION DOOR to the
//     owning operation (the same truth — never a fork).
//   TABLE face — the holo turntable on the painted table: the
//     colony's districts stand on the ellipse (THE CRADLE at the
//     center), drag spins it, it turns slowly on its own, and the
//     district FACING THE CHAIR lights and is read on the plate —
//     name, what it is, and its live read. Tap a district = the
//     real jump. CommandOverview's every-line-a-door readouts are
//     carved at the table's rim (the overview Hans ordered in this
//     room, Nov 23 2026).
//   CONSOLES (right) — COMMS and NAV sit SHUT, as the Lab's console
//     screens do: tap the head to open. COMMS is the formation
//     call — NAMED GAP, carried from the integration checkpoint:
//     the game has no standalone comms-call verb outside a live
//     battle (battle voice commands are scene-local in
//     war/voice-command.ts), so the keys are DOORS to the Formation
//     field where calls are actually given — the board says so on
//     its face, never silent, never fake-fired. NAV keys are real
//     jumps. A board shuts itself after a call.
//   RADAR — the painted left scope: sweep + the REAL tower read
//     (ground/ground-radar radarTowerHeld over the player's
//     beachheads) and the real inbound raid count off the same
//     markers. No contact feed stands on this surface in the game
//     today — the scope says so plainly instead of inventing
//     contacts. Zoom steps (60/120/240 m) ride the scope's rim.
//   THE ADJUTANT — the colony's own adjutant (game/adjutant —
//     Vaskar on Draconian ground) stands at the table's side.
//     Tap him: his line is spoken through the voice engine and
//     carved at his side, and the ask window opens (the
//     officer/ask seam). His switch is the Settings device record
//     (adjutantPopups) drawn in the room; OFF = he does not stand.
//   DOORS — along the room's wall: where they go, in words.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState, RaceId } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  buildGlobeMarkers, declutterMarkers, GLOBE_LAYER_META,
  type GlobeMarker, type ScreenMarker,
} from "../../game/globe-layers";
import { commandOverview, type CoDoor } from "../../game/command-overview";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { deviceServerSnapshot, deviceSnapshot, setDeviceAdjutantPopups, subscribeDevice } from "../../game/i18n/device";
import { voiceEngine } from "../../game/voice/voice-engine";
import { adjutantForRace, adjutantPortrait } from "../../game/adjutant";
import { cohortCount } from "../../game/war/troops";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";

/** Radar colour law: purple allied, blue neutral, red hostile, amber anomaly. */
function lawColor(m: GlobeMarker): string {
  switch (m.layer) {
    case "alliance": return "#c084fc"; // purple — allied
    case "chorus": case "raids": return "#f87171"; // red — hostile
    case "sites": case "husks": return "#fbbf24"; // amber — anomaly / unclaimed ground
    default: return "#60a5fa"; // blue — neutral (colonies, satellites, home, beachheads)
  }
}

/** The door a tapped holding opens — the owning operation. */
function doorFor(m: GlobeMarker): { tab: Tab; label: string } {
  switch (m.ref.kind) {
    case "home": return { tab: "colony", label: "CRADLE" };
    case "satellite": return { tab: "room-operations", label: "OPERATIONS" };
    case "beachhead": return { tab: "beachhead", label: "BEACHHEAD" };
    case "raid": return { tab: "battles", label: "BATTLES" };
    default: return { tab: "world", label: "WORLD" };
  }
}

/** The short tag a mark wears on the sphere (the Lab's site tags).
 *  Pip-only layers (satellites, memorials) return "". */
function shortTag(m: GlobeMarker): string {
  switch (m.layer) {
    case "home": return "HOME";
    case "raids": return "RAID";
    case "beachhead": return "BEACHHEAD";
    case "arena": return "ARENA";
    case "colonies": case "alliance":
      return (m.label.replace(/'s Colony$/, "").split(/\s+/)[0] ?? "").toUpperCase().slice(0, 10);
    case "chorus": case "sites": {
      // the first MEANINGFUL word — never a bare "THE" tag on the sphere
      const words = m.label.replace(/^❖\s*/, "").split(/\s+/).filter((w) => w && w.toUpperCase() !== "THE");
      return (words[0] ?? "").toUpperCase().slice(0, 10);
    }
    default: return "";
  }
}

interface District {
  id: string; tab: Tab; name: string; short: string;
  desc: string; view: string; ang: number; r: number; read: string;
}
const COMMS_CALLS = ["Wedge", "Line", "Column", "Echelon", "Dispersed", "Turtle"] as const;
const RADAR_RANGES = [60, 120, 240] as const;
const SQUASH = 0.46; // the painted table's ellipse perspective (the Lab's)

function angDist(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return d > 180 ? 360 - d : d;
}
function frontDistrict(districts: District[], rotation: number): District | null {
  let best: District | null = null, bd = Infinity;
  for (const d of districts) {
    if (d.r === 0) continue;
    const a = ((d.ang + rotation) % 360 + 360) % 360;
    const dd = angDist(a, 90); // the bottom of the ellipse faces the chair
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

export default function CommandCenterRoom({
  state, now, raceId, onLeave, onNavigate, onOpenOfficer,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onOpenOfficer: () => void;
}) {
  const [face, setFace] = useState<"globe" | "table">("globe");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [boardOpen, setBoardOpen] = useState<"comms" | "nav" | null>(null);
  const [radarIdx, setRadarIdx] = useState(1);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const [facing, setFacing] = useState<District | null>(null);
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, deviceServerSnapshot);
  const officerOn = device.adjutantPopups !== false;

  const markers = useMemo(() => buildGlobeMarkers(state, now), [state, now]);
  const overview = useMemo(() => commandOverview(state, now), [state, now]);
  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );
  const inbound = useMemo(() => markers.filter((m) => m.layer === "raids").length, [markers]);
  const selected = markers.find((m) => m.id === selectedId) ?? null;
  const adjutant = useMemo(() => adjutantForRace((raceId ?? null) as RaceId | null), [raceId]);

  const districts: District[] = useMemo(() => {
    const troops = (state.troops?.home.roster.cohorts ?? []).reduce((s, c) => s + cohortCount(c), 0);
    const awake = Object.values(state.satellites?.stages ?? {}).filter((s) => s > 0).length;
    return [
      { id: "cradle", tab: "colony", name: "THE CRADLE", short: "CRADLE", desc: "Center tower — the colony heart", view: "THE CRADLE — CENTER TOWER", ang: 0, r: 0, read: WORLD_CONFIG_PUBLIC.worldName },
      { id: "forge", tab: "room-forge", name: "THE FORGE", short: "FORGE", desc: "Industrial quarter — stacks and furnaces", view: "THE FORGE — THE STACKS", ang: 205, r: 0.60, read: "the fires" },
      { id: "barracks", tab: "room-barracks", name: "THE BARRACKS", short: "BARRACKS", desc: "Dome cluster — where the crews sleep", view: "THE BARRACKS — THE DOMES", ang: 330, r: 0.55, read: `${troops} troops at home` },
      { id: "shipyard", tab: "room-shipyard", name: "THE SHIPYARD", short: "SHIPYARD", desc: "Landing pads — ships on the ground", view: "THE SHIPYARD — THE PADS", ang: 158, r: 0.88, read: "the gantry" },
      { id: "formation", tab: "room-formation", name: "FORMATION", short: "FORMATION", desc: "The Quick Flick Field — squads standing ready", view: "THE QUICK FLICK FIELD", ang: 18, r: 0.80, read: `${state.formations?.formations.length ?? 0} recorded` },
      { id: "beachhead", tab: "beachhead", name: "THE BEACHHEAD", short: "BEACHHEAD", desc: "Invasion landing ground — open geography", view: "THE BEACHHEAD — LANDING GROUND", ang: 262, r: 0.97, read: `${state.beachheads?.length ?? 0} standing` },
      { id: "radar", tab: "room-radar", name: "RADAR", short: "RADAR", desc: "The perimeter watch — every room's eyes", view: "THE RADAR — THE PERIMETER", ang: 105, r: 0.78, read: towerHeld ? "tower held" : "no tower" },
      { id: "satellite", tab: "room-operations", name: "SATELLITE", short: "SATELLITE", desc: "Orbital watch — worked in Operations", view: "THE SKY — ORBITAL WATCH", ang: 288, r: 0.70, read: `${awake} eyes awake` },
      { id: "operations", tab: "room-operations", name: "OPERATIONS", short: "OPERATIONS", desc: "The ground arm — the Circuit lives there", view: "OPERATIONS — THE RIPPED GLOBE", ang: 140, r: 0.45, read: `${overview.counts.moving} moving` },
    ];
  }, [state, overview, towerHeld]);

  const doorOf = (d: CoDoor) => {
    if ("tab" in d) onNavigate(d.tab as Tab);
    else onNavigate("colony");
  };

  const speakOfficer = () => {
    const line = `${adjutant.def.name}, your adjutant, Commander. The Globe is the Administration — every holding on it answers to this chair, and the table works the colony under it.`;
    setOfficerLine(line);
    try {
      voiceEngine.cue({ id: `command-adjutant-${adjutant.def.id}`, line, speaker: { id: adjutant.def.id } });
    } catch { /* the carved line still reads — speech is the voice's bonus */ }
    onOpenOfficer();
  };

  const overviewLines: { txt: string; door: CoDoor | null }[] = [
    {
      txt: `${overview.counts.out} teams out · ${overview.counts.landed} landed`,
      door: overview.out[0]?.door ?? (overview.landed.length ? ({ tab: "expeditions" } as CoDoor) : null),
    },
    {
      txt: overview.counts.working ? `${overview.counts.working} jobs working` : "queues idle — named, not hidden",
      door: overview.working[0]?.door ?? null,
    },
    {
      txt: `${overview.counts.moving} raids & fights moving`,
      door: overview.moving[0]?.door ?? null,
    },
    ...(overview.waiting
      ? [{ txt: `${overview.waiting.embers} embers waiting at the Trading Post`, door: ({ tab: "market" } as CoDoor) }]
      : []),
  ];

  return (
    <OperationsRoomShell room="command-center" raceId={raceId} title="Command Center"
      sub="The Globe is the Administration — the chair runs it all" onLeave={onLeave}>
      {/* mode stones — globe / table, top centre (the Lab's frame switch) */}
      <div className="absolute left-1/2 top-[3.5%] flex -translate-x-1/2 gap-6" role="group" aria-label="Command face">
        {(["globe", "table"] as const).map((f) => (
          <button key={f} type="button" data-testid={`command-face-${f}`} aria-pressed={face === f}
            onClick={() => setFace(f)}
            className="touch-manipulation bg-transparent px-2 py-1 text-sm font-bold uppercase tracking-[0.2em]"
            style={{ color: face === f ? "#ffd9a0" : "rgba(255,255,255,.45)", textShadow: "0 2px 8px rgba(0,0,0,.95), 0 0 12px rgba(0,0,0,.8)" }}>
            {f === "globe" ? "◉ Globe" : "◎ Table"}
          </button>
        ))}
      </div>

      {/* the view chip — what the chair is looking at (the Lab's) */}
      <p className="pointer-events-none absolute left-1/2 top-[9%] -translate-x-1/2 whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.18em] text-sky-100/85"
        style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }} data-testid="command-view-chip">
        {face === "globe"
          ? <>Globe · <span className="text-amber-200">Administration — Sealed System</span></>
          : <>Viewport · <span className="text-amber-200">{facing?.view ?? "Colony Valley — Dusk"}</span></>}
      </p>

      {/* the officer switch — the Settings toggle, drawn in the room */}
      <button type="button" data-testid="command-officer-toggle" aria-pressed={officerOn}
        aria-label={`Officer ${officerOn ? "on" : "off"} — the Settings toggle, drawn as a switch`}
        onClick={() => setDeviceAdjutantPopups(!officerOn)}
        className="absolute left-[2%] top-[3.8%] touch-manipulation bg-transparent text-[11px] font-bold uppercase tracking-widest"
        style={{ color: officerOn ? "#ffd9a0" : "rgba(255,255,255,.4)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        Officer {officerOn ? "◉ on" : "○ off"}
      </button>

      {face === "globe"
        ? <GlobeFace markers={markers} selectedId={selectedId} onTap={(m) => setSelectedId(m?.id ?? null)} />
        : <TableFace districts={districts} onJump={onNavigate} onFacing={setFacing} />}

      {/* THE PLATE — the room's answer, standing under the table
          (the Lab's plate: one plate, both faces) */}
      <div className="absolute left-1/2 top-[69.5%] w-[88%] max-w-[440px] -translate-x-1/2 rounded-lg px-3 py-2 text-center"
        style={{
          background: "linear-gradient(180deg, rgba(30,19,9,.92), rgba(19,11,6,.92))",
          border: "1px solid rgba(255,150,55,.6)",
          boxShadow: "inset 0 0 16px rgba(255,125,31,.18), 0 4px 18px rgba(0,0,0,.5)",
        }}
        data-testid="command-plate">
        {face === "globe" ? (
          selected ? (
            <>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: lawColor(selected) }}>
                Administration · {GLOBE_LAYER_META[selected.layer].label}
              </p>
              <p className="text-[19px] font-black leading-tight tracking-wide text-white" data-testid="command-rim-read">{selected.label}</p>
              <p className="text-[13px] leading-snug text-white/75">{selected.sublabel}</p>
              <button type="button" data-testid="command-rim-door" onClick={() => onNavigate(doorFor(selected).tab)}
                className="mt-1 touch-manipulation rounded-full border border-amber-300/60 bg-[#20140a]/85 px-3 py-1 text-[11px] font-black uppercase tracking-[0.07em] text-sky-300 active:scale-95">
                Operation door · {doorFor(selected).label} ▸
              </button>
            </>
          ) : (
            <>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">The Globe · Administration</p>
              <p className="text-[19px] font-black leading-tight tracking-wide text-white">The Sealed System</p>
              <p className="text-[13px] leading-snug text-white/75">
                {markers.length} holdings and marks on the globe. Drag to turn it; tap one to read its record.
              </p>
            </>
          )
        ) : (
          <>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">Facing the Chair</p>
            <p className="text-[19px] font-black leading-tight tracking-wide text-white" data-testid="command-focus-name">
              {facing?.name ?? "The Colony"}
            </p>
            <p className="text-[13px] leading-snug text-white/75">
              {facing ? `${facing.desc}. Tap it to jump.` : "Drag the table — the district facing the chair reads here."}
            </p>
            {facing ? <p className="text-[12px] font-semibold text-amber-100/85">{facing.read}</p> : null}
          </>
        )}
      </div>

      {/* CommandOverview — every line a door, carved at the table's rim */}
      {face === "table" ? (
        <div className="absolute left-[3%] top-[57.5%] w-[42%] space-y-1" data-testid="command-overview-carve">
          {overviewLines.map((l, i) => (
            <button key={i} type="button" disabled={!l.door} onClick={() => l.door && doorOf(l.door)}
              className="block touch-manipulation bg-transparent text-left text-[12.5px] leading-snug text-white/85 disabled:opacity-75"
              style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {l.txt}{l.door ? " →" : ""}
            </button>
          ))}
        </div>
      ) : null}

      {/* RADAR — the painted left scope: sweep + the real tower read */}
      <div className="absolute left-[1%] top-[14%] w-[24%] max-w-44" data-testid="command-radar">
        <div className="relative aspect-square rounded-full" style={{ boxShadow: "inset 0 0 30px rgba(45,212,191,.25)", background: "radial-gradient(circle, rgba(8,30,28,.55), rgba(0,0,0,.25) 70%)" }}>
          <div aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full"
            style={{ background: "conic-gradient(from 0deg, rgba(45,212,171,.35), transparent 22%)" }} />
          <p className="absolute inset-0 flex items-center justify-center px-2.5 text-center text-[10.5px] leading-snug text-teal-100/90"
            style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
            {towerHeld
              ? inbound > 0
                ? `Tower held — ${inbound} raid signature${inbound === 1 ? "" : "s"} inbound`
                : "Tower held — contacts read on the ground"
              : "No tower on held ground — no contacts to read"}
          </p>
        </div>
        <div className="mt-1 flex items-center justify-center gap-2">
          <button type="button" aria-label="Radar zoom out" data-testid="command-radar-minus"
            onClick={() => setRadarIdx((i) => Math.max(0, i - 1))}
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-teal-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>−</button>
          <span className="whitespace-nowrap text-xs text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{RADAR_RANGES[radarIdx]} m</span>
          <button type="button" aria-label="Radar zoom in" data-testid="command-radar-plus"
            onClick={() => setRadarIdx((i) => Math.min(RADAR_RANGES.length - 1, i + 1))}
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-teal-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>+</button>
        </div>
      </div>

      {/* CONSOLES — COMMS + NAV sit SHUT on the right console; tap the
          head to open the screen (the Lab's console doors) */}
      <div className="absolute right-[1%] top-[24%] w-[25.5%] max-w-48 space-y-2">
        <div className="overflow-hidden rounded-md border border-amber-200/25"
          style={{ background: "linear-gradient(180deg, rgba(10,16,20,.85), rgba(8,10,14,.9))" }}
          data-testid="command-comms">
          <button type="button" data-testid="command-comms-head" aria-expanded={boardOpen === "comms"}
            onClick={() => setBoardOpen((b) => (b === "comms" ? null : "comms"))}
            className="block w-full touch-manipulation bg-transparent px-2 py-1.5 text-left active:bg-amber-400/10">
            <span className="block text-[12px] font-black uppercase tracking-[0.14em] text-amber-200" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              Comms {boardOpen === "comms" ? "▾" : "▸"}
            </span>
            <span className="block text-[9.5px] font-bold uppercase tracking-widest text-white/55">Formation call</span>
          </button>
          {boardOpen === "comms" ? (
            <div className="px-1.5 pb-2">
              <div className="grid grid-cols-1 gap-1">
                {COMMS_CALLS.map((c) => (
                  <button key={c} type="button" data-testid={`command-comms-${c.toLowerCase()}`}
                    onClick={() => { setBoardOpen(null); onNavigate("room-formation"); }}
                    className="touch-manipulation rounded border border-white/10 bg-black/40 px-1 py-1.5 text-[12px] font-semibold text-amber-50/90 active:bg-amber-400/20"
                    style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
                    {c}
                  </button>
                ))}
              </div>
              <p className="px-0.5 pt-1.5 text-[10px] leading-snug text-white/55">
                Calls are given on the field — a key takes you to the Formation room.
              </p>
            </div>
          ) : null}
        </div>
        <div className="overflow-hidden rounded-md border border-sky-200/25"
          style={{ background: "linear-gradient(180deg, rgba(10,16,20,.85), rgba(8,10,14,.9))" }}
          data-testid="command-nav">
          <button type="button" data-testid="command-nav-head" aria-expanded={boardOpen === "nav"}
            onClick={() => setBoardOpen((b) => (b === "nav" ? null : "nav"))}
            className="block w-full touch-manipulation bg-transparent px-2 py-1.5 text-left active:bg-sky-400/10">
            <span className="block text-[12px] font-black uppercase tracking-[0.14em] text-sky-200" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              Nav {boardOpen === "nav" ? "▾" : "▸"}
            </span>
            <span className="block text-[9.5px] font-bold uppercase tracking-widest text-white/55">Tap to jump</span>
          </button>
          {boardOpen === "nav" ? (
            <div className="grid grid-cols-1 gap-1 px-1.5 pb-2">
              {districts.filter((d) => ["cradle", "forge", "barracks", "shipyard", "beachhead", "operations"].includes(d.id)).map((d) => (
                <button key={d.id} type="button" data-testid={`command-nav-${d.id}`}
                  onClick={() => { setBoardOpen(null); onNavigate(d.tab); }}
                  className="touch-manipulation rounded border border-white/10 bg-black/40 px-1 py-1.5 text-[12px] font-semibold text-sky-50/90 active:bg-sky-400/20"
                  style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
                  {d.short}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* THE ADJUTANT — the colony's own adjutant at the table's side;
          tap him: he speaks through the voice engine, his line is
          carved at his side, and the ask window opens */}
      {officerOn ? (
        <>
          <button type="button" data-testid="command-officer" aria-label={`Ask ${adjutant.def.name}, your adjutant`}
            onClick={speakOfficer}
            className="absolute left-[1.6%] top-[37%] w-[13%] min-w-14 touch-manipulation bg-transparent active:translate-y-0.5">
            <img src={adjutantPortrait(adjutant)} alt="" aria-hidden="true" draggable={false}
              className="block w-full" style={{ filter: "drop-shadow(0 5px 6px rgba(0,0,0,.6))" }} />
            <span className="block text-center text-[11px] font-bold text-amber-100/95" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {adjutant.def.name}
            </span>
            <span className="block text-center text-[9.5px] font-semibold uppercase tracking-widest text-white/60" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              Adjutant
            </span>
          </button>
          {officerLine ? (
            <p className="absolute left-[16%] top-[37%] w-[36%] max-w-56 rounded-md px-2 py-1.5 text-[12.5px] leading-snug text-sky-100/95"
              style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)", background: "linear-gradient(180deg, rgba(6,10,14,.62), rgba(6,10,14,.45))" }} data-testid="command-officer-line">
              {officerLine}
            </p>
          ) : null}
        </>
      ) : null}

      {/* DOORS along the room's wall — where they go, in words */}
      <nav className="absolute inset-x-0 bottom-[1.2%] flex flex-wrap items-end justify-center gap-x-5 gap-y-1 px-4" aria-label="Camp doors" data-testid="command-doors">
        {districts.filter((d) => d.id !== "satellite").map((d) => (
          <button key={d.id} type="button" onClick={() => onNavigate(d.tab)}
            className="touch-manipulation bg-transparent text-[12.5px] font-semibold uppercase tracking-wider text-white/75 active:text-amber-200"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {d.short}
          </button>
        ))}
        <button type="button" onClick={() => onNavigate("world")}
          className="touch-manipulation bg-transparent text-[12.5px] font-semibold uppercase tracking-wider text-white/75 active:text-amber-200"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          World
        </button>
        <button type="button" onClick={() => onNavigate("battles")}
          className="touch-manipulation bg-transparent text-[12.5px] font-semibold uppercase tracking-wider text-white/75 active:text-amber-200"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Battles
        </button>
      </nav>
    </OperationsRoomShell>
  );
}

// ---------------------------------------------------------------------------
// THE GLOBE — drawn the Lab's way each frame; holdings stand on it as
// labelled marks (DOM buttons, positioned by the same loop).
// ---------------------------------------------------------------------------

/** Unit projection: x/y in [-1, 1] over the sphere, z toward viewer. */
function project(lat: number, lon: number, yawDeg: number, pitchDeg: number): { x: number; y: number; z: number } {
  const la = (lat * Math.PI) / 180;
  const lo = ((lon + yawDeg) * Math.PI) / 180;
  const pi = (pitchDeg * Math.PI) / 180;
  const x = Math.cos(la) * Math.sin(lo);
  const y = Math.sin(la);
  const z = Math.cos(la) * Math.cos(lo);
  return { x, y: y * Math.cos(pi) - z * Math.sin(pi), z: y * Math.sin(pi) + z * Math.cos(pi) };
}

function GlobeFace({
  markers, selectedId, onTap,
}: {
  markers: GlobeMarker[];
  selectedId: string | null;
  onTap: (m: GlobeMarker | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const btnRefs = useRef(new Map<string, HTMLButtonElement>());
  const yawRef = useRef(-24);
  const pitchRef = useRef(-8);
  const velRef = useRef(0);
  const dragRef = useRef<{ x: number; y: number; startYaw: number; startPitch: number; lastX: number; lastT: number } | null>(null);
  const movedRef = useRef(0);
  const lastTouchRef = useRef(0);
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const [taggedIds, setTaggedIds] = useState<ReadonlySet<string>>(new Set());
  const taggedKeyRef = useRef("");

  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap) return;
    let raf = 0;
    let last = performance.now();
    const draw = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - last) / 1000 || 0.016);
      last = nowMs;
      const ctx = cv.getContext("2d");
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (ctx && w > 0) {
        // --- turn: momentum, then the slow idle turn -------------------
        if (!dragRef.current) {
          if (Math.abs(velRef.current) > 0.002) {
            yawRef.current += velRef.current * dt * 60;
            velRef.current *= 0.94;
          } else if (nowMs - lastTouchRef.current > 2500) {
            yawRef.current += dt * 1.6;
          }
        }
        const yaw = yawRef.current, pitch = pitchRef.current;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
          cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const C = w / 2, R = w * 0.465;
        // --- the sphere: deep basalt over night blue -------------------
        const grd = ctx.createRadialGradient(C - R * 0.35, C - R * 0.4, R * 0.1, C, C, R);
        grd.addColorStop(0, "rgba(24,36,62,0.95)");
        grd.addColorStop(0.55, "rgba(12,20,40,0.97)");
        grd.addColorStop(0.88, "rgba(7,10,22,0.98)");
        grd.addColorStop(1, "rgba(5,6,14,0.99)");
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.clip();
        // --- landmasses: dark basalt masses, ember-lit seams -----------
        for (let li = 0; li < 7; li++) {
          const llo = (((li * 67 + yaw) % 360) + 360) % 360;
          if (llo > 180) continue;
          const lx = C + Math.sin((llo * Math.PI) / 180) * R * 0.92;
          const ly = C + Math.sin(li * 2.3) * R * 0.52;
          const lw = R * (0.115 + ((li * 37) % 10) / 90), lh = R * 0.075;
          ctx.fillStyle = "rgba(26,18,12,0.78)";
          ctx.beginPath(); ctx.ellipse(lx, ly, lw, lh, li, 0, 7); ctx.fill();
          ctx.strokeStyle = "rgba(255,125,31,0.38)"; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(lx, ly, lw, lh, li, 0, 7); ctx.stroke();
          ctx.strokeStyle = "rgba(255,150,50,0.65)"; ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(lx - lw * 0.7, ly + lh * 0.2);
          ctx.lineTo(lx - lw * 0.15, ly - lh * 0.25);
          ctx.lineTo(lx + lw * 0.3, ly + lh * 0.3);
          ctx.lineTo(lx + lw * 0.75, ly - lh * 0.1);
          ctx.stroke();
        }
        // --- graticule ---------------------------------------------------
        ctx.strokeStyle = "rgba(141,184,255,0.20)"; ctx.lineWidth = 1.1;
        for (let gi = -60; gi <= 60; gi += 30) {
          ctx.beginPath();
          let pen = false;
          for (let gs = 0; gs <= 60; gs++) {
            const p = project(gi, gs * 6 - 180, yaw, pitch);
            if (p.z <= -0.02) { pen = false; continue; }
            const px = C + p.x * R, py = C - p.y * R;
            if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        for (let gj = 0; gj < 12; gj++) {
          ctx.beginPath();
          let pen = false;
          for (let gt = 0; gt <= 60; gt++) {
            const p = project(gt * 3 - 90, gj * 30, yaw, pitch);
            if (p.z <= -0.02) { pen = false; continue; }
            const px = C + p.x * R, py = C - p.y * R;
            if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        // --- the ground-glow under his own and allied holdings ---------
        for (const m of markersRef.current) {
          if (m.layer !== "alliance" && m.layer !== "home") continue;
          const p = project(m.lat, m.lon, yaw, pitch);
          if (p.z <= 0.05) continue;
          const px = C + p.x * R, py = C - p.y * R;
          const tg = ctx.createRadialGradient(px, py, 1, px, py, R * 0.17);
          const rgb = m.layer === "home" ? "251,191,36" : "192,125,255";
          tg.addColorStop(0, `rgba(${rgb},${0.34 * p.z})`);
          tg.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = tg;
          ctx.beginPath(); ctx.arc(px, py, R * 0.17, 0, 7); ctx.fill();
        }
        // --- pulses: inbound raids + the amber anomaly marks -----------
        for (const m of markersRef.current) {
          if (!m.pulse && m.layer !== "sites") continue;
          const p = project(m.lat, m.lon, yaw, pitch);
          if (p.z <= 0.05) continue;
          const px = C + p.x * R, py = C - p.y * R;
          const pr = R * 0.05 + (0.5 + 0.5 * Math.sin(nowMs * 0.003 + m.lon)) * R * 0.035;
          ctx.strokeStyle = m.pulse ? `rgba(248,113,113,${0.7 * p.z})` : `rgba(255,179,64,${0.55 * p.z})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.stroke();
        }
        ctx.restore();
        // --- limb + atmosphere + sheen ----------------------------------
        ctx.strokeStyle = "rgba(110,170,255,0.8)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.stroke();
        ctx.strokeStyle = "rgba(110,170,255,0.18)"; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.arc(C, C, R + 5, 0, 7); ctx.stroke();
        const sheen = ctx.createRadialGradient(C - R * 0.4, C - R * 0.45, R * 0.05, C - R * 0.4, C - R * 0.45, R * 0.9);
        sheen.addColorStop(0, "rgba(255,170,90,0.13)");
        sheen.addColorStop(1, "rgba(255,170,90,0)");
        ctx.fillStyle = sheen;
        ctx.beginPath(); ctx.arc(C, C, R, 0, 7); ctx.fill();

        // --- the marks: position the DOM buttons on the sphere ---------
        const items: ScreenMarker[] = [];
        for (const m of markersRef.current) {
          const btn = btnRefs.current.get(m.id);
          if (!btn) continue;
          const p = project(m.lat, m.lon, yaw, pitch);
          if (p.z <= 0.04) { btn.style.display = "none"; continue; }
          const sx = (0.5 + p.x * 0.47) * w, sy = (0.5 - p.y * 0.47) * h;
          btn.style.display = "block";
          btn.style.left = `${(sx / w) * 100}%`;
          btn.style.top = `${(sy / h) * 100}%`;
          btn.style.opacity = `${0.35 + 0.65 * p.z}`;
          btn.style.transform = `translate(-50%,-50%) scale(${0.7 + 0.3 * p.z})`;
          btn.style.zIndex = m.id === selectedRef.current ? "24" : `${10 + Math.round(p.z * 10)}`;
          if (shortTag(m) && (m.priority >= 55 || m.id === selectedRef.current)) {
            items.push({ marker: m, sx, sy });
          }
        }
        const kept = declutterMarkers(items, 62);
        const key = kept.map((k) => k.marker.id).sort().join(",");
        if (key !== taggedKeyRef.current) {
          taggedKeyRef.current = key;
          setTaggedIds(new Set(kept.map((k) => k.marker.id)));
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Drag tracking rides WINDOW listeners, never pointer capture:
  // capture retargets the release (and the click) to the wrap, and a
  // holding's tap would never reach its button — convicted on glass
  // by the journey drive (Nov 24 2026): drags turned the globe, taps
  // on marks were dead.
  useEffect(() => {
    const mv = (e: PointerEvent) => {
      const drag = dragRef.current;
      const wrap = wrapRef.current;
      if (!drag || !wrap) return;
      const w = wrap.clientWidth || 300;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      movedRef.current = Math.max(movedRef.current, Math.abs(dx) + Math.abs(dy));
      yawRef.current = drag.startYaw + (dx / w) * 230;
      pitchRef.current = Math.max(-30, Math.min(30, drag.startPitch - (dy / w) * 110));
      const nowMs = performance.now();
      const dtm = Math.max(1, nowMs - drag.lastT);
      velRef.current = ((e.clientX - drag.lastX) / w) * 230 * (16.7 / dtm);
      drag.lastX = e.clientX;
      drag.lastT = nowMs;
      lastTouchRef.current = nowMs;
    };
    const up = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      lastTouchRef.current = performance.now();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    dragRef.current = { x: e.clientX, y: e.clientY, startYaw: yawRef.current, startPitch: pitchRef.current, lastX: e.clientX, lastT: performance.now() };
    movedRef.current = 0;
    velRef.current = 0;
    lastTouchRef.current = performance.now();
  };

  return (
    <div ref={wrapRef} data-testid="command-globe-wrap" role="application"
      aria-label="The Globe — the Administration. Drag to turn the globe, tap a holding for its record"
      className="absolute left-[46%] top-[45%] aspect-square w-[60%] max-w-[500px] -translate-x-1/2 -translate-y-1/2 select-none touch-none"
      style={{ cursor: "grab" }}
      onPointerDown={onPointerDown}>
      {/* the projection beam — the globe stands on the table's light */}
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-[7%] left-1/2 h-[16%] w-[56%] -translate-x-1/2"
        style={{ background: "radial-gradient(50% 100% at 50% 0%, rgba(255,150,60,.22), rgba(255,150,60,0) 70%)" }} />
      <canvas ref={canvasRef} data-testid="command-globe-canvas" aria-hidden="true"
        className="absolute inset-0 block h-full w-full" style={{ pointerEvents: "none" }} />
      {markers.map((m) => {
        const tag = shortTag(m);
        const isSel = m.id === selectedId;
        return (
          <button key={m.id} type="button"
            ref={(el) => { if (el) btnRefs.current.set(m.id, el); else btnRefs.current.delete(m.id); }}
            data-testid={`command-marker-${m.id}`}
            aria-label={`${m.label} — ${m.sublabel}`}
            onClick={() => { if (movedRef.current > 6) return; onTap(isSel ? null : m); }}
            className="absolute flex h-9 w-9 touch-manipulation items-center justify-center bg-transparent"
            style={{ display: "none" }}>
            <span aria-hidden="true" className={`block h-3 w-3 rounded-full ${m.pulse ? "animate-pulse" : ""}`}
              style={{
                background: lawColor(m),
                boxShadow: isSel
                  ? `0 0 0 2px #fff, 0 0 14px ${lawColor(m)}`
                  : `0 0 8px ${lawColor(m)}, 0 0 2px rgba(0,0,0,.8)`,
              }} />
            {tag && (isSel || taggedIds.has(m.id)) ? (
              <span aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-[calc(100%-6px)] -translate-x-1/2 whitespace-nowrap text-[9.5px] font-black uppercase tracking-[0.08em]"
                style={{ color: lawColor(m), textShadow: "0 1px 5px rgba(0,0,0,.95), 0 0 8px rgba(0,0,0,.9)" }}>
                {tag}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// THE TABLE — the turntable: districts on the painted table's ellipse;
// the one facing the chair lights; tap = the real jump.
// ---------------------------------------------------------------------------
function TableFace({
  districts, onJump, onFacing,
}: {
  districts: District[];
  onJump: (t: Tab) => void;
  onFacing: (d: District | null) => void;
}) {
  const [rot, setRot] = useState(20);
  const rotRef = useRef(rot);
  rotRef.current = rot;
  const dragRef = useRef<{ x: number; startRot: number } | null>(null);
  const lastInteractRef = useRef(0);
  const facing = frontDistrict(districts, rot);
  const facingId = facing?.id ?? null;
  useEffect(() => { onFacing(facing); }, [facingId]); // eslint-disable-line react-hooks/exhaustive-deps

  // the slow turntable — it turns on its own when left alone (the Lab's)
  useEffect(() => {
    const iv = setInterval(() => {
      if (!dragRef.current && performance.now() - lastInteractRef.current > 2400) {
        setRot((r) => r + 0.3);
      }
    }, 60);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="absolute left-1/2 top-[46.5%] h-[29%] w-[94%] -translate-x-1/2 -translate-y-1/2 select-none touch-none"
      data-testid="command-table"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("[data-district]")) return;
        dragRef.current = { x: e.clientX, startRot: rotRef.current };
        lastInteractRef.current = performance.now();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const w = (e.currentTarget as HTMLElement).clientWidth || 300;
        setRot(dragRef.current.startRot + ((e.clientX - dragRef.current.x) / w) * 260);
        lastInteractRef.current = performance.now();
      }}
      onPointerUp={() => { dragRef.current = null; lastInteractRef.current = performance.now(); }}
      onPointerCancel={() => { dragRef.current = null; }}>
      {districts.map((d) => {
        const rad = ((d.ang + rot) * Math.PI) / 180;
        const x = 50 + Math.cos(rad) * d.r * 44.5;
        const y = 50 + Math.sin(rad) * d.r * 44.5 * SQUASH;
        const isFacing = d.id === facingId;
        const isCenter = d.r === 0;
        return (
          <button key={d.id} type="button" data-district={d.id} data-testid={`command-table-${d.id}`}
            aria-label={`${d.name} — tap to jump there`}
            onClick={() => onJump(d.tab)}
            className="absolute touch-manipulation bg-transparent text-center"
            style={{
              left: `${x}%`, top: `${y}%`,
              transform: `translate(-50%,-50%) scale(${isCenter || isFacing ? 1.12 : 0.9 + 0.18 * Math.max(0, Math.sin(rad))})`,
              opacity: isCenter ? 1 : 0.5 + 0.5 * ((Math.sin(rad) + 1) / 2),
              zIndex: isFacing || isCenter ? 16 : 15,
            }}>
            <span aria-hidden="true" className="mx-auto block h-3.5 w-3.5 rounded-full"
              style={{
                background: isFacing || isCenter ? "#ffd9a0" : "rgba(125,211,252,.7)",
                boxShadow: isFacing || isCenter ? "0 0 16px rgba(255,180,80,.9)" : "0 0 8px rgba(125,211,252,.5)",
              }} />
            <span className="mt-0.5 block whitespace-nowrap text-[11.5px] font-bold uppercase tracking-wider"
              style={{ color: isFacing || isCenter ? "#ffe9c4" : "rgba(255,255,255,.75)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {d.short}
            </span>
          </button>
        );
      })}
    </div>
  );
}
