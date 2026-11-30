// ============================================================================
// THE TACTICS TRIAL — Proving Ground (owner, Nov 29 2026: "run it on
// the proving grounds and look at it — run it up and build it").
//
// The trial answers one question with the game's OWN ground sim:
// given the SAME squad, the SAME adversary, and the SAME ground,
// what does each of the four tactics actually buy? The player picks
// ONE squad (kind + the troop level he sets himself) and ONE
// adversary setup; the trial runs the same skirmish four times —
// once per tactic — stepping the real coordinator pair (stepFight +
// stepParty, the same steps GroundView runs) and reads a comparison
// ledger off the bodies: damage dealt · damage taken · survivors ·
// time to finish · ground held or given.
//
// THE RECORDED PROVING GROUND DESIGN (Nov 24 2026) governs: SELECT
// a squad, don't lay one out · the player sets troop level himself ·
// quick runs · manual AND automatic adversary · reports as you run
// it, with suggestions · NO XP from bloodless practice — this module
// is pure: it builds its own party and fight, spends nothing, keeps
// nothing, and writes to no store. The lesson is the only loot.
//
// THE SETUP, honestly: the squad starts on its line with the
// commander observing from a post behind it (his place in the
// follow formation is in front of them — here he stands back so the
// fight is the squad's). His post is shielded (heroHp01 topped up
// every frame): the commander is the trial's official, not a
// combatant — his own rifle never fires (hero fire is a view verb,
// not stepFight's), and fire that lands on his post is not counted:
// the ledger counts the squad and the adversary only. AUTOMATIC
// adversary = the Chorus patrol exactly as createFight fields it,
// advancing on the commander's post. MANUAL adversary = the
// player's own pick (kind × count × level), dug in on its line —
// it holds and shoots. Both run all four tactics on the same seed.
// ============================================================================
import type { GroundScene } from "./ground-model";
import { createFight, stepFight, type FightState } from "./ground-fight";
import {
  createParty, stepParty, giveOrder, setSquadTactic, memberPos, squadAlive,
  TACTIC_IDS, TACTIC_READ, type PartyState, type Tactic,
} from "./ground-party";
import type { TroopType } from "../war/troops";

export interface TrialAdversary {
  mode: "automatic" | "manual";
  /** Manual only: the adversary's troop kind. */
  kind: TroopType;
  /** Manual only: how many stand on the line (1–5, the patrol's size). */
  count: number;
  /** The adversary's troop level (tier 1–4). */
  tier: number;
}

export interface TrialSetup {
  squadKind: TroopType;
  /** The troop level the player sets himself (tier 1–4). */
  squadTier: number;
  adversary: TrialAdversary;
  /** The ground's seed — the same for all four runs, by law. */
  seedKey: string;
}

export interface TrialRun {
  tactic: Tactic;
  /** Adversary strength destroyed, in bodies-worth (3.0 = three full bodies). */
  damageDealt: number;
  /** Adversaries down at the end. */
  adversaryDown: number;
  adversaryCount: number;
  /** Squad strength lost, in bodies-worth (of 3). */
  damageTaken: number;
  /** Squad members standing at the end. */
  survivors: number;
  /** Sim seconds the run took (the cap when it ran the clock). */
  timeS: number;
  /** True when the run resolved (adversary wiped or squad wiped). */
  finished: boolean;
  /** Who held the field at the end: "squad" (adversary wiped),
   *  "adversary" (squad wiped), or "neither" (the clock ran out). */
  outcome: "squad" | "adversary" | "neither";
  /** Net meters the squad closed toward the adversary's start
   *  line — positive: ground taken; negative: ground given. */
  groundM: number;
  shotsFired: number;
  /** The run's replay trace: sampled body positions (see TrialTrace). */
  trace: TrialTrace;
}

/** Replay frames for the trial surface: every sample lists the
 *  squad's member positions then the adversary's, each with its
 *  alive flag — enough for a top-down range replay, nothing more. */
export interface TrialTrace {
  sampleS: number;
  frames: { x: number; z: number; alive: boolean }[][];
}

