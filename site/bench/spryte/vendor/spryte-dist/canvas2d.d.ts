import { type Backend, type BlendMode, type ClipRect, type Matrix, type RawContext, type TextureSource } from "./backend.js";
import { type CopySpec } from "./copies.js";
import type { Shader } from "./shader.js";
import { RenderTarget } from "./target.js";
/**
 * Canvas 2D fallback for the `draw` API. Same output for solid shapes, sprites, text and alpha.
 * Canvas 2D has no per-draw tint, so tinted or flashed textures (text, bitmap fonts, `tint`, `flash`) are
 * recoloured once on the CPU (getImageData) and cached per source, frame, colour and flash; render target
 * sources are recoloured on every draw. Untinted draws skip all of this. Anti-aliased edges of rotated or
 * fractionally placed sprites can differ slightly from WebGL2: that's Canvas 2D's own rasteriser.
 */
export declare class Canvas2DBackend implements Backend {
    readonly kind: "2d";
    readonly raw: RawContext;
    /** Where drawing goes: the canvas's context, or a render target's while inside `draw.into`. */
    private ctx;
    private readonly screen;
    private screenScale;
    private readonly surfaces;
    private target;
    private warnedShader;
    private warnedCompressed;
    private warnedFilter;
    private scale;
    private smoothing;
    private scratch;
    /** Recoloured frames per source, keyed by rect, tint and flash. */
    private shades;
    /** The last tinted region handed out, checked before building a cache key. */
    private memo;
    private clipped;
    private blendMode;
    constructor(ctx: CanvasRenderingContext2D);
    begin(clear: number | null, width: number, height: number, scale: number): void;
    quad(m: Matrix, src: TextureSource | null, sx: number, sy: number, sw: number, sh: number, color: number, flash: number, smooth: boolean): void;
    quads(t: Matrix, m: Matrix, positions: ArrayLike<number>, count: number, src: TextureSource, sx: number, sy: number, sw: number, sh: number, color: number, flash: number, smooth: boolean, snap: boolean): void;
    copies(c: CopySpec): void;
    mesh(m: Matrix, src: TextureSource, sx: number, sy: number, sw: number, sh: number, xy: ArrayLike<number>, uv: ArrayLike<number>, indices: ArrayLike<number> | null, icount: number, color: number, flash: number, smooth: boolean): void;
    path(m: Matrix, points: ArrayLike<number>, n: number, closed: boolean, width: number, color: number): void;
    setBlend(mode: BlendMode | "mask"): void;
    setClip(rect: ClipRect | null): void;
    end(): void;
    resize(): void;
    invalidate(src: TextureSource): void;
    dispose(): void;
    setTarget(target: RenderTarget | null, clear: number | null, width: number, _height: number): void;
    setFilter(css: string): void;
    /** What `drawImage` takes for `src`, or null for a compressed texture, which Canvas 2D can't decode. */
    private drawable;
    setShader(shader: Shader | null): void;
    disposeTarget(target: RenderTarget): void;
    private surface;
    /**
     * The source region with `rgb` multiplied in and mixed toward white by `flash`, alpha kept: the WebGL2
     * shader's `mix(texel * tint, vec3(texel.a), flash)` in straight alpha. Canvas composite modes can't do this
     * exactly on partly transparent pixels, so it's done per pixel and cached (render targets change, so not those).
     */
    private shaded;
    private scratchCanvas;
}
/**
 * Whether Canvas 2D applies `ctx.filter`. Some browsers accept the property and ignore it (Safari before 18), so
 * this draws one red pixel through `grayscale(1)` and reads it back, once.
 */
export declare function canvasFilters(): boolean;
//# sourceMappingURL=canvas2d.d.ts.map