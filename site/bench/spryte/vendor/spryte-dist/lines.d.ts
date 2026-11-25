import { type Color } from "./color.js";
import type { Draw } from "./draw.js";
/** Options for `lines`, applied to every line. */
export interface LinesOptions {
    /** Line width in logical units, multiplied with `each.width`. Default 1. */
    width?: number | undefined;
    /** Colour multiplier for every line, multiplied with `each.color`. Default white. */
    color?: Color | undefined;
    /** Multiplied with the colour's alpha and `draw.alpha`. Default 1. */
    alpha?: number | undefined;
}
/** Optional per-line values for `lines`. Each array has one entry per line. */
export interface LinesEach {
    /** Width per line, multiplied with `options.width`. */
    width?: ArrayLike<number> | undefined;
    /** `0xRRGGBBAA` per line, multiplied with `options.color`. A `Uint32Array`, uploaded as is. */
    color?: Uint32Array | undefined;
}
/**
 * Many lines in one call: graph edges, grids, vector fields, trails. `segments` is x1, y1, x2, y2 per line. On
 * WebGL2 it's one draw call, and a `Float32Array` is uploaded as is, with no JavaScript work per line; the GPU
 * turns each line into a quad. Each line lands on the pixels `line()` draws with the same values. `options`
 * apply to every line; `each` adds a width or colour per line (multiplied with `options`).
 *
 * ```ts
 * import { lines } from "spryte";
 * lines(draw, edges, edgeCount, { color: "#ffffff20" });
 * lines(draw, edges, edgeCount, { width: 2 }, { color: edgeColors }); // edgeColors: Uint32Array of 0xRRGGBBAA
 * ```
 *
 * `count` is clamped to the shortest array; a `NaN` or negative count draws nothing. Zero-length lines draw
 * nothing. Custom shaders (`withShader`) don't apply on WebGL2. On the Canvas 2D fallback each line is drawn
 * with `draw.line()`. A separate import, like `polyline`, so apps that don't draw lines don't include it.
 * Since spryte 0.15.
 */
export declare function lines(draw: Draw, segments: ArrayLike<number>, count?: number, o?: LinesOptions, each?: LinesEach): void;
//# sourceMappingURL=lines.d.ts.map