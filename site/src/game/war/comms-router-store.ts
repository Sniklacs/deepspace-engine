// comms-router-store.ts — THE ROUTER'S SESSION STATE (owner doctrine,
// Nov 11–12 2026). The pure decisions live in comms-router.ts; this
// store holds what a session must remember:
//
//   · THE ONE STANDING QUESTION. One at a time, ever: a new question
//     replaces an unanswered one with a plain note on the comms rail,
//     and silence past the TTL drops the held order with a plain
//     receipt in the asking unit's voice. The question's TEXT rides
//     the shared comms rail (game/comms-store.ts) — the same rail the
//     battle console, the comms window and the debrief strip all
//     show — and its answer chips render from this snapshot.
//
//   · THE SCENE DISPATCHERS. A mounted BattleScene for a real war
//     battle registers how a held order is applied to its field
//     (through its own judged doors — this store never touches a
//     scene itself). A resolved order for a battle whose scene
//     stands executes through the topmost registered dispatcher.
//
//   · THE STANDING ORDERS. A resolved (or directly routed) order for
//     a battle whose scene does NOT stand is recorded here, device-
//     persisted, and consumed by that battle's scene the moment it
//     mounts — applied through the same judged doors, judged at
//     application time. Nothing is faked: the receipt at order time
//     says the order stands for the field and lands when the
//     commander steps onto it.
//
//   · FREE-ANSWER HANDLERS — the rally ride-on's delivery book: a
//     caller that posted a kind:"free" question registers for its
//     slot; answers land there (or wait, stored, for takeFreeAnswer).

import { pushCommsLine } from "../comms-store";
import { translate } from "../i18n/translate";
import {
  QUESTION_TTL_MS,
  matchQuestionAnswer,
  questionLine,
  type HeldOrder,
  type LiveBattleRef,
  type PendingQuestion,
  type QuestionAnswer,
} from "./comms-router";

export const STANDING_ORDERS_KEY = "dse.standing-orders.v1";
/** Standing orders kept per battle — beyond this the oldest drops
 *  (a commander re-issuing orders to a field he never visits should
 *  not grow an unbounded ledger). */
export const MAX_STANDING_PER_BATTLE = 10;

// ---------------------------------------------------------------------------
// STATE
// ---------------------------------------------------------------------------

export interface RouterState {
  question: PendingQuestion | null;
}

const INITIAL: RouterState = { question: null };

let state: RouterState = INITIAL;
let questionLang = "en";
let ttlTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

let battlesRegistry: LiveBattleRef[] = [];
const dispatchers = new Map<string, ((held: HeldOrder) => void)[]>();
const freeHandlers = new Map<string, (a: FreeAnswerDelivery) => void>();
const storedFreeAnswers = new Map<string, FreeAnswerDelivery>();

export interface FreeAnswerDelivery {
  slot: string;
  text: string;
  payload?: unknown;
  at: number;
}

function emit(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a broken listener must never stop the router */
    }
  }
}

