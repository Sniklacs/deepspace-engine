import { describe, expect, test } from "bun:test";
import {
  boardRequestSnapshot,
  consumeBoardRequest,
  requestBoarding,
  resetBoardRequests,
  subscribeBoardRequests,
} from "./board-request";

describe("board-request — the machine door's signal", () => {
  test("carries the machine and her ground, newest request wins", () => {
    resetBoardRequests();
    expect(boardRequestSnapshot()).toBeNull();
    requestBoarding("buggy", "home-1");
    const first = boardRequestSnapshot();
    expect(first?.machine).toBe("buggy");
    expect(first?.groundId).toBe("home-1");
    requestBoarding("ship", "bh-7");
    const second = boardRequestSnapshot();
    expect(second?.machine).toBe("ship");
    expect(second?.groundId).toBe("bh-7");
    expect(second!.nonce).toBeGreaterThan(first!.nonce);
  });

  test("only the host that opened the ground consumes — by nonce", () => {
    resetBoardRequests();
    requestBoarding("buggy", "home-1");
    const { nonce } = boardRequestSnapshot()!;
    consumeBoardRequest(nonce + 99); // a stranger's ack eats nothing
    expect(boardRequestSnapshot()).not.toBeNull();
    consumeBoardRequest(nonce);
    expect(boardRequestSnapshot()).toBeNull();
  });

  test("subscribers hear the raise and the consume", () => {
    resetBoardRequests();
    let heard = 0;
    const off = subscribeBoardRequests(() => { heard += 1; });
    requestBoarding("ship", "site:outer-ruins");
    consumeBoardRequest(boardRequestSnapshot()!.nonce);
    expect(heard).toBe(2);
    off();
    requestBoarding("buggy", "home-1");
    expect(heard).toBe(2);
  });
});
