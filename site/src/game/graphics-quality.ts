// GRAPHICS QUALITY LADDER — Seamless World spec §9, Phase 2 slice 8.
//
// GRAPHICS = SURVIVAL: the game ships full fidelity by default and the ladder
// scales DOWN for weaker phones — it never caps everyone at the weakest
// device. The ladder changes pixels, never outcomes: sim fidelity, the
// battle clock, pace control, comms bubbles, scout outcomes, and G1–G5
// balance are untouched by every rung (spec §9).
//
// Persistence follows the existing globe pattern (`worldglobe.layers.v1`):
// localStorage, per device — a player's phone and tablet differ.

export type GraphicsLevel = "cinematic" | "balanced" | "performance";
export type GraphicsMode = GraphicsLevel | "auto";

export const GRAPHICS_LEVELS: readonly GraphicsLevel[] = [
  "cinematic",
  "balanced",
  "performance",
];
export const GRAPHICS_MODES: readonly GraphicsMode[] = [
  "auto",
  "cinematic",
  "balanced",
  "performance",
];

export interface GraphicsLadderEntry {
  /** Multiplier on spawned fx particles (explosions/dust/sparks). */
  particleBudget: number;
  /** Explosion rendering richness. */
  explosionLayers: "full" | "standard" | "composite";
  /** Dynamic light bloom. */
  bloom: "terrain-units" | "units" | "off";
  /** Terrain detail overlays (ash motes / ember pulse / vegetation sway). */
  terrainOverlays: "all" | "reduced" | "off";
  shadows: "soft" | "simple" | "off";
  /**
   * DPR ceiling — the renderer takes min(dprCap, device DPR).
   * FULL RENDERING RULING (owner, Nov 8 2026): resolution is NOT a
   * ladder economy. Every rung carries the device-truth ceiling
   * (2.625); the ladder still trades fx load (particles, explosion
   * layers, bloom, shadows, shake) but it may never trade pixels —
   * "the existing settings simply stop offering a blurry game."
   */
  dprCap: number;
  /** Screen shake amplitude. */
  shake: "full" | "reduced" | "minimal";
  /** Orbit dust-cloud churn. */
  orbitDust: "animated" | "fewer" | "static";
}

/** The ladder table (spec §9). CINEMATIC is the default full-fidelity rung. */
export const GRAPHICS_LADDER: Record<GraphicsLevel, GraphicsLadderEntry> = {
  cinematic: {
    particleBudget: 1,
    explosionLayers: "full",
    bloom: "terrain-units",
    terrainOverlays: "all",
    shadows: "soft",
    // 2.625 = the owner's phone class (Galaxy A17: 1080px panel at
    // 412 CSS px). The old cap of 2 composited every cinematic canvas
    // up another ~1.31x on that panel — a measured softness source
    // (graphics re-render, Nov 6 2026). The ladder still scales DOWN
    // from here for weaker devices; nothing below cinematic changed.
    dprCap: 2.625,
    shake: "full",
    orbitDust: "animated",
  },
  balanced: {
    particleBudget: 0.45,
    explosionLayers: "standard",
    bloom: "units",
    terrainOverlays: "reduced",
    shadows: "simple",
    // FULL RENDERING (Nov 8 2026): was 1.5 — a resolution trade the
    // owner's ruling strikes. Fx economies above stay as they are.
    dprCap: 2.625,
    shake: "reduced",
    orbitDust: "fewer",
  },
  performance: {
    particleBudget: 0.15,
    explosionLayers: "composite",
    bloom: "off",
    terrainOverlays: "off",
    shadows: "off",
    // FULL RENDERING (Nov 8 2026): was 1 — the blurriest offer in
    // the settings. Struck by the same ruling; see balanced.
    dprCap: 2.625,
    shake: "minimal",
    orbitDust: "static",
  },
};

/** localStorage key — same naming shape as `worldglobe.layers.v1`. */
const STORE_KEY = "graphics.quality.v1";

function isMode(v: unknown): v is GraphicsMode {
  return typeof v === "string" && (GRAPHICS_MODES as readonly string[]).includes(v);
}

function readStore(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null; // private mode → default
  }
}

/** The player's chosen mode, defaulting to "auto". Corrupt values → "auto". */
export function getGraphicsMode(): GraphicsMode {
  const raw = readStore();
  return isMode(raw) ? raw : "auto";
}

const listeners = new Set<() => void>();
function emit(): void {
  for (const fn of listeners) fn();
}

/** Re-render hook for settings UI. */
export function subscribeGraphicsMode(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Keeps the honest CSS weight rule alive under the new ladder:
 * `html[data-quality="reduced"]` kills backdrop blur / CSS animations (see
 * styles/app.css), which is exactly what PERFORMANCE wants for the DOM.
 */
function syncDocumentAttrs(level: GraphicsLevel): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute(
    "data-quality",
    level === "performance" ? "reduced" : "full",
  );
}

