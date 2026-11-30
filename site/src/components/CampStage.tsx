// ============================================================================
// THE CAMP — the Stringing in-game (Rooms Integration foundation,
// Nov 23 2026). The colony's own ground, the twelve places standing
// on it, every place a door to its operation stage.
//
// Carried from the Lab Stringing: place positions are its coded %
// layout, including its mobile re-grid (3-across under 680px); each
// place's collage is built from the rooms' own cut-outs (Reuse Law —
// no place art was ever drawn, and none is invented here). Place
// labels ride as carved name stones under each place, not chips.
//
// STATUS LINES are REAL or absent: a place shows a line only where a
// cheap honest read of game state exists (troops at home, eyes on
// the board, beachheads standing, unread mail, the world's name).
// Everywhere else the place's name stands alone — never a fake line.
//
// PROVING GROUND: its door carries the honest not-in-yet plate (the
// checkpoint's named gap — no artwork exists to carry). The plate
// SAYS it is not in yet; that is the one sanctioned non-verb.
//
// THE BUILDINGS STAND (Nov 30 2026, Hans's strike — the camp fork
// resolves to MODELS): four places — Command (the Cradle), Barracks,
// Forge, Shipyard — stand as their cooked structure GLBs through
// ModelStage3D, the place's art as the loading / failure face, the
// tap still opening the room. The other eight places have no matching
// structure GLB in the cook set and keep their figures this pass.
//
// THE TOUR: the officer walks the camp in the Stringing's order,
// stop to stop, at the Stringing's coded officer anchors. GO THROUGH
// THE DOOR enters the lit place's stage; LEAVE parks the tour where
// it stands and RETURN resumes it — the framework's leave/return
// shape, worked by the officer figure himself, not a card.
// ============================================================================
import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { GameState } from "../game/types";
import type { Tab } from "../game/nav-slots";
import { ROOM_SHARED_ART, ROOM_TROOP_CUTS, roomSkinUrl, type RoomTroopKind } from "../game/rooms-art";
import TroopFigure from "./TroopFigure";
import ModelStage3D from "./ModelStage3D";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { unreadCount } from "../game/mailbox";

export interface CampPlace {
  id: string;
  name: string;
  tab: Tab | "proving-plate" | "mail";
  art: string;
  /** Set where the door's figure is a TROOP (Race-Fit interim, Nov
   *  24 2026): the figure resolves per race through TroopFigure,
   *  with `art` as the Draconian stand. Officer figures at the
   *  doors (Azazel-3, Vesper, Semira, Enki) carry NO troopKind —
   *  they are named post-holders and stand untouched by design. */
  troopKind?: RoomTroopKind;
  /** Set where the place's BUILDING stands as its cooked 3D model
   *  (Nov 30 2026, Hans's strike — the camp fork resolves to MODELS):
   *  the structure GLB (game pick, public/art/structures/) stands at
   *  the place through ModelStage3D, with `art` as its loading /
   *  failure face. A place with no matching structure GLB carries no
   *  model and keeps its figure — named in the build checkpoint. */
  model?: string;
  /** desktop % layout (the Stringing's coded positions) */
  left: number; top: number; width: number;
  /** mobile re-grid % (the Stringing's media query) */
  mLeft: number; mTop: number;
  /** the officer's anchor at this stop (Stringing STOPS ox/oy, oxm/oym) */
  ox: number; oy: number; oxm: number; oym: number;
  tourLine: string;
}

