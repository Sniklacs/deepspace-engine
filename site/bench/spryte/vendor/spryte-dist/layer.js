/**
 * Sprites recorded once with `draw.record()` and drawn again with `draw.replay()`, for things that don't
 * change from frame to frame: a tilemap, a background, a level's scenery. On WebGL2 a replay is a few draw
 * calls however many sprites the layer holds, instead of the per-sprite work of drawing them again.
 *
 * A layer keeps the sprite images it was recorded with. Change a tile, and record the layer again.
 */
export class Layer {
    /** @internal */
    items;
    releases = [];
    /** @internal */
    constructor(items) {
        this.items = items;
    }
    /** How many sprites it draws. */
    get size() {
        return this.items.length;
    }
    /** @internal A backend's GPU copy registers how to free itself. */
    onDispose(release) {
        this.releases.push(release);
    }
    /** Free its GPU buffers. Replaying it afterwards builds them again. */
    dispose() {
        for (const release of this.releases.splice(0))
            release();
    }
}
//# sourceMappingURL=layer.js.map