/** The trial ground: one flat range, no concrete — the same ground
 *  for every run, so the tactic is the only variable. */
export const TRIAL_SCENE: GroundScene = {
  boxes: [],
  spawn: { x: 0, z: 100, yaw: Math.PI, pitch: 0 },
  door: { x: 0, z: 125 },
  bunkerCount: 0,
  turretCount: 0,
  rockCount: 0,
  demo: true,
};

/** The commander's observation post — behind the squad's line. */
export const TRIAL_HERO = { x: 0, z: 128, yaw: Math.PI, pitch: 0 };
/** Where the squad takes the ground. */
export const TRIAL_SQUAD_START = { x: 0, z: 110 };
/** The manual adversary's line (the automatic patrol takes the
 *  ground createFight gives it). */
export const TRIAL_ADVERSARY_LINE_Z = 48;

/** A run's clock cap (sim seconds). The recorded design says quick
 *  runs — a skirmish that hasn't resolved in three minutes has made
 *  its point, and the ledger reads "ran the clock". */
export const TRIAL_CAP_S = 180;

const TRIAL_DT = 0.05;
const TRACE_EVERY = 4; // 0.2 s samples

function clampTier(t: number): number { return Math.max(1, Math.min(4, Math.round(t) || 1)); }

function buildRun(setup: TrialSetup, tactic: Tactic): { p: PartyState; f: FightState } {
  const scene = TRIAL_SCENE;
  const f = createFight(scene, setup.seedKey);
  if (setup.adversary.mode === "manual") {
    const count = Math.max(1, Math.min(f.members.length, Math.round(setup.adversary.count) || 1));
    f.members = f.members.slice(0, count); // the rest never take the ground — they are not kills
    f.members.forEach((m, i) => {
      m.kind = setup.adversary.kind;
      m.tier = clampTier(setup.adversary.tier);
      m.state = "hold"; // dug in on its line — it holds and shoots
      m.x = (i - (count - 1) / 2) * 7;
      m.z = TRIAL_ADVERSARY_LINE_Z;
    });
  } else {
    for (const m of f.members) m.tier = clampTier(setup.adversary.tier);
  }
  const p = createParty(scene);
  const sq = p.squads[0];
  p.squads = [sq]; // ONE squad takes the trial — the design's word
  sq.kind = setup.squadKind;
  sq.tier = clampTier(setup.squadTier);
  sq.x = TRIAL_SQUAD_START.x; sq.z = TRIAL_SQUAD_START.z;
  setSquadTactic(p, sq.n, tactic);
  giveOrder(p, scene, f, sq.n, "engage");
  return { p, f };
}

function centroid(members: { x: number; z: number }[]): { x: number; z: number } {
  const n = Math.max(1, members.length);
  return {
    x: members.reduce((a, m) => a + m.x, 0) / n,
    z: members.reduce((a, m) => a + m.z, 0) / n,
  };
}

/** Run ONE tactic's skirmish. Pure: fresh party, fresh fight, no
 *  shared state with any other run or with the live game. */