/** Persist the mode (per device) and notify subscribers. */
export function setGraphicsMode(mode: GraphicsMode): void {
  if (!isMode(mode)) return;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STORE_KEY, mode);
  } catch {
    /* private mode — the choice just doesn't persist */
  }
  syncDocumentAttrs(mode === "auto" ? autoRung : mode);
  emit();
}

// ---- AUTO rung state -------------------------------------------------------

/** Sustained-frame-time budget before AUTO calls a frame "over budget". */
export const FRAME_BUDGET_MS = 20;
/** Consecutive over-budget rolling windows before AUTO drops one rung. */
export const OVER_BUDGET_WINDOWS = 3;

let autoRung: GraphicsLevel = "cinematic";
let overBudgetStreak = 0;

/** AUTO's current rung (starts at CINEMATIC every session — spec §9). */
export function autoRungLevel(): GraphicsLevel {
  return autoRung;
}

/** Test / session door: drop AUTO back to CINEMATIC with clean streaks. */
export function resetAutoLadder(): void {
  autoRung = "cinematic";
  overBudgetStreak = 0;
  cheapStreak = 0;
}

/**
 * The effective rung: the manual choice, or AUTO's current rung.
 * This is what every consumer reads — never branch on the raw mode.
 */
export function resolveGraphicsLevel(): GraphicsLevel {
  const mode = getGraphicsMode();
  return mode === "auto" ? autoRung : mode;
}

/** Particle-budget multiplier for the fx spawn path (spec §9's first slice). */
export function particleBudgetMultiplier(level: GraphicsLevel = resolveGraphicsLevel()): number {
  return GRAPHICS_LADDER[level].particleBudget;
}

/** DPR ceiling for a rung given the device's DPR. */
export function effectiveDpr(
  deviceDpr: number,
  level: GraphicsLevel = resolveGraphicsLevel(),
): number {
  return Math.min(GRAPHICS_LADDER[level].dprCap, Math.max(1, deviceDpr));
}

// ---- THE PIXEL BUDGET (owner ruling, Nov 9 2026) ---------------------------
//
// "Cut back to point eight million pixels" — then, the same evening,
// "let's cut back to point six million" — then, the next morning,
// "cut graphics back to point four million" (Nov 10 2026) — then, that
// evening, "you're going to have to go back to 0.38 million" (Nov 10
// 2026, on the live call, after flying the 0.4M build). The owner's
// tune-backwards from the FULL RENDERING control (Nov 8 2026), ruled
// after his T90 tablet locked up and crashed at full render on TEST:
// the Nov 8 proving method working as designed (ship full power, let
// real hardware grade it, tune backwards from the evidence — in the
// open, by his word).
//
// THE LAW: every big scene canvas renders to a TOTAL PIXEL BUDGET of
// 380,000 pixels. (Ruled 800,000 first, cut to 600,000 the same evening
// — Nov 9 2026 — then cut to 400,000 the next morning, Nov 10 2026, in
// the owner's own words: "cut graphics back to point four million" —
// then cut to 380,000 that evening: "go back to 0.38 million".)
// One number for every device — it is NOT the old perf
// adapter (no fps governor, nothing adapts at runtime; the budget is
// fixed law) and NOT a per-device guess: a small screen spends the same
// total at higher density, a big tablet spreads it thinner, because
// total pixels is what the GPU chews. The ladder still cannot trade
// resolution: the budget binds BENEATH the ladder/device ceiling at
// every canvas sizing site, so no rung can raise a canvas above it —
// and the top rung (where the default lands) spends the full budget.
//
// Full rendering remains the baseline every tweak is measured against;
// this budget is his amendment to it, in the open — never a silent
// re-cap.

/** The total pixel budget for a big scene canvas (owner: 800,000 as
 *  first ruled Nov 9 2026, amended to 600,000 the same evening, then
 *  to 400,000 on Nov 10 2026 — "cut graphics back to point four" —
 *  then to 380,000 that evening: "go back to 0.38 million" — then to
 *  300,000 on Nov 15 2026, the owner's word on a live walk: still
 *  crashing out on the Galaxy A17 in a ground fight — "take them
 *  down to point three"). */
export const RENDER_PIXEL_BUDGET = 300_000;

/**
 * The render scale at which a cssW × cssH canvas exactly fills the
 * pixel budget. Above the device DPR on small screens (the budget
 * there is not the binding constraint — the device is).
 */
export function budgetScale(cssW: number, cssH: number): number {
  const area = Math.max(1, cssW) * Math.max(1, cssH);
  return Math.sqrt(RENDER_PIXEL_BUDGET / area);
}

/**
 * The scale a big scene canvas renders at: the device truth — the
 * lesser of the site's standing ceiling (the device-truth ceiling
 * 2.625, or the raw device DPR where a surface never carried one) and
 * the device DPR itself — bound by the PIXEL BUDGET. The budget never
 * upscales past the device: on a screen whose CSS area is under the
 * budget at full DPR, the budget scale exceeds the device DPR and the
 * device wins.
 */
export function renderScale(
  cssW: number,
  cssH: number,
  deviceDpr: number,
  ceiling: number = deviceDpr,
): number {
  const dev = Math.max(1, deviceDpr);
  return Math.min(ceiling, dev, budgetScale(cssW, cssH));
}

