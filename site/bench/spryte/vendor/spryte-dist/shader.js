/**
 * A custom fragment effect, applied to everything drawn inside `draw.withShader(shader, fn)`.
 *
 * The source defines `vec4 effect(vec4 color, highp vec2 uv)`, which returns the pixel's colour. Keep `uv` and any
 * texture coordinate you compute `highp`: the default precision is mediump, fp16 on many mobile GPUs, too coarse
 * for images past about 1024 px (before 0.16, `source(uv)` itself dropped uv to mediump). `color` is the
 * draw's tint and alpha, premultiplied. `source(uv)` samples the image being drawn. `uv` is in texture (atlas)
 * space, so it isn't 0 to 1 across a sprite packed into an atlas, and on a render target `uv.y` runs bottom to top:
 * `frameUv()` gives the position inside the drawn frame instead, from (0, 0) at its top left to (1, 1) at its
 * bottom right (since spryte 0.10). Declare your own uniforms and set them with `set()`. Return premultiplied
 * colour (rgb already multiplied by alpha).
 *
 * `rect()`, `line()` and `circle()` run the effect with `frameUv()` across them, so a full-screen vignette can be
 * a `rect()` over the view with no render target. The vector shapes (`polygon`, `polyline`, `roundRect`, `ring`)
 * and `mesh` draw without the effect. Up to 0.12.3 this comment said shapes get (0, 0), which was wrong for both.
 *
 * ```ts
 * const wave = draw.createShader(`
 *   uniform float time;
 *   vec4 effect(vec4 color, highp vec2 uv) {
 *     uv.x += sin(uv.y * 40.0 + time * 6.0) * 0.01;
 *     return source(uv) * color;
 *   }
 * `);
 * wave.set("time", t);
 * draw.withShader(wave, () => draw.sprite(hero, x, y));
 * ```
 *
 * Since spryte 0.13, `set()` also takes uniform arrays and textures:
 *
 * ```ts
 * const fx = draw.createShader(`
 *   uniform vec4 pool[64];
 *   uniform sampler2D noise;
 *   vec4 effect(vec4 color, highp vec2 uv) {
 *     float n = texture(noise, frameUv()).r;
 *     return source(uv) * color * pool[0].a * n;
 *   }
 * `);
 * fx.set("pool", poolValues); // Float32Array of 64 * 4 numbers
 * fx.set("noise", noiseCanvas, { smooth: true });
 * ```
 *
 * WebGL2 only. On the Canvas 2D fallback, drawing inside `withShader` happens without the effect (warned once).
 */
export class Shader {
    source;
    /** @internal Uniform values by name: floats, vectors and arrays. */
    uniforms = new Map();
    /** @internal Textures for `sampler2D` uniforms by name. */
    textures = new Map();
    /**
     * @internal Called before a uniform changes, so pending draws flush with the old value first. The renderer
     * drawing with this shader also checks the new value here and throws if it can't take it.
     */
    onChange;
    constructor(source) {
        this.source = source;
        if (!/\bvec4\s+effect\s*\(/.test(source))
            throw new Error("spryte: a shader must define `vec4 effect(vec4 color, highp vec2 uv)`");
    }
    set(name, value, options) {
        if (sameValue(this.uniforms.get(name), value))
            return this;
        this.onChange?.(name, value);
        if (typeof value === "number" || Array.isArray(value) || value instanceof Float32Array) {
            this.textures.delete(name);
            this.uniforms.set(name, value);
        }
        else {
            this.uniforms.delete(name);
            this.textures.set(name, { source: value, smooth: options?.smooth === true });
        }
        return this;
    }
}
/**
 * Whether `next` equals the stored uniform value, so `set()` can keep the batch. The same array object never
 * counts: its contents may have changed since it was stored, and it is read only when the batch draws.
 */
function sameValue(prev, next) {
    if (typeof prev === "number")
        return prev === next;
    if (prev === undefined || prev === next || !(Array.isArray(next) || next instanceof Float32Array))
        return false;
    if (prev.length !== next.length)
        return false;
    for (let i = 0; i < prev.length; i++)
        if (prev[i] !== next[i])
            return false;
    return true;
}
//# sourceMappingURL=shader.js.map