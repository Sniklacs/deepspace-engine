/**
 * spryte inside a Phaser 4 game: an `Extern` game object draws with spryte in Phaser's own frame and depth order,
 * on the WebGL2 context the game runs on. Phaser makes a WebGL1 context by itself, so the game is created on one
 * from `createPhaserContext()`. Nothing here depends on Phaser: the types describe the parts of Phaser 4 it touches.
 *
 * ```ts
 * import { createPhaserContext, spryteExtern } from "spryte/phaser";
 *
 * const game = new Phaser.Game({ type: Phaser.WEBGL, ...createPhaserContext(), scene: Bullets });
 * class Bullets extends Phaser.Scene {
 *   create() {
 *     spryteExtern(this.add.extern().setDepth(5), (draw) => draw.sprites(bullet, positions, count));
 *   }
 * }
 * ```
 */
import type { Draw } from "./draw.js";
import { type SharedRendererOptions } from "./shared.js";
export interface PhaserDrawingContext {
    framebuffer: {
        webGLFramebuffer: WebGLFramebuffer | null;
    } | null;
    width: number;
    height: number;
    /** Phaser's cached GL state for this destination: framebuffer, viewport, scissor, stencil, blend, colour mask. */
    state: unknown;
}
export interface PhaserWebGLRenderer {
    gl: WebGLRenderingContext | WebGL2RenderingContext;
    glWrapper: {
        update(state: unknown, force?: boolean): void;
    };
}
export interface PhaserMatrix {
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;
}
/** The parts of `Phaser.GameObjects.Extern` the helper uses. */
export interface PhaserExtern {
    render(renderer: PhaserWebGLRenderer, drawingContext: PhaserDrawingContext, calcMatrix: PhaserMatrix, displayList?: unknown, displayListIndex?: number): void;
    once?(event: string, fn: () => void): unknown;
    /** Its scene, whose texture manager lends spryte the textures Phaser already uploaded. */
    scene?: {
        sys: {
            textures: PhaserTextureManager;
        };
    };
}
/** The parts of `Phaser.Textures.TextureManager` the helper reads. */
export interface PhaserTextureManager {
    getTextureKeys(): string[];
    get(key: string): {
        source: PhaserTextureSource[];
    };
}
interface PhaserTextureSource {
    image: unknown;
    glTexture: {
        webGLTexture: WebGLTexture | null;
        width: number;
        height: number;
        flipY: boolean;
        pma: boolean;
    } | null;
}
export interface PhaserSpryte {
    /** The `Draw`, from the first frame on (spryte is created in the Extern's first render, where Phaser expects GL state to change). */
    readonly draw: Draw | null;
    /** Free spryte's GPU objects. Called for you when the Extern is destroyed. */
    dispose(): void;
}
/**
 * Draw with spryte in an `Extern`'s slot: `render` is called each frame with a `Draw` whose transform is the
 * Extern's `calcMatrix` (the camera, and any Container it's in), so world coordinates are Phaser's. Filters on the
 * Extern or its camera, camera viewports and `Stencil` masks apply, since spryte draws into Phaser's drawing context
 * under its state. Images Phaser loaded draw from Phaser's own GPU textures, with no second upload. The game must
 * run on a WebGL2 context (`createPhaserContext`).
 */
export declare function spryteExtern(extern: PhaserExtern, render: (draw: Draw) => void, options?: SharedRendererOptions): PhaserSpryte;
/**
 * A WebGL2 context for Phaser to run on, with its shaders translated to GLSL ES 3.00 (`shimShaders`). Spread the
 * result into the game config, with `type: Phaser.WEBGL`. `attributes` are the context's, defaulting to Phaser's
 * (opaque, antialiased, premultiplied, with a stencil buffer, on the high-performance GPU). `gl` is the context;
 * `context` is the same object, typed to fit whatever Phaser's config declares (a 2D context, in 4.2.1).
 */
export declare function createPhaserContext(canvas?: HTMLCanvasElement, attributes?: WebGLContextAttributes): {
    canvas: HTMLCanvasElement;
    context: never;
    gl: WebGL2RenderingContext;
};
/**
 * Translate every GLSL ES 1.00 shader compiled on `gl` to ES 3.00. Phaser 4's shaders are ES 1.00, and on a WebGL2
 * context the ones that use derivatives (`Gradient`, noise objects with `noiseNormalMap`, `smoothPixelArt`) fail
 * to compile, since `OES_standard_derivatives` is a WebGL1 extension (Phaser 4.2.1). Install it before
 * `new Phaser.Game`; `createPhaserContext` does. Shaders that already declare `#version 300 es` pass through.
 */
export declare function shimShaders(gl: WebGL2RenderingContext): void;
/** @internal GLSL ES 1.00 to 3.00, for the constructs Phaser's shaders use. Exported for tests. */
export declare function toEs300(source: string, fragment: boolean): string;
export {};
//# sourceMappingURL=phaser.d.ts.map