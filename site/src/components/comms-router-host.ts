// comms-router-host.ts — THE DESK SIDE OF THE QUESTION-BACK ROUTER
// (owner doctrine, Nov 11–12 2026). From the Cradle, the shell, the
// ground — anywhere the comms window or the debrief strip stands — a
// squad order line is heard through the ONE door (parseCommandLine,
// the same precedence as in battle: personal > standard > floor),
// then routed whole by game/war/comms-router.ts:
//
//   · more than one live battle fields the addressed squad → the
//     DIFFERENTIATION question stands (never a guess);
//   · one battle, a movement order, the commander off that field →
//     the unit's QUESTION-BACK check stands;
//   · a clean target → the order executes through the mounted
//     scene's door when one stands for that battle, else it is
//     recorded as a STANDING ORDER for the field, with the receipt
//     saying exactly that;
//   · a heard squad order with NO battle standing → the router
//     answers plainly ("no field to land on") instead of the old
//     silent fail-closed.
//
// Lines that are not squad orders (helm, the commands meta-phrase,
// reinforcement calls, hero hails) are NOT claimed here — they keep
// their standing doors, exactly as the battle scene keeps them.

import { loadCommandBook, parseCommandLine } from "../game/war/command-book";
import { loadCommandFloor } from "../game/war/command-pool";
import { refreshCommandFloor } from "../game/war/command-pool-client";
import {
  deskParseRoster,
  extractBattleQualifier,
  routeParsedOrders,
  type LiveBattleRef,
} from "../game/war/comms-router";
import { postQuestion, resolveHeldExecution } from "../game/war/comms-router-store";
import { pushCommsLine } from "../game/comms-store";
import { currentAdjutantRecord } from "./usePlayerAdjutant";
import { translate } from "../game/i18n/translate";

/** Route one desk line through the battle router. Returns true when
 *  the router claimed the line (a question stands, an order was
 *  delivered or stood for its field, or the no-field answer was
 *  given); false when the line is not the router's business and the
 *  caller should continue its standing path. */
export function routeDeskOrderLine(
  lang: string,
  rawText: string,
  battles: LiveBattleRef[],
): boolean {
  const qualifier = extractBattleQualifier(rawText, battles);
  void refreshCommandFloor();
  const res = parseCommandLine(
    qualifier?.strippedText ?? rawText,
    lang,
    deskParseRoster(battles),
    null,
    loadCommandBook(),
    null,
    loadCommandFloor(),
  );
  if (!res.heard) return false;
  const outcome = routeParsedOrders({
    orders: res.orders,
    collective: res.collective,
    rawText,
    battles,
    viewingBattleId: null,
    qualifiedBattleId: qualifier?.battleId ?? null,
    adjutantName: currentAdjutantRecord().def.name,
    lang,
    now: Date.now(),
  });
  switch (outcome.type) {
    case "ask":
      postQuestion(outcome.question, lang);
      return true;
    case "target":
      resolveHeldExecution(
        outcome.battleId,
        { rawText, orders: res.orders, collective: res.collective },
        lang,
      );
      return true;
    case "none":
      if (outcome.heard) {
        // Heard, addressed, and no field stands: comms RESPONDS —
        // the doctrine's "no silent ears" — with the plain truth.
        pushCommsLine(null, translate(lang, "router.noField"), false);
        return true;
      }
      return false;
  }
}
