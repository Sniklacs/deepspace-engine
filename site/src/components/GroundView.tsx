// ============================================================================
// GROUND VIEW — first person AND third person, on the beachhead's real
// ground (design/fps-endgame.md; owner orders Oct 24 2026: "get me into
// a first person skin, I want to start moving — let's get a joystick
// made", amended same hour: "let's get them built up for my first person
// AND third person", and "we're on Draconian for a test, so keep it as
// that textured").
//
// THE VIEW: a software raycaster on a 2D canvas — the game's own tech,
// no new engine. One deterministic frame per rAF into a pixel buffer
// (ashen sky + a ridge ring, a floor cast from the terrain tile
// baked out of terrainRGB — the globe's own Ashen Wastes palette — and
// every bunker/turret/rock of the scene as a textured solid), blitted
// once. The buffer is DPR-true — the panel's own resolution, per the
// owner's FULL RENDERING ruling (Nov 8 2026): nothing here adapts
// resolution to hold a frame budget any more.
//
// THE GROUND ITSELF is the player's own beachhead (game/ground/
// ground-model.ts builds the scene from war/beachheads.ts data: real
// bunkers at real positions and sizes, emplaced kit standing on the
// shore-side front). THE SKIN SEAM for what comes next (Chorus bodies
// on this ground, a weapon in the hero's hands, the first fight):
// figures resolve to ONE canvas through figureSkinCanvas() and are
// depth-tested against the wall pass — bodies slot in there, never
// into the raycaster.
//
// CAMERAS: FIRST = the hero's eyes. THIRD = behind/above, the hero
// standing visible on the ground in a figure drawn from the game's
// hero art language (Ashen Host plate, ember trim, horned helm, the
// emerald race-light — the founding legend's colors; the card WebPs
// are rectangular portraits with scenery and cannot stand on a field
// as bodies, so the skin is drawn FOR the ground, and this seam takes
// true body art when it exists). One body, one joystick, one
// look-drag serve both cameras; the switch is a ≥44px in-scene
// control (key C flips it too).
//
// CONTROLS: THE VISIBLE STICK (owner's ruling, Nov 2 2026 — the
// floating-origin stick is retired): a rendered joystick stands on
// the glass at all times at the home the player placed it (default
// low-left), in his size/opacity/color (the device record; geometry
// in game/ground/ground-stick.ts). Movement comes ONLY from a press
// that lands on the stick — every other drag is the look, free on
// either half of the screen ("aim is kind of more free"). Holding
// the stick still picks it up: drag it home, release, it stays.
// AUTO FIRE (a Controls toggle) latches the trigger on a tap;
// AUTO RUN (a Controls toggle) lets a latched burst carry the run
// hands-free. Desktop untouched: WASD/arrows + mouse-drag look.
// BURST (owner's swipe amendment, Oct 27 2026):
// flick the movement thumb UP to burst, DOWN to ease off — the
// latch holds the order, no pushing-and-holding; desktop: tap Shift
// to toggle it. The flick is read only off the joystick pointer
// (game/ground/burst-gesture.ts) — the look drag, the mouse and the
// FIRE pad can never speak it, so aiming and firing never spend the
// pool. THE FAILSAFE (owner, same day 04:18): the stick held at its
// RIM is a second, momentary trigger beside the latch — it asserts
// while the thumb holds it there; the two OR and neither vetoes.
// FEEDBACK (owner, 04:20): the burst speaks in sound and in the
// stamina sliver's state — engage, low-tank, ease-off, dry — gated
// by the Settings "Burst alerts" toggle (game/ground/burst-feedback.ts).
//
// THE CoD-EASE PASS (Nov 2 2026 — owner: first person with "ease of
// control that you would get in Call of Duty"; audit + spec in the
// ground-controls checkpoints): the stick is TRUE ANALOG (speed
// proportional to travel — a creep gear exists now); the look runs
// through game/ground/ground-look.ts — the proven 0.0043 rad/px base
// rate, an acceleration curve so a hard swipe turns 180° in one
// screen width, a 30ms smoothing spring, pitch to ±80° (look UP at
// shells in flight); the FIRE PAD'S OWN THUMB STEERS at the fine-aim
// rate while it fires (the claw is now a choice, not a tax); AIM
// FRICTION brakes the look near a target's box (no magnetism — the
// line stays the player's); panels OWN their pointers (a window drag
// can never walk/turn/fire the hero — input ownership); posture
// stands in a vertical stack up the left edge, clear of the stick's
// home, and the camera switch is an icon button that covers nothing;
// the mouse is a CLICKER (owner, Nov 25 2026 — Slice 6's pointer
// lock is cut out whole): a click never captures the mouse; drag
// looks, a held mouse drag fires, leaving stays with the door.
// Feel is tuned per device in Settings → Controls (device
// record: look/fine-aim sensitivity, invert-Y, steering, friction).
// THE EXIT DOOR (NO DEATH-DODGE — owner, Nov 6 2026): there is NO
// exit button on the ground. Not Back, not Escape, not the radar
// glass, not the stage chrome's ◀ Return — no tap anywhere
// completes a leave from where the hero stands. The only way off
// is the command center's one door (ground-model's DOOR_Z),
// WALKED TO: the fight judges him the whole way there, he owns
// the walk and he owns what happens on it — "they own the death
// as well." What the old controls do now is ANSWER: Escape, the
// disc's tap, the victory panel's leave door and the stage Return
// all raise the way-home guidance (the gate line, the edge arrow,
// the beacon over the door, the ▯ on the radar). Standing at the
// door offers the step through — the door's own affordance — and
// only that completes a leave; the books close at the step, not a
// frame before. THE FALL's eject is not an exit and is never
// gated: a hero who dies on the walk dies counted, where he fell.
//
// THE FIRST FIGHT (build order step 2, owner Oct 24 2026: "we'll add
// a weapon and we'll go to town fighting"): the ⚔ First fight door
// (≥48px) calls a Chorus patrol onto this ground — five bodies,
// SKINNED as the machine constructs they are (the painted Chorus
// bodies, game/ground/chorus-skins.ts — chorusSkinCanvas below stays
// as the not-yet-loaded fallback), advancing on the hero under
// the deterministic judge's own math (game/ground/ground-fight.ts —
// the BattleScene rifle line, the governor's caps, 45 m weapons
// range, line of sight as a weapon law). The hero packs a starter
// weapon (the armory's Assault pattern, T1 — see ground-fight.ts for
// the pencil calibration): first person it sits in his hands at the
// bottom of the view with a crosshair; third person it rides on the
// figure. FIRE: hold the fire pad (touch, ≥64px), hold Space, or hold
// the mouse while dragging to aim — the trigger never fights the
// joystick (left thumb) or the look (right drag); on touch, firing
// lives ONLY on the pad, so a look-drag can never loose a round.
// (The pad's skin is the forged-iron ember trigger at the JSX below.)
// Sound runs through the deepened spatial mix with the hero as the
// listener (battleSfx.setListenerPose — groundListenerPose). THE
// FALL is playable: at zero health the screen answers, the hero goes
// down where he stands, and the view EJECTS to the wide view with a
// down-report (onExit({kind:"down"}) — BeachheadView banners it, with
// the drop-back-in door). Victory stands the hero on the ground with
// its own report panel and a fight-again door.
//
// THE ART PASS (Oct 25 2026 — owner: "the ground is blotchy and dirty
// and nasty… I want real looking mechanical graphics"; hardening the
// same morning: NO LINE-ART COMBAT, and the Animation Law — motion
// flows or it doesn't ship). The look now comes from game/ground/
// ground-art.ts: the floor is three painterly materials (cracked
// ash-earth, basalt, glassy ember-vein scorch) blended per-meter by
// a floor map with the scene's dressing baked in; walls are armored
// plating, the shore face of a bunker is a LIT DOOR, turret boxes
// wear per-kind machinery, half-built kit stands in scaffold. Combat
// light is BODIES — bolt/flash/spark sprites, dust and smoke with
// texture — and the field breathes: ember veins pulse on a wind
// phase, smoke rolls off wrecks, motes drift past the lens, every
// bloom eased. Figure skins pass through texturizeFigure so the
// vector silhouettes read as rendered bodies.
// ============================================================================
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { wrapCoord } from "../game/world-grid";
import { HelpGuideButton } from "./tutorial/HelpGuide";

/** THE WRAP (Nov 10 2026): resolve a scene point into the world's box
 *  by wrapping — the render's own steps (placement seeds, nudges) obey
 *  the same round world the judges do. */
function wrapScenePoint(p: { x: number; z: number }): { x: number; z: number } {
  return {
    x: wrapCoord(p.x, DEFAULT_ROAM_BOUNDS.minX, DEFAULT_ROAM_BOUNDS.maxX),
    z: wrapCoord(p.z, DEFAULT_ROAM_BOUNDS.minZ, DEFAULT_ROAM_BOUNDS.maxZ),
  };
}
import {
  DEFAULT_ROAM_BOUNDS,
  FIELD_D,
  FIELD_W,
  FIGURE_HEIGHT,
  STAMINA_ENGAGE_FLOOR,
  TEX,
  TEX_TURRET_BY_KIND,
  TEX_TURRET_WRECK_BY_KIND,
  BURST_MIN_MAG,
  atDoor,
  doorTapVerdict,
  bakeRidgeLine,
  buildGroundScene,
  compassDeg,
  doorTexFor,
  turretTexFor,
  firstPersonCamera,
  forwardVec,
  hash01,
  holderOf,
  normToMeters,
  overlandCamera,
  thirdPersonCamera,
  type BoundaryContact,
  type BodyState,
  type CameraMode,
  type GroundBox,
  type GroundScene,
  type Pose,
} from "../game/ground/ground-model";
import { sectionAtPoint } from "../game/ground/planet-frame";
import {
  coloniesToStream,
  groundColonyAtSection,
  isStitchBoxId,
  stitchedBoxesFor,
  type GroundColonyRead,
} from "../game/ground/planet-stitch";
import type { SectionRef } from "../game/world-grid";
import { BurstFlickTracker } from "../game/ground/burst-gesture";
import { FLAG_STRIPES, flagStripeOffset, flagStripeSrc } from "../game/ground/flag-wave";
import { trimPalette } from "../game/cosmetic-art";
import { renderScale } from "../game/graphics-quality";
import { awardMechSeatXpFn, beltLivesSyncFn, beltUnloadFn, jamTargetFn, jumpShipFn, machineRefuelFn, paintTargetFn, shipPaintFn, rallyMusterArriveFn, salvageReadFn, shipPositionPostFn, shipScanFn, sweepFn, workFieldFn, workWreckFn, wormholePassFn, wormholePocketSyncFn, wormholeReadFn } from "../game/api";
import { GROUND_SALVAGE_MAX_ALT_M, GROUND_SALVAGE_RANGE_M, type FieldGearRecord, type WreckRecord } from "../game/salvage";
import { shipToolOf } from "../game/ship-tool-seam";
import type { BeltLedgerRead } from "../game/belt-ledger";
import { isVictorRockGroundId } from "../game/rock-ground";
import { KNOWN_SERVERS } from "../game/servers";
import type { ShipClass } from "../game/worldmap";
import {
  beltsOfWorld,
  emptyHold,
  holdCapacity,
  landableRock,
  rockRemaining,
  stepMining,
  troopLift,
  workableRock,
  victorRockGround,
  type MiningHold,
  type RockLife,
  type SpaceBelt,
  type SpaceRock,
} from "../game/space-belts";
import {
  bearingOf,
  beltScanContacts,
  berthedShipContacts,
  chorusScanContacts,
  contactDistance,
  foreignShipContacts,
  orbitBeltContacts,
  contactsInRange,
  distanceLine,
  scanRangeFor,
  wormholeContact,
  wreckScanContacts,
  type SectorContact,
} from "../game/ground/sector-scan";
import { isPocketBelt, pocketField, WORMHOLE_REACH_M, type PocketShipRecord } from "../game/wormhole";
import { beltAtPoint, beltHeart, nearestBeltRimM, toPlanetPoint } from "../game/space-stitch";
import {
  jumpChargeLeftS,
  spendJumpDrive,
  stepJumpDrive,
  jumpDriveIdle,
  type JumpDriveState,
  type JumpTarget,
} from "../game/jump-drive";
import { shipMassOf } from "../game/ship-mass";
import type { WormholeRead } from "../game/wormhole-ledger";
import { useRegisterControlSurface } from "../game/windows/float-yield";
import { useTutFocus } from "../game/tutorial/ui-store";
import {
  AIM_FRICTION_IN,
  AIM_FRICTION_MARGIN_PX,
  AIM_FRICTION_NEAR,
  LOOK_PITCH_RATE,
  LOOK_YAW_RATE,
  clampPitch,
  createLookState,
  pushLookDelta,
  stepLook,
} from "../game/ground/ground-look";
import {
  BURST_FEEDBACK_IDLE,
  audibleCues,
  burstLowActive,
  stepBurstFeedback,
  type BurstFeedbackState,
} from "../game/ground/burst-feedback";
import { deviceSnapshot, setDeviceBoomZoom, setDeviceNavMode, setDeviceRailHome, setDeviceStickHome, subscribeDevice } from "../game/i18n/device";
import { createGpuGround, type GpuAssets, type GpuGround } from "../game/ground/gpu-ground";
import { GPU_FPS_FLOOR, GPU_SLOW_SUSTAIN_MS, GPU_START_GRACE_MS, gpuAutoCapNext } from "../game/ground/gpu-cap";
import { createHeroPack, debitPack, loadPack, type HeroPack } from "../game/ground/hero-pack";
import { seedBuggyFromPack, type FieldPack } from "../game/ground/field-pack";
import { hostEffectOfParts, type ModifierPart } from "../game/modifiers";
import {
  boomZoomAfterPinch,
  boomZoomAfterWheel,
  createSnapbackState,
  stepSnapback,
} from "../game/ground/camera-boom";
import { createFollowState, stepCameraFollow } from "../game/ground/camera-follow";
import {
  clampGroundPanelGeom,
  groundPanelGeom,
  setGroundPanelGeom,
  subscribeGroundPanels,
  type GroundPanelGeom,
} from "../game/ground/ground-panel-store";
import { registerDoorGuide, setGroundMode } from "../game/ground-mode";
import {
  requestSettingsOpen,
  settingsDoorHostServerSnapshot,
  settingsDoorHostSnapshot,
  subscribeSettingsDoor,
} from "../game/settings-door";
import { requestGameFullscreen } from "../game/fullscreen";
import { turretFeedPerShot } from "../game/supply-runs";
import {
  STICK_COLORS,
  STICK_PICKUP_MS,
  STICK_PICKUP_SLOP_PX,
  STICK_TRAVEL_PX,
  clampStickCenter,
  stickCenterPx,
  stickDiameterPx,
  stickHit,
  stickHomeFromCenter,
  stickKnobPx,
  stickTravelPx,
  type StickSettings,
} from "../game/ground/ground-stick";
import {
  CANONICAL_HAIL,
  SQUAD_NAME_MAX,
  TACTIC_IDS,
  TACTIC_READ,
  createParty,
  giveOrder,
  hail as partyHail,
  heroEnteredCommand,
  memberOffset,
  orderCoverMe,
  renameSquad,
  setSquadPatrolRoute,
  setSquadTactic,
  squadDisplayName,
  stepParty,
  squadAlive,
  squadWiped,
  squadHealth01,
  type GroundOrderName,
  type PartyState,
  type Tactic,
} from "../game/ground/ground-party";
import {
  MAX_GROUND_DOORS,
  doorWalkSteer,
  nearestCrossableDoor,
  placeDoor,
  strikeDoor,
  type GroundDoor,
} from "../game/ground/ground-doors";
import { resolveSpokes } from "../game/spokes";
import { buildTargetWheelRings } from "../game/spoke-target";
import { buildLogisticsWheelRings } from "../game/spoke-logistics";
import {
  gunnerPriority,
  orderGunLock,
  rundownOf,
  type GunnerRow,
  type RundownContact,
  type RundownRow,
} from "../game/ship-fire-control";
import type { PaintRecord } from "../game/target-paint";
import { ShipLogisticsRundown } from "./ShipLogisticsRundown";
import { ShipGunnerPanel } from "./ShipGunnerPanel";
import { SWEEP_COOLDOWN_MS, SWEEP_FIRM } from "../game/ew";
import {
  closeSpokeWheel,
  openSpokeWheel,
  spokeServerSnapshot,
  spokeSnapshot,
  subscribeSpokes,
} from "../game/spoke-store";
import { SpokeWheel } from "./SpokeWheel";
import {
  GroundSquadMarkers,
  squadKindGlyph,
  type SquadMarkerInfo,
  type SquadMarkerSpot,
} from "./GroundSquadMarkers";
import {
  createHeroPresence,
  HERO_CONTACT_KINDS,
  type HeroPresenceObservation,
  type HeroPresenceTracker,
} from "../game/ground/ground-hero-presence";
import {
  ASH_TILE_M,
  BASALT_TILE_M,
  DETAIL_TILE_M,
  SCORCH_TILE_M,
  bakeBoltSprite,
  bakeDetailTile,
  bakeDoorTexture,
  bakePlatingTexture,
  bakeSpiderCommandDoorTexture,
  bakeSpiderCommandTexture,
  bakeSpiderTowerTexture,
  bakeTurretTexture,
  bakeFlashSprite,
  bakeFloorMap,
  bakeGlowSprite,
  bakeGroundTextures,
  bakeMaterialTiles,
  bakePuffSprite,
  bakeScorchDecal,
  bakeSkyBand,
  bakeSpaceBand,
  bakeTreeSprites,
  bakeSparkSprite,
  easeOutCubic,
  isTowerRace,
  latticeHash,
  texturizeFigure,
  type SpritePixels,
} from "../game/ground/ground-art";
import {
  FIGURE_METRICS,
  HERO_SHOT_INTERVAL_S,
  aliveCount,
  createFight,
  fightTurretsFromScene,
  groundEventXY,
  groundFieldEmitters,
  groundListenerPose,
  heroShoot,
  losBoxesForShooter,
  losClear,
  memberTargetHeight,
  sightClear,
  stepFight,
  terrainLosClear,
  tracerVoiceFor,
  type FightState,
  type FightVehicle,
} from "../game/ground/ground-fight";
import type { TroopType } from "../game/war/troops";
import { TROOP_TYPES, label as troopLabel } from "../game/war/troops";
import { HERO_BY_ID } from "../game/heroes-data";
import {
  ENGAGED_WINDOW_S,
  PLATE_PAD_X,
  layoutPlates,
  plateColors,
  plateFontPx,
  plateHeightPx,
  plateSpecs,
  type PlateCandidate,
} from "../game/ground/ground-nameplates";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { FORWARD_BASE_CONFIG, quoteSiteLaunch, stagedCount, type ForwardBaseSite } from "../game/forward-base";
import { battleSfx } from "../game/war/battle-sfx";
import { fieldRadiusM } from "../game/war/field-effects";
import {
  bearingWeapons,
  createOpticsState,
  syncOpticsSeats,
  designate as opticsDesignate,
  drainOpticsEvents,
  missingRailKinds,
  opticsSeat,
  resetOpticsCycles,
  seatCanAfford,
  type RadarDesignation,
  seatReadyFraction,
  seatReadyIn,
  selectOpticsSeat,
  stepOptics,
  wreckOpticsSeat,
  type OpticsSeat,
  type OpticsState,
} from "../game/ground/ground-optics";
import {
  createTurretAutoState,
  syncTurretAuto,
  drainTurretAutoEvents,
  resetTurretAuto,
  stepTurretAuto,
  type TurretAutoState,
} from "../game/ground/ground-turret-auto";
import { ORDNANCE_MEAN_SPEED_MPS, turretMountState, TURRETS, type Beachhead, type ControllerRef, type TurretKind } from "../game/war/beachheads";
import { sound } from "../game/sound";
import { useDeviceSettings, useLang, useT } from "./i18n/I18n";
import { heroBodySkin, heroBodyArtSrc } from "../game/ground/hero-skins";
import {
  pickTroopAnimClip,
  troopAnimFrameAt,
  troopAnimFrameRect,
  troopAnimSheet,
  troopAnimSheetDef,
  troopBodySkin,
  TROOP_ANIM_ART,
  type TroopAnimClip,
  type TroopAnimSheet,
} from "../game/ground/troop-skins";
import { chorusBodySkin } from "../game/ground/chorus-skins";
import {
  TURRET_PEDESTAL_BASE_HALF_M,
  TURRET_PEDESTAL_TOP_HALF_M,
  turretBodySkin,
  turretBuildClip,
  turretFigureSpec,
} from "../game/ground/turret-skins";
import { radarRead, type RadarContact } from "../game/ground/ground-radar";
import {
  longeyeCoveringTowers,
  longeyePresenceContacts,
  type LongeyeTowerStand,
} from "../game/ground/longeye-radar";
import { rangefinderText, terrainRangeM } from "../game/rangefinder";
import { buildRadarDisc, sceneToNorm, SECTION_M, type RadarDiscModel } from "../game/ground/ground-radar-disc";
import GroundRadarDisc from "./GroundRadarDisc";
import { HeroHealthBar } from "./HeroHealthBar";
import { HoloReticle } from "./HoloReticle";
import {
  activeWaypoint,
  addWaypoint,
  clearWaypoints,
  discTapToScene,
  judgeWaypointArrival,
  removeWaypoint,
  renameWaypoint,
  sanitizeWaypointBook,
  setActiveWaypoint,
  FIELD_WAYPOINT_SPAN,
  WAYPOINT_ARRIVAL_M,
  WAYPOINT_CAP,
  WORLD_WAYPOINT_SPAN,
  type WaypointBook,
} from "../game/waypoints";
import WaypointNav from "./WaypointNav";
import {
  GUN_FEED_CAP,
  GUN_FEED_MARK,
  GUN_FEED_PER_SHOT,
  buggyDeployCarried,
  buggyDestroyed,
  buggyFeedSupplies,
  buggyGunFire,
  buggyHullPoints,
  buggyJudgeHullUnits,
  buggySetJudgeHull,
  BUGGY_HP_MAX,
  buggyGunRefusal,
  buggyMountProfile,
  stepBuggyRepairTrickle,
  buggyGunTarget,
  buggyLoadPack,
  buggyStowPack,
  buggyViewAngle,
  buggyViewBlend,
  clearBuggySpot,
  createBuggy,
  runOverSweep,
  stepBuggy,
  type BuggyState,
  type GroundFigure,
} from "../game/ground/vehicles";
import { BELT_ARRIVAL_M, beltApproachDrive, buggyAutopilotDrive, shipAutopilotDrive, spaceApproachDrive } from "../game/ground/autopilot";
import {
  abortLanding,
  beginLanding,
  clearShipSpot,
  createShip,
  resolveTouchdown,
  orbitSkyBlend,
  shipDestroyed,
  shipFireAtFigure,
  shipInGroundFight,
  shipHullMaxPoints,
  shipHullPoints,
  shipJudgeHullUnits,
  shipSetJudgeHull,
  shipGunRefusal,
  shipInOrbit,
  shipShadow,
  stepShip,
  stepShipInternalRepairs,
  takeOff,
  type ShipState,
} from "../game/ground/ship-flight";
import {
  createDoubleTapTracker,
  isTypingTarget,
  overlayDialogStands,
  pressStandingPrompt,
  pressTestId,
} from "../game/keyboard";
import {
  acquireLock,
  lockHitFactor,
  stepVehicleLock,
  unlockedMountHitFactor,
  SHIP_LOCK_RANGE_M,
  type VehicleLock,
} from "../game/ground/target-lock";
import {
  BUGGY_TANK,
  MACHINE_DEAD_LINE,
  SHIP_TANK,
  activeWholePacks,
  cascadeLine,
  createMachinePower,
  machineCanMove,
  machineSilent,
  powerAboard,
  stepMachinePower,
} from "../game/vehicle-power";
import { engineMoving, engineVoice } from "../game/audio/engine-voice";
import { stepVoice } from "../game/audio/step-voice";
import {
  courseDirect,
  courseToNormPoint,
  courseToScenePoint,
  emptyCockpitFrame,
  type CockpitCourse,
  type CockpitFrame,
} from "../game/ground/cockpit-dash";
import CockpitDash from "./CockpitDash";
import {
  createPilotDeedLedger,
  drainPilotDeeds,
  observeFlightMinutes,
  recordFlightDeed,
  type PilotDeedLedger,
  type PilotXpAward,
} from "../game/pilot-skills";
// DOWN ACCRUAL (small wires, Nov 9 2026; game/down-accrual.ts): the
// falls this view's judges rule are queued as facts and ride the
// pilot heartbeat home, where the Hunter Book + the kill ranks judge
// them. The view witnesses; it never writes a book itself.
import {
  drainJudgedDowns,
  queueJudgedDown,
  type JudgedDownFact,
  type JudgedDownMethod,
  type JudgedDownVenue,
} from "../game/down-accrual";
import {
  applyBuggyFit,
  applyShipFit,
  fitOf,
  mountBacked,
  scoutGunAllowed,
  shipEngineerRepairRate,
  shipSeatMultipliers,
  unbackedFittedKind,
  type VehicleFitHolder,
  type VehicleId,
} from "../game/vehicle-loadouts";
import { engineerSeatBends } from "../game/mech-skills";
import {
  applyShipRecord,
  buggyFromRecord,
  savedBuggyFor,
  savedShipFor,
  vehicleMachinesOf,
  type VehicleMachinesState,
} from "../game/vehicle-persistence";
import { VehicleRadialWheel } from "./VehicleRadialWheel";
import {
  closeWindow,
  closeWindowsOfKind,
  minimizeWindow,
  openWindow,
  subscribeWindows,
  windowServerSnapshot,
  windowSnapshot,
} from "../game/windows/window-store";
import { WindowFrame } from "./windows/WindowFrame";
import { artCanvas, buggyArtSrcFor, buggyModelFineArt, buggyRaceFineArt, buggySkinModelFirst, BUGGY_ANGLES, BUGGY_FINE_ANGLES, groundShipArtAnglesFor, shipFineArtAnglesFor, stripeSrcX, type BuggyAngle, type BuggyFineAngle, type BuggySkin } from "../game/ground/buggy-skins";
import { EXTRACTOR_DRAW_HEIGHT_M, EXTRACTOR_FRAME_COUNT, EXTRACTOR_FRAME_MS, extractorSkinFor, type ExtractorSkin } from "../game/ground/extractor-art";
import { EXTRACTOR_PLANT_RANGE_M, type ExtractorStatus } from "../game/site-extractors";
import {
  beachheadHills,
  createRoamHeightSampler,
  groundHeightAt,
  groundHeightFn,
} from "../game/ground/ground-height";
import {
  createPosture,
  stepPosture,
  targetProfile,
  STAND_TARGET_HEIGHT,
  type LeanDir,
  type PostureState,
} from "../game/ground/ground-posture";
import { placeTrees, swayOffset } from "../game/ground/ground-trees";
import {
  deployGate,
  emptyTurretPackState,
  fieldedWrecked,
  packCount,
  packInventory,
  turretBuildProgress,
  turretPackSpec,
  type FieldedTurret,
  type TurretPackState,
} from "../game/turret-packs";
import {
  STAGING_POST_FEED_RADIUS_M,
  STAGING_POST_PLANT_COST_SUPPLIES,
  STAGING_POST_STORE_CAP,
  stagingPostFeedKey,
  type StagingPost,
} from "../game/staging-post";
import {
  nearestFeedKey,
  supplyFeedRead,
  supplyTurretFeedSources,
  supplyTurretIdFromFeedKey,
  type FeedSource,
} from "../game/supply-feed";
import TurretCardPanel from "./TurretCard";
import { HAULER_SPECS, shipRoutePosition01 } from "../game/supply-runs";
import { turretPaintingUrl, turretWreckSpriteUrl } from "../game/turret-art";
import { useVoiceMic } from "./use-voice-mic";
import { openChat } from "../game/chat/chat-store";
import { viewFov, VIEW_SCALE_DEFAULT } from "../game/ground/view-projection";

// THE VIEW (owner ruling, Nov 9 2026 — THE POV PULL-BACK): the
// projection's field of view derives from VIEW_SCALE_DEFAULT (0.5) —
// "in the settings, normal — fuck normal, go to point 5": the world
// renders at half its former apparent size by default (≈110.6° against
// the old ≈72°), so sprites stand at their painted size instead of
// blown past it. game/ground/view-projection.ts owns the law; the
// band's top (scale 1.0) is this old framing, reachable by pushing
// in. Cockpit framing is a separate surface and does not read this.
/** THE JUMP DRIVE'S DISABLE LINES (space stitch, Nov 21 2026):
 *  one plain line per reason, spoken in the helm when the drive
 *  dies and read at the JUMP door when it refuses — the gate is
 *  never a silent button (the Button Law). Keys land in all five
 *  catalogues; the English rides as the fallback, as ever. */
const JUMP_REASON_LINES: Record<string, { key: string; en: string }> = {
  "not-flying": { key: "jump.deadParked", en: "Jump drive — she must be flying, in orbit, clear of everything real." },
  "below-orbit": { key: "jump.deadPlanet", en: "Jump drive is dead — too close to the planet. Climb past 400 m and let her charge." },
  belt: { key: "jump.deadBelt", en: "Jump drive is dead — a belt is too close. Near anything real, she flies on engines." },
  wormhole: { key: "jump.deadWormhole", en: "Jump drive is dead — the wormhole's mouth is too close. Near anything real, she flies on engines." },
  stargate: { key: "jump.deadStargate", en: "Jump drive is dead — the gate is too close. Near anything real, she flies on engines." },
  pocket: { key: "jump.deadPocket", en: "Jump drive is dead — the pocket is not this system. Her mouth is the only road out." },
};

const FOV = viewFov(VIEW_SCALE_DEFAULT);
const FAR = 300; // meters — the ashen haze closes here
// The stick's travel radius lives in game/ground/ground-stick.ts now
// (STICK_TRAVEL_PX at size 1, scaled by the player's stick size).
// The look's rates live in game/ground/ground-look.ts now (LOOK_YAW_RATE
// 0.0043 / LOOK_PITCH_RATE 0.003 — the audit-proven values, unmoved).

interface FigureSkin {
  canvas: HTMLCanvasElement;
  aspect: number; // w/h of the art
  /** Optional sprite-sheet frame rect (px into canvas): an animated
   *  troop sheet draws ONE frame of its grid. Absent = the whole
   *  canvas — every existing draw is unchanged. */
  srcRect?: { x: number; y: number; w: number; h: number };
}

/** THE FIGURE SKIN SEAM: the hero's body as one canvas, drawn in the
 *  game's hero art language — the Draconian founding legend's Ashen
 *  Host: basalt plate, ember trim, horned helm, emerald race-light.
 *  Later skins (Chorus bodies first) resolve through this same door. */
function figureSkinCanvas(armed = false): FigureSkin {
  const w = 256;
  const h = 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const cx = w / 2;
  // Cloak — a dark fall from shoulders to knees, ember hem.
  const cloak = g.createLinearGradient(0, 120, 0, 330);
  cloak.addColorStop(0, "#3a2d26");
  cloak.addColorStop(0.8, "#2a201b");
  cloak.addColorStop(1, "#572a16");
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(cx - 34, 118);
  g.lineTo(cx + 34, 118);
  g.lineTo(cx + 52, 322);
  g.lineTo(cx + 20, 332);
  g.lineTo(cx, 322);
  g.lineTo(cx - 20, 332);
  g.lineTo(cx - 52, 322);
  g.closePath();
  g.fill();
  g.fillStyle = "#d85a28";
  g.fillRect(cx - 50, 318, 100, 5);
  // Legs — armored columns below the cloak, boots at the ground.
  g.fillStyle = "#232025";
  g.fillRect(cx - 24, 322, 17, 56);
  g.fillRect(cx + 7, 322, 17, 56);
  g.fillStyle = "#17151a";
  g.fillRect(cx - 26, 372, 21, 8);
  g.fillRect(cx + 5, 372, 21, 8);
  // Torso plate.
  const plate = g.createLinearGradient(0, 84, 0, 190);
  plate.addColorStop(0, "#4a444e");
  plate.addColorStop(1, "#2c2830");
  g.fillStyle = plate;
  g.beginPath();
  g.moveTo(cx - 40, 96);
  g.lineTo(cx + 40, 96);
  g.lineTo(cx + 30, 196);
  g.lineTo(cx - 30, 196);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(216,90,40,0.55)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx, 100);
  g.lineTo(cx, 192);
  g.stroke();
  // Pauldrons.
  for (const s of [-1, 1]) {
    const pg = g.createRadialGradient(cx + s * 46, 96, 4, cx + s * 46, 96, 30);
    pg.addColorStop(0, "#5a545e");
    pg.addColorStop(1, "#2a262e");
    g.fillStyle = pg;
    g.beginPath();
    g.ellipse(cx + s * 46, 98, 27, 20, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Arms at rest.
  g.fillStyle = "#2e2a32";
  g.fillRect(cx - 62, 108, 13, 78);
  g.fillRect(cx + 49, 108, 13, 78);
  // Helm — a dark dome; horns sweep up and out (the Ashen Host sign).
  const helm = g.createRadialGradient(cx - 6, 34, 4, cx, 48, 30);
  helm.addColorStop(0, "#57505c");
  helm.addColorStop(1, "#26222a");
  g.fillStyle = helm;
  g.beginPath();
  g.ellipse(cx, 50, 25, 29, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#8a7c6a";
  g.lineWidth = 6;
  g.lineCap = "round";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 20, 34);
    g.quadraticCurveTo(cx + s * 40, 16, cx + s * 47, 2);
    g.stroke();
  }
  // The race-light: an emerald sigil on the back plate.
  g.fillStyle = "rgba(52,211,153,0.25)";
  g.beginPath();
  g.ellipse(cx, 138, 11, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#34d399";
  g.beginPath();
  g.ellipse(cx, 138, 5, 9, 0, 0, Math.PI * 2);
  g.fill();
  // THE WEAPON IN HAND (the first fight): the Assault-pattern piece
  // carried across the body, barrel past the right shoulder — in
  // third person the commander SEES his hero is armed.
  if (armed) {
    g.save();
    g.translate(cx + 6, 128);
    g.rotate(0.5);
    g.fillStyle = "#17181c";
    g.fillRect(-8, -70, 15, 118); // receiver + barrel run
    g.fillStyle = "#23242a";
    g.fillRect(-5, -96, 8, 30); // barrel tip
    g.fillStyle = "#0e0f12";
    g.fillRect(-13, 8, 9, 44); // grip hand down
    g.fillStyle = "#d85a28";
    g.fillRect(-8, -64, 15, 4); // ember sight-line, the armory's mark
    g.restore();
    // The carrying arm over the grip.
    g.fillStyle = "#2e2a32";
    g.fillRect(cx + 44, 112, 13, 66);
  }
  return { canvas: c, aspect: w / h };
}

/** THE CHORUS FALLBACK CANVAS — the enemy's procedural body, drawn
 *  FOR the ground. Since the Chorus skins pass (Nov 1 2026) this is
 *  the FALLBACK the painted bodies (game/ground/chorus-skins.ts)
 *  replace the moment they load; it still stands for a kind whose
 *  art failed to load, and its per-kind signatures are the spec the
 *  paintings were ordered from. One canvas per kind. The Chorus
 *  is the machine that became a virus (owner lore): angular gunmetal
 *  constructs, corroded plate, ONE red optic band where a face would
 *  be — no cloak, no helm, nothing human in the silhouette. Kinds
 *  read at distance: BULWARK broad with a shield plate, REAVER lean
 *  with a blade arm, LONGEYE tall with the long rifle and an optic
 *  spike. `flash` renders the hit-flash variant (the whole construct
 *  lit in chorus red for a frame when a round lands). */
function chorusSkinCanvas(kind: TroopType, flash = false): FigureSkin {
  const w = 256;
  const h = 384;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const cx = w / 2;
  const body = flash ? "#f87171" : "#33363d";
  const dark = flash ? "#ef4444" : "#1d1f24";
  const plate = flash ? "#fca5a5" : "#454a54";
  const trim = flash ? "#fff1f2" : "#f87171";
  // Legs — pistons, not limbs: two dark columns, joint discs.
  g.fillStyle = dark;
  const legSpread = kind === "bulwark" ? 30 : 22;
  g.fillRect(cx - legSpread - 9, 300, 18, 78);
  g.fillRect(cx + legSpread - 9, 300, 18, 78);
  g.fillStyle = plate;
  g.beginPath();
  g.ellipse(cx - legSpread, 302, 12, 8, 0, 0, Math.PI * 2);
  g.ellipse(cx + legSpread, 302, 12, 8, 0, 0, Math.PI * 2);
  g.fill();
  // Hull — an angular trapezoid torso, widest on the bulwark.
  const halfTop = kind === "bulwark" ? 58 : kind === "longeye" ? 34 : 42;
  const halfBot = kind === "bulwark" ? 44 : kind === "longeye" ? 28 : 34;
  const hull = g.createLinearGradient(0, 92, 0, 308);
  hull.addColorStop(0, plate);
  hull.addColorStop(1, dark);
  g.fillStyle = hull;
  g.beginPath();
  g.moveTo(cx - halfTop, 96);
  g.lineTo(cx + halfTop, 96);
  g.lineTo(cx + halfBot, 306);
  g.lineTo(cx - halfBot, 306);
  g.closePath();
  g.fill();
  // Corrosion seams — the virus's rust, in chorus red-brown.
  g.strokeStyle = flash ? trim : "rgba(154,52,18,0.7)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx - halfTop + 8, 150);
  g.lineTo(cx + 4, 196);
  g.lineTo(cx - 10, 252);
  g.stroke();
  g.beginPath();
  g.moveTo(cx + halfTop - 12, 128);
  g.lineTo(cx + 12, 220);
  g.stroke();
  // Panel seams + rivets (ground skins v2 detail pass): the hull is
  // PLATES, not a slab — seams run the panel joins and a rivet row
  // walks the chest line, so the construct reads as assembled armor
  // at gameplay distance, not a filled trapezoid.
  g.strokeStyle = flash ? trim : "rgba(10,10,14,0.55)";
  g.lineWidth = 1.5;
  for (const s of [-0.45, 0.45]) {
    g.beginPath();
    g.moveTo(cx + s * halfTop, 100);
    g.lineTo(cx + s * halfBot, 302);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx - halfTop + 4, 196);
  g.lineTo(cx + halfTop - 4, 196);
  g.stroke();
  g.fillStyle = flash ? trim : "rgba(200,205,215,0.5)";
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(cx - halfTop + 12 + i * ((halfTop - 12) * 2) / 4, 108, 1.8, 1.8, 0, 0, Math.PI * 2);
    g.fill();
  }
  // THUNDER — the siege signature: twin cannon barrels shouldered
  // over the hull, muzzles past the crown, drum magazines at the hips.
  if (kind === "thunder") {
    g.fillStyle = dark;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(cx + s * (halfTop - 6), 108);
      g.rotate(s * -0.16);
      g.fillRect(-6, -86, 12, 92);
      g.fillStyle = plate;
      g.fillRect(-7, -92, 14, 10);
      g.fillStyle = dark;
      g.restore();
      g.beginPath();
      g.ellipse(cx + s * (halfBot + 2), 268, 10, 14, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // WARDEN — the projector signature: an emitter mast off the left
  // shoulder plate (its dome is drawn over the head, last).
  if (kind === "warden") {
    g.fillStyle = dark;
    g.fillRect(cx - halfTop - 4, 58, 6, 52);
    g.fillStyle = trim;
    g.beginPath();
    g.ellipse(cx - halfTop - 1, 54, 5, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  // The bulwark's shield plate — a second slab over the chest.
  if (kind === "bulwark") {
    g.fillStyle = flash ? "#fecaca" : "#525866";
    g.beginPath();
    g.moveTo(cx - 40, 118);
    g.lineTo(cx + 40, 118);
    g.lineTo(cx + 32, 236);
    g.lineTo(cx - 32, 236);
    g.closePath();
    g.fill();
    g.strokeStyle = trim;
    g.lineWidth = 3;
    g.stroke();
  }
  // Arms — gun arms. The reaver's right arm ends in a blade; the
  // longeye carries the long rifle high across the hull.
  g.fillStyle = body;
  g.fillRect(cx - halfTop - 16, 104, 14, 96);
  g.fillRect(cx + halfTop + 2, 104, 14, 96);
  if (kind === "reaver") {
    g.fillStyle = flash ? "#fecaca" : "#8f97a5";
    g.beginPath();
    g.moveTo(cx + halfTop + 4, 196);
    g.lineTo(cx + halfTop + 26, 262);
    g.lineTo(cx + halfTop + 8, 268);
    g.closePath();
    g.fill();
  }
  if (kind === "longeye") {
    g.save();
    g.translate(cx + 2, 132);
    g.rotate(0.42);
    g.fillStyle = dark;
    g.fillRect(-6, -108, 11, 150);
    g.fillStyle = trim;
    g.fillRect(-6, -112, 11, 5);
    g.restore();
  }
  // Head — no face. A sensor block and THE OPTIC: one red band that
  // reads across a field, the Chorus looking back at you.
  g.fillStyle = dark;
  const headHalf = kind === "longeye" ? 15 : 19;
  g.fillRect(cx - headHalf, 40, headHalf * 2, 44);
  if (kind === "longeye") {
    g.fillRect(cx - 2, 8, 4, 34); // optic spike
    g.fillStyle = trim;
    g.fillRect(cx - 3, 4, 6, 6);
    g.fillStyle = dark;
    g.fillRect(cx - headHalf, 40, headHalf * 2, 44);
  }
  g.fillStyle = trim;
  g.fillRect(cx - headHalf + 3, 56, (headHalf - 3) * 2, 6);
  g.fillStyle = flash ? "#ffffff" : "#ef4444";
  g.fillRect(cx - 3, 54, 6, 10);
  // The chest core — a dim red heart-light, the machine's tell.
  g.fillStyle = "rgba(248,113,113,0.28)";
  g.beginPath();
  g.ellipse(cx, 208, 13, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = trim;
  g.beginPath();
  g.ellipse(cx, 208, 5, 8, 0, 0, Math.PI * 2);
  g.fill();
  // WARDEN's dome — the projected shield read at distance: a faint
  // red shell arcing over head and shoulders from the emitter mast.
  if (kind === "warden") {
    g.fillStyle = flash ? "rgba(248,113,113,0.30)" : "rgba(248,113,113,0.13)";
    g.beginPath();
    g.ellipse(cx, 148, halfTop + 30, 128, 0, Math.PI, Math.PI * 2);
    g.lineTo(cx + halfTop + 30, 168);
    g.lineTo(cx - halfTop - 30, 168);
    g.closePath();
    g.fill();
    g.strokeStyle = flash ? trim : "rgba(248,113,113,0.5)";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, 148, halfTop + 30, 128, 0, Math.PI, Math.PI * 2);
    g.stroke();
  }
  return { canvas: c, aspect: w / h };
}

/** THE HERO'S WEAPON, first person — the Assault-pattern piece drawn
 *  for the bottom of the view: dark receiver, ember sight-line (the
 *  armory's mark), the muzzle at top-center of the sprite. Drawn once
 *  at sprite size; the view bobs and kicks it per frame. */
function weaponCanvas(): HTMLCanvasElement {
  const w = 460;
  const h = 300;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  // Barrel + shroud, running up to the muzzle at (w/2, 6).
  const barrel = g.createLinearGradient(0, 0, 0, h);
  barrel.addColorStop(0, "#26262c");
  barrel.addColorStop(1, "#101114");
  g.fillStyle = barrel;
  g.beginPath();
  g.moveTo(w / 2 - 13, h);
  g.lineTo(w / 2 - 8, 26);
  g.lineTo(w / 2 + 8, 26);
  g.lineTo(w / 2 + 13, h);
  g.closePath();
  g.fill();
  // Vents on the shroud.
  g.fillStyle = "rgba(0,0,0,0.55)";
  for (let i = 0; i < 4; i++) g.fillRect(w / 2 - 9, 74 + i * 26, 18, 7);
  // Receiver body, low and wide.
  const recv = g.createLinearGradient(0, 130, 0, h);
  recv.addColorStop(0, "#33343b");
  recv.addColorStop(1, "#17181c");
  g.fillStyle = recv;
  g.beginPath();
  g.moveTo(w / 2 - 96, h);
  g.lineTo(w / 2 - 62, 168);
  g.lineTo(w / 2 + 62, 168);
  g.lineTo(w / 2 + 96, h);
  g.closePath();
  g.fill();
  // The ember sight-line — lit, the weapon awake.
  g.fillStyle = "#d85a28";
  g.fillRect(w / 2 - 2, 30, 4, 46);
  g.fillStyle = "#fbbf24";
  g.fillRect(w / 2 - 1, 8, 2, 20);
  // Grip + trigger guard, bottom right of the receiver.
  g.fillStyle = "#0e0f12";
  g.beginPath();
  g.moveTo(w / 2 + 34, 232);
  g.lineTo(w / 2 + 58, 232);
  g.lineTo(w / 2 + 74, h);
  g.lineTo(w / 2 + 46, h);
  g.closePath();
  g.fill();
  // A gloved hand on the grip — the hero's own hand, in his colors.
  g.fillStyle = "#2e2a32";
  g.beginPath();
  g.ellipse(w / 2 + 56, 268, 17, 24, 0.3, 0, Math.PI * 2);
  g.fill();
  return c;
}

/** What the ground hands back when it closes: a plain exit carries
 *  nothing; THE FALL carries the down-report — the hero is on the
 *  ground where he fell, his gear with him, and the wide view must
 *  say so (BeachheadView banners it, with the drop-back-in door). */
export interface GroundExitReport {
  kind: "down";
  /** Where he fell (the fight's own fall record) — the wide view
   *  hands it to the recovery door: extraction goes THERE, and the
   *  spill lands there (game/recovery.ts). */
  fall?: { x: number; z: number } | null;
}

/** THE GROUND SESSION — the ground fight's continuity, held by the
 *  WIDE view (BeachheadView) above this overlay: the hero's pose, his
 *  body, the fight itself, and how many fights he has fought here.
 *  GroundView reads it on entry and writes it back as it unmounts,
 *  so stepping away to the wide view and returning resumes the SAME
 *  fight with the hero standing where he was left — attention
 *  leaving moves nobody. THE FALL is the one wipe: a fallen fight is
 *  over (doctrine), and the session clears so drop-back-in starts at
 *  the door on a fresh field. */
export interface GroundSession {
  pose: Pose | null;
  body: BodyState | null;
  fight: FightState | null;
  fightIndex: number;
  camMode: CameraMode;
  /** THE RADAR DISC'S ASK (owner, Nov 2 2026; re-ruled Nov 6 2026):
   *  tapping the disc asks for the way home — and arms this focus.
   *  The ground writes his stand here (normalized coords) ONLY when
   *  he later steps through the door with the ask armed, so the wide
   *  view lands centered on the stand he left; the wide view applies
   *  it on exit and clears it. Nothing else sets it — a step through
   *  the door never asked for keeps the map exactly where he left
   *  it. The ask lives in a GroundView ref until the step, so an
   *  exit that never completes leaves nothing stale behind. */
  mapFocus: { x: number; y: number } | null;
}

export function createGroundSession(): GroundSession {
  // THIRD PERSON IS THE DEFAULT STAND (camera build — owner,
  // Nov 9 2026): a fresh session opens on the boom; first person is
  // one tap away on the Camera toggle, never removed. A session the
  // player already chose in keeps his choice (the record below).
  return { pose: null, body: null, fight: null, fightIndex: 0, camMode: "third", mapFocus: null };
}

/** THE WINDOW LAW, ON THE GROUND (item 9 — owner: "the windows — I
 *  can't drag them, can't resize them, can't do anything with them").
 *  A ground panel floats translucent over the scene, DRAGS by its
 *  title bar (clamped so the bar can never leave the screen — a
 *  window you can't reach is a wall), MINIMIZES to its bar, and
 *  CLOSES with a real ✕ (Exit Law). Every ground surface in this wave
 *  — comms, command, radar, build — stands in this chrome, opened
 *  from the side-tab rail. (The global window-store's kinds are
 *  battle/chat-scoped and its host does not ride inside the ground
 *  overlay; this frame carries the same law in the ground's own
 *  house. Unifying the two is field-logged, not faked.) */
function GroundPanel({
  title,
  testid,
  defaultTop,
  onClose,
  children,
}: {
  title: string;
  testid: string;
  /** Stagger so simultaneously open panels don't land on each other. */
  defaultTop: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const [min, setMin] = useState(false);
  // THE WINDOW LAW, FOR REAL THIS TIME (owner device grade, Nov 6
  // 2026: "I can't move anything, I can't put it where I need it, I
  // can't size it"). The frame's geometry lives in the ground-panel
  // store (per panel kind, across close/reopen AND reload). Drag and
  // resize run on POINTER CAPTURE with touch-action:none on the bar
  // and the grip — the old window-listener drag never stood a chance
  // on a phone: the browser took the gesture for scrolling before
  // the second move event landed. The frame is FIXED once the player
  // sizes it; the guts scroll inside (Window Law).
  const [, setGeomTick] = useState(0);
  useEffect(() => subscribeGroundPanels(() => setGeomTick((v) => v + 1)), []);
  const [live, setLive] = useState<GroundPanelGeom | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stored =
    typeof window !== "undefined" ? groundPanelGeom(testid, window.innerWidth, window.innerHeight) : null;
  const geom = live ?? stored;
  const gestureRef = useRef<{
    mode: "drag" | "resize";
    px: number;
    py: number;
    x: number;
    y: number;
    w: number;
    h: number;
    rootW: number;
    rootH: number;
  } | null>(null);

  const beginGesture = (mode: "drag" | "resize") => (e: ReactPointerEvent) => {
    if (mode === "drag" && (e.target as HTMLElement | null)?.closest("button")) return;
    const root = rootRef.current;
    if (!root) return;
    // ROOT-RELATIVE GEOMETRY (drive-proven necessity, Nov 6 2026):
    // the ground root does NOT sit at the viewport's origin inside
    // its host page (a stage transform offsets it), so viewport px
    // are not the panel's left/top. The store holds the panel's
    // place INSIDE the ground — convert at the gesture, clamp
    // against the ground's own size.
    const r = root.getBoundingClientRect();
    const host = root.offsetParent?.getBoundingClientRect();
    const ox = host ? host.x : 0;
    const oy = host ? host.y : 0;
    gestureRef.current = {
      mode,
      px: e.clientX,
      py: e.clientY,
      x: r.x - ox,
      y: r.y - oy,
      w: r.width,
      h: r.height,
      rootW: host ? host.width : window.innerWidth,
      rootH: host ? host.height : window.innerHeight,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const moveGesture = (e: ReactPointerEvent) => {
    const g = gestureRef.current;
    if (!g) return;
    const dx = e.clientX - g.px;
    const dy = e.clientY - g.py;
    const next =
      g.mode === "drag"
        ? { x: g.x + dx, y: g.y + dy, w: g.w, h: g.h }
        : { x: g.x, y: g.y, w: g.w + dx, h: g.h + dy };
    setLive(clampGroundPanelGeom(next, g.rootW, g.rootH));
  };
  const endGesture = () => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (g && live) setGroundPanelGeom(testid, live);
    setLive(null);
  };

  const placed = geom !== null;
  return (
    <div
      ref={rootRef}
      data-testid={testid}
      data-ground-panel=""
      data-hud-chrome=""
      className="absolute z-40 flex flex-col rounded-xl border border-white/25 text-white shadow-2xl backdrop-blur-sm"
      style={{
        // Player-placed: absolute geometry from the store. Fresh:
        // right-anchored under the rail, dial-scaled width, height
        // capped by the room below (the sub-colony lesson: never let
        // the frame run off the bottom edge).
        ...(placed
          ? { left: geom.x, top: geom.y, width: geom.w, height: min ? undefined : geom.h }
          : {
              right: 56,
              top: defaultTop,
              width: "min(calc(100vw - 72px), calc(380px * var(--hud-s)))",
              maxHeight: `calc(100% - ${defaultTop}px - 8px)`,
            }),
        background: "var(--win-bg, rgba(0,0,0,0.8))",
      }}
    >
      <div
        className="flex flex-none cursor-grab touch-none items-center justify-between gap-2 px-2.5 py-1.5 active:cursor-grabbing"
        onPointerDown={beginGesture("drag")}
        onPointerMove={moveGesture}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        data-testid={`${testid}-bar`}
      >
        <span data-hud-title="" className="font-bold" style={{ fontSize: "max(11px, calc(0.8125rem * var(--hud-ts)))" }}>
          {title}
        </span>
        <span className="flex gap-1">
          <button
            type="button"
            data-testid={`${testid}-min`}
            aria-label={t("ground.panel.minimise", "Minimise")}
            onClick={() => {
              sound.click();
              setMin((v) => !v);
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-md border border-white/20 text-white"
          >
            —
          </button>
          <button
            type="button"
            data-testid={`${testid}-close`}
            aria-label={t("ground.panel.close", "Close")}
            onClick={() => {
              sound.click();
              onClose();
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-md border border-white/20 text-white"
          >
            ✕
          </button>
        </span>
      </div>
      {!min && <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-2.5 pt-0.5">{children}</div>}
      {!min && (
        <div
          role="button"
          aria-label={t("ground.panel.resize", "Resize")}
          data-testid={`${testid}-resize`}
          className="absolute bottom-0 right-0 flex h-10 w-10 flex-none touch-none items-end justify-end p-1.5"
          style={{ cursor: "nwse-resize" }}
          onPointerDown={beginGesture("resize")}
          onPointerMove={moveGesture}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
        >
          <span
            aria-hidden
            className="block h-4 w-4 opacity-80"
            style={{
              background:
                "repeating-linear-gradient(-45deg, transparent 0 3px, rgba(255,255,255,0.75) 3px 4.5px)",
              clipPath: "polygon(100% 0, 100% 100%, 0 100%)",
            }}
          />
        </div>
      )}
    </div>
  );
}

type GroundT = ReturnType<typeof useT>;

/** THE OPTICS RAIL (owner, Nov 2 2026) — the turret rail the goggle
 *  brings up, holding exactly FOUR seats: the Trebuchet, the Thunder
 *  Turret, the Thresher, and the God's Eye. "The rail only holds the
 *  four when the designator is in use" — the designator commands the
 *  weapons that shoot past sight (lobbed, rocket, orbital). The
 *  Plasma Lance is a line-of-sight weapon, like the Longeyes: it
 *  takes no seat. The EMP / Graviton are radius fields: no seat.
 *  Every seat wears its COUNTDOWN CIRCLE: the ring sweeps as the
 *  seat's real cycle runs down, the seconds read at its heart, READY
 *  stands plain when the circle is full. A seat with an order queued
 *  wears NEXT. A seat whose depot cannot pay wears NO FEED. Rail
 *  kinds with nothing standing on this ground still hold their
 *  chair, dimmed — a tap names what is missing (the Click Law). The
 *  rail re-reads the model on a short interval; the ring's sweep is
 *  a CSS transition between reads, so the circle moves like a
 *  circle. */
const OPTICS_FAMILY_COLOR: Record<string, string> = {
  siege: "#f59e0b",
  rocket: "#fb923c",
  eye: "#facc15",
};

function OpticsRail({
  opticsRef,
  sayOptics,
}: {
  opticsRef: { current: OpticsState | null };
  sayOptics: (text: string) => void;
}) {
  const t = useT();
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => v + 1), 120);
    return () => window.clearInterval(id);
  }, []);
  const o = opticsRef.current;
  if (!o || !o.on) return null;
  const nowT = o.nowT;
  const nameOf = (seat: OpticsSeat): string =>
    seat.kind === "gods-eye"
      ? t("ground.optics.godsEye", "God's Eye — Heaven's Hammer")
      : (TURRETS[seat.kind]?.name ?? seat.kind);
  const famLabel = (seat: OpticsSeat): string =>
    seat.family === "siege"
      ? t("ground.optics.famSiege", "SIEGE")
      : seat.family === "rocket"
        ? t("ground.optics.famRocket", "ROCKET")
        : t("ground.optics.famEye", "ORBIT");
  const onSeatTap = (seat: OpticsSeat) => {
    if (seat.building) {
      sayOptics(t("ground.optics.buildingMsg", "The {name} is still building.", { name: nameOf(seat) }));
      return;
    }
    if (!seat.commandable) {
      sayOptics(
        t("ground.optics.fieldMsg", "The {name} works its field — it has no aimed shot to command.", {
          name: nameOf(seat),
        }),
      );
      return;
    }
    sound.click();
    selectOpticsSeat(o, o.selectedId === seat.id ? null : seat.id);
    setTick((v) => v + 1);
  };
  const ring = (seat: OpticsSeat) => {
    const C = 2 * Math.PI * 21;
    const frac = seat.commandable ? seatReadyFraction(o, seat, nowT) : 1;
    const color = OPTICS_FAMILY_COLOR[seat.family];
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="3" />
        <circle
          cx="24"
          cy="24"
          r="21"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          transform="rotate(-90 24 24)"
          style={{ transition: "stroke-dashoffset 120ms linear" }}
        />
      </svg>
    );
  };
  return (
    <div
      data-testid="ground-optics-rail"
      data-ground-panel=""
      data-hud-chrome=""
      className="absolute bottom-[158px] left-1/2 z-30 flex max-w-[96vw] -translate-x-1/2 items-stretch gap-1.5 overflow-x-auto rounded-xl border border-cyan-100/25 bg-black/65 px-1.5 py-1.5 shadow-2xl"
      role="group"
      aria-label={t("ground.optics.railLabel", "Optics — turret rail")}
    >
      {o.seats.map((seat) => {
        const selected = o.selectedId === seat.id;
        const cycle = o.cycles.get(seat.id);
        const readyIn = seat.commandable ? seatReadyIn(o, seat, nowT) : 0;
        const ready = seat.commandable && readyIn <= 0.05;
        const afford = seatCanAfford(o, seat);
        const color = OPTICS_FAMILY_COLOR[seat.family];
        return (
          <button
            key={seat.id}
            type="button"
            data-testid={`ground-optics-seat-${seat.id}`}
            onClick={() => onSeatTap(seat)}
            className={`flex w-[68px] shrink-0 flex-col items-center gap-0.5 rounded-lg border px-1 pb-1 pt-1.5 ${
              selected ? "bg-white/10" : "bg-transparent"
            }`}
            style={{ borderColor: selected ? color : "rgba(255,255,255,0.14)" }}
            aria-pressed={selected}
          >
            <span className="relative block h-12 w-12">
              {seat.kind === "gods-eye" ? (
                <svg aria-hidden="true" viewBox="0 0 48 48" className="h-12 w-12">
                  <circle cx="24" cy="11" r="5.5" fill="#facc15" />
                  <circle cx="24" cy="11" r="9" fill="none" stroke="rgba(250,204,21,0.5)" strokeWidth="1.4" />
                  <path d="M24 17 L15 41 L33 41 Z" fill="rgba(250,204,21,0.30)" />
                  <path d="M24 17 L20.5 41 L27.5 41 Z" fill="rgba(254,240,138,0.75)" />
                  <line x1="10" y1="43.5" x2="38" y2="43.5" stroke="rgba(250,204,21,0.8)" strokeWidth="1.6" />
                </svg>
              ) : (
                <img
                  src={turretPaintingUrl(seat.kind)}
                  alt=""
                  className={`h-12 w-12 rounded object-cover ${seat.commandable && !seat.building ? "" : "opacity-50"}`}
                />
              )}
              {ring(seat)}
              {seat.commandable && !ready && (
                <span className="absolute inset-0 flex items-center justify-center text-[15px] font-black text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                  {Math.ceil(readyIn)}
                </span>
              )}
            </span>
            <span className="w-full truncate text-center text-[9.5px] font-bold leading-tight text-white">
              {nameOf(seat)}
            </span>
            <span className="text-[8.5px] font-semibold tracking-[0.14em]" style={{ color }}>
              {famLabel(seat)}
            </span>
            {seat.building ? (
              <span className="text-[8.5px] font-bold tracking-widest text-amber-300">
                {t("ground.optics.building", "BUILDING")}
              </span>
            ) : !seat.commandable ? (
              <span className="text-[8.5px] font-bold tracking-widest text-cyan-200/80">
                {t("ground.optics.field", "FIELD")}
              </span>
            ) : !afford ? (
              <span className="text-[8.5px] font-bold tracking-widest text-red-300">
                {t("ground.optics.noFeed", "NO FEED")}
              </span>
            ) : cycle?.queued ? (
              <span className="text-[8.5px] font-bold tracking-widest text-amber-300">
                ◆ {t("ground.optics.next", "NEXT")}
              </span>
            ) : ready ? (
              <span className="text-[8.5px] font-bold tracking-widest" style={{ color }}>
                {t("ground.optics.ready", "READY")}
              </span>
            ) : (
              <span className="text-[8.5px] font-bold tracking-widest text-white/50">
                {Math.ceil(readyIn)}s
              </span>
            )}
          </button>
        );
      })}
      {missingRailKinds(o).map((kind) => (
        <button
          key={kind}
          type="button"
          data-testid={`ground-optics-missing-${kind}`}
          onClick={() =>
            sayOptics(
              t("ground.optics.missingMsg", "No {name} on this ground — emplace one or field a pack and it takes a seat here.", {
                name: TURRETS[kind]?.name ?? kind,
              }),
            )
          }
          className="flex w-[68px] shrink-0 flex-col items-center gap-0.5 rounded-lg border border-white/10 bg-transparent px-1 pb-1 pt-1.5 opacity-70"
        >
          <span className="relative block h-12 w-12">
            <img src={turretPaintingUrl(kind)} alt="" className="h-12 w-12 rounded object-cover opacity-40 grayscale" />
          </span>
          <span className="w-full truncate text-center text-[9.5px] font-bold leading-tight text-white/70">
            {TURRETS[kind]?.name ?? kind}
          </span>
          <span className="text-[8.5px] font-semibold tracking-[0.14em] text-white/40">
            {t("ground.optics.notHere", "NOT HERE")}
          </span>
        </button>
      ))}
    </div>
  );
}

/** THE COMMAND PANEL (items 1 + 2 + 13c — the supply door on the
 *  ground): the owner walked to his command center and found NO way
 *  to move supplies, NO way to launch a ship, and a "returning" status
 *  with nowhere to READ it. This panel is the door the Wizard
 *  Philosophy demands — the control where the need is:
 *    • STORES, spelled out (NEED / HAVE / SHORT style, one fact per
 *      line): every forward base's depot against its cap, its staged
 *      troops, its unfed flag; every held bunker's depot.
 *    • THE SHIP, READABLE: class, phase in plain words, cargo in the
 *      hold, the road's progress — and the doors that work it: set
 *      the load, launch the run (the ledger — run cost + home after —
 *      printed BEFORE the tap, the blocker named when it can't go).
 *    • STOCK A BUNKER: home supplies → a held bunker's depot, the
 *      beachhead's own "stock" verb, from boots on the ground.
 *  Every verb rides the wide view's wiring to the SAME server
 *  functions ForwardBasePanel / the bench call — one machine, two
 *  chairs, no ground-only fork. */
function GroundCommandPanel({
  t,
  forwardBases,
  beachhead,
  viewerColonyId,
  homeSupplies,
  packStores,
  packCount,
  onLoadPack,
  onBaseShip,
  onStockBunker,
  onFeedBunker,
  fieldPackSupplies,
  onFieldPackLoad,
  onFieldPackUnload,
  buggyFeed,
  onSeedBuggy,
  onClose,
}: {
  t: GroundT;
  forwardBases: ForwardBaseSite[];
  beachhead: Beachhead;
  viewerColonyId: string;
  homeSupplies?: number;
  packStores?: number;
  packCount?: number;
  onLoadPack?: (amount: number) => void;
  onBaseShip?: (siteId: string, data: Record<string, unknown>, label: string) => void;
  onStockBunker?: (bunkerId: string, amount: number) => void;
  /** FEED SUPPLIES (Nov 26 2026): pack of record → depot, by hand. */
  onFeedBunker?: (bunkerId: string, amount: number) => void;
  fieldPackSupplies?: number;
  /** Load the pack OF RECORD from colony stores (fieldPackFn). */
  onFieldPackLoad?: (amount: number) => void;
  /** Put the pack of record's supplies back into colony stores. */
  onFieldPackUnload?: (amount: number) => void;
  /** The standing buggy's feed aboard (null = no buggy here). */
  buggyFeed?: number | null;
  onSeedBuggy?: (amount: number) => void;
  onClose: () => void;
}) {
  const heldBunkers = beachhead.bunkers.filter(
    (b) =>
      b.controller?.colonyId === viewerColonyId ||
      b.garrison?.owner?.colonyId === viewerColonyId ||
      b.conversion?.by?.colonyId === viewerColonyId,
  );
  return (
    <GroundPanel
      title={`🎛 ${t("ground.command.title", "Command — supplies & ships")}`}
      testid="ground-command-window"
      defaultTop={72}
      onClose={onClose}
    >
      <p className="text-[13px] text-white/85">
        {t("ground.command.homeLine", "Home stores: {n} supplies", { n: Math.floor(homeSupplies ?? 0) })}
      </p>
      {/* THE HERO'S PACK (owner, Nov 20 2026): the personal gun
          eats from the pack — this is its load door, drawing on
          the same home stores as every other load on this panel,
          in the same chip amounts the supply ships use. */}
      <div className="mt-3 rounded-lg border border-white/15 bg-white/5 p-2.5" data-testid="ground-cmd-pack">
        <p className="text-sm font-bold text-amber-100">{t("ground.pack.title", "Your pack — your gun's feed")}</p>
        <p className="mt-1 text-[13px] leading-snug text-white/85">
          {t("ground.pack.line", "Pack: {n} supplies · stores at hand: {m}. Your gun eats one supply a round from the pack — an empty pack means no shot.", { n: Math.floor(packCount ?? 0), m: Math.floor(packStores ?? 0) })}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {[50, 100, 200].map((amt) => (
            <button key={amt} type="button" data-testid={`ground-cmd-pack-load-${amt}`}
              disabled={!onLoadPack || (packStores ?? 0) <= 0}
              onClick={() => { sound.click(); onLoadPack?.(amt); }}
              className="flex min-h-[44px] items-center rounded-lg border border-white/20 px-3 text-[13px] font-semibold text-white/85 disabled:opacity-50">
              {amt}
            </button>
          ))}
          <button type="button" data-testid="ground-cmd-pack-load-all"
            disabled={!onLoadPack || (packStores ?? 0) <= 0}
            onClick={() => { sound.click(); onLoadPack?.(Number.POSITIVE_INFINITY); }}
            className="flex min-h-[44px] items-center rounded-lg border border-amber-300/60 bg-amber-400/25 px-3 text-[13px] font-semibold text-amber-100 disabled:opacity-50">
            {t("ground.pack.loadAll", "All")}
          </button>
        </div>
        {(packStores ?? 0) <= 0 && (packCount ?? 0) <= 0 && (
          <p className="mt-1 text-[13px] font-medium text-red-300">{t("ground.pack.noneAnywhere", "No supplies anywhere — the stores are empty and so is your pack.")}</p>
        )}
        {buggyFeed != null && (
          <div className="mt-2 border-t border-white/10 pt-2" data-testid="ground-cmd-buggy-feed">
            <p className="text-[13px] leading-snug text-white/85">
              {t("ground.pack.buggyLine", "Buggy feed: {n} / {cap} aboard — her gun eats {per} a shot.", { n: Math.floor(buggyFeed), cap: GUN_FEED_CAP, per: GUN_FEED_PER_SHOT })}
            </p>
            <button type="button" data-testid="ground-cmd-buggy-seed"
              disabled={!onSeedBuggy || (packCount ?? 0) <= 0 || buggyFeed >= GUN_FEED_CAP}
              onClick={() => { sound.click(); onSeedBuggy?.(50); }}
              className="mt-1.5 flex min-h-[44px] items-center rounded-lg border border-emerald-200/40 bg-emerald-950/60 px-3 text-[13px] font-semibold text-emerald-50 disabled:opacity-50">
              🎒 {t("ground.pack.seedBuggy", "Feed supplies — seed the buggy (50)")}
            </button>
            {(packCount ?? 0) <= 0 && (
              <p className="mt-1 text-[11px] text-white/50">{t("ground.pack.seedNeedsPack", "Your pack is empty — load it above, then seed her.")}</p>
            )}
          </div>
        )}
        {onFieldPackLoad && (
          <div className="mt-2 border-t border-white/10 pt-2" data-testid="ground-cmd-fieldpack">
            <p className="text-[13px] leading-snug text-white/85">
              {t("ground.pack.recordLine", "Pack of record: {n} supplies — the carried inventory that persists: everything loadable rides in it, Feed spends from it, presets snapshot it.", { n: Math.floor(fieldPackSupplies ?? 0) })}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" data-testid="ground-cmd-fieldpack-load"
                disabled={(homeSupplies ?? 0) <= 0}
                onClick={() => { sound.click(); onFieldPackLoad(50); }}
                className="flex min-h-[44px] items-center rounded-lg border border-white/20 px-3 text-[13px] font-semibold text-white/85 disabled:opacity-50">
                {t("ground.pack.recordLoad", "Load the pack (50)")}
              </button>
              <button type="button" data-testid="ground-cmd-fieldpack-unload"
                disabled={!onFieldPackUnload || (fieldPackSupplies ?? 0) <= 0}
                onClick={() => { sound.click(); onFieldPackUnload?.(50); }}
                className="flex min-h-[44px] items-center rounded-lg border border-white/20 px-3 text-[13px] font-semibold text-white/85 disabled:opacity-50">
                {t("ground.pack.recordUnload", "Put back (50)")}
              </button>
            </div>
          </div>
        )}
      </div>
      {forwardBases.length === 0 && heldBunkers.length === 0 && (
        <p className="mt-2 text-[13px] text-white/60">
          {t("ground.command.nothingHeld", "No forward base stands on this beachhead and no bunker here is yours — there is nothing on this ground to feed yet.")}
        </p>
      )}
      {forwardBases.map((s) => {
        const ship = s.ship;
        const quote = ship ? quoteSiteLaunch(homeSupplies ?? 0, s) : null;
        const pct = ship ? Math.round(shipRoutePosition01(ship) * 100) : 0;
        return (
          <div key={s.id} className="mt-3 rounded-lg border border-white/15 bg-white/5 p-2.5" data-testid={`ground-cmd-base-${s.id}`}>
            <p className="text-sm font-bold text-amber-100">{s.name}</p>
            <ul className="mt-1 space-y-0.5 text-[13px] leading-snug text-white/85">
              <li>{t("ground.command.depotLine", "Depot: {n} / {cap} supplies", { n: Math.floor(s.depot), cap: FORWARD_BASE_CONFIG.depotCap })}</li>
              <li>{t("ground.command.stagedLine", "Staged troops: {n}", { n: stagedCount(s) })}</li>
              {s.unfed && <li className="text-red-300">{t("ground.command.unfed", "UNFED — the depot is empty; staged troops stand hungry.")}</li>}
            </ul>
            {!ship ? (
              <>
                <p className="mt-2 text-[13px] text-white/60">{t("forwardBase.noShip", "No ship works this base's road yet.")}</p>
                <div className="mt-1.5 flex gap-1.5">
                  {(Object.keys(HAULER_SPECS) as Array<keyof typeof HAULER_SPECS>).map((cls) => (
                    <button key={cls} type="button" data-testid={`ground-cmd-assign-${cls}`}
                      disabled={!onBaseShip}
                      onClick={() => { sound.click(); onBaseShip?.(s.id, { shipClass: cls }, t("forwardBase.shipTitle", "Supply ship")); }}
                      className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-amber-200/40 bg-amber-950/60 px-2 text-[13px] font-semibold text-amber-50 disabled:opacity-50">
                      {cls === "fatcat"
                        ? t("forwardBase.assignFatcat", "Assign a Fat Cat — carries {n}", { n: HAULER_SPECS[cls].capacity })
                        : t("forwardBase.assignHauler", "Assign a Hauler — carries {n}", { n: HAULER_SPECS[cls].capacity })}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <ul className="mt-2 space-y-0.5 text-[13px] leading-snug text-white/85" data-testid={`ground-cmd-ship-${s.id}`}>
                  <li>{t("ground.command.shipLine", "Ship: {cls}", { cls: ship.supplyClass === "fatcat" ? "Fat Cat" : "Hauler" })}</li>
                  <li>
                    {ship.phase === "enroute"
                      ? t("forwardBase.phase.enroute", "On the road — {pct}% there", { pct })
                      : ship.phase === "returning"
                        ? `${t("forwardBase.phase.returning", "Returning")} · ${pct}%`
                        : t(`forwardBase.phase.${ship.phase}`, ship.phase)}
                  </li>
                  <li>{t("supply.cargo", "In hold: {n}", { n: ship.cargo })}</li>
                  <li>{t("forwardBase.loadLine", "Load: {n} supplies", { n: ship.loadAmount })}</li>
                  {ship.stoppedReason && <li className="text-amber-200">{t("ground.command.stoppedLine", "Standing down: {why}", { why: ship.stoppedReason })}</li>}
                </ul>
                {ship.phase === "idle" && (
                  <>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[50, 100, 200, HAULER_SPECS[ship.supplyClass].capacity].map((amt) => (
                        <button key={amt} type="button" data-testid={`ground-cmd-load-${amt}`}
                          disabled={!onBaseShip}
                          onClick={() => { sound.click(); onBaseShip?.(s.id, { loadAmount: amt }, t("forwardBase.loadLine", "Load: {n} supplies", { n: amt })); }}
                          className={`flex min-h-[44px] items-center rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-50 ${ship.loadAmount === amt ? "border-amber-300/60 bg-amber-400/25 text-amber-100" : "border-white/20 text-white/85"}`}>
                          {amt}
                        </button>
                      ))}
                    </div>
                    {quote && (
                      <p className="mt-2 text-[13px] text-white/70">
                        {t("forwardBase.runCostLine", "Run cost: {cost} — home stock after: {after}", { cost: quote.runCost, after: Math.max(0, quote.homeAfter) })}
                      </p>
                    )}
                    <button type="button" data-testid="ground-cmd-launch"
                      disabled={!onBaseShip || !quote || !!quote.blocker}
                      onClick={() => { sound.click(); onBaseShip?.(s.id, { launch: true }, t("forwardBase.launch", "Launch the run")); }}
                      className="mt-1.5 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-amber-300/50 bg-amber-900/70 text-sm font-bold text-amber-50 disabled:opacity-50">
                      🚀 {t("forwardBase.launch", "Launch the run")}
                    </button>
                    {quote?.blocker && (
                      <p className="mt-1 text-[13px] font-medium text-red-300">
                        {t(`supply.blocked.${quote.blocker}`, "That run cannot launch yet.")}
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        );
      })}
      {heldBunkers.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
            {t("ground.command.bunkerStores", "Bunker depots — ground you hold")}
          </p>
          {heldBunkers.map((b) => {
            const mounts = turretMountState(b.size ?? "outpost", b.emplaced ?? []);
            return (
              <div key={b.id} className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
                <span className="text-[13px] text-white/85">
                  {t("ground.command.bunkerLine", "{id} · depot {n} · mounts {used}/{max}", {
                    id: b.id,
                    n: Math.floor(b.depot ?? 0),
                    used: mounts.used,
                    max: mounts.max,
                  })}
                </span>
                <span className="flex gap-1.5">
                  <button type="button" data-testid={`ground-cmd-stock-${b.id}`}
                    disabled={!onStockBunker || (homeSupplies ?? 0) < 50}
                    onClick={() => { sound.click(); onStockBunker?.(b.id, 50); }}
                    className="flex min-h-[44px] items-center rounded-lg border border-emerald-200/40 bg-emerald-950/60 px-3 text-[13px] font-semibold text-emerald-50 disabled:opacity-50">
                    {t("ground.command.stock50", "Stock 50")}
                  </button>
                  <button type="button" data-testid={`ground-cmd-feed-${b.id}`}
                    disabled={!onFeedBunker || (fieldPackSupplies ?? 0) < 1}
                    onClick={() => { sound.click(); onFeedBunker?.(b.id, 50); }}
                    title={t("ground.command.feedHint", "Feed this depot from your backpack — by hand, where you stand.")}
                    className="flex min-h-[44px] items-center rounded-lg border border-amber-200/40 bg-amber-950/60 px-3 text-[13px] font-semibold text-amber-50 disabled:opacity-50">
                    🎒 {t("ground.command.feed50", "Feed 50")}
                  </button>
                </span>
              </div>
            );
          })}
          {(homeSupplies ?? 0) < 50 && (
            <p className="mt-1 text-[11px] text-white/50">{t("ground.command.stockShort", "Home stores hold fewer than 50 supplies — the stock door waits on the stores.")}</p>
          )}
          {onFeedBunker && (
            <p className="mt-1 text-[11px] text-white/50">
              {t("ground.command.packLine", "Your pack of record holds {n} supplies — Feed spends from it, by hand.", { n: Math.floor(fieldPackSupplies ?? 0) })}
            </p>
          )}
        </div>
      )}
    </GroundPanel>
  );
}

/** THE BUILD DOOR (items 12 + 13 — boots on the ground): the owner
 *  stood on his own held ground and found NO control to build a
 *  turret. This panel is that control, ledger-first:
 *    • the SPOT: a bunker he holds (its mounts read used/max); the
 *      chosen spot answers in the world with the ghost + beacon +
 *      reach ring (the frame loop draws them off buildGhostRef).
 *    • the GUN: a pack he OWNS — HAVE / the pack the deploy spends /
 *      LEFT, the build clock in minutes (the ≤10-minute ladder), the
 *      reach in plain miles. A locked or unowned gun says why on its
 *      own line (deployGate, the shared both-chairs gate) and the
 *      Deploy button stays present regardless (Button Is Always There).
 *    • UNDER CONSTRUCTION: every fielded pack still building reads
 *      here with its progress bar — silent and unfed until it stands,
 *      per the standing build law.
 *  Deployment rides the SAME server verb the bench chair uses
 *  (turretPackDeployFn, chair "ground") — same cost, same clock. */
function GroundBuildPanel({
  t,
  beachhead,
  viewerColonyId,
  packState,
  defenseLevel,
  buildSpot,
  buildKind,
  onSpot,
  onKind,
  onDeployPack,
  onDismantlePack,
  onClose,
  freePlacement,
  freeSpotId,
  freePos,
  onFreePos,
  onDeployPackAt,
  sectionSpots,
  onDeploySectionPack,
  stagingPosts,
  homeSupplies,
  plantPos,
  onPlantStagingPost,
  onStockStagingPost,
  onStrikeStagingPost,
  buildMode,
  doors,
  doorArm,
  doorSpot,
  onDoorArmChange,
  onPlaceDoor,
  onStrikeDoor,
}: {
  t: GroundT;
  beachhead: Beachhead;
  viewerColonyId: string;
  packState: TurretPackState | null;
  defenseLevel: number;
  buildSpot: string | null;
  buildKind: string | null;
  onSpot: (id: string) => void;
  onKind: (kind: string) => void;
  onDeployPack?: (kind: string, bunkerId: string) => void;
  onDismantlePack?: (turretId: string) => void;
  onClose: () => void;
  /** FREE PLACEMENT (Nov 4 2026): this ground never had slots — the
   *  spot is a chosen ground position, not a bunker. */
  freePlacement?: boolean;
  freeSpotId?: string;
  freePos?: { x: number; z: number } | null;
  onFreePos?: (pos: { x: number; z: number }) => void;
  onDeployPackAt?: (kind: string, x: number, z: number) => void;
  /** SECTION SPOTS (Site Build Phase 3): this ground's spots are a
   *  site section's deposits, each with its own section spotId —
   *  the picker lists deposits, the gate reads the site ladder,
   *  the deploy rides the section verb. The selection rides
   *  buildSpot/onSpot like every other spot. */
  sectionSpots?: { spotId: string; label: string }[];
  onDeploySectionPack?: (kind: string, spotId: string) => void;
  /** STAGING POST (Nov 14 2026): this ground's standing posts (the
   *  host reads them off the colony record) + the colony's supply
   *  stores for the plant/stock ledgers + where a planting would
   *  land (the chosen free position, else the hero's boots). The
   *  section stands only when the host wires the plant verb. */
  stagingPosts?: StagingPost[] | null;
  homeSupplies?: number;
  plantPos?: { x: number; z: number } | null;
  onPlantStagingPost?: ((x: number, z: number) => void) | null;
  onStockStagingPost?: ((postId: string, amount: number) => void) | null;
  onStrikeStagingPost?: ((postId: string) => void) | null;
  /** BUILD MODE (owner, Nov 26 2026): true only in the overland
   *  stand — the panel becomes the full palette. DOORS ride it:
   *  built in POV only, so the doors section stands only here. */
  buildMode?: boolean;
  doors?: GroundDoor[];
  doorArm?: boolean;
  doorSpot?: { x: number; z: number } | null;
  onDoorArmChange?: (armed: boolean) => void;
  onPlaceDoor?: () => void;
  onStrikeDoor?: (id: string) => void;
}) {
  const sectionMode = !!sectionSpots?.length;
  const secSpot = sectionMode
    ? (sectionSpots!.find((s) => s.spotId === buildSpot) ?? sectionSpots![0])
    : null;
  const heldBunkers = beachhead.bunkers.filter(
    (b) =>
      b.controller?.colonyId === viewerColonyId ||
      b.garrison?.owner?.colonyId === viewerColonyId ||
      b.conversion?.by?.colonyId === viewerColonyId,
  );
  const spot = heldBunkers.find((b) => b.id === buildSpot) ?? heldBunkers[0] ?? null;
  const inventory = packState ? packInventory(packState) : [];
  const kind = buildKind && inventory.some((p) => p.kind === buildKind) ? buildKind : (inventory[0]?.kind ?? null);
  const spec = kind ? TURRETS[kind as keyof typeof TURRETS] : undefined;
  const gateSpotId = sectionMode ? secSpot?.spotId : freePlacement ? (freeSpotId ?? "free") : spot?.id;
  const gateReady = sectionMode ? !!secSpot : freePlacement ? !!freePos : !!spot;
  const gate =
    packState && kind && gateReady && gateSpotId
      ? deployGate(packState, defenseLevel, {
          kind,
          spotId: gateSpotId,
          chair: "ground",
        })
      : null;
  const building = (packState?.fielded ?? []).filter((f) => f.status === "building");
  // Pack turrets standing on THIS ground (either state) — the
  // dismantle list reads only its own field, never another front's.
  const standingHere = (packState?.fielded ?? []).filter((f) =>
    sectionMode
      ? sectionSpots!.some((s) => s.spotId === f.spotId)
      : beachhead.bunkers.some((b) => b.id === f.spotId),
  );
  const nowMs = Date.now();
  return (
    <GroundPanel
      title={`🔨 ${buildMode ? t("ground.build.modeTitle", "Build mode — the whole palette") : t("ground.build.title", "Build — turret packs")}`}
      testid="ground-build-window"
      defaultTop={72}
      onClose={onClose}
    >
      {/* THE REFUSAL IS DEAD (owner ruling, Nov 14 2026): this panel
          once replaced itself with "You hold no bunker on this
          beachhead — turrets deploy only on ground you hold" when
          the player held nothing here. The gate is struck — the
          panel always stands; a ground with no held bunker offers
          free placement (the pages wire it), and supply governs the
          firing, never the building. */}
        <>
          <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{t("ground.build.spot", "The spot")}</p>
          {sectionMode ? (
            <div className="mt-1 flex flex-wrap gap-1.5" data-testid="ground-build-section-spots">
              {sectionSpots!.map((s) => {
                const active = secSpot?.spotId === s.spotId;
                return (
                  <button key={s.spotId} type="button" data-testid={`ground-build-spot-${s.spotId}`}
                    onClick={() => { sound.click(); onSpot(s.spotId); }}
                    className={`flex min-h-[48px] items-center rounded-lg border px-2.5 text-[13px] font-semibold ${active ? "border-amber-300/60 bg-amber-400/20 text-amber-50" : "border-white/20 text-white/85"}`}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          ) : freePlacement ? (
            <div data-testid="ground-build-freepos">
              <p className="text-[13px] text-white/85">
                {freePos
                  ? t("ground.build.freePos", "Chosen ground: {x}, {z} — the amber ring stands there. Nudge it to the ground you want.", { x: freePos.x, z: freePos.z })
                  : t("ground.build.freePosNone", "No ground chosen yet.")}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {([
                  { label: "← West", dx: -10, dz: 0 },
                  { label: "East →", dx: 10, dz: 0 },
                  { label: "↑ Shore", dx: 0, dz: -10 },
                  { label: "Rear ↓", dx: 0, dz: 10 },
                ] as const).map((n) => (
                  <button key={n.label} type="button" data-testid={`ground-build-nudge-${n.dx}-${n.dz}`}
                    onClick={() => {
                      sound.click();
                      if (freePos && onFreePos) {
                        // OPEN BORDERS (Nov 9 2026): the chosen ground
                        // answers the world's rim, not the tile — a
                        // pack may be placed out in the country where
                        // the machine stands (the deploy judge still
                        // rules the placement itself). THE WRAP (Nov 10
                        // 2026): the nudge wraps around the world like
                        // every other step.
                        onFreePos(wrapScenePoint({ x: freePos.x + n.dx, z: freePos.z + n.dz }));
                      }
                    }}
                    className="flex min-h-[48px] items-center rounded-lg border border-white/20 px-2.5 text-[13px] font-semibold text-white/85">
                    {n.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {heldBunkers.map((b) => {
              const mounts = turretMountState(b.size ?? "outpost", b.emplaced ?? []);
              const active = spot?.id === b.id;
              return (
                <button key={b.id} type="button" data-testid={`ground-build-spot-${b.id}`}
                  onClick={() => { sound.click(); onSpot(b.id); }}
                  className={`flex min-h-[48px] flex-col items-start justify-center rounded-lg border px-2.5 text-left ${active ? "border-amber-300/60 bg-amber-400/20 text-amber-50" : "border-white/20 text-white/85"}`}>
                  <span className="text-[13px] font-semibold">{b.id}</span>
                  <span className="text-[11px] opacity-75">{t("beachhead.mountsLine", "Mounts: {used} / {max} taken", { used: mounts.used, max: mounts.max })}</span>
                </button>
              );
            })}
          </div>
          )}
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-white/60">{t("ground.build.pack", "The pack")}</p>
          {inventory.length === 0 ? (
            <p className="mt-1 text-[13px] text-white/70">{t("ground.build.noPacks", "No turret packs in inventory — packs are built in the Armory, then carried to ground like this.")}</p>
          ) : (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {inventory.map((p) => (
                <button key={p.kind} type="button" data-testid={`ground-build-kind-${p.kind}`}
                  onClick={() => { sound.click(); onKind(p.kind); }}
                  className={`flex min-h-[48px] items-center rounded-lg border px-2.5 text-[13px] font-semibold ${kind === p.kind ? "border-amber-300/60 bg-amber-400/20 text-amber-50" : "border-white/20 text-white/85"}`}>
                  <img src={turretPaintingUrl(p.kind)} alt={TURRETS[p.kind as keyof typeof TURRETS]?.name ?? p.kind} className="mr-1.5 h-9 w-9 shrink-0 rounded border border-white/20 object-cover" />
                  {TURRETS[p.kind as keyof typeof TURRETS]?.name ?? p.kind} ×{p.count}
                </button>
              ))}
            </div>
          )}
          {kind && spec && packState && gateReady && (
            <div className="mt-3 rounded-lg border border-white/15 bg-white/5 p-2.5 text-[13px] leading-snug text-white/85" data-testid="ground-build-ledger">
              <div className="mb-2 flex items-center gap-2.5">
                <img src={turretPaintingUrl(kind)} alt={spec.name} className="h-14 w-14 shrink-0 rounded border border-white/20 object-cover" />
                <p className="text-sm font-bold text-white">{spec.name}</p>
              </div>
              <p>{t("ground.build.haveLine", "HAVE: {n} {name} pack(s)", { n: packCount(packState, kind), name: spec.name })}</p>
              <p>{t("ground.build.spendLine", "DEPLOY SPENDS: 1 pack · LEFT AFTER: {n}", { n: packCount(packState, kind) - 1 })}</p>
              <p>{t("ground.build.clockLine", "Build clock: 30 seconds flat — silent and unfed while it stands up, and two hits while it builds will junk it")}</p>
              <p>{t("ground.build.reachLine", "Reach: {miles} miles", { miles: (spec.rangeM / 1609.34).toFixed(spec.rangeM >= 1609 ? 1 : 2) })}</p>
              <p className="text-white/55">{t("ground.build.ghostLine", "The amber ring in the world is the spot; the wide ring is its reach — a guide, not a promise.")}</p>
            </div>
          )}
          {gate && !gate.ok && (
            <p className="mt-2 text-[13px] font-medium text-red-300" data-testid="ground-build-gate">{gate.error}</p>
          )}
          {sectionMode ? (
            <button type="button" data-testid="ground-build-deploy"
              disabled={!onDeploySectionPack || !gate?.ok || !kind || !secSpot}
              onClick={() => { if (kind && secSpot) { sound.click(); onDeploySectionPack?.(kind, secSpot.spotId); } }}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-orange-300/50 bg-orange-900/70 text-sm font-bold text-orange-50 disabled:opacity-50">
              {t("ground.build.deploy", "Deploy the pack here")}
            </button>
          ) : freePlacement ? (
            <button type="button" data-testid="ground-build-deploy"
              disabled={!onDeployPackAt || !gate?.ok || !kind || !freePos}
              onClick={() => { if (kind && freePos) { sound.click(); onDeployPackAt?.(kind, freePos.x, freePos.z); } }}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-orange-300/50 bg-orange-900/70 text-sm font-bold text-orange-50 disabled:opacity-50">
              {t("ground.build.deployFree", "Plant the pack on this ground")}
            </button>
          ) : (
            <button type="button" data-testid="ground-build-deploy"
              disabled={!onDeployPack || !gate?.ok || !kind || !spot}
              onClick={() => { if (kind && spot) { sound.click(); onDeployPack?.(kind, spot.id); } }}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-orange-300/50 bg-orange-900/70 text-sm font-bold text-orange-50 disabled:opacity-50">
              {t("ground.build.deploy", "Deploy the pack here")}
            </button>
          )}
          {building.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{t("ground.build.building", "Under construction")}</p>
              {building.map((f) => (
                <div key={f.id} className="mt-1.5">
                  <p className="text-[13px] text-white/85">
                    {TURRETS[f.kind as keyof typeof TURRETS]?.name ?? f.kind} · {f.spotId}
                  </p>
                  <div className="mt-0.5 h-2 overflow-hidden rounded bg-white/15">
                    <div className="h-full bg-amber-400" style={{ width: `${Math.round(turretBuildProgress(f, nowMs) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {onDismantlePack && standingHere.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{t("ground.build.standing", "Standing on this ground")}</p>
              {standingHere.map((f) => (
                <div key={f.id} className="mt-1.5 flex items-center gap-2">
                  <p className="min-w-0 flex-1 text-[13px] text-white/85">
                    {TURRETS[f.kind as keyof typeof TURRETS]?.name ?? f.kind} · {f.spotId}
                    {f.status === "building" ? ` · ${Math.round(turretBuildProgress(f, nowMs) * 100)}%` : ""}
                  </p>
                  <button
                    type="button"
                    data-testid={`ground-build-takeoff-${f.id}`}
                    onClick={() => { sound.click(); onDismantlePack(f.id); }}
                    className="flex min-h-[44px] flex-none items-center justify-center rounded-lg border border-white/25 bg-black/50 px-2.5 text-[13px] font-semibold text-white"
                  >
                    ⬇ {t("defense.takeOff", "Take off — pack back")}
                  </button>
                </div>
              ))}
            </div>
          )}
          {/* THE STAGING POST (owner, Nov 14 2026): the light
              foothold — plant it where you stand on foreign ground.
              A supply cache that feeds your turrets in reach, a
              waypoint on the standing book, an anchor a rally or a
              return crossing can land on. Ledger first, one fact
              per line; the doors stay standing in every state. */}
          {onPlantStagingPost && (
            <div className="mt-4 border-t border-white/10 pt-3" data-testid="ground-build-staging">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/60">🚩 {t("staging.title", "Staging post")}</p>
              {(() => {
                const post = (stagingPosts ?? [])[0] ?? null;
                const have = Math.floor(homeSupplies ?? 0);
                if (!post) {
                  const short = Math.max(0, STAGING_POST_PLANT_COST_SUPPLIES - have);
                  return (
                    <div className="mt-1.5 text-[13px] leading-snug text-white/85">
                      <p>{t("staging.blurb", "A light foothold where you stand: a supply cache for your turrets in reach, a waypoint on your radar, a place a rally can land on.")}</p>
                      <div className="mt-2 rounded-lg border border-white/15 bg-white/5 p-2.5" data-testid="staging-plant-ledger">
                        <p>{t("staging.needLine", "NEED: {n} supplies", { n: STAGING_POST_PLANT_COST_SUPPLIES })}</p>
                        <p>{t("staging.haveLine", "HAVE: {n} in the colony stores", { n: have })}</p>
                        <p>{t("staging.shortLine", "SHORT: {n}", { n: short })}</p>
                      </div>
                      <button
                        type="button"
                        data-testid="staging-plant"
                        disabled={!plantPos || short > 0}
                        onClick={() => { if (plantPos) { sound.click(); onPlantStagingPost(plantPos.x, plantPos.z); } }}
                        className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-emerald-300/50 bg-emerald-900/70 text-sm font-bold text-emerald-50 disabled:opacity-50"
                      >
                        🚩 {t("staging.plant", "Plant the staging post here")}
                      </button>
                      {short > 0 && (
                        <p className="mt-1.5 text-[13px] font-medium text-red-300">{t("staging.plantShort", "The colony stores are short — the post is makeshift, but it is not free.")}</p>
                      )}
                    </div>
                  );
                }
                return (
                  <div className="mt-1.5 text-[13px] leading-snug text-white/85">
                    <div className="rounded-lg border border-white/15 bg-white/5 p-2.5" data-testid="staging-post-ledger">
                      <p>{t("staging.storeLine", "STORE: {n} / {cap} supplies in the post", { n: post.store, cap: STAGING_POST_STORE_CAP })}</p>
                      <p>{t("staging.haveLine", "HAVE: {n} in the colony stores", { n: have })}</p>
                      <p>{t("staging.feedLine", "FEEDS: your turrets planted within {m} m eat from this store", { m: STAGING_POST_FEED_RADIUS_M })}</p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[100, 500].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          data-testid={`staging-stock-${amt}`}
                          disabled={have < amt || post.store + amt > STAGING_POST_STORE_CAP}
                          onClick={() => { sound.click(); onStockStagingPost?.(post.id, amt); }}
                          className="flex min-h-[48px] items-center rounded-lg border border-white/25 bg-black/50 px-3 text-[13px] font-semibold text-white disabled:opacity-50"
                        >
                          {t("staging.stock", "Haul in {n}", { n: amt })}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      data-testid="staging-strike"
                      onClick={() => { sound.click(); onStrikeStagingPost?.(post.id); }}
                      className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-red-300/40 bg-red-950/60 text-sm font-bold text-red-100"
                    >
                      {t("staging.strike", "Strike the post — its store comes home")}
                    </button>
                    <p className="mt-1.5 text-white/55">{t("staging.strikeNote", "The frame is scrap — the plant cost stays spent. The store comes back whole.")}</p>
                  </div>
                );
              })()}
            </div>
          )}
          {/* BUILD MODE — THE DOORS (owner, Nov 26 2026): the full
              palette stands only in the survey stand, and doors
              are built ONLY here — never out on the ground. The
              spot is picked on the radar glass (the planning
              surface); PLACE stands once a spot is chosen and
              waits while he re-picks — the waiting-execute shape.
              The cap states NEED/HAVE plainly and the strike list
              stands beside the make (THE UNDO RULE). */}
          {buildMode && (
            <div className="mt-4 border-t border-white/10 pt-3" data-testid="ground-build-doors">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
                🚪 {t("ground.build.doorsTitle", "Doors — your crossings to this stand")}
              </p>
              <p className="mt-1 text-[13px] text-white/75">
                {t("ground.build.doorsCount", "Standing: {have} of {max}", { have: (doors ?? []).length, max: MAX_GROUND_DOORS })}
              </p>
              {(doors ?? []).map((d) => (
                <div key={d.id} className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[13px] text-white/85">🚪 {d.name}</span>
                  <button
                    type="button"
                    data-testid="ground-door-strike"
                    onClick={() => { sound.click(); onStrikeDoor?.(d.id); }}
                    className="rounded-md border border-red-300/40 bg-red-950/60 px-2 py-1 text-[12px] font-semibold text-red-100"
                  >
                    {t("ground.build.doorsStrike", "Take down")}
                  </button>
                </div>
              ))}
              {(doors ?? []).length >= MAX_GROUND_DOORS ? (
                <p className="mt-2 text-[13px] text-amber-100/85">
                  {t("ground.build.doorsCap", "Four doors stand — that is a door per side. Take one down to place another.")}
                </p>
              ) : doorArm ? (
                <div className="mt-2">
                  <p className="text-[13px] text-white/75">
                    {doorSpot
                      ? t("ground.build.doorsSpot", "Spot set — {x}, {z}. Tap the radar again to move it.", { x: Math.round(doorSpot.x), z: Math.round(doorSpot.z) })
                      : t("ground.build.doorsArmedHint", "Tap the radar to set the door's spot — anywhere in your section.")}
                  </p>
                  <div className="mt-2 flex gap-2">
                    {doorSpot && (
                      <button
                        type="button"
                        data-testid="ground-door-place"
                        onClick={() => { sound.click(); onPlaceDoor?.(); }}
                        className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-amber-200/50 bg-amber-950/70 text-sm font-bold text-amber-100"
                      >
                        🚪 {t("ground.build.doorsPlace", "Build the door here")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { sound.click(); onDoorArmChange?.(false); }}
                      className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-sm font-semibold text-white/85"
                    >
                      {t("ground.build.doorsCancel", "Not now")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="ground-door-arm"
                  onClick={() => { sound.click(); onDoorArmChange?.(true); }}
                  className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg border border-amber-200/50 bg-amber-950/70 text-sm font-bold text-amber-100"
                >
                  🚪 {t("ground.build.doorsArm", "Place a new door")}
                </button>
              )}
              {/* THE BUNKER ROW — its seam named, never faked
                  (build-anywhere ruling, Nov 26 2026): bunkers
                  become placeable when the bunker law lands in
                  this build; until then the palette says so. */}
              <p className="mt-3 border-t border-white/10 pt-2 text-[12px] text-white/55">
                {t("ground.build.bunkersSeam", "Bunkers: placing and moving bunkers rides the bunker law when it lands in this build — until then, turret packs deploy at the bunkers standing.")}
              </p>
            </div>
          )}
        </>
    </GroundPanel>
  );
}

/** FIELDED PACK TURRET BOXES — the ONE construction of a planted
 *  pack turret's scene box, read by the entry scene build AND by
 *  the mid-session sync below (Nov 14 2026): a turret fielded while
 *  the player stands on the ground must stand in the same session,
 *  so its box is derived from the live pack book on demand, never
 *  only from the book as it stood at entry. `now` is the build
 *  clock's judge: progress is stamped live (1 = fully risen), so a
 *  gun whose thirty seconds are up stamps no scaffold. */
function fieldedPackBoxes(
  packState: TurretPackState | null,
  beachhead: Beachhead,
  now: number,
  feedSources?: readonly FeedSource[],
  ownSpotIds?: ReadonlySet<string>,
): GroundBox[] {
  const boxes: GroundBox[] = [];
  // FREE-PLACED GUNS (Nov 4 2026): a pack planted on open terrain
  // stands at its OWN ground position (the record's groundPos) —
  // the rise, the valley mouth, wherever the commander put it —
  // not on the bunker line. Its spotId still names its feed (the
  // home bunker's depot / the place's kitty); the box carries the
  // bunker's id when the spot IS a bunker, so the pedestal reads
  // stay the judge's.
  for (const f of packState?.fielded ?? []) {
    if (!f.groundPos) continue;
    // EXTRA FEED (Nov 14 2026 staging posts; Nov 15 2026 supply
    // turrets): a free-placed gun whose spot is NO bunker on this
    // beachhead (the bare-foreign-ground case — its spot names a
    // feed this ground doesn't hold) eats from an extra feed source
    // in reach instead: the NEAREST source within its own reach —
    // a staging post or a live Supply Turret, nearest-first across
    // kinds (game/supply-feed.ts nearestFeedKey, the one assignment
    // the card's working read also uses) — lends the box its feed
    // key, and the fight's ledgers strike from that source's store.
    // A bunker spot always wins — the standing feed law is
    // untouched where a bunker stands. The gun must stand on THIS
    // ground to eat here (ownSpotIds names this ground's own spots
    // — its ground id, its free-placement spot): a gun planted on
    // another ground never eats from this ground's sources.
    let feedKey: string | undefined = beachhead.bunkers.some((b) => b.id === f.spotId) ? f.spotId : undefined;
    if (!feedKey && feedSources && (!ownSpotIds || ownSpotIds.has(f.spotId))) {
      feedKey = nearestFeedKey(f.groundPos.x, f.groundPos.z, feedSources) ?? undefined;
    }
    boxes.push({
      id: `gp-${f.id}`,
      kind: "turret",
      cx: f.groundPos.x,
      cz: f.groundPos.z,
      hw: 0.85,
      hd: 0.85,
      height: 2.0,
      // TURRET DEATH (parity with the spot row below, raid kit
      // Nov 12 2026): a wrecked pack turret stands as its ruin,
      // and the box carries its record id so a fight kill can
      // report home — the free-placed row shipped without all
      // three, so its kills were unreportable and its wreck
      // entered every fight at full hull.
      tex: turretTexFor(f.kind, fieldedWrecked(f)),
      bunkerId: feedKey,
      kitKind: f.kind,
      fieldedId: f.id,
      wrecked: fieldedWrecked(f),
      buildProgress: f.status === "building" ? turretBuildProgress(f, now) : undefined,
    });
  }
  const bySpot = new Map<string, FieldedTurret[]>();
  for (const f of packState?.fielded ?? []) {
    if (f.groundPos) continue; // free-placed — drawn at its own ground above
    const arr = bySpot.get(f.spotId) ?? [];
    arr.push(f);
    bySpot.set(f.spotId, arr);
  }
  for (const b of beachhead.bunkers) {
    const list = bySpot.get(b.id);
    if (!list || list.length === 0) continue;
    const c = normToMeters(b.x, b.y);
    list.forEach((f, j) => {
      boxes.push({
        id: `gp-${f.id}`,
        kind: "turret",
        cx: c.x + (j - (list.length - 1) / 2) * 3.2,
        cz: c.z - 9.5,
        hw: 0.85,
        hd: 0.85,
        height: 2.0,
        // TURRET DEATH: a wrecked pack turret stands as its ruin.
        tex: turretTexFor(f.kind, fieldedWrecked(f)),
        bunkerId: b.id,
        kitKind: f.kind,
        fieldedId: f.id,
        wrecked: fieldedWrecked(f),
        // THE BUILDING READ (raid kit, Nov 12 2026): the spot row
        // never stamped progress, so a spot-placed pack turret
        // still building entered the fight judge as finished
        // steel — the two-hit junk law could not see it.
        buildProgress: f.status === "building" ? turretBuildProgress(f, now) : undefined,
      });
    });
  }
  return boxes;
}

/** STAGING POST BOXES (Nov 14 2026): a planted post stands on the
 *  ground as a real box — the forward-base precedent (kind "bunker",
 *  plated as the player's own work, NO bunkerId: it is not a feed or
 *  garrison bunker, and the radar's bare-ground structure marks read
 *  kind "bunker" boxes, so the post stands on the disc by the same
 *  read). One construction, read by the entry build and the
 *  mid-session sync alike. */
function stagingPostBoxes(posts: readonly StagingPost[] | null | undefined): GroundBox[] {
  return (posts ?? []).map((p) => ({
    id: `sp-box-${p.id}`,
    kind: "bunker" as const,
    cx: p.x,
    cz: p.z,
    hw: 3,
    hd: 3,
    height: 2.6,
    tex: TEX.bunkerMine,
    holder: "mine" as const,
  }));
}

export default function GroundView({
  beachhead,
  viewerColonyId,
  holderRelationOf,
  planetStitch,
  session,
  forwardBases,
  onForwardBaseDoor,
  onExit,
  heroId,
  downVenue,
  homeSupplies,
  homeGas,
  onBaseShip,
  onStockBunker,
  onFeedBunker,
  fieldPackSupplies,
  onFieldPackLoad,
  onFieldPackUnload,
  packState,
  defenseLevel,
  onDeployPack,
  onDismantlePack,
  onTurretDown,
  onDeployPackAt,
  freePlacement,
  freeSpotId,
  enableVehicles,
  pilotLevel,
  hasShip,
  shipArt,
  shipLabel,
  shipClass,
  orbitalLvl,
  gravimetricLvl,
  scanEngineerLvl,
  beltToken,
  rallyCheckIn,
  battlesLive,
  ralliesLive,
  rallyCalling,
  onLandVictorRock,
  beltLedger,
  onVehicleDeployPack,
  vehicleFits,
  vehicleMachines,
  siteExtractors,
  siteDeposits,
  onPlantExtractor,
  sectionSpots,
  onDeploySectionPack,
  siteTurrets,
  onPilotXp,
  onVehicleMachines,
  onPresenceStand,
  waypoints,
  onWaypoints,
  stagingPosts,
  onPlantStagingPost,
  onStockStagingPost,
  onStrikeStagingPost,
  onStockSupplyTurret,
  onSupplyFeedDry,
  homeWaypoint,
  onFlyHome,
  resumePose,
  boardIntent,
  onBoardIntentSettled,
  machineRace,
  buggyAboardShip,
  onRecoveryVerb,
  bannerArt,
  trimId,
  homeBanner,
  modifierParts,
}: {
  beachhead: Beachhead;
  viewerColonyId: string;
  /** The continuity holder, owned by the wide view (see
   *  GroundSession). Optional: without one the ground behaves as it
   *  always did — fresh on every entry. */
  session?: GroundSession | null;
  /** DIPLOMACY (Nov 9 2026): the viewer's relation to a foreign
   *  bunker holder, from the stance book — holderOf paints "aligned"
   *  (purple) and "enemy" (red) holders with it, on the scene's faces
   *  and on the radar disc alike (THE COLOR LAW). Optional: grounds
   *  whose holders are never foreign commanders pass nothing. */
  holderRelationOf?: (owner: ControllerRef) => "aligned" | "enemy" | "neutral" | undefined;
  /** THE PLANET STITCH (Nov 20 2026 — Hans: "start stitching the
   *  whole planet together"): the world's colonies + this ground's
   *  anchor section. When present (the home ground only), the ground
   *  stands every colony within a section's ring ON ITS OWN SECTION
   *  as the hero travels — board at home, fly sections away, arrive
   *  at a neighbour's standing ground, no page change
   *  (game/ground/planet-stitch.ts). Optional: every other ground
   *  behaves exactly as it always did. */
  planetStitch?: {
    anchorSection: SectionRef;
    colonies: GroundColonyRead[];
    worldId: string;
  };
  /** FORWARD BASES standing on this beachhead (Hans, Oct 26 2026):
   *  each becomes a real box on the ground — it blocks movement and
   *  sight, its staged troops stand at its shore face, and its door
   *  (the shore face, the Ground Door Law) opens the base window via
   *  onForwardBaseDoor. Optional: no bases, no change. */
  forwardBases?: ForwardBaseSite[];
  onForwardBaseDoor?: (siteId: string) => void;
  onExit: (report?: GroundExitReport) => void;
  /** GROUND FIX WAVE (owner's walk, Oct 27 2026): the hero whose body
   *  the player wears on this ground — the Beachhead post's escort
   *  (state.escortAssignments.beachhead). His painted skin (front AND
   *  back, hero-skins.ts) stands on the figure seam when he has one;
   *  a hero without body art keeps the procedural figure. */
  heroId?: string | null;
  /** DOWN ACCRUAL (Nov 9 2026): the venue this ground's judged falls
   *  are reported under. Only a beachhead can ever pay a kill rank
   *  (the kill-ranks location lock), so only the Beachhead host names
   *  it; every other ground leaves the default "other" — its falls
   *  still count in the Hunter Book, which is not venue-locked. */
  downVenue?: JudgedDownVenue;
  /** Home stores' supply count — the command panel's launch ledger
   *  reads it (what a run costs, what home holds after). */
  homeSupplies?: number;
  /** Home stores' vehicle fuel (the gas ledger) — the supply
   *  count's vehicle seat reads it. Ground driving burns none of
   *  it today (expeditions debit it); the chip shows the honest
   *  stores number, never an invented burn. */
  homeGas?: number;
  /** The supply-ship door, wired by the wide view to the same server
   *  verbs ForwardBasePanel calls (assign / load / mode / launch —
   *  `data.launch` routes the launch verb). The control lives where
   *  the need is: on the ground, at the command center. */
  onBaseShip?: (siteId: string, data: Record<string, unknown>, label: string) => void;
  /** Stock a held bunker's depot from home stores (the beachhead
   *  "stock" verb) — supplies moved from boots on the ground. */
  onStockBunker?: (bunkerId: string, amount: number) => void;
  /** FEED SUPPLIES (Nov 26 2026): feed a held bunker's depot from
   *  the pack OF RECORD (the beachhead "feed" verb) — the by-hand
   *  door, from boots on the ground. */
  onFeedBunker?: (bunkerId: string, amount: number) => void;
  /** The pack of record's supplies (state.fieldPack) — the feed
   *  door's HAVE line on the ground. */
  fieldPackSupplies?: number;
  /** Load the pack OF RECORD from colony stores (fieldPackFn) —
   *  forwarded to the command panel, which works the verb. */
  onFieldPackLoad?: (amount: number) => void;
  /** Put the pack of record's supplies back into colony stores. */
  onFieldPackUnload?: (amount: number) => void;
  /** The player's turret-pack state (inventory + fielded) — the
   *  ground build door reads it; deployment itself rides
   *  onDeployPack to the shared both-chairs verb. */
  packState?: TurretPackState | null;
  /** Defense Systems level — the pack gates read it. */
  defenseLevel?: number;
  /** Deploy one owned pack onto a held bunker FROM THE GROUND chair
   *  (turretPackDeployFn, chair "ground" — same gates, same clock as
   *  the bench). */
  onDeployPack?: (kind: string, bunkerId: string) => void;
  /** Dismantle one fielded pack turret standing on THIS ground — the
   *  pack returns to inventory whole (turretPackDismantleFn, the
   *  record-only verb). Optional: the beachhead's wide view owns
   *  dismantle through its turret card and does not pass this; the
   *  home ground has no wide view, so its page passes it and the build
   *  panel's standing-guns list gains the Take off door — the
   *  placement law (dismantle = pack back) holds on both grounds.
   *  TURRET HANDLING (owner, Nov 4 2026): the same prop is also the
   *  ground door of the one turret card — dismantling a standing
   *  turret the commander is STANDING AT (TurretCard.tsx) rides this
   *  same verb; absent = the card reads but cannot dismantle
   *  (canDismantle false — the button stays, disabled). */
  onDismantlePack?: (turretId: string) => void;
  /** TURRET DEATH (Nov 3 2026): a turret died in this ground fight —
   *  the wide view stamps the wreck onto its record (kit index on
   *  its bunker, or the fielded pack id) so the death persists in
   *  the save. Fired once per turret, at the moment it falls. */
  onTurretDown?: (ref: { bunkerId: string; kitIndex: number } | { fieldedId: string }) => void;
  /** FREE PLACEMENT (owner, Nov 4 2026): on ground that never had
   *  slots (a sub colony's section, the colony's section), plant a
   *  pack at the commander's CHOSEN ground position (x, z in the
   *  tile frame) — the build panel's spot becomes a position, ghost
   *  and all. Rides the place's own deploy verb server-side. */
  onDeployPackAt?: (kind: string, x: number, z: number) => void;
  /** True when this ground takes free placement (see above). */
  freePlacement?: boolean;
  /** The place's spot id for the free-placement gate reads. */
  freeSpotId?: string;
  /** VEHICLES (owner, Nov 4–5 2026): the Doom Buggy + the player's own
   *  ship, drivable/flyable on this ground. Hosts opt in per ground
   *  (the home section first); absent = the ground behaves exactly as
   *  it always has. The judges live in game/ground/vehicles.ts and
   *  game/ground/ship-flight.ts; this view only drives and renders. */
  enableVehicles?: boolean;
  /** The pilot hero's SHIP-SKILLS level (game/pilot-skills.ts — the
   *  host reads pilotLevelOf for the hero this ground wears). The
   *  flight model scales handling/gunnery/pace by it: the pilot
   *  clause, wired. Absent = L1 baseline. */
  pilotLevel?: number;
  /** The player owns a ship that can be flown from this ground. */
  hasShip?: boolean;
  /** The ship's painted art path (worldmap shipArtUrl for the ship's
   *  race/class) — the flight sprite. */
  shipArt?: string | null;
  /** The ship's name for the panel (shipName). */
  shipLabel?: string;
  /** The flown hull's MANUFACTURED CLASS (space chapter: the roster
   *  is the fleet — the hold she fills at a belt is this class's
   *  SHIP_LOOT_CAP). Hosts pass the same first-ready ship whose art
   *  and name they pass. Absent = scout's hold (the smallest honest
   *  default: never claim a fatcat's belly for an unnamed hull). */
  shipClass?: ShipClass;
  /** The colony's ORBITAL research level (research.ts orbitalLevel
   *  off techsResearched, read by the host like SiteGroundPage reads
   *  extractionLevel) — the belt judge's pull/hold gains ride it.
   *  Absent = 0 (an unresearched colony cuts at base rates). */
  orbitalLvl?: number;
  /** The colony's GRAVIMETRIC TRAINING level (research.ts
   *  gravimetricLevel off techsResearched, read by the host — the
   *  orbitalLvl pattern): the sector scan's training gate. Below 1
   *  there is no scan (the door stands and speaks the gate); the
   *  level sets the scan's reach off sector-scan's one table; at 3
   *  (with the engineer leg) wormholes can be read. Absent = 0 —
   *  the gate face, never a silent scan. */
  gravimetricLvl?: number;
  /** The scanning ship's ENGINEER level (mech-skills mechLevelOf
   *  off the hero seated at the ship's engineer station, read by
   *  the host): the wormhole read's crew leg — wormhole contacts
   *  appear only when this stands at 3+ beside Gravimetrics 3.
   *  Absent = 0. */
  scanEngineerLvl?: number;
  /** The colony token for the belt UNLOAD call (api beltUnloadFn) —
   *  fired by the belt stand when the player leaves a belt carrying
   *  ore. Absent = no unload wiring on this ground (the hold stays
   *  aboard, honestly un-credited, and the note says so). */
  beltToken?: string;
  /** THE MUSTER CHECK-IN CHIP (rally finish, Nov 12 2026): present
   *  when the host's own state says this player has pledged a muster
   *  rally whose muster point stands on THIS ground and their saved
   *  stand is already within arrival reach of it — the host judges
   *  with the server's own standWithin, so the chip never offers a
   *  check-in the server would refuse. The tap posts
   *  rallyMusterArriveFn with the belt token (the ground's standing
   *  colony link). Absent = no chip. The chip is action chrome: it
   *  stands down with the hot switch like everything else that is
   *  not the radar, the stick, the fire button or the supply count. */
  rallyCheckIn?: { rallyId: string; rallyName: string; musterLabel: string } | null;
  /** THE BATTLES DOOR'S TRUTH (owner 2026-11-12): how many of the
   *  player's battles are live right now, from the host's GameState
   *  (the same count the Battles window and the shell's floating
   *  button read). 0/absent = no battle going — the door stands
   *  quiet; >0 = it wears the battle-going skin and flashes. The
   *  ground itself derives nothing: hosts pass their state's count. */
  battlesLive?: number;
  /** THE RALLIES DOOR'S TRUTH (owner 2026-11-20): how many rallies
   *  stand for the player, and whether one is being called that he
   *  has not joined — both derived by the host from the same rows
   *  the Rallies window lists (game/rallies-window.ts), exactly the
   *  Battles door's discipline. Absent = no rally truth on this
   *  ground: the door stands quiet with a zero count. */
  ralliesLive?: number;
  rallyCalling?: boolean;
  /** SPACE FOLLOW-ONS (Nov 9 2026): the belt stand's LAND door —
   *  when the host provides it, landing on a Victor rock opens the
   *  rock's own ground scene (RockGroundPage) instead of standing
   *  the session note. Hosts without it keep the chapter's honest
   *  stand (the record + the note). */
  onLandVictorRock?: (rock: SpaceRock) => void;
  /** The persisted belt ledger read (api beltLedgerFn), fetched by
   *  the host: seeds the session's rock lives (a rock another
   *  session worked reads worked, not fresh) and names Victor
   *  claims in the stand. Absent = the chapter's session-only read. */
  beltLedger?: BeltLedgerRead | null;
  /** The buggy's pack drop: the host spends the pack through its
   *  own deploy verb (the one consumption point) at the buggy's
   *  wheels. Kept apart from onDeployPackAt so the build panel's
   *  placement mode never changes under it. Grounds whose law is
   *  plots map the wheels to the nearest plot; free-placement
   *  grounds take the exact spot. */
  onVehicleDeployPack?: (kind: TurretKind, x: number, z: number) => void;
  /** SCENE JOINERY (Nov 6 2026): the colony's vehicle-fit record
   *  holder — the same record the Loadout desk and the fitting
   *  window edit (the host's GameState satisfies the holder). A
   *  machine spawning on this ground is dressed FROM this record
   *  (applyBuggyFit / applyShipFit at the spawn), and a record
   *  change while the machines stand re-dresses them in place:
   *  desk fit == field fit == spawned fit, one truth. Absent =
   *  machines spawn bare, exactly as before. */
  vehicleFits?: VehicleFitHolder | null;
  /** VEHICLE PERSISTENCE (Nov 6 2026): the colony's parked-machine
   *  record (GameState.vehicleMachines) — machines left on THIS
   *  ground restore where they stood instead of re-parking by the
   *  door, dressed by the same fit application as a fresh spawn.
   *  Absent = door park, exactly as before. */
  vehicleMachines?: VehicleMachinesState | null;
  /** SITE EXTRACTORS (Site Build Phase 2): the colony's planted
   *  extractors standing on THIS ground, with their live states —
   *  the view draws them as painted billboards over their deposits
   *  (extractor-art.ts). Absent = no machines stand here. */
  siteExtractors?: ReadonlyArray<{ x: number; z: number; status: ExtractorStatus }> | null;
  /** SITE PLANTING (Site Build Phase 2): this ground's deposits with
   *  their claimed flags — the ground offers the plant prompt while
   *  the hero stands at an unclaimed deposit (in person, like the
   *  door's step), and the tap calls back with the hero's own pose
   *  for the server verb's range check. */
  siteDeposits?: ReadonlyArray<{ idx: number; x: number; z: number; claimed: boolean }> | null;
  onPlantExtractor?: ((depositIdx: number, x: number, z: number) => void) | null;
  /** SITE TURRETS (Site Build Phase 3): this section's deposit spots
   *  for the Build panel (each carries its section spotId), the
   *  deploy callback riding the section verb, and the colony's
   *  standing section turrets for the frame loop — drawn from the
   *  turret skins at their deposits. Absent = not site ground. */
  sectionSpots?: { spotId: string; label: string }[];
  onDeploySectionPack?: (kind: string, spotId: string) => void;
  siteTurrets?: ReadonlyArray<{ x: number; z: number; kind: string; status: string }> | null;
  /** The record's way home: the host posts the standing machines
   *  through vehicleMachinesSyncFn (quietly — a heartbeat, not an
   *  action). The view calls it when the machines' truth changes:
   *  transitions at once, plain movement within a few seconds, and
   *  once more as the view unmounts. Absent = nothing persists. */
  onVehicleMachines?: ((machines: VehicleMachinesState) => void) | null;
  /** BUGGY LOAD (Nov 14 2026): the recovery book says the buggy rides
   *  ABOARD the command ship. While it stands, this ground holds NO
   *  buggy: none spawns (no factory phantom at the door park), a live
   *  one despawns the frame the load lands, and the machines sync
   *  writes buggy: null so no flush resurrects her. Absent/false =
   *  the ground behaves as it always did. */
  buggyAboardShip?: boolean;
  /** BUGGY LOAD (Nov 14 2026): the recovery verbs, hosted — the
   *  ground's standing LOAD / UNLOAD prompt fires "load-buggy" /
   *  "unload-buggy" through the host's recoveryVerbFn call and speaks
   *  the result at the ground (the receipt). Resolves the server's
   *  own verdict ({ok, error}) or null when the call never landed.
   *  Absent = the ground prompt never stands. */
  onRecoveryVerb?: ((verb: "load-buggy" | "unload-buggy") => Promise<{ ok: boolean; error?: string } | null>) | null;
  /** PRESENCE (owner Nov 8 2026; game/presence.ts): the avatar's
   *  stand, reported home through presenceStandFn on the machines
   *  sync's cadence — where the hero stands on THIS ground, so he
   *  stays standing when the player leaves (attention, logout, a
   *  dead tab alike) and the return lands on the spot. A null report
   *  is the door's word: he stepped through (or fell) and the body
   *  is off the field. Absent = this ground keeps no stand. */
  onPresenceStand?: ((stand: { groundId: string; groundLabel: string; x: number; z: number; yaw: number } | null) => void) | null;
  /** WAYPOINTS (owner, Nov 9 2026; game/waypoints.ts): this
   *  ground's book of the player's navigation marks, read off the
   *  colony record by the host. The view owns the book while it
   *  stands (sets, renames, the route's advance) and hands every
   *  change back through onWaypoints — the host posts it home
   *  through waypointsSyncFn, the presence record's posture.
   *  Absent = the book starts empty and changes stay in the view
   *  (a ground whose host never wired the record). */
  waypoints?: WaypointBook | null;
  onWaypoints?: ((book: WaypointBook) => void) | null;
  /** STAGING POSTS (owner, Nov 14 2026; game/staging-post.ts): the
   *  player's posts standing on THIS ground, read off the colony
   *  record by the host. The view stands each as a real box (world +
   *  radar), strikes the fight's feed ledgers from a post's store
   *  for the turrets in its reach, and the build panel carries the
   *  plant / stock / strike doors when the host wires the verbs.
   *  Absent = no posts stand here and the panel shows no post row. */
  stagingPosts?: StagingPost[] | null;
  /** Plant a post at the given ground position (the panel's chosen
   *  spot, or the hero's boots) — the server judges the plant
   *  against his recorded stand. */
  onPlantStagingPost?: ((x: number, z: number) => void) | null;
  /** Haul colony supplies into a standing post's store. */
  onStockStagingPost?: ((postId: string, amount: number) => void) | null;
  /** Strike a standing post — its store remainder comes home. */
  onStrikeStagingPost?: ((postId: string) => void) | null;
  /** SUPPLY TURRET FEED (owner-live, Nov 15 2026; game/supply-
   *  feed.ts): haul colony supplies into a fielded Supply Turret's
   *  store — the turret card's Haul-in verb. Absent = the card
   *  shows the turret's working ledger but cannot stock it. */
  onStockSupplyTurret?: ((turretId: string, amount: number) => void) | null;
  /** SUPPLY TURRET FEED (Nov 15 2026): a gun fed by a Supply
   *  Turret stood silent on its dry store in this ground's fight —
   *  the host posts the report home so the colony log tells the
   *  owner. Fired once per turret per ground entry. */
  onSupplyFeedDry?: ((turretId: string) => void) | null;
  /** THE PERMANENT HOME WAYPOINT (owner, Nov 13 2026;
   *  game/solo-flight.ts homeWaypointRead): the synthetic mark that
   *  always stands in the Nav panel — never stored in the book,
   *  never deletable, never capped. The host computes the read for
   *  its ground; the FLY HOME door rides it only where the host
   *  hands onFlyHome (a foreign arrival ground). */
  homeWaypoint?: { id: string; name: string; here: boolean; abroad: boolean } | null;
  onFlyHome?: (() => void) | null;
  /** PRESENCE: the server stand's pose for THIS ground, offered by
   *  the host when a fresh session has no pose of its own — the
   *  return-to-the-spot seed. A held session's pose always wins;
   *  this only speaks for a cold entry (a new session, a fresh
   *  login). Absent/null = spawn at the door, as always. */
  resumePose?: Pose | null;
  /** THE MACHINE DOOR'S INTENT (boarding fix, Nov 23 2026;
   *  game/board-request.ts): the host opened this ground because a
   *  cockpit's GET IN named this machine. On the first frames after
   *  she stands on this ground, the loop walks the hero to her side
   *  (inside her own boarding radius) and fires the SAME mounting
   *  verb the walk-up BOARD door fires — the arrival is placement,
   *  the mounting is the ground's own verb with its gates read
   *  live. Absent = no door named her; the ground behaves exactly
   *  as it always did. */
  boardIntent?: "buggy" | "ship" | null;
  /** The intent settled — seated, answered at her side (wrecked /
   *  down / not standing here), or timed out. The host clears its
   *  held intent on this word so a later plain visit to the ground
   *  never replays a spent boarding. */
  onBoardIntentSettled?: (() => void) | null;
  /** The colony's race id — the machines' POWER ORDER reads it
   *  (game/vehicle-power.ts: the fleet burns fuel first; the Unbound
   *  invert). Absent = the fleet default order. */
  machineRace?: string | null;
  /** PILOT XP (Nov 6 2026): the flight deeds' way home — the view
   *  witnesses the deeds (whole minutes at the stick under a seat,
   *  ship-gun kills, telegraphed touchdowns; game/pilot-skills.ts's
   *  deed ledger keeps the gating) and sends each pilot's settled
   *  batch through awardPilotXpFn, quietly — a heartbeat beside the
   *  machines sync, not an action. The server gate pays ONLY the
   *  hero the ship fit seats. Absent = deeds settle unpaid (the
   *  ledger still settles: a later host never re-pays old minutes). */
  onPilotXp?: ((heroId: string, awards: PilotXpAward[], downs?: JudgedDownFact[]) => void) | null;
  /** SKIN SHOW (owner order Nov 13 2026; built Nov 15 2026): the
   *  colony's EQUIPPED banner painting (game/cosmetic-art.ts is the
   *  seam the host reads). It flies on the buggy's whip antenna on
   *  every ground, and on the home flagpole where homeBanner stands.
   *  Absent = no banner flies here. Looks only, always. */
  bannerArt?: string | null;
  /** SKIN SHOW: the equipped vehicle trim's id — its palette
   *  (game/cosmetic-art.ts TRIM_PALETTES) paints the accent stripe
   *  and lamps on the buggy and the command ship. Absent = no trim. */
  trimId?: string | null;
  /** SKIN SHOW: this ground is the colony's HOME ground — the
   *  flagpole stands beside the command door flying bannerArt.
   *  Only the home host sets it; a banner never poles foreign dirt. */
  homeBanner?: boolean;
  /** MODIFIER LINES (Nov 21 2026, game/modifiers.ts): the colony's
   *  modifier parts, handed down by the host page — the view reads
   *  the fitted lines' effects from this list (gun, machines, hull).
   *  Absent = no parts, every number unbent. */
  modifierParts?: readonly ModifierPart[];
}) {
  const t = useT();
  // Vaskar points at what he names (tutorial, Nov 12 2026): while
  // the Loadout Run's plant step stands, the plant offer carries
  // his light.
  const plantLit = useTutFocus() === "site-plant";
  // FLOAT YIELD (owner law, Nov 2 2026): the ground owns the stick's
  // home, the fire button, the posture stack and the side rail —
  // register as a control surface so standing floats yield. (The
  // wide view around this mount registers too; the registry
  // refcounts, and the float stays yielded until both have left.)
  useRegisterControlSurface("ground");
  const device = useDeviceSettings();
  // THE SETTINGS DOOR'S HOST FLAG (Nov 8 2026): the rail's Settings
  // tab (below) renders only while play.tsx's host stands to answer
  // the request — a button that can do nothing is never shown.
  const settingsHost = useSyncExternalStore(
    subscribeSettingsDoor,
    settingsDoorHostSnapshot,
    settingsDoorHostServerSnapshot,
  );
  // GROUND MODE (Nov 6 2026): while this view stands, the shell's
  // bottom bar / chat dock / FABs stand down (AppShell reads the
  // ground-mode store) and the layout owns the full viewport.
  // THE DOOR-GUIDE REGISTRATION (NO DEATH-DODGE, Nov 6 2026): for
  // exactly this mounted life, the stage chrome's exit taps (the
  // pages' ◀ Return) route here and ANSWER with the way home
  // instead of completing a leave. The exit block below owns the
  // function; this ref carries it across the component's own order.
  const doorGuideKeyRef = useRef<() => void>(() => {});
  useEffect(() => {
    setGroundMode(true);
    const off = registerDoorGuide(() => doorGuideKeyRef.current());
    return () => {
      off();
      setGroundMode(false);
    };
  }, []);
  // THE HOT SWITCH (owner, Nov 6 2026 — "the most important toggle
  // of all"): hudOff drops every piece of ground chrome; the mini
  // radar, the ghosted stick, the fire pad and the supply count
  // survive. Restoring is one tap on the mini radar (or H again).
  const [hudOff, setHudOff] = useState(false);
  const hudOffRef = useRef(false);
  hudOffRef.current = hudOff;
  // THE RAIL MOVES (owner, Nov 6 2026): the side rail drags by its
  // grip, by touch; its home is a pair of viewport fractions on the
  // device record (the joystick's stickHome pattern), restored on
  // every entry and reload. railLive is the in-gesture position.
  const railRef = useRef<HTMLDivElement | null>(null);
  const railDragRef = useRef<{
    px: number;
    py: number;
    x: number;
    y: number;
    rootW: number;
    rootH: number;
  } | null>(null);
  const [railLive, setRailLive] = useState<{ x: number; y: number } | null>(null);
  // THE RETREAT (owner, Nov 8 2026 — the Spoke Law's screen economy
  // + "keep that battle controls down there really small... it's
  // more like a settings button"): the rail's standing presence is
  // ONE small gateway button; the tabs live behind it. The verbs
  // themselves moved into the spokes — this button only carries the
  // doors that remain (panels, optics, settings, the hot switch).
  const [railOpen, setRailOpen] = useState(false);
  // Root-relative, like the panels (see GroundPanel): the rail's
  // home is a fraction OF THE GROUND, rendered as % of the ground —
  // portable between the home ground and a beachhead ground, whose
  // roots sit differently inside their pages.
  const railGripDown = (e: ReactPointerEvent) => {
    const el = railRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const host = el.offsetParent?.getBoundingClientRect();
    railDragRef.current = {
      px: e.clientX,
      py: e.clientY,
      x: r.x - (host ? host.x : 0),
      y: r.y - (host ? host.y : 0),
      rootW: host ? host.width : window.innerWidth,
      rootH: host ? host.height : window.innerHeight,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const railGripMove = (e: ReactPointerEvent) => {
    const d = railDragRef.current;
    const el = railRef.current;
    if (!d || !el) return;
    const r = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(d.rootW - r.width, d.x + (e.clientX - d.px)));
    const y = Math.max(0, Math.min(d.rootH - r.height, d.y + (e.clientY - d.py)));
    setRailLive({ x, y });
  };
  const railGripUp = () => {
    const d = railDragRef.current;
    if (d && railLive) {
      setDeviceRailHome({
        x: railLive.x / Math.max(1, d.rootW),
        y: railLive.y / Math.max(1, d.rootH),
      });
    }
    railDragRef.current = null;
    setRailLive(null);
  };
  // THE STRANDED-RAIL RESCUE (ground-art-fix, Nov 8 2026 — Leg D):
  // the drag clamps against the root it drags on, but a home stored
  // as fractions can still strand the rail when the root SHRINKS —
  // a home dragged low on the tablet's tall screen restores on the
  // phone's shorter one with the rail's body below the fold (a used
  // record measured 26 of its 372 px on screen: his controls, gone).
  // The applied home is clamped by the rail's measured size against
  // the current root, so the whole rail always stands on the glass.
  const [railBox, setRailBox] = useState<{
    w: number;
    h: number;
    rootW: number;
    rootH: number;
    /** The camera toggle's rect in root px — fixed corner chrome the
     *  rail may never slide under (see railHomeClamped). */
    cam: { x: number; y: number; w: number; h: number } | null;
    /** The fire pad's rect in root px — the same standing law
     *  (hud fix, Nov 22 2026): the open stack is tall, and its tail
     *  otherwise lands on the pad at phone heights. */
    fire: { x: number; y: number; w: number; h: number } | null;
  } | null>(null);
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // Measure the rail's FULL content (scroll size), not just the
      // box the last clamp left it in — a clipped rail under-reads
      // its own height and the clamp then lets its buttons spill
      // past the screen's edge (the used-record overflow).
      // The obstacle hunt runs from the OFFSET PARENT (the ground
      // root) — the rail's immediate parent is a shallow wrapper
      // that holds neither the toggle nor the pad (the first fire
      // measurement read null there and the tail stayed covered).
      // Positions are read in LAYOUT coordinates (offsetLeft walks)
      // — never viewport rects: the ground root can sit scrolled
      // (a scrollIntoView anywhere in the shell shifts its
      // content), and a viewport-rect read is then off by exactly
      // the scroll — glass-proven: the pad's layout stand (296)
      // read as 231 under a 65px container scroll, the de-collision
      // saw no hit, and the rail's tail stayed on the pad.
      const hostEl = el.offsetParent as HTMLElement | null;
      const layoutRectOf = (node: HTMLElement | null): { x: number; y: number; w: number; h: number } | null => {
        if (!node || !hostEl) return null;
        let x = 0;
        let y = 0;
        let n: HTMLElement | null = node;
        while (n && n !== hostEl) {
          x += n.offsetLeft;
          y += n.offsetTop;
          n = n.offsetParent as HTMLElement | null;
        }
        if (n !== hostEl) return null;
        if (node.offsetWidth <= 0 || node.offsetHeight <= 0) return null;
        return { x, y, w: node.offsetWidth, h: node.offsetHeight };
      };
      const cam = layoutRectOf(hostEl?.querySelector('[data-testid="ground-cam-toggle"]') as HTMLElement | null);
      const fire = layoutRectOf(hostEl?.querySelector('[data-testid="ground-fire"]') as HTMLElement | null);
      const next = {
        w: Math.max(Math.round(r.width), el.scrollWidth),
        h: Math.max(Math.round(r.height), el.scrollHeight),
        rootW: Math.round(hostEl ? hostEl.offsetWidth : window.innerWidth),
        rootH: Math.round(hostEl ? hostEl.offsetHeight : window.innerHeight),
        cam,
        fire,
      };
      // THE LOOP GUARD (fix2 drive conviction, Nov 8 2026): this
      // state feeds the rail's own layout (the clamp), so a changed
      // value re-renders the rail — if measuring then reads back a
      // different size (scrollbar toggling under the containment's
      // overflow, a sticky grip shifting the content box), the two
      // chase each other at full speed and the renderer wedges
      // solid on entry (proven on glass: entry on the first build
      // hard-looped; the pristine rail did not). Two breaks on the
      // cycle: (1) there is NO ResizeObserver on the rail — this
      // effect re-runs only when the rail's CONTENT can change
      // (the HUD dials, the language) or the window resizes, never
      // when its layout merely moves; (2) an unchanged measurement
      // keeps the old state object, so a settled rail renders once.
      setRailBox((prev) =>
        prev &&
        prev.w === next.w &&
        prev.h === next.h &&
        prev.rootW === next.rootW &&
        prev.rootH === next.rootH &&
        JSON.stringify(prev.cam) === JSON.stringify(next.cam) &&
        JSON.stringify(prev.fire) === JSON.stringify(next.fire)
          ? prev
          : next,
      );
    };
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    // THE FURNITURE MOVES (hud fix, Nov 22 2026): the de-collision
    // reads the fire pad's and camera toggle's rects, and those
    // citizens move WITHOUT the rail's content changing — the pad
    // re-seats when a fight starts, the root's height shifts with
    // the shell's banners. A measurement taken before such a move
    // is a stale map: it homed the rail true for a state that no
    // longer stood, and its tail landed on the pad (glass-proven:
    // rail homed for fire@293/h508 while the pad stood @231 and
    // the stack at 620). A slow poll re-measures; the equality
    // guard above still keeps the state object — and so the
    // render — untouched whenever nothing actually changed, so
    // the loop the guard was built against cannot start: the
    // reads are position-independent (scroll size, obstacle
    // rects), a real change settles in one extra render.
    const poll = window.setInterval(measure, 600);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(poll);
      window.removeEventListener("resize", measure);
    };
    // MERGE COMPOSITION (merge train, Nov 8 2026): railOpen rides
    // the deps because the gateway retreat changed what "the rail's
    // content" IS — closed, the rail is one 52px button; open, it is
    // the whole stack. Without the re-measure the clamp kept the
    // CLOSED height and anchored the opened stack at the bottom
    // home, painting most of its buttons off the glass (proven by
    // the merge drive's centre audit: every stacked button's centre
    // hit-tested to null). The loop guard above still holds: the
    // re-measure reads scroll size (position-independent) and keeps
    // the state object when nothing changed, so measuring cannot
    // chase its own layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.hudScale, device.hudText, device.lang, railOpen]);
  const railHomeClamped = (home: { x: number; y: number }): { x: number; y: number } => {
    if (!railBox) return home;
    const rootW = Math.max(1, railBox.rootW);
    const rootH = Math.max(1, railBox.rootH);
    let px = Math.min(home.x, Math.max(0, 1 - railBox.w / rootW)) * rootW;
    let py = Math.min(home.y, Math.max(0, 1 - railBox.h / rootH)) * rootH;
    // THE COVERED BUTTON (re-drive conviction, Nov 8 2026): the edge
    // clamp alone lets the rail stand flush in the bottom-right
    // corner — UNDER the fixed camera toggle, whose caption then
    // paints over the rail's last button and eats its taps (on
    // Hans's record: the Hide HUD button's centre hit-tested to the
    // Camera caption — the hot switch itself, unreachable). The
    // rail now de-collides from the toggle's measured rect: shift
    // left past it, or up past it when left has no room. No ground
    // button's centre may be covered by another button — the rail
    // yields, because the rail is the one that moves.
    // The de-collision runs against BOTH standing corner citizens
    // — the camera toggle and (hud fix, Nov 22 2026) the FIRE PAD:
    // at phone heights the open stack is ~640px tall, and centered
    // or bottom-homed its tail lands on the pad (the audit's Close
    // centre hit-tested to the pad — the stack's own exit,
    // unreachable, the Exit Law's exact shape). The rail yields,
    // because the rail is the one that moves.
    const decollide = (ob: { x: number; y: number; w: number; h: number } | null) => {
      if (!ob) return;
      const GAP = 6;
      const hit = px < ob.x + ob.w && px + railBox.w > ob.x && py < ob.y + ob.h && py + railBox.h > ob.y;
      if (hit) {
        const leftShift = ob.x - GAP - railBox.w;
        if (leftShift >= 0) px = leftShift;
        else {
          const upShift = ob.y - GAP - railBox.h;
          if (upShift >= 0) py = upShift;
          else px = 0;
        }
      }
    };
    decollide(railBox.cam);
    decollide(railBox.fire);
    return { x: px / rootW, y: py / rootH };
  };
  const railBtnStyle = {
    // WIDTH (hud fix, Nov 22 2026): the stack's long words —
    // Machines, Command, Step away, Settings — run 38–45px at the
    // label floor, and the old 40px column clipped them ("Machine",
    // "omman" on the owner's own geometry). The column widens to
    // 52px so every word stands whole at the lowest dial; the
    // height keeps the 40px floor the Button Law set.
    width: "max(52px, calc(3rem * var(--hud-s)))",
    height: "max(40px, calc(3rem * var(--hud-s)))",
  } as const;
  const railLblStyle = {
    fontSize: "max(9px, calc(0.625rem * var(--hud-ts)))",
    // Two-word labels (Step away, Hide HUD) wrap to two lines in
    // the 52px column; a tight leading keeps icon + both lines
    // inside the 40px floor instead of clipping the second line
    // (hud fix, Nov 22 2026 — the owner's "Step away clipped").
    lineHeight: 1.05,
  } as const;
  // THE SUPPLY COUNT (owner, Nov 6 2026 — "gotta have a supply
  // count, otherwise you can't shoot shit"): ONE count, for the
  // seat the player is in NOW, read off ledgers that truly exist.
  // An optics seat reads its feeding bunker's front stockpile (the
  // exact number the Supply Law's feed gate reads — the shot that
  // can't be paid is refused NO FEED, and now the player sees the
  // number BEFORE the trigger). A vehicle seat reads the machine's
  // ACTIVE power source aboard (burn-cascade build — ground driving
  // burns for real now; the stores figure stands only as the
  // pre-spawn fallback). On foot the
  // hero's own gun eats from NO ledger, so NO count stands — an
  // invented number would be a fake gauge. Plasma guns hold no
  // "cells" ledger in this game: a plasma seat eats depot supplies
  // at its per-shot price like every turret, and the depot count
  // is what stands.
  const supplyChipNow = (): { icon: string; label: string; count: number; sub: string | null } | null => {
    const o = opticsRef.current;
    const seat = o?.selectedId ? opticsSeat(o, o.selectedId) : null;
    if (o && seat && seat.bunkerId) {
      const led = o.supply.get(seat.bunkerId);
      if (led) {
        return {
          icon: "🛢",
          label: t("ground.supply.depot", "Depot"),
          count: Math.max(0, Math.floor(led.ledger.frontStockpile)),
          sub: `−${turretFeedPerShot(seat.kind)}/${t("ground.supply.perShot", "shot")}`,
        };
      }
    }
    if (vehMode === "buggy" || vehMode === "ship") {
      // THE ACTIVE SOURCE'S OWN COUNT (burn-cascade build): the chip
      // reads what the machine in this seat is burning NOW — whole
      // packs of the active source aboard her, with the reserve's
      // whole packs named in the sub-line and SILENT standing while
      // she runs on battery. (Before the burn, this seat read the
      // colony's gas stores — a number that never moved on the
      // ground; now the tank aboard is the truth and the stores are
      // the refuel ledger, a different read for a different door.)
      const m = vehMode === "buggy" ? vehRef.current.buggy : vehRef.current.ship;
      const p = m?.power;
      if (p) {
        const other = p.active === "battery" ? "fuel" : "battery";
        const otherWhole = Math.max(0, Math.floor(powerAboard(p, other)));
        return {
          icon: p.active === "battery" ? "🔋" : "⛽",
          label: p.active === "battery" ? t("ground.supply.battery", "Battery") : t("ground.supply.fuel", "Fuel"),
          count: activeWholePacks(p),
          sub: machineSilent(p)
            ? t("ground.supply.silent", "silent")
            : otherWhole > 0
              ? `+${otherWhole} ${other === "battery" ? t("ground.supply.battery", "Battery") : t("ground.supply.fuel", "Fuel")}`
              : null,
        };
      }
      return {
        icon: "⛽",
        label: t("ground.supply.fuel", "Fuel"),
        count: Math.max(0, Math.floor(homeGas ?? 0)),
        sub: null,
      };
    }
    return null;
  };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const compassRef = useRef<HTMLSpanElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const crosshairRef = useRef<HTMLDivElement | null>(null);
  // THE RANGEFINDER (Nov 12 2026): the crosshair's distance word —
  // the frame loop writes the node directly (no per-frame state).
  const rangeRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<GroundSession | null>(session ?? null);
  sessionRef.current = session ?? null;
  // POV IS DOOR-GATED (owner, Nov 26 2026): a session that would
  // restore the overland stand WITHOUT a crossing this visit falls
  // back to third person — the stand is entered through a door,
  // never by a remembered flip.
  const [camMode, setCamMode] = useState<CameraMode>(() =>
    session?.camMode === "overland" ? "third" : (session?.camMode ?? "third"),
  );
  const camModeRef = useRef<CameraMode>("third");
  camModeRef.current = camMode;
  // THE CROSSED DOOR: which door the player crossed into the stand
  // through, and the stand he steps back to. The back door returns
  // to the exact origin — the hero never moved; the stand anchored
  // on his pose at the door.
  const [crossedDoor, setCrossedDoor] = useState<GroundDoor | null>(null);
  const crossedDoorRef = useRef<GroundDoor | null>(null);
  crossedDoorRef.current = crossedDoor;
  const returnCamRef = useRef<CameraMode>("third");
  // THE BOOM ZOOM (camera build): the loop's live copy of the
  // device record's boomZoomM — pinch and wheel write it here
  // first (the frame never waits on a record write), and the
  // record is written on the gesture so the zoom STANDS when he
  // comes back, like the rest of his camera prefs.
  const boomZoomRef = useRef<number>(deviceSnapshot().boomZoomM);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  // The persisted belt ledger, mirrored for the frame loops (space
  // follow-ons): seeds session lives and names Victor claims.
  const beltLedgerRef = useRef(beltLedger);
  beltLedgerRef.current = beltLedger;
  const turretDownRef = useRef(onTurretDown);
  turretDownRef.current = onTurretDown;
  // SUPPLY FEED DRY REPORT (Nov 15 2026): when a gun fed by a
  // Supply Turret stands silent on the turret's dry store, the
  // owner is TOLD — the report goes home once per turret per
  // ground entry (the colony log carries it from there), beside
  // the standing dry line the optics rail already speaks.
  const supplyDryRef = useRef(onSupplyFeedDry);
  supplyDryRef.current = onSupplyFeedDry;
  const supplyDryToldRef = useRef<Set<string>>(new Set());
  const noteFeedDry = (feedKey: string | null | undefined) => {
    const turretId = supplyTurretIdFromFeedKey(feedKey);
    if (!turretId || supplyDryToldRef.current.has(turretId)) return;
    supplyDryToldRef.current.add(turretId);
    supplyDryRef.current?.(turretId);
  };
  // THE CAMERA CYCLE (door-gated, Nov 26 2026 — supersedes the
  // free three-stand cycle struck the same morning): on the ground
  // the toggle runs FIRST ↔ THIRD only. OVERLAND is not a stop on
  // the toggle anymore — the stand is reached by CROSSING A DOOR
  // (crossDoor below), and in the stand the toggle is the step
  // back through the crossed door.
  const cycleCam = (m: CameraMode): CameraMode => (m === "first" ? "third" : "first");
  /** CROSS: the hero stands at a door; stepping through it puts
   *  him in the survey stand, anchored on his pose at the door. */
  const crossDoor = (door: GroundDoor) => {
    sound.click();
    returnCamRef.current = camModeRef.current === "overland" ? "third" : camModeRef.current;
    setCrossedDoor(door);
    setCamMode("overland");
  };
  /** THE BACK DOOR: step back through the crossed door to the
   *  ground stand he left — the exact origin, by construction. */
  const stepBackThroughDoor = () => {
    sound.click();
    setCrossedDoor(null);
    setCamMode(returnCamRef.current);
  };
  const toggleCamRef = useRef(() => setCamMode(cycleCam));
  toggleCamRef.current = () => {
    if (camModeRef.current === "overland") stepBackThroughDoor();
    else setCamMode(cycleCam);
  };

  // ---------- the first fight (React side: doors, HUD, panels) ----------
  // First paint tells the truth about a resumed session: a fight in
  // progress opens AS a fight in progress, not as an idle field.
  const [phase, setPhase] = useState<"idle" | "fighting" | "won" | "fallen">(
    () => session?.fight?.phase ?? "idle",
  );
  // THE VICTORY PANEL'S LEAVE (NO DEATH-DODGE, Nov 6 2026): the won
  // panel's door no longer completes a leave — it dismisses the
  // report and points home ("Make for the door"); the actual leave
  // happens when he steps through. The dismissal lives until the
  // fight leaves "won" (a re-fight, a new session), never longer.
  const [wonAway, setWonAway] = useState(false);
  useEffect(() => {
    if (phase !== "won") setWonAway(false);
  }, [phase]);
  const [hud, setHud] = useState<{ hp: number; alive: number }>(() =>
    session?.fight
      ? { hp: session.fight.heroHp01, alive: aliveCount(session.fight) }
      : { hp: 1, alive: 0 },
  );
  // The burst pool (ground-model BURST), mirrored from the loop the
  // way the fight HUD mirrors health: React hears about it only when
  // it has moved enough to matter to the eye.
  const [stam, setStam] = useState(1);
  // The burst's feedback states (owner 2026-10-27): IN BURST — the
  // sliver turns hot, grows, and wears the BURST tag; LOW — the pool
  // sits in its last stretch and the sliver pulses (game/ground/
  // burst-feedback.ts names the states; the loop sets them on the
  // body's truth, the Settings toggle stills only the pulse).
  const [burstOn, setBurstOn] = useState(false);
  const [burstLow, setBurstLow] = useState(false);
  // THE VISIBLE STICK's two live faces (owner's ruling, Nov 2 2026):
  // the ground's size (the stick's home is fractions of it, its
  // dress is pixels of it) and the pickup — while he carries the
  // stick to a new home, the base wears the carried look and the
  // one-line label stands. Nothing here ever hides the stick.
  const [viewSize, setViewSize] = useState<{ w: number; h: number } | null>(null);
  const [stickCarryUi, setStickCarryUi] = useState(false);
  // AUTO FIRE's latch, mirrored for the pad's face (the ref beside
  // firingRef is the loop's truth; this is only its lamp).
  const [autoFireUi, setAutoFireUi] = useState(false);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const read = () => setViewSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fightRef = useRef<FightState | null>(null);
  // ---------- VEHICLES (Doom Buggy + ship flight) ----------
  // The machines live in refs (the loop owns them); React state
  // carries only the mode + the HUD's slow readouts. Their PARKED
  // TRUTH persists (game/vehicle-persistence.ts): restored from the
  // record at spawn, synced home as they move (see the loop's
  // machine block), so a machine stands where it was left — the
  // session refs are the live judges, the record is their shadow.
  type VehMode = "foot" | "buggy" | "ship";
  const vehRef = useRef<{
    buggy: BuggyState | null;
    ship: ShipState | null;
    mode: VehMode;
    skins: Record<BuggyAngle, BuggySkin | null>;
    shipSkin: BuggySkin | null;
    /** THE SHIP'S VIEW MASTERS (ship-straight, Nov 14 2026): the
     *  five bearing paintings for her class, when the class carries
     *  a set (buggy-skins' groundShipArtAngles); shipAngleSet marks
     *  that her class HAS a set, so the draw reads the masters and
     *  falls back to shipSkin only while they load. */
    shipSkins: Record<BuggyAngle, BuggySkin | null>;
    shipAngleSet: boolean;
    /** THE FINE HALF-STEPS (skin sweep, Nov 23 2026): the doubled
     *  turn frames — the buggy's, when her race's set carries them
     *  (buggy-skins' buggyRaceFineArt), and the ship's, when her
     *  class carries them (shipFineArtAngles). The *Set flags are
     *  the draw's word that the sixteen-bearing read is live; a
     *  fine painting still loading falls back to the coarse master
     *  standing at that pass, never a ghost. */
    fineSkins: Partial<Record<BuggyFineAngle, BuggySkin | null>>;
    fineSet: boolean;
    shipFineSkins: Partial<Record<BuggyFineAngle, BuggySkin | null>>;
    shipFineSet: boolean;
    exitNudge: boolean;
    touchdownDue: boolean;
    sync: number;
    /** SCENE JOINERY: the fit-record signature the standing machines
     *  were last dressed from — a change re-dresses them in place. */
    fitSig: string;
    /** PERSISTENCE: the last machine record sent home (signature),
     *  seconds since it went, and a due flag the transitions raise
     *  so a park/takeoff/touchdown syncs at once, not on the timer. */
    machineSig: string;
    machineSyncS: number;
    machineDue: boolean;
    /** PILOT XP: the deed ledger (game/pilot-skills.ts) — minutes
     *  settle against the ship's accumulator as she flies, kills
     *  and touchdowns record under the seat that flew them, and
     *  the flush sends each pilot's batch home. Rebuilt at every
     *  ship spawn, settled on the restored accumulator, so minutes
     *  flown before this view stood never re-pay. */
    pilotLedger: PilotDeedLedger;
    /** DOWN ACCRUAL (Nov 9 2026): the judged falls waiting for the
     *  pilot heartbeat — facts, not verdicts; the books judge them
     *  server-side (game/down-accrual.ts). */
    downQueue: JudgedDownFact[];
    /** SEAT TRIO (ground-art-fix, Nov 8 2026): free-look's seat edge
     *  (the look snaps to the heading ONCE on seating, then is the
     *  player's own), and the throttle latch's working state. */
    wasSeated: boolean;
    throttleLatch: boolean;
    joyWasActive: boolean;
    lastFwd: number;
    /** THE BELT RUN (space chapter Phases 2–3): where she is when
     *  she's up — a belt she's jumped to, her position in its frame,
     *  the hold she's filling, and the rocks' wear as this session
     *  worked them. Session truth: the belt flight is a scene the
     *  player flies; persistence of hold/wear to the colony record
     *  is a named seam in the design sheet (the unload verb lands
     *  with the server pass). */
    belt: {
      belt: SpaceBelt;
      x: number;
      z: number;
      hold: MiningHold;
      lives: Record<string, RockLife>;
      cutting: boolean;
      lastCut: number;
    } | null;
    /** THE HOLD ABOARD (space stitch, Nov 21 2026): the mining
     *  hold is the HULL's, not the belt session's — one hold object
     *  that every belt/pocket session references, so crossing a
     *  rim (or passing a wormhole) never strands the ore in a
     *  dying session. It empties only at the unload door. */
    aboardHold: MiningHold;
  }>({ buggy: null, ship: null, mode: "foot", skins: { back: null, backside: null, side: null, frontside: null, front: null }, shipSkin: null, shipSkins: { back: null, backside: null, side: null, frontside: null, front: null }, shipAngleSet: false, fineSkins: {}, fineSet: false, shipFineSkins: {}, shipFineSet: false, exitNudge: false, touchdownDue: false, sync: 0, fitSig: "", machineSig: "", machineSyncS: 0, machineDue: false, pilotLedger: createPilotDeedLedger(), downQueue: [], wasSeated: false, throttleLatch: false, joyWasActive: false, lastFwd: 0, belt: null, aboardHold: emptyHold() });
  // AUTOPILOT (FREE-TRAVEL LAW phase 2, Nov 20 2026): the engagement
  // lives in a ref (the frame loop feeds the judges from it) with a
  // React mirror for the seat toggle's face. tx/tz snapshot the
  // current target point — refreshed from the book's active mark
  // every frame it stands, kept when the seat clears on the final
  // arrival so the buggy rolls the last metres to the mark itself.
  const apRef = useRef<{ on: boolean; tx: number; tz: number; targetName: string; blockedS: number; scan?: "belt" | "planet" | "space"; altM?: number }>({
    on: false, tx: 0, tz: 0, targetName: "", blockedS: 0,
  });
  const [apOn, setApOn] = useState(false);
  const [vehMode, setVehMode] = useState<VehMode>("foot");
  const [vehHud, setVehHud] = useState<{ speed: number; altitude: number; carried: string | null; landingT: number; shipMode: string; dist: number; shipDist: number; latched: boolean; throttlePct: number }>({
    speed: 0, altitude: 0, carried: null, landingT: 0, shipMode: "parked", dist: 0, shipDist: 0, latched: false, throttlePct: 0,
  });
  const [vehNote, setVehNote] = useState<string | null>(null);
  // Muster check-in chip state: which rally the done-mark belongs to
  // (a new rally's chip starts un-done) + the refusal line.
  const [rallyChipDoneFor, setRallyChipDoneFor] = useState<string | null>(null);
  const [rallyChipNote, setRallyChipNote] = useState<string | null>(null);
  // SEE THE SHIP (owner, Nov 8 2026: "I want to SEE a command ship
  // in space"). The orbit stand takes the EXTERIOR read: arriving in
  // orbit still in first person flips the camera to third through
  // the Camera button's own setter, so the hull — the player's own
  // manufactured class, drawn by the ship figure job — stands
  // against the planet and the stars. The toggle stays the player's
  // the whole time (one press puts him back in the cockpit), the
  // flip fires once per arrival, and the descent changes nothing:
  // no surprise cuts on the way down.
  const orbitCamRef = useRef(false);
  useEffect(() => {
    const inOrbit = vehMode === "ship" && vehHud.shipMode === "flying" && vehHud.altitude >= 400;
    if (inOrbit && !orbitCamRef.current && camModeRef.current === "first") setCamMode("third");
    orbitCamRef.current = inOrbit;
  }, [vehMode, vehHud.shipMode, vehHud.altitude]);
  /** THE BELT PANEL READ (Phases 2–3): the slow mirror of vehRef.belt
   *  for React — where she is, what's in range, what's in the hold. */
  const [beltHud, setBeltHud] = useState<{
    beltName: string;
    rockName: string | null;
    rockLeft: number;
    holdUnits: number;
    holdCap: number;
    embers: number;
    alloys: number;
    /** Plasma traces aboard (wave 3 — the deep belt's kind). */
    plasma: number;
    /** A MINING module stands in her tool seat (wave 3: the cutter
     *  is the module's work — no module, no cutting). */
    miningTool: boolean;
    cutting: boolean;
    /** The nearest landable Victor rock in reach (Phase 4's door). */
    victorName: string | null;
    /** The nearest Victor rock's persisted claim (follow-ons):
     *  whose hands hold it — satellite-honest: holder yes/no only. */
    victorClaim: "yours" | "other" | "open" | null;
    /** THE POCKET (Nov 21 2026): this belt session stands inside
     *  the wormhole — the stand's face changes (no jump doors, no
     *  Leave: the only way out is her mouth). */
    inPocket: boolean;
  } | null>(null);
  /** The cutter's gate line stands after a refused Start (wave 3,
   *  Button Law: the button stays, the gate speaks, the GO door
   *  stands beside it). */
  const [beltCutGate, setBeltCutGate] = useState(false);
  /** THE SECTOR SCAN READ (space warfare foundation, Nov 21 2026):
   *  the slow mirror of the scan's frame for React — which frame the
   *  ship stands in (belt / planet), the reader's position in it,
   *  the plot's range, and the contacts the frame's records carry
   *  (sector-scan.ts builds them; this state only mirrors). The ref
   *  twin feeds the ground probe (g.scan()) without a re-render. */
  const [scanHud, setScanHud] = useState<{
    frame: "belt" | "planet";
    approach: boolean;
    beltName: string | null;
    sector: { col: number; row: number } | null;
    cx: number;
    cz: number;
    rangeM: number;
    contacts: SectorContact[];
  } | null>(null);
  const scanRef = useRef<typeof scanHud>(null);
  /** The scan's selected contact (its read stands under the plot). */
  const [scanSel, setScanSel] = useState<string | null>(null);
  const scanSelRef = useRef<string | null>(null);
  const selectScan = (id: string | null) => {
    scanSelRef.current = id;
    setScanSel(id);
  };
  // ---------- THE WORMHOLE (Nov 21 2026) -------------------------
  // Her read is the scan's allowed facts — open or gone, her class,
  // her spots, the pocket's shared wear, and his own pocket record
  // — fetched with the belt token like the belt calls, refreshed on
  // a slow beat and after every pass. The ref feeds the frame
  // loop's scan mirror; the state feeds the read's ENTER door. Her
  // numbers (what's left of her, how long she has) never ride it —
  // the owner's no-numbers law.
  type WormholeClientRead = WormholeRead & { pocketShip: PocketShipRecord | null };
  const wormholeRef = useRef<WormholeClientRead | null>(null);
  const [wormholeHud, setWormholeHud] = useState<WormholeClientRead | null>(null);
  const [wormholeBusy, setWormholeBusy] = useState(false);
  /** Her face, shown once on the way in (the art ruling): the
   *  approved first-sight picture as the transit's brief face. */
  const [wormholeFace, setWormholeFace] = useState(false);
  /** A pocket restore waiting for the frame loop: the read landed
   *  with his ship standing inside the pocket — the loop seats the
   *  session when the ship stands (the loop owns veh; an effect
   *  must not race it). His presence was never trapped: the record
   *  is his SHIP's stand, and the view's own exit always stands. */
  const pocketRestoreRef = useRef<PocketShipRecord | null>(null);
  /** The restore arms off the mount's FIRST read only — a later
   *  refresh must never re-seat a session the player has moved on
   *  from (the pass moves sessions itself). */
  const firstWormholeReadRef = useRef(true);
  const applyWormholeRead = (value: WormholeClientRead) => {
    wormholeRef.current = value;
    setWormholeHud(value);
    if (firstWormholeReadRef.current) {
      firstWormholeReadRef.current = false;
      if (value.pocketShip && !vehRef.current.belt) {
        pocketRestoreRef.current = value.pocketShip;
      }
    }
  };
  const refreshWormhole = () => {
    const token = beltToken;
    if (!token) return;
    void wormholeReadFn({ data: { token } })
      .then((res) => {
        const r = res as { ok?: boolean; value?: WormholeClientRead };
        if (r.ok && r.value) applyWormholeRead(r.value);
      })
      .catch(() => {});
  };
  useEffect(() => {
    refreshWormhole();
    const id = window.setInterval(refreshWormhole, 30_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beltToken]);
  // ---------- SALVAGE (Nov 22 2026) ------------------------------
  // Wrecks + battlefield gear are WORLD objects: the read carries
  // every live wreck (with her manifest composed server-side, one
  // fact per line) and every standing field. The ref feeds the
  // scan mirror (wreck contacts) and the ground field prompt; the
  // work doors judge server-side (module, range, hold) and answer
  // in plain lines. Refreshed on the wormhole's slow beat and
  // after every work.
  type SalvageClientRead = {
    wrecks: (WreckRecord & { manifest: { label: string; value: string }[] })[];
    fields: (FieldGearRecord & { manifest: { label: string; value: string }[] })[];
  };
  const salvageRef = useRef<SalvageClientRead | null>(null);
  const [salvageNote, setSalvageNote] = useState<string | null>(null);
  const [salvageStop, setSalvageStop] = useState<string | null>(null);
  const [salvageBusy, setSalvageBusy] = useState(false);
  const refreshSalvage = () => {
    const token = beltToken;
    if (!token) return;
    void salvageReadFn({ data: { token } })
      .then((res) => {
        const r = res as { ok?: boolean; value?: SalvageClientRead };
        if (r.ok && r.value) salvageRef.current = r.value;
      })
      .catch(() => {});
  };
  useEffect(() => {
    refreshSalvage();
    const id = window.setInterval(refreshSalvage, 30_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beltToken]);
  /** WORK A WRECK from her scan read: the tap posts the pilot's
   *  own stand (the scan mirror's centre — his session truth);
   *  the server judges the module, the range and the hold, and
   *  its line stands under the read either way. */
  const workWreckFromScan = (wreckId: string) => {
    const token = beltToken;
    const hud = scanRef.current;
    if (!token || !hud || salvageBusy) return;
    const veh = vehRef.current;
    const inBelt = hud.frame === "belt" && veh.belt;
    const frame = inBelt ? (isPocketBelt(veh.belt!.belt) ? "pocket" : "belt") : "planet";
    setSalvageBusy(true);
    void workWreckFn({
      data: {
        token,
        wreckId,
        frame,
        beltIndex: frame === "belt" ? veh.belt!.belt.index : null,
        x: hud.cx,
        z: hud.cz,
      },
    })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; value?: { note: string; stop: string | null } };
        if (r.ok && r.value) {
          setSalvageNote(r.value.note);
          setSalvageStop(r.value.stop);
        } else {
          setSalvageNote(r.error ?? null);
          setSalvageStop(null);
        }
        refreshSalvage();
      })
      .catch(() => setSalvageNote(null))
      .finally(() => setSalvageBusy(false));
  };
  /** THE GROUND FIELD PROMPT (salvage build): flying the field
   *  LOW in the ship, a standing field within reach offers its
   *  WORK door — the ground vulture is visible, no cloak stands
   *  here, and the server judges altitude + range + hold. Polled
   *  on a slow beat off the refs (the frame loop is not taxed). */
  const [fieldNear, setFieldNear] = useState<(FieldGearRecord & { manifest: { label: string; value: string }[] }) | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const veh = vehRef.current;
      const read = salvageRef.current;
      if (!read || veh.mode !== "ship" || !veh.ship || veh.belt || veh.ship.mode !== "flying" || veh.ship.altitudeM > GROUND_SALVAGE_MAX_ALT_M) {
        setFieldNear((prev) => (prev ? null : prev));
        return;
      }
      let best: (FieldGearRecord & { manifest: { label: string; value: string }[] }) | null = null;
      let bestD = Number.POSITIVE_INFINITY;
      for (const f of read.fields) {
        const d = Math.hypot(f.x - veh.ship.x, f.z - veh.ship.z);
        if (d <= GROUND_SALVAGE_RANGE_M && d < bestD) {
          best = f;
          bestD = d;
        }
      }
      setFieldNear((prev) => (prev?.id === best?.id ? prev : best));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const [fieldNote, setFieldNote] = useState<string | null>(null);
  const workFieldFromPrompt = () => {
    const token = beltToken;
    const veh = vehRef.current;
    const field = fieldNear;
    if (!token || !veh.ship || !field || salvageBusy) return;
    setSalvageBusy(true);
    void workFieldFn({
      data: { token, fieldId: field.id, x: veh.ship.x, z: veh.ship.z, altitudeM: veh.ship.altitudeM },
    })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; value?: { note: string; stop: string | null } };
        if (r.ok && r.value) {
          setFieldNote(r.value.note);
          setSalvageStop(r.value.stop);
        } else {
          setFieldNote(r.error ?? null);
          setSalvageStop(null);
        }
        refreshSalvage();
      })
      .catch(() => setFieldNote(null))
      .finally(() => setSalvageBusy(false));
  };

  /** THE BELT LIVES RIDE HOME (space stitch): whenever a belt
   *  session dissolves — rim crossed, band dropped, frames changed
   *  — the rocks this session worked are merged into the world's
   *  ledger, monotonically, server-side (the old Leave door's sync,
   *  now riding the rim instead of a button). */
  const syncBeltLivesHome = (beltSession: { lives: Record<string, RockLife> } | null) => {
    if (!beltToken || !beltSession || Object.keys(beltSession.lives).length === 0) return;
    const lives: Record<string, number> = {};
    for (const [rockId, life] of Object.entries(beltSession.lives)) lives[rockId] = life.workedUnits;
    void beltLivesSyncFn({ data: { token: beltToken, lives } }).catch(() => {});
  };
  /** THE PASS (the owner's interaction ruling, Nov 21 2026): ONE
   *  tap on the scan read's ENTER door — no form, no confirm, no
   *  picker. The server judges (her mass off the colony's real
   *  records; any remainder passes; she may close behind him) and
   *  on its word the scene moves: in, to her inside mouth in the
   *  pocket; out, to the frame her outside mouth stands in. The
   *  receipt stands in the note line. Her numbers never do. */
  const runWormholePass = (direction: "in" | "out") => {
    const token = beltToken;
    const veh = vehRef.current;
    if (!token || wormholeBusy) return;
    const w = wormholeRef.current;
    if (!w || !w.open) {
      setVehNote(t("wormhole.gone", "She's gone — the wormhole isn't there to pass."));
      return;
    }
    // Reach is judged off the live scan mirror — the same stand
    // the read under the plot spells out.
    const hud = scanRef.current;
    const contact = hud?.contacts.find((c) => c.cls === "wormhole") ?? null;
    if (!contact || !hud || contactDistance(hud.cx, hud.cz, contact) > WORMHOLE_REACH_M) {
      setVehNote(t("wormhole.tooFar", "Too far — fly her to the wormhole's mouth first."));
      return;
    }
    setWormholeBusy(true);
    sound.click();
    const holdBefore = veh.aboardHold;
    void wormholePassFn({ data: { token, direction, holdUnits: holdBefore.units, buggyAboard: vehPropsRef.current.aboard } })
      .then((res) => {
        const r = res as { ok?: boolean; error?: string; value?: { closedBehind: boolean } };
        if (!r.ok) {
          setVehNote(r.error ?? t("wormhole.gone", "She's gone — the wormhole isn't there to pass."));
          refreshWormhole();
          return;
        }
        const closedBehind = !!r.value?.closedBehind;
        if (direction === "in") {
          veh.belt = {
            belt: pocketField(WORLD_CONFIG_PUBLIC.worldId),
            x: w.inside?.x ?? 0,
            z: w.inside?.z ?? 0,
            hold: holdBefore,
            lives: { ...(w.pocketLives ?? {}) },
            cutting: false,
            lastCut: 0,
          };
          void wormholePocketSyncFn({
            data: {
              token,
              record: {
                shipClass: shipClass ?? "scout",
                x: veh.belt.x,
                z: veh.belt.z,
                hold: { units: holdBefore.units, embers: holdBefore.embers, alloys: holdBefore.alloys },
                enteredAt: Date.now(),
                cycleIndex: w.cycleIndex,
              },
            },
          }).catch(() => {});
          setWormholeFace(true);
          window.setTimeout(() => setWormholeFace(false), 3200);
          setVehNote(closedBehind
            ? t("wormhole.throughClosedIn", "Through — and she closed behind you. You're in the pocket; anything left outside waits for her return.")
            : t("wormhole.throughIn", "Through. You're in the pocket — a salvage field that is yours to work."));
        } else {
          const out = w.outside;
          const lives: Record<string, number> = {};
          if (veh.belt) for (const [rockId, life] of Object.entries(veh.belt.lives)) lives[rockId] = life.workedUnits;
          if (out?.frame === "belt") {
            const dest = beltsOfWorld(WORLD_CONFIG_PUBLIC.worldId)[out.beltIndex];
            veh.belt = { belt: dest, x: out.x, z: out.z, hold: holdBefore, lives: { ...(beltLedgerRef.current?.rockLives ?? {}) }, cutting: false, lastCut: 0 };
            // THE STITCH: her planet position agrees with the
            // session — she stands at the mouth in the one space.
            if (veh.ship) {
              const hp = toPlanetPoint(beltHeart(out.beltIndex), out.x, out.z);
              veh.ship.x = hp.x;
              veh.ship.z = hp.z;
            }
          } else {
            veh.belt = null;
            setBeltHud(null);
            if (veh.ship && out) {
              veh.ship.x = out.x;
              veh.ship.z = out.z;
            }
          }
          void wormholePocketSyncFn({
            data: { token, record: null, ...(Object.keys(lives).length ? { lives } : {}) },
          }).catch(() => {});
          setVehNote(closedBehind
            ? t("wormhole.throughClosedOut", "Through — and she closed behind you. You're back in the system.")
            : t("wormhole.throughOut", "Through. You're back in the system."));
        }
        selectScan(null);
        refreshWormhole();
      })
      .catch(() => setVehNote(t("wormhole.failed", "The pass failed — she never took you, and nothing was spent.")))
      .finally(() => setWormholeBusy(false));
  };
  /** THE ROCK GROUND (Phase 4, session truth): standing on a Victor
   *  rock — the ground record the fight would read, the claim this
   *  session holds. The full GroundView-on-rock scene is the next
   *  build (named seam); this stand is the door and the read. */
  const [rockStand, setRockStand] = useState<{ rockName: string; groundId: string } | null>(null);
  /** A piloted jump in flight (follow-ons F3) — the door locks
   *  while the wire answers, so a double tap can't launch twice. */
  const [jumpBusy, setJumpBusy] = useState(false);
  /** THE JUMP DRIVE (space stitch, Nov 21 2026): the drive's
   *  state machine (game/jump-drive.ts) lives in a ref — the 4 Hz
   *  beat steps it against the sky — with a React mirror for the
   *  orbit stand's line. (The 5-minute belt TRANSIT that stood
   *  here before the stitch is retired whole: no timer, no verb —
   *  a belt is entered by crossing its rim, judged by position.) */
  const jumpDriveRef = useRef<JumpDriveState>(jumpDriveIdle());
  const [jumpHud, setJumpHud] = useState<{ phase: JumpDriveState["phase"]; reason: JumpDriveState["reason"]; leftS: number } | null>(null);
  /** THE ABOARD HOLD'S MIRROR: the belt stand's home face reads
   *  it (the unload door) when no belt session stands. */
  const [aboardHud, setAboardHud] = useState<{ units: number; embers: number; alloys: number; plasma: number }>({ units: 0, embers: 0, alloys: 0, plasma: 0 });
  /** THE SHIP-POSITION HEARTBEATS (space stitch, Phase 4): the
   *  post clock (her own stand home, every few seconds while she
   *  flies; one null post strikes it when she parks) and the
   *  foreign read's cache — presence-grade SectorContacts keyed
   *  by the frame they were read in, refreshed on the same slow
   *  cadence and merged into the scan mirror while the key fits. */
  const shipPostRef = useRef({ at: 0, posted: false });
  const foreignRef = useRef<{ key: string; at: number; contacts: SectorContact[] }>({ key: "", at: 0, contacts: [] });
  /** Touch pitch hold for the ship (-1 push · 0 · +1 pull), read by
   *  the loop as stick pitch — the panel's Climb/Descend buttons:
   *  since the jet stick (Nov 10 2026) they hold the NOSE, and the
   *  ship climbs or descends through it, never on a separate axis. */
  const vehClimbRef = useRef(0);
  /** THE SHIP'S THROTTLE SETTING (jet stick, Nov 10 2026): a jet's
   *  thrust is a lever, not the stick — a persistent 0..1 setting.
   *  R/F keys run it up/down on desktop; the ship panel's slider
   *  owns it on touch. Reset to 0 at every takeoff. */
  const shipThrottleRef = useRef(0);
  // THE MACHINE DOOR (boarding fix, Nov 23 2026): the board
  // intent's one-shot latch for the frame loop — fired (or settled
  // after its grace) exactly once per held intent; re-armed in the
  // render body (inside the vehPropsRef assignment below) whenever
  // no intent stands.
  const boardDoorDoneRef = useRef(false);
  const boardDoorWaitRef = useRef(0);
  const vehPropsRef = useRef({ enableVehicles: !!enableVehicles, pilotLevel: pilotLevel ?? 1, hasShip: !!hasShip, fits: vehicleFits ?? null, fitSig: "", buggyName: "Doom Buggy", shipName: "Ship", machines: vehicleMachines ?? null, onMachines: onVehicleMachines ?? null, onPilotXp: onPilotXp ?? null, groundId: beachhead.id, groundLabel: beachhead.name, onPresence: onPresenceStand ?? null, resumePose: resumePose ?? null, boardIntent: boardIntent ?? null, onBoardIntentSettled: onBoardIntentSettled ?? null, machineRace: machineRace ?? null, beltToken: beltToken ?? null, aboard: !!buggyAboardShip, onRecoveryVerb: onRecoveryVerb ?? null, gravLvl: gravimetricLvl ?? 0, engLvl: scanEngineerLvl ?? 0 });
  vehPropsRef.current = {
    enableVehicles: !!enableVehicles,
    pilotLevel: pilotLevel ?? 1,
    hasShip: !!hasShip,
    fits: vehicleFits ?? null,
    fitSig: vehicleFits ? JSON.stringify(vehicleFits.vehicleFits ?? null) : "",
    buggyName: t("vehicle.buggy", "Doom Buggy"),
    shipName: shipLabel ?? t("vehicle.ship", "Ship"),
    machines: vehicleMachines ?? null,
    onMachines: onVehicleMachines ?? null,
    onPilotXp: onPilotXp ?? null,
    groundId: beachhead.id,
    groundLabel: beachhead.name,
    onPresence: onPresenceStand ?? null,
    resumePose: resumePose ?? null,
    boardIntent: boardIntent ?? null,
    onBoardIntentSettled: onBoardIntentSettled ?? null,
    machineRace: machineRace ?? null,
    beltToken: beltToken ?? null,
    aboard: !!buggyAboardShip,
    onRecoveryVerb: onRecoveryVerb ?? null,
    gravLvl: gravimetricLvl ?? 0,
    engLvl: scanEngineerLvl ?? 0,
  };
  // The board door re-arms when no intent stands (the host clears
  // its held intent on the settle word; a later GET IN is a fresh
  // arrival, never a replay of this one).
  if (!boardIntent) {
    boardDoorDoneRef.current = false;
    boardDoorWaitRef.current = 0;
  }
  // THE PLANET STITCH (Nov 20 2026): the loop reads the stitch
  // through this ref (the vehPropsRef pattern — the colonies arrive
  // by fetch after mount, and the frame loop must never close over a
  // stale list). The reconcile itself lives in the loop beside the
  // frame; the streamed set + the readout it last published ride
  // these refs so the probe and the HUD chip read the same truth.
  const stitchPropsRef = useRef<{
    anchorSection: SectionRef;
    colonies: GroundColonyRead[];
    worldId: string;
    relationOf: ((owner: ControllerRef) => "aligned" | "enemy" | "neutral" | undefined) | null;
  } | null>(null);
  stitchPropsRef.current = planetStitch
    ? {
        anchorSection: planetStitch.anchorSection,
        colonies: planetStitch.colonies,
        worldId: planetStitch.worldId,
        relationOf: holderRelationOf ?? null,
      }
    : null;
  const stitchStreamRef = useRef<{ key: string; colonyIds: string[] }>({ key: "", colonyIds: [] });
  const stitchUiKeyRef = useRef("");
  const [stitchUi, setStitchUi] = useState<{ section: SectionRef; holder: string | null } | null>(null);
  /** THE SEATED GUN'S PRESS-TIME TRUTHS (camera build — owner
   *  correction, Nov 9 2026): what the FIRE pad says in the seat.
   *  The main gun ALWAYS stands (there is no "no gun fitted"
   *  state); what can refuse is read off the live refs in the
   *  judges' own words — the wreck (buggyGunRefusal) and the
   *  parked/down ship (shipGunRefusal). The feed shortage is NOT a
   *  press-time refusal: it is priced per shot inside the judges,
   *  and the fire loop surfaces it when it bites. */
  const seatedGunRefusalNow = (): string | null => {
    const veh = vehRef.current;
    if (veh.mode === "buggy" && veh.buggy) return buggyGunRefusal(veh.buggy);
    if (veh.mode === "ship" && veh.ship) return shipGunRefusal(veh.ship);
    return null;
  };
  /** A fitted SPECIAL whose pack is not aboard the rack: the pad
   *  NAMES the missing pack by kind — while her main gun fires on
   *  (the judge already fell back to it; this is the speaking of
   *  that truth, once per press). */
  const nameUnbackedFit = () => {
    const vp = vehPropsRef.current;
    if (!vp.fits) return;
    const veh = vehRef.current;
    if (veh.mode !== "buggy" && veh.mode !== "ship") return;
    const kind = unbackedFittedKind(vp.fits, veh.mode);
    if (kind) {
      const name = turretPackSpec(kind)?.name ?? kind;
      setVehNote(t("ground.fit.unbackedPack", "The {name} can't fire — no {name} pack aboard the rack. Her main gun fires on.", { name }));
    }
  };
  /** PERSISTENCE: send the standing machines' record home when it
   *  changed — at once when a transition raised the due flag, else
   *  once the timer has run. Never sends an empty scene over a saved
   *  record: both machines absent means the spawn hasn't run yet. */
  const flushMachines = (force = false) => {
    const veh = vehRef.current;
    const vp = vehPropsRef.current;
    if (!vp.onMachines || !vp.enableVehicles) return;
    if (!veh.buggy && !veh.ship) return;
    const block = vehicleMachinesOf(veh.buggy, veh.ship, vp.groundId);
    const sig = JSON.stringify(block);
    if (!force && sig === veh.machineSig) return;
    if (!force && !veh.machineDue && veh.machineSyncS < 5) return;
    veh.machineSig = sig;
    veh.machineSyncS = 0;
    veh.machineDue = false;
    vp.onMachines(block);
  };
  /** DOWN ACCRUAL (small wires, Nov 9 2026): record one JUDGED fall
   *  as a fact for the heartbeat. Called at the exact moments this
   *  view's judges rule a member down — the ship gun's own down
   *  event, a telegraphed touchdown's crush, the buggy gun, a
   *  run-over, the fight's "enemy-down" — never anywhere else: the
   *  fact is the judge's witness (who fell, who the judge seats as
   *  the killer, the method, this ground's venue), and the books
   *  (Hunter ledger + kill ranks) judge it server-side. The victims
   *  of today's ground fights are the Chorus (colony id "chorus",
   *  the canonical id), and the patrol fields no Warmonger — the
   *  witness bit reads the figure the judge actually faced, so the
   *  day a ranked heavy stands in the field, the same call counts
   *  it with no new wiring. */
  const recordDownFact = (partial: {
    victimId: string;
    killerHeroId: string | null | undefined;
    method: JudgedDownMethod;
    warmonger: boolean;
  }) => {
    if (!partial.killerHeroId) return;
    queueJudgedDown(vehRef.current.downQueue, {
      downId: `g:${vehPropsRef.current.groundId}:${downRunRef.current}:f${fightIndexRef.current}:${partial.victimId}`,
      killerHeroId: partial.killerHeroId,
      victimId: partial.victimId,
      victimColonyId: "chorus",
      victimKind: "chorus",
      warmonger: partial.warmonger,
      method: partial.method,
      venue: downVenueRef.current,
    });
  };
  /** PILOT XP: send each pilot's settled deed batch home. The
   *  drain empties the ledger (at-most-once, the heartbeat's
   *  honesty — the server gate is the judge that pays, and it pays
   *  a batch once), so a flush with nothing due sends nothing. */
  const flushPilotXp = () => {
    const veh = vehRef.current;
    const vp = vehPropsRef.current;
    if (!vp.onPilotXp) return;
    for (const batch of drainPilotDeeds(veh.pilotLedger)) {
      vp.onPilotXp(batch.heroId, batch.awards);
    }
    // DOWN ACCRUAL rides the same beat: each killer's judged falls
    // go home grouped, beside the deeds they were judged next to.
    for (const [killerHeroId, facts] of drainJudgedDowns(veh.downQueue)) {
      vp.onPilotXp(killerHeroId, [], facts);
    }
  };
  /** PRESENCE: the stand's way home, on the machines cadence. The
   *  report repeats every few seconds even standing still — the
   *  server judges his ATTENTION from the reports' freshness
   *  (presence.ts), so a motionless hero on his ground must keep
   *  reporting or he reads as away. The door step and the Fall set
   *  presenceLeftRef: the stand's last word is then null — the body
   *  is off the field and no ghost stands. */
  const presenceSyncRef = useRef({ sig: "", at: 0, cleared: false });
  const presenceLeftRef = useRef(false);
  const flushPresence = (force = false) => {
    const vp = vehPropsRef.current;
    if (!vp.onPresence) return;
    const ps = presenceSyncRef.current;
    if (presenceLeftRef.current) {
      if (!ps.cleared) {
        ps.cleared = true;
        ps.sig = "";
        vp.onPresence(null);
      }
      return;
    }
    const pose = poseRef.current;
    if (!pose) return;
    const stand = { groundId: vp.groundId, groundLabel: vp.groundLabel, x: pose.x, z: pose.z, yaw: pose.yaw };
    const sig = JSON.stringify(stand);
    const nowMs = performance.now();
    if (!force && sig === ps.sig && nowMs - ps.at < 5_000) return;
    ps.sig = sig;
    ps.at = nowMs;
    vp.onPresence(stand);
  };
  // The last word as the view leaves: one final flush so the park
  // the player just made is the record's truth even if the timer
  // hadn't come round (a page reload may skip this — the periodic
  // sync is the guarantee; this is the courtesy on the door path).
  useEffect(() => () => { flushMachines(true); flushPilotXp(); flushPresence(true); }, []);
  // ---------- the party + ground comms (Wave 2, WS2) ----------
  const partyRef = useRef<PartyState | null>(null);
  const [commsOpen, setCommsOpen] = useState(false);
  const [radioLog, setRadioLog] = useState<PartyState["log"]>([]);
  // DID-YOU-MEAN (owner 2026-11-02): when a hail lands garbled — a near
  // miss, no clean order — the radio's nearest orders wait here as big
  // tappable chips under the log; one tap speaks the canonical hail for
  // the same squad through the same radio and completes the order.
  const [hailSuggest, setHailSuggest] = useState<{ squad: number; orders: GroundOrderName[] } | null>(null);
  const [hailText, setHailText] = useState("");
  // GROUND FIX WAVE (owner's walk, Oct 27 2026): the ground's other
  // doors — command (supplies + ships + stores), radar, build — each
  // a panel under the Window Law (GroundPanel below), opened from the
  // side-tab rail. One panel at a time keeps the field readable.
  const [panel, setPanel] = useState<"command" | "radar" | "build" | null>(null);
  // TURRET HANDLING state (Nov 4 2026) — declared HERE, above every
  // effect that names it: an effect's dependency array is evaluated
  // during render, so a state it reads must already exist (a TDZ
  // here crashed every GroundView mount — drive-caught).
  const [groundTurretId, setGroundTurretId] = useState<string | null>(null);
  // (Slice 6's panel-yield seam stood here — it exited pointer lock
  // when a panel opened. The lock is gone (Nov 25 2026, the mouse
  // is a clicker), so panels simply own the mouse, as they always
  // should have.)
  // The device mute, mirrored for the SOUND IS OFF pill (fix-wave-2's
  // proven silent-walk cause; the ground never showed the pill, so a
  // muted walk read as "the game has no sound").
  const [muted, setMuted] = useState<boolean>(() => sound.muted);
  // Radar readout, refreshed while the radar panel stands open.
  const [radarState, setRadarState] = useState<{
    tower: boolean;
    contacts: RadarContact[];
    /** THE LONGEYE WATCH (Nov 12 2026): presence-grade state when no
     *  counting tower stands but a friendly Longeye covers the
     *  viewer — presence yes, headcount never (no count, no kinds). */
    longeye: { present: boolean; nearestDistM: number | null; nearestBearingDeg: number | null } | null;
  }>({ tower: false, contacts: [], longeye: null });
  // THE RADAR DISC (owner, Nov 2 2026): the always-on orientation
  // glass under the compass — hero at center, the whole front on one
  // picture. Window Law: full → chip → gone; the Radar rail tab
  // brings it back. The model rebuilds from the live refs four times
  // a second while the glass stands (the panel tick's own pattern).
  const [discMode, setDiscMode] = useState<"full" | "chip" | "off">("full");
  const discModeRef = useRef<"full" | "chip" | "off">("full");
  discModeRef.current = discMode;
  const [discModel, setDiscModel] = useState<RadarDiscModel | null>(null);
  // THE RADAR DESIGNATION (the keystone seam, owner, Nov 8 2026):
  // the last mark tapped on the disc, resolved — identity + the
  // bearing-weapons read — in one record the target spoke wheel
  // hangs off (the effect beside resolveMarkTap raises it).
  const [radarDesignation, setRadarDesignation] = useState<RadarDesignation | null>(null);
  const radarDesignationRef = useRef<RadarDesignation | null>(null);
  radarDesignationRef.current = radarDesignation;
  // SHIP FIRE CONTROL (Nov 26 2026 — game/ship-fire-control.ts): the
  // Logistics rundown + the Gunner panel stand in the seated ship
  // stack. The shipboard paint book is a SERVER record
  // (GameState.shipPaints, shipPaintFn); this mirror refreshes off
  // each verb's returned state — the logistics wheel's own
  // fire-and-note pattern — so it seeds empty on ground entry until
  // the first shipPaintFn answer lands (named in the checkpoint).
  // The tick re-reads the live refs (fight members, ship pose) while
  // a panel stands open.
  const [shipfcPanel, setShipfcPanel] = useState<"rundown" | "gunner" | null>(null);
  const [shipPaintBook, setShipPaintBook] = useState<PaintRecord[]>([]);
  const [shipfcLockId, setShipfcLockId] = useState<string | null>(null);
  const [, setShipfcTick] = useState(0);
  useEffect(() => {
    if (!shipfcPanel) return;
    const iv = setInterval(() => setShipfcTick((n) => n + 1), 750);
    return () => clearInterval(iv);
  }, [shipfcPanel]);
  // TARGET LOCK (owner, Nov 12 2026 — game/ground/target-lock.ts):
  // the seated vehicle's gun lock, seeded by a designation that names
  // a BODY (a presence designation can never seed it — presence is
  // not a firing solution). The frame loop steps it every frame;
  // the fire block reads it. Fire stays manual — the lock only
  // chooses and holds the target.
  const vehLockRef = useRef<VehicleLock | null>(null);
  const lockBrokeRef = useRef<{ targetId: string; atS: number } | null>(null);
  // THE COCKPIT (owner doctrine, Nov 8 2026; built Nov 9 2026): the
  // dash's frame record — the frame loop publishes the REAL steer
  // input here every frame (the value stepBuggy/stepShip step on),
  // the 4 Hz seat tick publishes speed/power/mode; CockpitDash's
  // own rAF consumes it (the wheel turns on this, nothing else).
  // The course is the standing designation resolved by the disc
  // tick into a bearing read (game/ground/cockpit-dash).
  const cockpitFrameRef = useRef<CockpitFrame>(emptyCockpitFrame());
  // THE COCKPIT SKIN'S HANDS (rooms 5+6 integration, Nov 23 2026):
  // the dash wheel is a REAL steering hand — its drag writes this
  // channel and the frame loop adds it into the very steerIn the
  // judges step on (so the wheel both turns the machine and turns
  // WITH it, one truth). The aim stick's drag feeds the look
  // pipeline through the loop's own pushLook (assigned in the
  // effect that owns it) — the same pipe every look drag rides.
  const dashSteerRef = useRef(0);
  const dashLookRef = useRef<((dx: number, dy: number, nowMs: number) => void) | null>(null);
  // THE MACHINE DOOR (boarding fix, Nov 23 2026): the board
  // intent's one-shot latch for the frame loop — fired (or settled
  // after its grace) exactly once per held intent; re-armed in the
  // render body whenever no intent stands.
  // The seat's mounting verbs, handed to the frame loop through a
  // ref (the vehPropsRef pattern): the handlers are declared below
  // the loop in the component body, so the loop reaches them here —
  // assigned in the render body right after their definitions.
  const vehSeatHandlersRef = useRef<{ mountBuggy: () => void; takeShip: () => void } | null>(null);
  // (The board-door latch refs themselves are declared above
  // vehPropsRef — the render body's re-arm touches them there.)
  const [cockpitCourse, setCockpitCourse] = useState<CockpitCourse | null>(null);
  const cockpitCourseKeyRef = useRef<string>("");
  // THE MARK READOUT (hud fix, Nov 22 2026): the tapped radar
  // mark's spoken answer, recomposed on the disc tick beside the
  // cockpit course (same designation, same live truth) and stood
  // as the disc caption stack's first line. Own marks: name +
  // exact distance. Enemies: presence-grade only — class, bearing
  // word, distance BAND; a number for an enemy never exists here.
  const [markRead, setMarkRead] = useState<string | null>(null);
  const markReadKeyRef = useRef<string>("");
  // WAYPOINTS (owner, Nov 9 2026): the player's navigation marks
  // on THIS ground. The view holds the book while it stands; every
  // change rides onWaypoints home (the host posts the sync verb).
  // The host's copy flows back in as the prop — the effect below
  // reseeds only when the prop's content actually changes, so a
  // local edit is never stomped by its own echo.
  // THE STITCH SPAN: on a stitched home ground the book ranges
  // the WORLD (planet marks at a neighbour's section must survive
  // every sanitize on the way through); everywhere else the field.
  const wpSpan = planetStitch ? WORLD_WAYPOINT_SPAN : FIELD_WAYPOINT_SPAN;
  const wpSpanRef = useRef(wpSpan);
  wpSpanRef.current = wpSpan;
  const [wpBook, setWpBook] = useState<WaypointBook>(() => sanitizeWaypointBook(waypoints ?? null, wpSpan));
  const wpBookRef = useRef<WaypointBook>(wpBook);
  wpBookRef.current = wpBook;
  const wpPropKeyRef = useRef<string>(JSON.stringify(waypoints ?? null));
  useEffect(() => {
    const key = JSON.stringify(waypoints ?? null);
    if (key === wpPropKeyRef.current) return;
    wpPropKeyRef.current = key;
    setWpBook(sanitizeWaypointBook(waypoints ?? null, wpSpanRef.current));
  }, [waypoints]);
  const applyWpBook = (next: WaypointBook) => {
    wpPropKeyRef.current = JSON.stringify(next);
    setWpBook(next);
    if (onWaypoints) onWaypoints(next);
  };
  const [navOpen, setNavOpen] = useState(false);
  const navOpenRef = useRef(false);
  navOpenRef.current = navOpen;
  // The panel's live pose feed (the disc tick publishes it while
  // the panel stands — the radar panel's own cadence pattern).
  const [navPose, setNavPose] = useState<{ x: number; z: number; yaw: number } | null>(null);
  // The glass long-press's pending offer: a point on the ground
  // the player is asked to confirm as a waypoint.
  const [wpOffer, setWpOffer] = useState<{ x: number; z: number } | null>(null);
  // THE PATROL CLIP (owner, Nov 26 2026): the route draft a squad
  // wheel's PATROL spoke opens. Waypoints collect from taps on the
  // radar — the radar is the planning surface from where he stands;
  // he does not walk each point. From the second point on, the
  // EXECUTE control stands floating at the side, waiting — he can
  // keep adding points and commits anytime, at his own pace (THE
  // WAITING-EXECUTE PATTERN: nothing forces a finish order, the
  // commit control never rushes him). The ref mirror feeds the
  // disc tick, which plots the draft's points on the glass as he
  // drops them.
  const [patrolDraft, setPatrolDraft] = useState<{ squadN: number; name: string; points: { x: number; z: number }[] } | null>(null);
  const patrolDraftRef = useRef<{ squadN: number; name: string; points: { x: number; z: number }[] } | null>(null);
  patrolDraftRef.current = patrolDraft;
  /** A tap (or a held press) on the glass while the clip stands:
   *  invert it through the glass's own projection — the nav
   *  waypoint's door (discTapToScene) — and drop the next point. */
  const addPatrolPoint = (pt: { x: number; y: number }) => {
    const spot = discTapToScene(
      pt,
      discModel?.rimM ?? 0,
      poseRef.current ?? scene.spawn,
      beachhead.sectors?.length ?? 1,
    );
    if (!spot) return;
    sound.click();
    setPatrolDraft((d) => (d ? { ...d, points: [...d.points, spot] } : d));
  };
  /** EXECUTE: the draft becomes the squad's standing route. The
   *  engine verb judges the minimum itself; the clip closes either
   *  way and the squad answers in the log (CALL AND VERIFY). */
  const executePatrol = () => {
    const d = patrolDraftRef.current;
    const pp = partyRef.current;
    if (!d || !pp) return;
    sound.click();
    setSquadPatrolRoute(pp, d.squadN, d.points);
    setRadioLog([...pp.log]);
    setPatrolDraft(null);
  };
  // ---- THE FOUR DOORS (owner, Nov 26 2026) -----------------------
  // The section's built doors stand in this state for the visit
  // (colony-record persistence is the named staging-post-shaped
  // seam in the checkpoint — not faked here). Placement is armed
  // from BUILD MODE (the overland stand's build panel) and the
  // spot is picked on the radar glass, the planning surface —
  // the same inversion the patrol clip drops its waypoints by.
  const [doors, setDoors] = useState<GroundDoor[]>([]);
  const doorsRef = useRef<GroundDoor[]>([]);
  doorsRef.current = doors;
  const [doorArm, setDoorArm] = useState(false);
  const [doorSpot, setDoorSpot] = useState<{ x: number; z: number } | null>(null);
  const doorSpotRef = useRef<{ x: number; z: number } | null>(null);
  doorSpotRef.current = doorSpot;
  const doorSeqRef = useRef(0);
  const addDoorSpot = (pt: { x: number; y: number }) => {
    const spot = discTapToScene(
      pt,
      discModel?.rimM ?? 0,
      poseRef.current ?? scene.spawn,
      beachhead.sectors?.length ?? 1,
    );
    if (!spot) return;
    sound.click();
    setDoorSpot(spot);
  };
  const placeDoorHere = () => {
    if (!doorSpot) return;
    doorSeqRef.current += 1;
    const r = placeDoor(doorsRef.current, `door-${doorSeqRef.current}`, doorSpot.x, doorSpot.z);
    if (!r.ok) return; // the cap is gated in the panel; a refusal here stays silent rather than lying
    sound.click();
    setDoors(r.doors);
    setDoorSpot(null);
    setDoorArm(false);
  };
  const strikeDoorHere = (id: string) => {
    sound.click();
    setDoors((ds) => strikeDoor(ds, id));
  };
  // THE CROSSING OFFER: while the hero stands on the ground within
  // a door's radius, the nearest door names itself as a crossing.
  // Read on the radar's own 250 ms cadence — a chip, not a loop.
  const [nearDoor, setNearDoor] = useState<(GroundDoor & { distM: number }) | null>(null);
  useEffect(() => {
    if (camMode === "overland") {
      setNearDoor(null);
      return;
    }
    const read = () => {
      const pose = poseRef.current;
      if (!pose) return;
      const near = nearestCrossableDoor(doorsRef.current, scene.door, pose.x, pose.z);
      setNearDoor((prev) => (prev?.id === near?.id ? prev : near));
    };
    read();
    const id = window.setInterval(read, 250);
    return () => window.clearInterval(id);
    // THE DEPS MUST NOT NAME `scene` (Nov 30 2026, ground-wall hunt):
    // the deps array is evaluated during render, but `const scene`
    // is declared far below (at the scene build) — naming it here
    // threw a temporal-dead-zone ReferenceError on EVERY GroundView
    // render, and the StageBoundary caught it as "a record it
    // couldn't read" on the home ground and every beachhead. The
    // callback above still reads the render's `scene` closure (safe:
    // it runs after the render completes). The scene is built from
    // the beachhead prop, so the record itself is the true dep.
  }, [camMode, beachhead]);
  // The arrival line — BARE TEXT (owner, Nov 9 2026: transient
  // reports are words, no box): spoken when the route advances.
  const [navNote, setNavNote] = useState<string | null>(null);
  const navNoteTimerRef = useRef<number | null>(null);
  const speakNavNote = (line: string) => {
    setNavNote(line);
    if (navNoteTimerRef.current) window.clearTimeout(navNoteTimerRef.current);
    navNoteTimerRef.current = window.setTimeout(() => setNavNote(null), 3000);
  };
  /** THE MEDPACK DOOR (health bars, Nov 26 2026): clicking the
   *  hero's bar is the heal verb. The hero IS the player's own
   *  body on this ground (distance 0 — inside the 5 m throw by
   *  construction; the auto-run case belongs to other heroes,
   *  and the ground fields no second hero with an hp01 truth
   *  today — named in the checkpoint). The pack that feeds the
   *  throw lands with the resupply crew's pack record; until it
   *  merges, the click speaks the empty-hands case honestly —
   *  NEED stated, the doors named — never silence, never a fake
   *  heal. When the pack record lands, THIS handler consumes a
   *  medpack and raises fight.heroHp01; the bar needs no change. */
  const healHeroFromPack = () => {
    const hp = fightRef.current?.heroHp01 ?? 1;
    if (hp >= 0.999) {
      sound.click();
      speakNavNote(t("ground.heroBar.whole", "Whole — no medpack needed."));
      return;
    }
    sound.error();
    speakNavNote(
      t("ground.heroBar.noMedpack", "No medpack in your pack — medpacks come from crates on the ground and the colony stores."),
    );
  };
  // The arrival judge's door into the frame loop: the loop runs
  // on refs, this ref is re-pointed at the render-fresh closure
  // every render (the door guide's own pattern).
  const wpArrivalKeyRef = useRef<() => void>(() => {});
  wpArrivalKeyRef.current = () => {
    const pose = poseRef.current;
    if (!pose) return;
    const arr = judgeWaypointArrival(wpBookRef.current, pose, wpSpanRef.current);
    if (!arr.arrived) return;
    applyWpBook(arr.book);
    speakNavNote(
      arr.next
        ? t("nav.arrivedNext", "⚑ {name} — reached. Next: {next}", { name: arr.arrived.name, next: arr.next.name })
        : t("nav.arrived", "⚑ {name} — reached", { name: arr.arrived.name }),
    );
    sound.click();
  };
  // The landing door into the frame loop (the wpArrivalKeyRef
  // pattern): autopilot's arrival finish lands the ship through the
  // ONE landing verb, park honesty and all.
  const vehLandKeyRef = useRef<() => void>(() => {});
  vehLandKeyRef.current = () => vehShipLand();
  // The horizon triangle's per-frame furniture (minimal nav mode):
  // the frame loop leans it toward the active mark, door-arrow
  // fashion, and writes its distance on it.
  const navArrowWrapRef = useRef<HTMLDivElement | null>(null);
  const navArrowRef = useRef<HTMLSpanElement | null>(null);
  const navArrowLabelRef = useRef<HTMLSpanElement | null>(null);
  // The standing designation's resolved scene point (the disc
  // tick inverts the course into it) — the "mark the designated"
  // door reads it. Null = no point stands (nothing designated, or
  // a presence, which has no point to give).
  const designationPointRef = useRef<{ kind: string; id: string; x: number; z: number } | null>(null);
  // The display mode, mirrored for the frame loop + the disc tick
  // (device record — his toggle, persisted there).
  const navModeRef = useRef(device.navMode);
  navModeRef.current = device.navMode;
  /** Set a mark at a ground point (every door funnels here): the
   *  cap refuses in the open, in bare words, with the way through
   *  named (the panel's delete path). */
  const addWaypointAt = (at: { x: number; z: number }) => {
    const r = addWaypoint(wpBookRef.current, at, undefined, wpSpan);
    if (!r.ok) {
      speakNavNote(t("nav.cap", "{cap} marks stand — delete one below to set another.", { cap: WAYPOINT_CAP }));
      setNavOpen(true);
      return;
    }
    applyWpBook(r.book);
    sound.click();
  };
  // THE COCKPIT STANDS exactly when the player is IN a machine
  // through its own eyes: seated (buggy or ship), first person,
  // HUD up. Third person is the outside view (no dash — he is
  // watching the machine, not sitting in it); on foot there is no
  // cockpit to sit in; under the hot switch the dash hides with
  // the chrome (the mini disc is the survivor there, as ruled).
  const cockpitUp = !!enableVehicles && vehMode !== "foot" && camMode === "first" && !hudOff;
  // The enemy-hero presence tracker + the member-position memory
  // its speed read needs (the disc tick owns both).
  const heroPresenceRef = useRef<HeroPresenceTracker | null>(null);
  // CREW LINES (Nov 9 2026): the Logistics wheel's sweep cooldown
  // (ew.ts's pencil, judged on this view's own clock) and the buggy
  // seat's driven-seconds accumulator — whole minutes ride home on
  // the 4 Hz beat beside the pilot flush (awardMechSeatXpFn; the
  // server judge pays only the buggy's recorded driver).
  const sweepReadyAtRef = useRef(0);
  const buggySeatSRef = useRef(0);
  const prevMemberPosRef = useRef<Map<string, { x: number; z: number }>>(new Map());
  const [discGunName, setDiscGunName] = useState<string | null>(null);
  // The build door's chosen spot + gun (item 12/13): the ghost in the
  // world and the ledger in the panel read the same selection.
  const [buildSpot, setBuildSpot] = useState<string | null>(null);
  const [buildKind, setBuildKind] = useState<string | null>(null);
  const buildGhostRef = useRef<{ bunkerId?: string; x?: number; z?: number; kind: string } | null>(null);
  // FREE PLACEMENT: the chosen ground for the next plant (the build
  // panel nudges it; the ghost stands on it). Seeded from the hero's
  // own boots when the build door opens — you plant where you stand,
  // then walk the ghost to better ground.
  const [freePos, setFreePos] = useState<{ x: number; z: number } | null>(null);
  // TURRET HANDLING: the standing turret the hero is at (the prompt)
  // and the one whose card stands open (the ground door of the card).
  const turretNearRef = useRef<string | null>(null);
  const turretPromptRef = useRef<HTMLDivElement | null>(null);
  const [turretNearName, setTurretNearName] = useState<string | null>(null);
  const turretNearNameRef = useRef<string | null>(null);
  // SCENE JOINERY (Nov 6 2026): standing at a parked machine offers
  // her radial wheel — the loop drives this prompt exactly as it
  // drives the turret prompt; React owns the tap.
  const vehNearRef = useRef<VehicleId | null>(null);
  const vehPromptRef = useRef<HTMLDivElement | null>(null);
  const [vehNearName, setVehNearName] = useState<string | null>(null);
  const vehNearNameRef = useRef<string | null>(null);
  // Which machine he stands at (the prompt's BOARD door names its
  // verb by kind — Drive for the buggy, Take up for the ship).
  const [vehNearKind, setVehNearKind] = useState<VehicleId | null>(null);
  const vehNearKindRef = useRef<VehicleId | null>(null);
  /** The near ship is DOWN (stranded-recovery fix, Nov 22 2026):
   *  the prompt then stands the Recovery door alone — no Board, no
   *  Work on a wreck, but the rescue door never leaves her side. */
  const [vehNearDown, setVehNearDown] = useState(false);
  const vehNearDownRef = useRef(false);
  // BUGGY LOAD (Nov 14 2026): the standing LOAD / UNLOAD door at the
  // machines themselves — driven by the same loop contract as the
  // prompts above. The offer names the verb the ground can honestly
  // raise here; the server judges the rest and its refusal line is
  // spoken verbatim in the receipt chip (loadNote).
  const loadPromptRef = useRef<HTMLDivElement | null>(null);
  const [loadOffer, setLoadOffer] = useState<"load" | "unload" | null>(null);
  const loadOfferRef = useRef<"load" | "unload" | null>(null);
  const [loadBusy, setLoadBusy] = useState(false);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const loadNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showLoadNote = (line: string, holdMs: number) => {
    setLoadNote(line);
    if (loadNoteTimer.current) clearTimeout(loadNoteTimer.current);
    loadNoteTimer.current = setTimeout(() => setLoadNote(null), holdMs);
  };
  // The wheel standing at a machine, and the motion snapshot taken
  // when it opened (the fit window's field gates judge by it).
  const [vehWheel, setVehWheel] = useState<VehicleId | null>(null);
  const [vehWheelMoving, setVehWheelMoving] = useState(false);
  const openVehWheel = (vehicle: VehicleId) => {
    const veh = vehRef.current;
    const moving = vehicle === "buggy"
      ? Math.abs(veh.buggy?.speed ?? 0) > 0.3
      : veh.ship != null && veh.ship.mode !== "parked";
    setVehWheelMoving(moving);
    setVehWheel(vehicle);
    sound.click();
  };
  // THE SEAT'S RECOVERY DOOR (pilot-recovery fix, Nov 21 2026): the
  // recovery window serves the machine the pilot is SITTING in — the
  // seat rides the open so the window's ledger and verbs name her.
  // Every door to it (the seat stack's standing button, the Machines
  // window's ship/buggy sections) comes through here: one open, one
  // window, keyed by the seat.
  const openSeatRecovery = (seat: VehicleId) => {
    sound.click();
    openWindow("seat-recovery", {
      key: seat,
      titleKey: "windows.seatRecoveryTitle",
      titleFallback: "Recovery",
      props: { seatVehicle: seat },
    });
  };
  // The hero's painted skins, loaded async (item 10): the loop reads
  // the ref; the vector figure stands until (and unless) art lands.
  const heroSkinRef = useRef<{ back: FigureSkin; front: FigureSkin } | null>(null);
  const heroIdRef = useRef<string | null>(heroId ?? null);
  heroIdRef.current = heroId ?? null;
  // DOWN ACCRUAL (Nov 9 2026): the venue mirror (the frame loop reads
  // refs, not props) and this stand's own run mark — a fall's downId
  // carries it, so the same member falling in two stands of the same
  // ground is two falls, never one stamp refusing the second.
  const downVenueRef = useRef<JudgedDownVenue>(downVenue ?? "other");
  downVenueRef.current = downVenue ?? "other";
  const downRunRef = useRef("");
  if (!downRunRef.current) downRunRef.current = Math.random().toString(36).slice(2, 10);
  // HIS NAMEPLATE (owner, Nov 2 2026): the name over his own head — the
  // posted hero's short name ("Ohya, Firstborn of the Giants" wears
  // "Ohya" on the ground); no hero posted reads as the commander he is.
  const heroPlateName = (): string => {
    const def = heroIdRef.current ? HERO_BY_ID[heroIdRef.current] : undefined;
    if (!def) return "Commander";
    return def.name.split(",")[0].trim() || def.name;
  };
  // POSTURES (item 3): the control edges the buttons/keys raise; the
  // loop consumes them once per frame into stepPosture. Lean is a
  // held toggle state, the rest are one-frame edges.
  const postureCtlRef = useRef<{ jump: boolean; kneel: boolean; prone: boolean; lean: LeanDir }>({
    jump: false,
    kneel: false,
    prone: false,
    lean: 0,
  });
  const [postureUi, setPostureUi] = useState<{ base: PostureState["base"]; lean: LeanDir }>({
    base: "stand",
    lean: 0,
  });
  const sendHail = (text: string) => {
    const party = partyRef.current; if (!party) return;
    // The crosshair's current mark rides every hail; only the ATTACK
    // order reads it (the designation), the rest ignore it.
    const r = partyHail(party, scene, fightRef.current, poseRef.current ?? scene.spawn, text, aimIdRef.current);
    setRadioLog([...party.log]);
    setCommsOpen(true);
    // A near miss leaves its nearest orders as chips; any other outcome
    // (a landed order, a clean ask-back) clears a stale suggestion.
    setHailSuggest(r && r.kind === "suggest" ? { squad: r.squad, orders: r.candidates } : null);
  };

  // THE MICROPHONE (item 6 — owner: "where'd the microphone go? I'd
  // rather much have that"): the shared push-to-talk lane, same as the
  // battle console's. The press asks for the mic when the browser has
  // not granted it yet (permissions law); a spoken hail is a typed hail
  // with a different pen — it rides sendHail into the same CALL AND
  // VERIFY radio. Typed hails below remain the always-working fallback.
  const lang = useLang();
  const mic = useVoiceMic(
    lang,
    (transcript) => {
      if (transcript.trim()) sendHail(transcript.trim());
    },
    () => sound.click(),
  );

  // QUICK ORDERS (item 5): the standing basic set as buttons — the
  // orders exist in the party engine but were reachable only by typing
  // an exact hail. Each button speaks the hail for BOTH squads through
  // the same radio (the squads answer in the log, CALL AND VERIFY);
  // the full twelve-order set stays reachable by typed/spoken hail.
  const quickOrder = (orderText: string) => {
    sound.click();
    sendHail(`Squad 1, ${orderText}`);
    sendHail(`Squad 2, ${orderText}`);
  };

  // THE TACTICS SET (owner, Nov 29 2026): the four standing postures
  // stand in the command offerings. A tap speaks the tactic hail
  // through the same radio — to the addressed squad when the panel
  // is addressed, to both squads otherwise. Clearing back to the
  // standard posture calls the verb directly, the way COVER ME
  // calls its order: the panel is a command surface, not a form.
  const quickTactic = (id: Tactic) => {
    sound.click();
    const words = TACTIC_READ[id].name.toLowerCase();
    if (commsSquad !== null) sendHail(`Squad ${commsSquad}, take ${words}`);
    else { sendHail(`Squad 1, take ${words}`); sendHail(`Squad 2, take ${words}`); }
  };
  const quickTacticClear = () => {
    sound.click();
    const party = partyRef.current; if (!party) return;
    const targets = commsSquad !== null ? [commsSquad] : party.squads.map((sq) => sq.n);
    for (const n of targets) setSquadTactic(party, n, null);
    setRadioLog([...party.log]);
  };

  // ---------- THE SPOKE WHEEL'S HOST + THE SQUAD DOORS ----------
  // (The Spoke Law, owner Nov 8 2026: the spoke opens instead of
  // standing controls; every wheel carries a comms spoke; a long
  // press is the comms fast door.) GroundView hosts the ONE wheel:
  // any surface raises a payload in the spoke store — a squad's
  // marker today; radar marks ride the radar crew's designation seam
  // into the same store when it banks.
  const spokePayload = useSyncExternalStore(subscribeSpokes, spokeSnapshot, spokeServerSnapshot);
  // ---------- THE MACHINES WINDOW (owner, Nov 8 + Nov 10 2026) ----------
  // The standing vehicle panel is DEAD: what it held now lives in a
  // real window of the shared window system ("vehicle-panel"), hosted
  // HERE because its content is this view's own truth (seat handlers,
  // HUD refs, the throttle lever). The ground renders only its DOOR
  // (the Machines button below) plus the frame while the store says
  // the window stands — drag/minimize/close/size/position/opacity all
  // ride the shared frame and store, like every other window.
  const winSnap = useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);
  const vehPanelWin = winSnap.windows.find((w) => w.kind === "vehicle-panel") ?? null;
  // ---------- THE BELT WINDOW (owner Window Law, Nov 11 2026) ------
  // The belt stand rides the same shared system as the Machines
  // window ("belt-stand"): its frame, drag, fold, close, size,
  // position and opacity are the store's and WindowFrame's. It
  // differs from the Machines window in ONE law: it DEFAULTS OPEN in
  // orbit — belt work is the point of being up there — so the ground
  // opens it when the orbit gate turns true. But the player's word
  // still rules the stay: the guard ref remembers that THIS stay's
  // open already fired, so a closed (or parked) stand never
  // self-opens again until the ship leaves orbit and comes back.
  // The store outlives the orbit stay (GroundView does not remount
  // between ground and orbit), so the stay's end sweeps the kind
  // shut wholesale — the next arrival starts framed and open again.
  const beltWin = winSnap.windows.find((w) => w.kind === "belt-stand") ?? null;
  // ---------- THE SECTOR SCAN WINDOW (Nov 21 2026) ----------------
  // The scan rides the same shared window system ("sector-scan").
  // It is a SHIP instrument: the Scan rail tab (ship seat only) is
  // its standing door, and two flight events open it unasked — a
  // belt transit's start (the pilot reads the sector he's flying
  // into) and the arrival itself — the belt stand's stay pattern.
  // Leaving the ship's seat sweeps it shut wholesale, and entering
  // a ground sweeps it too (the closed-on-entry law): the store
  // outlives both, so no stay inherits another stay's glass.
  const scanWin = winSnap.windows.find((w) => w.kind === "sector-scan") ?? null;
  useEffect(() => {
    closeWindowsOfKind("sector-scan");
  }, []);
  useEffect(() => {
    if (vehMode !== "ship") closeWindowsOfKind("sector-scan");
  }, [vehMode]);
  const beltOrbitGate =
    vehMode === "ship" && vehHud.shipMode === "flying" && vehHud.altitude >= 400;
  const beltStayRef = useRef(false);
  useEffect(() => {
    if (beltOrbitGate) {
      if (!beltStayRef.current) {
        beltStayRef.current = true;
        openWindow("belt-stand");
      }
    } else if (beltStayRef.current) {
      beltStayRef.current = false;
      closeWindowsOfKind("belt-stand");
    }
  }, [beltOrbitGate]);
  // CLOSED ON ENTRY, ALWAYS (the Nov 8 law: windows open when asked,
  // never on their own): the store outlives the ground by design, so
  // entering a ground sweeps this kind shut. Size/position/opacity
  // memory is the store's own and is NOT touched — only the open
  // state is scoped to the visit.
  useEffect(() => {
    closeWindowsOfKind("vehicle-panel");
  }, []);
  // Each frame's projected squad-marker spots (CSS px), written by
  // the render loop's plate pass; the marker layer pumps them onto
  // its DOM nodes without re-rendering React.
  const squadMarkersRef = useRef<SquadMarkerSpot[]>([]);
  // The party's slow truth for the markers (names, strength): the
  // party mutates inside refs, so a light signature sync mirrors
  // what the paint needs into state.
  const [partyUi, setPartyUi] = useState<SquadMarkerInfo[]>([]);
  useEffect(() => {
    const sync = () => {
      const p = partyRef.current;
      const next: SquadMarkerInfo[] = (p?.squads ?? []).map((sq) => ({
        n: sq.n, name: squadDisplayName(sq), kind: sq.kind,
        alive: squadAlive(sq), of: sq.members.length, hp01: squadHealth01(sq),
      }));
      setPartyUi((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    sync();
    const id = setInterval(sync, 400);
    return () => clearInterval(id);
  }, []);
  // Which squad the comms panel is addressed to (the comms spoke and
  // the long press both land here); null = the room at large.
  const [commsSquad, setCommsSquad] = useState<number | null>(null);
  // The rename sheet's target + draft (the wheel's rename spoke).
  const [renameN, setRenameN] = useState<number | null>(null);
  const [renameText, setRenameText] = useState("");

  /** COMMS, ADDRESSED (both doors — the wheel's comms spoke and the
   *  marker's long press call this one path): the panel opens
   *  speaking to this squad, its name on the address chip and its
   *  hail already in the box in the radio's own grammar. */
  const openSquadComms = (n: number) => {
    sound.click();
    setCommsSquad(n);
    setHailText(`Squad ${n}, `);
    setPanel(null);
    setCommsOpen(true);
  };

  /** THE SQUAD'S WHEEL (one click on its marker): the order book as
   *  spokes. Orders ride giveOrder — the engine under the radio — so
   *  a wheel order and a spoken hail land identically, and the squad
   *  answers in the log (CALL AND VERIFY). A wiped squad's order
   *  spokes stand with the honest word instead of firing into
   *  silence (Button Law). */
  const openSquadWheel = (n: number) => {
    const p = partyRef.current; if (!p) return;
    const sq = p.squads.find((q) => q.n === n); if (!sq) return;
    const name = squadDisplayName(sq);
    const rings = resolveSpokes("squad", (k, f) => t(k, f), (verb) => {
      if (verb.id === "comms") return { action: () => openSquadComms(n) };
      if (verb.id === "rename") return { action: () => { setRenameText(sq.name ?? ""); setRenameN(n); } };
      if (verb.id === "cover-me") {
        return {
          action: () => {
            const pp = partyRef.current; if (!pp) return;
            orderCoverMe(pp, poseRef.current ?? scene.spawn);
            setRadioLog([...pp.log]);
          },
        };
      }
      if (verb.id === "patrol-route") {
        // THE PATROL CLIP (owner, Nov 26 2026): the spoke opens the
        // route draft for this squad — waypoints are placed on the
        // radar from where he stands; EXECUTE waits at the side
        // from the second point on. A wiped squad's clip stands
        // with the honest word, like its order spokes.
        if (squadWiped(sq)) {
          return { hint: t("spoke.hint.squadDown", "{name} is down — no one answers.", { name }) };
        }
        return {
          action: () => {
            setPatrolDraft({ squadN: n, name, points: [] });
          },
        };
      }
      if (verb.id.startsWith("order.")) {
        const ord = verb.id.slice("order.".length) as GroundOrderName;
        if (squadWiped(sq)) {
          return { hint: t("spoke.hint.squadDown", "{name} is down — no one answers.", { name }) };
        }
        return {
          action: () => {
            const pp = partyRef.current; if (!pp) return;
            giveOrder(pp, scene, fightRef.current, n, ord, ord === "attack" ? aimIdRef.current : null);
            setRadioLog([...pp.log]);
          },
        };
      }
      return {};
    }, t("spoke.hint.unwired", "Not wired yet"));
    sound.click();
    openSpokeWheel({
      subject: { cls: "squad", id: String(n) },
      title: name,
      sub: t("ground.squad.standing", "{kind} · {alive} of {of} standing", {
        kind: troopLabel(sq.kind), alive: squadAlive(sq), of: sq.members.length,
      }),
      glyph: squadKindGlyph(sq.kind),
      rings,
    });
  };

  // THE HERO'S SKIN (item 10): load the posted hero's painted body art
  // — back AND front — and weather it like every ground figure. A hero
  // with no art (or art that fails to load) keeps the procedural
  // figure: heroSkinRef simply never fills.
  useEffect(() => {
    let live = true;
    let retryTimer: number | undefined;
    heroSkinRef.current = null;
    if (!heroId) return;
    const weather = (s: { canvas: HTMLCanvasElement; aspect: number }, seed: number) => {
      const g = s.canvas.getContext("2d");
      if (g) {
        const id = g.getImageData(0, 0, s.canvas.width, s.canvas.height);
        texturizeFigure(id.data, s.canvas.width, s.canvas.height, { seed, grime: 0.55, fleck: [216, 110, 40] });
        g.putImageData(id, 0, 0);
      }
      return { canvas: s.canvas, aspect: s.aspect };
    };
    const attempt = (isRetry: boolean) => {
      void (async () => {
        const [back, front] = await Promise.all([
          heroBodySkin(heroId, "back"),
          heroBodySkin(heroId, "front"),
        ]);
        if (!live) return;
        if (back && front) {
          heroSkinRef.current = { back: weather(back, 601), front: weather(front, 602) };
          return;
        }
        // THE SKIN RETRY (hud fix, Nov 22 2026): the hero HAS art
        // for both facings but a facing failed to arrive — one
        // more attempt after a breath before the procedural figure
        // stands for this ground. A hero with no art at all never
        // retries: his null is the truth, not a failure. (The
        // loader itself no longer caches failures — see
        // hero-skins.ts — so the retry reaches the wire afresh.)
        if (!isRetry && heroBodyArtSrc(heroId, "back") && heroBodyArtSrc(heroId, "front")) {
          retryTimer = window.setTimeout(() => { if (live) attempt(true); }, 2500);
        }
      })();
    };
    attempt(false);
    return () => {
      live = false;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [heroId]);

  // THE VEHICLE SKINS: the buggy's five painted masters + the
  // ship's painted art, loaded async like every skin on this ground.
  // Until they land (or if they fail), the machines simply don't draw
  // — a missing picture never breaks the ground. THE RACE'S OWN SKIN
  // (Nov 6 2026): the buggy wears the world's race — the same
  // raceLock read the troop skins below take — resolved through
  // buggy-skins' one race→skin resolver; an unlocked world falls
  // back to the base skin there.
  useEffect(() => {
    if (!enableVehicles) return;
    let live = true;
    // THE MODEL LAYER (buggy/ships ground bake, Nov 29 2026): the
    // buggy wears her race's real 3D model, baked to these same
    // masters — buggySkinModelFirst loads the baked master, and a
    // master that fails leaves the race's painting standing in its
    // place (the fallback is the painting, never a placeholder).
    for (const angle of BUGGY_ANGLES) {
      buggySkinModelFirst(WORLD_CONFIG_PUBLIC.raceLock, angle).then((skin) => {
        if (live && skin) vehRef.current.skins[angle] = skin;
      });
    }
    // THE BUGGY'S FINE HALF-STEPS (skin sweep, Nov 23 2026): when
    // her race's set carries the doubled frames, load all four and
    // raise fineSet — the draw then reads sixteen bearings around
    // her instead of eight. A race without a fine set leaves the
    // flag down and the coarse sweep stands untouched. The MODEL
    // fine set stands in front of the painted one (every race
    // carries the baked four); the painted set remains the read
    // for a race with no model entry.
    const fineSet = buggyModelFineArt(WORLD_CONFIG_PUBLIC.raceLock) ?? buggyRaceFineArt(WORLD_CONFIG_PUBLIC.raceLock);
    vehRef.current.fineSet = !!fineSet;
    vehRef.current.fineSkins = {};
    if (fineSet) {
      for (const angle of BUGGY_FINE_ANGLES) {
        artCanvas(fineSet[angle]).then((skin) => {
          if (live && skin) vehRef.current.fineSkins[angle] = skin;
        });
      }
    }
    if (shipArt) {
      artCanvas(shipArt).then((skin) => {
        if (live && skin) vehRef.current.shipSkin = skin;
      });
    }
    // THE SHIP'S VIEW MASTERS (ship-straight, Nov 14 2026): when
    // her class carries a five-painting set, load all five — the
    // draw picks by bearing (buggyViewBlend), so the chase seat
    // sees her stern, not her flank. A class without a set leaves
    // shipAngleSet false and the draw keeps the single elevation.
    // THE FRIGATE'S RACE MASTERS (Nov 29 2026): a frigate resolves
    // through the race-aware seam — her race's baked model masters
    // when the race is known, the class seam otherwise (the scout
    // reads exactly as she did).
    const angleSet = shipClass ? groundShipArtAnglesFor(shipClass, WORLD_CONFIG_PUBLIC.raceLock) : null;
    vehRef.current.shipAngleSet = !!angleSet;
    if (angleSet) {
      // A class change re-paints from empty — a stale master of
      // another hull never stands in for hers while hers load.
      vehRef.current.shipSkins = { back: null, backside: null, side: null, frontside: null, front: null };
      for (const angle of BUGGY_ANGLES) {
        artCanvas(angleSet[angle]).then((skin) => {
          if (live && skin) vehRef.current.shipSkins[angle] = skin;
        });
      }
      // HER FINE HALF-STEPS (skin sweep, Nov 23 2026): the scout's
      // doubled frames ride the same load — shipFineSet raises only
      // for a class that carries them.
      const shipFine = shipClass ? shipFineArtAnglesFor(shipClass, WORLD_CONFIG_PUBLIC.raceLock) : null;
      vehRef.current.shipFineSet = !!shipFine;
      vehRef.current.shipFineSkins = {};
      if (shipFine) {
        for (const angle of BUGGY_FINE_ANGLES) {
          artCanvas(shipFine[angle]).then((skin) => {
            if (live && skin) vehRef.current.shipFineSkins[angle] = skin;
          });
        }
      }
    } else {
      vehRef.current.shipFineSet = false;
      vehRef.current.shipFineSkins = {};
    }
    return () => { live = false; };
  }, [enableVehicles, shipArt, shipClass]);
  // SITE EXTRACTORS: the planted machines standing on this ground,
  //  mirrored into a ref for the draw loop; their keyed skins
  //  (chroma cutouts, extractor-art.ts) preload async — until a
  //  skin lands, that machine simply doesn't draw yet (the buggy
  //  rule: a missing picture never breaks the ground).
  const extRef = useRef<{ list: ReadonlyArray<{ x: number; z: number; status: ExtractorStatus }>; skins: Map<string, ExtractorSkin> }>({
    list: siteExtractors ?? [],
    skins: new Map(),
  });
  extRef.current.list = siteExtractors ?? [];
  // SITE TURRETS: the standing section guns, mirrored the same way;
  // their skins ride the shared turretSkinRef preload (every kind).
  const siteTurretRef = useRef<ReadonlyArray<{ x: number; z: number; kind: string; status: string }>>([]);
  siteTurretRef.current = siteTurrets ?? [];
  // The plant offer's mirror: deposits + the host's verb, read by the
  // loop beside the door's own offer.
  const plantRef = useRef<{ deposits: ReadonlyArray<{ idx: number; x: number; z: number; claimed: boolean }>; onPlant: ((depositIdx: number, x: number, z: number) => void) | null; target: number | null }>({
    deposits: siteDeposits ?? [],
    onPlant: onPlantExtractor ?? null,
    target: null,
  });
  plantRef.current.deposits = siteDeposits ?? [];
  plantRef.current.onPlant = onPlantExtractor ?? null;
  const plantPromptRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!siteExtractors || siteExtractors.length === 0) return;
    let live = true;
    const stash = (key: string, p: Promise<ExtractorSkin | null>) => {
      void p.then((skin) => {
        if (live && skin) extRef.current.skins.set(key, skin);
      });
    };
    for (let f = 0; f < EXTRACTOR_FRAME_COUNT; f++) stash(`frame:${f}`, extractorSkinFor("working", f * EXTRACTOR_FRAME_MS));
    stash("idle", extractorSkinFor("idle", 0));
    stash("starved", extractorSkinFor("starved", 0));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteExtractors && siteExtractors.length > 0]);
  // THE TROOPS' SKINS (ground skins v2, Oct 31 2026 — owner's walk:
  // "the troops on the ground I don't see any skins on them that have
  // been improved"): the colony's painted troop bodies — every kind,
  // front AND back — loaded once for the world's race and weathered
  // like every ground figure. Until they land (or for a race with no
  // shipped art), the party and staged lines keep the procedural
  // figure, exactly the fallback the hero seam documents.
  const troopSkinRef = useRef<Map<string, FigureSkin>>(new Map());
  // Each party member's last known heading (radians, the figure seam's
  // yaw convention) — a troop wears his FRONT when he faces the camera
  // and his BACK when he turns away (the Front Law), and a standing
  // troop keeps the last heading he moved on. `t` is the render-clock
  // stamp of that sighting: the animated seam reads a member's ground
  // speed off the distance he covered since it.
  const troopHeadRef = useRef<Map<string, { x: number; z: number; yaw: number; t: number }>>(new Map());
  // ANIMATED TROOP SHEETS (Nov 29 2026): the baked motion of the
  // rigged troops (troop-skins.ts TROOP_ANIM_ART) — loaded sheets by
  // `${kind}:${facing}:${clip}`, the loads in flight, each member's
  // attack clock (a fresh shot starts his attack clip), the set of
  // members seen alive (an alive→dead edge starts a death), and the
  // dying: members playing their death sheet once where they fell.
  const troopAnimSheetRef = useRef<Map<string, TroopAnimSheet>>(new Map());
  const troopAnimLoadingRef = useRef<Set<string>>(new Set());
  const troopAnimStateRef = useRef<Map<string, { attackStart: number; prevSinceShot: number; speed: number }>>(new Map());
  const troopAliveRef = useRef<Set<string>>(new Set());
  const dyingRef = useRef<Map<string, { kind: TroopType; x: number; z: number; facing: "front" | "back"; start: number }>>(new Map());
  /** Load one baked sheet into the anim ref (once; failures simply
   *  never land and the member keeps the still seam). Sheets are NOT
   *  texturized like the stills: a sheet is ~17× a still's pixels and
   *  the per-pixel weather pass would hitch a frame per sheet — the
   *  baked render carries the model's own paint already. */
  const ensureTroopAnimSheet = (kind: TroopType, facing: "front" | "back", clip: TroopAnimClip): void => {
    const race = WORLD_CONFIG_PUBLIC.raceLock;
    if (!race) return;
    const key = `${kind}:${facing}:${clip}`;
    if (troopAnimSheetRef.current.has(key) || troopAnimLoadingRef.current.has(key)) return;
    if (!troopAnimSheetDef(race, kind, facing, clip)) return;
    troopAnimLoadingRef.current.add(key);
    void troopAnimSheet(race, kind, facing, clip).then((sheet) => {
      troopAnimLoadingRef.current.delete(key);
      if (sheet) troopAnimSheetRef.current.set(key, sheet);
    });
  };
  useEffect(() => {
    let live = true;
    const race = WORLD_CONFIG_PUBLIC.raceLock;
    if (!race) return;
    void (async () => {
      const jobs: Array<Promise<void>> = [];
      let seed = 700;
      for (const kind of TROOP_TYPES) {
        for (const facing of ["back", "front"] as const) {
          const s = seed++;
          jobs.push(
            troopBodySkin(race, kind, facing).then((skin) => {
              if (!live || !skin) return;
              const g = skin.canvas.getContext("2d");
              if (g) {
                const id = g.getImageData(0, 0, skin.canvas.width, skin.canvas.height);
                texturizeFigure(id.data, skin.canvas.width, skin.canvas.height, { seed: s, grime: 0.6, fleck: [216, 110, 40] });
                g.putImageData(id, 0, 0);
              }
              troopSkinRef.current.set(`${kind}:${facing}`, { canvas: skin.canvas, aspect: skin.aspect });
            }),
          );
        }
      }
      await Promise.all(jobs);
    })();
    return () => {
      live = false;
    };
  }, []);

  // ANIMATED SHEETS PRELOAD: a race with baked motion warms the two
  // always-on clips (idle + walk, every kind, both facings) at mount;
  // run / attack / death load on first need through the same door and
  // the member wears the still until his sheet lands — the fallback
  // law, never a placeholder.
  useEffect(() => {
    const race = WORLD_CONFIG_PUBLIC.raceLock;
    if (!race || !TROOP_ANIM_ART[race]) return;
    for (const kind of TROOP_TYPES) {
      for (const facing of ["back", "front"] as const) {
        ensureTroopAnimSheet(kind, facing, "idle");
        ensureTroopAnimSheet(kind, facing, "walk");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // THE CHORUS'S SKINS (Chorus skins pass, Nov 1 2026 — the v2 round's
  // honest remainder: the enemy still wore the code-drawn hull while
  // the player's side wore paint): the painted Chorus bodies — every
  // kind, front AND back — loaded once and weathered with the Chorus
  // fleck, plus each body's hit-flash twin: the SAME painted body
  // red-lit (a light laid over the painting, never a different body).
  // Until they land, the patrol keeps the procedural chorusSkinCanvas
  // — exactly the fallback the hero and troop seams document.
  const chorusSkinRef = useRef<Map<string, FigureSkin>>(new Map());
  const chorusFlashRef = useRef<Map<string, FigureSkin>>(new Map());
  useEffect(() => {
    let live = true;
    void (async () => {
      const jobs: Array<Promise<void>> = [];
      let seed = 800;
      for (const kind of TROOP_TYPES) {
        for (const facing of ["back", "front"] as const) {
          const s = seed++;
          jobs.push(
            chorusBodySkin(kind, facing).then((skin) => {
              if (!live || !skin) return;
              const g = skin.canvas.getContext("2d");
              if (g) {
                const id = g.getImageData(0, 0, skin.canvas.width, skin.canvas.height);
                texturizeFigure(id.data, skin.canvas.width, skin.canvas.height, { seed: s, grime: 0.9, fleck: [150, 74, 40] });
                g.putImageData(id, 0, 0);
              }
              const body: FigureSkin = { canvas: skin.canvas, aspect: skin.aspect };
              chorusSkinRef.current.set(`${kind}:${facing}`, body);
              // The flash twin: the weathered painting under a red
              // light (source-atop fills only where the body is).
              const fc = document.createElement("canvas");
              fc.width = skin.canvas.width;
              fc.height = skin.canvas.height;
              const fg = fc.getContext("2d");
              if (fg) {
                fg.drawImage(skin.canvas, 0, 0);
                fg.globalCompositeOperation = "source-atop";
                fg.fillStyle = "rgba(248,80,80,0.55)";
                fg.fillRect(0, 0, fc.width, fc.height);
                chorusFlashRef.current.set(`${kind}:${facing}`, { canvas: fc, aspect: skin.aspect });
              }
            }),
          );
        }
      }
      await Promise.all(jobs);
    })();
    return () => {
      live = false;
    };
  }, []);

  // THE TURRETS' SKINS (turret ground presentation, Nov 2 2026 —
  // owner's walk: a freshly emplaced Trebuchet in this view was a grey
  // panel with the gun's painting pasted on it — "is that supposed to
  // be a turret?"): every kind's APPROVED cutout (turret art wave),
  // loaded once and stood on the figure seam by the frame loop as a
  // real machine on a mount — silhouette, contact shadow, honest
  // scale — instead of a texture on a box face. The cutouts load raw:
  // the paintings are the standard, never weathered here. Until a
  // kind's cutout lands, the loop stands its baked wall-slot figure in
  // — the same stand-in rule the hero and troop seams document.
  const turretSkinRef = useRef<Map<string, FigureSkin>>(new Map());
  useEffect(() => {
    let live = true;
    void (async () => {
      const jobs: Array<Promise<void>> = [];
      for (const kind of Object.keys(TEX_TURRET_BY_KIND)) {
        jobs.push(
          turretBodySkin(kind).then((skin) => {
            if (!live || !skin) return;
            turretSkinRef.current.set(kind, { canvas: skin.canvas, aspect: skin.aspect });
          }),
        );
      }
      await Promise.all(jobs);
    })();
    return () => {
      live = false;
    };
  }, []);

  // SKIN SHOW (Nov 15 2026): the colony's dress on this ground — the
  // equipped banner painting + trim id + whether this is home dirt,
  // mirrored into a ref for the frame loop (the stagingPosts pattern).
  // The banner painting loads through the same image→canvas seam as
  // every figure skin; until it lands, no flag flies (a missing
  // picture never breaks the ground — the stand-in rule).
  const showcaseRef = useRef<{ bannerArt: string | null; trimId: string | null; home: boolean }>({
    bannerArt: null,
    trimId: null,
    home: false,
  });
  showcaseRef.current = { bannerArt: bannerArt ?? null, trimId: trimId ?? null, home: homeBanner === true };
  const bannerSkinRef = useRef<FigureSkin | null>(null);
  const bannerSkinUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const url = bannerArt ?? null;
    if (!url) {
      bannerSkinRef.current = null;
      bannerSkinUrlRef.current = null;
      return;
    }
    if (bannerSkinUrlRef.current === url) return;
    bannerSkinUrlRef.current = url;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (!live || img.naturalWidth === 0 || img.naturalHeight === 0) return;
      if (bannerSkinUrlRef.current !== url) return;
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      const g = cv.getContext("2d");
      if (!g) return;
      g.drawImage(img, 0, 0);
      bannerSkinRef.current = { canvas: cv, aspect: img.naturalWidth / img.naturalHeight };
    };
    img.src = url;
    return () => {
      live = false;
    };
  }, [bannerArt]);

  // THE WRECKS' SKINS (turret death, Nov 3 2026 — train marriage):
  // every kind's WRECK cutout, loaded the same way and stood by the
  // figure seam when the box's wrecked verdict reads true. Until a
  // wreck cutout lands, the loop stands the baked wreck-slot figure
  // (fallbackTurretWreckSkin, at the bake seam below).
  const turretWreckSkinRef = useRef<Map<string, FigureSkin>>(new Map());
  useEffect(() => {
    let live = true;
    for (const kind of Object.keys(TEX_TURRET_BY_KIND)) {
      const img = new Image();
      img.onload = () => {
        if (!live || img.naturalWidth === 0 || img.naturalHeight === 0) return;
        const cv = document.createElement("canvas");
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        const g = cv.getContext("2d");
        if (!g) return;
        g.drawImage(img, 0, 0);
        turretWreckSkinRef.current.set(kind, { canvas: cv, aspect: img.naturalWidth / img.naturalHeight });
      };
      img.src = turretWreckSpriteUrl(kind);
    }
    return () => {
      live = false;
    };
  }, []);

  // THE LONGEYE WATCH (owner, Nov 12 2026 — game/ground/longeye-radar.ts):
  // the friendly Longeyes STANDING on this ground — the viewer's own
  // fielded packs (gp- boxes) and emplaced Longeyes on bunkers he
  // holds or is aligned with. Standing only: a wreck gives no
  // coverage, and a tower still building does not stand yet.
  const standingLongeyeTowers = (): LongeyeTowerStand[] => {
    const boxes = sceneRef.current?.boxes ?? [];
    const bunkerById = new Map(beachhead.bunkers.map((b) => [b.id, b] as const));
    const out: LongeyeTowerStand[] = [];
    for (const box of boxes) {
      if (box.kind !== "turret" || box.kitKind !== "longeye-post") continue;
      if (box.wrecked) continue;
      if (box.buildProgress !== undefined && box.buildProgress < 1) continue;
      if (box.id.startsWith("gp-")) {
        out.push({ id: box.id, x: box.cx, z: box.cz });
        continue;
      }
      const b = box.bunkerId ? bunkerById.get(box.bunkerId) : undefined;
      if (!b) continue;
      const h = holderOf(b, viewerColonyId, holderRelationOf);
      if (h === "mine" || h === "aligned") out.push({ id: box.id, x: box.cx, z: box.cz });
    }
    return out;
  };

  // THE RADAR'S TICK: while the panel stands open, re-read the tower's
  // contacts twice a second from the fight the judge is running.
  useEffect(() => {
    if (panel !== "radar") return;
    const read = () => {
      const pose = poseRef.current ?? scene.spawn;
      const members = fightRef.current?.members ?? [];
      const base = radarRead(beachhead, viewerColonyId, pose, members);
      // The Longeye's presence read rides beside the tower's count:
      // it never feeds the counting list (presence ≠ headcount) —
      // the panel shows it as its own state, and only when the
      // viewer actually stands inside a friendly tower's coverage.
      const towers = standingLongeyeTowers();
      const covered = longeyeCoveringTowers(towers, pose).length > 0;
      const presence = covered ? longeyePresenceContacts(towers, pose, members) : [];
      setRadarState({
        ...base,
        longeye: covered
          ? {
              present: presence.length > 0,
              nearestDistM: presence[0]?.distM ?? null,
              nearestBearingDeg: presence[0]?.bearingDeg ?? null,
            }
          : null,
      });
    };
    read();
    const id = window.setInterval(read, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, beachhead, viewerColonyId]);

  // THE DISC'S TICK: while the glass stands (full or chip), rebuild
  // its picture from the live refs — the hero's pose, the scene's
  // standing turrets, the beachhead's holders, the forward bases, the
  // radarRead contacts (the tower's counting read, or — no tower —
  // the fight read: sight / engagement, Hans Nov 26 2026)
  // and the optics' selected gun. Four reads a second: the cone
  // tracks a turn, a capture recolors a blip, a selected Trebuchet
  // draws its ring — without a render storm.
  useEffect(() => {
    // The cockpit's scope is the machine's own instrument: while
    // the dash stands, the tick keeps the picture live even when
    // the standing disc's window is closed (its mini dress already
    // ignores that state under the hot switch — same law).
    if (discMode === "off" && !cockpitUp) return;
    const read = () => {
      const pose = poseRef.current ?? scene.spawn;
      const gated = radarRead(beachhead, viewerColonyId, pose, fightRef.current?.members ?? []);
      const memberById = new Map((fightRef.current?.members ?? []).map((m) => [m.id, m] as const));
      // THE SPLIT (presence law, owner, Nov 8 2026): enemy TROOPS
      // plot as red dots; an enemy HERO never plots — his gated
      // contact becomes a presence OBSERVATION (bearing + range +
      // his activity), and the tracker turns his own movement and
      // fire into the firmness of his warning sector. A hero in a
      // machine arrives the same way when machine sources land:
      // the machine's speed and fire ARE his activity (one
      // commander per machine). HERO_CONTACT_KINDS is empty by
      // fact today — no hero-class kind fights on the ground yet —
      // so every contact below is a troop, exactly as before.
      const heroObservations: HeroPresenceObservation[] = [];
      // radarRead hands back only lawful contacts: the tower's full
      // read, or the fight read when no tower stands (the enemies in
      // the fight you're in plot red — Hans, Nov 26 2026). Hero
      // OBSERVATIONS below stay tower-gated by the presence law.
      const troopContacts = gated.contacts.filter((c) => !HERO_CONTACT_KINDS.has(c.kind));
      if (gated.tower) {
        for (const c of gated.contacts) {
          if (!HERO_CONTACT_KINDS.has(c.kind)) continue;
          const m = memberById.get(c.id);
          if (!m) continue;
          const prev = prevMemberPosRef.current.get(m.id);
          const speed = prev ? Math.hypot(m.x - prev.x, m.z - prev.z) / 0.25 : 0;
          heroObservations.push({ id: m.id, bearingDeg: c.bearingDeg, distM: c.distM, speedMps: speed, fired: m.sinceShot < 0.35 });
        }
      }
      for (const m of fightRef.current?.members ?? []) prevMemberPosRef.current.set(m.id, { x: m.x, z: m.z });
      if (!heroPresenceRef.current) heroPresenceRef.current = createHeroPresence();
      const heroPresence = heroPresenceRef.current.tick(0.25, heroObservations);
      // THE LONGEYE WATCH (owner, Nov 12 2026): presence-grade
      // contacts under a standing friendly Longeye join the disc as
      // dots — the same presence language as the tower's dots,
      // never a count (the counting PANEL stays the tower's alone).
      // A wrecked or still-building Longeye extends nothing.
      const longeyeIds = longeyePresenceContacts(
        standingLongeyeTowers(),
        pose,
        fightRef.current?.members ?? [],
      ).map((c) => c.id);
      const contactIds = new Set([...troopContacts.map((c) => c.id), ...longeyeIds]);
      const contacts = [...contactIds]
        .map((id) => memberById.get(id))
        .filter((m): m is NonNullable<typeof m> => !!m)
        .map((m) => ({ id: m.id, x: m.x, z: m.z }));
      const bunkers =
        beachhead.bunkers.length > 0
          ? beachhead.bunkers.map((b) => ({ id: b.id, nx: b.x, ny: b.y, holder: holderOf(b, viewerColonyId, holderRelationOf) }))
          : scene.boxes
              .filter((box) => box.kind === "bunker")
              .map((box) => {
                const n = sceneToNorm(box.cx, box.cz);
                return { id: box.bunkerId ?? box.id, nx: n.nx, ny: n.ny, holder: box.holder ?? ("none" as const) };
              });
      const ownBunkers = new Set(
        beachhead.bunkers.filter((b) => holderOf(b, viewerColonyId) === "mine").map((b) => b.id),
      );
      const turrets = scene.boxes
        .filter((box) => box.kind === "turret" && (box.id.startsWith("gp-") || (box.bunkerId ? ownBunkers.has(box.bunkerId) : false)))
        .map((box) => ({ id: box.id, x: box.cx, z: box.cz }));
      // HIS OWN MACHINES + SQUADS for the disc (owner, Nov 6 2026 —
      // radar detail: his assets read exact, by kind; the buggy must
      // be findable). Vehicles from the vehicle ref's live stands;
      // squads from the party's stands (living squads only, one mark
      // per squad — a place, not a headcount).
      const veh = vehRef.current;
      const vehicles: { id: string; kind: "buggy" | "ship"; x: number; z: number; commandShip?: boolean }[] = [];
      if (veh.buggy) vehicles.push({ id: "buggy", kind: "buggy", x: veh.buggy.x, z: veh.buggy.z });
      // His one ship IS the command ship (the field calls her by
      // that name) — she carries the model's commandShip flag, the
      // crown's slot, until his halo-or-dot pick lands.
      if (veh.ship) vehicles.push({ id: "ship", kind: "ship", x: veh.ship.x, z: veh.ship.z, commandShip: true });
      // SQUADS + AVATARS for the disc (owner, Nov 8 2026 — heroes
      // on the radar, marked): a squad whose members stand
      // individually on the ground hands its members in as AVATARS
      // at their own memberOffset stands — the finer truth replaces
      // the unit mark. A squad inside a bunker, whose members do
      // not stand, keeps its one unit mark. All his own people:
      // relation "mine" (other players' avatars join this feed,
      // colored aligned/neutral, when their grounds exist).
      const troops: { id: string; x: number; z: number }[] = [];
      const avatars: { id: string; x: number; z: number; relation: "mine" }[] = [];
      for (const s of partyRef.current?.squads ?? []) {
        if (!s.members.some((m) => m.hp01 > 0)) continue;
        if (s.insideBunkerId) {
          troops.push({ id: `squad-${s.n}`, x: s.x, z: s.z });
          continue;
        }
        s.members.forEach((m, mi) => {
          if (m.hp01 <= 0) return;
          const off = memberOffset(mi);
          avatars.push({ id: `avatar-${s.n}-${mi}`, x: s.x + off.dx, z: s.z + off.dz, relation: "mine" });
        });
      }
      const o = opticsRef.current;
      const seat = o && o.on && o.selectedId ? opticsSeat(o, o.selectedId) : null;
      const gun =
        seat && seat.kind !== "gods-eye" ? { kind: seat.kind as TurretKind, x: seat.x, z: seat.z } : null;
      setDiscGunName(seat && seat.kind !== "gods-eye" ? opticsSeatName(seat) : null);
      setDiscModel(
        buildRadarDisc({
          beachhead,
          viewerColonyId,
          hero: pose,
          bunkers,
          turrets,
          vehicles,
          troops,
          avatars,
          heroPresence,
          bases: (forwardBasesRef.current ?? []).map((s) => ({ id: s.id, nx: s.x, ny: s.y })),
          contacts,
          gun,
          // HIS WAYPOINTS (owner, Nov 9 2026): his own marks plot
          // exact, flags on the glass, the active one flagged.
          // FULL-NAV ranges ride only in full mode — the minimal
          // picture carries no numbers, by his toggle.
          waypoints: [
            ...wpBookRef.current.list.map((w) => ({
              id: w.id, name: w.name, x: w.x, z: w.z, active: w.id === wpBookRef.current.activeId,
            })),
            // THE PATROL ROUTE ON THE GLASS (Nov 26 2026): while
            // the clip stands, its points plot numbered in his
            // order as he drops them; once a route is EXECUTEd,
            // its points stay on the glass while the squad walks
            // it — the point he is headed for flagged active.
            ...(patrolDraftRef.current
              ? patrolDraftRef.current.points.map((pt, i) => ({
                  id: `patrol-draft-${i}`, name: String(i + 1), x: pt.x, z: pt.z, active: false,
                }))
              : (partyRef.current?.squads ?? [])
                  .filter((sq) => sq.order === "patrol" && sq.patrolRoute && sq.patrolRoute.length >= 2)
                  .flatMap((sq) =>
                    (sq.patrolRoute ?? []).map((pt, i) => ({
                      id: `patrol-${sq.n}-${i}`, name: String(i + 1), x: pt.x, z: pt.z, active: i === sq.patrolWp,
                    })),
                  )),
            // THE BUILT DOORS ON THE GLASS (Nov 26 2026): his own
            // crossings plot beside the command door the disc
            // already carries — findable from anywhere, and while
            // build mode arms a placement, the chosen spot plots
            // as the door-to-be.
            ...doorsRef.current.map((d) => ({
              id: `door-${d.id}`, name: "🚪", x: d.x, z: d.z, active: false,
            })),
            ...(doorSpotRef.current
              ? [{ id: "door-spot", name: "🚪?", x: doorSpotRef.current.x, z: doorSpotRef.current.z, active: true }]
              : []),
          ],
          ranges: navModeRef.current === "full",
          // THE DOOR (NO DEATH-DODGE): the command center's door
          // stands on the glass, exact, always — the one way out,
          // findable from anywhere on the front.
          door: { x: scene.door.x, z: scene.door.z },
        }),
      );
      // The nav panel's pose feed, while the panel stands.
      // (Waypoint ARRIVAL is judged in the frame loop below — it
      // must fire in either nav mode, disc open or shut.)
      if (navOpenRef.current) setNavPose({ x: pose.x, z: pose.z, yaw: pose.yaw });
      // THE COCKPIT'S COURSE (cockpit build): the standing
      // designation — set by a tap on ANY radar, this dash's
      // included — resolved here, from this tick's own arrays, into
      // the bearing read the binnacle speaks. A CONTACT reads its
      // live stand (the designation record carries it); his own
      // marks resolve from the same collections the glass plots;
      // bunkers and bases read in normalized coords through the
      // norm door; a PRESENCE resolves to its sector's bearing and
      // NOTHING more — no distance exists for it, by law.
      const d = radarDesignationRef.current;
      let course: CockpitCourse | null = null;
      if (d) {
        const sectors = beachhead.sectors?.length ?? 1;
        if (d.entityKind === "presence") {
          const p = heroPresence.find((h) => h.id === d.entityId);
          if (p) course = { kind: "presence", markKind: "presence", absDeg: p.bearingDeg };
        } else if (d.entityKind === "contact") {
          course = { kind: "point", markKind: "contact", ...courseToScenePoint(pose, { x: d.x, z: d.z }, sectors) };
        } else if (d.entityKind === "door") {
          course = { kind: "point", markKind: "door", ...courseToScenePoint(pose, scene.door, sectors) };
        } else if (d.entityKind === "turret") {
          const s = turrets.find((x) => x.id === d.entityId);
          if (s) course = { kind: "point", markKind: "turret", ...courseToScenePoint(pose, s, sectors) };
        } else if (d.entityKind === "buggy" || d.entityKind === "ship") {
          const v = vehicles.find((x) => x.id === d.entityId);
          if (v) course = { kind: "point", markKind: d.entityKind, ...courseToScenePoint(pose, v, sectors) };
        } else if (d.entityKind === "squad") {
          const s = troops.find((x) => x.id === d.entityId);
          if (s) course = { kind: "point", markKind: "squad", ...courseToScenePoint(pose, s, sectors) };
        } else if (d.entityKind === "avatar") {
          const a = avatars.find((x) => x.id === d.entityId);
          if (a) course = { kind: "point", markKind: "avatar", ...courseToScenePoint(pose, a, sectors) };
        } else if (d.entityKind === "bunker") {
          const b = bunkers.find((x) => x.id === d.entityId);
          if (b) course = { kind: "point", markKind: "bunker", ...courseToNormPoint(pose, b, sectors) };
        } else if (d.entityKind === "base") {
          const b = (forwardBasesRef.current ?? []).find((s) => s.id === d.entityId);
          if (b) course = { kind: "point", markKind: "base", ...courseToNormPoint(pose, { nx: b.x, ny: b.y }, sectors) };
        } else if (d.entityKind === "waypoint") {
          const w = wpBookRef.current.list.find((x) => x.id === d.entityId);
          if (w) course = { kind: "point", markKind: "waypoint", ...(stitchPropsRef.current ? courseDirect(pose, w) : courseToScenePoint(pose, w, sectors)) };
        }
      }
      // THE NAV COURSE (owner, Nov 9 2026): when NO designation
      // stands, the ACTIVE waypoint is the course — the dash
      // reads the road he is on, not a blank. A designation wins
      // while it stands (he tapped a mark on purpose); clearing
      // it hands the glass back to the route.
      if (!course) {
        const aw = activeWaypoint(wpBookRef.current);
        if (aw) {
          course = {
            kind: "point",
            markKind: "waypoint",
            ...(stitchPropsRef.current ? courseDirect(pose, aw) : courseToScenePoint(pose, aw, beachhead.sectors?.length ?? 1)),
          };
        }
      }
      // The designated mark's SCENE POINT, stashed for the nav
      // panel's "mark the designated" door: inverted from the
      // course's own bearing + true distance through the disc's
      // axis scales (courseToScenePoint run backwards), so the
      // door drops the waypoint where the glass actually reads
      // the mark. A presence designation never lands here — its
      // course has no distance to invert, by law.
      if (d && course?.kind === "point") {
        const sectors = beachhead.sectors?.length ?? 1;
        const spanX = Math.max(1, sectors) * SECTION_M;
        const a = (course.absDeg * Math.PI) / 180;
        // A stitched waypoint's course is TRUE metres (courseDirect)
        // — it inverts 1:1, not through the beachhead scale fiction.
        const direct = !!stitchPropsRef.current && d.entityKind === "waypoint";
        designationPointRef.current = {
          kind: d.entityKind,
          id: d.entityId,
          x: pose.x + (Math.sin(a) * course.distM) / (direct ? 1 : spanX / FIELD_W),
          z: pose.z + (Math.cos(a) * course.distM) / (direct ? 1 : SECTION_M / FIELD_D),
        };
      } else {
        designationPointRef.current = null;
      }
      const courseKey = course ? JSON.stringify(course) : "";
      if (courseKey !== cockpitCourseKeyRef.current) {
        cockpitCourseKeyRef.current = courseKey;
        setCockpitCourse(course);
      }
      // THE MARK READOUT (hud fix, Nov 22 2026): composed from the
      // SAME course the binnacle reads — one truth, two mouths.
      // Only a standing DESIGNATION speaks (the active-waypoint
      // course fallback never does: he didn't tap that). Own marks
      // read name + exact distance; a contact or a presence reads
      // class + bearing word + distance BAND — the scan intel law
      // holds on this surface exactly as on the glass: an enemy's
      // exact range is never composed, so it can never be shown.
      let read: string | null = null;
      if (d && course) {
        const fmtM = (m: number) => `${Math.round(m).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")} m`;
        const relDeg = ((course.absDeg - (pose.yaw * 180) / Math.PI) % 360 + 360) % 360;
        const bearingKeys = [
          "ground.radarDisc.bearingAhead", "ground.radarDisc.bearingAheadRight",
          "ground.radarDisc.bearingRight", "ground.radarDisc.bearingBehindRight",
          "ground.radarDisc.bearingBehind", "ground.radarDisc.bearingBehindLeft",
          "ground.radarDisc.bearingLeft", "ground.radarDisc.bearingAheadLeft",
        ] as const;
        const bearingFallbacks = ["ahead", "ahead right", "right", "behind right", "behind", "behind left", "left", "ahead left"];
        const bi = Math.round(relDeg / 45) % 8;
        const bearing = t(bearingKeys[bi], bearingFallbacks[bi]);
        const bandOf = (m: number): string =>
          m < 150
            ? t("ground.radarDisc.bandClose", "close")
            : m < 600
              ? t("ground.radarDisc.bandMid", "mid range")
              : t("ground.radarDisc.bandFar", "far off");
        const distM = course.kind === "point" ? course.distM : null;
        switch (d.entityKind) {
          case "presence": {
            const p = heroPresence.find((h) => h.id === d.entityId);
            read = t("ground.radarDisc.readPresence", "Enemy presence — {bearing}, {band}", {
              bearing, band: bandOf(p?.distM ?? Number.POSITIVE_INFINITY),
            });
            break;
          }
          case "contact":
            read = t("ground.radarDisc.readContact", "Enemy contact — {bearing}, {band}", {
              bearing, band: bandOf(distM ?? Number.POSITIVE_INFINITY),
            });
            break;
          case "waypoint": {
            const w = wpBookRef.current.list.find((x) => x.id === d.entityId);
            if (distM !== null) read = t("ground.radarDisc.readNamed", "{name} · {m}", { name: w?.name ?? t("ground.radarDisc.kindWaypoint", "waypoint"), m: fmtM(distM) });
            break;
          }
          case "ship":
            if (distM !== null) read = t("ground.radarDisc.readNamed", "{name} · {m}", { name: shipLabel ?? t("vehicle.ship", "Ship"), m: fmtM(distM) });
            break;
          case "buggy":
            if (distM !== null) read = t("ground.radarDisc.readBuggy", "Buggy · {m}", { m: fmtM(distM) });
            break;
          case "turret":
            if (distM !== null) read = t("ground.radarDisc.readTurret", "Turret · {m}", { m: fmtM(distM) });
            break;
          case "squad": {
            const n = /^squad-(\d+)$/.exec(d.entityId)?.[1];
            if (distM !== null) read = t("ground.radarDisc.readSquad", "Squad {n} · {m}", { n: n ?? "", m: fmtM(distM) });
            break;
          }
          case "avatar":
            if (distM !== null) read = t("ground.radarDisc.readAvatar", "Your troop · {m}", { m: fmtM(distM) });
            break;
          case "bunker":
            if (distM !== null) read = t("ground.radarDisc.readBunker", "Bunker · {m}", { m: fmtM(distM) });
            break;
          case "base":
            if (distM !== null) read = t("ground.radarDisc.readBase", "Forward base · {m}", { m: fmtM(distM) });
            break;
          case "door":
            if (distM !== null) read = t("ground.radarDisc.readDoor", "The door — your way out · {m}", { m: fmtM(distM) });
            break;
          default:
            break;
        }
      }
      const readKey = read ?? "";
      if (readKey !== markReadKeyRef.current) {
        markReadKeyRef.current = readKey;
        setMarkRead(read);
      }
    };
    read();
    const id = window.setInterval(read, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discMode, beachhead, viewerColonyId, cockpitUp]);

  // The build ghost follows the panel's selection into the world.
  useEffect(() => {
    if (panel !== "build" || !buildKind) {
      buildGhostRef.current = null;
    } else if (freePlacement && freePos) {
      buildGhostRef.current = { x: freePos.x, z: freePos.z, kind: buildKind };
    } else if (buildSpot) {
      buildGhostRef.current = { bunkerId: buildSpot, kind: buildKind };
    } else {
      buildGhostRef.current = null;
    }
  }, [panel, buildSpot, buildKind, freePlacement, freePos]);

  // FREE PLACEMENT: opening the build door seeds the chosen ground
  // from the hero's own position — plant where you stand. The hero's
  // first pose can land a few frames AFTER the panel opens, so the
  // seed retries briefly instead of leaving the panel unseeded.
  useEffect(() => {
    if (panel !== "build" || !freePlacement) {
      if (freePos) setFreePos(null);
      return;
    }
    if (freePos) return;
    const seed = () => {
      const pose = poseRef.current;
      if (!pose) return false;
      setFreePos(wrapScenePoint({
        // OPEN BORDERS (Nov 9 2026): the marker seeds where the hero
        // STANDS — out in the country if that's where he is. THE WRAP
        // (Nov 10 2026): the seed wraps like every step (same swap as
        // the nudge above).
        x: Math.round(pose.x),
        z: Math.round(pose.z),
      }));
      return true;
    };
    if (seed()) return;
    const iv = setInterval(() => { if (seed()) clearInterval(iv); }, 250);
    const stop = setTimeout(() => clearInterval(iv), 5000);
    return () => { clearInterval(iv); clearTimeout(stop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, freePlacement, freePos]);
  const firingRef = useRef(false);
  // AUTO FIRE (owner's ruling, Nov 2 2026): the latching trigger.
  // The device record's toggle arms it; while armed, every trigger
  // DOWN-edge (pad press, Space tap, the locked mouse's click)
  // flips this latch instead of merely holding — the loop reads the
  // latch as the trigger, and kills it the moment the toggle is off
  // or the fight is not live, so it can never outlive its welcome.
  const autoFireRef = useRef(false);
  const flipAutoFire = () => {
    if (!deviceSnapshot().autoFire) return;
    autoFireRef.current = !autoFireRef.current;
    setAutoFireUi(autoFireRef.current);
  };
  const killAutoFire = () => {
    if (!autoFireRef.current) return;
    autoFireRef.current = false;
    setAutoFireUi(false);
  };
  // THE HERO'S PACK (owner, Nov 20 2026): "I need to be carrying
  // supplies in my backpack in order to shoot my gun — that's
  // just all there is to it." The ledger (game/ground/hero-pack)
  // holds the ground session's mirror of the colony stores the
  // host hands this ground, plus what the hero has loaded onto
  // his back at the Command panel. The gun debits the pack per
  // round in the frame loop; the pad's count chip and the
  // Command panel read the same truth through packUi.
  const packRef = useRef<HeroPack | null>(null);
  const packPropSeenRef = useRef<number | null>(null);
  const [packUi, setPackUi] = useState<{ stores: number; pack: number }>({ stores: 0, pack: 0 });
  const syncPackUi = () => {
    const p = packRef.current;
    if (p) setPackUi({ stores: p.stores, pack: p.pack });
  };
  // The stores mirror follows the host's count: the first
  // sighting seeds it; a later change moves the mirror by the
  // same delta, so local loads and debits are never silently
  // overwritten by a refresh.
  useEffect(() => {
    if (homeSupplies == null) return;
    const incoming = Math.max(0, Math.floor(homeSupplies));
    if (!packRef.current) {
      packRef.current = createHeroPack(incoming);
      packPropSeenRef.current = incoming;
    } else if (packPropSeenRef.current !== incoming) {
      const delta = incoming - (packPropSeenRef.current ?? incoming);
      packRef.current.stores = Math.max(0, packRef.current.stores + delta);
      packPropSeenRef.current = incoming;
    }
    syncPackUi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSupplies]);
  // The pad's spoken line (Button Law): a gate is SPOKEN in one
  // plain line beside the pad, with the door to its fix — never
  // a silent dead control. One dry receipt per dry event: the
  // flag re-arms when supplies move into the pack.
  const [padNote, setPadNote] = useState<string | null>(null);
  const [padNoteGo, setPadNoteGo] = useState(false);
  const padNoteTimer = useRef<number | null>(null);
  const packDryRef = useRef(false);
  const showPadNote = (text: string, go: boolean) => {
    setPadNote(text);
    setPadNoteGo(go);
    if (padNoteTimer.current) window.clearTimeout(padNoteTimer.current);
    padNoteTimer.current = window.setTimeout(() => {
      // The line clears; the pack-dry guard re-arms with it,
      // so the NEXT distinct press speaks the gate again (a
      // held trigger still speaks once — the guard resets
      // only once the line is gone).
      packDryRef.current = false;
      setPadNote(null);
    }, 6000);
  };
  const speakPackGate = () => {
    showPadNote(t("ground.pack.empty", "No supplies in your pack — your gun can't shoot."), true);
    sound.error();
  };
  const loadPackAmount = (amount: number) => {
    const p = packRef.current;
    if (!p) return;
    if (loadPack(p, amount) > 0) {
      packDryRef.current = false;
      setPadNote(null);
    }
    syncPackUi();
  };
  // FEED SUPPLIES — PACK → BUGGY (owner, Nov 26 2026): on foot,
  // beside your own buggy, seed her gun feed from the pack. The
  // session pack adapts to the field-pack shape for the one call
  // (field-pack.ts owns the verb); her feed aboard persists home
  // through the vehicle record, as every buggy truth does.
  const seedBuggyAmount = (amount: number) => {
    const p = packRef.current;
    const buggy = vehRef.current.buggy;
    if (!p || !buggy) return;
    const fp: FieldPack = { supplies: p.pack, goods: {}, medpacks: { standard: 0, strong: 0 }, modules: [] };
    const r = seedBuggyFromPack(fp, buggy, amount);
    if (r.moved > 0) {
      p.pack = fp.supplies;
      packDryRef.current = false;
      syncPackUi();
      showPadNote(
        t("ground.pack.seeded", "Seeded {n} supplies into the buggy — her gun stays fed ({feed} aboard).", {
          n: r.moved,
          feed: Math.floor(buggyFeedSupplies(buggy)),
        }),
        false,
      );
    } else if (r.error) {
      showPadNote(r.error, true);
      sound.error();
    }
  };
  // THE FIRING THUMB STEERS (Slice 3): the fire pad registers its own
  // pointer here on press; the loop's move handler reads the same ref
  // and steers the look at the fine-aim rate while the pad is held.
  const steerRef = useRef<{ id: number; lx: number; ly: number }>({ id: -1, lx: 0, ly: 0 });
  // DOUBLE-TAP AUTO FIRE (owner, Nov 20 2026): the pad reads
  // two presses in quick succession as the auto-fire toggle —
  // this ref is the first press's timestamp (0 = none live).
  const padTapRef = useRef(0);
  // THE TRIGGER'S CORE (rooms 5+6 integration, Nov 23 2026): the
  // fire pad's press logic, lifted out of its JSX so the cockpit
  // dash's FIRE — on the buggy's aim stick, standalone + movable
  // in the ship — speaks the EXACT same press: the seat's refusal
  // at idle, the double-tap auto latch (500 ms, the pad's own
  // law), the pack gate spoken on the press. The pad keeps its
  // pointer capture + firing-thumb steering around this core.
  const firePressCore = (nowMs: number) => {
    if (vehMode !== "foot") nameUnbackedFit();
    if (phase === "idle") {
      const refusal = vehMode !== "foot" ? seatedGunRefusalNow() : null;
      if (refusal) setVehNote(refusal);
      else startFight();
    }
    firingRef.current = true;
    if (nowMs - padTapRef.current <= 500) {
      padTapRef.current = 0;
      if (deviceSnapshot().autoFire) {
        flipAutoFire();
        sound.click();
      } else {
        showPadNote(t("ground.pack.autoOff", "Auto Fire is off — its switch lives in Controls."), false);
        sound.error();
      }
    } else {
      padTapRef.current = nowMs;
    }
    if (phase === "fighting" && vehMode === "foot" && (packRef.current?.pack ?? 0) < 1) {
      packDryRef.current = true;
      speakPackGate();
    }
  };
  const fireReleaseCore = () => {
    firingRef.current = false;
  };
  const shotsFiredRef = useRef(0);
  const fightIndexRef = useRef(session?.fightIndex ?? 0);
  const poseRef = useRef<Pose | null>(null);
  /** The member under the hero's crosshair, mirrored out of the
   *  frame loop (which owns lastAimId) so the radio can carry it:
   *  an ATTACK hail designates THIS body (owner, Nov 2 2026). */
  const aimIdRef = useRef<string | null>(null);

  /** TURRETS vs VEHICLES (Nov 12 2026): the fight's vehicle
   *  entities, read fresh from the live machines — the buggy
   *  wherever she stands, the ship when she's ON the ground
   *  (parked) or ALOFT inside the ground fight's reach
   *  (shipInGroundFight: flying/landing under the ceiling — flak's
   *  prey). Hull rides in the HP doors' judge units, velocity from
   *  pace and heading (the tracking ladder's read), the seat from
   *  the live mode. A wreck fields nothing: it is terrain. */
  const fightVehiclesFromMachines = (): FightVehicle[] => {
    const veh = vehRef.current;
    const out: FightVehicle[] = [];
    if (veh.buggy && !buggyDestroyed(veh.buggy)) {
      const fwd = forwardVec(veh.buggy.heading);
      out.push({
        id: "buggy",
        kind: "buggy",
        x: veh.buggy.x,
        z: veh.buggy.z,
        vx: fwd.x * veh.buggy.speed,
        vz: fwd.z * veh.buggy.speed,
        hullUnits: buggyJudgeHullUnits(veh.buggy),
        armorMult: hostEffectOfParts(modifierParts, { kind: "vehicle", ref: "buggy" }).armorMult,
        // ARMOR KINDS (weapons & armor wave): the fitted kind, its
        // remnant flag, and the live soak pool ride into the judge.
        armorKind: veh.buggy.platingKind ?? "plate",
        armorRemnant: veh.buggy.platingRemnant === true,
        armorPoolUnits: (veh.buggy.armorPoolPts ?? 0) / 100,
        holder: "mine",
        seated: veh.mode === "buggy",
      });
    }
    if (
      veh.ship &&
      !shipDestroyed(veh.ship) &&
      (veh.ship.mode === "parked" || shipInGroundFight(veh.ship))
    ) {
      const fwd = forwardVec(veh.ship.heading);
      out.push({
        id: "ship",
        kind: "ship",
        x: veh.ship.x,
        z: veh.ship.z,
        vx: fwd.x * veh.ship.speed,
        vz: fwd.z * veh.ship.speed,
        altitudeM: veh.ship.altitudeM,
        hullUnits: shipJudgeHullUnits(veh.ship),
        armorMult: hostEffectOfParts(modifierParts, { kind: "vehicle", ref: "ship" }).armorMult,
        armorKind: veh.ship.platingKind ?? "plate",
        armorRemnant: veh.ship.platingRemnant === true,
        armorPoolUnits: (veh.ship.armorPoolPts ?? 0) / 100,
        holder: "mine",
        seated: veh.mode === "ship",
      });
    }
    return out;
  };

  const startFight = () => {
    // The tap IS the audio gesture: attach the battle mix and put
    // the hero's ears at the listener (the deepened spatial seam).
    battleSfx.attach();
    battleSfx.setListenerPose(() => groundListenerPose(poseRef.current ?? { x: 0, z: 0, yaw: Math.PI, pitch: 0 }));
    // TURRET DEATH: the fight fields the scene's turret entities —
    // a wrecked box starts wrecked; a standing one can be killed.
    // TURRETS vs VEHICLES: it fields the machines too — turret fire
    // can finally land on them (the frame loop re-stamps the
    // entities from the live machines every step).
    fightRef.current = createFight(
      sceneRef.current!,
      beachhead.id,
      fightIndexRef.current,
      fightTurretsFromScene(sceneRef.current!),
      fightVehiclesFromMachines(),
    );
    // A fresh fight starts every optics circle full (the guns have
    // fired nothing in THIS fight; the last fight's orders die with it).
    if (opticsRef.current) resetOpticsCycles(opticsRef.current);
    // The ground's own guns re-stagger their clocks for the new fight.
    if (turretAutoRef.current) resetTurretAuto(turretAutoRef.current);
    firingRef.current = false;
    killAutoFire(); // a fresh fight starts with a cold trigger, always
    setHud({ hp: 1, alive: aliveCount(fightRef.current) });
    setPhase("fighting");
  };
  const fightAgain = () => {
    fightIndexRef.current += 1;
    sound.click();
    startFight();
  };

  // FORWARD BASES: the render loop reads the live list (staged counts
  // change while the commander stands there) through a ref.
  const forwardBasesRef = useRef<ForwardBaseSite[]>(forwardBases ?? []);
  forwardBasesRef.current = forwardBases ?? [];
  // TURRET HANDLING: the frame loop reads the live pack state (a gun
  // dismantled at the prompt must stop offering itself) through a ref.
  const packStateRef = useRef<TurretPackState | null>(packState ?? null);
  packStateRef.current = packState ?? null;
  // STAGING POSTS (Nov 14 2026): the scene sync and the fight layers
  // read the live post list through a ref, like the pack book. The
  // feed derivations are the post system's two faces in this view:
  // SOURCES (position + key) assign a planted turret its feed;
  // EXTRA FEED (key → store) strikes the fight's ledgers from it.
  const stagingPostsRef = useRef<StagingPost[]>(stagingPosts ?? []);
  stagingPostsRef.current = stagingPosts ?? [];
  // EXTRA FEED SOURCES (Nov 14 2026 posts; Nov 15 2026 supply
  // turrets): every non-bunker feed standing on this ground, in the
  // assignment's tiebreak order — the ground's staging posts first,
  // then its LIVE supply turrets (game/supply-feed.ts). SOURCES
  // (position + reach + key) assign a planted turret its feed;
  // EXTRA FEED (key → store) strikes the fight's ledgers from it.
  const ownSpotIdSet = (): ReadonlySet<string> =>
    new Set([beachhead.id, ...(freeSpotId ? [freeSpotId] : [])]);
  const groundFeedSources = (): FeedSource[] => [
    ...(stagingPostsRef.current ?? []).map((p) => ({
      key: stagingPostFeedKey(p.id),
      x: p.x,
      z: p.z,
      radiusM: STAGING_POST_FEED_RADIUS_M,
      store: p.store,
    })),
    ...supplyTurretFeedSources(packStateRef.current, Date.now(), ownSpotIdSet()),
  ];
  const groundExtraFeed = (): Map<string, number> =>
    new Map(groundFeedSources().map((s) => [s.key, s.store] as const));
  const fbDoorRef = useRef<HTMLDivElement | null>(null);
  const fbDoorSiteRef = useRef<string | null>(null);
  // The door prompt names the base it opens ("Enter Forward Base 2");
  // the loop mirrors the near base's name into state ONLY when it
  // changes, so the prompt never re-renders per frame.
  const [fbDoorName, setFbDoorName] = useState<string | null>(null);
  const fbDoorNameRef = useRef<string | null>(null);

  const sceneRef = useRef<GroundScene | null>(null);
  if (!sceneRef.current) {
    const built = buildGroundScene(beachhead, viewerColonyId, holderRelationOf);
    // Each planted base stands on this ground as a real box — it
    // blocks movement and sight like any structure, plated as the
    // player's own work. (Bases planted WHILE on the ground join the
    // scene on the next entry — the scene is built once per entry.)
    for (const s of forwardBases ?? []) {
      const c = normToMeters(s.x, s.y);
      built.boxes.push({
        id: `fbs-box-${s.id}`,
        kind: "bunker",
        cx: c.x,
        cz: c.z,
        hw: 12,
        hd: 6,
        height: 3.2,
        tex: TEX.bunkerMine,
        holder: "mine",
      });
    }
    // FIELDED PACK TURRETS (Oct 31 2026): a deployed pack stands on
    // the ground as a real machine too — the kit row above covers
    // emplaced kit; this row covers the pack record, on the same
    // shore-side line, one slot behind the kit row so the two
    // families never share a footprint. The construction is
    // fieldedPackBoxes — the same derivation the mid-session sync
    // re-reads when a turret is fielded while the player stands
    // here (Nov 14 2026: the next-entry rule below is STRUCK for
    // pack turrets; only the forward bases still join on re-entry).
    for (const b of fieldedPackBoxes(packState ?? null, beachhead, Date.now(), groundFeedSources(), ownSpotIdSet())) {
      built.boxes.push(b);
    }
    // STAGING POSTS (Nov 14 2026): a post standing on this ground is
    // a real box from entry — and one planted mid-session joins
    // through the same sync that reconciles the pack turrets.
    for (const b of stagingPostBoxes(stagingPostsRef.current)) {
      built.boxes.push(b);
    }
    sceneRef.current = built;
  }
  if (!partyRef.current) partyRef.current = createParty(sceneRef.current);
  const scene = sceneRef.current;

  // ---------- THE TACTICAL GOGGLE (owner, Nov 2 2026) ----------
  // The optics state is built once per ground entry from the scene
  // the view already stands on (game/ground/ground-optics.ts owns
  // the truth: seats, cycles, queues, the feed ledgers). React owns
  // the toggle + the rail's rendering; the frame loop steps the
  // model and turns its events into light and sound.
  const opticsRef = useRef<OpticsState | null>(null);
  if (!opticsRef.current) {
    opticsRef.current = createOpticsState(scene, beachhead, viewerColonyId, groundExtraFeed());
  }
  // ---------- THE GUNS SHOOT FOR THEMSELVES (owner, Nov 3 2026) --
  // The autonomous layer stands beside the goggle: the same scene's
  // own gun turrets (every kind, not just the rail's four) engage
  // the fight on their own clocks, drawing from the SAME per-bunker
  // depot books the optics state struck (game/ground/ground-turret-
  // auto.ts owns the truth; the frame loop steps it and renders).
  const turretAutoRef = useRef<TurretAutoState | null>(null);
  if (!turretAutoRef.current) {
    turretAutoRef.current = createTurretAutoState(scene, beachhead, viewerColonyId, opticsRef.current.supply, groundExtraFeed());
  }
  // ---------- MID-SESSION FIELDED SYNC (Nov 14 2026) ----------
  // The scene above is built once per entry — but a pack turret
  // fielded WHILE the player stands on this ground must join the
  // world in the same session: its body on the ground, its mark on
  // the radar disc, its watch in the Longeye read, its seat on the
  // Optics rail, its gun in the auto layer. (Owner-live, Nov 14: a
  // Longeye, a Gravitron and a Thunder deployed on home ground
  // wrote their records — the panel's book listed them standing —
  // and NONE of the world reads ever saw them until re-entry.)
  // Every one of those reads drinks from the scene or from a layer
  // derived from it, so the fix lives here at the shared seam: the
  // scene's gp- boxes are reconciled against the live pack book,
  // and the two derived layers re-sync by id (standing seats and
  // guns keep their clocks, queues and ledgers). Runs when the pack
  // book changes, and once a second while any fielded gun is still
  // on its build clock, so the scaffold rises live and the gun
  // stands the moment its thirty seconds are up.
  const fieldedSigRef = useRef<string>("");
  // The hauled stores' signature (key:store): stocking a supply
  // turret changes no box, but the live feed ledgers must top up in
  // the same session (turret-fire, Nov 18 2026).
  const feedSigRef = useRef<string>("");
  const syncFieldedIntoScene = () => {
    const sceneNow = sceneRef.current;
    if (!sceneNow) return;
    // STAGING POSTS (Nov 14 2026): the post boxes reconcile on the
    // same seam — a post planted (or struck) while the player stands
    // here joins (or leaves) the world, the radar and the fight
    // layers in the same session, and a turret's feed key follows
    // the post book (the bunkerId compare below carries it).
    const want = [
      ...fieldedPackBoxes(packStateRef.current, beachhead, Date.now(), groundFeedSources(), ownSpotIdSet()),
      ...stagingPostBoxes(stagingPostsRef.current),
    ];
    const wantIds = new Set(want.map((b) => b.id));
    let changed = false;
    for (let i = sceneNow.boxes.length - 1; i >= 0; i--) {
      const b = sceneNow.boxes[i];
      if ((b.id.startsWith("gp-") || b.id.startsWith("sp-box-")) && !wantIds.has(b.id)) {
        sceneNow.boxes.splice(i, 1);
        changed = true;
      }
    }
    for (const wb of want) {
      const ex = sceneNow.boxes.find((b) => b.id === wb.id);
      if (!ex) {
        sceneNow.boxes.push(wb);
        changed = true;
      } else if (
        ex.cx !== wb.cx ||
        ex.cz !== wb.cz ||
        ex.tex !== wb.tex ||
        ex.wrecked !== wb.wrecked ||
        ex.bunkerId !== wb.bunkerId ||
        ex.buildProgress !== wb.buildProgress
      ) {
        Object.assign(ex, wb);
        changed = true;
      }
    }
    // A store change alone (stocking through the turret's card) moves
    // no box, but it must still reach the layers: their strike tops
    // the live depot up by the store's growth.
    const feedSig = groundFeedSources().map((s) => `${s.key}:${s.store}`).join("|");
    const feedChanged = feedSig !== feedSigRef.current;
    feedSigRef.current = feedSig;
    if (changed || feedChanged) {
      if (opticsRef.current) syncOpticsSeats(opticsRef.current, sceneNow, beachhead, viewerColonyId, groundExtraFeed());
      if (turretAutoRef.current && opticsRef.current) {
        syncTurretAuto(turretAutoRef.current, sceneNow, beachhead, viewerColonyId, opticsRef.current.supply, groundExtraFeed());
      }
    }
  };
  useEffect(() => {
    syncFieldedIntoScene();
    // The sync reads refs + the mount's own beachhead by design;
    // packState is the trigger, not an input it closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packState, stagingPosts]);
  useEffect(() => {
    const iv = window.setInterval(() => {
      const ps = packStateRef.current;
      const sig =
        (ps?.fielded ?? []).map((f) => `${f.id}:${f.status}:${f.spotId}`).join("|") +
        "#" +
        groundFeedSources().map((s) => `${s.key}:${s.store}`).join("|");
      const anyBuilding = (ps?.fielded ?? []).some((f) => f.status === "building");
      if (!anyBuilding && sig === fieldedSigRef.current) return;
      fieldedSigRef.current = sig;
      syncFieldedIntoScene();
    }, 1000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [opticsOn, setOpticsOn] = useState(false);
  const opticsOnRef = useRef(false);
  const [opticsMsg, setOpticsMsg] = useState<string | null>(null);
  const opticsMsgTimer = useRef<number | null>(null);
  const sayOptics = (text: string) => {
    setOpticsMsg(text);
    if (opticsMsgTimer.current) window.clearTimeout(opticsMsgTimer.current);
    opticsMsgTimer.current = window.setTimeout(() => setOpticsMsg(null), 2800);
  };
  const toggleOptics = () => {
    const o = opticsRef.current;
    if (!o) return;
    const next = !o.on;
    o.on = next;
    opticsOnRef.current = next;
    setOpticsOn(next);
    if (next) {
      setCommsOpen(false);
      setPanel(null);
    }
  };
  const opticsSeatName = (seat: OpticsSeat): string =>
    seat.kind === "gods-eye"
      ? t("ground.optics.godsEye", "God's Eye — Heaven's Hammer")
      : (TURRETS[seat.kind]?.name ?? seat.kind);

  // ---------- THE DOOR IS THE ONLY WAY OUT (NO DEATH-DODGE) -------
  // Owner, Nov 6 2026: the "Back to the Cradle" button comes OFF the
  // ground entirely — no tap-to-leave. Two functions divide what the
  // old exit did, and neither may do the other's job:
  //
  //   showDoorGuide — THE ANSWER. Every control that used to ask for
  //   an exit (Escape, the radar glass, the victory panel's leave
  //   door, the stage chrome's ◀ Return via the ground-mode
  //   registry) raises this instead: the gate line, an edge-of-screen
  //   arrow leaning toward the door, a pillar of light over the
  //   command center. It completes NOTHING.
  //
  //   stepThroughDoor — THE STEP. Offered only by the door prompt
  //   while the hero stands AT the door (the loop drives the
  //   prompt's visibility off atDoor, exactly like the forward-base
  //   door's offer). It is the single completion of a leave in this
  //   view: the books close here — the fight has judged the hero on
  //   every frame of the walk, in the door's radius included (being
  //   AT the door is not being THROUGH it), and from the step on he
  //   is inside and safe. THE FALL is not an exit and is never
  //   gated — its eject rides exitRef raw, exactly as doctrine
  //   demands, and a hero who falls on the doorstep falls counted.
  const [doorGate, setDoorGate] = useState(false);
  // The door's answer — BARE TEXT, the nav note's family (owner,
  // Nov 9 2026: transient reports are words, no box): spoken when
  // a tap on the step cannot complete, so the tap is never met
  // with silence (door-fix, Nov 19 2026).
  const [doorNote, setDoorNote] = useState<string | null>(null);
  const doorNoteTimerRef = useRef<number | null>(null);
  const speakDoorNote = (line: string) => {
    setDoorNote(line);
    if (doorNoteTimerRef.current) window.clearTimeout(doorNoteTimerRef.current);
    doorNoteTimerRef.current = window.setTimeout(() => setDoorNote(null), 3000);
  };
  const doorGuideRef = useRef(false); // guidance live — the loop reads it
  // THE DOOR BEACON's edge state (owner ruling, Nov 20 2026,
  // corrected the same night): the loop drives sound's door beacon
  // POSITIONALLY — start asserted every frame inside the door's
  // range, stop every frame outside it — while these refs own only
  // the FLARE's edge: doorArmInit seeds it from the first frame's
  // truth, so a player who SPAWNS at the door (the entry pose
  // stands inside the range) gets no entry flare for the ground he
  // just arrived on, and a flare for every door he walks back to.
  // The beacon itself follows the corrected law with no spawn
  // carve-out: it sounds the whole time he stands in reach —
  // spawn included — and quits when he steps out. The flare
  // timestamp is the visual channel's clock.
  const doorInRangeRef = useRef(false);
  const doorArmInitRef = useRef(false);
  const doorFlareUntilRef = useRef(0);
  const doorArrowRef = useRef<HTMLDivElement | null>(null);
  const doorDistRef = useRef<HTMLSpanElement | null>(null);
  const doorPromptRef = useRef<HTMLDivElement | null>(null);
  /** The disc's focus ask, armed by a glass tap and honored only by
   *  a completed step (see GroundSession.mapFocus). A ref, never
   *  the session: an exit that never completes leaves nothing. */
  const mapFocusArmedRef = useRef(false);
  const showDoorGuide = () => {
    doorGuideRef.current = true;
    setDoorGate(true);
  };
  doorGuideKeyRef.current = showDoorGuide;
  // ---------- DOOR WALK-TO (Dec 1 2026, Hans's ruling) ----------
  // "When I click on the door, it should be automatically heading
  // towards the door." A door tapped from beyond its standing
  // radius — the step judged too far, the door's radar mark, a
  // machine's radar mark — arms THE WALK: the frame loop steers
  // his figure to the door by the same body path his own stick
  // feeds, and the door's own verb (the step, the board) fires on
  // arrival inside the radius. The tap's answer is movement; the
  // old refusal blip and "not at the door" note are retired for
  // living players. The fallen are never armed and never carried
  // (the Fall's books stay written — and no death-dodge: the
  // fight judges every frame of the walk, as it judges any walk
  // he steered himself).
  type DoorWalkTarget = { kind: "exit" } | { kind: "board"; vehicle: "buggy" | "ship" };
  const doorWalkRef = useRef<DoorWalkTarget | null>(null);
  const doorWalkWatchRef = useRef<{ dist: number; t: number }>({ dist: Infinity, t: 0 });
  const armDoorWalk = (target: DoorWalkTarget) => {
    if (fightRef.current?.phase === "fallen") return;
    if (vehRef.current.mode !== "foot") return;
    doorWalkRef.current = target;
    doorWalkWatchRef.current = { dist: Infinity, t: performance.now() };
    sound.click();
  };
  const stepThroughDoor = () => {
    const pose = poseRef.current;
    if (!pose) return;
    // THE TAP ALWAYS ANSWERS (door-fix, Nov 19 2026): the tap is
    // judged by doorTapVerdict — a pace wider than the prompt's
    // standing radius, so a boundary flicker can't refuse a man
    // whose prompt is standing; and past the margin the tap is
    // ANSWERED, never swallowed: the refusal blip, one plain line
    // naming the distance, and the door guide lit. The fallen are
    // offered nothing and answered nothing — the Fall's books are
    // already written, and no side door opens here.
    const verdict = doorTapVerdict(scene, pose.x, pose.z, fightRef.current?.phase === "fallen");
    if (verdict.kind === "silent") return;
    if (verdict.kind === "answer") {
      // THE WALK-TO (above): too far is no longer a refusal — the
      // figure heads for the door and this same step completes
      // itself on arrival. The guide lights as the walk's beacon.
      armDoorWalk({ kind: "exit" });
      showDoorGuide();
      return;
    }
    // HOLD ON ENTRY (ruled): entering the command center freezes the
    // covering squad exactly where it stands — it does not follow in.
    if (partyRef.current) heroEnteredCommand(partyRef.current);
    const s = sessionRef.current;
    if (s && mapFocusArmedRef.current) {
      const n = sceneToNorm(pose.x, pose.z);
      s.mapFocus = { x: n.nx, y: n.ny };
    }
    mapFocusArmedRef.current = false;
    // PRESENCE: the step is the body's way home — the stand clears
    // (the unmount flush sends the null), no ghost stands for a man
    // who walked through the door.
    presenceLeftRef.current = true;
    onExit();
  };

  // THE DISC'S TAP — the way home, not the wide view (re-ruled
  // Nov 6 2026). The tap lights the door's guidance and arms the
  // focus ask: when he later steps through, the wide view lands on
  // the stand he left. The tap itself never leaves — a commander
  // who taps the glass mid-fight and fights on has lost nothing
  // and dodged nothing.
  const tapDiscForGuide = () => {
    sound.click();
    mapFocusArmedRef.current = true;
    showDoorGuide();
  };

  // THE KEYSTONE RESOLVER (owner, Nov 8 2026): a tap on a radar
  // mark names an entity; this resolves the name into a
  // designation — the record the spoke wheel hangs off (identity +
  // bearing-weapons read, one place). THE TAP DESIGNATES; THE
  // SPOKE FIRES (the owner's target-spoke ruling, merged Nov 8
  // 2026): the immediate-fire half this resolver used to perform
  // (the squads' attack + the goggle's selected seat, on the tap
  // itself) is RETIRED into the target wheel's spokes below —
  // fireDesignator carries the squad attack, fireSeat carries the
  // seat's designate(), with the same spoken feedback.
  //   · an enemy TROOP contact: the designation stands with the
  //     member and the bearing read; the wheel offers the fire
  //     chain.
  //   · an enemy-hero PRESENCE: designated AS A MARK only. No
  //     squad designation, no optics designate, weapons empty BY
  //     LAW — no firing solution on an unrevealed hero; the wheel
  //     turns every fire spoke into the presence word.
  //   · his own marks (turret, machine, squad, avatar, base,
  //     bunker, door): the designation record stands with no verbs
  //     yet — the spoke framework assigns each class its verb set
  //     (and its comms spoke) when it lands.
  const resolveMarkTap = (mark: { kind: string; id: string }) => {
    const fight = fightRef.current;
    if (mark.kind === "waypoint") {
      // HIS OWN FLAG (owner, Nov 9 2026): tapping it designates
      // the mark AND seats it active — he tapped the place he
      // means to go; the course takes it from either read.
      const w = wpBookRef.current.list.find((x) => x.id === mark.id);
      if (!w) return;
      if (wpBookRef.current.activeId !== w.id) applyWpBook(setActiveWaypoint(wpBookRef.current, w.id, wpSpanRef.current));
      setRadarDesignation({ entityKind: "waypoint", entityId: w.id, memberId: null, presenceId: null, x: w.x, z: w.z, weapons: [] });
      sound.click();
      return;
    }
    if (mark.kind === "presence") {
      setRadarDesignation({ entityKind: "presence", entityId: mark.id, memberId: null, presenceId: mark.id, x: 0, z: 0, weapons: [] });
      sound.click();
      return;
    }
    if (mark.kind === "contact") {
      const m = fight && fight.phase === "fighting" ? fight.members.find((mm) => mm.id === mark.id && mm.state !== "dead") : undefined;
      if (!fight || !m) return;
      const o = opticsRef.current;
      setRadarDesignation({
        entityKind: "contact",
        entityId: m.id,
        memberId: m.id,
        presenceId: null,
        x: m.x,
        z: m.z,
        weapons: o ? bearingWeapons(o, fight) : [],
      });
      sound.click();
      return;
    }
    if (mark.kind === "door") {
      // THE DOOR'S OWN TAP (walk-to, Dec 1 2026): the same door as
      // tapping the door itself — the designation stands for the
      // record, and the figure walks to it; the step fires on
      // arrival. The Fall's books stay written: a fallen hero's
      // tap designates only (armDoorWalk refuses the fallen).
      setRadarDesignation({ entityKind: "door", entityId: mark.id, memberId: null, presenceId: null, x: scene.door.x, z: scene.door.z, weapons: [] });
      armDoorWalk({ kind: "exit" });
      showDoorGuide();
      sound.click();
      return;
    }
    if (mark.kind === "buggy" || mark.kind === "ship") {
      // HIS MACHINE'S TAP (walk-to, Dec 1 2026): GET IN is the
      // machine's door — the figure walks to her side and boards
      // on arrival, the mount verb's own radius the judge.
      setRadarDesignation({ entityKind: mark.kind, entityId: mark.id, memberId: null, presenceId: null, x: 0, z: 0, weapons: [] });
      armDoorWalk({ kind: "board", vehicle: mark.kind });
      sound.click();
      return;
    }
    // His own marks: the record stands; the wheel brings the verbs.
    setRadarDesignation({ entityKind: mark.kind, entityId: mark.id, memberId: null, presenceId: null, x: 0, z: 0, weapons: [] });
    sound.click();
  };

  // THE TARGET WHEEL (merge contract, Nov 8 2026): a CONTACT or
  // PRESENCE designation raises the fire chain's wheel. The host
  // callbacks are the retired immediate verbs, unchanged in
  // substance: fireDesignator = every standing squad takes the
  // mark (attack-my-target); fireSeat = select the seat, then its
  // designate() on the mark, with designateAt's own spoken
  // feedback (queued / no-feed / field-piece / building / wrecked).
  // A seat that cannot bear never reaches fireSeat — its spoke
  // stands with seatHint's words (Button Law).
  useEffect(() => {
    const d = radarDesignation;
    if (!d || (d.entityKind !== "contact" && d.entityKind !== "presence")) return;
    const speakResult = (r: ReturnType<typeof opticsDesignate>, seat: OpticsSeat | null | undefined) => {
      if (r.status === "fired") sound.click();
      else if (r.status === "queued" && seat) {
        sayOptics(t("ground.optics.queuedMsg", "{name} — fires there next, when its circle completes.", { name: opticsSeatName(seat) }));
      } else if (r.status === "refused" && seat) {
        if (r.reason === "no-feed") sayOptics(t("ground.optics.noFeedMsg", "No feed — the {name} stands silent until its bunker depot is stocked.", { name: opticsSeatName(seat) }));
        else if (r.reason === "field-piece") sayOptics(t("ground.optics.fieldMsg", "The {name} works its field — it has no aimed shot to command.", { name: opticsSeatName(seat) }));
        else if (r.reason === "building") sayOptics(t("ground.optics.buildingMsg", "The {name} is still building.", { name: opticsSeatName(seat) }));
        else if (r.reason === "wrecked") sayOptics(t("ground.optics.wreckedMsg", "The {name} is wrecked — its ruin stands where it fell. Clear it from the turret card to free the spot.", { name: opticsSeatName(seat) }));
      }
    };
    const seatHintFor = (b: { seatId: string; kind: string; reason: string | null }): string => {
      const o = opticsRef.current;
      const seat = o ? opticsSeat(o, b.seatId) : undefined;
      const name = seat ? opticsSeatName(seat) : b.kind;
      switch (b.reason) {
        case "no-feed": return t("ground.optics.noFeedMsg", "No feed — the {name} stands silent until its bunker depot is stocked.", { name });
        case "field-piece": return t("ground.optics.fieldMsg", "The {name} works its field — it has no aimed shot to command.", { name });
        case "building": return t("ground.optics.buildingMsg", "The {name} is still building.", { name });
        case "wrecked": return t("ground.optics.wreckedMsg", "The {name} is wrecked — its ruin stands where it fell. Clear it from the turret card to free the spot.", { name });
        case "optics-off": return t("spoke.hint.opticsOff", "The goggle is off — open Optics and the guns can bear.");
        case "no-fight": return t("spoke.hint.noFight", "No fight stands on this ground.");
        default: return t("spoke.hint.unwired", "Not wired yet");
      }
    };
    const fight = fightRef.current;
    const member = d.memberId && fight ? fight.members.find((mm) => mm.id === d.memberId) : undefined;
    const rings = buildTargetWheelRings(d, {
      t: (k, f) => t(k, f),
      fireDesignator: () => {
        const f2 = fightRef.current; const p = partyRef.current;
        if (!f2 || !p || !d.memberId) return;
        for (const sq of p.squads) {
          if (!squadWiped(sq)) giveOrder(p, scene, f2, sq.n, "attack", d.memberId);
        }
        setRadioLog([...p.log]);
      },
      fireSeat: (seatId: string) => {
        const f2 = fightRef.current; const o = opticsRef.current;
        if (!f2 || !o) return;
        selectOpticsSeat(o, seatId);
        const seat = opticsSeat(o, seatId);
        const r = opticsDesignate(o, f2, scene.boxes, { memberId: d.memberId, x: d.x, z: d.z });
        speakResult(r, seat);
      },
      seatHint: seatHintFor,
      comms: { hint: t("spoke.hint.noChannel", "No channel — the Chorus does not answer.") },
      presenceHint: t("spoke.hint.presence", "Presence only — no firing solution until he reveals himself."),
      unresolvedHint: t("spoke.hint.unresolved", "That seat does not stand on this ground."),
    });
    openSpokeWheel({
      subject: { cls: "target", id: d.entityId },
      title: d.entityKind === "presence"
        ? t("spoke.target.presenceTitle", "Enemy presence")
        : member
          ? troopLabel(member.kind)
          : t("spoke.target.title", "Designated target"),
      sub: d.entityKind === "presence"
        ? t("spoke.hint.presence", "Presence only — no firing solution until he reveals himself.")
        : undefined,
      glyph: "◎",
      rings,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radarDesignation]);

  // THE LOGISTICS WHEEL (crew-lines build, Nov 9 2026 — owner
  // ~20:42 EST: a button that says "Logistics" opens the spoke
  // wheel; the player runs the ship's brain himself). The host
  // reads are taken at the tap: the standing designation (paint
  // takes a CONTACT's true position; a PRESENCE can be jammed but
  // never painted — no firing solution by law), the presence
  // tracker's sweep, the ship's own power ledgers, and the comms
  // door. Paint and jam are server-judged (paintTargetFn /
  // jamTargetFn — reach, bends, and life are the server's call);
  // their answers land on the vehicle note line, the same voice
  // every other refusal on this ground uses. The wheel stands
  // only while he sits in the command ship — its button rides the
  // seated stack below.
  const openLogisticsWheel = () => {
    const d = radarDesignation;
    const veh = vehRef.current;
    const shipPower = veh.ship?.power ?? null;
    const paintTarget = d && d.entityKind === "contact"
      ? { id: d.entityId, x: d.x, z: d.z }
      : null;
    const paintHint = !d
      ? t("logi.hint.noDesignation", "Designate a mark on the radar first — painting takes a designated target.")
      : d.entityKind === "presence"
        ? t("logi.hint.presencePaint", "A presence is not a firing solution — he has to reveal himself before he can be painted.")
        : t("logi.hint.notTarget", "Paint takes a designated enemy — tap a contact on the radar.");
    const sweepReadyInS = Math.max(0, Math.ceil((sweepReadyAtRef.current - Date.now()) / 1000));
    const rings = buildLogisticsWheelRings({
      t,
      paintTarget,
      paintHint,
      paint: (target) => {
        if (!beltToken) { setVehNote(t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")); return; }
        void paintTargetFn({ data: { token: beltToken, target } }).then((r) => {
          setVehNote(r.ok ? t("logi.painted", "Target painted — every friendly gun in reach has the mark.") : (r.error ?? t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")));
        });
      },
      jamHeroId: d?.presenceId ?? null,
      jamHint: t("logi.hint.noJamTarget", "Jamming takes a designated enemy hero — tap his presence on the radar."),
      jam: (heroId) => {
        if (!beltToken) { setVehNote(t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")); return; }
        void jamTargetFn({ data: { token: beltToken, targetHeroId: heroId } }).then((r) => {
          setVehNote(r.ok ? t("logi.jammed", "Jam laid — his readings of this ground go soft.") : (r.error ?? t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")));
        });
      },
      sweepReadyInS,
      sweep: () => {
        heroPresenceRef.current?.sweep(SWEEP_FIRM);
        sweepReadyAtRef.current = Date.now() + SWEEP_COOLDOWN_MS;
        // The deed rides home so the seated officer's line can be
        // paid (sweepFn judges the seat; solo, it pays nobody).
        if (beltToken) void sweepFn({ data: { token: beltToken } });
        setVehNote(t("logi.swept", "Sweep out — the picture firms."));
      },
      supplyAction: beltToken
        ? () => {
            void machineRefuelFn({ data: { token: beltToken, vehicle: "ship", fuel: 1, battery: 1 } }).then((r) => {
              setVehNote(r.ok ? t("logi.refueled", "Took aboard a fuel pack and a cell from the stores.") : (r.error ?? t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")));
            });
          }
        : undefined,
      supplyHint: t("logi.hint.supply", "Her tanks ride what she carries — refuelling is judged at the stores."),
      courseAction: d
        ? () => setVehNote(t("logi.courseSet", "The dash holds the course — it reads the standing designation."))
        : undefined,
      courseHint: t("logi.hint.course", "Designate a mark — the dash takes its course from it. Jumps are plotted from the ship's world panel."),
      comms: () => setCommsOpen(true),
      unwiredHint: t("spoke.hint.unwired", "Not wired yet"),
    });
    sound.click();
    openSpokeWheel({
      subject: { cls: "logistics", id: "command-ship" },
      title: t("logi.wheel.title", "Logistics"),
      sub: shipPower
        ? t("logi.wheel.sub", "Burning {source} · fuel {fuel} · cells {cells}", {
            source: shipPower.active === "battery" ? t("logi.source.battery", "battery") : t("logi.source.fuel", "fuel"),
            fuel: shipPower.fuel.toFixed(1),
            cells: shipPower.battery.toFixed(1),
          })
        : undefined,
      glyph: "🧭",
      rings,
    });
  };

  // SHIP FIRE CONTROL — the rundown + gunner handlers (Nov 26 2026).
  // The rundown's contact set is the ground fight's own member set —
  // the same bodies the radar counts and the ship's guns bear on —
  // read live off the refs while a panel stands open. Painting is
  // server-judged (shipPaintFn, on the wheel paint's pattern: the
  // answer refreshes the book mirror and speaks on the veh note
  // line). The gunner's lock click is ship-fire-control's judged
  // ORDER applied through the standing designation construction —
  // the same RadarDesignation a radar tap writes (see the spoke
  // handler above), so the frame step seeds, holds, breaks and
  // speaks the lock exactly as it does a tap's, and the fire loop
  // bears on the locked man first. The judged lock itself is also
  // stood in vehLockRef at the click, so the swing begins at once.
  const shipfcContactsOf = (): RundownContact[] => {
    const f = fightRef.current;
    if (!f) return [];
    return f.members.map((m) => ({
      id: m.id,
      name: troopLabel(m.kind),
      kind: m.kind,
      standing: "hostile" as const,
      x: m.x,
      z: m.z,
      dead: m.state === "dead",
    }));
  };
  const shipfcShipPos = (): { x: number; z: number } | null => {
    const s = vehRef.current.ship;
    return s ? { x: s.x, z: s.z } : null;
  };
  const shipfcRundownRows: RundownRow[] = (() => {
    const pos = shipfcPanel === "rundown" ? shipfcShipPos() : null;
    return pos ? rundownOf(pos, shipfcContactsOf(), shipPaintBook, Date.now()) : [];
  })();
  const shipfcGunnerRows: GunnerRow[] = (() => {
    const pos = shipfcPanel === "gunner" ? shipfcShipPos() : null;
    if (!pos) return [];
    const contacts = shipfcContactsOf();
    return gunnerPriority(pos, shipPaintBook, (id) => contacts.find((c) => c.id === id) ?? null, Date.now());
  })();
  // THE GUNNER'S POST, read off the fit (Nov 30 2026): the panel
  // reports an empty post plainly and the lock judge refuses it.
  const shipfcGunnerPosted = ((): boolean => {
    const f = vehPropsRef.current.fits;
    return !!(f && (fitOf(f, "ship") as { gunnerId?: string | null }).gunnerId);
  })();
  const shipfcPaint = (row: RundownRow) => {
    if (!beltToken) { setVehNote(t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")); return; }
    void shipPaintFn({ data: { token: beltToken, mode: "paint", target: { id: row.contact.id, x: row.contact.x, z: row.contact.z } } }).then((r) => {
      if (r.ok) {
        if (r.state?.shipPaints) setShipPaintBook(r.state.shipPaints);
        setVehNote(t("shipfc.painted", "Target painted — he stands on the Gunner's priority list."));
      } else {
        setVehNote(r.error ?? t("shipfc.paintFailed", "The paint could not be laid."));
      }
    });
  };
  const shipfcUnpaint = (row: RundownRow) => {
    if (!beltToken) { setVehNote(t("logi.hint.noToken", "No standing link to the colony — the paint cannot be laid from here.")); return; }
    void shipPaintFn({ data: { token: beltToken, mode: "unpaint", target: { id: row.contact.id, x: row.contact.x, z: row.contact.z } } }).then((r) => {
      if (r.ok) {
        if (r.state?.shipPaints) setShipPaintBook(r.state.shipPaints);
        setVehNote(t("shipfc.unpainted", "Paint lifted."));
      } else {
        setVehNote(r.error ?? t("shipfc.paintFailed", "The paint could not be laid."));
      }
    });
  };
  const shipfcLock = (row: GunnerRow) => {
    const f = fightRef.current;
    const pos = shipfcShipPos();
    if (!f || !pos) return;
    const m = f.members.find((mm) => mm.id === row.contact.id && mm.state !== "dead");
    if (!m) { setVehNote(t("shipfc.lockGone", "That target is gone — there's nothing to swing to.")); return; }
    // THE LOCK IS THE GUNNER'S SERVE (owner, Nov 30 2026 — the
    // hard-lock closed): the judged order reads the fit's Gunner
    // post — empty post, no lock, in the plain words. The
    // commander's own crosshair fire (his command-seat gunnery)
    // is a different door and stays his.
    const fcFits = vehPropsRef.current.fits;
    const fcGunner = fcFits ? (fitOf(fcFits, "ship") as { gunnerId?: string | null }).gunnerId ?? null : null;
    const order = orderGunLock(shipPaintBook, row.contact.id, pos, { x: m.x, z: m.z }, Date.now(), { gunnerId: fcGunner });
    if (!order.ok) { setVehNote(order.error); return; }
    vehLockRef.current = order.lock;
    const o = opticsRef.current;
    setRadarDesignation({
      entityKind: "contact",
      entityId: m.id,
      memberId: m.id,
      presenceId: null,
      x: m.x,
      z: m.z,
      weapons: o ? bearingWeapons(o, f) : [],
    });
    setShipfcLockId(m.id);
    sound.click();
  };
  const shipfcUnlock = () => {
    if (shipfcLockId && vehLockRef.current?.targetId === shipfcLockId) vehLockRef.current = null;
    if (shipfcLockId && radarDesignationRef.current?.memberId === shipfcLockId) setRadarDesignation(null);
    setShipfcLockId(null);
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // ---------- static assets (baked once for the view's life) ----------
    // The ART PASS set: plating/doors/per-kind machinery/scaffold for
    // the walls, three painterly materials + a per-scene floor map
    // underfoot, and the effect sprites (bolt/flash/spark/puffs/decal)
    // — every combat light below is one of these bodies, never a line.
    const packTex = (b: { size: number; data: Uint8ClampedArray }) => {
      const u = new Uint32Array(b.size * b.size);
      for (let i = 0; i < b.size * b.size; i++) {
        u[i] = (255 << 24) | (b.data[i * 4 + 2] << 16) | (b.data[i * 4 + 1] << 8) | b.data[i * 4];
      }
      return { size: b.size, u, raw: b.data };
    };
    const wallTex = bakeGroundTextures().map(packTex);
    // TURRET FACES — RETIRED (turret ground presentation, Nov 2 2026):
    // a placed turret in this view used to be a wall box whose face
    // this loop re-faced — the kind's cutout composited onto a steel
    // mounting plate, painted flat across the box by the wall pass.
    // The owner looked at his fresh Trebuchet wearing that plate and
    // asked "is that supposed to be a turret?" Turrets no longer ride
    // the wall pass at all: the wall ray below skips turret boxes, and
    // the figure seam stands each machine on a mount as its approved
    // cutout (game/ground/turret-skins.ts; skins load into
    // turretSkinRef at the component seam). The baked wall slots stay
    // in the TEX layout (the numbering is load-bearing) and serve one
    // last duty: the STAND-IN figure a kind wears until its cutout
    // lands — built lazily here from the slot's own pixels, the same
    // "a stand-in stands until the art lands" rule as the hero skins.
    const turretFallbackSkins = new Map<string, FigureSkin>();
    const fallbackTurretSkin = (kind: string): FigureSkin | null => {
      let s = turretFallbackSkins.get(kind);
      if (s) return s;
      const slot = TEX_TURRET_BY_KIND[kind];
      const t = slot !== undefined ? wallTex[slot] : undefined;
      if (!t) return null;
      const cv = document.createElement("canvas");
      cv.width = t.size;
      cv.height = t.size;
      const g = cv.getContext("2d");
      if (!g) return null;
      g.putImageData(new ImageData(new Uint8ClampedArray(t.raw), t.size, t.size), 0, 0);
      s = { canvas: cv, aspect: 1 };
      turretFallbackSkins.set(kind, s);
      return s;
    };
    // TURRET DEATH (Nov 3 2026 — train marriage with the retired wall
    // faces above): a WRECKED turret stands at the same figure seam
    // wearing its kind's RUIN. The wreck cutouts load into
    // turretWreckSkinRef at the component seam; until one lands, the
    // stand-in is built from the kind's WRECK wall slot, seeded below
    // as a clone of the intact slot (the slots bake no pixels of
    // their own). NO plate bake returns for this: the presentation
    // pin holds — no turret face is composited onto a panel, intact
    // or wrecked; the ruin's own cutout is the figure, the clone only
    // stands in until it lands.
    const turretWreckFallbackSkins = new Map<string, FigureSkin>();
    const fallbackTurretWreckSkin = (kind: string): FigureSkin | null => {
      let s = turretWreckFallbackSkins.get(kind);
      if (s) return s;
      const slot = TEX_TURRET_WRECK_BY_KIND[kind];
      const t = slot !== undefined ? wallTex[slot] : undefined;
      if (!t) return null;
      const cv = document.createElement("canvas");
      cv.width = t.size;
      cv.height = t.size;
      const g = cv.getContext("2d");
      if (!g) return null;
      g.putImageData(new ImageData(new Uint8ClampedArray(t.raw), t.size, t.size), 0, 0);
      s = { canvas: cv, aspect: 1 };
      turretWreckFallbackSkins.set(kind, s);
      return s;
    };
    // THE BEAM TURRET's machinery slot (Nov 23 2026): TEX 42/43 sit
    // past the positional set like the diplomacy faces — the intact
    // bake lands here, before the wreck seed below clones it into
    // the wreck slot, so the kind's stand-in figures (intact and
    // ruin) stand until its approved cutouts load.
    wallTex[TEX.turretBeam] = packTex(bakeTurretTexture("beam-turret"));
    // WRECK SLOT SEED (turret death): the wreck slots bake no pixels
    // of their own, so each starts as a clone of its kind's intact
    // slot — the stand-in figure's pixels until the wreck cutout
    // lands in turretWreckSkinRef. A clone, nothing composited.
    for (const kind of Object.keys(TEX_TURRET_BY_KIND)) {
      const wreckSlot = TEX_TURRET_WRECK_BY_KIND[kind];
      const intact = wallTex[TEX_TURRET_BY_KIND[kind]];
      if (wreckSlot === undefined || !intact) continue;
      if (!wallTex[wreckSlot]) wallTex[wreckSlot] = intact;
    }
    // DIPLOMACY FACES (Nov 9 2026): the pact + war-status bunker
    // slots (TEX 38..41) bake no pixels in the positional set either —
    // their real bakes (purple trim for the pact, red for war status)
    // land here, beside the wreck seeds, so a foreign bunker's face
    // on the ground wears the same colour law as its radar mark.
    wallTex[TEX.bunkerAligned] = packTex(bakePlatingTexture("aligned"));
    wallTex[TEX.doorAligned] = packTex(bakeDoorTexture("aligned"));
    wallTex[TEX.bunkerEnemy] = packTex(bakePlatingTexture("enemy"));
    wallTex[TEX.doorEnemy] = packTex(bakeDoorTexture("enemy"));
    // SPIDER TOWERS (Nov 23 2026 — the black-slab structures, drawn
    // in): on a race-locked world the standing structures wear the
    // world's race — bunker faces become spider-tower facades (the
    // holder's light law rides inside each bake, so whose tower it
    // is still reads), the command center becomes the grand tower,
    // and THE door gains its tower frame. The same read the buggy
    // and troop skins take (WORLD_CONFIG_PUBLIC.raceLock); an
    // unlocked world keeps the standing plating bakes, exactly as
    // the buggy fallback behaves. Both render paths drink from this
    // one wallTex build, so the towers stand on classic and GPU
    // alike. Bunker DOOR faces keep their standing bakes — a door
    // must read as a door first.
    const towerRace = WORLD_CONFIG_PUBLIC.raceLock;
    if (isTowerRace(towerRace)) {
      wallTex[TEX.bunkerMine] = packTex(bakeSpiderTowerTexture("mine", towerRace));
      wallTex[TEX.bunkerChorus] = packTex(bakeSpiderTowerTexture("chorus", towerRace));
      wallTex[TEX.bunkerOther] = packTex(bakeSpiderTowerTexture("other", towerRace));
      wallTex[TEX.bunkerNone] = packTex(bakeSpiderTowerTexture("none", towerRace));
      wallTex[TEX.bunkerAligned] = packTex(bakeSpiderTowerTexture("aligned", towerRace));
      wallTex[TEX.bunkerEnemy] = packTex(bakeSpiderTowerTexture("enemy", towerRace));
      wallTex[TEX.command] = packTex(bakeSpiderCommandTexture(towerRace));
      wallTex[TEX.commandDoor] = packTex(bakeSpiderCommandDoorTexture(towerRace));
    }
    const matTiles = bakeMaterialTiles();
    const ashU = packTex(matTiles.ash);
    const basaltU = packTex(matTiles.basalt);
    const scorchU = packTex(matTiles.scorch);
    const detailBake = bakeDetailTile();
    const detailU = packTex(detailBake);
    // Bilinear tile sampler (re-pass): the floor used to take the
    // single nearest texel per material, so at boot level every
    // 3 cm texel drew as a hard square — the "blocky" read. Four
    // wrapped taps, texel-center aligned, results left in `smp`
    // (a shared scratch — the frame loop is strictly sequential).
    // Callers pass coords PRE-WRAPPED into [0, size) (one wrap per
    // material per pixel, done in the loop) so the tap path itself
    // carries no modulo — the floor loop's budget is real.
    const smp = [0, 0, 0];
    const sampleTileB = (t: { size: number; u: Uint32Array }, fx: number, fy: number) => {
      const s = t.size;
      const x0 = fx | 0;
      const y0 = fy | 0;
      const ax = fx - x0;
      const ay = fy - y0;
      const x1 = x0 + 1 === s ? 0 : x0 + 1;
      const y1 = y0 + 1 === s ? 0 : y0 + 1;
      const row0 = y0 * s;
      const row1 = y1 * s;
      const p00 = t.u[row0 + x0];
      const p10 = t.u[row0 + x1];
      const p01 = t.u[row1 + x0];
      const p11 = t.u[row1 + x1];
      const w00 = (1 - ax) * (1 - ay);
      const w10 = ax * (1 - ay);
      const w01 = (1 - ax) * ay;
      const w11 = ax * ay;
      smp[0] = (p00 & 255) * w00 + (p10 & 255) * w10 + (p01 & 255) * w01 + (p11 & 255) * w11;
      smp[1] = ((p00 >> 8) & 255) * w00 + ((p10 >> 8) & 255) * w10 + ((p01 >> 8) & 255) * w01 + ((p11 >> 8) & 255) * w11;
      smp[2] = ((p00 >> 16) & 255) * w00 + ((p10 >> 16) & 255) * w10 + ((p01 >> 16) & 255) * w01 + ((p11 >> 16) & 255) * w11;
    };
    /** Wrap a texel-space coordinate into [0, 256) for a 256px tile.
     *  Deliberately NOT `%`: float modulo runs ~10x the cost of this
     *  floor form, and the floor loop wraps per material per pixel —
     *  the first re-pass build paid for that lesson in the delta
     *  drive (fight fps 46 → 15 before this form landed). */
    const wrap256 = (v: number) => v - Math.floor(v * 0.00390625) * 256;
    // TILE VARIATION (hud fix, Nov 22 2026 — the owner's wallpaper
    // conviction: the cracked earth "visibly repeats in a grid").
    // The materials are wrap-seamless tiles, and sampling them
    // identically forever prints the same crack figure every tile
    // span — a grid the eye locks onto. Each tile CELL now wears
    // one of the eight dihedral symmetries of its tile (rotations
    // and reflections of a seamless tile keep its edges seamless),
    // so no two cells repeat the same figure, and a per-cell shade
    // jitter (0.95–1.04) breaks the last regularity. Runs on the
    // continuous texel coordinate BEFORE the wrap; results land in
    // `varyOut` ([u, v, shade]) — no allocation in the loop.
    const varyOut = [0, 0, 1];
    const varyTile = (fx: number, fz: number, seed: number): void => {
      const cellX = Math.floor(fx * 0.00390625);
      const cellZ = Math.floor(fz * 0.00390625);
      let lx = fx - cellX * 256;
      let lz = fz - cellZ * 256;
      const v = (latticeHash(cellX, cellZ, seed) * 8) | 0;
      if (v & 4) { const q = lx; lx = lz; lz = q; }
      if (v & 1) lx = 256 - lx;
      if (v & 2) lz = 256 - lz;
      varyOut[0] = lx;
      varyOut[1] = lz;
      varyOut[2] = 0.95 + 0.09 * latticeHash(cellX, cellZ, seed + 1);
    };
    const floorMap = bakeFloorMap(FIELD_W, FIELD_D, scene.boxes);
    const spriteCanvas = (s: SpritePixels) => {
      const c = document.createElement("canvas");
      c.width = s.w;
      c.height = s.h;
      const g = c.getContext("2d")!;
      const id = g.createImageData(s.w, s.h);
      id.data.set(s.data);
      g.putImageData(id, 0, 0);
      return c;
    };
    const boltC = spriteCanvas(bakeBoltSprite());
    const flashC = spriteCanvas(bakeFlashSprite());
    const sparkC = spriteCanvas(bakeSparkSprite());
    // The fields' light (turret-fire, Nov 18 2026): the EMP's pale
    // cyan and the Graviton's violet, baked once like every sprite.
    const fieldGlowCyanC = spriteCanvas(bakeGlowSprite(110, 205, 245));
    const fieldGlowVioletC = spriteCanvas(bakeGlowSprite(168, 118, 255));
    const puffC = spriteCanvas(bakePuffSprite("dust"));
    const smokeC = spriteCanvas(bakePuffSprite("smoke"));
    const decalC = spriteCanvas(bakeScorchDecal());
    const ridge = bakeRidgeLine();
    // THE PAINTED SKY (re-pass) — a baked panorama band, packed like
    // the wall textures but rectangular: azimuth across, elevation
    // down. The frame samples it per column; the shore glow, cloud
    // decks and the sister world are all in the paint.
    const skyBand = bakeSkyBand();
    const skyU = (() => {
      const u = new Uint32Array(skyBand.w * skyBand.h);
      for (let i = 0; i < skyBand.w * skyBand.h; i++) {
        u[i] = (255 << 24) | (skyBand.data[i * 4 + 2] << 16) | (skyBand.data[i * 4 + 1] << 8) | skyBand.data[i * 4];
      }
      return { w: skyBand.w, h: skyBand.h, u };
    })();
    // THE SPACE BAND (space chapter Phase 1) — the sky above the sky,
    // packed identically; the column fill cross-fades sky → space by
    // the camera's altitude (orbitSkyBlend) so a climbing pilot
    // watches the dusk thin into stars.
    const spaceBand = bakeSpaceBand();
    // STAGE 2 (engine swap): the same bakes, unpacked, for the GPU
    // scene — wallTex entries carry their raw pixels (packTex keeps
    // `raw`), and the diplomacy/wreck seeds above have already
    // landed in the array, so this IS the resolved texture set.
    const wallBakes = wallTex.map((t) => ({ size: t.size, data: t.raw }));
    const spaceU = (() => {
      const u = new Uint32Array(spaceBand.w * spaceBand.h);
      for (let i = 0; i < spaceBand.w * spaceBand.h; i++) {
        u[i] = (255 << 24) | (spaceBand.data[i * 4 + 2] << 16) | (spaceBand.data[i * 4 + 1] << 8) | spaceBand.data[i * 4];
      }
      return { w: spaceBand.w, h: spaceBand.h, u };
    })();
    // Figures are TEXTURIZED after the vector draw — grain, rim
    // light, grime and weather flecks turn the flat shapes into
    // rendered bodies (the figureSkinCanvas seam's whole point).
    const texturize = (fs: FigureSkin, seed: number, grime: number, fleck?: [number, number, number]) => {
      const g = fs.canvas.getContext("2d");
      if (!g) return;
      const id = g.getImageData(0, 0, fs.canvas.width, fs.canvas.height);
      texturizeFigure(id.data, fs.canvas.width, fs.canvas.height, { seed, grime, fleck });
      g.putImageData(id, 0, 0);
    };
    const skin = figureSkinCanvas();
    const skinArmed = figureSkinCanvas(true);
    texturize(skin, 501, 0.75, [216, 110, 40]);
    texturize(skinArmed, 502, 0.75, [216, 110, 40]);
    // The Chorus bodies — one canvas per kind + its hit-flash twin.
    const chorusSkins = new Map<string, FigureSkin>();
    const chorusFlash = new Map<string, FigureSkin>();
    let kindIdx = 0;
    for (const kind of ["bulwark", "reaver", "longeye", "warden", "thunder"] as TroopType[]) {
      const body = chorusSkinCanvas(kind);
      const flashBody = chorusSkinCanvas(kind, true);
      texturize(body, 510 + kindIdx, 0.9, [150, 74, 40]);
      texturize(flashBody, 530 + kindIdx, 0.35);
      chorusSkins.set(kind, body);
      chorusFlash.set(kind, flashBody);
      kindIdx++;
    }
    const weaponSprite = weaponCanvas();
    // THE TREES (item 11 — owner: "my trees have no skin"): the waste's
    // charred dressing, baked in the ground-art family (ground-art's
    // bakeTreeSprites) and placed by ground-trees (deterministic,
    // clear of every footprint, door and spawn sightline). They stand
    // as depth-tested sprites on the same seam as the bodies.
    const treeBakes = bakeTreeSprites();
    const treeSkins: Record<string, FigureSkin> = {};
    for (const v of Object.keys(treeBakes) as Array<keyof typeof treeBakes>) {
      const c = spriteCanvas(treeBakes[v]);
      treeSkins[v] = { canvas: c, aspect: c.width / c.height };
    }
    const trees = placeTrees(scene);

    // ---------- live state ----------
    // THE HERO STAYS: a held session resumes the hero where he was
    // left — his exact pose and body — instead of respawning him.
    // PRESENCE (Nov 9 2026): a cold entry with no session pose takes
    // the server stand's pose when the host offers one (resumePose)
    // — the return to the spot, across sessions. The door spawn is
    // the last fallback, exactly as before.
    const saved = sessionRef.current;
    const resume = vehPropsRef.current.resumePose;
    const pose: Pose = saved?.pose
      ? { ...saved.pose }
      : resume
        ? { x: resume.x, z: resume.z, yaw: resume.yaw, pitch: resume.pitch ?? 0 }
        : { ...scene.spawn };
    poseRef.current = pose;
    let body: BodyState = saved?.body
      ? { ...saved.body }
      : { x: pose.x, z: pose.z, vx: 0, vz: 0 };
    // POSTURES (item 3): the hero's stance rides beside the body —
    // stepPosture owns it (kneel/prone/jump/lean, the support and
    // gravity math, the crawl/walk caps). A resumed session starts
    // standing, as it always did.
    let posture: PostureState = createPosture();
    const postureMirror = { base: "stand" as PostureState["base"], lean: 0 as LeanDir };
    // The hero carries the burst pool; a body saved before the pool
    // existed resumes with a full one.
    if (body.stamina === undefined) body.stamina = 1;
    const keys = new Set<string>();
    // THE KEYBOARD MAP's ground state (Nov 21 2026): the double-tap
    // tracker Space's auto-fire edge runs on (the fire pad's own
    // 500 ms rule, game/keyboard.ts), and whether the V key's talk is
    // the one this handler started (only that talk may V's release end).
    const kbTap = createDoubleTapTracker();
    const kbTalk: { which: string | null } = { which: null };
    // THE VISIBLE STICK's hand: ox/oy is the stick's FIXED center
    // (its home — the floating origin is retired by the owner's
    // ruling), r is the travel radius at the player's stick size,
    // downT/maxDisp feed the pickup (a still hold lifts the base),
    // and carrying marks the drag-home in progress.
    const joy = {
      id: -1, ox: 0, oy: 0, dx: 0, dy: 0,
      r: STICK_TRAVEL_PX, downT: 0, maxDisp: 0, carrying: false,
    };

    const lookPtr = { id: -1, lx: 0, ly: 0, mouse: false };
    // THE PINCH (camera build): the second touch finger is the
    // boom zoom's hand (the standing fingers-only camera law — a
    // mouse never pinches). While a pinch stands, BOTH fingers are
    // the zoom's: the first finger's look claim freezes where it
    // is. The zoom is priced from the gesture's START (d0/zoom0),
    // so the read never drifts inside one pinch; the device record
    // is written when the pinch ends.
    const pinch = { aId: -1, ax: 0, ay: 0, bId: -1, bx: 0, by: 0, d0: 0, zoom0: 0 };
    // THE SNAPBACK's state (camera build; game/ground/camera-boom
    // .ts is the machine): stepped once a frame in the loop below,
    // gated to seated driving there.
    const snapback = createSnapbackState();
    // THE CAMERA FOLLOW's state (camera-follow build;
    // game/ground/camera-follow.ts is the machine): stepped once a
    // frame in the loop below, just ahead of the snapback, gated to
    // seated driving there.
    const camFollow = createFollowState();
    // The optics tap tracker: a designation click is a press that
    // STAYS a click — short, and the thumb does not travel (a drag
    // is look, not a designation). Client px; converted at release.
    let tapTrack: { id: number; x: number; y: number; t: number; moved: boolean } | null = null;
    // THE LOOK PIPELINE (Slices 3–5): raw deltas are PUSHED here and
    // drained once per frame through ground-look's spring — the hand
    // never writes the pose directly any more. Settings are read
    // fresh at each push (the device record is the live truth, the
    // burst-feedback pattern): look sensitivity scales every delta,
    // the fine-aim sensitivity prices the firing thumb's steering,
    // invert-Y flips the vertical before it queues.
    const look = createLookState();
    dashLookRef.current = (dx: number, dy: number, nowMs: number) => pushLook(dx, dy, nowMs, false);
    const pushLook = (dx: number, dy: number, nowMs: number, fine: boolean) => {
      const s = deviceSnapshot();
      const sens = s.lookSens * (fine ? s.fineAimSens : 1);
      // ROTATION SPEED (Game Controls dial, Nov 6 2026): yaw only —
      // the horizontal turn rate is its own hand on the same pipe.
      pushLookDelta(look, dx * sens * s.rotSens, dy * sens * (s.invertY ? -1 : 1), nowMs);
    };
    // Aim friction's factor for THIS frame's drain, priced by LAST
    // frame's aim read (one frame of lag — imperceptible, and the
    // standard way): 1 out in the open, AIM_FRICTION_NEAR beside a
    // body, AIM_FRICTION_IN on it. Recomputed in the fight block.
    let aimFrictionFactor = 1;
    // ---- BURST CONTROL (owner's swipe amendment, Oct 27 2026) ----
    // The flick tracker hears ONLY the joystick pointer — the look
    // pointer, the mouse and the FIRE pad (a <button> the input
    // below refuses to claim) can never reach it, so no aiming or
    // firing gesture can spend the pool. burstIntent is this layer's
    // latch: a swipe up (or a Shift tap) sets it, a swipe down (or
    // a second tap) clears it, and the loop drops it when the model
    // reports the latch dead (pool dry, or a swipe the floor
    // refused) — one command buys one burn.
    // THE FAILSAFE rides beside it (owner, same day 04:18): the
    // stick held at its rim asserts burst MOMENTARILY — computed
    // per frame in the loop below from the joystick's own magnitude
    // (never from the keys: they run at magnitude 1 by contract and
    // their burst is the Shift latch alone). The rim is a live
    // hold, not a command: nothing here consumes it, the drop rule
    // below never touches it, and easing off the rim cannot clear
    // the latch — the two triggers OR in the model and neither
    // vetoes the other.
    const flick = new BurstFlickTracker();
    const burstIntent = { on: false };
    // The burst's feedback (owner, 04:20): the pure edge-detector
    // in game/ground/burst-feedback.ts reads each stepped body and
    // speaks its cues; this layer voices them (gated by the device
    // record's Burst alerts toggle, read fresh at the event like
    // the chat chime reads its own) and mirrors the two visual
    // states into React.
    const burstFeedback: { state: BurstFeedbackState } = { state: BURST_FEEDBACK_IDLE };
    let bobPhase = 0;
    let bobAmp = 0;
    let hintFaded = false;
    let frames = 0;
    let fpsT = performance.now();
    let fps = 0;
    // ---------- the first fight (loop side) ----------
    interface Tracer { x1: number; z1: number; h1: number; x2: number; z2: number; h2: number; ttl: number; max: number; color: string }
    const tracers: Tracer[] = [];
    // THE LASER (crosshair build, Nov 21 2026 — the owner's holographic
    // scope carries a laser): the standing beam from the shooter's
    // muzzle to the aim point, refreshed by the rangefinder's frame
    // read and painted with the bolts. One persistent record, mutated
    // in place — no per-frame allocation. `live` stands exactly when
    // the reticle stands; `hot` mirrors the crosshair's body read.
    const laserSeg = { live: false, hot: false, x1: 0, z1: 0, h1: 0, x2: 0, z2: 0, h2: 0 };
    // ---------- field weather (the Animation Law's cast) ----------
    // Dust and smoke puffs, impact bursts, drifting ember motes —
    // all eased, all drifting on the same shore wind. Counts are
    // capped hard: motion is never bought with the frame.
    interface Puff { x: number; z: number; h: number; r: number; ttl: number; max: number; vx: number; vz: number; rise: number; smoke: boolean; a0: number }
    const puffs: Puff[] = [];
    let puffSeq = 0;
    const WIND_X = -0.34;
    const WIND_Z = -0.15;
    const spawnPuff = (x: number, z: number, h: number, r: number, life: number, smoke: boolean, a0: number) => {
      const s = puffSeq++;
      puffs.push({
        x, z, h, r, ttl: life, max: life, smoke, a0,
        vx: (hash01(`puff:${s}:vx`) - 0.5) * 0.55,
        vz: (hash01(`puff:${s}:vz`) - 0.5) * 0.4,
        rise: smoke ? 0.8 + hash01(`puff:${s}:r`) * 0.35 : 0.34,
      });
      if (puffs.length > 42) puffs.splice(0, puffs.length - 42);
    };
    interface Burst { x: number; z: number; h: number; ttl: number; max: number; size: number }
    const bursts: Burst[] = [];
    // ---------- THE OPTICS (loop side) ----------
    // A commanded siege/rocket shot rides a real arc: the shell is
    // drawn on its parabola and lands (burst + boom + the whistle's
    // end) at its arrival second; the damage was the judge's at the
    // moment of fire, exactly as a tracer's is. The God's Eye's beam
    // is a column of light with a short life, drawn from the sky.
    interface Shell { x1: number; z1: number; x2: number; z2: number; at: number; dur: number; streakId: number | null }
    const shells: Shell[] = [];
    interface Beam { x: number; z: number; at: number }
    const beams: Beam[] = [];
    // The frame's pick boxes (buffer px) — one projection pass over
    // the living members per frame, shared by the crosshair read,
    // aim friction, and optics designation picking. Plus the last
    // frame's camera truth, so a pointer event between frames can
    // still answer "what is under this point".
    let pickBoxes: { id: string; x0: number; y0: number; x1: number; y1: number; dp: number }[] = [];
    let lastAimId: string | null = null;
    let lastCamPick = { x: 0, z: 0, yaw: 0, proj: 1, cxB: 0 };
    /** The world point a buffer column's ray lands on (the depth
     *  buffer's own read — the same one the miss tracer trusts). */
    const groundPointAt = (bx: number): { x: number; z: number } | null => {
      const col = Math.max(0, Math.min(bufW - 1, Math.floor(bx)));
      const d = depth.length > col && Number.isFinite(depth[col]) && depth[col] < FAR ? depth[col] : null;
      if (d === null || lastCamPick.proj <= 0) return null;
      const off = (col - lastCamPick.cxB) / lastCamPick.proj;
      const ang = lastCamPick.yaw + Math.atan(off);
      const ray = d / Math.max(0.35, Math.cos(Math.atan(off)));
      return { x: lastCamPick.x + Math.sin(ang) * ray, z: lastCamPick.z + Math.cos(ang) * ray };
    };
    // The designation chain's flight recorder (read by __gvProbe —
    // a drive that cannot see WHY a click did not designate is a
    // drive wasted; every gate on the path writes its verdict here).
    const opticsDiag = { arms: 0, last: "none" };
    /** THE CLICK (owner's model): designate what sits under a buffer
     *  point for the selected optics seat — a body if one holds the
     *  point (nearest first), else the ground the ray lands on. The
     *  model's answer is spoken back plainly: queued clicks click;
     *  refusals put their reason on the optics line. */
    const designateAt = (bx: number, by: number) => {
      const o = opticsRef.current;
      if (!o || !o.on || !o.selectedId) {
        opticsDiag.last = `designateAt: gated (on=${!!o?.on} sel=${o?.selectedId ?? "null"})`;
        return;
      }
      const fight = fightRef.current;
      if (!fight || fight.phase !== "fighting") {
        opticsDiag.last = `designateAt: no fight (phase ${fight?.phase ?? "none"})`;
        return;
      }
      let best: (typeof pickBoxes)[number] | null = null;
      for (const b of pickBoxes) {
        if (bx >= b.x0 && bx <= b.x1 && by >= b.y0 && by <= b.y1) {
          if (!best || b.dp < best.dp) best = b;
        }
      }
      if (!best) {
        // THE FAT-FINGER MARGIN: a tap a breath off a moving body is
        // still a tap ON that body (the same mercy aim friction
        // grants the crosshair) — without it the click falls through
        // to the backdrop and the shot lands meters behind its man.
        // The mercy is a THUMB size (12 CSS px): under FULL
        // RENDERING the buffer is DPR-true, so the floor scales with
        // the live density — unscaled it would have shrunk 2.6x in
        // thumb terms the day the buffer sharpened.
        const mercy = bufW / Math.max(1, container.clientWidth);
        for (const b of pickBoxes) {
          const mx = Math.max(12 * mercy, (b.x1 - b.x0) * 0.4);
          const my = Math.max(12 * mercy, (b.y1 - b.y0) * 0.3);
          if (bx >= b.x0 - mx && bx <= b.x1 + mx && by >= b.y0 - my && by <= b.y1 + my) {
            if (!best || b.dp < best.dp) best = b;
          }
        }
      }
      let target: { memberId: string | null; x: number; z: number } | null = null;
      if (best) {
        const m = fight.members.find((mm) => mm.id === best!.id && mm.state !== "dead");
        if (m) target = { memberId: m.id, x: m.x, z: m.z };
      }
      if (!target) {
        const pt = groundPointAt(bx);
        if (!pt) {
          opticsDiag.last = `designateAt: no body at (${Math.round(bx)},${Math.round(by)}) and no ground under the column`;
          return;
        }
        target = { memberId: null, x: pt.x, z: pt.z };
      }
      const seat = opticsSeat(o, o.selectedId);
      const r = opticsDesignate(o, fight, scene.boxes, target);
      opticsDiag.last = `designateAt: ${r.status}${r.status === "refused" ? ` (${r.reason})` : ""} on ${target.memberId ?? "ground"} for seat ${seat?.kind ?? "?"}`;
      if (r.status === "queued") {
        sound.click();
        if (seat) {
          sayOptics(
            t("ground.optics.queuedMsg", "{name} — fires there next, when its circle completes.", {
              name: opticsSeatName(seat),
            }),
          );
        }
      } else if (r.status === "refused" && seat) {
        if (r.reason === "no-feed") {
          sayOptics(
            t("ground.optics.noFeedMsg", "No feed — the {name} stands silent until its bunker depot is stocked.", {
              name: opticsSeatName(seat),
            }),
          );
        } else if (r.reason === "field-piece") {
          sayOptics(
            t("ground.optics.fieldMsg", "The {name} works its field — it has no aimed shot to command.", {
              name: opticsSeatName(seat),
            }),
          );
        } else if (r.reason === "building") {
          sayOptics(t("ground.optics.buildingMsg", "The {name} is still building.", { name: opticsSeatName(seat) }));
        } else if (r.reason === "wrecked") {
          sayOptics(
            t("ground.optics.wreckedMsg", "The {name} is wrecked — its ruin stands where it fell. Clear it from the turret card to free the spot.", {
              name: opticsSeatName(seat),
            }),
          );
        }
      }
    };
    // THE TRUE BARRIER's voice (owner law, Oct 26 2026): the model's
    // clamp seam reports every boundary contact into frameContacts;
    // the loop turns them into expanding rings on the ground —
    // radiating waves off the edge that read from the wide camera,
    // not only from inside the hero's eyes.
    interface Ripple { x: number; z: number; ttl: number; max: number }
    const ripples: Ripple[] = [];
    const frameContacts: BoundaryContact[] = [];
    let contactCount = 0; // ripples spawned (the probe's count)
    let wardPlays = 0; // hero-contact ward-thuds fired (the probe's count)
    let lastContact: { kind: string; x: number; z: number } | null = null;
    let lastRippleAt = -1e9;
    let lastRippleX = 0;
    let lastRippleZ = 0;
    let lastWardAt = -1e9;
    const smokedWrecks = new Set<string>();
    interface Mote { x: number; z: number; h: number; ph: number; sp: number }
    const motes: Mote[] = [];
    let moteSeq = 0;
    for (let i = 0; i < 24; i++) {
      motes.push({
        x: pose.x + (hash01(`mote:${i}:x`) - 0.5) * 30,
        z: pose.z + (hash01(`mote:${i}:z`) - 0.5) * 30,
        h: 0.3 + hash01(`mote:${i}:h`) * 2.6,
        ph: hash01(`mote:${i}:p`) * 6.28,
        sp: 0.22 + hash01(`mote:${i}:s`) * 0.3,
      });
    }
    let shotAcc = 0;
    let recoil = 0;
    let muzzleAt = -9; // sim seconds of the hero's last shot
    let fallenAt = -1; // performance.now() when the hero fell
    let ejected = false;
    let prevPhase: string = "idle";
    const hudMirror = { hp: 1, alive: 0 };
    const stamMirror = { v: 1 };
    const burstMirror = { on: false, low: false }; // burst feedback states → React, on change only
    let aimHot = false;
    let rangeShown = ""; // the rangefinder's last written word (DOM churn guard)
    let gateMirrorOn = false; // door guidance (ref) → the gate pill (React)
    let wpTickAcc = 0; // the waypoint arrival judge's beat (4 Hz off the frame loop)
    // A resumed fight re-enters the loop as itself: the ref takes the
    // session's fight, and — its mix having been detached with the
    // old mount — a fight still running re-attaches its ears here.
    if (saved?.fight) {
      fightRef.current = saved.fight;
      if (saved.fight.phase === "fighting") {
        battleSfx.attach();
        battleSfx.setListenerPose(() => groundListenerPose(poseRef.current ?? { x: 0, z: 0, yaw: Math.PI, pitch: 0 }));
      }
    }
    // SOUND ON THE GROUND (item 8 — owner: "and of course there's no
    // sound"): the mix used to attach ONLY on the First-fight tap or a
    // resumed fight, so a commander who walked without fighting stood
    // in a silent world — no bed, no wind, nothing — and if his device
    // mute was persisted (fix-wave-2's proven cause) nothing on this
    // surface said so. The ears now attach on ENTRY: the entry itself
    // rides the tap that opened the ground, and the mix stays inert
    // until the shared context runs (the unlock keeper re-resumes it
    // on any tap); the SOUND IS OFF pill in the JSX names the mute.
    if (!battleSfx.attached) {
      battleSfx.attach();
      battleSfx.setListenerPose(() => groundListenerPose(poseRef.current ?? { x: 0, z: 0, yaw: Math.PI, pitch: 0 }));
    }

    // ---------- pixel buffer (FULL RENDERING — DPR-true) ----------
    // The history in three lines: the buffer was born at 0.62 of CSS
    // size (Nov 6 2026 raised the ceiling to 1.0 = true CSS size);
    // the PIXEL WAVE (Nov 8 2026) killed the adapter ratchet that
    // still dragged it to 0.40 in a first fight. What remained was
    // the magnification floor itself: at CSS size the buffer held
    // 412 px for a 1082 px panel — a 2.62x upscale under the whole
    // 3D view, figures included.
    //
    // FULL RENDERING RULING (owner, Nov 8 2026): "Full sharpness
    // always, on every device." The buffer's pixel size IS the
    // panel's true size — CSS size × devicePixelRatio (the 2.625
    // device-truth ceiling kept) — on every device, with no quality
    // read: the ladder never sees this buffer. The perf adapter is
    // GONE: nothing in this view trades resolution for frame rate
    // any more; frame-work time is still measured (emaMs, telemetry
    // for the capability report) but it moves nothing. On a device
    // that cannot hold the frame rate at full render, the frame
    // rate is what falls — the owner's chosen side of the trade,
    // and any future floor is his tweak back from this control.
    //
    // THE TWEAK-BACK ARRIVED (owner ruling, Nov 9 2026 — THE PIXEL
    // BUDGET): his T90 tablet locked up and crashed at full render,
    // and the owner cut the big scene canvases to a TOTAL of 400,000
    // pixels (800,000 as first ruled, cut to 600,000 the same evening
    // and to 400,000 on Nov 10 2026;
    // RENDER_PIXEL_BUDGET, game/graphics-quality.ts — one
    // number for every device). This buffer now renders at the budget
    // scale under the device-truth ceiling: still no adapter, no
    // governor — the budget is fixed law, and the frame rate is still
    // what falls on a device that cannot hold it. The 2560 cap below
    // survives as the outer memory bound under the budget.
    //
    // THE OUTER BOUND, NAMED: a dimension is capped at 2560 device px
    // (a 2560×2560 buffer is ~26 MB of ImageData — a hard memory
    // bound, not a quality choice). Trigger: a panel whose CSS×DPR
    // exceeds 2560 in a dimension (4K-class desktop panels, large
    // tablets at full DPR). No phone reaches it — the owner's class
    // is 1082×2255, both under the cap. `scale` survives as an
    // honest READ: the fraction of full device truth the buffer
    // holds (1 unless the budget or the cap clipped), which the
    // probe reports.
    const BUF_MAX_PX = 2560;
    let scale = 1;
    let bufW = 0;
    let bufH = 0;
    let bufCanvas: HTMLCanvasElement | null = null;
    let bufCtx: CanvasRenderingContext2D | null = null;
    let img: ImageData | null = null;
    let px: Uint32Array | null = null;
    let depth = new Float32Array(0);
    // The nearest box's DRAWN vertical span per column (buffer rows),
    // recorded beside depth[] by the wall pass. depth[] alone is a 2D
    // footprint distance — it says a box is nearer, never how tall the
    // box stands. Figure drawing consults the span so a low crate can
    // only ever hide the part of a figure it actually covers.
    let wallSpanTop = new Float32Array(0);
    let wallSpanBot = new Float32Array(0);
    // Frame-work telemetry (EMA of the frame's own ms). It used to
    // drive the adapter; under FULL RENDERING it is report-only.
    let emaMs = 16;

    // ---------- STAGE 2: THE GPU GROUND (engine swap, Nov 20 2026) --
    // The home ground's second renderer: a PixiJS/WebGL scene
    // (game/ground/gpu-ground.ts) consuming the same bakes and the
    // same per-frame state as the raycaster below. Hans's rulings:
    // CLASSIC is the default (device record groundEngine —
    // Settings → Graphics → "Ground engine"; owner flip Nov 21
    // 2026 after his phone walk); the new engine stays the
    // player's override; and any GPU failure — no WebGL2, an init
    // throw, a render throw — latches Classic for the session, never
    // a black ground. While the GPU scene paints, this view's buffer
    // canvas becomes a transparent DOM overlay above it: every
    // post-figure paint (bursts, fields, optics, weather, plates)
    // runs its classic code against the classic depth[] — the wall
    // ray still runs as scaffolding to keep depth[] and the wall
    // spans truthful for those gates and for groundPointAt picking.
    const GPU_CAP_PX = 800_000; // Hans's working cap for the new engine (1.4M in the morning, 0.5M at his first evening word, 0.8M at his second — Nov 20 2026)
    let gpu: GpuGround | null = null;
    let gpuState: "off" | "pending" | "on" | "latched" = "off";
    let gpuCapOverride: number | null = null; // the probe's ladder rung
    // THE FREEZE GUARD (engine-freeze crew, Nov 20 2026): the GPU
    // scene's frame cost is raster-bound and scales with pixels; on
    // a weak phone GPU at the full cap the delivered rate can
    // collapse until the 50 ms dt clamp starves the simulation
    // itself — the hero stops moving while the game lives (the
    // owner's moto report). While the GPU runs, a delivered rate
    // sustained under GPU_FPS_FLOOR steps the WORKING cap down the
    // ladder in game/ground/gpu-cap.ts — session-local, one rung
    // per sustained window, never an override of the player's or
    // the probe's word (a set probe rung suspends the guard), and
    // never a change to Hans's ceiling (0.8M since his Nov 20
    // 2026 correction): hardware that holds the rate keeps every pixel.
    let gpuAutoCap: number | null = null;
    let gpuSlowSince = 0; // frame ts the current slow window began
    let gpuOnSince = 0; // frame ts the GPU scene was first seen on
    let gpuSubmitMs = 0;
    let gpuDisposed = false;
    const gpuIsHome = showcaseRef.current.home === true;
    const gpuWanted = () => gpuIsHome && deviceSnapshot().groundEngine === "new";
    const gpuBufSize = (cssW: number, cssH: number): { w: number; h: number } => {
      const dpr = Math.min(2.625, window.devicePixelRatio || 1);
      // The GPU canvas's own dimension bound: the classic 2560 was
      // an ImageData memory rule — a GPU texture axis runs to 4096
      // on any phone that matters, and the WORKING limit here is
      // the pixel cap below, not the axis (a 720×1640 phone at full
      // DPR stands 1440×3280, which the 2560 bound would crop).
      let w = Math.min(4096, Math.round(cssW * dpr));
      let h = Math.min(4096, Math.round(cssH * dpr));
      const cap = gpuCapOverride ?? gpuAutoCap ?? GPU_CAP_PX;
      if (w * h > cap) {
        const k = Math.sqrt(cap / (w * h));
        w = Math.max(200, Math.floor(w * k));
        h = Math.max(200, Math.floor(h * k));
      }
      return { w, h };
    };
    const gpuAssets = (): GpuAssets => ({
      wallBakes,
      floorMap,
      matTiles,
      detail: detailBake,
      skyBand,
      spaceBand,
      fieldW: FIELD_W,
      fieldD: FIELD_D,
      worldId: beachhead.id,
    });
    // The GPU path's two shared sprites: a soft disc (every contact
    // shadow and lamp on the ground) and the turret mount's gunmetal
    // gradient — the same shapes the classic path fills by hand.
    const gpuEllipseCanvas = (() => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      return c;
    })();
    const gpuMountCanvas = (() => {
      const c = document.createElement("canvas");
      c.width = 2;
      c.height = 64;
      const g = c.getContext("2d")!;
      const grad = g.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, "#3a3e45");
      grad.addColorStop(1, "#22242a");
      g.fillStyle = grad;
      g.fillRect(0, 0, 2, 64);
      return c;
    })();
    const ensureOverlayDom = () => {
      if (!bufCanvas) return;
      if (bufCanvas.parentElement !== container) {
        bufCanvas.style.position = "absolute";
        bufCanvas.style.inset = "0";
        bufCanvas.style.width = "100%";
        bufCanvas.style.height = "100%";
        bufCanvas.style.pointerEvents = "none";
        container.insertBefore(bufCanvas, canvas);
      }
    };
    const stopGpu = (latch: boolean) => {
      if (gpu) {
        gpu.canvas.remove();
        gpu.dispose();
        gpu = null;
      }
      if (bufCanvas && bufCanvas.parentElement === container) bufCanvas.remove();
      canvas.style.position = "";
      gpuState = latch ? "latched" : "off";
      // The freeze guard starts cold on the next GPU scene: the
      // hardware re-proves itself against the full ruling cap.
      gpuAutoCap = null;
      gpuSlowSince = 0;
      gpuOnSince = 0;
      sizeDisplay();
    };
    const latchGpu = () => stopGpu(true);
    const tryStartGpu = () => {
      if (gpuDisposed || gpuState === "pending" || gpuState === "on" || gpuState === "latched") return;
      if (!gpuWanted()) {
        gpuState = "off";
        return;
      }
      gpuState = "pending";
      void createGpuGround(gpuAssets())
        .then((g) => {
          if (gpuDisposed) {
            g?.dispose();
            return;
          }
          if (!g) {
            gpuState = "latched";
            return;
          }
          if (!gpuWanted()) {
            g.dispose();
            gpuState = "off";
            return;
          }
          gpu = g;
          // CONTEXT LOSS (cap-vanish, Nov 20 2026): if the
          // driver drops this canvas's WebGL context
          // mid-session, latch to Classic at once — the world
          // keeps a painter instead of submitting frames into
          // a 0×0 void under a live overlay (the owner's 0.5M
          // walk: black ground, nameplates, no recovery).
          g.onContextLost(() => latchGpu());
          gpuState = "on";
          g.canvas.style.position = "absolute";
          g.canvas.style.inset = "0";
          g.canvas.style.pointerEvents = "none";
          container.insertBefore(g.canvas, canvas);
          canvas.style.position = "relative";
          ensureOverlayDom();
          sizeDisplay();
        })
        .catch(() => {
          if (!gpuDisposed) gpuState = "latched";
        });
    };

    const ensureBuffer = () => {
      const cssW = container.clientWidth;
      const cssH = container.clientHeight;
      if (!cssW || !cssH) return false;
      // 2.625 = the device-truth ceiling (the owner's phone class).
      const dpr = Math.min(2.625, window.devicePixelRatio || 1);
      const fullW = Math.round(cssW * dpr);
      // THE PIXEL BUDGET (owner, Nov 9 2026): the buffer's actual
      // size is CSS × the budget scale (total ≤ 400,000 px), still
      // under the 2560-per-dimension memory bound.
      let w: number;
      let h: number;
      if (gpuState === "on") {
        // THE NEW ENGINE'S CAP (Hans, Nov 20 2026): the GPU ground
        // works at up to 0.8M px — the pixel budget below governs
        // Classic surfaces only. Buffer, overlay and display share
        // this size so every coordinate in the frame agrees.
        const gs = gpuBufSize(cssW, cssH);
        w = gs.w;
        h = gs.h;
      } else {
        const s = renderScale(cssW, cssH, window.devicePixelRatio || 1, 2.625);
        w = Math.max(200, Math.min(BUF_MAX_PX, Math.round(cssW * s)));
        h = Math.max(200, Math.min(BUF_MAX_PX, Math.round(cssH * s)));
      }
      if (bufCanvas && w === bufW && h === bufH) return true;
      scale = fullW > 0 ? w / fullW : 1;
      bufW = w;
      bufH = h;
      bufCanvas = document.createElement("canvas");
      bufCanvas.width = w;
      bufCanvas.height = h;
      bufCtx = bufCanvas.getContext("2d");
      if (!bufCtx) return false;
      img = bufCtx.createImageData(w, h);
      px = new Uint32Array(img.data.buffer);
      depth = new Float32Array(w);
      wallSpanTop = new Float32Array(w);
      wallSpanBot = new Float32Array(w);
      return true;
    };

    const sizeDisplay = () => {
      // THE PIXEL BUDGET (owner, Nov 9 2026): the display canvas
      // renders at the SAME budget scale as the raycast buffer — the
      // frame pass draws in buffer coordinates, so the two canvases
      // stay 1:1, and the stacked full-resolution pair is gone: each
      // canvas now holds at most the 400,000-pixel budget. 2.625
      // stays the device-truth ceiling; 2560 the outer bound.
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      let w: number;
      let h: number;
      if (gpuState === "on") {
        const gs = gpuBufSize(cw, ch);
        w = gs.w;
        h = gs.h;
      } else {
        const s = renderScale(cw, ch, window.devicePixelRatio || 1, 2.625);
        w = Math.min(BUF_MAX_PX, Math.round(cw * s));
        h = Math.min(BUF_MAX_PX, Math.round(ch * s));
      }
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    sizeDisplay();
    const ro = new ResizeObserver(sizeDisplay);
    ro.observe(container);

    // The engine switch is live: a Settings flip lands here through
    // the device record — New starts the GPU scene (Classic paints
    // until it is ready, never a gap), Classic tears it down. A
    // latched fallback ignores flips for the rest of the session.
    tryStartGpu();
    const unsubGpu = subscribeDevice(() => {
      if (gpuDisposed || gpuState === "latched") return;
      if (gpuWanted()) tryStartGpu();
      else if (gpuState === "on" || gpuState === "pending") stopGpu(false);
    });

    // The nameplates the last frame actually painted (owner, Nov 2
    // 2026) — the probe reads this back so drives prove who's who
    // without reading pixels. Text widths are cached across frames:
    // the plate vocabulary is a handful of strings.
    let framePlates: Array<{ text: string; tone: string; x: number; y: number; w: number; h: number; alpha: number }> = [];
    const plateWidthCache = new Map<string, number>();

    // ---------- THE LAND (owner, Nov 4 2026 — topography in everything)
    // One height truth (ground-height.ts — the satellite's own hill
    // seeds), read two ways in this view: the SAMPLER for per-frame
    // work (projection, floor shading, figure occlusion) and the exact
    // function for the body's slope tax. The judge reads the same
    // function keyed by the same beachhead id — what the player sees
    // is what the judge rules. OPEN BORDERS (Nov 9 2026): the sampler
    // is the ROAM sampler — its window re-centres on the body (the
    // per-frame focus call in the render pass) so the painted land
    // follows a hero across section lines instead of freezing at the
    // tile's edge values.
    const terrain = createRoamHeightSampler(beachhead.id);
    const heightAtFn = groundHeightFn(beachhead.id);

    // ---------- the probe (the house canvas pattern — drives read it) --
    const probe = {
      pose: () => ({ ...pose }),
      body: () => ({ ...body }),
      fps: () => fps,
      camMode: () => camModeRef.current,
      scene,
      scale: () => scale,
      // The render buffer's true pixel size (FULL RENDERING proof:
      // drives read the buffer itself, never an inference from CSS).
      buffer: () => ({ w: bufW, h: bufH, scale }),
      // STAGE 2 (engine swap): which ground engine is painting, its
      // last submission cost, and the ladder rung setter the frame-
      // cost drives use to force a working cap for one mount.
      gpu: () => ({
        state: gpuState,
        on: gpuState === "on",
        submitMs: Math.round(gpuSubmitMs * 100) / 100,
        depthBits: gpu ? gpu.depthBits : -1,
        cap: gpuCapOverride ?? gpuAutoCap ?? GPU_CAP_PX,
        autoCap: gpuAutoCap,
      }),
      setGpuCapPx: (pxCap: number | null) => {
        gpuCapOverride = pxCap && pxCap > 0 ? Math.round(pxCap) : null;
      },
      // The hero's pack (owner, Nov 20 2026): the gun-rule
      // ledger — drives prove the supplies rule (empty gate,
      // load, burn, dry stop) off the true counts, and read
      // the auto-fire latch without guessing from pixels.
      pack: () => (packRef.current ? { stores: packRef.current.stores, pack: packRef.current.pack } : null),
      autoFire: () => autoFireRef.current,
      // Every trigger pull (aimed or not) — heroShots inside fight()
      // counts only shots the judge was asked to resolve.
      shotsFired: () => shotsFiredRef.current,

      // The barrier seam's ledger: ripples spawned, ward-thuds fired,
      // and the most recent contact (kind + point) — drives prove the
      // edge speaks without listening to the speakers.
      // The party seam (Wave 2, WS2): drives order squads through the
      // same hail path the comms window uses and read their true state.
      party: () => {
        const p = partyRef.current;
        if (!p) return null;
        return {
          log: p.log.map((m) => ({ from: m.from, key: m.key })),
          squads: p.squads.map((sq) => ({
            n: sq.n, x: Math.round(sq.x * 10) / 10, z: Math.round(sq.z * 10) / 10,
            order: sq.order, inside: sq.insideBunkerId, alive: squadAlive(sq), firing: sq.firing,
            defensiveFire: sq.defensiveFire, targetId: sq.targetId, shotsFired: sq.shotsFired,
            designatedId: sq.designatedId,
          })),
        };
      },
      hail: (text: string) => {
        const p = partyRef.current;
        if (!p) return null;
        // The probe hails through the same door the comms window
        // uses — including the crosshair's mark for an ATTACK hail.
        return partyHail(p, scene, fightRef.current, pose, text, lastAimId);
      },
      contacts: () => contactCount,
      terrain: () => ({
        heroGround: Math.round(terrain.at(pose.x, pose.z) * 100) / 100,
        heightAt: (x: number, z: number) => groundHeightAt(beachhead.id, x, z),
        hills: beachheadHills(beachhead.id),
      }),
      wardPlays: () => wardPlays,
      lastContact: () => lastContact,
      // The auto-fire seam (Nov 3 2026): drives read the standing
      // guns' own clocks + the shared depot books — shots counted by
      // the layer itself, stockpiles from the same ledgers the
      // commanded fire spends.
      turretAuto: () => {
        const a = turretAutoRef.current;
        const o = opticsRef.current;
        if (!a) return null;
        return {
          turrets: a.turrets.map((x) => ({
            id: x.id, kind: x.kind, bunkerId: x.bunkerId,
            x: Math.round(x.x * 10) / 10, z: Math.round(x.z * 10) / 10,
            shots: x.shots, dry: x.dry, building: x.building,
          })),
          depots: o
            ? [...o.supply.entries()].map(([bunkerId, s]) => ({
                bunkerId,
                stockpile: Math.round(s.ledger.frontStockpile * 100) / 100,
              }))
            : [],
        };
      },
      fight: () => {
        const f = fightRef.current;
        if (!f) return null;
        return {
          phase: f.phase,
          t: Math.round(f.t * 100) / 100,
          heroHp01: Math.round(f.heroHp01 * 1000) / 1000,
          heroShots: f.heroShots,
          heroHits: f.heroHits,
          fall: f.fall,
          fallAt: f.fall,
          alive: aliveCount(f),
          members: f.members.map((m) => ({
            id: m.id,
            kind: m.kind,
            x: Math.round(m.x * 10) / 10,
            z: Math.round(m.z * 10) / 10,
            hp01: Math.round(m.hp01 * 1000) / 1000,
            state: m.state,
            dist: Math.round(Math.hypot(m.x - pose.x, m.z - pose.z) * 10) / 10,
          })),
        };
      },
      // The nameplates the last frame painted over heads: text, tone,
      // buffer position, strength (ground-nameplates' doctrine).
      plates: () => framePlates,
      // The seat read (ground-art-fix drives, Nov 8 2026): pose +
      // machine truth for the free-look / throttle-latch / coast
      // legs — positions over time, never the speedometer alone.
      seat: () => {
        const v = vehRef.current;
        const r2 = (n: number) => Math.round(n * 100) / 100;
        return {
          mode: v.mode,
          pose: { x: r2(pose.x), z: r2(pose.z), yaw: r2(pose.yaw), pitch: r2(pose.pitch) },
          buggy: v.buggy ? { x: r2(v.buggy.x), z: r2(v.buggy.z), heading: r2(v.buggy.heading), speed: r2(v.buggy.speed) } : null,
          ship: v.ship ? { x: r2(v.ship.x), z: r2(v.ship.z), heading: r2(v.ship.heading), mode: v.ship.mode, altitudeM: r2(v.ship.altitudeM), pitch: r2(v.ship.pitch ?? 0), bank: r2(v.ship.bank ?? 0), speed: r2(v.ship.speed) } : null,
          latched: v.throttleLatch,
        };
      },
      // The aim read (ship rework drives, Dec 1 2026): the standing
      // designation and the frame's vehicle lock — a drive grades
      // the FIRE leg's insides (did Tab designate? did the lock
      // judge seed vehLock?) instead of guessing at its silence.
      aim: () => {
        const d = radarDesignationRef.current;
        const l = vehLockRef.current;
        return {
          designation: d ? { kind: d.entityKind, memberId: d.memberId } : null,
          lock: l ? { targetId: l.targetId, heldS: Math.round(l.heldS * 100) / 100 } : null,
        };
      },
      // The sight read (ship rework drives, Dec 1 2026): for the
      // designated member, the lock judge's sight law taken apart —
      // boxes vs terrain, the first box on the line, and the verdict
      // over the shooter's own filtered boxes (losBoxesForShooter) —
      // so a drive can name what screens the vehicle's gun.
      sight: () => {
        const d = radarDesignationRef.current;
        const f = fightRef.current;
        if (!d?.memberId || !f) return null;
        const m = f.members.find((mm) => mm.id === d.memberId);
        if (!m) return null;
        const veh = vehRef.current;
        const vx = veh.mode === "buggy" && veh.buggy ? veh.buggy.x : pose.x;
        const vz = veh.mode === "buggy" && veh.buggy ? veh.buggy.z : pose.z;
        const eyeH = veh.mode === "ship" ? (veh.ship?.altitudeM ?? 0) + 1.5 : 1.7;
        const tgtH = memberTargetHeight(m.kind);
        let blocker: string | null = null;
        for (const b of scene.boxes) {
          if (!losClear(vx, vz, m.x, m.z, [b])) { blocker = b.id; break; }
        }
        return {
          memberId: m.id,
          dist: Math.round(Math.hypot(m.x - vx, m.z - vz) * 10) / 10,
          boxesClear: losClear(vx, vz, m.x, m.z, scene.boxes),
          terrainClear: terrainLosClear(f.heightKey, vx, vz, eyeH, m.x, m.z, tgtH),
          shooterBoxesClear: losClear(vx, vz, m.x, m.z, losBoxesForShooter(scene.boxes, vx, vz)),
          blocker,
        };
      },
      // The planet stitch's read (planet-stitch drives, Nov 20 2026):
      // where the hero stands on the WORLD — his section, the colony
      // holding it, and whose grounds stand built around him. Null
      // on grounds the stitch does not ride.
      planet: () => {
        const sp = stitchPropsRef.current;
        if (!sp) return null;
        const sec = sectionAtPoint(sp.anchorSection, pose.x, pose.z);
        const holder = groundColonyAtSection(sp.colonies, sec);
        let stitchBoxes = 0;
        for (const b of scene.boxes) if (isStitchBoxId(b.id)) stitchBoxes++;
        return {
          anchor: { col: sp.anchorSection.col, row: sp.anchorSection.row },
          section: { col: sec.col, row: sec.row },
          holder: holder ? holder.ownerName : null,
          holderId: holder ? holder.id : null,
          streamed: [...stitchStreamRef.current.colonyIds],
          stitchBoxes,
        };
      },
      // The engine voice's live truth (jet-stick sound drive): which
      // loops are actually loaded and playing in this seat.
      engine: () => engineVoice.debugLive(),
      // The battle mix's own log (turret-fire, Nov 18 2026):
      // battle-sfx names spatialEvents() the read-only proof surface
      // "for tests and the driven harness (via the battle probe)" —
      // the ground probe never carried it, so a drive could not read
      // what the mix actually played (loop starts + their gains).
      sfx: () => battleSfx.spatialEvents(),
      // The door beacon's live truth (owner correction, Nov 20
      // 2026): the sound layer's door book (rings, muted drops,
      // last ring), whether the beacon is sounding, and whether
      // the hero stands in the door's reach right now — drives
      // prove the continuous signal (repeats in range, stops out,
      // the mute law) off the layer's own record, the same reason
      // the sfx log rides this probe.
      door: () => ({
        ...sound.doorStats,
        beaconOn: sound.doorBeaconOn,
        inRange: atDoor(scene, pose.x, pose.z),
        doorAt: { x: scene.door.x, z: scene.door.z },
      }),
      // The sector scan's live truth (Nov 21 2026): the frame the
      // ship stands in, the reader's place in it, and every contact
      // the frame's records carry — drives grade the scan off its
      // own mirror (scanRef, fed by the 4 Hz heartbeat), the same
      // justification as the door book above.
      scan: () => {
        const s = scanRef.current;
        if (!s) return null;
        return {
          frame: s.frame,
          approach: s.approach,
          beltName: s.beltName,
          sector: s.sector,
          centre: { x: Math.round(s.cx), z: Math.round(s.cz) },
          rangeM: s.rangeM,
          contacts: contactsInRange(s.contacts, s.cx, s.cz, s.rangeM).map((c) => ({
            id: c.id,
            cls: c.cls,
            name: c.name,
            classLine: c.classLine,
            standing: c.standing,
            x: Math.round(c.x),
            z: Math.round(c.z),
            dist: Math.round(contactDistance(s.cx, s.cz, c)),
          })),
          selected: scanSelRef.current,
          // The scan flight's book (scan-flight, Nov 21 2026):
          // an engaged FLY THERE, its target, and the live
          // distance in the flight's own frame — drives grade
          // the arrival off the game's own numbers.
          flight: (() => {
            const ap = apRef.current;
            if (!ap.on) return null;
            const veh = vehRef.current;
            let distM: number | null = null;
            if (ap.scan === "belt" && veh.belt) distM = Math.round(Math.hypot(ap.tx - veh.belt.x, ap.tz - veh.belt.z));
            else if (veh.ship) distM = Math.round(Math.hypot(ap.tx - veh.ship.x, ap.tz - veh.ship.z));
            return { on: true, scan: ap.scan ?? null, targetName: ap.targetName, distM };
          })(),
        };
      },
    };
    (canvas as unknown as { __ground?: typeof probe }).__ground = probe;

    // ---------- input ----------
    const rect = () => container.getBoundingClientRect();
    // The stick is ALWAYS on the glass (the ruling): this painter
    // never shows or hides it — it only keeps the base under its
    // center and the knob under the thumb. React owns the base's
    // home position; the painter owns the moments a hand is on it
    // (a drive, a carry) — the same numbers, from the same center.
    const paintStick = () => {
      const base = joyBaseRef.current;
      const knob = joyKnobRef.current;
      if (base) {
        base.style.left = `${joy.ox}px`;
        base.style.top = `${joy.oy}px`;
      }
      if (knob) knob.style.transform = `translate(calc(-50% + ${joy.dx}px), calc(-50% + ${joy.dy}px))`;
    };
    /** The stick's layout as the device record resolves it, read
     *  fresh at the press (the burst-feedback pattern): the press
     *  always meets the stick the player actually set. */
    const stickSettingsNow = (): StickSettings => {
      const s = deviceSnapshot();
      return { size: s.stickSize, opacity: s.stickOpacity, color: s.stickColor, home: s.stickHome };
    };
    const onDown = (e: PointerEvent) => {
      // The in-scene controls (exit, camera switch) are NOT ground:
      // a press on a button belongs to the button — never captured as
      // a joystick/look gesture, never preventDefault'd (a captured
      // mouse press retargets the click away from the button).
      if ((e.target as HTMLElement | null)?.closest("button")) return;
      // FORM CONTROLS OWN THEIR GESTURES (Machines window build,
      // Nov 10 2026): a press on an input/select/textarea belongs to
      // the control — the keyboard ear has always exempted them
      // (onKey), the pointer ear never did, so a touch-drag on a HUD
      // slider (the ship's throttle, standing in the seat or in a
      // panel) was claimed as a LOOK drag and preventDefault'd: the
      // lever fought the camera and the ship sat at idle thrust
      // while the pilot dragged in vain (the owner's live report:
      // "the ship did not move at all"). The control keeps its
      // gesture; the ground simply never hears it.
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
      // INPUT OWNERSHIP (Slice 1): a press that starts inside a panel
      // belongs to the panel — NEVER to the ground. The audit drove a
      // comms-bar drag walking the body 3–4 m (touch) and, mid-fight
      // on desktop, turning the view AND firing the gun: the ground
      // claimed any non-button press, and a panel's bar is not a
      // button. The panel keeps its own drag (its window listeners
      // own the pointer from here); the ground simply never hears it.
      if ((e.target as HTMLElement | null)?.closest("[data-ground-panel]")) return;
      // THE SEATED MOUSE STICK (stranded-seat fix, Nov 23 2026):
      // the claim split below has always refused the mouse the
      // stick — "desktop moves on keys" — a ruling from before the
      // laptop players arrived, and on a laptop it left the flight
      // stick dead under the owner's hand (his live report: the
      // controls "are not right for the mouse"). Seated, the stick
      // IS the flight stick (and the buggy's wheel): a mouse press
      // that lands on it claims it, and the drag flies her on the
      // same unified pointer path touch rides. On foot the standing
      // law is untouched (mouse = look/fire, keys move).
      const r0 = rect();
      const mouseStick =
        e.pointerType === "mouse" &&
        vehRef.current.mode !== "foot" &&
        joy.id === -1 &&
        stickHit(stickSettingsNow(), r0.width, r0.height, e.clientX - r0.left, e.clientY - r0.top);
      // THE MOUSE IS A CLICKER (owner's direct order, Nov 25 2026):
      // there is NO pointer lock anywhere in this view — a click
      // never captures the mouse into camera control. What used to
      // be Slice 6's lock (first press asked for it; while locked,
      // document ears owned movementX look and LMB fire) is cut
      // out whole. The drag path below is now the mouse's only
      // road, and it was always complete: press-and-drag looks
      // (the claim split + pushLook), a held mouse drag is the
      // trigger (the frame loop's held-mouse term), the stick
      // claims its press, and a clean tap designates. The camera
      // moves on deliberate input — a held drag — never on a click.
      // THE OPTICS TAP (owner's model): while the goggle is on and a
      // seat is selected, ANY press on the ground that stays a CLICK
      // is a designation — tracked here, before the claim split, so a
      // target standing under the stick can still be clicked. A press
      // that travels becomes the stick or the look exactly as it
      // always has; only a clean tap designates.
      if (opticsOnRef.current && opticsRef.current?.selectedId && fightRef.current?.phase === "fighting") {
        tapTrack = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
        opticsDiag.arms++;
        opticsDiag.last = `tap armed (${e.pointerType} #${e.pointerId})`;
      }
      const r = rect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // Capture is a nicety, never a gate: a pointer that died
      // between the event and this line (a CDP tap's instant release,
      // a cancelled touch) throws InvalidStateError — and an
      // exception here would eat the whole gesture AND count as a
      // page error. The claim below stands either way.
      try {
        container.setPointerCapture?.(e.pointerId);
      } catch {
        /* the gesture proceeds uncaptured */
      }
      // THE CLAIM SPLIT (owner's visible-stick ruling, Nov 2 2026):
      // a touch takes the stick ONLY by landing on it — its base
      // plus a thumb's grace. Movement has exactly one door, and it
      // is visible. Every other press is the LOOK: the aim finger is
      // free anywhere it lands, on either half of the screen. The
      // mouse never drives the stick ON FOOT (desktop moves on
      // keys) — its press is the look's, and in a fight it is also
      // a trigger press (the drag-held fire term below; under AUTO
      // FIRE it flips the latch instead). Seated is the one
      // exception (stranded-seat fix, Nov 23 2026, above): the
      // mouseStick press claims the stick and flies her.
      if ((e.pointerType !== "mouse" || mouseStick) && joy.id === -1 && stickHit(stickSettingsNow(), r.width, r.height, x, y)) {
        const c = stickCenterPx(stickSettingsNow(), r.width, r.height);
        joy.id = e.pointerId;
        joy.ox = c.x;
        joy.oy = c.y;
        joy.dx = 0;
        joy.dy = 0;
        joy.r = stickTravelPx(deviceSnapshot().stickSize);
        // The pickup is judged on the FRAME clock (the rAF pass
        // below), so the claim is stamped on that same clock, here,
        // when the handler runs — never on the event's own
        // timeStamp. An event minted early and delivered late
        // (a saturated main thread, a synthetic event with a stale
        // or zero stamp) would otherwise read as a long still hold
        // the moment it lands, and a steering pull would convert
        // to a carry before its first move is even processed.
        joy.downT = performance.now();
        joy.maxDisp = 0;
        joy.carrying = false;
        paintStick();
        flick.down(e.timeStamp, x, y);
      } else if (
        e.pointerType !== "mouse" &&
        lookPtr.id !== -1 &&
        pinch.aId === -1 &&
        e.pointerId !== lookPtr.id
      ) {
        // THE SECOND FINGER LANDS: the pinch begins. The first
        // finger's look claim stays claimed but frozen (its moves
        // now price the zoom); the zoom reads from this distance.
        pinch.aId = lookPtr.id;
        pinch.ax = lookPtr.lx;
        pinch.ay = lookPtr.ly;
        pinch.bId = e.pointerId;
        pinch.bx = e.clientX;
        pinch.by = e.clientY;
        pinch.d0 = Math.hypot(pinch.bx - pinch.ax, pinch.by - pinch.ay);
        pinch.zoom0 = boomZoomRef.current;
      } else if (lookPtr.id === -1) {
        lookPtr.id = e.pointerId;
        lookPtr.lx = e.clientX;
        lookPtr.ly = e.clientY;
        lookPtr.mouse = e.pointerType === "mouse";
        if (e.pointerType === "mouse") flipAutoFire();
      }
      e.preventDefault();
    };
    const onMove = (e: PointerEvent) => {
      // The optics tap judges travel from ANY claim's motion — a
      // press that moves is a gesture (stick, look, steer), never a
      // designation, whichever pointer claimed it.
      if (tapTrack && tapTrack.id === e.pointerId && Math.hypot(e.clientX - tapTrack.x, e.clientY - tapTrack.y) > 12) {
        tapTrack.moved = true;
      }
      if (e.pointerId === joy.id) {
        const r = rect();
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        if (joy.carrying) {
          // THE CARRY: the base rides the thumb to its new home.
          // The hero does NOT move (the knob never left center), the
          // flick never hears it (a placement is not a burst), and
          // the release is what saves the home.
          const c = clampStickCenter(px, py, deviceSnapshot().stickSize, r.width, r.height);
          joy.ox = c.x;
          joy.oy = c.y;
          paintStick();
          return;
        }
        // The flick tracker hears the thumb's RAW travel (the stick
        // below clamps its own reading to the radius; a throw is
        // longer than the stick).
        flick.move(e.timeStamp, px, py);
        let dx = px - joy.ox;
        let dy = py - joy.oy;
        const len = Math.hypot(dx, dy);
        joy.maxDisp = Math.max(joy.maxDisp, len);
        if (len > joy.r) {
          dx = (dx / len) * joy.r;
          dy = (dy / len) * joy.r;
        }
        joy.dx = dx;
        joy.dy = dy;
        paintStick();
      } else if (pinch.aId !== -1 && (e.pointerId === pinch.aId || e.pointerId === pinch.bId)) {
        // THE PINCH MOVES: track the finger, re-price the boom from
        // the gesture's start. Neither finger speaks to the look
        // while the pinch stands.
        if (e.pointerId === pinch.aId) {
          pinch.ax = e.clientX;
          pinch.ay = e.clientY;
        } else {
          pinch.bx = e.clientX;
          pinch.by = e.clientY;
        }
        const d = Math.hypot(pinch.bx - pinch.ax, pinch.by - pinch.ay);
        boomZoomRef.current = boomZoomAfterPinch(pinch.zoom0, d - pinch.d0);
      } else if (e.pointerId === steerRef.current.id) {
        // THE FIRING THUMB STEERS (Slice 3): the pad holds its own
        // pointer capture, so its moves retarget to the pad and
        // bubble through this container — the pad pointer was
        // registered by the pad's own press (see the JSX). Its drag
        // steers the look at the FINE-AIM rate while the weapon
        // speaks: one-thumb track-and-shoot, the CoD test.
        const st = steerRef.current;
        const dx = e.clientX - st.lx;
        const dy = e.clientY - st.ly;
        st.lx = e.clientX;
        st.ly = e.clientY;
        pushLook(dx, dy, e.timeStamp, true);
      } else if (e.pointerId === lookPtr.id) {
        const dx = e.clientX - lookPtr.lx;
        const dy = e.clientY - lookPtr.ly;
        lookPtr.lx = e.clientX;
        lookPtr.ly = e.clientY;
        pushLook(dx, dy, e.timeStamp, false);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === joy.id) {
        if (joy.carrying) {
          // THE SET-DOWN: the release saves the home (fractions of
          // the ground, so it survives rotation and resize) — and a
          // placement NEVER speaks to the flick: no burst verdict
          // hides in a drag-home. A cancelled carry drops the stick
          // back where the record already has it.
          if (e.type !== "pointercancel") {
            const r = rect();
            setDeviceStickHome(stickHomeFromCenter(joy.ox, joy.oy, r.width, r.height));
          }
          joy.carrying = false;
          setStickCarryUi(false);
          joy.id = -1;
          joy.dx = 0;
          joy.dy = 0;
          paintStick();
        } else {
          // The release is where a swipe speaks: a cancelled gesture
          // never speaks at all; a completed one is read once, here.
          if (e.type === "pointercancel") {
            flick.cancel();
          } else {
            const r = rect();
            const verdict = flick.up(e.timeStamp, e.clientX - r.left, e.clientY - r.top);
            if (verdict === "burst-on") burstIntent.on = true;
            else if (verdict === "burst-off") burstIntent.on = false;
          }
          joy.id = -1;
          joy.dx = 0;
          joy.dy = 0;
          // The knob springs home; the BASE STAYS (the ruling — the
          // stick is on the glass whether a thumb is on it or not).
          paintStick();
        }
      }
      if (pinch.aId !== -1 && (e.pointerId === pinch.aId || e.pointerId === pinch.bId)) {
        // THE PINCH ENDS: the device record takes the zoom, so it
        // stands when he comes back. A surviving LOOK finger keeps
        // its claim, but its anchor jumps to where it stands now —
        // the next move prices from here, never a leap.
        setDeviceBoomZoom(boomZoomRef.current);
        if (e.pointerId === pinch.bId && lookPtr.id === pinch.aId) {
          lookPtr.lx = pinch.ax;
          lookPtr.ly = pinch.ay;
        }
        pinch.aId = -1;
        pinch.bId = -1;
      }
      if (e.pointerId === lookPtr.id) {
        lookPtr.id = -1;
        lookPtr.mouse = false;
      }
      // THE DESIGNATION CLICK lands at release: a short press that
      // never travelled designates what sits under its point.
      if (tapTrack && e.pointerId === tapTrack.id) {
        const tr = tapTrack;
        tapTrack = null;
        if (e.type === "pointercancel") opticsDiag.last = "tap resolved: cancelled";
        else if (tr.moved) opticsDiag.last = "tap resolved: it travelled (a gesture, not a click)";
        else if (e.timeStamp - tr.t > 350) opticsDiag.last = `tap resolved: too slow (${Math.round(e.timeStamp - tr.t)}ms)`;
        else if (bufW <= 0 || bufH <= 0) opticsDiag.last = "tap resolved: no buffer yet";
        else {
          const r = rect();
          designateAt(((e.clientX - r.left) / r.width) * bufW, ((e.clientY - r.top) / r.height) * bufH);
        }
      }
      // The pad's own up/cancel clears its steer too — this is the
      // backstop for a release the pad never sees.
      if (e.pointerId === steerRef.current.id) steerRef.current.id = -1;
    };
    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerup", onUp);
    container.addEventListener("pointercancel", onUp);
    // THE BOOM ZOOM'S DESKTOP DOOR (camera build): the wheel over
    // the ground dollies the boom — scroll down pulls back (more
    // land in frame), scroll up pushes in. THIRD PERSON ONLY: in
    // first person the wheel is not the camera's to take. The
    // record takes each settled notch, so the zoom stands.
    const onWheel = (e: WheelEvent) => {
      if (camModeRef.current !== "third") return;
      e.preventDefault();
      boomZoomRef.current = boomZoomAfterWheel(boomZoomRef.current, e.deltaY);
      setDeviceBoomZoom(boomZoomRef.current);
    };
    container.addEventListener("wheel", onWheel, { passive: false });

    // The drive's eyes (read-only, mirroring the beachhead's
    // __bhProbe): the optics state, a member's screen point off the
    // live pick boxes, and a member's truth — so a proof can tap a
    // real body and read real damage.
    const gvProbe = {
      optics: () => {
        const o = opticsRef.current;
        if (!o) return null;
        return {
          on: o.on,
          selectedId: o.selectedId,
          aimId: lastAimId,
          seats: o.seats.map((s) => ({
            id: s.id,
            kind: s.kind,
            commandable: s.commandable,
            building: s.building,
            readyIn: seatReadyIn(o, s, o.nowT),
            queued: !!o.cycles.get(s.id)?.queued,
            canAfford: seatCanAfford(o, s),
          })),
        };
      },
      memberScreen: (id: string): [number, number] | null => {
        const b = pickBoxes.find((x) => x.id === id);
        if (!b || bufW <= 0 || bufH <= 0) return null;
        const r = rect();
        return [
          r.left + ((b.x0 + b.x1) / 2) * (r.width / bufW),
          r.top + ((b.y0 + b.y1) / 2) * (r.height / bufH),
        ];
      },
      member: (id: string) => {
        const m = fightRef.current?.members.find((x) => x.id === id);
        return m ? { hp01: m.hp01, state: m.state, x: m.x, z: m.z } : null;
      },
      members: () =>
        fightRef.current?.members.map((m) => ({ id: m.id, kind: m.kind, hp01: m.hp01, state: m.state })) ?? [],
      phase: () => fightRef.current?.phase ?? null,
      diag: () => ({ ...opticsDiag }),
    };
    (canvas as unknown as { __gvProbe?: typeof gvProbe }).__gvProbe = gvProbe;

    // THE MOUSE IS A CLICKER (Nov 25 2026): Slice 6's pointer-lock
    // ears stood here — document mousemove pricing movementX into
    // the look, mousedown as the locked trigger, pointerlockchange
    // retiring the drag claim. All cut with the lock itself (see
    // onDown). The mouse speaks only through the container's own
    // pointer ears above: drag to look, hold to fire, tap to
    // designate — the cursor is never captured, never hidden.

    // THE DESIGNATION, BY KEY (keyboard map, Nov 21 2026): T names the
    // body under the crosshair; Tab walks the living enemy. Both write
    // the SAME RadarDesignation the radar/spoke tap writes (its own
    // construction — see the spoke handler), and the lock judge seeds
    // off it exactly as it does for a tap. Seated + fighting only: on
    // foot there is no lock (the Nov 12 design — troops are ordered,
    // not driven), so off the seat the keys stand ready and do nothing.
    const designateMember = (m: FightState["members"][number]) => {
      const f = fightRef.current;
      if (!f) return;
      const o = opticsRef.current;
      setRadarDesignation({
        entityKind: "contact",
        entityId: m.id,
        memberId: m.id,
        presenceId: null,
        x: m.x,
        z: m.z,
        weapons: o ? bearingWeapons(o, f) : [],
      });
      sound.click();
    };
    const lockKeyContext = (): FightState | null => {
      const f = fightRef.current;
      const veh = vehRef.current;
      if (!f || f.phase !== "fighting") return null;
      if (veh.mode !== "buggy" && veh.mode !== "ship") return null;
      return f;
    };
    const kbLockTarget = (): boolean => {
      const f = lockKeyContext();
      if (!f) return false;
      const mid = aimIdRef.current;
      const m = mid ? f.members.find((mm) => mm.id === mid && mm.state !== "dead") : undefined;
      if (!m) return false;
      designateMember(m);
      return true;
    };
    const kbCycleTarget = (back: boolean): boolean => {
      const f = lockKeyContext();
      if (!f) return false;
      const veh = vehRef.current;
      const vx = veh.mode === "buggy" && veh.buggy ? veh.buggy.x : (poseRef.current?.x ?? 0);
      const vz = veh.mode === "buggy" && veh.buggy ? veh.buggy.z : (poseRef.current?.z ?? 0);
      const alive = f.members
        .filter((m) => m.state !== "dead")
        .sort((a, b) => Math.hypot(a.x - vx, a.z - vz) - Math.hypot(b.x - vx, b.z - vz));
      if (alive.length === 0) return false;
      const cur = radarDesignationRef.current?.memberId ?? null;
      const idx = alive.findIndex((m) => m.id === cur);
      const next = alive[(idx + (back ? -1 : 1) + alive.length) % alive.length];
      designateMember(next);
      return true;
    };

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      // THE FOCUS GUARD (keyboard map): while the player types in any
      // text field, keys are letters — the shared guard, game/keyboard.ts.
      if (isTypingTarget(e.target)) return;
      if (e.code === "Escape" && down) {
        // NO DEATH-DODGE (Nov 6 2026): Escape no longer exits — not
        // even at the door. It ANSWERS with the way home (the same
        // guidance every refused exit raises). The browser still
        // takes Escape for pointer-lock release on its own; the
        // game's half of the key is guidance, never a leave.
        doorGuideKeyRef.current();
        return;
      }
      if (e.code === "KeyC" && down && !e.repeat) {
        toggleCamRef.current();
        return;
      }
      // H USED TO flip the ground HUD here (Nov 6 2026 hot switch).
      // The approved keyboard map (Nov 21 2026) gives H to the Rallies
      // window — the shell keys own it now, and this binding is retired
      // so the two can never answer one press together. The HUD switch
      // keeps its touch doors: the rail's Hide HUD tab and the mini
      // radar itself.
      // Shift is the desktop swipe (owner's amendment): a TAP
      // toggles burst — on, off — never a hold. (Held Shift used to
      // mean "run"; the keys run at full magnitude now, and the tap
      // is the whole of Shift's job.)
      if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && down && !e.repeat) {
        burstIntent.on = !burstIntent.on;
      }
      // AUTO FIRE's desktop edge (keyboard map, Nov 21 2026): Space
      // mirrors the fire PAD's own rule — a press fires (the held term
      // in the loop is the trigger), and a DOUBLE-TAP (two presses
      // inside the pad's 500 ms, repeats ignored) flips the latch.
      // Before the map, a single tap flipped it; the pad's rule is
      // the one rule now, on pad and key alike.
      if (e.code === "Space" && down && !e.repeat) {
        if (kbTap.press("Space", e.timeStamp)) flipAutoFire();
      }
      // Posture keys (desktop; the touch cluster is the primary
      // door): X kneel, Z prone, J jump, Q/E lean. Edges only — a
      // held key never machine-guns the stance.
      if (down && !e.repeat) {
        if (e.code === "KeyX") postureCtlRef.current.kneel = true;
        else if (e.code === "KeyZ") postureCtlRef.current.prone = true;
        else if (e.code === "KeyJ") postureCtlRef.current.jump = true;
        else if (e.code === "KeyQ") postureCtlRef.current.lean = postureCtlRef.current.lean === -1 ? 0 : -1;
        // KeyE leaned right once; the approved map (Nov 21 2026) makes
        // E the USE key (below), so lean-right's key is retired — the
        // touch lean arrows remain its door.
      }
      // THE KEYBOARD MAP's ground keys (Nov 21 2026; game/keyboard.ts):
      // E uses what stands, T/Tab work the lock, V holds the talk.
      // A standing dialog owns its keys — these stand down under one.
      if (!down && e.code === "KeyV" && kbTalk.which) {
        const which = kbTalk.which;
        kbTalk.which = null;
        pressTestId(which);
      }
      if (down && !e.repeat && !overlayDialogStands()) {
        if (e.code === "KeyE") {
          // USE: press the standing prompt a TAP would hit — several
          // prompts can stand at once (the exit door in reach behind
          // the board prompt), and the tap's answer is the uncovered
          // one (pressStandingPrompt). The stack order breaks ties:
          // the seat's own step-out first while seated, then the
          // board door, the exit door, and the work doors. Every press
          // is the button's own onClick, so a key can never do what a
          // tap would not.
          pressStandingPrompt([
            "veh-stepout-ship",
            "veh-jump-out",
            "veh-dismount",
            "ground-vehicle-board",
            "ground-door-step",
            "ground-site-plant",
            "ground-turret-prompt",
            "ground-fb-door",
            "belt-land",
            "belt-cut",
          ]);
          return;
        }
        if (e.code === "KeyV") {
          // The talk path, in the order the surfaces stand: the
          // ground panel's own mic, the comms window's mic, or raise
          // the comms window and key its mic (the shell Enter's own
          // door). Keyup ends only the talk this key started.
          if (pressTestId("ground-comms-mic")) { kbTalk.which = "ground-comms-mic"; return; }
          if (pressTestId("comms-window-mic")) { kbTalk.which = "comms-window-mic"; return; }
          openWindow("comms");
          requestAnimationFrame(() => {
            if (pressTestId("comms-window-mic")) kbTalk.which = "comms-window-mic";
          });
          return;
        }
        if (e.code === "KeyT") {
          kbLockTarget();
          return;
        }
        if (e.code === "Tab") {
          if (kbCycleTarget(e.shiftKey)) e.preventDefault();
          return;
        }
      }
      keys.add(e.code);
      if (!down) keys.delete(e.code);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    // ---------- THE PLANET STITCH (Nov 20 2026) ----------
    // The ground is the planet: the hero's section is resolved from
    // his pose every frame (two floor divisions — nothing when no
    // stitch rides this ground), and when it CHANGES the streamed
    // colonies reconcile: the old ring's stitched boxes come out of
    // scene.boxes, the new ring's go in. Every consumer of the box
    // list (movement, the fight, both renderers) reads it fresh per
    // frame, so a colony's ground simply STANDS there the moment
    // its section streams — mid-flight, mid-drive, no seam, no
    // freeze (a build is a few dozen boxes of pure math). The
    // readout (section + holder) mirrors to React only on change,
    // the fbDoorName discipline.
    const stitchReconcile = () => {
      const sp = stitchPropsRef.current;
      if (!sp) return;
      const sec = sectionAtPoint(sp.anchorSection, pose.x, pose.z);
      const key = `${sec.col}x${sec.row}`;
      const holder = groundColonyAtSection(sp.colonies, sec);
      const holderName = holder ? holder.ownerName : null;
      const uiKey = `${key}|${holderName ?? ""}`;
      if (stitchUiKeyRef.current !== uiKey) {
        stitchUiKeyRef.current = uiKey;
        setStitchUi({ section: sec, holder: holderName });
      }
      if (stitchStreamRef.current.key === key) return;
      stitchStreamRef.current.key = key;
      for (let i = scene.boxes.length - 1; i >= 0; i--) {
        if (isStitchBoxId(scene.boxes[i].id)) scene.boxes.splice(i, 1);
      }
      const stream = coloniesToStream(sp.colonies, sec);
      for (const c of stream) {
        for (const b of stitchedBoxesFor(c, sp.anchorSection, viewerColonyId, sp.worldId, sp.relationOf ?? undefined)) {
          scene.boxes.push(b);
        }
      }
      stitchStreamRef.current.colonyIds = stream.map((c) => c.id);
    };

    // ---------- the loop ----------
    let raf = 0;
    let lastTs = performance.now();
    const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const work0 = performance.now();
      const dt = Math.max(0, Math.min(0.05, (ts - lastTs) / 1000));
      lastTs = ts;
      frames++;
      stitchReconcile();
      if (ts - fpsT >= 500) {
        fps = Math.round((frames * 1000) / (ts - fpsT));
        frames = 0;
        fpsT = ts;
      }
      // THE FREEZE GUARD (engine-freeze crew, Nov 20 2026 — the
      // GPU section header carries the story): while the new
      // engine runs, a delivered rate sustained under the floor
      // steps the working cap down one rung of the ladder in
      // game/ground/gpu-cap.ts. The buffer follows through
      // ensureBuffer on this very frame; the display canvas is
      // resized to match here. A probe-set rung suspends the
      // guard (the ladder drives own the cap while they measure).
      if (gpuState === "on" && gpuCapOverride === null) {
        if (gpuOnSince === 0) gpuOnSince = ts;
        if (fps >= GPU_FPS_FLOOR) {
          gpuSlowSince = 0;
        } else if (fps > 0 && ts - gpuOnSince > GPU_START_GRACE_MS) {
          if (gpuSlowSince === 0) gpuSlowSince = ts;
          else if (ts - gpuSlowSince >= GPU_SLOW_SUSTAIN_MS) {
            const next = gpuAutoCapNext(gpuAutoCap ?? GPU_CAP_PX);
            if (next !== null) {
              gpuAutoCap = next;
              sizeDisplay();
            }
            gpuSlowSince = 0;
          }
        }
      }
      if (!ensureBuffer() || !bufCtx || !bufCanvas || !img || !px) return;
      const W = bufW;
      const H = bufH;
      // FULL RENDERING (Nov 8 2026): buffer px per CSS px. The
      // buffer is DPR-true now, so every screen-space size constant
      // in this pass (line widths, plate type, mote/spark sizes) is
      // multiplied by uiScale to hold the on-screen size it was
      // tuned at — the world sharpens, its furniture does not shrink.
      const uiScale = W / Math.max(1, container.clientWidth);

      // THE PICKUP (the stick's placement, owner's ruling): a press
      // held STILL on the stick — inside the slop for the pickup
      // beat — lifts the base into the hand. Judged here, on the
      // frame clock, because a perfectly still thumb sends no move
      // events to judge by. A steering thumb is never this still:
      // the slop is spent by any real drive. The flick is cancelled
      // at the lift — a placement can never read as a burst swipe —
      // and while carried, the knob sits centered: the hero stands.
      if (
        joy.id !== -1 && !joy.carrying &&
        ts - joy.downT >= STICK_PICKUP_MS && joy.maxDisp <= STICK_PICKUP_SLOP_PX
      ) {
        joy.carrying = true;
        joy.dx = 0;
        joy.dy = 0;
        flick.cancel();
        setStickCarryUi(true);
        paintStick();
      }

      // DOOR WALK-TO (Dec 1 2026): an armed walk steers this
      // frame. Any hand of his own — the stick claimed, a
      // movement key down — takes the body back the same frame;
      // the fallen and the seated are never carried (the walk
      // stands down where it stands). Arrival fires the door's
      // own verb inside its own radius; four seconds without
      // closing half a meter is a wall, and the blocked walk
      // says so once on the door's note line instead of walking
      // at a wall forever.
      let walkSteer: { fwd: number; strafe: number } | null = null;
      const dw = doorWalkRef.current;
      if (dw) {
        const handOn = joy.id !== -1
          || keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD")
          || keys.has("ArrowUp") || keys.has("ArrowDown") || keys.has("ArrowLeft") || keys.has("ArrowRight");
        if (handOn || vehRef.current.mode !== "foot" || fightRef.current?.phase === "fallen") {
          doorWalkRef.current = null;
        } else {
          let tx = 0;
          let tz = 0;
          let arrived = false;
          let gone = false;
          if (dw.kind === "exit") {
            tx = scene.door.x;
            tz = scene.door.z;
            arrived = atDoor(scene, pose.x, pose.z);
          } else if (dw.vehicle === "buggy") {
            const b = vehRef.current.buggy;
            if (!b) gone = true;
            else {
              tx = b.x;
              tz = b.z;
              arrived = Math.hypot(pose.x - tx, pose.z - tz) <= 4;
            }
          } else {
            const sh = vehRef.current.ship;
            if (!sh) gone = true;
            else {
              tx = sh.x;
              tz = sh.z;
              arrived = Math.hypot(pose.x - tx, pose.z - tz) <= 6;
            }
          }
          if (gone) {
            doorWalkRef.current = null;
          } else if (arrived) {
            doorWalkRef.current = null;
            if (dw.kind === "exit") stepThroughDoor();
            else if (dw.vehicle === "buggy") vehSeatHandlersRef.current.mountBuggy();
            else vehSeatHandlersRef.current.takeShip();
          } else {
            const s = doorWalkSteer(pose.x, pose.z, pose.yaw, tx, tz);
            const watch = doorWalkWatchRef.current;
            if (s.dist < watch.dist - 0.5) {
              watch.dist = s.dist;
              watch.t = ts;
            }
            if (ts - watch.t > 4000) {
              doorWalkRef.current = null;
              speakDoorNote(t("ground.door.blocked", "The way is blocked — he cannot reach the door from here."));
            } else {
              walkSteer = { fwd: s.fwd, strafe: s.strafe };
            }
          }
        }
      }
      // input → body
      let fwd = 0;
      let strafe = 0;
      if (walkSteer) {
        fwd = walkSteer.fwd;
        strafe = walkSteer.strafe;
      } else if (joy.id !== -1) {
        fwd = -joy.dy / joy.r;
        strafe = joy.dx / joy.r;
      } else {
        const f = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
        const s = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
        if (keys.has("ArrowLeft")) pose.yaw -= 1.9 * dt;
        if (keys.has("ArrowRight")) pose.yaw += 1.9 * dt;
        const len = Math.hypot(f, s);
        if (len > 0) {
          // Keys run at full magnitude (ground-model's contract:
          // "Keyboard input (magnitude 1) runs"). Shift no longer
          // throttles the pace — it toggles the burst (see onKey).
          fwd = f / len;
          strafe = s / len;
        } else if (burstIntent.on && deviceSnapshot().autoRun) {
          // AUTO RUN (owner's ruling, Nov 2 2026): the burst latch
          // carries the run hands-free — no stick, no keys, yet the
          // hero runs FORWARD at the latched pace, steering by the
          // camera (yaw turns the run; the arrow keys above still
          // turn him). It lives and dies WITH the latch: a swipe
          // down, a Shift tap, a dry pool (the model's report drops
          // the intent below) or the Settings toggle ends it — and
          // any stick drive or WASD press retakes the body manually
          // for as long as it lasts.
          fwd = 1;
          strafe = 0;
        }
      }
      // The rim failsafe, read off the stick itself: only the
      // joystick asserts it (joy live), from its own clamped
      // magnitude — the keys take the else-branch above at
      // magnitude 1 and must never trip this, or every held
      // movement key would become a burst hold.
      const rim = joy.id !== -1 && Math.hypot(fwd, strafe) >= BURST_MIN_MAG;
      // THE THROTTLE LATCH (item 7, ground-art-fix Nov 8 2026 —
      // owner: "If I drag my finger up to the top of the gas pedal,
      // I wanna be able to leave it there and let me run"): in the
      // buggy, a stick pushed to the rim and RELEASED holds its
      // pace — the driving twin of the foot burst latch above. A
      // brake/reverse push (stick back) breaks it the same frame; a
      // fresh forward push takes the throttle back; steering (the
      // stick's x) and the look never touch it. Touch-stick only:
      // the keyboard's W is already a hold, and its release must
      // stop her. The ship does NOT latch (named seam — her throttle
      // is the same stick, but the ruling was the buggy's).
      const vehSeat = vehRef.current;
      let buggyThrottle = fwd;
      if (vehSeat.mode === "buggy") {
        const joyNow = joy.id !== -1;
        if (joyNow) vehSeat.lastFwd = fwd;
        if (
          vehSeat.joyWasActive && !joyNow &&
          vehSeat.lastFwd >= 0.95 &&
          Math.abs(vehSeat.buggy?.speed ?? 0) > 1
        ) {
          vehSeat.throttleLatch = true;
        }
        vehSeat.joyWasActive = joyNow;
        if (vehSeat.throttleLatch) {
          if (fwd < -0.05 || fwd > 0.1) vehSeat.throttleLatch = false;
          else buggyThrottle = 1;
        }
      } else if (vehSeat.throttleLatch) {
        vehSeat.throttleLatch = false;
      }
      // The body steps THROUGH the posture layer: same move input,
      // same burst contract — the stance decides the rest (prone
      // crawls, kneel walks, a jump leaves the ground, lean shifts
      // the exposed point). Boundary contacts ride through, so the
      // field-edge ward still speaks. In a machine the boots stand
      // down: the vehicle step below owns the body (VEHICLES).
      if (vehRef.current.mode === "foot") {
        const ctl = postureCtlRef.current;
        const pIn = {
          jumpPressed: ctl.jump,
          kneelPressed: ctl.kneel,
          pronePressed: ctl.prone,
          lean: ctl.lean,
        };
        ctl.jump = false;
        ctl.kneel = false;
        ctl.prone = false;
        const stepped = stepPosture(
          posture,
          body,
          pIn,
          { fwd, strafe, burst: burstIntent.on, rim },
          pose.yaw,
          dt,
          scene.boxes,
          frameContacts,
          heightAtFn,
        );
        posture = stepped.posture;
        body = stepped.body;
        if (posture.base !== postureMirror.base || posture.lean !== postureMirror.lean) {
          postureMirror.base = posture.base;
          postureMirror.lean = posture.lean;
          setPostureUi({ base: posture.base, lean: posture.lean });
        }
      }
      const profile = targetProfile(posture);
      // One command, one burn: if the model says the latch isn't
      // live — pool spent to empty mid-burn, or a swipe that arrived
      // under the engage floor and was refused — the intent is spent
      // too. It never re-fires on its own when the pool refills;
      // the next burn takes a fresh swipe (or a fresh tap). This
      // consumes the LATCH only: the rim above is re-derived from
      // the thumb every frame and is not the rule's to touch — a
      // rim still held keeps asserting under a spent latch, and a
      // latch still on is untouched when the rim eases off.
      if (burstIntent.on && body.bursting !== true) burstIntent.on = false;
      // ---- BURST FEEDBACK (owner, Oct 27 2026 04:20) ----
      // The edge-detector reads the stepped body; its cues are
      // voiced through the sound engine when the device's Burst
      // alerts toggle allows (read fresh at the event, the chat
      // chime's own pattern), and the visual states mirror into
      // React for the sliver. Cue → voice, from the engine's
      // existing shelf (no new audio assets):
      //   engage    → launch()  (the rising sweep — going fast)
      //   low       → error()   (the descending warning pair —
      //               PROVISIONAL: the engine carries no dedicated
      //               low-fuel chirp; flagged for the owner's ear)
      //   disengage → click()   (the Click Law's plain answer)
      //   dry       → click()   (the low alarm 1.5 s earlier is the
      //               dry tank's herald; the ending itself clicks)
      const fb = stepBurstFeedback(burstFeedback.state, body);
      burstFeedback.state = fb.state;
      for (const cue of audibleCues(fb.cues, deviceSnapshot().burstAlerts)) {
        if (cue === "engage") sound.launch();
        else if (cue === "low") sound.error();
        else sound.click();
      }
      const onNow = body.bursting === true;
      if (onNow !== burstMirror.on) {
        burstMirror.on = onNow;
        setBurstOn(onNow);
      }
      const lowNow = burstLowActive(body);
      if (lowNow !== burstMirror.low) {
        burstMirror.low = lowNow;
        setBurstLow(lowNow);
      }
      pose.x = body.x;
      pose.z = body.z;
      // ---------- VEHICLES: the machine steps ----------
      // In a machine, the machine IS the hero's body: it steps with
      // the same input the boots would have taken (the posture step
      // above stood down), and body/pose follow it — so the fight,
      // the camera, the fields and the radar all read the man where
      // he actually is: in the seat. The judges are vehicles.ts and
      // ship-flight.ts; this block only drives them.
      {
        const veh = vehRef.current;
        const vp = vehPropsRef.current;
        if (vp.enableVehicles) {
          // BUGGY ABOARD (Nov 14 2026): the recovery book says the
          // buggy rides inside the ship. The ground honors it the
          // frame it lands: a live buggy clears (a seated hero steps
          // out in place — body/pose already follow the machine), and
          // no spawn below may raise her while the flag stands. The
          // machines sync then writes buggy: null home, so no flush
          // resurrects a standing record under the aboard snapshot
          // (the two-truths state the diagnostic drive convicted).
          if (vp.aboard && veh.buggy) {
            if (veh.mode === "buggy") veh.mode = "foot";
            veh.buggy = null;
            veh.machineDue = true;
            setVehWheel((w) => (w === "buggy" ? null : w));
          }
          if (!veh.buggy && !vp.aboard) {
            // PERSISTENCE: a buggy left on THIS ground stands where
            // she was left; otherwise the door park, as always.
            // EITHER spot passes the clear test: a park inside a
            // box's collision rect is a hard pin (each step's
            // candidate is computed from the standing position, so
            // she could never drive out — the old door park sat
            // inside the command center's rect). clearBuggySpot
            // nudges a pinned spot to the nearest drivable ground;
            // a clear spot is untouched.
            const savedB = vp.machines ? savedBuggyFor(vp.machines, vp.groundId) : null;
            // THE DOOR PARK STANDS IN FRONT OF THE DOOR (dead-glass,
            // Nov 19 2026): the old park (spawn + (6, 6)) sits INSIDE
            // the command center's rect (home scene: x ±9.19, z
            // 123.8–136.2), so the clear test's spiral threw her ~12 m
            // from the entry pose — past the Machines window's own
            // 9 m mount gate. The returning player at his own door
            // got a Drive button that only refused ("walk to it")
            // toward a machine he could not see. The park now stands
            // on the open ground in front of the spawn (6.4 m out,
            // clear of the rect); the clear test still runs, and the
            // spiral remains the fallback where this spot is blocked.
            const parkB = savedB ?? { x: scene.spawn.x + 5, z: scene.spawn.z - 4, heading: pose.yaw };
            const clearB = clearBuggySpot(parkB.x, parkB.z, scene.boxes);
            veh.buggy = savedB
              ? buggyFromRecord({ ...savedB, x: clearB.x, z: clearB.z })
              : createBuggy(clearB.x, clearB.z, pose.yaw);
            // SCENE JOINERY: she spawns DRESSED — the saved fit
            // record is written onto the machine at birth, so the
            // buggy that appears carries the fitted gun, plating
            // and rack the desk/window fitted (one truth).
            if (vp.fits) applyBuggyFit(veh.buggy, vp.fits);
            // HER POWER (burn-cascade build): the record's tanks ride
            // home through buggyFromRecord; a machine with no power
            // block (fresh, or a pre-build record) fields at the
            // factory fill, on her race's order.
            if (!veh.buggy.power) veh.buggy.power = createMachinePower(vp.machineRace);
            veh.machineDue = true; // the standing truth syncs home
          }
          if (vp.hasShip && !veh.ship) {
            const savedS = vp.machines ? savedShipFor(vp.machines, vp.groundId) : null;
            // PARK HONESTY (the buggy's rule, extended): EITHER park
            // — the restored record or the door park — passes the
            // clear test for the ship's own footprint before she is
            // created on it. The door park (spawn + (-9, +6)) sits
            // inside the command center's rect under her footprint
            // read, and a hand-landed record can too; a pinned spot
            // nudges to the nearest ground she can honestly stand
            // on, a clear spot is untouched.
            // THE SHIP'S DOOR PARK, same ruling (dead-glass, Nov 19
            // 2026): the old park (spawn + (-9, +6)) also sits inside
            // the command center's rect under her footprint read, and
            // the spiral threw her ~16 m from the entry pose — past
            // her 12 m take-up gate, so "Take her up" only refused.
            // She now parks in front of the door on the other side,
            // 6.7 m out and 8.2 m from the buggy's park — close
            // enough that a man who just stepped out of the buggy
            // (dismount stands him ~2.5 m off her) is still inside
            // the take-up gate (~10.7 m), and clear of the rect
            // under her 6 m crush radius (z-gap 13.4 > 6.2 + 6);
            // the clear test still runs as the fallback.
            const parkS = savedS ?? { x: scene.spawn.x - 3, z: scene.spawn.z - 6, heading: pose.yaw };
            const clearSh = clearShipSpot(parkS.x, parkS.z, scene.boxes);
            veh.ship = createShip(
              clearSh.x,
              clearSh.z,
              savedS ? savedS.heading : pose.yaw,
              savedS?.pilotHeroId ?? heroIdRef.current ?? "pilot",
            );
            if (vp.fits) applyShipFit(veh.ship, vp.fits);
            // The record settles AFTER the fit dresses her: hull as
            // left (clamped to the fitted whole), ground mode, air
            // minutes — saved damage is never healed by a reload.
            if (savedS) applyShipRecord(veh.ship, savedS);
            // PILOT XP: the deed ledger settles on the accumulator
            // as restored — minutes flown before this view stood
            // were paid (or stranded) in their own session and
            // never re-pay here.
            veh.pilotLedger = createPilotDeedLedger(Math.floor(veh.ship.airMinutes));
            // HER POWER (burn-cascade build): the record's tanks ride
            // home through applyShipRecord; no power block = factory
            // fill on her race's order.
            if (!veh.ship.power) veh.ship.power = createMachinePower(vp.machineRace);
            veh.machineDue = true;
          }
          // THE MACHINE DOOR ARRIVES (boarding fix, Nov 23 2026):
          // a cockpit's GET IN named a machine on THIS ground
          // (vp.boardIntent — game/board-request.ts, consumed by
          // this ground's host). Now that she stands, the arrival
          // is placement: the hero is stood at her side, inside her
          // own boarding radius, and THE SAME verb the walk-up
          // BOARD door fires does the mounting — its gates (wreck,
          // down, dry, distance) read live off the pose at her
          // side and answer in the seat stack exactly as they do
          // in person. One-shot per intent: a refusal leaves him
          // standing at her hull with the BOARD door in reach,
          // never in a loop. If she does not stand on this ground
          // at all (the buggy rides aboard the ship; a ground with
          // no ship), the intent settles after a grace of frames
          // with the word spoken — the door never hangs.
          if (vp.boardIntent && !boardDoorDoneRef.current) {
            const want = vp.boardIntent;
            const target = want === "buggy" ? veh.buggy : veh.ship;
            const seat = vehSeatHandlersRef.current;
            if (target && seat) {
              boardDoorDoneRef.current = true;
              const tx = target.x + (want === "buggy" ? 2.2 : 3);
              const tz = target.z + (want === "buggy" ? 1.2 : 2);
              pose.x = tx;
              pose.z = tz;
              pose.yaw = Math.atan2(target.x - tx, target.z - tz);
              body.x = tx;
              body.z = tz;
              body.vx = 0;
              body.vz = 0;
              if (want === "buggy") seat.mountBuggy();
              else seat.takeShip();
              // THE COCKPIT HE ASKED FOR: the camp door is a
              // COCKPIT door — its room is the cockpit painting —
              // so the seat it lands him in stands with the
              // cockpit UP (first person: the dash, its wheel and
              // stick in front of him), not the chase view. His
              // own Camera button flips back whenever he wants
              // the outside view. (The walk-up BOARD door never
              // touches the camera — his ground, his view.)
              setCamMode("first");
              vp.onBoardIntentSettled?.();
            } else if (target && !seat) {
              // the handlers register in the render body before
              // the loop's first frame — a frame without them just
              // waits, it never settles an unseated arrival.
            } else {
              boardDoorWaitRef.current += 1;
              if (boardDoorWaitRef.current > 360) {
                boardDoorDoneRef.current = true;
                setVehNote(t("veh.boardNotHere", "She doesn't stand on this ground — her record names another field. Her cockpit in the Camp reads where she lies."));
                vp.onBoardIntentSettled?.();
              }
            }
          }
          // THE POCKET RESTORE (Nov 21 2026): the mount's first
          // wormhole read landed with his ship standing inside the
          // pocket — seat the pocket session at her recorded stand,
          // in flight over the pocket field. The PLAYER was never
          // trapped by her closing (his view's exit always stands;
          // he left and played on) — this is his SHIP's stand
          // coming home when he returns to her.
          if (pocketRestoreRef.current && veh.ship && !veh.belt) {
            const rec = pocketRestoreRef.current;
            pocketRestoreRef.current = null;
            veh.aboardHold = { ...rec.hold, plasma: rec.hold.plasma ?? 0 };
            veh.belt = {
              belt: pocketField(WORLD_CONFIG_PUBLIC.worldId),
              x: rec.x,
              z: rec.z,
              hold: veh.aboardHold,
              lives: { ...(wormholeRef.current?.pocketLives ?? {}) },
              cutting: false,
              lastCut: 0,
            };
            veh.ship.mode = "flying";
            veh.ship.altitudeM = Math.max(veh.ship.altitudeM, 500);
            veh.mode = "ship";
            setVehNote(t("wormhole.restored", "Your ship stands in the pocket where you left her — the field is yours to work. Her way out is her mouth, when the wormhole stands."));
          }
          // A fit changed while the machines stand (the window at
          // the machine posts server-side; the refreshed record
          // arrives as a new signature): re-dress them IN PLACE.
          // The apply writers touch fit fields only — position,
          // speed and battle damage carry on untouched.
          if (vp.fits && vp.fitSig !== veh.fitSig) {
            veh.fitSig = vp.fitSig;
            if (veh.buggy) applyBuggyFit(veh.buggy, vp.fits);
            if (veh.ship) applyShipFit(veh.ship, vp.fits);
          }
          // HER TANKS, FROM THE DESK (pilot-recovery, Nov 21 2026):
          // a refuel is a server verb — it lands in the machines
          // record (and the window's ledger reads it fresh) while
          // THIS view's machines keep the tanks they spawned with,
          // and the take-off gate reads this view. A stranded pilot
          // who loaded his tanks from the seat was still refused at
          // the lift, in the same session, forever (the desk paths
          // had the same seam — a keeper refuel never reached the
          // standing view either). While a machine stands AT REST
          // the record's tanks are the truth and she adopts them in
          // place — position, mode and damage untouched. At rest
          // only: under way the view's own burn runs ahead of the
          // record's echo, and adopting the echo would refund spent
          // fuel.
          if (vp.machines) {
            const sRec = savedShipFor(vp.machines, vp.groundId);
            if (sRec?.power && veh.ship && veh.ship.mode === "parked"
              && (veh.ship.power?.fuel !== sRec.power.fuel || veh.ship.power?.battery !== sRec.power.battery || veh.ship.power?.active !== sRec.power.active)) {
              veh.ship.power = { ...sRec.power };
            }
            const bRec = savedBuggyFor(vp.machines, vp.groundId);
            if (bRec?.power && veh.buggy && veh.buggy.speed === 0
              && (veh.buggy.power?.fuel !== bRec.power.fuel || veh.buggy.power?.battery !== bRec.power.battery || veh.buggy.power?.active !== bRec.power.active)) {
              veh.buggy.power = { ...bRec.power };
            }
            // THE CARRIER'S ARRIVAL (same seam, the position half):
            // a recovery transit settles in the record — the ship
            // lands beside the buggy she was called to — while this
            // view's parked ship keeps her old stand, so the pilot
            // who called her watches an empty field and his ship
            // "never comes". A parked machine the pilot is NOT
            // seated in adopts the record's stand when it has
            // plainly moved (a settle's jump, never a drift: the
            // view's own flushes echo back equal and pass silent).
            if (sRec && veh.ship && veh.mode !== "ship" && veh.ship.mode === "parked"
              && Math.hypot(veh.ship.x - sRec.x, veh.ship.z - sRec.z) > 2) {
              veh.ship.x = sRec.x;
              veh.ship.z = sRec.z;
              veh.ship.heading = sRec.heading;
              // Her tanks ride with the jump: the flight that moved
              // her burned what the record says it burned.
              if (sRec.power) veh.ship.power = { ...sRec.power };
              veh.machineDue = true;
            }
            if (bRec && veh.buggy && veh.mode !== "buggy" && veh.buggy.speed === 0
              && Math.hypot(veh.buggy.x - bRec.x, veh.buggy.z - bRec.z) > 2) {
              veh.buggy.x = bRec.x;
              veh.buggy.z = bRec.z;
              veh.buggy.heading = bRec.heading;
              if (bRec.power) veh.buggy.power = { ...bRec.power };
              veh.machineDue = true;
            }
          }
          if (veh.exitNudge) {
            veh.exitNudge = false;
            body.x += 2.4;
            pose.x = body.x;
          }
          // FREE LOOK IN THE SEAT (item 5, ground-art-fix Nov 8 2026
          // — owner: "I should be able to still look from side to
          // side while I'm sitting in the buggy... and up and
          // down"): the look snaps to the machine's heading ONCE, on
          // the seating edge; from then on the player's yaw and
          // pitch are his own — the branches below no longer force
          // pose.yaw back to the heading every frame (that forcing
          // was the "limited front view": a look drag survived one
          // frame before the snap-back). Heading and look are
          // separate channels — stepBuggy/stepShip read the stick
          // and keys, never pose.yaw — so looking sideways cannot
          // swerve the machine. Pitch rides the same clampPitch the
          // boots use (±80°). No canopy is drawn over the seat in
          // this build (the cockpit plate is owed design), so
          // nothing clips the up/down look.
          const seatedNow = veh.mode !== "foot";
          if (seatedNow && !veh.wasSeated) {
            pose.yaw = veh.mode === "buggy"
              ? (veh.buggy?.heading ?? pose.yaw)
              : (veh.ship?.heading ?? pose.yaw);
          }
          veh.wasSeated = seatedNow;
          // THE ENGINEER'S BENDS (crew-lines Part A): read ONCE per
          // frame from the buggy's appointed driver — the one read
          // (mech-skills' engineerSeatBends) prices the burn, the
          // mount's dispersion, the repair trickle, and the speed
          // rung below. No appointed driver, no bends: plain hands,
          // the pre-ladder truth.
          const buggyDriverId = vp.fits ? (fitOf(vp.fits, "buggy") as { driverId?: string | null }).driverId : null;
          const buggyBends = buggyDriverId ? engineerSeatBends(vp.fits, buggyDriverId) : null;
          // THE COAST (Leg F — JUMP OUT): a buggy bailed out of at
          // speed rolls on with no driver, throttle zero, until the
          // judge's own pace law brings her to rest — from full pace
          // (16 m/s, accel lambda 2.0) that is ~8 m, the 20-30 ft
          // the owner named. Where she stops is where she parks;
          // the record follows (machineDue), so the distance read
          // and the board prompt meet her where she actually rests.
          if (veh.mode === "foot" && veh.buggy && veh.buggy.speed !== 0) {
            stepBuggy(veh.buggy, { throttle: 0, steer: 0 }, dt, scene.boxes, heightAtFn);
            veh.machineDue = true;
          }
          const steerKeys = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
          const steerIn = Math.max(-1, Math.min(1, strafe + steerKeys + dashSteerRef.current));
          // ---------- AUTOPILOT — she flies the route herself
          // (FREE-TRAVEL LAW phase 2, Nov 20 2026): while it stands,
          // the inputs the machine steps below consume come from
          // game/ground/autopilot.ts, aimed at the waypoint book's
          // active mark. ANY hand on the stick — drive stick,
          // throttle keys, climb holds — takes her back THIS frame
          // (the Click Law: the cancel answers instantly, in words
          // and in fact). The route is the book's own: the arrival
          // judge advances the seat as she reaches each mark; the
          // final arrival stops the buggy at the mark and lands the
          // ship on it, and the pilot stands down either way.
          let apSteer: number | null = null;
          let apShipPitch: number | null = null;
          let apShipRoll: number | null = null;
          const ap = apRef.current;
          if (ap.on) {
            if (veh.mode === "foot") {
              ap.on = false; setApOn(false); // he stepped out — the seat is empty
            } else if (
              Math.abs(fwd) > 0.15 || Math.abs(strafe) > 0.15 ||
              keys.has("KeyR") || keys.has("KeyF") || vehClimbRef.current !== 0
            ) {
              ap.on = false; setApOn(false);
              setVehNote(t("veh.apOff", "Autopilot off — she's yours."));
              sound.click();
            } else {
              const awNow = activeWaypoint(wpBookRef.current);
              // A SCAN FLIGHT (scan-flight, Nov 21 2026) holds its
              // own target — the contact she was sent to. A
              // standing waypoint must not hijack her mid-flight;
              // the book's arrival judge still reads the pose as
              // it always has, but her nose stays on the contact.
              if (awNow && !ap.scan) { ap.tx = awNow.x; ap.tz = awNow.z; ap.targetName = awNow.name; }
              const apTarget = { x: ap.tx, z: ap.tz };
              if (veh.mode === "buggy" && veh.buggy) {
                const b = veh.buggy;
                if (b.power && !machineCanMove(b.power)) {
                  ap.on = false; setApOn(false);
                  setVehNote(t("ground.power.dead", MACHINE_DEAD_LINE));
                } else {
                  const inp = buggyAutopilotDrive(b, apTarget);
                  if (inp.arrived && !awNow) {
                    ap.on = false; setApOn(false);
                    buggyThrottle = 0;
                    setVehNote(t("veh.apArrived", "⚑ {name} — she's here. Autopilot off.", { name: ap.targetName }));
                    sound.click();
                  } else {
                    buggyThrottle = inp.throttle;
                    apSteer = inp.steer;
                    // THE BLOCKED JUDGE: full intent and no pace for
                    // three seconds is a wall, not a road — she
                    // stops trying and hands herself back.
                    if (inp.throttle > 0.25 && Math.abs(b.speed) < 0.3) {
                      ap.blockedS += dt;
                      if (ap.blockedS > 3) {
                        ap.on = false; setApOn(false);
                        buggyThrottle = 0; apSteer = null;
                        setVehNote(t("veh.apBlocked", "Autopilot stopped — something's in her way. She's yours."));
                        sound.click();
                      }
                    } else ap.blockedS = 0;
                  }
                }
              } else if (veh.mode === "ship" && veh.ship) {
                const sh = veh.ship;
                if (ap.scan === "belt" && !veh.belt) {
                  // The belt vanished mid-flight (she left the
                  // field by the stand's Leave door) — the belt
                  // road is gone; hand her back in words.
                  ap.on = false; setApOn(false);
                  setVehNote(t("veh.apOff", "Autopilot off — she's yours."));
                  sound.click();
                } else if (sh.mode === "down") {
                  ap.on = false; setApOn(false);
                } else if (sh.mode === "flying" && sh.power && !machineCanMove(sh.power)) {
                  ap.on = false; setApOn(false);
                  setVehNote(t("ground.power.dead", MACHINE_DEAD_LINE));
                } else if (sh.mode === "parked") {
                  const r = takeOff(sh);
                  if (!r.ok) {
                    ap.on = false; setApOn(false);
                    setVehNote(r.error ?? "");
                  } else {
                    veh.machineDue = true;
                    setVehNote(t("veh.apTakeoff", "Autopilot — taking her up, making for {name}.", { name: ap.targetName }));
                  }
                } else if (sh.mode === "flying") {
                  if (ap.scan === "space") {
                    // THE SPACE APPROACH (space stitch, Nov 21
                    // 2026): FLY THERE on a belt heart or the
                    // wormhole's mouth — the orbit-band cruise to
                    // a point of the one space. Crossing a belt's
                    // rim mid-flight IS the arrival (the region
                    // judge stands the session up; its note is the
                    // arrival read), and the band point itself is
                    // the other arrival. No landing in space.
                    if (veh.belt && !isPocketBelt(veh.belt.belt)) {
                      ap.on = false; setApOn(false);
                      shipThrottleRef.current = 0;
                    } else {
                      const inp = spaceApproachDrive(sh, apTarget);
                      if (inp.arrived) {
                        ap.on = false; setApOn(false);
                        shipThrottleRef.current = 0;
                        setVehNote(t("veh.apArrived", "⚑ {name} — she's here. Autopilot off.", { name: ap.targetName }));
                        sound.click();
                      } else {
                        shipThrottleRef.current = inp.throttle;
                        apShipPitch = inp.pitch;
                        apShipRoll = inp.roll;
                      }
                    }
                  } else if (ap.scan === "belt" && veh.belt) {
                    // THE BELT APPROACH (scan-flight, Nov 21 2026):
                    // the belt frame's own judge flies her to the
                    // contact; arrival inside the band cuts her
                    // throttle and stands the flight down — there
                    // is no landing in a belt, she settles at the
                    // rock on the flight model's own drag.
                    const inp = beltApproachDrive({ x: veh.belt.x, z: veh.belt.z, heading: sh.heading }, apTarget);
                    if (inp.arrived) {
                      ap.on = false; setApOn(false);
                      shipThrottleRef.current = 0;
                      setVehNote(t("veh.apArrived", "⚑ {name} — she's here. Autopilot off.", { name: ap.targetName }));
                      sound.click();
                    } else {
                      shipThrottleRef.current = inp.throttle;
                      apShipRoll = inp.roll;
                      // Altitude hold at the engagement altitude
                      // (the ship judge's own gain): the belt
                      // position ignores altitude, but her sky
                      // should not wander while she crosses it.
                      const altErr = (ap.altM ?? sh.altitudeM) - sh.altitudeM;
                      apShipPitch = Math.max(-0.35, Math.min(0.85, altErr * 0.03));
                    }
                  } else {
                    const inp = shipAutopilotDrive(sh, apTarget);
                    if (inp.phase === "arrived") {
                      ap.on = false; setApOn(false);
                      shipThrottleRef.current = 0;
                      vehLandKeyRef.current(); // the standing landing verb, park honesty and all
                    } else {
                      shipThrottleRef.current = inp.throttle;
                      apShipPitch = inp.pitch;
                      apShipRoll = inp.roll;
                    }
                  }
                }
                // mode "landing": the descent is committed and the
                // stick is dead by the flight model's own law —
                // autopilot has nothing to feed her.
              }
            }
          }
          // THE COCKPIT'S WHEEL (cockpit build): publish the REAL
          // input — this exact value is what stepBuggy/stepShip
          // consume below, so the wheel in the dash turns on the
          // machine's truth, never on a parallel guess.
          cockpitFrameRef.current.steer = steerIn;
          // THE SKIN'S LEVERS + AIM (rooms 5+6): the throttle the
          // judges step on and the aim against her heading, on the
          // same record — the dash's cut-outs ride these.
          cockpitFrameRef.current.throttle =
            veh.mode === "ship" ? shipThrottleRef.current : veh.mode === "buggy" ? buggyThrottle : 0;
          {
            const headingNow2 =
              veh.mode === "buggy" ? veh.buggy?.heading : veh.mode === "ship" ? veh.ship?.heading : undefined;
            cockpitFrameRef.current.aimRelDeg =
              headingNow2 === undefined ? 0 : ((pose.yaw - headingNow2) * 180) / Math.PI;
          }
          if (veh.mode === "buggy" && veh.buggy) {
            // THE BURN (burn-cascade build): a dry machine's throttle
            // is not read — she coasts to her stop and the refusal
            // line stands (Button Law; it is raised at the death step
            // and again here whenever the seat asks for pace she
            // cannot give). Travel actually covered burns the active
            // source; the cascade answers inside the judge.
            const bp = veh.buggy.power;
            const bPrev = { x: veh.buggy.x, z: veh.buggy.z };
            const bDry = !!bp && !machineCanMove(bp);
            if (bDry && buggyThrottle !== 0) {
              setVehNote(t("ground.power.dead", MACHINE_DEAD_LINE));
            }
            // The speed rung rides the machine record's own seam —
            // written before the step that reads it, every frame,
            // so a driver change lands the moment it is recorded.
            // A fitted Overdrive Governor (modifiers.ts) multiplies
            // the same seam — bonuses stack on the law base speed.
            const modFxBuggy = hostEffectOfParts(modifierParts, { kind: "vehicle", ref: "buggy" });
            if (buggyBends || modFxBuggy.speedMult !== 1) {
              veh.buggy.seatSpeedMul = (buggyBends?.speedMul ?? 1) * modFxBuggy.speedMult;
            }
            stepBuggy(veh.buggy, { throttle: bDry ? 0 : buggyThrottle, steer: apSteer ?? steerIn }, dt, scene.boxes, heightAtFn);
            if (bp) {
              const dist = Math.hypot(veh.buggy.x - bPrev.x, veh.buggy.z - bPrev.z);
              if (dist > 0) {
                const ev = stepMachinePower(bp, dist, { burnFactor: (buggyBends?.burnFactor ?? 1) * modFxBuggy.burnMult });
                if (ev.switched) {
                  setVehNote(t(ev.switched.to === "fuel" ? "ground.power.switchedFuel" : "ground.power.switchedBattery", cascadeLine(ev.switched.from, ev.switched.to)));
                }
                if (ev.died) setVehNote(t("ground.power.dead", MACHINE_DEAD_LINE));
                veh.machineDue = true;
              }
            }
            // THE REPAIR TRICKLE (the L8 rung): while his engineer
            // rides, the hull mends — a wreck never does (the tow
            // is its only road home; the judge holds that line).
            // A fitted Knitter Rig (modifiers.ts) adds its own rate
            // on the same seam — she mends even with no engineer up.
            const buggyRegenRate = (buggyBends?.repairHullPerMin ?? 0) + modFxBuggy.regenPerMin;
            if (buggyRegenRate > 0) {
              if (stepBuggyRepairTrickle(veh.buggy, dt, buggyRegenRate) > 0) veh.machineDue = true;
            }
            body.x = veh.buggy.x;
            body.z = veh.buggy.z;
            body.vx = 0;
            body.vz = 0;
            pose.x = veh.buggy.x;
            pose.z = veh.buggy.z;
          } else if (veh.mode === "ship" && veh.ship) {
            const sh = veh.ship;
            // THE JET STICK (owner, Nov 10 2026): the stick flies
            // her — its Y is PITCH (pull = nose up; push = nose
            // down; the device record's invertY flips the pitch, as
            // it flips the look), its X is ROLL into a bank and the
            // heading follows the bank. THROTTLE is a setting, not
            // the stick: R runs it up, F runs it down (desktop);
            // on touch the SEAT lever owns it (the compact slider in
            // the seat stack, veh-throttle — the Machines window
            // carries its full twin). The old climb axis
            // is RETIRED as a flight control — R/F no longer touch
            // altitude directly, and the panel's Climb/Descend
            // buttons now hold PITCH (vehClimbRef: pull/push).
            if (keys.has("KeyR")) shipThrottleRef.current = Math.min(1, shipThrottleRef.current + dt * 1.4);
            if (keys.has("KeyF")) shipThrottleRef.current = Math.max(0, shipThrottleRef.current - dt * 1.4);
            const stickPitchRaw = fwd * (deviceSnapshot().invertY ? 1 : -1) + vehClimbRef.current;
            let shipPitchIn = Math.max(-1, Math.min(1, stickPitchRaw));
            let shipRollIn = steerIn;
            // AUTOPILOT: her nose and bank are the pilot's this
            // frame (the throttle setting was written above).
            if (apShipPitch !== null && apShipRoll !== null) {
              shipPitchIn = apShipPitch;
              shipRollIn = apShipRoll;
            }
            // SCENE JOINERY + ONE SEAT READ: when the fit seats a
            // pilot, HIS skills fly her AND shoot her guns — the one
            // helper (shipSeatMultipliers) is the only read, here
            // and in the fight block below, so the two can never
            // drift apart again; unseated, the helm escort's level
            // stands as the fallback, exactly as before.
            const seatedPilot = vp.fits ? (fitOf(vp.fits, "ship") as { pilotId?: string | null }).pilotId : null;
            const shipModeBefore = sh.mode;
            // THE BURN (burn-cascade build) + THE DRY SHIP (jet
            // model): a dry ship cannot hold the sky — the throttle
            // setting is not read, her power state goes to the judge
            // (powered: false) and she answers with the powerless
            // descent at the standing rate: no fans, fading nose
            // authority, no glide. Travel actually covered burns the
            // active source at the ship's deeper rate; the cascade
            // answers in the judge. THE DISTANCE IS 3D NOW (jet
            // model): a climbing ship covers real meters vertically
            // too, and the burn prices the whole path flown — the
            // vertical leg is priced, named here, because she
            // burned fuel covering it.
            const sp = sh.power;
            const sPrev = { x: sh.x, z: sh.z, alt: sh.altitudeM };
            const sDry = !!sp && !machineCanMove(sp) && (sh.mode === "flying" || sh.mode === "landing");
            // MODIFIER LINES (modifiers.ts): an Overdrive Governor on
            // the machine fit multiplies her pace at the pilot seam
            // (bonuses stack on the 300 mph law base); Fine Controls
            // on the hull fit keen her handling by the same road.
            const modFxShip = hostEffectOfParts(modifierParts, { kind: "vehicle", ref: "ship" });
            const modFxHull = hostEffectOfParts(modifierParts, { kind: "ship", ref: "command" });
            const seatMult = shipSeatMultipliers(vp.fits, vp.pilotLevel);
            seatMult.speed *= modFxShip.speedMult;
            seatMult.handling *= modFxHull.handlingMult;
            stepShip(sh, {
              throttle: sDry ? 0 : shipThrottleRef.current,
              pitch: shipPitchIn,
              roll: shipRollIn,
              powered: !sDry,
            }, dt, seatMult);
            cockpitFrameRef.current.pitch = sh.pitch ?? 0;
            cockpitFrameRef.current.bank = sh.bank ?? 0;
            if (sp && (shipModeBefore === "flying" || shipModeBefore === "landing")) {
              const dist = Math.hypot(sh.x - sPrev.x, sh.z - sPrev.z, sh.altitudeM - sPrev.alt);
              if (dist > 0) {
                const ev = stepMachinePower(sp, dist, { ship: true, burnFactor: modFxShip.burnMult });
                if (ev.switched) {
                  setVehNote(t(ev.switched.to === "fuel" ? "ground.power.switchedFuel" : "ground.power.switchedBattery", cascadeLine(ev.switched.from, ev.switched.to)));
                }
                if (ev.died) setVehNote(t("ground.power.dead", MACHINE_DEAD_LINE));
                veh.machineDue = true;
              }
            }
            if (sh.mode === "landing" && sh.altitudeM <= 0) veh.touchdownDue = true;
            // TOUCHDOWN IS DELIVERED HERE, in the machine's own
            // step — never routed through the fight. It used to be
            // judged in the fight block below, and a landing with
            // no live fight to run that block (none started, or a
            // saved one restored but not fighting) hung at 0 m in
            // "landing" forever: unparked, and the step-out verb
            // refuses a landing ship — the seat was bricked.
            // (Drive runs 12–14.) The crush lands on the fight's
            // members when one exists, with its own effects.
            if (veh.touchdownDue) {
              veh.touchdownDue = false;
              // PILOT XP: the telegraphed touchdown is a paid deed,
              // recorded at the transition itself — she is parked
              // now, so this block cannot fire twice for one landing
              // (exactly once). The gentle flown set-down inside
              // stepShip never raises touchdownDue and pays nothing:
              // no telegraph was given, no deed was flown.
              recordFlightDeed(veh.pilotLedger, seatedPilot, "touchdown");
              veh.machineDue = true; // she touched down — the park is new truth
              // PARK HONESTY: the commitment cleared her spot
              // (vehShipLand), but the descent holds a ground track
              // and drift can carry her back over a rect's edge —
              // the spot she actually settles on is cleared BEFORE
              // the crush verdict reads positions, so the verdict
              // and the park are the same ground. Normally a no-op.
              const clearT = clearShipSpot(sh.x, sh.z, scene.boxes);
              sh.x = clearT.x;
              sh.z = clearT.z;
              const fNow = fightRef.current;
              const figs: GroundFigure[] = fNow
                ? fNow.members.map((m) => ({ id: m.id, x: m.x, z: m.z, hp01: m.hp01, dead: m.state === "dead" }))
                : [];
              for (const ev of resolveTouchdown(sh, figs)) {
                const m = fNow?.members.find((mm) => mm.id === ev.id);
                if (m && m.state !== "dead") {
                  m.hp01 = 0;
                  m.state = "dead";
                  m.sinceDeath = 0;
                  bursts.push({ x: m.x, z: m.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
                  const e = groundEventXY(m.x, m.z);
                  battleSfx.explosion(e.x, e.y, m.kind === "thunder");
                  // DOWN ACCRUAL: the crush is the ship's kill — the
                  // seated pilot is the killer the judge names, the
                  // same man the touchdown deed above pays.
                  recordDownFact({ victimId: m.id, killerHeroId: seatedPilot, method: "ship", warmonger: false });
                }
              }
            }
            // PARK HONESTY — the gentle set-down: stepShip parked
            // her straight out of "flying" (a flown descent, no
            // telegraph, no crush — the touchdown block above never
            // runs). The park still owes honest ground: a set-down
            // aimed into a rect settles at the nearest clear spot,
            // the buggy-park pattern exactly.
            if (shipModeBefore === "flying" && sh.mode === "parked") {
              const clearG = clearShipSpot(sh.x, sh.z, scene.boxes);
              if (clearG.x !== sh.x || clearG.z !== sh.z) {
                sh.x = clearG.x;
                sh.z = clearG.z;
                veh.machineDue = true; // the park moved — new truth syncs home
              }
            }
            // THE BELT WORK (space chapter Phase 3): while she holds
            // station at a workable rock with the cutter running,
            // the judge cuts — hold fills in the rock's kind, the
            // rock wears, the read below mirrors it.
            //
            // THE STITCH (Nov 21 2026): a belt is a REGION of the
            // planet frame, not a destination. Her belt session
            // stands exactly while her planet position stands in a
            // belt's disc in the orbit band — judged here, every
            // frame, off the flight judge's own numbers. Crossing
            // the rim in stands the session at the translated
            // local position; crossing out (or dropping below the
            // band) dissolves it: the lives ride home, the hold
            // rides with the hull. No verb, no timer, no swap.
            // THE POCKET is exempt — another space, entered by her
            // ENTER alone; her session integrates locally, as she
            // always has.
            if (veh.belt && isPocketBelt(veh.belt.belt)) {
              const b = veh.belt;
              const bf = forwardVec(sh.heading);
              b.x += bf.x * sh.speed * dt;
              b.z += bf.z * sh.speed * dt;
            } else {
              const region = beltAtPoint(WORLD_CONFIG_PUBLIC.worldId, sh.x, sh.z, sh.altitudeM);
              if (region && (!veh.belt || veh.belt.belt.id !== region.belt.id)) {
                if (veh.belt) syncBeltLivesHome(veh.belt);
                veh.belt = { belt: region.belt, x: region.local.x, z: region.local.z, hold: veh.aboardHold, lives: { ...(beltLedgerRef.current?.rockLives ?? {}) }, cutting: false, lastCut: 0 };
                setVehNote(t("belt.arrived", "You've arrived — {belt}. The field is yours to work.", { belt: region.belt.name }));
                // THE SCAN STANDS ON ARRIVAL (Nov 21 2026): the
                // sector she just entered is the first thing a
                // pilot reads.
                openWindow("sector-scan");
              } else if (!region && veh.belt) {
                const leftName = veh.belt.belt.name;
                syncBeltLivesHome(veh.belt);
                veh.belt = null;
                setBeltHud(null);
                setVehNote(t("stitch.leftBelt", "Out of {belt} — open sky. The hold rides with her; unload it where she parks.", { belt: leftName }));
              }
              if (veh.belt && region) {
                veh.belt.x = region.local.x;
                veh.belt.z = region.local.z;
              }
            }
            if (veh.belt) {
              const b = veh.belt;
              if (b.cutting) {
                // THE MINING MODULE'S GATE (wave 3, spec §4): cutting
                // is the fitted mining module's work. The seat stands
                // empty (or carries the salvage module) → the cutter
                // stops and the helm speaks the gate once.
                if ((vp.fits ? shipToolOf(vp.fits) : null) !== "mining") {
                  b.cutting = false;
                  setVehNote(t("belt.noMiningModule", "She can't cut without a mining module fitted — the tool seat is empty, or the salvage head is seated."));
                }
                const rock = workableRock(b.belt, b.x, b.z, b.lives);
                if (rock && b.cutting) {
                  const life = (b.lives[rock.id] ??= { workedUnits: 0 });
                  const st = stepMining(b.belt, rock, life, b.hold, shipClass ?? "scout", b.x, b.z, dt, Date.now(), orbitalLvl ?? 0);
                  b.lastCut = st.cut;
                  if (st.reason === "hold-full") {
                    b.cutting = false;
                    setVehNote(t("belt.holdFull", "The hold is full — {cap} units. Fly her home and unload.", { cap: holdCapacity(shipClass ?? "scout", orbitalLvl ?? 0) }));
                  }
                }
              }
            }
            // PILOT XP: settle the minute accumulator under the
            // seat that held the stick for them (the ledger pays
            // the crossing to the seat at the crossing; seatless
            // minutes settle silently — the escort never earns).
            observeFlightMinutes(veh.pilotLedger, seatedPilot, sh.airMinutes);
            // INTERNAL REPAIRS (crew-lines Part B): while her
            // engineer rides with the standing, the ship mends —
            // the rate is loadouts' one read (his standing priced,
            // his aptitude riding it); a down ship never mends.
            {
              const repairRate = (vp.fits ? shipEngineerRepairRate(vp.fits) : 0) + modFxShip.regenPerMin;
              if (repairRate > 0 && stepShipInternalRepairs(sh, dt, repairRate) > 0) veh.machineDue = true;
            }
            body.x = sh.x;
            body.z = sh.z;
            body.vx = 0;
            body.vz = 0;
            pose.x = sh.x;
            pose.z = sh.z;
          }
          // THE ENGINE VOICE (two-state law — owner, Nov 9 2026:
          // one loop at idle, one at full bore, no up and down): the
          // seated machine speaks with the pair of the source she is
          // burning RIGHT NOW (vehicle-power's `active` is the one
          // truth); the burn cascade's flip swaps the pair. She is
          // FULL while she moves — drive input touched or rolling
          // true speed — and IDLE the moment she stops; a dry machine
          // is dead and silent. Right after a bail-out she coasts
          // driverless: full while she rolls, back to idle as she
          // rests, fading with distance. The cockpit is this same
          // seat (the dash reads this truth); the voice rides it,
          // no second wiring.
          {
            let evRunning = false;
            let evSource: "battery" | "fuel" = "fuel";
            let evMoving = false;
            let evEar = 1;
            if (veh.mode === "buggy" && veh.buggy?.power) {
              const p = veh.buggy.power;
              evRunning = machineCanMove(p);
              evSource = p.active;
              evMoving = engineMoving(Math.abs(buggyThrottle), veh.buggy.speed);
            } else if (veh.mode === "ship" && veh.ship?.power) {
              const p = veh.ship.power;
              evRunning = machineCanMove(p) && veh.ship.mode !== "parked";
              evSource = p.active;
              evMoving = engineMoving(shipThrottleRef.current, veh.ship.speed);
            } else if (veh.mode === "foot" && veh.buggy?.power && veh.buggy.speed !== 0) {
              const p = veh.buggy.power;
              evRunning = machineCanMove(p);
              evSource = p.active;
              evMoving = engineMoving(0, veh.buggy.speed);
              const dEv = Math.hypot(veh.buggy.x - pose.x, veh.buggy.z - pose.z);
              evEar = Math.max(0, Math.min(1, 1 - dEv / 45));
            }
            engineVoice.update({
              running: evRunning,
              race: vp.machineRace,
              source: evSource,
              moving: evMoving,
              earshot01: evEar,
              // HER OWN SOUND (Nov 10 2026): the seat's kind picks
              // the pair family — a ship never speaks with a buggy's
              // files, on either source.
              machine: veh.mode === "ship" ? "ship" : "buggy",
            });
          }
          // PERSISTENCE: the machines' shadow record ages with the
          // scene; the flush sends it home when it changed — at
          // once on a transition's due flag, else every few seconds
          // of movement (flushMachines reads the live judges).
          veh.machineSyncS += dt;
          // The panel's slow readouts, ~4 Hz.
          veh.sync += dt;
          if (veh.sync > 0.25) {
            const beatS = veh.sync;
            veh.sync = 0;
            flushMachines();
            flushPilotXp();
            // THE BUGGY SEAT'S MINUTES (crew-lines Part A): driven
            // seconds gather while she rolls under her driver;
            // whole minutes ride home on this same beat — the
            // server judge (applyMechSeatAwards) pays only the
            // buggy's recorded driver, so naming him here is a
            // claim, never the verdict.
            if (veh.mode === "buggy" && Math.abs(veh.buggy?.speed ?? 0) > 0.5) {
              buggySeatSRef.current += beatS;
              const minutes = Math.floor(buggySeatSRef.current / 60);
              if (minutes >= 1) {
                buggySeatSRef.current -= minutes * 60;
                const driverId = vp.fits ? (fitOf(vp.fits, "buggy") as { driverId?: string | null }).driverId : null;
                if (driverId && vp.beltToken) {
                  void awardMechSeatXpFn({ data: { token: vp.beltToken, heroId: driverId, minutes } });
                }
              }
            }
            flushPresence();
            setVehHud({
              speed: veh.mode === "buggy" ? Math.abs(veh.buggy?.speed ?? 0) : Math.abs(veh.ship?.speed ?? 0),
              altitude: veh.ship?.altitudeM ?? 0,
              carried: veh.buggy?.carriedKind ?? null,
              landingT: veh.ship?.landingT ?? 0,
              shipMode: veh.ship?.mode ?? "parked",
              dist: veh.buggy ? Math.hypot(veh.buggy.x - body.x, veh.buggy.z - body.z) : 0,
              shipDist: veh.ship ? Math.hypot(veh.ship.x - body.x, veh.ship.z - body.z) : 0,
              latched: veh.throttleLatch,
              throttlePct: shipThrottleRef.current,
            });
            // THE COCKPIT'S INSTRUMENTS (cockpit build): the same
            // 4 Hz seat heartbeat feeds the dash's record — speed,
            // altitude, mode, and the seated machine's LIVE power
            // block (the burn mutates it in place; the dash reads).
            {
              const cf = cockpitFrameRef.current;
              cf.speedMps = veh.mode === "buggy" ? Math.abs(veh.buggy?.speed ?? 0) : Math.abs(veh.ship?.speed ?? 0);
              cf.altitudeM = veh.ship?.altitudeM ?? 0;
              cf.shipMode = veh.mode === "ship" ? (veh.ship?.mode ?? "parked") : "";
              cf.latched = veh.throttleLatch;
              const seatedMachine = veh.mode === "buggy" ? veh.buggy : veh.mode === "ship" ? veh.ship : null;
              cf.power = seatedMachine?.power ?? null;
              cf.tank = veh.mode === "ship" ? SHIP_TANK : BUGGY_TANK;
              // VEHICLE HIT POINTS (Nov 12 2026): the hull instrument
              // reads the same live machines, in the player's points.
              cf.hull =
                veh.mode === "buggy" && veh.buggy
                  ? { points: buggyHullPoints(veh.buggy), maxPoints: BUGGY_HP_MAX }
                  : veh.mode === "ship" && veh.ship
                    ? { points: shipHullPoints(veh.ship), maxPoints: shipHullMaxPoints(veh.ship) }
                    : null;
            }
            // THE BELT MIRROR (Phases 2–3): same 4 Hz heartbeat.
            if (veh.belt) {
              const b = veh.belt;
              const rock = workableRock(b.belt, b.x, b.z, b.lives);
              const victor = landableRock(b.belt, b.x, b.z);
              const victorClaimRec = victor
                ? beltLedgerRef.current?.claims.find((c) => c.rockId === victor.id)
                : undefined;
              setBeltHud({
                beltName: b.belt.name,
                rockName: rock?.name ?? null,
                rockLeft: rock ? Math.floor(rockRemaining(rock, b.lives[rock.id])) : 0,
                holdUnits: Math.floor(b.hold.units),
                holdCap: holdCapacity(shipClass ?? "scout", orbitalLvl ?? 0),
                embers: Math.floor(b.hold.embers),
                alloys: Math.floor(b.hold.alloys),
                plasma: Math.floor(b.hold.plasma ?? 0),
                miningTool: vp.fits ? shipToolOf(vp.fits) === "mining" : false,
                cutting: b.cutting,
                victorName: victor ? victor.id : null,
                victorClaim: victor
                  ? victorClaimRec?.holderId
                    ? victorClaimRec.yours
                      ? "yours"
                      : "other"
                    : "open"
                  : null,
                inPocket: isPocketBelt(b.belt),
              });
            } else if (beltHud) setBeltHud(null);
            // THE SECTOR SCAN MIRROR (Nov 21 2026): the same 4 Hz
            // heartbeat — the scan reads the frame the ship stands
            // in. In a belt: the field around her live belt position.
            // In transit: the destination field, read from its heart
            // (she is on approach — the read says so). Otherwise,
            // airborne in the planet frame: the sector read — the
            // berth book's hulls at the home stand. On foot there is
            // no scan (the window is swept shut with the seat).
            {
              let next: typeof scanHud = null;
              // THE GRAVIMETRIC GATE (owner, Nov 21 2026): the scan
              // is a trained instrument. Below Gravimetrics 1 there
              // is NO scan (the window shows the gate face — the
              // door rule). The level sets the reach off
              // sector-scan's one table. A wormhole joins the read
              // only when BOTH legs stand — Gravimetrics 3 and a
              // level 3 engineer riding — and only in the frame her
              // mouth stands in; below either leg she never
              // appears, no matter how close. She is never on
              // radar and never on the star map: this mirror is
              // the only place she exists.
              const gravLvl = vehPropsRef.current.gravLvl;
              const wRead = wormholeRef.current;
              const wCls = gravLvl >= 3 && vehPropsRef.current.engLvl >= 3 && wRead?.open ? wRead.cls : null;
              const wOut = wCls ? (wRead?.outside ?? null) : null;
              const wIn = wCls ? (wRead?.inside ?? null) : null;
              if (gravLvl >= 1 && veh.belt) {
                const b = veh.belt;
                const contacts = beltScanContacts(b.belt, b.lives, beltLedgerRef.current?.claims);
                // FOREIGN HULLS (scan intel law): presence-grade
                // contacts read in this same frame ride along.
                {
                  const fKey = isPocketBelt(b.belt) ? "pocket" : `belt:${b.belt.index}`;
                  if (foreignRef.current.key === fKey) contacts.push(...foreignRef.current.contacts);
                }
                // WRECKS (salvage build): named wreck contacts —
                // world objects, read in the open (the scan intel
                // law governs ships only).
                contacts.push(
                  ...wreckScanContacts(
                    salvageRef.current?.wrecks ?? [],
                    isPocketBelt(b.belt) ? "pocket" : "belt",
                    b.belt.index,
                  ),
                );
                // THE POCKET'S GUARD (ships-program wave 1): in the
                // pocket frame the Chorus defense stands as named
                // bodies on the same read — Verse / Chant / Requiem /
                // the Cantor (chorus-ships.ts). World objects, read
                // in the open; the warning is the point.
                if (isPocketBelt(b.belt)) {
                  contacts.push(...chorusScanContacts(WORLD_CONFIG_PUBLIC.worldId));
                }
                if (wCls && isPocketBelt(b.belt)) {
                  if (wIn) contacts.push(wormholeContact(wCls, wIn.x, wIn.z));
                } else if (wCls && wOut?.frame === "belt" && wOut.beltIndex === b.belt.index) {
                  contacts.push(wormholeContact(wCls, wOut.x, wOut.z));
                }
                next = {
                  frame: "belt",
                  approach: false,
                  beltName: b.belt.name,
                  sector: null,
                  cx: b.x,
                  cz: b.z,
                  rangeM: scanRangeFor("belt", gravLvl),
                  contacts,
                };
              } else if (gravLvl >= 1 && veh.mode === "ship" && veh.ship) {
                const anchor = stitchPropsRef.current?.anchorSection ?? null;
                const sec = anchor ? sectionAtPoint(anchor, pose.x, pose.z) : null;
                const contacts = berthedShipContacts(beltLedgerRef.current?.visiting);
                // FOREIGN HULLS (scan intel law): presence-grade
                // contacts read in the planet frame ride along.
                if (foreignRef.current.key === "planet") contacts.push(...foreignRef.current.contacts);
                // WRECKS (salvage build): planet-frame wrecks stand
                // as named contacts, same law as the belt read.
                contacts.push(...wreckScanContacts(salvageRef.current?.wrecks ?? [], "planet"));
                if (wCls && wOut?.frame === "planet") {
                  contacts.push(wormholeContact(wCls, wOut.x, wOut.z));
                }
                // THE STITCH (Nov 21 2026): her mouth in a belt is
                // a point of the ONE space — from orbit in the
                // planet frame the scan reads her where she stands
                // (heart + her belt-local spot), so a pilot can
                // find her and fly to her without first entering
                // the field. In the belt the belt read above is
                // her face, as ever; the pass judges there.
                if (wCls && wOut?.frame === "belt" && shipInOrbit(veh.ship)) {
                  const hp = toPlanetPoint(beltHeart(wOut.beltIndex), wOut.x, wOut.z);
                  contacts.push({ ...wormholeContact(wCls, hp.x, hp.z), space: true });
                }
                next = {
                  frame: "planet",
                  approach: false,
                  beltName: null,
                  sector: sec ? { col: sec.col, row: sec.row } : null,
                  cx: pose.x,
                  cz: pose.z,
                  rangeM: scanRangeFor("planet", gravLvl),
                  contacts: [
                    ...contacts,
                    // THE ORBIT READ'S BELT FIELDS (scan-flight,
                    // Nov 21 2026): in orbit the world's belts
                    // stand in the scan as rim mass contacts —
                    // the scan is the travel surface now, and
                    // their FLY THERE runs the belt jump. Below
                    // orbit they do not stand: the road up is
                    // the climb, not a contact. (Merge note,
                    // Nov 21: `contacts` above already carries the
                    // berthed hulls + the wormhole mouth when she
                    // stands in this frame; the rim scales off the
                    // TRAINED range — at Gravimetrics V that is
                    // the reach the scan shipped with, so mastery
                    // loses nothing.)
                    ...(shipInOrbit(veh.ship)
                      ? orbitBeltContacts(beltsOfWorld(WORLD_CONFIG_PUBLIC.worldId), pose.x, pose.z, scanRangeFor("planet", gravLvl))
                      : []),
                  ],
                };
              }
              scanRef.current = next;
              setScanHud(next);
            }
            // THE ABOARD HOLD'S MIRROR (space stitch): the belt
            // stand's home face reads the hold off this, same beat.
            setAboardHud({
              units: Math.floor(veh.aboardHold.units),
              embers: Math.floor(veh.aboardHold.embers),
              alloys: Math.floor(veh.aboardHold.alloys),
              plasma: Math.floor(veh.aboardHold.plasma ?? 0),
            });
            // THE JUMP DRIVE (space stitch, Nov 21 2026): stepped
            // on this beat against the sky she stands in — the
            // drive dies near anything real and charges whole when
            // she clears (game/jump-drive.ts judges; the helm
            // speaks a live drive's death, once, with its reason).
            {
              const jShip = veh.mode === "ship" ? veh.ship : null;
              const jWorm = wormholeRef.current;
              let mouthDist: number | null = null;
              if (jShip && jWorm?.open && jWorm.outside) {
                const out = jWorm.outside;
                const mp = out.frame === "planet"
                  ? { x: out.x, z: out.z }
                  : toPlanetPoint(beltHeart(out.beltIndex), out.x, out.z);
                mouthDist = Math.hypot(mp.x - jShip.x, mp.z - jShip.z);
              }
              const before = jumpDriveRef.current;
              const stepped = stepJumpDrive(
                before,
                {
                  flying: !!jShip && jShip.mode === "flying",
                  altitudeM: jShip?.altitudeM ?? 0,
                  inBelt: !!veh.belt && !isPocketBelt(veh.belt.belt),
                  inPocket: !!veh.belt && isPocketBelt(veh.belt.belt),
                  nearestBeltRimM: jShip ? nearestBeltRimM(jShip.x, jShip.z) : Infinity,
                  mouthDistM: mouthDist,
                },
                shipClass,
                Date.now(),
              );
              jumpDriveRef.current = stepped.state;
              if (stepped.event === "disabled" && before.phase === "ready" && stepped.state.reason) {
                const line = JUMP_REASON_LINES[stepped.state.reason];
                if (line) setVehNote(t(line.key, line.en));
              }
              setJumpHud({
                phase: stepped.state.phase,
                reason: stepped.state.reason,
                leftS: Math.ceil(jumpChargeLeftS(stepped.state, Date.now())),
              });
            }
            // THE SHIP-POSITION HEARTBEATS (space stitch, Phase
            // 4): her own stand goes home while she flies (the
            // record every other pilot's scan grades), and the
            // foreign read refreshes on the same slow cadence —
            // both fire-and-forget on the colony token, both
            // silent on failure (a dark wire reads as no
            // contacts, never as a stuck surface).
            {
              const token = vehPropsRef.current.beltToken;
              const nowMs = Date.now();
              if (token && veh.mode === "ship" && veh.ship) {
                const flying = veh.ship.mode === "flying";
                const post = shipPostRef.current;
                if (flying && nowMs - post.at >= 4000) {
                  post.at = nowMs;
                  post.posted = true;
                  const b = veh.belt;
                  void shipPositionPostFn({
                    data: {
                      token,
                      position: b
                        ? { frame: isPocketBelt(b.belt) ? "pocket" as const : "belt" as const, beltIndex: isPocketBelt(b.belt) ? null : b.belt.index, x: b.x, z: b.z, altitudeM: veh.ship.altitudeM }
                        : { frame: "planet" as const, beltIndex: null, x: veh.ship.x, z: veh.ship.z, altitudeM: veh.ship.altitudeM },
                    },
                  }).catch(() => {});
                } else if (!flying && post.posted) {
                  post.posted = false;
                  post.at = nowMs;
                  void shipPositionPostFn({ data: { token, position: null } }).catch(() => {});
                }
                const grav = vehPropsRef.current.gravLvl;
                if (grav >= 1 && flying && nowMs - foreignRef.current.at >= 5000) {
                  foreignRef.current.at = nowMs;
                  const b = veh.belt;
                  const frame = b ? (isPocketBelt(b.belt) ? "pocket" as const : "belt" as const) : "planet" as const;
                  const beltIndex = b && !isPocketBelt(b.belt) ? b.belt.index : null;
                  const fx = b ? b.x : veh.ship.x;
                  const fz = b ? b.z : veh.ship.z;
                  const rangeM = scanRangeFor(frame === "planet" ? "planet" : "belt", grav);
                  const key = frame === "belt" ? `belt:${beltIndex}` : frame;
                  void shipScanFn({ data: { token, frame, beltIndex, x: fx, z: fz, rangeM } })
                    .then((res) => {
                      const r = res as { ok?: boolean; value?: { contacts?: { bearingIdx: number; bearingPoint: string; band: "close" | "near" | "far" }[] } };
                      if (!r.ok || !r.value?.contacts) return;
                      const hudNow = scanRef.current;
                      foreignRef.current = {
                        key,
                        at: foreignRef.current.at,
                        contacts: foreignShipContacts(r.value.contacts, hudNow?.cx ?? fx, hudNow?.cz ?? fz, rangeM),
                      };
                    })
                    .catch(() => {});
                }
              }
            }
          }
        }
      }
      if (body.stamina !== undefined && Math.abs(body.stamina - stamMirror.v) > 0.01) {
        stamMirror.v = body.stamina;
        setStam(body.stamina);
      }
      const speed = Math.hypot(body.vx, body.vz);
      // BOOTS — THE GAIT LAW (owner, Nov 9 2026): the hero's own feet
      // are judged from his REAL speed — single steps cut from his
      // pick (boots-c) landing at his actual cadence: a normal
      // walking gait at walk pace, faster in burst, silent standing
      // still. The Phase-2 boots LOOP still marches the battle
      // scene's troops (a crowd at one pace); the hero's feet on
      // the ground are his own (game/audio/step-voice.ts).
      stepVoice.update({ onFoot: vehRef.current.mode === "foot", speedMS: speed, dt });
      // THE FIELDS' VOICES (Phase 2, Truth Law): a standing EMP /
      // Graviton on this ground sounds its continuous voice exactly
      // while a fight is live — the same moments its field works the
      // fight (ground-fight reads these same boxes for the effect).
      // The fight's end stops voice and field together.
      {
        const live = fightRef.current?.phase === "fighting";
        let empB: GroundBox | undefined;
        let gravB: GroundBox | undefined;
        if (live) {
          for (const b of scene.boxes) {
            if (b.kind !== "turret") continue;
            if (b.buildProgress !== undefined && b.buildProgress < 1) continue;
            if (b.kitKind === "emp-turret" && !empB) empB = b;
            if (b.kitKind === "graviton-turret" && !gravB) gravB = b;
          }
        }
        const ep = empB ? groundEventXY(empB.cx, empB.cz) : { x: 0.5, y: 0.5 };
        battleSfx.setEmitter("emp", !!empB, ep.x, ep.y);
        const gp = gravB ? groundEventXY(gravB.cx, gravB.cz) : { x: 0.5, y: 0.5 };
        battleSfx.setEmitter("gravitron", !!gravB, gp.x, gp.y);
      }
      bobAmp += ((speed > 0.4 ? 1 : 0) - bobAmp) * Math.min(1, dt * 6);
      bobPhase += dt * (2.1 + speed * 1.15);
      if (!hintFaded && Math.hypot(pose.x - scene.spawn.x, pose.z - scene.spawn.z) > 2.5) {
        hintFaded = true;
        if (hintRef.current) hintRef.current.style.opacity = "0";
      }

      // THE LOOK LANDS (Slices 4+5): drain the pushed deltas through
      // the spring into the pose, priced by aim friction — last
      // frame's aim read, and only while a fight is actually live
      // (out of a fight the rate is the player's, unbraked). The
      // yaw rate is the proven base; pitch clamps at ±80°.
      {
        const fNow = fightRef.current;
        if (!fNow || fNow.phase !== "fighting") aimFrictionFactor = 1;
        const d = stepLook(look, dt * 1000);
        if (d.dx !== 0 || d.dy !== 0) {
          const fr = deviceSnapshot().aimFriction ? aimFrictionFactor : 1;
          pose.yaw += d.dx * fr * LOOK_YAW_RATE;
          pose.pitch = clampPitch(pose.pitch - d.dy * fr * LOOK_PITCH_RATE);
        }
      }

      // THE CAMERA FOLLOW (camera-follow build — owner, Nov 21
      // 2026, "this is a serious one": when you turn, the camera
      // turns with you — a smooth, eased, continuous chase, like a
      // jet in a fight; no snapping, no stepped angles). The
      // heading's own motion, banked by the vehicle step above and
      // the look drain just landed, is delivered into pose.yaw
      // here — eased by game/ground/camera-follow.ts (τ 100 ms,
      // integral-preserving: the camera ends exactly on heading +
      // the player's look offset, the turn's corners smoothed).
      // Seated driving ONLY, the snapback's own gate; on foot the
      // machine stands down (the avatar's facing IS the pose — his
      // turn already rides the look's eased spring). It lands
      // BEFORE the snapback so the offset that machine judges is
      // purely the player's, never a turn's leavings — before
      // today, a sustained turn manufactured a staircase: the
      // snapback sat a second, rode 200 ms, sat again, while the
      // machine turned out from under the camera and drew itself
      // sideways. The hand's channels are untouched: the drain
      // above still owns the offset, the dials still price the
      // hand, and looking sideways still cannot swerve the machine.
      {
        const vehF = vehRef.current;
        const headingF =
          vehF.mode === "buggy" ? vehF.buggy?.heading : vehF.mode === "ship" ? vehF.ship?.heading : undefined;
        const dYaw = stepCameraFollow(camFollow, {
          seated: (vehF.mode === "buggy" || vehF.mode === "ship") && headingF !== undefined,
          heading: headingF ?? 0,
          dtMs: dt * 1000,
        });
        if (dYaw !== 0) pose.yaw += dYaw;
      }

      // THE SNAPBACK (camera build — owner, Nov 9 2026: "I want a
      // snapback on the camera, back to center when driving the
      // buggy or the command ship... when I let go, after a second,
      // it snaps back to center — driving forward"). Seated driving
      // ONLY: the step is gated to the seats here, and the machine
      // (camera-boom.ts) stands down anywhere else — on foot the
      // look is exactly as it always was. "The hand is speaking" =
      // a look drag or the fire-steer is claimed, a pinch stands,
      // or the look spring still carries undrained motion (a
      // flick's tail is held speech; under pointer lock, motion is
      // the only voice a mouse has, so the spring's tail is its
      // held term too). Steering the MACHINE never counts — he
      // looks while driving, and the return's center is her CURRENT
      // heading, so it tracks her turns. The write lands after the
      // drain and before the camera reads the pose, so render and
      // picking see the returned look the same frame it moves.
      {
        const vehS = vehRef.current;
        const seatedDrive = vehS.mode === "buggy" || vehS.mode === "ship";
        const headingNow =
          vehS.mode === "buggy" ? vehS.buggy?.heading : vehS.mode === "ship" ? vehS.ship?.heading : undefined;
        const lookingNow =
          lookPtr.id !== -1 || steerRef.current.id !== -1 || pinch.aId !== -1 || look.rx !== 0 || look.ry !== 0;
        const ret = stepSnapback(snapback, {
          // THE SNAPBACK SWITCH (ship cockpit, Nov 23 2026): the
          // device record's stickSnapback — OFF stands the machine
          // down entirely (seated:false clears its state) and the
          // look holds its course where the hand left it.
          seated: seatedDrive && headingNow !== undefined && deviceSnapshot().stickSnapback,
          heading: headingNow ?? pose.yaw,
          yaw: pose.yaw,
          pitch: pose.pitch,
          looking: lookingNow,
          dtMs: dt * 1000,
        });
        pose.yaw = ret.yaw;
        pose.pitch = ret.pitch;
      }

      // camera
      const bobY = Math.sin(bobPhase * 2) * 0.042 * bobAmp;
      // THE ORBIT PULL-BACK (SEE THE SHIP, Nov 8 2026): the
      // third-person boom is sized for a man on foot (6.5 m); a 7 m
      // hull at that boom fills the frame as a wall of panels, not a
      // ship. Seated in the ship, the boom lengthens by the same
      // altitude blend the sky thins by — 1× on the ground to ~3.2×
      // (about 21 m) in orbit — so the climb itself pulls the camera
      // back until the whole hull stands against the planet and the
      // stars. On foot and in the buggy the boom is untouched.
      const shipBoom = vehRef.current.mode === "ship" && vehRef.current.ship
        ? 1 + 2.2 * orbitSkyBlend(vehRef.current.ship.altitudeM)
        : 1;
      // THE PLAYER'S ZOOM rides the boom (camera build): the device
      // zoom, priced through the ship's orbit multiplier so the
      // pull-back keeps its proportion of the player's own stand —
      // at the default 6.5 m and shipBoom 1 this is the shipped
      // framing exactly.
      const cam =
        camModeRef.current === "first"
          ? firstPersonCamera(pose, bobY)
          : camModeRef.current === "overland"
            ? overlandCamera(pose)
            : thirdPersonCamera(pose, scene.boxes, shipBoom, boomZoomRef.current * shipBoom);
      // The posture's eye: prone sees the field from 0.42 m, kneel
      // from 0.95 — the camera sits where the stance puts the head,
      // lifted by whatever the feet stand on (or the jump's arc) —
      // and the feet stand on the LAND: cam.height is ABSOLUTE from
      // here on (terrain + local), the same datum projectPt reads.
      if (camModeRef.current === "first") {
        cam.height = terrain.at(pose.x, pose.z) + profile.eyeHeightM + posture.feetY + bobY
          + (vehRef.current.mode === "ship" ? (vehRef.current.ship?.altitudeM ?? 0) : 0);
      } else {
        // The third-person rig is anchored to the hero — its height
        // comes back hero-relative, so it stands on the hero's ground.
        // SEATED IN THE SHIP, the rig rides her altitude too (Phase 1
        // fix, drive-proven): without this, a third-person pilot
        // climbed with a ground-locked camera — spaceMix read off
        // terrain height alone (~0), the sky never thinned, and the
        // terrain silhouette marched at eye level to the horizon,
        // painting altitude as vertical noise columns over the whole
        // frame. First person already carried the altitude term.
        cam.height += terrain.at(pose.x, pose.z)
          + (vehRef.current.mode === "ship" ? (vehRef.current.ship?.altitudeM ?? 0) : 0);
      }
      const proj = W / 2 / Math.tan(FOV / 2);
      const cxB = W / 2;
      const hy = H / 2 + cam.pitch * proj;
      // THE ORBIT READ (space chapter Phase 1): how far the sky has
      // thinned into space at the camera's absolute height — the
      // column fill cross-fades the dusk band to the space band by
      // this, and the floor's air fades by it. One number per frame,
      // read off altitude alone; on the ground it is exactly 0 and
      // every blend below is the identity.
      // A Victor rock's ground stands IN the space band (follow-ons):
      // the parent world hangs in the sky over the rock — the mix is
      // full from the first frame, not earned by altitude.
      const spaceMix = isVictorRockGroundId(beachhead.id)
        ? 1
        : orbitSkyBlend(Math.max(0, cam.height - terrain.at(pose.x, pose.z)));
      // The optics' memory of this frame's camera (a designation
      // click between frames still lands where the eye last looked).
      lastCamPick = { x: cam.x, z: cam.z, yaw: cam.yaw, proj, cxB };
      const sinY = Math.sin(cam.yaw);
      const cosY = Math.cos(cam.yaw);

      // ---------- THE FIRST FIGHT: step the judge, loose the rounds --
      const fight = fightRef.current;
      // The frame's nameplate candidates (owner, Nov 2 2026) — the
      // figure passes below collect them; one paint pass just before
      // the blit draws them (ground-nameplates carries the doctrine).
      const plateSpots: Array<{ cand: PlateCandidate; cx: number; topY: number; lift: number }> = [];
      // The frame's SQUAD MARKER candidates (Spoke Law, Nov 8 2026):
      // collected at the same depth-tested spot the squad's plate
      // used to ride, converted by the plate pass into the DOM marker
      // layer's spots — the marker (symbol + name + health strip, and
      // the tap target for the squad's wheel) replaces the plate for
      // his own squads. Enemy and hero plates are untouched.
      const markerCands: Array<{ cand: PlateCandidate; cx: number; topY: number; lift: number }> = [];
      // Project a world point (meters, height above ground) into the
      // buffer — shared by aim, figures, tracers and flashes.
      const projectPt = (wx: number, wz: number, h: number) => {
        const relX = wx - cam.x;
        const relZ = wz - cam.z;
        const dp = relX * sinY + relZ * cosY;
        if (dp <= 0.3) return null;
        const lat = relX * cosY - relZ * sinY;
        // h is LOCAL (above the ground at that point); the land under
        // the point makes it absolute — every figure, turret, door and
        // marker stands ON the terrain by this one addition.
        const hAbs = h + terrain.at(wx, wz);
        return { x: cxB + (lat * proj) / dp, y: hy - ((hAbs - cam.height) * proj) / dp, dp };
      };
      // The party lives on this ground every frame (orders, patrols,
      // bunker occupation) whether or not a fight is running. Its
      // FIRE comes back as events (ground-party's stepPartyFire) and
      // is rendered with the same tracer + voice language the
      // Chorus's fire gets below — a shot is seen and heard because
      // it was fired (sound-truth law). Until tonight those events
      // did not exist and the return value was discarded: the cover
      // fought in total silence and the owner graded it as standing
      // still (his grade walk, Nov 2 2026).
      if (partyRef.current) {
        const partyEvents = stepParty(partyRef.current, dt, pose, scene, fight);
        for (const ev of partyEvents) {
          if (ev.type === "squad-shot") {
            const e = groundEventXY(ev.x, ev.z);
            // The squad kinds carry the owner's picked voices
            // (Bulwark = the Vulcan take, Reaver = the distant
            // session) — the same seats the Chorus fire reads.
            if (ev.kind === "bulwark" || ev.kind === "reaver" || ev.kind === "longeye") {
              battleSfx.shot(ev.kind, e.x, e.y);
            } else {
              battleSfx.tracer(tracerVoiceFor(ev.kind), e.x, e.y);
            }
            tracers.push({
              x1: ev.x, z1: ev.z, h1: 1.35,
              x2: ev.tx, z2: ev.tz, h2: 1.05,
              ttl: 0.07, max: 0.07, color: "251,191,36", // amber — ours, the hero's tracer language
            });
          } else if (ev.type === "squad-hit") {
            // Chorus fire landing ON a squad member: the incoming
            // tracer + the shooter's voice, as visible as a hit on
            // the hero himself.
            const e = groundEventXY(ev.x, ev.z);
            if (ev.kind === "bulwark" || ev.kind === "reaver" || ev.kind === "longeye") {
              battleSfx.shot(ev.kind, e.x, e.y);
            } else {
              battleSfx.tracer(tracerVoiceFor(ev.kind), e.x, e.y);
            }
            tracers.push({
              x1: ev.x, z1: ev.z, h1: 1.35,
              x2: ev.tx, z2: ev.tz, h2: 1.25,
              ttl: 0.07, max: 0.07, color: "248,113,113", // red — theirs
            });
            const ie = groundEventXY(ev.tx, ev.tz);
            battleSfx.impact(ie.x, ie.y, true);
          }
        }
      }
      if (fight) {
        // The events the model reports become tracers + the mix.
        // The posture's hit-math rides into the judge: a prone hero
        // is a smaller, cheaper target (targetProfile's dmgMult) —
        // the stance is priced, not cosmetic.
        // VEHICLE HIT POINTS (Nov 12 2026): the seated machine's hull
        // stands between the Chorus and the man — stamp it fresh from
        // the live machine each step (designated judge units). The
        // ship shields only PARKED: aloft, the ground judge prices no
        // airframe fire (named seam, field-logged).
        // TURRETS vs VEHICLES (Nov 12 2026): the fight's vehicle
        // ENTITIES re-stamp from the live machines too — position,
        // pace, hull, seat — so this step's exchange and the fire
        // steps after it price the machines as they stand NOW (the
        // verdicts land back on the machines as events, below, and
        // the next stamp reads them home). Re-stamped again before
        // the optics and auto steps: within one frame, one hull.
        fight.vehicles = fightVehiclesFromMachines();
        const vehSeat = vehRef.current;
        const heroVehicleHullUnits =
          vehSeat.mode === "buggy" && vehSeat.buggy && !buggyDestroyed(vehSeat.buggy)
            ? buggyJudgeHullUnits(vehSeat.buggy)
            : vehSeat.mode === "ship" && vehSeat.ship && vehSeat.ship.mode === "parked"
              ? shipJudgeHullUnits(vehSeat.ship)
              : null;
        const events = stepFight(fight, dt, pose, scene.boxes, frameContacts, {
          heroDamageMult: profile.dmgMult,
          heroVehicleHullUnits,
        });
        for (const ev of events) {
          if (ev.type === "enemy-shot" && ev.x !== undefined && ev.z !== undefined) {
            const e = groundEventXY(ev.x, ev.z);
            // PHASE-2 VOICES: seated kinds sound their picked takes at
            // the ground layer too (Bulwark = Vulcan, Reaver = distant
            // session, Longeye = the single .50); unseated kinds keep
            // the synth voice map they had.
            if (ev.kind === "bulwark" || ev.kind === "reaver" || ev.kind === "longeye") {
              battleSfx.shot(ev.kind, e.x, e.y);
            } else {
              battleSfx.tracer(tracerVoiceFor(ev.kind ?? "reaver"), e.x, e.y);
            }
            const j = (k: string) => (hash01(`${ev.memberId}:${fight.t.toFixed(2)}:${k}`) - 0.5) * 1.7;
            tracers.push({
              x1: ev.x, z1: ev.z, h1: 1.35,
              x2: pose.x + j("x"), z2: pose.z + j("z"), h2: 1.25,
              ttl: 0.07, max: 0.07, color: "248,113,113",
            });
          } else if (ev.type === "enemy-down" && ev.x !== undefined && ev.z !== undefined) {
            const e = groundEventXY(ev.x, ev.z);
            // WEAPON-SOUND CREW (Nov 20 2026): a body falls here (a
            // machine has its own vehicle-down below). The siege kind
            // dies BIG, the helm's standing rule (BattleScene: big =
            // kind === "thunder"); the ground used to boom every
            // death small, so nothing on this surface ever spoke with
            // the big family.
            const downKind = ev.memberId ? fight.members.find((mm) => mm.id === ev.memberId)?.kind : undefined;
            battleSfx.explosion(e.x, e.y, downKind === "thunder");
            // DOWN ACCRUAL: the fight judged this fall — the hero's
            // own fire and his squads' fire both land here (the
            // downing blow is the fight's, the commander on the scene
            // is the killer the fact names; Nov 7 2026: squad fire on
            // a downed hero stays exactly as it is).
            if (ev.memberId) {
              recordDownFact({ victimId: ev.memberId, killerHeroId: heroIdRef.current, method: "foot", warmonger: false });
            }
            // …and the field answers: a bloom at the hull, then smoke.
            bursts.push({ x: ev.x, z: ev.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
            spawnPuff(ev.x, ev.z, 0.9, 1.05, 2.8, true, 0.55);
            spawnPuff(ev.x + 0.6, ev.z + 0.4, 1.3, 0.8, 3.4, true, 0.42);
          } else if (ev.type === "turret-down" && ev.turretId) {
            // TURRET DEATH (Nov 3 2026): a gun on this ground just
            // died. Its box becomes its ruin (wreck face from this
            // frame on), its optics seat is struck, the kill is
            // reported ONCE so the wreck persists in the save, and
            // the field answers with the same cook-off a body gets.
            const box = scene.boxes.find((b) => b.id === ev.turretId);
            if (box && !box.wrecked) {
              box.wrecked = true;
              if (box.kitKind) box.tex = turretTexFor(box.kitKind, true);
              if (opticsRef.current) wreckOpticsSeat(opticsRef.current, box.id);
              const report = turretDownRef.current;
              if (report) {
                if (box.fieldedId) report({ fieldedId: box.fieldedId });
                else if (box.bunkerId && box.kitIndex !== undefined) {
                  report({ bunkerId: box.bunkerId, kitIndex: box.kitIndex });
                }
              }
            }
            if (ev.x !== undefined && ev.z !== undefined) {
              const e = groundEventXY(ev.x, ev.z);
              battleSfx.explosion(e.x, e.y, true); // the gun cooks off — a turret dies BIG (weapon-sound crew, Nov 20 2026)
              bursts.push({ x: ev.x, z: ev.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
              spawnPuff(ev.x, ev.z, 0.9, 1.05, 2.8, true, 0.55);
            }
          } else if (ev.type === "vehicle-hit") {
            // VEHICLE HIT POINTS (Nov 12 2026): the judge priced the
            // volley against the hull — apply its verdict to the
            // machine (the run-over pattern), and the impact lands
            // ON THE MACHINE, not the man inside it.
            // TURRETS vs VEHICLES (Nov 12 2026): a verdict that NAMES
            // its machine (turret fire — a shell on the parked buggy,
            // a flak burst on the ship aloft) routes to THAT machine
            // by id, seated or not; an unnamed verdict is the
            // exchange's, and keeps the standing seated read. The
            // impact sounds where the machine stands when the
            // verdict carries its place.
            const veh = vehRef.current;
            if (ev.vehicleId === "buggy" && veh.buggy) buggySetJudgeHull(veh.buggy, ev.vehicleHullUnits ?? 0);
            else if (ev.vehicleId === "ship" && veh.ship) shipSetJudgeHull(veh.ship, ev.vehicleHullUnits ?? 0);
            else if (veh.mode === "buggy" && veh.buggy) buggySetJudgeHull(veh.buggy, ev.vehicleHullUnits ?? 0);
            else if (veh.mode === "ship" && veh.ship) shipSetJudgeHull(veh.ship, ev.vehicleHullUnits ?? 0);
            // ARMOR KINDS: the pool spend rides the same verdict home
            // — the judge ate pool points; the live pool pays them.
            if (ev.poolAbsorbedUnits && ev.poolAbsorbedUnits > 0) {
              const spentPts = ev.poolAbsorbedUnits * 100;
              const named = ev.vehicleId === "buggy" ? veh.buggy : ev.vehicleId === "ship" ? veh.ship : veh.mode === "buggy" ? veh.buggy : veh.mode === "ship" ? veh.ship : null;
              if (named) named.armorPoolPts = Math.max(0, (named.armorPoolPts ?? 0) - spentPts);
            }
            const e = groundEventXY(ev.x ?? pose.x, ev.z ?? pose.z);
            battleSfx.impact(e.x, e.y, false);
          } else if (ev.type === "vehicle-down") {
            // TURRETS vs VEHICLES (Nov 12 2026): a verdict naming a
            // machine the hero is NOT sitting in — his parked buggy
            // shelled where it stood — wrecks THAT machine where it
            // stands: hull zero through its own door, the record
            // syncs the wreck home, she cooks off at her own place.
            // No eject: the man was never in her. (No new words are
            // struck for the moment — the wreck's own face and the
            // keeper's desk carry it; a dedicated note line is a
            // follow-on, named in the checkpoint.)
            const veh0 = vehRef.current;
            const seatedId = veh0.mode === "buggy" ? "buggy" : veh0.mode === "ship" ? "ship" : null;
            if (ev.vehicleId && ev.vehicleId !== seatedId) {
              if (ev.vehicleId === "buggy" && veh0.buggy) buggySetJudgeHull(veh0.buggy, 0);
              if (ev.vehicleId === "ship" && veh0.ship) shipSetJudgeHull(veh0.ship, 0);
              veh0.machineDue = true;
              if (ev.x !== undefined && ev.z !== undefined) {
                const e = groundEventXY(ev.x, ev.z);
                battleSfx.explosion(e.x, e.y, true); // the parked machine cooks off — BIG (weapon-sound crew, Nov 20 2026)
                bursts.push({ x: ev.x, z: ev.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
                spawnPuff(ev.x, ev.z, 0.9, 1.05, 2.8, true, 0.55);
              }
              continue;
            }
            // THE WRECK EJECTS ITS DRIVER (Nov 12 2026): the machine
            // is dead, the man is not — he is on foot from this frame,
            // standing at the wreck. The step-out's own primitives
            // (latch dead, nudge out, record syncs at once so the
            // wreck — and its hull — ride home to the save).
            const veh = vehRef.current;
            const wasBuggy = veh.mode === "buggy";
            if (veh.buggy && (veh.mode === "buggy" || buggyDestroyed(veh.buggy))) buggySetJudgeHull(veh.buggy, 0);
            if (veh.ship && veh.mode === "ship") shipSetJudgeHull(veh.ship, 0);
            veh.exitNudge = true;
            veh.throttleLatch = false;
            veh.mode = "foot";
            veh.machineDue = true;
            setVehMode("foot");
            setVehNote(
              wasBuggy
                ? t("veh.buggyWreckedInFight", "She's wrecked — you're on foot at the wreck. Call the tow when the ground is yours.")
                : t("veh.shipDownInFight", "She's down — you're on foot at the wreck. Her recovery is a salvage crew's work."),
            );
            const e = groundEventXY(pose.x, pose.z);
            battleSfx.explosion(e.x, e.y, true); // the machine cooks off — BIG (weapon-sound crew, Nov 20 2026)
          } else if (ev.type === "hero-hit") {
            const e = groundEventXY(pose.x, pose.z);
            battleSfx.impact(e.x, e.y, false); // fire lands ON the hero
          } else if (ev.type === "hero-fall") {
            const e = groundEventXY(pose.x, pose.z);
            battleSfx.impact(e.x, e.y, false);
            battleSfx.explosion(e.x, e.y, false);
          } else if (ev.type === "won") {
            battleSfx.victor(true);
          }
        }
        // ---------- VEHICLE CONTACT: run-over ----------
        // The machines meet the fight here: the buggy's wheels and
        // the landing ship's mass are judged by vehicles.ts /
        // ship-flight.ts against the fight's own members, and the
        // verdicts land on the members with the fight's own effects
        // language (a down is a cook-off, a hit is an impact).
        {
          const veh = vehRef.current;
          const applyDown = (m: (typeof fight.members)[number]) => {
            m.hp01 = 0;
            m.state = "dead";
            m.sinceDeath = 0;
            bursts.push({ x: m.x, z: m.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
            const e = groundEventXY(m.x, m.z);
            battleSfx.explosion(e.x, e.y, m.kind === "thunder");
            // DOWN ACCRUAL: the wheels judged this fall — the hero
            // driving is the killer (a Warmonger is never downed by
            // wheels; the sweep shoves him, by the standing ruling).
            recordDownFact({ victimId: m.id, killerHeroId: heroIdRef.current, method: "other", warmonger: false });
          };
          // (The touchdown verdict moved up into the machine's own
          // step — a landing cannot wait on a fight that may not be
          // running. Only the run-over is judged here, against the
          // fight's live members.)
          if (veh.mode === "buggy" && veh.buggy && fight.phase === "fighting") {
            const figs: GroundFigure[] = fight.members.map((m) => ({
              id: m.id, x: m.x, z: m.z, hp01: m.hp01, dead: m.state === "dead",
            }));
            const evs = runOverSweep(veh.buggy, figs);
            if (evs.length) {
              for (const f of figs) {
                const m = fight.members.find((mm) => mm.id === f.id);
                if (!m) continue;
                m.hp01 = f.hp01;
                if (f.dead && m.state !== "dead") applyDown(m);
              }
              for (const ev of evs) {
                if (ev.type === "runover-hit") {
                  const m = fight.members.find((mm) => mm.id === ev.id);
                  if (m) {
                    const e = groundEventXY(m.x, m.z);
                    battleSfx.impact(e.x, e.y, true);
                    bursts.push({ x: m.x, z: m.z, h: 0.6, ttl: 0.13, max: 0.13, size: 1.5 });
                  }
                }
              }
            }
          }
        }
        // The frame's pick boxes — one projection pass over the
        // living members, shared by the crosshair read, aim
        // friction, and the optics' designation picking (the same
        // boxes, so all three always agree about where a body is).
        pickBoxes = [];
        for (const m of fight.members) {
          if (m.state === "dead") continue;
          const metrics = FIGURE_METRICS[m.kind];
          const base = projectPt(m.x, m.z, 0);
          const top = projectPt(m.x, m.z, metrics.height);
          if (!base || !top) continue;
          const figH = base.y - top.y;
          const figW = figH * (metrics.width / metrics.height);
          pickBoxes.push({
            id: m.id,
            x0: base.x - figW / 2,
            x1: base.x + figW / 2,
            y0: top.y,
            y1: base.y,
            dp: base.dp,
          });
        }
        // Aim: the member whose body holds the crosshair, nearest
        // first. The model re-checks range + LOS before any damage —
        // this is only the view's word for where the muzzle points.
        const resolveTarget = () => {
          let best: (typeof pickBoxes)[number] | null = null;
          for (const b of pickBoxes) {
            if (W / 2 >= b.x0 && W / 2 <= b.x1 && H / 2 >= b.y0 && H / 2 <= b.y1) {
              if (!best || b.dp < best.dp) best = b;
            }
          }
          if (!best) return null;
          const m = fight.members.find((mm) => mm.id === best!.id);
          return m ? { m, dp: best.dp } : null;
        };
        const frameAim = fight.phase === "fighting" ? resolveTarget() : null;
        lastAimId = frameAim?.m.id ?? null;
        aimIdRef.current = lastAimId; // the radio's copy (the ATTACK designation reads it)
        // AIM FRICTION'S PRICE (Slice 5) for the NEXT frame's drain:
        // on a body → IN; within the margin of any living body →
        // NEAR; else open air. Same projected boxes the hitscan
        // reads — friction and fire agree about where a body is.
        if (fight.phase === "fighting") {
          if (frameAim) {
            aimFrictionFactor = AIM_FRICTION_IN;
          } else {
            const margin = AIM_FRICTION_MARGIN_PX * (container.clientWidth > 0 ? W / container.clientWidth : 1);
            let near = false;
            for (const b of pickBoxes) {
              if (
                W / 2 >= b.x0 - margin && W / 2 <= b.x1 + margin &&
                H / 2 >= b.y0 - margin && H / 2 <= b.y1 + margin
              ) {
                near = true;
                break;
              }
            }
            aimFrictionFactor = near ? AIM_FRICTION_NEAR : 1;
          }
        }
        if (crosshairRef.current) {
          const hot = !!frameAim;
          if (hot !== aimHot) {
            aimHot = hot;
            crosshairRef.current.style.color = hot ? "#f87171" : "#67e8f9";
          }
        }
        // THE RANGEFINDER (owner, Nov 12 2026): the crosshair's
        // distance word, updated on the same frame read — the
        // LOCKED body first (the guns' own target), then the body
        // under the crosshair, else the terrain point the center
        // ray strikes. Bare text under the glyph; nothing when the
        // crosshair holds sky. Distances read from the shooter's
        // own ground point — the number he walks or shoots by.
        if (rangeRef.current) {
          let rangeM: number | null = null;
          let aimPx: number | null = null;
          let aimPz: number | null = null;
          const lockM = vehLockRef.current
            ? fight.members.find((mm) => mm.id === vehLockRef.current!.targetId && mm.state !== "dead")
            : undefined;
          const aimM = lockM ?? frameAim?.m;
          if (aimM) {
            rangeM = Math.hypot(aimM.x - pose.x, aimM.z - pose.z);
            aimPx = aimM.x;
            aimPz = aimM.z;
          } else {
            const along = terrainRangeM(
              (x, z) => terrain.at(x, z),
              cam.x, cam.z, cam.height, sinY, cosY, cam.pitch, 600,
            );
            if (along !== null) {
              const px = cam.x + sinY * along;
              const pz = cam.z + cosY * along;
              rangeM = Math.hypot(px - pose.x, pz - pose.z);
              aimPx = px;
              aimPz = pz;
            }
          }
          const txt = rangeM !== null ? rangefinderText(rangeM) : "";
          if (txt !== rangeShown) {
            rangeShown = txt;
            rangeRef.current.textContent = txt;
          }
          // THE LASER's endpoints, off this same read (crosshair
          // build): muzzle at the shooter's own point, in the shot
          // tracers' height conventions (foot 1.45, buggy 1.7, ship
          // her altitude); the far end on the body the crosshair
          // holds, else the terrain the centre ray strikes, else a
          // point far down the ray when the crosshair holds sky.
          const vehLaser = vehRef.current;
          if (vehLaser.mode === "buggy" && vehLaser.buggy) {
            laserSeg.x1 = vehLaser.buggy.x;
            laserSeg.z1 = vehLaser.buggy.z;
            laserSeg.h1 = 1.7;
          } else if (vehLaser.mode === "ship" && vehLaser.ship) {
            laserSeg.x1 = pose.x;
            laserSeg.z1 = pose.z;
            laserSeg.h1 = Math.max(1.5, vehLaser.ship.altitudeM);
          } else {
            laserSeg.x1 = pose.x;
            laserSeg.z1 = pose.z;
            laserSeg.h1 = 1.45;
          }
          if (aimM) {
            laserSeg.x2 = aimM.x;
            laserSeg.z2 = aimM.z;
            laserSeg.h2 = 1.0;
          } else if (aimPx !== null && aimPz !== null) {
            laserSeg.x2 = aimPx;
            laserSeg.z2 = aimPz;
            laserSeg.h2 = 0.15; // on the struck ground (projectPt heights are local)
          } else {
            laserSeg.x2 = cam.x + sinY * 160;
            laserSeg.z2 = cam.z + cosY * 160;
            laserSeg.h2 = cam.height - terrain.at(laserSeg.x2, laserSeg.z2);
          }
          laserSeg.hot = !!aimM;
          laserSeg.live = true;
        } else {
          laserSeg.live = false;
        }
        // Fire: the pad, Space, or a held mouse (drag still aims).
        // Touch look-drags never fire — the pad is the trigger.
        // While the goggle is on with a seat selected, the mouse is
        // the designation hand (its clicks mark targets; its drags
        // still look), so the held-mouse term stands down — Space
        // and the pad keep the hero's own gun live throughout.
        // AUTO FIRE's kill-switches stand guard every frame: the
        // latch lives only while its toggle is ON and a fight is
        // live. Toggle it off in Settings mid-fight, win, fall, or
        // walk away — the gun stops; nothing latched can outlive
        // the state that allowed it.
        if (autoFireRef.current && (!deviceSnapshot().autoFire || fight.phase !== "fighting")) {
          killAutoFire();
        }
        const heldTrigger =
          firingRef.current ||
          keys.has("Space") ||
          (lookPtr.id !== -1 && lookPtr.mouse && !(opticsOnRef.current && opticsRef.current?.selectedId));
        // ---------- TARGET LOCK (owner, Nov 12 2026) ----------
        // Seated only: a designation that names a BODY seeds the
        // lock; the judge's own sight law holds or breaks it. Runs
        // every frame, firing or not — a lock lost behind cover is
        // lost whether or not the trigger is down. On foot there is
        // no lock: troops are ordered, not driven, and the hero's
        // own gun stays hand-aimed, untouched.
        {
          const vehNow = vehRef.current;
          if (fight.phase === "fighting" && (vehNow.mode === "buggy" || vehNow.mode === "ship")) {
            const vehX = vehNow.mode === "buggy" && vehNow.buggy ? vehNow.buggy.x : pose.x;
            const vehZ = vehNow.mode === "buggy" && vehNow.buggy ? vehNow.buggy.z : pose.z;
            const rangeM = vehNow.mode === "buggy" && vehNow.buggy
              ? buggyMountProfile(vehNow.buggy).rangeM
              : SHIP_LOCK_RANGE_M;
            const desig = radarDesignationRef.current;
            if (desig?.memberId && vehLockRef.current?.targetId !== desig.memberId) {
              const broke = lockBrokeRef.current;
              // A broken lock re-forms on the standing designation
              // once the gunner has had a beat (0.75 s) — the break
              // must read as a break, not a flicker.
              if (!broke || broke.targetId !== desig.memberId || fight.t - broke.atS > 0.75) {
                vehLockRef.current = acquireLock(desig.memberId);
              }
            }
            const lock = vehLockRef.current;
            if (lock) {
              const m = fight.members.find((mm) => mm.id === lock.targetId) ?? null;
              const eyeH = vehNow.mode === "ship" ? (vehNow.ship?.altitudeM ?? 0) + 1.5 : 1.7;
              const stepped = stepVehicleLock(lock, {
                vehX, vehZ, rangeM,
                target: m ? { id: m.id, x: m.x, z: m.z, vx: m.vx, vz: m.vz, dead: m.state === "dead" } : null,
                losClear: m
                  ? sightClear(fight.heightKey, vehX, vehZ, m.x, m.z, scene.boxes, eyeH, memberTargetHeight(m.kind))
                  : false,
                dtS: dt,
              });
              if (stepped.broke) {
                lockBrokeRef.current = { targetId: lock.targetId, atS: fight.t };
                if (lock.heldS >= 0.5) {
                  setVehNote(
                    stepped.broke === "cover" ? "Target lock lost — behind cover."
                    : stepped.broke === "range" ? "Target lock lost — out of range."
                    : stepped.broke === "down" ? "Target lock released — target down."
                    : stepped.broke === "scrambled" ? "Target lock lost — scrambled."
                    : "Target lock lost.",
                  );
                }
              }
              vehLockRef.current = stepped.lock;
            }
          } else if (vehLockRef.current) {
            vehLockRef.current = null;
          }
        }
        const wantFire =
          fight.phase === "fighting" &&
          (deviceSnapshot().autoFire ? autoFireRef.current : heldTrigger);
        shotAcc = wantFire ? shotAcc + dt : 0;
        // THE GUN'S MODIFIER LINE (modifiers.ts): the fitted line on
        // the hero's personal gun — rate of fire bends the interval
        // below; damage and reach ride into heroShoot itself.
        const gunFx = hostEffectOfParts(modifierParts, { kind: "gun", ref: "hero-gun" });
        recoil = Math.max(0, recoil - dt * 6);
        // ---------- THE POSTED GUNNER (ground-gunner build, owner
        // Nov 26 2026) ----------
        // The driver has stepped off (mode "foot") — but the buggy's
        // seated gunner STAYS POSTED and mans the cage gun himself.
        // The mount traverses the full circle (buggyGunTarget bears
        // any direction — the gunner is not the driver, and the
        // mount turns where the driver can't look), the gun's own
        // cycle judge paces his fire, and his downs pay through the
        // same deed + split as a driven kill. No gunner seated: the
        // gun sleeps with the machine, exactly as before this build.
        if (fight.phase === "fighting" && vehRef.current.mode === "foot" && vehRef.current.buggy) {
          const vpG = vehPropsRef.current;
          const buggyFitG = vpG.fits ? (fitOf(vpG.fits, "buggy") as { driverId?: string | null; gunnerId?: string | null }) : null;
          const gunnerId = buggyFitG?.gunnerId ?? null;
          const buggy = vehRef.current.buggy;
          if (gunnerId && buggy.gunCooldownS <= 0) {
            const figsG: GroundFigure[] = fight.members.map((m) => ({
              id: m.id, x: m.x, z: m.z, hp01: m.hp01, dead: m.state === "dead",
            }));
            const tgtG = buggyGunTarget(buggy, figsG);
            if (tgtG) {
              const tmG = fight.members.find((mm) => mm.id === tgtG.id);
              const tSpeedG = tmG ? Math.hypot(tmG.vx, tmG.vz) : 0;
              const tDistG = Math.hypot(tgtG.x - buggy.x, tgtG.z - buggy.z);
              const gBends = engineerSeatBends(vpG.fits, gunnerId);
              const rG = buggyGunFire(buggy, tgtG, {
                roll: fight.rng(),
                hitFactor: unlockedMountHitFactor(tDistG, tSpeedG),
                ...(gBends ? { dispersionFactor: gBends.dispersionFactor } : {}),
              });
              // THE FEED SPEAKS, same as the driven gun: a starved
              // posted gun names its shortage; cycling is its normal
              // breath and stays silent.
              if (!rG.fired && rG.reason && rG.reason.startsWith(GUN_FEED_MARK)) setVehNote(rG.reason);
              if (rG.fired) {
                const be = groundEventXY(buggy.x, buggy.z);
                battleSfx.shot("turret", be.x, be.y);
                tracers.push({ x1: buggy.x, z1: buggy.z, h1: 1.7, x2: tgtG.x, z2: tgtG.z, h2: 1.05, ttl: 0.06, max: 0.06, color: "251,191,36" });
                const m = tmG;
                if (m) {
                  m.hp01 = tgtG.hp01;
                  if (tgtG.dead && m.state !== "dead") {
                    m.state = "dead";
                    m.sinceDeath = 0;
                    bursts.push({ x: m.x, z: m.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
                    const e = groundEventXY(m.x, m.z);
                    battleSfx.explosion(e.x, e.y, m.kind === "thunder");
                    // DOWN ACCRUAL: the posted gunner's hand judged
                    // this fall — the fact names him, not the
                    // driver standing beside the machine.
                    recordDownFact({ victimId: m.id, killerHeroId: gunnerId, method: "other", warmonger: false });
                    // THE DEED: the buggy gun's kill pays the
                    // appointed DRIVER's line (recordFlightDeed:
                    // no seat, no deed), and the server flush
                    // splits the gunner's share off the landed
                    // batch — the same circuit as a driven kill.
                    recordFlightDeed(vehRef.current.pilotLedger, buggyFitG?.driverId ?? null, "buggyKill");
                  } else if (rG.event) {
                    const e = groundEventXY(m.x, m.z);
                    battleSfx.impact(e.x, e.y, true);
                  }
                }
              }
            }
          }
        }
        if (wantFire && shotAcc >= HERO_SHOT_INTERVAL_S && vehRef.current.mode !== "foot" && fight.phase === "fighting") {
          // ---------- VEHICLE GUNS ----------
          // In the seat, the trigger works the MACHINE's gun. Both
          // speak with the chaingun turret's voice — the owner's own
          // pick (chaingun-b) off the existing shelf; no new sound
          // was made or chosen for the vehicles (the owner alone
          // seats vehicle voices — flagged).
          shotAcc = 0;
          const veh = vehRef.current;
          const he = groundEventXY(pose.x, pose.z);
          const downMember = (m: (typeof fight.members)[number]) => {
            m.state = "dead";
            m.sinceDeath = 0;
            bursts.push({ x: m.x, z: m.z, h: 1.0, ttl: 0.22, max: 0.22, size: 2.6 });
            const e = groundEventXY(m.x, m.z);
            battleSfx.explosion(e.x, e.y, m.kind === "thunder");
          };
          if (veh.mode === "buggy" && veh.buggy) {
            const figs: GroundFigure[] = fight.members.map((m) => ({
              id: m.id, x: m.x, z: m.z, hp01: m.hp01, dead: m.state === "dead",
            }));
            // THE LOCK FIRST (owner, Nov 12 2026): a standing lock
            // aims the mount — the gun tracks the designated body.
            // No lock: the mount's own nearest-target read, as before.
            const lockNow = vehLockRef.current;
            const lockedFig = lockNow ? figs.find((fg) => fg.id === lockNow.targetId && !fg.dead) : undefined;
            const tgt = lockedFig ?? buggyGunTarget(veh.buggy, figs);
            if (tgt) {
              // The gun rung (Part A): the appointed driver's bends,
              // read here as in the drive block — this closure
              // prices the mount's dispersion from the same read.
              const vpF = vehPropsRef.current;
              const fDriverId = vpF.fits ? (fitOf(vpF.fits, "buggy") as { driverId?: string | null }).driverId : null;
              const fBends = fDriverId ? engineerSeatBends(vpF.fits, fDriverId) : null;
              // THE LADDER ON THE MOUNT (Nov 12 2026): the target's
              // motion is priced — the lock's tracked factor when
              // locked, the plain ballistic ladder when not. The
              // roll comes off the fight's stream (the ship gun's
              // own pattern): without it the mount's dispersion —
              // and now the ladder — could never miss.
              const tm = fight.members.find((mm) => mm.id === tgt.id);
              const tSpeed = tm ? Math.hypot(tm.vx, tm.vz) : 0;
              const tDist = Math.hypot(tgt.x - veh.buggy.x, tgt.z - veh.buggy.z);
              const hitFactor = lockNow && lockedFig
                ? lockHitFactor(lockNow, tDist, tSpeed)
                : unlockedMountHitFactor(tDist, tSpeed);
              const r = buggyGunFire(veh.buggy, tgt, {
                roll: fight.rng(),
                hitFactor,
                ...(fBends ? { dispersionFactor: fBends.dispersionFactor } : {}),
              });
              // THE FEED SPEAKS (camera build): of the judge's
              // per-tick reasons, only the feed refusal is surfaced
              // here — "cycling" is the gun's normal breath and
              // would spam the note line; a starved gun must SAY so,
              // in NEED / HAVE / SHORT, or the pad reads as broken.
              if (!r.fired && r.reason && r.reason.startsWith(GUN_FEED_MARK)) setVehNote(r.reason);
              if (r.fired) {
                battleSfx.shot("turret", he.x, he.y);
                tracers.push({ x1: veh.buggy.x, z1: veh.buggy.z, h1: 1.7, x2: tgt.x, z2: tgt.z, h2: 1.05, ttl: 0.06, max: 0.06, color: "251,191,36" });
                const m = fight.members.find((mm) => mm.id === tgt.id);
                if (m) {
                  m.hp01 = tgt.hp01;
                  if (tgt.dead && m.state !== "dead") {
                    downMember(m);
                    // DOWN ACCRUAL: the buggy's gun judged this fall —
                    // the hero driving is the killer.
                    recordDownFact({ victimId: m.id, killerHeroId: heroIdRef.current, method: "other", warmonger: false });
                    // THE DEED (ground-gunner build, Nov 26 2026):
                    // the kill is a pilot-line deed under the
                    // appointed DRIVER's seat — recordFlightDeed pays
                    // no seat-less deed, the ship gate's own law —
                    // and the server flush splits the seated
                    // gunner's share off the landed batch
                    // (applyBuggyGunnerKillShare).
                    recordFlightDeed(vehRef.current.pilotLedger, fDriverId, "buggyKill");
                  } else if (r.event) {
                    const e = groundEventXY(m.x, m.z);
                    battleSfx.impact(e.x, e.y, true);
                  }
                }
              }
            }
          } else if (veh.mode === "ship" && veh.ship && (frameAim || vehLockRef.current)) {
            // THE LOCK FIRST (owner, Nov 12 2026): a standing lock
            // aims the ship's guns — the crosshair is free to roam.
            // No lock: the crosshair's body (frameAim), as before.
            // (When neither stands, m is null and the guns stay
            // silent — the trigger with nothing to bear on.)
            const lockNowS = vehLockRef.current;
            const lockMemberS = lockNowS
              ? fight.members.find((mm) => mm.id === lockNowS.targetId && mm.state !== "dead")
              : undefined;
            const m = lockMemberS ?? frameAim?.m ?? null;
            if (m) {
            const fig = { id: m.id, x: m.x, z: m.z, hp01: m.hp01, dead: m.state === "dead", entrySoak: 1 };
            // ONE SEAT READ: the gun fires on the same man's line
            // the flight step flies on — the seated pilot's fitted
            // multipliers when the fit seats one (the man pilot XP
            // pays for the kill), else the helm fallback. This call
            // used to build its multipliers from the helm hero's
            // level alone, so a seated non-helm pilot flew on his
            // own numbers and shot on another's (field log).
            // THE LADDER AT THE HELM (Nov 12 2026): the target's
            // motion is priced — the lock's factor when locked, the
            // plain ballistic ladder against the crosshair body.
            const sSpeed = Math.hypot(m.vx, m.vz);
            const sDist = Math.hypot(m.x - pose.x, m.z - pose.z);
            const sFactor = lockNowS && lockMemberS
              ? lockHitFactor(lockNowS, sDist, sSpeed)
              : unlockedMountHitFactor(sDist, sSpeed);
            const r = shipFireAtFigure(veh.ship, fig,
              shipSeatMultipliers(vehPropsRef.current.fits, vehPropsRef.current.pilotLevel),
              fight.rng(), sFactor, vehPropsRef.current.machineRace);
            if (!r.fired && r.reason && r.reason.startsWith(GUN_FEED_MARK)) setVehNote(r.reason);
            if (r.fired) {
              battleSfx.shot("turret", he.x, he.y);
              tracers.push({ x1: pose.x, z1: pose.z, h1: Math.max(1.5, veh.ship.altitudeM), x2: m.x, z2: m.z, h2: 1.05, ttl: 0.06, max: 0.06, color: "251,191,36" });
              m.hp01 = fig.hp01;
              if (fig.dead && m.state !== "dead") downMember(m);
              else if (r.hit) {
                const e = groundEventXY(m.x, m.z);
                battleSfx.impact(e.x, e.y, true);
              }
              // PILOT XP: the judge's own down event is the deed —
              // a ground target killed by the ship's guns pays the
              // SEATED pilot (the fit's man, never the helm escort
              // fallback), once per adjudicated kill.
              if (r.event?.type === "ship-down") {
                const vpF = vehPropsRef.current;
                const seatedF = vpF.fits ? (fitOf(vpF.fits, "ship") as { pilotId?: string | null }).pilotId : null;
                recordFlightDeed(vehRef.current.pilotLedger, seatedF, "shipKill");
                // DOWN ACCRUAL: the same judged fall, reported as a
                // fact beside the deed — the server stamps it once
                // and the Hunter Book counts it under the same seat
                // gate the deed answers to.
                recordDownFact({ victimId: m.id, killerHeroId: seatedF, method: "ship", warmonger: false });
              }
            }
            }
          }
        } else if (wantFire && shotAcc >= HERO_SHOT_INTERVAL_S / gunFx.rateOfFireMult) {
          shotAcc = 0;
          // THE PACK GATE (owner, Nov 20 2026): the hero's gun
          // eats from his pack — one round, one supply. An empty
          // pack means the gun does not shoot: held fire simply
          // stops, AUTO FIRE dies on the spot, and the stop
          // SPEAKS (the pad's line + the refusal sound) once per
          // dry event — each channel complete alone (Click Law).
          const packLedger = packRef.current;
          if (!packLedger || !debitPack(packLedger)) {
            if (autoFireRef.current) killAutoFire();
            if (!packDryRef.current) {
              packDryRef.current = true;
              speakPackGate();
            }
          } else {
            syncPackUi();
            muzzleAt = fight.t;
            recoil = 1;
            shotsFiredRef.current += 1;
            const he = groundEventXY(pose.x, pose.z);
            // THE HERO'S GUN (owner, Nov 2 2026): the synth pew-pew is
            // OUT — "that was a gun, that pew-pew noise" — deleted from
            // the engine, not muted. Interim voice, from his own picked
            // takes: the Vulcan recording (his Bulwark seat, chaingun-a)
            // at his own ears, until the hero-arsenal board gives the
            // hero's weapons their own picked sounds.
            battleSfx.shot("bulwark", he.x, he.y);
            const fx0 = pose.x + Math.sin(pose.yaw) * 0.4;
            const fz0 = pose.z + Math.cos(pose.yaw) * 0.4;
            // A breath of dust off the muzzle, every round.
            spawnPuff(fx0 + Math.sin(pose.yaw) * 0.5, fz0 + Math.cos(pose.yaw) * 0.5, 1.25, 0.3, 0.75, false, 0.32);
            if (frameAim) {
              const dealt = heroShoot(fight, pose, frameAim.m, scene.boxes, {
                damageMult: gunFx.damageMult,
                rangeMult: gunFx.rangeMult,
              });
              tracers.push({
                x1: fx0, z1: fz0, h1: 1.3,
                x2: frameAim.m.x, z2: frameAim.m.z, h2: 1.05,
                ttl: 0.06, max: 0.06, color: "251,191,36",
              });
              if (dealt > 0) {
                const ie = groundEventXY(frameAim.m.x, frameAim.m.z);
                battleSfx.impact(ie.x, ie.y, true);
                // The round ARRIVES — a spark bloom on the hull and a
                // kick of dust at its feet.
                bursts.push({ x: frameAim.m.x, z: frameAim.m.z, h: 1.05, ttl: 0.13, max: 0.13, size: 1.5 });
                spawnPuff(frameAim.m.x, frameAim.m.z, 0.3, 0.55, 0.9, false, 0.4);
              }
            } else {
              // A miss flies to whatever the center column reads — one
              // frame stale, which a dust burst forgives.
              const cc = Math.max(0, Math.min(W - 1, Math.floor(W / 2)));
              const d = depth.length > cc && Number.isFinite(depth[cc]) && depth[cc] < FAR ? depth[cc] : 70;
              const mx2 = cam.x + sinY * d;
              const mz2 = cam.z + cosY * d;
              tracers.push({
                x1: fx0, z1: fz0, h1: 1.3,
                x2: mx2, z2: mz2, h2: 0.7,
                ttl: 0.06, max: 0.06, color: "251,191,36",
              });
              spawnPuff(mx2, mz2, 0.25, 0.5, 0.85, false, 0.42);
            }
          }
        }
        // ---------- THE OPTICS, stepped (owner, Nov 2 2026) ----------
        // Queued commanded shots whose circles completed fire now —
        // the model judged them (range, LOS, feed); the view turns
        // every event into light and sound in its own language: a
        // siege shell rides a real arc and lands with the boom; the
        // lance speaks as a bolt; the Eye arrives as a column of
        // light from the sky. A queued gun whose depot ran dry fires
        // silent — and the line says so.
        {
          const o = opticsRef.current;
          if (o) {
            fight.vehicles = fightVehiclesFromMachines(); // verdicts applied since the exchange — the entities read the machines home
            stepOptics(o, fight, scene.boxes);
            for (const ev of drainOpticsEvents(o)) {
              if (ev.type === "fired") {
                const g = groundEventXY(ev.x1, ev.z1);
                if (ev.kind === "plasma-lance") {
                  battleSfx.shot("plasma", g.x, g.y);
                  tracers.push({
                    x1: ev.x1, z1: ev.z1, h1: 2.3,
                    x2: ev.x2, z2: ev.z2, h2: 1.05,
                    ttl: 0.14, max: 0.14, color: "165,243,252",
                  });
                  if (ev.dmg > 0) {
                    const ie = groundEventXY(ev.x2, ev.z2);
                    battleSfx.impact(ie.x, ie.y, true);
                    bursts.push({ x: ev.x2, z: ev.z2, h: 1.05, ttl: 0.15, max: 0.15, size: 1.7 });
                  }
                } else {
                  const dist = Math.hypot(ev.x2 - ev.x1, ev.z2 - ev.z1);
                  const ft = Math.min(1.6, Math.max(0.3, dist / ORDNANCE_MEAN_SPEED_MPS));
                  if (ev.kind === "rocket-turret") {
                    battleSfx.shot("bank", g.x, g.y);
                    shells.push({ x1: ev.x1, z1: ev.z1, x2: ev.x2, z2: ev.z2, at: fight.t + ft, dur: ft, streakId: null });
                  } else {
                    battleSfx.shot("trebuchet", g.x, g.y);
                    const streakId = battleSfx.streakStart(g.x, g.y, dist > 120);
                    shells.push({ x1: ev.x1, z1: ev.z1, x2: ev.x2, z2: ev.z2, at: fight.t + ft, dur: ft, streakId });
                  }
                }
              } else if (ev.type === "eye-fired") {
                beams.push({ x: ev.x, z: ev.z, at: performance.now() });
                const e = groundEventXY(ev.x, ev.z);
                // INTERIM VOICE (flagged): the beam speaks in his
                // accepted plasma build family until his ear rules
                // the Eye's own sound.
                battleSfx.shot("plasma", e.x, e.y);
                battleSfx.explosion(e.x, e.y, true); // a column of light from the sky lands BIG (weapon-sound crew, Nov 20 2026)
                bursts.push({ x: ev.x, z: ev.z, h: 0.9, ttl: 0.3, max: 0.3, size: 4.6 });
                spawnPuff(ev.x, ev.z, 0.6, 1.3, 3.2, true, 0.5);
              } else if (ev.type === "silent") {
                const seat = opticsSeat(o, ev.seatId);
                if (seat) {
                  sayOptics(
                    t("ground.optics.silentMsg", "The {name} stood silent — its depot ran dry before the shot.", {
                      name: opticsSeatName(seat),
                    }),
                  );
                  noteFeedDry(seat.bunkerId);
                }
              }
            }
          }
          // Commanded shells in flight land on their second.
          for (let i = shells.length - 1; i >= 0; i--) {
            const sh = shells[i];
            if (fight.t < sh.at) continue;
            shells.splice(i, 1);
            if (sh.streakId !== null) battleSfx.streakStop(sh.streakId);
            const e = groundEventXY(sh.x2, sh.z2);
            // Ordnance shells (the streak riders — trebuchet/thunder)
            // land BIG; rocket-bank shells (streakId null) stay small.
            // (Weapon-sound crew, Nov 20 2026.)
            battleSfx.explosion(e.x, e.y, sh.streakId !== null);
            bursts.push({ x: sh.x2, z: sh.z2, h: 0.7, ttl: 0.26, max: 0.26, size: 3.4 });
            spawnPuff(sh.x2, sh.z2, 0.5, 1.15, 3.0, true, 0.5);
          }
        }
        // ---------- THE GUNS SHOOT FOR THEMSELVES (owner, Nov 3 2026) --
        // The ground's own turrets engage on their own clocks (the
        // model judged range, line, cycle and feed — ground-turret-
        // auto.ts); the view renders their shots in the same language
        // as the commanded ones: the Chaingun speaks in its turret
        // voice with a tracer, the Lance as a bolt, the siege guns
        // and the Thresher ride real arcs and land with the boom.
        // Their shells join the same flight list and land on their
        // second like any commanded shell. A gun whose depot ran dry
        // says so once, in the optics line.
        {
          const auto = turretAutoRef.current;
          const o = opticsRef.current;
          if (auto && o) {
            fight.vehicles = fightVehiclesFromMachines(); // same one-hull re-stamp before the ground's own guns (and its flak) fire
            stepTurretAuto(auto, o.supply, fight, scene.boxes);
            for (const ev of drainTurretAutoEvents(auto)) {
              if (ev.type === "fired") {
                const g = groundEventXY(ev.x1, ev.z1);
                if (ev.kind === "chaingun") {
                  battleSfx.shot("turret", g.x, g.y);
                  tracers.push({
                    x1: ev.x1, z1: ev.z1, h1: 2.3,
                    x2: ev.x2, z2: ev.z2, h2: 1.05,
                    ttl: 0.09, max: 0.09, color: "253,224,171",
                  });
                  if (ev.dmg > 0) {
                    const ie = groundEventXY(ev.x2, ev.z2);
                    battleSfx.impact(ie.x, ie.y, true);
                    bursts.push({ x: ev.x2, z: ev.z2, h: 1.05, ttl: 0.12, max: 0.12, size: 1.2 });
                  }
                } else if (ev.kind === "flak-turret") {
                  // WEAPON-SOUND CREW (Nov 20 2026): a flak burst is
                  // direct AA fire at an aloft ship. It used to fall
                  // through to the ordnance branch below — speaking
                  // with the TREBUCHET's take, whistling a falling-
                  // shell streak, and landing a lobbed shell under
                  // the ship. Flak is unseated (no picked take
                  // exists); it takes the helm's unseated-gun answer
                  // — the synth turret thump — on a straight tracer:
                  // no arc, no whistle, no shell.
                  battleSfx.tracer("turret", g.x, g.y);
                  tracers.push({
                    x1: ev.x1, z1: ev.z1, h1: 2.3,
                    x2: ev.x2, z2: ev.z2, h2: 6,
                    ttl: 0.09, max: 0.09, color: "253,224,171",
                  });
                  if (ev.dmg > 0) {
                    const ie = groundEventXY(ev.x2, ev.z2);
                    battleSfx.impact(ie.x, ie.y, true);
                    bursts.push({ x: ev.x2, z: ev.z2, h: 1.05, ttl: 0.12, max: 0.12, size: 1.2 });
                  }
                } else if (ev.kind === "plasma-lance") {
                  battleSfx.shot("plasma", g.x, g.y);
                  tracers.push({
                    x1: ev.x1, z1: ev.z1, h1: 2.3,
                    x2: ev.x2, z2: ev.z2, h2: 1.05,
                    ttl: 0.14, max: 0.14, color: "165,243,252",
                  });
                  if (ev.dmg > 0) {
                    const ie = groundEventXY(ev.x2, ev.z2);
                    battleSfx.impact(ie.x, ie.y, true);
                    bursts.push({ x: ev.x2, z: ev.z2, h: 1.05, ttl: 0.15, max: 0.15, size: 1.7 });
                  }
                } else {
                  const dist = Math.hypot(ev.x2 - ev.x1, ev.z2 - ev.z1);
                  const ft = Math.min(1.6, Math.max(0.3, dist / ORDNANCE_MEAN_SPEED_MPS));
                  if (ev.kind === "rocket-turret") {
                    battleSfx.shot("bank", g.x, g.y);
                    shells.push({ x1: ev.x1, z1: ev.z1, x2: ev.x2, z2: ev.z2, at: fight.t + ft, dur: ft, streakId: null });
                  } else {
                    battleSfx.shot("trebuchet", g.x, g.y);
                    const streakId = battleSfx.streakStart(g.x, g.y, dist > 120);
                    shells.push({ x1: ev.x1, z1: ev.z1, x2: ev.x2, z2: ev.z2, at: fight.t + ft, dur: ft, streakId });
                  }
                }
              } else if (ev.type === "beam") {
                // THE BEAM TURRET (Nov 23 2026): a held ray, not a
                // shot — the event lands every step the burn holds,
                // so the tracer refreshes frame to frame and reads
                // as what it is: continuous light from the lens to
                // the target, brightening in step with the ramp
                // (the tracer's width rides the hold's age). The
                // lock's first tick speaks in the beam family's
                // seated voice; a held ray does not re-speak.
                const g = groundEventXY(ev.x1, ev.z1);
                if (ev.holdS < 0.05) {
                  battleSfx.shot("plasma", g.x, g.y);
                  const ie = groundEventXY(ev.x2, ev.z2);
                  battleSfx.impact(ie.x, ie.y, true);
                  bursts.push({ x: ev.x2, z: ev.z2, h: 1.05, ttl: 0.15, max: 0.15, size: 1.7 });
                }
                tracers.push({
                  x1: ev.x1, z1: ev.z1, h1: 2.3,
                  x2: ev.x2, z2: ev.z2, h2: 1.05,
                  ttl: 0.14, max: 0.14, color: "190,242,255",
                });
              } else if (ev.type === "silent") {
                sayOptics(
                  t("ground.optics.silentMsg", "The {name} stood silent — its depot ran dry before the shot.", {
                    name: TURRETS[ev.kind]?.name ?? ev.kind,
                  }),
                );
                const dryGun =
                  auto.turrets.find((x) => x.id === ev.turretId) ??
                  (auto.flak ?? []).find((x) => x.id === ev.turretId) ??
                  (auto.beams ?? []).find((x) => x.id === ev.turretId);
                noteFeedDry(dryGun?.bunkerId);
              }
            }
          }
        }
        // Phase + HUD ride to React only when they actually change.
        if (fight.phase !== prevPhase) {
          prevPhase = fight.phase;
          setPhase(fight.phase);
          if (fight.phase === "fallen") fallenAt = performance.now();
        }
        const alive = aliveCount(fight);
        if (Math.abs(fight.heroHp01 - hudMirror.hp) > 0.004 || alive !== hudMirror.alive) {
          hudMirror.hp = fight.heroHp01;
          hudMirror.alive = alive;
          setHud({ hp: fight.heroHp01, alive });
        }
        // THE FALL: a beat on the ground — then the eject to the Helm,
        // carrying the down-report to the wide view.
        if (fight.phase === "fallen" && fallenAt > 0 && !ejected && performance.now() - fallenAt > 1600) {
          ejected = true;
          // PRESENCE: the Fall takes the body off the field — the
          // stand clears with the eject (the down-report flow owns
          // the body now; drop-back-in starts at the door).
          presenceLeftRef.current = true;
          exitRef.current({ kind: "down", fall: fight.fall ?? null });
        }
        // The fallen camera sinks with the body (first person) — to
        // the ground it fell on, not to the flat datum.
        if (fight.phase === "fallen" && fallenAt > 0 && camModeRef.current === "first") {
          const k = Math.min(1, (performance.now() - fallenAt) / 500);
          cam.height = cam.height * (1 - k) + (terrain.at(pose.x, pose.z) + 0.45) * k;
        }
      }

      // ---------- boundary contacts → ripples + the ward ------------
      // The clamp seam reported into frameContacts all frame (hero
      // from stepBody, Chorus from stepFight). A body HELD against
      // the edge re-reports every frame — the ripple throttles to a
      // breathing ~2/s per spot instead of strobing, and the hero's
      // own ward-thud follows the same mercy.
      for (const c of frameContacts) {
        const nowC = performance.now();
        if (nowC - lastRippleAt > 420 || Math.hypot(c.x - lastRippleX, c.z - lastRippleZ) > 4) {
          lastRippleAt = nowC;
          lastRippleX = c.x;
          lastRippleZ = c.z;
          ripples.push({ x: c.x, z: c.z, ttl: 0.95, max: 0.95 });
          if (ripples.length > 10) ripples.splice(0, ripples.length - 10);
          contactCount++;
          lastContact = { kind: c.kind, x: c.x, z: c.z };
        }
        if (c.kind === "hero" && nowC - lastWardAt > 480) {
          lastWardAt = nowC;
          wardPlays++;
          sound.ward();
        }
      }
      frameContacts.length = 0;

      // OPEN BORDERS (Nov 9 2026): the height window follows the body
      // — one focus call per frame, before any column reads it, so the
      // painted land under a roaming hero is the judge's true land,
      // never the tile edge's frozen values.
      terrain.focus?.(pose.x, pose.z);

      // ---------- STAGE 2: the GPU frame opens ---------------------
      // On the new engine the GPU scene paints the standing world:
      // begin its frame, hand it the boxes, then run ONLY the
      // wall-ray scaffolding (depth[] + wall spans stay truthful for
      // every classic gate downstream — figure stripes are gone, but
      // the optics, doors, fields and picking still read them) and
      // clear the overlay buffer for the post-figure paints. The
      // per-pixel fills and the putImageData are Classic's alone.
      const gpuNow = gpuState === "on" ? gpu : null;
      const gpuOn = gpuNow !== null;
      if (gpuNow) {
        ensureOverlayDom();
        try {
          gpuNow.beginFrame(W, H, {
            camX: cam.x, camZ: cam.z, camH: cam.height,
            sinYaw: sinY, cosYaw: cosY,
            proj, cx: cxB, hy, spaceMix, tsMs: ts,
          });
          gpuNow.setBoxes(scene.boxes.map((box) => ({ box, texIndex: box.tex })));
        } catch {
          latchGpu();
        }
        if (gpuState === "on") {
          // THE WALL-RAY SCAFFOLD: the column loop's own slab test,
          // run for its side effects only.
          for (let c = 0; c < W; c++) {
            const off = (c - cxB) / proj;
            const ang = cam.yaw + Math.atan(off);
            const dx = Math.sin(ang);
            const dz = Math.cos(ang);
            const cosOff = Math.cos(Math.atan(off));
            let bestT = Infinity;
            let bestH = 0;
            let bestBox: GroundBox | null = null;
            for (let bi = 0; bi < scene.boxes.length; bi++) {
              const b = scene.boxes[bi];
              if (b.kind === "turret") continue;
              const ocx = cam.x - b.cx;
              const ocz = cam.z - b.cz;
              let t0 = -Infinity;
              let t1 = Infinity;
              if (Math.abs(dx) < 1e-9) {
                if (ocx < -b.hw || ocx > b.hw) continue;
              } else {
                const inv = 1 / dx;
                let ta = (-b.hw - ocx) * inv;
                let tb = (b.hw - ocx) * inv;
                if (ta > tb) { const q = ta; ta = tb; tb = q; }
                if (ta > t0) t0 = ta;
                if (tb < t1) t1 = tb;
              }
              if (Math.abs(dz) < 1e-9) {
                if (ocz < -b.hd || ocz > b.hd) continue;
              } else {
                const inv = 1 / dz;
                let ta = (-b.hd - ocz) * inv;
                let tb = (b.hd - ocz) * inv;
                if (ta > tb) { const q = ta; ta = tb; tb = q; }
                if (ta > t0) t0 = ta;
                if (tb < t1) t1 = tb;
              }
              if (t1 < Math.max(t0, 0) || t0 <= 0.05) continue;
              if (t0 < bestT) {
                bestT = t0;
                bestH = b.height;
                bestBox = b;
              }
            }
            const perp = bestT === Infinity ? Infinity : bestT * cosOff;
            depth[c] = perp;
            let wallTop = 0;
            let wallBot = 0;
            if (bestBox && perp < FAR + 60) {
              const baseH = terrain.at(bestBox.cx, bestBox.cz);
              wallTop = Math.floor(hy - ((baseH + bestH - cam.height) * proj) / perp);
              wallBot = Math.ceil(hy + ((cam.height - baseH) * proj) / perp);
            }
            wallSpanTop[c] = wallTop;
            wallSpanBot[c] = wallBot;
          }
          bufCtx.clearRect(0, 0, W, H);
        }
      }

      if (!gpuOn) {
      // fog (the ashen haze) as packed channels
      const FOG_R = 44, FOG_G = 35, FOG_B = 29;

      // Terrain profile scratch (topography): marched per column over
      // the height sampler — reused buffers, no per-frame allocation.
      const profP = new Float32Array(24); // perp distance per sample
      const profH = new Float32Array(24); // ground height per sample
      const profS = new Float32Array(24); // hillshade per sample

      // per-column scaffolding
      for (let c = 0; c < W; c++) {
        const off = (c - cxB) / proj;
        const ang = cam.yaw + Math.atan(off);
        const dx = Math.sin(ang);
        const dz = Math.cos(ang);
        const cosOff = Math.cos(Math.atan(off));
        // --- wall ray (slab test against every solid) ---
        let bestT = Infinity;
        let bestTex = -1;
        let bestU = 0;
        let bestShade = 1;
        let bestH = 0;
        let bestBox: GroundBox | null = null;
        let bestDoor = false; // the hit face is the bunker's shore (door) face
        for (let bi = 0; bi < scene.boxes.length; bi++) {
          const b = scene.boxes[bi];
          // TURRETS DO NOT PAINT HERE (turret ground presentation,
          // Nov 2 2026): an emplaced turret is not a wall — it stands
          // on the figure seam as its approved cutout on a mount (see
          // drawTurretFigure below), so the ray walks past its box to
          // whatever stands behind it, and the box writes no depth:
          // the machine's own stripes are depth-tested against real
          // walls, and bodies pass in front of and behind it by the
          // figure pass's distance order. The box itself is untouched
          // in the model — movement, the camera, the fight and the
          // optics seats still collide and target on it exactly as
          // before; only its painted face is retired.
          if (b.kind === "turret") continue;
          const ocx = cam.x - b.cx;
          const ocz = cam.z - b.cz;
          let t0 = -Infinity;
          let t1 = Infinity;
          let axis = 0;
          if (Math.abs(dx) < 1e-9) {
            if (ocx < -b.hw || ocx > b.hw) continue;
          } else {
            const inv = 1 / dx;
            let ta = (-b.hw - ocx) * inv;
            let tb = (b.hw - ocx) * inv;
            if (ta > tb) { const q = ta; ta = tb; tb = q; }
            if (ta > t0) { t0 = ta; axis = 1; }
            if (tb < t1) t1 = tb;
          }
          if (Math.abs(dz) < 1e-9) {
            if (ocz < -b.hd || ocz > b.hd) continue;
          } else {
            const inv = 1 / dz;
            let ta = (-b.hd - ocz) * inv;
            let tb = (b.hd - ocz) * inv;
            if (ta > tb) { const q = ta; ta = tb; tb = q; }
            if (ta > t0) { t0 = ta; axis = 2; }
            if (tb < t1) t1 = tb;
          }
          if (t1 < Math.max(t0, 0) || t0 <= 0.05) continue;
          if (t0 < bestT) {
            bestT = t0;
            bestTex = b.tex;
            bestH = b.height;
            bestBox = b;
            // The door face: the bunker's −z face (doorZ = cz − hd —
            // the dressing, the worn path and the fight scorch all
            // live on that face). A ray traveling +z enters through it.
            // The command center's shore face is a door face too —
            // THE door, wider and taller than any bunker's.
            bestDoor = (b.kind === "bunker" || b.kind === "command") && axis === 2 && dz > 0;
            const hx = cam.x + dx * t0;
            const hz = cam.z + dz * t0;
            bestU = axis === 1 ? (hz - (b.cz - b.hd)) / (2 * b.hd) : (hx - (b.cx - b.hw)) / (2 * b.hw);
            bestShade = axis === 1 ? 0.78 : 1;
          }
        }
        const perp = bestT === Infinity ? Infinity : bestT * cosOff;
        depth[c] = perp;
        // --- THE LAND in this column: march the height profile along
        // the ray (geometric steps out to FAR). The floor below tints
        // by it; where the land rises above the eye line, its highest
        // projection becomes a silhouette over the sky band. ---
        let profN = 0;
        let silTop = Infinity;
        let silPerp = Infinity;
        let silX = 0;
        let silZ = 0;
        let silShade = 0;
        // The profile sample that raised the silhouette — the face
        // fill below walks the profile down from this crest (hud
        // fix, item 1: the face wears the land, per row).
        let silIdx = -1;
        {
          let d = 3;
          while (profN < 24 && d < FAR + 90) {
            const wxp = cam.x + dx * d;
            const wzp = cam.z + dz * d;
            const hh = terrain.at(wxp, wzp);
            const pp = Math.max(0.5, d * cosOff);
            profP[profN] = pp;
            profH[profN] = hh;
            profS[profN] = terrain.shade(wxp, wzp);
            const yTop = hy + ((cam.height - hh) * proj) / pp;
            if (yTop < silTop) {
              silTop = yTop;
              silPerp = pp;
              silX = wxp;
              silZ = wzp;
              silShade = profS[profN];
              silIdx = profN;
            }
            profN++;
            d *= 1.45;
          }
        }
        // --- column spans ---
        const ridgeIdx = ((Math.round(((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 1024) % 1024);
        // The ridge is the world's rim at eye level; from orbit
        // there is no rim — the band sinks out of the sky as she
        // climbs (spaceMix), until only stars stand above the world.
        const ridgeTopY = hy - ridge[ridgeIdx] * H * 0.36 * (1 - spaceMix) + spaceMix * H;
        let wallTop = 0;
        let wallBot = 0;
        let texU: (typeof wallTex)[number] | null = null;
        let tx = 0;
        // The DOOR, when this column crosses it: centered on the
        // shore face, 2.7 m wide, lit — sampled from its own bake.
        let doorTexU: (typeof wallTex)[number] | null = null;
        let doorTx = 0;
        let doorHm = 0;
        // Kit under construction: finished machine below the growth
        // line, scaffold above it (the buildProgress seam).
        let buildTexU: (typeof wallTex)[number] | null = null;
        let buildP = -1;
        let buildTx = 0;
        if (bestTex >= 0 && perp < FAR + 60) {
          texU = wallTex[bestTex];
          tx = Math.min(texU.size - 1, Math.max(0, Math.floor(bestU * texU.size)));
          // The wall stands ON the land: its base is the terrain at
          // its center, its top that ground + its height — both read
          // against the camera's absolute height.
          const baseH = bestBox ? terrain.at(bestBox.cx, bestBox.cz) : 0;
          wallTop = Math.floor(hy - ((baseH + bestH - cam.height) * proj) / perp);
          wallBot = Math.ceil(hy + ((cam.height - baseH) * proj) / perp);
          if (bestDoor && bestBox) {
            const faceW = 2 * bestBox.hw;
            const isCmd = bestBox.kind === "command";
            const doorW = Math.min(isCmd ? 3.2 : 2.7, faceW * 0.8);
            const uM = bestU * faceW;
            if (uM > (faceW - doorW) / 2 && uM < (faceW + doorW) / 2) {
              doorTexU = wallTex[isCmd ? TEX.commandDoor : doorTexFor(bestBox.tex)];
              doorHm = isCmd ? Math.min(3.3, bestBox.height * 0.78) : Math.min(2.9, bestBox.height * 0.88);
              doorTx = Math.min(doorTexU.size - 1, Math.max(0, Math.floor(((uM - (faceW - doorW) / 2) / doorW) * doorTexU.size)));
            }
          }
          if (bestBox && bestBox.kind === "turret" && bestBox.buildProgress !== undefined && bestBox.buildProgress < 1) {
            buildP = bestBox.buildProgress;
            buildTexU = wallTex[TEX.construction];
            buildTx = Math.min(buildTexU.size - 1, Math.max(0, Math.floor(bestU * buildTexU.size)));
          }
        }
        // Record the span beside the depth for the figure pass —
        // every column, hit or not (no hit leaves 0/0 = covers
        // nothing), so the arrays never carry a stale span.
        wallSpanTop[c] = wallTop;
        wallSpanBot[c] = wallBot;
        const ragEdge = buildP >= 0 ? (latticeHash(c, 7, 55) - 0.5) * 0.07 : 0;
        // The sky column: this ray's azimuth into the painted band
        // (bilinear across the wrap; the glow sector, cloud decks
        // and sister world are baked into the paint — bakeSkyBand).
        const skyFu = ((((ang / (Math.PI * 2)) % 1) + 1) % 1) * skyU.w - 0.5;
        let skyX0 = Math.floor(skyFu);
        const skyFx = skyFu - skyX0;
        skyX0 = ((skyX0 % skyU.w) + skyU.w) % skyU.w;
        const skyX1 = (skyX0 + 1) % skyU.w;
        // --- fill the column: sky/ridge above the horizon, floor
        // below it; the wall pass right after overwrites its span ---
        // The floor's march cursor: rows run far → near as y grows.
        let profIdx = profN - 1;
        for (let y = 0; y < H; y++) {
          const i = y * W + c;
          if (y < hy) {
            if (y >= ridgeTopY) {
              // ridge silhouette; the top rows carry an ember rim
              px[i] = y < ridgeTopY + 2 ? (255 << 24) | (48 << 16) | (74 << 8) | 107 : (255 << 24) | (14 << 16) | (18 << 8) | 23;
            } else {
              // The painted sky — elevation runs the full strip
              // (zenith row 0 → horizon row h-1) across the sky span
              // above the horizon line. Sampling: bilinear across
              // the azimuth (the glow sector and the sister world
              // need it), nearest down the elevation — the band's
              // vertical features span dozens of rows, so the row
              // pick never bands, and the sky stays cheap.
              const sv = hy > 1 ? (y / hy) * (skyU.h - 1) : 0;
              const skyRow = Math.min(skyU.h - 1, Math.max(0, Math.round(sv))) * skyU.w;
              const sA = skyU.u[skyRow + skyX0];
              const sB = skyU.u[skyRow + skyX1];
              let r = (sA & 255) * (1 - skyFx) + (sB & 255) * skyFx;
              let g = ((sA >> 8) & 255) * (1 - skyFx) + ((sB >> 8) & 255) * skyFx;
              let bch = ((sA >> 16) & 255) * (1 - skyFx) + ((sB >> 16) & 255) * skyFx;
              if (spaceMix > 0) {
                // THE THINNING (Phase 1): the same azimuth/elevation
                // tap in the space band, mixed in by altitude — the
                // dusk melts to stars as she climbs, one frame at a
                // time, never a cut.
                const pA = spaceU.u[skyRow + skyX0];
                const pB = spaceU.u[skyRow + skyX1];
                const pr = (pA & 255) * (1 - skyFx) + (pB & 255) * skyFx;
                // EVERY channel of BOTH taps is masked: the packed
                // word carries alpha (255) above blue, and an
                // unmasked (pB >> 8) / (pB >> 16) bleeds it into the
                // green/blue terms — the wrap at pack time painted
                // the whole orbit sky as neon vertical striping
                // (convicted by frame bisection, Nov 8 2026: the
                // silhouette, wall and figure passes were each
                // exonerated in turn; forcing spaceMix to 0 cleared
                // the sky, and the red tap — the one masked tap —
                // was the one true channel in the striped frames).
                const pg = ((pA >> 8) & 255) * (1 - skyFx) + ((pB >> 8) & 255) * skyFx;
                const pb = ((pA >> 16) & 255) * (1 - skyFx) + ((pB >> 16) & 255) * skyFx;
                r = r * (1 - spaceMix) + pr * spaceMix;
                g = g * (1 - spaceMix) + pg * spaceMix;
                bch = bch * (1 - spaceMix) + pb * spaceMix;
              }
              px[i] = (255 << 24) | ((bch & 255) << 16) | ((g & 255) << 8) | (r & 255);
            }
          } else {
            // floor — the ART PASS: three painterly materials at
            // world-meter scale, blended by the floor map's weights
            // (bilinear — blends melt, never step), the worn path
            // pale underfoot, debris speckled through the aprons,
            // ember veins breathing on a wind phase.
            const rowPerp = (cam.height * proj) / Math.max(1, y - hy);
            const along = rowPerp / cosOff;
            const wx = cam.x + dx * along;
            const wz = cam.z + dz * along;
            const fmD = floorMap.data;
            const fmW = floorMap.w;
            const gx = (wx + FIELD_W / 2) * floorMap.scale - 0.5;
            const gz = (wz + FIELD_D / 2) * floorMap.scale - 0.5;
            // OPEN BORDERS (Nov 9 2026): past the baked apron map the
            // weights below would clamp to the map's edge texels and
            // stretch the settled aprons to the horizon. Outside the
            // bake the country is WILD — plain ash, no path, no
            // debris (the materials are world-meter tiles and paint
            // on forever; only the apron weights end at the bake).
            const outsideBake = gx < 0 || gz < 0 || gx > fmW - 1 || gz > floorMap.h - 1;
            let ix = Math.floor(gx);
            let iz = Math.floor(gz);
            const fx = gx - ix;
            const fz = gz - iz;
            ix = ix < 0 ? 0 : ix > fmW - 2 ? fmW - 2 : ix;
            iz = iz < 0 ? 0 : iz > floorMap.h - 2 ? floorMap.h - 2 : iz;
            const o00 = (iz * fmW + ix) * 4;
            const o10 = o00 + 4;
            const o01 = o00 + fmW * 4;
            const o11 = o01 + 4;
            let wB = ((fmD[o00] * (1 - fx) + fmD[o10] * fx) * (1 - fz) + (fmD[o01] * (1 - fx) + fmD[o11] * fx) * fz) / 255;
            let wS = ((fmD[o00 + 1] * (1 - fx) + fmD[o10 + 1] * fx) * (1 - fz) + (fmD[o01 + 1] * (1 - fx) + fmD[o11 + 1] * fx) * fz) / 255;
            const nxi = Math.min(fmW - 1, Math.max(0, Math.round(gx)));
            const nzi = Math.min(floorMap.h - 1, Math.max(0, Math.round(gz)));
            const no = (nzi * fmW + nxi) * 4;
            let pathW = fmD[no + 2] / 255;
            let debrisW = fmD[no + 3] / 255;
            if (outsideBake) { wB = 0; wS = 0; pathW = 0; debrisW = 0; }
            let r = 0;
            let g = 0;
            let b = 0;
            const wA = Math.max(0, 1 - wB - wS);
            // Sampling budget follows the eye: bilinear (4 taps)
            // only in the near field (< 24 m), where a texel spans
            // screen area and nearest sampling reads as blocks;
            // beyond it a buffer pixel covers whole texels and the
            // single nearest tap — the original sampling — is
            // indistinguishable and costs a quarter as much. The
            // switch is per row (rowPerp depends only on y).
            const nearField = rowPerp < 24;
            if (wA > 0.03) {
              const fxA = wx * (256 / ASH_TILE_M) - 0.5;
              const fzA = wz * (256 / ASH_TILE_M) - 0.5;
              varyTile(fxA, fzA, 811);
              const jA = varyOut[2];
              if (nearField) {
                sampleTileB(ashU, wrap256(varyOut[0]), wrap256(varyOut[1]));
                r += smp[0] * wA * jA;
                g += smp[1] * wA * jA;
                b += smp[2] * wA * jA;
              } else {
                const p = ashU.u[(wrap256(varyOut[1]) | 0) * 256 + (wrap256(varyOut[0]) | 0)];
                r += (p & 255) * wA * jA;
                g += ((p >> 8) & 255) * wA * jA;
                b += ((p >> 16) & 255) * wA * jA;
              }
            }
            if (wB > 0.03) {
              const fxB = wx * (256 / BASALT_TILE_M) - 0.5;
              const fzB = wz * (256 / BASALT_TILE_M) - 0.5;
              varyTile(fxB, fzB, 821);
              const jB = varyOut[2];
              if (nearField) {
                sampleTileB(basaltU, wrap256(varyOut[0]), wrap256(varyOut[1]));
                r += smp[0] * wB * jB;
                g += smp[1] * wB * jB;
                b += smp[2] * wB * jB;
              } else {
                const p = basaltU.u[(wrap256(varyOut[1]) | 0) * 256 + (wrap256(varyOut[0]) | 0)];
                r += (p & 255) * wB * jB;
                g += ((p >> 8) & 255) * wB * jB;
                b += ((p >> 16) & 255) * wB * jB;
              }
            }
            if (wS > 0.03) {
              varyTile(wx * (256 / SCORCH_TILE_M) - 0.5, wz * (256 / SCORCH_TILE_M) - 0.5, 831);
              const sfx = wrap256(varyOut[0]);
              const sfz = wrap256(varyOut[1]);
              const jS = varyOut[2];
              let sr = 0;
              let sg = 0;
              let sb = 0;
              let mTx = 0;
              let mTz = 0;
              if (nearField) {
                sampleTileB(scorchU, sfx, sfz);
                sr = smp[0] * wS * jS;
                sg = smp[1] * wS * jS;
                sb = smp[2] * wS * jS;
                mTx = Math.round(sfx) % 256;
                mTz = Math.round(sfz) % 256;
              } else {
                mTx = sfx | 0;
                mTz = sfz | 0;
                const p = scorchU.u[mTz * 256 + mTx];
                sr = (p & 255) * wS * jS;
                sg = ((p >> 8) & 255) * wS * jS;
                sb = ((p >> 16) & 255) * wS * jS;
              }
              // Ember veins breathe — a pulse that travels with the
              // wind (spatial phase), never a uniform blink. The mask
              // reads the texel the color came from (nearest in the
              // far field, nearest-to-sample near).
              if (scorchU.raw[(mTz * 256 + mTx) * 4 + 3] === 255) {
                const breathe = 0.84 + 0.34 * (0.5 + 0.5 * Math.sin(ts / 1000 * 2.3 + wx * 0.45 + wz * 0.35));
                sr *= breathe;
                sg *= breathe;
              }
              r += sr;
              g += sg;
              b += sb;
            }
            // NEAR-FIELD DETAIL (re-pass): boot-level grain from the
            // detail tile, multiplied in only inside ~18 m and gone
            // beyond it — near ground gains the micro-texture that
            // kills the blocky read, the far field never pays. The
            // grain samples NEAREST on purpose (it IS high-frequency
            // noise; smoothing it would defeat it) — one tap. The
            // worn path is polished by boots: detail fades on it.
            if (rowPerp < 18) {
              const dTx = wrap256(Math.floor(wx * (256 / DETAIL_TILE_M)));
              const dTz = wrap256(Math.floor(wz * (256 / DETAIL_TILE_M)));
              const dv = (detailU.u[dTz * 256 + dTx] & 255) / 255;
              const dfr = 1 - rowPerp / 18;
              const dfade = dfr * dfr * (1 - pathW * 0.75);
              const dm = 1 + (dv - 0.5) * 0.62 * dfade;
              r *= dm;
              g *= dm;
              b *= dm;
            }
            if (pathW > 0.02) {
              const k = pathW * 0.4;
              r = r * (1 - k) + 148 * k;
              g = g * (1 - k) + 134 * k;
              b = b * (1 - k) + 114 * k;
            }
            if (debrisW > 0.04) {
              const dh = latticeHash(Math.floor(wx * 2.6), Math.floor(wz * 2.6), 77);
              if (dh < debrisW * 0.55) {
                r *= 0.55;
                g *= 0.55;
                b *= 0.58;
              } else if (dh > 0.986) {
                r *= 1.3;
                g *= 1.28;
                b *= 1.24;
              }
            }
            // THE TRUE BARRIER's etch STOOD HERE (owner law, Oct 26
            // 2026; moved to the world's rim Nov 9 2026). THE WORLD
            // WRAPS (owner ruling, Nov 10 2026): there is no edge left
            // to etch — the wrap line is ordinary ground you cross
            // onto the world's other side, and painting a scorched
            // seam on it would lie about a barrier that does not
            // exist. seamGlow stands at 0, permanently.
            const seamGlow = 0;
            // THE LAND'S LIGHT (topography): the marched profile tints
            // the floor — hillshade from the land's own gradient, a
            // whisper of 2 m contour, a pale lift as the ground climbs.
            // The flat art stays; the LIGHT tells the truth about the
            // shape, the way the satellite's bake sells its hills.
            while (profIdx > 0 && profP[profIdx - 1] > rowPerp) profIdx--;
            let hT = profH[profIdx];
            let sT = profS[profIdx];
            if (profIdx > 0) {
              const span = profP[profIdx] - profP[profIdx - 1];
              const tt = span > 1e-6
                ? Math.min(1, Math.max(0, (rowPerp - profP[profIdx - 1]) / span))
                : 0;
              hT = profH[profIdx - 1] + (profH[profIdx] - profH[profIdx - 1]) * tt;
              sT = profS[profIdx - 1] + (profS[profIdx] - profS[profIdx - 1]) * tt;
            }
            const contourF = Math.abs(hT / 2 - Math.round(hT / 2));
            const contour = Math.max(0, 1 - contourF * 5) * 0.09;
            const tMul = (1 + sT * 0.9) * (1 - contour);
            r *= tMul;
            g *= tMul;
            b *= tMul;
            const altK = Math.min(1, Math.max(0, hT / 12)) * 0.1;
            r += (208 - r) * altK;
            g += (196 - g) * altK;
            b += (168 - b) * altK;
            // a whisper of distance shade under the haze
            const dshade = 1 / (1 + rowPerp * 0.0021);
            r *= dshade;
            g *= dshade;
            b *= dshade;
            const fog = Math.min(1, rowPerp / FAR);
            if (fog > 0.02) {
              r = r * (1 - fog) + FOG_R * fog;
              g = g * (1 - fog) + FOG_G * fog;
              b = b * (1 - fog) + FOG_B * fog;
            }
            if (spaceMix > 0) {
              // THE WORLD FROM ABOVE (Phase 1): the air thins with
              // the climb — the ground's own colors sink toward the
              // deep blue-black of a world seen from orbit, while
              // its lit features (the seam's heart is added after
              // this, and keeps its share) still read. At spaceMix 1
              // the floor is the planet below: dark, far, hers.
              const dk = spaceMix * 0.62;
              r = r * (1 - dk) + 10 * dk;
              g = g * (1 - dk) + 13 * dk;
              b = b * (1 - dk) + 30 * dk;
            }
            if (seamGlow > 0) {
              // The seam is LIT, not painted: its ember heart keeps a
              // share of its light through the haze, so the line still
              // reads far down the field.
              const lift = seamGlow * (1 - fog * 0.55);
              r += 255 * lift;
              g += 106 * lift;
              b += 28 * lift;
            }
            if (r > 255) r = 255;
            if (g > 255) g = 255;
            if (b > 255) b = 255;
            px[i] = (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
          }
        }
        // --- wall pass for this column (overwrites sky/floor) ---
        if (texU && perp < FAR + 60) {
          const spanTop = Math.max(0, wallTop);
          const spanBot = Math.min(H, wallBot);
          const fullH = Math.max(1, wallBot - wallTop);
          const fog = Math.min(1, perp / FAR);
          for (let y = spanTop; y < spanBot; y++) {
            const v = (y - wallTop) / fullH;
            const hf = 1 - v; // height fraction off the ground
            // Which skin this row wears: the door inside its frame,
            // scaffold above a growing turret's line, plating else.
            let sample = texU;
            let sx2 = tx;
            let sy2 = Math.min(texU.size - 1, Math.max(0, Math.floor(v * texU.size)));
            if (doorTexU && hf * bestH < doorHm) {
              sample = doorTexU;
              sx2 = doorTx;
              sy2 = Math.min(doorTexU.size - 1, Math.max(0, Math.floor((1 - (hf * bestH) / doorHm) * doorTexU.size)));
            } else if (buildTexU && hf > buildP + ragEdge) {
              sample = buildTexU;
              sx2 = buildTx;
              sy2 = Math.min(buildTexU.size - 1, Math.max(0, Math.floor(v * buildTexU.size)));
            }
            let p = sample.u[sy2 * sample.size + sx2];
            let r = (p & 255) * bestShade;
            let g = ((p >> 8) & 255) * bestShade;
            let b = ((p >> 16) & 255) * bestShade;
            // The weld seam where scaffold meets machine — it
            // sparkles as the frame eats upward.
            if (buildTexU && Math.abs(hf - buildP) < 0.016 && latticeHash(tx, y, 56) > 0.5) {
              r = Math.min(255, r + 130);
              g = Math.min(255, g + 90);
              b = Math.min(255, b + 24);
            }
            if (v > 0.86) { const k = 1 - (v - 0.86) * 2.4; r *= k; g *= k; b *= k; } // ground-line AO
            if (fog > 0.02) {
              r = r * (1 - fog) + FOG_R * fog;
              g = g * (1 - fog) + FOG_G * fog;
              b = b * (1 - fog) + FOG_B * fog;
            }
            px[y * W + c] = (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
          }
        }
        // --- terrain silhouette: land that rises above the eye line,
        // nearer than any wall in this column, overwrites the sky
        // band down to the horizon — finished with the floor's own
        // light so a crest reads as GROUND. ---
        // THE FACE WEARS THE LAND (hud fix, Nov 22 2026 — item 1,
        // the black slab): this span used to be filled with ONE
        // texel sampled at the crest, flat down the whole column —
        // a steep hill face read as a tall black rectangle with no
        // art, dead ahead of the home spawn (the rear-center hill).
        // The face now samples the land PER ROW: each row finds its
        // own point on the marched profile (position, height and
        // hillshade interpolated between the profile samples),
        // takes the ash there — varied per tile cell like the floor
        // — and where the face runs steep, the basalt rock, sampled
        // by (distance along the ray, height) so its strata ride
        // the face instead of stretching down it. The crest-only
        // fill remains as the fallback for a crest raised by the
        // very first profile sample (no segment to walk).
        if (silTop < hy && silPerp < perp) {
          const yA = Math.max(0, Math.ceil(silTop));
          const yB = Math.min(H, Math.floor(hy));
          if (yB > yA && silIdx > 0) {
            let seg = silIdx;
            for (let y = yA; y < yB; y++) {
              const hRow = cam.height - ((y - hy) * silPerp) / proj;
              while (seg > 1 && profH[seg - 1] > hRow) seg--;
              const h0 = profH[seg - 1];
              const h1 = profH[seg];
              const tt = h1 !== h0 ? Math.min(1, Math.max(0, (hRow - h0) / (h1 - h0))) : 0;
              const pRow = profP[seg - 1] + (profP[seg] - profP[seg - 1]) * tt;
              const sRow = profS[seg - 1] + (profS[seg] - profS[seg - 1]) * tt;
              const alongRow = pRow / cosOff;
              const wxr = cam.x + dx * alongRow;
              const wzr = cam.z + dz * alongRow;
              varyTile(wxr * (256 / ASH_TILE_M) - 0.5, wzr * (256 / ASH_TILE_M) - 0.5, 811);
              sampleTileB(ashU, wrap256(varyOut[0]), wrap256(varyOut[1]));
              let r = smp[0] * varyOut[2];
              let g = smp[1] * varyOut[2];
              let b = smp[2] * varyOut[2];
              const slope = Math.abs(h1 - h0) / Math.max(0.001, profP[seg] - profP[seg - 1]);
              const steepK = Math.min(1, Math.max(0, (slope - 0.5) / 0.6));
              if (steepK > 0.03) {
                const bu = wrap256(pRow * (256 / BASALT_TILE_M));
                const bv = wrap256(hRow * (256 / BASALT_TILE_M));
                const pb = basaltU.u[(bv | 0) * 256 + (bu | 0)];
                r = r * (1 - steepK) + (pb & 255) * steepK;
                g = g * (1 - steepK) + ((pb >> 8) & 255) * steepK;
                b = b * (1 - steepK) + ((pb >> 16) & 255) * steepK;
              }
              const light = (1 + sRow * 0.9) * 0.94;
              r *= light;
              g *= light;
              b *= light;
              const dsh = 1 / (1 + pRow * 0.0021);
              r *= dsh;
              g *= dsh;
              b *= dsh;
              const fogS = Math.min(1, pRow / FAR);
              if (fogS > 0.02) {
                r = r * (1 - fogS) + FOG_R * fogS;
                g = g * (1 - fogS) + FOG_G * fogS;
                b = b * (1 - fogS) + FOG_B * fogS;
              }
              px[y * W + c] = (255 << 24)
                | ((Math.min(255, Math.max(0, b)) & 255) << 16)
                | ((Math.min(255, Math.max(0, g)) & 255) << 8)
                | (Math.min(255, Math.max(0, r)) & 255);
            }
          } else if (yB > yA) {
            const fxS = silX * (256 / ASH_TILE_M) - 0.5;
            const fzS = silZ * (256 / ASH_TILE_M) - 0.5;
            const p = ashU.u[(wrap256(fzS) | 0) * 256 + (wrap256(fxS) | 0)];
            const light = (1 + silShade * 0.9) * 0.94;
            let r = (p & 255) * light;
            let g = ((p >> 8) & 255) * light;
            let b = ((p >> 16) & 255) * light;
            const dsh = 1 / (1 + silPerp * 0.0021);
            r *= dsh;
            g *= dsh;
            b *= dsh;
            const fogS = Math.min(1, silPerp / FAR);
            if (fogS > 0.02) {
              r = r * (1 - fogS) + FOG_R * fogS;
              g = g * (1 - fogS) + FOG_G * fogS;
              b = b * (1 - fogS) + FOG_B * fogS;
            }
            const packed = (255 << 24)
              | ((Math.min(255, Math.max(0, b)) & 255) << 16)
              | ((Math.min(255, Math.max(0, g)) & 255) << 8)
              | (Math.min(255, Math.max(0, r)) & 255);
            for (let y = yA; y < yB; y++) px[y * W + c] = packed;
          }
        }
      }

      bufCtx.putImageData(img, 0, 0);
      }

      // ---------- STAGE 2: GPU capture helpers ---------------------
      // The figure family's second hand: where the classic path
      // paints into the buffer, the GPU path submits the same shapes
      // to the scene (gpu-ground.ts) — same projections, same sizes,
      // with the depth buffer doing the stripes' work.
      const gpuEllipseQuad = (cx: number, cy: number, rx: number, ry: number, tint: number, alpha: number, dp: number) => {
        gpuNow?.quad({
          tex: gpuEllipseCanvas,
          pts: [cx - rx, cy - ry, cx + rx, cy - ry, cx + rx, cy + ry, cx - rx, cy + ry],
          u0: 0, v0: 0, u1: 1, v1: 1, dp, alpha, tint,
        });
      };
      const gpuLineQuad = (x0: number, y0: number, x1: number, y1: number, widthPx: number, tint: number, alpha: number, dp: number) => {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        const ox = (-dy / len) * (widthPx / 2);
        const oy = (dx / len) * (widthPx / 2);
        gpuNow?.quad({
          tex: null,
          pts: [x0 + ox, y0 + oy, x1 + ox, y1 + oy, x1 - ox, y1 - oy, x0 - ox, y0 - oy],
          u0: 0, v0: 0, u1: 1, v1: 1, dp, alpha, tint,
        });
      };
      const gpuCssColor = (css: string): { tint: number; alpha: number } => {
        const hex = /^#([0-9a-f]{6})$/i.exec(css.trim());
        if (hex) return { tint: parseInt(hex[1], 16), alpha: 1 };
        const m = /^rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?\)$/i.exec(css.trim());
        if (m) return { tint: (Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3]), alpha: m[4] ? Number(m[4]) : 1 };
        return { tint: 0xffffff, alpha: 1 };
      };

      // ---------- bodies on the ground — the skin seam, shared ------
      // One drawing rule for every figure: project the feet and the
      // crown, stripe-draw the skin depth-tested against the wall
      // pass. Heroes and Chorus differ only in which canvas walks in.
      const drawFigure = (
        skinC: FigureSkin,
        wx: number,
        wz: number,
        heightM: number,
        sink = 0,
        alpha = 1,
        // THE SMOOTH TURN's seam (Nov 10 2026): flip mirrors the
        // painting (the buggy's other flank — stripeSrcX does the
        // math); shadow:false suppresses the contact shadow for one
        // pass of a multi-pass draw, so a crossfade's two paintings
        // never double-darken the ground under the machine. Every
        // other figure calls without opts and draws exactly as
        // before.
        opts?: { flip?: boolean; shadow?: boolean },
      ): { scx: number; topY: number; botY: number; figW: number; figH: number } | null => {
        const g2 = bufCtx;
        if (!g2) return null;
        const base = projectPt(wx, wz, -sink);
        const top = projectPt(wx, wz, heightM - sink);
        if (!base || !top) return null;
        const figH = base.y - top.y;
        if (figH <= 2) return null;
        // TERRAIN OCCLUSION (topography): how much of this body the
        // land between the camera and it swallows. The sight line from
        // the eye is grazed over every intervening crest and extended
        // to the figure — the sprite below CROPS by that fraction
        // (never stretches): a man in dead ground shows only what the
        // crest lets the eye see, exactly as the judge's sight law
        // prices his exposure.
        let hiddenFrac = 0;
        {
          const ddx = wx - cam.x;
          const ddz = wz - cam.z;
          const distF = Math.hypot(ddx, ddz);
          if (distF > 6 && heightM > 0) {
            const figGround = terrain.at(wx, wz);
            let visBase = 0;
            const stepsF = Math.min(24, Math.max(4, Math.floor(distF / 2.5)));
            for (let si = 1; si < stepsF; si++) {
              const t = si / stepsF;
              if (t > 0.92) break; // its own ground can't hide its feet
              const gnd = terrain.at(cam.x + ddx * t, cam.z + ddz * t);
              const need = cam.height + (gnd - cam.height) / t - figGround;
              if (need > visBase) visBase = need;
            }
            hiddenFrac = Math.min(0.97, Math.max(0, visBase / heightM));
          }
        }
        if (hiddenFrac >= 0.97) return null;
        const visH = figH * (1 - hiddenFrac);
        const visBotY = base.y - figH * hiddenFrac;
        const figW = figH * skinC.aspect;
        const x0 = base.x - figW / 2;
        // The frame rect (animated sheets): source reads offset into
        // the rect; without one the whole canvas is the source, as
        // every figure before the sheets drew.
        const srcX0 = skinC.srcRect?.x ?? 0;
        const srcY0 = skinC.srcRect?.y ?? 0;
        const srcWFull = skinC.srcRect?.w ?? skinC.canvas.width;
        const srcHFull = skinC.srcRect?.h ?? skinC.canvas.height;
        if (gpuNow) {
          // THE GPU FIGURE: one billboard for the whole body — the
          // terrain crop becomes the billboard's sunken bottom edge
          // and clipped source rows; wall occlusion is the depth
          // buffer's work now. The contact shadow rides as a disc.
          if (hiddenFrac <= 0.02 && opts?.shadow !== false) {
            gpuEllipseQuad(base.x, base.y, figW * 0.42, Math.max(1.5, figH * 0.045), 0x000000, 0.42, base.dp);
          }
          gpuNow.figure({
            tex: skinC.canvas,
            wx, wz,
            baseH: terrain.at(wx, wz),
            rightX: cosY, rightZ: -sinY,
            widthM: heightM * skinC.aspect,
            botM: -sink + hiddenFrac * heightM,
            topM: heightM - sink,
            u0: (srcX0 + (opts?.flip ? srcWFull : 0)) / skinC.canvas.width,
            v0: srcY0 / skinC.canvas.height,
            u1: (srcX0 + (opts?.flip ? 0 : srcWFull)) / skinC.canvas.width,
            v1: (srcY0 + srcHFull * (1 - hiddenFrac)) / skinC.canvas.height,
            alpha,
            dp: base.dp,
          });
          return { scx: base.x, topY: top.y, botY: visBotY, figW, figH: visH };
        }
        // No contact shadow when the feet are behind the land — the
        // shadow would paint on the occluding slope, a lie. And none
        // when the caller suppressed it (a crossfade's second pass).
        if (hiddenFrac <= 0.02 && opts?.shadow !== false) {
          g2.fillStyle = "rgba(0,0,0,0.42)";
          g2.beginPath();
          g2.ellipse(base.x, base.y, figW * 0.42, Math.max(1.5, figH * 0.045), 0, 0, Math.PI * 2);
          g2.fill();
        }
        g2.save();
        g2.globalAlpha = alpha;
        const stripeW = Math.max(2, Math.round(figW / 30));
        // One stripe of the figure, clipped to the destination rows
        // [y0, y1) — the source rows follow proportionally.
        const drawStripeSeg = (sx: number, srcX: number, srcW: number, y0: number, y1: number) => {
          if (y1 - y0 < 1) return;
          const srcY = srcY0 + ((y0 - top.y) / figH) * srcHFull;
          const srcH = ((y1 - y0) / figH) * srcHFull;
          g2.drawImage(skinC.canvas, srcX, srcY, srcW, srcH, sx, y0, stripeW + 0.6, y1 - y0);
        };
        for (let sx = x0; sx < x0 + figW; sx += stripeW) {
          const col = Math.max(0, Math.min(W - 1, Math.floor(sx + stripeW / 2)));
          const srcW = (stripeW / figW) * srcWFull;
          const srcX = srcX0 + stripeSrcX(((sx - x0) / figW) * srcWFull, srcW, srcWFull, opts?.flip === true);
          // BOTH occlusions price this stripe (train marriage): the
          // LAND crops the figure's bottom at visBotY (terrain
          // hiddenFrac — drawStripeSeg's proportional source rows
          // crop the skin exactly as the topography pass's
          // (1 - hiddenFrac) source crop did), and a nearer box owns
          // the column only across the span it actually draws
          // (wallSpanTop/Bot — the shard-glitch fix).
          if (depth[col] > base.dp + 0.05) {
            drawStripeSeg(sx, srcX, srcW, top.y, visBotY);
            continue;
          }
          const wTop = wallSpanTop[col];
          const wBot = wallSpanBot[col];
          if (!(wBot > wTop)) {
            drawStripeSeg(sx, srcX, srcW, top.y, visBotY);
            continue;
          }
          drawStripeSeg(sx, srcX, srcW, top.y, Math.min(visBotY, wTop));
          drawStripeSeg(sx, srcX, srcW, Math.max(top.y, wBot), visBotY);
        }
        g2.restore();
        return { scx: base.x, topY: top.y, botY: visBotY, figW, figH: visH };
      };

      // ---------- SKIN SHOW: flags + vehicle dress (Nov 15 2026) ---
      // The owner's condition (Nov 13 2026): a banner waves RIGHT or
      // it does not ship. The wave is game/ground/flag-wave.ts — a
      // travelling sine under a smoothstep hoist→fly envelope — and
      // both flags below draw the banner painting in vertical stripes
      // displaced by it, under the same per-column depth test every
      // figure obeys: a wall in front hides the cloth exactly.
      // FRAME COST: the flagpole flag is 12 drawImage stripes, the
      // whip flag 8 — no new buffers, no per-pixel work; the stripes
      // blit from the already-loaded painting.
      const drawWavingFlag = (
        skinC: FigureSkin,
        wx: number,
        wz: number,
        topH: number,
        widthM: number,
        heightM: number,
        tSec: number,
        phase: number,
      ) => {
        const g2 = bufCtx;
        if (!g2) return;
        const top = projectPt(wx, wz, topH);
        const bot = projectPt(wx, wz, topH - heightM);
        if (!top || !bot) return;
        const flagH = bot.y - top.y;
        if (flagH <= 2) return;
        const flagW = (widthM * proj) / bot.dp;
        if (flagW <= 4) return;
        if (gpuNow) {
          // THE GPU FLAG: the same wave, one quad per stripe — the
          // depth buffer does the stripes' wall test.
          const pxPerM = flagH / heightM;
          const n = FLAG_STRIPES;
          const stripeW = flagW / n;
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n;
            const off = flagStripeOffset(u, tSec + phase, widthM);
            const dx = off.sway * (flagW / widthM) * 0.35;
            const dy = -off.lift * pxPerM;
            const sx = top.x + i * stripeW + dx;
            const sy = top.y + dy;
            const { sx: srcX, sw: srcW } = flagStripeSrc(i, n, skinC.canvas.width);
            gpuNow.quad({
              tex: skinC.canvas,
              pts: [sx, sy, sx + stripeW + 0.7, sy, sx + stripeW + 0.7, sy + flagH, sx, sy + flagH],
              u0: srcX / skinC.canvas.width, v0: 0,
              u1: (srcX + srcW) / skinC.canvas.width, v1: 1,
              dp: bot.dp, alpha: 1, tint: 0xffffff,
            });
          }
          return;
        }
        const pxPerM = flagH / heightM;
        const n = FLAG_STRIPES;
        const stripeW = flagW / n;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          const off = flagStripeOffset(u, tSec + phase, widthM);
          const dx = off.sway * (flagW / widthM) * 0.35;
          const dy = -off.lift * pxPerM;
          const sx = top.x + i * stripeW + dx;
          const sy = top.y + dy;
          const { sx: srcX, sw: srcW } = flagStripeSrc(i, n, skinC.canvas.width);
          const seg = (y0: number, y1: number) => {
            if (y1 - y0 < 1) return;
            const srcY = ((y0 - sy) / flagH) * skinC.canvas.height;
            const srcH = ((y1 - y0) / flagH) * skinC.canvas.height;
            g2.drawImage(skinC.canvas, srcX, srcY, srcW, srcH, sx, y0, stripeW + 0.7, y1 - y0);
          };
          const col = Math.max(0, Math.min(W - 1, Math.floor(sx + stripeW / 2)));
          if (depth[col] > bot.dp + 0.05) {
            seg(sy, sy + flagH);
            continue;
          }
          const wTop = wallSpanTop[col];
          const wBot = wallSpanBot[col];
          if (!(wBot > wTop)) {
            seg(sy, sy + flagH);
            continue;
          }
          seg(sy, Math.min(sy + flagH, wTop));
          seg(Math.max(sy, wBot), sy + flagH);
        }
      };

      // THE HOME FLAGPOLE: a steel pole beside the command door with
      // the colony's banner flying from its head. Drawn as one figure
      // job so nearer bodies stand in front of it honestly.
      const drawFlagpole = (wx: number, wz: number, skinC: FigureSkin, tSec: number) => {
        const g2 = bufCtx;
        if (!g2) return;
        const POLE_H = 7;
        const ground = projectPt(wx, wz, 0);
        const top = projectPt(wx, wz, POLE_H);
        if (!ground || !top || top.y >= ground.y) return;
        if (gpuNow) {
          // THE GPU POLE: shadow disc under the same depth gate,
          // the two steel strokes as line quads, the gold knob as a
          // disc, and the banner through the flag seam above.
          const colC = Math.max(0, Math.min(W - 1, Math.floor(ground.x)));
          if (depth[colC] < ground.dp - 0.4) {
            gpuEllipseQuad(ground.x, ground.y, Math.max(2, (1.1 * proj) / ground.dp), Math.max(1, (0.3 * proj) / ground.dp), 0x000000, 0.35, ground.dp);
          }
          gpuLineQuad(ground.x + 1, ground.y, top.x + 1, top.y, Math.max(2, 3.4 * uiScale), 0x2c3036, 1, ground.dp);
          gpuLineQuad(ground.x, ground.y, top.x, top.y, Math.max(1.2, 2 * uiScale), 0xaeb9c2, 1, ground.dp);
          const kr = Math.max(1.4, 2.6 * uiScale);
          gpuEllipseQuad(top.x, top.y, kr, kr, 0xd8b25c, 1, ground.dp);
          drawWavingFlag(skinC, wx, wz, POLE_H - 0.3, 2.6, 1.7, tSec, 0);
          return;
        }
        const colC = Math.max(0, Math.min(W - 1, Math.floor(ground.x)));
        if (depth[colC] < ground.dp - 0.4) {
          g2.fillStyle = "rgba(0,0,0,0.35)";
          g2.beginPath();
          g2.ellipse(ground.x, ground.y, Math.max(2, (1.1 * proj) / ground.dp), Math.max(1, (0.3 * proj) / ground.dp), 0, 0, Math.PI * 2);
          g2.fill();
        }
        g2.strokeStyle = "#2c3036";
        g2.lineWidth = Math.max(2, 3.4 * uiScale);
        g2.beginPath();
        g2.moveTo(ground.x + 1, ground.y);
        g2.lineTo(top.x + 1, top.y);
        g2.stroke();
        g2.strokeStyle = "#aeb9c2";
        g2.lineWidth = Math.max(1.2, 2 * uiScale);
        g2.beginPath();
        g2.moveTo(ground.x, ground.y);
        g2.lineTo(top.x, top.y);
        g2.stroke();
        g2.fillStyle = "#d8b25c";
        g2.beginPath();
        g2.arc(top.x, top.y, Math.max(1.4, 2.6 * uiScale), 0, Math.PI * 2);
        g2.fill();
        drawWavingFlag(skinC, wx, wz, POLE_H - 0.3, 2.6, 1.7, tSec, 0);
      };

      // THE WHIP FLAG (screen space, riding the buggy figure's own
      // box): the same wave at miniature scale, phase-shifted so the
      // whip and the pole never flap in machine unison.
      const drawWhipFlag = (
        skinC: FigureSkin,
        tipX: number,
        tipY: number,
        flagW: number,
        flagH: number,
        tSec: number,
        dir: number,
        dp = 0,
      ) => {
        const g2 = bufCtx;
        if (!g2 || flagW <= 3 || flagH <= 2) return;
        if (gpuNow) {
          const n = 8;
          const stripeW = flagW / n;
          const pxPerM = flagH / 1.7;
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n;
            const off = flagStripeOffset(u, tSec + 2.1, 2.2);
            const dx = off.sway * (flagW / 2.2) * 0.35;
            const dy = -off.lift * pxPerM;
            const sx = dir > 0 ? tipX + i * stripeW + dx : tipX - (i + 1) * stripeW + dx;
            const { sx: srcX, sw: srcW } = flagStripeSrc(i, n, skinC.canvas.width);
            gpuNow.quad({
              tex: skinC.canvas,
              pts: [sx, tipY + dy, sx + stripeW + 0.7, tipY + dy, sx + stripeW + 0.7, tipY + dy + flagH, sx, tipY + dy + flagH],
              u0: srcX / skinC.canvas.width, v0: 0,
              u1: (srcX + srcW) / skinC.canvas.width, v1: 1,
              dp, alpha: 1, tint: 0xffffff,
            });
          }
          return;
        }
        const n = 8;
        const stripeW = flagW / n;
        const pxPerM = flagH / 1.7;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          const off = flagStripeOffset(u, tSec + 2.1, 2.2);
          const dx = off.sway * (flagW / 2.2) * 0.35;
          const dy = -off.lift * pxPerM;
          const sx = dir > 0 ? tipX + i * stripeW + dx : tipX - (i + 1) * stripeW + dx;
          const { sx: srcX, sw: srcW } = flagStripeSrc(i, n, skinC.canvas.width);
          g2.drawImage(skinC.canvas, srcX, 0, srcW, skinC.canvas.height, sx, tipY + dy, stripeW + 0.7, flagH);
        }
      };

      // THE BUGGY'S DRESS: the equipped trim's stripe + lamps across
      // the hull (column-tested in slices, like the figures) and the
      // whip antenna at her rear quarter flying the colony banner.
      const dressBuggy = (
        r: { scx: number; topY: number; botY: number; figW: number; figH: number },
        bx: number,
        bz: number,
        flip: boolean,
        tSec: number,
      ) => {
        const g2 = bufCtx;
        if (!g2) return;
        const show = showcaseRef.current;
        const base = projectPt(bx, bz, 0);
        const tp = trimPalette(show.trimId);
        if (gpuNow) {
          // THE GPU DRESS: the trim band as one quad (the depth
          // buffer does the classic's per-segment wall test), the
          // lamps as discs, the whip as a line quad + its flag.
          if (tp && base) {
            const y0 = r.topY + r.figH * 0.54;
            const y1 = r.topY + r.figH * 0.62;
            const x0 = r.scx - r.figW * 0.46;
            const x1 = r.scx + r.figW * 0.46;
            const stripe = gpuCssColor(tp.stripe);
            gpuNow.quad({
              tex: null,
              pts: [x0, y0, x1, y0, x1, y1, x0, y1],
              u0: 0, v0: 0, u1: 1, v1: 1,
              dp: base.dp, alpha: 0.88 * stripe.alpha, tint: stripe.tint,
            });
            const lamp = gpuCssColor(tp.lamp);
            const lr = Math.max(1.2, r.figH * 0.028);
            for (const lx of [x0 + r.figW * 0.035, x1 - r.figW * 0.035]) {
              gpuEllipseQuad(lx, (y0 + y1) / 2, lr, lr, lamp.tint, lamp.alpha, base.dp);
            }
          }
          const skin = bannerSkinRef.current;
          if (skin && base) {
            const rear = flip ? 1 : -1;
            const ax = r.scx + rear * r.figW * 0.36;
            const ay = r.topY + r.figH * 0.1;
            const tx = ax + rear * r.figW * 0.08;
            const ty = ay - r.figH * 0.52;
            gpuLineQuad(ax, ay, tx, ty, Math.max(1, r.figH * 0.012), 0x121418, 0.92, base.dp);
            drawWhipFlag(skin, tx, ty, r.figW * 0.3, r.figH * 0.17, tSec, rear, base.dp);
          }
          return;
        }
        if (tp && base) {
          const y0 = r.topY + r.figH * 0.54;
          const y1 = r.topY + r.figH * 0.62;
          const x0 = r.scx - r.figW * 0.46;
          const x1 = r.scx + r.figW * 0.46;
          g2.save();
          g2.globalAlpha = 0.88;
          g2.fillStyle = tp.stripe;
          const segs = 10;
          for (let i = 0; i < segs; i++) {
            const sx0 = x0 + ((x1 - x0) * i) / segs;
            const sx1 = x0 + ((x1 - x0) * (i + 1)) / segs;
            const col = Math.max(0, Math.min(W - 1, Math.floor((sx0 + sx1) / 2)));
            if (depth[col] <= base.dp + 0.05) {
              const wTop = wallSpanTop[col];
              const wBot = wallSpanBot[col];
              if (wBot > wTop && y1 > wTop && y0 < wBot) continue;
            }
            g2.fillRect(sx0, y0, sx1 - sx0 + 0.7, y1 - y0);
          }
          g2.globalAlpha = 1;
          g2.fillStyle = tp.lamp;
          for (const lx of [x0 + r.figW * 0.035, x1 - r.figW * 0.035]) {
            g2.beginPath();
            g2.arc(lx, (y0 + y1) / 2, Math.max(1.2, r.figH * 0.028), 0, Math.PI * 2);
            g2.fill();
          }
          g2.restore();
        }
        const skin = bannerSkinRef.current;
        if (skin) {
          const rear = flip ? 1 : -1;
          const ax = r.scx + rear * r.figW * 0.36;
          const ay = r.topY + r.figH * 0.1;
          const tx = ax + rear * r.figW * 0.08;
          const ty = ay - r.figH * 0.52;
          g2.strokeStyle = "rgba(18,20,24,0.92)";
          g2.lineWidth = Math.max(1, r.figH * 0.012);
          g2.beginPath();
          g2.moveTo(ax, ay);
          g2.lineTo(tx, ty);
          g2.stroke();
          drawWhipFlag(skin, tx, ty, r.figW * 0.3, r.figH * 0.17, tSec, rear);
        }
      };

      // ---------- ONE FIGURE ORDER (turret ground presentation) ----
      // Every standing body on this ground — tree, troop, staged
      // line, Chorus, turret — draws from ONE distance-sorted pass:
      // the sections below collect their draws as jobs, and the flush
      // paints them far-to-near, so a nearer body always stands in
      // front of a farther one. Before turrets joined the seam, each
      // family painted in its own fixed order (the Chorus alone was
      // sorted); a turret standing among the hero's ring would have
      // painted over men in front of it, or vanished behind men
      // behind it. Combat light keeps its places around the flush,
      // and the hero still paints after it (he is the camera's
      // anchor). The flush runs inside the fight block ahead of the
      // bolts — the order the Chorus always had — and again after it,
      // where it is the no-fight frame's only flush (the array is
      // already empty by then; the second call is a no-op).
      type FigJob = { d2: number; run: () => void };
      const figJobs: FigJob[] = [];
      const figDist2 = (x: number, z: number) => {
        const dx = x - cam.x;
        const dz = z - cam.z;
        return dx * dx + dz * dz;
      };
      const flushFigures = () => {
        figJobs.sort((a, b) => b.d2 - a.d2);
        for (const j of figJobs) j.run();
        figJobs.length = 0;
      };

      // ---------- emplaced turrets stand as machines ---------------
      // A turret box becomes its kind's approved cutout stood on a
      // low mount: contact shadow at its feet, the mount's planted
      // trapezoid, then the machine stripe-drawn against the wall
      // depth exactly as a figure's body is — a bunker wall hides it,
      // open ground shows its whole silhouette, and its scale is the
      // box's own (feet on the mount at TURRET_PEDESTAL_H, crown at
      // the box height the game already collides and targets). A kind
      // whose cutout has not landed wears the baked wall-slot stand-in
      // (fallbackTurretSkin) until it does.
      const drawTurretFigure = (box: GroundBox) => {
        const g2 = bufCtx;
        if (!g2 || !box.kitKind) return;
        // TURRET DEATH: a wrecked box stands its kind's RUIN at this
        // same seam (wreck cutout, or the baked wreck-slot stand-in).
        const skinC = box.wrecked
          ? turretWreckSkinRef.current.get(box.kitKind) ?? fallbackTurretWreckSkin(box.kitKind)
          : turretSkinRef.current.get(box.kitKind) ?? fallbackTurretSkin(box.kitKind);
        if (!skinC) return;
        const spec = turretFigureSpec(box);
        const ground = projectPt(box.cx, box.cz, 0);
        const base = projectPt(box.cx, box.cz, spec.baseH);
        const top = projectPt(box.cx, box.cz, spec.topH);
        if (!ground || !base || !top) return;
        const figH = base.y - top.y;
        if (figH <= 2) return;
        const figW = figH * skinC.aspect;
        const x0 = base.x - figW / 2;
        if (gpuNow) {
          // THE GPU TURRET: shadow + mount under this seam's own
          // center-column gate (mirrored as written), the machine as
          // one billboard whose source rows are the build clip's
          // bottom slice of the art.
          const colC = Math.max(0, Math.min(W - 1, Math.floor(ground.x)));
          if (!(depth[colC] < ground.dp - 0.4)) {
            gpuEllipseQuad(ground.x, ground.y, figW * 0.46, Math.max(1.5, figH * 0.05), 0x000000, 0.42, ground.dp);
            const bw = (TURRET_PEDESTAL_BASE_HALF_M * proj) / ground.dp;
            const tw = (TURRET_PEDESTAL_TOP_HALF_M * proj) / base.dp;
            gpuNow.quad({
              tex: gpuMountCanvas,
              pts: [base.x - tw, base.y, base.x + tw, base.y, ground.x + bw, ground.y, ground.x - bw, ground.y],
              u0: 0, v0: 0, u1: 1, v1: 1,
              dp: ground.dp, alpha: 1, tint: 0xffffff,
            });
            gpuLineQuad(base.x - tw, base.y, base.x + tw, base.y, 1 * uiScale, 0xcdd7e6, 0.28, ground.dp);
          }
          const clip = turretBuildClip(box);
          gpuNow.figure({
            tex: skinC.canvas,
            wx: box.cx, wz: box.cz,
            baseH: terrain.at(box.cx, box.cz),
            rightX: cosY, rightZ: -sinY,
            widthM: (spec.topH - spec.baseH) * skinC.aspect,
            botM: spec.baseH,
            topM: spec.baseH + (spec.topH - spec.baseH) * clip,
            u0: 0, v0: 1 - clip, u1: 1, v1: 1,
            alpha: 1,
            dp: base.dp,
          });
          return;
        }
        // Occlusion gate for the flat pieces (shadow + mount) — the
        // tolerance the field effects use: behind a real wall none of
        // the mount shows. The machine's stripes below still test per
        // column, so a wall edge crossing the turret hides it exactly.
        const colC = Math.max(0, Math.min(W - 1, Math.floor(ground.x)));
        if (!(depth[colC] < ground.dp - 0.4)) {
          // contact shadow at the mount's feet
          g2.fillStyle = "rgba(0,0,0,0.42)";
          g2.beginPath();
          g2.ellipse(ground.x, ground.y, figW * 0.46, Math.max(1.5, figH * 0.05), 0, 0, Math.PI * 2);
          g2.fill();
          // THE MOUNT: a planted trapezoid, wide at the ground and
          // narrower at its lip — plain dark gunmetal by design; the
          // machine standing on it is the art.
          const bw = (TURRET_PEDESTAL_BASE_HALF_M * proj) / ground.dp;
          const tw = (TURRET_PEDESTAL_TOP_HALF_M * proj) / base.dp;
          const grad = g2.createLinearGradient(0, base.y, 0, ground.y);
          grad.addColorStop(0, "#3a3e45");
          grad.addColorStop(1, "#22242a");
          g2.fillStyle = grad;
          g2.beginPath();
          g2.moveTo(ground.x - bw, ground.y);
          g2.lineTo(base.x - tw, base.y);
          g2.lineTo(base.x + tw, base.y);
          g2.lineTo(ground.x + bw, ground.y);
          g2.closePath();
          g2.fill();
          g2.strokeStyle = "rgba(205,215,230,0.28)";
          g2.lineWidth = 1 * uiScale;
          g2.beginPath();
          g2.moveTo(base.x - tw, base.y);
          g2.lineTo(base.x + tw, base.y);
          g2.stroke();
        }
        // The machine itself, stripe-drawn between the mount's lip
        // and the box's crown under the same depth test as every
        // figure. A still-building turret grows out of its mount —
        // only the bottom clip of the art stands (turretBuildClip).
        // SEGMENT PORT (rebase onto the skin fix, per this build's
        // checkpoint): a nearer box owns a column only across the
        // span it actually draws (wallSpanTop/Bot) — the machine
        // survives above and below that span, exactly as a troop's
        // body does. Dropping the whole stripe for any nearer box
        // was the shard glitch the skin fix killed for figures.
        const clip = turretBuildClip(box);
        const drawH = figH * clip;
        const srcH = skinC.canvas.height * clip;
        const stripeW = Math.max(2, Math.round(figW / 30));
        const figTop = base.y - drawH;
        const figBot = base.y;
        const drawStripeSeg = (sx: number, srcX: number, srcW: number, y0: number, y1: number) => {
          if (y1 - y0 < 1 || drawH < 1) return;
          const srcY = skinC.canvas.height - srcH + ((y0 - figTop) / drawH) * srcH;
          const srcSegH = ((y1 - y0) / drawH) * srcH;
          g2.drawImage(skinC.canvas, srcX, srcY, srcW, srcSegH, sx, y0, stripeW + 0.6, y1 - y0);
        };
        for (let sx = x0; sx < x0 + figW; sx += stripeW) {
          const col = Math.max(0, Math.min(W - 1, Math.floor(sx + stripeW / 2)));
          const srcX = ((sx - x0) / figW) * skinC.canvas.width;
          const srcW = (stripeW / figW) * skinC.canvas.width;
          if (depth[col] > base.dp + 0.05) {
            drawStripeSeg(sx, srcX, srcW, figTop, figBot);
            continue;
          }
          const wTop = wallSpanTop[col];
          const wBot = wallSpanBot[col];
          if (!(wBot > wTop)) {
            drawStripeSeg(sx, srcX, srcW, figTop, figBot);
            continue;
          }
          drawStripeSeg(sx, srcX, srcW, figTop, Math.min(figBot, wTop));
          drawStripeSeg(sx, srcX, srcW, Math.max(figTop, wBot), figBot);
        }
      };
      for (const b of scene.boxes) {
        if (b.kind !== "turret" || !b.kitKind) continue;
        figJobs.push({ d2: figDist2(b.cx, b.cz), run: () => drawTurretFigure(b) });
      }

      // SKIN SHOW: the home flagpole stands beside the command door
      // (3.4 m off its centre — clear of the doorway's own span) on
      // home ground only, when a banner is equipped and its painting
      // has landed. One figure job: the pole sorts with every body.
      if (showcaseRef.current.home && bannerSkinRef.current) {
        const skin = bannerSkinRef.current;
        const px = scene.door.x + 3.4;
        const pz = scene.door.z + 0.8;
        figJobs.push({ d2: figDist2(px, pz), run: () => drawFlagpole(px, pz, skin, ts / 1000) });
      }

      // ---------- the machines (Doom Buggy + the ship) ----------
      // The buggy rides the same drawFigure seam as every turret and
      // troop — occlusion and all. The ship carries her own small
      // draw: she stands at altitude, and her shadow — the God's
      // Eye law's visible half, red while the descent is committed —
      // is drawn with her, before the sprite, on the ground.
      {
        const veh = vehRef.current;
        if (veh.buggy) {
          const b = veh.buggy;
          // THE SMOOTH TURN (Nov 10 2026): the buggy draws what
          // buggyViewBlend says — one painting standing alone, or
          // two crossfading inside a blend band, pushed as ONE job
          // so no other figure can slip between the passes. The
          // contact shadow rides the DOMINANT pass only (each pass
          // would otherwise paint it, double-darkening the melt).
          // A painting that has not loaded never ghosts the machine:
          // the pass that HAS loaded draws whole at alpha 1, and if
          // neither blend painting is in, the coarse three-way read
          // stands in — a missing picture never breaks the ground.
          // THE DOUBLED READ (skin sweep, Nov 23 2026): fineSet
          // raised, the blend steps sixteen bearings and a pass may
          // name a fine half-step — its painting stands in
          // fineSkins; a coarse pass (or a fine one still loading)
          // reads the coarse masters, so the machine never ghosts.
          const view = buggyViewBlend(b.heading, pose.yaw, veh.fineSet);
          const skinAt = (a: BuggyAngle | BuggyFineAngle): BuggySkin | null =>
            veh.fineSkins[a as BuggyFineAngle] ?? veh.skins[a as BuggyAngle] ?? null;
          const underSkin = skinAt(view.under.angle);
          const overSkin = view.over ? skinAt(view.over.angle) : null;
          const single = underSkin ?? overSkin;
          if (underSkin && overSkin && view.over) {
            const over = view.over;
            const underDominant = view.under.alpha >= over.alpha;
            figJobs.push({
              d2: figDist2(b.x, b.z),
              run: () => {
                drawFigure(underSkin, b.x, b.z, 2.6, 0, view.under.alpha, { flip: view.under.flip, shadow: underDominant });
                const rr = drawFigure(overSkin, b.x, b.z, 2.6, 0, over.alpha, { flip: over.flip, shadow: !underDominant });
                // SKIN SHOW: trim + whip dress ride the finished figure.
                if (rr) dressBuggy(rr, b.x, b.z, over.flip, ts / 1000);
              },
            });
          } else if (single) {
            const flip = underSkin ? view.under.flip : view.over?.flip ?? false;
            figJobs.push({
              d2: figDist2(b.x, b.z),
              run: () => {
                const rr = drawFigure(single, b.x, b.z, 2.6, 0, 1, { flip });
                if (rr) dressBuggy(rr, b.x, b.z, flip, ts / 1000);
              },
            });
          } else {
            const skin = veh.skins[buggyViewAngle(b.heading, pose.yaw)];
            if (skin)
              figJobs.push({
                d2: figDist2(b.x, b.z),
                run: () => {
                  const rr = drawFigure(skin, b.x, b.z, 2.6);
                  if (rr) dressBuggy(rr, b.x, b.z, false, ts / 1000);
                },
              });
          }
        }
        if (veh.ship && (veh.shipSkin || veh.shipAngleSet)) {
          const sh = veh.ship;
          figJobs.push({
            d2: figDist2(sh.x, sh.z),
            run: () => {
              const g2 = bufCtx;
              if (!g2) return;
              const ground = projectPt(sh.x, sh.z, 0);
              if (ground) {
                const shadow = shipShadow(sh);
                const rM = shadow ? shadow.radiusM : 5;
                const rx = (rM * proj) / ground.dp;
                if (gpuNow) {
                  gpuEllipseQuad(ground.x, ground.y, Math.max(2, rx), Math.max(1, rx * 0.32), sh.mode === "landing" ? 0xdc2626 : 0x000000, sh.mode === "landing" ? 0.5 : 0.42, ground.dp);
                } else {
                  g2.fillStyle = sh.mode === "landing" ? "rgba(220,38,38,0.5)" : "rgba(0,0,0,0.42)";
                  g2.beginPath();
                  g2.ellipse(ground.x, ground.y, Math.max(2, rx), Math.max(1, rx * 0.32), 0, 0, Math.PI * 2);
                  g2.fill();
                }
              }
              const base = projectPt(sh.x, sh.z, sh.altitudeM);
              const top = projectPt(sh.x, sh.z, sh.altitudeM + 7);
              if (!base || !top) return;
              const figH = base.y - top.y;
              if (figH <= 2) return;
              // ONE PAINTING, PAINTED (ship-straight, Nov 14 2026):
              // the standing draw below (attitude + occlusion),
              // parameterized by WHICH painting the bearing calls
              // for — the selection stands after this definition.
              // The flip wraps the whole draw in a mirror about her
              // center column, so a mirrored master rolls with the
              // hull, never against it.
              const paintShip = (skin: BuggySkin, flip: boolean, alpha: number) => {
                g2.save();
                g2.globalAlpha = alpha;
                if (flip) {
                  g2.translate(2 * base.x, 0);
                  g2.scale(-1, 1);
                }
              // THE JET ATTITUDE ON THE HULL (Nov 10 2026): she
              // BANKS and PITCHES with the state — the billboard is
              // rotated by the attitude's screen-plane part and
              // squashed by its out-of-plane part (rel = her heading
              // against the camera's). ART LIMIT, named: the ship
              // is a 2D billboard — this screen-space transform is
              // the honest maximum, and while she is banked/pitched
              // she draws WHOLE (the occlusion slices below apply
              // to level flight, which is also when she is near
              // the ground clutter that occludes).
              const rel = sh.heading - pose.yaw;
              const bkA = sh.bank ?? 0;
              const ptA = sh.pitch ?? 0;
              const rollScreen = Math.asin(Math.max(-1, Math.min(1, Math.sin(bkA) * Math.cos(rel) + Math.sin(ptA) * Math.sin(rel))));
              const tiltOut = Math.asin(Math.max(-1, Math.min(1, Math.sin(bkA) * Math.sin(rel) - Math.sin(ptA) * Math.cos(rel))));
              const squashY = Math.max(0.5, Math.cos(tiltOut));
              const attitudeDraw = Math.abs(rollScreen) > 0.02 || squashY < 0.985;
              if (attitudeDraw) {
                const wPx = figH * skin.aspect;
                g2.save();
                g2.translate(base.x, (top.y + base.y) / 2);
                g2.rotate(rollScreen);
                g2.scale(1, squashY);
                g2.drawImage(skin.canvas, -wPx / 2, -figH / 2, wPx, figH);
                g2.restore();
              } else {
              const col = Math.max(0, Math.min(W - 1, Math.floor(base.x)));
              // OCCLUSION — the house convention (drawFigure's own
              // rule): depth[col] FARTHER than the figure — Infinity
              // on an open column — means she stands IN FRONT and
              // draws whole; a NEARER box owns the column only across
              // the span it actually paints (wallSpanTop/Bot), and
              // she draws outside that span, source rows following
              // proportionally. This gate once read the other way
              // (skip when depth > dp), which hid her in every open
              // view — on the ground and in orbit alike (convicted
              // Nov 8 2026: the panel read "Take her up — 4 m" over
              // an empty field where her hull should have filled it).
              const drawShipSlice = (y0: number, y1: number) => {
                if (y1 - y0 < 1) return;
                const srcY = ((y0 - top.y) / figH) * skin.canvas.height;
                const srcH = ((y1 - y0) / figH) * skin.canvas.height;
                g2.drawImage(skin.canvas, 0, srcY, skin.canvas.width, srcH, base.x - (figH * skin.aspect) / 2, y0, figH * skin.aspect, y1 - y0);
              };
              if (depth[col] > base.dp + 0.05) {
                g2.drawImage(skin.canvas, base.x - (figH * skin.aspect) / 2, top.y, figH * skin.aspect, figH);
              } else {
                const wTop = wallSpanTop[col];
                const wBot = wallSpanBot[col];
                if (wBot > wTop) {
                  drawShipSlice(top.y, Math.min(base.y, wTop));
                  drawShipSlice(Math.max(top.y, wBot), base.y);
                }
              }
              }
                // SKIN SHOW (Nov 15 2026): the equipped trim rides the
                // hull — a stripe band + lamp dots drawn inside this
                // same save (the pass's alpha and flip apply), in
                // screen space across the hull's waist. Symmetric, so
                // a mirrored master wears it identically.
                const tp = trimPalette(showcaseRef.current.trimId);
                if (tp) {
                  const halfW = ((figH * skin.aspect) / 2) * 0.92;
                  const by0 = top.y + figH * 0.6;
                  const by1 = top.y + figH * 0.68;
                  g2.save();
                  g2.globalAlpha *= 0.88;
                  g2.fillStyle = tp.stripe;
                  g2.fillRect(base.x - halfW, by0, halfW * 2, by1 - by0);
                  g2.fillStyle = tp.lamp;
                  for (const lx of [base.x - halfW * 0.94, base.x + halfW * 0.94]) {
                    g2.beginPath();
                    g2.arc(lx, (by0 + by1) / 2, Math.max(1.2, figH * 0.02), 0, Math.PI * 2);
                    g2.fill();
                  }
                  g2.restore();
                }
                g2.restore();
              };
              // THE GPU PAINTING: the same hull as one quad — the
              // attitude transform becomes the quad's corners (the
              // classic's translate/rotate/scale, evaluated), the
              // flip mirrors the corners about her center column,
              // and the depth buffer does the level-flight slice's
              // work per-pixel. Trim + lamps ride as in the classic.
              const paintShipGpu = (skin: BuggySkin, flip: boolean, alpha: number) => {
                const rel = sh.heading - pose.yaw;
                const bkA = sh.bank ?? 0;
                const ptA = sh.pitch ?? 0;
                const rollScreen = Math.asin(Math.max(-1, Math.min(1, Math.sin(bkA) * Math.cos(rel) + Math.sin(ptA) * Math.sin(rel))));
                const tiltOut = Math.asin(Math.max(-1, Math.min(1, Math.sin(bkA) * Math.sin(rel) - Math.sin(ptA) * Math.cos(rel))));
                const squashY = Math.max(0.5, Math.cos(tiltOut));
                const attitudeDraw = Math.abs(rollScreen) > 0.02 || squashY < 0.985;
                const wPx = figH * skin.aspect;
                const cxp = base.x;
                const cyp = (top.y + base.y) / 2;
                let pts: [number, number, number, number, number, number, number, number];
                if (attitudeDraw) {
                  const cosR = Math.cos(rollScreen);
                  const sinR = Math.sin(rollScreen);
                  const corner = (lx: number, ly: number): [number, number] => {
                    const sy = ly * squashY;
                    return [cxp + lx * cosR - sy * sinR, cyp + lx * sinR + sy * cosR];
                  };
                  const tl = corner(-wPx / 2, -figH / 2);
                  const tr = corner(wPx / 2, -figH / 2);
                  const br = corner(wPx / 2, figH / 2);
                  const bl = corner(-wPx / 2, figH / 2);
                  pts = [tl[0], tl[1], tr[0], tr[1], br[0], br[1], bl[0], bl[1]];
                } else {
                  pts = [cxp - wPx / 2, top.y, cxp + wPx / 2, top.y, cxp + wPx / 2, base.y, cxp - wPx / 2, base.y];
                }
                if (flip) {
                  const mx = (x: number) => 2 * cxp - x;
                  pts = [mx(pts[2]), pts[3], mx(pts[0]), pts[1], mx(pts[6]), pts[7], mx(pts[4]), pts[5]] as [number, number, number, number, number, number, number, number];
                }
                gpuNow?.quad({
                  tex: skin.canvas,
                  pts,
                  u0: 0, v0: 0, u1: 1, v1: 1,
                  dp: base.dp, alpha, tint: 0xffffff,
                });
                const tp = trimPalette(showcaseRef.current.trimId);
                if (tp) {
                  const halfW = (wPx / 2) * 0.92;
                  const by0 = top.y + figH * 0.6;
                  const by1 = top.y + figH * 0.68;
                  const stripe = gpuCssColor(tp.stripe);
                  gpuNow?.quad({
                    tex: null,
                    pts: [cxp - halfW, by0, cxp + halfW, by0, cxp + halfW, by1, cxp - halfW, by1],
                    u0: 0, v0: 0, u1: 1, v1: 1,
                    dp: base.dp, alpha: alpha * 0.88 * stripe.alpha, tint: stripe.tint,
                  });
                  const lamp = gpuCssColor(tp.lamp);
                  const lr = Math.max(1.2, figH * 0.02);
                  for (const lx of [cxp - halfW * 0.94, cxp + halfW * 0.94]) {
                    gpuEllipseQuad(lx, (by0 + by1) / 2, lr, lr, lamp.tint, alpha * lamp.alpha, base.dp);
                  }
                }
              };
              const paintHull = gpuNow ? paintShipGpu : paintShip;
              // WHICH PAINTING (ship-straight, Nov 14 2026): the
              // buggy's own bearing read (buggyViewBlend) — her
              // class's masters when she carries them, crossfading
              // inside the blend band so a turn melts; until a
              // master lands (or for a class with no set), her one
              // elevation, flipped by flank so the side master's
              // nose runs WITH her travel on both flanks.
              const view = buggyViewBlend(sh.heading, pose.yaw, veh.shipAngleSet && veh.shipFineSet);
              let painted = false;
              if (veh.shipAngleSet) {
                const shipSkinAt = (a: BuggyAngle | BuggyFineAngle): BuggySkin | null =>
                  veh.shipFineSkins[a as BuggyFineAngle] ?? veh.shipSkins[a as BuggyAngle] ?? null;
                const under = shipSkinAt(view.under.angle);
                const over = view.over ? shipSkinAt(view.over.angle) : null;
                if (under && over && view.over) {
                  paintHull(under, view.under.flip, view.under.alpha);
                  paintHull(over, view.over.flip, view.over.alpha);
                  painted = true;
                } else if (under || over) {
                  if (under) paintHull(under, view.under.flip, 1);
                  else if (over && view.over) paintHull(over, view.over.flip, 1);
                  painted = true;
                }
              }
              if (!painted && veh.shipSkin) {
                const brg = ((sh.heading - pose.yaw) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
                paintHull(veh.shipSkin, brg > 0 && brg < Math.PI, 1);
              }
            },
          });
        }
      }

      // ---------- the site extractors (Site Build Phase 2) ----------
      // The planted machines ride the same figure seam as the buggy:
      // the working state animates through the design's spritesheet
      // (frame from the render clock, 10 fps), idle/starved wear their
      // stills, seized reads dark like starved. A skin that hasn't
      // loaded yet skips the draw — the machine appears when its
      // painting lands, never as a placeholder shape.
      {
        const ext = extRef.current;
        for (const m of ext.list) {
          const key = m.status === "working"
            ? `frame:${Math.floor(ts / EXTRACTOR_FRAME_MS) % EXTRACTOR_FRAME_COUNT}`
            : m.status === "idle" ? "idle" : "starved";
          const skin = ext.skins.get(key);
          if (!skin) continue;
          figJobs.push({ d2: figDist2(m.x, m.z), run: () => drawFigure(skin, m.x, m.z, EXTRACTOR_DRAW_HEIGHT_M) });
        }
      }
      // ---------- the site's standing guns (Phase 3) ----------
      // Section turrets stand at their deposits on the same figure
      // seam, from the shared turret skins (the baked stand-in until
      // a kind's cutout lands — the turret seam's own rule). A gun
      // still building draws whole in v1; its growth reads on the
      // Build panel's progress bar (a named seam in the checkpoint).
      for (const gt of siteTurretRef.current) {
        const skin = turretSkinRef.current.get(gt.kind) ?? fallbackTurretSkin(gt.kind);
        if (!skin) continue;
        figJobs.push({ d2: figDist2(gt.x, gt.z), run: () => drawFigure(skin, gt.x, gt.z, 3.4) });
      }
      // ---------- the trees (item 11) ----------
      // The waste's standing dressing, drawn on the figure seam. The
      // sway rides the placement's own phase through ground-trees'
      // eased swayOffset — a slow creak at the crown (the sprite
      // leans a fraction of the crown's travel), never a flutter
      // (Animation Law).
      for (const tr of trees) {
        const skinC = treeSkins[tr.variant];
        if (!skinC) continue;
        const sway = swayOffset(tr.swayPhase, ts / 1000, tr.swayAmpM);
        const fx = tr.x + sway * 0.3;
        figJobs.push({ d2: figDist2(fx, tr.z), run: () => drawFigure(skinC, fx, tr.z, tr.heightM) });
      }
      // ---------- the hero's party (Wave 2, WS2) ----------
      // Real bodies on the same skin seam: three figures per squad in
      // a loose wedge around the squad's position; a squad inside a
      // bunker stands inside it (not drawn over the roofline).
      // GROUND SKINS V2: a member wears his squad kind's painted body
      // (troop-skins.ts) — FRONT when he faces the camera, BACK when
      // he turns away (the Front Law), heading tracked from his own
      // movement; a kind/race with no art yet keeps the armed figure.
      const troopFigure = (kind: TroopType, wx: number, wz: number, fx: number, fz: number): FigureSkin => {
        const dot = (cam.x - wx) * fx + (cam.z - wz) * fz;
        return troopSkinRef.current.get(`${kind}:${dot > 0 ? "front" : "back"}`) ?? skinArmed;
      };
      // THE ANIMATED FIGURE (Nov 29 2026): a member of a race with
      // baked motion wears the clip that matches what he's DOING —
      // pickTroopAnimClip is the law (firing beats moving; run past
      // the threshold; walk; idle). His attack clock: sinceShot wraps
      // to ~0 at the moment he fires, and that edge starts the attack
      // sheet from the shot's own moment; it plays through once. His
      // speed reads off the head tracker's last stamp, lightly
      // smoothed so a threshold never strobes, and looping clips run
      // on the render clock with a per-member phase so a squad never
      // marches in lockstep. A sheet that hasn't landed yet resolves
      // null — the caller keeps the still figure (the fallback law)
      // and the load is kicked off here so the motion arrives.
      const troopAnimFigure = (
        kind: TroopType,
        key: string,
        m: { sinceShot: number },
        wx: number,
        wz: number,
        fx: number,
        fz: number,
        prev: { x: number; z: number; t: number } | undefined,
      ): FigureSkin | null => {
        const race = WORLD_CONFIG_PUBLIC.raceLock;
        if (!race || !TROOP_ANIM_ART[race]) return null;
        const dot = (cam.x - wx) * fx + (cam.z - wz) * fz;
        const facing = dot > 0 ? "front" : "back";
        let instSpeed = 0;
        if (prev && ts > prev.t) {
          instSpeed = Math.hypot(wx - prev.x, wz - prev.z) / ((ts - prev.t) / 1000);
        }
        const st = troopAnimStateRef.current.get(key) ?? { attackStart: -Infinity, prevSinceShot: 99, speed: 0 };
        st.speed = st.speed * 0.6 + instSpeed * 0.4;
        if (m.sinceShot < st.prevSinceShot - 0.001) st.attackStart = ts - m.sinceShot * 1000;
        st.prevSinceShot = m.sinceShot;
        troopAnimStateRef.current.set(key, st);
        const attackDef = troopAnimSheetDef(race, kind, facing, "attack");
        const attackMs = attackDef ? (attackDef.frames / attackDef.fps) * 1000 : 0;
        const firing = attackMs > 0 && ts - st.attackStart < attackMs;
        const clip = pickTroopAnimClip({ firing, speedMps: st.speed });
        const sheet = troopAnimSheetRef.current.get(`${kind}:${facing}:${clip}`);
        if (!sheet) {
          ensureTroopAnimSheet(kind, facing, clip);
          return null;
        }
        let phase = 0;
        for (let i = 0; i < key.length; i++) phase = (phase * 31 + key.charCodeAt(i)) % 3000;
        const elapsed = clip === "attack" ? ts - st.attackStart : ts + phase;
        const frame = troopAnimFrameAt(sheet.def, elapsed, clip !== "attack");
        return { canvas: sheet.canvas, aspect: sheet.def.frameAspect, srcRect: troopAnimFrameRect(sheet.def, frame) };
      };
      // THE CHORUS FIGURE (Chorus skins pass): a member wears his
      // kind's PAINTED body (chorus-skins.ts) — FRONT when he faces
      // the camera, BACK when he turns away (the Front Law), by the
      // same camera-dot rule the troops use. A construct's facing is
      // the hero it engages: it advances on him and shoots at him, so
      // its front is toward him. Until a kind's painting loads (or if
      // it failed), the member keeps the procedural canvas baked
      // above — the fallback, never a wrong kind's body.
      const chorusFigure = (m: { kind: TroopType; x: number; z: number }, flash: boolean): FigureSkin => {
        const fx = pose.x - m.x;
        const fz = pose.z - m.z;
        const dot = (cam.x - m.x) * fx + (cam.z - m.z) * fz;
        const key = `${m.kind}:${dot > 0 ? "front" : "back"}`;
        return flash
          ? (chorusFlashRef.current.get(key) ?? chorusFlash.get(m.kind)!)
          : (chorusSkinRef.current.get(key) ?? chorusSkins.get(m.kind)!);
      };
      if (partyRef.current) {
        for (const sq of partyRef.current.squads) {
          if (sq.insideBunkerId) continue;
          // The body the squad is engaging (ground-party's fire step
          // names it each frame): an engaged squad FACES its target —
          // a man shooting stands turned toward what he shoots at.
          const sqTarget = sq.targetId && fight
            ? fight.members.find((mm) => mm.id === sq.targetId && mm.state !== "dead") ?? null
            : null;
          sq.members.forEach((m, mi) => {
            const off = memberOffset(mi);
            const wx = sq.x + off.dx;
            const wz = sq.z + off.dz;
            const key = `${sq.n}:${mi}`;
            if (m.hp01 <= 0) {
              // THE FALL (Nov 29 2026): alive last frame, dead now —
              // his death sheet starts where he stands, in the facing
              // his last heading earns; the dying pass below plays it
              // out. A member never seen alive starts no death.
              if (troopAliveRef.current.delete(key)) {
                const head = troopHeadRef.current.get(key);
                const yawD = head?.yaw ?? pose.yaw;
                const dotD = (cam.x - wx) * Math.sin(yawD) + (cam.z - wz) * Math.cos(yawD);
                const facingD = dotD > 0 ? "front" : "back";
                dyingRef.current.set(key, { kind: sq.kind, x: wx, z: wz, facing: facingD, start: ts });
                ensureTroopAnimSheet(sq.kind, facingD, "death");
              }
              return;
            }
            troopAliveRef.current.add(key);
            const prev = troopHeadRef.current.get(key);
            let yaw = prev?.yaw ?? pose.yaw;
            if (sqTarget) {
              yaw = Math.atan2(sqTarget.x - wx, sqTarget.z - wz);
            } else if (prev) {
              const dx = wx - prev.x;
              const dz = wz - prev.z;
              if (dx * dx + dz * dz > 0.0009) yaw = Math.atan2(dx, dz);
            }
            troopHeadRef.current.set(key, { x: wx, z: wz, yaw, t: ts });
            const skinP = troopAnimFigure(sq.kind, key, m, wx, wz, Math.sin(yaw), Math.cos(yaw), prev)
              ?? troopFigure(sq.kind, wx, wz, Math.sin(yaw), Math.cos(yaw));
            figJobs.push({ d2: figDist2(wx, wz), run: () => {
              const r = drawFigure(skinP, wx, wz, FIGURE_HEIGHT);
              // Muzzle flash — the same star the Chorus figures speak
              // with, on the frame this member's own weapon fired
              // (his sinceShot clock, ground-party). Covering fire the
              // player can SEE (owner's grade walk, Nov 2 2026). It
              // paints inside the member's figure job (the ONE FIGURE
              // ORDER merge): the flash belongs to the body's own
              // moment in the sorted pass, not before it.
              if (r && bufCtx && m.sinceShot < 0.07) {
                const g2 = bufCtx;
                const fs = Math.max(3, r.figW * 0.66);
                g2.save();
                g2.globalCompositeOperation = "lighter";
                g2.globalAlpha = Math.max(0, 1 - m.sinceShot / 0.07);
                g2.translate(r.scx + r.figW * 0.2, r.topY + r.figH * 0.3);
                g2.rotate(((sq.n * 3 + mi) % 6) * 0.35);
                g2.drawImage(flashC, -fs / 2, -fs / 2, fs, fs);
                g2.restore();
              }
              // THE SQUAD'S MARKER SPOT (owner, Nov 2 2026's plate,
              // promoted by the Spoke Law, Nov 8 2026): one spot per
              // squad, riding its lead body, depth-tested on the
              // figure's center column with the stripes' own rule —
              // no marker floats over a squad a bunker is hiding. The
              // plate pass turns the spot into the DOM marker (symbol
              // + the squad's NAME + health strip) — the marker is
              // what the player taps for the squad's wheel, so it
              // stands exactly where the name always stood.
              if (mi === 0 && r) {
                const bp = projectPt(wx, wz, 0);
                const col = Math.max(0, Math.min(W - 1, Math.floor(r.scx)));
                if (bp && depth[col] > bp.dp + 0.05) {
                  markerCands.push({
                    cand: {
                      key: `squad-${sq.n}`,
                      text: squadDisplayName(sq),
                      tone: "ally",
                      dist: Math.hypot(sq.x - pose.x, sq.z - pose.z),
                      hp01: squadHealth01(sq),
                    },
                    cx: r.scx, topY: r.topY, lift: 4,
                  });
                }
              }
            } });
          });
          // THE SHIELD, UP (COVER ME's cover-shield): the squad's
          // job is its body between the threat and the hero — while a
          // threat lives, a steel arc stands at its front, facing the
          // threat: the covering act made visible, not a statue.
          if (sq.order === "cover-shield" && fight) {
            let threat: { x: number; z: number } | null = null;
            let tD = Infinity;
            for (const mm of fight.members) {
              if (mm.state === "dead") continue;
              const d = Math.hypot(mm.x - sq.x, mm.z - sq.z);
              if (d < tD) { tD = d; threat = mm; }
            }
            if (threat && bufCtx) {
              const g2 = bufCtx;
              const bearing = Math.atan2(threat.x - sq.x, threat.z - sq.z);
              const breathe = 0.4 + 0.12 * Math.sin(ts / 700);
              g2.save();
              g2.strokeStyle = `rgba(147,197,253,${breathe})`;
              g2.lineWidth = 2 * uiScale;
              for (const h of [0.15, 1.15]) {
                g2.beginPath();
                let started = false;
                for (let k = 0; k <= 10; k++) {
                  const a = bearing + (k / 10 - 0.5) * 1.5;
                  const p = projectPt(sq.x + Math.sin(a) * 2.4, sq.z + Math.cos(a) * 2.4, h);
                  if (!p) { started = false; continue; }
                  if (!started) { g2.moveTo(p.x, p.y); started = true; } else g2.lineTo(p.x, p.y);
                }
                g2.stroke();
              }
              g2.restore();
            }
          }
        }
      }
      // ---------- the dying (Nov 29 2026) ----------
      // A member who fell plays his death sheet ONCE at the spot
      // where he fell, in the facing he died in, then is gone — the
      // party pass above skips the dead; this pass is their last
      // moment on the field. A sheet that failed to land (or a race
      // with no baked death) ends the entry silently: the old
      // behavior, a man simply gone.
      for (const [key, d] of dyingRef.current) {
        const sheet = troopAnimSheetRef.current.get(`${d.kind}:${d.facing}:death`);
        if (!sheet) {
          if (!troopAnimLoadingRef.current.has(`${d.kind}:${d.facing}:death`)) dyingRef.current.delete(key);
          continue;
        }
        const elapsed = ts - d.start;
        const durMs = (sheet.def.frames / sheet.def.fps) * 1000;
        if (elapsed > durMs) {
          dyingRef.current.delete(key);
          continue;
        }
        const frame = troopAnimFrameAt(sheet.def, elapsed, false);
        const skinD: FigureSkin = {
          canvas: sheet.canvas,
          aspect: sheet.def.frameAspect,
          srcRect: troopAnimFrameRect(sheet.def, frame),
        };
        figJobs.push({ d2: figDist2(d.x, d.z), run: () => drawFigure(skinD, d.x, d.z, FIGURE_HEIGHT) });
      }
      // ---------- forward bases: held ground + staged troops -------
      // The ring is the base's held radius drawn ON the ground; the
      // staged troops stand in a loose line at the base's shore face
      // — built here, waiting here, on this world (Hans, Oct 26
      // 2026). Drawn on the same skin seam as every other body.
      for (const s of forwardBasesRef.current) {
        const c = normToMeters(s.x, s.y);
        const g2 = bufCtx;
        if (g2) {
          g2.save();
          g2.strokeStyle = "rgba(245,158,11,0.45)";
          g2.lineWidth = 2 * uiScale;
          g2.beginPath();
          let started = false;
          for (let k = 0; k <= 28; k++) {
            const a = (k / 28) * Math.PI * 2;
            const p = projectPt(c.x + Math.cos(a) * 60, c.z + Math.sin(a) * 60, 0.05);
            if (!p) { started = false; continue; }
            if (!started) { g2.moveTo(p.x, p.y); started = true; } else g2.lineTo(p.x, p.y);
          }
          g2.stroke();
          g2.restore();
        }
        const nFig = Math.min(8, stagedCount(s));
        // GROUND SKINS V2: the staged line wears what it IS — the
        // site's staged record carries real kinds with counts, so the
        // figures expand it in roster order and each stands in his own
        // kind's painted body, facing the shore (outward from the
        // base, -z): front to whoever approaches across the field,
        // back to whoever stands behind the line.
        const stagedKinds: TroopType[] = [];
        for (const k of TROOP_TYPES) {
          const n = s.staged[k] ?? 0;
          for (let j = 0; j < n; j++) stagedKinds.push(k);
        }
        for (let i = 0; i < nFig; i++) {
          const fx = c.x + (i - (nFig - 1) / 2) * 2.2;
          const kind = stagedKinds[i];
          const skinC = kind ? troopFigure(kind, fx, c.z - 8.5, 0, -1) : skinArmed;
          figJobs.push({ d2: figDist2(fx, c.z - 8.5), run: () => drawFigure(skinC, fx, c.z - 8.5, FIGURE_HEIGHT) });
        }
      }
      // ---------- HELD GROUND READS AS HELD (item 13a) ----------
      // Every bunker the viewer holds wears an emerald ring ON THE
      // GROUND at its footprint — a man standing in his own ground can
      // SEE that it is his, and where it ends. The forward bases above
      // wear amber; held bunkers wear emerald. The ring breathes on
      // the wind phase (Animation Law: eased, never strobing).
      {
        const g2 = bufCtx;
        if (g2) {
          const pulse = 0.34 + 0.1 * Math.sin(ts / 900);
          for (const b of scene.boxes) {
            if (b.kind !== "bunker" || b.holder !== "mine") continue;
            const rr = Math.hypot(b.hw, b.hd) + 3.5;
            g2.save();
            g2.strokeStyle = `rgba(52,211,153,${pulse})`;
            g2.lineWidth = 2 * uiScale;
            g2.beginPath();
            let started = false;
            for (let k = 0; k <= 28; k++) {
              const a = (k / 28) * Math.PI * 2;
              const p = projectPt(b.cx + Math.cos(a) * rr, b.cz + Math.sin(a) * rr, 0.05);
              if (!p) { started = false; continue; }
              if (!started) { g2.moveTo(p.x, p.y); started = true; } else g2.lineTo(p.x, p.y);
            }
            g2.stroke();
            g2.restore();
          }
          // ---------- THE PLACEMENT GHOST (items 12/13b) ----------
          // While the build panel holds a spot + a gun, the spot
          // itself answers in the world: a bright ring at the free
          // pedestal, a beacon up from it, and the gun's reach ring
          // at its true range (clamped to the visible field) — a
          // GUIDE drawn from the same TurretSpec the judge reads,
          // honest about being a guide: it shows reach, not a
          // promise of effect.
          const ghost = buildGhostRef.current;
          if (ghost) {
            const b = ghost.bunkerId
              ? scene.boxes.find((x) => x.kind === "bunker" && x.bunkerId === ghost.bunkerId)
              : undefined;
            const spec = TURRETS[ghost.kind as keyof typeof TURRETS];
            if (spec && (b || (ghost.x !== undefined && ghost.z !== undefined))) {
              // A free-placement ghost stands on the CHOSEN GROUND
              // itself; a bunker ghost stands at its pedestal line.
              const gx = ghost.x !== undefined ? ghost.x : b!.cx;
              const gz = ghost.z !== undefined ? ghost.z : b!.cz - b!.hd - 2.1;
              const gp = 0.55 + 0.3 * Math.sin(ts / 260);
              g2.save();
              g2.strokeStyle = `rgba(251,191,36,${gp})`;
              g2.lineWidth = 2.5 * uiScale;
              g2.beginPath();
              let started = false;
              for (let k = 0; k <= 24; k++) {
                const a = (k / 24) * Math.PI * 2;
                const p = projectPt(gx + Math.cos(a) * 1.6, gz + Math.sin(a) * 1.6, 0.06);
                if (!p) { started = false; continue; }
                if (!started) { g2.moveTo(p.x, p.y); started = true; } else g2.lineTo(p.x, p.y);
              }
              g2.stroke();
              // the reach ring — true range, field-clamped
              const reach = Math.min(spec.rangeM, 130);
              g2.strokeStyle = "rgba(251,191,36,0.28)";
              g2.lineWidth = 1.5 * uiScale;
              g2.beginPath();
              started = false;
              for (let k = 0; k <= 40; k++) {
                const a = (k / 40) * Math.PI * 2;
                const p = projectPt(gx + Math.cos(a) * reach, gz + Math.sin(a) * reach, 0.05);
                if (!p) { started = false; continue; }
                if (!started) { g2.moveTo(p.x, p.y); started = true; } else g2.lineTo(p.x, p.y);
              }
              g2.stroke();
              // the beacon — a pillar of light over the spot
              const b0 = projectPt(gx, gz, 0);
              const b1 = projectPt(gx, gz, 7);
              if (b0 && b1) {
                g2.strokeStyle = `rgba(251,191,36,${0.35 + 0.2 * Math.sin(ts / 260)})`;
                g2.lineWidth = 2 * uiScale;
                g2.beginPath();
                g2.moveTo(b0.x, b0.y);
                g2.lineTo(b1.x, b1.y);
                g2.stroke();
              }
              g2.restore();
            }
          }
        }
      }
      // ---------- the Chorus patrol (the first fight) ----------
      // The patrol joins the ONE FIGURE ORDER: each member's draw is
      // a job in the shared pass, painted far-to-near with the trees,
      // the hero's ring, the staged lines and the turrets when the
      // pass flushes just below — the sort this loop used to do alone
      // now orders every standing body on the ground.
      if (fight) {
        for (const m of fight.members) {
          figJobs.push({ d2: figDist2(m.x, m.z), run: () => {
          // bufCtx is a frame-scope `let`; its narrowing does not
          // survive into this closure (the merge with the skin fix's
          // tree exposed that — the body's direct bufCtx calls were
          // written for straight-line code). Alias it once, the same
          // pattern every other figure seam uses.
          const g2 = bufCtx;
          if (!g2) return;
          const metrics = FIGURE_METRICS[m.kind];
          if (m.state === "dead") {
            if (m.sinceDeath < 1.0) {
              // The machine goes down: sinking, guttering out.
              const k = m.sinceDeath;
              drawFigure(chorusFigure(m, false), m.x, m.z, metrics.height, k * metrics.height * 0.8, 1 - k * 0.5);
            } else {
              // A wreck stays where it fell: a scorch decal burned
              // into the ground, and once — smoke off the hull.
              const p = projectPt(m.x, m.z, 0);
              if (p) {
                const dw = Math.max(4, ((metrics.width * proj) / p.dp) * 1.8);
                g2.save();
                g2.globalAlpha = 0.92;
                g2.drawImage(decalC, p.x - dw / 2, p.y - dw * 0.17, dw, dw * 0.34);
                g2.restore();
              }
              if (!smokedWrecks.has(m.id)) {
                smokedWrecks.add(m.id);
                spawnPuff(m.x, m.z, 0.8, 1.1, 3.0, true, 0.5);
                spawnPuff(m.x + 0.5, m.z - 0.3, 1.2, 0.75, 3.8, true, 0.38);
              }
            }
            return;
          }
          const flash = m.sinceHit < 0.12;
          const r = drawFigure(
            chorusFigure(m, flash),
            m.x, m.z, metrics.height,
          );
          if (!r) return;
          // THE ENEMY'S NAMEPLATE (owner, Nov 2 2026): kind only — and
          // the gate in ground-nameplates decides whether this one has
          // earned it (inside sight, or in the fight). Same depth rule
          // as the body: a machine behind a bunker wears no name.
          {
            const bp = projectPt(m.x, m.z, 0);
            const col = Math.max(0, Math.min(W - 1, Math.floor(r.scx)));
            if (bp && depth[col] > bp.dp + 0.05) {
              plateSpots.push({
                cand: {
                  key: `enemy-${m.id}`,
                  text: troopLabel(m.kind),
                  tone: "enemy",
                  dist: Math.hypot(m.x - pose.x, m.z - pose.z),
                  engaged: m.sinceShot < ENGAGED_WINDOW_S || m.sinceHit < ENGAGED_WINDOW_S,
                },
                cx: r.scx, topY: r.topY, lift: 11,
              });
            }
          }
          // Muzzle flash — a star with body, the frame its weapon
          // speaks (the flat square died with the line tracers).
          if (m.sinceShot < 0.07) {
            const fs = Math.max(3, r.figW * 0.66);
            g2.save();
            g2.globalCompositeOperation = "lighter";
            g2.globalAlpha = Math.max(0, 1 - m.sinceShot / 0.07);
            g2.translate(r.scx + r.figW * 0.2, r.topY + r.figH * 0.3);
            g2.rotate((m.id.charCodeAt(0) % 6) * 0.35);
            g2.drawImage(flashC, -fs / 2, -fs / 2, fs, fs);
            g2.restore();
          }
          // A hurt machine shows it: a thin bar over the hull.
          if (m.hp01 < 1) {
            const bw = r.figW * 0.8;
            g2.fillStyle = "rgba(0,0,0,0.6)";
            g2.fillRect(r.scx - bw / 2, r.topY - 5, bw, 3);
            g2.fillStyle = m.hp01 < 0.35 ? "#f87171" : "#fbbf24";
            g2.fillRect(r.scx - bw / 2, r.topY - 5, bw * Math.max(0, m.hp01), 3);
          }
          // THE MARK (the designation, owner Nov 2 2026): the hero's
          // named victim wears a small amber diamond over his hull —
          // his squads' fire has one address, and the commander can
          // see which body carries it. (Nameplates are another
          // crew's build; this flag is the designation's own sign.)
          if (partyRef.current?.squads.some((sq) => sq.designatedId === m.id)) {
            const ms = Math.max(4 * uiScale, r.figW * 0.22);
            const mx = r.scx;
            const my = r.topY - ms - 7;
            g2.save();
            g2.fillStyle = "rgba(251,191,36,0.95)";
            g2.beginPath();
            g2.moveTo(mx, my - ms);
            g2.lineTo(mx + ms * 0.7, my);
            g2.lineTo(mx, my + ms);
            g2.lineTo(mx - ms * 0.7, my);
            g2.closePath();
            g2.fill();
            g2.restore();
          }
          } });
        }
        // The figure pass paints BEFORE the combat light — the order
        // the Chorus always had against the bolts and bursts below.
        flushFigures();
        // Bolts — bodies of light with volume and a hot head,
        // stretched muzzle-to-target. (The 2px line tracer died
        // here — owner hardening, Oct 25 2026: no pew-pew lines.)
        for (let i = tracers.length - 1; i >= 0; i--) {
          const tr = tracers[i];
          tr.ttl -= dt;
          if (tr.ttl <= 0) {
            tracers.splice(i, 1);
            continue;
          }
          const a = projectPt(tr.x1, tr.z1, tr.h1);
          const b = projectPt(tr.x2, tr.z2, tr.h2);
          if (!a || !b) continue;
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len < 2) continue;
          const lifeK = tr.ttl / tr.max;
          const wdt = Math.max(2.5, Math.min(17, 150 / a.dp)) * (0.7 + 0.3 * lifeK) * uiScale;
          bufCtx.save();
          bufCtx.globalCompositeOperation = "lighter";
          bufCtx.globalAlpha = Math.min(1, lifeK * 1.7);
          bufCtx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
          bufCtx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
          bufCtx.drawImage(boltC, -len / 2, -wdt / 2, len, wdt);
          bufCtx.restore();
        }
        // THE LASER (crosshair build, Nov 21 2026): the scope's beam,
        // muzzle to aim point, standing while the reticle stands.
        // Holo cyan while the gun bears; warm red while the
        // crosshair holds a body, the reticle's own state language.
        // Painted here, in the buffer the bolts use, so both engines
        // carry it (on the GPU path this buffer is the post-figure
        // overlay).
        //
        // HOLOGRAPHIC BODY (hud fix, Nov 22 2026 — the owner: the
        // beam as it rendered "is not a holographic laser"): two flat
        // strokes read as a chalk line, not projected light. The beam
        // now carries a BODY — a wide outer glow, a translucent mid,
        // and a bright core, each a gradient that breathes down the
        // beam's length (strong at the muzzle, softening toward the
        // strike), a gentle shimmer so the light feels projected,
        // and a soft bloom where it lands. Same state colors, same
        // seam — the reticle's glass and the beam are one instrument.
        if (laserSeg.live) {
          const la = projectPt(laserSeg.x1, laserSeg.z1, laserSeg.h1);
          const lb = projectPt(laserSeg.x2, laserSeg.z2, laserSeg.h2);
          if (lb) {
            // A muzzle behind the camera plane (the ship at climb,
            // the hero at the lens) starts the beam at the view's
            // foot — the beam still lands where the gun bears.
            const sx = la ? la.x : W / 2;
            const sy = la ? la.y : H + 4;
            const beamLen = Math.hypot(lb.x - sx, lb.y - sy);
            if (beamLen > 2) {
              const core = laserSeg.hot ? "254,202,202" : "207,250,254";
              const mid = laserSeg.hot ? "248,113,113" : "103,232,249";
              const shimmer = 0.9 + 0.1 * Math.sin(Date.now() / 90);
              const bctx = bufCtx;
              const beamPath = () => {
                bctx.beginPath();
                bctx.moveTo(sx, sy);
                bctx.lineTo(lb.x, lb.y);
              };
              const beamGrad = (a0: number, a1: number, a2: number, rgb: string) => {
                const gr = bctx.createLinearGradient(sx, sy, lb.x, lb.y);
                gr.addColorStop(0, `rgba(${rgb},${a0})`);
                gr.addColorStop(0.7, `rgba(${rgb},${a1})`);
                gr.addColorStop(1, `rgba(${rgb},${a2})`);
                return gr;
              };
              bufCtx.save();
              bufCtx.globalCompositeOperation = "lighter";
              bufCtx.lineCap = "round";
              // The outer glow — wide, faint, projected light's halo.
              bufCtx.strokeStyle = beamGrad(0.30 * shimmer, 0.17, 0.08, mid);
              bufCtx.lineWidth = Math.max(7, 11 * uiScale);
              beamPath();
              bufCtx.stroke();
              // The mid body — the beam's translucent substance.
              bufCtx.strokeStyle = beamGrad(0.5 * shimmer, 0.34, 0.2, mid);
              bufCtx.lineWidth = Math.max(3.5, 5.5 * uiScale);
              beamPath();
              bufCtx.stroke();
              // The core — near-solid at the muzzle, soft at the tip.
              bufCtx.strokeStyle = beamGrad(0.95, 0.85, 0.7, core);
              bufCtx.lineWidth = Math.max(1.4, 2 * uiScale);
              beamPath();
              bufCtx.stroke();
              // The strike bloom — light pooling where the beam lands.
              const bloomR = Math.max(6, 10 * uiScale);
              const rg = bufCtx.createRadialGradient(lb.x, lb.y, 0, lb.x, lb.y, bloomR);
              rg.addColorStop(0, `rgba(${core},0.5)`);
              rg.addColorStop(1, `rgba(${mid},0)`);
              bufCtx.fillStyle = rg;
              bufCtx.beginPath();
              bufCtx.arc(lb.x, lb.y, bloomR, 0, Math.PI * 2);
              bufCtx.fill();
              bufCtx.fillStyle = `rgba(${core},0.95)`;
              bufCtx.beginPath();
              bufCtx.arc(lb.x, lb.y, Math.max(2, 3 * uiScale), 0, Math.PI * 2);
              bufCtx.fill();
              bufCtx.restore();
            }
          }
        }
        // Impact bursts — the round arrives as a bloom that opens
        // on an ease and settles, never a pop.
        for (let i = bursts.length - 1; i >= 0; i--) {
          const bu = bursts[i];
          bu.ttl -= dt;
          if (bu.ttl <= 0) {
            bursts.splice(i, 1);
            continue;
          }
          const k = 1 - bu.ttl / bu.max;
          const p = projectPt(bu.x, bu.z, bu.h);
          if (!p) continue;
          const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
          if (depth[colC] < p.dp - 0.4) continue;
          const size = ((bu.size * proj) / p.dp) * (0.55 + 0.75 * easeOutCubic(k));
          bufCtx.save();
          bufCtx.globalCompositeOperation = "lighter";
          bufCtx.globalAlpha = Math.pow(1 - k, 1.4);
          bufCtx.drawImage(sparkC, p.x - size / 2, p.y - size / 2, size, size);
          bufCtx.restore();
        }
        // ---------- THE FIELDS, DRAWN (turret-fire, Nov 18 2026) ----
        // The EMP + Graviton throw no shot — their fire IS the field,
        // and until tonight the ground drew nothing of it: the player
        // watched his two biggest turrets stand mute while they
        // worked (Hans, Nov 15 2026: "I didn't see anything shoot").
        // This pass reads the judge's own emitter list — the same
        // groundFieldEmitters over the same boxes stepFight steps —
        // so the light and the effect are one event (the field
        // Truth Law): a breathing arc of glow beads where the field's
        // rim crosses the ground in view, and a glow standing on the
        // emitter's head, in the family's colors (EMP pale cyan,
        // Graviton violet). Combat light is bodies, never stroked
        // lines — the rim is stamped sprites, like the barrier's
        // ripples, depth-tested by the same column read.
        if (fight && fight.phase === "fighting") {
          const emitters = groundFieldEmitters(scene.boxes);
          if (emitters.length > 0) {
            const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 480);
            bufCtx.save();
            bufCtx.globalCompositeOperation = "lighter";
            for (const em of emitters) {
              const glowC = em.kind === "emp-turret" ? fieldGlowCyanC : fieldGlowVioletC;
              const head = projectPt(em.x, em.y, 2.2);
              if (head) {
                const colC = Math.max(0, Math.min(W - 1, Math.floor(head.x)));
                if (!(depth[colC] < head.dp - 0.4)) {
                  const gs = Math.max(10, Math.min(90, 900 / head.dp)) * uiScale * (0.85 + 0.3 * pulse);
                  bufCtx.globalAlpha = 0.5 + 0.3 * pulse;
                  bufCtx.drawImage(glowC, head.x - gs / 2, head.y - gs / 2, gs, gs);
                }
              }
              const R = fieldRadiusM(em.kind);
              const BEADS = 128;
              for (let bi = 0; bi < BEADS; bi++) {
                const a = (bi / BEADS) * Math.PI * 2;
                const p = projectPt(em.x + Math.cos(a) * R, em.y + Math.sin(a) * R, 0.35);
                if (!p) continue;
                if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) continue;
                const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
                if (depth[colC] < p.dp - 0.4) continue;
                const bs = Math.max(3, Math.min(30, 700 / p.dp)) * uiScale;
                bufCtx.globalAlpha = 0.34 + 0.26 * pulse;
                bufCtx.drawImage(glowC, p.x - bs / 2, p.y - bs / 2, bs, bs);
              }
            }
            bufCtx.restore();
          }
        }
        // ---------- THE OPTICS ON THE FIELD ----------
        // The selected gun wears a breathing ring at its base; every
        // queued target wears a turning diamond in its family's
        // color; commanded shells ride their arcs in the open; and
        // the God's Eye arrives as a column of light — a shaft from
        // the sky to the struck point with a bloom where orbit meets
        // earth (the door-guidance pillar's technique, turned to war).
        {
          const o = opticsRef.current;
          if (o && o.on && fight) {
            const sel = o.selectedId ? opticsSeat(o, o.selectedId) : null;
            if (sel && sel.kind !== "gods-eye") {
              const c0 = projectPt(sel.x, sel.z, 0.3);
              const edge = projectPt(sel.x + 2.4, sel.z, 0.3);
              if (c0 && edge) {
                const colC = Math.max(0, Math.min(W - 1, Math.floor(c0.x)));
                if (!(depth[colC] < c0.dp - 0.4)) {
                  const rx = Math.abs(edge.x - c0.x);
                  if (rx > 3) {
                    bufCtx.save();
                    bufCtx.globalCompositeOperation = "lighter";
                    bufCtx.globalAlpha = 0.5 + 0.25 * Math.sin(ts / 260);
                    bufCtx.strokeStyle = OPTICS_FAMILY_COLOR[sel.family];
                    bufCtx.lineWidth = 2.5 * uiScale;
                    bufCtx.beginPath();
                    bufCtx.ellipse(c0.x, c0.y, rx, rx * 0.36, 0, 0, Math.PI * 2);
                    bufCtx.stroke();
                    bufCtx.restore();
                  }
                }
              }
            }
            for (const seat of o.seats) {
              const q = o.cycles.get(seat.id)?.queued;
              if (!q) continue;
              let tx = q.x;
              let tz = q.z;
              if (q.memberId) {
                const m = fight.members.find((mm) => mm.id === q.memberId);
                if (m && m.state !== "dead") {
                  tx = m.x;
                  tz = m.z;
                }
              }
              const p = projectPt(tx, tz, 0.35);
              if (!p) continue;
              const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
              if (depth[colC] < p.dp - 0.4) continue;
              const s = Math.max(9, Math.min(46, 620 / p.dp)) * uiScale;
              const ang = ts / 320;
              bufCtx.save();
              bufCtx.strokeStyle = OPTICS_FAMILY_COLOR[seat.family];
              bufCtx.globalAlpha = 0.92;
              bufCtx.lineWidth = 2 * uiScale;
              bufCtx.beginPath();
              for (let vi = 0; vi < 4; vi++) {
                const a = ang + (vi * Math.PI) / 2;
                const vx = p.x + Math.cos(a) * s;
                const vy = p.y + Math.sin(a) * s * 0.62;
                if (vi === 0) bufCtx.moveTo(vx, vy);
                else bufCtx.lineTo(vx, vy);
              }
              bufCtx.closePath();
              bufCtx.stroke();
              bufCtx.globalCompositeOperation = "lighter";
              const dot = Math.max(4, s * 0.36);
              bufCtx.drawImage(sparkC, p.x - dot / 2, p.y - dot / 2, dot, dot);
              bufCtx.restore();
            }
          }
          if (fight) {
            for (const sh of shells) {
              const remain = sh.at - fight.t;
              if (remain < 0 || sh.dur <= 0) continue;
              const k = 1 - remain / sh.dur;
              const dist = Math.hypot(sh.x2 - sh.x1, sh.z2 - sh.z1);
              const shellAt = (kk: number) => {
                const x = sh.x1 + (sh.x2 - sh.x1) * kk;
                const z = sh.z1 + (sh.z2 - sh.z1) * kk;
                const h = 2.4 + (0.7 - 2.4) * kk + Math.sin(Math.PI * kk) * (5 + dist * 0.09);
                return projectPt(x, z, h);
              };
              const p = shellAt(k);
              if (!p) continue;
              const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
              if (depth[colC] < p.dp - 0.4) continue;
              const size = Math.max(4, Math.min(26, 300 / p.dp)) * uiScale;
              bufCtx.save();
              bufCtx.globalCompositeOperation = "lighter";
              bufCtx.globalAlpha = 0.95;
              bufCtx.drawImage(sparkC, p.x - size / 2, p.y - size / 2, size, size);
              const ghost = shellAt(Math.max(0, k - 0.07));
              if (ghost) {
                bufCtx.globalAlpha = 0.35;
                bufCtx.drawImage(sparkC, ghost.x - size / 2, ghost.y - size / 2, size, size);
              }
              bufCtx.restore();
            }
          }
          for (let i = beams.length - 1; i >= 0; i--) {
            const bm = beams[i];
            const age = (performance.now() - bm.at) / 1000;
            if (age > 0.85) {
              beams.splice(i, 1);
              continue;
            }
            const base = projectPt(bm.x, bm.z, 0);
            if (!base) continue;
            const colC = Math.max(0, Math.min(W - 1, Math.floor(base.x)));
            if (depth[colC] < base.dp - 0.4) continue;
            const topP = projectPt(bm.x, bm.z, 70) ?? { x: base.x, y: base.y - H * 0.75, dp: base.dp };
            const env = age < 0.08 ? age / 0.08 : 1 - (age - 0.08) / 0.77;
            const alpha = Math.max(0, Math.min(1, env));
            const wCore = Math.max(3, Math.min(30, 340 / base.dp)) * uiScale;
            const wHalo = wCore * 3.4;
            const grad = bufCtx.createLinearGradient(0, topP.y, 0, base.y);
            grad.addColorStop(0, "rgba(254,240,138,0)");
            grad.addColorStop(0.55, "rgba(253,224,71,0.55)");
            grad.addColorStop(1, "rgba(255,251,235,0.95)");
            bufCtx.save();
            bufCtx.globalCompositeOperation = "lighter";
            bufCtx.globalAlpha = alpha;
            bufCtx.fillStyle = grad;
            bufCtx.fillRect(base.x - wHalo / 2, topP.y, wHalo, Math.max(1, base.y - topP.y));
            bufCtx.globalAlpha = alpha * 0.92;
            bufCtx.fillStyle = "rgba(255,255,255,0.92)";
            bufCtx.fillRect(base.x - wCore / 2, topP.y, wCore, Math.max(1, base.y - topP.y));
            const bloom = Math.max(18, Math.min(120, 2600 / base.dp)) * (0.7 + 0.5 * alpha) * uiScale;
            bufCtx.globalAlpha = alpha * 0.9;
            bufCtx.drawImage(sparkC, base.x - bloom / 2, base.y - bloom / 2, bloom, bloom);
            bufCtx.restore();
          }
        }
      }

      // ---------- THE BARRIER ANSWERS: contact ripples ---------------
      // An expanding ring of ember light where a body met the edge —
      // spark beads stamped along an ellipse (combat light is bodies,
      // never stroked lines), easing out and settling like a wave off
      // a shore. Sized in world meters, so it reads at third-person
      // distance: that is the point — the commander SEES the troop
      // touch the barrier, he does not have to be standing in it.
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.ttl -= dt;
        if (rp.ttl <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        const k = 1 - rp.ttl / rp.max;
        const c0 = projectPt(rp.x, rp.z, 0.3);
        if (!c0) continue;
        const colC = Math.max(0, Math.min(W - 1, Math.floor(c0.x)));
        if (depth[colC] < c0.dp - 0.4) continue;
        const radius = 0.4 + 3.1 * easeOutCubic(k);
        const edge = projectPt(rp.x + radius, rp.z, 0.3);
        if (!edge) continue;
        const rx = Math.abs(edge.x - c0.x);
        if (rx < 3) continue;
        const ry = rx * 0.36;
        const bead = Math.max(3, rx * 0.34);
        const alpha = Math.pow(1 - k, 1.25) * 0.9;
        bufCtx.save();
        bufCtx.globalCompositeOperation = "lighter";
        bufCtx.globalAlpha = alpha;
        const BEADS = 16;
        for (let bi = 0; bi < BEADS; bi++) {
          const a = (bi / BEADS) * Math.PI * 2 + k * 0.6;
          const bx = c0.x + Math.cos(a) * rx;
          const by = c0.y + Math.sin(a) * ry;
          bufCtx.drawImage(sparkC, bx - bead / 2, by - bead / 2, bead, bead);
        }
        // The heart-flash at the strike point, early in the ring's life.
        if (k < 0.35) {
          const fs = bead * (1.6 - k * 1.7);
          bufCtx.globalAlpha = alpha * (1 - k / 0.35);
          bufCtx.drawImage(sparkC, c0.x - fs / 2, c0.y - fs / 2, fs, fs);
        }
        bufCtx.restore();
      }

      // The no-fight frame's figure flush (in a fight the pass
      // already flushed ahead of the bolts; this call then finds the
      // array empty and does nothing).
      flushFigures();

      // ---------- WAYPOINTS: arrival + the horizon triangle ----------
      // Arrival is judged HERE, on the loop, not on any window's
      // state: whichever nav mode he runs, disc open or shut, the
      // route advances when he reaches the mark (the judge itself
      // lives in game/waypoints.ts and fires once per seat).
      wpTickAcc += dt;
      if (wpTickAcc >= 0.25) {
        wpTickAcc = 0;
        wpArrivalKeyRef.current();
      }
      // THE HORIZON TRIANGLE (owner, Nov 9 2026 — minimal nav):
      // toggled down, the whole navigation system is ONE triangle
      // on the horizon that he is headed to, always: it leans
      // across the top band toward the active mark's bearing
      // (the door arrow's own lean math, on the horizon line) and
      // carries the true distance. In full mode it stands down —
      // the panel, the scope and the course read carry the road.
      {
        const wrap = navArrowWrapRef.current;
        if (wrap) {
          const aw = navModeRef.current === "minimal" ? activeWaypoint(wpBookRef.current) : null;
          if (aw) {
            const bearing = Math.atan2(aw.x - pose.x, aw.z - pose.z);
            const rel = bearing - pose.yaw;
            const sectors = beachhead.sectors?.length ?? 1;
            const spanX = Math.max(1, sectors) * SECTION_M;
            const distTrue = Math.hypot(
              (aw.x - pose.x) * (spanX / FIELD_W),
              (aw.z - pose.z) * (SECTION_M / FIELD_D),
            );
            wrap.style.opacity = "1";
            wrap.style.left = `${50 + Math.max(-1, Math.min(1, Math.sin(rel))) * 40}%`;
            if (navArrowRef.current) {
              navArrowRef.current.style.transform = `rotate(${rel.toFixed(3)}rad)`;
            }
            if (navArrowLabelRef.current) {
              navArrowLabelRef.current.textContent = `${aw.name} · ${Math.round(distTrue)} m`;
            }
          } else {
            wrap.style.opacity = "0";
          }
        }
      }

      // ---------- THE WAY HOME: door guidance -----------------------
      // While guidance lives (an exit was asked for away from the
      // door — NO DEATH-DODGE: asking answers, it never leaves), the
      // way home is LIT: a pillar of light stands on the command
      // center — visible across the field — and the screen-edge arrow
      // leans toward the door with the distance on it. Reaching the
      // door retires the guidance by itself.
      if (doorGuideRef.current && atDoor(scene, pose.x, pose.z)) {
        doorGuideRef.current = false;
      }
      const guideNow = doorGuideRef.current;
      if (guideNow !== gateMirrorOn) {
        gateMirrorOn = guideNow;
        setDoorGate(guideNow);
      }
      if (guideNow) {
        const g2 = bufCtx;
        const dBase = projectPt(scene.door.x, scene.door.z, 0);
        const dTop = projectPt(scene.door.x, scene.door.z, 15);
        if (g2 && dBase && dTop && dTop.y < dBase.y) {
          const bw2 = Math.max(2.5, Math.min(16, 150 / dBase.dp)) * uiScale;
          const pulse = 0.3 + 0.1 * Math.sin(ts / 1000 * 2.1);
          const grad = g2.createLinearGradient(0, dTop.y, 0, dBase.y);
          grad.addColorStop(0, "rgba(150,220,255,0)");
          grad.addColorStop(0.72, `rgba(150,220,255,${pulse.toFixed(3)})`);
          grad.addColorStop(1, `rgba(200,238,255,${(pulse + 0.25).toFixed(3)})`);
          g2.save();
          g2.globalCompositeOperation = "lighter";
          g2.fillStyle = grad;
          g2.fillRect(dBase.x - bw2 / 2, dTop.y, bw2, dBase.y - dTop.y);
          g2.restore();
        }
        const arrow = doorArrowRef.current;
        if (arrow) {
          const bearing = Math.atan2(scene.door.x - pose.x, scene.door.z - pose.z);
          const rel = bearing - pose.yaw;
          const dist = Math.hypot(scene.door.x - pose.x, scene.door.z - pose.z);
          arrow.style.opacity = "1";
          arrow.style.left = `${50 + Math.max(-1, Math.min(1, Math.sin(rel))) * 36}%`;
          arrow.style.transform = `translateX(-50%) rotate(${(rel - Math.PI / 2).toFixed(3)}rad)`;
          if (doorDistRef.current) doorDistRef.current.textContent = `${Math.round(dist)} m`;
        }
      } else if (doorArrowRef.current) {
        doorArrowRef.current.style.opacity = "0";
      }

      // ---------- THE DOOR BEACON (owner ruling, Nov 20 2026,
      // corrected the same night) --------------------------------
      // The first shape rang ONCE on the crossing in — the owner
      // graded it a failure in his own words ("that little ding
      // dong didn't do shit"): too short, too easy to miss. The
      // corrected law is POSITIONAL: while the player stands
      // INSIDE the door's range the doorbell repeats as a steady
      // beacon, and the moment he steps out it stops — no tail,
      // no final ding. Sound AND visual, each complete alone:
      // under heavy fire a man is not watching for the door, and
      // a deaf man cannot hear the bell; between the two, nobody
      // inside the radius can miss that the exit is in reach. The
      // loop asserts the truth every frame — start in range, stop
      // out — so an unmute mid-stand resumes the beacon and a
      // step out silences it, each within a frame. A FALLEN hero
      // is out of the law entirely: his books are written, the
      // door offers him nothing (the prompt's own rule, below),
      // and the beacon does not call to him. The FLARE still
      // fires on the entry crossing alone — the visual accent —
      // seeded by doorArmInit so spawning at the door (arriving,
      // not crossing) lights no flare.
      {
        const inRangeNow = atDoor(scene, pose.x, pose.z) && fightRef.current?.phase !== "fallen";
        if (!doorArmInitRef.current) {
          doorArmInitRef.current = true;
          doorInRangeRef.current = inRangeNow;
        } else if (inRangeNow && !doorInRangeRef.current) {
          doorInRangeRef.current = true;
          doorFlareUntilRef.current = ts + 1600;
        } else if (!inRangeNow) {
          doorInRangeRef.current = false;
        }
        if (inRangeNow) sound.doorBeaconStart();
        else sound.doorBeaconStop();
        // THE FLARE: the door lights as the bell rings — a bright
        // pillar flash + an expanding ring at her feet, drawn on
        // the same pass as the guidance pillar, fading over ~1.6 s.
        if (ts < doorFlareUntilRef.current) {
          const g4 = bufCtx;
          const fBase = projectPt(scene.door.x, scene.door.z, 0);
          const fTop = projectPt(scene.door.x, scene.door.z, 15);
          if (g4 && fBase && fTop && fTop.y < fBase.y) {
            const k = 1 - (doorFlareUntilRef.current - ts) / 1600; // 0 → 1
            const fade = 1 - k;
            const bw4 = Math.max(3.5, Math.min(22, 200 / fBase.dp)) * uiScale;
            const grad4 = g4.createLinearGradient(0, fTop.y, 0, fBase.y);
            grad4.addColorStop(0, "rgba(255,240,190,0)");
            grad4.addColorStop(0.7, `rgba(255,240,190,${(0.55 * fade).toFixed(3)})`);
            grad4.addColorStop(1, `rgba(255,250,220,${(0.9 * fade).toFixed(3)})`);
            g4.save();
            g4.globalCompositeOperation = "lighter";
            g4.fillStyle = grad4;
            g4.fillRect(fBase.x - bw4 / 2, fTop.y, bw4, fBase.y - fTop.y);
            // The ring: her threshold blooms outward as it fades.
            const rr = (2 + k * 9) * Math.max(0.6, Math.min(3, 60 / fBase.dp)) * uiScale;
            g4.beginPath();
            g4.ellipse(fBase.x, fBase.y, rr, rr * 0.38, 0, 0, Math.PI * 2);
            g4.strokeStyle = `rgba(255,244,200,${(0.85 * fade).toFixed(3)})`;
            g4.lineWidth = Math.max(1.5, 3 * fade);
            g4.stroke();
            g4.restore();
          }
        }
      }

      // THE DOOR'S OWN OFFER (NO DEATH-DODGE): the step-through
      // stands exactly while the hero stands AT the door — and not
      // for the fallen: a hero down on the doorstep has already had
      // his books written by the Fall; he is offered nothing. Being
      // in this radius is NOT being through: the fight steps damage
      // on every frame until the tap, and the tap is the player's.
      if (doorPromptRef.current) {
        const atIt = atDoor(scene, pose.x, pose.z) && fightRef.current?.phase !== "fallen";
        const want = atIt ? "block" : "none";
        if (doorPromptRef.current.style.display !== want) doorPromptRef.current.style.display = want;
      }

      // THE PLANT OFFER (Site Build Phase 2): standing at an
      // unclaimed deposit offers the plant — the hero plants the
      // machine in person, at the deposit, exactly like the door's
      // step is offered at the door. The loop drives visibility;
      // React owns the tap, which reports the hero's own pose for
      // the server verb's range check.
      if (plantPromptRef.current) {
        let target: number | null = null;
        if (fightRef.current?.phase !== "fallen") {
          let best = EXTRACTOR_PLANT_RANGE_M;
          for (const d of plantRef.current.deposits) {
            if (d.claimed) continue;
            const dist = Math.hypot(pose.x - d.x, pose.z - d.z);
            if (dist <= best) { best = dist; target = d.idx; }
          }
        }
        plantRef.current.target = target;
        const want = target !== null ? "block" : "none";
        if (plantPromptRef.current.style.display !== want) plantPromptRef.current.style.display = want;
      }

      // ---------- FORWARD BASE DOORS --------------------------------
      // A base's one door is its shore face (the Ground Door Law —
      // in and out the same door). Standing at it offers the way in;
      // the loop drives the prompt's visibility, React owns the tap.
      {
        let nearId: string | null = null;
        for (const s of forwardBasesRef.current) {
          const c = normToMeters(s.x, s.y);
          const dx = Math.max(0, Math.abs(pose.x - c.x) - 1.6);
          const dz = Math.abs(pose.z - (c.z - 6));
          if (Math.hypot(dx, dz) <= 3) { nearId = s.id; break; }
        }
        fbDoorSiteRef.current = nearId;
        const el = fbDoorRef.current;
        if (el) el.style.display = nearId ? "flex" : "none";
        const nearName = nearId
          ? (forwardBasesRef.current.find((s) => s.id === nearId)?.name ?? null)
          : null;
        if (nearName !== fbDoorNameRef.current) {
          fbDoorNameRef.current = nearName;
          setFbDoorName(nearName);
        }
      }

      // ---------- STANDING TURRETS — the in-person door ------------
      // Walk up to one of your OWN standing guns and the ground
      // offers its card (the same card the satellite opens — one
      // card, two doors). The loop drives the prompt; React owns
      // the tap. Only `gp-` boxes (fielded pack turrets) qualify —
      // they are the commander's own machines by construction.
      {
        let nearTid: string | null = null;
        for (const box of scene.boxes) {
          if (box.kind !== "turret" || !box.id.startsWith("gp-")) continue;
          if (Math.hypot(pose.x - box.cx, pose.z - box.cz) <= 3.5) {
            nearTid = box.id.slice(3);
            break;
          }
        }
        turretNearRef.current = nearTid;
        const el = turretPromptRef.current;
        if (el) el.style.display = nearTid ? "flex" : "none";
        const nearRec = nearTid
          ? (packStateRef.current?.fielded ?? []).find((f) => f.id === nearTid) ?? null
          : null;
        const nearName = nearRec ? (turretPackSpec(nearRec.kind)?.name ?? nearRec.kind) : null;
        if (nearName !== turretNearNameRef.current) {
          turretNearNameRef.current = nearName;
          setTurretNearName(nearName);
        }
      }

      // ---------- VEHICLES — the in-person door (scene joinery) ---
      // Standing at his own parked buggy or his LANDED ship offers
      // the machine's radial wheel — the same loop-driven prompt
      // contract as the turret door above. Foot mode only: seated,
      // the Machines panel carries the door. A downed ship is a
      // wreck — no wheel (stranded-recovery fix, Nov 22 2026: but
      // her RECOVERY door stands at her side all the same — the tow
      // that fetches a wreck home is called from that window, and a
      // man standing at his wreck with no door to it is stranded
      // by the prompt, not by the ship). Radii read as "at the
      // machine": the buggy is a car, the ship is a hull you stand
      // beside.
      {
        let nearVeh: VehicleId | null = null;
        let nearDown = false;
        const vehNow = vehRef.current;
        if (vehPropsRef.current.enableVehicles && vehNow.mode === "foot") {
          const b = vehNow.buggy;
          const sh = vehNow.ship;
          if (b && Math.hypot(pose.x - b.x, pose.z - b.z) <= 4) nearVeh = "buggy";
          if (sh && Math.hypot(pose.x - sh.x, pose.z - sh.z) <= 6) {
            if (sh.mode === "parked") nearVeh = "ship";
            else if (sh.mode === "down") { nearVeh = "ship"; nearDown = true; }
          }
        }
        vehNearRef.current = nearVeh;
        if (nearVeh !== vehNearKindRef.current) {
          vehNearKindRef.current = nearVeh;
          setVehNearKind(nearVeh);
        }
        if (nearDown !== vehNearDownRef.current) {
          vehNearDownRef.current = nearDown;
          setVehNearDown(nearDown);
        }
        const el = vehPromptRef.current;
        if (el) el.style.display = nearVeh ? "flex" : "none";
        const nearVehName = nearVeh === "buggy"
          ? vehPropsRef.current.buggyName
          : nearVeh === "ship"
            ? vehPropsRef.current.shipName
            : null;
        if (nearVehName !== vehNearNameRef.current) {
          vehNearNameRef.current = nearVehName;
          setVehNearName(nearVehName);
        }
      }

      // ---------- BUGGY LOAD — the door where he stands ----------
      // Beside his buggy with his ship LANDED on this ground, the
      // LOAD door stands; with the buggy aboard and the ship landed
      // beside him, the UNLOAD door stands. Foot mode, at the
      // machines — the same radii as the wheel door. The offer is
      // only the door: tapping fires the recovery verb and the
      // server's verdict (or its refusal line) is the receipt.
      {
        let offer: "load" | "unload" | null = null;
        const vehNow = vehRef.current;
        const vpNow = vehPropsRef.current;
        if (vpNow.enableVehicles && vpNow.onRecoveryVerb && vehNow.mode === "foot") {
          const b = vehNow.buggy;
          const sh = vehNow.ship;
          const shipLandedHere = !!sh && sh.mode === "parked";
          const nearShip = shipLandedHere && Math.hypot(pose.x - sh!.x, pose.z - sh!.z) <= 6;
          if (vpNow.aboard) {
            if (nearShip) offer = "unload";
          } else if (b && shipLandedHere) {
            const nearBuggy = Math.hypot(pose.x - b.x, pose.z - b.z) <= 4;
            if (nearBuggy || nearShip) offer = "load";
          }
        }
        if (offer !== loadOfferRef.current) {
          loadOfferRef.current = offer;
          setLoadOffer(offer);
        }
        const el = loadPromptRef.current;
        if (el) el.style.display = offer ? "flex" : "none";
      }

      // ---------- the figure (third person) — the skin seam ----------
      // In a machine the hero does not stand beside it: he is IN it,
      // and the machine's own sprite (the figure pass) carries him.
      if (camModeRef.current === "third" && vehRef.current.mode === "foot") {
        const relX = pose.x - cam.x;
        const relZ = pose.z - cam.z;
        const depthPerp = relX * sinY + relZ * cosY;
        if (depthPerp > 1.1) {
          const lat = relX * cosY - relZ * sinY;
          const scx = cxB + (lat * proj) / depthPerp;
          const lift = Math.abs(Math.sin(bobPhase)) * 0.05 * bobAmp;
          // The drawn silhouette IS the priced profile (one posture,
          // one profile — the view draws what the judge prices): a
          // prone hero lies at prone height, a jump lifts the feet.
          const figHeightNow = FIGURE_HEIGHT * (profile.heightM / STAND_TARGET_HEIGHT);
          const heroGround = terrain.at(pose.x, pose.z);
          const botY = hy + ((cam.height - heroGround - lift - posture.feetY) * proj) / depthPerp;
          let topY = hy - ((figHeightNow + posture.feetY + heroGround - cam.height) * proj) / depthPerp - (lift * proj) / depthPerp;
          // In a fight the hero stands ARMED (the weapon on the figure);
          // fallen, the body crumples where it dropped (THE FALL).
          // THE REAL SKIN (item 10): when the posted hero's painted art
          // has loaded, IT stands here — front when the camera faces
          // him, back when it stands behind him (the Hero Skin Front
          // Law: another player staring him in the eye sees the FRONT).
          // Until/unless art exists for his hero, the procedural
          // figure below is what stands — named as such in the wave
          // report, never quietly passed off as the real skin.
          const heroSkin = (() => {
            const real = heroSkinRef.current;
            if (real) {
              const fx = Math.sin(pose.yaw);
              const fz = Math.cos(pose.yaw);
              const dot = (cam.x - pose.x) * fx + (cam.z - pose.z) * fz;
              return dot > 0 ? real.front : real.back;
            }
            return fight ? skinArmed : skin;
          })();
          if (fight?.phase === "fallen" && fallenAt > 0) {
            const k = Math.min(1, (performance.now() - fallenAt) / 450);
            topY = botY - (botY - topY) * (1 - k * 0.62);
          }
          const figH = botY - topY;
          const figW = figH * heroSkin.aspect;
          const x0 = scx - figW / 2;
          if (gpuNow) {
            // THE GPU HERO: the same silhouette as one billboard —
            // the fallen squash is already priced into figH above,
            // so the billboard's meter height is read back off the
            // pixels the classic math produced.
            gpuEllipseQuad(scx, botY, figW * 0.42, Math.max(1.5, figH * 0.045), 0x000000, 0.42, depthPerp);
            const botM = lift + posture.feetY;
            gpuNow.figure({
              tex: heroSkin.canvas,
              wx: pose.x, wz: pose.z,
              baseH: heroGround,
              rightX: cosY, rightZ: -sinY,
              widthM: (figW * depthPerp) / proj,
              botM,
              topM: botM + (figH * depthPerp) / proj,
              u0: 0, v0: 0, u1: 1, v1: 1,
              alpha: 1,
              dp: depthPerp,
            });
          } else {
          // contact shadow
          bufCtx.fillStyle = "rgba(0,0,0,0.42)";
          bufCtx.beginPath();
          bufCtx.ellipse(scx, botY, figW * 0.42, Math.max(1.5, figH * 0.045), 0, 0, Math.PI * 2);
          bufCtx.fill();
          // depth-tested stripes against the wall pass — span-aware
          // like drawFigure: a nearer box hides only the rows its
          // own drawn span covers, never the hero's full height.
          const stripeW = Math.max(2, Math.round(figW / 30));
          const figBot = topY + figH;
          const heroCtx = bufCtx;
          const drawHeroSeg = (sx: number, srcX: number, srcW: number, y0: number, y1: number) => {
            if (y1 - y0 < 1) return;
            const srcY = ((y0 - topY) / figH) * heroSkin.canvas.height;
            const srcH = ((y1 - y0) / figH) * heroSkin.canvas.height;
            heroCtx.drawImage(heroSkin.canvas, srcX, srcY, srcW, srcH, sx, y0, stripeW + 0.6, y1 - y0);
          };
          for (let sx = x0; sx < x0 + figW; sx += stripeW) {
            const col = Math.max(0, Math.min(W - 1, Math.floor(sx + stripeW / 2)));
            const srcX = ((sx - x0) / figW) * heroSkin.canvas.width;
            const srcW = (stripeW / figW) * heroSkin.canvas.width;
            if (depth[col] > depthPerp + 0.05) {
              drawHeroSeg(sx, srcX, srcW, topY, figBot);
              continue;
            }
            const wTop = wallSpanTop[col];
            const wBot = wallSpanBot[col];
            if (!(wBot > wTop)) {
              drawHeroSeg(sx, srcX, srcW, topY, figBot);
              continue;
            }
            drawHeroSeg(sx, srcX, srcW, topY, Math.min(figBot, wTop));
            drawHeroSeg(sx, srcX, srcW, Math.max(topY, wBot), figBot);
          }
          }
          // His own muzzle flash rides the gun while he fires.
          if (fight && fight.t - muzzleAt < 0.06) {
            const fs = figW * 0.6;
            bufCtx.save();
            bufCtx.globalCompositeOperation = "lighter";
            bufCtx.globalAlpha = 1 - (fight.t - muzzleAt) / 0.06;
            bufCtx.translate(scx + figW * 0.31, topY + figH * 0.3);
            bufCtx.drawImage(flashC, -fs / 2, -fs / 2, fs, fs);
            bufCtx.restore();
          }
          // HIS NAMEPLATE (owner, Nov 2 2026): his name over his own
          // head — third person only; in first person he IS the hero
          // and wears no label. The figure above is already depth-
          // tested stripe by stripe, so the name rides it honestly.
          plateSpots.push({
            cand: { key: "hero", text: heroPlateName(), tone: "hero", dist: 0 },
            cx: scx, topY, lift: 4,
          });
        }
      }

      // ---------- field weather: dust, smoke, drifting embers -----
      // The Animation Law on the ground itself: smoke ROLLS off
      // wrecks, dust hangs and drifts on the shore wind, embers
      // float past the lens and breathe. Every curve eased; the
      // counts capped so motion is never bought with the frame.
      if (puffs.length) {
        const ordered = [...puffs].sort(
          (a, b) =>
            (b.x - cam.x) * (b.x - cam.x) + (b.z - cam.z) * (b.z - cam.z) -
            ((a.x - cam.x) * (a.x - cam.x) + (a.z - cam.z) * (a.z - cam.z)),
        );
        for (const pf of ordered) {
          pf.ttl -= dt;
          if (pf.ttl <= 0) continue;
          const k = 1 - pf.ttl / pf.max;
          pf.h += pf.rise * dt * (1 - k * 0.55);
          pf.x += (WIND_X + pf.vx * (1 - k)) * dt;
          pf.z += (WIND_Z + pf.vz * (1 - k)) * dt;
          const p = projectPt(pf.x, pf.z, pf.h);
          if (!p) continue;
          const radius = pf.r * (0.35 + 0.85 * easeOutCubic(k));
          const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
          if (depth[colC] < p.dp - radius * 0.6) continue;
          const size = (radius * 2 * proj) / p.dp;
          bufCtx.save();
          bufCtx.globalAlpha = pf.a0 * Math.pow(Math.sin(Math.PI * Math.min(1, k * 1.12)), 0.8);
          bufCtx.drawImage(pf.smoke ? smokeC : puffC, p.x - size / 2, p.y - size / 2, size, size);
          bufCtx.restore();
        }
        for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].ttl <= 0) puffs.splice(i, 1);
      }
      // Ember motes — the field's breathing, fight or no fight.
      for (const mo of motes) {
        mo.h += mo.sp * 0.42 * dt;
        mo.x += (WIND_X * 0.7 + Math.sin(ts / 1000 * 0.8 + mo.ph) * 0.22) * dt;
        mo.z += (WIND_Z * 0.7 + Math.cos(ts / 1000 * 0.63 + mo.ph) * 0.18) * dt;
        const cdx = mo.x - cam.x;
        const cdz = mo.z - cam.z;
        if (mo.h > 3.6 || cdx * cdx + cdz * cdz > 460) {
          const s = moteSeq++;
          mo.x = cam.x + (hash01(`moteR:${s}:x`) - 0.5) * 26;
          mo.z = cam.z + (hash01(`moteR:${s}:z`) - 0.5) * 26;
          mo.h = 0.25 + hash01(`moteR:${s}:h`) * 0.9;
        }
        const p = projectPt(mo.x, mo.z, mo.h);
        if (!p || p.dp > 42) continue;
        const colC = Math.max(0, Math.min(W - 1, Math.floor(p.x)));
        if (depth[colC] < p.dp - 0.3) continue;
        const size = Math.max(2, Math.min(7, 95 / p.dp)) * uiScale;
        bufCtx.save();
        bufCtx.globalCompositeOperation = "lighter";
        bufCtx.globalAlpha = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(ts / 1000 * 2.6 + mo.ph * 3));
        bufCtx.drawImage(sparkC, p.x - size / 2, p.y - size / 2, size, size);
        bufCtx.restore();
      }

      // ---------- THE NAMEPLATES (owner, Nov 2 2026) ----------
      // One pass over the heads the figure passes collected: gate +
      // fade by the doctrine in ground-nameplates, lay out so no two
      // plates touch, then paint on the buffer — the blit below
      // carries them to the screen. Priority: his name first, then
      // his squads, then the enemy.
      {
        const specs = plateSpecs(plateSpots.map((s) => s.cand));
        const spotByKey = new Map(plateSpots.map((s) => [s.cand.key, s]));
        const rank = { hero: 0, ally: 1, enemy: 2 } as const;
        const ordered = [...specs].sort((a, b) => rank[a.tone] - rank[b.tone]);
        const g2 = bufCtx;
        g2.save();
        g2.textAlign = "center";
        g2.textBaseline = "middle";
        const boxes = ordered.map((spec) => {
          const spot = spotByKey.get(spec.key)!;
          // FULL RENDERING: plate geometry is tuned in CSS px in
          // ground-nameplates; the buffer is DPR-true now, so the
          // pass scales type + furniture by uiScale (the width cache
          // keys on the density too, so a resize re-measures).
          const cacheKey = `${spec.tone}:${spec.text}:${Math.round(uiScale * 100)}`;
          let tw = plateWidthCache.get(cacheKey);
          if (tw === undefined) {
            g2.font = `bold ${plateFontPx(spec.tone) * uiScale}px system-ui, sans-serif`;
            tw = g2.measureText(spec.text).width;
            plateWidthCache.set(cacheKey, tw);
          }
          return {
            key: spec.key,
            cx: spot.cx,
            bottom: spot.topY - spot.lift * uiScale,
            w: Math.ceil(tw) + PLATE_PAD_X * 2 * uiScale,
            h: plateHeightPx(spec.tone) * uiScale,
          };
        });
        const placed = layoutPlates(boxes, W);
        // THE SQUAD MARKERS' FRAME TRUTH (Spoke Law, Nov 8 2026):
        // the plate doctrine (sight gate + distance fade, via
        // plateSpecs over the marker candidates) decides which
        // squads wear a marker this frame; the spots convert to CSS
        // px over the ground root for the DOM marker layer. Bunched
        // squads fan their markers apart by a thumb's width so each
        // stays its own tap target.
        {
          const mSpecs = plateSpecs(markerCands.map((s) => s.cand));
          const mSpot = new Map(markerCands.map((s) => [s.cand.key, s]));
          const sx = container.clientWidth / Math.max(1, W);
          const sy = container.clientHeight / Math.max(1, H);
          const marks: SquadMarkerSpot[] = [];
          for (const spec of mSpecs) {
            if (spec.alpha <= 0.05) continue;
            const spot = mSpot.get(spec.key);
            if (!spot) continue;
            marks.push({
              n: Number(spec.key.slice("squad-".length)),
              x: spot.cx * sx,
              y: (spot.topY - spot.lift) * sy,
              alpha: spec.alpha,
              hp01: spec.hp01 ?? 1,
            });
          }
          marks.sort((a, b) => a.x - b.x);
          for (let i = 1; i < marks.length; i++) {
            if (marks[i].x - marks[i - 1].x < 48) marks[i].x = marks[i - 1].x + 48;
          }
          squadMarkersRef.current = marks;
        }
        const specByKey = new Map(ordered.map((s) => [s.key, s]));
        const pillPath = (x: number, y: number, w: number, h: number, r: number) => {
          g2.beginPath();
          g2.moveTo(x + r, y);
          g2.lineTo(x + w - r, y);
          g2.arcTo(x + w, y, x + w, y + r, r);
          g2.lineTo(x + w, y + h - r);
          g2.arcTo(x + w, y + h, x + w - r, y + h, r);
          g2.lineTo(x + r, y + h);
          g2.arcTo(x, y + h, x, y + h - r, r);
          g2.lineTo(x, y + r);
          g2.arcTo(x, y, x + r, y, r);
          g2.closePath();
        };
        for (const p of placed) {
          const spec = specByKey.get(p.key)!;
          const colors = plateColors(spec.tone);
          g2.globalAlpha = spec.alpha;
          pillPath(p.x, p.y, p.w, p.h, 4 * uiScale);
          g2.fillStyle = "rgba(3,7,14,0.58)";
          g2.fill();
          g2.strokeStyle = colors.edge;
          g2.lineWidth = 1 * uiScale;
          g2.stroke();
          g2.font = `bold ${plateFontPx(spec.tone) * uiScale}px system-ui, sans-serif`;
          g2.fillStyle = colors.text;
          g2.fillText(spec.text, p.x + p.w / 2, p.y + p.h / 2 + 0.5 * uiScale);
          // His squad's hurt strip, in the Chorus bar's own grammar —
          // a sliver under the pill, silent at full health, amber then
          // red as the squad bleeds.
          if (spec.tone === "ally" && spec.hp01 !== undefined && spec.hp01 < 1) {
            const bw = p.w - 8 * uiScale;
            g2.fillStyle = "rgba(0,0,0,0.65)";
            g2.fillRect(p.x + 4 * uiScale, p.y + p.h + 1 * uiScale, bw, 2 * uiScale);
            g2.fillStyle = spec.hp01 < 0.35 ? "#f87171" : "#fbbf24";
            g2.fillRect(p.x + 4 * uiScale, p.y + p.h + 1 * uiScale, bw * Math.max(0, spec.hp01), 2 * uiScale);
          }
        }
        g2.restore();
        framePlates = placed.map((p) => {
          const spec = specByKey.get(p.key)!;
          return {
            text: spec.text, tone: spec.tone,
            x: Math.round(p.x), y: Math.round(p.y),
            w: Math.round(p.w), h: Math.round(p.h),
            alpha: Math.round(spec.alpha * 100) / 100,
          };
        });
      }

      ctx.imageSmoothingEnabled = true;
      if (gpuNow) {
        // The GPU scene is a DOM canvas under the overlay; the
        // display canvas only carries the first-person weapon, so
        // it clears instead of blitting. A render throw latches
        // Classic — the next frame paints the raycaster's world.
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        try {
          gpuSubmitMs = gpuNow.endFrame();
        } catch {
          latchGpu();
        }
      } else {
        ctx.drawImage(bufCanvas, 0, 0, canvas.width, canvas.height);
      }

      // ---------- the weapon in hand (first person) ----------
      // Drawn on the display canvas (crisp over the upscale): the
      // Assault-pattern piece low in the view, bobbing with the
      // stride, kicking with each round, flashing at the muzzle.
      // In a machine the hero's hands are on the wheel/stick, not
      // the rifle — the piece stands down (the machine's own gun
      // speaks through the tracer/muzzle seams above).
      if (camModeRef.current === "first" && fight && vehRef.current.mode === "foot") {
        const cw = canvas.width;
        const chh = canvas.height;
        const wW = Math.min(cw * 0.54, 580);
        const wH = (wW * 300) / 460;
        const bobX = Math.sin(bobPhase) * 7 * bobAmp;
        const bobYw = Math.abs(Math.cos(bobPhase)) * 6 * bobAmp;
        const wx = cw / 2 - wW / 2 + bobX + wW * 0.1;
        const wy = chh - wH * 0.88 + bobYw + recoil * 13;
        ctx.drawImage(weaponSprite, wx, wy, wW, wH);
        if (fight.t - muzzleAt < 0.055) {
          const mx = wx + wW / 2;
          const my = wy + wH * 0.03;
          const fr = wW * 0.11;
          const grad = ctx.createRadialGradient(mx, my, 1, mx, my, fr);
          grad.addColorStop(0, "rgba(255,240,200,0.95)");
          grad.addColorStop(0.4, "rgba(251,191,36,0.55)");
          grad.addColorStop(1, "rgba(251,191,36,0)");
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(mx, my, fr, 0, Math.PI * 2);
          ctx.fill();
          // …and the star itself: spikes with body over the glow.
          const fs = fr * 2.5;
          ctx.translate(mx, my);
          ctx.rotate(0.35);
          ctx.drawImage(flashC, -fs / 2, -fs / 2, fs, fs);
          ctx.restore();
        }
      }

      // compass (DOM write, no React render)
      if (compassRef.current) {
        const deg = Math.round(compassDeg(pose.yaw));
        compassRef.current.textContent = `${DIRS[Math.round(deg / 45) % 8]} · ${deg}°`;
      }

      // Frame-work telemetry only (FULL RENDERING, Nov 8 2026):
      // the adapter that used to spend this number on resolution
      // step-downs is gone — the buffer never trades pixels for
      // frame rate. emaMs feeds the capability report, nothing else.
      const ms = performance.now() - work0;
      emaMs = emaMs * 0.92 + ms * 0.08;
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      // THE DOOR BEACON DIES WITH THE VIEW: stepping through the
      // door, a phase change that unmounts the ground, or the
      // player leaving the surface entirely — the beacon never
      // rings on a ground nobody is standing on.
      sound.doorBeaconStop();
      ro.disconnect();
      // STAGE 2 teardown: the GPU scene and its overlay leave with
      // the view; a late init resolution disposes itself against
      // gpuDisposed.
      gpuDisposed = true;
      unsubGpu();
      if (gpu) {
        gpu.canvas.remove();
        gpu.dispose();
        gpu = null;
      }
      if (bufCanvas && bufCanvas.parentElement === container) bufCanvas.remove();
      canvas.style.position = "";
      // THE HERO STAYS: hand the ground back to the holder before
      // this view dies — pose, body, the fight itself, the fight
      // count, the camera he left in. A FALLEN fight is the one
      // exception: the Fall is final, the session wipes, and
      // drop-back-in starts at the door on a fresh field.
      const s = sessionRef.current;
      if (s) {
        const f = fightRef.current;
        if (f && f.phase === "fallen") {
          s.fight = null;
          s.pose = null;
          s.body = null;
        } else {
          s.pose = { ...pose };
          s.body = { ...body };
          s.fight = f;
        }
        s.fightIndex = fightIndexRef.current;
        s.camMode = camModeRef.current;
      }
      // Hand the mix back to the Helm camera — the ground's ears
      // leave with the ground.
      battleSfx.setListenerPose(null);
      battleSfx.detach();
      engineVoice.stopAll();
      stepVoice.stopAll();
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerup", onUp);
      container.removeEventListener("pointercancel", onUp);
      container.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beachhead.id, viewerColonyId]);

  // THE VISIBLE STICK's dress, from the device record: where it
  // stands (its home, resolved against this ground's size), how big,
  // how see-through, what color. Rendered ALWAYS (below) — there is
  // no hidden state for this element anywhere in the view.
  const stickSettings: StickSettings = {
    size: device.stickSize,
    opacity: device.stickOpacity,
    color: device.stickColor,
    home: device.stickHome,
  };
  const stickCenter = viewSize ? stickCenterPx(stickSettings, viewSize.w, viewSize.h) : null;
  const stickDress = STICK_COLORS[device.stickColor];
  const stickDia = stickDiameterPx(device.stickSize);
  const stickKnobDia = stickKnobPx(device.stickSize);
  // THE TURRET CARD, GROUND DOOR (Nov 4 2026): the view-model for the
  // card the in-person prompt opens — the same shape the satellite's
  // cardView builder produces, from the same record. A turret that
  // goes down (or is dismantled) takes the card with it.
  const groundTurretRec: FieldedTurret | null = groundTurretId
    ? ((packState?.fielded ?? []).find((f) => f.id === groundTurretId) ?? null)
    : null;
  const groundTurretCard = groundTurretRec
    ? {
        name: turretPackSpec(groundTurretRec.kind)?.name ?? groundTurretRec.kind,
        kind: groundTurretRec.kind,
        location: groundTurretRec.groundPos
          ? t("ground.turret.openGround", "On the open ground — {x}, {z}", {
              x: Math.round(groundTurretRec.groundPos.x),
              z: Math.round(groundTurretRec.groundPos.z),
            })
          : t("defense.onSection", "Holding a site section"),
        state: fieldedWrecked(groundTurretRec)
          ? t("defense.wrecked", "Wrecked")
          : groundTurretRec.status === "building"
            ? t("defense.building", "Building — {min} min left", {
                min: Math.max(1, Math.ceil((groundTurretRec.readyAt - Date.now()) / 60000)),
              })
            : t("defense.standing", "Standing"),
        // TRAIN MARRIAGE (Nov 4 2026): a wreck is not dismantled —
        // it is CLEARED, and the clear door lives on the wide view's
        // card; in person the card reads the wreck (wrecked line,
        // ruin painting) and offers no verb for it here.
        wrecked: fieldedWrecked(groundTurretRec),
        canDismantle: !!onDismantlePack && !fieldedWrecked(groundTurretRec),
        dismantle: () => {
          if (groundTurretRec) onDismantlePack?.(groundTurretRec.id);
          setGroundTurretId(null);
        },
        // SUPPLY FEED (Nov 15 2026): a Supply Turret's card carries
        // its WORKING read — the store, the guns it feeds, the dry
        // state — computed by the one assignment the fight itself
        // uses, so the card and the guns can never disagree. The
        // Haul-in verb rides when the host wired it.
        supplyFeed:
          groundTurretRec.kind === "supply-turret"
            ? (() => {
                const read = supplyFeedRead(
                  packState ?? null,
                  groundTurretRec.id,
                  groundFeedSources(),
                  new Set(beachhead.bunkers.map((b) => b.id)),
                  ownSpotIdSet(),
                  Date.now(),
                );
                if (!read) return null;
                return {
                  store: read.store,
                  cap: read.cap,
                  feeding: read.feeding,
                  state: read.state,
                  have: Math.floor(homeSupplies ?? 0),
                  stock: onStockSupplyTurret
                    ? (amount: number) => { sound.click(); onStockSupplyTurret(groundTurretRec.id, amount); }
                    : undefined,
                };
              })()
            : null,
      }
    : null;

  // ---------- VEHICLE PANEL HANDLERS ----------
  // Every verb speaks plainly when it can't (the Button Law): the
  // panel is always there, and a tap that can't work says why.
  const vehSetMode = (m: VehMode) => {
    vehRef.current.mode = m;
    // A seat change is a transition: the machines' record syncs at
    // once rather than on the movement timer.
    vehRef.current.machineDue = true;
    setVehMode(m);
  };
  const vehMountBuggy = () => {
    const b = vehRef.current.buggy;
    if (!b) return;
    if (buggyDestroyed(b)) {
      setVehNote(t("veh.buggyWrecked", "She's wrecked — a hulk where she died. The tow is not built yet."));
      return;
    }
    // THE FREE-TRAVEL LAW (Nov 20 2026): mounting happens AT the
    // machine — the gate is the standing-at-her radius the walk-up
    // prompt itself stands on (4 m), read live off the pose. The
    // Machines panel's old 9 m remote reach is retired: there is
    // no boarding from anywhere but her side.
    const poseNow = poseRef.current;
    const distNow = poseNow ? Math.hypot(poseNow.x - b.x, poseNow.z - b.z) : vehHud.dist;
    if (distNow > 4) {
      setVehNote(t("veh.tooFar", "The buggy is {m} m away — walk to it.", { m: Math.round(distNow) }));
      return;
    }
    setVehNote(null);
    sound.click();
    vehSetMode("buggy");
  };
  const vehStepOut = () => {
    vehRef.current.exitNudge = true;
    // JUMP OUT kills the throttle latch with the seat — no stale
    // latch may outlive the bail (item 7's contract).
    vehRef.current.throttleLatch = false;
    setVehNote(null);
    sound.click();
    vehSetMode("foot");
  };
  /** The ship's step-out, one verb for the panel's button and the
   *  standing seat control: parked or down, she lets him out; aloft,
   *  the answer is the plain one — land first.
   *  GROUND EXIT IS NEVER REFUSED (stranded-seat fix, Nov 23 2026 —
   *  the owner's own seat, production, laptop): the flight judge's
   *  standing contract leaves a ship that rolled to a stop — or
   *  settled to a hover a hair over the plane — in "flying" at
   *  altitude 0, and this verb refused her pilot the door with
   *  "land first" while the only Land button lived inside the
   *  Machines window: the seat was bricked (EXIT LAW; THE PLAYER
   *  IS NEVER STUCK). A ship already ON the ground — altitude 0
   *  and stopped, or creeping on her gear at walking pace or less
   *  (2 m/s; the drive-proven case: a hand-settled ship still
   *  rolling at 1.1 m/s when her pilot reached for the door) — is
   *  down in every way that matters: the tap settles her where she
   *  sits (the judge's own gentle set-down numbers — parked,
   *  speed/pitch/bank zeroed, no telegraph, no crush: she is
   *  already resting on the spot) and steps out in the same tap.
   *  Genuinely aloft, or rolling faster than a creep — a takeoff
   *  roll — the land-first answer stands, and the seat's own Land
   *  button stands beside the word that says so. */
  const vehShipStepOut = () => {
    const sh = vehRef.current.ship;
    if (!sh) return;
    if (sh.mode === "parked" || sh.mode === "down") {
      vehStepOut();
      return;
    }
    if (sh.altitudeM <= 0.05 && Math.abs(sh.speed) <= 2) {
      sh.mode = "parked";
      sh.landingT = 0;
      sh.speed = 0;
      sh.pitch = 0;
      sh.bank = 0;
      vehStepOut();
      setVehNote(t("veh.settleOut", "She was already on the ground — she settles where she sits, and you step out."));
      return;
    }
    setVehNote(t("veh.landFirst", "Set her down first — land, then step out."));
  };
  const vehTakeShip = () => {
    const sh = vehRef.current.ship;
    if (!sh) return;
    if (sh.mode === "down") {
      setVehNote(t("veh.shipDown", "She's down — a wreck where she fell."));
      return;
    }
    if (sh.mode !== "parked") return;
    // AT HER SIDE, same law as the buggy: the standing-at-her
    // radius (6 m — a hull you stand beside), read live.
    const poseNowS = poseRef.current;
    const shipDistNow = poseNowS ? Math.hypot(poseNowS.x - sh.x, poseNowS.z - sh.z) : vehHud.shipDist;
    if (shipDistNow > 6) {
      setVehNote(t("veh.shipTooFar", "She's {m} m away — walk to her.", { m: Math.round(shipDistNow) }));
      return;
    }
    // BOARDING IS NEVER FUEL-GATED (owner ruling, Nov 21 2026:
    // "I should still be able to get in my own ship"). Fuel gates
    // FLIGHT, never ENTRY — the fuel refusal that stood here locked
    // a stranded pilot out of his own seat, with the recovery verbs
    // unreachable behind it. Powered, boarding lifts her as it
    // always has. Dry, he still gets IN: she stays parked under
    // him, the note speaks the gate and its fix, and the Recovery
    // door stands in the seat stack beside him — from the seat he
    // loads her tanks from the stores, then lifts with the panel's
    // Take-her-up verb (vehShipTakeOff), whose gate is the flight
    // gate, spoken the same way.
    const dry = !!sh.power && !machineCanMove(sh.power);
    if (!dry) takeOff(sh);
    shipThrottleRef.current = 0; // a jet starts at idle thrust
    setVehNote(dry ? t("veh.boardedDry", "You're in. She's dry — she can't lift until her tanks are loaded. Recovery, standing in the seat beside you, loads them from the stores.") : null);
    sound.click();
    vehSetMode("ship");
  };
  // THE MACHINE DOOR's hands (boarding fix, Nov 23 2026): the
  // frame loop fires these same mounting verbs when a board
  // intent stands the player at the machine's side — one mounting
  // truth for the walk-up BOARD door and the cockpit's GET IN.
  vehSeatHandlersRef.current = { mountBuggy: vehMountBuggy, takeShip: vehTakeShip };
  /** The seated lift (pilot-recovery fix, Nov 21 2026): a pilot who
   *  boarded a dry ship and loaded her tanks from the seat lifts
   *  from the panel — the flight gate lives HERE, not at the door:
   *  dry, the refusal speaks the dead line; powered, she rises.
   *  (Stranded-recovery fix, Nov 22 2026: the refusal now names the
   *  true gate and the door that fixes it — the panel's own Recovery
   *  door, which calls a refuel ship to her. The in-flight death
   *  line keeps the standing MACHINE_DEAD_LINE words.) */
  const vehShipTakeOff = () => {
    const sh = vehRef.current.ship;
    if (!sh || sh.mode !== "parked") return;
    if (sh.power && !machineCanMove(sh.power)) {
      setVehNote(t("veh.takeoffDry", "No fuel — she cannot lift. Recovery, in this panel, calls a refuel ship to her."));
      return;
    }
    const r = takeOff(sh);
    if (!r.ok) {
      setVehNote(r.error ?? "");
      return;
    }
    shipThrottleRef.current = 0;
    vehRef.current.machineDue = true;
    setVehNote(null);
    sound.click();
  };
  const vehLoadPack = (kind: string) => {
    const b = vehRef.current.buggy;
    if (!b) return;
    const r = buggyLoadPack(b, packStateRef.current ?? emptyTurretPackState(), kind);
    setVehNote(r.ok ? t("veh.loaded", "A {name} rides the rack.", { name: turretPackSpec(kind)?.name ?? kind }) : (r.error ?? ""));
    if (r.ok) sound.click();
  };
  const vehStowPack = () => {
    const b = vehRef.current.buggy;
    if (!b) return;
    const r = buggyStowPack(b);
    setVehNote(r.ok ? t("veh.stowed", "The rack is clear — the pack is back in the pile.") : (r.error ?? ""));
    if (r.ok) sound.click();
  };
  const vehDeployCarried = () => {
    const b = vehRef.current.buggy;
    if (!b || !b.carriedKind) return;
    const kind = b.carriedKind;
    if (!onVehicleDeployPack) {
      setVehNote(t("veh.noDeployHere", "This ground takes no pack drops from the buggy."));
      return;
    }
    // The judge reads the gates on a THROWAWAY copy of the pack
    // state (deployPack spends from what it's given — the real
    // spend is the host verb's, the one consumption point): the
    // copy's verdict and refusal lines are the truth the panel
    // speaks, and a pass hands the kind + the wheels to the host.
    const snap = packStateRef.current ?? emptyTurretPackState();
    const copy: TurretPackState = { ...snap, packs: { ...snap.packs }, fielded: [...snap.fielded] };
    const r = buggyDeployCarried(b, copy, defenseLevel ?? 0, { spotId: "vehicle" }, Date.now());
    if (!r.ok) {
      setVehNote(r.error ?? "");
      return;
    }
    onVehicleDeployPack(kind as TurretKind, b.x, b.z);
    setVehNote(t("veh.deployed", "The {name} stands on this ground.", { name: turretPackSpec(kind)?.name ?? kind }));
    sound.click();
  };
  const vehShipLand = () => {
    const sh = vehRef.current.ship;
    if (!sh) return;
    // PARK HONESTY: the descent commits to the spot she settles on,
    // so the spot is validated BEFORE the telegraph starts — a
    // landing aimed into a building's rect settles at the nearest
    // ground her footprint clears, and the shadow + the touchdown
    // verdict read that same ground for the whole warning.
    const clearL = clearShipSpot(sh.x, sh.z, scene.boxes);
    sh.x = clearL.x;
    sh.z = clearL.z;
    const r = beginLanding(sh);
    setVehNote(r.ok ? t("veh.landingWarn", "Coming down — shadow's on the ground. Anything under her when she lands is crushed.") : (r.error ?? ""));
    if (r.ok) { sound.click(); vehRef.current.machineDue = true; }
  };
  const vehShipAbort = () => {
    const sh = vehRef.current.ship;
    if (!sh) return;
    const r = abortLanding(sh);
    setVehNote(r.ok ? null : (r.error ?? ""));
    if (r.ok) { sound.click(); vehRef.current.machineDue = true; }
  };
  // AUTOPILOT (FREE-TRAVEL LAW phase 2, Nov 20 2026): the seat's
  // toggle. Engaging reads the waypoint book's active mark — no
  // mark, the answer names the way (Button Law) and opens the
  // Navigation window on the spot, the GO door. On foot, the answer
  // is the seat law itself: board her where she stands first. The
  // frame loop flies her from apRef; any hand on the stick, the
  // throttle keys, the climb holds, or either throttle lever takes
  // her back the same frame (the loop judges it; the levers call
  // apCancelByHand here).
  const apDisengage = () => {
    apRef.current.on = false;
    apRef.current.blockedS = 0;
    setApOn(false);
  };
  const apCancelByHand = () => {
    if (!apRef.current.on) return;
    apDisengage();
    setVehNote(t("veh.apOff", "Autopilot off — she's yours."));
    sound.click();
  };
  const vehAutopilotToggle = () => {
    if (apRef.current.on) {
      apCancelByHand();
      return;
    }
    if (vehRef.current.mode === "foot") {
      setVehNote(t("veh.apNeedsSeat", "Autopilot flies from the seat — board her where she stands first."));
      sound.click();
      return;
    }
    const aw = activeWaypoint(wpBookRef.current);
    if (!aw) {
      setVehNote(t("veh.apNoWaypoint", "No waypoint stands on this ground — set one in Navigation, and she'll fly the route."));
      setNavOpen(true);
      sound.click();
      return;
    }
    apRef.current = { on: true, tx: aw.x, tz: aw.z, targetName: aw.name, blockedS: 0 };
    setApOn(true);
    vehRef.current.throttleLatch = false; // her pace is the pilot's now, not the latch's
    setVehNote(t("veh.apOn", "Autopilot — making for {name}. Touch the stick and she's yours.", { name: aw.name }));
    sound.click();
  };
  // FLY THERE (scan-flight, Nov 21 2026 — the scan is the travel
  // surface now): every scan contact's read carries it, and it
  // routes through the game's REAL travel — under the SPACE
  // STITCH (later the same day) a belt field is a place in the
  // one space, so its FLY THERE is the space approach to its
  // heart (the crossing verb and its 5-minute timer are retired
  // whole); a belt anomaly engages the belt approach on the
  // autopilot's frame; a berthed hull engages the autopilot's
  // road home to the berth (the frame origin, the colony's
  // stand). The button never disables and never hides (the
  // Button Law): a contact she cannot fly to right now answers
  // in one plain line.
  const scanFlyThere = (c: SectorContact) => {
    sound.click();
    const veh = vehRef.current;
    const hud = scanRef.current;
    if (veh.mode !== "ship" || !veh.ship) {
      setVehNote(t("scan.gateSeat", "FLY THERE flies from the ship's seat — board her where she stands first."));
      return;
    }
    // A FOREIGN HULL (scan intel law): presence is all the scan
    // ever has of her — there is no point to fly TO. The door
    // answers with the law's own line, never silence.
    if (c.presenceOnly) {
      setVehNote(t("scan.presenceOnly", "Presence only — the scan gives a bearing and a band, never a point. Fly the bearing and close on engines; eyes give the truth."));
      return;
    }
    // A belt field: fly to its heart on the space approach. The
    // rim crossing on the way in is the arrival (the region
    // judge stands the session up) — flying is just flying.
    if (c.beltIndex !== undefined) {
      if (veh.ship.mode === "landing") {
        setVehNote(t("scan.gateLanding", "She's coming down — let her settle, then fly."));
        return;
      }
      const heart = beltHeart(c.beltIndex);
      apRef.current = { on: true, tx: heart.x, tz: heart.z, targetName: c.name, blockedS: 0, scan: "space" };
      setApOn(true);
      veh.throttleLatch = false;
      setVehNote(t("veh.apOn", "Autopilot — making for {name}. Touch the stick and she's yours.", { name: c.name }));
      return;
    }
    if (veh.ship.mode === "landing") {
      setVehNote(t("scan.gateLanding", "She's coming down — let her settle, then fly."));
      return;
    }
    // MERGE NOTE (Nov 21, scan-flight × wormhole): the wormhole
    // contact is a point target with real coordinates in both
    // frames — FLY THERE flies her to the mouth exactly as it
    // flies her to a rock (the ENTER door's own out-of-reach line
    // tells the player to fly her to the mouth). Without the
    // wormhole class in these two branches the button would
    // stand silent on her contact — a dead button, which the
    // Click Law forbids.
    if ((c.cls === "anomaly" || c.cls === "wormhole" || c.cls === "chorus") && veh.belt) {
      const dist = Math.hypot(c.x - veh.belt.x, c.z - veh.belt.z);
      if (dist <= BELT_ARRIVAL_M) {
        setVehNote(t("scan.gateHere", "She's here — {name} is at her nose.", { name: c.name }));
        return;
      }
      apRef.current = { on: true, tx: c.x, tz: c.z, targetName: c.name, blockedS: 0, scan: "belt", altM: veh.ship.altitudeM };
      setApOn(true);
      veh.throttleLatch = false;
      setVehNote(t("veh.apOn", "Autopilot — making for {name}. Touch the stick and she's yours.", { name: c.name }));
      return;
    }
    if (c.cls === "ship" || c.cls === "wormhole") {
      const dist = hud ? contactDistance(hud.cx, hud.cz, c) : Math.hypot(c.x - veh.ship.x, c.z - veh.ship.z);
      if (dist <= WAYPOINT_ARRIVAL_M) {
        setVehNote(t("scan.gateHere", "She's here — {name} is at her nose.", { name: c.name }));
        return;
      }
      // A contact standing in the orbit band (the wormhole's
      // mouth read from the planet frame) flies the space
      // approach; a berth or a planet-frame mouth flies the
      // ground road, as ever.
      apRef.current = { on: true, tx: c.x, tz: c.z, targetName: c.name, blockedS: 0, scan: c.space ? "space" : "planet" };
      setApOn(true);
      veh.throttleLatch = false;
      setVehNote(t("veh.apOn", "Autopilot — making for {name}. Touch the stick and she's yours.", { name: c.name }));
    }
  };

  /** A scan contact as a JUMP target (space stitch): every
   *  contact has a planet-frame point under the stitch — a rim
   *  belt is its heart; a belt-frame contact is its belt's heart
   *  plus its local stand; a planet contact is itself. */
  const contactJumpTarget = (c: SectorContact): JumpTarget => {
    if (c.beltIndex !== undefined) {
      const h = beltHeart(c.beltIndex);
      return { kind: "contact", name: c.name, x: h.x, z: h.z };
    }
    const veh = vehRef.current;
    if (scanRef.current?.frame === "belt" && veh.belt && !isPocketBelt(veh.belt.belt)) {
      const p = toPlanetPoint(beltHeart(veh.belt.belt.index), c.x, c.z);
      return { kind: "contact", name: c.name, x: p.x, z: p.z };
    }
    return { kind: "contact", name: c.name, x: c.x, z: c.z };
  };

  /** THE JUMP (space stitch): one tap, judged by the drive's own
   *  state — the button never hides and never disables; a drive
   *  that cannot jump says why in one line (the Button Law). A
   *  ready drive moves the ship in the planet frame, keeps her
   *  altitude and heading, and is SPENT: the charge starts whole
   *  again (game/jump-drive.ts). */
  const runJump = (target: JumpTarget | null) => {
    sound.click();
    const veh = vehRef.current;
    if (veh.mode !== "ship" || !veh.ship) {
      setVehNote(t("scan.gateSeat", "FLY THERE flies from the ship's seat — board her where she stands first."));
      return;
    }
    if (!target) {
      setVehNote(t("jump.noTarget", "No jump target — tap a scan contact, or set a waypoint in Navigation."));
      return;
    }
    const drive = jumpDriveRef.current;
    if (drive.phase === "disabled") {
      const line = drive.reason ? JUMP_REASON_LINES[drive.reason] : null;
      setVehNote(line ? t(line.key, line.en) : t("jump.deadParked", "Jump drive — she must be flying, in orbit, clear of everything real."));
      return;
    }
    if (drive.phase === "charging") {
      setVehNote(t("jump.chargingGate", "Jump drive — still charging ({s}s). She jumps when she's ready.", { s: Math.ceil(jumpChargeLeftS(drive, Date.now())) }));
      return;
    }
    veh.ship.x = target.x;
    veh.ship.z = target.z;
    veh.machineDue = true;
    if (apRef.current.on) {
      apRef.current.on = false;
      setApOn(false);
    }
    jumpDriveRef.current = spendJumpDrive(shipClass, Date.now());
    setJumpHud({ phase: "charging", reason: null, leftS: Math.ceil(jumpChargeLeftS(jumpDriveRef.current, Date.now())) });
    setVehNote(t("jump.done", "Jump — {name}. The drive is spent; she charges again.", { name: target.name }));
  };

  /** The scan read's JUMP THERE: a presence-grade contact has
   *  no point to jump to (the scan intel law) — the door speaks
   *  the law's line; every other contact jumps by its point. */
  const scanJumpThere = (c: SectorContact) => {
    if (c.presenceOnly) {
      sound.click();
      setVehNote(t("scan.presenceOnly", "Presence only — the scan gives a bearing and a band, never a point. Fly the bearing and close on engines; eyes give the truth."));
      return;
    }
    runJump(contactJumpTarget(c));
  };

  /** The orbit stand's jump target: the scan's selected contact
   *  when one stands (and has a point — a presence-grade contact
   *  never becomes a target), else the Navigation book's active
   *  waypoint, else nothing (the door speaks the no-target line). */
  const orbitJumpTarget = (): JumpTarget | null => {
    const hud = scanRef.current;
    const sel = hud?.contacts.find((c) => c.id === scanSelRef.current) ?? null;
    if (sel && !sel.presenceOnly) return contactJumpTarget(sel);
    const aw = activeWaypoint(wpBookRef.current);
    return aw ? { kind: "waypoint", name: aw.name, x: aw.x, z: aw.z } : null;
  };

  return (
    <div
      ref={containerRef}
      className="ground-hud absolute inset-0 touch-none select-none overflow-hidden bg-[#0c0a09]"
      data-testid="ground-view"
      data-hud-off={hudOff ? "true" : undefined}
      data-radar-designation={radarDesignation ? `${radarDesignation.entityKind}:${radarDesignation.entityId}` : undefined}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDownCapture={() => {
        // FULLSCREEN, ALWAYS (owner, Nov 6 2026): entering the
        // ground is a tap — spend that gesture on the fullscreen
        // ask. Refusals are silent; the layout never depends on
        // the grant.
        void requestGameFullscreen();
      }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        role="img"
        aria-label={t("ground.title", "On the ground — {name}", { name: beachhead.name })}
      />
      {/* THE SQUAD MARKERS (Spoke Law, Nov 8 2026): his squads stand
          in the field as tappable symbols with their names under
          them — tap for the squad's wheel, long-press for its comms.
          Positions ride squadMarkersRef from the render loop's own
          plate pass (sight + depth gated, like the names always
          were); this layer only paints and takes the taps. */}
      <GroundSquadMarkers
        markersRef={squadMarkersRef}
        squads={partyUi}
        ariaFor={(name) => t("spoke.squadAria", "{name} — open its commands", { name })}
        onTap={openSquadWheel}
        onLongPress={openSquadComms}
      />
      {/* compass readout — and under it, the burst pool's sliver:
          the hero's stamina rides in the same instrument, sky while
          the pool can pay for a burn, dim white under the floor. THE
          FEEDBACK (owner 2026-10-27): while the burst burns, the
          sliver turns hot amber, doubles its height and the chip
          wears the BURST tag — a state change meant to be caught
          mid-fight, not read; in the pool's last stretch the sliver
          goes red and PULSES (the Settings "Burst alerts" toggle
          stills the pulse; the red read stays). */}
      <div
        data-hud-chrome=""
        className="pointer-events-none absolute left-2 top-2 z-20 rounded-md border border-white/15 bg-black/55 px-2 py-1 font-semibold tracking-widest text-amber-100/90"
        style={{ fontSize: "max(10px, calc(0.75rem * var(--hud-ts)))" }}
      >
        <span ref={compassRef}>S · 180°</span>
        {burstOn && <span className="ml-2 text-amber-300">{t("ground.burstTag", "BURST")}</span>}
        {postureUi.base !== "stand" && (
          <span className="ml-2 text-sky-300">
            {postureUi.base === "kneel" ? t("ground.posture.kneel", "Kneel") : t("ground.posture.prone", "Prone")}
          </span>
        )}
        {postureUi.lean !== 0 && <span className="ml-1 text-sky-300">{postureUi.lean < 0 ? "◀" : "▶"}</span>}
        <div
          className={`mt-1 w-full overflow-hidden rounded bg-white/15 transition-[height] duration-150 ${burstOn ? "h-[6px]" : "h-[3px]"}`}
          role="img"
          aria-label={t("ground.stamina", "Stamina")}
        >
          <div
            className={`h-full ${
              burstLow
                ? device.burstAlerts
                  ? "animate-pulse bg-red-400"
                  : "bg-red-400/70"
                : burstOn
                  ? "bg-amber-300"
                  : stam < STAMINA_ENGAGE_FLOOR
                    ? "bg-white/40"
                    : "bg-sky-300"
            }`}
            style={{ width: `${Math.max(0, Math.round(stam * 100))}%` }}
          />
        </div>
      </div>
      {/* THE RADAR DISC (owner, Nov 2 2026) — under the compass: the
          hero at the center of his whole front, always on. It stands
          through panels and optics alike; its own chrome shrinks it
          to a chip or closes it, and the Radar rail tab restores it. */}
      {hudOff ? (
        discModel && (
          <GroundRadarDisc
            model={discModel}
            mode="full"
            mini
            gunName={discGunName}
            onMinimize={() => {}}
            onRestore={() => {}}
            onClose={() => {}}
            onGuide={tapDiscForGuide}
            onMarkTap={resolveMarkTap}
            onMiniTap={() => {
              sound.click();
              setHudOff(false);
            }}
          />
        )
      ) : (
        discMode !== "off" &&
        discModel &&
        // THE COCKPIT'S SCOPE SUPERSEDES THE FLOATING GLASS while
        // the dash stands (cockpit build): one radar on the surface
        // — the dash's binnacle draws the same glass, from the same
        // model. The disc's own state is untouched; leaving the
        // seat or the first-person view restores it exactly.
        !cockpitUp && (
          <GroundRadarDisc
            model={discModel}
            mode={discMode}
            gunName={discGunName}
            markRead={markRead}
            onMinimize={() => { sound.click(); setDiscMode("chip"); }}
            onRestore={() => { sound.click(); setDiscMode("full"); }}
            onClose={() => { sound.click(); setDiscMode("off"); }}
            onGuide={tapDiscForGuide}
            onMarkTap={resolveMarkTap}
            onGlassTap={patrolDraft ? addPatrolPoint : doorArm ? addDoorSpot : undefined}
            onGlassLongPress={patrolDraft ? addPatrolPoint : doorArm ? addDoorSpot : (pt) => {
              // The empty-glass long-press (owner, Nov 9 2026):
              // invert the tap through the glass's own projection
              // and OFFER the mark — Set on the chip plants it.
              // (While a patrol draft stands, a press on the glass
              // drops a route point instead — the clip owns the
              // glass for its life; the offer returns with it gone.)
              const spot = discTapToScene(
                pt,
                discModel?.rimM ?? 0,
                poseRef.current ?? scene.spawn,
                beachhead.sectors?.length ?? 1,
              );
              if (spot) {
                sound.click();
                setWpOffer(spot);
              }
            }}
          />
        )
      )}
      {/* THE COCKPIT DASH (owner doctrine, Nov 8 2026; built
          Nov 9 2026): seated, first person — the wheel that turns
          on the real steer input, the radar drawn into the dash's
          binnacle, the instruments in the plate. Not a window:
          nothing to close, drag or minimize — the Camera button
          and JUMP OUT / Step out beside it are the view's doors.
          Free-look is untouched: the dash is bottom furniture and
          takes no look drags (its only live surface is the scope). */}
      {cockpitUp && (
        <CockpitDash
          seat={vehMode === "ship" ? "ship" : "buggy"}
          frameRef={cockpitFrameRef}
          model={discModel}
          course={cockpitCourse}
          onMarkTap={resolveMarkTap}
          autoFire={autoFireUi}
          onFireDown={firePressCore}
          onFireUp={fireReleaseCore}
          onSteer={(v) => { dashSteerRef.current = v; }}
          onAimDrag={(dx, dy, nowMs) => dashLookRef.current?.(dx, dy, nowMs)}
          onThrottleSet={(v) => { apCancelByHand(); shipThrottleRef.current = v; }}
          onDashButton={(id) => {
            // THE SHIP'S PAINTED DASH BUTTONS (rooms 5+6): the
            // verbs that exist in this seat, no others.
            sound.click();
            if (id === "comms") openWindow("comms");
            else if (id === "nav") { setNavOpen(true); setPanel(null); }
            else if (id === "sys") openSeatRecovery("ship");
            else if (id === "weap") openLogisticsWheel();
          }}
        />
      )}
      {/* THERE IS NO EXIT BUTTON HERE (NO DEATH-DODGE, owner
          Nov 6 2026). The ◀ Back that stood at this corner is gone
          from the game: nothing on this screen completes a leave.
          The way off is the command center's door, walked to —
          its step-through prompt stands below with the other
          proximity doors, and the supply count that lived under
          the old button keeps its corner. */}
      {/* THE ORBIT STAND (space chapter Phase 1) — while the ship is
          in orbit, this stands OUTSIDE the panel and OUTSIDE the hot
          switch, the supply chip's rule: orbit is a place the player
          IS, and the way down from a place is not decoration (EXIT
          LAW). It names where she is and carries the descent on its
          own ≥44px button — the same vehShipLand the panel's Land
          button calls, so the telegraph and the verdict are the one
          landing law from both doors. POSITION (orbit surface
          discipline, Nov 8 2026): the stand rides at top-[6rem] —
          one row below the supply chip's band and the radar disc's
          header buttons; at the old 3.6rem its full-width row stood
          on both, and its squeezed half-screen width wrapped the
          Descend button into a four-line tower over the belts. */}
      {vehMode === "ship" && vehHud.shipMode === "flying" && vehHud.altitude >= 400 && (
        <div
          data-testid="veh-orbit-stand"
          className="absolute left-1/2 top-[6rem] z-30 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-lg border border-sky-200/40 bg-black/70 px-3 py-1.5"
          style={{ fontSize: "max(12px, calc(0.875rem * var(--hud-ts)))" }}
        >
          <span className="font-bold tracking-widest text-sky-100">🛰 {t("veh.orbit", "ORBIT")}</span>
          {shipLabel && <span className="text-sky-200/80">{shipLabel}</span>}
          <button
            type="button"
            data-testid="veh-orbit-descend"
            className="flex min-h-[44px] items-center whitespace-nowrap rounded-md border border-amber-300/50 bg-amber-400/10 px-3 font-semibold text-amber-100"
            onClick={vehShipLand}
          >
            ▼ {t("veh.orbitDescend", "Descend — bring her down")}
          </button>
          {/* THE JUMP DRIVE (space stitch, Nov 21 2026): its state
              line + door stand in orbit beside Descend — the state
              always reads true (ready / charging with its seconds /
              dead with its reason), and the door jumps to the
              scan's selected contact or the active waypoint,
              speaking its gate when it cannot (the Button Law). */}
          <span data-testid="jump-drive-line" className="text-fuchsia-200/90">
            {jumpHud?.phase === "ready"
              ? t("jump.ready", "Jump drive — ready")
              : jumpHud?.phase === "charging"
                ? t("jump.charging", "Jump drive — charging · {s}s", { s: jumpHud.leftS })
                : jumpHud?.reason
                  ? t(JUMP_REASON_LINES[jumpHud.reason]?.key ?? "jump.deadParked", JUMP_REASON_LINES[jumpHud.reason]?.en ?? "Jump drive — dead.")
                  : t("jump.deadParked", "Jump drive — she must be flying, in orbit, clear of everything real.")}
          </span>
          <button
            type="button"
            data-testid="jump-drive-go"
            className="flex min-h-[44px] items-center whitespace-nowrap rounded-md border border-fuchsia-300/50 bg-fuchsia-400/10 px-3 font-semibold text-fuchsia-100"
            onClick={() => runJump(orbitJumpTarget())}
          >
            ✦ {t("jump.button", "JUMP")}
          </button>
        </div>
      )}
      {/* THE BELT STAND (space chapter Phases 2–3) — a jump is a
          timed, presented transit on the standing 5-minute travel
          clock: never instant, never a fake loading bar. The
          jump's DOOR moved to the sector scan (scan-flight,
          Nov 21 2026: the belts stand there as contacts, and
          FLY THERE starts the crossing); in orbit this stand is
          the header alone. Once she's IN a belt, the stand is
          the work: the rock in range, the cutter, the hold —
          the roster's own capacity over it. */}
      {/* THE BELT STAND renders in orbit (its stay) — and, since
          the stitch, ALSO at rest while the hull carries a hold:
          the unload door lives in this stand, and a parked ship
          with ore aboard must be able to reach it (Findability). */}
      {((beltOrbitGate || aboardHud.units > 0) && beltWin && !beltWin.minimized) && (
        <div data-hud-chrome="" style={{ display: "contents" }}>
          <WindowFrame
            win={beltWin}
            onMinimize={() => minimizeWindow(beltWin.id)}
            onClose={() => closeWindow(beltWin.id)}
          >
          {/* THE BELT STAND (space chapter Phases 2–3), UNDER THE
              WINDOW LAW (Nov 11 2026): what stands here is the
              stand's GUTS inside the shared frame — the frame's bar
              carries the surface title ("Asteroid belts"), drag,
              fold, close, remembered place/size and opacity ride
              the frame and the window store, and the guts scroll
              inside it (the Window Law). The header line below is
              CONTENT, not chrome: it names the belt she is IN, and
              the stand's two modes (the orbit header, the in-belt
              work) share this one body, as they did in the old
              fixed frame. Default open in orbit; the rail's Belts
              tab is its way back (see the open-state plumbing
              above). */}
          <div
            data-testid="belt-stand"
            className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2 text-sky-50"
            style={{ fontSize: "max(11px, calc(0.8125rem * var(--hud-ts)))" }}
          >
          <div className="font-bold uppercase tracking-widest text-sky-200">
            {beltHud ? `🪨 ${beltHud.beltName}` : t("belt.title", "Asteroid belts")}
          </div>
          {/* THE JUMP LIST RETIRED (scan-flight, Nov 21 2026 —
              the owner's ruling: "make scan contacts flyable,
              retire the belt list"). The belts stand in the
              sector scan's orbit read as rim contacts, and since
              the SPACE STITCH (later the same day) their FLY
              THERE is a real flight to the belt's heart in the
              one continuous space — the crossing timer it once
              started is retired whole. In orbit this stand shows
              its header alone; its work is the in-belt body
              below, and the at-rest unload under it. */}
          {beltHud && (
            <>
              <div data-testid="belt-rock-read">
                {beltHud.rockName
                  ? <>⛏ {beltHud.rockName} — {beltHud.rockLeft.toLocaleString()} {t("belt.left", "left")}</>
                  : t("belt.noRock", "No rock in cutting range — fly her to one (throttle + steer).")}
              </div>
              <div data-testid="belt-hold-read" className="font-mono">
                {t("belt.hold", "Hold")} {beltHud.holdUnits.toLocaleString()} / {beltHud.holdCap.toLocaleString()} · 🔥 {beltHud.embers.toLocaleString()} · ⚙ {beltHud.alloys.toLocaleString()}{beltHud.plasma > 0 ? ` · 💜 ${beltHud.plasma.toLocaleString()}` : ""}
              </div>
              {/* HER MASS (Nov 21 2026): the ship's mass as she
                  stands — hull + fit + the hold she's carrying —
                  read where the pass risk is felt. In the belts it
                  is her spec; in the pocket it is also her way
                  out's price, though the wormhole's own numbers
                  are never read anywhere. */}
              <div data-testid="belt-mass-read" className="font-mono">
                {t("wormhole.massLine", "Her mass — {mass}", {
                  mass: Math.round(
                    shipMassOf({
                      cls: shipClass ?? "scout",
                      fitGun:
                        vehicleFits && mountBacked(vehicleFits, "ship") && scoutGunAllowed(fitOf(vehicleFits, "ship").gunKind)
                          ? fitOf(vehicleFits, "ship").gunKind
                          : null,
                      fitTier: vehicleFits ? fitOf(vehicleFits, "ship").tier : 0,
                      holdUnits: beltHud.holdUnits,
                      buggyAboard: !!buggyAboardShip,
                      massMult: hostEffectOfParts(modifierParts, { kind: "ship", ref: "command" }).massMult,
                    }).total,
                  ),
                })}
              </div>
              {beltHud.inPocket && (
                <div data-testid="pocket-line" className="rounded-md border border-violet-300/30 bg-violet-400/5 px-3 py-2 text-violet-100">
                  <div>{t("wormhole.pocketLine", "The Pocket — a salvage field inside the wormhole.")}</div>
                  <div>
                    {wormholeHud && !wormholeHud.open
                      ? t("wormhole.pocketDark", "She is closed. Your ship and her hold stay here, safe, until she stands again — then scan her new mouth out from inside.")
                      : t("wormhole.pocketWayOut", "The only way out is her mouth: scan for it, fly to it, pass.")}
                  </div>
                </div>
              )}
              {beltHud.victorClaim && (
                <div data-testid="belt-victor-claim">
                  {beltHud.victorClaim === "yours"
                    ? t("belt.claimYours", "👑 This Victor rock is yours — its claim stands in the ledger.")
                    : beltHud.victorClaim === "other"
                      ? t("belt.claimOther", "This Victor rock is held by another colony. Win the landing fight to take it.")
                      : t("belt.claimOpen", "This Victor rock is unclaimed. Land and win the ground to hold it.")}
                </div>
              )}
              <button
                type="button"
                data-testid="belt-cut"
                className="flex min-h-[44px] items-center rounded-md border border-amber-300/50 bg-amber-400/10 px-3 font-semibold text-amber-100 disabled:opacity-50"
                disabled={!beltHud.rockName}
                onClick={() => {
                  const veh = vehRef.current;
                  if (!veh.belt) return;
                  // THE MINING MODULE'S GATE (wave 3, Button Law):
                  // starting the cutter without the module fitted
                  // speaks the gate and stands the GO door — the
                  // button itself never dies.
                  if (!veh.belt.cutting && !beltHud.miningTool) {
                    sound.click();
                    setBeltCutGate(true);
                    return;
                  }
                  setBeltCutGate(false);
                  veh.belt.cutting = !veh.belt.cutting;
                  sound.click();
                  setBeltHud({ ...beltHud, cutting: veh.belt.cutting });
                }}
              >
                {beltHud.cutting ? t("belt.stopCut", "Stop cutting") : t("belt.startCut", "Start cutting")}
              </button>
              {beltCutGate && !beltHud.miningTool && (
                <div data-testid="belt-cut-gate" className="flex flex-col gap-1.5">
                  <div className="text-amber-100/90">
                    {t("belt.noMiningModule", "She can't cut without a mining module fitted — the tool seat is empty, or the salvage head is seated.")}
                  </div>
                  <button
                    type="button"
                    data-testid="belt-cut-go-loadout"
                    className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-violet-300/60 bg-violet-400/15 px-3 font-bold text-violet-100"
                    onClick={() => {
                      sound.click();
                      openWindow("ship-loadout", {
                        key: "ship",
                        titleKey: "windows.shipLoadoutTitle",
                        titleFallback: "Ship loadout",
                        props: { atBase: false, vehicleSection: "tool" },
                      });
                    }}
                  >
                    {t("salvage.goLoadout", "Go to the tool seat")}
                  </button>
                </div>
              )}
              {/* IN THE POCKET, the doors below do not exist: no
                  Victor landings, no world jumps — and no Leave,
                  because leaving a belt means flying home and the
                  pocket has no home road. The only way out is her
                  mouth, through the scan (the pass door). The
                  player's own exit from the VIEW always stands —
                  that door is the shell's, not this stand's. */}
              {!beltHud.inPocket && (
              <>
              <button
                type="button"
                data-testid="belt-land"
                className="flex min-h-[44px] items-center rounded-md border border-emerald-300/50 bg-emerald-400/10 px-3 font-semibold text-emerald-100 disabled:opacity-50"
                disabled={!beltHud.victorName}
                onClick={() => {
                  const veh = vehRef.current;
                  if (!veh.belt || !beltHud.victorName) return;
                  const rock = veh.belt.belt.rocks.find((r) => r.id === beltHud.victorName);
                  if (!rock) return;
                  // SPACE FOLLOW-ONS: a host with the rock scene
                  // takes the landing — the rock's own ground opens.
                  if (onLandVictorRock) {
                    sound.click();
                    onLandVictorRock(rock);
                    return;
                  }
                  const ground = victorRockGround(rock);
                  setRockStand({ rockName: rock.id, groundId: ground.id });
                  setVehNote(t("belt.landed", "Down on {rock}. Her lift carries {n} troops — the ground fight for this rock is the next build; the claim judge already stands.", { rock: rock.id, n: troopLift(shipClass ?? "scout") }));
                  sound.click();
                }}
              >
                {beltHud.victorName
                  ? t("belt.landOn", "Land on {rock} (Victor rock)", { rock: beltHud.victorName })
                  : t("belt.landNone", "Land on a Victor rock — none in reach")}
              </button>
              {rockStand && (
                <div data-testid="belt-rock-stand" className="rounded-md border border-emerald-300/30 bg-emerald-400/5 px-3 py-2">
                  <div>🪨 {rockStand.rockName} — {t("belt.rockGround", "rock ground")} <span className="font-mono text-[11px] text-gray-400">{rockStand.groundId}</span></div>
                  <button
                    type="button"
                    data-testid="belt-rock-leave"
                    className="mt-1 flex min-h-[44px] items-center rounded-md border border-white/25 px-3"
                    onClick={() => { setRockStand(null); sound.click(); }}
                  >
                    {t("belt.rockLeave", "Lift off the rock")}
                  </button>
                </div>
              )}
              {/* THE WORLDS (follow-ons F3) — the piloted cross-world
                  jump: you fly YOUR OWN hull to your own colony on
                  another world, on the raid wire's seams. The ship
                  record leaves this world only when the far side
                  confirms her berthed; a refusal charges nothing. */}
              <div data-testid="belt-worlds" className="border-t border-white/10 pt-1.5">
                <div className="font-bold uppercase tracking-widest text-sky-200">
                  {t("jump.title", "Jump — pilot her yourself")}
                </div>
                {KNOWN_SERVERS.filter((s) => s.id !== WORLD_CONFIG_PUBLIC.worldId).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`belt-jump-${s.id}`}
                    disabled={!beltToken || jumpBusy}
                    className="mt-1 flex min-h-[44px] w-full items-center rounded-md border border-sky-300/40 bg-sky-400/10 px-3 font-semibold text-sky-100 disabled:opacity-50"
                    onClick={() => {
                      if (!beltToken || jumpBusy) return;
                      setJumpBusy(true);
                      sound.click();
                      void jumpShipFn({ data: { token: beltToken, toWorldId: s.id } })
                        .then((res) => {
                          const r = res as { ok?: boolean; error?: string };
                          if (r.ok) {
                            setVehNote(t("jump.away", "She's away — berthed at your colony on {world}. You jumped with her; this stand is done.", { world: s.name }));
                            // The pilot leaves with the hull: the
                            // stand ends through the standing exit.
                            window.setTimeout(() => exitRef.current(), 1200);
                          } else {
                            setVehNote(r.error ?? t("jump.refused", "The jump was refused — nothing was charged."));
                          }
                        })
                        .catch(() => setVehNote(t("jump.failed", "The jump call failed — she never left, nothing was charged.")))
                        .finally(() => setJumpBusy(false));
                    }}
                  >
                    {t("jump.to", "Jump to {world}", { world: s.name })}
                  </button>
                ))}
                {(beltLedger?.visiting ?? [])
                  .filter((v) => v.originWorldId === WORLD_CONFIG_PUBLIC.worldId)
                  .map((v) => (
                    <button
                      key={v.shipId}
                      type="button"
                      data-testid="belt-jump-home"
                      disabled={!beltToken || jumpBusy}
                      className="mt-1 flex min-h-[44px] w-full items-center rounded-md border border-emerald-300/40 bg-emerald-400/10 px-3 font-semibold text-emerald-100 disabled:opacity-50"
                      onClick={() => {
                        if (!beltToken || jumpBusy) return;
                        setJumpBusy(true);
                        sound.click();
                        void jumpShipFn({ data: { token: beltToken, fromVisiting: v.shipId } })
                          .then((res) => {
                            const r = res as { ok?: boolean; error?: string };
                            if (r.ok) {
                              setVehNote(t("jump.homeAway", "She's away — home again on {world}.", { world: v.originWorldName }));
                              window.setTimeout(() => exitRef.current(), 1200);
                            } else {
                              setVehNote(r.error ?? t("jump.refused", "The jump was refused — nothing was charged."));
                            }
                          })
                          .catch(() => setVehNote(t("jump.failed", "The jump call failed — she never left, nothing was charged.")))
                          .finally(() => setJumpBusy(false));
                      }}
                    >
                      {t("jump.home", "Jump {ship} home to {world}", { ship: v.name, world: v.originWorldName })}
                    </button>
                  ))}
              </div>
              </>
              )}
              {!beltHud.inPocket && (
              <div data-testid="belt-fly-out" className="rounded-md border border-white/15 px-3 py-2 text-sky-200/85">
                {t("belt.flyOut", "The way out is the rim — fly her out across it. Her hold rides with her; unload it where she parks.")}
              </div>
              )}
            </>
          )}
          {/* THE HOLD ABOARD, AT REST (space stitch): no belt
              session stands, but the hull still carries — the
              unload door stands here, in the stand that owns the
              hold's reads. Parked only: the server credits the
              colony's real stores (beltUnloadFn); a flying tap
              gets the gate line, never a dead button. */}
          {!beltHud && aboardHud.units > 0 && (
            <div data-testid="belt-aboard" className="flex flex-col gap-1.5 border-t border-white/10 pt-1.5">
              <div data-testid="belt-aboard-read" className="font-mono">
                {t("belt.aboard", "Aboard")} {aboardHud.units.toLocaleString()} · 🔥 {aboardHud.embers.toLocaleString()} · ⚙ {aboardHud.alloys.toLocaleString()}{aboardHud.plasma > 0 ? ` · 💜 ${aboardHud.plasma.toLocaleString()}` : ""}
              </div>
              <button
                type="button"
                data-testid="belt-unload"
                className="flex min-h-[44px] items-center rounded-md border border-amber-300/50 bg-amber-400/10 px-3 font-semibold text-amber-100"
                onClick={() => {
                  const veh = vehRef.current;
                  sound.click();
                  if (!veh.ship || veh.ship.mode !== "parked") {
                    setVehNote(t("belt.unloadGate", "The unload waits on a parked ship — land her, then unload."));
                    return;
                  }
                  const hold = veh.aboardHold;
                  if (!beltToken) {
                    setVehNote(t("belt.unloadNoLink", "No standing link to the colony — the ore stays aboard."));
                    return;
                  }
                  const sent = { embers: hold.embers, alloys: hold.alloys, plasma: hold.plasma ?? 0 };
                  void beltUnloadFn({ data: { token: beltToken, embers: sent.embers, alloys: sent.alloys, plasma: sent.plasma } })
                    .then((res) => {
                      const r = res as { ok?: boolean; moved?: { embers: number; alloys: number; plasma?: number } };
                      if (r.ok && r.moved) {
                        hold.embers = 0;
                        hold.alloys = 0;
                        hold.plasma = 0;
                        hold.units = 0;
                        setAboardHud({ units: 0, embers: 0, alloys: 0, plasma: 0 });
                        setVehNote(
                          (r.moved.plasma ?? 0) > 0
                            ? t("belt.unloadedPlasma", "Unloaded at home: {e} embers · {a} alloys · {p} plasma, in the colony stores.", { e: r.moved.embers, a: r.moved.alloys, p: r.moved.plasma ?? 0 })
                            : t("belt.unloaded", "Unloaded at home: {e} embers · {a} alloys, in the colony stores.", { e: r.moved.embers, a: r.moved.alloys }),
                        );
                      }
                    })
                    .catch(() => setVehNote(t("belt.unloadFailed", "The unload call failed — the ore is still aboard.")));
                }}
              >
                {t("belt.unload", "Unload the hold into the colony stores")}
              </button>
            </div>
          )}
          </div>
          </WindowFrame>
        </div>
      )}
      {scanWin && (
        <div data-hud-chrome="" style={{ display: "contents" }}>
          <WindowFrame
            win={scanWin}
            onMinimize={() => minimizeWindow(scanWin.id)}
            onClose={() => closeWindow(scanWin.id)}
          >
          {/* THE SECTOR SCAN (space warfare foundation, Nov 21
              2026) UNDER THE WINDOW LAW: the guts inside the shared
              frame. The plot IS the interface (the owner's no-list
              ruling): contacts stand where they stand in the sector
              — amber diamonds for masses (never a faction colour),
              hull triangles for ships in the RADAR COLOR LAW — and
              every contact is a fingertip tap target whose read
              stands under the plot in spelled-out lines. The scene
              stays primary; this window floats over the flight. */}
          <div
            data-testid="sector-scan"
            className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2 text-sky-50"
            style={{ fontSize: "max(11px, calc(0.8125rem * var(--hud-ts)))" }}
          >
          <div className="font-bold uppercase tracking-widest text-sky-200">
            {scanHud?.approach
              ? `📡 ${t("scan.approach", "On approach — {belt}", { belt: scanHud.beltName ?? "" })}`
              : scanHud?.frame === "belt"
                ? `📡 ${scanHud.beltName ?? ""}`
                : scanHud?.sector
                  ? `📡 ${t("scan.sector", "Sector {col} × {row}", { col: scanHud.sector.col, row: scanHud.sector.row })}`
                  : `📡 ${t("scan.title", "Sector scan")}`}
          </div>
          {(gravimetricLvl ?? 0) < 1 ? (
            /* THE DOOR RULE (owner, Nov 21 2026): the scan door
               stands for everyone; a player short of the training
               gate gets ONE plain line naming what's missing and a
               GO door to the Lab — never a silent absence, never a
               dead button. The gate names TRAINING only; the
               wormhole's numbers are not spoken anywhere. The GO
               door leaves the ground for the Cradle, where the Lab
               stands (no deeper ground→Lab link exists today). */
            <div data-testid="sector-scan-gate" className="flex flex-col gap-2">
              <div>{t("scan.gateLine", "The sector scan is dark — Gravimetrics I in the Lab opens it.")}</div>
              <button
                type="button"
                data-testid="scan-gate-go"
                className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-violet-300/60 bg-violet-400/15 px-3 font-bold text-violet-100"
                onClick={() => { sound.click(); exitRef.current(); }}
              >
                {t("scan.gateGo", "Go to the Lab")}
              </button>
            </div>
          ) : (() => {
            const hud = scanHud;
            const inRange = hud ? contactsInRange(hud.contacts, hud.cx, hud.cz, hud.rangeM) : [];
            const sel = inRange.find((c) => c.id === scanSel) ?? null;
            const SHIP_FILL: Record<string, string> = {
              mine: "#34d399",
              neutral: "#60a5fa",
              aligned: "#c084fc",
              enemy: "#ef4444",
              system: "#fbbf24",
            };
            return (
              <>
                <div
                  data-testid="scan-plot"
                  className="relative mx-auto aspect-square w-full max-w-[300px] shrink-0 overflow-hidden rounded-full border border-sky-300/40 bg-sky-950/60"
                >
                  {[0, 12.5, 25, 37.5].map((inset) => (
                    <div
                      key={inset}
                      aria-hidden="true"
                      className="absolute rounded-full border border-sky-200/15"
                      style={{ inset: `${inset}%` }}
                    />
                  ))}
                  <div aria-hidden="true" className="absolute left-1/2 top-1 -translate-x-1/2 font-bold text-sky-200/80">N</div>
                  {/* The reader's own hull at the centre of his sector. */}
                  <div
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-base"
                    style={{ color: "#34d399" }}
                  >
                    ▲
                  </div>
                  {hud && [...inRange].reverse().map((c) => {
                    // Farthest first, nearest last (drive-found, Nov
                    // 21 2026): the 44 px tap targets overlap where
                    // contacts cluster, and the NEAREST contact — the
                    // one the pilot most needs — must win the overlap,
                    // so it paints (and hit-tests) on top.
                    const px = 50 + ((c.x - hud.cx) / hud.rangeM) * 50;
                    const py = 50 - ((c.z - hud.cz) / hud.rangeM) * 50;
                    const isSel = sel?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`scan-contact-${c.id}`}
                        aria-label={`${c.name} — ${c.classLine}`}
                        className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${isSel ? "bg-white/15 ring-2 ring-white/70" : ""}`}
                        style={{ left: `${px}%`, top: `${py}%` }}
                        onClick={() => { sound.click(); selectScan(isSel ? null : c.id); }}
                      >
                        <span
                          aria-hidden="true"
                          className="text-lg leading-none"
                          style={{ color: c.cls === "anomaly" ? "#fbbf24" : c.cls === "wormhole" ? "#a78bfa" : c.cls === "wreck" ? "#d6d3d1" : (SHIP_FILL[c.standing] ?? "#60a5fa"), textShadow: "0 0 6px rgba(0,0,0,0.9)" }}
                        >
                          {c.cls === "anomaly" ? "◆" : c.cls === "wormhole" ? "◎" : c.cls === "wreck" ? "▽" : c.cls === "chorus" ? "▼" : "▲"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-sky-300">
                  {inRange.length
                    ? t("scan.contacts", "{n} contacts", { n: inRange.length })
                    : t("scan.empty", "No contacts in this sector.")}
                </div>
                {sel && hud && (
                  <div
                    data-testid="scan-read"
                    className="flex flex-col gap-0.5 rounded-md border border-white/20 bg-black/40 px-3 py-2"
                  >
                    <div><span className="text-sky-300">{t("scan.name", "Name")}</span> — {sel.name}</div>
                    <div><span className="text-sky-300">{t("scan.class", "Class")}</span> — {sel.classLine}</div>
                    <div><span className="text-sky-300">{t("scan.dist", "Dist")}</span> — {sel.rim ? t("scan.distOrbit", "In orbit — all around this world") : distanceLine(contactDistance(hud.cx, hud.cz, sel))}</div>
                    <div>
                      <span className="text-sky-300">{t("scan.bearing", "Bearing")}</span> —{" "}
                      {sel.rim
                        ? t("scan.allAround", "All around")
                        : (() => {
                            const b = bearingOf(sel.x - hud.cx, sel.z - hud.cz);
                            return b ? `${b.point} · ${b.deg}°` : t("scan.here", "Here — at your stand");
                          })()}
                    </div>
                    {sel.lines.map((l) => (
                      <div key={l.label}><span className="text-sky-300">{l.label}</span> — {l.value}</div>
                    ))}
                    {/* FLY THERE (scan-flight, Nov 21 2026): the
                        contact's own travel verb — always standing,
                        always tappable; a gate answers in one
                        plain line (the Button Law), never a
                        disabled button. */}
                    <button
                      type="button"
                      data-testid="scan-fly-there"
                      className="mt-1 flex min-h-[44px] items-center justify-center rounded-md border border-sky-300/50 bg-sky-400/10 px-3 font-semibold text-sky-100 active:brightness-125"
                      onClick={() => scanFlyThere(sel)}
                    >
                      {t("scan.flyThere", "🚀 FLY THERE")}
                    </button>
                    {/* JUMP THERE (space stitch, Nov 21 2026): the
                        jump drive's door on the same read — one tap
                        when the drive stands ready; a charging or
                        dead drive answers with its reason in one
                        line (the Button Law), never a dead button. */}
                    <button
                      type="button"
                      data-testid="scan-jump-there"
                      className="mt-1 flex min-h-[44px] items-center justify-center rounded-md border border-fuchsia-300/50 bg-fuchsia-400/10 px-3 font-semibold text-fuchsia-100 active:brightness-125"
                      onClick={() => scanJumpThere(sel)}
                    >
                      {t("scan.jumpThere", "✦ JUMP THERE")}
                    </button>
                    {sel.cls === "wormhole" && (
                      <>
                        {/* THE PASS DOOR (owner, Nov 21 2026):
                            "make her clickable with simple enter" —
                            ONE tap when she stands at the mouth; the
                            pass and its spending happen as the
                            transit. Out of reach the door still
                            stands and speaks the way (never a dead
                            button). Her numbers are never here —
                            class and the tell are all the scan knows. */}
                        <button
                          type="button"
                          data-testid="scan-wormhole-enter"
                          disabled={wormholeBusy}
                          className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-md border border-violet-300/60 bg-violet-400/15 px-3 font-bold text-violet-100 disabled:opacity-50"
                          onClick={() => runWormholePass(beltHud?.inPocket ? "out" : "in")}
                        >
                          {beltHud?.inPocket
                            ? t("wormhole.passOut", "Enter — pass out")
                            : t("wormhole.enter", "Enter the wormhole")}
                        </button>
                        <div className="text-violet-200/80">
                          {contactDistance(hud.cx, hud.cz, sel) <= WORMHOLE_REACH_M
                            ? t("wormhole.atMouth", "You stand at her mouth — one tap and you're through.")
                            : t("wormhole.flyTo", "Fly her to the mouth — the door answers when you stand at it.")}
                        </div>
                      </>
                    )}
                    {sel.cls === "wreck" && sel.wreckId && (
                      <>
                        {/* THE SALVAGE MANIFEST + WORK IT (salvage
                            build, Nov 22 2026): what survived her
                            fall, by fate, one fact per line — then
                            the work door. The door stands always;
                            the server judges the module, the range
                            and the hold, and answers in plain words
                            (the Button Law). A no-module answer
                            carries the GO door to the tool seat. */}
                        {(() => {
                          const w = salvageRef.current?.wrecks.find((r) => r.id === sel.wreckId);
                          return w ? (
                            <div data-testid="scan-wreck-manifest" className="mt-1 flex flex-col gap-0.5">
                              {w.manifest.map((l) => (
                                <div key={l.label}><span className="text-sky-300">{l.label}</span> — {l.value}</div>
                              ))}
                            </div>
                          ) : null;
                        })()}
                        <button
                          type="button"
                          data-testid="scan-wreck-work"
                          disabled={salvageBusy}
                          className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-md border border-amber-300/60 bg-amber-400/15 px-3 font-bold text-amber-100 disabled:opacity-50"
                          onClick={() => workWreckFromScan(sel.wreckId!)}
                        >
                          {t("salvage.workIt", "⚒ WORK IT")}
                        </button>
                        {salvageNote && (
                          <div data-testid="scan-wreck-note" className="text-amber-100/90">{salvageNote}</div>
                        )}
                        {salvageStop === "no-module" && (
                          <button
                            type="button"
                            data-testid="scan-wreck-go-loadout"
                            className="mt-1 flex min-h-[44px] w-full items-center justify-center rounded-md border border-violet-300/60 bg-violet-400/15 px-3 font-bold text-violet-100"
                            onClick={() => {
                              sound.click();
                              openWindow("ship-loadout", {
                                key: "ship",
                                titleKey: "windows.shipLoadoutTitle",
                                titleFallback: "Ship loadout",
                                props: { atBase: false, vehicleSection: "tool" },
                              });
                            }}
                          >
                            {t("salvage.goLoadout", "Go to the tool seat")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            );
          })()}
          </div>
          </WindowFrame>
        </div>
      )}
      {wormholeFace && (
        /* HER FACE (the art ruling, Nov 21 2026): the approved
           first-sight picture — what a player SEES when he closes
           with the mouth and passes. At range she stays invisible
           (scan-only); this is the scan's promise kept, shown for
           the transit's breath and gone. A tap dismisses her. */
        <button
          type="button"
          data-testid="wormhole-face"
          aria-label={t("wormhole.faceAlt", "The wormhole — a dark mouth, starlight bent outward around her")}
          className="absolute inset-0 z-40 block h-full w-full cursor-pointer"
          onClick={() => { sound.click(); setWormholeFace(false); }}
        >
          <img
            src="/art/space/wormhole-face.webp"
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        </button>
      )}
      {/* THE TRANSIT READ DIED WITH THE TRANSIT (space stitch,
          Nov 21 2026): there is no crossing to clock — a belt is
          entered by crossing its rim, and the belt stand's arrival
          note is the whole ceremony. */}
      {/* THE SUPPLY COUNT — one count for the seat you're in; it
          survives the hot switch (it is fight-critical chrome, not
          decoration). See supplyChipNow for the ledger rules. */}
      {(() => {
        const chip = supplyChipNow();
        if (!chip) return null;
        return (
          <div
            data-testid="ground-supply-count"
            className="absolute right-2 top-[3.6rem] z-30 flex items-center gap-1.5 rounded-lg border border-amber-200/35 bg-black/65 px-2 py-1 font-semibold text-amber-100"
            style={{ fontSize: "max(11px, calc(0.8125rem * var(--hud-ts)))" }}
          >
            <span aria-hidden="true">{chip.icon}</span>
            <span>{chip.label}</span>
            <span className="font-mono font-bold text-white">{chip.count}</span>
            {chip.sub && <span className="text-amber-200/70">{chip.sub}</span>}
          </div>
        );
      })()}
      {/* THE MUSTER CHECK-IN CHIP (rally finish, Nov 12 2026): the
          host offers it only when the player's saved stand already
          stands within arrival reach of the muster on this ground —
          one tap posts the real arrival. Action chrome: it stands
          down under the hot switch. A refusal answers in the chip
          itself, bare text, and the chip stays honest. */}
      {/* THE SECTION CHIP (planet stitch, Nov 20 2026): where on the
          WORLD the hero stands — his section's address, and the name
          of the colony holding it when one stands there. Wayfinding
          under the Findability Law: a man crossing three sections of
          open country should be able to SEE the ground change hands.
          Rides only on grounds the stitch rides (the home ground);
          the loop publishes it on change, never per frame. */}
      {stitchUi && !hudOff && (
        <div
          className="pointer-events-none absolute right-2 top-[5rem] z-30 rounded-lg border border-white/20 bg-black/60 px-2 py-1 text-[11px] font-semibold text-white/90"
          data-testid="ground-section-chip"
        >
          🧭 {t("stitch.section", "Section {id}", { id: `${stitchUi.section.col}×${stitchUi.section.row}` })}
          {stitchUi.holder ? <span className="text-amber-200/95"> · {stitchUi.holder}</span> : null}
        </div>
      )}
      {rallyCheckIn && !hudOff && (() => {
        const rallyChipDone = rallyChipDoneFor === rallyCheckIn.rallyId;
        return (
        <div className="absolute right-2 top-[6.3rem] z-30 flex flex-col items-end gap-1" data-testid="ground-rally-chip-wrap">
          <button
            type="button"
            data-testid="ground-rally-checkin"
            disabled={rallyChipDone}
            onClick={() => {
              if (!beltToken) {
                setRallyChipNote(t("logi.hint.noToken", "No standing link to the colony — the check-in cannot be posted from here."));
                return;
              }
              void rallyMusterArriveFn({ data: { token: beltToken, rallyId: rallyCheckIn.rallyId } }).then((r) => {
                if (r && typeof r === "object" && "ok" in r && (r as { ok: boolean }).ok) {
                  setRallyChipDoneFor(rallyCheckIn.rallyId);
                  setRallyChipNote(null);
                } else {
                  const err = (r as { error?: string } | null)?.error;
                  setRallyChipNote(err ?? t("rally.chipRefused", "The muster refused the check-in."));
                }
              }).catch(() => setRallyChipNote(t("rally.chipRefused", "The muster refused the check-in.")));
            }}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-200/40 bg-black/65 px-2.5 py-1.5 font-semibold text-emerald-100 disabled:opacity-80"
            style={{ fontSize: "max(11px, calc(0.8125rem * var(--hud-ts)))" }}
          >
            <span aria-hidden="true">📯</span>
            <span>
              {rallyChipDone
                ? t("rally.chipDone", "Checked in — {rally}", { rally: rallyCheckIn.rallyName })
                : t("rally.chipCheckIn", "Check in — {rally} at {place}", { rally: rallyCheckIn.rallyName, place: rallyCheckIn.musterLabel })}
            </span>
          </button>
          {rallyChipNote && (
            <p className="max-w-[16rem] text-right font-semibold text-rose-200" style={{ fontSize: "max(11px, calc(0.75rem * var(--hud-ts)))", textShadow: "0 1px 3px rgba(0,0,0,0.9)" }}>
              {rallyChipNote}
            </p>
          )}
        </div>
        );
      })()}
      {/* THE DOOR GATE — an exit asked for away from the door
          answers, it never just fails: the line, the arrow, the
          beacon. Raised by Escape, the radar glass, the victory
          panel's leave door and the stage chrome's ◀ Return —
          every one of them now points home instead of leaving. */}
      {doorGate && (
        <div
          data-testid="ground-door-gate"
          className="pointer-events-none absolute left-1/2 top-[4.25rem] z-30 -translate-x-1/2 whitespace-nowrap rounded-lg border border-sky-200/40 bg-black/70 px-4 py-2 text-sm font-semibold text-sky-100"
        >
          {t("ground.door.gate", "The door is the way out")}
        </div>
      )}
      {/* the edge arrow — leans toward the door while guidance lives;
          the loop drives its bearing, lean and distance readout */}
      <div
        ref={doorArrowRef}
        data-testid="ground-door-arrow"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-24 left-1/2 z-30 flex flex-col items-center text-sky-200 transition-opacity duration-300"
        style={{ opacity: 0 }}
      >
        <span className="text-2xl drop-shadow-[0_0_6px_rgba(125,211,252,0.85)]">➤</span>
        <span ref={doorDistRef} className="text-[11px] font-bold tracking-widest" />
      </div>
      {/* THE HORIZON TRIANGLE (owner, Nov 9 2026 — minimal nav):
          toggled down, this is the WHOLE navigation display — one
          triangle on the horizon that he is headed to, always.
          The loop leans it across the top band toward the active
          waypoint and writes the mark + true distance under it.
          Navigation is not decoration: it stands under the hot
          switch too, like the mini radar. */}
      <div
        ref={navArrowWrapRef}
        data-testid="ground-nav-triangle"
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[5.5rem] z-30 flex -translate-x-1/2 flex-col items-center text-amber-300 transition-opacity duration-300"
        style={{ opacity: 0 }}
      >
        <span ref={navArrowRef} className="inline-block text-[22px] leading-none drop-shadow-[0_0_6px_rgba(251,191,36,0.85)]">▲</span>
        <span ref={navArrowLabelRef} className="mt-0.5 whitespace-nowrap text-[11px] font-bold tracking-widest [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]" />
      </div>
      {/* The waypoint word — BARE TEXT (owner, Nov 9 2026):
          arrivals and refusals from the nav system are words on
          the scene with a shadow, no box, and they fade. */}
      {navNote && (
        <div
          data-testid="ground-nav-note"
          className="pointer-events-none absolute bottom-[210px] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap text-[13px] font-bold text-amber-200 [text-shadow:0_1px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]"
        >
          {navNote}
        </div>
      )}
      {/* The door's answer — BARE TEXT, the nav note's sibling
          (door-fix, Nov 19 2026): when a tap on the step cannot
          complete, the door says why, with the distance, in the
          door's own sky tone. Words on the scene, no box, fading.
          Stands one line higher when the nav note is also up. */}
      {doorNote && (
        <div
          data-testid="ground-door-note"
          className={`pointer-events-none absolute ${navNote ? "bottom-[234px]" : "bottom-[210px]"} left-1/2 z-30 -translate-x-1/2 whitespace-nowrap text-[13px] font-bold text-sky-200 [text-shadow:0_1px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]`}
        >
          {doorNote}
        </div>
      )}
      {/* THE GLASS OFFER (owner, Nov 9 2026): a long-press on
          empty radar ground offers the mark — this chip is the
          offer; Set plants it, ✕ lets it go. It is a question the
          player must answer, so it keeps its frame. */}
      {wpOffer && (
        <div
          data-testid="ground-nav-offer"
          className="absolute bottom-[248px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg border border-amber-200/50 bg-black/75 px-3 py-2"
        >
          <span className="text-[13px] font-semibold text-amber-100">{t("nav.offerHere", "Set a waypoint here?")}</span>
          <button
            type="button"
            data-testid="ground-nav-offer-set"
            onClick={() => { const at = wpOffer; setWpOffer(null); addWaypointAt(at); }}
            className="flex min-h-[44px] items-center rounded-md border border-amber-300/60 bg-amber-400/15 px-3 text-[13px] font-bold text-amber-100"
          >
            ⚑ {t("nav.offerSet", "Set waypoint")}
          </button>
          <button
            type="button"
            data-testid="ground-nav-offer-close"
            aria-label={t("nav.offerClose", "Not here")}
            onClick={() => { sound.click(); setWpOffer(null); }}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-white/30 text-white/85"
          >
            ✕
          </button>
        </div>
      )}
      {/* THE PATROL CLIP (owner, Nov 26 2026 — THE WAITING-EXECUTE
          PATTERN): the draft stands while he drops points on the
          radar; the clip names the squad, counts the points, and
          offers Undo/Cancel — it never commits anything by itself
          and never rushes him. EXECUTE stands apart (below). */}
      {/* THE CROSSING (door-gated POV, Nov 26 2026): while the
          hero stands within a door's radius on the ground, the
          door names itself — one tap crosses into the survey
          stand. The command door offers the same crossing beside
          its standing step inside; neither is a remote flip. */}
      {nearDoor && camMode !== "overland" && (
        <button
          type="button"
          data-testid="ground-door-cross"
          onClick={() => crossDoor(nearDoor)}
          className="absolute bottom-[196px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg border border-amber-200/60 bg-black/75 px-3 py-2 text-[13px] font-semibold text-amber-100"
        >
          🚪 {t("ground.door.cross", "Cross the {name} — step up to the survey", { name: nearDoor.name })}
        </button>
      )}
      {patrolDraft && (
        <div
          data-testid="ground-patrol-clip"
          className="absolute bottom-[248px] left-1/2 z-30 flex max-w-[92vw] -translate-x-1/2 flex-col gap-1 rounded-lg border border-emerald-200/50 bg-black/75 px-3 py-2"
        >
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-[13px] font-semibold text-emerald-100">
              🗺 {t("ground.patrol.title", "Patrol — {name}", { name: patrolDraft.name })}
            </span>
            <span className="text-[12px] text-white/75">
              {patrolDraft.points.length === 0
                ? t("ground.patrol.countNone", "No waypoints yet — tap the radar.")
                : t("ground.patrol.count", "{count} waypoints set.", { count: patrolDraft.points.length })}
            </span>
            {patrolDraft.points.length > 0 && (
              <button
                type="button"
                data-testid="ground-patrol-undo"
                onClick={() => { sound.click(); setPatrolDraft((d) => (d ? { ...d, points: d.points.slice(0, -1) } : d)); }}
                className="flex min-h-[44px] items-center rounded-md border border-white/30 px-3 text-[13px] font-bold text-white/85"
              >
                ↩ {t("ground.patrol.undo", "Undo last")}
              </button>
            )}
            <button
              type="button"
              data-testid="ground-patrol-cancel"
              onClick={() => { sound.click(); setPatrolDraft(null); }}
              className="flex min-h-[44px] items-center rounded-md border border-white/30 px-3 text-[13px] font-bold text-white/85"
            >
              ✕ {t("ground.patrol.cancel", "Cancel")}
            </button>
          </div>
          <span className="text-[11px] leading-snug text-white/60">
            {t("ground.patrol.hint", "Tap the radar to drop waypoints. Waypoint 1 is the start; the squad walks them in order, then back down the same points.")}
          </span>
        </div>
      )}
      {/* EXECUTE — floating at the side, waiting (owner, Nov 26
          2026): it appears the moment the second waypoint lands
          and stands there while he keeps adding; he hits it when
          HE is ready. Below two points it does not stand at all —
          the minimum is the appearance, not a disabled button. */}
      {patrolDraft && patrolDraft.points.length >= 2 && (
        <button
          type="button"
          data-testid="ground-patrol-execute"
          onClick={executePatrol}
          className="absolute right-3 top-1/2 z-30 flex min-h-[52px] -translate-y-1/2 items-center rounded-lg border border-emerald-300/70 bg-emerald-500/25 px-4 text-[15px] font-bold text-emerald-100 shadow-lg"
        >
          ▶ {t("ground.patrol.execute", "Execute patrol")}
        </button>
      )}
      {/* THE DOOR — the only way off the ground (NO DEATH-DODGE,
          owner Nov 6 2026). Offered by the loop while the hero
          stands AT the command center's door, in the same contract
          as the base door below: the loop drives visibility, React
          owns the tap, ≥48px. The tap is the step THROUGH — the
          one completion of a leave in the game, and the moment the
          books close. NOT hud chrome: the hot switch hides
          decoration, and the only way out is not decoration — when
          he stands at the door under the switch, the step still
          stands. It stacks above the other proximity doors (base
          40, machine 56, this 64) so two doors never cover. */}
      <div
        ref={doorPromptRef}
        style={{ display: "none" }}
        className="absolute bottom-64 left-1/2 z-30 -translate-x-1/2"
      >
        <button
          type="button"
          data-testid="ground-door-step"
          className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-sky-300/60 bg-black/75 px-4 text-sm font-bold text-sky-100 shadow-xl"
          onClick={() => {
            sound.click();
            stepThroughDoor();
          }}
        >
          🚪 {t("ground.door.step", "Step through the door")}
        </button>
      </div>
      {/* THE PLANT — offered by the loop while the hero stands at an
          unclaimed deposit (≥48px; stacks below the door's offer). */}
      <div
        ref={plantPromptRef}
        style={{ display: "none" }}
        className="absolute bottom-52 left-1/2 z-30 -translate-x-1/2"
      >
        <button
          type="button"
          data-testid="ground-site-plant"
          data-tut-lit={plantLit ? "yes" : undefined}
          className={`flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-orange-300/60 bg-black/75 px-4 text-sm font-bold text-orange-100 shadow-xl ${plantLit ? "ring-2 ring-amber-300" : ""}`}
          onClick={() => {
            const idx = plantRef.current.target;
            const pose = poseRef.current;
            if (idx === null || !pose || !plantRef.current.onPlant) return;
            sound.click();
            plantRef.current.onPlant(idx, pose.x, pose.z);
          }}
        >
          ⛏️ {t("site.extractor.plantPrompt", "Plant the extractor here")}
        </button>
      </div>
      {/* FORWARD BASE DOOR — offered by the loop while the hero stands
          at a base's shore-face door (≥44px, the Button Law); the tap
          opens the base window — the inside of the base. */}
      <div
        ref={fbDoorRef}
        style={{ display: "none" }}
        className="absolute bottom-40 left-1/2 z-30 -translate-x-1/2"
      >
        <button
          type="button"
          data-testid="ground-fb-door"
          className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-amber-300/50 bg-black/75 px-4 text-sm font-semibold text-amber-100 shadow-xl"
          onClick={() => {
            const id = fbDoorSiteRef.current;
            if (id && onForwardBaseDoor) {
              sound.click();
              onForwardBaseDoor(id);
            }
          }}
        >
          🚪 {t("forwardBase.enterDoor", "Enter the forward base", { name: fbDoorName ?? "" })}
        </button>
      </div>
      {/* STANDING TURRET — the in-person door (Nov 4 2026): offered
          by the loop while the hero stands at one of his own guns;
          the tap opens THE turret card (TurretCard.tsx — the same
          card the satellite opens). ≥48px, the Button Law. */}
      <div
        ref={turretPromptRef}
        style={{ display: "none" }}
        className="absolute bottom-40 left-1/2 z-30 -translate-x-1/2"
      >
        <button
          type="button"
          data-testid="ground-turret-prompt"
          className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-amber-300/50 bg-black/75 px-4 text-sm font-semibold text-amber-100 shadow-xl"
          onClick={() => {
            const id = turretNearRef.current;
            if (id) {
              sound.click();
              setGroundTurretId(id);
            }
          }}
        >
          🛠️ {t("ground.turret.work", "Work the {name}", { name: turretNearName ?? "" })}
        </button>
      </div>
      {/* STANDING AT A MACHINE — the in-person doors (scene joinery,
          Nov 6 2026; the BOARD door added by the FREE-TRAVEL LAW,
          Nov 20 2026): offered by the loop while the hero stands at
          his parked buggy or his landed ship (buggy ≤ 4 m, ship
          ≤ 6 m). THE BOARD DOOR IS THE MOUNTING — no window, no
          remote gate: walk up, tap, you're in the seat. The WORK
          door keeps the machine's radial wheel where she stands
          (Wizard law — the fit is reachable where the machine is).
          Stands one line above the turret prompt so the doors never
          stack. ≥48px, the Button Law. */}
      <div
        ref={vehPromptRef}
        data-hud-chrome=""
        style={{ display: "none" }}
        className="absolute bottom-56 left-1/2 z-30 w-full -translate-x-1/2 flex-col items-center px-2"
      >
        {/* THE LOAD ROW RIDES THIS SAME COLUMN (boarding fix,
            Nov 23 2026): the load prompt used to stand as its own
            absolute layer at bottom-72 — written when the doors
            row below was ONE line. The row wraps to two lines on a
            phone now, growing up into the load layer's band, and
            the load button (later in the DOM, same z) swallowed
            every tap across the BOARD door's whole face: walk-up
            boarding beside a landed ship — the load offer's exact
            standing conditions — loaded the buggy aboard instead
            of seating the driver. One column, flow layout: the
            stack can never overlap its own doors again. The loop
            still toggles this row by its own ref. */}
        <div
          ref={loadPromptRef}
          data-hud-chrome=""
          style={{ display: "none" }}
          className="mb-2 flex-col items-center"
        >
          <button
            type="button"
            data-testid="ground-load-prompt"
            disabled={loadBusy}
            className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-emerald-300/60 bg-black/80 px-4 text-sm font-bold text-emerald-100 shadow-xl"
            onClick={() => {
              const verb = loadOfferRef.current;
              const fn = vehPropsRef.current.onRecoveryVerb;
              if (!verb || !fn || loadBusy) return;
              sound.click();
              setLoadBusy(true);
              void fn(verb === "load" ? "load-buggy" : "unload-buggy")
                .then((r) => {
                  setLoadBusy(false);
                  if (r && r.ok) {
                    sound.success();
                    showLoadNote(
                      verb === "load"
                        ? t("ground.loadBuggy.done", "The buggy drives aboard the command ship — she travels where the ship travels.")
                        : t("ground.unloadBuggy.done", "The buggy stands by the ship, ready to drive."),
                      6000,
                    );
                    if (verb === "load") {
                      // She clears from this ground NOW — the aboard
                      // flag lands with the state refresh a beat later
                      // and the despawn seam would do the same; doing
                      // it here keeps the receipt honest.
                      const veh = vehRef.current;
                      if (veh.mode === "buggy") veh.mode = "foot";
                      veh.buggy = null;
                      veh.machineDue = true;
                    }
                  } else {
                    sound.error();
                    showLoadNote(
                      r && r.error ? r.error : t("ground.recovery.unreachable", "The ship didn't answer — try again."),
                      10000,
                    );
                  }
                })
                .catch(() => {
                  setLoadBusy(false);
                  sound.error();
                  showLoadNote(t("ground.recovery.unreachable", "The ship didn't answer — try again."), 10000);
                });
            }}
          >
            {loadOffer === "unload"
              ? `🚚 ${t("ground.unloadBuggy.prompt", "Unload the buggy")}`
              : `🚚 ${t("ground.loadBuggy.prompt", "Load the buggy aboard")}`}
          </button>
        </div>
        {/* The row WRAPS (pilot-recovery proof, Nov 21 2026): with
            three doors standing — Board / Work / Recovery — the
            unwrapped row ran wider than a phone screen and clipped
            the outer buttons' centers off both edges; a door whose
            center is off-screen is a door a tired man cannot tap.
            Wrapped, every door stands whole, on its own line if the
            screen asks for one. */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* A WRECK OFFERS NO BOARD AND NO WORK (stranded-recovery
              fix, Nov 22 2026): the two doors below judge a machine
              that can fly or be fitted; a down ship can do neither.
              The Recovery door after them stands for her regardless —
              it is the door that brings her home. */}
          {!vehNearDown && (
          <button
            type="button"
            data-testid="ground-vehicle-board"
            className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-amber-300/60 bg-black/80 px-4 text-sm font-bold text-amber-100 shadow-xl"
            onClick={() => {
              const v = vehNearRef.current;
              if (v === "buggy") vehMountBuggy();
              else if (v === "ship") vehTakeShip();
            }}
          >
            {vehNearKind === "ship"
              ? `🚀 ${t("veh.takeShip", "Take {name} up", { name: vehNearName ?? "" })}`
              : `🛻 ${t("veh.driveNamed", "Drive the {name}", { name: vehNearName ?? "" })}`}
          </button>
          )}
          {!vehNearDown && (
          <button
            type="button"
            data-testid="ground-vehicle-prompt"
            className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-sky-300/50 bg-black/75 px-4 text-sm font-semibold text-sky-100 shadow-xl"
            onClick={() => {
              const v = vehNearRef.current;
              if (v) openVehWheel(v);
            }}
          >
            🛠️ {t("ground.turret.work", "Work the {name}", { name: vehNearName ?? "" })}
          </button>
          )}
          {/* RECOVERY AT HER SIDE (pilot-recovery fix, strand 3,
              Nov 21 2026): a stranded pilot stands in TWO places —
              the seat, and the ground beside her. The seat stack
              carries the door while seated; THIS button carries it
              while he stands at the machine, in plain words, no
              window to open first and no keeper tab to find. It
              opens the same recovery window for the machine he is
              standing at. */}
          <button
            type="button"
            data-testid="ground-vehicle-recovery"
            className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-lg border border-amber-300/60 bg-amber-950/85 px-4 text-sm font-bold text-amber-100 shadow-xl"
            onClick={() => {
              // ONE RECOVERY WORD, ALWAYS ANSWERING (stranded-seat
              // fix, Nov 23 2026): this handler used to read ONLY
              // vehNearRef — the on-foot proximity machine — and do
              // nothing at all when it was null: a seated pilot's
              // tap died in silence (the Button Law's exact break;
              // the owner's live report). Seated, the word opens
              // for the machine he is SITTING in; on foot, for the
              // machine at his side; with neither, it SPEAKS why
              // instead of swallowing the tap.
              const seated = vehRef.current.mode;
              if (seated === "ship" || seated === "buggy") {
                openSeatRecovery(seated);
                return;
              }
              const v = vehNearRef.current;
              if (v) openSeatRecovery(v);
              else setVehNote(t("veh.recoveryNone", "No machine at hand — stand beside your buggy or your ship, or take her seat, and Recovery opens for her."));
            }}
          >
            🆘 {t("seatRecovery.button", "Recovery")}
          </button>
        </div>
        {/* The board door's answer line (Click Law): a refusal at
            the machine — she's wrecked, she's not ready — speaks
            HERE, at the machine, not only inside a window the
            player may never open. */}
        {vehNote && (
          <div data-testid="veh-prompt-note" className="mt-2 max-w-[320px] rounded-md border border-amber-200/40 bg-black/85 px-3 py-1.5 text-center text-[12px] font-semibold text-amber-100">
            {vehNote}
          </div>
        )}
      </div>
      {/* BUGGY LOAD — the door where he stands (Nov 14 2026):
          the load row itself now renders INSIDE the vehicle prompt
          column above (boarding fix, Nov 23 2026 — see the note at
          the column head); its handler and receipt live there. */}
      {/* GROUND SALVAGE (salvage build, Nov 22 2026): flying the
          field LOW in the ship, the fallen gear within reach
          offers its WORK door. The ship is visible doing it — no
          cloak stands on the ground, ever. The receipt chip below
          it speaks the server's line (take, hold-full, or gate). */}
      {fieldNear && (
        <div data-hud-chrome="" className="absolute bottom-[24.5rem] left-1/2 z-30 flex w-max max-w-[92vw] -translate-x-1/2 flex-col items-center gap-1">
          <button
            type="button"
            data-testid="ground-salvage-work"
            disabled={salvageBusy}
            className="min-h-[48px] rounded-lg border border-amber-300/60 bg-black/85 px-4 py-2 text-sm font-bold text-amber-100 shadow-xl disabled:opacity-50"
            onClick={() => { sound.click(); workFieldFromPrompt(); }}
          >
            {`⚒ ${t("salvage.workField", "Work the fallen gear")} — ${fieldNear.label}`}
          </button>
          {fieldNote && (
            <button
              type="button"
              data-testid="ground-salvage-note"
              className="whitespace-normal rounded-lg border border-white/25 bg-black/85 px-4 py-2 text-center text-sm font-semibold text-amber-100 shadow-xl"
              onClick={() => setFieldNote(null)}
            >
              {fieldNote}
            </button>
          )}
          {salvageStop === "no-module" && (
            <button
              type="button"
              data-testid="ground-salvage-go-loadout"
              className="min-h-[44px] rounded-lg border border-violet-300/60 bg-violet-400/20 px-4 py-2 text-sm font-bold text-violet-100 shadow-xl"
              onClick={() => {
                sound.click();
                openWindow("ship-loadout", {
                  key: "ship",
                  titleKey: "windows.shipLoadoutTitle",
                  titleFallback: "Ship loadout",
                  props: { atBase: false, vehicleSection: "tool" },
                });
              }}
            >
              {t("salvage.goLoadout", "Go to the tool seat")}
            </button>
          )}
        </div>
      )}
      {/* The load receipt line — the visual half of the Click-Law
          answer. Tapping it dismisses; it fades on its own (longer
          for a refusal, which carries the fix). */}
      {loadNote && (
        <button
          type="button"
          data-testid="ground-load-note"
          data-hud-chrome=""
          className="absolute bottom-[21.5rem] left-1/2 z-30 w-max max-w-[92vw] -translate-x-1/2 whitespace-normal rounded-lg border border-white/25 bg-black/85 px-4 py-2 text-center text-sm font-semibold text-amber-100 shadow-xl"
          onClick={() => {
            if (loadNoteTimer.current) clearTimeout(loadNoteTimer.current);
            setLoadNote(null);
          }}
        >
          {loadNote}
        </button>
      )}
      {/* THE RALLIES DOOR (owner 2026-11-20): the Battles door's
          sibling, standing one door-height above it in the same
          column. It raises the Rallies window (the shell's WindowHost
          renders it over the ground, like every window here); its
          calling skin + flash and its standing count read the
          host-passed truth — the same derivation the shell's floating
          Rallies button wears. HUD chrome (data-hud-chrome), so the
          HOT SWITCH drops it with everything else, exactly as ruled. */}
      {/* RAIL FOLD-IN (hud fix, Nov 22 2026): while the rail stands
          OPEN, the three floating doors live INSIDE the rail as its
          head (same testids, same skins, same truth — see the rail
          stack below). The floating column and the open stack used
          to occupy the same right strip, and the stack painted
          over these doors: the owner's pile-up, Battles hidden
          behind Comms. One home per state, never both at once. */}
      {/* THE HELM OFFICER STANDS ON THE GROUND TOO (owner, Nov 22
          2026): his face rides the same right column, one door above
          the Rallies door — quiet, tappable, opening the help window
          over the ground like every window here. HUD chrome like his
          neighbours: the hot switch drops him with the doors, and
          the Settings toggle (adjutantPopups) removes him whole. */}
      {!railOpen && (
        <HelpGuideButton
          testid="ground-help-open"
          hudChrome
          style={{
            position: "absolute",
            right: 12,
            zIndex: 30,
            top: "calc(33.333% - (max(48px, calc(3.25rem * var(--hud-s))) * 3) - 1.5rem)",
          }}
        />
      )}
      {!railOpen && (
      <button
        type="button"
        data-testid="ground-rallies-open"
        data-hud-chrome=""
        data-calling={rallyCalling ? "yes" : "no"}
        data-standing={ralliesLive ?? 0}
        onClick={() => { sound.click(); openWindow("rallies"); }}
        aria-label={rallyCalling ? t("ralliesWin.fabCalling", "Rallies — one is being called") : (ralliesLive ?? 0) > 0 ? t("ralliesWin.fabLive", "Rallies — {n} standing", { n: ralliesLive ?? 0 }) : t("ralliesWin.fabLabel", "Rallies")}
        className={`absolute right-3 z-30 flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1 font-semibold shadow-xl ${
          rallyCalling
            ? "report-blink border-amber-300/80 bg-[#1c1504]/85 text-amber-100"
            : "border-white/30 bg-black/75 text-zinc-100"
        }`}
        style={{
          top: "calc(33.333% - (max(48px, calc(3.25rem * var(--hud-s))) * 2) - 1rem)",
          width: "max(44px, calc(3.25rem * var(--hud-s)))",
          height: "max(44px, calc(3.25rem * var(--hud-s)))",
        }}
      >
        <span aria-hidden="true">📯</span>
        <span style={{ fontSize: "max(9px, calc(0.625rem * var(--hud-ts)))" }}>{t("ralliesWin.fabLabel", "Rallies")}</span>
        {(ralliesLive ?? 0) > 0 ? (
          <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-bold tabular-nums text-black">
            {ralliesLive}
          </span>
        ) : null}
      </button>
      )}
      {/* THE BATTLES DOOR (owner 2026-11-12): Battles left the bottom
          nav for a floating button on every surface — the ground's is
          this door, standing in the Machines door's column above it.
          It raises the Battles window (the shell's WindowHost renders
          it over the ground, like every window here); its
          battle-going skin + flash read the host-passed live count —
          the same truth the shell's button wears. It is HUD chrome
          (data-hud-chrome): the HOT SWITCH drops it with everything
          else, exactly as ruled — a commander mid-fight reads his
          battles off the mini-radar corner, and one tap on the radar
          brings every door back. */}
      {!railOpen && (
      <button
        type="button"
        data-testid="ground-battles-open"
        data-hud-chrome=""
        data-live={(battlesLive ?? 0) > 0 ? "yes" : "no"}
        onClick={() => { sound.click(); openWindow("battles"); }}
        aria-label={(battlesLive ?? 0) > 0 ? t("battlesWin.fabLive", "Battles — {n} live", { n: battlesLive ?? 0 }) : t("battlesWin.fabLabel", "Battles")}
        className={`absolute right-3 z-30 flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1 font-semibold shadow-xl ${
          (battlesLive ?? 0) > 0
            ? "report-blink border-ember/80 bg-[#1c0f04]/85 text-amber-100"
            : "border-white/30 bg-black/75 text-zinc-100"
        }`}
        style={{
          top: "calc(33.333% - max(48px, calc(3.25rem * var(--hud-s))) - 0.5rem)",
          width: "max(44px, calc(3.25rem * var(--hud-s)))",
          height: "max(44px, calc(3.25rem * var(--hud-s)))",
        }}
      >
        <span aria-hidden="true">⚔️</span>
        <span style={{ fontSize: "max(9px, calc(0.625rem * var(--hud-ts)))" }}>{t("nav.battles", "Battles")}</span>
        {(battlesLive ?? 0) > 0 ? (
          <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[11px] font-bold tabular-nums text-black">
            {battlesLive}
          </span>
        ) : null}
      </button>
      )}
      {/* THE MACHINES DOOR + WINDOW (owner, Nov 8 2026, executed
          Nov 10 2026): the standing vehicle panel that filled this
          spot since Nov 6 is GONE — it could not move, minimize, or
          close, and it stood uninvited on every vehicle ground. What
          stands here now is ONE small door (word + wrench, where the
          panel's title used to sit, clear of the supply chip above
          and the rail's mid-height home below), and behind the door
          a REAL window in the shared window system: the frame drags
          by its header (touch included), minimizes to the tray bar,
          closes on its ✕, remembers its place and size, and takes
          the opacity + HUD dials like every window. It opens ONLY
          from this door — the mount sweep above shuts it on every
          fresh ground. The door is a button, not a window: it never
          opens itself, and while the window stands it re-fronts it. */}
      {enableVehicles && (
        <>
          {!railOpen && (
          <button
            type="button"
            data-testid="veh-machines-open"
            data-hud-chrome=""
            onClick={() => { sound.click(); openWindow("vehicle-panel"); }}
            className="absolute right-3 top-1/3 z-30 flex flex-col items-center justify-center gap-0.5 rounded-lg border border-sky-300/40 bg-black/75 px-1 font-semibold text-sky-100 shadow-xl"
            style={{
              width: "max(44px, calc(3.25rem * var(--hud-s)))",
              height: "max(44px, calc(3.25rem * var(--hud-s)))",
            }}
          >
            <span aria-hidden="true">🛠️</span>
            <span style={{ fontSize: "max(9px, calc(0.625rem * var(--hud-ts)))" }}>{t("veh.title", "Machines")}</span>
          </button>
          )}
          {vehPanelWin && !vehPanelWin.minimized && (
            <div data-hud-chrome="" style={{ display: "contents" }}>
              <WindowFrame
                win={vehPanelWin}
                onMinimize={() => minimizeWindow(vehPanelWin.id)}
                onClose={() => closeWindow(vehPanelWin.id)}
              >
                <div
                  className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2 text-sky-50"
                  style={{ fontSize: "max(11px, calc(0.875rem * var(--hud-ts)))" }}
                >
          {vehMode === "foot" && (
            <>
              {/* THE FREE-TRAVEL LAW (Nov 20 2026): there is NO
                  mount button in this window anymore — machines are
                  boarded where they stand, at the walk-up prompt by
                  the machine herself. What the window says on foot is
                  the standing truth: where each machine stands on
                  this ground, and the one line that teaches the law.
                  The window keeps its non-mount work (loadout, seat
                  reads, racks) — that was never the door's to lose. */}
              <div
                data-testid="veh-standing-read"
                className="rounded-md border border-white/15 bg-white/5 px-3 py-2"
              >
                <div className="font-semibold text-sky-100">{t("veh.standingHere", "Standing on this ground")}</div>
                <div>🛻 {t("vehicle.buggy", "Doom Buggy")}{vehHud.dist > 1.5 ? ` — ${Math.round(vehHud.dist)} m` : ` — ${t("veh.atYourSide", "at your side")}`}</div>
                {hasShip && (
                  <div>🚀 {shipLabel ?? t("vehicle.ship", "Ship")}{vehHud.shipDist > 1.5 ? ` — ${Math.round(vehHud.shipDist)} m` : ` — ${t("veh.atYourSide", "at your side")}`}</div>
                )}
                <div className="mt-1 text-sky-200/80">{t("veh.boardWhere", "Machines are boarded where they stand — walk up to her, and her door stands with her.")}</div>
              </div>
              {/* SCENE JOINERY: the panel's own door to the wheel —
                  same honesty as the board door: too far away, the
                  tap says so instead of dressing a machine across
                  the field. The radius is the standing-at-her one
                  (buggy 4 m, ship 6 m), the prompt's own. */}
              <button
                type="button"
                data-testid="veh-fit-open-buggy"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={() => {
                  if (vehHud.dist > 4) {
                    setVehNote(t("veh.tooFar", "The buggy is {m} m away — walk to it.", { m: Math.round(vehHud.dist) }));
                    return;
                  }
                  openVehWheel("buggy");
                }}
              >
                🛠️ {t("vehicle.windowTitle", "Vehicle loadout")} — {t("vehicle.buggy", "Doom Buggy")}
              </button>
              {hasShip && (
                <button
                  type="button"
                  data-testid="veh-fit-open-ship"
                  className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                  onClick={() => {
                    const sh = vehRef.current.ship;
                    if (!sh || sh.mode !== "parked") {
                      setVehNote(t("veh.landFirst", "Set her down first — land, then step out."));
                      return;
                    }
                    if (vehHud.shipDist > 6) {
                      setVehNote(t("veh.shipTooFar", "She's {m} m away — walk to her.", { m: Math.round(vehHud.shipDist) }));
                      return;
                    }
                    openVehWheel("ship");
                  }}
                >
                  🛠️ {t("vehicle.windowTitle", "Vehicle loadout")} — {shipLabel ?? t("vehicle.ship", "Ship")}
                </button>
              )}
              {hasShip && (
                <button
                  type="button"
                  data-testid="veh-ship-loadout-open"
                  className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                  onClick={() => {
                    const sh = vehRef.current.ship;
                    if (!sh || sh.mode !== "parked") {
                      setVehNote(t("veh.landFirst", "Set her down first — land, then step out."));
                      return;
                    }
                    if (vehHud.shipDist > 6) {
                      setVehNote(t("veh.shipTooFar", "She's {m} m away — walk to her.", { m: Math.round(vehHud.shipDist) }));
                      return;
                    }
                    openWindow("ship-loadout", {
                      key: "ship",
                      titleKey: "windows.shipLoadoutTitle",
                      titleFallback: "Ship loadout",
                      props: { vehicleMoving: false },
                    });
                  }}
                >
                  🚀 {t("windows.shipLoadoutTitle", "Ship loadout")} — {shipLabel ?? t("vehicle.ship", "Ship")}
                </button>
              )}
            </>
          )}
          {vehMode === "buggy" && (
            <>
              {/* The speed READ also stands bare in the seat stack
                  (it owns the veh-speed testid there — one home per
                  testid); this line is the window's own copy for a
                  driver reading with the window up. */}
              <div className="font-mono text-base">
                {Math.round(vehHud.speed * 3.6)} km/h
                {vehHud.latched && (
                  <span className="ml-2 rounded border border-sky-200/50 bg-sky-950/80 px-1.5 py-0.5 text-[11px] font-bold tracking-widest text-sky-100">
                    ⚡ {t("veh.autoTag", "AUTO")}
                  </span>
                )}
              </div>
              {/* SCENE JOINERY: the wheel from the driver's seat —
                  opened rolling, it carries her real motion and the
                  fit window refuses; stopped, the field gates judge. */}
              <button
                type="button"
                data-testid="veh-fit-open-buggy"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={() => openVehWheel("buggy")}
              >
                🛠️ {t("vehicle.windowTitle", "Vehicle loadout")}
              </button>
              {/* RECOVERY, THE PANEL'S TWIN DOOR (pilot-recovery fix,
                  Nov 21 2026): the seat stack's standing door is the
                  primary; this twin stands here so the driver who
                  opened Machines looking for rescue finds the word
                  RECOVERY spelled out, one tap from the window. */}
              <button
                type="button"
                data-testid="veh-recovery-open-driver"
                className="min-h-[44px] rounded-md border border-amber-300/50 bg-amber-400/10 px-3 text-left font-semibold text-amber-100"
                onClick={() => openSeatRecovery("buggy")}
              >
                🆘 {t("seatRecovery.button", "Recovery")} — {t("seatRecovery.panelHintBuggy", "refuel, call the ship, tow")}
              </button>
              {vehHud.carried ? (
                <>
                  <div className="text-amber-100">
                    {t("veh.onRack", "{name} on the rack", { name: turretPackSpec(vehHud.carried as TurretKind)?.name ?? vehHud.carried })}
                  </div>
                  <button
                    type="button"
                    data-testid="veh-deploy"
                    className="min-h-[44px] rounded-md border border-emerald-300/50 bg-emerald-400/10 px-3 text-left font-semibold text-emerald-100"
                    onClick={vehDeployCarried}
                  >
                    {t("veh.deployHere", "Set it down here")}
                  </button>
                  <button
                    type="button"
                    data-testid="veh-stow"
                    className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                    onClick={vehStowPack}
                  >
                    {t("veh.stowBtn", "Stow the pack")}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-sky-200/80">{t("veh.rackEmpty", "Pack rack — empty")}</div>
                  {(packState ? packInventory(packState) : []).map((p) => (
                    <button
                      key={p.kind}
                      type="button"
                      data-testid={`veh-load-${p.kind}`}
                      className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                      onClick={() => vehLoadPack(p.kind)}
                    >
                      {t("veh.load", "Load {name}", { name: turretPackSpec(p.kind)?.name ?? p.kind })} ×{p.count}
                    </button>
                  ))}
                </>
              )}
              <button
                type="button"
                data-testid="veh-dismount"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={vehStepOut}
              >
                {t("veh.stepOut", "Step out")}
              </button>
            </>
          )}
          {vehMode === "ship" && (
            <>
              {/* The altitude READ also stands bare in the seat
                  stack (it owns the veh-altitude testid there); this
                  line is the window's own copy. */}
              <div className="font-mono text-base">
                {vehHud.altitude >= 400 && vehHud.shipMode === "flying"
                  ? <>🛰 {t("veh.orbit", "ORBIT")} · {Math.round(vehHud.altitude)} m · {Math.round(vehHud.speed * 3.6)} km/h</>
                  : <>{t("veh.altitude", "Altitude {m} m", { m: Math.round(vehHud.altitude) })} · {Math.round(vehHud.speed * 3.6)} km/h</>}
              </div>
              {/* THE THROTTLE LEVER (jet stick, Nov 10 2026): her
                  thrust is a setting — this slider owns it on
                  touch; R/F run it on desktop. The stick itself
                  flies pitch and roll. A compact twin stands in
                  the seat stack and owns the veh-throttle testid,
                  so the lever is reachable with this window shut;
                  this full slider is veh-throttle-full. */}
              <label className="block">
                <span className="text-xs uppercase tracking-wide opacity-80">
                  {t("veh.throttle", "Throttle")} · {Math.round(vehHud.throttlePct * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(vehHud.throttlePct * 100)}
                  data-testid="veh-throttle-full"
                  className="min-h-[44px] w-full"
                  onChange={(e) => { apCancelByHand(); shipThrottleRef.current = Number(e.target.value) / 100; }}
                />
              </label>
              {vehHud.altitude >= 400 && vehHud.shipMode === "flying" && (
                <div data-testid="veh-orbit-note" className="text-sky-200">
                  {t("veh.orbitNote", "You're in low orbit — the world below is yours. Bring her down when you're ready.")}
                </div>
              )}
              {/* SCENE JOINERY: the wheel from the pilot's seat —
                  aloft she is moving and the window refuses; parked,
                  the field gates judge. */}
              <button
                type="button"
                data-testid="veh-fit-open-ship"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={() => openVehWheel("ship")}
              >
                🛠️ {t("vehicle.windowTitle", "Vehicle loadout")}
              </button>
              {/* THE SHIP'S OWN LOADOUT (ship-loadout build, Nov 21
                  2026): from the pilot's seat — her as-fitted read
                  and her fitting in her own window. Aloft she is
                  moving and the fit gates refuse; the read stands. */}
              <button
                type="button"
                data-testid="veh-ship-loadout-open-helm"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={() => {
                  openWindow("ship-loadout", {
                    key: "ship",
                    titleKey: "windows.shipLoadoutTitle",
                    titleFallback: "Ship loadout",
                    props: { vehicleMoving: vehRef.current.ship?.mode !== "parked" },
                  });
                }}
              >
                🚀 {t("windows.shipLoadoutTitle", "Ship loadout")}
              </button>
              {/* RECOVERY, THE PANEL'S TWIN DOOR (pilot-recovery fix,
                  Nov 21 2026): the seat stack's standing door is the
                  primary; this twin stands here so the pilot who
                  opened Machines looking for rescue finds the word
                  RECOVERY spelled out, one tap from the window. */}
              <button
                type="button"
                data-testid="veh-recovery-open-helm"
                className="min-h-[44px] rounded-md border border-amber-300/50 bg-amber-400/10 px-3 text-left font-semibold text-amber-100"
                onClick={() => openSeatRecovery("ship")}
              >
                🆘 {t("seatRecovery.button", "Recovery")} — {t("seatRecovery.panelHintShip", "refuel, call the carrier, tow")}
              </button>
              {vehHud.altitude > 45 && (
                <div className="text-amber-200">
                  {t("veh.tooHigh", "Too high — your guns can't bite down here, and theirs can't reach you. Altitude is safety bought with uselessness.")}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="veh-climb"
                  className="min-h-[44px] flex-1 rounded-md border border-sky-300/50 px-2 font-semibold"
                  onPointerDown={() => { vehClimbRef.current = 1; }}
                  onPointerUp={() => { vehClimbRef.current = 0; }}
                  onPointerLeave={() => { vehClimbRef.current = 0; }}
                >
                  ▲ {t("veh.climb", "Climb")}
                </button>
                <button
                  type="button"
                  data-testid="veh-descend"
                  className="min-h-[44px] flex-1 rounded-md border border-sky-300/50 px-2 font-semibold"
                  onPointerDown={() => { vehClimbRef.current = -1; }}
                  onPointerUp={() => { vehClimbRef.current = 0; }}
                  onPointerLeave={() => { vehClimbRef.current = 0; }}
                >
                  ▼ {t("veh.descend", "Descend")}
                </button>
              </div>
              {vehHud.shipMode === "landing" ? (
                <button
                  type="button"
                  data-testid="veh-abort"
                  className="min-h-[44px] rounded-md border border-red-300/60 bg-red-500/15 px-3 text-left font-semibold text-red-100"
                  onClick={vehShipAbort}
                >
                  {t("veh.abort", "Abort the landing")} — {vehHud.landingT.toFixed(1)}s
                </button>
              ) : vehHud.shipMode === "parked" ? (
                /* THE SEATED LIFT (pilot-recovery fix, Nov 21 2026):
                   a parked ship under a seated pilot gets the UP
                   verb in this slot — "Bring her down" at a parked
                   ship was a dead word, and a pilot who boarded dry
                   and refuelled from the seat had no way up but
                   stepping out and boarding again. Dry, the verb
                   speaks the flight gate (Button Law). */
                <button
                  type="button"
                  data-testid="veh-takeoff"
                  className="min-h-[44px] rounded-md border border-sky-300/50 bg-sky-400/10 px-3 text-left font-semibold text-sky-100"
                  onClick={vehShipTakeOff}
                >
                  {t("veh.takeOff", "Take her up")}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="veh-land"
                  className="min-h-[44px] rounded-md border border-amber-300/50 bg-amber-400/10 px-3 text-left font-semibold text-amber-100"
                  onClick={vehShipLand}
                >
                  {t("veh.land", "Bring her down")}
                </button>
              )}
              <button
                type="button"
                data-testid="veh-stepout-ship"
                className="min-h-[44px] rounded-md border border-white/25 px-3 text-left"
                onClick={vehShipStepOut}
              >
                {t("veh.stepOut", "Step out")}
              </button>
            </>
          )}
          {vehNote && (
            <div data-testid="veh-note" className="text-amber-200">
              {vehNote}
            </div>
          )}
                </div>
              </WindowFrame>
            </div>
          )}
        </>
      )}
      {/* THE TURRET CARD, GROUND DOOR — one card, two doors: this is
          the satellite's card (TurretCardPanel), opened in person.
          Exit Law: the ✕ closes back to the ground, always. */}
      {groundTurretCard && (
        <TurretCardPanel
          view={groundTurretCard}
          onClose={() => setGroundTurretId(null)}
          t={t}
        />
      )}
      {/* THE RADIAL WHEEL AT THE MACHINE (scene joinery, Nov 6
          2026): opened by the standing prompt or the Machines
          panel, at the machine the player is standing at / seated
          in. Exit Law: the wheel's own ✕ and backdrop close back
          to the ground — the hero never moved. Its spokes open the
          ONE fitting window with the motion snapshot riding. */}
      {vehWheel && (
        <VehicleRadialWheel
          vehicle={vehWheel}
          artSrc={vehWheel === "buggy" ? buggyArtSrcFor(WORLD_CONFIG_PUBLIC.raceLock, "side") : undefined}
          shipArtSrc={shipArt ?? undefined}
          moving={vehWheelMoving}
          onClose={() => setVehWheel(null)}
        />
      )}
      {/* THE UNIVERSAL WHEEL (Spoke Law, Nov 8 2026): the one spoke
          wheel for everything else — raised through the spoke store
          by whatever was clicked (a squad marker today; radar marks
          when the designation seam banks). Its own ✕, backdrop and
          Escape dismiss it (SpokeWheel carries the law). */}
      {spokePayload && <SpokeWheel payload={spokePayload} onClose={closeSpokeWheel} />}
      {/* SOUND IS OFF — the pill the ground never had (item 8): the
          persisted device mute is honored, never auto-undone, but it
          is STATED here exactly as at the intro door, one tap from
          fixed. A silent walk must never read as a soundless game. */}
      {muted && (
        <button
          type="button"
          data-testid="ground-sound-on"
          onClick={() => setMuted(sound.toggleMute())}
          className="absolute bottom-40 left-1/2 z-[60] flex min-h-[44px] -translate-x-1/2 items-center justify-center whitespace-nowrap rounded-full border border-amber-300/60 bg-black/85 px-5 text-sm font-bold tracking-wider text-amber-200 shadow-2xl backdrop-blur-sm"
        >
          {t("intro.soundOff", "SOUND IS OFF — TAP TO TURN IT ON")}
        </button>
      )}
      {/* POSTURE CLUSTER (item 3): the stances as touch controls —
          kneel, prone, jump, lean — each ≥48px, clear of the burst
          gesture entirely (the flick reads only the joystick pointer;
          these are buttons, and a button press is never a swipe).
          The active stance lights; lean shows its side.
          LAYOUT (controls build, Slice 2): a VERTICAL STACK up the
          left edge — the old bottom row sat in the stick's natural
          thumb-rest (a thumb at the rest toggled lean instead of
          moving) and ran under the camera toggle, which covered
          lean-right ENTIRELY at phone width (a dead control). The
          stack (5 × 48px + gaps ≈ 264px, its foot 160px off the
          bottom) stands clear of the thumb-rest below and the
          compass chip above; nothing overlaps anything.
          ON FOOT ONLY (Hans conviction, Nov 22 2026, live screenshot
          from the Ashen's helm, the cluster crossed out with a big
          red X): these are the AVATAR's stances — while seated (ship
          or buggy) they must not stand. A seated surface carrying
          foot controls is a defect of the stranded family: the man
          in the helm is flying a ship, not kneeling. The cluster
          rendered ungated before this fix — it stood on every helm. */}
      {vehMode === "foot" && (
      <div data-hud-chrome="" className="absolute bottom-40 left-3 z-30 flex flex-col items-start gap-1.5">
        <button type="button" data-testid="ground-posture-lean-l"
          aria-label={t("ground.posture.leanLeft", "Lean left")}
          onClick={() => { sound.click(); postureCtlRef.current.lean = postureCtlRef.current.lean === -1 ? 0 : -1; setPostureUi((u) => ({ ...u, lean: postureCtlRef.current.lean })); }}
          className={`flex min-h-[48px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-2 font-bold text-white ${postureUi.lean === -1 ? "border-sky-300/60 bg-sky-900/80" : "border-white/25 bg-black/65"}`}>
          <span aria-hidden="true" className="text-base leading-none">◀</span>
          <span aria-hidden="true" className="leading-tight" style={{ fontSize: "max(9px, calc(0.5625rem * var(--hud-ts)))" }}>{t("ground.posture.leanWord", "Lean")}</span>
        </button>
        <button type="button" data-testid="ground-posture-kneel"
          onClick={() => { sound.click(); postureCtlRef.current.kneel = true; }}
          className={`flex min-h-[48px] items-center justify-center rounded-lg border px-3 text-[13px] font-bold text-white ${postureUi.base === "kneel" ? "border-sky-300/60 bg-sky-900/80" : "border-white/25 bg-black/65"}`}>
          {t("ground.posture.kneel", "Kneel")}
        </button>
        <button type="button" data-testid="ground-posture-jump"
          onClick={() => { sound.click(); postureCtlRef.current.jump = true; }}
          className="flex min-h-[48px] items-center justify-center rounded-lg border border-white/25 bg-black/65 px-3 text-[13px] font-bold text-white">
          {t("ground.posture.jump", "Jump")}
        </button>
        <button type="button" data-testid="ground-posture-prone"
          onClick={() => { sound.click(); postureCtlRef.current.prone = true; }}
          className={`flex min-h-[48px] items-center justify-center rounded-lg border px-3 text-[13px] font-bold text-white ${postureUi.base === "prone" ? "border-sky-300/60 bg-sky-900/80" : "border-white/25 bg-black/65"}`}>
          {t("ground.posture.prone", "Prone")}
        </button>
        <button type="button" data-testid="ground-posture-lean-r"
          aria-label={t("ground.posture.leanRight", "Lean right")}
          onClick={() => { sound.click(); postureCtlRef.current.lean = postureCtlRef.current.lean === 1 ? 0 : 1; setPostureUi((u) => ({ ...u, lean: postureCtlRef.current.lean })); }}
          className={`flex min-h-[48px] min-w-[44px] flex-col items-center justify-center rounded-lg border px-2 font-bold text-white ${postureUi.lean === 1 ? "border-sky-300/60 bg-sky-900/80" : "border-white/25 bg-black/65"}`}>
          <span aria-hidden="true" className="text-base leading-none">▶</span>
          <span aria-hidden="true" className="leading-tight" style={{ fontSize: "max(9px, calc(0.5625rem * var(--hud-ts)))" }}>{t("ground.posture.leanWord", "Lean")}</span>
        </button>
      </div>
      )}
      {/* THE SIDE-TAB RAIL (Window Law + the owner's side-tab demand):
          every ground panel opens from this rail, mid-field, mid-fight
          — comms, command (supplies/ships/stores), radar, build. Each
          tab ≥48px (Button Law); the panels themselves drag, minimise
          and close (GroundPanel). GROUND COMMS keeps its Wave-2 testid
          on the rail tab. SINCE NOV 8 2026 the stack stands behind
          ONE small gateway button (the owner's retreat — the Spoke
          Law took the verbs; the rail keeps only the doors). */}
      <div
        ref={railRef}
        data-testid="ground-rail"
        data-hud-chrome=""
        className="absolute z-30 flex flex-col gap-1.5"
        style={{
          ...(railLive
            ? { left: railLive.x, top: railLive.y }
            : device.railHome
              ? { left: `${railHomeClamped(device.railHome).x * 100}%`, top: `${railHomeClamped(device.railHome).y * 100}%` }
              : railBox
                ? // THE DEFAULT HOME, CLAMPED TOO (hud fix, Nov 22
                  // 2026): the old default (right:8, centered) never
                  // passed the de-collision, so at phone heights the
                  // open stack's tail stood on the fire pad. The
                  // default home is now the same right-anchored,
                  // centered home expressed as fractions and run
                  // through the same clamp as a saved home.
                  (() => {
                    const home = {
                      x: Math.max(0, (railBox.rootW - 8 - railBox.w) / Math.max(1, railBox.rootW)),
                      y: Math.max(0, (railBox.rootH - railBox.h) / 2 / Math.max(1, railBox.rootH)),
                    };
                    const c = railHomeClamped(home);
                    return { left: `${c.x * 100}%`, top: `${c.y * 100}%` };
                  })()
                : { right: 8, top: "50%", transform: "translateY(-50%)" }),
          // CONTAINMENT (the class fix): the rail never paints
          // outside its own rect — content taller than the screen
          // allows scrolls inside the rail (grip pinned at its
          // head) instead of spilling buttons past the edge onto
          // other chrome, where a spilled caption eats a
          // neighbour's taps.
          maxHeight: "100%",
          overflowY: "auto",
        }}
      >
        {!railOpen ? (
          /* THE GATEWAY (owner, Nov 8 2026: the battle controls
              shrink to ONE small button, "more like a settings
              button") — quiet, labeled, always tappable; everything
              the rail carries lives behind this one tap now. */
          <button type="button" data-testid="ground-controls-open"
            onClick={() => { sound.click(); setRailOpen(true); }}
            style={railBtnStyle}
            className="flex flex-col items-center justify-center rounded-lg border border-white/35 bg-black/70 px-1 text-white">
            <span aria-hidden="true">🎛</span>
            <span className="font-semibold" style={railLblStyle}>{t("ground.controls.open", "Controls")}</span>
          </button>
        ) : (
          <>
        <div
          data-testid="ground-rail-grip"
          aria-label={t("ground.rail.move", "Move the rail")}
          className="sticky top-0 z-10 flex h-[22px] shrink-0 touch-none items-center justify-center rounded-md border border-white/20 bg-black/55 text-[13px] leading-none text-white/70"
          style={{ cursor: "grab" }}
          onPointerDown={railGripDown}
          onPointerMove={railGripMove}
          onPointerUp={railGripUp}
          onPointerCancel={railGripUp}
        >
          ⠿
        </div>
        {/* THE FOLDED-IN DOORS (hud fix, Nov 22 2026): Rallies,
            Battles and Machines stand at the rail's head while it
            is open — the same doors the floating column carries
            while it is closed (same testids, same live skins and
            badges, same windows behind them), so no state of the
            rail ever paints one door over another. */}
        <button type="button" data-testid="ground-rallies-open"
          data-calling={rallyCalling ? "yes" : "no"}
          data-standing={ralliesLive ?? 0}
          onClick={() => { sound.click(); openWindow("rallies"); }}
          aria-label={rallyCalling ? t("ralliesWin.fabCalling", "Rallies — one is being called") : (ralliesLive ?? 0) > 0 ? t("ralliesWin.fabLive", "Rallies — {n} standing", { n: ralliesLive ?? 0 }) : t("ralliesWin.fabLabel", "Rallies")}
          style={railBtnStyle}
          className={`relative flex shrink-0 flex-col items-center justify-center overflow-visible rounded-lg border px-1 font-semibold ${rallyCalling ? "report-blink border-amber-300/80 bg-[#1c1504]/85 text-amber-100" : "border-white/30 bg-black/75 text-zinc-100"}`}>
          <span aria-hidden="true">📯</span>
          <span className="font-semibold" style={railLblStyle}>{t("ralliesWin.fabLabel", "Rallies")}</span>
          {(ralliesLive ?? 0) > 0 ? (
            <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-bold tabular-nums text-black">
              {ralliesLive}
            </span>
          ) : null}
        </button>
        <button type="button" data-testid="ground-battles-open"
          data-live={(battlesLive ?? 0) > 0 ? "yes" : "no"}
          onClick={() => { sound.click(); openWindow("battles"); }}
          aria-label={(battlesLive ?? 0) > 0 ? t("battlesWin.fabLive", "Battles — {n} live", { n: battlesLive ?? 0 }) : t("battlesWin.fabLabel", "Battles")}
          style={railBtnStyle}
          className={`relative flex shrink-0 flex-col items-center justify-center overflow-visible rounded-lg border px-1 font-semibold ${(battlesLive ?? 0) > 0 ? "report-blink border-ember/80 bg-[#1c0f04]/85 text-amber-100" : "border-white/30 bg-black/75 text-zinc-100"}`}>
          <span aria-hidden="true">⚔️</span>
          <span className="font-semibold" style={railLblStyle}>{t("nav.battles", "Battles")}</span>
          {(battlesLive ?? 0) > 0 ? (
            <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[11px] font-bold tabular-nums text-black">
              {battlesLive}
            </span>
          ) : null}
        </button>
        {enableVehicles && (
          <button type="button" data-testid="veh-machines-open"
            onClick={() => { sound.click(); openWindow("vehicle-panel"); }}
            style={railBtnStyle}
            className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-sky-300/40 bg-black/75 px-1 font-semibold text-sky-100">
            <span aria-hidden="true">🛠️</span>
            <span className="font-semibold" style={railLblStyle}>{t("veh.title", "Machines")}</span>
          </button>
        )}
        <button type="button" data-testid="ground-comms-open"
          onClick={() => { sound.click(); setCommsOpen((v) => !v); setPanel(null); }}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-emerald-200/40 bg-emerald-950/70 px-1 text-emerald-100">
          <span aria-hidden="true">📻</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.comms.open", "Comms")}</span>
        </button>
        {/* The officer in the open rail's head too — one home per
            rail state, never both at once (his floating-column face
            above stands down while the rail is open). */}
        <HelpGuideButton testid="ground-help-open" size={40} />
        <button type="button" data-testid="ground-command-open"
          onClick={() => { sound.click(); setPanel((p) => (p === "command" ? null : "command")); setCommsOpen(false); }}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-amber-200/40 bg-amber-950/70 px-1 text-amber-100">
          <span aria-hidden="true">🎛</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.command.open", "Command")}</span>
        </button>
        <button type="button" data-testid="ground-radar-open"
          onClick={() => {
            sound.click();
            // The rail tab is the disc's way back (Window Law): a
            // shrunk or closed glass restores BEFORE the tab speaks
            // for the tower's panel. With the disc standing full, the
            // tab keeps its old voice — the counting sense's window.
            if (discMode !== "full") { setDiscMode("full"); return; }
            setPanel((p) => (p === "radar" ? null : "radar")); setCommsOpen(false);
          }}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-sky-200/40 bg-sky-950/70 px-1 text-sky-100">
          <span aria-hidden="true">📡</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.radar.open", "Radar")}</span>
        </button>
        <button type="button" data-testid="ground-build-open"
          onClick={() => { sound.click(); setPanel((p) => (p === "build" ? null : "build")); setCommsOpen(false); }}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-orange-200/40 bg-orange-950/70 px-1 text-orange-100">
          <span aria-hidden="true">🔨</span>
          <span className="font-semibold" style={railLblStyle}>{camMode === "overland" ? t("ground.build.modeOpen", "Build mode") : t("ground.build.open", "Build")}</span>
        </button>
        {/* THE NAV TAB (owner, Nov 9 2026): the waypoint system's
            door on the rail — the full nav display stands in its
            Window-Law panel; the horizon triangle (minimal mode)
            needs no door at all, it simply stands. */}
        <button type="button" data-testid="ground-nav-open"
          onClick={() => { sound.click(); setNavOpen((v) => !v); setPanel(null); setCommsOpen(false); }}
          aria-pressed={navOpen}
          style={railBtnStyle}
          className={`flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border px-1 ${navOpen ? "border-amber-200/70 bg-amber-900/80 text-amber-50" : "border-amber-200/40 bg-amber-950/70 px-1 text-amber-100"}`}>
          <span aria-hidden="true">🧭</span>
          <span className="font-semibold" style={railLblStyle}>{t("nav.open", "Nav")}</span>
        </button>
        {/* THE BELTS TAB (owner Window Law, Nov 11 2026): the belt
            stand's way back after its frame is closed or parked in
            orbit — the stand stands framed and OPEN on arrival (the
            open-state plumbing by the Machines window block), and
            this tab is its reopen door: it raises the window when it
            stands, restores it from the tray when parked, and opens
            it when closed (the store's one door, openWindow). Orbit
            only, like the stand itself. The orbit stand's Descend
            remains the way down, never gated by this window. */}
        {beltOrbitGate && (
          <button type="button" data-testid="ground-belts-open"
            onClick={() => { sound.click(); openWindow("belt-stand"); }}
            aria-pressed={!!beltWin && !beltWin.minimized}
            style={railBtnStyle}
            className={`flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border px-1 ${beltWin && !beltWin.minimized ? "border-sky-200/70 bg-sky-900/80 text-sky-50" : "border-sky-200/40 bg-sky-950/70 text-sky-100"}`}>
            <span aria-hidden="true">🪨</span>
            <span className="font-semibold" style={railLblStyle}>{t("belt.open", "Belts")}</span>
          </button>
        )}
        {/* THE SCAN TAB (Nov 21 2026): the sector scan's standing
            door on the rail — a ship instrument, so it stands while
            the player sits in the ship (any flight, not only orbit):
            it raises the scan window when it stands, restores it
            from the tray when parked, and opens it when closed (the
            store's one door, openWindow). The belt events (transit
            start, arrival) also open it; stepping out of the ship
            sweeps it shut with the seat. */}
        {vehMode === "ship" && (
          <button type="button" data-testid="ground-scan-open"
            onClick={() => { sound.click(); openWindow("sector-scan"); }}
            aria-pressed={!!scanWin && !scanWin.minimized}
            style={railBtnStyle}
            className={`flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border px-1 ${scanWin && !scanWin.minimized ? "border-emerald-200/70 bg-emerald-900/80 text-emerald-50" : "border-emerald-200/40 bg-emerald-950/70 text-emerald-100"}`}>
            <span aria-hidden="true">📡</span>
            <span className="font-semibold" style={railLblStyle}>{t("scan.open", "Scan")}</span>
          </button>
        )}
        {/* THE OPTICS TAB (owner, Nov 2 2026): the goggle's own seat
            on the rail — a fifth tab, same law. On brings up the
            turret rail; off works instantly, mid-fight, always. */}
        <button type="button" data-testid="ground-optics-open"
          onClick={() => { sound.click(); toggleOptics(); }}
          aria-pressed={opticsOn}
          style={railBtnStyle}
          className={`flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border px-1 ${opticsOn ? "border-cyan-200/70 bg-cyan-900/80 text-cyan-50" : "border-cyan-200/40 bg-cyan-950/70 text-cyan-100"}`}>
          <span aria-hidden="true">◎</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.optics.open", "Optics")}</span>
        </button>
        {/* THE SETTINGS TAB (owner, Nov 8 2026): the dials, reachable
            mid-fight without leaving the fight's world. Until now a
            player on a ground had no path to Settings at all on the
            beachhead and site grounds, and only the ribbon's avatar
            tile on the shell-hosted ones. The tab asks the settings
            door's host (play.tsx) to open the ONE sheet over the
            ground: the ground stays mounted beneath it, the fight is
            untouched, and closing the sheet returns the player to
            exactly where he stood — the ground's exit law is never
            engaged, because a sheet is not a leave. Rendered only
            while a host stands (the store's flag), so the tab can
            never be a dead button. */}
        {settingsHost ? (
          <button type="button" data-testid="ground-settings-open"
            onClick={() => { sound.click(); requestSettingsOpen(); }}
            style={railBtnStyle}
            className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-zinc-200/40 bg-zinc-950/70 px-1 text-zinc-100">
            <span aria-hidden="true">⚙</span>
            <span className="font-semibold" style={railLblStyle}>{t("settings.open", "Settings")}</span>
          </button>
        ) : null}
        {/* STEP AWAY (PRESENCE, owner Nov 8 2026): leave the AVATAR,
            run the game. The door moves the BODY home; this moves
            only the EYES — the view closes with no report and no
            door step, so the stand stands (the unmount flush sends
            the pose, never the null) and the shell's Return button
            takes him back to the exact spot. It is NOT an exit from
            the fight's books: the session's write-back keeps his
            fight exactly where he left it, and the ground he returns
            to is the ground he left. */}
        <button type="button" data-testid="ground-step-away"
          onClick={() => { sound.click(); exitRef.current(); }}
          title={t("presence.stepAwayTitle", "Your avatar stays standing here — you go, it waits")}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-sky-200/40 bg-sky-950/70 px-1 text-sky-100">
          <span aria-hidden="true">👁</span>
          <span className="font-semibold" style={railLblStyle}>{t("presence.stepAway", "Step away")}</span>
        </button>
        {/* THE HOT SWITCH (owner, Nov 6 2026 — "the most important
            toggle of all"): one flip and every icon is gone; the
            mini radar floats alone with the stick, the fire pad and
            the supply count. The way back is the radar itself. */}
        <button type="button" data-testid="ground-hud-off"
          aria-pressed={hudOff}
          onClick={() => {
            sound.click();
            if (discMode === "off") setDiscMode("chip");
            setHudOff(true);
          }}
          style={railBtnStyle}
          className="flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-white/30 bg-black/70 px-1 text-white">
          <span aria-hidden="true">◐</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.hudOff", "Hide HUD")}</span>
        </button>
        {/* The stack's own way back down (Exit Law for the retreat):
            one tap folds the doors back into the gateway button. */}
        <button type="button" data-testid="ground-controls-close"
          onClick={() => { sound.click(); setRailOpen(false); }}
          style={railBtnStyle}
          className="flex flex-col items-center justify-center rounded-lg border border-white/30 bg-black/70 px-1 text-white">
          <span aria-hidden="true">✕</span>
          <span className="font-semibold" style={railLblStyle}>{t("ground.controls.close", "Close")}</span>
        </button>
          </>
        )}
      </div>
      {/* THE GOGGLE (owner: "one goggle, one retina") — a monocular
          overlay: one lens ring over the fight, a soft vignette that
          falls away at the rim, ticks on the ring, and the selected
          seat's name riding the top of the lens. It never takes a
          press (pointer-events-none) and never covers the fight —
          the world stays readable through the glass. */}
      {opticsOn && (
        <div data-testid="ground-optics-overlay" aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 0, rgba(0,0,0,0) 33vmin, rgba(3,12,16,0.38) 46vmin, rgba(1,5,8,0.72) 72vmin)",
            }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-[68vmin] w-[68vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-100/30"
            style={{ boxShadow: "inset 0 0 60px rgba(34,211,238,0.10), 0 0 24px rgba(34,211,238,0.12)" }}
          >
            <span className="absolute left-1/2 top-[-7px] h-[12px] w-[2px] -translate-x-1/2 bg-cyan-100/50" />
            <span className="absolute bottom-[-7px] left-1/2 h-[12px] w-[2px] -translate-x-1/2 bg-cyan-100/50" />
            <span className="absolute left-[-7px] top-1/2 h-[2px] w-[12px] -translate-y-1/2 bg-cyan-100/50" />
            <span className="absolute right-[-7px] top-1/2 h-[2px] w-[12px] -translate-y-1/2 bg-cyan-100/50" />
          </div>
          <div className="absolute left-1/2 top-[calc(50%-40vmin)] -translate-x-1/2 rounded-full border border-cyan-100/25 bg-black/45 px-3 py-1 text-[11px] font-bold tracking-[0.18em] text-cyan-50">
            {(() => {
              const o = opticsRef.current;
              const sel = o?.selectedId ? opticsSeat(o, o.selectedId) : null;
              return sel
                ? `${t("ground.optics.open", "OPTICS").toUpperCase()} — ${opticsSeatName(sel).toUpperCase()}`
                : t("ground.optics.pick", "OPTICS — PICK A TURRET, THEN CLICK A TARGET");
            })()}
          </div>
        </div>
      )}
      {/* The optics line: the model's answers, spoken plainly —
          queued confirmations and every refusal's reason land here. */}
      {opticsOn && opticsMsg && (
        <div
          data-testid="ground-optics-msg"
          className="pointer-events-none absolute bottom-[252px] left-1/2 z-30 max-w-[92vw] -translate-x-1/2 rounded-lg border border-cyan-100/30 bg-black/70 px-3 py-1.5 text-center text-[12.5px] font-semibold text-cyan-50"
        >
          {opticsMsg}
        </div>
      )}
      {opticsOn && <OpticsRail opticsRef={opticsRef} sayOptics={sayOptics} />}
      {/* THE NAV DISPLAY (owner, Nov 9 2026): the full-blown
          aerial navigation system in its Window-Law frame — the
          marks, the ranges, the set doors, the mode toggle. The
          minimal mode's whole display is the horizon triangle
          below; this panel is where it is chosen. */}
      {navOpen && (
        <GroundPanel
          title={`🧭 ${t("nav.title", "Navigation — waypoints")}`}
          testid="ground-nav-window"
          defaultTop={120}
          onClose={() => setNavOpen(false)}
        >
          <WaypointNav
            book={wpBook}
            homeWaypoint={homeWaypoint ?? null}
            onFlyHome={onFlyHome ?? undefined}
            heroPose={navPose}
            planetFrame={!!planetStitch}
            sectorCount={beachhead.sectors?.length ?? 1}
            navMode={device.navMode}
            designatedLabel={
              radarDesignation && radarDesignation.entityKind !== "presence"
                ? radarDesignation.entityKind === "waypoint"
                  ? (wpBook.list.find((w) => w.id === radarDesignation.entityId)?.name ?? null)
                  : t("nav.designatedMark", "the designated mark")
                : null
            }
            onSetMode={(mode) => { sound.click(); setDeviceNavMode(mode); }}
            onAddHere={() => {
              const pose = poseRef.current;
              if (pose) addWaypointAt({ x: pose.x, z: pose.z });
            }}
            onAddDesignated={() => {
              const d = radarDesignationRef.current;
              const p = designationPointRef.current;
              if (!d || !p || p.id !== d.entityId || p.kind !== d.entityKind) {
                speakNavNote(t("nav.designatedGone", "That mark no longer stands to be marked."));
                return;
              }
              addWaypointAt({ x: p.x, z: p.z });
            }}
            onAddAt={(at) => addWaypointAt(at)}
            onActivate={(id) => { sound.click(); applyWpBook(setActiveWaypoint(wpBookRef.current, id, wpSpan)); }}
            onRename={(id, name) => applyWpBook(renameWaypoint(wpBookRef.current, id, name, wpSpan))}
            onRemove={(id) => { sound.click(); applyWpBook(removeWaypoint(wpBookRef.current, id, wpSpan)); }}
            onClear={() => { sound.click(); applyWpBook(clearWaypoints(wpBookRef.current, wpSpan)); }}
          />
        </GroundPanel>
      )}
      {commsOpen && (
        <GroundPanel
          title={`📻 ${t("ground.comms.title", "Ground comms")}`}
          testid="ground-comms-window"
          defaultTop={72}
          onClose={() => setCommsOpen(false)}
        >
          {/* WORLD CHAT (Leg L, owner Nov 8 2026: "That comm button
              shouldn't be only for heroes") — the ground's comms door
              opens THE world chat: the same store, the same window
              the shell's dock opens (one conversation, two doors —
              never a second ground-only chat). In ground mode the
              shell hides its dock and nav, so without this door a
              player on the ground had no world chat at all. The chat
              window is the window manager's own (Window Law: drag,
              minimize, close — the ground untouched beneath); the
              store polls while the window stands, dock or no dock. */}
          <button type="button" data-testid="ground-comms-worldchat"
            onClick={() => { sound.click(); openChat("world"); setCommsOpen(false); }}
            className="mb-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-sky-200/50 bg-sky-950/70 text-sm font-bold text-sky-50">
            💬 {t("ground.comms.worldChat", "World chat")}
          </button>
          {/* THE ADDRESSED CHIP (Spoke Law, Nov 8 2026): when comms
              were opened BY a click — the wheel's comms spoke or the
              marker's long press — the panel says who it is speaking
              to, by the name the player gave. The ✕ hands the room
              back to everyone. */}
          {commsSquad !== null && (() => {
            const sq = partyRef.current?.squads.find((q) => q.n === commsSquad);
            if (!sq) return null;
            return (
              <div data-testid="ground-comms-addressed" className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-300/50 bg-emerald-950/70 px-3 py-2">
                <span className="text-[13px] font-bold text-emerald-100">
                  📻 {t("ground.comms.addressed", "Speaking to {name}", { name: squadDisplayName(sq) })}
                </span>
                <button type="button" data-testid="ground-comms-addressed-clear"
                  aria-label={t("ground.comms.addressedClear", "Speak to everyone")}
                  onClick={() => { sound.click(); setCommsSquad(null); setHailText(""); }}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border border-emerald-200/40 text-emerald-100">
                  ✕
                </button>
              </div>
            );
          })()}
          <div data-testid="ground-comms-log" className="max-h-44 space-y-1 overflow-y-auto text-[13px] leading-snug">
            {radioLog.length === 0 && <p className="text-emerald-100/70">{t("ground.comms.partyLine", "Your party is on the ground: Squad 1 and Squad 2 stand with you.")}</p>}
            {radioLog.map((m, i) => (
              <p key={i} className={m.from === "commander" ? "text-sky-200" : "text-emerald-100"}>
                {t(m.key, m.key, (m.params ?? {}) as Record<string, string>)}
              </p>
            ))}
          </div>
          {hailSuggest && (
            <div data-testid="ground-comms-suggest" className="mt-2 rounded-lg border border-amber-300/40 bg-amber-950/40 px-2 py-2">
              <p className="text-[12px] font-semibold text-amber-100">
                {t("ground.comms.didYouMeanQ", "Did you mean — tap to give the order:")}
              </p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {hailSuggest.orders.map((o) => (
                  <button key={o} type="button" data-testid={`ground-comms-suggest-${o}`}
                    onClick={() => { sound.click(); sendHail(`Squad ${hailSuggest.squad}, ${CANONICAL_HAIL[o]}`); }}
                    className="flex min-h-[48px] items-center justify-center rounded-lg border border-amber-200/50 bg-amber-900/60 px-2 text-[13px] font-bold text-amber-50 active:scale-[0.97]">
                    {t(`ground.comms.ord.${o}`, {
                      "return-bunker": "Return to bunker",
                      "patrol-ew": "Patrol east–west",
                      "patrol-ns": "Patrol north–south",
                      "report-hostile": "Report hostile",
                      "report-status": "Report status",
                      "occupy": "Occupy",
                      "engage": "Engage",
                      "hold-fire": "Hold fire",
                      "hold-position": "Hold position",
                      "follow": "Follow me",
                      "extract": "Extract",
                      "attack": "Attack my target",
                    }[o])}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" data-testid="ground-comms-coverme"
            onClick={() => { sound.click(); const party = partyRef.current; if (party) { orderCoverMe(party, poseRef.current ?? scene.spawn); setRadioLog([...party.log]); } }}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-red-300/50 bg-red-950/70 text-sm font-bold text-red-100">
            🛡 {t("ground.comms.coverMe", "Cover me")}
          </button>
          {/* DESIGNATE (owner, Nov 2 2026): "make them attack
              somebody" — aim at him, tap once: both squads take the
              marked man. The hail carries the crosshair's mark
              (sendHail); with nothing under the crosshair the squads
              answer that there is no mark. */}
          <button type="button" data-testid="ground-comms-q-attack"
            onClick={() => quickOrder("attack my target")}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-amber-300/50 bg-amber-950/70 text-sm font-bold text-amber-100">
            🎯 {t("ground.comms.qAttack", "Attack my target")}
          </button>
          {/* QUICK ORDERS (item 5): the standing basic set, one tap per
              order — spoken to both squads through the radio itself. */}
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {[
              { id: "follow", label: t("ground.comms.qFollow", "Follow me"), hail: "follow me" },
              { id: "hold", label: t("ground.comms.qHold", "Hold position"), hail: "hold position" },
              { id: "engage", label: t("ground.comms.qEngage", "Engage"), hail: "engage" },
              { id: "holdfire", label: t("ground.comms.qHoldFire", "Hold fire"), hail: "hold fire" },
              { id: "return", label: t("ground.comms.qReturn", "Return to bunker"), hail: "return to bunker" },
              { id: "status", label: t("ground.comms.qStatus", "Report status"), hail: "report status" },
            ].map((q) => (
              <button key={q.id} type="button" data-testid={`ground-comms-q-${q.id}`}
                onClick={() => quickOrder(q.hail)}
                className="flex min-h-[48px] items-center justify-center rounded-lg border border-emerald-200/30 bg-emerald-950/60 px-2 text-[13px] font-semibold text-emerald-50">
                {q.label}
              </button>
            ))}
          </div>
          {/* THE TACTICS SET (owner, Nov 29 2026): the four standing
              postures stand IN THE COMMAND OFFERINGS, beside the
              orders — each labeled plainly with its trade (survival
              vs damage vs ground held), no digging. A held posture
              shows lit; the standing posture line names what is held
              and offers the road back to standard. */}
          <div className="mt-3">
            <p className="text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">
              {t("ground.comms.tacticsTitle", "Tactics — standing posture")}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-emerald-100/60">
              {t("ground.comms.tacticsHint", "A posture colors how a squad fights — its return fire and its engage — until you change it. It replaces no order.")}
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {TACTIC_IDS.map((id) => {
                const shown = commsSquad !== null
                  ? (partyRef.current?.squads ?? []).filter((sq) => sq.n === commsSquad)
                  : (partyRef.current?.squads ?? []);
                const held = shown.some((sq) => sq.tactic === id);
                return (
                  <button key={id} type="button" data-testid={`ground-comms-tactic-${id}`}
                    aria-pressed={held}
                    onClick={() => quickTactic(id)}
                    className={`flex min-h-[48px] flex-col items-start justify-center rounded-lg border px-2 py-1.5 text-left active:scale-[0.97] ${held ? "border-amber-200/60 bg-amber-900/60" : "border-emerald-200/30 bg-emerald-950/60"}`}>
                    <span className="text-[13px] font-bold text-emerald-50">{t(`ground.comms.tactic.${id}`, TACTIC_READ[id].name)}</span>
                    <span className="text-[11px] leading-snug text-emerald-100/70">{t(`ground.comms.tactic.${id}.trade`, TACTIC_READ[id].trade)}</span>
                  </button>
                );
              })}
            </div>
            {(() => {
              const squads = partyRef.current?.squads ?? [];
              const shown = commsSquad !== null ? squads.filter((sq) => sq.n === commsSquad) : squads;
              const heldTactics = [...new Set(shown.map((sq) => sq.tactic).filter((x): x is Tactic => x !== null))];
              if (heldTactics.length === 0) return null;
              return (
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <p className="text-[11px] leading-snug text-amber-100/80">
                    {heldTactics.map((id) => t("ground.comms.tacticNow", "Now: {name}", { name: t(`ground.comms.tactic.${id}`, TACTIC_READ[id].name) })).join(" · ")}
                  </p>
                  <button type="button" data-testid="ground-comms-tactic-standard"
                    onClick={() => quickTacticClear()}
                    className="flex min-h-[36px] shrink-0 items-center justify-center rounded-md border border-emerald-200/40 bg-emerald-950/60 px-2 text-[12px] font-semibold text-emerald-50">
                    {t("ground.comms.tacticStandard", "Standard posture")}
                  </button>
                </div>
              );
            })()}
          </div>
          {/* THE MICROPHONE (item 6): push-to-talk — the press asks for
              the mic if the browser hasn't granted it; a spoken hail
              rides the same radio as a typed one. */}
          <button type="button" data-testid="ground-comms-mic"
            aria-pressed={mic.listening}
            onClick={() => { void mic.toggle(); }}
            className={`mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border text-sm font-bold ${mic.listening ? "border-red-300/60 bg-red-900/80 text-red-50" : "border-sky-200/40 bg-sky-950/70 text-sky-100"}`}>
            🎙 {mic.listening ? t("ground.comms.micListening", "Listening — speak your hail") : t("ground.comms.mic", "Push to talk")}
          </button>
          {mic.note === "unavailable" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("ground.comms.micUnavailable", "No voice recognition on this device — type the hail below; it always works.")}</p>
          )}
          {mic.note === "denied" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("ground.comms.micDenied", "The microphone is refused — type the hail below, or allow the mic in your browser.")}</p>
          )}
          {mic.note === "error" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("ground.comms.micError", "The microphone stumbled — type the hail below.")}</p>
          )}
          {mic.note === "network" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("voice.micNetwork")}</p>
          )}
          {mic.note === "no-speech" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("voice.micNoSpeech")}</p>
          )}
          {mic.note === "no-device" && (
            <p className="mt-1 text-[11px] text-amber-200">{t("voice.micNoDevice")}</p>
          )}
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (hailText.trim()) { sendHail(hailText.trim()); setHailText(""); } }}>
            <input data-testid="ground-comms-input" value={hailText} onChange={(e) => setHailText(e.target.value)}
              placeholder={t("ground.comms.placeholder", "Hail a squad — e.g. Squad 1, occupy… or Cover me")}
              className="min-h-[48px] flex-1 rounded-lg border border-white/25 bg-black/60 px-3 text-sm text-white placeholder:text-white/50" />
            <button type="submit" data-testid="ground-comms-send"
              className="flex min-h-[48px] items-center rounded-lg border border-emerald-200/40 bg-emerald-900/70 px-3 text-sm font-semibold text-emerald-50">
              {t("ground.comms.send", "Send")}
            </button>
          </form>
          <p className="mt-1 text-[11px] text-emerald-100/60">
            {partyRef.current ? partyRef.current.squads.map((sq) => `S${sq.n}:${squadAlive(sq)}/${sq.members.length}`).join(" · ") : ""}
          </p>
        </GroundPanel>
      )}
      {renameN !== null && (
        <GroundPanel
          title={`✎ ${t("ground.squad.renameTitle", "Name this squad")}`}
          testid="ground-squad-rename"
          defaultTop={120}
          onClose={() => setRenameN(null)}
        >
          {/* THE NAMING (owner, Nov 8 2026: squads are known by the
              name given in the formations — "if it's called Dream
              Squad, boom, we already know"). The name rides the
              squad's marker and plate from the moment it is saved;
              an empty save hands the squad its number back. */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const p = partyRef.current;
              if (p && renameSquad(p, renameN, renameText)) {
                sound.click();
                setPartyUi(p.squads.map((sq) => ({
                  n: sq.n, name: squadDisplayName(sq), kind: sq.kind,
                  alive: squadAlive(sq), of: sq.members.length, hp01: squadHealth01(sq),
                })));
              }
              setRenameN(null);
            }}
          >
            <input
              data-testid="ground-squad-rename-input"
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              maxLength={SQUAD_NAME_MAX}
              placeholder={t("ground.squad.renamePlaceholder", "Dream Squad")}
              aria-label={t("ground.squad.renameTitle", "Name this squad")}
              className="min-h-[48px] w-full rounded-lg border border-white/25 bg-black/60 px-3 text-sm text-white placeholder:text-white/40"
            />
            <button type="submit" data-testid="ground-squad-rename-save"
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-lg border border-amber-200/50 bg-amber-900/70 text-sm font-bold text-amber-50">
              {t("ground.squad.renameSave", "Save name")}
            </button>
            <p className="mt-2 text-[12px] leading-snug text-white/60">
              {t("ground.squad.renameHint", "The name rides under its marker on the field — one click, by name. An empty name hands the squad its number back.")}
            </p>
          </form>
        </GroundPanel>
      )}
      {panel === "command" && (
        <GroundCommandPanel
          t={t}
          forwardBases={forwardBases ?? []}
          beachhead={beachhead}
          viewerColonyId={viewerColonyId}
          homeSupplies={homeSupplies}
          packStores={packUi.stores}
          packCount={packUi.pack}
          onLoadPack={loadPackAmount}
          onBaseShip={onBaseShip}
          onStockBunker={onStockBunker}
          onFeedBunker={onFeedBunker}
          fieldPackSupplies={fieldPackSupplies}
          onFieldPackLoad={onFieldPackLoad}
          onFieldPackUnload={onFieldPackUnload}
          buggyFeed={vehRef.current.buggy ? buggyFeedSupplies(vehRef.current.buggy) : null}
          onSeedBuggy={seedBuggyAmount}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "radar" && (
        <GroundPanel
          title={`📡 ${t("ground.radar.title", "Radar — the tower's eye")}`}
          testid="ground-radar-window"
          defaultTop={72}
          onClose={() => setPanel(null)}
        >
          {!radarState.tower && radarState.longeye ? (
            <div data-testid="ground-radar-longeye" className="text-[13px] leading-snug text-sky-100/85">
              <p>{t("ground.radar.longeyeWatch", "A Longeye stands watch over this ground — presence only, never a count. Its contacts plot on the disc.")}</p>
              {radarState.longeye.present ? (
                <p className="mt-1 text-sky-100/70">
                  {t("ground.radar.longeyePresence", "Movement inside its area — nearest presence ~{dist} m, bearing {brg}°.", {
                    dist: Math.round(radarState.longeye.nearestDistM ?? 0),
                    brg: Math.round(radarState.longeye.nearestBearingDeg ?? 0),
                  })}
                </p>
              ) : (
                <p className="mt-1 text-sky-100/70">{t("ground.radar.longeyeQuiet", "Its area is quiet.")}</p>
              )}
            </div>
          ) : !radarState.tower ? (
            <div data-testid="ground-radar-dark" className="text-[13px] leading-snug text-sky-100/85">
              <p>{t("ground.radar.noTower", "No radar tower stands on ground you hold — the counting sense is dark.")}</p>
              <p className="mt-1 text-sky-100/60">{t("ground.radar.noTowerHint", "Satellites show presence, never a count. Emplace a Radar Tower on a bunker you hold and its eye — 5 miles — reads this panel.")}</p>
              <p className="mt-1 text-sky-100/60">{t("ground.radar.noTowerLongeye", "A planted Longeye extends presence radar over its area while it stands — plant one ahead of a raid and the approach shows on your disc.")}</p>
            </div>
          ) : (
            <div data-testid="ground-radar-live">
              <p className="text-[13px] font-semibold text-sky-100">
                {t("ground.radar.contacts", "Contacts: {n}", { n: radarState.contacts.length })}
              </p>
              {radarState.contacts.length === 0 ? (
                <p className="mt-1 text-[13px] text-sky-100/70">{t("ground.radar.clear", "The eye is open. Nothing moves inside it.")}</p>
              ) : (
                <ul className="mt-1 space-y-1 text-[13px] text-sky-50">
                  {radarState.contacts.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2">
                      <span className="capitalize">{c.kind}</span>
                      <span>{t("ground.radar.contactLine", "{dist} m · bearing {brg}°", { dist: Math.round(c.distM), brg: Math.round(c.bearingDeg) })}</span>
                      <span aria-hidden="true">{["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"][Math.round(((c.relDeg + 360) % 360) / 45) % 8]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </GroundPanel>
      )}
      {panel === "build" && (
        <GroundBuildPanel
          t={t}
          beachhead={beachhead}
          viewerColonyId={viewerColonyId}
          packState={packState ?? null}
          defenseLevel={defenseLevel ?? 0}
          buildSpot={buildSpot}
          buildKind={buildKind}
          onSpot={(id) => setBuildSpot(id)}
          onKind={(k) => setBuildKind(k)}
          onDeployPack={onDeployPack}
          onDismantlePack={onDismantlePack}
          onClose={() => setPanel(null)}
          freePlacement={freePlacement}
          freeSpotId={freeSpotId}
          freePos={freePos}
          onFreePos={(pos) => setFreePos(pos)}
          onDeployPackAt={onDeployPackAt}
          sectionSpots={sectionSpots}
          onDeploySectionPack={onDeploySectionPack}
          stagingPosts={stagingPosts ?? null}
          homeSupplies={homeSupplies}
          plantPos={poseRef.current ? { x: poseRef.current.x, z: poseRef.current.z } : null}
          onPlantStagingPost={onPlantStagingPost}
          onStockStagingPost={onStockStagingPost}
          onStrikeStagingPost={onStrikeStagingPost}
          buildMode={camMode === "overland"}
          doors={doors}
          doorArm={doorArm}
          doorSpot={doorSpot}
          onDoorArmChange={(armed) => { setDoorArm(armed); if (!armed) setDoorSpot(null); }}
          onPlaceDoor={placeDoorHere}
          onStrikeDoor={strikeDoorHere}
        />
      )}
      {/* camera switch — both skins, one body (owner amendment).
          Icon-only 48×48 (controls build, Slice 2): the old labelled
          form was 133px wide and COVERED the posture row's right end
          — lean-right whole, prone partly. The label lives in the
          aria-label (and the title, for a hovering mouse) now. */}
      <button
        type="button"
        data-testid="ground-cam-toggle"
        aria-label={
          camMode === "overland"
            ? t("ground.door.stepBack", "Step back through the {name}", { name: crossedDoor?.name ?? "door" })
            : camMode === "first"
              ? t("ground.camThird", "Third person")
              : t("ground.camFirst", "First person")
        }
        title={
          camMode === "overland"
            ? t("ground.door.stepBack", "Step back through the {name}", { name: crossedDoor?.name ?? "door" })
            : camMode === "first"
              ? t("ground.camThird", "Third person")
              : t("ground.camFirst", "First person")
        }
        onClick={() => {
          sound.click();
          toggleCamRef.current();
        }}
        data-hud-chrome=""
        className="absolute bottom-3 right-3 z-30 flex flex-col items-center justify-center gap-0 overflow-hidden rounded-lg border border-white/25 bg-black/65 font-semibold text-white"
        style={{
          width: "max(44px, calc(3rem * var(--hud-s)))",
          height: "max(44px, calc(3rem * var(--hud-s)))",
        }}
      >
        {/* THE WORD IT ALWAYS OWED (Leg A, Nov 8 2026): the eye wore
            its name in aria only — on touch it was a bare glyph that
            "isn't doing anything". The caption says what it is; the
            aria still names the mode it switches to. */}
        <span aria-hidden="true" className="text-sm leading-none">👁</span>
        <span aria-hidden="true" className="leading-tight" style={{ fontSize: "max(9px, calc(0.5625rem * var(--hud-ts)))" }}>
          {t("ground.camWord", "Camera")}
        </span>
      </button>
      {/* THE OVERLAND STAND'S NAME (owner, Nov 26 2026 — doors tell
          the truth, inside the view too): while the survey stand is
          up, a quiet caption names where he stands and what answers
          here. Pointer-events-none — a caption never eats a tap. */}
      {camMode === "overland" && (
        <div
          data-testid="ground-overland-caption"
          data-hud-chrome=""
          className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-md border border-white/15 bg-black/55 px-2.5 py-1.5 text-center"
        >
          <span className="text-[11px] font-semibold tracking-widest text-white/85">
            {t("ground.overland.caption", "OVERLAND — YOUR LAND")}
          </span>
          <span className="mt-0.5 block text-[11px] text-white/70">
            {t("ground.overland.verbs", "Build, tap, move — everything answers from here.")}
          </span>
        </div>
      )}
      {/* THE FIRST FIGHT — the door in: a Chorus patrol is called onto
          this ground (the owner's step 2). ≥48px, always reachable. */}
      {phase === "idle" && (
        <button
          type="button"
          data-testid="ground-fight-start"
          data-hud-chrome=""
          onClick={() => {
            sound.click();
            startFight();
          }}
          className="absolute bottom-16 left-1/2 z-30 flex min-h-[44px] -translate-x-1/2 items-center gap-2 rounded-lg border border-red-300/50 bg-red-950/70 px-3 text-sm font-bold text-red-100 shadow-xl"
        >
          <span aria-hidden="true">⚔</span> {t("ground.fight.start", "First fight")}
        </button>
      )}
      {/* fight HUD — the hero's health is the Fall's clock; the count
          is the squad still standing */}
      {/* THE HERO'S BAR — CONSTANT IN THE FIELD (owner, Nov 26
          2026): the one HeroHealthBar, carrying his NAME, standing
          whether or not a fight is running — inside the fight HUD
          while he fights (below), and on its own plate when the
          field is quiet (further below). Its click is the medpack
          door: the empty-hands case speaks NEED and names the
          doors today (the pack record that feeds the throw lands
          with the resupply merge — the seam is healHeroFromPack). */}
      {(phase === "fighting" || phase === "fallen") && (
        <div
          data-testid="ground-fight-hud"
          data-hud-chrome=""
          className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-md border border-white/15 bg-black/55 px-2 py-1.5"
          style={{ width: "min(62vw, calc(300px * var(--hud-s)))" }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-widest text-white/85">
            <span>{t("ground.fight.hero", "HERO")}</span>
            <span>{t("ground.fight.foes", "Chorus standing: {n}", { n: hud.alive })}</span>
          </div>
          <div className="pointer-events-auto mt-1">
            <HeroHealthBar
              name={(heroId ? HERO_BY_ID[heroId]?.name : undefined) ?? t("ground.fight.hero", "HERO")}
              hp01={hud.hp}
              onClick={healHeroFromPack}
              testid="ground-hero-bar"
            />
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-[9px] font-semibold tracking-widest text-white/60">
              {t("ground.stamina", "Stamina")}
            </span>
            <div className="h-1 flex-1 overflow-hidden rounded bg-white/15">
              <div
                className={`h-full ${stam < STAMINA_ENGAGE_FLOOR ? "bg-white/40" : "bg-sky-300"}`}
                style={{ width: `${Math.max(0, Math.round(stam * 100))}%` }}
              />
            </div>
          </div>
        </div>
      )}
      {/* the crosshair — the muzzle's word; it reddens on a body.
          IN THE SEAT (camera build — owner, Nov 9 2026: "I need
          crosshairs and a fire button for my weapon on my buggy"):
          it stands whenever he's seated driving, fight or no fight
          — the machine's gun bears where the view centers, and the
          aim point is the existing target read, not a new one. On
          foot it stands in a fight, exactly as it always has.
          THE HOLOGRAPHIC SCOPE (crosshair build, Nov 21 2026 — the
          owner: the old "+" glyph was way too small to see): the
          shared HoloReticle at 88 px, on its own size — never shrunk
          by the HUD dials — at z-45 so no window or card can cover
          it while he aims. Its laser is painted in the frame loop
          (the bolts' buffer, both engines). */}
      {/* THE QUIET-FIELD PLATE: the same bar, standing when no
          fight HUD does — constant while the hero is in the
          field, per the ruling. One component, two mounts, never
          both at once. */}
      {phase !== "fighting" && phase !== "fallen" && (
        <div
          data-testid="ground-hero-bar-plate"
          data-hud-chrome=""
          className="absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-md border border-white/15 bg-black/55 px-2 py-1.5"
          style={{ width: "min(62vw, calc(300px * var(--hud-s)))" }}
        >
          <HeroHealthBar
            name={(heroId ? HERO_BY_ID[heroId]?.name : undefined) ?? t("ground.fight.hero", "HERO")}
            hp01={fightRef.current?.heroHp01 ?? 1}
            onClick={healHeroFromPack}
            testid="ground-hero-bar"
          />
        </div>
      )}
      {(phase === "fighting" || (enableVehicles && vehMode !== "foot")) && (
        <div
          ref={crosshairRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-[45] -translate-x-1/2 -translate-y-1/2"
          style={{ color: "#67e8f9" }}
        >
          <HoloReticle size={88} />
        </div>
      )}
      {/* THE RANGEFINDER (owner, Nov 12 2026): the crosshair's live
          distance word — bare text under the glyph (no box; the
          bare-text report style), written by the frame loop. It
          stands on the same condition as the crosshair, so every
          seat that carries the glyph — foot, buggy cockpit, ship
          helm — carries the number. */}
      {(phase === "fighting" || (enableVehicles && vehMode !== "foot")) && (
        <div
          ref={rangeRef}
          data-testid="ground-rangefinder"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-[45] -translate-x-1/2 translate-y-[54px] whitespace-nowrap text-[13px] font-semibold text-white/90"
          style={{ textShadow: "0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.6)" }}
        />
      )}
      {/* the fight's own hint — how the trigger works, once you're in */}
      {phase === "fighting" && (
        <div
          data-hud-chrome=""
          className="pointer-events-none absolute bottom-16 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/50 px-2 py-1 text-center text-white/85"
          style={{ fontSize: "max(10px, calc(0.75rem * var(--hud-ts)))" }}
        >
          {t("ground.fight.fireHint", "Hold FIRE to shoot · drag to aim · concrete stops their fire too")}
        </div>
      )}
      {/* THE FIRE PAD — the trigger. Hold it and the weapon speaks;
          it never fights the joystick (left) or the look (drag).
          THE SKIN (re-pass, Oct 25 2026 — the owner's grade: the old
          pad was a generic emoji flame in a red circle, a programmer
          placeholder): a forged-iron disc in the HUD's own language —
          machined tick ring, an ember core lit like a furnace mouth,
          the flame struck as a dark glyph over the glow, and FIRE
          stamped under it. Pressing answers in light and weight
          (Click Law): the disc sinks a touch, the core flares. */}
      {/* JUMP OUT — THE SEAT'S OWN EXIT (Leg F, owner Nov 8 2026:
          "If I have to press more than one button to get out of my
          buggy, then it's fucking broke. I should have a jump out
          right there."). ONE button, standing on the seated HUD at
          all times — not in the panel, not in the wheel, never
          chrome (it stands under the hot switch too: a man bails
          with the HUD hidden exactly as with it shown). At ANY speed
          one press puts him on his feet combat-ready; the buggy
          coasts to her stop under the judge (the loop's coast step)
          and parks where she stops. The ship's button is her own
          step-out verb — aloft it answers "land first" in the note
          line that stands with the button, never silence. The
          throttle latch's AUTO tag rides here too, where a driver
          with the panel closed can still see she's latched. */}
      {enableVehicles && vehMode !== "foot" && (
        // ORBIT SURFACE DISCIPLINE (Nov 8 2026): the stack rides at
        // bottom-3, UNDER the First-fight button's band (bottom-16),
        // not on it — the pill once stood square over that button
        // and ate its taps. The stack itself takes no taps
        // (pointer-events-none): only the pill is live, the latch
        // tag rides BESIDE it in its own row (never stacked into the
        // fight band), and the refusal note floats above as a
        // tap-transparent card — it speaks, it never blocks. The
        // note's standing copy also lives in the Machines panel
        // (veh-note); this one is the hot switch's voice, when the
        // panel is hidden and the refusal still has to land.
        <div className="pointer-events-none absolute bottom-[172px] right-[104px] z-30 flex flex-col items-end gap-1.5">
          {/* THE DOORS WRAP (Dec 1 2026): this row stands every
              door of the seat at once — Logistics, Rundown, Gunner,
              Land, Recovery, Autopilot, Step out — and unwrapped at
              the stack's bottom it ran ~700 px wide on a phone
              stage: the left doors slid off the stage's left edge
              whole (drive-measured: 'Bring her down' at x=−92 in
              flight — present, correct, untappable at any point).
              Wrapped at the bottom it covered the ground stick's
              knob instead (drive-measured twice: Recovery, then
              Gunner, over the knob's centre; the pull dead). The
              row therefore rides at the TOP of this stack and
              wraps inside the stage, right-aligned: the bottom
              band belongs to the stick (left), the throttle, and
              the fire pad (right), and no door stands on them. */}
          <div className="flex max-w-[calc(100vw-116px)] flex-wrap-reverse items-end justify-end gap-1.5">
            {vehMode === "ship" && (
              <button
                type="button"
                data-testid="logi-open"
                onClick={openLogisticsWheel}
                className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-cyan-200/60 bg-cyan-950/85 px-4 text-sm font-black tracking-wider text-cyan-50 shadow-xl"
              >
                🧭 {t("logi.button", "Logistics")}
              </button>
            )}
            {vehMode === "ship" && (
              <button
                type="button"
                data-testid="shipfc-rundown-open"
                onClick={() => setShipfcPanel(shipfcPanel === "rundown" ? null : "rundown")}
                className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-cyan-200/60 bg-cyan-950/85 px-3 text-sm font-black tracking-wider text-cyan-50 shadow-xl"
              >
                ◆ {t("shipfc.rundownButton", "Rundown")}
              </button>
            )}
            {vehMode === "ship" && (
              <button
                type="button"
                data-testid="shipfc-gunner-open"
                onClick={() => setShipfcPanel(shipfcPanel === "gunner" ? null : "gunner")}
                className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-red-200/60 bg-red-950/85 px-3 text-sm font-black tracking-wider text-red-50 shadow-xl"
              >
                {t("shipfc.gunnerButton", "Gunner")}
              </button>
            )}
            {vehMode === "buggy" && vehHud.latched && (
              <span data-testid="veh-latch-tag" className="rounded-md border border-sky-200/50 bg-sky-950/80 px-2 py-0.5 text-[11px] font-bold tracking-widest text-sky-100">
                ⚡ {t("veh.autoTag", "AUTO")}
              </span>
            )}
            {/* LAND — THE SEAT CARRIES ITS OWN VERBS (stranded-seat
                fix, Nov 23 2026): the landing verb stood ONLY inside
                the Machines window, so a pilot who set his ship down
                by hand — altitude 0, still "flying" — had no door in
                the seat that could park her, and Step out refused
                him: the seat was bricked (the owner's live report).
                Bring her down stands HERE, in the seat stack, at any
                altitude while she flies; mid-descent it swaps to the
                abort, the panel's own swap. Same verbs the Machines
                panel calls (vehShipLand / vehShipAbort) — one law,
                two handles, never a window between the pilot and
                the ground. */}
            {vehMode === "ship" && vehHud.shipMode === "landing" ? (
              <button
                type="button"
                data-testid="veh-abort-seat"
                onClick={vehShipAbort}
                className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-red-200/60 bg-red-950/85 px-4 text-sm font-black tracking-wider text-red-50 shadow-xl"
              >
                {t("veh.abort", "Abort the landing")}
              </button>
            ) : vehMode === "ship" && vehHud.shipMode === "flying" ? (
              <button
                type="button"
                data-testid="veh-land-seat"
                onClick={vehShipLand}
                className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-amber-200/60 bg-amber-950/85 px-4 text-sm font-black tracking-wider text-amber-50 shadow-xl"
              >
                ▼ {t("veh.land", "Bring her down")}
              </button>
            ) : null}
            {/* RECOVERY — THE SEAT'S OWN RESCUE DOOR (pilot-recovery
                fix, Nov 21 2026): Refuel / Call carrier / Tow stood
                only inside the fitting window, two windows deep
                behind labels that never said rescue — a pilot in a
                dry ship hunted for them and failed, twice in one day
                (the owner's own report). This door stands in the seat
                stack at ALL times while seated, both seats, one tap
                from the seat to the window: the Findability Law's
                answer, beside the jump-out it keeps company with. */}
            <button
              type="button"
              data-testid="veh-recovery-open"
              onClick={() => openSeatRecovery(vehMode === "buggy" ? "buggy" : "ship")}
              className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-amber-200/60 bg-amber-950/85 px-4 text-sm font-black tracking-wider text-amber-50 shadow-xl"
            >
              🆘 {t("seatRecovery.button", "Recovery")}
            </button>
            {/* AUTOPILOT — the seat's own toggle (FREE-TRAVEL LAW
                phase 2): one tap and she makes for the waypoint
                book's active mark; while she flies it the face says
                so, and one more tap — or any hand on the stick —
                hands her back. */}
            <button
              type="button"
              data-testid="veh-autopilot"
              onClick={vehAutopilotToggle}
              className={`pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border px-4 text-sm font-black tracking-wider shadow-xl ${apOn ? "border-emerald-200/60 bg-emerald-950/85 text-emerald-50" : "border-white/40 bg-black/75 text-sky-50"}`}
            >
              🧭 {apOn ? t("veh.apOnTag", "AUTOPILOT ON") : t("veh.autopilot", "Autopilot")}
            </button>
            <button
              type="button"
              data-testid="veh-jump-out"
              onClick={() => {
                if (vehMode === "buggy") vehStepOut();
                else vehShipStepOut();
              }}
              className="pointer-events-auto flex min-h-[48px] items-center justify-center rounded-lg border border-red-200/60 bg-red-950/85 px-4 text-sm font-black tracking-wider text-red-50 shadow-xl"
            >
              {vehMode === "buggy" ? t("veh.jumpOut", "JUMP OUT") : t("veh.stepOut", "Step out")}
            </button>
          </div>
          {/* THE SEAT'S STANDING READS (Machines window build, Nov 10
              2026): when the standing panel died, its live reads did
              NOT die with it — speed (buggy) and altitude + speed
              (ship) stand HERE as bare text (the Nov 9 law: words
              with a shadow, no box), owning their testids, readable
              at a glance with the Machines window shut. They ride
              this stack's own hot-switch posture, like the jump-out
              pill below: a driver mid-fight keeps his numbers. */}
          {vehMode === "buggy" && (
            <div data-testid="veh-speed" className="font-mono text-base font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]">
              {Math.round(vehHud.speed * 3.6)} km/h
            </div>
          )}
          {vehMode === "ship" && (
            <div data-testid="veh-altitude" className="font-mono text-base font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.95),0_0_2px_rgba(0,0,0,0.9)]">
              {vehHud.altitude >= 400 && vehHud.shipMode === "flying"
                ? <>🛰 {t("veh.orbit", "ORBIT")} · {Math.round(vehHud.altitude)} m · {Math.round(vehHud.speed * 3.6)} km/h</>
                : <>{t("veh.altitude", "Altitude {m} m", { m: Math.round(vehHud.altitude) })} · {Math.round(vehHud.speed * 3.6)} km/h</>}
            </div>
          )}
          {vehMode === "ship" && (
            /* THE THROTTLE, ALWAYS IN THE SEAT (jet stick + Machines
               window, Nov 10 2026): the full slider lives in the
               Machines window (veh-throttle-full); this compact
               lever stands in the seat and owns veh-throttle, so a
               pilot flies the thrust without opening anything.
               Same ref, same setting — one lever, two handles.
               HIT GEOMETRY (the seat's third root, convicted by the
               proof drive's autopsy, Nov 10 2026): the label is NOT
               a press target — no pointer-events, no panel claim.
               Its box is ~200 px wide (word + lever) and the seat
               stack's right anchor puts its left edge across the
               ground stick's centre on a phone; as a target it ate
               every stick press whole (the ground bailed on the
               panel claim) and the ship rolled at full speed with
               pitch dead at 0.000. Only the slider itself takes
               pointer events; the ground's form-control bail owns
               its drags, and every other press inside the label's
               box falls through to the ground it visually covers. */
            <label className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-sky-100 [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                {t("veh.throttle", "Throttle")} {Math.round(vehHud.throttlePct * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(vehHud.throttlePct * 100)}
                data-testid="veh-throttle"
                className="pointer-events-auto min-h-[44px] w-[104px]"
                onChange={(e) => { apCancelByHand(); shipThrottleRef.current = Number(e.target.value) / 100; }}
              />
            </label>
          )}
          {vehNote && (
            <div data-testid="veh-jump-note" className="max-w-[220px] rounded-md border border-amber-200/40 bg-black/75 px-2 py-1 text-right text-[11px] font-semibold text-amber-100">
              {vehNote}
            </div>
          )}
          {/* SHIP FIRE CONTROL (Nov 26 2026): the rundown + gunner
              panels stand in the seat stack above the station
              buttons — Logistics' list and the Gunner's priority,
              fed by game/ship-fire-control.ts through the handlers
              beside openLogisticsWheel. Ship seat only. */}
          {vehMode === "ship" && shipfcPanel === "rundown" && (
            <ShipLogisticsRundown
              rows={shipfcRundownRows}
              onPaint={shipfcPaint}
              onUnpaint={shipfcUnpaint}
              onClose={() => setShipfcPanel(null)}
            />
          )}
          {vehMode === "ship" && shipfcPanel === "gunner" && (
            <ShipGunnerPanel
              rows={shipfcGunnerRows}
              lockTargetId={shipfcLockId}
              gunnerPosted={shipfcGunnerPosted}
              onLock={shipfcLock}
              onUnlock={shipfcUnlock}
              onClose={() => setShipfcPanel(null)}
            />
          )}
        </div>
      )}
      {/* THE PAD'S SPOKEN LINE (owner, Nov 20 2026): when a gate
          closes on the gun — the empty pack above all — the line
          stands beside the pad in plain words, with the GO door
          to the fix riding beside it. It clears itself; loading
          the pack clears it at once. */}
      {padNote && (
        <div
          data-testid="ground-pack-gate"
          className="absolute bottom-[168px] right-3 z-30 flex max-w-[250px] items-center gap-2 rounded-lg border border-amber-200/50 bg-black/85 px-3 py-2 shadow-xl"
        >
          <span className="text-[12px] font-semibold leading-snug text-amber-100">{padNote}</span>
          {padNoteGo && (
            <button
              type="button"
              data-testid="ground-pack-gate-go"
              onClick={() => { sound.click(); setPadNote(null); setPanel("command"); }}
              className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-amber-300/60 bg-amber-900/80 px-3 text-[12px] font-black tracking-wide text-amber-50"
            >
              {t("ground.pack.goLoad", "Load pack")}
            </button>
          )}
        </div>
      )}
      {/* THE KEPT SET IS THE KEPT SET (Leg D, ground-art-fix Nov 8
          2026): under the hot switch the trigger stands in EVERY
          phase — the switch promises the fire button, and a hidden
          HUD at peace used to keep no trigger at all (convicted:
          fire=null while hidden + idle). In idle its press is the
          fight's own door in — the same startFight the First-fight
          button runs, which the switch hides as chrome.
          THE OWNER'S CORRECTION (Nov 20 2026): the phase/vehicle
          render gate that grew around that promise is GONE — it
          kept the pad off the plainest state in the game (idle,
          on foot, HUD up: the owner's own screenshot, no fire
          button anywhere). The trigger now stands in EVERY state
          the ground HUD stands in. What gates the gun is the
          PACK (his supplies rule, same night): an empty pack
          means no shot — and the press SPEAKS that gate beside
          the pad instead of the button vanishing (Button Law). */}
        <button
          type="button"
          data-testid="ground-fire"
          aria-label={t("ground.fight.fire", "Fire")}
          onPointerDown={(e) => {
            e.preventDefault();
            // THE SEAT'S OWN PRESS (camera build — owner
            // correction, Nov 9 2026): while seated the pad works
            // the MACHINE's fitted gun through the standing
            // vehicle-fire path (the frame loop's vehicle branch —
            // buggyGunFire / shipFireAtFigure, never the hero's
            // hand gun). The main gun always stands; a fitted
            // special whose pack is not aboard is NAMED on the
            // press while the main gun fires on. At idle, a seat
            // whose gun cannot bear at all (the wreck, the parked
            // ship) speaks its refusal instead of opening a fight
            // the gun can't join.
            // The press itself — refusal at idle, the double-tap
            // auto latch (500 ms between TAPS, the event's own
            // timestamp), the pack gate spoken on the press — is
            // the shared core (firePressCore, beside padTapRef):
            // the cockpit dash's FIRE speaks this same press.
            firePressCore(e.timeStamp);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* capture is a nicety; the hold itself is the contract */
            }
            // THE FIRING THUMB STEERS (Slice 3): register this
            // pointer as the steering pointer — the loop's move
            // handler steers the look at the fine-aim rate for as
            // long as the pad is held. A Settings toggle (device
            // record) stills the pad for hands that prefer it.
            if (deviceSnapshot().fireSteer) {
              steerRef.current = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
            }
          }}
          onPointerUp={(e) => {
            firingRef.current = false;
            if (steerRef.current.id === e.pointerId) steerRef.current.id = -1;
          }}
          onPointerCancel={(e) => {
            firingRef.current = false;
            if (steerRef.current.id === e.pointerId) steerRef.current.id = -1;
          }}
          onPointerLeave={(e) => {
            firingRef.current = false;
            if (steerRef.current.id === e.pointerId) steerRef.current.id = -1;
          }}
          className={`absolute bottom-[76px] right-3 z-30 flex flex-col items-center justify-center rounded-full transition-transform duration-100 ease-out active:scale-95 active:brightness-125 ${autoFireUi ? "brightness-125" : ""}`}
          style={{
            width: "max(52px, calc(4.5rem * var(--hud-s)))",
            height: "max(52px, calc(4.5rem * var(--hud-s)))",
            background: "radial-gradient(circle at 34% 28%, #57504a 0%, #2b2521 52%, #141110 80%, #0b0a09 100%)",
            border: "2px solid rgba(232,163,61,0.55)",
            boxShadow: autoFireUi
              ? "inset 0 2px 3px rgba(255,220,170,0.35), inset 0 -7px 11px rgba(0,0,0,0.7), 0 0 30px rgba(255,110,30,0.65), 0 5px 14px rgba(0,0,0,0.55)"
              : "inset 0 2px 3px rgba(255,220,170,0.28), inset 0 -7px 11px rgba(0,0,0,0.7), 0 0 18px rgba(255,110,30,0.30), 0 5px 14px rgba(0,0,0,0.55)",
          }}
        >
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 48 48" className="pointer-events-none -mb-0.5 drop-shadow-[0_0_6px_rgba(255,120,30,0.45)]">
            <defs>
              <radialGradient id="ground-fire-core" cx="50%" cy="64%" r="65%">
                <stop offset="0%" stopColor="#ffc95e" />
                <stop offset="42%" stopColor="#f07f1e" />
                <stop offset="78%" stopColor="#93290a" />
                <stop offset="100%" stopColor="#4d1303" />
              </radialGradient>
            </defs>
            {/* the machined tick ring */}
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6;
              const x1 = 24 + Math.cos(a) * 20.5;
              const y1 = 24 + Math.sin(a) * 20.5;
              const x2 = 24 + Math.cos(a) * 22.6;
              const y2 = 24 + Math.sin(a) * 22.6;
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(232,163,61,0.5)" strokeWidth="1.6" />;
            })}
            {/* the ember core */}
            <circle cx="24" cy="24" r="16.5" fill="url(#ground-fire-core)" stroke="rgba(0,0,0,0.55)" strokeWidth="1" />
            {/* the flame, struck dark over the glow */}
            <path
              d="M24 12.5c1.1 4.6-3.4 6.6-3.4 10.4 0 1.9 1.4 3.3 3.4 3.3s3.4-1.4 3.4-3.3c0-1.5-.8-2.6-1.6-3.9 2.9 1.6 5 4.6 5 7.9 0 4.3-3 7.4-6.8 7.4s-6.8-3.1-6.8-7.4c0-5.2 4.3-8.2 6.8-13.6z"
              fill="#221206"
              stroke="rgba(255,196,110,0.85)"
              strokeWidth="0.9"
            />
          </svg>
          <span aria-hidden="true" className="pointer-events-none text-[9px] font-bold uppercase tracking-[0.22em] text-amber-100/90">
            {t("ground.fight.fire", "Fire")}
          </span>
          {/* AUTO FIRE's lamp: while the latch holds, the pad says
              so — a state the player must be able to read at a
              glance, never guess. */}
          {autoFireUi && (
            <span data-testid="ground-fire-auto" aria-hidden="true" className="pointer-events-none text-[8px] font-bold uppercase tracking-[0.22em] text-orange-300">
              {t("ground.fight.autoTag", "Auto")}
            </span>
          )}
          {/* THE PACK COUNT (owner, Nov 20 2026): what the gun
              has left to eat, riding on the pad itself — the
              player reads his feed at a glance, never hunts a
              menu for it mid-fight. */}
          <span data-testid="ground-fire-pack" aria-hidden="true" className="pointer-events-none absolute -left-1 -top-1 rounded-full border border-amber-200/50 bg-black/85 px-1.5 py-0.5 text-[9px] font-bold leading-none text-amber-100">
            🎒 {packUi.pack}
          </span>
        </button>
      {/* THE FALL's screen answer — the world goes red-dark as he drops */}
      {phase === "fallen" && (
        <div
          data-testid="ground-fallen"
          className="pointer-events-none absolute inset-0 z-40 bg-[radial-gradient(ellipse_at_center,rgba(80,0,0,0.25),rgba(30,0,0,0.78))]"
        />
      )}
      {/* VICTORY — the report stands on the ground where it was won.
          Its leave door sends him TO the door, never off the ground
          (NO DEATH-DODGE): the story beats that ride the host's
          onExit now fire only at the step through, as they should —
          the battle's own exit law stands, the ground he stands on
          after obeys the door. */}
      {phase === "won" && !wonAway && (
        <div
          data-testid="ground-won"
          data-ground-panel=""
          className="absolute left-1/2 top-1/2 z-40 w-[min(88vw,340px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-300/40 bg-black/80 p-4 text-center shadow-2xl"
        >
          <div className="text-base font-bold text-amber-100">{t("ground.fight.won", "The field is yours")}</div>
          <p className="mt-1 text-sm text-white/85">
            {t("ground.fight.wonLine", "The Chorus squad is destroyed. Your hero stands.")}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              data-testid="ground-fight-again"
              onClick={fightAgain}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-red-300/50 bg-red-950/70 px-3 text-sm font-bold text-red-100"
            >
              {t("ground.fight.again", "Fight again")}
            </button>
            <button
              type="button"
              data-testid="ground-won-exit"
              onClick={() => {
                sound.click();
                setWonAway(true);
                showDoorGuide();
              }}
              className="flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-sky-300/50 bg-black/65 px-3 text-sm font-semibold text-sky-100"
            >
              🚪 {t("ground.door.makeFor", "Make for the door")}
            </button>
          </div>
        </div>
      )}
      {/* the move hint — fades after the first real steps */}
      <div
        ref={hintRef}
        data-hud-chrome=""
        className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/50 px-2 py-1 text-center text-white/85 transition-opacity duration-700"
        style={{ fontSize: "max(10px, calc(0.75rem * var(--hud-ts)))" }}
      >
        {t("ground.hint", "The stick moves you — push far to run · flick up: burst · flick down: ease off · drag anywhere else: look")}
      </div>
      {/* THE VISIBLE STICK (owner's ruling, Nov 2 2026) — the
          movement instrument, on the glass AT ALL TIMES: no fade,
          no idle dim, no vanish-on-release; the only opacity it
          wears is the player's own setting, and the only place it
          stands is the home he put it in. The dress is built to be
          found at a glance mid-fight, in a dark dusk frame: a bright
          ring and a lit knob over a dark under-shadow, so it reads
          on bright lava and black sky alike. While he carries it to
          a new home it lifts (dashed ring, a breath larger) and the
          one-line label stands with it. */}
      <div
        ref={joyBaseRef}
        data-testid="ground-stick"
        className="pointer-events-none absolute z-20 rounded-full"
        style={{
          left: stickCenter ? stickCenter.x : "24%",
          top: stickCenter ? stickCenter.y : "86%",
          width: stickDia,
          height: stickDia,
          transform: `translate(-50%, -50%) scale(${stickCarryUi ? 1.07 : 1})`,
          // THE HOT SWITCH'S GHOST (owner, Nov 6 2026): under the
          // switch the stick stays exactly where he put it, faded
          // to a ghost of his own opacity setting — present, never
          // gone.
          opacity: device.stickOpacity * (hudOff ? 0.45 : 1),
          background: `radial-gradient(circle at 50% 42%, ${stickDress.fill} 0%, rgba(8, 6, 5, 0.55) 74%)`,
          border: `3px ${stickCarryUi ? "dashed" : "solid"} ${stickDress.ring}`,
          boxShadow: `0 0 0 2px rgba(0, 0, 0, 0.55), 0 0 22px ${stickDress.glow}, inset 0 0 18px rgba(0, 0, 0, 0.45)`,
        }}
      >
        <div
          ref={joyKnobRef}
          data-testid="ground-stick-knob"
          className="absolute left-1/2 top-1/2 rounded-full"
          style={{
            width: stickKnobDia,
            height: stickKnobDia,
            transform: "translate(-50%, -50%)",
            background: `radial-gradient(circle at 35% 30%, ${stickDress.knobHi} 0%, ${stickDress.knobLo} 78%)`,
            border: "2px solid rgba(0, 0, 0, 0.5)",
            boxShadow: "inset 0 2px 3px rgba(255, 255, 255, 0.35), 0 2px 6px rgba(0, 0, 0, 0.5)",
          }}
        />
      </div>
      {stickCarryUi && (
        <div
          data-testid="ground-stick-carrying"
          className="pointer-events-none absolute left-1/2 top-[16%] z-30 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/30 bg-black/75 px-4 py-2 text-sm font-semibold text-white"
        >
          {t("ground.stick.carrying", "Moving the stick — let go to set it here")}
        </div>
      )}
      {/* scene readout for the flow drive + screen readers */}
      <span data-testid="ground-scene-info" className="sr-only">
        {`${scene.bunkerCount} bunkers · ${scene.turretCount} turrets${scene.demo ? " · demo ground" : ""}`}
      </span>
    </div>
  );
}
