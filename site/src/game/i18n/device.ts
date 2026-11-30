// device.ts — where language and interface size live (L9: "Language + graphics/
// text size are device-shaped → stored per device, and honoured before first
// sign-in").
//
// Pure, framework-free and SSR-safe: on the server every read returns defaults
// (there is no device), on the client it reads one localStorage record. Nothing
// here touches the account, the store or the network — the gate in
// `i18n-verify` asserts that, because "per device" is a promise about *where the
// value lives*, and a promise about behaviour is only as good as its wiring.

import { LANGS, LANG_CODES, LANG_DIRS, SOURCE_LANG, matchLangTag, suggestLang } from "./languages";
import type { LangDirection } from "./languages";
import type { Catalogue } from "./types";
import {
  STICK_COLOR_DEFAULT,
  STICK_OPACITY_DEFAULT,
  STICK_OPACITY_MAX,
  STICK_OPACITY_MIN,
  STICK_SIZE_DEFAULT,
  STICK_SIZE_MAX,
  STICK_SIZE_MIN,
  isStickColorKey,
  type StickColorKey,
  type StickHome,
} from "../ground/ground-stick";
import { BOOM_DEFAULT_M, BOOM_MAX_M, BOOM_MIN_M } from "../ground/camera-boom";

/** One record per device. Versioned so a shape change can migrate, not guess. */
export const DEVICE_KEY = "dse.device.v1";
/** The class the pre-paint boot script puts on <html> while it hides the app. */
export const BOOT_CLASS = "i18n-boot";
/** URL parameter that pins a language for one arrival (shareable, testable). */
export const LANG_QUERY = "lang";

export type Quality = "full" | "reduced";

