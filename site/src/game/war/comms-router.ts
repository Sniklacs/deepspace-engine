// comms-router.ts — THE QUESTION-BACK COMMS ROUTER (owner doctrine,
// Nov 11–12 2026: "COMMS MECHANICS — LISTEN, RESPOND, QUESTION BACK").
//
// THE DOCTRINE, in the owner's words: comms reach EVERY squad and
// everything, from every place the player stands. Comms must LISTEN
// and must RESPOND — no silent ears. An order that doesn't fit where
// the commander stands gets a QUESTION BACK, in the unit's voice
// ("Sir — you are not on the field right now. Are you sure you want
// me to move?"); if he says YES, it executes — the question is a
// check, not a refusal. Names must DIFFERENTIATE across simultaneous
// battles (three battles = three "Squad Ones" — comms must know
// which battle's squad, or ask). The Arena is completely separate
// wiring and never appears here.
//
// WHERE THIS SITS: after hearing, before judging. A line is heard by
// the ONE door (command-book.ts parseCommandLine — personal book >
// standard list > community floor; that precedence is untouched) and
// the parsed orders land here. This module decides WHERE the orders
// belong and WHETHER a question stands in the way; the actual judging
// still happens in the target scene's own doors (issueOrder /
// judgeMoveOrder in scene-orders.ts) — a routed order is never a
// backdoor around a refusal.
//
// WHAT A "LIVE BATTLE" IS HERE: a battle on the war map — an active,
// non-arena record in state.battles. Its roster is derived through
// the SAME deterministic build the battle scene itself uses
// (sceneFromBattle + buildSquads), so the router's Squad One is the
// scene's Squad One, by construction. The guided/training battle and
// the Arena never enter this list: the guided scene is not a war-map
// battle at all, and arena bouts carry `battle.arena` and are
// filtered out — their wiring stays theirs.
//
// THE HONEST SEAM (named, not hidden): a war battle's SCENE — the
// sim a squad order executes in — exists only while its BattleScene
// stands mounted. Off-view, the battle itself runs on the server's
// engine (troops, casualties, decision windows), but there is no
// scene to judge a squad order against. So a routed order whose
// field is not open is NOT faked: it is recorded as a STANDING ORDER
// for that battle (comms-router-store.ts) and lands through the
// scene's own judged doors the moment the player steps onto that
// field, with the receipts saying exactly that. The receipt at order
// time says the same thing in plain words.
//
// Pure module: no DOM, no store, no clock of its own (callers hand
// `now` in). The session machinery (the one standing question, the
// standing orders, the scene dispatchers) lives in
// comms-router-store.ts; the surfaces live in the components.

import type { GameState } from "../types";
import type { Battle } from "./war-types";
import { sceneFromBattle, VECTOR_PLAYER } from "./battle-scene-model";
import { buildSquads, isDrivable, vecShort } from "./scene-orders";
import { squadIdForVector, SQUAD_VECTORS } from "./squads";
import {
  normalizeVoiceText,
  type VoiceOrder,
  type VoiceSquadRef,
} from "./voice-command";
import { translate } from "../i18n/translate";

// ---------------------------------------------------------------------------
// THE LIVE-BATTLE DIRECTORY — every battle comms can route to, with the
// roster its scene will field.
// ---------------------------------------------------------------------------

export interface LiveBattleRef {
  battleId: string;
  /** The battleground's name — how the question names the place. */
  place: string;
  attackerName: string;
  defenderName: string;
  /** The player's drivable squads on that field (the scene's roster). */
  squads: VoiceSquadRef[];
}

/** The battles comms may route to: active war-map battles, arena
 *  EXCLUDED (separate wiring, owner's law), oldest first — the same
 *  list rule the Battles window uses. */
export function buildRoutableBattles(state: GameState): LiveBattleRef[] {
  return (state.battles ?? [])
    .filter((b: Battle) => b.status === "active" && !b.arena)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((b) => ({
      battleId: b.id,
      place: b.zoneName || b.zoneId,
      attackerName: b.attacker.colonyName,
      defenderName: b.defender.colonyName,
      squads: buildSquads(sceneFromBattle(b).units)
        .filter(isDrivable)
        .map((s) => ({ id: s.id, name: s.name })),
    }));
}

