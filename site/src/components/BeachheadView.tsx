// BEACHHEAD VIEW — THE WIDE PICTURE (design/beachhead.md §1, owner
// Oct 13 2026). The big scroll-over battlefield screen: the commander
// pans a miles-long front, reads both lines' weak spots at a glance, and
// commands FROM the wide view — garrison, assault, relieve, withdraw —
// through the same server-judged order surface the model owns
// (war/beachheads.ts).
//
// EQUAL ACCESS (§1, locked): every player gets the whole-beachhead view.
// Nothing here gates by rank, role, or alliance — the map is ground truth
// and it renders identically for everyone who can see this state.
//
// Bunker states read at a glance (§2/§4A): HELD (filled = its owner's
// color), EMPTY (hollow — an open door), CONVERTING (owner color with a
// progress ring — taken, not yet solid), CONTESTED (split colors — the
// defender is back inside and the conversion clock is paused).
//
// The canvas speaks the battle layer's normalized-coordinate contract
// (x along the front 0..1, y depth 0..1, shore at the bottom) — the same
// selection model the battle radar uses, grown to the wide screen.
import { useEffect, useMemo, useRef, useState } from "react";
import { liveFights } from "../game/nav-badges";
import { rallyBeingCalled, standingRallyCount } from "../game/rallies-window";
import { musterCheckInFor } from "../game/war/rally-muster";
import type { GameState } from "../game/types";
import { renderScale } from "../game/graphics-quality";
import { useRegisterControlSurface } from "../game/windows/float-yield";
import type { GameResult } from "../game/api";
import { awardPilotXpFn, beachheadOrderFn, fieldPackFn, forwardBaseLaunchFn, forwardBaseShipFn, presenceStandFn, recoveryVerbFn, supplyTurretDryFn, turretPackClearWreckFn, turretPackDeployAtFn, turretPackDeployFn, turretPackDismantleFn, turretPackStockFn, turretPackWreckFn, vehicleMachinesSyncFn, waypointsSyncFn } from "../game/api";
import { pilotLevelOf } from "../game/pilot-skills";
import { shipArtUrl, shipName } from "../game/worldmap";
import { landedShipArt } from "../game/ground/buggy-skins";
import { pactRefusalLine, relationToward } from "../game/diplomacy";
import { consumeReturnRequest, returnRequestSnapshot, subscribeReturnRequests } from "../game/presence-return";
import { boardRequestSnapshot, consumeBoardRequest, subscribeBoardRequests, type BoardMachine } from "../game/board-request";
import { consumePovEntry, povEntrySnapshot, povOriginFor, povSessionSnapshot, startPovSession, subscribePovEntries, subscribePovSession } from "../game/pov-request";
import { resolvePresence } from "../game/presence";
import { claimSurfaceDoor, releaseSurfaceDoor } from "../game/surface-door";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import {
  defenseSystemsLevelOf,
  deployGate,
  fieldedWrecked,
  packInventory,
  turretPackSpec,
  turretPackStateOf,
  FIELD_TURRET_BUILD_MS,
  type FieldedTurret,
} from "../game/turret-packs";
import { supplyFeedRead, supplyTurretFeedSources, type FeedSource } from "../game/supply-feed";
import { STAGING_POST_FEED_RADIUS_M, stagingPostFeedKey, stagingPostStateOf, stagingPostsOnGround } from "../game/staging-post";
import { turretCapForLevel, TURRET_FIELD_MAX } from "../game/defense-systems";
import {
  TURRETS,
  TURRET_KINDS,
  beachheadSummary,
  bunkerSize,
  bunkerStarving,
  bunkerViewState,
  conversionProgress,
  fieldedKitAt,
  forceCounts,
  forcePower,
  kitWrecked,
  moveBunkerQuote,
  placeBunkerQuote,
  satelliteReadBeachhead,
  sameController,
  siegePainted,
  starvationClock,
  supplyLineCandidates,
  supplyLinesInto,
  supplyLinesOutOf,
  turretFeedPlanCombined,
  turretFeedPlanFor,
  turretMountState,
  type Beachhead,
  type Bunker,
  type BunkerSize,
  type ControllerRef,
  type TurretKind,
} from "../game/war/beachheads";
import { supplyLineReminderSuppressed, suppressSupplyLineReminder } from "../game/supply-line-reminder";
import { applyBunkerPresetChange, sanitizeBunkerPresetBook } from "../game/war/bunker-presets";
import type { LedgerLine } from "../game/vehicle-loadouts";
import {
  MARCH_FIGURE_CAP,
  SCAN_FIGURES_ZOOM,
  figureBudgetForZoom,
  figureHeightPx,
  marchingFigures,
  markerKindsForCounts,
  musterOffsets,
  planFigures,
  type FigureSiteInput,
  type FigureSitePlan,
} from "../game/war/beachhead-figures";
import {
  BEACHHEAD_LAYERS,
  BEACHHEAD_LAYER_STORE_KEY,
  layerStateFromStored,
  type BeachheadLayerId,
  type BeachheadLayerState,
} from "../game/war/beachhead-layers";
import {
  placementCoverage,
  rangeRadiiWu,
  ringModeFor,
  sectionFrameOf,
  tacticalMinZoomRatio,
  type GunSite,
  type RingPaint,
} from "../game/war/beachhead-tactical";
import {
  resolveSprite,
  sharedSpritePath,
  spritePath,
  type SpriteDir,
} from "../game/war/unit-sprites";
import { heroBodyArtSrc } from "../game/ground/hero-skins";
import { troopBodyArtSrc } from "../game/ground/troop-skins";
import { chorusBodyArtSrc } from "../game/ground/chorus-skins";
import {
  bunkerGlyphSize,
  holderColor,
  presenceBand,
  radianceHaloAlpha,
  radianceHaloRadius,
  standardHeight,
  turretRingSlots,
} from "../game/war/beachhead-presence";
import {
  BUNKER_SPRITE,
  FIELD_BAKE,
  SURROUND_BAKE,
  TURRET_SPRITE,
  bunkerSprite,
  cloudSprite,
  convoySpeckSprite,
  convoySprite,
  drawBakeRegion,
  fieldBake,
  loadTerrainArt,
  puffSprite,
  satHash01,
  satellitePalette,
  scorchVents,
  surroundBake,
  turretFrameSprite,
  turretSprite,
  turretWreckSprite,
  type TerrainArt,
  type WorldView,
} from "./beachhead-satellite";
import { TROOP_TYPES, rosterByType, type TroopType } from "../game/war/troops";
import { COMMAND_DOOR_NORM } from "../game/ground/ground-model";
import { useT } from "./i18n/I18n";
import { Icon } from "./icons";
import GroundView, { createGroundSession, type GroundExitReport, type GroundSession } from "./GroundView";
import ForwardBasePanel from "./ForwardBasePanel";
import TurretCardPanel, { TurretInfoRows } from "./TurretCard";
import { supplyClockFactor } from "../game/forward-base";
import { turretPaintingUrl, turretSpriteUrl, turretWreckPaintingUrl, turretWreckSpriteUrl } from "../game/turret-art";
import { turretInfo, turretClassOf, TURRET_CLASS_RING_COLOR } from "../game/war/turret-info";
import { sound } from "../game/sound";

type Act = (fn: () => Promise<GameResult>, label: string) => void;
type Verb = "garrison" | "assault" | "relieve" | "withdraw";

/** One order the wide view offers for the selected bunker. `free` orders
 *  (withdraw/disband) draw no troops — they stay tappable at zero counts,
 *  because releasing a garrison must never wait on the troop picker. */
interface VerbOption {
  verb: Verb;
  label: string;
  free?: boolean;
}

const COLOR = {
  mine: "#34d399",
  chorus: "#fb7185",
  other: "#fbbf24",
  empty: "#3f3f46",
  convertingRing: "#e4e4e7",
};

/** The coordinate grid over the front: 20 × 20 cells, columns numbered
 *  west→east, rows lettered from the shore (A) to the rear (T). A bunker
 *  address you can say out loud — "theirs at M-07 is soft". */
export const GRID_COLS = 20;
export const GRID_ROWS = 20;
export function gridRefOf(x: number, y: number): string {
  const col = Math.min(GRID_COLS, Math.max(1, Math.floor(x * GRID_COLS) + 1));
  const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(y * GRID_ROWS)));
  return `${String.fromCharCode(65 + row)}-${String(col).padStart(2, "0")}`;
}

/** The shoreline's world-y at a given x — a meander, not a ruler line. */
function shoreYAt(wx: number): number {
  return 0.055 + 0.016 * Math.sin(wx * 21 + 1.3) + 0.01 * Math.sin(wx * 53 + 4.2);
}

/** A holder's field color — the one color logic bunkers and marching
 *  columns share (slice 2): mine emerald, Chorus rose, every other
 *  holder in their own per-holder color (layout §4.3). */
function colorForOwner(owner: ControllerRef, viewer: ControllerRef): string {
  if (sameController(owner, viewer)) return COLOR.mine;
  if (owner.colonyId === "chorus") return COLOR.chorus;
  return holderColor(owner.colonyId);
}

function ownerColor(b: Bunker, viewer: ControllerRef): string {
  const owner = b.conversion?.by ?? b.garrison?.owner ?? b.controller;
  if (!owner) return COLOR.empty;
  return colorForOwner(owner, viewer);
}

/** A troop line built ONLY from a satellite read's ownForce counts —
 *  the view never formats another holder's force (slice 1, ruling 1:
 *  those counts do not exist in the read at all). */
function troopLineFromCounts(counts: Record<TroopType, number>): string {
  return TROOP_TYPES.filter((ty) => counts[ty] > 0)
    .map((ty) => `${counts[ty]} ${ty}`)
    .join(" · ");
}

/** Bunker size rank for the sector-leader pick (satellite-visible
 *  ground truth — size, never a force count). */
const SIZE_RANK: Record<BunkerSize, number> = { outpost: 1, bastion: 2, fortress: 3 };

