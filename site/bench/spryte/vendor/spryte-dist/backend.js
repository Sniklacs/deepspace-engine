/**
 * The nearest whole pixel, halves rounding up. It matches `Math.round` except for -0 and 0.49999999999999994, and V8
 * runs it about twice as fast, which shows on the per-sprite path. The shaders snap with the same rule.
 */
export function pixel(v) {
    return Math.floor(v + 0.5);
}
//# sourceMappingURL=backend.js.map