/** The reference roster the desk parses a line against when it must:
 *  the standing five-squad layout under its default names — the same
 *  names sceneFromBattle's fields carry. Used ONLY as the ear's
 *  reference (which squads a line addresses); it invents no battle —
 *  routing still answers "no field" when no live battle stands. */
export function referenceRoster(): VoiceSquadRef[] {
  return SQUAD_VECTORS.map((v) => ({
    id: squadIdForVector(v),
    name: `Squad ${VECTOR_PLAYER[v] + 1} — ${vecShort(v)}`,
  }));
}

/** The roster a desk line is parsed against: a live battle's own
 *  roster when one stands (every war battle fields the same ids and,
 *  through the deterministic build, the same default names), else the
 *  reference roster so a line can still be HEARD — and then honestly
 *  answered "no field" — with no battle standing. */
export function deskParseRoster(battles: LiveBattleRef[]): VoiceSquadRef[] {
  return battles.length > 0 ? battles[0].squads : referenceRoster();
}

// ---------------------------------------------------------------------------
// ORDERS — which kinds move a squad, which are posture.
// ---------------------------------------------------------------------------

/** Movement / re-vector order kinds: the squad's feet or facing
 *  change. An order of one of these kinds, given for a field the
 *  commander is NOT standing on, earns the question-back check. */
export const MOVEMENT_ORDER_KINDS: ReadonlySet<string> = new Set([
  "move",
  "fallback",
  "advanceFire",
  "charge",
  "cover",
  "follow",
]);

/** The squad-addressed orders in a parse (helm / commands /
 *  reinforcements / siegeUnavailable are not squad orders and never
 *  route — they keep their standing doors). */
export function squadOrdersOf(orders: readonly VoiceOrder[]): VoiceOrder[] {
  return orders.filter((o) => "squadId" in o && o.kind !== "siegeUnavailable");
}

/** Does this order set need the off-field question-back check? Any
 *  movement-kind order in it does; pure posture (hold position,
 *  weapons free, return fire) routes without it — posture is the
 *  unit's own stance, not a re-vector. */
export function ordersNeedConfirm(orders: readonly VoiceOrder[]): boolean {
  return orders.some((o) => MOVEMENT_ORDER_KINDS.has(o.kind));
}

// ---------------------------------------------------------------------------
// THE PENDING QUESTION — one at a time, three kinds. The confirm and
// choice kinds are this build's; the free kind is the RALLY RIDE-ON:
// the rally runner (a parallel build) asks back for missing pieces
// ("How much time?") through this same machinery — a question with a
// free-text/number answer slot, delivered to whoever registered for
// the slot. No rally logic lives here; only the question's shape.
// ---------------------------------------------------------------------------

/** A parsed order set held behind a question, exactly as heard. On
 *  resolution it re-enters the target scene's judged doors verbatim —
 *  never edited, never forced. */
export interface HeldOrder {
  rawText: string;
  orders: VoiceOrder[];
  collective?: boolean;
}

export type PendingQuestion =
  /** "Sir — are you sure?" — a movement order for a field the
   *  commander is not standing on. Yes executes through the judged
   *  door; no (or the TTL lapsing) drops it with a plain receipt. */
  | {
      id: string;
      kind: "confirm";
      /** Who asks — the addressed squad's name (the Adjutant for a
       *  collective order, whose squads share one voice at the desk). */
      speaker: string;
      battleId: string;
      place: string;
      held: HeldOrder;
      askedAt: number;
    }
  /** "Which battle's Squad One?" — the addressed squad answers in
   *  more than one live battle. The pick routes the order. When the
   *  held order is a movement order given from off-field, the pick
   *  IS the confirmation (the question names the move and both
   *  fields; choosing one is the deliberate act) — `confirmOnPick`
   *  records that the confirm check folded into this question, so
   *  no second question follows the pick. */
  | {
      id: string;
      kind: "choice";
      speaker: string;
      held: HeldOrder;
      choices: { battleId: string; place: string }[];
      confirmOnPick: boolean;
      askedAt: number;
    }
  /** A free-answer question for a future caller (the rally runner):
   *  a prompt, a slot name the answer is delivered under, and an
   *  opaque payload the caller handed in with the question. */
  | {
      id: string;
      kind: "free";
      speaker: string;
      /** The prompt line, already rendered in the player's language
       *  by the caller (the caller owns its words). */
      promptText: string;
      slot: string;
      payload?: unknown;
      askedAt: number;
    };

