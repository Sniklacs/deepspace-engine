// RADAR — operation 9 (Rooms Integration, Nov 23 2026).
// Semira's watch: the settlement perimeter on REAL state.
//
//   THE HOLO — the colony ground (shared art, the game's own ground
//     read) tilted over the emitter. On it stand the REAL radar
//     posts: bunkers on the player's held beachheads carrying an
//     emplaced radar-tower or small-radar (war/beachheads
//     bunkerDefenses + ground/ground-radar — the counting sense).
//     Held bunkers without a tower stand hollow — they are the
//     seats a post can be planted on.
//   MODES — levers on the emitter base:
//     WATCH      tap a post/bunker/waypoint to read it; SET COURSE
//                designates it in that ground's real waypoint book.
//     DROP RADAR tap a held bunker → the REAL emplace verb
//                (beachheadOrderFn "emplace") — the SAME door plants
//                either post: the Small Radar (Defense Systems 1,
//                half eye) or the Radar Tower (L4, full eye); a lever
//                on the emitter base picks which (Hans, Nov 26 2026).
//     DRAW RING  drag the ring's six handles by hand. The ring is a
//                SESSION read — the game persists no perimeter ring
//                record today (named gap, carved on the rim).
//   RANGE DIAL — ×1/×2/×3 on the emitter rim (Lab steps; the rim
//     reads the tower's real eye, RADAR_EYE_M, at ×1 scaling out).
//   CONTACTS — presence-grade ONLY (Scan Intel Law), and honest:
//     no live contact feed stands on this surface in the game today
//     (contacts exist only inside a live ground fight, where
//     ground-radar radarContacts counts them under a held tower).
//     The rim says so instead of spawning traffic. No knocks can be
//     counted here for the same reason — named, not faked.
//   WAYPOINT + GO — SET WAYPOINT plants a mark in the HOME ground's
//     real book (waypoints.ts, persisted by waypointsSyncFn); GO
//     seats it active (set course) and opens the Cradle, the home
//     ground's door — the hero walks the ground there. JUMP THERE
//     has NO true verb in the game: the room wires designate → set
//     course and names the instant jump on the rim, never fakes it.
//     CLEAR — THE UNDO RULE (Hans, Nov 24 2026): a mark planted in
//     this room is cleared in this room, on the selected mark's
//     stone, through the same removeWaypoint verb the ground's nav
//     panel uses and the same onWaypoints sync. (Before this, the
//     room planted marks it could never clear — Hans planted "WP-1"
//     and had no way to be rid of it here.)
//   SEMIRA — stands at the table (shared cut); her line reads the
//     real watch state; the speaker stone plays it through the
//     game's voice engine (voiceEngine cue, speaker "semira").
import { useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { bunkerDefenses, type Beachhead, type Bunker, type TurretKind } from "../../game/war/beachheads";
import { RADAR_EYE_M, RADAR_TOWER_KIND, SMALL_RADAR_EYE_M, SMALL_RADAR_KIND, radarGrade } from "../../game/ground/ground-radar";
import { FIELD_D, FIELD_W } from "../../game/ground/ground-model";
import {
  WORLD_WAYPOINT_SPAN, addWaypoint, removeWaypoint, setActiveWaypoint, waypointBookFor,
  type WaypointBook,
} from "../../game/waypoints";
import { HOME_GROUND_ID } from "../../game/home-ground";
import { ROOM_SHARED_ART, roomSkinResolution, roomSkinUrl } from "../../game/rooms-art";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import TroopFigure from "../TroopFigure";
import { TURRET_SPRITES } from "../../game/turret-art";
import { voiceEngine } from "../../game/voice/voice-engine";

type Mode = "watch" | "drop" | "draw";
const RANGES = [1, 2, 3] as const;

interface Post { bh: Beachhead; bunker: Bunker; tower: boolean; small: boolean; held: boolean }

function heldBy(b: Bunker, colonyId: string): boolean {
  return b.controller?.colonyId === colonyId || b.garrison?.owner?.colonyId === colonyId || b.conversion?.by?.colonyId === colonyId;
}

export default function RadarRoom({
  state, raceId, onLeave, onNavigate, onEmplaceRadar, onWaypoints,
}: {
  state: GameState;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  /** the real emplace verb (play.tsx: beachheadOrderFn emplace <kind>) —
   *  one door plants either radar post (Hans, Nov 26 2026). */
  onEmplaceRadar: (beachheadId: string, bunkerId: string, kind: TurretKind) => void;
  /** persist a ground's waypoint book (play.tsx: waypointsSyncFn) */
  onWaypoints: (groundId: string, book: WaypointBook) => void;
}) {
  const colonyId = state.gameId ?? "";
  const [mode, setMode] = useState<Mode>("watch");
  const [rangeIdx, setRangeIdx] = useState(0);
  const [ring, setRing] = useState({ rx: 30, ry: 21 }); // % of holo, session-only (gap named on rim)
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ kind: "handle"; i: number } | null>(null);

  const [dropKind, setDropKind] = useState<TurretKind>(SMALL_RADAR_KIND as TurretKind);
  const posts: Post[] = useMemo(() => {
    const out: Post[] = [];
    for (const bh of state.beachheads ?? []) {
      for (const b of bh.bunkers) {
        const held = heldBy(b, colonyId);
        const tower = bunkerDefenses(b).some((k) => k.kind === RADAR_TOWER_KIND);
        const small = bunkerDefenses(b).some((k) => k.kind === SMALL_RADAR_KIND);
        if (tower || small || held) out.push({ bh, bunker: b, tower, small, held });
      }
    }
    return out;
  }, [state.beachheads, colonyId]);

  const towers = posts.filter((p) => p.tower && p.held);
  const watchGrade = useMemo(
    () => (state.beachheads ?? []).reduce<ReturnType<typeof radarGrade>>(
      (acc, bh) => (acc === "big" ? acc : (radarGrade(bh, colonyId) ?? acc)),
      null,
    ),
    [state.beachheads, colonyId],
  );
  const homeBook = useMemo(
    () => waypointBookFor(state.waypoints, HOME_GROUND_ID, WORLD_WAYPOINT_SPAN),
    [state.waypoints],
  );
  const stand = state.presence?.stand && state.presence.stand.groundId === HOME_GROUND_ID ? state.presence.stand : null;
  const range = RANGES[rangeIdx];

  const semiraLine = watchGrade === null
    ? "No radar stands on held ground, so the watch is blind. Plant a radar post and this table wakes."
    : watchGrade === "small"
      ? "A small radar holds the perimeter. Its eye reaches two and a half miles — what crosses inside a fight, it counts."
      : towers.length === 1
        ? "One tower holds the perimeter. Its eye reaches five miles — what crosses inside a fight, it counts."
        : `${towers.length} towers hold the perimeter. The ring is only as honest as the ground under it.`;

  const pct = (e: RPointerEvent) => {
    const r = planeRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)),
    };
  };

  /** Tap on the holo ground itself, per mode. */
  const tapGround = (e: RPointerEvent) => {
    if (mode === "draw") return;
    const p = pct(e);
    if (mode === "drop") {
      setNote("A post stands on a bunker, not bare dirt — tap one of your held bunkers and the post goes up there.");
      return;
    }
    // WATCH: plant the waypoint at the tapped ground (the real book).
    const at = { x: ((p.x - 50) / 50) * (WORLD_WAYPOINT_SPAN.x / 2), z: ((p.y - 50) / 50) * (WORLD_WAYPOINT_SPAN.z / 2) };
    const res = addWaypoint(homeBook, at, undefined, WORLD_WAYPOINT_SPAN);
    if (!res.ok) { setNote("The book is full — twelve marks stand. Tap a mark and clear it here to make room."); return; }
    onWaypoints(HOME_GROUND_ID, res.book);
    setSelected(`wp:${res.added.id}`);
    setNote(`${res.added.name} set on the home ground. GO seats the course — the hero walks it on the ground.`);
  };

  /** THE UNDO RULE: clear a planted mark, here where it was planted —
   *  the nav panel's own removeWaypoint verb, the room's own sync. */
  const clearMark = (id: string) => {
    const w = homeBook.list.find((x) => x.id === id);
    onWaypoints(HOME_GROUND_ID, removeWaypoint(homeBook, id, WORLD_WAYPOINT_SPAN));
    setSelected(null);
    setNote(w ? `${w.name} cleared from the home ground.` : "Mark cleared from the home ground.");
  };

  /** Designate → set course: the verb that exists, for posts and marks alike. */
  const setCourseToPost = (p: Post) => {
    const book = waypointBookFor(state.waypoints, p.bh.id);
    const at = { x: (p.bunker.x - 0.5) * FIELD_W, z: (p.bunker.y - 0.5) * FIELD_D };
    const res = addWaypoint(book, at, p.tower ? "Radar post" : "Bunker");
    if (!res.ok) { setNote("That ground's book is full — the course cannot be set until a mark is cleared."); return; }
    onWaypoints(p.bh.id, setActiveWaypoint(res.book, res.added.id));
    setNote(`Course set to ${p.bh.name}. No instant jump exists in the game — the course is the honest verb, and the ground walks it.`);
  };

  const goToActive = () => {
    const active = homeBook.list.find((w) => w.id === homeBook.activeId) ?? homeBook.list[homeBook.list.length - 1];
    if (!active) { setNote("No mark stands in the home book yet — tap the ground in WATCH to set one."); return; }
    onWaypoints(HOME_GROUND_ID, setActiveWaypoint(homeBook, active.id, WORLD_WAYPOINT_SPAN));
    onNavigate("colony");
  };

  const speak = () => {
    voiceEngine.cue({ id: `radar-semira-${semiraLine.length}-${towers.length}`, line: semiraLine, speaker: { id: "semira" } });
  };

  const handlePos = (i: number) => {
    const a = (i * 60 * Math.PI) / 180;
    return { x: 50 + ring.rx * Math.cos(a), y: 50 + ring.ry * Math.sin(a) };
  };

  /** The skin this stage stands on — a "race-family" source means
   *  the race's warroom banner stands in as a holding skin for the
   *  owed radar painting, named on a plate (the Shipyard pattern). */
  const skin = roomSkinResolution("radar", raceId);
  const skinRace = (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const skinRaceName = skinRace ? skinRace.charAt(0).toUpperCase() + skinRace.slice(1) : "";

  return (
    <OperationsRoomShell room="radar" raceId={raceId} title="Radar"
      sub="Semira's watch — the perimeter stands here" onLeave={onLeave}>
      {/* HOLDING SKIN PLATE — stands only where the race's warroom
          banner stands in for the owed radar painting. */}
      {skin.source === "race-family" ? (
        <p className="pointer-events-none absolute left-1/2 top-[1.5%] z-10 w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="radar-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {skinRaceName} warroom banner stands in for the radar room until her own painting is drawn.
        </p>
      ) : null}
      {/* emitter glow under the holo */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[86%] h-24 w-56 -translate-x-1/2 rounded-[50%] bg-cyan-400/15 blur-xl" />

      {/* THE HOLO — tilted colony ground, worked by hand */}
      <div className="absolute left-1/2 top-[6%] h-[62%] w-[92%] max-w-3xl -translate-x-1/2" style={{ perspective: "700px" }}>
        <div
          ref={planeRef}
          data-testid="radar-holo"
          className="relative h-full w-full overflow-hidden rounded-[46%_54%_52%_48%/58%_60%_40%_42%] shadow-[0_0_60px_rgba(56,189,248,.25)]"
          style={{ transform: "rotateX(38deg)", transformStyle: "preserve-3d", touchAction: "none" }}
          onPointerDown={(e) => { if (!(e.target as HTMLElement).dataset.post && !(e.target as HTMLElement).dataset.handle) tapGround(e); }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const p = pct(e);
            setRing(() => ({ rx: Math.max(8, Math.min(46, Math.abs(p.x - 50))), ry: Math.max(6, Math.min(34, Math.abs(p.y - 50))) }));
          }}
          onPointerUp={() => { dragRef.current = null; }}
        >
          {/* the watch field's ground resolves through the room
              seam (Race-Fit interim, Nov 24 2026): Draconians keep
              the shared colony ground; every other race's field
              stands on its own warroom family — never the Draconian
              ground painting worn as its own. */}
          <img src={roomSkinUrl("radar", raceId) ?? ROOM_SHARED_ART.colonyGround} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover opacity-90" />
          {/* the watch ring + its six handles */}
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <ellipse cx={50} cy={50} rx={ring.rx} ry={ring.ry} fill="rgba(56,189,248,.07)" stroke="#38bdf8" strokeWidth={0.5} strokeDasharray="2 1.4" />
          </svg>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const h = handlePos(i);
            return (
              <button key={i} type="button" data-handle="1" data-testid={`radar-ring-handle-${i}`}
                aria-label={`Ring handle ${i + 1} — drag to redraw the watch ring`}
                className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-200/80 bg-cyan-400/30"
                style={{ left: `${h.x}%`, top: `${h.y}%`, touchAction: "none" }}
                onPointerDown={(e) => { e.stopPropagation(); if (mode !== "draw") setMode("draw"); dragRef.current = { kind: "handle", i }; }}
              />
            );
          })}
          {/* REAL posts + held seats, at their bunkers' true positions */}
          {posts.map((p) => (
            <button key={p.bunker.id} type="button" data-post="1" data-testid={`radar-post-${p.bunker.id}`}
              aria-label={p.tower ? `Radar post on ${p.bh.name}` : p.small ? `Small radar on ${p.bh.name}` : `Held bunker on ${p.bh.name} — no radar yet`}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${p.bunker.x * 100}%`, top: `${p.bunker.y * 100}%`, width: "13%", touchAction: "manipulation" }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                setSelected(`post:${p.bunker.id}`);
                if (mode === "drop") {
                  if (p.tower || p.small) setNote("A radar already stands on that bunker.");
                  else if (!p.held) setNote("That ground is not held — a post only stands on your own ground.");
                  else { onEmplaceRadar(p.bh.id, p.bunker.id, dropKind); setNote(`Planting the ${dropKind === SMALL_RADAR_KIND ? "small radar" : "radar tower"} on ${p.bh.name} — the bench pays its way.`); }
                }
              }}
            >
              {p.tower || p.small ? (
                <img src={TURRET_SPRITES[(p.tower ? RADAR_TOWER_KIND : SMALL_RADAR_KIND) as TurretKind]} alt="" draggable={false}
                  className="w-full drop-shadow-[0_0_10px_rgba(56,189,248,.8)]" />
              ) : (
                <TroopFigure kind="longeye" raceId={raceId} className="mx-auto w-3/5 opacity-70" />
              )}
            </button>
          ))}
          {/* the hero's real stand, when he stands on the home ground */}
          {stand ? (
            <span aria-hidden="true" className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-200 bg-amber-400/70"
              style={{ left: `${(stand.x / WORLD_WAYPOINT_SPAN.x + 0.5) * 100}%`, top: `${(stand.z / WORLD_WAYPOINT_SPAN.z + 0.5) * 100}%` }} />
          ) : null}
          {/* real waypoints in the home book */}
          {homeBook.list.map((w) => (
            <button key={w.id} type="button" data-post="1" data-testid={`radar-waypoint-${w.id}`}
              aria-label={`Waypoint ${w.name}${w.id === homeBook.activeId ? " — course set" : ""}`}
              className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] font-bold ${w.id === homeBook.activeId ? "border-amber-200 bg-amber-400/50 text-amber-50" : "border-white/60 bg-black/40 text-white/85"}`}
              style={{ left: `${(w.x / WORLD_WAYPOINT_SPAN.x + 0.5) * 100}%`, top: `${(w.z / WORLD_WAYPOINT_SPAN.z + 0.5) * 100}%` }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => { setSelected(`wp:${w.id}`); onWaypoints(HOME_GROUND_ID, setActiveWaypoint(homeBook, w.id, WORLD_WAYPOINT_SPAN)); setNote(`Course set to ${w.name}. GO walks it from the Cradle's home ground.`); }}
            >{w.name.replace("WP-", "")}</button>
          ))}
        </div>
      </div>

      {/* mode levers on the emitter base */}
      <div className="absolute bottom-[15%] left-1/2 flex -translate-x-1/2 items-end gap-5" role="group" aria-label="Watch modes">
        {([["watch", "WATCH"], ["drop", "DROP RADAR"], ["draw", "DRAW RING"]] as [Mode, string][]).map(([m, label]) => (
          <button key={m} type="button" data-testid={`radar-mode-${m}`} aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-t-full border px-4 pb-2 pt-3 text-[11px] font-bold tracking-widest ${mode === m ? "border-cyan-200/80 bg-cyan-400/25 text-cyan-50" : "border-white/20 bg-black/40 text-white/60"}`}>
            {label}
          </button>
        ))}
        {/* which post the drop plants — the same door, both posts
            (Hans, Nov 26 2026): the small radar from Defense Systems 1,
            the tower from L4. Shown only while DROP RADAR stands. */}
        {mode === "drop" && (
          <span className="flex items-end gap-2" role="group" aria-label="Radar post to plant">
            {([[SMALL_RADAR_KIND, "SMALL RADAR"], [RADAR_TOWER_KIND, "RADAR TOWER"]] as [string, string][]).map(([k, label]) => (
              <button key={k} type="button" data-testid={`radar-drop-${k}`} aria-pressed={dropKind === k}
                onClick={() => setDropKind(k as TurretKind)}
                className={`rounded-t-full border px-3 pb-2 pt-3 text-[10px] font-bold tracking-widest ${dropKind === k ? "border-amber-200/80 bg-amber-400/25 text-amber-50" : "border-white/20 bg-black/40 text-white/60"}`}>
                {label}
              </button>
            ))}
          </span>
        )}
        {/* range dial on the emitter rim */}
        <button type="button" data-testid="radar-range-dial" aria-label={`Range dial — currently times ${range}`}
          onClick={() => setRangeIdx((i) => (i + 1) % RANGES.length)}
          className="flex h-14 w-14 items-center justify-center rounded-full border border-cyan-200/60 bg-black/50 text-sm font-bold text-cyan-100">
          ×{range}
        </button>
        <button type="button" data-testid="radar-go" onClick={goToActive}
          className="rounded-t-full border border-amber-200/70 bg-amber-400/20 px-5 pb-2 pt-3 text-[11px] font-bold tracking-widest text-amber-100">
          GO ›
        </button>
      </div>

      {/* the selected post's course stone */}
      {selected?.startsWith("post:") ? (() => {
        const p = posts.find((x) => `post:${x.bunker.id}` === selected);
        if (!p) return null;
        return (
          <button type="button" data-testid="radar-set-course"
            className="absolute bottom-[24%] left-1/2 -translate-x-1/2 rounded-full border border-white/30 bg-black/55 px-4 py-2 text-xs font-semibold text-white/90"
            onClick={() => setCourseToPost(p)}>
            SET COURSE — {p.bh.name} {p.tower ? "· tower post" : "· held bunker"}
          </button>
        );
      })() : null}

      {/* the selected mark's stone — its name, its course state, and
          its undo: CLEAR THE MARK, standing where the mark was made */}
      {selected?.startsWith("wp:") ? (() => {
        const w = homeBook.list.find((x) => `wp:${x.id}` === selected);
        if (!w) return null;
        return (
          <div className="absolute bottom-[24%] left-1/2 flex -translate-x-1/2 items-center gap-2">
            <span data-testid="radar-mark-name"
              className="rounded-full border border-white/30 bg-black/55 px-4 py-2 text-xs font-semibold text-white/90">
              {w.name}{homeBook.activeId === w.id ? " · course set" : ""}
            </span>
            <button type="button" data-testid="radar-clear-mark"
              className="rounded-full border border-amber-200/60 bg-amber-400/20 px-4 py-2 text-xs font-bold text-amber-100"
              onClick={() => clearMark(w.id)}>
              CLEAR THE MARK
            </button>
          </div>
        );
      })() : null}

      {/* Semira at the table + her carved line + speaker stone */}
      <div className="absolute bottom-[2%] left-[2%] flex w-[46%] max-w-xs items-end gap-2">
        <img src={ROOM_SHARED_ART.semira} alt="Semira" className="w-16 flex-none object-contain" draggable={false} />
        <div>
          <p data-testid="radar-semira-line" className="text-[12px] italic leading-snug text-cyan-50/90">“{semiraLine}”</p>
          <button type="button" data-testid="radar-semira-speaker" onClick={speak}
            className="mt-1 rounded-full border border-cyan-200/40 bg-black/40 px-3 py-1 text-[11px] font-semibold text-cyan-100">
            🔊 Hear her
          </button>
        </div>
      </div>

      {/* facts carved on the emitter rim — no plate, no deck traffic */}
      <div data-testid="radar-rim" className="absolute bottom-[2%] right-[2%] w-[46%] max-w-sm text-right text-[11.5px] leading-relaxed text-white/75">
        <p>{watchGrade ? (watchGrade === "big" ? `${towers.length} tower${towers.length === 1 ? "" : "s"} held · eye ${Math.round(RADAR_EYE_M * range).toLocaleString()} m at ×${range}` : `small radar held · eye ${Math.round(SMALL_RADAR_EYE_M * range).toLocaleString()} m at ×${range}`) : "NO RADAR HELD — the watch is blind"}</p>
        <p>Contacts: none stand on this surface — the radar counts them inside a live ground fight, presence-grade only. Cloaked passes show nothing, by law.</p>
        <p>Ring + post drag are session reads: the game keeps no perimeter-ring record, and a post moves only by emplacing on its bunker. JUMP THERE does not exist — SET COURSE is the true verb.</p>
        {note ? <p data-testid="radar-note" className="text-amber-100/90">{note}</p> : null}
      </div>
    </OperationsRoomShell>
  );
}
