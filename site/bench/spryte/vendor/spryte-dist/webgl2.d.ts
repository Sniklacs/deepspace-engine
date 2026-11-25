import { type Backend, type BlendMode, type ClipRect, type ExternalContext, type Matrix, type RawContext, type TextureSource } from "./backend.js";
import { type CopySpec } from "./copies.js";
import type { Frame, SpriteDrawOptions } from "./draw.js";
import { type CompressedFormat } from "./ktx2.js";
import type { Layer } from "./layer.js";
import type { Shader } from "./shader.js";
import type { ShapeBuffer } from "./shapes.js";
import { RenderTarget, type TargetFormat } from "./target.js";
/** A linked program and the view size last uploaded to it, so `u_view` is only sent when it changes. */
interface ProgramInfo {
    program: WebGLProgram;
    view: WebGLUniformLocation | null;
    w: number;
    h: number;
}
/** A program on the shared instance format: `ProgramInfo` plus the uniforms sprites read. */
interface BatchProgram extends ProgramInfo {
    linear: WebGLUniformLocation | null;
    mt: WebGLUniformLocation | null;
    snapok: WebGLUniformLocation | null;
    texinfo: WebGLUniformLocation | null;
}
/** Sources spryte uploads itself: every `TextureSource` but a render target. */
export type ImageSource = HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
/** A texture another engine on the same context already holds for a source, to draw instead of uploading a copy. */
export interface BorrowedTexture {
    texture: WebGLTexture;
    width: number;
    height: number;
    /** Stored bottom row first (`UNPACK_FLIP_Y_WEBGL`), as Phaser stores images. */
    flipY: boolean;
}
/** Instanced, multi-texture WebGL2 sprite batcher behind the `draw` API. */
export declare class WebGL2Backend implements Backend {
    private readonly mipmaps;
    readonly kind: "webgl2";
    readonly raw: RawContext;
    protected readonly gl: WebGL2RenderingContext;
    private readonly capacity;
    private readonly data;
    private readonly f32;
    private readonly u32;
    /** `draw.sprite`'s user and user2 per instance of the pending batch, 0 where no sprite set them. Made on first use. */
    private userData;
    private userBuffer;
    /** A sprite in the pending batch set user values, so the batch uploads them. */
    private userUsed;
    private instanceBuffer;
    private readonly textures;
    private white;
    /** Filtering lives in sampler objects, so one upload serves smooth and pixelated draws. */
    private nearest;
    private linear;
    /** Trilinear, for smooth draws of the textures in `mipped`. Others have no mip levels to sample. */
    private trilinear;
    private mipped;
    private gpuFormats?;
    private main;
    /** The program sprite batches draw with: `main`, or a custom shader's inside `withShader`. */
    protected active: BatchProgram;
    private shader;
    private readonly customs;
    /** Custom shaders compiled for per-copy sprites, so effects keep the instanced path. */
    private readonly eachCustoms;
    protected vao: WebGLVertexArrayObject;
    private quadBuffer;
    private copyPipe;
    private each;
    /** Made on the first shape, so apps that draw none never build them. */
    private shapePipe;
    private shapes;
    private stagingScale;
    private stagingRot;
    private stagingUser;
    private stagingUser2;
    private stagingFrame;
    private staging;
    private readonly targets;
    /** Where drawing goes: a render target, or null for the canvas. */
    protected target: RenderTarget | null;
    /** Height in pixels of the current destination, for flipping scissor rectangles. */
    protected outH: number;
    private viewW;
    /** Bumped when the context is restored, so GL objects made outside the backend (`external`) are made again. */
    private generation;
    /** Frees GL objects made outside the backend, on `dispose()`. */
    private readonly releases;
    private viewH;
    /** True between webglcontextlost and webglcontextrestored: drawing is skipped. */
    protected lost: boolean;
    protected readonly onLost: (e: Event) => void;
    protected readonly onRestored: () => void;
    private readonly units;
    private readonly unitSmooth;
    private unitCount;
    private lastUnit;
    private lastSmooth;
    private lastSrc;
    private last;
    private count;
    /**
     * Remember `t` as the texture for `src`, the one-entry cache behind the fast path. An image still loading gets
     * the white placeholder from `texture()`; that pairing is never remembered, or the image would keep drawing
     * as a white box after it loads (until something else reset the cache).
     */
    private remember;
    /** True when the pending batch holds sprites, which read the batch's transform `bm` and `unitInfo`. */
    private sprites;
    private readonly bm;
    private readonly unitInfo;
    /** The source each unit was assigned for, so a sprite can find its unit without the texture lookup. */
    private readonly unitSrc;
    /**
     * True while a sprite batch is open under the transform version `bver`, with no shapes pending: the next sprite
     * under that version only needs its unit found. Everything that ends or changes the batch clears it.
     */
    private armed;
    private bver;
    private readonly texInfo;
    private readonly fallback;
    private blend;
    private submitted;
    /** Draw calls this frame, counting the batch still pending (read before `end()` flushes it). */
    get drawCalls(): number;
    /** `mipmaps`: build mip levels for every image uploaded, so smooth sprites drawn smaller than their source don't shimmer. */
    constructor(gl: WebGL2RenderingContext, mipmaps?: boolean);
    /**
     * Rendering to half floats needs an extension in WebGL2. `getExtension` also turns it on, and a restored context
     * starts with it off again, so this asks each time a target is made rather than caching.
     */
    supportsTarget(format: TargetFormat): boolean;
    /** True while the GPU context is lost (e.g. a mobile tab was backgrounded or the driver reset). */
    get contextLost(): boolean;
    /** Create program, buffers and the white texture. Runs at start and after a context restore. */
    private setup;
    begin(clear: number | null, width: number, height: number): void;
    /** Clear the bound destination. The canvas is premultiplied, so a see-through clear colour is premultiplied too. */
    private clearTo;
    /** True under `blendSpace: "linear"`: drawing goes to an sRGB framebuffer and `end()` copies it to the canvas. */
    protected get linearOut(): boolean;
    /** The sRGB framebuffer linear mode draws into, sized to the canvas, and the program that copies it out. */
    private out;
    private present;
    /** The frame's destination: the canvas, or in linear mode the sRGB framebuffer. Shared mode draws into the host's. */
    protected outputFramebuffer(): WebGLFramebuffer | null;
    /** Linear mode: copy the sRGB framebuffer to the canvas, encoding linear light back to sRGB bytes. */
    private presentOut;
    /** Bind the frame's destination with the viewport sized to it. */
    protected bindOutput(): void;
    quad(m: Matrix, src: TextureSource | null, sx: number, sy: number, sw: number, sh: number, color: number, flash: number, smooth: boolean): void;
    sprite(ver: number, m: Matrix, fr: Frame, x: number, y: number, o: SpriteDrawOptions, color: number, smooth: boolean): void;
    /** Store `o.user` and `o.user2`, when set, for the instance just written under a custom shader. */
    private userOf;
    /** Layers' GPU copies on this context; a lost context drops them all, and they're built again from the layer. */
    private layers;
    replay(layer: Layer, m: Matrix): boolean;
    /**
     * Instances for every sprite in the layer, in the format `write()` uses but with positions kept local and
     * `SNAP` set where `write()` would round, so the shader rounds after the replay transform. Undefined when a
     * sprite was recorded under a scale, rotation or skew (`Draw` then replays the calls one by one).
     */
    private buildLayer;
    /** The full path for a sprite: falls back to a quad, joins shapes, assigns units, starts the batch transform. */
    private place;
    /** One sprite instance at the batch's next slot. */
    private write;
    /** The batch's texture unit for `t` with this filtering, adding one (or flushing a full batch first). */
    private unitFor;
    quads(t: Matrix, m: Matrix, positions: ArrayLike<number>, count: number, src: TextureSource, sx: number, sy: number, sw: number, sh: number, color: number, flash: number, smooth: boolean, snap: boolean): void;
    external(run: (gl: WebGL2RenderingContext, at: ExternalContext) => void): void;
    copies(c: CopySpec): void;
    /** Upload one float attribute: a Float32Array as is, anything else through a reused staging array. */
    private attribute;
    setBlend(mode: BlendMode | "mask"): void;
    setClip(rect: ClipRect | null): void;
    end(): void;
    resize(): void;
    lend(key: TextureSource, tex: WebGLTexture, w: number, h: number): void;
    update(dst: TextureSource, x: number, y: number, from: HTMLCanvasElement | OffscreenCanvas, w: number, h: number): void;
    invalidate(src: TextureSource): void;
    /** Release every GPU object this backend created, so renderers can be created and destroyed repeatedly. */
    dispose(): void;
    setShader(shader: Shader | null): void;
    /** Throw if any of `shader`'s values can't go in `p`'s uniforms while drawing into `target`. */
    private checkAll;
    setTarget(target: RenderTarget | null, clear: number | null, width: number, height: number): void;
    disposeTarget(target: RenderTarget): void;
    /** A target's framebuffer and texture, created on first use. */
    private targetStore;
    private eachPipeline;
    /** A custom shader's effect compiled against the per-copy vertex stage, on first use. */
    private eachCustom;
    private copyPipeline;
    path(m: Matrix, points: ArrayLike<number>, n: number, closed: boolean, width: number, color: number, aa: number, tessellator: new () => ShapeBuffer): void;
    mesh(m: Matrix, src: TextureSource, sx: number, sy: number, _sw: number, _sh: number, xy: ArrayLike<number>, uv: ArrayLike<number>, indices: ArrayLike<number> | null, icount: number, color: number, flash: number, smooth: boolean, triangles: new () => ShapeBuffer): void;
    private flushShapes;
    private shapePipeline;
    protected flush(): void;
    /** The buffer behind `USER_LOC` in the batch VAO, which must be bound. */
    private createUserBuffer;
    /** Upload `u_view` to a program if the destination size changed since it last drew. The program must be bound. */
    private syncView;
    /**
     * Upload a custom shader's uniforms and bind its textures. The program must be bound. Call it before binding the
     * batch's own units: uploading a texture on first use goes through unit 0. Values were checked (`checkUniform`)
     * when set or when the shader or target changed, so this never throws mid-flush; anything else is skipped.
     */
    private syncUniforms;
    private custom;
    /** `customSlots` for a custom program just bound. If it throws, the program goes and the active one is bound again. */
    private slotsOf;
    private texture;
    /** GL formats for each compression family this GPU decodes, probed once. */
    private compressedGl;
    get compressedFormats(): ReadonlySet<CompressedFormat>;
    private uploadCompressed;
    /** Drop borrowed textures, so the next use asks the host again: it may have freed or replaced them since. */
    protected forgetBorrowed(): void;
    /** A host's texture for `src`, drawn instead of an upload. None here; `SharedBackend` asks the host. */
    protected borrow(_src: ImageSource): BorrowedTexture | null;
    /** Texture parameters for the bound texture. Filtering comes from the samplers; this keeps the texture complete without them. */
    private wrap;
    private samplerFor;
    protected applyBlend(): void;
}
export {};
//# sourceMappingURL=webgl2.d.ts.map