// ---------------------------------------------------------------------
// FIGURE SPRITES — the painted men on the wide picture (owner,
// Nov 1 2026: "I'm really happy with your graphics down on the
// ground… if we can have those in the beachfront I'd be ecstatic").
// Resolution runs through the TROOP-SKINS REGISTRIES first (Nov 3
// 2026): my troops wear troop-skins' painted bodies, the Chorus
// wears chorus-skins' — the same art the ground game stands on, so
// a race lights up here the day its registry entry lands, with no
// race list hardcoded in this view. The battlefield sprite chain
// (unit-sprites) remains only as the fallback for a kind the
// registries don't carry yet. The same lazy-Image discipline
// BattleScene keeps: loaded on first ask, dead art marked so the
// chain settles on what exists; a figure whose art is still in
// flight simply steps onto the field when it lands.
// ---------------------------------------------------------------------
const figureImages = new Map<string, HTMLImageElement | "dead">();
function figureImage(key: string, src: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = figureImages.get(key);
  if (img === "dead") return null;
  if (!img) {
    img = new Image();
    img.onerror = () => figureImages.set(key, "dead");
    img.src = src;
    figureImages.set(key, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
function figureSpriteFor(race: string | null, kind: string, dir: SpriteDir): HTMLImageElement | null {
  const avail = (key: string): boolean => {
    if (key.startsWith("shared|")) return !!figureImage(key, sharedSpritePath(key.slice("shared|".length)));
    const [r, kd, d] = key.split("|");
    if (!r || !kd || !d) return false;
    return !!figureImage(key, spritePath(r, kd, d as SpriteDir));
  };
  const res = resolveSprite(avail, race, kind, dir);
  if (!res) return null;
  const img = figureImages.get(res.key);
  return img && img !== "dead" ? img : null;
}
/**
 * A troop figure's painted body: the registries first (troop bodies
 * for a player's race, chorus bodies for the enemy), the legacy
 * battle chain behind them. Facing collapses to the registries'
 * front/back — the map reads stance, and the plans never ask for a
 * profile. Null when no painted art exists yet for that body: the
 * figure simply doesn't stand this frame (never a wrong race's
 * skin, never a programmer shape in its place).
 */
function figureBodyFor(
  allegiance: "mine" | "chorus" | "other",
  race: string | null,
  kind: string,
  dir: SpriteDir,
): HTMLImageElement | null {
  const facing = dir === "back" ? "back" : "front";
  const src =
    allegiance === "chorus"
      ? chorusBodyArtSrc(kind, facing)
      : race
        ? troopBodyArtSrc(race, kind, facing)
        : null;
  if (src) {
    const img = figureImage(`body|${src}`, src);
    if (img) return img;
    // The registry's file is still in flight (or dead): fall through
    // to the battle chain rather than leave the line bare this frame.
  }
  return figureSpriteFor(allegiance === "chorus" ? "chorus" : race, kind, dir);
}
function heroFigureFor(heroId: string, dir: SpriteDir): HTMLImageElement | null {
  const src = heroBodyArtSrc(heroId, dir === "back" ? "back" : "front");
  if (!src) return null;
  return figureImage(`hero|${heroId}|${dir}`, src);
}

/** One site's figure plan, positioned for the draw pass that runs
 *  after the bunker pass (men stand proud of their pads). */
interface FigureJob {
  plan: FigureSitePlan;
  allegiance: "mine" | "chorus" | "other";
  /** Screen anchor: the muster point (feet line) behind the pad. */
  x: number;
  feetY: number;
  /** Holder colour (the "other" cluster's trim). */
  color: string;
}

// Turret ring slots (the anti-stacking spread) live in
// beachhead-presence.ts — pure math, pinned by its own test.

/** A slate hex at an alpha — the range rings stroke by class. */
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export default function BeachheadView({
  state,
  now,
  token,
  onAction,
  variant = "card",
}: {
  state: GameState;
  now: number;
  token?: string;
  onAction?: Act;
  /** "card" = the legacy Battles-tab embed (440px strip in a bordered
   *  card). "page" = the full-screen BeachheadPage stage (Slice 1,
   *  design/beachhead-layout-2026-10-15.md §6): the canvas takes the
   *  whole stage height and the card chrome falls away. Same camera,
   *  same orders — only the frame changes. */
  variant?: "card" | "page";
}) {
  const t = useT();
  // FLOAT YIELD (owner law, Nov 2 2026): the page stage owns control
  // homes — the wide view's Defenses stack, the bunker card's action
  // row, and (nested inside) the ground stick + fire button — so it
  // registers as a control surface: standing floats (the Adjutant's
  // appointment card, the debrief's door) yield while it stands. The
  // legacy "card" embed owns none of these and does not register.
  useRegisterControlSurface(variant === "page" ? "beachhead-page" : null);
  const beachheads = state.beachheads ?? [];
  const [bhId, setBhId] = useState<string | null>(null);
  // PRESENCE — RETURN TO AVATAR (Nov 9 2026): when the shell's
  // return request names one of this view's beachheads, select it
  // and raise its ground. Only the page stage owns a ground overlay
  // (variant gate on the render below), so only it consumes.
  useEffect(() => {
    if (variant !== "page") return;
    const open = () => {
      const req = returnRequestSnapshot();
      if (!req) return;
      if (beachheads.some((b) => b.id === req.groundId)) {
        consumeReturnRequest(req.nonce);
        setBhId(req.groundId);
        setOnGround(true);
      }
    };
    open();
    return subscribeReturnRequests(open);
  }, [variant, state]);
  // THE MACHINE DOOR (boarding fix, Nov 23 2026): a cockpit's GET
  // IN named a machine standing on one of this view's beachheads —
  // select it, raise its ground, and hold the board intent for
  // GroundView. Consumed here so it can never replay.
  const [boardIntent, setBoardIntent] = useState<BoardMachine | null>(null);
  useEffect(() => {
    if (variant !== "page") return;
    const open = () => {
      const req = boardRequestSnapshot();
      if (!req) return;
      if (beachheads.some((b) => b.id === req.groundId)) {
        consumeBoardRequest(req.nonce);
        setBhId(req.groundId);
        setBoardIntent(req.machine);
        setOnGround(true);
      }
    };
    open();
    return subscribeBoardRequests(open);
  }, [variant, state]);
  // THE POV DOOR (Nov 30 2026; game/pov-request.ts): the floating
  // POV button named one of this view's beachheads — select it,
  // raise its ground, hold the pov intent for GroundView, and
  // START THE SESSION with the origin the shell's router noted.
  // Consumed here so it can never replay. While that ground
  // already stands, the standing GroundView consumes its own
  // entry in place — this host acts only when it opens the ground.
  const [povIntent, setPovIntent] = useState<number | null>(null);
  useEffect(() => {
    if (variant !== "page") return;
    const open = () => {
      const req = povEntrySnapshot();
      if (!req) return;
      // The named ground already stands: its GroundView consumes
      // the entry in place — this host acts only when it opens.
      if (onGroundRef.current && bhIdRef.current === req.groundId) return;
      if (beachheads.some((b) => b.id === req.groundId)) {
        consumePovEntry(req.nonce);
        setBhId(req.groundId);
        setPovIntent(req.nonce);
        setOnGround(true);
        startPovSession(req.groundId, req.nonce, povOriginFor(req.nonce));
      }
    };
    open();
    return subscribePovEntries(open);
  }, [variant, state]);
  // THE WIRE BACK: when the session this host started ends, the
  // ground this door raised falls with it and the intent clears.
  useEffect(() => {
    const close = () => {
      if (povIntent !== null && !povSessionSnapshot()) {
        setOnGround(false);
        setPovIntent(null);
      }
    };
    close();
    return subscribePovSession(close);
  }, [povIntent]);
  const bh: Beachhead | undefined = beachheads.find((b) => b.id === bhId) ?? beachheads[0];
  const viewer: ControllerRef = useMemo(
    () => ({
      colonyId: state.gameId ?? "",
      colonyName: state.playerName ?? "Commander",
      worldId: state.gameId ?? "home",
    }),
    [state.gameId, state.playerName],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected: Bunker | null = bh?.bunkers.find((b) => b.id === selectedId) ?? null;
  const [counts, setCounts] = useState<Record<TroopType, number>>({
    bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0,
  });
  // THE WINDOW LAW (owner, Oct 20 2026): on the page stage the field is
  // full-bleed and information floats in windows — open, read, minimize
  // to a bar, close it gone. The sectors window and the bunker window
  // carry their own open/minimized state; nothing stacks over the map.
  const [secOpen, setSecOpen] = useState(false);
  const [secMin, setSecMin] = useState(false);
  const [panelMin, setPanelMin] = useState(false);
  // FORWARD BASES (Hans, Oct 26 2026): the window, the selected base,
  // and the placement flow (tap the border → the panel reads the
  // ledger → plant). Sites themselves live in server state.
  const [fbOpen, setFbOpen] = useState(false);
  // DEFENSES (owner's walk, Oct 31 2026: "when I build a turret it
  // needs to be shown… I don't know what I've got built"): the ledger
  // window's open/minimized state, and the turret card's target — a
  // turret is addressed either as emplaced kit on a bunker (by its
  // index in that bunker's list) or as a fielded pack turret (by id).
  const [defOpen, setDefOpen] = useState(false);
  const [defMin, setDefMin] = useState(false);
  type TurretCardRef =
    | { source: "kit"; bunkerId: string; index: number }
    | { source: "fielded"; turretId: string };
  const [turretCard, setTurretCard] = useState<TurretCardRef | null>(null);
  // THE LAYERS MENU (owner, Nov 1 2026: "just like we did in the
  // world — you can click filters: your troops, other players'
  // troops, enemy troops, bunkers… you can be all the way out and
  // toggle that, because it could get a little crazy"). One
  // instrument, two maps: this state mirrors globe-layers' shape,
  // persists on its own key, and gates the painter by allegiance.
  const [layers, setLayers] = useState<BeachheadLayerState>(() =>
    layerStateFromStored(
      typeof localStorage !== "undefined" ? localStorage.getItem(BEACHHEAD_LAYER_STORE_KEY) : null,
    ),
  );
  const [layersOpen, setLayersOpen] = useState(false);
  const [layersMin, setLayersMin] = useState(false);
  const toggleLayer = (id: BeachheadLayerId) => {
    setLayers((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(BEACHHEAD_LAYER_STORE_KEY, JSON.stringify(next));
      } catch { /* a private window keeps its layers for the session */ }
      return next;
    });
  };
  // MOVE YOUR MEN (owner, Nov 1 2026): the map-issued reposition —
  // pick the men at one of my bunkers, tap the ground they march
  // to. The counts live here (not in a window) so the arming banner
  // can outlive the picker; the order itself is the model's
  // reposition verb — a real column, drawn from the real garrison.
  // THE MAP GUN CARD (owner, Nov 2 2026): at TACTICAL altitude a tap
  // on one of MY guns opens its card ON THE MAP — Take off and
  // Replace workable right there, no trip into the big picture. The
  // verbs are the picture's own (issueDismantleKit/Fielded +
  // bigReplace's chained act); the picture remains the door at every
  // other altitude.
  const [mapGun, setMapGun] = useState<{ bunkerId: string; card: TurretCardRef } | null>(null);
  const [mapGunReplace, setMapGunReplace] = useState(false);
  const [mapGunNote, setMapGunNote] = useState<string | null>(null);
  const [move, setMove] = useState<{
    sourceId: string;
    counts: Record<TroopType, number>;
  } | null>(null);
  const [moveWin, setMoveWin] = useState(false);
  const moveTotal = move ? TROOP_TYPES.reduce((n, k) => n + (move.counts[k] || 0), 0) : 0;
  // §1G (Nov 26 2026): bunker move/build placement — armed from the
  // bunker sheet; the next ground tap is the destination, quoted on
  // the sheet (the model's own reads) before any order is issued.
  const [placing, setPlacing] = useState<{ mode: "move"; bunkerId: string } | { mode: "build"; anchorId: string } | null>(null);
  const [placeDest, setPlaceDest] = useState<{ x: number; y: number } | null>(null);
  /** The tactical frame the painter last engaged (probe + move reads). */
  const tacticalRef = useRef<{ bunkerId: string; rings: string[] } | null>(null);
  // What the painter drew for the range rings this frame (probe).
  const ringPaintRef = useRef<RingPaint[]>([]);
  /** The figure pass's own account of the last painted frame (probe). */
  const figuresRef = useRef<{ sites: { id: string; mode: string; n: number }[]; marching: number; drawn: number; frame: number }>({
    sites: [],
    marching: 0,
    drawn: 0,
    frame: 0,
  });
  /** The anchor bunker of the engaged tactical frame — sticky while
   *  it stays in frame, so panning the working map never re-anchors. */
  const tacticalAnchorRef = useRef<string | null>(null);
  // PLACEMENT (owner, Oct 31 2026 ~22:05 EDT — "I need to be able to
  // see the turrets that I build WHEN I'M BUILDING THEM"): arming a
  // pack placement paints a GHOST of that kind's face on the selected
  // bunker in the wide view — dashed green ring when the ground takes
  // it, red when the model's own deployGate refuses — and the bench
  // carries the confirm. Nothing deploys until the player has SEEN
  // the placement and confirmed it.
  const [placingKind, setPlacingKind] = useState<TurretKind | null>(null);
  // THE BIG BUNKER (owner, Nov 1 2026): tapping a bunker opens THE
  // BUNKER, BIGGER — a picture of that one bunker with its turrets
  // on their spread spots, naked mounts showing as naked, the depot
  // drawn as a gauge on the picture. Not a window of words: the
  // bunker flow (see / place / replace / take off) runs on the
  // picture; the wordy bench and ledger stay reachable behind it.
  const [bigBunkerId, setBigBunkerId] = useState<string | null>(null);
  const [bigSpot, setBigSpot] = useState<number | null>(null);
  const [bigSpotCard, setBigSpotCard] = useState<TurretCardRef | null>(null);
  const [bigGhost, setBigGhost] = useState<{
    spot: number;
    kind: TurretKind;
    family: "kit" | "pack";
    mode: "place" | "replace";
  } | null>(null);
  const [bigReplaceArmed, setBigReplaceArmed] = useState(false);
  // TURRET INFO (owner, Nov 2 2026): the selected gun's card —
  // what it is, its class, its range, what it needs — raised right
  // here on the picture by the INFO verb (or a tap on the gun's
  // painting in hand). Numbers read the living roster (turret-info).
  const [bigInfo, setBigInfo] = useState<TurretKind | null>(null);
  const bigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fbSiteId, setFbSiteId] = useState<string | null>(null);
  const [fbPlacing, setFbPlacing] = useState(false);
  const [fbSpot, setFbSpot] = useState<{ x: number; y: number } | null>(null);
  // ON THE GROUND (owner Oct 24 2026): the first-person/third-person
  // ground view overlays the wide picture; closing it returns here with
  // every window, selection and camera exactly as left (Origin Law) —
  // this view never unmounts underneath.
  const [onGround, setOnGround] = useState(false);
  // ONE DOOR (owner, Nov 12 2026): this page stands its own door
  // onto the viewed beachhead's ground ("🥾 Take the ground"). When
  // the avatar stands on THIS beachhead, that door IS the return —
  // the same journey the floating Return requests (this view's own
  // listener above raises the ground for it) — so the page claims
  // the return (game/surface-door.ts) and the shell's Return drops
  // its line and button here, keeping only its alerts. A stand on
  // any OTHER ground claims nothing: the floater stays the one door
  // back to the body.
  const standGroundId = resolvePresence({ presence: state.presence ?? null }, Date.now()).stand?.groundId ?? null;
  const doorClaimId = variant === "page" && !onGround && bh && standGroundId === bh.id ? bh.id : null;
  useEffect(() => {
    if (!doorClaimId) return;
    claimSurfaceDoor(doorClaimId);
    return () => releaseSurfaceDoor(doorClaimId);
  }, [doorClaimId]);
  // THE FALL's report (owner Oct 24 2026): when the ground ejects a
  // commander whose hero went down, the wide view must SAY so — the
  // hero is on the ground, his gear where he fell, and the door back
  // in stands right here. Null = nothing to report.
  const [groundReport, setGroundReport] = useState<GroundExitReport | null>(null);
  // THE HERO STAYS ON THE GROUND: the ground fight's session lives
  // HERE, above the overlay, so stepping back to the wide view never
  // deletes the fight — GroundView saves the hero's pose and the
  // fight itself into this holder as it unmounts and resumes from it
  // on return (same fight, hero standing where he was left, fight
  // count preserved). Keyed by beachhead + viewer: a new ground
  // starts a new session. THE FALL wipes its own session (doctrine).
  const groundSessionRef = useRef<{ key: string; session: GroundSession } | null>(null);
  const groundKey = `${bh?.id ?? "none"}:${viewer.colonyId}`;
  if (!groundSessionRef.current || groundSessionRef.current.key !== groundKey) {
    groundSessionRef.current = { key: groundKey, session: createGroundSession() };
  }
  // Turret slice 1: the depot-stocking amount — opens empty (the
  // quantity-input law: a number field never arrives pre-filled).
  const [stockAmt, setStockAmt] = useState("");
  // SUPPLY LINES (Nov 26 2026): the Completion-Law prompt's local
  // dismissal — the durable per-login flag lives in
  // game/supply-line-reminder.ts; this only re-renders the sheet
  // the moment the toggle is tapped.
  const [linePromptOff, setLinePromptOff] = useState(false);
  // BUNKER PRESETS (owner Nov 26 2026): the bench section's name
  // draft, its inline rename, and the last dry-run verdict — the
  // apply proof renders in place before anything posts (the
  // preset family's dry-run law).
  const [presetName, setPresetName] = useState("");
  const [presetRename, setPresetRename] = useState<{ name: string; to: string } | null>(null);
  const [presetVerdict, setPresetVerdict] = useState<{ name: string; error: string; ledger?: LedgerLine[] } | null>(null);
  useEffect(() => { setPanelMin(false); setStockAmt(""); setPresetName(""); setPresetRename(null); setPresetVerdict(null); }, [selectedId]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  /** The wide view's turret hit regions, rebuilt by every paint:
   *  where each of MY turrets was actually drawn, so a tap on the
   *  gun itself — not just its ledger row — opens its card. */
  const turretHitsRef = useRef<{ x: number; y: number; r: number; card: TurretCardRef }[]>([]);
  const camRef = useRef({ cx: 0.5, cy: 0.5, scale: 0 }); // scale: px per 1.0 of world-x; 0 = fit
  const dragRef = useRef<{ pointers: Map<number, { x: number; y: number }>; moved: boolean; pinchD: number }>({
    pointers: new Map(),
    moved: false,
    pinchD: 0,
  });

  const summary = bh ? beachheadSummary(bh, viewer) : null;
  // This beachhead's forward bases + the supply clock that governs
  // them: the player's own world runs the short clock; a foreign
  // beachhead runs the long one — never closed, only longer.
  const fbSites = bh ? (state.forwardBaseSites ?? []).filter((s) => s.beachheadId === bh.id) : [];
  const fbClock = bh ? supplyClockFactor(bh.worldId, state.gameId ?? "") : 1;
  // A plant that LANDS ends the placing flow by itself: the window
  // turns to the new base, ready for its ship. (Without this the
  // placing ledger flips to a "too close" refusal the moment the base
  // exists — the spot now fails against the base just planted there.)
  const fbCountRef = useRef(fbSites.length);
  useEffect(() => {
    if (fbPlacing && fbSites.length > fbCountRef.current) {
      setFbPlacing(false);
      setFbSpot(null);
      setFbSiteId(fbSites[fbSites.length - 1].id);
    }
    fbCountRef.current = fbSites.length;
  }, [fbSites, fbPlacing]);
  // SLICE 1 SATELLITE READ (Oct 22 2026 ruling 1): every rendering
  // decision about a bunker's FORCE goes through this read. ownForce
  // (counts / total / power) exists only for the viewer's own forces;
  // another holder's read carries presence, size, capacity and outside
  // defenses — and no numbers a view could leak.
  const satRead = useMemo(
    // Nov 1 2026: the pack record rides into the read so a fed
    // FIELDED Longeye Post wakes it exactly as an emplaced one does
    // (turretPackStateOf is called inline — the packState memo below
    // is declared after this one, and this file has been bitten by
    // that TDZ before).
    () => (bh ? satelliteReadBeachhead(bh, viewer, now, turretPackStateOf(state).fielded) : null),
    [bh, viewer, now, state],
  );
  const reads = satRead?.bunkers ?? [];
  // SLICE 2: marching columns ride the same read — movement is public,
  // counts are not (a column's ownForce exists only for the viewer's
  // own columns, exactly as with garrisons).
  const columns = satRead?.columns ?? [];
  const readById = useMemo(() => new Map(reads.map((r) => [r.id, r])), [reads]);
  // DEFENSES (Oct 31 2026): the pack ledger against THIS beachhead —
  // every fielded turret standing on one of its bunkers, grouped by
  // spot, so the wide view, the ledger and the card all read the same
  // truth the server holds. Section fieldings live on their own page
  // (SectionSheet); the card still opens for them from anywhere.
  const packState = useMemo(() => turretPackStateOf(state), [state]);
  const defenseLevel = useMemo(() => defenseSystemsLevelOf(state), [state]);
  const fieldedByBunker = useMemo(() => {
    const bunkerIds = new Set((bh?.bunkers ?? []).map((b) => b.id));
    const m = new Map<string, FieldedTurret[]>();
    for (const f of packState.fielded) {
      if (!bunkerIds.has(f.spotId)) continue;
      const arr = m.get(f.spotId) ?? [];
      arr.push(f);
      m.set(f.spotId, arr);
    }
    return m;
  }, [packState, bh]);
  /** Whose workbench a bunker is: the bench's own test (garrison held
   *  by me, or my conversion working) — the same ground the server's
   *  holdsForWork verdict gives emplace/dismantle. */
  const bunkerWorkable = (b: Bunker): boolean =>
    (bunkerViewState(b) === "held" && !!b.garrison && sameController(b.garrison.owner, viewer)) ||
    (!!b.conversion && sameController(b.conversion.by, viewer));
  /** Any claim of mine on the bunker (display test for the ledger:
   *  what stands on ground that answers to me in any voice). */
  const bunkerAnswersToMe = (b: Bunker): boolean =>
    bunkerWorkable(b) ||
    (!!b.garrison && sameController(b.garrison.owner, viewer)) ||
    (!!b.controller && sameController(b.controller, viewer));
  // DEFENSES (Oct 31 2026): the ledger's spoken lines — a turret's
  // name for its ground and its state. Declared HERE, early: the
  // bunker panel (below) evaluates its bench rows inside an IIFE
  // during the same render pass, so anything these rows call must
  // already be initialized — a helper declared near the return is
  // still in its TDZ when the panel runs, and the first turret on
  // the bench crashed the whole view ("Cannot access … before
  // initialization", probe-proven Oct 31 2026).
  const bunkerLabelOf = (b: Bunker): string => b.id.replace(`bk-${bh?.id ?? ""}-`, "Bunker ");
  const locationOf = (b: Bunker): string =>
    `${bunkerLabelOf(b)} · ${t("beachhead.gridRef", "Grid {ref}", { ref: gridRefOf(b.x, b.y) })} · ${bh?.sectors.find((s) => s.id === b.sectorId)?.label ?? ""} · ${b.depth}`;
  // THE STARVED VERDICT (Nov 1 2026): the judge's own combined
  // plan — a READY gun (still-building guns don't count) that the
  // plan leaves unfed marks its bunker starving. The map badge and
  // the big-bunker gauge both read this one function, so the
  // picture can never disagree with the battle.
  const bunkerStarved = (b: Bunker): boolean => {
    const plan = turretFeedPlanCombined(b, packState.fielded, now);
    const emplacedCount = (b.emplaced ?? []).length;
    let starved = false;
    plan.forEach((e, idx) => {
      if (starved || e.fed || e.wrecked || e.spec.feedPerFight <= 0) return;
      if (idx < emplacedCount) {
        const k = (b.emplaced ?? [])[idx] as { readyAt?: number } | undefined;
        if (typeof k?.readyAt === "number" && k.readyAt > now) return;
      }
      starved = true;
    });
    return starved;
  };
  const kitStateLine = (b: Bunker, index: number): { line: string; tone: "standing" | "silent" } => {
    const read = readById.get(b.id);
    // Nov 1 2026: the plan is the COMBINED plan (emplaced first, then
    // the bunker's live fielded pack turrets) — the same plan the
    // judge fires from, so a chip can never call a gun fed that the
    // battle will find silent. Emplaced indexes still align: pack
    // entries append after them.
    const plan = turretFeedPlanFor(
      [...(read?.defenses ?? []), ...fieldedKitAt(b, packState.fielded, now)],
      read?.ownDepot?.units ?? 0,
    );
    const entry = plan[index];
    // TURRET DEATH (Nov 3 2026): the ledger reads a wreck as a
    // wreck — never as a live gun, never as merely unfed.
    if (entry?.wrecked) {
      return { line: `${t("defense.wrecked", "Wrecked")} · ${t("beachhead.wreckClearMount", "clear it to free the mount")}`, tone: "silent" };
    }
    if (entry && !entry.fed) {
      return { line: `${t("defense.standing", "Standing")} · ${t("beachhead.silent", "Silent — depot short")}`, tone: "silent" };
    }
    return { line: `${t("defense.standing", "Standing")} · ${t("beachhead.fed", "Fed")}`, tone: "standing" };
  };
  const fieldedStateLine = (f: FieldedTurret): { line: string; tone: "standing" | "building" | "silent" } => {
    if (fieldedWrecked(f)) {
      return { line: `${t("defense.wrecked", "Wrecked")} · ${t("beachhead.wreckClearSpot", "clear it to free the spot")}`, tone: "silent" };
    }
    if (f.status === "building") {
      const mins = Math.max(1, Math.ceil((f.readyAt - now) / 60000));
      return { line: t("defense.building", "Building — {min} min left", { min: mins }), tone: "building" };
    }
    return { line: t("defense.standing", "Standing"), tone: "standing" };
  };
  const selectedRead = selected ? readById.get(selected.id) ?? null : null;
  const selectedInbound = selected ? columns.filter((c) => c.toBunkerId === selected.id) : [];
  const available = state.troops ? rosterByType(state.troops.home.roster) : null;
  // FIGURE INPUTS — what each site on the field may honestly show
  // (beachhead-figures.ts carries the law; this assembles its inputs
  // from the same reads the rest of the view paints by):
  //   • MINE — the satellite read's ownForce (real per-kind counts).
  //     A conversion crew of mine faces the ground it takes (back);
  //     a holding garrison faces the sea and the commander (front).
  //   • CHORUS — kinds present, priced into a band only. The raw
  //     garrison lives in this state's own beachhead (the Chorus
  //     holds MY front — its bodies are the fight in front of me),
  //     and the module never lets its numbers out as numbers.
  //   • OTHER PLAYERS — presence only: no counts go in at all.
  //   • THE FOB — my staged troops, and the hero posted to the
  //     Beachhead stands at the first base (his post, escort law).
  const figureInputs = useMemo<FigureSiteInput[]>(() => {
    if (!bh) return [];
    const inputs: FigureSiteInput[] = [];
    let seedRef = Infinity;
    for (const b of bh.bunkers) {
      const f = b.garrison ?? b.conversion?.crew;
      if (f && f.owner.colonyId === "chorus") seedRef = Math.min(seedRef, forcePower(f));
    }
    if (!Number.isFinite(seedRef) || seedRef <= 0) seedRef = 1;
    for (const b of bh.bunkers) {
      const read = readById.get(b.id);
      const holder = read?.holder ?? null;
      if (!holder) continue;
      const taking = !!b.conversion;
      if (sameController(holder, viewer)) {
        if (!read?.ownForce) continue;
        inputs.push({ id: b.id, allegiance: "mine", counts: read.ownForce.counts, dir: taking ? "back" : "front" });
      } else if (holder.colonyId === "chorus") {
        const f = b.garrison ?? b.conversion?.crew ?? b.conversion?.defenderForce;
        if (!f) continue;
        inputs.push({
          id: b.id, allegiance: "chorus", counts: forceCounts(f), power: forcePower(f),
          seedPowerRef: seedRef, dir: taking ? "back" : "front",
        });
      } else {
        inputs.push({ id: b.id, allegiance: "other", dir: "front" });
      }
    }
    fbSites.forEach((s, i) => {
      inputs.push({
        id: s.id, allegiance: "mine", dir: "front",
        counts: {
          bulwark: s.staged.bulwark ?? 0, reaver: s.staged.reaver ?? 0,
          longeye: s.staged.longeye ?? 0, thunder: s.staged.thunder ?? 0, warden: s.staged.warden ?? 0,
        },
        heroId: i === 0 ? (state.escortAssignments?.beachhead ?? null) : null,
      });
    });
    return inputs;
  }, [bh, readById, viewer, fbSites, state.escortAssignments]);
  /** World position per figure site (bunkers + forward bases). */
  const figureSitePos = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const b of bh?.bunkers ?? []) m.set(b.id, { x: b.x, y: b.y });
    for (const s of fbSites) m.set(s.id, { x: s.x, y: s.y });
    return m;
  }, [bh, fbSites]);
  // THE GUNS THE OVERLAY MAY DRAW (beachhead-tactical.ts prices
  // their rings): emplaced defenses ride the PUBLIC read for every
  // holder (satellite law — defenses are visible from orbit);
  // fielded packs ride it only for my own (another holder's pack
  // record is not in this state's sky). Positions are the bunkers
  // they stand on — a gun's reach is priced from its ground.
  const gunSites = useMemo<GunSite[]>(() => {
    if (!bh) return [];
    const guns: GunSite[] = [];
    for (const b of bh.bunkers) {
      const read = readById.get(b.id);
      const holder = read?.holder ?? null;
      const allegiance: GunSite["allegiance"] = holder && sameController(holder, viewer)
        ? "mine"
        : holder?.colonyId === "chorus" ? "chorus" : "other";
      for (const k of read?.defenses ?? []) {
        if (k.kind in TURRETS) guns.push({ x: b.x, y: b.y, kind: k.kind as TurretKind, allegiance, spotId: b.id });
      }
      for (const f of fieldedByBunker.get(b.id) ?? []) {
        guns.push({ x: b.x, y: b.y, kind: f.kind as TurretKind, allegiance: "mine", spotId: b.id });
      }
    }
    return guns;
  }, [bh, readById, viewer, fieldedByBunker]);
  // Sector read strip (layout §4.2): the dominant holder per sector, so
  // the strip tints by whose ground each sector mostly is.
  const sectorDominant = useMemo(() => {
    const map = new Map<string, { color: string; name: string }>();
    if (!bh) return map;
    const counts = new Map<string, Map<string, { n: number; color: string; name: string }>>();
    for (const b of bh.bunkers) {
      if (bunkerViewState(b) !== "held") continue;
      const owner = b.garrison?.owner ?? b.controller;
      if (!owner) continue;
      const key = `${owner.colonyId}|${owner.worldId}`;
      const per = counts.get(b.sectorId) ?? new Map();
      const cur = per.get(key) ?? {
        n: 0,
        color: sameController(owner, viewer)
          ? COLOR.mine
          : owner.colonyId === "chorus"
            ? COLOR.chorus
            : holderColor(owner.colonyId),
        name: owner.colonyName,
      };
      cur.n += 1;
      per.set(key, cur);
      counts.set(b.sectorId, per);
    }
    for (const [sectorId, per] of counts) {
      let best: { n: number; color: string; name: string } | null = null;
      for (const v of per.values()) if (!best || v.n > best.n) best = v;
      if (best) map.set(sectorId, { color: best.color, name: best.name });
    }
    return map;
  }, [bh, viewer]);

  // Sector control split (owner, Oct 20 2026): "Sector 1, Sector 2 — I
  // guess somebody's on sector 1 and somebody else has sector 2… I don't
  // know what it means." Sectors are ZONES, not owners — so every sector
  // reads its split at a glance: yours / Chorus / other holders / empty /
  // converting. Ownership lives at the bunker; this is the tally.
  const sectorSplit = useMemo(() => {
    const map = new Map<string, { mine: number; chorus: number; other: number; empty: number; converting: number }>();
    if (!bh) return map;
    for (const b of bh.bunkers) {
      const cur = map.get(b.sectorId) ?? { mine: 0, chorus: 0, other: 0, empty: 0, converting: 0 };
      const st = bunkerViewState(b);
      if (st === "empty") cur.empty++;
      else if (st === "converting" || st === "contested") cur.converting++;
      else {
        const owner = b.garrison?.owner ?? b.controller;
        if (owner && sameController(owner, viewer)) cur.mine++;
        else if (owner?.colonyId === "chorus") cur.chorus++;
        else cur.other++;
      }
      map.set(b.sectorId, cur);
    }
    return map;
  }, [bh, viewer]);

  // ---- satellite art + the living-ground loop -------------------------
  // The aerial plates load once; until they land the painter falls
  // back to its shaded bake, then the ground simply becomes real.
  const palette = satellitePalette();
  const artRef = useRef<TerrainArt | null>(null);
  const [, setArtTick] = useState(0);
  useEffect(() => {
    let live = true;
    loadTerrainArt(palette).then((art) => {
      if (live && art) {
        artRef.current = art;
        setArtTick((n) => n + 1);
      }
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The painter the rAF loop invokes — re-registered by the paint
  // effect on every render, so the loop always paints the freshest
  // scene closure.
  const paintRef = useRef<(() => void) | null>(null);
  const visibleRef = useRef(true);
  const onGroundRef = useRef(false);
  useEffect(() => { onGroundRef.current = onGround; }, [onGround]);
  // The selected beachhead's id as a ref — the pov door's host
  // guard (above) reads which ground stands without re-subscribing.
  const bhIdRef = useRef<string | null>(null);
  useEffect(() => { bhIdRef.current = bhId; }, [bhId]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (es) => { visibleRef.current = es.some((e) => e.isIntersecting); },
      { threshold: 0.02 },
    );
    io.observe(canvas);
    return () => io.disconnect();
  }, []);
  // ANIMATION LAW engine: a rAF loop repaints the scene so water,
  // smoke, cloud shadow and cloth move with the wind — and an
  // adaptive governor watches the paint cost: if a cheap phone can't
  // hold the frame, layers shed (detail first, then the living
  // passes) instead of the motion going choppy. Smooth or cut —
  // never choppy.
  const animRef = useRef({ ema: 6, level: 0, slow: 0, fast: 0 });
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || !visibleRef.current || onGroundRef.current) return;
      const paint = paintRef.current;
      if (!paint) return;
      const t0 = performance.now();
      paint();
      const dt = performance.now() - t0;
      const a = animRef.current;
      a.ema = a.ema * 0.92 + dt * 0.08;
      if (a.ema > 10.5 && a.level < 2) { if (++a.slow > 90) { a.level += 1; a.slow = 0; } }
      else a.slow = 0;
      if (a.ema < 5.5 && a.level > 0) { if (++a.fast > 900) { a.level -= 1; a.fast = 0; } }
      else a.fast = 0;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  // ---- canvas paint ------------------------------------------------------
  useEffect(() => {
    // The scene painter is registered for the ANIMATION LAW loop
    // (above): state changes paint through this effect as always;
    // the rAF loop re-invokes the same painter between renders so
    // the ground itself lives. One painter, two callers, no fork.
    const paintScene = () => {
    const canvas = canvasRef.current;
    if (!canvas || !bh) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // 2.625 = the owner's phone class DPR (graphics re-render Nov 6
    // 2026): the old cap of 2 upscaled this canvas ~1.31x on his panel.
    // THE PIXEL BUDGET (owner, Nov 9 2026): the wide view is a big
    // scene canvas like the ground's — bound by the budget for this
    // canvas's own CSS size.
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const dpr = renderScale(W, H, window.devicePixelRatio || 1, 2.625);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cam = camRef.current;
    if (cam.scale === 0) cam.scale = W * 0.98;
    // The front is miles wide and shallow: depth is SQUASHED relative to
    // the frontage so the whole strip (shore → rear) fits the frame at
    // fit-width zoom. One squash factor per canvas size, used by paint,
    // picking, pan and zoom alike — the coordinate contract stays exact.
    const ySquash = (H / Math.max(1, W)) * 0.86;
    const toPx = (wx: number, wy: number): [number, number] => [
      (wx - cam.cx) * cam.scale + W / 2,
      H / 2 - (wy - cam.cy) * cam.scale * ySquash,
    ];

    // ANIMATION LAW clocks: animT drives the living ground (smoke,
    // shimmer, cloud drift, banner cloth) off the rAF clock; liveNow
    // drives game truth (marching columns, conversion rings) off the
    // wall clock — both glide instead of stepping with the parent's
    // coarse tick.
    const animT = performance.now() / 1000;
    const liveNow = Date.now();
    // This frame's turret hit regions rebuild from zero — the tap
    // layer reads exactly what the last paint drew.
    turretHitsRef.current = [];
    const quality = animRef.current.level;
    const view: WorldView = {
      wx0: cam.cx - W / 2 / cam.scale,
      wx1: cam.cx + W / 2 / cam.scale,
      wy1: cam.cy + H / 2 / (cam.scale * ySquash),
      wy0: cam.cy - H / 2 / (cam.scale * ySquash),
      W,
      H,
    };
    // Screen-space smoke sources collected during the bunker pass,
    // breathed out by the smoke pass at the end of the paint.
    const smokeSpots: { x: number; y: number }[] = [];

    // ---- Terrain: THE SATELLITE VIEW (owner, Oct 25 2026: "make it
    // look like you're looking down from a satellite, like it's
    // actually real" — the gradient void with blob bunkers is dead).
    // The ground is a baked aerial photograph of THIS beachhead:
    // plate, scorch, craters, worn tracks, the shore and the sea,
    // painted once into offscreen bakes (beachhead-satellite.ts) —
    // a frame of terrain is two drawImages plus a detail pass, so
    // the camera transform is the only thing that ever moves.
    const art = artRef.current;
    const bake = fieldBake(bh.id, palette, art, bh.bunkers);
    const surround = surroundBake(palette, art);
    ctx.fillStyle = "#07080d";
    ctx.fillRect(0, 0, W, H);
    drawBakeRegion(ctx, surround, SURROUND_BAKE, view);
    drawBakeRegion(ctx, bake, FIELD_BAKE, view);
    // Detail grain: a mirrored tile world-locked to the ground that
    // fades IN as the camera closes, so descending resolves MORE
    // ground instead of bigger pixels.
    const zoomNow = cam.scale / (W * 0.98);
    if (art && zoomNow > 2.0 && quality < 2) {
      const period = 0.05; // world units per grain tile
      const tX = period * cam.scale;
      const tY = period * cam.scale * ySquash;
      const gAlpha = Math.min(0.5, (zoomNow - 2.0) / 3.0) * (quality === 1 ? 0.55 : 1);
      if (tX >= 40 && gAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = gAlpha;
        ctx.globalCompositeOperation = "overlay";
        const startI = Math.floor(view.wx0 / period) - 1;
        const endI = Math.ceil(view.wx1 / period) + 1;
        const startJ = Math.floor(view.wy0 / period) - 1;
        const endJ = Math.ceil(view.wy1 / period) + 1;
        for (let i = startI; i <= endI; i++) {
          for (let j = startJ; j <= endJ; j++) {
            const [txp, typ] = toPx(i * period, (j + 1) * period);
            ctx.save();
            ctx.translate(txp + tX / 2, typ + tY / 2);
            ctx.scale(i % 2 === 0 ? 1 : -1, j % 2 === 0 ? 1 : -1);
            ctx.drawImage(art.grain, -tX / 2, -tY / 2, tX, tY);
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }
    // Cloud shadows: the light itself crosses the war — slow fronts
    // drifting east on the wind, world-locked like everything real.
    if (quality === 0) {
      const cloud = cloudSprite();
      for (let ci = 0; ci < 3; ci++) {
        const cwx = ((animT * 0.016 + ci * 0.83) % 2.6) - 0.8;
        const cwy = 0.24 + ci * 0.3 + Math.sin(animT * 0.05 + ci * 2.4) * 0.05;
        const [cpx, cpy] = toPx(cwx, cwy);
        const cr = cam.scale * (0.42 + (ci % 2) * 0.16);
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.drawImage(cloud, cpx - cr, cpy - cr * 0.8, cr * 2, cr * 1.6);
        ctx.restore();
      }
    }

    // Sector bands + labels (the weak-spot reading unit).
    const nSec = bh.sectors.length;
    ctx.font = "11px system-ui, sans-serif";
    for (const s of bh.sectors) {
      const [x0] = toPx(s.index / nSec, 0);
      const [x1] = toPx((s.index + 1) / nSec, 0);
      if (x1 < 0 || x0 > W) continue;
      if (s.index % 2 === 0) {
        ctx.fillStyle = "rgba(255,255,255,0.025)";
        ctx.fillRect(x0, 0, x1 - x0, H);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0, H);
      ctx.stroke();
      ctx.fillStyle = "rgba(228,228,231,0.5)";
      ctx.fillText(s.label.toUpperCase(), x0 + 6, 16);
    }
    // ---- The coordinate grid (owner, Oct 20 2026: "snap to grids — I
    // can't tell where the hell I'm at"). Lines every cell, heavier every
    // five, letters/numbers along the edges when the zoom gives them
    // room; the selected bunker's cell is lit — that's your snap.
    const cellW = cam.scale / GRID_COLS;
    const cellH = (cam.scale * ySquash) / GRID_ROWS;
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_COLS; i++) {
      const [gx] = toPx(i / GRID_COLS, 0);
      if (gx < -2 || gx > W + 2) continue;
      ctx.strokeStyle = i % 5 === 0 ? "rgba(147,197,253,0.13)" : "rgba(147,197,253,0.05)";
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, H);
      ctx.stroke();
    }
    for (let j = 0; j <= GRID_ROWS; j++) {
      const [, gy] = toPx(0, j / GRID_ROWS);
      if (gy < -2 || gy > H + 2) continue;
      ctx.strokeStyle = j % 5 === 0 ? "rgba(147,197,253,0.13)" : "rgba(147,197,253,0.05)";
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
    }
    ctx.font = "9px system-ui, sans-serif";
    ctx.fillStyle = "rgba(226,232,240,0.5)";
    for (let i = 0; i < GRID_COLS; i++) {
      if (cellW < 26 && i % 5 !== 0) continue;
      const [gx] = toPx((i + 0.5) / GRID_COLS, 0);
      if (gx < 0 || gx > W) continue;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), gx, 10);
    }
    for (let j = 0; j < GRID_ROWS; j++) {
      if (cellH < 22 && j % 5 !== 0) continue;
      const [, gy] = toPx(0, (j + 0.5) / GRID_ROWS);
      if (gy < 0 || gy > H) continue;
      ctx.textAlign = "left";
      ctx.fillText(String.fromCharCode(65 + j), 3, gy + 3);
    }
    ctx.textAlign = "start";
    if (selected) {
      const cgx = Math.floor(selected.x * GRID_COLS) / GRID_COLS;
      const cgy = Math.floor(selected.y * GRID_ROWS) / GRID_ROWS;
      const [cx0, cy0] = toPx(cgx, cgy + 1 / GRID_ROWS);
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(cx0, cy0, cellW, cellH);
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.strokeRect(cx0, cy0, cellW, cellH);
    }

    // Water shimmer + foam breath (ANIMATION LAW): the sea edge
    // lives — a slow pulse breathing along the waterline and light
    // worrying the shallows at seeded points.
    {
      const pulse = 0.30 + 0.16 * Math.sin(animT * 0.9);
      ctx.beginPath();
      for (let sx = -10; sx <= W + 10; sx += 14) {
        const wx = view.wx0 + (sx / W) * (view.wx1 - view.wx0);
        const [, sy] = toPx(wx, shoreYAt(wx));
        if (sx === -10) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = `rgba(168,216,234,${pulse.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = "#cfeefb";
      for (let k = 0; k < 46; k++) {
        const wx = satHash01(`${bh.id}:spark:${k}:x`);
        const wy = shoreYAt(wx) - 0.008 - satHash01(`${bh.id}:spark:${k}:y`) * 0.05;
        const [sx2, sy2] = toPx(wx, wy);
        if (sx2 < 0 || sx2 > W || sy2 < 0 || sy2 > H) continue;
        const tw2 = 0.5 + 0.5 * Math.sin(animT * (0.6 + satHash01(`${bh.id}:spark:${k}:s`)) + k * 1.7);
        ctx.globalAlpha = 0.05 + 0.13 * tw2;
        ctx.fillRect(sx2, sy2, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    // The recon sweep: the eye overhead passes on a 24s cycle and
    // lays a soft band of light across the field as it goes.
    if (quality === 0) {
      const cyc = animT % 24;
      if (cyc < 6) {
        const fx = -0.25 + (cyc / 6) * 1.6;
        const [sxS] = toPx(fx, 0);
        const bwS = cam.scale * 0.16;
        const grad = ctx.createLinearGradient(sxS - bwS, 0, sxS + bwS, 0);
        grad.addColorStop(0, "rgba(190,225,255,0)");
        grad.addColorStop(0.5, "rgba(190,225,255,0.055)");
        grad.addColorStop(1, "rgba(190,225,255,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(sxS - bwS, 0, bwS * 2, H);
      }
    }
    const [, shoreY] = toPx(0.97, shoreYAt(0.97));
    ctx.fillStyle = "rgba(228,228,231,0.4)";
    ctx.textAlign = "right";
    ctx.fillText(t("beachhead.shore", "THE SHORE — LANDING STRIP"), W - 8, Math.min(H - 8, shoreY + 16));
    ctx.textAlign = "start";

    // Bunkers — PRESENCE AT ARENA SCALE (layout §4, owner Oct 15 2026).
    // The sizing law lives in game/war/beachhead-presence.ts (pinned by
    // tests): glyph floor 14px at fit, sector standards 56–88px at fit,
    // a standard on every held bunker from Band 2 up, radiance halos
    // scaling with the holder's tier. No presence mark under 24px at
    // its band's working zoom — the flag ban.
    const fitScale = W * 0.98;
    const zoomRatio = cam.scale / fitScale;
    const band = presenceBand(zoomRatio);
    const size = bunkerGlyphSize(zoomRatio);
    // Sector leaders: each side's strongest HELD bunker per sector —
    // Band 1 raises its standard there (one pass, layout §1.5).
    // SLICE 1: the pick is satellite-honest. For the viewer's OWN side
    // it stays power-ranked (ownForce power is in the read); for every
    // OTHER holder it uses NO counts at all — largest bunker size
    // first (size is satellite-visible ground truth), then the lowest
    // bunker id.
    const leaders = new Map<string, string>(); // sectorId|ownerKey -> bunkerId
    const leaderPower = new Map<string, number>();
    const leaderRank = new Map<string, { rank: number; id: string }>();
    for (const b of bh.bunkers) {
      if (bunkerViewState(b) !== "held") continue;
      const owner = b.garrison?.owner ?? b.controller;
      if (!owner) continue;
      const key = `${b.sectorId}|${owner.colonyId}|${owner.worldId}`;
      const read = readById.get(b.id);
      if (sameController(owner, viewer)) {
        const p = read?.ownForce?.power ?? 0;
        if (p > (leaderPower.get(key) ?? -1)) {
          leaderPower.set(key, p);
          leaders.set(key, b.id);
        }
      } else {
        const rank = read ? SIZE_RANK[read.size] : 0;
        const cur = leaderRank.get(key);
        if (
          !cur ||
          rank > cur.rank ||
          (rank === cur.rank && b.id.localeCompare(cur.id, undefined, { numeric: true }) < 0)
        ) {
          leaderRank.set(key, { rank, id: b.id });
          leaders.set(key, b.id);
        }
      }
    }
    // ---- FIGURE PLANNING (the parity build): the law module plans
    // this frame's bodies under the screen budget — only sites the
    // frame can see spend from it, mine first, then the Chorus,
    // then presence. The bunker + FOB passes collect draw jobs; the
    // figure pass at the end of the paint stands them on the field.
    const layerState = layers;
    // THE ALTITUDE LAW (Nov 3 2026): at scan the budget is shut —
    // every site aggregates to its split/group marker; descending
    // opens it, and since only on-screen sites spend, the same
    // state resolves into individual figures on the way down.
    const frameFigureSites: { id: string; mode: string; n: number }[] = [];
    let frameMarching = 0;
    let frameDrawn = 0;
    let marchLeft = MARCH_FIGURE_CAP; // spent across this frame's columns
    const figPlans = planFigures(
      figureInputs.filter((inp) => {
        const p = figureSitePos.get(inp.id);
        if (!p) return false;
        const [sx, sy] = toPx(p.x, p.y);
        return sx >= -160 && sx <= W + 160 && sy >= -260 && sy <= H + 160;
      }),
      figureBudgetForZoom(zoomRatio),
    );
    const figureJobs: FigureJob[] = [];
    const inputById = new Map(figureInputs.map((i) => [i.id, i]));
    // The tactical frame's state for this paint (probe + overlays):
    // computed by the tactical pass below and committed at the end.
    let tacticalNow: { bunkerId: string; rings: string[] } | null = null;
    const drawStandard = (
      px: number,
      py: number,
      h: number,
      color: string,
      tier: number | null | undefined,
      splitColor: string | null,
    ) => {
      // Radiance halo — light under the standard (tier 0 = base glow).
      const haloR = radianceHaloRadius(h, tier);
      const halo = ctx.createRadialGradient(px, py, 0, px, py, haloR);
      halo.addColorStop(0, color);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save();
      ctx.globalAlpha = radianceHaloAlpha(tier) * (0.9 + 0.1 * Math.sin(animT * 1.4 + px * 0.017 + py * 0.011));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(px, py, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Pole + flying banner in the holder's color, with a glow edge.
      const top = py - h;
      ctx.strokeStyle = "rgba(226,232,240,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, top);
      ctx.stroke();
      const bw = Math.max(12, h * 0.58);
      const bhgt = Math.max(8, h * 0.4);
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = color;
      // The cloth breathes (ANIMATION LAW): the banner's fly end rides
      // a slow sine, phased by where the standard stands so the whole
      // line never ripples in lockstep.
      const wave = Math.sin(animT * 2.2 + px * 0.021 + py * 0.013) * bhgt * 0.1;
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px + bw, top);
      ctx.lineTo(px + bw - bhgt * 0.35, top + bhgt / 2 + wave);
      ctx.lineTo(px + bw, top + bhgt + wave * 0.55);
      ctx.lineTo(px, top + bhgt);
      ctx.closePath();
      ctx.fill();
      if (splitColor) {
        // Contested: the defender's half of the banner (layout §4.4).
        ctx.fillStyle = splitColor;
        ctx.beginPath();
        ctx.moveTo(px + bw / 2, top);
        ctx.lineTo(px + bw, top);
        ctx.lineTo(px + bw - bhgt * 0.35, top + bhgt / 2 + wave);
        ctx.lineTo(px + bw, top + bhgt + wave * 0.55);
        ctx.lineTo(px + bw / 2, top + bhgt);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    // SUPPLY LINES (Nov 26 2026): the placed lines stand on the
    // ground itself — amber while they haul, rose and broken when
    // cut, a pip at the fed end naming the haul's direction.
    if (layerState.bunkers) {
      for (const line of bh.supplyLines ?? []) {
        const fromB = bh.bunkers.find((x) => x.id === line.fromBunkerId);
        const toB = bh.bunkers.find((x) => x.id === line.toBunkerId);
        if (!fromB || !toB) continue;
        const [fx, fy] = toPx(fromB.x, fromB.y);
        const [tx, ty] = toPx(toB.x, toB.y);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(tx, ty);
        if (line.cutAt) {
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = "rgba(248,113,113,0.85)";
        } else {
          ctx.strokeStyle = "rgba(251,191,36,0.75)";
        }
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(tx, ty, 3, 0, Math.PI * 2);
        ctx.fillStyle = line.cutAt ? "#f87171" : "#fbbf24";
        ctx.fill();
        ctx.restore();
      }
    }
    for (const b of bh.bunkers) {
      const [px, py] = toPx(b.x, b.y);
      if (px < -80 || px > W + 80 || py < -160 || py > H + 80) continue;
      const vState = bunkerViewState(b);
      const color = ownerColor(b, viewer);
      const owner = b.conversion?.by ?? b.garrison?.owner ?? b.controller;
      const isLeader = !!owner && leaders.get(`${b.sectorId}|${owner.colonyId}|${owner.worldId}`) === b.id;
      const stdH = vState === "empty" ? 0 : standardHeight(zoomRatio, size, isLeader && vState === "held");
      if (layerState.bunkers && stdH > 0 && owner) {
        const defender = vState === "contested" ? b.conversion?.defender : null;
        const splitColor = defender
          ? sameController(defender, viewer)
            ? COLOR.mine
            : defender.colonyId === "chorus"
              ? COLOR.chorus
              : holderColor(defender.colonyId)
          : null;
        drawStandard(px, py - size * 0.65, stdH, color, owner.radianceTier, splitColor);
      }
      // THE BUNKER ITSELF — a real fortification from orbit (owner,
      // Oct 25 2026: the flat colour-filled blockhouse is dead). A
      // cached top-down sprite: earthwork berm with dirt grain, an
      // armored roof with panel seams, rivets, hatch and a gun slit
      // facing the shore, a baked ground shadow — and the holder's
      // colour as PAINTED MARKINGS (a band across the roof, emissive
      // pips), never a flood fill. Empty positions stand as the open
      // dug pit; conversion works wear scaffold poles and a tarp.
      // Footprints honour the true sizes: outpost < bastion <
      // fortress, inside the presence law's glyph.
      const bRead = readById.get(b.id);
      const rankScale = bRead?.size === "fortress" ? 1.3 : bRead?.size === "bastion" ? 1.06 : 0.88;
      const padW = size * 1.6 * rankScale;
      const padH = padW * (BUNKER_SPRITE.padH / BUNKER_SPRITE.padW);
      const spriteState = vState === "empty" ? "open" : vState === "converting" ? "scaffold" : "roof";
      const spr = bunkerSprite(bRead?.size ?? "bastion", spriteState, color, WORLD_CONFIG_PUBLIC.raceLock);
      const drawW = padW * (BUNKER_SPRITE.w / BUNKER_SPRITE.padW);
      const drawH = drawW * (BUNKER_SPRITE.h / BUNKER_SPRITE.w);
      if (layerState.bunkers) {
        ctx.drawImage(
          spr,
          px - drawW * (BUNKER_SPRITE.cx / BUNKER_SPRITE.w),
          py - drawH * (BUNKER_SPRITE.cy / BUNKER_SPRITE.h),
          drawW,
          drawH,
        );
      }
      // FIGURE JOB for this bunker: the plan the law struck, mustered
      // behind the pad (landward — the rear edge the men stand on).
      {
        const plan = figPlans.get(b.id);
        if (plan && plan.mode !== "none") {
          figureJobs.push({
            plan,
            allegiance: owner && sameController(owner, viewer) ? "mine" : owner?.colonyId === "chorus" ? "chorus" : "other",
            x: px,
            feetY: py - padH / 2 - 2,
            color,
          });
        }
      }
      if (layerState.bunkers && vState === "contested") {
        // The fight for the roof, read as a wash over real armor:
        // the defender's colour holds the seaward half, the
        // attacker's the landward — a tint the roof shows through,
        // not two crayon halves.
        const defender = b.conversion?.defender;
        const defColor = defender ? colorForOwner(defender, viewer) : COLOR.chorus;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(px - padW * 0.45, py - padH * 0.42, padW * 0.9, padH * 0.84, 4);
        ctx.clip();
        ctx.globalAlpha = 0.20;
        ctx.fillStyle = defColor;
        ctx.fillRect(px - padW * 0.45, py, padW * 0.9, padH * 0.42);
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = color;
        ctx.fillRect(px - padW * 0.45, py - padH * 0.42, padW * 0.9, padH * 0.42);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      // The defenses, as the machines they are (satellite law:
      // outside defenses are visible from orbit — the read carries
      // them for every bunker). Emplaced kit AND pack-fielded
      // turrets ring the pad's seaward arc together, each kind drawn
      // as itself from above; a machine still on the crane rises
      // through its frame as the work lands.
      //
      // Drawn at EVERY presence band (owner's walk, Oct 31 2026:
      // the old band>=2 gate meant the opening zoom — the view a
      // player actually lands on — drew NO turret at all, built or
      // not: "I don't see them… I don't know what I've got built").
      // The glyph floor keeps a standing gun legible at fit zoom,
      // and my own turrets record their drawn spots as hit regions,
      // so the gun itself is tappable into its card.
      const kit = bRead?.defenses ?? [];
      const fieldedKit = fieldedByBunker.get(b.id) ?? [];
      const ring: { kind: TurretKind; readyAt?: number; placedAt?: number; card?: TurretCardRef; ghost?: boolean; ghostOk?: boolean; wrecked?: boolean }[] = [];
      kit.forEach((k, i) => {
        if (!(k.kind in TURRETS)) return;
        ring.push({
          kind: k.kind as TurretKind,
          readyAt: (k as { readyAt?: number }).readyAt,
          placedAt: (k as { placedAt?: number }).placedAt,
          // TURRET DEATH: a wreck still stands on its mount — it
          // rings as its ruin, and its card carries CLEAR WRECK.
          wrecked: kitWrecked(k),
          card: bunkerAnswersToMe(b) ? { source: "kit", bunkerId: b.id, index: i } : undefined,
        });
      });
      for (const f of fieldedKit) {
        ring.push({
          kind: f.kind as TurretKind,
          readyAt: f.status === "building" ? f.readyAt : undefined,
          placedAt: f.deployedAt ?? f.readyAt - FIELD_TURRET_BUILD_MS,
          wrecked: fieldedWrecked(f),
          card: { source: "fielded", turretId: f.id },
        });
      }
      // THE PLACEMENT GHOST (owner, Oct 31 2026 ~22:05 EDT): while a
      // pack placement is armed, the selected bunker carries a ghost
      // of the kind's face in its next ring slot — translucent, ringed
      // green when this ground takes the gun (the model's own
      // deployGate verdict, real held verdict) and red when it
      // refuses, so valid and invalid read on the map itself, before
      // anything is committed.
      if (placingKind && selectedId === b.id) {
        const gate = deployGate(packState, defenseLevel, {
          kind: placingKind, spotId: b.id, chair: "bench",
        });
        ring.push({ kind: placingKind, ghost: true, ghostOk: gate.ok });
      }
      let clusterBottom = padH / 2;
      if (layerState.bunkers && ring.length > 0) {
        const n = ring.length;
        // THE SPREAD (Nov 1 2026): fixed ring slots — see
        // turretRingSlots. A crowded bunker shrinks its guns a step
        // (18px half-width at 5–7 guns, 15px at 8+) so the solved
        // ring stays a ring a player can read, not a sun.
        const twBase = Math.min(30, Math.max(15, size * 0.62));
        const tw = n >= 8 ? Math.min(twBase, 15) : n >= 5 ? Math.min(twBase, 18) : twBase;
        const slots = turretRingSlots(n, tw, padW, padH);
        ring.forEach((entry, i) => {
          const kind = entry.kind;
          const slot = slots[i];
          const txp = px + slot.dx;
          const typ = py + slot.dy;
          clusterBottom = Math.max(clusterBottom, slot.dy + tw);
          if (entry.card) turretHitsRef.current.push({ x: txp, y: typ, r: slot.hitR, card: entry.card });
          const readyAt = entry.readyAt;
          if (entry.ghost) {
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.drawImage(turretSprite(kind), txp - tw, typ - tw, tw * 2, tw * 2);
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(txp, typ, tw + 3, 0, Math.PI * 2);
            ctx.strokeStyle = entry.ghostOk ? "#34d399" : "#fb7185";
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.restore();
          } else if (typeof readyAt === "number" && readyAt > liveNow) {
            const placedAt = entry.placedAt ?? readyAt - 1;
            const p = Math.min(1, Math.max(0, 1 - (readyAt - liveNow) / Math.max(1, readyAt - placedAt)));
            ctx.save();
            ctx.globalAlpha = 0.9;
            ctx.drawImage(turretFrameSprite(kind), txp - tw, typ - tw, tw * 2, tw * 2);
            ctx.globalAlpha = 0.3 + 0.7 * p;
            const sh = TURRET_SPRITE.size * p;
            ctx.drawImage(
              turretSprite(kind),
              0, TURRET_SPRITE.size - sh, TURRET_SPRITE.size, sh,
              txp - tw, typ + tw - 2 * tw * p, tw * 2, 2 * tw * p,
            );
            // PROGRESS on the map itself (owner, Oct 31 2026 ~22:05
            // EDT): a thin bar under a building gun fills as the
            // raise completes — the construction window reads at a
            // glance on the beachhead, not only as ledger minutes.
            ctx.globalAlpha = 1;
            ctx.fillStyle = "rgba(255,255,255,0.25)";
            ctx.fillRect(txp - tw, typ + tw + 3, tw * 2, 3);
            ctx.fillStyle = "#34d399";
            ctx.fillRect(txp - tw, typ + tw + 3, tw * 2 * p, 3);
            ctx.restore();
          } else if (entry.wrecked) {
            // TURRET DEATH: the ruin stands where the gun fell.
            ctx.drawImage(turretWreckSprite(kind), txp - tw, typ - tw, tw * 2, tw * 2);
          } else {
            ctx.drawImage(turretSprite(kind), txp - tw, typ - tw, tw * 2, tw * 2);
          }
        });
      }
      if (vState === "converting" || vState === "contested") smokeSpots.push({ x: px, y: py });
      if (layerState.bunkers && (vState === "converting" || vState === "contested")) {
        // The conversion ring, promoted (layout §4.4): it rides the
        // standard's base at 3px, and a PAUSED (contested) ring sweeps
        // no animation — it is drawn dimmed and still.
        const p = conversionProgress(bh, b, liveNow);
        ctx.beginPath();
        ctx.arc(px, py, size * 0.8 + 5, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
        ctx.strokeStyle = COLOR.convertingRing;
        ctx.globalAlpha = vState === "contested" ? 0.45 : 1;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (layerState.bunkers && selectedId === b.id) {
        ctx.beginPath();
        ctx.arc(px, py, size * 0.8 + 8, 0, Math.PI * 2);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // Strength dot-count at high zoom: garrison headcount under the
      // glyph — ONLY for the viewer's own forces (slice 1, ruling 1:
      // a satellite never reads another holder's count, even mid-
      // attack). The read's ownForce covers the own garrison, the own
      // conversion crew, and — in a contested bunker — the viewer's
      // own defenderForce re-entered inside.
      // THE GLANCE BADGE (owner, Nov 1 2026: "the bunker itself must
      // show, WITHOUT a click: whether it's supplied, HOW MUCH it
      // has, and WHAT GUNS are placed there — by the time the war is
      // done I'm still reading"). A HUD chip under the pad: depot
      // bar + number, a starved warning, and the gun roster as mini
      // faces. SATELLITE HONESTY: the depot read rides the read's
      // ownDepot — granted only to the holder — so another holder's
      // chip shows his guns (public) and NEVER his numbers or fed
      // state. The starved verdict is the judge's own plan
      // (turretFeedPlanCombined): a ready gun the plan leaves unfed
      // marks the whole bunker.
      let badgeBottom = 0;
      {
        const ownDepot = bRead?.ownDepot ?? null;
        const hasGuns = ring.length > 0;
        const showBadge = layerState.bunkers && (ownDepot !== null || (hasGuns && (band >= 2 || isLeader))) && vState !== "empty";
        if (showBadge) {
          const starved = ownDepot ? bunkerStarved(b) : false;
          const mini = Math.max(12, Math.min(17, size * 0.55));
          const shownRing = ring.slice(0, 6);
          const overflow = ring.length - shownRing.length;
          ctx.font = "bold 10px system-ui, sans-serif";
          const depotText = ownDepot ? `${ownDepot.units}/${ownDepot.cap}` : "";
          const depotTextW = ownDepot ? ctx.measureText(depotText).width : 0;
          const barW = 34;
          const line1W = ownDepot ? (starved ? 15 : 0) + barW + 4 + depotTextW : 0;
          const rosterW = hasGuns
            ? shownRing.length * (mini + 2) - 2 + (overflow > 0 ? ctx.measureText(`+${overflow}`).width + 5 : 0)
            : 0;
          const chipW = Math.max(line1W, rosterW) + 10;
          const chipH = (ownDepot ? 13 : 0) + (hasGuns ? mini + 4 : 0) + 6;
          const chipCx = Math.min(Math.max(px, chipW / 2 + 4), Math.max(chipW / 2 + 4, W - chipW / 2 - 4));
          const chipX = chipCx - chipW / 2;
          const chipY = py + clusterBottom + 4;
          ctx.save();
          ctx.fillStyle = "rgba(2,6,14,0.80)";
          ctx.beginPath();
          ctx.roundRect(chipX, chipY, chipW, chipH, 4);
          ctx.fill();
          let cy = chipY + 3;
          if (ownDepot) {
            let bx = chipX + 5;
            if (starved) {
              ctx.save();
              ctx.globalAlpha = 0.7 + 0.3 * Math.sin(animT * 3.2);
              ctx.fillStyle = "#fbbf24";
              ctx.font = "11px system-ui, sans-serif";
              ctx.fillText("⚠", bx, cy + 10);
              ctx.restore();
              ctx.font = "bold 10px system-ui, sans-serif";
              bx += 15;
            }
            ctx.fillStyle = "rgba(255,255,255,0.18)";
            ctx.fillRect(bx, cy + 3, barW, 5);
            const frac = ownDepot.cap > 0 ? Math.min(1, Math.max(0, ownDepot.units / ownDepot.cap)) : 0;
            ctx.fillStyle = starved ? "#f87171" : "#34d399";
            if (frac > 0) ctx.fillRect(bx, cy + 3, barW * frac, 5);
            ctx.fillStyle = "#e4e4e7";
            ctx.fillText(depotText, bx + barW + 4, cy + 10);
            cy += 13;
          }
          if (hasGuns) {
            let mx = chipX + 5;
            for (const entry of shownRing) {
              const ra = entry.readyAt;
              const building = typeof ra === "number" && ra > liveNow;
              if (building) ctx.globalAlpha = 0.45;
              ctx.drawImage(turretSprite(entry.kind), mx, cy, mini, mini);
              ctx.globalAlpha = 1;
              if (building) {
                const placedAt = entry.placedAt ?? 0;
                const p = Math.min(1, Math.max(0, 1 - (ra - liveNow) / Math.max(1, ra - placedAt)));
                ctx.fillStyle = "#fbbf24";
                ctx.fillRect(mx, cy + mini - 2, mini * p, 2);
              }
              mx += mini + 2;
            }
            if (overflow > 0) {
              ctx.fillStyle = "#e4e4e7";
              ctx.font = "bold 10px system-ui, sans-serif";
              ctx.fillText(`+${overflow}`, mx + 1, cy + mini - 3);
            }
            cy += mini + 4;
          }
          ctx.restore();
          badgeBottom = chipY + chipH;
        }
      }
      let under = Math.max(py + size * 0.65 + 12, badgeBottom > 0 ? badgeBottom + 9 : 0);
      const ownTotal = readById.get(b.id)?.ownForce?.total ?? 0;
      if (layerState.bunkers && size >= 16 && vState !== "empty" && ownTotal > 0) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(ownTotal), px, under);
        ctx.textAlign = "start";
        under += 11;
      }
      // Nameplates (layout §4.2): Band 1 plates the standard-bearers;
      // Bands 2–3 plate every non-empty bunker. Your own are always
      // plated; the front never becomes label soup.
      const plateIt =
        layerState.bunkers &&
        vState !== "empty" &&
        !!owner &&
        (band >= 2 || isLeader || sameController(owner, viewer));
      if (plateIt && owner) {
        const name = owner.allianceName ? `${owner.colonyName} · ${owner.allianceName}` : owner.colonyName;
        ctx.font = "600 11px system-ui, sans-serif";
        const tw = ctx.measureText(name).width;
        const cxp = Math.min(Math.max(px, tw / 2 + 6), Math.max(tw / 2 + 6, W - tw / 2 - 6));
        ctx.fillStyle = "rgba(2,6,14,0.78)";
        ctx.beginPath();
        ctx.roundRect(cxp - tw / 2 - 5, under - 9, tw + 10, 15, 4);
        ctx.fill();
        ctx.fillStyle = sameController(owner, viewer) ? "#a7f3d0" : "#e4e4e7";
        ctx.textAlign = "center";
        ctx.fillText(name, cxp, under + 2);
        ctx.textAlign = "start";
      }
    }

    // ---- THE COMMAND CENTER (the Ground Door, seen from orbit) ---
    // The ground's one way home stands at rear-center (ground-model's
    // door, in this view's own normalized coords). From the wide view
    // it reads as an amber diamond with a lit door notch on its shore
    // side, ringed on a slow pulse — the way home is findable BEFORE
    // boots ever touch the ground.
    {
      const [ccx, ccy] = toPx(COMMAND_DOOR_NORM.x, COMMAND_DOOR_NORM.y);
      if (ccx > -40 && ccx < W + 40 && ccy > -40 && ccy < H + 40) {
        const s = Math.max(7, Math.min(13, cam.scale * 0.02));
        const pulse = 0.5 + 0.5 * Math.sin(animT * 1.6);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 180, 84, ${0.35 + 0.3 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ccx, ccy, s * (1.3 + 0.16 * pulse), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#ffb454";
        ctx.beginPath();
        ctx.moveTo(ccx, ccy - s);
        ctx.lineTo(ccx + s * 0.72, ccy);
        ctx.lineTo(ccx, ccy + s);
        ctx.lineTo(ccx - s * 0.72, ccy);
        ctx.closePath();
        ctx.fill();
        // The door notch — lit, on the shore side of the marker.
        ctx.fillStyle = "#fff7e8";
        ctx.fillRect(ccx - s * 0.15, ccy + s * 0.05, s * 0.3, s * 0.5);
        ctx.restore();
      }
    }

    // ---- Marching columns (slice 2, ruling 3): movement is satellite
    // truth, so every column on the road is drawn — now as what it is:
    // a convoy with bodies on the ground. A lead carrier in the
    // owner's colours (a painted stripe, never a bare dot), two
    // trailing hulls in its dust, all of it GLIDING along the road on
    // the wall clock (ANIMATION LAW) instead of stepping with the
    // coarse tick. A thin line back along the route is drawn for the
    // viewer's OWN columns only (ownForce present) — another holder's
    // road is never traced, and no column's counts are ever painted.
    for (const col of columns) {
      const span = col.arriveAt - col.departAt;
      const frac = span > 0 ? Math.min(1, Math.max(0, (liveNow - col.departAt) / span)) : 1;
      const wx = col.fromX + (col.toX - col.fromX) * frac;
      const wy = col.fromY + (col.toY - col.fromY) * frac;
      const [px, py] = toPx(wx, wy);
      if (px < -40 || px > W + 40 || py < -40 || py > H + 40) continue;
      const color = colorForOwner(col.owner, viewer);
      const own = !!col.ownForce;
      const [tx, ty] = toPx(col.toX, col.toY);
      if (own) {
        // THE MARCH DRAWS ITS LINE (owner, Oct 27 2026 07:09 — item
        // 14: "I have no trailer lines — I don't even know if it's
        // actually coming; it says it is on the clock, but I have no
        // movement saying that it's coming"). The old read drew only
        // the TRAVELED segment at 1.5px / α0.45 — at phone zoom it
        // read as nothing. Now the owner's own march shows the WHOLE
        // road: the route ahead dashed and faint (where it WILL go),
        // the road covered solid and bright (where it HAS been), the
        // column gliding on the same wall clock the arrival resolves
        // by (clock and picture agreeing — the math makes it real),
        // and the destination ringed with its minutes out. Another
        // holder's road is still never traced (satellite honesty).
        const [ox, oy] = toPx(col.fromX, col.fromY);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
        // Destination: a ring that closes as the column nears, and
        // the minutes out, painted at the target.
        const minsOut = Math.max(1, Math.ceil((col.arriveAt - liveNow) / 60_000));
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 10 + 3 * Math.sin(animT * 2.4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = color;
        ctx.font = "600 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${minsOut} min`, tx, ty - 16);
        ctx.restore();
      }
      const ang = Math.atan2(ty - py, tx - px);
      const zoomRatio = cam.scale / (W * 0.98);
      const vw = Math.min(64, Math.max(26, 34 * Math.sqrt(zoomRatio))) * (own ? 1 : 0.88);
      const vh = vw * (116 / 168);
      // Dust kicked up behind the column, drifting on the wind.
      if (quality < 2) {
        const dust = puffSprite("dust");
        for (let dIdx = 0; dIdx < 3; dIdx++) {
          const ph = (animT * 0.55 + dIdx * 0.37 + (col.departAt % 7) * 0.11) % 1;
          const back = (dIdx + 1) * vw * 0.4 + ph * vw * 0.5;
          const dxp = px - Math.cos(ang) * back;
          const dyp = py - Math.sin(ang) * back + ph * 5;
          const ds = vw * (0.45 + ph * 0.75);
          ctx.save();
          ctx.globalAlpha = 0.10 * (1 - ph) + 0.02;
          ctx.drawImage(dust, dxp - ds / 2, dyp - ds / 2, ds, ds);
          ctx.restore();
        }
      }
      // Trailing hulls, holding the road behind the lead.
      const speck = convoySpeckSprite();
      for (let sIdx = 2; sIdx >= 1; sIdx--) {
        const back = sIdx * vw * 0.92;
        const lat = Math.sin(animT * 0.7 + sIdx * 2.1 + col.departAt) * 2;
        const sxp = px - Math.cos(ang) * back - Math.sin(ang) * lat;
        const syp = py - Math.sin(ang) * back + Math.cos(ang) * lat;
        const sw = vw * 0.52;
        const sh = sw * (56 / 84);
        ctx.save();
        ctx.translate(sxp, syp);
        ctx.rotate(ang);
        ctx.drawImage(speck, -sw / 2, -sh / 2, sw, sh);
        ctx.restore();
      }
      // The lead carrier, nose on the road.
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.drawImage(convoySprite(color), -vw / 2, -vh / 2, vw, vh);
      ctx.restore();
      // Direction tick toward the destination.
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(ang) * (vw * 0.36 + 2), py + Math.sin(ang) * (vw * 0.36 + 2));
      ctx.lineTo(px + Math.cos(ang) * (vw * 0.36 + 9), py + Math.sin(ang) * (vw * 0.36 + 9));
      ctx.stroke();
      ctx.restore();
      // MARCHING FIGURES (Nov 3 2026): MY column's men walk with it —
      // the rep file of its own real parts (ownForce counts, the only
      // composition the satellite read hands out for a column),
      // standing in a trailing file at the column's true interpolated
      // position, wearing the travel facing. They glide because the
      // position itself glides on the wall clock the arrival resolves
      // by — no parallel sim. At scan altitude the convoy alone is
      // the aggregate; the file resolves as the commander descends,
      // under the shared march cap. Another holder's column carries
      // no composition in the read, so no figures are invented for it.
      if (own && col.ownForce && layerState.mine && zoomRatio >= SCAN_FIGURES_ZOOM && marchLeft > 0) {
        const heading = Math.atan2(col.toY - col.fromY, col.toX - col.fromX);
        const figs = marchingFigures(col.ownForce.counts, heading, marchLeft);
        marchLeft -= figs.length;
        const figH = figureHeightPx(zoomRatio) * 0.92;
        figs.forEach((spec, i) => {
          const img = figureBodyFor("mine", state.race ?? null, spec.kind, spec.dir);
          if (!img) return;
          const w = figH * (img.naturalWidth / Math.max(1, img.naturalHeight));
          const back = vh * 0.55 + i * figH * 0.34;
          const lat = (i % 2 === 0 ? -1 : 1) * figH * 0.16;
          const fx = px - Math.cos(ang) * back - Math.sin(ang) * lat;
          const fy = py - Math.sin(ang) * back + Math.cos(ang) * lat;
          ctx.drawImage(img, fx - w / 2, fy + figH * 0.12 - figH, w, figH);
          frameMarching++;
          frameDrawn++;
        });
      }
    }

    // ---- Smoke + ember breath (ANIMATION LAW): the war is still
    // warm. Seeded scorch vents smoulder along the ground (the bake
    // scarred them; here they breathe), and works under conversion
    // or contest smoke where the fighting is. Every wisp is a pure
    // function of the rAF clock — deterministic, weightless, and it
    // sheds whole under the governor rather than ever going choppy.
    if (quality < 2) {
      const smoke = puffSprite("smoke");
      const ventSpots = scorchVents(bh.id)
        .filter((v) => v.ember)
        .map((v) => {
          const [sx, sy] = toPx(v.x, v.y);
          return { x: sx, y: sy, r: v.r, vent: true };
        });
      const workSpots = smokeSpots.map((s) => ({ x: s.x, y: s.y, r: 0.016, vent: false }));
      for (const s of [...ventSpots, ...workSpots]) {
        if (s.x < -60 || s.x > W + 60 || s.y < -80 || s.y > H + 60) continue;
        const base = Math.max(9, s.r * cam.scale * 1.5);
        for (let pi = 0; pi < 3; pi++) {
          const ph = (animT * 0.055 + pi * 0.37 + s.x * 0.0013 + s.y * 0.0007) % 1;
          const riseH = base * (s.vent ? 2.8 : 3.6);
          const drift = ph * cam.scale * 0.018;
          const cxp = s.x - drift + Math.sin(animT * 0.5 + pi * 2 + s.y * 0.01) * 2.5 * ph;
          const cyp = s.y - ph * riseH;
          const sc = base * (0.55 + ph * 1.5);
          ctx.save();
          ctx.globalAlpha = Math.sin(ph * Math.PI) * (quality === 0 ? 0.17 : 0.10);
          ctx.translate(cxp, cyp);
          ctx.rotate(ph * 1.3 + pi);
          ctx.drawImage(smoke, -sc / 2, -sc / 2, sc, sc);
          ctx.restore();
        }
        if (s.vent && quality === 0) {
          // The ember heart of the vent, breathing.
          const pulse = 0.5 + 0.5 * Math.sin(animT * 1.7 + s.x * 0.05 + s.y * 0.03);
          const gr = Math.max(3, base * 0.3);
          const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, gr * 2.2);
          g.addColorStop(0, `rgba(255,140,50,${(0.20 + 0.16 * pulse).toFixed(3)})`);
          g.addColorStop(1, "rgba(255,90,20,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(s.x, s.y, gr * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // FORWARD BASES on the wide picture: an amber diamond on the
    // border where each base stands, its held ground ringed, the name
    // under it. Amber = logistics, never a bunker color — the eye
    // learns "that diamond feeds the line" in one look. The pending
    // placement spot pulses the same amber so the tap reads before
    // the ledger confirms it.
    for (const s of fbSites) {
      const [sx, sy] = toPx(s.x, s.y);
      // FIGURE JOB at the base: my staged troops stand at their FOB,
      // the posted hero at their head (the plan carries him).
      {
        const plan = figPlans.get(s.id);
        if (plan && plan.mode !== "none") {
          figureJobs.push({ plan, allegiance: "mine", x: sx, feetY: sy - 16, color: COLOR.mine });
        }
      }
      const rx = (60 / 520) * cam.scale;
      const ry = (60 / 320) * cam.scale * ySquash;
      ctx.strokeStyle = s.id === fbSiteId ? "rgba(252,211,77,0.75)" : "rgba(252,211,77,0.35)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      const d = Math.max(7, Math.min(13, cam.scale * 0.022));
      ctx.beginPath();
      ctx.moveTo(sx, sy - d);
      ctx.lineTo(sx + d, sy);
      ctx.lineTo(sx, sy + d);
      ctx.lineTo(sx - d, sy);
      ctx.closePath();
      ctx.fillStyle = "#f59e0b";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(253,230,138,0.95)";
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.name, sx, sy + d + 12);
      ctx.textAlign = "start";
    }
    if (fbPlacing && fbSpot) {
      const [sx, sy] = toPx(fbSpot.x, fbSpot.y);
      const pulse = 0.6 + 0.4 * Math.sin(animT * 3);
      ctx.strokeStyle = `rgba(252,211,77,${(0.55 + 0.35 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2;
      const d = 12;
      ctx.beginPath();
      ctx.moveTo(sx, sy - d);
      ctx.lineTo(sx + d, sy);
      ctx.lineTo(sx, sy + d);
      ctx.lineTo(sx - d, sy);
      ctx.closePath();
      ctx.stroke();
    }

    // ---- TACTICAL FRAME + RANGE OVERLAYS (owner, Nov 1 2026: the
    // bunker tactical map IS the section; "we need those turret
    // overlays — this is where I plant an Aegis"). Past the tactical
    // zoom floor the camera is looking at about a section: the
    // section holding the anchor bunker frames up as the working
    // map — its border lit, its size spoken on the frame, room to
    // fall back and regroup inside it. The anchor is the bunker
    // nearest the frame's heart when the ladder crosses in, and it
    // HOLDS while it stays in frame (panning the working map never
    // silently re-anchors to another man's ground).
    {
      const minRatio = tacticalMinZoomRatio(bh.sectors.length);
      let anchor: Bunker | null = null;
      if (zoomRatio >= minRatio) {
        const inFrame = (b: Bunker) => {
          const [bx, by] = toPx(b.x, b.y);
          return bx >= -40 && bx <= W + 40 && by >= -80 && by <= H + 80;
        };
        const held = tacticalAnchorRef.current
          ? bh.bunkers.find((b) => b.id === tacticalAnchorRef.current && inFrame(b)) ?? null
          : null;
        if (held) anchor = held;
        else {
          let bestD = Infinity;
          for (const b of bh.bunkers) {
            if (!inFrame(b)) continue;
            const [bx, by] = toPx(b.x, b.y);
            const d = Math.hypot(bx - W / 2, by - H / 2);
            if (d < bestD) { bestD = d; anchor = b; }
          }
        }
      }
      tacticalAnchorRef.current = anchor?.id ?? null;
      if (anchor) {
        const frame = sectionFrameOf(bh, anchor);
        if (frame) {
          const [fx0] = toPx(frame.x0, 0);
          const [fx1] = toPx(frame.x1, 0);
          const [, fyTop] = toPx(0, 1);
          const [, fyBot] = toPx(0, 0);
          ctx.save();
          ctx.strokeStyle = "rgba(125,211,252,0.55)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([10, 6]);
          ctx.strokeRect(fx0, fyTop, fx1 - fx0, fyBot - fyTop);
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(2,6,14,0.72)";
          const label = t("beachhead.tacticalLabel", "TACTICAL — {label} · section {n} m across · room to fall back and regroup", {
            label: bunkerLabelOf(anchor), n: "1,609",
          });
          ctx.font = "600 11px system-ui, sans-serif";
          const lw = ctx.measureText(label).width;
          const lx = Math.min(Math.max(fx0 + 4, 4), Math.max(4, W - lw - 14));
          const ly = Math.max(14, fyTop + 6);
          ctx.beginPath();
          ctx.roundRect(lx - 4, ly - 11, lw + 8, 17, 4);
          ctx.fill();
          ctx.fillStyle = "#bae6fd";
          ctx.fillText(label, lx, ly + 2);
          ctx.restore();
        }
      }
      // RANGE ARCS — every gun's true reach, ledger-priced, drawn
      // over the ground it covers. The reach is public (defenses
      // are satellite truth), the INTENT stays the commander's own.
      // COLOR IS CLASS (owner, Nov 2 2026 — Martian's slate):
      // artillery blue, radius red, standard green, so class reads
      // before identity; the DASH still carries allegiance (mine
      // solid, the enemy's dashed, other players' dotted). FOCUS
      // (same ruling): while a gun's info sheet is open — the
      // ledger card, the map gun card — ITS ring alone stands at
      // full strength, labeled with its name and range in plain
      // meters; every other ring dims to a ghost, and closing the
      // sheet restores the overlay exactly as it was (the focus is
      // derived from the open card, never stored over the switch).
      // In the tactical frame every in-frame gun rings; at scan the
      // overlay rings only the guns whose reach the frame can see —
      // the focused gun always rings: he asked for that one.
      const resolveRingCard = (card: TurretCardRef | null): { bunkerId: string; kind: TurretKind } | null => {
        if (!card) return null;
        if (card.source === "kit") {
          const b = bh.bunkers.find((x) => x.id === card.bunkerId);
          const k = (b?.emplaced ?? [])[card.index]?.kind;
          return b && k && k in TURRETS ? { bunkerId: b.id, kind: k as TurretKind } : null;
        }
        const f = packState.fielded.find((x) => x.id === card.turretId);
        return f ? { bunkerId: f.spotId, kind: f.kind as TurretKind } : null;
      };
      const ringFocus = resolveRingCard(mapGun?.card ?? null) ?? resolveRingCard(turretCard);
      const ringKinds: string[] = [];
      const paintedRings: RingPaint[] = [];
      if (layerState.overlays || ringFocus) {
        for (const gun of gunSites) {
          const spec = TURRETS[gun.kind];
          if (!spec) continue;
          const isFocused = !!ringFocus && gun.spotId === ringFocus.bunkerId && gun.kind === ringFocus.kind;
          const mode = ringModeFor(layerState.overlays, !!ringFocus, isFocused);
          if (mode === "hidden") continue;
          const [gx, gy] = toPx(gun.x, gun.y);
          const { rx, ry } = rangeRadiiWu(bh, spec.rangeM ?? 0);
          const rpx = rx * cam.scale;
          const rpy = ry * cam.scale * ySquash;
          if (rpx < 6) continue;
          if (gx + rpx < -20 || gx - rpx > W + 20 || gy + rpy < -20 || gy - rpy > H + 20) continue;
          if (mode !== "full" && !anchor && zoomRatio < 1.6 && rpx > W * 1.4) continue; // a continent-wide ring at scan is noise, not news
          ringKinds.push(gun.kind);
          const cls = turretClassOf(spec);
          const color = TURRET_CLASS_RING_COLOR[cls.id];
          const alpha = mode === "full" ? 0.95 : mode === "ghost" ? 0.1 : gun.allegiance === "mine" ? 0.5 : gun.allegiance === "chorus" ? 0.5 : 0.45;
          const rec: RingPaint = { kind: gun.kind, spotId: gun.spotId, cx: gx, cy: gy, rxPx: rpx, ryPx: rpy, color, alpha, mode };
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(gx, gy, rpx, rpy, 0, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(color, alpha);
          ctx.lineWidth = mode === "full" ? 2.6 : mode === "ghost" ? 1 : gun.allegiance === "mine" ? 1.6 : 1.3;
          ctx.setLineDash(mode === "full" ? [] : gun.allegiance === "mine" ? [] : gun.allegiance === "chorus" ? [7, 5] : [2, 4]);
          ctx.stroke();
          ctx.restore();
          if (mode === "full") {
            // The label rides the gun, not the ring's edge — a
            // 4,828 m ring's edge is in the next county; the name
            // and the number stand where the gun stands.
            const label = `${t(`beachhead.turret.${gun.kind}`, spec.name)} — ${spec.rangeM.toLocaleString("en-US")} m`;
            rec.label = label;
            ctx.save();
            ctx.font = "600 12px system-ui, sans-serif";
            const tw = ctx.measureText(label).width;
            const lx = Math.min(Math.max(gx - tw / 2, 6), Math.max(6, W - tw - 12));
            const ly = Math.min(Math.max(gy - 30, 16), H - 10);
            ctx.beginPath();
            ctx.roundRect(lx - 6, ly - 12, tw + 12, 20, 5);
            ctx.fillStyle = "rgba(2,6,14,0.88)";
            ctx.fill();
            ctx.strokeStyle = hexA(color, 0.8);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = "#f4f4f5";
            ctx.fillText(label, lx, ly + 3);
            ctx.restore();
          }
          paintedRings.push(rec);
        }
      }
      ringPaintRef.current = paintedRings;
      tacticalNow = anchor ? { bunkerId: anchor.id, rings: ringKinds } : null;
    }
    tacticalRef.current = tacticalNow;

    // ---- ORDNANCE IN FLIGHT (owner, Nov 2 2026) ------------------------
    // Heavy shells are DRAWN in the air: the track is the true arc
    // between the judge's real launch and target points, the shell's
    // place on it interpolated from the judge's real flight window
    // (firedAt → landAt). Nothing here invents a shot: no ordnance
    // record, no shell. A landed shell's track lingers fading for the
    // read's 12 s grace (a fresh contrail), then is gone. The shell
    // rides ABOVE its ground shadow — height from the arc's sine —
    // so a watcher reads both where it is and where it will land.
    if (layerState.overlays && satRead) {
      for (const o of satRead.ordnance) {
        const [x1, y1] = toPx(o.fromX, o.fromY);
        const [x2, y2] = toPx(o.toX, o.toY);
        const distPx = Math.hypot(x2 - x1, y2 - y1);
        const arcPx = Math.max(16, Math.min(72, distPx * 0.22));
        const inFlight = now >= o.firedAt && now <= o.landAt;
        const landedAgo = now - o.landAt;
        if (!inFlight && (landedAgo < 0 || landedAgo > 12_000)) continue;
        const frac = inFlight
          ? Math.min(1, Math.max(0, (now - o.firedAt) / Math.max(1, o.landAt - o.firedAt)))
          : 1;
        const fade = inFlight ? 1 : Math.max(0, 1 - landedAgo / 12_000);
        ctx.save();
        ctx.globalAlpha = (inFlight ? 0.55 : 0.3) * fade;
        ctx.strokeStyle = o.kind === "trebuchet" ? "#ffd166" : "#7dd3fc";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        const SEG = 18;
        for (let i = 0; i <= SEG; i++) {
          const t = (i / SEG) * frac;
          const gx = x1 + (x2 - x1) * t;
          const gy = y1 + (y2 - y1) * t - Math.sin(Math.PI * t) * arcPx;
          if (i === 0) ctx.moveTo(gx, gy);
          else ctx.lineTo(gx, gy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        if (inFlight) {
          const gx = x1 + (x2 - x1) * frac;
          const gy = y1 + (y2 - y1) * frac;
          const sy = gy - Math.sin(Math.PI * frac) * arcPx;
          // the ground shadow — where the shell truly is over the map
          ctx.globalAlpha = 0.4 * fade;
          ctx.fillStyle = "#000";
          ctx.beginPath();
          ctx.ellipse(gx, gy, 4, 2, 0, 0, Math.PI * 2);
          ctx.fill();
          // the shell itself — barely seen, but seen (the owner's words)
          ctx.globalAlpha = 1;
          ctx.fillStyle = o.kind === "trebuchet" ? "#ffe9a8" : "#dff3ff";
          ctx.beginPath();
          ctx.arc(gx, sy, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // ---- TROOP FIGURES — the painted pass (owner, Nov 1 2026;
    // registry resolution Nov 3 2026). The ground's painted men
    // muster behind their pads: individual figures where the
    // altitude budget grants them, grouped splits past it. Still
    // figures — the art is the battlefield's own stills, and a
    // fake bob would cheapen them (the Animation Law's cut is the
    // honest one here: the living ground moves; the men stand —
    // except on the road, where the column's glide carries them).
    {
      const figH = figureHeightPx(zoomRatio);
      const myRace = state.race ?? null;
      for (const job of figureJobs) {
        if (job.allegiance === "mine" && !layerState.mine) continue;
        if (job.allegiance === "chorus" && !layerState.enemy) continue;
        if (job.allegiance === "other" && !layerState.others) continue;
        const race = job.allegiance === "mine" ? myRace : job.allegiance === "chorus" ? "chorus" : null;
        frameFigureSites.push({
          id: job.plan.id,
          mode: job.plan.mode,
          n: job.plan.mode === "figures" ? job.plan.figures.length : job.plan.cluster,
        });
        if (job.plan.mode === "figures") {
          const figs = job.plan.figures;
          const offsets = musterOffsets(figs.length, figH * 0.62);
          figs.forEach((spec, i) => {
            const img = spec.kind === "hero" && spec.heroId
              ? heroFigureFor(spec.heroId, spec.dir)
              : figureBodyFor(job.allegiance, race, spec.kind, spec.dir);
            if (!img) return;
            const w = figH * (img.naturalWidth / Math.max(1, img.naturalHeight));
            const cxp = job.x + offsets[i];
            ctx.drawImage(img, cxp - w / 2, job.feetY - figH, w, figH);
            frameDrawn++;
          });
        } else if (job.plan.mode === "marker") {
          const n = Math.max(1, job.plan.cluster);
          const miniH = figH * 0.58;
          if (job.allegiance === "other") {
            // Presence without a face: another player's men never
            // wear figure art (the law module's ruling) — a dark
            // cluster trimmed in the holder's colour.
            for (let i = 0; i < n; i++) {
              const cxp = job.x + (i - (n - 1) / 2) * miniH * 0.52;
              ctx.save();
              ctx.fillStyle = "#141a26";
              ctx.strokeStyle = job.color;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(cxp, job.feetY - miniH * 0.8, miniH * 0.17, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.beginPath();
              ctx.roundRect(cxp - miniH * 0.18, job.feetY - miniH * 0.66, miniH * 0.36, miniH * 0.66, 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          } else {
            // A split shows its DISTINCT kinds (Nov 3 2026): the
            // mini file reads "these kinds stand here", roster
            // order — never one kind repeated as if it were all.
            const input = inputById.get(job.plan.id);
            const kinds = input ? markerKindsForCounts(input.counts ?? {}) : [];
            for (let i = 0; i < n; i++) {
              const kind = kinds.length ? kinds[i % kinds.length] : undefined;
              const img = kind ? figureBodyFor(job.allegiance, race, kind, input?.dir ?? "front") : null;
              if (!img) continue;
              const w = miniH * (img.naturalWidth / Math.max(1, img.naturalHeight));
              const cxp = job.x + (i - (n - 1) / 2) * miniH * 0.52;
              ctx.globalAlpha = 0.92;
              ctx.drawImage(img, cxp - w / 2, job.feetY - miniH, w, miniH);
              ctx.globalAlpha = 1;
            }
          }
          if (job.plan.badge) {
            ctx.save();
            ctx.font = "bold 9px system-ui, sans-serif";
            const bw = ctx.measureText(job.plan.badge).width + 10;
            const bx = job.x - bw / 2;
            const by = job.feetY - miniH - 16;
            ctx.fillStyle = job.allegiance === "chorus" ? "rgba(76,5,25,0.85)" : "rgba(2,6,14,0.85)";
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, 13, 4);
            ctx.fill();
            ctx.fillStyle = job.allegiance === "chorus" ? "#fda4af" : "#e4e4e7";
            ctx.textAlign = "center";
            ctx.fillText(job.plan.badge, job.x, by + 9.5);
            ctx.restore();
          }
        }
      }
      figuresRef.current = { sites: frameFigureSites, marching: frameMarching, drawn: frameDrawn, frame: (figuresRef.current.frame ?? 0) + 1 };
    }
    };
    paintRef.current = paintScene;
    paintScene();
  });

  // THE PROBE (flow-check contract): the drive reads the camera,
  // bunker screen positions and the tactical frame off the canvas —
  // the same numbers the painter paints by, never a second truth.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bh) return;
    const ysOf = (c: HTMLCanvasElement) => (c.clientHeight / Math.max(1, c.clientWidth)) * 0.86;
    const probe = {
      bunkerScreen: (id: string): [number, number] | null => {
        const b = bh.bunkers.find((x) => x.id === id);
        if (!b) return null;
        const cam = camRef.current;
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        return [(b.x - cam.cx) * cam.scale + W / 2, H / 2 - (b.y - cam.cy) * cam.scale * ysOf(canvas)];
      },
      cam: () => ({
        cx: camRef.current.cx,
        cy: camRef.current.cy,
        scale: camRef.current.scale,
        zoomRatio: camRef.current.scale / (canvas.clientWidth * 0.98),
      }),
      tactical: () => tacticalRef.current,
      /** The rings the painter drew this frame — kind, centre,
       *  radii in px, class colour, mode (probe measures the DRAW). */
      rings: () => ringPaintRef.current,
      /** The beachhead's sector count (the ring yardstick's span). */
      sectors: () => bh.sectors.length,
      /** The live sky: ordnance records the painter is drawing from. */
      ordnance: () => satRead?.ordnance ?? [],
      /** The figure pass's own account of the last painted frame:
       *  per-site plan mode + size, marching figures on the road,
       *  and how many painted bodies actually stood (probe). */
      figures: () => figuresRef.current,
      /** A gun's tap point on the canvas: the painter's own hit disc
       *  for the named bunker's gun of that kind (kit or fielded). */
      gunAt: (bunkerId: string, kind: string): [number, number] | null => {
        for (const h of turretHitsRef.current) {
          if (h.card.source === "kit" && h.card.bunkerId === bunkerId) {
            const b = bh.bunkers.find((x) => x.id === bunkerId);
            if (b && (b.emplaced ?? [])[h.card.index]?.kind === kind) return [h.x, h.y];
          }
          if (h.card.source === "fielded") {
            const card = h.card;
            const f = packState.fielded.find((x) => x.id === card.turretId);
            if (f && f.spotId === bunkerId && f.kind === kind) return [h.x, h.y];
          }
        }
        return null;
      },
    };
    (canvas as unknown as { __bhProbe?: typeof probe }).__bhProbe = probe;
  });

  if (!bh || !summary) return null;

  // ---- camera + picking --------------------------------------------------
  const ySquashOf = (canvas: HTMLCanvasElement) =>
    (canvas.clientHeight / Math.max(1, canvas.clientWidth)) * 0.86;

  const zoomBy = (factor: number, px?: number, py?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cam = camRef.current;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const ys = ySquashOf(canvas);
    const ax = px ?? W / 2;
    const ay = py ?? H / 2;
    const wx = (ax - W / 2) / cam.scale + cam.cx;
    const wy = cam.cy - (ay - H / 2) / (cam.scale * ys);
    // Zoom floor: the whole front plus breathing room — never further
    // out than the war (0.6 × fit width shows ~1.7 fronts across).
    cam.scale = Math.min(W * 40, Math.max(W * 0.25, cam.scale * factor)); // CAMERA FREEDOM (owner, Nov 2 2026): one continuous free range, fit-out to deep close-in; the ends are what the view can honestly draw, nothing else fences the player
    cam.cx = wx - (ax - W / 2) / cam.scale;
    cam.cy = wy + (ay - H / 2) / (cam.scale * ys);
    clampCam();
    forceRepaint();
  };

  const [paintTick, setPaintTick] = useState(0);
  const forceRepaint = () => setPaintTick((n) => n + 1);

  /** The camera never wanders off the war: centers clamp to the field
   *  plus a small margin, so no pan or jump can lose the front. */
  const clampCam = () => {
    const cam = camRef.current;
    cam.cx = Math.min(1.12, Math.max(-0.12, cam.cx));
    cam.cy = Math.min(1.12, Math.max(-0.12, cam.cy));
  };

  /** Radar jump: center the main camera on a world point. */
  const jumpTo = (wx: number, wy: number) => {
    const cam = camRef.current;
    cam.cx = wx;
    cam.cy = wy;
    clampCam();
    forceRepaint();
  };

  const pickBunker = (px: number, py: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !bh) return;
    const cam = camRef.current;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const ys = ySquashOf(canvas);
    // §1G PLACEMENT (Nov 26 2026): with a bunker move/build armed,
    // a tap on the ground IS the destination — convert it through
    // the camera and hold it for the sheet's quote. Selection and
    // the reposition arm are untouched; the placing state has its
    // own Cancel (Exit Law — a stray tap never silently disarms).
    if (placing) {
      const wx = (px - W / 2) / cam.scale + cam.cx;
      const wy = cam.cy - (py - H / 2) / (cam.scale * ys);
      setPlaceDest({ x: Math.min(1, Math.max(0, wx)), y: Math.min(1, Math.max(0, wy)) });
      return;
    }
    let best: Bunker | null = null;
    // Pick radius grows with the structures themselves — at working zoom
    // a tap anywhere on the fortification selects it.
    let bestD = Math.max(26, bunkerGlyphSize(cam.scale / (W * 0.98)) * 0.95);
    for (const b of bh.bunkers) {
      const bx = (b.x - cam.cx) * cam.scale + W / 2;
      const by = H / 2 - (b.y - cam.cy) * cam.scale * ys;
      const d = Math.hypot(bx - px, by - py);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (!best) {
      // Empty ground: the standing deselect (closes an open bench) —
      // but an armed move is not cancelled by a stray tap on dirt;
      // its own Cancel is the door out (Exit Law).
      if (!move || moveTotal <= 0) setSelectedId(null);
      return;
    }
    // MOVE YOUR MEN: with a move armed, a tap on another bunker IS
    // the order — the men march (the model's reposition verb draws
    // them from the source garrison and lands them by the arrival
    // ladder). A tap on the source itself just re-reads it.
    if (move && moveTotal > 0 && token && onAction) {
      if (best.id !== move.sourceId) {
        const srcId = move.sourceId;
        const troops = { ...move.counts };
        onAction(
          () => beachheadOrderFn({
            data: { token, beachheadId: bh.id, bunkerId: best.id, verb: "reposition", troops, fromBunkerId: srcId },
          }),
          t("beachhead.moveOrder", "Move troops"),
        );
        setMove(null);
        setMoveWin(false);
      }
      return;
    }
    // TAP BUNKER → THE BUNKER, BIGGER (Nov 1 2026): the picture
    // opens on the tapped bunker and the bench does NOT open
    // underneath it — closing the picture returns to the map as it
    // was. The bench lives behind the picture's Orders door.
    setBigBunkerId(best.id);
    setBigSpot(null);
    setBigSpotCard(null);
    setBigGhost(null);
    setBigReplaceArmed(false);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current.pointers.set(e.pointerId, { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
    dragRef.current.moved = false;
    if (dragRef.current.pointers.size === 2) {
      const [a, b] = [...dragRef.current.pointers.values()];
      dragRef.current.pinchD = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const prev = drag.pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    drag.pointers.set(e.pointerId, cur);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cam = camRef.current;
    if (drag.pointers.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      if (drag.moved) {
        cam.cx -= dx / cam.scale;
        cam.cy += dy / (cam.scale * ySquashOf(canvas));
        clampCam();
        forceRepaint();
      }
    } else if (drag.pointers.size === 2) {
      const [a, b] = [...drag.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag.pinchD > 0 && d > 0) {
        cam.scale = Math.min(canvas.clientWidth * 40, Math.max(canvas.clientWidth * 0.25, cam.scale * (d / drag.pinchD))); // camera freedom — same free range as the wheel/buttons
        drag.moved = true;
        forceRepaint();
      }
      drag.pinchD = d;
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const wasMoved = drag.moved;
    drag.pointers.delete(e.pointerId);
    if (!wasMoved && drag.pointers.size === 0) {
      const px = e.nativeEvent.offsetX;
      const py = e.nativeEvent.offsetY;
      // DEFENSES (Oct 31 2026): a tap that lands on a drawn turret
      // opens THE TURRET's card — tested before bases and bunkers,
      // because the gun is the smaller, meant target. The bunker
      // under it selects too, so the bench is one step behind.
      const tHit = turretHitsRef.current
        .map((h) => ({ h, d: Math.hypot(h.x - px, h.y - py) }))
        .filter(({ h, d }) => d <= h.r)
        .sort((a, b) => a.d - b.d)[0];
      if (!tHit) setMapGun(null);
      if (tHit) {
        sound.click();
        const card = tHit.h.card;
        // TACTICAL ALTITUDE + MY GUN → THE MAP CARD (owner, Nov 2
        // 2026): the swap must be workable from the map itself. The
        // gun's bunker must answer to me for work (the same verdict
        // the bench reads); anyone else's gun keeps the picture flow.
        if (tacticalRef.current && bh) {
          let gunBunk: Bunker | null = null;
          if (card.source === "kit") gunBunk = bh.bunkers.find((b) => b.id === card.bunkerId) ?? null;
          else {
            const f = packState.fielded.find((x) => x.id === card.turretId);
            if (f) gunBunk = bh.bunkers.find((b) => b.id === f.spotId) ?? null;
          }
          if (gunBunk && bunkerWorkable(gunBunk)) {
            setMapGun({ bunkerId: gunBunk.id, card });
            setMapGunReplace(false);
            setMapGunNote(null);
            return;
          }
        }
        // THE BIG BUNKER (Nov 1 2026): a gun tapped on the map opens
        // its bunker's picture with that gun in hand — the wordy
        // card is retired from the map flow (the ledger still opens
        // it for list-lovers).
        let bunkId: string | null = null;
        if (card.source === "kit") bunkId = card.bunkerId;
        else {
          const f = packState.fielded.find((x) => x.id === card.turretId);
          if (f && bh?.bunkers.some((b) => b.id === f.spotId)) bunkId = f.spotId;
        }
        if (bunkId) {
          // The picture is the surface — the bench panel does NOT
          // open underneath it (a lurking panel eats the next map
          // taps through its bench rows; the picture's own Orders
          // door opens the bench when the player wants it).
          setBigBunkerId(bunkId);
          setBigSpotCard(card);
          setBigSpot(null);
          setBigGhost(null);
          setBigReplaceArmed(false);
        }
        return;
      }
      // FORWARD BASES: placing swallows the tap as the pending spot
      // (the panel reads the ledger out and the server re-checks it at
      // plant time); otherwise a tap on a base diamond opens its base.
      const canvas = canvasRef.current;
      if (canvas && (fbPlacing || fbSites.length > 0)) {
        const cam = camRef.current;
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        const ys = ySquashOf(canvas);
        if (fbPlacing) {
          const wx = (px - W / 2) / cam.scale + cam.cx;
          const wy = cam.cy - (py - H / 2) / (cam.scale * ys);
          setFbSpot({ x: Math.min(1, Math.max(0, wx)), y: Math.min(1, Math.max(0, wy)) });
          return;
        }
        let hitId: string | null = null;
        let hitD = 30;
        for (const s of fbSites) {
          const sx = (s.x - cam.cx) * cam.scale + W / 2;
          const sy = H / 2 - (s.y - cam.cy) * cam.scale * ys;
          const d = Math.hypot(sx - px, sy - py);
          if (d < hitD) { hitD = d; hitId = s.id; }
        }
        if (hitId) {
          setFbSiteId(hitId);
          setFbOpen(true);
          return;
        }
      }
      pickBunker(px, py);
    }
    if (drag.pointers.size === 0) drag.moved = false;
  };

  // ---- orders --------------------------------------------------------------
  const totalPicked = TROOP_TYPES.reduce((n, ty) => n + (counts[ty] || 0), 0);
  const issue = (verb: Verb, label: string) => {
    if (!bh || !selected || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId: selected.id, verb, troops: counts } }),
      label,
    );
  };

  // Turret slice 1 verb: stock (home supplies → the bunker's depot).
  // It draws no troops — the payload's all-zeros counts are the
  // model's own contract. One issuer, bunker-scoped: the panel's
  // typed-amount form and the big bunker's one-tap Supply button are
  // the same verb through the same door (the model's stockDepot).
  const ZERO_COUNTS = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
  const issueStockAmount = (bunkerId: string, amount: number, label: string) => {
    if (!bh || !token || !onAction) return;
    const amt = Math.max(0, Math.trunc(amount));
    if (amt <= 0) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "stock", troops: ZERO_COUNTS, amount: amt } }),
      label,
    );
  };
  const issueStock = (label: string) => {
    if (!selected) return;
    issueStockAmount(selected.id, Math.max(0, Math.trunc(Number(stockAmt) || 0)), label);
  };
  // FEED SUPPLIES (Nov 26 2026): the by-hand door beside STOCK —
  // the pack of record feeds the selected bunker's depot.
  const issueFeedFromPack = (label: string) => {
    if (!bh || !selected || !token || !onAction) return;
    const amt = Math.max(0, Math.trunc(Number(stockAmt) || 0));
    if (amt <= 0) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId: selected.id, verb: "feed", troops: ZERO_COUNTS, amount: amt } }),
      label,
    );
  };
  // SUPPLY LINES (Nov 26 2026): the line verbs — place names the
  // FED bunker in bunkerId (the selected one) and the FEEDER in
  // fromBunkerId; cut/repair/remove name the line itself.
  const issueLinePlace = (fromBunkerId: string, label: string) => {
    if (!bh || !selected || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId: selected.id, verb: "linePlace", troops: ZERO_COUNTS, fromBunkerId } }),
      label,
    );
  };
  const issueLineVerb = (verb: "lineCut" | "lineRepair" | "lineRemove", lineId: string, label: string) => {
    if (!bh || !selected || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId: selected.id, verb, troops: ZERO_COUNTS, lineId } }),
      label,
    );
  };
  // MOVABLE BUNKERS + BUILD ANYWHERE (§1G, Nov 26 2026): the two
  // placement orders. The sheet quotes them with the model's own
  // reads first (moveBunkerQuote / placeBunkerQuote) — the order
  // below is only ever issued past that read, and a move past the
  // reach warning carries the player's explicit confirm.
  const issueBunkerMove = (dest: { x: number; y: number }, takeDownLines: boolean, label: string) => {
    if (!bh || !placing || placing.mode !== "move" || !token || !onAction) return;
    const bunkerId = placing.bunkerId;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "bunkerMove", troops: ZERO_COUNTS, toX: dest.x, toY: dest.y, takeDownLines } }),
      label,
    );
    setPlacing(null);
    setPlaceDest(null);
  };
  const issueBunkerPlace = (dest: { x: number; y: number }, label: string) => {
    if (!bh || !placing || placing.mode !== "build" || !token || !onAction) return;
    const anchorId = placing.anchorId;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId: anchorId, verb: "bunkerPlace", troops: ZERO_COUNTS, toX: dest.x, toY: dest.y } }),
      label,
    );
    setPlacing(null);
    setPlaceDest(null);
  };
  // BUNKER PRESETS (owner Nov 26 2026): the family's four verbs ride
  // the beachhead order — the payload's bunkerId names the selected
  // bunker (a save snapshots it, an apply stamps it; delete and
  // rename work the account book and ignore it server-side).
  const issuePreset = (
    verb: "presetSave" | "presetApply" | "presetDelete" | "presetRename",
    name: string,
    label: string,
    to?: string,
  ) => {
    if (!bh || !selected || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({
        data: {
          token, beachheadId: bh.id, bunkerId: selected.id, verb, troops: ZERO_COUNTS,
          presetName: name, ...(to !== undefined ? { presetNameTo: to } : {}),
        },
      }),
      label,
    );
  };
  // DEFENSES (Oct 31 2026): the dismantle verbs — one per turret
  // family, both landing on the same card. Kit: the beachhead order
  // (the server clears the mount and credits the pack). Fielded:
  // the pack verb (the record comes down, the pack comes back).
  // Either way the card closes on issue — the turret is gone; the
  // refreshed state re-derives the ledger without it.
  const issueDismantleKit = (bunkerId: string, kind: TurretKind, index: number, label: string) => {
    if (!bh || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "dismantle", troops: ZERO_COUNTS, turret: kind, emplacedIndex: index } }),
      label,
    );
    setTurretCard(null);
  };
  const issueDismantleFielded = (turretId: string, label: string) => {
    if (!token || !onAction) return;
    onAction(() => turretPackDismantleFn({ data: { token, turretId } }), label);
    setTurretCard(null);
  };
  // SUPPLY FEED (Nov 15 2026): the bench card's Haul-in — the card
  // stays open (the ledger re-reads off the refreshed state).
  const issueStockSupplyTurret = (turretId: string, amount: number) => {
    if (!token || !onAction) return;
    onAction(
      () => turretPackStockFn({ data: { token, turretId, amount } }),
      t("supplyfeed.stock", "Haul in {n}", { n: amount }),
    );
  };
  // TURRET DEATH (Nov 3 2026): CLEAR WRECK — the card's third verb.
  // The ruin is hauled off and NOTHING comes back (no pack — that is
  // dismantle's whole point, and dismantle refuses wrecks). Kit
  // rides the beachhead order; fielded rides the pack verb. Either
  // way the card closes on issue, like the dismantles.
  const issueClearWreckKit = (bunkerId: string, index: number, label: string) => {
    if (!bh || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "clearWreck", troops: ZERO_COUNTS, emplacedIndex: index } }),
      label,
    );
    setTurretCard(null);
    setMapGun(null);
  };
  const issueClearWreckFielded = (turretId: string, label: string) => {
    if (!token || !onAction) return;
    onAction(() => turretPackClearWreckFn({ data: { token, turretId } }), label);
    setTurretCard(null);
    setMapGun(null);
  };
  // The BENCH pack deploy (Oct 31 2026): the wide view is where a
  // commander stands when he decides where the next gun goes — the
  // deploy verb takes the bench chair here exactly as the ground
  // view takes its own, against the same server-side held verdict.
  const issueDeployPackBench = (bunkerId: string, kind: TurretKind, label: string) => {
    if (!bh || !token || !onAction) return;
    onAction(
      () => turretPackDeployFn({ data: { token, kind, beachheadId: bh.id, bunkerId, chair: "bench" } }),
      label,
    );
  };

  // BIG-BUNKER VERBS (Nov 1 2026): the picture's own issuers — the
  // bench's emplace verb is keyed to the SELECTED bunker, but the
  // picture names its bunker outright. REPLACE is one act carrying
  // both server verbs in sequence (take the old gun off, put the
  // new one on): the action runner drops a second call while busy,
  // so the swap rides a single chained call — if the take-off is
  // refused, the swap stops there and nothing is half-done.
  // Economy untouched: take-off credits the pack, nothing else
  // (owner's ruling, Nov 1 2026 morning); the new gun pays its own
  // way exactly as a bench emplace / pack deploy does.
  const bigEmplace = (bunkerId: string, kind: TurretKind, label: string) => {
    if (!bh || !token || !onAction) return;
    onAction(
      () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "emplace", troops: ZERO_COUNTS, turret: kind } }),
      label,
    );
  };
  const bigReplace = (
    bunkerId: string,
    off: { type: "kit"; index: number; kind: TurretKind } | { type: "fielded"; turretId: string },
    newFamily: "kit" | "pack",
    newKind: TurretKind,
    label: string,
  ) => {
    if (!bh || !token || !onAction) return;
    onAction(async () => {
      const offRes =
        off.type === "kit"
          ? await beachheadOrderFn({
              data: { token, beachheadId: bh.id, bunkerId, verb: "dismantle", troops: ZERO_COUNTS, turret: off.kind, emplacedIndex: off.index },
            })
          : await turretPackDismantleFn({ data: { token, turretId: off.turretId } });
      if (offRes && (offRes as { ok?: boolean }).ok === false) return offRes;
      return newFamily === "kit"
        ? beachheadOrderFn({
            data: { token, beachheadId: bh.id, bunkerId, verb: "emplace", troops: ZERO_COUNTS, turret: newKind },
          })
        : turretPackDeployFn({ data: { token, kind: newKind, beachheadId: bh.id, bunkerId, chair: "bench" } });
    }, label);
  };

  const verbs: VerbOption[] = selected
    ? (() => {
        const vState = bunkerViewState(selected);
        const mine = (f: ControllerRef | null | undefined) => !!f && sameController(f, viewer);
        // DIPLOMACY (Nov 9 2026): an assault aimed at an ALIGNED
        // commander's force wears THE PACT REFUSAL as its label — the
        // button stands (Button Law), the words say why no shot will
        // fly, and the server refuses identically if it is tapped.
        const assaultLabel = (target: ControllerRef | null | undefined, fallback: string): string =>
          target && relationToward(state, WORLD_CONFIG_PUBLIC.worldId, target.colonyId) === "aligned"
            ? pactRefusalLine(target.colonyName)
            : fallback;
        const out: VerbOption[] = [];
        if (vState === "empty") {
          out.push({ verb: "garrison", label: t("beachhead.garrison", "🏰 Garrison — move in and hold") });
        } else if (vState === "held") {
          if (mine(selected.garrison?.owner)) {
            out.push({ verb: "garrison", label: t("beachhead.reinforce", "➕ Reinforce garrison") });
            out.push({ verb: "relieve", label: t("beachhead.relieve", "🔄 Relieve — fresh force takes over") });
            out.push({ verb: "withdraw", label: t("beachhead.disband", "🏠 Disband garrison — troops march home"), free: true });
          } else {
            out.push({ verb: "assault", label: assaultLabel(selected.garrison?.owner, t("beachhead.assault", "⚔️ Assault — beat the garrison, start conversion")) });
          }
        } else {
          // converting / contested
          const conv = selected.conversion!;
          if (mine(conv.by)) {
            out.push({ verb: "garrison", label: t("beachhead.reinforceCrew", "➕ Reinforce the conversion crew") });
            if (conv.defenderForce) {
              out.push({ verb: "assault", label: assaultLabel(conv.defenderForce?.owner, t("beachhead.clearReentry", "⚔️ Clear the re-entry — resume the clock")) });
            }
            out.push({ verb: "withdraw", label: t("beachhead.withdrawCrew", "🏠 Withdraw crew — cancel the conversion, troops march home"), free: true });
          } else if (mine(conv.defender)) {
            out.push({ verb: "garrison", label: t("beachhead.reenter", "🛡️ Re-enter — move back in, pause their clock") });
            out.push({ verb: "assault", label: assaultLabel(conv.crew?.owner, t("beachhead.retake", "⚔️ Retake — destroy the conversion crew")) });
          }
        }
        return out;
      })()
    : [];

  const convertingList = bh.bunkers.filter((b) => b.conversion);

  // ---- shared pieces ---------------------------------------------------
  // The card stacks these under the map; the page floats them over the
  // field in windows (THE WINDOW LAW, owner Oct 20 2026). Same pieces,
  // two frames — one engine, every door.
  const summaryPills = (
    <div className="flex flex-wrap gap-1.5 text-[11px]">
      <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
        {t("beachhead.sumMine", "Held by you: {n}", { n: summary?.heldByViewer ?? 0 })}
      </span>
      <span className="rounded-full border border-rose-400/40 bg-rose-400/10 px-2 py-0.5 text-rose-200">
        {t("beachhead.sumOthers", "Held by others: {n}", { n: summary?.heldByOthers ?? 0 })}
      </span>
      <span className="rounded-full border border-line bg-surf-3 px-2 py-0.5 text-zinc-300">
        {t("beachhead.sumEmpty", "Empty doors: {n}", { n: summary?.empty ?? 0 })}
      </span>
      <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-amber-200">
        {t("beachhead.sumConverting", "Converting: {n}", { n: (summary?.converting ?? 0) + (summary?.contested ?? 0) })}
      </span>
      <span className="rounded-full border border-line bg-surf-3 px-2 py-0.5 text-zinc-300">
        {t("beachhead.sumTotal", "{n} bunkers · {s} sectors", { n: summary?.total ?? 0, s: bh.sectors.length })}
      </span>
    </div>
  );

  const legendRow = (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text-3">
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" />{t("beachhead.legendMine", "Yours")}</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-rose-400" />{t("beachhead.legendChorus", "Chorus")}</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "linear-gradient(90deg,#fbbf24,#38bdf8,#a78bfa,#f472b6)" }} />{t("beachhead.legendOther", "Other holders — each in their own color")}</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-zinc-400" />{t("beachhead.legendEmpty", "Empty")}</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full border-2 border-zinc-200" />{t("beachhead.legendConverting", "Converting (ring = progress)")}</span>
    </div>
  );

  const convertingBlock = convertingList.length > 0 ? (
    <div className="mt-3 space-y-1.5">
      {convertingList.map((b) => {
        const p = conversionProgress(bh, b, now);
        const conv = b.conversion!;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => setSelectedId(b.id)}
            className="block w-full rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-left"
          >
            <span className="flex items-center justify-between text-xs">
              <span className="font-medium text-amber-100">
                {b.id.replace(`bk-${bh.id}-`, "Bunker ")} — {conv.by.colonyName}
                {conv.defenderForce
                  ? t("beachhead.convContested", " converting · CONTESTED — defender back inside, clock paused")
                  : t("beachhead.convRunning", " converting")}
              </span>
              <span className="text-amber-200">{Math.floor(p * 100)}%</span>
            </span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-black/50">
              <span className="block h-full bg-amber-300" style={{ width: `${Math.round(p * 100)}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  ) : null;

  const panelStatus = selected ? (
    <>
      {/* Size + capacity, plainly, on EVERY bunker (slice 1, ruling 2)
          — read off the satellite read, which carries them as ground
          truth for every viewer. */}
      {selectedRead && (
        <p className="mt-0.5 text-xs font-medium text-text-1">
          {t("beachhead.sizeLine", "{size} bunker — holds {cap}", {
            size: t(`beachhead.size.${selectedRead.size}`, selectedRead.size),
            cap: selectedRead.capacity,
          })}
        </p>
      )}
      <p className="mt-0.5 text-xs text-text-2">
        {bunkerViewState(selected) === "empty" &&
          (selected.controller
            ? t("beachhead.stClaimedEmpty", "Claimed by {name} — but nobody's home. An open door.", { name: selected.controller.colonyName })
            : t("beachhead.stEmpty", "Empty. Whoever moves troops in, holds it."))}
        {bunkerViewState(selected) === "held" &&
          (selectedRead?.ownForce
            ? t("beachhead.stHeldOwn", "Held by {name} ({world}) — {troops}", {
                name: selectedRead.holder?.colonyName ?? "",
                world: selectedRead.holder?.worldId ?? "",
                troops: troopLineFromCounts(selectedRead.ownForce.counts),
              })
            : t("beachhead.stHeldUnknown", "Held by {name} ({world}) — garrison strength unknown to satellites.", {
                name: selectedRead?.holder?.colonyName ?? selected.garrison?.owner.colonyName ?? "",
                world: selectedRead?.holder?.worldId ?? selected.garrison?.owner.worldId ?? "",
              }))}
        {selected.conversion &&
          t("beachhead.stConverting", "{by} is converting this position (taken from {def}). Until it goes solid, {def} may re-enter and restock.", {
            by: selected.conversion.by.colonyName,
            def: selected.conversion.defender.colonyName,
          })}
      </p>
      {/* Own held garrison: how full the bunker is, in the open. */}
      {bunkerViewState(selected) === "held" && selectedRead?.ownForce && (
        <p className="mt-0.5 text-xs text-text-2">
          {t("beachhead.insideCount", "{n} / {cap} inside", {
            n: selectedRead.ownForce.total,
            cap: selectedRead.capacity,
          })}
        </p>
      )}
      {selected.conversion?.defenderForce && (
        <p className="mt-0.5 text-xs text-rose-200">
          {/* The defenderForce counts show ONLY when they are the
              viewer's own: in the read, a viewer who is not the holder
              (the taker) but still has an ownForce inside holds the
              defenderForce. Everyone else reads presence, not numbers. */}
          {selectedRead?.ownForce && selectedRead.holder && !sameController(selectedRead.holder, viewer)
            ? t("beachhead.defInsideOwn", "Defenders back inside: {troops} — the conversion clock is paused.", {
                troops: troopLineFromCounts(selectedRead.ownForce.counts),
              })
            : t("beachhead.defInsideUnknown", "Defenders back inside — the conversion clock is paused.")}
        </p>
      )}
      {/* Outside defenses (slice 1, ruling 1): the emplaced-kit list
          is satellite truth for every viewer — the line renders for
          every non-empty bunker, honestly, even while the kit seam
          stands empty. */}
      {selectedRead && selectedRead.viewState !== "empty" && (
        <p className="mt-0.5 text-xs text-text-2">
          {selectedRead.defenses.length > 0
            ? t("beachhead.defensesLine", "Outside defenses: {list}", {
                list: selectedRead.defenses.map((d) => d.name).join(" · "),
              })
            : t("beachhead.defensesNone", "Outside defenses: none visible")}
        </p>
      )}
      {/* Inbound columns (slice 2, ruling 3): movement is public, so
          every column marching on this bunker is listed — owner and
          minutes out. Troop counts ride ONLY on the viewer's own
          columns (their ownForce); another holder's line carries no
          numbers but the clock. An empty bunker with a column inbound
          still reads empty above — the ground is not held until the
          column arrives. */}
      {selectedInbound.map((col) => {
        const mins = Math.max(1, Math.ceil((col.arriveAt - now) / 60000));
        return (
          <p key={col.id} className="mt-0.5 text-xs text-sky-200">
            {col.ownForce
              ? t("beachhead.columnInboundOwn", "{owner} column inbound — about {n} min out — {troops}", {
                  owner: col.owner.colonyName,
                  n: mins,
                  troops: troopLineFromCounts(col.ownForce.counts),
                })
              : t("beachhead.columnInbound", "{owner} column inbound — about {n} min out", {
                  owner: col.owner.colonyName,
                  n: mins,
                })}
            {/* Turret slice 2 (§2.8): the holder's fed Longeye Post has
                eyes on this approach — a warning, never a count. */}
            {col.spottedByPost && (
              <span className="text-amber-200"> · 👁 {t("beachhead.spotted", "Spotted by your Longeye Post")}</span>
            )}
          </p>
        );
      })}
    </>
  ) : null;

  const panelOrders = token && onAction ? (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {TROOP_TYPES.map((ty) => (
          <label key={ty} className="flex items-center gap-1.5 rounded-md border border-line bg-surf-2 px-2 py-1 text-xs text-text-2">
            <span className="capitalize">{ty}</span>
            <input
              type="number"
              min={0}
              max={available?.[ty] ?? 0}
              value={counts[ty] === 0 ? "" : counts[ty]}
              placeholder="0"
              onChange={(e) => setCounts((c) => ({ ...c, [ty]: Math.max(0, Math.trunc(Number(e.target.value) || 0)) }))}
              className="w-16 rounded border border-line bg-black/40 px-1.5 py-1 text-right text-text-1"
              aria-label={`${ty} count`}
            />
            <span className="text-text-3">/ {available?.[ty] ?? 0}</span>
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {verbs.map(({ verb, label, free }) => (
          <button
            key={verb + label}
            type="button"
            disabled={!free && totalPicked <= 0}
            onClick={() => issue(verb, label)}
            className="min-h-[44px] rounded-lg border border-amber-400/40 bg-black/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {label}
          </button>
        ))}
        {totalPicked <= 0 && verbs.some((v) => !v.free) && (
          <span className="self-center text-xs text-text-3">{t("beachhead.pickTroops", "Set troop counts from your home garrison to issue an order.")}</span>
        )}
      </div>
    </div>
  ) : (
    <p className="mt-2 text-xs text-text-3">{t("beachhead.readOnly", "Viewing only — sign in to issue orders on this front.")}</p>
  );

  // ---- Turret slice 1: who may work this bunker ----------------------
  // The holder-only gate for the bunker's supply block and its armed
  // pack placement: the wide view reads every OTHER holder's defenses
  // off the satellite read (the defenses line above), but working the
  // ground — stocking its depot, confirming a placement — renders
  // only for the commander who holds it (his garrison inside, or his
  // conversion crew working it): the same ground the server's
  // holdsForWork verdict gives.
  const canBuild = !!selected && !!selectedRead && (
    (bunkerViewState(selected) === "held" && !!selected.garrison && sameController(selected.garrison.owner, viewer)) ||
    (!!selected.conversion && sameController(selected.conversion.by, viewer))
  );
  // ---- Supply: the depot's front door (Nov 2 2026) ------------------
  // The bench's turret-handling lists are GONE (owner's grade walk,
  // Nov 2 2026): placement, REPLACE and TAKE OFF live on the big
  // bunker card, and the long catalog that duplicated them here also
  // buried the one verb this window owed him — SUPPLY. What stays is
  // the depot's own ledger (HAVE, the guns' NEED, which guns stand
  // fed) and the stock controls, above the orders where they belong.
  // Every number comes from the read (ownDepot, defenses) and the
  // model's own plan functions, so the sheet and the judge can never
  // disagree about whether a gun is fed.
  const panelSupply = canBuild && selectedRead && token && onAction ? (() => {
    // Nov 1 2026: the feed plan is the judge's plan — the bunker's
    // live fielded pack turrets stand in it behind the emplaced kit,
    // eating from the same depot in the same order.
    const feedPlan = turretFeedPlanFor(
      [...selectedRead.defenses, ...fieldedKitAt(selected, packState.fielded, now)],
      selectedRead.ownDepot?.units ?? 0,
    );
    // Turret slice 2: the spotter rule, read off the same plan the
    // judge fires from (siegePainted — the bench and the battle can
    // never disagree about whether the siege is painted). The
    // holder's own longeye troops count as spotters, as they do in
    // the model.
    const painted = siegePainted(feedPlan, selectedRead.ownForce?.counts.longeye ?? 0);
    const need = feedPlan.reduce((n, e) => n + e.spec.feedPerFight, 0);
    const res = state.resources;
    const stockN = Math.max(0, Math.trunc(Number(stockAmt) || 0));
    const depotFull = !!selectedRead.ownDepot && selectedRead.ownDepot.units >= selectedRead.ownDepot.cap;
    return (
      <div className="mt-3 border-t border-line pt-3" data-testid="beachhead-supply">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-1">
          {t("beachhead.supplyTitle", "Supply")}
        </p>
        {selectedRead.ownDepot && (
          <p className="mt-1 text-xs font-medium text-text-1">
            {t("beachhead.depotLine", "Depot: {n} / {cap} supplies", {
              n: selectedRead.ownDepot.units,
              cap: selectedRead.ownDepot.cap,
            })}
          </p>
        )}
        <p className="mt-0.5 text-[11px] text-text-3">
          {t("beachhead.depotHint", "Turrets eat from the depot to fire. An unfed turret does not fire.")}
        </p>
        {need > 0 && (
          <p className="mt-1 text-xs font-medium text-text-1">
            {t("beachhead.supplyNeed", "Guns need {need} a fight", { need })}
            {selectedRead.ownDepot && selectedRead.ownDepot.units < need && (
              <span className="text-rose-200">
                {" · "}
                {t("beachhead.supplyShort", "Short {n} — guns past that stand silent.", {
                  n: need - selectedRead.ownDepot.units,
                })}
              </span>
            )}
          </p>
        )}
        {feedPlan.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {feedPlan.map((entry, i) => {
              const kind = entry.spec.kind;
              const label = t(`beachhead.turret.${kind}`, entry.spec.name);
              if (kind === "supply-turret") {
                return (
                  <span key={i} className="rounded-full border border-sky-400/40 bg-sky-400/10 px-2 py-0.5 text-[11px] text-sky-200">
                    {label} · {t("beachhead.supplyEffect", "Depot cap +{pct}% · refill ×{mult}", {
                      pct: Math.round(entry.spec.capBonusFrac * 100),
                      mult: entry.spec.refillMultOwn,
                    })}
                  </span>
                );
              }
              // Slice 2 state suffixes: a fed Thunder names its sight
              // (painted = full effect; blind = pre-sighted points),
              // a fed EMP names its standing field, a fed Longeye
              // Post names the paint it gives the line.
              // Slice 3 state suffixes: a fed Aegis names its
              // intercept state plainly, a fed Flak its sky watch.
              const suffix = !entry.fed
                ? ""
                : kind === "thunder-turret"
                  ? ` · ${painted ? t("beachhead.painted", "Painted") : t("beachhead.blind", "Blind — pre-sighted points")}`
                  : kind === "emp-turret"
                    ? ` · ${t("beachhead.fieldUp", "Field up")}`
                    : kind === "longeye-post"
                      ? ` · ${t("beachhead.paintsSiege", "Paints for siege")}`
                      : kind === "aegis-interceptor"
                        ? ` · ${t("beachhead.intercepting", "Intercepting")}`
                        : kind === "flak-turret"
                          ? ` · ${t("beachhead.skyWatch", "Sky watch")}`
                          : "";
              return (
                <span
                  key={i}
                  className={`rounded-full border px-2 py-0.5 text-[11px] ${
                    entry.fed
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : "border-rose-400/40 bg-rose-400/10 text-rose-200"
                  }`}
                >
                  {label} · {entry.fed ? t("beachhead.fed", "Fed") : t("beachhead.silent", "Silent — depot short")}
                  {suffix}
                </span>
              );
            })}
          </div>
        )}
        <div className="mt-2 rounded-lg border border-line bg-surf-2 px-2.5 py-2">
          <p className="text-xs font-semibold text-text-1">{t("beachhead.stockLabel", "Stock the depot")}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              value={stockAmt}
              placeholder="0"
              onChange={(e) => setStockAmt(e.target.value)}
              data-testid="turret-stock-input"
              aria-label={t("beachhead.stockLabel", "Stock the depot")}
              className="w-24 rounded border border-line bg-black/40 px-2 py-2 text-right text-sm text-text-1"
            />
            <button
              type="button"
              disabled={stockN <= 0 || Math.floor(res.supplies) < 1 || depotFull}
              onClick={() => issueStock(t("beachhead.stockBtn", "Stock supplies"))}
              data-testid="turret-stock-btn"
              className="min-h-[44px] rounded-lg border border-amber-400/40 bg-black/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("beachhead.stockBtn", "Stock supplies")}
            </button>
            <button
              type="button"
              disabled={stockN <= 0 || (state.fieldPack?.supplies ?? 0) < 1 || depotFull}
              onClick={() => issueFeedFromPack(t("beachhead.feedBtn", "Feed supplies"))}
              data-testid="turret-feed-btn"
              title={t("beachhead.feedHint", "Feed the depot from your backpack — the by-hand door.")}
              className="min-h-[44px] rounded-lg border border-emerald-400/40 bg-black/60 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-emerald-200 hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              🎒 {t("beachhead.feedBtn", "Feed supplies")}
            </button>
            <span className="text-[11px] text-text-3">
              {t("beachhead.haveLine", "Have: {list}", {
                list: t("beachhead.resPart", "{n} {res}", { n: Math.floor(res.supplies), res: t("beachhead.res.supplies", "supplies") }),
              })}
            </span>
            <span className="text-[11px] text-text-3">
              {t("beachhead.packLine", "Pack: {n} supplies", { n: Math.floor(state.fieldPack?.supplies ?? 0) })}
            </span>
          </div>
          {depotFull ? (
            <p className="mt-1 text-[11px] font-medium text-text-2">{t("beachhead.depotFull", "Depot full.")}</p>
          ) : Math.floor(res.supplies) < 1 ? (
            <p className="mt-1 text-[11px] font-medium text-rose-200">{t("beachhead.stockNoSupplies", "No supplies in home stores.")}</p>
          ) : null}
        </div>
      </div>
    );
  })() : null;

  // ---- Supply LINES (Nov 26 2026 — beachhead-build slice 3) ----
  // The line is a thing in the world now: laid from a feeder
  // bunker to this one, drawn in the sheet, cut by the enemy,
  // repaired by its holder. THE COMPLETION LAW: a bunker with
  // guns and NO standing line in wears the prompt right here —
  // pick the feeding bunker, done in the same shot — with the
  // per-login "don't remind me" toggle beside it. The section
  // serves BOTH ends (manage from either end): lines in (this
  // bunker is fed) and lines out (this bunker feeds) both stand
  // here with their verbs.
  const panelLines = canBuild && selected && bh && token && onAction ? (() => {
    const linesIn = supplyLinesInto(bh, selected.id);
    const linesOut = supplyLinesOutOf(bh, selected.id);
    const standingIn = linesIn.filter((l) => !l.cutAt);
    const candidates = supplyLineCandidates(bh, viewer, selected.id);
    const hasGuns = (selected.emplaced ?? []).length > 0;
    const starving = bunkerStarving(bh, selected);
    const promptOn = hasGuns && standingIn.length === 0 && !linePromptOff && !supplyLineReminderSuppressed(state);
    const lineRow = (l: (typeof linesIn)[number], dir: "in" | "out") => (
      <div key={l.id} className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
        <span className={`text-[13px] ${l.cutAt ? "text-rose-200" : "text-white/85"}`}>
          {dir === "in"
            ? t("beachhead.lineIn", "Line in — from {id}", { id: l.fromBunkerId })
            : t("beachhead.lineOut", "Line out — feeds {id}", { id: l.toBunkerId })}
          {l.cutAt
            ? l.cutCause === "capture"
              ? ` · ${t("beachhead.lineCutCapture", "CUT — the ground in between was taken")}`
              : ` · ${t("beachhead.lineCutState", "CUT")}`
            : ` · ${t("beachhead.lineFlowing", "hauling")}`}
        </span>
        <span className="flex gap-1.5">
          {l.cutAt ? (
            <button type="button" data-testid={`line-repair-${l.id}`}
              onClick={() => issueLineVerb("lineRepair", l.id, t("beachhead.lineRepair", "Repair the line"))}
              className="flex min-h-[44px] items-center rounded-lg border border-emerald-200/40 bg-emerald-950/60 px-3 text-[13px] font-semibold text-emerald-50">
              {t("beachhead.lineRepair", "Repair the line")}
            </button>
          ) : !sameController(l.placedBy, viewer) ? (
            <button type="button" data-testid={`line-cut-${l.id}`}
              onClick={() => issueLineVerb("lineCut", l.id, t("beachhead.lineCut", "Cut the line"))}
              className="flex min-h-[44px] items-center rounded-lg border border-rose-200/40 bg-rose-950/60 px-3 text-[13px] font-semibold text-rose-50">
              {t("beachhead.lineCut", "Cut the line")}
            </button>
          ) : null}
          <button type="button" data-testid={`line-remove-${l.id}`}
            onClick={() => issueLineVerb("lineRemove", l.id, t("beachhead.lineRemove", "Take the line down"))}
            className="flex min-h-[44px] items-center rounded-lg border border-white/20 bg-black/50 px-3 text-[13px] font-semibold text-white/85">
            {t("beachhead.lineRemove", "Take down")}
          </button>
        </span>
      </div>
    );
    return (
      <div className="mt-3 border-t border-line pt-3" data-testid="beachhead-lines">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-1">
          {t("beachhead.linesTitle", "Supply lines")}
        </p>
        {starving && (
          <p className="mt-1 text-xs font-semibold text-rose-200" data-testid="beachhead-starving">
            {t("beachhead.starving", "STARVING — every line in is cut and the depot is dry. These guns stand silent until a line is repaired or feed arrives.")}
          </p>
        )}
        {starving && (() => {
          const clock = starvationClock(bh, selected, Date.now());
          const hours = Math.floor(clock.hoursCutOff);
          return (
            <p className="mt-1 text-xs text-rose-100/85" data-testid="beachhead-desertion-clock">
              {clock.sinceMs === null
                ? t("beachhead.desertionStarts", "Cut off — the desertion countdown opens with the next supply tick. Reconnect this bunker before its men start walking.")
                : clock.graceLeftMs > 0
                  ? t("beachhead.desertionGrace", "Cut off for {h} h — desertion starts in {m} min. Reconnect this bunker or its men start walking.", { h: hours, m: Math.max(1, Math.ceil(clock.graceLeftMs / 60000)) })
                  : clock.nextDesertionInMs === null
                    ? t("beachhead.desertionGone", "Cut off for {h} h — {lost} deserted. Nobody stands here to lose.", { h: hours, lost: clock.deserted })
                    : t("beachhead.desertionRunning", "Cut off for {h} h — {lost} deserted so far. The next man walks in {m} min unless a line stands again.", { h: hours, lost: clock.deserted, m: Math.max(1, Math.ceil(clock.nextDesertionInMs / 60000)) })}
            </p>
          );
        })()}
        {linesIn.map((l) => lineRow(l, "in"))}
        {linesOut.map((l) => lineRow(l, "out"))}
        {linesIn.length === 0 && linesOut.length === 0 && !promptOn && (
          <p className="mt-1 text-[11px] text-text-3">{t("beachhead.noLines", "No lines touch this bunker yet.")}</p>
        )}
        {promptOn && (
          <div className="mt-2 rounded-lg border border-amber-300/40 bg-amber-950/40 px-2.5 py-2" data-testid="beachhead-line-prompt">
            <p className="text-[13px] font-semibold text-amber-100">
              {t("beachhead.linePrompt", "This turret has no supply line. Set it now — pick the bunker that feeds it:")}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {candidates.map((c) => (
                <button key={c.bunker.id} type="button" data-testid={`line-place-${c.bunker.id}`}
                  onClick={() => issueLinePlace(c.bunker.id, t("beachhead.linePlace", "Lay the supply line"))}
                  className="flex min-h-[44px] items-center rounded-lg border border-amber-200/50 bg-amber-900/70 px-3 text-[13px] font-semibold text-amber-50">
                  {t("beachhead.lineCandidate", "{id} · depot {n} · {d} m", { id: c.bunker.id, n: Math.floor(c.depot), d: Math.round(c.dist) })}
                </button>
              ))}
              {candidates.length === 0 && (
                <span className="text-[12px] text-amber-100/70">
                  {t("beachhead.lineNoCandidates", "No held bunker stands within 100 m — a line reaches 100 m and no more. Take nearer ground first.")}
                </span>
              )}
            </div>
            <label className="mt-2 flex items-center gap-2 text-[12px] text-amber-100/80">
              <input
                type="checkbox"
                data-testid="beachhead-line-noremind"
                onChange={(e) => {
                  if (e.target.checked) {
                    suppressSupplyLineReminder(state);
                    setLinePromptOff(true);
                  }
                }}
                className="h-4 w-4"
              />
              {t("beachhead.lineNoRemind", "Don't remind me again on this login")}
            </label>
          </div>
        )}
        {!promptOn && candidates.length > 0 && (
          <div className="mt-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-3">
              {t("beachhead.lineLay", "Lay a line into this bunker from:")}
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {candidates
                .filter((c) => !standingIn.some((l) => l.fromBunkerId === c.bunker.id))
                .map((c) => (
                  <button key={c.bunker.id} type="button" data-testid={`line-place-${c.bunker.id}`}
                    onClick={() => issueLinePlace(c.bunker.id, t("beachhead.linePlace", "Lay the supply line"))}
                    className="flex min-h-[44px] items-center rounded-lg border border-white/20 bg-black/50 px-3 text-[13px] font-semibold text-white/85">
                    {t("beachhead.lineCandidate", "{id} · depot {n} · {d} m", { id: c.bunker.id, n: Math.floor(c.depot), d: Math.round(c.dist) })}
                  </button>
                ))}
            </div>
          </div>
        )}
        <p className="mt-1.5 text-[11px] text-text-3">
          {t("beachhead.lineHint", "A standing line hauls feed from the feeder's depot into this one (100 m reach). A cut line starves the guns it fed — and a cut-off bunker's men desert on the clock.")}
        </p>
      </div>
    );
  })() : null;

  // ---- POSITION — movable bunkers + build anywhere (§1G, Nov 26 2026) ----
  // The base design is the player's: this sheet carries the move
  // door (his own bunker, picked up and set down — depot, mounts,
  // and garrison ride) and the build door (a new bunker where he
  // taps, in a section where he holds ground, up to the struck
  // allowance of 10). Arming either turns ground taps into the
  // destination (pickBunker); the destination is QUOTED here with
  // the model's own reads before any order issues — a move that
  // would break a line's 100 m reach warns here first, names the
  // lines, and only lands on the explicit confirm.
  const mineToMove = !!selected && (
    (!!selected.garrison && sameController(selected.garrison.owner, viewer)) ||
    (!!selected.conversion && sameController(selected.conversion.by, viewer)) ||
    (!selected.garrison && !selected.conversion && !!selected.controller && sameController(selected.controller, viewer))
  );
  const panelPlace = mineToMove && selected && bh && token && onAction ? (() => {
    const cancel = () => { setPlacing(null); setPlaceDest(null); };
    const btn = "flex min-h-[44px] items-center rounded-lg border border-white/20 bg-black/50 px-3 text-[13px] font-semibold text-white/85";
    return (
      <div className="mt-3 border-t border-line pt-3" data-testid="beachhead-place">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-1">
          {t("beachhead.placeTitle", "Position — your ground, your design")}
        </p>
        {!placing && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button type="button" data-testid="bunker-move-arm"
              onClick={() => { setPlacing({ mode: "move", bunkerId: selected.id }); setPlaceDest(null); }}
              className={btn}>
              {t("beachhead.moveBunker", "Move this bunker")}
            </button>
            <button type="button" data-testid="bunker-build-arm"
              onClick={() => { setPlacing({ mode: "build", anchorId: selected.id }); setPlaceDest(null); }}
              className={btn}>
              {t("beachhead.buildBunker", "Build a new bunker")}
            </button>
          </div>
        )}
        {placing && !placeDest && (
          <p className="mt-1 text-[12px] text-amber-100/85">
            {placing.mode === "move"
              ? t("beachhead.placeTapMove", "Tap the ground where this bunker stands next.")
              : t("beachhead.placeTapBuild", "Tap the ground where the new bunker stands.")}
            {" "}
            <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className="font-semibold text-white underline">
              {t("beachhead.placeCancel", "Cancel")}
            </button>
          </p>
        )}
        {placing && placeDest && placing.mode === "move" && (() => {
          const q = moveBunkerQuote(bh, placing.bunkerId, viewer, placeDest.x, placeDest.y);
          if (!q.ok) return (
            <div className="mt-1.5">
              <p className="text-[12px] font-semibold text-rose-200">{q.error}</p>
              <div className="mt-1.5 flex gap-1.5">
                <button type="button" data-testid="bunker-place-repick" onClick={() => setPlaceDest(null)} className={btn}>{t("beachhead.placeRepick", "Pick another spot")}</button>
                <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className={btn}>{t("beachhead.placeCancel", "Cancel")}</button>
              </div>
            </div>
          );
          if (q.breaks.length > 0) return (
            <div className="mt-1.5 rounded-lg border border-amber-300/40 bg-amber-950/40 px-2.5 py-2">
              <p className="text-[12px] font-semibold text-amber-100">
                {t("beachhead.moveBreaks", "That spot breaks the 100 m reach on: {lines}. Those lines come down if the move lands.", {
                  lines: q.breaks.map((l) => `${l.fromBunkerId} → ${l.toBunkerId} (${Math.round(q.breakMeters[l.id])} m)`).join(", "),
                })}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" data-testid="bunker-move-confirm"
                  onClick={() => issueBunkerMove(placeDest, true, t("beachhead.moveBunkerOrder", "Move the bunker"))}
                  className="flex min-h-[44px] items-center rounded-lg border border-amber-200/50 bg-amber-900/70 px-3 text-[13px] font-semibold text-amber-50">
                  {t("beachhead.moveAnyway", "Move anyway — take the lines down")}
                </button>
                <button type="button" data-testid="bunker-place-repick" onClick={() => setPlaceDest(null)} className={btn}>{t("beachhead.placeRepick", "Pick another spot")}</button>
                <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className={btn}>{t("beachhead.placeCancel", "Cancel")}</button>
              </div>
            </div>
          );
          return (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" data-testid="bunker-move-confirm"
                onClick={() => issueBunkerMove(placeDest, false, t("beachhead.moveBunkerOrder", "Move the bunker"))}
                className="flex min-h-[44px] items-center rounded-lg border border-emerald-200/40 bg-emerald-950/60 px-3 text-[13px] font-semibold text-emerald-50">
                {t("beachhead.moveSetDown", "Set it down here")}
              </button>
              <button type="button" data-testid="bunker-place-repick" onClick={() => setPlaceDest(null)} className={btn}>{t("beachhead.placeRepick", "Pick another spot")}</button>
              <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className={btn}>{t("beachhead.placeCancel", "Cancel")}</button>
            </div>
          );
        })()}
        {placing && placeDest && placing.mode === "build" && (() => {
          const q = placeBunkerQuote(bh, viewer, placeDest.x, placeDest.y);
          if (!q.ok) return (
            <div className="mt-1.5">
              <p className="text-[12px] font-semibold text-rose-200">{q.error}</p>
              <div className="mt-1.5 flex gap-1.5">
                <button type="button" data-testid="bunker-place-repick" onClick={() => setPlaceDest(null)} className={btn}>{t("beachhead.placeRepick", "Pick another spot")}</button>
                <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className={btn}>{t("beachhead.placeCancel", "Cancel")}</button>
              </div>
            </div>
          );
          return (
            <div className="mt-1.5">
              <p className="text-[12px] text-text-2">
                {t("beachhead.buildRead", "{sector} — a {size} stands there. Your placements in this section: {placed} of {allowance}.", {
                  sector: q.sector?.label ?? "",
                  size: q.size ?? "",
                  placed: q.placed ?? 0,
                  allowance: q.allowance ?? 10,
                })}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" data-testid="bunker-build-confirm"
                  onClick={() => issueBunkerPlace(placeDest, t("beachhead.buildBunkerOrder", "Build the bunker"))}
                  className="flex min-h-[44px] items-center rounded-lg border border-emerald-200/40 bg-emerald-950/60 px-3 text-[13px] font-semibold text-emerald-50">
                  {t("beachhead.buildHere", "Build it here")}
                </button>
                <button type="button" data-testid="bunker-place-repick" onClick={() => setPlaceDest(null)} className={btn}>{t("beachhead.placeRepick", "Pick another spot")}</button>
                <button type="button" data-testid="bunker-place-cancel" onClick={cancel} className={btn}>{t("beachhead.placeCancel", "Cancel")}</button>
              </div>
            </div>
          );
        })()}
      </div>
    );
  })() : null;
  // ---- BUNKER PRESETS (owner Nov 26 2026) ---------------------------
  // The bench carries the preset family's bunker door: an EMPTY held
  // bunker is offered the stamp (the completion prompt — "this
  // bunker stands empty, stamp a saved setup?"), and any held bunker
  // offers its standing setup to the book. Apply is DRY-RUN first
  // against a clone of the records the verb touches (the account
  // book, this beachhead, home stores) through the same
  // applyBunkerPresetChange the server runs — the verdict and its
  // NEED / HAVE / SHORT ledger render here, and only a passed proof
  // posts. The standing guns a swap takes down come back as packs
  // server-side (the dismantle split).
  const panelPresets = canBuild && selected && bh && token && onAction ? (() => {
    const book = sanitizeBunkerPresetBook(state.bunkerPresets);
    const names = Object.keys(book.presets);
    const res = state.resources;
    const mountsEmpty =
      (selected.emplaced ?? []).length === 0 &&
      fieldedKitAt(selected, packState.fielded, now).length === 0;
    const kindLabel = (kind: string) =>
      kind in TURRETS ? t(`beachhead.turret.${kind}`, TURRETS[kind as TurretKind].name) : kind;
    const summaryOf = (kinds: readonly string[]) =>
      kinds.length === 0
        ? t("bunkerPresets.bareSummary", "No guns — strips the bunker bare")
        : kinds.map(kindLabel).join(" · ");
    const dryRunApply = (name: string) => {
      const holder = { bunkerPresets: structuredClone(state.bunkerPresets) } as unknown as GameState;
      const bhClone = structuredClone(bh);
      const storesClone = { supplies: res.supplies, warplate: res.warplate, plasma: res.plasma };
      return applyBunkerPresetChange(holder, bhClone, viewer, { type: "apply-preset", bunkerId: selected.id, name }, storesClone);
    };
    const stamp = (name: string) => {
      const proof = dryRunApply(name);
      if (!proof.ok) {
        setPresetVerdict({ name, error: proof.error, ledger: proof.ledger });
        return;
      }
      setPresetVerdict(null);
      issuePreset("presetApply", name, t("bunkerPresets.stamp", "Stamp “{name}”", { name }));
    };
    return (
      <div className="mt-3 border-t border-line pt-3" data-testid="beachhead-bunker-presets">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-1">
          {t("bunkerPresets.title", "Bunker setups")}
        </p>
        {mountsEmpty && names.length > 0 && (
          <p className="mt-1 text-xs font-medium text-amber-200">
            {t("bunkerPresets.emptyPrompt", "This bunker stands empty — stamp a saved setup?")}
          </p>
        )}
        {names.length === 0 ? (
          <p className="mt-1 text-[11px] text-text-3">
            {t("bunkerPresets.none", "No saved setups yet — save this bunker's setup below and it stamps onto the next empty bunker in one tap.")}
          </p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {names.map((name) => {
              const preset = book.presets[name];
              const verdict = presetVerdict?.name === name ? presetVerdict : null;
              const renaming = presetRename?.name === name;
              return (
                <div key={name} className="rounded-lg border border-line bg-surf-2 px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-text-1">{name}</span>
                      <span className="block truncate text-[11px] text-text-3">{summaryOf(preset.kinds)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => stamp(name)}
                      data-testid={`bunker-preset-stamp-${name}`}
                      className="min-h-[44px] flex-none rounded-lg border border-amber-400/40 bg-black/60 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
                    >
                      {t("bunkerPresets.stampBtn", "Stamp")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPresetRename(renaming ? null : { name, to: name })}
                      aria-expanded={!!renaming}
                      className="min-h-[44px] flex-none rounded-lg border border-line bg-black/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-text-2 hover:bg-black/60"
                    >
                      {t("bunkerPresets.renameBtn", "Rename")}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPresetVerdict(null); issuePreset("presetDelete", name, t("bunkerPresets.strike", "Strike “{name}”", { name })); }}
                      className="min-h-[44px] flex-none rounded-lg border border-rose-400/40 bg-black/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-rose-200 hover:bg-black/60"
                    >
                      {t("bunkerPresets.strikeBtn", "Strike")}
                    </button>
                  </div>
                  {renaming && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={presetRename.to}
                        maxLength={40}
                        onChange={(e) => setPresetRename({ name, to: e.target.value })}
                        aria-label={t("bunkerPresets.renameBtn", "Rename")}
                        className="min-w-0 flex-1 rounded border border-line bg-black/40 px-2 py-2 text-sm text-text-1"
                      />
                      <button
                        type="button"
                        disabled={presetRename.to.trim().length === 0}
                        onClick={() => { issuePreset("presetRename", name, t("bunkerPresets.rename", "Rename “{name}”", { name }), presetRename.to.trim()); setPresetRename(null); }}
                        className="min-h-[44px] flex-none rounded-lg border border-amber-400/40 bg-black/60 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {t("bunkerPresets.renameSave", "Save name")}
                      </button>
                    </div>
                  )}
                  {verdict && (
                    <div className="mt-2" role="alert">
                      <p className="text-[11px] font-medium text-rose-200">{verdict.error}</p>
                      {verdict.ledger && verdict.ledger.length > 0 && (
                        <table className="mt-1 w-full text-[11px] text-text-2">
                          <thead>
                            <tr className="text-left text-text-3">
                              <th className="pr-2 font-medium">{t("bunkerPresets.needCol", "Need")}</th>
                              <th className="pr-2 font-medium">{t("bunkerPresets.haveCol", "Have")}</th>
                              <th className="font-medium">{t("bunkerPresets.shortCol", "Short")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {verdict.ledger.map((l) => (
                              <tr key={l.label}>
                                <td className="pr-2">{l.label} {l.need}</td>
                                <td className="pr-2">{l.have}</td>
                                <td className={l.short > 0 ? "font-semibold text-rose-200" : ""}>{l.short}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={presetName}
            maxLength={40}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder={t("bunkerPresets.namePlaceholder", "Name this setup")}
            aria-label={t("bunkerPresets.namePlaceholder", "Name this setup")}
            data-testid="bunker-preset-name"
            className="min-w-0 flex-1 rounded border border-line bg-black/40 px-2 py-2 text-sm text-text-1"
          />
          <button
            type="button"
            disabled={presetName.trim().length === 0}
            onClick={() => { issuePreset("presetSave", presetName.trim(), t("bunkerPresets.save", "Save setup “{name}”", { name: presetName.trim() })); setPresetName(""); }}
            data-testid="bunker-preset-save"
            className="min-h-[44px] flex-none rounded-lg border border-amber-400/40 bg-black/60 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("bunkerPresets.saveBtn", "Save this setup")}
          </button>
        </div>
      </div>
    );
  })() : null;

  // The ARMED pack placement (the Defenses ledger's Place… arms a
  // kind; its ghost stands on this bunker's map and the confirm
  // lives here). The idle pack list that used to surround it is gone
  // with the rest of the bench's turret handling — the ledger and
  // the big card both carry the picking now.
  const panelPlacing = canBuild && selected && selectedRead && token && onAction && placingKind ? (() => {
    const kind = placingKind;
    const gate = deployGate(packState, defenseLevel, { kind, spotId: selected.id, chair: "bench" });
    const spec = turretPackSpec(kind);
    return (
      <div className="mt-3 border-t border-line pt-3" data-testid="turret-place-block">
        <p className="text-xs font-semibold text-text-1">
          {t("defense.deployTitle", "Deploy a pack here")} — {spec?.name ?? kind}
        </p>
        <p className={`mt-1 text-[11px] font-medium ${gate.ok ? "text-emerald-200" : "text-rose-200"}`}>
          {gate.ok
            ? t("defense.placeReady", "Look at the map: the {name} stands ghosted on this ground, ringed green — this ground takes it.", { name: spec?.name ?? kind })
            : (gate.error ?? t("defense.placeRefused", "This ground refuses the placement."))}
        </p>
        {/* THE PLACEMENT READ (owner, Nov 1 2026) — priced BEFORE
            commit from the same public guns the overlay draws. */}
        {(() => {
          const cov = placementCoverage(bh, gunSites, selected.x, selected.y, kind as TurretKind);
          if (cov.incoming.length === 0) return null;
          const list = cov.incoming
            .map((g) => `${TURRETS[g.kind]?.name ?? g.kind} (${(TURRETS[g.kind]?.rangeM ?? 0).toLocaleString("en-US")} m)`)
            .join(" · ");
          return (
            <p className="mt-1 text-[11px] font-medium text-sky-200">
              {t("defense.coverageRead", "Enemy reach over this ground: {list}.", { list })}
              {cov.aegisAnswersHere
                ? ` ${t("defense.coverageAegis", "This Aegis stands under their arcing fire and answers it.")}`
                : ""}
            </p>
          );
        })()}
        <div className="mt-1.5 flex gap-2">
          <button
            type="button"
            data-testid="turret-deploy-confirm"
            disabled={!gate.ok}
            onClick={() => { setPlacingKind(null); issueDeployPackBench(selected.id, kind as TurretKind, t("defense.deployBtn", "Deploy")); }}
            className="min-h-[44px] flex-1 rounded-lg border border-emerald-400/50 bg-emerald-950/60 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-emerald-200 hover:bg-emerald-900/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("defense.confirmDeploy", "Deploy here")}
          </button>
          <button
            type="button"
            data-testid="turret-deploy-cancel"
            onClick={() => setPlacingKind(null)}
            className="min-h-[44px] flex-none rounded-lg border border-line bg-black/60 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-text-2 hover:bg-black/80"
          >
            {t("defense.cancel", "Cancel")}
          </button>
        </div>
      </div>
    );
  })() : null;

  /** The radar's viewport frame: the main camera's half-extents in
   *  world units, or null before the first fit. */
  const radarViewport = () => {
    const canvas = canvasRef.current;
    const cam = camRef.current;
    if (!canvas || cam.scale === 0) return null;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return null;
    return { halfW: (W / 2) / cam.scale, halfH: (H / 2) / (cam.scale * ySquashOf(canvas)) };
  };

  // DEFENSES LEDGER + CARD (Oct 31 2026): one row per turret that
  // stands on this beachhead under my name — emplaced kit on
  // bunkers that answer to me, and every pack turret fielded on its
  // bunkers. One fact per line: the gun, the ground, the state.
  // (The label/state helpers live up by bunkerAnswersToMe — the
  // bunker panel's bench rows call them from an IIFE that evaluates
  // BEFORE this point in the render pass; helpers declared here
  // would still be in their TDZ and the panel would crash the
  // whole view the moment a turret existed. Proven by probe,
  // Oct 31 2026: "Cannot access … before initialization".)
  interface DefenseRow {
    key: string;
    card: TurretCardRef;
    kind: TurretKind;
    name: string;
    location: string;
    state: string;
    tone: "standing" | "building" | "silent";
  }
  const defenseRows: DefenseRow[] = [];
  if (bh) {
    for (const b of bh.bunkers) {
      if (!bunkerAnswersToMe(b)) continue;
      (b.emplaced ?? []).forEach((kit, i) => {
        if (!(kit.kind in TURRETS)) return;
        const st = kitStateLine(b, i);
        defenseRows.push({
          key: `kit-${b.id}-${i}`,
          card: { source: "kit", bunkerId: b.id, index: i },
          kind: kit.kind as TurretKind,
          name: kit.name,
          location: locationOf(b),
          state: st.line,
          tone: st.tone,
        });
      });
    }
    for (const [spotId, list] of fieldedByBunker) {
      const b = bh.bunkers.find((x) => x.id === spotId);
      if (!b) continue;
      for (const f of list) {
        const st = fieldedStateLine(f);
        defenseRows.push({
          key: f.id,
          card: { source: "fielded", turretId: f.id },
          kind: f.kind as TurretKind,
          name: turretPackSpec(f.kind)?.name ?? f.kind,
          location: locationOf(b),
          state: st.line,
          tone: st.tone,
        });
      }
    }
    defenseRows.sort((a, z) => a.location.localeCompare(z.location) || a.name.localeCompare(z.name));
  }
  // The card's live view of its turret — re-derived from state on
  // every render, so a turret that goes down (dismantled, destroyed)
  // takes its card with it instead of haunting the screen.
  // ---- THE BIG BUNKER — picture data (Nov 1 2026) ------------------
  // Spots are the bunker's mounts and fieldings in the map's own
  // ring order: emplaced kit on its mounts (occupied, then NAKED
  // mounts), fielded pack turrets behind them, and one naked
  // fielding spot while the commander has a pack he could stand
  // here. The picture lays them out with the same turretRingSlots
  // spread as the wide view, scaled up — a spot in the picture is
  // the spot on the map, bigger.
  type BigSpot =
    | { type: "kit"; index: number; kind: TurretKind; readyAt?: number; placedAt?: number; wrecked?: boolean }
    | { type: "fielded"; turretId: string; kind: TurretKind; readyAt?: number; placedAt?: number; wrecked?: boolean }
    | { type: "naked-kit" }
    | { type: "naked-pack" };
  const bigBunker = bigBunkerId && bh ? (bh.bunkers.find((b) => b.id === bigBunkerId) ?? null) : null;
  const bigRead = bigBunker ? (readById.get(bigBunker.id) ?? null) : null;
  const bigMine = bigBunker ? bunkerAnswersToMe(bigBunker) : false;
  const bigSize: BunkerSize = bigRead?.size ?? (bigBunker ? bunkerSize(bigBunker) : "bastion");
  const bigSpots: BigSpot[] = (() => {
    if (!bigBunker) return [];
    const spots: BigSpot[] = [];
    const defenses = (bigRead?.defenses ?? bigBunker.emplaced ?? []) as readonly {
      kind: string;
      name: string;
      readyAt?: number;
      placedAt?: number;
      hp01?: number;
    }[];
    const mounts = turretMountState(bigSize, bigBunker.emplaced ?? []);
    defenses.forEach((k, i) => {
      if (!(k.kind in TURRETS)) return;
      spots.push({
        type: "kit",
        index: i,
        kind: k.kind as TurretKind,
        readyAt: k.readyAt,
        placedAt: k.placedAt,
        wrecked: kitWrecked(k),
      });
    });
    for (let m = spots.length; m < mounts.max; m++) spots.push({ type: "naked-kit" });
    for (const f of fieldedByBunker.get(bigBunker.id) ?? []) {
      spots.push({
        type: "fielded",
        turretId: f.id,
        kind: f.kind as TurretKind,
        readyAt: f.status === "building" ? f.readyAt : undefined,
        placedAt: f.deployedAt ?? f.readyAt - FIELD_TURRET_BUILD_MS,
        wrecked: fieldedWrecked(f),
      });
    }
    if (bigMine && token && onAction && packInventory(packState).length > 0) spots.push({ type: "naked-pack" });
    return spots;
  })();
  const bigSel: number | null = (() => {
    if (bigSpot !== null) return bigSpot < bigSpots.length ? bigSpot : null;
    if (!bigSpotCard) return null;
    const card = bigSpotCard;
    const i =
      card.source === "kit"
        ? bigSpots.findIndex((s) => s.type === "kit" && s.index === card.index)
        : bigSpots.findIndex((s) => s.type === "fielded" && s.turretId === card.turretId);
    return i >= 0 ? i : null;
  })();
  // The picture's backdrop: the bunker's own sprite, drawn big on a
  // canvas behind the DOM spots (the sprite cache is the map's).
  useEffect(() => {
    const cv = bigCanvasRef.current;
    if (!cv || !bigBunker) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const vState = bunkerViewState(bigBunker);
    const spr = bunkerSprite(
      bigSize,
      vState === "empty" ? "open" : vState === "converting" ? "scaffold" : "roof",
      ownerColor(bigBunker, viewer),
      WORLD_CONFIG_PUBLIC.raceLock,
    );
    const W = cv.width;
    const H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const scale = (W * 0.52) / BUNKER_SPRITE.padW;
    const drawW = BUNKER_SPRITE.w * scale;
    const drawH = BUNKER_SPRITE.h * scale;
    ctx.drawImage(
      spr,
      W / 2 - BUNKER_SPRITE.cx * scale,
      H * 0.46 - BUNKER_SPRITE.cy * scale,
      drawW,
      drawH,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bigBunkerId, bigBunker, bigSize, viewer]);

  // ---- THE BIG BUNKER — the picture itself (Nov 1 2026) ------------
  const bigView = (() => {
    if (!bigBunker || !bh) return null;
    const b = bigBunker;
    const stageW = Math.min(430, Math.max(320, (typeof window !== "undefined" ? window.innerWidth : 390) - 20));
    const stageH = Math.round(stageW * 0.94);
    const padW = stageW * 0.52;
    const padH = padW * (BUNKER_SPRITE.padH / BUNKER_SPRITE.padW);
    const nSpots = bigSpots.length;
    const tw = nSpots >= 8 ? 22 : nSpots >= 5 ? 26 : 30;
    const slots = turretRingSlots(Math.max(1, nSpots), tw, padW, padH);
    const cx = stageW / 2;
    const cy = stageH * 0.46;
    const ownDepot = bigRead?.ownDepot ?? null;
    const starved = ownDepot ? bunkerStarved(b) : false;
    const mounts = turretMountState(bigSize, b.emplaced ?? []);
    const selSpot = bigSel !== null ? bigSpots[bigSel] : undefined;
    const closeBig = () => {
      setBigBunkerId(null);
      setBigSpot(null);
      setBigSpotCard(null);
      setBigGhost(null);
      setBigReplaceArmed(false);
      setBigInfo(null);
    };
    const pickSpot = (i: number) => {
      sound.click();
      setBigSpot(i);
      setBigSpotCard(null);
      setBigGhost(null);
      setBigReplaceArmed(false);
      setBigInfo(null);
    };
    const res = state.resources;
    const kitGate = (kind: TurretKind): boolean => {
      const spec = TURRETS[kind];
      if (spec.minSize && SIZE_RANK[bigSize] < SIZE_RANK[spec.minSize]) return false;
      return (["supplies", "warplate", "plasma"] as const).every(
        (r) => spec.build[r] <= 0 || Math.floor(res[r]) >= spec.build[r],
      );
    };
    const packGate = (kind: TurretKind, forReplace: boolean): boolean => {
      const g = deployGate(packState, defenseLevel, { kind, spotId: b.id, chair: "bench" });
      if (g.ok) return true;
      // A swap frees its gun first (the chained act takes the old
      // one off before deploying), so the cap alone never blocks it.
      return forReplace && !!g.error && g.error.startsWith("Turret cap reached");
    };
    const ghostGateOk = bigGhost
      ? bigGhost.family === "kit"
        ? kitGate(bigGhost.kind)
        : packGate(bigGhost.kind, bigGhost.mode === "replace")
      : false;
    // THE REASON (bunker-supply crew's flag, Nov 2 2026 — Button
    // Law): a gated pick on this card showed the red ghost and the
    // dead confirm but never said WHY, where the map picker speaks
    // its reason inline. Same gates, spoken here: the pack gate's
    // own error, or for a kit gun the cause kitGate checks — the
    // mount size first, then the short build material, named with
    // have/need so the fix is on the line.
    const ghostGateWhy = (() => {
      if (!bigGhost || ghostGateOk) return null;
      if (bigGhost.family === "pack") {
        const g = deployGate(packState, defenseLevel, { kind: bigGhost.kind, spotId: b.id, chair: "bench" });
        return g.error ?? t("defense.gateRefused", "That swap can't stand here.");
      }
      const spec = TURRETS[bigGhost.kind];
      if (spec.minSize && SIZE_RANK[bigSize] < SIZE_RANK[spec.minSize]) {
        return t("defense.gateTooBig", "Too big for this bunker — this gun mounts on {need}.", {
          need: spec.minSize === "fortress" ? t("defense.mountFortress", "a Fortress only") : t("defense.mountBastion", "a Bastion or a Fortress"),
        });
      }
      const short = (["supplies", "warplate", "plasma"] as const).filter(
        (r) => spec.build[r] > 0 && Math.floor(res[r]) < spec.build[r],
      );
      if (short.length > 0) {
        const list = short
          .map((r) => `${t(`defense.res.${r}`, r)} ${Math.floor(res[r])}/${spec.build[r]}`)
          .join(" · ");
        return t("defense.gateShortBuild", "Not enough to build it: {list}.", { list });
      }
      return t("defense.gateRefused", "That swap can't stand here.");
    })();
    const confirmGhost = () => {
      if (!bigGhost) return;
      const spot = bigSpots[bigGhost.spot];
      const name = t(`beachhead.turret.${bigGhost.kind}`, TURRETS[bigGhost.kind].name);
      if (bigGhost.mode === "place") {
        if (bigGhost.family === "kit") bigEmplace(b.id, bigGhost.kind, name);
        else issueDeployPackBench(b.id, bigGhost.kind, name);
      } else if (spot?.type === "kit") {
        bigReplace(b.id, { type: "kit", index: spot.index, kind: spot.kind }, bigGhost.family, bigGhost.kind, name);
      } else if (spot?.type === "fielded") {
        bigReplace(b.id, { type: "fielded", turretId: spot.turretId }, bigGhost.family, bigGhost.kind, name);
      }
      setBigGhost(null);
      setBigSpot(null);
      setBigSpotCard(null);
      setBigReplaceArmed(false);
      setBigInfo(null);
    };
    const takeOff = () => {
      if (!selSpot) return;
      if (selSpot.type === "kit") {
        issueDismantleKit(b.id, selSpot.kind, selSpot.index, t(`beachhead.turret.${selSpot.kind}`, TURRETS[selSpot.kind].name));
      } else if (selSpot.type === "fielded") {
        issueDismantleFielded(selSpot.turretId, t(`beachhead.turret.${selSpot.kind}`, TURRETS[selSpot.kind].name));
      }
      setBigSpot(null);
      setBigSpotCard(null);
      setBigGhost(null);
      setBigReplaceArmed(false);
      setBigInfo(null);
    };
    type Pick = { kind: TurretKind; family: "kit" | "pack"; ok: boolean; count?: number };
    const picks: Pick[] = (() => {
      if (bigGhost || !bigMine || bigSel === null || !selSpot) return [];
      if (selSpot.type === "naked-kit") {
        return TURRET_KINDS.map((kind) => ({ kind, family: "kit" as const, ok: kitGate(kind) }));
      }
      if (selSpot.type === "naked-pack") {
        return packInventory(packState).map(({ kind, count }) => ({
          kind: kind as TurretKind,
          family: "pack" as const,
          ok: packGate(kind as TurretKind, false),
          count,
        }));
      }
      if (!bigReplaceArmed) return [];
      const out: Pick[] = [];
      for (const kind of TURRET_KINDS) {
        if (selSpot.type === "kit" && kind === selSpot.kind) continue;
        out.push({
          kind,
          family: "kit",
          ok: kitGate(kind) && (selSpot.type === "kit" || mounts.used < mounts.max),
        });
      }
      for (const { kind, count } of packInventory(packState)) {
        const k = kind as TurretKind;
        if (selSpot.type === "fielded" && k === selSpot.kind) continue;
        out.push({ kind: k, family: "pack", ok: packGate(k, selSpot.type === "fielded"), count });
      }
      return out;
    })();
    const ghostImg = bigGhost ? (
      <span
        className={`pointer-events-none absolute inset-0 rounded-full border-2 border-dashed ${
          ghostGateOk ? "border-emerald-300" : "border-rose-400"
        }`}
      >
        <img src={turretSpriteUrl(bigGhost.kind)} alt="" className="h-full w-full opacity-55" draggable={false} />
      </span>
    ) : null;
    return (
      <div
        className="absolute inset-0 z-50 overflow-y-auto bg-[#070b12]/95 backdrop-blur-[2px]"
        data-testid="big-bunker"
        onClick={closeBig}
      >
        <div
          className="mx-auto flex min-h-full w-fit flex-col items-center justify-center px-2 py-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2" style={{ width: stageW }}>
            <p className="truncate text-sm font-bold text-text-1">
              {bunkerLabelOf(b)}{" "}
              <span className="font-normal text-text-3">
                · {bh.sectors.find((s) => s.id === b.sectorId)?.label ?? ""}
              </span>
            </p>
            {token && onAction && b.garrison && sameController(b.garrison.owner, viewer) && (
              <button
                type="button"
                data-testid="beachhead-move-open"
                onClick={() => {
                  sound.click();
                  setMove({
                    sourceId: b.id,
                    counts: { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 },
                  });
                  setMoveWin(true);
                  closeBig();
                }}
                className="min-h-[44px] flex-none rounded-md border border-emerald-300/40 bg-emerald-500/20 px-3 text-xs font-bold uppercase tracking-wider text-emerald-100"
              >
                🚶 {t("beachhead.moveTroops", "Move troops")}
              </button>
            )}
            {token && onAction && (
              <button
                type="button"
                data-testid="big-bunker-orders"
                onClick={() => {
                  setSelectedId(b.id);
                  closeBig();
                }}
                className="min-h-[44px] flex-none rounded-md border border-line bg-black/60 px-3 text-xs font-bold uppercase tracking-wider text-text-1"
              >
                ⚔ {t("beachhead.orders", "Orders")}
              </button>
            )}
            <button
              type="button"
              data-testid="big-bunker-close"
              onClick={closeBig}
              aria-label={t("beachhead.winClose", "Close window")}
              className="grid min-h-[44px] min-w-[44px] flex-none place-items-center rounded-md border border-line bg-black/60 text-lg text-text-1"
            >
              ✕
            </button>
          </div>
          <div
            className="relative mt-1 flex-none overflow-hidden rounded-2xl border border-white/15 bg-[radial-gradient(ellipse_at_center,#1a2432_0%,#0a0f16_70%)]"
            style={{ width: stageW, height: stageH }}
            data-testid="big-bunker-stage"
          >
            <canvas
              ref={bigCanvasRef}
              width={860}
              height={Math.round(860 * (stageH / stageW))}
              className="absolute inset-0 h-full w-full"
            />
            {ownDepot && (
              <div
                className="absolute left-2 top-2 flex items-center gap-1.5 rounded-md bg-black/70 px-2 py-1"
                data-testid="big-bunker-gauge"
              >
                {starved && <span className="animate-pulse text-[13px] leading-none text-amber-300">⚠</span>}
                <span className="block h-[6px] w-20 overflow-hidden rounded bg-white/20">
                  <span
                    className={`block h-full ${starved ? "bg-rose-400" : "bg-emerald-400"}`}
                    style={{
                      width: `${ownDepot.cap > 0 ? Math.min(100, Math.max(0, (ownDepot.units / ownDepot.cap) * 100)) : 0}%`,
                    }}
                  />
                </span>
                <span className="text-[11px] font-bold leading-none text-text-1">
                  {ownDepot.units}/{ownDepot.cap}
                </span>
              </div>
            )}
            {bigSpots.map((spot, i) => {
              const s = slots[i];
              if (!s) return null;
              const left = cx + s.dx - tw;
              const top = cy + s.dy - tw;
              const selected = bigSel === i;
              const ghostHere = bigGhost?.spot === i;
              if (spot.type === "naked-kit" || spot.type === "naked-pack") {
                return (
                  <button
                    key={i}
                    type="button"
                    data-testid={`big-spot-naked-${i}`}
                    disabled={!bigMine}
                    onClick={() => bigMine && pickSpot(i)}
                    aria-label={t("defense.nakedMount", "Empty mount")}
                    className={`absolute grid place-items-center rounded-full border-2 border-dashed ${
                      selected ? "border-white/80 bg-white/10" : "border-white/35 bg-black/25"
                    }`}
                    style={{ left, top, width: tw * 2, height: tw * 2 }}
                  >
                    <span className="text-xl font-light leading-none text-white/50">+</span>
                    {ghostHere && ghostImg}
                  </button>
                );
              }
              const ra = spot.readyAt;
              const building = typeof ra === "number" && ra > now;
              const prog =
                typeof ra === "number"
                  ? Math.min(1, Math.max(0, 1 - (ra - now) / Math.max(1, ra - (spot.placedAt ?? 0))))
                  : 1;
              return (
                <button
                  key={i}
                  type="button"
                  data-testid={`big-spot-${spot.type}-${i}`}
                  disabled={!bigMine}
                  onClick={() => bigMine && pickSpot(i)}
                  aria-label={t(`beachhead.turret.${spot.kind}`, TURRETS[spot.kind].name)}
                  className={`absolute rounded-full ${selected ? "ring-2 ring-white" : ""}`}
                  style={{ left, top, width: tw * 2, height: tw * 2 }}
                >
                  <img
                    src={spot.wrecked ? turretWreckSpriteUrl(spot.kind) : turretSpriteUrl(spot.kind)}
                    alt=""
                    className={`h-full w-full ${building ? "opacity-50" : ""}`}
                    draggable={false}
                  />
                  {spot.wrecked && (
                    <span className="absolute inset-x-0 bottom-0 block bg-black/70 py-px text-center text-[8px] font-bold uppercase tracking-wider text-rose-200">
                      {t("defense.wrecked", "Wrecked")}
                    </span>
                  )}
                  {building && (
                    <span className="absolute inset-x-1 bottom-0 block h-[3px] overflow-hidden rounded bg-white/25">
                      <span className="block h-full bg-emerald-400" style={{ width: `${prog * 100}%` }} />
                    </span>
                  )}
                  {ghostHere && ghostImg}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex w-full flex-col items-center gap-2" style={{ width: stageW, minHeight: 96 }}>
            {bigGhost ? (
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-3">
                  <img src={turretPaintingUrl(bigGhost.kind)} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <button
                    type="button"
                    data-testid="big-ghost-confirm"
                    disabled={!ghostGateOk}
                    onClick={confirmGhost}
                    className="min-h-[48px] rounded-lg border border-emerald-400/50 bg-emerald-950/60 px-5 text-sm font-bold uppercase tracking-wider text-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ✓{" "}
                    {bigGhost.mode === "replace"
                      ? t("defense.swap", "Swap")
                      : bigGhost.family === "kit"
                        ? t("beachhead.emplace", "Emplace")
                        : t("defense.deployBtn", "Deploy")}
                  </button>
                  <button
                    type="button"
                    data-testid="big-ghost-cancel"
                    onClick={() => setBigGhost(null)}
                    aria-label={t("defense.cancel", "Cancel")}
                    className="min-h-[48px] min-w-[48px] rounded-lg border border-line bg-black/60 px-3 text-text-1"
                  >
                    ✕
                  </button>
                </div>
                {!ghostGateOk && ghostGateWhy && (
                  <p data-testid="big-ghost-why" className="max-w-full text-center text-[11px] font-medium leading-snug text-rose-200">
                    {ghostGateWhy}
                  </p>
                )}
              </div>
            ) : selSpot && (selSpot.type === "kit" || selSpot.type === "fielded") && selSpot.wrecked ? (
              // TURRET DEATH (Nov 3 2026): the wreck's sheet — its
              // ruin, its verdict, and ONE verb: CLEAR WRECK (the
              // holder's hand only; it returns NOTHING). REPLACE /
              // TAKE OFF belong to guns that still stand. An enemy's
              // wreck is stated honestly: their ground, their ruin.
              <div className="flex items-center gap-3" data-testid="big-wreck-sheet">
                <img src={turretWreckPaintingUrl(selSpot.kind)} alt="" className="h-12 w-12 rounded-lg object-cover" />
                {bigMine ? (
                  <>
                    <span className="max-w-[180px] text-[11px] font-medium leading-snug text-rose-100">
                      {t("defense.wreckedLine", "Wrecked — it fires nothing and eats no feed. Clearing it frees the spot and returns nothing.")}
                    </span>
                    <button
                      type="button"
                      data-testid="big-clear-wreck"
                      onClick={() => {
                        if (selSpot.type === "kit") {
                          issueClearWreckKit(b.id, selSpot.index, t(`beachhead.turret.${selSpot.kind}`, TURRETS[selSpot.kind].name));
                        } else {
                          issueClearWreckFielded(selSpot.turretId, t(`beachhead.turret.${selSpot.kind}`, TURRETS[selSpot.kind].name));
                        }
                        setBigSpot(null);
                        setBigSpotCard(null);
                        setBigGhost(null);
                        setBigReplaceArmed(false);
                      }}
                      className="min-h-[48px] rounded-lg border border-rose-300/50 bg-rose-950/70 px-5 text-sm font-bold uppercase tracking-wider text-rose-100"
                    >
                      🧹 {t("defense.clearWreck", "Clear wreck")}
                    </button>
                  </>
                ) : (
                  <span className="max-w-[240px] text-[11px] font-medium leading-snug text-text-2">
                    {t("defense.wreckNotYours", "Wrecked — this ruin stands on their ground. Only its holder can clear it.")}
                  </span>
                )}
              </div>
            ) : bigMine && selSpot && (selSpot.type === "kit" || selSpot.type === "fielded") && !bigReplaceArmed ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-testid="big-info-chip"
                  onClick={() => { sound.click(); setBigInfo(selSpot.kind); }}
                  aria-label={t("defense.infoAbout", "About this turret")}
                  className="flex-none rounded-lg ring-white/40 focus:outline-none focus-visible:ring-2"
                >
                  <img src={turretPaintingUrl(selSpot.kind)} alt="" className="h-12 w-12 rounded-lg object-cover" draggable={false} />
                </button>
                <button
                  type="button"
                  data-testid="big-replace"
                  onClick={() => setBigReplaceArmed(true)}
                  className="min-h-[48px] rounded-lg border border-amber-400/40 bg-black/60 px-5 text-sm font-bold uppercase tracking-wider text-amber-100"
                >
                  🔁 {t("defense.replace", "Replace")}
                </button>
                <button
                  type="button"
                  data-testid="big-takeoff"
                  onClick={takeOff}
                  className="min-h-[48px] rounded-lg border border-rose-300/40 bg-rose-950/60 px-5 text-sm font-bold uppercase tracking-wider text-rose-100"
                >
                  ⬇ {t("defense.takeOff", "Take off")}
                </button>
                <button
                  type="button"
                  data-testid="big-info"
                  onClick={() => { sound.click(); setBigInfo(selSpot.kind); }}
                  className="min-h-[48px] rounded-lg border border-sky-300/40 bg-sky-950/60 px-5 text-sm font-bold uppercase tracking-wider text-sky-100"
                >
                  ℹ {t("defense.info", "Info")}
                </button>
              </div>
            ) : picks.length > 0 ? (
              <div className="flex w-full flex-wrap items-start justify-center gap-2" data-testid="big-picker">
                {picks.map((pk) => (
                  <button
                    key={`${pk.family}-${pk.kind}`}
                    type="button"
                    data-testid={`big-pick-${pk.family}-${pk.kind}`}
                    onClick={() =>
                      bigSel !== null &&
                      setBigGhost({
                        spot: bigSel,
                        kind: pk.kind,
                        family: pk.family,
                        mode: selSpot && (selSpot.type === "kit" || selSpot.type === "fielded") ? "replace" : "place",
                      })
                    }
                    className={`flex w-[54px] flex-col items-center gap-0.5 rounded-lg border-2 p-1 ${
                      pk.ok ? "border-emerald-400/60 bg-emerald-950/40" : "border-rose-400/50 bg-rose-950/30 opacity-60"
                    }`}
                  >
                    <img src={turretPaintingUrl(pk.kind)} alt="" className="h-10 w-10 rounded object-cover" />
                    <span className="w-full truncate text-center text-[9px] font-semibold leading-tight text-text-2">
                      {t(`beachhead.turret.${pk.kind}`, TURRETS[pk.kind].name).replace(" Turret", "")}
                    </span>
                    {pk.count !== undefined && (
                      <span className="text-[9px] font-bold leading-tight text-text-1">×{pk.count}</span>
                    )}
                  </button>
                ))}
              </div>
            ) : bigMine ? (
              <p className="pt-2 text-center text-[11px] text-text-3">
                {t("defense.bigHint", "Tap a turret — or an empty mount.")}
              </p>
            ) : null}
          </div>
          {/* SUPPLY ON THE CARD (owner's grade walk, Nov 2 2026): the
              gauge up top READS the depot; this strip FEEDS it — the
              guns' NEED for one fight, home stores' HAVE, and the one
              tap that moves real supplies through the model's own
              stockDepot door. A bunker he just took can be fed from
              the same picture where he plants its guns. */}
          {bigMine && ownDepot && token && onAction && (() => {
            const plan = turretFeedPlanCombined(b, packState.fielded, now);
            const need = plan.reduce((n, e) => n + e.spec.feedPerFight, 0);
            const have = ownDepot.units;
            const room = Math.max(0, ownDepot.cap - have);
            const home = Math.floor(res.supplies);
            const shortfall = Math.max(0, need - have);
            const amount = Math.min(room, home, shortfall > 0 ? shortfall : room);
            return (
              <div
                className="mt-2 rounded-xl border border-white/15 bg-black/50 px-3 py-2"
                style={{ width: stageW }}
                data-testid="big-bunker-supply"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-text-1">
                    {t("beachhead.depotLine", "Depot: {n} / {cap} supplies", { n: have, cap: ownDepot.cap })}
                    {need > 0 && (
                      <span className="font-normal text-text-2">
                        {" · "}
                        {t("beachhead.supplyNeed", "Guns need {need} a fight", { need })}
                      </span>
                    )}
                    <span className="font-normal text-text-3">
                      {" · "}
                      {t("beachhead.supplyHome", "Home stores: {n}", { n: home })}
                    </span>
                  </p>
                  {amount > 0 && (
                    <button
                      type="button"
                      data-testid="big-supply-btn"
                      onClick={() => issueStockAmount(b.id, amount, t("beachhead.stockBtn", "Stock supplies"))}
                      className="min-h-[44px] flex-none rounded-lg border border-amber-400/40 bg-black/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 hover:bg-black/80"
                    >
                      {t("beachhead.supplyBtnN", "Supply +{n}", { n: amount })}
                    </button>
                  )}
                </div>
                {shortfall > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-rose-200">
                    {t("beachhead.supplyShort", "Short {n} — guns past that stand silent.", { n: shortfall })}
                  </p>
                )}
                {room < 1 ? (
                  <p className="mt-1 text-[11px] font-medium text-text-2">{t("beachhead.depotFull", "Depot full.")}</p>
                ) : home < 1 ? (
                  <p className="mt-1 text-[11px] font-medium text-rose-200">
                    {t("beachhead.supplyNoHome", "No supplies in home stores. Held ground refills its depot over time — fastest with a Supply Turret on the line.")}
                  </p>
                ) : null}
              </div>
            );
          })()}
        </div>
        {bigInfo && selSpot && (selSpot.type === "kit" || selSpot.type === "fielded") && selSpot.kind === bigInfo && (
          <div
            className="absolute inset-0 z-10 grid place-items-center bg-black/60 p-4"
            data-testid="turret-info-backdrop"
            onClick={(e) => {
              e.stopPropagation();
              setBigInfo(null);
            }}
          >
            {(() => {
              const info = turretInfo(bigInfo);
              return (
                <div
                  className="max-h-full w-full max-w-[350px] overflow-y-auto rounded-xl border border-white/20 bg-[#0c1320] p-4 shadow-2xl"
                  data-testid="turret-info-card"
                  role="dialog"
                  aria-label={t(`beachhead.turret.${bigInfo}`, TURRETS[bigInfo].name)}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={turretPaintingUrl(bigInfo)}
                      alt=""
                      className="h-11 w-11 flex-none rounded-lg object-cover"
                      draggable={false}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold leading-tight text-text-1">
                        {t(`beachhead.turret.${bigInfo}`, TURRETS[bigInfo].name)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                        {info.classLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="turret-info-close"
                      onClick={() => setBigInfo(null)}
                      aria-label={t("beachhead.winClose", "Close window")}
                      className="grid min-h-[44px] min-w-[44px] flex-none place-items-center rounded-md border border-line bg-black/60 text-lg text-text-1"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="mt-2 text-[13px] leading-snug text-text-2">{info.blurb}</p>
                  <p className="mt-1 text-[12px] leading-snug text-text-3">{info.classGloss}</p>
                  <div className="mt-2">
                    <TurretInfoRows kind={bigInfo} showFeed optimumLabel={t("defense.infoBest", "At its best")} />
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  })();

  const cardView = ((): null | {
    name: string;
    kind: TurretKind;
    location: string;
    state: string;
    canDismantle: boolean;
    dismantle: () => void;
    /** TURRET DEATH (Nov 3 2026): a wreck's card swaps DISMANTLE
     *  for CLEAR WRECK (which returns nothing). */
    wrecked: boolean;
    canClearWreck: boolean;
    clearWreck: () => void;
    /** SUPPLY FEED (Nov 15 2026): the Supply Turret's working
     *  read (game/supply-feed.ts) — the bench card shows it too. */
    supplyFeed?: {
      store: number;
      cap: number;
      feeding: number;
      state: "building" | "wrecked" | "dry" | "feeding";
      have: number;
      stock?: (amount: number) => void;
    } | null;
  } => {
    if (!turretCard || !bh) return null;
    if (turretCard.source === "kit") {
      const b = bh.bunkers.find((x) => x.id === turretCard.bunkerId);
      const kit = b?.emplaced?.[turretCard.index];
      if (!b || !kit || !(kit.kind in TURRETS)) return null;
      const kind = kit.kind as TurretKind;
      const idx = turretCard.index;
      const wrecked = kitWrecked(kit);
      return {
        name: kit.name,
        kind,
        location: locationOf(b),
        state: kitStateLine(b, idx).line,
        canDismantle: !!token && !!onAction && bunkerWorkable(b),
        dismantle: () => issueDismantleKit(b.id, kind, idx, t("defense.dismantle", "Dismantle")),
        wrecked,
        canClearWreck: !!token && !!onAction && bunkerWorkable(b),
        clearWreck: () => issueClearWreckKit(b.id, idx, kit.name),
      };
    }
    const f = packState.fielded.find((x) => x.id === turretCard.turretId);
    if (!f) return null;
    const b = bh.bunkers.find((x) => x.id === f.spotId);
    return {
      name: turretPackSpec(f.kind)?.name ?? f.kind,
      kind: f.kind as TurretKind,
      location: b ? locationOf(b) : t("defense.onSection", "Holding a site section"),
      state: fieldedStateLine(f).line,
      canDismantle: !!token && !!onAction,
      dismantle: () => issueDismantleFielded(f.id, t("defense.dismantle", "Dismantle")),
      wrecked: fieldedWrecked(f),
      canClearWreck: !!token && !!onAction,
      clearWreck: () => issueClearWreckFielded(f.id, turretPackSpec(f.kind)?.name ?? f.kind),
      // SUPPLY FEED (Nov 15 2026): the working read, computed by
      // the one assignment the fight itself uses — posts standing
      // on this ground + this ground's supply turrets as sources.
      supplyFeed:
        f.kind === "supply-turret"
          ? (() => {
              const ownSpots = new Set([bh.id]);
              const sources: FeedSource[] = [
                ...stagingPostsOnGround(stagingPostStateOf(state), bh.id).map((p) => ({
                  key: stagingPostFeedKey(p.id),
                  x: p.x,
                  z: p.z,
                  radiusM: STAGING_POST_FEED_RADIUS_M,
                  store: p.store,
                })),
                ...supplyTurretFeedSources(packState, Date.now(), ownSpots),
              ];
              const read = supplyFeedRead(
                packState,
                f.id,
                sources,
                new Set(bh.bunkers.map((x) => x.id)),
                ownSpots,
                Date.now(),
              );
              if (!read) return null;
              return {
                store: read.store,
                cap: read.cap,
                feeding: read.feeding,
                state: read.state,
                have: Math.floor(state.resources.supplies),
                stock:
                  token && onAction
                    ? (amount: number) => issueStockSupplyTurret(f.id, amount)
                    : undefined,
              };
            })()
          : null,
    };
  })();

  return (
    <div
      className={
        variant === "page"
          ? "relative flex h-full min-h-0 flex-col"
          : "relative rounded-xl border border-line bg-surf-2/40 p-4"
      }
      data-testid="beachhead-view"
    >
      {variant === "card" && (
      <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text-1">
            <Icon name="emblem" size={16} /> {bh.name} — {t("beachhead.wideTitle", "The Wide Picture")}
          </h3>
          <p className="mt-0.5 max-w-2xl text-xs text-text-3">
            {t(
              "beachhead.intro",
              "Miles of front, read at a glance. Filled bunkers hold; empty ones are open doors — for you and for them. Taking a held bunker starts a conversion: it isn't yours until the work is done and it goes solid.",
            )}
          </p>
        </div>
        {beachheads.length > 1 && (
          <select
            className="rounded-md border border-line bg-surf-3 px-2 py-1 text-xs text-text-1"
            value={bh.id}
            onChange={(e) => { setBhId(e.target.value); setSelectedId(null); camRef.current.scale = 0; }}
            aria-label={t("beachhead.pick", "Choose beachhead")}
          >
            {beachheads.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}
      </div>
      )}

      {variant === "card" && <div className="mb-2">{summaryPills}</div>}

      <div
        className={
          variant === "page"
            ? "relative min-h-0 flex-1 overflow-hidden"
            : "relative overflow-hidden rounded-lg border border-line"
        }
      >
        <canvas
          ref={canvasRef}
          className={
            variant === "page"
              ? "absolute inset-0 block h-full w-full touch-none cursor-grab active:cursor-grabbing"
              : "block h-[440px] w-full touch-none cursor-grab active:cursor-grabbing"
          }
          role="application"
          aria-label={t("beachhead.mapLabel", "Beachhead wide-picture map — drag to pan, scroll or pinch to zoom, tap a bunker to select it")}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.nativeEvent.offsetX, e.nativeEvent.offsetY)}
          onKeyDown={(e) => {
            const cam = camRef.current;
            const step = 0.06;
            if (e.key === "ArrowLeft") { cam.cx -= step; forceRepaint(); }
            else if (e.key === "ArrowRight") { cam.cx += step; forceRepaint(); }
            else if (e.key === "ArrowUp") { cam.cy += step; forceRepaint(); }
            else if (e.key === "ArrowDown") { cam.cy -= step; forceRepaint(); }
            else if (e.key === "+" || e.key === "=") zoomBy(1.2);
            else if (e.key === "-") zoomBy(1 / 1.2);
            else return;
            clampCam();
            e.preventDefault();
          }}
        />
        {/* MY MARCHES (item 14): the owner's own columns, readable
            without hunting — destination, the road's progress as a
            bar (the same progress01 the canvas glides by), and the
            minutes out. The clock and the picture carry the same
            numbers, in words here and in paint on the map. Only the
            viewer's own marches list (ownForce); another holder's
            columns stay under satellite honesty — presence on the
            map, no ledger. */}
        {columns.some((c) => c.ownForce) && (
          <div data-testid="beachhead-my-marches" className="absolute bottom-2 left-2 z-10 w-[min(78vw,320px)] rounded-lg border border-white/15 bg-black/65 p-2.5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
              {t("beachhead.myMarches", "My marches")}
            </p>
            {columns
              .filter((c) => c.ownForce)
              .map((col) => {
                const mins = Math.max(1, Math.ceil((col.arriveAt - now) / 60000));
                return (
                  <div key={col.id} className="mt-1.5">
                    <p className="text-xs text-white/90">
                      {t("beachhead.marchLine", "To {dest} — about {n} min out", { dest: col.toBunkerId, n: mins })}
                      {col.ownForce ? ` · ${troopLineFromCounts(col.ownForce.counts)}` : ""}
                    </p>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-white/15">
                      <div className="h-full bg-emerald-400" style={{ width: `${Math.round(col.progress01 * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        )}
        {/* MOVE YOUR MEN — the armed banner + the count picker. The
            banner is the order's receipt-in-advance (Click Law: the
            tap answered, the state shows): it names the men, their
            origin, and the one thing left to do. Both float over the
            map with pointer-events only on their controls, so the
            destination tap always reaches the ground it means. */}
        {placing && (
          <div
            data-testid="beachhead-placing-banner"
            className="pointer-events-none absolute left-1/2 top-[60px] z-30 flex w-[min(94vw,430px)] -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-300/40 bg-amber-950/85 px-3 py-2 shadow-xl backdrop-blur-sm"
          >
            <p className="min-w-0 flex-1 text-[11px] font-semibold leading-snug text-amber-100">
              {placing.mode === "move"
                ? t("beachhead.placingMoveBanner", "🏗 Moving {id} — tap the ground where it stands next.", { id: placing.bunkerId })
                : t("beachhead.placingBuildBanner", "🏗 Building a bunker — tap the ground where it stands.")}
            </p>
            <button
              type="button"
              onClick={() => { setPlacing(null); setPlaceDest(null); }}
              className="pointer-events-auto min-h-[36px] flex-none rounded-md border border-white/25 px-2 text-[11px] font-semibold text-white"
            >
              {t("beachhead.moveCancel", "Cancel")}
            </button>
          </div>
        )}
        {move && moveTotal > 0 && (
          <div
            data-testid="beachhead-move-banner"
            className="pointer-events-none absolute left-1/2 top-[60px] z-30 flex w-[min(94vw,430px)] -translate-x-1/2 items-center gap-2 rounded-lg border border-emerald-300/40 bg-emerald-950/85 px-3 py-2 shadow-xl backdrop-blur-sm"
          >
            <p className="min-w-0 flex-1 text-[11px] font-semibold leading-snug text-emerald-100">
              {t("beachhead.moveBanner", "⚑ Moving {n} — {men} — from {src}. Tap the destination bunker on the map.", {
                n: moveTotal,
                men: TROOP_TYPES.filter((k) => (move.counts[k] || 0) > 0).map((k) => `${move.counts[k]} ${k}`).join(" · "),
                src: (() => { const s = bh.bunkers.find((b) => b.id === move.sourceId); return s ? bunkerLabelOf(s) : move.sourceId; })(),
              })}
            </p>
            <button
              type="button"
              onClick={() => setMoveWin(true)}
              className="pointer-events-auto min-h-[36px] flex-none rounded-md border border-white/25 px-2 text-[11px] font-semibold text-white"
            >
              {t("beachhead.moveAdjust", "Adjust")}
            </button>
            <button
              type="button"
              onClick={() => { setMove(null); setMoveWin(false); }}
              className="pointer-events-auto min-h-[36px] flex-none rounded-md border border-white/25 px-2 text-[11px] font-semibold text-white"
            >
              {t("beachhead.moveCancel", "Cancel")}
            </button>
          </div>
        )}
        {move && moveWin && (() => {
          const src = bh.bunkers.find((b) => b.id === move.sourceId);
          const holds = src?.garrison ? forceCounts(src.garrison) : null;
          if (!src || !holds) return null;
          return (
            <div className="pointer-events-none absolute left-1/2 top-[60px] z-30 w-[min(94vw,340px)] -translate-x-1/2 rounded-lg border border-white/15 bg-[#0a0e14]/90 shadow-xl backdrop-blur-sm">
              <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
                <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-text-1">
                  {t("beachhead.moveFrom", "Move troops — from {src}", { src: bunkerLabelOf(src) })}
                </span>
                <button
                  type="button"
                  aria-label={t("beachhead.winClose", "Close window")}
                  onClick={() => { setMove(null); setMoveWin(false); }}
                  className="pointer-events-auto grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                >
                  ✕
                </button>
              </div>
              <div className="p-2.5">
                {TROOP_TYPES.map((kind) => (
                  <label key={kind} className="mb-1.5 flex items-center justify-between gap-2 text-xs text-text-2">
                    <span className="capitalize">{kind} <span className="text-text-3">· {t("beachhead.moveHolds", "holds {n}", { n: holds[kind] ?? 0 })}</span></span>
                    <input
                      data-testid={`beachhead-move-count-${kind}`}
                      type="number"
                      min={0}
                      max={holds[kind] ?? 0}
                      value={move.counts[kind] || 0}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(holds[kind] ?? 0, Math.trunc(Number(e.target.value) || 0)));
                        setMove((m) => (m ? { ...m, counts: { ...m.counts, [kind]: v } } : m));
                      }}
                      className="pointer-events-auto w-20 rounded-md border border-line bg-surf-3 px-2 py-1.5 text-right text-sm text-text-1"
                    />
                  </label>
                ))}
                <p className="mt-1 text-[11px] leading-snug text-text-3">
                  {moveTotal > 0
                    ? t("beachhead.moveArmedHint", "The banner is armed — tap the destination bunker on the map and they march. Real road, real time: no teleport.")
                    : t("beachhead.movePickHint", "Name the men who march. They come out of this garrison and march as a column — the source stands with what's left.")}
                </p>
                {moveTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setMoveWin(false)}
                    className="pointer-events-auto mt-1.5 min-h-[40px] w-full rounded-md border border-emerald-300/40 bg-emerald-500/20 text-xs font-bold uppercase tracking-wider text-emerald-100"
                  >
                    {t("beachhead.moveToMap", "To the map — tap the destination")}
                  </button>
                )}
              </div>
            </div>
          );
        })()}
        <div className="absolute right-2 top-2 flex gap-1">
          <button type="button" aria-label={t("beachhead.zoomIn", "Zoom in")} className="min-h-[44px] rounded-md border border-white/20 bg-black/60 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-white" onClick={() => zoomBy(1.35)}>{t("beachhead.zoomIn", "Zoom in")}</button>
          <button type="button" aria-label={t("beachhead.zoomOut", "Zoom out")} className="min-h-[44px] rounded-md border border-white/20 bg-black/60 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-white" onClick={() => zoomBy(1 / 1.35)}>{t("beachhead.zoomOut", "Zoom out")}</button>
          <button type="button" aria-label={t("beachhead.resetView", "Reset view")} className="min-h-[44px] min-w-[44px] rounded-md border border-white/20 bg-black/60 text-sm text-white" onClick={() => { camRef.current = { cx: 0.5, cy: 0.5, scale: 0 }; forceRepaint(); }}>⤢</button>
          {variant === "page" && (
            <>
              <button
                type="button"
                aria-pressed={secOpen}
                onClick={() => { setSecOpen((o) => !o); setSecMin(false); }}
                className="min-h-[44px] rounded-md border border-white/20 bg-black/60 px-3 text-[11px] font-semibold uppercase tracking-wide text-white"
              >
                {t("beachhead.sectorsWin", "Sectors")}
              </button>
              {convertingList.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setSecOpen(true); setSecMin(false); }}
                  className="min-h-[44px] animate-pulse rounded-md border border-amber-300/50 bg-amber-500/25 px-3 text-[11px] font-semibold text-amber-100"
                >
                  {t("beachhead.convChip", "⏳ {n} converting", { n: convertingList.length })}
                </button>
              )}
            </>
          )}
        </div>
        {variant === "page" && (
          <button
            type="button"
            data-testid="beachhead-take-ground"
            onClick={() => { sound.click(); setFbOpen(false); setFbPlacing(false); setFbSpot(null); setOnGround(true); }}
            className="btn-primary-std absolute bottom-3 right-3 z-30 flex items-center gap-2 rounded-lg border border-amber-300/40 bg-black/70 text-sm font-semibold text-amber-100 shadow-xl"
          >
            {t("beachhead.takeTheGround", "🥾 Take the ground")}
          </button>
        )}
        {variant === "page" && (
          <button
            type="button"
            data-testid="beachhead-fb-open"
            aria-pressed={fbOpen}
            onClick={() => { sound.click(); setFbOpen((o) => !o); }}
            className="btn-primary-std absolute bottom-[76px] right-3 z-30 flex items-center gap-2 rounded-lg border border-amber-300/40 bg-black/70 text-sm font-semibold text-amber-100 shadow-xl"
          >
            🏕️ {t("forwardBase.title", "Forward bases")}
            {fbSites.length > 0 ? ` · ${fbSites.length}` : ""}
          </button>
        )}
        {variant === "page" && (
          <button
            type="button"
            data-testid="beachhead-defenses-open"
            aria-pressed={defOpen}
            onClick={() => { sound.click(); setDefOpen((o) => !o); setDefMin(false); }}
            className="btn-primary-std absolute bottom-[140px] right-3 z-30 flex items-center gap-2 rounded-lg border border-amber-300/40 bg-black/70 text-sm font-semibold text-amber-100 shadow-xl"
          >
            🛡️ {t("defense.title", "Defenses")}
            {defenseRows.length > 0 ? ` · ${defenseRows.length}` : ""}
          </button>
        )}
        {variant === "page" && (
          <button
            type="button"
            data-testid="beachhead-layers-open"
            aria-pressed={layersOpen}
            onClick={() => { sound.click(); setLayersOpen((o) => !o); setLayersMin(false); }}
            className="btn-primary-std absolute bottom-[204px] right-3 z-30 flex items-center gap-2 rounded-lg border border-sky-300/40 bg-black/70 text-sm font-semibold text-sky-100 shadow-xl"
          >
            🗺️ {t("beachhead.layers", "Layers")}
          </button>
        )}
        {variant === "page" && (
          <>
            {/* THE WINDOW LAW (owner, Oct 20 2026): on the page stage the
                field is the whole screen — everything else is a floating
                window over it: open it, read it, minimize it to a bar,
                close it gone. Nothing stacks; the map never shrinks. */}
            <div className="absolute left-2 top-2 z-20 max-w-[min(94vw,440px)] rounded-lg border border-white/15 bg-[#0a0e14]/85 shadow-xl backdrop-blur-sm">
              <div className="flex items-center gap-2 px-2.5 pb-1 pt-1.5">
                <Icon name="emblem" size={14} />
                <span className="truncate text-[11px] font-semibold text-text-1">
                  {bh.name} — {t("beachhead.wideTitle", "The Wide Picture")}
                </span>
                {beachheads.length > 1 && (
                  <select
                    className="max-w-[130px] rounded-md border border-line bg-surf-3 px-1.5 py-1 text-[11px] text-text-1"
                    value={bh.id}
                    onChange={(e) => { setBhId(e.target.value); setSelectedId(null); camRef.current.scale = 0; }}
                    aria-label={t("beachhead.pick", "Choose beachhead")}
                  >
                    {beachheads.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="px-2 pb-1.5">{summaryPills}</div>
            </div>

            <BeachheadRadar
              bh={bh}
              viewer={viewer}
              selectedId={selectedId}
              camRef={camRef}
              getViewport={radarViewport}
              paintTick={paintTick}
              bake={artRef.current ? fieldBake(bh.id, palette, artRef.current, bh.bunkers) : null}
              onJump={jumpTo}
              label={t("beachhead.radarLabel", "Beachhead radar — the whole front in miniature; tap or drag to jump the camera there")}
            />

            {!selected && (
              <div className="pointer-events-none absolute bottom-3 left-[168px] right-3 z-10 flex justify-center">
                <p className="max-w-md rounded-full border border-white/10 bg-black/55 px-3 py-1.5 text-center text-[11px] text-text-2">
                  {t("beachhead.tapHint", "Tap a bunker on the map to read it and give orders. Drag to pan the front; scroll or pinch to zoom.")}
                </p>
              </div>
            )}

            {secOpen && (
              <div
                className="absolute right-2 top-[64px] z-20 flex max-h-[72%] w-[min(92vw,330px)] flex-col rounded-lg border border-white/15 bg-[#0a0e14]/85 shadow-xl backdrop-blur-sm"
                data-testid="beachhead-sectors-window"
              >
                <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-text-1">
                    {t("beachhead.sectorsWinTitle", "Sectors — who holds what")}
                  </span>
                  <span className="flex flex-none">
                    <button
                      type="button"
                      onClick={() => setSecMin((m) => !m)}
                      aria-label={secMin ? t("beachhead.winRestore", "Restore window") : t("beachhead.winMin", "Minimize window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      {secMin ? "▢" : "—"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSecOpen(false)}
                      aria-label={t("beachhead.winClose", "Close window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      ✕
                    </button>
                  </span>
                </div>
                {!secMin && (
                  <div className="min-h-0 overflow-y-auto p-2">
                    <p className="px-0.5 pb-1.5 text-[10px] leading-snug text-text-3">
                      {t("beachhead.sectorsExplain", "Sectors are stretches of the front — not owners. Each one reads its split: the war in a sector is won bunker by bunker.")}
                    </p>
                    {(summary?.sectors ?? []).map((sec) => {
                      const split = sectorSplit.get(sec.sectorId);
                      const dom = sectorDominant.get(sec.sectorId);
                      return (
                        <div
                          key={sec.sectorId}
                          className={`mb-1 rounded-md border px-2 py-1.5 ${sec.converting > 0 ? "animate-pulse" : ""}`}
                          style={{
                            borderColor: dom ? `${dom.color}88` : "rgba(255,255,255,0.12)",
                            background: dom ? `${dom.color}14` : "rgba(255,255,255,0.03)",
                          }}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-text-2">{sec.label}</span>
                            {dom && <span className="truncate text-[10px]" style={{ color: dom.color }}>{dom.name}</span>}
                          </div>
                          {split && (
                            <div className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-text-3">
                              <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-400" />{split.mine} {t("beachhead.splitMine", "yours")}</span>
                              <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-rose-400" />{split.chorus} {t("beachhead.splitChorus", "Chorus")}</span>
                              <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-300" />{split.other} {t("beachhead.splitOthers", "others")}</span>
                              <span><span className="mr-1 inline-block h-2 w-2 rounded-sm border border-zinc-400" />{split.empty} {t("beachhead.splitEmpty", "empty")}</span>
                              {split.converting > 0 && (
                                <span className="text-amber-200">{split.converting} {t("beachhead.splitConverting", "converting")}</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <div className="mt-1.5">{legendRow}</div>
                    {convertingBlock}
                  </div>
                )}
              </div>
            )}

            {layersOpen && (
              <div
                className="absolute right-2 top-[64px] z-20 flex max-h-[72%] w-[min(92vw,330px)] flex-col rounded-lg border border-white/15 bg-[#0a0e14]/85 shadow-xl backdrop-blur-sm"
                data-testid="beachhead-layers-window"
              >
                <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-text-1">
                    {t("beachhead.layersTitle", "Layers — what the map shows")}
                  </span>
                  <span className="flex flex-none">
                    <button
                      type="button"
                      onClick={() => setLayersMin((m) => !m)}
                      aria-label={layersMin ? t("beachhead.winRestore", "Restore window") : t("beachhead.winMin", "Minimize window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      {layersMin ? "▢" : "—"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayersOpen(false)}
                      aria-label={t("beachhead.winClose", "Close window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      ✕
                    </button>
                  </span>
                </div>
                {!layersMin && (
                  <div className="min-h-0 overflow-y-auto p-2">
                    <p className="px-0.5 pb-1.5 text-[10px] leading-snug text-text-3">
                      {t("beachhead.layersExplain", "All the way out, the front can get crazy — a thousand players is a lot of ink. Click a layer off and the map calms; click it back when you need it. Same menu as the world's, because it's the same instrument.")}
                    </p>
                    {BEACHHEAD_LAYERS.map((meta) => {
                      const on = layers[meta.id];
                      return (
                        <button
                          key={meta.id}
                          type="button"
                          data-testid={`beachhead-layer-${meta.id}`}
                          aria-pressed={on}
                          onClick={() => { sound.click(); toggleLayer(meta.id); }}
                          className={`mb-1 flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-left ${on ? "" : "opacity-55"}`}
                          style={{ borderColor: `${meta.color}66`, background: `${meta.color}10` }}
                        >
                          <span className="mt-0.5 h-2.5 w-2.5 flex-none rounded-sm" style={{ background: meta.color }} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-semibold text-text-1">{meta.label}</span>
                            <span className="block text-[10px] leading-snug text-text-3">{meta.blurb}</span>
                          </span>
                          <span className="flex-none text-[11px] font-bold" style={{ color: meta.color }}>
                            {on ? t("beachhead.layerOn", "ON") : t("beachhead.layerOff", "OFF")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {mapGun && (() => {
              const b = bh.bunkers.find((x) => x.id === mapGun.bunkerId);
              if (!b) return null;
              const cardRef = mapGun.card;
              const kit = cardRef.source === "kit" ? (b.emplaced ?? [])[cardRef.index] : undefined;
              const fielded = cardRef.source === "fielded" ? packState.fielded.find((x) => x.id === cardRef.turretId) : undefined;
              if (cardRef.source === "kit" && !kit) return null;
              if (cardRef.source === "fielded" && !fielded) return null;
              const kind = (kit?.kind ?? fielded?.kind) as TurretKind;
              const name = t(`beachhead.turret.${kind}`, TURRETS[kind]?.name ?? kind);
              const line = kit ? kitStateLine(b, cardRef.source === "kit" ? cardRef.index : 0).line : fieldedStateLine(fielded!).line;
              // TURRET DEATH (Nov 3 2026): a wreck's card carries
              // CLEAR WRECK in place of TAKE OFF / REPLACE.
              const gunWrecked = kit ? kitWrecked(kit) : fieldedWrecked(fielded!);
              const size = bunkerSize(b);
              const mounts = turretMountState(size, b.emplaced ?? []);
              const kitGateOf = (k: TurretKind): { ok: boolean; why?: string } => {
                const spec = TURRETS[k];
                if (spec.minSize && SIZE_RANK[size] < SIZE_RANK[spec.minSize]) {
                  return { ok: false, why: t("defense.gateMount", "The {name} needs a {size} mount — this bunker has none.", { name: spec.name, size: spec.minSize }) };
                }
                const short = (["supplies", "warplate", "plasma"] as const).some(
                  (r) => spec.build[r] > 0 && Math.floor(state.resources[r]) < spec.build[r],
                );
                return short
                  ? { ok: false, why: t("defense.gateStores", "Home stores can't pay the {name}'s build yet.", { name: spec.name }) }
                  : { ok: true };
              };
              const packGateOf = (k: TurretKind): { ok: boolean; why?: string } => {
                const g = deployGate(packState, defenseLevel, { kind: k, spotId: b.id, chair: "bench" });
                if (g.ok) return { ok: true };
                // A swap frees its gun first (the chained act takes the
                // old one off before deploying) — the cap alone never
                // blocks it when the gun coming off is a fielded pack.
                if (cardRef.source === "fielded" && !!g.error && g.error.startsWith("Turret cap reached")) return { ok: true };
                return { ok: false, why: g.error };
              };
              type MapPick = { kind: TurretKind; family: "kit" | "pack"; ok: boolean; why?: string; count?: number };
              const picks: MapPick[] = [];
              if (mapGunReplace) {
                for (const k of TURRET_KINDS) {
                  if (cardRef.source === "kit" && k === kind) continue;
                  const g = kitGateOf(k);
                  const mountOk = cardRef.source === "kit" || mounts.used < mounts.max;
                  picks.push({
                    kind: k, family: "kit",
                    ok: g.ok && mountOk,
                    why: !mountOk ? t("defense.gateMountsFull", "This bunker's mounts are full — a pack rides its own legs, a bolted gun needs a free mount.") : g.why,
                  });
                }
                for (const { kind: pk, count } of packInventory(packState)) {
                  const k = pk as TurretKind;
                  if (cardRef.source === "fielded" && k === kind) continue;
                  const g = packGateOf(k);
                  picks.push({ kind: k, family: "pack", ok: g.ok, why: g.why, count });
                }
              }
              const off: { type: "kit"; index: number; kind: TurretKind } | { type: "fielded"; turretId: string } =
                cardRef.source === "kit"
                  ? { type: "kit", index: cardRef.index, kind }
                  : { type: "fielded", turretId: cardRef.turretId };
              return (
                <div
                  className="absolute bottom-2 left-2 z-30 w-[min(94vw,340px)] rounded-lg border border-white/15 bg-[#0a0e14]/95 shadow-xl backdrop-blur-sm"
                  data-testid="beachhead-gun-card"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 px-2.5 py-2">
                    <img src={gunWrecked ? turretWreckPaintingUrl(kind) : turretPaintingUrl(kind)} alt="" className="h-10 w-10 flex-none rounded object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-text-1">{name}</span>
                      <span className="block text-[11px] text-text-3">{line}</span>
                    </span>
                    <button
                      type="button"
                      data-testid="beachhead-gun-close"
                      onClick={() => setMapGun(null)}
                      aria-label={t("beachhead.winClose", "Close window")}
                      className="grid min-h-[44px] min-w-[44px] flex-none place-items-center text-text-2"
                    >
                      ✕
                    </button>
                  </div>
                  {gunWrecked ? (
                    <div className="p-2">
                      <p className="px-0.5 pb-2 text-[11px] leading-snug text-rose-100">
                        {t("defense.wreckedLine", "Wrecked — it fires nothing and eats no feed. Clearing it frees the spot and returns nothing.")}
                      </p>
                      <button
                        type="button"
                        data-testid="beachhead-gun-clearwreck"
                        onClick={() => {
                          sound.click();
                          if (off.type === "kit") issueClearWreckKit(b.id, off.index, name);
                          else issueClearWreckFielded(off.turretId, name);
                        }}
                        className="min-h-[44px] w-full rounded-lg border border-rose-300/50 bg-rose-950/70 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-rose-100"
                      >
                        🧹 {t("defense.clearWreck", "Clear wreck")}
                      </button>
                    </div>
                  ) : (
                    <>
                      {!mapGunReplace && (
                        <div className="max-h-[34vh] overflow-y-auto px-2.5 pb-1">
                          <TurretInfoRows kind={kind} showFeed optimumLabel={t("defense.infoBest", "At its best")} />
                        </div>
                      )}
                      {!mapGunReplace ? (
                    <div className="flex gap-2 p-2">
                      <button
                        type="button"
                        data-testid="beachhead-gun-takeoff"
                        onClick={() => {
                          sound.click();
                          if (off.type === "kit") issueDismantleKit(b.id, off.kind, off.index, name);
                          else issueDismantleFielded(off.turretId, name);
                          setMapGun(null);
                        }}
                        className="min-h-[44px] flex-1 rounded-lg border border-rose-300/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-rose-100"
                      >
                        {t("defense.takeOff", "Take off — pack back")}
                      </button>
                      <button
                        type="button"
                        data-testid="beachhead-gun-replace"
                        onClick={() => { sound.click(); setMapGunReplace(true); setMapGunNote(null); }}
                        className="min-h-[44px] flex-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-amber-100"
                      >
                        🔁 {t("defense.replace", "Replace")}
                      </button>
                    </div>
                  ) : (
                    <div className="max-h-[46vh] overflow-y-auto p-2">
                      <p className="px-0.5 pb-1.5 text-[11px] leading-snug text-text-3">
                        {t("beachhead.gunReplaceHint", "Pick what stands in its place — a DIFFERENT gun. The old one comes off first (pack back, nothing else refunded); if the take-off is refused, the swap stops and nothing is half-done.")}
                      </p>
                      {picks.map((p) => (
                        <button
                          key={`${p.family}-${p.kind}`}
                          type="button"
                          data-testid={`beachhead-gun-pick-${p.family}-${p.kind}`}
                          onClick={() => {
                            sound.click();
                            if (!p.ok) { setMapGunNote(p.why ?? t("defense.gateRefused", "That swap can't stand here.")); return; }
                            bigReplace(b.id, off, p.family, p.kind, t(`beachhead.turret.${p.kind}`, TURRETS[p.kind].name));
                            setMapGun(null);
                          }}
                          className={`mb-1 flex w-full items-center gap-2 rounded-md border border-line bg-black/30 px-2 py-1.5 text-left ${p.ok ? "" : "opacity-60"}`}
                        >
                          <img src={turretPaintingUrl(p.kind)} alt="" className="h-8 w-8 flex-none rounded object-cover" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-semibold text-text-1">
                              {t(`beachhead.turret.${p.kind}`, TURRETS[p.kind].name)}
                              {p.family === "pack" && typeof p.count === "number" ? ` · ${t("defense.packHaveShort", "pack ×{n}", { n: p.count })}` : ` · ${t("defense.kitWord", "bolted kit")}`}
                            </span>
                            {!p.ok && p.why && <span className="block text-[10px] leading-snug text-rose-200">{p.why}</span>}
                          </span>
                        </button>
                      ))}
                      {mapGunNote && (
                        <p className="mt-1 text-[11px] font-medium text-rose-200" data-testid="beachhead-gun-note">{mapGunNote}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => { sound.click(); setMapGunReplace(false); setMapGunNote(null); }}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-line bg-black/50 text-xs font-semibold uppercase tracking-wider text-text-2"
                      >
                        {t("beachhead.back", "Back")}
                      </button>
                    </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            {selected && (
              <div
                className="absolute bottom-2 right-2 z-20 w-[min(94vw,400px)] rounded-lg border border-white/15 bg-[#0a0e14]/85 shadow-xl backdrop-blur-sm"
                data-testid="beachhead-bunker-panel"
              >
                <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
                  <span className="truncate text-[11px] font-semibold text-text-1">
                    {selected.id.replace(`bk-${bh.id}-`, "Bunker ")} · {t("beachhead.gridRef", "Grid {ref}", { ref: gridRefOf(selected.x, selected.y) })} · {bh.sectors.find((s) => s.id === selected.sectorId)?.label} · {selected.depth}
                  </span>
                  <span className="flex flex-none">
                    <button
                      type="button"
                      onClick={() => setPanelMin((m) => !m)}
                      aria-label={panelMin ? t("beachhead.winRestore", "Restore window") : t("beachhead.winMin", "Minimize window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      {panelMin ? "▢" : "—"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label={t("beachhead.closePanel", "Close bunker panel")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      ✕
                    </button>
                  </span>
                </div>
                {!panelMin && (
                  <div className="max-h-[46dvh] overflow-y-auto p-2.5">
                    {panelStatus}
                    {panelSupply}
                    {panelLines}
                    {panelPresets}
                    {panelPlacing}
                    {panelPlace}
                    {panelOrders}
                  </div>
                )}
              </div>
            )}
            {/* THE DEFENSES LEDGER (owner's walk, Oct 31 2026): the
                glance that answers "what have I got built and
                where" — one row per turret standing on this
                beachhead under my name: the gun, the ground, the
                state. A row tap opens the turret's card. */}
            {defOpen && (
              <div
                className="absolute left-2 top-[124px] z-20 flex max-h-[62%] w-[min(94vw,380px)] flex-col rounded-lg border border-white/15 bg-[#0a0e14]/85 shadow-xl backdrop-blur-sm"
                data-testid="beachhead-defenses-window"
              >
                <div className="flex items-center justify-between border-b border-white/10 pl-2.5">
                  <span className="truncate text-[11px] font-semibold text-text-1">
                    🛡️ {t("defense.title", "Defenses")} — {bh.name}
                  </span>
                  <span className="flex flex-none">
                    <button
                      type="button"
                      onClick={() => setDefMin((m) => !m)}
                      aria-label={defMin ? t("beachhead.winRestore", "Restore window") : t("beachhead.winMin", "Minimize window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      {defMin ? "▢" : "—"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDefOpen(false)}
                      aria-label={t("beachhead.winClose", "Close window")}
                      className="grid min-h-[44px] min-w-[44px] place-items-center text-text-2"
                    >
                      ✕
                    </button>
                  </span>
                </div>
                {!defMin && (
                  <div className="overflow-y-auto p-2.5">
                    {defenseRows.length === 0 ? (
                      <p className="text-xs text-text-2">
                        {t("defense.empty", "No turrets standing on this beachhead yet. Emplace one from a held bunker's bench, or deploy a pack — what you build shows up here and on the map.")}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {defenseRows.map((row) => (
                          <button
                            key={row.key}
                            type="button"
                            data-testid={`defense-row-${row.key}`}
                            onClick={() => { sound.click(); setTurretCard(row.card); }}
                            className="flex w-full items-center gap-2 rounded-lg border border-line bg-surf-2 px-2 py-1.5 text-left hover:bg-surf-3"
                          >
                            <img src={turretPaintingUrl(row.kind)} alt="" className="h-9 w-9 flex-none rounded object-cover" />
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-text-1">{row.name}</span>
                              <span className="block truncate text-[11px] text-text-3">{row.location}</span>
                              <span className={`block text-[11px] font-medium ${row.tone === "building" ? "text-amber-200" : row.tone === "silent" ? "text-rose-200" : "text-emerald-200"}`}>{row.state}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-2 border-t border-white/10 pt-1.5 text-[11px] text-text-3">
                      {t("defense.fieldedLine", "Fielded: {n} of {cap}", { n: packState.fielded.length, cap: Math.min(turretCapForLevel(defenseLevel), TURRET_FIELD_MAX) })}
                    </p>
                    {packInventory(packState).length > 0 ? (
                      <div className="mt-1 space-y-1">
                        {packInventory(packState).map((p) => (
                          <div key={p.kind} className="flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-[11px] text-text-3">
                              {turretPackSpec(p.kind)?.name ?? p.kind} ×{p.count}
                            </span>
                            <button
                              type="button"
                              data-testid={`defense-place-${p.kind}`}
                              onClick={() => setPlacingKind(p.kind as TurretKind)}
                              className="min-h-[36px] flex-none rounded-lg border border-amber-400/40 bg-black/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-200 hover:bg-black/80"
                            >
                              {t("defense.placeBtn", "Place…")}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-text-3">{t("defense.noPacks", "No turret packs in inventory — build them in the Armory.")}</p>
                    )}
                    {placingKind && (
                      <p data-testid="defense-place-hint" className="mt-1.5 text-[11px] font-medium text-amber-200">
                        {selected
                          ? t("defense.placeHintSel", "Placing: look at the map — the turret stands ghosted on the selected bunker. Confirm at its bench, or tap another bunker to move the ghost.")
                          : t("defense.placeHint", "Placing: tap one of your bunkers on the map — the turret will stand ghosted on its ground before you commit.")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {/* THE TURRET CARD (Oct 31 2026): opened by tapping the gun on
          the map, its ledger row, or its bench row — the painting,
          the ground it holds, its state, and the DISMANTLE verb.
          Rendered at the root so both variants carry it; it derives
          from live state, so a turret that goes down takes the card
          with it. Exit Law: the ✕ always closes it. */}
      {cardView && (
        <TurretCardPanel view={cardView} onClose={() => setTurretCard(null)} t={t} />
      )}
      {/* THE BIG BUNKER (Nov 1 2026): the bunker tap's picture —
          rendered at the root like the card, above the map. */}
      {bigView}
      {variant === "card" && (<>
      {/* Sector read strip (layout §4.2): the whole mile's weak spots
          without panning — one cell per sector, tinted by its dominant
          holder, converting cells pulsing. */}
      <div className="mt-2 flex flex-wrap gap-1" data-testid="beachhead-sector-strip">
        {summary.sectors.map((sec) => {
          const dom = sectorDominant.get(sec.sectorId);
          return (
            <div
              key={sec.sectorId}
              className={`min-w-[86px] flex-1 rounded-md border px-2 py-1 ${sec.converting > 0 ? "animate-pulse" : ""}`}
              style={{
                borderColor: dom ? `${dom.color}88` : "rgba(255,255,255,0.12)",
                background: dom ? `${dom.color}14` : "rgba(255,255,255,0.03)",
              }}
              title={dom ? dom.name : undefined}
            >
              <div className="truncate text-[10px] font-bold uppercase tracking-wide text-text-2">{sec.label}</div>
              <div className="text-[10px] text-text-3">
                {t("beachhead.stripCounts", "{held} held · {empty} open{conv}", {
                  held: sec.held,
                  empty: sec.empty,
                  conv: sec.converting > 0 ? ` · ${sec.converting} converting` : "",
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5">{legendRow}</div>

      {convertingBlock}

      {selected ? (
        <div className="mt-3 rounded-lg border border-line bg-surf-3/60 p-3" data-testid="beachhead-bunker-panel">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-text-1">
                {selected.id.replace(`bk-${bh.id}-`, "Bunker ")} · {bh.sectors.find((s) => s.id === selected.sectorId)?.label} · {selected.depth}
              </p>
              {panelStatus}
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label={t("beachhead.closePanel", "Close bunker panel")}
              className="min-h-[44px] min-w-[44px] rounded-md border border-line bg-surf-2 text-text-2"
            >
              ✕
            </button>
          </div>

          {panelSupply}
          {panelLines}
          {panelPlacing}
          {panelPlace}
          {panelOrders}
        </div>
      ) : (
        <p className="mt-3 text-xs text-text-3">{t("beachhead.tapHint", "Tap a bunker on the map to read it and give orders. Drag to pan the front; scroll or pinch to zoom.")}</p>
      )}
      </>)}
      {/* THE GROUND (owner Oct 24 2026): standing in the layout the wide
          picture reads. An overlay — the wide view stays mounted and
          untouched beneath it, so Back lands exactly where you left. */}
      {variant === "page" && onGround && (
        <div className="absolute inset-0 z-50">
          <GroundView
            battlesLive={liveFights(state)}
            ralliesLive={standingRallyCount(state)}
            rallyCalling={rallyBeingCalled(state, Date.now())}
            beltToken={token}
            rallyCheckIn={musterCheckInFor(state, bh.id, Date.now())}
            beachhead={bh}
            viewerColonyId={viewer.colonyId}
            holderRelationOf={(owner) => {
              // DIPLOMACY (Nov 9 2026): the stance book paints foreign
              // holders on the ground + the radar disc (THE COLOR LAW).
              const rel = relationToward(state, WORLD_CONFIG_PUBLIC.worldId, owner.colonyId);
              return rel === "mine" ? undefined : rel;
            }}
            session={groundSessionRef.current.session}
            forwardBases={fbSites}
            heroId={state.escortAssignments?.beachhead ?? null}
            downVenue="beachhead"
            homeSupplies={state.resources.supplies}
            machineRace={state.race ?? null}
            homeGas={state.resources.gas}
            packState={turretPackStateOf(state)}
            defenseLevel={defenseSystemsLevelOf(state)}
            onBaseShip={(siteId, data, label) => {
              if (!token || !onAction) return;
              if (data.launch) {
                onAction(() => forwardBaseLaunchFn({ data: { token, siteId } }), label);
              } else {
                onAction(
                  () =>
                    forwardBaseShipFn({
                      data: {
                        token,
                        siteId,
                        ...(typeof data.shipClass === "string" ? { shipClass: data.shipClass as "fatcat" | "hauler" } : {}),
                        ...(typeof data.loadAmount === "number" ? { loadAmount: data.loadAmount } : {}),
                        ...(typeof data.tripMode === "string" ? { tripMode: data.tripMode as "one" | "recurring" } : {}),
                        ...(typeof data.autoFrontLine === "boolean" ? { autoFrontLine: data.autoFrontLine } : {}),
                      },
                    }),
                  label,
                );
              }
            }}
            onStockBunker={(bunkerId, amount) => {
              if (!token || !onAction) return;
              onAction(
                () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "stock", troops: ZERO_COUNTS, amount } }),
                t("ground.command.stock50", "Stock 50"),
              );
            }}
            onFeedBunker={(bunkerId, amount) => {
              if (!token || !onAction) return;
              onAction(
                () => beachheadOrderFn({ data: { token, beachheadId: bh.id, bunkerId, verb: "feed", troops: ZERO_COUNTS, amount } }),
                t("ground.command.feed50", "Feed 50"),
              );
            }}
            fieldPackSupplies={Math.floor(state.fieldPack?.supplies ?? 0)}
            onFieldPackLoad={(amount) => {
              if (!token || !onAction) return;
              onAction(
                () => fieldPackFn({ data: { token, verb: "load", good: "supplies", amount } }),
                t("ground.pack.recordLoad", "Load the pack (50)"),
              );
            }}
            onFieldPackUnload={(amount) => {
              if (!token || !onAction) return;
              onAction(
                () => fieldPackFn({ data: { token, verb: "unload", good: "supplies", amount } }),
                t("ground.pack.recordUnload", "Put back (50)"),
              );
            }}
            onDeployPack={(kind, bunkerId) => {
              if (!token || !onAction) return;
              onAction(
                () => turretPackDeployFn({ data: { token, kind, beachheadId: bh.id, bunkerId, chair: "ground" } }),
                t("ground.build.deploy", "Deploy the pack here"),
              );
            }}
            freePlacement={
              // FREE PLACEMENT ON FOREIGN GROUND (owner ruling,
              // Nov 14 2026): a player who holds NO bunker on this
              // beachhead still builds — the panel offers plant-
              // where-you-stand instead of the old refusal. A player
              // who holds bunkers keeps the spot row he knows (the
              // panel is either/or by design).
              !bh.bunkers.some(
                (b) =>
                  b.controller?.colonyId === viewer.colonyId ||
                  b.garrison?.owner?.colonyId === viewer.colonyId ||
                  b.conversion?.by?.colonyId === viewer.colonyId,
              )
            }
            onDeployPackAt={(kind, x, z) => {
              if (!token || !onAction) return;
              onAction(
                () => turretPackDeployAtFn({ data: { token, kind, beachheadId: bh.id, x, z, chair: "ground" } }),
                t("ground.build.deployFree", "Plant the pack on this ground"),
              );
            }}
            onTurretDown={(ref) => {
              // TURRET DEATH (Nov 3 2026): the ground fight's verdict
              // is stamped durable the moment it lands — a kit gun
              // through the beachhead verb, a fielded pack gun
              // through the pack stamp. Without this report the death
              // would heal the moment the ground is left: the wreck
              // standing in the save is the whole point of the law.
              if (!token || !onAction) return;
              if ("fieldedId" in ref) {
                onAction(
                  () => turretPackWreckFn({ data: { token, turretId: ref.fieldedId } }),
                  t("defense.wrecked", "Wrecked"),
                );
              } else {
                onAction(
                  () =>
                    beachheadOrderFn({
                      data: { token, beachheadId: bh.id, bunkerId: ref.bunkerId, verb: "turretDown", troops: ZERO_COUNTS, emplacedIndex: ref.kitIndex },
                    }),
                  t("defense.wrecked", "Wrecked"),
                );
              }
            }}
            onDismantlePack={(turretId) => {
              // TURRET HANDLING (Nov 4 2026): standing at the gun on
              // the ground opens the same card the satellite opens;
              // its dismantle rides the same verb either way.
              if (!token || !onAction) return;
              onAction(
                () => turretPackDismantleFn({ data: { token, turretId } }),
                t("defense.dismantle", "Dismantle"),
              );
            }}
            onStockSupplyTurret={(turretId, amount) => {
              if (!token || !onAction) return;
              onAction(
                () => turretPackStockFn({ data: { token, turretId, amount } }),
                t("supplyfeed.stock", "Haul in {n}", { n: amount }),
              );
            }}
            onSupplyFeedDry={(turretId) => {
              if (!token) return;
              supplyTurretDryFn({ data: { token, turretId } }).catch(() => {});
            }}
            onForwardBaseDoor={(siteId) => {
              setFbSiteId(siteId);
              setFbOpen(true);
            }}
            onPilotXp={(heroId, awards, downs) => {
              // THE BEACHHEAD HEARTBEAT (Nov 9 2026): the home ground
              // wired this channel on Nov 6 for pilot XP; the beachhead
              // host never did, so flight deeds AND — once the Hunter
              // Book accrual rode this same beat — every judged fall on
              // the beachhead died inside the view. Same fire-and-forget
              // discipline as the home ground: no busy gate, no toast,
              // the server gate pays only what was truly judged.
              if (!token) return;
              awardPilotXpFn({ data: { token, heroId, awards, ...(downs && downs.length ? { downs } : {}) } }).catch(() => {});
            }}
            onPresenceStand={(stand) => {
              // PRESENCE (Nov 9 2026): the stand's heartbeat home —
              // fire and forget, like the machines sync: a dropped
              // beat is retried by the view's next sync.
              if (!token) return;
              presenceStandFn({ data: { token, stand } }).catch(() => {});
            }}
            waypoints={state.waypoints?.[bh.id] ?? null}
            onWaypoints={(book) => {
              // WAYPOINTS (Nov 9 2026): the book's way home —
              // fire and forget, like the stand beside it.
              if (!token) return;
              waypointsSyncFn({ data: { token, groundId: bh.id, book } }).catch(() => {});
            }}
            enableVehicles
            vehicleFits={state}
            modifierParts={state.modifiers?.parts}
            vehicleMachines={state.vehicleMachines ?? null}
            onVehicleMachines={(machines) => {
              // THE MACHINE HEARTBEAT, same discipline as home and
              // the arrival ground: fire and forget; the view's
              // next beat retries a dropped one. (FREE-TRAVEL LAW,
              // Nov 20 2026: his machines stand on this ground too,
              // where they were left — the record is per-ground.)
              if (!token) return;
              vehicleMachinesSyncFn({ data: { token, machines } }).catch(() => {});
            }}
            pilotLevel={pilotLevelOf(state, state.escortAssignments?.beachhead ?? "")}
            hasShip={(state.worldMap?.shipyard?.ships.length ?? 0) > 0}
            shipArt={(() => {
              const s = state.worldMap?.shipyard?.ships[0];
              const race = state.race;
              if (!s || !race) return null;
              return landedShipArt(s.class, race) ?? shipArtUrl(race, s.class);
            })()}
            shipLabel={(() => {
              const s = state.worldMap?.shipyard?.ships[0];
              const race = state.race;
              return s && race ? shipName(race, s.class) : undefined;
            })()}
            shipClass={state.worldMap?.shipyard?.ships[0]?.class}
            buggyAboardShip={state.recovery?.buggyAboardShip != null}
            onRecoveryVerb={async (verb) => {
              if (!token) return null;
              try {
                const r = await recoveryVerbFn({ data: { token, verb } });
                return { ok: !!r?.ok, error: r?.error };
              } catch {
                return null;
              }
            }}
            onVehicleDeployPack={(kind, x, z) => {
              if (!token || !onAction) return;
              onAction(
                () => turretPackDeployAtFn({ data: { token, kind, beachheadId: bh.id, x, z, chair: "ground" } }),
                t("ground.build.deployFree", "Plant the pack on this ground"),
              );
            }}
            resumePose={
              state.presence?.stand && state.presence.stand.groundId === bh.id
                ? { x: state.presence.stand.x, z: state.presence.stand.z, yaw: state.presence.stand.yaw, pitch: 0 }
                : null
            }
            boardIntent={boardIntent}
            onBoardIntentSettled={() => setBoardIntent(null)}
            povIntent={povIntent}
            onExit={(report) => {
              setOnGround(false);
              setBoardIntent(null);
              setPovIntent(null);
              // THE RADAR DISC'S ASK, honored (owner, Nov 2 2026;
              // re-ruled Nov 6 2026): the ground writes the ask only
              // when a glass tap's arm met a completed step through
              // the door — the camera then lands on his stand. A step
              // never asked for carries no ask, so the map stays
              // exactly where he left it.
              const sessionNow = groundSessionRef.current?.session;
              const focus = sessionNow?.mapFocus;
              if (sessionNow && focus) {
                sessionNow.mapFocus = null;
                camRef.current.cx = Math.min(1, Math.max(0, focus.x));
                camRef.current.cy = Math.min(1, Math.max(0, focus.y));
              }
              if (report?.kind === "down") {
                setGroundReport(report);
                // RECOVERY (Nov 9 2026): the fall is reported as it
                // lands — extraction dispatches + the spill mints
                // server-side (game/recovery.ts), idempotent while
                // one extraction stands. Fire and forget.
                if (token && report.fall) {
                  recoveryVerbFn({ data: { token, verb: "fell", groundId: bh.id, x: report.fall.x, z: report.fall.z } }).catch(() => {});
                }
              }
            }}
          />
        </div>
      )}
      {/* THE DOWN-REPORT — the Helm receives the commander the ground
          ejected. It stays until he answers it: drop back in, or
          close it. Both doors ≥44px (EXIT LAW). */}
      {variant === "page" && !onGround && groundReport?.kind === "down" && (
        <div
          data-testid="beachhead-down-report"
          className="absolute left-1/2 top-3 z-40 w-[min(92vw,380px)] -translate-x-1/2 rounded-xl border border-red-300/50 bg-[#170b0b]/92 p-4 shadow-2xl backdrop-blur-sm"
        >
          <div className="text-base font-bold text-red-100">
            {t("ground.report.downTitle", "Your hero is down")}
          </div>
          <p className="mt-1 text-sm leading-snug text-white/85">
            {t(
              "ground.report.downLine",
              "He fell on the ground where he stood. Extraction is rolling — his own heroes go for him, and his machine comes home with him. His cargo lies where he fell, in the open. You are at the Helm; the fight he was in is over. For now: drop back in.",
            )}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              data-testid="beachhead-drop-back-in"
              onClick={() => {
                sound.click();
                setGroundReport(null);
                setOnGround(true);
              }}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-amber-300/40 bg-black/70 px-3 text-sm font-bold text-amber-100"
            >
              {t("ground.report.dropIn", "Drop back in")}
            </button>
            <button
              type="button"
              data-testid="beachhead-down-dismiss"
              aria-label={t("sheet.close", "Close")}
              onClick={() => {
                sound.click();
                setGroundReport(null);
              }}
              className="flex min-h-[48px] w-[48px] items-center justify-center rounded-lg border border-white/25 bg-black/65 text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      {/* FORWARD BASES — the field-logistics window (Hans, Oct 26
          2026). z above the ground overlay too: walking through a
          base's door on the ground opens THIS window — the panel is
          the inside of the base in v1 (no interior scene yet). */}
      {variant === "page" && fbOpen && (
        <ForwardBasePanel
          state={state}
          now={now}
          token={token}
          onAction={onAction}
          beachheadId={bh.id}
          clockFactor={fbClock}
          sites={fbSites}
          selectedId={fbSiteId}
          onSelect={setFbSiteId}
          placing={fbPlacing}
          onPlacing={setFbPlacing}
          spot={fbSpot}
          onSpot={setFbSpot}
          onGoGround={() => {
            setFbOpen(false);
            setOnGround(true);
          }}
          onClose={() => {
            setFbOpen(false);
            setFbPlacing(false);
            setFbSpot(null);
          }}
        />
      )}
    </div>
  );
}

// ---- Beachhead radar -----------------------------------------------------
// The whole front in your palm (owner, Oct 20 2026 — the beachhead gets
// the circuit map's radar manners): every bunker a dot in its holder's
// color, sector seams drawn, your selected bunker ringed, and the main
// camera's viewport framed in white. Tap or drag on it and the main
// camera jumps there — the radar is a control, not a picture.
function BeachheadRadar({
  bh,
  viewer,
  selectedId,
  camRef,
  getViewport,
  paintTick,
  bake,
  onJump,
  label,
}: {
  bh: Beachhead;
  viewer: ControllerRef;
  selectedId: string | null;
  camRef: { current: { cx: number; cy: number; scale: number } };
  getViewport: () => { halfW: number; halfH: number } | null;
  /** Repaint trigger — the parent's paint counter, bumped on every
   *  camera move, so the viewport frame tracks the main view. */
  paintTick: number;
  /** The main view's baked satellite ground (same bake, shared) —
   *  the miniature stops being a navy diagram and becomes the same
   *  recon photograph, shrunk. Null until the plates land. */
  bake: HTMLCanvasElement | null;
  onJump: (wx: number, wy: number) => void;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const dragging = useRef(false);
  const W = 148;
  const H = 92;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2.625, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Ground: the SAME satellite bake as the main view (the front's
    // [0,1]² heart of the field bake), so the miniature is the real
    // place in small — flat bands only until the plates land.
    if (bake) {
      const px0 = ((0 - FIELD_BAKE.min) / FIELD_BAKE.span) * bake.width;
      const pw = bake.width / FIELD_BAKE.span;
      const py0 = ((FIELD_BAKE.min + FIELD_BAKE.span - 1) / FIELD_BAKE.span) * bake.width;
      ctx.drawImage(bake, px0, py0, pw, pw, 0, 0, W, H);
    } else {
      ctx.fillStyle = "#14121c";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#4a3a26";
      ctx.fillRect(0, H - 9, W, 3);
      ctx.fillStyle = "#1d3a4a";
      ctx.fillRect(0, H - 6, W, 6);
    }
    // Sector seams: sectors tile the front in index order.
    const n = Math.max(1, bh.sectors.length);
    ctx.strokeStyle = "rgba(255,255,255,0.13)";
    ctx.lineWidth = 1;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo((i / n) * W, 0);
      ctx.lineTo((i / n) * W, H);
      ctx.stroke();
    }
    // Bunkers: a dot in the holder's color; empty reads faint.
    for (const b of bh.bunkers) {
      ctx.globalAlpha = bunkerViewState(b) === "empty" ? 0.5 : 1;
      ctx.fillStyle = ownerColor(b, viewer);
      ctx.fillRect(b.x * W - 1.5, H - b.y * H - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    // Selected bunker: white ring.
    const sel = bh.bunkers.find((b) => b.id === selectedId);
    if (sel) {
      ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(sel.x * W - 3.5, H - sel.y * H - 3.5, 7, 7);
    }
    // The command center: the one door home — a DOORWAY on the
    // miniature too (THE PICTOGRAM LAW, owner, Nov 8 2026: the
    // same picture on every radar — an amber frame with the leaf's
    // seam, the canvas twin of the ground disc's door glyph; the
    // amber diamond it replaces was a symbol, not a door), so the
    // way back is in the commander's palm before it is under his
    // boots.
    {
      const mx = COMMAND_DOOR_NORM.x * W;
      const my = H - COMMAND_DOOR_NORM.y * H;
      ctx.fillStyle = "rgba(20,12,2,0.85)";
      ctx.fillRect(mx - 3, my - 4.5, 6, 9);
      ctx.strokeStyle = "#ffb454";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(mx - 3, my - 4.5, 6, 9);
      ctx.strokeStyle = "rgba(255,180,84,0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.5);
      ctx.lineTo(mx, my + 4.5);
      ctx.stroke();
    }
    // The main camera's viewport, framed.
    const vp = getViewport();
    const cam = camRef.current;
    if (vp) {
      const x0 = (cam.cx - vp.halfW) * W;
      const x1 = (cam.cx + vp.halfW) * W;
      const yTop = H - (cam.cy + vp.halfH) * H;
      const yBot = H - (cam.cy - vp.halfH) * H;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.strokeRect(x0, yTop, x1 - x0, yBot - yTop);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bh, viewer, selectedId, paintTick, bake]);

  const jumpFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const wx = (e.clientX - rect.left) / rect.width;
    const wy = 1 - (e.clientY - rect.top) / rect.height;
    onJump(Math.min(1, Math.max(0, wx)), Math.min(1, Math.max(0, wy)));
  };

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      role="img"
      aria-label={label}
      className="absolute bottom-2 left-2 z-20 block touch-none rounded-md border border-white/20 shadow-xl"
      style={{ width: W, height: H, background: "#0a0e14" }}
      onPointerDown={(e) => {
        dragging.current = true;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        jumpFromEvent(e);
      }}
      onPointerMove={(e) => { if (dragging.current) jumpFromEvent(e); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}
    />
  );
}
