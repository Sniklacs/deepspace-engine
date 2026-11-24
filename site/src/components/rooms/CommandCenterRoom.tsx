// COMMAND CENTER — operation 1 (Rooms Integration, Nov 23 2026).
// The chair. Two faces on the real data, per the checkpoint mapping:
//
//   GLOBE face — a canvas globe over the painted table, drag/touch-spin
//     with idle auto-rotate. Holdings are the REAL globe markers
//     (game/globe-layers buildGlobeMarkers — the same derivation the
//     World tab's globe reads: colonies, sites, chorus, satellites,
//     raids, beachheads), coloured by the Lab colour law (purple
//     allied, blue neutral, red hostile, amber anomaly). Tapping a
//     holding reads its record on the table's rim — label, sublabel,
//     layer — with a door to the owning operation. NO square plate.
//   TABLE face — the colony table: district lights on a drag-spin
//     ellipse; the district facing the chair lights; tap = the real
//     jump (tab/stage navigation). CommandOverview's every-line-a-door
//     readouts are carved under the table's rim, each line the door
//     its CoDoor names.
//   COMMS board — worked into the painted right console: the Lab's
//     six formation calls. NAMED GAP (checkpoint): the game has NO
//     standalone comms-call verb outside a live battle (battle voice
//     commands are scene-local in war/voice-command.ts), so the keys
//     are DOORS to the Formation field where calls are actually
//     given — labelled as such, never silent, never fake-fired.
//   NAV board — same console, lower screen: district jumps = real
//     navigation (the same doors as the table lights).
//   RADAR — the painted left scope: sweep + the REAL tower read
//     (ground/ground-radar radarTowerHeld over the player's
//     beachheads). No contact feed stands on this surface in the
//     game today — the scope says so plainly instead of inventing
//     contacts. Zoom steps (60/120/240 m) ride the scope's rim.
//   OFFICER — the standing figure at the table's side IS the tap
//     target → the help-guide window (the officer/ask seam). The
//     OFFICER toggle is a drawn switch wired to the same device
//     record Settings uses (adjutantPopups); OFF = he does not stand.
//   DOORS — along the room's wall: the camp doors (real navigation),
//     replacing the Lab's decorative door chips.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { buildGlobeMarkers, type GlobeMarker } from "../../game/globe-layers";
import { commandOverview, type CoDoor } from "../../game/command-overview";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { deviceServerSnapshot, deviceSnapshot, setDeviceAdjutantPopups, subscribeDevice } from "../../game/i18n/device";
import { ROOM_SHARED_ART } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";

/** Lab colour law: purple allied, blue neutral, red hostile, amber anomaly. */
function lawColor(m: GlobeMarker): string {
  switch (m.layer) {
    case "alliance": return "#c084fc"; // purple — allied
    case "chorus": case "raids": return "#f87171"; // red — hostile
    case "sites": case "husks": return "#fbbf24"; // amber — anomaly / unclaimed ground
    default: return "#60a5fa"; // blue — neutral (colonies, satellites, home, beachheads)
  }
}

/** The door a tapped holding opens — the owning operation, where one exists. */
function doorFor(m: GlobeMarker): { tab: Tab; label: string } {
  switch (m.ref.kind) {
    case "satellite": return { tab: "room-operations", label: "Operations — the sky" };
    case "beachhead": return { tab: "beachhead", label: "Beachhead" };
    case "raid": return { tab: "battles", label: "Battles" };
    default: return { tab: "world", label: "World globe" };
  }
}

