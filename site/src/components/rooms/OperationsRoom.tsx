// OPERATIONS — operation 11 of 11, RESHAPED Nov 30 2026 on Hans's
// strike: "revert that back to operations were going on, drop that
// circuitry as much as we can, just put the skins in there." The
// room is the LIVE room again: the globe peeled open, and inside the
// tear every operation going on in the colony stands AT ITS SITE,
// dressed in its own troops' skins, watched as it happens —
// expeditions out, battles standing, raids inbound, Chorus strikes
// stood at the ground they march FROM, rallies, crossings, fights
// abroad, and the colony's own home work at the Cradle. One pure
// derivation plants them all (game/ops-operation-stands).
//
//   THE CIRCUITRY IS OUT. The Circuit's data furniture — the launch
//     pad (gates, the Bill, the RiskModal), the full selected-site
//     sheet, the legend, the Board as a carved text list, and the
//     World's Notice rankings — left this room and lives on the
//     standalone Circuit page again (CircuitPage carries the pad,
//     the sheet, the legend, and the Notice's full content — the
//     same server fns; nothing was deleted, Operations stopped
//     carrying it). Every door the Board's rows carried stands on
//     its operation's stand in the tear: JOIN on the battle stand,
//     RESPOND on the inbound stand, GO TO THE PARTY + the GoThere
//     door on the fight-abroad stand, HOME at the tear's edge.
//   PER-PLANET TORN COLORS (Hans, the headline): the tear wears the
//     planet's OWN colors — ground, peeled slabs, tear glow and
//     traces graded by the world's palette (game/ops-planet-palette,
//     the system view's per-race planet palettes). Six worlds, six
//     torn planets. Per-planet Operations paintings stay owed art.
//   THE GROUND DOORS stand as they always have: a stone arch at
//     every walkable site and at the Cradle — the same presence-
//     return crossing (the CircuitPage ground host renders the
//     ground; one ground truth, no forked state).
//   THE SKY STAYS (the Satellite fold is Hans's to rule on another
//     day): one eye per covered node riding its track over the tear,
//     footprints on the sites (stage ≥ 1 glows covered, stage 0 is
//     DARK — dark ground is information), the raid alarm read over
//     the tear, and the per-site sky block on the selected site's
//     panel — RAISE THE EYE fires the real research verb with the
//     Satellite Room's own guards; Vesper's line stands there.
//   THE OFFICER — Azazel-3 at the tear's edge. His tap SPEAKS the
//     operations word through the voice engine AND carves the line
//     beside him. When nothing is running he says so honestly: the
//     tear is quiet, and the quiet stands in the scene too.
//   NAMED HOLE: resupply runs have no verb or record anywhere in
//     the game yet, so no resupply stand exists — the face shows
//     none rather than faking one.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState, Zone } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { generateAtlas, type AtlasNode } from "../../game/map";
import { islandPos } from "../../game/circuit-island-map";
import {
  colonyNodeId, coveredNodeIds, satelliteIntelForStage,
  satelliteStage, satelliteTechFor, type SatelliteStage,
} from "../../game/satellites";
import { opsBoard } from "../../game/ops-board";
import { operationStands, opStandsByZone, type OperationStand } from "../../game/ops-operation-stands";
import { opsPlanetColors } from "../../game/ops-planet-palette";
import { useT } from "../i18n/I18n";
import { presenceStandLine } from "../../game/presence";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { ROOM_SHARED_ART, type RoomTroopKind } from "../../game/rooms-art";
import TroopFigure from "../TroopFigure";
import { currentZoneForSlot, slotIdOf } from "../../game/living-sites";
import { ZONES } from "../../game/zones";
import { homeGroundOf } from "../../game/home-ground";
import { useTutFocus } from "../../game/tutorial/ui-store";
import { voiceEngine } from "../../game/voice/voice-engine";
import { leaderName } from "../../game/research";
import { requestCrossingReturn } from "../../game/crossing-return";
import { requestRallyBoard } from "../../game/rally-entry";
import GoThereDoor, { type GoThereDest } from "../GoThereDoor";

const TROOP_BY_KIND: Record<string, RoomTroopKind[]> = {
  heart: ["thunder"],
  rim: ["reaver", "longeye"],
  near: ["warden", "bulwark"],
  cradle: ["warden"],
};

const SAT_ART = "/art/satellite/satellite.webp";
const STAGE_WORD: Record<SatelliteStage, string> = { 0: "DORMANT", 1: "ONLINE", 2: "TRACKING", 3: "FULL PICTURE" };

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Deterministic per-eye phase (seeded by node id — no Math.random). */
function phaseOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return (h % 628) / 100;
}