export interface DeviceSettings {
  /** the language in force right now, always a shipped code */
  lang: string;
  /** true once the player has actually chosen (or pinned via ?lang=) */
  chosen: boolean;
  /** what the browser asked for, when it is worth offering (L1: a suggestion) */
  suggested: string | null;
  quality: Quality;
  /** play a chime when a new chat message arrives (owner 2026-10-01) */
  chatChime: boolean;
  /** the burst's alert layer: its cues and its flashing low-tank
   *  warning (owner 2026-10-27). Silences the alerts, never the burst. */
  burstAlerts: boolean;
  /** GROUND CONTROLS (owner's CoD-ease bar, Nov 2 2026 — the ground
   *  controls audit's Slice 5): how the hero's eyes and trigger feel
   *  on THIS device. All PENCIL defaults, all the player's to tune. */
  /** look-drag sensitivity multiplier, 0.5–2.0 (1.0 = the proven base rate) */
  lookSens: number;
  /** fine-aim multiplier ON TOP of lookSens, 0.3–1.5 — governs the
   *  firing thumb's steering rate (0.6 = the audit spec's default) */
  fineAimSens: number;
  /** invert the look's vertical axis */
  invertY: boolean;
  /** the fire pad's thumb steers the aim while it fires (Slice 3) */
  fireSteer: boolean;
  /** aim friction: the look slows near a target's box (Slice 5) */
  aimFriction: boolean;
  /** THE VISIBLE STICK (owner's ruling, Nov 2 2026): the ground's
   *  movement stick is a rendered instrument at a home HE placed —
   *  its size, opacity, color and position are all his, per device,
   *  beside the rest of his ground instruments. The geometry and
   *  the color shelf live in game/ground/ground-stick.ts. */
  /** stick diameter multiplier, 0.7–1.6 (1.0 = 112px base) */
  stickSize: number;
  /** stick opacity, 0.35–1.0 — his dial; the game never dims it */
  stickOpacity: number;
  /** the stick's color, off the ground-stick shelf */
  stickColor: StickColorKey;
  /** the stick's home: center as fractions of the ground's size,
   *  or null when he has never placed it (the default home rules) */
  stickHome: StickHome | null;
  /** AUTO FIRE (owner's ruling, Nov 2 2026): when ON, one tap of
   *  the trigger latches the gun firing until the next tap stops
   *  it — no holding anything down to shoot. Default OFF: a
   *  latching trigger is an instrument a player picks up on
   *  purpose, never a surprise. */
  autoFire: boolean;
  /** STICK SNAPBACK (Ship Cockpit integration, Nov 23 2026): the
   *  seated camera's snapback (camera-boom.ts) as the player's own
   *  switch — ON: the look rides back to centre after a second
   *  quiet (the standing law); OFF: the look holds its course
   *  where the hand left it (the Lab helm's snapback toggle). */
  stickSnapback: boolean;
  /** AUTO RUN (owner's ruling, Nov 2 2026): rides his burst latch —
   *  with burst latched, releasing the stick keeps the run going
   *  (steering by camera) until he eases off. Default ON: it IS
   *  how his burst works; this toggle is its off-switch. */
  autoRun: boolean;
  /** THE PROLOGUE AT THE DOOR (owner's ruling, Nov 6 2026): whether
   *  the story film auto-plays when the door serves it to a player
   *  who hasn't seen it. Default ON — that IS the shipped door. OFF:
   *  the door opens straight through, for everyone; the film stays
   *  one tap away on the replay doors (Settings, the Cradle menu).
   *  This governs AUTO-PLAY ONLY — the replay button never reads it,
   *  and turning it off never marks the film seen. */
  prologueAutoplay: boolean;
  /** THE ADJUTANT'S POP-UPS (owner's ruling, Nov 13 2026 — the
   *  adjutant watches and offers): whether the planet's adjutant may
   *  step in UNASKED when the player looks stuck (dwell, dead-button
   *  mashing, door-circling — game/adjutant-watch.ts). Default ON —
   *  that IS the ruling. OFF: he never pops up; the school stays one
   *  tap away in Learn, exactly as before. This governs the pop-up
   *  ONLY: lessons the player asks for never read it. */
  adjutantPopups: boolean;
  /** THE HUD DIALS (owner's own solution, Nov 6 2026 — "total
   *  customization is the pillar"): the HUD is the PLAYER's to size,
   *  from Settings → Display. hudScale multiplies every HUD
   *  box/plate/panel from the design's phone-diet base; hudText
   *  multiplies HUD text alone (he named it separately); both are
   *  precise numbers, not chunky presets. The design defaults stand
   *  at 1 — where a default and his dial disagree, THE DIAL WINS.
   *  WIDENED (owner, Nov 10 2026 — "widen the dials to every
   *  surface"): the same two numbers now price the shell, the
   *  Cradle and every module page as well as the ground, the battle
   *  rail and the cockpit (styles/app.css § "THE DIALS GO
   *  EVERYWHERE" is the consuming side). */
  /** HUD box scale, 0.2–1.5 (1 = the shipped diet base). Since the
   *  Nov 10 2026 widening this prices the shell, the Cradle and every
   *  module page too — not the ground alone. */
  hudScale: number;
  /** HUD text scale, 0.2–1.4 (1 = the shipped diet base); widened
   *  with hudScale, Nov 10 2026. */
  hudText: number;
  /** CAMERA ROTATION SPEED (owner, Nov 6 2026 — Game Controls): how
   *  fast the camera TURNS, on top of the look sensitivity: the yaw
   *  half of every look delta is priced by this dial. 0.3–3.0, the
   *  same honest span as the look's own. */
  rotSens: number;
  /** THE MOVING RAIL (owner, Nov 6 2026): the ground side rail goes
   *  where he puts it — its home is two fractions of the ground's
   *  size (the stickHome pattern), or null when he has never moved
   *  it (the default right-edge home rules). */
  railHome: StickHome | null;
  /** VOICE COMMS (owner, Nov 8 2026): the mic switch is HIS HAND
   *  ALONE — this device field is the standing position of that
   *  switch, written ONLY by his own tap or his own voice through
   *  the wake ear, and read by the room surface when it stands up.
   *  Nothing server-side, nobody else, and no code path in the game
   *  writes it on his behalf. Default CLOSED on a fresh device: the
   *  first join asks (permission rides the gesture) and he opens it
   *  himself; from then on the room honours the position he left. */
  voiceMicOpen: boolean;
  /** THE BOOM ZOOM (camera build — owner, Nov 9 2026): how far back
   *  the third-person boom stands, in metres — his pinch and his
   *  wheel write it, the ground reads it every frame, and it STANDS
   *  when he comes back, like the rest of his camera prefs (the
   *  look/rotation sensitivities, the stick's home). The band and
   *  the default live with the rig: game/ground/camera-boom.ts
   *  (BOOM_MIN_M 4 – BOOM_MAX_M 60, the shipped 6.5 m stand). */
  boomZoomM: number;
  /** THE NAV DISPLAY MODE (owner, Nov 9 2026): the waypoint
   *  navigation reads two ways and the toggle is his — "full" is
   *  the full-blown aerial navigation system (the panel, the
   *  range readouts on the scope); "minimal" is toggled down to
   *  just a triangle on the horizon that he is headed to, always.
   *  Default "full": the new system shows itself whole until he
   *  chooses the leaner glass. */
  navMode: "full" | "minimal";
  /** THE RADAR'S OWN SIZE (owner, Nov 15 2026 — "Make the radar
   *  sizable by itself"): the radar was priced by the HUD scale
   *  dial, so a player who runs his dials down for small buttons
   *  got a radar too small to read, let alone target on. This
   *  factor prices the radar ALONE — the ground disc, its mini
   *  and the cockpit binnacle — and nothing else reads it. 1 is
   *  the shipped design size (the ground disc's 9.5rem stand);
   *  the band and the geometry live with the glass:
   *  components/GroundRadarDisc.tsx (RADAR_BASE_PX). */
  radarScale: number;
  /** THE GROUND ENGINE (owner, Nov 20 2026 — the engine ruling):
   *  which renderer paints the home ground. "new" = the GPU
   *  (PixiJS/WebGL) renderer — THE DEFAULT, on every device that
   *  has never chosen: the better graphics are simply the game,
   *  never something a player flips a switch to GET. "classic" =
   *  the software raycaster, kept as the player's own override in
   *  Settings → Graphics for a phone the new engine doesn't suit.
   *  A device whose WebGL is absent or whose GPU scene fails lands
   *  on classic BY ITSELF at runtime (the view's fallback latch) —
   *  this record only ever holds the player's word. */
  groundEngine: "new" | "classic";
}

