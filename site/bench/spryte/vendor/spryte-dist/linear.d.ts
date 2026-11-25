/** WebGL2 contexts made with `blendSpace: "linear"`. Shaders linked on them get `SPRYTE_LINEAR` defined. */
export declare const linearContexts: WeakSet<WebGL2RenderingContext>;
/**
 * Marks an image as data, not colour: an MSDF atlas, a noise or lookup table. Under `blendSpace: "linear"` colour
 * images are stored as sRGB so sampling returns linear light; a data image keeps its bytes as they are, which
 * is what a shader reading distances or indices needs. Call it before the image is first drawn. Has no effect
 * under the default sRGB blending. Returns the image.
 *
 * `{ premultiply: false }` (since 0.16) also uploads the image with straight alpha, under either blending, so
 * colour channels survive where alpha is below 255: timings or indices packed into RGBA. Without it, uploads
 * multiply colour by alpha, and a pixel with alpha 0 loses its colour. It applies to images and `ImageBitmap`s;
 * a canvas already holds premultiplied pixels, and an `ImageBitmap` keeps the `premultiplyAlpha` it was made
 * with, so use `createImageBitmap(blob, { premultiplyAlpha: "none" })` there. Read such an image in a custom
 * shader: drawn as a sprite, straight alpha blends wrong.
 */
export declare function asData<T extends object>(source: T, options?: {
    premultiply?: boolean;
}): T;
/** True for images passed to `asData(image, { premultiply: false })`. */
export declare const isStraight: (source: object) => boolean;
/**
 * The same mark, readable without importing spryte: a library that hands spryte its images (shodo's `fontFrames`)
 * sets `image[Symbol.for("spryte.data")] = true`. It also works when a bundle holds two copies of spryte.
 */
export declare const DATA_MARK: unique symbol;
/** True for images passed to `asData` or carrying {@link DATA_MARK}. */
export declare const isData: (source: object) => boolean;
/**
 * Prepended to every shader after `#version`. `spryte_toLinear` turns an sRGB colour into linear light under
 * `blendSpace: "linear"` and returns it unchanged otherwise, so a custom shader can convert its colour uniforms
 * once and work under both. `SPRYTE_LINEAR` is defined only in linear mode.
 */
export declare function prelude(linear: boolean): string;
/** An sRGB byte as linear light, 0 to 1, for clear colours set from the CPU. */
export declare function byteToLinear(b: number): number;
//# sourceMappingURL=linear.d.ts.map