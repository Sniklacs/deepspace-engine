import { pixel } from "./backend.js";
/** Copy `i`'s value of a per-copy field: an array entry, or a float at that offset in its interleaved record. */
export function valueAt(c, field, i) {
    return (typeof field === "number" ? c.positions[i * c.stride + field] : field[i]);
}
/** Copy `i`'s frame: the shared one, or its entry in `frames`. */
export function frameAt(c, i) {
    const frames = c.frames;
    const idx = c.each.frame;
    if (!frames || idx === undefined)
        return c.frame;
    const k = valueAt(c, idx, i);
    const f = frames[k];
    if (!f)
        throw new RangeError(`draw.sprites: each.frame[${i}] is ${k}, but ${frames.length} frames were passed`);
    return f;
}
/**
 * The quad matrix for one sprite (`draw.sprite`'s algebra): the unit square onto a `w × h` frame at `x, y` under
 * `m`, anchored at `ox, oy` (fractions of the frame), scaled by `sx, sy` and rotated by `r` radians. Writes `out`.
 */
export function placeAt(m, w, h, x, y, ox, oy, sx, sy, r, out) {
    let a = sx;
    let b = 0;
    let c = 0;
    let d = sy;
    if (r) {
        const cos = Math.cos(r);
        const sin = Math.sin(r);
        a = cos * sx;
        b = sin * sx;
        c = -sin * sy;
        d = cos * sy;
    }
    const px = -ox * w;
    const py = -oy * h;
    const lx = a * px + c * py + x;
    const ly = b * px + d * py + y;
    out[0] = (m[0] * a + m[2] * b) * w;
    out[1] = (m[1] * a + m[3] * b) * w;
    out[2] = (m[0] * c + m[2] * d) * h;
    out[3] = (m[1] * c + m[3] * d) * h;
    out[4] = m[0] * lx + m[2] * ly + m[4];
    out[5] = m[1] * lx + m[3] * ly + m[5];
}
/**
 * Copy `i`'s quad matrix (the same algebra as `draw.sprite`) and colour, for backends without a GPU path.
 * Returns the colour; writes the matrix into `out`.
 */
export function copyAt(c, i, out, f) {
    const e = c.each;
    const k = e.scale === undefined ? 1 : valueAt(c, e.scale, i);
    const r = c.rotation + (e.rotation === undefined ? 0 : valueAt(c, e.rotation, i));
    const p = i * c.stride + c.offset;
    placeAt(c.m, f.w, f.h, c.positions[p], c.positions[p + 1], c.originX, c.originY, c.scaleX * k, c.scaleY * k, r, out);
    if (c.snap && !r) {
        out[4] = pixel(out[4]);
        out[5] = pixel(out[5]);
    }
    const color = e.color;
    const each = color === undefined
        ? 0xffffffff
        : typeof color === "number"
            ? c.bits[i * c.stride + color]
            : color[i];
    return each === 0xffffffff ? c.color : multiply(c.color, each);
}
/** Channel-wise product of two 0xRRGGBBAA colours. */
function multiply(x, y) {
    const ch = (shift) => Math.round((((x >>> shift) & 0xff) * ((y >>> shift) & 0xff)) / 255);
    return ((ch(24) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
}
//# sourceMappingURL=copies.js.map