/** A colour: CSS hex string (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) or a number `0xRRGGBBAA`. */
export type Color = string | number;
/** Normalise a colour to `0xRRGGBBAA` (unsigned). Hex strings are cached; other CSS colours resolve through the browser. */
export declare function toRGBA(color: Color): number;
/** `0xRRGGBBAA` to a CSS colour string. */
export declare function rgbaToCss(rgba: number, alphaScale?: number): string;
//# sourceMappingURL=color.d.ts.map