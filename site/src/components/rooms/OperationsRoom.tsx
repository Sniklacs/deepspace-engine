// OPERATIONS — operation 11 of 11 (the Circuit + Satellite fold,
// Nov 23 2026). Hans's ruling, verbatim: "I don't need so many rooms —
// I just need the Operations room." The Circuit and the Satellite Room
// folded INTO this room in one pass; their standalone destinations are
// retired and every inbound route repoints here (see the checkpoint's
// route list). The planet peeled open, the dark ground inside the rip,
// and the REAL Circuit standing at its sites in the tear — now with
// the ground doors standing at the sites themselves, the traces drawn
// in the rip, the whole sky overhead, and every fact the Circuit
// surfaces carried, carved on the basalt. NO SQUARES: sites are their
// skins standing in the rip; doors are arches worked into the skin.
//
//   THE GROUND DOORS — a stone arch stands at EVERY site whose ground
//     can be walked (near / rim / heart), and at the Cradle for the
//     colony's own home ground. Tapping one fires the SAME return
//     crossing the rest of the game rides (presence-return → the
//     CircuitPage ground host renders SiteGroundPage): one ground
//     truth, no forked state. The GROUND SITE gate's face carries the
//     same door for the selected site.
//   THE SKY — the Satellite operation, folded in whole: one eye per
//     covered node riding its track over the tear (the game's real
//     satellite art), footprints on the sites themselves (stage ≥ 1
//     glows covered, stage 0 is DARK — dark ground is information).
//     Dragging an eye nudges its track — it moves the READ, never the
//     coverage; coverage is the eye's STAGE (satellites.ts keeps no
//     orbital pass positions — that gap stands named, not faked).
//     CALL EYE TO GROUND centres the colony's own eye; RAISE THE EYE
//     in the readout fires the real research verb (beginResearchFn),
//     with the Satellite Room's own guards (job in flight / codices /
//     free leader). Vesper's line + speaker stone stand in the readout.
//     THE ALARM — a live raidAlarm reads over the tear exactly as
//     checkRaidAlarm built it (stage-gated intel).
//   THE OFFICER — Azazel-3 at the rip's edge. His tap SPEAKS the
//     board's word through the game's voice engine (voiceEngine.cue,
//     speaker "azazel-3") AND carves the line — voice + text together,
//     the spoken line is the caption. He rides the game's current
//     speech path until Hans's real-voice casting pick lands. His hit
//     area is a full big-finger target (≥52px), above every layer.
//   LAUNCH GATES at the rip's edge — GROUND SITE / EXPLORATION / RAID:
//       · EXPLORATION carries the launch pad's full read in the face:
//         eligibility + the pad's own refusal wording (padReasonLine),
//         Risk, THE BILL as NEED/HAVE carved lines, SiteYieldLine,
//         remedies (store for supplies, bench for bench-made), and the
//         deep-zone RiskModal detour — firing launchFn, the same verb.
//       · GROUND SITE walks the commander ON GROUND (the door verb).
//       · RAID as before: FORM A PARTY (createRaidFn), launch from the
//         stone (launchRaidFn), targeting on the World raid desk.
//   RALLY / JOIN — exactly as Hans graded them (flag on the site;
//     JOIN door IN THE TEAR at the fighting site, rendered last).
//   THE BOARD — opsBoard(state, now) + the Operations Board's own
//     furniture: HOME stone, CrossingStack manifests, GO TO THE PARTY
//     + GoThereDoor on fights, battle clocks (elapsed / left), the
//     klaxon's RESPOND. THE WORLD'S NOTICE — the Circuit's World
//     segment (contribution rank, top-10, the Hall of Records with
//     search + poke + full records) carved full-width on the basalt.
//   THE LEGEND — the Circuit's legend, carved small under the board:
//     tier bands, ground kinds, traces, war states, satellite rules,
//     the earn-only line.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState, Zone } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { generateAtlas, type AtlasNode } from "../../game/map";
import { expeditionStands, standsByZone } from "../../game/ops-expedition-stands";
import { islandPos } from "../../game/circuit-island-map";
import { getZone, zoneFlavor, ZONES } from "../../game/zones";
import { warplateOffering } from "../../game/forge";
import {
  colonyNodeId, coveredNodeIds, coveredNodeName, satelliteIntelForStage,
  satelliteStage, satelliteTechFor, type SatelliteStage,
} from "../../game/satellites";
import { opsBoard } from "../../game/ops-board";
import { activeBattles } from "../../game/battles-window";
import { fmtClock } from "../../game/battle-decisions";
import { openRallies, type Rally } from "../../game/war/rallies";
import { allianceOf } from "../../game/war/alliances";
import { useT } from "../i18n/I18n";
import { presenceStandLine } from "../../game/presence";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { ROOM_SHARED_ART, type RoomTroopKind } from "../../game/rooms-art";
import TroopFigure from "../TroopFigure";
import { currentZoneForSlot, slotIdOf, snapshotGhosts } from "../../game/living-sites";
import { sectionRuinFor } from "../../game/site-sections";
import { siteFormForZone, siteFormGlyph } from "../../game/ground/site-terrain";
import { engineHelpers } from "../../game/client-utils";
import { homeGroundOf } from "../../game/home-ground";
import { useTutFocus } from "../../game/tutorial/ui-store";
import { voiceEngine } from "../../game/voice/voice-engine";
import { leaderName } from "../../game/research";
import { requestCrossingReturn } from "../../game/crossing-return";
import { getContributionFn, getRecordDirectoryFn, pokePlayerFn, type ContributionRow, type ContributionView } from "../../game/api";
import type { RecordDirectoryRow } from "../../game/player-record";
import { CrossingStack } from "../TransitLine";
import GoThereDoor, { type GoThereDest } from "../GoThereDoor";
import SectionSheet from "../SectionSheet";
import SiteYieldLine from "../SiteYieldLine";
import SiteStabilityRead from "../SiteStabilityRead";
import RiskModal from "../RiskModal";
import { useCommitFlow, CommitShortageModal, type CommitFlowHandlers } from "../commit-supplies";
import type { CraftKind } from "../../game/engine";
import { PlayerRecordSheet } from "../PlayerRecordSheet";
import { padReasonLine, PAD_BENCH_REASONS } from "../SiteLaunchPad";

type LaunchMode = "ground" | "explore" | "raid";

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

function tierWord(t: ReturnType<typeof useT>, tier: number): string {
  return tier === 1
    ? t("circuit.tierWord1", "foothold")
    : tier === 2
      ? t("circuit.tierWord2", "strong ground")
      : t("circuit.tierWord3", "crown jewel");
}

function raceEmoji(id: string | null): string {
  return id === "grays" ? "👽" : id === "nephilim" ? "🗿" : id === "draconians" ? "🐉" : id === "anunnaki" ? "🏛️" : id === "ashtar" ? "⭐" : "📖";
}

/** "2h 14m" / "44m" / "38s" / "now" — the board's clocks, carved plain. */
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