/* THE DOWN AMENDMENT (owner, Nov 10 2026): "You don't have to stick
 * at .5 — I mean, I wanna be able to go down to a point 2 if I want."
 * Both size dials floor at 0.2 — his number, typed by his own hand in
 * Settings. The caps were not his subject and stand as shipped. */
export const HUD_SCALE_MIN = 0.2;
export const HUD_SCALE_MAX = 1.5;
export const HUD_TEXT_MIN = 0.2;
export const HUD_TEXT_MAX = 1.4;
/** THE FOLD-IN PENCILS (owner, Nov 10 2026 — "Fold it into the dials
 *  too"): the retired Interface-text-size presets scaled the root
 *  font size (large = 112.5%, larger = 125%). A stored record that
 *  still carries a preset — and no HUD text dial number of its own —
 *  inherits its size from the dial at these numbers instead, so a
 *  player who had "larger" set never opens the new build to find
 *  his text silently shrunk back to 1. Both sit inside the dial's
 *  range (0.2–1.4); they are named here so the mapping is one
 *  greppable truth, and they are PENCILS for the owner's grade. */
export const LEGACY_TEXT_SIZE_LARGE = 1.15;
export const LEGACY_TEXT_SIZE_LARGER = 1.3;
export const ROT_SENS_MIN = 0.3;
export const ROT_SENS_MAX = 3.0;
/** THE RADAR SIZE BAND (owner, Nov 15 2026 — pencils, his grade
 *  settles them): the factor's floor prices the ground disc at
 *  ≈72px (a pocket glass, still floored by the 44px hit-area law
 *  in the glass itself); the ceiling prices it at ≈380px — on a
 *  390px-wide phone that is a disc a fingertip can pick one mark
 *  out of a cluster on, which is the amendment's whole point
 *  ("let alone target something"). */
export const RADAR_SCALE_MIN = 0.47;
export const RADAR_SCALE_MAX = 2.5;

export function deviceDefaults(): DeviceSettings {
  return {
    lang: SOURCE_LANG, chosen: false, suggested: null, quality: "full",
    chatChime: true, burstAlerts: true,
    lookSens: 1, fineAimSens: 0.6, invertY: false, fireSteer: true, aimFriction: true,
    stickSize: STICK_SIZE_DEFAULT, stickOpacity: STICK_OPACITY_DEFAULT,
    stickColor: STICK_COLOR_DEFAULT, stickHome: null,
    // autoFire defaults ON (owner, Nov 20 2026): the double-tap
    // auto-fire gesture must live for a player who never opened
    // Controls — a default-off arm silently vetoed his ruling.
    // A stored record (a player who switched it off) still wins.
    autoFire: true, autoRun: true, prologueAutoplay: true, adjutantPopups: true,
    stickSnapback: true,
    hudScale: 1, hudText: 1, rotSens: 1, railHome: null,
    voiceMicOpen: false, boomZoomM: BOOM_DEFAULT_M, navMode: "full",
    radarScale: 1, groundEngine: "classic",
  };
}

