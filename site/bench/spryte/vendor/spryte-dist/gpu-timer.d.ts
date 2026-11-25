import type { Draw } from "./draw.js";
/** GPU time for the work submitted between `begin()` and `end()`, read a few frames later. See `gpuTimer`. */
export interface GpuTimer {
    /** Whether this browser and backend can time the GPU (WebGL2 with `EXT_disjoint_timer_query_webgl2`). */
    readonly supported: boolean;
    /**
     * Smoothed GPU milliseconds per `begin()`/`end()` pair, or `undefined` until a result arrives, when timing
     * isn't supported, and after a context loss or a GPU timing glitch (a "disjoint" event) until new results come.
     */
    readonly ms: number | undefined;
    /** Start timing. Call before `draw.begin()` to time the whole frame. */
    begin(): void;
    /** Stop timing, and collect any results the GPU has finished. Call after `draw.end()`. */
    end(): void;
    /** Free the GPU queries. */
    dispose(): void;
}
/**
 * Measure how long the GPU spends on what spryte draws, to tell whether a slow frame is GPU-bound (draw
 * less, or smaller) or CPU-bound (simulate less). WebGL2 only, and only where the browser exposes
 * `EXT_disjoint_timer_query_webgl2`: in practice Chromium on desktop; Safari, Firefox and Android Chrome don't.
 *
 * ```ts
 * const gpu = gpuTimer(draw);
 * // each frame:
 * gpu.begin();
 * draw.begin("#000", w, h, dpr);
 * // ...draw...
 * draw.end();
 * gpu.end();
 * hud.text = gpu.ms === undefined ? "GPU: n/a" : `GPU ${gpu.ms.toFixed(1)} ms`;
 * ```
 *
 * Results arrive a few frames late and never block. Only one GPU timer can run at a time: inside another
 * engine (`createSharedRenderer`) that already times its frame, or alongside a profiler, the frame is skipped.
 */
export declare function gpuTimer(draw: Draw): GpuTimer;
//# sourceMappingURL=gpu-timer.d.ts.map