export default function OperationsRoom({
  state,
  now,
  raceId,
  token,
  onLeave,
  onNavigate,
  onEnterBattle,
  onLaunchExpedition,
  onCraft,
  onFormRaid,
  onLaunchRaid,
  onRallySite,
  onRespondToRaid,
  onEnterSiteGround,
  onEnterHomeGround,
  onBeginResearch,
  onOpenStore,
  onPrepareSite,
  onGoThere,
  focusZoneId,
  onFocusConsumed,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  /** the session token — the World's Notice reads the same server fns
   *  the Circuit's World segment read (contribution + Hall directory) */
  token: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  /** the battle-join crossing that exists (battle-entry.ts) */
  onEnterBattle: (battleId: string) => void;
  /** launchFn — the Circuit launch pad's own verb */
  onLaunchExpedition: (zoneId: string, scientists: number) => void;
  /** The launch face's shortage pop-up BUILD step — the host's craft
   *  verb (craftFn through act()). Unwired = the pop-up offers the
   *  bench door instead of building in place. */
  onCraft?: (kind: CraftKind, count: number) => Promise<unknown> | unknown;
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
  /** the supplies remedy — the host's store (the ledger) */
  onOpenStore: () => void;
  /** the bench remedy — the host's Prepare walk to the Workshop bench */
  onPrepareSite: (zone: Zone, scientists: number) => void;
  /** GO THERE — the solo-flight verb (soloFlightFn), as the World hosts it */
  onGoThere: (dest: GoThereDest) => void;
  /** a repointed signpost's carried site (zone id) — select it on arrival */
  focusZoneId?: string | null;
  onFocusConsumed?: () => void;
}) {
  const [selId, setSelId] = useState<string | null>(null);
  const [launchMode, setLaunchMode] = useState<LaunchMode | null>(null);
  const [scientists, setScientists] = useState(1);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const [riskOpen, setRiskOpen] = useState(false);
  const [launchNote, setLaunchNote] = useState<string | null>(null);
  const [satNote, setSatNote] = useState<string | null>(null);
  const [nudges, setNudges] = useState<Record<string, number>>({});
  const dragRef = useRef<{ id: string; startX: number; base: number } | null>(null);
  const launchLockRef = useRef(0);
  const t = useT();
  const doorLit = useTutFocus() === "site-door";

  // The ONE Circuit — the same seeded atlas CircuitPage draws.
  const atlas = useMemo(
    () => generateAtlas({ worldId: WORLD_CONFIG_PUBLIC.worldId, raceId: WORLD_CONFIG_PUBLIC.raceLock }),
    [],
  );
  const covered = useMemo(
    () => new Set(coveredNodeIds(WORLD_CONFIG_PUBLIC.worldId)),
    [],
  );
  const board = useMemo(() => opsBoard(state, now), [state, now]);
  const battles = useMemo(() => activeBattles(state), [state]);
  const myAlliance = useMemo(() => allianceOf(state, state.gameId ?? ""), [state]);
  const rallies = useMemo(
    () => (myAlliance ? openRallies(state, myAlliance.id) : []),
    [state, myAlliance],
  );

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
  const selZone = sel?.zoneId ? getZone(sel.zoneId) : null;
  // LIVING SITES: the node is a SLOT — the ground that holds it NOW.
  const selPadZone: Zone | null = sel?.zoneId
    ? (state.siteEcology ? currentZoneForSlot(state.siteEcology, sel.zoneId) ?? null : ZONES.find((z) => z.id === sel.zoneId) ?? null)
    : null;
  const selGhost = sel?.zoneId
    ? snapshotGhosts(state.siteEcology, now).find((g) => slotIdOf(g.zone.id) === sel.zoneId) ?? null
    : null;
  const selExps = sel?.zoneId
    ? state.expeditions.filter((e) => e.zoneId === sel.zoneId && e.status === "out")
    : [];
  const selBattles = sel?.zoneId ? battles.filter((b) => b.zoneId === sel.zoneId) : [];
  const selRally: Rally | undefined = sel?.zoneId
    ? rallies.find((r) => r.target.zoneId === sel.zoneId)
    : undefined;
  const selCovered = sel ? covered.has(sel.id) : false;
  const selEyeStage = sel ? satelliteStage(state, sel.id) : 0;
  const homeGround = useMemo(() => homeGroundOf(state), [state]);
  const colonyId = useMemo(() => colonyNodeId(state), [state]);
  const alarm = state.raidAlarm ?? null;

  const raids = state.worldMap?.raids ?? [];
  const liveRaids = raids.filter((r) => r.status !== "done");
  const incoming = (state.worldMap?.incomingRaids ?? []).filter((a) => !a.resolved);
  const liveRaid = incoming[0] ?? null;
  const expsOut = state.expeditions.filter((e) => e.status === "out");
  // THE TEAMS AT THEIR SITES (owner, Nov 26 2026 — the graphic
  // command overview): the stands the tear plants at each site,
  // derived purely (game/ops-expedition-stands).
  const expStandsByZone = standsByZone(expeditionStands(expsOut, now));
  const maxSci = Math.max(1, state.scientists);
  const sci = Math.min(scientists, maxSci);

  // The launch pad's own read, for the selected site's ground.
  const elig = selPadZone ? engineHelpers.eligibility(state, selPadZone) : null;
  // WARPLATE SIGN (owner walk, Nov 25 2026): the offering line names the
  // ground's per-day yields but structurally could not name its per-run
  // warplate drop — the numbers read from the same FORGE_CONFIG rows the
  // drop itself rolls from, so the sign cannot drift from the table.
  const selWarplate = selPadZone ? warplateOffering(selPadZone) : null;

  const youLine =
    board.you.kind === "crossing"
      ? `YOU — mid-crossing, bound for ${board.you.toWorldName}`
      : board.you.kind === "stand"
        ? `YOU — ${presenceStandLine(board.you.view, t) ?? "in the field"}`
        : `YOU — home at ${board.you.colonyName}, ${board.you.worldName}`;

  const openGate = (mode: LaunchMode) => {
    setLaunchMode((m) => (m === mode ? null : mode));
    setOfficerLine(null);
    setLaunchNote(null);
  };

  // THE OFFICER SPEAKS (Hans's defect report, Nov 23 2026): the tap
  // fires the game's real voice path AND carves the line — the spoken
  // line is the caption. Speaker "azazel-3" is the room's own officer.
  const officerSpeak = () => {
    const spoken = board.count === 0
      ? "The tear is quiet, commander. Nothing moving, nothing burning. A good hour to launch."
      : `${board.count} operation${board.count === 1 ? "" : "s"} on the board — ${board.crossings.length} crossing, ${board.fights.length} fighting abroad, ${board.battles.length} battle${board.battles.length === 1 ? "" : "s"} standing. The doors are in the tear and on the basalt.`;
    setOfficerLine(`Azazel-3: ${spoken}`);
    voiceEngine.cue({ id: `ops-officer-${spoken.length}-${board.count}`, line: spoken, speaker: { id: "azazel-3" } });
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

  // The explore face's commit — the pad's own discipline: click lock,
  // eligibility gate, deep zones detour through the RiskModal.
  const commitLaunch = () => {
    if (!selPadZone || !elig) return;
    const nowMs = Date.now();
    if (nowMs - launchLockRef.current < 1200) return;
    launchLockRef.current = nowMs;
    if (!elig.ok) return;
    if (elig.needsRiskConfirm) { setRiskOpen(true); return; }
    onLaunchExpedition(selPadZone.id, sci);
    setLaunchMode(null);
    setLaunchNote(null);
  };

  // COMMIT SUPPLIES IN THE BOX (owner, Nov 25 2026): LAUNCH THE TEAM is
  // never a dead disabled stone — a short press opens the shortage
  // pop-up (build supplies and then commit, the per-login toggle
  // beside the action) and the build proceeds through commitLaunch
  // itself once the way is paid. The flow's zone is the face's own
  // selected site; the fallback only stands while no site is named,
  // when the face renders no button at all.
  const commitHandlers: CommitFlowHandlers = {
    onLaunch: (zoneId, s) => onLaunchExpedition(zoneId, s),
    onCraft,
    onBuySupplies: onOpenStore,
    onPrepare: (zone, s) => onPrepareSite(zone, s),
    onNote: (m) => setLaunchNote(m),
  };
  const commitFlow = useCommitFlow({
    state,
    zone: selPadZone ?? ZONES[0],
    scientists: sci,
    handlers: commitHandlers,
    proceed: commitLaunch,
  });

  const vesperAwake = atlas.nodes.filter((n) => covered.has(n.id) && satelliteStage(state, n.id) > 0).length;
  const vesperTotal = covered.size;
  const colonyStage = satelliteStage(state, colonyId);
  const vesperLine = alarm
    ? `The net has fired — a signature over ${alarm.nodeName}. What I may say of it is set by that eye's stage, no more.`
    : colonyStage === 0
      ? `Our own ground is dark — the eye over ${atlas.nodes.find((n) => n.id === colonyId)?.name ?? "the colony"} sleeps, and arrivals there are invisible. Raise it.`
      : `${vesperAwake} of ${vesperTotal} eyes are awake. Our own ground is watched at ${STAGE_WORD[colonyStage].toLowerCase()} — the dark ground elsewhere is information too.`;

  return (
    <OperationsRoomShell
      room="operations"
      raceId={raceId}
      title="Operations"
      sub="The Circuit and the sky, folded into the globe peeled open"
      onLeave={onLeave}
    >
      {/* ================= THE RIP ================= */}
      <div className="absolute inset-x-0 top-0" style={{ bottom: "27%" }} data-testid="ops-rip">
        {/* the dark ground inside the tear */}
        <div
          className="absolute overflow-hidden"
          style={{
            left: "3%", right: "3%", top: "4%", bottom: "13%",
            borderRadius: "46% 54% 52% 48% / 58% 44% 56% 42%",
            clipPath: "polygon(4% 18%, 16% 4%, 38% 1%, 62% 3%, 84% 6%, 97% 20%, 99% 46%, 96% 74%, 84% 93%, 58% 99%, 34% 97%, 12% 92%, 2% 70%, 1% 42%)",
            boxShadow: "inset 0 0 60px rgba(0,0,0,.8)",
          }}
        >
          <img src={ROOM_SHARED_ART.colonyGroundDark} alt="" aria-hidden="true" draggable={false} className="h-full w-full object-cover" />
          {/* satellite coverage wash sweeping the tear */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 ops-sweep"
            style={{ background: "linear-gradient(90deg, transparent, rgba(56,214,255,.10), transparent)" }}
          />
        </div>
        {/* peeled slabs at the rip's corners — the planet's own skin, torn back */}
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
          </div>
        ))}

        {/* THE TRACES — the Circuit's own roads drawn in the rip:
            roads solid, ruin passes dashed, severed traces broken. */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {atlas.edges.map((e, i) => {
            const a = posOf.get(e.from), b = posOf.get(e.to);
            if (!a || !b) return null;
            if (e.kind === "severed") {
              const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
              const dx = (b.x - a.x) * 0.08, dy = (b.y - a.y) * 0.08;
              return (
                <g key={i} stroke="rgba(216,201,168,.28)" strokeWidth={0.35}>
                  <line x1={a.x} y1={a.y} x2={mx - dx} y2={my - dy} />
                  <line x1={mx + dx} y1={my + dy} x2={b.x} y2={b.y} />
                </g>
              );
            }
            return (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="rgba(216,201,168,.30)" strokeWidth={0.35}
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
              onPointerDown={(e: RPointerEvent) => { dragRef.current = { id: n.id, startX: e.clientX, base: nudges[n.id] ?? 0 }; setSelId(n.id); setOfficerLine(null); }}
              onPointerMove={(e: RPointerEvent) => {
                if (!dragRef.current || dragRef.current.id !== n.id) return;
                const w = window.innerWidth || 1;
                setNudges((prev) => ({ ...prev, [n.id]: dragRef.current!.base + ((e.clientX - dragRef.current!.startX) / w) * Math.PI }));
              }}
              onPointerUp={() => { dragRef.current = null; }}
              onClick={() => { setSelId(n.id); setOfficerLine(null); }}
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

        {/* THE SITES — standing in the tear as their skins */}
        {placed.map(({ node, x, y }) => {
          const isSel = node.id === selId;
          const isCovered = covered.has(node.id);
          const stage = satelliteStage(state, node.id);
          const battle = node.zoneId ? battles.find((b) => b.zoneId === node.zoneId) : undefined;
          const expHere = node.zoneId ? expsOut.some((e) => e.zoneId === node.zoneId) : false;
          const cuts = TROOP_BY_KIND[node.kind] ?? TROOP_BY_KIND.near;
          const cut = cuts[hashStr(node.id) % cuts.length];
          const padZone = node.zoneId
            ? (state.siteEcology ? currentZoneForSlot(state.siteEcology, node.zoneId) ?? null : ZONES.find((z) => z.id === node.zoneId) ?? null)
            : null;
          const threatened = node.id === colonyId && incoming.length > 0;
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
                aria-label={`Site ${node.name}${battle ? " — battle standing" : ""}${isCovered ? ` — eye ${STAGE_WORD[stage].toLowerCase()}` : " — dark"}`}
                title={node.name}
                data-testid={`ops-site-${node.id}`}
                onClick={() => { setSelId(node.id); setOfficerLine(null); setSatNote(null); }}
                className="relative block w-full touch-manipulation focus-visible:outline-none"
              >
                {node.kind === "cradle" ? (
                  <img src={ROOM_SHARED_ART.doomBuggy} alt="" draggable={false} className="mx-auto w-full" style={{ opacity: isCovered ? 1 : 0.6, filter: threatened ? "drop-shadow(0 0 12px rgba(239,68,68,.95))" : isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : battle ? "drop-shadow(0 0 10px rgba(239,68,68,.8))" : undefined }} />
                ) : (
                  <TroopFigure kind={cut} raceId={raceId} className="mx-auto max-h-24 w-auto" style={{ height: "9vh", opacity: isCovered ? 1 : 0.55, filter: threatened ? "drop-shadow(0 0 12px rgba(239,68,68,.95))" : isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : battle ? "drop-shadow(0 0 10px rgba(239,68,68,.8))" : "drop-shadow(0 2px 4px rgba(0,0,0,.8))" }} />
                )}
                <span
                  aria-hidden="true"
                  className="mx-auto mt-0.5 block h-2.5 w-2.5 rounded-full"
                  style={{
                    background: battle || threatened ? "#ef4444" : isSel ? "#ff963c" : isCovered && stage > 0 ? "#38d6ff" : "#5a5142",
                    boxShadow: battle || threatened ? "0 0 10px rgba(239,68,68,.9)" : isCovered && stage > 0 ? "0 0 8px rgba(56,214,255,.7)" : undefined,
                  }}
                />
                <span className={`block truncate text-center text-[10px] font-semibold leading-tight md:text-xs ${CARVE}`}>{node.name}</span>
                {(battle || expHere || threatened) && (
                  <span className={`block text-center text-[9px] leading-tight md:text-[10px] ${CARVE_DIM}`}>
                    {threatened ? "🚨 inbound" : battle ? "⚔ battle standing" : "team out"}
                  </span>
                )}
                {node.importance && (
                  <span aria-hidden="true" className="block text-center text-[9px] leading-tight" style={{ color: node.importance.tier === 3 ? "#fbbf24" : node.importance.tier === 2 ? "#e7e5e4" : "#9a8d72" }}>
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
              {/* JOIN — the site's own door, standing IN the tear at the
                  fighting site. Rendered after (above) the site figure
                  on purpose: the Lab lost this door to render order. */}
              {battle && (
                <button
                  type="button"
                  aria-label={`Join the battle at ${node.name}`}
                  title="Join — cross into the fight"
                  data-testid={`ops-join-${node.id}`}
                  onClick={() => onEnterBattle(battle.id)}
                  className="absolute -right-3 top-0 z-20 flex h-11 w-11 touch-manipulation items-center justify-center rounded-full text-base"
                  style={{ background: "radial-gradient(circle at 35% 30%, #7a2410, #3d0f04)", boxShadow: "0 0 14px rgba(239,68,68,.75), inset 0 0 8px rgba(255,150,60,.5)", color: "#ffd9a8" }}
                >
                  ⚔
                </button>
              )}
              {/* the rally flag, planted on the site it was called for */}
              {node.zoneId && rallies.some((r) => r.target.zoneId === node.zoneId) && (
                <span aria-hidden="true" className="absolute -left-2 bottom-0 text-lg" style={{ filter: "drop-shadow(0 0 6px rgba(255,217,168,.8))" }}>⚑</span>
              )}
              {/* THE TEAMS AT THEIR SITES (owner, Nov 26 2026):
                  every expedition out stands here on its own
                  ground — label, strength, and the road home as a
                  filling bar — watched live in the tear, never a
                  line in a list. Tapping a team selects its site;
                  the site's facts (this expedition among them)
                  carve in the officer's panel. */}
              {(node.zoneId ? (expStandsByZone.get(node.zoneId) ?? []) : []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-testid={`ops-expedition-${s.id}`}
                  aria-label={`${s.label} — team out at ${node.name}, back in ${fmtLeft(s.leftMs)}`}
                  onClick={() => { setSelId(node.id); setOfficerLine(null); setSatNote(null); }}
                  className="relative z-[5] mx-auto mt-0.5 block w-[135%] touch-manipulation rounded bg-black/55 px-1 py-0.5"
                  style={{ transform: "translateX(-13%)" }}
                >
                  <span className="block truncate text-center text-[9px] font-semibold leading-tight text-sky-100 md:text-[10px]">
                    🔭 {s.label} · {s.scientists} sci
                  </span>
                  <span className="mt-0.5 block h-1 overflow-hidden rounded bg-white/20">
                    <span className="block h-full bg-sky-300" style={{ width: `${Math.round(s.progress01 * 100)}%` }} />
                  </span>
                  <span className="block text-center text-[8px] leading-tight text-sky-200/80">
                    back in {fmtLeft(s.leftMs)}
                  </span>
                </button>
              ))}
            </div>
          );
        })}

        {/* the officer at the rip's edge — tap him and he SPEAKS the
            board's word (voice engine) while the line carves below.
            A full big-finger target, above every layer in the rip. */}
        <button
          type="button"
          aria-label="The officer — hear the board's word"
          title="The officer — hear the board's word"
          data-testid="ops-officer"
          onClick={officerSpeak}
          className="absolute bottom-[12%] left-[1%] z-[10] flex min-h-[56px] min-w-[56px] touch-manipulation items-end justify-center focus-visible:outline-none"
        >
          <img src={ROOM_SHARED_ART.officer} alt="" draggable={false} className="w-10 md:w-12" style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.85))" }} />
          <span aria-hidden="true" className="absolute -right-1 top-0 text-[13px]" style={{ filter: "drop-shadow(0 0 4px rgba(0,0,0,.9))" }}>🔊</span>
        </button>

        {/* ============ LAUNCH GATES at the rip's edge ============ */}
        <div className="absolute inset-x-0 bottom-0 z-[8] flex items-end justify-center gap-3 px-4 md:gap-6">
          {([
            { mode: "ground" as LaunchMode, label: "GROUND SITE", glyph: "⛰" },
            { mode: "explore" as LaunchMode, label: "EXPLORATION", glyph: "🧭" },
            { mode: "raid" as LaunchMode, label: "RAID", glyph: "⚔" },
          ]).map((g) => (
            <button
              key={g.mode}
              type="button"
              aria-label={`Launch door — ${g.label}`}
              aria-pressed={launchMode === g.mode}
              data-testid={`ops-gate-${g.mode}`}
              onClick={() => openGate(g.mode)}
              className="flex h-16 w-28 touch-manipulation flex-col items-center justify-center gap-0.5 md:h-[4.5rem] md:w-36"
              style={{
                borderRadius: "50% 50% 12% 12% / 62% 62% 10% 10%",
                background: launchMode === g.mode
                  ? "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.4), rgba(20,12,6,.92) 72%)"
                  : "radial-gradient(ellipse at 50% 30%, rgba(120,90,50,.32), rgba(14,10,6,.92) 72%)",
                boxShadow: launchMode === g.mode ? "0 0 18px rgba(255,138,60,.5), inset 0 0 14px rgba(255,150,60,.35)" : "inset 0 0 12px rgba(0,0,0,.7)",
              }}
            >
              <span aria-hidden="true" className="text-base leading-none">{g.glyph}</span>
              <span className={`text-[10px] font-bold tracking-widest md:text-xs ${CARVE}`}>{g.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ============ THE LAUNCH FACE — worked into the rip ============ */}
      {launchMode && (
        <div
          className="absolute inset-x-3 z-[9] md:inset-x-10"
          style={{ bottom: "28.5%", background: "linear-gradient(180deg, rgba(16,12,8,.88), rgba(10,8,5,.94))", borderRadius: "46% 54% 52% 48% / 30% 34% 30% 30%", boxShadow: "inset 0 0 26px rgba(0,0,0,.85), 0 0 22px rgba(0,0,0,.6)" }}
          data-testid="ops-launch-face"
        >
          <div className="max-h-[38vh] overflow-y-auto px-5 py-3 md:px-8">
            <p className={`text-center text-xs font-bold tracking-widest ${CARVE}`}>
              {launchMode === "ground" ? "GROUND SITE" : launchMode === "explore" ? "EXPLORATION" : "RAID"}
              {" — "}destination:{" "}
              <span className="text-[#ffd9a8]">{launchMode === "raid" ? "a colony on the World globe" : sel ? (selPadZone?.name ?? sel.name) : "tap a site in the tear"}</span>
            </p>

            {launchMode === "explore" && (
              <div className="mt-2 flex flex-col items-center gap-2">
                {!selPadZone || !elig ? (
                  <p className={`text-center text-xs ${CARVE_DIM}`}>Name the ground by tapping its site in the tear.</p>
                ) : (
                  <>
                    <p className={`text-center text-xs ${CARVE_DIM}`}>
                      Risk {selPadZone.risk} · {selCovered ? `an eye is awake over it (stage ${selEyeStage})` : "stands dark — no eye over it"}
                    </p>
                    {elig.ok ? (
                      <p className="text-center text-xs font-semibold text-emerald-300 [text-shadow:0_1px_2px_rgba(0,0,0,.9)]">✓ The team can go — the way is paid and the gear is ready.</p>
                    ) : elig.reason ? (
                      <p className="text-center text-xs font-semibold text-red-300 [text-shadow:0_1px_2px_rgba(0,0,0,.9)]">
                        {padReasonLine(t, elig.reason, elig.need, elig.have, elig.activeCount, elig.maxSlots)}
                      </p>
                    ) : null}
                    {/* THE BILL — NEED / HAVE, carved line by line */}
                    <div className={`text-center text-[11px] leading-relaxed ${CARVE}`}>
                      <p>Operations — NEED {elig.bill.operations.toLocaleString()} 📦 · HAVE {elig.bill.heldSupplies.toLocaleString()} 📦</p>
                      <p>Site demand — NEED {elig.bill.demand.toLocaleString()} 📦</p>
                      {elig.bill.ordnanceSupplies > 0 && <p>Ordnance — NEED {elig.bill.ordnanceSupplies.toLocaleString()} 📦</p>}
                      {elig.bill.ordnanceEmbers > 0 && <p>Ordnance embers — NEED {elig.bill.ordnanceEmbers.toLocaleString()} 🧯</p>}
                      <p>
                        The run takes {elig.bill.totalSupplies.toLocaleString()} 📦 —{" "}
                        {elig.bill.affordable
                          ? <>you hold {elig.bill.heldSupplies.toLocaleString()} → {elig.bill.afterSupplies.toLocaleString()} left</>
                          : <>SHORT {(elig.bill.totalSupplies - elig.bill.heldSupplies).toLocaleString()} 📦</>}
                      </p>
                    </div>
                    <SiteYieldLine state={state} zone={selPadZone} scientists={sci} className={`text-center text-[11px] ${CARVE_DIM}`} />
                    <div className="flex items-center gap-2" role="group" aria-label="Scientists on the team">
                      <span className={`text-[10px] tracking-widest ${CARVE_DIM}`}>TEAM</span>
                      {Array.from({ length: maxSci }, (_, i) => i + 1).slice(0, 6).map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`${n} scientist${n === 1 ? "" : "s"}`}
                          aria-pressed={sci === n}
                          onClick={() => setScientists(n)}
                          className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full text-sm font-bold"
                          style={{ background: sci === n ? "radial-gradient(circle at 35% 30%, #8a4d16, #3d2004)" : "radial-gradient(circle at 35% 30%, #4a3a22, #1c1408)", color: "#ffd9a8", boxShadow: "inset 0 0 8px rgba(0,0,0,.7)" }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    {/* remedies — the refusal's own door, in place */}
                    {!elig.ok && elig.reason === "supplies" && (
                      <button type="button" data-testid="ops-explore-buy" onClick={() => onOpenStore()} className={STONE} style={stoneStyle(true)}>
                        BUY SUPPLIES
                      </button>
                    )}
                    {!elig.ok && elig.reason && PAD_BENCH_REASONS.has(elig.reason) && (
                      <button type="button" data-testid="ops-explore-bench" onClick={() => onPrepareSite(selPadZone, sci)} className={STONE} style={stoneStyle(true)}>
                        GO TO THE BENCH
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="ops-launch-fire"
                      disabled={commitFlow.building}
                      onClick={commitFlow.press}
                      className="touch-manipulation px-5 py-2 text-sm font-bold tracking-widest disabled:opacity-40"
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)", color: "#ffe3b8", boxShadow: "0 0 16px rgba(255,138,60,.45)" }}
                    >
                      {commitFlow.building ? "BUILDING…" : "LAUNCH THE TEAM"}
                    </button>
                    {commitFlow.modalOpen && selPadZone && (
                      <CommitShortageModal
                        state={state}
                        zone={selPadZone}
                        scientists={sci}
                        handlers={commitHandlers}
                        onClose={() => commitFlow.setModalOpen(false)}
                        onBuild={commitFlow.buildFromModal}
                      />
                    )}
                    {launchNote && <p className={`text-center text-[11px] ${CARVE_DIM}`}>{launchNote}</p>}
                  </>
                )}
              </div>
            )}

            {launchMode === "ground" && (
              <div className="mt-2 flex flex-col items-center gap-2">
                <p className={`text-center text-xs ${CARVE_DIM}`}>
                  {sel
                    ? sel.kind === "cradle"
                      ? homeGround
                        ? "Your own ground stands under the Cradle — step onto it and walk it in person."
                        : "The colony's own ground opens once the beachhead stands."
                      : selExps.length > 0
                        ? `Your team is on ${selPadZone?.name ?? sel.name} — back in ${fmtLeft(selExps[0].startedAt + selExps[0].durationMs - now)}. The ground itself is one tap through its door.`
                        : `Every site in the tear wears its own ground door — this face carries ${selPadZone?.name ?? sel.name}'s door too.`
                    : "Name the ground by tapping its site in the tear."}
                </p>
                {sel?.kind === "cradle" ? (
                  <button
                    type="button"
                    data-testid="ops-ground-door"
                    data-tut-lit={doorLit ? "yes" : undefined}
                    disabled={!homeGround}
                    onClick={() => onEnterHomeGround()}
                    className="touch-manipulation px-5 py-2 text-sm font-bold tracking-widest disabled:opacity-40"
                    style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)", color: "#ffe3b8", boxShadow: "0 0 16px rgba(255,138,60,.45)" }}
                  >
                    WALK YOUR OWN GROUND ↓
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="ops-ground-door"
                    data-tut-lit={doorLit ? "yes" : undefined}
                    disabled={!selPadZone}
                    onClick={() => { if (selPadZone) onEnterSiteGround(selPadZone); }}
                    className="touch-manipulation px-5 py-2 text-sm font-bold tracking-widest disabled:opacity-40"
                    style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)", color: "#ffe3b8", boxShadow: "0 0 16px rgba(255,138,60,.45)" }}
                  >
                    WALK THIS SITE — STEP ONTO ITS GROUND ↓
                  </button>
                )}
              </div>
            )}

            {launchMode === "raid" && (
              <div className="mt-2 flex flex-col items-center gap-1.5">
                {liveRaids.length === 0 && (
                  <p className={`text-center text-xs ${CARVE_DIM}`}>No raid party stands. Form one — her target is picked on the World globe, where the colonies stand.</p>
                )}
                {liveRaids.slice(0, 3).map((r) => {
                  const troops = Object.values(r.troops).reduce((a, m) => a + Object.values(m ?? {}).reduce((x, y) => x + (y ?? 0), 0), 0);
                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-center gap-2">
                      <span className={`text-xs ${CARVE}`}>
                        {r.purpose === "glean" ? "Glean" : "Raid"} party — {r.status.replace("_", " ")} · {r.shipIds.length} ship{r.shipIds.length === 1 ? "" : "s"} · {troops} troops
                        {r.targetOwnerName ? ` · target ${r.targetOwnerName}` : " · no target set"}
                        {r.landsAt && r.status === "in_transit" ? ` · lands in ${fmtLeft(r.landsAt - now)}` : ""}
                      </span>
                      {r.status === "preparing" && r.targetServerId && (
                        <button
                          type="button"
                          data-testid={`ops-raid-launch-${r.id}`}
                          onClick={() => { onLaunchRaid(r.id); setLaunchMode(null); }}
                          className="touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                          style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)", color: "#ffe3b8" }}
                        >
                          LAUNCH
                        </button>
                      )}
                    </div>
                  );
                })}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-testid="ops-raid-form"
                    onClick={() => onFormRaid()}
                    className={STONE}
                    style={stoneStyle()}
                  >
                    FORM A RAID PARTY
                  </button>
                  <button
                    type="button"
                    data-testid="ops-raid-desk"
                    onClick={() => onNavigate("world")}
                    className={STONE}
                    style={stoneStyle()}
                  >
                    THE RAID DESK — WORLD
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLaunchMode(null)}
              className={`mx-auto mt-2 block touch-manipulation text-[10px] tracking-widest ${CARVE_DIM}`}
            >
              CLOSE THE FACE
            </button>
          </div>
        </div>
      )}

      {/* the deep-zone risk detour — the pad's own modal, the same words */}
      {riskOpen && selPadZone && (
        <RiskModal
          state={state}
          zone={selPadZone}
          scientists={sci}
          onGo={() => { setRiskOpen(false); onLaunchExpedition(selPadZone.id, sci); setLaunchMode(null); }}
          onPrepare={() => { setRiskOpen(false); onPrepareSite(selPadZone, sci); }}
          onSafer={() => { setRiskOpen(false); setLaunchNote("The safer road: pick a shallower site in the tear, or grow the colony first."); }}
          onCancel={() => setRiskOpen(false)}
        />
      )}

      {/* ============ THE BASALT STRIP — facts carved under the planet ============ */}
      <div
        className="absolute inset-x-0 bottom-0 z-[5] overflow-y-auto"
        style={{ height: "27%", background: "linear-gradient(180deg, rgba(24,19,13,0), rgba(16,12,8,.96) 22%)" }}
        data-testid="ops-basalt"
      >
        <div className="grid gap-2 px-3 pb-3 pt-4 md:grid-cols-2 md:px-5">
          {/* the selected site, carved — the Circuit sheet's whole read */}
          <div>
            {officerLine ? (
              <p className={`text-sm leading-snug ${CARVE}`}>{officerLine}</p>
            ) : sel ? (
              <>
                <p className={`text-sm font-bold leading-snug ${CARVE}`}>
                  {selPadZone?.name ?? sel.name}
                  <span className={`ml-2 text-xs font-normal ${CARVE_DIM}`}>
                    {sel.kind === "heart" ? "🔥 CHORUS-HELD HEART" : sel.kind === "cradle" ? "THE CRADLE · HOME EDGE" : sel.kind === "rim" && sel.importance ? `BURNING RIM · TIER ${sel.importance.tier} — ${tierWord(t, sel.importance.tier)}` : sel.kind === "near" ? "HOME-PROTECTED" : sel.kind}
                    {selZone && selPadZone && selPadZone.name !== sel.name ? ` · the ground holding this slot now` : ""}
                  </span>
                </p>
                {sel.id === colonyId && liveRaid && (
                  <div className="mt-1">
                    <p className="text-xs font-bold leading-snug text-red-300 [text-shadow:0_1px_2px_rgba(0,0,0,.9)]">
                      🚨 INBOUND — {liveRaid.attackerNames.join(", ") || liveRaid.attackerWorldName || "Unknown raiders"} · touchdown in {fmtLeft(liveRaid.landsAt - now)}
                    </p>
                    <button
                      type="button"
                      data-testid="ops-defend-home"
                      onClick={() => onRespondToRaid({ raidId: liveRaid.raidId, nodeName: coveredNodeName(sel.id), landsAt: liveRaid.landsAt })}
                      className={`${STONE} mt-1`}
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)", color: "#ffe3b8" }}
                    >
                      DEFEND
                    </button>
                  </div>
                )}
                <p className={`text-xs leading-snug ${CARVE_DIM}`}>
                  {sel.kind === "heart" ? "The deep-most scientific site — the web's core." :
                    sel.kind === "cradle" ? "Your capital. The world persists around it." :
                    sel.kind === "near" ? "Near Ring — the Cradle's buffer and starter economy. Never contestable." :
                    "Burning Rim — the frontier. Contestable ground when war comes."}
                </p>
                {sel.zoneId && (
                  <p className={`text-xs leading-snug ${CARVE}`}>
                    {zoneFlavor(t, selPadZone ?? getZone(sel.zoneId))}
                    {sel.heart && (
                      <span className="mt-0.5 block text-orange-300/90">The Chorus holds this ground. The war's arc reads inward — footholds, then the chain, then this: the closer you get, the harder it hunts.</span>
                    )}
                  </p>
                )}
                {selGhost && (
                  <p className={`text-xs leading-snug ${CARVE_DIM}`} data-testid="ops-spent-note">
                    🪦 {selGhost.zone.name} · Spent — this ground has retired. New ground rises on its slot.
                  </p>
                )}
                {selGhost && sectionRuinFor(state, selGhost.zone.id) && (
                  <p className="text-xs leading-snug text-orange-200/85" data-testid="ops-ruin-note">
                    🏚️ Ruins — your section battery went down with the ground: {sectionRuinFor(state, selGhost.zone.id)!.lostGuns.join(", ")}.
                  </p>
                )}
                <p className={`text-xs leading-snug ${CARVE_DIM}`}>
                  {selCovered ? `Covered — an eye is awake over it (satellite stage ${selEyeStage}).` : sel.kind === "rim" || sel.kind === "heart" ? "Dark — no satellite eye over this ground. What moves there, moves unseen." : "Sanctioned land — no satellite watch. The sky does not need to look here."}
                  {selPadZone ? ` · the ground itself is ${siteFormGlyph(siteFormForZone(selPadZone))} ${siteFormForZone(selPadZone).replace("-", " ")}` : ""}
                </p>
                {sel.importance && (
                  <div className={`text-xs leading-relaxed ${CARVE}`}>
                    <p>
                      <span className="font-semibold text-amber-200">Tier {sel.importance.tier} — {tierWord(t, sel.importance.tier)}</span>
                      <span className={CARVE_DIM}> · score {sel.importance.score.toFixed(2)}</span>
                    </p>
                    <p>
                      Because: <b className="text-cyan-300">Richness {sel.importance.richness.toFixed(2)}</b> ·{" "}
                      <b className="text-fuchsia-300">Position {sel.importance.position.toFixed(2)}</b> ·{" "}
                      <b className="text-orange-300">Chorus {sel.importance.chorus.toFixed(2)}</b>
                    </p>
                    {sel.profile && (
                      <p>
                        <b>The ground yields (per day):</b> 🔥 embers {sel.profile.embersPerDay[0]}–{sel.profile.embersPerDay[1]} ·{" "}
                        🧠 chipsets ≈{sel.profile.chipsetsPerDay.toFixed(2)}
                        {sel.profile.plasmaPerDay ? <> · ⚡ plasma {sel.profile.plasmaPerDay[0]}–{sel.profile.plasmaPerDay[1]}</> : null}
                        {" "}· {sel.profile.mat ? "📦 war-captured territory mat" : "📦 no mat"}
                        {selWarplate ? <> · ⚔️ warplate {selWarplate.chancePct}% per run ({selWarplate.min}–{selWarplate.max})</> : null}
                      </p>
                    )}
                  </div>
                )}
                {sel.kind === "near" && (
                  <p className={`text-xs leading-snug ${CARVE_DIM}`}>Home-protected ground — explorations run here as today; the frontier cut never touches it.</p>
                )}
                {sel.kind === "cradle" && (
                  <p className={`text-xs leading-snug ${CARVE_DIM}`}>The supply lanes run Cradle → Near Ring → Rim along the traces you see here.</p>
                )}
                {selExps.map((e) => (
                  <p key={e.id} className={`text-xs leading-snug ${CARVE}`}>
                    🧭 {e.label} — {e.assignedScientists} scientist{e.assignedScientists === 1 ? "" : "s"} on site · back in {fmtLeft(e.startedAt + e.durationMs - now)}
                  </p>
                ))}
                {selBattles.map((b) => (
                  <p key={b.id} className="flex flex-wrap items-center gap-2 text-xs leading-snug">
                    <span className={CARVE}>
                      ⚔ {b.attacker.colonyName} ({Math.trunc(b.attacker.troops)}) vs {b.defender.colonyName} ({Math.trunc(b.defender.troops)}) — fighting now
                    </span>
                    <button
                      type="button"
                      data-testid={`ops-join-strip-${b.id}`}
                      onClick={() => onEnterBattle(b.id)}
                      className="touch-manipulation px-3 py-1 text-[11px] font-bold tracking-widest"
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)", color: "#ffe3b8" }}
                    >
                      JOIN ↓
                    </button>
                  </p>
                ))}
                {selExps.length === 0 && selBattles.length === 0 && (
                  <p className={`text-xs leading-snug ${CARVE_DIM}`}>Quiet — no skins of yours on this ground, no fight standing.</p>
                )}
                {/* THE WALK — the readout's own ground door stone */}
                {selPadZone && (
                  <button
                    type="button"
                    data-testid="ops-walk-selected"
                    data-tut-lit={doorLit ? "yes" : undefined}
                    onClick={() => onEnterSiteGround(selPadZone)}
                    className={`${STONE} mt-1`}
                    style={stoneStyle(true)}
                  >
                    WALK THIS SITE ↓
                  </button>
                )}
                {sel.kind === "cradle" && homeGround && (
                  <button
                    type="button"
                    data-testid="ops-walk-selected"
                    data-tut-lit={doorLit ? "yes" : undefined}
                    onClick={() => onEnterHomeGround()}
                    className={`${STONE} mt-1`}
                    style={stoneStyle(true)}
                  >
                    WALK YOUR OWN GROUND ↓
                  </button>
                )}
                {/* RALLY — plant the flag on the site itself */}
                {sel.zoneId && sel.kind !== "cradle" && (
                  selRally ? (
                    <p className={`mt-1 text-xs leading-snug ${CARVE}`}>
                      ⚑ {selRally.name} — the flag stands · launches in {fmtLeft(selRally.launchAt - now)} · {selRally.pledges.length} pledge{selRally.pledges.length === 1 ? "" : "s"}
                    </p>
                  ) : (
                    <button
                      type="button"
                      data-testid="ops-rally-flag"
                      onClick={() => onRallySite({ name: sel.name, zoneId: sel.zoneId!, heart: sel.kind === "heart" })}
                      className="mt-1 touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                      style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,190,80,.45), rgba(40,26,4,.95) 75%)", color: "#ffe9c0", boxShadow: "0 0 12px rgba(255,190,80,.35)" }}
                    >
                      ⚑ PLANT THE FLAG — RALLY HERE
                    </button>
                  )
                )}
                {selPadZone && (
                  <div className={`mt-1 text-xs ${CARVE_DIM}`}>
                    <SiteStabilityRead state={state} zoneId={selPadZone.id} />
                  </div>
                )}
                {selPadZone && (
                  <div className="mt-1" data-testid="ops-section">
                    <SectionSheet state={state} zone={selPadZone} now={now} />
                  </div>
                )}

                {/* ============ THE SKY OVER THIS GROUND — the Satellite
                    operation, folded in: stage, reveal, the next climb,
                    the verb itself, Vesper's word. ============ */}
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
              </>
            ) : (
              <p className={`text-sm leading-snug ${CARVE_DIM}`}>Tap a site standing in the tear — its facts carve here.</p>
            )}
            {expsOut.length > 0 && (
              <p className={`mt-1 text-[11px] leading-snug ${CARVE_DIM}`}>
                Teams out: {expsOut.length} — standing in the tear at their sites, watched live.
              </p>
            )}
          </div>

          {/* THE BOARD — the Operations Board's own count, carved */}
          <div data-testid="ops-board">
            <p className="flex flex-wrap items-center gap-2">
              <span className={`text-xs font-bold leading-snug ${CARVE}`}>{youLine}</span>
              <button
                type="button"
                data-testid="ops-home"
                onClick={() => onNavigate("colony")}
                className="touch-manipulation px-3 py-1 text-[10px] font-bold tracking-widest"
                style={stoneStyle()}
              >
                ⌂ HOME
              </button>
            </p>
            <p className={`text-[11px] leading-snug ${CARVE_DIM}`}>
              {board.count} operation{board.count === 1 ? "" : "s"} running — counted, never capped.
            </p>
            <CrossingStack state={state} cardBelow idPrefix="opsroom" rootTestId="ops-crossings" />
            {board.fights.map((f) => (
              <div key={f.key} className="mt-0.5">
                <p className={`flex flex-wrap items-center gap-2 text-[11px] leading-snug ${CARVE_DIM}`}>
                  <span>
                    {f.phase === "work" ? "⛏" : "⚔"} Boots abroad — {f.kind} on {f.targetWorldName}{f.targetLabel ? ` · ${f.targetLabel}` : ""}
                    {f.phase === "work" ? ` · gleaning · about ${fmtLeft(f.msLeft)} of work left` : " · fighting now"}
                  </span>
                  {f.raidId && (
                    <button
                      type="button"
                      data-testid={`ops-goto-party-${f.raidId}`}
                      onClick={() => requestCrossingReturn({ kind: "raid", raidId: f.raidId })}
                      className="touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
                      style={stoneStyle(true)}
                    >
                      GO TO THE PARTY
                    </button>
                  )}
                </p>
                {f.raidId && (
                  <GoThereDoor state={state} dest={{ raidId: f.raidId }} idPrefix={`opsroom-fight-${f.raidId}`} onGoThere={onGoThere} />
                )}
              </div>
            ))}
            {board.battles.map((b) => (
              <p key={b.id} className="flex flex-wrap items-center gap-2 text-[11px] leading-snug">
                <span className={CARVE_DIM}>⚔ {b.zone} — {b.attackerName} ({b.attackerTroops}) vs {b.defenderName} ({b.defenderTroops}) · {b.chip} · {fmtClock(b.elapsedMs)} elapsed · {fmtClock(b.remainingMs)} left</span>
                <button
                  type="button"
                  data-testid={`ops-join-board-${b.id}`}
                  onClick={() => onEnterBattle(b.id)}
                  className="touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
                  style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)", color: "#ffe3b8" }}
                >
                  JOIN ↓
                </button>
              </p>
            ))}
            {incoming.map((a) => (
              <p key={a.raidId} className="flex flex-wrap items-center gap-2 text-[11px] leading-snug">
                <span className="text-[#f0a08a] [text-shadow:0_1px_2px_rgba(0,0,0,.9)]">
                  🚨 Incoming raid — {a.attackerNames.join(", ") || a.attackerWorldName} · {a.shipCount} ships · lands in {fmtLeft(a.landsAt - now)}
                </span>
                <button
                  type="button"
                  data-testid={`ops-respond-${a.raidId}`}
                  onClick={() => onRespondToRaid({ raidId: a.raidId, nodeName: a.targetOwnerName ?? "the colony", landsAt: a.landsAt })}
                  className="touch-manipulation px-2.5 py-0.5 text-[10px] font-bold tracking-widest"
                  style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,80,60,.5), rgba(46,10,4,.95) 75%)", color: "#ffe3b8" }}
                >
                  RESPOND
                </button>
              </p>
            ))}
            {board.count === 0 && incoming.length === 0 && (
              <p className={`text-[11px] leading-snug ${CARVE_DIM}`}>The board is clear. The launch gates stand at the rip's edge.</p>
            )}
          </div>
        </div>

        <WorldsNotice state={state} token={token} />

        {/* THE LEGEND — the Circuit's legend, carved small */}
        <div className={`px-3 pb-4 pt-1 text-[10.5px] leading-relaxed md:px-5 ${CARVE_DIM}`} data-testid="ops-legend">
          <p><b className={CARVE}>TIERS</b> — T1 foothold &lt; 0.40 · T2 strong ground 0.40–0.70 · T3 crown jewel &gt; 0.70. Tier = published importance score — never hidden math.</p>
          <p><b className={CARVE}>GROUND</b> — 🔰 the Cradle, your capital · near ground is home-protected · the rim is contestable · 🔥 the Chorus-held heart.</p>
          <p><b className={CARVE}>TRACES</b> — solid lines are roads · dashed are ruin passes · broken lines are severed traces.</p>
          <p><b className={CARVE}>WAR STATES</b> — ground reads corrupted, contested, or purified as the war leaves it.</p>
          <p><b className={CARVE}>THE SKY</b> — an eye awake (cyan) watches its ground; a dark footprint means arrivals there are invisible. The constellation resets each season — about half the eyes wake, randomized per world. Near Ring and the Cradle are sanctioned — no dishes there.</p>
          <p>The Operations room shows the world as it is. Earn-only ground — nothing here is for sale.</p>
        </div>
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