export const CAMP_PLACES: readonly CampPlace[] = [
  { id: "satellite", name: "Satellite", tab: "room-operations", art: ROOM_SHARED_ART.vesper, left: 0.5, top: 11, width: 17.5, mLeft: 1.5, mTop: 2.5, ox: 14.5, oy: 15, oxm: 27, oym: 4, tourLine: "Look up. The eyes are already up there, riding their tracks over the Operations room's torn globe — the sky folded into the room that runs the ground war. This post opens Operations, where an eye is called to named ground and the coverage reads off the sites themselves." },
  { id: "command", name: "Command Center", tab: "room-command", art: ROOM_SHARED_ART.planetOrbit, model: "/art/structures/cradle.glb", left: 33, top: 8.5, width: 26, mLeft: 34.5, mTop: 2.5, ox: 60.5, oy: 12.5, oxm: 62, oym: 4, tourLine: "Start where every order starts, Commander — the chair. The Globe turns over this table: the holdings of the sealed system, administered from right here." },
  { id: "ship-cockpit", name: "Ship Cockpit", tab: "room-ship", art: ROOM_SHARED_ART.officer, left: 79.5, top: 9.5, width: 20, mLeft: 67.5, mTop: 2.5, ox: 75.5, oy: 14, oxm: 59, oym: 4, tourLine: "This is her heart — the ship's own cockpit. Stick, throttle, turret, the works. When you fly, you fly from a post, not a menu." },
  { id: "radar", name: "Radar", tab: "room-radar", art: ROOM_SHARED_ART.semira, left: 0.5, top: 39, width: 16.5, mLeft: 1.5, mTop: 26.5, ox: 13.5, oy: 43, oxm: 27, oym: 29, tourLine: "Semira's watch. You drop your radar posts by hand where you want your eyes. Anything crossing your ring raises a knock — presence and bearing, never a count." },
  { id: "barracks", name: "Barracks", tab: "room-barracks", art: "/art/rooms/barracks/warden-front.webp", troopKind: "warden", model: "/art/structures/barracks.glb", left: 19, top: 32, width: 21.5, mLeft: 34.5, mTop: 26.5, ox: 36.5, oy: 36, oxm: 58, oym: 29, tourLine: "Your troops don't live in a list — they live in the Cave, down in the rock. The Bulge Room and the Armory stand inside with them." },
  { id: "operations", name: "Operations", tab: "room-operations", art: ROOM_SHARED_ART.planetOrbit, left: 42.5, top: 37.5, width: 22, mLeft: 67.5, mTop: 26.5, ox: 37.5, oy: 39, oxm: 58, oym: 54, tourLine: "The globe peeled away — clawed open the Draconian way — and the Circuit alive in the wound, your own skins standing at their sites. Tap JOIN and you float down into it." },
  { id: "forge", name: "Forge", tab: "room-forge", art: "/art/rooms/forge/forge-skin.webp", model: "/art/structures/forge.glb", left: 65, top: 31, width: 19, mLeft: 1.5, mTop: 50.5, ox: 61.5, oy: 35, oxm: 59, oym: 29, tourLine: "Hear that? That's the Forge, and its fires never go out. What's worn gets mended here, what's broken gets made new." },
  { id: "shipyard", name: "Shipyard", tab: "room-shipyard", art: "/art/rooms/shipyard/shipyard-skin.webp", model: "/art/structures/ship-factory.glb", left: 84.5, top: 37, width: 15.5, mLeft: 34.5, mTop: 50.5, ox: 80.5, oy: 41, oxm: 27, oym: 53, tourLine: "The gantry. Ships are born under that beam — walk up to one and touch her: she spins under your hand, front to back." },
  { id: "proving", name: "Proving Ground", tab: "proving-plate", art: ROOM_TROOP_CUTS.thunder, troopKind: "thunder", left: 1.5, top: 69, width: 20, mLeft: 67.5, mTop: 50.5, ox: 18, oy: 73, oxm: 27, oym: 77, tourLine: "The range. Every gun in this camp earns its name here first — proven on these stakes before a single one is trusted on the field." },
  { id: "formation", name: "Formation", tab: "room-formation", art: ROOM_TROOP_CUTS.longeye, troopKind: "longeye", left: 24.5, top: 63, width: 24.5, mLeft: 1.5, mTop: 74.5, ox: 44, oy: 67, oxm: 58, oym: 78, tourLine: "The Quick Flick Field. No plates off a board — you flick your squads onto the ground with a finger and the arrangement IS the formation." },
  { id: "beachhead", name: "Beachhead", tab: "room-beachhead", art: ROOM_SHARED_ART.enki, left: 51.5, top: 65, width: 24.5, mLeft: 34.5, mTop: 74.5, ox: 48, oy: 69, oxm: 59, oym: 53, tourLine: "Enki's ground. You stage squads and load crates by hand, name your ground, and the embarkation ships out under the command ship's shadow." },
  { id: "buggy", name: "Buggy Cockpit", tab: "room-buggy", art: ROOM_SHARED_ART.doomBuggy, left: 78.5, top: 67, width: 21, mLeft: 67.5, mTop: 74.5, ox: 74.5, oy: 71, oxm: 59, oym: 77, tourLine: "The Doom Buggy, under her shelter. When you JOIN a fight from Operations, you can float down with your buggy under you — and this is the seat you'll land in." },
];