/** How long a question stands before silence drops it — PENCIL
 *  (owner's number to tune): long enough to read two place names and
 *  answer, short enough that a stale "yes" can never land on a
 *  forgotten order. */
export const QUESTION_TTL_MS = 30_000;

/** The Adjutant's name — the voice that asks when no single unit
 *  fits (a collective order's question, a question with no squad). */
export const ADJUTANT_SPEAKER = "Vaskar";

// ---------------------------------------------------------------------------
// ROUTING — the decision. Pure: parsed orders + the directory + where
// the commander stands → dispatch target, a question, or no field.
// ---------------------------------------------------------------------------

export type RouteOutcome =
  /** Exactly one field hears it and no check stands in the way (or
   *  the commander is standing on that field). The host executes:
   *  through the mounted scene's doors when one stands for the
   *  battle, else as a standing order for it. */
  | { type: "target"; battleId: string }
  /** A question stands between the commander and execution. */
  | { type: "ask"; question: PendingQuestion }
  /** No live battle hears this order set (no candidates — including
   *  the no-battle-standing case), or it carries no squad orders at
   *  all. `heard` distinguishes a parsed order with no field (the
   *  router answers it plainly) from business that was never the
   *  router's. */
  | { type: "none"; heard: boolean };

/** Which live battles can hear this order set: a battle hears it when
 *  every addressed squad stands on its field. A collective order
 *  (orders for every squad) is heard by every battle that fields the
 *  full set — in practice, every live battle. */
export function candidateBattlesFor(
  orders: readonly VoiceOrder[],
  battles: readonly LiveBattleRef[],
): LiveBattleRef[] {
  const addressed = new Set(squadOrdersOf(orders).map((o) => (o as { squadId: string }).squadId));
  if (addressed.size === 0) return [];
  return battles.filter((b) => {
    const ids = new Set(b.squads.map((s) => s.id));
    for (const id of addressed) if (!ids.has(id)) return false;
    return true;
  });
}

let questionSeq = 0;
function nextQuestionId(): string {
  questionSeq += 1;
  return `rq-${Date.now().toString(36)}-${questionSeq}`;
}

/** The squad label a question speaks: the addressed squad's name, or
 *  the collective label when the order addressed every squad. */
function addressedLabel(held: HeldOrder, lang: string): string {
  if (held.collective) return translate(lang, "router.allSquads", "All squads");
  const first = squadOrdersOf(held.orders)[0];
  return first && "squadName" in first ? first.squadName : translate(lang, "router.allSquads", "All squads");
}

export interface RouteArgs {
  orders: readonly VoiceOrder[];
  collective?: boolean;
  rawText: string;
  battles: readonly LiveBattleRef[];
  /** The battle whose field the commander is standing on (his open
   *  battle view), or null at the desk / on the ground. */
  viewingBattleId: string | null;
  /** A battle explicitly named in the line ("…at Muster Flats") —
   *  resolved by extractBattleQualifier before the parse. Naming a
   *  battle outranks standing in one. */
  qualifiedBattleId?: string | null;
  /** The player's adjutant's name — the voice that asks collective
   *  questions (per-race postings, Nov 12 2026). Absent = the original
   *  adjutant, Vaskar. */
  adjutantName?: string;
  lang: string;
  now: number;
}

