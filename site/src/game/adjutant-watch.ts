// adjutant-watch.ts — THE ADJUTANT WATCHES AND OFFERS (owner ruling,
// Nov 13 2026): "The tutorial dude's got to pop up and explain this
// shit. He's there, but he's not in depth enough. He should pop up
// and say 'do you need any help' if you're sitting on a page for too
// long, or if you're just bumbling around. He should just pop in —
// 'hey, what the fuck, what are you doing' — let me show you this."
//
// RETIRED Nov 22 2026 (owner ruling, same man, plainer words): the
// dude "pops up too much asking if you need help but he doesn't
// help you with anything — what's the point." The watch's TRIGGERS
// and its offer component (AdjutantWatch.tsx, deleted) are dead:
// help is summoned, never pushed — see game/help-guide.ts and
// components/tutorial/HelpGuide.tsx. What survives in this module
// is its TRUTH readers (watchRaidTruth and kin): the helm officer's
// director (game/officer-director.ts) reads the same state the same
// way, so his suggestions can never drift from the surface's truth.
// The trigger machine below is kept only as the pinned record the
// tests describe; nothing mounts it.
//
// Dictated minutes after the owner sat on the raid panel mashing Load
// Troops at zero ship capacity while the adjutant said nothing. This
// module is the WATCH: a pure, clock-injected state machine that
// notices struggle and decides an offer is owed. The host component
// (components/tutorial/AdjutantWatch.tsx) feeds it three signals —
// surface changes, taps, and a progress fingerprint of the game
// state — and renders what it decides. This module never touches the
// DOM, React, or the clock: every input carries its own timestamp,
// so the whole machine is unit-pinned in adjutant-watch.test.ts.
//
// THE THREE TRIGGERS (any one fires the offer):
//   · DWELL — on one surface with no completed (state-changing)
//     action for ADJUTANT_DWELL_MS.
//   · FUTILE REPEATS — the same control tapped ADJUTANT_FUTILE_TAPS
//     times with no completed action landing from any of them.
//   · WANDERING — ADJUTANT_WANDER_SURFACES surface changes inside
//     ADJUTANT_WANDER_WINDOW_MS with no completed action.
// A completed action resets the counters for the surface it happened
// on (and the wander trail — a man who just DID something is not
// bumbling). An offer is answered two ways: [Show me] starts the
// walk; [I'm good] (or the ✕, or the walk finishing) snoozes him for
// THAT surface for ADJUTANT_SNOOZE_MS — never a nag loop, and a
// different surface can still call him.
//
// ALL NUMBERS ARE PENCILS — the owner's pen retunes them here, one
// line each, like PROLOGUE_SERVE_ABSENCE_MS before them.

import { raidTroopCapacity, raidTroopCount } from "./raids";
import type { GameState } from "./types";

// ============================================================================
// §1 THE PENCILS
// ============================================================================

/** DWELL: how long a surface may sit unactioned before he offers. */
export const ADJUTANT_DWELL_MS = 45_000;
/** FUTILE: taps on the same control, none of them landing, that
 *  prove a man is mashing a dead button. */
export const ADJUTANT_FUTILE_TAPS = 3;
/** FUTILE WINDOW: the mashing must be recent — three taps across an
 *  hour is a man thinking, not a man stuck. */
export const ADJUTANT_FUTILE_WINDOW_MS = 20_000;
/** WANDER: surface changes inside the window, no action landed. */
export const ADJUTANT_WANDER_SURFACES = 5;
/** WANDER WINDOW: the circling must be tight — five doors in half a
 *  minute is lost; five doors in an hour is touring. */
export const ADJUTANT_WANDER_WINDOW_MS = 30_000;
/** SNOOZE: after an answer (either button, or a finished walk) he
 *  holds his peace on that surface this long. */
export const ADJUTANT_SNOOZE_MS = 10 * 60_000;
/** The host's heartbeat: how often it asks the machine for a verdict. */
export const ADJUTANT_TICK_MS = 1_000;

// ============================================================================
// §2 SHAPES
// ============================================================================

export type WatchTrigger = "dwell" | "futile" | "wander";

/** What the host renders when the machine says an offer is owed. */
export interface WatchOffer {
  surface: string;
  trigger: WatchTrigger;
  /** For a futile offer: the control he kept hitting (diagnostics +
   *  the checkpoint's honesty — the card does not name it). */
  controlKey?: string;
  at: number;
}

/** The raid truth the pattern picker reads — a projection of the
 *  forming raid the host builds from GameState (null = no raid
 *  stands on this surface). Behavioural on purpose: it names what
 *  the player CAN see (assigned ships, loaded counts), never the
 *  panel's internal staging, so the lines stay true whichever load
 *  model the panel ships. */
