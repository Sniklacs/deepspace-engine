// SATELLITE — operation 10 (Rooms Integration, Nov 23 2026).
// Vesper's post: orbital watch on REAL state.
//
//   THE SKY — the planet-orbit backdrop (shell skin). The player's
//     REAL satellites are the constellation of game/satellites.ts:
//     one eye per covered node (atlas rim + heart), at the stage
//     the season roll + research left it (0 dormant … 3 full
//     picture). Each eye rides an SVG track over the planet and
//     wears the game's own satellite art (/art/satellite/
//     satellite.webp — real game art, NOT the Lab's CSS glyphs).
//   SITES — the covered nodes stand on the planet surface at their
//     atlas positions; the sites themselves are the tap targets
//     (no chips, no list). A site's FOOTPRINT is drawn from its
//     real stage: stage ≥ 1 glows covered, stage 0 is DARK — and
//     dark ground is information, read off the footprint itself.
//   DRAG — an eye or its track can be dragged to nudge its phase.
//     NAMED HONESTY: coverage in the game today is per-node STAGE,
//     not orbital geometry — satellites.ts has no pass positions.
//     Dragging moves the READ (which eye you are looking through),
//     never the coverage; the scope says so. No fake coverage.
//   CALL EYE TO GROUND — centres the footprint of the eye over
//     the colony's own node (colonyNodeId) on the colony site and
//     reads that node's true coverage aloud.
//   RAISE THE EYE — the real research verb: the selected node's
//     next climb (satelliteTechFor) begun through beginResearchFn
//     with a free leader, exactly as the Circuit sheet fires it.
//     Never accelerable — research time alone, per satellites.ts.
//   THE ALARM — a live raidAlarm in state is the satellite net's
//     own firing; it reads here exactly as checkRaidAlarm built
//     it (stage-gated: presence at 1, identity at 2, full at 3).
//   VESPER — stands by the scope (shared cut); her line reads the
//     real coverage count + the colony's own watch; the speaker
//     stone plays it through voiceEngine (speaker "vesper").
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import { generateAtlas, type AtlasNode } from "../../game/map";
import {
  colonyNodeId, coveredNodeIds, satelliteIntelForStage, satelliteStage, satelliteTechFor,
  type SatelliteStage,
} from "../../game/satellites";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { ROOM_SHARED_ART } from "../../game/rooms-art";
import { voiceEngine } from "../../game/voice/voice-engine";

const SAT_ART = "/art/satellite/satellite.webp";
const STAGE_WORD: Record<SatelliteStage, string> = { 0: "DORMANT", 1: "ONLINE", 2: "TRACKING", 3: "FULL PICTURE" };

/** Deterministic per-eye phase (seeded by node id — no Math.random). */
function phaseOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return (h % 628) / 100;
}