interface District { tab: Tab; name: string; read: string }
const COMMS_CALLS = ["Wedge", "Line", "Column", "Echelon", "Dispersed", "Turtle"] as const;
const RADAR_RANGES = [60, 120, 240] as const;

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
  const [selected, setSelected] = useState<GlobeMarker | null>(null);
  const [radarIdx, setRadarIdx] = useState(1);
  const device = useSyncExternalStore(subscribeDevice, deviceSnapshot, deviceServerSnapshot);
  const officerOn = device.adjutantPopups !== false;

  const markers = useMemo(() => buildGlobeMarkers(state, now), [state, now]);
  const overview = useMemo(() => commandOverview(state, now), [state, now]);
  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );

  const districts: District[] = useMemo(() => {
    const troops = state.troops?.home.roster.cohorts.reduce((s, c) => s + c.count, 0) ?? 0;
    const awake = Object.values(state.satellites?.stages ?? {}).filter((s) => s > 0).length;
    return [
      { tab: "room-barracks", name: "Barracks", read: `${troops} troops at home` },
      { tab: "room-forge", name: "Forge", read: "the fires" },
      { tab: "room-shipyard", name: "Shipyard", read: "the gantry" },
      { tab: "room-formation", name: "Formation", read: `${state.formations?.formations.length ?? 0} recorded` },
      { tab: "room-radar", name: "Radar", read: towerHeld ? "tower held" : "no tower" },
      { tab: "room-operations", name: "Satellite", read: `${awake} eyes awake — worked in Operations` },
      { tab: "room-beachhead", name: "Beachhead", read: `${state.beachheads?.length ?? 0} standing` },
      { tab: "room-operations", name: "Operations", read: `${overview.counts.moving} moving` },
      { tab: "world", name: "World", read: WORLD_CONFIG_PUBLIC.worldName },
      { tab: "battles", name: "Battles", read: `${overview.counts.moving} in flight` },
    ];
  }, [state, overview, towerHeld]);

  const doorOf = (d: CoDoor) => {
    if ("tab" in d) onNavigate(d.tab as Tab);
    else onNavigate("colony");
  };

  return (
    <OperationsRoomShell room="command-center" raceId={raceId} title="Command Center"
      sub="The Globe is the Administration — the chair runs it all" onLeave={onLeave}>
      {/* mode stones — globe / table, top centre (Lab 11.2%) */}
      <div className="absolute left-1/2 top-[4%] flex -translate-x-1/2 gap-6" role="group" aria-label="Command face">
        {(["globe", "table"] as const).map((f) => (
          <button key={f} type="button" data-testid={`command-face-${f}`} aria-pressed={face === f}
            onClick={() => setFace(f)}
            className="touch-manipulation bg-transparent px-2 py-1 text-sm font-bold uppercase tracking-[0.2em]"
            style={{ color: face === f ? "#ffd9a0" : "rgba(255,255,255,.45)", textShadow: "0 2px 8px rgba(0,0,0,.95), 0 0 12px rgba(0,0,0,.8)" }}>
            {f === "globe" ? "◉ Globe" : "◎ Table"}
          </button>
        ))}
      </div>

      {face === "globe"
        ? <GlobeFace markers={markers} onTap={setSelected} />
        : <TableFace districts={districts} onJump={onNavigate} />}

      {/* the tapped holding's record, read on the table's rim — carved
          text over the skin, never a plate */}
      {face === "globe" && selected ? (
        <div className="absolute inset-x-0 bottom-[13%] px-6 text-center" data-testid="command-rim-read">
          <p className="text-base font-bold" style={{ color: lawColor(selected), textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>{selected.label}</p>
          <p className="mx-auto max-w-md text-sm text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{selected.sublabel}</p>
          <button type="button" data-testid="command-rim-door" onClick={() => onNavigate(doorFor(selected).tab)}
            className="mt-1 touch-manipulation bg-transparent text-sm font-semibold text-amber-200 underline decoration-dotted underline-offset-4"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Go to the {doorFor(selected).label} →
          </button>
        </div>
      ) : null}

      {/* CommandOverview — every line a door, carved under the rim */}
      {face === "table" ? (
        <div className="absolute bottom-[12%] left-[4%] max-w-[46%] space-y-0.5" data-testid="command-overview-carve">
          {[
            { txt: `${overview.counts.out} teams out · ${overview.counts.landed} landed`, door: overview.out[0]?.door ?? overview.landed.length ? ({ tab: "expeditions" } as CoDoor) : null },
            { txt: overview.counts.working ? `${overview.counts.working} jobs working` : "queues idle — named, not hidden", door: overview.working[0]?.door ?? null },
            { txt: `${overview.counts.moving} raids & fights moving`, door: overview.moving[0]?.door ?? null },
            ...(overview.waiting ? [{ txt: `${overview.waiting.embers} embers waiting at the Trading Post`, door: ({ tab: "market" } as CoDoor) }] : []),
          ].map((l, i) => (
            <button key={i} type="button" disabled={!l.door} onClick={() => l.door && doorOf(l.door)}
              className="block touch-manipulation bg-transparent text-left text-[13px] text-white/80 disabled:opacity-70"
              style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {l.txt}{l.door ? " →" : ""}
            </button>
          ))}
        </div>
      ) : null}

      {/* RADAR — the painted left scope (Lab: left 1%, top 15.2%, w 23%) */}
      <div className="absolute left-[1%] top-[15.2%] w-[23%] max-w-44" data-testid="command-radar">
        <div className="relative aspect-square rounded-full" style={{ boxShadow: "inset 0 0 30px rgba(45,212,191,.25)", background: "radial-gradient(circle, rgba(8,30,28,.55), rgba(0,0,0,.25) 70%)" }}>
          <div aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full"
            style={{ background: "conic-gradient(from 0deg, rgba(45,212,191,.35), transparent 22%)" }} />
          <p className="absolute inset-0 flex items-center justify-center px-3 text-center text-[11px] leading-snug text-teal-100/85"
            style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
            {towerHeld ? "Radar Tower held — its contacts read on the ground" : "No Radar Tower on held ground — no contacts to read"}
          </p>
        </div>
        <div className="mt-1 flex items-center justify-center gap-2">
          <button type="button" aria-label="Radar zoom out" data-testid="command-radar-minus"
            onClick={() => setRadarIdx((i) => Math.max(0, i - 1))}
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-teal-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>−</button>
          <span className="text-xs text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{RADAR_RANGES[radarIdx]} m</span>
          <button type="button" aria-label="Radar zoom in" data-testid="command-radar-plus"
            onClick={() => setRadarIdx((i) => Math.min(RADAR_RANGES.length - 1, i + 1))}
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-transparent text-lg text-teal-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>+</button>
        </div>
      </div>

      {/* COMMS + NAV — the painted right console's keys (Lab: top 33% / 58.5%).
          Comms keys are doors to the Formation field (named gap, see header). */}
      <div className="absolute right-[1%] top-[30%] w-[23.5%] max-w-44" data-testid="command-comms">
        <p className="text-center text-[11px] font-bold uppercase tracking-widest text-amber-100/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Comms — calls are given on the field</p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {COMMS_CALLS.map((c) => (
            <button key={c} type="button" data-testid={`command-comms-${c.toLowerCase()}`}
              onClick={() => onNavigate("room-formation")}
              className="touch-manipulation rounded-full bg-black/25 px-1 py-1.5 text-[12px] font-semibold text-amber-50/90 active:bg-amber-400/20"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              {c}
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-[11px] font-bold uppercase tracking-widest text-sky-100/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Nav</p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {districts.slice(0, 6).map((d) => (
            <button key={d.tab} type="button" data-testid={`command-nav-${d.tab}`}
              onClick={() => onNavigate(d.tab)}
              className="touch-manipulation rounded-full bg-black/25 px-1 py-1.5 text-[12px] font-semibold text-sky-50/90 active:bg-sky-400/20"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
              {d.name}
            </button>
          ))}
        </div>
      </div>

      {/* OFFICER — the standing figure is the tap target (Lab: left 1.6%,
          top 40.5%, w 11.5%); the toggle is a drawn switch beside him */}
      {officerOn ? (
        <button type="button" data-testid="command-officer" aria-label="Ask the officer"
          onClick={onOpenOfficer}
          className="absolute left-[1.6%] top-[40.5%] w-[11.5%] min-w-12 touch-manipulation bg-transparent active:translate-y-0.5">
          <img src={ROOM_SHARED_ART.officer} alt="" aria-hidden="true" draggable={false}
            className="block w-full" style={{ filter: "drop-shadow(0 5px 6px rgba(0,0,0,.6))" }} />
          <span className="block text-center text-[11px] font-semibold text-amber-100/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>Officer</span>
        </button>
      ) : null}
      <button type="button" data-testid="command-officer-toggle" aria-pressed={officerOn}
        aria-label={`Officer ${officerOn ? "on" : "off"} — the Settings toggle, drawn as a switch`}
        onClick={() => setDeviceAdjutantPopups(!officerOn)}
        className="absolute left-[2%] top-[10%] touch-manipulation bg-transparent text-[11px] font-bold uppercase tracking-widest"
        style={{ color: officerOn ? "#ffd9a0" : "rgba(255,255,255,.4)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        Officer {officerOn ? "◉ on" : "○ off"}
      </button>

      {/* DOORS along the room's wall — the camp doors, real navigation */}
      <nav className="absolute inset-x-0 bottom-[1.5%] flex flex-wrap items-end justify-center gap-x-5 gap-y-1 px-4" aria-label="Camp doors" data-testid="command-doors">
        {districts.map((d) => (
          <button key={d.tab} type="button" onClick={() => onNavigate(d.tab)}
            className="touch-manipulation bg-transparent text-[13px] font-semibold uppercase tracking-wider text-white/75 active:text-amber-200"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {d.name}
          </button>
        ))}
      </nav>
    </OperationsRoomShell>
  );
}

/** The canvas globe: orthographic projection, drag-spin, idle auto-rotate,
 *  tap = nearest projected holding. */
function GlobeFace({ markers, onTap }: { markers: GlobeMarker[]; onTap: (m: GlobeMarker | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef(0.6);
  const dragRef = useRef<{ x: number; moved: number; last: number } | null>(null);
  const idleRef = useRef(0);
  const projRef = useRef<{ m: GlobeMarker; x: number; y: number }[]>([]);
  const markersRef = useRef(markers);
  markersRef.current = markers;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    let raf = 0;
    const draw = () => {
      const ctx = cv.getContext("2d");
      if (ctx) {
        const w = cv.clientWidth, h = cv.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (!dragRef.current && performance.now() - idleRef.current > 2500) rotRef.current += 0.0016;
        const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.46;
        const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
        g.addColorStop(0, "rgba(56,120,160,.85)"); g.addColorStop(0.7, "rgba(18,52,84,.9)"); g.addColorStop(1, "rgba(6,18,32,.95)");
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = "rgba(125,211,252,.35)"; ctx.lineWidth = 1;
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(cx, cy + (i * r) / 2.6, r * Math.cos(Math.asin(i / 2.6)), r * 0.18, 0, 0, Math.PI * 2); ctx.stroke(); }
        const proj: { m: GlobeMarker; x: number; y: number }[] = [];
        for (const m of markersRef.current) {
          const phi = (m.lat * Math.PI) / 180;
          const lam = (m.lon * Math.PI) / 180 + rotRef.current;
          const z = Math.cos(phi) * Math.cos(lam);
          if (z <= 0.02) continue;
          const x = cx + r * Math.cos(phi) * Math.sin(lam);
          const y = cy - r * Math.sin(phi);
          proj.push({ m, x, y });
          ctx.beginPath(); ctx.arc(x, y, m.pulse ? 5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = lawColor(m); ctx.fill();
          ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.stroke();
          if (m.pulse) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.strokeStyle = lawColor(m); ctx.stroke(); }
        }
        projRef.current = proj;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onPointer = (kind: "down" | "move" | "up") => (e: RPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current; if (!cv) return;
    if (kind === "down") { dragRef.current = { x: e.clientX, moved: 0, last: e.clientX }; cv.setPointerCapture(e.pointerId); }
    else if (kind === "move" && dragRef.current) {
      const dx = e.clientX - dragRef.current.last;
      dragRef.current.last = e.clientX; dragRef.current.moved += Math.abs(dx);
      rotRef.current += dx * 0.008; idleRef.current = performance.now();
    } else if (kind === "up" && dragRef.current) {
      const wasTap = dragRef.current.moved < 6;
      dragRef.current = null; idleRef.current = performance.now();
      if (wasTap) {
        const rect = cv.getBoundingClientRect();
        const px = e.clientX - rect.left, py = e.clientY - rect.top;
        let best: GlobeMarker | null = null, bd = 30;
        for (const p of projRef.current) { const d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = p.m; } }
        onTap(best);
      }
    }
  };

  return (
    <canvas ref={canvasRef} data-testid="command-globe-canvas" aria-label="The Globe — drag to spin, tap a holding for its record"
      className="absolute left-1/2 top-[47.5%] aspect-square w-[58%] max-w-[520px] -translate-x-1/2 -translate-y-1/2 touch-none"
      onPointerDown={onPointer("down")} onPointerMove={onPointer("move")} onPointerUp={onPointer("up")} />
  );
}

/** The colony table: district lights on a spin ellipse; the facing
 *  district lights; tap = the real jump. */
function TableFace({ districts, onJump }: { districts: District[]; onJump: (t: Tab) => void }) {
  const [spin, setSpin] = useState(0);
  const dragRef = useRef<{ x: number; last: number } | null>(null);
  const n = districts.length;
  const facing = districts.reduce((best, _, i) => {
    const a = (i / n) * Math.PI * 2 + spin;
    const front = Math.sin(a); // bottom of the ellipse faces the chair
    return front > best.v ? { i, v: front } : best;
  }, { i: 0, v: -2 }).i;

  return (
    <div className="absolute left-1/2 top-[51.6%] h-[27%] w-[92%] -translate-x-1/2 -translate-y-1/2 touch-none"
      data-testid="command-table"
      onPointerDown={(e) => { dragRef.current = { x: e.clientX, last: e.clientX }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { if (dragRef.current) { setSpin((s) => s + (e.clientX - dragRef.current!.last) * 0.006); dragRef.current.last = e.clientX; } }}
      onPointerUp={() => { dragRef.current = null; }}>
      {districts.map((d, i) => {
        const a = (i / n) * Math.PI * 2 + spin;
        const x = 50 + Math.cos(a) * 44, y = 50 + Math.sin(a) * 38;
        const isFacing = i === facing;
        return (
          <button key={d.tab} type="button" data-testid={`command-table-${d.tab}`}
            onClick={() => onJump(d.tab)}
            className="absolute -translate-x-1/2 -translate-y-1/2 touch-manipulation bg-transparent text-center"
            style={{ left: `${x}%`, top: `${y}%`, opacity: 0.45 + 0.55 * ((Math.sin(a) + 1) / 2) }}>
            <span aria-hidden="true" className="mx-auto block h-3.5 w-3.5 rounded-full"
              style={{ background: isFacing ? "#ffd9a0" : "rgba(125,211,252,.7)", boxShadow: isFacing ? "0 0 16px rgba(255,180,80,.9)" : "0 0 8px rgba(125,211,252,.5)" }} />
            <span className="mt-0.5 block whitespace-nowrap text-[12px] font-bold uppercase tracking-wider"
              style={{ color: isFacing ? "#ffe9c4" : "rgba(255,255,255,.75)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{d.name}</span>
            {isFacing ? <span className="block whitespace-nowrap text-[11px] text-white/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{d.read}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
