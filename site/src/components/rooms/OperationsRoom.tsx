// OPERATIONS — operation 12 (Rooms Integration, Nov 23 2026).
// The Circuit folded into the torn globe, per the checkpoint mapping:
// the planet (shared planet-orbit) peeled open, the dark ground inside
// the rip, and the REAL Circuit standing at its sites in the tear.
// NO SQUARES: sites are their skins standing in the rip; facts are
// carved on the basalt strip under the planet; launch doors are gates
// at the rip's edge; RALLY is a flag planted on the site; JOIN is a
// door standing IN the tear at the fighting site.
//
//   THE SITES — the same atlas the Circuit stage draws
//     (generateAtlas, seeded per world+race exactly as CircuitPage
//     builds it — one Circuit, no forked state). Positions ride the
//     atlas' own coordinates, normalised into the rip. Satellite
//     coverage is the game's real coverage (satellites.ts
//     coveredNodeIds + satelliteStage): covered sites stand under a
//     cyan wash with their eye overhead; dark sites stand dimmed —
//     dark ground is information.
//   TAP A SITE → its facts carved on the basalt strip: phase (teams
//     out / battle standing / quiet), the skins on site (expedition
//     teams with their return clocks; battle forces both ways),
//     coverage, and the site's expirations.
//   LAUNCH GATES at the rip's edge — GROUND SITE / EXPLORATION / RAID —
//     open the launch face worked into the rip: the destination is
//     named by tapping a site in the tear, the force is read from the
//     player's real skins, coverage at the destination reads live.
//       · EXPLORATION fires launchFn — the same verb CircuitPage's
//         launch pad fires, scientists picked on carved stones.
//       · GROUND SITE walks to the Circuit stage focused on that
//         site (openCircuitForSite) — the site's own ground door and
//         full sheet stand there; this room does not fake a second
//         ground entry.
//       · RAID reads the real raid parties (state.worldMap.raids):
//         FORM A PARTY fires createRaidFn; a party whose target is
//         set fires launchRaidFn from its stone; targeting itself
//         lives on the World raid desk (targets are colonies on
//         other worlds, picked on the globe) — the desk gate walks
//         there. No target is ever invented here.
//   RALLY — plant the flag on the selected site → rallyCreateFn, the
//     real rally verb (chorus-site for the heart, defense-point for
//     the rest; the flag reads back from openRallies — the same book
//     the Rally surfaces read).
//   JOIN — a battle standing at a site raises its JOIN door IN THE
//     TEAR at that site (rendered last, above every layer — the Lab
//     file's site door was lost to render order; that defect is not
//     re-created here), and every battle on the basalt board carries
//     its door too. Both fire the existing battle-join crossing:
//     requestBattleEntry + the Battles tab (battle-entry.ts) — the
//     crossing that exists. The float-down camera crossing does not
//     exist in the game and is named as a gap in the checkpoint; this
//     room does not pretend otherwise.
//   THE BOARD — opsBoard(state, now), the Operations Board's own
//     derivation (counts, never caps): YOU first, then crossings in
//     flight with their landing clocks, boots abroad, battles
//     running, incoming raids with the RESPOND door (the klaxon's
//     own respond flow), and every expedition out with its return
//     clock — nothing CircuitPage / OperationsBoard carry is lost.
//   The Lab's rehearsal driver (ADVANCE / REINFORCE / END) does NOT
//     cross: operations here advance by the live war, not buttons.
import { useMemo, useState } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import { generateAtlas } from "../../game/map";
import { islandPos } from "../../game/circuit-island-map";
import { getZone } from "../../game/zones";
import { coveredNodeIds, satelliteStage } from "../../game/satellites";
import { opsBoard } from "../../game/ops-board";
import { activeBattles } from "../../game/battles-window";
import { openRallies, type Rally } from "../../game/war/rallies";
import { allianceOf } from "../../game/war/alliances";
import { useT } from "../i18n/I18n";
import { presenceStandLine } from "../../game/presence";
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";
import { ROOM_SHARED_ART, ROOM_TROOP_CUTS, type RoomTroopKind } from "../../game/rooms-art";

type LaunchMode = "ground" | "explore" | "raid";

const TROOP_BY_KIND: Record<string, RoomTroopKind[]> = {
  heart: ["thunder"],
  rim: ["reaver", "longeye"],
  near: ["warden", "bulwark"],
  cradle: ["warden"],
};

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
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