/** Clamp a stored sensitivity into its honest range; anything that
 *  isn't a finite number is a device that never chose → the default. */
function sensIn(value: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

/** A stored stick home is two fractions in [0,1]; anything else is
 *  a record that never placed the stick → null (the default home). */
function homeIn(value: unknown): StickHome | null {
  if (!value || typeof value !== "object") return null;
  const { x, y } = value as { x?: unknown; y?: unknown };
  const nx = typeof x === "number" ? x : Number(x);
  const ny = typeof y === "number" ? y : Number(y);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
  return { x: nx, y: ny };
}

function hasWindow(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readRecord(): Partial<DeviceSettings> & { lang?: string } {
  if (!hasWindow()) return {};
  try {
    const raw = window.localStorage.getItem(DEVICE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Partial<DeviceSettings>;
  } catch {
    return {}; // a corrupt record is not a crash — it is an un-chosen device
  }
}

function writeRecord(next: Partial<DeviceSettings>): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...readRecord(), ...next }));
  } catch {
    /* private mode / quota: the choice holds for this session, nothing breaks */
  }
}

function urlLang(): string | null {
  if (!hasWindow()) return null;
  try {
    return matchLangTag(new URLSearchParams(window.location.search).get(LANG_QUERY));
  } catch {
    return null;
  }
}

function browserTags(): string[] {
  if (typeof navigator === "undefined") return [];
  const n = navigator as Navigator & { languages?: readonly string[] };
  const list = Array.isArray(n.languages) && n.languages.length > 0 ? [...n.languages] : [];
  if (n.language) list.push(n.language);
  return list;
}

/** The HUD text dial's stored value, WITH THE FOLD-IN MIGRATION
 *  (owner, Nov 10 2026 — "Fold it into the dials too"). One text
 *  control, not two: the Interface-text-size preset is retired, and
 *  records written before the fold may still carry it. The rule is
 *  one-way and honest:
 *    · a dial number the player stored himself ALWAYS wins — the
 *      preset is ignored the moment a real hudText number stands;
 *    · only a record with NO stored hudText number inherits the
 *      preset's size, at the LEGACY_TEXT_SIZE_* pencils above;
 *    · "normal", a missing preset, or anything unreadable is the
 *      design size (the dial's default, 1).
 *  The preset field is never written again — this read is the only
 *  place it is still honoured, and only to carry its size over. */
function hudTextIn(rec: Partial<DeviceSettings>): number {
  if (typeof rec.hudText === "number" && Number.isFinite(rec.hudText)) {
    return sensIn(rec.hudText, HUD_TEXT_MIN, HUD_TEXT_MAX, 1);
  }
  const legacy = (rec as { textSize?: unknown }).textSize;
  if (legacy === "large") return LEGACY_TEXT_SIZE_LARGE;
  if (legacy === "larger") return LEGACY_TEXT_SIZE_LARGER;
  return sensIn(rec.hudText, HUD_TEXT_MIN, HUD_TEXT_MAX, 1);
}

