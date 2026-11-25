/** GPU block-compression families spryte uploads: BC7 (desktop), ETC2 and ASTC 4x4 (mobile). */
export type CompressedFormat = "bc7" | "etc2" | "astc4x4";
/**
 * A block-compressed image, ready to upload as it is: it stays compressed in video memory, at 1 byte per pixel
 * instead of 4. Make one with {@link parseKtx2} and draw it like any image. Only the WebGL2 backend can draw it,
 * and only when the GPU supports its format: check `draw.compressedFormats` and load another file otherwise.
 */
export declare class CompressedTexture {
    readonly width: number;
    readonly height: number;
    readonly format: CompressedFormat;
    /** Mip levels, largest first. */
    readonly levels: readonly Uint8Array[];
    /** Whether colour was multiplied by alpha when encoded. spryte draws premultiplied colour, so encode it that way. */
    readonly premultiplied: boolean;
    constructor(width: number, height: number, format: CompressedFormat, 
    /** Mip levels, largest first. */
    levels: readonly Uint8Array[], 
    /** Whether colour was multiplied by alpha when encoded. spryte draws premultiplied colour, so encode it that way. */
    premultiplied: boolean);
}
/**
 * Reads a KTX2 file holding BC7, ETC2 (RGBA) or ASTC 4x4 data, as written by `toktx`, `basisu` or `ktx create`.
 * Supercompressed files (Basis, zstd) aren't supported: encode straight to the GPU format. Throws when the file
 * can't be used, naming why.
 */
export declare function parseKtx2(bytes: Uint8Array): CompressedTexture;
//# sourceMappingURL=ktx2.d.ts.map