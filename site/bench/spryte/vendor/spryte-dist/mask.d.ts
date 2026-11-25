import type { Draw } from "./draw.js";
/**
 * Run `fn`, keeping what it draws only where `shape` draws: a sprite (soft, using its alpha), shapes, text,
 * anything. Same units, transform and clips as outside. Nests, and works inside `draw.into()`. Costs two
 * offscreen passes the size of the destination, so mask a group of things at once rather than each sprite.
 *
 * ```ts
 * import { mask } from "spryte";
 * mask(draw, () => draw.circle(px, py, 40, "#fff"), () => drawLevel(draw)); // spotlight
 * ```
 */
export declare function mask(draw: Draw, shape: () => void, fn: () => void): void;
//# sourceMappingURL=mask.d.ts.map