import type { ClipRect } from "./backend.js";
import type { Draw } from "./draw.js";
import type { Shader } from "./shader.js";
import { RenderTarget } from "./target.js";
/** @internal One level of offscreen drawing: the destination's size and two targets matching its pixels. */
export interface Offscreen {
    outer: RenderTarget | null;
    lw: number;
    lh: number;
    pw: number;
    ph: number;
    a: RenderTarget;
    b: RenderTarget;
    blend: Draw["blendMode"];
    alpha: number;
    clip: ClipRect | null;
}
/** @internal */
export declare function offscreen(draw: Draw): Offscreen;
/** @internal Draw `fn` into `into` (cleared when `clear`), in the outer units and clip, starting from normal blending. */
export declare function pass(draw: Draw, o: Offscreen, into: RenderTarget, fn: () => void, clear: boolean): void;
/** @internal Back to the outer destination, clip, alpha and blend. */
export declare function restore(draw: Draw, o: Offscreen): void;
/** @internal Draw a pooled target over the whole destination, 1:1 and untransformed, through `shader` (default none). 1:1 means `smooth` only matters to shaders sampling between texels. */
export declare function whole(draw: Draw, t: RenderTarget, o: Offscreen, shader?: Shader | null, smooth?: boolean): void;
//# sourceMappingURL=offscreen.d.ts.map