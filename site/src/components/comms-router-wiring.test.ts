// comms-router-wiring.test.ts — THE QUESTION-BACK ROUTER'S WIRING
// PINS (owner doctrine, Nov 11–12 2026). Source pins in the
// warroom-laws style: the router's behavior is proven by
// game/war/comms-router.test.ts + comms-router-store.test.ts and the
// flow drive; these pins keep the DOORS standing where the doctrine
// put them — the fast lane before dispatch on both paths, the scene
// registration, the chips on every answering surface, the shell
// publishing the directory.
// Run: bun test site/src/components/comms-router-wiring.test.ts

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const battleScene = read("./BattleScene/BattleScene.tsx");
const voiceConsole = read("./BattleScene/VoiceConsole.tsx");
const commsHost = read("./comms-host.ts");
const commsWindow = read("./windows/CommsWindowBody.tsx");
const debrief = read("./DebriefWindow.tsx");
const appShell = read("./shell/AppShell.tsx");

describe("the battle scene's doors", () => {
  test("the fast lane is checked before comms, routing and dispatch", () => {
    // Nov 13 2026: the judged variable is `text` — the line after the
    // answering net's snap has had its chance to repair it (a typed
    // line reaches here unrewritten). The ORDER the pin protects is
    // unchanged: fast lane, then comms, then the router lane, then
    // dispatch.
    const fast = battleScene.indexOf("answerPendingQuestion(text, lang)");
    const comms = battleScene.indexOf("routeCommsLine(text, mkCtx())");
    const lane = battleScene.indexOf("routeSceneOrderLine(effective)");
    const dispatch = battleScene.indexOf("dispatchBattleOrders(effective)");
    expect(fast).toBeGreaterThan(-1);
    expect(fast).toBeLessThan(comms);
    expect(comms).toBeLessThan(lane);
    expect(lane).toBeLessThan(dispatch);
  });

  test("the scene registers its dispatcher and takes its standing orders", () => {
    expect(battleScene.includes("registerSceneDispatcher(battleId")).toBe(true);
    expect(battleScene.includes("consumeStandingOrders(battleId)")).toBe(true);
    expect(battleScene.includes("applyVoiceOrdersRef.current({ heard: true, orders: held.orders })")).toBe(true);
  });

  test("guided, practice and arena-wired scenes stay outside the router", () => {
    expect(battleScene.includes('scene.id !== "demo-battle"')).toBe(true);
    expect(battleScene.includes('scene.tier !== "Practice"')).toBe(true);
    expect(battleScene.includes("scene.chorusGrade === undefined")).toBe(true);
    expect(battleScene.includes("!scene.pvp")).toBe(true);
    expect(battleScene.includes("!scene.guided")).toBe(true);
  });

  test("held orders land through the extracted judged doors, not a parallel path", () => {
    expect(battleScene.includes("const applyVoiceOrders = (res: ReturnType<typeof parseCommandLine>)")).toBe(true);
    expect(battleScene.includes("applyVoiceOrders(res);")).toBe(true);
  });
});

describe("the desk's doors", () => {
  test("sendCommsLine: fast lane first, the order lane before the unheard ack", () => {
    const fast = commsHost.indexOf("answerPendingQuestion(text, lang)");
    const claim = commsHost.indexOf("routeCommsLine(text, makeCommsCtx(lang, host, helm))");
    const lane = commsHost.indexOf("routeDeskOrderLine(lang, text, routerBattles)");
    const ack = commsHost.indexOf("routeCommsUnheard(");
    expect(fast).toBeGreaterThan(-1);
    expect(fast).toBeLessThan(claim);
    expect(lane).toBeGreaterThan(claim);
    expect(lane).toBeLessThan(ack);
  });

  test("the comms window and the debrief strip pass their battles and publish the directory", () => {
    expect(commsWindow.includes("buildRoutableBattles(state)")).toBe(true);
    expect(commsWindow.includes("publishRoutableBattles(routerBattles)")).toBe(true);
    expect(commsWindow.includes("routerBattles);")).toBe(true);
    expect(debrief.includes("buildRoutableBattles(state)")).toBe(true);
    expect(debrief.includes("publishRoutableBattles(routerBattles)")).toBe(true);
  });

  test("the shell publishes the directory from its freshest state", () => {
    expect(appShell.includes("publishRoutableBattles(buildRoutableBattles(state))")).toBe(true);
  });
});

describe("the answer chips stand on every answering surface", () => {
  test("battle console, comms window and debrief strip all render them", () => {
    expect(voiceConsole.includes("<RouterQuestionChips />")).toBe(true);
    expect(commsWindow.includes("<RouterQuestionChips />")).toBe(true);
    expect(debrief.includes("<RouterQuestionChips />")).toBe(true);
  });
});
