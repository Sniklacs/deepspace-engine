// BATTLE SCENE — the 2D battle scene canvas (Battle Scene P1).
//
// Read-only live view + full presentation. NO command sending (phase 2).
// Tactical map with terrain, unit models, day/night skins, tracers, muzzle
// flashes, explosions, screen shake, toggle-switch control deck, gunner
// targeting view, and the shared battle clock with doctrine phase markers.
//
// Feeds from a SceneBattle (demo) or sceneFromBattle(live Battle). Casualty
// ticks come from the engine's battleMoment when provided; otherwise a
// scripted demo curve.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { noteTutEvent } from "../../game/tutorial/framework";
import { HelpGuideButton } from "../tutorial/HelpGuide";
import { deviceSnapshot } from "../../game/i18n/device";
import { translate } from "../../game/i18n/translate";
import { commsDuckFactor } from "../../game/audio/comms-duck";
import { registerTutDemoDriver } from "../../game/tutorial/demo-driver";
import { useRegisterControlSurface } from "../../game/windows/float-yield";
import { usePlayerAdjutant } from "../usePlayerAdjutant";
import { HoloReticle } from "../HoloReticle";
import {
  CLOCK_END_S,
  COVER_REDUCTION,
  coverAt,
  FLYBY_START_S,
  HOTDROP_HOT_RADIUS,
  HOTDROP_SPLASH_DMG,
  REVEAL_S,
  SCENE_PHASES,
  scatterLanding,
  SHOOTDOWN_S,
  waveDueAt,
  weakestVector,
  WORLD_CX,
  WORLD_CY,
  WORLD_FIT_ZOOM,
  WORLD_H,
  WORLD_W,
  METERS_PER_WORLD_UNIT,
  SIEGE_BLAST_R_M,
  clampWorldX,
  clampWorldY,
  demoBreakVictor,
  mulberry32,
  sceneNightFactor,
  scenePhaseAt,
  sceneTurretKind,
  scoutStatusAt,
  VECTOR_LANES,
  VECTOR_LEAN,
  UNIT_KIND_LABEL,
  type SceneBattle,
  type ScenePhase,
  type SceneTurret,
  type SceneUnit,
  type SceneUnitKind,
  type ScoutStatus,
} from "../../game/war/battle-scene-model";
import { turretSpriteUrl, turretWreckSpriteUrl } from "../../game/turret-art";
import { rangefinderText } from "../../game/rangefinder";
import { TREBUCHET_SHELL_DAMAGE, TURRETS, beamRampFactor, type TurretKind } from "../../game/war/beachheads";
import {
  CHORUS_HOLD_REDUCTION,
  counterattackOrders,
  evaluateCounterattack,
  evaluateEnvelopment,
  evaluateSpoilingAttack,
  holdingBonusApplies,
  spoilingAttackOrders,
  type CounterattackOrder,
} from "../../game/war/chorus-doctrine";
import {
  CHORUS_GRADES,
  DEFAULT_CHORUS_GRADE,
} from "../../game/war/deploy-loadout";
import {
  subscribeSceneUI,
  sceneUISnapshot,
  sceneUIServerSnapshot,
  setVectorOn,
  setTurretsOn,
  setTurretMode,
  turretFires,
  turretModeOf,
  setLogisticsFx,
  setManual,
  setCameraMode,
  cycleDayNight,
  setLabelsOn,
  setCommsStashed,
  setGunTarget,
  setClock,
  bumpKill,
  registerTurrets,
  registerRoster,
  registerSquads,
  registerForceStrength,
  registerEnemyUnitIntel,
  setSelectedSquad,
  logOrder,
  orderReceipt,
  resetSceneUI,
  setSiegeAim,
  setSiegeAimArmed,
  setSquadHoldPosition,
  stampSquadHoldOnArrival,
  setSquadFireMode,
  setSquadCover,
  squadCoverOf,
  setSquadFollow,
  setSquadWeaponsHold,
  pushVoiceReceipt,
  setVoiceSuggestions,
  isWakeOrder,
  squadStanceOf,
  setZoomLevel,
  recenterMap,
  BATTLE_SPEED_MUL,
  // squad command (owner 2026-10-12): scout intel, move-armed taps, radar destinations
  setScoutIntel,
  setMoveArmedFor,
  takePendingMoveDest,
  setRadarBig,
  // command-ship cockpit (owner 2026-10-12): bridge crew registration
  registerCrew,
  registerEscort,
  type CrewMember,
  type EnemyUnitIntel,
} from "../../game/war/battle-scene-ui-store";
import {
  buildEnemyIntel,
  DEMO_ENEMY_INTEL,
} from "../../game/war/squad-command";
import {
  buildSquads,
  enemyLineY,
  hasAllSeeingEye,
  hasLongeyeCover,
  isBehindLines,
  isDrivable,
  commitJumpDrop,
  isCommitted,
  sectorLabel,
  judgeJumpDrop,
  judgeMoveOrder,
  lineWardenCount,
  destLabel,
  ORDER_DELAY_S,
  releaseStagingSquad,
  squadEyeCount,
  stampOrder,
  stepOffUnits,
  vecShort,
} from "../../game/war/scene-orders";
import {
  commsFor,
  dismissBubble,
  pushBubble,
  REPORT_ARROW_LEN,
  watchShouldReport,
  type CommsBubble,
  type CommsEventKind,
  type MoveWatch,
  type WatchUnit,
} from "../../game/war/battle-comms";
import { separateLiveUnits } from "../../game/war/unit-separation";
import {
  freshHollerLedger,
  pickHoller,
  recordHoller,
  type HollerLedger,
  type SquadAttrition,
} from "../../game/war/response-holler";
import { voiceEngine } from "../../game/voice/voice-engine";
import { voiceDirectionFor } from "../../game/voice/voice-direction";
import { battleSfx } from "../../game/war/battle-sfx";
import {
  VOICE_DEFAULT_PACES,
  type VoiceDir,
} from "../../game/war/voice-command";
import { loadCommandBook, parseCommandLine } from "../../game/war/command-book";
import { loadCommandFloor } from "../../game/war/command-pool";
import { refreshCommandFloor } from "../../game/war/command-pool-client";
import { extractBattleQualifier, routeParsedOrders } from "../../game/war/comms-router";
import {
  answerPendingQuestion,
  consumeStandingOrders,
  postQuestion,
  registerSceneDispatcher,
  resolveHeldExecution,
  routableBattles,
} from "../../game/war/comms-router-store";
import { postToCovenantChannel, sendChatMessage } from "../../game/chat/chat-store";
import { buildReinforceBody } from "../../game/chat/reinforce-call";
import {
  BREAKTHROUGH_DEPTH,
  CASUALTY_BONUS_S,
  CHARGE_LANE_HALF_WIDTH,
  casualtyBonusMult,
  combatantOf,
  engagementRangeWorld,
  resolveCharge,
} from "../../game/war/charge";
import {
  dreamDefenseDivisor,
  dreamHealthScale,
  dreamLedgerAmount,
  dreamSpeedMul,
} from "../../game/war/dream-squad";
import {
  aegisAbsorb,
  aegisEntryPool,
  rankAttackMul,
  rankDefenseDivisor,
  rankHealthScale,
  rankShieldMul,
  rankSpeedMul,
} from "../../game/war/troop-xp";
import {
  applySoak,
  bulwarkArmorDivisor,
  bulwarkSoakAtEntry,
  isWarmonger,
  livingWallFor,
  reaverIgnoresAegis,
  siegeFalloffFor,
  wardenRegenTick,
} from "../../game/war/capstones";
import {
  routeCommsLine,
  routeCommsOverhear,
  type CommsCtx,
  type CommsHost,
  type CommsRouteResult,
} from "../../game/comms";
import { applyCommsResult, makeCommsCtx } from "../comms-host";
import { commsChannelSnapshot, touchCommsChannel } from "../../game/comms-store";
import { useLang } from "../i18n/I18n";
import { VoiceConsole } from "./VoiceConsole";
// FRAME-TIME TELEMETRY (Phase 2, slice 14, spec §9): the battle frame loop
// feeds the rolling-window sampler AUTO's rung decisions are driven from.
import { recordFrameTime } from "../../game/graphics-quality-telemetry";
import { renderScale } from "../../game/graphics-quality";
// Seamless-world camera-origin model (Phase 2, slice 7): the renderer gains
// a camera origin + tile offset; world units are the engine's, unchanged.
import {
  audioBandFor,
  bandForContinuumScale,
  detailForBand,
  MANEUVER_MARGIN,
  screenToWorld,
  softClampX,
  softClampY,
  worldToScreen,
  type BattleCamera,
} from "../../game/war/battle-camera";
// Playbook formation type (the result sheet's "Save in war room" draft).
import {
  formationFromBattle,
  type BattleFormationSquad,
  type BattleFormationUnit,
} from "../../game/war/playbook";
import {
  storeReplay,
  markReplaySaved,
  getReplay,
  compactReplay,
  retentionForBattle,
  defaultBattleName,
  PENDING_REPLAY_TTL_MS,
  type BattleReplay,
  type ReplayFrame,
  type ReplayEvent,
} from "../../game/war/battle-replays";
import { BattleReplayViewer } from "./BattleReplayViewer";
// Troop tiers are real (owner 2026-10-05): a T4 genuinely out-hits and
// out-lasts a T1 — the same power curve the war engine prices forces at.
import { tierPowerMult, troopRangeM, weaponKindFor } from "../../game/war/troops";
// THE FIELDS IN REAL TIME (owner, Nov 3 2026): the EMP + Graviton fields
// the beachhead judge resolves per-fight, applied continuously here —
// the shared math lives in war/field-effects.ts and reads the judge's
// own constants; this scene only converts positions at its edge.
import {
  empDealtMul,
  empDealtMulForKind,
  fieldStateAt,
  tornDivisor,
  tornShieldMax,
  turretWeaponKindFor,
  type FieldEmitter,
} from "../../game/war/field-effects";
import {
  subscribeWindows,
  windowSnapshot,
  windowServerSnapshot,
  openWindow,
  closeWindow,
  closeBattleWindows,
  closeOtherBattleWindows,
} from "../../game/windows/window-store";
import {
  createDoubleTapTracker,
  isBrowserChord,
  isTypingTarget,
  overlayDialogStands,
  pressTestId,
} from "../../game/keyboard";
import {
  registerBattleReport,
  unregisterBattleReport,
  type BattleReportSaveArgs,
} from "../../game/war/battle-report-host";
import type { ManeuverVector } from "../../game/war/war-types";
import { Fx } from "./effects";
// POV phase 2 (owner 2026-10-12): TRUE perspective projection for the
// command-ship view — a pinhole camera at 140ft (GROUND STANDARD,
// owner verdict 2026-11-01), not a squashed map.
import {
  clampPovPan,
  createPovCamera,
  groundEllipse,
  horizonY,
  POV_DEFAULTS,
  POV_HOVER_UNITS,
  POV_MAX_DEPTH,
  POV_ORBIT_AZ_PER_PX,
  povOrbitCenter,
  povOrbitDrag,
  povOrbitHeight,
  povOrbitReach,
  povOrbitShip,
  povVfovForZoom,
  projectPoint,
  unprojectToGround,
  wrapPovAngle,
} from "../../game/war/pov-projection";
// Per-race directional unit sprites (owner 2026-10-12): {race}/{kind}-{dir}
// art chosen by each unit's heading vs the viewer, with hysteresis and a
// fallback chain down to the shared skins (game/war/unit-sprites.ts).
import {
  facingFor,
  nextFacing,
  raceSpriteKey,
  resolveSprite,
  spritePath,
  type Facing,
  type SpriteDir,
} from "../../game/war/unit-sprites";
// SEAMLESS-WORLD §9 (slice 9): the rendered explosion/dust draw paths.
import {
  drawBloom,
  drawDebrisChunks,
  drawEmbers,
  drawExplosionBody,
  drawExplosionBodyAt,
  drawGlowAt,
  explosionBrightT,
  explosionRadiusAt,
  drawScorch,
  drawScorchAt,
  drawShockwave,
  drawShell,
  drawSmokePuff,
  drawSpark,
  drawTracerBeam,
  drawTracerSlug,
  drawVolDust,
} from "../../game/war/rendered-fx";
import {
  clearRadarFeed,
  pushRadarFrame,
  radarFeed,
  radarPing,
} from "../../game/war/battle-radar-feed";
// SEAMLESS-WORLD §8 (slice 13): quality-gated terrain detail overlays.
import {
  createOverlaySpec,
  drawTerrainOverlays,
  overlayVisibleAtZoom,
} from "../../game/world/terrain-overlays";
import { ToggleSwitch } from "./ToggleSwitch";
import { BattleHud } from "./BattleHud";
import { CockpitFrame } from "./CockpitFrame";
import { BattleClock } from "./BattleClock";
import { BattleCommsPanel } from "./BattleSideRail";
import { SceneHeader } from "../SceneHeader";

const ART = "/art/battle/units";
const UNIT_ART: Record<string, string> = {
  bulwark: `${ART}/bulwark.webp`,
  reaver: `${ART}/reaver.webp`,
  longeye: `${ART}/longeye.webp`,
  thunder: `${ART}/thunder.webp`,
  warden: `${ART}/warden.webp`,
  dropship: `${ART}/dropship.webp`,
  turret: `${ART}/turret.webp`,
};

// ---------------------------------------------------------------------
// TURRET SKINS (owner 2026-10-31: the approved paintings are the
// standard — "they look like what they do on the sketch"). A battle
// turret wears ITS OWN kind's approved cutout — the same clean-alpha
// sprite the satellite map draws — resolved through sceneTurretKind,
// so a turret whose scene predates kind-stamping still gets a
// deterministic, side-appropriate face. Lazy-loaded per kind, cached
// for the session; until a kind's cutout lands, the race/generic art
// below stands in (the satellite map's own seam, mirrored).
// ---------------------------------------------------------------------
const turretKindImages = new Map<TurretKind, HTMLImageElement>();
const turretKindReady = new Set<TurretKind>();
function turretKindImage(kind: TurretKind): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = turretKindImages.get(kind);
  if (!img) {
    img = new Image();
    img.onload = () => { turretKindReady.add(kind); };
    img.src = turretSpriteUrl(kind);
    turretKindImages.set(kind, img);
  }
  return turretKindReady.has(kind) ? img : null;
}
// TURRET WRECKS (owner 2026-10-31: "I want to see a wrecked one so I
// know that it's actually wrecked"). A turret whose hp01 hits 0 is
// DESTROYED — the renderers below draw its own kind's wreck cutout
// (turret-art.ts TURRET_WRECK_SPRITES) and the hulk PERSISTS on the
// field for the rest of the fight: it never vanishes, never fires,
// and is never a target again (every fire/target loop already skips
// hp01 <= 0). Until a kind's wreck cutout lands, its intact cutout
// stands in darkened (the draw passes dim it), so a death always
// reads — the face just sharpens once the ruin art arrives.
const turretWreckImages = new Map<TurretKind, HTMLImageElement>();
const turretWreckReady = new Set<TurretKind>();
function turretWreckImage(kind: TurretKind): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = turretWreckImages.get(kind);
  if (!img) {
    img = new Image();
    img.onload = () => { turretWreckReady.add(kind); };
    img.src = turretWreckSpriteUrl(kind);
    turretWreckImages.set(kind, img);
  }
  return turretWreckReady.has(kind) ? img : null;
}
// (ground-arid.webp — the X-of-crossed-tracks tile — is GONE from the
// scene entirely: the tactical map's bake replaced it top-down, and the
// POV strips now sample that same bake. Nothing in here tiles it.)

// ---------------------------------------------------------------------
// THE FIELD BAKE (owner 2026-10-25: the repeated ground "just doesn't
// look like real terrain" — REJECTED). The old tactical ground was ONE
// square of art whose picture is a giant X of crossed tire tracks,
// repeated as a pattern fill: every repeat stamped the same crossing,
// and the whole field read as a diamond lattice. The ground is now
// baked ONCE over the whole field and drawn exactly once — one
// photographic plate of natural arid ground (no roads, no tracks, no
// geometry), married to seeded scrub, rock, ash drifts and worn paths
// that wander and fade. Nothing tiles, at any zoom, because nothing
// repeats. The bake is a pure function of a fixed seed, so the ground
// is the same place on every visit, for every commander.
// ---------------------------------------------------------------------
const GROUND_FIELD_ART = `${ART}/ground-field-plate.webp`;
/** Bake geometry: world [-0.7, 2.2]² — the 1.5 field, the maneuver
 *  margin (0.5) and the pan pad fit inside with room to spare. */
const GROUND_BAKE = { min: -0.7, span: 2.9, size: 2560 };

let fieldPlateImg: HTMLImageElement | null = null;
let fieldPlateReady = false;
let groundBakeCache: { canvas: HTMLCanvasElement; art: boolean } | null = null;

/** Kick the plate load once; when it lands, the next bake rebuilds
 *  with the photograph in it (the render loop repaints every frame). */
function ensureFieldPlate(): void {
  if (fieldPlateImg || typeof Image === "undefined") return;
  const img = new Image();
  img.onload = () => {
    fieldPlateReady = true;
    groundBakeCache = null;
  };
  img.onerror = () => {
    fieldPlateImg = null;
  };
  img.src = GROUND_FIELD_ART;
  fieldPlateImg = img;
}

function buildGroundBake(): HTMLCanvasElement {
  ensureFieldPlate();
  const art = fieldPlateReady && fieldPlateImg ? fieldPlateImg : null;
  if (groundBakeCache && groundBakeCache.art === !!art) return groundBakeCache.canvas;
  const { min, span, size } = GROUND_BAKE;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const b = canvas.getContext("2d")!;
  const ppw = size / span;
  const bx = (wx: number) => (wx - min) * ppw;
  const by = (wy: number) => (wy - min) * ppw;
  const rand = mulberry32(0x9e3779);

  // Base tone (also the pre-art fallback): warm dust darkening south.
  const base = b.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, "#6f6046");
  base.addColorStop(0.55, "#63543c");
  base.addColorStop(1, "#4c4130");
  b.fillStyle = base;
  b.fillRect(0, 0, size, size);

  // The photograph — drawn ONCE over the whole field, never tiled.
  if (art) {
    b.globalAlpha = 0.97;
    b.drawImage(art, 0, 0, size, size);
    b.globalAlpha = 1;
  }

  // Large tonal weather — huge soft blotches so no acre of the field
  // holds one flat tone.
  for (let k = 0; k < 9; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = (0.22 + rand() * 0.3) * size;
    const dark = rand() > 0.45;
    const g = b.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, dark ? "rgba(38,30,20,0.10)" : "rgba(216,196,150,0.08)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    b.fillStyle = g;
    b.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Ash drifts — pale, elongated, soft as breath; they lie where the
  // wind left them, never in rows.
  for (let k = 0; k < 46; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = (0.03 + rand() * 0.09) * ppw;
    const ry = rx * (0.35 + rand() * 0.3);
    const rot = rand() * Math.PI;
    const g = b.createRadialGradient(0, 0, 0, 0, 0, rx);
    const a = 0.05 + rand() * 0.08;
    g.addColorStop(0, `rgba(208,200,180,${a})`);
    g.addColorStop(1, "rgba(208,200,180,0)");
    b.save();
    b.translate(cx, cy);
    b.rotate(rot);
    b.scale(1, ry / rx);
    b.fillStyle = g;
    b.fillRect(-rx, -rx, rx * 2, rx * 2);
    b.restore();
  }

  // Dust pans — broad light flats, quieter than the drifts.
  for (let k = 0; k < 22; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = (0.05 + rand() * 0.11) * ppw;
    const g = b.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(226,206,164,${0.04 + rand() * 0.05})`);
    g.addColorStop(1, "rgba(226,206,164,0)");
    b.fillStyle = g;
    b.beginPath();
    b.arc(cx, cy, r, 0, Math.PI * 2);
    b.fill();
  }

  // Worn paths — the ground remembers feet and wheels, but a path
  // WANDERS: a random-walk heading, never a straight line, swelling
  // in and fading out along its length. Three of them, independent
  // seeds, crossing nowhere in particular.
  const wornPath = (seed: number) => {
    const r = mulberry32(seed);
    let x = -0.55 + r() * 0.5;
    let y = r() * 2.9 - 0.7;
    let heading = r() * 0.9 - 0.45; // generally eastward, loosely
    const pts: [number, number][] = [[bx(x), by(y)]];
    for (let step = 0; step < 7; step++) {
      heading += (r() - 0.5) * 0.85;
      x += Math.cos(heading) * 0.42;
      y += Math.sin(heading) * 0.42;
      pts.push([bx(x), by(y)]);
    }
    // Smooth the walk into a curve of samples.
    const samples: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[Math.max(0, i - 1)];
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const [x3, y3] = pts[Math.min(pts.length - 1, i + 2)];
      for (let t = 0; t < 1; t += 0.1) {
        const tt = t * t;
        const ttt = tt * t;
        samples.push([
          0.5 * (2 * x1 + (-x0 + x2) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * tt + (-x0 + 3 * x1 - 3 * x2 + x3) * ttt),
          0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * tt + (-y0 + 3 * y1 - 3 * y2 + y3) * ttt),
        ]);
      }
    }
    samples.push(pts[pts.length - 1]);
    // Two passes — a pale worn bed, then the darker driven heart —
    // each segment fading in and out along the path's life.
    for (const [wMul, style] of [
      [1, "rgba(198,180,142,0.13)"],
      [0.42, "rgba(38,30,20,0.10)"],
    ] as const) {
      b.lineCap = "round";
      for (let i = 1; i < samples.length; i++) {
        const t = i / (samples.length - 1);
        const fade = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.7);
        b.globalAlpha = fade;
        b.strokeStyle = style;
        b.lineWidth = 0.016 * ppw * wMul * (0.75 + 0.25 * Math.sin(Math.PI * t));
        b.beginPath();
        b.moveTo(samples[i - 1][0], samples[i - 1][1]);
        b.lineTo(samples[i][0], samples[i][1]);
        b.stroke();
      }
      b.globalAlpha = 1;
    }
  };
  wornPath(0x9a711);
  wornPath(0x9a722);
  wornPath(0x9a733);

  // Scrub — thickets first (clustered hearts), then lone bushes.
  // Each tuft: a small dark olive knot with a sun-side fleck.
  const tuft = (cx: number, cy: number, r: number) => {
    const tones = ["#4a4526", "#59522e", "#3d3a22", "#66592f"];
    b.fillStyle = tones[Math.floor(rand() * tones.length)];
    b.beginPath();
    b.ellipse(cx, cy, r, r * (0.6 + rand() * 0.3), rand() * Math.PI, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = "rgba(190,170,110,0.20)";
    b.beginPath();
    b.ellipse(cx - r * 0.25, cy - r * 0.3, r * 0.45, r * 0.25, 0, 0, Math.PI * 2);
    b.fill();
  };
  for (let k = 0; k < 30; k++) {
    const hx = rand() * size;
    const hy = rand() * size;
    const n = 14 + Math.floor(rand() * 26);
    for (let d = 0; d < n; d++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.pow(rand(), 1.6) * 0.075 * ppw;
      tuft(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.8, (0.004 + rand() * 0.008) * ppw);
    }
  }
  for (let k = 0; k < 700; k++) {
    tuft(rand() * size, rand() * size, (0.003 + rand() * 0.007) * ppw);
  }

  // Rock clusters — angular grey knots, shadow thrown south-east.
  for (let k = 0; k < 36; k++) {
    const hx = rand() * size;
    const hy = rand() * size;
    const n = 4 + Math.floor(rand() * 6);
    b.fillStyle = "rgba(20,16,12,0.18)";
    b.beginPath();
    b.ellipse(hx + 4, hy + 5, 0.02 * ppw, 0.013 * ppw, 0, 0, Math.PI * 2);
    b.fill();
    for (let d = 0; d < n; d++) {
      const cx = hx + (rand() - 0.5) * 0.035 * ppw;
      const cy = hy + (rand() - 0.5) * 0.035 * ppw;
      const r = (0.004 + rand() * 0.009) * ppw;
      const sides = 5 + Math.floor(rand() * 3);
      const rot = rand() * Math.PI;
      b.fillStyle = ["#8a8378", "#767065", "#98917f"][Math.floor(rand() * 3)];
      b.beginPath();
      for (let v = 0; v < sides; v++) {
        const a = rot + (v / sides) * Math.PI * 2;
        const vr = r * (0.7 + rand() * 0.5);
        if (v === 0) b.moveTo(cx + Math.cos(a) * vr, cy + Math.sin(a) * vr);
        else b.lineTo(cx + Math.cos(a) * vr, cy + Math.sin(a) * vr);
      }
      b.closePath();
      b.fill();
    }
  }

  // Old scorch — soft burns under today's war, kept quiet (the live
  // overlays carry the fresh fire).
  for (let k = 0; k < 16; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = (0.02 + rand() * 0.05) * ppw;
    const g = b.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(10,8,6,${0.10 + rand() * 0.08})`);
    g.addColorStop(1, "rgba(10,8,6,0)");
    b.fillStyle = g;
    b.beginPath();
    b.arc(cx, cy, r, 0, Math.PI * 2);
    b.fill();
  }

  // Micro-grain — a whisper of grit so close zooms resolve texture
  // instead of blur.
  for (let k = 0; k < 9000; k++) {
    b.fillStyle = rand() > 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,244,214,0.045)";
    b.fillRect(rand() * size, rand() * size, 1.6, 1.6);
  }

  // Edge melt — the bake's rim fades into the surround tone so the
  // world has no hard frame line where the photograph ends.
  const rim = Math.round(size * 0.07);
  const edge = (horizontal: boolean, atStart: boolean) => {
    const g = horizontal
      ? b.createLinearGradient(0, atStart ? 0 : size, 0, atStart ? rim : size - rim)
      : b.createLinearGradient(atStart ? 0 : size, 0, atStart ? rim : size - rim, 0);
    g.addColorStop(0, "rgba(56,48,36,0.9)");
    g.addColorStop(1, "rgba(56,48,36,0)");
    b.fillStyle = g;
    if (horizontal) b.fillRect(0, atStart ? 0 : size - rim, size, rim);
    else b.fillRect(atStart ? 0 : size - rim, 0, rim, size);
  };
  edge(true, true);
  edge(true, false);
  edge(false, true);
  edge(false, false);

  groundBakeCache = { canvas, art: !!art };
  return canvas;
}

// Near-field silhouettes for the ground camera: dark blurred tufts along the
// bottom of the frame plus drifting dust motes. They slide against the camera
// anchor (near field moves faster) — that's what sells "down in the dirt"
// instead of "magnifying glass". Deterministic per tuft, positioned in
// screen space each frame.
const TUFTS = (() => {
  const rnd = mulberry32(4242);
  return Array.from({ length: 18 }, () => ({
    x: rnd(),
    y: 0.8 + rnd() * 0.25,
    s: 16 + rnd() * 52,
    depth: 0.4 + rnd() * 0.6,
    mote: rnd() < 0.3,
  }));
})();

interface CameraRig {
  zoom: number;
  ax: number;
  ay: number;
  /** vertical squash — the low grazing angle, not just a magnifier */
  ysq: number;
  /** screen-space focus height (0.5 = centered; ground sits lower) */
  fy: number;
  /** anchor when ground mode engaged — parallax reference */
  gx: number;
  gy: number;
  wasGround: boolean;
  /** user pan anchor (tactical) — drag scrolls the map, eased like the rest */
  uax: number;
  uay: number;
  /** user pan offset (ground) — added to the follow-cam anchor, clamped */
  pox: number;
  poy: number;
  /** last mapNonce seen — bump it (double-tap / Recenter) to reset pan+zoom */
  reNonce: number;
}

const CAM_HOME: CameraRig = { zoom: 1, ax: WORLD_CX, ay: WORLD_CY, ysq: 1, fy: 0.5, gx: WORLD_CX, gy: WORLD_CY, wasGround: false, uax: WORLD_CX, uay: WORLD_CY, pox: 0, poy: 0, reNonce: 0 };

// Zoom bounds. Tactical roams the full field (fit zoom frames all 1.5×1.5);
// ground keeps it sensible so the follow-cam still reads.
// TELESCOPE (owner 2026-11-10): the tactical pull-back goes BELOW the
// fit — zoomLevel 0.4 frames the field at 2.5× margin, the whole
// beachhead line and the country around it, without moving the anchor
// or tilting anything: a map zoom, not a descent. (At the fit zoom the
// ui-store clamps the same value; only zoomBy's own floor differs, so
// the store floor is untouched and the low cams never see this.)
/** RETURN FIRE window (owner 2026-11-11, pencil): a squad on the
 *  "return" discipline may answer fire for this many seconds after it
 *  was last fired upon. Hans's ears/eyes grade the number later. */
const RETURN_FIRE_WINDOW_S = 6;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const GROUND_ZOOM_MAX = 1.6;
/** Command-ship POV zoom cap — the hover sits higher than the ground cam,
 *  so the commander may pull a little wider before the rig refuses. */
const COMMAND_ZOOM_MAX = 2.4;
// The frame may roam a padded battlefield, never void.
const FIELD_PAD = 0.12;

/** Clamp a pan anchor so the visible window stays on the battlefield. */
function clampAnchor(ax: number, half: number, size: number, center: number): number {
  const lo = -FIELD_PAD + half;
  const hi = size + FIELD_PAD - half;
  if (lo >= hi) return center;
  return Math.max(lo, Math.min(hi, ax));
}

/** The TACTICAL field — the ground a commander actually fights over: the
 *  deployment zone PLUS the maneuver margin on every side (orders may
 *  land anywhere in softClamp range, so the flanks live out there).
 *  The tactical pan clamp runs against THIS field, not the deployment
 *  zone alone (owner 2026-10-24: "fully zoomed out I can't even move
 *  back and forth — like there's nothing there"). At the default
 *  framing the visible window is exactly the deployment zone; clamped
 *  to the zone, the anchor pinned to center and every drag was dead.
 *  Clamped to the field, a drag moves from the first pixel at any zoom
 *  where anything is off-screen, and only pins when the WHOLE field is
 *  genuinely in view. */
const FIELD_LO = -MANEUVER_MARGIN;
const FIELD_HI_X = WORLD_W + MANEUVER_MARGIN;
const FIELD_HI_Y = WORLD_H + MANEUVER_MARGIN;

/** Clamp a tactical pan anchor to the field bounds [FIELD_LO, hiBound]. */
function clampFieldAnchor(ax: number, half: number, hiBound: number): number {
  const lo = FIELD_LO - FIELD_PAD + half;
  const hi = hiBound + FIELD_PAD - half;
  if (lo >= hi) return WORLD_CX;
  return Math.max(lo, Math.min(hi, ax));
}

/** CameraRig → the shared camera-origin frame (slice 7). The tile offset
 *  is zero until tile streaming rebases it — the transform is identical
 *  to the inline math it replaces, so this is a pure wiring change. */
function rigCamera(rig: CameraRig): BattleCamera {
  return { ox: rig.ax, oy: rig.ay, zoom: rig.zoom, ysq: rig.ysq, fy: rig.fy, tileX: 0, tileY: 0 };
}

// Friend/foe identity (owner 2026-10-05): friendlies read blue-green,
// enemies read red — unit rings, staging markers, turret fallback, HP pips.
const SIDE_COLOR: Record<string, string> = { attacker: "#34d399", defender: "#ef4444" };
const SIDE_DIM: Record<string, string> = { attacker: "#065f46", defender: "#7f1d1d" };

interface Props {
  scene: SceneBattle;
  /** Live casualty counts from battleMoment — drives unit deaths when present. */
  liveCasualties?: { attacker: number; defender: number } | null;
  /**
   * "embedded" (default): the panel layout used inside tabs — header, canvas,
   * control deck, footer. "fullscreen": the canvas fills the viewport
   * edge-to-edge behind a slim header overlay; the controls live in the
   * floating glass window instead of a deck (owner 2026-10-05).
   */
  variant?: "embedded" | "fullscreen";
  /** fullscreen only: back out to wherever the scene was opened from */
  onClose?: () => void;
  /** embedded only: the parent jumps this battle to the fullscreen scene
      (owner 2026-10-11 — Hans's fullscreen toggle). Absent = no toggle. */
  onRequestFullscreen?: () => void;
  /**
   * Called with the named formation draft when the commander taps
   * "Save formation" on the result sheet (owner 2026-10-11). The draft
   * captures the battle's own squads, composition, and starting positions
   * — works for ANY battle, not just deployed formations.
   */
  onSaveFormation?: (draft: {
    name: string;
    playId: string;
    loads: import("../../game/war/playbook").SlotLoads;
    slotMeta?: import("../../game/war/playbook").SavedFormation["slotMeta"];
    replayId?: string;
  }) => void;
  /**
   * Called with the named doctrine draft when the commander saves the
   * battle as an alliance doctrine (owner 2026-10-11). The parent posts
   * it to the alliance library (allianceSaveDoctrineFn). Absent = no
   * alliance context, the doctrine option is hidden.
   */
  onSaveDoctrine?: (draft: {
    name: string;
    playId: string;
    loads: import("../../game/war/playbook").SlotLoads;
    slotMeta?: import("../../game/war/playbook").SavedFormation["slotMeta"];
    replay?: import("../../game/war/battle-replays").CompactReplay;
    battleName: string;
    victor: "attacker" | "defender" | null;
    durationS: number;
    killsAttacker: number;
    killsDefender: number;
  }) => void;
  /**
   * Seamless-world continuum scale (the globe's z axis) when this scene is
   * embedded in the world. Drives the Z3-overview LOD (shapes vs models)
   * and the battle-bus audio LOD. Null/undefined = standalone scene:
   * Z4 ground detail + full audio, exactly today's behavior.
   */
  continuumScale?: number | null;
  /**
   * The player's heroes riding the command ship (owner 2026-10-12): the
   * cockpit's bridge crew — the appointed one stands as adjutant, the rest
   * at their stations. Absent = no heroes aboard; the squad leads stand
   * the watch in the cockpit instead.
   */
  crew?: CrewMember[];
  /**
   * The helm ESCORT (owner 2026-10-22, game/escort.ts): the hero
   * assigned to the helm field, resolved by the host from colony state
   * (escortHelmView). While AUTO drives, they hold the helm — the sim
   * rides their folded bends, the mode pill names them, and the voice
   * handover ("turning the helm over to you") answers to their name.
   * Absent/null = nobody holds the post.
   */
  escort?: import("../../game/escort").EscortHelmView | null;
  /**
   * MODIFIER LINES (Nov 21 2026, game/modifiers.ts): the standing
   * squads' fitted lines, resolved by the host from colony state
   * (squadModifierTable) — per vector, the damage / speed / regen
   * bends the sim prices for the commander's own units. Absent =
   * no lines fitted, every squad unbent.
   */
  squadModifiers?: Record<string, import("../../game/modifiers").SquadModifierFx> | null;
  /**
   * COMMS (owner 2026-10-22, game/comms.ts): the colony's comms host —
   * a fresh snapshot of the state the fields' Escorts answer from,
   * plus the real doors comms executions fire through (the Lab's
   * research door, the time-token speed-up door), built by the parent
   * from colony state (components/comms-host.ts). Absent = the
   * channel runs on the empty snapshot: no roster to hail (fail
   * closed), and field questions meet the honest empty-post answer.
   */
  commsHost?: CommsHost | null;
  /**
   * The two sides' races (owner 2026-10-12): selects the per-race
   * directional sprite sets ({race}/{kind}-{dir}.webp). Null/absent =
   * shared art only, exactly the pre-race behavior. Sprite race keys are
   * plain strings — a race with art but no host passing it yet (e.g.
   * "unbound") simply never gets requested.
   */
  attackerRace?: string | null;
  defenderRace?: string | null;
}

interface SpriteSet { [k: string]: HTMLImageElement | null }

function loadSprites(): SpriteSet {
  const set: SpriteSet = {};
  const mk = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  for (const [k, src] of Object.entries(UNIT_ART)) set[k] = mk(src);
  return set;
}

const VEC_LABEL: Record<ManeuverVector, string> = {
  MAIN: "Main", FLANK_LEFT: "Flank L", FLANK_RIGHT: "Flank R", REAR: "Rear", RESERVE: "Reserve",
};

/** Battle-clock stamp for reports/replays: T+02:34. */
function fmtClock(tS: number): string {
  const m = Math.floor(Math.max(0, tS) / 60);
  const s = Math.floor(Math.max(0, tS) % 60);
  return `T+${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Snapshot a battle's starting disposition for "Save formation" (owner
 * 2026-10-11, pure): the attacker's squads, each unit's kind/tier, vector,
 * entry, and STARTING position. The saved formation redeploys exactly this.
 */
function snapshotFormation(scene: SceneBattle): {
  squads: BattleFormationSquad[];
  units: BattleFormationUnit[];
} {
  const squads = buildSquads(scene.units)
    .filter((s) => isDrivable(s))
    .map((s) => ({ id: s.id, name: s.name }));
  const units: BattleFormationUnit[] = [];
  for (const u of scene.units) {
    if (u.side !== "attacker") continue;
    if (!(u.kind === "bulwark" || u.kind === "reaver" || u.kind === "longeye" || u.kind === "thunder" || u.kind === "warden")) continue;
    units.push({
      squadId: u.squadId,
      kind: u.kind,
      tier: u.tier,
      x: u.x,
      y: u.y,
      vector: u.vector,
      onCall: u.onCall,
    });
  }
  return { squads, units };
}

/** The keyboard map's mount claim: when two scenes stand at once (a
 *  demo over a tab), only the newest scene's keys answer. */
let kbSceneClaim = 0;

export function BattleScene({ scene: sceneProp, liveCasualties = null, variant = "embedded", onClose, onRequestFullscreen, onSaveFormation, onSaveDoctrine, continuumScale = null, crew, escort = null, squadModifiers = null, commsHost = null, attackerRace = null, defenderRace = null }: Props) {
  // THE PLAYER'S ADJUTANT (per-race postings, Nov 12 2026): his name
  // tags the adjutant comms and his greeting opens the guided drill —
  // the race's own hero, not a borrowed Draconian.
  const adjutant = usePlayerAdjutant();
  // FLOAT YIELD (owner law, Nov 2 2026): the battle owns the side
  // rail — the single home for battle controls — plus its minimap;
  // register as a control surface so standing floats yield here too.
  useRegisterControlSurface("battle");
  // Retry / re-challenge (owner 2026-10-11): the battle can restart on the
  // same field (retry — same seed) or as a fresh challenge (same forces,
  // new seed). `scene` below is the ACTIVE scene — every downstream read
  // uses it, so a retry is a full clean reset.
  const [activeScene, setActiveScene] = useState(sceneProp);
  const [battleRunId, setBattleRunId] = useState(0);
  const scene = activeScene;
  useEffect(() => {
    // Parent handed a new battle: adopt it.
    setActiveScene((cur) => (cur.id === sceneProp.id ? cur : sceneProp));
  }, [sceneProp]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sprites = useMemo(loadSprites, []);
  const fx = useMemo(() => new Fx(), []);

  // --- per-race directional sprites (owner 2026-10-12) --------------------
  // Lazily-populated store over the shared SpriteSet above (which stays
  // untouched as the fallback). Keyed `${race}|${kind}|${dir}`; a failed
  // load marks the key "dead" so the fallback chain settles on the best
  // art that exists instead of retrying a 404 every frame. Images load
  // async by nature — draws fall back until `complete && naturalWidth > 0`.
  const raceSpritesRef = useRef<Map<string, HTMLImageElement | "dead">>(new Map());
  // Race props mirrored into refs — the frame-loop effect re-runs only on
  // scene.id, so it reads races through these (same pattern as
  // continuumScaleRef below).
  const attackerRaceRef = useRef(attackerRace);
  attackerRaceRef.current = attackerRace;
  const defenderRaceRef = useRef(defenderRace);
  defenderRaceRef.current = defenderRace;
  const sideRace = (side: "attacker" | "defender"): string | null =>
    (side === "attacker" ? attackerRaceRef.current : defenderRaceRef.current) ?? null;
  const getRaceSprite = (race: string, kind: string, dir: SpriteDir): HTMLImageElement | null => {
    const key = raceSpriteKey(race, kind, dir);
    const hit = raceSpritesRef.current.get(key);
    if (hit === "dead") return null;
    if (hit) return hit;
    const img = new Image();
    img.onerror = () => {
      raceSpritesRef.current.set(key, "dead");
    };
    img.src = spritePath(race, kind, dir);
    raceSpritesRef.current.set(key, img);
    return img;
  };
  const imgReady = (img: HTMLImageElement | null | undefined): img is HTMLImageElement =>
    !!img && img.complete && img.naturalWidth > 0;
  // Availability predicate for the fallback chain. Asking after a race
  // sprite here is also what starts its lazy load.
  const spriteAvailable = (key: string): boolean => {
    if (key.startsWith("shared|")) return imgReady(sprites[key.slice("shared|".length)]);
    const [race, kind, dir] = key.split("|");
    if (!race || !kind || !dir) return false;
    return imgReady(getRaceSprite(race, kind, dir as SpriteDir));
  };
  const resolveUnitSprite = (
    race: string | null,
    kind: string,
    dir: SpriteDir,
  ): { img: HTMLImageElement; raceArt: boolean; dir: SpriteDir } | null => {
    const res = resolveSprite(spriteAvailable, race, kind, dir);
    if (!res) return null;
    if (res.raceArt) {
      const img = raceSpritesRef.current.get(res.key);
      return img && img !== "dead" ? { img, raceArt: true, dir: res.dir } : null;
    }
    const img = sprites[kind];
    return img ? { img, raceArt: false, dir: res.dir } : null;
  };
  // Preload both sides' directional sets when the races are known:
  // 2 races × 7 kinds × 3 dirs = 42 images max, plain lazy Image() loads.
  useEffect(() => {
    for (const race of [attackerRace, defenderRace]) {
      if (!race) continue;
      for (const kind of Object.keys(UNIT_ART)) {
        for (const dir of ["front", "back", "side"] as const) getRaceSprite(race, kind, dir);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attackerRace, defenderRace]);

  // --- heading tracking for directional sprites ---------------------------
  // prevPosRef: last frame's position per unit id (velocity source).
  // facingRef: per unit/turret id, the current heading (world atan2(dy,dx))
  // plus the hysteresis-kept facing bucket. Initial default heading:
  // attacker −π/2 (marching north), defender +π/2 (south).
  const prevPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const facingRef = useRef<Map<string, { heading: number; facing: Facing }>>(new Map());
  const facingEntry = (id: string, side: "attacker" | "defender") => {
    let e = facingRef.current.get(id);
    if (!e) {
      e = {
        heading: side === "attacker" ? -Math.PI / 2 : Math.PI / 2,
        facing: { dir: "front", flip: false, absRel: 0 },
      };
      facingRef.current.set(id, e);
    }
    return e;
  };
  // Once per frame, before drawing: units take their heading from their
  // velocity (a unit that barely moves keeps its last heading); turrets
  // take theirs from their aim.
  const updateFacings = () => {
    for (const u of unitsRef.current) {
      const entry = facingEntry(u.id, u.side);
      const prev = prevPosRef.current.get(u.id);
      if (prev) {
        const vx = u.x - prev.x;
        const vy = u.y - prev.y;
        if (Math.hypot(vx, vy) > 0.0005) entry.heading = Math.atan2(vy, vx);
      }
      prevPosRef.current.set(u.id, { x: u.x, y: u.y });
    }
    for (const tr of turretsRef.current) {
      // TURRET AIM FINDING: tr.aim is assigned in the sim step as
      // atan2(Y(target.y) − Y(tr.y), X(target.x) − X(tr.x)), where X/Y are
      // the world→canvas scalers X(x)=x·W(), Y(y)=y·H() — positive
      // multiples of world coords, and canvas y-down matches world
      // y-south — so tr.aim IS a world-frame atan2(dy, dx) heading,
      // usable directly as the turret's heading. (The map renderer's
      // rotate(aim + 0.75π) only compensates for the shared sprite's
      // barrel pointing ≈ −135° in source space.)
      facingEntry(tr.id, tr.side).heading = tr.aim;
    }
  };
  // The facing bucket for one viewer, hysteresis-kept across frames.
  // viewerAngle: direction from the unit TOWARD the viewer (world atan2);
  // screenRightAngle: the world direction that reads as screen-right.
  const facingForViewer = (
    id: string,
    side: "attacker" | "defender",
    viewerAngle: number,
    screenRightAngle: number,
  ): Facing => {
    const entry = facingEntry(id, side);
    const next = nextFacing(entry.facing, facingFor(entry.heading, viewerAngle, screenRightAngle));
    entry.facing = next;
    return next;
  };
  // SEAMLESS-WORLD §8 (slice 13): terrain detail overlays — the corruption
  // field recenters on the Chorus stronghold (north edge), not the map
  // center (spec §7). The spec is built once per battle at CINEMATIC
  // density; the draw call gates density per rung and visibility per zoom.
  const overlaySpec = useMemo(
    () =>
      createOverlaySpec({
        seed: (scene.seed ^ 0x51f7) >>> 0,
        worldW: WORLD_W,
        worldH: WORLD_H,
        strongholdX: WORLD_CX,
        strongholdY: WORLD_H,
        radius: 1.35,
      }),
    [scene.seed],
  );
  const fullscreen = variant === "fullscreen";
  // Ref mirror of the variant for the animation loop (avoids re-subscribing).
  const fullscreenRef = useRef(fullscreen);
  fullscreenRef.current = fullscreen;
  // Ref mirror of the exit, for the keyboard handler (Esc leaves the view).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Shared UI state: the canvas and the floating glass control window read
  // and write the same store (owner 2026-10-05).
  const ui = useSyncExternalStore(subscribeSceneUI, sceneUISnapshot, sceneUIServerSnapshot);
  // The player's language — the voice-command parser + receipts speak it.
  const lang = useLang();
  useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);

  // The squads window (owner 2026-10-11): Hans's squad buttons live in an
  // EVE window, not fixed chrome. Close it when the battle unmounts so no
  // stale squads float over other tabs.
  // POINT, DON'T OPEN (owner ruling 2026-11-05): the squads window is NOT
  // opened here anymore. It used to auto-open on mount, and a window is a
  // near-full-screen fixed layer (z 70+) standing over the whole scene —
  // it buried the header's EXIT from the battle's first frame on phone
  // sizes, so a new player "couldn't get out of it" (the only × on screen
  // closed the window, not the battle). The side rail's squads tab carries
  // a highlight until the player has opened the window once himself; the
  // PLAYER opens it. Show the door, never shove him through it.
  // BATTLE PINNING (owner doctrine 2026-10-14): the window is keyed to
  // THIS battle (scene.id). Mounting sweeps every other battle's set —
  // jumping battle to battle swaps the glass, never mixes it — and the
  // cleanup dumps this battle's whole set (all three kinds), not only
  // the squads window as before: the enemy-forces window used to outlive
  // every battle it was opened in.
  useEffect(() => {
    closeOtherBattleWindows(scene.id);
    return () => {
      closeBattleWindows(scene.id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  // EXIT BAND RESERVE (owner ruling 2026-11-05): while a fullscreen battle
  // stands, its header (scene name + battle clock + the ✕ Exit) owns a band
  // at the top of the viewport. Floating windows render above the scene
  // (z 70+), so the window stylesheet starts every window below this band
  // via --win-top-reserve — a window the PLAYER opens can never bury the
  // exit either. The height is measured from the real header element, not
  // guessed (the script follows the measured thing, owner's standing rule).
  const headerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!fullscreen) return;
    const rootEl = document.documentElement;
    const apply = () => {
      const h = headerRef.current?.offsetHeight ?? 0;
      if (h > 0) rootEl.style.setProperty("--win-top-reserve", `${h}px`);
    };
    apply();
    window.addEventListener("resize", apply);
    return () => {
      window.removeEventListener("resize", apply);
      rootEl.style.removeProperty("--win-top-reserve");
    };
  }, [fullscreen]);

  // GUIDED WAKE (owner 2026-11-05): in a guided scene the battle does
  // not start itself. Weapons-free still arrives on the doctrine clock,
  // but until the commander gives his first ACCEPTED order nobody fires,
  // engages, or maneuvers against him — the first shot of the drill is
  // his too, and a slow reader loses nothing for reading. The wake is
  // read off the orders log itself (the same record the school observes),
  // so a voice order wakes it exactly like a tapped one. Every other
  // scene is untouched: combat wakes at weapons-free, as always.
  // The predicate is isWakeOrder (ui-store): field reports land in this
  // log as accepted "comms" entries and must never wake it; every real
  // order door — move, drop, charge, cover, fire discipline — writes a
  // non-comms accepted entry. (Nov 10 2026: the charge door filed its
  // accepted charge as "comms" and the fire doors filed nothing, so a
  // weapons-free + charge opening never woke the drill and nobody
  // fired. The doors now kind their receipts honestly — see below.)
  const guidedWakeRef = useRef(false);
  useEffect(() => {
    if (!scene.guided) return;
    const check = () => {
      if (guidedWakeRef.current) return;
      const log = sceneUISnapshot().orderLog ?? [];
      if (log.some(isWakeOrder)) {
        guidedWakeRef.current = true;
      }
    };
    check();
    return subscribeSceneUI(check);
  }, [scene.guided]);

  // BATTLE GAUNTLET PROBE (owner 2026-10-14): the standing phone-size
  // rehearsal harness drives the REAL scene through CDP and reads state
  // through this handle — the scene UI store, the radar feed, the window
  // store, and the live unit list. Read-only by convention; the harness
  // acts through real taps, never through the probe. Published per scene
  // mount, removed on unmount.
  useEffect(() => {
    const w = window as unknown as { __unboundBattleProbe?: unknown };
    w.__unboundBattleProbe = {
      sceneId: scene.id,
      ui: () => sceneUISnapshot(),
      windows: () => windowSnapshot(),
      feed: () => radarFeed,
      units: () => unitsRef.current,
      // Camera transform (2026-10-25): the tactical anchor + zoom the
      // render loop is actually using — the pan proof reads the field's
      // transform through this, never by poking the rig.
      cam: () => {
        const c = camRef.current;
        return { ax: c.ax, ay: c.ay, zoom: c.zoom, ysq: c.ysq, fy: c.fy, uax: c.uax, uay: c.uay };
      },
      // FREE CAMERA proof surface (2026-11-02): the command ship's true
      // POV position and the player's pan target — the pan / hold-still
      // proofs read the ship through this, never by poking povRef.
      pov: () => {
        const pv = povRef.current;
        return { x: pv.cam.x, y: pv.cam.y, h: pv.cam.h, heading: pv.cam.heading, pitch: pv.cam.pitch, vfov: pv.cam.vfov, tx: pv.tx, ty: pv.ty, az: pv.az, el: pv.el, cx: pv.cx, cy: pv.cy };
      },
      // Audio depth proof surface (2026-10-24): the mix's listener and
      // the last spatialized one-shots as rendered — gain, cutoff, pan
      // per event. Read-only, like the rest of the probe.
      sfx: () => ({ listener: battleSfx.debugListener(), events: battleSfx.spatialEvents() }),
      // AUDIO PRIORITY proof surface (2026-11-11): the live comms-duck
      // factor the whole mix is folding right now (1 = full mix,
      // COMMS_DUCK_LEVEL while any mic listens or a voice room stands
      // joined). Read-only, like the rest of the probe.
      duck: () => commsDuckFactor(),
    };
    return () => {
      if ((w.__unboundBattleProbe as { sceneId?: string } | undefined)?.sceneId === scene.id) {
        delete w.__unboundBattleProbe;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  // Command-ship cockpit (owner 2026-10-12): the player's heroes ride the
  // ship as bridge crew. Registration is roster-keyed — the store keeps
  // the crew across scene resets (it's the player's, not the battle's).
  const crewKey = (crew ?? []).map((c) => `${c.id}:${c.name}`).join("|");
  useEffect(() => {
    if (crew) registerCrew(crew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crewKey]);

  // The helm ESCORT (owner 2026-10-22): the standing assignment rides
  // into the scene store alongside the crew — the sim, the mode pill
  // and the voice lane all read the holder from there. Registered on
  // every mount (null clears a stale holder from an earlier scene).
  const escortKey = escort ? `${escort.id}:${escort.name}:${escort.scale}` : "";
  useEffect(() => {
    registerEscort(escort ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escortKey]);

  // COMMS host (owner 2026-10-22): kept in a ref so the voice dispatch
  // always reads the FRESHEST colony snapshot the parent rendered —
  // a Go word must execute against the board as it stands now, not as
  // it stood when the readback was priced (comms.ts re-plans anyway;
  // this keeps the snapshot it re-plans from current).
  const commsHostRef = useRef<CommsHost | null>(commsHost);
  commsHostRef.current = commsHost;

  // MODIFIER LINES (modifiers.ts): the squads' fitted bends, kept in
  // a ref so the sim always prices the freshest fit the parent read.
  const squadFxRef = useRef<Record<string, import("../../game/modifiers").SquadModifierFx> | null>(squadModifiers);
  squadFxRef.current = squadModifiers;
  // The battle lane's pending refusal detail (Nov 10 2026): set by
  // dispatchBattleOrders when a line parses to no order, consumed by
  // dispatchVoiceCommand if comms doesn't claim the line either.
  const pendingVoiceRefusalRef = useRef<{ heardText: string; suggestions: string[] } | null>(null);

  // The fullscreen battle OPENS in the command-ship POV (owner 2026-10-12):
  // the commander watches from the hover, not the holomap. The deck's MAP
  // button flips to tactical; the Controls window keeps ground cam.
  useEffect(() => {
    if (fullscreen && sceneUISnapshot().cockpitOn) setCameraMode("command");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Working copy of units — the animation loop mutates this, never the model.
  const unitsRef = useRef<SceneUnit[]>([]);
  const turretsRef = useRef<SceneTurret[]>([]);
  // Speed-scaled sim clock (seconds) — the battle-speed toggle scales this,
  // not the wall clock, so SLOW actually gives a commander time to think.
  const simTRef = useRef(0);
  // Click-to-command visuals (canvas-local, not store state):
  //  - orderPing: the accepted order's dashed path + pulsing destination.
  //  - toast: the judge's refusal, shown on-canvas — never silent.
  const orderPingRef = useRef<{ x: number; y: number; fx: number; fy: number; born: number; atS: number } | null>(null);
  const toastRef = useRef<{ text: string; born: number } | null>(null);
  // Battle comms — field-report bubbles (owner 2026-10-06). Every report the
  // engine posts (movement alerts, scout results, chorus warnings, clock
  // milestones, phase changes, reserve status) lands as a bubble AND a log
  // entry; the bubble persists until the commander taps it (confirmed read).
  const [comms, setComms] = useState<CommsBubble[]>([]);
  const commsIdRef = useRef(1);
  // Resolution mirror for the DOM result overlay (the canvas draws the
  // banner; the overlay carries the "Save in war room" action).
  const [resolvedSide, setResolvedSide] = useState<"attacker" | "defender" | null>(null);

  // CONCLUSION DUMPS THE WINDOWS (owner 2026-10-14): when the battle
  // resolves, its windows retire with it — the result sheet is the only
  // battle surface left standing, with its EXIT. (Live report: the
  // battle ended and Controls/Enemy Forces/Squads were still up.) The
  // battle entity itself is untouched by this — only the glass goes.
  useEffect(() => {
    if (resolvedSide) closeBattleWindows(scene.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedSide]);
  // THE REPORT IS A WINDOW NOW (defect fix, Nov 19 2026): the fixed
  // end-of-battle sheet is gone — when the battle resolves, the scene
  // registers its report record and opens the "battle-report" window
  // (WindowHost renders it above the scene and its rail; the frame
  // drags, resizes, minimizes, closes, and its body scrolls). The
  // record carries the scene's own verbs (retry / re-challenge / save
  // / watch / exit) and mirrors; the window body owns the view state
  // the sheet used to keep here (actions/report/save, the save form).
  // The kind is deliberately NOT one of BATTLE_WINDOW_KINDS:
  // closeBattleWindows above retires the desk at this very moment,
  // and the report is the one surface that must survive it (owner
  // 2026-10-14: "the result sheet is the only battle surface left
  // standing"). This scene closes its report itself when the battle
  // leaves — unmount, retry, or re-challenge.
  useEffect(() => {
    if (!resolvedSide) return;
    registerBattleReport({
      battleId: scene.id,
      verdict: resolvedSide,
      attackerName: scene.attackerName,
      sceneName: scene.name,
      pvp: !!scene.pvp,
      durationS: () => simTRef.current,
      keyMoments: () => commsRef.current.filter((c) => c.critical),
      replayId: () => replayIdRef.current,
      replaySaved: () => replaySavedRef.current,
      canSaveFormation: !!(onSaveFormation || onSaveDoctrine),
      canSaveDoctrine: !!onSaveDoctrine,
      actions: {
        retry: () => retryBattle(),
        rechallenge: () => rechallengeBattle(),
        saveReplay: () => saveReplay(),
        watchReplay: () => {
          battleSfx.uiClick();
          setWatchingReplay(true);
        },
        saveFormation: (args) => saveFormationAction(args),
        exit: () => {
          battleSfx.uiClick();
          onClose?.();
        },
      },
    });
    openWindow("battle-report", {
      key: scene.id,
      titleFallback: "After-action report",
      props: { battleId: scene.id },
    });
    return () => {
      closeWindow(`battle-report::${scene.id}`);
      unregisterBattleReport(scene.id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedSide, scene.id]);
  const [replayId, setReplayId] = useState<string | null>(null);
  const [replaySaved, setReplaySaved] = useState(false);
  const [watchingReplay, setWatchingReplay] = useState(false);
  // Live mirrors for the report record's getters (registered once per
  // resolution; the getters must read the CURRENT values, not the
  // render that registered them).
  const replayIdRef = useRef<string | null>(null);
  replayIdRef.current = replayId;
  const replaySavedRef = useRef(false);
  replaySavedRef.current = replaySaved;
  /** Replay capture: 1Hz keyframes + sparse events, finalized at resolve. */
  const replayFramesRef = useRef<ReplayFrame[]>([]);
  const replayEventsRef = useRef<ReplayEvent[]>([]);
  const replayLastRef = useRef(0);
  const replayDoneRef = useRef(false);
  const replayStartRef = useRef(Date.now());
  /** The battle's starting disposition — what "Save formation" captures. */
  const formationSnapshotRef = useRef<{ squads: BattleFormationSquad[]; units: BattleFormationUnit[] }>({ squads: [], units: [] });
  /** comms mirror for the report's key moments + the replay record. */
  const commsRef = useRef<import("../../game/war/battle-comms").CommsBubble[]>([]);
  // Longeye movement-report state (canvas-local):
  //  - watches: enemy moves in flight, reported at ~50% of progress
  //    (see watchShouldReport in battle-comms).
  //  - arrowRef: the direction vector shown with the report (fixed length —
  //    it shows the moving squad + direction, never a perfect destination).
  //  - highlightRef: the reported squad's units, pulsed on the field.
  const watchesRef = useRef<MoveWatch[]>([]);
  const arrowRef = useRef<{ x: number; y: number; dx: number; dy: number; until: number } | null>(null);
  const highlightRef = useRef<{ units: WatchUnit[]; until: number } | null>(null);
  // Whether the scout revealed the Chorus disposition (gates defender
  // rendering + the grade in the header until the flyby completes).
  const [revealed, setRevealed] = useState(false);
  // Reserve-arrival comms, announced once per vector per battle.
  const reserveAnnouncedRef = useRef<Set<string>>(new Set());
  /** Last friendly-splash comms warning (sim-s) — throttles the naming. */
  const splashWarnAtRef = useRef(-99);
  // Trebuchet lob cycle per turret id (sim seconds) — the Trebuchet is
  // ARCING siege with the roster's slowest cycle (TURRETS cycleS); it
  // lobs a real shell on that cycle instead of beaming every pass.
  const trebuchetNextRef = useRef(new Map<string, number>());
  // Beam Turret holds (Nov 23 2026): turret id → the target its ray
  // is holding + the sim-second the hold began. The beam's packet
  // deepens on beachheads' beamRampFactor while the SAME target
  // holds; a new target (or a lost one) starts the ray cold.
  const beamHoldRef = useRef(new Map<string, { targetId: string; sinceS: number }>());
  // Cover-follow bookkeeping: coverer squad id → the last cover point
  // stamped + when. The sim re-stamps only when the covered squad has
  // actually moved on, so a covering squad settles instead of jittering.
  const coverFollowRef = useRef<Map<string, { x: number; y: number; atS: number }>>(new Map());
  // FOLLOW (owner 2026-11-11): per-squad pursuit re-stamp throttle,
  // riding the cover seam's shape.
  const followStampRef = useRef<Map<string, { x: number; y: number; atS: number }>>(new Map());
  // RETURN FIRE (owner 2026-11-11): squadId → sim-second it last took
  // direct fire. A squad on the "return" discipline answers only while
  // this stamp is fresh (RETURN_FIRE_WINDOW_S).
  const squadUnderFireRef = useRef<Map<string, number>>(new Map());
  // RESPONSE SQUADS — THE HOLLER (owner Nov 24 2026): the ledger of
  // who has called for help and when (response-holler.ts judges the
  // field against it — relative attrition, one voice at a time,
  // cooldowns). Checked on a half-second throttle, never per frame.
  const hollerLedgerRef = useRef<HollerLedger>(freshHollerLedger());
  const hollerCheckRef = useRef(0);
  // The separation law's world clamp (unit-separation.ts): figures
  // pushed apart stay on the field.
  const sepClamp = (p: { x: number; y: number }) => {
    p.x = clampWorldX(p.x);
    p.y = clampWorldY(p.y);
  };
  // CHARGE breach (owner 2026-10-22): the lane x of a broken charge's
  // gap in the enemy line. The gap is real while a friendly unit holds
  // the far side of it; follow-on forces moving in the lane may pass.
  const breachRef = useRef<{ x: number } | null>(null);
  // Threshold victory (demo): when a side loses >= DEMO_BREAK_FRAC of its
  // force, the field breaks — the other side holds it. Doctrine: casualty
  // thresholds, not mutual annihilation.
  const victorRef = useRef<"attacker" | "defender" | null>(null);
  // Last doctrine phase seen — phase transitions earn SFX stingers.
  const phaseRef = useRef<string | null>(null);
  // ATTRITION GOVERNOR (owner 2026-10-11): the reaction window is the metric.
  // A squad losing badly grinds down over 30-60s of visible losing — never
  // evaporates. Two levers:
  //  - ATTRITION_SCALE: every damage number in the scene is scaled by this.
  //  - SQUAD_DMG_CAP: max hp01 ONE squad can lose per 0.28s exchange tick,
  //    scaled by living strength (0.006 × alive). A full 20-unit squad can
  //    lose at most ~0.43 hp/s even under 3:1 focus — the wipe takes ≥45s.
  //    Even-odds fights deal under the cap naturally: slugging matches.
  const ATTRITION_SCALE = 0.6;
  const SQUAD_DMG_CAP_FRAC = 0.006;
  const SQUAD_DMG_CAP_MIN = 0.05;
  // Warden shields (owner 2026-10-11): coverage radius in world units,
  // shield max per covering Warden, and regen per sim-second while covered.
  const SHIELD_RADIUS = 0.2;
  const SHIELD_PER_WARDEN = 0.3;
  const SHIELD_MAX = 0.6;
  const SHIELD_REGEN = 0.035;
  // Siege (owner 2026-10-11): thunder guns lob shells — cooldown between
  // shots, and the per-shell damage before the governor. Blast radius and
  // falloff are meter-based (SIEGE_BLAST_R_M, siegeFalloff) — 20m of hurt
  // that doesn't discriminate between friend and foe.
  const SIEGE_COOLDOWN_S = 2.8;
  const SIEGE_SPLASH_R = SIEGE_BLAST_R_M / METERS_PER_WORLD_UNIT;
  const SIEGE_DMG = 0.5;
  // Per-frame damage ledger — every damage source accumulates here and is
  // flushed once per exchange tick through the governor (cap + shields).
  const dmgLedgerRef = useRef<
    Array<{ u: SceneUnit; amt: number; srcKind?: SceneUnitKind; srcWarmonger?: boolean }>
  >([]);
  // THE FIELDS (owner, Nov 3 2026): this frame's standing field emitters
  // (live EMP / Graviton turrets), rebuilt per frame beside the sfx
  // emitter block and read by every firing line — war/field-effects.ts
  // holds the math; positions ride in METERS (world × METERS_PER_WORLD_UNIT).
  const fieldEmittersRef = useRef<FieldEmitter[]>([]);
  // Engine-casualty throttle (owner 2026-10-11): live engine ticks match
  // visuals to engine casualties, but never burst-wipe — one engine kill
  // per side per ENGINE_KILL_GAP_S, and per squad per SQUAD_KILL_GAP_S.
  const engineKillAtRef = useRef<Record<string, number>>({ attacker: -99, defender: -99 });
  const squadKillAtRef = useRef<Map<string, number>>(new Map());
  const ENGINE_KILL_GAP_S = 2.0;
  const SQUAD_KILL_GAP_S = 6.0;
  // Initial squad headcounts — the SQUADS panel's casualty counts need the
  // ORIGINAL strength, not the shrinking living count.
  const squadTotalRef = useRef<Map<string, number>>(new Map());
  // Last squad alive-counts pushed to the store — the SQUADS panel refreshes
  // only when something actually died.
  const squadAliveRef = useRef<string>("");
  // Chorus doctrine (owner 2026-10-06): the survivor defends first, then
  // smells blood. Once the reserve commits, it stays committed. G5 hunts:
  // spoiling attacks + envelopment, once each.
  const counterRef = useRef(false);
  const counterAccRef = useRef(0);
  const spoilingRef = useRef(false);
  const envelopRef = useRef<{ FLANK_LEFT: boolean; FLANK_RIGHT: boolean }>({
    FLANK_LEFT: false,
    FLANK_RIGHT: false,
  });
  // Scout flyby (owner 2026-10-06): the approach-phase intel gamble.
  const scoutRef = useRef<ScoutStatus>("pending");
  // Pushed roster fn — re-run with defenders once the scout reveals them.
  const rosterPushRef = useRef<(includeDefenders: boolean) => void>(() => {});
  // Battle clock (owner 2026-10-06): reinforcement waves + expiry.
  const waveRef = useRef(0);
  const warn3Ref = useRef(false);
  const warn1Ref = useRef(false);
  const clockFailRef = useRef(false);
  // Camera rig — the mode lives in the shared store; zoom/anchor ease here
  // so flipping the toggle glides instead of cutting.
  const camRef = useRef<CameraRig>({ ...CAM_HOME });
  // POV phase 2: the true-perspective command-ship camera. FREE CAMERA
  // (owner ruling, Nov 2 2026 — stranger run #2: "I'm bound to the
  // troops… I can't move… everything's fixed"): the ship's position
  // belongs to the PLAYER. tx/ty are his pan target, written ONLY by
  // his drag-scroll, by the one-time opening seat, and by his own
  // Recenter — the frame loop never derives them from the sim: no
  // follow, no drift, no idle mover of any kind. Position is SNAPPED,
  // never eased: an ease tail is momentum by another name, and his word
  // is "not even swipe" — the view stops when his finger stops.
  // tHeading/tPitch (the old drag-look offsets) remain in the rig as
  // the fine look on top of the ORBIT state (az/el, below): the frame
  // loop eases the look to az + tHeading / el + tPitch.
  // povHits mirrors the last frame's projected sprite boxes so taps can
  // pick big near troops by their picture, not just their feet.
  const povRef = useRef({
    cam: createPovCamera(WORLD_CX, 1.3),
    tx: WORLD_CX,
    ty: 1.3,
    seatX: WORLD_CX,
    seatY: 1.3,
    seated: false,
    tHeading: 0,
    tPitch: 0,
    // THE ORBIT (owner 2026-11-12 — "that would actually be an X Y
    // and Z. Can I have that? Of course I can."): az/el are his swing
    // AROUND the ground point at his screen's center; cx/cy ARE that
    // point. The ship's position is derived from them every frame
    // (the hover loop below) — tx/ty hold the derived ship position
    // for the readers that have always read them (the probe, the pan
    // drag). Written ONLY by his orbit gesture, his pan (cx/cy via
    // the fence), the one-time opening seat, and his own Recenter —
    // the Camera Freedom Law binds the orbit exactly as it binds the
    // pan: fingers only, no drift, parks where left.
    az: 0,
    el: POV_DEFAULTS.pitch as number, // widened: POV_DEFAULTS is as const, the rig's el is a working number
    cx: WORLD_CX,
    cy: 1.3 - povOrbitReach(POV_DEFAULTS.pitch),
  });
  /** FREE CAMERA drag-scroll anchor (command mode): the ground point
   *  grabbed under the finger at pointer-down — the pan keeps it exactly
   *  under the finger, 1:1, map-style. Null when no grab is live. */
  const povDragRef = useRef<{ gx: number; gy: number } | null>(null);
  const povHitsRef = useRef<
    { unit: SceneUnit | null; turret: SceneTurret | null; sx: number; sy: number; hw: number; hh: number; depth: number }[]
  >([]);
  // Seamless-world continuum scale, read fresh in the frame loop (the main
  // loop effect only re-runs on scene.id, so the prop is mirrored here).
  const continuumScaleRef = useRef<number | null | undefined>(continuumScale);
  continuumScaleRef.current = continuumScale;
  if (unitsRef.current.length === 0) {
    // Battle entry: a Warmonger's SHIELD OF AEGIS is derived here,
    // sized to the health he walks in with (troop-xp.ts). The same
    // stamp records his ENTRY health (the Warden regen cap) and a
    // Warmonger Bulwark's LIVING WALL soak (war/capstones.ts).
    unitsRef.current = scene.units.map((u) => ({
      ...u,
      aegis01: aegisEntryPool(u.rank, u.hp01),
      entryHp01: u.hp01,
      soak01: bulwarkSoakAtEntry(u.kind, u.rank, u.hp01),
    }));
    turretsRef.current = scene.turrets.map((t) => ({ ...t }));
    // First mount: freeze the ORIGINAL squad headcounts for casualty counts.
    squadTotalRef.current = new Map(
      buildSquads(unitsRef.current)
        .filter((s) => isDrivable(s))
        .map((s) => [s.id, s.unitIds.length] as [string, number]),
    );
  }

  // The SFX engine needs the live camera for distance-muffled blasts.
  // Idempotent — re-assigning the getter each render is harmless.
  battleSfx.setCamera(() => {
    const cam = camRef.current;
    return {
      x: cam.ax,
      y: cam.ay,
      radius: 0.55 / Math.max(0.2, cam.zoom),
      ground: sceneUISnapshot().cameraMode !== "tactical",
    };
  });

  // Reset working copy + shared UI when the battle identity changes:
  // a new scene, a retry (same field, same seed), or a re-challenge
  // (same forces, new seed). (owner 2026-10-11)
  const runKeyRef = useRef("");
  useEffect(() => {
    const key = `${scene.id}#${battleRunId}`;
    if (runKeyRef.current !== key) {
      runKeyRef.current = key;
      unitsRef.current = scene.units.map((u) => ({
        ...u,
        aegis01: aegisEntryPool(u.rank, u.hp01),
        entryHp01: u.hp01,
        soak01: bulwarkSoakAtEntry(u.kind, u.rank, u.hp01),
      }));
      turretsRef.current = scene.turrets.map((t) => ({ ...t }));
      camRef.current = { ...CAM_HOME };
      // FREE CAMERA: a new battle starts unseated — the frame loop seats
      // the ship ONCE at the opening seat, then the position is the
      // player's alone. (Before this, povRef was never reset at all.)
      povRef.current = {
        cam: createPovCamera(WORLD_CX, 1.3),
        tx: WORLD_CX,
        ty: 1.3,
        seatX: WORLD_CX,
        seatY: 1.3,
        seated: false,
        tHeading: 0,
        tPitch: 0,
        az: 0,
        el: POV_DEFAULTS.pitch as number,
        cx: WORLD_CX,
        cy: 1.3 - povOrbitReach(POV_DEFAULTS.pitch),
      };
      povDragRef.current = null;
      simTRef.current = 0;
      victorRef.current = null;
      setResolvedSide(null);
      phaseRef.current = null;
      counterRef.current = false;
      counterAccRef.current = 0;
      spoilingRef.current = false;
      envelopRef.current = { FLANK_LEFT: false, FLANK_RIGHT: false };
      scoutRef.current = "pending";
      waveRef.current = 0;
      warn3Ref.current = false;
      warn1Ref.current = false;
      clockFailRef.current = false;
      reserveAnnouncedRef.current = new Set();
      coverFollowRef.current = new Map();
      breachRef.current = null;
      // Directional-sprite tracking restarts with the battle (positions
      // teleport on retry/re-challenge — stale velocities would spin units).
      prevPosRef.current.clear();
      facingRef.current.clear();
      battleSfx.reset();
      resetSceneUI();
      // Fresh battle: freeze the ORIGINAL squad headcounts (casualty counts
      // need them) and drop any stale radar snapshot.
      squadTotalRef.current = new Map(
        buildSquads(unitsRef.current)
          .filter((s) => isDrivable(s))
          .map((s) => [s.id, s.unitIds.length] as [string, number]),
      );
      squadKillAtRef.current = new Map();
      engineKillAtRef.current = { attacker: -99, defender: -99 };
      hollerLedgerRef.current = freshHollerLedger();
      hollerCheckRef.current = 0;
      clearRadarFeed();
    }
    registerTurrets(
      turretsRef.current
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => t.side === "attacker" && t.hp01 > 0)
        .map(({ t, i }) => ({ id: t.id, idx: i })),
    );
    // Force roster for the FIELD FORCE panel — what's on the field by type,
    // with a tier breakdown per row (owner 2026-10-05: read force quality).
    // The enemy stays hidden until the scout flyby reveals the disposition
    // (owner 2026-10-06) — pushRoster(false) at setup, pushRoster(true) on reveal.
    const pushRoster = (includeDefenders: boolean) => {
      const counts = new Map<string, { count: number; tiers: [number, number, number, number] }>();
      for (const u of unitsRef.current) {
        if (u.side === "defender" && !includeDefenders) continue;
        const k = `${u.side}:${u.kind}`;
        let e = counts.get(k);
        if (!e) { e = { count: 0, tiers: [0, 0, 0, 0] }; counts.set(k, e); }
        e.count += 1;
        e.tiers[u.tier - 1] += 1;
      }
      registerRoster(
        [...counts.entries()].map(([k, e]) => {
          const [side, kind] = k.split(":");
          return { side: side as "attacker" | "defender", kind: kind as SceneUnitKind, count: e.count, tiers: e.tiers };
        }),
      );
    };
    pushRoster(false);
    rosterPushRef.current = pushRoster;
    // Command squads for the SQUADS panel — the five buses, living strength.
    // (Drivable: attacker only. The defender is the Chorus AI.)
    // The eye glyph marks squads with living Longeyes — they watch their
    // own sector (owner 2026-10-06: positional coverage).
    registerSquads(
      buildSquads(unitsRef.current)
        .filter((s) => isDrivable(s))
        .map((s) => ({
          id: s.id,
          name: s.name,
          alive: s.unitIds.length,
          total: s.unitIds.length,
          eyes: squadEyeCount(unitsRef.current, s.id) > 0,
          onCallReserve: unitsRef.current.some(
            (u) => u.squadId === s.id && u.state === "staging" && u.onCall,
          ),
          hasThunders: s.unitIds.some((id) => {
            const u = unitsRef.current.find((w) => w.id === id);
            return u !== undefined && u.kind === "thunder" && u.state !== "dead";
          }),
          // The squad's longest living reach, from the one living
          // range table (Consistent Range doctrine) — the SQUADS
          // panel's hold label reads this number, never its own.
          rangeM: s.unitIds.reduce((r, id) => {
            const u = unitsRef.current.find((w) => w.id === id);
            return u !== undefined && u.state !== "dead" ? Math.max(r, troopRangeM(u.kind)) : r;
          }, 0),
        })),
    );
    // New battle, new intel: reset comms, reveal, and movement watches.
    setComms([]);
    commsIdRef.current = 1;
    // THE ADJUTANT (owner, Nov 1 2026): the guided first battle is run
    // by a person — the commander's adjutant is the voice on this
    // channel, first to speak. One greeting per run; the lessons (the
    // card) carry his voice from there.
    if (scene.id === "guided-first-battle") {
      // His greeting speaks the player's language and names THIS
      // planet's adjutant (tut.greeting carries {adjutant}; the record's
      // own English line is the fallback).
      postComms(
        "adjutant",
        translate(deviceSnapshot().lang, "tut.greeting", adjutant.greeting, { adjutant: adjutant.def.name }),
      );
    }
    setRevealed(false);
    watchesRef.current = [];
    arrowRef.current = null;
    highlightRef.current = null;
    // Replay capture + formation snapshot reset for the new run.
    replayFramesRef.current = [];
    replayEventsRef.current = [];
    replayLastRef.current = 0;
    replayDoneRef.current = false;
    replayStartRef.current = Date.now();
    setReplayId(null);
    setReplaySaved(false);
    setWatchingReplay(false);
    commsRef.current = [];
    formationSnapshotRef.current = snapshotFormation(scene);
  }, [scene, battleRunId]);

  // ---- main loop ---------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let clockAcc = 0;
    let fireAcc = 0;
    let jamAcc = 0;
    const W = () => canvas.width / dpr();
    const H = () => canvas.height / dpr();
    // 2.625 = the owner's phone class DPR (graphics re-render Nov 6 2026).
    // THE PIXEL BUDGET (owner, Nov 9 2026): the effective scale is a
    // function of the canvas's CSS size, so resize() computes and
    // caches it — dpr() serves the cached value to every consumer
    // (W/H above, the frame transform), always the scale this canvas
    // was actually sized at, never a fresh size-blind guess.
    let effDpr = Math.min(2.625, window.devicePixelRatio || 1);
    const dpr = () => effDpr;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      // Fullscreen: the canvas fills the viewport; embedded: 16:10-ish panel.
      const hCss = fullscreenRef.current ? Math.max(200, r.height) : Math.max(200, r.width * 0.62);
      effDpr = renderScale(r.width, hCss, window.devicePixelRatio || 1, 2.625);
      const d = effDpr;
      canvas.width = Math.max(320, Math.floor(r.width * d));
      canvas.height = Math.max(200, Math.floor(hCss * d));
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${hCss}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Desktop zoom: wheel over the map. Native listener (non-passive) so we
    // can preventDefault the page scroll/zoom; focal point stays put.
    const onWheelNative = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = canvas.getBoundingClientRect();
      zoomBy(Math.exp(-ev.deltaY * 0.0012), ev.clientX - r.left, ev.clientY - r.top);
    };
    canvas.addEventListener("wheel", onWheelNative, { passive: false });

    const X = (x: number) => x * W();
    const Y = (y: number) => y * H();
    const S = () => Math.min(W(), H()); // scale unit

    const enemiesOf = (side: string) => unitsRef.current.filter((u) => u.side !== side && u.state !== "dead" && u.state !== "staging");
    /** Damage-taken multiplier for a unit: the Chorus hold bonus while dug
     *  in, and the terrain cover bonus — modest each, meaningful together.
     *  A DREAM SQUAD member's +20% defense (owner Oct 22 2026) divides
     *  incoming damage on top — the same divisor shape as tier ratios.
     *  TROOP RANKS (design/troop-experience.md): an Elite-or-above
     *  target's Halo defense divides on top of that (troop-xp.ts) —
     *  proven in troop-xp.test.ts. */
    /** ESCORT AT THE HELM (owner 2026-10-22): while AUTO drives — the
     *  commander has turned the helm over — the helm Escort's folded
     *  bends (escort.ts: published skills deepened by worn gear, scaled
     *  by their seasoning step) ride on the command side. The moment
     *  the commander takes the helm (manual), the bonus stands down:
     *  his hands replace her seasoning. This scene sim is where AUTO
     *  literally lives; server-resolved battles have no helm to hold
     *  and never see this bonus (v1 seam, flagged in the design doc). */
    const escortHelm = () => {
      const s = sceneUISnapshot();
      return s.escort && !s.manual ? s.escort : null;
    };
    const dmgTakenMul = (v: SceneUnit): number => {
      let m = 1;
      // CASUALTY BONUS (owner 2026-10-22): a unit stopped in the kill
      // range by a held charge takes +50% from the opponent while the
      // exposure lasts (charge.ts resolves the window).
      m *= casualtyBonusMult(v, simTRef.current);
      // ESCORT bends on the taken side: her damage reduction shields
      // the command side's units; her guard penalty opens the enemy's.
      const esc = escortHelm();
      if (esc) {
        if (v.side === "attacker") m *= 1 - (esc.bends.damageReduction ?? 0);
        else m *= 1 + (esc.bends.guardPenalty ?? 0);
      }
      if (holdingBonusApplies(v)) m *= 1 - CHORUS_HOLD_REDUCTION;
      if (coverAt(v.x, v.y, scene.terrain)) m *= 1 - COVER_REDUCTION;
      // THE GRAVITON'S TEAR (owner, Nov 3 2026 — §2.12): inside a hostile
      // Graviton field the armor divisors are compressed toward nothing
      // (field-effects tornDivisor) — the field strips protection, it
      // never touches the hull itself. Cover still counts against the
      // SHOT; the field is not a shot and does not read the wall.
      const inGrav = v.gravField === true;
      return m / tornDivisor(dreamDefenseDivisor(v), inGrav) / tornDivisor(rankDefenseDivisor(v.rank), inGrav);
    };
    /** Damage DEALT multiplier for a firing side — the helm Escort's
     *  strength bend while they hold the helm. */
    const escortDealtMul = (side: string): number => {
      const esc = escortHelm();
      return esc && side === "attacker" ? 1 + (esc.bends.strength ?? 0) : 1;
    };
    /** MODIFIER LINES (modifiers.ts): a standing squad's fitted line
     *  rides its own units — damage dealt and march speed, priced per
     *  unit from the squad table the host registered. The Chorus
     *  carries no lines (defender reads unbent, always). */
    const squadDealtMul = (u: SceneUnit): number =>
      u.side === "attacker" ? (squadFxRef.current?.[u.vector]?.damageMult ?? 1) : 1;
    const squadSpeedMul = (u: SceneUnit): number =>
      u.side === "attacker" ? (squadFxRef.current?.[u.vector]?.speedMult ?? 1) : 1;
    const squadRegenPerMin = (u: SceneUnit): number =>
      u.side === "attacker" ? (squadFxRef.current?.[u.vector]?.regenPerMin ?? 0) : 0;
    const nearestEnemy = (x: number, y: number, side: string, maxD: number) => {
      let best: SceneUnit | null = null;
      let bd = maxD;
      for (const e of enemiesOf(side)) {
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    };

    /**
     * Finalize the battle replay at resolve (owner 2026-10-11): the captured
     * keyframes + events become a stored replay. PvP duels auto-save and
     * queue a ladder result; everything else pends — trashed after 24h
     * unless the commander taps Save Replay.
     */
    const finalizeReplay = (victor: "attacker" | "defender") => {
      if (replayDoneRef.current) return;
      replayDoneRef.current = true;
      const now = Date.now();
      const uiSnap = sceneUISnapshot();
      const pvp = !!scene.pvp;
      const retention = retentionForBattle(pvp);
      const replay: BattleReplay = {
        id: `rp-${scene.id}-${now.toString(36)}`,
        battleId: scene.id,
        name: defaultBattleName(scene.name, now),
        attackerName: scene.attackerName,
        defenderName: scene.defenderName,
        victor,
        startedAt: replayStartRef.current,
        endedAt: now,
        durationS: Math.round(simTRef.current),
        pvp,
        duelId: scene.pvp?.duelId,
        retention,
        expiresAt: retention === "pending" ? now + PENDING_REPLAY_TTL_MS : undefined,
        squads: uiSnap.squads.map((s) => ({ id: s.id, name: s.name, alive: s.alive, total: s.total })),
        kills: { attacker: uiSnap.kills.attacker, defender: uiSnap.kills.defender },
        orders: uiSnap.orderLog.map((o) => orderReceipt(o).text),
        keyMoments: commsRef.current
          .filter((c) => c.critical)
          .map((c) => `${fmtClock(c.atS)} — ${c.message}`),
        frames: replayFramesRef.current,
        events: replayEventsRef.current,
      };
      storeReplay(replay, now);
      setReplayId(replay.id);
      // Duels auto-save; the arena ladder is fed by the arena's own bout
      // ledger (buildLadderEntries) — no separate queue needed.
      setReplaySaved(retention !== "pending");
    };

    const killUnit = (u: SceneUnit) => {
      if (u.state === "dead") return;
      u.state = "dead";
      u.hp01 = 0;
      u.shield01 = 0;
      u.aegis01 = 0;
      // Deaths cook off (Oct 13 2026 FX rebuild): the main blast pops a
      // smaller secondary a beat later — stored energy going up.
      fx.explode(X(u.x), Y(u.y), u.kind === "thunder" ? 1.5 : 1, { cookoff: true });
      battleSfx.explosion(u.x, u.y, u.kind === "thunder");
      bumpKill(u.side as "attacker" | "defender");
      radarPing(u.x, u.y, "kill");
      replayEventsRef.current.push({
        t: simTRef.current, kind: "kill", x: u.x, y: u.y, side: u.side,
      });
      // Demo only: the field breaks at the casualty threshold — the other
      // side holds it. Live battles resolve on the engine's own ticks.
      if (!liveCasualties && !victorRef.current) {
        const v = demoBreakVictor(unitsRef.current);
        if (v) {
          victorRef.current = v;
          setResolvedSide(v);
          battleSfx.victor(v === "attacker");
          finalizeReplay(v);
        }
      }
    };

    /**
     * Damage ledger (owner 2026-10-11): every damage source accumulates
     * here; flushDamage() applies it once per exchange tick through the
     * governor — global scale, per-squad cap, shields-first. No burst wipes.
     */
    const dealDamage = (
      target: SceneUnit,
      amt: number,
      srcDream = false,
      srcAtkMul = 1,
      srcKind?: SceneUnitKind,
      srcWarmonger = false,
    ) => {
      if (target.state === "dead" || amt <= 0) return;
      // DREAM SQUAD (owner Oct 22 2026): a Dream shooter's damage runs
      // ×1.2 and its attrition accrues ×1.4 — both applied here, at the
      // scene's one damage choke point (dreamLedgerAmount keeps the two
      // factors distinct and tested). Turret and ambient damage pass no
      // source flag and stay unscaled.
      // TROOP RANKS: the shooter's Halo attack factor (troop-xp.ts
      // rankAttackMul, passed by the firing call sites) scales the
      // amount before the Dream composition — rank and Dream stack,
      // exactly as the owner ruled ("on top of everything").
      // WARMONGER CAPSTONES (war/capstones.ts): the shooter's kind and
      // top-rung flag ride the entry — the flush reads them for the
      // Reaver's shield-ignore. Only the rifle seam passes them.
      dmgLedgerRef.current.push({
        u: target,
        amt: dreamLedgerAmount(amt * srcAtkMul, ATTRITION_SCALE, srcDream),
        srcKind,
        srcWarmonger,
      });
    };
    const flushDamage = () => {
      const ledger = dmgLedgerRef.current;
      if (ledger.length === 0) return;
      dmgLedgerRef.current = [];
      // group by squad for the per-squad cap
      const bySquad = new Map<
        string,
        Array<{ u: SceneUnit; amt: number; srcKind?: SceneUnitKind; srcWarmonger?: boolean }>
      >();
      for (const e of ledger) {
        const arr = bySquad.get(e.u.squadId) ?? [];
        arr.push(e);
        bySquad.set(e.u.squadId, arr);
      }
      for (const [, entries] of bySquad) {
        const alive = entries.filter((e) => e.u.state !== "dead").length;
        if (alive === 0) continue;
        const cap = Math.max(SQUAD_DMG_CAP_MIN, SQUAD_DMG_CAP_FRAC * alive);
        const total = entries.reduce((s, e) => s + e.amt, 0);
        const k = total > cap ? cap / total : 1;
        for (const entry of entries) {
          const aimed = entry.u;
          if (aimed.state === "dead") continue;
          // THE LIVING WALL (owner Oct 22 2026 — war/capstones.ts):
          // fire aimed at a troop standing behind a Warmonger Bulwark
          // is intercepted — the wall takes the hit himself, and his
          // soak burns for it below. The per-squad cap above was
          // charged to the aimed squad (the shot was aimed there);
          // the wall pays the body cost. Documented in the design doc.
          const wall = livingWallFor(aimed, unitsRef.current);
          const u = wall ?? aimed;
          if (u.state === "dead") continue;
          let a = entry.amt * k;
          // shields absorb first — the bubble shivers where the hit lands
          const sh = u.shield01 ?? 0;
          if (sh > 0 && a > 0) {
            const absorbed = Math.min(sh, a);
            u.shield01 = sh - absorbed;
            a -= absorbed;
            if (absorbed > 0.015) fx.shieldHit(X(u.x), Y(u.y));
          }
          if (a > 0) {
            // Taking a damaging hit is genuine fire contact — commitment
            // keys on this (owner ruling 2026-10-14), never on proximity.
            u.exchangedAtS = simTRef.current;
            // DREAM SQUAD +20% health: hp01 is normalized, so the pool
            // reads as a divisor on applied hull damage (dream-squad.ts).
            // TROOP RANKS: a Halo unit's health scale (troop-xp.ts)
            // divides further — the pools stack the same way.
            // THE LIVING WALL's doubled armor divides alongside them
            // for a Warmonger Bulwark, whoever's fire he is taking.
            let hpDmg = a / (dreamHealthScale(u) * rankHealthScale(u.rank) * tornDivisor(bulwarkArmorDivisor(u), u.gravField === true));
            // THE SOAK (intercepted hits only): the wall's absorb pool
            // takes the damage on the covered troop's behalf, before
            // his own Aegis or hull see a point of it.
            if (wall && hpDmg > 0) {
              const s = applySoak(u, hpDmg);
              if (s.soaked > 0.002) fx.shieldHit(X(u.x), Y(u.y));
              hpDmg = s.rest;
            }
            // SHIELD OF AEGIS — the WARMONGER BONUS (owner Oct 22 2026):
            // the top rung's own pool burns before his HP does
            // (troop-xp.ts aegisAbsorb, composed in these same units).
            // The Warden umbrella above already took its share — it is
            // an outside projection and it regenerates; the Aegis is
            // the last thing between the fire and the Warmonger.
            // SHIELD IGNORE (capstones): a Warmonger REAVER's fire
            // skips this step entirely — he hits armor, and the pool
            // stands unspent even if the troop dies under him.
            const aegisPool = reaverIgnoresAegis(entry.srcKind, entry.srcWarmonger) ? 0 : (u.aegis01 ?? 0);
            if (aegisPool > 0 && hpDmg > 0) {
              const burn = aegisAbsorb(aegisPool, hpDmg);
              u.aegis01 = burn.pool;
              if (hpDmg - burn.hpLoss > 0.002) fx.shieldHit(X(u.x), Y(u.y));
              hpDmg = burn.hpLoss;
            }
            if (hpDmg > 0) {
              u.hp01 -= hpDmg;
              if (u.hp01 <= 0) killUnit(u);
            }
          }
        }
      }
    };

    // Reinforcement wave (owner 2026-10-06): the longer the attacker sits,
    // the thicker the defense gets. A bulwark-heavy wave lands on the
    // weakest defensive vector (fewest alive, excluding the reserve — that's
    // the counterattack's), entering from the defender's back edge. Capped
    // at MAX_REINFORCE_WAVES. Seeded per battle, per wave — replays stable.
    const landWave = (wave: number) => {
      const rnd = mulberry32((scene.seed ^ (0xbeef + wave * 0x9e37)) >>> 0);
      const weak = weakestVector(unitsRef.current, ["MAIN", "FLANK_LEFT", "FLANK_RIGHT", "REAR"]);
      const lane = VECTOR_LANES[weak];
      const count = 6 + Math.floor(rnd() * 4); // 6–9 troops
      for (let i = 0; i < count; i++) {
        const r = rnd();
        const kind: SceneUnitKind = r < 0.55 ? "bulwark" : r < 0.8 ? "reaver" : "longeye";
        const tr = rnd();
        const tier = (tr < 0.2 ? 1 : tr < 0.55 ? 2 : tr < 0.9 ? 3 : 4) as 1 | 2 | 3 | 4;
        unitsRef.current.push({
          id: `r${wave}-${i}`,
          side: "defender",
          kind,
          tier,
          vector: weak,
          squadId: "D",
          x: clampWorldX(lane.x + (rnd() - 0.5) * 2 * lane.spread),
          y: 0.08 + rnd() * 0.06,
          tx: clampWorldX(lane.x + (rnd() - 0.5) * 2 * lane.spread),
          ty: clampWorldY(WORLD_CY - VECTOR_LEAN[weak] + (rnd() - 0.5) * 0.1),
          hp01: 1,
          state: "advancing",
          enterAtS: 0,
        });
      }
      rosterPushRef.current(scoutRef.current === "revealed");
      const dirName =
        weak === "FLANK_LEFT" ? "western" : weak === "FLANK_RIGHT" ? "eastern" : weak === "MAIN" ? "center" : "rear";
      postComms("wave", dirName);
      battleSfx.dropship();
    };

    const step = (now: number) => {
      // FRAME-TIME TELEMETRY (slice 14, spec §9): feed the rolling-window
      // sampler — one cheap write; `last` still holds the previous frame.
      recordFrameTime(now - last);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ui = sceneUISnapshot();
      // Battle speed scales the SIM — the clock, movement, tracers, and
      // casualty ticks all run at the player's chosen pace. SLOW (0.5x) is
      // the default: the fight breathes, the commander gets time to think.
      // Resolved: the field is decided — freeze the sim, keep rendering.
      const sdt = victorRef.current ? 0 : dt * BATTLE_SPEED_MUL[ui.battleSpeed];
      simTRef.current += sdt;
      const t = simTRef.current;
      // REPLAY CAPTURE (owner 2026-10-11): 1Hz keyframes of living units.
      // Capped — a 20-minute battle is 1200 frames, plenty.
      if (!victorRef.current && t - replayLastRef.current >= 1 && replayFramesRef.current.length < 1200) {
        replayLastRef.current = t;
        const units: ReplayFrame["units"] = [];
        for (const u of unitsRef.current) {
          if (u.state === "dead") continue;
          units.push({
            i: u.id,
            x: Math.round(u.x * 1000) / 1000,
            y: Math.round(u.y * 1000) / 1000,
            s: u.side,
            k: u.kind,
            st: u.state,
          });
        }
        replayFramesRef.current.push({ t: Math.round(t * 10) / 10, units });
      }
      const phase = scenePhaseAt(t);
      // Doctrine phase transitions earn SFX stingers — ears know where you
      // are before your eyes catch up.
      if (phase !== phaseRef.current) {
        phaseRef.current = phase;
        battleSfx.phase(phase);
        // Phase changes arrive as comms too — the timeline steers, and the
        // commander reads it in the shared frame (owner 2026-10-06).
        // GUIDED scenes (the door's drill) get calm phase comms — no
        // countdown, no running timeline (owner 2026-11-05: no rushing).
        if (phase === "touchdown") postComms("phase", scene.guided
          ? "Touchdown — your line is on the ground and holding, Commander. Nothing moves until you say so."
          : "Touchdown — unload and set positions. 45 seconds to get your shit straight.");
        else if (phase === "contact") postComms("phase", scoutRef.current === "lost"
          ? "First contact — there they are. No scout intel; you're reading them live."
          : "First contact — the Chorus is holding its lines. It lets you come.");
        else if (phase === "weapons-free") postComms("phase", scene.guided
          ? "Weapons free — and still nobody moves but by your order, and nobody fires until you give one. The first shot of this battle is yours; there is no clock on it."
          : "Weapons free — the timeline is running. Break them before it runs out.");
      }

      // Combat is live at weapons-free — except in a guided scene, where
      // it also waits for the commander's first accepted order (the
      // GUIDED WAKE, above). Every damage/maneuver gate below reads this.
      const combatLive = phase === "weapons-free" && (!scene.guided || guidedWakeRef.current);

      // --- THE FIELDS (owner, Nov 3 2026) ----------------------------------
      // The EMP + Graviton fields, live in the scene: every standing
      // emitter turret throws its radius (the roster's real meters —
      // field-effects.ts reads them off the specs), and every unit is
      // stamped with the hostile fields it stands in. The stamp runs
      // in exactly the moments the continuous voices below sound —
      // fight live (weapons-free) and the emitter standing — because
      // the noise and the effect are the same event (Truth Law). A
      // turret's death ends its field here the same frame its voice
      // stops below. Fields ignore cover and sight lines entirely:
      // distance is the only defense (field-effects takes no cover).
      {
        const fightLive = combatLive;
        const emitters: FieldEmitter[] = [];
        if (fightLive) {
          for (const tr of turretsRef.current) {
            if (tr.hp01 <= 0) continue;
            const tk = sceneTurretKind(tr);
            if (tk !== "emp-turret" && tk !== "graviton-turret") continue;
            emitters.push({
              x: tr.x * METERS_PER_WORLD_UNIT,
              y: tr.y * METERS_PER_WORLD_UNIT,
              side: tr.side,
              kind: tk,
              up: true,
            });
          }
        }
        fieldEmittersRef.current = emitters;
        for (const u of unitsRef.current) {
          if (u.state === "dead" || emitters.length === 0) {
            u.empField = false;
            u.gravField = false;
            continue;
          }
          const st = fieldStateAt(
            emitters,
            u.x * METERS_PER_WORLD_UNIT,
            u.y * METERS_PER_WORLD_UNIT,
            u.side,
          );
          u.empField = st.emp;
          u.gravField = st.graviton;
        }
      }

      // --- unit state machine -------------------------------------------
      // Command delay (owner 2026-10-06): stamped orders step off after
      // ORDER_DELAY_S sim-seconds — "acknowledged/plotting" → "moving".
      for (const u of stepOffUnits(unitsRef.current, t)) {
        u.moveAtS = undefined;
        // An ENGAGED unit with a due order DISENGAGES and moves (owner
        // ruling 2026-10-14): the judges gate WHO may stamp an order on a
        // committed squad (fallback always passes); the sim is physics —
        // a stamped order executes. Before this, an engaged squad's
        // accepted fallback order stamped a destination it could never
        // step off toward: the state flip only knew holding/advancing.
        if (u.state === "holding" || u.state === "advancing" || u.state === "engaged") u.state = "advancing";
      }
      // MOVEMENT BLOCKING precompute (owner 2026-10-11): the enemy's forward
      // line and its Warden guards, once per frame. Squads with living
      // Reavers may breach a BROKEN line (guards ground down); an intact
      // line blocks everyone.
      const atkLineY = enemyLineY(unitsRef.current, "attacker");
      const atkLineWardens = lineWardenCount(unitsRef.current, "attacker");
      // CHARGE breach (owner 2026-10-22): a broken charge leaves a real
      // gap — while a friendly unit holds the far side of the breach
      // lane, follow-on forces moving in that lane may pass the clamp.
      let breachX: number | null = null;
      if (breachRef.current && atkLineY !== null) {
        const bx = breachRef.current.x;
        const held = unitsRef.current.some(
          (w) =>
            w.side === "attacker" &&
            w.state !== "dead" &&
            w.state !== "staging" &&
            w.y < atkLineY - 0.03 &&
            Math.abs(w.x - bx) <= CHARGE_LANE_HALF_WIDTH,
        );
        if (held) breachX = bx;
        else breachRef.current = null;
      }
      const reaverSquads = new Set<string>();
      for (const u of unitsRef.current) {
        if (u.state !== "dead" && u.kind === "reaver") reaverSquads.add(u.squadId);
      }
      for (const u of unitsRef.current) {
        if (u.state === "dead") continue;
        // MODIFIER LINE regen (modifiers.ts): a fitted Field Dressing
        // Line mends the squad's hurt as it stands — a fraction of
        // full health per minute, never past whole, never the dead.
        const squadRegen = squadRegenPerMin(u);
        if (squadRegen > 0 && u.hp01 > 0 && u.hp01 < 1) {
          u.hp01 = Math.min(1, u.hp01 + (squadRegen * sdt) / 60);
        }
        if (u.state === "staging" && t >= u.enterAtS && (phase === "touchdown" || phase === "contact" || phase === "weapons-free")) {
          // On-call reserves (owner 2026-10-06): when the raid leader is
          // driving manually, the reserve waits for the commit — tap the
          // squad, tap the map, hot drop. On auto it enters at its preset
          // time like any other wave. Attacker-only (2026-10-13): the
          // commander's Manual toggle must never hold the CHORUS reserve
          // hostage — the AI has no tap to commit with, so its on-call
          // waves keep their preset timing regardless.
          if (u.onCall && u.side === "attacker" && ui.manual) continue;
          u.state = "advancing";
          // Delayed waves arrive loud: dropship engines on late entries,
          // a crash swell when a flank hits the field weapons-free.
          if (u.enterAtS > 60) battleSfx.dropship();
          if (phase === "weapons-free" && (u.vector === "FLANK_LEFT" || u.vector === "FLANK_RIGHT")) {
            battleSfx.flankCrash();
          }
          // Reserve status is a comms event — the commander knows what's on
          // the field (announced once per vector per battle).
          if ((u.vector === "REAR" || u.vector === "RESERVE") && !reserveAnnouncedRef.current.has(u.vector)) {
            reserveAnnouncedRef.current.add(u.vector);
            // The announcement NAMES THE PLACE and pings it (owner
            // 2026-10-14: "it moved in but I don't understand where it
            // went" — a wave the commander can't locate reads as lost,
            // or worse, as hostile). Sector words + a radar ping at the
            // entry point are the locate trail.
            postComms("reserve", `${u.vector === "REAR" ? "Your rear wave" : "Your reserve"} is on the field — ${sectorLabel(u.x, u.y)}`);
            radarPing(u.x, u.y, "intel");
          }
        }
        if (u.state === "advancing") {
          // Plotting: the squad holds its ground until the order steps off.
          if (u.moveAtS !== undefined) continue;
          // ADVANCE WITHIN WEAPONS RANGE (owner 2026-10-22): the moment
          // an enemy stands inside weapons range, the unit stops HERE —
          // in range means firing, not walking onto the enemy's ground.
          // The stamped destination is only the far bound of the advance.
          if (u.stopAtRange && nearestEnemy(u.x, u.y, u.side, engagementRangeWorld(u.kind))) {
            u.tx = u.x;
            u.ty = u.y;
            u.stopAtRange = false;
          }
          const dx = u.tx - u.x;
          const dy = u.ty - u.y;
          const d = Math.hypot(dx, dy);
          // Slower (owner 2026-10-11): maneuvers take time — both sides can
          // respond. Was 0.05/0.035/0.02 (a full-field cross in ~3s).
          const speed = (u.kind === "thunder" ? 0.005 : u.kind === "warden" ? 0.008 : 0.012) * dreamSpeedMul(u) * rankSpeedMul(u.rank) * squadSpeedMul(u) * sdt * 10;
          if (d < 0.015) {
            u.x = u.tx; u.y = u.ty;
            u.state = "holding";
            // Arrived: charge/range orders conclude (a broken charge is
            // home — through the line; a ranged advance is in position).
            u.charging = false;
            u.stopAtRange = false;
            // Siege re-deploys (owner 2026-10-11): once the whole squad has
            // arrived, thunders limber down — toggle MOVE to displace again.
            // The dig-in is a DEFAULT (owner ruling 2026-11-01): it fills a
            // stance the commander has never commanded, and never overrides
            // an explicit release — the plain setter here is what silently
            // resurrected a released Hold after a reposition (field log
            // 2026-11-01, wreck drive).
            if (u.kind === "thunder") {
              const moving = unitsRef.current.some(
                (w) => w.squadId === u.squadId && w.state === "advancing",
              );
              if (!moving) stampSquadHoldOnArrival(u.squadId);
            }
          } else {
            let mx = dx / d, my = dy / d;
            // BREACH CHECK: Reaver squad vs a broken line (Wardens gone) —
            // they push through the gap. Everyone else respects the block.
            const lineY = u.side === "attacker" ? atkLineY : null;
            const breacher =
              lineY !== null &&
              atkLineWardens === 0 &&
              reaverSquads.has(u.squadId);
            if (!breacher && !u.charging) {
              // MOVEMENT BLOCKING: enemy units obstruct the path — probe
              // ahead; a blocker ahead steers the unit around it, a wall of
              // them stops it at contact. Never ghosts through. A CHARGING
              // unit does not steer around the line — driving straight
              // into it is the order (owner 2026-10-22).
              const blocker = nearestEnemy(u.x + mx * 0.07, u.y + my * 0.07, u.side, 0.08);
              if (blocker) {
                const ax = u.x - blocker.x, ay = u.y - blocker.y;
                const al = Math.hypot(ax, ay) || 1;
                mx = (mx * 1.2 + (ax / al) * 1.8) / 3;
                my = (my * 1.2 + (ay / al) * 1.8) / 3;
                const ml = Math.hypot(mx, my) || 1;
                mx /= ml; my /= ml;
              }
            }
            let nx = u.x + mx * Math.min(d, speed);
            let ny = u.y + my * Math.min(d, speed);
            // THE LINE HOLDS: attacker ground units never cross north of the
            // defender's forward line (jump ships fly over it; breachers push
            // through a broken one). Defender doctrine moves are scripted
            // and telegraphed — the clamp is the attacker's rule. Two
            // exemptions (owner 2026-10-22): a unit mid-CHARGE drives on
            // the line itself, and any attacker moving inside an open
            // BREACH lane passes through the gap a charge punched.
            const inBreachLane =
              breachX !== null && Math.abs(u.x - breachX) <= CHARGE_LANE_HALF_WIDTH;
            if (u.side === "attacker" && !breacher && !u.charging && !inBreachLane && lineY !== null) {
              ny = Math.max(ny, lineY - 0.03);
            }
            u.x = nx; u.y = ny;
          }
        }
        if (u.state === "descending") {
          // HOT DROP (owner 2026-10-06): the committed reserve falls fast on
          // the picked spot. Hot zone = enemies near the landing point shoot
          // the descent — "a chance of getting hit". Landing is LOUD.
          const dx = u.tx - u.x;
          const dy = u.ty - u.y;
          const d = Math.hypot(dx, dy);
          const fall = 0.16 * sdt * 10;
          if (d < 0.02) {
            const res = scatterLanding(unitsRef.current, u.id, u.tx, u.ty, Math.random());
            u.x = res.x; u.y = res.y;
            u.tx = res.x; u.ty = res.y;
            u.state = "advancing";
            u.dropAtS = undefined;
            battleSfx.flankCrash(); // the loud landing — everybody hears it
            fx.explode(X(u.x), Y(u.y), 1.2);
            radarPing(u.x, u.y, "blast");
            if (res.scattered) {
              for (const id of res.splash) {
                const v = unitsRef.current.find((w) => w.id === id);
                if (v && v.state !== "dead") {
                  dealDamage(v, HOTDROP_SPLASH_DMG);
                }
              }
              postComms("reserve", "Bad drop — landed on occupied ground, casualties both ways");
            }
          } else {
            u.x += (dx / d) * Math.min(d, fall);
            u.y += (dy / d) * Math.min(d, fall);
            const hot = nearestEnemy(u.x, u.y, u.side, HOTDROP_HOT_RADIUS);
            if (hot) {
              dealDamage(u, 0.05 * sdt);
              if (Math.random() < 0.1) {
                // weapon identity: the defender shoots what it carries
                if (weaponKindFor(hot.kind) === "kinetic") fx.fireKinetic(X(hot.x), Y(hot.y), X(u.x), Y(u.y), "#fda4af");
                else fx.fire(X(hot.x), Y(hot.y), X(u.x), Y(u.y), "#fda4af");
              }
            }
          }
        }
        if ((u.state === "holding" || u.state === "advancing") && !u.charging && combatLive) {
          // A charging unit does NOT stop to trade fire at the engagement
          // radius — it drives on to the line itself (owner 2026-10-22).
          // The radius is the unit's OWN kind reach (engagementRangeWorld
          // — the Consistent Range table, owner 2026-11-02).
          const e = nearestEnemy(u.x, u.y, u.side, engagementRangeWorld(u.kind));
          if (e) u.state = "engaged";
        }
      }

      // --- charge resolution (owner 2026-10-22) ---------------------------
      // A charging squad drives on the line; at contact the equation
      // decides (game/war/charge.ts): factored weights first — attack ×
      // health × rank against defense × health × rank on the charged
      // stretch — with the Luck Factor's ±20% over them, the grace of
      // the Oracle. BREAK: the squad is through; its stamped destination
      // already sits past the line, the breach is recorded, and the
      // squad holds the far side as a rear flank. HOLD: the squad stops
      // at the line face in the kill range under the CASUALTY BONUS —
      // +50% damage taken (dmgTakenMul) until the exposure runs out or a
      // fresh order moves it out. The weights are never shown.
      {
        const chargeGroups = new Map<string, SceneUnit[]>();
        for (const u of unitsRef.current) {
          if (!u.charging || u.state === "dead") continue;
          const arr = chargeGroups.get(u.squadId) ?? [];
          arr.push(u);
          chargeGroups.set(u.squadId, arr);
        }
        for (const [squadId, group] of chargeGroups) {
          const onField = group.filter((u) => u.state !== "staging");
          if (onField.length === 0) continue;
          if (atkLineY === null) {
            // No living enemy line — nothing left to break.
            for (const u of group) u.charging = false;
            continue;
          }
          const atLine = onField.some((u) => u.y <= atkLineY + 0.045);
          if (!atLine) continue;
          const cxC = onField.reduce((s, u) => s + u.x, 0) / onField.length;
          const defenders = unitsRef.current.filter(
            (u) =>
              u.side === "defender" &&
              u.state !== "dead" &&
              u.state !== "staging" &&
              (u.vector === "MAIN" || u.vector === "FLANK_LEFT" || u.vector === "FLANK_RIGHT") &&
              Math.abs(u.x - cxC) <= CHARGE_LANE_HALF_WIDTH,
          );
          const res = resolveCharge(
            onField.map(combatantOf),
            defenders.map(combatantOf),
            Math.random(),
            Math.random(),
          );
          const squad = buildSquads(unitsRef.current).find((s) => s.id === squadId);
          const sname = squad ? squad.name : squadId;
          if (res.breaks) {
            breachRef.current = { x: cxC };
            logOrder({
              squadName: sname,
              dest: "BREAKTHROUGH",
              verdict: "accepted",
              kind: "comms",
              reason: "charge the line and break through — the line broke",
            });
            postComms("siege", `${sname}: BREAKTHROUGH — the charge is through their line.`);
            battleSfx.flankCrash();
          } else {
            for (const u of group) {
              u.charging = false;
              if (u.state === "staging") {
                // Still walking on: it advances TO the line and stops —
                // it never stood in the kill range, so no exposure.
                u.ty = atkLineY - 0.03;
                continue;
              }
              u.tx = u.x;
              u.ty = Math.max(u.y, atkLineY - 0.03);
              u.casualtyBonusUntilS = t + CASUALTY_BONUS_S;
            }
            logOrder({
              squadName: sname,
              dest: "CHARGE HELD",
              verdict: "accepted",
              kind: "comms",
              reason: "the line held — the squad is exposed in the kill range (+50% taken)",
            });
            postComms(
              "siege",
              `${sname}: the line HELD — the squad is caught in the kill range, taking point-blank fire.`,
            );
            battleSfx.orderRejected();
          }
        }
      }

      // --- cover ------------------------------------------------------------
      // COVER (owner 2026-10-13): a squad ordered to cover another
      // repositions ONTO it — offset toward its own (southern) edge, so
      // it stands between the covered squad and home with its guns free —
      // and follows as the covered squad moves. Until this block existed,
      // setSquadCover wrote a UI flag nothing read: the order showed a
      // shield glyph and changed nothing on the field. The mechanics are
      // the ordinary ones: the same stampOrder + command delay a judged
      // move uses, destination derived from the covered squad's living
      // centroid (never a free tap, so no judge question arises — the
      // point sits behind the covered squad, on its own side of the
      // line). Engaged, staging, descending, or hold-position squads are
      // never dragged; a released cover (flag cleared) simply stops
      // following and the squad keeps the ground it holds.
      for (const [covererId, coveredId] of Object.entries(ui.squadCover)) {
        if (!coveredId) continue;
        const coverer = unitsRef.current.filter((u) => u.squadId === covererId && u.state !== "dead");
        const covered = unitsRef.current.filter((u) => u.squadId === coveredId && u.state !== "dead");
        if (coverer.length === 0 || covered.length === 0) continue;
        const onField = (u: (typeof coverer)[number]) => u.state === "holding" || u.state === "advancing";
        if (!coverer.every(onField)) continue;
        if (coverer.some((u) => u.state === "engaged")) continue;
        // A fresh commander order is still plotting — the commander's
        // word outranks the standing cover instruction until it steps off.
        if (coverer.some((u) => u.moveAtS !== undefined)) continue;
        const covererHasThunders = coverer.some((u) => u.kind === "thunder");
        if (squadStanceOf(ui, covererId, covererHasThunders).holdPosition) continue;
        const cx = covered.reduce((a, u) => a + u.x, 0) / covered.length;
        const cy = covered.reduce((a, u) => a + u.y, 0) / covered.length;
        const dest = { x: cx, y: softClampY(cy + 0.07) };
        const gx = coverer.reduce((a, u) => a + u.x, 0) / coverer.length;
        const gy = coverer.reduce((a, u) => a + u.y, 0) / coverer.length;
        if (Math.hypot(gx - dest.x, gy - dest.y) < 0.05) continue; // in position
        // Re-stamp ONLY when the covered squad has genuinely moved on.
        // A repeated stamp re-arms the ORDER_DELAY command delay — the
        // squad steps off, gets re-stamped the same frame, and plots
        // again: measured live, the covering squad crept one frame per
        // 3 s cycle and never arrived. The destination is the contract;
        // while it stands, the squad walks.
        const last = coverFollowRef.current.get(covererId);
        if (last && Math.hypot(last.x - dest.x, last.y - dest.y) < 0.08) continue;
        coverFollowRef.current.set(covererId, { x: dest.x, y: dest.y, atS: t });
        for (const u of coverer) {
          stampOrder(u, softClampX(dest.x + (u.x - gx)), softClampY(dest.y + (u.y - gy)), t);
        }
      }

      // --- follow -----------------------------------------------------------
      // FOLLOW THE ENEMY / HOSTILES (owner 2026-11-11): a standing
      // pursuit. The squad shadows its quarry — the DESIGNATED enemy
      // (the commander's focus target) when one stands, else the
      // nearest enemy the squad can see — and keeps following as the
      // enemy moves or flees. Same mechanics as cover: destinations are
      // derived from the quarry's living position and re-stamped only
      // when the quarry has genuinely moved on, through the same
      // stampOrder + command delay a judged move uses. Engaged squads
      // are in contact already and are never dragged; hold-position and
      // plotting squads are left to their standing orders. SEAM
      // (honest): "the squad's knowledge" here is the scene's living
      // defender roster — the same truth cover reads; a fog-limited
      // knowledge set is a later refinement, not a silent claim.
      for (const [followerId, on] of Object.entries(ui.squadFollow)) {
        if (!on) continue;
        const follower = unitsRef.current.filter((u) => u.squadId === followerId && u.state !== "dead");
        if (follower.length === 0) continue;
        const onField = (u: (typeof follower)[number]) => u.state === "holding" || u.state === "advancing";
        if (!follower.every(onField)) continue;
        if (follower.some((u) => u.state === "engaged")) continue;
        if (follower.some((u) => u.moveAtS !== undefined)) continue;
        const followerHasThunders = follower.some((u) => u.kind === "thunder");
        if (squadStanceOf(ui, followerId, followerHasThunders).holdPosition) continue;
        const gx = follower.reduce((a, u) => a + u.x, 0) / follower.length;
        const gy = follower.reduce((a, u) => a + u.y, 0) / follower.length;
        // The quarry: designated enemy first (the focus target's whole
        // squad), else the nearest living enemy unit.
        let quarry: { x: number; y: number } | null = null;
        const focus = ui.focusTargetId
          ? unitsRef.current.find((w) => w.id === ui.focusTargetId && w.state !== "dead" && w.side === "defender")
          : null;
        if (focus) {
          const pack = unitsRef.current.filter((u) => u.squadId === focus.squadId && u.state !== "dead");
          if (pack.length > 0) {
            quarry = {
              x: pack.reduce((a, u) => a + u.x, 0) / pack.length,
              y: pack.reduce((a, u) => a + u.y, 0) / pack.length,
            };
          }
        }
        if (!quarry) {
          let best: (typeof follower)[number] | null = null;
          let bestD = Infinity;
          for (const e of unitsRef.current) {
            if (e.side !== "defender" || e.state === "dead" || e.state === "staging") continue;
            const d = Math.hypot(e.x - gx, e.y - gy);
            if (d < bestD) { bestD = d; best = e; }
          }
          if (best) quarry = { x: best.x, y: best.y };
        }
        if (!quarry) continue; // no enemy stands — the pursuit waits
        // Stop a breath south of the quarry: contact and the guns do
        // the rest; the squad does not stack onto the enemy's square.
        const dest = { x: quarry.x, y: softClampY(quarry.y + 0.03) };
        if (Math.hypot(gx - dest.x, gy - dest.y) < 0.05) continue;
        const last = followStampRef.current.get(followerId);
        if (last && Math.hypot(last.x - dest.x, last.y - dest.y) < 0.08) continue;
        followStampRef.current.set(followerId, { x: dest.x, y: dest.y, atS: t });
        for (const u of follower) {
          stampOrder(u, softClampX(dest.x + (u.x - gx)), softClampY(dest.y + (u.y - gy)), t);
        }
      }

      // --- separation (arena spacing, owner Nov 24 2026) ------------------
      // No two figures on the same ground. Construction spread the
      // muster (battle-scene-model), but the fight itself converges
      // men — a hot drop lands a squad on one picked point, a cover
      // follow stacks the coverer onto the covered, doctrine stamps
      // walk squads through each other. After every position write of
      // this tick (state machine, charge, cover, follow) and before
      // combat reads positions, relax the live field to the separation
      // law: MIN_UNIT_SEPARATION between every pair of standing
      // figures, both sides, all squads (unit-separation.ts). Orders,
      // ranges and targets are untouched — this is where a man STANDS,
      // never what he was told to do.
      separateLiveUnits(unitsRef.current, sepClamp);

      // --- combat ---------------------------------------------------------
      fireAcc += sdt;
      if (combatLive && fireAcc > 0.28) {
        fireAcc = 0;
        const engaged = unitsRef.current.filter((u) => u.state === "engaged");
        // FOCUS FIRE (owner 2026-10-13): the commander's itemized target.
        // The engine resolves combat per unit against the nearest enemy in
        // the engagement radius — a focused unit inside that same radius
        // takes the shot instead, so the commander picks the enemy apart
        // (Wardens first, then the guns). The focus never extends a
        // weapon's reach and never applies to the enemy's fire.
        const focusUnit = ui.focusTargetId
          ? unitsRef.current.find(
              (w) => w.id === ui.focusTargetId && w.state !== "dead" && w.state !== "staging",
            ) ?? null
          : null;
        const focusFor = (u: SceneUnit): SceneUnit | null =>
          u.side === "attacker" &&
          focusUnit &&
          Math.hypot(focusUnit.x - u.x, focusUnit.y - u.y) <= engagementRangeWorld(u.kind)
            ? focusUnit
            : null;
        // Cap simultaneous exchanges for perf + readability.
        for (const u of engaged.slice(0, 40)) {
          // FIRE CONTROL (owner 2026-10-14 — the carry break): the
          // quick-pick's fire modes were written to the store and read
          // NOWHERE — the buttons lit, the chip glyph changed, the squad
          // kept firing exactly as before; only the weaponsHold shadow
          // flag did anything, and Bombard was pure fiction. The mode
          // record is the authority now: stop/hold/cease = silent (the
          // legacy weaponsHold flag is still honored alongside), free =
          // normal cadence, bombard = EVERY exchange — no cadence skip,
          // siege guns cycle at half cooldown. "Maximum fire" is a
          // mechanic, not a label. Defender units carry no mode (the
          // Chorus answers to its own doctrine).
          const fireMode = ui.squadFireMode[u.squadId] ?? "free";
          // RETURN FIRE (owner 2026-11-11): silent until fired upon —
          // the under-fire stamp is written where direct fire lands
          // (the exchange below and defender turret fire).
          const returnSilent =
            fireMode === "return" &&
            t - (squadUnderFireRef.current.get(u.squadId) ?? -Infinity) > RETURN_FIRE_WINDOW_S;
          const fireSilent = fireMode === "stop" || fireMode === "hold" || fireMode === "cease" || returnSilent;
          if (fireSilent || ui.squadStance[u.squadId]?.weaponsHold) continue;
          if (fireMode !== "bombard" && Math.random() < 0.55) continue;
          const wk = weaponKindFor(u.kind);
          const col = u.side === "attacker" ? "#ffd27a" : "#fda4af";
          if (wk === "siege") {
            // SIEGE (owner 2026-10-11): thunder guns don't instant-hit —
            // they lob a visible shell on a cooldown. You SEE it coming.
            // HOLD-FIRE: the commander silences the battery before
            // friendlies walk into the blast zone — one tap, instant.
            // Either the per-gun flag or the master panic switch.
            if (u.siegeHold || ui.siegeHoldAll) continue;
            if (t < (u.nextSiegeAt ?? 0)) continue;
            // MANUAL AIM: Hans's draggable targeter if placed (his guns
            // only — the Chorus aims its own). Else nearest enemy (legacy).
            // The guns walk fire to the aim point.
            const aim = u.side === "attacker" ? ui.siegeAim : null;
            let gx: number, gy: number, tierDiv = 1;
            if (aim) {
              gx = aim.x; gy = aim.y;
            } else {
              const tgt = focusFor(u) ?? nearestEnemy(u.x, u.y, u.side, engagementRangeWorld(u.kind));
              if (!tgt) { u.state = "holding"; continue; }
              gx = tgt.x; gy = tgt.y;
              tierDiv = tierPowerMult(tgt.tier);
            }
            u.nextSiegeAt = t + (fireMode === "bombard" ? SIEGE_COOLDOWN_S / 2 : SIEGE_COOLDOWN_S);
            const dist = Math.hypot(gx - u.x, gy - u.y);
            fx.lobShell(X(u.x), Y(u.y), X(gx), Y(gy), 1.0 + dist * 1.2, 1.2);
            battleSfx.tracer("snipe", u.x, u.y);
            const sh = fx.shells[fx.shells.length - 1];
            if (sh) {
              // THE EMP (owner, Nov 3 2026): a siege cannon cycles
              // electronically — a thunder standing in a hostile EMP
              // field lobs the judge's slowed power (§2.4: the cut the
              // beachhead judge deals to the strike's energy cycles).
              sh.dmg = (0.3 + Math.random() * 0.15) * (tierPowerMult(u.tier) / tierDiv) * empDealtMulForKind(fieldEmittersRef.current, u.x * METERS_PER_WORLD_UNIT, u.y * METERS_PER_WORLD_UNIT, u.side, u.kind);
              sh.side = u.side;
              // Dream siege crews: the shooter's flag rides the shell so
              // the impact's ledger entry carries the same bonuses.
              sh.dreamSrc = u.dream === true;
              // Ranked siege crews: the shooter's Halo attack factor
              // rides the shell the same way (troop-xp.ts).
              sh.rankSrcMul = rankAttackMul(u.rank);
              // WARMONGER THUNDER (capstones): radius incineration —
              // the flag rides the shell to the detonation's falloff.
              sh.srcWarmonger = isWarmonger(u);
              // The landing point in WORLD coords rides the shell too:
              // x2/y2 are canvas pixels for the arc's drawing, and the
              // detonation's meter-based falloff must measure from
              // here (wreck drive fix, Nov 1 2026).
              sh.wx = gx;
              sh.wy = gy;
            }
            continue;
          }
          const e = focusFor(u) ?? nearestEnemy(u.x, u.y, u.side, engagementRangeWorld(u.kind));
          if (!e) { u.state = "holding"; continue; }
          // Weapon identity (owner 2026-10-11): lasers read as beams,
          // kinetics as rapid-fire slug bursts. Same damage event.
          if (wk === "kinetic") fx.fireKinetic(X(u.x), Y(u.y), X(e.x), Y(e.y), col);
          else fx.fire(X(u.x), Y(u.y), X(e.x), Y(e.y), col);
          // PHASE-2 VOICES (owner's board): the kinetic troops sound
          // their picked takes — Bulwark the Vulcan, Reaver the distant
          // session, Longeye the single .50 crack-boom — scheduled by
          // the engine's sporadic stagger, so a pass of simultaneous
          // fire lands as individual weapons. Unseated kinds keep the
          // synth voices they had.
          if (u.kind === "bulwark" || u.kind === "reaver" || u.kind === "longeye") {
            battleSfx.shot(u.kind, u.x, u.y);
          } else {
            battleSfx.tracer("crack", u.x, u.y);
          }
          // Tiers are real: elites out-hit chaff and shrug off chaff fire.
          // Chorus doctrine (owner 2026-10-06): a holding defender takes ~12%
          // less — dug in, not yet engaged. Cover takes ~12% less. Flank it
          // or overwhelm it; the bonuses reward maneuver, they don't make
          // the line unbreakable.
          // Dealing fire is genuine contact too — the shooter is in the
          // fight from its first shot (commitment, owner 2026-10-14).
          u.exchangedAtS = t;
          // RETURN FIRE's stamp: an ATTACKER squad that takes direct
          // fire has been fired upon — its discipline may answer.
          if (e.side === "attacker" && u.side !== e.side) {
            squadUnderFireRef.current.set(e.squadId, t);
          }
          // The shooter's kind + Warmonger flag ride along (capstones:
          // a Warmonger Reaver's fire ignores the Aegis at the flush).
          dealDamage(e, (((0.015 + Math.random() * 0.03) * tierPowerMult(u.tier)) / tierPowerMult(e.tier)) * dmgTakenMul(e) * escortDealtMul(u.side) * squadDealtMul(u) * empDealtMulForKind(fieldEmittersRef.current, u.x * METERS_PER_WORLD_UNIT, u.y * METERS_PER_WORLD_UNIT, u.side, u.kind), u.dream === true, rankAttackMul(u.rank), u.kind, isWarmonger(u));
        }
        // Turret fire — per-turret modes (owner 2026-10-06). AUTO command:
        // every gun free-fires. Manual: held turrets stay silent while auto
        // turrets keep shooting and the gunner's own gun takes the lock.
        // Turrets are energy weapons: sustained beams.
        for (const tr of turretsRef.current) {
          if (tr.hp01 <= 0) continue;
          if (!turretFires(ui, tr.id)) continue;
          let target: SceneUnit | null = null;
          if (ui.gunnerId === tr.id && ui.gunTarget) {
            target = unitsRef.current.find((u) => u.id === ui.gunTarget && u.state !== "dead") ?? null;
          } else if (!ui.manual || turretModeOf(ui, tr.id) === "auto") {
            target = nearestEnemy(tr.x, tr.y, tr.side, 0.68);
          }
          // A beam turret with no target this pass holds nothing:
          // the ray is broken, and its next lock starts cold.
          if (!target) beamHoldRef.current.delete(tr.id);
          if (target) {
            tr.aim = Math.atan2(Y(target.y) - Y(tr.y), X(target.x) - X(tr.x));
            const tk = sceneTurretKind(tr);
            if (tk === "trebuchet") {
              // TREBUCHET (owner's siege doctrine): an arcing gun does
              // not beam — it LOBS a visible shell on its slow cycle,
              // the damage rides the shell and lands with it (the
              // detonation code below resolves it, splash and all).
              // The owner's takes ride the flight: trebuchet-c at the
              // launch, a whistle tag-along that sounds ONLY while
              // this shell is truly in the air (the landing splice
              // stops it). Off-cycle passes stay silent — rate of fire
              // is the piece's story.
              if (t < (trebuchetNextRef.current.get(tr.id) ?? 0)) continue;
              trebuchetNextRef.current.set(tr.id, t + (TURRETS[tk].cycleS || 14));
              const dist = Math.hypot(target.x - tr.x, target.y - tr.y);
              fx.lobShell(X(tr.x), Y(tr.y), X(target.x), Y(target.y), 1.0 + dist * 1.2, 1.2);
              battleSfx.shot("trebuchet", tr.x, tr.y);
              const sh = fx.shells[fx.shells.length - 1];
              if (sh) {
                // DAMAGE DESIGNATED (owner, Nov 2 2026): the trebuchet
                // shell's center is 0.75 on the troop scale — the
                // detonation below already lands it on the siege
                // falloff over its 20 m splash. (Was the generic
                // beam packet, 0.04–0.09.)
                sh.dmg = TREBUCHET_SHELL_DAMAGE;
                sh.side = tr.side;
                sh.wx = target.x;
                sh.wy = target.y;
                sh.streakId = battleSfx.streakStart(tr.x, tr.y, dist > 0.45);
              }
              continue;
            }
            // THE BEAM TURRET (Nov 23 2026): her ray is the one
            // turret fire here that is NOT a flat packet — it
            // deepens on the hold. Track this gun's hold on THIS
            // target; the packet scales by beamRampFactor of the
            // hold's age, and a target change starts it cold. Her
            // light burns whiter than the Lance's cyan.
            let beamMul = 1;
            if (tk === "beam-turret") {
              const hold = beamHoldRef.current.get(tr.id);
              if (!hold || hold.targetId !== target.id) {
                beamHoldRef.current.set(tr.id, { targetId: target.id, sinceS: t });
                beamMul = beamRampFactor(0);
              } else {
                beamMul = beamRampFactor(t - hold.sinceS);
              }
            } else {
              beamHoldRef.current.delete(tr.id);
            }
            fx.fire(X(tr.x), Y(tr.y), X(target.x), Y(target.y), tk === "beam-turret" ? "#e0faff" : "#a5f3fc");
            // PHASE-2 VOICES: seated turret kinds sound their picked
            // takes (Chaingun Turret = the burst trains, Plasma Lance
            // = the owner's recipe-5 build, Rocket Turret = the bank's
            // real distance ladder); unseated kinds keep the synth
            // turret voice they had.
            if (tk === "chaingun") battleSfx.shot("turret", tr.x, tr.y);
            else if (tk === "plasma-lance") battleSfx.shot("plasma", tr.x, tr.y);
            else if (tk === "beam-turret") battleSfx.shot("plasma", tr.x, tr.y);
            else if (tk === "rocket-turret") battleSfx.shot("bank", tr.x, tr.y);
            else battleSfx.tracer("turret", tr.x, tr.y);
            dealDamage(target, (0.04 + Math.random() * 0.05) * beamMul * dmgTakenMul(target) * escortDealtMul(tr.side) * empDealtMul(fieldEmittersRef.current, tr.x * METERS_PER_WORLD_UNIT, tr.y * METERS_PER_WORLD_UNIT, tr.side, turretWeaponKindFor(tk)));
          }
        }
        // The tick's damage resolves through the governor — scaled, capped
        // per squad, shields-first. No burst wipes.
        flushDamage();
      }

      // --- response squads: the holler (owner Nov 24 2026) ----------------
      // A squad taking a pounding — its attrition running well ahead
      // of every other squad on the field — hollers out for cover,
      // backup, reinforcements (response-holler.ts judges it: relative
      // attrition, present-tense fire, one voice at a time, cooldown
      // discipline). The call stands three ways at once: a critical
      // comms bubble sourced by the squad's name, a voice cue through
      // the voice engine (the squad leader's own voice where a
      // direction is defined for him, else the field voice), and a
      // pulse on the squad's figures so the commander SEES who is
      // calling. The guided drill carries no hustle comms (owner
      // ruling 2026-11-05) — the holler never fires there. The holler
      // only reports the need: a reserve answers it solely where the
      // player designed one into his formation (strategy boundary,
      // owner Nov 24 2026) — nothing here designates or moves one.
      if (!scene.guided && t - hollerCheckRef.current >= 0.5) {
        hollerCheckRef.current = t;
        const bySquad = new Map<string, SceneUnit[]>();
        for (const u of unitsRef.current) {
          const arr = bySquad.get(u.squadId) ?? [];
          arr.push(u);
          bySquad.set(u.squadId, arr);
        }
        const names = new Map(buildSquads(unitsRef.current).map((s) => [s.id, s.name]));
        const picture: SquadAttrition[] = [];
        for (const [squadId, members] of bySquad) {
          picture.push({
            squadId,
            side: members[0].side,
            name: names.get(squadId) ?? squadId,
            startStrength: members.reduce((s, u) => s + (u.entryHp01 ?? u.hp01), 0),
            nowStrength: members.reduce((s, u) => s + (u.state === "dead" ? 0 : u.hp01), 0),
            alive: members.filter((u) => u.state !== "dead").length,
            entered: members.some((u) => u.state !== "staging"),
            lastUnderFireS: squadUnderFireRef.current.get(squadId) ?? null,
          });
        }
        const call = pickHoller(picture, t, hollerLedgerRef.current);
        if (call) {
          hollerLedgerRef.current = recordHoller(hollerLedgerRef.current, call.squadId, t);
          postComms("holler", call.line, call.name);
          // The squad's voice where one is defined: its leader's —
          // the direction table resolves hero handles; without one,
          // the field voice (narrator direction) carries the call.
          const leaderUnit = unitsRef.current.find((u) => u.squadId === call.squadId && u.leader);
          const slug = leaderUnit?.name
            ? leaderUnit.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
            : "";
          const speakerId = slug && voiceDirectionFor(slug) ? slug : "narrator";
          voiceEngine.cue({
            id: `holler-${call.squadId}-${hollerLedgerRef.current.count}`,
            line: call.line,
            speaker: { id: speakerId },
          });
          const live = unitsRef.current.filter((u) => u.squadId === call.squadId && u.state !== "dead");
          if (live.length > 0) highlightRef.current = { units: live, until: t + 6 };
        }
      }

      // --- continuous voices + boots (Phase 2 — the Truth Law) ------------
      // The EMP and the Gravitron sound exactly while their weapon is
      // up in a live fight; boots sound exactly while troops are on
      // the move. Reported every frame; the engine edge-triggers the
      // loops and tracks the moving mass. Boots are additionally gated
      // off during APPROACH (owner, Nov 3 2026): deployment is silent
      // until touchdown — the gate is structural, not just a side
      // effect of units staging.
      {
        const fightLive = combatLive;
        const empT = fightLive
          ? turretsRef.current.find((tr) => tr.hp01 > 0 && sceneTurretKind(tr) === "emp-turret")
          : undefined;
        battleSfx.setEmitter("emp", !!empT, empT?.x ?? 0.5, empT?.y ?? 0.5);
        const gravT = fightLive
          ? turretsRef.current.find((tr) => tr.hp01 > 0 && sceneTurretKind(tr) === "graviton-turret")
          : undefined;
        battleSfx.setEmitter("gravitron", !!gravT, gravT?.x ?? 0.5, gravT?.y ?? 0.5);
        let mx = 0, my = 0, mn = 0;
        for (const u of unitsRef.current) {
          if (u.state === "advancing") { mx += u.x; my += u.y; mn++; }
        }
        battleSfx.setBoots(phase !== "approach" && mn > 0, mn ? mx / mn : 0.5, mn ? my / mn : 0.5);
      }

      // --- siege shells in flight: advance, detonate on landing -----------
      // The AoE joins the damage ledger — the governor still caps it, and
      // the next exchange tick flushes it (≤0.28s later, imperceptible).
      if (fx.shells.length > 0) {
        for (let i = fx.shells.length - 1; i >= 0; i--) {
          const sh = fx.shells[i];
          sh.t += sdt / sh.dur;
          if (sh.t >= 1) {
            fx.shells.splice(i, 1);
            // The flight is over — its whistle ends with it (Truth Law).
            if (sh.streakId !== undefined && sh.streakId >= 0) battleSfx.streakStop(sh.streakId);
            // The shell's landing point, in the two spaces that need
            // it: x2/y2 are canvas pixels (the drawing), wx/wy are
            // the world point the scene stamped at the lob (damage,
            // sfx spatialization, radar, replay all speak world).
            // Before the stamp existed, the world readers below were
            // handed pixel values and every falloff measured ~17,000 m
            // — shells hurt nothing (wreck drive fix, Nov 1 2026).
            const lx = sh.wx ?? sh.x2;
            const ly = sh.wy ?? sh.y2;
            // impact: the visual fireball roughly matches the 20m damage
            // radius — what the player sees lines up with what the sim does.
            // Boom radius is 46×scale px; 1 world unit = W() px pre-zoom.
            fx.explode(sh.x2, sh.y2, (SIEGE_SPLASH_R * W()) / 46);
            battleSfx.explosion(lx, ly, true);
            radarPing(lx, ly, "shell");
            replayEventsRef.current.push({ t: simTRef.current, kind: "shell", x: lx, y: ly });
            const dmg = sh.dmg ?? SIEGE_DMG;
            // Shells don't discriminate — friend and foe alike catch the blast.
            let ownCaught = 0;
            for (const v of unitsRef.current) {
              if (v.state === "dead" || v.state === "staging") continue;
              const dM = Math.hypot(v.x - lx, v.y - ly) * METERS_PER_WORLD_UNIT;
              // A Warmonger Thunder's shell incinerates its whole
              // radius — full damage inside it, none outside
              // (capstones siegeFalloffFor; normal shells fall off).
              const fall = siegeFalloffFor(sh.srcWarmonger === true, dM);
              if (fall <= 0) continue;
              if (sh.side && v.side === sh.side) ownCaught += 1;
              dealDamage(v, dmg * fall * dmgTakenMul(v) * escortDealtMul(sh.side ?? ""), sh.dreamSrc === true, sh.rankSrcMul ?? 1);
            }
            // TURRET WRECKS (owner 2026-10-31): a shell's blast is the
            // turret-killer — siege is the anti-structure fire of the
            // counter web, and before this seam a scene turret's hp01
            // NEVER moved: guns could not die in view, only vanish
            // from the roster between fights. A turret caught in the
            // splash takes the shell's own falloff, friend and foe
            // alike (shells don't discriminate). hp01 at 0 is the
            // destroyed verdict: the turret stops firing, stops being
            // targeted, and the renderers draw its wreck — which
            // STANDS on the field for the rest of the fight.
            for (const tr of turretsRef.current) {
              if (tr.hp01 <= 0) continue;
              const dM = Math.hypot(tr.x - lx, tr.y - ly) * METERS_PER_WORLD_UNIT;
              const fall = siegeFalloffFor(sh.srcWarmonger === true, dM);
              if (fall <= 0) continue;
              tr.hp01 = Math.max(0, tr.hp01 - dmg * fall);
              if (tr.hp01 <= 0) {
                replayEventsRef.current.push({ t: simTRef.current, kind: "turret-down", x: tr.x, y: tr.y });
                const downName = TURRETS[sceneTurretKind(tr)].name;
                postComms("siege", tr.side === "defender"
                  ? `Their ${downName} is down — a wreck on the field.`
                  : `Your ${downName} is destroyed — its wreck still holds the ground.`);
              }
            }
            // NAME THE MECHANIC when it bites (owner 2026-10-14): a rear
            // squad with Thunder firing through its own formation reads
            // as "my wave is attacking me" — the truth is owner-designed
            // splash, and the comms must say so instead of letting the
            // commander conclude betrayal. Throttled: once per 20 sim-s.
            if (ownCaught > 0 && sh.side && t - splashWarnAtRef.current > 20) {
              splashWarnAtRef.current = t;
              postComms("siege", sh.side === "attacker"
                ? `Your shells don't discriminate — splash caught ${ownCaught} of your own. Mind the aim point.`
                : `Chorus shells don't discriminate — their own splash caught ${ownCaught} of theirs.`);
            }
          }
        }
      }

      // --- live casualty matching: the engine's ticks kill units ----------
      // Throttled (owner 2026-10-11): the visual match can never burst-wipe —
      // one engine kill per side per ENGINE_KILL_GAP_S, and per squad per
      // SQUAD_KILL_GAP_S. Casualties tick up gradually, always.
      if (liveCasualties) {
        for (const side of ["attacker", "defender"] as const) {
          const want = Math.min(
            unitsRef.current.filter((u) => u.side === side).length,
            Math.round((liveCasualties[side] / Math.max(1, scene.troops[side])) * unitsRef.current.filter((u) => u.side === side).length),
          );
          const dead = unitsRef.current.filter((u) => u.side === side && u.state === "dead").length;
          if (want > dead && t - (engineKillAtRef.current[side] ?? -99) > ENGINE_KILL_GAP_S) {
            const cands = unitsRef.current
              .filter((u) => u.side === side && u.state !== "dead" && u.state !== "staging")
              .sort((a, b) => a.hp01 - b.hp01);
            const victim = cands[0];
            const lastSquadKill = squadKillAtRef.current.get(victim?.squadId ?? "") ?? -99;
            if (victim && t - lastSquadKill > SQUAD_KILL_GAP_S && Math.random() < 0.5) {
              engineKillAtRef.current[side] = t;
              squadKillAtRef.current.set(victim.squadId, t);
              killUnit(victim);
            }
          }
        }
      } else if (phase === "weapons-free" && !scene.guided) {
        // Demo curve: slow-burn attrition so the scene tells a longer story.
        // Tuned down (owner 2026-10-05): approach through first contact stays
        // near-bloodless, mid-battle mounts, late battle grinds — but the
        // field breaks at the casualty threshold before mutual annihilation.
        // GUIDED scenes are exempt (owner 2026-11-05): in the door's drill
        // a standing troop never bleeds for standing there — damage comes
        // only from real fire the player walked into, at his own pace.
        if (Math.random() < sdt * 0.3) {
          const cands = unitsRef.current.filter((u) => u.state === "engaged" || u.state === "holding");
          const v = cands[Math.floor(Math.random() * cands.length)];
          if (v) {
            dealDamage(v, (0.25 / tierPowerMult(v.tier)) * dmgTakenMul(v));
          }
        }
        // demo-curve damage joins the ledger — flushed on the next tick.
      }

      // --- Chorus doctrine: the survivor defends, then smells blood -------
      // G1–G4 hold and wait — the reserve commits when the player bleeds
      // (grade threshold) or a player vector breaks. G5 hunts: a spoiling
      // attack on a stalled/overextended advance, and envelopment when a
      // Bastion flank engages a weakened player flank. Checked ~2x/sec.
      const gradeSpec = CHORUS_GRADES[scene.chorusGrade ?? DEFAULT_CHORUS_GRADE];
      counterAccRef.current += sdt;
      if (combatLive && counterAccRef.current > 2) {
        counterAccRef.current = 0;
        // Orders stamp with the same command delay the player's squads wait
        // (symmetric movement rules), and every AI move is watched — living
        // Longeyes in the destination sector report it at ~50% of progress.
        const applyOrders = (orders: CounterattackOrder[], destVector: ManeuverVector) => {
          const byId = new Map(unitsRef.current.map((u) => [u.id, u]));
          const moved: SceneUnit[] = [];
          for (const o of orders) {
            const u = byId.get(o.unitId);
            if (!u || u.state === "dead") continue;
            // Unbounded map (slice 7): orders may land past the old hard walls.
            stampOrder(u, softClampX(o.tx), softClampY(o.ty), t);
            if (o.enterNow) u.enterAtS = Math.min(u.enterAtS, t); // commit NOW, not on schedule
            moved.push(u);
          }
          if (moved.length > 0) {
            const live = moved.filter((u) => u.state !== "dead");
            const cx = live.reduce((s, u) => s + u.x, 0) / live.length;
            const cy = live.reduce((s, u) => s + u.y, 0) / live.length;
            const tx = live.reduce((s, u) => s + u.tx, 0) / live.length;
            const ty = live.reduce((s, u) => s + u.ty, 0) / live.length;
            watchesRef.current.push({
              units: live, fromX: cx, fromY: cy, toX: tx, toY: ty,
              destVector, startsAt: t + ORDER_DELAY_S, reported: false,
            });
          }
          return moved.length > 0;
        };
        // 1. The bleed trigger — the reserve commits at the grade's threshold.
        if (!counterRef.current) {
          const ev = evaluateCounterattack(unitsRef.current, gradeSpec.counterThreshold);
          if (ev.trigger && ev.weakestVector) {
            const orders = counterattackOrders(unitsRef.current, gradeSpec.counterThreshold);
            if (orders.length > 0 && applyOrders(orders, ev.weakestVector)) {
              counterRef.current = true;
              postComms("counter", "");
              battleSfx.flankCrash();
            }
          }
        }
        // 2. G5 hunts: spoiling attack on a stalled/overextended advance.
        if (gradeSpec.hunts && !spoilingRef.current && !counterRef.current) {
          const sp = evaluateSpoilingAttack(unitsRef.current, t, phase);
          if (sp.trigger && sp.targetVector) {
            const orders = spoilingAttackOrders(unitsRef.current, sp.targetVector);
            if (orders.length > 0 && applyOrders(orders, sp.targetVector)) {
              spoilingRef.current = true;
              postComms("spoiling", "");
              battleSfx.flankCrash();
            }
          }
        }
        // 3. G5 envelopment: engaged flanks swing AROUND weakened player flanks.
        if (gradeSpec.hunts) {
          for (const env of evaluateEnvelopment(unitsRef.current)) {
            if (envelopRef.current[env.flank]) continue;
            const flankUnits = unitsRef.current.filter(
              (u) => u.side === "defender" && u.vector === env.flank && u.state === "engaged",
            );
            if (flankUnits.length === 0) continue;
            envelopRef.current[env.flank] = true;
            for (const u of flankUnits) {
              stampOrder(u, softClampX(env.tx + (Math.random() - 0.5) * 0.06), softClampY(env.ty + (Math.random() - 0.5) * 0.06), t);
            }
            const cx = flankUnits.reduce((s, u) => s + u.x, 0) / flankUnits.length;
            const cy = flankUnits.reduce((s, u) => s + u.y, 0) / flankUnits.length;
            watchesRef.current.push({
              units: flankUnits, fromX: cx, fromY: cy, toX: env.tx, toY: env.ty,
              destVector: env.flank, startsAt: t + ORDER_DELAY_S, reported: false,
            });
            const side = env.flank === "FLANK_LEFT" ? "left" : "right";
            postComms("envelop", side);
          }
        }
      }

      // --- Longeye movement reports (owner 2026-10-06): positional ---------
      // An enemy move is watched from step-off; at ~50% of its progress the
      // player's Longeyes report it — but ONLY if they hold the destination
      // sector (same-vector rule). No eyes on that vector = silent: the
      // player only sees the maneuver when it arrives.
      for (const w of watchesRef.current) {
        if (!watchShouldReport(w, t)) continue;
        w.reported = true;
        // THE ALL-SEEING EYE (capstones): a living Warmonger Longeye
        // anywhere on the field reports EVERY vector — his sector
        // limit is dead. Sector-bound eyes still report their own.
        if (hasLongeyeCover(unitsRef.current, w.destVector as ManeuverVector) || hasAllSeeingEye(unitsRef.current)) {
          // Highlight the moving squad + a direction vector (fixed length —
          // it shows the squad and its direction, never a perfect
          // destination readout). Arrow + ping + log = the heads-up.
          const live = w.units.filter((u) => u.state !== "dead");
          const cx = live.reduce((s, u) => s + u.x, 0) / live.length;
          const cy = live.reduce((s, u) => s + u.y, 0) / live.length;
          const dx = w.toX - w.fromX;
          const dy = w.toY - w.fromY;
          const d = Math.hypot(dx, dy) || 1;
          arrowRef.current = {
            x: cx, y: cy,
            dx: (dx / d) * REPORT_ARROW_LEN,
            dy: (dy / d) * REPORT_ARROW_LEN,
            until: t + 6,
          };
          highlightRef.current = { units: live, until: t + 6 };
          postComms("movement", vecShort(w.destVector as ManeuverVector).toUpperCase());
        }
        // else: no eyes on that vector — the maneuver completes silently.
      }
      if (watchesRef.current.length > 12) watchesRef.current = watchesRef.current.slice(-12);

      // --- scout flyby: the approach-phase intel gamble -------------------
      // 80% the sweep completes and the Chorus disposition is revealed;
      // 20% the scout is shot down (seeded — deterministic for replays) and
      // the player deploys blind. Terrain is mapped from the air either way.
      const scoutNow = scoutStatusAt(scene.seed, t);
      if (scoutNow !== scoutRef.current) {
        scoutRef.current = scoutNow;
        if (scoutNow === "revealed") {
          rosterPushRef.current(true);
          setRevealed(true);
          postComms("scout-ok", "");
          // Hans 2026-10-12: the scout's intel feeds the ENEMY FORCES
          // window — per-squad composition for target assignment.
          try {
            const intel = buildEnemyIntel(
              unitsRef.current
                .filter((u) => u.side === "defender")
                .map((u) => ({ squadId: u.squadId, kind: u.kind, alive: u.state !== "dead" })),
            );
            setScoutIntel(intel.length > 0 ? intel : DEMO_ENEMY_INTEL);
            // Owner 2026-10-13: the intel window must NOT slam open over
            // the squads window mid-command (on phone geometry both are
            // the same full-screen rect — the auto-open buried every
            // squad control under an empty intel panel and taps read as
            // dead). It waits in the tray; the comms bubble announces it
            // and the launcher/tray chip summons it.
            openWindow("battle-enemy-forces", { titleFallback: "Enemy Forces", background: true, props: { battleId: scene.id } });
          } catch {
            /* intel is best-effort — the battle runs without it */
          }
        } else if (scoutNow === "lost") {
          postComms("scout-lost", "");
          // Flak kill at the shoot-down point — the sweep visual dies here.
          const kp = (SHOOTDOWN_S - FLYBY_START_S) / (REVEAL_S - FLYBY_START_S);
          battleSfx.explosion(0.75 + 0.35 * Math.sin(kp * Math.PI * 2), 1.35 - kp * 1.15, true);
        }
      }
      // Scout lost: the player meets them at first contact. The disposition
      // becomes visible when the lines meet (T+75) — but there's no intel
      // bonus: the grade stayed hidden through the whole positioning window.
      if (scoutRef.current === "lost" && t >= 75) {
        scoutRef.current = "revealed";
        rosterPushRef.current(true);
        setRevealed(true);
      }

      // --- battle clock: the shared timeline (owner 2026-10-06) ------------
      // From weapons-free the attacker has BATTLE_CLOCK_BUDGET_S sim-seconds
      // (the clock is the timeline running out, not a punishment). Every
      // ESCALATION_INTERVAL_S the defense holds, a reinforcement wave feeds
      // the weakest defensive vector (capped). The ~65% casualty break still
      // resolves bloody battles the old way — this is the backstop.
      // GUIDED scenes never enter this block (owner 2026-11-05): no waves
      // land on a schedule, no warnings count down, and the clock can never
      // fail the drill — a new player may take half an hour, and that's fine.
      if (phase === "weapons-free" && !victorRef.current && !scene.guided) {
        const wfAtS = SCENE_PHASES.find((p) => p.phase === "weapons-free")?.atS ?? 90;
        const due = waveDueAt(t - wfAtS, waveRef.current);
        if (due > 0) {
          waveRef.current = due;
          landWave(due);
        }
        const remaining = CLOCK_END_S - t;
        if (remaining <= 180 && !warn3Ref.current) {
          warn3Ref.current = true;
          postComms("clock-3", "");
        }
        if (remaining <= 60 && !warn1Ref.current) {
          warn1Ref.current = true;
          postComms("clock-1", "");
        }
        if (remaining <= 0 && !clockFailRef.current) {
          clockFailRef.current = true;
          victorRef.current = "defender";
          setResolvedSide("defender");
          postComms("clock-end", "");
          battleSfx.victor(false);
          finalizeReplay("defender");
        }
      }

      // --- logistics autopilot: jamming rings + target painting -----------
      jamAcc += sdt;
      if (ui.logisticsFx && jamAcc > 1.4) {
        jamAcc = 0;
        for (const u of unitsRef.current) {
          if (u.kind !== "warden" || u.state === "dead" || u.state === "staging") continue;
          fx.jam(X(u.x), Y(u.y));
          if (Math.random() < 0.6) {
            const e = nearestEnemy(u.x, u.y, u.side, 0.6);
            if (e) {
              e.painted = true;
              fx.paint(X(u.x), Y(u.y), X(e.x), Y(e.y));
            }
          }
        }
      }
      fx.sweepOn = phase === "contact";
      fx.update(sdt); // fx runs on sim time — tracers/explosions slow with the battle

      // --- camera: tactical overhead ↔ low cams ----------------------------
      // The mode lives in the shared store; the rig eases toward its target
      // (~1s exponential glide — no jarring cuts). "ground" rides in the
      // dirt with the troops and follows the friendly advance: the centroid
      // of attackers on the move. "command" is the command-ship POV (owner
      // 2026-10-12) — a 140ft hover looking forward; FREE CAMERA (owner
      // 2026-11-02): its visible camera is the POV ship, whose position is
      // the player's alone (see the POV block below) — the rig anchor in
      // command mode only shadows the ship so the audio listener sits
      // under his eye. Player zoom (pinch/wheel — the buttons are gone,
      // owner 2026-11-02) multiplies the mode zoom; drag-scroll pans.
      const cam = camRef.current;
      const ground = ui.cameraMode === "ground";
      const hover = ui.cameraMode === "command";
      const lowCam = ground || hover;
      if (lowCam && !cam.wasGround) {
        cam.gx = cam.ax;
        cam.gy = cam.ay;
      }
      if (!lowCam && cam.wasGround) {
        // Coming back up: the tactical anchor starts where the follow-cam
        // left off — no jump, and the player pans from there.
        cam.uax = cam.ax;
        cam.uay = cam.ay;
      }
      cam.wasGround = lowCam;
      // Recenter token (double-tap / Recenter button — the player's own
      // acts only; nothing automatic ever bumps this): reset pan + zoom.
      if (ui.mapNonce !== cam.reNonce) {
        cam.reNonce = ui.mapNonce;
        cam.uax = WORLD_CX;
        cam.uay = WORLD_CY;
        cam.pox = 0;
        cam.poy = 0;
        povRef.current.tHeading = 0;
        povRef.current.tPitch = 0;
        // FREE CAMERA: his Recenter returns the ship to its opening
        // seat — snapped, like every POV position change.
        const pvR = povRef.current;
        pvR.tx = pvR.seatX;
        pvR.ty = pvR.seatY;
        pvR.cam.x = pvR.seatX;
        pvR.cam.y = pvR.seatY;
        // THE ORBIT comes home with her: azimuth to the standing
        // north-facing read, elevation to the Ground Standard, and
        // the orbit center back to the seat's own center point — all
        // snapped in the same act, so the derived ship IS the seat.
        pvR.az = 0;
        pvR.el = POV_DEFAULTS.pitch;
        pvR.cam.heading = 0;
        pvR.cam.pitch = POV_DEFAULTS.pitch;
        pvR.cam.h = POV_HOVER_UNITS;
        pvR.cx = pvR.seatX;
        pvR.cy = pvR.seatY - povOrbitReach(POV_DEFAULTS.pitch);
        if (ui.zoomLevel !== 1) setZoomLevel(1);
      }
      // User zoom multiplies the mode zoom; the low cams clamp tighter so
      // the follow-cam still reads. Tactical fit zoom frames the whole field.
      const wide = W() > H();
      const uz = ground
        ? Math.min(ui.zoomLevel, GROUND_ZOOM_MAX)
        : hover
          ? Math.min(ui.zoomLevel, COMMAND_ZOOM_MAX)
          : ui.zoomLevel;
      const modeZoom = ground
        ? WORLD_FIT_ZOOM * (wide ? 3.2 : 2.6)
        : hover
          ? WORLD_FIT_ZOOM * (wide ? 2.35 : 1.95)
          : WORLD_FIT_ZOOM;
      const targetZoom = modeZoom * uz;
      // Grazing angles: ground 0.78; the hover looks FORWARD — more squash.
      const targetYsq = ground ? 0.78 : hover ? 0.68 : 1;
      const targetFy = ground ? (wide ? 0.62 : 0.55) : hover ? (wide ? 0.6 : 0.55) : 0.5;
      // Ground follows the southern advance: the attacker's centroid.
      let anx = WORLD_CX;
      let any = 1.0;
      let nn = 0;
      for (const u of unitsRef.current) {
        if (u.side !== "attacker" || u.state === "dead" || u.state === "staging") continue;
        if (u.state !== "advancing" && u.state !== "engaged" && u.state !== "holding") continue;
        anx += u.x; any += u.y; nn++;
      }
      if (nn > 0) { anx /= nn; any /= nn; }
      const halfW = WORLD_W / 2 / targetZoom;
      const halfH = WORLD_H / 2 / (targetZoom * targetYsq);
      let tax: number;
      let tay: number;
      if (lowCam) {
        if (hover) {
          // FREE CAMERA (owner 2026-11-02): command mode's visible camera
          // is the POV ship — the player's, untied below. The rig anchor
          // here no longer follows the centroid either; it shadows the
          // ship's ground position so what reads this anchor (the audio
          // listener above all) sits under the player's eye, not his
          // troops. The shared follow is untied for command; ground
          // keeps it (next branch).
          tax = clampAnchor(povRef.current.cam.x, halfW, WORLD_W, WORLD_CX);
          tay = clampAnchor(povRef.current.cam.y, halfH, WORLD_H, WORLD_CY);
        } else {
          // Ground mode: follow the advance, plus the player's pan
          // offset — clamped tight so a pan never leaves the fighting.
          // The dirt-rider seat rides with the troops by design.
          tax = clampAnchor(anx + cam.pox, halfW, WORLD_W, WORLD_CX);
          tay = clampAnchor(any + cam.poy, halfH, WORLD_H, WORLD_CY);
        }
      } else {
        // Tactical pans the FIELD (deployment zone + maneuver margin),
        // not the zone alone — see clampFieldAnchor. Clamped to the
        // zone, the default framing pinned the anchor dead-center and
        // no drag ever moved the view (owner 2026-10-24).
        tax = clampFieldAnchor(cam.uax, halfW, FIELD_HI_X);
        tay = clampFieldAnchor(cam.uay, halfH, FIELD_HI_Y);
      }
      const k = 1 - Math.exp(-dt * 3.4);
      cam.zoom += (targetZoom - cam.zoom) * k;
      cam.ysq += (targetYsq - cam.ysq) * k;
      cam.fy += (targetFy - cam.fy) * k;
      cam.ax += (tax - cam.ax) * k;
      cam.ay += (tay - cam.ay) * k;

      // --- POV phase 2: the true-perspective command camera ---------------
      // FREE CAMERA (owner ruling, Nov 2 2026 — stranger run #2). The ship
      // NO LONGER follows the friendly advance: the old code recomputed
      // its target from the live attacker centroid every frame and eased
      // the ship behind the troops forever — "it's shoving me in one
      // direction and I have no way of breaking free." Now the sim never
      // moves this ship. The ONE automatic act left is the opening seat,
      // once per battle: computed the old way from the deployment (all
      // living attackers incl. staging, +0.44 behind, the old clamps —
      // the framing the owner graded in the POV lift) and SNAPPED to, so
      // from the first frame the ship sits at the Ground Standard seat,
      // perfectly still, until his hand moves it. Position changes are
      // snaps, never eases — an ease tail is momentum, and his control
      // model is fingers only: "hand down, move across the screen,
      // scroll… not even swipe." Pinch/wheel/buttons zoom the
      // TELESCOPE (owner, Nov 12 2026): pure magnification about the
      // screen's center — the ship never rides an altitude and the
      // pitch never follows the zoom (povVfovForZoom owns the map).
      // The look itself is the ORBIT below (same day's ruling): his
      // azimuth and elevation about the center ground point.
      if (hover) {
        const pv = povRef.current;
        if (!pv.seated) {
          let sx = WORLD_CX;
          let sy = 1.0;
          let sn = 0;
          for (const u of unitsRef.current) {
            if (u.side !== "attacker" || u.state === "dead") continue;
            sx += u.x;
            sy += u.y;
            sn++;
          }
          if (sn > 0) {
            sx /= sn;
            sy /= sn;
          }
          pv.seatX = Math.max(-0.1, Math.min(WORLD_W + 0.1, sx));
          pv.seatY = Math.max(0.55, Math.min(WORLD_H + 0.18, sy + 0.44));
          pv.tx = pv.seatX;
          pv.ty = pv.seatY;
          pv.cam.x = pv.seatX;
          pv.cam.y = pv.seatY;
          // THE ORBIT starts at the seat: azimuth 0, the standard
          // elevation, and the orbit center is the seat's own center
          // point — the derivation below returns this exact seat.
          pv.az = 0;
          pv.el = POV_DEFAULTS.pitch;
          const seatCenter = povOrbitCenter(pv.cam);
          pv.cx = seatCenter.x;
          pv.cy = seatCenter.y;
          pv.seated = true;
        }
        // TELESCOPE (owner, Nov 12 2026 — the altitude ride is STRUCK):
        // zoom is pure magnification: the vfov glides to
        // povVfovForZoom's value about the screen's exact center, so
        // the ground point under the center grows/shrinks IN PLACE
        // under the center. Nothing about the zoom has a vote on the
        // ship's position or the look's angle — no leveling, no
        // descent, no plane ride.
        const tVfov = povVfovForZoom(ui.zoomLevel);
        const kp = 1 - Math.exp(-dt * 2.6);
        pv.cam.vfov += (tVfov - pv.cam.vfov) * kp;
        if (Math.abs(tVfov - pv.cam.vfov) < 0.0005) pv.cam.vfov = tVfov;
        // THE ORBIT (owner, Nov 12 2026 — X, Y and Z): the look eases
        // toward HIS orbit state — heading along the SHORTEST arc to
        // azimuth + his fine look offset, pitch to elevation + his
        // fine look offset — and the ship is then DERIVED from the
        // orbit center (cx, cy) at the eased angles: she hangs on the
        // orbit sphere about the point he is looking at, so a swing
        // never moves the thing he is looking at. The ease is the
        // rig's own (the same glide the mode flips use — no jarring
        // cuts) and it is NOT momentum: the targets move only under
        // his fingers, the ease only follows them, and at rest the
        // derivation is bit-identical frame to frame — the parked
        // camera does not drift a hair (Camera Freedom Law).
        const kl = 1 - Math.exp(-dt * 5);
        const dHead = wrapPovAngle(pv.az + pv.tHeading - pv.cam.heading);
        pv.cam.heading += dHead * kl;
        if (Math.abs(dHead) < 0.0005) pv.cam.heading = wrapPovAngle(pv.az + pv.tHeading);
        const pitchTarget = pv.el + pv.tPitch;
        const dPitch = pitchTarget - pv.cam.pitch;
        pv.cam.pitch += dPitch * kl;
        if (Math.abs(dPitch) < 0.0005) pv.cam.pitch = pitchTarget;
        pv.cam.h = povOrbitHeight(pv.cam.pitch);
        const ship = povOrbitShip(pv.cx, pv.cy, pv.cam.heading, pv.cam.pitch);
        pv.tx = ship.x;
        pv.ty = ship.y;
        pv.cam.x = ship.x;
        pv.cam.y = ship.y;
      }

      // Seamless-world audio LOD (spec §5, slice 5's real API): the current
      // zoom band drives the battle bus — Z1 orbit silent … Z4 ground full.
      // Standalone scenes sit at Z4, so the soundscape is unchanged there.
      battleSfx.setZoomAudioLevel(audioBandFor(bandForContinuumScale(continuumScaleRef.current)));

      // --- low-cam texture: dust under the advance, near-miss tracers -----
      // From the command ship the same tracers rip PAST THE CANOPY — the
      // near-camera streak is what sells the hover.
      if (lowCam) {
        for (const u of unitsRef.current) {
          if (u.side === "attacker" && u.state === "advancing" && Math.random() < sdt * 7) {
            fx.dust(X(u.x), Y(u.y));
          }
        }
        if (combatLive && Math.random() < sdt * 2.2) {
          // A tracer rips across the frame near the camera.
          const jx = (Math.random() - 0.5) * 0.3;
          const jy = (Math.random() - 0.5) * 0.24;
          const x1 = (cam.ax + jx - 0.22) * W();
          const x2 = (cam.ax + jx + 0.22) * W();
          const y = (cam.ay + jy) * H();
          fx.tracers.push({
            x1, y1: y, x2, y2: y + (Math.random() - 0.5) * 30,
            life: 0.3, maxLife: 0.3,
            color: Math.random() < 0.5 ? "#ffd27a" : "#fda4af",
            width: 3,
            kind: "beam",
          });
        }
      }

      // --- clock state (throttled) -----------------------------------------
      clockAcc += dt;
      if (clockAcc > 0.25) {
        clockAcc = 0;
        setClock(t);
        // SQUADS panel: refresh living strength only when it changed.
        // The eye glyph follows living Longeyes per squad (positional
        // coverage — the key includes eye counts so a dead eye updates it).
        const squads = buildSquads(unitsRef.current).filter(isDrivable);
        const key = squads
          .map(
            (s) =>
              `${s.id}:${s.unitIds.length}:${squadEyeCount(unitsRef.current, s.id)}:${unitsRef.current.some((u) => u.squadId === s.id && u.state === "staging" && u.onCall) ? 1 : 0}`,
          )
          .join(",");
        if (key !== squadAliveRef.current) {
          squadAliveRef.current = key;
          registerSquads(
            squads.map((s) => ({
              id: s.id,
              name: s.name,
              alive: s.unitIds.length,
              // Casualties must VISIBLY add up: total is the ORIGINAL
              // headcount, frozen at battle start — not the shrinking living
              // count (owner 2026-10-11).
              total: squadTotalRef.current.get(s.id) ?? s.unitIds.length,
              eyes: squadEyeCount(unitsRef.current, s.id) > 0,
              onCallReserve: unitsRef.current.some(
                (u) => u.squadId === s.id && u.state === "staging" && u.onCall,
              ),
              hasThunders: s.unitIds.some((id) => {
                const u = unitsRef.current.find((w) => w.id === id);
                return u !== undefined && u.kind === "thunder" && u.state !== "dead";
              }),
              // Longest living reach, from the one living range
              // table — same read as the founding registration.
              rangeM: s.unitIds.reduce((r, id) => {
                const u = unitsRef.current.find((w) => w.id === id);
                return u !== undefined && u.state !== "dead" ? Math.max(r, troopRangeM(u.kind)) : r;
              }, 0),
            })),
          );
        }
        // WIDE PICTURE strength read: living / committed headcount per
        // side, so the HUD can read the fight at any zoom. The defender
        // aggregate stays unpublished until the scout reveals them —
        // the same gate as the intel below.
        {
          const fsA = { alive: 0, total: 0 };
          const fsD = { alive: 0, total: 0 };
          for (const u of unitsRef.current) {
            const b = u.side === "attacker" ? fsA : fsD;
            b.total += 1;
            if (u.state !== "dead") b.alive += 1;
          }
          registerForceStrength({
            attacker: fsA,
            defender: scoutRef.current === "revealed" ? fsD : null,
          });
        }
        // ITEMIZED ENEMY INTEL (owner 2026-10-13): one row per living
        // enemy unit for the target list — class, health, distance to the
        // nearest living friendly. Published only once the scout has
        // revealed the enemy (the same gate as the aggregate intel);
        // before that the list stays empty rather than leaking the field.
        if (scoutRef.current === "revealed") {
          const friendlies = unitsRef.current.filter(
            (u) => u.side === "attacker" && u.state !== "dead" && u.state !== "staging",
          );
          const intel: EnemyUnitIntel[] = [];
          for (const u of unitsRef.current) {
            if (u.side !== "defender") continue;
            if (u.state === "dead" || u.state === "staging" || u.state === "descending") continue;
            let best = Infinity;
            for (const f of friendlies) {
              const d = Math.hypot(f.x - u.x, f.y - u.y);
              if (d < best) best = d;
            }
            intel.push({
              id: u.id,
              kind: u.kind,
              squadId: u.squadId,
              hp01: Math.round(u.hp01 * 100) / 100,
              distM: best === Infinity ? 0 : Math.round(best * METERS_PER_WORLD_UNIT),
              ...(u.leader ? { leader: true } : {}),
              ...(u.name ? { name: u.name } : {}),
            });
          }
          registerEnemyUnitIntel(intel);
        } else if (sceneUISnapshot().enemyUnitIntel.length > 0) {
          registerEnemyUnitIntel([]);
        }
        // WARDEN SHIELDS (owner 2026-10-11): living Wardens project a shield
        // umbrella over nearby friendlies. Shield max derives from the
        // covering Warden count; it regenerates while covered and collapses
        // the moment the Wardens die. No Warden = no shield, armor+hull only.
        const wardens = unitsRef.current.filter(
          (w) => w.kind === "warden" && w.state !== "dead" && w.state !== "staging",
        );
        for (const u of unitsRef.current) {
          if (u.state === "dead" || u.state === "staging") {
            u.wardenCover = 0;
            continue;
          }
          let cover = 0;
          // TROOP RANKS role flavor (design §2): a Warden's Halo
          // radiates shield — +20% shield given off per Halo — so the
          // umbrella's strength sums each covering Warden's rank
          // factor (troop-xp.ts rankShieldMul), not just their count.
          let coverStrength = 0;
          for (const w of wardens) {
            if (w.side !== u.side) continue;
            if (Math.hypot(w.x - u.x, w.y - u.y) < SHIELD_RADIUS) {
              cover++;
              coverStrength += rankShieldMul(w.rank);
              if (cover >= 3) break;
            }
          }
          u.wardenCover = cover;
          if (cover > 0) {
            // THE FIELDS AT THE UMBRELLA (owner, Nov 3 2026): a hostile
            // Graviton tears the pool before it drinks — the max this
            // umbrella can hold is the torn max, and a standing shield
            // above it is pulled down to it (field-effects tornShieldMax,
            // the judge's GRAVITON_TEAR_FRAC). A hostile EMP stops the
            // re-forming outright: no seed, no regen — the shield can
            // only be spent while the field holds the unit (§2.4).
            const max = tornShieldMax(
              Math.min(SHIELD_MAX, SHIELD_PER_WARDEN * coverStrength),
              u.gravField === true,
            );
            u.shieldMax = max;
            const cur = u.shield01 ?? 0;
            if (u.empField === true) {
              u.shield01 = Math.min(cur, max);
            } else {
              // fresh coverage seeds at half — the bubble visibly snaps on;
              // after that it regens toward max while the Wardens live.
              u.shield01 = Math.min(max, cur + (cur <= 0 ? max * 0.5 : SHIELD_REGEN * 0.25));
            }
          } else {
            u.shield01 = 0;
            u.shieldMax = 0;
          }
        }
        // WARMONGER WARDEN — FIELD REGEN (owner Oct 22 2026 —
        // war/capstones.ts): on this same umbrella tick, a Warmonger
        // Warden mends the troops around him — wounds close over time
        // up to the health they entered with; the dead stay dead.
        wardenRegenTick(unitsRef.current);
        // Radar snapshot — the minimap reads the same field.
        pushRadarFrame(unitsRef.current, turretsRef.current);
        // Radar-tap destination (owner 2026-10-12): the HUD radar queues a
        // move for an armed squad — route it through the normal order judge.
        const pendingDest = takePendingMoveDest();
        if (pendingDest) {
          setSelectedSquad(pendingDest.squadId);
          issueOrder(pendingDest.squadId, pendingDest.x, pendingDest.y);
        }
        // Rejection toast + order ping expire on their own.
        const nowMs = performance.now();
        if (toastRef.current && nowMs - toastRef.current.born > 8000) toastRef.current = null;
        if (orderPingRef.current && t - orderPingRef.current.atS > 4) orderPingRef.current = null;
      }

      render(ctx, phase);
      raf = requestAnimationFrame(step);
    };

    const render = (c: CanvasRenderingContext2D, phase: ScenePhase) => {
      const ui = sceneUISnapshot();
      const cam = camRef.current;
      const ground = ui.cameraMode !== "tactical"; // any low cam (ground / command hover)
      // POV phase 2: "command" renders through the true perspective
      // camera (renderPov below) — the top-down block is the else branch.
      const povMode = ui.cameraMode === "command";
      // Night factor: auto from battle longitude, or manual override.
      const night = ui.dayNight === "auto" ? sceneNightFactor(scene.lonDeg, Date.now()) : ui.dayNight === "night" ? 1 : 0;
      // Slice 12 — Z3 battle overview: below Z4 the battle renders unit
      // shapes + tracers, never full models. Standalone scenes stay Z4
      // (full detail), so today's look is unchanged outside the continuum.
      const overviewShapes = detailForBand(bandForContinuumScale(continuumScaleRef.current)) === "shapes";
      const w = W();
      const h = H();
      const s = S();
      // Directional sprites: refresh headings/buckets before anything draws.
      updateFacings();
      c.save();
      c.scale(dpr(), dpr());
      // Explosions hit harder down at ground level.
      const sh = fx.shake(ground ? 16 : 9);
      c.translate(sh.x, sh.y);

      // Per-kind fallback glyph, traced as a path (caller sets paint + fills).
      // Square = Bulwark, triangle = Reaver, diamond = Longeye,
      // hexagon = Thunder, dot = Warden/dropship. Wrecks reuse it dimmed so
      // the fallen keep their identity (owner 2026-10-05: every icon named,
      // even the wrecks). Shared by the top-down block and the POV renderer.
      const traceKindGlyph = (u: SceneUnit, x: number, y: number, rr: number) => {
        c.beginPath();
        if (u.kind === "bulwark") {
          c.rect(x - rr, y - rr, rr * 2, rr * 2);
        } else if (u.kind === "reaver") {
          c.moveTo(x, y - rr);
          c.lineTo(x + rr, y + rr);
          c.lineTo(x - rr, y + rr);
          c.closePath();
        } else if (u.kind === "longeye") {
          c.moveTo(x, y - rr);
          c.lineTo(x + rr, y);
          c.lineTo(x, y + rr);
          c.lineTo(x - rr, y);
          c.closePath();
        } else if (u.kind === "thunder") {
          for (let i = 0; i < 6; i++) {
            const a = Math.PI / 6 + (i * Math.PI) / 3;
            const gx = x + rr * Math.cos(a);
            const gy = y + rr * Math.sin(a);
            if (i === 0) c.moveTo(gx, gy);
            else c.lineTo(gx, gy);
          }
          c.closePath();
        } else {
          // warden: ring; dropship/turret: dot.
          c.arc(x, y, rr, 0, Math.PI * 2);
        }
      };

      // =============== POV phase 2: TRUE perspective renderer ===============
      // The command ship at 140ft looking FORWARD (owner 2026-10-12 — phase
      // 1's squashed map was rejected: "still a straight up shot from the
      // map"). Sky + horizon, a world-locked perspective ground plane, then
      // every unit as its real SKIN — billboarded sprite, distance-scaled,
      // painter-sorted far→near, at FULL CLARITY to the horizon (the
      // atmospheric depth haze was struck by the owner 2026-11-09: "get
      // rid of this fog of war" — the field renders sharp end to end).
      // Near troops are
      // LARGE; the enemy shrinks across the field. Same sim, same fx —
      // projected through the pinhole (game/war/pov-projection.ts).
      const POV_UNIT_H: Record<string, number> = {
        bulwark: 0.04, reaver: 0.037, longeye: 0.03, thunder: 0.056,
        warden: 0.05, dropship: 0.085, turret: 0.046,
      };
      const POV_HAZE_DAY = "206,196,168";
      const POV_HAZE_NIGHT = "26,32,58";

      const renderPov = (ph: ScenePhase, nightF: number) => {
        const cam = povRef.current.cam;
        const hz = horizonY(cam, h);
        const hazeRGB = nightF > 0.5 ? POV_HAZE_NIGHT : POV_HAZE_DAY;
        const focal = h / 2 / Math.tan(cam.vfov / 2);
        const fx2w = (v: number) => v / w; // fx space → world x
        const fy2w = (v: number) => v / h; // fx space → world y
        const P = (wx: number, wy: number, wz = 0) => projectPoint(cam, w, h, wx, wy, wz);
        let groundTopRow = Infinity; // the highest row the ground bands paint (the horizon strip reads it)
        const a01 = (life: number, max: number) => Math.max(0, Math.min(1, life / max));
        // A world-space segment drawn through the projection (sampled, so
        // an endpoint behind the keel can't smear the line across frame).
        const projLine = (x1: number, y1: number, x2: number, y2: number, wz = 0, segs = 10) => {
          let started = false;
          for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const p = P(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, wz);
            if (!p.visible) { started = false; continue; }
            if (!started) { c.moveTo(p.sx, p.sy); started = true; }
            else c.lineTo(p.sx, p.sy);
          }
        };
        const dropWz = (u: SceneUnit): number => {
          if (u.state === "descending" && u.dropAtS !== undefined) {
            const el = simTRef.current - u.dropAtS;
            return Math.max(0, 0.34 * (1 - el / 1.1));
          }
          return 0;
        };

        // --- sky ---------------------------------------------------------
        const sky = c.createLinearGradient(0, 0, 0, Math.max(1, hz));
        if (nightF > 0.5) {
          sky.addColorStop(0, "#05070f");
          sky.addColorStop(1, "#141c33");
        } else {
          sky.addColorStop(0, "#5f7d95");
          sky.addColorStop(0.7, "#9db0ab");
          sky.addColorStop(1, "#d8c9a3");
        }
        c.fillStyle = sky;
        c.fillRect(0, 0, w, Math.max(0, hz + 1));
        // Ember glow low on the horizon — the Wastes burn in the distance.
        const glowOff = Math.max(-w * 0.4, Math.min(w * 1.4, w / 2 + focal * Math.tan(-0.55 - cam.heading)));
        const glow = c.createRadialGradient(glowOff, hz, 0, glowOff, hz, w * 0.55);
        glow.addColorStop(0, `rgba(255,138,60,${0.16 * (1 - nightF * 0.4)})`);
        glow.addColorStop(1, "rgba(255,138,60,0)");
        c.fillStyle = glow;
        c.fillRect(0, 0, w, Math.max(0, hz + 2));
        if (nightF > 0.4) {
          c.save();
          c.fillStyle = "#cfe4ff";
          for (let i = 0; i < 46; i++) {
            const r1 = mulberry32(9000 + i)();
            const r2 = mulberry32(5000 + i)();
            const sxS = (((r1 + cam.heading * 0.15) % 1) + 1) % 1 * w;
            c.globalAlpha = (nightF - 0.35) * (0.25 + 0.55 * r1);
            c.fillRect(sxS, r2 * hz * 0.8, 1.4, 1.4);
          }
          c.restore();
        }
        // Distant ridge silhouettes — seeded, tileable, parallax by heading.
        const ridge = (seedBase: number, amp: number, col: string, par: number) => {
          c.save();
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(-4, hz + 1);
          const steps = 28;
          for (let i = 0; i <= steps; i++) {
            const fxr = i / steps;
            const idx = Math.floor(fxr * 64 + cam.heading * par * 20);
            const n = mulberry32(seedBase + (((idx % 64) + 64) % 64) * 131)();
            const n2 = mulberry32(seedBase + ((((idx + 1) % 64) + 64) % 64) * 131)();
            c.lineTo(fxr * (w + 8) - 4, hz - 2 - ((n + n2) / 2) * amp);
          }
          c.lineTo(w + 4, hz + 1);
          c.closePath();
          c.fill();
          c.restore();
        };
        ridge(777, h * 0.028, `rgba(${hazeRGB},0.55)`, 0.6);
        ridge(424, h * 0.05, nightF > 0.5 ? "rgba(10,12,22,0.85)" : "rgba(74,66,52,0.8)", 1.4);

        // --- ground: world-locked perspective strips ----------------------
        // Depth bands grow geometrically from the keel to the fog wall.
        // Each band is painted from THE FIELD BAKE — the same baked
        // photograph the tactical map draws (buildGroundBake) — through
        // the band's own affine: the bake is drawn under a transform
        // that maps the band's world quad onto the band, clipped to it,
        // so the ground under the ship is the field itself, world-locked
        // and never repeated. The old painter sampled an atlas built by
        // tiling ground-arid.webp — whose art is one giant X of crossed
        // tire tracks — every 1.4 world units: the whole perspective
        // floor read as the diamond lattice the owner condemned, and it
        // was still on his phone after the tactical fix landed
        // (owner 2026-10-25). Where a band reaches past the bake's
        // edge, nothing paints — the gradient underpaint carries it
        // to the horizon, in the bake's own surround tone, so the
        // field ends in ground, not in a seam (owner 2026-11-09: the
        // haze that used to wash this strip is struck).
        const bake = buildGroundBake();
        const gb = GROUND_BAKE;
        const bakePPW = gb.size / gb.span;
        const bakePx = (wx: number, wy: number): [number, number] => [
          (wx - gb.min) * bakePPW,
          (wy - gb.min) * bakePPW,
        ];
        const gGrad = c.createLinearGradient(0, hz, 0, h);
        if (nightF > 0.5) { gGrad.addColorStop(0, "#171a26"); gGrad.addColorStop(1, "#0d0f16"); }
        else { gGrad.addColorStop(0, "#8a7a5c"); gGrad.addColorStop(1, "#4c4130"); }
        c.fillStyle = gGrad;
        c.fillRect(0, hz, w, h - hz);
        {
          const fwdX = Math.sin(cam.heading);
          const fwdY = -Math.cos(cam.heading);
          let dNear = 0.035;
          while (dNear < POV_MAX_DEPTH) {
            const dFar = Math.min(POV_MAX_DEPTH, dNear * 1.16);
            const pFar = P(cam.x + fwdX * dFar, cam.y + fwdY * dFar);
            const pNear = P(cam.x + fwdX * dNear, cam.y + fwdY * dNear);
            if (pFar.visible && pNear.visible) {
              const yTop = Math.max(hz, pFar.sy);
              const yBot = Math.min(h, pNear.sy);
              if (yBot > yTop + 0.5) {
                const tl = unprojectToGround(cam, w, h, 0, yTop);
                const tr = unprojectToGround(cam, w, h, w, yTop);
                const bl = unprojectToGround(cam, w, h, 0, yBot);
                if (tl && tr && bl) {
                  // Clamp-to-edge (owner 2026-11-09): the band's bake
                  // anchors clamp to just inside the bake's edge-melt
                  // rim, so a band reaching past the bake's edge
                  // stretches the last true-texture rows to the horizon
                  // instead of painting nothing there. The field reads
                  // as ground all the way out — no void strip, no seam.
                  const rimPx = gb.size * 0.07;
                  const clampBake = (v: number) => Math.max(rimPx, Math.min(gb.size - rimPx, v));
                  const aRaw = bakePx(tl.x, tl.y);
                  const bRaw = bakePx(tr.x, tr.y);
                  const cRaw = bakePx(bl.x, bl.y);
                  const ax = clampBake(aRaw[0]); const ay = clampBake(aRaw[1]);
                  const bx = clampBake(bRaw[0]); const by = clampBake(bRaw[1]);
                  const cx2 = clampBake(cRaw[0]); const cy2 = clampBake(cRaw[1]);
                  // Affine basis: bake-space vectors along the band's
                  // top edge (screen-right) and left edge (screen-down);
                  // invert so the bake lands exactly on the band.
                  const ux = bx - ax;
                  const uy = by - ay;
                  const vx = cx2 - ax;
                  const vy = cy2 - ay;
                  const det = ux * vy - uy * vx;
                  if (Math.abs(det) > 1e-9) {
                    const stripH = yBot - yTop;
                    const ma = (w * vy) / det;
                    const mb = (-stripH * uy) / det;
                    const mc = (-w * vx) / det;
                    const md = (stripH * ux) / det;
                    const me = -(ma * ax + mc * ay);
                    const mf = yTop - (mb * ax + md * ay);
                    c.save();
                    c.beginPath();
                    c.rect(0, yTop, w, stripH);
                    c.clip();
                    c.imageSmoothingEnabled = true;
                    c.imageSmoothingQuality = "high";
                    c.transform(ma, mb, mc, md, me, mf);
                    c.drawImage(bake, 0, 0);
                    c.restore();
                    if (yTop < groundTopRow) groundTopRow = yTop;
                  }
                }
              }
            }
            dNear = dFar;
          }
        }
        // THE FAR FIELD (owner 2026-11-09 intent, rebuilt Nov 19 2026):
        // the rows between the deepest painted band and the horizon
        // line are the ground at a grazing angle — hundreds of bake
        // rows compressed into a short screen span. This pass draws
        // them as what they are: ONE minifying draw of the bake slice
        // the view faces — its rim (the edge melt that fades to the
        // surround tone) plus the first true texture behind it — so
        // the span reads as compressed far ground, melt at the
        // horizon, texture at its foot, full width, no seam.
        //
        // The 2026-11-09 implementation drew the CANVAS onto itself
        // (drawImage(c.canvas, 0, groundTopRow, w, 2, …)) — and that
        // was the photographed defect (owner, Nov 19 2026: smeared
        // curtains, a void eating the field). A drawImage source
        // rectangle is read in the SOURCE IMAGE's pixels, but
        // groundTopRow/w are frame-space (CSS) units: whenever the
        // pixel budget set the render scale ≠ 1 (every phone), the
        // strip read the WRONG rows — a mid-field texture row, whose
        // speckle stretched into vertical curtains — and when the
        // scale was < 1 the source rect overran the canvas width, so
        // the destination clipped to a fraction of the screen width
        // and the rest of the span stayed unpainted void. (Extending
        // the band loop past the bake's edge instead was tried the
        // same morning: the clamp collapses each far band's source to
        // a single rim row and the span reads as dripping streaks.
        // Minification is the honest read at a grazing angle.)
        if (groundTopRow !== Infinity && groundTopRow > hz + 1) {
          const tlH = unprojectToGround(cam, w, h, 0, groundTopRow);
          const trH = unprojectToGround(cam, w, h, w, groundTopRow);
          if (tlH && trH) {
            const rimPx = gb.size * 0.07;
            const clampB = (v: number) => Math.max(rimPx, Math.min(gb.size - rimPx, v));
            const [axR, ayR] = bakePx(tlH.x, tlH.y);
            const [bxR, byR] = bakePx(trH.x, trH.y);
            const ax = clampB(axR);
            const ay = clampB(ayR);
            const bx = clampB(bxR);
            const by = clampB(byR);
            // The faced rim slice: 320 bake px — the melt plus the
            // first true texture. One clipped affine maps bake space
            // onto the span: the LATERAL axis (along the faced edge)
            // runs across the screen, the DEPTH axis (edge → inward)
            // runs from the horizon down to the deepest band, for
            // every facing — a north look reads bake-y as depth, an
            // east look reads bake-x as depth (the source transposes;
            // a plain drawImage rect cannot).
            const SLICE = 320;
            const spanH = groundTopRow - hz;
            let ma = 0, mb = 0, mc = 0, md = 0, me = 0, mf = 0;
            if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
              // Facing north or south: lateral = bake-x segment,
              // depth = bake-y from the faced edge.
              const sx = Math.min(ax, bx);
              const sw = Math.max(8, Math.abs(bx - ax));
              ma = w / sw;
              me = -sx * ma;
              if ((ay + by) / 2 < gb.size / 2) {
                md = spanH / SLICE;
                mf = hz;
              } else {
                md = -spanH / SLICE;
                mf = hz + gb.size * (spanH / SLICE);
              }
            } else {
              // Facing east or west: lateral = bake-y segment,
              // depth = bake-x from the faced edge.
              const sy = Math.min(ay, by);
              const sh = Math.max(8, Math.abs(by - ay));
              mc = w / sh;
              me = -sy * mc;
              if ((ax + bx) / 2 < gb.size / 2) {
                mb = spanH / SLICE;
                mf = hz;
              } else {
                mb = -spanH / SLICE;
                mf = hz + gb.size * (spanH / SLICE);
              }
            }
            c.save();
            c.beginPath();
            c.rect(0, hz, w, spanH);
            c.clip();
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = "high";
            c.transform(ma, mb, mc, md, me, mf);
            c.drawImage(bake, 0, 0);
            c.restore();
          } else {
            // The deepest row's corners don't unproject (a level or
            // rising eye): the bake's surround tone carries the span.
            c.fillStyle = nightF > 0.5 ? "#171a26" : "#6b5b40";
            c.fillRect(0, hz, w, groundTopRow - hz);
          }
        }
        // NO distance haze over the ground (owner 2026-11-09: the fog
        // is struck — the field reads at full clarity to the horizon).
        // What stays is only the weight at the keel:
        const shGrad = c.createLinearGradient(0, h * 0.72, 0, h);
        shGrad.addColorStop(0, "rgba(0,0,0,0)");
        shGrad.addColorStop(1, "rgba(0,0,0,0.30)");
        c.fillStyle = shGrad;
        c.fillRect(0, h * 0.72, w, h * 0.28);

        // --- vector lanes: ground stripes running to the horizon ----------
        const LANE_COLOR: Record<ManeuverVector, string> = {
          MAIN: "#f59e0b", FLANK_LEFT: "#a78bfa", FLANK_RIGHT: "#a78bfa", REAR: "#a78bfa", RESERVE: "#38bdf8",
        };
        for (const v of Object.keys(VECTOR_LANES) as ManeuverVector[]) {
          if (!ui.vectorsOn[v]) continue;
          const lane = VECTOR_LANES[v];
          c.save();
          c.strokeStyle = LANE_COLOR[v];
          c.globalAlpha = 0.4;
          c.lineWidth = 1.5;
          c.setLineDash([10, 8]);
          for (const lx of [lane.x - lane.spread, lane.x + lane.spread]) {
            c.beginPath();
            // The lanes run the FIELD's whole span (ORBIT, Nov 12
            // 2026): they were drawn ship-relative (cam.y + 0.7 →
            // cam.y − 2.4), true only while the ship sat south of the
            // field looking north — from azimuth π they would have
            // ended mid-field. The absolute span reads identically
            // from the standing seat and correctly from every
            // compass point (projLine samples, so the parts behind
            // the keel never smear).
            projLine(lx, WORLD_H + 0.6, lx, -0.6, 0.002, 28);
            c.stroke();
          }
          c.restore();
        }

        // --- terrain features on the ground plane -------------------------
        const featItems = scene.terrain
          .map((f, fi) => ({ f, fi, p: P(f.x, f.y) }))
          .filter((o) => o.p.visible && o.p.depth < POV_MAX_DEPTH + 0.3)
          .sort((a, b) => b.p.depth - a.p.depth);
        for (const { f, fi, p } of featItems) {
          const e = groundEllipse(cam, w, h, f.x, f.y, f.r);
          if (!e) continue;
          const lw = Math.max(1, 1.8 * (p.scale / 320));
          c.save();
          c.globalAlpha = 1;
          if (f.kind === "ridge") {
            c.strokeStyle = "rgba(217,180,120,0.55)";
            c.lineWidth = lw;
            c.setLineDash([7, 5]);
            c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
            c.globalAlpha *= 0.55;
            c.beginPath(); c.ellipse(e.sx, e.sy, e.rx * 0.62, e.ry * 0.62, 0, 0, Math.PI * 2); c.stroke();
          } else if (f.kind === "rocks") {
            c.fillStyle = "rgba(148,163,184,0.55)";
            const srnd = mulberry32((scene.seed ^ (0x51ab + fi * 0x1f3d)) >>> 0);
            for (let d = 0; d < 7; d++) {
              const a = srnd() * Math.PI * 2;
              const rr = srnd() * 0.8;
              const dr = Math.max(1.2, e.rx * (0.06 + srnd() * 0.1));
              c.beginPath();
              c.ellipse(e.sx + Math.cos(a) * e.rx * rr, e.sy + Math.sin(a) * e.ry * rr, dr, dr * 0.7, 0, 0, Math.PI * 2);
              c.fill();
            }
          } else {
            c.strokeStyle = "rgba(113,113,122,0.6)";
            c.lineWidth = lw;
            const srnd = mulberry32((scene.seed ^ (0x77cd + fi * 0x2b51)) >>> 0);
            for (let d = 0; d < 9; d++) {
              const a = srnd() * Math.PI * 2;
              const rr = 0.25 + srnd() * 0.7;
              const sx0 = e.sx + Math.cos(a) * e.rx * rr;
              const sy0 = e.sy + Math.sin(a) * e.ry * rr;
              const la = srnd() * Math.PI;
              const ll = (4 + srnd() * 10) * (p.scale / 320);
              c.beginPath();
              c.moveTo(sx0, sy0);
              c.lineTo(sx0 + Math.cos(la) * ll, sy0 + Math.sin(la) * ll * 0.5);
              c.stroke();
            }
          }
          if (e.rx > 14) {
            c.globalAlpha = 0.85;
            c.fillStyle = "#d9b478";
            c.font = `700 ${Math.max(9, Math.min(22, e.rx * 0.3))}px system-ui, sans-serif`;
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.fillText("⌖", e.sx, e.sy);
          }
          c.restore();
        }

        // --- wrecks: scorch + the fallen keep their glyph ------------------
        for (const u of unitsRef.current) {
          if (u.state !== "dead" || !ui.vectorsOn[u.vector]) continue;
          if (u.side === "defender" && scoutRef.current !== "revealed") continue;
          const e = groundEllipse(cam, w, h, u.x, u.y, 0.028);
          if (!e || e.depth > POV_MAX_DEPTH) continue;
          c.save();
          c.fillStyle = "rgba(0,0,0,0.45)";
          c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.fill();
          c.globalAlpha = 0.5;
          c.fillStyle = SIDE_DIM[u.side];
          traceKindGlyph(u, e.sx, e.sy, Math.max(2, e.rx * 0.55));
          c.fill();
          c.restore();
        }

        // --- the armies: SKINS, painter-sorted far → near ------------------
        const items: { depth: number; draw: () => void }[] = [];
        const hits: typeof povHitsRef.current = [];
        const tNow = performance.now();

        const pushUnit = (u: SceneUnit) => {
          if (!ui.vectorsOn[u.vector]) return;
          if (u.side === "defender" && scoutRef.current !== "revealed") return;
          if (u.state === "dead") return;
          const wz = dropWz(u);
          const feet = P(u.x, u.y, wz);
          if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4) return;
          // Directional race art (owner 2026-10-12): bucket the unit's
          // heading against the camera (viewer = direction unit→camera;
          // screen-right = the camera heading in world atan2 terms), then
          // resolve race dir → race front → shared skin. Flip mirrors SIDE
          // art only, when the unit moves toward screen-left.
          const race = sideRace(u.side);
          const facing = facingForViewer(u.id, u.side, Math.atan2(cam.y - u.y, cam.x - u.x), cam.heading);
          if (race) getRaceSprite(race, u.kind, facing.dir); // kick the lazy load
          const resolved = resolveUnitSprite(race, u.kind, facing.dir);
          const img = resolved?.img ?? null;
          const flip = !!resolved && resolved.dir === "side" && facing.flip;
          const kindH = POV_UNIT_H[u.kind] ?? 0.04;
          const sprH = kindH * feet.scale;
          const aspect = img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 1;
          const sprW = sprH * aspect;
          const staging = u.state === "staging";
          const footR = 0.03 * (u.kind === "thunder" ? 1.5 : u.kind === "dropship" ? 2 : 1);
          items.push({
            depth: feet.depth,
            draw: () => {
              const ge = groundEllipse(cam, w, h, u.x, u.y, footR);
              if (ge) {
                c.save();
                c.fillStyle = "rgba(0,0,0,0.4)";
                c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx, ge.ry, 0, 0, Math.PI * 2); c.fill();
                if (u.state === "descending") {
                  c.globalAlpha = 0.6 + 0.4 * Math.sin(tNow / 150);
                  c.strokeStyle = "#fbbf24";
                  c.lineWidth = 2;
                  c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx + 4, ge.ry + 3, 0, 0, Math.PI * 2); c.stroke();
                }
                c.restore();
              }
              const topY = feet.sy - sprH;
              if (img && img.complete && img.naturalWidth > 0) {
                c.save();
                c.globalAlpha = staging ? 0.35 : 1;
                if (flip) {
                  // Mirror about the sprite's own center line — the feet
                  // anchor (centered on feet.sx, bottom at topY + sprH)
                  // is exactly preserved.
                  c.translate(feet.sx, 0);
                  c.scale(-1, 1);
                  c.drawImage(img, -sprW / 2, topY, sprW, sprH);
                } else {
                  c.drawImage(img, feet.sx - sprW / 2, topY, sprW, sprH);
                }
                c.restore();
              } else {
                // Pre-art fallback — only until the skin loads.
                c.save();
                c.globalAlpha = staging ? 0.4 : 0.95;
                c.fillStyle = SIDE_COLOR[u.side];
                traceKindGlyph(u, feet.sx, feet.sy - sprH * 0.4, Math.max(3, sprH * 0.32));
                c.fill();
                c.restore();
              }
              if (staging) {
                if (ge) {
                  c.save();
                  c.globalAlpha = 0.8;
                  c.strokeStyle = SIDE_COLOR[u.side];
                  c.lineWidth = 1.5;
                  c.setLineDash([4, 4]);
                  c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx + 2, ge.ry + 2, 0, 0, Math.PI * 2); c.stroke();
                  c.restore();
                }
                return;
              }
              if (u.painted && ph === "weapons-free") {
                c.save();
                c.strokeStyle = "rgba(248,113,113,0.9)";
                c.lineWidth = 1.5;
                c.translate(feet.sx, feet.sy - sprH / 2);
                c.rotate(Math.PI / 4);
                const rr = Math.max(sprW, sprH) * 0.62;
                c.strokeRect(-rr, -rr, rr * 2, rr * 2);
                c.restore();
              }
              // Warden shield dome over the sprite.
              const sh01 = u.shield01 ?? 0;
              const shMax = u.shieldMax ?? 0;
              if (sh01 > 0.01 && shMax > 0) {
                const flick = 0.55 + 0.45 * Math.sin(tNow / 1000 * 6 + u.x * 40 + u.y * 30);
                const frac = sh01 / shMax;
                const br = Math.max(sprW, sprH) * 0.78;
                const bcx = feet.sx;
                const bcy = feet.sy - sprH * 0.45;
                c.save();
                c.globalAlpha = (0.22 + 0.5 * frac) * flick;
                const sg = c.createRadialGradient(bcx, bcy, br * 0.55, bcx, bcy, br);
                sg.addColorStop(0, "rgba(125,211,252,0)");
                sg.addColorStop(0.82, "rgba(125,211,252,0.12)");
                sg.addColorStop(1, "rgba(147,197,253,0.55)");
                c.fillStyle = sg;
                c.beginPath(); c.arc(bcx, bcy, br, 0, Math.PI * 2); c.fill();
                c.globalAlpha = (0.32 + 0.45 * frac) * flick;
                c.strokeStyle = "#7dd3fc";
                c.lineWidth = 1.6;
                c.beginPath(); c.arc(bcx, bcy, br, 0, Math.PI * 2); c.stroke();
                c.restore();
              }
              // Friend/foe ring at the feet (+ engaged pulse, selection ring).
              if (ge) {
                c.save();
                c.globalAlpha = u.state === "engaged" ? 0.7 + 0.3 * Math.sin(tNow / 130) : 0.9;
                c.strokeStyle = SIDE_COLOR[u.side];
                c.lineWidth = Math.max(1.2, sprH * 0.02);
                c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx + 3, ge.ry + 2, 0, 0, Math.PI * 2); c.stroke();
                c.restore();
                if (ui.selectedSquadId === u.squadId) {
                  c.save();
                  c.globalAlpha = 0.6 + 0.4 * Math.sin(tNow / 160);
                  c.strokeStyle = "#ffffff";
                  c.lineWidth = 2;
                  c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx + 8, ge.ry + 5, 0, 0, Math.PI * 2); c.stroke();
                  c.restore();
                }
              }
              // Integrity bars over the head: hull, armor, shield (top).
              if (u.hp01 < 1 || sh01 > 0.01) {
                const bw = Math.max(14, sprW * 0.9);
                const bx = feet.sx - bw / 2;
                let by = topY - 6;
                const bar = (frac: number, color: string) => {
                  c.fillStyle = "rgba(0,0,0,0.6)";
                  c.fillRect(bx, by, bw, 3);
                  c.fillStyle = color;
                  c.fillRect(bx, by, bw * Math.max(0, Math.min(1, frac)), 3);
                  by -= 4;
                };
                bar(Math.max(0, u.hp01 / 0.5), "#f87171");
                bar(Math.max(0, (u.hp01 - 0.5) / 0.5), "#fbbf24");
                if (shMax > 0) bar(sh01 / shMax, "#38bdf8");
              }
            },
          });
          hits.push({ unit: u, turret: null, sx: feet.sx, sy: feet.sy - sprH / 2, hw: sprW / 2, hh: sprH / 2, depth: feet.depth });
        };
        for (const u of unitsRef.current) pushUnit(u);

        if (ui.turretsOn) {
          for (const tr of turretsRef.current) {
            // TURRET WRECK (owner 2026-10-31): a destroyed turret
            // (hp01 <= 0) does NOT vanish — it stays on the field as
            // its own kind's wreck and is drawn below like any other
            // turret, with the wreck's face. It is excluded from
            // every fire/target loop elsewhere, and from the hit
            // list here — a hulk is scenery, not a gun.
            const dead = tr.hp01 <= 0;
            if (tr.side === "defender" && scoutRef.current !== "revealed") continue;
            const feet = P(tr.x, tr.y);
            if (!feet.visible || feet.depth > POV_MAX_DEPTH + 0.4) continue;
            // TURRET SKIN (owner 2026-10-31): the turret wears its own
            // kind's approved cutout, upright at its feet — a real gun
            // stands taller than the old generic, so the skin draws a
            // third again as tall. Until the cutout lands, the
            // directional race art below stands in.
            const wreckImg = dead ? turretWreckImage(sceneTurretKind(tr)) : null;
            const kindImg = dead
              ? wreckImg ?? turretKindImage(sceneTurretKind(tr))
              : turretKindImage(sceneTurretKind(tr));
            // Dead but the ruin art hasn't landed yet: the intact face
            // stands in DIMMED (the draw pass darkens it), so the death
            // still reads before the wreck cutout arrives.
            const wreckStandIn = dead && !wreckImg && !!kindImg;
            // Directional race art, same treatment as units — the
            // turret's heading is its aim (see updateFacings).
            const race = sideRace(tr.side);
            const facing = facingForViewer(tr.id, tr.side, Math.atan2(cam.y - tr.y, cam.x - tr.x), cam.heading);
            if (race) getRaceSprite(race, "turret", facing.dir); // kick the lazy load
            const resolved = resolveUnitSprite(race, "turret", facing.dir);
            const img = kindImg ?? resolved?.img ?? null;
            const flip = !kindImg && !!resolved && resolved.dir === "side" && facing.flip;
            const sprH = POV_UNIT_H.turret * feet.scale * (kindImg ? 1.35 : 1);
            const sprW = sprH * (img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 1);
            items.push({
              depth: feet.depth,
              draw: () => {
                const ge = groundEllipse(cam, w, h, tr.x, tr.y, 0.036);
                if (ge) {
                  c.save();
                  c.fillStyle = "rgba(0,0,0,0.4)";
                  c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx, ge.ry, 0, 0, Math.PI * 2); c.fill();
                  c.restore();
                }
                if (img && img.complete && img.naturalWidth > 0) {
                  c.save();
                  c.globalAlpha = 1;
                  // Wreck stand-in only: darken the intact face until
                  // the true ruin cutout lands (a real wreck image is
                  // already scorched in its own paint — never dimmed).
                  if (wreckStandIn) c.filter = "brightness(0.42) saturate(0.35)";
                  if (flip) {
                    c.translate(feet.sx, 0);
                    c.scale(-1, 1);
                    c.drawImage(img, -sprW / 2, feet.sy - sprH, sprW, sprH);
                  } else {
                    c.drawImage(img, feet.sx - sprW / 2, feet.sy - sprH, sprW, sprH);
                  }
                  c.restore();
                } else {
                  c.save();
                  c.fillStyle = "#3f3f46";
                  c.beginPath(); c.arc(feet.sx, feet.sy - sprH / 2, sprH * 0.4, 0, Math.PI * 2); c.fill();
                  c.strokeStyle = SIDE_COLOR[tr.side];
                  c.lineWidth = 2;
                  c.beginPath(); c.arc(feet.sx, feet.sy - sprH / 2, sprH * 0.4, 0, Math.PI * 2); c.stroke();
                  c.restore();
                }
                if (!dead && ui.gunnerId === tr.id && ge) {
                  c.save();
                  c.strokeStyle = "#a5f3fc";
                  c.lineWidth = 2;
                  c.setLineDash([5, 4]);
                  c.beginPath(); c.ellipse(ge.sx, ge.sy, ge.rx + 6, ge.ry + 4, 0, 0, Math.PI * 2); c.stroke();
                  c.restore();
                }
              },
            });
            // A wreck takes no taps: it is never offered as a gunner
            // seat or a target — scenery with a name, nothing more.
            if (!dead) hits.push({ unit: null, turret: tr, sx: feet.sx, sy: feet.sy - sprH / 2, hw: sprW / 2, hh: sprH / 2, depth: feet.depth });
          }
        }
        items.sort((a, b) => b.depth - a.depth);
        for (const it of items) it.draw();
        povHitsRef.current = hits;

        // --- fx, projected through the same camera -------------------------
        for (const sc of fx.scorches) {
          const e = groundEllipse(cam, w, h, fx2w(sc.x), fy2w(sc.y), sc.radius / w);
          if (!e) continue;
          c.save();
          // Baked scorch sprite stretched to the ground ellipse (Oct 13).
          drawScorchAt(c, e.sx, e.sy, e.rx, e.ry, a01(sc.life, sc.maxLife) * 0.8);
          c.restore();
        }
        c.save();
        c.globalCompositeOperation = "lighter";
        for (const b of fx.beams) {
          c.save();
          c.strokeStyle = b.color;
          c.globalAlpha = a01(b.life, b.maxLife) * 0.8;
          c.lineWidth = 1.5;
          c.setLineDash([6, 5]);
          c.beginPath();
          projLine(fx2w(b.x1), fy2w(b.y1), fx2w(b.x2), fy2w(b.y2), 0.012, 4);
          c.stroke();
          c.restore();
        }
        for (const tr of fx.tracers) {
          const mid = P((fx2w(tr.x1) + fx2w(tr.x2)) / 2, (fy2w(tr.y1) + fy2w(tr.y2)) / 2, 0.012);
          const lwF = mid.visible ? Math.max(0.4, 0.35 / Math.max(0.12, mid.depth)) : 1;
          const a = a01(tr.life, tr.maxLife);
          c.save();
          if (tr.kind === "slug") {
            c.strokeStyle = tr.color;
            c.globalAlpha = a;
            c.lineWidth = Math.max(1, tr.width * 1.4 * lwF);
            c.lineCap = "round";
            c.beginPath();
            projLine(fx2w(tr.x1), fy2w(tr.y1), fx2w(tr.x2), fy2w(tr.y2), 0.012, 6);
            c.stroke();
          } else {
            // 3-pass beam: halo, body, white-hot core.
            for (const [wd, al, col] of [[3.4, 0.25, tr.color], [1.8, 0.75, tr.color], [0.8, 0.95, "#ffffff"]] as const) {
              c.strokeStyle = col;
              c.globalAlpha = a * al;
              c.lineWidth = Math.max(0.6, tr.width * wd * 0.5 * lwF);
              c.beginPath();
              projLine(fx2w(tr.x1), fy2w(tr.y1), fx2w(tr.x2), fy2w(tr.y2), 0.012, 6);
              c.stroke();
            }
          }
          c.restore();
        }
        for (const sh of fx.shells) {
          const gx = sh.x1 + (sh.x2 - sh.x1) * sh.t;
          const gy = sh.y1 + (sh.y2 - sh.y1) * sh.t;
          const wz = Math.sin(Math.PI * sh.t) * (sh.arc / h) * 0.55;
          const p = P(fx2w(gx), fy2w(gy), wz);
          if (!p.visible) continue;
          const r = Math.max(1.6, sh.size * 0.006 * p.scale);
          // Baked glow blit (Oct 13 FX rebuild) — was a per-frame gradient.
          drawGlowAt(c, p.sx, p.sy, r * 3, 0.9);
          c.fillStyle = "#fff3d6";
          c.beginPath(); c.arc(p.sx, p.sy, r, 0, Math.PI * 2); c.fill();
        }
        for (const f of fx.flashes) {
          const p = P(fx2w(f.x), fy2w(f.y), 0.014);
          if (!p.visible) continue;
          const a = a01(f.life, f.maxLife);
          const rr = (f.radius / w) * p.scale;
          drawGlowAt(c, p.sx, p.sy, Math.max(2, rr), 0.95 * a, true);
        }
        for (const bl of fx.blooms) {
          const p = P(fx2w(bl.x), fy2w(bl.y), 0.02);
          if (!p.visible) continue;
          const a = a01(bl.life, bl.maxLife);
          const rr = Math.max(2, (bl.radius / w) * p.scale);
          drawGlowAt(c, p.sx, p.sy, rr, 0.8 * a);
        }
        for (const b of fx.booms) {
          const p = P(fx2w(b.x), fy2w(b.y), 0.01);
          if (!p.visible) continue;
          const rr = Math.max(3, (b.radius / w) * p.scale);
          // The SAME baked three-beat fireball the top-down pass draws
          // (Oct 13 FX rebuild) — POV used to get a lone gradient blob.
          // Center rides up the fireball's rise, radius takes the swell
          // envelope so the flash beat reads at distance too.
          drawExplosionBodyAt(c, b, p.sx, p.sy - rr * 0.4, rr * explosionRadiusAt(Math.min(1, explosionBrightT(b))));
          for (const pt of b.particles) {
            if (pt.life <= 0) continue;
            const pp = P(fx2w(pt.x), fy2w(pt.y), 0.01 + (1 - a01(pt.life, pt.maxLife)) * 0.02);
            if (!pp.visible) continue;
            c.globalAlpha = a01(pt.life, pt.maxLife);
            c.fillStyle = pt.color;
            const pr = Math.max(0.8, (pt.size / w) * pp.scale * 0.5);
            c.fillRect(pp.sx - pr / 2, pp.sy - pr / 2, pr, pr);
          }
          c.globalAlpha = 1;
        }
        for (const sp of fx.sparks) {
          const p = P(fx2w(sp.x), fy2w(sp.y), 0.015 * a01(sp.life, sp.maxLife));
          if (!p.visible) continue;
          c.globalAlpha = a01(sp.life, sp.maxLife);
          c.fillStyle = sp.color;
          const pr = Math.max(0.8, (sp.size / w) * p.scale * 0.4);
          c.fillRect(p.sx - pr / 2, p.sy - pr / 2, pr, pr);
        }
        c.globalAlpha = 1;
        for (const e2 of fx.embers) {
          const p = P(fx2w(e2.x), fy2w(e2.y), 0.01 + (1 - a01(e2.life, e2.maxLife)) * 0.05);
          if (!p.visible) continue;
          c.globalAlpha = a01(e2.life, e2.maxLife) * 0.8;
          c.fillStyle = "#ffb347";
          c.beginPath(); c.arc(p.sx, p.sy, Math.max(0.7, (e2.size / w) * p.scale * 0.3), 0, Math.PI * 2); c.fill();
        }
        c.globalAlpha = 1;
        c.restore();
        // Shock/jam/shield rings lie on the ground.
        for (const rg of fx.rings) {
          const e = groundEllipse(cam, w, h, fx2w(rg.x), fy2w(rg.y), (rg.maxR * (1 - a01(rg.life, rg.maxLife))) / w);
          if (!e) continue;
          c.save();
          c.strokeStyle = rg.color;
          c.globalAlpha = a01(rg.life, rg.maxLife);
          c.lineWidth = rg.width;
          c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
        // Smoke + kicked-up dust (normal blend) — baked soft puffs, same
        // as the top-down pass (was hard flat discs here too).
        c.save();
        for (const b of fx.booms) {
          for (const sm of b.smoke) {
            if (sm.life <= 0) continue;
            const p = P(fx2w(sm.x), fy2w(sm.y), 0.02 + (1 - a01(sm.life, sm.maxLife)) * 0.06);
            if (!p.visible) continue;
            const rr = Math.max(2, (sm.size / w) * p.scale);
            const fadeIn = Math.min(1, (sm.maxLife - sm.life) / 0.7);
            drawSmokePuff(c, p.sx, p.sy, rr, a01(sm.life, sm.maxLife) * 0.55 * fadeIn, sm.seed ?? 0);
          }
        }
        for (const d of fx.dusts) {
          const p = P(fx2w(d.x), fy2w(d.y), 0.008);
          if (!p.visible) continue;
          const fadeIn = Math.min(1, d.age * 2);
          c.globalAlpha = a01(d.life, d.maxLife) * fadeIn * 0.28;
          c.fillStyle = d.lit > 0.05 ? "#c99a68" : "#a08b6d";
          const rr = Math.max(2, (d.size / w) * p.scale);
          c.beginPath(); c.arc(p.sx, p.sy, rr, 0, Math.PI * 2); c.fill();
        }
        c.restore();

        // --- scout flyby, high across the sky -------------------------------
        {
          const sc = scoutRef.current;
          const t = simTRef.current;
          if (sc === "flying") {
            const pr = Math.min(1, Math.max(0, (t - FLYBY_START_S) / (REVEAL_S - FLYBY_START_S)));
            const sxu = 0.75 + 0.35 * Math.sin(pr * Math.PI * 2);
            const syu = 1.35 - pr * 1.15;
            const head = P(sxu, syu, 0.3);
            const tail = P(sxu - 0.07, syu + 0.05, 0.3);
            if (head.visible) {
              c.save();
              c.strokeStyle = "rgba(165,243,252,0.85)";
              c.lineWidth = 2.5;
              c.beginPath();
              if (tail.visible) c.moveTo(tail.sx, tail.sy);
              else c.moveTo(head.sx - 46, head.sy + 30);
              c.lineTo(head.sx, head.sy);
              c.stroke();
              c.fillStyle = "#ecfeff";
              c.beginPath(); c.arc(head.sx, head.sy, 4, 0, Math.PI * 2); c.fill();
              c.font = "700 10px system-ui, sans-serif";
              c.textAlign = "left";
              c.textBaseline = "middle";
              c.fillText("SCOUT", head.sx + 8, head.sy - 8);
              c.restore();
            }
          } else if (sc === "lost" && t < SHOOTDOWN_S + 4) {
            const kp = (SHOOTDOWN_S - FLYBY_START_S) / (REVEAL_S - FLYBY_START_S);
            const kx = 0.75 + 0.35 * Math.sin(kp * Math.PI * 2);
            const ky = 1.35 - kp * 1.15;
            const fp = Math.min(1, (t - SHOOTDOWN_S) / 4);
            const head = P(kx + fp * 0.12, ky + fp * 0.35, 0.3 * (1 - fp));
            const tail = P(kx, ky, 0.3);
            if (head.visible) {
              c.save();
              c.strokeStyle = `rgba(248,113,113,${1 - fp})`;
              c.lineWidth = 3;
              c.beginPath();
              if (tail.visible) c.moveTo(tail.sx, tail.sy);
              else c.moveTo(head.sx - 20, head.sy - 14);
              c.lineTo(head.sx, head.sy);
              c.stroke();
              c.fillStyle = `rgba(254,205,211,${1 - fp})`;
              c.beginPath(); c.arc(head.sx, head.sy, 4, 0, Math.PI * 2); c.fill();
              c.font = "700 10px system-ui, sans-serif";
              c.textAlign = "left";
              c.textBaseline = "middle";
              c.fillStyle = `rgba(248,113,113,${1 - fp * 0.7})`;
              c.fillText("SCOUT LOST", head.sx + 8, head.sy - 8);
              c.restore();
            }
          }
        }

        // --- order ping: the accepted order, on the ground ------------------
        const ping = orderPingRef.current;
        if (ping) {
          const t = simTRef.current;
          const plotting = t < ping.atS;
          const age = Math.max(0, t - ping.atS);
          const plife = Math.max(0, 1 - age / 4);
          if (plife > 0) {
            c.save();
            c.globalAlpha = plotting ? 0.35 : plife;
            c.strokeStyle = "rgba(255,255,255,0.85)";
            c.lineWidth = 1.5;
            c.setLineDash([8, 6]);
            c.beginPath();
            projLine(ping.fx, ping.fy, ping.x, ping.y, 0.004, 12);
            c.stroke();
            c.setLineDash([]);
            const e = groundEllipse(cam, w, h, ping.x, ping.y, 0.045 * (1 + 0.25 * Math.sin(tNow / 150)));
            if (e) {
              c.strokeStyle = plotting ? "#f59e0b" : "#fbbf24";
              if (plotting) c.setLineDash([4, 3]);
              c.lineWidth = 2.5;
              c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
            }
            c.restore();
          }
        }

        // --- movement lines: own destinations, enemy direction ticks -------
        {
          const own = new Map<string, SceneUnit[]>();
          const foe = new Map<string, SceneUnit[]>();
          for (const u of unitsRef.current) {
            if (u.state !== "advancing") continue;
            const m = u.side === "attacker" ? own : foe;
            const arr = m.get(u.squadId) ?? [];
            arr.push(u);
            m.set(u.squadId, arr);
          }
          for (const [, members] of own) {
            let cx = 0, cy = 0, tx2 = 0, ty2 = 0;
            for (const u of members) { cx += u.x; cy += u.y; tx2 += u.tx; ty2 += u.ty; }
            cx /= members.length; cy /= members.length;
            tx2 /= members.length; ty2 /= members.length;
            c.save();
            c.strokeStyle = "rgba(251,191,36,0.95)";
            c.lineWidth = 3;
            c.setLineDash([7, 5]);
            c.beginPath();
            projLine(cx, cy, tx2, ty2, 0.004, 12);
            c.stroke();
            c.setLineDash([]);
            const dp = P(tx2, ty2);
            if (dp.visible) {
              const dr = Math.max(3, 0.008 * dp.scale);
              c.fillStyle = "rgba(251,191,36,0.9)";
              c.beginPath();
              c.moveTo(dp.sx, dp.sy - dr); c.lineTo(dp.sx + dr, dp.sy);
              c.lineTo(dp.sx, dp.sy + dr); c.lineTo(dp.sx - dr, dp.sy);
              c.closePath(); c.fill();
            }
            c.restore();
          }
          for (const [, members] of foe) {
            let cx = 0, cy = 0, dx = 0, dy = 0;
            for (const u of members) {
              cx += u.x; cy += u.y; dx += u.tx - u.x; dy += u.ty - u.y;
            }
            cx /= members.length; cy /= members.length;
            const l = Math.hypot(dx, dy);
            if (l < 0.01) continue;
            dx /= l; dy /= l;
            const ex = cx + dx * 0.045, ey = cy + dy * 0.045;
            c.save();
            c.strokeStyle = "rgba(248,113,113,0.9)";
            c.lineWidth = 3;
            c.lineCap = "round";
            c.beginPath();
            projLine(cx, cy, ex, ey, 0.004, 3);
            c.stroke();
            c.restore();
          }
        }

        // --- siege aim targeter on the ground -------------------------------
        {
          const aim = ui.siegeAim;
          if (aim) {
            const e = groundEllipse(cam, w, h, aim.x, aim.y, SIEGE_SPLASH_R);
            if (e) {
              let friendliesInBlast = 0;
              for (const u of unitsRef.current) {
                if (u.side !== "attacker" || u.state === "dead" || u.state === "staging") continue;
                if (Math.hypot(u.x - aim.x, u.y - aim.y) < SIEGE_SPLASH_R) friendliesInBlast++;
              }
              const warn = friendliesInBlast > 0;
              const col = warn ? "248,113,113" : "251,191,36";
              const pulse = 0.55 + 0.15 * Math.sin(tNow / 300);
              c.save();
              c.beginPath();
              c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2);
              c.fillStyle = `rgba(${col},0.07)`;
              c.fill();
              c.lineWidth = 2.5;
              c.setLineDash([12, 7]);
              c.strokeStyle = `rgba(${col},${pulse + 0.25})`;
              c.beginPath();
              c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2);
              c.stroke();
              c.setLineDash([]);
              c.font = `600 ${Math.max(11, Math.min(20, e.rx * 0.22))}px system-ui`;
              c.textAlign = "center";
              c.textBaseline = "middle";
              c.fillText("💥", e.sx, e.sy);
              if (warn) {
                c.font = "700 10px system-ui";
                c.fillStyle = `rgba(248,113,113,${pulse + 0.25})`;
                c.fillText("⚠ FRIENDLIES IN BLAST", e.sx, e.sy - e.ry - 12);
              }
              c.restore();
            }
          }
        }

        // --- Longeye report highlight ----------------------------------------
        {
          const t = simTRef.current;
          const hl = highlightRef.current;
          if (hl && t < hl.until) {
            const pulse = 1 + 0.2 * Math.sin(tNow / 180);
            c.save();
            c.strokeStyle = "rgba(251,191,36,0.95)";
            c.lineWidth = 2.5;
            for (const u of hl.units) {
              if (u.state === "dead") continue;
              const e = groundEllipse(cam, w, h, u.x, u.y, 0.032 * pulse);
              if (!e) continue;
              c.beginPath(); c.ellipse(e.sx, e.sy, e.rx, e.ry, 0, 0, Math.PI * 2); c.stroke();
            }
            c.restore();
          }
          const ar = arrowRef.current;
          if (ar && t < ar.until) {
            c.save();
            c.strokeStyle = "rgba(251,191,36,0.95)";
            c.fillStyle = "rgba(251,191,36,0.95)";
            c.lineWidth = 3;
            c.beginPath();
            projLine(ar.x, ar.y, ar.x + ar.dx, ar.y + ar.dy, 0.004, 4);
            c.stroke();
            const bp = P(ar.x + ar.dx, ar.y + ar.dy);
            if (bp.visible) {
              const ang = Math.atan2(ar.dy, ar.dx) + cam.heading; // world dir → view dir (approx)
              const hl2 = Math.max(7, 0.012 * bp.scale);
              c.beginPath();
              c.moveTo(bp.sx, bp.sy);
              c.lineTo(bp.sx - hl2 * Math.cos(ang - 0.4 + Math.PI / 2), bp.sy - hl2 * Math.sin(ang - 0.4 + Math.PI / 2));
              c.lineTo(bp.sx - hl2 * Math.cos(ang + 0.4 + Math.PI / 2), bp.sy - hl2 * Math.sin(ang + 0.4 + Math.PI / 2));
              c.closePath(); c.fill();
            }
            c.restore();
          }
        }

        // --- night tint -------------------------------------------------------
        if (nightF > 0.02) {
          c.save();
          c.fillStyle = `rgba(8,12,40,${0.5 * nightF})`;
          c.fillRect(0, 0, w, h);
          c.restore();
        }
      };

      // POV labels: projected name pills over the skins (near first, capped).
      const renderPovLabels = () => {
        const cam = povRef.current.cam;
        c.save();
        c.font = "700 9px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        const entries: { u: SceneUnit; feet: ReturnType<typeof projectPoint> }[] = [];
        for (const u of unitsRef.current) {
          if (u.state === "dead") continue;
          if (!ui.vectorsOn[u.vector]) continue;
          if (u.side === "defender" && scoutRef.current !== "revealed") continue;
          const feet = projectPoint(cam, w, h, u.x, u.y, 0);
          if (!feet.visible || feet.depth > 1.9) continue;
          entries.push({ u, feet });
        }
        entries.sort((a, b) => a.feet.depth - b.feet.depth);
        let drawn = 0;
        for (const { u, feet } of entries) {
          if (drawn >= 26) break;
          const selSquad = ui.selectedSquadId === u.squadId;
          if (feet.depth > 1.15 && u.state !== "engaged" && !selSquad && drawn > 10) continue;
          drawn++;
          const sprH = (POV_UNIT_H[u.kind] ?? 0.04) * feet.scale;
          const dim = u.state === "staging" ? 0.55 : 1;
          const label = `${UNIT_KIND_LABEL[u.kind].toUpperCase()} · T${u.tier}`;
          const tw = c.measureText(label).width;
          const ly = feet.sy - sprH - 9;
          if (ly < 8 || feet.sx < -70 || feet.sx > w + 70) continue;
          const pw = tw + 9;
          const ph2 = 13;
          const bx = feet.sx - pw / 2;
          const by = ly - ph2 / 2;
          const br = 4;
          c.globalAlpha = 0.62 * dim;
          c.fillStyle = "#000";
          c.beginPath();
          c.moveTo(bx + br, by);
          c.arcTo(bx + pw, by, bx + pw, by + ph2, br);
          c.arcTo(bx + pw, by + ph2, bx, by + ph2, br);
          c.arcTo(bx, by + ph2, bx, by, br);
          c.arcTo(bx, by, bx + pw, by, br);
          c.closePath();
          c.fill();
          if (selSquad) {
            c.globalAlpha = dim;
            c.strokeStyle = "#ffffff";
            c.lineWidth = 1;
            c.stroke();
          }
          c.globalAlpha = dim;
          c.fillStyle = selSquad ? "#ffffff" : SIDE_COLOR[u.side];
          c.fillText(label, feet.sx, ly + 0.5);
        }
        c.restore();
      };

      if (povMode) {
        renderPov(phase, night);
      } else {
      // --- camera ----------------------------------------------------------
      // Tactical: identity (zoom 1, anchor 0.5/0.5, focus 0.5). Ground: the
      // rig glides low over the friendly advance — zoomed, vertically
      // squashed for a grazing angle, focused below center. Everything drawn
      // inside this block is world space; overlays come after the restore.
      c.save();
      c.translate(w / 2, h * cam.fy);
      c.scale(cam.zoom, cam.zoom * cam.ysq);
      c.translate(-X(cam.ax), -Y(cam.ay));

      // --- ground ----------------------------------------------------------
      // THE FIELD BAKE (see buildGroundBake): the ground is baked once
      // over the whole field and drawn once — one photograph, seeded
      // scrub, rock, ash and wandering worn paths. The old ground was
      // a repeating pattern of a single tile whose art is a giant X of
      // crossed tire tracks; every repeat re-stamped the crossing and
      // the field read as a diamond lattice (owner 2026-10-25). Now
      // the visible world rect (inverse-mapped from the screen corners
      // through this camera transform) gets the surround tone, then
      // the bake's matching subrect over it. No pattern, no tile, no
      // repeat — at any zoom.
      {
        const lx0 = X(cam.ax) - w / 2 / cam.zoom;
        const lx1 = X(cam.ax) + w / 2 / cam.zoom;
        const ly0 = Y(cam.ay) - (h * cam.fy) / (cam.zoom * cam.ysq);
        const ly1 = Y(cam.ay) + (h * (1 - cam.fy)) / (cam.zoom * cam.ysq);
        const wx0 = lx0 / W() - 0.05;
        const wx1 = lx1 / W() + 0.05;
        const wy0 = ly0 / H() - 0.05;
        const wy1 = ly1 / H() + 0.05;
        // Surround tone under everything the bake doesn't reach.
        const grad = c.createLinearGradient(0, ly0, 0, ly1);
        grad.addColorStop(0, "#3a3226");
        grad.addColorStop(1, "#2a241b");
        c.fillStyle = grad;
        c.fillRect(lx0, ly0, lx1 - lx0, ly1 - ly0);
        // The bake itself: intersect the view with the bake's world
        // rect and map the intersection proportionally.
        const bake = buildGroundBake();
        const gb = GROUND_BAKE;
        const ix0 = Math.max(wx0, gb.min);
        const ix1 = Math.min(wx1, gb.min + gb.span);
        const iy0 = Math.max(wy0, gb.min);
        const iy1 = Math.min(wy1, gb.min + gb.span);
        if (ix1 > ix0 && iy1 > iy0) {
          const ppw = gb.size / gb.span;
          c.globalAlpha = 0.96;
          c.drawImage(
            bake,
            (ix0 - gb.min) * ppw,
            (iy0 - gb.min) * ppw,
            (ix1 - ix0) * ppw,
            (iy1 - iy0) * ppw,
            X(ix0),
            Y(iy0),
            (ix1 - ix0) * W(),
            (iy1 - iy0) * H(),
          );
          c.globalAlpha = 1;
        }
      }

      // --- terrain detail overlays (spec §8, slice 13) -----------------------
      // Live detail at Z3+: ash drifts in the blighted bands, embers pulse +
      // heat shimmers in the burnt heart, vegetation sways in the verdant
      // outskirts. Drawn over the baked ground; the corruption gradient
      // itself stays in the tile bake. Quality-gated per rung (PERFORMANCE
      // renders nothing here).
      if (overlayVisibleAtZoom(cam.zoom, WORLD_FIT_ZOOM)) {
        drawTerrainOverlays(c, overlaySpec, simTRef.current, night);
      }

      // --- vector lanes ----------------------------------------------------
      // Tactical lane markings, not color bands: a whisper of fill plus
      // dashed edge lines in the lane color. The old solid 0.16 fills stacked
      // where lanes overlap (MAIN/REAR/RESERVE all sit at y=0.5) into muddy
      // saturated bands — that was the "weird offset colors" on the phone.
      const LANE_COLOR: Record<ManeuverVector, string> = {
        MAIN: "#f59e0b",
        FLANK_LEFT: "#a78bfa",
        FLANK_RIGHT: "#a78bfa",
        REAR: "#a78bfa",
        RESERVE: "#38bdf8",
      };
      for (const v of Object.keys(VECTOR_LANES) as ManeuverVector[]) {
        if (!ui.vectorsOn[v]) continue;
        const lane = VECTOR_LANES[v];
        // North-south battles: lanes are vertical bands (flanks spread
        // east-west), spanning the padded roam area so panning past the
        // field never shows cutoff markings.
        const x0 = X(lane.x - lane.spread);
        const x1 = X(lane.x + lane.spread);
        const lc = LANE_COLOR[v];
        const ly0 = Y(-0.15);
        const ly1 = Y(WORLD_H + 0.15);
        c.save();
        c.globalAlpha = 0.05;
        c.fillStyle = lc;
        c.fillRect(x0, ly0, x1 - x0, ly1 - ly0);
        c.restore();
        c.save();
        c.globalAlpha = 0.5;
        c.strokeStyle = lc;
        c.lineWidth = 1.5;
        c.setLineDash([10, 8]);
        c.beginPath(); c.moveTo(x0, ly0); c.lineTo(x0, ly1); c.stroke();
        c.beginPath(); c.moveTo(x1, ly0); c.lineTo(x1, ly1); c.stroke();
        c.restore();
      }

      // --- grid -------------------------------------------------------------
      c.save();
      c.strokeStyle = "rgba(255,255,255,0.05)";
      c.lineWidth = 1;
      for (let gx = -0.15; gx <= WORLD_W + 0.15; gx += 0.15) {
        c.beginPath(); c.moveTo(X(gx), Y(-0.15)); c.lineTo(X(gx), Y(WORLD_H + 0.15)); c.stroke();
      }
      for (let gy = -0.15; gy <= WORLD_H + 0.15; gy += 0.15) {
        c.beginPath(); c.moveTo(X(-0.15), Y(gy)); c.lineTo(X(WORLD_W + 0.15), Y(gy)); c.stroke();
      }
      c.restore();

      // --- terrain: cover vs open ground (owner 2026-10-06) ------------------
      // Seeded per battle, visible from the approach — the player picks
      // positions with cover in mind. Units in/near cover take ~12% less
      // damage. Terrain is mapped from the air, so it renders whether or
      // not the scout survived.
      for (let fi = 0; fi < scene.terrain.length; fi++) {
        const f = scene.terrain[fi];
        const fx0 = X(f.x);
        const fy0 = Y(f.y);
        const rx = f.r * cam.zoom * w;
        const ry = f.r * cam.zoom * cam.ysq * h;
        c.save();
        if (f.kind === "ridge") {
          c.strokeStyle = "rgba(217,180,120,0.55)";
          c.lineWidth = 2;
          c.setLineDash([7, 5]);
          c.beginPath(); c.ellipse(fx0, fy0, rx, ry, 0, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
          c.strokeStyle = "rgba(217,180,120,0.3)";
          c.lineWidth = 1;
          c.beginPath(); c.ellipse(fx0, fy0, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2); c.stroke();
        } else if (f.kind === "rocks") {
          c.fillStyle = "rgba(148,163,184,0.5)";
          // Deterministic scatter — the same battle always draws the same rocks.
          const srnd = mulberry32((scene.seed ^ (0x51ab + fi * 0x1f3d)) >>> 0);
          for (let d = 0; d < 7; d++) {
            const a = srnd() * Math.PI * 2;
            const rr = srnd() * 0.8;
            const dx = Math.cos(a) * rx * rr;
            const dy = Math.sin(a) * ry * rr;
            const dr = Math.max(2, rx * (0.06 + srnd() * 0.1));
            c.beginPath(); c.arc(fx0 + dx, fy0 + dy, dr, 0, Math.PI * 2); c.fill();
          }
        } else {
          // ruins: debris field — short broken strokes in a circle.
          c.strokeStyle = "rgba(113,113,122,0.6)";
          c.lineWidth = 2;
          const srnd = mulberry32((scene.seed ^ (0x77cd + fi * 0x2b51)) >>> 0);
          for (let d = 0; d < 9; d++) {
            const a = srnd() * Math.PI * 2;
            const rr = 0.25 + srnd() * 0.7;
            const sx0 = fx0 + Math.cos(a) * rx * rr;
            const sy0 = fy0 + Math.sin(a) * ry * rr;
            const la = srnd() * Math.PI;
            const ll = 4 + srnd() * 10;
            c.beginPath();
            c.moveTo(sx0, sy0);
            c.lineTo(sx0 + Math.cos(la) * ll, sy0 + Math.sin(la) * ll);
            c.stroke();
          }
        }
        // Cover glyph — reads at a glance even on a phone.
        c.globalAlpha = 0.85;
        c.fillStyle = "#d9b478";
        c.font = `700 ${Math.max(10, rx * 0.28)}px system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("⌖", fx0, fy0);
        c.restore();
      }

      // --- radar sweep during contact ---------------------------------------
      // Tactical only — zoomed in it would sit off-frame and read as noise.
      if (fx.sweepOn && cam.zoom < WORLD_FIT_ZOOM * 2.25) {
        c.save();
        c.translate(w / 2, h / 2);
        c.rotate(fx.sweep);
        const rg = c.createConicGradient ? c.createConicGradient(0, 0, 0) : null;
        void rg;
        const grad = c.createLinearGradient(0, 0, w / 2, 0);
        grad.addColorStop(0, "rgba(56,189,248,0.28)");
        grad.addColorStop(1, "rgba(56,189,248,0)");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, Math.max(w, h) * 0.7, -0.35, 0.35);
        c.closePath();
        c.fill();
        c.restore();
      }

      const drawUnit = (u: SceneUnit) => {
        if (!ui.vectorsOn[u.vector]) return;
        // Scout gamble: the enemy disposition stays HIDDEN until the flyby
        // completes — on a shoot-down the player deploys blind and meets
        // them at first contact. Terrain still renders (mapped from the air).
        if (u.side === "defender" && scoutRef.current !== "revealed") return;
        const x = X(u.x);
        const y = Y(u.y);
        const r = Math.max(10, s * 0.022) * (u.kind === "thunder" ? 1.7 : u.kind === "dropship" ? 2.2 : 1);
        // Staging: ghost at muster, with a side-colored dashed ring so you
        // know whose muster it is at a glance.
        if (u.state === "staging") {
          c.save();
          c.globalAlpha = 0.25;
          c.fillStyle = SIDE_COLOR[u.side];
          c.beginPath(); c.arc(x, y, r * 0.8, 0, Math.PI * 2); c.fill();
          c.restore();
          c.save();
          c.globalAlpha = 0.8;
          c.strokeStyle = SIDE_COLOR[u.side];
          c.lineWidth = 1.5;
          c.setLineDash([4, 4]);
          c.beginPath(); c.arc(x, y, r * 0.8 + 2, 0, Math.PI * 2); c.stroke();
          c.restore();
          return;
        }
        // Descending: a committed hot drop — full-alpha ghost with a pulsing
        // amber ring, falling on the picked spot. Everybody sees it coming.
        if (u.state === "descending") {
          const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 150);
          c.save();
          c.globalAlpha = 0.9;
          c.fillStyle = SIDE_COLOR[u.side];
          c.beginPath(); c.arc(x, y, r * 0.8, 0, Math.PI * 2); c.fill();
          c.globalAlpha = pulse;
          c.strokeStyle = "#fbbf24";
          c.lineWidth = 2;
          c.beginPath(); c.arc(x, y, r * 0.8 + 4, 0, Math.PI * 2); c.stroke();
          c.restore();
          return;
        }
        if (u.state === "dead") return;
        const img = sprites[u.kind];
        // Directional race art (owner 2026-10-12): the map viewer sits
        // south of the field looking north — viewerAngle +π/2, screen-
        // right = +x east (0). NO-REGRESSION RULE: when the chain
        // resolves to the SHARED skin, the draw below is exactly the old
        // square draw, unflipped; only race-dir art gets flip + aspect.
        let raceDraw: { img: HTMLImageElement; flip: boolean } | null = null;
        if (!overviewShapes) {
          const race = sideRace(u.side);
          if (race) {
            const facing = facingForViewer(u.id, u.side, Math.PI / 2, 0);
            getRaceSprite(race, u.kind, facing.dir); // kick the lazy load
            const resolved = resolveUnitSprite(race, u.kind, facing.dir);
            if (resolved?.raceArt) {
              raceDraw = { img: resolved.img, flip: resolved.dir === "side" && facing.flip };
            }
          }
        }
        c.save();
        // Target-painted enemies get a red diamond.
        if (u.painted && phase === "weapons-free") {
          c.strokeStyle = "rgba(248,113,113,0.9)";
          c.lineWidth = 1.5;
          c.save();
          c.translate(x, y);
          c.rotate(Math.PI / 4);
          c.strokeRect(-r - 3, -r - 3, (r + 3) * 2, (r + 3) * 2);
          c.restore();
        }
        // FOCUS TARGET (owner 2026-10-13): the commander's picked-apart
        // target wears an amber crosshair ring — visible in the same
        // glance as the list row that selected it.
        if (ui.focusTargetId === u.id) {
          const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 160);
          c.save();
          c.globalAlpha = pulse;
          c.strokeStyle = "#fbbf24";
          c.lineWidth = 2;
          c.beginPath(); c.arc(x, y, r + 7, 0, Math.PI * 2); c.stroke();
          c.beginPath();
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
            c.moveTo(x + dx * (r + 3), y + dy * (r + 3));
            c.lineTo(x + dx * (r + 11), y + dy * (r + 11));
          }
          c.stroke();
          c.restore();
        }
        if (u.state === "engaged") {
          c.strokeStyle = SIDE_COLOR[u.side];
          c.globalAlpha = 0.7 + 0.3 * Math.sin(Date.now() / 130);
          c.lineWidth = 1.5;
          c.beginPath(); c.arc(x, y, r + 4, 0, Math.PI * 2); c.stroke();
          c.globalAlpha = 1;
        }
        // Z3 overview (slice 12): shapes, not models — the kind glyph reads
        // at altitude; the sprite returns at Z4. (Also the pre-art fallback.)
        if (!overviewShapes && raceDraw) {
          // Aspect-correct, centered on (x, y): height 2r, width by the
          // art's natural aspect, capped at 3.2r wide (the 768×256
          // longeye shrinks proportionally instead of exploding).
          const nat = raceDraw.img.naturalWidth / raceDraw.img.naturalHeight;
          let dw = r * 2 * nat;
          let dh = r * 2;
          if (dw > r * 3.2) {
            dw = r * 3.2;
            dh = dw / nat;
          }
          c.save();
          if (raceDraw.flip) {
            c.translate(x, y);
            c.scale(-1, 1);
            c.translate(-x, -y);
          }
          c.drawImage(raceDraw.img, x - dw / 2, y - dh / 2, dw, dh);
          c.restore();
        } else if (!overviewShapes && img && img.complete && img.naturalWidth > 0) {
          c.drawImage(img, x - r, y - r, r * 2, r * 2);
        } else {
          // Distinct fallback glyph per kind — types read even before the
          // art loads (or where dots are all that fit): square = Bulwark,
          // triangle = Reaver, diamond = Longeye, hexagon = Thunder,
          // ring = Warden. Side-colored like everything else.
          const rr = r * 0.85;
          c.fillStyle = SIDE_COLOR[u.side];
          traceKindGlyph(u, x, y, rr);
          c.fill();
          c.strokeStyle = SIDE_DIM[u.side];
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(x, y, r * 0.35, 0, Math.PI * 2);
          c.stroke();
        }
        // WARDEN SHIELD BUBBLE (owner 2026-10-11): a visible shimmering dome
        // around shielded units — no Warden, no bubble. It flickers as the
        // shield depletes and collapses when the Wardens die.
        const sh01 = u.shield01 ?? 0;
        const shMax = u.shieldMax ?? 0;
        if (sh01 > 0.01 && shMax > 0) {
          const wt = performance.now() / 1000;
          const flick = 0.55 + 0.45 * Math.sin(wt * 6 + x * 0.5 + y * 0.3);
          const frac = sh01 / shMax;
          const br = r * 1.9;
          c.save();
          c.globalAlpha = (0.25 + 0.55 * frac) * flick;
          const sg = c.createRadialGradient(x, y, br * 0.55, x, y, br);
          sg.addColorStop(0, "rgba(125,211,252,0)");
          sg.addColorStop(0.82, "rgba(125,211,252,0.12)");
          sg.addColorStop(1, "rgba(147,197,253,0.55)");
          c.fillStyle = sg;
          c.beginPath(); c.arc(x, y, br, 0, Math.PI * 2); c.fill();
          c.globalAlpha = (0.35 + 0.5 * frac) * flick;
          c.strokeStyle = "#7dd3fc";
          c.lineWidth = 1.6;
          c.beginPath(); c.arc(x, y, br, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
        // Integrity bars (owner 2026-10-11): stacked, depleting top-down —
        // BLUE shield (Warden-projected, first), YELLOW armor, RED hull.
        // No shield? Just armor + hull. When red goes, the unit pops.
        if (u.hp01 < 1 || sh01 > 0.01) {
          const bw = r * 2;
          const bx = x - r;
          let by = y - r - 7;
          const bar = (frac: number, color: string) => {
            c.fillStyle = "rgba(0,0,0,0.6)";
            c.fillRect(bx, by, bw, 3);
            c.fillStyle = color;
            c.fillRect(bx, by, bw * Math.max(0, Math.min(1, frac)), 3);
            by -= 4;
          };
          if (shMax > 0) bar(sh01 / shMax, "#38bdf8"); // shield — blue
          // armor is the top half of hp01, hull the bottom half
          bar(Math.max(0, (u.hp01 - 0.5) / 0.5), "#fbbf24"); // armor — yellow
          bar(Math.max(0, u.hp01 / 0.5), "#f87171"); // hull — red
          c.strokeStyle = SIDE_COLOR[u.side];
          c.lineWidth = 1;
          c.strokeRect(bx - 0.5, by + 0.5, bw + 1, (y - r - 4) - by);
        }
        // Friend/foe ring: crisp side-colored ring over a soft under-glow —
        // at a glance you know which dots are yours. 2D Plus glow, no cartoon.
        c.save();
        c.globalAlpha = 0.3;
        c.strokeStyle = SIDE_COLOR[u.side];
        c.lineWidth = 6;
        c.beginPath(); c.arc(x, y, r + 4, 0, Math.PI * 2); c.stroke();
        c.restore();
        c.save();
        c.globalAlpha = 0.9;
        c.strokeStyle = SIDE_COLOR[u.side];
        c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, r + 4, 0, Math.PI * 2); c.stroke();
        c.restore();
        // Selected squad: the commander's hand is on this bus — a bright
        // pulsing outer ring, unmistakable at any zoom.
        if (ui.selectedSquadId === u.squadId) {
          c.save();
          c.globalAlpha = 0.6 + 0.4 * Math.sin(Date.now() / 160);
          c.strokeStyle = "#ffffff";
          c.lineWidth = 2;
          c.beginPath(); c.arc(x, y, r + 9, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
        c.restore();
      };

      // Wrecks first (dead units as scorch marks) — but named ones: a dim
      // per-kind glyph + (via the label pass below) a dim side-colored tag,
      // so the graveyard still reads instead of going anonymous.
      c.save();
      for (const u of unitsRef.current) {
        if (u.state !== "dead" || !ui.vectorsOn[u.vector]) continue;
        if (u.side === "defender" && scoutRef.current !== "revealed") continue;
        const wx = X(u.x);
        const wy = Y(u.y);
        c.fillStyle = "rgba(0,0,0,0.45)";
        c.beginPath();
        c.ellipse(wx, wy, s * 0.02, s * 0.014, 0, 0, Math.PI * 2);
        c.fill();
        c.save();
        c.globalAlpha = 0.5;
        c.fillStyle = SIDE_DIM[u.side];
        traceKindGlyph(u, wx, wy, Math.max(7, s * 0.022) * 0.55);
        c.fill();
        c.restore();
      }
      c.restore();

      for (const u of unitsRef.current) drawUnit(u);

      // --- turrets ------------------------------------------------------------
      if (ui.turretsOn) {
        for (const tr of turretsRef.current) {
          // TURRET WRECK (owner 2026-10-31): destroyed turrets stay
          // on the field as husks — drawn here with their wreck face,
          // no allegiance ring, no gunner ring. They never fire and
          // are never targeted (every sim loop skips hp01 <= 0).
          const dead = tr.hp01 <= 0;
          if (tr.side === "defender" && scoutRef.current !== "revealed") continue;
          const x = X(tr.x);
          const y = Y(tr.y);
          const r = Math.max(10, s * 0.03);
          if (dead) {
            const kind = sceneTurretKind(tr);
            const wreckImg = turretWreckImage(kind);
            const faceImg = wreckImg ?? turretKindImage(kind);
            c.save();
            if (faceImg && faceImg.complete && faceImg.naturalWidth > 0) {
              const hgt = r * 3.6;
              const wid = hgt * (faceImg.naturalWidth / faceImg.naturalHeight);
              const baseY = y + r * 0.55;
              c.fillStyle = "rgba(0,0,0,0.45)";
              c.beginPath(); c.ellipse(x, baseY, wid * 0.36, r * 0.34, 0, 0, Math.PI * 2); c.fill();
              // Stand-in (intact art until the ruin lands) draws dimmed.
              if (!wreckImg) c.filter = "brightness(0.42) saturate(0.35)";
              c.drawImage(faceImg, x - wid / 2, baseY - hgt, wid, hgt);
            } else {
              c.fillStyle = "#27272a";
              c.beginPath(); c.arc(x, y, r * 0.8, 0, Math.PI * 2); c.fill();
            }
            c.restore();
            continue;
          }
          // Race FRONT art when the chain has it — the rotated draw below
          // reads the barrel direction off the art exactly as it does for
          // the shared skin; otherwise the shared turret, unchanged.
          const trRace = sideRace(tr.side);
          if (trRace) getRaceSprite(trRace, "turret", "front"); // kick the lazy load
          const trResolved = trRace ? resolveUnitSprite(trRace, "turret", "front") : null;
          const img = trResolved?.raceArt ? trResolved.img : sprites.turret;
          c.save();
          if (ui.gunnerId === tr.id) {
            c.strokeStyle = "#a5f3fc";
            c.lineWidth = 2;
            c.setLineDash([5, 4]);
            c.beginPath(); c.arc(x, y, r + 8, 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
          }
          // TURRET SKIN (owner 2026-10-31): the turret's own approved
          // face — an upright billboard of its kind's cutout, the same
          // treatment the satellite map gives it. Never rotated: the
          // cutouts are front elevations, and a spun painting reads as
          // a toy, not a gun. A side-colored ground ring + soft shadow
          // keep allegiance and footing legible under the art.
          const kindImg = turretKindImage(sceneTurretKind(tr));
          if (kindImg) {
            const hgt = r * 3.6;
            const wid = hgt * (kindImg.naturalWidth / kindImg.naturalHeight);
            const baseY = y + r * 0.55;
            c.save();
            c.fillStyle = "rgba(0,0,0,0.35)";
            c.beginPath(); c.ellipse(x, baseY, wid * 0.36, r * 0.34, 0, 0, Math.PI * 2); c.fill();
            c.strokeStyle = SIDE_COLOR[tr.side];
            c.lineWidth = Math.max(1.5, r * 0.12);
            c.beginPath(); c.ellipse(x, baseY, wid * 0.36, r * 0.34, 0, 0, Math.PI * 2); c.stroke();
            c.drawImage(kindImg, x - wid / 2, baseY - hgt, wid, hgt);
            c.restore();
          } else if (img && img.complete && img.naturalWidth > 0) {
            // The sprite's barrel points up-left in source space (≈ −135°);
            // rotate the whole sprite — the sandbag ring is circularly
            // symmetric, so only the barrel visibly turns.
            c.save();
            c.translate(x, y);
            c.rotate(tr.aim + Math.PI * 0.75);
            c.drawImage(img, -r, -r, r * 2, r * 2);
            c.restore();
          } else {
            c.fillStyle = "#3f3f46";
            c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
            c.strokeStyle = SIDE_COLOR[tr.side];
            c.lineWidth = 2;
            c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
            // Rotating barrel (fallback only).
            c.save();
            c.translate(x, y);
            c.rotate(tr.aim);
            c.fillStyle = "#d4d4d8";
            c.fillRect(0, -2, r * 1.5, 4);
            c.restore();
          }
          c.restore();
        }
      }

      // --- fx: beams, tracers, flashes, blooms, booms, rings, sparks --------
      const alpha = (life: number, max: number) => Math.max(0, Math.min(1, life / max));
      // Ground scorch decals FIRST, under the fire (Oct 13 rebuild): a
      // scorch is a ground mark — drawing it over a young fireball punched
      // a dark hole through the fireball's heart.
      c.save();
      for (const sc of fx.scorches) drawScorch(c, sc);
      c.restore();
      c.save();
      c.globalCompositeOperation = "lighter";
      for (const b of fx.beams) {
        c.strokeStyle = b.color;
        c.globalAlpha = alpha(b.life, b.maxLife) * 0.8;
        c.lineWidth = 1.5;
        c.setLineDash([6, 5]);
        c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke();
        c.setLineDash([]);
      }
      for (const tr of fx.tracers) {
        // Weapon identity (owner 2026-10-11): beams read as lasers,
        // slugs as kinetic rounds — never the same look.
        if (tr.kind === "slug") drawTracerSlug(c, tr);
        else drawTracerBeam(c, tr); // 3-pass beam: halo + body + white-hot core + bright head.
      }
      // Lobbed siege shells riding their arcs.
      for (const sh of fx.shells) drawShell(c, sh);
      // (shadowBlur retired — the layered beam strokes ARE the glow.)
      for (const f of fx.flashes) {
        // Baked glow blit (Oct 13 FX rebuild) — was a per-frame gradient.
        drawGlowAt(c, f.x, f.y, f.radius, 0.95 * alpha(f.life, f.maxLife), true);
      }
      // Point-light blooms (slice 9): drawn first in the lighter pass, over
      // ground AND units — the explosion genuinely casts light on the scene
      // for its lifetime.
      for (const bl of fx.blooms) drawBloom(c, bl);
      for (const b of fx.booms) drawExplosionBody(c, b);
      for (const sp of fx.sparks) drawSpark(c, sp);
      drawDebrisChunks(c, fx.chunks);
      drawEmbers(c, fx.embers);
      c.restore();
      c.save();
      for (const rg2 of fx.rings) {
        // Slice 9: the explosion's shockwave ring gets the rendered
        // double-stroke treatment; jammer rings keep their classic look.
        if (rg2.kind === "shock") {
          drawShockwave(c, rg2);
          continue;
        }
        const a = alpha(rg2.life, rg2.maxLife);
        c.strokeStyle = rg2.color;
        c.globalAlpha = a;
        c.lineWidth = rg2.width;
        c.beginPath();
        c.arc(rg2.x, rg2.y, rg2.maxR * (1 - a), 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
      // Smoke (normal blend, under night) — baked soft puffs now; the old
      // hard-edged flat discs read as snares/holes, not smoke (Oct 13).
      // Puffs fade IN over ~0.45s: they're born inside the fireball and
      // take over only as the fire dies (beat 3), never masking the flash.
      c.save();
      for (const b of fx.booms) {
        for (const sm of b.smoke) {
          if (sm.life <= 0) continue;
          const fadeIn = Math.min(1, (sm.maxLife - sm.life) / 0.7);
          drawSmokePuff(c, sm.x, sm.y, sm.size, alpha(sm.life, sm.maxLife) * 0.55 * fadeIn, sm.seed ?? 0);
        }
      }
      c.restore();
      // Kicked-up dust around the advance (slice 9): volumetric — layered
      // soft sprites that hang, spread, and settle; never pop in/out.
      c.save();
      for (const d of fx.dusts) drawVolDust(c, d);
      c.restore();

      // --- scout flyby: the approach-phase intel sweep -----------------------
      // A fast streak over the enemy (north) half during the approach. On a
      // shoot-down the visual ends in a flak burst + falling streak at the
      // kill point — then nothing: the disposition stays hidden.
      {
        const sc = scoutRef.current;
        const t = simTRef.current;
        if (sc === "flying") {
          const p = Math.min(1, Math.max(0, (t - FLYBY_START_S) / (REVEAL_S - FLYBY_START_S)));
          const sx = 0.75 + 0.35 * Math.sin(p * Math.PI * 2);
          const sy = 1.35 - p * 1.15;
          const px = X(sx);
          const py = Y(sy);
          c.save();
          c.strokeStyle = "rgba(165,243,252,0.85)";
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(px - 46, py + 30);
          c.lineTo(px, py);
          c.stroke();
          c.fillStyle = "#ecfeff";
          c.beginPath(); c.arc(px, py, 4, 0, Math.PI * 2); c.fill();
          c.fillStyle = "rgba(165,243,252,0.9)";
          c.font = "700 10px system-ui, sans-serif";
          c.textAlign = "left";
          c.textBaseline = "middle";
          c.fillText("SCOUT", px + 8, py - 8);
          c.restore();
        } else if (sc === "lost" && t < SHOOTDOWN_S + 4) {
          // Falling debris after the flak kill.
          const kp = (SHOOTDOWN_S - FLYBY_START_S) / (REVEAL_S - FLYBY_START_S);
          const kx = 0.75 + 0.35 * Math.sin(kp * Math.PI * 2);
          const ky = 1.35 - kp * 1.15;
          const fp = Math.min(1, (t - SHOOTDOWN_S) / 4);
          const dx0 = X(kx + fp * 0.12);
          const dy0 = Y(ky + fp * 0.35);
          c.save();
          c.strokeStyle = `rgba(248,113,113,${1 - fp})`;
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(X(kx), Y(ky));
          c.lineTo(dx0, dy0);
          c.stroke();
          c.fillStyle = `rgba(254,205,211,${1 - fp})`;
          c.beginPath(); c.arc(dx0, dy0, 4, 0, Math.PI * 2); c.fill();
          c.fillStyle = `rgba(248,113,113,${1 - fp * 0.7})`;
          c.font = "700 10px system-ui, sans-serif";
          c.textAlign = "left";
          c.textBaseline = "middle";
          c.fillText("SCOUT LOST", dx0 + 8, dy0 - 8);
          c.restore();
        }
      }

      // --- order ping: the accepted order, drawn then fading ----------------
      // Dashed path from the squad's old centroid to the destination plus a
      // pulsing gold ring on the objective. The order READS on the map.
      const ping = orderPingRef.current;
      if (ping) {
        const t = simTRef.current;
        // "acknowledged/plotting" → "moving": while the command delay runs,
        // the ping is dim amber and dashed; once the squad steps off it goes
        // bright. The ping lives until a few seconds after step-off.
        const plotting = t < ping.atS;
        const age = Math.max(0, t - ping.atS);
        const plife = Math.max(0, 1 - age / 4);
        if (plife > 0) {
          c.save();
          c.globalAlpha = plotting ? 0.35 : plife;
          c.strokeStyle = "rgba(255,255,255,0.85)";
          c.lineWidth = 1.5;
          c.setLineDash([8, 6]);
          c.beginPath();
          c.moveTo(X(ping.fx), Y(ping.fy));
          c.lineTo(X(ping.x), Y(ping.y));
          c.stroke();
          c.setLineDash([]);
          const pr = s * 0.032 * (1 + 0.25 * Math.sin(Date.now() / 150));
          c.strokeStyle = plotting ? "#f59e0b" : "#fbbf24";
          if (plotting) c.setLineDash([4, 3]);
          c.lineWidth = 2.5;
          c.beginPath(); c.arc(X(ping.x), Y(ping.y), pr, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
      }

      // --- movement tracers (owner 2026-10-11) ------------------------------
      // OWN squads: a full dashed line from the squad's centroid to its
      // destination — Hans tracks at a glance what's moving where. ENEMY
      // squads: a short direction tick only — you SEE they're moving and
      // roughly which way, but never their destination. That's hidden intel.
      {
        const own = new Map<string, SceneUnit[]>();
        const foe = new Map<string, SceneUnit[]>();
        for (const u of unitsRef.current) {
          if (u.state !== "advancing") continue;
          const m = u.side === "attacker" ? own : foe;
          const arr = m.get(u.squadId) ?? [];
          arr.push(u);
          m.set(u.squadId, arr);
        }
        for (const [, members] of own) {
          let cx = 0, cy = 0, tx = 0, ty = 0;
          for (const u of members) { cx += u.x; cy += u.y; tx += u.tx; ty += u.ty; }
          cx /= members.length; cy /= members.length;
          tx /= members.length; ty /= members.length;
          c.save();
          c.strokeStyle = "rgba(251,191,36,0.95)";
          c.lineWidth = 3.5;
          c.setLineDash([7, 5]);
          c.beginPath(); c.moveTo(X(cx), Y(cy)); c.lineTo(X(tx), Y(ty)); c.stroke();
          c.setLineDash([]);
          // destination diamond
          c.fillStyle = "rgba(251,191,36,0.9)";
          const dr = 5;
          c.beginPath();
          c.moveTo(X(tx), Y(ty) - dr); c.lineTo(X(tx) + dr, Y(ty));
          c.lineTo(X(tx), Y(ty) + dr); c.lineTo(X(tx) - dr, Y(ty));
          c.closePath(); c.fill();
          c.restore();
        }
        for (const [, members] of foe) {
          let cx = 0, cy = 0, dx = 0, dy = 0;
          for (const u of members) {
            cx += u.x; cy += u.y; dx += u.tx - u.x; dy += u.ty - u.y;
          }
          cx /= members.length; cy /= members.length;
          const l = Math.hypot(dx, dy);
          if (l < 0.01) continue;
          dx /= l; dy /= l;
          // short tick in the movement direction — direction, not destination
          const tickW = 0.045; // world units
          const ex = cx + dx * tickW, ey = cy + dy * tickW;
          c.save();
          c.strokeStyle = "rgba(248,113,113,0.9)";
          c.lineWidth = 3;
          c.lineCap = "round";
          c.beginPath(); c.moveTo(X(cx), Y(cy)); c.lineTo(X(ex), Y(ey)); c.stroke();
          // arrowhead
          const ah = 0.016;
          const px = -dy, py = dx;
          c.fillStyle = "rgba(248,113,113,0.9)";
          c.beginPath();
          c.moveTo(X(ex + dx * ah), Y(ey + dy * ah));
          c.lineTo(X(ex + px * ah * 0.7), Y(ey + py * ah * 0.7));
          c.lineTo(X(ex - px * ah * 0.7), Y(ey - py * ah * 0.7));
          c.closePath(); c.fill();
          c.restore();
        }
      }

      // --- siege aim targeter (owner 2026-10-11) ---------------------------
      // The draggable blast circle: amber ring = clear, RED ring + warning
      // label = own units inside the 20m falloff — shells don't discriminate.
      {
        const aim = ui.siegeAim;
        if (aim) {
          const ax = X(aim.x);
          const ay = Y(aim.y);
          const rpx = SIEGE_SPLASH_R * W();
          let friendliesInBlast = 0;
          for (const u of unitsRef.current) {
            if (u.side !== "attacker" || u.state === "dead" || u.state === "staging") continue;
            if (Math.hypot(u.x - aim.x, u.y - aim.y) < SIEGE_SPLASH_R) friendliesInBlast++;
          }
          const warn = friendliesInBlast > 0;
          const col = warn ? "248,113,113" : "251,191,36";
          const pulse = 0.55 + 0.15 * Math.sin(performance.now() / 300);
          c.save();
          c.beginPath();
          c.arc(ax, ay, rpx, 0, Math.PI * 2);
          c.fillStyle = `rgba(${col},0.07)`;
          c.fill();
          c.lineWidth = 2.5;
          c.setLineDash([12, 7]);
          c.strokeStyle = `rgba(${col},${pulse + 0.25})`;
          c.beginPath();
          c.arc(ax, ay, rpx, 0, Math.PI * 2);
          c.stroke();
          c.setLineDash([]);
          // Explosion icon at the aim point — the grab handle.
          c.font = "600 15px system-ui";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("💥", ax, ay);
          if (warn) {
            c.font = "700 10px system-ui";
            c.fillStyle = `rgba(248,113,113,${pulse + 0.25})`;
            c.fillText("⚠ FRIENDLIES IN BLAST", ax, ay - rpx - 12);
          }
          c.restore();
        }
      }

      // --- Longeye movement report: highlight + direction arrow -------------
      // The reported squad pulses amber; the arrow is a fixed-length
      // direction vector — the moving squad + its direction, never a perfect
      // destination readout.
      {
        const t = simTRef.current;
        const hl = highlightRef.current;
        if (hl && t < hl.until) {
          const pulse = 1 + 0.2 * Math.sin(Date.now() / 180);
          c.save();
          c.strokeStyle = "rgba(251,191,36,0.95)";
          c.lineWidth = 2.5;
          for (const u of hl.units) {
            if (u.state === "dead") continue;
            const hr = Math.max(12, s * 0.026) * pulse;
            c.beginPath(); c.arc(X(u.x), Y(u.y), hr, 0, Math.PI * 2); c.stroke();
          }
          c.restore();
        }
        const ar = arrowRef.current;
        if (ar && t < ar.until) {
          const ax = X(ar.x);
          const ay = Y(ar.y);
          const bx = X(ar.x + ar.dx);
          const by = Y(ar.y + ar.dy);
          c.save();
          c.strokeStyle = "rgba(251,191,36,0.95)";
          c.fillStyle = "rgba(251,191,36,0.95)";
          c.lineWidth = 3;
          c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
          const ang = Math.atan2(by - ay, bx - ax);
          const hl2 = 12;
          c.beginPath();
          c.moveTo(bx, by);
          c.lineTo(bx - hl2 * Math.cos(ang - 0.4), by - hl2 * Math.sin(ang - 0.4));
          c.lineTo(bx - hl2 * Math.cos(ang + 0.4), by - hl2 * Math.sin(ang + 0.4));
          c.closePath(); c.fill();
          c.restore();
        }
      }

      c.restore(); // camera off — overlays below are screen space
      } // end top-down block (the POV branch rendered its own world above)

      // --- night overlay --------------------------------------------------------
      if (night > 0.02 && !povMode) {
        c.save();
        c.fillStyle = `rgba(8,12,40,${0.62 * night})`;
        c.fillRect(-14, -14, w + 28, h + 28);
        // City-light-style glints on muzzle flashes read through; add lamp dots at turrets.
        if (ui.turretsOn) {
          c.globalCompositeOperation = "lighter";
          for (const tr of turretsRef.current) {
            if (tr.hp01 <= 0) continue;
            const g4 = c.createRadialGradient(X(tr.x), Y(tr.y), 0, X(tr.x), Y(tr.y), 26);
            g4.addColorStop(0, `rgba(147,197,253,${0.5 * night})`);
            g4.addColorStop(1, "rgba(147,197,253,0)");
            c.fillStyle = g4;
            c.beginPath(); c.arc(X(tr.x), Y(tr.y), 26, 0, Math.PI * 2); c.fill();
          }
        }
        c.restore();
      }

      // --- unit labels ---------------------------------------------------------
      // "Name the damn icons." Every unit carries its type tag in screen
      // space (crisp at any zoom — no squash distortion): BULWARK, REAVER,
      // LONGEYE, THUNDER, WARDEN, DROPSHIP. Side-colored text on a dark
      // pill, matching the friend/foe rings. Staging ghosts get dim tags so
      // the muster reads too, and wrecks get dim tags so the fallen keep
      // their names. Toggleable in the Controls glass (LABELS).
      // Slice 12: labels are Z4 command UI — the Z3 overview stays clean
      // (spec §5: command UI fades in only at Z4).
      if (ui.labelsOn && !overviewShapes && !povMode) {
        c.save();
        c.font = "700 9px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        // Zoom-aware label density (owner 2026-10-06): declutter when zoomed
        // out (every 6th unit), thin the middle (every 3rd), full labels when
        // zoomed in — a big battle stays readable on a narrow phone. Engaged
        // units and the selected squad always label: the fight is the point.
        const fitZ = WORLD_FIT_ZOOM * (ground ? 3.2 : 1);
        const stride = cam.zoom < fitZ * 1.15 ? 6 : cam.zoom < fitZ * 1.9 ? 3 : 1;
        // DE-COLLISION (owner 2026-10-25): the stride alone still let the
        // surviving plates stack into an illegible pile at full zoom-out —
        // the armies stand shoulder to shoulder and every plate wanted the
        // same few pixels. Candidates now collect first, then place
        // greedily in priority order (selected squad, the engaged, then
        // muster order): each plate tries its home spot, then a fan of
        // alternates (stacked above, below the unit, stepped aside); a
        // plate that finds no clear air is thinned OUT. No two plates
        // ever overlap, so whatever remains on screen is readable.
        const PH = 13;
        interface LabelCand {
          sx: number; ly: number; rScr: number; pw: number;
          label: string; dim: number; sel: boolean; col: string; prio: number;
        }
        const cands: LabelCand[] = [];
        let li = 0;
        for (const u of unitsRef.current) {
          if (!ui.vectorsOn[u.vector]) continue;
          if (u.side === "defender" && scoutRef.current !== "revealed") continue;
          const idx = li++;
          const selSquad = ui.selectedSquadId === u.squadId;
          if (stride > 1 && idx % stride !== 0 && u.state !== "engaged" && !selSquad) continue;
          // Camera-origin frame (slice 7): identical math, one transform source.
          const { sx, sy } = worldToScreen(rigCamera(cam), w, h, u.x, u.y);
          if (sx < -70 || sx > w + 70 || sy < -40 || sy > h + 40) continue;
          const dim = u.state === "staging" ? 0.55 : u.state === "dead" ? 0.38 : 1;
          const label = `${UNIT_KIND_LABEL[u.kind].toUpperCase()} · T${u.tier}`;
          const tw = c.measureText(label).width;
          const rScr = Math.max(7, s * 0.022) * cam.zoom;
          cands.push({
            sx, ly: sy - rScr - 13, rScr, pw: tw + 9, label, dim,
            sel: selSquad, col: SIDE_COLOR[u.side],
            prio: selSquad ? 0 : u.state === "engaged" ? 1 : 2,
          });
        }
        cands.sort((a, b2) => a.prio - b2.prio); // stable: muster order holds within a tier
        const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
        for (const cd of cands) {
          const spots: [number, number][] = [
            [cd.sx, cd.ly],
            [cd.sx, cd.ly - (PH + 3)],
            [cd.sx, cd.ly - 2 * (PH + 3)],
            [cd.sx, cd.ly + 2 * (cd.rScr + PH)],
            [cd.sx - cd.pw / 2 - 12, cd.ly],
            [cd.sx + cd.pw / 2 + 12, cd.ly],
            [cd.sx, cd.ly - 3 * (PH + 3)],
          ];
          let px = 0;
          let py = 0;
          let ok = false;
          for (const [tx, ty] of spots) {
            const x0 = tx - cd.pw / 2 - 1.5;
            const x1 = tx + cd.pw / 2 + 1.5;
            const y0 = ty - PH / 2 - 1.5;
            const y1 = ty + PH / 2 + 1.5;
            if (x0 < -4 || x1 > w + 4 || y0 < 0 || y1 > h) continue;
            let hit = false;
            for (const p of placed) {
              if (x0 < p.x1 && x1 > p.x0 && y0 < p.y1 && y1 > p.y0) { hit = true; break; }
            }
            if (!hit) {
              px = tx; py = ty; ok = true;
              placed.push({ x0, y0, x1, y1 });
              break;
            }
          }
          if (!ok) continue; // no clear air — this plate sits this frame out
          c.globalAlpha = 0.62 * cd.dim;
          c.fillStyle = "#000";
          c.beginPath();
          const bx = px - cd.pw / 2;
          const by = py - PH / 2;
          const br = 4;
          c.moveTo(bx + br, by);
          c.arcTo(bx + cd.pw, by, bx + cd.pw, by + PH, br);
          c.arcTo(bx + cd.pw, by + PH, bx, by + PH, br);
          c.arcTo(bx, by + PH, bx, by, br);
          c.arcTo(bx, by, bx + cd.pw, by, br);
          c.closePath();
          c.fill();
          if (cd.sel) {
            c.globalAlpha = cd.dim;
            c.strokeStyle = "#ffffff";
            c.lineWidth = 1;
            c.stroke();
          }
          c.globalAlpha = cd.dim;
          c.fillStyle = cd.sel ? "#ffffff" : cd.col;
          c.fillText(cd.label, px, py + 0.5);
        }
        c.restore();
      }

      // --- POV unit labels: projected pills over the skins ----------------------
      if (ui.labelsOn && povMode) renderPovLabels();

      // --- vignette ---------------------------------------------------------------
      const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.5)");
      c.fillStyle = vg;
      c.fillRect(-14, -14, w + 28, h + 28);

      // --- phase banner -------------------------------------------------------------
      c.save();
      const PHASE_COLORS: Record<ScenePhase, string> = {
        approach: "#38bdf8",
        touchdown: "#a3e635",
        contact: "#fbbf24",
        "weapons-free": "#f87171",
        resolved: "#a1a1aa",
      };
      const pc = PHASE_COLORS[victorRef.current ? "resolved" : phase];
      c.font = "700 11px system-ui, sans-serif";
      c.fillStyle = pc;
      c.globalAlpha = 0.95;
      c.fillText(
        victorRef.current ? "RESOLVED" : (SCENE_PHASES.find((p) => p.phase === phase)?.label ?? phase),
        12, 20,
      );
      c.restore();

      // --- victor banner: threshold victory, center screen ------------------
      // The field breaks at the casualty threshold — one side holds it.
      const victor = victorRef.current;
      if (victor) {
        const vname = victor === "attacker" ? scene.attackerName : scene.defenderName;
        const vcolor = victor === "attacker" ? "#34d399" : "#ef4444";
        c.save();
        c.textAlign = "center";
        c.textBaseline = "middle";
        const vtext = clockFailRef.current
          ? "⏱ THE DEFENSE HELD — RAID FAILED"
          : `${vname.toUpperCase()} HOLDS THE FIELD`;
        c.font = "800 24px system-ui, sans-serif";
        const vw = c.measureText(vtext).width + 64;
        c.fillStyle = "rgba(0,0,0,0.62)";
        c.beginPath();
        c.roundRect(w / 2 - vw / 2, h / 2 - 44, vw, 88, 12);
        c.fill();
        c.strokeStyle = vcolor;
        c.globalAlpha = 0.7;
        c.lineWidth = 1.5;
        c.stroke();
        c.globalAlpha = 1;
        c.fillStyle = vcolor;
        c.fillText(vtext, w / 2, h / 2 - 12);
        c.font = "600 12px system-ui, sans-serif";
        c.fillStyle = "#d4d4d8";
        c.fillText("casualty threshold reached — the field breaks", w / 2, h / 2 + 20);
        c.restore();
      }

      // --- order toast: the judge's refusal, on the canvas ------------------
      // Illegal orders are never silent — the reason shows where the tap
      // happened to be seen: top-center, red-bordered, 2.6 seconds.
      const toast = toastRef.current;
      if (toast) {
        const ageMs = performance.now() - toast.born;
        const tlife = Math.max(0, 1 - ageMs / 2600);
        if (tlife > 0) {
          c.save();
          c.globalAlpha = Math.min(1, tlife * 2.5);
          c.font = "700 12px system-ui, sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          const ttw = c.measureText(toast.text).width;
          const tpw = ttw + 28;
          const tph = 30;
          const tbx = w / 2 - tpw / 2;
          const tby = 44;
          const tbr = 8;
          c.beginPath();
          c.moveTo(tbx + tbr, tby);
          c.arcTo(tbx + tpw, tby, tbx + tpw, tby + tph, tbr);
          c.arcTo(tbx + tpw, tby + tph, tbx, tby + tph, tbr);
          c.arcTo(tbx, tby + tph, tbx, tby, tbr);
          c.arcTo(tbx, tby, tbx + tpw, tby, tbr);
          c.closePath();
          c.fillStyle = "rgba(24,10,10,0.9)";
          c.fill();
          c.strokeStyle = "#f87171";
          c.lineWidth = 1.5;
          c.stroke();
          c.fillStyle = "#fca5a5";
          c.fillText(toast.text, w / 2, tby + tph / 2 + 0.5);
          c.restore();
        }
      }

      // --- ground-cam foreground --------------------------------------------------
      // Near-field silhouettes sliding against the camera anchor: the near
      // field moves opposite and faster, which is what reads as LOW.
      if (cam.zoom > 1.4 && !povMode) {
        const mdx = (cam.ax - cam.gx) * w;
        const mdy = (cam.ay - cam.gy) * h;
        c.save();
        for (const t of TUFTS) {
          const px = t.x * w - mdx * 2.4 * t.depth;
          const py = t.y * h - mdy * 2.4 * t.depth;
          const wrapW = w + 160;
          const wx = ((((px + 80) % wrapW) + wrapW) % wrapW) - 80;
          if (t.mote) {
            c.globalAlpha = 0.35;
            c.fillStyle = "#d6c9a8";
            c.beginPath(); c.arc(wx, py, 1.6, 0, Math.PI * 2); c.fill();
          } else {
            const g5 = c.createRadialGradient(wx, py, 0, wx, py, t.s);
            g5.addColorStop(0, "rgba(12,9,6,0.5)");
            g5.addColorStop(1, "rgba(12,9,6,0)");
            c.globalAlpha = 1;
            c.fillStyle = g5;
            c.beginPath();
            c.ellipse(wx, py, t.s, t.s * 0.55, 0, 0, Math.PI * 2);
            c.fill();
          }
        }
        c.restore();
      }

      c.restore(); // un-scale
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("wheel", onWheelNative);
      battleSfx.detach(); // silence the war when the scene closes
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id]);

  // ---- gestures: drag = pan, pinch = zoom, two-finger drag = orbit, tap = select ---
  // The click-to-command layer coming next uses tap-to-select then
  // tap-to-move, so pan/zoom must never swallow taps: a pointer that moves
  // less than 10px is a tap, period. Double-tap recenters the map.
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const downRef = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const lastTapRef = useRef(0);
  /** Two-pointer state: the pinch's last spread (d) AND the gesture's
   *  last centroid (cx, cy) — the orbit reads the centroid's travel
   *  while the pinch reads the spread's change; one decomposition, no
   *  cross-talk (see onPointerMove). */
  const pinchRef = useRef<{ d: number; cx: number; cy: number; ang: number } | null>(null);
  /** TUTORIAL EARS (Nov 19 2026): accumulated camera travel toward the
   *  guided battle's camera-lesson thresholds — orbit azimuth/elevation
   *  (radians) and drag-scroll center travel (world units). The orbit
   *  funnel (povOrbitBy) and the drag-scroll (povPanDrag) feed it;
   *  crossing a threshold reports the move on the tutorial bus and
   *  resets that axis, so a lesson step completes only on a real,
   *  deliberate camera move — from any input path. */
  const camTeachRef = useRef<{ az: number; el: number; move: number; zoom: number; cx: number | null; cy: number | null }>({
    az: 0,
    el: 0,
    move: 0,
    zoom: 0,
    cx: null,
    cy: null,
  });
  /** The right-mouse orbit drag (desktop parity for the two-finger
   *  orbit). Tracked OUTSIDE pointersRef on purpose: a mouse held for
   *  orbiting must never be mistaken for a second pinch finger. */
  const orbitMouseRef = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Siege targeter drag (owner 2026-10-11): pointer id while dragging the aim targeter. */
  const siegeDragRef = useRef<number | null>(null);

  const canvasCss = () => {
    const canvas = canvasRef.current;
    if (!canvas) return { w: 1, h: 1 };
    const r = canvas.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  };

  /** Screen (canvas-relative CSS px) → world ground point, per camera
   *  mode. The POV unprojects the perspective ray onto the ground plane —
   *  a sky tap returns null (no ground there, no order). Other modes use
   *  the camera-origin frame as before. */
  const tapToWorld = (pxCss: number, pyCss: number): { x: number; y: number } | null => {
    const { w, h } = canvasCss();
    if (sceneUISnapshot().cameraMode === "command") {
      return unprojectToGround(povRef.current.cam, w, h, pxCss, pyCss);
    }
    return screenToWorld(rigCamera(camRef.current), w, h, pxCss, pyCss);
  };

  /** World → screen (CSS px), per camera mode — siege targeter anchoring. */
  const worldToScreenCss = (wx: number, wy: number): { sx: number; sy: number } => {
    const { w, h } = canvasCss();
    if (sceneUISnapshot().cameraMode === "command") {
      const p = projectPoint(povRef.current.cam, w, h, wx, wy, 0);
      return { sx: p.sx, sy: p.sy };
    }
    return worldToScreen(rigCamera(camRef.current), w, h, wx, wy);
  };

  /** Drag-scroll the map (ground + tactical paths; command mode's
   *  drag-scroll is the anchored povPanDrag below). Ground pans a tight
   *  offset around its follow-cam; tactical pans the anchor itself.
   *  Always clamped on-field. */
  const panBy = (dxCss: number, dyCss: number) => {
    const cam = camRef.current;
    const ui = sceneUISnapshot();
    const { w, h } = canvasCss();
    const ez = Math.max(0.2, cam.zoom);
    if (ui.cameraMode === "command") {
      // FREE CAMERA: panBy reaches this branch only from the pinch path
      // (single-finger drags route to povPanDrag) — and in a pinch the
      // position HOLDS. Pinch is zoom, never a pan: the ship moves only
      // as his fingers direct (owner 2026-11-02).
      return;
    }
    if (ui.cameraMode !== "tactical") {
      cam.pox = Math.max(-0.18, Math.min(0.18, cam.pox - dxCss / (ez * w)));
      cam.poy = Math.max(-0.18, Math.min(0.18, cam.poy - dyCss / (ez * cam.ysq * h)));
    } else {
      const halfW = WORLD_W / 2 / ez;
      const halfH = WORLD_H / 2 / (ez * cam.ysq);
      cam.uax = clampFieldAnchor(cam.uax - dxCss / (ez * w), halfW, FIELD_HI_X);
      cam.uay = clampFieldAnchor(cam.uay - dyCss / (ez * cam.ysq * h), halfH, FIELD_HI_Y);
      cam.ax = cam.uax;
      cam.ay = cam.uay;
    }
  };

  /** FREE CAMERA drag-scroll (owner 2026-11-02: "hand down, move across
   *  the screen, scroll"): the ground point grabbed at pointer-down
   *  stays exactly under the finger — a 1:1 map-style scroll, in feel
   *  and in fact. The ship's position is SET on every move event, never
   *  eased: the finger stops, the view has already stopped; the finger
   *  lifts, the view holds. No momentum exists anywhere in this path.
   *  Unprojection is translation-invariant (the ground offset from the
   *  ship depends only on h/heading/pitch), so a single exact step
   *  keeps the grabbed point pinned under the finger. A pointer over
   *  the sky has no ground to grab — that increment is skipped, never
   *  guessed. The target is fenced by clampPovPan — which fences the
   *  ground point at the CENTER of his view to the battle area (plus a
   *  hand's breadth), the same fence at every zoom (Nov 12 2026). The
   *  pan also re-seats the ORBIT center on the fenced view's center:
   *  when he later swings, he swings around the point he is actually
   *  looking at, never around a stale one. */
  const povPanDrag = (pxCss: number, pyCss: number) => {
    const anchor = povDragRef.current;
    if (!anchor) return;
    const { w, h } = canvasCss();
    const pv = povRef.current;
    const probe = { ...pv.cam, x: pv.tx, y: pv.ty };
    const g = unprojectToGround(probe, w, h, pxCss, pyCss);
    if (!g) return;
    const clamped = clampPovPan(pv.tx + (anchor.gx - g.x), pv.ty + (anchor.gy - g.y), pv.cam, WORLD_W, WORLD_H);
    pv.tx = clamped.x;
    pv.ty = clamped.y;
    pv.cam.x = clamped.x;
    pv.cam.y = clamped.y;
    const center = povOrbitCenter(pv.cam);
    pv.cx = center.x;
    pv.cy = center.y;
    // TUTORIAL EARS: a real drag-scroll moves the view's center —
    // accumulate the travel; a deliberate move reports itself (the
    // camera lesson's MOVE step). One finger or the mouse's left
    // button both land here — the same ears for every device.
    const acc = camTeachRef.current;
    if (acc.cx !== null && acc.cy !== null) acc.move += Math.hypot(center.x - acc.cx, center.y - acc.cy);
    acc.cx = center.x;
    acc.cy = center.y;
    if (acc.move >= 0.03) {
      acc.move = 0;
      noteTutEvent({ name: "camera-move" });
    }
  };

  /** THE ORBIT gesture (owner 2026-11-12: "Can I have that? Of
   *  course I can."): the two-finger drag's centroid travel (and the
   *  right-mouse drag's travel, desktop parity) swings the camera
   *  AROUND the ground point at his screen's center — azimuth around,
   *  elevation up/down the sphere. Only the targets (az/el) are
   *  written here, by the pure reducer in pov-projection; the frame
   *  loop derives the ship from them. Nothing else in the camera
   *  reads this path: the reducer never touches the pan target, the
   *  center, or the zoom — separation by construction. Command mode
   *  only: the tactical and ground rigs keep their own controls. */
  const povOrbitBy = (dcxPx: number, dcyPx: number) => {
    if (sceneUISnapshot().cameraMode !== "command") return;
    const pv = povRef.current;
    const prevAz = pv.az;
    const prevEl = pv.el;
    const next = povOrbitDrag({ az: pv.az, el: pv.el }, dcxPx, dcyPx);
    pv.az = next.az;
    pv.el = next.el;
    // TUTORIAL EARS: every orbit path funnels through here (two-finger
    // drag, two-finger twist, right-mouse drag) — accumulate each axis
    // and report a real tilt / rotate once the travel crosses a
    // deliberate-move threshold (the camera lesson's steps).
    const acc = camTeachRef.current;
    acc.az += wrapPovAngle(next.az - prevAz);
    acc.el += next.el - prevEl;
    if (Math.abs(acc.az) >= 0.14) {
      acc.az = 0;
      noteTutEvent({ name: "camera-rotate" });
    }
    if (Math.abs(acc.el) >= 0.1) {
      acc.el = 0;
      noteTutEvent({ name: "camera-tilt" });
    }
  };

  /** Zoom around a focal point (canvas-relative CSS px). */
  const zoomBy = (factor: number, fxCss: number, fyCss: number) => {
    const cam = camRef.current;
    const ui = sceneUISnapshot();
    const mode = ui.cameraMode;
    // CAMERA FREEDOM + fingers only (owner 2026-11-02): with the −/+
    // buttons gone, pinch/wheel ARE the zoom — in command mode they run
    // the store's whole travel [0.25, 4] (the 1,000 ft-equivalent wide
    // to the 50 ft-equivalent close-in, as telescope magnification —
    // Nov 12 2026), not the old 2.4 follow-cam cap that only the
    // buttons could pass. In command mode the focal arguments are
    // deliberately unused: the telescope magnifies about the screen's
    // exact center and the ship does not move, so there is no focal
    // point to chase. Ground keeps its tighter cap (the dirt cam's
    // readability); tactical always ran the full travel.
    const zMax = mode === "ground" ? GROUND_ZOOM_MAX : ZOOM_MAX;
    const newUz = Math.max(ZOOM_MIN, Math.min(zMax, ui.zoomLevel * factor));
    if (newUz === ui.zoomLevel) return;
    // TUTORIAL EARS (zoom): every zoom path funnels through here
    // (pinch, wheel) — accumulate the signed level travel and report
    // a deliberate zoom at a real threshold. The observer's plain
    // "zoom" event fires on ANY level change (the wide-picture
    // lesson reads it); the camera lesson reads this gated one, so
    // gesture noise — the transient spread wobble inside a two-finger
    // drag, which cancels signed — can never complete its zoom step.
    {
      const acc = camTeachRef.current;
      acc.zoom += newUz - ui.zoomLevel;
      if (Math.abs(acc.zoom) >= 0.2) {
        acc.zoom = 0;
        noteTutEvent({ name: "camera-zoom" });
      }
    }
    const { w, h } = canvasCss();
    const oldEz = Math.max(0.2, cam.zoom);
    // World point under the focal point, in tactical fractions.
    const wxx = cam.ax + (fxCss - w / 2) / (oldEz * w);
    const wyy = cam.ay + (fyCss - h * cam.fy) / (oldEz * cam.ysq * h);
    setZoomLevel(newUz);
    if (mode === "tactical") {
      // Keep the focal world point under the cursor — no drift while zooming.
      const newEz = newUz; // tactical modeZoom = WORLD_FIT_ZOOM
      const halfW = WORLD_W / 2 / newEz;
      const halfH = WORLD_H / 2 / (newEz * cam.ysq);
      cam.uax = clampFieldAnchor(wxx - (fxCss - w / 2) / (newEz * w), halfW, FIELD_HI_X);
      cam.uay = clampFieldAnchor(wyy - (fyCss - h * cam.fy) / (newEz * cam.ysq * h), halfH, FIELD_HI_Y);
      cam.ax = cam.uax;
      cam.ay = cam.uay;
    }
  };

  // THE KEYBOARD MAP on the battle board (Nov 21 2026; game/keyboard.ts).
  // Every key routes through the room its tap already uses: T/Tab set
  // the gunner's target through setGunTarget (the tap's own setter),
  // 1–9 pick a squad through setSelectedSquad (the quick-pick's own),
  // arrows pan through panBy / the POV drag-scroll, Q turns through
  // povOrbitBy, V talks through the console's own mic button. The lock
  // lives in the gunner seat — the seat with the crosshair; off that
  // seat the board has no lock verb (the enemy list's pendingTargetId
  // is a marker nothing consumes), so T/Tab stand ready and do nothing
  // there. Named in KEYBOARD-CHECKPOINT §0.5.
  const kbSquadTapRef = useRef(createDoubleTapTracker());
  const kbTalkRef = useRef<"comms-window-mic" | "voice-mic" | null>(null);
  useEffect(() => {
    const claim = ++kbSceneClaim;
    const enemiesAlive = () =>
      unitsRef.current.filter((u) => u.side !== "attacker" && u.state !== "dead" && u.state !== "staging");
    const kbLockCrosshair = (): boolean => {
      const ui = sceneUISnapshot();
      if (!ui.gunnerId) return false;
      const { w, h } = canvasCss();
      if (ui.cameraMode === "command") {
        // The crosshair's own hit test (handleTap's): a troop picture
        // covering the center is the target under the crosshair; else
        // the nearest picture to it, inside a hand's breadth.
        let cover: (typeof povHitsRef.current)[number] | null = null;
        let near: (typeof povHitsRef.current)[number] | null = null;
        let nd = 140;
        for (const hb of povHitsRef.current) {
          if (!hb.unit || hb.unit.side === "attacker" || hb.unit.state === "dead" || hb.unit.state === "staging") continue;
          if (Math.abs(hb.sx - w / 2) <= hb.hw && Math.abs(hb.sy - h / 2) <= hb.hh) {
            if (!cover || hb.depth < cover.depth) cover = hb;
          }
          const d = Math.hypot(hb.sx - w / 2, hb.sy - h / 2);
          if (d < nd) {
            nd = d;
            near = hb;
          }
        }
        const pick = cover ?? near;
        if (!pick?.unit) return false;
        setGunTarget(pick.unit.id);
        battleSfx.uiClick();
        return true;
      }
      // Tactical/ground rigs: the tap's own search (resolveTap's 0.06),
      // centered — the unit the crosshair stands on.
      const c = screenToWorld(rigCamera(camRef.current), w, h, w / 2, h / 2);
      let best: SceneUnit | null = null;
      let bd = 0.06;
      for (const u of enemiesAlive()) {
        const d = Math.hypot(u.x - c.x, u.y - c.y);
        if (d < bd) {
          bd = d;
          best = u;
        }
      }
      if (!best) return false;
      setGunTarget(best.id);
      battleSfx.uiClick();
      return true;
    };
    const kbCycleTarget = (back: boolean): boolean => {
      const ui = sceneUISnapshot();
      if (!ui.gunnerId) return false;
      const alive = enemiesAlive();
      if (alive.length === 0) return false;
      const cur = ui.gunTarget ? alive.find((u) => u.id === ui.gunTarget) : undefined;
      const { w, h } = canvasCss();
      const c =
        ui.cameraMode === "command"
          ? { x: povRef.current.tx, y: povRef.current.ty }
          : screenToWorld(rigCamera(camRef.current), w, h, w / 2, h / 2);
      const ox = cur ? cur.x : c.x;
      const oy = cur ? cur.y : c.y;
      const sorted = [...alive].sort(
        (a, b) => Math.hypot(a.x - ox, a.y - oy) - Math.hypot(b.x - ox, b.y - oy),
      );
      const idx = cur ? sorted.findIndex((u) => u.id === cur.id) : -1;
      const next = sorted[(idx + (back ? -1 : 1) + sorted.length) % sorted.length];
      setGunTarget(next.id);
      battleSfx.uiClick();
      return true;
    };
    const kbJumpToSquad = (squadId: string) => {
      const ui = sceneUISnapshot();
      const members = unitsRef.current.filter(
        (u) => u.squadId === squadId && u.side === "attacker" && u.state !== "dead" && u.state !== "staging",
      );
      if (members.length === 0) return;
      const cx = members.reduce((s, u) => s + u.x, 0) / members.length;
      const cy = members.reduce((s, u) => s + u.y, 0) / members.length;
      if (ui.cameraMode === "tactical") {
        const cam = camRef.current;
        cam.uax = cx;
        cam.uay = cy;
        cam.ax = cx;
        cam.ay = cy;
      } else if (ui.cameraMode === "command") {
        // povPanDrag's own write set, aimed at the squad.
        const pv = povRef.current;
        const clamped = clampPovPan(cx, cy, pv.cam, WORLD_W, WORLD_H);
        pv.tx = clamped.x;
        pv.ty = clamped.y;
        pv.cam.x = clamped.x;
        pv.cam.y = clamped.y;
        const center = povOrbitCenter(pv.cam);
        pv.cx = center.x;
        pv.cy = center.y;
      }
      // The ground camera rides the advance — it does not jump (named).
    };
    const kbPan = (dxCss: number, dyCss: number) => {
      const ui = sceneUISnapshot();
      if (ui.cameraMode === "command") {
        // The drag-scroll's own path: grab the ground at the screen's
        // center and pull it by the step, exactly as a drag would —
        // the view travels with the arrow in every heading.
        const { w, h } = canvasCss();
        const pv = povRef.current;
        const g = unprojectToGround(pv.cam, w, h, w / 2, h / 2);
        if (!g) return;
        povDragRef.current = { gx: g.x, gy: g.y };
        povPanDrag(w / 2 + dxCss, h / 2 + dyCss);
        povDragRef.current = null;
      } else {
        panBy(dxCss, dyCss);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (claim !== kbSceneClaim) return; // a newer scene owns the keys
      if (isTypingTarget(e.target) || isBrowserChord(e) || overlayDialogStands()) return;
      switch (e.code) {
        case "Escape": {
          // A standing window is the shell Esc's to close (its capture
          // listener has already run); with none standing, Esc leaves
          // the VIEW through the scene's own exit — the fight lives on
          // (the two-exits law). An embedded scene has no exit to take.
          if (windowSnapshot().windows.some((w) => !w.minimized)) return;
          onCloseRef.current?.();
          return;
        }
        case "ArrowLeft":
          kbPan(72, 0);
          e.preventDefault();
          return;
        case "ArrowRight":
          kbPan(-72, 0);
          e.preventDefault();
          return;
        case "ArrowUp":
          kbPan(0, 72);
          e.preventDefault();
          return;
        case "ArrowDown":
          kbPan(0, -72);
          e.preventDefault();
          return;
        case "KeyQ":
          povOrbitBy(e.shiftKey ? -40 : 40, 0);
          return;
      }
      if (e.repeat) return;
      if (e.code === "Tab") {
        if (kbCycleTarget(e.shiftKey)) e.preventDefault();
        return;
      }
      if (e.code === "KeyT") {
        kbLockCrosshair();
        return;
      }
      if (e.code === "KeyV") {
        // The talk path, in the order the surfaces stand: the comms
        // window's mic, the console's mic, or raise the stashed
        // console and key its mic. Keyup ends only the talk this key
        // started (the toggle lane's own stop).
        if (pressTestId("comms-window-mic")) {
          kbTalkRef.current = "comms-window-mic";
          return;
        }
        if (pressTestId("voice-mic")) {
          kbTalkRef.current = "voice-mic";
          return;
        }
        if (sceneUISnapshot().commsStashed) {
          setCommsStashed(false);
          requestAnimationFrame(() => {
            if (pressTestId("voice-mic")) kbTalkRef.current = "voice-mic";
          });
        }
        return;
      }
      if (/^Digit[1-9]$/.test(e.code)) {
        const squads = sceneUISnapshot().squads;
        const n = Number(e.code.slice(5));
        if (n <= squads.length) {
          const id = squads[n - 1].id;
          setSelectedSquad(id);
          battleSfx.uiClick();
          // The number tapped twice: the camera jumps to the squad.
          if (kbSquadTapRef.current.press(e.code, e.timeStamp)) kbJumpToSquad(id);
        }
        return;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "KeyV") return;
      const which = kbTalkRef.current;
      if (!which) return;
      kbTalkRef.current = null;
      pressTestId(which);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // The handlers ride refs and the ui-store by design (the file's own
    // pattern — see the wheel listener in the scene effect).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Post a field report: a comms bubble AND a log entry — no alert is ever
   *  lost. The bubble stands about a second, then closes itself into the
   *  log (AUTO-CLOSE LAW, owner Nov 8 2026 — the tap-to-confirm stack
   *  drowned his charge; see game/war/bubble-lifetime.ts).
   *  Critical alerts pulse and carry the alert ping; routine comms get a
   *  softer blip. Both respect mute (the sfx live-gate). */
  const postComms = (kind: CommsEventKind, detail: string, speakerName?: string) => {
    const spec = commsFor(kind, detail, kind === "adjutant" ? adjutant.def.name : speakerName);
    const id = commsIdRef.current++;
    const bubble = { id, source: spec.source, message: spec.message, critical: spec.critical, atS: simTRef.current };
    setComms((prev) => pushBubble(prev, bubble));
    commsRef.current = [...commsRef.current, bubble].slice(-40);
    logOrder({ squadName: spec.source, dest: "—", verdict: "accepted", reason: spec.message, kind: "comms" });
    if (spec.critical) battleSfx.ping();
    else battleSfx.blip();
  };

  /** Issue a click-to-command move order: judge it against the doctrine,
   *  then move the squad or refuse with the reason — never silent. */
  const issueOrder = (squadId: string, dx: number, dy: number) => {
    const squadUnits = unitsRef.current.filter((u) => u.squadId === squadId && u.state !== "dead");
    const squad = buildSquads(unitsRef.current).find((s) => s.id === squadId);
    const name = squad ? squad.name : squadId;
    // Unbounded map (slice 7): the commander's tap may land past the old
    // hard walls — the soft clamp lets the order stand instead of snapping back.
    const dest = { x: softClampX(dx), y: softClampY(dy) };
    // HOT DROP COMMIT (owner 2026-10-06): an on-call reserve still in
    // staging isn't ordered — it's COMMITTED. Tap the reserve squad, tap
    // the map, and it falls on the picked spot, loud. Only once the
    // dropships are down (touchdown+).
    // Owner 2026-10-13: this used to ALSO require the Manual toggle —
    // which lives only behind the Controls glass, exactly what the
    // live-battle rules forbid for a mid-battle action. Commanders who
    // never opened Controls could tap a reserve forever and nothing
    // happened. issueOrder is only ever called from a commander's own
    // tap (canvas, radar, armed move) — the tap IS the manual act, so
    // the commit stands on the tap alone. (AUTO still enters reserves
    // on their preset timing when nobody taps — see the staging block
    // in the sim step.)
    const stagingOnCall = squadUnits.filter((u) => u.state === "staging" && u.onCall);
    if (stagingOnCall.length > 0) {
      const phase = scenePhaseAt(simTRef.current);
      if (phase === "approach") {
        const reason = "Dropships aren't down yet — wait for touchdown.";
        toastRef.current = { text: reason, born: performance.now() };
        // Refusals speak in the persistent feed too (owner 2026-10-14):
        // a canvas toast is invisible from the map view and the windows.
        postComms("siege", `${name}: ${reason}`);
        battleSfx.orderRejected();
        return;
      }
      const t = simTRef.current;
      for (const u of stagingOnCall) {
        u.state = "descending";
        u.tx = softClampX(dest.x + (Math.random() - 0.5) * 0.05);
        u.ty = softClampY(dest.y + (Math.random() - 0.5) * 0.05);
        u.dropAtS = t;
      }
      battleSfx.dropship(); // engines spool — the reserve is inbound
      logOrder({ squadName: name, dest: destLabel(dest.x, dest.y), verdict: "accepted", kind: "hotdrop" });
      postComms("reserve", "Reserve inbound — hot drop, brace for a loud landing");
      orderPingRef.current = { x: dest.x, y: dest.y, fx: dest.x, fy: dest.y, born: t, atS: t };
      return;
    }
    // REAR ENTRY IS JUMP-SHIP ONLY (owner 2026-10-11): a tap behind the
    // enemy line never becomes a ground move — not around the edges, not
    // through gaps. With Warden escort it becomes a combat drop (the jump
    // ship flies the squad in); without escort it's refused, with the reason.
    if (isBehindLines(dest, unitsRef.current, "attacker")) {
      // TOUCHDOWN GATE (owner 2026-10-14): a squad still mustering can't
      // be promised a drop before the dropships are down — the same
      // refusal the reserve hot drop gives. (On-field squads can't exist
      // this early, so a behind-lines order in approach always involves
      // a mustering squad.)
      if (
        squadUnits.some((u) => u.state === "staging") &&
        scenePhaseAt(simTRef.current) === "approach"
      ) {
        const reason = "Dropships aren't down yet — wait for touchdown.";
        logOrder({ squadName: name, dest: destLabel(dest.x, dest.y), verdict: "rejected", reason, kind: "jumpdrop" });
        toastRef.current = { text: reason, born: performance.now() };
        postComms("siege", `${name}: ${reason}`);
        battleSfx.orderRejected();
        return;
      }
      const jd = judgeJumpDrop(squadUnits);
      if (!jd.ok) {
        logOrder({
          squadName: name,
          dest: destLabel(dest.x, dest.y),
          verdict: "rejected",
          reason: jd.reason,
          kind: "jumpdrop",
        });
        toastRef.current = { text: jd.reason, born: performance.now() };
        postComms("siege", `${name}: ${jd.reason}`);
        battleSfx.orderRejected();
        return;
      }
      const t = simTRef.current;
      // THE LIFT (owner 2026-10-14 — the rear-flank break): the old loop
      // here only knew on-field states, so a MUSTERING rear squad — the
      // most natural rear-flank order there is — transitioned ZERO units
      // while the comms below promised the drop and the log recorded it
      // accepted. commitJumpDrop lifts staging units straight from
      // muster: the order is the call-in AND the drop. The promise is
      // only spoken once something is actually airborne.
      const lifted = commitJumpDrop(squadUnits, dest, t);
      if (lifted === 0) {
        const reason = "Nothing in that squad can lift — the drop can't be made.";
        logOrder({ squadName: name, dest: destLabel(dest.x, dest.y), verdict: "rejected", reason, kind: "jumpdrop" });
        toastRef.current = { text: reason, born: performance.now() };
        postComms("siege", `${name}: ${reason}`);
        battleSfx.orderRejected();
        return;
      }
      logOrder({
        squadName: name,
        dest: destLabel(dest.x, dest.y),
        verdict: "accepted",
        kind: "jumpdrop",
      });
      battleSfx.dropship(); // engines spool — the jump ship is inbound
      postComms("reserve", "Jump ship inbound — combat drop behind their lines");
      orderPingRef.current = { x: dest.x, y: dest.y, fx: dest.x, fy: dest.y, born: t, atS: t };
      return;
    }
    // HOLD POSITION (owner 2026-10-11): the squad stays put even if ordered —
    // release Hold in its quick-pick to reposition it. Siege batteries hold
    // by default (deployed); jump drops bypass — that's an airlift, not a
    // ground move.
    // STAGING EXEMPTION (owner 2026-10-13): a squad that is ENTIRELY still
    // in staging has nothing deployed to hold — its order is a CALL-IN,
    // not a reposition. The gate used to refuse the rear wave here (a
    // thunder squad holds by default), so the commander's order died on
    // a stance the squad hadn't taken yet: "you have to pick a command
    // before you can get the rear to come in." The call-in path below
    // releases it; on arrival the guns dig in and hold as doctrine says.
    const squadHasThunders = squadUnits.some((u) => u.kind === "thunder" && u.state !== "dead");
    const entirelyStaging = squadUnits.length > 0 && squadUnits.every((u) => u.state === "staging");
    if (!entirelyStaging && squadStanceOf(sceneUISnapshot(), squadId, squadHasThunders).holdPosition) {
      const reason = "Holding position — release Hold in the squad's quick-pick to reposition.";
      logOrder({ squadName: name, dest: destLabel(dest.x, dest.y), verdict: "rejected", reason });
      toastRef.current = { text: reason, born: performance.now() };
      // LOUD (owner 2026-10-14): this refusal used to be canvas-toast
      // only — from the map view or a window it read as total silence,
      // a squad that simply would not move. The comms feed is persistent
      // and shared by every surface.
      postComms("siege", `${name}: ${reason}`);
      battleSfx.orderRejected();
      return;
    }
    // GUIDED DRILL (owner ruling 2026-11-12, option B): scene.guided is
    // set only by buildTrainingScene — in a guided scene the commitment
    // refusal does not gate re-vectoring (see judgeMoveOrder).
    const verdict = judgeMoveOrder(squadUnits, dest, unitsRef.current, { guidedDrill: scene.guided === true });
    logOrder({
      squadName: name,
      dest: destLabel(dest.x, dest.y),
      verdict: verdict.ok ? "accepted" : "rejected",
      reason: verdict.ok ? undefined : verdict.reason,
      // THE DEMO SEAM (tutorial-rebuild, Nov 11 2026): while the demo
      // flag stands (set only by issueDemoOrder below, only reachable
      // in a guided scene), the judged move files as kind "demo" — the
      // instructor's demonstration, honestly labeled: it neither wakes
      // the drill (isWakeOrder excludes it) nor teaches (the tutorial
      // observer ignores it). The judgment itself is identical.
      kind: demoOrderRef.current ? "demo" : undefined,
    });
    if (!verdict.ok) {
      // The judge refused — say why, on the canvas, where the tap
      // happened, AND in the persistent comms feed (owner 2026-10-14):
      // orders are issued from the map and the windows too, where a
      // canvas toast never appears.
      toastRef.current = { text: verdict.reason, born: performance.now() };
      postComms("siege", `${name}: ${verdict.reason}`);
      battleSfx.orderRejected(); // the judge's gavel — illegal orders SOUND refused
      return;
    }
    battleSfx.orderAccepted();
    // CALL-IN (owner 2026-10-13): if the ordered squad is still mustering
    // in staging (the rear wave, or any squad ordered before its preset
    // entry), the accepted order releases it NOW — its entry appointment
    // moves up to the current clock and the sim's staging block walks it
    // onto the field (announcing the wave as it enters). Before this, the
    // stamp below was the whole story: the tracer drew to the destination
    // and the log said "accepted", but staging units obey only the
    // enterAtS clock, so the rear sat at muster for 300 sim-s (480 for
    // the reserve) while the commander watched a line point at nothing.
    // On-call reserves never reach this line — the hot-drop branch above
    // commits them first.
    releaseStagingSquad(squadUnits, simTRef.current);
    // Accepted: the squad acknowledges, plots for ORDER_DELAY_S sim-seconds,
    // then steps off — the order READS as "acknowledged/plotting" → "moving".
    // Symmetric with AI moves (the engine waits the same delay).
    let cx = 0;
    let cy = 0;
    for (const u of squadUnits) { cx += u.x; cy += u.y; }
    cx /= squadUnits.length;
    cy /= squadUnits.length;
    for (const u of squadUnits) {
      // A fresh plain order supersedes charge state (owner 2026-10-22):
      // it cancels a charge in flight, a stop-at-range, and — because the
      // squad is leaving the kill range — the casualty-bonus exposure.
      u.charging = false;
      u.stopAtRange = false;
      u.casualtyBonusUntilS = undefined;
      stampOrder(u, softClampX(dest.x + (u.x - cx)), softClampY(dest.y + (u.y - cy)), simTRef.current);
    }
    orderPingRef.current = { x: dest.x, y: dest.y, fx: cx, fy: cy, born: simTRef.current, atS: simTRef.current + ORDER_DELAY_S };
  };

  // THE DEMO DRIVER (tutorial-rebuild, Nov 11 2026 — owner: inside the
  // tutorial Vaskar SHOWS first, then the player does it). While a
  // GUIDED scene is mounted, the scene registers a driver the tutorial
  // host performs through: the scene's own selection setter and this
  // same judged order door, flagged as a demonstration. No other scene
  // registers one, so no live battle can ever be demonstration-driven.
  const demoOrderRef = useRef(false);
  const issueDemoOrder = (squadId: string, dx: number, dy: number): boolean => {
    const before = sceneUISnapshot().orderLog[0]?.id ?? 0;
    demoOrderRef.current = true;
    try {
      issueOrder(squadId, dx, dy);
    } finally {
      demoOrderRef.current = false;
    }
    const newest = sceneUISnapshot().orderLog[0];
    return !!newest && newest.id !== before && newest.kind === "demo" && newest.verdict === "accepted";
  };
  const issueDemoOrderRef = useRef(issueDemoOrder);
  useEffect(() => {
    issueDemoOrderRef.current = issueDemoOrder;
  });
  useEffect(() => {
    if (!scene.guided) return;
    registerTutDemoDriver({
      squadIdForVector: (vector) => {
        const u = unitsRef.current.find((x) => x.side === "attacker" && x.vector === vector && x.state !== "dead");
        return u?.squadId ?? null;
      },
      squadCentroid: (squadId) => {
        const mine = unitsRef.current.filter((x) => x.squadId === squadId && x.state !== "dead");
        if (mine.length === 0) return null;
        let cx = 0;
        let cy = 0;
        for (const u of mine) {
          cx += u.x;
          cy += u.y;
        }
        return { x: cx / mine.length, y: cy / mine.length };
      },
      selectSquad: (squadId) => setSelectedSquad(squadId),
      demoMove: (squadId, dest) => issueDemoOrderRef.current(squadId, dest.x, dest.y),
      voiceOrder: (text, asAdjutant) => {
        if (asAdjutant) postComms("adjutant", text);
        dispatchVoiceCommand(text);
      },
    });
    return () => registerTutDemoDriver(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.guided, scene.id]);

  /** CHARGE THE LINE (owner 2026-10-22): the charge's own door. A charge
   *  is NOT a plain move — plain ground moves may never END behind the
   *  enemy line (rear entry is jump-ship only), but the charge PUNCHES
   *  through on the ground when the weight equation says break. So the
   *  charge stamps a destination past the line, flags the squad
   *  `charging`, and the sim resolves break/hold at contact (charge.ts).
   *  Doctrine still gates it: a committed squad's fresh advance needs
   *  relief (the same rule judgeMoveOrder enforces), and the refusal is
   *  loud — log, toast, comms — never silent. */
  const issueChargeOrder = (squadId: string) => {
    const squadUnits = unitsRef.current.filter((u) => u.squadId === squadId && u.state !== "dead");
    if (squadUnits.length === 0) return;
    const squad = buildSquads(unitsRef.current).find((s) => s.id === squadId);
    const name = squad ? squad.name : squadId;
    const t = simTRef.current;
    // GUIDED DRILL (owner ruling 2026-11-12, option B — the tempo fix):
    // in the guided first battle a committed squad may still charge —
    // the drill's point-blank first blood (~2s after weapons free) must
    // not refuse the player's charge in his first battle. scene.guided
    // is set only by buildTrainingScene, so no real battle reaches this
    // exemption. Everywhere else the commitment refusal stands as ruled.
    if (!scene.guided && squadUnits.some(isCommitted)) {
      const reason =
        "Unit committed — it's in the fight (casualties mean commitment). A charge is a fresh advance; it needs relief first. Falling back toward your own lines is always open.";
      logOrder({ squadName: name, dest: "CHARGE", verdict: "rejected", reason });
      toastRef.current = { text: reason, born: performance.now() };
      postComms("siege", `${name}: ${reason}`);
      battleSfx.orderRejected();
      return;
    }
    let cx = 0;
    let cy = 0;
    for (const u of squadUnits) { cx += u.x; cy += u.y; }
    cx /= squadUnits.length;
    cy /= squadUnits.length;
    const lineY = enemyLineY(unitsRef.current, "attacker");
    const dest = {
      x: softClampX(cx),
      y: lineY !== null ? lineY - BREAKTHROUGH_DEPTH : softClampY(cy - 0.3),
    };
    // ON-CALL COMMIT (the charge's own hot drop): an on-call reserve
    // never passes through the sim's staging block while the commander
    // drives manually — that block skips it by design (owner 2026-10-06)
    // — so a plain release is a promise nothing keeps: the charge read
    // accepted, receipted, logged, and the squad sat embarked forever
    // (driven repro, Nov 11 2026: "squad 5 charge the line" in the
    // guided drill, which is manual; the unit hp/positions never moved).
    // issueOrder commits such a squad through its hot-drop branch; the
    // charge does the same, onto the breakthrough point: the reserve
    // falls on the line with its charge flags flying, and the charge
    // resolution takes it from contact like any other charge. Before
    // touchdown there are no dropships to fall from — the same refusal
    // the hot drop gives, stated the same way.
    const stagingOnCall = squadUnits.filter((u) => u.state === "staging" && u.onCall);
    if (stagingOnCall.length > 0 && scenePhaseAt(t) === "approach") {
      const reason = "Dropships aren't down yet — wait for touchdown.";
      logOrder({ squadName: name, dest: "CHARGE", verdict: "rejected", reason });
      toastRef.current = { text: reason, born: performance.now() };
      postComms("siege", `${name}: ${reason}`);
      battleSfx.orderRejected();
      return;
    }
    // A mustering squad is called in by the order, exactly as a judged
    // move calls it in — it walks onto the field and charges from there.
    releaseStagingSquad(squadUnits, t);
    for (const u of squadUnits) {
      u.charging = true;
      u.stopAtRange = false;
      u.casualtyBonusUntilS = undefined;
      if (u.state === "staging" && u.onCall) {
        // The hot-drop commit (issueOrder's branch, same shape): fall
        // on the charge destination in formation, loud.
        u.state = "descending";
        u.tx = softClampX(dest.x + (u.x - cx));
        u.ty = softClampY(dest.y + (u.y - cy));
        u.dropAtS = t;
      } else {
        stampOrder(u, softClampX(dest.x + (u.x - cx)), softClampY(dest.y + (u.y - cy)), t);
      }
    }
    if (stagingOnCall.length > 0) battleSfx.dropship();
    logOrder({
      squadName: name,
      dest: "CHARGE THE LINE",
      verdict: "accepted",
      kind: "order",
      reason: "charge the line and break through",
    });
    battleSfx.orderAccepted();
    orderPingRef.current = { x: dest.x, y: dest.y, fx: cx, fy: cy, born: t, atS: t + ORDER_DELAY_S };
  };

  /** COMMS + BATTLE VOICE COMMAND (owner 2026-10-22): a typed or spoken
   *  line routes through COMMS first (game/comms.ts) — the channel's own
   *  phrases, a standing readback judged against the Go Protocol, a hail,
   *  a line addressed to a field's Escort. What comms doesn't claim
   *  falls to the battle lane (dispatchBattleOrders); what the battle
   *  lane can't parse gets a second chance as a field question
   *  (routeCommsOverhear) before it dies as "not heard". A handled
   *  comms exchange is channel activity: it opens the ten-second
   *  window if it stood closed and refreshes it while it stands. */
  const dispatchVoiceCommand = (rawText: string) => {
    const host = commsHostRef.current;
    // The context builder and result applier are the shared ones
    // (components/comms-host.ts) — the battle console, the debrief
    // strip and the floating comms window all drive the same engine
    // the same way. Only the routing differs here: the battle lane
    // stands between comms' claim and the fields' overhear.
    const mkCtx = (): CommsCtx =>
      makeCommsCtx(lang, host, { manual: sceneUISnapshot().manual, escortName: escort?.name ?? null });
    const applyComms = (r: CommsRouteResult): boolean =>
      applyCommsResult(lang, host, r, () => battleSfx.blip());
    // THE ROUTER'S FAST LANE (owner doctrine, Nov 11–12 2026): a
    // standing question's answer is heard BEFORE normal dispatch —
    // the unit that asked is waiting on this word, and a bare "yes"
    // meant for it must never be re-parsed as an order. A line that
    // does not answer the question falls through untouched (and a
    // "yes" with no question standing was never claimed here).
    if (answerPendingQuestion(rawText, lang)) {
      if (commsChannelSnapshot().open) touchCommsChannel();
      return;
    }
    const first = routeCommsLine(rawText, mkCtx());
    if (applyComms(first)) return;
    // THE ROUTER'S ORDER LANE: on a real battle's field the parse is
    // routed whole (context, a named other field, or a question
    // back) before the standing dispatch applies anything.
    const effective = first.passthroughText ?? rawText;
    if (routeSceneOrderLine(effective)) {
      if (commsChannelSnapshot().open) touchCommsChannel();
      return;
    }
    const heard = dispatchBattleOrders(effective);
    if (heard) {
      if (commsChannelSnapshot().open) touchCommsChannel();
      return;
    }
    const second = routeCommsOverhear(rawText, mkCtx());
    if (applyComms(second)) return;
    // TUTORIAL EARS (Nov 19 2026): a line nobody claimed is a MISS —
    // the comms lesson counts two of them on its spoken-charge step
    // and offers the same order as a tap (no shame, no stall).
    noteTutEvent({ name: "voice-miss" });
    // Nobody claimed the line. If the battle lane parsed it and
    // refused, its refusal speaks with the echo + nearest-order chips;
    // anything else keeps the plain not-heard.
    const refusal = pendingVoiceRefusalRef.current;
    pendingVoiceRefusalRef.current = null;
    if (refusal && (refusal.heardText || refusal.suggestions.length > 0)) {
      pushVoiceReceipt(
        refusal.heardText
          ? translate(lang, "voice.notHeardEcho", { heard: refusal.heardText })
          : translate(lang, "voice.notHeard"),
        false,
      );
      setVoiceSuggestions(refusal.suggestions);
    } else {
      pushVoiceReceipt(translate(lang, "voice.notHeard"), false);
    }
    battleSfx.orderRejected();
  };

  /** The battle lane proper (voice v1): a line parsed against the LIVE
   *  roster — any squad addressable by its current name (universal
   *  addressability) — landing through the SAME order doors the tap
   *  layer uses: issueOrder for movement, the ui-store setters for
   *  hold / cover / fire discipline. Every outcome pushes a visible
   *  receipt in the player's language. Returns whether the line was
   *  heard (the caller owns the "not heard" receipt + the comms
   *  second chance). */
  // THE ONE DOOR (owner 2026-11-11, the Dialect Law): the player's
  // PERSONAL command book is heard FIRST — his enrolled phrases, in
  // his own words, win over the standard grammar — then the standard
  // parser judges the line with every guard it has always had. The
  // book is read fresh per line, so an enrollment made mid-battle
  // speaks at once. The parser hears the helm Escort's name (owner
  // 2026-10-22): a handover addressed to anyone else fails closed.
  // The COMMUNITY FLOOR rides last (owner Nov 12 2026): the cached
  // shared phrases are read fresh per line like the book, and the
  // door itself enforces personal > standard > floor.
  // The parse half of dispatchBattleOrders, shared with the comms
  // router lane (below), which must see the parse BEFORE anything is
  // applied so it can route — or question — the order set whole.
  const parseBattleLine = (rawText: string) => {
    const squads = buildSquads(unitsRef.current).filter(isDrivable);
    void refreshCommandFloor();
    return parseCommandLine(rawText, lang, squads, sceneUISnapshot().selectedSquadId, loadCommandBook(), escort?.name ?? null, loadCommandFloor());
  };

  const dispatchBattleOrders = (rawText: string): boolean => {
    const res = parseBattleLine(rawText);
    if (!res.heard) {
      // THE HONEST REFUSAL (Nov 10 2026): stash the refusal detail —
      // the echo of what was heard + the nearest orders — for the
      // caller: if comms' second chance (overhear) doesn't claim the
      // line either, the refusal renders WITH the echo and the chips
      // instead of the bare "not heard", so it never dead-ends.
      pendingVoiceRefusalRef.current = {
        heardText: res.heardText ?? "",
        suggestions: res.suggestions ?? [],
      };
      return false;
    }
    pendingVoiceRefusalRef.current = null;
    applyVoiceOrders(res);
    return true;
  };

  /** Apply one heard parse to THIS scene — the per-order doors the
   *  tap layer uses: issueOrder for movement, the ui-store setters
   *  for hold / cover / fire discipline. Extracted from
   *  dispatchBattleOrders so the comms router can land a HELD order
   *  (a confirmed off-field order for this field, a standing order
   *  taken on entry) through the exact same doors — judged here,
   *  never forced. */
  const applyVoiceOrders = (res: ReturnType<typeof parseCommandLine>): void => {
    // The squad snapshot the cover case relieves against — computed
    // per application exactly as the standing dispatch computed it
    // per line before this extraction.
    const squads = buildSquads(unitsRef.current).filter(isDrivable);
    const dirWord = (d: VoiceDir) =>
      translate(lang, `voice.dir${d.charAt(0).toUpperCase()}${d.slice(1)}`);
    for (const o of res.orders) {
      switch (o.kind) {
        case "move":
        case "fallback": {
          // A held squad's ground move is refused by design; a voice move
          // is a fresh order, so release the hold first — exactly what the
          // commander does in the quick-pick — then route the move through
          // the same judged door (its verdict still lands in the log/comms).
          // A fresh order also ends a standing pursuit (the commander's
          // newest word outranks follow, cover's standing-order law).
          setSquadHoldPosition(o.squadId, false);
          setSquadFollow(o.squadId, false);
          const mine = unitsRef.current.filter(
            (u) => u.squadId === o.squadId && u.state !== "dead",
          );
          if (mine.length === 0) break;
          let cx = 0;
          let cy = 0;
          for (const u of mine) {
            cx += u.x;
            cy += u.y;
          }
          cx /= mine.length;
          cy /= mine.length;
          const step = o.paces / METERS_PER_WORLD_UNIT; // 1 pace = 1 meter
          const dir: VoiceDir = o.kind === "fallback" ? "south" : o.dir;
          const vx = dir === "east" ? step : dir === "west" ? -step : 0;
          const vy = dir === "north" ? -step : dir === "south" ? step : 0;
          issueOrder(o.squadId, cx + vx, cy + vy);
          pushVoiceReceipt(
            o.kind === "fallback"
              ? translate(lang, "voice.receiptFallback", {
                  squad: o.squadName,
                  paces: String(o.paces),
                })
              : translate(lang, "voice.receiptMove", {
                  squad: o.squadName,
                  direction: dirWord(o.dir),
                  paces: String(o.paces),
                }),
            true,
          );
          break;
        }
        case "hold": {
          setSquadHoldPosition(o.squadId, true);
          // The order lands in the ORDERS log like every other order
          // door (Nov 10 2026): a real receipt — and in a guided scene
          // it counts as the commander's first order for the wake.
          logOrder({
            squadName: o.squadName,
            dest: "HOLD POSITION",
            verdict: "accepted",
            kind: "order",
            reason: "hold position",
          });
          pushVoiceReceipt(translate(lang, "voice.receiptHold", { squad: o.squadName }), true);
          battleSfx.blip();
          break;
        }
        case "cover": {
          // Mirror the quick-pick: one covering squad per covered squad —
          // a new assignment relieves the previous supplier.
          for (const s of squads) {
            if (s.id !== o.squadId && squadCoverOf(s.id) === o.targetId) setSquadCover(s.id, null);
          }
          setSquadCover(o.squadId, o.targetId);
          logOrder({
            squadName: o.squadName,
            dest: o.targetName,
            verdict: "accepted",
            kind: "order",
            reason: `covering ${o.targetName}`,
          });
          pushVoiceReceipt(
            translate(lang, "voice.receiptCover", { squad: o.squadName, target: o.targetName }),
            true,
          );
          battleSfx.blip();
          break;
        }
        case "follow": {
          // FOLLOW THE ENEMY (owner 2026-11-11): a standing pursuit —
          // the flag stands and the scene's follow block re-stamps the
          // chase as the enemy moves. Judged like other re-tasking: a
          // fresh order releases the hold first, exactly as a move does;
          // the pursuit itself never drags an engaged squad (the tick
          // skips engaged/hold-position/plotting squads, cover's law).
          setSquadHoldPosition(o.squadId, false);
          setSquadFollow(o.squadId, true);
          logOrder({
            squadName: o.squadName,
            dest: "FOLLOW THE ENEMY",
            verdict: "accepted",
            kind: "order",
            reason: "follow the enemy",
          });
          pushVoiceReceipt(translate(lang, "voice.receiptFollow", { squad: o.squadName }), true);
          battleSfx.blip();
          break;
        }
        case "returnFire": {
          // RETURN FIRE (owner 2026-11-11): the fire discipline flips
          // to "return" — the squad answers only when fired upon (the
          // tick's under-fire stamp decides). The weapons hold releases:
          // answering is the point of the order.
          setSquadFireMode(o.squadId, "return");
          setSquadWeaponsHold(o.squadId, false);
          logOrder({
            squadName: o.squadName,
            dest: "RETURN FIRE",
            verdict: "accepted",
            kind: "order",
            reason: "return fire only",
          });
          pushVoiceReceipt(translate(lang, "voice.receiptReturnFire", { squad: o.squadName }), true);
          battleSfx.blip();
          break;
        }
        case "commands": {
          // "COMMANDS" / "HELP" (owner 2026-11-11): the full list, in
          // its own Window-Law window, readable mid-battle.
          openWindow("commands");
          pushVoiceReceipt(translate(lang, "voice.receiptCommands"), true);
          battleSfx.blip();
          break;
        }
        case "reinforcements": {
          // CALL FOR REINFORCEMENTS (owner 2026-11-11) — a BROADCAST,
          // not an order: over the comms channel, into world chat and
          // into the alliance (Covenant) chat, carrying a JOIN card,
          // and it OVERRIDES — it posts from here whatever surface or
          // channel the player is standing in.
          // THE ARENA EXCEPTION (owner 2026-11-11): the Arena is
          // separate wiring — no outside call leaves an arena fight.
          // Arena-wired scenes carry their marks on the scene itself
          // (Practice tier, a Chorus grade, or a PvP duel record);
          // ground battles carry none of them.
          const arenaWired = scene.tier === "Practice" || scene.chorusGrade !== undefined || !!scene.pvp;
          if (arenaWired) {
            pushVoiceReceipt(translate(lang, "voice.receiptReinforceArena"), false);
            battleSfx.orderRejected();
            break;
          }
          const headline = translate(lang, "cmd.reinforceHeadline", {
            caller: scene.attackerName,
            place: scene.name,
          });
          const body = buildReinforceBody(headline, {
            place: scene.name,
            fight: `${scene.attackerName} vs ${scene.defenderName}`,
          });
          // (1) The comms channel: the call rides the scene's own
          // comms rail, in the open, like every field event.
          postComms("wave", headline);
          pushVoiceReceipt(translate(lang, "voice.receiptReinforce"), true);
          battleSfx.blip();
          // (2)+(3) World chat + the Covenant floor — the chat store
          // holds the token; a signed-out or bandless outcome is
          // reported honestly on the rail, never swallowed.
          void (async () => {
            const [world, covenant] = await Promise.all([
              sendChatMessage(body, lang),
              postToCovenantChannel(body, lang),
            ]);
            if (!world.ok && !covenant.ok) {
              pushVoiceReceipt(translate(lang, "voice.receiptReinforceNoChat"), false);
            }
          })();
          break;
        }
        case "fireFree": {
          // Weapons free = the quick-pick's own pair: fire mode "free" and
          // the weapons hold released.
          setSquadFireMode(o.squadId, "free");
          setSquadWeaponsHold(o.squadId, false);
          // Logged like every other order door (Nov 10 2026): the
          // receipt the owner saw ("Squad 1 — Main — weapons free")
          // used to exist ONLY as a voice receipt — the orders log
          // never heard it, so the guided wake never fired on it.
          logOrder({
            squadName: o.squadName,
            dest: "WEAPONS FREE",
            verdict: "accepted",
            kind: "order",
            reason: "weapons free",
          });
          pushVoiceReceipt(translate(lang, "voice.receiptFireFree", { squad: o.squadName }), true);
          battleSfx.blip();
          break;
        }
        case "advanceFire": {
          // ADVANCE WITHIN WEAPONS RANGE AND OPEN FIRE (owner 2026-10-22):
          // the move rides the SAME judged door as every advance — the
          // destination is the point at weapons range of the nearest
          // enemy on the field — and the squad carries `stopAtRange`, so
          // the sim halts it the moment its guns bear instead of walking
          // it onto the enemy's position. Fire discipline is set free on
          // the quick-pick's own setters: in range means firing.
          setSquadHoldPosition(o.squadId, false);
          setSquadFireMode(o.squadId, "free");
          setSquadWeaponsHold(o.squadId, false);
          const mine = unitsRef.current.filter(
            (u) => u.squadId === o.squadId && u.state !== "dead",
          );
          if (mine.length > 0) {
            let cx = 0;
            let cy = 0;
            for (const u of mine) { cx += u.x; cy += u.y; }
            cx /= mine.length;
            cy /= mine.length;
            let foe: SceneUnit | null = null;
            let bd = Infinity;
            for (const e of unitsRef.current) {
              if (e.side === "attacker" || e.state === "dead" || e.state === "staging") continue;
              const d = Math.hypot(e.x - cx, e.y - cy);
              if (d < bd) { bd = d; foe = e; }
            }
            // The squad's standoff is its LONGEST kind reach (the
            // Consistent Range table, owner 2026-11-02): the order
            // walks the squad to where its longest gun bears, and the
            // per-unit stopAtRange halt parks each body at its own
            // kind's reach on the way in.
            const squadRangeW = Math.max(...mine.map((u) => engagementRangeWorld(u.kind)));
            let dest: { x: number; y: number };
            if (foe && bd > squadRangeW) {
              const dx = cx - foe.x;
              const dy = cy - foe.y;
              const dl = Math.hypot(dx, dy) || 1;
              dest = { x: foe.x + (dx / dl) * squadRangeW, y: foe.y + (dy / dl) * squadRangeW };
            } else if (foe) {
              dest = { x: cx, y: cy }; // already in range — hold here and fire
            } else {
              // No enemy on the field yet: advance on the default step;
              // stopAtRange still halts the squad when contact comes.
              dest = { x: cx, y: cy - VOICE_DEFAULT_PACES / METERS_PER_WORLD_UNIT };
            }
            issueOrder(o.squadId, dest.x, dest.y);
            for (const u of mine) {
              u.stopAtRange = true;
              u.charging = false;
            }
          } else {
            // No living units to move — the fire-discipline half of the
            // order still stands, and it still counts as an order.
            logOrder({
              squadName: o.squadName,
              dest: "ADVANCE AND FIRE",
              verdict: "accepted",
              kind: "order",
              reason: "advance within weapons range and open fire",
            });
          }
          pushVoiceReceipt(
            translate(lang, "voice.receiptAdvanceFire", { squad: o.squadName }),
            true,
          );
          break;
        }
        case "charge": {
          // CHARGE THE LINE (owner 2026-10-22): the charge's own door —
          // see issueChargeOrder. The receipt names the full intent.
          setSquadHoldPosition(o.squadId, false);
          setSquadFollow(o.squadId, false);
          issueChargeOrder(o.squadId);
          pushVoiceReceipt(translate(lang, "voice.receiptCharge", { squad: o.squadName }), true);
          break;
        }
        case "helm": {
          // HELM/CONTROL (owner 2026-10-22): no squad — the helm answers
          // through the SAME state the tap controls use: the manual flag
          // (AUTO driving), the camera mode (command-ship POV / tactical
          // map), and the radar window's expanded state.
          let helmRefused = false;
          switch (o.action) {
            case "autoOn":
              setManual(false);
              // The holder is NAMED (owner 2026-10-22): with an Escort
              // posted, AUTO is their helm; without one, the plan drives.
              pushVoiceReceipt(
                escort
                  ? translate(lang, "voice.receiptHelmEscort", { name: escort.name })
                  : translate(lang, "voice.receiptHelmAuto"),
                true,
              );
              break;
            case "giveHelm":
              // "Turning the helm over to you" — spoken TO the Escort,
              // who takes the helm and drives until the commander takes
              // it back. No Escort posted: the phrase is heard, the
              // gate answers honestly in one line, the mode never moves.
              if (escort) {
                setManual(false);
                pushVoiceReceipt(
                  translate(lang, "voice.receiptHelmEscort", { name: escort.name }),
                  true,
                );
              } else {
                helmRefused = true;
                pushVoiceReceipt(translate(lang, "voice.receiptNoEscort"), false);
                battleSfx.orderRejected();
              }
              break;
            case "autoOff":
              setManual(true);
              pushVoiceReceipt(translate(lang, "voice.receiptHelmManual"), true);
              break;
            case "pov":
              setCameraMode("command");
              pushVoiceReceipt(translate(lang, "voice.receiptHelmPov"), true);
              break;
            case "map":
              setCameraMode("tactical");
              pushVoiceReceipt(translate(lang, "voice.receiptHelmMap"), true);
              break;
            case "radarExpand":
              setRadarBig(true);
              pushVoiceReceipt(translate(lang, "voice.receiptHelmRadarExpand"), true);
              break;
            case "radarMinimize":
              setRadarBig(false);
              pushVoiceReceipt(translate(lang, "voice.receiptHelmRadarMinimize"), true);
              break;
          }
          if (!helmRefused) battleSfx.blip();
          break;
        }
        case "siegeUnavailable": {
          // Recognized clause, no such order in the tap layer yet — the
          // receipt says so honestly and nothing is issued (owner's word
          // needed on siege-distance semantics).
          pushVoiceReceipt(
            translate(lang, "voice.receiptSiegeUnavailable", { squad: o.squadName }),
            true,
          );
          break;
        }
      }
    }
  };

  /** The current applyVoiceOrders, reachable from the router's
   *  registration effect without a dependency on its identity. */
  const applyVoiceOrdersRef = useRef<(res: ReturnType<typeof parseCommandLine>) => void>(() => {});
  applyVoiceOrdersRef.current = applyVoiceOrders;

  // THE ROUTER'S DOORS (owner doctrine, Nov 11–12 2026): while this
  // scene stands for a real war battle it registers as that battle's
  // scene dispatcher — a confirmed off-field order for THIS field,
  // answered from any surface, lands here through applyVoiceOrders —
  // and on mount it takes the battle's standing orders (orders
  // routed here while no scene stood) and gives each through the
  // same doors, judged at application time. Guided, practice and
  // arena-wired scenes never register: their wiring is separate and
  // stays separate (the Arena is its own net; the school is Vaskar's).
  const sceneIsRoutable =
    !scene.guided &&
    scene.id !== "demo-battle" &&
    scene.tier !== "Practice" &&
    scene.chorusGrade === undefined &&
    !scene.pvp;
  useEffect(() => {
    if (!sceneIsRoutable) return;
    const battleId = scene.id;
    const unregister = registerSceneDispatcher(battleId, (held) => {
      applyVoiceOrdersRef.current({ heard: true, orders: held.orders });
    });
    const standing = consumeStandingOrders(battleId);
    if (standing.length > 0) {
      pushVoiceReceipt(translate(lang, "router.standingLands"), true);
      for (const held of standing) {
        applyVoiceOrdersRef.current({ heard: true, orders: held.orders });
      }
    }
    return unregister;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id, sceneIsRoutable]);

  /** THE ROUTER'S SCENE LANE (owner doctrine, Nov 11–12 2026): a
   *  line spoken on a real battle's field is parsed whole, then the
   *  router decides: this field (context — applied here at once), a
   *  named other field (posture routes; a move earns its question),
   *  or a question back. Returns false when the line is not the
   *  router's business — the standing dispatch below judges it
   *  exactly as it always has (helm, commands, reinforcements, and
   *  every not-heard path are untouched). Engages only when the
   *  published directory knows this battle; a stale directory falls
   *  back to the standing wiring rather than guessing. */
  const routeSceneOrderLine = (rawText: string): boolean => {
    if (!sceneIsRoutable) return false;
    const battles = routableBattles();
    if (!battles.some((b) => b.battleId === scene.id)) return false;
    const qualifier = extractBattleQualifier(rawText, battles);
    const res = parseBattleLine(qualifier?.strippedText ?? rawText);
    if (!res.heard) return false;
    const outcome = routeParsedOrders({
      orders: res.orders,
      collective: res.collective,
      rawText,
      battles,
      viewingBattleId: scene.id,
      qualifiedBattleId: qualifier?.battleId ?? null,
      adjutantName: adjutant.def.name,
      lang,
      now: Date.now(),
    });
    if (outcome.type === "ask") {
      postQuestion(outcome.question, lang);
      return true;
    }
    if (outcome.type === "target") {
      if (outcome.battleId === scene.id) {
        pendingVoiceRefusalRef.current = null;
        applyVoiceOrders(res);
      } else {
        resolveHeldExecution(
          outcome.battleId,
          { rawText, orders: res.orders, collective: res.collective },
          lang,
        );
      }
      return true;
    }
    return false;
  };

  /** Tap resolution once a ground point is known: gunner view → click an
   *  enemy to target; your turret → take the gun; your unit → select its
   *  squad; with a squad selected → the tap is a move order, judged by
   *  the doctrine. */
  const resolveTap = (ui: ReturnType<typeof sceneUISnapshot>, tx: number, ty: number) => {
    if (ui.gunnerId) {
      // Gunner view: click an enemy unit to target it.
      let best: SceneUnit | null = null;
      let bd = 0.06;
      for (const u of unitsRef.current) {
        if (u.side === "attacker" || u.state === "dead" || u.state === "staging") continue;
        const d = Math.hypot(u.x - tx, u.y - ty);
        if (d < bd) { bd = d; best = u; }
      }
      if (best) setGunTarget(best.id);
      return;
    }
    // Click one of YOUR turrets to enter the gunner view.
    let best: SceneTurret | null = null;
    let bd = 0.05;
    for (const tr of turretsRef.current) {
      if (tr.side !== "attacker" || tr.hp01 <= 0) continue;
      const d = Math.hypot(tr.x - tx, tr.y - ty);
      if (d < bd) { bd = d; best = tr; }
    }
    if (best) {
      setTurretMode(best.id, "gunner"); // hands on the weapon ⇒ manual mode
      return;
    }
    // Click one of YOUR units → select its squad (the bus).
    let su: SceneUnit | null = null;
    let sd = 0.06;
    for (const u of unitsRef.current) {
      if (u.side !== "attacker" || u.state === "dead") continue;
      const d = Math.hypot(u.x - tx, u.y - ty);
      if (d < sd) { sd = d; su = u; }
    }
    if (su) {
      setSelectedSquad(su.squadId);
      return;
    }
    // SIEGE AIM MODE (owner 2026-10-11): with a thunder squad selected and
    // aim armed, the tap drops the draggable targeter — the guns walk fire
    // to it. Not a move order.
    if (ui.siegeAimArmed && ui.selectedSquadId) {
      const hasTh = unitsRef.current.some(
        (u) => u.squadId === ui.selectedSquadId && u.kind === "thunder" && u.state !== "dead",
      );
      if (hasTh) {
        setSiegeAim({ x: softClampX(tx), y: softClampY(ty) });
        setSiegeAimArmed(false);
        battleSfx.orderAccepted();
        postComms("siege", "Siege aim updated — walking fire to the new target");
        return;
      }
      setSiegeAimArmed(false);
    }
    // With a squad selected, the tap is a destination — judge the order.
    // Hans 2026-10-12: an armed MOVE (from the quick-pick) takes priority —
    // the tap is that squad's destination even if another squad is selected.
    const armedFor = ui.moveArmedFor;
    if (armedFor) {
      setMoveArmedFor(null);
      setSelectedSquad(armedFor);
      issueOrder(armedFor, tx, ty);
      return;
    }
    if (ui.selectedSquadId) {
      issueOrder(ui.selectedSquadId, tx, ty);
      return;
    }
    // Empty tap, nothing selected: make sure nothing lingers selected.
    setSelectedSquad(null);
  };

  /** Tap entry (fractions 0..1 of the canvas). Tactical/ground invert the
   *  camera-origin frame. The POV first hit-tests the projected troop
   *  PICTURES — near troops are huge, their feet are a poor target — then
   *  unprojects the ground plane under the tap. A sky tap does nothing. */
  const handleTap = (px: number, py: number) => {
    battleSfx.attach(); // user gesture — wake the war (autoplay-safe)
    const ui = sceneUISnapshot();
    const { w, h } = canvasCss();
    if (ui.cameraMode === "command") {
      const sxPx = px * w;
      const syPx = py * h;
      let hit: (typeof povHitsRef.current)[number] | null = null;
      for (const hb of povHitsRef.current) {
        if (Math.abs(sxPx - hb.sx) <= hb.hw + 4 && Math.abs(syPx - hb.sy) <= hb.hh + 4) {
          if (!hit || hb.depth < hit.depth) hit = hb;
        }
      }
      if (hit?.unit && ui.gunnerId && hit.unit.side === "defender" && hit.unit.state !== "dead") {
        setGunTarget(hit.unit.id);
        return;
      }
      if (hit?.turret && !ui.gunnerId && hit.turret.side === "attacker" && hit.turret.hp01 > 0) {
        setTurretMode(hit.turret.id, "gunner"); // hands on the weapon ⇒ manual mode
        return;
      }
      if (hit?.unit && !ui.gunnerId && hit.unit.side === "attacker" && hit.unit.state !== "dead" && hit.unit.state !== "staging") {
        setSelectedSquad(hit.unit.squadId);
        return;
      }
      const gw = unprojectToGround(povRef.current.cam, w, h, sxPx, syPx);
      if (!gw) return; // sky — no ground under the tap, no order
      resolveTap(ui, gw.x, gw.y);
      return;
    }
    // Invert via the camera-origin frame (slice 7): screen → world.
    const { x: tx, y: ty } = screenToWorld(rigCamera(camRef.current), w, h, px * w, py * h);
    resolveTap(ui, tx, ty);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    battleSfx.attach(); // user gesture — wake the war (autoplay-safe)
    e.currentTarget.setPointerCapture?.(e.pointerId);
    // RIGHT-MOUSE ORBIT (desktop parity): a right-button press in
    // command mode starts an orbit drag, never a pan/tap/pinch — it
    // is tracked apart from pointersRef so no other path can read it
    // as a finger. The canvas suppresses the context menu (see
    // onContextMenu on the canvas elements).
    if (e.pointerType === "mouse" && e.button === 2 && sceneUISnapshot().cameraMode === "command") {
      orbitMouseRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.preventDefault();
      return;
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      downRef.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      // FREE CAMERA (command mode): grab the ground under the finger —
      // the drag-scroll keeps this exact point under his finger (1:1).
      // A sky grab has no ground: no anchor, and the drag won't move
      // the ship (never guessed).
      if (sceneUISnapshot().cameraMode === "command") {
        const r = e.currentTarget.getBoundingClientRect();
        const { w, h } = canvasCss();
        const gw = unprojectToGround(povRef.current.cam, w, h, e.clientX - r.left, e.clientY - r.top);
        povDragRef.current = gw ? { gx: gw.x, gy: gw.y } : null;
      } else {
        povDragRef.current = null;
      }
      // SIEGE TARGETER DRAG (owner 2026-10-11): grabbing the aim targeter
      // repositions it directly — no tap needed.
      const uiSnap = sceneUISnapshot();
      if (uiSnap.siegeAim) {
        const r = e.currentTarget.getBoundingClientRect();
        const { sx, sy } = worldToScreenCss(uiSnap.siegeAim.x, uiSnap.siegeAim.y);
        if (Math.hypot(e.clientX - r.left - sx, e.clientY - r.top - sy) < 32) {
          siegeDragRef.current = e.pointerId;
          downRef.current = null; // it's a drag, not a tap
          povDragRef.current = null; // the targeter owns this drag
        }
      }
    } else if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        ang: Math.atan2(b.y - a.y, b.x - a.x),
      };
      downRef.current = null; // two fingers: no tap
      siegeDragRef.current = null;
      povDragRef.current = null; // pinch is zoom — the grab releases
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // RIGHT-MOUSE ORBIT: this pointer is tracked apart (see
    // onPointerDown); its travel orbits, nothing else may read it.
    const om = orbitMouseRef.current;
    if (om && om.id === e.pointerId) {
      povOrbitBy(e.clientX - om.x, e.clientY - om.y);
      orbitMouseRef.current = { id: om.id, x: e.clientX, y: e.clientY };
      return;
    }
    const pts = pointersRef.current;
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Siege targeter drag: walk the aim point under the finger.
    if (siegeDragRef.current === e.pointerId && pts.size === 1) {
      const r = e.currentTarget.getBoundingClientRect();
      const gw = tapToWorld(e.clientX - r.left, e.clientY - r.top);
      if (gw) setSiegeAim({ x: softClampX(gw.x), y: softClampY(gw.y) });
      return;
    }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const pr = pinchRef.current;
      if (pr && pr.d > 0 && d > 0) {
        const r = e.currentTarget.getBoundingClientRect();
        // ONE gesture, THREE independent reads (owner 2026-11-12;
        // the twist read added Nov 19 2026 to complete his named
        // scheme — drag up/down = tilt, TWIST = rotate, pinch = zoom):
        // the SPREAD's change is the pinch — zoom, telescope law,
        // the ship does not move; the CENTROID's travel is the
        // orbit — azimuth/elevation swing around the center point;
        // the pointer AXIS's rotation is the twist — a turn in place
        // swings the azimuth through the same orbit funnel, at the
        // same rate as a sideways drag. A pure pinch has no centroid
        // travel and no axis rotation, so it never orbits; a pure
        // orbit drag holds the spread at ratio 1, so zoomBy returns
        // on an unchanged level and it never zooms; a pure twist
        // holds spread and centroid, so it only rotates. No read can
        // leak into another.
        zoomBy(d / pr.d, midX - r.left, midY - r.top);
        panBy(dx / 2, dy / 2);
        povOrbitBy(midX - pr.cx, midY - pr.cy);
        // THE TWIST: the axis angle is only meaningful while the
        // fingers are spread (atan2 noise on a closing pinch would
        // spin the view) — under 40px of spread it is not read. It is
        // also only read on a SETTLED move: pointer events arrive one
        // finger at a time, so mid-drag the pair is briefly skewed
        // (one finger reported, the other stale) and that transient
        // must not read as a twist — a real twist holds its centroid
        // and its spread while it turns.
        if (pr.d > 40 && Math.hypot(midX - pr.cx, midY - pr.cy) <= 6 && Math.abs(d - pr.d) <= 6) {
          const dAng = wrapPovAngle(ang - pr.ang);
          if (Math.abs(dAng) > 0.002) povOrbitBy(dAng / POV_ORBIT_AZ_PER_PX, 0);
        }
      }
      pinchRef.current = { d, cx: midX, cy: midY, ang };
      return;
    }
    const dn = downRef.current;
    if (dn && dn.id === e.pointerId && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 10) {
      if (sceneUISnapshot().cameraMode === "command" && povDragRef.current) {
        // FREE CAMERA drag-scroll: the grabbed ground stays under the
        // finger — position set 1:1, no panBy, no ease, no tail.
        const r = e.currentTarget.getBoundingClientRect();
        povPanDrag(e.clientX - r.left, e.clientY - r.top);
      } else {
        panBy(dx, dy);
      }
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    // RIGHT-MOUSE ORBIT ends here: the pointer was never in
    // pointersRef, so no tap/pinch bookkeeping may read its release.
    if (orbitMouseRef.current && orbitMouseRef.current.id === e.pointerId) {
      orbitMouseRef.current = null;
      return;
    }
    // FREE CAMERA: the grab ends with the finger — and since position
    // was set (never eased) all along, the view simply holds. Nothing
    // carries, nothing settles, nothing drifts.
    povDragRef.current = null;
    const pts = pointersRef.current;
    // Siege targeter drop: the drag is done — the guns walk fire to the spot.
    if (siegeDragRef.current === e.pointerId) {
      siegeDragRef.current = null;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinchRef.current = null;
      if (!cancelled) battleSfx.orderAccepted();
      return;
    }
    const wasDown = downRef.current;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinchRef.current = null;
    if (cancelled || !wasDown || wasDown.id !== e.pointerId) {
      if (pts.size === 0) {
        downRef.current = null;
      } else if (pts.size === 1 && !cancelled) {
        // Pinch just ended (owner 2026-10-12): the second finger nulled
        // downRef on landing, so the still-down finger can never pan —
        // pinch-zoom in, keep dragging, nothing moves. Re-arm it as
        // drag-only: the stale timestamp keeps tap selection off
        // (two fingers touched, so this gesture is pan, not tap).
        const [[id, pos]] = [...pts.entries()];
        downRef.current = { x: pos.x, y: pos.y, t: performance.now() - 1000, id };
      }
      return;
    }
    const moved = Math.hypot(e.clientX - wasDown.x, e.clientY - wasDown.y);
    const held = performance.now() - wasDown.t;
    downRef.current = null;
    if (moved <= 10 && held < 600 && pts.size === 0) {
      const now = performance.now();
      if (now - lastTapRef.current < 350) {
        lastTapRef.current = 0;
        recenterMap(); // double-tap: back to the full field
      } else {
        lastTapRef.current = now;
        const r = e.currentTarget.getBoundingClientRect();
        handleTap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => endPointer(e, false);
  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => endPointer(e, true);

  /**
   * End-of-battle actions (owner 2026-10-11):
   *  retry — restart this exact battle: same forces, same map, same seed.
   *  re-challenge — a fresh challenge: same forces, NEW seed (new field).
   *  (For PvP, re-challenge issues the rematch against the same opponent.)
   */
  const retryBattle = () => {
    battleSfx.uiClick();
    setBattleRunId((n) => n + 1);
  };
  const rechallengeBattle = () => {
    battleSfx.uiClick();
    setActiveScene({
      ...sceneProp,
      id: `${sceneProp.id}-rc${Date.now().toString(36)}`,
      seed: (Math.random() * 1e9) | 0,
      t0: Date.now(),
    });
    setBattleRunId((n) => n + 1);
  };
  /** Save Replay — keep a pending capture (duels auto-save). */
  const saveReplay = () => {
    if (!replayId || replaySaved) return;
    if (markReplaySaved(replayId)) {
      setReplaySaved(true);
      battleSfx.uiClick();
    }
  };

  /**
   * Save formation (owner 2026-10-11): captures the battle's own squads,
   * composition, and starting positions under the commander's name —
   * personal war room or alliance doctrine. Optional replay attachment:
   * the tape travels with the formation so the war room can show proof.
   */
  const saveFormationAction = (args: BattleReportSaveArgs) => {
    const nm = args.name.trim();
    if (!nm) return;
    const snap = formationSnapshotRef.current;
    const draft = formationFromBattle(snap.squads, snap.units);
    let rid: string | undefined;
    if (args.withReplay && replayId) {
      if (markReplaySaved(replayId)) setReplaySaved(true);
      rid = replayId;
    }
    if (args.dest === "doctrine" && onSaveDoctrine) {
      const rp = replayId ? getReplay(replayId) : null;
      onSaveDoctrine({
        name: nm,
        playId: "custom",
        loads: draft.loads,
        slotMeta: draft.slotMeta,
        replay: rp ? compactReplay(rp) : undefined,
        battleName: scene.name,
        victor: resolvedSide,
        durationS: Math.round(simTRef.current),
        killsAttacker: sceneUISnapshot().kills.attacker,
        killsDefender: sceneUISnapshot().kills.defender,
      });
    } else if (onSaveFormation) {
      onSaveFormation({
        name: nm,
        playId: "custom",
        loads: draft.loads,
        slotMeta: draft.slotMeta,
        replayId: rid,
      });
    }
    battleSfx.uiClick();
  };

  const gunner = ui.gunnerId ? turretsRef.current.find((t) => t.id === ui.gunnerId) : null;
  // THE RANGEFINDER (owner, Nov 12 2026): the gunner cam's crosshair
  // carries the live distance to its designated target — gun to
  // target, in meters, beside the lock word. No target: no number
  // (the cam's center reads sky and field by turns; the ground
  // seats carry the terrain read).
  const gunnerTargetUnit = ui.gunTarget
    ? unitsRef.current.find((u) => u.id === ui.gunTarget && u.state !== "dead")
    : undefined;
  const gunnerRangeM = gunner && gunnerTargetUnit
    ? Math.hypot(gunnerTargetUnit.x - gunner.x, gunnerTargetUnit.y - gunner.y) * METERS_PER_WORLD_UNIT
    : null;

  const sceneSub = (
    <>
      <span className="text-amber-400">{scene.attackerName}</span>
      <span className="mx-1.5 text-zinc-600">vs</span>
      {/* Grade intel is scout-gated: until the flyby reveals the disposition
          the enemy reads only as "Chorus Garrison". */}
      <span className="text-rose-400">{revealed ? scene.defenderName : "Chorus Garrison"}</span>
    </>
  );

  const gunnerOverlay = gunner && (
    <>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="rounded-full border-2 border-cyan-300/70" style={{ width: "46%", aspectRatio: "1", boxShadow: "0 0 40px rgba(103,232,249,0.25), inset 0 0 60px rgba(0,0,0,0.55)" }}>
          <div className="flex h-full flex-col items-center justify-center">
            {/* THE HOLOGRAPHIC SCOPE (crosshair build, Nov 21 2026):
                the gunner cam's centre carried NO crosshair glyph at
                all — the shared reticle stands at the ring's centre,
                cyan while the gun bears, red on a locked target (the
                ground's law). No laser here: the gunner designates a
                target on a top-down field — there is no bore line to
                draw, and its shots already speak as bolts. */}
            <div style={{ color: ui.gunTarget ? "#f87171" : "#67e8f9" }} className="mb-1">
              <HoloReticle size={76} />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200/90">
              {ui.gunTarget ? "target locked" : "gunner cam — click an enemy to engage"}
            </span>
            {gunnerRangeM !== null && (
              <span data-testid="battle-gunner-range" className="mt-1 text-sm font-semibold text-cyan-100" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.95)" }}>
                {rangefinderText(gunnerRangeM)}
              </span>
            )}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setTurretMode(gunner.id, "auto")}
        data-testid="gunner-close-hud"
        className="absolute right-3 top-3 rounded-lg border border-cyan-300/40 bg-black/70 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-black/90"
      >
        Close turret ✕
      </button>
    </>
  );

  // ---- fullscreen: the scene owns the whole viewport -----------------------
  // Clean screen by default: slim SceneHeader overlay + one small Controls
  // button. The toggle deck, doctrine clock, and gunner picker live in the
  // floating glass window (summoned with Controls, dismissed by tapping it
  // again or closing the window).
  if (fullscreen) {
    return (
      <div
        className="fixed inset-0 z-[60] bg-[#0b0d13]"
        data-testid="battle-scene-fullscreen"
        // PAGE-ZOOM LOCK (Nov 19 2026): every gesture on the battle
        // root belongs to the battle — the canvas's camera, the HUD,
        // the windows' own drags — never to the browser. touch-action
        // none here means a pinch that starts anywhere on this surface
        // is delivered to the game's handlers instead of zooming the
        // page (scrollable children — window bodies, the comms
        // receipts — keep their own scrolling: the browser intersects
        // touch-action only up to the element that scrolls).
        style={{ touchAction: "none" }}
      >
        {/* canvas fills the viewport edge to edge */}
        <div ref={wrapRef} className="absolute inset-0">
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onContextMenu={(e) => e.preventDefault()}
            className="block cursor-crosshair"
            style={{ touchAction: "none" }}
            aria-label="Battle scene tactical map"
          />
          {gunnerOverlay}
        </div>

        {/* the command-ship cockpit (owner 2026-10-12): canopy frame,
            theme-lit instrument deck, adjutant + officers. Chrome over the
            field — the battle is watched from the hover now. */}
        <CockpitFrame variant="fullscreen" commanderName={scene.attackerName} />

        {/* slim header overlay — where you're standing + tier + BATTLE CLOCK.
            Mid-fight the doctrine timeline is what matters, not the world UTC
            clock. The floating Battle controls window keeps its own clock copy. */}
        <div
          ref={headerRef}
          className="absolute inset-x-0 top-0 z-10 border-b border-white/10 bg-black/55 backdrop-blur-md"
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.5rem)" }}
        >
          {/* The content row is padded clear of the cockpit frame's
              own geometry (defect fix, Nov 19 2026): the frame (z-20)
              paints OVER this band (z-10) — its brow dips to ~3.1% of
              height at the content's x and its pillars span ~5.6% of
              width at this height, so text starting at the band's edge
              slid UNDER the hull art and lost its first letters at
              phone widths ("uided first battle", the clock's leading
              digit). 6.5% sides + 3.2vh top puts every glyph on the
              glass. The band's background still runs full-bleed under
              the frame, exactly as before. */}
          <div
            className="flex items-start justify-between gap-3 pb-2"
            style={{ paddingLeft: "6.5%", paddingRight: "6.5%", paddingTop: "3.2vh" }}
          >
            <div className="min-w-0 flex-1">
              <SceneHeader name={scene.name} tier={scene.tier} sub={sceneSub} clock={false} band="Z4" />
              <div className="mt-1.5 max-w-[430px]" data-testid="battle-scene-header-clock">
                <BattleClock tS={ui.tS} compact />
              </div>
            </div>
            {/* THE HELM OFFICER STANDS ON THE BOARD TOO (owner,
                Nov 22 2026): his face beside the exit — quiet in a
                fight, tappable when the commander is lost. He
                reports and suggests NOTHING here: the host stands
                down while a battle scene covers the shell. */}
            <HelpGuideButton testid="battle-help-open" />
            <button
              type="button"
              onClick={onClose}
              data-testid="battle-scene-close"
              aria-label="Exit the battle"
              className="flex min-h-[44px] flex-none items-center rounded-full border border-white/20 bg-black/55 px-4 text-[11px] font-semibold uppercase tracking-wider text-zinc-200 backdrop-blur-md hover:bg-black/80"
            >
              ✕ Exit
            </button>
          </div>
        </div>

        {/* BATTLE VOICE COMMAND v1 (owner 2026-10-22) ON THE SIDE RAIL
            (owner 2026-10-24): the console no longer squats top-center
            over the field — it parks on the 📻 rail tab and slides open
            as a draggable, minimizable window when summoned. The typed
            + mic lanes inside are untouched. */}
        <BattleCommsPanel variant="fullscreen">
          <VoiceConsole onCommand={dispatchVoiceCommand} practice={scene.tier === "Practice"} />
        </BattleCommsPanel>

        {/* The floating glass deck's summon button used to squat here as
            a second ⚙ Controls home beside the side rail's Controls tab
            — REMOVED (owner 2026-10-25, one home per control): the rail
            tab opens and folds the same window. */}

        {/* The icon key used to float here as a bottom-left LEGEND chip —
            REMOVED (owner, Nov 3 2026: no extra buttons along the bottom,
            just the ones on the rail). The key now lives inside the
            Battle controls window as its Legend section. */}

        {/* on-field command layer (owner 2026-10-06): turret toggle,
            reserve/squad strips, pace, comms — tap-and-move on the field;
            the Controls glass is setup-only and stays closed mid-fight. */}
        <BattleHud
          comms={comms}
          onDismissComms={(id) => {
            // Tutorial seam (mastery act): confirming a field report read
            // is a commander action the school can honestly observe.
            noteTutEvent({ name: "comms" });
            setComms((prev) => dismissBubble(prev, id));
          }}
          variant="fullscreen"
          battleId={scene.id}
        />

        {/* THE AFTER-ACTION REPORT IS A WINDOW (defect fix, Nov 19
            2026): no fixed sheet renders here any more — when the
            battle resolves, the effect by resolvedSide registers the
            report record and opens the "battle-report" window; the
            WindowHost renders it above this scene and its rail. */}
        {watchingReplay && replayId && (() => {
          const rp = getReplay(replayId);
          return rp ? (
            <BattleReplayViewer
              replay={rp}
              title={rp.name}
              onClose={() => setWatchingReplay(false)}
            />
          ) : null;
        })()}
      </div>
    );
  }

  // ---- embedded: the tab panel layout (unchanged) ---------------------------
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[#0b0d13]">
      {/* header — where you're standing + tier + server clock */}
      <div className="border-b border-line/60 px-4 py-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <SceneHeader
              name={scene.name}
              tier={scene.tier}
              sub={sceneSub}
              band="Z4"
            />
            <div className="mt-2">
              <BattleClock tS={ui.tS} compact />
            </div>
          </div>
          {onRequestFullscreen && (
            <button
              type="button"
              onClick={onRequestFullscreen}
              data-testid="battle-scene-fullscreen-btn"
              aria-label="Watch this battle fullscreen"
              className="flex-none rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-200 hover:bg-black/80"
            >
              ⤢ Fullscreen
            </button>
          )}
        </div>
      </div>

      {/* canvas */}
      <div ref={wrapRef} className="relative w-full">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
          className="block cursor-crosshair"
          style={{ touchAction: "none" }}
          aria-label="Battle scene tactical map"
        />
        {gunnerOverlay}
        {/* on-field command layer (owner 2026-10-06): comms bubbles +
            turret toggle + reserve/squad strips + pace — tap-and-move on
            the field; the deck below is setup, checked once at start. */}
        <BattleHud
          comms={comms}
          onDismissComms={(id) => {
            // Tutorial seam (mastery act): confirming a field report read
            // is a commander action the school can honestly observe.
            noteTutEvent({ name: "comms" });
            setComms((prev) => dismissBubble(prev, id));
          }}
          variant="embedded"
          onRequestFullscreen={onRequestFullscreen}
          battleId={scene.id}
        />
        {/* No LEGEND chip on the embedded scene either (owner, Nov 3
            2026) — the key lives in the Battle controls window. */}
        {/* the cockpit rides the embedded canvas too (owner 2026-10-12) —
            slimmer here, the tab deck below keeps its own toggles */}
        <CockpitFrame variant="embedded" commanderName={scene.attackerName} />
        {/* BATTLE VOICE COMMAND ON THE SIDE RAIL (owner 2026-10-24): the
            console parks on the 📻 rail tab here too — same window, same
            lanes, summoned over the field's edge instead of squatting in
            the deck under it. */}
        <BattleCommsPanel variant="embedded">
          <VoiceConsole onCommand={dispatchVoiceCommand} practice={scene.tier === "Practice"} />
        </BattleCommsPanel>
      </div>

      {/* control deck */}
      <div className="grid gap-4 border-t border-line/60 bg-[#0e1119] p-4 md:grid-cols-[1fr_auto]">
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Vector layers</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {(Object.keys(VEC_LABEL) as ManeuverVector[]).map((v) => (
              <ToggleSwitch
                key={v}
                label={VEC_LABEL[v]}
                on={ui.vectorsOn[v]}
                onChange={(on) => setVectorOn(v, on)}
                accent="#a78bfa"
              />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
            <ToggleSwitch label="Turrets" on={ui.turretsOn} onChange={setTurretsOn} accent="#67e8f9" />
            <ToggleSwitch label="Logistics FX" on={ui.logisticsFx} onChange={setLogisticsFx} accent="#5eead4" />
            <ToggleSwitch label="Labels" on={ui.labelsOn} onChange={setLabelsOn} accent="#fbbf24" />
          </div>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Command</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            <ToggleSwitch label={ui.manual ? "Manual" : "Auto"} on={ui.manual} onChange={setManual} accent={ui.manual ? "#f87171" : "#a3e635"} />
            <ToggleSwitch
              label={ui.dayNight === "auto" ? "Day/Night auto" : ui.dayNight === "day" ? "Day" : "Night"}
              on={ui.dayNight !== "day"}
              onChange={cycleDayNight}
              accent="#38bdf8"
            />
            <ToggleSwitch
              label={ui.cameraMode === "ground" ? "Ground" : "Tactical"}
              on={ui.cameraMode === "ground"}
              onChange={(on) => setCameraMode(on ? "ground" : "tactical")}
              accent="#f0abfc"
            />
            {/* CAMERA SURFACE (owner ruling, Nov 2 2026): the zoom −/+ pair,
                the % readout, and the ⌖ recenter button are GONE — "get rid
                of all that bullshit, we just want movement with our
                fingers." The camera is worked by drag-scroll + pinch on
                touch and drag + wheel on desktop; the zoomLevel store and
                its travel stay underneath, only the buttons went away.
                (Recenter survives as the double-tap gesture — a finger
                act, not a button.) */}
          </div>
          <p className="mt-2 max-w-[220px] text-[10px] leading-relaxed text-zinc-500">
            {ui.manual
              ? "Manual: held turrets stay silent; auto turrets and the gun you sit in fire. Take a gun from the turret toggle on the field."
              : "Auto: every turret engages on its own. Flip to manual to drive."}
          </p>
        </div>
      </div>

      {/* footer strip */}
      <div className="flex items-center justify-between border-t border-line/60 px-4 py-2 text-[11px] text-zinc-500">
        <span>
          Click one of your squads, then click the map — the judge rules every order.
        </span>
        <span className="tabular-nums">
          <span className="text-amber-400/90">{ui.kills.attacker}✕</span>
          <span className="mx-1">·</span>
          <span className="text-rose-400/90">{ui.kills.defender}✕</span>
          <span className="ml-1">down</span>
        </span>
      </div>
    </div>
  );
}