/** The settings in force on this device, resolved once and cached. */
export function resolveDeviceSettings(): DeviceSettings {
  const rec = readRecord();
  const pinned = urlLang();
  const stored = LANG_CODES.includes(String(rec.lang)) ? String(rec.lang) : null;
  const suggested = suggestLang(browserTags());
  const lang = pinned ?? stored ?? suggested ?? SOURCE_LANG;
  const quality: Quality = rec.quality === "reduced" ? "reduced" : "full";
  const chatChime = rec.chatChime === false ? false : true;
  const burstAlerts = rec.burstAlerts === false ? false : true;
  // The look's pace (owner's sensitivity ruling, Nov 2 2026): the
  // slider's honest span — low is a sniper's nudge, high is a twirl.
  const lookSens = sensIn(rec.lookSens, 0.3, 3.0, 1);
  const fineAimSens = sensIn(rec.fineAimSens, 0.3, 1.5, 0.6);
  const invertY = rec.invertY === true;
  const fireSteer = rec.fireSteer === false ? false : true;
  const aimFriction = rec.aimFriction === false ? false : true;
  const stickSize = sensIn(rec.stickSize, STICK_SIZE_MIN, STICK_SIZE_MAX, STICK_SIZE_DEFAULT);
  const stickOpacity = sensIn(rec.stickOpacity, STICK_OPACITY_MIN, STICK_OPACITY_MAX, STICK_OPACITY_DEFAULT);
  const stickColor: StickColorKey = isStickColorKey(rec.stickColor) ? rec.stickColor : STICK_COLOR_DEFAULT;
  const stickHome = homeIn(rec.stickHome);
  // Default ON (owner, Nov 20 2026 — the double-tap gesture
  // must live for default players): read like its default-on
  // siblings — only a stored FALSE stands the arm down. (Was
  // `=== true`, which silently kept the arm off for every
  // device that had never toggled it, whatever
  // deviceDefaults() said.)
  const autoFire = rec.autoFire === false ? false : true;
  const autoRun = rec.autoRun === false ? false : true;
  const prologueAutoplay = rec.prologueAutoplay === false ? false : true;
  const adjutantPopups = rec.adjutantPopups === false ? false : true;
  const stickSnapback = rec.stickSnapback === false ? false : true;
  // The HUD dials (Nov 6 2026): clamped at read like every other dial
  // on this record — a hand-edited record can never mint an unusable
  // HUD, and a device that never chose reads the design defaults (1).
  const hudScale = sensIn(rec.hudScale, HUD_SCALE_MIN, HUD_SCALE_MAX, 1);
  const hudText = hudTextIn(rec);
  const rotSens = sensIn(rec.rotSens, ROT_SENS_MIN, ROT_SENS_MAX, 1);
  const railHome = homeIn(rec.railHome);
  const voiceMicOpen = rec.voiceMicOpen === true;
  // The boom zoom (camera build): clamped at read like every other
  // dial — an old record (no field) reads the shipped stand.
  const boomZoomM = sensIn(rec.boomZoomM, BOOM_MIN_M, BOOM_MAX_M, BOOM_DEFAULT_M);
  const navMode = rec.navMode === "minimal" ? "minimal" : "full";
  // The radar's own size (Nov 15 2026): clamped at read like every
  // other dial — a device that never chose reads the design size.
  const radarScale = sensIn(rec.radarScale, RADAR_SCALE_MIN, RADAR_SCALE_MAX, 1);
  // The ground engine (Nov 20 2026; DEFAULT FLIPPED Nov 21 2026,
  // owner): Hans walked the new engine on his phone, reverted to
  // Classic — "everything worked properly." CLASSIC is the default
  // now: a record with no word — or any unreadable word — reads
  // CLASSIC. A stored choice still wins both ways: a player who
  // picked New himself keeps New.
  const groundEngine: "new" | "classic" = rec.groundEngine === "new" ? "new" : "classic";
  return {
    lang, chosen: !!(pinned ?? stored), suggested, quality, chatChime, burstAlerts,
    lookSens, fineAimSens, invertY, fireSteer, aimFriction,
    stickSize, stickOpacity, stickColor, stickHome, autoFire, autoRun, prologueAutoplay, adjutantPopups, stickSnapback,
    hudScale, hudText, rotSens, railHome, voiceMicOpen, boomZoomM, navMode, radarScale, groundEngine,
  };
}

// ---- a tiny store the UI subscribes to (no framework import here) -----------
let snapshot: DeviceSettings | null = null;
const listeners = new Set<() => void>();

export function deviceSnapshot(): DeviceSettings {
  if (!snapshot) snapshot = resolveDeviceSettings();
  return snapshot;
}

/** The server snapshot must be ONE cached object (the window-store /
 *  chat-store SERVER_STATE pattern): useSyncExternalStore compares by
 *  reference, and a fresh defaults object per call made React warn
 *  "getServerSnapshot should be cached" on every mount — and risks a
 *  render loop wherever the snapshot feeds an effect. */
const SERVER_SNAPSHOT: DeviceSettings = deviceDefaults();

export function deviceServerSnapshot(): DeviceSettings {
  return SERVER_SNAPSHOT;
}

export function subscribeDevice(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn();
}