export interface WatchRaidTruth {
  /** a party is forming (status "preparing") */
  preparing: boolean;
  targetSet: boolean;
  shipsAssigned: number;
  troopsLoaded: number;
  troopCapacity: number;
}

export interface WatchContext {
  surface: string;
  raid: WatchRaidTruth | null;
}

/** The forming raid's truth, projected from GameState — restored
 *  Nov 22 2026 from the retired AdjutantWatch component, which held
 *  the only copy: the director reads the raid through this, so his
 *  raid steps can never drift from the desk's truth. */
export function watchRaidTruth(state: GameState): WatchRaidTruth | null {
  const raids = state.worldMap?.raids ?? [];
  const raid = raids.find((r) => r.status === "preparing");
  if (!raid) return null;
  return {
    preparing: true,
    targetSet: Boolean(raid.targetServerId || raid.targetColonyId),
    shipsAssigned: raid.shipIds.length,
    troopsLoaded: raidTroopCount(raid),
    troopCapacity: raidTroopCapacity(raid),
  };
}

export type WatchPatternId = "raid-no-target" | "raid-no-ships" | "raid-nothing-loaded" | "world-no-target";

/** The known stuck-patterns, in the order they outrank each other.
 *  A pattern is a SPECIFIC observation + a SPECIFIC walk; null means
 *  the generic offer ("want me to show you what everything does
 *  here?"). The raid patterns key off the raid's BEHAVIOUR — loads
 *  returning zero behind an empty fleet — so they survive the
 *  raid-load crew's panel rebuild: whatever the buttons are called,
 *  zero assigned ships still means zero carrying room. */
export function pickWatchPattern(ctx: WatchContext): WatchPatternId | null {
  const raid = ctx.raid;
  if (ctx.surface === "world" && raid?.preparing) {
    if (!raid.targetSet) return "raid-no-target";
    if (raid.shipsAssigned <= 0) return "raid-no-ships";
    if (raid.troopsLoaded <= 0) return "raid-nothing-loaded";
    return null;
  }
  if (ctx.surface === "world" && !raid?.preparing) return "world-no-target";
  return null;
}

/** Which walk a pattern runs. The raid walk covers every raid
 *  pattern (it walks the whole road: target → ships → load →
 *  launch, entering at the step the pattern names); everything else
 *  runs the generic surface tour. */
export function walkForPattern(pattern: WatchPatternId | null): "raid" | "generic" {
  return pattern !== null && pattern.startsWith("raid") ? "raid" : "generic";
}

/** The raid walk's entry step for a pattern — he starts where the
 *  trouble is, not at the top of the road. */
export function raidWalkStartStep(pattern: WatchPatternId | null): number {
  switch (pattern) {
    case "raid-no-target":
      return 0;
    case "raid-no-ships":
      return 1;
    case "raid-nothing-loaded":
      return 2;
    default:
      return 0;
  }
}

// ============================================================================
// §3 THE MACHINE
// ============================================================================

interface SurfaceState {
  /** when the current unactioned stretch began */
  since: number;
  /** controlKey → tap timestamps inside the futile window */
  taps: Map<string, number[]>;
}

export interface AdjutantWatch {
  /** The player arrived on a surface (tab switch, ground entry…). */
  noteSurface(surface: string, now: number): void;
  /** A tap on a control of the current surface. */
  noteTap(controlKey: string, now: number): void;
  /** A completed, state-changing action landed (the host's progress
   *  fingerprint moved). Resets the current surface's counters and
   *  the wander trail. */
  noteProgress(now: number): void;
  /** Ask for a verdict. Returns the offer once (the machine then
   *  stands in "offered" for that surface until resolve()). */
  tick(now: number): WatchOffer | null;
  /** The offer was answered — either button, the ✕, or a finished
   *  walk. Snoozes the surface and re-arms the machine. */
  resolve(surface: string, now: number): void;
  /** The surface the machine currently watches (host diagnostics). */
  currentSurface(): string | null;
}

