/**
 * spryte inside a PixiJS v8 app: a `RenderContainer` draws with spryte in Pixi's own frame and scene order, on the
 * WebGL2 context Pixi runs on (its default WebGL renderer). Nothing here depends on PixiJS: the types describe the
 * parts of Pixi v8 it touches.
 *
 * ```ts
 * import { RenderContainer } from "pixi.js";
 * import { spryteContainer } from "spryte/pixi";
 *
 * app.stage.addChild(spryteContainer(new RenderContainer({}), (draw) => draw.sprites(bullet, positions, count)));
 * ```
 */
import type { Draw } from "./draw.js";
import { type SharedRendererOptions } from "./shared.js";
export interface PixiMatrix {
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
}
interface PixiTextureSource {
    resource: unknown;
    alphaMode: string;
}
/** The parts of Pixi's `WebGLRenderer` the helper uses. */
export interface PixiRenderer {
    gl?: WebGLRenderingContext | WebGL2RenderingContext;
    globalUniforms: {
        globalUniformData: {
            projectionMatrix: PixiMatrix;
            worldTransformMatrix: PixiMatrix;
            offset: {
                x: number;
                y: number;
            };
        };
    };
    texture: {
        managedTextures: readonly PixiTextureSource[];
        getGlSource(source: PixiTextureSource): {
            texture: WebGLTexture;
            width: number;
            height: number;
            target: number;
        };
        resetState(): void;
    };
    shader: {
        resetState(): void;
    };
    geometry: {
        resetState(): void;
    };
    state: {
        resetState(): void;
    };
}
/** The parts of Pixi's `RenderContainer` the helper uses. */
export interface PixiRenderContainer {
    /** Replaced by the helper. `never`, so Pixi's own signature (taking its full `Renderer`) fits. */
    render(renderer: never): void;
    /** Its transform within its render group. */
    readonly groupTransform: PixiMatrix;
    once?(event: string, fn: () => void): unknown;
}
export interface PixiSpryte {
    /** The `Draw`, from the first frame on (spryte is created in the container's first render). */
    readonly draw: Draw | null;
    /** Free spryte's GPU objects. Called for you when the container is destroyed. */
    dispose(): void;
}
/**
 * Draw with spryte in a `RenderContainer`'s slot: `render` is called each frame with a `Draw` whose coordinates are
 * the container's local ones (its transform, its parents' and the render group's apply). Pixi breaks its batch
 * before the slot; afterwards the helper resets Pixi's cached GL state, so Pixi rebinds what it needs. Masks, render
 * textures and filters apply, since spryte draws into whatever Pixi is drawing into under its scissor and stencil.
 * A `RenderContainer` has no bounds, so give a filtered container a `filterArea` (or the container `addBounds`).
 * Images Pixi has uploaded draw from Pixi's own GPU textures. Needs Pixi's WebGL renderer (WebGL2, its default);
 * the container's alpha, tint and blend mode don't apply, so set them in `draw` calls.
 */
export declare function spryteContainer<T extends PixiRenderContainer>(container: T, render: (draw: Draw) => void, options?: SharedRendererOptions): T & {
    spryte: PixiSpryte;
};
export {};
//# sourceMappingURL=pixi.d.ts.map