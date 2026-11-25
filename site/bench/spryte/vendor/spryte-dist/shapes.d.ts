import type { Matrix } from "./backend.js";
import { type Color } from "./color.js";
import type { Draw } from "./draw.js";
/**
 * Filled polygon through `points` (x0, y0, x1, y1, …), antialiased. Concave is fine; it closes itself and
 * shouldn't cross itself. `count` defaults to every pair in `points`.
 *
 * ```ts
 * import { polygon } from "spryte";
 * polygon(draw, [0, 0, 20, 0, 10, 16], "#cffb2d");
 * ```
 */
export declare function polygon(draw: Draw, points: ArrayLike<number>, color: Color, count?: number): void;
/** Line through `points` (x0, y0, x1, y1, …), `width` wide, with mitred joins and flat ends. `closed` joins the last point to the first. */
export declare function polyline(draw: Draw, points: ArrayLike<number>, width: number, color: Color, closed?: boolean, count?: number): void;
/** Rectangle with rounded corners: filled, or outlined when `lineWidth` is given (the outline is centred on the edge). */
export declare function roundRect(draw: Draw, x: number, y: number, w: number, h: number, radius: number, color: Color, lineWidth?: number): void;
/** Circle outline, `width` wide, centred on `radius`. */
export declare function ring(draw: Draw, x: number, y: number, radius: number, width: number, color: Color): void;
/**
 * Indexed triangles for the WebGL2 backend's `path()`: x, y, u, v (floats), a colour (RGBA bytes) and coverage,
 * flash and texture unit (bytes) per vertex, 24 bytes. Sprites can join as textured quads (`sprite`). Edges get a feather one device pixel wide fading to coverage 0, which antialiases without MSAA.
 * @internal
 */
export declare class ShapeBuffer {
    data: ArrayBuffer;
    f32: Float32Array<ArrayBuffer>;
    u32: Uint32Array<ArrayBuffer>;
    indices: Uint32Array<ArrayBuffer>;
    /** Vertices and indices written. */
    count: number;
    icount: number;
    private m;
    private color;
    private xs;
    private ys;
    private nx;
    private ny;
    /** The inner ring of a fill, in the points' units (for ear clipping). */
    private ix;
    private iy;
    /** Fill (`width` 0) or stroke `n` points. `aa` is one device pixel in the points' units; `color` is RGBA bytes in memory order. */
    add(m: Matrix, points: ArrayLike<number>, n: number, closed: boolean, width: number, color: number, aa: number): void;
    /** Copy points, dropping repeats; returns how many are left. Closed shapes also drop a last point equal to the first. */
    private load;
    /** Miter normals (left of travel) scaled so offsetting by 1 moves each edge by 1, clamped at MITER. */
    private normals;
    private fill;
    private stroke;
    /** Room for `v` more vertices and `i` more indices; returns the first new vertex's index. */
    private reserve;
    /** Two triangles joining edge (a, b) to edge (c, d). */
    private quad;
    private tri;
    /** A textured quad: the unit square through `m`, sampling `u0, v0, u1, v1` from texture `unit`. */
    sprite(m: Matrix, u0: number, v0: number, u1: number, v1: number, color: number, flash: number, unit: number): void;
    /** Textured triangles (see `Backend.mesh`), with `uv` already offset into the texture: `uv · (iu, iv) + (u0, v0)`. */
    mesh(m: Matrix, xy: ArrayLike<number>, uv: ArrayLike<number>, indices: ArrayLike<number> | null, icount: number, u0: number, v0: number, iu: number, iv: number, color: number, flash: number, unit: number): void;
    private vertex;
}
/**
 * Triangulate a simple polygon wound so its interior is on the left (positive signed area in y-down space).
 * O(n²), fine for UI and debug shapes. Self-intersecting input still produces triangles, just not exact ones.
 */
export declare function earClip(xs: ArrayLike<number>, ys: ArrayLike<number>, n: number, tri: (a: number, b: number, c: number) => void): void;
//# sourceMappingURL=shapes.d.ts.map