export function routeParsedOrders(args: RouteArgs): RouteOutcome {
  const adjutantSpeaker = args.adjutantName ?? ADJUTANT_SPEAKER;
  const squadOrders = squadOrdersOf(args.orders);
  if (squadOrders.length === 0) return { type: "none", heard: false };
  const held: HeldOrder = {
    rawText: args.rawText,
    orders: [...args.orders],
    collective: args.collective,
  };
  const needConfirm = ordersNeedConfirm(squadOrders);

  // An explicitly named battle: the commander's words outrank his
  // feet. Off that field (he is not standing on it — including when
  // he stands on a DIFFERENT field), a movement order earns its
  // question; posture routes straight there.
  if (args.qualifiedBattleId) {
    const named = args.battles.find((b) => b.battleId === args.qualifiedBattleId);
    if (named) {
      if (args.viewingBattleId === named.battleId) {
        return { type: "target", battleId: named.battleId };
      }
      if (needConfirm) {
        return {
          type: "ask",
          question: {
            id: nextQuestionId(),
            kind: "confirm",
            speaker: held.collective ? adjutantSpeaker : addressedLabel(held, args.lang),
            battleId: named.battleId,
            place: named.place,
            held,
            askedAt: args.now,
          },
        };
      }
      return { type: "target", battleId: named.battleId };
    }
    // The named battle is not standing (resolved while he spoke) —
    // fall through to the standing candidates rather than guess.
  }

  const candidates = candidateBattlesFor(squadOrders, args.battles);
  if (candidates.length === 0) return { type: "none", heard: true };

  // Standing on a field that hears it: context wins, no question —
  // the order is for the battle under his feet.
  if (args.viewingBattleId) {
    const mine = candidates.find((b) => b.battleId === args.viewingBattleId);
    if (mine) return { type: "target", battleId: mine.battleId };
  }

  if (candidates.length > 1) {
    // DIFFERENTIATION: never guess between fields. The addressed
    // unit asks — or the Adjutant, for a collective order no single
    // unit speaks for.
    return {
      type: "ask",
      question: {
        id: nextQuestionId(),
        kind: "choice",
        speaker: held.collective ? adjutantSpeaker : addressedLabel(held, args.lang),
        held,
        choices: candidates.map((b) => ({ battleId: b.battleId, place: b.place })),
        confirmOnPick: needConfirm,
        askedAt: args.now,
      },
    };
  }

  const only = candidates[0];
  // One field hears it, and he is not standing on it: a movement
  // order earns the question-back check before it executes.
  if (needConfirm && args.viewingBattleId !== only.battleId) {
    return {
      type: "ask",
      question: {
        id: nextQuestionId(),
        kind: "confirm",
        speaker: held.collective ? adjutantSpeaker : addressedLabel(held, args.lang),
        battleId: only.battleId,
        place: only.place,
        held,
        askedAt: args.now,
      },
    };
  }
  return { type: "target", battleId: only.battleId };
}

// ---------------------------------------------------------------------------
// PLACE QUALIFIERS — "Squad One at Muster Flats, advance": a live
// battle named in the line. The name is stripped before the parse so
// the squad grammar hears a clean order; the router routes by it.
// ---------------------------------------------------------------------------

export function extractBattleQualifier(
  rawText: string,
  battles: readonly LiveBattleRef[],
): { battleId: string; place: string; strippedText: string } | null {
  const norm = normalizeVoiceText(rawText ?? "");
  if (!norm) return null;
  const lineToks = norm.split(" ");
  let best: { battleId: string; place: string; start: number; len: number } | null = null;
  for (const b of battles) {
    const placeToks = normalizeVoiceText(b.place).split(" ").filter(Boolean);
    if (placeToks.length === 0 || placeToks.length >= lineToks.length) continue;
    for (let i = 0; i + placeToks.length <= lineToks.length; i++) {
      let ok = true;
      for (let k = 0; k < placeToks.length; k++) {
        if (lineToks[i + k] !== placeToks[k]) {
          ok = false;
          break;
        }
      }
      if (ok && (!best || placeToks.length > best.len)) {
        best = { battleId: b.battleId, place: b.place, start: i, len: placeToks.length };
      }
    }
  }
  if (!best) return null;
  const rest = [...lineToks.slice(0, best.start), ...lineToks.slice(best.start + best.len)];
  // A qualifier that eats the whole order names nothing actionable.
  if (rest.length === 0) return null;
  return { battleId: best.battleId, place: best.place, strippedText: rest.join(" ") };
}

// ---------------------------------------------------------------------------
// ANSWERS — the same ear hears the reply. Judged against the comms
// grammar's own word sets (comms.kw.affirm / deny / yes / no, every
// shipped language), exactly as the channel's CALL AND VERIFY judges
// its clarifications: a denial anywhere kills first, then an
// affirmation confirms. A line that matches nothing returns null —
// the question STANDS and the line is other business (the host
// processes it normally); only a new question or the TTL ends it.
// ---------------------------------------------------------------------------

export type QuestionAnswer =
  | { type: "yes" }
  | { type: "no" }
  | { type: "choice"; battleId: string }
  | { type: "free"; text: string }
  | { type: "dismiss" };

function phraseLists(lang: string, key: string): string[][] {
  const raw = translate(lang, key);
  if (!raw || raw === key) return [];
  return raw
    .split("|")
    .map((p) => normalizeVoiceText(p).split(" ").filter(Boolean))
    .filter((t) => t.length > 0);
}