export function subscribeRouter(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function routerSnapshot(): RouterState {
  return state;
}

export function routerServerSnapshot(): RouterState {
  return INITIAL;
}

export function currentQuestion(): PendingQuestion | null {
  return state.question;
}

// ---------------------------------------------------------------------------
// THE DIRECTORY — surfaces with GameState publish the routable battles
// so resolutions can name places and prune dead standing orders.
// ---------------------------------------------------------------------------

export function publishRoutableBattles(refs: LiveBattleRef[]): void {
  battlesRegistry = refs;
  pruneStandingOrders(new Set(refs.map((r) => r.battleId)));
}

export function routableBattles(): LiveBattleRef[] {
  return battlesRegistry;
}

export function placeOfBattle(battleId: string): string {
  return battlesRegistry.find((b) => b.battleId === battleId)?.place ?? battleId;
}

// ---------------------------------------------------------------------------
// THE QUESTION — post, answer, expire. One at a time.
// ---------------------------------------------------------------------------

function clearTtl(): void {
  if (ttlTimer !== null) clearTimeout(ttlTimer);
  ttlTimer = null;
}

/** Silence past the TTL drops the held order — the drop receipt
 *  stands on the rail in the asking unit's voice. Shared by the
 *  timer and by a fast-lane check that finds the question already
 *  dead by the clock (a suspended tab can out-sleep its timer). */
function expireQuestion(q: PendingQuestion): void {
  if (state.question !== q) return;
  clearTtl();
  state = { question: null };
  emit();
  if (q.kind === "confirm" || q.kind === "choice") {
    const first = q.held.orders.find((o) => "squadName" in o) as { squadName?: string } | undefined;
    pushCommsLine(
      q.speaker,
      translate(questionLang, "router.orderDroppedTimeout", {
        squad: first?.squadName ?? q.speaker,
        place: q.kind === "confirm" ? q.place : q.choices.map((c) => c.place).join(" / "),
      }),
      true,
    );
  }
}

function armTtl(ttlMs: number): void {
  clearTtl();
  const q = state.question;
  if (!q) return;
  const delay = Math.max(0, q.askedAt + ttlMs - Date.now());
  ttlTimer = setTimeout(() => {
    ttlTimer = null;
    expireQuestion(q);
  }, delay);
}

/** Post a question: its line lands on the comms rail in the asker's
 *  voice at once, and the TTL starts. A standing question is dropped
 *  for it, with the plain note the doctrine asks for. `ttlMs` is a
 *  test seam; production callers take the QUESTION_TTL_MS pencil. */
export function postQuestion(q: PendingQuestion, lang: string, ttlMs: number = QUESTION_TTL_MS): void {
  if (state.question) {
    pushCommsLine(null, translate(lang, "router.questionReplaced"), false);
  }
  questionLang = lang;
  state = { question: q };
  emit();
  const line = questionLine(q, lang);
  pushCommsLine(line.speaker, line.text, true);
  armTtl(ttlMs);
}

/** Drop the standing question without a word (the asker resolved its
 *  business elsewhere). No receipt — the caller owns the moment. */
export function clearQuestion(): void {
  clearTtl();
  if (!state.question) return;
  state = { question: null };
  emit();
}

export type Resolution =
  /** Yes / a pick: execute the held order at this battle (done by
   *  resolveHeldExecution before this returns to the host). */
  | { type: "execute"; battleId: string; held: HeldOrder; via: "scene" | "standing" }
  /** No: the held order is dropped; the drop line already stands on
   *  the rail in the asker's voice. */
  | { type: "dropped"; question: PendingQuestion }
  /** A free question answered: delivered to its slot's handler (or
   *  stored for takeFreeAnswer). */
  | { type: "free"; delivery: FreeAnswerDelivery }
  /** A free question dismissed by a denial. */
  | { type: "free-dismissed"; slot: string; payload?: unknown };

/** Execute a resolved held order at its battle: through the mounted
 *  scene's judged doors when one stands, else onto the standing
 *  orders for that field — with the receipt saying which, in plain
 *  words, on the comms rail. */
export function resolveHeldExecution(battleId: string, held: HeldOrder, lang: string): "scene" | "standing" {
  const stack = dispatchers.get(battleId);
  const top = stack && stack.length > 0 ? stack[stack.length - 1] : null;
  if (top) {
    top(held);
    const first = held.orders.find((o) => "squadName" in o) as { squadName?: string } | undefined;
    pushCommsLine(
      first?.squadName ?? null,
      translate(lang, "router.delivered", {
        squad: first?.squadName ?? "",
        place: placeOfBattle(battleId),
      }),
      true,
    );
    return "scene";
  }
  addStandingOrder(battleId, held);
  pushCommsLine(
    null,
    translate(lang, "router.standingOrder", { place: placeOfBattle(battleId) }),
    true,
  );
  return "standing";
}

function applyAnswer(q: PendingQuestion, answer: QuestionAnswer, lang: string): Resolution | null {
  switch (q.kind) {
    case "confirm": {
      if (answer.type === "yes") {
        clearQuestion();
        const via = resolveHeldExecution(q.battleId, q.held, lang);
        return { type: "execute", battleId: q.battleId, held: q.held, via };
      }
      if (answer.type === "no") {
        clearQuestion();
        pushCommsLine(q.speaker, translate(lang, "router.orderDropped"), true);
        return { type: "dropped", question: q };
      }
      return null;
    }
    case "choice": {
      if (answer.type === "choice") {
        clearQuestion();
        // The pick routes the order — and for a movement order from
        // off-field the pick WAS the confirmation (the question
        // named the move and the fields; choosing is deliberate).
        const via = resolveHeldExecution(answer.battleId, q.held, lang);
        return { type: "execute", battleId: answer.battleId, held: q.held, via };
      }
      if (answer.type === "no") {
        clearQuestion();
        pushCommsLine(q.speaker, translate(lang, "router.orderDropped"), true);
        return { type: "dropped", question: q };
      }
      return null;
    }
    case "free": {
      if (answer.type === "free") {
        clearQuestion();
        const delivery: FreeAnswerDelivery = {
          slot: q.slot,
          text: answer.text,
          payload: q.payload,
          at: Date.now(),
        };
        const handler = freeHandlers.get(q.slot);
        if (handler) handler(delivery);
        else storedFreeAnswers.set(q.slot, delivery);
        return { type: "free", delivery };
      }
      if (answer.type === "dismiss") {
        clearQuestion();
        return { type: "free-dismissed", slot: q.slot, payload: q.payload };
      }
      return null;
    }
  }
}

/** THE FAST LANE — a line arrives while a question stands. Returns
 *  the Resolution when the line answers the question; null when
 *  there is no question OR the line is not an answer (the question
 *  stands; the host processes the line normally). Hosts check this
 *  BEFORE parseCommandLine — a bare "yes" with no open question
 *  falls through to normal handling and reports honestly. */
export function answerPendingQuestion(rawText: string, lang: string): Resolution | null {
  const q = state.question;
  if (!q) return null;
  if (Date.now() - q.askedAt > QUESTION_TTL_MS) {
    // Dead by the clock (a suspended tab can out-sleep its timer) —
    // expire it properly; a late "yes" must never land on it.
    expireQuestion(q);
    return null;
  }
  const answer = matchQuestionAnswer(q, rawText, lang);
  if (!answer) return null;
  return applyAnswer(q, answer, lang);
}

/** A chip tap answers directly — the same resolution path as a
 *  spoken or typed answer, never a parallel one. */
export function answerPendingDirect(answer: QuestionAnswer, lang: string): Resolution | null {
  const q = state.question;
  if (!q) return null;
  return applyAnswer(q, answer, lang);
}

// ---------------------------------------------------------------------------
// SCENE DISPATCHERS — a mounted battle scene registers the door a
// held order for its battle is applied through. A stack per battle
// (an embedded scene and its fullscreen twin can both stand; the
// topmost — the one the commander is looking at — receives).
// ---------------------------------------------------------------------------

export function registerSceneDispatcher(
  battleId: string,
  fn: (held: HeldOrder) => void,
): () => void {
  const stack = dispatchers.get(battleId) ?? [];
  stack.push(fn);
  dispatchers.set(battleId, stack);
  return () => {
    const cur = dispatchers.get(battleId);
    if (!cur) return;
    const idx = cur.indexOf(fn);
    if (idx >= 0) cur.splice(idx, 1);
    if (cur.length === 0) dispatchers.delete(battleId);
  };
}

export function hasSceneDispatcher(battleId: string): boolean {
  const stack = dispatchers.get(battleId);
  return !!stack && stack.length > 0;
}

// ---------------------------------------------------------------------------
// STANDING ORDERS — device-persisted, consumed by the battle's scene
// on entry, pruned when a published directory no longer lists the
// battle (it resolved; its orders die with it).
// ---------------------------------------------------------------------------

type StandingRecord = Record<string, HeldOrder[]>;

function sanitizeHeld(raw: unknown): HeldOrder | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { rawText?: unknown; orders?: unknown; collective?: unknown };
  if (typeof r.rawText !== "string" || !Array.isArray(r.orders)) return null;
  const orders = r.orders.filter(
    (o) => !!o && typeof o === "object" && typeof (o as { kind?: unknown }).kind === "string",
  ) as HeldOrder["orders"];
  if (orders.length === 0) return null;
  return { rawText: r.rawText, orders, collective: r.collective === true ? true : undefined };
}

