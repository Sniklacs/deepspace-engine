import { createSharedRenderer } from "./shared.js";
/**
 * A lookup of Phaser's texture for an image it loaded (`this.textures.get(key).getSourceImage()`). spryte asks every
 * frame, so the image's source is remembered and only its GL texture, which Phaser may re-create, is read fresh.
 * Unpremultiplied textures would blend differently from spryte's own uploads, so those get spryte's copy.
 */
function phaserTextures(textures) {
    const sources = new WeakMap();
    const find = (src) => {
        for (const key of textures.getTextureKeys())
            for (const s of textures.get(key).source)
                if (s.image === src)
                    return s;
        return undefined;
    };
    return (src) => {
        let s = sources.get(src);
        if (!s) {
            s = find(src);
            if (!s)
                return null;
            sources.set(src, s);
        }
        const t = s.glTexture;
        return t?.webGLTexture && t.pma ? { texture: t.webGLTexture, width: t.width, height: t.height, flipY: t.flipY } : null;
    };
}
/**
 * Draw with spryte in an `Extern`'s slot: `render` is called each frame with a `Draw` whose transform is the
 * Extern's `calcMatrix` (the camera, and any Container it's in), so world coordinates are Phaser's. Filters on the
 * Extern or its camera, camera viewports and `Stencil` masks apply, since spryte draws into Phaser's drawing context
 * under its state. Images Phaser loaded draw from Phaser's own GPU textures, with no second upload. The game must
 * run on a WebGL2 context (`createPhaserContext`).
 */
export function spryteExtern(extern, render, options = {}) {
    let shared = null;
    extern.render = (renderer, context, m) => {
        const gl = renderer.gl;
        if (typeof WebGL2RenderingContext === "undefined" || !(gl instanceof WebGL2RenderingContext))
            throw new Error("spryte/phaser: Phaser is on a WebGL1 context. Create the game with `...createPhaserContext()` in its config.");
        const textures = extern.scene?.sys.textures;
        shared ??= createSharedRenderer(gl, textures ? { borrow: phaserTextures(textures), ...options } : options);
        // Phaser's full state for this destination, forced: it has only reset blend, VAO and textures for the Extern.
        renderer.glWrapper.update(context.state, true);
        shared.target(context.framebuffer?.webGLFramebuffer ?? null, context.width, context.height);
        const draw = shared.draw;
        draw.begin(null, context.width, context.height, 1);
        draw.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        render(draw);
        draw.end();
    };
    const dispose = () => {
        shared?.draw.dispose();
        shared = null;
    };
    extern.once?.("destroy", dispose);
    return {
        get draw() {
            return shared?.draw ?? null;
        },
        dispose,
    };
}
/**
 * A WebGL2 context for Phaser to run on, with its shaders translated to GLSL ES 3.00 (`shimShaders`). Spread the
 * result into the game config, with `type: Phaser.WEBGL`. `attributes` are the context's, defaulting to Phaser's
 * (opaque, antialiased, premultiplied, with a stencil buffer, on the high-performance GPU). `gl` is the context;
 * `context` is the same object, typed to fit whatever Phaser's config declares (a 2D context, in 4.2.1).
 */
export function createPhaserContext(canvas = document.createElement("canvas"), attributes = {}) {
    const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: true,
        premultipliedAlpha: true,
        stencil: true,
        powerPreference: "high-performance",
        ...attributes,
    });
    if (!gl)
        throw new Error("spryte/phaser: WebGL2 is unavailable in this browser");
    shimShaders(gl);
    return { canvas, context: gl, gl };
}
/**
 * Translate every GLSL ES 1.00 shader compiled on `gl` to ES 3.00. Phaser 4's shaders are ES 1.00, and on a WebGL2
 * context the ones that use derivatives (`Gradient`, noise objects with `noiseNormalMap`, `smoothPixelArt`) fail
 * to compile, since `OES_standard_derivatives` is a WebGL1 extension (Phaser 4.2.1). Install it before
 * `new Phaser.Game`; `createPhaserContext` does. Shaders that already declare `#version 300 es` pass through.
 */
export function shimShaders(gl) {
    const types = new WeakMap();
    const createShader = gl.createShader.bind(gl);
    gl.createShader = (type) => {
        const shader = createShader(type);
        if (shader)
            types.set(shader, type);
        return shader;
    };
    const shaderSource = gl.shaderSource.bind(gl);
    gl.shaderSource = (shader, source) => shaderSource(shader, /^\s*#version\s+300/.test(source) ? source : toEs300(source, types.get(shader) === gl.FRAGMENT_SHADER));
    // Uniforms and attributes renamed in the source are looked up and bound by their new names.
    const getUniformLocation = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = (program, name) => getUniformLocation(program, renameIdentifier(name));
    const getAttribLocation = gl.getAttribLocation.bind(gl);
    gl.getAttribLocation = (program, name) => getAttribLocation(program, renameIdentifier(name));
    const bindAttribLocation = gl.bindAttribLocation.bind(gl);
    gl.bindAttribLocation = (program, index, name) => bindAttribLocation(program, index, renameIdentifier(name));
}
/** Identifiers that are keywords or built-in functions in ES 3.00 but were free in ES 1.00. */
const RESERVED = /\b(sample|centroid|smooth|layout|patch|uint|uvec[234]|texture)\b/g;
/** A uniform or attribute name (`smooth`, `smooth[0]`, `light.sample`) as `toEs300` renamed it. */
function renameIdentifier(name) {
    return name.replace(RESERVED, "$1_");
}
/** @internal GLSL ES 1.00 to 3.00, for the constructs Phaser's shaders use. Exported for tests. */
export function toEs300(source, fragment) {
    let out = source
        .replace(/^[ \t]*#version\s+100.*$/m, "")
        .replace(/^[ \t]*#extension\s+GL_(OES_standard_derivatives|EXT_shader_texture_lod)\b.*$/gm, "")
        .replace(RESERVED, "$1_")
        .replace(/\btexture(2D|Cube)(Lod|Proj)?(EXT)?\b/g, (_, _dim, fn) => (fn ? `texture${fn}` : "texture"));
    if (fragment)
        out = out.replace(/\bvarying\b/g, "in").replace(/\bgl_FragColor\b/g, "spryte_FragColor");
    else
        out = out.replace(/\battribute\b/g, "in").replace(/\bvarying\b/g, "out");
    return `#version 300 es\n${fragment ? "out highp vec4 spryte_FragColor;\n" : ""}${out}`;
}
//# sourceMappingURL=phaser.js.map