function containsPhrase(tokens: string[], phrases: string[][]): boolean {
  for (const phrase of phrases) {
    if (phrase.length === 0 || phrase.length > tokens.length) continue;
    for (let i = 0; i + phrase.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < phrase.length; k++) {
        if (tokens[i + k] !== phrase[k]) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

function isDeny(tokens: string[], lang: string): boolean {
  return (
    containsPhrase(tokens, phraseLists(lang, "comms.kw.deny")) ||
    containsPhrase(tokens, phraseLists(lang, "comms.kw.no"))
  );
}

function isAffirm(tokens: string[], lang: string): boolean {
  return (
    containsPhrase(tokens, phraseLists(lang, "comms.kw.affirm")) ||
    containsPhrase(tokens, phraseLists(lang, "comms.kw.yes"))
  );
}

/** Match one line against the standing question. Null = not an
 *  answer to this question (the question stands; the line is other
 *  business). */
export function matchQuestionAnswer(
  q: PendingQuestion,
  rawText: string,
  lang: string,
): QuestionAnswer | null {
  const norm = normalizeVoiceText(rawText ?? "");
  if (!norm) return null;
  const tokens = norm.split(" ");
  switch (q.kind) {
    case "confirm": {
      if (isDeny(tokens, lang)) return { type: "no" };
      if (isAffirm(tokens, lang)) return { type: "yes" };
      return null;
    }
    case "choice": {
      if (isDeny(tokens, lang)) return { type: "no" };
      const matched: string[] = [];
      for (const c of q.choices) {
        const placeToks = normalizeVoiceText(c.place).split(" ").filter(Boolean);
        if (placeToks.length === 0) continue;
        // The full place name, spoken.
        if (containsPhrase(tokens, [placeToks])) {
          matched.push(c.battleId);
          continue;
        }
        // A distinctive word of the place (in no other candidate's
        // name) also answers — "the pass", not its full title.
        const others = new Set(
          q.choices
            .filter((o) => o.battleId !== c.battleId)
            .flatMap((o) => normalizeVoiceText(o.place).split(" ")),
        );
        const distinctive = placeToks.filter((t) => t.length >= 3 && !others.has(t));
        if (distinctive.some((t) => tokens.includes(t))) matched.push(c.battleId);
      }
      const unique = [...new Set(matched)];
      return unique.length === 1 ? { type: "choice", battleId: unique[0] } : null;
    }
    case "free": {
      if (isDeny(tokens, lang)) return { type: "dismiss" };
      return { type: "free", text: (rawText ?? "").trim() };
    }
  }
}

// ---------------------------------------------------------------------------
// THE QUESTION'S WORDS — rendered at post time, in the player's
// language, in the asking unit's voice. The confirm line is the
// owner's canonical sentence, per movement kind.
// ---------------------------------------------------------------------------

const CONFIRM_KEYS: Record<string, string> = {
  move: "router.confirmMove",
  fallback: "router.confirmFallback",
  advanceFire: "router.confirmAdvanceFire",
  charge: "router.confirmCharge",
  cover: "router.confirmCover",
  follow: "router.confirmFollow",
};

export function questionLine(
  q: PendingQuestion,
  lang: string,
): { speaker: string; text: string } {
  switch (q.kind) {
    case "confirm": {
      const first = squadOrdersOf(q.held.orders)[0];
      const key = (first && CONFIRM_KEYS[first.kind]) || "router.confirmMove";
      const params: Record<string, string> = {
        squad: addressedLabel(q.held, lang),
        place: q.place,
      };
      if (first && first.kind === "cover") params.target = first.targetName;
      return { speaker: q.speaker, text: translate(lang, key, params) };
    }
    case "choice": {
      const squad = addressedLabel(q.held, lang);
      if (q.choices.length === 2) {
        const key = q.confirmOnPick ? "router.askWhichMoveTwo" : "router.askWhichTwo";
        return {
          speaker: q.speaker,
          text: translate(lang, key, {
            squad,
            placeA: q.choices[0].place,
            placeB: q.choices[1].place,
          }),
        };
      }
      const key = q.confirmOnPick ? "router.askWhichMoveMany" : "router.askWhichMany";
      return {
        speaker: q.speaker,
        text: translate(lang, key, {
          squad,
          places: q.choices.map((c) => c.place).join(", "),
        }),
      };
    }
    case "free":
      return { speaker: q.speaker, text: q.promptText };
  }
}