/** The player's choice: language, per device (L9), applied live and persisted. */
export function setDeviceLang(code: string): void {
  if (!LANG_CODES.includes(code)) return;
  writeRecord({ lang: code });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceQuality(quality: Quality): void {
  writeRecord({ quality });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The chat chime: on by default, the player's call per device (owner 2026-10-01). */
export function setDeviceChatChime(on: boolean): void {
  writeRecord({ chatChime: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Burst alerts: on by default, the player's call per device (owner 2026-10-27).
 *  Off silences the burst's cues and stills its low-tank pulse — the burst
 *  itself and the stamina gauge are not the player's to lose here. */
export function setDeviceBurstAlerts(on: boolean): void {
  writeRecord({ burstAlerts: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Ground controls (Nov 2 2026): the look's pace, per device. The
 *  value is clamped to the slider's range at write AND at read, so a
 *  hand-edited record can never mint an unusable look rate. */
export function setDeviceLookSens(v: number): void {
  writeRecord({ lookSens: sensIn(v, 0.3, 3.0, 1) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceFineAimSens(v: number): void {
  writeRecord({ fineAimSens: sensIn(v, 0.3, 1.5, 0.6) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceInvertY(on: boolean): void {
  writeRecord({ invertY: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Fire-button steering: on by default (the CoD bar) — the player's
 *  call per device for hands that prefer a still pad. */
export function setDeviceFireSteer(on: boolean): void {
  writeRecord({ fireSteer: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Aim friction: on by default — off is a true off (the look rate is
 *  the player's line, unbraked, everywhere). */
export function setDeviceAimFriction(on: boolean): void {
  writeRecord({ aimFriction: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** THE VISIBLE STICK's four settings (owner's ruling, Nov 2 2026) —
 *  each clamped/validated at write AND at read, so the instrument a
 *  player set is the instrument that stands on his ground. */
export function setDeviceStickSize(v: number): void {
  writeRecord({ stickSize: sensIn(v, STICK_SIZE_MIN, STICK_SIZE_MAX, STICK_SIZE_DEFAULT) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceStickOpacity(v: number): void {
  writeRecord({ stickOpacity: sensIn(v, STICK_OPACITY_MIN, STICK_OPACITY_MAX, STICK_OPACITY_DEFAULT) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceStickColor(key: StickColorKey): void {
  if (!isStickColorKey(key)) return;
  writeRecord({ stickColor: key });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The stick's home: set when he lets go of it somewhere, cleared
 *  back to the default home by the Settings reset (his word there
 *  is "back where it started", never "gone"). */
export function setDeviceStickHome(home: StickHome | null): void {
  writeRecord({ stickHome: homeIn(home) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Auto fire: the latching trigger, per device (owner, Nov 2 2026). */
export function setDeviceAutoFire(on: boolean): void {
  writeRecord({ autoFire: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Stick snapback: the seated camera's return-to-centre, per device
 *  (Ship Cockpit integration, Nov 23 2026). On by default — the
 *  standing camera law; off holds the look where the hand left it. */
export function setDeviceStickSnapback(on: boolean): void {
  writeRecord({ stickSnapback: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Auto run: the burst latch's hands-free ride, per device (owner,
 *  Nov 2 2026). On by default; off is a true off — a latched burst
 *  then needs the stick (or keys) held, exactly as before. */
export function setDeviceAutoRun(on: boolean): void {
  writeRecord({ autoRun: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The prologue's auto-play at the door, per device (owner, Nov 6
 *  2026). On by default — the shipped door. The replay doors never
 *  read this; they answer the player's tap, not the device record. */
export function setDevicePrologueAutoplay(on: boolean): void {
  writeRecord({ prologueAutoplay: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The adjutant's pop-ups, per device (owner, Nov 13 2026). On by
 *  default — the watching IS the shipped ruling. Off silences the
 *  unasked offers only; the Learn door and every lesson the player
 *  opens himself are untouched. */
export function setDeviceAdjutantPopups(on: boolean): void {
  writeRecord({ adjutantPopups: on });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** THE HUD DIALS (owner, Nov 6 2026 — Settings → Display): the ground
 *  HUD's box scale and text scale, per device. Clamped at write AND
 *  at read; applied live through applyToDocument's CSS variables, so
 *  a player stepping the number in Settings watches the HUD standing
 *  behind the sheet change size — no reload, anywhere. */
export function setDeviceHudScale(v: number): void {
  writeRecord({ hudScale: sensIn(v, HUD_SCALE_MIN, HUD_SCALE_MAX, 1) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

export function setDeviceHudText(v: number): void {
  writeRecord({ hudText: sensIn(v, HUD_TEXT_MIN, HUD_TEXT_MAX, 1) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** Camera rotation speed (owner, Nov 6 2026 — Settings → Game
 *  Controls): the yaw pace, priced on top of the look sensitivity. */
export function setDeviceRotSens(v: number): void {
  writeRecord({ rotSens: sensIn(v, ROT_SENS_MIN, ROT_SENS_MAX, 1) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The boom zoom (camera build — owner, Nov 9 2026): written by
 *  his pinch and his wheel on the ground, clamped at write AND at
 *  read, so the boom he set is the boom that stands. */
export function setDeviceBoomZoom(v: number): void {
  writeRecord({ boomZoomM: sensIn(v, BOOM_MIN_M, BOOM_MAX_M, BOOM_DEFAULT_M) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** THE RADAR'S OWN SIZE (owner, Nov 15 2026): written by the
 *  corner drag on the glass itself and by the Settings → Display
 *  row — two doors, one number. Clamped at write AND at read, so
 *  the radar he set is the radar that stands, on every surface
 *  the shared glass stands on, whatever his HUD dials say. */
export function setDeviceRadarScale(v: number): void {
  writeRecord({ radarScale: sensIn(v, RADAR_SCALE_MIN, RADAR_SCALE_MAX, 1) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** THE GROUND ENGINE (owner, Nov 20 2026): the player's own pick
 *  in Settings → Graphics — "new" (the GPU renderer, the default
 *  he never has to ask for) or "classic" (the software raycaster,
 *  his override for a phone the new engine doesn't suit). Written
 *  only by his tap on that switch; the ground view subscribes to
 *  this record's emit and re-reads the pick live. */
export function setDeviceGroundEngine(engine: "new" | "classic"): void {
  writeRecord({ groundEngine: engine === "classic" ? "classic" : "new" });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The nav display mode (owner, Nov 9 2026): full aerial
 *  navigation or the lone horizon triangle, per device — his
 *  toggle on the nav display itself writes it here. */
export function setDeviceNavMode(mode: "full" | "minimal"): void {
  writeRecord({ navMode: mode === "minimal" ? "minimal" : "full" });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** THE MIC SWITCH (owner, Nov 8 2026): the ONLY writers of the
 *  standing mic position are the player's own tap and his own voice
 *  (the wake ear). This setter exists for those two hands and no
 *  other — voice comms never calls it on join, on a peer's behalf, or
 *  on any timer. */
export function setDeviceVoiceMicOpen(open: boolean): void {
  writeRecord({ voiceMicOpen: open });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** The moving rail's home (owner, Nov 6 2026): set when he lets go
 *  of the rail somewhere; cleared back to the default right-edge
 *  home by the Settings reset, the stick-reset pattern. */
export function setDeviceRailHome(home: StickHome | null): void {
  writeRecord({ railHome: homeIn(home) });
  snapshot = resolveDeviceSettings();
  applyToDocument(snapshot);
  emit();
}

/** What a player picked at first run, without pretending the browser locked it. */
export function chooseDeviceLang(code: string): void {
  if (!LANG_CODES.includes(code)) return;
  const wasChosen = deviceSnapshot().chosen;
  writeRecord({ lang: code, chosen: true });
  snapshot = { ...resolveDeviceSettings(), chosen: true };
  void wasChosen;
  applyToDocument(snapshot);
  emit();
}

// ---- the document, in one place --------------------------------------------
export function applyToDocument(s: DeviceSettings): void {
  if (!hasWindow() || typeof document === "undefined") return;
  const html = document.documentElement;
  const meta = LANGS.find((l) => l.code === s.lang) ?? LANGS[0];
  if (html.getAttribute("lang") !== s.lang) html.setAttribute("lang", s.lang);
  html.setAttribute("data-lang", s.lang);
  // The direction comes from the registry row, never from a guess about the code
  // — and the boot script below stamps exactly the same value before first paint,
  // so this is a re-assertion (a language change inside the session), not a swap.
  html.setAttribute("dir", meta.dir);
  html.setAttribute("data-quality", s.quality);
  // THE HUD DIALS ride as document variables (owner, Nov 6 2026): the
  // sizing system reads --hud-dial / --hud-text-dial, so a Settings
  // change re-prices every surface the moment it is made — since the
  // Nov 10 2026 widening that is the shell, the Cradle, the module
  // pages and the sheets as well as the ground — the sheet stands
  // open over the game and he watches it move.
  // THE TEXT SIZE RIDES --hud-text-dial ALONE (the fold-in, owner
  // Nov 10 2026): this is where the retired preset used to stamp an
  // attribute for its root font-size scale. That scale is gone;
  // what it reached is priced by the dial through the app.css token
  // block, and a record still carrying a preset is migrated at read
  // (hudTextIn, above) — one text control, not two.
  html.style.setProperty("--hud-dial", String(s.hudScale));
  html.style.setProperty("--hud-text-dial", String(s.hudText));
  html.classList.remove(BOOT_CLASS);
}

/** Test/utility door: drop the cached snapshot so the next read re-reads storage. */
export function resetDeviceCache(): void {
  snapshot = null;
}

// ---- the pre-paint boot script (see I18n boot in components/i18n) -----------
/**
 * A tiny inline script for <head>. It runs BEFORE first paint and, when the
 * device is not a settled English one, hides the app until React has rendered in
 * the resolved language — that is what stops an English flash-and-swap. It also
 * stamps `lang`/`data-lang` AND `dir` on <html> so the very first painted frame
 * is already in the right language and the right direction.
 *
 * WHY `dir` IS STAMPED HERE (slice 2). React can only apply the direction after
 * hydration, and by then the browser has already laid out a left-to-right frame:
 * for a Persian player that is not a cosmetic flicker, it is the wrong reading
 * order for every line on screen, twice. Stamping it in the same inline script
 * that resolves the language makes "no left-to-right flash" structural — the
 * inline script runs before the body is painted, and `html { direction }` is what
 * every inherited `dir` and every logical CSS property resolves against.
 * LTR languages are stamped `ltr` by the same line: identical to what the
 * hydrated provider has always set, so English output does not change.
 *
 * The code list AND the direction table are injected from the registry, so adding
 * a language (as `fa` did) cannot leave this script behind. The 2500ms un-hide is
 * a failsafe: a device with JS blocked mid-way shows the app in English rather
 * than a blank screen (a `<noscript>` rule in the root document covers JavaScript
 * being off entirely).
 */
export function bootScript(
  codes: readonly string[] = LANG_CODES,
  dirs: Readonly<Record<string, LangDirection>> = LANG_DIRS,
): string {
  return [
    "(function(){try{",
    `var c=${JSON.stringify(codes)},k=${JSON.stringify(DEVICE_KEY)},q=${JSON.stringify(LANG_QUERY)};`,
    `var d=${JSON.stringify(dirs)};`,
    "var d0=null;try{d0=JSON.parse(localStorage.getItem(k)||'null')}catch(e){}",
    "var p=null;try{p=new URLSearchParams(location.search).get(q)}catch(e){}",
    "var norm=function(t){if(!t)return null;t=String(t).replace(/_/g,'-');",
    "for(var i=0;i<c.length;i++){if(c[i].toLowerCase()===t.toLowerCase())return c[i]}",
    "var b=t.split('-')[0].toLowerCase();",
    "for(var j=0;j<c.length;j++){if(c[j].split('-')[0].toLowerCase()===b)return c[j]}return null};",
    "var pin=norm(p),sto=(d0&&typeof d0.lang==='string')?norm(d0.lang):null;",
    "var tags=[];try{tags=(navigator.languages||[]).concat([navigator.language])}catch(e){}",
    "var sug=null;for(var m=0;m<tags.length&&!sug;m++)sug=norm(tags[m]);",
    "var lang=pin||sto||sug||'en',chosen=!!(pin||sto),dir=(d[lang]==='rtl')?'rtl':'ltr';",
    "var h=document.documentElement;h.setAttribute('lang',lang);h.setAttribute('data-lang',lang);",
    "h.setAttribute('dir',dir);",
    "if(lang!=='en'||!chosen){h.className+=' i18n-boot';",
    "setTimeout(function(){try{h.classList.remove('i18n-boot')}catch(e){}},2500);}",
    "}catch(e){try{document.documentElement.classList.remove('i18n-boot')}catch(e2){}}})();",
  ].join("");
}

/** Un-hide hook for the React side (kept here so class names live in one file). */
export function clearBootClass(): void {
  if (typeof document !== "undefined") document.documentElement.classList.remove(BOOT_CLASS);
}

/** Just for the picker: the languages as the picker must render them. */
export function shippedLanguages(): typeof LANGS {
  return LANGS;
}

/** Typed access for tests without dragging the catalogue into this module. */
export type DeviceCatalogue = Catalogue;