/** "2h 14m" / "44m" / "38s" / "now" — the stands' clocks, carved plain. */
function fmtLeft(ms: number): string {
  if (ms <= 0) return "now";
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, "0")}m`;
}

const CARVE = "text-[#d8c9a8] [text-shadow:0_1px_2px_rgba(0,0,0,.9),0_0_6px_rgba(0,0,0,.7)]";
const CARVE_DIM = "text-[#9a8d72] [text-shadow:0_1px_2px_rgba(0,0,0,.9)]";
const STONE = "touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest";
const stoneStyle = (hot = false) => ({
  borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%",
  background: hot
    ? "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)"
    : "radial-gradient(ellipse at 50% 30%, rgba(120,90,50,.4), rgba(20,12,6,.95) 75%)",
  color: "#ffd9a8",
  boxShadow: "inset 0 0 10px rgba(0,0,0,.7)",
});
const doorStone = (hot = false) => ({
  borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%",
  background: hot
    ? "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)"
    : "radial-gradient(ellipse at 50% 30%, rgba(120,90,50,.4), rgba(20,12,6,.95) 75%)",
  color: "#ffe3b8",
});

export default function OperationsRoom({
  state,
  now,
  raceId,
  onLeave,
  onNavigate,
  onEnterBattle,
  onRallySite,
  onRespondToRaid,
  onEnterSiteGround,
  onEnterHomeGround,
  onBeginResearch,
  onGoThere,
  focusZoneId,
  onFocusConsumed,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  /** the session token — carried in the contract; the Notice that
   *  read it moved back to the Circuit page with the rankings */
  token: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  /** the battle-join crossing that exists (battle-entry.ts) */
  onEnterBattle: (battleId: string) => void;
  /** launchFn — the Circuit launch pad's own verb, now the Circuit
   *  page's to fire; carried in the contract, not fired here */
  onLaunchExpedition: (zoneId: string, scientists: number) => void;
  /** the launch face's shortage pop-up verb — the Circuit page's
   *  pad carries it now; kept in the contract */
  onCraft?: (kind: import("../../game/engine").CraftKind, count: number) => Promise<unknown> | unknown;
  onFormRaid: () => void;
  onLaunchRaid: (raidId: string) => void;
  onRallySite: (input: { name: string; zoneId: string; heart: boolean }) => void;
  onRespondToRaid: (input: { raidId: string; nodeName: string; landsAt: number }) => void;
  /** THE GROUND DOOR verb — the presence-return crossing to the site's
   *  own ground (the CircuitPage host renders the ground; one truth) */
  onEnterSiteGround: (zone: Zone) => void;
  /** the Cradle's door — the presence-return crossing home */
  onEnterHomeGround: () => void;
  /** RAISE THE EYE — the real research verb (beginResearchFn) */
  onBeginResearch: (techId: string, leaderId: string) => void;
  /** the supplies remedy — the host's store; the pad's remedies ride
   *  the Circuit page now, kept in the contract */
  onOpenStore: () => void;
  /** the bench remedy — the host's Prepare walk; likewise the pad's */
  onPrepareSite: (zone: Zone, scientists: number) => void;
  /** GO THERE — the solo-flight verb (soloFlightFn), as the World hosts it */
  onGoThere: (dest: GoThereDest) => void;
  /** a repointed signpost's carried site (zone id) — select it on arrival */
  focusZoneId?: string | null;
  onFocusConsumed?: () => void;
}) {
  const [selId, setSelId] = useState<string | null>(null);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const [satNote, setSatNote] = useState<string | null>(null);
  const [nudges, setNudges] = useState<Record<string, number>>({});
  const dragRef = useRef<{ id: string; startX: number; base: number } | null>(null);
  const t = useT();
  const doorLit = useTutFocus() === "site-door";

  // The ONE Circuit atlas — the same seeded geography CircuitPage
  // draws (the tear's ground truth; the web itself is not circuitry,
  // it is where the colony's operations stand).
  const atlas = useMemo(
    () => generateAtlas({ worldId: WORLD_CONFIG_PUBLIC.worldId, raceId: WORLD_CONFIG_PUBLIC.raceLock }),
    [],
  );
  const covered = useMemo(
    () => new Set(coveredNodeIds(WORLD_CONFIG_PUBLIC.worldId)),
    [],
  );
  // AMENDMENT #1 — this planet's own torn colors.
  const colors = useMemo(() => opsPlanetColors(), []);
  const pal = colors.palette;

  // THE STANDS — every operation in the colony, one derivation.
  const stands = useMemo(() => operationStands(state, now), [state, now]);
  const standsAtZone = useMemo(() => opStandsByZone(stands), [stands]);
  const colonyStands = useMemo(() => stands.filter((s) => s.atColony), [stands]);
  const board = useMemo(() => opsBoard(state, now), [state, now]);

  // Site positions inside the rip: the island map's own coordinates
  // (the Circuit stage's geography), normalised into the tear.
  const placed = useMemo(() => {
    return atlas.nodes.map((n) => {
      const p = islandPos(n.id);
      return { node: n, x: (p.x / 1120) * 100, y: (p.y / 2240) * 100 };
    });
  }, [atlas]);
  const posOf = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const p of placed) m.set(p.node.id, { x: p.x, y: p.y });
    return m;
  }, [placed]);

  const homeGround = useMemo(() => homeGroundOf(state), [state]);
  const colonyId = useMemo(() => colonyNodeId(state), [state]);
  const alarm = state.raidAlarm ?? null;

  // COLONY-FIRST GEOGRAPHY: the nodes where the colony has operations
  // stand forward; the rest of the web recedes. A stand whose zone
  // has no node in this tear (risen ground) falls to the far edge —
  // no operation is ever invisible.
  const placedZoneIds = useMemo(
    () => new Set(atlas.nodes.map((n) => n.zoneId).filter((z): z is string => !!z)),
    [atlas],
  );
  const edgeStands = useMemo(
    () => stands.filter((s) => s.atEdge || (s.zoneId && !placedZoneIds.has(s.zoneId))),
    [stands, placedZoneIds],
  );
  const liveNodeIds = useMemo(() => {
    const live = new Set<string>();
    for (const { node } of placed) {
      if (node.zoneId && (standsAtZone.get(node.zoneId)?.length ?? 0) > 0) live.add(node.id);
      if (node.id === colonyId && colonyStands.length > 0) live.add(node.id);
    }
    return live;
  }, [placed, standsAtZone, colonyId, colonyStands]);

  // A repointed signpost's arrival: select the carried site, pulse it.
  useEffect(() => {
    if (!focusZoneId) return;
    const node = atlas.nodes.find((n) => n.zoneId === focusZoneId)
      ?? atlas.nodes.find((n) => n.zoneId && slotIdOf(focusZoneId) === n.zoneId)
      ?? atlas.nodes.find((n) => n.id === focusZoneId);
    if (node) setSelId(node.id);
    onFocusConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusZoneId]);

  const sel = atlas.nodes.find((n) => n.id === selId) ?? null;
  const selCovered = sel ? covered.has(sel.id) : false;
  const selEyeStage = sel ? satelliteStage(state, sel.id) : 0;
  const selRallyStand = sel?.zoneId
    ? stands.find((s) => s.kind === "rally" && s.zoneId === sel.zoneId)
    : undefined;

  const youLine =
    board.you.kind === "crossing"
      ? `YOU — mid-crossing, bound for ${board.you.toWorldName}`
      : board.you.kind === "stand"
        ? `YOU — ${presenceStandLine(board.you.view, t) ?? "in the field"}`
        : `YOU — home at ${board.you.colonyName}, ${board.you.worldName}`;

  // THE OFFICER SPEAKS: the tap fires the game's real voice path AND
  // carves the line — the spoken line is the caption. He counts the
  // stands now, not the retired Board list.
  const officerSpeak = () => {
    const n = (k: OperationStand["kind"]) => stands.filter((s) => s.kind === k).length;
    const spoken = stands.length === 0
      ? "The tear is quiet, commander. Nothing moving, nothing burning. A good hour to launch."
      : `${stands.length} operation${stands.length === 1 ? "" : "s"} standing in the tear — ${n("expedition")} team${n("expedition") === 1 ? "" : "s"} out, ${n("battle")} battle${n("battle") === 1 ? "" : "s"} standing, ${n("incoming") + n("chorus-origin") > 0 ? `${n("incoming")} inbound, ` : ""}${n("crossing") + n("fight")} abroad or in flight, ${n("homework")} working at home. The doors stand at the sites themselves.`;
    setOfficerLine(`Azazel-3: ${spoken}`);
    voiceEngine.cue({ id: `ops-officer-${spoken.length}-${stands.length}`, line: spoken, speaker: { id: "azazel-3" } });
  };

  // RAISE THE EYE — the Satellite Room's own guards, verbatim logic:
  // a climb already on the bench, codices short, no free leader — each
  // named in place; otherwise the real research verb fires.
  const raiseEye = (node: AtlasNode) => {
    const stage = satelliteStage(state, node.id);
    if (stage >= 3) return;
    const tech = satelliteTechFor(node.id, (stage + 1) as 1 | 2 | 3);
    const job = state.researchJobs?.find((j) => j.techId === tech.id && j.status === "researching");
    if (job) { setSatNote("That climb is already on the research bench — the sky cannot be hurried."); return; }
    if ((state.codices ?? 0) < tech.codicesCost) { setSatNote(`Short on codices — the climb takes ${tech.codicesCost} 📜 and the shelf holds ${state.codices ?? 0}.`); return; }
    const leader = (state.leaders ?? []).find((l) => l.status === "active" && !l.assignment);
    if (!leader) { setSatNote("No free leader stands to take the climb — research is led, or it does not start."); return; }
    onBeginResearch(tech.id, leader.id);
    setSatNote(`The climb to stage ${stage + 1} is begun for ${node.name} — research time alone, no token hastens the sky.`);
  };

  const callEyeToGround = () => {
    const node = atlas.nodes.find((n) => n.id === colonyId);
    if (node) setSelId(node.id);
    const stage = satelliteStage(state, colonyId);
    setSatNote(stage === 0
      ? "The colony's eye is called down — and it is dormant. The footprint is dark: nothing watches our own ground."
      : `The colony's eye is over home ground — ${STAGE_WORD[stage].toLowerCase()}, revealing ${satelliteIntelForStage(stage)}.`);
  };

  const vesperAwake = atlas.nodes.filter((n) => covered.has(n.id) && satelliteStage(state, n.id) > 0).length;
  const vesperTotal = covered.size;
  const colonyStage = satelliteStage(state, colonyId);
  const vesperLine = alarm
    ? `The net has fired — a signature over ${alarm.nodeName}. What I may say of it is set by that eye's stage, no more.`
    : colonyStage === 0
      ? `Our own ground is dark — the eye over ${atlas.nodes.find((n) => n.id === colonyId)?.name ?? "the colony"} sleeps, and arrivals there are invisible. Raise it.`
      : `${vesperAwake} of ${vesperTotal} eyes are awake. Our own ground is watched at ${STAGE_WORD[colonyStage].toLowerCase()} — the dark ground elsewhere is information too.`;

  const selectSite = (id: string) => { setSelId(id); setOfficerLine(null); setSatNote(null); };

  // ————— ONE STAND, painted wherever it plants —————
  const renderStand = (s: OperationStand, onSelect?: () => void) => {
    const testId = s.kind === "expedition" ? `ops-expedition-${s.id.slice(4)}` : `ops-stand-${s.id}`;
    return (
      <div
        key={s.id}
        data-testid={testId}
        className="relative z-[5] mx-auto mt-0.5 block w-[135%] rounded bg-black/55 px-1 py-0.5"
        style={{ transform: "translateX(-13%)" }}
      >
        <button
          type="button"
          aria-label={`${s.label}${s.detail ? ` — ${s.detail}` : ""}${s.msLeft !== undefined && s.clockWord ? ` — ${s.clockWord} ${fmtLeft(s.msLeft)}` : ""}`}
          onClick={onSelect}
          className="block w-full touch-manipulation"
        >
          {s.figures.length > 0 && (
            <span className="flex items-end justify-center gap-0.5" aria-hidden="true">
              {s.figures.map((k, i) => (
                <TroopFigure key={i} kind={k} raceId={raceId} className="h-7 w-auto" style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.85))" }} />
              ))}
            </span>
          )}
          <span className={`block truncate text-center text-[9px] font-semibold leading-tight md:text-[10px] ${s.hot ? "text-red-100" : "text-sky-100"}`}>
            {s.glyph} {s.label}{s.detail ? ` · ${s.detail}` : ""}
          </span>
          {s.progress01 !== undefined && (
            <span className="mt-0.5 block h-1 overflow-hidden rounded bg-white/20">
              <span className="block h-full bg-sky-300" style={{ width: `${Math.round(s.progress01 * 100)}%` }} />
            </span>
          )}
          {s.msLeft !== undefined && s.clockWord && (
            <span className="block text-center text-[8px] leading-tight text-sky-200/80">
              {s.clockWord} {fmtLeft(s.msLeft)}
            </span>
          )}
        </button>
        {/* the stand's own doors — the Board rows' doors, landed here */}
        {s.kind === "incoming" && s.respond && s.raidId && (
          <button
            type="button"
            data-testid={`ops-respond-${s.raidId}`}
            onClick={() => onRespondToRaid({ raidId: s.raidId!, nodeName: s.respond!.nodeName, landsAt: s.respond!.landsAt })}
            className="mx-auto mt-0.5 block touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
            style={doorStone(true)}
          >
            RESPOND
          </button>
        )}
        {s.kind === "fight" && s.raidId && (
          <>
            <button
              type="button"
              data-testid={`ops-goto-party-${s.raidId}`}
              onClick={() => requestCrossingReturn({ kind: "raid", raidId: s.raidId })}
              className="mx-auto mt-0.5 block touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
              style={stoneStyle(true)}
            >
              GO TO THE PARTY
            </button>
            <GoThereDoor state={state} dest={{ raidId: s.raidId }} idPrefix={`opsroom-fight-${s.raidId}`} onGoThere={onGoThere} />
          </>
        )}
        {/* THE CROSSING'S DOORS — the transit line's own route
            (TransitLine.tsx): a crossing's tap takes the player to
            the sheet/panel that owns it. The Board's CrossingStack
            carried these doors; the stands dropped them in the
            reshape, leaving the edge stands inert — restored here
            (nav-chain audit, Nov 30 2026). */}
        {s.kind === "crossing" && s.raidId && (
          <button
            type="button"
            data-testid={`ops-goto-party-${s.raidId}`}
            onClick={() => requestCrossingReturn({ kind: "raid", raidId: s.raidId })}
            className="mx-auto mt-0.5 block touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
            style={stoneStyle(true)}
          >
            GO TO THE PARTY
          </button>
        )}
        {s.kind === "crossing" && s.crossingKind === "solo" && s.toWorldId && (
          <button
            type="button"
            data-testid={`ops-crossing-sheet-${s.id}`}
            onClick={() => requestCrossingReturn({ kind: "solo", worldId: s.toWorldId })}
            className="mx-auto mt-0.5 block touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
            style={stoneStyle()}
          >
            DESTINATION SHEET
          </button>
        )}
        {s.kind === "crossing" && s.crossingKind === "rally" && (
          <button
            type="button"
            data-testid={`ops-crossing-muster-${s.id}`}
            onClick={() => requestRallyBoard()}
            className="mx-auto mt-0.5 block touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
            style={stoneStyle()}
          >
            TO THE MUSTER ⚑
          </button>
        )}
      </div>
    );
  };

  // Edge stands paint narrower — they stand in a row, not on a site.
  const renderEdgeStand = (s: OperationStand) => {
    const inner = renderStand(s);
    return (
      <div key={s.id} className="w-44 flex-none" style={{ transform: "none" }}>
        {inner}
      </div>
    );
  };

  return (
    <OperationsRoomShell
      room="operations"
      raceId={raceId}
      title="Operations"
      sub="The globe peeled open — your colony's operations, live"
      onLeave={onLeave}
    >
      {/* ================= THE RIP — the whole face ================= */}
      <div className="absolute inset-0" data-testid="ops-rip">
        {/* the dark ground inside the tear — graded in THIS planet's
            colors (Amendment #1): a color wash in the planet's
            mid-tone, its depth at the tear's edges, its rim light
            leaking from the wound */}
        <div
          className="absolute overflow-hidden"
          style={{
            left: "3%", right: "3%", top: "4%", bottom: "12%",
            borderRadius: "46% 54% 52% 48% / 58% 44% 56% 42%",
            clipPath: "polygon(4% 18%, 16% 4%, 38% 1%, 62% 3%, 84% 6%, 97% 20%, 99% 46%, 96% 74%, 84% 93%, 58% 99%, 34% 97%, 12% 92%, 2% 70%, 1% 42%)",
            boxShadow: `inset 0 0 60px rgba(0,0,0,.8), inset 0 0 110px ${colors.tearGlow}`,
          }}
        >
          <img src={ROOM_SHARED_ART.colonyGroundDark} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: colors.groundWash, mixBlendMode: "color" }} />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent 52%, ${colors.depthWash})`, mixBlendMode: "multiply" }} />
          {/* satellite coverage wash sweeping the tear, in the rim light */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 ops-sweep"
            style={{ background: `linear-gradient(90deg, transparent, ${colors.sweepWash}, transparent)` }}
          />
        </div>
        {/* peeled slabs at the rip's corners — the planet's own skin,
            torn back, graded in its mid-tone like the ground */}
        {[
          { left: "-2%", top: "0%", width: "22%", height: "20%", clip: "polygon(0 0, 100% 8%, 78% 88%, 12% 100%, 0 60%)", rot: "-7deg" },
          { right: "-2%", top: "1%", width: "22%", height: "19%", clip: "polygon(6% 4%, 100% 0, 100% 62%, 84% 100%, 18% 84%)", rot: "6deg" },
          { left: "-1%", bottom: "9%", width: "20%", height: "18%", clip: "polygon(0 22%, 82% 4%, 100% 78%, 30% 100%, 0 92%)", rot: "5deg" },
          { right: "-1%", bottom: "10%", width: "20%", height: "17%", clip: "polygon(16% 6%, 100% 26%, 100% 94%, 22% 100%, 2% 72%)", rot: "-6deg" },
        ].map((s, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="pointer-events-none absolute overflow-hidden"
            style={{ left: s.left, right: s.right, top: s.top, bottom: s.bottom, width: s.width, height: s.height, clipPath: s.clip, transform: `rotate(${s.rot})` }}
          >
            <img src={ROOM_SHARED_ART.planetOrbit} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-cover opacity-90" />
            <div className="absolute inset-0" style={{ background: colors.rgba(pal.mid, 0.38), mixBlendMode: "color" }} />
          </div>
        ))}

        {/* THE TRACES — the roads drawn in the rip, lit by the
            planet's core color; traces touching live ground burn
            brighter, the quiet web recedes (colony-first). */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {atlas.edges.map((e, i) => {
            const a = posOf.get(e.from), b = posOf.get(e.to);
            if (!a || !b) return null;
            const live = liveNodeIds.has(e.from) || liveNodeIds.has(e.to);
            const stroke = live ? colors.traceStroke : "rgba(216,201,168,.13)";
            if (e.kind === "severed") {
              const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
              const dx = (b.x - a.x) * 0.08, dy = (b.y - a.y) * 0.08;
              return (
                <g key={i} stroke={stroke} strokeWidth={live ? 0.5 : 0.3}>
                  <line x1={a.x} y1={a.y} x2={mx - dx} y2={my - dy} />
                  <line x1={mx + dx} y1={my + dy} x2={b.x} y2={b.y} />
                </g>
              );
            }
            return (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={stroke} strokeWidth={live ? 0.5 : 0.3}
                strokeDasharray={e.kind === "ruinPass" ? "1.6 1.1" : undefined} />
            );
          })}
        </svg>

        {/* THE SKY — one eye per covered node on its track over the
            tear. Dragging nudges the track (the read), never coverage. */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <ellipse key={k} cx={50} cy={9} rx={46 - k * 4} ry={7.5 - k * 1.4} fill="none"
              stroke="rgba(125,211,252,.16)" strokeWidth={0.25} />
          ))}
        </svg>
        {atlas.nodes.filter((n) => covered.has(n.id)).map((n, i) => {
          const stage = satelliteStage(state, n.id);
          const a = phaseOf(n.id) + (nudges[n.id] ?? 0) + now / 240_000 + i * 0.35;
          const x = 50 + 44 * Math.cos(a), y = 9 + 6.5 * Math.sin(a);
          return (
            <button key={`eye-${n.id}`} type="button" data-testid={`ops-eye-${n.id}`}
              aria-label={`The eye over ${n.name} — ${STAGE_WORD[stage]}. Drag to nudge its track.`}
              className="absolute z-[6] w-9 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none active:cursor-grabbing md:w-11"
              style={{ left: `${x}%`, top: `${y}%`, opacity: stage > 0 ? 1 : 0.45 }}
              onPointerDown={(e: RPointerEvent) => { dragRef.current = { id: n.id, startX: e.clientX, base: nudges[n.id] ?? 0 }; selectSite(n.id); }}
              onPointerMove={(e: RPointerEvent) => {
                if (!dragRef.current || dragRef.current.id !== n.id) return;
                const w = window.innerWidth || 1;
                setNudges((prev) => ({ ...prev, [n.id]: dragRef.current!.base + ((e.clientX - dragRef.current!.startX) / w) * Math.PI }));
              }}
              onPointerUp={() => { dragRef.current = null; }}
              onClick={() => selectSite(n.id)}
            >
              <img src={SAT_ART} alt="" draggable={false} className="w-full" style={{ filter: "drop-shadow(0 0 6px rgba(125,211,252,.6))" }} />
            </button>
          );
        })}

        {/* THE ALARM — exactly as the satellite net fired it */}
        {alarm && (
          <div data-testid="ops-alarm" className="absolute left-1/2 top-[13%] z-[6] w-[86%] max-w-md -translate-x-1/2 text-center text-[12.5px] font-semibold leading-snug text-red-200 [text-shadow:0_1px_3px_rgba(0,0,0,.95)]">
            ⚠ THE NET HAS FIRED — {alarm.nodeName}: {alarm.intel === "presence" ? "an unidentified signature" : alarm.intel === "identity" ? "a named arrival" : "a fully read arrival"} is inbound.
          </div>
        )}

        {/* YOU — the commander's own line, at the tear's edge, with
            the HOME stone the Board carried */}
        <div className="absolute left-[3%] top-[1.5%] z-[7] flex max-w-[70%] flex-wrap items-center gap-2">
          <span className={`text-[11px] font-bold leading-snug ${CARVE}`}>{youLine}</span>
          <button
            type="button"
            data-testid="ops-home"
            onClick={() => onNavigate("colony")}
            className="touch-manipulation px-3 py-1 text-[10px] font-bold tracking-widest"
            style={stoneStyle()}
          >
            ⌂ HOME
          </button>
        </div>

        {/* THE QUIET — when nothing is running, the tear says so in
            the scene, honestly. No fake activity, ever. */}
        {stands.length === 0 && !alarm && (
          <div data-testid="ops-quiet" className="pointer-events-none absolute left-1/2 top-[46%] z-[4] w-[80%] max-w-md -translate-x-1/2 text-center">
            <p className={`text-sm font-bold leading-snug ${CARVE}`}>The tear is quiet, commander.</p>
            <p className={`mt-0.5 text-[11px] leading-snug ${CARVE_DIM}`}>Nothing moving, nothing burning — every operation in your colony stands here, at its site, the moment it is happening.</p>
          </div>
        )}

        {/* THE SITES — standing in the tear; the operations at them
            stand in their own skins below the site figure */}
        {placed.map(({ node, x, y }) => {
          const isSel = node.id === selId;
          const isCovered = covered.has(node.id);
          const stage = satelliteStage(state, node.id);
          const nodeStands = node.zoneId ? standsAtZone.get(node.zoneId) ?? [] : [];
          const isColony = node.id === colonyId;
          const here = isColony ? [...nodeStands, ...colonyStands] : nodeStands;
          const battleStand = nodeStands.find((s) => s.kind === "battle");
          const threatened = isColony && colonyStands.some((s) => s.kind === "incoming");
          const occupied = here.length > 0;
          const live = liveNodeIds.has(node.id);
          const cuts = TROOP_BY_KIND[node.kind] ?? TROOP_BY_KIND.near;
          const cut = cuts[hashStr(node.id) % cuts.length];
          const padZone = node.zoneId
            ? (state.siteEcology ? currentZoneForSlot(state.siteEcology, node.zoneId) ?? null : ZONES.find((z) => z.id === node.zoneId) ?? null)
            : null;
          const isFocus = !!focusZoneId && isSel;
          return (
            <div
              key={node.id}
              className="absolute"
              style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-88%)", width: "11%", zIndex: isSel ? 6 : 3 }}
            >
              {/* the footprint: covered glow or honest dark */}
              {isCovered && (
                <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[62%] h-16 w-24 -translate-x-1/2 rounded-full"
                  style={{ background: stage > 0 ? "radial-gradient(ellipse at center, rgba(56,214,255,.28), transparent 70%)" : "radial-gradient(ellipse at center, rgba(0,0,0,.6), transparent 70%)" }} />
              )}
              {isFocus && (
                <div aria-hidden="true" className="ops-focus-ring pointer-events-none absolute left-1/2 top-[55%] h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ border: "2px solid rgba(56,214,255,.8)" }} />
              )}
              <button
                type="button"
                aria-label={`Site ${node.name}${battleStand ? " — battle standing" : ""}${isCovered ? ` — eye ${STAGE_WORD[stage].toLowerCase()}` : " — dark"}`}
                title={node.name}
                data-testid={`ops-site-${node.id}`}
                onClick={() => selectSite(node.id)}
                className="relative block w-full touch-manipulation focus-visible:outline-none"
              >
                {node.kind === "cradle" ? (
                  <img src={ROOM_SHARED_ART.doomBuggy} alt="" draggable={false} className="mx-auto w-full" style={{ opacity: isCovered ? 1 : 0.6, filter: threatened ? "drop-shadow(0 0 12px rgba(239,68,68,.95))" : isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : battleStand ? "drop-shadow(0 0 10px rgba(239,68,68,.8))" : undefined }} />
                ) : occupied ? (
                  /* occupied ground: the operation's own skins stand
                     here (in its stands below) — the hash-chosen
                     generic cut steps back from worked ground */
                  <span aria-hidden="true" className="mx-auto block h-[4.5vh]" />
                ) : (
                  <TroopFigure kind={cut} raceId={raceId} className="mx-auto max-h-24 w-auto" style={{ height: "9vh", opacity: live ? (isCovered ? 1 : 0.55) : 0.34, filter: isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : "drop-shadow(0 2px 4px rgba(0,0,0,.8))" }} />
                )}
                <span
                  aria-hidden="true"
                  className="mx-auto mt-0.5 block h-2.5 w-2.5 rounded-full"
                  style={{
                    background: battleStand || threatened ? "#ef4444" : isSel ? "#ff963c" : isCovered && stage > 0 ? "#38d6ff" : "#5a5142",
                    boxShadow: battleStand || threatened ? "0 0 10px rgba(239,68,68,.9)" : isCovered && stage > 0 ? "0 0 8px rgba(56,214,255,.7)" : undefined,
                  }}
                />
                <span className={`block truncate text-center text-[10px] font-semibold leading-tight md:text-xs ${live || isSel ? CARVE : CARVE_DIM}`}>{node.name}</span>
                {node.importance && (
                  <span aria-hidden="true" className="block text-center text-[9px] leading-tight" style={{ color: node.importance.tier === 3 ? "#fbbf24" : node.importance.tier === 2 ? "#e7e5e4" : "#9a8d72", opacity: live ? 1 : 0.5 }}>
                    {"●".repeat(node.importance.tier)}
                  </span>
                )}
                {node.heart && <span aria-hidden="true" className="block text-center text-[10px] leading-tight">🔥</span>}
                {node.kind === "cradle" && <span aria-hidden="true" className="block text-center text-[10px] leading-tight">🔰</span>}
              </button>
              {/* THE GROUND DOOR — an arch standing at the site itself,
                  left of the figure (JOIN keeps the right). Rendered
                  after the figure so no layer can swallow it. */}
              {padZone && (
                <button
                  type="button"
                  aria-label={`Ground door — walk ${node.name} on foot`}
                  title={`Walk ${node.name} — step onto its ground`}
                  data-testid={`ops-ground-door-${node.id}`}
                  data-tut-lit={doorLit ? "yes" : undefined}
                  onClick={() => onEnterSiteGround(padZone)}
                  className="absolute -left-4 top-0 z-20 flex h-11 w-9 touch-manipulation flex-col items-center justify-center"
                  style={{
                    borderRadius: "50% 50% 14% 14% / 58% 58% 10% 10%",
                    background: "radial-gradient(ellipse at 50% 32%, rgba(255,190,90,.5), rgba(30,17,4,.96) 74%)",
                    boxShadow: doorLit ? "0 0 16px rgba(251,191,36,.9), inset 0 0 8px rgba(255,190,90,.5)" : "0 0 10px rgba(255,170,60,.45), inset 0 0 8px rgba(0,0,0,.7)",
                    color: "#ffe3b8",
                  }}
                >
                  <span aria-hidden="true" className="text-sm leading-none">↓</span>
                  <span aria-hidden="true" className="text-[7px] font-bold tracking-widest">GROUND</span>
                </button>
              )}
              {node.kind === "cradle" && homeGround && (
                <button
                  type="button"
                  aria-label="Ground door — walk your own ground on foot"
                  title="Walk your own ground — step onto the colony's earth"
                  data-testid={`ops-ground-door-${node.id}`}
                  data-tut-lit={doorLit ? "yes" : undefined}
                  onClick={() => onEnterHomeGround()}
                  className="absolute -left-4 top-0 z-20 flex h-11 w-9 touch-manipulation flex-col items-center justify-center"
                  style={{
                    borderRadius: "50% 50% 14% 14% / 58% 58% 10% 10%",
                    background: "radial-gradient(ellipse at 50% 32%, rgba(255,190,90,.5), rgba(30,17,4,.96) 74%)",
                    boxShadow: doorLit ? "0 0 16px rgba(251,191,36,.9), inset 0 0 8px rgba(255,190,90,.5)" : "0 0 10px rgba(255,170,60,.45), inset 0 0 8px rgba(0,0,0,.7)",
                    color: "#ffe3b8",
                  }}
                >
                  <span aria-hidden="true" className="text-sm leading-none">↓</span>
                  <span aria-hidden="true" className="text-[7px] font-bold tracking-widest">GROUND</span>
                </button>
              )}
              {/* JOIN — the battle stand's door, standing IN the tear
                  at the fighting site, rendered above the figure on
                  purpose (the Lab once lost this door to render order). */}
              {battleStand?.battleId && (
                <button
                  type="button"
                  aria-label={`Join the battle at ${node.name}`}
                  title="Join — cross into the fight"
                  data-testid={`ops-join-${node.id}`}
                  onClick={() => onEnterBattle(battleStand.battleId!)}
                  className="absolute -right-3 top-0 z-20 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-base"
                  style={{ background: "radial-gradient(circle at 35% 30%, #7a2410, #3d0f04)", boxShadow: "0 0 14px rgba(239,68,68,.75), inset 0 0 8px rgba(255,150,60,.5)", color: "#ffd9a8" }}
                >
                  ⚔
                </button>
              )}
              {/* THE OPERATIONS AT THIS SITE — each stands on its own,
                  in its own skins, watched live */}
              {here.map((s) => renderStand(s, () => selectSite(node.id)))}
            </div>
          );
        })}

        {/* the officer at the tear's edge — tap him and he SPEAKS
            the operations word (voice engine) while the line carves
            beside him. A full big-finger target, above every layer. */}
        <button
          type="button"
          aria-label="The officer — hear the operations word"
          title="The officer — hear the operations word"
          data-testid="ops-officer"
          onClick={officerSpeak}
          className="absolute bottom-[15%] left-[1%] z-[10] flex min-h-[56px] min-w-[56px] touch-manipulation items-end justify-center focus-visible:outline-none"
        >
          <img src={ROOM_SHARED_ART.officer} alt="" draggable={false} className="w-10 md:w-12" style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.85))" }} />
          <span aria-hidden="true" className="absolute -right-1 top-0 text-[13px]" style={{ filter: "drop-shadow(0 0 4px rgba(0,0,0,.9))" }}>🔊</span>
        </button>
        {officerLine && (
          <p className={`absolute bottom-[15%] left-[8%] z-[9] max-w-[52%] text-[11px] leading-snug md:left-[6%] ${CARVE}`}>{officerLine}</p>
        )}

        {/* THE FAR EDGE — crossings in flight and fights abroad
            stand here: their ground is not in this tear */}
        {edgeStands.length > 0 && (
          <div data-testid="ops-edge" className="absolute inset-x-0 bottom-0 z-[7] flex items-end justify-center gap-2 overflow-x-auto px-3 pb-1.5">
            {edgeStands.map((s) => renderEdgeStand(s))}
          </div>
        )}

        {/* ============ THE SELECTED SITE'S PANEL — the sky over
            this ground (the Satellite fold, kept), the rally door,
            and nothing else: the Circuit sheet lives on the
            Circuit page again ============ */}
        {sel && (
          <div
            className="absolute inset-x-3 bottom-[11%] z-[9] md:left-1/2 md:right-auto md:w-[30rem] md:-translate-x-1/2"
            style={{ background: "linear-gradient(180deg, rgba(16,12,8,.9), rgba(10,8,5,.95))", borderRadius: "46% 54% 52% 48% / 18% 22% 18% 18%", boxShadow: "inset 0 0 26px rgba(0,0,0,.85), 0 0 22px rgba(0,0,0,.6)" }}
            data-testid="ops-site-panel"
          >
            <div className="max-h-[38vh] overflow-y-auto px-5 py-3 md:px-7">
              <p className={`text-center text-sm font-bold leading-snug ${CARVE}`}>
                {sel.name}
                <span className={`ml-2 text-xs font-normal ${CARVE_DIM}`}>
                  {sel.kind === "heart" ? "🔥 CHORUS-HELD HEART" : sel.kind === "cradle" ? "THE CRADLE · HOME EDGE" : sel.kind === "rim" && sel.importance ? `BURNING RIM · TIER ${sel.importance.tier}` : sel.kind === "near" ? "HOME-PROTECTED" : sel.kind}
                </span>
              </p>

              {/* RALLY — the flag is planted on the site itself */}
              {sel.zoneId && sel.kind !== "cradle" && (
                selRallyStand ? (
                  <>
                    <p className={`mt-1 text-center text-xs leading-snug ${CARVE}`}>
                      ⚑ {selRallyStand.label} — the flag stands{selRallyStand.msLeft !== undefined ? ` · launches in ${fmtLeft(selRallyStand.msLeft)}` : ""} · {selRallyStand.detail ?? ""}
                    </p>
                    {/* THE MUSTER DOOR — the standing rally's own
                        surface is the muster board (pledges are made
                        and withdrawn there); the panel reported the
                        rally but doored nowhere. The rally-board
                        door is the standing pattern (the JOIN card's
                        third door) — nav-chain audit, Nov 30 2026. */}
                    <div className="mt-1 text-center">
                      <button
                        type="button"
                        data-testid="ops-rally-muster"
                        onClick={() => requestRallyBoard()}
                        className="touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                        style={stoneStyle()}
                      >
                        ⚑ TO THE MUSTER
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-center">
                    <button
                      type="button"
                      data-testid="ops-rally-flag"
                      onClick={() => onRallySite({ name: sel.name, zoneId: sel.zoneId!, heart: sel.kind === "heart" })}
                      className="touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,190,80,.45), rgba(40,26,4,.95) 75%)", color: "#ffe9c0", boxShadow: "0 0 12px rgba(255,190,80,.35)" }}
                    >
                      ⚑ PLANT THE FLAG — RALLY HERE
                    </button>
                  </div>
                )
              )}

              {/* ============ THE SKY OVER THIS GROUND — the Satellite
                  operation, folded in and kept: stage, reveal, the
                  next climb, the verb itself, Vesper's word. ============ */}
              <div className="mt-2" data-testid="ops-satellite-block">
                <p className={`text-xs font-bold tracking-widest ${CARVE}`}>🛰 THE SKY OVER THIS GROUND</p>
                {!selCovered ? (
                  <p className={`text-xs leading-snug ${CARVE_DIM}`}>Sanctioned land — no satellite watch. The sky does not need to look here.</p>
                ) : (
                  <>
                    <p className={`text-xs leading-snug ${CARVE}`}>
                      {sel.name} — {STAGE_WORD[selEyeStage]} · reveals {satelliteIntelForStage(selEyeStage)}
                      {sel.id === colonyId ? " · the colony stands under this eye" : ""}
                      {selEyeStage === 0 ? " · dark ground: arrivals here are invisible — no alarm, no ping" : ""}
                    </p>
                    {selEyeStage < 3 ? (() => {
                      const tech = satelliteTechFor(sel.id, (selEyeStage + 1) as 1 | 2 | 3);
                      const job = state.researchJobs?.find((j) => j.techId === tech.id && j.status === "researching");
                      const jobLeader = job ? state.leaders.find((l) => l.id === job.leaderId) ?? null : null;
                      return (
                        <>
                          <p className={`text-xs leading-snug ${CARVE_DIM}`}>
                            The next climb: stage {selEyeStage + 1} — {tech.codicesCost} 📜 · research time alone — no token can hasten the sky.
                          </p>
                          {job ? (
                            <p className={`text-xs leading-snug ${CARVE}`}>
                              🛰 The climb is on the bench{jobLeader ? ` — ${leaderName(t, jobLeader)} leads it` : ""} · {fmtLeft(job.startedAt + job.durationMs - now)} left.
                            </p>
                          ) : (state.codices ?? 0) < tech.codicesCost ? (
                            <p className={`text-xs leading-snug ${CARVE_DIM}`}>Out of Codices — you need {tech.codicesCost} 📜 but have {state.codices ?? 0}.</p>
                          ) : (state.leaders ?? []).filter((l) => l.status === "active" && !l.assignment).length === 0 ? (
                            <p className={`text-xs leading-snug ${CARVE_DIM}`}>No free leader stands to take the climb.</p>
                          ) : null}
                          <div className="mt-1 flex flex-wrap gap-2">
                            <button
                              type="button"
                              data-testid="ops-raise-eye"
                              onClick={() => raiseEye(sel)}
                              className={STONE}
                              style={stoneStyle()}
                            >
                              RAISE THE EYE — STAGE {selEyeStage + 1} · {tech.codicesCost} 📜
                            </button>
                            <button
                              type="button"
                              data-testid="ops-call-eye"
                              onClick={callEyeToGround}
                              className={STONE}
                              style={stoneStyle()}
                            >
                              CALL EYE TO GROUND ⌂
                            </button>
                          </div>
                        </>
                      );
                    })() : (
                      <p className={`text-xs leading-snug ${CARVE_DIM}`}>The eye stands at full picture — there is no higher climb.</p>
                    )}
                  </>
                )}
                {/* Vesper — her line, and her speaker stone */}
                <div className="mt-1.5 flex items-start gap-2">
                  <img src={ROOM_SHARED_ART.vesper} alt="Vesper" className="w-10 flex-none object-contain" draggable={false} />
                  <div>
                    <p data-testid="ops-vesper-line" className={`text-xs italic leading-snug ${CARVE}`}>“{vesperLine}”</p>
                    <button
                      type="button"
                      data-testid="ops-vesper-speaker"
                      onClick={() => voiceEngine.cue({ id: `ops-vesper-${vesperLine.length}-${vesperAwake}`, line: vesperLine, speaker: { id: "vesper" } })}
                      className="mt-0.5 touch-manipulation px-3 py-1 text-[11px] font-semibold"
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "rgba(0,0,0,.5)", color: "#bae6fd", boxShadow: "inset 0 0 8px rgba(56,189,248,.35)" }}
                    >
                      🔊 Hear her
                    </button>
                  </div>
                </div>
                <p className={`mt-1 text-[11px] leading-relaxed ${CARVE_DIM}`}>
                  {vesperAwake} of {vesperTotal} eyes awake · season {state.seasonId ?? "—"} · Coverage is the eye's STAGE, not its place in the sky — dragging an eye moves the read, never the coverage.
                </p>
                {satNote && <p data-testid="ops-sat-note" className="text-[11px] leading-snug text-amber-100/90">{satNote}</p>}
              </div>

              <button
                type="button"
                onClick={() => setSelId(null)}
                className={`mx-auto mt-2 block touch-manipulation text-[10px] tracking-widest ${CARVE_DIM}`}
              >
                CLOSE
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes opsSweep { 0% { left: -33%; } 100% { left: 100%; } }
        .ops-sweep { animation: opsSweep 9s linear infinite; }
        @keyframes opsFocusPulse { 0% { opacity: .9; transform: translate(-50%,-50%) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) scale(1.5); } }
        .ops-focus-ring { animation: opsFocusPulse 1.1s ease-out 3; }
      `}</style>
    </OperationsRoomShell>
  );
}