export function runTrialRun(setup: TrialSetup, tactic: Tactic): TrialRun {
  const scene = TRIAL_SCENE;
  const { p, f } = buildRun(setup, tactic);
  const sq = p.squads[0];
  const advStart = centroid(f.members.filter((m) => m.state !== "dead"));
  const sqStart = { x: sq.x, z: sq.z };
  // The ground axis: from the squad's start toward the adversary's
  // start. Ground is measured on the SQUAD's own displacement along
  // it — the adversary's advance never counts as the squad's ground.
  const axisLen = Math.hypot(advStart.x - sqStart.x, advStart.z - sqStart.z) || 1;
  const axis = { x: (advStart.x - sqStart.x) / axisLen, z: (advStart.z - sqStart.z) / axisLen };
  const advCount = f.members.filter((m) => m.state !== "dead").length;
  const frames: TrialTrace["frames"] = [];
  let t = 0;
  let outcome: TrialRun["outcome"] = "neither";
  const sample = () => {
    const bodies: { x: number; z: number; alive: boolean }[] = [];
    for (let mi = 0; mi < sq.members.length; mi++) {
      const pos = memberPos(sq, mi);
      bodies.push({ x: pos.x, z: pos.z, alive: sq.members[mi].hp01 > 0 });
    }
    for (const m of f.members) bodies.push({ x: m.x, z: m.z, alive: m.state !== "dead" });
    frames.push(bodies);
  };
  sample();
  let step = 0;
  while (t < TRIAL_CAP_S) {
    f.heroHp01 = 1; // the observing commander is shielded (see header)
    stepFight(f, TRIAL_DT, TRIAL_HERO, scene.boxes);
    stepParty(p, TRIAL_DT, TRIAL_HERO, scene, f);
    t += TRIAL_DT;
    step++;
    if (step % TRACE_EVERY === 0) sample();
    if (f.phase === "won") { outcome = "squad"; break; }
    if (squadAlive(sq) === 0) { outcome = "adversary"; break; }
  }
  sample();
  const groundM = (sq.x - sqStart.x) * axis.x + (sq.z - sqStart.z) * axis.z;
  return {
    tactic,
    damageDealt: f.members.reduce((a, m) => a + (1 - Math.max(0, m.hp01)), 0),
    adversaryDown: f.members.filter((m) => m.state === "dead").length,
    adversaryCount: advCount,
    damageTaken: sq.members.reduce((a, m) => a + (1 - Math.max(0, m.hp01)), 0),
    survivors: squadAlive(sq),
    timeS: Math.round(t * 10) / 10,
    finished: outcome !== "neither",
    outcome,
    groundM: Math.round(groundM * 10) / 10,
    shotsFired: sq.shotsFired,
    trace: { sampleS: TRIAL_DT * TRACE_EVERY, frames },
  };
}

/** Run the whole trial: the same setup under all four tactics. */
export function runTacticsTrial(setup: TrialSetup): TrialRun[] {
  return TACTIC_IDS.map((tactic) => runTrialRun(setup, tactic));
}

/** The report's suggestions, read off the ledger in plain words —
 *  the best and the cost, named from the numbers, never invented. */
export function trialSuggestions(runs: TrialRun[]): string[] {
  const out: string[] = [];
  if (runs.length === 0) return out;
  const name = (r: TrialRun) => TACTIC_READ[r.tactic].name;
  const won = runs.filter((r) => r.outcome === "squad");
  if (won.length > 0) {
    const fastest = won.reduce((a, b) => (b.timeS < a.timeS ? b : a));
    out.push(`${name(fastest)} finished the fight fastest (${fastest.timeS} s) — that is the kill-pressure pick.`);
    const cheapest = won.reduce((a, b) => (b.damageTaken < a.damageTaken ? b : a));
    if (cheapest !== fastest) {
      out.push(`${name(cheapest)} won it cheapest — ${cheapest.survivors} of 3 still standing, ${cheapest.damageTaken.toFixed(1)} bodies-worth taken.`);
    }
  } else {
    out.push("No posture won this fight outright — the adversary setup outmatches the squad at this level. Drop the adversary a level, or raise the squad's, and run it again.");
  }
  const toughest = runs.reduce((a, b) => (b.damageTaken < a.damageTaken ? b : a));
  const softest = runs.reduce((a, b) => (b.damageTaken > a.damageTaken ? b : a));
  if (toughest !== softest) { // a real spread — an all-wiped tie names no pick
    out.push(`${name(toughest)} took the least damage of the four (${toughest.damageTaken.toFixed(1)} of 3) — the survival pick.`);
  }
  const mostGround = runs.reduce((a, b) => (b.groundM > a.groundM ? b : a));
  const leastGround = runs.reduce((a, b) => (b.groundM < a.groundM ? b : a));
  if (mostGround !== leastGround) {
    out.push(`Ground: ${name(mostGround)} took ${mostGround.groundM.toFixed(0)} m; ${name(leastGround)} ${leastGround.groundM < 0 ? `gave ${Math.abs(leastGround.groundM).toFixed(0)} m` : `took only ${leastGround.groundM.toFixed(0)} m`} — ground is a trade, not a score.`);
  }
  return out;
}
