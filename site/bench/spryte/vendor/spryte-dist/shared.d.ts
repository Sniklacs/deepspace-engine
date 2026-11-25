import { Draw } from "./draw.js";
import { type BorrowedTexture, type ImageSource } from "./webgl2.js";
export type { BorrowedTexture };
export interface SharedRendererOptions {
    /** Linear filtering for images by default. Pass false for pixel art. Default true. */
    smooth?: boolean;
    /**
     * The host's texture for an image, if it has one, so spryte draws it instead of uploading a second copy. Asked
     * once per image per frame, so a texture the host frees or replaces is never drawn stale; keep it cheap. It must
     * hold premultiplied alpha. (In spryte 0.6 it was asked once per image and the answer kept.)
     */
    borrow?: (src: ImageSource) => BorrowedTexture | null;
}
/** spryte drawing on a WebGL2 context another engine owns. See `createSharedRenderer`. */
export interface SharedRenderer {
    readonly draw: Draw;
    /**
     * Where the next `draw.begin()` draws: the host's framebuffer (null for the canvas) and its size in pixels. Call it
     * when the host's destination changes, such as a filter or post-processing pass that renders into its own
     * framebuffer. Until it's called, drawing goes to the canvas at its current size.
     */
    target(framebuffer: WebGLFramebuffer | null, width: number, height: number): void;
}
/**
 * A `Draw` for a WebGL2 context another engine owns (Phaser, PixiJS, your own code), to draw with spryte inside the
 * host's frame and in its draw order, on one GPU context with no overlay canvas. Create it inside the slot the host
 * gives you for foreign drawing, since creating it changes GL state. Each frame, in that slot:
 * `shared.target(...)` if the host's destination changed, `draw.begin(null, width, height, scale)` (null draws
 * over the host's frame), draw, `draw.end()`.
 *
 * What spryte sets at `begin()` and leaves to the host afterwards is listed in `docs/architecture.md`. The host's
 * scissor and stencil are respected: a camera viewport or mask applies to spryte's drawing too, and spryte's own
 * clips intersect the host's scissor. Context loss is the host's: it must `preventDefault` on `webglcontextlost`
 * for the browser to restore the context, and spryte rebuilds its GPU objects at the first `begin()` after.
 */
export declare function createSharedRenderer(gl: WebGL2RenderingContext, options?: SharedRendererOptions): SharedRenderer;
//# sourceMappingURL=shared.d.ts.map