export default function OperationsRoom({
  state,
  now,
  raceId,
  onLeave,
  onNavigate,
  onEnterBattle,
  onLaunchExpedition,
  onOpenCircuitSite,
  onFormRaid,
  onLaunchRaid,
  onRallySite,
  onRespondToRaid,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  /** the battle-join crossing that exists (battle-entry.ts) */
  onEnterBattle: (battleId: string) => void;
  /** launchFn — the Circuit launch pad's own verb */
  onLaunchExpedition: (zoneId: string, scientists: number) => void;
  /** walk to the Circuit stage focused on this site (its ground door stands there) */
  onOpenCircuitSite: (zoneId: string) => void;
  onFormRaid: () => void;
  onLaunchRaid: (raidId: string) => void;
  onRallySite: (input: { name: string; zoneId: string; heart: boolean }) => void;
  onRespondToRaid: (input: { raidId: string; nodeName: string; landsAt: number }) => void;
}) {
  const [selId, setSelId] = useState<string | null>(null);
  const [launchMode, setLaunchMode] = useState<LaunchMode | null>(null);
  const [scientists, setScientists] = useState(1);
  const [officerLine, setOfficerLine] = useState<string | null>(null);
  const t = useT();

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

  const sel = atlas.nodes.find((n) => n.id === selId) ?? null;
  const selZone = sel?.zoneId ? getZone(sel.zoneId) : null;
  const selExps = sel?.zoneId
    ? state.expeditions.filter((e) => e.zoneId === sel.zoneId && e.status === "out")
    : [];
  const selBattles = sel?.zoneId ? battles.filter((b) => b.zoneId === sel.zoneId) : [];
  const selRally: Rally | undefined = sel?.zoneId
    ? rallies.find((r) => r.target.zoneId === sel.zoneId)
    : undefined;
  const selCovered = sel ? covered.has(sel.id) : false;
  const selEyeStage = sel ? satelliteStage(state, sel.id) : 0;

  const raids = state.worldMap?.raids ?? [];
  const liveRaids = raids.filter((r) => r.status !== "done");
  const incoming = (state.worldMap?.incomingRaids ?? []).filter((a) => !a.resolved);
  const expsOut = state.expeditions.filter((e) => e.status === "out");
  const maxSci = Math.max(1, state.scientists);
  const sci = Math.min(scientists, maxSci);

  const youLine =
    board.you.kind === "crossing"
      ? `YOU — mid-crossing, bound for ${board.you.toWorldName}`
      : board.you.kind === "stand"
        ? `YOU — ${presenceStandLine(board.you.view, t) ?? "in the field"}`
        : `YOU — home at ${board.you.colonyName}, ${board.you.worldName}`;

  const openGate = (mode: LaunchMode) => {
    setLaunchMode((m) => (m === mode ? null : mode));
    setOfficerLine(null);
  };

  return (
    <OperationsRoomShell
      room="operations"
      raceId={raceId}
      title="Operations"
      sub="The Circuit, the ground arm — the globe peeled open"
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

        {/* the eyes overhead — one glyph per covered node, the game's real coverage */}
        <div className="pointer-events-none absolute inset-x-6 top-1 flex items-start justify-between" aria-hidden="true">
          {[...covered].slice(0, 6).map((id) => (
            <img key={id} src="/art/satellite/satellite.webp" alt="" draggable={false} className="w-8 opacity-80 md:w-10" style={{ filter: "drop-shadow(0 0 6px rgba(56,214,255,.5))" }} />
          ))}
        </div>

        {/* THE SITES — standing in the tear as their skins */}
        {placed.map(({ node, x, y }) => {
          const isSel = node.id === selId;
          const isCovered = covered.has(node.id);
          const battle = node.zoneId ? battles.find((b) => b.zoneId === node.zoneId) : undefined;
          const expHere = node.zoneId ? expsOut.some((e) => e.zoneId === node.zoneId) : false;
          const cuts = TROOP_BY_KIND[node.kind] ?? TROOP_BY_KIND.near;
          const cut = cuts[hashStr(node.id) % cuts.length];
          return (
            <div
              key={node.id}
              className="absolute"
              style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-88%)", width: "11%", zIndex: isSel ? 6 : 3 }}
            >
              {isCovered && (
                <div aria-hidden="true" className="absolute left-1/2 top-[62%] h-16 w-24 -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(ellipse at center, rgba(56,214,255,.28), transparent 70%)" }} />
              )}
              <button
                type="button"
                aria-label={`Site ${node.name}${battle ? " — battle standing" : ""}${isCovered ? " — covered" : " — dark"}`}
                title={node.name}
                data-testid={`ops-site-${node.id}`}
                onClick={() => { setSelId(node.id); setOfficerLine(null); }}
                className="relative block w-full touch-manipulation focus-visible:outline-none"
              >
                {node.kind === "cradle" ? (
                  <img src={ROOM_SHARED_ART.doomBuggy} alt="" draggable={false} className="mx-auto w-full" style={{ opacity: isCovered ? 1 : 0.6, filter: isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : battle ? "drop-shadow(0 0 10px rgba(239,68,68,.8))" : undefined }} />
                ) : (
                  <img src={ROOM_TROOP_CUTS[cut]} alt="" draggable={false} className="mx-auto max-h-24 w-auto" style={{ height: "9vh", opacity: isCovered ? 1 : 0.55, filter: isSel ? "drop-shadow(0 0 10px rgba(255,150,60,.85))" : battle ? "drop-shadow(0 0 10px rgba(239,68,68,.8))" : "drop-shadow(0 2px 4px rgba(0,0,0,.8))" }} />
                )}
                <span
                  aria-hidden="true"
                  className="mx-auto mt-0.5 block h-2.5 w-2.5 rounded-full"
                  style={{
                    background: battle ? "#ef4444" : isSel ? "#ff963c" : isCovered ? "#38d6ff" : "#5a5142",
                    boxShadow: battle ? "0 0 10px rgba(239,68,68,.9)" : isCovered ? "0 0 8px rgba(56,214,255,.7)" : undefined,
                  }}
                />
                <span className={`block truncate text-center text-[10px] font-semibold leading-tight md:text-xs ${CARVE}`}>{node.name}</span>
                {(battle || expHere) && (
                  <span className={`block text-center text-[9px] leading-tight md:text-[10px] ${CARVE_DIM}`}>
                    {battle ? "⚔ battle standing" : "team out"}
                  </span>
                )}
              </button>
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
                <span aria-hidden="true" className="absolute -left-2 top-0 text-lg" style={{ filter: "drop-shadow(0 0 6px rgba(255,217,168,.8))" }}>⚑</span>
              )}
            </div>
          );
        })}

        {/* the officer at the rip's edge — tap him for the board's word */}
        <button
          type="button"
          aria-label="The officer — the board's word"
          title="The officer"
          data-testid="ops-officer"
          onClick={() => setOfficerLine(
            board.count === 0
              ? "Azazel-3: The tear is quiet, commander. Nothing moving, nothing burning. A good hour to launch."
              : `Azazel-3: ${board.count} operation${board.count === 1 ? "" : "s"} on the board — ${board.crossings.length} crossing, ${board.fights.length} fighting abroad, ${board.battles.length} battle${board.battles.length === 1 ? "" : "s"} standing. The doors are in the tear and on the basalt.`,
          )}
          className="absolute bottom-[13%] left-[1%] z-[7] w-[9%] touch-manipulation focus-visible:outline-none"
        >
          <img src={ROOM_SHARED_ART.officer} alt="" draggable={false} className="w-full" style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,.85))" }} />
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
          <div className="px-5 py-3 md:px-8">
            <p className={`text-center text-xs font-bold tracking-widest ${CARVE}`}>
              {launchMode === "ground" ? "GROUND SITE" : launchMode === "explore" ? "EXPLORATION" : "RAID"}
              {" — "}destination:{" "}
              <span className="text-[#ffd9a8]">{launchMode === "raid" ? "a colony on the World globe" : sel ? sel.name : "tap a site in the tear"}</span>
            </p>

            {launchMode === "explore" && (
              <div className="mt-2 flex flex-col items-center gap-2">
                <p className={`text-center text-xs ${CARVE_DIM}`}>
                  {sel ? (selCovered ? `Coverage at ${sel.name}: an eye is awake (stage ${selEyeStage}).` : `${sel.name} stands dark — no eye over it.`) : "Name the ground by tapping its site in the tear."}
                </p>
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
                <button
                  type="button"
                  data-testid="ops-launch-fire"
                  disabled={!sel?.zoneId}
                  onClick={() => { if (sel?.zoneId) { onLaunchExpedition(sel.zoneId, sci); setLaunchMode(null); } }}
                  className="touch-manipulation px-5 py-2 text-sm font-bold tracking-widest disabled:opacity-40"
                  style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)", color: "#ffe3b8", boxShadow: "0 0 16px rgba(255,138,60,.45)" }}
                >
                  LAUNCH THE TEAM
                </button>
              </div>
            )}

            {launchMode === "ground" && (
              <div className="mt-2 flex flex-col items-center gap-2">
                <p className={`text-center text-xs ${CARVE_DIM}`}>
                  {sel
                    ? selExps.length > 0
                      ? `Your team is on ${sel.name} — back in ${fmtLeft(selExps[0].startedAt + selExps[0].durationMs - now)}.`
                      : `The Circuit stage holds ${sel.name}'s full sheet and its ground door — walk there and step onto the site itself.`
                    : "Name the ground by tapping its site in the tear."}
                </p>
                <button
                  type="button"
                  data-testid="ops-ground-door"
                  disabled={!sel?.zoneId}
                  onClick={() => { if (sel?.zoneId) onOpenCircuitSite(sel.zoneId); }}
                  className="touch-manipulation px-5 py-2 text-sm font-bold tracking-widest disabled:opacity-40"
                  style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.5), rgba(46,20,4,.95) 75%)", color: "#ffe3b8", boxShadow: "0 0 16px rgba(255,138,60,.45)" }}
                >
                  TO THE SITE ON THE CIRCUIT
                </button>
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
                    className="touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                    style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(120,90,50,.4), rgba(20,12,6,.95) 75%)", color: "#ffd9a8", boxShadow: "inset 0 0 10px rgba(0,0,0,.7)" }}
                  >
                    FORM A RAID PARTY
                  </button>
                  <button
                    type="button"
                    data-testid="ops-raid-desk"
                    onClick={() => onNavigate("world")}
                    className="touch-manipulation px-4 py-1.5 text-xs font-bold tracking-widest"
                    style={{ borderRadius: "50% 50% 46% 54% / 60% 60% 40% 40%", background: "radial-gradient(ellipse at 50% 30%, rgba(120,90,50,.4), rgba(20,12,6,.95) 75%)", color: "#ffd9a8", boxShadow: "inset 0 0 10px rgba(0,0,0,.7)" }}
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

      {/* ============ THE BASALT STRIP — facts carved under the planet ============ */}
      <div
        className="absolute inset-x-0 bottom-0 z-[5] overflow-y-auto"
        style={{ height: "27%", background: "linear-gradient(180deg, rgba(24,19,13,0), rgba(16,12,8,.96) 22%)" }}
        data-testid="ops-basalt"
      >
        <div className="grid gap-2 px-3 pb-3 pt-4 md:grid-cols-2 md:px-5">
          {/* the selected site, carved */}
          <div>
            {officerLine ? (
              <p className={`text-sm leading-snug ${CARVE}`}>{officerLine}</p>
            ) : sel ? (
              <>
                <p className={`text-sm font-bold leading-snug ${CARVE}`}>
                  {sel.name}
                  <span className={`ml-2 text-xs font-normal ${CARVE_DIM}`}>
                    {sel.kind === "heart" ? "the Chorus heart" : sel.kind === "cradle" ? "your Cradle" : sel.kind === "rim" ? "rim territory" : "near ground"}
                    {selZone ? ` · ${selZone.name}` : ""}
                  </span>
                </p>
                <p className={`text-xs leading-snug ${CARVE_DIM}`}>
                  {selCovered ? `Covered — an eye is awake over it (satellite stage ${selEyeStage}).` : "Dark — no satellite eye over this ground. What moves there, moves unseen."}
                </p>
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
              </>
            ) : (
              <p className={`text-sm leading-snug ${CARVE_DIM}`}>Tap a site standing in the tear — its facts carve here.</p>
            )}
            {expsOut.length > 0 && (
              <p className={`mt-1 text-[11px] leading-snug ${CARVE_DIM}`}>
                Teams out: {expsOut.map((e) => `${e.label} (${fmtLeft(e.startedAt + e.durationMs - now)})`).join(" · ")}
              </p>
            )}
          </div>

          {/* THE BOARD — the Operations Board's own count, carved */}
          <div data-testid="ops-board">
            <p className={`text-xs font-bold leading-snug ${CARVE}`}>{youLine}</p>
            <p className={`text-[11px] leading-snug ${CARVE_DIM}`}>
              {board.count} operation{board.count === 1 ? "" : "s"} running — counted, never capped.
            </p>
            {board.crossings.map((c) => (
              <p key={c.id} className={`text-[11px] leading-snug ${CARVE_DIM}`}>
                ✦ {c.kind === "solo" ? "Your crossing" : c.kind === "rally" ? `Rally — ${c.rallyName ?? ""}` : c.purpose === "glean" ? "Glean party" : "Raid party"} → {c.targetLabel ?? c.toName} · lands in {fmtLeft(c.msLeft)}
              </p>
            ))}
            {board.fights.map((f) => (
              <p key={f.key} className={`text-[11px] leading-snug ${CARVE_DIM}`}>
                ⚔ Boots abroad — {f.kind} on {f.targetWorldName}{f.targetLabel ? ` · ${f.targetLabel}` : ""} · fighting now
              </p>
            ))}
            {board.battles.map((b) => (
              <p key={b.id} className="flex flex-wrap items-center gap-2 text-[11px] leading-snug">
                <span className={CARVE_DIM}>⚔ {b.zone} — {b.attackerName} ({b.attackerTroops}) vs {b.defenderName} ({b.defenderTroops}) · {b.chip}</span>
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
      </div>

      <style>{`
        @keyframes opsSweep { 0% { left: -33%; } 100% { left: 100%; } }
        .ops-sweep { animation: opsSweep 9s linear infinite; }
      `}</style>
    </OperationsRoomShell>
  );
}
