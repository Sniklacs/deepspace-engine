import { type Backend, type BlendMode, type ClipRect, type Matrix, type RawContext, type TextureSource } from "./backend.js";
import type { BitmapFont } from "./bitmap-font.js";
import { type Color } from "./color.js";
import { type SpritesEach } from "./copies.js";
import type { CompressedFormat } from "./ktx2.js";
import { Layer } from "./layer.js";
import { Shader } from "./shader.js";
import { RenderTarget, type TargetFormat, type TargetOptions } from "./target.js";
/** A rectangular region of an image, in source pixels. */
export interface Frame {
    image: TextureSource;
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface SpriteDrawOptions {
    /** Anchor as a fraction of the frame size. Default [0.5, 0.5] (centre). */
    origin?: readonly [number, number] | undefined;
    scaleX?: number | undefined;
    scaleY?: number | undefined;
    /** Radians. */
    rotation?: number | undefined;
    flipX?: boolean | undefined;
    flipY?: boolean | undefined;
    /** Multiplied with the global alpha. */
    alpha?: number | undefined;
    /** Colour multiplier. Default white. */
    tint?: Color | undefined;
    /** 0..1 mix toward white, e.g. hit flashes. */
    flash?: number | undefined;
    /** Linear filtering for this sprite. Default: the game's setting (off when `pixelArt`). */
    smooth?: boolean | undefined;
    /**
     * A float a custom shader reads as `user()` for this sprite (since 0.16): a share, a variant, a flag. Default 0.
     * It stays in the batch, as `draw.sprites`' `each.user` does. WebGL2 only, and only inside `withShader`; without a
     * custom shader, and on the Canvas 2D fallback, it does nothing.
     */
    user?: number | undefined;
    /** A second float, read as `user2()` (since 0.16). Default 0. */
    user2?: number | undefined;
}
/** Sprite options with every field present (`undefined` for a default): what `spriteOptions()` returns. */
export type FullSpriteDrawOptions = {
    [K in keyof SpriteDrawOptions]-?: SpriteDrawOptions[K];
};
/**
 * Options for `draw.sprite` with every field present, `undefined` where `o` leaves one out (the default). Build each options
 * object with it and they all share one shape, which keeps `draw.sprite` fast: V8 caches property lookups for up
 * to four object shapes, and a game passing `{ rotation }` here, `{ tint }` there and `{}` elsewhere goes past
 * that. Eight shapes made `draw.sprite` about twice as slow as the same eight built here (200k calls, Node 22).
 * A game that only ever passes one or two shapes doesn't need it: there it costs a little.
 * Make them once and change fields in place; creating one per call allocates.
 *
 * ```ts
 * const ship = spriteOptions({ rotation: 0 });
 * ship.rotation = angle;
 * draw.sprite(img, x, y, ship);
 * ```
 */
export declare function spriteOptions(o?: SpriteDrawOptions): FullSpriteDrawOptions;
export interface TextDrawOptions {
    /** A `BitmapFont`, or a CSS font such as "16px monospace". Default: `draw.font`. */
    font?: string | BitmapFont | undefined;
    color?: Color;
    align?: "left" | "center" | "right";
    baseline?: "top" | "middle" | "bottom";
    alpha?: number;
}
/**
 * Immediate-mode drawing in logical units, the same API on WebGL2 and Canvas 2D (ADR 0007).
 * Everything batches automatically; call order is draw order.
 */
export declare class Draw {
    /** @internal */
    backend: Backend;
    /** Default filtering for images (false for pixel art). */
    smooth: boolean;
    private warnedDetached;
    private warnedMixed;
    /** Global alpha multiplier for subsequent draws. */
    alpha: number;
    /**
     * Font for `text()` and `measure()` when none is given: a CSS font, a `BitmapFont`, or a function returning
     * one (called on first use, so a font built from a canvas costs nothing until text is drawn).
     */
    font: string | BitmapFont | (() => string | BitmapFont);
    /** Quads (sprites, rects, glyph runs…) submitted this frame. Reset each frame; for diagnostics. */
    quads: number;
    /** Preallocated transform stack: push/pop copy six numbers and never allocate. */
    private readonly stack;
    private depth;
    /** @internal */
    readonly m: Matrix;
    /** @internal Bumped whenever `m` changes, so backends can skip comparing the transform per sprite. */
    mver: number;
    private readonly frames;
    /** The layer `record()` is filling, if any. */
    private rec;
    private lastImage;
    private lastFrame;
    /** @internal */
    readonly clips: ClipRect[];
    /** @internal */
    shader: Shader | null;
    /** The render target being drawn into, or null for the canvas. */
    /** @internal */
    target: RenderTarget | null;
    /** The canvas's logical size this frame. */
    /** @internal */
    viewW: number;
    /** @internal */
    viewH: number;
    /** The logical size of the current destination: the canvas, a target inside `into()`, or a mask or filter pass. */
    /** @internal */
    destW: number;
    /** @internal */
    destH: number;
    /** @internal */
    readonly tmp: Matrix;
    private readonly textCache;
    /** Antialiased white circles, 64, 256 and 1024px across, each made on first use. */
    private readonly circleTextures;
    /** @internal */
    backingW: number;
    /** @internal */
    backingH: number;
    /** @internal */
    constructor(
    /** @internal */
    backend: Backend, 
    /** Default filtering for images (false for pixel art). */
    smooth: boolean);
    /** Which backend is active. */
    get kind(): "webgl2" | "2d";
    /**
     * GPU compression families this renderer can draw ("bc7", "etc2", "astc4x4"), so a game can pick which
     * `CompressedTexture` file to load. Empty on Canvas 2D. Since 0.17.
     */
    get compressedFormats(): ReadonlySet<CompressedFormat>;
    /** Draw calls this frame: batched GPU calls on WebGL2, one per quad on Canvas 2D. */
    get drawCalls(): number;
    /**
     * Resolves once the backend can draw. Immediate on WebGL2; on the Canvas 2D fallback, once its chunk has
     * loaded (frames before that draw nothing). Rejects if the fallback fails to load.
     */
    ready: Promise<void>;
    /** Raw `WebGL2RenderingContext` or `CanvasRenderingContext2D`. Mixing raw calls with `draw` calls requires care. */
    get raw(): RawContext;
    push(): void;
    pop(): void;
    translate(x: number, y: number): void;
    /**
     * Multiply a matrix `[a, b, c, d, e, f]` (x' = a·x + c·y + e, y' = b·x + d·y + f, the Canvas order) onto the
     * current transform, the way `translate`, `scale` and `rotate` do. For a camera or parent transform another
     * engine computed, which can include skew that those three can't express.
     */
    transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
    scale(x: number, y?: number): void;
    rotate(radians: number): void;
    /**
     * Run `fn` with drawing restricted to a rectangle (in current units), then restore. Nested clips
     * intersect. Clips are axis-aligned on screen: under rotation the rectangle's screen bounds are used.
     */
    clip(x: number, y: number, w: number, h: number, fn: () => void): void;
    /** Run `fn` with the camera's view applied, then restore. */
    withCamera(camera: {
        view(): Matrix;
    }, fn: () => void): void;
    blend(mode: BlendMode): void;
    rect(x: number, y: number, w: number, h: number, color: Color): void;
    /** Filled circle (antialiased). */
    circle(x: number, y: number, radius: number, color: Color): void;
    line(x1: number, y1: number, x2: number, y2: number, width: number, color: Color): void;
    /**
     * Record the sprites `fn` draws into a `Layer`, without drawing them, to draw them all again each frame with
     * `replay()`. Use it for what doesn't change: a tilemap, a background. Inside `fn`, draw in the layer's own
     * coordinates with `draw.sprite` (and `push`, `translate`, `pop`); other drawing calls throw. `draw.alpha`
     * isn't recorded: it applies when the layer is replayed.
     *
     * ```ts
     * const ground = draw.record((d) => {
     *   for (const t of map.tiles) d.sprite(tiles[t.id], t.x * 16, t.y * 16, { origin: [0, 0] });
     * });
     * // each frame:
     * draw.withCamera(camera, () => draw.replay(ground));
     * ```
     */
    record(fn: (draw: Draw) => void): Layer;
    /**
     * Draw a layer from `record()` under the current transform and `draw.alpha`, as if its sprites were drawn
     * here one by one. On WebGL2 that's one draw call per eight images it uses; on Canvas 2D, and under a custom
     * shader or `draw.alpha` below 1, its sprites are drawn again the usual way (the same pixels, without the saving).
     */
    replay(layer: Layer): void;
    /** Draw an image frame (or a whole image) at `x, y`, anchored by `origin`. Allocation-free hot path. */
    sprite(frame: Frame | TextureSource, x: number, y: number, o?: SpriteDrawOptions): void;
    /** `sprite()` while recording a layer, or on a backend without its own sprite path (Canvas 2D). */
    private spriteSlow;
    /**
     * Draw one image frame at many positions in a single call: particles, bullets, swarms, starfields.
     * `positions` holds x, y pairs (a `Float32Array` you reuse is ideal); `count` defaults to all of them.
     * Every copy shares `options` (rotation, scale, tint, alpha…), so per-copy work is just the position.
     * Much faster than calling `sprite()` in a loop, with no per-sprite allocation.
     *
     * ```ts
     * const pos = new Float32Array(2 * MAX);
     * // ...update pos...
     * draw.sprites(spark, pos, live, { tint: "#ffd36b", alpha: 0.8 });
     * ```
     *
     * Per-copy scale, rotation, colour and frame go in `each`. For a frame per copy, pass the frames as an
     * array and index it with `each.frame`:
     *
     * ```ts
     * draw.sprites(itemFrames, pos, n, {}, { frame: itemKind });
     * ```
     *
     * Arrays are read during the call and not kept. An array viewing wasm memory detaches when that memory grows, and
     * a detached array has length 0, so nothing draws: recreate the view after growth, or each frame.
     */
    sprites(frame: Frame | TextureSource | readonly Frame[], positions: ArrayLike<number>, count?: number, o?: SpriteDrawOptions, each?: SpritesEach): void;
    private warnIfDetached;
    private spritesEach;
    /** tmp = M · T(x, y) · R(rotation) · S(sx, sy) · T(ox, oy) · S(w, h), expanded by hand. Returns the frame. */
    private place;
    private frameOf;
    /** @internal */
    spriteColor(o: SpriteDrawOptions): number;
    /** Text, rasterised once and cached as a texture (crisp at the current render scale). */
    text(text: string, x: number, y: number, o?: TextDrawOptions): void;
    /**
     * The logical box `text()` fills for this string and font, so layouts can align and centre without
     * guessing. Same cache as `text()`, so measuring then drawing rasterises once.
     */
    measure(text: string, font?: string | BitmapFont): {
        w: number;
        h: number;
    };
    private bitmapText;
    /**
     * An offscreen image of `width × height` pixels to draw into with `into()`, then draw like any image. Pass
     * `{ data: true }` for a target that holds data rather than colour (velocities, a simulation field): under
     * `blendSpace: "linear"` colour targets are stored as sRGB, data targets keep their values as written. Pass
     * `{ format: "rgba16f" }` for values above 1 (since 0.13); check `target.format`, since it falls back to `rgba8`
     * where the GPU can't render to half floats.
     */
    createTarget(width: number, height: number, options?: TargetOptions & {
        data?: boolean;
    }): RenderTarget;
    /** Whether `createTarget` can give you `format` here, without making one. Since 0.13. */
    supportsTarget(format: TargetFormat): boolean;
    /**
     * Run `fn` with drawing going into `target` instead of the canvas, then switch back. Inside, units are the
     * target's pixels from its top-left; the transform, clips and global alpha start fresh and are restored
     * afterwards. `clear` fills the target first (default transparent); pass `null` to draw over what's there,
     * for trails and accumulation. Nests.
     *
     * ```ts
     * const glow = draw.createTarget(160, 90);
     * draw.into(glow, () => draw.sprites(spark, sparks, n, { tint: "#ffd36b" }));
     * draw.blend("add");
     * draw.sprite(glow, 160, 90, { scaleX: 2, scaleY: 2, smooth: true });
     * ```
     */
    into(target: RenderTarget, fn: () => void, clear?: Color | null): void;
    /** A custom fragment effect: see `Shader`. Compiled on first use, so errors surface at the first `withShader` draw. */
    createShader(source: string): Shader;
    /**
     * Run `fn` with everything drawn through `shader`, except the vector shapes and `mesh`, which draw without it. Then
     * restore the previous one. Nests. WebGL2 only (see `Shader`).
     */
    withShader(shader: Shader, fn: () => void): void;
    /** Free a target's GPU memory. Drawing it afterwards recreates it, blank. */
    disposeTarget(target: RenderTarget): void;
    /** True while the WebGL context is lost (e.g. a backgrounded mobile tab): frames draw nothing until it's restored. */
    get contextLost(): boolean;
    /** Re-upload a source whose pixels changed (e.g. a canvas you draw into). */
    invalidate(src: TextureSource): void;
    /** @internal */
    renderScale: number;
    /**
     * Start a frame: clear to `clear` (null draws over what's there: an overlay, a second pass, or a frame another
     * engine began), at a logical size of `width × height` units with `scale` backing pixels per unit (2 on a 2×
     * screen, or the canvas's pixel width / `width`). Resets the transform, alpha, blend and clips.
     */
    begin(clear: Color | null, width: number, height: number, scale: number): void;
    /** @internal Reset transform and blend between scene and afterRender hooks. */
    reset(): void;
    /** Finish the frame: submits everything drawn since `begin()`. */
    end(): void;
    /** Release GPU resources and listeners. Using this `Draw` afterwards throws; disposing again does nothing. */
    dispose(): void;
    private isDisposed;
    /** Tell spryte the canvas's backing size changed: call it with `canvas.width, canvas.height` after setting them. */
    resize(w: number, h: number): void;
    /** @internal Switch to a backend that finished loading (the Canvas 2D fallback), at the current size. */
    setBackend(backend: Backend): void;
    /** @internal */
    blendMode: BlendMode;
    /** @internal */
    maskDepth: number;
    /** tmp = current matrix × (translate(x, y) · scale(w, h)): maps the unit square to the rect. */
    /** @internal */
    local(x: number, y: number, w: number, h: number): void;
    /** @internal */
    wholeImage(image: TextureSource): Frame;
    private defaultFont;
    /** @internal */
    withAlpha(rgba: number, alpha: number): number;
    private circleTexture;
}
//# sourceMappingURL=draw.d.ts.map