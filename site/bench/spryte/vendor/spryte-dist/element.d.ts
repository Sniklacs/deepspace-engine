import type { Draw } from "./draw.js";
export interface ElementDrawOptions {
    /** Logical size to draw at. Default: the element's CSS border box, one CSS pixel per logical unit. */
    w?: number;
    h?: number;
    /** Multiplied with the global alpha. */
    alpha?: number;
}
/** True when this browser can draw DOM elements into a canvas (Chromium's HTML-in-Canvas API). */
export declare function canDrawElements(): boolean;
/**
 * Draw a DOM element (a menu, a text field, wrapped or rich text) with its top-left at `x, y`, through the
 * browser's HTML-in-Canvas API. The element stays live DOM: it takes clicks, focus and typing where it is
 * drawn, and screen readers read it. The first call moves it into the canvas and draws nothing; later calls
 * show its layout from the previous frame. Returns false, drawing nothing, where the API is missing (Chrome and
 * Edge 157 and later have it; Firefox and Safari don't), inside `into()` or a mask, and until the browser has
 * painted the element once.
 *
 * Inside the canvas, the element's CSS margins and position don't place it on screen: `x, y` do. Keep the CSS for
 * browsers without the API, where the element stays in the page.
 *
 * ```ts
 * if (!drawElement(draw, menu, 40, 30)) drawCanvasMenu(); // your fallback
 * ```
 */
export declare function drawElement(draw: Draw, el: HTMLElement, x: number, y: number, o?: ElementDrawOptions): boolean;
//# sourceMappingURL=element.d.ts.map