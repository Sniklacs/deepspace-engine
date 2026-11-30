// WAR ROOM UI STORE — the open-request ledger every War Room door
// files into and the Arena host consumes from. Pure module tests:
// a request is idempotent, consumption is exactly-once, and a fresh
// request can be filed after consumption (doors keep working).
import { describe, expect, test } from "bun:test";
import {
  consumeWarRoomOpenRequest,
  requestWarRoomOpen,
  warRoomSnapshot,
} from "./war-room-ui-store";

describe("war room open requests", () => {
  test("no request stands until a door files one", () => {
    expect(warRoomSnapshot().openRequested).toBe(false);
    expect(consumeWarRoomOpenRequest()).toBe(false);
  });

  test("a request stands until consumed, and consumption is exactly-once", () => {
    requestWarRoomOpen();
    requestWarRoomOpen(); // asking twice is asking once
    expect(warRoomSnapshot().openRequested).toBe(true);
    expect(consumeWarRoomOpenRequest()).toBe(true);
    expect(warRoomSnapshot().openRequested).toBe(false);
    expect(consumeWarRoomOpenRequest()).toBe(false);
  });

  test("a door can file again after consumption", () => {
    requestWarRoomOpen();
    expect(consumeWarRoomOpenRequest()).toBe(true);
    requestWarRoomOpen();
    expect(consumeWarRoomOpenRequest()).toBe(true);
    expect(consumeWarRoomOpenRequest()).toBe(false);
  });
});
