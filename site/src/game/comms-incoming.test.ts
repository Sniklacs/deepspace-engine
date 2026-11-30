// comms-incoming.test.ts — the comms button's flash answers ONLY to
// real incoming signals, and each signal dies by its own honest
// acknowledgement: pokes by the seen count, chat by the unread count,
// a reinforcement call by the player's ack of its moment.
import { beforeEach, describe, expect, test } from "bun:test";
import {
  ackReinforceCalls,
  callAckAt,
  commsIncoming,
  latestReinforceCallAt,
  resetCallAck,
} from "./comms-incoming";
import { buildReinforceBody } from "./chat/reinforce-call";
import type { ChatMessage } from "./chat/chat-types";

function msg(partial: Partial<ChatMessage> & { id: string }): ChatMessage {
  return {
    channel: "world",
    accountId: "someone-else",
    colonyName: "Ash Choir",
    lang: "en",
    body: "plain words",
    createdAt: 0,
    ...partial,
  } as ChatMessage;
}

const CALL_BODY = buildReinforceBody("⚔️ Call for reinforcements", { place: "Ember Ford", fight: "A vs B" });

describe("latestReinforceCallAt — the call in the feed", () => {
  test("finds the newest call from another commander", () => {
    const feed = [
      msg({ id: "1", body: CALL_BODY, createdAt: 100 }),
      msg({ id: "2", body: "ordinary chat", createdAt: 900 }),
      msg({ id: "3", body: CALL_BODY, createdAt: 500 }),
    ];
    expect(latestReinforceCallAt(feed, "me")).toBe(500);
  });

  test("my own call never counts as incoming", () => {
    const feed = [msg({ id: "1", body: CALL_BODY, createdAt: 700, accountId: "me" })];
    expect(latestReinforceCallAt(feed, "me")).toBe(-1);
  });

  test("no call in the feed reads −1", () => {
    expect(latestReinforceCallAt([msg({ id: "1", createdAt: 5 })], "me")).toBe(-1);
    expect(latestReinforceCallAt([], "me")).toBe(-1);
  });
});

describe("commsIncoming — the flash predicate", () => {
  const quiet = { pokesUnseen: 0, chatUnreadTotal: 0, latestCallAt: -1, callAckAt: 0 };

  test("silence on every lane reads quiet", () => {
    expect(commsIncoming(quiet)).toEqual({ pokes: false, chat: false, call: false, any: false });
  });

  test("unseen pokes flash, and stop when the count zeroes", () => {
    expect(commsIncoming({ ...quiet, pokesUnseen: 2 }).any).toBe(true);
    expect(commsIncoming({ ...quiet, pokesUnseen: 0 }).any).toBe(false);
  });

  test("unread chat flashes", () => {
    const inc = commsIncoming({ ...quiet, chatUnreadTotal: 3 });
    expect(inc.chat).toBe(true);
    expect(inc.any).toBe(true);
  });

  test("a call flashes until its moment is acknowledged — a later call flashes again", () => {
    expect(commsIncoming({ ...quiet, latestCallAt: 500, callAckAt: 0 }).call).toBe(true);
    expect(commsIncoming({ ...quiet, latestCallAt: 500, callAckAt: 500 }).call).toBe(false);
    expect(commsIncoming({ ...quiet, latestCallAt: 900, callAckAt: 500 }).call).toBe(true);
  });
});

describe("the call acknowledgement record", () => {
  beforeEach(() => resetCallAck());

  test("starts unacknowledged and only moves forward", () => {
    expect(callAckAt()).toBe(0);
    ackReinforceCalls(500);
    expect(callAckAt()).toBe(500);
    ackReinforceCalls(200);
    expect(callAckAt()).toBe(500);
    ackReinforceCalls(900);
    expect(callAckAt()).toBe(900);
  });
});
