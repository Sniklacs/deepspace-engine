import type { Frame } from "./draw.js";
export interface BitmapFontOptions {
    /** One frame per glyph, in the order of `chars`: usually `assets.frames("font")` from a `font@WxH.png` grid. */
    frames: readonly Frame[];
    /** The characters the frames hold, in order. */
    chars: string;
    /**
     * Advance per glyph in pixels. Default: measured from each glyph's rightmost opaque column, so a
     * grid drawn in Aseprite becomes a proportional font. Pass a number for a monospaced font.
     */
    widths?: readonly number[] | number;
    /** Pixels between glyphs. Default 1. */
    spacing?: number;
    /** Advance for a space (and any glyph that measures empty). Default a third of the cell height, rounded. */
    spaceWidth?: number;
    /** Pixels from one line's top to the next. Default the cell height + 1. */
    lineHeight?: number;
    /** Drawn for characters the font lacks. Default "?" if present, else nothing. */
    fallback?: string;
}
export interface Glyph {
    frame: Frame;
    /** Pixels to advance after drawing, before spacing. */
    advance: number;
}
/**
 * A pixel font from a sprite sheet. Pass it as `font` to `draw.text` and `draw.measure`: glyphs land
 * on whole logical pixels after scale and translation, so it stays crisp at any integer scale.
 * Rotated or skewed glyphs keep their transformed positions. Before 0.12.2, only local positions were rounded.
 *
 * ```ts
 * // assets/font@6x9.png: glyphs on a 6×9 grid, exported from Aseprite
 * const font = new BitmapFont({ frames: assets.frames("font"), chars: BitmapFont.ASCII });
 * draw.text("coins 3", 4, 4, { font, color: "#fbbf24" });
 * ```
 */
export declare class BitmapFont {
    /** Printable ASCII from space to "~", the order most font sheets use. */
    static readonly ASCII: string;
    /** Cell height in pixels. */
    readonly height: number;
    readonly lineHeight: number;
    readonly spacing: number;
    private readonly glyphs;
    private readonly fallback;
    constructor(o: BitmapFontOptions);
    glyph(ch: string): Glyph | undefined;
    /** Size of `text` in pixels. Lines split on "\n". */
    measure(text: string): {
        w: number;
        h: number;
    };
    /** Width of one line, without trailing spacing. */
    lineWidth(line: string): number;
}
//# sourceMappingURL=bitmap-font.d.ts.map