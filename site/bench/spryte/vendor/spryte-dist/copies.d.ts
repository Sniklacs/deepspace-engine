import { type Matrix } from "./backend.js";
import type { Frame } from "./draw.js";
/**
 * Optional per-copy values for `draw.sprites`. Each array has one entry per copy.
 *
 * Interleaved data: set `stride` and `positions` becomes one record of `stride` floats per copy (a
 * `Float32Array`, which may view a `SharedArrayBuffer`). The fields then take offsets into the record instead
 * of arrays, and the record goes to the GPU as is, with no per-copy work:
 *
 * ```ts
 * // [x, y, scale, colour bits] per copy; write colours through a Uint32Array view of the same buffer.
 * draw.sprites(dot, data, n, {}, { stride: 4, scale: 2, color: 3 });
 * ```
 */
export interface SpritesEach {
    /** Floats per copy in `positions`, for interleaved data. Without it, `positions` is x, y pairs. */
    stride?: number;
    /** With `stride`: offset of x in each record (y follows). Default 0. */
    position?: number;
    /** Uniform scale per copy, multiplied with `scaleX`/`scaleY`. With `stride`, an offset into each record. */
    scale?: ArrayLike<number> | number;
    /** Radians per copy, added to `rotation`. With `stride`, an offset into each record. */
    rotation?: ArrayLike<number> | number;
    /**
     * `0xRRGGBBAA` per copy, multiplied with `tint` and `alpha`. A `Uint32Array`, uploaded as is. With `stride`, an
     * offset into each record whose bits are read as a `Uint32` (write it through a `Uint32Array` on the same buffer).
     */
    color?: Uint32Array | number;
    /**
     * Frame per copy: an index into the `Frame[]` passed as `draw.sprites`' first argument (an index past the
     * end throws). Frames on one image stay one draw call; frames across images draw one quad per copy (warned once
     * in development).
     * With `stride`, an offset into each record.
     */
    frame?: ArrayLike<number> | number;
    /**
     * One float per copy for a custom shader to read as `user()` (a copy's place in a row, a particle's age, a tile
     * variant). Since spryte 0.13. With `stride`, an offset into each record.
     *
     * ```ts
     * const fade = draw.createShader(`
     *   uniform float time;
     *   vec4 effect(vec4 color, highp vec2 uv) {
     *     float t = clamp((time - user() * 0.05) * 4.0, 0.0, 1.0); // each copy starts 50 ms after the last
     *     return source(uv) * color * t;
     *   }
     * `);
     * fade.set("time", seconds);
     * draw.withShader(fade, () => draw.sprites(tile, positions, n, {}, { user: place })); // place[i] = i
     * ```
     *
     * Limits: `user()` is 0 for everything that isn't a `draw.sprites` copy or a `draw.sprite` with its own `user`
     * option (since 0.16; before that, `sprite()` always read 0), such as `text()` and shapes. The default
     * program ignores the value, and so does the Canvas 2D fallback, which ignores shaders altogether. The count
     * is clamped to the shortest array, as for the other fields. A float holds whole numbers exactly up to
     * 16,777,216.
     */
    user?: ArrayLike<number> | number;
    /**
     * A second float per copy, read as `user2()`, for a shader that needs two (a glyph's place and its line).
     * Same rules as `user`. Experimental, added 2026-11-09.
     */
    user2?: ArrayLike<number> | number;
}
/**
 * Everything a backend needs to draw copies of one frame with per-copy values.
 * @internal
 */
export interface CopySpec {
    /** The current transform. */
    m: Matrix;
    positions: ArrayLike<number>;
    count: number;
    /** The shared frame, or the first of `frames` (its image is the batch's texture). */
    frame: Frame;
    /** Anchor as a fraction of each copy's frame size. */
    originX: number;
    originY: number;
    /** Per-copy frames (`each.frame` indexes `frames`); `mixed` when they span more than one image. */
    frames: readonly Frame[] | undefined;
    mixed: boolean;
    /** Shared scale, flips folded in. */
    scaleX: number;
    scaleY: number;
    rotation: number;
    /** Shared 0xRRGGBBAA (tint × alpha × global alpha). */
    color: number;
    flash: number;
    smooth: boolean;
    /** Pixel art under a rotation-free transform: copies whose own rotation is zero snap to whole pixels. */
    snap: boolean;
    each: SpritesEach;
    /** Floats per copy in `positions` (2 unless `each.stride`) and the offset of x in each. */
    stride: number;
    offset: number;
    /** `positions`' bits as Uint32, when `each.color` is an offset into interleaved records. */
    bits: Uint32Array | undefined;
}
/** Copy `i`'s value of a per-copy field: an array entry, or a float at that offset in its interleaved record. */
export declare function valueAt(c: CopySpec, field: ArrayLike<number> | number, i: number): number;
/** Copy `i`'s frame: the shared one, or its entry in `frames`. */
export declare function frameAt(c: CopySpec, i: number): Frame;
/**
 * The quad matrix for one sprite (`draw.sprite`'s algebra): the unit square onto a `w × h` frame at `x, y` under
 * `m`, anchored at `ox, oy` (fractions of the frame), scaled by `sx, sy` and rotated by `r` radians. Writes `out`.
 */
export declare function placeAt(m: Matrix, w: number, h: number, x: number, y: number, ox: number, oy: number, sx: number, sy: number, r: number, out: Matrix): void;
/**
 * Copy `i`'s quad matrix (the same algebra as `draw.sprite`) and colour, for backends without a GPU path.
 * Returns the colour; writes the matrix into `out`.
 */
export declare function copyAt(c: CopySpec, i: number, out: Matrix, f: Frame): number;
//# sourceMappingURL=copies.d.ts.map