/** The Tour's order — the Stringing's fixed stop order. */
/** The standing race's adjective for the tour's one race-named
 *  sentence — "clawed open the {race} way" (Race-Fit interim, Nov
 *  24 2026). The id-derived fallback (capitalize, drop the trailing
 *  plural) covers any race the map has not met. */
const RACE_WAY: Record<string, string> = {
  draconians: "Draconian",
  watchers: "Watcher",
  grays: "Gray",
  nephilim: "Nephilim",
  anunnaki: "Anunnaki",
  ashtar: "Ashtar",
};

export const CAMP_TOUR_ORDER: readonly string[] = [
  "command", "barracks", "forge", "shipyard", "ship-cockpit", "buggy",
  "proving", "formation", "radar", "satellite", "beachhead", "operations",
];

function placeStatus(state: GameState, id: string): string | null {
  switch (id) {
    case "command":
      return WORLD_CONFIG_PUBLIC.worldName;
    case "barracks": {
      const cohorts = state.troops?.home.roster.cohorts ?? [];
      if (!state.troops) return null;
      const n = cohorts.reduce((s, c) => s + c.count, 0);
      return `${n} troops at home`;
    }
    case "satellite": {
      const stages = state.satellites?.stages ?? {};
      const awake = Object.values(stages).filter((s) => s > 0).length;
      return `${awake} eyes awake`;
    }
    case "beachhead":
      return state.beachheads ? `${state.beachheads.length} standing` : null;
    default:
      return null;
  }
}

