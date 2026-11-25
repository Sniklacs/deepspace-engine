import type { Draw } from "./draw.js";
import { Shader, type UniformValue } from "./shader.js";
/**
 * Run `fn` and draw the result through `filters`, in order. Same units, transform and clips as outside;
 * nests with masks and targets. Each filter pass is an offscreen pass the size of the destination, so filter
 * groups, not single sprites.
 *
 * ```ts
 * import { blur, filter, grayscale } from "spryte";
 * filter(draw, [grayscale()], () => drawWorld(draw)); // paused
 * draw.blend("add");
 * filter(draw, [blur(4)], () => drawLights(draw)); // glow: a blurred copy added under the sharp one
 * draw.blend("normal");
 * drawLights(draw);
 * ```
 */
export declare function filter(draw: Draw, filters: readonly Filter[], fn: () => void): void;
/**
 * A ready-made effect for `filter(draw, filters, fn)`. Make them with `blur()`, `colorMatrix()`, `grayscale()`
 * and friends; they're plain values, cheap to create every frame.
 */
export interface Filter {
    /** @internal GPU passes, run in order. `scale` is destination pixels per logical unit. */
    readonly passes: readonly FilterPass[];
    /** @internal The Canvas 2D equivalent as a CSS filter function, or null where there's none. */
    css(scale: number): string | null;
}
/** @internal */
export interface FilterPass {
    shader: Shader;
    /** Sample the previous pass with linear filtering. */
    smooth?: boolean;
    uniforms(texelW: number, texelH: number, scale: number): [string, UniformValue][];
}
/**
 * Gaussian blur. `radius` is the standard deviation in logical units, the same as CSS `blur()`. Two passes of
 * up to 65 taps; blurs over about 40 device pixels are cut short, so blur a smaller target and scale it up instead.
 */
export declare function blur(radius: number): Filter;
/**
 * Colour matrix: 20 numbers, four rows of `[r, g, b, a, offset]` (offset 0..1), applied to unpremultiplied
 * colour. WebGL2 only; on Canvas 2D this one draws unfiltered. The named filters below work on both.
 */
export declare function colorMatrix(m: readonly number[]): Filter;
/** 0 (unchanged) to 1 (grey). CSS `grayscale()`. */
export declare function grayscale(amount?: number): Filter;
/** 0 (unchanged) to 1 (full sepia). CSS `sepia()`. */
export declare function sepia(amount?: number): Filter;
/** 0 is grey, 1 unchanged, above 1 more vivid. CSS `saturate()`. */
export declare function saturate(amount: number): Filter;
/** Rotate hues by `radians`. CSS `hue-rotate()`. */
export declare function hueRotate(radians: number): Filter;
/** Multiply colour: 0 black, 1 unchanged. CSS `brightness()`. */
export declare function brightness(amount: number): Filter;
/** 0 flat grey, 1 unchanged, above 1 more contrast. CSS `contrast()`. */
export declare function contrast(amount: number): Filter;
/** 0 unchanged, 1 inverted. CSS `invert()`. */
export declare function invert(amount?: number): Filter;
//# sourceMappingURL=filters.d.ts.map