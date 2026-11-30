// Ambient declarations for the `bun:test` API surface used by the colocated
// test suites. The repo has no @types/bun dependency; `bun test` provides the
// real module at runtime and these declarations keep the typecheck guard
// (tsconfig.typecheck.json → src/**) honest about the names the tests use.
// If @types/bun is ever added, delete this file — the real types win.
declare module "bun:test" {
  export interface Matchers {
    toBe(expected: unknown): void;
    toBeNull(): void;
    toBeUndefined(): void;
    toBeDefined(): void;
    toBeGreaterThan(expected: number): void;
    toBeLessThan(expected: number): void;
    toBeCloseTo(expected: number, precision?: number): void;
    toMatch(expected: string | RegExp): void;
    toEqual(expected: unknown): void;
    toHaveLength(expected: number): void;
    toBeInstanceOf(expected: unknown): void;
    /** Membership/substring: arrays, sets, maps and strings (bun runtime). */
    toContain(expected: unknown): void;
    /** The function throws (optionally matching a message or pattern). */
    toThrow(expected?: string | RegExp): void;
    /** The promise resolves; the resolved value's matchers ride along. */
    resolves: Matchers;
    /** The promise rejects; the rejection's matchers ride along. */
    rejects: Matchers;
    not: Matchers;
  }
  export function expect(actual: unknown): Matchers;
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
  export function beforeAll(fn: () => void | Promise<void>): void;
  export function afterAll(fn: () => void | Promise<void>): void;
}