export default function CampStage({
  state,
  onEnter,
  onOpenMailbox,
  onClose,
}: {
  state: GameState;
  onEnter: (tab: Tab) => void;
  /** Bulge / Battle Reports — rides under Barracks, lives in the Mail */
  onOpenMailbox: () => void;
  onClose: () => void;
}) {
  const [provingPlate, setProvingPlate] = useState(false);
  const [tourIdx, setTourIdx] = useState<number | null>(null);
  const [tourParked, setTourParked] = useState(false);
  const unread = useMemo(() => {
    try { return unreadCount(state); } catch { return 0; }
  }, [state]);

  const tourPlace = tourIdx != null ? CAMP_PLACES.find((p) => p.id === CAMP_TOUR_ORDER[tourIdx]) ?? null : null;

  // RACE-FIT (interim, Nov 24 2026): the camp stands on the standing
  // race. The ground resolves through the room seam's cradle family
  // (Draconians resolve to the shared colony ground — unchanged);
  // the troop figures at the doors resolve per race; and the
  // Operations tour line names the standing race's own way.
  // ground-art's WORLD_ART is NOT touched — it holds only the
  // draconians entry by design (the c225dac warning).
  const campRace = (state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const campGround = roomSkinUrl("camp", campRace) ?? ROOM_SHARED_ART.colonyGround;
  // RACE-FIT (Nov 29 2026, Hans's live report — "the camp still has
  // draconian skins in it as far as the artwork goes"): three door
  // figures in CAMP_PLACES hardcode the DRACONIAN Lab art for every
  // race — the Forge place stands on the Lab forge painting, the
  // Shipyard place on the Lab shipyard painting, the Buggy place on
  // the shared doom-buggy cut (the Draconian machine). They resolve
  // per race here, through the same families the rooms themselves
  // use: Forge → the race's own forge family, Shipyard → the race's
  // own cradle family (its rooms-art fallback), Buggy → the race's
  // own buggy front cut. Draconians keep the Lab art — their true
  // skin. (No per-race Forge/Shipyard room painting exists for any
  // other race yet — the family skin is the labelled holding skin
  // those rooms already stand on.)
  const placeArt = (p: CampPlace): string => {
    if (!campRace || campRace === "draconians") return p.art;
    if (p.id === "forge") return roomSkinUrl("forge", campRace) ?? p.art;
    if (p.id === "shipyard") return roomSkinUrl("shipyard", campRace) ?? p.art;
    if (p.id === "buggy") return `/art/vehicles/buggy-${campRace}-front.webp`;
    return p.art;
  };
  const raceWay = RACE_WAY[campRace]
    ?? (campRace ? campRace.charAt(0).toUpperCase() + campRace.slice(1).replace(/s$/, "") : "Draconian");

  const openPlace = (p: CampPlace) => {
    if (p.tab === "proving-plate") { setProvingPlate(true); return; }
    if (p.tab === "mail") { onOpenMailbox(); return; }
    onEnter(p.tab);
  };

  return (
    <div className="flex h-screen flex-col bg-[#070910] text-gray-200" style={{ height: "100dvh" }} data-testid="camp-stage">
      <style>{`
        @media (max-width: 680px) {
          .camp-place { left: var(--ml) !important; top: var(--mt) !important; width: 31% !important; }
          .camp-officer { left: var(--oml) !important; top: var(--omt) !important; }
        }
      `}</style>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surf-1 px-2 md:px-3">
        <button type="button" onClick={onClose} aria-label="Return to the Cradle" title="Return to the Cradle"
          className="flex h-11 min-w-11 flex-none items-center justify-center gap-1.5 rounded-full px-3 text-text-2 hover:bg-white/10">
          <span aria-hidden="true">◀</span>
          <span className="hidden text-sm font-medium md:inline">Cradle</span>
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight text-text-1">THE CAMP</h1>
          <p className="truncate text-sm leading-tight text-text-3">Twelve places, one ground — tap a place to go through its door</p>
        </div>
        <button type="button" data-testid="camp-tour-start"
          onClick={() => { if (tourParked) { setTourParked(false); } else { setTourIdx(0); } }}
          className="ms-auto flex-none rounded-full border border-amber-300/40 px-3 py-2 text-sm font-medium text-amber-100 hover:bg-amber-300/10">
          {tourParked ? "Return to the Tour" : tourIdx == null ? "Walk the Camp — the Tour" : "The Tour is walking"}
        </button>
      </header>

      <div className="relative min-h-0 w-full flex-1 overflow-hidden">
        <img src={campGround} alt="" aria-hidden="true" draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover" />

        {CAMP_PLACES.map((p) => {
          const status = placeStatus(state, p.id);
          const art = placeArt(p);
          const lit = tourPlace?.id === p.id && !tourParked;
          return (
            <div key={p.id} className="camp-place absolute"
              style={{ left: `${p.left}%`, top: `${p.top}%`, width: `${p.width}%`, "--ml": `${p.mLeft}%`, "--mt": `${p.mTop}%` } as CSSProperties}>
              <button type="button" onClick={() => openPlace(p)} data-testid={`camp-place-${p.id}`}
                aria-label={p.id === "proving" ? `${p.name} — not in yet` : `Enter ${p.name}`}
                className="block w-full touch-manipulation bg-transparent focus-visible:outline-none active:translate-y-0.5">
                <span className="relative block">
                  {lit ? <span aria-hidden="true" className="absolute -inset-2 rounded-[50%] border-2 border-amber-300/80" style={{ boxShadow: "0 0 22px rgba(255,170,60,.55)" }} /> : null}
                  {p.model ? (
                    <ModelStage3D modelUrl={p.model} facing={0} fallbackSrc={art} alt=""
                      className="mx-auto block w-full max-w-full"
                      style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,.6))" }} />
                  ) : p.troopKind ? (
                    <TroopFigure kind={p.troopKind} raceId={campRace} draconianSrc={p.art}
                      className="mx-auto block max-h-[22vh] w-auto max-w-full object-contain"
                      style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,.6))" }} />
                  ) : (
                    <img src={art} alt="" aria-hidden="true" draggable={false}
                      className="mx-auto block max-h-[22vh] w-auto max-w-full object-contain"
                      style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,.6))", borderRadius: art.endsWith("planet-orbit.webp") || art.includes("forge-skin") || art.includes("shipyard-skin") || art.endsWith("-skin.webp") ? "50%" : undefined }} />
                  )}
                </span>
                <span className="mt-1 block text-center text-[13px] font-semibold uppercase tracking-wider text-amber-50" style={{ textShadow: "0 2px 6px rgba(0,0,0,.95)" }}>{p.name}</span>
                {status ? <span className="block text-center text-[11px] uppercase tracking-wide text-white/75" style={{ textShadow: "0 1px 5px rgba(0,0,0,.95)" }}>{status}</span> : null}
              </button>
              {p.id === "barracks" ? (
                <button type="button" onClick={onOpenMailbox} data-testid="camp-subdoor-bulge"
                  className="mx-auto mt-0.5 block bg-transparent text-center text-[11px] uppercase tracking-wide text-sky-200/90 underline decoration-dotted underline-offset-4 hover:text-sky-100">
                  ↳ Bulge · Battle Reports{unread > 0 ? ` · ${unread} unread` : ""}
                </button>
              ) : null}
            </div>
          );
        })}

        {/* the officer — stands at Command, walks the Tour */}
        <img src={ROOM_SHARED_ART.officer} alt={tourPlace ? `The officer, walking the Tour — now at ${tourPlace.name}` : "The officer, standing at the Command Center"}
          data-testid="camp-officer"
          className="camp-officer pointer-events-none absolute w-[7%] min-w-8 transition-all duration-700"
          style={{
            left: `${tourPlace && !tourParked ? tourPlace.ox : 60.5}%`,
            top: `${tourPlace && !tourParked ? tourPlace.oy : 12.5}%`,
            "--oml": `${tourPlace && !tourParked ? tourPlace.oxm : 62}%`,
            "--omt": `${tourPlace && !tourParked ? tourPlace.oym : 4}%`,
            filter: "drop-shadow(0 5px 6px rgba(0,0,0,.55))",
          } as CSSProperties} />

        {tourPlace && !tourParked ? (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-4 pb-4 pt-10" data-testid="camp-tour-bar">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-200">The Tour · Stop {(tourIdx ?? 0) + 1} of {CAMP_TOUR_ORDER.length} — {tourPlace.name}</p>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/90">{tourPlace.id === "operations" ? tourPlace.tourLine.replace("the Draconian way", `the ${raceWay} way`) : tourPlace.tourLine}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={tourIdx === 0} onClick={() => setTourIdx((i) => Math.max(0, (i ?? 0) - 1))}
                className="rounded-full border border-white/25 px-3 py-2 text-sm text-white/85 disabled:opacity-40">← Back</button>
              <button type="button" onClick={() => openPlace(tourPlace)}
                className="rounded-full border border-amber-300/50 px-3 py-2 text-sm font-medium text-amber-100">Go through the door →</button>
              <button type="button" onClick={() => {
                  if (tourIdx != null && tourIdx + 1 >= CAMP_TOUR_ORDER.length) { setTourIdx(null); setTourParked(false); }
                  else setTourIdx((i) => (i ?? 0) + 1);
                }}
                className="rounded-full bg-amber-400/90 px-3 py-2 text-sm font-semibold text-black">
                {tourIdx != null && tourIdx + 1 >= CAMP_TOUR_ORDER.length ? "Finish the Tour ✓" : "Next place →"}
              </button>
              <button type="button" onClick={() => setTourParked(true)}
                className="rounded-full border border-white/25 px-3 py-2 text-sm text-white/85">Leave the Tour</button>
            </div>
          </div>
        ) : null}

        {provingPlate ? (
          <button type="button" data-testid="camp-proving-plate" aria-label="The Proving Ground is not in yet — tap to close this plate"
            onClick={() => setProvingPlate(false)}
            className="absolute inset-0 flex items-center justify-center bg-black/60 px-6">
            <span className="max-w-md text-center text-base leading-relaxed text-amber-100" style={{ textShadow: "0 2px 10px rgba(0,0,0,.9)" }}>
              The Proving Ground is not in yet. Its skin was never drawn — the Lab piece was a capacity instrument, not a room — so its place stands here with this plate until the artwork exists. Every other door in the camp opens.
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