export function loadStandingOrders(): StandingRecord {
  try {
    const raw = window.localStorage.getItem(STANDING_ORDERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: StandingRecord = {};
    for (const [battleId, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) continue;
      const held = list.map(sanitizeHeld).filter((h): h is HeldOrder => h !== null);
      if (held.length > 0) out[battleId] = held.slice(-MAX_STANDING_PER_BATTLE);
    }
    return out;
  } catch {
    return {};
  }
}

function saveStandingOrders(rec: StandingRecord): void {
  try {
    window.localStorage.setItem(STANDING_ORDERS_KEY, JSON.stringify(rec));
  } catch {
    /* storage is a courtesy, never a gate */
  }
}

export function addStandingOrder(battleId: string, held: HeldOrder): void {
  const rec = loadStandingOrders();
  const list = [...(rec[battleId] ?? []), held].slice(-MAX_STANDING_PER_BATTLE);
  rec[battleId] = list;
  saveStandingOrders(rec);
}

/** Read AND clear a battle's standing orders — the scene entering
 *  that field takes them, once. */
export function consumeStandingOrders(battleId: string): HeldOrder[] {
  const rec = loadStandingOrders();
  const list = rec[battleId] ?? [];
  if (list.length === 0) return [];
  delete rec[battleId];
  saveStandingOrders(rec);
  return list;
}

export function standingOrdersFor(battleId: string): HeldOrder[] {
  return loadStandingOrders()[battleId] ?? [];
}

export function pruneStandingOrders(activeBattleIds: Set<string>): void {
  const rec = loadStandingOrders();
  let changed = false;
  for (const battleId of Object.keys(rec)) {
    if (!activeBattleIds.has(battleId)) {
      delete rec[battleId];
      changed = true;
    }
  }
  if (changed) saveStandingOrders(rec);
}

// ---------------------------------------------------------------------------
// FREE-ANSWER DELIVERY — the rally ride-on's book.
// ---------------------------------------------------------------------------

export function registerFreeAnswerHandler(
  slot: string,
  fn: (a: FreeAnswerDelivery) => void,
): () => void {
  freeHandlers.set(slot, fn);
  return () => {
    if (freeHandlers.get(slot) === fn) freeHandlers.delete(slot);
  };
}

/** Take a stored free answer for a slot (one that arrived before a
 *  handler registered), or null. */
export function takeFreeAnswer(slot: string): FreeAnswerDelivery | null {
  const hit = storedFreeAnswers.get(slot) ?? null;
  if (hit) storedFreeAnswers.delete(slot);
  return hit;
}

/** Test seam: reset the whole router session (mirrors the comms
 *  channel's resetCommsChannel). */
export function resetRouterStore(): void {
  clearTtl();
  state = INITIAL;
  battlesRegistry = [];
  dispatchers.clear();
  freeHandlers.clear();
  storedFreeAnswers.clear();
  try {
    window.localStorage.removeItem(STANDING_ORDERS_KEY);
  } catch {
    /* storage is a courtesy */
  }
  emit();
}
