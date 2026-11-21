import { describe, expect, test } from "bun:test";
import { createHeroPack, debitPack, loadPack } from "./hero-pack";

describe("the hero's pack — the gun eats from the pack (owner, Nov 20 2026)", () => {
  test("a fresh pack is empty; the stores stand behind it", () => {
    const p = createHeroPack(120);
    expect(p.pack).toBe(0);
    expect(p.stores).toBe(120);
  });

  test("an empty pack cannot fire: the debit refuses and nothing moves", () => {
    const p = createHeroPack(50);
    expect(debitPack(p)).toBe(false);
    expect(p.pack).toBe(0);
    expect(p.stores).toBe(50);
  });

  test("loading moves stores → pack, never more than stores hold", () => {
    const p = createHeroPack(80);
    expect(loadPack(p, 50)).toBe(50);
    expect([p.stores, p.pack]).toEqual([30, 50]);
    expect(loadPack(p, 100)).toBe(30);
    expect([p.stores, p.pack]).toEqual([0, 80]);
    expect(loadPack(p, 10)).toBe(0);
  });

  test("the ALL load (Infinity) takes every supply the stores hold", () => {
    const p = createHeroPack(37);
    expect(loadPack(p, Number.POSITIVE_INFINITY)).toBe(37);
    expect([p.stores, p.pack]).toEqual([0, 37]);
  });

  test("one round, one supply: the pack drains shot by shot to the gate", () => {
    const p = createHeroPack(3);
    loadPack(p, Number.POSITIVE_INFINITY);
    expect(debitPack(p)).toBe(true);
    expect(debitPack(p)).toBe(true);
    expect(debitPack(p)).toBe(true);
    expect(p.pack).toBe(0);
    expect(debitPack(p)).toBe(false);
  });

  test("dirty counts floor and clamp at creation", () => {
    const p = createHeroPack(-4.7);
    expect(p.stores).toBe(0);
    expect(createHeroPack(12.9).stores).toBe(12);
  });
});
