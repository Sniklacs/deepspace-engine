import { createSharedRenderer } from "./shared.js";
/** a∘b: apply `b`, then `a`. */
function mul(a, b) {
    return {
        a: a.a * b.a + a.c * b.b,
        b: a.b * b.a + a.d * b.b,
        c: a.a * b.c + a.c * b.d,
        d: a.b * b.c + a.d * b.d,
        tx: a.a * b.tx + a.c * b.ty + a.tx,
        ty: a.b * b.tx + a.d * b.ty + a.ty,
    };
}
/**
 * A lookup of Pixi's texture for an image it has uploaded (`texture.source.resource`). spryte asks every frame:
 * `getGlSource` returns Pixi's current texture and marks it used, so Pixi's texture GC keeps what spryte draws.
 * Textures Pixi stores unpremultiplied get spryte's own copy, since they'd blend differently.
 */
function pixiTextures(renderer, gl) {
    const sources = new WeakMap();
    return (src) => {
        let s = sources.get(src);
        if (!s) {
            s = renderer.texture.managedTextures.find((t) => t.resource === src);
            if (!s)
                return null;
            sources.set(src, s);
        }
        if (s.alphaMode !== "premultiply-alpha-on-upload" && s.alphaMode !== "premultiplied-alpha")
            return null;
        const t = renderer.texture.getGlSource(s);
        return t.target === gl.TEXTURE_2D ? { texture: t.texture, width: t.width, height: t.height, flipY: false } : null;
    };
}
/**
 * Draw with spryte in a `RenderContainer`'s slot: `render` is called each frame with a `Draw` whose coordinates are
 * the container's local ones (its transform, its parents' and the render group's apply). Pixi breaks its batch
 * before the slot; afterwards the helper resets Pixi's cached GL state, so Pixi rebinds what it needs. Masks, render
 * textures and filters apply, since spryte draws into whatever Pixi is drawing into under its scissor and stencil.
 * A `RenderContainer` has no bounds, so give a filtered container a `filterArea` (or the container `addBounds`).
 * Images Pixi has uploaded draw from Pixi's own GPU textures. Needs Pixi's WebGL renderer (WebGL2, its default);
 * the container's alpha, tint and blend mode don't apply, so set them in `draw` calls.
 */
export function spryteContainer(container, render, options = {}) {
    let shared = null;
    container.render = (renderer) => {
        const gl = renderer.gl;
        if (typeof WebGL2RenderingContext === "undefined" || !(gl instanceof WebGL2RenderingContext))
            throw new Error('spryte/pixi: needs Pixi\'s WebGL renderer on WebGL2. Create the app with `preference: "webgl"`.');
        shared ??= createSharedRenderer(gl, { borrow: pixiTextures(renderer, gl), ...options });
        const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        const [vx, vy, vw, vh] = gl.getParameter(gl.VIEWPORT);
        // Pixi's projection takes its pixels to clip space; spryte's frame is the viewport in pixels, top-left origin.
        // A filter pass renders an area of the world from `offset`, which Pixi takes off the world transform's translation.
        const { projectionMatrix: projection, worldTransformMatrix: world, offset } = renderer.globalUniforms.globalUniformData;
        const toPixels = { a: vw / 2, b: 0, c: 0, d: -vh / 2, tx: vx + vw / 2, ty: vh / 2 };
        const shifted = { ...world, tx: world.tx - offset.x, ty: world.ty - offset.y };
        const m = mul(mul(mul(toPixels, projection), shifted), container.groupTransform);
        shared.target(fb, vx + vw, vy + vh);
        const draw = shared.draw;
        draw.begin(null, vx + vw, vy + vh, 1);
        draw.transform(m.a, m.b, m.c, m.d, m.tx, m.ty);
        try {
            render(draw);
        }
        finally {
            draw.end();
            // spryte changed the program, VAO, texture units, blend state and pixel-store flags behind Pixi's caches.
            renderer.shader.resetState();
            renderer.geometry.resetState();
            renderer.texture.resetState();
            renderer.state.resetState();
            gl.viewport(vx, vy, vw, vh);
        }
    };
    const spryte = {
        get draw() {
            return shared?.draw ?? null;
        },
        dispose() {
            shared?.draw.dispose();
            shared = null;
        },
    };
    container.once?.("destroyed", spryte.dispose);
    return Object.assign(container, { spryte });
}
//# sourceMappingURL=pixi.js.map