/* ============================================================================
   THE WORLD'S NOTICE — the Circuit's World segment (ContributionTab),
   folded into the basalt: your rank, the top-10, and the Hall of
   Records with its search, pokes, and full records. The same server
   fns, the same public shapes — carved, not boxed.
   ========================================================================== */
function WorldsNotice({ state, token }: { state: GameState; token: string | null }) {
  const t = useT();
  const [view, setView] = useState<ContributionView | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<ContributionRow | null>(null);
  const [recordFor, setRecordFor] = useState<string | null>(null);
  const [directory, setDirectory] = useState<RecordDirectoryRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [pokeNote, setPokeNote] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let dead = false;
    getRecordDirectoryFn({ data: { token } })
      .then((r) => { if (!dead && r && r.ok) setDirectory(r.rows ?? []); })
      .catch(() => { /* the Hall reads quiet */ });
    return () => { dead = true; };
  }, [state, token]);

  useEffect(() => {
    if (!token) return;
    let dead = false;
    getContributionFn({ data: { token } })
      .then((r) => {
        if (dead) return;
        if (r && r.signedOut) { setFailed(true); return; }
        if (r && r.ok) { setView({ me: r.me ?? null, leaders: r.leaders ?? [], total: r.total ?? 0 }); setFailed(false); }
      })
      .catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; };
  }, [state, token]);

  const doPoke = async (row: RecordDirectoryRow) => {
    if (!token) return;
    const res = await pokePlayerFn({ data: { token, targetGameId: row.colonyId } }).catch(() => null);
    if (res?.ok) {
      setPokeNote(t("presence.pokeSent", "Poked {name} — he'll hear it wherever his attention is.", { name: row.colonyName }));
    } else {
      setPokeNote(res?.error ?? t("presence.pokeFailed", "The poke didn't land — try again in a moment."));
    }
  };

  const me = view?.me ?? null;
  const rows = view?.leaders ?? [];
  const q = query.trim().toLowerCase();
  const shownDirectory = directory
    ?.map((row, i) => ({ row, rank: i + 1 }))
    .filter(({ row }) => q === "" || row.colonyName.toLowerCase().includes(q));

  return (
    <div className="px-3 pb-1 pt-2 md:px-5" data-testid="ops-worlds-notice">
      <p className={`text-xs font-bold tracking-widest ${CARVE}`}>
        {t("circuit.worldsNotice", "The World's Notice")} <span className={`font-normal normal-case tracking-normal ${CARVE_DIM}`}>— world contribution, measured objectively, never by spend or votes</span>
      </p>
      {!token || (failed && !me) ? (
        <p className={`text-xs leading-snug ${CARVE_DIM}`}>{t("circuit.ledgerQuietRetry", "The world's ledger is quiet right now — look again in a moment.")}</p>
      ) : !me ? (
        <p className={`text-xs leading-snug ${CARVE_DIM}`}>{t("circuit.ledgerReading", "Reading the world's ledger…")}</p>
      ) : (
        <p className={`text-xs leading-snug ${CARVE}`}>
          {t("circuit.yourRank", "Your rank")} <b className="text-amber-200">{t("circuit.rankLine", "#{rank} / {total} {unit}", { rank: me.rank, total: me.total, unit: me.total === 1 ? t("circuit.colonyUnit", "colony") : t("circuit.coloniesUnit", "colonies") })}</b>
          {" · "}{t("circuit.contributionScore", "Contribution score")} <b>{me.score.toLocaleString()}</b>
          <span className={`block ${CARVE_DIM}`}>{t("circuit.earnedNote", "Earned by completed explorations, deeds, Codices recovered, and research — the dent your colony has left on this world so far.")}</span>
        </p>
      )}

      {/* the top 10, carved as a roll — tap one and its record carves in place */}
      {rows.length === 0 ? (
        !failed && me ? <p className={`text-xs leading-snug ${CARVE_DIM}`}>{t("circuit.noDentYet", "No colony has left a dent yet — the first dent will be the loudest.")}</p> : null
      ) : (
        <div className="mt-1">
          {rows.map((row) => {
            const isMe = me !== null && row.rank === me.rank;
            return (
              <button
                key={row.rank}
                type="button"
                onClick={() => setSelected(selected?.colonyId === row.colonyId ? null : row)}
                aria-label={t("circuit.memberOpenLabel", "See {name}'s colony record", { name: row.colonyName })}
                className={`flex min-h-[36px] w-full touch-manipulation items-center gap-2 text-left text-xs ${isMe ? "text-amber-200" : CARVE}`}
              >
                <span className="w-8 shrink-0 text-center font-bold">{row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : `#${row.rank}`}</span>
                <span aria-hidden="true">{raceEmoji(row.race)}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{row.colonyName}{isMe ? " — You" : ""}</span>
                <span className={CARVE_DIM}>{row.score.toLocaleString()} score</span>
              </button>
            );
          })}
          {selected && (
            <div className={`mt-1 text-xs leading-relaxed ${CARVE}`} data-testid="ops-member-facts">
              <p>
                {raceEmoji(selected.race)} <b>{selected.colonyName}</b> · #{selected.rank} of {view?.total ?? 0} · score {selected.score.toLocaleString()} · Cradle level {selected.cradleLevel.toLocaleString()}
                {selected.foundedAt > 0 ? ` · founded ${new Date(selected.foundedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}` : ""}
              </p>
              <p>
                Explorations {selected.expeditions.toLocaleString()} · Deeds {selected.deeds.toLocaleString()} · Codices {selected.codices.toLocaleString()} · Research {selected.techs.toLocaleString()}
              </p>
              <p className={CARVE_DIM}>{t("circuit.memberFormula", "Score = explorations × 2 + deeds × 10 + codices + research × 5 — measured objectively, never by spend or votes.")}</p>
              <button
                type="button"
                data-testid="ops-full-record"
                onClick={() => setRecordFor(selected.colonyId)}
                className={`${STONE} mt-1`}
                style={stoneStyle()}
              >
                {t("record.fullRecord", "Full record")}
              </button>
            </div>
          )}
        </div>
      )}

      {/* THE HALL OF RECORDS — every colony on the world, in the open */}
      <p className={`mt-2 text-xs font-bold tracking-widest ${CARVE}`}>
        {t("record.hallTitle", "The Hall of Records")}
        {directory ? <span className={`ml-2 font-normal normal-case tracking-normal ${CARVE_DIM}`}>{t("record.hallCount", "{n} colonies stand on this world", { n: directory.length })}</span> : null}
      </p>
      <p className={`text-[11px] leading-snug ${CARVE_DIM}`}>{t("record.hallSub", "Every colony on this world, in the open. Deeds are public — stores never are.")}</p>
      {pokeNote && <p data-testid="ops-poke-note" className="text-xs font-semibold text-sky-200">{pokeNote}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("record.searchPlaceholder", "Search colonies by name…")}
          aria-label={t("record.searchLabel", "Search the Hall of Records")}
          className="min-h-[40px] min-w-0 flex-1 rounded-full border border-[#9a8d72]/40 bg-black/50 px-4 text-xs text-[#d8c9a8] placeholder:text-[#9a8d72]"
        />
        {state.gameId && (
          <button
            type="button"
            data-testid="ops-my-record"
            onClick={() => setRecordFor(state.gameId ?? null)}
            className={STONE}
            style={stoneStyle()}
          >
            {t("record.myRecord", "My record")}
          </button>
        )}
      </div>
      {directory === null ? (
        <p className={`text-xs leading-snug ${CARVE_DIM}`}>{t("record.loading", "Reading the record…")}</p>
      ) : directory.length === 0 ? (
        <p className={`text-xs leading-snug ${CARVE_DIM}`}>The frontier is quiet — no colonies hold ground here yet. {t("record.emptyDirectory", "No colonies stand on this world yet.")}</p>
      ) : shownDirectory && shownDirectory.length === 0 ? (
        <p className={`text-xs leading-snug ${CARVE_DIM}`}>{t("record.noMatches", "No colony matches that name.")}</p>
      ) : (
        <div>
          {shownDirectory?.map(({ row, rank }) => {
            const isMe = !!state.gameId && row.colonyId === state.gameId;
            const away = !isMe && row.presence?.unattended === true;
            return (
              <div key={row.colonyId} className="flex items-center">
                <button
                  type="button"
                  onClick={() => setRecordFor(row.colonyId)}
                  aria-label={t("circuit.memberOpenLabel", "See {name}'s colony record", { name: row.colonyName })}
                  className={`flex min-h-[36px] min-w-0 flex-1 touch-manipulation items-center gap-2 text-left text-xs ${isMe ? "text-amber-200" : CARVE}`}
                >
                  <span className="w-8 shrink-0 text-center font-bold">{rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`}</span>
                  <span aria-hidden="true">{raceEmoji(row.race)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{row.colonyName}{isMe ? " — You" : ""}</span>
                    {away && (
                      <span className="block truncate text-[11px] text-sky-300">
                        {t("presence.rowAway", "Avatar stands on {ground} — away", { ground: row.presence?.groundLabel ?? "" })}
                      </span>
                    )}
                  </span>
                  <span className={CARVE_DIM}>{row.score.toLocaleString()} score</span>
                </button>
                {away && (
                  <button
                    type="button"
                    data-testid={`ops-poke-${row.colonyId}`}
                    onClick={() => void doPoke(row)}
                    title={t("presence.pokeTitle", "Poke {name} — it reaches him wherever his attention is", { name: row.colonyName })}
                    className="ml-1 min-h-[36px] shrink-0 touch-manipulation px-3 text-xs font-semibold text-sky-200"
                    style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "rgba(56,189,248,.14)", boxShadow: "inset 0 0 8px rgba(0,0,0,.6)" }}
                  >
                    {t("presence.poke", "👉 Poke")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PlayerRecordSheet colonyId={recordFor} token={token ?? ""} onClose={() => setRecordFor(null)} />
    </div>
  );
}