export function createAdjutantWatch(): AdjutantWatch {
  let surface: string | null = null;
  let per = new Map<string, SurfaceState>();
  /** surface → snoozed until (epoch ms) */
  const snoozedUntil = new Map<string, number>();
  /** surface changes inside the wander window: {surface, at} */
  let wanderTrail: { surface: string; at: number }[] = [];
  /** a surface with an offer standing — tick stays silent until it resolves */
  let offeredSurface: string | null = null;

  const stateFor = (id: string, now: number): SurfaceState => {
    let s = per.get(id);
    if (!s) {
      s = { since: now, taps: new Map() };
      per.set(id, s);
    }
    return s;
  };

  return {
    noteSurface(next: string, now: number) {
      if (next === surface) return;
      surface = next;
      stateFor(next, now);
      wanderTrail = [...wanderTrail.filter((w) => now - w.at <= ADJUTANT_WANDER_WINDOW_MS), { surface: next, at: now }];
    },

    noteTap(controlKey: string, now: number) {
      if (!surface || !controlKey) return;
      const s = stateFor(surface, now);
      const kept = (s.taps.get(controlKey) ?? []).filter((at) => now - at <= ADJUTANT_FUTILE_WINDOW_MS);
      kept.push(now);
      s.taps.set(controlKey, kept);
    },

    noteProgress(now: number) {
      if (surface) {
        const s = stateFor(surface, now);
        s.since = now;
        s.taps.clear();
      }
      wanderTrail = [];
    },

    tick(now: number): WatchOffer | null {
      if (!surface || offeredSurface) return null;
      if (now < (snoozedUntil.get(surface) ?? 0)) return null;
      const s = stateFor(surface, now);

      // FUTILE — outranks dwell: the mashing is the louder signal.
      for (const [controlKey, taps] of s.taps) {
        const live = taps.filter((at) => now - at <= ADJUTANT_FUTILE_WINDOW_MS);
        if (live.length >= ADJUTANT_FUTILE_TAPS) {
          offeredSurface = surface;
          return { surface, trigger: "futile", controlKey, at: now };
        }
      }
      // WANDERING — the trail ends HERE, so the offer stands on the
      // surface he finally stopped at.
      const trail = wanderTrail.filter((w) => now - w.at <= ADJUTANT_WANDER_WINDOW_MS);
      if (trail.length >= ADJUTANT_WANDER_SURFACES) {
        offeredSurface = surface;
        return { surface, trigger: "wander", at: now };
      }
      // DWELL — the quietest signal, checked last.
      if (now - s.since >= ADJUTANT_DWELL_MS) {
        offeredSurface = surface;
        return { surface, trigger: "dwell", at: now };
      }
      return null;
    },

    resolve(doneSurface: string, now: number) {
      snoozedUntil.set(doneSurface, now + ADJUTANT_SNOOZE_MS);
      if (offeredSurface === doneSurface) offeredSurface = null;
      // The answered surface starts a fresh stretch — its counters
      // must not re-fire the instant the snooze lifts.
      const s = per.get(doneSurface);
      if (s) {
        s.since = now;
        s.taps.clear();
      }
      wanderTrail = [];
    },

    currentSurface() {
      return surface;
    },
  };
}

// ============================================================================
// §4 THE LINES — every word the adjutant says through this system,
// named by catalogue key. The English here is the canonical fallback
// (the catalogue byte-mirrors it, the gate pins it); the components
// never carry a literal of their own. {adjutant} is the speaking
// adjutant's name, filled by the host — he signs his own pop-ups.
// ============================================================================