/**
 * AUTO logic: feed it the rolling-window average frame time. On sustained
 * over-budget frames it drops exactly one rung and returns true — the toast
 * UI (later slice) fires on that true. Manual modes never move; PERFORMANCE
 * is the floor. Never silently degrades twice without a tell: the caller
 * owns the toast, this function just reports the decision.
 */
export function maybeDropRung(avgFrameMs: number): boolean {
  if (getGraphicsMode() !== "auto") return false;
  if (autoRung === "performance") {
    overBudgetStreak = 0;
    return false;
  }
  if (avgFrameMs > FRAME_BUDGET_MS) {
    overBudgetStreak += 1;
    if (overBudgetStreak >= OVER_BUDGET_WINDOWS) {
      autoRung = GRAPHICS_LEVELS[GRAPHICS_LEVELS.indexOf(autoRung) + 1];
      overBudgetStreak = 0;
      cheapStreak = 0; // a fired drop restarts the climb-back count too
      return true;
    }
    return false;
  }
  overBudgetStreak = 0;
  return false;
}

// ---- AUTO climb-back (owner bug, Oct 13 2026) ------------------------------
// The ladder originally only went DOWN: one rough patch (a pinch storm, a
// heavy battle) demoted the session to DPR 1.0 and it STAYED there — the
// zoomed globe at rest was permanently soft ("real blurry, no detail at
// all") because nothing ever stepped the quality back up. The climb-back is
// deliberately harder to earn than the drop (asymmetric hysteresis: 3 bad
// windows drop, RAISE_WINDOWS cheap windows raise) so a borderline device
// settles instead of oscillating, and a raise that proves too expensive is
// simply dropped again by the rule above.

/**
 * CHEAP path thresholds. The telemetry records frame INTERVALS (rAF
 * timestamp deltas), so a loop holding a 60Hz vsync averages ~16.7ms —
 * "cheap" means the device holds its refresh rate with most frames
 * inside the 20ms budget, NOT that frames cost <10ms of work (an
 * earlier 10ms threshold could never fire on a 60Hz screen at all).
 */
export const RAISE_FRAME_MAX_MS = 17;
/** Cheap path: at most this share of window frames may be over budget. */
export const RAISE_OVER_SHARE_MAX = 0.1;
/**
 * REST path thresholds (measured on the QA tablet profile, Oct 13
 * 2026): a coping device at rest shows a vsync MEDIAN (16.7ms) but a
 * hitch-dragged MEAN (~21ms, p95 ≈ 33ms) — a mean-only rule reads it
 * as failing forever. At rest the player is looking, not gesturing, so
 * the bar is "coping at this rung": mean under 26ms and at least 3/4 of
 * frames inside budget, sustained while nobody has touched the screen
 * for RAISE_IDLE_MS.
 */
export const RAISE_REST_AVG_MAX_MS = 26;
/** Rest path: at most this share of window frames may be over budget. */
export const RAISE_REST_SHARE_MAX = 0.25;
/** Rest path: no interaction for at least this long (ms). */
export const RAISE_IDLE_MS = 10_000;
/** Consecutive qualifying windows before AUTO climbs one rung (≈15s at
 *  the telemetry tick's 2.5s cadence). Longer than the 3-window drop, so
 *  a borderline device settles instead of yo-yoing: worst case it
 *  trades one resize every ~25s, never a flap storm. */
export const RAISE_WINDOWS = 6;

let cheapStreak = 0;

/**
 * AUTO climb-back: raises exactly one rung toward CINEMATIC and returns
 * true when a window qualifies via EITHER path — CHEAP (sustained
 * near-vsync frames) or REST (player idle ≥ RAISE_IDLE_MS while the
 * device copes at the current rung). Manual modes never move; CINEMATIC
 * is the ceiling. Any non-qualifying window resets the streak.
 * `overShare` is the window's share of over-budget frames (0..1);
 * `idleMs` is time since the player's last interaction.
 */
export function maybeRaiseRung(avgFrameMs: number, overShare = 0, idleMs = 0): boolean {
  if (getGraphicsMode() !== "auto") return false;
  if (autoRung === "cinematic") {
    cheapStreak = 0;
    return false;
  }
  const cheap = avgFrameMs <= RAISE_FRAME_MAX_MS && overShare <= RAISE_OVER_SHARE_MAX;
  const resting =
    idleMs >= RAISE_IDLE_MS &&
    avgFrameMs <= RAISE_REST_AVG_MAX_MS &&
    overShare <= RAISE_REST_SHARE_MAX;
  if (cheap || resting) {
    cheapStreak += 1;
    if (cheapStreak >= RAISE_WINDOWS) {
      autoRung = GRAPHICS_LEVELS[GRAPHICS_LEVELS.indexOf(autoRung) - 1];
      cheapStreak = 0;
      overBudgetStreak = 0;
      return true;
    }
    return false;
  }
  cheapStreak = 0;
  return false;
}