export default function SatelliteRoom({
  state, now, raceId, onLeave, onBeginResearch,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  onLeave: () => void;
  /** the real research verb (play.tsx: beginResearchFn) */
  onBeginResearch: (techId: string, leaderId: string) => void;
}) {
  const atlas = useMemo(
    () => generateAtlas({ worldId: WORLD_CONFIG_PUBLIC.worldId, raceId: WORLD_CONFIG_PUBLIC.raceLock }),
    [],
  );
  const covered = useMemo(() => new Set(coveredNodeIds()), []);
  const sites: AtlasNode[] = useMemo(() => atlas.nodes.filter((n) => covered.has(n.id)), [atlas, covered]);
  const colonyId = useMemo(() => colonyNodeId(state), [state]);
  const [selectedId, setSelectedId] = useState<string>(colonyId);
  const [nudges, setNudges] = useState<Record<string, number>>({});
  const [groundedId, setGroundedId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const skyRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; startX: number; base: number } | null>(null);

  const awake = sites.filter((n) => satelliteStage(state, n.id) > 0);
  const selected = sites.find((n) => n.id === selectedId) ?? sites[0];
  const selStage = selected ? satelliteStage(state, selected.id) : 0;
  const colonyStage = satelliteStage(state, colonyId);
  const alarm = state.raidAlarm ?? null;

  const vesperLine = alarm
    ? `The net has fired — a signature over ${alarm.nodeName}. What I may say of it is set by that eye's stage, no more.`
    : colonyStage === 0
      ? `Our own ground is dark — the eye over ${sites.find((n) => n.id === colonyId)?.name ?? "the colony"} sleeps, and arrivals there are invisible. Raise it.`
      : `${awake.length} of ${sites.length} eyes are awake. Our own ground is watched at ${STAGE_WORD[colonyStage].toLowerCase()} — the dark ground elsewhere is information too.`;

  const speak = () => {
    voiceEngine.cue({ id: `sat-vesper-${vesperLine.length}-${awake.length}`, line: vesperLine, speaker: { id: "vesper" } });
  };

  // Planet-surface placement from atlas coords, normalised to the disc.
  const bounds = useMemo(() => {
    const xs = atlas.nodes.map((n) => n.x), ys = atlas.nodes.map((n) => n.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  }, [atlas]);
  const place = (n: AtlasNode) => ({
    x: 14 + ((n.x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)) * 72,
    y: 16 + ((n.y - bounds.minY) / Math.max(1, bounds.maxY - bounds.minY)) * 62,
  });

  /** Eye position on its track: ellipse around the planet disc. */
  const eyePos = (n: AtlasNode, i: number) => {
    const a = phaseOf(n.id) + (nudges[n.id] ?? 0) + now / 240_000 + (i * 0.35);
    return { x: 50 + 44 * Math.cos(a), y: 44 + 34 * Math.sin(a), a };
  };

  const callEyeToGround = () => {
    setSelectedId(colonyId);
    setGroundedId(colonyId);
    setNote(colonyStage === 0
      ? "The colony's eye is called down — and it is dormant. The footprint is dark: nothing watches our own ground."
      : `The colony's eye is over home ground — ${STAGE_WORD[colonyStage].toLowerCase()}, revealing ${satelliteIntelForStage(colonyStage)}.`);
  };

  const raiseEye = () => {
    if (!selected || selStage >= 3) return;
    const tech = satelliteTechFor(selected.id, (selStage + 1) as 1 | 2 | 3);
    const job = state.researchJobs?.find((j) => j.techId === tech.id && j.status === "researching");
    if (job) { setNote("That climb is already on the research bench — the sky cannot be hurried."); return; }
    if ((state.codices ?? 0) < tech.codicesCost) { setNote(`Short on codices — the climb takes ${tech.codicesCost} 📜 and the shelf holds ${state.codices ?? 0}.`); return; }
    const leader = (state.leaders ?? []).find((l) => l.status === "active" && !l.assignment);
    if (!leader) { setNote("No free leader stands to take the climb — research is led, or it does not start."); return; }
    onBeginResearch(tech.id, leader.id);
    setNote(`The climb to stage ${selStage + 1} is begun for ${selected.name} — research time alone, no token hastens the sky.`);
  };

  const onEyeDrag = (e: RPointerEvent, n: AtlasNode) => {
    if (!dragRef.current || dragRef.current.id !== n.id) return;
    const w = skyRef.current?.getBoundingClientRect().width ?? 1;
    setNudges((prev) => ({ ...prev, [n.id]: dragRef.current!.base + ((e.clientX - dragRef.current!.startX) / w) * Math.PI }));
  };

  return (
    <OperationsRoomShell room="satellite" raceId={raceId} title="Satellite"
      sub="Vesper's post — the eyes overhead" onLeave={onLeave}>
      <div ref={skyRef} className="absolute inset-0" data-testid="satellite-sky">
        {/* orbit tracks */}
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {sites.map((n, i) => {
            const rx = 44 - (i % 3) * 3, ry = 34 - (i % 3) * 2.5;
            return <ellipse key={n.id} cx={50} cy={44} rx={rx} ry={ry} fill="none"
              stroke={n.id === selectedId ? "rgba(125,211,252,.55)" : "rgba(125,211,252,.16)"} strokeWidth={0.3} />;
          })}
        </svg>

        {/* sites on the planet surface — the tap targets themselves */}
        {sites.map((n) => {
          const p = place(n);
          const stage = satelliteStage(state, n.id);
          const isColony = n.id === colonyId;
          const grounded = groundedId === n.id;
          return (
            <span key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              {/* the footprint: covered glow or honest dark */}
              <span aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  width: grounded ? 120 : 64 + stage * 14, height: grounded ? 120 : 64 + stage * 14,
                  background: stage > 0 ? "radial-gradient(circle, rgba(56,189,248,.30), rgba(56,189,248,.05) 70%)" : "radial-gradient(circle, rgba(0,0,0,.55), rgba(0,0,0,.15) 70%)",
                  border: grounded ? "1px solid rgba(251,191,36,.7)" : undefined,
                }} />
              <button type="button" data-testid={`satellite-site-${n.id}`}
                aria-label={`${n.name} — ${STAGE_WORD[stage]}${isColony ? " — the colony's ground" : ""}`}
                className={`relative flex h-11 w-11 items-center justify-center rounded-full border text-[13px] font-bold ${n.id === selectedId ? "border-sky-200 bg-sky-400/30 text-sky-50" : stage > 0 ? "border-sky-300/50 bg-black/45 text-sky-100" : "border-red-300/40 bg-black/60 text-red-200/80"}`}
                onClick={() => { setSelectedId(n.id); setGroundedId(null); }}>
                {stage > 0 ? stage : "·"}
              </button>
              <span className="pointer-events-none absolute left-1/2 top-full mt-0.5 w-24 -translate-x-1/2 text-center text-[10px] leading-tight text-white/75">
                {n.name}{isColony ? " ⌂" : ""}
              </span>
            </span>
          );
        })}

        {/* the eyes themselves — real game satellite art on their tracks */}
        {sites.map((n, i) => {
          const pos = eyePos(n, i);
          const stage = satelliteStage(state, n.id);
          return (
            <button key={`eye-${n.id}`} type="button" data-testid={`satellite-eye-${n.id}`}
              aria-label={`The eye over ${n.name} — ${STAGE_WORD[stage]}. Drag to nudge its track.`}
              className="absolute w-12 -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing"
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, touchAction: "none", opacity: stage > 0 ? 1 : 0.45 }}
              onPointerDown={(e) => { dragRef.current = { id: n.id, startX: e.clientX, base: nudges[n.id] ?? 0 }; setSelectedId(n.id); }}
              onPointerMove={(e) => onEyeDrag(e, n)}
              onPointerUp={() => { dragRef.current = null; }}
              onClick={() => setSelectedId(n.id)}
            >
              <img src={SAT_ART} alt="" draggable={false} className="w-full drop-shadow-[0_0_8px_rgba(125,211,252,.6)]" />
            </button>
          );
        })}
      </div>

      {/* the scope stones: call to ground + raise the eye, worked at the rim */}
      <div className="absolute bottom-[16%] left-1/2 flex -translate-x-1/2 gap-4">
        <button type="button" data-testid="satellite-call-eye" onClick={callEyeToGround}
          className="rounded-full border border-amber-200/70 bg-amber-400/20 px-5 py-2.5 text-[11px] font-bold tracking-widest text-amber-100">
          CALL EYE TO GROUND
        </button>
        {selected && selStage < 3 ? (
          <button type="button" data-testid="satellite-raise-eye" onClick={raiseEye}
            className="rounded-full border border-sky-200/60 bg-sky-400/20 px-5 py-2.5 text-[11px] font-bold tracking-widest text-sky-100">
            RAISE — STAGE {selStage + 1} · {satelliteTechFor(selected.id, (selStage + 1) as 1 | 2 | 3).codicesCost} 📜
          </button>
        ) : null}
      </div>

      {/* the selected eye's read, carved at the scope's rim */}
      {selected ? (
        <div data-testid="satellite-read" className="absolute bottom-[24%] left-1/2 w-[86%] max-w-md -translate-x-1/2 text-center text-[12.5px] leading-snug text-sky-50/90">
          {selected.name} — {STAGE_WORD[selStage]} · reveals {satelliteIntelForStage(selStage)}
          {selected.id === colonyId ? " · the colony stands under this eye" : ""}
          {selStage === 0 ? " · dark ground: arrivals here are invisible — no alarm, no ping" : ""}
        </div>
      ) : null}

      {/* the alarm, exactly as the net fired it */}
      {alarm ? (
        <div data-testid="satellite-alarm" className="absolute left-1/2 top-[8%] w-[86%] max-w-md -translate-x-1/2 text-center text-[13px] font-semibold leading-snug text-red-200">
          ⚠ THE NET HAS FIRED — {alarm.nodeName}: {alarm.intel === "presence" ? "an unidentified signature" : alarm.intel === "identity" ? "a named arrival" : "a fully read arrival"} is inbound.
        </div>
      ) : null}

      {/* Vesper by the scope + her carved line + speaker stone */}
      <div className="absolute bottom-[2%] left-[2%] flex w-[46%] max-w-xs items-end gap-2">
        <img src={ROOM_SHARED_ART.vesper} alt="Vesper" className="w-16 flex-none object-contain" draggable={false} />
        <div>
          <p data-testid="satellite-vesper-line" className="text-[12px] italic leading-snug text-sky-50/90">“{vesperLine}”</p>
          <button type="button" data-testid="satellite-vesper-speaker" onClick={speak}
            className="mt-1 rounded-full border border-sky-200/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-sky-100">
            🔊 Hear her
          </button>
        </div>
      </div>

      {/* facts carved on the rim */}
      <div data-testid="satellite-rim" className="absolute bottom-[2%] right-[2%] w-[46%] max-w-sm text-right text-[11.5px] leading-relaxed text-white/75">
        <p>{awake.length} of {sites.length} eyes awake · season {state.seasonId ?? "—"}</p>
        <p>Coverage is the eye's STAGE, not its place in the sky — dragging an eye moves the read, never the coverage. The game keeps no orbital pass positions; that gap stands named, not faked.</p>
        {note ? <p data-testid="satellite-note" className="text-amber-100/90">{note}</p> : null}
      </div>
    </OperationsRoomShell>
  );
}