export const ADJUTANT_LINE_FALLBACKS: Readonly<Record<string, string>> = Object.freeze({
  // -- the card's chrome --
  "adjutant.ui.onWatch": "Adjutant · on watch",
  "adjutant.ui.showMe": "Show me",
  "adjutant.ui.imGood": "I'm good",
  "adjutant.ui.done": "Done",
  "adjutant.ui.chip": "A word, Commander?",
  "adjutant.ui.close": "Put him away",
  "adjutant.ui.fold": "Fold his card",

  // -- the openers, two per trigger (his register: blunt, warm,
  //    a little profane in spirit — the owner grades the tone) --
  "adjutant.open.dwell.1": "Hey. You've been standing on this page a while, Commander. Want me to show you what does what here?",
  "adjutant.open.dwell.2": "You've gone quiet on this screen. No shame in it — half this game's doors hide. Want the tour?",
  "adjutant.open.futile.1": "Hey — what are you doing? That button's giving you nothing back. Let me show you what's missing upstream.",
  "adjutant.open.futile.2": "Three taps and it hasn't moved a hair. That's not you, Commander — something it needs isn't there yet. I'll point at it.",
  "adjutant.open.wander.1": "Commander. In, out, in, out — you're circling. Stop a second and let me walk you to what you're hunting.",
  "adjutant.open.wander.2": "Hey — what are you doing, a tour of every door in the colony? Tell you what: I'll show you the road instead.",

  // -- the specific observations (one per known stuck-pattern) --
  "adjutant.obs.raidNoShips": "Look at your raid party: no ships assigned. Ships are the carrying room — no hulls, no room, and that's why every Load is coming back zero on you.",
  "adjutant.obs.raidNoTarget": "Your raid party has no target, Commander. A raid is a name before it's a fleet — until somebody's picked, there's nothing to load for.",
  "adjutant.obs.raidNothingLoaded": "Ships stand assigned, but the fleet's empty — nothing loaded. An empty fleet raids nothing; load her before you think about the jump.",
  "adjutant.obs.worldNoTarget": "You've been over these colonies a while with no target picked. The raid starts with a name: a colony card, then Raid on its card. That's the whole first step.",

  // -- THE SHOW-ME WALKS. Chunked short lines by construction (each
  //    entry is one idea — the card pages them with the big red
  //    Continue, framework's splitSpeech enforces the cap anyway) --
  "adjutant.walk.raid.target": "First: the target. A raid is a name before it's a fleet — tap a colony on this desk, then tap Raid on its card. That puts the name on your party.",
  "adjutant.walk.raid.ships": "Second: ships. Hulls are carrying room — troops, supplies, the loot space coming home. Tap a ship and she's assigned on the spot — tap her again and she stands down. Watch the assigned count climb off zero.",
  "adjutant.walk.raid.load": "Third: load. Type the count, tap Load Troops, and read the loaded line — that number is the truth. Zero room means zero loaded, every time. Supplies ride the same way, just below.",
  "adjutant.walk.raid.launch": "Last: the launch. Launch only when the loaded count says you're carrying something worth the jump. Target, ships, load, launch — that's the whole road, Commander.",
  "adjutant.walk.generic.overview": "Quick tour, then — where you stand. This screen is one room of your colony, and the bar at the bottom is your legs: every other room is one tap away, never a maze.",
  "adjutant.walk.generic.nav": "These doors at the bottom are the whole map of the place: Cradle is home, World is the map and the war desk, the rest are your halls. Two taps puts you anywhere.",
  "adjutant.walk.generic.settings": "And Settings — up top — is yours to bend: text size, window look, sound, all of it. If a screen ever fights your hands, the fix usually lives in there.",
  "adjutant.walk.generic.close": "That's the lay of it. I'll keep watch — if a screen starts eating your time again, you'll hear from me. Back to it, Commander.",

  // -- the Settings doors (his off switch lives beside the
  //    Prologue's, in the sheet's own key family) --
  "settings.adjutant": "Your helm officer",
  "settings.adjutantSub": "He stands in every room and knows the game cold. Tap his face when you can't find something — he takes you straight to it. He speaks when work finishes, and he always knows your next step.",
  "settings.adjutantPopups": "Helm officer in the rooms",
  "settings.adjutantPopupsSub": "On: he stands in every room — quiet, tappable, speaking the news and keeping your course. Off: he does not stand in the rooms at all. He never pops up to ask if you need help, either way.",
});

/** Every key the watch speaks — the i18n gate derives its audit from
 *  this table, so a key the code asks for can never drift out of the
 *  catalogues silently. */
export const ADJUTANT_I18N_KEYS: readonly string[] = Object.freeze(Object.keys(ADJUTANT_LINE_FALLBACKS));

/** The opener keys for a trigger, in order. The host picks one
 *  deterministically per offer (see AdjutantWatch) so a re-render
 *  never reshuffles his words mid-stand. */
export function openerKeys(trigger: WatchTrigger): readonly string[] {
  return [`adjutant.open.${trigger}.1`, `adjutant.open.${trigger}.2`];
}

/** Pattern → its specific-observation key (null = no observation;
 *  the opener carries the card alone). */
export function observationKey(pattern: WatchPatternId | null): string | null {
  switch (pattern) {
    case "raid-no-ships":
      return "adjutant.obs.raidNoShips";
    case "raid-no-target":
      return "adjutant.obs.raidNoTarget";
    case "raid-nothing-loaded":
      return "adjutant.obs.raidNothingLoaded";
    case "world-no-target":
      return "adjutant.obs.worldNoTarget";
    default:
      return null;
  }
}

/** One step of a show-me walk: the line, the real control he points
 *  at (a selector the host resolves + rings), and the state truth
 *  that completes the step early when the player just DOES it (the
 *  tutorial's event-step spirit — doing beats paging). */
export interface WatchWalkStep {
  speechKey: string;
  /** key into the host's selector table */
  point?: "colony-cards" | "ship-picker" | "assign-ships" | "load-troops" | "launch" | "bottom-nav" | "settings-door";
  /** completes when this raid truth first holds */
  doneWhen?: "target" | "ships" | "loaded";
}

export const RAID_WALK: readonly WatchWalkStep[] = Object.freeze([
  { speechKey: "adjutant.walk.raid.target", point: "colony-cards", doneWhen: "target" },
  { speechKey: "adjutant.walk.raid.ships", point: "ship-picker", doneWhen: "ships" },
  { speechKey: "adjutant.walk.raid.load", point: "load-troops", doneWhen: "loaded" },
  { speechKey: "adjutant.walk.raid.launch", point: "launch" },
]);

export const GENERIC_WALK: readonly WatchWalkStep[] = Object.freeze([
  { speechKey: "adjutant.walk.generic.overview" },
  { speechKey: "adjutant.walk.generic.nav", point: "bottom-nav" },
  { speechKey: "adjutant.walk.generic.settings", point: "settings-door" },
  { speechKey: "adjutant.walk.generic.close" },
]);
