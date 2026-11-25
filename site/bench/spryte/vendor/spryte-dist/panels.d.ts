import type { TextureSource } from "./backend.js";
import type { Color } from "./color.js";
import type { Draw, Frame } from "./draw.js";
/** Options for `nineSlice` and `tiled`. */
export interface PanelDrawOptions {
    /** Multiplied with the global alpha. */
    alpha?: number;
    /** Colour multiplier. Default white. */
    tint?: Color;
    /** 0..1 mix toward white. */
    flash?: number;
    /** Linear filtering. Default: the renderer's setting. */
    smooth?: boolean;
}
export interface TiledDrawOptions extends PanelDrawOptions {
    /** Scroll the pattern, in source pixels before `scale` (wraps). */
    offsetX?: number;
    offsetY?: number;
    /** Tile size multiplier. Default 1. */
    scale?: number;
}
/**
 * Stretch a frame over a `w × h` box at `x, y` (top-left) without stretching its corners: the classic UI panel.
 * `insets` are the corner sizes in source pixels, one number or `[left, top, right, bottom]`. Edges stretch,
 * the centre fills, and corners shrink evenly if the box is smaller than they are. Nine quads, any backend.
 *
 * ```ts
 * import { nineSlice } from "spryte";
 * nineSlice(draw, panel, 8, 8, 120, 48, 6);
 * ```
 */
export declare function nineSlice(draw: Draw, frame: Frame | TextureSource, x: number, y: number, w: number, h: number, insets: number | readonly [number, number, number, number], o?: PanelDrawOptions): void;
/**
 * Fill a `w × h` box at `x, y` (top-left) with a frame repeated edge to edge: scrolling backgrounds, floors,
 * water. `offsetX/offsetY` scroll the pattern. Works on frames inside an atlas (no texture wrapping), one
 * quad per visible tile, on any backend.
 *
 * ```ts
 * import { tiled } from "spryte";
 * tiled(draw, water, 0, 120, 320, 60, { offsetX: t * 20 });
 * ```
 */
export declare function tiled(draw: Draw, frame: Frame | TextureSource, x: number, y: number, w: number, h: number, o?: TiledDrawOptions): void;
//# sourceMappingURL=panels.d.ts.map